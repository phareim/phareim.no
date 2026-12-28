import type { Look } from './base'

/** The Shrine: what `../paper/zones/rooms/shrineRooms.ts` stands up itself. (It comes with the rooms' cards: until those are here a sign is a sign.) */
export const SHRINE: Look = {
  zone: (t, tx, ty) => t === 'S' && tx === 26 && ty === 44,
}
