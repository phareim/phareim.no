/**
 * What a foe's blow will hit, stencilled on the floor before it lands: shapes in tiles, read off the foe's own brain
 * state (`wildFoes.ts` asks the same shapes when it strikes, `inStencil`), so that standing outside the paint is
 * standing clear. Drawn flat under everything that stands (`render/floorMarks.ts`).
 */
import type { Enemy } from '../types'
import { angleDiff } from './util'
import { brainOf } from './foeBrain'
import { wildFoeStencils } from './wildFoes'

export type StencilShape =
  /** A lane from (x0, y0) to (x1, y1) along `a`, `w` tiles wide, and `cap` tiles on past each end. */
  | { t: 'lane'; x0: number; y0: number; x1: number; y1: number; a: number; w: number; cap: number }
  | { t: 'ring'; x: number; y: number; r: number }
  /** The sector of radius `r` and angle `arc` about the way `a`. */
  | { t: 'arc'; x: number; y: number; r: number; a: number; arc: number }
  /** A plain rectangle from (x0, y0) `len` tiles along the unit way (ux, uy), `w` wide. */
  | { t: 'strip'; x0: number; y0: number; ux: number; uy: number; len: number; w: number }
/** `k`: 0 to 1 as its tell runs out. */
export type Stencil = StencilShape & { k: number }

/** Is a hero's middle at (x, y) in the paint? */
export function inStencil(s: StencilShape, x: number, y: number): boolean {
  switch (s.t) {
    case 'lane': {
      const ux = Math.cos(s.a)
      const uy = Math.sin(s.a)
      const u = (x - s.x0) * ux + (y - s.y0) * uy
      const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0)
      return u >= -s.cap && u <= len + s.cap && Math.abs((y - s.y0) * ux - (x - s.x0) * uy) <= s.w / 2
    }
    case 'ring': return Math.hypot(x - s.x, y - s.y) <= s.r
    case 'arc': {
      const d = Math.hypot(x - s.x, y - s.y)
      return d <= s.r && (d < 1e-6 || angleDiff(Math.atan2(y - s.y, x - s.x), s.a) <= s.arc / 2)
    }
    case 'strip': {
      const u = (x - s.x0) * s.ux + (y - s.y0) * s.uy
      return u >= 0 && u <= s.len && Math.abs((y - s.y0) * s.ux - (x - s.x0) * s.uy) <= s.w / 2
    }
  }
}

/** The stencils a foe shows now. */
export const stencilsOf = (e: Enemy): Stencil[] => (e.dead ? [] : brainOf(e.kind)?.stencils?.(e) ?? wildFoeStencils(e))
