/**
 * The Paperwood's set pieces in the paper engine, and the Bindery's one room. Everything stands on trees (`T`), on roofs
 * (`H`), on walls, or high over the road (y >= 1.65), so nothing here is ever in anybody's way. What a map's tiles draw
 * by themselves (the woods, the houses, tape, spools, decks) is not repeated. A first few lamps; the rest is to come.
 */
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const WALL_Y = 1.48

function buildWood(_ctx: ZoneBuildContext, kit: ZoneKit) {
  // The Label's two lamps, and one by the Bindery.
  for (const [x, z, color] of [[12.5, 6.5, '#ffb45c'], [12.5, 13.5, '#7dffb8'], [21.5, 23.5, '#ffb45c']] as const) {
    kit.addTissueLamp({ x, z, y: 0.6, height: 0.6, radius: 0.24, color, pole: true, lightRadius: 4, lightAlpha: 0.5 })
  }
}

function buildBindery(ctx: ZoneBuildContext, kit: ZoneKit) {
  for (const x of [0.55, ctx.cols - 0.55]) kit.addTissueLamp({ x, z: 0.55, y: WALL_Y, height: 0.5, radius: 0.2, color: '#ffb45c', pole: false, lightRadius: 4, lightAlpha: 0.6 })
}

export const paperwoodZone: ZonePropModule = {
  id: 'paperwood',
  matches: mapId => mapId === 'paperwood' || mapId === 'bindery',
  build(ctx, kit) {
    if (ctx.mapId === 'bindery') buildBindery(ctx, kit)
    else buildWood(ctx, kit)
  },
}
