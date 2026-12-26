/**
 * Original Neon Coast Arcade radio tracks and per-station synth profiles.
 *
 * Pure data and note-parsing helpers (no window, no AudioContext, no game
 * imports) so tests can inspect every track and profile directly in Node.
 * Stations 0–2 play `themes/galaga/audio.ts` TRACKS, 3–5 play
 * `themes/outrun/audio.ts` TRACKS, and 6–9 play `ARCADE_TRACKS` here.
 */

export interface SeqBar {
  /** Chord root MIDI note for the bass line. */
  root: number
  /** Triad / colour voicing (MIDI notes) for the warm pad and arpeggio. */
  chord: readonly number[]
}

export interface SeqTrack {
  name?: string
  bpm: number
  bars: readonly SeqBar[]
  bass: string
  lead: readonly string[]
  kick: string
  snare: string
  hat: string
  arp: boolean
  pad: boolean
}

export interface SynthProfile {
  /** Octave jump for 'o' tokens in `bass`: -12 (deep drop) or +12 (disco octave). */
  bassOctave: -12 | 12
  bassWave: OscillatorType
  /** Sub-sine weight blended under the resonant bass filter (0..0.5). */
  bassSub: number
  bassCutoff: number
  bassFloor: number
  bassQ: number
  /** Dual-oscillator lead voicing, filter, delayed vibrato (cents) and delay send. */
  leadWave: OscillatorType
  leadWave2: OscillatorType
  leadDetune: number
  leadCutoff: number
  leadQ: number
  leadVib: number
  leadDelay: number
  leadVol: number
  /** Warm analog Juno-style pad parameters. */
  padCutoff: number
  padSweep: number
  padDetune: number
  padAttack: number
  padVol: number
  /** Stereo arpeggio shimmer. */
  arpWave: OscillatorType
  arpCutoff: number
  arpVol: number
  arpPattern: 'up' | 'updown' | 'pulse'
  /** Drum punch, gated-reverb send, gentle sidechain pump and micro-swing. */
  kickPunch: number
  snareGate: number
  sidechain: number
  swing: number
}

const NOTE: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
  F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
}

export function midi(name: string): number {
  const m = /^([A-G](?:#|b)?)(\d)$/.exec(name)
  if (!m) return -1
  const pc = NOTE[m[1]!]
  if (pc === undefined) return -1
  return 12 * (Number(m[2]) + 1) + pc
}

/** Lead lines parsed to 16th steps: [midi or -1 rest or -2 hold]. */
export function parseLead(bars: readonly string[]): number[] {
  const out: number[] = []
  for (const bar of bars) {
    for (const tok of bar.trim().split(/\s+/)) {
      const v = tok === '-' ? -2 : tok === '.' ? -1 : midi(tok)
      out.push(v, -2)
    }
  }
  return out
}

/**
 * Four original Neon Coast synthwave tracks for the arcade cabinets
 * (Space Paddle: Solar Monolith, G-Type: Force Pod Run, Invasive: Hive
 * Protocol, Hall of Fame: Crown of Neon).
 */
export const ARCADE_TRACKS: readonly (SeqTrack & { name: string })[] = [
  {
    name: 'SOLAR MONOLITH',
    bpm: 116,
    bars: [
      { root: 41, chord: [53, 56, 60] }, // Fm
      { root: 37, chord: [53, 56, 61] }, // Db
      { root: 44, chord: [51, 56, 60] }, // Ab
      { root: 39, chord: [51, 55, 58] }, // Eb
      { root: 41, chord: [53, 56, 60] }, // Fm
      { root: 37, chord: [53, 56, 61] }, // Db
      { root: 46, chord: [53, 58, 61] }, // Bbm
      { root: 36, chord: [52, 55, 60] }, // C
    ],
    bass: 'R.o.R.o.R.o.R.5.',
    lead: [
      'C5 - Ab4 - G4 Ab4 C5 -',
      'Db5 - C5 - Ab4 - F4 -',
      'Eb5 - - C5 Ab4 - Bb4 C5',
      'Bb4 - - - G4 - Ab4 Bb4',
      'C5 - Ab4 - F5 - Eb5 C5',
      'Db5 - C5 - Bb4 - Ab4 F4',
      'Bb4 - Db5 - F5 - Eb5 Db5',
      'C5 - - G4 E5 - C5 -',
    ],
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..x.x.o...x.x.o.',
    arp: true,
    pad: true,
  },
  {
    name: 'FORCE POD RUN',
    bpm: 138,
    bars: [
      { root: 36, chord: [48, 51, 55] }, // Cm
      { root: 36, chord: [48, 51, 55] }, // Cm
      { root: 44, chord: [51, 56, 60] }, // Ab
      { root: 46, chord: [53, 58, 62] }, // Bb
      { root: 36, chord: [48, 51, 55] }, // Cm
      { root: 39, chord: [51, 55, 58] }, // Eb
      { root: 41, chord: [53, 56, 60] }, // Fm
      { root: 43, chord: [50, 55, 59] }, // G
    ],
    bass: 'RoRoR.RoRoRoR.5.',
    lead: [
      'C5 . G4 C5 - Eb5 D5 C5',
      'D5 - Eb5 - G5 - F5 Eb5',
      'Eb5 - C5 - Ab4 - C5 Eb5',
      'D5 - - - Bb4 - C5 D5',
      'C5 . G4 C5 - G5 F5 Eb5',
      'G5 - - Eb5 Bb4 - Eb5 G5',
      'Ab5 - G5 - F5 - Eb5 F5',
      'G5 - - D5 B4 - D5 G5',
    ],
    kick: 'x...x...x..xx...',
    snare: '....x.......x..x',
    hat: 'x.xxx.xxx.xxx.xo',
    arp: true,
    pad: true,
  },
  {
    name: 'HIVE PROTOCOL',
    bpm: 122,
    bars: [
      { root: 43, chord: [55, 58, 62] }, // Gm
      { root: 43, chord: [55, 58, 62] }, // Gm
      { root: 39, chord: [51, 55, 58] }, // Eb
      { root: 38, chord: [50, 54, 57] }, // D
      { root: 43, chord: [55, 58, 62] }, // Gm
      { root: 36, chord: [48, 51, 55] }, // Cm
      { root: 44, chord: [51, 56, 60] }, // Ab (Phrygian bII colour)
      { root: 38, chord: [50, 54, 57] }, // D
    ],
    bass: 'R.R.o.5.R..Ro.R.',
    lead: [
      'G4 . Bb4 D5 - C5 Bb4 A4',
      'G4 - - - . F4 G4 Bb4',
      'Bb4 - G4 - Eb4 - G4 Bb4',
      'A4 - - - F#4 - G4 A4',
      'D5 . C5 Bb4 - D5 F5 D5',
      'Eb5 - D5 - C5 - Bb4 C5',
      'C5 - Ab4 - Eb5 - C5 Ab4',
      'A4 - F#4 - D5 - A4 -',
    ],
    kick: 'x..x..x.x...x...',
    snare: '....x.......x...',
    hat: 'x.x.x.o.x.x.x.x.',
    arp: true,
    pad: true,
  },
  {
    name: 'CROWN OF NEON',
    bpm: 110,
    bars: [
      { root: 38, chord: [54, 57, 61] }, // Dmaj7
      { root: 35, chord: [50, 54, 57] }, // Bm7
      { root: 43, chord: [54, 59, 62] }, // Gmaj7
      { root: 45, chord: [52, 57, 61] }, // A
      { root: 38, chord: [54, 57, 61] }, // Dmaj7
      { root: 42, chord: [54, 57, 61] }, // F#m
      { root: 43, chord: [54, 59, 62] }, // Gmaj7
      { root: 45, chord: [52, 57, 61] }, // A
    ],
    bass: 'R..R.o.5R..R.o..',
    lead: [
      'F#5 - E5 - D5 - A4 B4',
      'D5 - - - . B4 D5 E5',
      'F#5 - E5 - D5 - B4 D5',
      'E5 - - - C#5 - D5 E5',
      'A5 - F#5 - E5 - D5 F#5',
      'F#5 - E5 - C#5 - A4 C#5',
      'D5 - E5 - F#5 - E5 D5',
      'E5 - - C#5 A4 - D5 E5',
    ],
    kick: 'x...x..x..x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.o.x.x.x.x.',
    arp: true,
    pad: true,
  },
]

export const ARCADE_TRACK_NAMES: readonly string[] = ARCADE_TRACKS.map(t => t.name)

/**
 * Tailored synthwave timbre profile per dial position (0–9):
 * 0–2 Galaga, 3–5 OutRun, 6–9 Neon Coast Arcade.
 */
export const STATION_PROFILES: readonly SynthProfile[] = [
  // 0 · STARDUST RUN — bright heroic space-arcade synth
  {
    bassOctave: -12, bassWave: 'sawtooth', bassSub: 0.28, bassCutoff: 2100, bassFloor: 280, bassQ: 2.4,
    leadWave: 'square', leadWave2: 'sawtooth', leadDetune: 7, leadCutoff: 3800, leadQ: 1.6, leadVib: 10, leadDelay: 0.42, leadVol: 0.082,
    padCutoff: 1250, padSweep: 680, padDetune: 8, padAttack: 0.14, padVol: 0.068,
    arpWave: 'square', arpCutoff: 2900, arpVol: 0.042, arpPattern: 'up',
    kickPunch: 1.0, snareGate: 0.38, sidechain: 0.24, swing: 0,
  },
  // 1 · VOID CHOIR — wide Vangelis / dreamwave space ballad
  {
    bassOctave: -12, bassWave: 'sawtooth', bassSub: 0.38, bassCutoff: 1450, bassFloor: 210, bassQ: 2.0,
    leadWave: 'triangle', leadWave2: 'sawtooth', leadDetune: 9, leadCutoff: 2900, leadQ: 1.4, leadVib: 16, leadDelay: 0.52, leadVol: 0.09,
    padCutoff: 1100, padSweep: 820, padDetune: 11, padAttack: 0.26, padVol: 0.082,
    arpWave: 'triangle', arpCutoff: 2200, arpVol: 0.036, arpPattern: 'updown',
    kickPunch: 0.92, snareGate: 0.52, sidechain: 0.2, swing: 0.02,
  },
  // 2 · BULLET BALLET — relentless high-BPM dogfight overdrive
  {
    bassOctave: -12, bassWave: 'sawtooth', bassSub: 0.24, bassCutoff: 2600, bassFloor: 340, bassQ: 3.2,
    leadWave: 'sawtooth', leadWave2: 'square', leadDetune: 8, leadCutoff: 4400, leadQ: 2.2, leadVib: 8, leadDelay: 0.34, leadVol: 0.084,
    padCutoff: 1500, padSweep: 600, padDetune: 7, padAttack: 0.09, padVol: 0.055,
    arpWave: 'square', arpCutoff: 3400, arpVol: 0.046, arpPattern: 'up',
    kickPunch: 1.1, snareGate: 0.34, sidechain: 0.3, swing: 0,
  },
  // 3 · FOR NOVA — classic coastal OutRun sunset nostalgia
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.3, bassCutoff: 1850, bassFloor: 240, bassQ: 2.5,
    leadWave: 'square', leadWave2: 'sawtooth', leadDetune: 8, leadCutoff: 3500, leadQ: 1.7, leadVib: 12, leadDelay: 0.44, leadVol: 0.082,
    padCutoff: 1380, padSweep: 720, padDetune: 9, padAttack: 0.16, padVol: 0.074,
    arpWave: 'triangle', arpCutoff: 2800, arpVol: 0.044, arpPattern: 'updown',
    kickPunch: 1.0, snareGate: 0.44, sidechain: 0.26, swing: 0.015,
  },
  // 4 · SOUTHIE NIGHTS — midnight velvet highway cruiser
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.4, bassCutoff: 1550, bassFloor: 210, bassQ: 2.8,
    leadWave: 'sawtooth', leadWave2: 'triangle', leadDetune: 10, leadCutoff: 2850, leadQ: 1.5, leadVib: 15, leadDelay: 0.5, leadVol: 0.086,
    padCutoff: 1050, padSweep: 780, padDetune: 11, padAttack: 0.24, padVol: 0.08,
    arpWave: 'triangle', arpCutoff: 2100, arpVol: 0.036, arpPattern: 'updown',
    kickPunch: 1.02, snareGate: 0.55, sidechain: 0.28, swing: 0.04,
  },
  // 5 · SIDE B SUNRISE — blazing dawn turbo synthwave
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.28, bassCutoff: 2400, bassFloor: 300, bassQ: 3.0,
    leadWave: 'sawtooth', leadWave2: 'sawtooth', leadDetune: 9, leadCutoff: 4300, leadQ: 2.0, leadVib: 10, leadDelay: 0.4, leadVol: 0.082,
    padCutoff: 1450, padSweep: 700, padDetune: 8, padAttack: 0.11, padVol: 0.06,
    arpWave: 'square', arpCutoff: 3200, arpVol: 0.042, arpPattern: 'updown',
    kickPunch: 1.08, snareGate: 0.4, sidechain: 0.32, swing: 0,
  },
  // 6 · SOLAR MONOLITH — gleaming cosmic prism synthwave (Space Paddle)
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.34, bassCutoff: 1950, bassFloor: 240, bassQ: 2.7,
    leadWave: 'square', leadWave2: 'sawtooth', leadDetune: 8, leadCutoff: 3700, leadQ: 1.8, leadVib: 13, leadDelay: 0.48, leadVol: 0.084,
    padCutoff: 1280, padSweep: 920, padDetune: 10, padAttack: 0.18, padVol: 0.078,
    arpWave: 'triangle', arpCutoff: 3100, arpVol: 0.046, arpPattern: 'updown',
    kickPunch: 1.04, snareGate: 0.46, sidechain: 0.28, swing: 0.02,
  },
  // 7 · FORCE POD RUN — relentless cyber-shmup darksynth (G-Type)
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.32, bassCutoff: 2800, bassFloor: 310, bassQ: 3.6,
    leadWave: 'sawtooth', leadWave2: 'sawtooth', leadDetune: 10, leadCutoff: 4600, leadQ: 2.3, leadVib: 9, leadDelay: 0.38, leadVol: 0.085,
    padCutoff: 1320, padSweep: 760, padDetune: 9, padAttack: 0.1, padVol: 0.062,
    arpWave: 'square', arpCutoff: 3500, arpVol: 0.044, arpPattern: 'pulse',
    kickPunch: 1.14, snareGate: 0.42, sidechain: 0.34, swing: 0,
  },
  // 8 · HIVE PROTOCOL — eerie alien-noir Carpenter pulse (Invasive)
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.35, bassCutoff: 2250, bassFloor: 230, bassQ: 3.8,
    leadWave: 'sawtooth', leadWave2: 'square', leadDetune: 11, leadCutoff: 3200, leadQ: 2.4, leadVib: 14, leadDelay: 0.48, leadVol: 0.082,
    padCutoff: 980, padSweep: 880, padDetune: 12, padAttack: 0.24, padVol: 0.076,
    arpWave: 'sawtooth', arpCutoff: 2400, arpVol: 0.038, arpPattern: 'pulse',
    kickPunch: 1.06, snareGate: 0.48, sidechain: 0.28, swing: 0.03,
  },
  // 9 · CROWN OF NEON — golden-hour victory anthem (Hall of Fame)
  {
    bassOctave: 12, bassWave: 'sawtooth', bassSub: 0.4, bassCutoff: 1550, bassFloor: 220, bassQ: 2.0,
    leadWave: 'triangle', leadWave2: 'sawtooth', leadDetune: 8, leadCutoff: 3600, leadQ: 1.5, leadVib: 14, leadDelay: 0.5, leadVol: 0.088,
    padCutoff: 1380, padSweep: 940, padDetune: 10, padAttack: 0.24, padVol: 0.084,
    arpWave: 'triangle', arpCutoff: 3200, arpVol: 0.044, arpPattern: 'updown',
    kickPunch: 0.98, snareGate: 0.5, sidechain: 0.24, swing: 0.035,
  },
]
