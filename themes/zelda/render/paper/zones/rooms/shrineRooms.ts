/**
 * The Shrine is switched off, and somebody kept it for forty-one years: what he left lying about in its rooms, in cards
 * (`../pw/`), each on a tile that is in the way already or on a wall. (`../../../looks/shrine.ts`: which tiles those are,
 * and what the rooms are lit and laid with.)
 */
import type { ZoneBuildContext } from '../types'
import { Art, type Cards, tone } from '../pw/cards'
import { I } from '../pw/inks'
import { rimmed, shadeUnder } from './put'

// ---- His book ------------------------------------------------------------------------------------------------------

/** A desk on one leg, of the same stone as the walls: the foot, the shaft, and the lip a book rests on. */
function deskFoot(): Art {
  const a = new Art(16, 14)
  a.rect(1, 10, 14, 4, I.dark).rect(2, 11, 12, 2, I.vi1).rect(2, 11, 12, 1, I.vi3)
  a.fill((x, y) => y < 11 && Math.abs(x - 8) < 3.6 - Math.sin((y / 11) * Math.PI) * 1.2, (x) => tone([I.vi0, I.vi1, I.vi2, I.vi3], 0.9 - (x - 4.6) / 7.5, x | 0, 1))
  return a.rect(4, 4, 8, 1, I.dark).rect(4, 5, 8, 1, I.magL)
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

export function furnishShrine(_ctx: ZoneBuildContext, cards: Cards): void {
  lectern(cards, 26, 44, '1,3')
}

