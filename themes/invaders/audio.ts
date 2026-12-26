/**
 * SPACE INVADERS (Legend Edition): dynamic procedural Web Audio.
 *
 * Driven directly by simulation events (`engine.ts`) on top of the shared
 * `playTone` / `playNoise` voices (`composables/useSound.ts`), so it shares
 * the site's AudioContext, buses, and mute toggle.
 *
 * The iconic 1978 four-note descending bassline plays in lockstep with every
 * formation march step, naturally accelerating and tightening as invaders
 * fall, shifting up across waves, shimmering during Fever Overdrive, and
 * transforming into a heavy synth pulse during Dreadnought boss waves.
 *
 * Global radio coexistence: `parkRadio()` on run start, keep parked during
 * pause, `unparkRadio()` on game over / demo / unmount. Attract mode is silent.
 */
import { playNoise, playTone } from '~/composables/useSound'
import type { InvaderRole, PickupKind, WeaponKind } from './engine'

/** Classic 1978 4-note descending bass motif in MIDI notes (D2, C2, Bb1, A1). */
export const MARCH_NOTES = [50, 48, 46, 45] as const

/** Minor pentatonic offsets for ascending combo chimes. */
const COMBO_SCALE = [0, 3, 5, 7, 10] as const

/** MIDI note for a march heartbeat step (pitch lifts subtly on later waves). */
export function marchNote(stepCount: number, wave: number): number {
  const base = MARCH_NOTES[((stepCount % 4) + 4) % 4]!
  const lift = Math.min(6, Math.floor((Math.max(1, wave) - 1) / 2))
  return base + lift
}

/** MIDI note for a combo streak chime (climbs cleanly across two octaves). */
export function comboNote(streak: number): number {
  const idx = Math.min(14, Math.max(0, streak))
  return 62 + COMBO_SCALE[idx % 5]! + 12 * Math.floor(idx / 5)
}

function nowMs(): number {
  return typeof performance === 'undefined' ? 0 : performance.now()
}

let lastStepT = 0
let lastKillT = 0
let lastBombT = 0
let lastBunkerT = 0
let lastBeamT = 0
let bossBeatN = 0

export const invadersAudio = {
  /** Accelerating 4-note heartbeat synced to each formation step. */
  marchStep(stepCount: number, wave: number, aliveFrac: number, fever: boolean): void {
    const t = nowMs()
    if (t - lastStepT < 45) return
    lastStepT = t
    const note = marchNote(stepCount, wave)
    const tight = 0.068 + Math.max(0, Math.min(1, aliveFrac)) * 0.065
    const vol = 0.34 + (1 - Math.max(0, Math.min(1, aliveFrac))) * 0.14
    playTone({ note, dur: tight, type: 'triangle', vol })
    playTone({ note: note - 12, dur: tight * 0.85, type: 'sine', vol: vol * 0.65 })
    if (aliveFrac < 0.35 || fever) {
      playTone({ note: note + 12, dur: 0.045, type: 'sawtooth', vol: 0.09 })
    }
    if (fever && stepCount % 2 === 0) {
      playTone({ note: note + 24, dur: 0.055, type: 'square', vol: 0.08, delay: 0.02 })
    }
  },

  /** Heavy Dreadnought boss heartbeat pulse. */
  bossBeat(phase: 1 | 2, charge: boolean): void {
    const seq = phase === 2 ? [45, 45, 48, 43, 45, 45, 50, 48] : [45, 45, 46, 43]
    const n = seq[bossBeatN++ % seq.length]! + (charge ? 5 : 0)
    playTone({ note: n, dur: charge ? 0.07 : 0.14, type: 'sawtooth', vol: charge ? 0.22 : 0.24 })
    playTone({ note: n - 12, dur: 0.14, type: 'sine', vol: 0.34 })
  },

  /** Distinct weapon firing voices. */
  shoot(weapon: WeaponKind | null, fever: boolean): void {
    if (weapon === 'pierce') {
      playTone({ freq: 1850, glideTo: 320, dur: 0.16, type: 'sawtooth', vol: 0.3 })
      playNoise({ dur: 0.07, vol: 0.18, highpass: 2400 })
      return
    }
    if (weapon === 'spread') {
      playTone({ freq: 720, glideTo: 260, dur: 0.11, type: 'square', vol: 0.22 })
      playTone({ freq: 960, glideTo: 340, dur: 0.1, type: 'triangle', vol: 0.2, delay: 0.015 })
      return
    }
    if (weapon === 'rapid') {
      playTone({ freq: 1180, glideTo: 420, dur: 0.065, type: 'square', vol: 0.24 })
      return
    }
    if (weapon === 'blast') {
      playTone({ freq: 520, glideTo: 130, dur: 0.16, type: 'sawtooth', vol: 0.3 })
      playTone({ freq: 160, glideTo: 65, dur: 0.14, type: 'sine', vol: 0.32 })
      return
    }
    playTone({ freq: fever ? 1040 : 880, glideTo: fever ? 320 : 220, dur: 0.11, type: 'square', vol: 0.3 })
    if (fever) playTone({ freq: 1320, glideTo: 520, dur: 0.08, type: 'triangle', vol: 0.16 })
  },

  /** Invader kill: retro shatter + combo-rising melodic chime. */
  kill(role: InvaderRole, streak: number, fever: boolean, diveBonus = false): void {
    const t = nowMs()
    if (t - lastKillT < 45) return
    lastKillT = t
    const heavy = role === 'splitter' || role === 'shielded' || diveBonus
    playNoise({ dur: heavy ? 0.26 : 0.17, vol: heavy ? 0.42 : 0.3, cutoff: heavy ? 1600 : 2100 })
    playTone({ freq: heavy ? 185 : 155, glideTo: 42, dur: heavy ? 0.22 : 0.15, type: 'sine', vol: 0.48 })
    if (streak >= 1 || fever || diveBonus) {
      playTone({
        note: comboNote(streak + (diveBonus ? 2 : 0)),
        dur: 0.09,
        type: fever ? 'square' : 'triangle',
        vol: fever ? 0.18 : 0.14,
        delay: 0.015,
      })
    }
  },

  shieldHit(broken: boolean): void {
    playTone({ freq: broken ? 1480 : 1200, glideTo: broken ? 520 : 900, dur: broken ? 0.16 : 0.08, type: 'triangle', vol: 0.32 })
    if (broken) playNoise({ dur: 0.12, vol: 0.25, highpass: 2200 })
  },

  diverWarn(): void {
    playTone({ freq: 980, glideTo: 520, dur: 0.14, type: 'sawtooth', vol: 0.22 })
    playTone({ freq: 760, glideTo: 380, dur: 0.16, type: 'sawtooth', vol: 0.22, delay: 0.12 })
  },

  splitterPop(vaporized: boolean): void {
    if (vaporized) {
      playTone({ freq: 1600, glideTo: 2400, dur: 0.12, type: 'sine', vol: 0.24 })
    } else {
      playTone({ freq: 420, glideTo: 860, dur: 0.09, type: 'square', vol: 0.2 })
      playTone({ freq: 520, glideTo: 1020, dur: 0.09, type: 'square', vol: 0.18, delay: 0.06 })
    }
  },

  miteKill(streak: number): void {
    playNoise({ dur: 0.09, vol: 0.22, highpass: 1400 })
    playTone({ note: comboNote(streak + 2), dur: 0.08, type: 'triangle', vol: 0.18 })
  },

  blast(): void {
    playNoise({ dur: 0.36, vol: 0.55, cutoff: 1400 })
    playTone({ freq: 240, glideTo: 36, dur: 0.34, type: 'sawtooth', vol: 0.42 })
  },

  bunkerHit(): void {
    const t = nowMs()
    if (t - lastBunkerT < 55) return
    lastBunkerT = t
    playNoise({ dur: 0.075, vol: 0.2, cutoff: 1500, highpass: 400 })
    playTone({ freq: 170, glideTo: 75, dur: 0.06, type: 'triangle', vol: 0.22 })
  },

  bunkerRepair(): void {
    for (const [i, n] of [69, 74, 76, 81, 86].entries()) {
      playTone({ note: n, dur: 0.11, type: 'triangle', vol: 0.24, delay: i * 0.055 })
    }
  },

  bomb(): void {
    const t = nowMs()
    if (t - lastBombT < 180) return
    lastBombT = t
    playTone({ freq: 340, glideTo: 115, dur: 0.14, type: 'sawtooth', vol: 0.18 })
  },

  bombShot(): void {
    playTone({ freq: 1100, glideTo: 1650, dur: 0.06, type: 'triangle', vol: 0.2 })
  },

  pickup(kind: PickupKind): void {
    if (kind === 'repair') return
    const notes = kind === 'pierce' ? [74, 79, 86] : kind === 'spread' ? [72, 76, 81] : kind === 'rapid' ? [76, 81, 88] : [69, 74, 81]
    for (const [i, n] of notes.entries()) {
      playTone({ note: n, dur: 0.1, type: 'square', vol: 0.28, delay: i * 0.065 })
    }
  },

  saucerSpawn(isCommand: boolean): void {
    if (isCommand) {
      playTone({ freq: 320, glideTo: 520, dur: 0.28, type: 'sawtooth', vol: 0.22 })
      playTone({ freq: 520, glideTo: 300, dur: 0.28, type: 'sawtooth', vol: 0.22, delay: 0.26 })
    } else {
      playTone({ freq: 620, glideTo: 920, dur: 0.22, type: 'sine', vol: 0.24 })
      playTone({ freq: 920, glideTo: 620, dur: 0.22, type: 'sine', vol: 0.22, delay: 0.2 })
    }
  },

  saucerHit(killed: boolean, isCommand: boolean): void {
    if (!killed) {
      playTone({ freq: 1100, glideTo: 640, dur: 0.09, type: 'square', vol: 0.24 })
      return
    }
    playNoise({ dur: isCommand ? 0.55 : 0.35, vol: isCommand ? 0.52 : 0.45, cutoff: 1800 })
    playTone({ freq: isCommand ? 620 : 880, glideTo: 110, dur: isCommand ? 0.45 : 0.3, type: 'sawtooth', vol: 0.34 })
    for (const [i, n] of [74, 79, 86].entries()) {
      playTone({ note: n, dur: 0.1, type: 'triangle', vol: 0.24, delay: 0.06 + i * 0.06 })
    }
  },

  abductorSpawn(): void {
    playTone({ freq: 540, glideTo: 360, dur: 0.24, type: 'triangle', vol: 0.24 })
    playTone({ freq: 360, glideTo: 620, dur: 0.24, type: 'triangle', vol: 0.22, delay: 0.18 })
  },

  abductorBeam(): void {
    const t = nowMs()
    if (t - lastBeamT < 400) return
    lastBeamT = t
    playTone({ freq: 440, glideTo: 720, dur: 0.22, type: 'sine', vol: 0.18 })
    playTone({ freq: 720, glideTo: 420, dur: 0.22, type: 'sine', vol: 0.16, delay: 0.2 })
  },

  wingmanRescue(): void {
    playNoise({ dur: 0.25, vol: 0.36, highpass: 1200 })
    for (const [i, n] of [74, 78, 81, 86].entries()) {
      playTone({ note: n, dur: 0.13, type: 'square', vol: 0.28, delay: i * 0.065 })
    }
  },

  wingmanLost(intercepted: boolean): void {
    playNoise({ dur: 0.22, vol: 0.38, highpass: 1600 })
    playTone({ freq: intercepted ? 1320 : 980, glideTo: 320, dur: 0.24, type: 'triangle', vol: 0.34 })
    if (intercepted) {
      playTone({ note: 81, dur: 0.12, type: 'sine', vol: 0.24, delay: 0.08 })
    }
  },

  medal(count: number): void {
    const notes = count >= 3 ? [74, 78, 81, 86, 90] : [74, 81, 86]
    for (const [i, n] of notes.entries()) {
      playTone({ note: n, dur: 0.11, type: 'triangle', vol: 0.25, delay: 0.16 + i * 0.075 })
    }
  },

  victory(): void {
    for (const [i, n] of [62, 69, 74, 78, 81, 86].entries()) {
      playTone({ note: n, dur: 0.2, type: i % 2 === 0 ? 'square' : 'triangle', vol: 0.28, delay: i * 0.085 })
    }
  },

  feverStart(): void {
    for (const [i, n] of [62, 69, 74, 81, 86].entries()) {
      playTone({ note: n, dur: 0.16, type: i % 2 ? 'square' : 'sawtooth', vol: 0.26, delay: i * 0.055 })
    }
  },

  bossWarn(): void {
    for (let i = 0; i < 2; i++) {
      playTone({ freq: 240, glideTo: 150, dur: 0.32, type: 'sawtooth', vol: 0.34, delay: i * 0.42 })
      playTone({ freq: 120, glideTo: 82, dur: 0.32, type: 'square', vol: 0.24, delay: i * 0.42 })
    }
  },

  bossCharge(): void {
    playTone({ freq: 180, glideTo: 980, dur: 0.9, type: 'sawtooth', vol: 0.24 })
    playTone({ freq: 90, glideTo: 490, dur: 0.9, type: 'triangle', vol: 0.26 })
  },

  bossBeam(): void {
    playNoise({ dur: 0.72, vol: 0.45, cutoff: 2600 })
    playTone({ freq: 620, glideTo: 120, dur: 0.7, type: 'sawtooth', vol: 0.36 })
  },

  bossHit(crit: boolean, destroyed: boolean): void {
    if (destroyed) {
      playNoise({ dur: 0.45, vol: 0.55, cutoff: 1400 })
      playTone({ freq: 260, glideTo: 48, dur: 0.4, type: 'sawtooth', vol: 0.45 })
      return
    }
    if (crit) {
      playTone({ freq: 1320, glideTo: 880, dur: 0.09, type: 'square', vol: 0.28 })
      playTone({ freq: 260, glideTo: 110, dur: 0.1, type: 'triangle', vol: 0.32 })
    } else {
      playTone({ freq: 340, glideTo: 160, dur: 0.07, type: 'triangle', vol: 0.24 })
    }
  },

  bossExplosion(final: boolean): void {
    playNoise({ dur: final ? 1.0 : 0.32, vol: final ? 0.7 : 0.42, cutoff: final ? 1100 : 1700 })
    playTone({ freq: final ? 180 : 220, glideTo: 28, dur: final ? 0.9 : 0.28, type: 'sine', vol: final ? 0.65 : 0.42 })
    if (final) {
      for (const [i, n] of [62, 69, 74, 78, 86].entries()) {
        playTone({ note: n, dur: 0.18, type: 'square', vol: 0.26, delay: 0.12 + i * 0.09 })
      }
    }
  },

  waveClear(): void {
    for (const [i, n] of [74, 77, 81, 86].entries()) {
      playTone({ note: n, dur: 0.13, type: 'square', vol: 0.3, delay: i * 0.09 })
    }
  },

  extraLife(): void {
    for (const [i, n] of [74, 79, 83, 86, 91].entries()) {
      playTone({ note: n, dur: 0.11, type: 'sine', vol: 0.36, delay: i * 0.065 })
    }
  },

  cannonHit(fatal: boolean): void {
    playNoise({ dur: fatal ? 0.75 : 0.45, vol: fatal ? 0.7 : 0.5, cutoff: 950 })
    playTone({ freq: 360, glideTo: 55, dur: fatal ? 0.65 : 0.42, type: 'sawtooth', vol: 0.45 })
    if (fatal) {
      for (const [i, n] of [62, 58, 55, 50].entries()) {
        playTone({ note: n, dur: 0.28, type: 'triangle', vol: 0.38, delay: 0.18 + i * 0.2 })
      }
    }
  },

  uiMode(): void {
    playTone({ note: 79, dur: 0.055, type: 'triangle', vol: 0.22 })
  },

  uiStart(): void {
    playTone({ note: 74, dur: 0.08, type: 'square', vol: 0.28 })
    playTone({ note: 81, dur: 0.12, type: 'square', vol: 0.28, delay: 0.07 })
  },
}
