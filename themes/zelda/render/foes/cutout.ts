/**
 * Large figures cut from paper: a small rasteriser that lays plies (polygons, discs, lines) on a grid of pixels, each
 * with its lit edge up and to the left, its shade down and to the right and a line of ink round it, so that a big
 * figure is made of the same pixels as a small one drawn in rows. A finished sheet is a canvas, made once (`sheet`).
 * WHISPER, LORD OVERDUB and the ending's pictures are cut with it.
 */
import { keptMap } from '../../../base/pixel/kept'
import { blanch } from '../sheet'

export type Canvas = HTMLCanvasElement
/** A colour, or one for each pixel (null: a hole). */
export type Fill = string | ((x: number, y: number) => string | null)
export interface PlyLook { lit?: string; shade?: string; ink?: string | null }
export const INK = '#0b0616'

export class Plate {
  readonly px: (string | null)[]
  /** (ox, oy): where the drawing's own (0, 0) is on it. */
  constructor(readonly w: number, readonly h: number, readonly ox = 0, readonly oy = 0) { this.px = new Array<string | null>(w * h).fill(null) }
  set(x: number, y: number, c: string | null) {
    x += this.ox
    y += this.oy
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c
  }
  dot(x: number, y: number, c: string, w = 1, h = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(Math.round(x) + i, Math.round(y) + j, c) }

  /** One ply: whatever `inside` says is it, with its edges and its ink. */
  ply(inside: (x: number, y: number) => boolean, fill: Fill, o: PlyLook = {}) {
    const { w, h, ox, oy } = this
    const m = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x - ox + 0.5, y - oy + 0.5)) m[y * w + x] = 1
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1
    const ink = o.ink === undefined ? INK : o.ink
    if (ink) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.set(x - ox, y - oy, ink)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!at(x, y)) continue
        const c = o.lit && (!at(x, y - 1) || !at(x - 1, y)) ? o.lit : o.shade && (!at(x, y + 1) || !at(x + 1, y)) ? o.shade : typeof fill === 'function' ? fill(x - ox, y - oy) : fill
        if (c) this.set(x - ox, y - oy, c)
      }
    }
  }
  /** `p`: x, y, x, y. */
  poly(p: number[], fill: Fill, o?: PlyLook) {
    this.ply((x, y) => {
      let on = false
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const [xi, yi, xj, yj] = [p[i]!, p[i + 1]!, p[j]!, p[j + 1]!]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on
      }
      return on
    }, fill, o)
  }
  disc(cx: number, cy: number, rx: number, ry: number, fill: Fill, o?: PlyLook) { this.ply((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, fill, o) }
  /** A limb from a to b, `ra` thick at the one end and `rb` at the other. */
  limb(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, fill: Fill, o?: PlyLook) {
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1
    this.ply((x, y) => {
      const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2))
      return Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k) <= ra + (rb - ra) * k
    }, fill, o)
  }
  /** A line one pixel thick (`thick`: more of them side by side), no edges and no ink. */
  line(ax: number, ay: number, bx: number, by: number, c: string, thick = 1) {
    const n = Math.max(1, Math.round(Math.max(Math.abs(bx - ax), Math.abs(by - ay))))
    for (let i = 0; i <= n; i++) this.dot(Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n), c, thick, thick)
  }
  canvas(): Canvas {
    const c = document.createElement('canvas')
    c.width = this.w
    c.height = this.h
    const g = c.getContext('2d')!
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const at = this.px[y * this.w + x]
        if (!at) continue
        let n = 1
        while (x + n < this.w && this.px[y * this.w + x + n] === at) n++
        g.fillStyle = at
        g.fillRect(x, y, n, 1)
        x += n - 1
      }
    }
    return c
  }
}

const sheets = keptMap<string, Canvas>()
/** The sheet by this name, cut the first time it is asked for. */
export function sheet(name: string, w: number, h: number, cut: (p: Plate) => void, ox = 0, oy = 0): Canvas {
  let c = sheets.get(name)
  if (!c) {
    const p = new Plate(w, h, ox, oy)
    cut(p)
    sheets.set(name, (c = p.canvas()))
  }
  return c
}
/** For `turned`, in place of a colour: the figure in the moment it is hit (`blanch`, `../sheet.ts`). */
export const STRUCK = 'struck'
/** The same sheet mirrored, or as a plain shape in one colour. */
export function turned(name: string, from: Canvas, flip: boolean, color?: string): Canvas {
  if (!flip && !color) return from
  const key = `${name}|${flip ? 'f' : ''}|${color ?? ''}`
  let c = sheets.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = from.width
  c.height = from.height
  const g = c.getContext('2d')!
  if (flip) { g.translate(c.width, 0); g.scale(-1, 1) }
  g.drawImage(from, 0, 0)
  if (color === STRUCK) blanch(c)
  else if (color) {
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = color
    g.fillRect(0, 0, c.width, c.height)
  }
  sheets.set(key, c)
  return c
}

/** Noise that is the same every time: 0 to 1 for a pair of numbers. */
export function speck(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Two inks in a checker, the second of them from nothing at `k` 0 to all at 1. */
export function dither(x: number, y: number, k: number): boolean {
  const m = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)]!
  return k > (m + 0.5) / 16
}
