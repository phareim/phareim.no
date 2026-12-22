/**
 * The ending's pictures (`MapDef.finale` in `../world/understory.ts`, played by `../engine/finale.ts`): one function a
 * name, each drawing one frame of `f.w` × `f.h` HUD px. `world` paints nothing: the room itself is the picture. Under
 * reduced motion (`f.reduced`) a picture stands still. Comes with the lazy chunk.
 *
 * Placeholders: a dark sheet with what the picture will be written on it.
 */
import { drawText, textWidth } from '../../base/pixel/font'
import type { FinaleFrame, FinalePainter, G } from './pics'

const sheet = (g: G, f: FinaleFrame, title: string) => {
  g.globalAlpha = f.reduced ? 1 : Math.min(1, f.t / 0.5)
  g.fillStyle = '#0b0616'
  g.fillRect(0, 0, f.w, f.h)
  drawText(g, title, Math.round((f.w - textWidth(title)) / 2), Math.round(f.h * 0.3), '#7dffb8', '#0b0616')
  g.globalAlpha = 1
}

const PICTURES: Record<string, (g: G, f: FinaleFrame) => void> = {
  world: () => {},
  shelves: (g, f) => sheet(g, f, 'THE SHELVES LET GO'),
  voices: (g, f) => sheet(g, f, 'UP THROUGH THE WOOD'),
  hat: (g, f) => sheet(g, f, 'ONE TAKES ITS HAT OFF'),
  sisters: (g, f) => sheet(g, f, 'TWO SISTERS'),
  dusk: (g, f) => sheet(g, f, 'DUSK'),
}

export const paintFinale: FinalePainter = (g, f) => PICTURES[f.picture]?.(g, f)
