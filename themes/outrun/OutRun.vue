<template>
  <canvas ref="canvas" class="outrun-canvas" />
  <EscHold :is-active="escActive" :paused="paused" :show-paused="false" @tap="togglePause" @hold="quit" />
</template>

<script setup lang="ts">
/**
 * Nova & Rex' Drive to the Mountains: the loop, input and sound around
 * engine.ts (rules), renderer.ts (pictures) and banter.ts (what the two of
 * them say). Phases: `attract` (autopilot behind the title),
 * `radio` (PICK A TAPE, the road keeps rolling behind it), `play`
 * (countdown, the run, TIME UP or GOAL) and `over` (the landing shows the
 * result; the car cruises on).
 *
 * Keys: ← → / A D steer, ↑ / W / Space gas, ↓ / S brake, Shift / X / E turbo
 * overdrive, M radio, P or an Esc tap pause, a 3 s Esc hold quits. Touch: the
 * car accelerates by itself, drag anywhere to steer (analog, relative to where
 * the finger went down), tap BOOST when charged, a second finger brakes, tap
 * the radio readout to change track.
 */
import EscHold from '../base/EscHold.vue'
import { safeBottom } from '../base/safeBottom'
import {
  SEG_LEN, createGame, stepGame, autopilot, totalScore, stageDef, stageWeather, MAX_SPEED, TURBO_MIN,
  type OutrunState, type OutrunEvent, type OutrunInput, type OutrunResult,
} from './engine'
import { createRenderer, type Message, type OutrunRenderer, type FrameUI } from './renderer'
import { loadArt } from './art'
import { createBanter, cueBanter, stepBanter, spokenLine, goalCueForNode, type Cue } from './banter'
import { CREAM, GOLD, ORANGE, RED, TEAL } from './color'
import { createAudio, TRACK_NAMES, type OutrunAudio } from './audio'
import {
  ENDINGS_STORAGE_KEY, SPLITS_STORAGE_KEY, beatPulse, evaluateSplit, formatSplitDelta,
  lookupStageGhost, parseEndings, parseSplitStore, radioCueForStation, recordEnding,
  sampleGhostPose, serializeEndings, serializeSplitStore, stationBeatDef,
  type EndingLetter, type SplitRecord, type SplitStore,
} from './records'
import { STATION_NAMES } from '~/themes/radio/catalog'

const emit = defineEmits<{
  phase: [phase: 'attract' | 'radio' | 'play' | 'over']
  over: [result: OutrunResult]
  paused: [value: boolean]
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const paused = ref(false)

const RADIO_TIME = 10
/** Seconds the ending card stays up before the result panel comes over it. */
const GOAL_HOLD = 8

let renderer: OutrunRenderer | null = null
let audio: OutrunAudio | null = null
let state: OutrunState = attractGame()
let phase: 'attract' | 'radio' | 'play' | 'over' = 'attract'
let raf = 0
let last = 0
let messages: Message[] = []
let shake = 0
/** What Nova and Rex say on this run; a new one for every run. */
let banter = createBanter(seed())
/** Seconds at full speed (the two of them notice), weather banter latch, storm lightning timer. */
let fastT = 0
let lowCued = false
let weatherCuedCol = -1
let lightning = 0
let nextBolt = 4
let radioIndex = 0
/** Select-screen memory (local 0–2 + OFF); the music itself is global. */
const radio = useRadio()
let radioTimer = RADIO_TIME
let endT = 0
let ended = false
/** Seconds since GO, to nudge a keyboard player who has not found the gas. */
let sinceGo = -1
let reduced = false
let touchMode = false
/** Per-route PB split times + Ghost Pace Car traces, and discovered postcard endings. */
let splitStore: SplitStore = {}
let discoveredEndings: EndingLetter[] = []
let activeGhost: SplitRecord | null = null
let splitDeltas: (number | null)[] = []
let newPbSplits: boolean[] = []
let checkpointCard: NonNullable<FrameUI['checkpointCard']> | null = null
let goalUnlock: { letter: EndingLetter, isNew: boolean } | null = null
let radioBeatOrigin = 0

const keys: Record<string, boolean> = {}
let steerId: number | null = null
/** What holds the wheel, and the brake: 'touch' or 'pen'. */
let steerType = ''
let brakeType = ''
let steerStartX = 0
let steerStartY = 0
let steerStartT = 0
let steerValue = 0
let brakeId: number | null = null
/** Pulse timer when a touch player taps the BOOST pad. */
let touchBoostT = 0

function seed() {
  return (Math.random() * 1e9) | 0
}

/** The attract loop starts past the start gantry, already at speed. */
function attractGame(): OutrunState {
  const g = createGame(seed(), { countdown: false })
  for (let t = 0; t < 4; t += 1 / 30) stepGame(g, 1 / 30, autopilot(g), true)
  return g
}

function setPhase(p: typeof phase) {
  phase = p
  emit('phase', p)
}

function say(text: string, color: string, life = 1.6, sub?: string, big = false) {
  // A big call (3, 2, 1, GO, TIME UP) replaces the last one; a repeat restarts.
  messages = messages.filter(m => m.text !== text && !(big && m.big))
  messages.push({ text, sub, color, t: 0, life, big })
  if (messages.length > 3) messages.shift()
}

// React to global radio station switches while driving (M key or widget or canvas tap).
watch(() => radio.station.value, (next, prev) => {
  radioBeatOrigin = performance.now() / 1000
  if (phase !== 'play' || state.status !== 'run' || next === prev) return
  talk(radioCueForStation(next))
})

watch(() => radio.muted.value, (muted) => {
  if (!muted) radioBeatOrigin = performance.now() / 1000
})

// ------------------------------------------------------------- the loop

function frame(nowMs: number) {
  raf = requestAnimationFrame(frame)
  if (!renderer) return
  const now = nowMs / 1000
  const dt = Math.min(0.05, last ? now - last : 1 / 60)
  last = now
  if (paused.value) return

  if (touchBoostT > 0) touchBoostT = Math.max(0, touchBoostT - dt)
  if (lightning > 0) lightning = Math.max(0, lightning - dt * 5.5)

  const curWeather = stageWeather(state.col, state.node)
  if (curWeather === 'storm' && !state.inTunnel && !reduced && phase === 'play') {
    nextBolt -= dt
    if (nextBolt <= 0) {
      lightning = 1
      nextBolt = 5.5 + Math.random() * 6.5
      audio?.play('thunder')
    }
  } else {
    nextBolt = Math.min(nextBolt, 3.5)
  }

  if (phase === 'attract' || phase === 'radio') {
    stepGame(state, dt, autopilot(state), true)
    if (phase === 'radio') {
      radioTimer -= dt
      if (radioTimer <= 0) beginRun()
    }
  } else if (phase === 'play' || phase === 'over') {
    handleEvents(stepGame(state, dt, readInput(), false))
    tickRun(dt)
    const rainLevel = curWeather === 'storm' ? 1 : curWeather === 'rain' ? 0.65 : 0
    audio?.updateEngine({
      rpm: state.rpm,
      throttle: state.throttle,
      speed: state.speed / MAX_SPEED,
      gear: state.gear,
      skid: state.skid,
      drift: Math.abs(state.drift),
      draft: state.draft,
      boost: state.boostT > 0 ? Math.min(1, state.boostT) : 0,
      rain: rainLevel,
      offroad: state.offroad,
      running: phase === 'play' || state.status === 'goal',
      tunnel: state.inTunnel,
      scrape: state.scrape !== 0,
    })
  }

  for (const m of messages) m.t += dt
  messages = messages.filter(m => m.t < m.life)
  if (checkpointCard) {
    checkpointCard.t += dt
    if (checkpointCard.t >= checkpointCard.life) checkpointCard = null
  }
  shake = Math.max(0, shake - dt * 2.6)
  if (phase === 'play') stepBanter(banter, dt, state.status === 'countdown')

  const radioActive = !radio.muted.value && radio.started.value && !paused.value
  const beatStation = phase === 'radio'
    ? (radioIndex >= 0 ? radioIndex + radio.outrunOffset : 0)
    : radio.station.value
  const beatDef = stationBeatDef(beatStation)
  const pulse = beatPulse(now, radioBeatOrigin, beatStation, radioActive, reduced)

  let ghost: FrameUI['ghost'] = null
  if (phase === 'play' && state.status === 'run' && activeGhost?.ghost) {
    const pose = sampleGhostPose(activeGhost.ghost, state.stageT, state.stageStartSeg)
    if (pose) ghost = { z: pose.segPos * SEG_LEN, relX: pose.relX }
  }

  const ui: FrameUI = {
    now,
    dt,
    phase,
    reduced,
    touch: touchMode,
    braking: phase === 'play' && readInput().brake,
    messages,
    talk: phase === 'play' ? spokenLine(banter) : null,
    // Select screen shows the local 3 + OFF; the in-run HUD shows the true
    // global station (M / taps can move it off the OutRun block mid-run).
    radioIndex: phase === 'radio' ? radioIndex : radio.station.value,
    radioNames: phase === 'radio' ? TRACK_NAMES : STATION_NAMES,
    radioTimer,
    shake,
    paused: paused.value,
    touchSteer: touchMode && phase === 'play' ? { active: steerId !== null, value: steerValue } : undefined,
    lightning,
    radioBeat: { pulse, accent: beatDef.accent, secondary: beatDef.secondary, active: radioActive },
    ghost,
    checkpointCard,
    discoveredEndings,
  }
  const t0 = performance.now()
  renderer.draw(state, ui)
  drawMs = drawMs * 0.9 + (performance.now() - t0) * 0.1
}

let drawMs = 0
/** Dev-only handle for headless checks: read the state, fast-forward on autopilot. */
function exposeDevHook() {
  if (!import.meta.dev) return
  ;(window as unknown as Record<string, unknown>).__outrun = {
    get state() { return state },
    get phase() { return phase },
    get drawMs() { return drawMs },
    jump(col: number, node: number) {
      state = createGame(seed(), { countdown: false, col, node })
      renderer?.resetCamera()
    },
    ff(seconds: number, drive = true) {
      for (let t = 0; t < seconds; t += 1 / 60) {
        handleEvents(stepGame(state, 1 / 60, drive ? autopilot(state) : readInput(), phase !== 'play'))
        tickRun(1 / 60)
        for (const m of messages) m.t += 1 / 60
        messages = messages.filter(m => m.t < m.life)
      }
      renderer?.resetCamera()
    },
  }
}

/** Run-level timers: the gas nudge after GO, weather banter, and the hand-over after TIME UP or the goal. */
function tickRun(dt: number) {
  if (sinceGo >= 0 && phase === 'play') {
    sinceGo += dt
    if (sinceGo > 1.4) {
      if (!touchMode && state.speed < MAX_SPEED * 0.03) say('HOLD ↑ FOR GAS', RED, 2.2)
      sinceGo = -1
    }
  }
  // A long stretch flat out is worth a word.
  if (phase === 'play' && state.status === 'run' && state.speed > MAX_SPEED * 0.93) {
    fastT += dt
    if (fastT > 6) {
      talk('fast')
      fastT = -30
    }
  } else if (fastT > 0) fastT = 0
  // Weather remark after settling into a dramatic weather stage.
  if (phase === 'play' && state.status === 'run' && state.stageT > 8 && weatherCuedCol !== state.col) {
    const w = stageWeather(state.col, state.node)
    if (w !== 'clear') {
      weatherCuedCol = state.col
      talk('weather')
    }
  }
  if (phase === 'play' && ended) {
    endT += dt
    const done = state.status === 'goal' ? endT > GOAL_HOLD : (endT > 1.2 && state.speed < MAX_SPEED * 0.02) || endT > 4
    if (done) finish(state.status === 'goal' ? 'goal' : 'timeup')
  }
}

function readInput(): OutrunInput {
  let steer = 0
  if (keys.ArrowLeft || keys.KeyA) steer -= 1
  if (keys.ArrowRight || keys.KeyD) steer += 1
  if (steerId !== null) steer += steerValue
  const brake = !!(keys.ArrowDown || keys.KeyS) || brakeId !== null
  // Touch drives with the throttle open; keys need ↑.
  const gas = touchMode ? !brake : !!(keys.ArrowUp || keys.KeyW || keys.Space)
  const boost = !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyX || keys.KeyE) || touchBoostT > 0
  return { steer: Math.max(-1, Math.min(1, steer)), gas, brake, boost }
}

/** Hand the two of them something to talk about (banter.ts decides whether they do). */
function talk(cue: Cue) {
  if (phase === 'play') cueBanter(banter, cue)
}

function handleEvents(events: OutrunEvent[]) {
  for (const e of events) {
    switch (e.type) {
      case 'countdown':
        say(String(e.n), CREAM, 0.9, undefined, true)
        audio?.play('count')
        break
      case 'go':
        say('GO!', GOLD, 1.1, stageDef(state.col, state.node).name, true)
        audio?.play('go')
        talk('go')
        sinceGo = 0
        break
      case 'crash':
        shake = e.kind === 'bump' ? 0.45 : 1
        audio?.play(e.kind)
        talk(e.kind)
        renderer?.sparksAtCar(e.kind === 'bump' ? 12 : 30)
        if (e.kind === 'tumble') say('WIPEOUT', RED, 1.8)
        break
      case 'close':
        say(
          e.chain >= 8 ? `MAX CHAIN ×8 +${e.points}` : e.chain > 1 ? `CLOSE ×${e.chain} +${e.points}` : `CLOSE +${e.points}`,
          e.chain >= 4 ? TEAL : GOLD,
          1.15,
        )
        audio?.play('close', e.chain)
        talk(e.chain >= 4 ? 'chain' : 'close')
        break
      case 'drift-boost':
        say(e.level === 2 ? `SUPER DRIFT +${e.points}` : `DRIFT BOOST +${e.points}`, e.level === 2 ? TEAL : ORANGE, 1.35)
        audio?.play('drift', e.level)
        renderer?.sparksAtCar(e.level === 2 ? 18 : 10, e.level === 2 ? TEAL : GOLD)
        renderer?.backfire()
        talk('drift')
        break
      case 'slingshot':
        say(`SLINGSHOT! +${e.points}`, GOLD, 1.35)
        audio?.play('slingshot')
        renderer?.sparksAtCar(14, GOLD)
        renderer?.backfire()
        talk('draft')
        break
      case 'turbo':
        if (e.on) {
          say('TURBO OVERDRIVE!', TEAL, 1.5)
          shake = Math.max(shake, 0.32)
          audio?.play('turbo')
          renderer?.sparksAtCar(22, TEAL)
          renderer?.backfire()
          talk('turbo')
        }
        break
      case 'rival-near':
        say('RIVAL AHEAD', RED, 2.2, e.rival.name)
        audio?.play('rival')
        talk('rival')
        break
      case 'rival-beat':
        say('RIVAL BEATEN!', GOLD, 2.4, `${e.rival.name} +${e.points}`)
        audio?.play('rival-win')
        renderer?.sparksAtCar(20, GOLD)
        talk('rival-win')
        break
      case 'landmark':
        say(e.landmark.name, CREAM, 2.1, `SCENIC BONUS +${e.points}`)
        audio?.play('landmark')
        talk('landmark')
        break
      case 'pass':
        audio?.pass(e.dx, state.speed / MAX_SPEED)
        break
      case 'backfire':
        renderer?.backfire()
        audio?.play('backfire')
        talk('backfire')
        break
      case 'scrape':
        shake = Math.max(shake, 0.3)
        audio?.play('scrape')
        talk('scrape')
        break
      case 'tunnel':
        if (e.on) talk('tunnel')
        break
      case 'fork':
        say(`${e.side < 0 ? '◀' : ''} ${stageDef(e.col, e.node).name} ${e.side > 0 ? '▶' : ''}`.trim(), CREAM, 1.8)
        talk(e.side < 0 ? 'fork-left' : 'fork-right')
        break
      case 'checkpoint': {
        const evalRes = evaluateSplit(splitStore, e.routePrefix, e.splitTime, e.ghost)
        splitStore = evalRes.nextStore
        if (evalRes.isNewPb) {
          try { localStorage.setItem(SPLITS_STORAGE_KEY, serializeSplitStore(splitStore)) } catch { /* private mode */ }
        }
        splitDeltas.push(evalRes.delta)
        newPbSplits.push(evalRes.isNewPb)
        const badge = formatSplitDelta(evalRes.delta, evalRes.isNewPb)
        const nextStage = stageDef(e.col, e.node)
        say('CHECKPOINT', GOLD, 2.8, `EXTENDED PLAY +${e.extend}S · ${badge.text}`)
        checkpointCard = {
          t: 0,
          life: 3.4,
          deltaText: badge.text,
          deltaColor: badge.color,
          isNewPb: evalRes.isNewPb,
          stageName: nextStage.name,
          col: e.col,
          node: e.node,
        }
        activeGhost = lookupStageGhost(splitStore, state.route)
        audio?.play('checkpoint')
        talk(`stage:${nextStage.biome}`)
        break
      }
      case 'warn':
        audio?.play('warn')
        if (!lowCued) {
          lowCued = true
          talk('low')
        }
        break
      case 'timeup':
        say('TIME UP', RED, 3.5, undefined, true)
        audio?.play('timeup')
        talk('timeup')
        ended = true
        endT = 0
        break
      case 'goal': {
        const evalRes = evaluateSplit(splitStore, e.routePrefix, e.splitTime, e.ghost)
        splitStore = evalRes.nextStore
        if (evalRes.isNewPb) {
          try { localStorage.setItem(SPLITS_STORAGE_KEY, serializeSplitStore(splitStore)) } catch { /* private mode */ }
        }
        splitDeltas.push(evalRes.delta)
        newPbSplits.push(evalRes.isNewPb)
        const badge = formatSplitDelta(evalRes.delta, evalRes.isNewPb)
        const unlocked = recordEnding(discoveredEndings, e.node)
        discoveredEndings = unlocked.endings
        goalUnlock = { letter: unlocked.letter, isNew: unlocked.isNew }
        try { localStorage.setItem(ENDINGS_STORAGE_KEY, serializeEndings(discoveredEndings)) } catch { /* private mode */ }
        checkpointCard = null
        activeGhost = null
        say('GOAL!', GOLD, 4.5, `${badge.text} · TIME BONUS ${e.timeBonus}`, true)
        audio?.play('goal')
        talk(goalCueForNode(e.node))
        ended = true
        endT = 0
        break
      }
      case 'shift':
        break
      case 'offroad':
        if (e.on) talk('offroad')
        break
    }
  }
}

// ------------------------------------------------------------ game flow

function toRadio() {
  if (!audio) audio = createAudio()
  audio.start()
  radioTimer = RADIO_TIME
  if (phase !== 'attract' && phase !== 'over') return
  if (phase === 'over') {
    state = attractGame()
    renderer?.resetCamera()
  }
  messages = []
  setPhase('radio')
  if (radioIndex >= 0) radio.playOriginStation('outrun', radioIndex)
}

function beginRun() {
  if (phase !== 'radio') return
  try { localStorage.setItem('outrunRadio', String(radioIndex)) } catch { /* private mode */ }
  state = createGame(seed())
  banter = createBanter(seed())
  fastT = 0
  lowCued = false
  weatherCuedCol = -1
  lightning = 0
  nextBolt = 4
  renderer?.resetCamera()
  messages = []
  ended = false
  endT = 0
  sinceGo = -1
  splitDeltas = []
  newPbSplits = []
  checkpointCard = null
  goalUnlock = null
  activeGhost = lookupStageGhost(splitStore, [0])
  radioBeatOrigin = performance.now() / 1000
  paused.value = false
  emit('paused', false)
  clearInput()
  setPhase('play')
  if (radioIndex < 0) {
    if (!radio.muted.value) radio.toggleMute()
  } else {
    radio.playOriginStation('outrun', radioIndex)
    if (radio.muted.value) radio.toggleMute()
    else radio.ensurePlaying()
    radio.setFull()
  }
}

function cycleRadio() {
  radio.next()
  audio?.play('select')
}

function chooseRadio(i: number) {
  radioIndex = (i + TRACK_NAMES.length) % TRACK_NAMES.length
  radio.playOriginStation('outrun', radioIndex)
  audio?.play('select')
}

function finish(reason: OutrunResult['reason']) {
  if (phase !== 'play') return
  paused.value = false
  emit('paused', false)
  setPhase('over')
  clearInput()
  if (reason !== 'goal') audio?.silenceEngine()
  const route = state.route.map((n, c) => stageDef(c, n).name)
  const splits = state.status === 'goal' ? state.splits : [...state.splits, state.stageT]
  emit('over', {
    score: totalScore(state),
    reason,
    route,
    routeNodes: [...state.route],
    stage: state.col + 1,
    splits,
    splitDeltas: [...splitDeltas],
    newPbSplits: [...newPbSplits],
    node: state.node,
    endingLetter: reason === 'goal' ? goalUnlock?.letter : undefined,
    isNewEnding: reason === 'goal' ? goalUnlock?.isNew : false,
    discoveredEndings: [...discoveredEndings],
    maxChain: state.maxChain,
    drifts: state.drifts,
    drafts: state.drafts,
    rivalsBeaten: state.rivalsBeaten,
    landmarksSeen: state.landmarksSeen,
    topKmh: state.topKmh,
  })
}

function quit() {
  if (phase !== 'play') return
  paused.value = false
  emit('paused', false)
  audio?.suspend(false)
  radio.suspend(false)
  finish('quit')
}

function escActive() {
  return phase === 'play'
}

function togglePause() {
  if (phase !== 'play') return
  paused.value = !paused.value
  emit('paused', paused.value)
  audio?.suspend(paused.value)
  radio.suspend(paused.value)
  clearInput()
}

defineExpose({ togglePause, quit })

function clearInput() {
  for (const k of Object.keys(keys)) keys[k] = false
  steerId = null
  brakeId = null
  steerValue = 0
  touchBoostT = 0
}

// ---------------------------------------------------------------- input

function isInteractive(el: EventTarget | null) {
  const e = el as HTMLElement | null
  return !!e?.closest?.('a, button')
}

const GAME_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight', 'KeyX', 'KeyE',
])

function onKeyDown(e: KeyboardEvent) {
  if (isInteractive(e.target)) return
  if (e.code === 'Escape') return
  if (e.key !== 'Unidentified') touchMode = false
  if (e.code === 'KeyP' && !e.repeat) {
    if (phase === 'play') {
      e.preventDefault()
      togglePause()
    }
    return
  }
  if (e.code === 'KeyM' && !e.repeat && phase === 'radio') {
    chooseRadio(radioIndex + 1)
    return
  }
  if (phase === 'radio') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') chooseRadio(radioIndex - 1)
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') chooseRadio(radioIndex + 1)
    else if (e.code === 'Digit1') chooseRadio(0)
    else if (e.code === 'Digit2') chooseRadio(1)
    else if (e.code === 'Digit3') chooseRadio(2)
    else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) beginRun()
    if (GAME_KEYS.has(e.code) || e.code === 'Enter') e.preventDefault()
    return
  }
  if (e.code === 'Enter' && !e.repeat && (phase === 'attract' || phase === 'over')) {
    if (radioIndex < 0) radioIndex = 0
    toRadio()
    return
  }
  if (phase !== 'play') return
  keys[e.code] = true
  if (GAME_KEYS.has(e.code)) e.preventDefault()
}

function onKeyUp(e: KeyboardEvent) {
  keys[e.code] = false
}

function onPointerDown(e: PointerEvent) {
  if (isInteractive(e.target)) return
  if (e.pointerType !== 'mouse') touchMode = true
  if (phase === 'radio') {
    const i = renderer?.radioCardAt(e.clientX, e.clientY, TRACK_NAMES.length) ?? -1
    if (i >= 0) {
      if (i === radioIndex || e.pointerType !== 'mouse') {
        radioIndex = i
        beginRun()
      } else chooseRadio(i)
    }
    return
  }
  if (phase === 'play') {
    if (e.pointerType === 'mouse') return
    if (renderer?.boostHudHit(e.clientX, e.clientY)) {
      if (state.turbo >= TURBO_MIN) touchBoostT = 0.22
      return
    }
    if (renderer?.radioHudHit(e.clientX, e.clientY)) {
      cycleRadio()
      return
    }
    if (e.isPrimary && steerType === e.pointerType) steerId = null
    if (e.isPrimary && brakeType === e.pointerType) brakeId = null
    if (steerId === null) {
      steerId = e.pointerId
      steerType = e.pointerType
      steerStartX = e.clientX
      steerValue = 0
    } else if (e.pointerId !== steerId) {
      brakeId = e.pointerId
      brakeType = e.pointerType
    }
    return
  }
  steerId = e.pointerId
  steerStartX = e.clientX
  steerStartY = e.clientY
  steerStartT = performance.now()
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerId !== steerId || phase !== 'play') return
  const w = renderer?.width ?? window.innerWidth
  steerValue = Math.max(-1, Math.min(1, (e.clientX - steerStartX) / (w * 0.16)))
}

function onPointerUp(e: PointerEvent) {
  if (e.pointerId === brakeId) {
    brakeId = null
    return
  }
  if (e.pointerId !== steerId) return
  steerId = null
  steerValue = 0
  if (phase === 'attract' || phase === 'over') {
    const moved = Math.hypot(e.clientX - steerStartX, e.clientY - steerStartY)
    const quick = performance.now() - steerStartT < 450
    if (moved < 15 && quick) {
      if (radioIndex < 0) radioIndex = 0
      toRadio()
    }
  }
}

function onPointerCancel(e: PointerEvent) {
  if (e.pointerId === brakeId) brakeId = null
  if (e.pointerId === steerId) {
    steerId = null
    steerValue = 0
  }
}

function onVisibility() {
  if (document.hidden) {
    clearInput()
    if (phase === 'play' && !paused.value) togglePause()
    else { audio?.suspend(true); radio.suspend(true) }
  } else if (!paused.value) {
    audio?.suspend(false)
    radio.suspend(false)
  }
}

let resizeT: ReturnType<typeof setTimeout> | null = null
function resize() {
  const c = canvas.value
  if (!c || !renderer) return
  renderer.resize(c.clientWidth || window.innerWidth, c.clientHeight || window.innerHeight, window.devicePixelRatio || 1, safeBottom())
}
function onResize() {
  if (resizeT) clearTimeout(resizeT)
  resizeT = setTimeout(resize, 120)
}

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  touchMode = matchMedia('(hover: none) and (pointer: coarse)').matches
  try {
    const r = parseInt(localStorage.getItem('outrunRadio') ?? '0', 10)
    radioIndex = Number.isFinite(r) && r >= -1 && r < TRACK_NAMES.length ? r : 0
    splitStore = parseSplitStore(localStorage.getItem(SPLITS_STORAGE_KEY))
    discoveredEndings = parseEndings(localStorage.getItem(ENDINGS_STORAGE_KEY))
  } catch { /* private mode */ }
  radioBeatOrigin = performance.now() / 1000
  if (canvas.value) {
    renderer = createRenderer(canvas.value, loadArt())
    resize()
  }
  emit('phase', phase)
  exposeDevHook()
  raf = requestAnimationFrame(frame)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('resize', onResize)
  window.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerCancel)
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', onVisibility)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  if (resizeT) clearTimeout(resizeT)
  audio?.dispose()
  audio = null
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerCancel)
  window.removeEventListener('blur', clearInput)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<style>
.outrun-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  /* The pixel stage's buffer is at most 2× the CSS size; a 3× screen scales it the last step. */
  image-rendering: pixelated;
}
</style>
