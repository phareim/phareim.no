/**
 * LORD OVERDUB cut from paper (`overdub.ts` draws him): a tall gentleman in a good suit, drawn as a jointed figure, one
 * sheet a pose. His face is two halves of two other people's, and they do not meet.
 */
import { dither, INK, speck, type Plate } from './cutout'

export const OVERDUB_W = 122
export const OVERDUB_H = 84
/** Where his feet are in the drawing, and where the drawing begins on the sheet. */
export const OVERDUB_AT = { x: 46, y: 70 }
export const OVERDUB_PAD = { x: 4, y: 12 }
export const OVERDUB_POSES = ['stand0', 'stand1', 'parry', 'tell', 'dash', 'point', 'change0', 'change1', 'lock0', 'lock1', 'hurt', 'enough', 'bare0', 'bare1', 'bareTell', 'bareDash', 'pant', 'burst', 'call', 'bend', 'last'] as const
export type OverdubPose = (typeof OVERDUB_POSES)[number]

const SUIT = '#2a1f4a'
const SUIT_DARK = '#1c1030'
const PIN = '#54259e'
const EDGE = '#9a4ff0'
const HOT = '#ff2fa0'
const HOT_LOW = '#b01874'
const WHITE = '#fff4ff'
const PALE = '#cfc6ff'
const COOL = '#2ff3ff'

type P = [number, number]
interface Pose {
  /** The chest over the hips, px forward; how low he stands; the head over the chest. */
  lean?: number
  low?: number
  head?: P
  tilt?: number
  /** Shoulder to elbow to hand, from the shoulder, near arm and far. */
  near: [P, P]
  far: [P, P]
  /** Hip to knee to foot, from the hip. */
  legs?: [[P, P], [P, P]]
  /** The sword in the near hand: the way it points (rad), or none. */
  sword?: number | null
  /** How far his coat's tails fly out behind. */
  tails?: number
  /** The coat open, and what is on his chest: two reels, turned `spin`. */
  open?: number
  mouth?: 'shut' | 'open' | 'wide'
}
const STAND: [[P, P], [P, P]] = [[[3, 12], [4, 25]], [[-4, 12], [-5, 25]]]

const POSES: Record<OverdubPose, Pose> = {
  // His guard: upright, side on, the point at your chest, the other hand at the small of his back.
  stand0: { near: [[7, 7], [15, 5]], far: [[-6, 8], [-3, 15]], sword: -0.16, legs: STAND },
  stand1: { near: [[7, 8], [15, 6]], far: [[-6, 8], [-3, 15]], sword: -0.1, legs: [[[5, 11], [8, 25]], [[-3, 12], [-8, 24]]], low: 0 },
  parry: { near: [[7, 1], [14, -4]], far: [[-7, 6], [-9, 13]], sword: -1.25, legs: STAND, head: [-1, 0] },
  // The arm drawn back at the height of his eyes, the point level: the long lunge.
  tell: { lean: -4, low: 3, near: [[-3, 4], [-9, -2]], far: [[8, 2], [17, -1]], sword: 0.02, legs: [[[7, 10], [10, 22]], [[-8, 9], [-13, 22]]], tails: 3 },
  dash: { lean: 9, low: 8, near: [[9, 2], [19, 3]], far: [[-9, 1], [-19, -2]], sword: 0.06, legs: [[[13, 5], [16, 17]], [[-10, 9], [-24, 16]]], tails: 12, head: [2, 1] },
  // The same, and somebody has turned the point of it a quarter round.
  bend: { lean: 6, low: 8, near: [[9, 0], [17, -3]], far: [[-9, 1], [-17, -5]], sword: 0.42, legs: [[[12, 5], [14, 17]], [[-10, 9], [-22, 16]]], tails: 9, head: [1, 1], tilt: 0.3, mouth: 'wide' },
  // One finger up; the shelves come.
  point: { near: [[10, 2], [15, -9]], far: [[-7, 7], [-5, 15]], sword: null, legs: STAND, tilt: -0.12 },
  // The coat open and both hands in his own chest: the one moment he is not looking.
  change0: { lean: 1, low: 1, near: [[10, 5], [19, 1]], far: [[-8, 7], [-4, 13]], sword: null, legs: STAND, head: [4, 4], tilt: 0.4, open: 0 },
  change1: { lean: 1, low: 2, near: [[10, 6], [18, 4]], far: [[-8, 7], [-3, 12]], sword: null, legs: STAND, head: [4, 5], tilt: 0.46, open: 1 },
  lock0: { lean: 5, low: 4, near: [[8, 1], [15, -4]], far: [[8, 4], [14, -1]], sword: -0.24, legs: [[[9, 9], [10, 21]], [[-8, 9], [-15, 21]]], tails: 4, mouth: 'wide' },
  lock1: { lean: 6, low: 5, near: [[8, 1], [16, -3]], far: [[8, 4], [15, 0]], sword: -0.16, legs: [[[10, 8], [11, 20]], [[-8, 9], [-15, 20]]], tails: 5, mouth: 'wide' },
  hurt: { lean: -7, low: 2, near: [[6, -3], [15, -8]], far: [[-9, -1], [-17, -7]], sword: null, legs: [[[6, 11], [11, 23]], [[-3, 12], [-5, 23]]], head: [-3, 1], tilt: -0.4, mouth: 'open', open: 0, tails: -2 },
  // RECORD: the hand up over his head, and the red light that does not come.
  enough: { lean: -2, near: [[10, -4], [14, -18]], far: [[-7, 7], [-11, 14]], sword: null, legs: [[[5, 12], [7, 25]], [[-5, 12], [-7, 25]]], head: [0, -1], tilt: -0.1, mouth: 'wide', tails: 3 },
  // No sword, and no manners.
  bare0: { lean: 6, low: 5, near: [[8, 6], [17, 3]], far: [[4, 8], [11, 11]], sword: null, legs: [[[8, 9], [9, 20]], [[-7, 9], [-12, 20]]], head: [3, 2], tails: 4, mouth: 'wide', open: 0 },
  bare1: { lean: 7, low: 6, near: [[8, 7], [16, 7]], far: [[5, 7], [13, 7]], sword: null, legs: [[[10, 7], [13, 19]], [[-5, 10], [-9, 18]]], head: [3, 2], tails: 6, mouth: 'open', open: 1 },
  bareTell: { lean: 7, low: 11, near: [[-6, 2], [-15, -4]], far: [[-7, 4], [-17, 1]], sword: null, legs: [[[10, 4], [9, 14]], [[-9, 4], [-16, 13]]], head: [5, 3], tails: 8, mouth: 'wide', open: 0 },
  bareDash: { lean: 14, low: 12, near: [[10, 0], [21, -2]], far: [[10, 3], [21, 5]], sword: null, legs: [[[6, 7], [-4, 13]], [[-10, 5], [-23, 10]]], head: [4, 3], tails: 16, mouth: 'wide', open: 1 },
  pant: { lean: 9, low: 7, near: [[5, 8], [3, 15]], far: [[1, 9], [-3, 15]], sword: null, legs: [[[7, 8], [8, 18]], [[-5, 8], [-7, 18]]], head: [6, 7], tilt: 0.55, mouth: 'open', open: 0 },
  burst: { lean: -1, low: 4, near: [[9, -4], [20, -9]], far: [[-9, -4], [-20, -9]], sword: null, legs: [[[8, 9], [12, 21]], [[-8, 9], [-12, 21]]], head: [0, -2], tilt: 0, mouth: 'wide', open: 1, tails: 10 },
  call: { lean: 2, low: 3, near: [[8, -4], [12, -16]], far: [[-8, -4], [-12, -16]], sword: null, legs: [[[7, 9], [10, 22]], [[-7, 9], [-10, 22]]], head: [1, 0], mouth: 'wide', open: 0, tails: 5 },
  // Nothing left, and he stands as he did at the first, and cannot see how.
  last: { near: [[6, 7], [12, 10]], far: [[-6, 7], [-11, 11]], sword: null, legs: STAND, head: [0, 0], tilt: 0.08, mouth: 'open', open: 2 },
}

const cloth = (x: number, y: number) => (((x * 2 + 200) >> 1) % 4 === 0 ? PIN : dither(x, y, 0.18) ? SUIT_DARK : SUIT)
const darkCloth = (x: number, y: number) => ((x + 200) % 4 === 0 ? SUIT : SUIT_DARK)

/** The face: two halves of two people on one head, each a little off the other. */
function face(p: Plate, x: number, y: number, tilt: number, mouth: Pose['mouth']) {
  const c = Math.cos(tilt)
  const s = Math.sin(tilt)
  const at = (u: number, v: number): P => [x + u * c - v * s, y + u * s + v * c]
  const half = (pts: P[], fill: string, shade: string, dx: number, dy: number) => p.poly(pts.flatMap(([u, v]) => at(u + dx, v + dy)), fill, { shade })
  // The far half is a younger man's, warm; the near half an older one's, white, and set too low.
  half([[0, -8], [5, -8], [8, -4], [8, 0], [10, 3], [8, 5], [7, 8], [4, 10], [0, 11]], '#f5c3a8', '#c98576', 0, -2)
  half([[-5, -8], [1, -9], [1, 11], [-1, 11], [-5, 6], [-7, 0]], WHITE, '#8f86b8', 0, 2)
  // A cheek with nothing in it.
  p.line(...at(-4, 6), ...at(-2, 9), '#8f86b8')
  p.line(...at(5, 3), ...at(4, 6), '#c98576')
  p.line(...at(1, -10), ...at(1, 13), INK)
  // Hair, oiled flat and straight back.
  p.poly([[8, -9], [5, -13], [-3, -13], [-9, -9], [-11, -2], [-10, 4], [-8, 2], [-7, -4], [-4, -7], [2, -7]].flatMap(q => at(q[0]!, q[1]!)), (px, py) => ((px * 2 + py * 3 + 300) % 5 ? '#5a5285' : '#8f86b8'), { lit: PALE, shade: '#2a1f4a' })
  // Two eyes, two colours, two heights.
  p.dot(...at(3, -4), WHITE, 4, 2)
  p.dot(...at(5, -4), COOL, 2, 2)
  p.line(...at(2, -6), ...at(7, -7), '#3a2418')
  p.disc(...at(-3, 1), 2.6, 2.2, INK, { ink: null })
  p.dot(...at(-3, 1), HOT, 2, 2)
  p.line(...at(-6, -2), ...at(0, 0), INK)
  // Half a moustache.
  p.line(...at(2, 2), ...at(7, 1), '#3a2418', 2)
  if (mouth === 'wide') { p.dot(...at(-3, 7), INK, 4, 4); p.dot(...at(2, 5), INK, 5, 3); p.dot(...at(2, 5), WHITE, 4, 1); p.dot(...at(-3, 7), PALE, 3, 1) } else if (mouth === 'open') { p.dot(...at(-2, 8), INK, 2, 2); p.dot(...at(2, 5), INK, 3, 2) } else { p.line(...at(-3, 8), ...at(0, 8), INK); p.line(...at(2, 5), ...at(6, 5), '#9e1638') }
}

/** A gloved hand; `claw`: open, reaching. */
function hand(p: Plate, x: number, y: number, a: number, claw: boolean) {
  p.disc(x, y, 2.6, 2.4, WHITE, { shade: PALE })
  if (!claw) return
  for (const d of [-0.7, -0.15, 0.4]) p.line(x + Math.cos(a + d) * 2, y + Math.sin(a + d) * 2, x + Math.cos(a + d) * 6, y + Math.sin(a + d) * 6, WHITE)
}

/** Where a pose has his near hand and which way his sword goes, from his feet, px (what else is drawn by it). */
export function handOf(pose: OverdubPose): { x: number; y: number; a: number | null } {
  const q = POSES[pose]
  return { x: (q.lean ?? 0) + 3 + q.near[1][0], y: -(25 - (q.low ?? 0)) - 19 + q.near[1][1], a: q.sword ?? null }
}

export function cutOverdub(p: Plate, pose: OverdubPose) {
  const q = POSES[pose]
  const lean = q.lean ?? 0
  const low = q.low ?? 0
  const hip: P = [OVERDUB_AT.x, OVERDUB_AT.y - 25 + low]
  const neck: P = [hip[0] + lean, hip[1] - 22]
  const sn: P = [neck[0] + 3, neck[1] + 3]
  const sf: P = [neck[0] - 4, neck[1] + 3]
  const bare = pose.startsWith('bare') || pose === 'pant' || pose === 'burst' || pose === 'call' || pose === 'last'
  const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]]
  const limb = (from: P, [k, f]: [P, P], fill: typeof cloth, ra: number, rb: number, rc: number) => {
    const [kx, ky] = add(from, k)
    const [fx, fy] = add(from, f)
    p.limb(from[0], from[1], kx, ky, ra, rb, fill, { lit: fill === cloth ? EDGE : PIN, shade: SUIT_DARK })
    p.limb(kx, ky, fx, fy, rb, rc, fill, { lit: fill === cloth ? EDGE : PIN, shade: SUIT_DARK })
    return [fx, fy] as P
  }
  // The collar behind his head: two points, lined in magenta.
  p.poly([neck[0] - 9, neck[1] + 4, neck[0] - 14, neck[1] - 13, neck[0] - 4, neck[1] - 6, neck[0] + 7, neck[1] - 5, neck[0] + 12, neck[1] - 10, neck[0] + 9, neck[1] + 4], (x, y) => (dither(x, y, (neck[1] + 2 - y) / 18) ? HOT_LOW : '#5b1040'), { lit: EDGE, shade: SUIT_DARK })
  // The coat's tails, lined in magenta: the first thing seen of him, and the last.
  const t = q.tails ?? 0
  const tail = (dx: number, dy: number) => p.poly([neck[0] - 5, neck[1] + 6, hip[0] + 3, hip[1] - 4, hip[0] + 4 - dx * 0.2, hip[1] + 12, hip[0] - 5 - dx, hip[1] + 23 - dy, hip[0] - 13 - dx * 1.2, hip[1] + 19 - dy, hip[0] - 8 - dx * 0.4, hip[1] + 4], (x, y) => (x > hip[0] - 5 - dx * 0.6 + (y - hip[1]) * -0.12 ? HOT_LOW : darkCloth(x, y)), { lit: EDGE, shade: INK })
  tail(t + 3, t * 0.7)
  // The far arm and the far leg.
  const farHand = limb(sf, q.far, darkCloth, 3, 2.6, 2)
  hand(p, farHand[0], farHand[1], Math.atan2(q.far[1][1] - q.far[0][1], q.far[1][0] - q.far[0][0]), bare)
  const legs = q.legs ?? STAND
  for (const [i, leg] of [[1, legs[1]], [0, legs[0]]] as const) {
    const [fx, fy] = limb([hip[0] + (i ? -2 : 2), hip[1]], leg, i ? darkCloth : cloth, 3.6, 3, 2)
    // A good shoe, with a light on it.
    p.poly([fx - 3, fy - 2, fx + 2, fy - 2, fx + 7, fy + 1, fx + 7, fy + 2.5, fx - 3, fy + 2.5], INK, { ink: PIN })
    p.dot(fx + 1, fy - 1, WHITE, 2, 1)
  }
  // The body of the coat: narrow at the waist, broad at the shoulder.
  p.poly([neck[0] - 10, neck[1] + 3, neck[0] - 7, neck[1], neck[0] - 3, neck[1] - 2, neck[0] + 5, neck[1] - 2, neck[0] + 9, neck[1] + 1, neck[0] + 10, neck[1] + 4, neck[0] + 7 - lean * 0.2, neck[1] + 12, hip[0] + 6, hip[1] + 3, hip[0] - 6, hip[1] + 3, neck[0] - 6 - lean * 0.3, neck[1] + 12], cloth, { lit: EDGE, shade: SUIT_DARK })
  // Shirt, cravat and lapels, or the coat open on what he keeps there.
  const mid: P = [neck[0] + 2 + lean * -0.1, neck[1] + 10]
  if (q.open === undefined) {
    p.poly([neck[0] - 1, neck[1], neck[0] + 6, neck[1], neck[0] + 3, neck[1] + 13], WHITE, { ink: null })
    p.line(neck[0] - 2, neck[1], neck[0] + 2, neck[1] + 13, HOT, 2)
    p.line(neck[0] + 7, neck[1], neck[0] + 4, neck[1] + 13, HOT)
    p.dot(neck[0] + 2, neck[1] + 2, HOT_LOW, 2, 6)
    p.dot(neck[0] + 2, neck[1] + 3, '#ffd23f')
    p.dot(neck[0] + 3, neck[1] + 15, '#ffd23f')
  } else {
    // Thrown open both ways, and nothing at all in him but the machine.
    for (const d of [-1, 1]) p.poly([neck[0] + d * 5, neck[1], neck[0] + d * 13 + 1, neck[1] + 7, neck[0] + d * 15, neck[1] + 20, hip[0] + d * 5, hip[1] + 2], (x, y) => (dither(x, y, 0.4) ? '#7a0f4c' : HOT_LOW), { lit: HOT, shade: SUIT_DARK })
    p.poly([neck[0] - 6, neck[1] + 1, neck[0] + 7, neck[1] + 1, neck[0] + 8, neck[1] + 17, hip[0] + 5, hip[1] + 2, hip[0] - 4, hip[1] + 2, neck[0] - 6, neck[1] + 15], (x, y) => (speck(x, y * 3) > 0.86 ? (speck(y, x) > 0.5 ? COOL : WHITE) : INK), { ink: INK })
    // A cassette's window, and its two reels.
    p.poly([mid[0] - 7, mid[1] - 5, mid[0] + 6, mid[1] - 5, mid[0] + 6, mid[1] + 6, mid[0] - 7, mid[1] + 6], '#1c1030', { ink: PALE })
    for (const [dx, r] of [[-3.5, q.open === 2 ? 1 : 3.4], [3, q.open === 2 ? 1 : 2.6]] as const) {
      p.disc(mid[0] + dx, mid[1] + 0.5, r, r, '#6a4432', { ink: null })
      p.dot(mid[0] + dx - 1, mid[1], q.open === 2 ? '#5a5285' : COOL, 2, 1)
      if (q.open === 1) p.dot(mid[0] + dx - 0.5, mid[1] - 1, WHITE, 1, 3)
      else p.dot(mid[0] + dx - 2, mid[1], WHITE, 4, 1)
    }
    p.line(mid[0] - 5, mid[1] + 5, mid[0] + 5, mid[1] + 5, q.open === 2 ? '#5a5285' : HOT)
  }
  // The collar, high and white, and the head on it.
  p.poly([neck[0] - 4, neck[1] + 1, neck[0] - 4, neck[1] - 4, neck[0] + 6, neck[1] - 3, neck[0] + 5, neck[1] + 1], WHITE, { shade: PALE })
  const h = q.head ?? [0, 0]
  face(p, neck[0] + 1 + h[0], neck[1] - 9 + h[1], q.tilt ?? 0, q.mouth)
  // The near arm, over everything, and the sword in it.
  if (q.sword !== null && q.sword !== undefined) {
    const [hx, hy] = add(sn, q.near[1])
    const [ux, uy] = [Math.cos(q.sword), Math.sin(q.sword)]
    p.line(hx, hy + 1, hx + ux * 31, hy + uy * 31 + 1, INK, 3)
    p.line(hx, hy, hx + ux * 31, hy + uy * 31, WHITE, 2)
    p.line(hx + 1, hy + 1, hx + ux * 28 + 1, hy + uy * 28 + 1, HOT)
    // A cup guard, gold.
    p.disc(hx + ux * 3, hy + uy * 3, 2.2 + Math.abs(uy) * 1.6, 2.2 + Math.abs(ux) * 2, '#ffd23f', { shade: '#c4861c' })
  }
  const nearHand = limb(sn, q.near, cloth, 3.6, 3, 2.2)
  p.line(nearHand[0] - 2, nearHand[1] + 2, nearHand[0] + 2, nearHand[1] + 2, HOT)
  hand(p, nearHand[0], nearHand[1], Math.atan2(q.near[1][1] - q.near[0][1], q.near[1][0] - q.near[0][0]), bare)
  if (pose === 'point' || pose === 'enough') p.line(nearHand[0], nearHand[1] - 2, nearHand[0] + 1, nearHand[1] - 7, WHITE, 2)
  if (pose.startsWith('change')) {
    // One reel in his hand, and the tape by the yard between it and him.
    let from: P = [mid[0] + 3, mid[1] + 1]
    const turn = pose === 'change1' ? 1 : 0
    for (let i = 1; i <= 26; i++) {
      const k = i / 26
      const to: P = [mid[0] + 3 + (nearHand[0] - mid[0]) * k + Math.sin(i * 0.8 + turn) * 4 * Math.sin(k * Math.PI), mid[1] + 1 + (nearHand[1] - mid[1]) * k + Math.sin(k * Math.PI) * 27]
      p.line(...from, ...to, i % 5 === 0 ? '#e07a4e' : '#6a4432', 2)
      if (i % 7 === 3) p.dot(...to, WHITE)
      from = to
    }
    const [rx, ry] = [nearHand[0] + 3, nearHand[1] - 3]
    p.disc(rx, ry, 6, 6, '#6a4432', { lit: '#e07a4e', shade: '#3a2418' })
    p.disc(rx, ry, 2.8, 2.8, COOL, { ink: null })
    p.line(rx + (turn ? -1 : -2), ry + (turn ? -2 : 0), rx + (turn ? 1 : 2), ry + (turn ? 2 : 0), INK)
  }
}
