/** How the things in the rooms (`../rooms.ts`) are put where they are: flat on a wall, or built of card on the floor. */
import { Art, type Cards, type Side } from '../pw/cards'
import { I } from '../pw/inks'

/** Flat against a back wall whose foot is at `z`: its left edge at `x`, `y` over the floor. */
export function hang(cards: Cards, a: Art, x: number, z: number, y: number, o: { chunk?: string; off?: number; tall?: number; side?: Side } = {}) {
  const w = a.w / 16
  const h = o.tall ?? a.h / 16
  const at = z + (o.off ?? 0.03)
  cards.quad(a, [x, y + h, at], [x, y, at], [x + w, y, at], [x + w, y + h, at], { bare: 0, chunk: o.chunk, side: o.side })
}
/** The same on a side wall, its middle at `z`. */
export function hangSide(cards: Cards, a: Art, east: boolean, x: number, z: number, y: number, o: { chunk?: string; off?: number; side?: Side } = {}) {
  const w = a.w / 32
  const h = a.h / 16
  const off = o.off ?? 0.03
  if (east) cards.quad(a, [x - off, y + h, z - w], [x - off, y, z - w], [x - off, y, z + w], [x - off, y + h, z + w], { bare: 0, chunk: o.chunk, side: o.side })
  else cards.quad(a, [x + off, y + h, z + w], [x + off, y, z + w], [x + off, y, z - w], [x + off, y + h, z - w], { bare: 0, chunk: o.chunk, side: o.side })
}

/** The same picture with the scissors' light edge round it, a px further out on every side. */
export function rimmed(a: Art): Art {
  const out = new Art(a.w + 2, a.h + 2)
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    out.px[y * out.w + x] = a.get(x - 1, y - 1) || (a.get(x - 2, y - 1) || a.get(x, y - 1) || a.get(x - 1, y - 2) || a.get(x - 1, y) ? I.cut : 0)
  }
  return out
}

const flats = new Map<number, Art>()
/** A sheet of one ink. */
const flat = (ink: number) => { let a = flats.get(ink); if (!a) flats.set(ink, a = new Art(2, 2).rect(0, 0, 2, 2, ink)); return a }

export interface BlockOpts {
  x: number
  /** Its back and its front, and how high it stands. */
  z0: number
  z1: number
  y: number
  /** Its foot is this high over the floor. */
  foot?: number
  /** What is seen of it from above, 16 px a tile; and from the front. */
  top: Art
  front?: Art
  /** The ink of its two ends (none: they are open). */
  end?: number
  chunk?: string
  side?: Side
}
/** Something with a top, a front and two ends: a table, a bed, a crate. As wide as its top, and cut out along what is seen of its edge. */
export function block(cards: Cards, o: BlockOpts) {
  const { x, z0, z1, y } = o
  const w = o.top.w / 16
  const foot = o.foot ?? 0
  const more = { bare: 0, chunk: o.chunk, side: o.side }
  for (let u = 0; u < o.top.w; u++) o.top.set(u, 0, I.cut)
  for (let v = 0; v < o.top.h; v++) o.top.set(0, v, I.cut).set(o.top.w - 1, v, I.cut)
  if (o.front) {
    const { w: fw, h: fh } = o.front
    for (let v = 0; v < fh; v++) o.front.set(0, v, I.cut).set(fw - 1, v, I.cut)
    for (let u = 0; u < fw; u++) o.front.set(u, fh - 1, I.cut)
  }
  cards.quad(o.top, [x, y, z0], [x, y, z1], [x + w, y, z1], [x + w, y, z0], more)
  if (o.front) cards.quad(o.front, [x, y, z1], [x, foot, z1], [x + w, foot, z1], [x + w, y, z1], more)
  if (o.end === undefined) return
  const a = flat(o.end)
  cards.quad(a, [x, y, z0], [x, foot, z0], [x, foot, z1], [x, y, z1], { ...more, tint: 0.8 })
  cards.quad(a, [x + w, y, z1], [x + w, foot, z1], [x + w, foot, z0], [x + w, y, z0], { ...more, tint: 0.55 })
}
/** The shade a thing throws on the floor, to the right of it and before it, its edge in dots. */
export function shadeUnder(cards: Cards, x: number, z0: number, z1: number, w: number, o: { chunk?: string; side?: Side } = {}) {
  const a = new Art(Math.round(w * 16) + 5, Math.round((z1 - z0) * 16) + 3)
  a.fill((u, v) => (u < a.w - 2 && v < a.h - 1) || (Math.floor(u) + Math.floor(v)) % 2 === 0, I.dark)
  cards.lay(a, { x: x + a.w / 32, z: z0 + a.h / 32, y: 0.012, bare: 0, chunk: o.chunk, side: o.side, steps: 0 })
}
