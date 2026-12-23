import type { Look } from './base'

/** Every look with inks of its own. A `MapDef.look` without a row here is painted as the coast is. The far maps' come with them (`addLooks`, `../../dungeonChunk.ts`), the cave's with the paper view. */
const LOOKS: Record<string, Look> = {
  wild: { fireflies: 1 },
}

export function addLooks(looks: Readonly<Record<string, Look>>) { Object.assign(LOOKS, looks) }

const PLAIN: Look = {}
export const lookOf = (look: string | undefined): Look => (look && LOOKS[look]) || PLAIN
