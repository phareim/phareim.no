/**
 * LORD OVERDUB's picture (`../../engine/foes/overdub.ts`). His sprites are `overdubFight_*`: `overdub_0`, `overdub_1` are
 * the ghost of the decks (`../folk/paperFolk.ts`). A placeholder.
 */
import type { FoePic } from '../pics'
import { tint } from './borrow'

export const OVERDUB_ROWS: Record<string, string[]> = tint('petter', 'overdubFight', { u: 'k', w: 'W', c: 'p', b: 'K', B: 'K', n: 'g', N: 'G' })

export const overdub: FoePic = {
  prefix: 'overdubFight',
  light: e => ({ x: e.x, y: e.y - 0.5, r: 3, color: '#ff2fa0', a: 0.6 }),
}
