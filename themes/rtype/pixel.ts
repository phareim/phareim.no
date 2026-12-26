/**
 * G-Type in Neon Shrine's pixel look: 6 distinct handcrafted sectors
 * (Shrine Caverns, Iron Foundry, Spore Sanctum, Oblivion Core, Neon Reactor,
 * Void Citadel), Force Pod evolution (Lv 1–3 caliper claws + Orbital Bits),
 * POW carriers, wall turrets, shielded phalanxes, rear stalkers, spore mines,
 * biomechanical serpents, magnetic railguns, laser sweepers, void hunters,
 * and multi-part biomechanical boss sprites.
 */
import { makeCanvas } from '../base/pixel/stage'
import { bayer, pixelize, shade } from '../base/pixel/sprites'

type G = CanvasRenderingContext2D
type C = HTMLCanvasElement

export const ROCK = { rock: '#5b4b8e', rockL: '#7a68b0', rockD: '#3a2c66', rockDD: '#271c4a', rim: '#9690c4', moss: '#3fd8b0', mossD: '#1f7a6e', drip: '#1c1440' }

export type TerrainStyle = 'cavern' | 'foundry' | 'hive' | 'citadel' | 'reactor' | 'void'

export interface SectorVisual {
  style: TerrainStyle
  ambient: string
  ambientBoss: string
  rimFloor: string
  rimSub: string
  ceilDark: string
  accentA: string
  accentB: string
  ridgeFarBody: string
  ridgeFarRim: string
  ridgeMidBody: string
  ridgeMidRim: string
  backStops: readonly string[]
}

export const SECTOR_VISUALS: Record<TerrainStyle, SectorVisual> = {
  cavern: {
    style: 'cavern',
    ambient: '#8a7dbf',
    ambientBoss: '#a86488',
    rimFloor: '#9690c4',
    rimSub: '#7a68b0',
    ceilDark: '#271c4a',
    accentA: '#3fd8b0',
    accentB: '#1f7a6e',
    ridgeFarBody: '#1c1030',
    ridgeFarRim: '#2a1a4c',
    ridgeMidBody: '#140b26',
    ridgeMidRim: '#43246e',
    backStops: ['#0b0616', '#140b26', '#1c1030', '#2a1a4c', '#43246e', '#6a2a7c', '#43246e', '#2a1a4c', '#1c1030', '#140b26', '#0b0616'],
  },
  foundry: {
    style: 'foundry',
    ambient: '#9688a8',
    ambientBoss: '#b87066',
    rimFloor: '#c9a67a',
    rimSub: '#786894',
    ceilDark: '#1c1630',
    accentA: '#ff8a3d',
    accentB: '#ffd23f',
    ridgeFarBody: '#18132a',
    ridgeFarRim: '#3a2e52',
    ridgeMidBody: '#120d20',
    ridgeMidRim: '#5c3c48',
    backStops: ['#0b0616', '#151024', '#221733', '#36203a', '#572a36', '#7d3b2c', '#572a36', '#36203a', '#221733', '#151024', '#0b0616'],
  },
  hive: {
    style: 'hive',
    ambient: '#94709e',
    ambientBoss: '#bc5c7e',
    rimFloor: '#d46ea8',
    rimSub: '#843466',
    ceilDark: '#2a0d26',
    accentA: '#b6ff4a',
    accentB: '#3fd8b0',
    ridgeFarBody: '#200c24',
    ridgeFarRim: '#441a46',
    ridgeMidBody: '#16071c',
    ridgeMidRim: '#6e2258',
    backStops: ['#0b0616', '#190822', '#291032', '#3c1644', '#4d1a52', '#2a4648', '#4d1a52', '#3c1644', '#291032', '#190822', '#0b0616'],
  },
  citadel: {
    style: 'citadel',
    ambient: '#8488c4',
    ambientBoss: '#b462aa',
    rimFloor: '#2ff3ff',
    rimSub: '#54259e',
    ceilDark: '#120a26',
    accentA: '#ff2fa0',
    accentB: '#2ff3ff',
    ridgeFarBody: '#100a28',
    ridgeFarRim: '#261e64',
    ridgeMidBody: '#0b061e',
    ridgeMidRim: '#4c268e',
    backStops: ['#060310', '#0c0820', '#141038', '#1f1858', '#331d7a', '#561c88', '#331d7a', '#1f1858', '#141038', '#0c0820', '#060310'],
  },
  reactor: {
    style: 'reactor',
    ambient: '#7eb2b4',
    ambientBoss: '#c07a52',
    rimFloor: '#3fd8b0',
    rimSub: '#1f7a6e',
    ceilDark: '#0b1c26',
    accentA: '#b6ff4a',
    accentB: '#2ff3ff',
    ridgeFarBody: '#091822',
    ridgeFarRim: '#163c48',
    ridgeMidBody: '#06111a',
    ridgeMidRim: '#1f6468',
    backStops: ['#040a12', '#071420', '#0b2030', '#103242', '#164b56', '#1e6b64', '#164b56', '#103242', '#0b2030', '#071420', '#040a12'],
  },
  void: {
    style: 'void',
    ambient: '#9672a4',
    ambientBoss: '#cc5278',
    rimFloor: '#ff3b5c',
    rimSub: '#7a1642',
    ceilDark: '#120418',
    accentA: '#ffd23f',
    accentB: '#ff2fa0',
    ridgeFarBody: '#14061c',
    ridgeFarRim: '#3a0e3a',
    ridgeMidBody: '#0c0314',
    ridgeMidRim: '#681242',
    backStops: ['#05020c', '#0e0418', '#1c0728', '#2f0a36', '#4a0e40', '#6e1646', '#4a0e40', '#2f0a36', '#1c0728', '#0e0418', '#05020c'],
  },
}

export function hash1(n: number, salt = 0): number {
  let h = (n * 374761393 + salt * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Periodic smooth noise: repeats every `cells` cells of `cell` px. */
function pnoise(x: number, cell: number, cells: number, salt: number): number {
  const gx = Math.floor(x / cell)
  const f = x / cell - gx
  const s = f * f * (3 - 2 * f)
  const w = (n: number) => hash1(((n % cells) + cells) % cells, salt)
  const a = w(gx)
  return a + (w(gx + 1) - a) * s
}

function r(g: G, c: string, x: number, y: number, w = 1, h = 1) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}

function disc(g: G, c: string, cx: number, cy: number, rad: number) {
  g.fillStyle = c
  for (let y = -rad; y <= rad; y++) {
    const half = Math.floor(Math.sqrt(rad * rad - y * y + rad * 0.8))
    g.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1)
  }
}

// ---------------------------------------------------------------- sector rock / bulkhead textures

export const ROCK_TW = 64
export const ROCK_TH = 48

/** Tileable rock texture (Shrine Caverns): packed boulders, lit from the top left. */
export function rockTexture(): C {
  const c = makeCanvas(ROCK_TW, ROCK_TH)
  const g = c.getContext('2d')!
  r(g, ROCK.rockDD, 0, 0, ROCK_TW, ROCK_TH)
  const stones: { x: number; y: number; r: number }[] = []
  for (let i = 0; i < 22; i++) stones.push({ x: Math.floor(hash1(i, 3) * ROCK_TW), y: Math.floor(hash1(i, 4) * ROCK_TH), r: 4 + Math.floor(hash1(i, 5) * 6) })
  const each = (fn: (x: number, y: number, s: { r: number }) => void) => {
    for (const s of stones) for (const dx of [-ROCK_TW, 0, ROCK_TW]) for (const dy of [-ROCK_TH, 0, ROCK_TH]) fn(s.x + dx, s.y + dy, s)
  }
  each((x, y, s) => disc(g, ROCK.rockD, x, y, s.r))
  each((x, y, s) => disc(g, ROCK.rock, x - 1, y - 1, s.r - 2))
  each((x, y, s) => { r(g, ROCK.rockL, x - s.r + 2, y - s.r + 1, Math.max(1, s.r - 1), 1); r(g, ROCK.rockL, x - s.r + 1, y - s.r + 2, 1, Math.max(1, s.r - 2)) })
  for (let i = 0; i < 9; i++) {
    let x = Math.floor(hash1(i, 8) * ROCK_TW)
    let y = Math.floor(hash1(i, 9) * ROCK_TH)
    for (let j = 0; j < 5; j++) {
      r(g, ROCK.rockDD, ((x % ROCK_TW) + ROCK_TW) % ROCK_TW, ((y % ROCK_TH) + ROCK_TH) % ROCK_TH)
      x += hash1(i * 7 + j, 10) > 0.5 ? 1 : 0
      y += 1
    }
  }
  return c
}

/** Tileable riveted iron bulkhead texture (Sector 2: Iron Foundry). */
function foundryTexture(): C {
  const c = makeCanvas(ROCK_TW, ROCK_TH)
  const g = c.getContext('2d')!
  r(g, '#231c38', 0, 0, ROCK_TW, ROCK_TH)
  const plates = [
    [0, 0, 32, 24], [32, 0, 32, 24],
    [16, 24, 32, 24], [-16, 24, 32, 24], [48, 24, 32, 24],
  ] as const
  for (const [px, py, pw, ph] of plates) {
    r(g, '#3d345c', px + 1, py + 1, pw - 2, ph - 2)
    r(g, '#5a4e82', px + 1, py + 1, pw - 2, 1)
    r(g, '#5a4e82', px + 1, py + 1, 1, ph - 2)
    r(g, '#1a132c', px + pw - 1, py, 1, ph)
    r(g, '#1a132c', px, py + ph - 1, pw, 1)
    // Corner rivets
    for (const [rx, ry] of [[3, 3], [pw - 4, 3], [3, ph - 4], [pw - 4, ph - 4]] as const) {
      r(g, '#8c80b4', px + rx, py + ry, 1, 1)
      r(g, '#1a132c', px + rx + 1, py + ry + 1, 1, 1)
    }
  }
  // Subtle girder cross-stripe
  for (let x = 0; x < ROCK_TW; x += 8) r(g, '#5b2a1c', x, 11, 4, 2)
  return c
}

/** Tileable organic biomechanical hive wall texture (Sector 3: Spore Sanctum). */
function hiveTexture(): C {
  const c = makeCanvas(ROCK_TW, ROCK_TH)
  const g = c.getContext('2d')!
  r(g, '#280e28', 0, 0, ROCK_TW, ROCK_TH)
  const pods: { x: number; y: number; r: number }[] = []
  for (let i = 0; i < 18; i++) pods.push({ x: Math.floor(hash1(i, 41) * ROCK_TW), y: Math.floor(hash1(i, 42) * ROCK_TH), r: 5 + Math.floor(hash1(i, 43) * 5) })
  const each = (fn: (x: number, y: number, s: { r: number }) => void) => {
    for (const s of pods) for (const dx of [-ROCK_TW, 0, ROCK_TW]) for (const dy of [-ROCK_TH, 0, ROCK_TH]) fn(s.x + dx, s.y + dy, s)
  }
  each((x, y, s) => disc(g, '#4a1842', x, y, s.r))
  each((x, y, s) => disc(g, '#6d2658', x - 1, y - 1, s.r - 2))
  each((x, y, s) => disc(g, '#9a366e', x - 2, y - 2, Math.max(1, s.r - 4)))
  // Bioluminescent vein speckles
  for (let i = 0; i < 12; i++) {
    const x = Math.floor(hash1(i, 44) * ROCK_TW)
    const y = Math.floor(hash1(i, 45) * ROCK_TH)
    r(g, i % 2 === 0 ? '#ff2fa0' : '#3fd8b0', x, y, 2, 1)
  }
  return c
}

/** Tileable obsidian monolith texture with neon circuit traces (Sector 4: Oblivion Core). */
function citadelTexture(): C {
  const c = makeCanvas(ROCK_TW, ROCK_TH)
  const g = c.getContext('2d')!
  r(g, '#120a28', 0, 0, ROCK_TW, ROCK_TH)
  for (let y = 0; y < ROCK_TH; y += 16) {
    for (let x = 0; x < ROCK_TW; x += 16) {
      r(g, '#22164c', x + 1, y + 1, 14, 14)
      r(g, '#39267a', x + 1, y + 1, 14, 1)
      r(g, '#39267a', x + 1, y + 1, 1, 14)
    }
  }
  // Glowing neon circuit lines
  r(g, '#1a9fc4', 0, 8, ROCK_TW, 1)
  r(g, '#b01874', 24, 0, 1, ROCK_TH)
  r(g, '#2ff3ff', 24, 8, 2, 2)
  r(g, '#ff2fa0', 56, 24, 2, 2)
  return c
}

/** Tileable reactor manifold texture with coolant conduits (Sector 5: Neon Reactor). */
function reactorTexture(): C {
  const c = makeCanvas(ROCK_TW, ROCK_TH)
  const g = c.getContext('2d')!
  r(g, '#0b1a26', 0, 0, ROCK_TW, ROCK_TH)
  for (let y = 0; y < ROCK_TH; y += 16) {
    for (let x = 0; x < ROCK_TW; x += 32) {
      r(g, '#163042', x + 1, y + 1, 30, 14)
      r(g, '#285468', x + 1, y + 1, 30, 1)
      r(g, '#08121c', x + 1, y + 14, 30, 1)
    }
  }
  // Glowing cyan/emerald coolant pipes running vertically & horizontally
  r(g, '#1f7a6e', 12, 0, 4, ROCK_TH)
  r(g, '#3fd8b0', 13, 0, 2, ROCK_TH)
  r(g, '#1f7a6e', 44, 0, 4, ROCK_TH)
  r(g, '#2ff3ff', 45, 0, 2, ROCK_TH)
  r(g, '#1a9fc4', 0, 22, ROCK_TW, 2)
  r(g, '#b6ff4a', 13, 22, 2, 2)
  r(g, '#ffd23f', 45, 22, 2, 2)
  return c
}

/** Tileable fractured monolithic slab texture with void runes (Sector 6: Void Citadel). */
function voidTexture(): C {
  const c = makeCanvas(ROCK_TW, ROCK_TH)
  const g = c.getContext('2d')!
  r(g, '#100418', 0, 0, ROCK_TW, ROCK_TH)
  const blocks = [
    [0, 0, 22, 24], [22, 0, 20, 24], [42, 0, 22, 24],
    [10, 24, 24, 24], [34, 24, 20, 24], [54, 24, 10, 24], [0, 24, 10, 24],
  ] as const
  for (const [bx, by, bw, bh] of blocks) {
    r(g, '#240c30', bx + 1, by + 1, bw - 2, bh - 2)
    r(g, '#4a1848', bx + 1, by + 1, bw - 2, 1)
    r(g, '#4a1848', bx + 1, by + 1, 1, bh - 2)
  }
  // Crimson fissures & ancient gold glyphs
  r(g, '#9e1638', 0, 12, ROCK_TW, 1)
  r(g, '#ff3b5c', 18, 12, 6, 1)
  r(g, '#ff2fa0', 46, 36, 5, 1)
  r(g, '#ffd23f', 28, 6, 2, 4)
  r(g, '#ffd23f', 50, 30, 2, 4)
  return c
}

const textureCache: Partial<Record<TerrainStyle, C>> = {}
export function sectorTexture(style: TerrainStyle): C {
  if (!textureCache[style]) {
    if (style === 'foundry') textureCache[style] = foundryTexture()
    else if (style === 'hive') textureCache[style] = hiveTexture()
    else if (style === 'citadel') textureCache[style] = citadelTexture()
    else if (style === 'reactor') textureCache[style] = reactorTexture()
    else if (style === 'void') textureCache[style] = voidTexture()
    else textureCache[style] = rockTexture()
  }
  return textureCache[style]!
}

// ---------------------------------------------------------------- backdrop

export const RIDGE_CELLS = 16
export function ridgeStrip(w: number, h: number, body: string, rim: string, salt: number, fromTop: boolean): C {
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  const cell = w / RIDGE_CELLS
  let prev = -1
  for (let x = 0; x < w; x++) {
    const n = pnoise(x, cell, RIDGE_CELLS, salt) * 0.7 + pnoise(x, cell / 4, RIDGE_CELLS * 4, salt + 5) * 0.3
    const d = Math.round(h * (0.25 + n * 0.75))
    if (fromTop) {
      r(g, body, x, 0, 1, d)
      r(g, rim, x, d - 1)
      if (prev >= 0 && Math.abs(d - prev) > 1) r(g, rim, x, Math.min(d, prev) - 1, 1, Math.abs(d - prev))
    } else {
      r(g, body, x, h - d, 1, d)
      r(g, rim, x, h - d)
      if (prev >= 0 && Math.abs(d - prev) > 1) r(g, rim, x, h - Math.max(d, prev), 1, Math.abs(d - prev))
    }
    prev = d
  }
  return c
}

export function sectorBack(w: number, h: number, style: TerrainStyle): C {
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  const stops = SECTOR_VISUALS[style].backStops
  const n = stops.length - 1
  for (let y = 0; y < h; y++) {
    const t = (y / Math.max(1, h - 1)) * n
    const i = Math.min(n - 1, Math.floor(t))
    const f = t - i
    const d = (f - 0.5) * 3 + 0.5
    r(g, stops[i]!, 0, y, w, 1)
    if (d > 1 / 17) {
      g.fillStyle = stops[i + 1]!
      if (d >= 16 / 17) g.fillRect(0, y, w, 1)
      else for (let x = 0; x < w; x++) if (bayer(x, y) < d) g.fillRect(x, y, 1, 1)
    }
  }
  return c
}

export function caveBack(w: number, h: number): C {
  return sectorBack(w, h, 'cavern')
}

// ---------------------------------------------------------------- player & Force Pod sprites

const DART = [
  '.......XX.......',
  '......XXXX......',
  '..TTTTXXXXXX....',
  '.XXXXXXXXXXXX...',
  'XXXXXXXwwwwXXXXX',
  'XXXXXXXXXeeeeXXX',
  '.XXXXXXXXXXXXX..',
  '..TTTTXXXXXX....',
  '......XXXX......',
  '.......XX.......',
]
const VANDAL = [
  '..XXX...........',
  '..XXXXX.........',
  '.TTXXXXXX.......',
  '.TXXXXXXXXwwe...',
  'XXXXXXXXXXwwwee.',
  'XXXXXXXXXXXXXXXX',
  '.TTXXXXXXXXXX...',
  '..XXXXXXXXXXX...',
  '..TTXXXXXX......',
  '..XXXKKX........',
]
export const SHIP_ROWS = { dart: shade(DART, 'c', 'w', 'C'), vandal: shade(VANDAL, 'c', 'w', 'C') }

/** Force Pod Lv 1: compact glowing orb. */
export const POD = shade([
  '..XXX..',
  '.XXwXX.',
  'XXwwwXX',
  'XwwewwX',
  'XXwwwXX',
  '.XXXXX.',
  '..XXX..',
], 'T', 'w', 'U')

/** Force Pod Lv 2: armored caliper prongs + blazing core. */
export const POD_LV2 = shade([
  '...XXXX..',
  '..XXXXwX.',
  '.XXX..wwX',
  'XXwwwweXX',
  'XXwwwweXX',
  '.XXX..wwX',
  '..XXXXwX.',
  '...XXXX..',
], 'T', 'w', 'U')

/** Force Pod Lv 3 (MAX): iconic R-Type winged halo caliper claw! */
export const POD_LV3 = shade([
  '....XXXXX..',
  '..XXXXwwwX.',
  '.XXX...wwwX',
  'XXwwXX..wwX',
  'XXwwweewXX.',
  'XXwwweewXX.',
  'XXwwXX..wwX',
  '.XXX...wwwX',
  '..XXXXwwwX.',
  '....XXXXX..',
], 'T', 'w', 'U')

/** Orbital Bit (unlocked at Force Lv 3). */
export const BIT_SPRITE = [
  '.kkk.',
  'kTwwk',
  'kwewk',
  'kTTUk',
  '.kkk.',
]

/** Micro homing missile. */
export const MISSILE_SPRITE = [
  '.kkkkk.',
  'koyywwk',
  'kRooooK',
  '.kkkkk.',
]

// ---------------------------------------------------------------- enemy sprites

export const ENEMY_SHOT = [
  '.kkk.',
  'koooK',
  'kywyK',
  'kyyYk',
  '.kkk.',
]

export const DRONE = [
  [
    '..pppppp..',
    '.pkkkkkkp.',
    'pkoooooook',
    'kyoowwoyok',
    'kyoowwoyok',
    'kroooooork',
    'kRRrrrrRRk',
    '.kRRRRRRk.',
    '..kkkkkk..',
  ],
  [
    '..pppppp..',
    '.pkkkkkkp.',
    'pkoooooook',
    'kyoweewoyk',
    'kyoweewoyk',
    'kroooooork',
    'kRRrrrrRRk',
    '.kRRRRRRk.',
    '..kkkkkk..',
  ],
]

export const GUNSHIP = shade([
  '..XXXXXXXXXXXXXX..',
  '.XXXXXXXXXXXXXXXXX',
  'XXXeeeXXXXXXXXXXXX',
  'XXXeeeXXXXXXXXXXXX',
  'XXXXXXXXXXXXXXXXXX',
  'XPPPPPPPPPPPPPPPPX',
  'XXXXXXXXXXXXXXXXXX',
  '.XXXXXXXXXXXXXXXX.',
  '..XXXXXXXXXXXXXX..',
], 'o', 'y', 'R')

/** POW Armor Carrier: gold-rimmed glowing transport that drops crystals! */
export const POW_CARRIER = [
  [
    '...kkkkkkkk...',
    '..kyyyyyyyyk..',
    '.kyooowwooyyk.',
    'kyoooweewooyyk',
    'kyyPPweePPyyyk',
    'kyoooweewooyyk',
    '.kYYooooooYYk.',
    '..kYYYYYYYk...',
    '...kkkkkkkk...',
  ],
  [
    '...kkkkkkkk...',
    '..keeeeeeeeK..',
    '.kyooowwooyyk.',
    'kyooowccwooyyk',
    'kyyppwccppyyyk',
    'kyooowccwooyyk',
    '.kYYooooooYYk.',
    '..kYYYYYYYk...',
    '...kkkkkkkk...',
  ],
]

/** Wall-mounted ceiling & floor plasma turrets. */
const TURRET_BASE = [
  'kkkkkkkkkk',
  'kGggggggGk',
  'kGkoooookG',
  'kGkoyyyokG',
  '.kkoeeokk.',
  '..kRRRRk..',
  '...kkkk...',
]
export const TURRET_CEIL = TURRET_BASE
export const TURRET_FLOOR = [...TURRET_BASE].reverse()

/** Shielded Phalanx interceptor (front energy shield on the left!). */
export const SHIELDER = [
  '..cc..kkkkkkkk..',
  '.cwc.kyyyyyyyyk.',
  'cwwckyooorrooyyk',
  'cwwckyooweewoyyk',
  'cwwckyooweewoyyk',
  'cwwckyooorrooyyk',
  '.cwckRRRRRRRRRk.',
  '..cc..kkkkkkkk..',
]

/** Rear-Ambush Stalker (sleek crimson-orange arrow flying RIGHT!). */
export const STALKER = [
  'kk........',
  'krrkk.....',
  'krooykk...',
  'kkooywwkk.',
  'kkooyeewwk',
  'kkooywwkk.',
  'krooykk...',
  'krrkk.....',
  'kk........',
]

/** Spore Mine (2-frame pulsing organic hazard). */
export const SPORE_MINE = [
  [
    '....kk....',
    '..kkoook..',
    '.koorrrok.',
    'koorwwrook',
    'koorwwrook',
    '.koorrrok.',
    '..kkoook..',
    '....kk....',
  ],
  [
    '...kppk...',
    '.kppooopk.',
    'kpooyyyopk',
    'kooywwyook',
    'kooywwyook',
    'kpooyyyopk',
    '.kppooopk.',
    '...kppk...',
  ],
]

/** Biomechanical Serpent Head & Body segment. */
export const SERPENT_HEAD = [
  '...kkkkkkk..',
  '.kkppooookk.',
  'kpoyywwyook.',
  'kooweeeeook.',
  'kooweeeeook.',
  'kpoyywwyook.',
  '.kkRRrrrRkk.',
  '...kkkkkkk..',
]
export const SERPENT_BODY = [
  '..kkkkkk..',
  '.kppooopk.',
  'kpooyyyopk',
  'koorrrrook',
  'kRRrrrrRRk',
  '.kRRRRRRk.',
  '..kkkkkk..',
]

/** Magnetic Rail Cannon (Sector 5/6 heavy lane-locking sniper). */
export const RAILGUN = [
  '....kkkkkkkk..',
  '..kkccGGGGGGk.',
  'kkcwccGGGGggGk',
  'kwwcKKyyyyggGk',
  'kwwcKKeeeeGGgk',
  'kwwcKKyyyyggGk',
  'kkcwccGGGGggGk',
  '..kkccGGGGGGk.',
  '....kkkkkkkk..',
]

/** Sweeping Laser Sweeper drone (Sector 5 reactor sentinel). */
export const SWEEPER = [
  '...kkkkkk...',
  '.kkGggggGkk.',
  'kGggllttggGk',
  'kgltwwccggGk',
  'kltweewcGGgk',
  'kltweewcGGgk',
  'kgltwwccggGk',
  'kGggllttggGk',
  '.kkGTTTTGkk.',
  '...kkkkkk...',
]

/** Void Hunter interceptor (Sector 6 elite chevron squadron). */
export const HUNTER = [
  '.......kkkk.',
  '.....kkyyrrk',
  '...kkyyrrrRk',
  '.kkrrwweerrk',
  'krrwweeeerrk',
  '.kkrrwweerrk',
  '...kkyyrrrRk',
  '.....kkyyrrk',
  '.......kkkk.',
]

// ---------------------------------------------------------------- Boss Part Sprites

export const BOSS_CLAW_TOP = [
  '....kkkkkkkkk.',
  '..kkppooooooKk',
  '.kpooyyyyyook.',
  'kpoowweeeook..',
  'kppooRRRkk....',
  '.kkkRRkk......',
  '....kk........',
]
export const BOSS_CLAW_BOT = [...BOSS_CLAW_TOP].reverse()

export const BOSS_TURRET = [
  '..kkkkkkkkkk..',
  '.kGggggggggGk.',
  'kkooooooooogGk',
  'kkeeeyyyooogGk',
  'kkooooooooogGk',
  '.kRRRRRRRRGGk.',
  '..kkkkkkkkkk..',
]

export const BOSS_SHIELD_PLATE = [
  '..kkkk..',
  '.kcyyck.',
  'kcwyywck',
  'kcweewck',
  'kcweewck',
  'kcwyywck',
  '.kcyyck.',
  '..kkkk..',
]

export const BOSS_NODE = [
  '..kkkkkk..',
  '.kppooopk.',
  'kpoowwoopk',
  'kpoweeowpk',
  'kpoowwoopk',
  '.kRRRRRRk.',
  '..kkkkkk..',
]

export const BOSS_PYLON_TOP = [
  '.....kkkkkk...',
  '...kkppccppkk.',
  '..kpcwwccwwcpk',
  '.kppooowwooopk',
  'kpooooweewoopk',
  '.kkRRRRRRRRkk.',
  '...kkkkkkkk...',
]
export const BOSS_PYLON_BOT = [...BOSS_PYLON_TOP].reverse()

/** Hyperion Core destructible Cooling Rod cylinder (Sector 5). */
export const BOSS_COOL_ROD = [
  '..kkkkkk..',
  '.kGggggGk.',
  '.kGccccGk.',
  'kkclwwlckk',
  'kclweewlck',
  'kclweewlck',
  'kcllwwllck',
  'kclweewlck',
  'kkclwwlckk',
  '.kGccccGk.',
  '.kGTTTTGk.',
  '..kkkkkk..',
]

/** Archon Leviathan detachable Force-Jousting Pincers (Sector 6). */
export const BOSS_PINCER_TOP = [
  '......kkkkkkkkkk',
  '...kkkppprrrrRRk',
  '.kkpprryywwrrRRk',
  'kppyywweeeerrRRk',
  'kpywwrkkppprrRRk',
  'kpyrk...kkppRRkk',
  '.kkk......kkkkk.',
]
export const BOSS_PINCER_BOT = [...BOSS_PINCER_TOP].reverse()

const FRAMES = 12
function frameSet(n: number, size: number, paint: (g: G, a: number) => void): string[][] {
  const out: string[][] = []
  for (let i = 0; i < n; i++) out.push(pixelize(g => paint(g, i / n), size, size, ['k', 'o', 'y', 'r', 'R', 'e', 'w', 'Y', 'P', 'p']))
  return out
}

function tri(g: G, s: number, a: number) {
  g.beginPath()
  for (let i = 0; i < 3; i++) {
    const t = a + (Math.PI * 2 / 3) * i
    if (i === 0) g.moveTo(Math.cos(t) * s, Math.sin(t) * s)
    else g.lineTo(Math.cos(t) * s, Math.sin(t) * s)
  }
  g.closePath()
}

let weaverFrames: string[][] | null = null
export function weaverFrame(t: number): string[] {
  if (!weaverFrames) weaverFrames = frameSet(FRAMES, 11, (g, f) => {
    const a = f * (Math.PI * 2 / 3)
    g.lineWidth = 3
    g.strokeStyle = '#0b0616'
    tri(g, 4.8, a); g.stroke()
    tri(g, 4.8, -a); g.stroke()
    g.lineWidth = 1.6
    g.strokeStyle = '#ff2fa0'
    tri(g, 4.8, a); g.stroke()
    g.strokeStyle = '#ffd23f'
    tri(g, 4.8, -a); g.stroke()
    g.fillStyle = '#0b0616'
    g.fillRect(-1.5, -1.5, 3, 3)
    g.fillStyle = '#fff4ff'
    g.fillRect(-0.5, -0.5, 1.5, 1.5)
  })
  return weaverFrames[((Math.floor(t * FRAMES) % FRAMES) + FRAMES) % FRAMES]!
}

let hexFrames: string[][] | null = null
export function hexFrame(t: number): string[] {
  if (!hexFrames) hexFrames = frameSet(6, 15, (g, f) => {
    const a = Math.PI / 6 + f * (Math.PI / 3)
    const hexPath = (rad: number) => {
      g.beginPath()
      for (let i = 0; i < 6; i++) {
        const t2 = a + (Math.PI / 3) * i
        if (i === 0) g.moveTo(Math.cos(t2) * rad, Math.sin(t2) * rad)
        else g.lineTo(Math.cos(t2) * rad, Math.sin(t2) * rad)
      }
      g.closePath()
    }
    hexPath(6.8); g.fillStyle = '#ff2fa0'; g.fill()
    hexPath(5.6); g.fillStyle = '#ff8a3d'; g.fill()
    hexPath(4); g.fillStyle = '#9e1638'; g.fill()
    hexPath(2.2); g.fillStyle = '#ffd23f'; g.fill()
    g.fillStyle = '#fff4ff'
    g.beginPath(); g.arc(0, 0, 1.1, 0, Math.PI * 2); g.fill()
  })
  return hexFrames[((Math.floor(t * 6) % 6) + 6) % 6]!
}

/** The utility pickup crate. */
export const CRATE = [
  'kkkkkkkkkkk',
  'kyyyyyyyyyk',
  'kyKKKKKKKYk',
  'kyKKKKKKKYk',
  'kyKKKKKKKYk',
  'kyKKKKKKKYk',
  'kyKKKKKKKYk',
  'kyKKKKKKKYk',
  'kyKKKKKKKYk',
  'kyYYYYYYYYk',
  'kkkkkkkkkkk',
]

/** Glowing diamond Crystal Capsule ('x' crystal body, 'X' crystal light). */
export const CRYSTAL_CAPSULE = [
  '....kkk....',
  '...kXwXk...',
  '..kXXwXXk..',
  '.kXXKKKXXk.',
  'kXKKKKKKKXk',
  'kXKKKKKKKXk',
  'kXKKKKKKKXk',
  '.kxxKKKxxk.',
  '..kxxxxxK..',
  '...kxxxk...',
  '....kkk....',
]

/** A crystal growing from the rock, pointing `up` (floor) or down (ceiling). */
const CRYSTAL = [
  '..w..',
  '.wX..',
  '.XXx.',
  'XXXxx',
  'XXxxx',
  '.Xxx.',
]
export const CRYSTAL_UP = CRYSTAL
export const CRYSTAL_DOWN = [...CRYSTAL].reverse()

// ---------------------------------------------------------------- drawing helpers

export function ring(g: G, cx: number, cy: number, rad: number, color: string) {
  cx = Math.round(cx); cy = Math.round(cy); rad = Math.round(rad)
  if (rad <= 0) return
  g.fillStyle = color
  let x = rad
  let y = 0
  let err = 1 - rad
  while (x >= y) {
    g.fillRect(cx + x, cy + y, 1, 1); g.fillRect(cx - x, cy + y, 1, 1)
    g.fillRect(cx + x, cy - y, 1, 1); g.fillRect(cx - x, cy - y, 1, 1)
    g.fillRect(cx + y, cy + x, 1, 1); g.fillRect(cx - y, cy + x, 1, 1)
    g.fillRect(cx + y, cy - x, 1, 1); g.fillRect(cx - y, cy - x, 1, 1)
    y++
    if (err < 0) err += 2 * y + 1
    else { x--; err += 2 * (y - x) + 1 }
  }
}

export function line(g: G, x0: number, y0: number, x1: number, y1: number, color: string, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1)
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  const o = Math.floor(w / 2)
  g.fillStyle = color
  for (let n = 0; n < 1200; n++) {
    g.fillRect(x0 - o, y0 - o, w, w)
    if (x0 === x1 && y0 === y1) break
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
}
