/**
 * The ONE place a dungeon's sprite rows are spread. A new dungeon's rows: one import and one spread here, nowhere
 * else, and never in `sprites.ts` (that is the home page's table).
 *
 * These come with the dungeons' maps, as a chunk: `dungeonChunk.ts` adds them to the table (`addSprites`) as it loads,
 * which is before a door opens in the game, and at once for `world/index.ts` (tests, labs, the stage). A
 * picture that is seen outside a dungeon (a treasure's icon) does not belong here: it goes in a file `sprites.ts`
 * spreads.
 */
import { FOE_ROWS } from './foes'
import { FOLK_ROWS } from './folk/paperFolk'
import { LAB_ROWS } from './spritesLab'

export const DUNGEON_SPRITES: Record<string, string[]> = { ...FOE_ROWS, ...FOLK_ROWS, ...LAB_ROWS }
