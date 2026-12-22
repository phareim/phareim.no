/**
 * The people of the far maps (`NpcLook`): the three heads, the bridge, the folk of folded paper, Folio, Stamp, Bert
 * after, Lord Overdub as the decks show him, and the machine with four pins. Rows `<look>_0`, `<look>_1` (16 wide, or larger with `big`), and what
 * else they are in a `FolkPic` (`../pics.ts`). (Alma, Mossa at nineteen and Bo at thirty are also seen by the decks of
 * the old places, so theirs are in `../spritesTape.ts`, with the machine itself.) Placeholders.
 */
import type { NpcLook } from '../../types'
import type { FolkPic } from '../pics'
import { folk } from '../foes/borrow'

export const FOLK_ROWS: Record<string, string[]> = {
  ...folk('robot', 'headErase', { p: 'r', P: 'R' }),
  ...folk('robot', 'headRecord', { p: 'o', P: 'i' }),
  ...folk('robot', 'headPlay', { p: 'l', P: 'L' }),
  ...folk('troll', 'bridge', { x: 'n', X: 'N', d: 'n' }),
  ...folk('guard', 'papersoldier', { b: 'w', B: 'W', g: 'w', G: 'W' }),
  ...folk('cat', 'paperboat', { o: 'w', O: 'W' }),
  ...folk('keeper', 'folio', { v: 'n', V: 'N' }),
  ...folk('cat', 'stamp', { o: 'c', O: 'C' }),
  ...folk('sleeper', 'bert', { p: 'v', P: 'V' }),
  ...folk('robot', 'fourtrack', { p: 'k', P: 'K' }),
  ...folk('petter', 'overdub', { u: 'k', c: 'p', b: 'K', B: 'K' }),
}

export const FOLK_PICS: Partial<Record<NpcLook, FolkPic>> = {
  bridge: { big: true },
  headErase: { light: (x, y) => ({ x, y: y - 0.8, r: 1.4, color: '#ff3b5c', a: 0.6 }) },
  headRecord: { light: (x, y) => ({ x, y: y - 0.8, r: 1.4, color: '#ff8a3d', a: 0.6 }) },
  headPlay: { light: (x, y) => ({ x, y: y - 0.8, r: 1.4, color: '#b6ff4a', a: 0.6 }) },
}
