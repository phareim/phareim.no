/**
 * Places somebody lives in: what each of them has round him, and what it says of him. Cards in the Paperwood's inks
 * (`../pw/`), at the tiles that are in the way already (`../../../looks/home.ts` gives those tiles over to them), or on the
 * walls; nothing here is in anybody's way.
 */
import type { ZoneBuildContext } from '../types'
import { Art, type Cards, RAMP, tone } from '../pw/cards'
import { I } from '../pw/inks'
import { rnd } from '../../forestSheets'
import { block, hang, rimmed, shadeUnder } from './put'

const px = (rows: readonly string[], inks: Record<string, number>) => new Art(Math.max(...rows.map(r => r.length)), rows.length).rows(0, 0, rows, inks)

// ---- On a table ----------------------------------------------------------------------------------------------------

const CHINA = { k: I.dark, w: I.cr2, W: I.cr1, V: I.cr0, b: I.rule, o: I.or2, O: I.or1, e: I.or3, s: I.st4, S: I.st2 }
/** Soup, up to the rim, with a skin on it, and the spoon standing in it. */
const bowl = () => px([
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
], CHINA)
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
/** Steam: the light goes up it, on the side of the tape where there is any. */
function steam(): Art {
  const a = new Art(9, 13)
  for (let y = 0; y < 13; y++) for (const [x, d] of [[2, 0], [6, 5]] as const) if (y > d / 2) a.set(x + Math.round(Math.sin((y + d) * 0.8) * 1.3), y, I.run0 + ((y + d) % 12))
  return a
}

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

/** The back of a chair, seen over the table it is pushed up to; what lies in it is `cloth`. */
function chair(cloth: readonly [number, number]): Art {
  const a = new Art(14, 18)
  a.rect(0, 0, 14, 18, 0).rect(0, 1, 3, 17, I.dark).rect(11, 1, 3, 17, I.dark).rect(1, 0, 12, 1, I.dark)
  a.rect(1, 1, 1, 16, I.kr3).rect(2, 1, 1, 16, I.kr1).rect(11, 1, 1, 16, I.kr2).rect(12, 1, 1, 16, I.kr1)
  for (const y of [2, 7]) a.rect(2, y - 1, 10, 4, I.dark).rect(3, y, 8, 2, I.kr2).rect(3, y, 8, 1, I.kr3)
  a.rect(1, 12, 12, 5, I.dark).rect(2, 13, 10, 3, cloth[0]).rect(2, 13, 10, 1, cloth[1])
  return a
}

// ---- The Keeper ----------------------------------------------------------------------------------------------------

const TABLE = 0.7

/** One Tuesday he went home for supper. It was only soup, and it is still on the table: for two. */
function supper(ctx: ZoneBuildContext, cards: Cards) {
  shadeUnder(cards, 9.06, 3.5, 4.86, 1.88)
  block(cards, { x: 9.03, z0: 3.4, z1: 4.86, y: TABLE, top: boards(30, 23, 7), front: legs(30, 11), end: I.kr0 })
  // His chair is where he got up from it; hers has not been moved.
  cards.stand(rimmed(chair([I.rd1, I.rd2])), { x: 9.44, z: 3.2, y: 0, thick: 1, bare: 0 })
  cards.stand(rimmed(chair([I.vi1, I.vi2])), { x: 10.44, z: 3.34, y: 0, thick: 1, bare: 0 })
  const on = (a: Art, x: number, z: number, side?: 'A' | 'B') => cards.stand(a, { x, z, y: TABLE + 0.01, thick: 0, bare: 0, side })
  on(bowl(), 9.56, 4.6)
  on(cup(), 9.98, 3.98)
  on(dustyCup(), 10.55, 4.34, 'A')
  on(cup(), 10.55, 4.34, 'B')
  cards.stand(steam(), { x: 10.5, z: 4.24, y: TABLE + 0.46, thick: 0, bare: 0, side: 'B' })
  ctx.addLight({ x: 10, y: 4.6, z: 1.3, r: 2.6, color: '#ffc890', a: 0.4 })
}

export function furnishHut(ctx: ZoneBuildContext, cards: Cards): void {
  supper(ctx, cards)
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
