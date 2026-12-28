/**
 * Places somebody lives in: what each of them has round him, and what it says of him. Cards in the Paperwood's inks
 * (`../pw/`), at the tiles that are in the way already (`../../../looks/home.ts` gives those tiles over to them), or on the
 * walls; nothing here is in anybody's way.
 */
import type { ZoneBuildContext } from '../types'
import { Art, type Cards, RAMP, tone } from '../pw/cards'
import { I } from '../pw/inks'
import { rnd } from '../../forestSheets'
import type { Beat } from './deep'
import { block, hang, rimmed, shadeUnder } from './put'

const px = (rows: readonly string[], inks: Record<string, number>) => new Art(Math.max(...rows.map(r => r.length)), rows.length).rows(0, 0, rows, inks)

// ---- On a table ----------------------------------------------------------------------------------------------------

const CHINA = { k: I.dark, w: I.cr2, W: I.cr1, V: I.cr0, b: I.rule, o: I.or2, O: I.or1, e: I.or3, s: I.st4, S: I.st2 }
/** Soup, up to the rim, with a skin on it, and the spoon standing in it. (`warm`: that night it is the one thing on the table with a light of its own.) */
const bowl = (warm = false) => px([
  '..........kk.',
  '..kkkkkkkkssk',
  'kkwwwwwwwksSk',
  'kwoooeeokssk.',
  'kwooeeeesokk.',
  'kkwwwwwwwwkk.',
  'kbbbbbbbbbbk.',
  '.kwwwwwwWWk..',
  '..kkwwwWkk...',
  '....kkkk.....',
], warm ? { ...CHINA, o: I.ambD, O: I.ambD, e: I.ambL } : CHINA)
const cup = () => px([
  '.kkkkk..',
  'kdddddk.',
  'kwwwWWkk',
  'kwwwWWVk',
  'kbbbbbkk',
  '.kwwWk..',
  '..kkk...',
], { ...CHINA, d: I.kr0 })
/** The one nobody has drunk out of: grey, and a thread from its ear down to the table. */
const dustyCup = () => px([
  '.kkkkk...',
  'kVdVdVk..',
  'kVgVgVkk.',
  'kgVgVgkVk',
  'kVgVgVkkt',
  '.kVgVkt..',
  '..kkk.t..',
], { ...CHINA, V: I.pl2, d: I.pl0, g: I.pl1, t: I.pl3 })
/** Steam, off a full cup or a full bowl: two threads that go thin on their way up, printed in light. */
const steam = () => px([
  '.......s.',
  '..s....s.',
  '..s...s..',
  '.s....s..',
  '.w....ww.',
  '.w.....w.',
  '.ww....w.',
  '..w...ww.',
  '..w...w..',
  '.ww...w..',
  '.w....ww.',
], { w: I.cyaL, s: I.st4 })

/** A table top of boards, a rim of light round it. */
function boards(w: number, h: number, seed: number, ramp: readonly number[] = RAMP.kraft): Art {
  const a = new Art(w, h)
  a.fill(() => true, (x, y) => {
    const row = Math.floor(y / 6)
    const end = Math.floor(rnd(row, seed, 3) * w)
    if (Math.floor(y) % 6 === 5 || (Math.abs(x - end) < 0.6 && row % 2)) return ramp[0]!
    const grain = rnd(Math.floor(x / 5), Math.floor(y), seed) > 0.82
    return grain ? ramp[1]! : tone([ramp[1]!, ramp[2]!, ramp[2]!], 0.95 - (x / w) * 0.4 - (y / h) * 0.25, x | 0, y | 0)
  })
  return a.cut(ramp[3])
}
/** The front of a table: the edge of its top, two legs, the dark between them. */
function legs(w: number, h: number, ramp: readonly number[] = RAMP.kraft): Art {
  const a = new Art(w, h)
  a.rect(1, 0, w - 2, h, I.dark).rect(0, 0, w, 3, ramp[2]!).rect(0, 0, w, 1, ramp[3]!).rect(0, 2, w, 1, ramp[1]!)
  for (let y = 4; y < h; y++) for (let x = 5; x < w - 5; x++) if ((x + y) % 2 && y < 7) a.set(x, y, ramp[0]!)
  for (const x of [1, w - 4]) a.rect(x, 3, 3, h - 3, ramp[1]!).rect(x, 3, 1, h - 3, ramp[2]!)
  return a.rect(4, h - 4, w - 8, 1, ramp[0]!)
}

/** The back of a chair, seen over the table it is pushed up to; what lies in it is `cloth`. (No higher than this: one can walk behind it.) */
function chair(cloth: readonly [number, number]): Art {
  const a = new Art(14, 13)
  a.rect(0, 1, 3, 12, I.dark).rect(11, 1, 3, 12, I.dark).rect(1, 0, 12, 1, I.dark)
  a.rect(1, 1, 1, 11, I.kr3).rect(2, 1, 1, 11, I.kr1).rect(11, 1, 1, 11, I.kr2).rect(12, 1, 1, 11, I.kr1)
  a.rect(2, 1, 10, 4, I.dark).rect(3, 2, 8, 2, I.kr2).rect(3, 2, 8, 1, I.kr3)
  return a.rect(1, 6, 12, 6, I.dark).rect(2, 7, 10, 4, cloth[0]).rect(2, 7, 10, 1, cloth[1])
}

// ---- The Keeper ----------------------------------------------------------------------------------------------------

const TABLE = 0.7

/** One Tuesday he went home for supper. It was only soup, and it is still on the table: for two. */
function supper(ctx: ZoneBuildContext, cards: Cards) {
  shadeUnder(cards, 9.06, 3.5, 4.86, 1.88)
  block(cards, { x: 9.03, z0: 3.4, z1: 4.86, y: TABLE, top: boards(30, 23, 7), front: legs(30, 11), end: I.kr0 })
  // His chair is where he got up from it; hers has not been moved.
  cards.stand(rimmed(chair([I.rd1, I.rd2])), { x: 9.4, z: 3.3, y: 0, thick: 1, bare: 0 })
  cards.stand(rimmed(chair([I.vi1, I.vi2])), { x: 10.44, z: 3.34, y: 0, thick: 1, bare: 0 })
  const on = (a: Art, x: number, z: number, side?: 'A' | 'B') => cards.stand(a, { x, z, y: TABLE + 0.01, thick: 0, bare: 0, side })
  on(bowl(), 9.56, 4.6, 'A')
  on(bowl(true), 9.56, 4.6, 'B')
  on(cup(), 9.98, 3.98)
  on(dustyCup(), 10.55, 4.34, 'A')
  on(cup(), 10.55, 4.34, 'B')
  for (const [x, z, y] of [[9.44, 4.5, 0.62], [10.5, 4.24, 0.5]] as const) cards.stand(steam(), { x, z, y: TABLE + y, thick: 0, bare: 0, side: 'B', sway: 0.03 })
  ctx.addLight({ x: 10, y: 4.6, z: 1.3, r: 2.6, color: '#ffc890', a: 0.4 })
}

/** The top of the table he draws at: a sheet pinned down, half a sun on it, a rule across, and what he drew it with. */
function drawingTable(): Art {
  const a = boards(30, 22, 3)
  a.rect(3, 2, 17, 15, I.dark).rect(4, 3, 15, 13, I.cr2).rect(4, 14, 15, 2, I.cr1)
  a.fill((x, y) => Math.hypot(x - 11, y - 10) < 4 && y < 10, I.or3).rect(6, 10, 11, 1, I.ink)
  for (const [x, y] of [[11, 4], [7, 6], [15, 6]] as const) a.set(x, y, I.or2)
  for (const [x, y] of [[4, 3], [18, 3]] as const) a.set(x, y, I.rd2)
  // His rule, lying as he left it, a pencil, and the crumbs of a rubber.
  a.line(15, 18, 27, 12, I.dark, 3).line(15, 18, 27, 12, I.kr3, 1)
  a.rect(22, 4, 6, 3, I.dark).rect(23, 5, 3, 1, I.or2).set(26, 5, I.cr2)
  return a.set(21, 9, I.rd3).set(23, 10, I.cr2).set(20, 11, I.cr2)
}
/** A jar with the pencils in it that are still any good. */
const jar = () => px(['.o..r.g..', '.o.ko.g..', '.OkrOkG..', 'kOkRkGkk.', 'ksOkRkGsk', 'ksskkkssk', 'kSssssSSk', 'kSSsSSSSk', '.kkkkkkk.'], { k: I.dark, o: I.or3, O: I.or2, r: I.rd3, R: I.rd2, g: I.gn3, G: I.gn2, s: I.st4, S: I.st3 })

/** Pinned to the wall: the sun on the edge of the world, and that edge circled three times in chalk, a little lower each time. */
function horizons(): Art {
  const a = new Art(27, 17)
  a.rect(0, 0, 27, 17, I.dark).rect(1, 1, 25, 15, I.paneD).rect(1, 1, 25, 1, I.paneL)
  for (const [rx, ry, ink] of [[7.6, 1.7, I.whtL], [10, 3.8, I.cr1], [12, 6, I.whtL]] as const) for (let k = 0; k < Math.PI * 2; k += 0.04) a.set(Math.round(13 + Math.cos(k) * rx), Math.round(9 + Math.sin(k) * ry), ink)
  a.fill((x, y) => Math.hypot(x - 13.5, y - 9) < 5 && y < 9, I.dark).fill((x, y) => Math.hypot(x - 13.5, y - 9) < 4 && y < 9, I.ambL)
  return a.rect(2, 9, 23, 1, I.or3).set(2, 2, I.redL).set(24, 2, I.redL)
}
/** (What hangs there, then: a few lines in a sharp hand, on whatever was to hand.) */
const note = () => new Art(14, 13).rect(0, 0, 14, 13, I.cr2).rect(0, 12, 14, 1, I.cr0).rect(2, 3, 9, 1, I.ink).rect(2, 5, 7, 1, I.ink).rect(2, 7, 10, 1, I.ink).rect(2, 9, 4, 1, I.ink).line(8, 11, 11, 9, I.ink).set(6, 1, I.redL).set(7, 1, I.redL)
/** Two drawers under it, one of them never quite shut. */
function drawers(): Art {
  const a = new Art(15, 9)
  a.rect(0, 0, 15, 9, I.dark).rect(1, 0, 13, 4, I.kr2).rect(1, 0, 13, 1, I.kr3).rect(1, 5, 13, 3, I.kr1).rect(1, 5, 13, 1, I.kr2)
  return a.rect(6, 2, 3, 1, I.ambD).rect(6, 6, 3, 1, I.ambD).rect(2, 4, 5, 1, I.cr1)
}

/** He sleeps in the wall: a cupboard with a bed in it, the curtain half drawn, and a quilt of suns, sewn from whatever there was. */
function cupboardBed(): Art {
  const a = new Art(32, 22)
  a.rect(0, 0, 32, 22, I.dark).rect(1, 1, 30, 20, I.kr1).rect(1, 1, 30, 1, I.kr3).rect(1, 1, 1, 20, I.kr2).rect(30, 1, 1, 20, I.kr0)
  a.rect(3, 3, 26, 16, I.dark).rect(4, 4, 24, 5, I.vi0)
  // The pillow, with a hollow in it.
  a.rect(20, 7, 8, 5, I.dark).rect(21, 8, 6, 3, I.cr2).rect(22, 9, 3, 1, I.cr1)
  const patch = [I.rd1, I.or2, I.gn1, I.rule, I.kr2]
  a.fill((x, y) => x > 4 && x < 28 && y > 11 && y < 18, (x, y) => {
    const [u, v] = [Math.floor(x / 5), Math.floor((y - 11) / 4)]
    const [i, j] = [Math.floor(x) % 5, Math.floor(y - 11) % 4]
    return (u + v) % 2 === 0 && i > 0 && i < 4 && j > 0 && j < 3 ? I.or3 : patch[(u * 2 + v * 3) % 5]!
  })
  a.rect(4, 11, 24, 1, I.cr1)
  // The curtain, pushed to one side and never washed since it was hung.
  a.fill((x, y) => x > 3 && x < 13 - (y > 12 ? 1 : 0) && y > 3 && y < 19, (x, y) => ((x | 0) % 4 === 0 ? I.vi1 : (x | 0) % 4 === 1 ? I.vi3 : I.vi2)).rect(4, 3, 24, 1, I.ambD)
  return a.rect(3, 19, 26, 2, I.kr2).rect(3, 19, 26, 1, I.kr3)
}
/** A shelf: the kettle, two tins, and a cup on a nail for whoever comes. */
const shelf = () => px([
  '..kkk..........', '.kSSSk....kkk..', 'kksssSkk.krrRk.', 'ksssssksk' + 'kwwWk.', 'kssssSk.kkrrRk.', 'kSsssSk.gkrrRk.', '.kkkkk.kgkkkkk.',
  'kkkkkkkkkkkkkkk', 'kbbbbbbbbbbbbbk', 'kkkkkkkkkkkkkkk', '..kk......kk...',
], { k: I.dark, S: I.st4, s: I.st3, r: I.rd2, R: I.rd1, w: I.cr2, W: I.cr1, g: I.gn2, b: I.kr2 })

export function furnishHut(ctx: ZoneBuildContext, cards: Cards): void {
  supper(ctx, cards)
  shadeUnder(cards, 1.08, 1.6, 2.92, 1.88)
  block(cards, { x: 1.06, z0: 1.52, z1: 2.9, y: 0.64, top: drawingTable(), front: legs(30, 10), end: I.kr0 })
  cards.stand(rimmed(jar()), { x: 2.6, z: 1.86, y: 0.66, thick: 0, bare: 0 })
  shadeUnder(cards, 7.04, 1.04, 1.5, 0.94)
  block(cards, { x: 7.03, z0: 1.02, z1: 1.46, y: 0.42, top: new Art(15, 7).rect(0, 0, 15, 7, I.kr2).rect(2, 2, 11, 1, I.kr3).rect(9, 3, 3, 1, I.whtL).rect(4, 4, 2, 1, I.whtL), front: drawers(), end: I.kr0 })
  hang(cards, rimmed(horizons()), 7.12, 1, 0.5, { side: 'A', off: 0.05, tall: 0.95 })
  hang(cards, rimmed(note()), 7.5, 1, 0.55, { side: 'B', off: 0.05 })
  hang(cards, rimmed(cupboardBed()), 4.93, 1, 0.02, { off: 0.04, tall: 1.4 })
  hang(cards, rimmed(shelf()), 2.98, 1, 0.55, { off: 0.05 })
}

// ---- Room eleven, where a child was kept ---------------------------------------------------------------------------

/** An iron bed from above, its head to the wall: a thin blanket thrown back, as somebody throws it who is not coming back to it. */
function ironBed(): Art {
  const a = new Art(26, 30)
  a.rect(0, 0, 26, 30, I.st2).rect(1, 1, 24, 28, I.cr1)
  for (let y = 3; y < 28; y += 4) for (let x = 2; x < 24; x += 4) a.set(x + ((y >> 2) % 2) * 2, y, I.cr0)
  a.rect(5, 2, 16, 7, I.dark).rect(6, 3, 14, 5, I.cut).rect(7, 7, 12, 1, I.cr1).rect(10, 4, 6, 2, I.cr2)
  // The blanket lies over the foot of it, from the left corner to the right, its lining up along the fold.
  const fold = (x: number) => 22 - x * 0.34 + Math.sin(x * 0.7) * 1.2
  a.fill((x, y) => x > 1 && x < 25 && y > fold(x) && y < 29, (x, y) => (y < fold(x) + 1 ? I.dark : y < fold(x) + 4 ? I.st4 : (x | 0) % 6 === 1 ? I.vi3 : Math.sin(x * 0.5 + y * 0.8) < -0.7 ? I.vi1 : I.vi2))
  return a
}
/** Its two ends, bars of pipe: the head is higher than the foot. */
function bars(h: number): Art {
  const a = new Art(26, h)
  a.rect(0, 1, 26, 2, I.st3).rect(1, 0, 24, 1, I.st4).rect(0, h - 3, 26, 1, I.st2)
  for (const x of [0, 6, 12, 18, 24]) a.rect(x, 1, 2, h - 1, I.st3).rect(x, 1, 1, h - 1, I.st4)
  return a
}
/** In the floor between it and the wall, where nobody who comes in looks: scratched with a spoon, in fives, forty-nine. */
function tallies(): Art {
  const a = new Art(18, 37)
  for (let n = 0; n < 49; n++) {
    const five = Math.floor(n / 5)
    const [x, y] = [1 + (five % 2) * 9, 1 + Math.floor(five / 2) * 7 + (five % 2)]
    const i = n % 5
    if (i < 4) a.rect(x + i * 2, y + ((n * 7) % 3 === 0 ? 1 : 0), 1, 5, I.st4)
    else a.line(x - 1, y + 4, x + 7, y + 1, I.st4)
  }
  return a
}
/** The moon, cut from a crossword and hung on a thread by it. */
function paperMoon(): Art {
  const a = new Art(20, 33)
  const sq = (v: number) => Math.floor(v / 4)
  a.fill((x, y) => Math.hypot(x - 10, y - 23) < 9.5 && Math.hypot(x - 14.6, y - 21.8) >= 8, (x, y) => ((x | 0) % 4 === 3 || (y | 0) % 4 === 1 ? I.cr0 : (sq(x) * 5 + sq(y + 2) * 3) % 7 === 2 ? I.ink : I.whtL))
  // (The thread is thread: no scissors have been round it.)
  return rimmed(a).rect(12, 0, 1, 15, I.st2)
}

export function furnishEleven(cards: Cards): void {
  const chunk = '0,0'
  const [x, z0, z1, y] = [2.2, 2.05, 3.92, 0.42]
  shadeUnder(cards, x, z0, z1, 1.63, { chunk })
  block(cards, { x, z0, z1, y, foot: 0.24, top: ironBed(), front: new Art(26, 3).rect(0, 0, 26, 3, I.st2).rect(0, 0, 26, 1, I.st4), end: I.st1, chunk })
  const [head, foot] = [rimmed(bars(14)), rimmed(bars(10))]
  cards.quad(head, [x - 0.06, 1.02, z0], [x - 0.06, 0, z0], [x + 1.69, 0, z0], [x + 1.69, 1.02, z0], { bare: 0, chunk, tint: 0.8 })
  cards.quad(foot, [x - 0.06, 0.62, z1 + 0.03], [x - 0.06, 0, z1 + 0.03], [x + 1.69, 0, z1 + 0.03], [x + 1.69, 0.62, z1 + 0.03], { bare: 0, chunk })
  cards.lay(tallies(), { x: 1.6, z: 3, y: 0.02, thick: 0, bare: 0, chunk })
  const moon = paperMoon()
  cards.quad(moon, [1.04, 2.44, 2.1], [1.04, 0.44, 2.2], [2.3, 0.44, 2.2], [2.3, 2.44, 2.1], { bare: 0, chunk, swayFoot: 0.05, phase: 1.3 })
}

// ---- One thing each of those the labs are run by -------------------------------------------------------------------

/** It blows from the north, out of this: slats, bent outward, and frost in the corners. */
function vent(): Art {
  const a = new Art(56, 17)
  a.rect(0, 0, 56, 17, I.dark).rect(1, 1, 54, 15, I.st3).rect(1, 1, 54, 1, I.st4).rect(3, 3, 50, 11, I.dark)
  for (const y of [4, 7, 10]) a.rect(4, y, 48, 2, I.st1).rect(4, y, 48, 1, I.st4)
  // (One has been blown clean out.)
  a.fill((x, y) => x > 30 && x < 41 && y > 6 && y < 9, I.dark).line(30, 8, 36, 12, I.st4, 1)
  for (const x of [2, 53]) for (const y of [2, 14]) a.set(x, y, I.dark)
  // (Frost: thick in the corner, and needles of it along the slats.)
  const frost = (d: number, x: number, y: number) => d < 5 || (d < 15 - (y % 3) * 4 && rnd(x >> 1, y, 5) > 0.35)
  return a.fill((x, y) => frost(x + y, x | 0, y | 0) || frost(56 - x + 17 - y, x | 0, y | 0), (x, y) => (x + y < 7 || 73 - x - y < 7 ? I.whtL : (x | 0) % 3 ? I.st4 : I.paneL))
}
/** A strip of paper that somebody tied to it, to see whether it blew. From its knot down. */
function strip(ink: number, low: number, seed: number): Art {
  const a = new Art(8, 28)
  for (let y = 0; y < 28; y++) {
    const x = 2 + Math.round(Math.sin(y * 0.42 + seed) * 1.5 * (y / 28))
    a.rect(x - 1, y, 5, 1, I.dark).rect(x, y, 3, 1, Math.sin(y * 0.42 + seed + 1.2) > -0.2 ? ink : low)
  }
  return a.rect(1, 27, 5, 1, I.dark)
}
export function furnishMistral(cards: Cards, beats: Map<string, Beat>): void {
  const [chunk, blown, limp] = ['1,0', '1,0,blown', '1,0,limp']
  hang(cards, rimmed(vent()), 22.2, 1, 0.02, { chunk, off: 0.05 })
  // They stand straight out into the room; and once there is nobody left to blow, they hang.
  ;[0.5, 1.02, 1.6, 2.2, 2.66, 3.14].forEach((x, i) => {
    const [ink, low] = ([[I.cr2, I.cr0], [I.or3, I.or1], [I.cr2, I.cr0]] as const)[i % 3]!
    const [at, long, y] = [22 + x, 1.3 + (i * 7 % 5) * 0.13, 0.86 - (i % 2) * 0.2]
    const a = strip(ink, low, i * 1.9)
    cards.quad(a, [at, y, 1.1], [at + 0.1, y - 0.1, 1.1 + long], [at + 0.6, y - 0.1, 1.1 + long], [at + 0.5, y, 1.1], { bare: 0, chunk: blown, swayFoot: 0.06, phase: i * 1.7 })
    cards.quad(a, [at, y, 1.08], [at, 0.05, 1.14], [at + 0.5, 0.05, 1.14], [at + 0.5, y, 1.08], { bare: 0, chunk: limp, crop: [0, 0, 8, 14] })
  })
  beats.set(blown, (_, u) => !u.s.flags.mistral)
  beats.set(limp, (_, u) => !!u.s.flags.mistral)
}

/** A tank as long as the wall. It has been cracked from the inside, and what was in it is on the floor. */
function crackedTank(): Art {
  const a = new Art(72, 19)
  a.rect(0, 0, 72, 19, I.dark).rect(1, 1, 70, 2, I.st3).rect(1, 1, 70, 1, I.st4).rect(1, 15, 70, 3, I.st2).rect(1, 15, 70, 1, I.st3)
  a.fill((x, y) => x > 2 && x < 70 && y > 4 && y < 14, (x, y) => (y < 8 + Math.sin(x * 0.4) * 0.6 ? tone([I.paneK, I.paneD], 0.7 - y / 20, x | 0, y | 0) : y < 9.4 + Math.sin(x * 0.4) * 0.6 ? I.gleam : tone([I.pane, I.paneL], 1 - (y - 9) / 6, x | 0, y | 0)))
  for (const x of [18, 53]) a.rect(x, 3, 2, 12, I.st2).rect(x, 3, 1, 12, I.st3)
  // The crack: a star with long legs, low down.
  for (const [x, y] of [[26, 4], [44, 5], [30, 14], [42, 14], [24, 10], [47, 10]] as const) a.line(35, 10, x, y, I.paneT)
  a.disc(35, 10, 2.4, I.dark).line(34, 12, 34, 18, I.gleam).line(37, 12, 37, 18, I.gleam)
  return a
}
/** Wet: a shape on the floor with the light of the tank along its edge. */
function puddle(): Art {
  const a = new Art(58, 30)
  const r = (x: number, y: number) => Math.hypot((x - 27) / (24 + Math.sin(y * 0.5) * 3), (y - 11) / (11 + Math.sin(x * 0.23) * 3.5))
  return a.fill((x, y) => r(x, y) < 1, (x, y) => (r(x, y) > 0.88 ? I.paneL : (Math.floor(x) + Math.floor(y / 5) * 9) % 23 < 6 && Math.floor(y) % 5 === 2 ? I.gleam : r(x, y) < 0.7 || (Math.floor(x) + Math.floor(y)) % 2 ? I.pane : I.paneD))
}
export function furnishDeepseek(ctx: ZoneBuildContext, cards: Cards): void {
  const chunk = '2,1'
  hang(cards, crackedTank(), 33.9, 13, 0.06, { chunk, off: 0.05 })
  cards.lay(puddle(), { x: 36, z: 14.05, y: 0.02, thick: 0, bare: 0, chunk })
  ctx.addLight({ x: 36.1, y: 14, z: 0.6, r: 3.6, color: '#5cd8f0', a: 0.75, pulseAmp: 0.06, pulseHz: 0.4, sideBBoost: 1.3 })
}

/** He is kept in a stall: boards, straw, and a bowl with his badge on it. */
function stallBoards(): Art {
  const a = new Art(60, 17)
  for (let i = 0; i < 10; i++) a.rect(i * 6, 1 + (i * 5) % 3, 6, 16, I.dark).rect(i * 6 + 1, 2 + (i * 5) % 3, 4, 14, I.kr1).rect(i * 6 + 1, 2 + (i * 5) % 3, 1, 14, I.kr2)
  for (const y of [5, 12]) a.rect(0, y, 60, 3, I.dark).rect(0, y, 60, 2, I.kr2).rect(0, y, 60, 1, I.kr3)
  // (One has been kicked.)
  return a.line(32, 4, 36, 10, I.dark, 2).line(36, 10, 33, 15, I.dark, 1)
}
function straw(): Art {
  const a = new Art(62, 32)
  for (let i = 0; i < 230; i++) {
    const [u, v] = [rnd(i, 1, 41) * 2 - 1, rnd(i, 2, 41) * 2 - 1]
    if (u * u + v * v > 1) continue
    const t = rnd(i, 3, 41) * Math.PI
    a.line(31 + u * 27, 15 + v * 12, 31 + u * 27 + Math.cos(t) * 4, 15 + v * 12 + Math.sin(t) * 2.4, [I.kr2, I.kr3, I.or2, I.kr1][i % 4]!)
  }
  return a
}
const badgeBowl = () => px(['..kkkkkkkkk..', '.kooOooOoook.', 'kskkkkkkkkksk', 'ksswwwwwwssSk', 'kssworrowssSk', '.kswwwwwwsSk.', '..kkkkkkkkk..'], { k: I.dark, o: I.or3, O: I.kr2, s: I.st4, S: I.st2, w: I.cr2, r: I.rd2 })
export function furnishLlama(ctx: ZoneBuildContext, cards: Cards): void {
  const chunk = '2,0'
  hang(cards, rimmed(stallBoards()), 33.95, 1, 0.02, { chunk, off: 0.05 })
  cards.lay(straw(), { x: 35.9, z: 2.05, y: 0.02, thick: 0, bare: 0, chunk })
  cards.stand(rimmed(badgeBowl()), { x: 37.1, z: 1.36, y: 0, thick: 1, bare: 0, chunk })
  ctx.addLight({ x: 36, y: 2.2, z: 0.9, r: 3.2, color: '#ffc070', a: 0.4 })
}

// ---- The dorms of floor one ----------------------------------------------------------------------------------------

type Blanket = readonly [low: number, mid: number, light: number, stripe: number]
/** The bunks: their west end, and what somebody brought from home to have over him. */
export const BUNKS: ReadonlyArray<readonly [x: number, y: number, Blanket]> = [
  [1, 13, [I.or1, I.or2, I.or3, I.cr2]],
  [4, 13, [I.gn1, I.gn2, I.gn3, I.cr2]],
  [10, 13, [I.vi1, I.vi2, I.vi3, I.cr2]],
  [13, 13, [I.rd1, I.rd2, I.rd3, I.cr2]],
  [1, 19, [I.st2, I.rule, I.st4, I.cr2]],
  [4, 19, [I.kr1, I.kr2, I.kr3, I.ruleR]],
]
const BUNK = 0.46

/** A steel bunk from above: the pillow at its west end, a blanket turned down, somebody's way of making a bed. */
function bunkTop([low, mid, light, stripe]: Blanket, seed: number): Art {
  const a = new Art(30, 14)
  a.rect(0, 0, 30, 14, I.st2).rect(1, 1, 28, 12, I.cr1)
  for (let x = 2; x < 29; x += 3) a.rect(x, 1, 1, 12, I.cr0)
  a.rect(2, 2, 8, 10, I.st1).rect(2, 2, 7, 9, I.cut).rect(3, 9, 6, 2, I.cr1).rect(4, 4, 3, 4, I.cr2)
  // (One of the six never makes his.)
  const messy = seed % 6 === 3
  const edge = (y: number) => 11 + (messy ? Math.round(Math.sin(y * 0.9) * 2.4 + 3) : 0)
  a.fill((x, y) => x > edge(y) && x < 29 && y > 0.6 && y < 13, (x, y) => {
    if (x < edge(y) + 2) return light
    if (messy) return Math.sin(x * 0.7 + y * 0.9) > 0.55 ? light : Math.sin(x * 0.7 + y * 0.9) < -0.6 ? low : mid
    if ((x | 0) === 23 || (x | 0) === 25) return stripe
    return (y | 0) === 12 ? low : (x + y) % 7 < 1 ? low : mid
  })
  return a
}
/** Its side: the rail, the blanket hanging over it, the floor under it, and who has what there. */
function bunkFront([low, mid]: Blanket, under: 'boot' | 'case' | ''): Art {
  const a = new Art(30, 7)
  a.rect(0, 0, 30, 7, I.dark)
  a.rect(0, 0, 30, 2, I.st3).rect(0, 0, 30, 1, I.st4)
  for (const x of [0, 28]) a.rect(x, 0, 2, 7, I.st2).rect(x, 0, 1, 7, I.st4)
  a.fill((x, y) => x > 12 && x < 28 && y < 3.2 + Math.round(rnd(x >> 1, 4, mid)), (x, y) => ((y | 0) > 1 || (x | 0) % 5 === 0 ? low : mid))
  if (under === 'boot') a.rows(5, 2, ['bb...', 'bB...', 'bBbb.', 'bbbbb', 'ddddd'], { b: I.kr2, B: I.kr3, d: I.cr0 })
  if (under === 'case') a.rect(4, 3, 9, 4, I.or1).rect(4, 3, 9, 1, I.or2).rect(7, 2, 3, 1, I.or2).rect(6, 3, 1, 4, I.or0).rect(10, 3, 1, 4, I.or0)
  return a
}
/** Its two ends: a frame of pipe. */
function bunkEnd(): Art {
  const a = new Art(13, 13)
  a.rect(0, 0, 13, 13, 0).rect(0, 1, 2, 12, I.st3).rect(11, 1, 2, 12, I.st2).rect(1, 0, 11, 2, I.st4).rect(2, 6, 9, 1, I.st2)
  for (const x of [4, 8]) a.rect(x, 2, 1, 4, I.st3)
  return a
}

/** What hangs over the first of them: wax crayon on the back of a form. Two people, and one of them has a torch. */
function twoPeople(): Art {
  return px([
    'wwwwwwwtttwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwww',
    'wwccccwwwwwwwwwwwyww',
    'wccccccwwwwwwwyywwww',
    'wwwsswwwwwwyywwwwyww',
    'wwbssbwwyywwwyywwwww',
    'wbbbbbwkyywyywwyywyw',
    'wbwbbwbkkywwhhhhwwww',
    'wwwbbwwwyyyhhsshhyww',
    'wwwbbwwwwwwwhsshwwww',
    'wwwkkwwwwwwwpppwwwww',
    'wwwkwkwwwwwpwppwpwww',
    'wwwkwkwwwwwwwkwkwwww',
    'wggwggwgwggwgwgwggwg',
    'wwwwwwwwwwwwwwwwwwWW',
  ], { w: I.cut, W: I.cr0, c: I.bandC, s: I.or3, b: I.rule, k: I.dark, y: I.bandA, h: I.kr1, p: I.bandB, g: I.gn2, t: I.st3 })
}
/** A plant in a tin: it gets what light the tubes give. */
const plant = () => px([
  '..g...g...',
  '.gGg.gGg..',
  '..gGgGg.g.',
  '.g.gGg.gGg',
  'gGg.G.gGg.',
  '.gGgGgGg..',
  '..kGGGk...',
  '..krrrk...',
  '..kwwRk...',
  '..krrRk...',
  '..kkkkk...',
], { g: I.gn3, G: I.gn2, k: I.dark, r: I.rd2, R: I.rd1, w: I.cr2 })
/** The torch of whoever is on his round, left on the pillow. It is still on. */
function torch(): Art {
  const a = new Art(30, 13)
  a.fill((x, y) => x > 9 && x < 29 && Math.abs(y - 6) < 1.4 + (x - 9) * 0.26, (x, y) => ((Math.floor(x) + Math.floor(y)) % 2 === 0 || x < 17 ? I.ambL : 0))
  return a.rect(3, 5, 6, 3, I.dark).rect(4, 6, 4, 1, I.st4).rect(8, 4, 2, 5, I.st4).rect(9, 5, 1, 3, I.whtL)
}

export function furnishDorms(ctx: ZoneBuildContext, cards: Cards): void {
  const chunk = '0,1'
  const end = rimmed(bunkEnd())
  BUNKS.forEach(([x, y, blanket], i) => {
    const [x0, z0, z1] = [x + 0.06, y + 0.08, y + 0.96]
    shadeUnder(cards, x0, z0, z1, 1.88, { chunk })
    block(cards, { x: x0, z0, z1, y: BUNK, top: bunkTop(blanket, i), front: bunkFront(blanket, (['', 'case', 'boot', '', 'boot', ''] as const)[i]!), chunk })
    // (Its frame stands up at both ends, higher where the pillow is.)
    for (const [at, high] of [[x0, 0.94], [x0 + 1.875, 0.7]] as const) cards.quad(end, [at, high, z1 + 0.01], [at, 0, z1 + 0.01], [at, 0, z0], [at, high, z0], { bare: 0, chunk, tint: at === x0 ? 1 : 0.8 })
  })
  hang(cards, rimmed(twoPeople()), 1.5, 13, 0.24, { chunk, side: 'A', off: 0.04 })
  cards.stand(rimmed(plant()), { x: 9.55, z: 13.42, y: 0, thick: 1, bare: 0, chunk })
  const [x, y] = BUNKS[0]!
  cards.lay(torch(), { x: x + 1, z: y + 0.51, y: BUNK + 0.03, bare: 0, chunk, side: 'B' })
  // (Somebody's light is on, over that one.)
  ctx.addLight({ x: x + 1.2, y: y + 0.9, z: 0.9, r: 3, color: '#ffd8a0', a: 0.5, sideBBoost: 1.4 })
}

// ---- SECURITY, where a child moved a block -------------------------------------------------------------------------

/**
 * On Side B the hero's own steps wind that night's tape (`MapDef.walks`), and this says so without a word: the tape lies
 * along the way he walks, a tick to a tile, and in the middle somebody has sat on it.
 */
function floorTape(w: number, from: number, to: number): Art {
  const h = 26
  const a = new Art(w, h)
  // Where it is crumpled it goes to and fro, folded over itself.
  const at = (x: number) => (x < from || x > to ? 0 : Math.round(Math.sin(((x - from) / (to - from)) * Math.PI * 5) * 3.4 * Math.sin(((x - from) / (to - from)) * Math.PI)))
  const fold = (x: number) => x > from && x < to && Math.floor((x - from) / ((to - from) / 5)) % 2 === 1
  for (let x = 0; x < w; x++) {
    const y0 = 3 + at(x)
    a.rect(x, y0 + 2, 1, h - 6, I.dark)
    a.rect(x, y0, 1, h - 6, fold(x) ? I.tape3 : I.tape1).rect(x, y0, 1, 1, I.cyaD).rect(x, y0 + h - 7, 1, 1, I.cyaD)
    if (!fold(x)) for (let y = y0 + 5; y < y0 + h - 10; y += 4) if ((x + y) % 7 < 4) a.set(x, y, I.tape2)
    if (x % 16 === 0) a.rect(x, y0 + 1, 1, 6, I.cyaL).rect(x, y0 + h - 13, 1, 6, I.cyaL)
    if (x % 16 === 8) a.rect(x, y0 + 1, 1, 3, I.tapeW).rect(x, y0 + h - 10, 1, 3, I.tapeW)
  }
  // The creases.
  for (let i = 1; i < 5; i++) { const x = Math.round(from + ((to - from) * i) / 5); for (let y = 0; y < h; y++) if (a.get(x, y) && a.get(x, y) !== I.dark) a.set(x, y, i % 2 ? I.cyaD : I.tapeD) }
  return a
}
/** A tank with the light off and nothing in it, before the one that is lit now: what was green that night was the picture, and only that. */
function deadTank(): Art {
  const a = new Art(16, 26)
  a.rect(0, 0, 16, 26, I.dark).rect(1, 1, 14, 4, I.st2).rect(1, 1, 14, 1, I.st3).rect(1, 21, 14, 4, I.st2).rect(1, 21, 14, 1, I.st3)
  a.fill((x, y) => x > 2 && x < 14 && y > 5 && y < 21, (x, y) => tone([I.dark, I.st0, I.st1], 0.5 - (x - 3) / 22, x | 0, y | 0))
  return a.line(4, 7, 4, 17, I.st2).set(5, 7, I.st3).line(11, 9, 12, 17, I.st1)
}

export function furnishSecurity(ctx: ZoneBuildContext, cards: Cards): void {
  if (!('walks' in ctx.def)) return
  const chunk = '0,2'
  const strip = floorTape(15 * 16, 4 * 16, 7 * 16)
  cards.lay(strip, { x: 8.5, z: 30, y: 0.03, bare: 0, chunk, side: 'B', steps: 0 })
  const tank = rimmed(deadTank())
  for (let y = 25; y < 35; y++) for (let x = 1; x < 15; x++) if (ctx.def.rows[y]?.[x] === 'I') cards.stand(tank, { x: x + 0.5, z: y + 1.06, y: 0, thick: 0, bare: 0, chunk, side: 'B' })
}
