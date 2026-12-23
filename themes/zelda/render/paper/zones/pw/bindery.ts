/**
 * THE BINDERY's one room (14 × 11), twice over. Side A, the shop: a wall of spines and on it five hooks for five pages, the big
 * standing press, the one with the eagle, a sewing frame, Folio's table, the book on its stand, and proofs on a line. Side B,
 * the same spot forty years ago with no house on it: the crew's camp the night before. Nobody is in.
 *
 * Every piece is on one side only (`Cards` `side`): the house goes dot by dot as the tape turns, and the wood is there.
 */
import type * as THREE from 'three'
import { has } from '../../../../engine/index'
import type { ZoneBuildContext } from '../types'
import { rnd } from '../../forestSheets'
import { Art, type Cards, RAMP, tone } from './cards'
import { marbled } from './house'
import { I } from './inks'

const A = { side: 'A', bare: 0 } as const
const B = { side: 'B', bare: 0 } as const
/** Height of the back wall, and of the side walls at the back and at the front. */
const HIGH = 2.2
const LOW = 1.12
/** Along the back wall. */
const HOOKS = [3.5, 5.5, 7.5, 9.5, 11.5] as const

const CLOTH: ReadonlyArray<readonly number[]> = [RAMP.red, RAMP.violet, RAMP.green, RAMP.orange, RAMP.kraft, RAMP.cream]

/** A run of spines on a shelf: heights, bands, titles, and here and there one leaning on its neighbour. */
function spines(a: Art, x0: number, x1: number, foot: number, high: number, seed: number) {
  let x = x0
  let n = 0
  while (x < x1 - 2) {
    n++
    const r = (k: number) => rnd(n, k, seed)
    const w = Math.min(x1 - x, 3 + Math.floor(r(1) * 5))
    const h = high - 1 - Math.floor(r(2) * high * 0.34)
    const ramp = CLOTH[Math.floor(r(3) * CLOTH.length)]!
    if (r(4) < 0.07) { // A gap with one fallen flat in it.
      a.rect(x + 1, foot - 3, w + 5, 3, ramp[2]!).rect(x + 1, foot - 3, w + 5, 1, ramp[ramp.length - 1]!)
      x += w + 7
      continue
    }
    for (let i = 0; i < w; i++) for (let y = foot - h; y < foot; y++) a.set(x + i, y, tone(ramp, i === 0 ? 0.9 : i === w - 1 ? 0.08 : 0.68 - i * 0.09, x + i, y))
    a.rect(x, foot - h, w, 1, ramp[ramp.length - 1]!)
    if (w > 3) {
      if (r(5) < 0.6) a.rect(x + 1, foot - h + 3, w - 2, 1, I.or3).rect(x + 1, foot - 3, w - 2, 1, I.or3)
      if (r(6) < 0.5) a.rect(x + 1, foot - h + 5, w - 2, 3, r(7) < 0.5 ? I.cr2 : I.dark)
    }
    x += w + (r(8) < 0.12 ? 1 : 0)
  }
}

function backWall(): Art {
  const w = 12 * 16
  const a = new Art(w, 48)
  a.rect(0, 0, w, 48, I.dark)
  spines(a, 2, w - 2, 15, 13, 601)
  spines(a, 2, w - 2, 46, 14, 607)
  for (const y of [15, 46]) a.rect(0, y, w, 2, I.kr1).rect(0, y, w, 1, I.kr3)
  a.rect(0, 0, w, 2, I.kr2).rect(0, 1, w, 1, I.kr0)
  // The rail the hooks are in: cloth, and a number over each.
  a.rect(0, 17, w, 14, I.rd0).over((_, y) => y > 17 && y < 31, (x, y) => (Math.floor(x + y) % 4 === 0 ? I.rd1 : I.rd0)).rect(0, 30, w, 2, I.kr1).rect(0, 30, w, 1, I.kr3)
  for (const x of [0, 63, 127, w - 3]) a.rect(x, 0, 3, 48, I.kr1).rect(x, 0, 1, 48, I.kr3)
  HOOKS.forEach((hx) => {
    const x = Math.round((hx - 1) * 16)
    // A page's own shape in dust, where one hung; the hook.
    a.rect(x - 6, 20, 12, 11, I.kr0).rect(x - 5, 21, 10, 10, I.rd1)
    a.rect(x - 2, 17, 4, 2, I.or2).rect(x - 1, 19, 1, 3, I.or3).set(x, 22, I.or3).set(x + 1, 21, I.or3)
  })
  return a
}

/** One of the five, home again: torn once, in gold ink, corrected in pencil. */
function page(n: number): Art {
  const a = new Art(14, 19)
  a.poly([[1, 1], [10, 0], [13, 3], [13, 18], [2, 19], [0, 17]], I.cr2).over((x, y) => x > 9 && y < 4 - (13 - x) * 0.4 + 0.6, I.cr0)
  a.rect(3, 3, 4, 4, [I.rd2, I.vi2, I.gn2, I.or2, I.cyaD][n]!)
  for (let y = 4; y < 17; y += 2) a.rect(y < 8 ? 8 : 3, y, (y < 8 ? 3 : 8) - Math.floor(rnd(y, n, 611) * 3), 1, I.kr1)
  // (Somebody has been at it.)
  a.line(3, 10 + n % 3, 10, 9 + n % 4, I.st2).line(9, 13, 12, 11 + n % 2, I.st2)
  return a
}

function eagle(a: Art, x: number, y: number) {
  a.rows(x, y, [
    '....y..........y....',
    '.yy.yy...yy...yy.yy.',
    '..yyyyy.yyyy.yyyyy..',
    '.yyyoyyyykyyyyoyyyy.',
    '..yooyyyyyyyyyyooy..',
    '....ooyyyyyyyyoo....',
    '......ooyyyyoo......',
    '........oyyo........',
    '.......oo..oo.......',
  ], { y: I.or3, o: I.or2, k: I.dark })
}

/** The one with the eagle: for printing, and for frightening apprentices. */
function eaglePress(): Art[] {
  const back = new Art(34, 46)
  back.rect(4, 10, 6, 34, I.st1).rect(24, 10, 6, 34, I.st1).over(() => true, (x, y) => tone(RAMP.steel, x < 14 ? 0.8 - (x - 4) * 0.12 : 0.66 - (x - 24) * 0.12, x | 0, y | 0))
  back.poly([[2, 13], [17, 8], [32, 13], [32, 17], [2, 17]], (x, y) => tone(RAMP.steel, 0.85 - (y - 8) * 0.07, x | 0, y | 0)).rect(6, 14, 22, 1, I.or3)
  eagle(back, 7, 0)
  back.rect(0, 43, 34, 3, I.st1).rect(0, 43, 34, 1, I.st4).inked()
  const front = new Art(34, 22)
  // The screw, the platen, a sheet half out, and the bed.
  front.rect(14, 0, 6, 8, I.st3).over((x, y) => y < 8 && Math.floor(y + x * 0.4) % 2 === 0, I.st1).rect(7, 7, 20, 4, I.st2).rect(7, 7, 20, 1, I.st4)
  front.rect(9, 11, 16, 2, I.cr2).rect(4, 13, 26, 4, I.kr2).rect(4, 13, 26, 1, I.kr3).rect(6, 17, 4, 5, I.st1).rect(24, 17, 4, 5, I.st1)
  front.line(20, 4, 32, 9, I.st4, 2).disc(31, 9, 2.4, I.rd2)
  return [back, front.inked()]
}

/** The standing press: two posts, a screw as thick as a leg, and a year's work squeezed flat under it. */
function standingPress(): Art[] {
  const back = new Art(36, 48)
  back.rect(2, 6, 6, 42, I.kr1).rect(28, 6, 6, 42, I.kr1).over(() => true, (x, y) => tone(RAMP.kraft, (x < 14 ? 0.9 - (x - 2) * 0.12 : 0.7 - (x - 28) * 0.12) - (Math.floor(y) % 11 === 0 ? 0.3 : 0), x | 0, y | 0))
  back.rect(0, 8, 36, 7, I.kr2).over((x, y) => y > 8 && y < 15, (x, y) => tone(RAMP.kraft, 0.95 - (y - 8) * 0.1, x | 0, y | 0)).inked()
  const mid = new Art(36, 34)
  mid.rect(14, 0, 8, 14, I.st2).over((x, y) => x > 13 && x < 23 && y < 14, (x, y) => (Math.floor(y - x * 0.4 + 9) % 3 === 0 ? I.st0 : tone(RAMP.steel, 1 - (x - 14) * 0.09, x | 0, y | 0)))
  mid.rect(5, 13, 26, 4, I.kr3).rect(5, 16, 26, 1, I.kr0)
  // Books and boards by turns.
  const layers = [I.rd2, I.cr1, I.vi2, I.cr1, I.gn1, I.cr1, I.or1, I.cr1]
  layers.forEach((c, i) => { const y = 17 + i * 2; mid.rect(7 + (i % 3), y, 22 - (i % 2), 2, c).rect(7 + (i % 3), y, 1, 2, I.or3) })
  mid.rect(3, 32, 30, 2, I.kr0)
  // The wheel it is turned with, seen from under.
  const wheel = new Art(30, 13)
  wheel.ring(15, 6.5, 14.5, 3, I.st3, 6).over((_, y) => y < 6, I.st4).rect(2, 5.6, 26, 1.6, I.st2).line(8, 2, 22, 11, I.st2, 2).line(22, 2, 8, 11, I.st2, 2).disc(15, 6.5, 3.4, I.or2, 2.4)
  return [back, mid.cut(), wheel.cut()]
}

function sewing(): Art[] {
  const back = new Art(34, 34)
  // Two screws of wood, the bar between them, five cords drawn tight.
  for (const x of [2, 28]) back.rect(x, 1, 4, 31, I.kr2).over((px, py) => px > x && px < x + 4 && py < 20 && Math.floor(py + px * 0.5) % 2 === 0, I.kr0).rect(x - 1, 0, 6, 3, I.kr3)
  back.rect(0, 6, 34, 4, I.kr2).rect(0, 6, 34, 1, I.kr3).rect(0, 9, 34, 1, I.kr0)
  // (Too thin for a line of ink inside the edge.)
  back.cut()
  for (const x of [9, 13, 17, 21, 25]) back.rect(x, 9, 1, 23, I.cr1)
  const front = new Art(34, 14)
  // The book so far; the needle where he let go of it.
  for (let i = 0; i < 5; i++) front.rect(7 + (i % 2), 1 + i * 2, 20, 2, I.cr2).rect(7 + (i % 2), 2 + i * 2, 20, 1, I.cr0)
  for (const x of [9, 13, 17, 21, 25]) for (let i = 0; i < 5; i++) front.set(x, 1 + i * 2, I.rd2)
  front.line(27, 3, 31, 1, I.rd3).line(31, 1, 33, 5, I.st4).rect(0, 11, 34, 3, I.kr1).rect(0, 11, 34, 1, I.kr3)
  return [back, front.cut()]
}

/** A box: its top `y` high over (x0..x1, z0..z1), its front, and what the two look like. */
function box(cards: Cards, top: Art, front: Art, x0: number, x1: number, z0: number, z1: number, y0: number, y: number, o: typeof A | typeof B) {
  cards.quad(front, [x0, y, z1], [x0, y0, z1], [x1, y0, z1], [x1, y, z1], o)
  cards.quad(front, [x0, y, z0], [x0, y0, z0], [x0, y0, z1], [x0, y, z1], { ...o, tint: 0.6 })
  cards.quad(front, [x1, y, z1], [x1, y0, z1], [x1, y0, z0], [x1, y, z0], { ...o, tint: 0.6 })
  cards.quad(top, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], o)
}

const wood = (w: number, h: number, ramp: readonly number[] = RAMP.kraft, k = 0.66) => new Art(w, h).fill(() => true, (x, y) => tone(ramp, k + (rnd(Math.floor(x / 11), Math.floor(y / 6), 621) - 0.5) * 0.3 - (Math.floor(y) % 6 === 5 ? 0.3 : 0), x | 0, y | 0))

function table(): Art {
  const a = wood(52, 17, RAMP.kraft, 0.55)
  // The chronicle, open; what he has thrown out; ink, and the needles he is not wearing.
  a.poly([[14, 3], [25, 2], [26, 3], [27, 2], [38, 3], [40, 13], [27, 13], [26, 14], [25, 13], [12, 13]], I.cr2).line(26, 3, 26, 14, I.cr0)
  for (let y = 5; y < 12; y += 2) a.rect(15, y, 8, 1, I.kr1).rect(29, y, y > 8 ? 4 : 8, 1, I.kr1)
  a.line(33, 11, 40, 5, I.vi3, 2).line(31, 12, 33, 11, I.dark)
  a.disc(45, 5, 3, I.dark, 2.4).disc(45, 4.6, 1.6, I.vi1, 1)
  a.poly([[2, 9], [9, 8], [10, 14], [3, 15]], I.cr1).poly([[3, 7], [10, 7], [9, 13], [2, 12]], I.cr2)
  for (let y = 8; y < 12; y += 2) a.rect(4, y, 4, 1, I.rd2)
  for (const x of [44, 46, 48, 50]) a.line(x, 11, x - 1, 15, I.st4)
  return a.inked()
}

/** The book on its stand: an empty cover; five pages bound in; and with a sixth in pencil. */
function deed(state: 0 | 1 | 2): Art {
  const a = new Art(26, 19)
  a.poly([[0, 1], [12, 0], [13, 1], [14, 0], [26, 1], [26, 18], [14, 19], [13, 18], [12, 19], [0, 18]], (x, y) => tone(RAMP.red, 0.55 - Math.abs(x - 13) * 0.012, x | 0, y | 0))
  for (const [x, y] of [[1, 2], [22, 2], [1, 14], [22, 14]] as const) a.rect(x, y, 3, 3, I.or3)
  a.rect(12, 1, 2, 17, I.or2)
  if (state === 0) {
    // (Nothing in it but the lining.)
    a.rect(4, 4, 7, 11, I.rd0).rect(15, 4, 7, 11, I.rd0)
    return a
  }
  a.poly([[2, 3], [12, 2], [12, 16], [2, 16]], I.cr2).poly([[14, 2], [24, 3], [24, 16], [14, 16]], I.cr2).rect(12, 3, 1, 13, I.cr0)
  for (let y = 5; y < 15; y += 2) a.rect(4, y, 7 - (y % 4), 1, I.kr1).rect(16, y, 6, 1, I.kr1)
  a.rect(4, 4, 3, 4, I.rd2)
  // The margins are full of pencil.
  a.line(22, 4, 23, 14, I.st2).line(15, 12, 21, 10, I.st2)
  if (state === 2) { a.poly([[15, 1], [23, 0], [24, 13], [15, 14]], I.cr2); for (let y = 3; y < 12; y += 2) a.line(17, y + 1, 22 - (y % 3), y, I.st2) }
  return a
}

function basket(): Art {
  const a = new Art(20, 28)
  for (const [x, y, c, t] of [[4, 5, I.cr2, 0], [8, 1, I.cr1, 1], [12, 3, I.vi3, 2], [15, 7, I.cr2, 3]] as const) a.line(x, y, x + (x < 9 ? 2 : -2), 20, c, 3).disc(x, y, 2, c === I.cr2 ? I.cr0 : I.vi1, 1.4).set(x, y + 4 + t, I.rd2)
  a.poly([[1, 12], [19, 12], [17, 27], [3, 27]], (x, y) => ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? I.kr1 : I.kr2)).rect(0, 11, 20, 2, I.kr3)
  return a.inked()
}

/** The glue on its stove. It has been warm since the sun stuck. */
function stove(): Art {
  const a = new Art(20, 30)
  a.rect(2, 13, 16, 15, I.st1).over(() => true, (x, y) => tone(RAMP.steel, 0.6 - (x - 3) * 0.035, x | 0, y | 0)).rect(1, 12, 18, 2, I.st3).rect(3, 28, 3, 2, I.st0).rect(14, 28, 3, 2, I.st0)
  a.rect(5, 18, 10, 6, I.dark).rect(6, 19, 8, 4, I.redL).rect(7, 21, 6, 2, I.ambL).rect(8, 18, 1, 6, I.st0).rect(11, 18, 1, 6, I.st0)
  a.poly([[4, 4], [16, 4], [15, 12], [5, 12]], (x, y) => tone(RAMP.orange, 0.95 - (x - 4) * 0.07, x | 0, y | 0)).disc(10, 4, 6, I.or0, 1.8).disc(10, 4.2, 4.4, I.ambD, 1).line(12, 4, 16, 0, I.kr3, 2)
  return a.inked()
}

/** A small press on a pile of boards. */
function nipping(): Art {
  const a = new Art(34, 26)
  a.rect(9, 4, 16, 16, I.st1).rect(12, 8, 10, 8, 0).over(() => true, (x, y) => tone(RAMP.steel, 0.85 - (x - 9) * 0.03, x | 0, y | 0)).rect(15, 2, 4, 10, I.st3).rect(11, 11, 12, 2, I.st4)
  a.rect(6, 1, 22, 2, I.st3).disc(6, 2, 2, I.or3).disc(28, 2, 2, I.or3).rect(11, 13, 12, 3, I.gn2).rect(11, 14, 12, 1, I.cr2)
  for (let i = 0; i < 3; i++) a.rect(1 + i, 20 + i * 2, 31 - i, 2, [I.kr3, I.kr2, I.kr1][i]!)
  return a.inked()
}

function shop(ctx: ZoneBuildContext, cards: Cards) {
  // ---- The house is a book: its cover under everything, and the walls are its pages.
  const w = ctx.cols
  const h = ctx.rows
  const cover = marbled(272, 208)
  cover.over((x, y) => x < 5 || x > 267 || y < 5 || y > 203, I.rd1).over((x, y) => (x > 5 && x < 7) || (x > 265 && x < 267) || (y > 5 && y < 7) || (y > 201 && y < 203), I.or3)
  cards.quad(cover, [-1.5, -0.12, -1.3], [-1.5, -0.12, h + 0.7], [w + 1.5, -0.12, h + 0.7], [w + 1.5, -0.12, -1.3], A)
  const leaves = (len: number, d: number) => new Art(len, d).fill(() => true, (x, y) => (Math.floor(y) % 3 === 0 ? I.cr0 : (Math.floor(x * 0.23) + Math.floor(y / 3) * 5) % 13 === 0 ? I.cr1 : I.cr2))
  cards.quad(backWall(), [1, HIGH, 1], [1, 0, 1], [w - 1, 0, 1], [w - 1, HIGH, 1], A)
  cards.quad(leaves(224, 16), [0, HIGH, 0], [0, HIGH, 1.02], [w, HIGH, 1.02], [w, HIGH, 0], A)
  // The sides: panels, a window to the right where the held evening comes in, tools to the left.
  const panel = (right: boolean) => {
    const a = new Art(160, 34)
    a.rect(0, 0, 160, 34, I.kr0).over(() => true, (x, y) => (Math.floor(x) % 10 === 0 ? I.dark : tone([I.rd0, I.kr0, I.kr1], 0.55 - y / 70, x | 0, y | 0))).rect(0, 26, 160, 2, I.kr1).rect(0, 26, 160, 1, I.kr3)
    if (right) for (const x of [36, 96]) { a.rect(x, 3, 28, 20, I.kr2).rect(x + 2, 5, 24, 16, I.ambL).rect(x + 2, 5, 24, 5, I.magL).rect(x + 2, 9, 24, 2, I.or3).rect(x + 13, 5, 2, 16, I.kr1).rect(x + 2, 12, 24, 1, I.kr1) }
    else {
      a.rect(24, 5, 112, 2, I.kr3)
      for (let i = 0; i < 9; i++) { const x = 30 + i * 12; a.rect(x, 7, 2, 6, I.kr2).rect(x - 1, 13, 4, 5 + (i % 3) * 2, i % 3 === 1 ? I.or2 : I.st3).set(x, 13, I.st4) }
    }
    return a
  }
  const z0 = 1
  const z1 = h - 1
  cards.quad(panel(false), [1, LOW + 0.5, z1], [1, 0, z1], [1, 0, z0], [1, HIGH, z0], A)
  cards.quad(panel(true), [w - 1, HIGH, z0], [w - 1, 0, z0], [w - 1, 0, z1], [w - 1, LOW + 0.5, z1], A)
  const edge = new Art(16, 176).fill(() => true, (x) => (Math.floor(x) % 3 === 0 ? I.cr0 : I.cr2))
  cards.quad(edge, [0, HIGH, 0], [0, LOW + 0.5, h], [1.02, LOW + 0.5, h], [1.02, HIGH, 0], A)
  cards.quad(edge, [w - 1.02, HIGH, 0], [w - 1.02, LOW + 0.5, h], [w, LOW + 0.5, h], [w, HIGH, 0], A)
  // Their near ends, and the sill with the way out in it.
  const end = leaves(16, 26)
  for (const x of [0, w - 1]) cards.quad(end, [x, LOW + 0.5, h], [x, -0.1, h], [x + 1, -0.1, h], [x + 1, LOW + 0.5, h], A)
  const door = ctx.state.map.tiles.indexOf('D', (h - 1) * w) % w
  for (const [a, b] of [[1, door], [door + 1, w - 1]] as const) {
    const n = Math.round((b - a) * 16)
    cards.quad(leaves(n, 16), [a, 0.2, h - 1], [a, 0.2, h], [b, 0.2, h], [b, 0.2, h - 1], A)
    cards.quad(leaves(n, 6), [a, 0.2, h], [a, -0.1, h], [b, -0.1, h], [b, 0.2, h], A)
  }

  // ---- Along the back.
  const [post, screw, wheel] = standingPress()
  cards.stand(post!, { x: 1.95, z: 2.55, thick: 2, ...A })
  cards.stand(screw!, { x: 1.95, z: 2.82, thick: 1, ...A })
  cards.quad(wheel!, [0.95, 2.36, 2.1], [0.95, 2.2, 3.0], [2.95, 2.2, 3.0], [2.95, 2.36, 2.1], A)
  const [iron, bed] = eaglePress()
  cards.stand(iron!, { x: 12.05, z: 2.55, thick: 2, ...A })
  cards.stand(bed!, { x: 12.05, z: 2.85, thick: 1, ...A })
  // The line from the one to the other, and on it proofs nobody has read.
  const line = new Art(176, 14)
  for (let x = 0; x < 176; x++) line.set(x, 1 + Math.sin((x / 176) * Math.PI) * 4, I.kr3)
  for (const [i, x] of [30, 43, 68, 81, 98, 122, 138, 152].entries()) {
    const y = 1 + Math.sin((x / 176) * Math.PI) * 4
    line.rect(x, y, 9, 8, i % 3 === 1 ? I.cr1 : I.cr2).rect(x + 1, y + 2, 7, 1, I.kr1).rect(x + 1, y + 4, 5, 1, I.kr1).rect(x + 1, y - 1, 1, 2, I.rd2).rect(x + 7, y - 1, 1, 2, I.rd2)
  }
  cards.quad(line, [1.6, 2.62, 1.5], [1.6, 1.8, 1.55], [12.4, 1.8, 1.55], [12.4, 2.62, 1.5], { ...A, sway: 0.03, swayFoot: 0.05 })
  HOOKS.forEach((x, i) => {
    const p = page(i)
    for (const k of [1, 0]) cards.quad(p, [x - 0.48, 1.36, 1.1 - k * 0.04], [x - 0.48, 0.34, 1.2 - k * 0.04], [x + 0.48, 0.34, 1.2 - k * 0.04], [x + 0.48, 1.36, 1.1 - k * 0.04], { ...A, tint: k ? 0.4 : 1, chunk: `page${i}`, swayFoot: 0.03, phase: i * 0.3 })
  })

  // ---- On the floor.
  box(cards, table(), wood(52, 12, RAMP.kraft, 0.4).inked(), 2.92, 6.08, 3.98, 5, 0, 0.7, A)
  const lamp = new Art(14, 22)
  lamp.poly([[4, 1], [10, 1], [13, 9], [1, 9]], (x, y) => tone([I.gn1, I.gn2, I.gn3], 1 - y / 12, x | 0, y | 0)).rect(2, 9, 10, 1, I.ambL).rect(4, 10, 6, 1, I.whtL).rect(6, 11, 2, 8, I.or2).rect(3, 19, 8, 2, I.or3).cut()
  cards.stand(lamp, { x: 5.72, z: 4.3, y: 0.7, thick: 1, ...A })
  const stand = new Art(22, 14)
  stand.poly([[8, 0], [14, 0], [13, 9], [19, 13], [3, 13], [9, 9]], (x, y) => tone(RAMP.kraft, 0.8 - (x - 8) * 0.06, x | 0, y | 0)).cut()
  cards.stand(stand, { x: 10.5, z: 4.75, thick: 1, ...A })
  for (const n of [0, 1, 2] as const) {
    const b = deed(n)
    for (const k of [2, 1, 0]) cards.quad(b, [9.72, 1.28 - k * 0.05, 4.1], [9.72, 0.78 - k * 0.05, 4.95], [11.28, 0.78 - k * 0.05, 4.95], [11.28, 1.28 - k * 0.05, 4.1], { ...A, tint: k ? 0.5 : 1, chunk: `deed${n}` })
  }
  cards.stand(basket(), { x: 1.56, z: 6.8, thick: 1, ...A })
  cards.stand(stove(), { x: 12.45, z: 6.8, thick: 1, ...A })
  box(cards, wood(34, 16).inked(), wood(34, 8, RAMP.kraft, 0.36).inked(), 0.98, 3.02, 8.05, 8.98, 0, 0.4, A)
  cards.stand(nipping(), { x: 2, z: 8.75, y: 0.4, thick: 1, ...A })
  box(cards, wood(34, 16).inked(), wood(34, 8, RAMP.kraft, 0.36).inked(), 10.98, 13.02, 8.05, 8.98, 0, 0.4, A)
  const [frame, book] = sewing()
  cards.stand(frame!, { x: 12, z: 8.5, y: 0.4, thick: 1, ...A })
  cards.stand(book!, { x: 12, z: 8.78, y: 0.4, thick: 1, ...A })
}

// ---- Side B --------------------------------------------------------------------------------------------------------

/** Trees as the wood has them then: a shape cut out of the night, with its edge lit. */
function pine(seed: number, w: number, h: number): Art {
  const a = new Art(w, h)
  const tiers = 4 + (seed % 2)
  a.rect(w / 2 - 2, h - 7, 4, 7, I.kr0)
  for (let t = tiers - 1; t >= 0; t--) {
    const y0 = (t * (h - 12)) / tiers
    const y1 = y0 + (h - 12) / tiers + 7
    const half = 5 + ((t + 1) / tiers) * (w / 2 - 6)
    a.fill((x, y) => { const k = (y - y0) / (y1 - y0); return k > 0 && k < 1 && Math.abs(x - w / 2) < half * k - ((Math.floor(x / 3) + t) % 2 && k > 0.86 ? 2 : 0) }, (x, y) => ((Math.floor(x + y * 0.6) + seed) % 7 === 0 ? I.vi1 : y > y1 - 3 ? I.vi0 : I.g1d))
  }
  return a.cut()
}
function round(seed: number, w: number, h: number): Art {
  const a = new Art(w, h)
  a.rect(w / 2 - 3, h * 0.6, 6, h * 0.4, I.kr0)
  const lobes = [[0.5, 0.3, 0.3], [0.27, 0.42, 0.25], [0.74, 0.44, 0.24], [0.5, 0.52, 0.32]] as const
  a.fill((x, y) => lobes.some(([u, v, r]) => Math.hypot(x / w - u, ((y / h - v) * h) / w) < r), (x, y) => ((Math.floor(x * 0.8 + Math.sin(y * 0.5 + seed) * 2) + Math.floor(y)) % 6 === 0 ? I.vi2 : I.vi0))
  return a.cut(seed % 2 ? I.vi3 : I.cut)
}

/** The plan: a crate for a table, a map, Alma's sword across it, five mugs, and Bo's keys. */
function plan(): Art {
  const a = new Art(42, 30)
  a.fill(() => true, (x, y) => (Math.floor(y) % 8 === 0 ? I.dark : Math.floor(y) % 8 === 1 ? I.kr3 : tone(RAMP.kraft, 0.5 + (rnd(Math.floor(y / 8), Math.floor(x / 19), 641) - 0.5) * 0.4, x | 0, y | 0)))
  a.poly([[5, 4], [35, 2], [38, 25], [8, 27]], (x, y) => tone([I.cyaD, I.vuB], 0.55, x | 0, y | 0)).poly([[5, 4], [11, 3.6], [9, 9]], I.cyaD)
  // On it: the tape road, two reels, the heads in red, and a line through step two.
  a.ring(14, 12, 4.4, 1.4, I.vi0).ring(29, 11, 4.4, 1.4, I.vi0).line(14, 16, 17, 22, I.vi0).line(29, 15, 28, 21, I.vi0).line(9, 22, 35, 20, I.vi0)
  for (const x of [18, 22, 26]) a.rect(x, 18, 2, 3, I.redD)
  a.line(33, 6, 23, 17, I.redD).line(22, 13, 24, 17, I.redD).line(27, 17, 24, 17, I.redD)
  return a
}
/** Longer than is sensible, and through the map to the wood. */
function sword(): Art {
  const a = new Art(17, 40)
  a.poly([[6, 13], [11, 13], [10.4, 39], [8.5, 40], [6.6, 39]], I.whtL).rect(9, 14, 1, 24, I.st3).rect(10, 14, 1, 24, I.cyaD)
  a.rect(1, 10, 15, 3, I.ambL).rect(1, 12, 15, 1, I.ambD).rect(7, 3, 3, 7, I.redD).rect(7, 5, 3, 1, I.rd0).rect(7, 7, 3, 1, I.rd0).disc(8.5, 2, 2.2, I.ambL)
  return a
}
function mug(w: number, h: number, ink: number, hot: number): Art {
  const a = new Art(w + 3, h)
  a.rect(0, 1, w, h - 1, ink).rect(w - 2, 1, 2, h - 1, I.vi0).disc(w / 2, 1.6, w / 2, hot, 1.4).rect(w, h * 0.35, 2, 1, ink).rect(w + 1, h * 0.35, 1, h * 0.4, ink).rect(w, h * 0.7, 2, 1, ink)
  return a
}

function camp(cards: Cards) {
  // (The floor goes on under the trees.)
  cards.lay(new Art(8, 8).rect(0, 0, 8, 8, I.g0), { x: 7, z: 5, y: -0.06, scale: 0.3, ...B })
  // The wood comes up to the edge of it, all round.
  const trees = [pine(3, 34, 58), round(2, 40, 48), pine(6, 40, 70), round(5, 46, 56), pine(9, 30, 50)]
  const at: Array<[number, number, number]> = []
  for (let i = 0; i < 13; i++) at.push([-0.6 + i * 1.28 + rnd(i, 1, 651) * 0.5, 0.05 + rnd(i, 2, 651) * 0.62, i % 5])
  for (let i = 0; i < 11; i++) at.push([-1.6 + i * 1.8 + rnd(i, 3, 651) * 0.7, -1.5 - rnd(i, 4, 651) * 0.7, (i + 2) % 5])
  for (let i = 0; i < 6; i++) { at.push([-0.3 - rnd(i, 5, 651) * 0.5, 2 + i * 1.6, (i * 2 + 1) % 5], [14.3 + rnd(i, 6, 651) * 0.5, 2.3 + i * 1.6, (i * 2) % 5], [-1.9, 1.3 + i * 1.7, (i + 3) % 5], [15.9, 1.5 + i * 1.7, (i + 1) % 5]) }
  at.sort((a, b) => a[1] - b[1]).forEach(([x, z, k], i) => cards.stand(trees[k]!, { x, z, y: 0, thick: 1, flip: i % 2 === 0, sway: 0.03, ...B }))
  // Low scrub along the near edge, either side of the way out.
  const scrub = new Art(64, 14)
  scrub.fill((x, y) => { const i = Math.floor(x / 9); return Math.hypot((x - i * 9 - 4.5) / 5.6, (y - 12) / (6 + rnd(i, 1, 655) * 6)) < 1 }, (x, y) => ((x + y | 0) % 5 === 0 ? I.vi2 : I.vi0)).cut()
  for (const x of [1.4, 4.6, 9.7, 12.8]) cards.stand(scrub, { x, z: 10.75, y: 0, thick: 1, ...B, flip: x > 7 })

  // A coat on a branch: hers. (At the back, by the bed it belongs to.)
  const stump = (w: number, h: number) => { const a = new Art(w, h); a.rect(1, 4, w - 2, h - 4, I.kr1).over(() => true, (x, y) => (Math.floor(x) % 4 === 0 ? I.kr0 : I.kr1)).disc(w / 2, 5, w / 2, I.kr3, 4.4).ring(w / 2, 5, w / 2 - 3, 1.2, I.kr1, 2.6); return a.cut() }
  const coat = new Art(30, 34)
  coat.poly([[11, 5], [19, 5], [23, 8], [21, 17], [24, 33], [16, 31], [15, 33], [14, 31], [6, 33], [9, 17], [7, 8]], (x, y) => tone([I.vi0, I.vi2, I.ambD], 0.8 - Math.abs(x - 11) * 0.06, x | 0, y | 0))
  // (Arms, empty; a collar turned up; a belt; the seam.)
  coat.poly([[7, 7], [10, 9], [7, 23], [3, 22]], I.ambD).poly([[23, 7], [20, 9], [23, 23], [27, 22]], I.vi2).cut(I.ambL)
  coat.line(15, 9, 15, 31, I.dark, 1.6).rect(9, 17, 12, 2, I.redD).rect(14, 17, 2, 2, I.whtL).poly([[11, 3], [15, 9], [11, 10]], I.redD).poly([[19, 3], [15, 9], [19, 10]], I.redD)
  coat.line(0, 2, 29, 5, I.cut, 2)
  cards.stand(coat, { x: 7.6, z: 0.96, y: 0.5, thick: 1, ...B })
  cards.stand(stump(22, 16), { x: 1.55, z: 2.75, thick: 1, ...B })
  // Bo's: a machine that plays, on the box the beer is in.
  const radio = new Art(34, 32)
  radio.rect(6, 1, 22, 2, I.st3).rect(6, 1, 2, 5, I.st3).rect(26, 1, 2, 5, I.st3).rect(1, 5, 32, 13, I.st1).rect(1, 5, 32, 1, I.st4)
  for (const x of [7.5, 26.5]) radio.disc(x, 12, 5, I.dark).ring(x, 12, 5, 1.2, I.st4).disc(x, 12, 2, I.st3)
  radio.rect(13, 7, 8, 5, I.dark).rect(14, 8, 6, 3, I.ambD).set(15, 9, I.whtL).set(18, 9, I.whtL).rect(13, 14, 8, 2, I.st3).rect(29, 6, 2, 1, I.blink)
  radio.rect(2, 18, 30, 14, I.rd2).rect(2, 18, 30, 3, I.cr2).rect(2, 21, 30, 1, I.rd0).rect(12, 24, 10, 3, I.cr2).cut()
  cards.stand(radio, { x: 12.1, z: 2.75, thick: 2, ...B })

  // A log with room for four, and the one place nobody takes.
  const log = new Art(56, 13)
  log.rect(4, 1, 48, 12, I.kr1).over(() => true, (x, y) => tone(RAMP.kraft, 0.86 - y * 0.075 + (Math.floor(x + y * 3) % 13 === 0 ? -0.25 : 0), x | 0, y | 0)).disc(4, 7, 4, I.kr0, 6).disc(52, 7, 4, I.kr3, 6).ring(52, 7, 2.6, 1, I.kr1, 4).cut()
  cards.stand(log, { x: 4.5, z: 4.72, thick: 2, ...B })
  // Beds: three thin ones, and one a door would do for a blanket.
  const bed = (w: number, h: number, a0: number, b0: number) => { const a = new Art(w, h); a.rect(0, 0, w, h, a0).over((x) => x > w * 0.3 && Math.floor(x / 4) % 3 === 0, b0).rect(1, 1, w * 0.22, h - 2, I.cr2).rect(w * 0.28, 0, 2, h, b0); return a.cut() }
  cards.lay(bed(32, 7, I.vi1, I.magL), { x: 2, z: 8.24, y: 0.16, thick: 0.14, ...B })
  cards.lay(bed(32, 7, I.gn1, I.gn3), { x: 1.92, z: 8.74, y: 0.16, thick: 0.14, ...B })
  cards.lay(bed(36, 17, I.rd1, I.or3), { x: 12, z: 8.5, y: 0.24, thick: 0.22, ...B })
  // The lantern on its stump; the fire, burnt down to what matters.
  const lantern = new Art(16, 30)
  lantern.rect(1, 18, 14, 12, I.kr1).over((x) => Math.floor(x) % 4 === 0, I.kr0).disc(8, 18, 7, I.kr3, 2.6).ring(8, 4, 4, 1, I.st4).rect(4, 5, 8, 2, I.st3).rect(4, 7, 8, 8, I.ambL).rect(6, 9, 4, 5, I.whtL).rect(4, 7, 1, 8, I.st2).rect(11, 7, 1, 8, I.st2).rect(3, 15, 10, 2, I.st3)
  cards.stand(lantern, { x: 1.5, z: 6.8, thick: 1, ...B })
  const fire = new Art(26, 16)
  fire.disc(13, 8, 12.5, I.dark, 7.6).disc(13, 8, 9, I.rd0, 5).fill((x, y) => Math.hypot((x - 13) / 8, (y - 8) / 4.4) < 1 && rnd(Math.floor(x / 2), Math.floor(y / 2), 661) > 0.4, (x) => (rnd(x | 0, 3, 662) > 0.6 ? I.ambL : I.redL))
  for (let i = 0; i < 11; i++) { const t = (i / 11) * Math.PI * 2; fire.disc(13 + Math.cos(t) * 11, 8 + Math.sin(t) * 6.4, 2.4, I.st3, 1.8).disc(13 + Math.cos(t) * 11 - 0.6, 7.4 + Math.sin(t) * 6.4, 1.2, I.st4, 0.8) }
  cards.lay(fire, { x: 12.4, z: 6.5, y: 0.06, ...B })
  const flame = new Art(14, 18)
  flame.poly([[1, 17], [3, 8], [5, 12], [7, 1], [9, 10], [11, 6], [13, 17]], I.redL).poly([[4, 17], [5, 13], [7, 7], [9, 13], [10, 17]], I.ambL).rect(6, 13, 3, 4, I.whtL)
  cards.stand(flame, { x: 12.4, z: 6.6, y: 0.05, sway: 0.06, ...B })

  // The crate. (Its top is deeper than its foot: nobody minds the overhang.)
  const slats = new Art(42, 12)
  slats.fill(() => true, (x, y) => (Math.floor(x) % 14 === 0 ? I.dark : Math.floor(y) % 6 === 0 ? I.kr0 : tone(RAMP.kraft, 0.4, x | 0, y | 0))).rect(9, 3, 24, 6, I.dark).rect(11, 4, 3, 4, I.cr1).rect(16, 4, 3, 4, I.cr1).rect(21, 4, 3, 4, I.cr1).rect(26, 4, 5, 4, I.cr1)
  box(cards, plan(), slats, 9.4, 11.6, 3.5, 4.96, 0, 0.6, B)
  cards.stand(sword(), { x: 10.62, z: 4.3, y: 0.56, thick: 1, upright: true, ...B })
  const mugs: Array<[number, number, number, number, number]> = [[9.66, 3.8, 6, 7, I.cyaL], [11.4, 3.8, 6, 7, I.grnL], [11.42, 4.5, 6, 7, I.redL], [10.3, 4.95, 6, 7, I.magL], [9.62, 4.92, 11, 13, I.ambL]]
  for (const [x, z, mw, mh, c] of mugs) cards.stand(mug(mw, mh, c, I.kr0), { x, z, y: 0.62, thick: 0, ...B })
  const keys = new Art(9, 7)
  keys.ring(3, 3, 2.8, 1, I.ambL).line(5, 4, 8, 6, I.whtL).line(5, 3, 8, 3, I.whtL).rect(0, 4, 3, 3, I.magL)
  cards.lay(keys, { x: 11.0, z: 4.78, y: 0.64, ...B })
}

export interface Bindery { show(meshes: Map<string, THREE.Mesh>): void }

export function buildRoom(ctx: ZoneBuildContext, cards: Cards): Bindery {
  shop(ctx, cards)
  camp(cards)
  ctx.addLight({ x: 5.6, y: 4.6, r: 4.6, color: '#ffc87a', a: 0.62, z: 1.2, sideBBoost: 0.2 })
  ctx.addLight({ x: 12.4, y: 6.9, r: 3.6, color: '#ff8a3c', a: 0.5, z: 0.6, fire: true, sideBBoost: 1.9 })
  ctx.addLight({ x: 10.5, y: 4.6, r: 2.6, color: '#ffd9a0', a: 0.36, z: 1.4 })
  ctx.addLight({ x: 1.5, y: 6.8, r: 3.2, color: '#ffc060', a: 0.16, z: 0.9, sideBBoost: 3.4 })
  ctx.addLight({ x: 7, y: 1.8, r: 5.4, color: '#ffb27a', a: 0.34, z: 1.6, sideBBoost: 0.25 })
  const s = ctx.state
  return {
    show(meshes) {
      const sewn = has(s, 'got:folio:heartPiece')
      const n = !sewn ? 0 : has(s, 'pw.done') ? 2 : 1
      HOOKS.forEach((_, i) => { const m = meshes.get(`page${i}`); if (m) m.visible = !sewn && has(s, `took:pw.page${i + 1}`) })
      for (const k of [0, 1, 2]) { const m = meshes.get(`deed${k}`); if (m) m.visible = k === n }
    },
  }
}
