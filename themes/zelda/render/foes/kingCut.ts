/**
 * The STATIC KING, cut from paper (`cutout.ts`), one sheet a part and a pose (`king.ts` lays them on one another): a big
 * cathode set with one eye on its glass, a pair of chrome gloves that belong to nobody, and a crown of the same glass
 * as what flies round him. And what he comes to when he falls: the static tears, runs out, and there is a picture under
 * it. (0, 0) is on the ground under him while he hangs over it; a crown's is under the middle of its band.
 */
import { dither, INK, type Plate, speck } from './cutout'

export const KING_SHEET = { w: 64, h: 50, x: 32, y: 40 }
export const CROWN_SHEET = { w: 40, h: 34, x: 20, y: 24 }
/** His middle, and how far the glass and the case round it reach from there. */
export const MID = -19
const GLASS = [14, 11] as const
const CASE = [17.4, 14.6] as const

/** Is (x, y) in a tube's face, `rx` by `ry` about his middle? Rounder than a box, squarer than an eye. */
const tube = (rx: number, ry: number, my = MID) => (x: number, y: number) => Math.abs(x / rx) ** 2.7 + Math.abs((y - my) / ry) ** 2.7 <= 1

/** Static, from its darkest dot to its lightest. */
const HISS = ['#141026', '#2b2145', '#4a3a68', '#7a6a98', '#b4a6dc'] as const
const NEON = '#ff2fa0'
const chrome = (x: number, y: number) => (dither(x + 80, y + 80, 0.5 - (y - MID) / 26 - x / 60) ? '#a79fd0' : '#6d629c')
const CHROME = { lit: '#e6deff', shade: '#3d3266' }

/** Snow on a tube: `hot` 0 to 1 how light it is; `n`: which of its moments; rounded, for it is a ball of glass. */
function snow(x: number, y: number, n: number, hot: number): string {
  const v = speck(x * 3 + n * 131, y * 7 + n * 57)
  const round = 1 - (x / GLASS[0]) ** 2 * 0.35 - ((y - MID) / GLASS[1]) ** 2 * 0.45 - (y - MID) * 0.018
  return HISS[Math.max(0, Math.min(4, Math.floor(v * 3.1 + round * 2.2 * hot - 0.3)))]!
}

/** The case: chrome about a tube, two knobs and a grille. `glass`: how much of it the tube takes, px more than at rest. */
function set(p: Plate, glass: number, face: (x: number, y: number) => string) {
  p.ply(tube(...CASE), chrome, CHROME)
  p.ply(tube(GLASS[0] + glass, GLASS[1] + glass), face, { shade: '#141026' })
  // The light of the room, on the glass.
  p.dot(-10, MID - 7, '#efe8ff', 3); p.dot(-11, MID - 6, '#efe8ff', 1, 2)
  p.dot(9, MID + 12, NEON, 2, 2); p.dot(5, MID + 13, '#ffd23f', 2)
  for (let x = -9; x < -2; x += 2) p.dot(x, MID + 13, INK)
}

/** A chrome glove, its middle at (x, y). `d`: 0 loose, 1 made a fist, 2 flung open; `m`: which hand. */
function glove(p: Plate, x: number, y: number, m: number, d = 0) {
  p.disc(x, y, 3, d === 1 ? 2.6 : 3, chrome, CHROME)
  if (d === 2) for (const [ax, ay] of [[4, -3.6], [5.4, -0.6], [4.4, 2.6]] as const) p.limb(x, y, x + m * ax, y + ay, 1.1, 0.8, '#a79fd0', CHROME)
  else if (d === 0) for (const i of [-1.6, 0.2, 2]) p.limb(x + i, y + 1.6, x + i - m * 0.5, y + 4.4, 0.9, 0.7, '#8a80b8', CHROME)
  p.dot(x - 1, y - 1, '#ffffff')
}

/** The bars of a test card, west to east, no lighter than a tube that is only warm. */
const BARS = ['#b4a6dc', '#c9a83a', '#2aa6b8', '#3f9a5a', '#a8327e', '#8a2a4a', '#3a3aa0'] as const

export type KingPose = 'rest0' | 'rest1' | 'breath' | 'throw' | 'dazed0' | 'dazed1'
export function cutKing(p: Plate, pose: KingPose) {
  const n = pose === 'rest1' || pose === 'dazed1' ? 1 : pose === 'breath' ? 2 : pose === 'throw' ? 3 : 0
  if (pose === 'breath') {
    // Drawn in: the hands at the glass, the glass a px out of its case and burning at the rim.
    set(p, 1, (x, y) => (tube(GLASS[0] - 1, GLASS[1] - 1)(x + 0.5, y + 0.5) ? snow(x, y, n, 1.15) : NEON))
    for (const m of [-1, 1]) glove(p, m * 18, MID + 1, m, 1)
  } else if (pose === 'throw') {
    set(p, 0, (x, y) => (Math.hypot(x, (y - MID) * 1.3) > 9.5 && dither(x + 80, y + 80, 0.5) ? '#ff8ae0' : snow(x, y, n, 1.4)))
    for (const m of [-1, 1]) glove(p, m * 22, MID - 3, m, 2)
  } else if (pose === 'dazed0' || pose === 'dazed1') {
    // What they show when there is nothing to send, and it rolls.
    set(p, 0, (x, y) => {
      const v = y - MID + 11 + n
      return v % 11 === 0 ? '#141026' : v > 17 ? snow(x, y, n + 4, 0.55) : BARS[Math.floor((x + 14) / 4)] ?? '#2b2145'
    })
    for (const m of [-1, 1]) glove(p, m * 19, MID + 11 + (m > 0 ? n : 1 - n), m, 0)
  } else {
    set(p, 0, (x, y) => {
      // A line or two of it pulled aside, and its colour come loose.
      if (n ? y === MID - 8 && x > -6 : y === MID - 9 && x < 8) return n ? NEON : '#2ff3ff'
      if (n ? y === MID + 8 && x < 4 : y === MID + 7 && x > -3) return n ? '#2ff3ff' : NEON
      return snow(x, y, n, 1)
    })
    for (const m of [-1, 1]) glove(p, m * 21, MID + 5 + (m > 0 ? n : 1 - n), m, 0)
  }
}

export type KingEye = 'left' | 'mid' | 'right' | 'thin' | 'wide' | 'card'
/** What he looks with. `card`: he does not; it is the one they show when there is nothing to send. */
export function cutEye(p: Plate, eye: KingEye) {
  const at = MID - 0.5
  if (eye === 'card') {
    // The ring and the cross in the middle of a test card.
    p.disc(0, at, 8.4, 7.4, (x, y) => (Math.abs(y + 0.5 - at) < 1 || x === 0 || x === -1 ? '#ffffff' : ((x + 40) >> 1) % 2 === (y > at ? 0 : 1) ? '#141026' : '#4a3a68'), { lit: '#ffffff', shade: '#ffffff' })
    return
  }
  const [rx, ry] = eye === 'thin' ? [9, 2.6] : eye === 'wide' ? [9.4, 7.6] : [9, 6]
  p.disc(0, at, rx, ry, (x, y) => (dither(x + 80, y + 80, 0.25 + (y - at) / 14) ? '#b4a6dc' : '#fff4ff'), { lit: '#ffffff', shade: '#8a7ab8' })
  const x = eye === 'left' ? -3.4 : eye === 'right' ? 3.4 : 0
  const r = eye === 'wide' ? 3.2 : 4.4
  // (The iris is behind the lids.)
  p.ply((px, py) => Math.hypot(px - x, py - at) <= r && (px / rx) ** 2 + ((py - at) / ry) ** 2 <= 0.86, (px, py) => (py < at - 1 ? '#ff8ae0' : py > at + 1.6 ? '#b81a78' : NEON), { ink: null })
  p.disc(x, at, eye === 'wide' ? 1.3 : 2, eye === 'thin' ? 1.4 : eye === 'wide' ? 1.3 : 2, INK, { ink: null })
  if (eye !== 'thin') p.dot(x - 3, at - 3, '#ffffff', 2)
}

/** The five shards of it, west to east: where each stands on the band and how high. The order they go in. */
const SHARDS = [[-10.4, 8], [-5.4, 11], [0, 14.4], [5.4, 11], [10.4, 8]] as const
const LOST = [4, 1] as const
/** His crown with `n` of its five shards, leaning by `a`. */
export function cutCrown(p: Plate, n: number, a: number) {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const at = (...q: number[]) => q.map((_, i) => (i % 2 ? q[i - 1]! * s + q[i]! * c : q[i]! * c - q[i + 1]! * s))
  const gone: readonly number[] = LOST.slice(0, 5 - n)
  SHARDS.forEach(([x, h], i) => {
    const lean = x * 0.16
    if (gone.includes(i)) { p.poly(at(x - 2, -3, x + 2, -3, x + 0.6, -4.6, x - 0.4, -4.2, x - 1.2, -5.8), '#7a1a58', { lit: '#b81a78' }); return }
    p.poly(at(x - 2.4, -3, x + 2.4, -3, x + 2.2 + lean * 0.5, -h * 0.5 - 2.4, x + lean, -h - 3, x - 2.2 + lean * 0.5, -h * 0.5 - 2.4), NEON, { lit: '#ff9ae4', shade: '#b81a78' })
    const [tx, ty] = at(x + lean, -h - 1.4)
    p.dot(Math.floor(tx!), Math.floor(ty!), '#ffffff')
  })
  p.poly(at(-13, -4, 0, -3, 13, -4, 12.4, 0, 0, 1, -12.4, 0), (x) => (((x + 64) % 5) === 0 ? '#fff1b0' : '#ffb51e'), { lit: '#ffe27a', shade: '#a8581c' })
}
/** The same crown on the floor, on its side: the ring is seen, and what is through it. */
export function cutCrownDown(p: Plate) {
  // The shards on the far side of the ring, then the near.
  p.poly([-2, -13, 1, -15.4, 9.6, -17.6, 3, -11.6], '#b81a78', { lit: '#ff5fc0', shade: '#7a1a58' })
  p.poly([2, -9.4, 3, -13, 17, -10, 4, -6.4], NEON, { lit: '#ff9ae4', shade: '#b81a78' })
  p.poly([-1, -4, 2, -7.4, 13.6, -2.4, 3, -0.4], NEON, { lit: '#ff9ae4', shade: '#b81a78' })
  p.dot(14, -11, '#ffffff', 2); p.dot(11, -3, '#ffffff', 2)
  p.poly([-6, -15.6, -1, -15, 3.4, -11, 4.4, -7.4, 3, -2.6, -1, 0, -6, 0], (x, y) => ((y + 60) % 5 === 0 ? '#fff1b0' : '#ffb51e'), { lit: '#ffe27a', shade: '#a8581c' })
  p.disc(-6, -7.8, 4.6, 7.8, '#ffb51e', { lit: '#ffe27a', shade: '#a8581c' })
  p.disc(-6.2, -7.8, 3, 6, (x, y) => (dither(x + 80, y + 80, 0.35) ? '#7a3a2a' : '#4a1c30'), { ink: null })
}

// ---------------------------------------------------------------------------
// He falls
// ---------------------------------------------------------------------------

/** He swells a little as he goes: the glass is all of him there is left to see. */
const LAST = [18.6, 15.6] as const
const PANE = [17, 14] as const

/**
 * The picture under the static, (x, y) from its middle: a long table under a lamp, a bowl of soup at each end of it with
 * the steam still going up, bread, a bottle, and two chairs drawn out from it. Nobody has sat down. (What stands on it is
 * not the same on both sides, or the whole of it is a face; and what the lamp falls on is in inks that shine in the paper
 * view, `vividNeon` in `paper/standees.ts`: a tube is not lit.)
 */
export function supper(x: number, y: number): string {
  const ax = x < 0 ? -x - 1 : x
  const lit = x < 0
  // The lamp: a cord, a shade, the light in it.
  if (y < -10) return ax < 1 ? '#2a1024' : room(x, y)
  if (y < -7 && ax < 1 + (y + 11) * 1.5) return lit ? '#ff6a4a' : '#c23c40'
  if (y === -7 && ax < 5) return '#fff07a'
  // A bowl before each chair, and what goes up from it.
  if (y > -2 && y < 1 && ax > 5 - y && ax < 9 - y) return y ? '#78f4ff' : '#3a8ad0'
  if (y > -7 && y < -2 && ax === 7 + (y & 1)) return '#fff6e0'
  // The bread, and the bottle.
  if (y > -2 && y < 1 && x > 0 && x < 5) return y ? '#ffa84a' : '#a84c2c'
  if (x > -4 && x < -1 && y > -3 && y < 1) return x === -3 ? '#50f0a8' : '#1f6a60'
  if (x === -3 && y > -5 && y < -2) return '#2f9a80'
  // The cloth: the top of it, and how far it hangs.
  if (y === 1 && ax < 11) return '#fff07a'
  if (y > 1 && y < 5 && ax < 11 && (y < 4 || ax > 7)) return (x + 61) % 5 === 0 ? '#d8803c' : lit ? '#ffd070' : '#ffbc5a'
  if (y > 3 && y < 10 && (ax === 8 || ax === 7)) return ax === 8 ? '#2a1024' : '#7a3428'
  // The chairs, seen from the side: a back as high as somebody's shoulders, a seat, two legs.
  if (y > -7 && y < 4 && (ax === 14 || ax === 13)) return ax === 13 ? '#ffb45a' : '#a84c2c'
  if (y > 3 && y < 6 && ax > 11 && ax < 15) return y === 4 ? '#ffd070' : '#a84c2c'
  if (y > 5 && y < 10 && (ax === 11 || ax === 13)) return ax === 11 ? '#ffb45a' : '#c8703a'
  return room(x, y)
}
/** What the lamp makes of the room: warm round it, and less and less so. */
function room(x: number, y: number): string {
  if (y > 9) return dither(x + 80, y + 80, 0.8 - Math.abs(x + 0.5) / 15) ? '#8a4440' : '#4a1c34'
  const d = Math.hypot(x + 0.5, (y + 6) * 0.9)
  if (d < 9) return dither(x + 80, y + 80, 1.6 - d / 6) ? '#c8643a' : '#a0483c'
  return dither(x + 80, y + 80, 1.9 - d / 8.5) ? '#a0483c' : dither(x + 81, y + 80, 1.9 - d / 13) ? '#6a2a3c' : '#4a1c34'
}

/** The first third of a second: `i` 0 to 3. The static tears along its lines, the eye goes from the outside in, the hands drop. */
export function cutTorn(p: Plate, i: number) {
  const far = [2, 4, 6, 5][i]!
  const raw = tube(...CASE)
  const rim = tube(GLASS[0], GLASS[1])
  const off = (y: number) => { const row = Math.floor((y + 60) / 3); return Math.round((speck(row, i * 17 + 3) - 0.5) * 2 * far) }
  p.ply((x, y) => raw(x - off(Math.floor(y)), y), (x, y) => {
    const u = x - off(y)
    if (!rim(u + 0.5, y + 0.5)) return chrome(u, y)
    // What is left of the eye.
    const eye = 1 - i * 0.3
    if (i < 3 && (u / (9 * eye)) ** 2 + ((y - MID) / (6 * eye)) ** 2 < 1) return Math.hypot(u, y - MID) < 4.4 * eye ? (Math.hypot(u, y - MID) < 2 ? INK : NEON) : '#fff4ff'
    const c = snow(u, y, 20 + i, 1.5)
    return speck(u, y * 5 + i) < 0.05 ? (i % 2 ? '#2ff3ff' : NEON) : c
  }, { lit: '#ffffff', shade: '#3d3266' })
  for (const m of [-1, 1]) if (i < 3) glove(p, m * (20 + i), MID + 6 + i * i * 1.6, m, 0)
}
/** The static runs out: `k` 0 to 1 how much of the picture is there. */
export function cutSupper(p: Plate, k: number) {
  p.ply(tube(...LAST), chrome, CHROME)
  p.ply(tube(...PANE), (x, y) => (speck(x + 7, y * 3 + 5) > k ? snow(x, y, 30 + Math.round(k * 8), 1.1) : supper(x, y - MID)), { shade: '#5a2834' })
}
/** It shuts: the whole of him, picture and case, pressed to `h` px either side of the line he goes out on. */
export function cutShut(p: Plate, h: number) {
  const k = h / LAST[1]
  const w = LAST[0] + (1 - k) * 3
  p.ply(tube(w, h), (x, y) => {
    const v = (y + 0.5 - MID) / k
    const u = (x + 0.5) * (LAST[0] / w)
    if (Math.abs(y + 0.5 - MID) < 1.1 + (1 - k)) return '#fffdf0'
    if (!tube(...PANE, 0)(u, v)) return chrome(x, y)
    return supper(Math.floor(u), Math.floor(v))
  }, { lit: '#ffe9b0', shade: '#7a3c30' })
}
/** With nothing moving there is one more still: the glass, dark. */
export function cutDark(p: Plate) {
  p.ply(tube(...LAST), (x, y) => (dither(x + 80, y + 80, 0.5 - (y - MID) / 26) ? '#6d629c' : '#4a3f74'), { lit: '#a79fd0', shade: '#2b2145' })
  p.ply(tube(...PANE), (x, y) => (dither(x + 80, y + 80, 0.4 - (x + y - MID) / 30) ? '#1c1636' : '#120c24'), { shade: '#0b0616' })
  p.dot(-10, MID - 7, '#8a80b8', 3); p.dot(-11, MID - 6, '#8a80b8', 1, 2)
}
