/**
 * P6 ON TWOS (`docs/games/neon-shrine-offers.md`): adaptive render pacing for idle scenes.
 *
 * The engine still steps on every animation frame (0.06–0.15 ms) so input is never late; only
 * redundant full-screen redraws slow down while the scene is calm:
 *   1. Display cap: 60 / 90 Hz draw every frame (`n = 1`); 120 / 144 Hz draw every second (`n = 2`).
 *   2. On twos (`n` doubled → ~30 FPS) once the scene has been completely calm for 0.9 s.
 *      A phone already in 30 Hz low-power mode keeps `n = 1` here — never dropping to 15 FPS.
 *   3. At rest (~12 FPS, on the stop-motion pose clock) after 20 s of uninterrupted stillness.
 *   4. Any input, movement, foe near view, dialog, camera move, or air effect wakes the pacer
 *      immediately so the very same frame paints with zero latency.
 */

export type PaceMode = 'full' | 'twos' | 'rest'

export interface PaceFacts {
  /** Any key, stick, touch, or pointer active on this tick. */
  input: boolean
  /** Hero moving, rolling, swinging, spinning, airborne, or winding a spool. */
  heroBusy: boolean
  /** Current game mode (`'play'` required to slow down unless `onFront` is true). */
  mode: string
  /** Dialog, banner, warp fade, hit stop, screen shake, or flash active. */
  eventActive: boolean
  /** View turning, waiting on async load, or in dawn reveal. */
  viewBusy: boolean
  /** Camera focus moved since the previous frame. */
  cameraMoved: boolean
  /** Any living foe or active shot within the camera view + 2 tiles. */
  foeNear: boolean
  /** Any fast transient effect in the air (sparks, butterflies, confetti, slashes). */
  fxActive: boolean
  /** True while resting on `/` terrace with `front.k === 1`. */
  onFront?: boolean
  /** Optional per-frame override equivalent to calling `wake()`. */
  awake?: boolean
  /** Optional per-frame override equivalent to calling `glides()`. */
  gliding?: boolean
}

export interface PaceState {
  /** Last timestamps seen (ms). */
  lastNow: number
  /** Ring buffer of up to 30 recent valid frame gaps (ms). */
  gaps: number[]
  gapIdx: number
  /** Timestamp (ms) when uninterrupted stillness began, or `null` while active. */
  calmSince: number | null
  /** Frames elapsed since the last rendered frame (0 right after drawing or waking). */
  sinceDraw: number
  /** Accumulated seconds since the last rendered frame, handed to `drawFrame`. */
  accumDt: number
  /** Current estimated display refresh rate (Hz). */
  hz: number
  /** Current active pacing mode. */
  mode: PaceMode
}

export interface PaceStep {
  /** Whether this rAF tick should render a frame. */
  draw: boolean
  /** Current stride (`1` = every frame, `2` = on twos, etc.). */
  n: number
  /** Current pace regime (`'full' | 'twos' | 'rest'`). */
  mode: PaceMode
  /** Estimated display refresh rate (Hz). */
  hz: number
  /** Accumulated dt (seconds) to pass to `drawFrame` when `draw` is true. */
  drawDt: number
}

/** Milliseconds of calm before dropping to on-twos (~30 FPS). */
export const IDLE_TWOS_MS = 900
/** Milliseconds of calm before dropping to resting (~12 FPS, on the pose clock). */
export const IDLE_REST_MS = 20_000
/** Hard upper clamp on any single simulation step (seconds). */
export const MAX_DT = 0.1
/** Maximum samples kept in the refresh-rate median window. */
const GAP_WINDOW = 30
/** Refresh-rate threshold below which the device is already in 30 Hz low-power mode. */
const LOW_POWER_HZ = 45

/** Shared latch timestamps (ms on `performance.now()` clock) for `wake()` and `glides()`. */
let wakeUntilMs = 0
let glideUntilMs = 0

function clockNow(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

/**
 * Hold full pace (60 Hz cap) for `seconds` — called by anything with motion of its own
 * (boss fall, door opening, G10 storm flash, cassette wipe, rockets, fading takes).
 * Extends (never shortens) any active wake window.
 */
export function wake(seconds: number, nowMs?: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0) return
  const until = (nowMs ?? clockNow()) + seconds * 1000
  if (until > wakeUntilMs) wakeUntilMs = until
}

/**
 * Hold pace at on-twos (~30 FPS) and never drop to 12 FPS resting while something glides
 * smoothly across the picture (critters in `render/life/`, walking ghosts).
 * Defaults to a 0.25 s latch so per-frame callers can call `glides()` with no arguments.
 */
export function glides(seconds = 0.25, nowMs?: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0) return
  const until = (nowMs ?? clockNow()) + seconds * 1000
  if (until > glideUntilMs) glideUntilMs = until
}

/** Reset shared `wake()` / `glides()` latches (used by `pacer.reset()` and tests). */
export function clearPaceLatches(): void {
  wakeUntilMs = 0
  glideUntilMs = 0
}

export function createPaceState(): PaceState {
  return {
    lastNow: 0,
    gaps: [],
    gapIdx: 0,
    calmSince: null,
    sinceDraw: 0,
    accumDt: 0,
    hz: 60,
    mode: 'full',
  }
}

/** True only when nothing interactive or urgent needs 60 Hz redraws. */
export function isCalm(f: PaceFacts): boolean {
  if (f.input || f.heroBusy || f.eventActive || f.viewBusy || f.cameraMoved || f.foeNear || f.fxActive) return false
  return f.mode === 'play' || !!f.onFront
}

/** Estimate display refresh rate (Hz) from the median of recent frame gaps (ms). */
export function estimateHz(gaps: readonly number[]): number {
  if (gaps.length < 3) return 60
  const sorted = gaps.slice().sort((a, b) => a - b)
  const mid = sorted.length >> 1
  const median = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) * 0.5
  if (!Number.isFinite(median) || median <= 0) return 60
  return Math.max(20, Math.min(240, 1000 / median))
}

/** Display cap stride: 30/60/90 Hz → 1; 120/144 Hz → 2 (caps high-refresh displays near 60 FPS). */
export function baseStride(hz: number): number {
  return Math.max(1, Math.floor(hz / 60 + 0.1))
}

/**
 * Snap a measured frame `dt` (seconds) to 1, 2, 3, or 4 exact display beats when within 12%,
 * preventing micro-stutter on whole-pixel cameras when browser timers jitter. Never exceeds `MAX_DT`.
 */
export function snapDt(rawDt: number, hz = 60): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0
  const clamped = Math.min(MAX_DT, rawDt)
  const beat = 1 / Math.max(20, hz)
  for (let k = 1; k <= 4; k++) {
    const target = k * beat
    if (Math.abs(clamped - target) <= target * 0.12) return Math.min(MAX_DT, target)
  }
  return clamped
}

/** Human-readable DEV MODE pace suffix (`''`, `' (ON TWOS)'`, or `' (RESTING)'`). */
export function paceTag(mode: PaceMode): string {
  return mode === 'rest' ? ' (RESTING)' : mode === 'twos' ? ' (ON TWOS)' : ''
}

function recordGap(state: PaceState, now: number): number {
  if (!Number.isFinite(now)) return 0
  if (state.lastNow <= 0 || now < state.lastNow) {
    state.lastNow = now
    return 0
  }
  const gap = now - state.lastNow
  state.lastNow = now
  // Ignore tab-hidden / debugger pauses (> 120 ms) and duplicate timestamps (<= 1 ms).
  if (gap > 1 && gap <= 120) {
    if (state.gaps.length < GAP_WINDOW) state.gaps.push(gap)
    else state.gaps[state.gapIdx] = gap
    state.gapIdx = (state.gapIdx + 1) % GAP_WINDOW
    state.hz = estimateHz(state.gaps)
  }
  return gap
}

/**
 * Pure pacing query (`P6 ON TWOS`): returns `n`, how many display frames elapse per rendered frame
 * at `now` (ms) given `facts` and `state`.
 *   - 60/90 Hz full: `1`; 120/144 Hz full: `2`.
 *   - After 0.9 s calm: doubled (`2 * baseN`), EXCEPT 30 Hz low-power displays stay `1` (never 15 FPS).
 *   - After 20 s calm: ~12 FPS (`max(1, round(hz / 12))`, or `max(2, round(hz / 12))` when `hz >= 24`).
 */
export function everyNth(now: number, facts: PaceFacts, state: PaceState): number {
  recordGap(state, now)
  const base = baseStride(state.hz)
  if (now < wakeUntilMs || facts.awake || !isCalm(facts)) {
    state.calmSince = null
    state.mode = 'full'
    return base
  }
  if (state.calmSince === null) state.calmSince = now
  const idleMs = Math.max(0, now - state.calmSince)
  const gliding = now < glideUntilMs || !!facts.gliding
  if (idleMs >= IDLE_REST_MS && !gliding) {
    state.mode = 'rest'
    return Math.max(base, Math.round(state.hz / 12))
  }
  if (idleMs >= IDLE_TWOS_MS) {
    state.mode = 'twos'
    // A phone already in 30 Hz low-power mode stays on every frame (30 FPS), never dropping to 15.
    return state.hz < LOW_POWER_HZ ? 1 : base * 2
  }
  state.mode = 'full'
  return base
}

/** Stateful wrapper for `Zelda.vue`'s rAF loop: tracks skip cadence, same-frame wakeup, and accumulated `drawDt`. */
export function createPacer() {
  const state = createPaceState()
  return {
    state,
    everyNth(now: number, facts: PaceFacts): number {
      return everyNth(now, facts, state)
    },
    step(now: number, stepDt: number, facts: PaceFacts): PaceStep {
      const wasCalm = state.calmSince !== null
      const n = everyNth(now, facts, state)
      state.accumDt += Math.max(0, stepDt)
      // Waking from calm or hitting stride `n` draws on THIS very frame (zero input latency).
      const woke = wasCalm && state.calmSince === null
      state.sinceDraw++
      if (woke || state.sinceDraw >= n) {
        const drawDt = state.accumDt
        state.sinceDraw = 0
        state.accumDt = 0
        return { draw: true, n, mode: state.mode, hz: state.hz, drawDt }
      }
      return { draw: false, n, mode: state.mode, hz: state.hz, drawDt: 0 }
    },
    snapDt(rawDt: number): number {
      return snapDt(rawDt, state.hz)
    },
    mode(): PaceMode {
      return state.mode
    },
    hz(): number {
      return state.hz
    },
    reset(): void {
      state.lastNow = 0
      state.gaps.length = 0
      state.gapIdx = 0
      state.calmSince = null
      state.sinceDraw = 0
      state.accumDt = 0
      state.hz = 60
      state.mode = 'full'
      clearPaceLatches()
    },
  }
}
