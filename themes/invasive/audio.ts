/**
 * INVASIVE: the sound. No loop and no samples: the game is its own music.
 * The heart is the kick (and gets faster as the sky grows, deeper and calmer
 * after an arterial rupture); every cell that dies in a cascade is the next
 * note up the active species' scale, so a big cut plays a luminous harmonic
 * run. Specialized organs (arteries, chitin, synapses, regen nodes, boss
 * mitosis) add visceral organic synthesis. Voices come from the shared engine
 * (`composables/useSound`), which owns the context, the buses and the mute.
 */
import { playNoise, playTone } from '~/composables/useSound'

/** Species scales (semitones from root): Moss, Vine, Coral, Mycel, Crown, Nautilus, Overmind. */
export const SPECIES_SCALES: readonly (readonly number[])[] = [
  [0, 3, 5, 7, 10], // MOSS: minor pentatonic
  [0, 2, 5, 7, 10], // VINE: suspended Dorian
  [0, 1, 5, 7, 10], // CORAL: Phrygian reef
  [0, 2, 3, 7, 8],  // MYCEL: Hirajoshi aurora
  [0, 3, 6, 7, 10], // CROWN: ominous blues-corona
  [0, 2, 6, 7, 9],  // NAUTILUS: abyssal Lydian-shell
  [0, 2, 4, 6, 10], // OVERMIND: electric neural whole-tone
]

/** The note for step `n` of a run: up the species' scale, three octaves, then round again. */
export function runNote(n: number, root = 57, speciesIdx = 0): number {
  const scale = SPECIES_SCALES[((speciesIdx % SPECIES_SCALES.length) + SPECIES_SCALES.length) % SPECIES_SCALES.length]!
  const i = ((n % 15) + 15) % 15
  return root + scale[i % 5]! + 12 * Math.floor(i / 5)
}

let lastPop = 0
let lastShot = 0
let lastClank = 0
let lastArtery = 0
let lastSynapse = 0
let lastRegen = 0

function now(): number {
  return typeof performance === 'undefined' ? 0 : performance.now()
}

export const voice = {
  /** Lub-dub. `danger` 0–1 makes it louder and adds a wet vascular thump; `twin` echoes on 2-heart layers. */
  beat(danger: number, twin = false, calmed = false) {
    const v = (0.34 + danger * 0.46) * (calmed ? 0.8 : 1)
    const f1 = calmed ? 58 : 72
    const f2 = calmed ? 48 : 60
    playTone({ freq: f1, glideTo: 36, dur: 0.16, type: 'sine', vol: v })
    playTone({ freq: f2, glideTo: 32, dur: 0.14, type: 'sine', vol: v * 0.72, delay: 0.11 })
    if (danger > 0.35) {
      playNoise({ dur: 0.08, vol: danger * 0.14, cutoff: 340 })
    }
    if (twin) {
      playTone({ freq: f2 * 1.15, glideTo: 40, dur: 0.1, type: 'triangle', vol: v * 0.32, delay: 0.2 })
    }
  },
  shot() {
    const t = now()
    if (t - lastShot < 85) return
    lastShot = t
    playTone({ freq: 1360, glideTo: 580, dur: 0.042, type: 'triangle', vol: 0.055 })
  },
  /** One cell gone. In a cascade `chain` counts up and the notes climb; high combos shimmer an octave/fifth above. */
  pop(chain: number, root: number, speciesIdx = 0, combo = 1) {
    const t = now()
    if (t - lastPop < 26) return
    lastPop = t
    if (chain <= 0) {
      playTone({ note: root - 12, dur: 0.06, type: 'square', vol: 0.07 })
      return
    }
    const note = runNote(chain >> 1, root, speciesIdx)
    playTone({ note, dur: 0.1, type: 'triangle', vol: 0.16 })
    if (combo >= 2 && chain % 3 === 1) {
      playTone({ note: note + (combo >= 4 ? 12 : 7), dur: 0.11, type: 'sine', vol: 0.075, delay: 0.015 })
    }
  },
  clank() {
    const t = now()
    if (t - lastClank < 70) return
    lastClank = t
    playTone({ freq: 1900, glideTo: 900, dur: 0.035, type: 'square', vol: 0.06 })
  },
  /** Brittle carapace crack when hitting 3-HP Chitin armor. */
  chitinHit(hpLeft: number) {
    const t = now()
    if (t - lastClank < 65) return
    lastClank = t
    const f = hpLeft <= 1 ? 1450 : 980
    playNoise({ dur: 0.045, vol: 0.16, highpass: 1800, cutoff: 4200 })
    playTone({ freq: f, glideTo: f * 0.55, dur: 0.055, type: 'square', vol: 0.09 })
  },
  /** Crystalline shell shatter when Chitin breaks. */
  chitinBreak() {
    playNoise({ dur: 0.12, vol: 0.24, highpass: 1400 })
    playTone({ freq: 1120, glideTo: 320, dur: 0.12, type: 'triangle', vol: 0.14 })
    playTone({ freq: 1680, glideTo: 620, dur: 0.09, type: 'square', vol: 0.08, delay: 0.025 })
  },
  /** The cut itself: a crisp organic snip, deeper for a bigger mass, sweetened by combo. */
  sever(n: number, combo = 1, hasArtery = false) {
    playNoise({ dur: 0.13, vol: Math.min(0.32, 0.18 + n / 240), highpass: 2400 })
    playTone({
      freq: n > 30 ? 78 : n > 12 ? 96 : 114,
      glideTo: 48,
      dur: Math.min(0.36, 0.2 + n / 220),
      type: 'sawtooth',
      vol: Math.min(0.32, 0.11 + n / 260),
    })
    if (combo >= 3) {
      const base = 69 + Math.min(12, (combo - 2) * 2)
      playTone({ note: base, dur: 0.09, type: 'sine', vol: 0.11, delay: 0.03 })
    }
    if (hasArtery) voice.artery()
  },
  /** Pressurized vascular rupture: wet rush + warm gold chord bloom. */
  artery() {
    const t = now()
    if (t - lastArtery < 110) return
    lastArtery = t
    playNoise({ dur: 0.18, vol: 0.24, cutoff: 1200, highpass: 260 })
    playTone({ freq: 180, glideTo: 520, dur: 0.16, type: 'sine', vol: 0.16 })
    playTone({ note: 76, dur: 0.14, type: 'triangle', vol: 0.12, delay: 0.04 })
    playTone({ note: 81, dur: 0.16, type: 'sine', vol: 0.1, delay: 0.08 })
  },
  /** Crackling bio-electric feedback discharge from a Synapse relay. */
  synapse() {
    const t = now()
    if (t - lastSynapse < 85) return
    lastSynapse = t
    playNoise({ dur: 0.09, vol: 0.24, highpass: 3200 })
    playTone({ freq: 2400, glideTo: 880, dur: 0.055, type: 'sawtooth', vol: 0.12 })
    playTone({ freq: 1600, glideTo: 2900, dur: 0.06, type: 'square', vol: 0.1, delay: 0.03 })
  },
  /** Eerie wet upward slurp when a Regen node regrows a mowed tendril. */
  regen() {
    const t = now()
    if (t - lastRegen < 180) return
    lastRegen = t
    playTone({ freq: 210, glideTo: 460, dur: 0.12, type: 'sine', vol: 0.11 })
  },
  /** Boss mitosis split or Phase-2 metamorphosis roar. */
  mutate(split: boolean) {
    playNoise({ dur: split ? 0.65 : 0.4, vol: 0.42, cutoff: 1100 })
    playTone({ freq: 260, glideTo: 52, dur: split ? 0.7 : 0.45, type: 'sawtooth', vol: 0.3 })
    playTone({ freq: 390, glideTo: 185, dur: 0.35, type: 'square', vol: 0.15, delay: 0.08 })
    if (split) {
      playTone({ note: 76, dur: 0.2, type: 'triangle', vol: 0.16, delay: 0.18 })
      playTone({ note: 70, dur: 0.28, type: 'triangle', vol: 0.16, delay: 0.28 })
    }
  },
  /** Low sinister pulse when an Aorta bridge heals an injured boss heart. */
  aortaHeal() {
    playTone({ freq: 92, glideTo: 138, dur: 0.24, type: 'sine', vol: 0.18 })
    playTone({ freq: 184, glideTo: 220, dur: 0.18, type: 'triangle', vol: 0.09, delay: 0.05 })
  },
  /** Armored Nautilus coiled carapace shifting its open valve slot. */
  nautilusValve() {
    playNoise({ dur: 0.06, vol: 0.14, highpass: 900, cutoff: 2600 })
    playTone({ freq: 310, glideTo: 210, dur: 0.09, type: 'triangle', vol: 0.13 })
    playTone({ freq: 620, glideTo: 480, dur: 0.07, type: 'sine', vol: 0.08, delay: 0.03 })
  },
  /** Dramatic shell shatter when amputating Nautilus ribs cracks the inner core open. */
  shellCrack(open: boolean) {
    if (open) {
      playNoise({ dur: 0.35, vol: 0.34, highpass: 1200 })
      playTone({ freq: 880, glideTo: 220, dur: 0.3, type: 'sawtooth', vol: 0.22 })
      playTone({ note: 72, dur: 0.16, type: 'triangle', vol: 0.16, delay: 0.08 })
      playTone({ note: 79, dur: 0.22, type: 'sine', vol: 0.16, delay: 0.16 })
    } else {
      playNoise({ dur: 0.18, vol: 0.22, cutoff: 1400 })
      playTone({ freq: 160, glideTo: 320, dur: 0.24, type: 'square', vol: 0.14 })
    }
  },
  /** Synapse Overmind telegraph charge hum before synchronized column lightning. */
  overmindCharge() {
    playTone({ freq: 340, glideTo: 1020, dur: 0.28, type: 'sawtooth', vol: 0.14 })
    playTone({ freq: 680, glideTo: 1560, dur: 0.22, type: 'sine', vol: 0.1, delay: 0.05 })
  },
  /** Synchronized column lightning relay volley from the Synapse Overmind. */
  overmindPulse() {
    playNoise({ dur: 0.14, vol: 0.26, highpass: 2600 })
    playTone({ freq: 2200, glideTo: 440, dur: 0.15, type: 'sawtooth', vol: 0.16 })
    playTone({ freq: 1320, glideTo: 310, dur: 0.18, type: 'square', vol: 0.12, delay: 0.025 })
  },
  /** Massive neural feedback shock surging back into the Overmind heart! */
  feedbackShock(amplified: boolean) {
    playNoise({ dur: amplified ? 0.28 : 0.1, vol: amplified ? 0.34 : 0.16, highpass: 2200 })
    playTone({ freq: amplified ? 420 : 880, glideTo: amplified ? 2400 : 1400, dur: amplified ? 0.16 : 0.08, type: 'sawtooth', vol: amplified ? 0.2 : 0.11 })
    if (amplified) {
      playTone({ freq: 190, glideTo: 46, dur: 0.36, type: 'sawtooth', vol: 0.28, delay: 0.09 })
      playTone({ note: 81, dur: 0.18, type: 'triangle', vol: 0.15, delay: 0.11 })
    }
  },
  /** Crisp celebratory chime for earning a Surgical Precision Medal or Daily Par Cut. */
  medal() {
    playTone({ note: 74, dur: 0.075, type: 'triangle', vol: 0.15 })
    playTone({ note: 78, dur: 0.075, type: 'triangle', vol: 0.15, delay: 0.055 })
    playTone({ note: 81, dur: 0.16, type: 'sine', vol: 0.18, delay: 0.11 })
  },
  /** Triumph arpeggio when dissecting the Daily Specimen. */
  dailyClear() {
    const notes = [69, 73, 76, 81, 85]
    for (let i = 0; i < notes.length; i++) {
      playTone({ note: notes[i]!, dur: 0.18, type: 'triangle', vol: 0.18, delay: i * 0.075 })
    }
  },
  /** Sparkling milestone flourish when hitting combo ×3, ×5, ×8. */
  comboUp(combo: number) {
    const root = combo >= 8 ? 76 : combo >= 5 ? 72 : 69
    playTone({ note: root, dur: 0.08, type: 'triangle', vol: 0.16 })
    playTone({ note: root + 4, dur: 0.09, type: 'triangle', vol: 0.16, delay: 0.055 })
    playTone({ note: root + 7, dur: 0.15, type: 'sine', vol: 0.18, delay: 0.11 })
  },
  /** Clean pre-ignition alert at 80% Lance charge so the player can line up on the heart. */
  lanceReady() {
    playTone({ note: 79, dur: 0.08, type: 'sine', vol: 0.14 })
    playTone({ note: 84, dur: 0.14, type: 'sine', vol: 0.16, delay: 0.07 })
  },
  heartHit(ratio = 0.5) {
    const start = 130 + (1 - ratio) * 140
    playTone({ freq: start, glideTo: start * 0.45, dur: 0.09, type: 'square', vol: 0.19 })
  },
  heartDown(last: boolean) {
    playNoise({ dur: last ? 1.45 : 0.65, vol: 0.52, cutoff: 900 })
    playTone({ freq: 230, glideTo: 28, dur: last ? 1.25 : 0.55, type: 'sawtooth', vol: 0.36 })
    if (last) {
      playTone({ note: 69, dur: 0.28, type: 'triangle', vol: 0.18, delay: 0.24 })
      playTone({ note: 76, dur: 0.38, type: 'triangle', vol: 0.18, delay: 0.38 })
    }
  },
  /** A tendril has a roof. */
  latch() {
    playTone({ freq: 196, dur: 0.12, type: 'sawtooth', vol: 0.2 })
    playTone({ freq: 185, dur: 0.2, type: 'sawtooth', vol: 0.2, delay: 0.13 })
  },
  /** A window goes out. */
  window() {
    playTone({ freq: 440, glideTo: 330, dur: 0.22, type: 'square', vol: 0.16 })
    playTone({ freq: 330, glideTo: 208, dur: 0.3, type: 'square', vol: 0.14, delay: 0.2 })
  },
  relight() {
    for (let i = 0; i < 6; i++) playTone({ note: runNote(i + 5, 60, 0), dur: 0.14, type: 'triangle', vol: 0.2, delay: i * 0.07 })
  },
  stun() {
    playNoise({ dur: 0.25, vol: 0.35, cutoff: 1800 })
    playTone({ freq: 300, glideTo: 70, dur: 0.3, type: 'sawtooth', vol: 0.2 })
  },
  mote(rich = false) {
    playTone({ freq: rich ? 1760 : 1568, dur: 0.07, type: 'sine', vol: rich ? 0.16 : 0.14 })
    playTone({ freq: rich ? 2349 : 2093, dur: 0.09, type: 'sine', vol: 0.11, delay: 0.045 })
  },
  lanceOn() {
    playTone({ freq: 110, glideTo: 880, dur: 0.42, type: 'sawtooth', vol: 0.26 })
    playTone({ freq: 220, glideTo: 1320, dur: 0.32, type: 'triangle', vol: 0.14, delay: 0.05 })
    playNoise({ dur: 0.4, vol: 0.2, highpass: 3000 })
  },
  /** The lance's burn, asked for a few times a second while it is lit. */
  lanceHum(extended = false) {
    playTone({ freq: extended ? 262 : 220, glideTo: extended ? 278 : 233, dur: 0.12, type: 'sawtooth', vol: 0.07 })
  },
  layer(boss = false) {
    playTone({ freq: boss ? 46 : 55, glideTo: boss ? 98 : 110, dur: 0.95, type: 'sine', vol: 0.42 })
    if (boss) playTone({ freq: 110, glideTo: 165, dur: 0.7, type: 'triangle', vol: 0.16, delay: 0.18 })
  },
  start() {
    playTone({ note: 69, dur: 0.08, type: 'square', vol: 0.15 })
    playTone({ note: 76, dur: 0.12, type: 'square', vol: 0.15, delay: 0.08 })
  },
  over() {
    for (let i = 0; i < 5; i++) playTone({ note: 64 - i * 3, dur: 0.35, type: 'triangle', vol: 0.22, delay: i * 0.22 })
    playTone({ freq: 55, glideTo: 28, dur: 1.6, type: 'sine', vol: 0.4, delay: 1.1 })
  },
}
