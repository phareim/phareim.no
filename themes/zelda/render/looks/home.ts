/**
 * Places somebody lives in: which of their tiles `../paper/zones/rooms/homes.ts` stands up itself. (They come with the
 * rooms' cards, `../paper/zones/rooms.ts`: until those are here a table is a table.)
 */
import type { Look } from './base'

/** The Keeper's hut. */
export const HUT: Look = {
  zone: (t, tx) => t === 'n' && tx > 6,
}

/** The two labs, where somebody sleeps in them: the DORMS' six bunks. (All four maps wear one look; no other has a bench on these tiles.) */
export const LAB: Look = {
  zone: (t, tx, ty) => t === 'n' && tx < 16 && ((ty === 13 && tx !== 7) || (ty === 19 && tx < 6)),
}
