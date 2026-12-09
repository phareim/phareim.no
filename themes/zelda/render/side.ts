/**
 * The side view's painter (`MapDef.kind` 'side'), rendering at 2× hi-res 16-bit density (`32 px/tile`) onto the
 * renderer's 2× side buffer (logical coordinate space scaled ×2 so legacy overlays align to the pixel while tiles,
 * backdrops, 16-bit hero, 16-bit foes, chests, springs, torches and lighting all paint at true 2× resolution).
 * Read-only on the game state.
 */
import type { Enemy, GameState, MapDef, MapState, Rect, TileChar, World } from '../types'
import { HERO_R, KNOCK_TIME, ROLL_TIME, SPIN_TIME, TILE, WINDUP } from '../types'
import { has, mapInfo } from '../engine/map'
import { swingDur } from '../engine/hero'
import { PLATFORM, TILE_INFO } from '../world/tiles'
import { chestStar, hash2, type Light } from './tiles'
import { CLASSIC, realmLook } from './looks'
import { itemSpriteName } from './itemIcon'
import { eraBackdrop, eraFilm, eraInk } from './eras'
import { diveStreak, lateshowOver, lateshowUnder } from './lateshowPaint'
import { actBackdrop, actInk, actStage, glassHides, glassRing, glassThingsPaint, veiledTiles } from './actthreePaint'
import { CHASE } from '../engine/chase'
import { frameCount, hasSprite, makeCanvas, paintRows } from './sheet'
import { arrow as edgeArrow } from './balance'
import { chestPic2x, paintContactShadow2x, paintSpring2x, paintTile2x, paintTorchFlame2x, sideStyleOf, T2 } from './sideArt'

type G = CanvasRenderingContext2D
const T = TILE

/**
 * The whole-number scale for a side map on a screen of W × H device px.
 *
 * Landscape: fills the screen width cleanly (up to the full room or chase width) while keeping ~10 rows in view for
 * platforming rooms and 12 rows for tall boss arenas (`weaver`, `actgondola`) — dramatically zoomed in compared to
 * cramming all 24 rows onto a wide monitor.
 * Portrait: shows 12 tiles across (full chase width on autoscroll) so the hero stays large and crisp on a phone,
 * scrolling smoothly horizontally inside the 16-tile room.
 * Prefers even scales >= 4 so our 2× hi-res pixel art maps to exact integer device pixels when it keeps >= 82% fill.
 */
export function sideScale(W: number, H: number, def: Pick<MapDef, 'id' | 'cell' | 'rows' | 'autoscroll'>): number {
  const roomW = def.autoscroll ? CHASE.screen : def.cell?.w ?? def.rows[0]!.length
  const roomH = def.cell?.h ?? def.rows.length
  const portrait = H > W
  const across = (portrait && !def.autoscroll ? Math.min(roomW, 12) : roomW) * T
  const needH = def.id === 'weaver' || def.id === 'actgondola' ? 12 : Math.min(roomH, 10)
  const up = (portrait ? Math.min(roomH, 16) : needH) * T
  const raw = Math.max(1, Math.min(Math.floor(W / across), Math.floor(H / up)))
  if (raw >= 4 && raw % 2 === 1 && (raw - 1) * Math.max(across / W, up / H) >= 0.82) return raw - 1
  return raw
}

/** What the painter takes from the renderer. */
export interface SideKit {
  g: G
  world: World
  /** The camera and the scene's size, logical px (canvas backing store is 2× this size). */
  cx: number
  cy: number
  vw: number
  vh: number
  time: number
  reduced: boolean
  lights: Light[]
  put(name: string, x: number, y: number, flip?: boolean, flash?: boolean, sx?: number, sy?: number): void
  /** The 2× 16-bit hero sprite (with 3/4 face left/right and back view on ladders). */
  heroPut(name: string, x: number, y: number, flip: boolean, ladder: boolean, flash?: boolean, sx?: number, sy?: number): void
  /** The blade in the hand at (x, y): by the swing or the charge. */
  blade(x: number, y: number): void
  spin(x: number, y: number): void
  /** A foe standing or flying, or the pop of one just fallen. */
  foe(e: Enemy): void
}

/** A look's colours from the side: the sky behind, the near silhouettes, a block's face, shade, top and lit edge. */
export interface Ink { sky: string; sky2: string; far: string; face: string; shade: string; mortar: string; top: string; lip: string; wood: string; woodL: string; coil?: string }
const SHRINE: Ink = { sky: '#0d0920', sky2: '#150f30', far: '#1f1746', face: '#3a2f70', shade: '#271f50', mortar: '#2f2660', top: '#6a58b4', lip: '#3ff0ff', wood: '#8a4a8e', woodL: '#ff8ae0' }
const LAB: Ink = { ...SHRINE, sky: '#071018', sky2: '#0c1a26', far: '#132a38', face: '#33465e', shade: '#212e42', mortar: '#2a3a50', top: '#6c8aa6', lip: '#b6ff4a', wood: '#4a6a7a', woodL: '#9fd8e8' }
/** The colours a side map wears: Act Three's stage, a film's year, else its look's. */
const inkOf = (def: MapDef): Ink => actInk(def) ?? eraInk(def) ?? inks(def.look)
function inks(look: string | undefined): Ink {
  const realm = realmLook(look)
  if (!realm) return look === 'lab' ? LAB : SHRINE
  const c = CLASSIC[realm]
  return { sky: c.rockDD!, sky2: c.rockD!, far: c.canopyD!, face: c.rock!, shade: c.rockD!, mortar: c.rockD!, top: c.rockL!, lip: c.foam!, wood: c.path!, woodL: c.pebble! }
}

const r = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

/** A 2× 16-bit chest standing on its tile's floor, with ground shadow, glint and warm light. */
export function chest(k: SideKit, px: number, py: number, tx: number, ty: number, big: boolean, open: boolean, a = 1) {
  const c = chestPic2x(big, open)
  const cw = c.width / 2
  const ch = c.height / 2
  // Subtle contact shadow under chest base.
  k.g.save()
  k.g.scale(0.5, 0.5)
  paintContactShadow2x(k.g, (px + 8) * 2, (py + T) * 2, big ? 17 : 13, 3, 0.36 * a)
  k.g.restore()
  k.g.drawImage(c, px + 8 - cw / 2, py + T - ch, cw, ch)
  if (open) return
  k.lights.push({ x: tx + 0.5, y: ty + 0.5, r: 1.9, color: '#ffd23f', a: 0.52 * a })
  if (!k.reduced) chestStar(k.g, px + 8, py + T - ch + 2, k.time, tx * 31 + ty)
}
chest.picture = (big: boolean, open: boolean) => chestPic2x(big, open)

// ---------------------------------------------------------------------------
// The 2× still tile layer (32×32 px per tile, cached per map version)
// ---------------------------------------------------------------------------

const layers = new WeakMap<MapState, { version: number; canvas: HTMLCanvasElement }>()
function layerOf(world: World, m: MapState): HTMLCanvasElement {
  let l = layers.get(m)
  if (l && l.version === m.version) return l.canvas
  const canvas = l?.canvas ?? makeCanvas(m.w * T2, m.h * T2)
  const g = canvas.getContext('2d')!
  g.clearRect(0, 0, canvas.width, canvas.height)
  const info = mapInfo(world, m.id)
  const ink = inkOf(info.def)
  const style = sideStyleOf(info.def)
  const veiled = veiledTiles(info)
  // Bottom rows first, so a ladder's top grab-rails and doorway headers overlay tiles above.
  for (let ty = m.h - 1; ty >= 0; ty--) for (let tx = 0; tx < m.w; tx++) paintTile2x(g, ink, style, m, tx, ty, veiled)
  layers.set(m, { version: m.version, canvas })
  return canvas
}

// ---------------------------------------------------------------------------
// Generic fallback backdrop (maps without an era or Act Three scene)
// ---------------------------------------------------------------------------

function backdrop(k: SideKit, ink: Ink, z: Rect) {
  const { g, cx, cy, vw, vh } = k
  const x = z.x * T - cx
  const y = z.y * T - cy
  const w = z.w * T
  const h = z.h * T
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  const grad = g.createLinearGradient(0, Math.max(y, 0), 0, y + h)
  grad.addColorStop(0, ink.sky)
  grad.addColorStop(1, ink.sky2)
  g.fillStyle = grad
  g.fillRect(x, y, w, h)
  for (let i = 0; i < (w * h) / 1400; i++) r(g, i % 3 ? ink.mortar : ink.top, x + hash2(i, z.y, 51) * w, y + hash2(i, z.y, 52) * h, 0.5, 0.5)
  const dx = Math.round((cx - (z.x * T + (w - vw) / 2)) / 2)
  const dy = Math.round((cy - (z.y * T + (h - vh) / 2)) / 2)
  for (let floor = h + 40; floor > -80; floor -= 150) {
    for (let i = -2; i < w / 36 + 2; i++) {
      const wide = 18 + Math.floor(hash2(i, floor, 53) * 16)
      const tall = 28 + Math.floor(hash2(i, floor, 54) * 76)
      const bx = x + dx + i * 36
      const by = y + dy + floor - tall
      r(g, ink.far, bx, by, wide, tall)
      r(g, ink.mortar, bx, by, wide, 1)
      for (let wy = by + 5; wy < by + tall - 4; wy += 9) if (hash2(i, wy - by, 55) > 0.62) r(g, ink.top, bx + 4 + Math.floor(hash2(i, wy - by, 56) * (wide - 9)), wy, 2, 3)
    }
  }
  g.restore()
}

/** Finds how many tiles below `(x, feetY)` the nearest solid floor or platform lies (up to `maxDist`, else null). */
function groundBelow(m: MapState, x: number, feetY: number, maxDist = 2.8): number | null {
  const tx = Math.floor(x)
  if (tx < 0 || tx >= m.w) return null
  const startTy = Math.max(0, Math.floor(feetY - 0.05))
  const endTy = Math.min(m.h - 1, Math.ceil(feetY + maxDist))
  for (let ty = startTy; ty <= endTy; ty++) {
    const t = m.tiles[ty * m.w + tx]!
    if (TILE_INFO[t].solid || t === PLATFORM) {
      const dist = ty - feetY
      if (dist >= -0.2 && dist <= maxDist) return Math.max(0, dist)
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// The picture
// ---------------------------------------------------------------------------

export function paintSide(k: SideKit, s: GameState) {
  const { g, world, cx, cy, vw, vh, time, reduced, lights } = k
  const m = s.map
  const info = mapInfo(world, m.id)
  const ink = inkOf(info.def)
  const sky = actBackdrop(info.def) ?? eraBackdrop(info.def)
  r(g, '#05030c', 0, 0, vw, vh)
  // A screen that scrolls by itself shows its own width and nothing past it, however wide the window.
  if (m.chase) {
    g.save()
    g.beginPath()
    g.rect(Math.round(m.chase.left * T) - cx, -cy, CHASE.screen * T, m.h * T)
    g.clip()
  }
  const zones = s.scroll ? [s.scroll.from, s.scroll.to] : [s.zone]
  for (const z of zones) { if (sky) sky(k, z, m.id); else backdrop(k, ink, z) }
  // Static 2× tile layer drawn at exact logical map dimensions -> 1:1 hi-res pixels on our 2× buffer!
  g.drawImage(layerOf(world, m), -cx, -cy, m.w * T, m.h * T)
  // The film's own grain or subtle VHS patina: over the set, under everything else (`eras.ts`).
  for (const z of zones) eraFilm(k, info.def, z)
  // What lies on the stage and under everything that moves (`lateshowPaint.ts`).
  lateshowUnder(k, s)
  // A pad just struck, pressed flat for a moment (the still layer has it at rest).
  const flat = s.hero.side?.squash
  if (flat) {
    g.save()
    g.scale(0.5, 0.5)
    paintSpring2x(g, ink, ((flat.i % m.w) * T - cx) * 2, (Math.floor(flat.i / m.w) * T - cy) * 2, 5)
    g.restore()
  }
  // THE LENS: what is painted and what is hidden (`actthreePaint.ts`).
  glassThingsPaint(k, s, ink)

  // Clamp live tile scanning strictly to the active room(s) so adjacent rooms never emit lights into the frame!
  const minX = Math.min(...zones.map(z => z.x))
  const maxX = Math.max(...zones.map(z => z.x + z.w)) - 1
  const minY = Math.min(...zones.map(z => z.y))
  const maxY = Math.max(...zones.map(z => z.y + z.h)) - 1
  const x0 = Math.max(0, minX, Math.floor(cx / T))
  const x1 = Math.min(m.w - 1, maxX, Math.floor((cx + vw) / T))
  const y0 = Math.max(0, minY, Math.floor(cy / T))
  const y1 = Math.min(m.h - 1, maxY, Math.floor((cy + vh) / T))
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = m.tiles[ty * m.w + tx]!
      const px = tx * T - cx
      const py = ty * T - cy
      if (t === 't') {
        const flick = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 9 + tx * 3.1 + ty)
        g.save()
        g.scale(0.5, 0.5)
        paintTorchFlame2x(g, Math.round(px * 2), Math.round(py * 2), tx, ty, time, reduced)
        g.restore()
        lights.push({ x: tx + 0.5, y: ty + 0.4, r: 4.2, color: '#ff8a3d', a: 0.88 * flick, fire: true })
      } else if (t === '$') {
        if (glassHides(s, info, ty * m.w + tx)) continue
        const ch = info.chests.get(ty * m.w + tx)
        chest(k, px, py, tx, ty, !!ch?.big, ch ? has(s, `chest:${ch.id}`) : true)
      } else if ((t === 'L' || t === 'K') && m.tiles[(ty + 1) * m.w + tx] !== t) {
        lights.push({ x: tx + 0.5, y: ty + 0.5, r: 1.5, color: '#ffd23f', a: 0.55 })
      } else if (t === 'D' || t === '>') {
        // Subtle threshold spill light so exits read clearly in side view.
        lights.push({ x: tx + 0.5, y: ty + 0.65, r: 1.5, color: ink.lip, a: 0.24 })
      }
    }
  }

  // Act Three's set, bags and stencils: over the tiles, under everything that moves.
  actStage(k, s)

  for (const d of m.drops) {
    if (d.life - d.t < 2 && Math.floor(time * 12) % 2 === 0) continue
    const name = d.kind === 'heart' ? 'drop_heart' : d.kind === 'bit' ? 'bit_1' : d.kind === 'bit5' ? 'bit_5' : d.kind === 'bomb' ? 'drop_bomb' : 'drop_key'
    k.put(name, d.x * T - cx, Math.round((d.y + 0.25) * T) - cy - Math.round(d.z * T))
    if (d.kind === 'key') lights.push({ x: d.x, y: d.y, r: 1.0, color: '#ffd23f', a: 0.55 })
  }
  for (const p of m.pickups) {
    if (p.hidden) continue
    const bob = reduced ? 0 : Math.sin(time * 3 + p.x) * 1.5
    k.put(itemSpriteName(p.item), p.x * T - cx, p.y * T - cy + 6 + bob)
    lights.push({ x: p.x, y: p.y, r: 2.0, color: '#ffd23f', a: 0.85 })
  }
  for (const n of m.npcs) {
    const nx = n.x * T - cx
    const ny = (Math.floor(n.y) + 1) * T - cy
    g.save(); g.scale(0.5, 0.5); paintContactShadow2x(g, nx * 2, ny * 2, 10, 3, 0.4); g.restore()
    const name = hasSprite(`${n.look}_side_0`) ? `${n.look}_side_0` : `${n.look}_${Math.floor(time * 2 + n.home.x) % frameCount(n.look, 2)}`
    k.put(name, nx, ny, n.dir === 'left')
  }
  for (const e of m.enemies) {
    if (e.cell !== s.zoneIndex && !(s.scroll && e.cell === s.scroll.index)) continue
    k.foe(e)
  }
  if (s.hero.x > -10) { glassRing(k, s); hero(k, s) }
  lateshowOver(k, s)
  if (m.chase) {
    g.restore()
    for (let i = lights.length - 1; i >= 0; i--) if (lights[i]!.x < m.chase.left - 0.5 || lights[i]!.x > m.chase.left + CHASE.screen + 0.5) lights.splice(i, 1)
  }
}

function hero(k: SideKit, s: GameState) {
  const { g, cx, cy, time, reduced, lights } = k
  const h = s.hero
  const sd = h.side
  const x = h.x * T - cx
  const feet = (h.y + HERO_R) * T - cy
  const face = sd?.face ?? (h.dir === 'left' ? 'left' : 'right')
  let flip = h.dir === 'left' || (h.dir !== 'right' && face === 'left')

  // Soft ground contact shadow directly under feet (shrinks gracefully while airborne for crisp jump readability!).
  if (h.act !== 'fall' && h.act !== 'dead' && !sd?.ladder) {
    const dist = sd?.ground ? 0 : groundBelow(s.map, h.x, h.y + HERO_R)
    if (dist !== null) {
      const f = Math.max(0.25, 1 - dist / 3)
      g.save()
      g.scale(0.5, 0.5)
      paintContactShadow2x(g, x * 2, (feet + dist * T) * 2, Math.round(11 * f), Math.max(2, Math.round(3 * f)), 0.45 * f)
      g.restore()
    }
  }

  if (h.act === 'dead') {
    const d = s.dying?.t ?? 0
    k.heroPut(d < 0.8 ? 'hero_side_stagger' : 'hero_dead', x, feet, flip, false)
    return
  }
  if (h.act === 'fall') {
    const q = Math.min(1, h.actT / 0.55)
    k.heroPut('hero_side_hurt', x, feet + q * 8, flip, false, false, 1 - 0.6 * q, 1 - 0.6 * q)
    return
  }
  // (The stomp's moment of mercy is no hurt: the hero does not blink for it.)
  if (h.invuln > (sd?.mercy ?? 0) && h.act !== 'get' && Math.floor(time * 20) % 2 === 0) return
  const sw = h.swing
  const charging = h.charge > 0.12 && s.inv.sword && !h.carry
  const onLadder = !!sd?.ladder
  let name = 'hero_side_0'
  if (h.spin) {
    const dur = h.spin.super ? SPIN_TIME * 1.45 : SPIN_TIME
    const turns = h.spin.super ? 2 : 1
    flip = Math.floor((h.spin.t / dur) * 4 * turns) % 2 === (face === 'left' ? 0 : 1)
    k.heroPut('hero_side_atk', x, feet, flip, false)
    k.spin(x, feet - 7)
    return
  }
  let sx = 1
  let sy = 1
  if (h.act === 'roll' && h.roll) {
    name = `hero_side_roll_${Math.floor(Math.min(0.999, h.roll.t / ROLL_TIME) * 4)}`
    if (h.roll.t < 0.06) { sx = 1.1; sy = 0.88 }
  } else if (h.act === 'get') name = 'hero_get'
  else if (h.act === 'hurt') {
    name = h.actT >= KNOCK_TIME * 0.5 ? 'hero_side_stagger' : 'hero_side_hurt'
    if (h.actT < 0.08) { sx = 1.12; sy = 0.88 }
  } else if (sw) {
    const p = sw.t / swingDur(sw)
    if (sw.dir === 'up') name = p < WINDUP ? 'hero_side_atk_wind' : 'hero_side_atk_up'
    else if (sw.cleave) name = p < WINDUP ? 'hero_side_atk_up' : p < 0.65 ? 'hero_side_dive' : 'hero_side_atk_land'
    else if (sw.riposte) name = p < WINDUP ? 'hero_side_atk_wind' : 'hero_side_atk_lunge'
    else name = p < WINDUP ? 'hero_side_atk_wind' : sw.n === 1 ? 'hero_side_atk_back' : sw.n === 2 ? (p < 0.7 ? 'hero_side_atk_lunge' : 'hero_side_atk_land') : 'hero_side_atk'
    if (p < WINDUP) { sx = 1.06; sy = 0.94 }
    else if (p < WINDUP + 0.28) { sx = 0.94; sy = 1.08 }
  } else if (sd?.dive) {
    name = 'hero_side_dive'
    sx = 0.92; sy = 1.1
  } else if (onLadder) name = Math.floor(h.walkT * 6) % 2 ? 'hero_side_carry_0' : 'hero_side_push'
  else if (sd && !sd.ground) {
    name = sd.vy < -1.5 ? 'hero_side_hop' : sd.vy > 3.5 ? 'hero_side_dive' : 'hero_side_hop'
    if (sd.vy < -5) { sx = 0.92; sy = 1.1 }
  } else if (charging) name = 'hero_side_charge'
  else if (Math.abs(h.vx) > 0.5) name = Math.abs(h.vx) >= 4.5 ? `hero_side_run_${Math.floor(h.walkT * 12) % 6}` : `hero_side_${[1, 0, 2, 0][Math.floor(h.walkT * 8.5) % 4]}`
  else if (!reduced) {
    const nearFoe = s.inv.sword && s.map.enemies.some(e => !e.dead && !e.away && !e.calm && e.cell === s.zoneIndex && Math.hypot(e.x - h.x, e.y - h.y) < 5.5)
    const c = time % 7.4
    const blink = (c >= 1.8 && c < 1.94) || (c >= 4.9 && c < 5.04) || (c >= 5.18 && c < 5.30)
    if (blink) name = 'hero_side_idle_blink'
    else if (nearFoe || s.lens?.up) name = 'hero_side_idle_ready'
    else if (c >= 3.2 && c < 4.0) name = 'hero_side_idle_look'
    else if (Math.floor(time / 0.7) % 2 === 1) name = 'hero_side_idle_1'
  }
  const armed = !!sw || charging
  if (armed && !sw) k.blade(x, feet - 7)
  k.heroPut(name, x, feet, flip, onLadder, false, sx, sy)
  if (sd?.dive) {
    diveStreak(k.g, x, feet, time, reduced)
    lights.push({ x: h.x, y: h.y + 0.5, r: 2.3, color: '#2ff3ff', a: 0.85 })
  }
  if (sw) k.blade(x, feet - 7)
  if (h.act === 'get' && s.get) {
    k.put(itemSpriteName(s.get.item), x, feet - 18)
    lights.push({ x: h.x, y: h.y - 1.4, r: 3.5, color: '#ffd23f', a: 0.9 })
  }
}

// ---------------------------------------------------------------------------
// The jump's picture (the B box, and the touch deck's B pad on a side map)
// ---------------------------------------------------------------------------

const ARROW = [
  '................',
  '.......kk.......',
  '......kCCk......',
  '.....kCCCCk.....',
  '....kCCCCCCk....',
  '...kCCCCCCCCk...',
  '..kCCCCCCCCCCk..',
  '.kCCCCCCCCCCCCk.',
  '.kkkkkCCCCkkkkk.',
  '.....kCCCCk.....',
  '.....kCCCCk.....',
  '.....kCCCCk.....',
  '.....kcccck.....',
  '.....kcccck.....',
  '.....kkkkkk.....',
  '................',
]

let arrow: HTMLCanvasElement | null = null
export function jumpIcon(): HTMLCanvasElement {
  return arrow ??= paintRows(ARROW, { k: '#0b0616', C: '#2ff3ff', c: '#1a9fc4' })
}

/**
 * A hero a blow has thrown onto a stair or door (`MapState.shoved`, which no stair takes until he steps off and on
 * again, or lets go and pushes): a small cyan arrow blinks over his head, pointing into the stair, until it takes him
 * or he steps off.
 */
export function drawStairPush(g: CanvasRenderingContext2D, s: GameState, world: World, place: (x: number, y: number) => { x: number; y: number }, time: number, reduced: boolean) {
  const h = s.hero
  if (!s.map.shoved || !s.map.side || h.knock || h.act === 'hurt') return
  const info = mapInfo(world, s.map.id)
  const w = info.warps.find(k => h.x >= k.x && h.x < k.x + k.w && h.y >= k.y && h.y < k.y + k.h)
  if (!w) return
  if (!reduced && Math.floor(time * 3) % 2) return
  const way = w.y + w.h <= 4 ? 'up' : w.x + w.w / 2 < info.w / 2 ? 'left' : 'right'
  const at = place(h.x, h.y)
  const x = Math.round(at.x) + (way === 'left' ? -12 : way === 'right' ? 12 : 0)
  const y = Math.round(at.y) - (way === 'up' ? 22 : 10)
  edgeArrow(g, x, y, way, 6)
}
