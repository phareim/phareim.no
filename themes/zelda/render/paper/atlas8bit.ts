/**
 * 8-bit `classic` tile, decal, architecture & die-cut tile-standee texture baker
 * for the Paper Theatre ("Papirklipp") 3D engine.
 *
 * Reuses `phareim.no`'s real `classic` 8-bit painters (`createTileLayer`,
 * `updateTileLayer`, `paintField`, `drawLiveTiles`, `drawDecals`, `drawFloorMarks`)
 * so every map — Portal Town, Arcade, VIP Hall, Petter's House, Library, Coast,
 * Wildwood, all 7 frontier lands, and all dungeons — renders with crisp 16 px/tile
 * `NearestFilter` pixel artwork and zero per-frame GPU texture allocations.
 */
import * as THREE from 'three'
import type { GameState, MapDef, MapKind, MapState, TileChar, World } from '../../types'
import { TILE } from '../../types'
import { isRamp, mapInfo, raised, terrainRise } from '../../engine/index'
import { blockUp, isViewBlock } from '../../world/tiles'
import { isTube } from '../../world/tubes'
import { atlasBeyond, beyondTile } from '../beyond'
import { drawDecals } from '../decals'
import { exitTiles } from '../exits'
import { drawFloorMarks } from '../floorMarks'
import { makeCanvas } from '../sheet'
import { standIns, standsIn } from '../standIns'
import { isTerrainChar, setTerrainPaint } from '../terrain'
import {
  createTileLayer,
  drawLiveTiles,
  groundKindOf,
  hash2,
  isBuilding,
  paintField,
  updateTileLayer,
  type Light,
  type TileLayer,
} from '../tiles'

const T = TILE

/** Structural craft-paper tier for every map cell. */
export type PaperTier = 'water' | 'pit' | 'sand' | 'floor' | 'grass' | 'plaza' | 'building' | 'wall'

/** Stepped paper elevation (3D Y units, where 1.0 = 1 tile). */
export const TIER_Y: Record<PaperTier, number> = {
  pit: -0.35,
  water: -0.14,
  sand: 0.0,
  floor: 0.0,
  grass: 0.05,
  plaza: 0.07,
  building: 0.05,
  wall: 0.0,
}

/** Vertical height per terrain elevation step on maps with `MapDef.terrain` (e.g. Lumenby). */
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
}

/** Packed 8-bit die-cut tile-standee slot in the cutout atlas. */
export interface CutoutSlot {
  /** Atlas pixel coordinates (top-left of the cell in `cutoutCanvas`). */
  ax: number
  ay: number
  /** Cell dimensions in pixels (always `CELL_W × CELL_H`). */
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

/** Flat-ground object tiles that belong on `groundCanvas` rather than as upright cutouts. */
const FLAT_OBJECT_TILES = new Set<TileChar>([';', ':', '=', 'x', '_', '{'])

/** Tile-layer objects that stand upright as die-cut 8-bit paper cards. */
const STANDING_TILES = new Set<TileChar>([
  'T', '*', 'I', 't', 'S', 'G', 'F', '¤',
  '[', '(', 'w', 'Y', 'i', 'n', 'q',
  'o', 'ô', 'r', 'R', '$', 'c', 'b', 'B',
  '|', 'l', '}',
  'β', 'μ', 'ν', 'π', 'ρ', 'κ', 'ξ', 'Θ', 'Λ', 'Φ', 'Ξ',
  '▣', '▤', '▥', '▦', '▧', '▩',
])

/** Tiles whose visuals animate or change per frame via `drawLiveTiles` / `drawLabLive`. */
const LIVE_STANDING_TILES = new Set<TileChar>([
  't', '$', 'c', 'b', 'B', 'w', '}', 'P', 'C', '□', '◇',
  'β', 'ρ', 'ξ', 'Λ', '▣', '▤', '▥', '▦', '▧',
])

/** Tiles that join horizontally into a continuous piece (no cream rim on joined sides). */
const RUN_TILES = new Set<TileChar>(['[', '(', 'w', 'n', 'q', 'F', '¤'])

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
      // Extend east as far as contiguous unused building cells go.
      let x1 = x
      while (x1 + 1 < w && !used[y * w + (x1 + 1)] && isB(x1 + 1, y)) x1++
      // Extend south while the full horizontal span [x .. x1] consists of unused building cells.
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
      boxes.push({ x0: x, y0: y, x1, y1, roofRows, wallTopRow, doorCols })
    }
  }
  return boxes
}

/**
 * Add a crisp 1 px scissor-cut craft-paper border (`#f6efe2`) around opaque pixels
 * inside a cell rectangle `(ax, ay, aw, ah)` of a 2D canvas, without touching pixels
 * outside the cell. Also strips semi-transparent classic drop-shadow smudges under
 * the object so real 3D Three.js shadows do the grounding cleanly.
 */
function applyPaperCutoutBorder(
  g: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  flushLeft: boolean,
  flushRight: boolean,
): void {
  const img = g.getImageData(ax, ay, aw, ah)
  const d = img.data
  // Step 1: Drop faint classic 2D ground shadows (alpha < 180) so die-cut cards stay razor sharp.
  const solid = new Uint8Array(aw * ah)
  for (let i = 0; i < aw * ah; i++) {
    const a = d[i * 4 + 3]!
    if (a >= 180) {
      d[i * 4 + 3] = 255
      solid[i] = 1
    } else {
      d[i * 4] = 0
      d[i * 4 + 1] = 0
      d[i * 4 + 2] = 0
      d[i * 4 + 3] = 0
    }
  }

  // Step 2: 1 px cream paper outline around solid pixels (respecting flush run edges).
  const cr = 0xf6
  const cg = 0xef
  const cb = 0xe2
  const br = 0xdf
  const bg = 0xd4
  const bb = 0xc0
  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      const idx = y * aw + x
      if (solid[idx]) continue
      if (flushLeft && x < CUTOUT_PAD_X) continue
      if (flushRight && x >= CUTOUT_PAD_X + T) continue
      const nUp = y > 0 && solid[(y - 1) * aw + x] === 1
      const nDn = y + 1 < ah && solid[(y + 1) * aw + x] === 1
      const nLt = x > 0 && solid[y * aw + (x - 1)] === 1
      const nRt = x + 1 < aw && solid[y * aw + (x + 1)] === 1
      if (nUp || nDn || nLt || nRt) {
        const p = idx * 4
        // Slightly warmer/shaded craft-paper cut edge on the lower lip for paper thickness.
        const bottomLip = nUp && !nDn
        d[p] = bottomLip ? br : cr
        d[p + 1] = bottomLip ? bg : cg
        d[p + 2] = bottomLip ? bb : cb
        d[p + 3] = 255
      }
    }
  }
  g.putImageData(img, ax, ay)
}

/** Extract bright neon / warm-glow pixels from a source rect onto an emissive canvas. */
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
    const a = sd[p + 3]!
    if (a < 180) continue
    const r = sd[p]!
    const g = sd[p + 1]!
    const b = sd[p + 2]!
    // Skip cream paper core & muted stone/wood; keep bright warm windows, flames, neon pink/cyan/gold/lime!
    const maxC = Math.max(r, g, b)
    const minC = Math.min(r, g, b)
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0
    const isWindowGold = r >= 235 && g >= 165 && b <= 130
    const isNeonMagenta = r >= 220 && b >= 120 && g <= 110
    const isNeonCyan = b >= 220 && g >= 210 && r <= 140
    const isNeonLime = g >= 230 && r >= 150 && b <= 110
    const isHotFlame = r >= 240 && g >= 110 && b <= 90
    const isBrightWhiteTube = r >= 245 && g >= 245 && b >= 245 && sat < 0.08
    if (isWindowGold || isNeonMagenta || isNeonCyan || isNeonLime || isHotFlame || isBrightWhiteTube) {
      dd[p] = r
      dd[p + 1] = g
      dd[p + 2] = b
      dd[p + 3] = 255
    }
  }
  dstG.putImageData(dst, dx, dy)
}

export interface PaperMapAtlas {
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
  isExitTile(col: number, row: number): boolean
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
  ): { geometryDirty: boolean; liveUpdated: boolean }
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

  // 1. Reuse phareim.no's official `classic` base tile layer.
  const baseLayer: TileLayer = createTileLayer(world, m, 'base', false)
  const groundStaticCanvas = makeCanvas(mapPxW, mapPxH)
  const groundStaticCtx = groundStaticCanvas.getContext('2d')!
  groundStaticCtx.imageSmoothingEnabled = false

  const groundCanvas = makeCanvas(mapPxW, mapPxH)
  const groundCtx = groundCanvas.getContext('2d')!
  groundCtx.imageSmoothingEnabled = false

  // 2. Spotless architecture canvas (walls, cliffs, buildings, doors, raised terrain) with zero overhang bleed.
  const archBaseCanvas = makeCanvas(mapPxW, mapPxH)
  const archBaseCtx = archBaseCanvas.getContext('2d')!
  archBaseCtx.imageSmoothingEnabled = false

  const archCanvas = makeCanvas(mapPxW, mapPxH)
  const archCtx = archCanvas.getContext('2d')!
  archCtx.imageSmoothingEnabled = false

  const emissiveStaticCanvas = makeCanvas(mapPxW, mapPxH)
  const emissiveStaticCtx = emissiveStaticCanvas.getContext('2d')!
  emissiveStaticCtx.imageSmoothingEnabled = false

  const emissiveCanvas = makeCanvas(mapPxW, mapPxH)
  const emissiveCtx = emissiveCanvas.getContext('2d')!
  emissiveCtx.imageSmoothingEnabled = false

  // 3. Packed die-cut tile-standee atlas (1024×1024 holds 1344 24×32 cells — enough for every map).
  const CUT_W = 1024
  const CUT_H = 1024
  const cutoutCanvas = makeCanvas(CUT_W, CUT_H)
  const cutoutCtx = cutoutCanvas.getContext('2d')!
  cutoutCtx.imageSmoothingEnabled = false

  const cutoutEmissiveCanvas = makeCanvas(CUT_W, CUT_H)
  const cutoutEmissiveCtx = cutoutEmissiveCanvas.getContext('2d')!
  cutoutEmissiveCtx.imageSmoothingEnabled = false

  // Scratch canvas for painting one live tile cleanly before copying into a cutout slot.
  const scratchCanvas = makeCanvas(CUTOUT_CELL_W, CUTOUT_CELL_H)
  const scratchCtx = scratchCanvas.getContext('2d')!
  scratchCtx.imageSmoothingEnabled = false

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
  let buildings: BuildingBox[] = []
  let cutouts: TileCutoutInstance[] = []
  let liveSlots: CutoutSlot[] = []

  const atFor = (tx: number, ty: number) => (dx: number, dy: number) => tileAtMap(m, kind, tx + dx, ty + dy, near)

  /** Classify every cell's structural tier, elevation, masks, and building rectangles. */
  function classifyMap(state: GameState): void {
    const map = state.map
    const sceneryProps = map.scenery ? standIns(world, map.id) : null
    buildingMask.fill(0)
    wallMask.fill(0)
    standeeMask.fill(0)
    buildings = findBuildings(map, kind)

    for (const b of buildings) {
      for (let y = b.y0; y <= b.y1; y++) {
        for (let x = b.x0; x <= b.x1; x++) {
          buildingMask[y * cols + x] = 1
        }
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x
        const t = map.tiles[idx]!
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
        } else if (t === 'O' || t === 'к') {
          tier = 'pit'
        } else if (t === '=' || t === 'f') {
          // Pier/bridge boardwalk over water and interior woven rugs sit on the proud plaza/card sheet.
          tier = 'plaza'
        } else {
          const gk = groundKindOf(kind, t, at)
          if (gk === 'sand') tier = 'sand'
          else if (gk === 'grass') tier = 'grass'
          else if (gk === 'path') tier = 'plaza'
          else if (kind === 'interior' && (t === ',' || (t === 'i' && (at(-1, 0) === ',' || at(1, 0) === ',' || at(-1, 0) === 'i')))) {
            tier = 'plaza'
          } else {
            tier = 'floor'
          }
        }

        tiers[idx] = tier
        elevations[idx] = TIER_Y[tier] + rise

        // Determine whether this cell hosts a standing tile-layer cutout.
        if (!ownExits.has(idx) && !buildingMask[idx] && !wallMask[idx]) {
          let stands = STANDING_TILES.has(t)
          if (!stands && t === 'M' && kind !== 'overworld') stands = true
          if (!stands && (t === 'P' || t === 'C') && raised(world, map, x, y)) stands = true
          if (!stands && isViewBlock(t) && blockUp(t, state.view)) stands = true
          if (!stands && sceneryProps?.has(idx) && standsIn(map, idx)) stands = true
          if (stands) standeeMask[idx] = 1
        }
      }
    }
  }

  /** Paint static base ground + flat ground objects (`;`, `:`, `=`, `x`, `_`, `{`) into `groundStaticCanvas`. */
  function bakeGroundStatic(map: MapState): void {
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
    // Paint flat-ground objects onto the ground sheet.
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
        // Raised terrain tiles carry their turf/stone/ramp top on the ground texture when stepped.
        if (map.terrain && (isTerrainChar(t) || isTube(t))) return true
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
  }

  /** Paint clean architecture tiles (buildings, walls, cliffs, doors, raised terrain) into `archBaseCanvas`. */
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
    // Extract static lit windows / doorways / dungeon neon strips once per map version (never per frame).
    emissiveStaticCtx.clearRect(0, 0, mapPxW, mapPxH)
    copyEmissivePixels(archBaseCtx, emissiveStaticCtx, 0, 0, mapPxW, mapPxH)
  }

  /** Pack all standing tile cutouts into `cutoutCanvas` (deduplicated static slots + dedicated live slots). */
  function bakeCutoutAtlas(state: GameState): void {
    const map = state.map
    cutoutCtx.clearRect(0, 0, CUT_W, CUT_H)
    cutoutEmissiveCtx.clearRect(0, 0, CUT_W, CUT_H)
    cutouts = []
    liveSlots = []

    const colsPerRow = Math.floor(CUT_W / CUTOUT_CELL_W)
    const maxSlots = colsPerRow * Math.floor(CUT_H / CUTOUT_CELL_H)
    const staticCache = new Map<string, CutoutSlot>()
    let nextSlot = 0

    const allocSlot = (
      live: boolean,
      tx: number,
      ty: number,
      flushEdges: boolean,
      scaleH: number,
    ): CutoutSlot | null => {
      if (nextSlot >= maxSlots) return null
      const si = nextSlot++
      const sx = (si % colsPerRow) * CUTOUT_CELL_W
      const sy = Math.floor(si / colsPerRow) * CUTOUT_CELL_H
      // Flip Y for Three.js CanvasTexture (flipY = true).
      const u0 = sx / CUT_W
      const u1 = (sx + CUTOUT_CELL_W) / CUT_W
      const v1 = 1 - sy / CUT_H
      const v0 = 1 - (sy + CUTOUT_CELL_H) / CUT_H
      return { ax: sx, ay: sy, aw: CUTOUT_CELL_W, ah: CUTOUT_CELL_H, u0, v0, u1, v1, live, tx, ty, flushEdges, scaleH }
    }

    const sceneryProps = map.scenery ? standIns(world, map.id) : null
    // Create a temporary one-off objects layer only if this map has frontier standIn scenery.
    const sceneryLayer = sceneryProps && sceneryProps.size > 0 ? createTileLayer(world, map, 'objects', false) : null

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x
        if (!standeeMask[idx]) continue
        const t = map.tiles[idx]!
        const isLive = LIVE_STANDING_TILES.has(t) || (look === 'lab' && (t === 'I' || t === 'M' || t === 'S'))
        const isSceneryOnly = !STANDING_TILES.has(t) && !(t === 'M' && kind !== 'overworld') && t !== 'P' && t !== 'C' && !isViewBlock(t)

        const at = atFor(x, y)
        const flushLeft = RUN_TILES.has(t) && at(-1, 0) === t
        const flushRight = RUN_TILES.has(t) && at(1, 0) === t
        const flushEdges = flushLeft || flushRight
        const scaleH =
          t === 'T' ? 1.25
            : t === 'i' ? 0.85
              : t === '*' || t === 'o' || t === 'ô' || t === 'r' ? 0.92
                : 1.0

        let slot: CutoutSlot | null = null
        if (!isLive && !isSceneryOnly) {
          // Deduplicate static cutouts by visual signature!
          let key: string
          if (t === 'T') {
            // Preserve the two canopy moods (teal vs moonlit violet) + 4 subtle leaf variants,
            // while painting each tree as an individual round die-cut paper crown!
            const moon = hash2(Math.floor(x / 6), Math.floor(y / 6), 7) > (look === 'wild' ? 0.4 : 0.56) ? 1 : 0
            key = `T:${moon}:${(x * 3 + y * 5) & 3}`
          } else if (RUN_TILES.has(t)) {
            key = `${t}:${flushLeft ? 1 : 0}:${flushRight ? 1 : 0}:${t === '[' || t === 'q' ? (x + y) & 3 : 0}`
          } else if (t === 'Y') {
            key = `Y:${hash2(x, y, 61) > 0.5 ? 1 : 0}`
          } else if (t === 'S' && map.id === 'arcade') {
            key = 'S:marquee'
          } else {
            key = `${t}:${(x * 7 + y * 11) & 1}`
          }
          slot = staticCache.get(key) ?? null
          if (!slot) {
            slot = allocSlot(false, x, y, flushEdges, scaleH)
            if (slot) {
              paintStaticCutoutIntoSlot(slot, map, x, y, t, flushLeft, flushRight)
              staticCache.set(key, slot)
            }
          }
        } else {
          slot = allocSlot(isLive, x, y, flushEdges, scaleH)
          if (slot) {
            if (isSceneryOnly && sceneryLayer) {
              cutoutCtx.drawImage(
                sceneryLayer.canvas,
                x * T,
                y * T,
                T,
                T,
                slot.ax + CUTOUT_PAD_X,
                slot.ay + CUTOUT_PAD_TOP,
                T,
                T,
              )
              applyPaperCutoutBorder(cutoutCtx, slot.ax, slot.ay, slot.aw, slot.ah, false, false)
            } else {
              paintStaticCutoutIntoSlot(slot, map, x, y, t, flushLeft, flushRight)
            }
            if (isLive) liveSlots.push(slot)
          }
        }

        if (slot) {
          cutouts.push({
            col: x,
            row: y,
            tile: t,
            slot,
            hideWhenMoving: t === 'b' || t === 'B' || t === 'μ' || t === 'ν',
          })
        }
      }
    }

    cutoutTexture.needsUpdate = true
    cutoutEmissiveTexture.needsUpdate = true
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
    // Paint with a custom tile lookup: for trees `'T'`, isolate neighbors so every tree
    // becomes a lush rounded die-cut paper crown + trunk rather than a square merged blob!
    const tileFn = (qx: number, qy: number): TileChar => {
      if (t === 'T' && (qx !== tx || qy !== ty)) return '.'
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

    // For arcade's HIGH SCORES marquee sign `'S'` (paintField passes marquee=false), add neon screen detail.
    if (t === 'S' && map.id === 'arcade') {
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

    cutoutCtx.clearRect(slot.ax, slot.ay, slot.aw, slot.ah)
    cutoutCtx.drawImage(scratchCanvas, slot.ax, slot.ay)
    applyPaperCutoutBorder(cutoutCtx, slot.ax, slot.ay, slot.aw, slot.ah, flushLeft, flushRight)
    copyEmissivePixels(cutoutCtx, cutoutEmissiveCtx, slot.ax, slot.ay, slot.aw, slot.ah)
  }

  /** Repaint all live standing tile slots (lamp heads, tiki flames, chests, crystals, monitors, raised blocks). */
  function updateLiveCutouts(state: GameState, time: number, reduced: boolean, lights: Light[], night: number): void {
    const map = state.map
    const dummyLights: Light[] = []
    for (const slot of liveSlots) {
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
      // Overlay the authentic 8-bit live tile frame at exact local coords (cx = tx*T, cy = ty*T).
      drawLiveTiles(
        scratchCtx,
        world,
        state,
        tx * T,
        ty * T,
        T,
        T,
        time,
        dummyLights,
        reduced,
        night,
        'flat',
        true,
      )
      scratchCtx.restore()

      cutoutCtx.clearRect(slot.ax, slot.ay, slot.aw, slot.ah)
      cutoutCtx.drawImage(scratchCanvas, slot.ax, slot.ay)
      applyPaperCutoutBorder(cutoutCtx, slot.ax, slot.ay, slot.aw, slot.ah, flushLeft, flushRight)
      copyEmissivePixels(cutoutCtx, cutoutEmissiveCtx, slot.ax, slot.ay, slot.aw, slot.ah)
    }
    void lights
    if (liveSlots.length > 0) {
      cutoutTexture.needsUpdate = true
      cutoutEmissiveTexture.needsUpdate = true
    }
  }

  /** Composite decals + live overlays onto `archCanvas` & `emissiveCanvas` and floor marks onto `groundCanvas`. */
  function compositeDynamicLayers(
    state: GameState,
    time: number,
    reduced: boolean,
    lights: Light[],
    night: number,
    cx: number,
    cy: number,
    vw: number,
    vh: number,
  ): void {
    // --- Ground canvas: base + floor marks + live flat tiles inside viewport ---
    groundCtx.clearRect(0, 0, mapPxW, mapPxH)
    groundCtx.drawImage(groundStaticCanvas, 0, 0)
    // Clip dynamic ground overlays to the visible camera window and draw floor marks (stencils, pot stands, echo).
    const x0 = Math.max(0, Math.floor(cx / T) - 2)
    const y0 = Math.max(0, Math.floor(cy / T) - 2)
    const x1 = Math.min(cols - 1, Math.floor((cx + vw) / T) + 2)
    const y1 = Math.min(rows - 1, Math.floor((cy + vh) / T) + 2)
    groundCtx.save()
    drawFloorMarks(groundCtx, world, state, 0, 0, time, reduced)
    groundCtx.beginPath()
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const idx = ty * cols + tx
        if (buildingMask[idx] || wallMask[idx] || standeeMask[idx]) continue
        const t = state.map.tiles[idx]!
        if (t === '~' || t === 'ω') continue
        groundCtx.rect(tx * T, ty * T, T, T)
      }
    }
    groundCtx.clip()
    groundCtx.translate(cx, cy)
    drawLiveTiles(groundCtx, world, state, cx, cy, vw, vh, time, lights, reduced, night, 'flat', true)
    groundCtx.restore()
    groundTexture.needsUpdate = true

    // --- Architecture canvas: spotless buildings/walls + full-scale neon decals + live wall/building signs ---
    archCtx.clearRect(0, 0, mapPxW, mapPxH)
    archCtx.drawImage(archBaseCanvas, 0, 0)
    // Paint live building/wall tiles (`M` overworld neon signs, `X` laser gates) clipped to visible arch cells.
    let hasLiveArch = false
    archCtx.save()
    archCtx.beginPath()
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const idx = ty * cols + tx
        if (!buildingMask[idx] && !wallMask[idx]) continue
        const t = state.map.tiles[idx]!
        if (t === 'M' || t === 'X') {
          archCtx.rect(tx * T, ty * T, T, T)
          hasLiveArch = true
        }
      }
    }
    if (hasLiveArch) {
      archCtx.clip()
      archCtx.translate(cx, cy)
      const archLights: Light[] = []
      drawLiveTiles(archCtx, world, state, cx, cy, vw, vh, time, archLights, reduced, night, 'flat', true)
    }
    archCtx.restore()

    // Full-scale crisp decals (`PETTER HAREIM`, `PHAREIM.NO`, `LIBRARY`, `ARCADE`, `VIP`, `SLEEPER_`, `VIP LOUNGE`, `BAR`).
    const decalFrame = { t: time, reduced, maxW: mapPxW }
    drawDecals(archCtx, def.decals, 0, 0, mapPxW, mapPxH, decalFrame, lights)
    archTexture.needsUpdate = true

    // --- Emissive canvas: cached static lit windows/trims + live M/X + full-colour glowing neon decals ---
    emissiveCtx.clearRect(0, 0, mapPxW, mapPxH)
    emissiveCtx.drawImage(emissiveStaticCanvas, 0, 0)
    if (hasLiveArch) {
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const idx = ty * cols + tx
          if (!buildingMask[idx] && !wallMask[idx]) continue
          const t = state.map.tiles[idx]!
          if (t === 'M' || t === 'X') copyEmissivePixels(archCtx, emissiveCtx, tx * T, ty * T, T, T)
        }
      }
    }
    // Stamp decals cleanly in full tube colour onto emissive map so roof/wall lettering pops on the paper stage.
    const emissiveDecalLights: Light[] = []
    drawDecals(emissiveCtx, def.decals, 0, 0, mapPxW, mapPxH, decalFrame, emissiveDecalLights)
    emissiveTexture.needsUpdate = true
  }

  // Initial full bake on map creation.
  classifyMap(s)
  bakeGroundStatic(m)
  bakeArchStatic(m)
  bakeCutoutAtlas(s)
  const initLights: Light[] = []
  compositeDynamicLayers(s, 0, false, initLights, 0, 0, 0, mapPxW, mapPxH)
  updateLiveCutouts(s, 0, false, initLights, 0)

  let lastVersion = m.version
  let lastView = s.view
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
    cutoutWidth: CUT_W,
    cutoutHeight: CUT_H,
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
    isExitTile(col: number, row: number): boolean {
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false
      return ownExits.has(row * cols + col)
    },
    isExtrudedBuildingCell(col: number, row: number): boolean {
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false
      return buildingMask[row * cols + col] === 1
    },
    getGroundElevation(tileX: number, tileY: number): number {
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
    ) {
      let geometryDirty = false
      const map = state.map

      // Rebuild changed tile neighborhoods if map mutated (cut bushes, opened doors, pushed blocks, drained sluice, view toggle).
      if (map.version !== lastVersion || state.view !== lastView) {
        lastVersion = map.version
        lastView = state.view
        updateTileLayer(baseLayer, world, map)
        classifyMap(state)
        bakeGroundStatic(map)
        bakeArchStatic(map)
        bakeCutoutAtlas(state)
        geometryDirty = true
      }

      // Quantize live tile + decal + floor-mark redraws to the stop-motion pose clock (e.g. 12 fps).
      const fps = Math.max(4, Math.min(24, poses || 12))
      const beat = reduced ? 0 : Math.floor(time * fps)
      const camKey = `${Math.floor(cx / 64)},${Math.floor(cy / 64)}`
      const needLive = geometryDirty || beat !== lastBeat || camKey !== lastCamKey

      if (needLive) {
        lastBeat = beat
        lastCamKey = camKey
        compositeDynamicLayers(state, time, reduced, lights, night, cx, cy, vw, vh)
        updateLiveCutouts(state, time, reduced, lights, night)
      } else {
        // Still collect tile lights for the current frame without re-uploading canvases.
        const dummy = scratchCtx
        drawLiveTiles(dummy, world, state, cx, cy, vw, vh, time, lights, reduced, night, 'flat', true)
      }

      return { geometryDirty, liveUpdated: needLive }
    },
    dispose(): void {
      groundTexture.dispose()
      archTexture.dispose()
      emissiveTexture.dispose()
      cutoutTexture.dispose()
      cutoutEmissiveTexture.dispose()
    },
  }
}

export { PAPER_CORE_HEX, PAPER_BACK_HEX }
