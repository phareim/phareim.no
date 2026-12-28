/**
 * The rock outdoors (tile '#'): cut in sheets, as the woods are (`forestSheets.ts`) and the walls of the Understory.
 *
 * Every pixel of a rock knows how far it is to open ground, and each sheet is cut a little further back than the one
 * under it, by a hand that wavers. So a wall one tile thick is a ridge of two sheets, and the massif over the Shrine is a
 * hill in contour lines. A sheet has a cream edge with a line of ink inside it, moss on its top where it is the upper
 * one, and a face of layered card towards the camera and to either side. A cracked
 * wall ('%') is one bare sheet high, with a crack across it that light comes up through.
 *
 * Pure: map tiles in; a picture (one block a tile, and the faces) and quads out. 16 px to a tile, never finer.
 */
import { drift, driftRow, rnd } from './forestSheets'

const PX = 16
/** The top of each sheet, tiles; the first is the ground. */
const TOPS = [0, 0.46, 0.96, 1.28, 1.66, 2.1]
/** How far in from open ground each sheet begins, px. */
const BACK = [0, 0, 3.4, 11, 22, 36]
const REACH = 3

const CUT = '#f0dcc8'
const CUT_NORTH = '#a08a9c'
const LINE = '#150d2a'
/**
 * Body, a step lighter, a step darker: bare rock for the lowest sheet, moss on those above. Each sheet is lighter than
 * the one under it and all are lighter than the grass: a wall as dark as the ground reads as a trench.
 */
const TONES: ReadonlyArray<readonly [string, string, string]> = [
  ['#5a4a88', '#6f5ea0', '#463a72'],
  ['#3d7480', '#5a9a94', '#336272'],
  ['#468388', '#66a99c', '#3a7079'],
  ['#4f9190', '#74b8a4', '#437e82'],
  ['#589f98', '#82c6ac', '#4b8b8a'],
]
const SHADE = '#1e1740'
const TUFT = '#9fe0c0'

const FACE_W = 128
const CELL = PX + 2
const ATLAS_W = 28 * CELL

type P3 = readonly [number, number, number]
type P2 = readonly [number, number]
export interface QuadSink { quad(a: P3, b: P3, c: P3, d: P3, n: P3, ua: P2, ub: P2, uc: P2, ud: P2): void }

const isRock = (t: string) => t === '#' || t === '%' || t === '^'

export function rockKey(cols: number, rows: number, tile: (x: number, y: number) => string): string {
  let k = ''
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const t = tile(x, y); if (isRock(t)) k += `${t}${y * cols + x}` }
  return k
}

/** `#rrggbb` as the number it is. */
const ink = (c: string) => parseInt(c.slice(1), 16)
const INKS = { cut: ink(CUT), cutNorth: ink(CUT_NORTH), line: ink(LINE), shade: ink(SHADE), tuft: ink(TUFT), glow: ink('#ffc65a'), ember: ink('#c4502c') } as const
const TONE_INKS = TONES.map(([body, light, dark]) => [ink(body), ink(light), ink(dark)] as const)

/** `sink`: the mesh the quads of a tile go to. Returns the picture they wear, rows from the top (null: no rock here). */
export function cutRock(cols: number, rows: number, tile: (x: number, y: number) => string, sink: (x: number, y: number) => QuadSink): { bytes: Uint8Array; w: number; h: number } | null {
  const isAt = new Uint8Array(cols * rows)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (isRock(tile(x, y))) isAt[y * cols + x] = 1
  const rock = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && isAt[y * cols + x] === 1
  const blocks = new Map<number, Uint8Array>()
  /** Every pixel of the map, with a rim as wide as the art looks past it: the upper sheet there. */
  const RIM = 4
  const wide = cols * PX + RIM * 2
  const plies = new Uint8Array(wide * (rows * PX + RIM * 2))
  const d2 = new Float64Array(PX * PX)
  const far = new Int32Array(PX)
  const [n9, n27, n7] = [new Float64Array(PX), new Float64Array(PX), new Float64Array(PX)]

  // (A function a tile, here and below: the browser compiles what is called often long before it does one loop over the map.)
  /** Which sheet is the upper one at each pixel of a tile: 0 is open ground, 1 ground in a rock's own tile, 2 the lowest sheet. */
  const cutTile = (tx: number, ty: number) => {
    // How far it is to the nearest open tile, squared: each tile near by is asked for its rows and columns once.
    d2.fill((REACH * PX) ** 2)
    for (let y = ty - REACH; y <= ty + REACH; y++) for (let x = tx - REACH; x <= tx + REACH; x++) {
      if (rock(x, y) || !(rock(x - 1, y) || rock(x + 1, y) || rock(x, y - 1) || rock(x, y + 1))) continue
      for (let i = 0; i < PX; i++) { const dx = x > tx ? (x - tx) * PX - i : x < tx ? i - (x - tx + 1) * PX + 1 : 0; far[i] = dx * dx }
      for (let j = 0, k = 0; j < PX; j++) {
        const dy = y > ty ? (y - ty) * PX - j : y < ty ? j - (y - ty + 1) * PX + 1 : 0
        for (let i = 0; i < PX; i++, k++) { const d = far[i]! + dy * dy; if (d < d2[k]!) d2[k] = d }
      }
    }
    const cracked = tile(tx, ty) === '%'
    // Rock south of where somebody walks is kept low, or it would hide him; south of a crack, lower still.
    const most = cracked || (ty > 0 && tile(tx, ty - 1) === '%') ? 2 : !rock(tx, ty - 1) && ty > 0 ? 3 : TOPS.length
    const b = new Uint8Array(PX * PX)
    for (let j = 0; j < PX; j++) {
      const Y = ty * PX + j
      driftRow(tx * PX, Y, 9, 5, PX, n9)
      driftRow(tx * PX, Y, 27, 9, PX, n27)
      driftRow(tx * PX, Y, 7, 23, PX, n7)
      for (let i = 0; i < PX; i++) {
        const X = tx * PX + i
        const d = Math.sqrt(d2[j * PX + i]!)
        const cut = d + (n9[i]! - 0.5) * 3 + (n27[i]! - 0.5) * 5
        // (Torn at the foot as well: the lowest sheet is not the map's own square.)
        let k = !cracked && d <= n7[i]! * 4.4 + rnd(X >> 1, Y >> 1, 24) * 1.2 - 1.2 ? 0 : 1
        while (k && k + 1 < most && cut > BACK[k + 1]! + (k > 1 ? (drift(X, Y, 40, 13 + k) - 0.5) * 12 : 0)) k++
        plies[(Y + RIM) * wide + X + RIM] = b[j * PX + i] = Math.min(most, k + 1)
      }
    }
    blocks.set(ty * cols + tx, b)
  }
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) if (rock(tx, ty)) cutTile(tx, ty)
  if (!blocks.size) return null
  const at = (X: number, Y: number) => plies[(Y + RIM) * wide + X + RIM]!

  /** How far a pixel is from the crack in its tile: it runs in from the open side, and forks once. */
  const crackOf = (tx: number, ty: number) => {
    const across = (!rock(tx - 1, ty) || !rock(tx + 1, ty)) && rock(tx, ty - 1) && rock(tx, ty + 1)
    return (X: number, Y: number) => {
      const along = (across ? X : Y) & 15
      const off = (across ? Y : X) & 15
      const mid = 7 + Math.round((rnd(along >> 1, across ? ty : tx, 3) - 0.5) * 5)
      return Math.min(Math.abs(off - mid), along > 5 && along < 13 ? Math.abs(off - mid - (along - 5)) + 1 : 9)
    }
  }

  const faceH = TOPS.map((top, k) => (k ? Math.round((top - (k > 1 ? TOPS[k - 1]! : 0)) * PX) : 0))
  const faceV = faceH.map((_, k) => faceH.slice(0, k).reduce((a, v) => a + v + 1, 0))
  const topV = faceV[faceV.length - 1]! + faceH[faceH.length - 1]! + 1
  const h = topV + Math.ceil(blocks.size / 28) * CELL
  const bytes = new Uint8Array(ATLAS_W * h * 4)
  const put = (x: number, y: number, n: number) => {
    const o = (y * ATLAS_W + x) * 4
    bytes[o] = n >> 16
    bytes[o + 1] = (n >> 8) & 255
    bytes[o + 2] = n & 255
    bytes[o + 3] = 255
  }

  // The faces: a cream lip, a line of ink, and layered card down to the next sheet.
  for (let k = 1; k < TOPS.length; k++) for (let y = 0; y < faceH[k]!; y++) for (let x = 0; x < FACE_W; x++) {
    const [body, light, dark] = TONE_INKS[0]!
    const layer = (y + (drift(x, k * 40, 13, 21) > 0.55 ? 1 : 0)) % 3
    let c: number = layer === 2 ? dark : layer === 0 && rnd(x >> 2, y + k * 9, 6) > 0.35 ? light : body
    if (rnd(x, k, 17) > 0.93 && rnd(x, y >> 2, 18) > 0.3) c = INKS.line
    if (y === faceH[k]! - 1) c = INKS.shade
    if (y === 1) c = INKS.line
    if (y === 0) c = INKS.cut
    put(x, faceV[k]! + y, c)
  }

  const u = (x: number) => x / ATLAS_W
  const v = (y: number) => y / h
  /** The picture of a tile's top, its block's corner at (ax, ay). Returns its upper sheet. */
  const paintTop = (tx: number, ty: number, b: Uint8Array, ax: number, ay: number): number => {
    const crack = tile(tx, ty) === '%' ? crackOf(tx, ty) : null
    let tallest = 0
    for (let j = -1; j <= PX; j++) for (let i = -1; i <= PX; i++) {
      const ci = Math.max(0, Math.min(PX - 1, i))
      const cj = Math.max(0, Math.min(PX - 1, j))
      const X = tx * PX + ci
      const Y = ty * PX + cj
      const ply = b[cj * PX + ci]!
      if (ply > tallest) tallest = ply
      if (ply < 2) continue
      const [body, light, dark] = TONE_INKS[ply - 2]!
      let c: number = body
      const split = crack ? crack(X, Y) : 9
      const o = (Y + RIM) * wide + X + RIM
      if (split < 1) c = INKS.glow
      else if (split < 2) c = INKS.ember
      else if (split < 3.2) c = INKS.line
      else if (plies[o + wide]! < ply || plies[o - 1]! < ply || plies[o + 1]! < ply) c = INKS.cut
      else if (plies[o - wide]! < ply) c = INKS.cutNorth
      else if (plies[o + 2 * wide]! < ply || plies[o - 2]! < ply || plies[o + 2]! < ply || plies[o - 2 * wide]! < ply || plies[o + wide - 1]! < ply || plies[o + wide + 1]! < ply) c = INKS.line
      else {
        let near = 9
        for (let r = 1; r <= 3 && near === 9; r++) if (plies[o - r * wide]! > ply || plies[o - r]! > ply || plies[o + r]! > ply || plies[o + r * wide]! > ply) near = r
        if (near <= 2 || (near === 3 && (X + Y) % 2)) c = INKS.shade
        else {
          const patch = drift(X, Y, 11, 31)
          const grain = rnd(X >> 1, Y, 71 + ply)
          if (patch > 0.62 && (X + Y) % 2) c = light
          else if (patch < 0.3 || grain < 0.05) c = dark
          else if (grain > 0.95) c = light
          // A tuft: three pixels, as in the grass below.
          if (ply > 2) {
            const gx = Math.floor(X / 7)
            const gy = Math.floor(Y / 6)
            if (rnd(gx, gy, 44) > 0.72) {
              const lx = X - gx * 7
              const ly = Y - gy * 6
              if ((ly === 3 && (lx === 1 || lx === 3)) || (ly === 2 && lx === 2)) c = INKS.tuft
            }
          }
        }
      }
      put(ax + i, ay + j, c)
    }
    return tallest
  }
  /** The tops as quads: rectangles of one sheet, rows that begin and end alike together. */
  const layTop = (s: QuadSink, tx: number, ty: number, b: Uint8Array, ax: number, ay: number) => {
    const lay = (ply: number, i0: number, i1: number, j0: number, j1: number) => {
      if (ply < 2) return
      const y = TOPS[ply - 1]!
      const [xa, xb, za, zb] = [tx + i0 / PX, tx + i1 / PX, ty + j0 / PX, ty + j1 / PX]
      s.quad([xa, y, za], [xa, y, zb], [xb, y, zb], [xb, y, za], [0, 1, 0], [u(ax + i0), v(ay + j0)], [u(ax + i0), v(ay + j1)], [u(ax + i1), v(ay + j1)], [u(ax + i1), v(ay + j0)])
    }
    let live = new Map<string, readonly [number, number, number, number]>()
    for (let j = 0; j <= PX; j++) {
      const next = new Map<string, readonly [number, number, number, number]>()
      if (j < PX) for (let i = 0; i < PX;) {
        const ply = b[j * PX + i]!
        let e = i + 1
        while (e < PX && b[j * PX + e] === ply) e++
        const key = `${ply},${i},${e}`
        next.set(key, live.get(key) ?? [ply, i, e, j])
        i = e
      }
      for (const [key, r] of live) if (!next.has(key)) lay(r[0], r[1], r[2], r[3], j)
      live = next
    }
  }
  /** Sheet `k`'s faces: south, then to either side. */
  const faces = (s: QuadSink, tx: number, ty: number, b: Uint8Array, k: number) => {
    const foot = k > 1 ? TOPS[k - 1]! : 0
    const top = TOPS[k]!
    const [v0, v1] = [v(faceV[k]!), v(faceV[k]! + faceH[k]!)]
    for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0]] as const) for (let line = 0; line < PX; line++) {
      let from = -1
      for (let q = 0; q <= PX; q++) {
        const i = dz ? q : line
        const j = dz ? line : q
        const edge = q < PX && b[j * PX + i]! > k && at(tx * PX + i + dx, ty * PX + j + dz) <= k
        if (edge && from < 0) from = q
        if (from < 0 || (edge && q % 8)) continue
        if (q > from) {
          const w0 = ((dz ? tx : ty) * PX + from) % FACE_W
          const [ua, ub] = [u(w0), u(w0 + q - from)]
          const [a, e] = [from / PX, q / PX]
          const p = (o: number, y: number): P3 => (dz ? [tx + o, y, ty + (line + 1) / PX] : [tx + (line + (dx > 0 ? 1 : 0)) / PX, y, ty + o])
          const [l, r] = dx > 0 ? [e, a] : [a, e]
          const [ul, ur] = dx > 0 ? [ub, ua] : [ua, ub]
          s.quad(p(l, top), p(l, foot), p(r, foot), p(r, top), [dx, 0, dz], [ul, v0], [ul, v1], [ur, v1], [ur, v0])
        }
        from = edge ? q : -1
      }
    }
  }
  let n = 0
  for (const [id, b] of blocks) {
    const tx = id % cols
    const ty = Math.floor(id / cols)
    const ax = (n % 28) * CELL + 1
    const ay = topV + Math.floor(n / 28) * CELL + 1
    n++
    const tallest = paintTop(tx, ty, b, ax, ay)
    const s = sink(tx, ty)
    layTop(s, tx, ty, b, ax, ay)
    // (Above the tile's own upper sheet there are none.)
    for (let k = 1; k < tallest; k++) faces(s, tx, ty, b, k)
  }
  return { bytes, w: ATLAS_W, h }
}
