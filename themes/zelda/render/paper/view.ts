/**
 * Paper Theatre ("Papirklipp") 3D View entry point for `ENGINE_LOADERS.paper`.
 *
 * Orchestrates:
 *   - `stage.ts`: WebGL2 3D theatre stage, camera (`turn = 0`), shadow rig, lights & projection
 *   - `sky.ts`: cut-paper horizon hills, sun on a stick / moon on a thread, hanging clouds, indoor theatre box
 *   - `terrain.ts` + `atlas8bit.ts`: stepped craft-paper ground, scalloped water, 3D folded buildings & cutouts
 *   - `standees.ts`: 8-bit die-cut paper-doll standees ("Papirdukker") for all dynamic actors & exits
 *   - `confetti.ts`: 3D fluttering cut-paper confetti bursts on hits, cuts, pot shatters, kills & chests
 *
 * Keeps `phareim.no`'s authentic 8-bit `classic` pixel art razor-sharp while framing the entire
 * world inside an Eventyrland-inspired tactile 3D paper theatre diorama.
 */
import type { Enemy, GameState, Rect, TileChar } from '../../types'
import { roomed, TILE } from '../../types'
import { mapInfo } from '../../engine/index'
import { nightOf } from '../daylight'
import { nearExit } from '../exits'
import { NEON_SKIN } from '../hud'
import type { Finish, FrameUI, Kit, Place, Stands, Vec, View, ViewFactory } from '../renderer'
import { queueEightOverlays, type Light } from '../tiles'
import { createConfettiSystem, type ConfettiSystem } from './confetti'
import { createPaperSky, type PaperSky } from './sky'
import { createPaperStage, type PaperStage } from './stage'
import { createPaperStandees, type PaperStandees } from './standees'
import { createPaperTerrain, type PaperTerrain } from './terrain'

const T = TILE

/** Fallback classic frame drawer (used if WebGL2 is unavailable or for `kind === 'side'` rooms). */
function drawClassicDelegated(kit: Kit, s: GameState, ui: FrameUI, dt: number): void {
  const g = kit.scene()
  const pic = kit.classic.world(s, ui)
  kit.classic.light(s, ui, pic)
  g.globalCompositeOperation = 'multiply'
  g.drawImage(kit.lightMap().canvas, 0, 0)
  g.globalCompositeOperation = 'source-over'
  kit.classic.glows(g, s, ui, dt, pic)
  kit.classic.rooms(g, s, pic, '#05030c')
  const fade = kit.flashFade(g, s, ui, dt)
  kit.present(fade, (bg) => kit.classic.bloom(bg, s, ui, pic))
  kit.hudLayer(s, ui, dt, pic.cx, pic.cy, s.hero.y * T - pic.cy)
}

function classicFallbackView(kit: Kit): View {
  return {
    turn: 0,
    draw(s, ui, dt) {
      drawClassicDelegated(kit, s, ui, dt)
    },
  }
}

function numParam(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function withinRect(z: Rect, x: number, y: number, pad: number): boolean {
  return x >= z.x - pad && x < z.x + z.w + pad && y >= z.y - pad && y < z.y + z.h + pad
}

/**
 * Default-exported `ViewFactory` loaded lazily by `ENGINE_LOADERS.paper`.
 */
const createPaperView: ViewFactory = (kit: Kit): View => {
  let stage: PaperStage
  try {
    stage = createPaperStage()
  } catch {
    return classicFallbackView(kit)
  }

  const world = kit.world
  const sky: PaperSky = createPaperSky(stage.skyGroup)
  const terrain: PaperTerrain = createPaperTerrain(stage.terrainGroup)
  const standees: PaperStandees = createPaperStandees(stage.actorGroup)
  const confetti: ConfettiSystem = createConfettiSystem(stage.fxGroup)

  const lights: Light[] = []
  let warmedMapId = ''
  let activeMapId = ''

  // Lightweight state diff trackers to trigger 3D cut-paper confetti bursts on gameplay events.
  let prevMapVersion = -1
  let prevFlagsVersion = -1
  let prevTiles: TileChar[] = []
  const enemySnap = new Map<Enemy, { hp: number; dead: boolean }>()
  const seenBlasts = new WeakSet<object>()
  const openedChests = new Set<string>()
  let wasSwinging = false
  let wasRolling = false
  const filteredItems: import('../renderer').SceneItem[] = []
  const nudgeVec = { x: 0, y: 0 }
  const heroFocusBuf = { x: 0, y: 0 }
  const finishBuf: Finish = { scanlines: 0, bloom: 0, vignette: 0 }

  function resetTrackers(s: GameState): void {
    activeMapId = s.map.id
    prevMapVersion = s.map.version
    prevFlagsVersion = s.flagsVersion ?? 0
    prevTiles = s.map.tiles.slice()
    enemySnap.clear()
    for (const e of s.map.enemies) {
      enemySnap.set(e, { hp: e.hp, dead: e.dead })
    }
    openedChests.clear()
    for (const flag of Object.keys(s.flags)) {
      if (flag.startsWith('chest:')) openedChests.add(flag)
    }
    wasSwinging = !!s.hero.swing
    wasRolling = !!s.hero.roll
    confetti.clear()
  }

  function emitGameplayConfetti(s: GameState, ui: FrameUI): void {
    if (ui.paused || ui.attract) return
    const m = s.map

    // 1. Enemy hit / kill paper-confetti bursts
    for (const e of m.enemies) {
      const prev = enemySnap.get(e)
      if (!prev) {
        enemySnap.set(e, { hp: e.hp, dead: e.dead })
        continue
      }
      if (!prev.dead && e.dead) {
        const ey = terrain.getGroundElevation(e.x, e.y)
        confetti.spawn(e.x, e.y, ey + 0.55, '#ff2fa0', 14, 'poof')
      } else if (e.hp < prev.hp) {
        const ey = terrain.getGroundElevation(e.x, e.y)
        confetti.spawn(e.x, e.y, ey + 0.5, s.inv.arc ? '#ffd23f' : '#2ff3ff', 8, 'hit')
      }
      prev.hp = e.hp
      prev.dead = e.dead
    }

    // 2. Bush cut / pot shatter / cracked wall destroyed (`m.version` changed)
    if (m.version !== prevMapVersion) {
      prevMapVersion = m.version
      const len = Math.min(prevTiles.length, m.tiles.length)
      let bursts = 0
      for (let i = 0; i < len && bursts < 6; i++) {
        const before = prevTiles[i]!
        const after = m.tiles[i]!
        if (before === after) continue
        const col = i % m.w
        const row = Math.floor(i / m.w)
        const ey = terrain.getGroundElevation(col + 0.5, row + 0.5)
        if (before === '*' || before === ';' || before === 'l') {
          confetti.spawn(col + 0.5, row + 0.5, ey + 0.35, before === '*' ? '#46b595' : '#56c9b8', 9, 'cut')
          bursts++
        } else if (before === 'o' || before === 'ô' || before === 'r' || before === 'R' || before === '%') {
          confetti.spawn(col + 0.5, row + 0.5, ey + 0.38, before === 'o' || before === 'ô' ? '#e07a4e' : '#8f86b8', 11, 'shatter')
          bursts++
        }
      }
      prevTiles = m.tiles.slice()
    }

    // 3. Newly opened chests (only scan when flags actually changed!)
    const fv = s.flagsVersion ?? 0
    if (fv !== prevFlagsVersion) {
      prevFlagsVersion = fv
      const info = mapInfo(world, m.id)
      for (const [idx, ch] of info.chests) {
        const flag = `chest:${ch.id}`
        if (!openedChests.has(flag) && s.flags[flag]) {
          openedChests.add(flag)
          const col = idx % m.w
          const row = Math.floor(idx / m.w)
          const ey = terrain.getGroundElevation(col + 0.5, row + 0.5)
          confetti.spawn(col + 0.5, row + 0.5, ey + 0.6, '#ffd23f', 20, 'chest')
        }
      }
    }

    // 4. Bomb blasts
    for (const b of m.blasts) {
      if (seenBlasts.has(b)) continue
      seenBlasts.add(b)
      const ey = terrain.getGroundElevation(b.x, b.y)
      confetti.spawn(b.x, b.y, ey + 0.48, '#ff8a3d', 16, 'shatter')
    }

    // 5. Hero swing sparks & roll dust scraps
    const swinging = !!s.hero.swing
    if (swinging && !wasSwinging) {
      const a = s.hero.swing?.a ?? ({ up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[s.hero.dir])
      const sx = s.hero.x + Math.cos(a) * 0.75
      const sy = s.hero.y + Math.sin(a) * 0.75
      const ey = terrain.getGroundElevation(sx, sy)
      confetti.spawn(sx, sy, ey + 0.45, s.inv.arc ? '#ffd23f' : '#2ff3ff', 4, 'spark')
    }
    wasSwinging = swinging

    const rolling = !!s.hero.roll
    if (rolling && !wasRolling) {
      const ey = terrain.getGroundElevation(s.hero.x, s.hero.y)
      confetti.spawn(s.hero.x, s.hero.y + 0.25, ey + 0.14, '#fff6e0', 5, 'dust')
    }
    wasRolling = rolling
  }

  function ready(_hurry: boolean, s?: GameState): boolean {
    if (!s) return true
    const def = mapInfo(world, s.map.id).def
    if (def.kind === 'side') return true
    if (warmedMapId !== s.map.id) {
      const { vw, vh } = kit.size()
      const scr = kit.screen()
      stage.resize(vw, vh, Math.max(2, Math.min(3, scr.scale || 2)))
      const dummyLights: Light[] = []
      terrain.sync(world, s, kit.time(), false, dummyLights, 0, 0, 0, vw, vh, 1, 12)
      warmedMapId = s.map.id
    }
    return true
  }

  function draw(s: GameState, ui: FrameUI, dt: number, k: number): void {
    const info = mapInfo(world, s.map.id)
    const def = info.def
    const kind = def.kind

    // Side-view platforming/boss rooms delegate cleanly to classic 2x side rendering.
    if (kind === 'side') {
      drawClassicDelegated(kit, s, ui, dt)
      return
    }

    const m = s.map
    if (activeMapId !== m.id) {
      resetTrackers(s)
    }

    const { vw, vh } = kit.size()
    const scr = kit.screen()
    const renderScale = Math.max(2, Math.min(3, scr.scale || 2))
    stage.resize(vw, vh, renderScale)

    const par = kit.params('paper')
    const tilt = numParam(par.tilt, 50)
    const fibre = numParam(par.fibre, 0.75)
    const wobble = numParam(par.wobble, 1)
    const shadow = numParam(par.shadow, 0.85)
    const poses = numParam(par.poses, 12)

    const day = kit.day('paper')
    const time = kit.time()
    const reduced = ui.reducedMotion
    const viewTilesW = vw / T
    const viewTilesH = vh / T

    // 1. Frame the south-facing Paper Theatre camera (`turn = 0`) around the zoomed paper focus (falling back to classic focus at k = 0 / attract cam).
    const cf = kit.classicFocus(s, ui)
    const kn = kit.nudge()
    let nudgeX = kn.x
    let nudgeY = kn.y
    if (s.shake > 0 && !reduced) {
      const amp = Math.min(1, s.shake * 4) * (2.5 / T)
      nudgeX += (Math.random() - 0.5) * amp
      nudgeY += (Math.random() - 0.5) * amp
    }
    nudgeVec.x = nudgeX
    nudgeVec.y = nudgeY
    let heroFocus: { x: number; y: number } | undefined
    if (!ui.cam && !ui.attract && s.hero.x > -10) {
      heroFocusBuf.x = s.hero.x
      heroFocusBuf.y = s.hero.y
      heroFocus = heroFocusBuf
    }
    const { focusX, focusZ } = stage.updateCamera(
      cf.x,
      cf.y,
      viewTilesW,
      viewTilesH,
      k,
      nudgeVec,
      kind,
      m.w,
      m.h,
      tilt,
      heroFocus,
    )

    // 2. Sync layered cut-paper terrain, scalloped water, 3D folded buildings & tile cutouts around the resolved camera focus.
    const padTiles = 6
    const qx = Math.floor((focusX - viewTilesW * 0.5 - padTiles) * T)
    const qy = Math.floor((focusZ - viewTilesH * 0.5 - padTiles) * T)
    const qw = Math.ceil((viewTilesW + padTiles * 2) * T)
    const qh = Math.ceil((viewTilesH + padTiles * 2) * T)

    lights.length = 0
    const night = kind === 'overworld' ? nightOf(day) : 0
    terrain.sync(world, s, time, reduced, lights, night, qx, qy, qw, qh, k, poses)

    // 3. Collect all standing entities in 100% authentic 8-bit classic pixel art via `kit.queue(...)`.
    kit.setAim(null)
    kit.setSpan(null)
    kit.setFacing(0)
    kit.setHeroBare(false)

    const allItems = kit.queue(standees.scratchContext, s, ui, qx, qy, qw, qh, lights, standees.flatContext)
    queueEightOverlays(standees.scratchContext, s, def, qx, qy, time, reduced, allItems)

    // In multi-room dungeons, clip standees to the active camera room(s) using a reused buffer.
    let items = allItems
    if (roomed(kind)) {
      filteredItems.length = 0
      const z0 = s.scroll ? s.scroll.from : s.zone
      const z1 = s.scroll ? s.scroll.to : null
      for (let i = 0; i < allItems.length; i++) {
        const it = allItems[i]!
        const iy = it.ay ?? it.y
        if (withinRect(z0, it.x, iy, 1.0) || (z1 && withinRect(z1, it.x, iy, 1.0))) {
          filteredItems.push(it)
        }
      }
      items = filteredItems
    }

    // 4. Update die-cut 8-bit paper-doll standees & 3D confetti bursts.
    standees.sync({
      items,
      emit: kit.emit,
      s,
      ui,
      cx: qx,
      cy: qy,
      k,
      dt,
      time,
      poses,
      wobble,
      getGroundElevation: terrain.getGroundElevation,
      isExtrudedBuildingCell: terrain.isExtrudedBuildingCell,
    })

    emitGameplayConfetti(s, ui)
    confetti.update(ui.paused ? 0 : dt, reduced, terrain.getGroundElevation(s.hero.x, s.hero.y))

    // 5. Update paper-theatre sky/backdrop & stage directional/point lighting.
    const amb = kit.ambient(s, ui, lights)
    sky.update({
      mapKind: kind,
      mapLook: def.look,
      mapCols: m.w,
      mapRows: m.h,
      focusX,
      focusZ,
      dayLook: day,
      time,
      reducedMotion: reduced,
      k,
      poses,
    })
    stage.updateLighting({
      ambientHex: amb,
      dayLook: day,
      mapKind: kind,
      mapLook: def.look,
      lights,
      shadowStrength: shadow,
      focusX,
      focusZ,
      viewTilesW,
      viewTilesH,
      time,
      reducedMotion: reduced,
      poses,
      fibre,
      wobble,
    })

    // 6. Render the 3D WebGL Paper Theatre scene.
    stage.render()

    // 7. Composite 2D projectiles, combat FX, boss/tough-foe bars, and flash/warp fades in exact 3D screen space.
    const place: Place = (x, y, z = 0) => {
      const lift = terrain.getGroundElevation(x, y) + z
      const p = stage.projectToScene(x, y, lift)
      return { x: p.x, y: p.y }
    }
    const dirOf = (vx: number, vy: number): Vec => {
      const p0 = stage.projectToScene(focusX, focusZ, 0.25)
      const p1 = stage.projectToScene(focusX + vx, focusZ + vy, 0.25)
      return { x: p1.x - p0.x, y: p1.y - p0.y }
    }

    const f0 = kit.finish('classic')
    const f1 = kit.finish('paper')
    finishBuf.scanlines = f0.scanlines + (0 - f0.scanlines) * k
    finishBuf.bloom = f0.bloom + (f1.bloom - f0.bloom) * k
    finishBuf.vignette = f0.vignette + (f1.vignette - f0.vignette) * k
    const finish = finishBuf

    let fade = 0
    const outCanvas = stage.composite((ctx) => {
      kit.projectiles(ctx, s, place, dirOf)
      kit.fx(ctx, s, dt, place, ui.paused, 1 - 0.35 * k, {
        art: 0,
        lift: (x, y) => terrain.getGroundElevation(x, y),
      })
      fade = kit.flashFade(ctx, s, ui, dt)
    }, finish.vignette * k)

    // 8. Present composited Paper Theatre canvas with soft projected theatre-light bloom & zero scanlines.
    kit.present(
      fade,
      (bg) => {
        for (let i = 0; i < lights.length; i++) {
          const L = lights[i]!
          if (L.a < 0.35) continue
          const lift = terrain.getGroundElevation(L.x, L.y) + (L.z ?? 0.45)
          const p = stage.projectToScene(L.x, L.y, lift)
          if (!p.visible) continue
          const rad = L.r * T * p.pxScale * 0.72
          if (p.x < -rad || p.y < -rad || p.x > vw + rad || p.y > vh + rad) continue
          bg.globalAlpha = Math.min(1, L.a) * 0.24
          bg.drawImage(kit.glow(L.color), p.x - rad, p.y - rad, rad * 2, rad * 2)
        }
        bg.globalAlpha = 1
      },
      finish,
      outCanvas,
    )

    // 9. Draw HUD, exit prompt labels, dialogs, map & pause menus aligned to 3D `Stands` projections.
    const heroElev = terrain.getGroundElevation(s.hero.x, s.hero.y)
    const heroProj = stage.projectToScene(s.hero.x, s.hero.y, heroElev)
    const stands: Stands = {
      at: (x, y) => {
        const p = stage.projectToScene(x, y, terrain.getGroundElevation(x, y))
        return { x: p.x, y: p.y }
      },
      px: heroProj.pxScale,
    }
    const near = nearExit(s)
    const ref = near ? { x: near.x, y: near.y } : { x: s.hero.x, y: s.hero.y }
    const refProj = stands.at(ref.x, ref.y)
    kit.hudLayer(
      s,
      ui,
      dt,
      Math.round(ref.x * T - refProj.x),
      Math.round(ref.y * T - refProj.y),
      heroProj.y,
      NEON_SKIN,
      undefined,
      stands,
    )
  }

  function dispose(): void {
    standees.dispose()
    terrain.dispose()
    sky.dispose()
    confetti.dispose()
    stage.dispose()
  }

  return {
    turn: 0,
    ready,
    draw,
    dispose,
  }
}

export default createPaperView
