import { type Look, ramp } from './base'

/** Every look with inks of its own. A `MapDef.look` without a row here is painted as the coast is. The far maps' come with them (`addLooks`, `../../dungeonChunk.ts`), the cave's with the paper view. */
const LOOKS: Record<string, Look> = {
  // The coast, whose inks they all start from. (Up the middle of HOLLOW GRAVES one looks at what is written over the door.)
  coast: { gaze: (x, y) => 3 * ramp(91, 94, x) * ramp(13, 9, y) },
  // The Wildwood's deeper night: darker grass, more moonlit crowns.
  wild: { fireflies: 1, moonlit: 4 / 7, open: { g0: '#1b4260', g1: '#234f6c', g2: '#132f48' } },
}

export function addLooks(looks: Readonly<Record<string, Look>>) { Object.assign(LOOKS, looks) }

const PLAIN: Look = {}
export const lookOf = (look: string | undefined): Look => (look && LOOKS[look]) || PLAIN
