/**
 * The people of the ending (`finale.ts`), cut from paper with `foes/cutout.ts`: everybody LORD OVERDUB ever wore, each
 * out of a time of their own and in one colour of light; the two sisters close to, one twenty-four and one not; and the iron.
 */
import { dither, INK, Plate, sheet, speck, turned, type Canvas } from './foes/cutout'

// ---- everybody ---------------------------------------------------------------------------------------------------
/** Light, colour, shade, dark: what the tape gives back of a person. */
export const HUES: [string, string, string, string][] = [
  ['#ffd2ec', '#ff2fa0', '#8a1c66', '#3a1038'],
  ['#d8ffff', '#2ff3ff', '#1c7a96', '#0d2c44'],
  ['#e6fff0', '#7dffb8', '#2a8a64', '#0d3434'],
  ['#fff4c8', '#ffd23f', '#a8662a', '#44231c'],
  ['#efe0ff', '#b98cff', '#5c3aa8', '#23164c'],
]
export const VOICE = { w: 30, h: 46, x: 15, y: 42, kinds: 10 }

/** One of them, to the knees and then nothing: the rest is tape (`finale.ts` hangs it on). `up`: an arm in the air. */
export function voice(kind: number, hue: number, up: boolean): Canvas {
  return sheet(`voice.${kind}.${hue}.${up ? 1 : 0}`, VOICE.w, VOICE.h, p => cutVoice(p, kind, HUES[hue]!, up), 0, 0)
}
function cutVoice(p: Plate, kind: number, [hi, mid, low, dark]: [string, string, string, string], up: boolean) {
  const o = { lit: hi, shade: low, ink: null }
  const wide = kind === 1 || kind === 7 // skirts
  const fade = (c: string) => (x: number, y: number) => (y > 26 && dither(x, y, (y - 26) / 15) ? null : (x + y * 2) % 5 === 0 ? low : c)
  // The coat or the gown, running out into nothing.
  p.poly(wide ? [11, 17, 19, 17, 20, 24, 26, 42, 4, 42, 10, 24] : [9, 17, 21, 17, 21, 27, 23, 42, 7, 42, 9, 27], fade(mid), { ...o, shade: undefined })
  p.poly([14, 17, 16, 17, 17, 34, 13, 34], (x, y) => (y > 28 ? null : low), { ink: null })
  // The arms.
  const [ax, ay] = kind % 3 === 1 ? [2, 20] : [5, 31]
  p.limb(10, 18, 6, 24, 2, 1.7, mid, o)
  p.limb(6, 24, ax!, ay!, 1.6, 1.2, mid, o)
  p.dot(ax! - 1, ay!, hi, 2, 2)
  p.limb(20, 18, up ? 25 : 24, up ? 13 : 25, 2, 1.7, mid, o)
  p.limb(up ? 25 : 24, up ? 13 : 25, up ? 27 : 26, up ? 5 : 32, 1.6, 1.2, mid, o)
  p.dot(up ? 26 : 25, up ? 3 : 32, hi, 2, 2)
  // The head: two eyes, and a mouth that is saying something.
  p.disc(15, 11, 4.2, 5, hi, { shade: mid, ink: null })
  p.dot(12, 9, dark, 2, 2)
  p.dot(16, 9, dark, 2, 2)
  p.dot(12, 11, mid, 2, 1)
  p.dot(16, 11, mid, 2, 1)
  p.dot(14, 14, dark, 2, up ? 2 : 1)
  if (kind === 0) { // a top hat
    p.poly([11, -1, 19, -1, 18.5, 7, 11.5, 7], mid, o); p.dot(9, 7, hi, 12, 1); p.dot(11, 5, dark, 8, 1); p.poly([12, 17, 18, 17, 15, 21], hi, { ink: null })
  } else if (kind === 1) { // a ruff, and pearls in her hair
    p.disc(15, 17, 7.5, 2.6, hi, { shade: mid, ink: null }); for (let x = 8; x < 23; x += 2) p.dot(x, 17, low, 1, 2)
    p.disc(15, 6, 5, 3.4, mid, o); for (let x = 11; x < 20; x += 2) p.dot(x, 5, hi)
  } else if (kind === 2) { // a hood
    p.poly([15, 0, 21, 8, 21, 17, 18, 17, 18.5, 9, 15, 5.5, 11.5, 9, 12, 17, 9, 17, 9, 8], mid, o); p.line(12, 25, 18, 25, hi)
  } else if (kind === 3) { // three corners, and brass on his shoulders
    p.poly([7, 4, 15, 1, 23, 4, 19, 8, 11, 8], mid, o); p.dot(8, 17, hi, 4, 2); p.dot(19, 17, hi, 4, 2); p.line(20, 19, 11, 27, hi); for (let y = 20; y < 27; y += 2) p.dot(16, y, hi)
  } else if (kind === 4) { // short hair, a long string of beads
    p.poly([10, 5, 13, 4, 18, 4, 20.5, 7, 20.5, 14, 18.5, 14, 18.5, 9, 12, 8, 11.5, 14, 9.5, 14], mid, o); p.line(12, 17, 15, 25, hi); p.line(18, 17, 15, 25, hi)
  } else if (kind === 5) { // a lamp on her helmet
    p.disc(15, 7, 5.6, 4, mid, o); p.dot(9, 8, low, 12, 1); p.dot(14, 4, '#ffffff', 3, 3); p.dot(15, 3, hi)
  } else if (kind === 6) { // a feather worth more than his horse
    p.poly([6, 7, 24, 5, 24, 7, 6, 9], mid, o); p.poly([10, 2, 19, 1, 20, 6, 10, 7], mid, o); for (let i = 0; i < 9; i++) p.dot(8 - Math.round(i * 0.7), 5 - Math.round(Math.sin(i / 3) * 4) + (i >> 1), hi, 3, 2); p.dot(13, 14, mid, 4, 1); p.dot(14, 16, mid, 2, 2)
  } else if (kind === 7) { // big hair and a Walkman
    p.ply((x, y) => ((x - 15) / 8) ** 2 + ((y - 9) / 8) ** 2 <= 1 && !(((x - 15) / 4.2) ** 2 + ((y - 11.5) / 5) ** 2 <= 1), (x, y) => (speck(x, y) < 0.3 ? low : mid), o)
    p.line(9, 4, 21, 4, hi); p.dot(8, 9, hi, 3, 4); p.dot(20, 9, hi, 3, 4); p.dot(17, 25, dark, 5, 4); p.dot(18, 26, hi, 3, 1)
  } else if (kind === 8) { // all beard
    p.poly([11, 12, 19, 12, 19, 18, 15, 24, 11, 18], hi, { shade: mid, ink: null }); p.disc(15, 6.5, 4.8, 2, mid, o); p.dot(13, 14, dark, 4, 1)
  } else { // a crested helmet
    p.ply((x, y) => ((x - 15) / 5) ** 2 + ((y - 9) / 6) ** 2 <= 1 && (y < 9 || Math.abs(x - 15) > 3), mid, o); p.poly([14, -1, 20, 0, 23, 6, 20, 5, 16, 4], hi, { ink: null }); p.dot(14, 8, mid, 1, 4)
  }
}

// ---- the sisters, close to ---------------------------------------------------------------------------------------
/** `tall`: the same with more coat under them, for a picture that is high and narrow. */
export const BUST = { w: 118, h: 132, tall: 236 }
export type Look = 'still' | 'talk' | 'smile' | 'down' | 'up'
const SKIN = '#c98a6a'
const SKIN_LOW = '#8a4c50'
const SKIN_LIT = '#f0b890'
const HOT = '#ff2fa0'
const COOL = '#2ff3ff'

/** Alma, turned to the right. */
export const alma = (look: Look, h = BUST.h): Canvas => sheet(`alma.${look}.${h}`, BUST.w, h, p => cutAlma(p, look, h))
/** Mossa, turned to the left. */
export const mossa = (look: Look, h = BUST.h): Canvas => sheet(`mossa.${look}.${h}`, BUST.w, h, p => cutMossa(p, look, h))
export const flipped = (name: string, c: Canvas) => turned(name, c, true)

function cutAlma(p: Plate, look: Look, h: number) {
  const HAIR = '#2a1f4a'
  const hair = (x: number, y: number) => ((x * 3 + y * 5) % 17 < 2 ? '#5a4aa0' : dither(x, y, 0.25) ? '#1c1030' : HAIR)
  const coat = (x: number, y: number) => (dither(x, y, Math.max(0, Math.min(1, (y - 86) / 90 + (46 - x) / 110))) ? '#a8662a' : '#d89a34')
  const n = look === 'down' ? 3 : look === 'up' ? -2 : 0
  // What is tied at the back of her head, flying a little still.
  p.poly([34, 30, 18, 26, 8, 36, 3, 54, 9, 50, 6, 70, 15, 60, 16, 76, 24, 60, 32, 46], hair, { lit: '#7d6ad0', shade: '#120b20' })
  // The sword over her shoulder: taller than is sensible.
  p.poly([15, 124, 21, 121, 9, 78, 4, 80], (x, y) => ((y + x) % 6 < 2 ? '#0b0616' : '#8a1c66'), { lit: HOT, shade: '#3a1038' })
  p.poly([2, 76, 9, 74, 10, 79, 4, 81], '#ffd23f', { lit: '#fff4c8', shade: '#a8662a' })
  p.poly([4, 122, 26, 112, 28, 117, 6, 127], '#ffd23f', { lit: '#fff4c8', shade: '#a8662a' })
  // The coat: far shoulder, near shoulder, its collar up.
  p.poly([66, 78, 92, 90, 104, 112, 106, h, 60, h], (x, y) => (dither(x, y, 0.55) ? '#8a4c30' : '#a8662a'), { lit: COOL, shade: '#6a3424' })
  p.poly([10, h, 13, 108, 24, 92, 46, 80, 66, 90, 74, h], coat, { lit: '#ffd98a', shade: '#8a4c30' })
  p.poly([44, 70, 72, 72, 72, 104, 62, h, 52, h], SKIN_LOW, { shade: '#5c2c48' })
  p.poly([50, 92, 64, 104, 74, 90, 80, h, 46, h], '#e8dcc8', { lit: '#fff4de', shade: '#9a8a9a' })
  p.poly([36, 70, 46, 66, 50, 88, 62, 108, 54, h, 44, h, 34, 96], coat, { lit: '#ffe6a8', shade: '#8a4c30' })
  p.poly([72, 76, 80, 72, 88, 90, 82, 114, 76, h, 70, h, 68, 106], '#b8782c', { lit: COOL, shade: '#6a3424' })
  p.line(54, 100, 60, 112, '#c98576')
  // The neck, and the face turned a little from us.
  p.poly([48, 60 + n, 63, 62 + n, 64, 88, 59, 96, 49, 86], SKIN, { shade: SKIN_LOW, lit: SKIN_LIT })
  p.poly([50, 70 + n, 63, 72 + n, 62, 84, 53, 79], SKIN_LOW, { ink: null })
  p.poly([38, 26 + n, 52, 18 + n, 68, 20 + n, 76, 30 + n, 75, 42 + n, 79, 52 + n, 75, 54 + n, 77, 60 + n, 74, 68 + n, 68, 74 + n, 61, 73 + n, 50, 63 + n, 42, 48 + n], (x, y) => (x < 50 - (y - 40) * 0.12 && dither(x, y, 0.6) ? SKIN_LOW : SKIN), { lit: SKIN_LIT, shade: COOL })
  // Her cheek in shadow, and the light of the four-track on the front of her.
  p.poly([48, 54 + n, 57, 61 + n, 64, 72 + n, 60, 73 + n, 49, 63 + n], SKIN_LOW, { ink: null })
  if (look !== 'talk') p.line(66, 64 + n, 71, 64 + n, '#a83c50', 1)
  p.line(74, 31 + n, 74, 41 + n, SKIN_LIT); p.line(77, 50 + n, 74, 44 + n, SKIN_LIT)
  // The eyes: the far one is nearly round the corner.
  face(p, look, n, 58, 71, 40, '#7dffb8')
  p.line(76, 54 + n, 73, 55 + n, INK); p.line(75, 47 + n, 77, 52 + n, SKIN_LIT)
  mouth(p, look, 67, 63 + n)
  if (look !== 'talk') p.line(66, 65 + n, 70, 65 + n, '#a83c50')
  if (look !== 'smile' && look !== 'down') { p.line(52, 39 + n, 54, 38 + n, INK); p.line(52, 38 + n, 53, 37 + n, INK) }
  // A cut across the cheekbone: eleven seconds is long enough for that.
  p.line(56, 52 + n, 63, 49 + n, '#e0405c'); p.line(57, 53 + n, 60, 52 + n, '#7a1c38')
  // The hair over it, and what ties it: a strip of tape, magenta as the light in the room was.
  p.poly([34, 40 + n, 34, 24 + n, 44, 11 + n, 62, 7 + n, 76, 14 + n, 81, 25 + n, 79, 34 + n, 74, 26 + n, 66, 24 + n, 70, 31 + n, 58, 26 + n, 54, 34 + n, 50, 44 + n, 51, 58 + n, 45, 54 + n, 42, 62 + n, 37, 52 + n], hair, { lit: '#8a78e0', shade: '#120b20' })
  p.line(44, 14 + n, 62, 9 + n, '#b8a8ff'); p.line(48, 20 + n, 60, 14 + n, '#5a4aa0')
  p.poly([28, 38 + n, 33, 21 + n, 41, 23 + n, 37, 42 + n], HOT, { lit: '#ffd2ec', shade: '#8a1c66' })
  p.disc(47, 48 + n, 3.4, 5, SKIN, { shade: SKIN_LOW }); p.dot(47, 47 + n, SKIN_LOW, 1, 4); p.dot(46, 54 + n, '#ffd23f', 2, 2)
}

function cutMossa(p: Plate, look: Look, h: number) {
  // (Drawn turned to the left as she stands: x runs from her face at 40 to her back at 110.)
  const GREY = '#a79dc8'
  const hair = (x: number, y: number) => ((x * 2 - y * 3 + 400) % 13 < 3 ? '#e8e0ff' : dither(x, y, 0.3) ? '#7a6ea0' : GREY)
  const wool = (x: number, y: number) => ((x + y * 2) % 6 === 0 ? '#6a9a5a' : (x * 2 - y + 400) % 7 === 0 ? '#2b4a28' : dither(x, y, 0.3) ? '#3a6030' : '#4e7a3c')
  const n = look === 'down' ? 3 : look === 'up' ? -2 : 0
  // Her back is a little round. The shawl, wound twice, and the coat under it.
  p.poly([26, h, 28, 110, 40, 94, 60, 84, 92, 84, 108, 98, 114, 118, 116, h], (x, y) => (dither(x, y, 0.3) ? '#4a2438' : '#6a3448'), { lit: HOT, shade: '#2a1428' })
  p.poly([50, 78, 88, 74, 104, 88, 100, 106, 80, 112, 60, 118, 44, 110, 40, 96], wool, { lit: '#8ac07a', shade: '#1c3420' })
  p.poly([54, 70, 86, 66, 94, 78, 86, 92, 66, 98, 50, 92], wool, { lit: '#a0d890', shade: '#1c3420' })
  p.line(56, 90, 84, 84, '#2b4a28'); p.line(52, 108, 84, 100, '#2b4a28')
  // The end of it, down her front.
  p.poly([56, 96, 70, 96, 66, h, 50, h], wool, { lit: '#8ac07a', shade: '#1c3420' })
  // The face: every line in it has been laughed or sworn into place.
  p.poly([52, 24 + n, 68, 18 + n, 80, 24 + n, 82, 48 + n, 78, 64 + n, 66, 76 + n, 54, 76 + n, 48, 68 + n, 48, 58 + n, 42, 54 + n, 47, 44 + n, 47, 32 + n], (x, y) => (x > 70 && dither(x, y, 0.55) ? '#8a4c50' : '#b87a62'), { lit: '#ffd2b0', shade: SKIN_LOW })
  p.poly([62, 58 + n, 74, 54 + n, 74, 66 + n, 65, 75 + n, 60, 74 + n], SKIN_LOW, { ink: null })
  face(p, look, n, 63, 50, 42, '#7dffb8', true)
  // Lines: from the nose, at the eye, over the brow.
  p.line(46, 55 + n, 50, 56 + n, INK); p.line(53, 57 + n, 52, 65 + n, SKIN_LOW); p.line(68, 44 + n, 72, 42 + n, SKIN_LOW); p.line(68, 46 + n, 73, 47 + n, SKIN_LOW)
  p.line(54, 29 + n, 64, 27 + n, SKIN_LOW); p.line(55, 32 + n, 62, 31 + n, SKIN_LOW)
  mouth(p, look, 53, 66 + n)
  // Round glasses, pushed up where she has forgotten them; a pencil through the knot, as there was at nineteen.
  p.poly([48, 34 + n, 46, 26 + n, 54, 14 + n, 72, 9 + n, 88, 16 + n, 94, 32 + n, 90, 50 + n, 82, 58 + n, 80, 48 + n, 78, 38 + n, 70, 28 + n, 58, 26 + n], hair, { lit: '#ffffff', shade: '#5a5285' })
  p.disc(94, 18 + n, 11, 10, hair, { lit: '#ffffff', shade: '#5a5285' })
  p.line(84, 12 + n, 108, 26 + n, '#ffd23f', 3); p.line(84, 15 + n, 106, 28 + n, '#a8662a'); p.dot(107, 26 + n, HOT, 4, 4); p.dot(81, 11 + n, '#e8dcc8', 3, 3)
  for (const x of [51, 63]) { p.ply((a, b) => { const d = Math.hypot(a - x, b - (24 + n)); return d <= 6 && d > 4.4 }, '#ffd23f', { ink: null }); p.dot(x - 2, 21 + n, '#fff4ff', 2, 1) }
  p.disc(80, 50 + n, 3.4, 5, '#b87a62', { shade: SKIN_LOW }); p.dot(80, 49 + n, SKIN_LOW, 1, 4)
}

/** Two eyes and two brows; the near eye at `nx`, the far at `fx`. */
function face(p: Plate, look: Look, n: number, nx: number, fx: number, y: number, light: string, old = false) {
  const s = Math.sign(fx - nx)
  const at = y + n
  const lid = old ? '#7a4450' : '#5c2c48'
  const blink = look === 'smile' || look === 'down'
  for (const [x, w] of [[nx, 8], [fx, 4]] as const) {
    const l = Math.round(x - w / 2)
    if (blink) { p.line(l, at + 1, l + w, at + 1, INK); if (look === 'smile') { p.dot(l - 1, at + 2, INK); p.dot(l + w, at, lid) } else p.line(l + 1, at + 3, l + w - 1, at + 3, lid); continue }
    p.dot(l, at - 1, INK, w, 5)
    p.dot(l + 1, at, '#fff4ff', w - 2, 3)
    const ix = l + (s > 0 ? w - 4 : 1)
    p.dot(ix, at - (look === 'up' ? 1 : 0), INK, 3, 3)
    p.dot(ix + (s > 0 ? 1 : 0), at - (look === 'up' ? 1 : 0), light)
    p.line(l - (s > 0 ? 1 : 0), at - 2, l + w - (s > 0 ? 1 : 0), at - 2, INK)
    if (old) p.line(l, at + 4, l + w - 1, at + 5, lid)
  }
  const up = look === 'up' || look === 'talk' ? 2 : look === 'smile' ? 1 : 0
  p.line(nx - 5 * s, at - 6 - up, nx + 4 * s, at - 5 - up, old ? '#e8e0ff' : INK, 2)
  p.line(fx - 2 * s, at - 5 - up, fx + 2 * s, at - 6 - up, old ? '#e8e0ff' : INK, 2)
}
function mouth(p: Plate, look: Look, x: number, y: number) {
  if (look === 'talk') { p.poly([x - 4, y - 1, x + 5, y - 1, x + 4, y + 3, x + 1, y + 5, x - 2, y + 4], '#5c1030'); p.dot(x - 2, y - 1, '#fff4ff', 5, 1); return }
  if (look === 'smile') { p.line(x - 5, y - 1, x - 2, y + 1, INK); p.line(x - 2, y + 1, x + 3, y + 1, INK); p.line(x + 3, y + 1, x + 5, y - 2, INK); p.line(x - 1, y + 3, x + 2, y + 3, SKIN_LOW); return }
  p.line(x - 4, y + (look === 'down' ? 1 : 0), x + 4, y, INK)
  p.line(x - 1, y + 3, x + 2, y + 3, SKIN_LOW)
}

// ---- the one with the hat ----------------------------------------------------------------------------------------
export const GENT = { w: 74, h: 112 }
/** Large, in one colour, with nothing under his coat but tape. `k` 0: the hat is on; 1: it is off, and he bows. */
export const gent = (k: 0 | 1 | 2): Canvas => sheet(`gent.${k}`, GENT.w, GENT.h, p => cutGent(p, k))
function cutGent(p: Plate, k: number) {
  const [hi, mid, low, dark] = HUES[2]!
  const bow = k * 3
  const o = { lit: hi, shade: low, ink: null }
  const cloth = (x: number, y: number) => (y > 70 && dither(x, y, (y - 70) / 40) ? null : (x + 400 - (y >> 2)) % 6 === 0 ? low : dither(x, y, 0.3) ? low : '#4cc890')
  // (He looks to the left, at them.)
  p.poly([24, 36, 46, 34, 54, 46, 52, 66, 60, 112, 20, 112, 26, 68, 22, 50], cloth, { ...o, shade: undefined })
  p.poly([27, 36, 38, 36, 36, 62, 30, 64], (x, y) => (y % 7 === 3 && x === 33 ? dark : hi), { ink: null })
  p.poly([28, 36, 24, 48, 32, 66, 28, 66, 21, 50], '#4cc890', { ...o })
  p.dot(27, 38, dark, 7, 2); p.dot(29, 37, dark, 3, 4)
  // The far arm at his side. A watch chain, from the button and into no pocket: the end of it hangs loose, with nothing on it.
  p.limb(48, 40, 56, 56, 4.5, 4, '#2a8a64', o); p.limb(56, 56, 50, 70, 3.8, 3, '#2a8a64', o)
  p.dot(31, 57, hi, 3, 3)
  for (let i = 0; i < 6; i++) p.dot(34 + i * 2, 59 + Math.round(Math.sin((i / 5) * 2.2) * 3), i % 2 ? '#ffffff' : hi, 2, 2)
  for (let i = 0; i < 6; i++) p.dot(45 + (i % 2), 63 + i * 2, i % 2 ? '#ffffff' : hi, 2, 2)
  // (A hook, open.)
  p.dot(45, 75, '#ffffff', 2, 3); p.dot(46, 78, '#ffffff', 3, 2); p.dot(49, 76, '#ffffff', 2, 2)
  // The head: a moustache he has looked after.
  const hx = 34 - bow
  const hy = 22 + bow
  p.poly([hx - 8, hy - 8, hx + 7, hy - 9, hx + 10, hy, hx + 8, hy + 9, hx, hy + 14, hx - 6, hy + 11, hx - 8, hy + 5, hx - 11, hy + 3, hx - 8, hy - 2], hi, { shade: mid, ink: null })
  p.poly([hx + 2, hy - 9, hx + 9, hy - 9, hx + 11, hy + 2, hx + 7, hy + 4, hx + 5, hy - 3], low, { ink: null })
  if (k) { p.poly([hx - 7, hy - 11, hx + 7, hy - 12, hx + 10, hy - 6, hx + 2, hy - 7, hx - 8, hy - 6], low, { lit: mid, ink: null }) }
  p.dot(hx - 6, hy - 1, dark, 3, k ? 1 : 2); p.dot(hx + 1, hy - 1, dark, 3, k ? 1 : 2)
  p.line(hx - 7, hy - 4, hx - 3, hy - 4, low); p.line(hx, hy - 4, hx + 4, hy - 4, low)
  p.poly([hx - 11, hy + 5, hx - 4, hy + 4, hx + 4, hy + 5, hx + 1, hy + 8, hx - 4, hy + 6, hx - 9, hy + 8], low, { ink: null })
  p.line(hx - 5, hy + 10, hx - 1, hy + 10, dark)
  // The hat, and the arm that has it.
  const at = k === 0 ? [hx, hy - 10, 0] : k === 1 ? [15, 21, 1] : [13, 60, 1]
  const [ax, ay] = k === 0 ? [20, 30] : k === 1 ? [19, 25] : [17, 60]
  if (k === 0) p.limb(26, 40, 18, 54, 4.5, 4, '#4cc890', o), p.limb(18, 54, 24, 68, 3.8, 3, '#4cc890', o)
  else { p.limb(26, 41, 16, 48, 4.5, 4, '#4cc890', o); p.limb(16, 48, ax!, ay!, 3.8, 3, '#4cc890', o); p.disc(ax!, ay! - 2, 3, 3.4, hi, { shade: mid, ink: null }) }
  const [x, y] = [at[0]!, at[1]!]
  p.poly([x - 7, y - 16, x + 8, y - 17, x + 7, y, x - 6, y], (a, b) => (b > y - 5 ? dark : dither(a, b, 0.35) ? low : '#4cc890'), o)
  p.poly([x - 13, y - 1, x + 13, y - 2, x + 12, y + 1, x - 12, y + 2], hi, { shade: mid, ink: null })
}

// ---- two hands -----------------------------------------------------------------------------------------------------
export const HAND = { w: 58, h: 34 }
/** A hand from the left, in a sleeve: `old`: hers of the forty years, in the plum coat; else a yellow cuff and a cut knuckle. */
export const hand = (old: boolean): Canvas => sheet(`hand.${old ? 1 : 0}`, HAND.w, HAND.h, p => {
  const [skin, low, hi] = old ? ['#b87a62', '#8a4c50', '#ffd2b0'] : [SKIN, SKIN_LOW, SKIN_LIT]
  const cloth = (x: number, y: number) => (old ? (dither(x, y, 0.35) ? '#4a2438' : '#6a3448') : dither(x, y, y / 40) ? '#a8662a' : '#d89a34')
  p.poly([0, 5, 26, 9, 28, 25, 0, 31], cloth, { lit: old ? HOT : '#ffe6a8', shade: old ? '#2a1428' : '#8a4c30' })
  p.poly([23, 7, 30, 9, 31, 26, 25, 28], old ? '#8a4a62' : '#e8dcc8', { lit: '#fff4de', shade: old ? '#4a2438' : '#9a8a9a' })
  p.poly([30, 11, 40, 9, 47, 12, 46, 21, 38, 25, 30, 24], skin, { lit: hi, shade: low })
  // The fingers, and the thumb over them: two of them have the edge of something already.
  for (const [y, l] of [[20, 50], [17, 54], [14, 56]] as const) p.limb(43, y, l, y + (old ? 1 : 0), 2, 1.5, skin, { lit: hi, shade: low })
  p.limb(38, 13, 50, 9, 2.2, 1.7, skin, { lit: hi, shade: low })
  if (old) { p.line(33, 15, 38, 14, low); p.line(34, 19, 39, 20, low) } else { p.line(38, 17, 42, 15, '#e0405c'); p.dot(39, 18, '#7a1c38') }
}, 0, 0)

// ---- the iron ----------------------------------------------------------------------------------------------------
export const IRON = { w: 150, h: 92 }
/** It was a breastplate: open now, with what it is for in it. */
export const ironOpen = (): Canvas => sheet('iron.open', IRON.w, IRON.h, p => {
  const steel = (x: number, y: number) => (dither(x, y, Math.max(0, Math.min(1, (y - 20) / 70))) ? '#3a3266' : '#5a5285')
  // The sword he left in it, bent: it is a handle now.
  p.poly([98, 66, 140, 44, 146, 45, 142, 50, 100, 72], '#fff4ff', { lit: '#ffffff', shade: HOT })
  p.poly([138, 38, 144, 36, 150, 54, 144, 55], '#ffd23f', { lit: '#fff4c8', shade: '#a8662a' })
  // The lid: the chest of the thing, its ribs, a crest rubbed away on it by forty years of breakfasts.
  p.poly([20, 40, 26, 12, 44, 3, 62, 8, 80, 3, 98, 12, 104, 40, 96, 48, 28, 48], steel, { lit: '#cfc6ff', shade: '#1c1030' })
  p.poly([30, 40, 34, 17, 46, 9, 62, 14, 78, 9, 90, 17, 94, 40], (x, y) => ((x + 2) % 10 < 2 || (y + 3) % 9 < 2 ? '#8f86b8' : '#1c1030'), { lit: '#8f86b8', shade: '#cfc6ff', ink: null })
  p.dot(24, 46, '#ff8a3d', 76, 2)
  // The other half, lying down, and in it five hearts, all of one piece.
  p.poly([14, 62, 28, 48, 96, 48, 110, 62, 104, 80, 88, 86, 36, 86, 20, 80], steel, { lit: '#cfc6ff', shade: '#1c1030' })
  const gold = (x: number, y: number) => {
    const u = (x - 62) * (62 / (y + 8))
    const v = y * 1.5
    const line = Math.abs((((u % 11) + 11) % 11) - 5) < 1.2 || (((v % 9) + 9) % 9) < 1.6
    return line ? '#fff0a0' : dither(x, y, 0.35) ? '#c8782a' : '#e8a83a'
  }
  p.ply((x, y) => {
    // (Five points to the middle: `q` is how far round its heart, -1 to 1, each with its cleft on the outside.)
    const a = Math.atan2((y - 65) * 2.1, x - 62) / (Math.PI * 2) + 1.05
    const q = Math.abs(((a * 5) % 1) * 2 - 1)
    return Math.hypot(x - 62, (y - 65) * 2.1) < 41 - 19 * q ** 5 - 7 * Math.max(0, 1 - q * 4)
  }, gold, { lit: '#fff4c8', shade: '#8a4c20' })
  p.poly([54, 56, 63, 54, 68, 59, 58, 62], '#fff4c8', { lit: '#ffffff', shade: '#e8b84a' })
  p.line(60, 62, 58, 72, '#ffd23f', 2); p.line(66, 60, 74, 70, '#ffd23f', 2)
  // The handles, and a hinge.
  p.limb(16, 66, 2, 74, 3, 3, '#6a4432', { lit: '#c98576', shade: '#3a2418' })
  for (const x of [38, 84]) p.disc(x, 48, 3, 3, '#8f86b8', { lit: '#fff4ff', shade: '#3a3266' })
})
