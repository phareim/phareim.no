/**
 * Neon Coast × Crystal Garden stage evolution: five audiovisual chapters
 * that unfold as levels rise (or across a Sprint / Ultra run). Pure data
 * and music-theory helpers — zero DOM/Vue imports so Node tests read it too.
 */
import type { GameMode } from './engine'

export interface StagePalette {
  ambient: string
  horizonAmbient: string
  canopy: string
  root: string
  wellBorder: string
  wellRim: string
  pulse: string
  sky: string[]
  sun: [string, string, string, string]
  sunGlow: string
  ridgeFar: string
  ridgeFarRim: string
  ridge: string
  ridgeRim: string
  aurora: [string, string] | null
  firefly: string
  accentCss: string
}

export interface StageMusic {
  bpm: number
  keyName: string
  /** Root MIDI note (e.g. 57 = A3). */
  rootMidi: number
  /** Scale intervals in semitones from root. */
  scale: readonly number[]
  /** 4-bar chord root offsets in semitones from rootMidi. */
  chords: readonly number[]
  /** 16-step bass octave/scale pattern (null = rest, 0 = chord root, 12 = octave, etc.). */
  bass: readonly (number | null)[]
  /** 16-step crystal arpeggio scale-degree offsets (null = rest). */
  arp: readonly (number | null)[]
  /** 16-step soaring lead scale-degree offsets (null = rest; plays at higher energy/stage). */
  lead: readonly (number | null)[]
  /** 16-step kick hits. */
  kick: readonly number[]
  /** 16-step snare/clap hits. */
  snare: readonly number[]
  /** 16-step hi-hat hits (0 = off, 1 = soft, 2 = open/accent). */
  hat: readonly number[]
}

export interface TetrisStage {
  index: number
  code: string
  name: string
  palette: StagePalette
  music: StageMusic
}

const MINOR_PENT = [0, 3, 5, 7, 10] as const
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10] as const

export const STAGES: readonly TetrisStage[] = [
  {
    index: 0,
    code: '01',
    name: 'DUSK TRELLIS',
    palette: {
      ambient: '#b2b9d5',
      horizonAmbient: '#a497d4',
      canopy: '#56c9b1',
      root: '#dd70c8',
      wellBorder: '#356b75',
      wellRim: '#56c9b1',
      pulse: '#ff8ae0',
      sky: ['#0b0616', '#140b26', '#1c1030', '#2a1a4c', '#43246e', '#6a2a7c', '#a8347e'],
      sun: ['#fff1b0', '#ffd23f', '#ff8a3d', '#ff2fa0'],
      sunGlow: '#ff8a3d',
      ridgeFar: '#2c2058',
      ridgeFarRim: '#6a4fb0',
      ridge: '#1c1440',
      ridgeRim: '#d0509e',
      aurora: null,
      firefly: '#56c9b1',
      accentCss: '#2ff3ff',
    },
    music: {
      bpm: 112,
      keyName: 'Am',
      rootMidi: 57, // A3
      scale: MINOR_PENT,
      chords: [0, -4, 3, -2], // Am -> F -> C -> G
      bass: [0, null, 0, null, 0, null, 12, null, 0, null, 0, null, 0, null, 7, null],
      arp: [0, null, 2, null, 4, null, 2, null, 5, null, 4, null, 2, null, 1, null],
      lead: [5, null, null, 4, null, null, 2, null, 3, null, null, 2, null, null, 0, null],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    },
  },
  {
    index: 1,
    code: '02',
    name: 'CYAN TIDE',
    palette: {
      ambient: '#9ec8de',
      horizonAmbient: '#88b2d8',
      canopy: '#2ff3ff',
      root: '#5e7bff',
      wellBorder: '#246684',
      wellRim: '#2ff3ff',
      pulse: '#2ff3ff',
      sky: ['#060918', '#0a142d', '#0f2042', '#16325e', '#1c4d7a', '#246f96', '#339bb4'],
      sun: ['#e8ffff', '#7cf8ff', '#2ff3ff', '#3a78ff'],
      sunGlow: '#2ff3ff',
      ridgeFar: '#162b54',
      ridgeFarRim: '#4a98d0',
      ridge: '#0f1e3d',
      ridgeRim: '#3ff0ff',
      aurora: ['#2ff3ff', '#56c9b1'],
      firefly: '#7cf8ff',
      accentCss: '#3ff0ff',
    },
    music: {
      bpm: 122,
      keyName: 'Dm',
      rootMidi: 50, // D3
      scale: MINOR_PENT,
      chords: [0, -2, -4, 3], // Dm -> C -> Bb -> F
      bass: [0, 0, 12, null, 0, null, 12, 0, 0, 0, 12, null, 0, 7, 12, null],
      arp: [0, 2, 4, null, 5, 4, 2, null, 0, 3, 4, null, 7, 5, 4, null],
      lead: [5, null, 7, null, 9, null, 7, 5, 4, null, 5, null, 4, null, 2, null],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 1],
    },
  },
  {
    index: 2,
    code: '03',
    name: 'ROSE BLOOM',
    palette: {
      ambient: '#c8a6dc',
      horizonAmbient: '#be8fd6',
      canopy: '#ff4fb8',
      root: '#ffd23f',
      wellBorder: '#7d3068',
      wellRim: '#ff4fb8',
      pulse: '#ff2fa0',
      sky: ['#120518', '#22092c', '#361144', '#521a5c', '#7c2470', '#b43084', '#e84f9a'],
      sun: ['#fff4e6', '#ffd23f', '#ff649e', '#ff2fa0'],
      sunGlow: '#ff2fa0',
      ridgeFar: '#3d1952',
      ridgeFarRim: '#b84fa8',
      ridge: '#281038',
      ridgeRim: '#ff4fb8',
      aurora: ['#ff4fb8', '#ffd23f'],
      firefly: '#ff8ae0',
      accentCss: '#ff4fb8',
    },
    music: {
      bpm: 132,
      keyName: 'F#m',
      rootMidi: 54, // F#3
      scale: AEOLIAN,
      chords: [0, -4, 3, -2], // F#m -> D -> A -> E
      bass: [0, 12, 0, 12, 0, 12, 0, 7, 0, 12, 0, 12, 0, 7, 10, 12],
      arp: [0, 2, 4, 6, 7, 4, 2, 4, 0, 2, 5, 7, 9, 7, 4, 2],
      lead: [7, null, 9, 7, 6, null, 4, null, 7, null, 11, 9, 7, null, 6, null],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      hat: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
    },
  },
  {
    index: 3,
    code: '04',
    name: 'SOLAR FLARE',
    palette: {
      ambient: '#d8b9a0',
      horizonAmbient: '#d09b88',
      canopy: '#ffd23f',
      root: '#ff4f7a',
      wellBorder: '#845430',
      wellRim: '#ffd23f',
      pulse: '#ffd23f',
      sky: ['#160812', '#28101c', '#401826', '#622332', '#92353c', '#c8553d', '#f28c38'],
      sun: ['#ffffff', '#fff1b0', '#ffd23f', '#ff5c40'],
      sunGlow: '#ffd23f',
      ridgeFar: '#461f34',
      ridgeFarRim: '#d97648',
      ridge: '#2d1222',
      ridgeRim: '#ffd23f',
      aurora: ['#ffd23f', '#ff5c8a'],
      firefly: '#fff1b0',
      accentCss: '#ffd23f',
    },
    music: {
      bpm: 142,
      keyName: 'Cm',
      rootMidi: 48, // C3
      scale: MINOR_PENT,
      chords: [0, -4, -2, 3], // Cm -> Ab -> Bb -> Eb
      bass: [0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 7, 10, 12, 7],
      arp: [0, 4, 2, 5, 4, 7, 5, 4, 0, 4, 3, 5, 7, 9, 7, 5],
      lead: [10, null, 9, 7, 5, null, 7, 9, 10, null, 12, 10, 9, null, 7, null],
      kick: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      hat: [2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 2],
    },
  },
  {
    index: 4,
    code: '05',
    name: 'ASTRAL SHRINE',
    palette: {
      ambient: '#bebcf2',
      horizonAmbient: '#a99ef0',
      canopy: '#7cf8ff',
      root: '#ff6be6',
      wellBorder: '#4c4696',
      wellRim: '#7cf8ff',
      pulse: '#fff1b0',
      sky: ['#050412', '#0b0824', '#14103c', '#22185c', '#37227e', '#5830a2', '#8c44c8'],
      sun: ['#ffffff', '#c8ffff', '#7cf8ff', '#ff6be6'],
      sunGlow: '#7cf8ff',
      ridgeFar: '#241c5e',
      ridgeFarRim: '#7cf8ff',
      ridge: '#140f3a',
      ridgeRim: '#ff6be6',
      aurora: ['#7cf8ff', '#ff6be6'],
      firefly: '#ffffff',
      accentCss: '#7cf8ff',
    },
    music: {
      bpm: 150,
      keyName: 'Em',
      rootMidi: 52, // E3
      scale: AEOLIAN,
      chords: [0, 3, -2, -4], // Em -> G -> D -> C
      bass: [0, 12, 0, 12, 0, 12, 7, 12, 0, 12, 0, 12, 10, 12, 7, 12],
      arp: [0, 4, 7, 9, 11, 9, 7, 4, 2, 4, 7, 11, 14, 11, 9, 7],
      lead: [14, null, 11, 12, 14, null, 11, 9, 7, null, 9, 11, 12, null, 14, null],
      kick: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1],
      hat: [2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 2],
    },
  },
] as const

/** Which stage (0..4) applies right now for a given mode & progress. */
export function stageIndexFor(
  level: number,
  mode: GameMode = 'classic',
  lines = 0,
  elapsedMs = 0,
  digCleared = 0,
): number {
  const n = STAGES.length
  if (mode === 'sprint') {
    return Math.min(n - 1, Math.floor(Math.max(0, lines) / 8))
  }
  if (mode === 'dig') {
    return Math.min(n - 1, Math.floor(Math.max(0, digCleared) / 4))
  }
  if (mode === 'ultra') {
    const byTime = Math.floor(Math.max(0, elapsedMs) / 24_000)
    const byLvl = Math.floor(Math.max(0, level - 1) / 2)
    return Math.min(n - 1, Math.max(byTime, byLvl))
  }
  // Classic Marathon: new stage every 2 levels, cycling cleanly after stage 5.
  return Math.floor(Math.max(0, level - 1) / 2) % n
}

export function stageAt(index: number): TetrisStage {
  const n = STAGES.length
  const idx = ((Math.floor(index) % n) + n) % n
  return STAGES[idx]!
}

/**
 * Convert a scale degree (can be negative or span multiple octaves) into
 * an exact MIDI note in the given stage's key and active chord root.
 */
export function scaleNote(stage: TetrisStage, degree: number, chordOffset = 0, octaveOffset = 0): number {
  const scale = stage.music.scale
  const len = scale.length
  const oct = Math.floor(degree / len)
  const idx = ((degree % len) + len) % len
  return stage.music.rootMidi + chordOffset + (oct + octaveOffset) * 12 + scale[idx]!
}

/** Current chord triad/7th in MIDI notes for the given bar index. */
export function chordNotes(stage: TetrisStage, barIndex: number, octaveOffset = 1): [number, number, number, number] {
  const chords = stage.music.chords
  const offset = chords[((barIndex % chords.length) + chords.length) % chords.length] ?? 0
  return [
    scaleNote(stage, 0, offset, octaveOffset),
    scaleNote(stage, 2, offset, octaveOffset),
    scaleNote(stage, 4, offset, octaveOffset),
    scaleNote(stage, 5, offset, octaveOffset),
  ]
}
