/**
 * THE BINDERY from outside (24, 24 to 30, 27; its door at 26): a house under a book laid face down, its boards in
 * marbled paper, the pages showing at the eaves. A needle stands through the roof for a steeple, and its red thread
 * runs down to the reel it came off.
 */
import type { ZoneBuildContext } from '../types'
import { Art, type Cards, RAMP, tone } from './cards'
import { I } from './inks'

const X0 = 24
const X1 = 30
const FRONT = 26.94
const EAVE = 1.62
const RIDGE = { y: 3.5, z: 25.1 } as const

/** Marbling, as a binder does it: drops of colour on size, drawn through with a comb. */
export function marbled(w: number, h: number): Art {
  const a = new Art(w, h)
  a.fill(() => true, (x, y) => {
    const comb = Math.sin(x * 0.44) * 5.2
    const swirl = Math.sin(y * 0.2 + Math.sin(x * 0.09) * 2) * 3
    const k = ((y + comb + swirl) % 17 + 17) % 17
    return k < 1 ? I.or3 : k < 4 ? I.rd2 : k < 5 ? I.cr2 : k < 9 ? I.vi1 : k < 10 ? I.or2 : k < 14 ? I.vi2 : I.vi0
  })
  return a
}

export function buildHouse(ctx: ZoneBuildContext, cards: Cards): void {
  const wide = X1 - X0
  // ---- The front: boards and paper, two windows with somebody's lamp behind drying pages, a round-headed door.
  const w = wide * 16
  const front = new Art(w, 27)
  front.rect(0, 0, w, 27, I.kr1).over(() => true, (x, y) => tone(RAMP.kraft, 0.62 - y / 60 + (Math.floor(x) % 8 === 0 ? -0.3 : 0), x | 0, y | 0))
  front.rect(0, 23, w, 4, I.kr0).rect(0, 22, w, 1, I.kr3)
  for (const x of [0, 28, 49, w - 4]) front.rect(x, 0, 4, 27, I.kr0).rect(x, 0, 1, 27, I.kr3)
  for (const x of [8, 57, 75]) {
    front.rect(x - 1, 5, 16, 14, I.cr1).rect(x, 6, 14, 12, I.ambL).rect(x + 6, 6, 1, 12, I.kr0).rect(x, 11, 14, 1, I.kr0)
    // (Pages on a line.)
    front.rect(x + 1, 7, 12, 1, I.dark).rect(x + 2, 8, 3, 4, I.cr2).rect(x + 9, 8, 3, 5, I.cr2).rect(x + 3, 9, 1, 2, I.kr1)
    front.rect(x - 2, 19, 18, 2, I.kr3)
  }
  front.fill((x, y) => Math.abs(x - 40) < 8 && y > 5 + Math.max(0, Math.abs(x - 40) - 3) ** 2 * 0.22, I.cr1)
  front.fill((x, y) => Math.abs(x - 40) < 6.6 && y > 7 + Math.max(0, Math.abs(x - 40) - 2) ** 2 * 0.26, (x) => (Math.floor(x) % 4 === 0 ? I.rd0 : I.rd1))
  front.rect(44, 17, 2, 2, I.ambL).rect(37, 11, 6, 3, I.ambL).rect(40, 11, 1, 3, I.kr0)
  front.rect(0, 0, w, 2, I.dark)
  const k = 27 / 16
  cards.quad(front, [X0, k, FRONT], [X0, 0.03, FRONT], [X1, 0.03, FRONT], [X1, k, FRONT])
  // The sides.
  const side = new Art(46, 27)
  side.rect(0, 0, 46, 27, I.kr0).over((x) => Math.floor(x) % 8 === 0, I.dark).rect(0, 0, 46, 2, I.dark).rect(16, 7, 12, 10, I.ambD).rect(21, 7, 1, 10, I.kr0)
  cards.quad(side, [X0, k, 24.05], [X0, 0.03, 24.05], [X0, 0.03, FRONT], [X0, k, FRONT])
  cards.quad(side, [X1, k, FRONT], [X1, 0.03, FRONT], [X1, 0.03, 24.05], [X1, k, 24.05])

  // ---- The roof: the boards, and a finger's width inside them, the book itself.
  const over = 0.5
  const eaveZ = FRONT + 0.42
  const board = marbled(112, 46)
  board.over((x, y) => x < 4 || x > 108 || y > 42, I.rd0).over((x, y) => (x > 4 && x < 5.6) || (x > 106.4 && x < 108) || (y > 40.6 && y < 42), I.or3)
  // Leather corners, and a label where the title goes.
  board.over((x, y) => y - 46 > -14 + x * 0.9 || y - 46 > -14 + (112 - x) * 0.9, (x, y) => tone(RAMP.red, 0.5, x | 0, y | 0))
  board.rect(38, 13, 36, 17, I.or3).rect(39, 14, 34, 15, I.rd0).rect(44, 18, 24, 1, I.or3).rect(48, 21, 16, 1, I.or3).rect(46, 24, 20, 1, I.or2)
  board.cut()
  const Bx0 = X0 - over
  const Bx1 = X1 + over
  for (let i = 2; i >= 0; i--) {
    const d = i * 0.05
    cards.quad(board, [Bx0, RIDGE.y - d, RIDGE.z], [Bx0, EAVE + 0.1 - d, eaveZ], [Bx1, EAVE + 0.1 - d, eaveZ], [Bx1, RIDGE.y - d, RIDGE.z], { tint: i ? 0.5 : 1 })
  }
  cards.quad(board, [Bx1, RIDGE.y, RIDGE.z], [Bx1, EAVE + 0.1, 23.3], [Bx0, EAVE + 0.1, 23.3], [Bx0, RIDGE.y, RIDGE.z])
  // The pages: their edges along the eave, and their ends in either gable.
  const pages = new Art(100, 8)
  pages.rect(0, 0, 100, 8, I.cr2).over((x, y) => Math.floor(y) % 2 === 1, I.cr1).over((x, y) => (Math.floor(x * 0.37) + Math.floor(y)) % 9 === 0, I.cr0).rect(0, 7, 100, 1, I.kr1)
  cards.quad(pages, [X0 - 0.2, EAVE + 0.1, eaveZ - 0.14], [X0 - 0.2, EAVE - 0.34, eaveZ - 0.26], [X1 + 0.2, EAVE - 0.34, eaveZ - 0.26], [X1 + 0.2, EAVE + 0.1, eaveZ - 0.14])
  const gable = new Art(60, 32)
  gable.poly([[2, 32], [27, 1], [58, 32]], (x, y) => ((Math.floor(y + Math.abs(x - 27) * 1.05)) % 3 === 0 ? I.cr0 : I.cr2)).cut(I.kr1)
  for (const x of [X0 - 0.16, X1 + 0.16]) cards.quad(gable, [x, RIDGE.y - 0.06, 23.3], [x, EAVE - 0.3, 23.3], [x, EAVE - 0.3, eaveZ], [x, RIDGE.y - 0.06, eaveZ])
  // The spine, with its cords.
  const spine = new Art(112, 12)
  spine.rect(0, 0, 112, 12, I.rd1).over(() => true, (x, y) => tone(RAMP.red, 0.95 - Math.abs(y - 4) * 0.11, x | 0, y | 0))
  for (const x of [12, 34, 56, 78, 100]) spine.rect(x - 3, 0, 6, 12, I.rd3).rect(x + 2, 0, 1, 12, I.rd0).rect(x - 3, 5, 6, 1, I.or3)
  spine.cut()
  cards.quad(spine, [Bx0, RIDGE.y + 0.14, RIDGE.z - 0.24], [Bx0, RIDGE.y - 0.1, RIDGE.z + 0.4], [Bx1, RIDGE.y - 0.1, RIDGE.z + 0.4], [Bx1, RIDGE.y + 0.14, RIDGE.z - 0.24])

  // ---- The needle, and the reel its thread is off.
  const needle = new Art(26, 76)
  needle.poly([[13, 1], [16.5, 7], [16.8, 24], [15, 60], [13.4, 75], [12, 60], [9.2, 24], [9.5, 7]], (x, y) => tone(RAMP.steel, 0.98 - Math.abs(x - 11.5) * 0.17, x | 0, y | 0))
  needle.poly([[12, 7], [14.2, 7], [14.4, 19], [11.8, 19]], 0).cut(I.st4)
  let px = 13
  for (let i = 0; i < 90; i++) { const y = 13 + i * 0.62; const x = 13 + Math.sin(i * 0.12) * (3 + i * 0.1); needle.line(px, y - 0.6, x, y, I.rd3, 2); px = x }
  cards.stand(needle, { x: 28.6, z: 25.2, y: 2.4, thick: 1, sway: 0 })
  const reel = new Art(22, 24)
  reel.rect(1, 0, 20, 4, I.kr2).rect(1, 20, 20, 4, I.kr2).rect(3, 4, 16, 16, I.rd2).over((x, y) => y > 4 && y < 20, (x, y) => (Math.floor(y + x * 0.12) % 3 === 0 ? I.rd0 : tone(RAMP.red, 0.9 - Math.abs(x - 8) * 0.07, x | 0, y | 0))).over((x, y) => y < 1 || (y > 20 && y < 21), I.kr3).cut()
  cards.stand(reel, { x: 25.1, z: 25.75, y: 2.75, thick: 2 })

  ctx.addLight({ x: 26.5, y: 27.6, r: 4, color: '#ffc46c', a: 0.55, z: 0.8, pulseAmp: 0.06, pulseHz: 0.8 })
  ctx.addLight({ x: 24.6, y: 27.4, r: 2.4, color: '#ffc46c', a: 0.4, z: 1 })
  ctx.addLight({ x: 28.8, y: 27.4, r: 2.4, color: '#ffc46c', a: 0.4, z: 1 })
}
