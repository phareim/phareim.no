/**
 * A small brush for the Understory's scenery: hard pixels on a canvas, 16 to a tile. Nothing here is ever smoothed, so
 * every slant is cut in steps and every light has an edge.
 */
import { makeCanvas } from '../../../sheet'

export type Pt = readonly [number, number]

export function hash(x: number, y: number, salt = 0): number {
  let h = (Math.round(x) * 374761393 + Math.round(y) * 668265263 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Smooth value noise, cells of `c`. */
export function noise(x: number, y: number, c: number, salt = 0): number {
  const gx = Math.floor(x / c)
  const gy = Math.floor(y / c)
  const fx = x / c - gx
  const fy = y / c - gy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash(gx, gy, salt)
  const b = hash(gx + 1, gy, salt)
  const d = hash(gx, gy + 1, salt)
  const e = hash(gx + 1, gy + 1, salt)
  return a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy
}

export type Rgb = readonly [number, number, number]
export const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
export const hex = (c: Rgb): string => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`
export const mix = (a: string, b: string, k: number): string => {
  const p = rgb(a)
  const q = rgb(b)
  return hex([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k])
}

/** A brush for the ordered dither: true for `k` (0..1) of the pixels. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export const dither = (x: number, y: number, k: number): boolean => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 < k

export class Pix {
  readonly c: HTMLCanvasElement
  readonly g: CanvasRenderingContext2D
  readonly w: number
  readonly h: number
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.c = makeCanvas(w, h)
    this.g = this.c.getContext('2d')!
    this.g.imageSmoothingEnabled = false
  }

  r(c: string, x: number, y: number, w = 1, h = 1): this {
    this.g.fillStyle = c
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    return this
  }

  /** Takes paper away. */
  cut(x: number, y: number, w = 1, h = 1): this {
    this.g.clearRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    return this
  }

  line(c: string, x0: number, y0: number, x1: number, y1: number, w = 1): this {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= n; i++) this.r(c, x0 + ((x1 - x0) * i) / n - (w - 1) / 2, y0 + ((y1 - y0) * i) / n - (w - 1) / 2, w, w)
    return this
  }

  /** The rows a closed outline covers, handed to `row` as (y, x, width). */
  private rows(p: readonly Pt[], row: (y: number, x: number, w: number) => void) {
    let lo = Infinity
    let hi = -Infinity
    for (const q of p) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]) }
    for (let y = Math.floor(lo); y < Math.ceil(hi); y++) {
      const at = y + 0.5
      const xs: number[] = []
      for (let i = 0; i < p.length; i++) {
        const a = p[i]!
        const b = p[(i + 1) % p.length]!
        if ((a[1] <= at) !== (b[1] <= at)) xs.push(a[0] + ((at - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
      }
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x = Math.round(xs[i]!)
        const w = Math.round(xs[i + 1]!) - x
        if (w > 0) row(y, x, w)
      }
    }
  }

  poly(c: string, p: readonly Pt[]): this {
    this.g.fillStyle = c
    this.rows(p, (y, x, w) => this.g.fillRect(x, y, w, 1))
    return this
  }

  cutPoly(p: readonly Pt[]): this {
    this.rows(p, (y, x, w) => this.g.clearRect(x, y, w, 1))
    return this
  }

  ell(c: string, cx: number, cy: number, rx: number, ry = rx): this {
    this.g.fillStyle = c
    this.ellRows(cx, cy, rx, ry, (y, x, w) => this.g.fillRect(x, y, w, 1))
    return this
  }

  cutEll(cx: number, cy: number, rx: number, ry = rx): this {
    this.ellRows(cx, cy, rx, ry, (y, x, w) => this.g.clearRect(x, y, w, 1))
    return this
  }

  private ellRows(cx: number, cy: number, rx: number, ry: number, row: (y: number, x: number, w: number) => void) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const t = (y + 0.5 - cy) / ry
      if (Math.abs(t) >= 1) continue
      const half = rx * Math.sqrt(1 - t * t)
      const x = Math.round(cx - half)
      const w = Math.round(cx + half) - x
      if (w > 0) row(y, x, w)
    }
  }

  ring(c: string, cx: number, cy: number, rx: number, ry = rx, w = 1): this {
    const n = Math.ceil((rx + ry) * 4)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      this.r(c, Math.round(cx + Math.cos(a) * rx - w / 2), Math.round(cy + Math.sin(a) * ry - w / 2), w, w)
    }
    return this
  }

  /** `k` of the box's pixels, evenly. */
  haze(c: string, x: number, y: number, w: number, h: number, k: number | ((x: number, y: number) => number)): this {
    this.g.fillStyle = c
    for (let j = Math.round(y); j < y + h; j++) for (let i = Math.round(x); i < x + w; i++) {
      if (dither(i, j, typeof k === 'number' ? k : k(i, j))) this.g.fillRect(i, j, 1, 1)
    }
    return this
  }

  put(p: Pix, x: number, y: number, flip = false): this {
    const g = this.g
    g.save()
    g.translate(Math.round(x) + (flip ? p.w : 0), Math.round(y))
    if (flip) g.scale(-1, 1)
    g.drawImage(p.c, 0, 0)
    g.restore()
    return this
  }

  /** Every opaque pixel in one colour. */
  tint(c: string, k = 1): this {
    const g = this.g
    g.save()
    g.globalCompositeOperation = 'source-atop'
    g.globalAlpha = k
    g.fillStyle = c
    g.fillRect(0, 0, this.w, this.h)
    g.restore()
    return this
  }

  /** The scissors' edge: a line on the paper itself along its top and its left, and a dull one along its right. */
  rim(top: string, side = top, right?: string): this {
    const img = this.g.getImageData(0, 0, this.w, this.h)
    const d = img.data
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && d[(y * this.w + x) * 4 + 3]! > 127
    const marks: Array<[number, number, string]> = []
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!solid(x, y)) continue
      if (y > 0 && !solid(x, y - 1)) marks.push([x, y, top])
      else if (x > 0 && !solid(x - 1, y)) marks.push([x, y, side])
      else if (right && x < this.w - 1 && !solid(x + 1, y)) marks.push([x, y, right])
    }
    for (const [x, y, c] of marks) this.r(c, x, y)
    return this
  }

  /** The same picture on a card one pixel larger all round. */
  mounted(c: string): Pix {
    const p = new Pix(this.w + 2, this.h + 2)
    const s = new Pix(this.w, this.h)
    s.put(this, 0, 0).tint(c)
    for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) p.put(s, x, y)
    return p.put(this, 1, 1)
  }
}
