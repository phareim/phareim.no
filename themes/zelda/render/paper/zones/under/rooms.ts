/** The twelve rooms' scenery, by room: west to east, north to south (`world/understory.ts`). */
import { furnishTiles } from './furniture'
import { blanks, corner, faint, landing, listening, machine, typing } from './scenes'
import { armoury, cuttings, foot, pond, twoHander } from './scenes2'
import { RoomSet, type RoomCtx } from './set'

const ROOMS: ReadonlyArray<{ paint(set: RoomSet): void; flags?: readonly string[]; tiles?: Parameters<typeof furnishTiles>[1] }> = [
  { paint: corner }, { paint: blanks }, { paint: listening }, { paint: machine, flags: ['under.machine', 'pw.done'] },
  { paint: faint }, { paint: landing }, { paint: twoHander }, { paint: armoury },
  { paint: cuttings }, { paint: foot, tiles: { shelf: 'racks' } }, { paint: pond }, { paint: typing, tiles: { sign: 'machine' } },
]

/** The flags a room's picture depends on. */
export const ROOM_KEYS: ReadonlyArray<readonly string[]> = ROOMS.map(r => r.flags ?? [])

export function furnish(i: number, room: RoomCtx) {
  ROOMS[i]?.paint(new RoomSet(room))
  furnishTiles(room, ROOMS[i]?.tiles)
  room.stage.finish()
}
