/**
 * The Shrine is switched off, and somebody kept it for forty-one years: what he left lying about in its rooms, in cards
 * (`../pw/`), each on a tile that is in the way already or on a wall. (`../../../looks/shrine.ts`: which tiles those are,
 * and what the rooms are lit and laid with.)
 */
import type { ZoneBuildContext } from '../types'
import { SHRINE_ROOMS } from '../../../looks/shrine'
import { Art, type Cards, tone } from '../pw/cards'
import { I } from '../pw/inks'
import { hang, rimmed, shadeUnder } from './put'

// ---- His book ------------------------------------------------------------------------------------------------------

/** A desk on one leg, of the same stone as the walls: the foot and the shaft. (It ends under the board, which hides where.) */
function deskFoot(): Art {
  const a = new Art(16, 9)
  a.rect(1, 5, 14, 4, I.dark).rect(2, 6, 12, 2, I.vi1).rect(2, 6, 12, 1, I.vi3)
  a.fill((x, y) => y < 6 && Math.abs(x - 8) < 3, (x) => tone([I.vi0, I.vi1, I.vi2, I.vi3], 0.9 - (x - 4.6) / 7.5, x | 0, 1))
  return a.rect(5, 2, 6, 1, I.dark).rect(5, 3, 6, 1, I.magL)
}
/** The book, open at a Tuesday: two pages of short lines in the same hand, and a ribbon. */
function openBook(): Art {
  const a = new Art(22, 14)
  a.rect(0, 0, 22, 14, I.dark).rect(1, 1, 20, 12, I.rd1)
  a.rect(2, 1, 9, 11, I.cr2).rect(11, 1, 9, 11, I.cr2)
  a.fill((x, y) => x > 8 && x < 14 && y > 1 && y < 12, (x, y) => tone([I.cr0, I.cr1, I.cr2], Math.abs(x - 11) / 3.2, x | 0, y | 0))
  // One line a day. The last of them is one word, and after it there is nothing.
  for (const [x, y, n] of [[3, 3, 6], [3, 5, 5], [3, 7, 6], [3, 9, 5], [13, 3, 6], [13, 5, 4]] as const) for (let i = 0; i < n; i++) if ((i * 7 + y) % 5) a.set(x + i, y, I.ink)
  a.rect(11, 1, 1, 11, I.kr2).rect(10, 9, 1, 5, I.magL)
  return a
}
/** The book, and a pencil that has been sharpened to next to nothing. */
export function lectern(cards: Cards, x: number, y: number, chunk: string) {
  shadeUnder(cards, x + 0.12, y + 0.35, y + 0.8, 0.76, { chunk })
  cards.stand(rimmed(deskFoot()), { x: x + 0.5, z: y + 0.78, y: 0, thick: 1, bare: 0, chunk, upright: true })
  const [w, back, front] = [0.58, y + 0.42, y + 0.94]
  const at = (h: number, z: number, dx: number) => [x + 0.5 + dx, h, z] as const
  cards.quad(openBook(), at(1.2, back, -w), at(0.9, front, -w), at(0.9, front, w), at(1.2, back, w), { bare: 0, chunk })
  const board = new Art(26, 18).rect(0, 0, 26, 18, I.cut).rect(1, 1, 24, 16, I.vi1).rect(1, 15, 24, 2, I.vi3)
  cards.quad(board, at(1.2, back - 0.03, -w - 0.08), at(0.84, front + 0.03, -w - 0.08), at(0.84, front + 0.03, w + 0.08), at(1.2, back - 0.03, w + 0.08), { bare: 0, chunk })
}

// ---- What else he left ---------------------------------------------------------------------------------------------

/** A hook by the door, and on the stones round it, where no soot came for forty-one years, what used to hang there. */
function hatHook(): Art {
  const a = new Art(15, 12)
  a.rows(0, 0, HAT.map(r => r.replace(/[^.]/g, 'x')), { x: I.vi2 }).over((_, y) => (y | 0) % 4 === 0, I.vi3).over((x, y) => (y | 0) % 4 === 3 || (x | 0) % 8 === ((y | 0) % 8 < 4 ? 2 : 6), I.vi1)
  return a.rows(5, 1, ['.kkk..', 'ks4sk.', '.k4k..', '.k4kkk', '.k4k4k', '.k444k', '..kkk.'], { k: I.dark, s: I.st3, 4: I.st4 })
}
/** (And there it hangs, then.) */
const HAT = [
  '.....kkkkk.....', '....kvpmpvk....', '....kwvmvVk....', '...kvwvvvVVk...', '...kvwvvvVVk...', '...kvvvvvVVk...',
  '...kbbbbbbBk...', '.kkkbbbbbbBkkk.', 'kvvvvvvvvvVVVVk', 'kVvvvvvvvVVVVVk', '.kkVVVVVVVVVkk.', '...kkkkkkkkk...',
]
function hat(): Art {
  return new Art(15, 12).rows(0, 0, HAT, { k: I.dark, p: I.magL, m: I.whtL, v: I.vi2, V: I.vi1, w: I.vi3, b: I.ambD, B: I.kr1 })
}

/** A kitchen chair with its back to the wall. The seat of it is worn as pale as the floor before it. */
function kitchenChair(): Art {
  const a = new Art(14, 17)
  a.rect(1, 0, 12, 9, I.dark).rect(2, 1, 10, 7, I.kr1).rect(2, 1, 10, 1, I.kr3).rect(2, 1, 1, 7, I.kr3).rect(11, 2, 1, 6, I.kr0)
  a.rect(4, 3, 6, 3, I.dark).rect(5, 3, 4, 2, I.vi0)
  a.rect(0, 8, 14, 5, I.dark).rect(1, 9, 12, 3, I.kr2).rect(1, 9, 12, 1, I.kr3).rect(4, 9, 6, 2, I.cr2)
  for (const x of [0, 10]) a.rect(x, 12, 4, 5, I.dark).rect(x + 1, 12, 2, 4, I.kr2).rect(x + 1, 12, 1, 4, I.kr3)
  return a.rect(4, 13, 6, 3, I.vi0).rect(4, 14, 6, 1, I.kr0)
}
/** Leant in the corner by it. Its handle is worn pale at one height. */
function broom(): Art {
  const a = new Art(11, 27)
  a.line(9, 0, 6, 17, I.dark, 4).line(9, 1, 6, 17, I.kr2, 2).line(8, 5, 7, 10, I.cr2, 2)
  a.poly([[2, 17], [9, 17], [11, 27], [0, 27]], I.dark).rect(3, 18, 5, 2, I.rd2)
  for (let y = 20; y < 26; y++) for (let x = 2 - ((y - 18) >> 2); x < 9 + ((y - 19) >> 2); x++) a.set(x, y, (x + (y >> 2)) % 3 ? I.kr3 : I.kr1)
  return a
}
/** Where his back was against the wall: rubbed pale. */
function leant(): Art {
  return new Art(18, 12).fill((x, y) => ((x - 9) / 9) ** 2 + ((y - 6) / 6) ** 2 < 1 && (x | 0) % 2 === (y | 0) % 2, (x, y) => (Math.hypot(x - 9, (y - 6) * 1.5) < 5 ? I.st4 : I.st3))
}

/** A suit of the guard's: helmet, plates, two arms. Nobody in it. */
const SUIT = ['.....rr.....', '....kkkk....', '...kSSsdk...', '...kSSsdk...', '...kkkkkk...', '...kssddk...', '.kkkkkkkkkk.', 'kSkSSSsddkSk', 'ksksSSsddksk', 'ksksSSsddkdk', 'kkkkrrrrkkkk', '..ksSkksdk..', '..ksSkksdk..', '..kkkkkkkk..']
/** A rail with `n` of them on it, all alike. */
function suits(n: number): Art {
  const a = new Art(n * 15 + 3, 18)
  a.rect(0, 0, a.w, 3, I.dark).rect(0, 1, a.w, 1, I.st4)
  for (let i = 0; i < n; i++) a.rows(i * 15 + 3, 3, SUIT, { k: I.dark, S: I.pl4, s: I.st4, d: I.st3, r: I.rd2 })
  return rimmed(a)
}
/** His own, between the two pillars, under a lamp: broader than theirs, of wood, with a name plate nobody has cleaned lately. There is nothing on it. */
function hisHanger(): Art {
  const a = new Art(30, 21)
  a.rect(8, 16, 14, 5, I.dark).rect(9, 17, 12, 3, I.ambD).rect(9, 17, 12, 1, I.ambL)
  for (const x of [11, 13, 14, 16, 18]) a.set(x, 18, I.kr0)
  a.rect(12, 0, 6, 3, I.dark).rect(13, 1, 4, 1, I.st4).line(15, 2, 15, 5, I.st4)
  a.poly([[15, 4], [29, 10], [29, 14], [26, 14], [15, 9.5], [4, 14], [1, 14], [1, 10]], I.dark)
  a.line(3, 11, 14, 6, I.kr3, 2).line(16, 6, 26, 11, I.kr2, 2)
  return a
}

/** His pencils: a stub a year, the first and longest to the left, on a cloth. The last ones he could hardly hold. */
function stubs(): Art {
  const a = new Art(92, 20)
  a.rect(0, 0, 92, 20, I.cut).rect(1, 1, 90, 18, I.rd1).rect(2, 2, 88, 16, I.rd0)
  for (let x = 3; x < 89; x += 3) a.set(x, 2, I.rd1).set(x, 17, I.rd1)
  const paint = [I.or2, I.rd2, I.gn2, I.or3, I.cyaD, I.vi3, I.or2, I.gn3]
  for (let i = 0; i < 41; i++) {
    const n = Math.max(2, Math.round(13 - i * 0.28 + ((i * 7) % 3) * 0.3))
    const x = 5 + i * 2
    a.rect(x, 16 - n, 1, n, paint[(i * 5) % 8]!).set(x, 16 - n, I.ink)
    if (n > 3) a.set(x, 17 - n, I.cr2).set(x, 15, I.rd3)
  }
  return a
}

/** G8.3 Dark Room wall sconce: five lit amber candle-beads, one soot-darkened broken sixth, one Side-B phosphor seventh. */
function sconce(kind: 'lit' | 'broken' | 'ghost'): Art {
  const a = new Art(9, 14)
  // Hammered iron wall mount & arm
  a.rect(3, 1, 3, 2, I.dark).rect(4, 1, 1, 2, I.st3)
  a.rect(3, 9, 3, 4, I.dark).rect(4, 9, 1, 3, I.st3)
  if (kind === 'broken') {
    // Soot-darkened empty sixth bracket tilted crookedly above chest '2'
    a.rect(2, 5, 5, 2, I.dark).rect(3, 5, 3, 1, I.vi1)
    a.set(2, 7, I.dark).set(6, 7, I.st2).set(5, 8, I.dark)
    return a
  }
  const glow = kind === 'ghost' ? I.cyaL : I.ambL
  const mid = kind === 'ghost' ? I.magL : I.ambD
  const frame = kind === 'ghost' ? I.cyaD : I.st4
  a.rect(1, 3, 7, 7, I.dark)
  a.rect(2, 3, 5, 1, frame).rect(2, 9, 5, 1, frame)
  a.rect(2, 4, 5, 5, mid)
  a.rect(3, 5, 3, 3, glow)
  a.set(4, 6, I.whtL)
  return a
}

/** Small brass lantern oil-can & folded wick-rag card left beside the Dark Room's north-west wall. */
function oilCan(): Art {
  const a = new Art(12, 10)
  // Folded cloth rag on the right
  a.rect(7, 6, 5, 4, I.dark).rect(8, 7, 3, 2, I.cr1).rect(8, 7, 2, 1, I.cr2)
  // Brass oil-can body + thin angled spout
  a.rect(2, 4, 5, 6, I.dark).rect(3, 5, 3, 4, I.ambD).rect(3, 5, 1, 3, I.ambL)
  a.line(2, 5, 0, 2, I.dark, 2).line(2, 5, 0, 2, I.st4, 1)
  a.rect(3, 2, 3, 2, I.dark).rect(4, 3, 1, 1, I.st3)
  return a
}

export function furnishShrine(ctx: ZoneBuildContext, cards: Cards): void {
  for (const { lamp, light } of Object.values(SHRINE_ROOMS)) if (light) ctx.addLight({ x: light[0], y: light[1], z: light[2], r: light[3], color: lamp, a: light[4], pulseAmp: 0.04, pulseHz: 0.3, phase: light[0], sideBBoost: 1.1 })
  // The spikes light themselves, a little, and nothing else does that room.
  for (const [x, y] of [[34, 39], [46, 39], [34, 45], [46, 45]] as const) ctx.addLight({ x, y, z: 0.1, r: 4, color: SHRINE_ROOMS['2,3']!.lamp, a: 1.4, pulseAmp: 0.1, pulseHz: 0.9, phase: x + y, sideBBoost: 1.1 })

  lectern(cards, 26, 44, '1,3')
  hang(cards, hatHook(), 21.95, 37, 0.32, { chunk: '1,3', side: 'A' })
  hang(cards, rimmed(hat()), 21.9, 37, 0.24, { chunk: '1,3', side: 'B', off: 0.06 })

  hang(cards, leant(), 18.2, 25, 0.62, { chunk: '1,2' })
  shadeUnder(cards, 18.3, 25.06, 25.5, 0.86, { chunk: '1,2' })
  cards.stand(rimmed(kitchenChair()), { x: 18.72, z: 25.42, y: 0, thick: 1, bare: 0, chunk: '1,2' })
  cards.stand(rimmed(broom()), { x: 19.55, z: 25.26, y: 0, thick: 1, bare: 0, chunk: '1,2' })

  hang(cards, suits(3), 2.6, 13, 0.1, { chunk: '0,1' })
  hang(cards, suits(3), 10.4, 13, 0.1, { chunk: '0,1' })
  hang(cards, rimmed(hisHanger()), 7, 13, 0.04, { chunk: '0,1', off: 0.05 })

  cards.lay(stubs(), { x: 8, z: 37.95, y: 0.02, thick: 0, bare: 0, chunk: '0,3' })

  // G8.3 Dark Room ('2,1'): seven wall-sconce lantern niches along north wall y = 13 (no room floodlight!).
  const litSconce = rimmed(sconce('lit'))
  for (const sx of [34.4, 36.2, 38.0, 39.8, 41.6] as const) {
    hang(cards, litSconce, sx, 13, 0.34, { chunk: '2,1', off: 0.05 })
    ctx.addLight({ x: sx, y: 13.3, z: 0.85, r: 1.55, color: '#ffb45c', a: 0.28, pulseAmp: 0.1, pulseHz: 1.1, phase: sx, sideBBoost: 1.1 })
  }
  // Broken soot-darkened sixth sconce directly above chest '2' (where the sixth lamp would be)
  hang(cards, rimmed(sconce('broken')), 43.4, 13, 0.34, { chunk: '2,1', off: 0.05 })
  // Seventh lamp: Side-B phosphor glass lantern glowing softly only when flipping to Side B ("then")
  hang(cards, rimmed(sconce('ghost')), 45.2, 13, 0.34, { chunk: '2,1', side: 'B', off: 0.06 })
  ctx.addLight({ x: 45.2, y: 13.3, z: 0.85, r: 3.1, color: '#5cf8e0', a: 0.025, pulseAmp: 0.08, pulseHz: 0.9, phase: 4.5, sideBBoost: 16 })
  // Spilled brass oil-can & wick-rag card by the north-west wall
  shadeUnder(cards, 33.1, 13.15, 13.55, 0.72, { chunk: '2,1' })
  cards.stand(rimmed(oilCan()), { x: 33.45, z: 13.45, y: 0, thick: 1, bare: 0, chunk: '2,1' })
}
