/** WHISPER cut from paper (`whisper.ts` draws it): a heap of listing paper with two horns for ears, no eyes, and pens for hands. */
import { dither, INK, speck, type Plate } from './cutout'

export const WHISPER_W = 124
export const WHISPER_H = 106
/** Where its feet are in the drawing, and where the drawing begins on the sheet (its horns go up over it). */
export const WHISPER_AT = { x: 58, y: 88 }
export const WHISPER_PAD = { x: 4, y: 16 }
export type WhisperPose = 'sit0' | 'sit1' | 'hear' | 'leap' | 'land' | 'note0' | 'note1' | 'write0' | 'write1' | 'hark' | 'hurt'

const PAPER = '#cfc6ff'
const LIT = '#fff4ff'
const MID = '#8f86b8'
const LOW = '#5a5285'
const DEEP = '#2a1f4a'
const HOT = '#ff2fa0'
const COOL = '#2ff3ff'

/** A horn: narrow at (x, y), its mouth `len` away along `a`, and what glows down in it. */
function horn(p: Plate, x: number, y: number, a: number, len: number, r: number, glow: string) {
  const [ux, uy] = [Math.cos(a), Math.sin(a)]
  const at = (u: number, v: number): [number, number] => [x + ux * u - uy * v, y + uy * u + ux * v]
  // The trumpet, flaring late, in staves.
  const side: number[] = []
  const back: number[] = []
  for (let i = 0; i <= 10; i++) {
    const k = i / 10
    const w = 2 + (r - 2) * k ** 2.4
    side.push(...at(k * len, -w))
    back.unshift(...at(k * len, w))
  }
  p.poly([...side, ...back], (px, py) => {
    const u = (px - x) * ux + (py - y) * uy
    const v = -(px - x) * uy + (py - y) * ux
    const w = 2 + (r - 2) * Math.max(0, u / len) ** 2.4
    const k = (v / w + 1) / 2
    return Math.floor(k * 5) % 2 ? (k > 0.6 ? DEEP : LOW) : k > 0.6 ? LOW : MID
  }, { lit: PAPER, shade: DEEP })
  // The mouth, seen a little from the side: rim, throat, and the light in it.
  const [mx, my] = at(len, 0)
  const thin = 0.5
  const oval = (rr: number, tt: number) => (px: number, py: number) => {
    const u = (px - mx) * ux + (py - my) * uy
    const v = -(px - mx) * uy + (py - my) * ux
    return (u / (rr * tt)) ** 2 + (v / rr) ** 2 <= 1
  }
  p.ply(oval(r + 1, thin), PAPER, { lit: LIT, shade: MID })
  p.ply(oval(r - 1.2, thin), '#1c1030', { ink: null })
  p.ply(oval(r - 3, thin * 0.9), (px, py) => (dither(px, py, 0.55) ? glow : '#1c1030'), { ink: null })
  p.ply(oval(Math.max(1, r - 6), thin * 0.9), glow, { ink: null })
}

/** An arm in two folds, and a hand of four nibs, `spread` rad between them. */
function arm(p: Plate, sx: number, sy: number, ex: number, ey: number, hx: number, hy: number, a: number, spread = 0.34) {
  const fold = (x: number, y: number) => ((x + y) % 6 < 1 ? LOW : dither(x, y, 0.3) ? LOW : MID)
  for (let i = 3; i >= 0; i--) {
    const t = a + (i - 1.5) * spread
    const [ux, uy] = [Math.cos(t), Math.sin(t)]
    const bx = hx + ux * 3
    const by = hy + uy * 3
    const len = i === 0 || i === 3 ? 10 : 13
    p.poly([bx - uy * 2, by + ux * 2, bx + ux * len, by + uy * len, bx + uy * 2, by - ux * 2], '#ffd23f', { lit: '#fff1b0', shade: '#c4861c' })
    p.line(bx + ux * 3, by + uy * 3, bx + ux * (len - 2), by + uy * (len - 2), INK)
  }
  p.limb(sx, sy, ex, ey, 6, 4.6, fold, { lit: PAPER, shade: DEEP })
  p.limb(ex, ey, hx, hy, 4.6, 3.4, fold, { lit: PAPER, shade: DEEP })
  p.disc(hx, hy, 4.4, 4, MID, { lit: LIT, shade: LOW })
}

/** The heap it sits in: listing paper, folded back and forth, sprocket holes down both edges, printed all over. `top`: how high it is drawn up. */
function heap(p: Plate, top: number, lean: number) {
  const { x, y } = WHISPER_AT
  const h = y - top
  // From the floor up, each fold a little in from the one under it and a little askew.
  const n = Math.round(h / 7)
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1)
    const wide = 34 - 17 * k ** 1.7 + (speck(i, 3) - 0.5) * 3
    const mid = x + lean * k * k + (speck(i, 9) - 0.5) * 3
    const y1 = y - i * 7
    const y0 = y1 - 8
    const tilt = i % 2 ? 1.6 : -1.6
    p.poly([mid - wide, y0 + tilt, mid + wide, y0 - tilt, mid + wide + 1, y1 - tilt * 0.4, mid - wide - 1, y1 + tilt * 0.4], (px, py) => {
      const u = (px - mid) / wide
      const v = (py - y0) / 8
      // The holes, a printed line, and the dark of the fold.
      if (Math.abs(Math.abs(u) - 0.92) < 0.03 && (py & 3) < 2) return INK
      if (v > 0.35 && v < 0.55 && Math.abs(u) < 0.82 && speck(px >> 1, i * 7) > 0.42) return k > 0.4 ? LOW : DEEP
      const dark = 0.25 + 0.75 * (1 - k) * 0.7 + v * 0.35 + Math.max(0, u) * 0.4
      return dither(px, py, dark - 0.75) ? DEEP : dither(px, py, dark - 0.25) ? LOW : MID
    }, { lit: k > 0.3 ? PAPER : MID, shade: DEEP })
  }
}

/** The head: a long blank sheet bent to a face, with nothing on it but the slit what it hears comes out of. */
function face(p: Plate, x: number, y: number, tip: number, strip: number, glow: string) {
  const s = (u: number, v: number): [number, number] => [x + u * Math.cos(tip) - v * Math.sin(tip), y + u * Math.sin(tip) + v * Math.cos(tip)]
  // The hood of folds behind it.
  p.disc(x, y + 1, 15, 17, (px, py) => (dither(px, py, 0.45) ? DEEP : LOW), { lit: PAPER, shade: DEEP })
  p.poly([...s(-9, -13), ...s(-3, -16), ...s(3, -16), ...s(9, -13), ...s(10, -2), ...s(7, 9), ...s(3, 15), ...s(-3, 15), ...s(-7, 9), ...s(-10, -2)], (px, py) => {
    const u = (px - x) / 10
    // Pressed in where eyes would be, and no more.
    const v = (py - y) * Math.cos(tip) - (px - x) * Math.sin(tip)
    const w = (px - x) * Math.cos(tip) + (py - y) * Math.sin(tip)
    if (((Math.abs(w) - 4.6) / 3) ** 2 + ((v + 4) / 2.2) ** 2 <= 1) return v > -4 || u > 0.35 ? PAPER : MID
    return u > 0.35 && dither(px, py, u * 0.8) ? MID : u > 0.1 ? PAPER : LIT
  }, { lit: LIT, shade: MID })
  p.line(...s(0, -15), ...s(0, 0), PAPER)
  // The slit, and the strip out of it, typed on.
  p.line(...s(-5, 6), ...s(5, 6), INK, 2)
  p.line(...s(-4, 6), ...s(4, 6), glow)
  if (strip > 0) {
    const [bx, by] = s(0, 7)
    let cx = bx
    for (let i = 0; i < strip; i++) {
      const w = Math.sin(i * 0.19) * Math.min(3, i * 0.12)
      cx = bx + w
      const c = i % 7 === 6 ? PAPER : LIT
      for (let u = -4; u <= 4; u++) p.set(Math.round(cx + u), Math.round(by + i), u === -4 || u === 4 ? INK : u === 3 ? PAPER : c)
      if (i % 3 === 1) for (let u = -2; u <= 2; u++) if (speck(u + 9, i) > 0.4) p.set(Math.round(cx + u), Math.round(by + i), DEEP)
    }
  }
}

/** One pose of it, its mouth to the right where it has a way. */
export function cutWhisper(p: Plate, pose: WhisperPose) {
  const { x } = WHISPER_AT
  switch (pose) {
    case 'sit0': case 'sit1': {
      const d = pose === 'sit1' ? 1 : 0
      horn(p, x - 11, 30 + d, -2.62 - d * 0.05, 30, 14, COOL)
      horn(p, x + 11, 30 + d, -0.52 + d * 0.05, 30, 14, COOL)
      heap(p, 34 + d, 0)
      arm(p, x - 20, 50 + d, x - 37, 62, x - 38, 77, Math.PI * 0.62)
      arm(p, x + 20, 50 + d, x + 37, 62, x + 38, 77, Math.PI * 0.38)
      face(p, x, 37 + d, 0, 34, COOL)
      break
    }
    case 'hark':
      // Holding its breath: drawn up, both horns wide open to the front, the hands off the floor.
      heap(p, 26, 0)
      horn(p, x - 9, 26, -2.2, 26, 17, '#fff4ff')
      horn(p, x + 9, 26, -0.94, 26, 17, '#fff4ff')
      arm(p, x - 18, 46, x - 36, 48, x - 40, 58, Math.PI * 0.72, 0.5)
      arm(p, x + 18, 46, x + 36, 48, x + 40, 58, Math.PI * 0.28, 0.5)
      face(p, x, 32, 0, 0, '#fff4ff')
      break
    case 'hear':
      // Both horns round to where it was, the near hand up over it.
      horn(p, x - 6, 27, -0.9, 27, 13, HOT)
      heap(p, 32, 8)
      arm(p, x - 18, 52, x - 32, 66, x - 34, 78, Math.PI * 0.6)
      horn(p, x + 14, 32, -0.12, 30, 16, HOT)
      arm(p, x + 18, 48, x + 28, 26, x + 38, 14, -0.3, 0.42)
      face(p, x + 9, 36, -0.22, 18, HOT)
      break
    case 'leap':
      horn(p, x - 12, 30, -2.75, 26, 11, HOT)
      horn(p, x + 8, 26, -2.3, 26, 12, HOT)
      heap(p, 34, 14)
      arm(p, x - 14, 44, x - 24, 22, x - 14, 9, -0.5, 0.42)
      arm(p, x + 20, 42, x + 34, 22, x + 44, 12, 0.35, 0.42)
      face(p, x + 14, 38, 0.3, 0, HOT)
      break
    case 'land':
      horn(p, x - 12, 44, -2.5, 28, 13, HOT)
      horn(p, x + 10, 42, -0.7, 28, 13, HOT)
      heap(p, 46, 4)
      arm(p, x - 20, 58, x - 40, 60, x - 42, 78, Math.PI * 0.7, 0.4)
      arm(p, x + 20, 58, x + 40, 60, x + 42, 78, Math.PI * 0.3, 0.4)
      face(p, x + 4, 52, 0.12, 0, HOT)
      break
    case 'note0': case 'note1': {
      // Nose to the floor, one hand writing, the horns hanging shut behind: it hears nothing now.
      const d = pose === 'note1' ? 5 : 0
      horn(p, x - 16, 44, -2.95, 26, 8, LOW)
      horn(p, x - 6, 38, -2.4, 26, 8, LOW)
      heap(p, 42, 10)
      arm(p, x - 20, 58, x - 36, 66, x - 38, 79, Math.PI * 0.62)
      face(p, x + 19, 61, 0.5, 14, '#ffd23f')
      arm(p, x + 22, 52, x + 43, 52 - d * 0.4, x + 42 + d, 74, Math.PI * 0.55, 0.12)
      break
    }
    case 'write0': case 'write1': {
      // Words of its own: both hands at it, the head thrown back, the strip running out of it by the yard.
      const d = pose === 'write1' ? 4 : 0
      horn(p, x - 11, 30, -2.9, 28, 13, HOT)
      horn(p, x + 11, 30, -0.24, 28, 13, HOT)
      heap(p, 32, 0)
      face(p, x, 34, 0, 50, HOT)
      arm(p, x - 20, 50, x - 34, 58 + d, x - 26 - d, 76, Math.PI * 0.5, 0.16)
      arm(p, x + 20, 50, x + 34, 62 - d, x + 22 + d, 76, Math.PI * 0.5, 0.16)
      break
    }
    case 'hurt':
      horn(p, x - 13, 36, -3, 28, 12, LIT)
      horn(p, x + 9, 32, -1.4, 28, 12, LIT)
      heap(p, 38, -6)
      arm(p, x - 20, 54, x - 40, 46, x - 44, 32, -2.2, 0.5)
      arm(p, x + 18, 54, x + 38, 58, x + 42, 76, Math.PI * 0.4, 0.5)
      face(p, x - 5, 42, -0.3, 8, LIT)
  }
}
