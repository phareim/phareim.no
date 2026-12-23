/**
 * Where the left run snapped: two torn ends of tape, curled up. (A tape over a hole, slack or taut, is in the ground's own
 * picture: `ground.ts`.)
 */
import { Art, type Cards } from './cards'
import { I } from './inks'

/** A length of tape seen flat, its edges bright. */
function length(w: number, h: number, back: boolean): Art {
  const a = new Art(w, h)
  a.rect(0, 0, w, h, back ? I.tape3 : I.tape1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, w - 1 - x)
    const c = e < 1 ? I.tapeE : e === 3 ? I.run0 + (y >> 1) % 12 : e === 5 ? I.tape0 : back && (x + y) % 5 === 0 ? I.tapeE : !back && Math.abs(x - w * 0.36) < 2.5 && (x + y) % 2 ? I.tape3 : 0
    if (c) a.set(x, y, c)
  }
  return a
}

/** Along a line of points, `wide` tiles across; each has a height, a turn (radians) and a step to the side. */
function ribbon(cards: Cards, art: Art, pts: ReadonlyArray<{ x: number; y: number; z: number; roll: number; wide: number }>, chunk: string): void {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const l = (p: typeof a, s: number) => [p.x + (Math.cos(p.roll) * p.wide * s) / 2, p.y + (Math.sin(p.roll) * p.wide * s) / 2, p.z] as const
    const v0 = ((i - 1) * 8) % art.h
    cards.quad(art, l(a, -1), l(b, -1), l(b, 1), l(a, 1), { chunk, crop: [0, v0, art.w, Math.min(art.h, v0 + 8)] })
  }
}

export function buildTapes(cards: Cards): void {
  const torn = length(40, 40, false)
  for (let x = 0; x < 40; x++) { const y = Math.round(33 + Math.sin(x * 1.3) * 3 + Math.sin(x * 0.41) * 3); torn.rect(x, y, 1, 40, 0) }
  for (const [x, z, way] of [[13.5, 38.2, 1], [6.8, 44.2, -1]] as const) {
    let y = 0.06
    let at = z
    let a = 0
    const pts = Array.from({ length: 11 }, (_, i) => {
      const p = { x: x + i * 0.03 * way, y, z: at, roll: 0.05 * way, wide: 1.5 }
      a += 0.13 + i * 0.045
      at += Math.cos(a) * 0.19 * way
      y += Math.sin(a) * 0.19
      return p
    })
    if (way < 0) pts.reverse()
    ribbon(cards, torn, way > 0 ? pts : pts, 'torn')
  }
}
