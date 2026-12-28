/**
 * What the endings' pictures are painted with (`finale.ts`, `finaleSun.ts`): sheets of scenery painted once for a size of
 * screen, skies that run in a checker, light with nothing round about it.
 */
import { dither, type Canvas } from './foes/cutout'
import type { FinaleFrame, FinalePainter, G } from './pics'
import { makeCanvas } from './sheet'
import { keptMap, onForget } from '../../base/pixel/kept'

export const HOT = '#ff2fa0'
export const COOL = '#2ff3ff'
export const CREAM = '#fff4de'
const { round, floor, min, max } = Math
export const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v))
export const ease = (k: number) => { k = clamp(k); return k * k * (3 - 2 * k) }

/** Sheets of the scenery, painted once for a size of screen; only the last size's are kept. */
let size = ''
const kept = keptMap<string, Canvas>()
export function layer(f: FinaleFrame, name: string, w: number, h: number, paint: (g: G, w: number, h: number) => void): Canvas {
  const now = `${f.w}x${f.h}`
  if (now !== size) { kept.clear(); size = now }
  let c = kept.get(name)
  if (!c) { c = makeCanvas(w, h); paint(c.getContext('2d') as G, w, h); kept.set(name, c) }
  return c
}
export const box = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(round(x), round(y), w, h) }

/** Rows of colours that run into one another in a checker, top to bottom. */
export function wash(g: G, w: number, y0: number, y1: number, inks: string[]) {
  for (let y = y0; y < y1; y++) {
    const k = ((y - y0) / (y1 - y0)) * (inks.length - 1)
    const i = min(inks.length - 2, floor(k))
    box(g, inks[i]!, 0, y, w)
    g.fillStyle = inks[i + 1]!
    for (let x = 0; x < 4; x++) if (dither(x, y, k - i)) for (let q = x; q < w; q += 4) g.fillRect(q, y, 1, 1)
  }
}
/** Light with nothing round about it: a disc that thins out in a checker. */
export function glow(g: G, x: number, y: number, r: number, c: string, a = 1, flat = 1) {
  x = round(x); y = round(y)
  g.fillStyle = c
  g.globalAlpha = a
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const d = Math.hypot(i, j / flat) / r
    if (d < 1 && dither(x + i, y + j, (1 - d) * 0.75)) g.fillRect(x + i, y + j, 1, 1)
  }
  g.globalAlpha = 1
}
const glows = keptMap<string, Canvas>()
/** The same, made once and laid on (a lamp in every tree would be too many to work out each frame). */
export function shine(g: G, x: number, y: number, r: number, c: string, a = 1) {
  const key = `${r}${c}`
  let s = glows.get(key)
  if (!s) { s = makeCanvas(r * 2 + 1, r * 2 + 1); glow(s.getContext('2d') as G, r, r, r, c); glows.set(key, s) }
  g.globalAlpha = a
  g.drawImage(s, round(x) - r, round(y) - r)
  g.globalAlpha = 1
}

/** Higher than a page: these are framed for it, and painted larger (`paintFinale`). */
export const upright = (f: { w: number; h: number }) => f.h > f.w * 1.5
/** Has this sheet been painted? */
export const has = (name: string) => kept.has(name)

let plate: Canvas | null = null
onForget(() => { plate = null })
/**
 * One painter of a table of pictures. Where the grid's pixels are small (a phone's whole screen in single points), a picture
 * is painted at half size or less and laid on larger; those in `near` sooner than the others on a phone held upright, where
 * `narrow` is the least a picture is painted across (the narrowest phones are 320 wide).
 */
export const painterOf = (pictures: Record<string, (g: G, f: FinaleFrame) => void>, near?: ReadonlySet<string>, narrow = 180): FinalePainter => (g, f) => {
  const paint = pictures[f.picture]
  const k = near?.has(f.picture) && upright(f) ? max(1, round(f.w / 130)) : max(1, floor(min(f.w / (upright(f) ? narrow : 180), f.h / 190)))
  if (!paint || k === 1) return paint?.(g, f)
  const [w, h] = [Math.ceil(f.w / k), Math.ceil(f.h / k)]
  if (!plate || plate.width !== w || plate.height !== h) plate = makeCanvas(w, h)
  const own = plate.getContext('2d') as G
  own.imageSmoothingEnabled = false
  own.clearRect(0, 0, w, h)
  paint(own, { ...f, w, h })
  const soft = g.imageSmoothingEnabled
  g.imageSmoothingEnabled = false
  g.drawImage(plate, 0, 0, w * k, h * k)
  g.imageSmoothingEnabled = soft
}
