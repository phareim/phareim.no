/**
 * Two of the older bosses, cut from paper (`cutout.ts`): the CHROME KNIGHT of the Shrine and L.L.A.M.A. of the lab
 * upstairs. Each has a pose for what it is about to do and one for when it cannot do anything; what they do and when is
 * the engine's (`../../engine/enemies.ts`), and their rows (`knight_down_0`, `llama_down_0`) are their likeness, in the
 * book. How they go is in `falls.ts`, which takes the knight apart by the same plates. (0, 0) is between their feet.
 */
import type { Dir, Enemy } from '../../types'
import type { FoePic, G, PicKit } from '../pics'
import { dither, INK, sheet, STRUCK, turned, type Canvas, type Plate } from './cutout'

export type Way = 'down' | 'up' | 'side'
export const wayOf = (d: Dir): Way => (d === 'left' || d === 'right' ? 'side' : d)

const NEON = '#ff2fa0'
const GOLD = '#ffd23f'

// ---- THE CHROME KNIGHT ---------------------------------------------------------------------------------------------

export const KNIGHT_SHEET = { w: 64, h: 52, x: 32, y: 46 }
const STEEL = { lit: '#f2ecff', shade: '#5b5088' }
/** Polished: the sky in the upper half of a plate, a dark horizon, and the floor under it. `top` and `foot`: of the plate. */
const polish = (top: number, foot: number) => (x: number, y: number) => {
  const t = (y - top) / (foot - top)
  if (t < 0.42) return dither(x + 64, y + 64, 1.35 - t * 3) ? '#dcd3f8' : '#b4a9da'
  if (t < 0.56) return '#4a3f74'
  return dither(x + 64, y + 64, (t - 0.5) * 1.3) ? '#b4a9da' : '#8a7eb8'
}
const plain = (x: number, y: number) => (dither(x + 64, y + 64, 0.4) ? '#a59acd' : '#8a7eb8')

/** The helmet, its middle at (x, y). `glow`: 2 awake, 1 dazed, 0 nobody. */
export function helm(p: Plate, x: number, y: number, way: Way, glow: number, lean = 0) {
  const eye = glow === 2 ? NEON : glow ? '#8a2a64' : '#241a3c'
  // The plume, behind and over.
  if (way === 'side') for (const [i, q] of [[0, 0], [1, 1.6], [2, 3.4]] as const) p.limb(x + 0.5 - i, y - 6.5 - i * 0.2, x - 7 - i * 1.4 + lean, y - 7 + q * 1.8, 1.9, 1, i === 1 ? '#ff6cc0' : NEON, { shade: '#a01468' })
  else p.limb(x + lean * 0.4, y - 5.5, x + lean, y - 10.5, 2.6, 1.9, NEON, { lit: '#ff8ad0', shade: '#a01468' })
  if (way === 'side') {
    p.poly([x - 6, y + 6, x - 6.4, y - 1, x - 4, y - 5.6, x, y - 7, x + 4, y - 5.4, x + 6, y - 1.6, x + 8.4, y + 1.4, x + 4.6, y + 6], polish(y - 7, y + 7), STEEL)
    p.dot(x - 0.4, y - 1, INK, 7, 3)
    p.dot(x + 1, y, eye, 5)
    for (const i of [0, 2]) p.dot(x + 3 + i, y + 3, INK)
    p.dot(x - 3, y, '#f2ecff', 2, 2)
  } else {
    p.poly([x - 6.4, y - 1, x - 4.6, y - 5.6, x, y - 7.2, x + 4.6, y - 5.6, x + 6.4, y - 1, x + 5.8, y + 5, x + 2.4, y + 7, x - 2.4, y + 7, x - 5.8, y + 5], way === 'up' ? plain : polish(y - 7, y + 8), STEEL)
    if (way === 'down') {
      p.dot(x - 5, y - 1, INK, 10, 3)
      p.dot(x - 4, y, eye, 8)
      p.dot(x - 0.5, y - 1, '#b4a9da', 1, 8)
      for (const [i, j] of [[-3, 4], [2, 4], [-2, 6], [1, 6]] as const) p.dot(x + i, y + j - 0.5, INK)
    } else { p.dot(x - 0.5, y - 6, '#5b5088', 1, 11); p.dot(x - 5, y + 4, '#5b5088', 10) }
  }
}
/** The breastplate and the two cops over his shoulders, its middle at (x, y). */
export function breast(p: Plate, x: number, y: number, way: Way) {
  const w = way === 'side' ? 6 : 8.4
  p.poly([x - w, y - 5, x + w, y - 5, x + w - 1, y + 2, x + w - 3, y + 6, x - w + 3, y + 6, x - w + 1, y + 2], way === 'up' ? plain : polish(y - 5, y + 7), STEEL)
  if (way === 'up') p.dot(x - 0.5, y - 4, '#5b5088', 1, 9)
  for (const m of way === 'side' ? [0] : [-1, 1]) p.disc(x + m * (w + 0.6), y - 3.4, 3.6, 3, polish(y - 7, y), STEEL)
}
/** Belt and tassets, under it. */
export function tassets(p: Plate, x: number, y: number, way: Way) {
  const w = way === 'side' ? 5.4 : 7
  p.poly([x - w, y, x + w, y, x + w + 1, y + 5, x - w - 1, y + 5], plain, STEEL)
  if (way !== 'side') p.dot(x - 0.5, y + 2, INK, 1, 4)
  p.dot(x - w, y - 1, '#e08a1e', w * 2, 2)
  p.dot(x - w, y - 1, GOLD, w * 2)
  if (way === 'down') p.dot(x - 1.5, y - 2, GOLD, 3, 3)
}
/** One greave from the knee at (x, y) to a boot at (fx, fy). */
export function greave(p: Plate, x: number, y: number, fx: number, fy: number, way: Way) {
  p.limb(x, y, fx, fy - 3, 2.5, 2.2, plain, STEEL)
  p.disc(x, y + 1, 2.3, 2, '#dcd3f8', STEEL)
  p.poly(way === 'side' ? [fx - 3, fy - 3, fx + 2, fy - 3, fx + 5.4, fy, fx - 3, fy] : [fx - 3, fy - 3, fx + 3, fy - 3, fx + 3.4, fy, fx - 3.4, fy], '#6f649c', STEEL)
}
const arm = (p: Plate, ax: number, ay: number, bx: number, by: number) => { p.limb(ax, ay, bx, by, 2.2, 2, plain, STEEL); p.disc(bx, by, 2.5, 2.5, '#6f649c', STEEL) }
/** The shield, the sun on it: `k` how much of its width is seen. */
export function shield(p: Plate, x: number, y: number, k = 1) {
  const w = 7 * k
  const at = (s: number) => [x - w * s, y - 7.5 * s, x + w * s, y - 7.5 * s, x + w * s, y + 1, x + w * 0.62 * s, y + 5.6 * s, x, y + 8.6 * s, x - w * 0.62 * s, y + 5.6 * s, x - w * s, y + 1]
  p.poly(at(1), '#cfc4f2', STEEL)
  p.poly(at(0.74), (u, v) => (dither(u + 64, v + 64, 0.35 + (v - y) / 18) ? '#c21a7c' : NEON), { ink: '#7a1254' })
  p.disc(x, y - 1, 3.2 * k, 3.2, (_, v) => (v > y - 1 && (v & 1) ? NEON : GOLD), { ink: null })
}
/** The sword from its hilt at (x, y) along (dx, dy), `n` px of blade. */
export function sword(p: Plate, x: number, y: number, dx: number, dy: number, n = 19) {
  const l = Math.hypot(dx, dy)
  const [u, v] = [dx / l, dy / l]
  p.limb(x, y, x + u * n, y + v * n, 1.7, 0.5, (a, b) => ((a + 0.5 - x) * -v + (b + 0.5 - y) * u < 0 ? '#ffffff' : '#a59acd'))
  p.limb(x - v * 4.2, y + u * 4.2, x + v * 4.2, y - u * 4.2, 1, 1, GOLD, { shade: '#a85a14' })
  p.limb(x, y, x - u * 4, y - v * 4, 1, 1, '#5a2a4a')
  p.dot(x - u * 5, y - v * 5, NEON, 2, 2)
}

export type KnightPose = 'walk0' | 'walk1' | 'tell' | 'charge0' | 'charge1' | 'dazed'
export function cutKnight(p: Plate, way: Way, pose: KnightPose) {
  const step = pose.endsWith('1') ? 1 : 0
  const tell = pose === 'tell'
  const run = pose.startsWith('charge')
  const out = pose === 'dazed'
  const low = tell ? 3 : run ? 3 : out ? 4 : step
  const glow = out ? 1 : 2
  if (way === 'side') {
    // He goes to the right.
    const fwd = tell ? -2 : run ? 4 : out ? 2 : 0
    const [a, b] = tell ? [[-7, 0], [6, 0]] : run ? (step ? [[-9, -2], [7, 0]] : [[6, -3], [-5, 0]]) : out ? [[-5, 0], [6, 0]] : step ? [[-3, -1], [3, 0]] : [[-5, 0], [5, 0]]
    if (tell) sword(p, -9, -11, -1, 0.42)
    else if (!run && !out) sword(p, 3, -13, -0.5, -1)
    greave(p, fwd * 0.4 - 1, -9, b![0]!, b![1]!, way)
    greave(p, fwd * 0.4 + 1, -9, a![0]!, a![1]!, way)
    if (tell) arm(p, fwd - 1, -22 + low, -8, -12)
    tassets(p, fwd * 0.5, -14 + low * 0.6, way)
    breast(p, fwd, -20 + low, way)
    helm(p, fwd + (run ? 3 : out ? 4 : 1), -32 + low + (out ? 3 : 0), way, glow, run ? -4 : 0)
    if (run) { sword(p, 14, -15, 1, 0.08, 17); arm(p, fwd + 1, -21 + low, 12, -15) }
    if (out) { sword(p, 13, -13, 0.12, 1, 14); arm(p, fwd + 1, -20 + low, 12, -14) }
    shield(p, fwd + (tell ? 7 : run ? 5 : out ? -6 : 4), (out ? -9 : -16) + low * 0.6, tell ? 0.8 : 0.6)
    return
  }
  const m = way === 'up' ? -1 : 1
  const legs = run ? (step ? [[-4, -3], [4, 0]] : [[-4, 0], [4, -3]]) : tell || out ? [[-6, 0], [6, 0]] : step ? [[-4, 0], [4, -2]] : [[-4, -1], [4, 0]]
  if (way === 'up') {
    if (run) sword(p, 5, -24, 0.1, -1, 13)
    shield(p, -m * -8, -17 + low, 0.7)
  }
  if (tell) { sword(p, m * 13, -9, m, 0.42, 17); arm(p, m * 8, -22 + low, m * 12, -10) }
  for (const [i, k] of [-1, 1].entries()) greave(p, k * 3.6, -9, legs[i]![0]!, legs[i]![1]!, way)
  tassets(p, 0, -14 + low * 0.6, way)
  breast(p, 0, -20 + low, way)
  helm(p, out ? m * 2.4 : 0, -32 + low + (out ? 2 : 0), way, glow, out ? 4 : step ? 0.8 : -0.8)
  if (way === 'up') {
    if (!tell && !out) { arm(p, 9, -21 + low, 11, -13); if (!run) sword(p, 12, -12, 0.35, -1, 17) }
    if (out) { sword(p, -13, -13, 0, 1, 14); arm(p, -8, -20 + low, -12, -14) }
    return
  }
  if (out) { sword(p, 13, -13, 0, 1, 14); arm(p, 8, -20 + low, 12, -14); shield(p, -11, -8, 0.8); return }
  if (run) { arm(p, 8, -21 + low, 11, -13); sword(p, 11, -12, -0.24, 1, 13) } else if (!tell) { arm(p, 9, -21 + low, 11, -14); sword(p, 12, -13, 0.35, -1) }
  shield(p, tell ? -4 : run ? -2 : -7, -16 + low * 0.7, 1)
}

const knightSheet = (way: Way, pose: KnightPose) => sheet(`knight.${way}.${pose}`, KNIGHT_SHEET.w, KNIGHT_SHEET.h, p => cutKnight(p, way, pose), KNIGHT_SHEET.x, KNIGHT_SHEET.y)

// ---- What both share -----------------------------------------------------------------------------------------------

function put(g: G, name: string, c: Canvas, at: { x: number; y: number; w: number }, x: number, feet: number, flip: boolean, struck: boolean) {
  const from = turned(name, c, flip)
  const d = struck ? turned(flip ? `${name}|f` : name, from, false, STRUCK) : from
  g.drawImage(d, Math.round(x) - (flip ? at.w - at.x : at.x), Math.round(feet) - at.y)
}
/** The mark over one that is about to. */
function mark(g: G, x: number, top: number) {
  g.fillStyle = NEON
  g.fillRect(Math.round(x), Math.round(top), 2, 5)
  g.fillRect(Math.round(x), Math.round(top) + 6, 2, 2)
}
const stepOf = (e: Enemy, k: PicKit, fast: boolean) => (k.reduced ? 0 : Math.floor(k.time * (fast ? 11 : 5) + e.home.x) % 2)

const knightPose = (e: Enemy, k: PicKit | null): KnightPose => {
  const m = e.ai.mode
  return m === 'tell' ? 'tell' : m === 'charge' ? (k && stepOf(e, k, true) ? 'charge1' : 'charge0') : m === 'dazed' || e.stun > 0 ? 'dazed' : k && stepOf(e, k, false) ? 'walk1' : 'walk0'
}
/** As he was when the last blow fell. */
export function knightStruck(g: G, e: Enemy, x: number, feet: number) {
  const [way, pose] = [wayOf(e.dir), knightPose(e, null)]
  put(g, `knight.${way}.${pose}`, knightSheet(way, pose), KNIGHT_SHEET, x, feet, e.dir === 'left', true)
}
export const knight: FoePic = {
  tells: true,
  tall: 46,
  light: e => (e.ai.mode === 'dazed' ? null : { x: e.x, y: e.y - 0.6, r: 1.6, color: NEON, a: 0.5 }),
  draw(g, e, x, feet, k) {
    const way = wayOf(e.dir)
    const pose = knightPose(e, k)
    put(g, `knight.${way}.${pose}`, knightSheet(way, pose), KNIGHT_SHEET, x, feet, e.dir === 'left', k.flash)
    if (e.ai.tell > 0) mark(g, x, feet - 58)
  },
}

// ---- L.L.A.M.A. ----------------------------------------------------------------------------------------------------

export const LLAMA_SHEET = { w: 72, h: 58, x: 34, y: 52 }
const FUR = { lit: '#ffffff', shade: '#8f84bd' }
const HIDE = { lit: '#e2dbf8', shade: '#6f649c' }
/** Wool, curl by curl. */
const wool = (cx: number, cy: number, r: number) => (x: number, y: number) => {
  if ((x * 3 + y * 5 + 400) % 11 === 0 && (x + y) % 2) return '#a59acd'
  return dither(x + 64, y + 64, 0.85 - ((x - cx) * 0.4 + (y - cy)) / (r * 1.7)) ? '#ece6ff' : '#c4bae6'
}
/** An edge that is all curls. */
const curly = (cx: number, cy: number, rx: number, ry: number) => (x: number, y: number) => {
  const a = Math.atan2((y - cy) / ry, (x - cx) / rx)
  return Math.hypot((x - cx) / rx, (y - cy) / ry) < 0.93 + 0.11 * Math.abs(Math.sin(a * 5 + 0.6))
}
const fleece = (p: Plate, cx: number, cy: number, rx: number, ry: number) => p.ply(curly(cx, cy, rx, ry), wool(cx, cy, Math.max(rx, ry)), FUR)
const leg = (p: Plate, x: number, y: number, fx: number, fy: number, back = false) => {
  p.limb(x, y, fx, fy - 3, 2.4, 1.6, back ? '#8f84bd' : '#c4bae6', back ? { shade: '#6f649c' } : HIDE)
  p.poly([fx - 2, fy - 2.6, fx + 2.2, fy - 2.6, fx + 3, fy, fx - 2, fy], '#3a2f5c', { lit: '#5b5088' })
}
/** What it has round its neck: the cables it was fed with, and its badge. `left`: the sheet will be turned, and its letter is not to be. */
function ruff(p: Plate, x: number, y: number, w: number, badge: 0 | 1 | -1, lit = true, left = false) {
  for (const [i, c] of ['#22c4e0', NEON, GOLD, '#46c878', '#7a4fd0'].entries()) {
    const at = (i - 2) / 2.5
    p.limb(x + at * w, y - 2, x + at * w * 1.25 + 1, y + 2.6 + (i % 2) * 1.8, 1.25, 1, c)
  }
  p.limb(x - w, y - 2.4, x + w, y - 2.4, 1.1, 1.1, '#2b2145', { lit: '#5b5088' })
  if (!badge) return
  const bx = Math.round(x + badge * w * 0.2 - 3)
  p.poly([bx, y + 3, bx + 7, y + 3, bx + 7, y + 11, bx, y + 11], lit ? GOLD : '#6a5a68', lit ? { lit: '#fff2b0', shade: '#a85a14' } : { lit: '#8a7a88', shade: '#3a2f45' })
  p.dot(bx + (left ? 4 : 2), y + 5, INK, 1, 4)
  p.dot(bx + 2, y + 8, INK, 3)
}
const ear = (p: Plate, x: number, y: number, tx: number, ty: number) => { p.limb(x, y, tx, ty, 1.9, 0.9, '#d8cff4', FUR); p.line(x + (tx - x) * 0.3, y + (ty - y) * 0.3, x + (tx - x) * 0.7, y + (ty - y) * 0.7, '#ff8ad0') }

/** The head from the side, looking to the right; `look`: 1 awake, 2 chin up and its cheeks full, 0 dazed, 3 its eyes shut. */
function profile(p: Plate, x: number, y: number, look: 0 | 1 | 2 | 3, back: number) {
  ear(p, x - 3, y - 3, x - 6 - back, y - 9 + back)
  ear(p, x - 1, y - 3.4, x - 3 - back, y - 10 + back)
  const up = look === 2 ? -2.4 : look === 0 ? 2.4 : 0
  p.disc(x, y, 5, 4.4, wool(x, y, 5), FUR)
  p.limb(x + 3, y + 0.8 + up * 0.3, x + 7, y + 1.4 + up, look === 2 ? 3.4 : 2.8, look === 2 ? 3 : 2.3, '#e2dbf8', HIDE)
  // The split lip, and what it thinks of you.
  p.dot(x + 8, y + 1 + up, INK); p.dot(x + 6, y + 3 + up, '#5b5088', 3)
  p.dot(x + 7, y - 1 + up, '#5b5088')
  if (look === 0) { p.line(x - 1, y - 2, x + 2, y + 1, INK); p.line(x + 2, y - 2, x - 1, y + 1, INK) }
  else if (look === 3) { p.dot(x, y - 1, INK, 4); p.dot(x - 1, y - 2, INK) }
  else { p.dot(x, y - 2, '#7a3ad0', 4); p.dot(x, y - 1, INK, 4); p.dot(x + 2, y - 1, '#ffffff') }
  if (look === 2) p.dot(x + 4, y + 2 + up, '#ff8ad0', 3)
}
/** And from the front. */
function face(p: Plate, x: number, y: number, look: 0 | 1 | 2, out: number) {
  for (const m of [-1, 1]) ear(p, x + m * 3.4, y - 3, x + m * (5.4 + out), y - 9.6 + out)
  p.disc(x, y, 5.6, 5, wool(x, y, 5), FUR)
  p.disc(x, y + (look === 2 ? 0 : 2.6), look === 2 ? 4 : 3.4, 2.8, '#e2dbf8', HIDE)
  const my = Math.round(y + (look === 2 ? 0 : 3))
  p.dot(x - 0.5, my - 1, '#5b5088', 1, 3)
  if (look === 2) p.disc(x, y + 1, 1.8, 1.4, '#5a1438', { ink: INK })
  else { p.dot(x - 2.5, my + 1, '#5b5088', 2); p.dot(x + 1, my + 1, '#5b5088', 2) }
  for (const m of [-1, 1]) {
    const ex = Math.round(x + m * 3.4 - 1)
    if (look === 0) { p.line(ex - 1, y - 2, ex + 1, y, INK); p.line(ex + 1, y - 2, ex - 1, y, INK) }
    else { p.dot(ex - 0.6, y - 2, '#7a3ad0', 3); p.dot(ex - 0.6, y - 1, INK, 3); p.dot(ex + (m > 0 ? 0 : 1), y - 1, '#ffffff') }
  }
}

export type LlamaPose = 'walk0' | 'walk1' | 'aim' | 'rear' | 'charge0' | 'charge1' | 'dazed'
export function cutLlama(p: Plate, way: Way, pose: LlamaPose, left = false) {
  const one = pose.endsWith('1')
  const run = pose.startsWith('charge')
  if (way === 'side') {
    const rear = pose === 'rear'
    // Its body from haunch to chest; reared up, the chest is in the air.
    const [bx, by] = rear ? [-1, -19] : [0, -17]
    const lift = rear ? 9 : 0
    const feet = run ? (one ? [[-15, -2], [-11, 0], [11, -3], [15, -1]] : [[-5, -2], [-2, 0], [2, -2], [6, 0]]) : rear ? [[-10, 0], [-5, 0], [15, -17], [18, -12]] : one ? [[-10, -1], [-6, 0], [6, 0], [11, -1]] : [[-9, 0], [-7, -1], [7, -1], [10, 0]]
    for (const [i, [fx, fy]] of (feet as Array<[number, number]>).entries()) leg(p, i < 2 ? -8 : 8, i < 2 ? -10 : -11 - lift, fx, fy, i % 2 === 0)
    p.limb(-12, -21 + (rear ? 5 : 0), -15, -17 + (rear ? 5 : 0), 2.4, 1.8, '#d8cff4', FUR)
    if (rear) p.ply((x, y) => { const v = y + 0.55 * x; return curly(bx, by, 13, 7.4)(x * 1.1, v) }, wool(bx, by, 11), FUR)
    else fleece(p, bx, by, 13.4, 7.8)
    const [ax, ay] = [9, -20 - lift * 0.9]
    const [hx, hy] = pose === 'aim' ? [-2, -36] : run ? [21, -25] : pose === 'dazed' ? [19, -8] : rear ? [11, -43] : [14, -38 + (one ? 1 : 0)]
    const mid = pose === 'aim' ? [9, -31] : run ? [15, -24] : pose === 'dazed' ? [17, -19] : [ax + 3, (ay + hy) / 2]
    p.limb(ax, ay, mid[0]!, mid[1]!, 5, 3.8, wool(ax, ay, 9), FUR)
    p.limb(mid[0]!, mid[1]!, hx - (pose === 'aim' ? -1 : 1), hy + (pose === 'dazed' ? -1 : 2), 3.8, 3.2, wool(ax, ay - 8, 9), { ...FUR, ink: null })
    ruff(p, ax + 1.6, ay + 1, 5, 1, true, left)
    profile(p, hx, hy, pose === 'aim' ? 2 : pose === 'dazed' ? 0 : 1, run ? 4 : pose === 'aim' ? 2.4 : pose === 'dazed' ? -1 : 0)
    return
  }
  const down = way === 'down'
  const up = pose === 'rear' ? 3 : 0
  for (const m of [-1, 1]) leg(p, m * 5, -9, m * 5.4, (m > 0) === one && !run ? -1.4 : run && (m > 0) === one ? -3 : 0)
  const neck = (hx: number, hy: number) => p.limb(0, -20 - up, hx, hy + 3, 5, 3.8, wool(0, -26, 9), FUR)
  if (!down) {
    const [hx, hy] = pose === 'dazed' ? [2, -22] : run ? [0, -28] : pose === 'aim' ? [0, -33] : [0, -39 + (one ? 1 : 0) - up]
    for (const m of [-1, 1]) ear(p, hx + m * 3.4, hy - 3, hx + m * 5.6, hy - 9)
    p.disc(hx, hy, 5.6, 5, wool(hx, hy, 5), FUR)
    neck(hx, hy)
    ruff(p, 0, -21 - up, 6, 0)
    fleece(p, 0, -15 - up, 10.6, 9)
    p.limb(0, -19 - up, 0.6, -14 - up, 2.6, 2, '#e8e2fc', FUR)
    return
  }
  fleece(p, 0, -15 - up, 10.6, 9)
  if (pose === 'rear') for (const m of [-1, 1]) leg(p, m * 6, -19, m * 8, -9 + (m > 0 ? -2 : 0))
  if (pose === 'aim') {
    // Its neck laid back over its shoulders, all we see is the underside of a chin.
    neck(0, -33)
    ruff(p, 0, -20, 7, -1)
    face(p, 0, -36, 2, 3)
  } else if (run) { ruff(p, 0, -17, 7, 0); p.limb(0, -19, 0, -20, 5, 4, wool(0, -20, 6), FUR); face(p, one ? 0.6 : -0.6, -21, 1, 4) }
  else if (pose === 'dazed') { p.limb(0, -22, 1, -14, 5, 4, wool(0, -20, 6), FUR); ruff(p, 0, -21, 7, 0); face(p, 2, -11, 0, 3) }
  else { neck(0, -38 - up); ruff(p, 0, -20 - up, 7, -1); face(p, 0, -39 + (one ? 1 : 0) - up, 1, 0) }
}

const llamaName = (e: Enemy, pose: LlamaPose) => `llama.${e.dir}.${pose}`
const llamaSheet = (e: Enemy, pose: LlamaPose) => sheet(llamaName(e, pose), LLAMA_SHEET.w, LLAMA_SHEET.h, p => cutLlama(p, wayOf(e.dir), pose, e.dir === 'left'), LLAMA_SHEET.x, LLAMA_SHEET.y)

const llamaPose = (e: Enemy, k: PicKit | null): LlamaPose => {
  const m = e.ai.mode
  return m === 'aim' ? 'aim' : m === 'rear' ? 'rear' : m === 'charge' ? (k && stepOf(e, k, true) ? 'charge1' : 'charge0') : m === 'dazed' || e.stun > 0 ? 'dazed' : k && stepOf(e, k, false) ? 'walk1' : 'walk0'
}
export function llamaStruck(g: G, e: Enemy, x: number, feet: number) {
  const pose = llamaPose(e, null)
  put(g, llamaName(e, pose), llamaSheet(e, pose), LLAMA_SHEET, x, feet, e.dir === 'left', true)
}
/** Going down, from the side: 0 on its knees, 1 on its belly, 2 its neck on the way, 3 along the floor. `lit`: its badge. */
export function cutLlamaDown(p: Plate, i: 0 | 1 | 2 | 3, lit: boolean, left = false) {
  if (i === 0) {
    leg(p, -8, -10, -10, 0, true)
    leg(p, -7, -10, -6, 0)
    p.limb(8, -5, 13, -1.6, 2.4, 1.8, '#c4bae6', HIDE)
    p.limb(-12, -20, -15, -16, 2.4, 1.8, '#d8cff4', FUR)
    p.ply((x, y) => curly(0, -14, 13.4, 7.6)(x, y - 0.28 * x), wool(0, -14, 11), FUR)
  } else {
    p.limb(8, -2, 14, -1.6, 2, 1.8, '#c4bae6', HIDE)
    p.limb(-9, -2, -4, -1.4, 2, 1.8, '#8f84bd', HIDE)
    p.limb(-13, -9, -16, -4, 2.4, 1.8, '#d8cff4', FUR)
    fleece(p, 0, -8, 14, 7.6)
  }
  const [ax, ay] = i === 0 ? [9, -14] : [9, -10]
  const [hx, hy] = ([[15, -31], [15, -28], [21, -17], [25, -4]] as const)[i]!
  const [mx, my] = ([[13, -23], [13, -19], [17, -15], [17, -5]] as const)[i]!
  p.limb(ax, ay, mx, my, 5, 3.8, wool(ax, ay, 9), FUR)
  p.limb(mx, my, hx - 1, hy + (i < 2 ? 2 : 0), 3.8, 3.2, wool(ax, ay - 8, 9), { ...FUR, ink: null })
  ruff(p, ax + 1.6, ay + (i ? -1.4 : 1), 5, 1, lit, left)
  profile(p, hx, hy, i < 2 ? 1 : 3, i < 2 ? 2 : 3)
}
export const llama: FoePic = {
  tells: true,
  tall: 54,
  draw(g, e, x, feet, k) {
    const pose = llamaPose(e, k)
    put(g, llamaName(e, pose), llamaSheet(e, pose), LLAMA_SHEET, x, feet, e.dir === 'left', k.flash)
  },
}
