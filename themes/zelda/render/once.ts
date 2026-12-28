/**
 * Eleven seconds of snow, for the only time in this game: what the third word on the letter stones would bring to Riddle
 * Grove. A flake is a square of paper folded three times and cut, as a child does it, and no two are alike; what they are
 * cut from is the clock of that very second, and nobody keeps it. One comes down alone, then two hundred, each to a
 * place of its own on the ground, where they lie pressed flat until they go, the first to land first, and last of all the
 * one on his cap. Painted over the world and under the hearts, in either picture: the caller says where a place in the
 * world is on the screen. A chunk of its own, asked for by nobody yet.
 */
import type { G } from './pics'
import { makeCanvas } from './sheet'

const { round, floor, min, max, sin, abs } = Math

/** How long it is, s; from when there are many; when the last has landed; and from when they go. */
export const ONCE = 11
const MANY = 1.2
const DOWN = 7
const GO = 9.6

export interface OnceFrame {
  /** Seconds into it. */
  t: number
  /** The picture, in the world's own pixels, and where on it a place in the world is (tiles), as this frame has it. */
  w: number
  h: number
  at: (x: number, y: number) => { x: number; y: number }
  /** Who stands in it, himself first, and how high (px): nothing lies on them that lies behind them. */
  folk: ReadonlyArray<{ x: number; y: number; tall: number }>
  reduced: boolean
}
export interface Once { paint: (g: CanvasRenderingContext2D, f: OnceFrame) => void }

/** Numbers from a seed (mulberry32). */
export function numbers(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** How much of the square is paper. */
const weight = (px: Uint8Array) => px.reduce((a, v) => a + v, 0) / px.length
/**
 * One flake, `r` px from its middle to its edge: what the scissors leave of the one wedge a paper is folded to, out again
 * eight ways. Always the two folds, straight and slanting, with teeth out of them, a middle, and at times a ring that ties
 * them together; again if there is hardly any paper left, or hardly a hole in it, or if it is a net and not a star.
 */
export function cut(r: number, rnd: () => number): Uint8Array {
  const n = 2 * r + 1
  const px = new Uint8Array(n * n)
  const put = (x: number, y: number) => {
    if (max(x, y) > r || x < 0 || y < 0 || max(x, y) + min(x, y) * 0.42 > r + 0.6) return
    for (const [u, v] of [[x, y], [y, x]] as const) for (const i of [-u, u]) for (const j of [-v, v]) px[(r + j) * n + r + i] = 1
  }
  for (let tries = 0; tries < 90; tries++) {
    px.fill(0)
    const slant = round(r * (0.58 + rnd() * 0.14))
    for (let i = 0; i <= r; i++) { put(i, 0); if (i <= slant) put(i, i) }
    const mid = floor(rnd() * 3) + (r > 6 ? 1 : 0)
    for (let x = 0; x <= mid; x++) for (let y = 0; y <= x; y++) if (x + y <= mid + (mid > 1 ? 1 : 0)) put(x, y)
    for (let i = r - 1 - floor(rnd() * 2); i >= 2; i -= 2 + floor(rnd() * 2)) {
      const out = rnd() < 0.55
      for (let k = 1 + floor(rnd() * max(1, (r - i) * 0.9 + (r > 6 ? 1 : 0))); k > 0; k--) put(out ? i + k : i, k)
    }
    if (rnd() < 0.6) { const q = 2 + floor(rnd() * (r - 3)); for (let y = 0; y <= q; y++) put(round(q - y * 0.35), y) }
    if (rnd() < 0.75) { const i = max(1, slant - 1 - floor(rnd() * 2)); for (let k = 1 + floor(rnd() * 2); k > 0; k--) put(i + k, i) }
    const paper = weight(px)
    let net = 0
    for (let i = 0; i < n * (n - 1); i++) if (i % n < n - 1 && px[i] === px[i + n + 1] && px[i + 1] === px[i + n] && px[i] !== px[i + 1]) net++
    let heart = 0
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) heart += px[(r + j) * n + r + i]!
    if (paper > 0.26 && paper < (r < 7 ? 0.5 : 0.4) && heart < 23 && net / (n * n) < 0.33 - r * 0.0225) break
  }
  return px
}
/** The same, folded shut about its upright (`w` px either side of it) and pressed flat (`h` px): the paper stays even on both sides. */
function pressed(px: Uint8Array, r: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array((2 * w + 1) * (2 * h + 1))
  const from = (i: number, half: number) => (half ? round((abs(i) * r) / half) * (i < 0 ? -1 : 1) : 0)
  for (let j = -h; j <= h; j++) for (let i = -w; i <= w; i++) out[(j + h) * (2 * w + 1) + i + w] = px[(r + from(j, h)) * (2 * r + 1) + r + from(i, w)]!
  return out
}

interface Flake {
  /** Where it lies in the end (tiles), how large it is, when it is there, and how fast it comes (px a second). */
  x: number
  y: number
  r: number
  down: number
  fall: number
  sway: number
  /** Its place on the sheet, once it is cut. */
  cell: number
  /** The last to go. */
  cap?: true
  /** The first to come. */
  one?: true
}
/** px a cell of the sheet, and flakes a row of it, each in four: open, turning, almost on edge, and as it lies. */
const CELL = 20
const COLS = 8
const POSES = [(r: number) => [r, r], (r: number) => [round(r * 0.6), r], (r: number) => [round(r * 0.25), r], (r: number) => [r, round(r * 0.75)]] as const

/** `seed`: the second it is. `field`: where it snows, in tiles. `stones`: tiles whose letters he has just read, which are left bare. */
export function createOnce(seed: number, field: { x: number; y: number; w: number; h: number }, stones: ReadonlyArray<readonly [number, number]>): Once {
  const rnd = numbers(seed)
  let flakes: Flake[] | null = null
  let sheet: G | null = null
  let cells = 0

  /** Who comes down where. (The near ones larger: a pixel is a pixel, so it is the size that says how far off.) */
  function begin(f: OnceFrame): Flake[] {
    const pace = max(1, f.h / 200)
    const out: Flake[] = []
    const bare = (x: number, y: number) => stones.some(([u, v]) => abs(x - u - 0.5) < 1.15 && abs(y - v - 0.5) < 0.95)
    // One in each square of a loose net, so that they lie apart as cut paper does on a floor and not in heaps.
    const [cols, rows] = [round(field.w * 0.95), round(field.h * 0.95)]
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const [x, y] = [field.x + ((i + 0.5 + (rnd() - 0.5) * 0.9 + (j % 2) * 0.5) * field.w) / cols, field.y + ((j + 0.5 + (rnd() - 0.5) * 0.9) * field.h) / rows]
      if (bare(x, y)) continue
      const size = rnd() * 0.6 + (j / rows) * 0.4
      const r = size > 0.9 ? 9 : size > 0.7 ? 7 : size > 0.4 ? 6 : 5
      const fall = (24 + r * 7) * pace
      const way = max(10, f.at(x, y).y + 20) / fall
      out.push({ x, y, r, fall, sway: rnd() * 6, down: MANY + way + rnd() ** 0.8 * max(0, DOWN - MANY - way), cell: -1 })
    }
    // The first, alone: large, slow, and before his eyes. And one that has him in mind.
    const he = f.folk[0] ?? { x: field.x + field.w / 2, y: field.y + field.h / 2, tall: 16 }
    out.push({ x: he.x + 1.9, y: he.y + 0.7, r: 9, fall: (f.at(he.x, he.y).y + 20) / 2.1, sway: 0, down: 2.1, cell: -1, one: true })
    out.push({ x: 0, y: 0, r: 5, fall: 60 * pace, sway: 2, down: 6.4, cell: -1, cap: true })
    return out.sort((p, q) => p.r - q.r)
  }

  function snip(k: Flake) {
    sheet ??= makeCanvas(COLS * 4 * CELL, Math.ceil(flakes!.length / COLS) * CELL).getContext('2d') as G
    k.cell = cells++
    let paper = cut(k.r, rnd)
    // (Everybody has time to see how the first is made: of a few it is the lightest.)
    if (k.one) for (let i = 0; i < 8; i++) { const other = cut(k.r, rnd); if (weight(other) < weight(paper)) paper = other }
    // Cream where the light comes from, and lilac; the small ones are further off.
    const [lit, shade] = k.r < 6 ? ['#e6def8', '#a89ed0'] : ['#fffaec', '#d0c8ea']
    for (let pose = 0; pose < 4; pose++) {
      const [w, h] = POSES[pose]!(k.r) as [number, number]
      const px = pressed(paper, k.r, w, h)
      const n = 2 * w + 1
      const [x0, y0] = [((k.cell % COLS) * 4 + pose) * CELL, floor(k.cell / COLS) * CELL]
      sheet.fillStyle = '#140c2c'
      for (let i = 0; i < px.length; i++) if (px[i]) sheet.fillRect(x0 + (i % n), y0 + floor(i / n) + 1, 1, 1)
      for (let i = 0; i < px.length; i++) if (px[i]) { sheet.fillStyle = i < n || !px[i - n] ? lit : shade; sheet.fillRect(x0 + (i % n), y0 + floor(i / n), 1, 1) }
    }
  }

  return {
    paint(g, f) {
      if (f.t < 0 || f.t >= ONCE) return
      flakes ??= begin(f)
      // (A few are cut each frame before they are wanted, so that no frame has them all to cut.)
      for (let i = f.reduced ? 12 : 2; i > 0 && cells < flakes.length; i--) { const k = flakes.find(o => o.cell < 0); if (k) snip(k) }
      const soft = g.imageSmoothingEnabled
      g.imageSmoothingEnabled = false
      // (It is paper: it moves on the pose clock, a whole pixel at a time.)
      const t = floor(f.t * 12) / 12
      const stand = f.folk.map(o => ({ ...f.at(o.x, o.y), tall: o.tall, foot: o.y }))
      const he = stand[0]
      for (const lying of [true, false]) for (const k of flakes) {
        const lies = f.reduced || t >= k.down
        if (lies !== lying) continue
        if (f.reduced ? f.t < 0.5 || f.t > GO + 0.6 : t > (k.cap ? ONCE - 0.2 : GO + ((k.down - 2) / (DOWN - 2)) * 1.1)) continue
        if (k.cap && !he) continue
        const to = k.cap ? he! : f.at(k.x, k.y)
        const up = lies ? 0 : (k.down - t) * k.fall
        const y = round(to.y - (k.cap ? he!.tall : 0) - up)
        if (y < -12 || y > f.h + 12) continue
        // Off to the side and back as it comes, and on its place when it is there.
        const x = round(to.x + sin(k.sway + (k.down - t) * 1.7) * min(1, up / 40) * (4 + k.r))
        if (x < -12 || x > f.w + 12) continue
        if (lies && !k.cap && stand.some(o => k.y < o.foot && abs(x - o.x) < 9 + k.r * 0.6 && y < o.y && y > o.y - o.tall - k.r * 0.5)) continue
        if (k.cell < 0) snip(k)
        // Turning over.
        const pose = lies ? 3 : [0, 1, 2, 1][floor(t * 3 + k.sway) % 4]!
        const [w, h] = POSES[pose]!(k.r) as [number, number]
        g.drawImage(sheet!.canvas, ((k.cell % COLS) * 4 + pose) * CELL, floor(k.cell / COLS) * CELL, 2 * w + 1, 2 * h + 2, x - w, y - h, 2 * w + 1, 2 * h + 2)
      }
      g.imageSmoothingEnabled = soft
    },
  }
}
