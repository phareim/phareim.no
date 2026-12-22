/**
 * What a tile is, once the world gets depth. Pure: reads tile chars only.
 *
 * Used by the 2D fallback shadow caster (`shade.ts`) to know which tiles are
 * raised masses (`top` / `face`) and which stand alone (`card`).
 */
import type { MapKind, TileChar } from '../types'
import { isViewBlock } from '../world/tiles'

export type At = (dx: number, dy: number) => TileChar

export interface Shape {
  k: 'flat' | 'top' | 'face' | 'card'
  /** top: height in px. */
  h: number
  /** top: rows the footprint lies south of the tile. */
  f: number
  /** face: face rows below this one. */
  d: number
  /** top: has side walls. */
  sides: boolean
}

const make = (k: Shape['k'], h = 0, f = 0, d = 0, sides = false): Shape => Object.freeze({ k, h, f, d, sides })

export const FLAT = make('flat')
export const CARD = make('card')
export const FACE0 = make('face', 0, 0, 0)
export const FACE1 = make('face', 0, 0, 1)
export const WALL_TOP = make('top', 16, 1, 0, true)
export const ROOF = make('top', 32, 2, 0, true)
export const CANOPY = make('top', 16, 1, 0, true)

const isWall = (t: TileChar) => t === '#' || t === '%' || t === '^'
const isDoor = (t: TileChar) => t === 'L' || t === 'K' || t === 'X'
const isTree = (t: TileChar) => t === 'T'
const isBuilding = (t: TileChar) => t === 'H' || t === 'M'
/** Things that stand alone on their tile. */
const CARDS = new Set<TileChar>(['*', 'o', 'r', 'R', 't', 'S', 'G', '$', 'I', 'c', 'Y', '|', '}', 'b', 'B', 'i', 'β', 'μ', 'ν', 'π', 'ρ', 'κ', 'ξ', 'Θ', 'Λ', 'Φ', 'Ξ', '▣', '▤', '▥', '▦', '▧', 'ô', '▩'])
/** Things that come in rows: a row along x stands up as one strip, a row along y lies down. */
const RUNS = new Set<TileChar>(['F', '¤', 'n', 'w', '(', '[', 'q', 'l'])

/**
 * The shape of tile `t`. `own`: an exit draws this tile itself (a cabinet, a
 * kiosk), so the tile is bare ground. `raised`: a block that goes up and down (a crystal block, a view block) is
 * up.
 */
export function shapeOf(t: TileChar, kind: MapKind, at: At, own = false, raised = false): Shape {
  if (own) return FLAT
  if (isWall(t)) {
    const below = at(0, 1)
    const face = !isWall(below) && !(kind === 'dungeon' && (below === 'L' || below === 'K'))
    if (face) return FACE0
    if (isDoor(below)) {
      const under = at(0, 2)
      if (kind === 'overworld' || isWall(under) || isDoor(under)) return FLAT
    }
    if (kind !== 'overworld') {
      const west = at(-1, 0)
      if (!isWall(west) && !isDoor(west)) return FLAT
    }
    return WALL_TOP
  }
  if (isDoor(t)) {
    const below = at(0, 1)
    return kind !== 'overworld' && !isWall(below) && !isDoor(below) ? FACE0 : FLAT
  }
  if (kind === 'overworld') {
    const b = (q: TileChar) => isBuilding(q) || q === 'D'
    if (isBuilding(t)) {
      if (!b(at(0, 1))) return FACE0
      if (!b(at(0, 2))) return FACE1
      return ROOF
    }
    if (t === 'D') return isBuilding(at(0, -1)) ? FACE0 : FLAT
  } else {
    if (t === 'M') return CARD
    if (t === 'D') return isWall(at(-1, 0)) && isWall(at(1, 0)) && !isWall(at(0, 1)) && at(0, 1) !== 'D' ? FACE0 : FLAT
  }
  if (isTree(t)) return isTree(at(0, 1)) ? CANOPY : CARD
  if (t === 'P' || t === 'C' || isViewBlock(t)) return raised ? CARD : FLAT
  if (CARDS.has(t)) return CARD
  if (RUNS.has(t)) {
    if (at(-1, 0) === t || at(1, 0) === t) return FACE0
    if (at(0, -1) === t || at(0, 1) === t) return FLAT
    return CARD
  }
  return FLAT
}
