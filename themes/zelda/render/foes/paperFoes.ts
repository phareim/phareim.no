/**
 * Pictures of the Paperwood's small foes (`../../engine/foes/paperFoes.ts`): sprite rows here (16 wide, the letters of
 * `PAL`), what else they are in a `FoePic` (`../pics.ts`). Placeholders: older foes' shapes in the wood's colours.
 */
import type { FoePic } from '../pics'
import { bob, recolour, tint } from './borrow'

const PAPER = { g: 'w', G: 'W', b: 'w', B: 'W' }

export const PAPER_FOE_ROWS: Record<string, string[]> = {
  ...recolour('crab', 'silverfish', { p: 'W', P: 'g', o: 'W', O: 'g', r: 'g' }),
  ...bob('bat', 'crane', { v: 'w', V: 'W', p: 'c', P: 'C' }),
  ...recolour('toad', 'tapeworm', { f: 'K', F: 'k', l: 'n', L: 'N' }),
  ...recolour('wraith', 'hiss', { v: 'g', V: 'G' }),
  ...tint('guard', 'paperguard', PAPER),
}

export const silverfish: FoePic = {}
export const crane: FoePic = { flies: true }
export const tapeworm: FoePic = {}
export const paperguard: FoePic = {}
/** There on Side B only. */
export const hiss: FoePic = {
  hidden: (_e, s) => s.view !== 'iso',
  flies: true,
  light: e => ({ x: e.x, y: e.y - 0.5, r: 1.8, color: '#cfc6ff', a: 0.6 }),
}
