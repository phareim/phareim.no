/**
 * Paper Theatre ("Papirklipp") × Neon-CRT × Analog Cassette 3D View entry point
 * for `ENGINE_LOADERS.paper`.
 *
 * Orchestrates:
 *   - `stage.ts`: WebGL2 3D theatre stage, camera (`turn = 0`), shadow rig, lights, Cassette Side A/B shift & projection
 *   - `sky.ts`: the sky, printed on torn sheets: hills, clouds, sun and moon
 *   - `terrain.ts` + `atlas8bit.ts` + `zones/*`: multi-ply craft-paper ground, scalloped water, 3D folded buildings,
 *     and what each zone puts up
 *   - `standees.ts`: multi-ply die-cut 8-bit paper-doll standees slotted into cardboard foot-tabs + curved CRT screen glass
 *   - `confetti.ts`: paper scraps and lengths of loose cassette tape in the air
 *   - `tether.ts`: what burns between the twins
 *   - `lakeSun.ts`, `fireflies.ts`: the sun lying in Mirror Lake, and the fireflies of the woods
 *   - `hiss.ts`: the Other Side leaking in: burnt edges, torn pages and dropouts
 *
 * Drives the smooth Cassette Side A (`s.view === 'flat'`, Craft Paper) ↔ Side B
 * (`s.view === 'iso'`, Neon-CRT Phosphor) polarity transition and delegates
 * `kind === 'side'` maps cleanly to the Paper × CRT 2D side-stage renderer (`side.ts`).
 */
import type { Enemy, GameState, Rect, TileChar, ViewSide } from '../../types'
import { roomed, TILE } from '../../types'
import { heroZ, mapInfo } from '../../engine/index'
import { nightOf } from '../daylight'
import { nearExit } from '../exits'
import { skinFor } from '../hudPaper'
import { foePic } from '../pics'
import type { Finish, FrameUI, Kit, Place, SceneItem, Stands, Vec, View, ViewFactory } from '../renderer'
import type { Light } from '../tiles'
import { createConfettiSystem, type ConfettiSystem } from './confetti'
import { createFireflies, type Fireflies } from './fireflies'
import { createHiss, type Hiss } from './hiss'
import { drawPaperHook, hookLight } from './hook'
import { createLakeSun, type LakeSun } from './lakeSun'
import { lookOf } from '../looks'
import { PAPER_UNIFORMS } from './paperShader'
import { createPaperSky, type PaperSky } from './sky'
import { createPaperStage, type PaperStage } from './stage'
import { CARD_LEAN, createPaperStandees, type PaperStandees } from './standees'
import { createTether, type Tether } from './tether'
import { createPaperTerrain, type PaperTerrain } from './terrain'
import { sceneryFor, sceneryState } from './zones'
import { createJamHighlight, jamViewTile, type JamHighlight } from './zones/blocks'

/** Pulse the blocked floor tile (`□`/`◇` block or Side-B bridge) when STAND CLEAR refuses a tape flip. */
export function jamTile(tx: number, ty: number): void {
  jamViewTile(tx, ty)
}

const T = TILE

/** Duration (seconds) of the Cassette Side A <-> Side B visual polarity glide & CRT degauss pulse (aligned so wipe ends cleanly with 0 pop). */
const SIDE_FLIP_DURATION = 0.34
const DEGAUSS_DURATION = 0.34

/**
 * Clean 2D side-board delegation (`kind === 'side'`).
 * `side.ts` paints the 2× cut-paper puppet shadow-box & cassette deck chrome; here we only apply a
 * light CRT phosphor finish in `kit.present(...)` so side stages match the 3D Paper × CRT look
 * without double-bordering the HUD or viewport.
 */
function drawSideDelegated(kit: Kit, s: GameState, ui: FrameUI, dt: number): void {
  const g = kit.scene()
  const pic = kit.classic.world(s, ui)
  kit.classic.light(s, ui, pic)
  g.globalCompositeOperation = 'multiply'
  g.drawImage(kit.lightMap().canvas, 0, 0)
  g.globalCompositeOperation = 'source-over'
  kit.classic.glows(g, s, ui, dt, pic)
  kit.classic.rooms(g, s, pic, '#05030c')
  const fade = kit.flashFade(g, s, ui, dt, (x, y, z = 0) => ({ x: x * T - pic.cx, y: (y - z) * T - pic.cy }))
  const fp = kit.finish('paper')
  const sideFinish: Finish = {
    scanlines: ui.reducedMotion ? 0.08 : 0.14,
    bloom: fp.bloom * 0.85,
    vignette: fp.vignette * 0.72,
  }
  kit.present(fade, (bg) => kit.classic.bloom(bg, s, ui, pic), sideFinish)
  const dress = skinFor(s, ui, s.view === 'iso' ? 1 : 0)
  kit.hudLayer(s, ui, dt, pic.cx, pic.cy, s.hero.y * T - pic.cy, dress.skin, dress.from)
}

/** How often in a visit a stage that could not be built is tried again. */
let tries = 3

function classicFallbackView(kit: Kit): View {
  let nextTry = 0
  let wait = 2000
  return {
    turn: 0,
    // (A phone whose GPU process has just died may refuse a context for a moment: when one can be had, the stage is tried again.)
    stale() {
      const now = performance.now()
      if (tries <= 0 || now < nextTry) return false
      nextTry = now + wait
      const gl = document.createElement('canvas').getContext('webgl2')
      // (A device that has none at all is asked ever more seldom.)
      if (!gl) { wait *= 2; return false }
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      tries--
      return true
    },
    draw(s, ui, dt) {
      drawSideDelegated(kit, s, ui, dt)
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
  const tether: Tether = createTether(stage.fxGroup)

  const flies: Fireflies = createFireflies(stage.fxGroup)
  const lakeSun: LakeSun = createLakeSun(stage.terrainGroup)
  const hiss: Hiss = createHiss(stage.fxGroup)
  const jam: JamHighlight = createJamHighlight(stage.fxGroup)

  const lights: Light[] = []
  let warmedMapId = ''
  let activeMapId = ''
  /** The map the last frame here was of. */
  let drawnMapId = ''

  // Cassette Side A (`flat` = Craft Paper) <-> Side B (`iso` = Neon-CRT Phosphor) transition state.
  let lastViewSide: ViewSide | null = null
  let sideMix = 0
  let degaussPulse = 0

  // Lightweight state diff trackers to trigger 3D cut-paper & cassette-tape confetti bursts on gameplay events.
  let prevMapVersion = -1
  let prevFlagsVersion = -1
  let prevTiles: TileChar[] = []
  const enemySnap = new Map<Enemy, { hp: number; dead: boolean }>()
  const seenBlasts = new WeakSet<object>()
  const openedChests = new Set<string>()
  let wasRolling = false
  const filteredItems: SceneItem[] = []
  const nudgeVec = { x: 0, y: 0 }
  const heroFocusBuf = { x: 0, y: 0 }
  const gaze = { x: 0, k: 0, up: 0, upK: 0 }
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
    wasRolling = !!s.hero.roll
    lastViewSide = s.view
    sideMix = s.view === 'iso' ? 1 : 0
    degaussPulse = 0
    confetti.clear()
  }

  function stepCassettePolarity(s: GameState, ui: FrameUI, dt: number): void {
    const reduced = ui.reducedMotion
    const target = s.view === 'iso' ? 1 : 0

    if (lastViewSide === null) {
      lastViewSide = s.view
      sideMix = target
      degaussPulse = 0
      return
    }

    if (s.view !== lastViewSide) {
      lastViewSide = s.view
      if (reduced) {
        sideMix = target
        degaussPulse = 0
      } else {
        degaussPulse = 1
        if (!ui.paused && !ui.attract && s.hero.x > -10) {
          const heroY = terrain.getGroundElevation(s.hero.x, s.hero.y)
          // (In a fight the tape is turned time and again: a few scraps then, and no lengths over what must be seen.)
          const fight = s.map.enemies.some(e => !e.dead && !e.away && Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 9)
          if (fight) confetti.spawn(s.hero.x, s.hero.y, heroY + 0.45, s.view === 'iso' ? '#2ff3ff' : '#ffd23f', 4, 'spark')
          else confetti.spawn(
            s.hero.x,
            s.hero.y,
            heroY + 0.52,
            s.view === 'iso' ? '#2ff3ff' : '#ffd23f',
            8,
            'tape',
          )
        }
      }
    }

    const stepDt = ui.paused ? 0 : dt
    if (reduced) {
      sideMix = target
      degaussPulse = 0
    } else if (stepDt > 0) {
      if (sideMix < target) sideMix = Math.min(target, sideMix + stepDt / SIDE_FLIP_DURATION)
      else if (sideMix > target) sideMix = Math.max(target, sideMix - stepDt / SIDE_FLIP_DURATION)
      if (degaussPulse > 0) degaussPulse = Math.max(0, degaussPulse - stepDt / DEGAUSS_DURATION)
    }
  }

  function emitGameplayConfetti(s: GameState, ui: FrameUI): void {
    if (ui.paused || ui.attract) return
    const m = s.map

    // 1. Enemy hit / kill subtle paper-bit bursts (no tape ribbons in combat)
    for (const e of m.enemies) {
      const prev = enemySnap.get(e)
      if (!prev) {
        enemySnap.set(e, { hp: e.hp, dead: e.dead })
        continue
      }
      if (!prev.dead && e.dead) {
        const ey = terrain.getGroundElevation(e.x, e.y)
        // (Nothing flies off one that falls its own way.)
        if (!foePic(e.kind)?.fall) confetti.spawn(e.x, e.y, ey + 0.55, '#ff2fa0', 11, 'poof')
      } else if (e.hp < prev.hp) {
        const ey = terrain.getGroundElevation(e.x, e.y)
        confetti.spawn(e.x, e.y, ey + 0.5, s.inv.arc ? '#ffd23f' : '#2ff3ff', 7, s.view === 'iso' ? 'crt' : 'hit')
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
          confetti.spawn(col + 0.5, row + 0.5, ey + 0.35, before === '*' ? '#46b595' : '#56c9b8', 7, 'cut')
          bursts++
        } else if (before === 'o' || before === 'r' || before === 'R' || before === '%') {
          confetti.spawn(col + 0.5, row + 0.5, ey + 0.38, before === 'o' ? '#e07a4e' : '#8f86b8', 9, 'shatter')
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

    // 4. Bomb blasts (paper shatter scraps)
    for (const b of m.blasts) {
      if (seenBlasts.has(b)) continue
      seenBlasts.add(b)
      const ey = terrain.getGroundElevation(b.x, b.y)
      confetti.spawn(b.x, b.y, ey + 0.48, '#ff8a3d', 14, 'shatter')
    }

    // 5. Roll dust scraps (bare sword swings keep just the blade & crescent arc; paper bits fly on actual hits/cuts)
    const rolling = !!s.hero.roll
    if (rolling && !wasRolling) {
      const ey = terrain.getGroundElevation(s.hero.x, s.hero.y)
      confetti.spawn(s.hero.x, s.hero.y + 0.25, ey + 0.14, '#fff6e0', 4, 'dust')
    }
    wasRolling = rolling
  }

  function ready(_hurry: boolean, s?: GameState): boolean {
    if (!s) return true
    const def = mapInfo(world, s.map.id).def
    if (def.kind === 'side') return true
    // (A reload inside a map whose walls are in its zone's chunk.)
    if (sceneryState(s.map.id) === 'coming') return false
    if (warmedMapId !== s.map.id || terrain.busy) {
      const { vw, vh } = kit.size()
      const scr = kit.screen()
      stage.resize(vw, vh, Math.max(2, Math.min(3, scr.scale || 2)))
      const dummyLights: Light[] = []
      terrain.unseen = true
      terrain.sync(world, s, kit.time(), false, dummyLights, 0, 0, 0, vw, vh, 1, 12, s.view === 'iso' ? 1 : 0, 0, stage.renderer)
      terrain.unseen = false
      warmedMapId = s.map.id
    }
    return !terrain.busy
  }

  function draw(s: GameState, ui: FrameUI, dt: number, k: number): void {
    const info = mapInfo(world, s.map.id)
    const def = info.def
    const kind = def.kind

    // Side-view platforming/boss rooms delegate cleanly to the 2× hi-res side renderer (`side.ts` + `HIRES_WINDOW_SKIN`).
    if (kind === 'side') {
      kit.classic.side(s, ui, dt)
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

    // 0. Step Cassette Side A (Paper) <-> Side B (Neon-CRT) polarity blend & degauss pulse.
    stepCassettePolarity(s, ui, dt)

    // 1. Frame the south-facing Paper Theatre camera (`turn = 0`) around the zoomed paper focus.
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
    // (Where the look has something large to show, the picture lifts its eyes: `Look.gaze`.)
    const up = viewTilesW > viewTilesH ? lookOf(def.look).gaze?.(s.hero.x, s.hero.y) ?? 0 : 0
    if (!ui.cam && !ui.attract && s.hero.x > -10) {
      heroFocusBuf.x = s.hero.x
      heroFocusBuf.y = s.hero.y - up
      heroFocus = heroFocusBuf
    }
    // Somebody else's moment (`FoePic.holds`): the picture glides over to him, no further than the room goes, and back after.
    const star = s.scroll ? undefined : m.enemies.find(e => !e.dead && e.cell === s.zoneIndex && foePic(e.kind)?.holds?.(e, s))
    const aim = star && foePic(star.kind)!.holds!(star, s)
    const side = Math.min(s.zone.w, viewTilesW) / 2
    // (Who names a place has measured it himself: `gazeAt`.)
    if (star) gaze.x = typeof aim === 'number' ? aim : Math.max(s.zone.x + side, Math.min(s.zone.x + s.zone.w - side, star.x))
    // (While one speaks who is taller than what is seen of him from the door, a wide picture lifts its eyes to him: `FoePic.lift`.)
    const lift = star && s.dialog && viewTilesW > viewTilesH ? foePic(star.kind)!.lift ?? 0 : 0
    if (lift) gaze.up = lift
    gaze.upK = Math.max(0, Math.min(1, gaze.upK + (lift ? dt : -dt) * (reduced ? 9 : 1.8)))
    gaze.k = Math.max(0, Math.min(1, gaze.k + (star ? dt : -dt) * (reduced ? 9 : 1.8)))
    const over = gaze.k * gaze.k * (3 - 2 * gaze.k)
    const { focusX, focusZ } = stage.updateCamera(
      cf.x + (gaze.x - cf.x) * over,
      cf.y - up - gaze.up * gaze.upK * gaze.upK * (3 - 2 * gaze.upK),
      viewTilesW,
      viewTilesH,
      k,
      nudgeVec,
      kind,
      m.w,
      m.h,
      tilt,
      heroFocus,
      lookOf(def.look).stage,
      ui.front,
    )

    // 2. Sync layered cut-paper terrain, scalloped water, 3D folded buildings, view blocks & zone set-pieces.
    const padTiles = 6
    const qx = Math.floor((focusX - viewTilesW * 0.5 - padTiles) * T)
    const qy = Math.floor((focusZ - viewTilesH * 0.5 - padTiles) * T)
    const qw = Math.ceil((viewTilesW + padTiles * 2) * T)
    const qh = Math.ceil((viewTilesH + padTiles * 2) * T)

    PAPER_UNIFORMS.uHero.value.set(heroFocus ? s.hero.x : -99, heroFocus ? s.hero.y + 0.35 : -99)
    lights.length = 0
    const night = kind === 'overworld' ? nightOf(day) : 0
    terrain.sync(world, s, time, reduced, lights, night, qx, qy, qw, qh, k, poses, sideMix, degaussPulse, stage.renderer)

    // 3. Collect all standing entities in 100% authentic 8-bit classic pixel art via `kit.queue(...)`.
    kit.setAim(null)
    kit.setSpan(null)
    kit.setFacing(0)
    kit.setHeroBare(false)
    kit.setTetherBare(true)

    const allItems = kit.queue(standees.scratchContext, s, ui, qx, qy, qw, qh, lights, null)

    hookLight(s, lights)
    tether.sync(s, time, reduced, lights, terrain.getGroundElevation)
    const glow = heroFocus && lookOf(def.look).hero
    if (glow) lights.push({ x: s.hero.x, y: s.hero.y + 0.5, z: 0.5, r: glow.r, color: glow.color, a: glow.a })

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

    // 4. Update multi-ply die-cut 8-bit paper standees, foot-tabs, CRT screens & 3D confetti/tape bursts.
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
      sideMix,
      degaussPulse,
      getGroundElevation: terrain.getGroundElevation,
      isExtrudedBuildingCell: terrain.isExtrudedBuildingCell,
      eye: stage.camera.position,
    })

    emitGameplayConfetti(s, ui)
    confetti.update(ui.paused ? 0 : dt, reduced, terrain.getGroundElevation(s.hero.x, s.hero.y), s.hero.x, s.hero.y + 0.375)
    jam.update(terrain.getGroundElevation, reduced)

    lakeSun.update(s, day, time, reduced, poses, sideMix, k)
    flies.update({ s, look: ui.attract || kind !== 'overworld' ? undefined : def.look, day, time, reduced, poses, sideMix, focusX, focusZ, camera: stage.camera, ground: terrain.getGroundElevation })

    // (Before the picture is taken: where the static leaks in, the ground's own shader is told.)
    const midScale = stage.projectToScene(focusX, focusZ, 0.45).pxScale
    const { rw, rh, mult } = stage.size
    hiss.update({
      world,
      s,
      x: heroFocus ? s.hero.x : focusX,
      y: heroFocus ? s.hero.y : focusZ,
      midX: focusX,
      midY: focusZ,
      wide: rw / (midScale * mult * T),
      deep: rh / (midScale * mult * T) / 0.7,
      rw,
      rh,
      px: midScale * mult,
      hud: kit.hudCorners(),
      screenW: scr.W,
      hero: !!heroFocus,
      side: sideMix,
      dt: ui.paused ? 0 : dt,
      reduced,
      at: (x, y, z) => {
        const p = stage.projectToScene(x, y, z)
        p.x *= mult
        p.y *= mult
        return p
      },
    })

    // 5. Update paper-theatre sky/backdrop & stage directional/point lighting with Cassette Side A/B polarity.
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
      sideMix,
      sideBMix: sideMix,
      words: ui.front?.k ?? 0,
      showReels: !s.flags.boss && !s.flags['pw.done'],
    })
    // Separate hero stamp (immediate shadow refresh) from frustum-culled NPC/foe stamp (throttled ≤15 Hz while hero stands)
    // so off-screen patrols (e.g. Whisper Woods) never trigger shadow depth passes.
    const heroStamp = (Math.round(s.hero.x * 16) * 73856093) ^ (Math.round(s.hero.y * 16) * 19349663) ^ (Math.round(heroZ(s.hero) * 16) * 83492791) ^ s.map.version
    const shadowHalf = Math.max(9.5, Math.min(19, Math.max(viewTilesW, viewTilesH) * 0.65))
    const inDungeon = kind === 'dungeon'
    let actorStamp = 0x811c9dc5
    for (let i = 0; i < s.map.enemies.length; i++) {
      const e = s.map.enemies[i]!
      if (e.dead || e.away) continue
      if (inDungeon && e.cell !== s.zoneIndex) continue
      if (Math.abs(e.x - focusX) > shadowHalf || Math.abs(e.y - focusZ) > shadowHalf) continue
      actorStamp = Math.imul(actorStamp ^ (Math.round(e.x * 16) + (Math.round(e.y * 16) << 12)), 0x01000193)
    }
    for (let i = 0; i < s.map.npcs.length; i++) {
      const n = s.map.npcs[i]!
      if (Math.abs(n.x - focusX) > shadowHalf || Math.abs(n.y - focusZ) > shadowHalf) continue
      actorStamp = Math.imul(actorStamp ^ (Math.round(n.x * 16) + (Math.round(n.y * 16) << 12)), 0x01000193)
    }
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
      viewSide: s.view,
      sideMix,
      degaussPulse,
      dt: ui.paused ? 0 : dt,
      heroStamp,
      actorStamp,
    })

    // 6. Render the 3D WebGL Paper Theatre scene.
    stage.render()
    drawnMapId = m.id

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

    const f1 = kit.finish('paper')
    const crtBloom = f1.bloom + 0.08 + 0.2 * sideMix + (reduced ? 0 : 0.22 * degaussPulse)
    const crtVig = f1.vignette + 0.08 * sideMix
    // Paper Theatre owns vignette, CRT edge glow & scanlines inside `stage.composite()` using cached 256² textures;
    // zeroing `scanlines` and `vignette` here prevents a redundant 2nd full-screen pass & device-res Retina vignette canvas in `present()`.
    finishBuf.scanlines = 0
    finishBuf.bloom = crtBloom
    finishBuf.vignette = 0
    const finish = finishBuf

    let fade = 0
    const outCanvas = stage.composite((ctx) => {
      drawPaperHook(ctx, s, stage.projectToScene, terrain.getGroundElevation)
      kit.projectiles(ctx, s, place, dirOf)
      kit.fx(ctx, s, dt, place, ui.paused, 1 - 0.35 * k, {
        lift: (x, y) => terrain.getGroundElevation(x, y),
      })
      fade = kit.flashFade(ctx, s, ui, dt, place)
    }, crtVig * k)

    // 8. Present composited Paper Theatre canvas with baseline neon glow on Side A & electric CRT bloom lift on Side B.
    // (A light just before the camera's own plane is drawn without end, and one of them can whiten the whole picture:
    // what is seen at twice the size of the middle of the picture fades, and is gone at three times.)
    const bloomLift = 0.28 + 0.14 * sideMix + (reduced ? 0 : 0.14 * degaussPulse)
    kit.present(
      fade,
      (bg) => {
        for (let i = 0; i < lights.length; i++) {
          const L = lights[i]!
          if (L.a < 0.35) continue
          const lift = terrain.getGroundElevation(L.x, L.y) + (L.z ?? 0.45)
          const p = stage.projectToScene(L.x, L.y, lift)
          const close = 3 - p.pxScale / midScale
          if (!p.visible || !(close > 0)) continue
          const rad = L.r * T * p.pxScale * 0.72
          if (p.x < -rad || p.y < -rad || p.x > vw + rad || p.y > vh + rad) continue
          bg.globalAlpha = Math.min(1, L.a) * Math.min(1, close) * bloomLift
          bg.drawImage(kit.glow(L.color), p.x - rad, p.y - rad, rad * 2, rad * 2)
        }
        bg.globalAlpha = 1
      },
      finish,
      outCanvas,
    )

    ui.onPlace?.((x, y, up) => {
      const p = stage.projectToScene(x, y, up)
      return { x: (scr.ox + p.x * scr.scale) / scr.dpr, y: (scr.oy + p.y * scr.scale) / scr.dpr }
    })
    // (The front page is a page: nothing of the game's is written over it, but its menu if that is open.)
    if (ui.front && !ui.paused && !s.dialog) return

    // 9. Draw HUD, exit prompt labels, dialogs, map & pause menus aligned to 3D `Stands` projections.
    const heroElev = terrain.getGroundElevation(s.hero.x, s.hero.y)
    const heroProj = stage.projectToScene(s.hero.x, s.hero.y, heroElev)
    const stands: Stands = {
      at: (x, y) => {
        const p = stage.projectToScene(x, y, terrain.getGroundElevation(x, y))
        return { x: p.x, y: p.y }
      },
      px: heroProj.pxScale,
      // (Up a card as it stands: on its tile's near edge, leaning back, with two px of pale edge round it.)
      top: (x, y, h) => {
        const up = (h + 2) / T
        return stage.projectToScene(x, y + 0.5 - up * Math.sin(CARD_LEAN), terrain.getGroundElevation(x, y) + up * Math.cos(CARD_LEAN)).y
      },
    }
    const near = nearExit(s)
    const ref = near ? { x: near.x, y: near.y } : { x: s.hero.x, y: s.hero.y }
    const refProj = stands.at(ref.x, ref.y)
    const dress = skinFor(s, ui, sideMix)
    kit.hudLayer(
      s,
      ui,
      dt,
      Math.round(ref.x * T - refProj.x),
      Math.round(ref.y * T - refProj.y),
      heroProj.y,
      dress.skin,
      dress.from,
      stands,
    )
  }

  function dispose(): void {
    standees.dispose()
    terrain.dispose()
    sky.dispose()
    confetti.dispose()
    tether.dispose()
    flies.dispose()
    lakeSun.dispose()
    hiss.dispose()
    jam.dispose()
    stage.dispose()
  }

  return {
    turn: 0,
    ready,
    draw,
    scenery: sceneryFor,
    // (Drawn once at least: a map's first frame is its longest, and the light waits for that one too.)
    built: s => mapInfo(world, s.map.id).def.kind === 'side' || (drawnMapId === s.map.id && !terrain.busy),
    stale: () => stage.stale(),
    dispose,
  }
}

export default createPaperView
