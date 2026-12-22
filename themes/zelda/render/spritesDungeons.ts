/**
 * The ONE place a dungeon's sprite rows are spread. A new dungeon's rows: one import and one spread here, nowhere
 * else, and never in `sprites.ts` (that is the home page's table).
 *
 * These come with the dungeons' maps, as a chunk: `dungeonChunk.ts` adds them to the table (`addSprites`) as it loads,
 * which is before a door opens in the game, and at once for `world/index.ts` (tests, labs, the stage). A
 * picture that is seen outside a dungeon (a treasure's icon) does not belong here: it goes in a file `sprites.ts`
 * spreads. (The understory, today's only dungeon, has no picture of its own yet.)
 */
export const DUNGEON_SPRITES: Record<string, string[]> = {}
