/** The labs' own pictures on Side B, for `spritesDungeons.ts`: SUBJECT L's block as a ghost (look `psiblock`), the guard who watched her, and a tank with nothing in it. */
import type { Rows } from './spritesWildKit'
import { PROPS_A } from './spritesWildProps'

// Light goes for everything here (`sheet.ts` `ghostSprite`): a cut edge, a lid, a front, and on it her moon, brightest of all.
const block = (moon: string, halo: string): Rows => [
  'wwwwwwwwwwwwwwww',
  'wGGGGGGGGGGGGGGw',
  'wGGGGGGGGGGGGGGw',
  'wGGGGGGGGGGGGGGw',
  'wkkkkkkkkkkkkkkw',
  'wuuuuuuuuuuuuuuw',
  'wuuuuhhhhhuuuuuw',
  'wuuuhhmmmhhuuuuw',
  'wuuuhmmmhhuuuuuw',
  'wuuuhmmhuuuuuuuw',
  'wuuuhmmhuuuuuuuw',
  'wuuuhmmmhhuuuuuw',
  'wuuuhhmmmhhuuuuw',
  'wuuuuhhhhhuuuuuw',
  'wuuuuuuuuuuuuuuw',
  'wkkkkkkkkkkkkkkw',
  'wwwwwwwwwwwwwwww',
].map(r => r.replace(/m/g, moon).replace(/h/g, halo))

/** The guard, bent down to somebody small, with something in his hand. */
const guardBends: Rows = [
  '................',
  '................',
  '................',
  '......kkkkkk....',
  '.....kssssssk...',
  '....ksssssssSk..',
  '....kkkkkkkkkkk.',
  '..kkkssssssSk...',
  '.kuuukksKsKk....',
  'kuuuuuukssk.....',
  'kuuuuuuukkkkkkk.',
  'kuuuuuuuusskeek.',
  '.kuuuuuuukkkeek.',
  '.kuuKkuuuk..kk..',
  '.kKKk.kKKk......',
  '.kkkk.kkkkk.....',
]

/** The liquid and what was in it are gone: dark glass, and one streak of light down it. */
const DRY: Record<string, string> = { t: 'K', T: 'K', c: 'G', C: 'K', q: 'G', w: 'g', l: 'G' }

export const LAB_ROWS: Record<string, Rows> = {
  psiblock_0: block('w', 'u'),
  psiblock_1: block('w', 'G'),
  guard_use: guardBends,
  prop_tank_dry: PROPS_A.prop_tank_0!.map((row, y) => (y < 4 ? row : row.replace(/[tTcCqwl]/g, ch => DRY[ch]!))),
}
