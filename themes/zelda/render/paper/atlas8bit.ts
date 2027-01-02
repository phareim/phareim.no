/**
 * 8-bit `classic` tile, decal, architecture & die-cut tile-standee texture baker
 * for the Paper Theatre ("Papirklipp") 3D engine.
 *
 * Reuses `phareim.no`'s real `classic` 8-bit painters (`createTileLayer`,
 * `updateTileLayer`, `paintField`, `drawLiveTiles`, `drawDecals`, `drawFloorMarks`)
 * with strict dirty-rect tracking, static decal baking, viewport-culled live cutout
 * frame fingerprinting, compact power-of-two cutout atlas sizing, and zero redundant
 * `getImageData` readbacks or `texImage2D` uploads on idle/unchanged beats.
 */
import * as THREE from 'three'
import type { Decal, GameState, MapDef, MapKind, MapState, TileChar, World } from '../../types'
import { addLooks, lookOf } from '../looks/index'
import { TILE } from '../../types'
import { crystalAt, decalsShown, has, isRamp, mapInfo, puzzleInfo, raised, terrainRise } from '../../engine/index'
import { cellIndex } from '../../engine/map'
import { stencilsOf } from '../../engine/stencils'
import { isViewBlock } from '../../world/tiles'
import { GLYPH_H, textWidth } from '../../../base/pixel/font'
import { watchInk } from '../../../base/pixel/kept'
import { atlasBeyond, beyondTile } from '../beyond'
import { DECAL_COLOR, drawDecals } from '../decals'
import { exitTiles } from '../exits'
import { HANDMADE } from './handmade'
import { printTownFront } from './townFront'
import { drawFloorMarks } from '../floorMarks'
import { foePic } from '../pics'
import { makeCanvas } from '../sheet'
import { isTerrainChar, setTerrainPaint } from '../terrain'
import { TONES } from '../tones'
import {
  carpet,
  createTileLayer,
  drawLiveTiles,
  hash2,
  isBuilding,
  LATE,
  openGround,
  overgrow,
  paintField,
  torn,
  updateTileLayer,
  type Light,
  type TileLayer,
} from '../tiles'
import { paintDrop } from '../drop'
import * as props from '../props'
import { CAVE } from '../looks/cave'
import { STAIRS, TERRACE, houseY, onStairs, onTerrace } from '../../world/stairs'

const T = TILE

LATE.drop = paintDrop
LATE.props = props
addLooks({ cave: CAVE })

/** What a tile's ground is made of, as `paintBase` (`../tiles.ts`) paints it. */
type GroundKind = 'grass' | 'path' | 'sand' | 'floor' | 'boards' | null

function groundKindOf(kind: MapKind, t: TileChar, at: (dx: number, dy: number) => TileChar): GroundKind {
  if (isTerrainChar(t)) return t === 'в' ? 'grass' : null
  // The puzzles' ice and sluices are their own ground (`puzzleTiles.ts`).
  if (t === 'α' || t === 'ω' || t === 'ψ') return null
  const ground: GroundKind = kind === 'overworld' ? 'grass' : kind === 'dungeon' ? 'floor' : 'boards'
  switch (t) {
    case '~': case '=': case '#': case '%': case '^': case 'f': case 'O':
      return null
    case ',': case 'i':
      if (t === 'i' && (kind !== 'interior' || !carpet(t, at))) return ground
      return kind === 'overworld' ? 'path' : kind === 'interior' ? null : 'floor'
    case '-':
      return 'sand'
    default:
      return kind === 'overworld' ? openGround(t, at) ?? ground : ground
  }
}

/** Structural craft-paper tier for every map cell. */
export type PaperTier = 'water' | 'sand' | 'floor' | 'grass' | 'plaza' | 'building' | 'wall'

/** Stepped paper elevation (3D Y units, where 1.0 = 1 tile). */
export const TIER_Y: Record<PaperTier, number> = {
  water: -0.14,
  sand: 0.0,
  floor: 0.0,
  grass: 0.05,
  plaza: 0.07,
  building: 0.05,
  wall: 0.0,
}

/**
 * How high a tile's sheet lies. Out of doors a path is printed on the same sheet as the grass (its edge is in the print:
 * `overgrow`, `../tiles.ts`): a step of its own, a third of a pixel, was a cream hairline along every road.
 */
function tierHeight(kind: MapKind, tier: PaperTier, t: TileChar, level: boolean | undefined): number {
  return TIER_Y[(kind === 'overworld' || level) && tier === 'plaza' && t !== '=' ? 'grass' : tier]
}

/** Vertical height per terrain elevation step on maps with `MapDef.terrain`. */
export const TERRAIN_STEP_Y = 0.72

/** Rectangular overworld building block detected from `H`/`M`/`D` cells. */
export interface BuildingBox {
  /** Inclusive tile bounds: world footprint is X ∈ [x0, x1 + 1], Z ∈ [y0, y1 + 1]. */
  x0: number
  y0: number
  x1: number
  y1: number
  /** Number of roof tile rows at the north end (`y0 .. y0 + roofRows - 1`). */
  roofRows: number
  /** First row of the south-facing vertical wall (`Math.max(y0, y1 - 1)`). */
  wallTopRow: number
  /** Columns along `y1` that contain a walkable doorway `'D'`. */
  doorCols: number[]
  /** Which end of the terrace rests on this building, if any. */
  terrace?: 'home' | 'library'
  /** The two halls on the west side of the square, identified by their doors. */
  hall?: 'vip' | 'arcade'
}

const pitchOf = (b: BuildingBox) => Math.min(0.84, 0.4 + b.roofRows * 0.11)
/** The four town roofs share the height of the terrace deck. */
export const eavesOf = (b: BuildingBox) => b.terrace || b.hall ? TERRACE.y - pitchOf(b) : 1.72
/** The ridge of a house's roof: how high, and how far south. (A house under three rows deep has a flat one.) */
export function ridgeOf(b: BuildingBox): { y: number; z: number } {
  const depth = b.y1 + 1 - b.y0
  if (b.roofRows < 1 || depth < 3) return { y: eavesOf(b), z: b.y0 + depth / 2 }
  return { y: eavesOf(b) + pitchOf(b), z: b.y1 + 1.14 - Math.min(depth - 0.45, b.roofRows + 0.35) }
}

/** Packed 8-bit die-cut tile-standee slot in the cutout atlas. */
export interface CutoutSlot {
  /** Atlas pixel coordinates (top-left of the cell in `cutoutCanvas`). */
  ax: number
  ay: number
  /** Cell dimensions in pixels (always `CUTOUT_CELL_W × CUTOUT_CELL_H`). */
  aw: number
  ah: number
  /** Normalized UV rect (for Three.js flipY=true CanvasTexture). */
  u0: number
  v0: number
  u1: number
  v1: number
  /** Whether this slot is repainted dynamically on the stop-motion beat. */
  live: boolean
  /** Tile position for live slots (unused for shared static slots). */
  tx: number
  ty: number
  /** True if this cutout is a wide continuous run tile (sofa/desk/shelf/counter/fence). */
  flushEdges: boolean
  /** Height scale tweak (e.g. trees slightly taller, stools shorter). */
  scaleH: number
  /** Last painted animation frame key for live slots (skips redundant raster + readbacks). */
  lastFrameKey: string
  /** True if an overworld torch tile sits on beach sand (animated tiki flame vs static lamp head). */
  onBeachSand: boolean
}

/** Placement of one standing tile cutout in the world. */
export interface TileCutoutInstance {
  col: number
  row: number
  tile: TileChar
  slot: CutoutSlot
  /** True if hidden while a push block/mirror is actively sliding (`m.moving`). */
  hideWhenMoving: boolean
}

interface PxRect {
  x: number
  y: number
  w: number
  h: number
}

interface DecalMeta {
  index: number
  letterCount: number
  period: number
  /** Pixel rect on `archCanvas` / `emissiveCanvas` (clamped to canvas). */
  rect: PxRect
  /** Tile bounds for viewport culling. */
  tx0: number
  ty0: number
  tx1: number
  ty1: number
  color: string
  rad: number
  spots: Array<{ x: number; y: number }>
  lastState: number
}

/** Padded pixel cell for die-cut tile cutouts: 20×30 inside a 24×32 slot. */
export const CUTOUT_CELL_W = 24
export const CUTOUT_CELL_H = 32
/** Offset of the tile's own 16×16 origin inside a cutout cell (gives 12 px top overhang headroom). */
export const CUTOUT_PAD_X = 4
export const CUTOUT_PAD_TOP = 13

/** Cream craft-paper scissor-cut border colour (Eventyrland `papir` core). */
const PAPER_CORE_HEX = '#f6efe2'
const PAPER_BACK_HEX = '#dfd4c0'

const isWallChar = (t: TileChar) => t === '#' || t === '%' || t === '^'
const isDoorChar = (t: TileChar) => t === 'L' || t === 'K' || t === 'X'
/** Movable block/mirror standees whose cutout slot can be relocated in-place on push (`planLocalTilePatch`). */
const MOVABLE_TILES = new Set<TileChar>(['b', 'B', 'μ', 'ν'])

export interface LocalTilePatchPlan {
  moves: Array<{ fromIdx: number; toIdx: number; tile: TileChar }>
  doorOpens: number[]
  removals: number[]
}

/**
 * Classify a small batch of tile mutations (`changed`) into zero-full-rebuild local patches:
 * - paired push-block / mirror moves (`'b'|'B'|'μ'|'ν'` relocated in-place without re-baking the cutout or arch atlases),
 * - opening laser gates / locked doors (`'X'|'L'|'K' -> open floor`, sub-patching only a 3×3 rect on ground/arch/emissive),
 * - ordinary non-structural ground/cutout removals (cut bush, smashed pot, bombed boulder).
 * Returns `null` when any tile requires a full map rebuild.
 */
export function planLocalTilePatch(
  changed: readonly number[],
  oldTileAt: (idx: number) => TileChar,
  newTileAt: (idx: number) => TileChar,
  isSafeFlat: (idx: number, t: TileChar) => boolean,
  isRemovable: (idx: number, oldT: TileChar, newT: TileChar) => boolean,
  hasCutoutAt: (idx: number, tile: TileChar) => boolean,
): LocalTilePatchPlan | null {
  const removedMovables: Array<{ idx: number; tile: TileChar; used: boolean }> = []
  const addedMovables: Array<{ idx: number; tile: TileChar }> = []
  const rest: number[] = []

  for (let i = 0; i < changed.length; i++) {
    const idx = changed[i]!
    const oldT = oldTileAt(idx)
    const newT = newTileAt(idx)
    if (MOVABLE_TILES.has(oldT) && !MOVABLE_TILES.has(newT) && isSafeFlat(idx, newT) && hasCutoutAt(idx, oldT)) {
      removedMovables.push({ idx, tile: oldT, used: false })
    } else if (!MOVABLE_TILES.has(oldT) && MOVABLE_TILES.has(newT) && isSafeFlat(idx, oldT)) {
      addedMovables.push({ idx, tile: newT })
    } else {
      rest.push(idx)
    }
  }

  const moves: LocalTilePatchPlan['moves'] = []
  for (const add of addedMovables) {
    const match = removedMovables.find(r => !r.used && r.tile === add.tile)
    if (!match) return null
    match.used = true
    moves.push({ fromIdx: match.idx, toIdx: add.idx, tile: add.tile })
  }

  const doorOpens: number[] = []
  const removals: number[] = []
  for (const r of removedMovables) {
    if (!r.used) removals.push(r.idx)
  }

  for (const idx of rest) {
    const oldT = oldTileAt(idx)
    const newT = newTileAt(idx)
    if (isDoorChar(oldT) && isSafeFlat(idx, newT)) {
      doorOpens.push(idx)
    } else if (isRemovable(idx, oldT, newT)) {
      removals.push(idx)
    } else {
      return null
    }
  }

  return { moves, doorOpens, removals }
}

/** Flat-ground object tiles that belong on `groundCanvas` rather than as upright cutouts. */
const FLAT_OBJECT_TILES = new Set<TileChar>([';', ':', '=', 'x', '_', '{', '>', 'f'])

/** Tile-layer objects that stand upright as die-cut 8-bit paper cards. */
const STANDING_TILES = new Set<TileChar>([
  'T', '*', 'I', 't', 'S', 'G', 'F', '¤',
  '[', '(', 'w', 'Y', 'i', 'n', 'q',
  'o', 'r', 'R', '$', 'c', 'b', 'B',
  '|', 'l', '}',
  'β', 'μ', 'ν', 'π', 'ρ', 'κ', 'ξ',
])

/** Tiles whose visuals animate or change per frame via `drawLiveTiles` / `drawLabLive`. */
const LIVE_STANDING_TILES = new Set<TileChar>([
  't', '$', 'c', 'b', 'B', 'w', '}', 'P', 'C',
  'β', 'ρ', 'ξ',
])

/** Flat ground tiles that actually paint pixels in `drawLiveTiles` / `drawLabLive` / `drawPuzzleLive`. */
const FLAT_LIVE_TILES = new Set<TileChar>(['_', '{', 'α', 'θ', 'η', 'σ', 'P', 'C'])

/** Tiles that join horizontally into a continuous piece (no cream rim on joined sides). */
const RUN_TILES = new Set<TileChar>(['[', '(', 'w', 'n', 'q', 'F', '¤'])

function nextPow2(n: number): number {
  let p = 32
  while (p < n) p <<= 1
  return p
}

function makeNearestTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.flipY = true
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

function tileAtMap(m: MapState, kind: MapKind, x: number, y: number, near: ReturnType<typeof atlasBeyond>): TileChar {
  if (x >= 0 && y >= 0 && x < m.w && y < m.h) return m.tiles[y * m.w + x]!
  return kind === 'overworld' ? beyondTile(m.tiles, m.w, m.h, x, y, near) : '#'
}

/** True if tile `(tx, ty)` is part of an overworld building (`H`, `M`, or `D` right under a building). */
export function isOverworldBuildingCell(m: MapState, kind: MapKind, tx: number, ty: number): boolean {
  if (kind !== 'overworld' || tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return false
  const t = m.tiles[ty * m.w + tx]!
  if (isBuilding(t)) return true
  if (t === 'D' && ty > 0 && isBuilding(m.tiles[(ty - 1) * m.w + tx]!)) return true
  return false
}

/** True if tile `(tx, ty)` is extruded architectural geometry (wall, cliff, building, or door in wall). */
function isArchTile(m: MapState, kind: MapKind, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return false
  const t = m.tiles[ty * m.w + tx]!
  if (isWallChar(t) || isDoorChar(t)) return true
  if (isOverworldBuildingCell(m, kind, tx, ty)) return true
  if (kind !== 'overworld' && t === 'D') {
    const left = tx > 0 ? m.tiles[ty * m.w + tx - 1]! : '#'
    const right = tx + 1 < m.w ? m.tiles[ty * m.w + tx + 1]! : '#'
    const below = ty + 1 < m.h ? m.tiles[(ty + 1) * m.w + tx]! : '#'
    if (isWallChar(left) && isWallChar(right) && !isWallChar(below) && below !== 'D') return true
  }
  if (m.terrain && (terrainRise(m, tx, ty) > 0 || isRamp(t))) return true
  return false
}

/**
 * Group overworld building cells into clean rectangular `BuildingBox` footprints.
 * Contiguous rectangular buildings (all Portal Town houses, Arcade, VIP, Library,
 * Newsstand, Keeper's Hut, Night Market Shop) come out as a single exact box;
 * any irregular/L-shaped building is split cleanly into maximal rectangles.
 */
function findBuildings(m: MapState, kind: MapKind): BuildingBox[] {
  if (kind !== 'overworld') return []
  const w = m.w
  const h = m.h
  const used = new Uint8Array(w * h)
  const boxes: BuildingBox[] = []

  const isB = (x: number, y: number) => isOverworldBuildingCell(m, kind, x, y)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      if (used[idx] || !isB(x, y)) continue
      let x1 = x
      while (x1 + 1 < w && !used[y * w + (x1 + 1)] && isB(x1 + 1, y)) x1++
      let y1 = y
      outer: while (y1 + 1 < h) {
        for (let cx = x; cx <= x1; cx++) {
          if (used[(y1 + 1) * w + cx] || !isB(cx, y1 + 1)) break outer
        }
        y1++
      }
      const doorCols: number[] = []
      for (let cy = y; cy <= y1; cy++) {
        for (let cx = x; cx <= x1; cx++) {
          used[cy * w + cx] = 1
          if (cy === y1 && m.tiles[cy * w + cx] === 'D') doorCols.push(cx)
        }
      }
      const depth = y1 - y + 1
      const roofRows = Math.max(0, depth - 2)
      const wallTopRow = Math.max(y, y1 - 1)
      const box: BuildingBox = { x0: x, y0: y, x1, y1, roofRows, wallTopRow, doorCols }
      if (m.id === 'overworld' && y1 + 1 === STAIRS.z1) {
        if (x1 + 1 === STAIRS.x0) box.terrace = 'home'
        if (x === STAIRS.x1) box.terrace = 'library'
      }
      boxes.push(box)
    }
  }
  return boxes
}

/** Classify whether an RGB pixel should glow on the emissive cutout mask. */
function isEmissiveRgb(r: number, g: number, b: number): boolean {
  const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b)
  const minC = r < g ? (r < b ? r : b) : (g < b ? g : b)
  const sat = maxC > 0 ? (maxC - minC) / maxC : 0
  if (r >= 235 && g >= 165 && b <= 130) return true // warm gold window / torch core
  if (r >= 220 && b >= 120 && g <= 110) return true // neon magenta
  if (b >= 220 && g >= 210 && r <= 140) return true // neon cyan
  if (g >= 230 && r >= 150 && b <= 110) return true // neon lime
  if (r >= 240 && g >= 110 && b <= 90) return true // hot flame / red glow
  if (r >= 245 && g >= 245 && b >= 245 && sat < 0.08) return true // bright white tube core
  return false
}

// Reusable scratch buffers for `bakePaperCutoutCell` (zero per-slot allocations!).
const cellSolidBuf = new Uint8Array(CUTOUT_CELL_W * CUTOUT_CELL_H)

/**
 * Single-readback paper cutout + emissive processor:
 * Reads `srcG` ONCE (`CUTOUT_CELL_W × CUTOUT_CELL_H`), strips faint 2D ground shadows,
 * adds the crisp 1 px cream scissor-cut craft-paper border (`#f6efe2`), and writes both
 * the colour slot (`cutoutCtx`) and glowing emissive mask (`emissiveCtx`) in one pass.
 */
function bakePaperCutoutCell(
  srcG: CanvasRenderingContext2D,
  cutoutG: CanvasRenderingContext2D,
  emissiveG: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  flushLeft: boolean,
  flushRight: boolean,
  emissiveImgScratch: ImageData,
): void {
  const aw = CUTOUT_CELL_W
  const ah = CUTOUT_CELL_H
  const img = srcG.getImageData(0, 0, aw, ah)
  const d = img.data
  const ed = emissiveImgScratch.data
  ed.fill(0)

  const total = aw * ah
  for (let i = 0; i < total; i++) {
    const p = i * 4
    const a = d[p + 3]!
    if (a >= 180) {
      d[p + 3] = 255
      cellSolidBuf[i] = 1
      const r = d[p]!
      const g = d[p + 1]!
      const b = d[p + 2]!
      if (isEmissiveRgb(r, g, b)) {
        ed[p] = r
        ed[p + 1] = g
        ed[p + 2] = b
        ed[p + 3] = 255
      }
    } else {
      d[p] = 0
      d[p + 1] = 0
      d[p + 2] = 0
      d[p + 3] = 0
      cellSolidBuf[i] = 0
    }
  }

  // 1 px cream scissor-cut border around solid pixels (respecting flush horizontal runs).
  const cr = 0xf6
  const cg = 0xef
  const cb = 0xe2
  const br = 0xdf
  const bg = 0xd4
  const bb = 0xc0
  for (let y = 0; y < ah; y++) {
    const rowOff = y * aw
    for (let x = 0; x < aw; x++) {
      const idx = rowOff + x
      if (cellSolidBuf[idx]) continue
      if (flushLeft && x < CUTOUT_PAD_X) continue
      if (flushRight && x >= CUTOUT_PAD_X + T) continue
      const nUp = y > 0 && cellSolidBuf[idx - aw] === 1
      const nDn = y + 1 < ah && cellSolidBuf[idx + aw] === 1
      const nLt = x > 0 && cellSolidBuf[idx - 1] === 1
      const nRt = x + 1 < aw && cellSolidBuf[idx + 1] === 1
      if (nUp || nDn || nLt || nRt) {
        const p = idx * 4
        const bottomLip = nUp && !nDn
        d[p] = bottomLip ? br : cr
        d[p + 1] = bottomLip ? bg : cg
        d[p + 2] = bottomLip ? bb : cb
        d[p + 3] = 255
      }
    }
  }

  cutoutG.putImageData(img, ax, ay)
  emissiveG.putImageData(emissiveImgScratch, ax, ay)
}

/** Extract bright neon / warm-glow pixels from a source rect onto an emissive canvas (used on static bake / live M,X). */
function copyEmissivePixels(
  srcG: CanvasRenderingContext2D,
  dstG: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  w: number,
  h: number,
  dx = sx,
  dy = sy,
): void {
  const src = srcG.getImageData(sx, sy, w, h)
  const dst = dstG.createImageData(w, h)
  const sd = src.data
  const dd = dst.data
  for (let i = 0; i < w * h; i++) {
    const p = i * 4
    if (sd[p + 3]! < 180) continue
    const r = sd[p]!
    const g = sd[p + 1]!
    const b = sd[p + 2]!
    if (isEmissiveRgb(r, g, b)) {
      dd[p] = r
      dd[p + 1] = g
      dd[p + 2] = b
      dd[p + 3] = 255
    }
  }
  dstG.putImageData(dst, dx, dy)
}

/** Precompute static pixel bounds & light spots for the lettering shown now (`decalsShown`) matching `decals.ts`. */
function buildDecalMeta(decals: Decal[] | undefined, mapPxW: number, mapPxH: number): DecalMeta[] {
  if (!decals || decals.length === 0) return []
  const PAD = 3
  const out: DecalMeta[] = []
  decals.forEach((d, i) => {
    const scale = Math.max(1, d.scale ?? 2)
    const upper = d.text.toUpperCase()
    let letterCount = 0
    for (let k = 0; k < upper.length; k++) if (upper[k] !== ' ') letterCount++
    const period = 6 + hash2(i, letterCount, 5) * 5
    const w = textWidth(upper) * scale
    const h = GLYPH_H * scale
    const x = Math.round(d.x * T - (d.align === 'center' ? w / 2 : 0))
    const y = Math.round(d.y * T)
    const rx0 = Math.max(0, x - PAD)
    const ry0 = Math.max(0, y - PAD)
    const rx1 = Math.min(mapPxW, x + w + PAD)
    const ry1 = Math.min(mapPxH, y + h + PAD)
    const color = d.tone ? TONES[d.tone] : DECAL_COLOR
    const rad = 0.9 + scale * 0.35
    const step = Math.max(10, scale * 9)
    const n = Math.max(1, Math.round(w / step))
    const spots: Array<{ x: number; y: number }> = []
    for (let j = 0; j < n; j++) {
      spots.push({ x: (x + ((j + 0.5) / n) * w) / T, y: (y + h / 2) / T })
    }
    out.push({
      index: i,
      letterCount,
      period,
      rect: { x: rx0, y: ry0, w: Math.max(0, rx1 - rx0), h: Math.max(0, ry1 - ry0) },
      tx0: Math.floor(rx0 / T),
      ty0: Math.floor(ry0 / T),
      tx1: Math.floor(Math.max(0, rx1 - 1) / T),
      ty1: Math.floor(Math.max(0, ry1 - 1) / T),
      color,
      rad,
      spots,
      lastState: 0,
    })
  })
  return out
}

/** Exact flicker state matching `decals.ts:260-271`: `0` when all letters lit, `letter + 1` when stuttering dark. */
function decalFlickerState(dm: DecalMeta, t: number, reduced: boolean): { state: number; breathe: number } {
  if (reduced || dm.letterCount === 0) return { state: 0, breathe: 1 }
  const k = Math.floor(t / dm.period)
  const into = t - k * dm.period
  const breathe = 0.93 + 0.05 * Math.sin(t * 2.1 + dm.index) + 0.02 * Math.sin(t * 17 + dm.index * 3)
  if (into > 0.45) return { state: 0, breathe }
  const letter = Math.floor(hash2(k, dm.index, 9) * dm.letterCount)
  const dark = Math.floor(into * 22) % 3 !== 1
  return { state: dark ? letter + 1 : 0, breathe }
}

/** A block that stands on one side of the tape: '□' on Side A, '◇' on Side B. */
export interface ViewBlockCell {
  col: number
  row: number
  shape: 'square' | 'diamond'
}

/**
 * A ground of a map's own (`zones/`), in place of the tiles' painter: how it is drawn on the atlas's ground canvas,
 * and the material its quads wear. `paint` is asked again whenever the map's tiles change.
 */
export interface MapGround {
  readonly material: THREE.Material
  paint(map: MapState, g: CanvasRenderingContext2D): void
  /** Called every frame: draw the next part that has waited, on both canvases, and say which px; null: all is there. */
  more?(renderer: THREE.WebGLRenderer, canvases: readonly CanvasRenderingContext2D[]): { x: number; y: number; w: number; h: number } | null
}

export interface PaperMapAtlas {
  /** Set by a zone that draws its own (`setGround`); the terrain wears its material. */
  readonly ground: MapGround | null
  setGround(ground: MapGround): void
  readonly mapId: string
  readonly kind: MapKind
  readonly look: string | undefined
  readonly cols: number
  readonly rows: number
  readonly groundTexture: THREE.CanvasTexture
  readonly archTexture: THREE.CanvasTexture
  readonly emissiveTexture: THREE.CanvasTexture
  readonly cutoutTexture: THREE.CanvasTexture
  readonly cutoutEmissiveTexture: THREE.CanvasTexture
  readonly cutoutWidth: number
  readonly cutoutHeight: number
  readonly tiers: PaperTier[]
  readonly elevations: Float32Array
  readonly buildingMask: Uint8Array
  readonly wallMask: Uint8Array
  readonly standeeMask: Uint8Array
  readonly buildings: BuildingBox[]
  readonly cutouts: TileCutoutInstance[]
  readonly viewBlocks: ReadonlyArray<ViewBlockCell>
  isExitTile(col: number, row: number): boolean
  /** Is there lettering on this tile? */
  writtenOn(col: number, row: number): boolean
  isExtrudedBuildingCell(col: number, row: number): boolean
  getGroundElevation(tileX: number, tileY: number): number
  update(
    s: GameState,
    time: number,
    reduced: boolean,
    lights: Light[],
    night: number,
    cx: number,
    cy: number,
    vw: number,
    vh: number,
    poses: number,
    renderer?: THREE.WebGLRenderer,
  ): {
    geometryDirty: boolean
    groundDirty: boolean
    archDirty: boolean
    cutoutsDirty: boolean
    forestDirty: boolean
    liveUpdated: boolean
  }
  dispose(): void
}

/**
 * Create the complete 8-bit `classic` paper-texture baker for map `s.map`.
 * Call once per map load (and `dispose()` when switching maps or shutting down).
 */
export function createPaperMapAtlas(world: World, s: GameState): PaperMapAtlas {
  const m = s.map
  const info = mapInfo(world, m.id)
  const def: MapDef = info.def
  const kind = def.kind
  const look = def.look
  const cols = m.w
  const rows = m.h
  const mapPxW = cols * T
  const mapPxH = rows * T
  const near = atlasBeyond(world, m.id)
  const ownExits = exitTiles(world, m.id)
  // Paperwood (`look === 'paper'`) paints its ruled-label pencil lettering directly in `zones/pw/lettering.ts`
  // rather than as glowing neon roof decals — skip neon decal light pools & baking there.
  const neonDecals = (d: Decal[] | undefined) => (look === 'paper' ? undefined : d)
  const allDecalsMeta = buildDecalMeta(neonDecals(def.decals), mapPxW, mapPxH)
  let shownDecals = neonDecals(decalsShown(world, s))
  let decalMetas = buildDecalMeta(shownDecals, mapPxW, mapPxH)

  // 1. Official `classic` base tile layer + static/live ground canvases.
  const baseLayer: TileLayer = createTileLayer(world, m, 'base', false)
  const groundStaticCanvas = makeCanvas(mapPxW, mapPxH)
  const groundStaticCtx = groundStaticCanvas.getContext('2d')!
  groundStaticCtx.imageSmoothingEnabled = false

  const groundCanvas = makeCanvas(mapPxW, mapPxH)
  const groundCtx = groundCanvas.getContext('2d')!
  groundCtx.imageSmoothingEnabled = false

  // 2. Spotless architecture canvases: base (no decals), static (base + lit decals), and live composited.
  const archBaseCanvas = makeCanvas(mapPxW, mapPxH)
  const archBaseCtx = archBaseCanvas.getContext('2d')!
  archBaseCtx.imageSmoothingEnabled = false

  const archStaticCanvas = makeCanvas(mapPxW, mapPxH)
  const archStaticCtx = archStaticCanvas.getContext('2d')!
  archStaticCtx.imageSmoothingEnabled = false

  const archCanvas = makeCanvas(mapPxW, mapPxH)
  const archCtx = archCanvas.getContext('2d')!
  archCtx.imageSmoothingEnabled = false

  const emissiveStaticCanvas = makeCanvas(mapPxW, mapPxH)
  const emissiveStaticCtx = emissiveStaticCanvas.getContext('2d')!
  emissiveStaticCtx.imageSmoothingEnabled = false

  const emissiveCanvas = makeCanvas(mapPxW, mapPxH)
  const emissiveCtx = emissiveCanvas.getContext('2d')!
  emissiveCtx.imageSmoothingEnabled = false

  // 3. Compact die-cut tile-standee atlas (dynamically sized tightly to slot count on bake!).
  let cutW = 512
  let cutH = 64
  const cutoutCanvas = makeCanvas(cutW, cutH)
  const cutoutCtx = cutoutCanvas.getContext('2d')!
  cutoutCtx.imageSmoothingEnabled = false

  const cutoutEmissiveCanvas = makeCanvas(cutW, cutH)
  const cutoutEmissiveCtx = cutoutEmissiveCanvas.getContext('2d')!
  cutoutEmissiveCtx.imageSmoothingEnabled = false

  // Scratch canvas for painting one cutout cell cleanly (`willReadFrequently` optimizes software readback).
  const scratchCanvas = makeCanvas(CUTOUT_CELL_W, CUTOUT_CELL_H)
  const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true })!
  scratchCtx.imageSmoothingEnabled = false
  const emissiveImgScratch = cutoutEmissiveCtx.createImageData(CUTOUT_CELL_W, CUTOUT_CELL_H)

  // Tiny 1×1 dummy canvas strictly for collecting visible tile lights without touching GPU textures.
  const lightDummyCanvas = makeCanvas(1, 1)
  const lightDummyCtx = lightDummyCanvas.getContext('2d')!

  // Reusable small patch canvases/textures for WebGL2 `texSubImage2D` dirty-rect sub-uploads
  // (never bound to a mesh so `renderer.copyTextureToTexture` uses direct `texSubImage2D`!).
  const patch16Canvas = makeCanvas(T, T)
  const patch16Ctx = patch16Canvas.getContext('2d')!
  patch16Ctx.imageSmoothingEnabled = false
  const patch16Tex = makeNearestTexture(patch16Canvas, true)

  const patchCutoutCanvas = makeCanvas(CUTOUT_CELL_W, CUTOUT_CELL_H)
  const patchCutoutCtx = patchCutoutCanvas.getContext('2d')!
  patchCutoutCtx.imageSmoothingEnabled = false
  const patchCutoutTex = makeNearestTexture(patchCutoutCanvas, true)

  const patchDynCanvas = makeCanvas(64, 64)
  const patchDynCtx = patchDynCanvas.getContext('2d')!
  patchDynCtx.imageSmoothingEnabled = false
  const patchDynTex = makeNearestTexture(patchDynCanvas, true)
  const tmpSubPos = new THREE.Vector2()

  /** Upload only the dirty pixel rect `(x, y, w, h)` to GPU via `copyTextureToTexture` (`texSubImage2D`). */
  function uploadSubRect(
    renderer: THREE.WebGLRenderer | undefined,
    srcCanvas: HTMLCanvasElement,
    dstTexture: THREE.CanvasTexture,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
  ): void {
    const x0 = Math.max(0, Math.min(srcCanvas.width, Math.floor(rx)))
    const y0 = Math.max(0, Math.min(srcCanvas.height, Math.floor(ry)))
    const x1 = Math.max(x0, Math.min(srcCanvas.width, Math.ceil(rx + rw)))
    const y1 = Math.max(y0, Math.min(srcCanvas.height, Math.ceil(ry + rh)))
    const w = x1 - x0
    const h = y1 - y0
    if (w <= 0 || h <= 0) return

    if (!renderer || w * h >= srcCanvas.width * srcCanvas.height * 0.65) {
      dstTexture.needsUpdate = true
      return
    }

    let pCtx: CanvasRenderingContext2D
    let pTex: THREE.CanvasTexture
    if (w === T && h === T) {
      pCtx = patch16Ctx
      pTex = patch16Tex
    } else if (w === CUTOUT_CELL_W && h === CUTOUT_CELL_H) {
      pCtx = patchCutoutCtx
      pTex = patchCutoutTex
    } else {
      if (patchDynCanvas.width !== w || patchDynCanvas.height !== h) {
        patchDynCanvas.width = w
        patchDynCanvas.height = h
        patchDynCtx.imageSmoothingEnabled = false
      }
      pCtx = patchDynCtx
      pTex = patchDynTex
    }

    pCtx.clearRect(0, 0, w, h)
    pCtx.drawImage(srcCanvas, x0, y0, w, h, 0, 0, w, h)
    tmpSubPos.set(x0, srcCanvas.height - y0 - h)
    renderer.copyTextureToTexture(pTex, dstTexture, null, tmpSubPos)
  }

  const groundTexture = makeNearestTexture(groundCanvas, true)
  const archTexture = makeNearestTexture(archCanvas, true)
  const emissiveTexture = makeNearestTexture(emissiveCanvas, true)
  const cutoutTexture = makeNearestTexture(cutoutCanvas, true)
  const cutoutEmissiveTexture = makeNearestTexture(cutoutEmissiveCanvas, true)

  const tiers: PaperTier[] = new Array(cols * rows)
  const elevations = new Float32Array(cols * rows)
  const buildingMask = new Uint8Array(cols * rows)
  const wallMask = new Uint8Array(cols * rows)
  const standeeMask = new Uint8Array(cols * rows)
  const flatLiveMask = new Uint8Array(cols * rows)
  const liveArchMask = new Uint8Array(cols * rows)
  let buildings: BuildingBox[] = []
  let cutouts: TileCutoutInstance[] = []
  let liveSlots: CutoutSlot[] = []
  let viewBlocks: ViewBlockCell[] = []

  // Dirty-rect tracking so idle frames perform 0 full-canvas wipes & 0 GPU texture uploads!
  let prevGroundDirtyRect: PxRect | null = null
  let prevLiveArchRects: PxRect[] = []
  let prevDecalDirtyRects: PxRect[] = []
  let lastFlatLiveKey = ''
  let lastFloorMarkKey = ''
  /** Something of `drawFloorMarks` is on the ground picture, to be taken off when its cause has gone. */
  let marksShown = false
  let lastLiveArchKey = ''
  const scratchLights: Light[] = []
  const currLiveArchRects: PxRect[] = []
  const currDecalDirtyRects: PxRect[] = []
  const visibleLiveArchCoords: number[] = []

  let ground: MapGround | null = null
  const handmade = HANDMADE[m.id]

  const atFor = (tx: number, ty: number) => (dx: number, dy: number) => tileAtMap(m, kind, tx + dx, ty + dy, near)

  /** Classify every cell's structural tier, elevation, masks, and building rectangles. */
  function classifyMap(state: GameState): void {
    const map = state.map
    buildingMask.fill(0)
    wallMask.fill(0)
    standeeMask.fill(0)
    flatLiveMask.fill(0)
    liveArchMask.fill(0)
    buildings = findBuildings(map, kind)
    viewBlocks = []

    for (const b of buildings) {
      if (map.id === 'overworld' && b.doorCols.length) {
        const to = info.warps.find(w => w.y === b.y1 && b.doorCols.includes(w.x))?.to
        if (to === 'vip' || to === 'arcade') b.hall = to
      }
      for (let y = b.y0; y <= b.y1; y++) {
        for (let x = b.x0; x <= b.x1; x++) {
          buildingMask[y * cols + x] = 1
        }
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x
        // (A hole is torn in the ground and lies level with it: `../drop.ts`.)
        const t = map.tiles[idx] === 'O' ? '.' : map.tiles[idx]!
        const at = atFor(x, y)
        const rise = map.terrain ? Math.max(0, terrainRise(map, x, y)) * TERRAIN_STEP_Y : 0

        let tier: PaperTier
        if (buildingMask[idx]) {
          tier = 'building'
        } else if (isWallChar(t) || isDoorChar(t)) {
          tier = 'wall'
          wallMask[idx] = 1
        } else if (kind !== 'overworld' && t === 'D' && isWallChar(at(-1, 0)) && isWallChar(at(1, 0)) && !isWallChar(at(0, 1)) && at(0, 1) !== 'D') {
          tier = 'wall'
          wallMask[idx] = 1
        } else if (t === '~' || t === 'ω') {
          tier = 'water'
        } else if (t === '=' || t === 'f') {
          tier = 'plaza'
        } else {
          const gk = groundKindOf(kind, t, at)
          if (gk === 'sand') tier = 'sand'
          else if (gk === 'grass') tier = 'grass'
          else if (gk === 'path') tier = 'plaza'
          else if (kind === 'interior' && carpet(t, at)) {
            tier = 'plaza'
          } else {
            tier = 'floor'
          }
        }

        tiers[idx] = tier
        elevations[idx] = tierHeight(kind, tier, t, handmade?.level) + rise

        if ((buildingMask[idx] || wallMask[idx]) && (t === 'M' || t === 'X')) {
          liveArchMask[idx] = 1
        }

        // The blocks of one side of the tape ('□', '◇') are the zone's to build (`zones/blocks.ts`).
        if (!ownExits.has(idx) && !buildingMask[idx] && !wallMask[idx]) {
          if (isViewBlock(t)) {
            viewBlocks.push({ col: x, row: y, shape: t === '□' ? 'square' : 'diamond' })
          } else {
            let stands = STANDING_TILES.has(t)
            if (!stands && t === 'M' && kind !== 'overworld') stands = true
            if (!stands && (t === 'P' || t === 'C') && raised(world, map, x, y)) stands = true
            if (stands) {
              standeeMask[idx] = 1
            } else if (t !== '~' && t !== 'ω') {
              if (FLAT_LIVE_TILES.has(t) || (look === 'lab' && t === 'x')) {
                flatLiveMask[idx] = 1
              }
            }
          }
        }
      }
    }
  }

  /** Paint static base ground + flat ground objects (`FLAT_OBJECT_TILES`) into `groundStaticCanvas`. */
  function bakeGroundStatic(map: MapState): void {
    if (ground) {
      ground.paint(map, groundStaticCtx)
      showGround()
      return
    }
    groundStaticCtx.clearRect(0, 0, mapPxW, mapPxH)
    groundStaticCtx.drawImage(baseLayer.canvas, 0, 0)
    // Solidify wood deck backing under raised '=' pier/bridge cards so water pixels don't bake onto the elevated deck.
    groundStaticCtx.fillStyle = '#472536'
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (map.tiles[y * cols + x] === '=') {
          groundStaticCtx.fillRect(x * T, y * T, T, T)
        }
      }
    }
    const tileFn = (tx: number, ty: number) => tileAtMap(map, kind, tx, ty, near)
    setTerrainPaint(map, false)
    paintField(
      kind,
      look,
      groundStaticCtx,
      tileFn,
      (tx, ty) => {
        if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return false
        const t = map.tiles[ty * cols + tx]!
        if (FLAT_OBJECT_TILES.has(t)) return true
        if (map.terrain && isTerrainChar(t)) return true
        return false
      },
      0,
      0,
      cols - 1,
      rows - 1,
      0,
      0,
      'objects',
    )
    setTerrainPaint(null)
    if (kind === 'overworld') { paintShores(map); markPaths(map) }
    markPlates(map)
    showGround()
  }

  /** Half lets through what is under it (`runs`: x, y and width, one after another). The paper's shader reads that off the ground's print and draws those pixels in phosphor on Side B (`FRAG_FINISH_PATCH`, `paperShader.ts`); on Side A they are the ink they were. */
  function phosphorLine(runs: number[]): void {
    groundStaticCtx.globalCompositeOperation = 'destination-out'
    groundStaticCtx.fillStyle = 'rgba(0,0,0,0.5)'
    for (let i = 0; i < runs.length; i += 3) groundStaticCtx.fillRect(runs[i]!, runs[i + 1]!, runs[i + 2]!, 1)
    groundStaticCtx.globalCompositeOperation = 'source-over'
  }

  /** The line along a path's edge (`overgrow`, `../tiles.ts`) is lit on Side B, so that the roads do not go out with the day. */
  function markPaths(map: MapState, rx0 = 0, ry0 = 0, rx1 = cols - 1, ry1 = rows - 1): void {
    if (map.terrain) return
    const line: number[] = []
    for (let ty = ry0; ty <= ry1; ty++) for (let tx = rx0; tx <= rx1; tx++) {
      const t = map.tiles[ty * cols + tx]!
      if (tiers[ty * cols + tx] !== 'plaza' || t === '=' || onTerrace(tx, ty) || onStairs(tx, ty)) continue
      overgrow(tx, ty, atFor(tx, ty), (x, y, w, rim) => { if (rim) line.push(tx * T + x, ty * T + y, w) })
    }
    phosphorLine(line)
  }

  /** A plate's rim (`plateBase`, `../tiles.ts`) too, or nobody would see one there. */
  function markPlates(map: MapState, rx0 = 0, ry0 = 0, rx1 = cols - 1, ry1 = rows - 1): void {
    const rim: number[] = []
    for (let ty = ry0; ty <= ry1; ty++) for (let tx = rx0; tx <= rx1; tx++) {
      if (map.tiles[ty * cols + tx] !== '_') continue
      const [x, y] = [tx * T + 2, ty * T + 2]
      rim.push(x, y, 12, x, y + 11, 12)
      for (let v = 1; v < 11; v++) rim.push(x, y + v, 1, x + 11, y + v, 1)
    }
    phosphorLine(rim)
  }

  /** Where land meets water it has been torn: a ragged cut edge on the land's own pixels, and the ink line inside it. (A beach has its foam.) */
  function paintShores(map: MapState, rx0 = 0, ry0 = 0, rx1 = cols - 1, ry1 = rows - 1): void {
    const wet = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && map.tiles[y * cols + x] === '~'
    const line: number[] = []
    for (let ty = ry0; ty <= ry1; ty++) for (let tx = rx0; tx <= rx1; tx++) {
      const tier = tiers[ty * cols + tx]
      if ((tier !== 'grass' && tier !== 'plaza') || map.tiles[ty * cols + tx] === '=') continue
      const [n, s, w, e] = [wet(tx, ty - 1), wet(tx, ty + 1), wet(tx - 1, ty), wet(tx + 1, ty)]
      if (!(n || s || w || e)) continue
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const X = tx * T + x
        const Y = ty * T + y
        // (How far this pixel is from the water, each side with its own bites.)
        const d = Math.min(n ? y - torn(X, ty) : 99, s ? T - 1 - y - torn(X, ty + 1) : 99, w ? x - torn(Y, tx + 500) : 99, e ? T - 1 - x - torn(Y, tx + 501) : 99)
        if (d > 1) continue
        groundStaticCtx.fillStyle = d < 1 ? '#c8ac98' : '#1a1430'
        groundStaticCtx.fillRect(X, Y, 1, 1)
        if (d === 0) line.push(X, Y, 1)
      }
    }
    phosphorLine(line)
  }

  /** Copy static ground into live `groundCanvas` and upload ONCE per map version. */
  function showGround(): void {
    groundCtx.clearRect(0, 0, mapPxW, mapPxH)
    groundCtx.drawImage(groundStaticCanvas, 0, 0)
    prevGroundDirtyRect = null
    lastFlatLiveKey = ''
    lastFloorMarkKey = ''
    groundTexture.needsUpdate = true
  }

  /**
   * Fast decal-only update (e.g. Side A <-> Side B cassette flip revealing/hiding phosphor decals):
   * patches ONLY the tiny old + new decal pixel rects on `archStatic`/`emissiveStatic`/`arch`/`emissive`
   * and sub-uploads them (<10 KB vs ~15.5 MB full-map rebuild + 0 3D mesh/forest rebuilds).
   */
  function patchDecalsOnly(newDecals: Decal[] | undefined, renderer?: THREE.WebGLRenderer): void {
    const dirty: PxRect[] = []
    for (let i = 0; i < decalMetas.length; i++) {
      const r = decalMetas[i]!.rect
      if (r.w > 0 && r.h > 0) dirty.push(r)
    }
    for (let i = 0; i < prevDecalDirtyRects.length; i++) {
      const r = prevDecalDirtyRects[i]!
      if (r.w > 0 && r.h > 0) dirty.push(r)
    }
    shownDecals = newDecals
    decalMetas = buildDecalMeta(newDecals, mapPxW, mapPxH)
    for (let i = 0; i < decalMetas.length; i++) {
      const r = decalMetas[i]!.rect
      if (r.w > 0 && r.h > 0) dirty.push(r)
    }
    prevDecalDirtyRects = []
    lastLiveArchKey = ''
    if (dirty.length === 0) return

    for (let i = 0; i < dirty.length; i++) {
      const r = dirty[i]!
      archStaticCtx.drawImage(archBaseCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h)
      emissiveStaticCtx.clearRect(r.x, r.y, r.w, r.h)
      copyEmissivePixels(archBaseCtx, emissiveStaticCtx, r.x, r.y, r.w, r.h)
    }
    if (shownDecals && decalMetas.length > 0) {
      let hasNewRect = false
      archStaticCtx.save()
      emissiveStaticCtx.save()
      archStaticCtx.beginPath()
      emissiveStaticCtx.beginPath()
      for (let i = 0; i < decalMetas.length; i++) {
        const r = decalMetas[i]!.rect
        if (r.w > 0 && r.h > 0) {
          archStaticCtx.rect(r.x, r.y, r.w, r.h)
          emissiveStaticCtx.rect(r.x, r.y, r.w, r.h)
          hasNewRect = true
        }
      }
      if (hasNewRect) {
        archStaticCtx.clip()
        emissiveStaticCtx.clip()
        const staticDecalFrame = { t: 0, reduced: true, maxW: mapPxW }
        scratchLights.length = 0
        drawDecals(archStaticCtx, shownDecals, 0, 0, mapPxW, mapPxH, staticDecalFrame, scratchLights)
        scratchLights.length = 0
        drawDecals(emissiveStaticCtx, shownDecals, 0, 0, mapPxW, mapPxH, staticDecalFrame, scratchLights)
      }
      archStaticCtx.restore()
      emissiveStaticCtx.restore()
    }
    for (let i = 0; i < dirty.length; i++) {
      const r = dirty[i]!
      archCtx.drawImage(archStaticCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h)
      emissiveCtx.drawImage(emissiveStaticCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h)
      uploadSubRect(renderer, archCanvas, archTexture, r.x, r.y, r.w, r.h)
      uploadSubRect(renderer, emissiveCanvas, emissiveTexture, r.x, r.y, r.w, r.h)
    }
    watchInk(archStaticCanvas)
    watchInk(emissiveStaticCanvas)
  }

  /** True if `t` at `(tx, ty)` is a safe open flat tile (neither structural wall/water/building nor a standing cutout). */
  function isSafeFlatTile(map: MapState, tx: number, ty: number, t: TileChar, allowWallMask = false): boolean {
    const idx = ty * cols + tx
    if (buildingMask[idx] || (!allowWallMask && wallMask[idx]) || ownExits.has(idx)) return false
    const ownTiles = lookOf(look).zone
    if (
      isWallChar(t) || isDoorChar(t) || isBuilding(t) || t === 'D' ||
      t === '~' || t === 'ω' || t === '=' || t === 'T' || t === 'O' ||
      t === 'P' || t === 'C' ||
      isViewBlock(t) || isTerrainChar(t) || isRamp(t) ||
      !!handmade?.tiles?.includes(t) || !!ownTiles?.(t, tx, ty) ||
      RUN_TILES.has(t) || LIVE_STANDING_TILES.has(t) || STANDING_TILES.has(t)
    ) return false
    if (isArchTile(map, kind, tx, ty)) return false
    return true
  }

  /** True if a tile mutation at `(tx, ty)` from `oldT` to `newT` is a local non-structural ground/cutout removal (e.g. cut bush, smashed pot, bombed boulder). */
  function isLocalNonStructuralChange(map: MapState, tx: number, ty: number, oldT: TileChar, newT: TileChar): boolean {
    const idx = ty * cols + tx
    if (buildingMask[idx] || wallMask[idx] || ownExits.has(idx)) return false
    const ownTiles = lookOf(look).zone
    const unsafe = (t: TileChar): boolean =>
      isWallChar(t) || isDoorChar(t) || isBuilding(t) || t === 'D' ||
      t === '~' || t === 'ω' || t === '=' || t === 'T' || t === 'O' ||
      t === 'P' || t === 'C' ||
      isViewBlock(t) || isTerrainChar(t) || isRamp(t) ||
      !!handmade?.tiles?.includes(t) || !!ownTiles?.(t, tx, ty) ||
      RUN_TILES.has(t) || LIVE_STANDING_TILES.has(t)
    if (unsafe(oldT) || unsafe(newT)) return false
    // `newT` must not introduce a new standing cutout (no cutout atlas re-pack needed).
    if (STANDING_TILES.has(newT)) return false
    // Ensure neither old nor new tile is classified as an extruded arch tile.
    if (isArchTile(map, kind, tx, ty)) return false
    return true
  }

  /** Patch only the 3×3 neighborhoods of local removals, relocated push-blocks/mirrors, and opened doors/gates. */
  function patchLocalTiles(
    map: MapState,
    plan: LocalTilePatchPlan,
    renderer?: THREE.WebGLRenderer,
  ): { groundDirty: boolean; archDirty: boolean; cutoutsDirty: boolean } {
    updateTileLayer(baseLayer, world, map)
    const tileFn = (qx: number, qy: number) => tileAtMap(map, kind, qx, qy, near)
    let groundDirty = false
    let archDirty = false
    let cutoutsDirty = false

    const movedToSet = new Set<number>()
    const dropSet = new Set<number>([...plan.removals, ...plan.doorOpens])

    for (const idx of plan.doorOpens) {
      wallMask[idx] = 0
      standeeMask[idx] = 0
      archDirty = true
      groundDirty = true
    }

    for (const mv of plan.moves) {
      const fromTx = mv.fromIdx % cols
      const fromTy = Math.floor(mv.fromIdx / cols)
      const toTx = mv.toIdx % cols
      const toTy = Math.floor(mv.toIdx / cols)
      const inst = cutouts.find(c => c.col === fromTx && c.row === fromTy && c.tile === mv.tile)
      if (inst) {
        inst.col = toTx
        inst.row = toTy
        if (inst.slot.live) {
          inst.slot.tx = toTx
          inst.slot.ty = toTy
          inst.slot.lastFrameKey = ''
        }
        cutoutsDirty = true
      }
      standeeMask[mv.fromIdx] = 0
      standeeMask[mv.toIdx] = 1
      movedToSet.add(mv.toIdx)
    }

    if (dropSet.size > 0 && cutouts.length > 0) {
      let write = 0
      for (let i = 0; i < cutouts.length; i++) {
        const c = cutouts[i]!
        if (dropSet.has(c.row * cols + c.col)) {
          cutoutsDirty = true
          continue
        }
        cutouts[write++] = c
      }
      if (write !== cutouts.length) cutouts.length = write
    }

    const allChanged: number[] = [
      ...plan.removals,
      ...plan.doorOpens,
      ...plan.moves.flatMap(m => [m.fromIdx, m.toIdx]),
    ]

    for (let ci = 0; ci < allChanged.length; ci++) {
      const idx = allChanged[ci]!
      const tx = idx % cols
      const ty = Math.floor(idx / cols)
      const bx0 = Math.max(0, tx - 1)
      const by0 = Math.max(0, ty - 1)
      const bx1 = Math.min(cols - 1, tx + 1)
      const by1 = Math.min(rows - 1, ty + 1)

      // Update ground tier / elevation / flatLiveMask in the 3×3 neighborhood.
      for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
          const nIdx = y * cols + x
          if (buildingMask[nIdx] || wallMask[nIdx]) continue
          const t = map.tiles[nIdx] === 'O' ? '.' : map.tiles[nIdx]!
          const at = atFor(x, y)
          const rise = map.terrain ? Math.max(0, terrainRise(map, x, y)) * TERRAIN_STEP_Y : 0
          let tier: PaperTier
          if (t === '~' || t === 'ω') tier = 'water'
          else if (t === '=' || t === 'f') tier = 'plaza'
          else {
            const gk = groundKindOf(kind, t, at)
            if (gk === 'sand') tier = 'sand'
            else if (gk === 'grass') tier = 'grass'
            else if (gk === 'path') tier = 'plaza'
            else if (kind === 'interior' && carpet(t, at)) {
              tier = 'plaza'
            } else {
              tier = 'floor'
            }
          }
          const elev = tierHeight(kind, tier, t, handmade?.level) + rise
          if (tiers[nIdx] !== tier || elevations[nIdx] !== elev) {
            tiers[nIdx] = tier
            elevations[nIdx] = elev
            groundDirty = true
          }
          if (nIdx === idx) {
            if (!movedToSet.has(nIdx)) standeeMask[nIdx] = 0
            flatLiveMask[nIdx] = (!movedToSet.has(nIdx) && t !== '~' && t !== 'ω' && (FLAT_LIVE_TILES.has(t) || (look === 'lab' && t === 'x'))) ? 1 : 0
          }
        }
      }

      const rx = bx0 * T
      const ry = by0 * T
      const rw = (bx1 - bx0 + 1) * T
      const rh = (by1 - by0 + 1) * T
      groundStaticCtx.clearRect(rx, ry, rw, rh)
      groundStaticCtx.drawImage(baseLayer.canvas, rx, ry, rw, rh, rx, ry, rw, rh)
      groundStaticCtx.fillStyle = '#472536'
      for (let y = by0; y <= by1; y++) {
        for (let x = bx0; x <= bx1; x++) {
          if (map.tiles[y * cols + x] === '=') groundStaticCtx.fillRect(x * T, y * T, T, T)
        }
      }
      setTerrainPaint(map, false)
      paintField(
        kind,
        look,
        groundStaticCtx,
        tileFn,
        (qx, qy) => {
          if (qx < bx0 || qy < by0 || qx > bx1 || qy > by1) return false
          const t = map.tiles[qy * cols + qx]!
          return FLAT_OBJECT_TILES.has(t) || (!!map.terrain && isTerrainChar(t))
        },
        bx0,
        by0,
        bx1,
        by1,
        0,
        0,
        'objects',
      )
      setTerrainPaint(null)
      if (kind === 'overworld') { paintShores(map, bx0, by0, bx1, by1); markPaths(map, bx0, by0, bx1, by1) }
      markPlates(map, bx0, by0, bx1, by1)

      groundCtx.clearRect(rx, ry, rw, rh)
      groundCtx.drawImage(groundStaticCanvas, rx, ry, rw, rh, rx, ry, rw, rh)
      uploadSubRect(renderer, groundCanvas, groundTexture, rx, ry, rw, rh)
    }

    // Sub-patch ONLY the 3×3 arch + emissive rects around any opened door/gate (avoids full 4.6 MB arch rebuild!).
    if (plan.doorOpens.length > 0) {
      const staticDecalFrame = { t: 0, reduced: true, maxW: mapPxW }
      for (const idx of plan.doorOpens) {
        const tx = idx % cols
        const ty = Math.floor(idx / cols)
        const bx0 = Math.max(0, tx - 1)
        const by0 = Math.max(0, ty - 1)
        const bx1 = Math.min(cols - 1, tx + 1)
        const by1 = Math.min(rows - 1, ty + 1)
        const rx = bx0 * T
        const ry = by0 * T
        const rw = (bx1 - bx0 + 1) * T
        const rh = (by1 - by0 + 1) * T

        archBaseCtx.clearRect(rx, ry, rw, rh)
        setTerrainPaint(map, false)
        paintField(
          kind,
          look,
          archBaseCtx,
          tileFn,
          (qx, qy) => qx >= bx0 && qy >= by0 && qx <= bx1 && qy <= by1 && isArchTile(map, kind, qx, qy),
          bx0,
          by0,
          bx1,
          by1,
          0,
          0,
          'objects',
        )
        setTerrainPaint(null)

        archStaticCtx.clearRect(rx, ry, rw, rh)
        archStaticCtx.drawImage(archBaseCanvas, rx, ry, rw, rh, rx, ry, rw, rh)
        emissiveStaticCtx.clearRect(rx, ry, rw, rh)
        copyEmissivePixels(archBaseCtx, emissiveStaticCtx, rx, ry, rw, rh)

        if (shownDecals && decalMetas.length > 0) {
          archStaticCtx.save()
          emissiveStaticCtx.save()
          archStaticCtx.beginPath(); archStaticCtx.rect(rx, ry, rw, rh); archStaticCtx.clip()
          emissiveStaticCtx.beginPath(); emissiveStaticCtx.rect(rx, ry, rw, rh); emissiveStaticCtx.clip()
          scratchLights.length = 0
          drawDecals(archStaticCtx, shownDecals, 0, 0, mapPxW, mapPxH, staticDecalFrame, scratchLights)
          scratchLights.length = 0
          drawDecals(emissiveStaticCtx, shownDecals, 0, 0, mapPxW, mapPxH, staticDecalFrame, scratchLights)
          archStaticCtx.restore()
          emissiveStaticCtx.restore()
        }

        archCtx.clearRect(rx, ry, rw, rh)
        archCtx.drawImage(archStaticCanvas, rx, ry, rw, rh, rx, ry, rw, rh)
        emissiveCtx.clearRect(rx, ry, rw, rh)
        emissiveCtx.drawImage(emissiveStaticCanvas, rx, ry, rw, rh, rx, ry, rw, rh)
        uploadSubRect(renderer, archCanvas, archTexture, rx, ry, rw, rh)
        uploadSubRect(renderer, emissiveCanvas, emissiveTexture, rx, ry, rw, rh)
      }
      lastLiveArchKey = ''
      watchInk(archStaticCanvas)
      watchInk(emissiveStaticCanvas)
    }

    lastFlatLiveKey = ''
    lastFloorMarkKey = ''
    watchInk(baseLayer.canvas)
    watchInk(groundStaticCanvas)
    return { groundDirty, archDirty, cutoutsDirty }
  }

  /** Paint clean architecture tiles + static lit decals once per map version. */
  function bakeArchStatic(map: MapState): void {
    archBaseCtx.clearRect(0, 0, mapPxW, mapPxH)
    const tileFn = (tx: number, ty: number) => tileAtMap(map, kind, tx, ty, near)
    setTerrainPaint(map, false)
    paintField(
      kind,
      look,
      archBaseCtx,
      tileFn,
      (tx, ty) => isArchTile(map, kind, tx, ty),
      0,
      0,
      cols - 1,
      rows - 1,
      0,
      0,
      'objects',
    )
    setTerrainPaint(null)
    // A line of ink round the roof and the front of each house: inside the cream edge its cards are cut with (`terrain.ts`).
    archBaseCtx.fillStyle = '#1a0f2a'
    if (kind === 'overworld') for (const b of buildings) {
      if (b.terrace || b.hall) printTownFront(archBaseCtx, b)
      const [x, w] = [b.x0 * T, (b.x1 + 1 - b.x0) * T]
      for (const [y0, y1] of [[b.y0, b.y0 + b.roofRows], [b.wallTopRow, b.y1 + 1]] as const) {
        const [y, h] = [y0 * T, (y1 - y0) * T]
        if (h > 0) for (const [ax, ay, aw, ah] of [[x, y, w, 1], [x, y + h - 1, w, 1], [x, y, 1, h], [x + w - 1, y, 1, h]] as const) archBaseCtx.fillRect(ax, ay, aw, ah)
      }
    }

    // Static lit architecture + decals (used for instant dirty-rect restoration & zero-upload idle frames).
    archStaticCtx.clearRect(0, 0, mapPxW, mapPxH)
    archStaticCtx.drawImage(archBaseCanvas, 0, 0)
    const staticDecalFrame = { t: 0, reduced: true, maxW: mapPxW }
    scratchLights.length = 0
    drawDecals(archStaticCtx, shownDecals, 0, 0, mapPxW, mapPxH, staticDecalFrame, scratchLights)

    // Static emissive (lit windows/doors/neon trims + lit full-colour decals) baked ONCE per map version.
    emissiveStaticCtx.clearRect(0, 0, mapPxW, mapPxH)
    copyEmissivePixels(archBaseCtx, emissiveStaticCtx, 0, 0, mapPxW, mapPxH)
    scratchLights.length = 0
    drawDecals(emissiveStaticCtx, shownDecals, 0, 0, mapPxW, mapPxH, staticDecalFrame, scratchLights)

    // Copy static into live canvases and upload ONCE.
    archCtx.clearRect(0, 0, mapPxW, mapPxH)
    archCtx.drawImage(archStaticCanvas, 0, 0)
    emissiveCtx.clearRect(0, 0, mapPxW, mapPxH)
    emissiveCtx.drawImage(emissiveStaticCanvas, 0, 0)
    prevLiveArchRects = []
    prevDecalDirtyRects = []
    lastLiveArchKey = ''
    for (const dm of decalMetas) dm.lastState = 0
    archTexture.needsUpdate = true
    emissiveTexture.needsUpdate = true
  }

  /** Compute exact animation frame fingerprint for one live standing tile so unchanged frames skip ALL raster/readback work. */
  function liveCutoutFrameKey(
    state: GameState,
    slot: CutoutSlot,
    t: TileChar,
    time: number,
    reduced: boolean,
  ): string {
    const tx = slot.tx
    const ty = slot.ty
    const tm = reduced ? 0 : time
    switch (t) {
      case 't': {
        if (look === 'lab') {
          const t4 = Math.floor(tm * 4) / 4
          const on = reduced || Math.sin(t4 * 23 + tx * 7) > -0.95 ? 1 : 0
          return `tL:${on}`
        }
        if (kind === 'overworld') {
          if (slot.onBeachSand) {
            const flick = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 9 + tx * 3.1 + ty)
            const lean = reduced ? 0 : Math.round(Math.sin(time * 5 + tx * 1.7))
            const tall = Math.round(flick * 3)
            return `tS:${lean}:${tall}`
          }
          // Overworld street lamps have static pixel art (only their light pool flickers).
          return 'tO:0'
        }
        if (kind === 'dungeon') {
          const flick = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 9 + tx * 3.1 + ty)
          return `tD:${Math.round((flick - 0.7) * 6)}:${reduced ? 0 : Math.round(Math.sin(time * 5 + tx * 1.7) * 0.8)}`
        }
        return 'tI:0'
      }
      case '$': {
        const ch = info.chests.get(ty * cols + tx)
        const open = ch ? has(state, `chest:${ch.id}`) : true
        if (open) return ch?.big ? '$:bo' : '$:o'
        if (reduced) return ch?.big ? '$:bc0' : '$:c0'
        const ph = (time * 0.7 + hash2(tx * 31 + ty, 3, 29)) % 1
        if (ph > 0.22) return ch?.big ? '$:bc0' : '$:c0'
        const arm = Math.max(1, Math.round(Math.sin((ph / 0.22) * Math.PI) * 3))
        return ch?.big ? `$:bc${arm}` : `$:c${arm}`
      }
      case 'c': {
        const st = crystalAt(world, state.map, tx, ty)
        const bob = reduced ? 0 : Math.round(Math.sin(time * 3))
        return `c:${st}:${bob}`
      }
      case 'w': {
        if (tx > 0 && state.map.tiles[ty * cols + (tx - 1)] === 'w') return 'w:r'
        const scroll = Math.floor(tm * 1.5) % 7
        const cur = Math.floor(tm * 2) % 2
        return `w:${scroll}:${cur}`
      }
      case 'b':
        return 'b:0'
      case 'B': {
        const g = Math.round((0.55 + 0.25 * Math.sin(tm * 3 + tx)) * 8)
        return `B:${g}`
      }
      case '}': {
        const flag = info.levers.get(ty * cols + tx)
        return flag && has(state, flag) ? '}:1' : '}:0'
      }
      case 'P':
      case 'C':
        return `${t}:${raised(world, state.map, tx, ty) ? 1 : 0}`
      case 'β':
        return `β:${state.map.phys?.beams.length ? 1 : 0}`
      case 'ρ': {
        const idx = ty * cols + tx
        const lit = !!state.map.phys?.lit.includes(idx)
        const flag = puzzleInfo(info).receivers.get(idx) ?? ''
        const done = !!flag && has(state, flag)
        return `ρ:${lit ? 2 : done ? 1 : 0}`
      }
      case 'ξ': {
        const flag = puzzleInfo(info).valves.get(ty * cols + tx)
        return flag && has(state, flag) ? 'ξ:1' : 'ξ:0'
      }
      case 'I':
        // (The side too: in a past wound by walking the tanks are dry on Side B, `labTiles.ts`.)
        return look === 'lab' ? `IL:${Math.floor(tm * 3 + tx) % 2}:${state.view}` : 'I:0'
      case 'M':
        if (look === 'lab') return `ML:${Math.floor(tm * 4)}`
        return `M:${Math.floor(tm * 4 + tx) % 12}`
      case 'S':
        return look === 'lab' ? `SL:${Math.floor(tm * 2) % 2}` : 'S:0'
      default:
        return `${t}:0`
    }
  }

  /** Paint one tile's static 8-bit classic sprite into its cutout atlas slot + cream scissor-cut border. */
  function paintStaticCutoutIntoSlot(
    slot: CutoutSlot,
    map: MapState,
    tx: number,
    ty: number,
    t: TileChar,
    flushLeft: boolean,
    flushRight: boolean,
  ): void {
    scratchCtx.clearRect(0, 0, CUTOUT_CELL_W, CUTOUT_CELL_H)
    const tileFn = (qx: number, qy: number): TileChar => {
      return tileAtMap(map, kind, qx, qy, near)
    }
    scratchCtx.save()
    scratchCtx.translate(CUTOUT_PAD_X, CUTOUT_PAD_TOP)
    paintField(
      kind,
      look,
      scratchCtx,
      tileFn,
      (qx, qy) => qx === tx && qy === ty,
      tx,
      ty,
      tx,
      ty,
      tx,
      ty,
      'objects',
    )
    scratchCtx.restore()

    if (t === 'S' && (map.id === 'arcade' || map.id === 'nightarcade')) {
      scratchCtx.fillStyle = '#1a0f2a'
      scratchCtx.fillRect(CUTOUT_PAD_X + 1, CUTOUT_PAD_TOP + 1, 14, 15)
      scratchCtx.fillStyle = '#3ff0ff'
      scratchCtx.fillRect(CUTOUT_PAD_X + 3, CUTOUT_PAD_TOP + 3, 10, 6)
      scratchCtx.fillStyle = '#0b0616'
      scratchCtx.fillRect(CUTOUT_PAD_X + 4, CUTOUT_PAD_TOP + 4, 8, 4)
      scratchCtx.fillStyle = '#ffd23f'
      scratchCtx.fillRect(CUTOUT_PAD_X + 5, CUTOUT_PAD_TOP + 5, 6, 1)
      scratchCtx.fillStyle = '#ff2fa0'
      scratchCtx.fillRect(CUTOUT_PAD_X + 5, CUTOUT_PAD_TOP + 7, 4, 1)
    }

    bakePaperCutoutCell(
      scratchCtx,
      cutoutCtx,
      cutoutEmissiveCtx,
      slot.ax,
      slot.ay,
      flushLeft,
      flushRight,
      emissiveImgScratch,
    )
  }

  /** Paint one live cutout slot cleanly (static base + `drawLiveTiles` overlay + 1-pass border/emissive). */
  function paintLiveCutoutIntoSlot(
    state: GameState,
    slot: CutoutSlot,
    time: number,
    reduced: boolean,
    night: number,
  ): void {
    const map = state.map
    const tx = slot.tx
    const ty = slot.ty
    const t = map.tiles[ty * cols + tx]!
    const at = atFor(tx, ty)
    const flushLeft = RUN_TILES.has(t) && at(-1, 0) === t
    const flushRight = RUN_TILES.has(t) && at(1, 0) === t

    scratchCtx.clearRect(0, 0, CUTOUT_CELL_W, CUTOUT_CELL_H)
    scratchCtx.save()
    scratchCtx.translate(CUTOUT_PAD_X, CUTOUT_PAD_TOP)
    const tileFn = (qx: number, qy: number) => tileAtMap(map, kind, qx, qy, near)
    paintField(
      kind,
      look,
      scratchCtx,
      tileFn,
      (qx, qy) => qx === tx && qy === ty,
      tx,
      ty,
      tx,
      ty,
      tx,
      ty,
      'objects',
    )
    scratchLights.length = 0
    drawLiveTiles(
      scratchCtx,
      world,
      state,
      tx * T,
      ty * T,
      T,
      T,
      time,
      scratchLights,
      reduced,
      night,
      'flat',
      true,
    )
    scratchCtx.restore()

    bakePaperCutoutCell(
      scratchCtx,
      cutoutCtx,
      cutoutEmissiveCtx,
      slot.ax,
      slot.ay,
      flushLeft,
      flushRight,
      emissiveImgScratch,
    )
  }

  /**
   * Pack all standing tile cutouts into a tightly-sized power-of-two `cutoutCanvas`
   * (deduplicated static slots + dedicated live slots), slashing atlas upload size 8×–64×.
   */
  function bakeCutoutAtlas(state: GameState): void {
    const map = state.map
    cutouts = []
    liveSlots = []

    interface PendingSlot {
      live: boolean
      tx: number
      ty: number
      t: TileChar
      flushLeft: boolean
      flushRight: boolean
      flushEdges: boolean
      scaleH: number
      onBeachSand: boolean
      slot: CutoutSlot
    }

    const ownTiles = lookOf(look).zone
    const staticCache = new Map<string, CutoutSlot>()
    const pending: PendingSlot[] = []

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x
        if (!standeeMask[idx]) continue
        const t = map.tiles[idx]!
        // The woods are cut in sheets by `forest.ts`.
        if (t === 'T' || handmade?.tiles?.includes(t) || ownTiles?.(t, x, y)) continue
        const isLive = LIVE_STANDING_TILES.has(t) || (look === 'lab' && (t === 'I' || t === 'M' || t === 'S'))

        const at = atFor(x, y)
        const flushLeft = RUN_TILES.has(t) && at(-1, 0) === t
        const flushRight = RUN_TILES.has(t) && at(1, 0) === t
        const flushEdges = flushLeft || flushRight
        const scaleH =
          t === 'i' ? 0.85
            : t === '*' || t === 'o' || t === 'r' ? 0.92
                : 1.0

        let onBeachSand = false
        if (t === 't' && kind === 'overworld') {
          let sandN = 0
          if (at(1, 0) === '-') sandN++
          if (at(-1, 0) === '-') sandN++
          if (at(0, 1) === '-') sandN++
          if (at(0, -1) === '-') sandN++
          onBeachSand = sandN >= 2
        }

        let slot: CutoutSlot | null = null
        if (!isLive) {
          let key: string
          if (RUN_TILES.has(t)) {
            key = `${t}:${flushLeft ? 1 : 0}:${flushRight ? 1 : 0}:${t === '[' || t === 'q' ? (x + y) & 3 : look === 'lab' && t === 'n' ? (x + y * 3) & 3 : 0}`
          } else if (t === 'Y') {
            key = `Y:${hash2(x, y, 61) > 0.5 ? 1 : 0}`
          } else if (t === 'S' && (map.id === 'arcade' || map.id === 'nightarcade')) {
            key = 'S:marquee'
          } else {
            key = `${t}:${(x * 7 + y * 11) & 1}`
          }
          slot = staticCache.get(key) ?? null
          if (!slot) {
            slot = { ax: 0, ay: 0, aw: CUTOUT_CELL_W, ah: CUTOUT_CELL_H, u0: 0, v0: 0, u1: 0, v1: 0, live: false, tx: x, ty: y, flushEdges, scaleH, lastFrameKey: '', onBeachSand }
            staticCache.set(key, slot)
            pending.push({ live: false, tx: x, ty: y, t, flushLeft, flushRight, flushEdges, scaleH, onBeachSand, slot })
          }
        } else {
          slot = { ax: 0, ay: 0, aw: CUTOUT_CELL_W, ah: CUTOUT_CELL_H, u0: 0, v0: 0, u1: 0, v1: 0, live: isLive, tx: x, ty: y, flushEdges, scaleH, lastFrameKey: '', onBeachSand }
          pending.push({ live: isLive, tx: x, ty: y, t, flushLeft, flushRight, flushEdges, scaleH, onBeachSand, slot })
          if (isLive) liveSlots.push(slot)
        }

        cutouts.push({
          col: x,
          row: y,
          tile: t,
          slot,
          hideWhenMoving: t === 'b' || t === 'B' || t === 'μ' || t === 'ν',
        })
      }
    }

    // Choose compact power-of-two atlas dimensions fitting all `pending.length` slots.
    const slotCount = Math.max(1, pending.length)
    cutW = slotCount <= 21 * 8 ? 512 : 1024
    const colsPerRow = Math.floor(cutW / CUTOUT_CELL_W)
    const rowsUsed = Math.ceil(slotCount / colsPerRow)
    cutH = Math.min(1024, nextPow2(Math.max(CUTOUT_CELL_H, rowsUsed * CUTOUT_CELL_H)))
    if (cutoutCanvas.width !== cutW || cutoutCanvas.height !== cutH) {
      // (The GPU keeps a texture at the size it was first sent with: given back, it is made anew at this one.)
      cutoutTexture.dispose()
      cutoutEmissiveTexture.dispose()
      cutoutCanvas.width = cutW
      cutoutCanvas.height = cutH
      cutoutEmissiveCanvas.width = cutW
      cutoutEmissiveCanvas.height = cutH
      cutoutCtx.imageSmoothingEnabled = false
      cutoutEmissiveCtx.imageSmoothingEnabled = false
    } else {
      cutoutCtx.clearRect(0, 0, cutW, cutH)
      cutoutEmissiveCtx.clearRect(0, 0, cutW, cutH)
    }

    const maxSlots = colsPerRow * Math.floor(cutH / CUTOUT_CELL_H)

    for (let si = 0; si < pending.length && si < maxSlots; si++) {
      const p = pending[si]!
      const sx = (si % colsPerRow) * CUTOUT_CELL_W
      const sy = Math.floor(si / colsPerRow) * CUTOUT_CELL_H
      p.slot.ax = sx
      p.slot.ay = sy
      p.slot.u0 = sx / cutW
      p.slot.u1 = (sx + CUTOUT_CELL_W) / cutW
      p.slot.v1 = 1 - sy / cutH
      p.slot.v0 = 1 - (sy + CUTOUT_CELL_H) / cutH

      if (p.live) {
        paintLiveCutoutIntoSlot(state, p.slot, 0, false, 0)
        p.slot.lastFrameKey = liveCutoutFrameKey(state, p.slot, p.t, 0, false)
      } else {
        paintStaticCutoutIntoSlot(p.slot, map, p.tx, p.ty, p.t, p.flushLeft, p.flushRight)
      }
    }

    cutoutTexture.needsUpdate = true
    cutoutEmissiveTexture.needsUpdate = true
  }

  /**
   * Viewport-culled, animation-fingerprinted live cutout updater:
   * Only checks slots visible within `[x0..x1, y0..y1]`, skips any slot whose discrete
   * 8-bit frame key is unchanged (e.g. static overworld street lamps, quiet chests),
   * and uploads `cutoutTexture` / `cutoutEmissiveTexture` ONLY when at least one cell changed.
   */
  function updateVisibleLiveCutouts(
    state: GameState,
    time: number,
    reduced: boolean,
    night: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    renderer?: THREE.WebGLRenderer,
  ): boolean {
    if (liveSlots.length === 0) return false
    const map = state.map
    let anyChanged = false
    const vx0 = x0 - 2
    const vy0 = y0 - 2
    const vx1 = x1 + 2
    const vy1 = y1 + 2

    for (let i = 0; i < liveSlots.length; i++) {
      const slot = liveSlots[i]!
      if (slot.tx < vx0 || slot.tx > vx1 || slot.ty < vy0 || slot.ty > vy1) continue
      const t = map.tiles[slot.ty * cols + slot.tx]!
      const key = liveCutoutFrameKey(state, slot, t, time, reduced)
      if (key === slot.lastFrameKey) continue
      slot.lastFrameKey = key
      paintLiveCutoutIntoSlot(state, slot, time, reduced, night)
      if (renderer) {
        uploadSubRect(renderer, cutoutCanvas, cutoutTexture, slot.ax, slot.ay, CUTOUT_CELL_W, CUTOUT_CELL_H)
        uploadSubRect(renderer, cutoutEmissiveCanvas, cutoutEmissiveTexture, slot.ax, slot.ay, CUTOUT_CELL_W, CUTOUT_CELL_H)
      }
      anyChanged = true
    }

    if (anyChanged && !renderer) {
      cutoutTexture.needsUpdate = true
      cutoutEmissiveTexture.needsUpdate = true
    }
    return anyChanged
  }

  /**
   * Fast exact classification of `drawFloorMarks` inside `[x0..x1, y0..y1]`:
   * - `'live'`: animated echo ring, pulsing empty pot stand (`tile !== 'o'`), or live enemy stencil/floor paint.
   * - `'static'`: only intact static pot stands (`tile === 'o'`) or reduced-motion marks — paint once per viewport/version, 0 uploads while idle!
   * - `'none'`: nothing on the floor.
   */
  function floorMarksMode(state: GameState, x0: number, y0: number, x1: number, y1: number, reduced: boolean): 'none' | 'static' | 'live' {
    let hasStatic = false
    if (state.echo !== null) {
      if (!reduced) return 'live'
      hasStatic = true
    }
    const map = state.map
    const dungeon = kind === 'dungeon'

    if (info.stands.length > 0) {
      for (let i = 0; i < info.stands.length; i++) {
        const idx = info.stands[i]!
        const tx = idx % cols
        const ty = Math.floor(idx / cols)
        if (tx < x0 || tx > x1 || ty < y0 || ty > y1) continue
        if (dungeon && cellIndex(info, tx + 0.5, ty + 0.5) !== state.zoneIndex && !state.scroll) continue
        if (map.tiles[idx] !== 'o' && !reduced) return 'live'
        hasStatic = true
      }
    }

    if (map.enemies.length > 0) {
      for (let i = 0; i < map.enemies.length; i++) {
        const e = map.enemies[i]!
        if (e.dead) continue
        if (dungeon && e.cell !== state.zoneIndex) continue
        if (e.x < x0 - 8 || e.x > x1 + 8 || e.y < y0 - 8 || e.y > y1 + 8) continue
        if (stencilsOf(e).length > 0 || foePic(e.kind)?.floor?.(e, 0)) return 'live'
      }
    }
    return hasStatic ? 'static' : 'none'
  }

  /** Collect live-tile lights via `drawLiveTiles`, stripping Neon Coast `:` flower glows on matte `look === 'paper'` maps (Paperwood's ruled label). */
  function collectLiveTileLights(
    g: CanvasRenderingContext2D,
    state: GameState,
    x: number,
    y: number,
    w: number,
    h: number,
    time: number,
    lights: Light[],
    reduced: boolean,
    night: number,
  ): void {
    const before = lights.length
    drawLiveTiles(g, world, state, x, y, w, h, time, lights, reduced, night)
    if (look !== 'paper') return
    let dst = before
    for (let i = before; i < lights.length; i++) {
      const L = lights[i]!
      const tx = Math.floor(L.x)
      const ty = Math.floor(L.y)
      if (tx >= 0 && tx < cols && ty >= 0 && ty < rows && state.map.tiles[ty * cols + tx] === ':') continue
      lights[dst++] = L
    }
    lights.length = dst
  }

  /**
   * Dirty-rect dynamic layer compositor:
   * - Collects all visible tile + decal lights every frame (zero GPU cost).
   * - Restores & repaints ONLY dirty pixel regions when floor marks, flat live tiles,
   *   4 Hz live arch tiles (`M`/`X`), or stuttering decals actually change.
   * - Sub-uploads ONLY changed pixel rectangles via `uploadSubRect` (`texSubImage2D`)!
   */
  function updateDynamicLayers(
    state: GameState,
    time: number,
    reduced: boolean,
    lights: Light[],
    night: number,
    cx: number,
    cy: number,
    vw: number,
    vh: number,
    forceDecalLightOnly: boolean,
    renderer?: THREE.WebGLRenderer,
  ): boolean {
    const x0 = Math.max(0, Math.floor(cx / T) - 2)
    const y0 = Math.max(0, Math.floor(cy / T) - 2)
    const x1 = Math.min(cols - 1, Math.floor((cx + vw) / T) + 2)
    const y1 = Math.min(rows - 1, Math.floor((cy + vh) / T) + 2)
    let anyUpload = false

    // 1. Always push visible decal soft glow lights (pure math, zero canvas/GPU cost).
    let decalsDirty = false
    for (let i = 0; i < decalMetas.length; i++) {
      const dm = decalMetas[i]!
      if (dm.tx1 < x0 || dm.tx0 > x1 || dm.ty1 < y0 || dm.ty0 > y1) continue
      const fl = decalFlickerState(dm, time, reduced)
      const a = 0.26 * fl.breathe
      for (let sIdx = 0; sIdx < dm.spots.length; sIdx++) {
        const sp = dm.spots[sIdx]!
        lights.push({ x: sp.x, y: sp.y, r: dm.rad, color: dm.color, a })
      }
      if (!forceDecalLightOnly && fl.state !== dm.lastState) {
        decalsDirty = true
      }
    }

    if (forceDecalLightOnly) {
      collectLiveTileLights(lightDummyCtx, state, cx, cy, vw, vh, time, lights, reduced, night)
      return false
    }

    // 2. Scan visible viewport for any flat live tiles or live arch tiles (`M`/`X`).
    const map = state.map
    let hasFlatLive = false
    /** Which of the floor's own live tiles are in view, and what stands on them. */
    let inView = 0
    let liveTiles = 0
    visibleLiveArchCoords.length = 0
    for (let ty = y0; ty <= y1; ty++) {
      const rowOff = ty * cols
      for (let tx = x0; tx <= x1; tx++) {
        const idx = rowOff + tx
        if (flatLiveMask[idx]) {
          hasFlatLive = true
          liveTiles++
          inView = (Math.imul(inView, 31) + idx * 8 + (map.phys?.weight[idx] ?? 0)) | 0
        }
        if (liveArchMask[idx]) visibleLiveArchCoords.push(tx, ty)
      }
    }

    // --- Ground layer: ONLY touch groundCanvas & sub-upload dirty rect when floorMarks or flat live tiles change ---
    const fmMode = floorMarksMode(state, x0, y0, x1, y1, reduced)
    const floorMarksActive = fmMode !== 'none'
    let fmKey = ''
    if (fmMode === 'live') {
      fmKey = `L:${Math.floor(time * 12)}:${x0},${y0},${x1},${y1}:${map.version}:${state.zoneIndex}`
    } else if (fmMode === 'static') {
      const ek = state.echo ? `${Math.round(state.echo.x * 16)},${Math.round(state.echo.y * 16)}` : ''
      fmKey = `S:${x0},${y0},${x1},${y1}:${map.version}:${state.zoneIndex}:${ek}`
    }
    const floorMarksChanged = fmKey !== lastFloorMarkKey
    lastFloorMarkKey = fmKey

    let flatLiveChanged = false
    /** Only the beat has turned: what is live is where it was, and nothing else on the floor is touched. */
    let beatOnly = false
    if (hasFlatLive) {
      const still = `${inView}:${map.plates}:${map.spellTiles}:${state.flagsVersion ?? 0}:`
      const fk = `${still}${!reduced && (look === 'lab' || map.phys) ? Math.floor(time * 4) : 0}`
      if (fk !== lastFlatLiveKey) {
        beatOnly = prevGroundDirtyRect !== null && !floorMarksActive && !marksShown && lastFlatLiveKey.startsWith(still)
        lastFlatLiveKey = fk
        flatLiveChanged = true
      }
    } else if (lastFlatLiveKey !== '') {
      lastFlatLiveKey = ''
      flatLiveChanged = true
    }

    if (floorMarksChanged || (marksShown && !floorMarksActive) || flatLiveChanged || (prevGroundDirtyRect !== null && !floorMarksActive && !hasFlatLive)) {
      marksShown = floorMarksActive
      const oldRect = prevGroundDirtyRect
      if (oldRect) {
        groundCtx.clearRect(oldRect.x, oldRect.y, oldRect.w, oldRect.h)
        groundCtx.drawImage(groundStaticCanvas, oldRect.x, oldRect.y, oldRect.w, oldRect.h, oldRect.x, oldRect.y, oldRect.w, oldRect.h)
      }

      if (floorMarksActive || hasFlatLive) {
        const rx = x0 * T
        const ry = y0 * T
        const rw = (x1 - x0 + 1) * T
        const rh = (y1 - y0 + 1) * T
        groundCtx.clearRect(rx, ry, rw, rh)
        groundCtx.drawImage(groundStaticCanvas, rx, ry, rw, rh, rx, ry, rw, rh)
        groundCtx.save()
        groundCtx.beginPath()
        groundCtx.rect(rx, ry, rw, rh)
        groundCtx.clip()
        if (floorMarksActive) {
          drawFloorMarks(groundCtx, world, state, 0, 0, time, reduced)
        }
        if (hasFlatLive) {
          groundCtx.beginPath()
          for (let ty = y0; ty <= y1; ty++) {
            const rowOff = ty * cols
            for (let tx = x0; tx <= x1; tx++) {
              if (flatLiveMask[rowOff + tx]) groundCtx.rect(tx * T, ty * T, T, T)
            }
          }
          groundCtx.clip()
          groundCtx.translate(rx, ry)
          collectLiveTileLights(groundCtx, state, rx, ry, rw, rh, time, lights, reduced, night)
        } else {
          collectLiveTileLights(lightDummyCtx, state, cx, cy, vw, vh, time, lights, reduced, night)
        }
        groundCtx.restore()
        if (beatOnly && liveTiles <= 48) {
          for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (flatLiveMask[ty * cols + tx]) uploadSubRect(renderer, groundCanvas, groundTexture, tx * T, ty * T, T, T)
        } else if (oldRect) {
          const ux0 = Math.min(oldRect.x, rx)
          const uy0 = Math.min(oldRect.y, ry)
          const ux1 = Math.max(oldRect.x + oldRect.w, rx + rw)
          const uy1 = Math.max(oldRect.y + oldRect.h, ry + rh)
          uploadSubRect(renderer, groundCanvas, groundTexture, ux0, uy0, ux1 - ux0, uy1 - uy0)
        } else {
          uploadSubRect(renderer, groundCanvas, groundTexture, rx, ry, rw, rh)
        }
        prevGroundDirtyRect = { x: rx, y: ry, w: rw, h: rh }
      } else if (oldRect) {
        uploadSubRect(renderer, groundCanvas, groundTexture, oldRect.x, oldRect.y, oldRect.w, oldRect.h)
        prevGroundDirtyRect = null
        collectLiveTileLights(lightDummyCtx, state, cx, cy, vw, vh, time, lights, reduced, night)
      }
      anyUpload = true
    } else {
      // Pure idle / static ground fast path: ZERO groundCanvas writes, ZERO GPU uploads!
      collectLiveTileLights(lightDummyCtx, state, cx, cy, vw, vh, time, lights, reduced, night)
    }

    // --- Live Architecture (`M`/`X`): 4 Hz fingerprinted + 16×16 dirty-rect sub-uploads ---
    const hasLiveArch = visibleLiveArchCoords.length > 0
    const liveArchBeat = reduced ? 0 : Math.floor(time * 4)
    const liveArchKey = hasLiveArch
      ? `${liveArchBeat}:${visibleLiveArchCoords.length}:${visibleLiveArchCoords[0]}:${visibleLiveArchCoords[1]}`
      : ''
    const liveArchDirty = liveArchKey !== lastLiveArchKey

    if (liveArchDirty) {
      lastLiveArchKey = liveArchKey
      // Restore previously dirtied 16×16 tiles cleanly.
      for (let i = 0; i < prevLiveArchRects.length; i++) {
        const pr = prevLiveArchRects[i]!
        archCtx.drawImage(archStaticCanvas, pr.x, pr.y, pr.w, pr.h, pr.x, pr.y, pr.w, pr.h)
        emissiveCtx.drawImage(emissiveStaticCanvas, pr.x, pr.y, pr.w, pr.h, pr.x, pr.y, pr.w, pr.h)
      }
      currLiveArchRects.length = 0

      if (hasLiveArch) {
        archCtx.save()
        archCtx.beginPath()
        for (let i = 0; i < visibleLiveArchCoords.length; i += 2) {
          const px = visibleLiveArchCoords[i]! * T
          const py = visibleLiveArchCoords[i + 1]! * T
          archCtx.drawImage(archBaseCanvas, px, py, T, T, px, py, T, T)
          archCtx.rect(px, py, T, T)
          currLiveArchRects.push({ x: px, y: py, w: T, h: T })
        }
        archCtx.clip()
        archCtx.translate(x0 * T, y0 * T)
        scratchLights.length = 0
        drawLiveTiles(archCtx, world, state, x0 * T, y0 * T, (x1 - x0 + 1) * T, (y1 - y0 + 1) * T, time, scratchLights, reduced, night)
        archCtx.restore()

        for (let i = 0; i < visibleLiveArchCoords.length; i += 2) {
          const px = visibleLiveArchCoords[i]! * T
          const py = visibleLiveArchCoords[i + 1]! * T
          copyEmissivePixels(archCtx, emissiveCtx, px, py, T, T)
        }
      }

      // Sub-upload restored old rects (that aren't in current set) + current 16×16 live rects!
      for (let i = 0; i < prevLiveArchRects.length; i++) {
        const pr = prevLiveArchRects[i]!
        uploadSubRect(renderer, archCanvas, archTexture, pr.x, pr.y, pr.w, pr.h)
        uploadSubRect(renderer, emissiveCanvas, emissiveTexture, pr.x, pr.y, pr.w, pr.h)
      }
      for (let i = 0; i < currLiveArchRects.length; i++) {
        const cr = currLiveArchRects[i]!
        uploadSubRect(renderer, archCanvas, archTexture, cr.x, cr.y, cr.w, cr.h)
        uploadSubRect(renderer, emissiveCanvas, emissiveTexture, cr.x, cr.y, cr.w, cr.h)
      }
      prevLiveArchRects = currLiveArchRects.slice()
      anyUpload = true
    }

    // --- Decals: ONLY touch & sub-upload tiny decal rects during rare 0.45s blink stutters ---
    if (decalsDirty || prevDecalDirtyRects.length > 0) {
      let anyStillDirty = decalsDirty
      if (!anyStillDirty) {
        // Check if previously stuttering decals have returned to fully lit (`state === 0`).
        for (let i = 0; i < decalMetas.length; i++) {
          const dm = decalMetas[i]!
          if (dm.lastState > 0) {
            const inView = !(dm.tx1 < x0 || dm.tx0 > x1 || dm.ty1 < y0 || dm.ty0 > y1)
            if (!inView || decalFlickerState(dm, time, reduced).state !== dm.lastState) {
              anyStillDirty = true
              break
            }
          }
        }
      }
      if (anyStillDirty) {
        for (let i = 0; i < prevDecalDirtyRects.length; i++) {
          const pr = prevDecalDirtyRects[i]!
          if (pr.w <= 0 || pr.h <= 0) continue
          archCtx.drawImage(archStaticCanvas, pr.x, pr.y, pr.w, pr.h, pr.x, pr.y, pr.w, pr.h)
          emissiveCtx.drawImage(emissiveStaticCanvas, pr.x, pr.y, pr.w, pr.h, pr.x, pr.y, pr.w, pr.h)
        }
        currDecalDirtyRects.length = 0

        const decalFrame = { t: time, reduced, maxW: mapPxW }
        let anyStutterNow = false
        for (let i = 0; i < decalMetas.length; i++) {
          const dm = decalMetas[i]!
          if (dm.tx1 < x0 || dm.tx0 > x1 || dm.ty1 < y0 || dm.ty0 > y1) {
            dm.lastState = 0
            continue
          }
          const fl = decalFlickerState(dm, time, reduced)
          dm.lastState = fl.state
          if (fl.state > 0 && dm.rect.w > 0 && dm.rect.h > 0) {
            anyStutterNow = true
            const r = dm.rect
            archCtx.drawImage(archBaseCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h)
            emissiveCtx.clearRect(r.x, r.y, r.w, r.h)
            copyEmissivePixels(archBaseCtx, emissiveCtx, r.x, r.y, r.w, r.h)
            currDecalDirtyRects.push(r)
          }
        }
        if (anyStutterNow && shownDecals) {
          archCtx.save()
          emissiveCtx.save()
          archCtx.beginPath()
          emissiveCtx.beginPath()
          for (let i = 0; i < decalMetas.length; i++) {
            const dm = decalMetas[i]!
            if (dm.lastState > 0 && dm.rect.w > 0 && dm.rect.h > 0) {
              archCtx.rect(dm.rect.x, dm.rect.y, dm.rect.w, dm.rect.h)
              emissiveCtx.rect(dm.rect.x, dm.rect.y, dm.rect.w, dm.rect.h)
            }
          }
          archCtx.clip()
          emissiveCtx.clip()
          scratchLights.length = 0
          drawDecals(archCtx, shownDecals, 0, 0, mapPxW, mapPxH, decalFrame, scratchLights)
          scratchLights.length = 0
          drawDecals(emissiveCtx, shownDecals, 0, 0, mapPxW, mapPxH, decalFrame, scratchLights)
          archCtx.restore()
          emissiveCtx.restore()
        }

        for (let i = 0; i < prevDecalDirtyRects.length; i++) {
          const pr = prevDecalDirtyRects[i]!
          uploadSubRect(renderer, archCanvas, archTexture, pr.x, pr.y, pr.w, pr.h)
          uploadSubRect(renderer, emissiveCanvas, emissiveTexture, pr.x, pr.y, pr.w, pr.h)
        }
        for (let i = 0; i < currDecalDirtyRects.length; i++) {
          const cr = currDecalDirtyRects[i]!
          uploadSubRect(renderer, archCanvas, archTexture, cr.x, cr.y, cr.w, cr.h)
          uploadSubRect(renderer, emissiveCanvas, emissiveTexture, cr.x, cr.y, cr.w, cr.h)
        }
        prevDecalDirtyRects = currDecalDirtyRects.slice()
        anyUpload = true
      }
    }

    return anyUpload
  }

  // Initial full bake on map creation.
  classifyMap(s)
  bakeGroundStatic(m)
  bakeArchStatic(m)
  bakeCutoutAtlas(s)

  /** The layers the live ones are painted from: emptied, they would take the picture with them, a floor mark or a cut bush at a time. */
  const watch = () => { for (const c of [baseLayer.canvas, groundStaticCanvas, archBaseCanvas, archStaticCanvas, emissiveStaticCanvas, cutoutCanvas, cutoutEmissiveCanvas]) watchInk(c) }
  watch()

  let lastVersion = m.version
  /**
   * Which crystal blocks are up. The switch changes no tile (`P` stays `P`), and a block that waits for the hero to step
   * off (`pending`) not even the version: what stands is asked for by itself.
   */
  const crystals = m.tiles.some(t => t === 'P' || t === 'C')
  const upKey = (map: MapState) => (crystals ? `${map.crystalAll ?? ''}|${Object.entries(map.crystal).join()}|${map.pending.join()}` : '')
  let lastUp = upKey(m)
  let lastBeat = -1
  let lastCamKey = ''

  return {
    mapId: m.id,
    kind,
    look,
    cols,
    rows,
    groundTexture,
    archTexture,
    emissiveTexture,
    cutoutTexture,
    cutoutEmissiveTexture,
    get cutoutWidth() {
      return cutW
    },
    get cutoutHeight() {
      return cutH
    },
    tiers,
    elevations,
    buildingMask,
    wallMask,
    standeeMask,
    get buildings() {
      return buildings
    },
    get cutouts() {
      return cutouts
    },
    get viewBlocks() {
      return viewBlocks
    },
    isExitTile(col: number, row: number): boolean {
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false
      return ownExits.has(row * cols + col)
    },
    writtenOn: (col, row) => allDecalsMeta.some(d => col >= d.tx0 && col <= d.tx1 && row >= d.ty0 && row <= d.ty1),
    isExtrudedBuildingCell(col: number, row: number): boolean {
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false
      return buildingMask[row * cols + col] === 1
    },
    get ground() { return ground },
    setGround(g: MapGround): void {
      ground = g
      bakeGroundStatic(m)
      watchInk(groundStaticCanvas)
    },
    getGroundElevation(tileX: number, tileY: number): number {
      const up = houseY(m.id, tileX, tileY)
      if (up !== null) return up
      const col = Math.max(0, Math.min(cols - 1, Math.floor(tileX)))
      const row = Math.max(0, Math.min(rows - 1, Math.floor(tileY)))
      const idx = row * cols + col
      if (m.terrain) {
        const t = m.tiles[idx]!
        if (isRamp(t)) {
          const rise = Math.max(0, terrainRise(m, col, row))
          const fx = tileX - col
          const fy = tileY - row
          let f = 0
          if (t === 'ж') f = 1 - fy
          else if (t === 'з') f = fy
          else if (t === 'и') f = fx
          else if (t === 'й') f = 1 - fx
          return TIER_Y.floor + (rise + Math.max(0, Math.min(1, f))) * TERRAIN_STEP_Y
        }
      }
      return elevations[idx] ?? 0
    },
    update(
      state: GameState,
      time: number,
      reduced: boolean,
      lights: Light[],
      night: number,
      cx: number,
      cy: number,
      vw: number,
      vh: number,
      poses: number,
      renderer?: THREE.WebGLRenderer,
    ) {
      let geometryDirty = false
      let groundDirty = false
      let archDirty = false
      let cutoutsDirty = false
      let forestDirty = false
      let decalPatched = false
      const map = state.map
      const fresh = renderer && ground?.more?.(renderer, [groundStaticCtx, groundCtx])
      if (fresh) {
        watchInk(groundStaticCanvas)
        uploadSubRect(renderer, groundCanvas, groundTexture, fresh.x, fresh.y, fresh.w, fresh.h)
        lastFlatLiveKey = ''
        lastFloorMarkKey = ''
      }

      // 1. Tile mutation (`map.version++`): diff against `baseLayer.painted` so cut bushes / smashed pots /
      //    bombed boulders patch only a tiny 3×3 neighborhood (~9 KB) and skip arch/buildings/walls/forest!
      const decals = neonDecals(decalsShown(world, state))
      if (map.version !== lastVersion) {
        lastVersion = map.version
        const changed: number[] = []
        let forestTouched = false
        for (let i = 0; i < map.tiles.length; i++) {
          const oldT = baseLayer.painted[i]!
          const newT = map.tiles[i]!
          if (newT === oldT) continue
          changed.push(i)
          if (oldT === 'T' || newT === 'T' || oldT === 'O' || newT === 'O') forestTouched = true
        }

        if (changed.length === 0) {
          // Pure view-block flip (`setViewRule` bumps `map.version++` on maps with `□`/`◇` without altering `map.tiles`):
          // Paper Theatre animates view blocks in 3D (`zones/blocks.ts`) — ZERO atlas rebuilds, only tiny decal rects if decals changed!
          baseLayer.version = map.version
          if (decals !== shownDecals) {
            patchDecalsOnly(decals, renderer)
            decalPatched = true
          }
        } else {
          const plan = !ground && changed.length <= 24
            ? planLocalTilePatch(
                changed,
                idx => baseLayer.painted[idx]!,
                idx => map.tiles[idx]!,
                (idx, t) => isSafeFlatTile(map, idx % cols, Math.floor(idx / cols), t, isDoorChar(baseLayer.painted[idx]!)),
                (idx, oldT, newT) => isLocalNonStructuralChange(map, idx % cols, Math.floor(idx / cols), oldT, newT),
                (idx, tile) => cutouts.some(c => c.row * cols + c.col === idx && c.tile === tile),
              )
            : null

          if (plan) {
            const res = patchLocalTiles(map, plan, renderer)
            groundDirty = res.groundDirty
            archDirty = res.archDirty
            cutoutsDirty = res.cutoutsDirty
            geometryDirty = groundDirty || archDirty || cutoutsDirty
            if (decals !== shownDecals) {
              patchDecalsOnly(decals, renderer)
              decalPatched = true
            }
          } else {
            if (decals !== shownDecals) {
              shownDecals = decals
              decalMetas = buildDecalMeta(decals, mapPxW, mapPxH)
            }
            updateTileLayer(baseLayer, world, map)
            classifyMap(state)
            bakeGroundStatic(map)
            bakeArchStatic(map)
            bakeCutoutAtlas(state)
            watch()
            geometryDirty = true
            groundDirty = true
            archDirty = true
            cutoutsDirty = true
            forestDirty = forestTouched
          }
        }
      } else if (decals !== shownDecals) {
        // 2. Decal-only change (Side A <-> Side B cassette flip): sub-upload ONLY the tiny decal rects (<10 KB), 0 mesh/forest rebuilds!
        patchDecalsOnly(decals, renderer)
        decalPatched = true
      }

      // The crystal has been struck: the blocks that rise are cut out, those that sink lie on the floor again.
      const up = upKey(map)
      if (up !== lastUp) {
        lastUp = up
        if (!archDirty) {
          classifyMap(state)
          bakeCutoutAtlas(state)
          watch()
          lastFlatLiveKey = ''
          geometryDirty = true
          cutoutsDirty = true
        }
      }

      // Quantize live tile + decal + floor-mark checks to the stop-motion pose clock (e.g. 12 fps).
      const fps = Math.max(4, Math.min(24, poses || 12))
      const beat = Math.floor(time * fps)
      const camKey = `${Math.floor(cx / 64)},${Math.floor(cy / 64)}`
      const needBeat = geometryDirty || decalPatched || beat !== lastBeat || camKey !== lastCamKey

      let liveUpdated = geometryDirty || decalPatched
      if (needBeat) {
        lastBeat = beat
        lastCamKey = camKey
        const x0 = Math.max(0, Math.floor(cx / T) - 2)
        const y0 = Math.max(0, Math.floor(cy / T) - 2)
        const x1 = Math.min(cols - 1, Math.floor((cx + vw) / T) + 2)
        const y1 = Math.min(rows - 1, Math.floor((cy + vh) / T) + 2)
        const dynUploaded = updateDynamicLayers(state, time, reduced, lights, night, cx, cy, vw, vh, false, renderer)
        const cutUploaded = updateVisibleLiveCutouts(state, time, reduced, night, x0, y0, x1, y1, renderer)
        liveUpdated = liveUpdated || dynUploaded || cutUploaded
      } else {
        updateDynamicLayers(state, time, reduced, lights, night, cx, cy, vw, vh, true, renderer)
      }

      return { geometryDirty, groundDirty, archDirty, cutoutsDirty, forestDirty, liveUpdated }
    },
    dispose(): void {
      groundTexture.dispose()
      archTexture.dispose()
      emissiveTexture.dispose()
      cutoutTexture.dispose()
      cutoutEmissiveTexture.dispose()
      patch16Tex.dispose()
      patchCutoutTex.dispose()
      patchDynTex.dispose()
      // A map's canvases are large (about 40 MB for the town), and the phone counts them until the collector comes:
      // their memory goes back now.
      for (const c of [
        baseLayer.canvas, groundStaticCanvas, groundCanvas, archBaseCanvas, archStaticCanvas, archCanvas, emissiveStaticCanvas,
        emissiveCanvas, cutoutCanvas, cutoutEmissiveCanvas, scratchCanvas, patch16Canvas, patchCutoutCanvas, patchDynCanvas,
      ]) c.width = c.height = 0
    },
  }
}

export { PAPER_CORE_HEX, PAPER_BACK_HEX }
