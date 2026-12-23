/**
 * The walls of the Understory: a room is a hole cut down through a stack of card. Each sheet is cut a little further
 * back than the one under it, by hand, so from above its walls are contour lines: a cut edge, a strip of dark card, and
 * the light that leaks out from under the next sheet. The rows that would hide the floor (south) are cut down to the
 * lowest sheet.
 */
import * as THREE from 'three'
import { glyphRows } from '../../../../../base/pixel/font'
import { hash, mix, noise, rgb, type Rgb } from './pix'
import { Geo, topMaterial, type RoomStage } from './stage'

const R = 16
/** The top of each sheet, tiles, and how far back from the open floor it is cut. The last three lie past the map's edge. */
const TOPS = [0.24, 0.5, 0.76, 1.0, 1.2, 1.55, 1.95, 2.4]
const BACK = [0, 0.14, 0.27, 0.4, 0.56, 1.4, 2.3, 3.2]
const CARD = ['#3a3164', '#322a5a', '#2c2150', '#241943', '#1c1236', '#170e2e', '#120a26', '#0e071e']
const EDGE = ['#d8bcc0', '#b99cb0', '#9880a2', '#7a6694', '#665690', '#4c4078', '#3a3064', '#2c2450']
const DEEP = BACK[BACK.length - 1]! + 0.14
const FAR = 99

export interface StackRoom {
  ox: number
  oz: number
  w: number
  h: number
  cols: number
  rows: number
  /** '#' past the map's edge. */
  tile(x: number, y: number): string
  glow: string
  spark: string
  /** Written on the index card of the outermost sheet, where the map ends south of it. */
  name: string
}

/** The near end of the stack, below the last row of rooms: how many sheets can be told apart there, and how thick, px. */
const NEAR = { n: 10, thick: 9 }
/**
 * The stack's own front, where the map ends at the player's feet: the wall's top is a tile deep, and then the block of
 * paper goes down into the dark sheet by sheet, each with its cut edge in the room's ink, a step dimmer than the last.
 * What a printer leaves outside the picture is on it: register marks, a bar of his four colours, and the index card,
 * with the room's name in pencil. Nothing here is bright: on a phone it lies under the thumbs.
 */
function front(room: StackRoom, x: number, d: number): Rgb | null {
  if (d < 0) return null
  const waver = (k: number) => (noise(x, k * 50, 19, 60 + k) - 0.5) * 7 + (noise(x, k * 50, 5, 80 + k) - 0.5) * 2
  let k = 0
  while (k < NEAR.n && d >= (k + 1) * NEAR.thick - k * 0.3 + waver(k)) k++
  const from = k ? k * NEAR.thick - (k - 1) * 0.3 + waver(k - 1) : 0
  const at = d - from
  const down = (k + at / NEAR.thick) / NEAR.n
  const dark = Math.min(1, 0.1 + down * 0.95)
  const VOID = '#07050f'
  if (k >= NEAR.n) return rgb(hash(x >> 1, Math.floor(d) >> 1, 90) > 0.994 ? mix(room.glow, VOID, 0.75) : VOID)
  const w = x - room.ox * R
  // The card, tucked in between the sheets.
  const u = w - 72
  const v = Math.floor(d) - 21
  if (k > 1 && u >= 0 && u < 104 && v >= 0 && v < 22) {
    const shade = mix('#b8a690', VOID, 0.42)
    if (v === 0 || u === 0) return rgb(mix('#e8dcc4', VOID, 0.3))
    if (v === 5 || v === 16) return rgb(mix(v === 5 ? '#c03a54' : '#5a78a8', shade, 0.45))
    const ch = room.name[Math.floor((u - 6) / 6)]
    if (ch && u >= 6 && v >= 7 && v < 14 && glyphRows(ch)[v - 7]?.[(u - 6) % 6] === '#') return rgb(mix('#2c2430', shade, hash(u, v, 5) * 0.4))
    return rgb(hash(u, v, 6) > 0.9 ? mix(shade, VOID, 0.12) : shade)
  }
  if (k > 0 && k < 4 && at > 2 && at < 7) {
    for (const cx of [30, 226]) if (Math.abs(Math.hypot(w - cx, at - 4.5) - 2) < 0.6 || (Math.floor(at) === 4 && Math.abs(w - cx) < 4)) return rgb(mix('#d8c8d0', VOID, 0.35 + dark * 0.4))
    if (k === 1 && w >= 44 && w < 64) return rgb(mix(['#2fb8d8', '#d83a90', '#e0c040', '#1a1420'][Math.floor((w - 44) / 5)]!, VOID, 0.35))
  }
  if (at < 1) return rgb(mix(mix('#d8bcc0', room.glow, 0.45), VOID, dark))
  if (at < 2) return rgb(mix('#0a0716', VOID, dark))
  // Light leaks out from under some of them.
  if (at > NEAR.thick - 2.6 && noise(x + k * 41, k * 23, 30, 12) > 0.4) return rgb(mix(noise(x, k * 9, 36, 33) > 0.66 ? room.spark : room.glow, VOID, Math.min(1, dark + 0.18 + (NEAR.thick - at) * 0.06)))
  const body = mix(mix(CARD[Math.min(3, k >> 1)]!, room.glow, 0.05), VOID, dark * 0.9)
  return rgb(hash(x >> 1, Math.floor(d), 71 + k) > 0.93 ? mix(body, '#c9b0c0', 0.12 * (1 - down)) : body)
}

const isWall = (t: string) => t === '#' || t === '%' || t === '^'

export function buildStack(stage: RoomStage, room: StackRoom, edges: THREE.ShaderMaterial) {
  const { ox, oz, w, h, cols, rows } = room
  // What lies past the map belongs to the room at its rim.
  const x0 = ox - (ox === 0 ? 7 : 0)
  const x1 = ox + w + (ox + w >= cols ? 7 : 0)
  const y0 = oz - (oz === 0 ? 5 : 0)
  const y1 = oz + h + (oz + h >= rows ? 6 : 0)
  const M = 1
  const W = (x1 - x0 + M * 2) * R
  const H = (y1 - y0 + M * 2) * R
  const tileOf = (i: number, o: number) => Math.floor(i / R) + o - M

  // How far each pixel of card is from the open floor (chamfer, in pixels).
  const dist = new Float32Array(W * H)
  for (let j = 0; j < H; j += R) for (let i = 0; i < W; i += R) if (isWall(room.tile(tileOf(i, x0), tileOf(j, y0)))) for (let q = 0; q < R; q++) dist.fill(FAR * R, (j + q) * W + i, (j + q) * W + i + R)
  const relax = (n: number, o: number, d: number) => { const v = dist[o]! + d; if (v < dist[n]!) dist[n] = v }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i
    if (dist[n] === 0) continue
    if (i) relax(n, n - 1, 1)
    if (!j) continue
    relax(n, n - W, 1)
    if (i) relax(n, n - W - 1, 1.41)
    if (i < W - 1) relax(n, n - W + 1, 1.41)
  }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    const n = j * W + i
    if (dist[n] === 0) continue
    if (i < W - 1) relax(n, n + 1, 1)
    if (j === H - 1) continue
    relax(n, n + W, 1)
    if (i < W - 1) relax(n, n + W + 1, 1.41)
    if (i) relax(n, n + W - 1, 1.41)
  }

  const wx = (i: number) => i + (x0 - M) * R
  const wy = (j: number) => j + (y0 - M) * R
  /** The highest sheet at a pixel, or -1 over the open floor; 20 is the light in a crack. */
  const ply = new Int8Array(W * H)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const d = dist[j * W + i]! / R
    if (d <= 0) { ply[j * W + i] = -1; continue }
    const ty = tileOf(j, y0)
    const X = wx(i)
    const Y = wy(j)
    let k = 0
    const low = ty >= rows - 1 || (((ty % h) + h) % h === h - 1 && ty >= 0)
    // (The hand that cut it wavers; past the last sheet's edge there is nothing to waver along.)
    const cut = low || d > DEEP ? d : d + (noise(X, Y, 9, 5) - 0.5) * 0.13 + (noise(X, Y, 23, 9) - 0.5) * 0.14
    if (!low) while (k + 1 < TOPS.length && cut > BACK[k + 1]!) k++
    if (room.tile(tileOf(i, x0), ty) === '%') {
      const at = 8 + (hash(Math.floor(Y / 3), Math.floor(X / R), 3) - 0.5) * 6
      const off = Math.abs((X & 15) - at)
      if (off < 1.6) k = 20
      else if (off < 3.4) k = Math.min(k, 1)
    }
    ply[j * W + i] = k
  }
  const at = (i: number, j: number) => { const k = i < 0 || j < 0 || i >= W || j >= H ? -1 : ply[j * W + i]!; return k === 20 ? 0 : k }
  const lit = (X: number, Y: number, k: number) => noise(X + k * 37, Y - k * 23, 26, 11 + k)
  const lamp = (X: number, Y: number, k: number) => (noise(X - k * 11, Y + k * 53, 40, 31) > 0.68 ? 1 : 0)

  // The picture of the tops, from a few inks a sheet.
  const LAMPS = [room.glow, room.spark]
  const INKS = TOPS.map((_, k) => {
    const card = CARD[k]!
    const body = mix(card, room.glow, 0.05)
    return [
      EDGE[k]!, mix(EDGE[k]!, card, 0.6), mix(card, '#05030c', 0.6), body, mix(body, EDGE[k]!, 0.16), mix(body, '#05030c', 0.35), '#fff1c8', '#ffc24a',
      ...LAMPS.flatMap(l => [mix(l, '#ffffff', 0.35), l, mix(l, card, 0.45), mix(l, card, 0.72), mix(l, card, 0.88)]),
    ].map(rgb)
  })
  const bytes = new Uint8Array(W * H * 4)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const raw = ply[j * W + i]!
    if (raw < 0) continue
    const k = raw === 20 ? 0 : raw
    const X = wx(i)
    const Y = wy(j)
    let ink = 3
    if (raw === 20) ink = hash(X, Y, 8) > 0.3 ? 6 : 7
    else if (at(i, j + 1) < k || at(i - 1, j) < k || at(i + 1, j) < k) ink = 0
    else if (at(i, j - 1) < k) ink = 1
    else {
      let near = 9
      // (Nothing lies over the topmost one.)
      if (k < TOPS.length - 1) for (let q = 1; q <= 5 && near === 9; q++) if (at(i, j - q) > k || at(i - q, j) > k || at(i + q, j) > k || at(i, j + q) > k) near = q
      const burn = near < 9 ? lit(X, Y, k) - (k > 4 ? 0.12 : 0) : 0
      if (burn > 0.34) ink = 8 + lamp(X, Y, k) * 5 + Math.min(4, near - (burn < 0.5 ? 0 : 1))
      else if (near <= 2) ink = 2
      else {
        const grain = hash(X >> 1, Y, 71 + k)
        ink = grain > 0.93 ? 4 : grain < 0.05 ? 5 : 3
      }
    }
    const c = front(room, X, Y - rows * R) ?? INKS[k]![ink]!
    const o = ((H - 1 - j) * W + i) * 4
    bytes[o] = c[0]
    bytes[o + 1] = c[1]
    bytes[o + 2] = c[2]
    bytes[o + 3] = 200 + k
  }
  const map = new THREE.DataTexture(bytes, W, H)
  map.magFilter = THREE.NearestFilter
  map.minFilter = THREE.NearestFilter
  map.needsUpdate = true

  // The tops: a strip per sheet and row of tiles, where that sheet is to be seen at all.
  const tops = new Geo({ uv: 2, ply: 1 })
  for (let k = 0; k < TOPS.length; k++) for (let ty = y0; ty < y1; ty++) {
    let from = -1
    for (let tx = x0; tx <= x1; tx++) {
      let any = false
      if (tx < x1) {
        const i0 = (tx - x0 + M) * R
        const j0 = (ty - y0 + M) * R
        for (let j = j0; j < j0 + R && !any; j++) for (let i = i0; i < i0 + R; i++) if (at(i, j) === k) { any = true; break }
      }
      if (any && from < 0) from = tx
      if (!any && from >= 0) {
        const u0 = ((from - x0 + M) * R) / W
        const u1 = ((tx - x0 + M) * R) / W
        const v1 = 1 - ((ty - y0 + M) * R) / H
        const v0 = 1 - ((ty + 1 - y0 + M) * R) / H
        const y = TOPS[k]!
        tops.quad([[from - ox, y, ty - oz], [from - ox, y, ty + 1 - oz], [tx - ox, y, ty + 1 - oz], [tx - ox, y, ty - oz]], { uv: [[u0, v1], [u0, v0], [u1, v0], [u1, v1]], ply: [[200 + k]] })
        from = -1
      }
    }
  }
  const mat = topMaterial(map)
  stage.own(map)
  stage.own(mat)
  stage.add(stage.base, tops.mesh(mat, 'under-tops'))

  // The cut edges that face the camera or either side: light at the foot of a sheet, card over it.
  const cuts = new Geo({ color: 3, burn: 1 })
  const c3 = (c: string) => rgb(c).map(v => v / 255)
  const face = (p: (y: number) => readonly [readonly [number, number, number], readonly [number, number, number]], k: number, X: number, Y: number, dim: number) => {
    const foot = k ? TOPS[k - 1]! : 0
    const top = TOPS[k]!
    const on = lit(X, Y, k - 1)
    const burns = on > 0.34
    const mid = burns ? foot + (top - foot) * (k ? 0.42 : 0.2) : foot
    const put = (a: number, b: number, c: string, burn: number) => {
      const [bl, br] = p(a)
      const [tl, tr] = p(b)
      cuts.quad([tl, bl, br, tr], { color: [c3(c)], burn: [[burn]] })
    }
    if (burns) put(foot, mid, mix(LAMPS[lamp(X, Y, k - 1)]!, '#0a0618', (on > 0.5 ? 0.08 : 0.4) + dim), 1)
    put(mid, top, mix(CARD[k]!, '#05030c', 0.35 + dim), 0)
  }
  const fx = (i: number) => i / R + x0 - M - ox
  const fz = (j: number) => j / R + y0 - M - oz
  const i0 = M * R
  const i1 = W - M * R
  const j0 = M * R
  const j1 = H - M * R
  const RUN = 8
  for (let k = 0; k < TOPS.length; k++) {
    // South.
    for (let j = j0; j < j1; j++) {
      let from = -1
      for (let i = i0; i <= i1; i++) {
        const cut = i < i1 && at(i, j) >= k && at(i, j + 1) < k
        if (cut && from < 0) from = i
        if (from >= 0 && (!cut || i - from >= RUN)) {
          const a = fx(from)
          const b = fx(i)
          const z = fz(j + 1)
          face(y => [[a, y, z], [b, y, z]], k, wx(from), wy(j), 0)
          from = cut ? i : -1
        }
      }
    }
    // East, then west.
    for (const s of [1, -1] as const) for (let i = i0; i < i1; i++) {
      let from = -1
      for (let j = j0; j <= j1; j++) {
        const cut = j < j1 && at(i, j) >= k && at(i + s, j) < k
        if (cut && from < 0) from = j
        if (from >= 0 && (!cut || j - from >= RUN)) {
          const a = fz(from)
          const b = fz(j)
          const x = fx(s > 0 ? i + 1 : i)
          face(y => (s > 0 ? [[x, y, b], [x, y, a]] : [[x, y, a], [x, y, b]]), k, wx(i), wy(from), 0.12)
          from = cut ? j : -1
        }
      }
    }
  }
  stage.add(stage.base, cuts.mesh(edges, 'under-cuts'))
}
