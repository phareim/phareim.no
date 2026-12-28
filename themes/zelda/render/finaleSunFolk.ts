/**
 * The people of the first ending (`finaleSun.ts`), cut from paper with `foes/cutout.ts`: the hero and Luna from behind,
 * as they stand on the sand and as they sit in it afterwards. Drawn in numbers for one size and cut for any (`k`): a
 * phone held upright has them larger. The hero wears what he goes about in (`clothes`).
 */
import { dither, Plate, sheet, type Canvas, type Fill, type PlyLook } from './foes/cutout'
import { clothes, type Clothes } from './finaleHero'
import { mix } from './heroColors'
import { sprite } from './sheet'
import { onForget } from '../../base/pixel/kept'

/** A plate that takes its numbers for a figure of size 1, whose feet are at (0, 0). */
export class Pen {
  constructor(readonly p: Plate, readonly k: number) {}
  poly(v: number[], fill: Fill, o?: PlyLook) { this.p.poly(v.map(n => n * this.k), fill, o) }
  limb(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, fill: Fill, o?: PlyLook) { const k = this.k; this.p.limb(ax * k, ay * k, bx * k, by * k, ra * k, rb * k, fill, o) }
  disc(x: number, y: number, rx: number, ry: number, fill: Fill, o?: PlyLook) { const k = this.k; this.p.disc(x * k, y * k, rx * k, ry * k, fill, o) }
  line(ax: number, ay: number, bx: number, by: number, c: string, thick = 1) { const k = this.k; this.p.line(ax * k, ay * k, bx * k, by * k, c, thick) }
  dot(x: number, y: number, c: string, w = 1, h = 1) { this.p.dot(x * this.k, y * this.k, c, Math.max(1, Math.round(w * this.k)), Math.max(1, Math.round(h * this.k))) }
}
/** A finished figure, and where in it the feet are. */
export interface Cut { c: Canvas; x: number; y: number }
export function cut(name: string, k: number, [w, h, x, y]: readonly [number, number, number, number], draw: (p: Pen) => void): Cut {
  const [W, H, X, Y] = [w, h, x, y].map(n => Math.ceil(n! * k)) as [number, number, number, number]
  return { c: sheet(`${name}*${k.toFixed(2)}`, W, H, p => draw(new Pen(p, k)), X, Y), x: X, y: Y }
}
export const lay = (g: CanvasRenderingContext2D, f: Cut, x: number, y: number) => g.drawImage(f.c, Math.round(x) - f.x, Math.round(y) - f.y)

/** What light they stand in: how far their colours are gone, and what runs along their edges. */
export type Hour = 'sun' | 'dusk' | 'stars' | 'fireLeft' | 'fireRight' | 'unlit' | 'lamp' | 'door'
const HOURS: Record<Hour, { dark: number; rim: string; far: string }> = {
  sun: { dark: 0.42, rim: '#ffd9a0', far: '#ff8a5a' },
  dusk: { dark: 0.66, rim: '#8a6ac0', far: '#4a3a80' },
  stars: { dark: 0.6, rim: '#a8a0e8', far: '#4a4088' },
  // (By the fire they are lit on the side of them it burns at.)
  fireLeft: { dark: 0.2, rim: '#ffd08a', far: '#4a2a5c' },
  fireRight: { dark: 0.2, rim: '#6a4a90', far: '#ffb070' },
  unlit: { dark: 0.72, rim: '#4c4690', far: '#1c1640' },
  lamp: { dark: 0.1, rim: '#fff0c0', far: '#a8587a' },
  door: { dark: 0.24, rim: '#ffd98a', far: '#c8783c' },
}
const NIGHT = '#140b2c'
export function light(hour: Hour) {
  const { dark, rim, far } = HOURS[hour]
  const tone = (c: string, more = 0) => mix(c, NIGHT, Math.max(0, Math.min(1, dark + more)))
  return {
    tone,
    /** Cloth: two shades of one colour, the lower part in the deeper one. */
    cloth: (c: string, y0: number, y1: number): Fill => (x, y) => tone(c, dither(x + 400, y + 400, (y - y0) / (y1 - y0) * 0.8) ? 0.16 : 0),
    edge: { lit: rim, shade: far } as PlyLook,
    soft: (c: string): PlyLook => ({ lit: tone(c, -0.16), shade: tone(c, 0.2) }),
    rim, far,
  }
}

/** What he has on, read off him once for each change of clothes. */
let worn: { of: Canvas; c: Clothes; key: string } | null = null
onForget(() => { worn = null })
function wears() {
  const of = sprite('hero_up_0')
  if (worn?.of !== of) { const c = clothes(of); worn = { of, c, key: Object.values(c).join('') } }
  return worn
}

/** What is below his belt, light enough to be told from the dark behind it. */
const below = (c: Clothes) => mix(c.legs, '#8a7ae0', 0.3)
/** Hair that is tied: a tail from high on the back of his head, or two bunches, one by each ear. `y`: the middle of the head; `d`: the breeze. */
function tied(p: Pen, l: ReturnType<typeof light>, c: Clothes, hair: Fill, y: number, d: number) {
  if (c.back === 'tail') {
    p.poly([-2, y - 4, 2, y - 4, 3.4, y + 3, 2.6 - d, y + 9, 0.4 - d * 1.6, y + 14, -2.4 - d, y + 9, -3.4, y + 3], hair, l.edge)
    p.disc(0, y - 4.6, 2.4, 1.8, hair, l.edge)
  }
  if (c.back === 'pigtails') for (const s of [-1, 1]) p.poly([s * 6, y - 1.6, s * 9.4, y - 1, s * 11.4 - d, y + 4, s * 10 - d * 1.6, y + 9.4, s * 7.4 - d, y + 6, s * 6, y + 2], hair, l.edge)
}

const HERO = [34, 66, 17, 62] as const
/** From behind, on his feet: what he came for held up in both hands, or his arms down again. `fly`: his headband in the breeze (0 to 2). */
export function heroStands(hour: Hour, pose: 'up' | 'down', fly: number, k: number): Cut {
  const { c, key } = wears()
  return cut(`sun.hero.${hour}.${pose}.${fly}.${key}`, k, HERO, p => {
    const l = light(hour)
    const pants = l.cloth(below(c), -16, -2)
    const bare = l.tone(c.skin, 0.04)
    for (const s of [-1, 1]) {
      p.limb(s * 2.6, -15, s * 3.6, -8, 3, 2.6, c.hem === 'skirt' ? bare : pants, l.edge)
      p.limb(s * 3.6, -8, s * 4, -3, c.hem === 'trousers' ? 2.6 : 2.1, c.hem === 'trousers' ? 2.2 : 1.9, c.hem === 'trousers' ? pants : bare, l.edge)
      p.poly([s * 1.6, -3.4, s * 6.4, -3.4, s * 7, 0, s * 1.4, 0], l.tone(c.shoes), l.edge)
      p.dot(s > 0 ? 2 : -6, -1.4, l.tone('#ff2fa0'), 4, 1)
    }
    if (c.hem === 'skirt') p.poly([-6.4, -16, 6.4, -16, 9.6, -7.6, 4.4, -6.4, 0, -7.4, -4.4, -6.4, -9.6, -7.6], (x, y) => l.tone(below(c), (x + 400) % Math.round(5 * k) < 1 ? 0.24 : dither(x + 400, y + 400, 0.3) ? 0.1 : 0), l.edge)
    const arm = (s: number) => {
      const [ex, ey, hx, hy] = pose === 'up' ? [9.6, -36.5, 5.6, -45.5] : [8.8, -22.5, 9.2, -16]
      p.limb(s * 6.4, -29, s * ex, ey, 2.7, 2.3, l.cloth(c.coat, -30, -14), l.edge)
      p.limb(s * ex, ey, s * hx, hy, 2.2, 1.8, l.cloth(c.coat, -46, -14), l.edge)
      p.disc(s * hx, hy + (pose === 'up' ? -1.6 : 1.8), 1.9, 1.9, l.tone(c.skin, -0.1), l.edge)
    }
    if (pose === 'down') { arm(-1); arm(1) }
    p.poly([-7.4, -29, -3, -32, 3, -32, 7.4, -29, 6.6, -14, -6.6, -14], l.cloth(c.coat, -30, -12), l.edge)
    p.dot(-6, -15.4, l.tone('#ffd23f'), 12, 1)
    // Her spare down his back, and the strap it hangs by.
    p.poly([-7, -28, -5, -29.5, 7, -17, 5.6, -15], l.tone('#8a4c30'), l.soft('#8a4c30'))
    p.poly([5, -33, 8.4, -31, -5, -11, -8, -13], (x, y) => l.tone((x - y) % 5 === 0 ? '#2a0c28' : '#8a1c66'), { lit: l.far, shade: l.tone('#3a1038') })
    p.poly([4, -34.6, 5, -36, 11, -31.4, 10, -30], l.tone('#ffd23f', -0.1), { lit: l.rim })
    p.limb(8.4, -35, 11.6, -39.6, 1.3, 1.1, l.tone('#8a4c50'), { lit: l.rim })
    p.disc(12, -40.2, 1.6, 1.6, l.tone('#ffd23f', -0.1), { lit: l.rim })
    if (pose === 'up') { arm(-1); arm(1) }
    // The head: more hair than order.
    p.poly([-2.4, -34, 2.4, -34, 2.8, -30, -2.8, -30], l.tone(mix(c.skin, NIGHT, 0.36)))
    p.disc(-6.6, -36.6, 1.5, 2.2, l.tone(c.skin, 0.04), l.edge)
    p.disc(6.6, -36.6, 1.5, 2.2, l.tone(c.skin, 0.04), l.edge)
    const hair: Fill = (x, y) => l.tone(c.hair, (x * 3 - y * 2 + 900) % 9 < 2 ? -0.22 : dither(x + 400, y + 400, 0.35) ? 0.14 : 0)
    if (c.back === 'long') p.poly([-6, -36, -7.4, -22, -3, -24, 0, -20, 4, -24, 7.4, -22, 6, -36], hair, l.edge)
    p.poly([-6.8, -34, -7.4, -39, -5.4, -43.4, -2, -45, 0.6, -46.6, 3, -44.8, 6, -42.6, 7.4, -38.6, 6.6, -33.6, 4.6, -30.8, 3, -32.4, 0.6, -30, -1.4, -32, -4, -30.4, -5, -32.6], hair, l.edge)
    if (c.band !== c.hair) {
      const red = l.tone(c.band, -0.06)
      p.poly([-7.4, -39.4, 0, -37.6, 7.4, -39.4, 7.2, -36.4, 0, -34.6, -7.2, -36.4], red, { lit: l.tone(c.band, -0.34), ink: null })
      const [a, b] = ([[3, 0], [6, -3], [4.6, -1.4]] as const)[fly]!
      // (Hair that is tied up covers the knot.)
      if (c.back !== 'tail') {
        p.poly([-1, -37, -5 - a, -33 + b, -8 - a * 1.7, -28.6 + b * 1.7, -5.4 - a * 1.5, -28 + b * 1.4, -1, -33.4], red, { lit: l.tone(c.band, -0.34) })
        p.poly([-0.4, -36, -3 - a * 0.7, -30 + b * 0.6, -4 - a, -25 + b, -1.8 - a * 0.7, -25.4 + b, 1, -33], red, { lit: l.tone(c.band, -0.34) })
        p.disc(0, -36, 2, 1.8, red, { lit: l.tone(c.band, -0.4) })
      }
    } else if (c.bow !== c.hair) {
      const bow = l.tone(c.bow, -0.06)
      for (const s of [-1, 1]) p.poly([0, -44, s * 6.4, -48.6, s * 7, -41.4], bow, { lit: l.tone(c.bow, -0.34) })
      p.disc(0, -44, 1.7, 1.7, bow, { lit: l.rim })
    }
    tied(p, l, c, hair, -38, fly - 1)
  })
}

const LUNA = [30, 50, 15, 46] as const
const L = { hair: '#4a2a6a', coat: '#3a6ae0', stripe: '#ff8ad0', skirt: '#ff2fa0', skin: '#f0b890', sock: '#f4f0ff', boot: '#6a4432' }
/** Luna from behind. `look`: at the sea, or at him who stands to her left. */
export function lunaStands(hour: Hour, look: 'sea' | 'him', fly: number, k: number): Cut {
  return cut(`sun.luna.${hour}.${look}.${fly}`, k, LUNA, p => {
    const l = light(hour)
    for (const s of [-1, 1]) {
      p.limb(s * 2.4, -10, s * 2.6, -4, 1.5, 1.4, l.tone(L.skin), l.edge)
      p.limb(s * 2.6, -5, s * 2.7, -3, 1.7, 1.7, l.tone(L.sock), l.edge)
      p.poly([s * 0.9, -3.4, s * 4.4, -3.4, s * 5, 0, s * 0.8, 0], l.tone(L.boot), l.edge)
    }
    const d = fly - 1
    for (const s of [-1, 1]) {
      p.limb(s * 5, -23.6, s * 7, -18.6, 2.1, 1.8, l.cloth(L.coat, -25, -13), l.edge)
      p.limb(s * 7, -18.6, s * 6.6, -14.4, 1.7, 1.5, l.cloth(L.coat, -25, -13), l.edge)
      p.disc(s * 6.6, -12.8, 1.4, 1.4, l.tone(L.skin, -0.1), l.edge)
    }
    p.poly([-4.6, -16.6, 4.6, -16.6, 8.4 - d, -8.6, 4 - d, -7.6, 0, -8.6, -4 - d, -7.6, -8.6 - d, -8.8], (x, y) => l.tone(L.skirt, (x + 400) % Math.round(5 * k) < 1 ? 0.24 : dither(x + 400, y + 400, 0.3) ? 0.1 : 0), l.edge)
    p.poly([-5.8, -23.6, -2, -25.6, 2, -25.6, 5.8, -23.6, 5, -15.6, -5, -15.6], l.cloth(L.coat, -25, -13), l.edge)
    p.dot(-4.6, -19, l.tone(L.stripe, -0.1), 9.4, 1.6)
    head(p, l, look, d, 0, -31)
  })
}
/** Her head from behind, its middle at (x, y), and her hair; `him`: her face half round to the left. */
function head(p: Pen, l: ReturnType<typeof light>, look: 'sea' | 'him' | 'up', d: number, x: number, y: number) {
  const hair: Fill = (i, j) => l.tone(L.hair, (i * 3 - j * 2 + 900) % 8 < 2 ? -0.24 : dither(i + 400, j + 400, 0.3) ? 0.14 : 0)
  if (look === 'him') {
    p.poly([x - 3, y - 5, x - 6, y - 3, x - 6.6, y, x - 8, y + 1.6, x - 6.6, y + 2.4, x - 6, y + 5, x - 3, y + 6, x, y + 4], l.tone(L.skin, -0.12), l.edge)
    p.dot(x - 5.4, y - 0.6, '#0b0616', 1, 2)
    p.dot(x - 6, y + 3.6, l.tone('#a83c50'), 1.4, 1)
  }
  const h = look === 'up' ? 2.4 : 0
  p.poly([x - (look === 'him' ? 3.4 : 6), y + 1, x - 6.4, y - 3, x - 4.4, y - 6.4, x, y - 7.8, x + 4.4, y - 6.4, x + 6.6, y - 2, x + 6.4, y + 4, x + 5.6 - d, y + 7.6 + h, x + 3 - d, y + 6.4 + h, x + 0.8 - d, y + 8.4 + h, x - 1.6 - d, y + 6.6 + h, x - (look === 'him' ? 2.2 : 5.2) - d, y + 7.4 + h], hair, l.edge)
}

const SEAT = [40, 48, 20, 42] as const
/** Afterwards, in the sand, leaning back on his hands. */
export function heroSits(hour: Hour, k: number): Cut {
  const { c, key } = wears()
  return cut(`sun.hero.sits.${hour}.${key}`, k, SEAT, p => {
    const l = light(hour)
    for (const s of [-1, 1]) {
      p.limb(s * 6, -15, s * 10.4, -8, 2.6, 2.2, l.cloth(c.coat, -16, 0), l.edge)
      p.limb(s * 10.4, -8, s * 12, -2, 2.1, 1.8, l.cloth(c.coat, -16, 0), l.edge)
      p.disc(s * 12.4, -0.8, 2, 1.4, l.tone(c.skin, -0.1), l.edge)
    }
    p.poly(c.hem === 'skirt' ? [-11, 0, -8.4, -5, 8.4, -5, 11, 0] : [-9, 0, -7.4, -4, 7.4, -4, 9, 0], l.tone(below(c)), l.edge)
    p.poly([-7.4, -14.6, -3, -17.6, 3, -17.6, 7.4, -14.6, 6.8, -1.6, -6.8, -1.6], l.cloth(c.coat, -16, 0), l.edge)
    p.dot(-6, -2.4, l.tone('#ffd23f'), 12, 1)
    // The head well back.
    const hair: Fill = (x, y) => l.tone(c.hair, (x * 3 - y * 2 + 900) % 9 < 2 ? -0.22 : dither(x + 400, y + 400, 0.35) ? 0.14 : 0)
    p.poly([-2.4, -19, 2.4, -19, 2.8, -15.6, -2.8, -15.6], l.tone(mix(c.skin, NIGHT, 0.36)))
    if (c.back === 'long') p.poly([-5.6, -21, -7, -8, -2, -10, 2, -8, 7, -10, 5.6, -21], hair, l.edge)
    p.poly([-6.8, -20, -7.2, -25, -4.6, -29, 0, -30.4, 4.6, -29, 7.2, -25, 6.6, -19.6, 4.4, -15.6, 2.8, -17, 0.4, -14.4, -1.6, -16.6, -4.2, -15, -5, -18], hair, l.edge)
    if (c.band !== c.hair) {
      const red = l.tone(c.band, -0.06)
      p.poly([-7.2, -23, 0, -20.4, 7.2, -23, 7, -20, 0, -17.4, -7, -20], red, { lit: l.tone(c.band, -0.34), ink: null })
      if (c.back !== 'tail') {
        p.poly([-1, -19, -4.4, -13, -5.6, -8, -3, -8.6, 0.6, -16], red, { lit: l.tone(c.band, -0.34) })
        p.poly([0, -19, 2.4, -13, 2.2, -8.6, 4.4, -9.4, 2.4, -17], red, { lit: l.tone(c.band, -0.34) })
        p.disc(0, -19, 2, 1.8, red, { lit: l.tone(c.band, -0.4) })
      }
    } else if (c.bow !== c.hair) {
      const bow = l.tone(c.bow, -0.06)
      for (const s of [-1, 1]) p.poly([0, -27, s * 6.4, -31, s * 7, -24], bow, { lit: l.tone(c.bow, -0.34) })
      p.disc(0, -27, 1.7, 1.7, bow, { lit: l.rim })
    }
    tied(p, l, c, hair, -21, 0)
  })
}
/** Luna beside him. `point`: at the first of them; then there are more than one can point at. */
export function lunaSits(hour: Hour, look: 'up' | 'him', point: boolean, k: number): Cut {
  return cut(`sun.luna.sits.${hour}.${look}.${point}`, k, SEAT, p => {
    const l = light(hour)
    for (const s of point ? [-1] : [-1, 1]) {
      p.limb(s * 5, -13.4, s * 7.6, -7.4, 2, 1.7, l.cloth(L.coat, -15, -2), l.edge)
      p.limb(s * 7.6, -7.4, s * 8.6, -2.4, 1.6, 1.4, l.cloth(L.coat, -15, -2), l.edge)
      p.disc(s * 9, -1.2, 1.5, 1.2, l.tone(L.skin, -0.1), l.edge)
    }
    p.poly([-10, 0, -8.4, -4, -4.8, -7, 4.8, -7, 8.4, -4, 10.4, 0], (x, y) => l.tone(L.skirt, (x + 400) % Math.round(4 * k) < 1 ? 0.24 : dither(x + 400, y + 400, 0.3) ? 0.1 : 0), l.edge)
    p.poly([-5.6, -13.4, -2, -15.6, 2, -15.6, 5.6, -13.4, 5, -5.6, -5, -5.6], l.cloth(L.coat, -15, -4), l.edge)
    p.dot(-4.6, -9, l.tone(L.stripe, -0.1), 9.4, 1.6)
    head(p, l, look, 0, 0, -21)
    if (point) {
      p.limb(5, -13, 8, -19.6, 2, 1.7, l.cloth(L.coat, -26, -12), l.edge)
      p.limb(8, -19.6, 8.6, -26, 1.6, 1.4, l.cloth(L.coat, -26, -12), l.edge)
      p.disc(8.8, -28, 1.5, 1.6, l.tone(L.skin, -0.1), l.edge)
      p.limb(9, -29, 9.2, -31.4, 0.8, 0.7, l.tone(L.skin, -0.1), { lit: l.rim })
    }
  })
}
