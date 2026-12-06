/**
 * High-resolution (2×, 32 px/tile) 16-bit side-view tileset, props and architectural painter.
 *
 * Every tile is painted at 32×32 px (`T2 = 32`) with neighbor-aware bevels, shaded masonry courses,
 * ambient-occlusion corners, era-specific surface details (sidewalk curbs in 1958, store molding and asphalt
 * highway in 1986, overhanging moss & tendrils in 2086, graphite drafting ticks on the Screen, timber stage
 * decking in Act Three), mechanical coil springs, shaded timber/iron ladders, recessed doorways, ornate locked
 * doors, and cached 2× chests. Pure 2D canvas, zero external asset weight.
 */
import type { MapDef, MapState, TileChar } from '../types'
import { TILE } from '../types'
import { ladderTop } from '../engine/side'
import { LADDER, PLATFORM, SPRING, TILE_INFO } from '../world/tiles'
import { hash2 } from './tiles'
import { makeCanvas, sprite } from './sheet'
import { scale2x } from './sideActors'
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

/** Derived palette shades for 32×32 stone, bevels and woodwork. */
interface Shades {
  faceHi: string
  faceLo: string
  deep: string
  topHi: string
  topLo: string
  woodHi: string
  woodLo: string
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
    ao: 'rgba(5, 3, 12, 0.42)',
  }
  shadeCache.set(ink, s)
  return s
}

// ---------------------------------------------------------------------------
// Hi-res 32×32 tile primitives
// ---------------------------------------------------------------------------

/** A 32×32 one-way platform (timber/steel catwalk with beveled planking, rivets and corbel brackets). */
export function paintPlatform2x(g: G, ink: Ink, px: number, py: number, first: boolean, last: boolean, style: SideStyle = 'shrine'): void {
  const sh = shadesOf(ink)
  const beamH = 11
  // Crisp outer silhouette and cast underside shadow.
  r(g, OUT, px, py, T2, beamH + 2)
  r(g, 'rgba(5,3,12,0.34)', px, py + beamH + 2, T2, 3)
  // Lit top walking surface + bright specular lip.
  r(g, ink.lip, px, py, T2, 2)
  r(g, sh.topHi, px, py + 2, T2, 2)
  // Upper fascia / timber planking with seam joints.
  r(g, ink.woodL, px, py + 4, T2, 2)
  r(g, ink.wood, px, py + 6, T2, 3)
  r(g, sh.woodLo, px, py + 9, T2, 2)
  // Plank joints and rivets.
  const seam = ((Math.round(px / T2)) & 1) ? 11 : 21
  r(g, sh.woodLo, px + seam, py + 4, 1, 5)
  r(g, sh.woodHi, px + seam + 1, py + 4, 1, 2)
  for (const rx of [5, 25]) {
    r(g, OUT, px + rx, py + 7, 2, 2)
    r(g, style === 'stage' || style === '1958' ? ink.lip : ink.woodL, px + rx, py + 7, 1, 1)
  }
  // Sculpted end caps and diagonal support brackets.
  if (first) {
    r(g, OUT, px, py, 2, beamH + 2)
    r(g, ink.woodL, px + 2, py + 2, 2, beamH - 2)
    r(g, OUT, px + 2, py + beamH + 1, 6, 7)
    r(g, sh.woodLo, px + 3, py + beamH + 1, 4, 6)
    r(g, ink.wood, px + 3, py + beamH + 1, 2, 5)
    r(g, OUT, px + 7, py + beamH + 1, 5, 4)
    r(g, ink.wood, px + 7, py + beamH + 1, 4, 2)
  }
  if (last) {
    r(g, OUT, px + T2 - 2, py, 2, beamH + 2)
    r(g, sh.woodLo, px + T2 - 4, py + 2, 2, beamH - 2)
    r(g, OUT, px + T2 - 8, py + beamH + 1, 6, 7)
    r(g, sh.woodLo, px + T2 - 7, py + beamH + 1, 4, 6)
    r(g, ink.wood, px + T2 - 5, py + beamH + 1, 2, 5)
    r(g, OUT, px + T2 - 12, py + beamH + 1, 5, 4)
    r(g, ink.wood, px + T2 - 11, py + beamH + 1, 4, 2)
  }
}

/** A recessed architectural doorway or stair portal (32×36 hi-res px, rising 4 px above its tile). */
export function paintDoorway2x(g: G, ink: Ink, px: number, py: number, style: SideStyle = 'shrine'): void {
  const sh = shadesOf(ink)
  const top = py - 5
  const h = T2 + 5
  // Outer shadow + carved stone/timber frame.
  r(g, OUT, px + 1, top - 1, T2 - 2, h + 1)
  r(g, ink.top, px + 2, top, T2 - 4, h)
  // Lintel / architrave highlight across the header and side jambs.
  r(g, ink.lip, px + 2, top, T2 - 4, 2)
  r(g, sh.topHi, px + 3, top + 2, T2 - 6, 2)
  r(g, sh.topLo, px + 2, top + 4, 3, h - 4)
  r(g, sh.topLo, px + T2 - 5, top + 4, 3, h - 4)
  // Stepped keystone ornament at top center.
  r(g, ink.lip, px + 13, top - 1, 6, 3)
  r(g, sh.topHi, px + 14, top + 2, 4, 2)
  // Inner beveled recess.
  r(g, OUT, px + 6, py - 1, T2 - 12, T2 + 1)
  r(g, '#05030b', px + 7, py, T2 - 14, T2)
  // Subtle depth gradient + faint warm/cool interior glow at threshold so doorways read as real passages.
  const glow = style === '1958' ? 'rgba(220,213,194,0.14)' : style === '2086' ? 'rgba(182,242,60,0.12)' : style === 'stage' ? 'rgba(220,214,238,0.14)' : 'rgba(228,218,188,0.14)'
  r(g, glow, px + 8, py + 2, 2, T2 - 4)
  r(g, glow, px + 8, py + T2 - 4, T2 - 16, 4)
  // Inner stairs / door panel hint.
  r(g, 'rgba(255,255,255,0.06)', px + 9, py + 4, T2 - 18, 2)
  r(g, 'rgba(255,255,255,0.04)', px + 9, py + 12, T2 - 18, 2)
  r(g, 'rgba(255,255,255,0.04)', px + 9, py + 20, T2 - 18, 2)
  // Threshold sill at floor level.
  r(g, ink.top, px + 5, py + T2 - 2, T2 - 10, 2)
  r(g, ink.lip, px + 6, py + T2 - 2, T2 - 12, 1)
}

/** A mechanical coil spring pad flush with the floor (`down` in logical px, scaled ×2). */
export function paintSpring2x(g: G, ink: Ink, px: number, py: number, downLogical: number): void {
  const sh = shadesOf(ink)
  const down = Math.round(downLogical * SIDE_D)
  const coil = ink.coil ?? ink.woodL
  const coilHi = mixHex(coil, '#ffffff', 0.45)
  const coilLo = mixHex(coil, '#05030c', 0.5)
  // Dark recessed metal well with beveled collar.
  r(g, OUT, px + 1, py, T2 - 2, T2 - 1)
  r(g, '#090714', px + 3, py + 2, T2 - 6, T2 - 4)
  r(g, sh.deep, px + 3, py + 2, 2, T2 - 4)
  r(g, sh.deep, px + T2 - 5, py + 2, 2, T2 - 4)
  // Base mounting plate at bottom of well.
  r(g, coilLo, px + 5, py + 25, T2 - 10, 4)
  r(g, coil, px + 6, py + 25, T2 - 12, 2)
  // Helical 3D-shaded coil turns between base and launch plate.
  const top = 7 + down
  const bottom = 25
  const turns = 3
  const gap = (bottom - top) / turns
  const thick = down > 4 ? 2 : 3
  for (let k = 0; k < turns; k++) {
    const y0 = top + k * gap
    const h = Math.max(2, gap)
    // Back half of coil (dark).
    for (let i = 0; i < 18; i++) {
      const cy = Math.round(y0 + (i / 18) * h)
      r(g, coilLo, px + 24 - i, py + cy, 2, thick)
    }
    // Front half of coil (bright metallic specular).
    for (let i = 0; i < 18; i++) {
      const cy = Math.round(y0 + (i / 18) * h)
      r(g, OUT, px + 6 + i, py + cy - 1, 2, thick + 2)
      r(g, coil, px + 6 + i, py + cy, 2, thick)
      if (i > 4 && i < 14) r(g, coilHi, px + 6 + i, py + cy, 2, 1)
    }
  }
  // Wide riveted launch plate at top with crisp upward chevron hint.
  r(g, OUT, px, py + down, T2, 7)
  r(g, ink.lip, px + 1, py + down + 1, T2 - 2, 2)
  r(g, coilHi, px + 2, py + down + 3, T2 - 4, 2)
  r(g, coilLo, px + 2, py + down + 5, T2 - 4, 1)
  for (const rx of [4, 26]) r(g, OUT, px + rx, py + down + 3, 2, 2)
  // Small center upward mark on the plate.
  r(g, '#ffffff', px + 15, py + down + 1, 2, 1)
  r(g, '#ffffff', px + 14, py + down + 2, 4, 1)
}

/** A 32×32 cracked breakable slab (`%` or `R`): recessed weathered slab preserving its floor lip, split by deep jagged fissures. */
function paintCracks2x(g: G, ink: Ink, px: number, py: number, mirror: boolean, openTop: boolean): void {
  const sh = shadesOf(ink)
  const topY = openTop ? 7 : 0
  // Distinct recessed slab border below the floor lip so it reads as a breakable block without severing the curb line.
  const slab = mixHex(ink.face, ink.top, 0.28)
  const slabHi = mixHex(ink.top, ink.lip, 0.3)
  r(g, sh.deep, px, py + topY, T2, T2 - topY)
  r(g, slab, px + 2, py + topY + 1, T2 - 4, T2 - topY - 3)
  r(g, slabHi, px + 2, py + topY + 1, T2 - 4, 1)
  r(g, slabHi, px + 2, py + topY + 1, 1, T2 - topY - 4)
  r(g, sh.deep, px + 2, py + T2 - 3, T2 - 4, 2)
  // Subtle masonry joints inside the slab.
  r(g, ink.mortar, px + 3, py + 17, T2 - 6, 1)
  r(g, ink.mortar, px + (mirror ? 20 : 11), py + topY + 2, 1, 14 - topY)
  r(g, ink.mortar, px + (mirror ? 10 : 21), py + 18, 1, 11)
  // Deep multi-branch jagged cracks with bright chipped bevel along one side.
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
        r(g, ink.lip, x + (mirror ? -1 : line.w), y, 1, 1)
        r(g, '#05030c', x, y, line.w, 2)
      }
    }
  }
  // Chipped V-notch in the top lip where the main fissure breaks through the floor surface.
  if (openTop) {
    const notch = px + (mirror ? 14 : 13)
    r(g, '#05030c', notch, py, 5, 4)
    r(g, '#05030c', notch + 1, py + 4, 3, 3)
    r(g, ink.lip, notch - 2, py, 2, 2)
    r(g, ink.lip, notch + 5, py, 2, 2)
  }
}

/** Paints one 32×32 solid block tile with 4 courses of beveled stone, era-specific top cap, and AO corners. */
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
    // Drafted studio screen blocks: subtle architectural panels & drafting hairlines.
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
    // Four staggered ashlar stone courses (8 px tall each) with per-stone tint & upper bevel.
    for (let row = 0; row < 4; row++) {
      const by = py + row * 8
      const shift = ((tx * 3 + ty * 2 + row) % 2) ? 10 : 22
      // Slight deterministic brick tone variation.
      const hA = hash2(tx * 2, ty * 4 + row, 41)
      const hB = hash2(tx * 2 + 1, ty * 4 + row, 41)
      if (hA > 0.62) r(g, sh.faceHi, px, by + 1, shift, 6)
      else if (hA < 0.28) r(g, sh.faceLo, px, by + 1, shift, 6)
      if (hB > 0.62) r(g, sh.faceHi, px + shift + 1, by + 1, T2 - shift - 1, 6)
      else if (hB < 0.28) r(g, sh.faceLo, px + shift + 1, by + 1, T2 - shift - 1, 6)
      // Mortar bed & vertical joint + subtle top-edge stone bevel.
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

  // Exposed side wall trim (4 px sculpted edge with outer outline + highlight + inner shade).
  if (openL) {
    r(g, OUT, px, py, 1, T2)
    r(g, ink.top, px + 1, py, 2, T2)
    r(g, ink.shade, px + 3, py, 2, T2)
  }
  if (openR) {
    r(g, OUT, px + T2 - 1, py, 1, T2)
    r(g, sh.deep, px + T2 - 3, py, 2, T2)
    r(g, ink.shade, px + T2 - 5, py, 2, T2)
  }

  // Exposed ceiling soffit (underside overhang shadow + 2086 hanging tendrils).
  if (openB) {
    r(g, ink.shade, px, py + T2 - 7, T2, 3)
    r(g, sh.deep, px, py + T2 - 4, T2, 3)
    r(g, OUT, px, py + T2 - 1, T2, 1)
    if (style === '2086' && hash2(tx, ty, 66) > 0.45) {
      const vx = px + 4 + Math.floor(hash2(tx, ty, 67) * 20)
      const len = 3 + Math.floor(hash2(tx, ty, 68) * 5)
      r(g, '#3d5a1c', vx, py + T2 - 3, 2, len)
      r(g, '#6c9a2a', vx, py + T2 - 2, 1, len - 1)
    }
  }

  // Exposed walkable top surface (8 px sculpted architectural cap!).
  if (openT) {
    if (style === 'road') {
      // 1986 highway asphalt deck with crisp light curb & dark roadbed.
      r(g, ink.lip, px, py, T2, 2)
      r(g, ink.top, px, py + 2, T2, 3)
      r(g, '#222b3e', px, py + 5, T2, 4)
      r(g, '#141b2c', px, py + 9, T2, 2)
    } else if (style === '2086') {
      // Acid-green moss turf overhanging cracked violet concrete.
      r(g, ink.lip, px, py, T2, 2)
      r(g, ink.top, px, py + 2, T2, 4)
      r(g, '#3b5c1a', px, py + 6, T2, 2)
      // Organic hanging moss tufts along the lip.
      for (let i = 0; i < 4; i++) {
        const drop = 2 + Math.floor(hash2(tx * 5 + i, ty, 61) * 5)
        const mx = px + i * 8 + 1
        r(g, '#3b5c1a', mx, py + 6, 5, drop)
        r(g, ink.top, mx + 1, py + 5, 3, Math.max(1, drop - 1))
        if (drop >= 5) r(g, ink.lip, mx + 2, py + 4, 1, 2)
      }
      r(g, sh.ao, px, py + 8, T2, 2)
    } else if (style === 'stage') {
      // Backstage timber floor deck with plank seams & brass nails.
      r(g, ink.lip, px, py, T2, 2)
      r(g, sh.topHi, px, py + 2, T2, 2)
      r(g, ink.top, px, py + 4, T2, 3)
      r(g, sh.deep, px, py + 7, T2, 2)
      r(g, sh.ao, px, py + 9, T2, 2)
      r(g, sh.deep, px + 15, py + 2, 1, 5)
      r(g, ink.lip, px + 4, py + 4, 1, 1)
      r(g, ink.lip, px + 26, py + 4, 1, 1)
    } else if (style === '1958') {
      // Classic noir concrete sidewalk curb with beveled paving joints.
      r(g, ink.lip, px, py, T2, 2)
      r(g, sh.topHi, px, py + 2, T2, 3)
      r(g, ink.top, px, py + 5, T2, 2)
      r(g, sh.deep, px, py + 7, T2, 2)
      r(g, sh.ao, px, py + 9, T2, 2)
      r(g, ink.shade, px + 16, py + 1, 1, 6)
      r(g, ink.lip, px + 17, py + 1, 1, 4)
    } else if (style === 'screen') {
      // Ruled studio frame rail with subtle drafting tick marks.
      r(g, ink.lip, px, py, T2, 2)
      r(g, ink.top, px, py + 2, T2, 4)
      r(g, sh.deep, px, py + 6, T2, 2)
      for (let i = 4; i < T2; i += 8) r(g, sh.deep, px + i, py + 2, 1, i === 12 || i === 28 ? 3 : 2)
    } else {
      // 1986 Video Store / Shrine beveled ledge cap.
      r(g, ink.lip, px, py, T2, 2)
      r(g, sh.topHi, px, py + 2, T2, 2)
      r(g, ink.top, px, py + 4, T2, 3)
      r(g, sh.deep, px, py + 7, T2, 2)
      r(g, sh.ao, px, py + 9, T2, 2)
    }
    // Corner ambient occlusion where an exposed floor meets a rising adjacent wall.
    if (!openL && !open(tx - 1, ty - 1)) r(g, sh.ao, px, py, 6, 8)
    if (!openR && !open(tx + 1, ty - 1)) r(g, sh.ao, px + T2 - 6, py, 6, 8)
  }
}

/** Paints one tile of a side map onto the 2× (32 px/tile) static tile layer. */
export function paintTile2x(g: G, ink: Ink, style: SideStyle, m: MapState, tx: number, ty: number, veiled: ReadonlySet<number>): void {
  const at = (x: number, y: number): TileChar => (x < 0 || y < 0 || x >= m.w || y >= m.h ? '#' : veiled.has(y * m.w + x) ? '.' : m.tiles[y * m.w + x]!)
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
  if (t === PLATFORM) {
    paintPlatform2x(g, ink, px, py, at(tx - 1, ty) !== PLATFORM, at(tx + 1, ty) !== PLATFORM, style)
    return
  }
  if (t === LADDER) {
    // Soft cast shadow behind ladder rails.
    r(g, 'rgba(5,3,12,0.32)', px + 8, py, 4, T2)
    r(g, 'rgba(5,3,12,0.32)', px + 24, py, 4, T2)
    // Shaded rungs every 8 hi-res px (4 rungs per tile).
    for (let y = 3; y < T2; y += 8) {
      r(g, OUT, px + 10, py + y - 1, 12, 5)
      r(g, sh.woodHi, px + 10, py + y, 12, 1)
      r(g, ink.woodL, px + 10, py + y + 1, 12, 2)
      r(g, sh.woodLo, px + 10, py + y + 3, 12, 1)
    }
    // Cylindrical shaded side rails with notch joints.
    for (const rx of [6, 22]) {
      r(g, OUT, px + rx - 1, py, 6, T2)
      r(g, sh.woodLo, px + rx, py, 4, T2)
      r(g, ink.wood, px + rx, py, 3, T2)
      r(g, ink.woodL, px + rx + 1, py, 1, T2)
    }
    // Top landing bar & rising safety grab-rails.
    if (ladderTop(at, (x, y) => TILE_INFO[at(x, y)].solid, tx, ty)) {
      r(g, OUT, px, py, T2, 5)
      r(g, ink.lip, px, py, T2, 2)
      r(g, ink.woodL, px, py + 2, T2, 2)
      for (const rx of [6, 22]) {
        r(g, OUT, px + rx - 1, py - 9, 6, 9)
        r(g, ink.wood, px + rx, py - 8, 4, 8)
        r(g, sh.woodHi, px + rx + 1, py - 8, 2, 7)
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
    // Vertical door planks & molded frame highlight.
    r(g, hi, px + 6, py, 2, T2)
    r(g, lo, px + 15, py, 2, T2)
    r(g, lo, px + T2 - 7, py, 2, T2)
    // Forged iron cross-bands with rivets.
    for (const by of [3, 25]) {
      r(g, OUT, px + 4, py + by - 1, T2 - 8, 6)
      r(g, '#7c76aa', px + 5, py + by, T2 - 10, 4)
      r(g, '#b8b2e2', px + 5, py + by, T2 - 10, 1)
      r(g, '#4a466e', px + 5, py + by + 3, T2 - 10, 1)
      r(g, '#ffffff', px + 8, py + by + 1, 1, 1)
      r(g, '#ffffff', px + T2 - 9, py + by + 1, 1, 1)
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
    // 4 sharp 3D-shaded steel spikes per tile.
    for (let k = 0; k < 4; k++) {
      const sx = px + k * 8
      r(g, OUT, sx, py + 24, 8, 8)
      r(g, OUT, sx + 1, py + 20, 6, 4)
      r(g, OUT, sx + 2, py + 17, 4, 3)
      r(g, '#6f6aa0', sx + 1, py + 24, 6, 8)
      r(g, '#9690c4', sx + 2, py + 20, 4, 12)
      r(g, '#dcd8f8', sx + 2, py + 18, 2, 10)
      r(g, '#ffffff', sx + 3, py + 18, 1, 3)
    }
    return
  }
  if (t === 'D' || t === '>') {
    paintDoorway2x(g, ink, px, py, style)
    return
  }
  if (t === 'S') {
    // Grounded wooden notice sign with beveled frame and grain.
    r(g, 'rgba(5,3,12,0.35)', px + 10, py + T2 - 2, 12, 2)
    r(g, OUT, px + 13, py + 18, 6, 14)
    r(g, sh.woodLo, px + 14, py + 18, 4, 14)
    r(g, ink.wood, px + 15, py + 18, 2, 13)
    r(g, OUT, px + 3, py + 3, 26, 17)
    r(g, ink.wood, px + 4, py + 4, 24, 15)
    r(g, ink.woodL, px + 5, py + 5, 22, 13)
    r(g, sh.woodHi, px + 5, py + 5, 22, 2)
    r(g, sh.woodLo, px + 5, py + 16, 22, 2)
    // Corner nails & engraved text lines.
    for (const [nx, ny] of [[6, 6], [25, 6], [6, 16], [25, 16]] as const) r(g, OUT, px + nx, py + ny, 1, 1)
    r(g, OUT, px + 8, py + 9, 16, 2)
    r(g, OUT, px + 8, py + 13, 11, 2)
    return
  }
  if (t === 't') {
    // Wrought-iron sconce & carved wooden torch handle (flame drawn live!).
    r(g, OUT, px + 13, py + 14, 6, 14)
    r(g, sh.woodLo, px + 14, py + 15, 4, 12)
    r(g, ink.wood, px + 15, py + 15, 2, 11)
    r(g, OUT, px + 9, py + 12, 14, 6)
    r(g, '#5e5a7c', px + 10, py + 13, 12, 4)
    r(g, '#a4a0c4', px + 11, py + 13, 10, 1)
    return
  }
  if (t === 'o' || t === 'r') {
    const c = scale2x(sprite(t === 'o' ? 'pot' : 'rock'))
    g.drawImage(c, px, py + T2 - c.height)
    return
  }
  if (t !== '$' && TILE_INFO[t].solid) {
    r(g, ink.shade, px, py, T2, T2)
    r(g, ink.top, px, py, T2, 4)
    r(g, ink.lip, px, py, T2, 2)
  }
}

// ---------------------------------------------------------------------------
// Cached 2× 16-bit chests (regular + ornate big chest)
// ---------------------------------------------------------------------------

const chestCache = new Map<string, Canvas>()

/** Rich 2× 16-bit treasure chest canvas (regular 30×28 px, big 36×30 px). */
export function chestPic2x(big: boolean, open: boolean): Canvas {
  const key = `${big ? 'B' : 'S'}:${open ? 'O' : 'C'}`
  const hit = chestCache.get(key)
  if (hit) return hit
  const w = big ? 38 : 30
  const h = big ? 30 : 26
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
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
    // Raised lid behind the open dark treasure cavity.
    r(g, OUT, 2, 0, w - 4, 11)
    r(g, bodyLo, 3, 2, w - 6, 8)
    r(g, trim, 3, 1, w - 6, 2)
    r(g, trimHi, 4, 1, w - 8, 1)
    // Dark velvet/wood interior cavity.
    r(g, '#160d24', 4, 9, w - 8, 6)
    r(g, '#291a42', 5, 10, w - 10, 3)
  } else {
    // Domed beveled lid.
    r(g, OUT, 3, 2, w - 6, 4)
    r(g, trimHi, 4, 3, w - 8, 2)
    r(g, bodyHi, 3, 5, w - 6, 4)
    r(g, body, 3, 9, w - 6, 4)
    r(g, trimSpec, 5, 4, Math.floor((w - 10) * 0.55), 1)
    // Seam band between lid & lower box.
    r(g, OUT, 2, 12, w - 4, 3)
    r(g, trim, 3, 12, w - 6, 2)
    r(g, trimHi, 4, 12, w - 8, 1)
  }
  // Lower chest box with wood/velvet shading.
  r(g, body, 3, 15, w - 6, h - 17)
  r(g, bodyHi, 4, 15, w - 8, 2)
  r(g, bodyLo, 3, h - 5, w - 6, 3)
  // Vertical brass/gold corner straps & rivets.
  for (const sx of [3, w - 7]) {
    r(g, trim, sx, open ? 11 : 5, 4, h - (open ? 13 : 7))
    r(g, trimHi, sx + 1, open ? 11 : 5, 2, h - (open ? 14 : 8))
    r(g, trimLo, sx, h - 4, 4, 2)
  }
  // Bottom trim rail.
  r(g, trimLo, 3, h - 3, w - 6, 2)
  r(g, trim, 4, h - 3, w - 8, 1)
  // Center ornate lock clasp & keyhole.
  const mx = Math.floor(w / 2)
  r(g, OUT, mx - 4, 11, 8, 9)
  r(g, trim, mx - 3, 12, 6, 7)
  r(g, trimHi, mx - 3, 12, 5, 4)
  r(g, trimSpec, mx - 2, 12, 2, 2)
  r(g, OUT, mx - 1, 14, 2, 4)
  if (big) {
    // Center gem crest on big chests.
    r(g, '#ff48b0', mx - 1, 7, 2, 2)
    r(g, '#ffd0f0', mx - 1, 7, 1, 1)
  }
  chestCache.set(key, c)
  return c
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
  // Diagonal glass reflection streaks.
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
  // Woodgrain trim panel with chrome surround.
  r(g, '#d8d0ac', x + 4, y + 17, 88, 7)
  r(g, '#6b4728', x + 5, y + 18, 86, 5)
  r(g, '#8a5d34', x + 5, y + 19, 86, 2)
  r(g, '#50321a', x + 5, y + 22, 86, 1)
  // Door seams & chrome handles.
  for (const dx of [33, 55]) r(g, '#3f2713', x + dx, y + 15, 1, 10)
  for (const hx of [36, 58]) r(g, '#e4e8f0', x + hx, y + 16, 4, 2)
  // Lower rocker shade.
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
  // Soft warm flame glow aura.
  r(g, 'rgba(255,138,61,0.22)', px + 7, py + 2 - tall, 18, 14 + tall)
  // Outer crimson tongue.
  r(g, '#ff3b5c', px + 11 + sway, py + 8 - tall, 10, 6 + tall)
  r(g, '#ff3b5c', px + 13 + sway, py + 5 - tall, 6, 4)
  // Bright orange mid flame.
  r(g, '#ff8a3d', px + 12 + sway, py + 9 - tall, 8, 5 + tall)
  r(g, '#ff8a3d', px + 14 + sway, py + 7 - tall, 4, 3)
  // Hot golden-white core.
  r(g, '#ffd23f', px + 14, py + 11 - Math.round(tall * 0.6), 4, 3 + Math.round(tall * 0.6))
  r(g, '#fff8d6', px + 15, py + 12, 2, 2)
  // Drifting ember sparks.
  if (!reduced) {
    for (let i = 0; i < 2; i++) {
      const p = (time * 1.4 + i * 0.5 + hash2(tx, ty + i, 91)) % 1
      const ex = px + 15 + Math.round(Math.sin(p * 7 + i * 3 + tx) * 4)
      const ey = py + 8 - Math.round(p * 18)
      r(g, p < 0.5 ? '#ffd23f' : '#ff8a3d', ex, ey, 2, 2)
    }
  }
}
