/**
 * New Year over the NIGHT MARKET, cut out of card (`../engine/newyear.ts` has its hours; a chunk of its own, asked for
 * once the KID has his bombs back and the hero is east of the town). A rocket leaves the line by the fountain, and what
 * it lets out is folded paper: a fan that comes round to a ring, a ring of darts, a waffle, a carrot, and a sun, which
 * sets. Each opens in three poses and comes down as scraps, and the scraps lie where they fell till the lamps are up.
 * The one of every midnight after is two sheets cut in petals, one on the other, and hardly ever the same two.
 *
 * It is painted over the world and under the hearts; the caller says where a place in the world is on the screen. On the
 * other side of the tape all of it is drawn in light, as everything there is. Five lights in nine seconds, never two in
 * the same second; with reduced motion nothing flies or flares, and the stars stand open one after the other.
 */
import type { GameState } from '../types'
import { FIVE, FOUNTAIN, ONE, yearLasts, type Rocket, type RocketShape } from '../engine/newyear'
import { INK, sheet, speck, type Canvas, type Plate } from './foes/cutout'
import type { FolkPic, G, NewYearFrame, NewYearPic } from './pics'
import { spriteRows } from './sheet'
import { PAL } from './sprites'
import type { Light } from './tiles'
import { drawText } from '../../base/pixel/font'

const { round, floor, min, max, sin, cos, abs, hypot, atan2, PI } = Math
const TAU = PI * 2
const CREAM = '#fff4de'
const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v))
/** The clock figures of paper keep. */
const on = (t: number) => floor(t * 12) / 12

/** A star's papers: lit, shaded, deep, and the ink of light it is drawn in on the other side. */
interface Papers { lit: string; body: string; deep: string; glow: string }
const PINK: Papers = { lit: '#ff7cc4', body: '#ff2fa0', deep: '#a8186e', glow: '#ff4fb8' }
const CYAN: Papers = { lit: '#9dfaff', body: '#2fd6f0', deep: '#1b72b4', glow: '#3ff0ff' }
const GOLD: Papers = { lit: '#ffe9a0', body: '#f4b140', deep: '#b0601c', glow: '#ffd23f' }
const SUN: Papers = { lit: '#ffe9a0', body: '#ff9a4a', deep: '#ff2fa0', glow: '#ff8a3d' }
const ORANGE: Papers = { lit: '#ffb060', body: '#ff8a3d', deep: '#b84a1e', glow: '#ff8a3d' }

/** Where each opens over the fountain (tiles, and how high), how large it is cut (px from its middle), its paper, and the peg it hangs from. */
interface Star { x: number; y: number; z: number; r: number; papers: Papers; peg: number }
const STARS: Record<Exclude<RocketShape, 'small'>, Star> = {
  ring: { x: 117.2, y: 9.6, z: 4.2, r: 30, papers: PINK, peg: 5.5 },
  rays: { x: 121, y: 9.6, z: 3.7, r: 32, papers: CYAN, peg: 10.5 },
  waffle: { x: 119, y: 9.6, z: 4.6, r: 31, papers: GOLD, peg: 15.5 },
  carrot: { x: 120.8, y: 9.8, z: 4.4, r: 16, papers: ORANGE, peg: 20.5 },
  sun: { x: 119, y: 9.2, z: 4.2, r: 22, papers: SUN, peg: 25.5 },
}
const NIGHTLY = [PINK, CYAN, GOLD]
/** What this midnight's is cut by: how long he has played. (Not by the minute: a day is twelve of them, and every star would be of the same paper.) */
const seedOf = (s: GameState) => floor((s.elapsed - (s.newYear?.t ?? 0)) / 97) + 1
const small = (s: GameState): Star => ({ x: 119, y: 9.8, z: 3.6, r: 16, papers: NIGHTLY[seedOf(s) % 3]!, peg: 15.5 })
const starOf = (shape: RocketShape, s: GameState): Star => (shape === 'small' ? small(s) : STARS[shape])

/** The washing line (its middle), and where the carrot comes down. */
const LINE = { x: 122.5, y: 13.5 } as const
const PLANTED = { x: 121.1, y: 13.86 } as const
/** The water: its sides, its far edge and its near one; and the row of it that is the sun's horizon. */
const POOL = { x: 117.12, w: 3.76, y: 9.35, foot: 12.8 } as const
const SEA = 11.2
/** Where the hearts of the waffle come to lie, if nobody stands there. */
const PLATES = [[116.2, 13.9], [117.7, 14.9], [118.9, 16.4], [121.6, 15.6], [123.3, 15], [116.1, 15.9], [123.1, 16.6], [120.5, 17.2]] as const

// ---- what is cut -------------------------------------------------------------------------------------------------
/** How far round from straight up (0 to a whole turn, clockwise), and how far out. */
const polar = (f: (r: number, a: number) => boolean) => (x: number, y: number) => f(hypot(x, y), (atan2(x, -y) + TAU) % TAU)
const angle = (x: number, y: number) => (atan2(x + 0.5, -y - 0.5) + TAU) % TAU
/** 0 at a fold, 1 between two. */
const tent = (q: number) => 1 - abs(2 * q - 1)

/** A strip of card folded to and fro, sixteen times, and brought round: `open` of the way. */
function fan(p: Plate, r: number, { lit, body, deep }: Papers, open: number) {
  const pleat = (a: number) => (a / TAU) * 16 % 1
  const within = (a: number) => min(a, TAU - a) <= PI * open + 0.01
  p.ply(polar((d, a) => within(a) && d < r * (0.86 + 0.14 * tent(pleat(a))) && d > r * (0.46 - 0.08 * tent(pleat(a)))),
    (x, y) => {
      const [d, a] = [hypot(x + 0.5, y + 0.5) / r, pleat(angle(x, y))]
      if (d > 0.6 && d < 0.69) return a < 0.5 ? CREAM : '#d8b8d8'
      return a < 0.5 ? (d > 0.8 ? lit : body) : deep
    }, { lit: CREAM, shade: deep })
}
/** Twelve darts, each folded down its middle, from `from` to `to`; and a sliver of the paper between every two. */
function darts(p: Plate, r: number, { lit, body, deep }: Papers, from: number, to: number, slivers: boolean) {
  const n = 12
  const off = (x: number, y: number) => { const q = ((angle(x, y) / TAU) * n + 0.5) % 1; return (q - 0.5) * (TAU / n) * hypot(x + 0.5, y + 0.5) }
  const mid = from + (to - from) * 0.62
  p.ply((x, y) => {
    const d = hypot(x, y) / r
    if (d < from || d > to) return false
    return abs(off(x - 0.5, y - 0.5)) < 0.12 * r * (d < mid ? (d - from) / (mid - from) : (to - d) / (to - mid)) + 0.4
  }, (x, y) => (off(x, y) < 0 ? (hypot(x, y) > r * 0.6 ? lit : body) : deep), { lit: CREAM, shade: deep })
  if (!slivers) return
  p.ply((x, y) => {
    const q = ((((atan2(x, -y) + TAU) % TAU) / TAU) * n) % 1
    const d = hypot(x, y)
    return abs(d - r * 0.86) + abs((q - 0.5) * (TAU / n) * d) < 2.6
  }, CREAM, { shade: lit })
}
/** One heart of the waffle, its point at the middle and `turn` round from straight up; grooves both ways. */
function heart(p: Plate, r: number, { lit, body, deep }: Papers, turn: number, at = { x: 0, y: 0 }) {
  const [s, c] = [sin(turn), cos(turn)]
  /** Across it, and out along it. */
  const own = (x: number, y: number) => [(x - at.x) * c + (y - at.y) * s, (x - at.x) * s - (y - at.y) * c] as const
  const q = 0.245 * r
  p.ply((x, y) => {
    const [u, v] = own(x, y)
    if (v < 0.07 * r) return false
    return hypot(abs(u) - 0.205 * r, v - 0.72 * r) < q || (v < 0.76 * r && abs(u) < ((v - 0.07 * r) / (0.69 * r)) * (0.205 * r + q))
  }, (x, y) => {
    const [u, v] = own(x + 0.5, y + 0.5)
    const [a, b] = [((u + v) * 0.7071 + 300) % 5, ((u - v) * 0.7071 + 300) % 5]
    if (a < 1.1 || b < 1.1) return deep
    return a < 2.2 && b > 3.6 ? lit : body
  }, { lit: CREAM, shade: '#7a3c14', ink: '#2a1420' })
}
/** The sun as the posters have it, in bands, with a ruff of rays round it, one long and one short, the longest `out`. */
function sunDisc(p: Plate, r: number, { lit, body, deep }: Papers, out: number) {
  const ray = (a: number) => { const q = (a / TAU) * 16; return { i: round(q) & 1, off: abs(q - round(q)) / 0.44 } }
  if (out > 0) p.ply(polar((d, a) => { const { i, off } = ray(a); return d > r - 1 && d < r - 1 + (i ? out * 0.55 : out) * (1 - off) }), (x, y) => (ray(angle(x, y)).i ? deep : body), { lit, shade: deep })
  p.ply((x, y) => hypot(x, y) < r, (_x, y) => {
    const k = (y + r) / (2 * r)
    if ([0.58, 0.7, 0.8, 0.9].some((q, i) => abs(k - q) < 0.012 + i * 0.008)) return '#3a1450'
    return k < 0.3 ? lit : k < 0.52 ? '#ffc45e' : k < 0.68 ? body : k < 0.84 ? '#ff5f6a' : deep
  }, { lit: CREAM })
}
/** A carrot, its point `turn` round from straight up. */
function carrot(p: Plate, { lit, body, deep }: Papers, turn: number) {
  const [s, c] = [sin(turn), cos(turn)]
  const own = (x: number, y: number) => [x * c + y * s, x * s - y * c] as const
  for (const [lean, l, ink] of [[-0.55, 11, '#2f7a3c'], [0.55, 11, '#2f7a3c'], [0, 13, '#5cc45c']] as const) {
    p.ply((x, y) => {
      const [u, v] = own(x, y)
      const down = -9 - v
      return down > 0 && down < l && abs(u - lean * down * 0.8) < 2.1 - abs(down - l * 0.55) * 0.18
    }, ink, { lit: '#a8f08a' })
  }
  p.ply((x, y) => {
    const [u, v] = own(x, y)
    return v > -11 && v < 14 && abs(u) < 5.6 * (1 - ((v + 11) / 26) ** 1.5) + 0.5
  }, (x, y) => {
    const [u, v] = own(x + 0.5, y + 0.5)
    if ((abs(v + 5) < 0.6 && u < 1) || (abs(v - 1) < 0.6 && u > -1.4) || (abs(v - 6) < 0.6 && u < 0.6)) return deep
    return u < -1 ? lit : u > 2 ? deep : body
  }, { lit: CREAM, shade: deep })
}
/** How far out a petal reaches between its two folds (`q`, 0 to 1): a point, a round one, one nicked at its tip. */
const PETALS: ReadonlyArray<(q: number) => number> = [
  q => tent(q) ** 1.3,
  q => sin(q * PI) ** 0.55,
  q => min(1, tent(q) * 2.2) - max(0, tent(q) - 0.7) * 1.1,
]
/** Every midnight's own: two sheets cut in petals, the upper one turned half a petal and in the next paper, and a cream middle. `loose`: they let go. */
function posy(p: Plate, r: number, seed: number, loose: boolean) {
  const pick = (k: number, n: number) => floor(speck(seed, k) * n)
  const n = [6, 8, 8, 10][pick(1, 4)]!
  const upper = NIGHTLY[(seed + 1 + pick(2, 2)) % 3]!
  const sheetOf = (R: number, turn: number, petal: (q: number) => number, { lit, body, deep }: Papers) => {
    const q = (a: number) => ((a / TAU) * n + turn) % 1
    p.ply(polar((d, a) => d < R * (0.42 + 0.58 * petal(q(a))) && (!loose || d > R * 0.55)),
      (x, y) => (q(angle(x, y)) < 0.5 ? (hypot(x, y) > R * 0.62 ? lit : body) : deep), { lit: CREAM, shade: deep })
  }
  sheetOf(r, 0.5, PETALS[pick(3, 3)]!, NIGHTLY[seed % 3]!)
  sheetOf(r * 0.62, 0, PETALS[pick(4, 3)]!, upper)
  if (!loose) p.ply((x, y) => hypot(x, y) < r * 0.17, CREAM, { shade: '#d8b8d8' })
}

/** The other side's: the same thing drawn in light. Its edge and its cream are the lines, and a lit face glows a little. */
function inLight(p: Plate, { lit, body, deep, glow }: Papers) {
  const was = p.px.slice()
  const { w, h } = p
  const paper = (x: number, y: number) => { const c = x < 0 || y < 0 || x >= w || y >= h ? null : was[y * w + x]; return c && c !== INK && c !== '#2a1420' ? c : null }
  const hex = (a: number) => glow + a.toString(16).padStart(2, '0')
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = paper(x, y)
    const edge = c && !(paper(x - 1, y) && paper(x + 1, y) && paper(x, y - 1) && paper(x, y + 1))
    p.px[y * w + x] = !c ? null : edge || c === CREAM || c === '#3a1450' ? glow : hex(c === lit ? 0x80 : c === body || c === '#ffc45e' ? 0x50 : c === deep ? 0x18 : 0x38)
  }
}
/** The star in one of its poses: 0 to 2 it opens, 3 it comes apart. */
function star(shape: RocketShape, o: Star, pose: number, b: boolean, seed: number): Canvas {
  const half = o.r + 13
  return sheet(`ny.${shape}.${pose}.${b ? 'b' : 'a'}${shape === 'small' ? `.${seed}` : ''}`, half * 2, half * 2, (p) => {
    const [r, c] = [o.r, o.papers]
    if (shape === 'ring') fan(p, [r * 0.62, r * 0.84, r, r][pose]!, c, [0.14, 0.58, 1, 1][pose]!)
    else if (shape === 'rays') darts(p, r, c, [0.06, 0.16, 0.3, 0.6][pose]!, [0.42, 0.74, 1, 1.06][pose]!, pose === 2)
    else if (shape === 'waffle') { for (const k of [[0], [4, 1, 0], [3, 2, 4, 1, 0], [3, 2, 4, 1, 0]][pose]!) { const a = (k * TAU) / 5; const d = pose === 3 ? 5 : 0; heart(p, r, c, a, { x: sin(a) * d, y: -cos(a) * d }) } }
    else if (shape === 'sun') sunDisc(p, [r * 0.5, r * 0.8, r, r][pose]!, c, [0, 7, 12, 12][pose]!)
    else if (shape === 'small') posy(p, [r * 0.45, r * 0.8, r, r][pose]!, seed, pose === 3)
    if (b) inLight(p, c)
  }, half, half)
}
const spin = (k: number, b: boolean) => sheet(`ny.carrot.${k & 7}.${b}`, 56, 56, (p) => { carrot(p, ORANGE, ((k & 7) / 8) * TAU); if (b) inLight(p, ORANGE) }, 28, 28)
/** One heart by itself, on its way down. */
const crumb = (k: number, b: boolean) => sheet(`ny.heart.${k}.${b}`, 26, 26, (p) => { heart(p, 22, GOLD, [0.35, 0, -0.35, 0][k]!, { x: 0, y: 11 }); if (b) inLight(p, GOLD) }, 13, 13)
/** While they hang there: a sheet at a time, when the browser has nothing else to do (where it says so), so that an old phone need not cut while they fly. */
const cutAhead = new Set<boolean>()
function ahead(b: boolean) {
  if (cutAhead.has(b) || typeof requestIdleCallback === 'undefined') return
  cutAhead.add(b)
  const jobs = FIVE.flatMap(({ shape }) => (shape === 'carrot' ? [0, 1, 3, 4].map(k => () => spin(k, b)) : [0, 1, 2, 3].map(k => () => star(shape, STARS[shape as keyof typeof STARS], k, b, 0))))
  const next = (d: IdleDeadline) => { if (d.timeRemaining() > 6) jobs.shift()!(); if (jobs.length) requestIdleCallback(next) }
  requestIdleCallback(next)
}
/** A scrap, four ways up, and as it lies. */
const SCRAPS = [['###', '##+', '#+.'], ['.##', '##+', '.+.'], ['#', '#', '+'], ['##.', '+##', '.+#'], ['.###.', '##++.']]
function scrap(k: number, lit: string, deep: string, b: boolean): Canvas {
  const inks: Record<string, string> = b ? { '#': lit, '+': `${lit}80` } : { '#': lit, '+': deep }
  return sheet(`ny.scrap.${k}.${lit}.${b}`, 5, 4, (p) => { SCRAPS[k]!.forEach((row, y) => [...row].forEach((ch, x) => { if (inks[ch]) p.set(x, y, inks[ch]!) })) })
}

// ---- the line, the rockets, the KID ------------------------------------------------------------------------------
/** What hangs on the line, by its columns (`rack` in `spritesBeach.ts`), in the order they are lit. */
const PEGS = [[3, 7], [8, 12], [13, 16], [17, 22], [23, 27]] as const
/** After it: one small rocket. */
const LAST = ['..k..', '.kwk.', 'kppPk', 'kwwWk', 'kppPk', 'kppPk', '.kkk.', '..n..', '..n..']
function line(gone: number, last: boolean): Canvas {
  return sheet(`ny.line.${gone}.${last}`, 32, 21, (p) => {
    const rows = spriteRows('rack_0')!
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (y >= 6 && PEGS.some(([a, z], i) => i < gone && x >= a && x <= z)) return
      if (PAL[ch]) p.set(x, y, PAL[ch]!)
    }))
    if (last) LAST.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) p.set(x + 13, y + 6, PAL[ch]!) }))
  })
}
const ROCKET = ['..k..', '.kwk.', 'krrRk', 'krrRk', 'kwwWk', 'krrRk', 'krrRk', 'krrRk', '.kkk.', '..n..', '..n..', '..n..', '..n..']
const FLIERS: Record<Exclude<RocketShape, 'carrot'>, string> = { ring: 'rR', rays: 'cC', waffle: 'yY', sun: 'pP', small: 'pP' }
const flier = (shape: Exclude<RocketShape, 'carrot'>, b: boolean) => sheet(`ny.up.${shape}.${b}`, 7, 15, (p) => {
  const [r, R] = [...FLIERS[shape]]
  ROCKET.forEach((row, y) => [...row].forEach((ch, x) => { const c = PAL[ch === 'r' ? r! : ch === 'R' ? R! : ch]; if (c) p.set(x + 1, y + 1, c) }))
  if (b) inLight(p, { ...(shape === 'small' ? PINK : STARS[shape].papers), lit: PAL[r!]!, body: PAL.w!, deep: PAL[R!]! })
})
/** Its leaves, and as much of it as the ground has left. */
const BED = ['..L...L..', '.lL.L.Ll.', '..lLlLl..', '...lLl...', '..kooik..', '.kkkkkkk.']
/** The KID from behind, and with his arms up. */
const BACK = [
  '................', '......kkkkkk....', '.....koooooYk...', '....kooooooYYk..', '....koooooooYk..', '....knnnnnnnnk..', '....knnnnnnnk...', '.....knnnnnk....',
  '....kkllllkk....', '...klLllllLlk...', '...ksLllllLsk...', '....kLLLLLLk....', '....kBBkkBBk....', '....kBBk.kBk....', '....kwwk.kwk....', '....kkkk.kkk....',
]
const CHEER = [
  '................', '...k..kkkkkk.k..', '..kskkoooooYksk.', '..kskooooooYYsk.', '..klkoooooooYlk.', '..klknnnnnnnnlk.', '...klnnnnnnnlk..', '....klnnnnnlk...',
  '....kkllllkk....', '....kLllllLk....', '....kLllllLk....', '....kLLLLLLk....', '....kBBkkBBk....', '....kBBk.kBk....', '....kwwk.kwk....', '....kkkk.kkk....',
]
const painted = (name: string, rows: readonly string[]) => sheet(`ny.${name}`, rows[0]!.length, rows.length, p => rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) p.set(x, y, PAL[ch]!) })))

/** How many have left the line. */
const lit = (s: GameState) => {
  const n = s.newYear
  return n?.full ? FIVE.filter(r => n.t >= r.up).length : s.flags['ny.done'] ? 5 : 0
}
const rack: FolkPic = {
  draw(g, x, feet, { s }) {
    const n = s.newYear
    const done = !!s.flags['ny.done']
    if (!n && !done) ahead(s.view === 'iso')
    g.drawImage(line(lit(s), done && !(n && n.t >= ONE[0]!.up)), round(x) - 16, round(feet) - 21)
    if (done) g.drawImage(painted('bed', BED), round(x + (PLANTED.x - LINE.x) * 16) - 4, round(feet) - 6)
  },
}
const kid: FolkPic = {
  draw(g, x, feet, k) {
    const n = k.s.newYear
    if (!n) { k.put(g, `kid_${k.f}`, x, feet, k.flip); return }
    // He jumps at each of them, and a while longer at the last.
    const last = [...(n.full ? FIVE : ONE)].reverse().find(r => n.t >= r.open)
    const since = last ? n.t - last.open : 9
    const cheers = since < (last === FIVE[4] ? 2.2 : 0.9) && !(last?.shape === 'carrot')
    const hop = cheers && !k.reduced ? round(abs(sin(on(since) * 9)) * 4) : 0
    const run = !cheers && n.full && n.t < FIVE[0]!.up && k.f
    g.drawImage(painted(cheers ? 'cheer' : 'back', cheers ? CHEER : BACK), round(x) - 8, round(feet) - 16 - hop - (run ? 1 : 0))
  },
}

// ---- the picture ---------------------------------------------------------------------------------------------------
type At = NewYearFrame['at']
/** The middle of a star on the screen: over the fountain, and all of it to be seen wherever he has walked to. */
function middle(f: NewYearFrame, o: Star) {
  const p = f.at(o.x, o.y, o.z)
  const r = o.r + (o === STARS.sun ? 9 : 5)
  const x = round(clamp(p.x, r, max(r, f.w - r)))
  // (On a narrow screen the hearts and the map take the corners: they hang lower there, and nearer the water.)
  const top = f.w > 260 ? 0 : f.top + (x + r > f.w - 60 ? 44 : 22)
  return { x, y: round(clamp(p.y, top + r, max(top + r, f.h * 0.62))) }
}
/** Which pose it has `t` after it opened: three on their way, one on its way out. */
const poseAt = (t: number, left: number) => (left < 0.17 ? 3 : t < 1 / 12 ? 0 : t < 2 / 12 ? 1 : 2)

/** A rocket on its way up, with what it leaves behind it. */
function climb(g: G, f: NewYearFrame, r: Rocket, o: Star, b: boolean) {
  const k = (f.n.t - r.up) / (r.open - r.up)
  const from = f.at(LINE.x + (o.peg - 16) / 16, LINE.y, 0.9)
  const to = middle(f, o)
  const bend = (to.x - from.x) * 0.35
  const way = (q: number) => { const e = 1 - (1 - q) ** 1.8; return { x: from.x + (to.x - from.x) * e * e + bend * (e - e * e), y: from.y + (to.y - from.y) * e } }
  const inks = b ? [o.papers.glow, o.papers.glow, `${o.papers.glow}90`, `${o.papers.glow}50`] : [CREAM, '#ffd23f', o.papers.body, o.papers.deep]
  for (let i = 20; i > 0; i--) {
    const q = k - i * 0.028
    if (q < 0) continue
    const p = way(q)
    const wide = i < 9 ? 2 : 1
    g.fillStyle = inks[min(3, floor(i / 5))]!
    // (Sparks that fall off it, each a little to one side and down.)
    const off = (speck(floor(q * 40), o.r) - 0.5) * i * 0.7
    if (i < 3 || (i + floor(f.time * 12)) % 3) g.fillRect(round(p.x + off), round(p.y + 7 + i * 0.5), wide, wide)
  }
  const p = way(k)
  // (What it lets out is cut on its way up, a pose at a time, so that no frame has all of it to cut.)
  if (r.shape !== 'carrot') star(r.shape, o, floor(k * 3.99), b, f.n.full ? 0 : seedOf(f.s))
  if (r.shape === 'carrot') { const c = spin(0, b); g.drawImage(c, round(p.x) - 28, round(p.y) - 22); return }
  g.drawImage(flier(r.shape, b), round(p.x) - 3, round(p.y) - 5)
}

/** The hearts' places, looked for once as they come loose, and kept. */
let plates: ReadonlyArray<readonly [number, number]> = []
const layPlates = (f: NewYearFrame) => { plates = PLATES.filter(([x, y]) => !f.folk.some(o => abs(o.at.x - x) < 1.3 && y - o.at.y > -0.9 && y - o.at.y < 1.5)).concat(PLATES) }

/** What a star comes down as: `n` scraps from its rim, each to a place of its own on the ground round the fountain. */
function scraps(g: G, f: NewYearFrame, r: Rocket, o: Star, b: boolean, lying: boolean, end: number) {
  const n = r.shape === 'small' ? 7 : r.shape === 'waffle' ? 5 : 16
  const t = f.n.t - r.gone + 0.12
  if (t < 0) { if (r.shape === 'waffle') plates = []; return }
  if (r.shape === 'waffle' && !plates.length) layPlates(f)
  const c = middle(f, o)
  for (let i = 0; i < n; i++) {
    const [a, u, v] = [((i + (r.shape === 'waffle' ? 0 : speck(i, 7) * 0.7)) / n) * TAU, speck(i, o.r), speck(o.r, i)]
    const down = 1.1 + u * 0.8
    const lies = t >= down
    if (lies !== lying) continue
    // (They go one by one when it is over.)
    if (f.n.t > end - 0.5 + u * 0.45) continue
    // (The heart that points right goes right.)
    const [lx, ly] = r.shape === 'waffle' ? plates[[2, 4, 3, 1, 0][i]!]! : [FOUNTAIN.x + (o.x - FOUNTAIN.x) * 0.8 + sin(a) * (2.2 + u * 2.6), 13.5 + v * 2.8]
    const to = f.at(lx, ly, 0)
    const k = clamp(t / down)
    const sway = lies ? 0 : sin(t * 5 + i) * 5 * min(1, k * 4) * (1 - k * 0.6)
    const x = round(c.x + sin(a) * o.r * (0.8 + min(1, k * 2.5) * 0.5) * (1 - k * k) + (to.x - c.x) * k * k + sway)
    const y = round(c.y - cos(a) * o.r * 0.8 * (1 - k) + (to.y - c.y) * k ** 1.7)
    if (r.shape === 'waffle') {
      const h = crumb(lies ? 1 : floor(t * 5 + i) & 3, b)
      if (!lies) { g.drawImage(h, x - 13, y - 13); continue }
      if (!b) { g.fillStyle = 'rgba(11,6,22,0.5)'; g.fillRect(x - 7, y + 4, 14, 2) }
      g.drawImage(h, x - 13, y - 10, 26, 18)
      continue
    }
    const s = scrap(lies ? 4 : floor(t * 7 + i) & 3, b ? o.papers.glow : [o.papers.lit, o.papers.body, CREAM][i % 3]!, o.papers.deep, b)
    if (lies && !b) { g.fillStyle = 'rgba(11,6,22,0.6)'; g.fillRect(x - 1, y + 1, 5, 1) }
    g.drawImage(s, x - 2, y - 1)
  }
}
/** Only the ground: everybody who stands on it is in front of what lies there. */
function ground(g: G, f: NewYearFrame) {
  g.beginPath()
  g.rect(0, 0, f.w, f.h)
  for (const o of f.folk) { g.rect(round(o.x) - 8, round(o.y) - 17, 16, 9); g.rect(round(o.x) - 6, round(o.y) - 8, 12, 9) }
  g.clip('evenodd')
}

/** A star on the water under it, in strokes. */
function onWater(g: G, at: At, c: number, color: string, wide: number, a: number, time: number, from: number = POOL.y) {
  g.fillStyle = color
  for (let v = max(from, POOL.y) + 0.12, i = 0; v < POOL.foot; v += 0.3, i++) {
    const [l, r] = [at(POOL.x, v, 0).x, at(POOL.x + POOL.w, v, 0).x]
    const p = at(clamp(c, POOL.x + 0.5, POOL.x + POOL.w - 0.5), v, 0)
    const half = wide * (1 - i * 0.05) * (0.45 + 0.55 * speck(i, floor(time * 4)))
    const x0 = max(l, p.x - half + (i % 2 ? 2 : -2))
    const x1 = min(r, p.x + half)
    g.globalAlpha = a * (i % 3 === 1 ? 0.55 : 1)
    if (x1 - x0 > 1) g.fillRect(round(x0), round(p.y), round(x1 - x0), 1)
  }
  g.globalAlpha = 1
}

/** It hangs a moment, and goes down in the fountain as if that were the sea. */
function sunset(g: G, f: NewYearFrame, r: Rocket, o: Star, b: boolean) {
  const t = f.n.t - r.open
  const hangs = 0.75
  const c = middle(f, o)
  // (He has walked off, and the water with it: it sets where it hangs, behind nothing.)
  const water = round(f.at(FOUNTAIN.x, SEA, 0).y)
  const sea = water > c.y + o.r + 9 ? water : c.y + o.r + 13
  const k = f.reduced ? 0 : clamp((on(t) - hangs) / (r.gone - r.open - hangs)) ** 1.15
  const y = f.reduced ? sea - 4 : round(c.y + (sea + o.r + 1 - c.y) * k)
  const x = round(c.x + (f.at(FOUNTAIN.x, SEA, 0).x - c.x) * min(1, k * 2))
  // (Its rays are folded in again as it touches the water.)
  const gap = sea - y - o.r
  const fold = f.reduced || gap > 9 ? 0 : gap > 4 ? 7 : 4
  const pic = fold ? sheet(`ny.sun.in${fold}.${b}`, 72, 72, (p) => { sunDisc(p, o.r, o.papers, fold); if (b) inLight(p, SUN) }, 36, 36) : star('sun', o, f.reduced ? 2 : poseAt(t, 9), b, 0)
  g.save()
  g.beginPath()
  g.rect(0, 0, f.w, sea)
  g.clip()
  g.drawImage(pic, x - pic.width / 2, y - pic.height / 2)
  g.restore()
  const low = y + o.r >= sea
  const chord = low ? Math.sqrt(max(0, o.r ** 2 - (sea - y) ** 2)) : o.r * 0.7
  if (low && chord > 0) { g.fillStyle = CREAM; g.fillRect(round(x - chord), sea, round(chord * 2), 1) }
  // (The last of a sun over water is green, to those who look for it.)
  if (chord > 0 && k > 0.95) { g.fillStyle = '#a8f08a'; g.fillRect(x - 3, sea - 1, 7, 2) }
  // (Where there is no water it brings its own: a few strokes of it, as on a poster.)
  if (chord > 0 && sea !== water && gap < 12) { g.fillStyle = k > 0.55 ? '#ff5f6a' : '#ffb060'; for (let i = 0; i < 4; i++) { const w = round(chord * (0.95 - i * 0.2)); g.fillRect(x - w + (i % 2 ? 2 : -1), sea + 3 + i * 3, w * 2, 1) } }
  if (chord > 0 && sea === water) onWater(g, f.at, FOUNTAIN.x, k > 0.55 ? '#ff5f6a' : '#ffb060', chord, low ? 0.9 : 0.6, f.time, SEA)
}

/** The fourth: up, *fut*, and down again, point first, into the flower bed. */
function dud(g: G, f: NewYearFrame, r: Rocket, o: Star, b: boolean) {
  const t = f.n.t - r.open
  const c = middle(f, o)
  const to = f.at(PLANTED.x, PLANTED.y, 0)
  const falls = r.gone - r.open
  if (!f.reduced && t < falls) {
    const k = clamp((t - 0.35) / (falls - 0.35))
    const turn = t < 0.25 ? 0 : t < 0.35 ? 1 : t < 0.45 ? 3 : 4
    const sway = k > 0 ? round(sin(t * 7) * 2) : 0
    g.drawImage(spin(turn, b), round(c.x + (to.x - c.x) * k) - 28 + sway, round(c.y + (to.y - 14 - c.y) * k * k) - 28)
  } else if (f.reduced && t < falls) g.drawImage(spin(4, b), c.x - 28, c.y - 28)
  else {
    // It has come down where it belongs. (From now on it is the line's to draw.)
    const p = painted('bed', BED)
    g.drawImage(p, round(to.x) - 4, round(to.y) - 6)
    const since = t - falls
    if (!f.reduced && since < 0.3) for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#8a5a44' : '#5a3448'; g.fillRect(round(to.x + (i - 2.5) * (2 + since * 22)), round(to.y - 1 - sin((since / 0.3) * PI) * (3 + (i * 5) % 4)), 2, 1) }
  }
  // What it said, and the breath it said it with.
  if (t > 0.75) return
  const q = min(2, floor(t * 12))
  g.fillStyle = b ? `${ORANGE.glow}90` : '#d8d0ea'
  for (const [x, y, s] of [[-9, 13, 3], [8, 14, 2], [-4, 17, 2], [12, 9, 1], [3, 18, 3]] as const) g.fillRect(round(c.x + x * (0.5 + q * 0.3)), round(c.y + y - q), s, s)
  drawText(g, 'FUT.', c.x + 44 > f.w ? c.x - 38 : c.x + 16, c.y - 14, b ? ORANGE.glow : CREAM, '#0b0616')
}

/** How much of the lamps is left: they go down by half while the five are up. */
function lamps(n: NonNullable<GameState['newYear']>): number {
  if (!n.full) return 1
  return 1 - 0.5 * min(clamp(n.t / 0.6), clamp((yearLasts(true) - n.t) / 0.6))
}

export const newYear: NewYearPic = {
  /** The lamps down, and a star's own light over the square while it is open. */
  light(lights, s, reduced) {
    const n = s.newYear!
    const k = lamps(n)
    for (const l of lights) if (hypot(l.x - FOUNTAIN.x, l.y - FOUNTAIN.y) < 16) l.a *= k
    for (const r of n.full ? FIVE : ONE) {
      if (r.shape === 'carrot' || n.t < r.open || n.t > r.gone) continue
      const o = starOf(r.shape, s)
      const [t, left] = [n.t - r.open, r.gone - n.t]
      const a = reduced ? 0.45 : min(clamp(t / 0.12), clamp(left / 0.5)) * (0.55 + 0.45 * clamp(1 - t / 0.7))
      const low = r.shape === 'sun' ? clamp((t - 0.75) / 1.85) : 0
      lights.push({ x: o.x, y: o.y + 1.2, z: o.z * 0.55 * (1 - low), r: (r.shape === 'small' ? 5 : 9) - low * 4, color: low > 0.5 ? '#ff5f6a' : o.papers.glow, a: a * (r.shape === 'small' ? 0.7 : 1.1) })
    }
  },
  paint(g, f) {
    const { n, s, reduced } = f
    const b = s.view === 'iso'
    const end = yearLasts(n.full)
    const list = n.full ? FIVE : ONE
    const seed = seedOf(s)
    const soft = g.imageSmoothingEnabled
    g.imageSmoothingEnabled = false
    const paper = reduced ? [] : list.filter(r => r.shape !== 'carrot' && r.shape !== 'sun')
    if (paper.some(r => n.t > r.gone)) { g.save(); ground(g, f); for (const r of paper) scraps(g, f, r, starOf(r.shape, s), b, true, end); g.restore() }
    for (const r of paper) scraps(g, f, r, starOf(r.shape, s), b, false, end)
    for (const r of list) {
      const o = starOf(r.shape, s)
      if (!reduced && n.t >= r.up && n.t < r.open) climb(g, f, r, o, b)
      if (n.t < r.open) continue
      if (r.shape === 'carrot') { dud(g, f, r, o, b); continue }
      if (n.t >= r.gone) continue
      if (r.shape === 'sun') { sunset(g, f, r, o, b); continue }
      const t = n.t - r.open
      const c = middle(f, o)
      onWater(g, f.at, o.x, o.papers.glow, o.r * 0.55, 0.55 * clamp((r.gone - n.t) / 0.3), f.time)
      const half = o.r + 13
      // (It sinks a little while it hangs.)
      g.drawImage(star(r.shape, o, reduced ? 2 : poseAt(t, r.gone - n.t), b, seed), c.x - half, c.y - half + (reduced ? 0 : floor(t * 3)))
    }
    g.imageSmoothingEnabled = soft
  },
  folk: { rack, kid },
}
