import type { Look } from './base'
import { PAPER } from './paper'
import { UNDERSTORY } from './understory'

/** Every look with inks of its own. A `MapDef.look` without a row here is painted as the coast is. */
const LOOKS: Readonly<Record<string, Look>> = {
  wild: { fireflies: 1 },
  paper: PAPER,
  understory: UNDERSTORY,
}

const PLAIN: Look = {}
export const lookOf = (look: string | undefined): Look => (look && LOOKS[look]) || PLAIN
