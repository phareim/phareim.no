/**
 * G-TYPE Web Audio SFX synthesizer.
 *
 * Built on `playTone` and `playNoise` from `composables/useSound` so every
 * sound shares the site's AudioContext, buses, mute toggle, and global radio
 * park/unpark contract (`docs/games/global-radio.md`).
 */
import { playNoise, playTone } from '~/composables/useSound'
import type { CrystalType } from './engine'

let lastShoot = 0
let lastHit = 0
let lastBoom = 0
let lastEnemyShot = 0
let lastAbsorb = 0
let lastClank = 0
let lastBounce = 0
let lastCrystal = 0
let lastHum = 0

function now(): number {
  return typeof performance === 'undefined' ? 0 : performance.now()
}

export const rtypeSfx = {
  shoot(rapid = false): void {
    const t = now()
    if (t - lastShoot < (rapid ? 60 : 85)) return
    lastShoot = t
    playTone({ freq: rapid ? 1040 : 880, glideTo: rapid ? 340 : 240, dur: 0.08, type: 'square', vol: 0.22 })
    playTone({ freq: rapid ? 1480 : 1220, glideTo: 480, dur: 0.045, type: 'triangle', vol: 0.14 })
  },

  crystal(kind: CrystalType): void {
    const t = now()
    if (t - lastCrystal < 120) return
    lastCrystal = t
    if (kind === 'red') {
      // Deep resonant DNA helix pulse
      playTone({ freq: 520, glideTo: 180, dur: 0.15, type: 'sawtooth', vol: 0.24 })
      playTone({ freq: 780, glideTo: 320, dur: 0.11, type: 'sine', vol: 0.18 })
    } else if (kind === 'blue') {
      // Crystalline laser zip
      playTone({ freq: 1480, glideTo: 660, dur: 0.1, type: 'triangle', vol: 0.24 })
      playTone({ freq: 2100, glideTo: 1200, dur: 0.06, type: 'sine', vol: 0.16 })
    } else {
      // Yellow crackling ground-plasma ring
      playTone({ freq: 340, glideTo: 110, dur: 0.14, type: 'sawtooth', vol: 0.22 })
      playNoise({ dur: 0.09, vol: 0.16, cutoff: 1800, highpass: 500 })
    }
  },

  missile(): void {
    playNoise({ dur: 0.11, vol: 0.18, cutoff: 2200, highpass: 600 })
    playTone({ freq: 280, glideTo: 520, dur: 0.1, type: 'triangle', vol: 0.18 })
  },

  chargeHum(frac: number): void {
    const t = now()
    if (t - lastHum < 95) return
    lastHum = t
    const f = 140 + frac * 540
    playTone({ freq: f, glideTo: f * 1.12, dur: 0.09, type: 'sawtooth', vol: 0.07 + frac * 0.08 })
  },

  chargeTier(tier: 1 | 2 | 3): void {
    if (tier === 1) {
      playTone({ note: 69, dur: 0.08, type: 'triangle', vol: 0.24 })
    } else if (tier === 2) {
      playTone({ note: 76, dur: 0.1, type: 'square', vol: 0.24 })
      playTone({ note: 81, dur: 0.12, type: 'sine', vol: 0.2, delay: 0.04 })
    } else {
      // Tier 3 MAX double harmonic lock!
      playTone({ note: 84, dur: 0.1, type: 'square', vol: 0.28 })
      playTone({ note: 88, dur: 0.12, type: 'square', vol: 0.28, delay: 0.055 })
      playTone({ note: 96, dur: 0.18, type: 'sine', vol: 0.24, delay: 0.11 })
    }
  },

  waveCannon(tier: 1 | 2 | 3): void {
    if (tier === 1) {
      playTone({ freq: 1100, glideTo: 220, dur: 0.22, type: 'sawtooth', vol: 0.34 })
      playNoise({ dur: 0.18, vol: 0.24, cutoff: 2800 })
    } else if (tier === 2) {
      playTone({ freq: 1500, glideTo: 140, dur: 0.36, type: 'sawtooth', vol: 0.42 })
      playTone({ freq: 220, glideTo: 55, dur: 0.32, type: 'sine', vol: 0.45 })
      playNoise({ dur: 0.32, vol: 0.36, cutoff: 3200 })
    } else {
      // Tier 3 NOVA WAVE CANNON — massive layered blast!
      playTone({ freq: 1800, glideTo: 110, dur: 0.55, type: 'sawtooth', vol: 0.48 })
      playTone({ freq: 920, glideTo: 85, dur: 0.5, type: 'square', vol: 0.3, delay: 0.02 })
      playTone({ freq: 160, glideTo: 32, dur: 0.58, type: 'sine', vol: 0.65 })
      playNoise({ dur: 0.52, vol: 0.52, cutoff: 3800 })
    }
  },

  resonanceAmplify(tier: 2 | 3): void {
    // Harmonic crystalline tether surge + widened plasma discharge!
    playTone({ note: 76, dur: 0.1, type: 'triangle', vol: 0.32 })
    playTone({ note: 83, dur: 0.12, type: 'square', vol: 0.28, delay: 0.035 })
    playTone({ note: 88, dur: 0.18, type: 'sine', vol: 0.32, delay: 0.07 })
    playTone({ freq: tier === 3 ? 2200 : 1750, glideTo: 130, dur: 0.48, type: 'sawtooth', vol: 0.44, delay: 0.03 })
    playTone({ freq: 140, glideTo: 36, dur: 0.52, type: 'sine', vol: 0.62 })
    playNoise({ dur: 0.42, vol: 0.44, cutoff: 4200, highpass: 350 })
  },

  forceJoust(): void {
    // Heavy metallic Force-joust parry clang + golden counter harmonic!
    playTone({ freq: 1680, glideTo: 580, dur: 0.14, type: 'square', vol: 0.36 })
    playTone({ note: 81, dur: 0.11, type: 'triangle', vol: 0.3, delay: 0.03 })
    playTone({ note: 88, dur: 0.16, type: 'sine', vol: 0.28, delay: 0.07 })
    playNoise({ dur: 0.14, vol: 0.34, highpass: 1400, cutoff: 4800 })
  },

  railFire(): void {
    playTone({ freq: 2100, glideTo: 240, dur: 0.2, type: 'sawtooth', vol: 0.32 })
    playNoise({ dur: 0.12, vol: 0.24, highpass: 1200, cutoff: 4400 })
  },

  medal(): void {
    for (const [i, note] of [76, 81, 88, 93].entries()) {
      playTone({ note, dur: 0.12, type: 'triangle', vol: 0.3, delay: i * 0.065 })
    }
  },

  rushResupply(): void {
    for (const [i, note] of [69, 74, 78, 81, 86].entries()) {
      playTone({ note, dur: 0.11, type: 'square', vol: 0.24, delay: i * 0.055 })
    }
  },

  rushClear(): void {
    for (const [i, note] of [72, 76, 79, 84, 88, 91, 96].entries()) {
      playTone({ note, dur: 0.18, type: i % 2 === 0 ? 'square' : 'triangle', vol: 0.32, delay: i * 0.09 })
    }
  },

  forceLaunch(): void {
    playTone({ freq: 260, glideTo: 780, dur: 0.14, type: 'sawtooth', vol: 0.28 })
    playNoise({ dur: 0.12, vol: 0.2, highpass: 900, cutoff: 3600 })
  },

  forceRecall(): void {
    playTone({ freq: 720, glideTo: 300, dur: 0.12, type: 'sine', vol: 0.26 })
  },

  forceDock(): void {
    // Crisp metallic magnetic latch CLANK
    playTone({ freq: 420, glideTo: 210, dur: 0.07, type: 'square', vol: 0.32 })
    playTone({ freq: 920, glideTo: 620, dur: 0.09, type: 'triangle', vol: 0.26, delay: 0.035 })
    playNoise({ dur: 0.05, vol: 0.22, cutoff: 2400 })
  },

  forceAbsorb(): void {
    const t = now()
    if (t - lastAbsorb < 55) return
    lastAbsorb = t
    playTone({ freq: 1580, glideTo: 2100, dur: 0.05, type: 'sine', vol: 0.2 })
  },

  reflectBounce(): void {
    const t = now()
    if (t - lastBounce < 55) return
    lastBounce = t
    playTone({ freq: 1750, glideTo: 1150, dur: 0.045, type: 'triangle', vol: 0.16 })
  },

  shieldClank(): void {
    const t = now()
    if (t - lastClank < 65) return
    lastClank = t
    playTone({ freq: 1850, glideTo: 920, dur: 0.05, type: 'square', vol: 0.2 })
    playNoise({ dur: 0.04, vol: 0.14, highpass: 2400 })
  },

  enemyHit(): void {
    const t = now()
    if (t - lastHit < 60) return
    lastHit = t
    playTone({ freq: 240, glideTo: 80, dur: 0.08, type: 'triangle', vol: 0.3 })
    playNoise({ dur: 0.06, vol: 0.2, cutoff: 2200 })
  },

  enemyKill(heavy = false): void {
    const t = now()
    if (t - lastBoom < (heavy ? 50 : 80)) return
    lastBoom = t
    playNoise({ dur: heavy ? 0.45 : 0.24, vol: heavy ? 0.56 : 0.38, cutoff: heavy ? 1100 : 1600 })
    playTone({ freq: heavy ? 140 : 180, glideTo: 32, dur: heavy ? 0.4 : 0.2, type: 'sine', vol: heavy ? 0.58 : 0.42 })
  },

  enemyShoot(): void {
    const t = now()
    if (t - lastEnemyShot < 180) return
    lastEnemyShot = t
    playTone({ freq: 340, glideTo: 120, dur: 0.14, type: 'sawtooth', vol: 0.16 })
  },

  pickup(isCrystal: boolean): void {
    const notes = isCrystal ? [72, 76, 79, 84] : [69, 74, 79]
    notes.forEach((note, i) => {
      playTone({ note, dur: 0.11, type: isCrystal ? 'square' : 'triangle', vol: 0.3, delay: i * 0.06 })
    })
  },

  formationClear(): void {
    playTone({ note: 76, dur: 0.08, type: 'square', vol: 0.25 })
    playTone({ note: 83, dur: 0.14, type: 'square', vol: 0.25, delay: 0.06 })
  },

  bossWarning(): void {
    // Urgent 3-pulse sci-fi klaxon
    for (let i = 0; i < 3; i++) {
      const d = i * 0.48
      playTone({ freq: 520, glideTo: 310, dur: 0.24, type: 'sawtooth', vol: 0.3, delay: d })
      playTone({ freq: 260, glideTo: 155, dur: 0.24, type: 'square', vol: 0.2, delay: d })
    }
  },

  bossPartBreak(): void {
    playNoise({ dur: 0.45, vol: 0.58, cutoff: 1400 })
    playTone({ freq: 180, glideTo: 38, dur: 0.4, type: 'sawtooth', vol: 0.48 })
    playTone({ note: 74, dur: 0.12, type: 'square', vol: 0.25, delay: 0.08 })
  },

  bossPhase(): void {
    playTone({ freq: 110, glideTo: 55, dur: 0.65, type: 'sawtooth', vol: 0.45 })
    playNoise({ dur: 0.55, vol: 0.45, cutoff: 900 })
  },

  bossLaser(): void {
    playTone({ freq: 980, glideTo: 190, dur: 0.42, type: 'sawtooth', vol: 0.36 })
    playNoise({ dur: 0.36, vol: 0.3, cutoff: 2600 })
  },

  bossKill(): void {
    for (let i = 0; i < 4; i++) {
      const d = i * 0.14
      playNoise({ dur: 0.45, vol: 0.52 - i * 0.06, cutoff: 1100 + i * 250, delay: d })
      playTone({ freq: 150 - i * 18, glideTo: 28, dur: 0.38, type: 'sine', vol: 0.5, delay: d })
    }
    const fanfare = [69, 73, 76, 81, 85]
    fanfare.forEach((note, i) => {
      playTone({ note, dur: 0.16, type: 'square', vol: 0.28, delay: 0.45 + i * 0.09 })
    })
  },

  extraLife(): void {
    for (const [i, note] of [76, 79, 84, 88].entries()) {
      playTone({ note, dur: 0.11, type: 'sine', vol: 0.38, delay: i * 0.07 })
    }
  },

  playerHit(gameOver: boolean): void {
    playNoise({ dur: gameOver ? 0.75 : 0.45, vol: 0.65, cutoff: 950 })
    playTone({ freq: 380, glideTo: 48, dur: gameOver ? 0.65 : 0.42, type: 'sawtooth', vol: 0.5 })
    if (gameOver) {
      for (const [i, note] of [64, 60, 57, 52].entries()) {
        playTone({ note, dur: 0.3, type: 'triangle', vol: 0.42, delay: 0.35 + i * 0.2 })
      }
    }
  },

  menuTick(): void {
    playTone({ freq: 620, glideTo: 420, dur: 0.045, type: 'square', vol: 0.18 })
  },

  uiStart(): void {
    playTone({ note: 72, dur: 0.08, type: 'square', vol: 0.28 })
    playTone({ note: 79, dur: 0.12, type: 'square', vol: 0.28, delay: 0.07 })
  },
}
