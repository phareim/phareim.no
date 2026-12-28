/**
 * The lightbox: a wood cut in sheets.
 *
 * A wood is one mass, not a field of trees. Every pixel of it knows how far it is to open ground, and the mass is cut
 * into stacked sheets along those distances: leaf litter on the ground, then crowns, each sheet further in and higher
 * than the one below. A sheet is the union of leaf-clump discs, so its edge comes out scalloped and never repeats;
 * spruce country gets pointed clumps. Between two sheets there is a gap. In some stretches a lamp stands in it and its
 * light lies on the lower sheet, in others only the upper sheet's shade does. Deep in a big wood the sheets dip to a
 * hollow with a lamp at the bottom, and the highest sheets have small shapes cut out of them.
 *
 * Pure and deterministic: map tiles in, ink numbers (`forestInk.ts`) out, 16 × 16 px blocks, one a tile and sheet, and
 * only those that can be seen. Everything is a function of map pixels, so the art is stable while the camera moves and
 * chunk borders match.
 */
import { GLOW_STEPS, glowInk, INK, SHEETS, Sheet, sheetInk } from './forestInk'

export const PX = 16

/** Height of each sheet over the ground, in tiles. */
export const SHEET_Y: readonly number[] = [0.1, 0.66, 1.06, 1.42, 1.74, 2.02]
/** How far in from open ground each sheet begins, in pixels. */
const INSET: readonly number[] = [0, 9, 20, 33, 48, 66]
/** Smallest and largest leaf clump of each sheet, in pixels. */
const CLUMP: ReadonlyArray<readonly [number, number]> = [[4, 6], [6, 8], [7, 10], [8, 12], [9, 13], [10, 14]]
/** How much each sheet's edge wanders. */
const WANDER: readonly number[] = [0, 2, 4, 7, 9, 12]

/** Deterministic hash, 0..1. */
export function rnd(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1440662683)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** Smooth noise, 0..1, one cell to `size` px. */
export function drift(x: number, y: number, size: number, salt: number): number {
  const fx = x / size
  const fy = y / size
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const u = fx - x0
  const v = fy - y0
  const su = u * u * (3 - 2 * u)
  const sv = v * v * (3 - 2 * v)
  const a = rnd(x0, y0, salt)
  const b = rnd(x0 + 1, y0, salt)
  const c = rnd(x0, y0 + 1, salt)
  const d = rnd(x0 + 1, y0 + 1, salt)
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv
}

/** A row of it: `out[i]` is `drift(x + i, y, size, salt)` to the last bit, for a fraction of the price: the corners of a cell are thrown once. */
export function driftRow(x: number, y: number, size: number, salt: number, n: number, out: Float64Array): void {
  const fy = y / size
  const y0 = Math.floor(fy)
  const v = fy - y0
  const sv = v * v * (3 - 2 * v)
  let cell = NaN
  let a = 0
  let b = 0
  let c = 0
  let d = 0
  for (let i = 0; i < n; i++) {
    const fx = (x + i) / size
    const x0 = Math.floor(fx)
    if (x0 !== cell) {
      a = cell === x0 - 1 ? b : rnd(x0, y0, salt)
      c = cell === x0 - 1 ? d : rnd(x0, y0 + 1, salt)
      b = rnd(x0 + 1, y0, salt)
      d = rnd(x0 + 1, y0 + 1, salt)
      cell = x0
    }
    const u = fx - x0
    const su = u * u * (3 - 2 * u)
    out[i] = a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Ordered dither threshold at a map pixel, 0..1. */
const bayer = (x: number, y: number): number => (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16

/** Is this stretch of the wood spruce country (pointed cuts, spruces along its edge)? */
export const spruceland = (px: number, py: number): boolean => drift(px, py, 150, 41) > 0.56

export interface Hollow { x: number; y: number; hue: number; r: number }

/** The wood of one map: which tiles are trees, and how deep in the wood any pixel is. */
export interface Wood {
  cols: number
  rows: number
  is(col: number, row: number): boolean
  /** Distance to open ground in px, hollows dug out of it. Negative outside. */
  depth(px: number, py: number): number
  /** The same without the hollows and the kept-clear spots. */
  plain(px: number, py: number): number
  hollows: readonly Hollow[]
  /** Is there wood in this rectangle of tiles? */
  any(col: number, row: number, w: number, h: number): boolean
}

const STEP = 4
const PAD = 6

/** Squared distance transform of one line (Felzenszwalb and Huttenlocher). */
function edt1(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array): void {
  let k = 0
  v[0] = 0
  z[0] = -1e20
  z[1] = 1e20
  for (let q = 1; q < n; q++) {
    let s = 0
    for (;;) {
      const p = v[k]!
      s = (f[q]! + q * q - (f[p]! + p * p)) / (2 * q - 2 * p)
      if (s > z[k]! || k === 0) break
      k--
    }
    if (s <= z[k]!) { v[k] = q; z[k + 1] = 1e20; if (k === 0) z[0] = -1e20; continue }
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = 1e20
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++
    const p = v[k]!
    d[q] = (q - p) * (q - p) + f[p]!
  }
}

/**
 * @param isTree the map's own tree tiles.
 * @param clear tiles in the wood where something stands (a lamp, a machine): the sheets keep off them.
 */
export function readWood(cols: number, rows: number, isTree: (col: number, row: number) => boolean, clear: ReadonlyArray<readonly [number, number]> = []): Wood {
  const mask = new Uint8Array(cols * rows)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (isTree(x, y)) mask[y * cols + x] = 1
  const is = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && mask[y * cols + x] === 1
  // Beyond the map its last row goes on, so no sheet comes down along the map's own edge.
  const goes = (x: number, y: number) => mask[Math.max(0, Math.min(rows - 1, y)) * cols + Math.max(0, Math.min(cols - 1, x))] === 1

  const per = PX / STEP
  const w = (cols + PAD * 2) * per
  const h = (rows + PAD * 2) * per
  const g = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const ty = Math.floor(y / per) - PAD
    for (let x = 0; x < w; x++) g[y * w + x] = goes(Math.floor(x / per) - PAD, ty) ? 1e9 : 0
  }
  const n = Math.max(w, h)
  const f = new Float32Array(n)
  const d = new Float32Array(n)
  const v = new Int32Array(n)
  const z = new Float32Array(n + 1)
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x]!
    edt1(f, h, d, v, z)
    for (let y = 0; y < h; y++) g[y * w + x] = d[y]!
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x]!
    edt1(f, w, d, v, z)
    for (let x = 0; x < w; x++) g[y * w + x] = Math.min(400, Math.sqrt(d[x]!) * STEP - STEP / 2)
  }
  const read = (q: Float32Array) => (px: number, py: number): number => {
    const gx = Math.max(0, Math.min(w - 1.001, px / STEP + PAD * per - 0.5))
    const gy = Math.max(0, Math.min(h - 1.001, py / STEP + PAD * per - 0.5))
    const x0 = Math.floor(gx)
    const y0 = Math.floor(gy)
    const u = gx - x0
    const t = gy - y0
    const i = y0 * w + x0
    return (q[i]! * (1 - u) + q[i + 1]! * u) * (1 - t) + (q[i + w]! * (1 - u) + q[i + w + 1]! * u) * t
  }
  const plain = read(g)

  // Hollows: at most one to a patch of 9 × 7 tiles, where the wood is deep enough to have an inside.
  const hollows: Hollow[] = []
  for (let gy = 0; gy * 7 < rows; gy++) {
    for (let gx = 0; gx * 9 < cols; gx++) {
      const x = (gx * 9 + 1.5 + rnd(gx, gy, 51) * 6) * PX
      const y = (gy * 7 + 1.5 + rnd(gx, gy, 52) * 4) * PX
      if (rnd(gx, gy, 53) > 0.7 || x >= cols * PX || y >= rows * PX || plain(x, y) < 44) continue
      const k = rnd(gx, gy, 54)
      hollows.push({ x: Math.round(x), y: Math.round(y), hue: k < 0.42 ? 0 : k < 0.78 ? 1 : 2, r: 11 + Math.floor(rnd(gx, gy, 55) * 5) })
    }
  }

  // The hollows and the kept-clear spots, pressed into a second field.
  const dug = g.slice()
  const press = (cx: number, cy: number, reach: number, at: (dx: number, dy: number) => number) => {
    const x0 = Math.max(0, Math.floor((cx - reach) / STEP) + PAD * per)
    const x1 = Math.min(w - 1, Math.ceil((cx + reach) / STEP) + PAD * per)
    const y0 = Math.max(0, Math.floor((cy - reach) / STEP) + PAD * per)
    const y1 = Math.min(h - 1, Math.ceil((cy + reach) / STEP) + PAD * per)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const q = dug[y * w + x]!
        if (q > 6) dug[y * w + x] = Math.min(q, 7 + Math.max(0, at((x - PAD * per + 0.5) * STEP - cx, (y - PAD * per + 0.5) * STEP - cy)))
      }
    }
  }
  for (const o of hollows) press(o.x, o.y, 104, (dx, dy) => (Math.hypot(dx, dy * 1.15) - o.r) * 1.35)
  for (const [x, y] of clear) if (is(x, y)) press((x + 0.5) * PX, (y + 0.5) * PX, 90, (dx, dy) => (Math.hypot(dx, dy) - 9) * 1.3)
  const depth = read(dug)

  return {
    cols, rows, is, depth, plain, hollows,
    any(col, row, cw, ch) {
      for (let y = Math.max(0, row); y < Math.min(rows, row + ch); y++) for (let x = Math.max(0, col); x < Math.min(cols, col + cw); x++) if (mask[y * cols + x]) return true
      return false
    },
  }
}

/** Shapes cut out of the high sheets. `#` is cut away. */
const STENCILS: ReadonlyArray<readonly string[]> = [
  ['...##..', '..##...', '.##....', '.##....', '.##....', '..##..#', '...###.'], // a moon
  ['.......#', '....###.', '..#####.', '.######.', '.#####..', '.####...', '#.......'], // a leaf
  ['.##....##.', '####..####', '.##....##.'], // somebody looking
  ['..###..', '.#####.', '##.#.##', '#######', '##.#.##', '.#####.', '..###..'], // a hub, six teeth
  ['...#...', '...#...', '.#####.', '...#...', '..#.#..', '.#...#.'], // a star, or a person
  ['.#.....#.', '###...###', '.#######.', '...###...', '...###...', '..##.##..'], // a moth
  ['#..#..#', '#..#..#', '#..#..#', '#######', '...#...', '...#...'], // a fern, or a fork
]

interface Cut { x: number; y: number; w: number; h: number; rows: readonly string[]; sheet: number }

/** The shapes cut from the wood's roof: one at most to a patch of 4 × 4 tiles, only in a sheet that is the topmost there. */
export function cutsIn(wood: Wood): Cut[] {
  const out: Cut[] = []
  for (let gy = 0; gy * 4 < wood.rows; gy++) {
    for (let gx = 0; gx * 4 < wood.cols; gx++) {
      if (rnd(gx, gy, 61) > 0.62) continue
      const x = Math.round((gx * 4 + 0.8 + rnd(gx, gy, 62) * 2.4) * PX)
      const y = Math.round((gy * 4 + 0.8 + rnd(gx, gy, 63) * 2.4) * PX)
      if (x >= wood.cols * PX || y >= wood.rows * PX) continue
      const rows = STENCILS[Math.floor(rnd(gx, gy, 64) * STENCILS.length)]!
      const w = rows[0]!.length
      const h = rows.length
      let least = 1e9
      let most = -1e9
      for (const [ox, oy] of [[-w, -h], [w, -h], [0, 0], [-w, h], [w, h]] as const) {
        const q = wood.depth(x + ox * 0.6, y + oy * 0.6)
        least = Math.min(least, q)
        most = Math.max(most, q)
      }
      for (let i = SHEETS - 1; i >= 2; i--) {
        if (least < INSET[i]! + 7) continue
        if (i + 1 < SHEETS && most > INSET[i + 1]! + 7) break
        out.push({ x: x - (w >> 1), y: y - (h >> 1), w, h, rows, sheet: i })
        break
      }
    }
  }
  return out
}

/** One tile of one sheet: `at` is the block's place in the ink buffer given to `emit`. */
export type EmitBlock = (sheet: number, col: number, row: number, ink: Uint8Array, stride: number, offset: number) => void

const EDGE = 26
const FAR = 99

interface Rect { x0: number; y0: number; x1: number; y1: number }
/** Nothing in the art looks further than this for an edge. */
const NEAR = 20

/** Chamfer distance (3-4, returned in px, 20 at most) from every pixel of a rectangle to the nearest pixel where `mask === want`. */
function nearTo(mask: Uint8Array, want: number, n: number, at: Rect, out: Uint8Array): void {
  const CAP = 60
  const x0 = Math.max(1, at.x0 - NEAR)
  const x1 = Math.min(n - 1, at.x1 + NEAR)
  const y0 = Math.max(1, at.y0 - NEAR)
  const y1 = Math.min(n - 1, at.y1 + NEAR)
  for (let y = y0 - 1; y <= y1; y++) for (let i = y * n + x0 - 1; i <= y * n + x1; i++) out[i] = mask[i] === want ? 0 : CAP
  for (let y = y0; y < y1; y++) {
    const end = y * n + x1
    let left = CAP
    for (let i = y * n + x0; i < end; i++) {
      let v = out[i]!
      if (v !== 0) {
        if (left + 3 < v) v = left + 3
        let q = out[i - n]! + 3
        if (q < v) v = q
        q = out[i - n - 1]! + 4
        if (q < v) v = q
        q = out[i - n + 1]! + 4
        if (q < v) v = q
        out[i] = v
      }
      left = v
    }
  }
  for (let y = y1 - 1; y >= y0; y--) {
    const end = y * n + x0
    let right = CAP
    for (let i = y * n + x1 - 1; i >= end; i--) {
      let v = out[i]!
      if (v !== 0) {
        if (right + 3 < v) v = right + 3
        let q = out[i + n]! + 3
        if (q < v) v = q
        q = out[i + n + 1]! + 4
        if (q < v) v = q
        q = out[i + n - 1]! + 4
        if (q < v) v = q
        out[i] = v
      }
      right = v
    }
  }
  for (let y = y0; y < y1; y++) for (let i = y * n + x0; i < y * n + x1; i++) out[i] = ((out[i]! + 1) * 171) >> 9
}

interface Clump { half: number; side: number; at: Uint8Array }
const clumpBook = new Map<number, Clump>()
/** A leaf clump as pixels, 1 its face and 2 its outer line; round, or the seven points a spruce has from above. */
function clump(r: number, star: boolean, turn: number): Clump {
  const q = Math.round(r * 2)
  const t = star ? 1 + Math.floor(turn * 8) : 0
  const key = q * 16 + t
  let c = clumpBook.get(key)
  if (c) return c
  const rr = q / 2
  const half = Math.ceil(rr)
  const side = half * 2 + 1
  c = { half, side, at: new Uint8Array(side * side) }
  for (let y = -half; y <= half; y++) {
    for (let x = -half; x <= half; x++) {
      const d2 = x * x + y * y
      if (d2 > rr * rr + 0.6) continue
      let far = rr
      if (star && d2 > rr * rr * 0.3) far = rr * (0.66 + 0.38 * Math.abs(((((Math.atan2(y, x) / 6.283 + t / 8) * 7) % 1 + 1) % 1) * 2 - 1))
      if (star && Math.sqrt(d2) > far) continue
      c.at[(y + half) * side + x + half] = Math.sqrt(d2) > far - 1.3 ? 2 : 1
    }
  }
  clumpBook.set(key, c)
  return c
}

interface Leafy { x: number; y: number; r: number; k: number; turn: number; on: number }

/**
 * Thin a crowd of clumps: the strongest stays and clears its surroundings, then the strongest of what is left, four
 * rounds of it. `on`: 1 stays, -1 gone, 0 not settled.
 */
function settle(line: readonly Leafy[], spread: number): void {
  const cells = new Map<number, Leafy[]>()
  const key = (x: number, y: number) => Math.floor(y / spread) * 4096 + Math.floor(x / spread)
  for (const c of line) {
    const q = cells.get(key(c.x, c.y))
    if (q) q.push(c)
    else cells.set(key(c.x, c.y), [c])
  }
  const near = line.map(c => {
    const out: Leafy[] = []
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      for (const o of cells.get(key(c.x + u * spread, c.y + v * spread)) ?? []) if (o !== c && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < spread * spread) out.push(o)
    }
    return out
  })
  const stay: number[] = []
  for (let round = 0; round < 4; round++) {
    stay.length = 0
    line.forEach((c, i) => { if (c.on === 0 && !near[i]!.some(o => o.on === 0 && o.k > c.k)) stay.push(i) })
    for (const i of stay) line[i]!.on = 1
    for (const i of stay) for (const o of near[i]!) if (o.on === 0) o.on = -1
  }
}

/** Lay one sheet into `m`: the body of it, and the leaf clumps that make its edge. False if there is none here. */
function stamp(wood: Wood, depth: Float32Array, least: number, most: number, n: number, ox: number, oy: number, salt: number, inset: number, rMin: number, rMax: number, wander: number, over: number, m: Uint8Array): boolean {
  // All of it past this sheet's edge, or none of it there yet.
  if (most < inset + rMin - over - wander - 1) return false
  if (least > inset + rMax * 2 + wander + 8) { m.fill(1); return true }
  let any = false
  const wob = (x: number, y: number) => wander ? (drift(x, y, 58, 11 + salt % 20) * 2 - 1) * wander : 0
  const body = inset + rMax * 0.86
  // A hand never cuts straight, not even between two lobes.
  const shake = salt === 0 ? 0 : 3
  const cut = (x: number, y: number, q: number) => q + wob(x, y) + (drift(x, y, 9, 31 + salt) - 1) * shake >= body
  // Does the body reach well into this clump? One with no sheet behind it would be a lone button on the litter.
  const held = (c: Leafy) => {
    for (let i = 0; i < 9; i++) {
      const x = i < 8 ? c.x + Math.cos(i * 0.785) * c.r * 0.7 : c.x
      const y = i < 8 ? c.y + Math.sin(i * 0.785) * c.r * 0.7 : c.y
      if (cut(x, y, wood.depth(x, y))) return true
    }
    return false
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const q = depth[y * n + x]!
      if (q < body - wander) continue
      if (q >= body + wander + shake || cut(ox + x, oy + y, q)) { m[y * n + x] = 1; any = true }
    }
  }
  // The clumps stand in a line along the edge, near enough a radius and a half apart, so each shows as a lobe.
  const gap = salt === 0 ? 5 : Math.max(5, Math.round(rMin * 0.8))
  // Four rounds of settling reach this far: the same clumps come out whichever chunk asks.
  const reach = salt === 0 ? rMax : Math.ceil(rMax * 5.6)
  const line: Leafy[] = []
  for (let gy = Math.floor((oy - reach) / gap); gy * gap < oy + n + reach; gy++) {
    for (let gx = Math.floor((ox - reach) / gap); gx * gap < ox + n + reach; gx++) {
      const x = gx * gap + Math.floor(rnd(gx, gy, 121 + salt) * gap)
      const y = gy * gap + Math.floor(rnd(gx, gy, 151 + salt) * gap)
      const deep = wood.depth(x, y)
      if (deep < inset + rMin - over - wander || deep > inset + rMax + 6 + wander) continue
      const r = rMin + rnd(gx, gy, 181 + salt) * (rMax - rMin)
      const lie = deep + wob(x, y) - inset - r
      if (lie < -over || lie > (salt === 0 ? 6 : 4)) continue
      line.push({ x, y, r, k: rnd(gx, gy, 241 + salt), turn: rnd(gx, gy, 211), on: salt === 0 ? 1 : 0 })
    }
  }
  if (salt !== 0) settle(line, rMax * 1.12)
  for (const c of line) {
    if (c.on !== 1) continue
    if (salt !== 0 && !held(c)) continue
    if (c.x + c.r < ox || c.y + c.r < oy || c.x - c.r > ox + n || c.y - c.r > oy + n) continue
    any = true
    // A spruce from above is a star.
    const star = salt > 0 && spruceland(c.x, c.y) && !wood.hollows.some(o => Math.hypot(o.x - c.x, o.y - c.y) < 60)
    const { half, side, at } = clump(c.r, star, c.turn)
    for (let y = Math.max(0, oy - c.y + half); y < side; y++) {
      const my = c.y - half + y - oy
      if (my >= n) break
      for (let x = Math.max(0, ox - c.x + half); x < side; x++) {
        const mx = c.x - half + x - ox
        if (mx >= n) break
        if (at[y * side + x]) m[my * n + mx] = 1
      }
    }
  }
  if (any && salt !== 0) heal(m, n)
  return any
}

/** Close the pinholes a knife could not have cut: a gap of under 7 px both across and down is card. */
function heal(m: Uint8Array, n: number): void {
  const shut: number[] = []
  for (let y = 7; y < n - 7; y++) {
    let last = -99
    for (let x = 0, k = y * n; x < n; x++, k++) {
      if (!m[k]) continue
      const gap = x - last - 1
      last = x
      if (gap === 0 || gap > 6) continue
      for (let h = k - gap; h < k; h++) {
        let up = 1
        while (up < 7 && !m[h - up * n]) up++
        let down = 1
        while (down < 7 && !m[h + down * n]) down++
        if (up + down < 8) shut.push(h)
      }
    }
  }
  for (const k of shut) m[k] = 1
}

export interface SheetStyle { lit: number; hues: readonly [number, number, number] }

/** Print every visible block of the wood in the `size` × `size` tiles from (col0, row0). */
export function printSheets(wood: Wood, cuts: readonly Cut[], style: SheetStyle, col0: number, row0: number, size: number, emit: EmitBlock): void {
  if (!wood.any(col0, row0, size, size)) return
  const n = size * PX + EDGE * 2
  const ox = col0 * PX - EDGE
  const oy = row0 * PX - EDGE
  const masks: Uint8Array[] = []
  const used: boolean[] = []
  const plies: Array<Uint8Array | null> = Array.from({ length: SHEETS }, () => null)

  // Where the wood lies, so a sheet never hangs over the road.
  const depth = new Float32Array(n * n)
  let least = 1e9
  let most = -1e9
  for (let y = 0, k = 0; y < n; y++) {
    for (let x = 0; x < n; x++, k++) {
      const d = wood.depth(ox + x + 0.5, oy + y + 0.5)
      depth[k] = d
      if (d < least) least = d
      if (d > most) most = d
    }
  }

  for (let i = 0; i < SHEETS; i++) {
    const m = new Uint8Array(n * n)
    masks.push(m)
    let any = false
    const inset = INSET[i]!
    const [rMin, rMax] = CLUMP[i]!
    const wander = WANDER[i]!
    if (stamp(wood, depth, least, most, n, ox, oy, i, inset, rMin, rMax, wander, i === 0 ? 1 : 2, m)) any = true
    if (i > 0 && any) {
      // The same card laid once more on itself, further in: it has no height of its own, only a line and a shade.
      const p = new Uint8Array(n * n)
      if (stamp(wood, depth, least, most, n, ox, oy, i + 20, inset + 8 + i, rMin - 1, rMax - 1, wander, 1, p)) plies[i] = p
    }
    if (i === 0) {
      // The litter is the wood's own footprint: a pixel over the line at most, so what may be walked on is plain.
      for (let k = 0; k < m.length; k++) if (m[k] && depth[k]! < -1) m[k] = 0
    }
    used.push(any)
  }
  // The shapes cut out, and where their lamp falls on the sheet below (the camera looks in from the south).
  const lamp = new Uint8Array(n * n)
  const lampOn: Uint8Array[] = []
  for (let i = 0; i < SHEETS; i++) lampOn.push(lamp)
  let ownLamps = false
  for (const c of cuts) {
    if (c.x + c.w + 8 < ox || c.y + c.h + 8 < oy || c.x - 8 >= ox + n || c.y - 16 >= oy + n) continue
    if (!ownLamps) { ownLamps = true; for (let i = 0; i < SHEETS; i++) lampOn[i] = new Uint8Array(n * n) }
    const m = masks[c.sheet]!
    const below = lampOn[c.sheet - 1]!
    const drop = Math.round((SHEET_Y[c.sheet]! - SHEET_Y[c.sheet - 1]!) * 0.84 * PX)
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      if (c.rows[y]![x] !== '#') continue
      const mx = c.x + x - ox
      const my = c.y + y - oy
      if (mx >= 0 && my >= 0 && mx < n && my < n) m[my * n + mx] = 0
    }
    const hue = hueAt(wood, c.x, c.y, style.hues)
    const mx = c.x + c.w / 2 - ox
    const my = c.y + c.h / 2 - oy - drop
    const rx = c.w / 2 + 5
    const ry = c.h / 2 + 5
    for (let y = Math.max(0, Math.floor(my - ry)); y < Math.min(n, my + ry); y++) {
      for (let x = Math.max(0, Math.floor(mx - rx)); x < Math.min(n, mx + rx); x++) {
        const e = Math.hypot((x - mx) / rx, (y - my) / ry)
        if (e < 1) below[y * n + x] = 1 + hue * 8 + (e < 0.5 ? 1 : e < 0.8 ? 2 : 3)
      }
    }
  }

  const inside = new Uint8Array(n * n)
  const toUpper = new Uint8Array(n * n)
  const inUpper = new Uint8Array(n * n)
  const ink = new Uint8Array(n * n)
  const { lit, hues } = style
  const light = lightOf(wood, ox, oy, n)

  for (let i = 0; i < SHEETS; i++) {
    if (!used[i]) continue
    const m = masks[i]!
    const up = i + 1 < SHEETS && used[i + 1] ? masks[i + 1]! : null
    // Most of a sheet lies under the next one: find the blocks somebody can see, and print those.
    const rise = SHEET_Y[i + 1] === undefined ? 0 : SHEET_Y[i + 1]! - SHEET_Y[i]!
    const open: Array<readonly [number, number]> = []
    const at: Rect = { x0: n, y0: n, x1: 0, y1: 0 }
    for (let row = 0; row < size && row0 + row < wood.rows; row++) {
      for (let col = 0; col < size && col0 + col < wood.cols; col++) {
        const x0 = EDGE + col * PX
        const y0 = EDGE + row * PX
        if (!seen(m, up, n, x0, y0, rise)) continue
        open.push([col, row])
        at.x0 = Math.min(at.x0, x0); at.x1 = Math.max(at.x1, x0 + PX)
        at.y0 = Math.min(at.y0, y0); at.y1 = Math.max(at.y1, y0 + PX)
      }
    }
    if (!open.length) continue
    nearTo(m, 0, n, at, inside)
    if (up) { nearTo(up, 1, n, at, toUpper); nearTo(up, 0, n, at, inUpper) }
    const lamps = lampOn[i]!
    ink.fill(0)
    for (let y = at.y0 - 4; y < at.y1 + 4; y++) {
      for (let x = at.x0 - 4; x < at.x1 + 4; x++) {
        const k = y * n + x
        if (!m[k]) continue
        const wx = ox + x
        const wy = oy + y
        const e = inside[k]!
        const b = bayer(wx, wy)
        if (e <= 1) { ink[k] = sheetInk(i, Sheet.Edge); continue }
        const u = up ? (up[k] ? 0 : toUpper[k]!) : FAR
        // Light through a cut in the sheet above.
        const through = lamps[k]!
        if (through) {
          const q = (through - 1) & 7
          ink[k] = glowInk((through - 1) >> 3, q === 1 ? 0 : q === 2 ? 1 : 2)
          continue
        }
        if (u < 9) {
          // Under the next sheet's edge: a lamp, or shade.
          const deepIn = up && up[k] ? inUpper[k]! : 0
          if (deepIn > 16) { ink[k] = sheetInk(i, Sheet.Dark); continue }
          const glow = light.strength(x, y, i, lit)
          if (glow > 0) {
            const hue = light.hue(x, y, hues)
            // Brightest right under the rim, a step fainter every other pixel out over the open card.
            const s = (deepIn ? 0.1 + deepIn * 0.14 : 0.45 + u * 0.52) + (1 - glow) * 2.4
            const step = Math.floor(s + (s > 2 ? b * 0.8 : 0.4))
            if (step < GLOW_STEPS) { ink[k] = glowInk(hue, step); continue }
          }
          if (u + b * 2 < 3.4) { ink[k] = sheetInk(i, deepIn > 4 ? Sheet.Dark : Sheet.Shade); continue }
          if (u + b * 3 < 6) { ink[k] = sheetInk(i, Sheet.Deep); continue }
        }
        // The open face of the sheet: a lit step along the rim that looks up-left, then flat card, then dimmer.
        const nw = !m[k - 2 * n - 2] || !m[k - 2 * n] || !m[k - 2]
        if (e <= 3 && nw) { ink[k] = sheetInk(i, Sheet.Lit); continue }
        const se = !m[k + 2 * n + 2] || !m[k + 2 * n]
        if (e <= 2 && se) { ink[k] = sheetInk(i, Sheet.Shade); continue }
        const p = plies[i]
        if (p) {
          if (p[k] && (!p[k - n] || !p[k - 1])) { ink[k] = sheetInk(i, Sheet.Lit); continue }
          if (!p[k] && (p[k - n] || p[k - 1] || p[k - n - 1])) { ink[k] = sheetInk(i, Sheet.Shade); continue }
        }
        ink[k] = sheetInk(i, Sheet.Body)
      }
    }
    if (i > 0) crowns(i, ox, oy, n, at, ink)
    leafMarks(i, ox, oy, n, m, inside, up ? toUpper : null, ink)

    for (const [col, row] of open) emit(i, col0 + col, row0 + row, ink, n, (EDGE + row * PX) * n + EDGE + col * PX)
  }
}

/** Which lamp burns here: one colour to a neighbourhood. */
const hueFrom = (k: number, hues: readonly [number, number, number]): number => {
  const t = Math.max(0, Math.min(1, (k - 0.2) / 0.6))
  return t < hues[0] ? 0 : t < hues[0] + hues[2] ? 2 : 1
}
const hueField = (x: number, y: number): number => drift(x, y, 250, 71) * 0.9 + drift(x, y, 60, 73) * 0.1
export function hueAt(wood: Wood, x: number, y: number, hues: readonly [number, number, number]): number {
  for (const o of wood.hollows) if (Math.hypot(x - o.x, y - o.y) < 52) return o.hue
  return hueFrom(hueField(x, y), hues)
}

interface Light {
  /** How strong the lamp in the gap over sheet `sheet` is at a pixel of the buffer, 0..1. */
  strength(x: number, y: number, sheet: number, lit: number): number
  hue(x: number, y: number, hues: readonly [number, number, number]): number
}

/**
 * The lamps of one buffer. They stand in stretches, fewer the higher up, and in every hollow. The fields are smooth, so
 * they are read off a grid of 4 px.
 */
function lightOf(wood: Wood, ox: number, oy: number, n: number): Light {
  const near = wood.hollows.filter(o => o.x > ox - 60 && o.y > oy - 60 && o.x < ox + n + 60 && o.y < oy + n + 60)
  const g = (n >> 2) + 2
  const field = (at: (x: number, y: number) => number) => {
    const f = new Float32Array(g * g)
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) f[y * g + x] = at(ox + x * 4, oy + y * 4)
    return (x: number, y: number): number => {
      const i = (y >> 2) * g + (x >> 2)
      const u = (x & 3) / 4
      const v = (y & 3) / 4
      return (f[i]! * (1 - u) + f[i + 1]! * u) * (1 - v) + (f[i + g]! * (1 - u) + f[i + g + 1]! * u) * v
    }
  }
  const wide = field((x, y) => drift(x, y, 230, 80) * 0.28 + 0.06)
  const hue = field(hueField)
  const own: Array<((x: number, y: number) => number) | undefined> = []
  return {
    strength(x, y, sheet, lit) {
      let k = 0
      for (const o of near) {
        const d2 = (ox + x - o.x) ** 2 + (oy + y - o.y) ** 2
        if (d2 < 58 * 58) k = Math.max(k, 1.25 - Math.sqrt(d2) / (62 - sheet * 9))
      }
      const at = (own[sheet] ??= field((a, b) => drift(a, b, 92, 81 + sheet) * 0.72))(x, y) + wide(x, y)
      const need = 0.83 - 0.38 * lit * LAMPS[sheet]!
      return Math.min(1, Math.max(k, (at - need) * 5))
    },
    hue(x, y, hues) {
      for (const o of near) if ((ox + x - o.x) ** 2 + (oy + y - o.y) ** 2 < 52 * 52) return o.hue
      return hueFrom(hue(x, y), hues)
    },
  }
}
/** How willingly a lamp stands in the gap over each sheet. */
const LAMPS: readonly number[] = [1, 0.9, 0.75, 0.6, 0.5, 0]

/**
 * The crowns under the paper: on the open face of a sheet, scallops of leaves pressed into the card, each row over the
 * one south of it, in two tones a hair apart. From afar it is one calm colour, near by it is a wood and not a pond.
 */
function crowns(sheet: number, ox: number, oy: number, n: number, on: Rect, ink: Uint8Array): void {
  const body = sheetInk(sheet, Sheet.Body)
  const deep = sheetInk(sheet, Sheet.Deep)
  const gx0 = 15 + sheet
  const gy0 = 8 + (sheet >> 1)
  const to = Math.floor((oy + on.y1 + 14) / gy0)
  for (let gy = to; gy * gy0 >= oy + on.y0 - 14; gy--) {
    for (let gx = Math.floor((ox + on.x0 - 14) / gx0) - 1; gx * gx0 < ox + on.x1 + 14; gx++) {
      const cx = gx * gx0 + ((gy & 1) * gx0 >> 1) + Math.floor(rnd(gx, gy, 221 + sheet) * 5) - 2
      const cy = gy * gy0 + Math.floor(rnd(gx, gy, 231 + sheet) * 4) - 2
      const { half, side, at } = clump(8 + sheet * 0.5 + rnd(gx, gy, 236 + sheet) * 2, spruceland(cx, cy), rnd(gx, gy, 211))
      // In loose drifts: between them the card is bare and the eye rests.
      const drawn = drift(cx, cy, 64, 215 + sheet) > 0.12 + sheet * 0.07
      for (let y = Math.max(0, oy + on.y0 - cy + half); y < side; y++) {
        const my = cy - half + y - oy
        if (my >= on.y1) break
        for (let x = Math.max(0, ox + on.x0 - cx + half); x < side; x++) {
          const mx = cx - half + x - ox
          if (mx >= on.x1) break
          const a = at[y * side + x]!
          if (!a) continue
          const k = my * n + mx
          const c = ink[k]!
          if (c !== body && c !== deep) continue
          ink[k] = drawn && a === 2 && y > half * 1.15 ? deep : body
        }
      }
    }
  }
}

/** Leaf marks on the open card: small, in loose drifts near the rim, none further in. */
function leafMarks(sheet: number, ox: number, oy: number, n: number, m: Uint8Array, inside: Uint8Array, toUpper: Uint8Array | null, ink: Uint8Array): void {
  const gap = 7 + sheet
  for (let gy = Math.floor(oy / gap); gy * gap < oy + n; gy++) {
    for (let gx = Math.floor(ox / gap); gx * gap < ox + n; gx++) {
      const wx = gx * gap + Math.floor(rnd(gx, gy, 91 + sheet) * gap)
      const wy = gy * gap + Math.floor(rnd(gx, gy, 96 + sheet) * gap)
      if (drift(wx, wy, 44, 90 + sheet) < 0.5 + sheet * 0.035) continue
      const x = wx - ox
      const y = wy - oy
      if (x < 3 || y < 3 || x >= n - 4 || y >= n - 4) continue
      const k = y * n + x
      if (!m[k] || inside[k]! < 4 || (toUpper && toUpper[k]! < 6)) continue
      const tone = sheetInk(sheet, Sheet.Mark)
      const kind = rnd(gx, gy, 99)
      if (kind < 0.45) { ink[k] = tone; ink[k + 1] = tone; ink[k - n + 1] = tone; ink[k - n + 2] = tone }
      else if (kind < 0.8) { ink[k] = tone; ink[k + 1] = tone; ink[k + 2] = tone; ink[k + n] = sheetInk(sheet, Sheet.Shade); ink[k + n + 1] = sheetInk(sheet, Sheet.Shade) }
      else if (sheet >= 3) ink[k] = INK.star
      else { ink[k] = tone; ink[k + n + 1] = tone }
    }
  }
}

/** Can any of this block be seen past the sheet above it, from every angle the camera has? */
function seen(m: Uint8Array, up: Uint8Array | null, n: number, x0: number, y0: number, rise: number): boolean {
  let any = false
  for (let y = 0; y < PX && !any; y++) for (let x = 0; x < PX; x++) if (m[(y0 + y) * n + x0 + x]) { any = true; break }
  if (!any || !up) return any
  const south = Math.min(EDGE - 2, Math.ceil(rise * 1.6 * PX) + 1)
  const side = Math.min(EDGE - 2, Math.ceil(rise * 0.7 * PX) + 1)
  for (let y = y0 - 1; y < y0 + PX + south; y++) for (let x = x0 - side; x < x0 + PX + side; x++) if (!up[y * n + x]) return true
  return false
}
