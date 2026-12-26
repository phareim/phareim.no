/** Russian Block Game: a Crystal Garden × Neon Coast pixel stage.
 * Connected mineral cells grow one silhouette; luminous veins meet at cell
 * edges; hard drops carve vertical light beams; clears ripple shockwaves
 * and bloom into rising light seeds while the dusk town evolves across
 * five luminous Neon Coast stages.
 */
import { makeCanvas, type PixelStage } from '../base/pixel/stage'
import { mix } from '../base/pixel/sprites'
import { DUSK, ditherGradient, drawStars, hash2, paintGrass, paintHouse, paintLamp, paintRidge, paintTreeLine, rect } from '../base/pixel/scenery'
import type { CellType, PieceType } from './engine'
import { STAGES, stageAt, type TetrisStage } from './stages'

type G = CanvasRenderingContext2D

const INK = '#0b0616'

/** Seven mineral tints + neon obsidian garbage ('G') within the site's light families. */
export const PIECE_BODY: Record<CellType, string> = {
  I: '#3ff0ff', O: '#ffd23f', T: '#dd70c8', S: '#56c9b1',
  Z: '#ff4f9a', J: '#75b8de', L: '#e6af73', G: '#7a68a6',
}
export const PRISM_COLORS = ['#3ff0ff', '#ff4fb8', '#ffd23f', '#56c9b1', '#c77dff', '#fff4ff'] as const
export interface PieceTones { body: string; hi: string; lo: string; edge: string; spark: string }
const tonesCache = new Map<CellType, PieceTones>()
export function tones(type: CellType): PieceTones {
  let t = tonesCache.get(type)
  if (!t) {
    const body = PIECE_BODY[type]
    t = type === 'G'
      ? { body, hi: '#d6c8f7', lo: '#2b2242', edge: '#151024', spark: '#ff8ae0' }
      : { body, hi: mix(body, '#fff4ff', .5), lo: mix(body, INK, .48), edge: mix(body, INK, .78), spark: mix(body, '#fff4ff', .7) }
    tonesCache.set(type, t)
  }
  return t
}

/** A mineral's heart and branches, used by the HTML previews too. */
export function previewCss(type: PieceType, links = 0, mini = false): Record<string, string> {
  const t = tones(type)
  const cut = (neighbors: number) => links & neighbors ? '0px' : (mini ? '1px' : '3px')
  return {
    backgroundColor: t.lo,
    backgroundImage: mini
      ? `linear-gradient(${t.hi}, ${t.hi}), linear-gradient(${t.body}, ${t.body})`
      : `linear-gradient(${t.hi}, ${t.hi}), linear-gradient(${t.body}, ${t.body}), linear-gradient(90deg, transparent 40%, ${t.body} 40%, ${t.body} 60%, transparent 60%)`,
    backgroundSize: mini ? '2px 2px, 100% 1px' : '3px 3px, 100% 2px, 100% 100%',
    backgroundPosition: 'center, center, center',
    backgroundRepeat: 'no-repeat',
    clipPath: `polygon(${cut(9)} 0, calc(100% - ${cut(3)}) 0, 100% ${cut(3)}, 100% calc(100% - ${cut(6)}), calc(100% - ${cut(6)}) 100%, ${cut(12)} 100%, 0 calc(100% - ${cut(12)}), 0 ${cut(9)})`,
    boxShadow: `inset 1px 1px 0 ${t.body}, inset -1px -1px 0 ${t.edge}`,
  }
}

const tileCache = new Map<string, HTMLCanvasElement>()
/** N/E/S/W bits join cells into a growing mineral, with a readable square footprint. */
export function tile(type: CellType, T: number, links = 0): HTMLCanvasElement {
  const key = `${type}:${T}:${links}`
  const cached = tileCache.get(key)
  if (cached) return cached
  const c = makeCanvas(T, T), g = c.getContext('2d')!, t = tones(type)
  const mid = Math.floor(T / 2), end = T - 1
  if (type === 'G') {
    // Neon basalt cheese stratum: crisp squared rock with luminous horizontal mineral fracture.
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      let col = t.lo
      if (y === 0 && !(links & 1)) col = t.body
      else if (x === 0 && !(links & 8)) col = mix(t.body, t.lo, 0.45)
      else if (y === end && !(links & 4) || x === end && !(links & 2)) col = t.edge
      rect(g, col, x, y)
    }
    rect(g, t.body, 1, mid, Math.max(1, T - 2), 1)
    rect(g, t.hi, mid - 1, mid, 2, 1)
    if (T >= 7) rect(g, t.edge, 1, end - 1, Math.max(1, T - 2), 1)
    tileCache.set(key, c)
    return c
  }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // Cut gem corners only on the outside of a cluster.
    if ((x === 0 && y === 0 && !(links & 9)) || (x === end && y === 0 && !(links & 3)) ||
        (x === 0 && y === end && !(links & 12)) || (x === end && y === end && !(links & 6))) continue
    let col = t.lo
    if (y === 0 && !(links & 1) || x === 0 && !(links & 8)) col = t.body
    if (y === end && !(links & 4) || x === end && !(links & 2)) col = t.edge
    rect(g, col, x, y)
  }
  // Veins form an actual network across neighboring cells.
  rect(g, t.body, mid, links & 1 ? 0 : mid - 1, 1, links & 1 ? mid + 1 : 2)
  rect(g, t.body, mid, mid, 1, links & 4 ? T - mid : 2)
  rect(g, t.body, links & 8 ? 0 : mid - 1, mid, links & 8 ? mid + 1 : 2, 1)
  rect(g, t.body, mid, mid, links & 2 ? T - mid : 2, 1)
  rect(g, t.hi, mid - 1, mid - 1, 2, 2)
  if (T >= 7) {
    rect(g, t.body, 1, 1, 2, 1)
    rect(g, t.edge, end - 2, end - 2, 2, 1)
  }
  tileCache.set(key, c)
  return c
}

/** A four-petal flower opens inside the cell, then releases luminous seeds. */
export function bloom(g: G, x: number, y: number, T: number, color: string, open: number) {
  const m = Math.floor(T / 2), reach = Math.max(1, Math.round(open * (m - 1)))
  rect(g, color, x + m - reach, y + m, reach * 2 + 1, 1)
  rect(g, color, x + m, y + m - reach, 1, reach * 2 + 1)
  if (reach > 1) {
    rect(g, color, x + m - 1, y + m - reach, 3, 1)
    rect(g, color, x + m - 1, y + m + reach, 3, 1)
    rect(g, color, x + m - reach, y + m - 1, 1, 3)
    rect(g, color, x + m + reach, y + m - 1, 1, 3)
  }
  rect(g, '#fff4dd', x + m, y + m)
}

const ghostCache = new Map<string, HTMLCanvasElement>()
/** Crisp connected ghost tile: subtle inner wash + bright outer contour + corner pips. */
export function ghostTile(type: PieceType, T: number, links = 0): HTMLCanvasElement {
  const key = `${type}:${T}:${links}`
  let c = ghostCache.get(key)
  if (c) return c
  const t = tones(type)
  c = makeCanvas(T, T)
  const g = c.getContext('2d')!
  const end = T - 1
  // Subtle luminous interior tint so landing cells read immediately.
  g.globalAlpha = 0.18
  rect(g, t.body, 1, 1, Math.max(1, T - 2), Math.max(1, T - 2))
  g.globalAlpha = 0.85
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const top = y === 0 && !(links & 1)
    const right = x === end && !(links & 2)
    const bottom = y === end && !(links & 4)
    const left = x === 0 && !(links & 8)
    if (!(top || right || bottom || left)) continue
    // Crisp corner brackets + dotted edges along the piece's outer silhouette.
    const corner = (x <= 1 || x >= end - 1) && (y <= 1 || y >= end - 1)
    if (corner || (x + y) % 2 === 0) rect(g, corner ? t.hi : t.body, x, y)
  }
  g.globalAlpha = 1
  ghostCache.set(key, c)
  return c
}

/** Stone round the well, in logical pixels. */
export const FRAME = 3

/** An overgrown shrine trellis: quiet cell markers, roots and mineral seams. */
export function paintWell(cols: number, rows: number, T: number, stageIdx = 0): HTMLCanvasElement {
  const F = FRAME, w = cols * T + F * 2, h = rows * T + F * 2
  const pal = stageAt(stageIdx).palette
  const c = makeCanvas(w, h), g = c.getContext('2d')!
  rect(g, INK, 0, 0, w, h)
  rect(g, DUSK.stone, 1, 1, w - 2, h - 2)
  rect(g, pal.wellRim, F - 1, F - 1, cols * T + 2, 1)
  rect(g, pal.wellBorder, F - 1, F, 1, rows * T)
  rect(g, pal.wellBorder, w - F, F, 1, rows * T)
  rect(g, '#14202e', F, F, cols * T, rows * T)
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    const x = F + col * T, y = F + r * T
    rect(g, '#24313f', x, y)
    if (hash2(col, r, 15) > .68) rect(g, '#192b36', x + 2, y + 2, Math.max(1, T - 3), 1)
  }
  const vineMid = mix(pal.wellBorder, '#1c3a44', 0.4)
  for (const side of [F, w - F - 2]) {
    for (let y = F + 4; y < h - F; y++) {
      const x = side + Math.round(Math.sin(y * .12))
      rect(g, vineMid, x, y)
      if (y % 9 === 0) {
        rect(g, pal.wellBorder, x - 1, y, 3, 1)
        rect(g, pal.wellRim, x, y - 1)
      }
    }
  }
  rect(g, pal.wellBorder, F, h - F, cols * T, 1)
  return c
}

// ---------------------------------------------------------------- sparks & trails & shockwaves

export interface Spark { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size?: number }

/** Light seeds rising from a harvested row (logical px, px/s). */
export function rowSparks(out: Spark[], y: number, x0: number, width: number, colors: string[], boost = 1) {
  const step = boost > 1 ? 1.5 : 2
  for (let i = 0; i < width; i += step) {
    const color = colors[Math.floor(Math.random() * colors.length)] ?? '#ffffff'
    const life = (0.75 + Math.random() * 0.55) * (boost > 1 ? 1.25 : 1)
    out.push({
      x: x0 + i,
      y: y + Math.random() * 3,
      vx: (Math.random() - 0.5) * 65 * boost,
      vy: (-18 - Math.random() * 28) * boost,
      life,
      maxLife: life,
      color,
      size: boost > 1.3 && Math.random() > 0.65 ? 2 : 1,
    })
  }
  if (out.length > 360) out.splice(0, out.length - 360)
}

/** Rainbow prism burst across every row of a Neon Zone cascade detonation. */
export function prismSparks(out: Spark[], rows: number[], T: number, cols: number) {
  const width = cols * T
  const perRow = Math.max(8, Math.min(26, Math.round(140 / Math.max(1, rows.length))))
  for (const r of rows) {
    const cy = FRAME + r * T + T * 0.5
    for (let i = 0; i < perRow; i++) {
      const ang = Math.random() * Math.PI * 2
      const spd = 28 + Math.random() * 88
      const life = 0.75 + Math.random() * 0.75
      out.push({
        x: FRAME + Math.random() * width,
        y: cy + (Math.random() - 0.5) * T * 0.6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        life,
        maxLife: life,
        color: PRISM_COLORS[Math.floor(Math.random() * PRISM_COLORS.length)] ?? '#ffffff',
        size: Math.random() > 0.5 ? 2 : 1,
      })
    }
  }
  if (out.length > 380) out.splice(0, out.length - 380)
}

/** Impact dust / light puffs at the landing edge of a hard drop. */
export function dropSparks(out: Spark[], cells: { x: number; y: number; type: PieceType }[], T: number) {
  const seen = new Set<number>()
  for (const cell of cells) {
    if (seen.has(cell.x)) continue
    seen.add(cell.x)
    const t = tones(cell.type)
    const bx = FRAME + (cell.x + 0.5) * T
    const by = FRAME + (cell.y + 1) * T
    for (let i = 0; i < 3; i++) {
      const life = 0.25 + Math.random() * 0.2
      out.push({
        x: bx + (Math.random() - 0.5) * T,
        y: by - 1,
        vx: (Math.random() - 0.5) * 48,
        vy: -8 - Math.random() * 18,
        life,
        maxLife: life,
        color: i === 0 ? '#fff4ff' : t.hi,
      })
    }
  }
  if (out.length > 320) out.splice(0, out.length - 320)
}

export function stepSparks(sparks: Spark[], dt: number) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]!
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.vx *= Math.exp(-2.2 * dt)
    s.vy -= 10 * dt
    s.life -= dt
    if (s.life <= 0) sparks.splice(i, 1)
  }
}

export function drawSparks(g: G, sparks: Spark[]) {
  for (const s of sparks) {
    g.globalAlpha = Math.min(1, (s.life / Math.max(0.01, s.maxLife)) * 1.4)
    g.fillStyle = s.color
    const sz = s.size ?? 1
    g.fillRect(Math.round(s.x), Math.round(s.y), sz, sz)
  }
  g.globalAlpha = 1
}

export interface DropTrail {
  x: number
  y0: number
  y1: number
  w: number
  color: string
  hi: string
  life: number
  maxLife: number
}

/** Add luminous vertical hard-drop columns from `startY` to `endY` (board coords). */
export function addDropTrail(
  out: DropTrail[],
  cells: { x: number; y: number; type: PieceType }[],
  dropDist: number,
  T: number,
) {
  if (dropDist <= 1 || cells.length === 0) return
  const byCol = new Map<number, { minY: number; maxY: number; type: PieceType }>()
  for (const c of cells) {
    const prev = byCol.get(c.x)
    if (!prev) byCol.set(c.x, { minY: c.y, maxY: c.y, type: c.type })
    else {
      if (c.y < prev.minY) prev.minY = c.y
      if (c.y > prev.maxY) prev.maxY = c.y
    }
  }
  for (const [col, span] of byCol) {
    const t = tones(span.type)
    const y0 = Math.max(FRAME, FRAME + (span.minY - dropDist) * T)
    const y1 = FRAME + (span.maxY + 1) * T
    if (y1 <= y0) continue
    out.push({
      x: FRAME + col * T,
      y0,
      y1,
      w: T,
      color: t.body,
      hi: t.hi,
      life: 0.2,
      maxLife: 0.2,
    })
  }
  if (out.length > 32) out.splice(0, out.length - 32)
}

export function stepDropTrails(trails: DropTrail[], dt: number) {
  for (let i = trails.length - 1; i >= 0; i--) {
    trails[i]!.life -= dt
    if (trails[i]!.life <= 0) trails.splice(i, 1)
  }
}

export function drawDropTrails(g: G, trails: DropTrail[]) {
  for (const tr of trails) {
    const p = Math.max(0, tr.life / tr.maxLife)
    const h = tr.y1 - tr.y0
    if (h <= 0) continue
    const steps = 4
    const segH = Math.ceil(h / steps)
    for (let s = 0; s < steps; s++) {
      // Brighter near the landing edge, tapering cleanly upward.
      const frac = (s + 1) / steps
      g.globalAlpha = p * frac * 0.42
      g.fillStyle = s === steps - 1 ? tr.hi : tr.color
      const sy = tr.y0 + s * segH
      const sh = Math.min(segH, tr.y1 - sy)
      if (sh > 0) g.fillRect(tr.x + 1, sy, Math.max(1, tr.w - 2), sh)
    }
    // Thin bright speed-line core down the center of the beam.
    g.globalAlpha = p * 0.55
    g.fillStyle = '#fff4ff'
    g.fillRect(tr.x + Math.floor(tr.w / 2), tr.y0 + Math.floor(h * 0.3), 1, Math.ceil(h * 0.7))
  }
  g.globalAlpha = 1
}

export interface Shockwave {
  y: number
  progress: number
  duration: number
  color: string
  big: boolean
}

export function addShockwave(out: Shockwave[], rows: number[], T: number, color: string, big: boolean) {
  for (const r of rows) {
    out.push({
      y: FRAME + r * T + Math.floor(T / 2),
      progress: 0,
      duration: big ? 0.38 : 0.28,
      color,
      big,
    })
  }
  if (out.length > 16) out.splice(0, out.length - 16)
}

export function stepShockwaves(waves: Shockwave[], dt: number) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i]!
    w.progress += dt / w.duration
    if (w.progress >= 1) waves.splice(i, 1)
  }
}

export function drawShockwaves(g: G, waves: Shockwave[], lw: number) {
  const cx = lw / 2
  for (const w of waves) {
    const p = Math.min(1, w.progress)
    const reach = (lw * 0.55) * p
    const thickness = w.big ? 3 : 2
    g.globalAlpha = (1 - p) * (w.big ? 0.9 : 0.7)
    g.fillStyle = w.color
    g.fillRect(Math.round(cx - reach), Math.round(w.y - Math.floor(thickness / 2)), Math.round(reach * 2), thickness)
    g.fillStyle = '#ffffff'
    g.globalAlpha = (1 - p) * 0.8
    g.fillRect(Math.round(cx - reach), Math.round(w.y), 2, 1)
    g.fillRect(Math.round(cx + reach - 2), Math.round(w.y), 2, 1)
  }
  g.globalAlpha = 1
}

// ---------------------------------------------------------------- backdrop

interface StageLayers {
  sky: HTMLCanvasElement
  sunLayer: HTMLCanvasElement
  front: HTMLCanvasElement
  lights: { x: number; y: number; r: number; color: string; a: number }[]
}

function paintCustomSun(g: G, cx: number, cy: number, r: number, colors: [string, string, string, string], bandColor: string) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.max(3, Math.round(r))
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y + r * 0.6))
    const t = (y + r) / (2 * r)
    const col = t < 0.28 ? colors[0] : t < 0.5 ? colors[1] : t < 0.72 ? colors[2] : colors[3]
    const below = y - Math.floor(r * 0.05)
    if (below > 0) {
      const period = Math.max(3, Math.round(r / 4))
      const gap = 1 + Math.floor((below / r) * (period - 1))
      if (below % period < gap) { rect(g, bandColor, cx - half, cy + y, half * 2 + 1, 1); continue }
    }
    rect(g, col, cx - half, cy + y, half * 2 + 1, 1)
  }
}

export interface TetrisScene {
  layout(w: number, h: number): void
  /** Launch prism firework bursts across the dusk sky (skipped in reduced motion). */
  fireworks(bursts?: number): void
  /** Draw the evolving Neon Coast town; `stageIdx` 0..4 selects the audiovisual chapter. */
  draw(
    stage: PixelStage,
    time: number,
    view: number,
    beat: number,
    flare: number,
    garden: number,
    stageIdx?: number,
    energy?: number,
    zone?: boolean,
  ): void
}

interface SkyFirework {
  x: number
  y: number
  age: number
  delay: number
  dur: number
  radius: number
  colorA: string
  colorB: string
  rays: number
  seed: number
}

/** The town at dusk behind the cabinet: evolves through all 5 Neon Coast stages. */
export function createTetrisScene(): TetrisScene {
  let W = 0
  let H = 0
  const layerCache = new Map<number, StageLayers>()
  let horizon = 0
  let ground = 0
  let town = 0
  let farH = 0
  let starTop = 0
  let sun = { x: 0, y: 0, r: 0 }
  let lastDrawTime = 0
  const skyFireworks: SkyFirework[] = []
  const PAD = 6

  function fireworks(bursts = 6) {
    if (W <= 0 || H <= 0) return
    const skyH = Math.max(24, starTop)
    const count = Math.max(1, Math.min(12, Math.round(bursts)))
    for (let i = 0; i < count; i++) {
      const cA = PRISM_COLORS[i % PRISM_COLORS.length]!
      const cB = PRISM_COLORS[(i + 2) % PRISM_COLORS.length]!
      skyFireworks.push({
        x: Math.round(W * (0.14 + Math.random() * 0.72)),
        y: Math.round(skyH * (0.16 + Math.random() * 0.66)),
        age: 0,
        delay: i * 0.085 + Math.random() * 0.05,
        dur: 1.05 + Math.random() * 0.45,
        radius: 12 + Math.random() * 14,
        colorA: cA,
        colorB: cB,
        rays: 12 + (i % 2) * 4,
        seed: Math.random() * Math.PI * 2,
      })
    }
    if (skyFireworks.length > 24) skyFireworks.splice(0, skyFireworks.length - 24)
  }

  function buildStageLayers(st: TetrisStage): StageLayers {
    const pal = st.palette
    const fw = W + PAD * 2
    const front = makeCanvas(fw, H)
    const g = front.getContext('2d')!
    paintRidge(g, fw, horizon + 2, farH, ground, pal.ridgeFar, pal.ridgeFarRim, 4, 0.7)
    paintRidge(g, fw, horizon + 5, Math.round(farH * 0.55), ground, pal.ridge, pal.ridgeRim, 12, 0.3)
    paintTreeLine(g, 0, fw, ground, Math.max(5, Math.round(town * 0.32)), 8)
    const stageLights: { x: number; y: number; r: number; color: string; a: number }[] = []
    let x = Math.round(hash2(W, H, 2) * 16) - 4
    let i = 0
    while (x < fw) {
      const hw = 16 + Math.floor(hash2(i, 1, 13) * 16)
      const hh = Math.round(town * (0.55 + hash2(i, 2, 13) * 0.35))
      if (hash2(i, 3, 13) > 0.3) {
        for (const win of paintHouse(g, x, ground, hw, hh, i + 20)) stageLights.push({ x: win.x - PAD, y: win.y, r: 7, color: '#ffd23f', a: 0.55 })
      }
      x += hw + 6 + Math.floor(hash2(i, 4, 13) * 24)
      if (hash2(i, 5, 13) > 0.4 && x - 4 < fw) {
        const col = ['#ff4fb8', '#3ff0ff', '#ffd23f'][i % 3]!
        const l = paintLamp(g, x - 4, ground, Math.round(town * 0.5), col)
        stageLights.push({ x: l.x - PAD, y: l.y, r: 16, color: col, a: 0.8 })
      }
      i++
    }
    paintGrass(g, 0, fw, ground, H, 6)
    const plaza = Math.round(ground + (H - ground) * 0.45)
    for (let y = plaza; y < H; y += 3) {
      for (let px = (y / 3) % 2 ? 0 : 3; px < fw; px += 6) {
        rect(g, DUSK.path, px, y, 5, 2)
        rect(g, DUSK.pathL, px, y, 5, 1)
      }
      rect(g, DUSK.pathD, 0, y + 2, fw, 1)
    }
    // Foreground shrine garden tendrils framing the view.
    for (const side of [0, fw - 1]) {
      const sign = side === 0 ? 1 : -1
      for (let y = Math.round(H * .12); y < ground; y++) {
        const vx = side + sign * (4 + Math.round(Math.sin(y * .045) * 3))
        rect(g, '#16383d', vx, y, 2, 1)
        if (y % 13 === 0) {
          rect(g, '#285c60', vx + sign * 2, y - 1, 4, 2)
          rect(g, pal.canopy, vx + sign * 3, y - 2, 2, 1)
        }
      }
    }
    for (let j = 0; j < Math.floor(fw / 18); j++) {
      const fx = Math.floor(hash2(j, 7, 98) * fw), fy = ground + 2 + Math.floor(hash2(j, 9, 98) * Math.max(3, H - ground - 7))
      rect(g, '#285c60', fx, fy - 4, 1, 5)
      bloom(g, fx - 3, fy - 9, 7, j % 3 ? pal.root : pal.canopy, 1)
      stageLights.push({ x: fx - PAD, y: fy - 6, r: 9, color: j % 3 ? pal.root : pal.canopy, a: .35 })
    }

    const sunLayer = makeCanvas(W, H)
    const sg = sunLayer.getContext('2d')!
    paintCustomSun(sg, sun.x, sun.y, sun.r, pal.sun, pal.sky[pal.sky.length - 2] ?? DUSK.sky5)
    sg.globalCompositeOperation = 'destination-out'
    sg.drawImage(front, -PAD, 0)
    sg.globalCompositeOperation = 'source-over'

    const sky = makeCanvas(W, H)
    ditherGradient(sky.getContext('2d')!, 0, 0, W, horizon + 6, pal.sky)
    return { sky, sunLayer, front, lights: stageLights }
  }

  function layout(w: number, h: number) {
    W = w; H = h
    ground = Math.round(h * (w < h ? 0.86 : 0.8))
    town = Math.max(16, Math.min(34, Math.round(h * 0.14)))
    horizon = ground - town
    farH = Math.max(10, Math.round(h * 0.09))
    starTop = horizon - farH - 2
    const sunR = Math.max(10, Math.min(30, Math.round(Math.min(w, h) * 0.12)))
    sun = { x: Math.round(w * (w < h ? 0.5 : 0.8)), y: horizon - Math.round(sunR * 0.3), r: sunR }
    layerCache.clear()
    // Pre-build Stage 0 immediately; later stages build lazily on first entry.
    layerCache.set(0, buildStageLayers(STAGES[0]!))
  }

  function layersFor(idx: number): StageLayers | null {
    if (W <= 0 || H <= 0) return null
    const st = stageAt(idx)
    let layers = layerCache.get(st.index)
    if (!layers) {
      layers = buildStageLayers(st)
      layerCache.set(st.index, layers)
    }
    return layers
  }

  function draw(
    stage: PixelStage,
    time: number,
    view: number,
    beat: number,
    flare: number,
    garden: number,
    stageIdx = 0,
    energy = 0,
    zone = false,
  ) {
    const g = stage.g
    const st = stageAt(stageIdx)
    const pal = st.palette
    const layers = layersFor(st.index)
    if (!layers) return
    const dt = lastDrawTime > 0 && time >= lastDrawTime ? Math.min(0.08, time - lastDrawTime) : 0
    lastDrawTime = time

    g.drawImage(layers.sky, 0, 0)
    drawStars(g, W, starTop, zone ? time * 0.25 : time, 1 + st.index * 0.18 + (zone ? 0.4 : 0), 17)
    stage.emit(0, 0, W, Math.max(0, starTop))

    // Luminous aurora ribbons across the upper sky from Stage 1+ (or full prism during Neon Zone!).
    if ((pal.aurora || zone) && starTop > 18) {
      const [cA, cB] = zone
        ? [PRISM_COLORS[Math.floor(time * 3) % 4]!, PRISM_COLORS[(Math.floor(time * 3) + 1) % 4]!]
        : pal.aurora!
      const bandTop = Math.round(starTop * 0.22)
      for (let x = 0; x < W; x += 2) {
        const wave = Math.sin(x * 0.045 + time * (zone ? 0.55 : 0.9)) * 5 + Math.cos(x * 0.025 - time * 0.6) * 3
        const y = Math.round(bandTop + wave)
        const h = 4 + Math.round((Math.sin(x * 0.09 + time * 1.4) + 1) * (2.5 + energy * 3 + flare * 3 + (zone ? 3.5 : 0)))
        g.globalAlpha = (zone ? 0.42 : 0.22) + energy * 0.15 + flare * 0.22
        rect(g, cA, x, y, 2, Math.max(2, Math.floor(h * 0.55)))
        rect(g, cB, x, y + Math.floor(h * 0.55), 2, Math.max(1, Math.floor(h * 0.45)))
      }
      g.globalAlpha = 1
      stage.emit(0, Math.max(0, bandTop - 8), W, Math.min(starTop, 30))
    }

    // Prism fireworks exploding in the dusk sky on Neon Zone cascades & All-Clears.
    if (skyFireworks.length > 0 && time > 0) {
      for (let i = skyFireworks.length - 1; i >= 0; i--) {
        const fw = skyFireworks[i]!
        fw.age += dt
        const t = fw.age - fw.delay
        if (t < 0) continue
        const p = t / fw.dur
        if (p >= 1) { skyFireworks.splice(i, 1); continue }
        const ease = 1 - Math.pow(1 - p, 2.6)
        const fade = Math.max(0, 1 - Math.pow(p, 1.5))
        const drop = p * p * 9
        stage.light(fw.x, fw.y + drop * 0.5, fw.radius * (0.9 + ease * 1.1), fw.colorA, fade * 0.72)
        for (let r = 0; r < fw.rays; r++) {
          const ang = fw.seed + (r / fw.rays) * Math.PI * 2
          const dist = fw.radius * ease * (r % 2 === 0 ? 1 : 0.62)
          const px = Math.round(fw.x + Math.cos(ang) * dist)
          const py = Math.round(fw.y + Math.sin(ang) * dist + drop)
          if (py >= 0 && py < horizon + 6 && px >= 0 && px < W) {
            g.globalAlpha = fade
            rect(g, r % 3 === 0 ? '#ffffff' : (r % 2 === 0 ? fw.colorA : fw.colorB), px, py, p < 0.35 ? 2 : 1, 1)
            stage.emit(px, py, 2, 1)
          }
        }
      }
      g.globalAlpha = 1
    }

    g.drawImage(layers.sunLayer, 0, 0)
    stage.emitImage(layers.sunLayer)

    // Expanding solar shock ring on line clears.
    if (flare > 0.06) {
      const ringR = Math.round(sun.r * (1.1 + (1 - flare) * 2.2))
      g.globalAlpha = flare * 0.65
      g.fillStyle = zone ? '#3ff0ff' : pal.pulse
      const segs = 28
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2
        const rx = Math.round(sun.x + Math.cos(ang) * ringR)
        const ry = Math.round(sun.y + Math.sin(ang) * ringR)
        if (ry < horizon + 4) g.fillRect(rx, ry, 2, 1)
      }
      g.globalAlpha = 1
    }

    const ox = -PAD + Math.round(-view * 3)
    g.drawImage(layers.front, ox, 0)
    stage.light(sun.x, sun.y, sun.r * (3.2 + flare * 0.8 + (zone ? 0.6 : 0)), zone ? '#3ff0ff' : pal.sunGlow, 0.55 + flare * 0.42)
    for (const L of layers.lights) stage.light(L.x + ox + PAD, L.y, L.r, L.color, L.a)

    // Rising bioluminescent fireflies / crystal motes — livelier as stages evolve, suspended during Zone.
    const moteCount = Math.min(26, 6 + st.index * 3 + Math.round(energy * 6) + (zone ? 6 : 0))
    const moteSpeedK = zone ? 0.22 : 1
    for (let i = 0; i < moteCount; i++) {
      const mx = Math.floor((hash2(i, 3, 211) * W + Math.sin(time * (0.6 + hash2(i, 4, 211)) + i) * 8 + W) % W)
      const speed = (5 + hash2(i, 5, 211) * (8 + st.index * 2)) * moteSpeedK
      const my = Math.floor((H - ((time * speed + hash2(i, 6, 211) * H) % Math.max(20, H - 8))))
      const blink = 0.45 + 0.55 * Math.sin(time * 3.5 + i * 2.1)
      g.globalAlpha = blink * (0.55 + energy * 0.35 + (zone ? 0.15 : 0))
      const col = zone ? PRISM_COLORS[i % PRISM_COLORS.length]! : (i % 3 === 0 ? '#ffffff' : pal.firefly)
      rect(g, col, mx, my, 1, 1)
    }
    g.globalAlpha = 1

    // Each harvested row plants a crystal flower back in the town garden (up to 40).
    const plants = Math.min(40, garden)
    for (let i = 0; i < plants; i++) {
      const side = i % 2, spread = Math.floor(i / 2)
      const x = Math.round(side ? W - 5 - spread * 2 : 5 + spread * 2)
      const base = H - 3 - Math.floor(hash2(i, 1, 124) * H * .1)
      const height = 7 + Math.floor(hash2(i, 2, 124) * H * .15)
      const color = zone ? PRISM_COLORS[i % PRISM_COLORS.length]! : (i % 3 === 0 ? '#ffd23f' : i % 3 === 1 ? pal.root : pal.canopy)
      for (let y = base; y > base - height; y--) {
        const bend = Math.round(Math.sin((base - y) * .14 + i) * 2)
        rect(g, '#285c60', x + bend, y)
        if ((base - y) % 8 === 3) rect(g, '#388c82', x + bend - 1, y, 3, 1)
      }
      const head = x + Math.round(Math.sin(height * .14 + i) * 2)
      bloom(g, head - 4, base - height - 4, 9, color, 1)
      stage.light(head, base - height, 10, color, .32 + flare * 0.15 + (zone ? 0.18 : 0))
    }

    if (beat > 0.05) {
      g.globalAlpha = Math.min(1, beat) * 0.78
      rect(g, zone ? '#ffd23f' : pal.pulse, 0, horizon + 5, W, beat > 0.65 ? 2 : 1)
      g.globalAlpha = 1
      stage.emit(0, horizon + 5, W, beat > 0.65 ? 2 : 1)
    }
  }

  return { layout, fireworks, draw }
}
