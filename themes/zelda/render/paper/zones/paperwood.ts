/**
 * The Paperwood in the paper engine, and the Bindery's one room. All of it is drawn in the wood's own inks
 * (`pw/inks.ts`) and nothing here is used anywhere else: the ground (`pw/ground.ts`), the landmarks (`pw/wood.ts`),
 * what is under the pane (`pw/window.ts`), the slack and the taut tapes (`pw/tapes.ts`) and the Bindery (`pw/bindery.ts`).
 *
 * Whatever stands, stands on tiles nobody can walk on, and opens round the hero when he goes behind it.
 */
import { UNPRINTED } from '../forest'
import { Cards } from './pw/cards'
import { readGround } from './pw/ground'
import { buildHouse } from './pw/house'
import { mountPw } from './pw/stage'
import { buildTapes } from './pw/tapes'
import { buildWindow, UNDER } from './pw/window'
import { buildLandmarks } from './pw/wood'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const WALL_Y = 1.48

function buildWood(ctx: ZoneBuildContext) {
  const unprinted = UNPRINTED.paperwood!
  const cards = new Cards(ctx.groundY, unprinted)
  const ground = readGround({ cols: ctx.cols, rows: ctx.rows, tiles: ctx.state.map.tiles, slack: new Set((ctx.def.tapes ?? []).flatMap(t => t.at)), unprinted })
  const wood = buildLandmarks(ctx, cards, ground)
  buildHouse(ctx, cards)
  buildWindow(cards)
  const tapes = buildTapes(ctx, cards)
  const { meshes } = mountPw(ctx, cards, ground)
  const under = meshes.get(UNDER)!
  under.castShadow = false
  ctx.addAnimator((u) => {
    wood.spin(meshes, u.stopTime)
    tapes.show(meshes)
    under.visible = u.sideMix > 0.01
  })
}

function buildBindery(ctx: ZoneBuildContext, kit: ZoneKit) {
  for (const x of [0.55, ctx.cols - 0.55]) kit.addTissueLamp({ x, z: 0.55, y: WALL_Y, height: 0.5, radius: 0.2, color: '#ffb45c', pole: false, lightRadius: 4, lightAlpha: 0.6 })
}

export const paperwoodZone: ZonePropModule = {
  id: 'paperwood',
  matches: mapId => mapId === 'paperwood' || mapId === 'bindery',
  build(ctx, kit) {
    if (ctx.mapId === 'bindery') buildBindery(ctx, kit)
    else buildWood(ctx)
  },
}
