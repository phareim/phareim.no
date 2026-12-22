/**
 * Scenery helpers for `MapDef.isoLandmarks` (`IsoLandmark`): solid stand-in footprints (`engine/map.ts`,
 * `render/standIns.ts`), handcrafted 8-bit overlays (`render/tiles.ts`), and roadside lantern perches for
 * night moths (`render/wildlife.ts`).
 */
import type { IsoLandmark } from '../types'

/** A landmark: art id, the ground point under its middle (tiles), and any solid/cover/lit metadata. */
export const prop = (art: string, x: number, y: number, details: Partial<IsoLandmark> = {}): IsoLandmark => ({ art, x, y, ...details })
/** A road lantern perch on a verge (`render/wildlife.ts` gathers night moths around `road_lantern_*`). */
export const lantern = (tone: 'pink' | 'cyan' | 'violet' | 'gold' | 'rose', x: number, y: number): IsoLandmark =>
  prop(`road_lantern_${tone}_off`, x, y)
/** The tiles a thing stands on, solid to walkers (`IsoLandmark.solid`): w × h from tile (x, y). */
export const at = (x: number, y: number, w = 1, h = 1) => ({ solid: { x, y, w, h } })
