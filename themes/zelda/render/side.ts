/**
 * The side view's painter (`MapDef.kind` 'side'), rendering at 2× hi-res 16-bit density (`32 px/tile`) onto the
 * renderer's 2× side buffer (logical coordinate space scaled ×2 so legacy overlays align to the pixel while tiles,
 * backdrops, 16-bit hero, 16-bit foes, chests, springs, torches and lighting all paint at true 2× resolution).
 * Read-only on the game state.
 */
import type { Enemy, GameState, MapDef, MapState, Rect, World } from '../types'
import { HERO_R, KNOCK_TIME, ROLL_TIME, SPIN_TIME, TILE, WINDUP } from '../types'
import { cellDef, has, mapInfo } from '../engine/map'
import { SIDE_PAD } from '../engine/game'
import { swingDur } from '../engine/hero'
import { PLATFORM, TILE_INFO } from '../world/tiles'
import { chestStar, hash2, type Light } from './tiles'
import { itemSpriteName } from './itemIcon'
import { sideScene } from './pics'
import { frameCount, hasSprite, makeCanvas, paintRows } from './sheet'
import { chestPic2x, paintContactShadow2x, paintSpring2x, paintTile2x, paintTorchFlame2x, T2 } from './sideArt'
import { keptMap, onForget, watchInk } from '../../base/pixel/kept'
import { glides } from '../pace'

type G = CanvasRenderingContext2D
const T = TILE
const INK = '#0b0616'
const CYAN = '#2ff3ff'

/**
 * The whole-number scale for a side map on a screen of W × H device px.
 *
 * Landscape: fills the screen width cleanly (up to the full room's) while keeping ~10 rows in view — dramatically
 * zoomed in compared to cramming all 24 rows onto a wide monitor.
 * Portrait: shows 12 tiles across so the hero stays large and crisp on a phone,
 * scrolling smoothly horizontally inside the 16-tile room.
 * Prefers even scales >= 4 so our 2× hi-res pixel art maps to exact integer device pixels when it keeps >= 82% fill.
 */
export function sideScale(W: number, H: number, def: Pick<MapDef, 'cell' | 'rows'>): number {
  const roomW = def.cell?.w ?? def.rows[0]!.length
  const roomH = def.cell?.h ?? def.rows.length
  const portrait = H > W
  const across = (portrait ? Math.min(roomW, 12) : roomW) * T
  const up = (portrait ? Math.min(roomH, 16) : Math.min(roomH, 10)) * T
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
export interface Ink { sky: string; sky2: string; far: string; face: string; shade: string; mortar: string; top: string; lip: string; wood: string; woodL: string }
const SHRINE: Ink = { sky: '#0d0920', sky2: '#150f30', far: '#1f1746', face: '#3a2f70', shade: '#271f50', mortar: '#2f2660', top: '#6a58b4', lip: '#3ff0ff', wood: '#8a4a8e', woodL: '#ff8ae0' }
const LAB: Ink = { ...SHRINE, sky: '#071018', sky2: '#0c1a26', far: '#132a38', face: '#33465e', shade: '#212e42', mortar: '#2a3a50', top: '#6c8aa6', lip: '#b6ff4a', wood: '#4a6a7a', woodL: '#9fd8e8' }
/** The colours a side map wears: its look's, with its own scene's over them (`pics.ts`). */
const inkOf = (def: MapDef): Ink => { const own = sideScene(def.id)?.ink; const base = def.look === 'lab' ? LAB : SHRINE; return own ? { ...base, ...own } : base }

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

let still: { of: MapState; version: number; canvas: HTMLCanvasElement } | null = null

// 2× cut-paper dust puffs emitted on landing, stomp impact, and roll launch (bounded pool, zero idle allocs).
interface SideDust { x: number; y: number; vx: number; vy: number; t: number; life: number; size: number; color: string }
const MAX_DUST = 16
const dustPool: SideDust[] = []
let dustMapId = ''
let dustLastT = -1
let wasSideGround = true
let wasSideDive = false
let wasSideRoll = false

// Bounded damped-pendulum pool for hanging cut-paper bookmark ribbons in `midParallax()` (zero per-frame allocs).
export interface RibbonSpring { angle: number; vel: number }
const RIBBON_CAP = 32
const ribbonKeys = new Int32Array(RIBBON_CAP).fill(-1)
const ribbonAngle = new Float32Array(RIBBON_CAP)
const ribbonVel = new Float32Array(RIBBON_CAP)
let ribbonNext = 0
let ribbonLastT = -1
const ribbonTmp: RibbonSpring = { angle: 0, vel: 0 }

/**
 * Step one hanging cut-paper bookmark ribbon pendulum by `dt` seconds with an optional horizontal
 * draft impulse (px/s). Completely damped & stationary under `reduced`. Returns true while swinging.
 */
export function stepRibbonSpring(sp: RibbonSpring, dt: number, impulse: number, reduced: boolean): boolean {
  if (reduced) {
    sp.angle = 0
    sp.vel = 0
    return false
  }
  if (impulse !== 0) sp.vel = Math.max(-42, Math.min(42, sp.vel + impulse))
  if (dt > 0) {
    const step = Math.min(0.05, dt)
    const acc = -28 * sp.angle - 3.4 * sp.vel
    sp.vel += acc * step
    sp.angle += sp.vel * step
    if (sp.angle > 6.5) { sp.angle = 6.5; sp.vel *= -0.35 }
    else if (sp.angle < -6.5) { sp.angle = -6.5; sp.vel *= -0.35 }
    if (Math.abs(sp.angle) < 0.02 && Math.abs(sp.vel) < 0.04) {
      sp.angle = 0
      sp.vel = 0
    }
  }
  return Math.abs(sp.vel) > 0.02 || Math.abs(sp.angle) > 0.04
}

function ribbonSlot(zx: number, zy: number, i: number): number {
  // Unique integer key per (room, ribbon) so two scrolling rooms never share one pendulum.
  const key = ((zx & 0x3ff) << 14) | ((zy & 0x3ff) << 4) | (i & 0xf)
  for (let s = 0; s < RIBBON_CAP; s++) if (ribbonKeys[s] === key) return s
  const slot = ribbonNext
  ribbonNext = (ribbonNext + 1) % RIBBON_CAP
  ribbonKeys[slot] = key
  ribbonAngle[slot] = 0
  ribbonVel[slot] = 0
  return slot
}

function resetSideDust(mapId = ''): void {
  dustPool.length = 0
  dustMapId = mapId
  dustLastT = -1
  wasSideGround = true
  wasSideDive = false
  wasSideRoll = false
  ribbonKeys.fill(-1)
  ribbonAngle.fill(0)
  ribbonVel.fill(0)
  ribbonNext = 0
  ribbonLastT = -1
}

function spawnSideDust(x: number, y: number, count: number, burst = false): void {
  for (let i = 0; i < count; i++) {
    const dir = (i % 2 === 0 ? -1 : 1) * (0.55 + ((i >> 1) * 0.45))
    const p: SideDust = {
      x: x + dir * 2.5,
      y: y - 1 - (i % 2),
      vx: dir * (burst ? 26 : 16),
      vy: -(burst ? 18 : 10) - (i % 3) * 4,
      t: 0,
      life: burst ? 0.3 : 0.22,
      size: burst ? 2 : 1.5,
      color: burst && i % 3 === 0 ? CYAN : '#faf0dc',
    }
    if (dustPool.length >= MAX_DUST) dustPool.shift()
    dustPool.push(p)
  }
}

onForget(() => { still = arrow = null; resetSideDust() })
/** The map is left: what was painted for the whole of it is large, and its memory goes back now. */
export function leaveSide(): void {
  resetSideDust()
  if (!still) return
  still.canvas.width = still.canvas.height = 0
  sideScene(still.of.id)?.leave?.()
  still = null
}
function layerOf(world: World, m: MapState): HTMLCanvasElement {
  if (still?.of !== m) leaveSide()
  if (still?.version === m.version) return still.canvas
  const canvas = still?.canvas ?? makeCanvas(m.w * T2, m.h * T2)
  const g = canvas.getContext('2d')!
  g.clearRect(0, 0, canvas.width, canvas.height)
  const info = mapInfo(world, m.id)
  const ink = inkOf(info.def)
  // Bottom rows first, so a ladder's top grab-rails and doorway headers overlay tiles above.
  for (let ty = m.h - 1; ty >= 0; ty--) for (let tx = 0; tx < m.w; tx++) paintTile2x(g, ink, m, tx, ty)
  watchInk(canvas)
  still = { of: m, version: m.version, canvas }
  return canvas
}

// ---------------------------------------------------------------------------
// The backdrop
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
      // Soft shadow-box drop shadow + cut-paper skyline silhouette with warm cream top edge.
      r(g, 'rgba(5,3,12,0.28)', bx + 2, by + 2, wide, tall)
      r(g, ink.far, bx, by, wide, tall)
      r(g, 'rgba(250,240,220,0.24)', bx, by, wide, 1)
      r(g, 'rgba(250,240,220,0.14)', bx, by, 1, tall)
      for (let wy = by + 5; wy < by + tall - 4; wy += 9) if (hash2(i, wy - by, 55) > 0.62) r(g, ink.top, bx + 4 + Math.floor(hash2(i, wy - by, 56) * (wide - 9)), wy, 2, 3)
    }
  }
  g.restore()
}

/**
 * 2× shadow-box mid-parallax layer (0.35× camera drift) painted over `scene.back` and under the foreground tiles:
 * hanging cut-paper book-spine ribbons that gently sway in the hero's draft (jumps, rolls, swings, stomps) on crisp
 * stepped 2× horizontal slices, plus a subtle timber cross-rafter casting a shadow behind the ledges.
 * Returns true if any ribbon is actively swinging (so `paintSide` can hold P6 on-twos via `glides()`).
 */
function midParallax(k: SideKit, s: GameState, ink: Ink, z: Rect, dt: number): boolean {
  const { g, cx, cy, vw, vh, time, reduced } = k
  const x = z.x * T - cx
  const y = z.y * T - cy
  const w = z.w * T
  const h = z.h * T
  const mx = Math.round((cx - (z.x * T + (w - vw) / 2)) * 0.35)
  const my = Math.round((cy - (z.y * T + (h - vh) / 2)) * 0.35)
  const hObj = s.hero
  const heroOn = hObj.x > -10
  const heroX = hObj.x * T - cx
  const heroY = (hObj.y + HERO_R) * T - cy - 8
  const sd = hObj.side
  const gusting = !!(sd?.dive || hObj.swing || hObj.spin)
  const stirring = gusting || hObj.act === 'roll' || Math.abs(hObj.vx) > 0.8 || (sd && !sd.ground && Math.abs(sd.vy) > 1.2)
  let anyActive = false

  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  // Soft shadow-box hanging paper tape strips / bookmark ribbons from the room's upper lip.
  const count = Math.ceil(w / 62) + 1
  for (let i = 0; i < count; i++) {
    const sw = 7 + Math.floor(hash2(i, z.y, 71) * 5)
    const sh = 20 + Math.floor(hash2(i, z.y, 72) * 34)
    const sx = x + mx + 14 + i * 62 + Math.floor(hash2(i, z.y, 73) * 16)
    const sy = y + Math.round(my * 0.25)
    const slot = ribbonSlot(z.x, z.y, i)
    ribbonTmp.angle = ribbonAngle[slot]!
    ribbonTmp.vel = ribbonVel[slot]!

    // Screen-px proximity so hero wake matches the 0.35× parallax ribbon position.
    let impulse = 0
    if (!reduced && heroOn && stirring && dt > 0) {
      const dx = sx + sw * 0.5 - heroX
      const dy = sy + sh * 0.65 - heroY
      if (Math.abs(dx) < 52 && Math.abs(dy) < 64) {
        const fall = (1 - Math.abs(dx) / 52) * (1 - Math.abs(dy) / 64)
        const away = dx >= 0 ? 1 : -1
        const dir = gusting ? away : Math.abs(hObj.vx) > 0.8 ? Math.sign(hObj.vx) * 0.65 + away * 0.35 : away
        impulse = dir * (gusting ? 34 : 18) * fall * Math.min(1, dt * 16)
      }
    }
    const active = stepRibbonSpring(ribbonTmp, dt, impulse, reduced)
    ribbonAngle[slot] = ribbonTmp.angle
    ribbonVel[slot] = ribbonTmp.vel
    if (active && Math.abs(ribbonTmp.vel) > 0.02) anyActive = true

    const ambient = reduced ? 0 : Math.sin(time * 0.9 + hash2(i, z.y, 74) * 6.28) * 0.65
    const tipShift = reduced ? 0 : ribbonTmp.angle + ambient
    const midX = Math.floor(sw / 2)
    const leftProng = midX - 1
    const rightProng = Math.ceil(sw / 2) + 1
    const rightProngW = Math.max(1, sw - rightProng)

    // Stepped 2× horizontal paper slices (snapped to 0.5 logical px = 1 hi-res px, zero blurry rotation).
    for (let ry = 0; ry < sh; ry += 2) {
      const sliceH = Math.min(2, sh - ry)
      const u = Math.min(1, (ry + sliceH * 0.5) / sh)
      const off = tipShift === 0 ? 0 : Math.round(tipShift * u * u * 2) / 2
      const rx = sx + off
      const py = sy + ry
      const notch = ry >= sh - 3

      // Drop shadow onto the pressed-leaf wallpaper behind.
      r(g, 'rgba(5,3,12,0.28)', rx + 2, py + (ry + sliceH >= sh ? 2 : 0), sw, sliceH)
      // Cut-paper ribbon body (translucent so wallpaper leaves peek warmly around it).
      g.globalAlpha = 0.72
      if (notch) {
        if (leftProng > 0) r(g, ink.shade, rx, py, leftProng, sliceH)
        r(g, ink.shade, rx + rightProng, py, rightProngW, sliceH)
      } else {
        r(g, ink.shade, rx, py, sw, sliceH)
      }
      // Cream scissor-cut highlight rims + subtle bookbinder thread stitches down the center.
      g.globalAlpha = 0.42
      r(g, '#faf0dc', rx, py, 1, sliceH)
      r(g, '#faf0dc', rx + sw - 1, py, 1, sliceH)
      if (!notch && ry >= 4 && ry < sh - 5 && (ry - 4) % 6 < 3) {
        r(g, '#faf0dc', rx + midX, py, 1, Math.min(sliceH, 2))
      }
      g.globalAlpha = 1
    }
  }
  // Distant shadow-box cross-rafter casting a gentle horizontal shelf shadow behind the ledges.
  const beamY = y + Math.round(my * 0.45) + Math.round(h * 0.28)
  if (beamY > y - 8 && beamY < y + h + 8) {
    r(g, 'rgba(5,3,12,0.22)', x, beamY + 4, w, 3)
    g.globalAlpha = 0.52
    r(g, ink.shade, x, beamY, w, 4)
    r(g, '#faf0dc', x, beamY, w, 0.5)
    g.globalAlpha = 1
  }
  g.restore()
  return anyActive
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
// CRT Broadcast Glass & Analog Cassette Deck Frame (cached offscreen per size)
// ---------------------------------------------------------------------------

const crtGlassCache = keptMap<string, HTMLCanvasElement>()
const MAX_CRT_CACHE = 6

/**
 * Pre-bakes the subtle horizontal CRT phosphor scanlines + curved broadcast-bezel corner vignette
 * at 2× hi-res (`vw*2 × vh*2`) once per viewport size, so per-frame compositing is a single `drawImage`.
 */
function crtGlassOf(vw: number, vh: number): HTMLCanvasElement | null {
  const w = Math.max(1, Math.round(vw))
  const h = Math.max(1, Math.round(vh))
  const key = `${w}x${h}`
  const hit = crtGlassCache.get(key)
  if (hit) return hit
  const c = makeCanvas(w * 2, h * 2)
  const g = c.getContext('2d')
  if (!g) return null
  const cw = c.width
  const ch = c.height

  // 1. Delicate 2× horizontal CRT phosphor scanlines (subtle dark interline + hair-thin warm phosphor sheen).
  g.fillStyle = 'rgba(7, 4, 16, 0.06)'
  for (let y = 1; y < ch; y += 2) g.fillRect(0, y, cw, 1)
  g.fillStyle = 'rgba(250, 244, 232, 0.018)'
  for (let y = 0; y < ch; y += 4) g.fillRect(0, y, cw, 1)

  // 2. Curved CRT broadcast-bezel corner vignette (elliptical radial shadow framing the shadow-box).
  const rad = Math.hypot(cw * 0.5, ch * 0.5)
  const vig = g.createRadialGradient(cw * 0.5, ch * 0.5, rad * 0.62, cw * 0.5, ch * 0.5, rad * 1.04)
  vig.addColorStop(0, 'rgba(6, 4, 14, 0)')
  vig.addColorStop(0.76, 'rgba(6, 4, 14, 0.08)')
  vig.addColorStop(0.92, 'rgba(6, 4, 14, 0.24)')
  vig.addColorStop(1, 'rgba(4, 2, 10, 0.44)')
  g.fillStyle = vig
  g.fillRect(0, 0, cw, ch)

  // 3. Subtle curved CRT bezel corner tabs & razor-thin top-left glass catchlight.
  const corner = Math.max(10, Math.min(22, Math.round(Math.min(cw, ch) * 0.045)))
  g.fillStyle = 'rgba(5, 3, 12, 0.52)'
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    g.beginPath()
    const ox = sx ? cw : 0
    const oy = sy ? ch : 0
    g.moveTo(ox, oy)
    g.lineTo(sx ? cw - corner : corner, oy)
    g.quadraticCurveTo(ox, oy, ox, sy ? ch - corner : corner)
    g.closePath()
    g.fill()
  }
  g.strokeStyle = 'rgba(250, 240, 220, 0.09)'
  g.lineWidth = 1.5
  g.strokeRect(1.5, 1.5, cw - 3, ch - 3)

  if (crtGlassCache.size >= MAX_CRT_CACHE) {
    const oldest = crtGlassCache.keys().next().value
    if (oldest !== undefined) crtGlassCache.delete(oldest)
  }
  crtGlassCache.set(key, c)
  return c
}

/** Compact 3×5 pixel micro-digits (`0`..`9`) for the shadow-box cassette tape counter. */
const MICRO_DIGITS: readonly string[] = [
  '111101101101111', // 0
  '010110010010111', // 1
  '111001111100111', // 2
  '111001111001111', // 3
  '101101111001001', // 4
  '111100111001111', // 5
  '111100111101111', // 6
  '111001001001001', // 7
  '111101111101111', // 8
  '111101111001111', // 9
]

function drawMicroDigit2x(g: G, digit: number, x: number, y: number, color: string) {
  const mask = MICRO_DIGITS[digit % 10]!
  g.fillStyle = color
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      if (mask[row * 3 + col] === '1') g.fillRect(x + col, y + row, 1, 1)
    }
  }
}

/**
 * Subtle CRT Broadcast Glass & Cassette Deck finish composited over the 2× shadow-box:
 * - Pre-baked horizontal CRT scanlines + curved bezel corner vignette (1 `drawImage`, 0 allocations)
 * - Gentle horizontal phosphor scanline glint over the brightest emissive light sources
 * - Tiny unobtrusive `PLAY / REC` cassette-reel tape counter tucked into the bottom-center shadow-box
 *   border margin (hidden during dialogs and menus so it never overlaps HUD hearts, items or text).
 */
function paintCrtCassetteFrame(k: SideKit, s: GameState, ink: Ink, recMode: boolean) {
  const { g, cx, cy, vw, vh, time, reduced, lights } = k
  const glass = crtGlassOf(vw, vh)
  if (glass) g.drawImage(glass, 0, 0, vw, vh)

  // Delicate horizontal phosphor scanline bloom over the brightest active emissive lights (capped at 3).
  if (lights.length > 0) {
    const prev = g.globalAlpha
    let shown = 0
    for (let i = 0; i < lights.length && shown < 3; i++) {
      const L = lights[i]!
      if (L.a < 0.5) continue
      const lx = L.x * T - cx
      const ly = L.y * T - cy
      if (lx < -16 || lx > vw + 16 || ly < -16 || ly > vh + 16) continue
      const span = Math.min(28, L.r * 7)
      g.globalAlpha = prev * Math.min(0.085, L.a * 0.075)
      g.fillStyle = L.color
      g.fillRect(lx - span, ly - 1.5, span * 2, 0.5)
      g.fillRect(lx - span * 0.72, ly + 0.5, span * 1.44, 0.5)
      shown++
    }
    g.globalAlpha = prev
  }

  // Tiny unobtrusive cassette-reel tape counter in bottom-center bezel margin (never over HUD/dialogs).
  if (s.mode !== 'play' || s.dialog || vw < 150 || vh < 90) return
  const pillW = 94 // hi-res 2× px (= 47 logical px)
  const pillH = 12 // hi-res 2× px (= 6 logical px)
  const px = Math.round(vw - pillW / 2)
  const py = Math.round(vh * 2 - pillH - 3)
  const cream = '#faf0dc'
  const dotCol = recMode ? '#ff3b6b' : ink.lip

  g.save()
  g.scale(0.5, 0.5)
  // Smoked cassette deck window pill with thin cream paper bezel edge.
  g.globalAlpha = 0.62
  r(g, '#080510', px, py, pillW, pillH)
  g.globalAlpha = 0.34
  r(g, cream, px, py, pillW, 1)
  r(g, cream, px, py + pillH - 1, pillW, 1)
  r(g, cream, px, py, 1, pillH)
  r(g, cream, px + pillW - 1, py, 1, pillH)

  // Left: REC dot (a boss's room) or PLAY triangle indicator.
  const blink = reduced || Math.floor(time * 2.2) % 2 === 0
  g.globalAlpha = blink ? 0.88 : 0.3
  if (recMode) {
    r(g, dotCol, px + 5, py + 4, 4, 4)
    r(g, '#ffffff', px + 6, py + 5, 1, 1)
  } else {
    r(g, dotCol, px + 5, py + 3, 1, 6)
    r(g, dotCol, px + 6, py + 4, 2, 4)
    r(g, dotCol, px + 8, py + 5, 1, 2)
  }
  // Tiny R / P glyph tag.
  g.globalAlpha = 0.72
  if (recMode) {
    // Micro 'R'
    r(g, cream, px + 12, py + 3, 1, 6)
    r(g, cream, px + 13, py + 3, 2, 1)
    r(g, cream, px + 15, py + 4, 1, 2)
    r(g, cream, px + 13, py + 6, 2, 1)
    r(g, cream, px + 15, py + 7, 1, 2)
  } else {
    // Micro 'P'
    r(g, cream, px + 12, py + 3, 1, 6)
    r(g, cream, px + 13, py + 3, 2, 1)
    r(g, cream, px + 15, py + 4, 1, 2)
    r(g, cream, px + 13, py + 6, 2, 1)
  }

  // Center: tiny dual spinning cassette-reel spools linked by a dark-oxide span.
  const spoolY = py + 6
  const s1x = px + 30
  const s2x = px + 46
  g.globalAlpha = 0.55
  r(g, '#2a1d28', s1x, spoolY - 2, s2x - s1x, 1)
  r(g, cream, s1x + 4, spoolY - 1, s2x - s1x - 8, 1)
  const phase = reduced ? 0 : Math.floor(time * 6) % 4
  for (const sx of [s1x, s2x]) {
    g.globalAlpha = 0.78
    r(g, cream, sx - 2, spoolY - 3, 5, 1)
    r(g, cream, sx - 2, spoolY + 2, 5, 1)
    r(g, cream, sx - 3, spoolY - 2, 1, 4)
    r(g, cream, sx + 3, spoolY - 2, 1, 4)
    // Spinning inner hub spoke.
    g.globalAlpha = 0.85
    if (phase % 2 === 0) { r(g, dotCol, sx - 1, spoolY, 3, 1); r(g, dotCol, sx, spoolY - 1, 1, 3) }
    else { r(g, dotCol, sx - 1, spoolY - 1, 1, 1); r(g, dotCol, sx + 1, spoolY + 1, 1, 1); r(g, dotCol, sx, spoolY, 1, 1) }
  }

  // Right: 4-digit analog mechanical tape counter advancing calmly with time & room scroll.
  const count = Math.floor((reduced ? 0 : time * 1.5) + Math.abs(cx) * 0.08) % 10000
  const d0 = Math.floor(count / 1000) % 10
  const d1 = Math.floor(count / 100) % 10
  const d2 = Math.floor(count / 10) % 10
  const d3 = count % 10
  g.globalAlpha = 0.8
  drawMicroDigit2x(g, d0, px + 62, py + 4, cream)
  drawMicroDigit2x(g, d1, px + 67, py + 4, cream)
  drawMicroDigit2x(g, d2, px + 72, py + 4, cream)
  drawMicroDigit2x(g, d3, px + 77, py + 4, dotCol)
  // Tiny mechanical counter window divider ticks.
  g.globalAlpha = 0.25
  r(g, cream, px + 57, py + 2, 1, pillH - 4)
  g.restore()
}

// ---------------------------------------------------------------------------
// The picture
// ---------------------------------------------------------------------------

/** What a view `vh` px high sees a side map through, if that is taller than the room: all of it at once (`cameraFor`). */
export const sideWindow = (s: GameState, vh: number): Rect | null => s.map.side && s.zone.h * T < vh ? { x: 0, y: -SIDE_PAD, w: s.map.w, h: s.map.h + SIDE_PAD * 2 } : null

export function paintSide(k: SideKit, s: GameState) {
  const { g, world, cx, cy, vw, vh, time, reduced, lights } = k
  const m = s.map
  const info = mapInfo(world, m.id)
  const ink = inkOf(info.def)
  r(g, '#05030c', 0, 0, vw, vh)
  const tall = sideWindow(s, vh)
  const zones = tall ? [tall] : s.scroll ? [s.scroll.from, s.scroll.to] : [s.zone]
  const scene = sideScene(m.id)
  if (dustMapId !== m.id) resetSideDust(m.id)
  const ribbonDt = ribbonLastT >= 0 ? Math.max(0, Math.min(0.05, time - ribbonLastT)) : 0
  ribbonLastT = time
  let ribbonSwinging = false
  for (const z of zones) {
    backdrop(k, ink, z)
    if (scene?.back) {
      g.save()
      g.beginPath()
      g.rect(z.x * T - cx, z.y * T - cy, z.w * T, z.h * T)
      g.clip()
      scene.back(k, s, z)
      g.restore()
    }
    if (midParallax(k, s, ink, z, ribbonDt)) ribbonSwinging = true
  }
  if (ribbonSwinging && !reduced) glides(0.25)
  // Static 2× tile layer drawn at exact logical map dimensions -> 1:1 hi-res pixels on our 2× buffer!
  g.drawImage(layerOf(world, m), -cx, -cy, m.w * T, m.h * T)
  // A pad just struck, pressed flat for a moment (the still layer has it at rest).
  const flat = s.hero.side?.squash
  if (flat) {
    g.save()
    g.scale(0.5, 0.5)
    paintSpring2x(g, ink, ((flat.i % m.w) * T - cx) * 2, (Math.floor(flat.i / m.w) * T - cy) * 2, 5)
    g.restore()
  }
  scene?.front?.(k, s)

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
  if (s.hero.x > -10) hero(k, s)
  // Step & paint 2× tactile cut-paper dust puffs (landing, stomp impact, roll launch; off in reducedMotion).
  if (!reduced && s.hero.x > -10) {
    const sd = s.hero.side
    const ground = !!sd?.ground
    const dive = !!sd?.dive
    const roll = s.hero.act === 'roll'
    const fx = s.hero.x * T
    const fy = (s.hero.y + HERO_R) * T
    if (!wasSideGround && ground && !sd?.ladder) spawnSideDust(fx, fy, wasSideDive ? 6 : 4, wasSideDive)
    else if (!wasSideRoll && roll && ground) spawnSideDust(fx, fy, 3, false)
    wasSideGround = ground
    wasSideDive = dive
    wasSideRoll = roll
    const dt = dustLastT >= 0 ? Math.max(0, Math.min(0.05, time - dustLastT)) : 0
    dustLastT = time
    for (let i = dustPool.length - 1; i >= 0; i--) {
      const p = dustPool[i]!
      p.t += dt
      if (p.t >= p.life) { dustPool.splice(i, 1); continue }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.9
      p.vy += 26 * dt
      const q = 1 - p.t / p.life
      const px = p.x - cx
      const py = p.y - cy
      const sz = Math.max(0.5, p.size * (0.55 + 0.45 * q))
      g.save()
      g.globalAlpha = q * 0.9
      r(g, '#3a2a1d', px - sz * 0.5 - 0.5, py - sz * 0.5 - 0.5, sz + 1, sz + 1)
      r(g, p.color, px - sz * 0.5, py - sz * 0.5, sz, sz)
      g.restore()
    }
  } else if (reduced && dustPool.length) {
    dustPool.length = 0
  }
  paintCrtCassetteFrame(k, s, ink, (cellDef(info, s.zoneIndex)?.track ?? info.def.track) === 'boss')
}

/** The stomp's dive (the hero's feet at (x, feet) px): the blade pointed down under them, and the air torn behind. */
function diveStreak(g: G, x: number, feet: number, time: number, reduced: boolean) {
  // Crisp hi-res tapered energy blade beneath the hero's boots.
  r(g, INK, x - 3.5, feet - 4.5, 7, 10.5)
  r(g, INK, x - 2.5, feet + 6, 5, 2.5)
  r(g, INK, x - 1.5, feet + 8.5, 3, 2.5)
  r(g, CYAN, x - 2.5, feet - 3.5, 5, 9)
  r(g, CYAN, x - 1.5, feet + 5.5, 3, 2.5)
  r(g, CYAN, x - 0.5, feet + 8, 1, 2)
  r(g, '#ffffff', x - 0.5, feet - 3.5, 1, 10.5)
  const shift = reduced ? 0 : (time * 32) % 3
  for (const [dx, from, len] of [[-8.5, 22, 13], [7.5, 26, 16], [-3, 34, 10], [3.5, 30, 11]] as const) {
    const y = feet - from - len + shift * 2
    r(g, INK, x + dx - 0.5, y - 0.5, 2, len + 1)
    r(g, CYAN, x + dx, y, 1, len)
    r(g, '#ffffff', x + dx, y + len * 0.5, 0.5, len * 0.45)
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
    else if (nearFoe) name = 'hero_side_idle_ready'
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

/** A cyan arrow with a dark rim, its tip at (x, y), pointing `way`, `rows` px long. */
function stairArrow(g: G, x: number, y: number, way: 'up' | 'left' | 'right', rows: number) {
  const along = way === 'left' || way === 'right'
  const sign = way === 'right' ? 1 : -1
  for (const [grow, color] of [[1, INK], [0, CYAN]] as const) {
    // Back from the tip, each row (or column) a px wider on both sides.
    for (let row = -grow; row < rows + grow; row++) {
      const half = Math.max(0, row) + grow
      const at = -sign * row
      if (along) r(g, color, x + at, y - half, 1, half * 2 + 1)
      else r(g, color, x - half, y + at, half * 2 + 1, 1)
    }
  }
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
  stairArrow(g, x, y, way, 6)
}
