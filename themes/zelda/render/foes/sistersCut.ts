/**
 * The sisters as they stand in LORD OVERDUB's last room (`overdub.ts` draws them with him), cut from paper with
 * `cutout.ts`, one sheet a pose. Alma is a recording, so she is phosphor: green and white, brightest in the dark, and
 * two thirds of his height. Mossa has come in by the door, so she is in her own colours: a round back in a green shawl,
 * a pencil through her hair, good shoes, and in her hands the iron, which was a breastplate.
 * Both are drawn turned to the right, with (0, 0) between the feet and y down.
 */
import { dither, INK, type Plate } from './cutout'

export const SISTER = { w: 108, h: 76, x: 46, y: 66 }

type P = [number, number]
type Fill = (x: number, y: number) => string

// ---- Alma --------------------------------------------------------------------------------------------------------
const G = { white: '#f4fff8', hi: '#c8ffe2', mid: '#62eda6', low: '#26a476', deep: '#13654f', dark: '#0a3532', ink: '#03130f' }
export const PHOSPHOR = '#7dffb8'

interface AlmaPose {
  lean?: number
  low?: number
  /** Her sword hand and the other, from the shoulder; the way the sword points (rad). */
  near: P
  far: P
  sword: number
  /** Her feet, from the middle. */
  feet: [P, P]
  hair?: number
  kneel?: boolean
  mouth?: boolean
}
export const ALMA_POSES = {
  guard: { near: [9, 8], far: [-5, 9], sword: 0.5, feet: [[4, 0], [-4, 0]], hair: 2 },
  walk0: { lean: 2, near: [9, 6], far: [-7, 7], sword: 0.2, feet: [[8, 0], [-7, 0]], hair: 6 },
  walk1: { lean: 2, low: 1, near: [9, 7], far: [-6, 8], sword: 0.26, feet: [[2, 0], [-1, -1]], hair: 5 },
  cut: { lean: 6, low: 4, near: [14, 2], far: [-9, 4], sword: -0.04, feet: [[13, 0], [-10, 0]], hair: 10, mouth: true },
  lock0: { lean: 5, low: 3, near: [11, -9], far: [9, -5], sword: -1.12, feet: [[11, 0], [-11, 0]], hair: 4, mouth: true },
  lock1: { lean: 6, low: 4, near: [12, -8], far: [10, -4], sword: -1.04, feet: [[11, 0], [-11, 0]], hair: 5, mouth: true },
  thrown: { lean: -11, low: 3, near: [7, -8], far: [9, -2], sword: -1.1, feet: [[9, -4], [-2, 0]], hair: -8, mouth: true },
  down: { lean: 3, low: 11, near: [8, 3], far: [6, 9], sword: 1.5, feet: [[8, 0], [-12, 0]], hair: 3, kneel: true },
} as const satisfies Record<string, AlmaPose>
export type AlmaPoseName = keyof typeof ALMA_POSES

export function cutAlma(p: Plate, name: AlmaPoseName) {
  const q: AlmaPose = ALMA_POSES[name]
  const lean = q.lean ?? 0
  const low = q.low ?? 0
  const hip: P = [lean * 0.25, -19 + low]
  const neck: P = [lean, -31 + low]
  const ink = { ink: G.ink }
  // (A picture tube's lines go through everything she is.)
  const cloth: Fill = (x, y) => (((y % 3) + 3) % 3 === 0 ? G.hi : x < neck[0] - 3 + (y - neck[1]) * -0.1 && dither(x + 64, y + 128, 0.6) ? G.low : G.mid)
  const under: Fill = (x, y) => (((y % 3) + 3) % 3 === 0 ? G.low : G.deep)
  const h = q.hair ?? 0
  // Her hair, tied with a strip of tape, and it does not come along at once.
  p.poly([neck[0] - 2, neck[1] - 11, neck[0] - 7 - h * 0.6, neck[1] - 8, neck[0] - 10 - h * 1.1, neck[1] + 2 - Math.abs(h) * 0.5, neck[0] - 7 - h * 0.7, neck[1] - 1, neck[0] - 7 - h * 0.7, neck[1] + 5 - Math.abs(h) * 0.4, neck[0] - 4, neck[1] - 3], (x, y) => (dither(x + 64, y + 128, 0.4) ? G.dark : G.deep), { lit: G.low, ...ink })
  // The far arm.
  const sf: P = [neck[0] - 2, neck[1] + 3]
  const farHand: P = [sf[0] + q.far[0], sf[1] + q.far[1]]
  p.limb(sf[0], sf[1], farHand[0], farHand[1], 2.6, 1.9, under, { lit: G.low, ...ink })
  p.disc(farHand[0], farHand[1], 1.8, 1.8, G.hi, ink)
  // Legs, in boots.
  for (const [i, f] of [[1, q.feet[1]], [0, q.feet[0]]] as const) {
    const knee: P = q.kneel && i ? [hip[0] - 4, -1] : [(hip[0] + f[0]) / 2 + 2.5, (hip[1] + f[1]) / 2]
    p.limb(hip[0] + (i ? -1.5 : 1.5), hip[1], knee[0], knee[1], 2.8, 2.3, under, ink)
    p.limb(knee[0], knee[1], f[0], f[1] - 2, 2.3, 1.8, i ? under : cloth, ink)
    p.poly([f[0] - 2, f[1] - 3, f[0] + 2, f[1] - 3, f[0] + 5, f[1], f[0] - 2, f[1]], G.dark, { lit: G.mid, ...ink })
  }
  // The coat, to her heels, open in front: one tail of it goes with each leg.
  const [a, b] = [q.feet[0][0], q.feet[1][0]]
  const hem = q.kneel ? -1 : -4
  p.poly([neck[0] - 5, neck[1] + 1, neck[0] + 1, neck[1] + 1, hip[0] + 1, hip[1] + 2, b * 0.5 + 1, hem, b - 6 - h * 0.5, hem - Math.abs(h) * 0.35, hip[0] - 6, hip[1] - 1], cloth, { lit: G.white, shade: G.deep, ...ink })
  p.poly([neck[0], neck[1] + 1, neck[0] + 5, neck[1] + 1, hip[0] + 5, hip[1], a * 0.75 + 3, hem - 1, a * 0.4 - 1, hem - 3, hip[0] + 1, hip[1] + 2], cloth, { lit: G.white, shade: G.deep, ...ink })
  p.line(neck[0] + 1, neck[1] + 2, hip[0] + 1, hip[1] + 1, G.dark)
  p.dot(hip[0] - 5, hip[1] - 2, G.white, 11, 1)
  p.dot(hip[0] + 1, hip[1] - 3, G.white, 2, 3)
  // The head: a jaw that has decided, one eye to be seen, a fringe.
  const hx = neck[0] + 1
  const hy = neck[1] - 6
  p.poly([hx - 4, hy - 5, hx + 4, hy - 5, hx + 5, hy, hx + 6, hy + 2, hx + 4, hy + 6, hx, hy + 7, hx - 4, hy + 4], G.white, { shade: G.mid, ...ink })
  p.poly([hx - 5, hy + 3, hx - 6, hy - 4, hx - 2, hy - 8, hx + 3, hy - 8, hx + 6, hy - 4, hx + 2, hy - 4, hx - 1, hy - 1, hx - 2, hy + 3], (x, y) => (dither(x + 64, y + 128, 0.35) ? G.dark : G.deep), { lit: G.low, ...ink })
  p.dot(hx - 7, hy - 5, G.white, 2, 4)
  p.dot(hx + 2, hy - 1, G.ink, 2, 2)
  p.dot(hx + 1, hy - 3, G.ink, 4, 1)
  if (q.mouth) p.dot(hx + 2, hy + 3, G.ink, 3, 2)
  else p.dot(hx + 2, hy + 4, G.deep, 3, 1)
  // The sword: taller than is sensible. A guard, a long bright blade.
  const sn: P = [neck[0] + 3, neck[1] + 3]
  const hand: P = [sn[0] + q.near[0], sn[1] + q.near[1]]
  const c = Math.cos(q.sword)
  const s = Math.sin(q.sword)
  const L = q.kneel ? 17 : 29
  const at = (u: number, v: number): P => [hand[0] + u * c - v * s, hand[1] + u * s + v * c]
  p.poly([...at(3, -1.8), ...at(L - 4, -1.8), ...at(L, 0), ...at(L - 4, 1.8), ...at(3, 1.8)], (x, y) => ((x - hand[0]) * -s + (y - hand[1]) * c < 0 ? '#ffffff' : G.hi), { ink: G.ink })
  p.poly([...at(2, -4.5), ...at(3.6, -4.5), ...at(3.6, 4.5), ...at(2, 4.5)], G.mid, ink)
  p.limb(...at(-4, 0), ...at(1, 0), 1, 1, G.low, ink)
  // The arm that has it.
  p.limb(sn[0], sn[1], (sn[0] + hand[0]) / 2 - 1, (sn[1] + hand[1]) / 2 + 2, 2.8, 2.4, cloth, { lit: G.white, shade: G.deep, ...ink })
  p.limb((sn[0] + hand[0]) / 2 - 1, (sn[1] + hand[1]) / 2 + 2, hand[0], hand[1], 2.4, 2, cloth, { lit: G.white, shade: G.deep, ...ink })
  p.disc(hand[0], hand[1], 2.1, 2.1, G.white, ink)
}

// ---- Mossa -------------------------------------------------------------------------------------------------------
export type MossaPose = 'walk0' | 'walk1' | 'hold' | 'brace' | 'rest0' | 'rest1'
/** Where the iron is in her hands, from between her feet. */
export const HANDS: Record<MossaPose, P> = { walk0: [13, -19], walk1: [13, -18], hold: [14, -20], brace: [16, -22], rest0: [13, -15], rest1: [13, -14] }

export function cutMossa(p: Plate, pose: MossaPose) {
  const walk = pose === 'walk0' ? 1 : pose === 'walk1' ? -1 : 0
  const brace = pose === 'brace' ? 1 : 0
  const down = pose === 'rest1' ? 1 : 0
  const coat: Fill = (x, y) => ((x + 90) % 5 === 0 ? '#4a2438' : dither(x + 64, y + 128, 0.2) ? '#5a2c44' : '#7a3c56')
  const wool: Fill = (x, y) => ((x + y * 2 + 300) % 6 === 0 ? '#a8d890' : (x * 2 - y + 400) % 7 === 0 ? '#2f5a2c' : '#5c9448')
  // The shoes. She has had them on once before.
  const feet: [P, P] = walk ? [[7 * walk + 2, 0], [-6 * walk, walk > 0 ? -1 : 0]] : brace ? [[9, 0], [-9, 0]] : [[5, 0], [-4, 0]]
  for (const [i, f] of [[1, feet[1]], [0, feet[0]]] as const) {
    p.limb(i ? -2 : 2, -9, f[0], f[1] - 4, 2.2, 1.8, '#e8c8b0', { shade: '#a8787a' })
    p.poly([f[0] - 4, f[1] - 3, f[0] + 1, f[1] - 4, f[0] + 7, f[1] - 1, f[0] + 7, f[1] + 1, f[0] - 1, f[1], f[0] - 2, f[1] + 1.5, f[0] - 4, f[1] + 1.5], '#e0143c', { lit: '#ffb0b8', shade: '#7a0f2c' })
    p.dot(f[0] + 2, f[1] - 3, '#ffffff', 2, 1)
  }
  // The coat.
  p.poly([-11, -26, -3, -31, 7, -29, 10, -20, 11, -6, -12 - brace * 2, -6, -13, -16], coat, { lit: '#ff7ab8', shade: '#2a1428' })
  p.dot(-12, -7, '#c86a8a', 23, 1)
  p.line(5, -20, 6, -7, '#2a1428')
  for (const y of [-18, -13, -9]) p.dot(7, y, '#ffd23f', 1, 1)
  // The shawl, wound twice, and the end of it down her back.
  p.poly([-13, -22, -11, -29, -4, -34, 6, -33, 10, -28, 8, -21, 0, -18, -8, -18], wool, { lit: '#d0f0b0', shade: '#1c3420' })
  p.poly([-13, -23, -8, -22, -9 - walk, -9, -14 - walk, -10], wool, { lit: '#d0f0b0', shade: '#1c3420' })
  // Her head: grey hair in a knot, a pencil through it, glasses with the light in them.
  const hx = 4 + brace * 2
  const hy = -37 + down
  p.disc(hx - 7, hy - 5, 4.4, 4, (x, y) => (dither(x + 64, y + 128, 0.3) ? '#a79dc8' : '#e8e0ff'), { lit: '#ffffff', shade: '#7a6ea0' })
  p.line(hx - 13, hy - 9, hx - 2, hy - 2, '#ffd23f', 2)
  p.dot(hx - 14, hy - 10, '#ff2fa0', 2, 2)
  p.poly([hx - 5, hy - 5, hx + 3, hy - 6, hx + 6, hy - 2, hx + 7, hy + 1, hx + 5, hy + 5, hx, hy + 6, hx - 4, hy + 3], '#dc9c80', { lit: '#ffd2b0', shade: '#9a5450' })
  p.poly([hx - 6, hy + 2, hx - 7, hy - 4, hx - 3, hy - 9, hx + 3, hy - 9, hx + 6, hy - 4, hx + 1, hy - 5, hx - 2, hy - 1, hx - 3, hy + 3], (x, y) => ((x * 2 - y * 3 + 400) % 7 < 2 ? '#ffffff' : '#c8bee8'), { lit: '#ffffff', shade: '#7a6ea0' })
  p.dot(hx, hy - 2, '#ffd23f', 7, 4)
  p.dot(hx + 1, hy - 1, '#d8ffff', 2, 2)
  p.dot(hx + 4, hy - 1, '#d8ffff', 2, 2)
  p.dot(hx + 2, hy - 1, INK, 1, 2)
  p.dot(hx + 5, hy - 1, INK, 1, 2)
  p.dot(hx + 2, hy + 3, '#7a2c38', 3, 1)
  // Both arms, to the iron.
  const [ax, ay] = HANDS[pose]
  p.limb(6, -25, ax - 5, ay + 2, 3, 2.2, coat, { lit: '#ff7ab8', shade: '#2a1428' })
  p.disc(ax - 4, ay + 1, 2.2, 2.2, '#dc9c80', { shade: '#9a5450' })
}

/** The iron: held open, shut on something, turned a quarter, and as she keeps it, his sword's end standing out of it. */
export type IronState = 'open' | 'shut' | 'turn' | 'kept'
export const IRON_AT = { w: 60, h: 48, x: 24, y: 26 }
export function cutIron(p: Plate, state: IronState) {
  const steel: Fill = (x, y) => (dither(x + 64, y + 128, 0.35) ? '#6a62a0' : '#a8a0d0')
  const edge = { lit: '#ffffff', shade: '#3a3266' }
  /** The inside of a half: the squares, and the heat in them. */
  const grid: Fill = (x, y) => ((x + 90) % 4 === 0 || (y + 90) % 3 === 0 ? '#3a1a1c' : (x + y) % 2 ? '#ff8a3d' : '#ffc25a')
  if (state === 'kept') {
    // (The blade, bent up, and its guard: a handle, by breakfast.)
    p.poly([5, -4, 27, -17, 29, -14, 7, 1], (_x, y) => (y % 2 ? '#fff4ff' : '#ffd2ec'), { lit: '#ffffff', shade: '#ff2fa0' })
  }
  if (state === 'open') {
    // The lid up, the other half level under it, and both of them hot.
    p.poly([-3, -1, 1, -14, 14, -18, 17, -13, 14, -5], steel, edge)
    p.poly([0, -3, 3, -12, 13, -15, 14, -12, 12, -6], grid, { ink: null })
    p.poly([-3, 0, 14, -1, 18, 3, 14, 8, 2, 8], steel, edge)
    p.poly([0, 1, 13, 0, 15, 3, 12, 5, 3, 5], grid, { ink: null })
  } else if (state === 'turn') {
    p.disc(5, 0, 6.5, 11, steel, edge)
    p.dot(4, -10, '#ff8a3d', 2, 21)
    for (let y = -7; y < 8; y += 3) { p.dot(0, y, '#3a3266', 3, 1); p.dot(8, y, '#3a3266', 3, 1) }
  } else {
    p.disc(6, 0, 11, 7, steel, edge)
    p.dot(-4, 0, '#ff8a3d', 21, 2)
    for (let x = -2; x < 15; x += 3) { p.dot(x, -4, '#3a3266', 1, 3); p.dot(x, 3, '#3a3266', 1, 2) }
    p.dot(4, -7, '#ffd23f', 4, 2)
  }
  // The handles.
  if (state === 'turn') p.limb(5, 11, 4, 17, 1.6, 1.6, '#6a4432', { lit: '#c98576' })
  else p.limb(-5, state === 'open' ? 3 : 0, -11, state === 'open' ? 4 : 1, 1.6, 1.6, '#6a4432', { lit: '#c98576' })
}
