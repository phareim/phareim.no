/** The other six (see `scenes.ts`): the levers, the armour, the cuttings, the post, the van. */
import { sprite } from '../../../sheet'
import { cutSheet, each, stand, suit } from './furniture'
import { dither, hash, mix, noise, Pix } from './pix'
import { bust, CREAM, INKY, person, pool, RIM, type RoomSet } from './set'

const W = 256
const STEEL = '#7c86a8'
const STEEL_L = '#c4d0f0'
const STEEL_D = '#3c4264'
const BRASS = '#c8843c'

/** A hand on the end of a lever, shut: 26 by 22. */
function fist(p: Pix, x: number, y: number) {
  p.r('#1a1020', x - 1, y - 1, 28, 22)
  for (let i = 0; i < 4; i++) p.r('#e8b088', x + 1 + i * 6, y, 5, 13).r('#ffd8b0', x + 1 + i * 6, y, 5, 2).r('#a8684c', x + 1 + i * 6, y + 11, 5, 2).r('#a8684c', x + 5 + i * 6, y + 2, 1, 10)
  p.r('#e8b088', x + 1, y + 13, 22, 7).r('#a8684c', x + 1, y + 18, 22, 2).r('#e8b088', x + 18, y + 9, 7, 8).r('#ffd8b0', x + 18, y + 9, 7, 1)
}

/** THE TWO-HANDER: a machine that will not go for one pair of hands. */
export function twoHander(set: RoomSet) {
  const { stage, glow, spark, h } = set.room
  set.glowWall({ h: 82, k: 1 })
  // Its two great reels, the belt between them, and the wheels it is geared through.
  const works = new Pix(W, 78)
  works.r('#1c1628', 0, 56, W, 22).r('#5a4048', 0, 56, W, 1)
  for (let x = 6; x < W; x += 22) works.r('#120d1e', x, 60, 12, 14).r('#3a2c40', x, 60, 12, 1)
  const reel = (cx: number, cy: number, r: number, turn: number) => {
    works.ell(INKY, cx, cy, r + 2).ell('#5c3a30', cx, cy, r).ell('#7e5240', cx, cy, r - 2)
    for (let q = r - 5; q > r * 0.45; q -= 4) works.ring('#5c3a30', cx, cy, q)
    works.ell(STEEL_D, cx, cy, r * 0.44).ell(STEEL, cx, cy, r * 0.4).ell(INKY, cx, cy, r * 0.17)
    for (let i = 0; i < 3; i++) { const a = turn + (i * Math.PI * 2) / 3; works.line(INKY, cx + Math.cos(a) * r * 0.12, cy + Math.sin(a) * r * 0.12, cx + Math.cos(a) * r * 0.26, cy + Math.sin(a) * r * 0.26, 3) }
    works.ring('#ffb46a', cx, cy, r)
  }
  const cog = (cx: number, cy: number, r: number) => {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; works.r(BRASS, cx + Math.cos(a) * r - 2, cy + Math.sin(a) * r - 2, 4, 4) }
    works.ell(BRASS, cx, cy, r).ell('#8a5230', cx, cy, r - 2).ell(BRASS, cx, cy, r * 0.5).ell(INKY, cx, cy, r * 0.24).ring('#ffc890', cx, cy - 0.5, r - 1)
  }
  works.line('#7e5240', 44, 14, 212, 14, 3).line('#d8a878', 44, 13, 212, 13)
  cog(94, 44, 11); cog(166, 46, 9); cog(182, 32, 6)
  reel(48, 44, 30, 0.3); reel(208, 44, 30, 1.1)
  set.hang(works, 2)
  // A lever to each plate, up out of the hole behind it. No plates here: then to either side of the way out.
  const lever = new Pix(46, 66)
  lever.poly(STEEL_D, [[17, 66], [17, 26], [29, 26], [29, 66]]).poly(STEEL, [[17, 66], [17, 26], [23, 26], [23, 66]]).r(STEEL_L, 17, 26, 1, 40)
  for (let y = 32; y < 64; y += 9) lever.r(INKY, 21, y, 4, 4).r(STEEL_L, 21, y + 4, 4, 1)
  lever.r(BRASS, 12, 48, 22, 8).r('#ffc890', 12, 48, 22, 1).ell(INKY, 23, 52, 2.5)
  lever.r('#8a3a3a', 2, 10, 42, 11).r('#e07a5c', 2, 10, 42, 2).r('#5a1c2c', 2, 19, 42, 2).r(STEEL, 19, 20, 8, 10).r(STEEL_L, 19, 20, 1, 10)
  fist(lever, 10, 5)
  lever.rim('#ffd8b0', STEEL_L, INKY)
  const plates: Array<readonly [number, number]> = []
  each(set.room, 'θ', (x, y) => { if (y < h - 4) plates.push([x, y]) })
  const at = plates.length === 2 ? plates.map(([x, y]) => { let z = y; while (z > 1 && set.room.tile(x, z) !== 'O') z--; return [x + 0.5, z + 0.3] as const }) : [[4.5, 1.1], [11.5, 1.1]] as const
  at.forEach(([x, z], i) => stage.card(lever, { x: x - 46 / 32, y: -0.8, z, lean: 0.12, flip: i === 1, peep: true }))
  // Whoever it was made for, then.
  at.forEach(([x, z], i) => {
    const q = new Pix(40, 78)
    person(q, 20, 78, '#3f9070', i ? 2 : 1, 2.3)
    q.rim('#e0ffe8', '#e0ffe8').r('#ffffff', 16, 17, 3, 2).r('#ffffff', 22, 17, 3, 2)
    stage.card(q, { x: x - 20 / 16 + (i ? 1.5 : -1.5), y: 0, z: z - 0.5, lean: 0.24, side: 'B', peep: true })
  })
  set.floor((p) => {
    pool(p, glow, 128, 96, 60, 70, 0.14, 4)
    for (const [x, z] of at) for (let r = 12; r < 44; r += 8) p.ring(mix('#000000', glow, 0.36 - r * 0.006), x * 16, z * 16 + 34, r, r * 0.8)
    void spark
  })
}

/** THE ARMOURY: everybody who ever guarded her, folded, and one stand with nothing on it. */
export function armoury(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 80, k: 0.95 })
  // Three rows of them, further and further back, and the racks between.
  const row = (dim: number, y: number, step: number, off: number, foot: number, eyes: boolean) => {
    const p = new Pix(W, 80)
    p.r(mix('#2c2848', INKY, dim), 0, foot, W, 80 - foot).r(mix(RIM, INKY, dim), 0, foot, W, 1)
    for (let i = 0; i * step + off < W; i++) {
      const s = new Pix(22, 36)
      s.put(suit(i % 3), 0, 0).tint(INKY, dim)
      if (eyes) s.r('#ffffff', 8, 9, 2, 1).r('#ffffff', 12, 9, 2, 1)
      p.put(s, i * step + off, y)
    }
    return p
  }
  set.hang(row(0.66, 6, 21, 4, 40, false), 1, { side: 'A' })
  set.hang(row(0.66, 6, 21, 4, 40, true), 1, { side: 'B' })
  set.hang(row(0.2, 38, 25, 6, 73, false), 2, { side: 'A' })
  set.hang(row(0.2, 38, 25, 6, 73, true), 2, { side: 'B' })
  // A rack of pikes to either side.
  for (const x of [0.4, 14.2]) {
    const q = new Pix(26, 60)
    for (let i = 0; i < 4; i++) q.r('#6a4a3c', 3 + i * 6, 12, 2, 48).r('#a8704c', 3 + i * 6, 12, 1, 48).poly(CREAM, [[3 + i * 6, 12], [5 + i * 6, 12], [5.5 + i * 6, 6], [4 + i * 6, 0], [2.5 + i * 6, 6]])
    q.r('#4c3a44', 0, 24, 26, 3).r('#8a6a5c', 0, 24, 26, 1).r('#4c3a44', 0, 48, 26, 3).r('#8a6a5c', 0, 48, 26, 1)
    stage.card(q, { x, y: 0.2, z: 1.03, lean: 0.34 })
  }
  set.floor((p) => {
    pool(p, glow, 120, 100, 94, 60, 0.1, 4)
    // The suits' shadows all fall one way: from the case in the corner. The case is empty in the shape of what was in it.
    each(set.room, 'I', (x, y) => {
      const l = Math.atan2(y - 2, x - 13)
      p.poly('#040308', [[x * 16 + 2, y * 16 + 10], [x * 16 + 14, y * 16 + 12], [x * 16 + 10 + Math.cos(l) * 34, y * 16 + 11 + Math.sin(l) * 26], [x * 16 + 3 + Math.cos(l) * 34, y * 16 + 9 + Math.sin(l) * 26]])
    })
    for (let i = 0; i < 5; i++) p.r(mix('#000000', spark, 0.12), 24 + i * 34, 82, 20, 1)
  })
  stage.beam(13.5, 3.9, 0.7, 1.7, 0.5, { top: 6 })
}

/** THE CUTTINGS: who was cut out, hung in order; and the next one, only marked. */
export function cuttings(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 80, k: 1.15 })
  const line = new Pix(W, 6)
  for (let x = 0; x < W; x++) line.r('#c4a4ae', x, Math.round(1 + Math.abs(Math.sin((x / W) * Math.PI * 3)) * 3))
  stage.card(line, { x: 0, y: 2.62, z: 0.7, lean: 0.36 })
  const COLOURS = ['#a8788c', '#8c7ca8', '#a88c78', '#9a7098']
  const doors = set.doors()
  for (let i = 0; i < 11; i++) {
    const x = 0.35 + i * 1.42
    if (doors.some(([a, b]) => x + 1.25 > a - 0.1 && x < b + 0.1)) continue
    const next = i === 7
    const s = next ? new Pix(20, 38) : cutSheet(i % 4, mix(COLOURS[i % 4]!, INKY, 0.12))
    if (next) {
      // His own height, his own headband, dashed all round. The scissors have been put ready.
      s.r('#e8dce0', 0, 2, 20, 36)
      const o = new Pix(20, 38)
      person(o, 10, 36, '#c8386c', 3)
      const img = o.g.getImageData(0, 0, 20, 38).data
      const on = (a: number, b: number) => a >= 0 && b >= 0 && a < 20 && b < 38 && img[(b * 20 + a) * 4 + 3]! > 0
      for (let y = 0; y < 38; y++) for (let a = 0; a < 20; a++) if (on(a, y) && !(on(a - 1, y) && on(a + 1, y) && on(a, y - 1) && on(a, y + 1)) && (a + y) % 4 < 2) s.r('#c8386c', a, y)
      s.r('#c8386c', 6, 10, 8, 2).r('#ffc24a', 3, 0, 2, 4).r('#ffc24a', 15, 0, 2, 4)
      const sc = new Pix(20, 26)
      sc.line(STEEL_L, 9, 14, 4, 0, 2).line(STEEL, 9, 14, 14, 1, 2).ring('#c8386c', 5, 20, 4, 4, 2).ring('#c8386c', 14, 20, 4, 4, 2).r(INKY, 9, 13, 2, 2)
      stage.card(sc, { x: x + 0.75, y: 0.24, z: 1.06, lean: 0.36 })
    }
    const o = { x, y: 0.3, z: 0.98, lean: 0.36, sway: next ? 0.3 : 0.9, phase: i * 1.1 }
    stage.card(s, o)
    if (!next) {
      const q = new Pix(20, 38)
      person(q, 10, 36, '#3f9070', i % 4)
      q.rim('#e0ffe8', '#e0ffe8').r('#ffffff', 8, 10).r('#ffffff', 11, 10)
      stage.card(q, { ...o, z: 0.99, side: 'B' })
    }
  }
  // The offcuts, in a drift along the foot of the wall.
  const drift = new Pix(W, 12)
  for (let i = 0; i < 230; i++) {
    const x = hash(i, 1) * W
    const y = 11 - hash(i, 2) * 9 * (0.4 + noise(x, 0, 30, 4))
    drift.r([glow, '#e8dce0', '#a8788c', '#8c7ca8', spark, '#5a4668'][Math.floor(hash(i, 3) * 6)]!, x, y, 2 + hash(i, 4) * 5, 1 + Math.floor(hash(i, 5) * 2))
  }
  set.hang(drift, 2, { z: 1.08, y: 0.02 })
  set.floor((p) => {
    // The light through each of them: people, long, on the floor.
    for (let i = 0; i < 11; i++) {
      const x = 0.35 + i * 1.42
      if (i === 7 || doors.some(([a, b]) => x + 1.25 > a - 0.1 && x < b + 0.1)) continue
      const cx = x * 16 + 10
      const dx = (cx - 128) * 0.28
      const c = mix('#000000', glow, 0.34)
      const at = (u: number, v: number) => [cx + dx * v + u * (1 + v * 0.7), 17 + v * 58] as const
      p.poly(c, [at(-4, 0), at(-1, 0), at(0, 0.24), at(1, 0), at(4, 0), at(4.6, 0.4), at(7, 0.3), at(6.6, 0.68), at(2, 0.74), at(-2, 0.74), at(-6.6, 0.68), at(-7, 0.3), at(-4.6, 0.4)])
      const [hx, hy] = at(0, 0.87)
      p.ell(c, hx, hy, 6, 8)
    }
    pool(p, glow, 128, 128, 90, 50, 0.1, 4)
  })
}

/** FOOT OF THE PAGE: the last lines of it, upside down from in here, and Horizon's ear against them. */
export function foot(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 84, k: 0.9, c: spark, c2: glow })
  const page = new Pix(W, 80)
  page.r('#2c3040', 0, 0, W, 80)
  // Print, seen from the back: the letters are only their weights. A last line, and the number at the foot.
  for (let l = 0; l < 7; l++) for (let x = 14; x < (l === 5 ? 120 : 242);) {
    const n = 5 + Math.floor(hash(x, l, 3) * 14)
    for (let i = 0; i < n; i += 3) page.r('#4a5068', x + i, 6 + l * 8 + (hash(x + i, l, 4) > 0.7 ? -1 : 0), 2, 4)
    x += n + 4
  }
  page.r(RIM, 0, 0, W, 1)
  // Where the sheet was cut into, light.
  for (let i = 0; i < 6; i++) page.r(mix(spark, '#ffffff', 0.2), 20 + i * 42, 70 + (i % 2) * 3, 22, 1)
  set.hang(page, 1)
  // The post: a dish as wide as a door, a mast, cables down to the racks.
  const dish = new Pix(66, 62)
  dish.ell('#1a1c2c', 30, 27, 27, 26).ell('#8a94a8', 29, 26, 26, 25).ell('#565e78', 31, 28, 23, 22)
  for (let r = 21; r > 4; r -= 5) dish.ring('#737c96', 31, 28, r, r * 0.95)
  for (let i = 0; i < 8; i++) dish.line('#6a728c', 31, 28, 31 + Math.cos(i * 0.785) * 21, 28 + Math.sin(i * 0.785) * 20)
  for (let y = 0; y < 62; y++) for (let x = 0; x < 66; x++) if (Math.hypot(x - 31, y - 28) < 22 && dither(x, y, (31 - x + 28 - y) / 50)) dish.r('#343a52', x, y)
  dish.line('#e8ecf4', 31, 28, 58, 8, 2).line('#8a94a8', 12, 12, 58, 8).line('#8a94a8', 44, 48, 58, 8).ell('#ff7a5c', 58, 8, 4).ell('#ffe0c0', 58, 7, 1.6)
  dish.r('#3c4260', 26, 50, 9, 12).r('#8a94a8', 26, 50, 1, 12)
  dish.rim('#f0f4ff', '#c4cce0')
  stage.card(dish, { x: 9.6, y: 1.15, z: 0.72, lean: 0.4 })
  const horn = new Pix(54, 48)
  horn.poly('#8a94a8', [[0, 2], [38, 18], [38, 30], [0, 46]]).poly('#565e78', [[0, 26], [38, 24], [38, 30], [0, 46]]).ell('#10121e', 2, 24, 5, 22).ring(glow, 2, 24, 5, 22).r('#565e78', 38, 15, 12, 18).r('#8a94a8', 38, 15, 12, 2).r('#3c4260', 42, 33, 4, 15)
  for (let i = 0; i < 4; i++) horn.r(i % 2 ? '#ff7a5c' : glow, 40 + i * 2, 20)
  stage.card(horn.rim('#e8ecf4'), { x: 2.6, y: 1.1, z: 0.74, lean: 0.4, flip: true })
  const cables = new Pix(W, 44)
  for (const [x0, x1, c] of [[60, 24, '#0c0c18'], [66, 50, '#4a2c22'], [178, 196, '#0c0c18'], [184, 224, '#4a2c22'], [96, 158, '#0c0c18']] as const) for (let i = 0; i <= 80; i++) { const u = i / 80; cables.r(c, x0 + (x1 - x0) * u, 4 + Math.sin(u * Math.PI) * 26 + u * 12, 2, 2) }
  set.hang(cables, 2, { y: 0.9 })
  // One man with the phones on, then. He has been told to say nothing.
  for (const x of [4.7, 10.2]) {
    const man = new Pix(20, 24)
    bust(man, 10, 24, x > 6 ? 4 : 0, '#4c9a74', '#ffffff', 0, '#b0f0cc')
    man.r(CREAM, 5, 12, 2, 5).r(CREAM, 14, 12, 2, 5)
    stage.card(man, { x, y: 1.1, z: 1.0, lean: 0.36, side: 'B', scale: 1.5 / 16 })
  }
  set.floor((p) => {
    pool(p, spark, 128, 122, 88, 52, 0.13, 4)
    // The page's last line and its number come through the floor.
    for (let i = 0; i < 15; i++) p.r(mix('#000000', spark, 0.24), 66 + i * 8 + hash(i, 5) * 2, 150, 5, 2)
    p.r(mix('#000000', glow, 0.4), 118, 160, 20, 1)
  })
  stage.beam(8, 8.6, 1.4, 5, 0.26, { top: 7, c: spark })
}

/** Bo's van from its roof side, nose down: 46 by 98. The lamps are on. */
function van(): Pix {
  const p = new Pix(46, 98)
  const body = '#c8583c'
  const dark = '#8a3430'
  const cream = '#ecdcb8'
  p.r(body, 3, 0, 40, 86).r(dark, 38, 0, 5, 86).r('#e88058', 3, 0, 2, 86)
  p.r(cream, 7, 0, 30, 64).r('#fff4de', 7, 0, 2, 64).r('#c9ab84', 34, 0, 3, 64)
  // The roof rack, and what is still tied to it: a board, a box, a spare.
  p.r('#5a4048', 9, 0, 2, 54).r('#5a4048', 33, 0, 2, 54)
  for (let y = 4; y < 54; y += 10) p.r('#5a4048', 8, y, 28, 2).r('#8a7a84', 8, y, 28, 1)
  p.poly('#3f7a8a', [[13, 0], [21, 0], [21, 40], [17, 48], [13, 40]]).r('#6fc4c8', 13, 0, 2, 40).r(cream, 17, 0, 1, 46)
  p.r('#7a4e34', 23, 8, 9, 14).r('#a8704c', 23, 8, 9, 2).r('#4a2c22', 27, 8, 1, 14)
  p.ell('#1a1422', 27, 36, 6).ell('#8f98a8', 27, 36, 2.6)
  // The windscreen, split, starred; then the nose.
  p.poly('#120c1c', [[7, 61], [39, 61], [42, 74], [4, 74]])
  p.poly('#34507a', [[9, 62], [22, 62], [22, 73], [7, 73]]).poly('#34507a', [[24, 62], [37, 62], [39, 73], [24, 73]])
  p.line('#9cc0f0', 10, 72, 16, 63).line('#9cc0f0', 27, 72, 33, 63)
  for (let i = 0; i < 6; i++) p.line('#d8e8ff', 31, 68, 31 + Math.cos(i * 1.05) * 4, 68 + Math.sin(i * 1.05) * 3)
  p.r(cream, 3, 75, 40, 3).poly(cream, [[12, 77], [34, 77], [23, 89]]).poly(body, [[17, 77], [29, 77], [23, 84]])
  p.r('#8f98a8', 0, 89, 46, 6).r('#e8ecf4', 0, 89, 46, 1).r('#4c5468', 0, 94, 46, 1)
  p.r('#4c5468', 18, 89, 10, 6).r(cream, 19, 90, 8, 4).r('#4c5468', 21, 92, 4, 1)
  for (const x of [8.5, 37.5]) p.ell('#e8ecf4', x, 82, 6.5).ell('#ffc24a', x, 82.5, 5.5).ell('#fff1b0', x, 82.5, 4.4).ell('#ffffff', x, 83.5, 2.6)
  return p.rim('#fff4de', '#fff4de')
}

/** UNDER THE POND: boards that hold the water up, and the front half of the van that came through them. */
export function pond(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 84, k: 0.95 })
  const back = new Pix(W, 80)
  // Planks shored up under the water, where it finds its way between them, and pipes.
  for (let i = 0; i < 15; i++) {
    const x = i * 18 - 4
    const top = Math.round(hash(i, 9) * 8)
    back.r('#1c3448', x, top, 15, 80).r('#4c8a94', x, top, 1, 80).r('#122234', x + 12, top, 3, 80).r('#4c8a94', x, top, 15, 1)
    for (let y = 8 + hash(i, 5) * 12; y < 80; y += 19) back.r('#7ac0bc', x + 3, y).r('#7ac0bc', x + 9, y)
    if (hash(i, 6) > 0.6) for (let y = top; y < 80; y++) if (hash(i, y >> 2, 7) > 0.3) back.r(y % 3 ? glow : '#c8fff0', x + 15, y, 1, 1)
  }
  for (const [y, t] of [[24, 6], [52, 9]] as const) {
    back.r(INKY, 0, y - 1, W, t + 2).r('#2f5468', 0, y, W, t).r('#8ad8cc', 0, y, W, 1).r('#1c3448', 0, y + t - 2, W, 2)
    for (let x = 14; x < W; x += 34) back.r('#4c8a94', x, y - 2, 5, t + 4).r('#a8f0e0', x, y - 2, 5, 1)
  }
  set.hang(back, 2)
  for (const [x, r] of [[2.4, 11], [4.4, 9], [10.2, 9], [12.4, 11]] as const) {
    const q = new Pix(26, 26)
    q.ring('#8a3a3a', 13, 13, r, r, 3).ring('#ff9a7a', 13, 12, r, r)
    for (let i = 0; i < 3; i++) q.line('#8a3a3a', 13 + Math.cos(i * 1.05) * r, 13 + Math.sin(i * 1.05) * r, 13 - Math.cos(i * 1.05) * r, 13 - Math.sin(i * 1.05) * r, 2)
    q.ell('#e8c078', 13, 13, 3)
    stage.card(q, { x, y: 0.55, z: 1.03, lean: 0.36 })
  }
  // Where it stands: on the tiles nobody can walk into, or by the back wall.
  let n = 0
  let [cx, foot] = [11.4, 1.6]
  each(set.room, 'Z', (x, y) => { if (!n) cx = 0; n++; cx += x + 0.5; foot = y + 0.9 })
  if (n) cx /= n
  const v = van()
  v.haze('#0a1420', 0, 0, 46, 40, (_, y) => 0.95 - y / 34)
  stage.card(v, { x: cx - 23 / 16, y: 0.0, z: foot, lean: 0.2, peep: true })
  // The rubbish it came down with.
  const heap = new Pix(64, 14)
  for (let i = 0; i < 46; i++) { const x = 4 + hash(i, 1) * 52; heap.r(['#4c8a94', '#1c3448', '#7ac0bc', '#7a4e34', '#c4a4ae'][i % 5]!, x, 13 - hash(i, 2) * (10 - Math.abs(x - 32) * 0.26), 3 + hash(i, 3) * 6, 2) }
  stage.card(heap, { x: cx - 2, y: 0.0, z: foot - 0.12, lean: 0.2, peep: true })
  // Bo, then: upside down behind the wheel, and explaining.
  const bo = new Pix(16, 13)
  bo.g.save(); bo.g.translate(0, 13); bo.g.scale(1, -1); bo.g.drawImage(sprite('driver_0'), 0, 0, 16, 13, 0, 0, 16, 13); bo.g.restore()
  stage.card(bo, { x: cx - 0.95, y: 1.4, z: foot - 0.24, lean: 0.2, side: 'B', peep: true })
  set.floor((p) => {
    const X = cx * 16
    const Y = foot * 16
    pool(p, glow, X, Y - 4, 104, 66, 0.12, 4)
    for (let y = 24; y < 176; y++) for (let x = 24; x < 232; x++) {
      const e = Math.hypot((x - X) / 104, (y - Y) / 70)
      if (e < 0.94 && Math.abs(noise(x, y * 1.4, 19, 9) - 0.5) < 0.026) p.r(mix('#000000', glow, 0.36 * (1 - e)), x, y)
    }
    // The two lamps, on the floor in front of it and along it.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) p.poly(mix('#000000', '#ffd878', 0.12 + i * 0.1), [[X + s * 15 - 5, Y - 3], [X + s * 15 + 5, Y - 3], [X + s * (34 - i * 3) + (s > 0 ? 6 : 0) + 12 - i * 2, Y + 62 - i * 10], [X + s * (22 - i * 2) - (s > 0 ? 0 : 6) - 12 + i * 2, Y + 62 - i * 10]])
    for (const s of [-1, 1]) p.ell('#fff1b0', X + s * 15, Y - 1, 7, 3)
    void spark
  }, { wave: 0.8 })
  for (const s of [-1, 1]) stage.beam(cx + s * 0.95, foot + 0.9, 0.55, 1.7, 0.5, { top: 0.95, c: '#ffd878' })
}
