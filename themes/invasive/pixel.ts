/**
 * INVASIVE: the drawing. Neon Shrine's pixel stage; one cell of the engine's
 * grid is `CELL` logical pixels, and every cell of the sky is a four-pixel
 * invader with two frames, so the whole ceiling marches in place on the beat.
 *
 * Five distinct species ecologies evolve the night sky, ridges, and vascular
 * anatomy (pulsing arteries, cracked chitin plates, electric synapses, hydra
 * regen nodes, and crowned mutated boss hearts). Nothing here knows the rules:
 * Game.vue reads the engine's state and asks these painters for canvases.
 */
import { makeCanvas } from '../base/pixel/stage'
import { mix } from '../base/pixel/sprites'
import { DUSK, disc, ditherGradient, hash2, paintRidge, rect } from '../base/pixel/scenery'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement

/** Logical pixels per grid cell. */
export const CELL = 4

export const INK = '#0b0616'
export const CYAN = '#2ff3ff'
export const GOLD = '#ffd23f'
export const WHITE = '#fff4ff'
export const CRIMSON = '#ff3b5c'
export const LIME = '#b6ff4a'

import type { BossKind } from './engine'

/** A species' organic & atmospheric ecology palette. */
export interface Look {
  dark: string
  mid: string
  hi: string
  glow: string
  vein: string
  veinHi: string
  chitin: string
  chitinHi: string
  synapse: string
  regen: string
  skyStops: readonly string[]
  ridgeFar: string
  ridgeFarRim: string
  ridge: string
  ridgeRim: string
  feature: 'pollen' | 'storm' | 'embers' | 'aurora' | 'eclipse' | 'abyss' | 'neural'
}

/** One ecology per species, in the engine's order (MOSS, VINE, CORAL, MYCEL, CROWN). */
export const LOOKS: readonly Look[] = [
  {
    dark: '#b01874', mid: '#ff2fa0', hi: '#ff8ae0', glow: '#ff2fa0',
    vein: '#ff3b5c', veinHi: '#ffd23f',
    chitin: '#8f86b8', chitinHi: '#f2e9ff',
    synapse: '#2ff3ff', regen: '#b6ff4a',
    skyStops: [DUSK.sky0, DUSK.sky1, DUSK.sky2, DUSK.sky3, DUSK.sky4, DUSK.sky5, DUSK.sky6],
    ridgeFar: DUSK.ridgeFar, ridgeFarRim: DUSK.ridgeFarRim, ridge: DUSK.ridge, ridgeRim: DUSK.ridgeRim,
    feature: 'pollen',
  },
  {
    dark: '#54259e', mid: '#9a4ff0', hi: '#cfc6ff', glow: '#9a4ff0',
    vein: '#ff3fae', veinHi: '#7ce4ff',
    chitin: '#7e86c8', chitinHi: '#e8f4ff',
    synapse: '#2ff3ff', regen: '#b6ff4a',
    skyStops: ['#080516', '#100a2a', '#1b1144', '#2a1a62', '#442684', '#6834a6'],
    ridgeFar: '#221854', ridgeFarRim: '#7060d0', ridge: '#150e38', ridgeRim: '#9a4ff0',
    feature: 'storm',
  },
  {
    dark: '#9e1638', mid: '#ff8a3d', hi: '#fff1b0', glow: '#ff8a3d',
    vein: '#ff2fa0', veinHi: '#ffd23f',
    chitin: '#9888b8', chitinHi: '#fff4ff',
    synapse: '#3ff0ff', regen: '#b6ff4a',
    skyStops: ['#0c0514', '#1d0a20', '#38122c', '#5e1b36', '#8c2b3c', '#bd4a3d'],
    ridgeFar: '#3d1634', ridgeFarRim: '#b84a54', ridge: '#240d24', ridgeRim: '#ff8a3d',
    feature: 'embers',
  },
  {
    dark: '#1f7a6e', mid: '#3fd8b0', hi: '#b6ff4a', glow: '#3fd8b0',
    vein: '#ffb13f', veinHi: '#fff4ff',
    chitin: '#6b94ad', chitinHi: '#d9f8ff',
    synapse: '#2ff3ff', regen: '#b6ff4a',
    skyStops: ['#060b16', '#0a1626', '#10263a', '#163d4f', '#1c5664', '#267278'],
    ridgeFar: '#122f46', ridgeFarRim: '#3fd8b0', ridge: '#0c1f32', ridgeRim: '#7ce4ff',
    feature: 'aurora',
  },
  {
    dark: '#c4861c', mid: '#ffd23f', hi: '#fff4ff', glow: '#ffd23f',
    vein: '#ff3b5c', veinHi: '#fff4ff',
    chitin: '#7a5496', chitinHi: '#ffd23f',
    synapse: '#2ff3ff', regen: '#b6ff4a',
    skyStops: ['#070410', '#18071a', '#340d24', '#5c142e', '#8c2238', '#bf4536'],
    ridgeFar: '#301028', ridgeFarRim: '#e07a40', ridge: '#1c0a1e', ridgeRim: '#ffd23f',
    feature: 'eclipse',
  },
]

/** Bespoke boss ecology for ARMORED NAUTILUS (Layer 10, 25, ...): abyssal pearl & iridescent carapace. */
export const NAUTILUS_LOOK: Look = {
  dark: '#22527c', mid: '#48b8d0', hi: '#ffe49e', glow: '#48b8d0',
  vein: '#ff5277', veinHi: '#ffd23f',
  chitin: '#b8a4d6', chitinHi: '#fff4ff',
  synapse: '#2ff3ff', regen: '#b6ff4a',
  skyStops: ['#050816', '#09132a', '#102242', '#18365c', '#234c78', '#336694'],
  ridgeFar: '#162d52', ridgeFarRim: '#48b8d0', ridge: '#0d1c36', ridgeRim: '#ffe49e',
  feature: 'abyss',
}

/** Bespoke boss ecology for SYNAPSE OVERMIND (Layer 15, 30, ...): high-voltage neural crown. */
export const OVERMIND_LOOK: Look = {
  dark: '#2b1e78', mid: '#2ff3ff', hi: '#fff4ff', glow: '#2ff3ff',
  vein: '#ff2fa0', veinHi: '#ffd23f',
  chitin: '#7888cc', chitinHi: '#e6f7ff',
  synapse: '#7ce4ff', regen: '#b6ff4a',
  skyStops: ['#060416', '#0f0a30', '#191452', '#262078', '#3532a0', '#4850c8'],
  ridgeFar: '#1d1c62', ridgeFarRim: '#2ff3ff', ridge: '#11103c', ridgeRim: '#ff2fa0',
  feature: 'neural',
}

export function lookKeyFor(layer: number, bossKind: BossKind = 'none', lookIndex?: number): string {
  if (bossKind === 'nautilus') return 'nautilus'
  if (bossKind === 'overmind') return 'overmind'
  if (typeof lookIndex === 'number') return `idx:${((lookIndex % LOOKS.length) + LOOKS.length) % LOOKS.length}`
  return `slot:${(layer - 1) % LOOKS.length}`
}

export function lookFor(layer: number, bossKind: BossKind = 'none', lookIndex?: number): Look {
  if (bossKind === 'nautilus') return NAUTILUS_LOOK
  if (bossKind === 'overmind') return OVERMIND_LOOK
  if (typeof lookIndex === 'number') {
    return LOOKS[((lookIndex % LOOKS.length) + LOOKS.length) % LOOKS.length]!
  }
  return LOOKS[(layer - 1) % LOOKS.length]!
}

// ---------------------------------------------------------------- cells

/** The two frames of a cell: X = body, o = eye. */
const FRAMES: readonly (readonly string[])[] = [
  ['X..X', 'XXXX', 'oXXo', 'X..X'],
  ['.XX.', 'XXXX', 'oXXo', '.XX.'],
]
/** A hardened stem: a solid block with a rim. */
const BARK: readonly string[] = ['XXXX', 'XooX', 'XooX', 'XXXX']
/** Pulsing vascular artery: thick conduit that swells on the beat. */
const ARTERY_FRAMES: readonly (readonly string[])[] = [
  ['XooX', 'XooX', 'XooX', 'XooX'],
  ['XooX', 'oooo', 'oooo', 'XooX'],
]
/** 3-HP chitin armor plates: intact (2), cracked (1), fractured (0). */
const CHITIN_FRAMES: readonly (readonly string[])[] = [
  ['X..X', '.oo.', 'X..X', '.XX.'],
  ['XXXX', 'X.oX', 'Xo.X', 'XXXX'],
  ['XXXX', 'XooX', 'XooX', 'XXXX'],
]
/** Electric nerve ganglion: oscillating star relay. */
const SYNAPSE_FRAMES: readonly (readonly string[])[] = [
  ['o..o', '.XX.', '.XX.', 'o..o'],
  ['.oo.', 'oXXo', 'oXXo', '.oo.'],
]
/** Regenerative hydra bud: twin sprouting tendrils. */
const REGEN_FRAMES: readonly (readonly string[])[] = [
  ['X..X', '.oo.', 'XooX', '.XX.'],
  ['.XX.', 'XooX', '.oo.', 'X..X'],
]

function glyph(rows: readonly string[], body: string, eye: string, rim?: string): Canvas {
  const c = makeCanvas(CELL, CELL)
  const g = c.getContext('2d')!
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const ch = rows[y]![x]
    if (ch === '.') continue
    if (rim && y === 0 && ch === 'X') g.fillStyle = rim
    else g.fillStyle = ch === 'o' ? eye : body
    g.fillRect(x, y, 1, 1)
  }
  return c
}

/** What a cell is drawn as. */
export const PART = {
  Flesh: 0,
  Stem: 1,
  Tip: 2,
  Bark: 3,
  Root: 4,
  Dying: 5,
  Artery: 6,
  Chitin: 7,
  Synapse: 8,
  Regen: 9,
} as const
export type Part = typeof PART[keyof typeof PART]

const cellCache = new Map<string, Canvas>()

/**
 * A cell's sprite. `level` 0–2 is how lit it is (the pulse from the heart
 * passes through as a wave of level 2; for Chitin, `level` 0–2 is remaining
 * integrity 1..3 HP); `frame` 0/1 is the march.
 */
export function cellSprite(look: Look, part: Part, frame: number, level: number): Canvas {
  const key = `${look.mid}|${part}|${frame}|${level}`
  let c = cellCache.get(key)
  if (c) return c
  let body: string
  let eye = INK
  let rim: string | undefined
  let rows = FRAMES[frame & 1]!
  switch (part) {
    case PART.Flesh:
      body = level === 0 ? mix(look.dark, INK, 0.5) : level === 1 ? look.dark : look.mid
      eye = level === 2 ? WHITE : mix(look.dark, INK, 0.85)
      break
    case PART.Stem:
      body = level === 0 ? look.dark : level === 1 ? look.mid : look.hi
      eye = level === 2 ? WHITE : INK
      break
    case PART.Tip:
      body = level === 2 ? WHITE : look.hi
      eye = INK
      break
    case PART.Bark:
      rows = BARK
      body = level === 2 ? look.hi : mix(look.mid, '#cfc6ff', 0.45)
      eye = mix(look.dark, INK, 0.4)
      break
    case PART.Root:
      body = level === 0 ? '#9e1638' : CRIMSON
      eye = level === 2 ? WHITE : INK
      break
    case PART.Artery:
      rows = ARTERY_FRAMES[level === 2 ? 1 : (frame & 1)]!
      body = level === 2 ? look.veinHi : look.vein
      eye = level === 2 ? WHITE : level === 1 ? look.veinHi : mix(look.vein, GOLD, 0.55)
      break
    case PART.Chitin: {
      const idx = Math.max(0, Math.min(2, level))
      rows = CHITIN_FRAMES[idx]!
      body = idx === 2 ? look.chitin : idx === 1 ? mix(look.chitin, look.chitinHi, 0.35) : CRIMSON
      eye = idx === 2 ? mix(look.chitin, INK, 0.6) : idx === 1 ? WHITE : GOLD
      rim = idx === 2 ? look.chitinHi : WHITE
      break
    }
    case PART.Synapse:
      rows = SYNAPSE_FRAMES[frame & 1]!
      body = level === 2 ? WHITE : look.synapse
      eye = level === 2 ? GOLD : level === 1 ? WHITE : look.hi
      break
    case PART.Regen:
      rows = REGEN_FRAMES[frame & 1]!
      body = level === 2 ? WHITE : look.regen
      eye = level === 2 ? GOLD : '#1f7a6e'
      break
    default:
      // Severed dying fuse: incandescent white-hot to electric cyan-gold ember.
      body = level === 2 ? WHITE : level === 1 ? GOLD : '#8f86b8'
      eye = level === 2 ? CYAN : level === 1 ? WHITE : INK
  }
  c = glyph(rows, body, eye, rim)
  cellCache.set(key, c)
  return c
}

/**
 * A pod: a swelling one pixel larger than its cell all round.
 * `stage`: 0 = calm, 1 = pulsing on beat, 2 = swollen and about to launch a spore.
 */
export function podSprite(look: Look, stage: boolean | 0 | 1 | 2): Canvas {
  const s = typeof stage === 'boolean' ? (stage ? 1 : 0) : stage
  const key = `pod|${look.mid}|${s}`
  let c = cellCache.get(key)
  if (c) return c
  const rows = s > 0
    ? ['.XXXX.', 'XhhXXX', 'XhccXX', 'XXccXd', 'XXXXdd', '.XXdd.']
    : ['......', '.XXXX.', '.XhXX.', '.XXXd.', '.XXdd.', '......']
  c = makeCanvas(6, 6)
  const g = c.getContext('2d')!
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    const ch = rows[y]![x]
    if (ch === '.') continue
    if (ch === 'h') g.fillStyle = WHITE
    else if (ch === 'c') g.fillStyle = s === 2 ? CRIMSON : GOLD
    else if (ch === 'd') g.fillStyle = s === 2 ? '#9e1638' : '#c4861c'
    else g.fillStyle = s === 2 ? '#ff8a3d' : GOLD
    g.fillRect(x, y, 1, 1)
  }
  cellCache.set(key, c)
  return c
}

/** The heart, three cells square: the one big invader the rest are made of. */
const HEART_ROWS: readonly string[] = [
  '..XX....XX..',
  '...X....X...',
  '..XXXXXXXX..',
  '.XXXXXXXXXX.',
  'XXXooXXooXXX',
  'XXXooXXooXXX',
  'XXXXXXXXXXXX',
  '.XXXXXXXXXX.',
  '..XX.XX.XX..',
  '.XX..XX..XX.',
  'XX...XX...XX',
  '............',
]
/** Crowned mutated apex heart: horned silhouette with blazing crest. */
const MUTATED_HEART_ROWS: readonly string[] = [
  'X.XX.XX.XX.X',
  '.XX.XXXX.XX.',
  '..XXXXXXXX..',
  '.XXXXXXXXXX.',
  'XXXooXXooXXX',
  'XXXooXXooXXX',
  'XXXXXXXXXXXX',
  '.XXXXXXXXXX.',
  'X.XX.XX.XX.X',
  '.XX..XX..XX.',
  'XX...XX...XX',
  '............',
]
/** Armored Nautilus heart: spiraled shell-crested core. */
const NAUTILUS_HEART_ROWS: readonly string[] = [
  '..XXXXXXXX..',
  '.XX......XX.',
  'XX.XXXXXX.XX',
  'X.XX....XX.X',
  'X.XooXXooX.X',
  'X.XooXXooX.X',
  'X.XXXXXXXX.X',
  'XX.XXXXXX.XX',
  '.XX.XXXX.XX.',
  '..XX.XX.XX..',
  '..X..XX..X..',
  '............',
]
/** Synapse Overmind heart: three-eyed neural cortex with electric crown nodes. */
const OVERMIND_HEART_ROWS: readonly string[] = [
  'X..XX..XX..X',
  '.XX.XXXX.XX.',
  '..XXXXXXXX..',
  '.XooXooXooX.',
  'XXooXooXooXX',
  'XXXXXXXXXXXX',
  '.XXXXXXXXXX.',
  '..XX.XX.XX..',
  '.XX..XX..XX.',
  'X..X.XX.X..X',
  '...X....X...',
  '............',
]
/** Cracks that open as it is hurt (1 and 2 = how far gone). */
const HEART_CRACKS: readonly string[] = [
  '............',
  '............',
  '......2.....',
  '.....12.....',
  '.....1...2..',
  '....11..2...',
  '...1...22...',
  '..1....2....',
  '............',
  '............',
  '............',
  '............',
]

/** `hurt` 0–2, `beat` true on the thump (it swells), `flash` true when the lance is on it. */
export function heartSprite(
  look: Look,
  hurt: number,
  beat: boolean,
  flash: boolean,
  mutated = false,
  bossKind: BossKind = 'none',
): Canvas {
  const key = `heart|${look.mid}|${hurt}|${beat}|${flash}|${mutated ? 1 : 0}|${bossKind}`
  let c = cellCache.get(key)
  if (c) return c
  const n = 12
  const base = makeCanvas(n, n)
  const g = base.getContext('2d')!
  const rows = bossKind === 'nautilus'
    ? NAUTILUS_HEART_ROWS
    : bossKind === 'overmind'
      ? OVERMIND_HEART_ROWS
      : mutated
        ? MUTATED_HEART_ROWS
        : HEART_ROWS
  const body = flash ? WHITE : beat ? (mutated ? WHITE : look.hi) : (mutated ? GOLD : look.mid)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ch = rows[y]![x]
    if (ch === '.') { g.fillStyle = INK; g.fillRect(x, y, 1, 1); continue }
    const crack = Number(HEART_CRACKS[y]![x]) || 0
    let col = body
    if (ch === 'o') {
      col = flash ? CRIMSON : bossKind === 'overmind' ? (beat ? WHITE : GOLD) : mutated ? (beat ? WHITE : CRIMSON) : INK
    } else if (crack && crack <= hurt) {
      col = mutated || bossKind !== 'none' ? CRIMSON : INK
    } else if (bossKind === 'nautilus' && (y === 0 || x === 0 || x === 11) && !flash) {
      col = beat ? WHITE : look.chitinHi
    } else if (bossKind === 'overmind' && y <= 1 && !flash) {
      col = beat ? WHITE : '#ff2fa0'
    } else if (mutated && y <= 1 && !flash) {
      col = beat ? WHITE : CRIMSON
    } else if (y > 7 && !flash) {
      col = look.dark
    }
    g.fillStyle = col
    g.fillRect(x, y, 1, 1)
  }
  cellCache.set(key, base)
  return base
}

// ---------------------------------------------------------------- the cannon

const CANNON_ROWS: readonly string[] = [
  '.....w.....',
  '....ccc....',
  '....cCc....',
  '..ccccccc..',
  '.ccCCCCCcc.',
  'ccccccccccc',
  'kK.kK.kK.kK',
]
const CANNON_PAL: Record<string, string> = { w: WHITE, c: CYAN, C: '#1a9fc4', k: INK, K: '#5a5285' }

const cannonCache = new Map<string, Canvas>()
/** `mode`: plain, charging (>80% gold tip), lit gold with the lance, or grey while snared. */
export function cannonSprite(mode: 'plain' | 'ready' | 'lance' | 'snared'): Canvas {
  let c = cannonCache.get(mode)
  if (c) return c
  const pal = mode === 'lance'
    ? { ...CANNON_PAL, c: GOLD, C: '#c4861c' }
    : mode === 'ready'
      ? { ...CANNON_PAL, w: GOLD, c: '#7ce4ff', C: '#1a9fc4' }
      : mode === 'snared'
        ? { ...CANNON_PAL, c: '#8f86b8', C: '#5a5285', w: '#8f86b8' }
        : CANNON_PAL
  c = makeCanvas(11, 7)
  const g = c.getContext('2d')!
  for (let y = 0; y < 7; y++) for (let x = 0; x < 11; x++) {
    const ch = CANNON_ROWS[y]![x]!
    if (ch === '.') continue
    g.fillStyle = pal[ch]!
    g.fillRect(x, y, 1, 1)
  }
  cannonCache.set(mode, c)
  return c
}

// ---------------------------------------------------------------- the town

export const HOUSE_H = 12
/** Window x offsets in a house 20 pixels wide; they go out left to right. */
export const WINDOW_X: readonly number[] = [2, 6, 12, 16]
export const WINDOW_Y = 6

/**
 * A house, 20×12: a roof, a wall, four windows and a door. `lights` of the
 * four windows are lit; a house with none is a silhouette.
 */
export function paintHouse(g: G, x: number, roofY: number, lights: number, salt: number) {
  const dark = lights <= 0
  const wall = dark ? '#1c1436' : DUSK.wall
  const wallL = dark ? '#241a44' : DUSK.wallL
  const roof = dark ? '#2a1438' : DUSK.roof
  const roofL = dark ? '#3a1c4c' : DUSK.roofL
  // Roof: four rows, stepping in.
  for (let r = 0; r < 4; r++) {
    const inset = 3 - r
    rect(g, r === 0 ? roofL : roof, x + inset, roofY + r, 20 - inset * 2, 1)
  }
  if (!dark) rect(g, DUSK.roofHi, x + 3, roofY, 14, 1)
  rect(g, wall, x + 1, roofY + 4, 18, HOUSE_H - 4)
  rect(g, wallL, x + 1, roofY + 4, 18, 1)
  // A chimney on some.
  if (hasChimney(salt)) rect(g, roof, x + 14, roofY - 2, 2, 3)
  rect(g, dark ? INK : DUSK.wallD, x + 9, roofY + 8, 2, 4) // door
  for (let i = 0; i < WINDOW_X.length; i++) {
    const lit = i >= WINDOW_X.length - lights
    const wx = x + WINDOW_X[i]!
    rect(g, lit ? DUSK.window : INK, wx, roofY + WINDOW_Y, 2, 3)
    if (lit) rect(g, '#fff1b0', wx, roofY + WINDOW_Y, 2, 1)
  }
}

export function hasChimney(salt: number): boolean {
  return hash2(salt, 3, 71) > 0.4
}

/** Tiny streetlight standing on the sidewalk between houses. */
export function paintStreetLamp(g: G, x: number, groundY: number, lit: boolean) {
  rect(g, '#271f50', x, groundY - 7, 1, 7)
  rect(g, lit ? GOLD : '#3a2f70', x - 1, groundY - 8, 3, 1)
  if (lit) rect(g, WHITE, x, groundY - 8, 1, 1)
}

/**
 * The ecology-tinted backdrop: a night sky tailored to the active species,
 * optional eclipse corona, two mountain ridges, the street, and the earth
 * strip below (where a touch finger rests).
 */
export function paintBackdrop(
  vw: number,
  vh: number,
  groundY: number,
  layer = 1,
  bossKind: BossKind = 'none',
  lookIndex?: number,
): Canvas {
  const look = lookFor(layer, bossKind, lookIndex)
  const c = makeCanvas(vw, vh)
  const g = c.getContext('2d')!
  const horizon = groundY - 4
  ditherGradient(g, 0, 0, vw, horizon, [...look.skyStops])
  // Fixed stars; the ceiling hides most of them until a layer falls.
  for (let i = 0; i < (vw * horizon) / 200; i++) {
    const x = Math.floor(hash2(i, 1, 41 + (layer % 7)) * vw)
    const y = Math.floor(Math.pow(hash2(i, 2, 41 + (layer % 7)), 1.4) * horizon * 0.82)
    rect(g, hash2(i, 3, 41) > 0.72 ? DUSK.starHi : '#6a5fa0', x, y)
  }
  // CROWN ecology: eclipsed crimson-gold sun peeking above the far ridge!
  if (look.feature === 'eclipse') {
    const sx = Math.round(vw * 0.5)
    const sy = Math.max(18, horizon - 18)
    const r = Math.max(11, Math.min(20, Math.round(vw * 0.085)))
    disc(g, GOLD, sx, sy, r + 2)
    disc(g, '#ff8a3d', sx, sy, r + 1)
    disc(g, '#160618', sx, sy, r - 1)
    // Crisp retro scan bands slicing the lower corona.
    for (let by = sy + 2; by <= sy + r + 2; by += 3) {
      rect(g, look.skyStops[look.skyStops.length - 2]!, sx - r - 3, by, (r + 3) * 2, 1)
    }
  } else if (look.feature === 'abyss') {
    // NAUTILUS ecology: giant pearl moon haloing the deep ocean trench.
    const sx = Math.round(vw * 0.5)
    const sy = Math.max(20, horizon - 20)
    const r = Math.max(10, Math.min(18, Math.round(vw * 0.075)))
    disc(g, '#48b8d0', sx, sy, r + 2)
    disc(g, '#18365c', sx, sy, r)
    disc(g, '#ffe49e', sx, sy, Math.max(4, Math.floor(r * 0.45)))
    disc(g, '#09132a', sx + 2, sy, Math.max(3, Math.floor(r * 0.3)))
  } else if (look.feature === 'neural') {
    // OVERMIND ecology: faint synaptic lattice over the horizon.
    g.globalAlpha = 0.22
    for (let x = 8; x < vw; x += 18) rect(g, CYAN, x, Math.max(0, horizon - 32), 1, 32)
    for (let y = Math.max(6, horizon - 28); y < horizon; y += 8) rect(g, '#ff2fa0', 0, y, vw, 1)
    g.globalAlpha = 1
  }
  const sharp = look.feature === 'storm' || look.feature === 'neural' ? 0.95 : look.feature === 'embers' ? 0.75 : 0.55
  paintRidge(g, vw, horizon - 6, 22, groundY, look.ridgeFar, look.ridgeFarRim, 4 + (layer % 5) * 3, sharp)
  paintRidge(g, vw, horizon + 2, 12, groundY, look.ridge, look.ridgeRim, 9 + (layer % 5) * 3, sharp * 0.55)
  // The street and the earth below.
  rect(g, '#2a1f4a', 0, groundY, vw, 1)
  rect(g, '#1c1030', 0, groundY + 1, vw, 2)
  rect(g, INK, 0, groundY + 3, vw, Math.max(0, vh - groundY - 3))
  for (let y = groundY + 4; y < vh; y += 2) for (let x = 0; x < vw; x++) {
    const h = hash2(x, y, 19)
    if (h > 0.965) rect(g, '#2a1f4a', x, y, h > 0.985 ? 2 : 1, 1)
    else if (h < 0.008) rect(g, '#3a1a4a', x, y, 1, 2)
  }
  return c
}

/** A stone pillar at the edge of the field on a wide screen. */
export function paintPillar(g: G, x: number, top: number, bottom: number) {
  rect(g, DUSK.stoneD, x, top, 3, bottom - top)
  rect(g, DUSK.stone, x + 1, top, 1, bottom - top)
  for (let y = top + 5; y < bottom; y += 9) rect(g, DUSK.stoneTop, x, y, 3, 1)
}
