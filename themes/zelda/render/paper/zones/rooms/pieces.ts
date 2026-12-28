/**
 * What hangs on the walls indoors, in ink numbers (`../pw/cards.ts`): a lit window, a sign, a mast, foam, paper
 * lanterns, crystals, the prism; the Shrine's glass; the labs' machines. Each is one picture, cut out.
 */
import { glyphRows, textWidth } from '../../../../../base/pixel/font'
import { rnd } from '../../forestSheets'
import { Art, RAMP, tone } from '../pw/cards'
import { I } from '../pw/inks'

/** Words in the site's own letters, `big` px to a dot. */
export function write(a: Art, text: string, x: number, y: number, ink: number, big = 1): Art {
  for (const ch of text) {
    const rows = glyphRows(ch)
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') a.rect(x + i * big, y + j * big, big, big, ink) })
    x += (rows[0]!.length + 1) * big
  }
  return a
}

/** A window with the evening in it, 34 by 19: a few roofs, and somebody at home under one of them. */
export function pane(seed: number): Art {
  const a = new Art(34, 19)
  a.rect(0, 0, 34, 19, I.dark).rect(1, 1, 32, 17, I.kr3).rect(3, 3, 28, 12, I.dark)
  a.fill((x, y) => x > 4 && x < 30 && y > 4 && y < 14, (x, y) => tone([I.vi2, I.magL, I.or3, I.ambL], (y - 3) / 10, x | 0, y | 0))
  for (let i = 0, x = 4; x < 30; i++) {
    const w = 6 + Math.floor(rnd(i, 1, seed) * 4)
    const h = 2 + Math.floor(rnd(i, 2, seed) * 4)
    a.rect(x, 14 - h, Math.min(w, 30 - x), h, I.vi0)
    x += w
  }
  a.rect(7 + (seed % 9), 12, 2, 1, I.ambL)
  return a.rect(16, 4, 2, 10, I.kr2).rect(4, 8, 26, 1, I.kr2).rect(0, 16, 34, 3, I.dark).rect(0, 16, 34, 1, I.kr3).rect(1, 17, 32, 1, I.kr1)
}

/** The aquarium, 42 by 26: water, weed and three who live there, in a frame on a low stand. */
export function tank(): Art {
  const a = new Art(42, 26)
  a.rect(1, 0, 40, 22, I.vi1).rect(3, 22, 36, 4, I.kr1).rect(5, 23, 32, 1, I.kr2)
  a.rect(3, 2, 36, 18, I.dark).fill((x, y) => x > 4 && x < 38 && y > 3 && y < 19, (x, y) => tone([I.cyaD, I.mirU, I.vi0], (y - 3) / 19, x | 0, y | 0))
  a.rect(4, 4, 34, 1, I.cyaL).rect(4, 17, 34, 2, I.or1)
  for (let x = 5; x < 37; x += 3) a.set(x, 17, I.or2)
  for (const [x, h] of [[7, 8], [9, 5], [31, 9], [34, 6], [20, 4]] as const) for (let y = 0; y < h; y++) a.rect(x + ((y >> 1) & 1), 16 - y, 1, 1, y > h - 3 ? I.gn3 : I.gn2)
  const fish = ['b.bbb.', 'bbbbkb', 'b.bbb.']
  a.rows(12, 7, fish, { b: I.or3, k: I.dark }).rows(22, 11, fish, { b: I.magL, k: I.dark }, true).rows(27, 6, ['b.bb', 'bbkb'], { b: I.ambL, k: I.dark })
  a.rect(18, 5, 1, 1, I.whtL).rect(19, 7, 1, 1, I.whtL).rect(5, 6, 1, 5, I.whtL)
  return a.inked()
}

/** A sign of bent light on a board of its own. */
export function sign(text: string, ink: number, dim: number, big = 1): Art {
  const w = textWidth(text) * big + 12
  const h = 7 * big + 10
  const a = new Art(w, h)
  a.rect(0, 0, w, h, I.dark).rect(1, 1, w - 2, h - 2, I.vi0).rect(2, 2, w - 4, h - 4, dim).rect(3, 3, w - 6, h - 6, I.dark)
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) if ((x + y) % 2 === 0) a.set(x, y, I.vi0)
  write(a, text, 7, 6, dim, big)
  write(a, text, 6, 5, ink, big)
  return a.cut()
}

/** The radio's mast: a lattice, two rings of a signal, one red lamp. */
export function mast(): Art {
  const a = new Art(26, 30)
  for (const [r, c] of [[11, I.magL], [7, I.ambL]] as const) a.fill((x, y) => Math.abs(Math.hypot(x - 13, y - 9) - r) < 0.8 && Math.abs(x - 13) > Math.abs(y - 9) * 0.9, c)
  for (let y = 9; y < 30; y++) {
    const e = 1.5 + (y - 9) * 0.26
    a.rect(13 - e - 1, y, 2, 1, I.st4).rect(13 + e - 1, y, 2, 1, I.st3)
    const k = (y - 9) % 7
    if (k === 0) a.rect(13 - e, y, e * 2, 1, I.st4)
    else a.set(13 - e + (k / 7) * e * 2, y, I.st2).set(13 + e - (k / 7) * e * 2, y, I.st2)
  }
  return a.rect(12, 4, 2, 6, I.st4).disc(13, 4, 3, I.dark).disc(13, 4, 2.2, I.blink)
}

/** Foam for a room nobody is to hear: rows of pyramids, 64 by 14. */
export function foam(): Art {
  const a = new Art(64, 14)
  a.rect(0, 0, 64, 14, I.dark)
  for (let j = 0; j < 2; j++) for (let i = 0; i < 10; i++) a.fill((x, y) => x > 2 + i * 6 && x < 8 + i * 6 && y > 1 + j * 6 && y < 7 + j * 6, (x, y) => {
    const u = x - (5 + i * 6)
    const v = y - (4 + j * 6)
    return Math.abs(u) > Math.abs(v) ? (u < 0 ? I.vi2 : I.vi0) : v < 0 ? I.vi3 : I.vi1
  })
  return a.cut()
}

const LANTERNS = [[I.redL, I.redD, I.ambL], [I.ambL, I.ambD, I.whtL], [I.magL, I.redD, I.whtL], [I.cyaL, I.cyaD, I.whtL]] as const
/** Paper lanterns on a line between three posts, `w` px of it by 17. */
export function lanterns(w: number, n: number): Art {
  const a = new Art(w, 17)
  const sag = (x: number) => 1 + Math.sin((((x / w) * 2) % 1) * Math.PI) * 2.4
  for (let x = 0; x < w; x++) a.rect(x, sag(x), 1, 1, I.kr3)
  for (const x of [0, w / 2 - 1.5, w - 3]) a.rect(x, 0, 3, 17, I.dark).rect(x + 1, 0, 1, 17, I.kr2)
  for (let i = 0; i < n; i++) {
    const cx = Math.round(((i + 0.5) / n) * w)
    const [hot, dim, core] = LANTERNS[i % 4]!
    const cy = Math.round(sag(cx)) + 6
    a.disc(cx, cy, 6.6, I.dark, 5.4).disc(cx, cy, 5.6, dim, 4.4)
    a.over((x, y) => ((x - cx) / 5.6) ** 2 + ((y - cy) / 4.4) ** 2 < 1, (x, y) => (Math.floor(y - cy + 20) % 3 === 0 ? dim : Math.abs(x - cx) < 2.4 ? core : hot))
    a.rect(cx - 2, cy - 6, 4, 2, I.kr1).rect(cx - 2, cy + 4, 4, 2, I.kr1).rect(cx, cy + 6, 1, 2, I.or3)
  }
  return a
}

/** Crystals out of the rock: three shards, each with a lit side and a dark one. 24 by 24. */
export function crystals(seed: number, ink: readonly [hot: number, mid: number, low: number]): Art {
  const a = new Art(24, 24)
  const [hot, mid, low] = ink
  const shards = [[7, 13, -0.4, 3], [18, 12, 0.36, 3], [12.5, 21, 0.04, 4]] as const
  shards.forEach(([foot, tall, lean, half], i) => {
    const h = tall - Math.floor(rnd(i, 3, seed) * 4)
    const inside = (x: number, y: number, more: number) => { const up = 22 - y; return up > 0 && up < h + more && Math.abs(x - foot - up * lean) < half * Math.min(1, (h - up) / 5 + 0.15) + more }
    a.fill((x, y) => inside(x, y, 1), I.dark)
    a.fill((x, y) => inside(x, y, 0), (x, y) => {
      const u = x - foot - (22 - y) * lean
      return Math.abs(u + half * 0.2) < 0.6 ? I.whtL : u < -half * 0.2 ? hot : (Math.floor(x) + Math.floor(y)) % 2 && y < 15 ? mid : low
    })
  })
  // The stone they broke out of.
  a.poly([[1, 24], [3, 20], [8, 19], [13, 21], [18, 19], [22, 21], [23, 24]], (x, y) => tone([I.dark, I.vi0, I.vi1], 0.9 - (y - 19) / 6, x | 0, y | 0))
  return a.cut()
}

/** A drawing of the Prism, on an easel, 24 by 22: the light goes in white and comes out in five. */
export function prismPlan(): Art {
  const a = new Art(24, 22)
  a.line(5, 17, 4, 21, I.kr1, 2).line(18, 17, 19, 21, I.kr1, 2)
  a.rect(0, 0, 24, 18, I.dark).rect(1, 1, 22, 16, I.kr2).rect(2, 2, 20, 14, I.vi0).rect(2, 17, 20, 2, I.kr3)
  a.rows(3, 3, [
    '......w...........',
    '.....w.w.........r',
    '.....w.w.......rry',
    '....w...w....rryyg',
    '....w...w..rryyggg',
    '...w.....wryyggccc',
    'ww.w.....wyggccccm',
    '..w.......wgcccmmm',
    '..w.......w.cmmmm.',
    '.w.........w.mmm..',
    '.wwwwwwwwwww......',
  ], { w: I.whtL, r: I.redL, y: I.ambL, g: I.grnL, c: I.cyaL, m: I.magL })
  return a.cut()
}

/** What she dries: bundles on a line, 54 by 14. */
export function herbs(): Art {
  const a = new Art(54, 14)
  const line = (x: number) => 1 + Math.sin((x / 54) * Math.PI) * 1.6
  for (let x = 0; x < 54; x++) a.set(x, line(x), I.kr3)
  for (let i = 0; i < 5; i++) {
    const x = 5 + i * 11
    const y = line(x)
    const ramp = [RAMP.green, RAMP.violet, RAMP.green, RAMP.orange, RAMP.red][i]!
    a.rect(x - 1, y, 3, 2, I.rd2)
    for (let k = -2; k <= 2; k++) for (let q = 0; q < 10 - Math.abs(k) - (i % 2); q++) a.set(x + k * (0.5 + q * 0.16), y + 2 + q, tone(ramp, 0.35 + q * 0.05 + (k < 0 ? 0.25 : 0), x + k, q))
  }
  return a
}

// ---- The Shrine ----------------------------------------------------------------------------------------------------

const MOTIFS: Record<string, readonly string[]> = {
  note: ['...yyy', '...y.y', '...y..', '...y..', '.yyy..', '.yyy..'],
  prism: ['...w...', '..w.w..', '..w.w..', '.w...w.', '.w...w.', 'wwwwwww'],
  crown: ['y..y..y', 'y..y..y', 'yy.y.yy', 'yyyyyyy', 'yyyyyyy'],
  reel: ['.www.', 'w.w.w', 'www.w', 'w.w.w', '.www.'],
  sword: ['...w...', '...w...', '...w...', '...w...', '.yyyyy.', '...y...'],
}
export type Motif = keyof typeof MOTIFS

/** Leaded glass in a stone arch, 34 by 17, lit from behind: rays from a sign in the middle. */
export function glass(motif: Motif, tint: 'cyan' | 'rose' | 'amber' | 'green'): Art {
  const a = new Art(34, 17)
  const [hot, low] = { cyan: [I.cyaL, I.cyaD], rose: [I.magL, I.redD], amber: [I.ambL, I.ambD], green: [I.grnL, I.grnD] }[tint] as [number, number]
  const arch = (e: number) => (x: number, y: number) => x > e && x < 34 - e && y > e + Math.max(0, Math.abs(x - 17) - 9) * 0.7 && y < 17 - e
  a.fill(arch(0), I.dark).fill(arch(1), (x, y) => tone([I.vi1, I.vi2, I.vi3], 0.75 - y / 24, x | 0, y | 0)).fill(arch(3), I.dark)
  a.fill(arch(4), (x, y) => {
    const u = x - 17
    const v = (y - 9) * 1.5
    const t = ((Math.atan2(v, u) / Math.PI) * 5 + 10) % 1
    if (t < 0.16 && Math.hypot(u, v) > 6) return I.dark
    const leaf = Math.floor((Math.atan2(v, u) / Math.PI) * 5 + 10)
    return leaf % 2 ? tone([low, hot], 0.7 - Math.hypot(u, v) / 34, x | 0, y | 0) : tone([I.vi1, low], 0.75 - Math.hypot(u, v) / 40, x | 0, y | 0)
  })
  a.disc(17, 9, 6.4, I.dark, 5.4).disc(17, 9, 5.4, I.vi0, 4.4)
  const rows = MOTIFS[motif]!
  return a.rows(17 - Math.floor(rows[0]!.length / 2), 9 - Math.floor(rows.length / 2), rows, { y: I.ambL, w: I.whtL })
}

/** A window with nothing in it but static: the king's. `w` by 17. */
export function hissGlass(w: number, crowned: boolean): Art {
  const a = new Art(w, 17)
  a.rect(0, 0, w, 17, I.dark).rect(1, 1, w - 2, 15, I.vi2).rect(1, 1, w - 2, 1, I.vi3).rect(2, 2, w - 4, 13, I.dark)
  a.fill((x, y) => x > 3 && x < w - 3 && y > 3 && y < 14, (x, y) => I.hiss0 + ((Math.floor(rnd(x >> 1, y | 0, 77) * 8) + (y >> 1)) % 8))
  for (let x = 12; x < w - 8; x += 12) a.rect(x, 3, 1, 11, I.dark)
  if (crowned) {
    const c = w >> 1
    a.rect(c - 8, 3, 16, 11, I.dark).rows(c - 7, 4, ['y.....y.....y', 'yy...yyy...yy', 'yyy.yyyyy.yyy', 'yyyyyyyyyyyyy', 'yryyyyryyyyry', 'yyyyyyyyyyyyy'], { y: I.ambL, r: I.redL }).rect(c - 7, 11, 13, 1, I.ambD)
  }
  return a
}

// ---- The labs ------------------------------------------------------------------------------------------------------

const BAY = 60
/** The case all of the lab's machines are built into the wall in: 60 by 17, four modules. */
function bay(): Art {
  const a = new Art(BAY, 17)
  a.rect(0, 0, BAY, 17, I.dark)
  for (let i = 0; i < 4; i++) a.rect(1 + i * 14.6, 1, 14, 15, I.st2).rect(1 + i * 14.6, 1, 14, 1, I.st4).rect(1 + i * 14.6, 15, 14, 1, I.st1)
  return a
}

/** Tape going round, all night. */
export function reelBank(seed: number): Art {
  const a = bay()
  for (let i = 0; i < 4; i++) {
    const x = Math.round(1 + i * 14.6)
    if ((i + seed) % 4 === 3) {
      // A drawer of tapes with their names on.
      for (let j = 0; j < 4; j++) a.rect(x + 2, 3 + j * 3, 10, 2, [I.cr2, I.or2, I.cr1, I.rd2][(j + seed) % 4]!).rect(x + 3, 3 + j * 3, 4, 1, I.kr0)
      continue
    }
    a.rect(x + 1, 2, 12, 9, I.dark)
    for (const [cx, k] of [[x + 4, 0], [x + 10, 5]] as const) {
      a.disc(cx, 6, 3, I.tape3).disc(cx, 6, 1.6, I.cr2)
      for (let q = 0; q < 6; q++) { const t = (q / 6) * Math.PI * 2; a.set(cx + Math.cos(t) * 2.4 - 0.5, 6 + Math.sin(t) * 2.4 - 0.5, I.run0 + ((q * 2 + k + i) % 12)) }
    }
    a.rect(x + 4, 10, 6, 1, I.tape3)
    a.rect(x + 2, 12, 2, 1, (i + seed) % 2 ? I.grnL : I.ambL).rect(x + 5, 12, 2, 1, i === 1 ? I.blink : I.redD).rect(x + 9, 12, 3, 2, I.st0)
  }
  return a
}

/** Four tubes: a wave, a heartbeat of a machine, an empty room, two needles. */
export function scopes(seed: number): Art {
  const a = bay()
  const inks = [[I.grnL, I.grnD], [I.ambL, I.ambD], [I.cyaL, I.cyaD]] as const
  for (let i = 0; i < 4; i++) {
    const x = Math.round(1 + i * 14.6)
    const n = (i + seed) % 4
    const [hot, dim] = inks[(i + seed) % 3]!
    a.rect(x + 1, 2, 12, 10, I.dark).rect(x + 2, 3, 10, 8, I.st0)
    for (let y = 3; y < 11; y++) for (let u = 0; u < 10; u++) if ((u + y) % 2 === 0) a.set(x + 2 + u, y, n === 3 ? I.vuB : dim)
    if (n === 0) for (let u = 0; u < 10; u++) a.set(x + 2 + u, 7 + Math.sin(u * 0.8 + seed) * 2.6, hot)
    else if (n === 1) for (let u = 0; u < 5; u++) a.rect(x + 2 + u * 2, 10 - Math.floor(rnd(u, seed, 9) * 6), 1, 1 + Math.floor(rnd(u, seed, 9) * 6), hot)
    else if (n === 2) a.line(x + 2, 10, x + 5, 6, hot).line(x + 11, 10, x + 8, 6, hot).rect(x + 5, 4, 4, 3, I.dark).rect(x + 6, 5, 2, 2, hot)
    else { a.rect(x + 2, 3, 10, 8, I.vuB); for (let q = 0; q < 6; q++) { const t = Math.PI * (0.86 - q * 0.144); a.line(x + 7, 10, x + 7 + Math.cos(t) * 5, 10 - Math.sin(t) * 6, I.vu0 + q) } a.rect(x + 2, 10, 10, 1, I.dark) }
    a.rect(x + 2, 13, 1, 1, I.redL).rect(x + 5, 13, 2, 1, I.st4).rect(x + 9, 13, 2, 1, I.st4)
  }
  return a
}

/** A switchboard: rows of holes, cords from one to another, lamps over those that are calling. */
export function board(seed: number): Art {
  const a = bay()
  a.rect(1, 2, BAY - 2, 13, I.st1)
  for (let j = 0; j < 3; j++) for (let i = 0; i < 18; i++) {
    a.set(4 + i * 3, 4 + j * 4, I.dark)
    const k = rnd(i, j, seed)
    a.set(4 + i * 3, 3 + j * 4, k > 0.8 ? I.ambL : k > 0.7 ? I.grnL : k < 0.05 ? I.blink : I.st0)
  }
  for (let n = 0; n < 5; n++) {
    const x0 = 4 + Math.floor(rnd(n, 1, seed) * 16) * 3
    const x1 = 4 + Math.floor(rnd(n, 2, seed) * 16) * 3
    const y = 4 + (n % 3) * 4
    const c = [I.rd3, I.or3, I.cyaD, I.gn3, I.magL][n]!
    for (let q = 0; q <= 20; q++) a.set(x0 + ((x1 - x0) * q) / 20, Math.min(14, y + Math.sin((q / 20) * Math.PI) * (3 + n)), c)
  }
  return a
}

/** The same, on the other side: nothing on any tube but static. `w` by 17. */
export function deadBank(seed: number, w = BAY): Art {
  const a = new Art(w, 17)
  a.rect(0, 0, w, 17, I.dark)
  for (let i = 0; i * 14.6 < w - 13; i++) {
    const x = Math.round(1 + i * 14.6)
    a.rect(x, 1, 14, 15, I.vi1).rect(x, 1, 14, 1, I.vi3).rect(x + 1, 3, 12, 9, I.dark)
    a.fill((u, y) => u > x + 2 && u < x + 12 && y > 4 && y < 11, (u, y) => I.hiss0 + ((Math.floor(rnd(u | 0, y | 0, seed + i) * 8) + i) % 8))
    a.rect(x + 2, 13, 2, 1, i % 2 ? I.redD : I.blink).rect(x + 6, 13, 6, 1, I.vi0)
  }
  return a
}
