/**
 * High-resolution (2×, 32 px/tile) Tactile Cut-Paper Shadow-Box tileset, props and architectural painter.
 *
 * Every tile is baked once per `MapState.version` (`layerOf` in `side.ts`, zero per-frame cost!) at 32×32 px
 * (`T2 = 32`) with:
 *   - Layered craft-paper grain & subtle rag-paper fibre streaks across stone/brick/wood solid blocks
 *   - Crisp warm cream scissor-cut top/edge highlights (`#faf0dc`) + kraft cardboard thickness edges (`#3a2a1d`)
 *   - Masking-tape corner tabs fastening exposed cut-paper blocks & platform ends to the shadow-box
 *   - Soft shadow-box drop shadows cast onto empty background space behind solid ledges & walls
 *   - Corrugated cardboard (`bølgepapp`) fluted edge striping on one-way platforms (`¯`)
 *   - Kraft-cardboard ladder strips (`Ħ`) fastened with gleaming brass brads/staples
 *   - Pleated accordion-folded paper (`trekkspill-papir`) springs (`▲`) with neon phosphor rim accents
 *   - Cached 2× die-cut cardstock chests (`chestPic2x`) with warm cream cut rim & kraft base edge
 */
import type { MapDef, MapState, TileChar } from '../types'
import { TILE } from '../types'
import { ladderTop } from '../engine/side'
import { LADDER, PLATFORM, SPRING, TILE_INFO } from '../world/tiles'
import { hash2 } from './tiles'
import { makeCanvas, sprite } from './sheet'
import { cutoutCard2x, scale2x } from './sideActors'
import type { Ink } from './side'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement

/** Side-view hi-res pixel scale: 2 hi-res pixels per logical pixel (32 px per tile). */
export const SIDE_D = 2
export const T2 = TILE * SIDE_D

export type SideStyle = '1958' | '1986' | 'road' | '2086' | 'screen' | 'stage' | 'shrine'

export function sideStyleOf(def: Pick<MapDef, 'id' | 'era' | 'keyring'>): SideStyle {
  if (def.keyring === 'actthree') return 'stage'
  if (def.id === 'chase1986') return 'road'
  if (def.era === '1958') return '1958'
  if (def.era === '1986') return '1986'
  if (def.era === '2086') return '2086'
  if (def.era === 'screen') return 'screen'
  return 'shrine'
}

const r = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

function parseHex(h: string): [number, number, number] {
  const s = h.startsWith('#') ? h.slice(1) : h
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}

const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')

export function mixHex(a: string, b: string, t: number): string {
  const [r0, g0, b0] = parseHex(a)
  const [r1, g1, b1] = parseHex(b)
  return `#${toHex(r0 + (r1 - r0) * t)}${toHex(g0 + (g1 - g0) * t)}${toHex(b0 + (b1 - b0) * t)}`
}

/** The tiles drawn as a solid architectural block from the side. */
export const SIDE_BLOCKS: ReadonlySet<TileChar> = new Set<TileChar>(['#', '^', '%', 'Z', 'H', '[', 'q', 'R', 'T', 'I', 'b', 'B', SPRING])

const OUT = '#07040f'
const PAPER_CREAM = '#faf0dc'
const KRAFT_DARK = '#3a2a1d'
const KRAFT_MID = '#8c6947'
const KRAFT_LIGHT = '#c49f72'
const BRASS_HI = '#fff2a6'
const BRASS_MID = '#e2b245'
const BRASS_LO = '#7c5814'

/** Derived palette shades for 32×32 craft-paper stone, bevels, kraft edges and woodwork. */
interface Shades {
  faceHi: string
  faceLo: string
  deep: string
  topHi: string
  topLo: string
  woodHi: string
  woodLo: string
  creamLip: string
  kraftEdge: string
  kraftBody: string
  kraftHi: string
  ao: string
}

const shadeCache = new WeakMap<Ink, Shades>()
function shadesOf(ink: Ink): Shades {
  let s = shadeCache.get(ink)
  if (s) return s
  s = {
    faceHi: mixHex(ink.face, ink.top, 0.28),
    faceLo: mixHex(ink.face, ink.shade, 0.5),
    deep: mixHex(ink.shade, '#05030c', 0.58),
    topHi: mixHex(ink.top, ink.lip, 0.45),
    topLo: mixHex(ink.top, ink.shade, 0.45),
    woodHi: mixHex(ink.woodL, '#ffffff', 0.22),
    woodLo: mixHex(ink.wood, '#05030c', 0.48),
    creamLip: mixHex(PAPER_CREAM, ink.lip, 0.28),
    kraftEdge: mixHex(KRAFT_DARK, ink.shade, 0.32),
    kraftBody: mixHex(KRAFT_MID, ink.wood, 0.48),
    kraftHi: mixHex(KRAFT_LIGHT, ink.woodL, 0.45),
    ao: 'rgba(10, 6, 20, 0.38)',
  }
  shadeCache.set(ink, s)
  return s
}

/** Deterministic craft-paper pulp grain & tooth baked onto a 32×32 block face. */
function paintPaperGrain2x(g: G, tx: number, ty: number, px: number, py: number, w = T2, h = T2): void {
  const prev = g.globalAlpha
  // Fine horizontal & gently slanted wood-pulp paper fibres.
  for (let i = 0; i < 9; i++) {
    const fx = px + 1 + Math.floor(hash2(tx * 11 + i, ty * 7 + i, 101) * Math.max(1, w - 8))
    const fy = py + 1 + Math.floor(hash2(tx * 5 + i, ty * 13 + i, 102) * Math.max(1, h - 2))
    const flen = 3 + Math.floor(hash2(tx + i, ty + i * 3, 103) * 5)
    const light = (i & 1) === 0
    g.globalAlpha = prev * (light ? 0.11 : 0.13)
    r(g, light ? PAPER_CREAM : KRAFT_DARK, fx, fy, Math.min(flen, px + w - fx), 1)
  }
  // Micro-tooth rag speckles.
  g.globalAlpha = prev * 0.08
  for (let i = 0; i < 6; i++) {
    const sx = px + Math.floor(hash2(tx * 17 + i, ty, 104) * w)
    const sy = py + Math.floor(hash2(tx, ty * 19 + i, 105) * h)
    r(g, i % 2 ? PAPER_CREAM : '#1b1124', sx, sy, 1, 1)
  }
  g.globalAlpha = prev
}

/** Small translucent angled masking-tape tab pinning a cut-paper corner onto the shadow-box. */
function paintMaskingTape2x(g: G, x: number, y: number, side: 'left' | 'right', style: SideStyle): void {
  const prev = g.globalAlpha
  // In monochrome 1958 keep tape warm bone-grey; otherwise natural cream masking tape.
  const tape = style === '1958' ? '#dcd5c2' : '#f4e6c2'
  const edge = style === '1958' ? '#8b8987' : '#c8b384'
  const dir = side === 'left' ? 1 : -1
  g.globalAlpha = prev * 0.72
  for (let i = 0; i < 6; i++) {
    const lx = x + (side === 'left' ? i : -i - 2)
    const ly = y + Math.floor(i * 0.5)
    r(g, edge, lx, ly - 1, 3, 1)
    r(g, tape, lx, ly, 3, 3)
    // Serrated pinking-shear tape edge highlight on first & last step.
    if (i === 0 || i === 5) r(g, PAPER_CREAM, lx + (dir > 0 ? 0 : 2), ly + 1, 1, 1)
  }
  g.globalAlpha = prev * 0.25
  r(g, KRAFT_DARK, side === 'left' ? x + 1 : x - 7, y + 4, 6, 1)
  g.globalAlpha = prev
}

/** Soft shadow-box drop shadow cast onto empty background space from adjacent solid tiles. */
function paintBackdropDropShadow2x(
  g: G,
  solidAt: (x: number, y: number) => boolean,
  tx: number,
  ty: number,
  px: number,
  py: number,
): void {
  const left = solidAt(tx - 1, ty)
  const top = solidAt(tx, ty - 1)
  const diag = solidAt(tx - 1, ty - 1)
  if (!left && !top && !diag) return
  if (top) {
    r(g, 'rgba(8, 5, 18, 0.30)', px, py, T2, 4)
    r(g, 'rgba(8, 5, 18, 0.14)', px, py + 4, T2, 3)
  }
  if (left) {
    const startY = top ? 4 : 0
    r(g, 'rgba(8, 5, 18, 0.28)', px, py + startY, 4, T2 - startY)
    r(g, 'rgba(8, 5, 18, 0.13)', px + 4, py + (top ? 7 : 0), 3, T2 - (top ? 7 : 0))
  }
  if (diag && !left && !top) {
    r(g, 'rgba(8, 5, 18, 0.22)', px, py, 4, 4)
    r(g, 'rgba(8, 5, 18, 0.10)', px, py + 4, 4, 2)
    r(g, 'rgba(8, 5, 18, 0.10)', px + 4, py, 2, 4)
  }
}

// ---------------------------------------------------------------------------
// Hi-res 32×32 tactile paper tile primitives
// ---------------------------------------------------------------------------

/**
 * A 32×32 one-way platform (`¯`): layered corrugated cardboard (`bølgepapp`) shelf with crisp cream
 * scissor-cut top edge, fluted side corrugation channels, brass brads, masking-tape end tabs, folded
 * cardboard brackets, and soft underside shadow-box drop shadow.
 */
export function paintPlatform2x(g: G, ink: Ink, px: number, py: number, first: boolean, last: boolean, style: SideStyle = 'shrine'): void {
  const sh = shadesOf(ink)
  const beamH = 11
  // Crisp outer silhouette and soft cast shadow onto the backdrop below.
  r(g, OUT, px, py, T2, beamH + 2)
  r(g, 'rgba(8, 5, 18, 0.34)', px + (first ? 2 : 0), py + beamH + 2, T2 - (first ? 2 : 0), 3)
  r(g, 'rgba(8, 5, 18, 0.14)', px + (first ? 4 : 0), py + beamH + 5, T2 - (first ? 4 : 0), 2)

  // Warm cream scissor-cut top rim + lit walking surface.
  r(g, sh.creamLip, px, py, T2, 1)
  r(g, ink.lip, px, py + 1, T2, 2)
  r(g, sh.topHi, px, py + 3, T2, 1)

  // Upper kraft cardboard liner.
  r(g, sh.kraftHi, px, py + 4, T2, 1)
  // Corrugated cardboard (`bølgepapp`) fluted core: alternating hollow dark cavities & curved kraft ribs!
  r(g, sh.kraftEdge, px, py + 5, T2, 4)
  for (let fx = 1; fx < T2 - 1; fx += 4) {
    r(g, sh.kraftBody, px + fx, py + 5, 2, 4)
    r(g, sh.kraftHi, px + fx, py + 5, 1, 2)
    r(g, OUT, px + fx + 2, py + 6, 1, 2)
  }
  // Lower kraft cardboard liner & dark edge thickness.
  r(g, sh.kraftBody, px, py + 9, T2, 1)
  r(g, sh.kraftEdge, px, py + 10, T2, 1)

  // Tiny brass brad fasteners along the corrugated fascia.
  for (const rx of [6, 24]) {
    r(g, OUT, px + rx, py + 6, 3, 3)
    r(g, BRASS_MID, px + rx + 1, py + 7, 1, 1)
    r(g, BRASS_HI, px + rx, py + 6, 1, 1)
  }

  // Folded cardboard end caps, triangular corbel brackets, and masking-tape tabs.
  if (first) {
    r(g, OUT, px, py, 2, beamH + 2)
    r(g, sh.creamLip, px + 1, py + 1, 1, beamH)
    r(g, sh.kraftHi, px + 2, py + 2, 2, beamH - 2)
    // Folded cardboard triangular gusset bracket.
    r(g, OUT, px + 2, py + beamH + 1, 6, 7)
    r(g, sh.kraftEdge, px + 3, py + beamH + 1, 4, 6)
    r(g, sh.kraftBody, px + 3, py + beamH + 1, 2, 5)
    r(g, sh.creamLip, px + 3, py + beamH + 1, 1, 4)
    r(g, OUT, px + 7, py + beamH + 1, 5, 4)
    r(g, sh.kraftBody, px + 7, py + beamH + 1, 4, 2)
    paintMaskingTape2x(g, px + 2, py + 1, 'left', style)
  }
  if (last) {
    r(g, OUT, px + T2 - 2, py, 2, beamH + 2)
    r(g, sh.kraftEdge, px + T2 - 4, py + 2, 2, beamH - 2)
    r(g, OUT, px + T2 - 8, py + beamH + 1, 6, 7)
    r(g, sh.kraftEdge, px + T2 - 7, py + beamH + 1, 4, 6)
    r(g, sh.kraftBody, px + T2 - 5, py + beamH + 1, 2, 5)
    r(g, OUT, px + T2 - 12, py + beamH + 1, 5, 4)
    r(g, sh.kraftBody, px + T2 - 11, py + beamH + 1, 4, 2)
    paintMaskingTape2x(g, px + T2 - 2, py + 1, 'right', style)
  }
}

/** A recessed architectural cut-paper doorway or stair portal (32×36 hi-res px, rising 5 px above its tile). */
export function paintDoorway2x(g: G, ink: Ink, px: number, py: number, style: SideStyle = 'shrine'): void {
  const sh = shadesOf(ink)
  const top = py - 5
  const h = T2 + 5
  // Outer shadow + layered cut-paper architrave frame.
  r(g, OUT, px + 1, top - 1, T2 - 2, h + 1)
  r(g, ink.top, px + 2, top, T2 - 4, h)
  // Crisp warm cream scissor-cut lintel highlight + kraft right thickness shadow.
  r(g, sh.creamLip, px + 2, top, T2 - 4, 1)
  r(g, ink.lip, px + 2, top + 1, T2 - 4, 1)
  r(g, sh.topHi, px + 3, top + 2, T2 - 6, 2)
  r(g, sh.creamLip, px + 2, top + 2, 1, h - 2)
  r(g, sh.topLo, px + 3, top + 4, 2, h - 4)
  r(g, sh.kraftEdge, px + T2 - 4, top + 2, 2, h - 2)
  // Stepped keystone ornament fastened with twin tiny brass brads.
  r(g, sh.creamLip, px + 13, top - 1, 6, 1)
  r(g, ink.lip, px + 13, top, 6, 2)
  r(g, sh.topHi, px + 14, top + 2, 4, 2)
  r(g, BRASS_MID, px + 12, top + 1, 1, 1)
  r(g, BRASS_MID, px + 19, top + 1, 1, 1)
  // Inner recessed passage cavity.
  r(g, OUT, px + 6, py - 1, T2 - 12, T2 + 1)
  r(g, '#05030b', px + 7, py, T2 - 14, T2)
  // Subtle depth gradient + faint interior phosphor spill so doorways read as real passages.
  const glow = style === '1958' ? 'rgba(220,213,194,0.16)' : style === '2086' ? 'rgba(182,242,60,0.14)' : style === 'stage' ? 'rgba(220,214,238,0.16)' : 'rgba(250,240,220,0.16)'
  r(g, glow, px + 8, py + 2, 2, T2 - 4)
  r(g, glow, px + 8, py + T2 - 4, T2 - 16, 4)
  // Inner folded step lines.
  r(g, 'rgba(250,240,220,0.08)', px + 9, py + 4, T2 - 18, 2)
  r(g, 'rgba(250,240,220,0.05)', px + 9, py + 12, T2 - 18, 2)
  r(g, 'rgba(250,240,220,0.05)', px + 9, py + 20, T2 - 18, 2)
  // Threshold sill at floor level.
  r(g, ink.top, px + 5, py + T2 - 2, T2 - 10, 2)
  r(g, sh.creamLip, px + 6, py + T2 - 2, T2 - 12, 1)
}

/**
 * Pleated accordion-folded paper (`trekkspill-papir`) spring pad (`▲`) with neon phosphor rim accents,
 * flush with the floor (`downLogical` in logical px, scaled ×2).
 */
export function paintSpring2x(g: G, ink: Ink, px: number, py: number, downLogical: number): void {
  const sh = shadesOf(ink)
  const down = Math.round(downLogical * SIDE_D)
  const neon = ink.lip
  const neonHi = mixHex(neon, '#ffffff', 0.6)
  const pleatLit = PAPER_CREAM
  const pleatMid = '#dfd0b2'
  const pleatShade = '#8c7256'
  const pleatCrease = KRAFT_DARK

  // Dark recessed cardboard well with kraft sidewalls.
  r(g, OUT, px + 1, py, T2 - 2, T2 - 1)
  r(g, '#090714', px + 3, py + 2, T2 - 6, T2 - 4)
  r(g, sh.kraftEdge, px + 3, py + 2, 2, T2 - 4)
  r(g, sh.deep, px + T2 - 5, py + 2, 2, T2 - 4)

  // Kraft cardboard anchor plate at the bottom of the well.
  r(g, pleatCrease, px + 5, py + 25, T2 - 10, 4)
  r(g, sh.kraftBody, px + 6, py + 25, T2 - 12, 2)
  r(g, BRASS_MID, px + 7, py + 26, 2, 1)
  r(g, BRASS_MID, px + 23, py + 26, 2, 1)

  // Zig-zag accordion-folded paper pleats (`trekkspill-papir`) between base and top launch card.
  const topY = 7 + down
  const botY = 25
  const folds = 3
  const span = Math.max(4, botY - topY)
  const foldH = span / folds
  const bandH = down > 4 ? 2 : 3
  for (let k = 0; k < folds; k++) {
    const y0 = topY + k * foldH
    const yMid = y0 + foldH * 0.5
    const y1 = y0 + foldH
    // Back receding pleat (\ slope, shaded underside kraft fold).
    for (let i = 0; i < 16; i++) {
      const f = i / 15
      const sx = px + 7 + i
      const sy = Math.round(y0 + f * (yMid - y0))
      r(g, pleatCrease, sx, sy - 1, 2, bandH + 1)
      r(g, pleatShade, sx, sy, 2, bandH - 1)
    }
    // Front lit pleat (/ slope, crisp cream cardstock fold with phosphor rim tips!).
    for (let i = 0; i < 16; i++) {
      const f = i / 15
      const sx = px + 23 - i
      const sy = Math.round(yMid + f * (y1 - yMid))
      r(g, OUT, sx, sy - 1, 2, bandH + 2)
      r(g, pleatMid, sx, sy, 2, bandH)
      r(g, pleatLit, sx, sy, 2, 1)
    }
    // Sharp outer accordion crease tips glowing faintly with neon phosphor bounce.
    r(g, neon, px + 23, Math.round(yMid), 2, 2)
    r(g, neonHi, px + 24, Math.round(yMid), 1, 1)
    r(g, neon, px + 6, Math.round(y1) - 1, 2, 2)
  }

  // Die-cut cardstock launch plate at top with crisp cream scissor rim + glowing neon phosphor strip!
  r(g, OUT, px, py + down, T2, 7)
  r(g, PAPER_CREAM, px + 1, py + down + 1, T2 - 2, 1)
  r(g, neon, px + 1, py + down + 2, T2 - 2, 2)
  r(g, sh.kraftBody, px + 2, py + down + 4, T2 - 4, 1)
  r(g, pleatCrease, px + 2, py + down + 5, T2 - 4, 1)
  // Corner brass brads pinning launch pad to the top pleat.
  for (const rx of [4, 26]) {
    r(g, OUT, px + rx, py + down + 3, 2, 2)
    r(g, BRASS_HI, px + rx, py + down + 3, 1, 1)
  }
  // Glowing neon upward chevron on the launch pad.
  r(g, '#ffffff', px + 15, py + down + 1, 2, 1)
  r(g, neonHi, px + 14, py + down + 2, 4, 1)
}

/** A 32×32 cracked breakable cut-paper slab (`%` or `R`): weathered cardstock block split by jagged tears. */
function paintCracks2x(g: G, ink: Ink, px: number, py: number, mirror: boolean, openTop: boolean): void {
  const sh = shadesOf(ink)
  const topY = openTop ? 7 : 0
  const slab = mixHex(ink.face, ink.top, 0.28)
  const slabHi = mixHex(ink.top, ink.lip, 0.3)
  r(g, sh.deep, px, py + topY, T2, T2 - topY)
  r(g, slab, px + 2, py + topY + 1, T2 - 4, T2 - topY - 3)
  r(g, sh.creamLip, px + 2, py + topY + 1, T2 - 4, 1)
  r(g, slabHi, px + 2, py + topY + 2, 1, T2 - topY - 5)
  r(g, sh.kraftEdge, px + 2, py + T2 - 3, T2 - 4, 2)
  // Subtle masonry joints inside the slab.
  r(g, ink.mortar, px + 3, py + 17, T2 - 6, 1)
  r(g, ink.mortar, px + (mirror ? 20 : 11), py + topY + 2, 1, 14 - topY)
  r(g, ink.mortar, px + (mirror ? 10 : 21), py + 18, 1, 11)
  // Deep multi-branch jagged paper-tear fissures with bright cream torn-core edge!
  const lines: ReadonlyArray<{ w: number; pts: ReadonlyArray<readonly [number, number]> }> = [
    { w: 3, pts: [[14, 0], [10, 7], [18, 15], [12, 23], [16, 31]] },
    { w: 2, pts: [[18, 15], [26, 19], [29, 22]] },
    { w: 2, pts: [[10, 7], [4, 10], [2, 13]] },
    { w: 1, pts: [[12, 23], [6, 26]] },
  ]
  for (const line of lines) {
    for (let k = 1; k < line.pts.length; k++) {
      const [x0, y0] = line.pts[k - 1]!
      const [x1, y1] = line.pts[k]!
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
      for (let i = 0; i <= n; i++) {
        const lx = Math.round(x0 + ((x1 - x0) * i) / n)
        const ly = Math.round(y0 + ((y1 - y0) * i) / n)
        const x = px + (mirror ? T2 - lx - line.w : lx)
        const y = py + ly
        r(g, PAPER_CREAM, x + (mirror ? -1 : line.w), y, 1, 1)
        r(g, '#05030c', x, y, line.w, 2)
      }
    }
  }
  // Torn V-notch in the top lip where the main fissure breaks through the floor surface.
  if (openTop) {
    const notch = px + (mirror ? 14 : 13)
    r(g, '#05030c', notch, py, 5, 4)
    r(g, '#05030c', notch + 1, py + 4, 3, 3)
    r(g, PAPER_CREAM, notch - 2, py, 2, 2)
    r(g, PAPER_CREAM, notch + 5, py, 2, 2)
  }
}

/** Paints one 32×32 solid block tile with layered craft-paper grain, scissor-cut edges, kraft thickness & tape tabs. */
function paintBlock2x(g: G, ink: Ink, style: SideStyle, at: (x: number, y: number) => TileChar, tx: number, ty: number, px: number, py: number): void {
  const sh = shadesOf(ink)
  const open = (x: number, y: number) => !SIDE_BLOCKS.has(at(x, y))
  const openT = open(tx, ty - 1)
  const openB = open(tx, ty + 1)
  const openL = open(tx - 1, ty)
  const openR = open(tx + 1, ty)

  // Base wall face fill.
  r(g, ink.face, px, py, T2, T2)

  if (style === 'screen') {
    // Drafted studio screen paper cards: subtle architectural panels & drafting hairlines.
    r(g, sh.faceLo, px, py, T2, T2)
    r(g, ink.face, px + 1, py + 1, T2 - 2, T2 - 2)
    for (let row = 0; row < 2; row++) {
      const by = py + row * 16
      r(g, ink.mortar, px, by + 15, T2, 1)
      const split = ((tx + ty + row) & 1) ? 10 : 22
      r(g, ink.mortar, px + split, by, 1, 15)
      r(g, sh.faceHi, px + split + 1, by + 1, 1, 13)
    }
  } else {
    // Four staggered ashlar cut-paper stone courses (8 px tall each) with per-card tone & bevel.
    for (let row = 0; row < 4; row++) {
      const by = py + row * 8
      const shift = ((tx * 3 + ty * 2 + row) % 2) ? 10 : 22
      const hA = hash2(tx * 2, ty * 4 + row, 41)
      const hB = hash2(tx * 2 + 1, ty * 4 + row, 41)
      if (hA > 0.62) r(g, sh.faceHi, px, by + 1, shift, 6)
      else if (hA < 0.28) r(g, sh.faceLo, px, by + 1, shift, 6)
      if (hB > 0.62) r(g, sh.faceHi, px + shift + 1, by + 1, T2 - shift - 1, 6)
      else if (hB < 0.28) r(g, sh.faceLo, px + shift + 1, by + 1, T2 - shift - 1, 6)
      // Mortar bed & vertical joint + subtle top-edge cardstock bevel.
      r(g, sh.faceHi, px + 1, by + 1, shift - 2, 1)
      r(g, sh.faceHi, px + shift + 2, by + 1, T2 - shift - 3, 1)
      r(g, ink.mortar, px, by + 7, T2, 1)
      r(g, ink.mortar, px + shift, by, 1, 7)
      // Fine weathered speckle.
      if (hash2(tx, ty * 7 + row, 47) > 0.68) {
        const sx = px + 3 + Math.floor(hash2(tx, ty * 5 + row, 48) * 24)
        r(g, sh.deep, sx, by + 3, 2, 1)
        r(g, sh.faceHi, sx, by + 4, 2, 1)
      }
    }
  }

  // Tactile layered craft-paper fibre grain baked onto the block face.
  paintPaperGrain2x(g, tx, ty, px, py)

  // Exposed side wall trim: crisp cream scissor-cut edge on left, kraft thickness edge on right.
  if (openL) {
    r(g, OUT, px, py, 1, T2)
    r(g, sh.creamLip, px + 1, py, 1, T2)
    r(g, ink.top, px + 2, py, 1, T2)
    r(g, ink.shade, px + 3, py, 2, T2)
  }
  if (openR) {
    r(g, OUT, px + T2 - 1, py, 1, T2)
    r(g, sh.kraftEdge, px + T2 - 3, py, 2, T2)
    r(g, ink.shade, px + T2 - 5, py, 2, T2)
  }

  // Exposed ceiling soffit (kraft thickness edge + underside overhang shadow + 2086 hanging paper vines).
  if (openB) {
    r(g, ink.shade, px, py + T2 - 7, T2, 3)
    r(g, sh.kraftEdge, px, py + T2 - 4, T2, 3)
    r(g, OUT, px, py + T2 - 1, T2, 1)
    if (style === '2086' && hash2(tx, ty, 66) > 0.45) {
      const vx = px + 4 + Math.floor(hash2(tx, ty, 67) * 20)
      const len = 3 + Math.floor(hash2(tx, ty, 68) * 5)
      r(g, '#3d5a1c', vx, py + T2 - 3, 2, len)
      r(g, '#6c9a2a', vx, py + T2 - 2, 1, len - 1)
    }
  }

  // Exposed walkable top surface (8 px layered cut-paper cap with crisp cream scissor-cut highlight!).
  if (openT) {
    if (style === 'road') {
      r(g, sh.creamLip, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, ink.top, px, py + 2, T2, 3)
      r(g, '#222b3e', px, py + 5, T2, 4)
      r(g, '#141b2c', px, py + 9, T2, 2)
    } else if (style === '2086') {
      r(g, sh.creamLip, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, ink.top, px, py + 2, T2, 4)
      r(g, '#3b5c1a', px, py + 6, T2, 2)
      for (let i = 0; i < 4; i++) {
        const drop = 2 + Math.floor(hash2(tx * 5 + i, ty, 61) * 5)
        const mx = px + i * 8 + 1
        r(g, '#3b5c1a', mx, py + 6, 5, drop)
        r(g, ink.top, mx + 1, py + 5, 3, Math.max(1, drop - 1))
        if (drop >= 5) r(g, ink.lip, mx + 2, py + 4, 1, 2)
      }
      r(g, sh.ao, px, py + 8, T2, 2)
    } else if (style === 'stage') {
      r(g, sh.creamLip, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, sh.topHi, px, py + 2, T2, 2)
      r(g, ink.top, px, py + 4, T2, 3)
      r(g, sh.kraftEdge, px, py + 7, T2, 2)
      r(g, sh.ao, px, py + 9, T2, 2)
      r(g, sh.deep, px + 15, py + 2, 1, 5)
      r(g, BRASS_HI, px + 4, py + 4, 1, 1)
      r(g, BRASS_HI, px + 26, py + 4, 1, 1)
    } else if (style === '1958') {
      r(g, PAPER_CREAM, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, sh.topHi, px, py + 2, T2, 3)
      r(g, ink.top, px, py + 5, T2, 2)
      r(g, sh.deep, px, py + 7, T2, 2)
      r(g, sh.ao, px, py + 9, T2, 2)
      r(g, ink.shade, px + 16, py + 1, 1, 6)
      r(g, ink.lip, px + 17, py + 1, 1, 4)
    } else if (style === 'screen') {
      r(g, sh.creamLip, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, ink.top, px, py + 2, T2, 4)
      r(g, sh.kraftEdge, px, py + 6, T2, 2)
      for (let i = 4; i < T2; i += 8) r(g, sh.deep, px + i, py + 2, 1, i === 12 || i === 28 ? 3 : 2)
    } else {
      r(g, sh.creamLip, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, sh.topHi, px, py + 2, T2, 2)
      r(g, ink.top, px, py + 4, T2, 3)
      r(g, sh.kraftEdge, px, py + 7, T2, 2)
      r(g, sh.ao, px, py + 9, T2, 2)
    }
    // Corner ambient occlusion where an exposed floor meets a rising adjacent wall.
    if (!openL && !open(tx - 1, ty - 1)) r(g, sh.ao, px, py, 6, 8)
    if (!openR && !open(tx + 1, ty - 1)) r(g, sh.ao, px + T2 - 6, py, 6, 8)

    // Handcrafted masking-tape tabs pinning exposed outer corners of cut-paper blocks!
    if (openL && hash2(tx, ty, 111) > 0.35) paintMaskingTape2x(g, px + 1, py + 2, 'left', style)
    if (openR && hash2(tx, ty, 112) > 0.35) paintMaskingTape2x(g, px + T2 - 1, py + 2, 'right', style)
  }
}

/** Paints one tile of a side map onto the 2× (32 px/tile) static tile layer. */
export function paintTile2x(g: G, ink: Ink, style: SideStyle, m: MapState, tx: number, ty: number, veiled: ReadonlySet<number>): void {
  const at = (x: number, y: number): TileChar => (x < 0 || y < 0 || x >= m.w || y >= m.h ? '#' : veiled.has(y * m.w + x) ? '.' : m.tiles[y * m.w + x]!)
  const solidAt = (x: number, y: number): boolean => {
    const ch = at(x, y)
    if (!SIDE_BLOCKS.has(ch)) return false
    if (style === 'road' && y === 20 && x > 0 && x < m.w - 1 && ch === '#') return false
    return true
  }
  const t = at(tx, ty)
  const px = tx * T2
  const py = ty * T2
  const sh = shadesOf(ink)

  if (SIDE_BLOCKS.has(t)) {
    // On THE ROAD (`chase1986`), the 3-wide runs of `#` on row 20 are parked station wagons painted live over the parallax sky.
    if (style === 'road' && ty === 20 && tx > 0 && tx < m.w - 1 && t === '#') return
    paintBlock2x(g, ink, style, at, tx, ty, px, py)
    if (t === '%' || t === 'R') paintCracks2x(g, ink, px, py, tx % 2 === 1, !SIDE_BLOCKS.has(at(tx, ty - 1)))
    if (t === SPRING) paintSpring2x(g, ink, px, py, 0)
    return
  }

  // Soft shadow-box drop shadows cast onto empty background space from neighboring solid blocks.
  paintBackdropDropShadow2x(g, solidAt, tx, ty, px, py)

  if (t === PLATFORM) {
    paintPlatform2x(g, ink, px, py, at(tx - 1, ty) !== PLATFORM, at(tx + 1, ty) !== PLATFORM, style)
    return
  }
  if (t === LADDER) {
    // Soft shadow-box drop shadow behind cardboard ladder strips.
    r(g, 'rgba(8, 5, 18, 0.34)', px + 9, py, 4, T2)
    r(g, 'rgba(8, 5, 18, 0.34)', px + 25, py, 4, T2)
    // Kraft-cardboard rungs every 8 hi-res px (4 rungs per tile) with cream scissor-cut top rim.
    for (let y = 3; y < T2; y += 8) {
      r(g, OUT, px + 9, py + y - 1, 14, 5)
      r(g, sh.creamLip, px + 10, py + y, 12, 1)
      r(g, sh.kraftHi, px + 10, py + y + 1, 12, 1)
      r(g, sh.kraftBody, px + 10, py + y + 2, 12, 1)
      r(g, sh.kraftEdge, px + 10, py + y + 3, 12, 1)
    }
    // Kraft-cardboard side strips with crisp cream left edge & dark kraft right thickness.
    for (const rx of [6, 22]) {
      r(g, OUT, px + rx - 1, py, 6, T2)
      r(g, sh.creamLip, px + rx, py, 1, T2)
      r(g, sh.kraftHi, px + rx + 1, py, 1, T2)
      r(g, sh.kraftBody, px + rx + 2, py, 1, T2)
      r(g, sh.kraftEdge, px + rx + 3, py, 1, T2)
    }
    // Tiny gleaming brass brads / staples fastening each rung to both cardboard rails!
    for (let y = 3; y < T2; y += 8) {
      for (const rx of [7, 23]) {
        r(g, BRASS_LO, px + rx, py + y + 1, 2, 2)
        r(g, BRASS_MID, px + rx, py + y + 1, 1, 2)
        r(g, BRASS_HI, px + rx, py + y + 1, 1, 1)
      }
    }
    // Top landing bar & rising folded cardboard grab-rails with brass brads.
    if (ladderTop(at, (x, y) => TILE_INFO[at(x, y)].solid, tx, ty)) {
      r(g, OUT, px, py, T2, 5)
      r(g, sh.creamLip, px, py, T2, 1)
      r(g, ink.lip, px, py + 1, T2, 1)
      r(g, sh.kraftHi, px, py + 2, T2, 2)
      for (const rx of [6, 22]) {
        r(g, OUT, px + rx - 1, py - 9, 6, 9)
        r(g, sh.creamLip, px + rx, py - 8, 1, 8)
        r(g, sh.kraftBody, px + rx + 1, py - 8, 2, 8)
        r(g, sh.kraftEdge, px + rx + 3, py - 8, 1, 8)
        r(g, BRASS_HI, px + rx + 1, py - 6, 2, 1)
        r(g, BRASS_MID, px + rx + 1, py - 5, 2, 1)
      }
    }
    return
  }
  if (t === 'L' || t === 'K') {
    const big = t === 'K'
    const body = big ? '#7a2564' : '#6c492d'
    const hi = big ? '#e855c4' : '#c99756'
    const lo = big ? '#4a143e' : '#3e2715'
    r(g, OUT, px + 3, py, T2 - 6, T2)
    r(g, body, px + 5, py, T2 - 10, T2)
    // Cream scissor-cut left edge & kraft right thickness on locked doors.
    r(g, sh.creamLip, px + 4, py, 1, T2)
    r(g, hi, px + 6, py, 2, T2)
    r(g, lo, px + 15, py, 2, T2)
    r(g, sh.kraftEdge, px + T2 - 6, py, 2, T2)
    // Forged iron cross-bands with brass brads.
    for (const by of [3, 25]) {
      r(g, OUT, px + 4, py + by - 1, T2 - 8, 6)
      r(g, '#7c76aa', px + 5, py + by, T2 - 10, 4)
      r(g, '#b8b2e2', px + 5, py + by, T2 - 10, 1)
      r(g, '#4a466e', px + 5, py + by + 3, T2 - 10, 1)
      r(g, BRASS_HI, px + 8, py + by + 1, 1, 1)
      r(g, BRASS_HI, px + T2 - 9, py + by + 1, 1, 1)
    }
    // Gleaming golden padlock on the lowest tile of the door run.
    if (at(tx, ty + 1) !== t) {
      r(g, OUT, px + 9, py + 7, 14, 15)
      r(g, '#d69718', px + 11, py + 9, 10, 11)
      r(g, '#ffd23f', px + 11, py + 9, 9, 8)
      r(g, '#fff6a6', px + 12, py + 10, 4, 2)
      r(g, OUT, px + 14, py + 11, 4, 4)
      r(g, OUT, px + 15, py + 15, 2, 4)
    }
    return
  }
  if (t === 'X') {
    for (const rx of [4, 14, 24]) {
      r(g, OUT, px + rx - 1, py, 6, T2)
      r(g, '#6a6596', px + rx, py, 4, T2)
      r(g, '#b0aad8', px + rx + 1, py, 1, T2)
    }
    r(g, OUT, px, py + 6, T2, 6)
    r(g, '#7e78ae', px, py + 7, T2, 4)
    r(g, '#b8b2e2', px, py + 7, T2, 1)
    return
  }
  if (t === 'x') {
    // 4 sharp 3D-shaded cut-paper / foil spikes per tile.
    for (let k = 0; k < 4; k++) {
      const sx = px + k * 8
      r(g, OUT, sx, py + 24, 8, 8)
      r(g, OUT, sx + 1, py + 20, 6, 4)
      r(g, OUT, sx + 2, py + 17, 4, 3)
      r(g, '#6f6aa0', sx + 1, py + 24, 6, 8)
      r(g, '#9690c4', sx + 2, py + 20, 4, 12)
      r(g, PAPER_CREAM, sx + 2, py + 18, 2, 10)
      r(g, '#ffffff', sx + 3, py + 18, 1, 3)
    }
    return
  }
  if (t === 'D' || t === '>') {
    paintDoorway2x(g, ink, px, py, style)
    return
  }
  if (t === 'S') {
    // Die-cut kraft-cardboard notice sign on folded post with cream scissor rim & brass pins.
    r(g, 'rgba(8, 5, 18, 0.35)', px + 10, py + T2 - 2, 12, 2)
    r(g, OUT, px + 13, py + 18, 6, 14)
    r(g, sh.kraftEdge, px + 14, py + 18, 4, 14)
    r(g, sh.kraftBody, px + 15, py + 18, 2, 13)
    r(g, OUT, px + 2, py + 2, 28, 19)
    r(g, PAPER_CREAM, px + 3, py + 3, 26, 17)
    r(g, sh.kraftBody, px + 4, py + 4, 24, 15)
    r(g, sh.kraftHi, px + 5, py + 5, 22, 13)
    r(g, sh.woodHi, px + 5, py + 5, 22, 2)
    r(g, sh.kraftEdge, px + 5, py + 16, 22, 2)
    for (const [nx, ny] of [[6, 6], [25, 6], [6, 16], [25, 16]] as const) r(g, BRASS_HI, px + nx, py + ny, 1, 1)
    r(g, OUT, px + 8, py + 9, 16, 2)
    r(g, OUT, px + 8, py + 13, 11, 2)
    return
  }
  if (t === 't') {
    // Wrought-iron sconce & kraft-wrapped torch handle (flame drawn live!).
    r(g, OUT, px + 13, py + 14, 6, 14)
    r(g, sh.kraftEdge, px + 14, py + 15, 4, 12)
    r(g, sh.kraftBody, px + 15, py + 15, 2, 11)
    r(g, OUT, px + 9, py + 12, 14, 6)
    r(g, '#5e5a7c', px + 10, py + 13, 12, 4)
    r(g, sh.creamLip, px + 11, py + 13, 10, 1)
    return
  }
  if (t === 'o' || t === 'r') {
    const card = cutoutCard2x(scale2x(sprite(t === 'o' ? 'pot' : 'rock')), { border: 1, pad: 2 })
    g.drawImage(card.c, Math.round(px + T2 / 2 - card.ax), Math.round(py + T2 - card.ay))
    return
  }
  if (t !== '$' && TILE_INFO[t].solid) {
    r(g, ink.shade, px, py, T2, T2)
    r(g, ink.top, px, py, T2, 4)
    r(g, sh.creamLip, px, py, T2, 1)
    r(g, ink.lip, px, py + 1, T2, 1)
  }
}

// ---------------------------------------------------------------------------
// Cached 2× die-cut cardstock treasure chests (regular + ornate big chest)
// ---------------------------------------------------------------------------

const chestCache = new Map<string, Canvas>()

/** Rich 2× die-cut cardstock treasure chest canvas (regular 34×30 px, big 42×34 px) with warm cream scissor border. */
export function chestPic2x(big: boolean, open: boolean): Canvas {
  const key = `${big ? 'B' : 'S'}:${open ? 'O' : 'C'}`
  const hit = chestCache.get(key)
  if (hit) return hit
  const w = big ? 38 : 30
  const h = big ? 30 : 26
  const raw = makeCanvas(w, h)
  const g = raw.getContext('2d')!
  const body = big ? '#6b2c91' : '#8f5222'
  const bodyHi = big ? '#9f4ce0' : '#c77c36'
  const bodyLo = big ? '#3e1658' : '#572d10'
  const trim = '#d89b1e'
  const trimHi = '#ffd84d'
  const trimSpec = '#fff8b8'
  const trimLo = '#8a5908'

  // Outer silhouette.
  r(g, OUT, 1, open ? 2 : 4, w - 2, h - (open ? 2 : 4))
  if (open) {
    r(g, OUT, 2, 0, w - 4, 11)
    r(g, bodyLo, 3, 2, w - 6, 8)
    r(g, trim, 3, 1, w - 6, 2)
    r(g, trimHi, 4, 1, w - 8, 1)
    r(g, '#160d24', 4, 9, w - 8, 6)
    r(g, '#291a42', 5, 10, w - 10, 3)
  } else {
    r(g, OUT, 3, 2, w - 6, 4)
    r(g, trimHi, 4, 3, w - 8, 2)
    r(g, bodyHi, 3, 5, w - 6, 4)
    r(g, body, 3, 9, w - 6, 4)
    r(g, trimSpec, 5, 4, Math.floor((w - 10) * 0.55), 1)
    r(g, OUT, 2, 12, w - 4, 3)
    r(g, trim, 3, 12, w - 6, 2)
    r(g, trimHi, 4, 12, w - 8, 1)
  }
  r(g, body, 3, 15, w - 6, h - 17)
  r(g, bodyHi, 4, 15, w - 8, 2)
  r(g, bodyLo, 3, h - 5, w - 6, 3)
  for (const sx of [3, w - 7]) {
    r(g, trim, sx, open ? 11 : 5, 4, h - (open ? 13 : 7))
    r(g, trimHi, sx + 1, open ? 11 : 5, 2, h - (open ? 14 : 8))
    r(g, trimLo, sx, h - 4, 4, 2)
    // Tiny brass brad studs on corner straps.
    r(g, trimSpec, sx + 1, h - 7, 1, 1)
  }
  r(g, trimLo, 3, h - 3, w - 6, 2)
  r(g, trim, 4, h - 3, w - 8, 1)
  const mx = Math.floor(w / 2)
  r(g, OUT, mx - 4, 11, 8, 9)
  r(g, trim, mx - 3, 12, 6, 7)
  r(g, trimHi, mx - 3, 12, 5, 4)
  r(g, trimSpec, mx - 2, 12, 2, 2)
  r(g, OUT, mx - 1, 14, 2, 4)
  if (big) {
    r(g, '#ff48b0', mx - 1, 7, 2, 2)
    r(g, '#ffd0f0', mx - 1, 7, 1, 1)
  }
  // Wrap in crisp die-cut cardstock cutout (1-2 px warm cream border + kraft bottom lip).
  const framed = cutoutCard2x(raw, { border: 2, pad: 2 }).c
  chestCache.set(key, framed)
  return framed
}

// ---------------------------------------------------------------------------
// Soft ground contact shadow & hi-res 2× parked 1986 station wagon
// ---------------------------------------------------------------------------

/** Soft dark elliptical ground contact shadow at hi-res 2× position `(cx, footY)`. */
export function paintContactShadow2x(g: G, cx: number, footY: number, rx: number, ry = 3, alpha = 0.42): void {
  const prev = g.globalAlpha
  g.globalAlpha = prev * alpha
  g.fillStyle = '#05030c'
  g.beginPath()
  g.ellipse(Math.round(cx), Math.round(footY), rx, ry, 0, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = prev
}

/** A parked 1986 wood-paneled station wagon at full 2× hi-res (96×32 px): its roof is the walkable platform. */
export function paintWagon2x(g: G, x: number, y: number): void {
  // Subtle underside shadow on road.
  r(g, 'rgba(5,3,12,0.55)', x + 2, y + 29, 92, 4)
  // Warm cream die-cut cardstock silhouette halo along roof & hood.
  r(g, PAPER_CREAM, x + 7, y - 1, 74, 2)
  r(g, PAPER_CREAM, x - 1, y + 11, 98, 2)
  // Upper cabin silhouette + lower body silhouette.
  r(g, OUT, x + 8, y, 72, 16)
  r(g, OUT, x, y + 12, 96, 16)
  // Roof luggage rack & crisp sunlit roof edge (where the hero stands).
  r(g, '#e4dabc', x + 10, y, 68, 2)
  r(g, '#9a9ea8', x + 14, y - 2, 54, 2)
  for (const px of [18, 40, 62]) r(g, '#6a7288', px + x, y - 2, 3, 2)
  r(g, '#7c7e4f', x + 10, y + 2, 68, 4)
  r(g, '#5a5c38', x + 10, y + 5, 68, 1)
  // Tinted glass windows with angled specular reflections & pillars.
  r(g, '#283854', x + 12, y + 6, 64, 8)
  r(g, '#738eb2', x + 13, y + 6, 62, 7)
  r(g, '#a9c2e0', x + 15, y + 7, 10, 2)
  r(g, '#a9c2e0', x + 37, y + 7, 10, 2)
  r(g, '#a9c2e0', x + 59, y + 7, 8, 2)
  for (const wx of [18, 41, 63]) {
    r(g, '#d6e6fa', x + wx, y + 7, 2, 5)
    r(g, '#b4cce8', x + wx + 2, y + 8, 1, 4)
  }
  for (const px of [31, 53]) {
    r(g, OUT, x + px, y + 6, 5, 8)
    r(g, '#7c7e4f', x + px + 1, y + 6, 3, 8)
  }
  // Body hull + 1986 fake-wood side paneling + chrome beltline.
  r(g, '#7c7e4f', x + 2, y + 14, 92, 12)
  r(g, '#a0a268', x + 3, y + 14, 90, 2)
  r(g, '#d8d0ac', x + 4, y + 17, 88, 7)
  r(g, '#6b4728', x + 5, y + 18, 86, 5)
  r(g, '#8a5d34', x + 5, y + 19, 86, 2)
  r(g, '#50321a', x + 5, y + 22, 86, 1)
  for (const dx of [33, 55]) r(g, '#3f2713', x + dx, y + 15, 1, 10)
  for (const hx of [36, 58]) r(g, '#e4e8f0', x + hx, y + 16, 4, 2)
  r(g, '#3f4028', x + 4, y + 24, 88, 3)
  // Tail light (left) & warm glowing headlight (right).
  r(g, '#b83240', x + 2, y + 16, 4, 5)
  r(g, '#ff6870', x + 2, y + 17, 2, 2)
  r(g, '#f0e8c0', x + 90, y + 16, 5, 5)
  r(g, '#ffffff', x + 92, y + 17, 3, 3)
  // Chrome bumpers front & back.
  r(g, OUT, x - 1, y + 23, 8, 6)
  r(g, '#b8c0ce', x, y + 24, 6, 4)
  r(g, '#eef2fa', x, y + 24, 6, 1)
  r(g, OUT, x + 89, y + 23, 8, 6)
  r(g, '#b8c0ce', x + 90, y + 24, 6, 4)
  r(g, '#eef2fa', x + 90, y + 24, 6, 1)
  // Wheel arches, rubber tires, chrome hubcaps.
  for (const wx of [14, 62]) {
    r(g, OUT, x + wx - 1, y + 19, 20, 13)
    r(g, '#1c202e', x + wx + 1, y + 20, 16, 11)
    r(g, '#090b12', x + wx + 3, y + 21, 12, 10)
    r(g, '#363c4e', x + wx + 4, y + 22, 10, 8)
    r(g, '#c4ccd8', x + wx + 6, y + 23, 6, 6)
    r(g, '#ffffff', x + wx + 7, y + 24, 2, 2)
    r(g, '#5c6478', x + wx + 8, y + 26, 2, 2)
  }
}

/** Animated 2× flickering torch flame + rising ember sparks. */
export function paintTorchFlame2x(g: G, px: number, py: number, tx: number, ty: number, time: number, reduced: boolean): void {
  const flick = reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 10 + tx * 3.1 + ty)
  const sway = reduced ? 0 : Math.round(Math.sin(time * 7 + tx * 2.3) * 1.4)
  const tall = Math.round(flick * 7)
  r(g, 'rgba(255,138,61,0.22)', px + 7, py + 2 - tall, 18, 14 + tall)
  r(g, '#ff3b5c', px + 11 + sway, py + 8 - tall, 10, 6 + tall)
  r(g, '#ff3b5c', px + 13 + sway, py + 5 - tall, 6, 4)
  r(g, '#ff8a3d', px + 12 + sway, py + 9 - tall, 8, 5 + tall)
  r(g, '#ff8a3d', px + 14 + sway, py + 7 - tall, 4, 3)
  r(g, '#ffd23f', px + 14, py + 11 - Math.round(tall * 0.6), 4, 3 + Math.round(tall * 0.6))
  r(g, '#fff8d6', px + 15, py + 12, 2, 2)
  if (!reduced) {
    for (let i = 0; i < 2; i++) {
      const p = (time * 1.4 + i * 0.5 + hash2(tx, ty + i, 91)) % 1
      const ex = px + 15 + Math.round(Math.sin(p * 7 + i * 3 + tx) * 4)
      const ey = py + 8 - Math.round(p * 18)
      r(g, p < 0.5 ? '#ffd23f' : '#ff8a3d', ex, ey, 2, 2)
    }
  }
}
