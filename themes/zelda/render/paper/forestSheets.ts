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
export const SHEET_Y: readonly number[] = [0.1, 0.72, 1.16, 1.56, 1.92]
/** How far in from open ground each sheet begins, in pixels. */
const INSET: readonly number[] = [0, 11, 25, 43, 64]
/** Smallest and largest leaf clump of each sheet, in pixels. */
const CLUMP: ReadonlyArray<readonly [number, number]> = [[4, 6], [5, 8], [6, 10], [7, 12], [8, 13]]
/** How much each sheet's edge wanders. */
const WANDER: readonly number[] = [0, 3, 6, 9, 12]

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
  const plain = (px: number, py: number): number => {
    const gx = Math.max(0, Math.min(w - 1.001, px / STEP + PAD * per - 0.5))
    const gy = Math.max(0, Math.min(h - 1.001, py / STEP + PAD * per - 0.5))
    const x0 = Math.floor(gx)
    const y0 = Math.floor(gy)
    const u = gx - x0
    const t = gy - y0
    const i = y0 * w + x0
    return (g[i]! * (1 - u) + g[i + 1]! * u) * (1 - t) + (g[i + w]! * (1 - u) + g[i + w + 1]! * u) * t
  }

  // Hollows: at most one to a patch of 9 × 7 tiles, where the wood is deep enough to have an inside.
  const hollows: Hollow[] = []
  for (let gy = 0; gy * 7 < rows; gy++) {
    for (let gx = 0; gx * 9 < cols; gx++) {
      const x = (gx * 9 + 1.5 + rnd(gx, gy, 51) * 6) * PX
      const y = (gy * 7 + 1.5 + rnd(gx, gy, 52) * 4) * PX
      if (rnd(gx, gy, 53) > 0.7 || x >= cols * PX || y >= rows * PX || plain(x, y) < 44) continue
      const k = rnd(gx, gy, 54)
      hollows.push({ x: Math.round(x), y: Math.round(y), hue: k < 0.42 ? 0 : k < 0.78 ? 1 : 2, r: 7 + Math.floor(rnd(gx, gy, 55) * 4) })
    }
  }
  const spots = clear.filter(([x, y]) => is(x, y)).map(([x, y]) => [(x + 0.5) * PX, (y + 0.5) * PX] as const)

  const depth = (px: number, py: number): number => {
    let q = plain(px, py)
    if (q <= 6) return q
    for (let i = 0; i < hollows.length; i++) {
      const o = hollows[i]!
      const dx = px - o.x
      const dy = (py - o.y) * 1.15
      const r2 = dx * dx + dy * dy
      if (r2 < 3600) q = Math.min(q, 7 + Math.max(0, Math.sqrt(r2) - o.r) * 1.7)
    }
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i]!
      const dx = px - s[0]
      const dy = py - s[1]
      const r2 = dx * dx + dy * dy
      if (r2 < 1600) q = Math.min(q, 7 + Math.max(0, Math.sqrt(r2) - 9) * 1.3)
    }
    return q
  }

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

interface Cut { x: number; y: number; w: number; h: number; rows: readonly string[]; hue: number; sheet: number }

/** The shapes cut from the wood's roof: one at most to a patch of 4 × 4 tiles, only in a sheet that is the topmost there. */
export function cutsIn(wood: Wood): Cut[] {
  const out: Cut[] = []
  for (let gy = 0; gy * 4 < wood.rows; gy++) {
    for (let gx = 0; gx * 4 < wood.cols; gx++) {
      if (rnd(gx, gy, 61) > 0.5) continue
      const x = Math.round((gx * 4 + 0.8 + rnd(gx, gy, 62) * 2.4) * PX)
      const y = Math.round((gy * 4 + 0.8 + rnd(gx, gy, 63) * 2.4) * PX)
      if (x >= wood.cols * PX || y >= wood.rows * PX) continue
      const rows = STENCILS[Math.floor(rnd(gx, gy, 64) * STENCILS.length)]!
      const w = rows[0]!.length
      const h = rows.length
      let least = 1e9
      let most = -1e9
      for (const [ox, oy] of [[-w, -h], [w, -h], [0, 0], [-w, h], [w, h]] as const) {
        const q = wood.depth(x + ox, y + oy)
        least = Math.min(least, q)
        most = Math.max(most, q)
      }
      for (let i = SHEETS - 1; i >= 2; i--) {
        if (least < INSET[i]! + 11) continue
        if (i + 1 < SHEETS && most > INSET[i + 1]! - 5) break
        const k = drift(x, y, 190, 72)
        out.push({ x: x - (w >> 1), y: y - (h >> 1), w, h, rows, hue: k < 0.46 ? 0 : k < 0.62 ? 2 : 1, sheet: i })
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

/** Chamfer distance (3-4, returned in px) from every pixel to the nearest pixel where `mask === want`. */
function nearTo(mask: Uint8Array, want: number, n: number, out: Uint8Array): void {
  const D1 = 3
  const D2 = 4
  const CAP = 60
  const total = n * n
  for (let i = 0; i < total; i++) out[i] = mask[i] === want ? 0 : CAP
  for (let y = 1; y < n; y++) {
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x
      let v = out[i]!
      if (v === 0) continue
      v = Math.min(v, out[i - 1]! + D1, out[i - n]! + D1, out[i - n - 1]! + D2, out[i - n + 1]! + D2)
      out[i] = v
    }
  }
  for (let y = n - 2; y >= 0; y--) {
    for (let x = n - 2; x > 0; x--) {
      const i = y * n + x
      let v = out[i]!
      if (v === 0) continue
      v = Math.min(v, out[i + 1]! + D1, out[i + n]! + D1, out[i + n + 1]! + D2, out[i + n - 1]! + D2)
      out[i] = v
    }
  }
  for (let i = 0; i < total; i++) out[i] = Math.round(out[i]! / 3)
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

  // Where the wood lies, so a sheet never hangs over the road.
  const depth = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) depth[y * n + x] = wood.depth(ox + x + 0.5, oy + y + 0.5)

  for (let i = 0; i < SHEETS; i++) {
    const m = new Uint8Array(n * n)
    masks.push(m)
    let any = false
    const inset = INSET[i]!
    const [rMin, rMax] = CLUMP[i]!
    const wander = WANDER[i]!
    const wob = (x: number, y: number) => wander ? (drift(x, y, 58, 11 + i) * 2 - 1) * wander : 0
    // The body of the sheet, well inside its edge.
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const q = depth[y * n + x]!
        if (q < inset + rMin - 1 - wander) continue
        if (q + wob(ox + x, oy + y) >= inset + rMax - 2) { m[y * n + x] = 1; any = true }
      }
    }
    // Its clumps.
    const gap = i === 0 ? 5 : rMin + 2
    const reach = rMax + 3
    for (let gy = Math.floor((oy - reach) / gap); gy * gap < oy + n + reach; gy++) {
      for (let gx = Math.floor((ox - reach) / gap); gx * gap < ox + n + reach; gx++) {
        const cx = gx * gap + Math.floor(rnd(gx, gy, 21 + i) * gap)
        const cy = gy * gap + Math.floor(rnd(gx, gy, 31 + i) * gap)
        const r = rMin + rnd(gx, gy, 41 + i) * (rMax - rMin)
        const q = wood.depth(cx, cy)
        const over = i === 0 ? 1 : 2
        const lie = q + wob(cx, cy)
        if (lie < inset + r - over || lie > inset + r * 2 + 8) continue
        any = true
        const pointed = i > 0 && spruceland(cx, cy)
        const ri = Math.ceil(r)
        for (let y = -ri; y <= ri; y++) {
          const my = cy + y - oy
          if (my < 0 || my >= n) continue
          for (let x = -ri; x <= ri; x++) {
            const mx = cx + x - ox
            if (mx < 0 || mx >= n) continue
            const inside = pointed ? Math.abs(x) * 0.95 + Math.abs(y) * 0.95 <= r + 0.6 : x * x + y * y <= r * r + 0.6
            if (inside) m[my * n + mx] = 1
          }
        }
      }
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
    const mx = c.x + c.w / 2 - ox
    const my = c.y + c.h / 2 - oy - drop
    const rx = c.w / 2 + 5
    const ry = c.h / 2 + 5
    for (let y = Math.max(0, Math.floor(my - ry)); y < Math.min(n, my + ry); y++) {
      for (let x = Math.max(0, Math.floor(mx - rx)); x < Math.min(n, mx + rx); x++) {
        const e = Math.hypot((x - mx) / rx, (y - my) / ry)
        if (e < 1) below[y * n + x] = 1 + c.hue * 8 + (e < 0.5 ? 1 : e < 0.8 ? 2 : 3)
      }
    }
  }

  const inside = new Uint8Array(n * n)
  const toUpper = new Uint8Array(n * n)
  const inUpper = new Uint8Array(n * n)
  const ink = new Uint8Array(n * n)
  const { lit, hues } = style

  for (let i = 0; i < SHEETS; i++) {
    if (!used[i]) continue
    const m = masks[i]!
    const up = i + 1 < SHEETS && used[i + 1] ? masks[i + 1]! : null
    nearTo(m, 0, n, inside)
    if (up) { nearTo(up, 1, n, toUpper); nearTo(up, 0, n, inUpper) }
    const lamps = lampOn[i]!
    ink.fill(0)
    for (let y = 2; y < n - 2; y++) {
      for (let x = 2; x < n - 2; x++) {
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
          const glow = lampAt(wood, wx, wy, i, lit)
          if (glow > 0) {
            const hue = hueAt(wood, wx, wy, hues)
            // Brightest right under the rim, a step fainter every other pixel out over the open card.
            const s = (deepIn ? (deepIn < 3 ? 0.2 : 0.6 + (deepIn - 3) * 0.16) : 0.7 + u * 0.55) + (1 - glow) * 2.6
            const step = Math.floor(s + b * 0.9)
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
        ink[k] = sheetInk(i, e + b * 6 > 13 + i * 2 ? Sheet.Deep : Sheet.Body)
      }
    }
    leafMarks(i, ox, oy, n, m, inside, up ? toUpper : null, ink)

    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const c = col0 + col
        const r = row0 + row
        if (c >= wood.cols || r >= wood.rows) continue
        const x0 = EDGE + col * PX
        const y0 = EDGE + row * PX
        if (!seen(ink, up, n, x0, y0, SHEET_Y[i + 1] === undefined ? 0 : SHEET_Y[i + 1]! - SHEET_Y[i]!)) continue
        emit(i, c, r, ink, n, y0 * n + x0)
      }
    }
  }
}

/** How strong the lamp in the gap over sheet `i` is at a pixel, 0..1. Lamps stand in stretches, fewer the higher up. */
function lampAt(wood: Wood, x: number, y: number, sheet: number, lit: number): number {
  let g = 0
  for (const o of wood.hollows) {
    const d = Math.hypot(x - o.x, y - o.y)
    if (d < 58) g = Math.max(g, 1.25 - d / 58)
  }
  const at = drift(x, y, 74, 81 + sheet) + (drift(x, y, 210, 80) - 0.5) * 0.5
  const need = 1 - lit * [1.05, 1, 0.72, 0.5, 0][sheet]!
  return Math.min(1, Math.max(g, (at - need) * 3.2))
}

/** Which lamp burns here: one colour to a neighbourhood. */
export function hueAt(wood: Wood, x: number, y: number, hues: readonly [number, number, number]): number {
  for (const o of wood.hollows) if (Math.hypot(x - o.x, y - o.y) < 52) return o.hue
  const k = drift(x, y, 170, 71) * 0.7 + drift(x, y, 60, 73) * 0.3
  const t = Math.max(0, Math.min(1, (k - 0.2) / 0.6))
  return t < hues[0] ? 0 : t < hues[0] + hues[2] ? 2 : 1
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
function seen(ink: Uint8Array, up: Uint8Array | null, n: number, x0: number, y0: number, rise: number): boolean {
  let any = false
  for (let y = 0; y < PX && !any; y++) for (let x = 0; x < PX; x++) if (ink[(y0 + y) * n + x0 + x]) { any = true; break }
  if (!any || !up) return any
  const south = Math.min(EDGE - 2, Math.ceil(rise * 1.6 * PX) + 1)
  const side = Math.min(EDGE - 2, Math.ceil(rise * 0.7 * PX) + 1)
  for (let y = y0 - 1; y < y0 + PX + south; y++) for (let x = x0 - side; x < x0 + PX + side; x++) if (!up[y * n + x]) return true
  return false
}
