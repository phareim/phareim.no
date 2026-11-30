/**
 * Terrain in the picture (`engine/terrain.ts`): the tile painters for its ground (stone, timber, turf, earth, ore,
 * ramps, holes) and the lit and dark edges where the height changes. Both views paint from these; the isometric
 * view stands the heights up itself (`iso/terrain.ts`).
 */
import type { MapKind, MapState, TileChar } from '../types'
import { TILE } from '../types'
import { isRamp, RAMPS } from '../engine/index'

type G = CanvasRenderingContext2D
type At = (dx: number, dy: number) => TileChar
const T = TILE

const TERRAIN_CHARS = new Set<TileChar>(['а', 'б', 'в', 'д', 'е', 'ж', 'з', 'и', 'й', 'к'])
export const isTerrainChar = (t: TileChar): boolean => TERRAIN_CHARS.has(t)

const C = {
  stone: '#6f6aa0', stoneL: '#9690c4', stoneD: '#443f72', stoneDD: '#2c2852',
  dirt: '#4e3148', dirtL: '#654061', dirtD: '#352137', pebble: '#8a6a86',
  wood: '#6e3d4e', woodL: '#8e5566', woodD: '#472536',
  vein: '#2ff3ff', veinL: '#b4fbff', veinD: '#0e5d73', veinW: '#ffffff',
  hole: '#0b0616', lip: '#271a33',
}

function r(g: G, c: string, x: number, y: number, w = 1, h = 1) { g.fillStyle = c; g.fillRect(x, y, w, h) }
function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** The map being painted: its heights draw the edges of what stands up. */
let painting: MapState | null = null
/** The 8-bit view's layers also paint a cliff face under a bench (`edges`); the isometric view's do not. */
let cliffs = false
export function setTerrainPaint(m: MapState | null, faces = false) { painting = m && m.terrain ? m : null; cliffs = faces }
function rise(tx: number, ty: number): number {
  const m = painting
  if (!m || tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return 0
  return m.terrain!.h[ty * m.w + tx]! - m.terrain!.g - (isRamp(m.tiles[ty * m.w + tx]!) ? 1 : 0)
}
/** Does tile (tx, ty) stand above the ground (its picture then goes with what stands, not with the ground)? */
export const terrainRaised = (tx: number, ty: number): boolean => rise(tx, ty) > 0

function stone(g: G, px: number, py: number, tx: number, ty: number) {
  r(g, C.stone, px, py, T, T)
  for (let by = 0; by < T; by += 8) {
    const off = ((by / 8 + tx) % 2) * 4
    for (let bx = -off; bx < T; bx += 8) {
      const x0 = px + Math.max(0, bx)
      const w = Math.min(8, 8 + bx, px + T - x0)
      if (w <= 0) continue
      r(g, C.stoneL, x0, py + by, w - 1, 1)
      r(g, C.stoneD, x0 + w - 1, py + by, 1, 8)
      r(g, C.stoneD, x0, py + by + 7, w, 1)
      if (hash(tx * 4 + bx, ty * 4 + by, 3) > 0.6) r(g, C.stoneD, x0 + 2, py + by + 3, 2, 1)
    }
  }
}

function dirt(g: G, px: number, py: number, tx: number, ty: number) {
  r(g, C.dirt, px, py, T, T)
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(hash(tx, ty, i) * 15)
    const y = Math.floor(hash(tx, ty, i + 9) * 15)
    r(g, i % 3 ? C.dirtD : C.dirtL, px + x, py + y, i % 2 ? 2 : 1, 1)
  }
  r(g, C.pebble, px + 3 + Math.floor(hash(tx, ty, 30) * 9), py + 4 + Math.floor(hash(tx, ty, 31) * 8), 2, 1)
}

function timber(g: G, px: number, py: number, tx: number, ty: number) {
  r(g, C.woodD, px, py, T, T)
  for (let i = 0; i < T; i += 4) {
    r(g, C.wood, px + i, py, 3, T)
    r(g, C.woodL, px + i, py, 1, T)
    const knot = Math.floor(hash(tx + i, ty, 5) * 12)
    r(g, C.woodD, px + i + 1, py + 2 + knot, 1, 1)
  }
  r(g, '#140a22', px, py + T - 1, T, 1)
}

function ore(g: G, px: number, py: number, tx: number, ty: number) {
  stone(g, px, py, tx, ty)
  // A vein of lumen: cyan crystals set in dark teal sockets with a white glint.
  const pts: Array<[number, number]> = [[3, 4], [5, 6], [7, 7], [9, 9], [11, 10], [12, 4], [4, 11]]
  for (const [x, y] of pts) {
    r(g, C.veinD, px + x, py + y + 1, 2, 2)
    r(g, C.vein, px + x, py + y, 2, 2)
    r(g, C.veinL, px + x, py + y, 1, 1)
  }
  r(g, C.veinW, px + 7 + Math.floor(hash(tx, ty, 2) * 3), py + 7, 1, 1)
}

function hole(g: G, px: number, py: number, at: At) {
  r(g, C.hole, px, py, T, T)
  // The far wall shows: earth under the lip, darker the deeper.
  if (at(0, -1) !== 'к') { r(g, C.dirtL, px, py, T, 1); r(g, C.dirt, px, py + 1, T, 3); r(g, C.dirtD, px, py + 4, T, 2); r(g, C.lip, px, py + 6, T, 1) }
  if (at(-1, 0) !== 'к') r(g, C.dirtD, px, py, 2, T)
  if (at(1, 0) !== 'к') r(g, C.dirtD, px + T - 2, py, 2, T)
  if (at(0, 1) !== 'к') r(g, C.dirtL, px, py + T - 1, T, 1)
}

function ramp(g: G, t: TileChar, px: number, py: number, tx: number, ty: number) {
  stone(g, px, py, tx, ty)
  const d = RAMPS[t]!
  // Steps across the way it rises, lit on their noses.
  for (let i = 0; i < 4; i++) {
    const k = d[0] < 0 || d[1] < 0 ? i : 3 - i
    const c = i % 2 ? C.stone : C.stoneD
    if (d[1] !== 0) { r(g, c, px, py + k * 4, T, 4); r(g, C.stoneL, px, py + k * 4 + (d[1] < 0 ? 0 : 3), T, 1) }
    else { r(g, c, px + k * 4, py, 4, T); r(g, C.stoneL, px + k * 4 + (d[0] > 0 ? 3 : 0), py, 1, T) }
  }
}

/**
 * The edges of what stands (both views read them): a lit lip where the ground falls away north, a dark one east and
 * west, and a cliff face along the south edge, where the tile looks down on lower ground, so a bench reads as a
 * step up (not as another flat floor). A higher bench is a little lighter. `flat`: a ramp, which has no face.
 */
function edges(g: G, px: number, py: number, tx: number, ty: number, flat: boolean) {
  const h = rise(tx, ty)
  if (h <= 0) return
  const face = cliffs && !flat
  if (face) r(g, `rgba(255,244,255,${0.04 * h})`, px, py, T, T)
  if (rise(tx, ty - 1) < h) r(g, 'rgba(255,244,255,0.22)', px, py, T, 1)
  const drop = h - rise(tx, ty + 1)
  if (drop > 0 && face) {
    const f = Math.min(7, 4 + drop)
    r(g, C.stoneD, px, py + T - f, T, f)
    r(g, C.stoneDD, px, py + T - f, T, 1)
    for (let x = (tx % 2) * 4; x < T; x += 8) r(g, C.stoneDD, px + x, py + T - f + 1, 1, f - 2)
    r(g, 'rgba(11,6,22,0.6)', px, py + T - 1, T, 1)
  } else if (drop > 0) r(g, 'rgba(11,6,22,0.45)', px, py + T - 1, T, 1)
  if (rise(tx - 1, ty) < h) r(g, 'rgba(255,244,255,0.12)', px, py, 1, T)
  if (rise(tx + 1, ty) < h) r(g, 'rgba(11,6,22,0.3)', px + T - 1, py, 1, T)
}

/**
 * Paint a terrain tile (either pass). `pass`: 'base' paints what lies on the ground, 'objects' what stands up
 * (anything above the ground's level). `grass` paints the coast's grass, for the turf. True when painted.
 */
export function paintTerrainTile(kind: MapKind, g: G, t: TileChar, px: number, py: number, tx: number, ty: number, at: At, pass: 'base' | 'objects', grass: () => void): boolean {
  if (!TERRAIN_CHARS.has(t)) return false
  void kind
  // A tile that stands up (and a ramp, which rises off the ground) is painted with what stands; under it the
  // ground is plain earth.
  const up = terrainRaised(tx, ty) || isRamp(t)
  if (pass === 'base' && up) { dirt(g, px, py, tx, ty); return true }
  if (pass === 'objects' && !up) return true
  switch (t) {
    case 'а': stone(g, px, py, tx, ty); break
    case 'е': ore(g, px, py, tx, ty); break
    case 'б': timber(g, px, py, tx, ty); break
    case 'в': grass(); break
    case 'д': dirt(g, px, py, tx, ty); break
    case 'к': hole(g, px, py, at); break
    default: ramp(g, t, px, py, tx, ty)
  }
  edges(g, px, py, tx, ty, isRamp(t))
  return true
}
