/**
 * G10 — THE LIGHTNING TAKES THE PRINT OFF (`docs/games/neon-shrine-offers.md`):
 * Pure, never-saved storm state machine for the Paperwood.
 *
 * - First storm triggers outdoors in the Paperwood once three Tape Decks (`deck.*`) have been heard;
 *   later visits/nights roll 1-in-4 after a cooldown.
 * - Each lightning flash strips the wood's print to bare card (`bare = 1`) for 0.24 s with a hard
 *   >= 1.6 s photosensitivity floor between any two flashes, followed by distance-graded rolling thunder.
 * - Under `reducedMotion`, zero sharp flashes fire: `bare` breathes smoothly 0 → 1 → 0 over 1.5 s,
 *   three times per storm.
 * - Pre-`pw.done`, an unprinted bare-card cutout of the Clockmaker (Alma & Mossa's father — the Man in
 *   the Hat) stands motionless during each flash along 11 stops leading to the rim of THE HEADS (`48.5, 48.5`),
 *   never moving while lit (`bare > 0.01`), lifting his hat once at stop 11 (`storm.home`), and vanishing
 *   from storms once `pw.done` is set.
 *
 * Pure module: zero DOM, zero Web Audio, zero renderer imports. Audio registers a rolling thunder sink
 * via `setThunderSink()` so `Zelda.vue` needs zero wiring.
 */
import type { GameState } from '../types'
import { setFlag } from './map'

/** Hard photosensitivity floor (seconds) between the start of any two lightning flashes. */
export const MIN_FLASH_GAP = 1.6
/** Duration (seconds) of one sharp bare-card lightning flash. */
export const FLASH_DUR = 0.24
/** Duration (seconds) of one smooth bare-card breath under `reducedMotion`. */
export const REDUCED_DUR = 1.5
/** Total gentle bare-card breaths per storm under `reducedMotion`. */
export const REDUCED_BREATHS = 3
/** Default Paperwood storm length (seconds). */
export const STORM_DURATION = 120
/** Deck threshold (`deck.*`) that triggers the first Paperwood storm. */
export const STORM_DECK_TRIGGER = 3

/**
 * Eleven verified open, walkable tiles in `world/paperwood.ts` (96×60), leading from the Leader/Tape Road
 * edge through the eastern clearing to the rim of THE HEADS (`warp:spine` at 47,48 — visible right across
 * the chasm from the Tape Road at 48,52 even before winding `pw.tape.down`).
 */
export const STORM_STOPS: ReadonlyArray<{ readonly x: number; readonly y: number }> = [
  { x: 82.5, y: 51.5 }, // 0: edge of THE LEADER where white unprinted trees meet the Tape Road
  { x: 76.5, y: 51.5 }, // 1: along the Tape Road's north fringe
  { x: 70.5, y: 51.5 }, // 2: entering THE HEADS' eastern clearing
  { x: 66.5, y: 49.5 }, // 3: among the dark pines north of the Tape Road
  { x: 63.5, y: 46.5 }, // 4: glade south of the Take-Up Reel
  { x: 59.5, y: 45.5 }, // 5: stepping west across the open clearing
  { x: 55.5, y: 45.5 }, // 6: north edge beside the middle tape head
  { x: 59.5, y: 48.5 }, // 7: turning south along the central glade
  { x: 57.5, y: 51.5 }, // 8: edge of the Tape Road east of the chasm
  { x: 54.5, y: 52.5 }, // 9: Tape Road approaching the Heads' rim
  { x: 48.5, y: 48.5 }, // 10 (11th stop): rim of THE HEADS beside the Spine drop — tips his hat once
]

export type ThunderSink = (dist: number) => void

let thunderSink: ThunderSink | null = null

/** Register (or clear) the audio module's distance-graded rolling thunder callback (`dist` in 0..1). */
export function setThunderSink(fn: ThunderSink | null) {
  thunderSink = fn
}

/** Fire rolling thunder at normalized distance `dist` (`0` = overhead crack, `1` = distant low rumble). */
export function emitThunder(dist: number) {
  if (!thunderSink) return
  thunderSink(Math.max(0, Math.min(1, Number.isFinite(dist) ? dist : 0.5)))
}

export interface StormFigure {
  x: number
  y: number
  /** Current 0-based stop index (`0..STORM_STOPS.length - 1`). */
  stop: number
  /** True on the 11th stop (rim of THE HEADS) when lifting his hat. */
  tip: boolean
  /** True only while the bare-card light reveals the unprinted cutout. */
  visible: boolean
}

export interface StormStep {
  active: boolean
  /** 0 = full print, 1 = bare unprinted cardstock. */
  bare: number
  /** 0..1 sharp flash intensity (always 0 under `reducedMotion`). */
  flash: number
  /** Non-null on the exact frame rolling thunder arrives (`0` = near, `1` = far). */
  thunder: number | null
  /** Clockmaker bare-card figure state, or null when no storm is active or after `pw.done`. */
  figure: StormFigure | null
}

export interface StormState {
  active: boolean
  firstDone: boolean
  wasInWood: boolean
  /** Seconds elapsed inside the current storm. */
  t: number
  /** Total duration of the current storm. */
  dur: number
  /** Remaining duration of the current sharp flash. */
  flashT: number
  /** Seconds since the start of the most recent flash (enforces `MIN_FLASH_GAP`). */
  sinceFlash: number
  /** Countdown until next lightning flash (normal motion). */
  nextFlash: number
  /** Remaining duration of the current smooth breath (`reducedMotion`). */
  breathT: number
  /** Breaths fired so far in this storm (`reducedMotion`). */
  breathsDone: number
  /** Countdown until next smooth breath (`reducedMotion`). */
  nextBreath: number
  /** Countdown until scheduled rolling thunder arrives (-1 = none pending). */
  thunderPending: number
  /** Normalized distance (0..1) of the pending thunder roll. */
  thunderDist: number
  /** Flashes fired in this storm. */
  flashes: number
  /** Cooldown (seconds) before another revisit/night storm may start. */
  cooldown: number
  /** Last tracked Paperwood night bucket for 1-in-4 later night rolls. */
  lastNight: number
  /** Clockmaker stop index (`0..10`), never saved. */
  stop: number
  /** Whether the hero has witnessed a bare-card reveal at the current stop. */
  litThisStop: boolean
  /** Whether the hero has already aligned stop 0 to their position on storm start. */
  aligned: boolean
  /** Deterministic PRNG state (mulberry32-style LCG). */
  rng: number
}

export function createStorm(seed = 0x51a7f00d): StormState {
  // Avalanche seed so consecutive integer seeds yield independent initial draws.
  let h = seed >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  const rng = ((h ^ (h >>> 16)) >>> 0) || 1
  return {
    active: false,
    firstDone: false,
    wasInWood: false,
    t: 0,
    dur: STORM_DURATION,
    flashT: 0,
    sinceFlash: MIN_FLASH_GAP,
    nextFlash: 2.5,
    breathT: 0,
    breathsDone: 0,
    nextBreath: 4.0,
    thunderPending: -1,
    thunderDist: 0.7,
    flashes: 0,
    cooldown: 0,
    lastNight: -1,
    stop: 0,
    litThisStop: false,
    aligned: false,
    rng,
  }
}

function nextRnd(storm: StormState): number {
  storm.rng = (Math.imul(storm.rng, 1664525) + 1013904223) >>> 0
  return storm.rng / 0x100000000
}

/** Count distinct Tape Decks (`deck.*`) heard so far. */
export function stormDeckCount(flags: Readonly<Record<string, unknown>>): number {
  let n = 0
  for (const k in flags) if (k.startsWith('deck.') && flags[k] === true) n++
  return n
}

/** Immediately start a Paperwood storm (used on trigger conditions and in deterministic tests/lab shots). */
export function triggerStorm(storm: StormState, reduced = false) {
  storm.active = true
  storm.firstDone = true
  storm.t = 0
  storm.dur = STORM_DURATION
  storm.flashT = 0
  storm.sinceFlash = MIN_FLASH_GAP
  storm.nextFlash = 2.2 + nextRnd(storm) * 2.0
  storm.breathT = 0
  storm.breathsDone = 0
  storm.nextBreath = reduced ? 3.0 : 4.0
  storm.thunderPending = -1
  storm.thunderDist = 0.85
  storm.flashes = 0
  storm.litThisStop = false
  storm.aligned = false
}

const QUIET: StormStep = { active: false, bare: 0, flash: 0, thunder: null, figure: null }

function resetStormOutdoors(storm: StormState) {
  storm.wasInWood = false
  storm.active = false
  storm.flashT = 0
  storm.breathT = 0
  storm.thunderPending = -1
}

/**
 * Advance the Paperwood storm by `dt` seconds. Pure with respect to renderer/audio — returns `bare` (0..1),
 * `flash` (0..1), optional `thunder` distance on the frame it arrives, and Clockmaker `figure` state.
 * Sets only non-blocking narrative flags (`storm.seen`, `storm.found`, `storm.home`) on `s.flags`.
 */
export function stepStorm(storm: StormState, s: GameState, dt: number, reduced = false): StormStep {
  if (s.map.id !== 'paperwood') {
    resetStormOutdoors(storm)
    return QUIET
  }
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.1, dt) : 0
  if (storm.cooldown > 0) storm.cooldown = Math.max(0, storm.cooldown - safeDt)

  const justEntered = !storm.wasInWood
  storm.wasInWood = true

  // Pause storm progression during dialogs, warps, pauses or cutscenes (never flash over text).
  if (s.mode !== 'play' || !!s.dialog) {
    return { active: storm.active, bare: 0, flash: 0, thunder: null, figure: null }
  }

  // Trigger check when quiet.
  if (!storm.active) {
    const decks = stormDeckCount(s.flags)
    if (!storm.firstDone && decks >= STORM_DECK_TRIGGER) {
      storm.firstDone = true
      triggerStorm(storm, reduced)
    } else if (storm.firstDone && storm.cooldown <= 0) {
      const nightBucket = Math.floor(s.elapsed / 180)
      const newNight = storm.lastNight >= 0 && nightBucket !== storm.lastNight
      storm.lastNight = nightBucket
      if ((justEntered || newNight) && nextRnd(storm) < 0.25) {
        triggerStorm(storm, reduced)
      } else if (justEntered) {
        storm.cooldown = 30
      }
    }
    if (!storm.active) return QUIET
  }

  // Align initial Clockmaker stop once if the hero starts closer to a mid-route stop (e.g. near THE WINDOW).
  const hasFigure = s.flags['pw.done'] !== true
  if (hasFigure && !storm.aligned) {
    storm.aligned = true
    if (storm.stop === 0 && !s.flags['storm.seen']) {
      let best = 0
      let bestD = Infinity
      // Pick the earliest stop closest to the hero within 22 tiles (excluding final stop 10 so the journey has steps).
      for (let i = 0; i < STORM_STOPS.length - 2; i++) {
        const st = STORM_STOPS[i]!
        const d = Math.hypot(s.hero.x - st.x, s.hero.y - st.y)
        if (d < bestD) { bestD = d; best = i }
      }
      if (bestD < 22) storm.stop = best
    }
  }

  storm.t += safeDt
  let bare = 0
  let flash = 0
  let thunder: number | null = null

  // Rolling thunder arrives after the lightning delay.
  if (storm.thunderPending >= 0) {
    storm.thunderPending -= safeDt
    if (storm.thunderPending <= 0) {
      thunder = storm.thunderDist
      storm.thunderPending = -1
    }
  }

  if (reduced) {
    // Reduced motion: zero sharp flashes; gentle 1.5 s bare-card breaths, three times per storm.
    storm.flashT = 0
    if (storm.breathT > 0) {
      storm.breathT = Math.max(0, storm.breathT - safeDt)
      const u = 1 - storm.breathT / REDUCED_DUR
      bare = storm.breathT > 0 ? 0.5 - 0.5 * Math.cos(Math.PI * 2 * u) : 0
    } else if (storm.breathsDone < REDUCED_BREATHS && storm.t < storm.dur - REDUCED_DUR) {
      storm.nextBreath -= safeDt
      if (storm.nextBreath <= 0) {
        storm.breathT = REDUCED_DUR
        storm.breathsDone++
        storm.nextBreath = 28 + nextRnd(storm) * 8
        const dist = storm.breathsDone === 2 ? 0.28 : 0.68
        storm.thunderDist = dist
        storm.thunderPending = REDUCED_DUR * 0.5
      }
    }
  } else {
    // Standard lightning: 0.24 s bare-card flash, strict >= 1.6 s gap between flash starts.
    storm.breathT = 0
    storm.sinceFlash += safeDt
    if (storm.flashT > 0) {
      storm.flashT = Math.max(0, storm.flashT - safeDt)
      if (storm.flashT > 0) {
        bare = 1
        flash = Math.min(1, storm.flashT / FLASH_DUR)
      }
    } else if (storm.t < storm.dur - 3) {
      storm.nextFlash -= safeDt
      if (storm.nextFlash <= 0 && storm.sinceFlash >= MIN_FLASH_GAP) {
        storm.flashT = FLASH_DUR
        storm.sinceFlash = 0
        storm.flashes++
        const progress = Math.min(1, storm.t / storm.dur)
        // Approaching -> overhead peak around mid-storm -> receding.
        const dist = Math.max(0.06, Math.min(1, Math.abs(progress - 0.52) * 1.85 + nextRnd(storm) * 0.14))
        storm.thunderDist = dist
        storm.thunderPending = 0.22 + dist * 2.05
        // Guarantee next flash never arrives before MIN_FLASH_GAP even under jitter.
        storm.nextFlash = Math.max(MIN_FLASH_GAP, 2.1 + nextRnd(storm) * 6.2)
        bare = 1
        flash = 1
      }
    }
  }

  // Clockmaker bare-card figure: strictly locked while lit (`bare > 0.01`), advances only in the dark.
  let figure: StormFigure | null = null
  if (hasFigure) {
    const lastIdx = STORM_STOPS.length - 1
    const cur = STORM_STOPS[storm.stop]!
    const distToStop = Math.hypot(s.hero.x - cur.x, s.hero.y - cur.y)

    if (bare <= 0.01 && storm.stop < lastIdx) {
      if (storm.litThisStop && distToStop <= 7.5) {
        // Under reducedMotion (3 gentle breaths = 2 dark transitions), stride dynamically so one storm reaches stop 10 (0 -> 5 -> 10).
        const stride = reduced
          ? Math.max(1, Math.ceil((lastIdx - storm.stop) / Math.max(1, REDUCED_BREATHS - storm.breathsDone)))
          : 1
        storm.stop = Math.min(lastIdx, storm.stop + stride)
        storm.litThisStop = false
      }
    }

    const pos = STORM_STOPS[storm.stop]!
    const visible = bare > 0.05
    const distNow = Math.hypot(s.hero.x - pos.x, s.hero.y - pos.y)
    let tip = false

    if (visible) {
      if (distNow <= 15) {
        storm.litThisStop = true
        if (s.flags['storm.seen'] !== true) setFlag(s, 'storm.seen')
      }
      if (storm.stop >= 5 && distNow <= 13 && s.flags['storm.found'] !== true) {
        setFlag(s, 'storm.found')
      }
      if (storm.stop === lastIdx && distNow <= 8.5) {
        tip = true
        if (s.flags['storm.home'] !== true) setFlag(s, 'storm.home')
      }
    }

    figure = { x: pos.x, y: pos.y, stop: storm.stop, tip, visible }
  }

  // Finish storm cleanly once duration elapses and no flash/breath/thunder remains.
  if (storm.t >= storm.dur && storm.flashT <= 0 && storm.breathT <= 0 && storm.thunderPending < 0) {
    storm.active = false
    storm.cooldown = 60
  }

  return { active: storm.active, bare, flash, thunder, figure }
}
