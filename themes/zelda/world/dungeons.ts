/**
 * The far maps: the Paperwood, its house and what lies under it. The browser fetches them as a chunk of their own, with their pictures (`dungeonChunk.ts`,
 * `dungeonLoad.ts`), so a visitor who only walks the town downloads none of it; `world/index.ts` (tests, labs, the
 * stage) holds it from the start.
 *
 * A new map of the chunk: one import and one line here. Nowhere else. (Its sprite rows: `render/spritesDungeons.ts`;
 * its foes' brains: `engine/foes/`.) (A chest or floor item that pays bits also takes a line in `dungeon-bits.ts`.) A
 * map belongs here when a reload continues in it (`resume` or `away`), it holds no `exit`, and every way into it from
 * the first world is a warp: a door can be held dark while the map comes, an open edge of the atlas cannot.
 */
import type { MapDef } from '../types'
import { BINDERY } from './bindery'
import { PAPERWOOD } from './paperwood'
import { SPINE } from './spine'
import { UNDERSTORY } from './understory'

export const DUNGEONS: Record<string, MapDef> = {
  paperwood: PAPERWOOD,
  bindery: BINDERY,
  spine: SPINE,
  understory: UNDERSTORY,
}
