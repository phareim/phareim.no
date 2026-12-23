/**
 * BERT, cut from paper (`cutout.ts`), one sheet a pose (`bert.ts` says which): a long narrow man in a violet coat with
 * its collar up and its tails split, white gloves, and for a face a pale oval with two slits and a dotted line, the
 * small copy of the one on the wall behind him. And that face alone, folded flat, large, as it is dealt and hung: one
 * sheet for each way it swings, the same for all four. (0, 0) is between his feet, or at the chin of a hung mask.
 */
import { dither, INK, type Plate } from './cutout'

export const BERT_SHEET = { w: 76, h: 62, x: 34, y: 57 }
export const FACE_SHEET = { w: 56, h: 64, x: 28, y: 38 }

const PALE = '#fff2fa'
const GLOVE = '#fff4ff'
const cloth = (x: number, y: number) => ((x + 99) % 5 === 0 ? '#2a1858' : dither(x + 80, y + 160, 0.35) ? '#3c2480' : '#5a38b4')
const lining = (x: number, y: number) => (dither(x + 80, y + 160, 0.4) ? '#5c1048' : '#8a1c66')
const COAT = { lit: '#c4a4ff', shade: '#1c1040' }

/** The face, its chin at (x, y), `s` times its smallest; `a`: hung askew by so much; `fold`: creased in four. */
function face(p: Plate, x: number, y: number, s: number, o: { a?: number; fold?: boolean; lit?: boolean; half?: boolean; jaw?: number; turned?: boolean } = {}) {
  const c = Math.cos(o.a ?? 0)
  const q = Math.sin(o.a ?? 0)
  const at = (...n: number[]) => n.map((_, i) => {
    const [u, v] = i % 2 ? [n[i - 1]! * s, n[i]! * s] : [n[i]! * s, n[i + 1]! * s]
    return i % 2 ? y + v * c + u * q : x + u * c - v * q
  })
  const skin = (px: number, py: number) => {
    const u = ((px - x) * c + (py - y) * q) / s
    const v = ((py - y) * c - (px - x) * q) / s
    // (Turned to the light from behind there is nothing pale about it.)
    if (o.lit) return dither(px + 90, py + 90, 0.35 - v / 60) ? '#3a2a6c' : '#24184c'
    if (o.fold) {
      if (Math.abs(u) < 0.45 / s || Math.abs(v + 8.6) < 0.45 / s) return '#8a6aa0'
      const k = (u < 0 ? 0.42 : 0.02) + (v > -8.6 ? 0.26 : 0) + (u < -3.6 ? 0.25 : 0)
      return dither(px + 90, py + 90, k) ? '#b898c4' : PALE
    }
    return dither(px + 90, py + 90, u < -3.4 ? 0.7 : v > -1.6 ? 0.5 : 0) ? '#b898c4' : PALE
  }
  const jaw = o.jaw ?? 0
  const top = o.half ? [0, -4, -1, -6, 0.5, -9, -1, -12, 0, -16] : [4.6, -4, 5.4, -8, 5, -12, 3, -15.2, 0, -16]
  const look = o.lit ? { lit: '#ffd23f', shade: '#120b30' } : { lit: '#ffffff', shade: '#8a6aa0' }
  if (jaw) {
    // Where its mouth goes there was a dotted line. It has been opened along it.
    p.poly(at(-4.4, -4.4, 4.4, -4.4, 4 , jaw - 3, -4, jaw - 3), (px, py) => (dither(px + 90, py + 90, 0.5) ? '#5c0f30' : '#9e1638'), { shade: INK })
    p.poly(at(-4.4, jaw - 3.6, 4.4, jaw - 3.6, 2.6, jaw - 1, 0, jaw, -2.6, jaw - 1), skin, look)
    p.poly(at(...top, -3, -15.2, -5, -12, -5.4, -8, -4.8, -4.2), skin, look)
    for (let i = -3.6; i <= 3.7; i += 1.8) { p.poly(at(i - 0.7, -4.3, i + 0.7, -4.3, i, -2.4), '#ffffff', { ink: null }); p.poly(at(i - 0.7 + 0.9, jaw - 3.5, i + 0.7 + 0.9, jaw - 3.5, i + 0.9, jaw - 5.4), '#ffffff', { ink: null }) }
  } else p.poly(at(...top, -3, -15.2, -5, -12, -5.4, -8, -4.6, -4, -2.4, -1, 0, 0, ...(o.half ? [] : [2.4, -1])), skin, look)
  // Two slits, drawn down to the middle: he is concentrating.
  const eye = (m: number) => {
    p.poly(at(m * 4.4, -9.6, m * 1, -7.9, m * 1.2, -6.9, m * 3.6, -7.6), o.lit ? '#ffd23f' : INK, { ink: null })
    if (o.lit) p.poly(at(m * 3.7, -8.8, m * 1.6, -7.8, m * 3, -7.8), '#ffffff', { ink: null })
    else if (jaw) p.dot(at(m * 2.4, -7.9)[0]!, at(m * 2.4, -7.9)[1]!, '#ff2fa0', 2, 1)
  }
  eye(-1)
  if (!o.half) eye(1)
  if (!jaw) for (let i = o.half ? -2.7 : -2.7; i < (o.half ? 0 : 3); i += s > 1.4 ? 1.8 : 2) { const [px, py] = at(i, -3.6); p.dot(px!, py!, o.lit ? '#ff8a3d' : '#4a2a5c', s > 1.4 ? 2 : 1, 1) }
  if (!o.half && !o.lit) { const [px, py] = at(-0.4, -5.2); p.dot(px!, py!, '#b898c4', 1, s > 1.4 ? 2 : 1) }
}

/** A long-tailed coat from the front, the shoulders at `sy`; `out`: how far its tails are flung. */
function coat(p: Plate, sy: number, out: number, low = 0) {
  const hip = sy + 12
  // The tails, behind: two points, and the lining when they fly.
  for (const m of [-1, 1]) {
    p.poly([m * 1, hip, m * 5, hip - 1, m * (8 + out), -5 + low - out * 0.6, m * (9.5 + out), low - out * 0.5, m * (4 + out * 0.6), -6 + low, m * 2, -8], out > 2 ? lining : '#2a1858', { lit: m < 0 ? COAT.lit : '#5a38b4', shade: '#120b28' })
  }
  // Legs like a heron's, and boots.
  for (const m of [-1, 1]) {
    p.limb(m * 1.8, hip, m * 2.8, -3, 1.6, 1.3, '#241640', { lit: '#5a38b4' })
    p.poly([m * 1.2, -3, m * 4, -3, m * 5.6, 0.6, m * 1.2, 0.6], '#120b20', { lit: '#8f86b8' })
  }
  // The skirts of it in front, open.
  p.poly([-5, hip - 2, -0.6, hip - 2, -1.6, -7, -4.5, -5, -7, -8], cloth, COAT)
  p.poly([5, hip - 2, 0.6, hip - 2, 1.6, -7, 4.5, -5, 7, -8], cloth, COAT)
  p.poly([-5.4, sy, 5.4, sy, 4.2, hip, -4.2, hip], cloth, COAT)
  // A frill, and brass.
  p.poly([-1.8, sy, 1.8, sy, 1, sy + 7, -1, sy + 7], (x, y) => ((x + y) % 3 ? GLOVE : '#b898c4'), { ink: null })
  for (let y = sy + 2; y < hip; y += 3) { p.dot(-4, y, '#ffd23f'); p.dot(3, y, '#ffd23f') }
  p.dot(-4, hip - 1, '#ffd23f', 8, 1)
}
function collar(p: Plate, x: number, sy: number) {
  p.poly([x - 6, sy + 1, x - 7.5, sy - 9, x - 3, sy - 4, x - 1, sy + 1], cloth, COAT)
  p.poly([x + 6, sy + 1, x + 7.5, sy - 9, x + 3, sy - 4, x + 1, sy + 1], cloth, COAT)
}
function arm(p: Plate, ax: number, ay: number, ex: number, ey: number, hx: number, hy: number) {
  p.limb(ax, ay, ex, ey, 2, 1.7, cloth, COAT)
  p.limb(ex, ey, hx, hy, 1.7, 1.5, cloth, COAT)
  p.poly([hx - 1.8, hy - 1.8, hx + 1.8, hy - 1.8, hx + 1.8, hy + 1.8, hx - 1.8, hy + 1.8], GLOVE, { shade: '#b898c4' })
}

export type BertPose = 'stand0' | 'stand1' | 'salute' | 'bow' | 'tell' | 'lunge' | 'struck0' | 'struck1'
/** Where the sword is held, from between his feet (turned to the right). */
export const HILT: Record<BertPose, readonly [number, number]> = {
  stand0: [10, -18], stand1: [10, -17], salute: [3, -24], bow: [17, -18], tell: [-9, -30], lunge: [21, -24], struck0: [12, -1], struck1: [12, -1],
}

export function cutBert(p: Plate, pose: BertPose) {
  if (pose === 'stand0' || pose === 'stand1') {
    const d = pose === 'stand1' ? 1 : 0
    coat(p, -31 + d, d)
    arm(p, -5.5, -29 + d, -9, -22 + d, -4, -19 + d)
    arm(p, 5.5, -29 + d, 8.5, -24 + d, 10, -18 + d)
    collar(p, 0, -30 + d)
    face(p, 0, -28 + d, 1)
  } else if (pose === 'salute') {
    coat(p, -32, 0)
    arm(p, -5.5, -30, -9.5, -24, -8, -18)
    collar(p, 0, -31)
    face(p, 0, -29, 1)
    // (The hilt at his chin; the blade is laid on after, straight up before the face.)
    arm(p, 5.5, -30, 9, -23, 2, -24)
  } else if (pose === 'bow') {
    // From the waist, one foot back: the tails go up behind, the free hand is laid on his heart.
    for (const m of [-1, 1]) p.poly([m * 3, -19, m * 7, -18, m * 14, -8, m * 13, -3, m * 8, -7, m * 4, -10], lining, { lit: '#ff8ae0', shade: '#2a0c28' })
    p.limb(-1.8, -15, -4.5, -3, 1.7, 1.3, '#241640', { lit: '#5a38b4' }); p.poly([-7, -3, -3, -3, -2.6, 0.6, -8.6, 0.6], '#120b20', { lit: '#8f86b8' })
    p.limb(1.8, -14, 3, -3, 1.7, 1.3, '#241640', { lit: '#5a38b4' }); p.poly([1.2, -3, 4.4, -3, 6, 0.6, 1.2, 0.6], '#120b20', { lit: '#8f86b8' })
    p.poly([-7, -20, -5, -29, -2, -32, 2, -32, 5, -29, 7, -20, 4, -13, -4, -13], cloth, COAT)
    p.line(0, -31, 0, -22, '#1c1040')
    arm(p, 6, -24, 12, -24, 17, -18)
    collar(p, 0, -17)
    face(p, 0, -9, 1)
    arm(p, -6, -23, -10, -16, -4, -11)
  } else if (pose === 'tell' || pose === 'lunge') {
    const go = pose === 'lunge'
    const [nx, sy] = go ? [10, -25] : [-3, -32]
    const hip: readonly [number, number] = go ? [0, -15] : [-2, -19]
    // Side on. The tails fly out behind him.
    p.poly(go ? [hip[0] + 2, hip[1] + 1, -4, -20, -17, -23, -28, -19, -16, -17, -25, -11, -10, -11, -2, -10] : [hip[0] + 3, hip[1] + 2, -5, -21, -11, -13, -16, -2, -10, -6, -8, -1, -2, -9], lining, { lit: '#ff8ae0', shade: '#2a0c28' })
    const back: readonly [number, number, number, number] = go ? [-10, -8, -19, -1] : [-6, -10, -9, -1]
    p.limb(hip[0], hip[1], back[0], back[1], 2, 1.6, '#241640', { lit: '#5a38b4' }); p.limb(back[0], back[1], back[2], back[3] - 1, 1.6, 1.3, '#241640', { lit: '#5a38b4' })
    p.poly([back[2] - 2, back[3] - 2, back[2] + 2, back[3] - 2, back[2] + 4, back[3] + 1.6, back[2] - 3, back[3] + 1.6], '#120b20', { lit: '#8f86b8' })
    const fore: readonly [number, number, number, number] = go ? [10, -11, 14, -1] : [4, -11, 6, -1]
    p.limb(hip[0] + 1, hip[1], fore[0], fore[1], 2.1, 1.7, '#2f1d56', { lit: '#7a58d0' }); p.limb(fore[0], fore[1], fore[2], fore[3] - 1, 1.7, 1.4, '#2f1d56', { lit: '#7a58d0' })
    p.poly([fore[2] - 2, -4, fore[2] + 2, -4, fore[2] + 7, 0.6, fore[2] - 2, 0.6], '#120b20', { lit: '#8f86b8' })
    // The arm behind, up in its arc as it is drawn in the books.
    if (go) arm(p, nx - 4, sy + 2, -3, sy + 1, -8, sy - 4)
    p.poly([nx - 5, sy, nx + 3, sy, hip[0] + 4, hip[1] + 1, hip[0] - 4, hip[1] + 1], cloth, COAT)
    p.poly([hip[0] - 4, hip[1] - 1, hip[0] + 4, hip[1] - 1, hip[0] + 5, hip[1] + 6, hip[0] - 6, hip[1] + 5], cloth, COAT)
    p.dot(hip[0] - 3, hip[1] - 1, '#ffd23f', 6, 1)
    collar(p, nx, sy + 1)
    face(p, nx + 1.5, sy + 3, 1, { a: go ? -0.16 : 0.1 })
    if (go) arm(p, nx + 2, sy + 2, nx + 6, sy + 2, 21, -24)
    else { arm(p, nx + 3, sy + 3, 6, -28, 12, -31); arm(p, nx - 3, sy + 3, -11, -25, -9, -30) }
  } else {
    // The mask has split; there was never anybody there, only the light it was held up to.
    const d = pose === 'struck1' ? 1 : 0
    coat(p, -30 + d, 4, 0)
    arm(p, -5.5, -28 + d, -11, -29 + d, -15, -34 + d * 2)
    arm(p, 5.5, -28 + d, 11, -27 + d, 15, -31 - d)
    collar(p, 0, -29 + d)
    p.disc(1, -35 + d, 5, 7.4, (x, y) => (Math.hypot(x - 1, (y + 35 - d) * 0.7) < 3.4 ? '#ffffff' : dither(x + 80, y + 80, 0.5) ? '#ffd23f' : '#fff1b0'), { lit: '#fff1b0', shade: '#ff8a3d' })
    for (const [x, y] of [[8, -43], [11, -38], [6, -47], [2, -49], [12, -33]] as const) p.dot(x + d, y - d, '#fff1b0', d ? 1 : 2, d ? 2 : 1)
    face(p, -1.5, -27 + d, 1, { half: true, a: -0.12 })
  }
}

/** Three ways a hung mask swings. */
export const SWING = [-0.13, 0.03, 0.16] as const
export type FacePose = 'hung' | 'lit' | 'bare' | 'bite0' | 'bite1' | 'pack'
/** `swing`: an index into `SWING`; `beat`: the loose tape under it. */
export function cutFace(p: Plate, pose: FacePose, swing: number, beat: number) {
  if (pose === 'pack') {
    for (const [x, y, a] of [[8, -4, 0.3], [5, -2, 0.18], [2, -1, 0.06]] as const) p.poly(turn(x, y, a), (px, py) => (dither(px + 90, py + 90, 0.4) ? '#5a4a80' : '#8f7ab0'), { lit: '#d8c4e8', shade: '#2a1858' })
    face(p, -2, 2, 1.9, { fold: true, a: -0.08 })
    return
  }
  const a = SWING[swing]!
  if (pose !== 'bare') {
    // No coat, no shoulders: what it is held together with, paid out and hanging.
    for (const [i, l] of [[0, 15], [1, 21], [2, 12], [3, 18], [4, 10]] as const) {
      const x0 = -6 + i * 3
      let was = x0
      for (let y = -6; y < l; y++) {
        const w = Math.sin(y / 3.4 + i * 2.1 + beat * 1.6) * (1 + y * 0.09) - a * y
        const x = Math.round(x0 + w)
        const flat = Math.sin(y / 3.4 + i * 2.1 + beat * 1.6 + 1.2) > -0.2
        p.dot(x - 1, y, INK, flat ? 5 : 3, 1)
        p.dot(x, y, y % 7 === 0 ? '#ffd2a0' : flat ? (i % 2 ? '#8a5a3c' : '#6a4030') : '#3a2418', flat ? 3 : 1, 1)
        was = x
      }
      p.dot(was, l, INK, 3, 1)
    }
  }
  face(p, 0, 0, pose === 'bite1' ? 2.05 : 1.9, { a, fold: true, lit: pose === 'lit', jaw: pose === 'bite0' ? 2.4 : pose === 'bite1' ? 6.4 : 0 })
}
const turn = (x: number, y: number, a: number): number[] => {
  const n = [4.6, -4, 5.4, -8, 5, -12, 3, -15.2, 0, -16, -3, -15.2, -5, -12, -5.4, -8, -4.6, -4, -2.4, -1, 0, 0, 2.4, -1]
  const [c, s] = [Math.cos(a) * 1.9, Math.sin(a) * 1.9]
  return n.map((_, i) => (i % 2 ? y + n[i]! * c + n[i - 1]! * s : x + n[i]! * c - n[i + 1]! * s))
}
