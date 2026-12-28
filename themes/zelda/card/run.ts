/**
 * P5 — THE TEST CARD (`docs/games/neon-shrine-offers.md`):
 * Orchestrates the 8-station 1-minute self-benchmark tour on a borrowed save (`CARD_SAVE`),
 * probes multi-draw headroom (`x2`, `x3`, `x4`), publishes `window.__card`, and drives `TestCard.vue`.
 * Loaded lazily ONLY when `sessionStorage['zelda.card']` is set.
 */
import type { GameState, Input, Vec } from '../types'
import { NO_INPUT } from '../types'
import { formatCardReport, summarizeFrameTimes, type CardChannelResult, type CardMeter, type CardReport, type CardStationResult } from './meter'
import { CARD_STATIONS, guideInput, stationBanner, type CardStation, type StationAction } from './tour'

export const CARD_SESSION_KEY = 'zelda.card'

export interface CardUiState {
  phase: 'intro' | 'running' | 'done'
  station: number
  total: number
  banner: string
  report: CardReport | null
  aa: boolean
}

export interface CardHost {
  state(): GameState
  /** Load chunk if needed, enter `map`, and place hero at `at` (or terrace when `terrace` is true). */
  enterStation(map: string, at: Vec | null, terrace: boolean): Promise<void>
  /** Flip cassette polarity to Side A (`'flat'`) or Side B (`'iso'`). */
  flipSide(to: 'iso' | 'flat'): void
  /** Draw one extra identical frame synchronously inside the current rAF (used for headroom `x2..x4` room probes). */
  redrawExtra(): void
  /** Optional hook when finished. */
  onDone?(report: CardReport): void
}

export interface CardController {
  /** Called once per rAF before `stepGame`; returns deterministic `Input` while touring, or `null` when done/aborted. */
  step(nowMs: number, dt: number): Input | null
  /** Called right after `drawFrame` in the same rAF to record frame duration and run any active headroom multi-draw probe. */
  afterDraw(nowMs: number): void
  isActive(): boolean
  abort(): void
  againNoAA(): void
  back(): void
}

const INTRO_SEC = 1.2
const PROBE_SEC = 0.55
const CHANNEL_SEC = 0.45
const ROOM_CEIL_MS = 18

type ChannelSpec = { label: string; overrides: { maxMult?: number; maxLamps?: number } | null }
const CHANNEL_SWEEPS: readonly ChannelSpec[] = [
  { label: 'MULT 2 / 6L', overrides: { maxMult: 2, maxLamps: 6 } },
  { label: 'MULT 3 / 3L', overrides: { maxMult: 3, maxLamps: 3 } },
]

function setStageOverrides(o: { maxMult?: number; maxLamps?: number } | null): void {
  if (typeof globalThis !== 'undefined') {
    (globalThis as { __zeldaStageCard?: { maxMult?: number; maxLamps?: number } | null }).__zeldaStageCard = o
  }
}

export function startTestCard(opts: {
  aa: boolean
  meter: CardMeter
  host: CardHost
  ui: CardUiState
  fast?: boolean
}): CardController {
  const { aa, meter, host, ui } = opts
  const timeScale = opts.fast ? 0.25 : 1

  ui.phase = 'intro'
  ui.station = 1
  ui.total = CARD_STATIONS.length
  ui.banner = CARD_STATIONS[0]!.label
  ui.report = null
  ui.aa = aa

  let active = true
  let mode: 'intro' | 'entering' | 'settle' | 'steps' | 'room' | 'channel' | 'done' = 'intro'
  let stIdx = 0
  let stepIdx = 0
  let timer = 0
  let nudgeFrames = 0
  let swingsDone = 0
  let swingGap = 0
  let flippedThisStep = false
  let lastStepMs = 0
  let lastDrawMs = 0

  // Per-door dark transition timing: from `enterStation` start until the first `afterDraw` after it resolves.
  const doorMsList: number[] = []
  let doorStartMs = 0
  let awaitingDoorDraw = false
  let currentStationDoorMs = 0

  // Headroom multi-draw room probe state (draws 2x, 3x, 4x per frame for 0.55 s each until median > 18 ms)
  const probeSamples = new Float32Array(256)
  let probeCount = 0
  let probeMult = 2
  let probeBest = 1
  let stationRoomBest = 1
  let probeTimer = 0
  let channelIdx = 0
  let channelWarmup = false
  let currentResult: CardStationResult | null = null

  const results: CardStationResult[] = []
  const channels: CardChannelResult[] = []

  const curStation = (): CardStation => CARD_STATIONS[stIdx]!
  const nowClock = () => (typeof performance !== 'undefined' ? performance.now() : 0)

  function beginStation(idx: number) {
    stIdx = idx
    const st = curStation()
    ui.phase = 'running'
    ui.station = st.index
    ui.banner = stationBanner(st)
    stepIdx = 0
    timer = 0
    nudgeFrames = 0
    swingsDone = 0
    swingGap = 0
    flippedThisStep = false
    currentResult = null
    currentStationDoorMs = 0

    if (idx === 0 && st.terrace) {
      // Station 1 is already standing on the terrace from boot.
      mode = 'steps'
      meter.beginStation()
      return
    }
    mode = 'entering'
    doorStartMs = nowClock()
    awaitingDoorDraw = false
    void host.enterStation(st.map, st.at, !!st.terrace).then(() => {
      if (!active) return
      awaitingDoorDraw = true
      timer = 0
      nudgeFrames = 0
      if (st.settleSec > 0) mode = 'settle'
      else { mode = 'steps'; meter.beginStation() }
    })
  }

  function startRoomProbe() {
    mode = 'room'
    probeMult = 2
    probeBest = 1
    probeCount = 0
    probeTimer = 0
  }

  function startChannelSweep(idx: number) {
    const spec = CHANNEL_SWEEPS[idx]
    if (!spec) {
      setStageOverrides(null)
      finishStation(stationRoomBest)
      return
    }
    channelIdx = idx
    mode = 'channel'
    setStageOverrides(spec.overrides)
    channelWarmup = true
    probeMult = 1
    probeBest = 1
    probeCount = 0
    probeTimer = 0
  }

  function finishStation(room: number | null) {
    setStageOverrides(null)
    const st = curStation()
    const res = currentResult
      ? { ...currentResult, doorMs: currentStationDoorMs, room }
      : meter.endStation({ index: st.index, id: st.id, label: st.label, doorMs: currentStationDoorMs, room })
    results.push(res)
    currentResult = null
    if (stIdx + 1 < CARD_STATIONS.length) beginStation(stIdx + 1)
    else finishAll()
  }

  function finishAll() {
    active = false
    mode = 'done'
    setStageOverrides(null)
    const now = nowClock()
    const base: Omit<CardReport, 'lines'> = {
      v: 1,
      aa,
      firstPictureMs: meter.firstPictureMs(),
      doorMs: doorMsList.slice(),
      totalMs: Math.max(0, Math.round(now - meter.startMs)),
      dpr: typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1,
      viewport: typeof window !== 'undefined' ? { w: window.innerWidth, h: window.innerHeight } : { w: 0, h: 0 },
      ua: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      canvases: meter.snapshotCanvases(),
      totals: meter.totals(),
      stations: results,
      channels,
    }
    const report: CardReport = { ...base, lines: formatCardReport(base) }
    meter.uninstall()
    ui.phase = 'done'
    ui.report = report
    if (typeof window !== 'undefined') (window as unknown as { __card?: CardReport }).__card = report
    host.onDone?.(report)
  }

  function stepAction(act: StationAction, wallDt: number): { inp: Input; done: boolean } {
    const s = host.state()
    if (act.kind === 'stand') {
      timer += wallDt
      return { inp: NO_INPUT, done: timer >= act.sec * timeScale }
    }
    if (act.kind === 'walk') {
      timer += wallDt
      const g = guideInput({ x: s.hero.x, y: s.hero.y }, act.to)
      return { inp: g.input, done: g.arrived || timer >= act.sec * timeScale }
    }
    if (act.kind === 'swing') {
      swingGap -= wallDt
      if (swingsDone >= act.count) {
        return { inp: NO_INPUT, done: swingGap <= 0 }
      }
      if (swingGap <= 0) {
        swingsDone++
        swingGap = 0.42 * timeScale
        return { inp: { ...NO_INPUT, aPress: true }, done: false }
      }
      return { inp: NO_INPUT, done: false }
    }
    if (act.kind === 'push') {
      timer += wallDt
      return { inp: { ...NO_INPUT, move: { x: act.dx, y: act.dy } }, done: timer >= act.sec * timeScale }
    }
    if (act.kind === 'warp') {
      // Handled directly in `step()` before `stepAction()`.
      return { inp: NO_INPUT, done: true }
    }
    // flip
    if (!flippedThisStep) {
      flippedThisStep = true
      host.flipSide(act.to)
    }
    timer += wallDt
    return { inp: NO_INPUT, done: timer >= act.hold * timeScale }
  }

  return {
    step(nowMs: number, dt: number): Input | null {
      if (!active) return null
      meter.markFirstPicture(nowMs)
      // Use real wall-clock elapsed (capped at 0.5 s) for tour durations so slow software renderers
      // stay near 1 minute instead of stretching 3-4x under simulation dt clamping.
      const wallDt = lastStepMs > 0 ? Math.max(0, Math.min(0.5, (nowMs - lastStepMs) / 1000)) : dt
      lastStepMs = nowMs
      if (mode === 'intro') {
        timer += wallDt
        if (timer >= INTRO_SEC * timeScale) beginStation(0)
        return NO_INPUT
      }
      if (mode === 'entering') return NO_INPUT
      if (mode === 'settle') {
        timer += wallDt
        // Brief 1-step micro-nudge (and return) right after `enterMap` wakes Q2's hush so enemies patrol live
        // during measurement without knocking Station 6 off alignment with its push block.
        let settleInp: Input = NO_INPUT
        if (!curStation().terrace && nudgeFrames < 2) {
          settleInp = { ...NO_INPUT, move: { x: nudgeFrames === 0 ? 0.25 : -0.25, y: 0 } }
          nudgeFrames++
        }
        if (timer >= curStation().settleSec * timeScale) {
          timer = 0
          mode = 'steps'
          meter.beginStation()
        }
        return settleInp
      }
      if (mode === 'room') {
        probeTimer += wallDt
        if (probeTimer >= PROBE_SEC * timeScale && probeCount >= 2) {
          const sum = summarizeFrameTimes(probeSamples, probeCount)
          if (sum.medianMs <= ROOM_CEIL_MS) {
            probeBest = probeMult
            if (probeMult < 4) {
              probeMult++
              probeCount = 0
              probeTimer = 0
              return NO_INPUT
            }
          }
          const st = curStation()
          if (st.channelProbe && currentResult) {
            stationRoomBest = probeBest
            channels.push({
              label: 'MULT 3 / 6L',
              medianMs: currentResult.medianMs,
              p95Ms: currentResult.p95Ms,
              room: stationRoomBest,
            })
            startChannelSweep(0)
          } else {
            finishStation(probeBest)
          }
        }
        return NO_INPUT
      }
      if (mode === 'channel') {
        probeTimer += wallDt
        if (probeTimer >= CHANNEL_SEC * timeScale && probeCount >= 2) {
          const sum = summarizeFrameTimes(probeSamples, probeCount)
          const spec = CHANNEL_SWEEPS[channelIdx]!
          if (probeMult === 1) {
            const baseMed = sum.medianMs
            const baseP95 = sum.p95Ms
            if (baseMed <= ROOM_CEIL_MS) {
              // Probe x2..x3 headroom under this channel override
              probeBest = 1
              probeMult = 2
              probeCount = 0
              probeTimer = 0
              channels.push({ label: spec.label, medianMs: baseMed, p95Ms: baseP95, room: 1 })
              return NO_INPUT
            }
            channels.push({ label: spec.label, medianMs: baseMed, p95Ms: baseP95, room: 1 })
            startChannelSweep(channelIdx + 1)
            return NO_INPUT
          }
          if (sum.medianMs <= ROOM_CEIL_MS) {
            probeBest = probeMult
            if (channels.length > 0) channels[channels.length - 1]!.room = probeBest
            if (probeMult < 4) {
              probeMult++
              probeCount = 0
              probeTimer = 0
              return NO_INPUT
            }
          }
          startChannelSweep(channelIdx + 1)
        }
        return NO_INPUT
      }
      // Execute current station step
      const st = curStation()
      const act = st.steps[stepIdx]
      if (!act) {
        if (st.roomProbe) {
          currentResult = meter.endStation({ index: st.index, id: st.id, label: st.label, doorMs: currentStationDoorMs, room: null })
          startRoomProbe()
        } else {
          finishStation(null)
        }
        return NO_INPUT
      }
      if (act.kind === 'warp') {
        stepIdx++
        timer = 0
        swingsDone = 0
        swingGap = 0
        flippedThisStep = false
        mode = 'entering'
        doorStartMs = nowClock()
        awaitingDoorDraw = false
        void host.enterStation(st.map, act.at, false).then(() => {
          if (!active) return
          if (act.dir) host.state().hero.dir = act.dir
          awaitingDoorDraw = true
          mode = 'steps'
        })
        return NO_INPUT
      }
      const { inp, done } = stepAction(act, wallDt)
      if (done) {
        stepIdx++
        timer = 0
        swingsDone = 0
        swingGap = 0
        flippedThisStep = false
      }
      return inp
    },

    afterDraw(nowMs: number) {
      if (!active) return
      if (awaitingDoorDraw) {
        awaitingDoorDraw = false
        const elapsedDoor = Math.max(0, Math.round(nowClock() - doorStartMs))
        doorMsList.push(elapsedDoor)
        if (currentStationDoorMs === 0) currentStationDoorMs = elapsedDoor
      }
      const frameMs = lastDrawMs > 0 ? Math.max(0, nowMs - lastDrawMs) : 0
      lastDrawMs = nowMs
      if (mode === 'steps') {
        if (frameMs > 0) meter.recordFrame(frameMs)
        return
      }
      if (mode === 'room' || mode === 'channel') {
        if (mode === 'channel' && channelWarmup) {
          // Skip the first draw after switching stage overrides so a 1-frame `resize()` rebuild doesn't skew the median.
          channelWarmup = false
          return
        }
        const t0 = nowClock()
        for (let k = 1; k < probeMult; k++) host.redrawExtra()
        const extraMs = Math.max(0, nowClock() - t0)
        const sample = frameMs > 0 ? frameMs + extraMs : extraMs
        if (sample > 0 && probeCount < probeSamples.length) probeSamples[probeCount++] = sample
      }
    },

    isActive: () => active,

    abort() {
      if (!active) return
      active = false
      mode = 'done'
      setStageOverrides(null)
      meter.uninstall()
    },

    againNoAA() {
      try { sessionStorage.setItem(CARD_SESSION_KEY, 'noaa') } catch { /* private */ }
      if (typeof location !== 'undefined') location.replace('/')
    },

    back() {
      this.abort()
      try { sessionStorage.removeItem(CARD_SESSION_KEY) } catch { /* private */ }
      if (typeof location !== 'undefined') location.replace('/')
    },
  }
}
