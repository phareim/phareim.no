/**
 * The Understory's set pieces in the paper engine: the wood from behind, twelve rooms of 16 by 12. Everything stands on
 * the walls' tops or high over the floor (y >= 1.75). First lamps only; the rest is to come.
 */
import type { ZonePropModule } from './types'

const WALL_Y = 1.16

export const understoryZone: ZonePropModule = {
  id: 'understory',
  matches: mapId => mapId === 'understory',
  build(ctx, kit) {
    const { w, h } = ctx.def.cell!
    for (let y = 0; y < ctx.rows; y += h) for (let x = 0; x < ctx.cols; x += w) {
      kit.addTissueLamp({ x: x + 0.5, z: y + 0.5, y: WALL_Y, height: 0.5, radius: 0.2, color: (x / w + y / h) % 2 ? '#7dffb8' : '#ffb45c', pole: false, lightRadius: 3.6, lightAlpha: 0.5 })
    }
  },
}
