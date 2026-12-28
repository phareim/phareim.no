/**
 * The one the ending is about, from behind (`finale.ts`): head, shoulders and the hilt of the spare blade, near and dark
 * against the light the others stand in, so that what they say to him is said to somebody. No face: it is the player's.
 * And the whole of him, as large as Alma beside whom he stands in LORD OVERDUB's last moment (`foes/overdub.ts`).
 * His colours and what he has on his head are those of `hero_up_0` as he goes about (`sheet.ts`).
 */
import { dither, Plate, speck, type Canvas } from './foes/cutout'
import { mix } from './heroColors'
import { sprite } from './sheet'
import { onForget } from '../../base/pixel/kept'

export const BACK = { w: 104, h: 128 }
const COOL = '#2ff3ff'
let own: { of: Canvas; back: Canvas } | null = null

/** What he goes about in. `band`, `bow` and `long` are the hair's own colour when he has none; `back`: how it hangs behind; `hem`: what is worn below the belt (a dress is a skirt in the coat's colour). */
export interface Clothes {
  hair: string; coat: string; band: string; bow: string; long: string
  back: 'short' | 'long' | 'tail' | 'pigtails'
  skin: string; legs: string; shoes: string; hem: 'trousers' | 'shorts' | 'skirt'
}
export function clothes(of: Canvas): Clothes {
  const g = of.getContext('2d')!
  const at = (x: number, y: number) => { const [r, v, b] = g.getImageData(x, y, 1, 1).data; return '#' + [r!, v!, b!].map(n => n.toString(16).padStart(2, '0')).join('') }
  // (Read where the frames in `heroFrames.ts` differ: `ink` is the line round him.)
  const [ink, hair, skin, legs, bow, long] = [at(3, 12), at(8, 3), at(3, 11), at(5, 12), at(5, 1), at(7, 10)]
  return {
    hair, coat: at(4, 10), band: at(5, 4), bow: bow === ink ? hair : bow, long,
    back: long === hair ? 'long' : long === ink ? 'tail' : at(0, 6) === ink ? 'pigtails' : 'short',
    skin, legs, shoes: at(4, 14), hem: at(3, 13) !== ink ? 'skirt' : at(4, 13) === skin ? 'shorts' : 'trousers',
  }
}

/** Made anew only when he has changed clothes. */
export function heroBack(): Canvas {
  const of = sprite('hero_up_0')
  if (own?.of === of) return own.back
  const p = new Plate(BACK.w, BACK.h)
  cut(p, clothes(of))
  own = { of, back: p.canvas() }
  return own.back
}

function cut(p: Plate, c: Clothes) {
  const dim = (h: string, k: number) => mix(h, '#120a26', k)
  const cloth = (x: number, y: number) => (dither(x, y, Math.max(0, Math.min(1, (y - 66) / 58))) ? dim(c.coat, 0.88) : (x * 2 + y) % 9 === 0 ? dim(c.coat, 0.5) : dim(c.coat, 0.66))
  const hair = (x: number, y: number) => ((x * 3 - y * 2 + 300) % 11 < 2 ? mix(dim(c.hair, 0.4), '#7d6ad0', 0.25) : dither(x, y, 0.35 + (y - 20) / 90) ? dim(c.hair, 0.72) : dim(c.hair, 0.45))
  // Her spare, down his back: the scabbard first, and over the shoulder what one takes hold of.
  p.poly([74, 128, 86, 128, 82, 66, 73, 68], (_x, y) => (y % 7 < 2 ? '#0b0616' : '#5a1a4c'), { lit: '#ff2fa0', shade: '#2a0c28' })
  // The shoulders, the light from over there along the top of them.
  p.poly([0, 128, 2, 98, 12, 82, 32, 74, 70, 74, 90, 82, 101, 98, 104, 128], cloth, { lit: COOL, shade: dim(c.coat, 0.9) })
  p.poly([32, 75, 50, 86, 70, 75, 66, 70, 36, 70], dim(c.coat, 0.4), { lit: '#d8ffff', shade: dim(c.coat, 0.8) })
  for (let y = 90; y < 128; y += 2) p.dot(50, y, dim(c.coat, 0.85))
  // The strap it hangs by.
  p.poly([12, 100, 74, 76, 78, 81, 14, 108], '#6a3424', { lit: '#ff9a4d', shade: '#2a1428' })
  p.dot(40, 89, '#ffd23f', 5, 6); p.dot(41, 91, '#5c3424', 3, 2)
  // The neck.
  p.poly([42, 54, 60, 54, 62, 74, 51, 80, 40, 74], (x, y) => (dither(x, y, 0.5) ? '#4a2440' : '#6a3a4c'), { lit: '#c98a6a', shade: '#2a1230' })
  // The head: more hair than order, short at the neck.
  p.disc(25, 42, 3.6, 6, '#6a3a4c', { lit: '#f0b890', shade: '#2a1230' })
  p.disc(77, 42, 3.6, 6, '#6a3a4c', { lit: COOL, shade: '#2a1230' })
  p.poly([26, 48, 24, 32, 28, 17, 38, 8, 46, 9, 52, 4, 62, 9, 70, 12, 77, 24, 78, 38, 75, 50, 70, 52, 68, 60, 62, 57, 58, 64, 51, 58, 45, 64, 41, 57, 34, 60, 32, 52], hair, { lit: '#9adfff', shade: '#0d0618' })
  for (const [x, y, l] of [[36, 14, 9], [48, 9, 12], [60, 14, 10], [68, 22, 8], [30, 24, 7]] as const) p.line(x, y, x - 3 + Math.round(speck(x, y) * 5), y + l, mix(dim(c.hair, 0.3), '#9adfff', 0.3))
  if (c.long === c.hair) p.poly([28, 46, 24, 78, 32, 108, 42, 100, 51, 112, 60, 100, 71, 108, 78, 78, 75, 46], hair, { lit: '#9adfff', shade: '#0d0618' })
  if (c.band !== c.hair) {
    // The band round his head, tied behind: a knot, and two ends that have been through a lot.
    const red = (x: number, y: number) => (dither(x, y, 0.3) ? mix(c.band, '#3a0838', 0.55) : mix(c.band, '#3a0838', 0.3))
    const o = { lit: mix(c.band, '#ffffff', 0.55), shade: mix(c.band, '#1a0420', 0.7) }
    p.poly([24, 29, 38, 33, 52, 35, 66, 33, 78, 28, 78, 36, 66, 41, 52, 43, 38, 41, 24, 37], red, o)
    p.poly([48, 41, 53, 43, 45, 62, 40, 77, 34, 71, 31, 74, 38, 56], red, o)
    p.poly([52, 42, 57, 40, 68, 55, 73, 70, 66, 67, 62, 72, 58, 56], red, o)
    p.poly([44, 33, 50, 32, 58, 33, 60, 39, 57, 45, 50, 46, 44, 43, 43, 38], red, o)
    p.line(48, 36, 52, 43, o.shade); p.line(55, 35, 53, 42, o.shade)
  } else if (c.bow !== c.hair) {
    const o = { lit: mix(c.bow, '#ffffff', 0.5), shade: mix(c.bow, '#1a0420', 0.7) }
    p.poly([51, 10, 32, -1, 27, 12, 34, 20], mix(c.bow, '#3a0838', 0.35), o); p.poly([53, 10, 72, -1, 77, 12, 70, 20], mix(c.bow, '#3a0838', 0.35), o); p.disc(52, 11, 5, 5, mix(c.bow, '#3a0838', 0.2), o)
  }
  // The hilt: brass, and tape wound round it.
  p.poly([65, 66, 90, 60, 91, 65, 66, 71], '#c8863a', { lit: '#fff4c8', shade: '#5c3424' })
  p.poly([75, 61, 82, 60, 80, 36, 74, 37], (x, y) => ((y + x) % 5 < 2 ? '#2a1428' : '#8a4c50'), { lit: '#ffb0d0', shade: '#2a1428' })
  p.disc(77, 33, 4.4, 4.4, '#e8a83a', { lit: '#fff4c8', shade: '#6a3424' })
}

export const WHOLE = { w: 96, h: 64, x: 40, y: 56 }
export type HeroPose = 'guard' | 'cut' | 'done'
let whole: { of: Canvas; cuts: Partial<Record<HeroPose, Canvas>> } | null = null
onForget(() => { own = null; whole = null })
/** Him whole, turned to the right and away, (`WHOLE.x`, `WHOLE.y`) between his feet: Alma's own stance, and her other sword. */
export function heroWhole(pose: HeroPose): Canvas {
  const of = sprite('hero_up_0')
  if (whole?.of !== of) whole = { of, cuts: {} }
  return (whole.cuts[pose] ??= (() => { const p = new Plate(WHOLE.w, WHOLE.h, WHOLE.x, WHOLE.y); stand(p, clothes(of), pose); return p.canvas() })())
}

type P = [number, number]
const STANCE: Record<HeroPose, { lean: number; low: number; near: P; far: P; sword: number; feet: [P, P]; fly: number }> = {
  guard: { lean: 2, low: 2, near: [10, 7], far: [-6, 8], sword: -0.35, feet: [[8, 0], [-7, 0]], fly: 3 },
  cut: { lean: 8, low: 6, near: [14, 0], far: [-11, 2], sword: -0.3, feet: [[16, 0], [-13, 0]], fly: 11 },
  done: { lean: 1, low: 3, near: [11, 8], far: [-9, 8], sword: 0.62, feet: [[8, 0], [-8, 0]], fly: 6 },
}
function stand(p: Plate, c: Clothes, pose: HeroPose) {
  const q = STANCE[pose]
  const hip: P = [q.lean * 0.2, -16 + q.low]
  const neck: P = [q.lean, -27 + q.low]
  const dark = (h: string, k: number) => mix(h, '#120a26', k)
  const cloth = (x: number, y: number) => (dither(x + 64, y + 128, x < neck[0] - 2 ? 0.55 : 0.12) ? dark(c.coat, 0.42) : dark(c.coat, 0.08))
  const edge = { lit: '#d8ffff', shade: dark(c.coat, 0.7) }
  const jeans = (x: number, y: number) => (dither(x + 64, y + 128, 0.4) ? '#2a2466' : '#40389a')
  // The arm away from us, and the sword in it: hers, the spare one.
  const s0: P = [neck[0] + 4, neck[1] + 3]
  const hand: P = [s0[0] + q.near[0], s0[1] + q.near[1]]
  const [co, si] = [Math.cos(q.sword), Math.sin(q.sword)]
  const at = (u: number, v: number): P => [hand[0] + u * co - v * si, hand[1] + u * si + v * co]
  p.poly([...at(3, -1.8), ...at(25, -1.8), ...at(29, 0), ...at(25, 1.8), ...at(3, 1.8)], (x, y) => ((x - hand[0]) * -si + (y - hand[1]) * co < 0 ? '#ffffff' : '#9fe8ff'))
  p.poly([...at(2, -4.5), ...at(3.6, -4.5), ...at(3.6, 4.5), ...at(2, 4.5)], '#ffd23f', { shade: '#8a5a20' })
  p.limb(...at(-4, 0), ...at(1, 0), 1, 1, '#8a4c50', { lit: '#ffb0d0' })
  p.limb(s0[0], s0[1], (s0[0] + hand[0]) / 2, (s0[1] + hand[1]) / 2 + 2, 2.8, 2.4, cloth, edge)
  p.limb((s0[0] + hand[0]) / 2, (s0[1] + hand[1]) / 2 + 2, hand[0], hand[1], 2.2, 1.9, cloth, edge)
  p.disc(hand[0], hand[1], 2.1, 2.1, '#f0b890', { shade: '#a8686a' })
  // Legs, and shoes that have come all the way down here.
  for (const [i, f] of [[0, q.feet[0]], [1, q.feet[1]]] as const) {
    const knee: P = [(hip[0] + f[0]) / 2 + (pose === 'done' ? (i ? -1.5 : 1.5) : 2), (hip[1] + f[1]) / 2]
    p.limb(hip[0] + (i ? -2 : 2), hip[1], knee[0], knee[1], 3, 2.6, jeans, { lit: '#7d74e0', shade: '#171040' })
    p.limb(knee[0], knee[1], f[0], f[1] - 3, 2.6, 2.1, jeans, { lit: '#7d74e0', shade: '#171040' })
    p.poly([f[0] - 3, f[1] - 4, f[0] + 2, f[1] - 4, f[0] + (pose === 'done' ? 3 : 6), f[1] - 1, f[0] + (pose === 'done' ? 3 : 6), f[1] + 1, f[0] - 3, f[1] + 1], '#f4f0ff', { shade: '#8f86b8' })
    p.dot(f[0] - 2, f[1] - 2, '#ff2fa0', 3, 1)
  }
  // His back, the strap over it, the empty scabbard.
  p.poly([neck[0] - 7, neck[1] + 2, neck[0] - 2, neck[1], neck[0] + 5, neck[1] + 1, neck[0] + 7, neck[1] + 4, hip[0] + 6, hip[1] + 2, hip[0] - 6, hip[1] + 3], cloth, edge)
  p.poly([neck[0] + 3, neck[1] + 1, neck[0] + 6, neck[1] + 2, hip[0] - 6 - q.fly * 0.4, hip[1] + 6, hip[0] - 9 - q.fly * 0.4, hip[1] + 4], (_x, y) => ((y + 90) % 5 < 1 ? '#0b0616' : '#8a1c66'), { lit: '#ff2fa0', shade: '#2a0c28' })
  p.dot(hip[0] - 5, hip[1] + 1, '#ffd23f', 11, 1)
  // The near arm.
  const s1: P = [neck[0] - 5, neck[1] + 4]
  const h1: P = [s1[0] + q.far[0], s1[1] + q.far[1]]
  p.limb(s1[0], s1[1], (s1[0] + h1[0]) / 2 - 1, (s1[1] + h1[1]) / 2 + 1, 2.8, 2.4, cloth, edge)
  p.limb((s1[0] + h1[0]) / 2 - 1, (s1[1] + h1[1]) / 2 + 1, h1[0], h1[1], 2.3, 1.9, cloth, edge)
  p.disc(h1[0], h1[1], 2, 2, '#f0b890', { shade: '#a8686a' })
  // His head from behind: hair, the band, its knot and two ends that come after.
  const hx = neck[0] + (pose === 'done' ? 0 : 1.5)
  const hy = neck[1] - 6
  const hair = (x: number, y: number) => ((x * 3 - y * 2 + 300) % 7 < 2 ? mix(c.hair, '#c8b8ff', 0.35) : dither(x + 64, y + 128, 0.3) ? dark(c.hair, 0.5) : dark(c.hair, 0.12))
  if (pose !== 'done') p.poly([hx + 3, hy - 2, hx + 7.5, hy - 1, hx + 8, hy + 3, hx + 4, hy + 6], '#f0b890', { shade: '#a8686a' })
  if (c.long === c.hair) p.poly([hx - 6, hy, hx - 9 - q.fly, hy + 13 - q.fly * 0.4, hx - 3, hy + 11, hx + 4, hy + 12, hx + 6, hy], hair, { shade: '#0d0618' })
  p.poly([hx - 7, hy + 2, hx - 8, hy - 4, hx - 5, hy - 9, hx, hy - 11, hx + 5, hy - 9, hx + 8, hy - 4, hx + 6.5, hy + 2, hx + 4, hy + 6.5, hx + 1, hy + 5, hx - 1, hy + 7, hx - 4, hy + 4.5], hair, { lit: '#d8ffff', shade: '#0d0618' })
  if (c.band !== c.hair) {
    const o = { lit: mix(c.band, '#ffffff', 0.6), shade: mix(c.band, '#1a0420', 0.6) }
    p.poly([hx - 8, hy - 4, hx, hy - 2.5, hx + 8, hy - 4, hx + 8, hy - 1, hx, hy + 0.8, hx - 8, hy - 1], c.band, o)
    p.poly([hx - 3, hy - 2, hx - 11 - q.fly, hy + 1 - q.fly * 0.2, hx - 13 - q.fly, hy + 5 - q.fly * 0.2, hx - 9 - q.fly, hy + 5 - q.fly * 0.2, hx - 2, hy + 1], c.band, o)
    p.poly([hx - 3, hy - 1, hx - 7 - q.fly * 0.8, hy + 6, hx - 8 - q.fly * 0.8, hy + 11 - q.fly * 0.4, hx - 4 - q.fly * 0.6, hy + 9 - q.fly * 0.3, hx - 1, hy + 1], c.band, o)
    p.disc(hx - 2, hy - 1, 2.4, 2.2, c.band, o)
  } else if (c.bow !== c.hair) {
    const o = { lit: mix(c.bow, '#ffffff', 0.5), shade: mix(c.bow, '#1a0420', 0.6) }
    p.poly([hx, hy - 9, hx - 7, hy - 14, hx - 8, hy - 7], c.bow, o); p.poly([hx, hy - 9, hx + 7, hy - 14, hx + 8, hy - 7], c.bow, o); p.disc(hx, hy - 9, 2, 2, c.bow, o)
  }
}
