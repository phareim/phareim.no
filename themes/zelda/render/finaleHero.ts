/**
 * The one the ending is about, from behind (`finale.ts`): head, shoulders and the hilt of the spare blade, near and dark
 * against the light the others stand in, so that what they say to him is said to somebody. No face: it is the player's.
 * His colours and what he has on his head are those of `hero_up_0` as he goes about (`sheet.ts`).
 */
import { dither, Plate, speck, type Canvas } from './foes/cutout'
import { mix } from './heroColors'
import { sprite } from './sheet'

export const BACK = { w: 104, h: 128 }
const COOL = '#2ff3ff'
let own: { of: Canvas; back: Canvas } | null = null

/** Made anew only when he has changed clothes. */
export function heroBack(): Canvas {
  const of = sprite('hero_up_0')
  if (own?.of === of) return own.back
  const g = of.getContext('2d')!
  const at = (x: number, y: number) => { const [r, v, b] = g.getImageData(x, y, 1, 1).data; return '#' + [r!, v!, b!].map(n => n.toString(16).padStart(2, '0')).join('') }
  const p = new Plate(BACK.w, BACK.h)
  cut(p, { hair: at(8, 3), coat: at(7, 9), band: at(7, 5), bow: at(5, 1), long: at(7, 10) })
  own = { of, back: p.canvas() }
  return own.back
}

function cut(p: Plate, c: { hair: string; coat: string; band: string; bow: string; long: string }) {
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
