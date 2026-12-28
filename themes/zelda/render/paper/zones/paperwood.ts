/**
 * The Paperwood in the paper engine, and the Bindery's one room. All of it is drawn in the wood's own inks
 * (`pw/inks.ts`) and nothing here is used anywhere else: the ground (`pw/ground.ts`), the landmarks (`pw/wood.ts`),
 * what is under the pane (`pw/window.ts`), and the Bindery (`pw/bindery.ts`).
 *
 * Whatever stands, stands on tiles nobody can walk on, and opens round the hero when he goes behind it.
 */
import { createStorm, emitThunder, stepStorm } from '../../../engine/storm'
import { wake } from '../../../pace'
import { UNPRINTED } from '../forest'
import { PAPER_UNIFORMS } from '../paperShader'
import { buildRoom } from './pw/bindery'
import { Cards } from './pw/cards'
import { readGround } from './pw/ground'
import { buildHouse } from './pw/house'
import { readRoom } from './pw/room'
import { mountPw } from './pw/stage'
import { mountShell } from './pw/shell'
import { mountStormFigure } from './pw/stormFigure'
import { buildWindow, UNDER } from './pw/window'
import { buildLandmarks } from './pw/wood'
import type { ZoneBuildContext, ZonePropModule } from './types'

function buildWood(ctx: ZoneBuildContext) {
  const unprinted = UNPRINTED.paperwood!
  const cards = new Cards(ctx.groundY, unprinted)
  const ground = readGround({ cols: ctx.cols, rows: ctx.rows, tiles: ctx.state.map.tiles, tapes: (ctx.def.tapes ?? []).map(t => t.at), unprinted })
  const wood = buildLandmarks(ctx, cards, ground)
  buildHouse(ctx, cards)
  buildWindow(cards)
  const { meshes } = mountPw(ctx, cards, ground)
  mountShell(ctx)
  const under = meshes.get(UNDER)!
  under.castShadow = false

  // G10: Paperwood storm strips ink & tape to bare unprinted card, revealing the Clockmaker cutout in the flash.
  const storm = createStorm()
  const clockmaker = mountStormFigure(ctx)
  if (import.meta.dev && typeof window !== 'undefined') {
    (window as unknown as { __storm?: typeof storm }).__storm = storm
  }
  ctx.trackDisposable({
    dispose() {
      PAPER_UNIFORMS.uBare.value = 0
      if (import.meta.dev && typeof window !== 'undefined') {
        const w = window as unknown as { __storm?: typeof storm }
        if (w.__storm === storm) delete w.__storm
      }
    },
  })

  let prevTime = -1
  ctx.addAnimator((u) => {
    wood.spin(meshes, u.stopTime)
    under.visible = u.sideMix > 0.01
    const rawDt = prevTime < 0 ? 0 : Math.min(0.1, Math.max(0, u.time - prevTime))
    prevTime = u.time
    const dt = u.dark || u.s.mode !== 'play' || !!u.s.dialog ? 0 : rawDt
    const out = stepStorm(storm, u.s, dt, u.reduced)
    PAPER_UNIFORMS.uBare.value = out.bare
    if (out.bare > 0.01 || out.flash > 0) wake(0.4)
    if (out.thunder !== null) emitThunder(out.thunder)
    const fig = out.figure
    clockmaker.update({
      visible: !!fig?.visible && out.bare > 0.05,
      x: fig?.x ?? 0,
      y: fig?.y ?? 0,
      tip: !!fig?.tip,
      heroX: u.s.hero.x,
      heroY: u.s.hero.y,
    })
  })
}

function buildBindery(ctx: ZoneBuildContext) {
  const cards = new Cards(ctx.groundY, () => 0)
  const room = buildRoom(ctx, cards)
  const { meshes } = mountPw(ctx, cards, readRoom(ctx.cols, ctx.rows))
  ctx.addAnimator(() => room.show(meshes))
}

export const paperwoodZone: ZonePropModule = {
  id: 'paperwood',
  matches: mapId => mapId === 'paperwood' || mapId === 'bindery',
  build(ctx) {
    if (ctx.mapId === 'bindery') buildBindery(ctx)
    else buildWood(ctx)
  },
}
