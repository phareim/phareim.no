/**
 * The terrain painter. Each map is painted once into a canvas at TILE px per
 * tile (two passes: ground, then objects that may overhang their tile), and
 * repainted locally when tiles change. Things that animate or depend on
 * room state (water shimmer, lamp heads, crystals, chests, gates) are drawn
 * per frame by `drawLiveTiles`. Look: an 80s neon night — teal-indigo
 * grass, rose paths, teal canopies with magenta rim light, violet stone.
 */
import type { IsoLandmark, MapDef, MapKind, MapState, TileChar, ViewSide, World } from '../types'
import { TILE } from '../types'
import { cellIndex, crystalAt, has, mapInfo, raised } from '../engine/index'
import type { GameState } from '../types'
import type { Item } from './wild'
import { makeCanvas, sprite } from './sheet'
import { drawMetalGlint } from './heapMarks'
import { exitTiles } from './exits'
import { decalCover } from './decals'
import { bookshelf, desk, drawFurnitureLive, picture, plant, rug, sofa, stool } from './furniture'
import { drawLabLive, paintLabBase, paintLabObject, paintNewObject } from './labTiles'
import { isTerrainChar, paintTerrainTile, setTerrainPaint, terrainRaised } from './terrain'
import { atlasBeyond, beyondTile, type Beyond } from './beyond'
import { drawPuzzleLive, drawTube, paintPuzzleBase, paintPuzzleObject } from './puzzleTiles'
import { isTube, TUBE_TILES } from '../world/tubes'
import { TILE_INFO, blockUp } from '../world/tiles'
import { BLOCK_INK, viewBlockPixels, type BlockShape } from './viewBlocks'
import { CLASSIC, MOOD, realmLook } from './looks'
import { standIns, standsIn, type StandIn } from './standIns'
import { drawText } from '../../base/pixel/font'

/** The Wildwood's deeper night: darker grass, more moonlit violet crowns. Set per paint. */
let wild = false

type G = CanvasRenderingContext2D
const T = TILE

export function hash2(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Smooth value noise (world px coordinates, cell size `c`). */
export function noise(x: number, y: number, c: number, salt = 0): number {
  const gx = Math.floor(x / c)
  const gy = Math.floor(y / c)
  const fx = x / c - gx
  const fy = y / c - gy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash2(gx, gy, salt)
  const b = hash2(gx + 1, gy, salt)
  const d = hash2(gx, gy + 1, salt)
  const e = hash2(gx + 1, gy + 1, salt)
  return a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy
}

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------

const OW_BASE = {
  g0: '#245573', g1: '#2d6682', g2: '#1b4560', g3: '#163a52', blade: '#3f8fa8', tip: '#6fd2d6',
  path: '#7d4d7c', pathL: '#9b6593', pathD: '#5e3862', pebble: '#b784ad',
  canopyD: '#0f3445', canopyM: '#1b5763', canopyL: '#2a8579', canopyH: '#5fd6b8', rim: '#d0509e', trunk: '#3a2240', trunkD: '#24142c',
  rock: '#5b4b8e', rockL: '#7a68b0', rockD: '#3a2c66', rockDD: '#271c4a', plateau: '#1d4560', plateauL: '#2a5a76',
  water: '#123372', waterD: '#0b2358', bank: '#2b55a4', foam: '#7ce4ff',
  wood: '#6e3d4e', woodL: '#8e5566', woodD: '#472536',
  roof: '#8c2e72', roofL: '#b8468f', roofD: '#5a1c4c', wall: '#3b2b62', wallL: '#4f3c7e', wallD: '#271c46', window: '#ffd23f',
  stone: '#6f6aa0', stoneL: '#9690c4', stoneD: '#443f72',
  bush: '#237a6c', bushL: '#46b595', bushD: '#12483f',
  sand: '#a8846a', sandL: '#c29c7c', sandD: '#866651', sandW: '#5e4a56',
  moonD: '#1a1f4c', moonM: '#27366e', moonL: '#3f58a4', moonH: '#86a2ff',
  bushO: '#0b2c2a', berry: '#ff5fd0', bloom: '#ff8ae0', tallD: '#15505a', tallM: '#23828a', tallL: '#56c9b8',
}
type Palette = typeof OW_BASE
/** The overworld palette being painted with: the coast's, or a realm's over it (`looks.ts`). Set per paint, as `wild`. */
let OW: Palette = OW_BASE
const palettes = new Map<string, Palette>()
function setLook(look: string | undefined) {
  DG = look === 'dune' ? DG_SAND : DG_SHRINE
  wild = look === 'wild'
  const realm = realmLook(look)
  if (!realm) { OW = OW_BASE; return }
  let p = palettes.get(realm)
  if (!p) palettes.set(realm, p = { ...OW_BASE, ...CLASSIC[realm] })
  OW = p
}

const DG_SHRINE = {
  floor: '#2b2553', floorL: '#332c61', grout: '#201a40', crack: '#1a1535',
  top: '#1f1a3c', topL: '#2c2552', topD: '#171230', face: '#3a2f70', faceL: '#4a3d88', faceD: '#271f50', neon: '#ff3fae', neonD: '#7a1a58', neonC: '#3ff0ff',
  moss: '#3fd8b0',
}
type DungeonPalette = typeof DG_SHRINE
/**
 * A dungeon of warm sandstone (`look: 'dune'`: the Examination): the Shrine's painting in browns, gold strips where
 * it has neon. The isometric view tells its materials by these colours (`iso/shaders.ts` `fits`, `uSand`) and has
 * them in sandstone for this look (`iso/materials.ts`).
 */
const DG_SAND: DungeonPalette = {
  floor: '#8c6440', floorL: '#9c7248', grout: '#684628', crack: '#523520',
  top: '#4c3222', topL: '#6a4830', topD: '#38241a', face: '#a87646', faceL: '#cc9a5c', faceD: '#6c4628', neon: '#ffd23f', neonD: '#9a5c14', neonC: '#ffe9a8',
  moss: '#3fd8b0',
}
/** The dungeon palette being painted with. Set per paint, as `OW`. */
let DG: DungeonPalette = DG_SHRINE

const IN = {
  floor: '#4b2c44', floorL: '#5a3752', floorD: '#3a2034', wall: '#2b1c40', wallL: '#3d2a58', trim: '#ff5fb8', rug: '#8a2a6a', rugL: '#b03a88',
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

// ---------------------------------------------------------------------------
// Neighbour helpers
// ---------------------------------------------------------------------------

type At = (dx: number, dy: number) => TileChar

const isWall = (t: TileChar) => t === '#' || t === '%' || t === '^'
const isWater = (t: TileChar) => t === '~'
const isTree = (t: TileChar) => t === 'T'
const isBuilding = (t: TileChar) => t === 'H' || t === 'M'
const isPath = (t: TileChar) => t === ',' || t === '=' || t === 'D' || t === '>'
const isSand = (t: TileChar) => t === '-'
/** An object tile standing on the beach: two or more sand neighbours (the DJ booths' blocked tiles count as sand). */
const onSand = (at: At) => {
  const near = [at(1, 0), at(-1, 0), at(0, 1), at(0, -1)]
  // Blocked tiles only count beside real sand: the NEW LOOK stall's stand on the square's grass.
  return near.some(isSand) && near.filter(t => isSand(t) || t === 'Z').length >= 2
}

// ---------------------------------------------------------------------------
// Ground pass
// ---------------------------------------------------------------------------

function grass(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  r(g, wild ? '#1b4260' : OW.g0, px, py, T, T)
  // Large soft patches from value noise, in 4-px blocks.
  for (let by = 0; by < T; by += 4) {
    for (let bx = 0; bx < T; bx += 4) {
      const n = noise(tx * T + bx, ty * T + by, 56) * 0.7 + noise(tx * T + bx, ty * T + by, 14, 3) * 0.3
      if (n > 0.64) r(g, wild ? '#234f6c' : OW.g1, px + bx, py + by, 4, 4)
      else if (n < 0.3) r(g, wild ? '#132f48' : OW.g2, px + bx, py + by, 4, 4)
    }
  }
  // A few blades, fewer on dark patches.
  const n = Math.floor(hash2(tx, ty, 3) * 3)
  for (let i = 0; i < n; i++) {
    const bx = px + 1 + Math.floor(hash2(tx, ty, 30 + i) * 12)
    const by = py + 3 + Math.floor(hash2(tx, ty, 40 + i) * 10)
    r(g, OW.blade, bx, by + 1, 1, 2)
    r(g, OW.blade, bx + 2, by + 1, 1, 2)
    r(g, OW.tip, bx + 1, by, 1, 2)
  }
  if (hash2(tx, ty, 77) > 0.93) { r(g, OW.bloom, px + 7, py + 7, 1, 1); r(g, OW.g3, px + 7, py + 8, 1, 1) }
  // Shadows cast by tall things above.
  const up = at(0, -1)
  if (isTree(up) || isWall(up) || isBuilding(up) || up === 'G' || up === 'I') { r(g, OW.g3, px, py, T, 3); r(g, OW.g2, px, py + 3, T, 1) }
}

function pathTile(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  r(g, OW.path, px, py, T, T)
  for (let i = 0; i < 4; i++) {
    const hx = Math.floor(hash2(tx, ty, 50 + i) * 14)
    const hy = Math.floor(hash2(tx, ty, 60 + i) * 14)
    r(g, i % 2 ? OW.pathL : OW.pathD, px + hx, py + hy, 2, 1)
  }
  r(g, OW.pebble, px + Math.floor(hash2(tx, ty, 7) * 14), py + Math.floor(hash2(tx, ty, 8) * 14), 1, 1)
  // Grass overhang where the path meets grass.
  const grassy = (t: TileChar) => !isPath(t) && !isWater(t) && !isWall(t) && !isSand(t)
  const edge = (horiz: boolean, ox: number, oy: number, inward: number) => {
    for (let i = 0; i < T; i++) {
      const d = 1 + Math.floor(hash2(tx * 3 + i, ty * 5 + (horiz ? 1 : 2), ox + oy) * 2.2)
      if (horiz) r(g, OW.g0, px + i, oy === 0 ? py : py + T - d, 1, d)
      else r(g, OW.g0, ox === 0 ? px : px + T - d, py + i, d, 1)
    }
    void inward
  }
  if (grassy(at(0, -1))) edge(true, 0, 0, 1)
  if (grassy(at(0, 1))) edge(true, 0, 1, -1)
  if (grassy(at(-1, 0))) edge(false, 0, 0, 1)
  if (grassy(at(1, 0))) edge(false, 1, 0, -1)
  const up = at(0, -1)
  if (isTree(up) || isWall(up) || isBuilding(up)) r(g, OW.pathD, px, py, T, 2)
}

/** The beach: warm sand in soft drifts, a few shells, darker and wet along the water. */
function sandTile(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  r(g, OW.sand, px, py, T, T)
  for (let by = 0; by < T; by += 4) {
    for (let bx = 0; bx < T; bx += 4) {
      const n = noise(tx * T + bx, ty * T + by, 40, 5)
      if (n > 0.66) r(g, OW.sandL, px + bx, py + by, 4, 4)
      else if (n < 0.28) r(g, OW.sandD, px + bx, py + by, 4, 4)
    }
  }
  // Ripples the wind left, and now and then a shell.
  for (let i = 0; i < 2; i++) {
    const hx = Math.floor(hash2(tx, ty, 70 + i) * 11)
    const hy = Math.floor(hash2(tx, ty, 80 + i) * 14)
    r(g, OW.sandD, px + hx, py + hy, 4, 1)
    r(g, OW.sandL, px + hx + 1, py + hy - 1, 2, 1)
  }
  if (hash2(tx, ty, 91) > 0.9) { r(g, '#ffd0e8', px + 6, py + 9, 2, 1); r(g, '#ff8ae0', px + 6, py + 10, 3, 1) }
  else if (hash2(tx, ty, 92) > 0.92) { r(g, '#c4fbff', px + 9, py + 5, 1, 1); r(g, '#6fd2d6', px + 9, py + 6, 2, 1) }
  // Wet sand along the water, grass tufts where the town's grass comes down to it.
  if (isWater(at(0, 1))) { r(g, OW.sandW, px, py + T - 4, T, 4); r(g, OW.sandD, px, py + T - 5, T, 1) }
  const up = at(0, -1)
  if (up === '.' || up === ':' || up === ';' || up === '*' || isTree(up)) {
    for (let i = 0; i < T; i++) r(g, OW.g0, px + i, py, 1, 1 + Math.floor(hash2(tx * 3 + i, ty, 12) * 2.5))
  }
  if (isTree(up) || isWall(up) || isBuilding(up)) r(g, OW.sandD, px, py, T, 2)
}

function water(g: G, px: number, py: number, tx: number, ty: number, at: At, deep: string, base: string) {
  r(g, base, px, py, T, T)
  if (hash2(tx, ty, 1) > 0.5) r(g, deep, px + Math.floor(hash2(tx, ty, 2) * 10), py + Math.floor(hash2(tx, ty, 3) * 12), 5, 1)
  // A faint synthwave grid on open water.
  r(g, '#18418e', px, py + 8, T, 1)
  if (tx % 2 === 0) r(g, '#18418e', px + 8, py, 1, T)
  const land = (t: TileChar) => !isWater(t) && t !== '='
  if (land(at(0, -1))) { r(g, OW.bank, px, py, T, 3); r(g, OW.foam, px, py + 3, T, 1) }
  if (land(at(0, 1))) { r(g, OW.foam, px, py + T - 2, T, 1); r(g, OW.bank, px, py + T - 1, T, 1) }
  if (land(at(-1, 0))) { r(g, OW.bank, px, py, 2, T); r(g, OW.foam, px + 2, py, 1, T) }
  if (land(at(1, 0))) { r(g, OW.foam, px + T - 3, py, 1, T); r(g, OW.bank, px + T - 2, py, 2, T) }
}

function dungeonFloor(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  const alt = (tx + ty) % 2 === 0
  r(g, alt ? DG.floor : DG.floorL, px, py, T, T)
  r(g, DG.grout, px, py + T - 1, T, 1)
  r(g, DG.grout, px + T - 1, py, 1, T)
  r(g, alt ? DG.floorL : DG.floor, px + 3, py + 3, T - 7, T - 7)
  if (hash2(tx, ty, 4) > 0.82) { r(g, DG.crack, px + 4, py + 9, 4, 1); r(g, DG.crack, px + 7, py + 10, 3, 1) }
  const up = at(0, -1)
  if (isWall(up) || up === 'I' || up === 'L' || up === 'K' || up === 'X') { r(g, DG.crack, px, py, T, 3); r(g, DG.grout, px, py + 3, T, 1) }
}

function interiorFloor(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  r(g, IN.floor, px, py, T, T)
  for (let i = 0; i < 4; i++) r(g, IN.floorD, px, py + i * 4 + 3, T, 1)
  const off = (ty % 2) * 8
  for (let i = 0; i < 4; i++) r(g, IN.floorD, px + ((off + 5 + i * 9) % T), py + i * 4, 1, 3)
  if (hash2(tx, ty) > 0.7) r(g, IN.floorL, px + 3, py + 5, 6, 1)
  if (isWall(at(0, -1))) r(g, IN.floorD, px, py, T, 3)
}

function ground(kind: MapKind, g: G, px: number, py: number, tx: number, ty: number, at: At) {
  if (kind === 'overworld') grass(g, px, py, tx, ty, at)
  else if (kind === 'dungeon') dungeonFloor(g, px, py, tx, ty, at)
  else interiorFloor(g, px, py, tx, ty, at)
}

function paintBase(kind: MapKind, g: G, t: TileChar, px: number, py: number, tx: number, ty: number, at: At) {
  if (paintTerrainTile(kind, g, t, px, py, tx, ty, at, 'base', () => grass(g, px, py, tx, ty, at))) return
  switch (t) {
    case '~':
      water(g, px, py, tx, ty, at, kind === 'overworld' ? OW.waterD : '#0a1440', kind === 'overworld' ? OW.water : '#101d58')
      return
    case '=':
      water(g, px, py, tx, ty, at, OW.waterD, OW.water)
      return
    case ',': case 'i':
      if (t === 'i' && (kind !== 'interior' || (at(-1, 0) !== ',' && at(1, 0) !== ',' && at(-1, 0) !== 'i'))) { ground(kind, g, px, py, tx, ty, at); return }
      if (kind === 'overworld') pathTile(g, px, py, tx, ty, at)
      else if (kind === 'interior') {
        r(g, IN.rug, px, py, T, T)
        r(g, IN.rugL, px + 2, py + 2, T - 4, 1)
        r(g, IN.rugL, px + 2, py + T - 3, T - 4, 1)
      } else dungeonFloor(g, px, py, tx, ty, at)
      return
    case '#': case '%': case '^':
      return // walls paint in the object pass
    case '▧':
      // Under a bolt that stands out in a pit there is the pit; elsewhere the floor (a view that stands it up shows it).
      if (overPit(at)) r(g, '#05030c', px, py, T, T)
      else ground(kind, g, px, py, tx, ty, at)
      return
    case 'f':
      rug(g, px, py, tx, ty, at)
      return
    case '-':
      sandTile(g, px, py, tx, ty, at)
      return
    case '¤':
      if (kind === 'overworld') pathTile(g, px, py, tx, ty, at)
      else ground(kind, g, px, py, tx, ty, at)
      return
    case 'O':
      if (kind === 'overworld') { chasm(g, px, py, tx, ty, at); return }
      r(g, '#05030c', px, py, T, T)
      if (at(0, -1) !== 'O') { r(g, kind === 'dungeon' ? DG.faceD : OW.rockD, px, py, T, 4); r(g, '#0d0820', px, py + 4, T, 2) }
      return
    default: {
      if (kind === 'overworld' && (t === 'D' || t === '>')) { pathTile(g, px, py, tx, ty, at); return }
      if (kind === 'overworld' && t !== '.' && t !== ':' && t !== ';') {
        if (onSand(at)) { sandTile(g, px, py, tx, ty, at); return }
        let n = 0
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (at(dx, dy) === ',') n++
        if (n >= 2) { pathTile(g, px, py, tx, ty, at); return }
      }
      ground(kind, g, px, py, tx, ty, at)
    }
  }
}

/** A bolt with a pit on two sides or more stands out in it (`▧`, THE HEAP). */
const overPit = (at: At) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dx, dy]) => at(dx, dy) === 'O').length >= 2

/** What a tile's ground is made of, as `paintBase` paints it: the 16-bit view lays its own materials by this (`iso/materials.ts`). */
export type GroundKind = 'grass' | 'path' | 'sand' | 'floor' | 'boards' | null

export function groundKindOf(kind: MapKind, t: TileChar, at: At): GroundKind {
  if (isTerrainChar(t)) return t === 'в' ? 'grass' : null
  // The puzzles' ice and sluices are their own ground (`puzzleTiles.ts`).
  if (t === 'α' || t === 'ω' || t === 'ψ') return null
  const ground: GroundKind = kind === 'overworld' ? 'grass' : kind === 'dungeon' ? 'floor' : 'boards'
  switch (t) {
    case '~': case '=': case '#': case '%': case '^': case 'f': case 'O':
      return null
    case '▧':
      return overPit(at) ? null : ground
    case ',': case 'i':
      if (t === 'i' && (kind !== 'interior' || (at(-1, 0) !== ',' && at(1, 0) !== ',' && at(-1, 0) !== 'i'))) return ground
      return kind === 'overworld' ? 'path' : kind === 'interior' ? null : 'floor'
    case '-':
      return 'sand'
    case '¤':
      return kind === 'overworld' ? 'path' : ground
    default: {
      if (kind === 'overworld' && (t === 'D' || t === '>')) return 'path'
      if (kind === 'overworld' && t !== '.' && t !== ':' && t !== ';') {
        if (onSand(at)) return 'sand'
        let n = 0
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (at(dx, dy) === ',') n++
        if (n >= 2) return 'path'
      }
      return ground
    }
  }
}

/** A ravine in the open: rock walls falling away into the dark, a glint of neon far below. */
function chasm(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  // Depth: lighter near the rims.
  let depth = 0
  for (let d = 1; d <= 3; d++) if (at(-d, 0) === 'O' && at(d, 0) === 'O') depth = d
  r(g, ['#1a1233', '#110b24', '#0a0618', '#05030c'][depth]!, px, py, T, T)
  for (let i = 0; i < 3; i++) r(g, '#0d0820', px + Math.floor(hash2(tx, ty, 90 + i) * 14), py + Math.floor(hash2(tx, ty, 95 + i) * 14), 2, 1)
  if (hash2(tx, ty, 99) > 0.93) { r(g, '#ff2fa0', px + 7, py + 9, 1, 1); r(g, '#2ff3ff', px + 3, py + 4, 1, 1) }
  // Rock faces where the ground breaks off.
  if (at(-1, 0) !== 'O') { r(g, OW.rockD, px, py, 5, T); r(g, OW.rock, px, py, 3, T); r(g, OW.rockL, px, py, 1, T); for (let y = 2; y < T; y += 5) r(g, OW.rockDD, px + 1, py + y, 3, 1) }
  if (at(1, 0) !== 'O') { r(g, OW.rockD, px + T - 5, py, 5, T); r(g, OW.rockDD, px + T - 3, py, 3, T); for (let y = 4; y < T; y += 5) r(g, OW.rockD, px + T - 4, py + y, 3, 1) }
  if (at(0, -1) !== 'O') { r(g, OW.rock, px, py, T, 5); r(g, OW.rockL, px, py, T, 1); r(g, OW.rockD, px, py + 5, T, 2); r(g, OW.rockDD, px, py + 7, T, 1) }
}

// ---------------------------------------------------------------------------
// Object pass
// ---------------------------------------------------------------------------

function tree(g: G, px: number, py: number, tx: number, ty: number, at: At) {
  const up = isTree(at(0, -1))
  const down = isTree(at(0, 1))
  const left = isTree(at(-1, 0))
  const right = isTree(at(1, 0))
  const cx = px + 8
  const cy = py + 7
  // Two canopy moods across the map: teal, and a moonlit violet.
  const P = noise(tx * T, ty * T, 96, 7) > (wild ? 0.4 : 0.56)
    ? { d: OW.moonD, m: OW.moonM, l: OW.moonL, h: OW.moonH }
    : { d: OW.canopyD, m: OW.canopyM, l: OW.canopyL, h: OW.canopyH }
  if (!down) {
    r(g, OW.g3, px + 1, py + 13, 14, 3)
    r(g, OW.trunkD, px + 6, py + 11, 4, 5)
    r(g, OW.trunk, px + 7, py + 11, 2, 4)
  }
  // Canopy: a round crown per tile, bridged to tree neighbours so woods read as one mass.
  disc(g, P.d, cx, cy, 9)
  if (right) r(g, P.d, cx, cy - 8, 16, 17)
  if (down) r(g, P.d, cx - 8, cy, 17, 16)
  disc(g, P.m, cx, cy - 1, 7)
  if (right) r(g, P.m, cx, cy - 7, 16, 13)
  if (down) r(g, P.m, cx - 7, cy, 14, 16)
  if (right && down && isTree(at(1, 1))) r(g, P.m, cx, cy, 16, 16)
  // Leaf clumps in world-stable spots.
  for (let i = 0; i < 4; i++) {
    const lx = px + 1 + Math.floor(hash2(tx, ty, 70 + i) * 12)
    const ly = py + 1 + Math.floor(hash2(tx, ty, 80 + i) * 11)
    if (!up && ly < py + 3) continue
    r(g, P.l, lx, ly, 4, 1)
    r(g, P.l, lx + 1, ly - 1, 2, 1)
    r(g, P.d, lx, ly + 1, 4, 1)
  }
  if (hash2(tx, ty, 88) > 0.9) { r(g, '#ff5fd0', cx + 2, cy + 1, 1, 1); r(g, '#ff5fd0', cx + 3, cy + 2, 1, 1); r(g, '#ffd0f0', cx + 2, cy + 2, 1, 1) }
  // Rim light: teal on top of the mass, magenta on its lower right.
  if (!up) {
    r(g, P.l, cx - 5, cy - 7, 8, 1)
    r(g, P.h, cx - 4, cy - 8, 5, 1)
    r(g, P.l, cx - 7, cy - 5, 2, 2)
  }
  if (!left && !up) r(g, P.h, cx - 8, cy - 3, 1, 3)
  if (!right) { r(g, OW.rim, cx + 7, cy - 1, 1, 4); r(g, OW.rim, cx + 6, cy + 3, 1, 2) }
  if (!down) { r(g, OW.rim, cx + 1, cy + 7, 4, 1); r(g, '#0a2530', cx - 6, cy + 8, 12, 1) }
}

function bush(g: G, px: number, py: number, tx: number, ty: number) {
  r(g, OW.g3, px + 2, py + 12, 12, 3)
  disc(g, OW.bushO, px + 8, py + 8, 7)
  disc(g, OW.bushD, px + 8, py + 8, 6)
  disc(g, OW.bush, px + 7, py + 7, 5)
  disc(g, OW.bushL, px + 6, py + 5, 2)
  r(g, OW.berry, px + 10 + Math.floor(hash2(tx, ty) * 2), py + 9, 1, 1)
  r(g, OW.berry, px + 4, py + 10, 1, 1)
}

function tallGrass(g: G, px: number, py: number, tx: number, ty: number) {
  for (let i = 0; i < 6; i++) {
    const bx = px + (i * 5 + Math.floor(hash2(tx, ty, i) * 3)) % 14
    const by = py + 5 + (i % 3) * 3
    r(g, OW.tallD, bx, by + 1, 3, 4)
    r(g, OW.tallM, bx, by, 1, 3)
    r(g, OW.tallM, bx + 2, by, 1, 3)
    r(g, OW.tallL, bx + 1, by - 1, 1, 3)
  }
}

function flowers(g: G, px: number, py: number, tx: number, ty: number) {
  const cols = ['#ff5fd0', '#6ff6ff', '#ffd23f']
  for (let i = 0; i < 3; i++) {
    const fx = px + 2 + Math.floor(hash2(tx, ty, 90 + i) * 11)
    const fy = py + 2 + Math.floor(hash2(tx, ty, 95 + i) * 11)
    const c = cols[Math.floor(hash2(tx, ty, 99 + i) * 3)]!
    r(g, OW.g3, fx, fy + 2, 3, 1)
    r(g, c, fx + 1, fy, 1, 1)
    r(g, c, fx, fy + 1, 3, 1)
    r(g, '#fff4ff', fx + 1, fy + 1, 1, 1)
  }
}

function cliff(kind: MapKind, g: G, t: TileChar, px: number, py: number, tx: number, ty: number, at: At) {
  const below = at(0, 1)
  const open = (q: TileChar) => !isWall(q)
  if (kind === 'overworld') {
    if (open(below)) {
      // Rock face
      r(g, OW.rock, px, py, T, T)
      for (let i = 0; i < 4; i++) r(g, OW.rockD, px + 1 + ((i * 4 + Math.floor(hash2(tx, ty, i) * 3)) % 15), py + 2, 1, 12)
      r(g, OW.rockL, px + 2 + Math.floor(hash2(tx, ty, 9) * 8), py + 4, 3, 1)
      r(g, OW.rockL, px + Math.floor(hash2(tx, ty, 10) * 10), py + 9, 4, 1)
      r(g, OW.rockDD, px, py + T - 2, T, 2)
      if (open(at(0, -1))) { r(g, OW.plateauL, px, py, T, 2); r(g, OW.rockL, px, py + 2, T, 1) }
      else r(g, OW.rockL, px, py, T, 1)
    } else {
      r(g, OW.plateau, px, py, T, T)
      if (hash2(tx, ty) > 0.6) r(g, OW.plateauL, px + 4, py + 6, 3, 1)
      if (open(at(0, -1))) r(g, OW.rockL, px, py, T, 1)
      if (open(at(-1, 0))) { r(g, OW.rockL, px, py, 1, T); r(g, OW.rockD, px + 1, py, 1, T) }
      if (open(at(1, 0))) { r(g, OW.rockD, px + T - 2, py, 1, T); r(g, OW.rockDD, px + T - 1, py, 1, T) }
    }
  } else if (kind === 'dungeon') {
    if (open(below) && below !== 'L' && below !== 'K') {
      r(g, DG.face, px, py, T, T)
      for (let row = 0; row < 4; row++) {
        const off = row % 2 ? 4 : 0
        r(g, DG.faceD, px, py + row * 4 + 3, T, 1)
        for (let bx = off; bx < T; bx += 8) r(g, DG.faceD, px + bx, py + row * 4, 1, 3)
        r(g, DG.faceL, px + off + 2, py + row * 4, 3, 1)
      }
      r(g, DG.neon, px, py, T, 1) // the Shrine's neon strip
      r(g, DG.neonD, px, py + 1, T, 1)
      r(g, DG.faceD, px, py + T - 1, T, 1)
    } else {
      // Wall top: dressed stone blocks, lit edges where they meet a room.
      r(g, DG.top, px, py, T, T)
      for (let by = 0; by < T; by += 8) {
        const off = (by / 8 + tx) % 2 ? 4 : 0
        for (let bx = -off; bx < T; bx += 8) {
          r(g, DG.topL, px + Math.max(0, bx) + 1, py + by + 1, Math.min(6, 6 + bx), 1)
          r(g, DG.topD, px + Math.max(0, bx), py + by + 7, Math.min(8, 8 + bx), 1)
        }
      }
      const L = open(at(-1, 0))
      const R = open(at(1, 0))
      const U = open(at(0, -1))
      if (L) { r(g, DG.faceD, px, py, 3, T); r(g, DG.faceL, px + 2, py, 1, T); r(g, DG.neonC, px + 3, py, 1, T) }
      if (R) { r(g, DG.neonC, px + T - 4, py, 1, T); r(g, DG.faceL, px + T - 3, py, 1, T); r(g, DG.faceD, px + T - 2, py, 2, T) }
      if (U) { r(g, DG.faceL, px, py, T, 2); r(g, DG.neonC, px, py + 2, T, 1) }
    }
  } else {
    if (open(below)) {
      r(g, IN.wallL, px, py, T, T)
      for (let i = 0; i < T; i += 4) r(g, IN.wall, px + i, py + 2, 1, T - 4)
      r(g, IN.trim, px, py + T - 3, T, 1)
      r(g, IN.wall, px, py + T - 2, T, 2)
    } else {
      r(g, IN.wall, px, py, T, T)
      if (open(at(-1, 0))) r(g, IN.wallL, px, py, 1, T)
      if (open(at(1, 0))) r(g, IN.wallL, px + T - 1, py, 1, T)
      if (open(at(0, -1))) r(g, IN.wallL, px, py, T, 1)
    }
  }
  if (t === '%' && kind === 'overworld') {
    // Outdoors the crack must read at a glance, even on a plateau top: a
    // rough block with a wide split, lit on one lip, and rubble at its foot.
    const face = open(below)
    if (!face) {
      r(g, OW.rock, px + 1, py + 1, T - 2, T - 2)
      r(g, OW.rockL, px + 1, py + 1, T - 2, 1)
      r(g, OW.rockD, px + 1, py + T - 3, T - 2, 2)
    }
    const split: Array<[number, number, number]> = [[7, 1, 3], [6, 4, 3], [8, 6, 2], [9, 8, 3], [7, 10, 2], [5, 12, 3]]
    for (const [x, y, h] of split) { r(g, OW.rockDD, px + x, py + y, 2, h); r(g, OW.rockL, px + x + 2, py + y, 1, h) }
    r(g, OW.rockDD, px + 3, py + 5, 3, 1); r(g, OW.rockDD, px + 10, py + 9, 3, 1)
    r(g, OW.rockD, px + 2, py + T - 2, 2, 1); r(g, OW.rockL, px + 12, py + T - 3, 2, 1)
  } else if (t === '%') {
    // Cracks give the secret away (to the observant).
    const c = kind === 'dungeon' ? '#140f2c' : OW.rockDD
    r(g, c, px + 7, py + 3, 1, 3); r(g, c, px + 6, py + 6, 1, 2); r(g, c, px + 8, py + 6, 2, 1)
    r(g, c, px + 9, py + 7, 1, 3); r(g, c, px + 5, py + 8, 1, 3); r(g, c, px + 4, py + 11, 2, 1)
  }
}

function building(g: G, t: TileChar, px: number, py: number, tx: number, ty: number, at: At, bare: boolean) {
  const b = (q: TileChar) => isBuilding(q) || q === 'D'
  const wallRow = !b(at(0, 2))
  const bottom = !b(at(0, 1))
  if (wallRow || bottom) {
    r(g, OW.wall, px, py, T, T)
    for (let i = 0; i < T; i += 4) r(g, OW.wallD, px + i, py, 1, T)
    r(g, OW.wallL, px, py, T, 1)
    if (!bottom) {
      // Roof overhang shadow
      r(g, OW.wallD, px, py, T, 3)
    }
    if (bottom) r(g, OW.wallD, px, py + T - 2, T, 2)
    if (t === 'H' && !bottom && !bare && hash2(tx, ty, 3) > 0.35 && at(0, 1) !== 'D') {
      // Lit window
      r(g, '#1a0f2a', px + 4, py + 5, 8, 7)
      r(g, OW.window, px + 5, py + 6, 6, 5)
      r(g, '#ffb13f', px + 5, py + 9, 6, 2)
      r(g, '#1a0f2a', px + 7, py + 6, 1, 5)
      r(g, '#fff1b0', px + 5, py + 6, 2, 1)
    }
    if (!b(at(-1, 0))) r(g, OW.wallD, px, py, 2, T)
    if (!b(at(1, 0))) r(g, OW.wallD, px + T - 2, py, 2, T)
  } else {
    // Roof: shingle rows, ridge on top, lighter left.
    r(g, OW.roof, px, py, T, T)
    for (let row = 0; row < 4; row++) {
      r(g, OW.roofD, px, py + row * 4 + 3, T, 1)
      const off = row % 2 ? 2 : 0
      for (let i = off; i < T; i += 4) r(g, OW.roofL, px + i, py + row * 4, 2, 1)
    }
    if (!b(at(0, -1))) r(g, OW.roofL, px, py, T, 2)
    if (!b(at(-1, 0))) r(g, OW.roofL, px, py, 1, T)
    if (!b(at(1, 0))) r(g, OW.roofD, px + T - 2, py, 2, T)
    if (b(at(0, 2)) && !b(at(0, 3))) { r(g, OW.roofD, px, py + T - 2, T, 2); r(g, '#2a0f28', px, py + T - 1, T, 1) }
  }
  if (t === 'M') {
    // Neon sign board on the wall.
    r(g, '#12081e', px + 1, py + 3, 14, 10)
    r(g, '#ff2fa0', px + 1, py + 3, 14, 1); r(g, '#ff2fa0', px + 1, py + 12, 14, 1)
    r(g, '#ff2fa0', px + 1, py + 3, 1, 10); r(g, '#ff2fa0', px + 14, py + 3, 1, 10)
  }
}

function doorway(kind: MapKind, g: G, px: number, py: number, at: At) {
  if (kind === 'interior' && isWall(at(0, 1)) === false && at(0, -1) === '#' && isWall(at(-1, 0)) && isWall(at(1, 0))) {
    // A back door in the top wall: a frame around the neon night outside.
    r(g, IN.wallL, px, py, T, T)
    r(g, '#1a0f2a', px + 2, py + 1, 12, 15)
    r(g, '#0e0a2e', px + 3, py + 2, 10, 6)
    r(g, '#241450', px + 3, py + 8, 10, 3)
    r(g, '#5a1a5a', px + 3, py + 11, 10, 1)
    r(g, '#ff2fa0', px + 3, py + 12, 10, 1)
    r(g, '#12081e', px + 3, py + 13, 10, 3)
    r(g, '#2ff3ff', px + 5, py + 14, 6, 1)
    r(g, '#fff4ff', px + 5, py + 4); r(g, '#cfc6ff', px + 10, py + 3); r(g, '#cfc6ff', px + 8, py + 6)
    r(g, OW.woodL, px + 2, py + 1, 12, 1)
    r(g, OW.wood, px + 2, py + 2, 1, 14); r(g, OW.woodD, px + 13, py + 2, 1, 14)
    r(g, IN.trim, px + 1, py, 14, 1)
    return
  }
  if (kind === 'overworld') {
    r(g, OW.wallD, px, py, T, T)
    r(g, '#120818', px + 3, py + 3, 10, 13)
    r(g, '#ffb13f', px + 4, py + 12, 8, 4)
    r(g, '#ffd23f', px + 5, py + 14, 6, 2)
    r(g, OW.woodL, px + 2, py + 2, 12, 1)
  } else {
    r(g, '#120818', px + 2, py, 12, T)
    r(g, IN.trim, px + 2, py, 12, 1)
  }
}

function stairs(kind: MapKind, g: G, px: number, py: number) {
  r(g, '#0b0616', px + 1, py + 1, 14, 14)
  for (let i = 0; i < 4; i++) {
    r(g, kind === 'overworld' ? OW.stoneD : DG.faceD, px + 2, py + 2 + i * 3, 12, 2)
    r(g, kind === 'overworld' ? OW.stone : DG.faceL, px + 2, py + 2 + i * 3, 12, 1)
  }
  r(g, '#3ff0ff', px + 1, py + 1, 14, 1)
}

function pillar(kind: MapKind, g: G, px: number, py: number, look?: string) {
  r(g, 'rgba(0,0,0,0.35)', px + 2, py + 12, 13, 4)
  const L = kind === 'overworld' ? OW.stoneL : DG.faceL
  const M = kind === 'overworld' ? OW.stone : DG.face
  const D = kind === 'overworld' ? OW.stoneD : DG.faceD
  r(g, D, px + 2, py + 1, 12, 15)
  r(g, M, px + 3, py + 1, 9, 14)
  r(g, L, px + 3, py + 1, 2, 14)
  r(g, L, px + 2, py, 12, 2)
  r(g, D, px + 2, py + 13, 12, 3)
  if (kind !== 'overworld' && look !== 'dune') {
    r(g, '#ff2fa0', px + 3, py + 6, 10, 1)
  } else {
    // Plain stone outdoors and in Examination: a carved stone bevel instead of neon.
    r(g, kind === 'overworld' ? '#7d739e' : L, px + 3, py + 5, 9, 1)
    r(g, D, px + 3, py + 6, 9, 1)
  }
}

function sign(g: G, px: number, py: number, kind: MapKind, marquee: boolean) {
  if (kind === 'interior' && marquee) {
    // A high-score cabinet marquee
    r(g, '#1a0f2a', px + 1, py + 1, 14, 15)
    r(g, '#3ff0ff', px + 3, py + 3, 10, 6)
    r(g, '#0b0616', px + 4, py + 4, 8, 4)
    r(g, '#ffd23f', px + 5, py + 5, 6, 1)
    r(g, '#ff2fa0', px + 5, py + 7, 4, 1)
    return
  }
  r(g, kind === 'overworld' ? OW.g3 : 'rgba(8,4,20,0.4)', px + 3, py + 13, 10, 2)
  r(g, OW.woodD, px + 7, py + 9, 2, 6)
  r(g, OW.woodD, px + 2, py + 3, 12, 8)
  r(g, OW.wood, px + 3, py + 4, 10, 6)
  r(g, OW.woodL, px + 3, py + 4, 10, 1)
  r(g, OW.woodD, px + 5, py + 6, 6, 1)
  r(g, OW.woodD, px + 5, py + 8, 4, 1)
  if (kind === 'interior') { r(g, IN.trim, px + 2, py + 3, 12, 1); r(g, '#2ff3ff', px + 2, py + 10, 12, 1) }
}

function grave(g: G, px: number, py: number) {
  r(g, OW.g3, px + 2, py + 13, 12, 3)
  r(g, OW.stoneD, px + 3, py + 3, 10, 12)
  r(g, OW.stone, px + 4, py + 2, 8, 12)
  r(g, OW.stoneL, px + 5, py + 1, 6, 2)
  r(g, OW.stoneL, px + 4, py + 3, 1, 10)
  r(g, OW.stoneD, px + 7, py + 5, 2, 6)
  r(g, OW.stoneD, px + 5, py + 7, 6, 2)
  r(g, '#3fd8b0', px + 3, py + 13, 3, 1)
}

function fence(g: G, px: number, py: number, at: At) {
  r(g, OW.woodD, px + 2, py + 4, 3, 11)
  r(g, OW.woodL, px + 2, py + 4, 1, 10)
  if (at(-1, 0) === 'F' || at(1, 0) === 'F') {
    r(g, OW.wood, px, py + 6, T, 2)
    r(g, OW.wood, px, py + 11, T, 2)
  }
}

/** The VIP hall's velvet rope: brass posts at the ends of a run, a red rope between, sagging in the middle. */
function velvetRope(g: G, px: number, py: number, at: At) {
  const left = at(-1, 0) !== '¤'
  const right = at(1, 0) !== '¤'
  const y = left || right ? 6 : 8
  r(g, '#140a22', px + (left ? 2 : 0), py + y + 2, T - (left ? 2 : 0) - (right ? 2 : 0), 1)
  r(g, '#9e1638', px, py + y, T, 2)
  r(g, '#ff3b5c', px, py + y, T, 1)
  const post = (x: number) => {
    r(g, '#140a22', x - 1, py + 3, 5, 12)
    r(g, '#c4861c', x, py + 5, 3, 9)
    r(g, '#ffd23f', x, py + 5, 1, 8)
    r(g, '#fff1b0', x, py + 3, 3, 3)
    r(g, '#ffd23f', x + 1, py + 4, 1, 1)
    r(g, '#c4861c', x - 1, py + 13, 5, 2)
  }
  if (left) post(px + 1)
  if (right) post(px + T - 4)
}

function boulder(g: G, px: number, py: number) {
  r(g, 'rgba(0,0,0,0.3)', px + 1, py + 12, 15, 4)
  disc(g, OW.rockDD, px + 8, py + 8, 7)
  disc(g, OW.rockD, px + 8, py + 8, 6)
  disc(g, OW.rock, px + 7, py + 7, 5)
  disc(g, OW.rockL, px + 5, py + 5, 2)
  r(g, OW.rockDD, px + 8, py + 3, 1, 4); r(g, OW.rockDD, px + 9, py + 7, 1, 3); r(g, OW.rockDD, px + 6, py + 9, 3, 1)
}

/** The classic picture of a solid piece of the frontier's scenery (`standIns.ts`), in the realm's palette. */
function standIn(g: G, kind: StandIn, px: number, py: number) {
  const ink = '#140a22'
  switch (kind) {
    case 'crate':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 15, 3)
      r(g, ink, px + 2, py + 3, 12, 12)
      r(g, OW.woodL, px + 3, py + 4, 10, 3)
      r(g, OW.wood, px + 3, py + 7, 10, 7)
      r(g, OW.woodD, px + 3, py + 7, 10, 1)
      r(g, OW.woodD, px + 3, py + 10, 10, 1)
      r(g, OW.woodD, px + 5, py + 7, 1, 7)
      r(g, OW.woodD, px + 10, py + 7, 1, 7)
      break
    case 'post':
      r(g, 'rgba(0,0,0,0.3)', px + 4, py + 13, 9, 3)
      r(g, ink, px + 7, py + 6, 3, 9)
      r(g, OW.stoneL, px + 8, py + 7, 1, 7)
      r(g, ink, px + 4, py + 1, 9, 6)
      r(g, OW.roof, px + 5, py + 2, 7, 4)
      r(g, OW.roofL, px + 5, py + 2, 7, 1)
      break
    case 'cap': case 'capTeal': case 'capViolet': case 'capBigTeal': case 'capBigViolet': {
      // Sporelight bioluminescent mushrooms: pale stalks, glowing gill rim, and spotted teal or violet caps.
      const big = kind === 'capBigTeal' || kind === 'capBigViolet'
      const teal = kind === 'capTeal' || kind === 'capBigTeal'
      const violet = kind === 'capViolet' || kind === 'capBigViolet'
      const capM = teal ? '#249aa8' : violet ? '#7438b8' : OW.roof
      const capL = teal ? '#4ad8e0' : violet ? '#b468f0' : OW.roofL
      const capD = teal ? '#145a78' : violet ? '#441e78' : OW.roofD
      const spot = teal ? '#b4fbff' : violet ? '#ffd0ff' : OW.tip
      const gill = teal ? '#6ff6ff' : violet ? '#e098ff' : OW.sandL
      r(g, 'rgba(0,0,0,0.34)', px + (big ? 1 : 2), py + 13, big ? 14 : 13, 3)
      // Pale luminous stalk + gill underside.
      r(g, ink, px + (big ? 5 : 6), py + (big ? 7 : 8), big ? 6 : 5, big ? 8 : 7)
      r(g, '#b8b0d8', px + (big ? 6 : 7), py + (big ? 8 : 8), big ? 4 : 3, 6)
      r(g, '#e4e0f8', px + (big ? 6 : 7), py + (big ? 8 : 8), 2, 6)
      if (big) {
        r(g, ink, px + 3, py + 1, 10, 2)
        r(g, ink, px + 1, py + 2, 14, 7)
        r(g, capL, px + 4, py + 2, 8, 2)
        r(g, capM, px + 2, py + 3, 12, 4)
        r(g, capD, px + 2, py + 7, 12, 1)
        r(g, gill, px + 4, py + 8, 8, 1)
        // Bioluminescent spots across the broad cap.
        r(g, spot, px + 4, py + 3, 2, 2); r(g, spot, px + 10, py + 4, 2, 2); r(g, spot, px + 7, py + 5, 2, 1)
      } else {
        r(g, ink, px + 5, py + 2, 7, 1)
        r(g, ink, px + 3, py + 3, 11, 6)
        r(g, capL, px + 6, py + 3, 5, 1)
        r(g, capM, px + 4, py + 4, 9, 4)
        r(g, capD, px + 4, py + 7, 9, 1)
        r(g, gill, px + 5, py + 8, 7, 1)
        r(g, spot, px + 6, py + 4, 2, 1); r(g, spot, px + 10, py + 5, 2, 1)
      }
      break
    }
    case 'varde':
      // Seter Fell stone varde cairn: tapered stacked highland slate stones + red painted trail T mark.
      r(g, 'rgba(0,0,0,0.32)', px + 2, py + 13, 12, 3)
      // Wide base slab
      r(g, ink, px + 2, py + 10, 12, 5)
      r(g, '#5c5878', px + 3, py + 11, 10, 3)
      r(g, '#8884a4', px + 3, py + 11, 6, 1)
      // Mid stacked stones
      r(g, ink, px + 3, py + 7, 10, 4)
      r(g, '#6a6688', px + 4, py + 8, 8, 2)
      r(g, '#9a96b8', px + 4, py + 8, 5, 1)
      // Upper stone + red Norwegian DNT trail T
      r(g, ink, px + 4, py + 4, 8, 4)
      r(g, '#7c789c', px + 5, py + 5, 6, 2)
      r(g, '#a8a4c4', px + 5, py + 5, 3, 1)
      // Crown pointer stone
      r(g, ink, px + 6, py + 1, 4, 4)
      r(g, '#a8a4c4', px + 7, py + 2, 2, 2)
      // Painted red trail T on mid stone
      r(g, '#e04858', px + 6, py + 8, 4, 1); r(g, '#e04858', px + 7, py + 9, 2, 2)
      // Tiny moss/lichen fleck
      r(g, '#78a854', px + 10, py + 11, 2, 1)
      break
    case 'stone':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 12, 15, 4)
      disc(g, ink, px + 8, py + 9, 6)
      disc(g, OW.stoneD, px + 8, py + 9, 5)
      disc(g, OW.stone, px + 7, py + 8, 4)
      disc(g, OW.stoneL, px + 6, py + 6, 1)
      break
    case 'fire':
      // A ring of stones round a few logs and a flame.
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 12, 15, 4)
      for (const [x, y] of [[3, 12], [8, 13], [13, 12], [2, 9], [14, 9]] as const) { disc(g, ink, px + x, py + y, 2); disc(g, OW.stone, px + x, py + y - 1, 1) }
      r(g, ink, px + 4, py + 10, 8, 3)
      r(g, OW.woodL, px + 5, py + 10, 6, 1)
      r(g, '#ff5fd0', px + 6, py + 4, 4, 1)
      r(g, '#ff8a3d', px + 5, py + 5, 6, 4)
      r(g, '#ff8a3d', px + 7, py + 3, 2, 2)
      r(g, '#ffd23f', px + 6, py + 7, 4, 3)
      r(g, '#fff4c0', px + 7, py + 8, 2, 2)
      break
    case 'torch':
      r(g, 'rgba(0,0,0,0.3)', px + 4, py + 13, 9, 3)
      r(g, ink, px + 7, py + 7, 3, 8)
      r(g, '#8a7ab8', px + 8, py + 8, 1, 6)
      r(g, ink, px + 4, py + 5, 9, 4)
      r(g, '#5a4c88', px + 5, py + 6, 7, 2)
      r(g, '#ff8a3d', px + 6, py + 2, 5, 4)
      r(g, '#ffd23f', px + 7, py + 3, 3, 3)
      r(g, '#ff5fd0', px + 8, py + 1, 1, 2)
      break
    case 'crystal':
      // Shards of glass standing out of the floor.
      r(g, 'rgba(0,0,0,0.3)', px + 2, py + 13, 13, 3)
      for (const [x, h, c] of [[4, 8, '#2a8fc4'], [8, 11, '#6fe6ff'], [11, 7, '#ff5fd0']] as const) {
        r(g, ink, px + x - 1, py + 14 - h, 5, h + 1)
        r(g, c, px + x, py + 15 - h, 3, h - 1)
        r(g, ink, px + x, py + 13 - h, 3, 1)
        r(g, '#f4ffff', px + x, py + 15 - h, 1, Math.max(1, h - 4))
      }
      break
    case 'tent': case 'tentL': case 'tentR': {
      // A tent: a pitched cloth with a dark door; two tiles wide it is one tent, the left half and the right.
      const whole = kind === 'tent'
      const half = kind === 'tentL' ? -1 : 1
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 15, 3)
      for (let y = 2; y < 15; y++) {
        const hw = Math.round((y - 1) * (whole ? 0.55 : 1))
        const x0 = whole ? 8 - hw : half < 0 ? Math.max(0, 16 - hw) : 0
        const x1 = whole ? 8 + hw + 1 : half < 0 ? 16 : Math.min(16, hw + 1)
        r(g, y < 5 ? OW.roofL : OW.roof, px + x0, py + y, x1 - x0, 1)
        if (whole || half < 0) r(g, ink, px + x0, py + y, 1, 1)
        if (whole || half > 0) r(g, ink, px + x1 - 1, py + y, 1, 1)
      }
      r(g, ink, px + (whole ? 6 : half < 0 ? 11 : 1), py + 9, 4, 6)
      r(g, OW.roofD, px + (whole ? 7 : half < 0 ? 12 : 2), py + 10, 2, 5)
      break
    }
    case 'basin':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 12, 15, 4)
      disc(g, ink, px + 8, py + 9, 7)
      disc(g, OW.stoneL, px + 8, py + 9, 6)
      disc(g, OW.stoneD, px + 8, py + 10, 5)
      disc(g, '#2a6fd0', px + 8, py + 9, 4)
      r(g, '#7ce4ff', px + 6, py + 7, 3, 1)
      break
    case 'basinTL': case 'basinTR': case 'basinBL': case 'basinBR': {
      // One round basin over its four tiles: each tile holds a quarter, centred on the footprint's middle.
      const cx = kind.endsWith('L') ? 16 : 0
      const cy = kind[5] === 'T' ? 16 : 0
      g.save()
      g.beginPath()
      g.rect(px, py, T, T)
      g.clip()
      disc(g, ink, px + cx, py + cy, 15)
      disc(g, OW.stoneL, px + cx, py + cy, 14)
      disc(g, OW.stoneD, px + cx, py + cy + 1, 12)
      disc(g, '#2a6fd0', px + cx, py + cy, 10)
      disc(g, '#3f8cf0', px + cx - 2, py + cy - 2, 6)
      r(g, '#7ce4ff', px + cx - 6, py + cy - 5, 4, 1)
      r(g, '#7ce4ff', px + cx + 3, py + cy + 4, 3, 1)
      disc(g, ink, px + cx, py + cy, 3)
      disc(g, OW.stoneL, px + cx, py + cy - 1, 2)
      g.restore()
      break
    }
    case 'frameL': case 'frameM': case 'frameR': {
      // Lumenby timber A-frame headframe: cross-braced hoist legs, iron sheave wheel, shaft cables & cyan lumen glints.
      r(g, 'rgba(0,0,0,0.32)', px, py + 13, 16, 3)
      if (kind === 'frameM') {
        // Crown crossbeam + pulley block
        r(g, ink, px + 2, py + 1, 12, 3)
        r(g, OW.woodL, px + 3, py + 2, 10, 1)
        // Iron hoist sheave wheel with spokes
        disc(g, ink, px + 8, py + 7, 5)
        disc(g, '#8a7ab0', px + 8, py + 7, 4)
        disc(g, '#2a2244', px + 8, py + 7, 3)
        r(g, '#cfc6ff', px + 8, py + 3, 1, 9)
        r(g, '#cfc6ff', px + 4, py + 7, 9, 1)
        r(g, '#ffd23f', px + 7, py + 6, 3, 3)
        // Taut hoist cable + glowing cyan lumen ore bucket glint
        r(g, '#cfc6ff', px + 7, py + 11, 1, 4)
        r(g, '#8a7ab0', px + 9, py + 11, 1, 4)
        r(g, '#2ff3ff', px + 6, py + 12, 4, 2)
        r(g, '#ffffff', px + 7, py + 12, 2, 1)
      } else {
        const left = kind === 'frameL'
        for (let y = 1; y < 15; y++) {
          const x = left ? 15 - Math.round((y - 1) * 0.9) : Math.round((y - 1) * 0.9)
          r(g, ink, px + x - 1, py + y, 4, 1)
          r(g, OW.wood, px + x, py + y, 2, 1)
          r(g, OW.woodL, px + x, py + y, 1, 1)
        }
        // Horizontal cross-braces + lumen lantern glint on outer leg
        r(g, ink, px + (left ? 7 : 0), py + 6, 9, 2)
        r(g, OW.woodL, px + (left ? 8 : 0), py + 6, 8, 1)
        r(g, ink, px + (left ? 3 : 0), py + 11, 13, 2)
        r(g, OW.wood, px + (left ? 4 : 0), py + 11, 12, 1)
        r(g, '#2ff3ff', px + (left ? 5 : 9), py + 10, 2, 1)
      }
      break
    }
    case 'tank':
      r(g, 'rgba(0,0,0,0.3)', px + 2, py + 13, 13, 3)
      r(g, ink, px + 3, py + 2, 10, 13)
      r(g, '#7a8aa8', px + 4, py + 3, 8, 11)
      r(g, '#b8c6e0', px + 4, py + 3, 3, 11)
      r(g, '#4a587a', px + 4, py + 6, 8, 1)
      r(g, '#4a587a', px + 4, py + 11, 8, 1)
      r(g, ink, px + 3, py + 2, 10, 1)
      r(g, '#ff5fd0', px + 9, py + 8, 2, 2)
      break
    case 'speaker':
      r(g, 'rgba(0,0,0,0.3)', px + 2, py + 13, 13, 3)
      r(g, ink, px + 3, py + 1, 10, 14)
      r(g, '#2c2548', px + 4, py + 2, 8, 12)
      disc(g, ink, px + 8, py + 10, 4)
      disc(g, '#6f6aa0', px + 8, py + 10, 3)
      disc(g, '#ff2fa0', px + 8, py + 10, 1)
      disc(g, '#2ff3ff', px + 8, py + 5, 1)
      break
    case 'sacks':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 15, 3)
      for (const [x, y] of [[1, 9], [8, 9], [4, 4]] as const) {
        r(g, ink, px + x, py + y, 8, 5)
        r(g, '#b89a6a', px + x + 1, py + y + 1, 6, 3)
        r(g, '#d8bc8a', px + x + 1, py + y + 1, 6, 1)
        r(g, '#8a6e48', px + x + 1, py + y + 3, 6, 1)
      }
      break
    case 'lamp':
      // A stage spotlight on its stand: a lens in a dark hood.
      r(g, 'rgba(0,0,0,0.3)', px + 4, py + 13, 9, 3)
      r(g, ink, px + 7, py + 7, 3, 8)
      r(g, '#8a7ab8', px + 8, py + 8, 1, 6)
      r(g, ink, px + 3, py + 1, 10, 7)
      r(g, '#443f72', px + 4, py + 2, 8, 5)
      r(g, '#fff4c0', px + 5, py + 3, 6, 3)
      r(g, '#ffd23f', px + 6, py + 4, 4, 1)
      break
    case 'lens':
      r(g, 'rgba(0,0,0,0.3)', px + 2, py + 13, 13, 3)
      r(g, ink, px + 5, py + 11, 7, 4)
      r(g, OW.stone, px + 6, py + 12, 5, 2)
      disc(g, ink, px + 8, py + 7, 6)
      disc(g, '#5fc8e8', px + 8, py + 7, 5)
      disc(g, '#d8f8ff', px + 7, py + 6, 3)
      r(g, '#ffffff', px + 5, py + 4, 2, 1)
      break
    case 'screen': case 'screenT': case 'screenB': {
      // Rerun Estates drive-in movie screen spanning 5 vertical tiles: steel scaffolding + bright cyan/white movie frame.
      r(g, 'rgba(0,0,0,0.32)', px + 2, py, 13, T)
      // Back truss struts
      r(g, ink, px + 11, py, 3, T)
      r(g, '#6a5a8a', px + 12, py, 1, T)
      r(g, ink, px + 9, py + 3, 4, 2); r(g, ink, px + 9, py + 11, 4, 2)
      // Main projection frame
      r(g, ink, px + 2, py, 10, T)
      r(g, '#3c3460', px + 3, py, 8, T)
      r(g, '#a8e8ff', px + 4, py, 5, T)
      r(g, '#ffffff', px + 5, py, 3, T)
      // Subtle cinema scanline / frame horizon accents
      r(g, '#2ff3ff', px + 4, py + 4, 5, 1); r(g, '#6fd8f8', px + 4, py + 11, 5, 1)
      if (kind === 'screenT') {
        r(g, ink, px + 1, py, 13, 4)
        r(g, '#544a7c', px + 2, py + 1, 11, 2)
        r(g, '#ff5fd0', px + 3, py + 1, 8, 1)
        r(g, '#ffd23f', px + 4, py + 2, 6, 1)
      }
      if (kind === 'screenB') {
        r(g, ink, px + 1, py + 12, 13, 4)
        r(g, '#544a7c', px + 2, py + 13, 11, 2)
        r(g, OW.woodL, px + 3, py + 13, 9, 1)
      }
      break
    }
    case 'car': case 'carL': case 'carR': {
      // Rerun Estates station wagon (2 tiles wide, facing east): roof rack, teal body, woodgrain paneling, whitewalls & lights.
      r(g, 'rgba(0,0,0,0.32)', px, py + 12, T, 4)
      const left = kind === 'carL'
      const right = kind === 'carR'
      const x0 = right ? 0 : 1
      const w = left || right ? 15 : 14
      r(g, ink, px + x0, py + 3, w, 10)
      r(g, '#326878', px + x0 + (right ? 0 : 1), py + 4, w - (left || right ? 1 : 2), 8)
      r(g, '#72b0bc', px + x0 + (right ? 0 : 1), py + 4, w - (left || right ? 1 : 2), 2)
      r(g, '#b06440', px + x0 + (right ? 0 : 1), py + 8, w - (left || right ? 1 : 2), 3) // faux woodgrain side trim
      r(g, '#d8905a', px + x0 + (right ? 0 : 1), py + 8, w - (left || right ? 1 : 2), 1)
      if (!right) {
        // Roof rack rail + rear cargo glass + red taillight + rear whitewall wheel
        r(g, '#cfc6ff', px + 4, py + 2, 10, 1)
        r(g, '#9fdcf0', px + 4, py + 5, 10, 3); r(g, '#2a3860', px + 9, py + 5, 1, 3)
        r(g, '#ff3b5c', px + 1, py + 7, 2, 2)
        r(g, ink, px + 3, py + 11, 5, 4); r(g, '#ffffff', px + 4, py + 12, 3, 2); r(g, '#6a628a', px + 5, py + 12, 1, 1)
      }
      if (!left) {
        // Windshield + chrome hood trim + warm headlights + front whitewall wheel
        r(g, '#9fdcf0', px + 1, py + 5, 6, 3); r(g, '#ffffff', px + 2, py + 5, 2, 1)
        r(g, '#ffd23f', px + 13, py + 7, 2, 2); r(g, '#fff8c8', px + 14, py + 7, 1, 1)
        r(g, '#cfc6ff', px + 14, py + 10, 1, 2)
        r(g, ink, px + 8, py + 11, 5, 4); r(g, '#ffffff', px + 9, py + 12, 3, 2); r(g, '#6a628a', px + 10, py + 12, 1, 1)
      }
      break
    }
    case 'van': case 'vanL': case 'vanR': {
      // Boxy TV/camper van (2 tiles wide): tall roof, stripe, windshield.
      r(g, 'rgba(0,0,0,0.3)', px, py + 12, T, 4)
      const left = kind === 'vanL'
      const right = kind === 'vanR'
      const x0 = right ? 0 : 1
      const w = left || right ? 15 : 14
      r(g, ink, px + x0, py + 1, w, 12)
      r(g, '#cfc6ff', px + x0 + (right ? 0 : 1), py + 2, w - (left || right ? 1 : 2), 10)
      r(g, '#ffffff', px + x0 + (right ? 0 : 1), py + 2, w - (left || right ? 1 : 2), 2)
      r(g, '#2ff3ff', px + x0 + (right ? 0 : 1), py + 7, w - (left || right ? 1 : 2), 2)
      if (!right) { r(g, '#2a3860', px + 4, py + 4, 8, 3); r(g, ink, px + 3, py + 12, 4, 3); r(g, '#8f86b8', px + 4, py + 13, 2, 1) }
      if (!left) { r(g, '#7ce4ff', px + 8, py + 3, 5, 4); r(g, '#ffd23f', px + 13, py + 9, 2, 2); r(g, ink, px + 9, py + 12, 4, 3); r(g, '#8f86b8', px + 10, py + 13, 2, 1) }
      break
    }
    case 'hay':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 12, 14, 4)
      r(g, ink, px + 2, py + 4, 12, 10)
      r(g, '#c89c46', px + 3, py + 5, 10, 8)
      r(g, '#e8c468', px + 3, py + 5, 10, 3)
      r(g, '#fff1b0', px + 4, py + 6, 4, 1)
      r(g, '#8a6424', px + 5, py + 5, 1, 8); r(g, '#8a6424', px + 10, py + 5, 1, 8)
      r(g, '#8a6424', px + 3, py + 11, 10, 2)
      break
    case 'cart': case 'cartFull':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 14, 3)
      if (kind === 'cartFull') {
        r(g, ink, px + 3, py + 2, 10, 5)
        r(g, '#2ff3ff', px + 4, py + 3, 8, 4)
        r(g, '#b4fbff', px + 5, py + 3, 3, 2)
        r(g, '#ffffff', px + 9, py + 4, 2, 1)
      }
      r(g, ink, px + 2, py + 5, 12, 7)
      r(g, '#6f6aa0', px + 3, py + 6, 10, 5)
      r(g, '#9690c4', px + 3, py + 6, 10, 1)
      r(g, '#443f72', px + 3, py + 10, 10, 1)
      r(g, ink, px + 3, py + 11, 4, 4); r(g, '#cfc6ff', px + 4, py + 12, 2, 2)
      r(g, ink, px + 9, py + 11, 4, 4); r(g, '#cfc6ff', px + 10, py + 12, 2, 2)
      break
    case 'mower':
      r(g, 'rgba(0,0,0,0.3)', px + 2, py + 13, 12, 3)
      r(g, ink, px + 3, py + 1, 2, 8); r(g, '#cfc6ff', px + 4, py + 2, 1, 6)
      r(g, ink, px + 2, py + 1, 5, 2)
      r(g, ink, px + 4, py + 7, 10, 6)
      r(g, '#d83a5a', px + 5, py + 8, 8, 4)
      r(g, '#ff7a90', px + 5, py + 8, 8, 1)
      r(g, ink, px + 4, py + 12, 3, 3); r(g, ink, px + 11, py + 12, 3, 3)
      break
    case 'bike':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 14, 3)
      disc(g, ink, px + 4, py + 11, 3); disc(g, '#cfc6ff', px + 4, py + 11, 2); r(g, ink, px + 4, py + 11, 1, 1)
      disc(g, ink, px + 12, py + 11, 3); disc(g, '#cfc6ff', px + 12, py + 11, 2); r(g, ink, px + 12, py + 11, 1, 1)
      r(g, '#ff5fd0', px + 4, py + 8, 8, 1); r(g, '#ff5fd0', px + 6, py + 5, 2, 4); r(g, '#ff5fd0', px + 10, py + 5, 2, 5)
      r(g, ink, px + 5, py + 4, 4, 2); r(g, '#cfc6ff', px + 10, py + 4, 4, 1)
      break
    case 'churns':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 14, 3)
      for (const ox of [2, 8]) {
        r(g, ink, ox + px + 1, py + 4, 4, 2)
        r(g, ink, ox + px, py + 6, 6, 8)
        r(g, '#8f86b8', ox + px + 1, py + 7, 4, 6)
        r(g, '#e4e8f8', ox + px + 1, py + 5, 2, 8)
        r(g, '#5a5285', ox + px + 1, py + 10, 4, 1)
      }
      break
    case 'netrack':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 14, 3)
      r(g, ink, px + 2, py + 2, 2, 12); r(g, ink, px + 12, py + 2, 2, 12)
      r(g, ink, px + 1, py + 2, 14, 2); r(g, OW.woodL, px + 2, py + 3, 12, 1)
      r(g, '#3f7884', px + 4, py + 4, 8, 8)
      for (let y = 5; y < 12; y += 2) for (let x = 4; x < 12; x += 2) r(g, '#7cc8d0', px + x + (y % 4 ? 0 : 1), py + y, 1, 1)
      break
    case 'mill':
      r(g, 'rgba(0,0,0,0.3)', px + 3, py + 13, 10, 3)
      r(g, ink, px + 5, py + 6, 6, 9); r(g, OW.wood, px + 6, py + 7, 4, 7); r(g, OW.woodL, px + 6, py + 7, 2, 7)
      // Crossed windmill sails.
      for (let i = -5; i <= 5; i++) {
        r(g, ink, px + 7 + i, py + 5 + i, 3, 2); r(g, '#e8e0f4', px + 8 + i, py + 5 + i, 1, 1)
        r(g, ink, px + 7 + i, py + 5 - i, 3, 2); r(g, '#e8e0f4', px + 8 + i, py + 5 - i, 1, 1)
      }
      r(g, '#ffd23f', px + 7, py + 5, 2, 2)
      break
    case 'flamingo':
      r(g, 'rgba(0,0,0,0.3)', px + 5, py + 13, 7, 3)
      r(g, '#8f86b8', px + 7, py + 9, 1, 6); r(g, '#8f86b8', px + 9, py + 10, 1, 4)
      r(g, ink, px + 4, py + 5, 8, 5); r(g, '#ff5fd0', px + 5, py + 6, 6, 3); r(g, '#ff8ae0', px + 5, py + 6, 4, 1)
      r(g, ink, px + 9, py + 1, 3, 5); r(g, '#ff5fd0', px + 10, py + 2, 1, 4)
      r(g, '#ff8ae0', px + 10, py + 1, 3, 2); r(g, ink, px + 12, py + 2, 2, 1)
      break
    case 'mailbox':
      r(g, 'rgba(0,0,0,0.3)', px + 5, py + 13, 7, 3)
      r(g, ink, px + 7, py + 7, 3, 8); r(g, OW.woodL, px + 8, py + 8, 1, 6)
      r(g, ink, px + 3, py + 2, 10, 6); r(g, '#7a8aa8', px + 4, py + 3, 8, 4); r(g, '#cfc6ff', px + 4, py + 3, 8, 1)
      r(g, '#ff3b5c', px + 11, py + 1, 2, 3)
      break
    case 'waystone':
      r(g, 'rgba(0,0,0,0.3)', px + 3, py + 13, 10, 3)
      r(g, ink, px + 4, py + 2, 8, 13); r(g, ink, px + 5, py + 1, 6, 1)
      r(g, OW.stone, px + 5, py + 3, 6, 11); r(g, OW.stoneL, px + 5, py + 2, 2, 11)
      r(g, '#2ff3ff', px + 7, py + 5, 2, 1); r(g, '#2ff3ff', px + 8, py + 6, 1, 4); r(g, '#2ff3ff', px + 7, py + 8, 2, 1)
      break
    case 'sofa': case 'sofaL': case 'sofaR': {
      r(g, 'rgba(0,0,0,0.3)', px, py + 12, T, 4)
      const left = kind === 'sofaL'
      const right = kind === 'sofaR'
      const x0 = right ? 0 : 1
      const w = left || right ? 15 : 14
      r(g, ink, px + x0, py + 3, w, 11)
      r(g, '#6a2e62', px + x0 + (right ? 0 : 1), py + 4, w - (left || right ? 1 : 2), 4)
      r(g, '#9a4488', px + x0 + (right ? 0 : 1), py + 8, w - (left || right ? 1 : 2), 5)
      r(g, '#c86ab8', px + x0 + (right ? 0 : 1), py + 8, w - (left || right ? 1 : 2), 1)
      if (!right) r(g, '#4a1c44', px + 1, py + 5, 3, 8)
      if (!left) r(g, '#4a1c44', px + 12, py + 5, 3, 8)
      break
    }
    case 'bench': case 'benchL': case 'benchR': {
      r(g, 'rgba(0,0,0,0.3)', px, py + 13, T, 3)
      const left = kind === 'benchL'
      const right = kind === 'benchR'
      const x0 = right ? 0 : 1
      const w = left || right ? 15 : 14
      r(g, ink, px + x0, py + 5, w, 7)
      r(g, OW.woodL, px + x0 + (right ? 0 : 1), py + 6, w - (left || right ? 1 : 2), 2)
      r(g, OW.wood, px + x0 + (right ? 0 : 1), py + 9, w - (left || right ? 1 : 2), 2)
      if (!right) r(g, ink, px + 2, py + 11, 2, 4)
      if (!left) r(g, ink, px + 12, py + 11, 2, 4)
      break
    }
    case 'shelf':
      r(g, 'rgba(0,0,0,0.3)', px + 2, py + 13, 12, 3)
      r(g, ink, px + 2, py + 1, 12, 14)
      r(g, OW.woodD, px + 3, py + 2, 10, 12)
      for (const y of [3, 7, 11]) {
        r(g, '#ff5fd0', px + 4, py + y, 2, 3); r(g, '#2ff3ff', px + 6, py + y, 2, 3)
        r(g, '#ffd23f', px + 8, py + y, 2, 3); r(g, '#b6ff4a', px + 10, py + y, 2, 3)
        r(g, OW.woodL, px + 3, py + y + 2, 10, 1)
      }
      break
    case 'potted':
      r(g, 'rgba(0,0,0,0.3)', px + 4, py + 13, 8, 3)
      r(g, ink, px + 5, py + 9, 6, 6); r(g, '#b0543a', px + 6, py + 10, 4, 4); r(g, '#e07a4e', px + 6, py + 10, 4, 1)
      disc(g, ink, px + 8, py + 6, 5); disc(g, OW.bush, px + 8, py + 6, 4); disc(g, OW.bushL, px + 7, py + 5, 2)
      break
    case 'table':
      r(g, 'rgba(0,0,0,0.3)', px + 1, py + 13, 14, 3)
      r(g, ink, px + 2, py + 4, 12, 8); r(g, OW.wood, px + 3, py + 5, 10, 6); r(g, OW.woodL, px + 3, py + 5, 10, 1)
      r(g, ink, px + 3, py + 11, 2, 4); r(g, ink, px + 11, py + 11, 2, 4)
      // Vinyl sleeves on the table.
      r(g, '#ff5fd0', px + 4, py + 6, 4, 4); r(g, ink, px + 5, py + 7, 2, 2)
      r(g, '#2ff3ff', px + 9, py + 7, 3, 3)
      break
  }
}

interface SignLetterEntry { lm: IsoLandmark; letter: string; flag: string }
type LandmarkOverlayKind = 'tower' | 'pyramid' | 'spire' | 'ribs' | 'ribsSmall' | 'seterHut' | 'seterByre' | 'bathhouse' | 'raincheck'
interface LandmarkTopEntry { lm: IsoLandmark; kind: LandmarkOverlayKind; c?: NonNullable<IsoLandmark['cover']> }
const signLetterCache = new WeakMap<MapDef, SignLetterEntry[]>()
const landmarkTopCache = new WeakMap<MapDef, LandmarkTopEntry[]>()

function signLetterEntries(def: MapDef): SignLetterEntry[] {
  let out = signLetterCache.get(def)
  if (!out) {
    out = []
    for (const lm of def.isoLandmarks ?? []) {
      const m = /^quarry_letter_([a-z])_off$/.exec(lm.art)
      if (m && lm.lit) out.push({ lm, letter: m[1]!.toUpperCase(), flag: lm.lit.flag })
    }
    signLetterCache.set(def, out)
  }
  return out
}

function landmarkTopEntries(def: MapDef): LandmarkTopEntry[] {
  let out = landmarkTopCache.get(def)
  if (!out) {
    out = []
    for (const lm of def.isoLandmarks ?? []) {
      if (lm.art === 'fogstage_raincheck') { out.push({ lm, kind: 'raincheck' }); continue }
      const c = lm.cover
      if (!c) continue
      const kind: LandmarkOverlayKind | null =
        lm.art === 'fjord_lighthouse' ? 'tower'
        : lm.art === 'stillsand_pyramid' ? 'pyramid'
        : lm.art === 'fjord_church' ? 'spire'
        : lm.art === 'stillsand_ribs' ? 'ribs'
        : lm.art === 'stillsand_ribs_small' ? 'ribsSmall'
        : lm.art === 'seter_hut' ? 'seterHut'
        : lm.art === 'seter_byre' ? 'seterByre'
        : lm.art === 'sporelight_bathhouse' ? 'bathhouse'
        : null
      if (kind) out.push({ lm, kind, c })
    }
    landmarkTopCache.set(def, out)
  }
  return out
}

function drawTri(g: G, x: number, base: number, half: number, h: number, c: string, edge: string) {
  for (let i = 0; i < h; i++) {
    const w = Math.round(half * (1 - i / h))
    r(g, edge, x - w - 1, base - i, 1, 1)
    r(g, edge, x + w, base - i, 1, 1)
    r(g, c, x - w, base - i, w * 2, 1)
  }
}

/**
 * Queue bespoke handcrafted 8-bit classic landmarks (Yule Fjord stave church & lighthouse, Stillsand gold pyramid
 * & bleached ribcage arches, Seter Fell turf-roofed seter huts & byres, Sporelight steam bathhouse, Fogstage
 * moored RAINCHECK blimp, and Lumenby's hill sign letters) into the entity depth-sort list.
 */
export function queueEightOverlays(g: G, s: GameState, def: MapDef, cx: number, cy: number, time: number, reduced: boolean, items: Item[]) {
  const tm = reduced ? 0 : time
  const cw = g.canvas.width
  const ch = g.canvas.height
  const ink = '#140a22'
  for (const { lm, letter, flag } of signLetterEntries(def)) {
    const x = Math.round(lm.x * T - cx)
    const y = Math.round(lm.y * T - cy)
    if (x < -16 || y < -24 || x > cw + 16 || y > ch + 24) continue
    const on = !!s.flags[flag]
    items.push({
      x: lm.x,
      y: lm.y,
      tile: true,
      draw: () => {
        r(g, 'rgba(0,0,0,0.3)', x - 7, y - 1, 15, 3)
        r(g, ink, x - 5, y - 5, 2, 5)
        r(g, ink, x + 3, y - 5, 2, 5)
        r(g, ink, x - 8, y - 22, 16, 18)
        r(g, on ? '#ff2fa0' : '#3a2f66', x - 7, y - 21, 14, 16)
        r(g, on ? '#ff8ae0' : '#4f4488', x - 7, y - 21, 14, 1)
        g.save()
        g.translate(x - 5, y - 19)
        g.scale(2, 2)
        drawText(g, letter, 0, 0, on ? '#fff4ff' : '#7a6cb8')
        g.restore()
        if (on) {
          g.fillStyle = `rgba(255,47,160,${0.14 + 0.06 * Math.sin(tm * 3 + lm.x)})`
          g.fillRect(x - 11, y - 26, 22, 26)
        }
      },
    })
  }
  for (const { lm, kind, c } of landmarkTopEntries(def)) {
    if (kind === 'raincheck') {
      // Fogstage moored RAINCHECK blimp + suspended gondola hovering above its pier.
      const x = Math.round(lm.x * T - cx)
      const baseY = Math.round(lm.y * T - cy)
      if (x < -80 || x > cw + 80 || baseY < -70 || baseY > ch + 70) continue
      const bob = Math.round(Math.sin(tm * 1.4) * 2)
      items.push({
        x: lm.x,
        y: lm.y + 0.4,
        tile: true,
        draw: () => {
          const y = baseY - 22 + bob
          // Shadow on the fogstage deck below
          r(g, 'rgba(0,0,0,0.22)', x - 20, baseY - 3, 40, 6)
          // Mooring lines down to the pier
          r(g, '#54467c', x - 14, y + 6, 1, 18 - bob)
          r(g, '#54467c', x + 13, y + 6, 1, 18 - bob)
          // Tail fins
          r(g, ink, x - 28, y - 12, 8, 12)
          r(g, '#7c326c', x - 27, y - 11, 6, 10)
          r(g, '#ff5fd0', x - 27, y - 11, 6, 2)
          // Cigar-shaped dirigible envelope
          for (let dy = -9; dy <= 9; dy++) {
            const hw = Math.round(24 * Math.sqrt(Math.max(0, 1 - (dy / 9.5) ** 2)))
            r(g, ink, x - hw - 1, y + dy, hw * 2 + 2, 1)
            const col = dy < -5 ? '#dcd2f0' : dy < 0 ? '#a898c8' : dy < 5 ? '#7a6898' : '#524472'
            r(g, col, x - hw, y + dy, hw * 2, 1)
          }
          // Neon hull stripe (pink + cyan)
          r(g, '#ff5fd0', x - 21, y - 1, 42, 2)
          r(g, '#2ff3ff', x - 19, y + 1, 38, 1)
          // Highlight sheen
          r(g, '#ffffff', x - 12, y - 7, 16, 1)
          // Gondola cables + suspended brass/glass cabin with glowing gold portholes
          r(g, ink, x - 7, y + 9, 1, 4); r(g, ink, x + 6, y + 9, 1, 4)
          r(g, ink, x - 10, y + 12, 20, 8)
          r(g, '#4a3868', x - 9, y + 13, 18, 6)
          r(g, '#8a6c44', x - 9, y + 17, 18, 2)
          for (const px0 of [-6, -1, 4]) { r(g, '#ffd23f', x + px0, y + 14, 3, 2); r(g, '#fff8c8', x + px0, y + 14, 1, 1) }
        },
      })
      continue
    }
    if (!c) continue
    const x = Math.round((c.x + c.w / 2) * T - cx)
    const top = Math.round(c.y * T - cy)
    if (x < -100 || x > cw + 100 || top < -90 || top > ch + 90) continue
    const sortY = kind === 'ribs' || kind === 'ribsSmall' ? c.y + c.h - 0.5 : c.y + 0.6
    items.push({
      x: c.x + c.w / 2,
      y: sortY,
      tile: true,
      draw: () => {
        if (kind === 'tower') {
          // Yule Fjord lighthouse: red-and-cream striped tapered tower, gallery rail, rotating warm gold lantern room.
          for (let i = 0; i < 46; i++) {
            const w = 8 - Math.floor(i / 14)
            const red = Math.floor(i / 7) % 2 === 0
            r(g, ink, x - w - 1, top + 6 - i, w * 2 + 2, 1)
            r(g, red ? '#d83a5a' : '#f4eef8', x - w, top + 6 - i, w + 1, 1)
            r(g, red ? '#9e2444' : '#c2b8dc', x + 1, top + 6 - i, w - 1, 1)
          }
          // Stone plinth & warm lantern doorway at base
          r(g, ink, x - 9, top + 1, 18, 7)
          r(g, '#5a5080', x - 8, top + 2, 16, 5)
          r(g, ink, x - 3, top + 2, 6, 5); r(g, '#ffd23f', x - 2, top + 3, 4, 3)
          // Iron gallery deck & balustrade
          r(g, ink, x - 10, top - 40, 20, 4)
          r(g, '#6a5e94', x - 9, top - 39, 18, 2)
          for (let rx = -8; rx <= 8; rx += 4) r(g, '#c2b8dc', x + rx, top - 42, 1, 2)
          // Rotating gold lantern room
          r(g, ink, x - 7, top - 48, 14, 8)
          r(g, '#ffd23f', x - 6, top - 47, 12, 6)
          const sweep = Math.round(Math.sin(tm * 2.1) * 4)
          r(g, '#fff8c8', x - 2 + sweep, top - 46, 4, 4)
          r(g, '#2ff3ff', x - 6, top - 47, 1, 6); r(g, '#2ff3ff', x + 5, top - 47, 1, 6)
          // Domed red cupola + gold finial
          drawTri(g, x, top - 49, 8, 8, '#9e2444', ink)
          r(g, '#ffd23f', x, top - 59, 1, 3)
          // Rotating golden-cyan lantern sweep glow
          g.fillStyle = `rgba(255,210,63,${0.14 + 0.06 * Math.sin(tm * 2.1)})`
          g.fillRect(x - 24 + sweep * 2, top - 50, 48, 11)
        } else if (kind === 'pyramid') {
          // Stillsand gold pyramid: 6 stepped sunlit sandstone tiers, dark temple portal & gleaming gold capstone.
          const half = Math.round((c.w * T) / 2)
          const h = 62
          const base = top + 12
          drawTri(g, x, base, half, h, '#9e6c38', ink)
          // Sunlit west facet
          for (let i = 0; i < h; i++) {
            const w = Math.round(half * (1 - i / h))
            const litW = Math.max(1, Math.round(w * 1.15))
            r(g, i % 10 < 2 ? '#f4d87c' : '#e0b454', x - w, base - i, litW, 1)
          }
          // Stepped masonry courses
          for (let step = 1; step < 6; step++) {
            const sy = base - step * 10
            const sw = Math.round(half * (1 - (step * 10) / h))
            r(g, '#6a4424', x - sw, sy, sw * 2, 1)
            r(g, '#f8e294', x - sw, sy - 1, Math.round(sw * 1.1), 1)
          }
          // Gleaming gold capstone (top 12px) + glint
          drawTri(g, x, base - (h - 13), Math.round(half * 0.22), 13, '#ffd23f', ink)
          drawTri(g, x - 2, base - (h - 13), Math.round(half * 0.12), 11, '#fff8c8', '#ffd23f')
          // Recessed temple stairway & lintel at base
          r(g, ink, x - 8, base - 10, 16, 11)
          r(g, '#52341c', x - 7, base - 9, 14, 9)
          r(g, '#ffd23f', x - 7, base - 9, 14, 1)
          r(g, '#241432', x - 4, base - 7, 8, 7)
        } else if (kind === 'spire') {
          // Yule Fjord Borgund-style Norwegian stave church: tiered dark-timber roofs, dragon finials & warm lantern door.
          const base = top + 10
          // Lower nave walls + warm gold lantern porch door
          r(g, ink, x - 18, base - 10, 36, 14)
          r(g, '#32264e', x - 17, base - 9, 34, 12)
          r(g, '#4a3a70', x - 16, base - 9, 4, 12); r(g, '#4a3a70', x + 12, base - 9, 4, 12)
          r(g, ink, x - 5, base - 7, 10, 10)
          r(g, '#ffd23f', x - 4, base - 6, 8, 8)
          r(g, '#fff8c8', x - 2, base - 5, 4, 5)
          // Tier 1 wide pitched timber roof + curled dragon gable finials
          drawTri(g, x, base - 10, 22, 16, '#261e44', ink)
          for (let sy = 4; sy < 15; sy += 4) r(g, '#443670', x - (22 - sy), base - 10 - sy, (22 - sy) * 2, 1)
          r(g, '#ffd23f', x - 24, base - 12, 3, 2); r(g, '#ffd23f', x + 21, base - 12, 3, 2)
          // Tier 2 upper stave roof + dragon finials
          drawTri(g, x, base - 23, 15, 16, '#34285a', ink)
          for (let sy = 4; sy < 14; sy += 4) r(g, '#5a4a8a', x - (15 - sy), base - 23 - sy, (15 - sy) * 2, 1)
          r(g, '#ffd23f', x - 17, base - 25, 3, 2); r(g, '#ffd23f', x + 14, base - 25, 3, 2)
          // Tier 3 ridge turret + gold cross spire
          drawTri(g, x, base - 36, 8, 14, '#4a3c7c', ink)
          r(g, '#ffd23f', x, base - 55, 1, 7)
          r(g, '#ffd23f', x - 3, base - 53, 7, 1)
        } else if (kind === 'ribs' || kind === 'ribsSmall') {
          // Stillsand bleached ivory ribcage arch curving over the sand corridor.
          const big = kind === 'ribs'
          const span = Math.round((c.h * T) / 2)
          const midY = Math.round((c.y + c.h / 2) * T - cy)
          const archH = big ? 26 : 19
          for (let k = -1; k <= 1; k += 2) {
            for (let t = 0; t <= 16; t++) {
              const p = t / 16
              const ry = midY + k * Math.round(span * (1 - p * 0.85))
              const rx = x + Math.round(Math.sin(p * Math.PI * 0.5) * (big ? 5 : 3)) * k
              const lift = Math.round(Math.sin(p * Math.PI * 0.65) * archH)
              const bw = Math.max(2, Math.round((big ? 5 : 4) * (1 - p * 0.45)))
              r(g, ink, rx - bw, ry - lift - 1, bw * 2, 4)
              r(g, '#ece2d0', rx - bw + 1, ry - lift, bw * 2 - 2, 2)
              r(g, '#b8a090', rx - bw + 1, ry - lift + 2, bw * 2 - 2, 1)
            }
          }
        } else if (kind === 'seterHut' || kind === 'seterByre') {
          // Seter Fell Norwegian turf-roofed seter hut / byre: red-brown timber walls, mossy sod roof & drifting smoke.
          const wide = kind === 'seterByre' ? 22 : 18
          const base = top + 14
          // Timber log wall + corner notches
          r(g, ink, x - wide, base - 10, wide * 2, 14)
          r(g, '#7c2c24', x - wide + 1, base - 9, wide * 2 - 2, 12)
          for (let ly = -7; ly <= 1; ly += 3) r(g, '#581c18', x - wide + 1, base + ly, wide * 2 - 2, 1)
          r(g, '#9c3e32', x - wide + 1, base - 9, 2, 12); r(g, '#9c3e32', x + wide - 3, base - 9, 2, 12)
          // Door + warm glowing amber hearth window
          r(g, ink, x - 4, base - 6, 8, 10); r(g, '#441a18', x - 3, base - 5, 6, 8)
          if (kind === 'seterHut') {
            r(g, ink, x + 7, base - 6, 6, 6); r(g, '#ffd23f', x + 8, base - 5, 4, 4); r(g, '#fff8c8', x + 8, base - 5, 2, 2)
            r(g, ink, x - 13, base - 6, 6, 6); r(g, '#ffd23f', x - 12, base - 5, 4, 4)
          }
          // Lush mossy green turf roof + heather/buttercup roof flowers
          drawTri(g, x, base - 9, wide + 3, 14, '#4c7e3a', ink)
          drawTri(g, x - 2, base - 10, wide, 11, '#6ca248', '#4c7e3a')
          r(g, '#90c458', x - wide + 4, base - 14, wide - 2, 2)
          r(g, '#ffd23f', x - 8, base - 13, 2, 1); r(g, '#e08ac8', x + 5, base - 15, 2, 1); r(g, '#ffd23f', x + 10, base - 12, 2, 1)
          // Stone chimney + gentle animated pixel smoke wisps on seter huts
          if (kind === 'seterHut') {
            r(g, ink, x + 6, base - 27, 6, 9); r(g, '#7c789c', x + 7, base - 26, 4, 7); r(g, '#a8a4c4', x + 7, base - 26, 2, 7)
            for (let k = 0; k < 3; k++) {
              const p = ((tm * 0.45 + k / 3) % 1)
              const sx = x + 9 + Math.round(Math.sin(p * 5 + k) * 2 + p * 5)
              const sy = base - 29 - Math.round(p * 12)
              g.fillStyle = `rgba(224,218,242,${(1 - p) * 0.65})`
              g.fillRect(sx, sy, p > 0.5 ? 4 : 3, 2)
            }
          }
        } else if (kind === 'bathhouse') {
          // Sporelight cedar-timber steam bathhouse: tiled gable roof, glowing teal/magenta lantern awning & rising steam.
          const base = top + 14
          r(g, ink, x - 20, base - 10, 40, 14)
          r(g, '#6a4434', x - 19, base - 9, 38, 12)
          r(g, '#8a5a44', x - 19, base - 9, 38, 2)
          // Warm cedar doorway + steamy window glow
          r(g, ink, x - 5, base - 6, 10, 10); r(g, '#ffd23f', x - 4, base - 5, 8, 8); r(g, '#fff8c8', x - 2, base - 4, 4, 4)
          // Indigo-violet tiled gable roof
          drawTri(g, x, base - 10, 23, 15, '#3a2c6e', ink)
          for (let sy = 4; sy < 14; sy += 4) r(g, '#5a489a', x - (22 - sy), base - 10 - sy, (22 - sy) * 2, 1)
          r(g, '#6ff6ff', x - 3, base - 25, 6, 2)
          // Hanging bioluminescent teal & magenta paper lanterns along the awning
          for (const [lx, lc] of [[-15, '#6ff6ff'], [-9, '#ff5fd0'], [9, '#ff5fd0'], [15, '#6ff6ff']] as const) {
            r(g, ink, x + lx - 1, base - 9, 4, 5)
            r(g, lc, x + lx, base - 8, 2, 3)
            r(g, '#ffffff', x + lx, base - 8, 1, 1)
          }
          // Rising pixel steam clouds above the bathhouse vent
          for (let k = 0; k < 4; k++) {
            const p = ((tm * 0.55 + k * 0.25) % 1)
            const sx = x - 8 + k * 5 + Math.round(Math.sin(p * 6 + k) * 2)
            const sy = base - 26 - Math.round(p * 14)
            g.fillStyle = `rgba(180,251,255,${(1 - p) * 0.65})`
            g.fillRect(sx, sy, p > 0.5 ? 5 : 3, 3)
          }
        }
      },
    })
  }
}

/** A tiki torch on the beach: a bamboo pole with two bindings; the flame is live. */
function tikiPost(g: G, px: number, py: number) {
  r(g, 'rgba(0,0,0,0.3)', px + 5, py + 13, 7, 3)
  r(g, '#140a22', px + 6, py + 3, 4, 13)
  r(g, '#b0843a', px + 7, py + 4, 2, 11)
  r(g, '#e0b060', px + 7, py + 4, 1, 11)
  r(g, '#5b2a1c', px + 6, py + 7, 4, 1)
  r(g, '#5b2a1c', px + 6, py + 11, 4, 1)
  // The cup the flame sits in.
  r(g, '#140a22', px + 5, py + 1, 6, 4)
  r(g, '#8e5566', px + 6, py + 2, 4, 2)
}

function lampPost(g: G, px: number, py: number, kind: MapKind) {
  if (kind === 'dungeon') {
    // Brazier bowl; the flame is live
    r(g, 'rgba(0,0,0,0.35)', px + 3, py + 12, 11, 4)
    r(g, DG.faceD, px + 4, py + 9, 8, 6)
    r(g, DG.faceL, px + 3, py + 8, 10, 2)
    r(g, DG.face, px + 6, py + 11, 4, 4)
    return
  }
  r(g, 'rgba(0,0,0,0.3)', px + 5, py + 13, 7, 3)
  r(g, '#140a22', px + 7, py + 5, 2, 10)
  r(g, '#3a2a5a', px + 7, py + 5, 1, 10)
  r(g, '#140a22', px + 5, py + 14, 6, 2)
}

function counter(g: G, px: number, py: number, at: At) {
  r(g, IN.wall, px, py + 4, T, 12)
  r(g, '#6e3d4e', px, py + 2, T, 5)
  r(g, '#8e5566', px, py + 2, T, 1)
  r(g, '#2a1426', px, py + 7, T, 1)
  if (at(-1, 0) !== 'n') r(g, '#2a1426', px, py + 2, 1, 14)
  if (at(1, 0) !== 'n') r(g, '#2a1426', px + T - 1, py + 2, 1, 14)
}

/** The bar's back shelf: two planks of bottles in every colour of the room. */
function backBar(g: G, px: number, py: number, tx: number, ty: number) {
  const cols = ['#ff2fa0', '#2ff3ff', '#ffd23f', '#b6ff4a', '#9a4ff0', '#ff8a3d']
  r(g, '#1a0e26', px, py, T, T)
  r(g, '#2a1426', px, py, T, 1)
  for (const [top, plank] of [[2, 7], [9, 14]] as const) {
    for (let i = 0; i < 3; i++) {
      const bx = px + 1 + i * 5
      const c = cols[Math.floor(hash2(tx * 3 + i, ty, top) * cols.length)]!
      r(g, c, bx, py + top + 2, 3, 4)
      r(g, c, bx + 1, py + top, 1, 2)
      r(g, '#fff4ff', bx, py + top + 2, 1, 2)
    }
    r(g, '#6e3d4e', px, py + plank, T, 1)
    r(g, '#8e5566', px, py + plank, T, 1)
  }
  r(g, '#2a1426', px, py + 15, T, 1)
}

function machine(kind: MapKind, g: G, px: number, py: number) {
  if (kind !== 'interior') return
  // Arcade cabinet
  r(g, '#0b0616', px + 1, py, 14, 16)
  r(g, '#3b2b62', px + 2, py + 1, 12, 15)
  r(g, '#12081e', px + 3, py + 3, 10, 7)
  r(g, '#ff2fa0', px + 2, py + 1, 12, 1)
  r(g, '#271c46', px + 2, py + 11, 12, 3)
  r(g, '#ff3b5c', px + 5, py + 12, 2, 1)
  r(g, '#2ff3ff', px + 9, py + 12, 2, 1)
}

function lockedDoor(g: G, px: number, py: number, big: boolean) {
  r(g, '#0b0616', px, py, T, T)
  r(g, big ? '#6a3a1a' : '#3a2f70', px + 1, py + 1, 14, 15)
  r(g, big ? '#c4861c' : '#5a4a9a', px + 1, py + 1, 14, 2)
  r(g, big ? '#c4861c' : '#5a4a9a', px + 1, py + 8, 14, 1)
  r(g, big ? '#ffd23f' : '#ffd23f', px + 6, py + 5, 4, 5)
  r(g, '#0b0616', px + 7, py + 6, 2, 2)
  r(g, '#0b0616', px + 7, py + 8, 1, 2)
  if (big) { r(g, '#ff2fa0', px + 7, py + 11, 2, 2); r(g, '#ffd23f', px + 1, py + 14, 14, 1) }
}

function spikes(g: G, px: number, py: number) {
  r(g, '#1c1636', px + 1, py + 1, 14, 14)
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    const sx = px + 2 + x * 5
    const sy = py + 2 + y * 5
    r(g, '#8f86b8', sx + 1, sy, 1, 1)
    r(g, '#cfc6ff', sx, sy + 1, 3, 2)
    r(g, '#5a5285', sx, sy + 3, 3, 1)
  }
}

function plateBase(g: G, px: number, py: number) {
  r(g, '#1a1535', px + 2, py + 2, 12, 12)
  r(g, '#4a3d88', px + 3, py + 3, 10, 10)
  r(g, '#2b2553', px + 4, py + 4, 8, 8)
}

/** The floor a lumen tube is laid in: the open ground beside it that is no tube (sand on a square, grass in a field). */
function floorNear(m: MapState, tx: number, ty: number): TileChar {
  const seen = new Map<TileChar, number>()
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    const x = tx + dx
    const y = ty + dy
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue
    const f = m.tiles[y * m.w + x]!
    if (TUBE_TILES.has(f) || TILE_INFO[f]?.solid || f === '~' || f === 'O') continue
    seen.set(f, (seen.get(f) ?? 0) + 1)
  }
  let best: TileChar = '.'
  let n = 0
  for (const [f, k] of seen) if (k > n) { best = f; n = k }
  return best
}

function paintObject(kind: MapKind, g: G, t: TileChar, px: number, py: number, tx: number, ty: number, at: At, marquee: boolean, bare: boolean, look?: string) {
  if (paintTerrainTile(kind, g, t, px, py, tx, ty, at, 'objects', () => grass(g, px, py, tx, ty, at))) return
  // A lumen tube on raised ground stands with it (the isometric view caps its column with this): earth, the tube.
  if (isTube(t) && terrainRaised(tx, ty)) {
    paintTerrainTile(kind, g, 'д', px, py, tx, ty, at, 'objects', () => grass(g, px, py, tx, ty, at))
    drawTube(g, px, py, t)
    return
  }
  if (paintPuzzleObject(g, t, px, py)) return
  if (paintNewObject(look, g, t, px, py, tx, ty)) return
  if (look === 'lab' && paintLabObject(g, t, px, py, tx, ty, at)) return
  switch (t) {
    case 'T': tree(g, px, py, tx, ty, at); break
    case '*': bush(g, px, py, tx, ty); break
    case ';': tallGrass(g, px, py, tx, ty); break
    case ':': if (kind === 'overworld') flowers(g, px, py, tx, ty); else { r(g, DG.moss, px + 4, py + 6, 2, 1); r(g, DG.moss, px + 9, py + 10, 2, 1); r(g, '#1f7a6e', px + 3, py + 7, 4, 1) } break
    case '#': case '%': cliff(kind, g, t, px, py, tx, ty, at); break
    case '^':
      cliff(kind, g, t, px, py, tx, ty, at)
      if (!isWall(at(0, 1))) picture(g, px, py, tx, ty)
      break
    case '[': bookshelf(g, px, py, tx, ty, at); break
    case '(': sofa(g, px, py, tx, ty, at); break
    case 'w': desk(g, px, py, tx, ty, at); break
    case 'Y': plant(g, px, py, tx, ty); break
    case 'i': stool(g, px, py); break
    case '=':
      r(g, OW.woodD, px, py + 2, T, 12)
      for (let i = 0; i < T; i += 4) { r(g, OW.wood, px + i, py + 3, 3, 10); r(g, OW.woodL, px + i, py + 3, 3, 1) }
      r(g, OW.woodL, px, py + 1, T, 1); r(g, OW.woodL, px, py + 14, T, 1)
      r(g, '#140a22', px, py + 15, T, 1)
      break
    case 'o': g.drawImage(sprite('pot'), px, py); break
    case 'ô': g.drawImage(sprite('pot_hollow'), px, py); break
    case 'r': g.drawImage(sprite('rock'), px, py); break
    case 'R': boulder(g, px, py); break
    case 't': if (kind === 'overworld' && onSand(at)) tikiPost(g, px, py); else lampPost(g, px, py, kind); break
    case 'S': sign(g, px, py, kind, marquee); break
    case 'G': grave(g, px, py); break
    case 'F': fence(g, px, py, at); break
    case '¤': velvetRope(g, px, py, at); break
    case 'H': case 'M':
      if (kind === 'overworld') building(g, t, px, py, tx, ty, at, bare)
      else machine(kind, g, px, py)
      break
    case 'D': if (kind === 'overworld' && isBuilding(at(0, -1))) doorway(kind, g, px, py, at); else if (kind !== 'overworld') doorway(kind, g, px, py, at); break
    case '>': stairs(kind, g, px, py); break
    case 'I': pillar(kind, g, px, py, look); break
    case 'n': counter(g, px, py, at); break
    case 'q': backBar(g, px, py, tx, ty); break
    case 'L': lockedDoor(g, px, py, false); break
    case 'K': lockedDoor(g, px, py, true); break
    case 'x': spikes(g, px, py); break
    case '_': plateBase(g, px, py); break
    // The Magnet's iron (`spritesHeap.ts`: stand-ins).
    case '▣': g.drawImage(sprite('heap_crate'), px, py); break
    case '▤': g.drawImage(sprite('heap_scrap'), px, py); break
    case '▥': g.drawImage(sprite('heap_cart_striped'), px, py); break
    case '▦': g.drawImage(sprite('heap_cart'), px, py); break
    case '▧': g.drawImage(sprite('heap_bolt'), px, py); break
    // A pile of paper clips (the Maximizer's ring): its rim, and along its foot a lit lip over a dark line, so it
    // stands up from the floor.
    case '▩':
      g.drawImage(sprite('clip_pile'), px, py)
      g.fillStyle = '#0b0616'
      g.fillRect(px, py, T, 1); g.fillRect(px, py + T - 1, T, 1); g.fillRect(px, py, 1, T); g.fillRect(px + T - 1, py, 1, T)
      g.fillStyle = '#6a52b8'
      g.fillRect(px + 1, py + T - 3, T - 2, 2)
      break
  }
}

// ---------------------------------------------------------------------------
// The cached layer
// ---------------------------------------------------------------------------

/**
 * Which half of the painting a layer holds. 'all' is the classic picture.
 * 'base' is the ground under everything and 'objects' what stands on it, on
 * a transparent canvas: a view that raises walls and trees needs them apart.
 */
export type LayerPass = 'all' | 'base' | 'objects'

export interface TileLayer {
  mapId: string
  canvas: HTMLCanvasElement
  version: number
  painted: TileChar[]
  pass: LayerPass
  /** Painted for the 8-bit view: a cliff face under a bench (`terrain.ts`). The isometric view's layers stand the heights up themselves. */
  cliffs?: boolean
}

function atFor(m: MapState, tx: number, ty: number, kind: MapKind, near?: Beyond | null): At {
  return (dx, dy) => {
    const x = tx + dx
    const y = ty + dy
    // Past an outdoor map's edge the land goes on (`beyond.ts`): the next map on the grid, or else the sea stays
    // sea and rock stays rock.
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return kind === 'overworld' ? beyondTile(m.tiles, m.w, m.h, x, y, near) : '#'
    return m.tiles[y * m.w + x]!
  }
}

/**
 * Paint tiles of a field that is not a map: `tile` says what is where (the
 * land beyond a map's edge, `beyond.ts`). The tiles (x0, y0)–(x1, y1) for
 * which `want` holds are painted, the tile (ox, oy) at the canvas's origin;
 * objects one tile further out too, so what overhangs reaches in.
 */
export function paintField(kind: MapKind, look: string | undefined, g: G, tile: (x: number, y: number) => TileChar, want: (x: number, y: number) => boolean, x0: number, y0: number, x1: number, y1: number, ox: number, oy: number, pass: LayerPass) {
  setLook(look)
  const at = (tx: number, ty: number): At => (dx, dy) => tile(tx + dx, ty + dy)
  if (pass !== 'objects') for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (want(tx, ty)) paintBase(kind, g, tile(tx, ty), (tx - ox) * T, (ty - oy) * T, tx, ty, at(tx, ty))
  }
  if (pass !== 'base') for (let ty = y0 - 1; ty <= y1 + 1; ty++) for (let tx = x0 - 1; tx <= x1 + 1; tx++) {
    if (want(tx, ty)) paintObject(kind, g, tile(tx, ty), (tx - ox) * T, (ty - oy) * T, tx, ty, at(tx, ty), false, false, look)
  }
}

function paintRegion(world: World, m: MapState, g: G, x0: number, y0: number, x1: number, y1: number, pass: LayerPass = 'all', cliffs = false) {
  const kind = mapInfo(world, m.id).def.kind
  const look = mapInfo(world, m.id).def.look
  const near = atlasBeyond(world, m.id)
  setLook(look)
  // Exits that bring their own sprite (cabinets, board, kiosk, terminals) stand on bare ground.
  const own = exitTiles(world, m.id)
  // Only the arcade's signs are high-score marquees; other rooms get a plain plaque.
  const marquee = m.id === 'arcade'
  // Terrain's heights draw the edges of what stands (`terrain.ts`).
  setTerrainPaint(m, cliffs)
  // Walls behind painted lettering keep their windows dark.
  const cover = decalCover(mapInfo(world, m.id).def, m.w)
  const X0 = Math.max(0, x0)
  const Y0 = Math.max(0, y0)
  const X1 = Math.min(m.w - 1, x1)
  const Y1 = Math.min(m.h - 1, y1)
  g.save()
  g.beginPath()
  g.rect(X0 * T, Y0 * T, (X1 - X0 + 1) * T, (Y1 - Y0 + 1) * T)
  g.clip()
  if (pass !== 'all') g.clearRect(X0 * T, Y0 * T, (X1 - X0 + 1) * T, (Y1 - Y0 + 1) * T)
  if (pass !== 'objects') for (let ty = Y0; ty <= Y1; ty++) for (let tx = X0; tx <= X1; tx++) {
    const t = m.tiles[ty * m.w + tx]!
    // The puzzles' tiles, over the map's own floor (`puzzleTiles.ts`).
    if (paintPuzzleBase(g, t, tx * T, ty * T, tx, ty, atFor(m, tx, ty, kind, near), () => { const f = TUBE_TILES.has(t) ? floorNear(m, tx, ty) : '.'; if (!(look === 'lab' && paintLabBase(g, f, tx * T, ty * T, tx, ty, atFor(m, tx, ty, kind, near)))) paintBase(kind, g, f, tx * T, ty * T, tx, ty, atFor(m, tx, ty, kind, near)) })) continue
    if (look === 'lab' && paintLabBase(g, t, tx * T, ty * T, tx, ty, atFor(m, tx, ty, kind, near))) continue
    paintBase(kind, g, t, tx * T, ty * T, tx, ty, atFor(m, tx, ty, kind, near))
  }
  // The frontier's solid scenery, which only the isometric view has art for: a stand-in where it is in the way.
  const props = m.scenery ? standIns(world, m.id) : null
  // Objects from one tile further out so overhangs reach in.
  if (pass !== 'base') for (let ty = Math.max(0, Y0 - 1); ty <= Math.min(m.h - 1, Y1 + 1); ty++) for (let tx = Math.max(0, X0 - 1); tx <= Math.min(m.w - 1, X1 + 1); tx++) {
    if (own.has(ty * m.w + tx)) continue
    paintObject(kind, g, m.tiles[ty * m.w + tx]!, tx * T, ty * T, tx, ty, atFor(m, tx, ty, kind, near), marquee, cover.has(ty * m.w + tx), look)
    const prop = props?.get(ty * m.w + tx)
    if (prop && standsIn(m, ty * m.w + tx)) standIn(g, prop, tx * T, ty * T)
  }
  g.restore()
  setTerrainPaint(null)
}

export function createTileLayer(world: World, m: MapState, pass: LayerPass = 'all', cliffs = false): TileLayer {
  const canvas = makeCanvas(m.w * T, m.h * T)
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false
  paintRegion(world, m, g, 0, 0, m.w - 1, m.h - 1, pass, cliffs)
  return { mapId: m.id, canvas, version: m.version, painted: m.tiles.slice(), pass, ...(cliffs ? { cliffs } : {}) }
}

/** Repaint the neighbourhood of every tile that changed since the last paint. */
export function updateTileLayer(layer: TileLayer, world: World, m: MapState) {
  if (layer.version === m.version) return
  layer.version = m.version
  const g = layer.canvas.getContext('2d')!
  for (let i = 0; i < m.tiles.length; i++) {
    if (m.tiles[i] === layer.painted[i]) continue
    const tx = i % m.w
    const ty = Math.floor(i / m.w)
    paintRegion(world, m, g, tx - 1, ty - 1, tx + 1, ty + 1, layer.pass, layer.cliffs)
  }
  layer.painted = m.tiles.slice()
}

// ---------------------------------------------------------------------------
// Live tiles (drawn per frame over the layer)
// ---------------------------------------------------------------------------

/**
 * A light, in world tiles: where, how far it reaches, its colour (one of a few fixed `#rrggbb` strings: the
 * classic view keeps a glow per colour), how strong (0–1). `z`: how high it hangs, when the one who pushes it
 * knows (a landmark's lantern); the isometric view honours it, the classic one has no height. `fire`: a real
 * fire's (a campfire, a torch, a bonfire, a hearth), which throws embers and smoke in the isometric view.
 */
export interface Light { x: number; y: number; r: number; color: string; a: number; z?: number; fire?: boolean }

const LAMP_COLORS = ['#ff4fb8', '#3ff0ff', '#ffd23f']
const ARCADE_HUES = ['#2ff3ff', '#ff2fa0', '#b6ff4a'] as const
const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** A closed chest's glint: a four-pointed star that comes and goes (none under reduced motion). */
export function chestStar(g: G, x: number, y: number, time: number, seed: number, size = 1) {
  const ph = (time * 0.7 + hash2(seed, 3, 29)) % 1
  if (ph > 0.22) return
  const k = Math.sin((ph / 0.22) * Math.PI)
  const arm = Math.max(1, Math.round(k * 3 * size))
  g.fillStyle = '#ffd23f'
  g.fillRect(Math.round(x) - arm, Math.round(y), arm * 2 + 1, 1)
  g.fillRect(Math.round(x), Math.round(y) - arm, 1, arm * 2 + 1)
  g.fillStyle = '#ffffff'
  g.fillRect(Math.round(x), Math.round(y), 1, 1)
}

/** Whether a tree tile has open ground beside it (the edge of a wood), so what lights it can be seen. */
function openBeside(m: GameState['map'], tx: number, ty: number) {
  for (const [dx, dy] of CARDINAL) {
    const x = tx + dx
    const y = ty + dy
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue
    const n = m.tiles[y * m.w + x]!
    if (n !== 'T' && n !== '~' && !isBuilding(n)) return true
  }
  return false
}

/**
 * Draw animated / state-dependent tiles in view and collect their lights.
 * (cx, cy) is the camera in px; (vw, vh) the view in px. `night` (0–1): how far into the night the hour is
 * outdoors (`daylight.ts` `nightOf`): the windows burn brighter.
 */
/** The view blocks' pictures (`viewBlocks.ts`), painted once each. */
const blockArt = new Map<string, HTMLCanvasElement>()
function viewBlockArt(shape: BlockShape, up: boolean, face: ViewSide): HTMLCanvasElement {
  const key = `${shape}:${+up}:${face}`
  let c = blockArt.get(key)
  if (!c) {
    c = makeCanvas(T, T)
    const g = c.getContext('2d')!
    viewBlockPixels(shape, up, face).forEach((ink, i) => { if (ink) r(g, ink, i % T, Math.floor(i / T)) })
    blockArt.set(key, c)
  }
  return c
}

/**
 * `face`: which picture the view blocks are drawn for (`viewBlocks.ts`): 'iso' once the isometric view is past the
 * half of its turn. A view that stands the up ones as upright cards and lays the down ones flat names the two apart.
 */
export function drawLiveTiles(g: G, world: World, s: GameState, cx: number, cy: number, vw: number, vh: number, time: number, lights: Light[], reduced: boolean, night = 0, face: ViewSide | { up: ViewSide; down: ViewSide } = 'flat', eight = false) {
  const m = s.map
  const info = mapInfo(world, m.id)
  const kind = info.def.kind
  const realm = kind === 'overworld' ? realmLook(info.def.look) : null
  const lampCols = realm ? MOOD[realm].lamp : LAMP_COLORS
  const x0 = Math.max(0, Math.floor(cx / T) - 1)
  const y0 = Math.max(0, Math.floor(cy / T) - 1)
  const x1 = Math.min(m.w - 1, Math.floor((cx + vw) / T) + 1)
  const y1 = Math.min(m.h - 1, Math.floor((cy + vh) / T) + 1)
  const tm = reduced ? 0 : time
  void eight
  const own = exitTiles(world, m.id)
  const cover = decalCover(info.def, m.w)
  let pools = 0
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = m.tiles[ty * m.w + tx]!
      const px = tx * T - cx
      const py = ty * T - cy
      const wx = tx + 0.5
      const wy = ty + 0.5
      if (drawLabLive(g, world, s, kind, info.def.look, t, tx, ty, px, py, time, reduced, lights)) continue
      switch (t) {
        case '~': {
          const ph = tm * 1.6 + hash2(tx, ty) * 6
          const lx = Math.floor(((Math.sin(ph) + 1) / 2) * 9)
          g.fillStyle = 'rgba(111,230,255,0.55)'
          g.fillRect(px + 2 + lx, py + 5 + (ty % 2) * 5, 4, 1)
          if (hash2(tx, ty, 7) > 0.6) { g.fillStyle = 'rgba(255,95,208,0.4)'; g.fillRect(px + 12 - lx, py + 11, 3, 1) }
          break
        }
        case 't': {
          const col = kind === 'dungeon' ? '#ff4fb8' : lampCols[Math.floor(hash2(tx, ty, 11) * 2)]!
          const flick = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 9 + tx * 3.1 + ty)
          let sandN = 0
          if (kind === 'overworld') {
            if (m.tiles[ty * m.w + tx + 1] === '-') sandN++
            if (m.tiles[ty * m.w + tx - 1] === '-') sandN++
            if (m.tiles[(ty + 1) * m.w + tx] === '-') sandN++
            if (m.tiles[(ty - 1) * m.w + tx] === '-') sandN++
          }
          if (sandN >= 2) {
            // A flame that licks up and leans with the breeze.
            const lean = reduced ? 0 : Math.round(Math.sin(time * 5 + tx * 1.7))
            const tall = Math.round(flick * 3)
            g.fillStyle = '#ff3b5c'; g.fillRect(px + 6, py - 1 - tall, 4, 3 + tall)
            g.fillStyle = '#ff8a3d'; g.fillRect(px + 6 + (lean > 0 ? 1 : 0), py - 2 - tall, 3, 3 + tall)
            g.fillStyle = '#ffd23f'; g.fillRect(px + 7, py, 2, 2)
            g.fillStyle = '#fff1b0'; g.fillRect(px + 7 + lean, py - 3 - tall, 1, 2)
            lights.push({ x: wx, y: wy - 0.5, r: 4.2, color: '#ff8a3d', a: 0.85 * flick, fire: true })
            break
          }
          if (kind === 'dungeon') {
            g.fillStyle = col; g.fillRect(px + 6, py + 4 - Math.round(flick), 4, 5)
            g.fillStyle = '#ffd0f0'; g.fillRect(px + 7, py + 6, 2, 3)
          } else {
            g.fillStyle = '#140a22'; g.fillRect(px + 4, py, 8, 6)
            g.fillStyle = col; g.fillRect(px + 5, py + 1, 6, 4)
            g.fillStyle = '#ffffff'; g.fillRect(px + 6, py + 2, 4, 2)
          }
          lights.push({ x: wx, y: wy - 0.3, r: kind === 'dungeon' ? 4 : 5, color: col, a: flick })
          break
        }
        case 'M':
          if (own.has(ty * m.w + tx)) break
          if (kind === 'overworld') {
            const on = reduced || Math.sin(time * 1.3 + tx) > -0.92
            if (on) {
              g.fillStyle = '#ff2fa0'
              // A tiny neon glyph: bits for the shop, a joystick for the arcade.
              if (tx < 40) { g.fillRect(px + 6, py + 5, 4, 1); g.fillRect(px + 5, py + 6, 1, 2); g.fillRect(px + 6, py + 8, 4, 1); g.fillRect(px + 10, py + 9, 1, 2); g.fillRect(px + 6, py + 11, 4, 1) }
              else { g.fillStyle = '#3ff0ff'; g.fillRect(px + 7, py + 5, 2, 4); g.fillRect(px + 5, py + 9, 6, 2); g.fillStyle = '#ff2fa0'; g.fillRect(px + 7, py + 4, 2, 2) }
              lights.push({ x: wx, y: wy, r: 3.2, color: tx < 40 ? '#ff2fa0' : '#3ff0ff', a: 0.8 })
            }
          } else if (kind === 'interior') {
            const hue = Math.floor(time * 2 + tx * 3) % 3
            g.fillStyle = ARCADE_HUES[hue]!
            g.fillRect(px + 4, py + 4, 8, 5)
            g.fillStyle = '#0b0616'
            g.fillRect(px + 5 + Math.floor(time * 4 + tx) % 6, py + 6, 1, 1)
            lights.push({ x: wx, y: wy - 0.2, r: 2.2, color: '#3ff0ff', a: 0.6 })
          }
          break
        case 'H':
          if (kind === 'overworld' && !cover.has(ty * m.w + tx) && hash2(tx, ty, 3) > 0.35 && !(tx >= 0 && isBuilding(m.tiles[(ty + 2) * m.w + tx] ?? '.'))) {
            // lit windows
            const below = m.tiles[(ty + 1) * m.w + tx]
            if (below === 'H' || below === 'M') {
              // In the suburb one window in four is a television: a cold light that jumps as the picture cuts.
              if (realm === 'suburb' && hash2(tx, ty, 19) < 0.25) {
                const cut = reduced ? 0.5 : hash2(Math.floor(time * 4 + hash2(tx, ty, 21) * 7), tx, 23)
                lights.push({ x: wx, y: wy + 0.4, r: 2 + 0.3 * night, color: '#7ce4ff', a: 0.45 + 0.3 * cut + 0.1 * night })
              } else lights.push({ x: wx, y: wy + 0.4, r: 2.2 + 0.3 * night, color: '#ffb13f', a: 0.75 + 0.1 * night })
            }
          }
          break
        case 'T':
          // At the spore wood's edge the moss is lit in pools, teal and violet, by a cap here and there (only
          // where the wood meets open ground, where the pool can be seen; a score at most in view).
          if (realm === 'spore' && pools < 20 && hash2(tx, ty, 13) > 0.8 && openBeside(m, tx, ty)) {
            pools++
            const v = hash2(tx, ty, 14) > 0.75
            lights.push({ x: wx, y: wy - 0.2, r: 2.3, color: v ? '#c87ae0' : '#3ad0d8', a: 0.32 + (reduced ? 0 : 0.1 * Math.sin(time * 0.8 + tx * 1.3 + ty)) })
          }
          break
        case ':':
          if (kind === 'overworld' && hash2(tx, ty, 5) > 0.5) lights.push({ x: wx, y: wy, r: 1.3, color: hash2(tx, ty, 6) > 0.5 ? '#ff5fd0' : '#6ff6ff', a: 0.35 + (reduced ? 0 : 0.15 * Math.sin(time * 2 + tx)) })
          else if (kind !== 'overworld') lights.push({ x: wx, y: wy, r: 1.4, color: '#3fd8b0', a: 0.4 })
          break
        case '>':
          lights.push({ x: wx, y: wy, r: 2.2, color: '#3ff0ff', a: 0.6 })
          break
        case 'D':
          if (kind === 'overworld') lights.push({ x: wx, y: wy + 0.3, r: 2, color: '#ffb13f', a: 0.7 })
          break
        case 'X': {
          // Laser gate bars
          const a = reduced ? 1 : 0.75 + 0.25 * Math.sin(time * 12 + tx)
          g.fillStyle = '#12081e'; g.fillRect(px, py, T, T)
          g.fillStyle = `rgba(255,47,160,${a})`
          for (let i = 2; i < T; i += 4) g.fillRect(px + i, py, 1, T)
          g.fillStyle = '#ffd0f0'
          g.fillRect(px, py + 1, T, 1)
          lights.push({ x: wx, y: wy, r: 2, color: '#ff2fa0', a: 0.7 })
          break
        }
        case 'c': {
          const st = crystalAt(world, m, tx, ty)
          const col = st === 'pink' ? '#ff2fa0' : '#2ff3ff'
          const bob = reduced ? 0 : Math.round(Math.sin(time * 3) * 1)
          g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px + 3, py + 12, 10, 3)
          g.fillStyle = '#3a2f70'; g.fillRect(px + 4, py + 11, 8, 4)
          g.fillStyle = '#0b0616'; g.fillRect(px + 4, py + 2 + bob, 8, 9)
          g.fillStyle = col; g.fillRect(px + 5, py + 3 + bob, 6, 7)
          g.fillStyle = '#ffffff'; g.fillRect(px + 6, py + 4 + bob, 2, 2)
          lights.push({ x: wx, y: wy - 0.2, r: 2.4, color: col, a: 0.8 })
          break
        }
        // The view blocks, as the rule has them now: up, a block with its shape cut into the top; down, the shape on the floor.
        case '□': case '◇': {
          const up = blockUp(t, s.view)
          const seen = typeof face === 'string' ? face : up ? face.up : face.down
          g.drawImage(viewBlockArt(t === '□' ? 'square' : 'diamond', up, seen), px, py)
          lights.push({ x: wx, y: wy, r: up ? 1.5 : 1, color: BLOCK_INK.cut, a: up ? 0.4 : 0.25 })
          break
        }
        case 'P': case 'C': {
          const col = t === 'P' ? '#ff2fa0' : '#2ff3ff'
          const dark = t === 'P' ? '#6a1050' : '#0f5a70'
          if (raised(world, m, tx, ty)) {
            g.fillStyle = '#0b0616'; g.fillRect(px, py, T, T)
            g.fillStyle = dark; g.fillRect(px + 1, py + 4, 14, 11)
            g.fillStyle = col; g.fillRect(px + 1, py + 1, 14, 4)
            g.fillStyle = '#ffffff'; g.fillRect(px + 2, py + 2, 4, 1)
            lights.push({ x: wx, y: wy, r: 1.6, color: col, a: 0.45 })
          } else {
            g.fillStyle = dark
            g.fillRect(px + 1, py + 1, 14, 1); g.fillRect(px + 1, py + 14, 14, 1)
            g.fillRect(px + 1, py + 1, 1, 14); g.fillRect(px + 14, py + 1, 1, 14)
          }
          break
        }
        case '_': {
          const pressed = info.plates.has(ty * m.w + tx) && m.plates.includes(info.plates.get(ty * m.w + tx)!)
          if (pressed) { g.fillStyle = '#2ff3ff'; g.fillRect(px + 4, py + 4, 8, 8); lights.push({ x: wx, y: wy, r: 1.6, color: '#2ff3ff', a: 0.6 }) }
          else { g.fillStyle = '#5a4a9a'; g.fillRect(px + 5, py + 5, 6, 6) }
          break
        }
        case '▣': case '▤': case '▥': case '▦': case '▧': drawMetalGlint(g, px, py, tx, ty, time, reduced); break
        case 'b': {
          if (m.moving.some(b => b.tx === tx && b.ty === ty)) break
          drawBlock(g, px, py)
          break
        }
        case 'w':
          drawFurnitureLive(g, t, px, py, atFor(m, tx, ty, kind), wx, wy, tm, lights)
          break
        case '$': {
          const ch = info.chests.get(ty * m.w + tx)
          // (A chest only THE LENS shows is the glass's to draw, open or shut: `balance.ts`.)
          if (ch?.hidden) break
          const open = ch ? has(s, `chest:${ch.id}`) : true
          const name = ch?.big ? (open ? 'bigchest_open' : 'bigchest') : open ? 'chest_open' : 'chest'
          const spr = sprite(name)
          g.fillStyle = 'rgba(0,0,0,0.35)'
          g.fillRect(px + 8 - spr.width / 2 + 1, py + T - 3, spr.width - 2, 3)
          g.drawImage(spr, Math.round(px + 8 - spr.width / 2), py + T - spr.height)
          if (!open) {
            // A closed chest glints and breathes a little gold onto the ground round it.
            lights.push({ x: wx, y: wy, r: ch?.big ? 2.4 : 1.8, color: '#ffd23f', a: 0.5 + (reduced ? 0 : 0.12 * Math.sin(time * 2.2 + tx)) })
            if (!reduced) chestStar(g, px + 8 + (hash2(tx, ty, 31) - 0.5) * 6, py + T - spr.height + 2, time, tx * 31 + ty)
          }
          break
        }
      }
    }
  }
  drawPuzzleLive(g, world, s, x0, y0, x1, y1, cx, cy, time, lights, reduced)
  void cellIndex
}

export function drawBlock(g: G, px: number, py: number) {
  g.fillStyle = '#0b0616'; g.fillRect(px, py, T, T)
  g.fillStyle = '#4a3d88'; g.fillRect(px + 1, py + 1, 14, 14)
  g.fillStyle = '#5f50a8'; g.fillRect(px + 1, py + 1, 14, 3)
  g.fillStyle = '#2b2360'; g.fillRect(px + 1, py + 12, 14, 3)
  g.fillStyle = '#3ff0ff'; g.fillRect(px + 6, py + 6, 4, 1); g.fillRect(px + 7, py + 5, 2, 4)
}

export { isBuilding }
