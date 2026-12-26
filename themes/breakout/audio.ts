/**
 * SPACE PADDLE — THE ODYSSEY (Legend Edition): procedural Web Audio SFX.
 * Built directly on the shared `useSound` voices (`playTone`, `playNoise`), so
 * it shares the site's AudioContext, SFX bus, mute toggle, and global radio
 * coexistence contract (`docs/games/global-radio.md`).
 *
 * Brick breaks climb an A-minor synthwave pentatonic scale with combo count;
 * Nova, Volt, Prism, Warp, Parry, Bumpers, Mirrors, Medals, Synergies and Boss
 * events each have their own tailored synth signature, throttled so multi-ball
 * chaos stays crisp.
 */
import { playNoise, playTone } from '~/composables/useSound'

/** A-minor pentatonic intervals (semitones) matching the breakout Am-F-C-G loop. */
const SCALE = [0, 3, 5, 7, 10]

/** Musical MIDI note for a combo step (climbs 3 octaves from A4 = 69, then wraps). */
export function comboNote(combo: number, root = 69): number {
  const step = Math.max(0, Math.floor(combo) - 1)
  const i = step % 15
  return root + SCALE[i % 5]! + 12 * Math.floor(i / 5)
}

let lastBreak = 0
let lastBrick = 0
let lastWall = 0
let lastLaser = 0
let lastArena = 0

function nowMs(): number {
  return typeof performance === 'undefined' ? 0 : performance.now()
}

export const odysseyAudio = {
  launch(chrono = false) {
    if (chrono) {
      playTone({ note: 69, glideTo: 1320, dur: 0.16, type: 'sawtooth', vol: 0.3 })
      playTone({ note: 81, dur: 0.14, type: 'triangle', vol: 0.25, delay: 0.04 })
      return
    }
    playTone({ note: 69, dur: 0.07, type: 'square', vol: 0.26 })
    playTone({ note: 76, dur: 0.1, type: 'square', vol: 0.24, delay: 0.05 })
  },

  wall() {
    const t = nowMs()
    if (t - lastWall < 30) return
    lastWall = t
    playTone({ freq: 240, glideTo: 190, dur: 0.04, type: 'triangle', vol: 0.2 })
  },

  bumper() {
    const t = nowMs()
    if (t - lastArena < 32) return
    lastArena = t
    playTone({ freq: 520, glideTo: 860, dur: 0.075, type: 'square', vol: 0.28 })
    playTone({ freq: 1040, glideTo: 720, dur: 0.06, type: 'triangle', vol: 0.18, delay: 0.02 })
  },

  mirror() {
    const t = nowMs()
    if (t - lastArena < 32) return
    lastArena = t
    playTone({ note: 81, dur: 0.08, type: 'triangle', vol: 0.24 })
    playTone({ note: 88, dur: 0.1, type: 'sine', vol: 0.22, delay: 0.03 })
  },

  medal() {
    for (const [i, n] of [76, 81, 88].entries()) {
      playTone({ note: n, dur: 0.12, type: 'square', vol: 0.26, delay: i * 0.05 })
    }
    playTone({ note: 93, dur: 0.18, type: 'triangle', vol: 0.22, delay: 0.14 })
  },

  paddle(spin = 0) {
    const lift = Math.abs(spin) * 140
    playTone({ freq: 440 + lift, glideTo: 560 + lift, dur: 0.065, type: 'square', vol: 0.3 })
    if (Math.abs(spin) >= 0.45) {
      playTone({ freq: 620, glideTo: 980, dur: 0.12, type: 'triangle', vol: 0.22, delay: 0.02 })
      playNoise({ dur: 0.08, vol: 0.14, highpass: 2400 })
    }
  },

  catchBall() {
    playTone({ freq: 380, glideTo: 660, dur: 0.08, type: 'sine', vol: 0.3 })
    playTone({ freq: 660, dur: 0.06, type: 'triangle', vol: 0.2, delay: 0.04 })
  },

  pulse() {
    playTone({ freq: 280, glideTo: 720, dur: 0.09, type: 'triangle', vol: 0.24 })
    playNoise({ dur: 0.06, vol: 0.12, highpass: 2200 })
  },

  parry(isHazard = false) {
    const root = isHazard ? 76 : 72
    playTone({ note: root, dur: 0.12, type: 'sawtooth', vol: 0.32 })
    playTone({ note: root + 7, dur: 0.14, type: 'square', vol: 0.26, delay: 0.03 })
    playTone({ note: root + 12, dur: 0.18, type: 'triangle', vol: 0.24, delay: 0.06 })
    playNoise({ dur: 0.09, vol: 0.2, highpass: 2000 })
  },

  shield(aegis = false) {
    playTone({ freq: 320, glideTo: 960, dur: 0.18, type: 'sine', vol: 0.36 })
    if (aegis) {
      playTone({ freq: 1100, glideTo: 420, dur: 0.12, type: 'sawtooth', vol: 0.26, delay: 0.04 })
    }
  },

  solid() {
    const t = nowMs()
    if (t - lastBrick < 35) return
    lastBrick = t
    playTone({ freq: 310, glideTo: 260, dur: 0.055, type: 'sine', vol: 0.26 })
    playTone({ freq: 620, dur: 0.035, type: 'triangle', vol: 0.14 })
  },

  brickHit(hpLeft: number) {
    const t = nowMs()
    if (t - lastBrick < 28) return
    lastBrick = t
    const f = hpLeft <= 1 ? 820 : 560
    playTone({ freq: f, glideTo: f * 0.72, dur: 0.055, type: 'square', vol: 0.24 })
  },

  brickBreak(combo: number, fever = false) {
    const t = nowMs()
    if (t - lastBreak < 24) return
    lastBreak = t
    const n = comboNote(combo)
    playTone({ note: n, dur: 0.09, type: 'square', vol: 0.24 })
    playNoise({ dur: 0.07, vol: 0.16, cutoff: 4200, highpass: 1100 })
    if (fever || combo >= 6) {
      playTone({ note: n + 12, dur: 0.1, type: 'triangle', vol: 0.16, delay: 0.02 })
    }
  },

  nova(chain = 0) {
    const pitch = 1 + Math.min(chain, 6) * 0.14
    playNoise({ dur: 0.26, vol: 0.42, cutoff: 1400 * pitch })
    playTone({ freq: 140 * pitch, glideTo: 32, dur: 0.24, type: 'sawtooth', vol: 0.38 })
    playTone({ freq: 280 * pitch, glideTo: 90, dur: 0.14, type: 'triangle', vol: 0.24 })
  },

  volt(chain = 0) {
    const boost = 1 + Math.min(chain, 5) * 0.1
    playTone({ freq: 1850 * boost, glideTo: 360, dur: 0.16, type: 'sawtooth', vol: 0.26 })
    playNoise({ dur: 0.13, vol: 0.24, highpass: 2800 })
  },

  prism() {
    for (const [i, n] of [76, 81, 84, 88].entries()) {
      playTone({ note: n, dur: 0.11, type: 'triangle', vol: 0.24, delay: i * 0.035 })
    }
  },

  warp() {
    playTone({ freq: 300, glideTo: 1240, dur: 0.11, type: 'sine', vol: 0.28 })
    playTone({ freq: 1240, glideTo: 480, dur: 0.12, type: 'triangle', vol: 0.22, delay: 0.09 })
  },

  slingshot() {
    playTone({ freq: 420, glideTo: 1120, dur: 0.16, type: 'triangle', vol: 0.28 })
    playTone({ note: 84, dur: 0.12, type: 'sine', vol: 0.2, delay: 0.07 })
  },

  laser(heavy = false) {
    const t = nowMs()
    if (t - lastLaser < 110) return
    lastLaser = t
    if (heavy) {
      playTone({ freq: 1350, glideTo: 360, dur: 0.08, type: 'sawtooth', vol: 0.16 })
    } else {
      playTone({ freq: 1180, glideTo: 540, dur: 0.045, type: 'triangle', vol: 0.09 })
    }
  },

  powerup(isLife = false) {
    const notes = isLife ? [76, 79, 84, 88] : [72, 76, 79]
    for (const [i, n] of notes.entries()) {
      playTone({ note: n, dur: 0.11, type: isLife ? 'sine' : 'square', vol: 0.32, delay: i * 0.065 })
    }
  },

  synergy() {
    for (const [i, n] of [69, 76, 81, 84, 88].entries()) {
      playTone({ note: n, dur: 0.16, type: 'sawtooth', vol: 0.22, delay: i * 0.055 })
    }
  },

  feverStart() {
    for (const [i, n] of [69, 72, 76, 81, 84].entries()) {
      playTone({ note: n, dur: 0.18, type: 'square', vol: 0.26, delay: i * 0.05 })
    }
    playNoise({ dur: 0.22, vol: 0.18, highpass: 2400 })
  },

  bossTelegraph() {
    playTone({ freq: 180, glideTo: 520, dur: 0.48, type: 'sawtooth', vol: 0.22 })
  },

  bossHit(wing = false) {
    if (wing) {
      playTone({ freq: 680, glideTo: 340, dur: 0.08, type: 'square', vol: 0.26 })
    } else {
      playNoise({ dur: 0.14, vol: 0.3, cutoff: 1600 })
      playTone({ freq: 210, glideTo: 65, dur: 0.14, type: 'sawtooth', vol: 0.34 })
    }
  },

  coreBreach() {
    playNoise({ dur: 0.4, vol: 0.42, cutoff: 1500 })
    playTone({ freq: 260, glideTo: 54, dur: 0.34, type: 'sawtooth', vol: 0.36 })
    playTone({ note: 81, dur: 0.16, type: 'square', vol: 0.24, delay: 0.08 })
  },

  bossPhase() {
    playNoise({ dur: 0.35, vol: 0.38, cutoff: 1200 })
    playTone({ freq: 160, glideTo: 420, dur: 0.3, type: 'sawtooth', vol: 0.3 })
    playTone({ freq: 420, glideTo: 110, dur: 0.25, type: 'square', vol: 0.26, delay: 0.22 })
  },

  bossDefeat() {
    playNoise({ dur: 0.9, vol: 0.52, cutoff: 1100 })
    playTone({ freq: 180, glideTo: 28, dur: 0.8, type: 'sawtooth', vol: 0.45 })
    for (const [i, n] of [69, 72, 76, 81, 84, 88].entries()) {
      playTone({ note: n, dur: 0.18, type: 'square', vol: 0.3, delay: 0.25 + i * 0.08 })
    }
  },

  rushVictory() {
    const notes = [69, 72, 76, 81, 84, 88, 91, 93]
    for (const [i, n] of notes.entries()) {
      playTone({ note: n, dur: i === notes.length - 1 ? 0.45 : 0.15, type: i % 2 === 0 ? 'square' : 'triangle', vol: 0.3, delay: i * 0.085 })
    }
  },

  jolt() {
    playNoise({ dur: 0.18, vol: 0.32, cutoff: 1400 })
    playTone({ freq: 260, glideTo: 85, dur: 0.18, type: 'sawtooth', vol: 0.34 })
  },
}
