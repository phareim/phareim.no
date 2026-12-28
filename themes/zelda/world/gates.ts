/**
 * The gates: the two ways on foot from the hand-made coast and the Wildwood into the Paperwood north of them
 * (`docs/worlds/atlas.md`). Each is a short road between two lamp posts with a warden who stands aside only for
 * THE B-SIDE. Both ends name the same entry, `gate-<id>`: the hand-made map has it just inside its warp tile, the
 * wood has it just inside the warp on its rim, at the gate's place on the world's grid. A save can continue at
 * either end, so a gate's id is never renamed or removed.
 *
 * (No imports from the maps: they all read this file.)
 */
import type { Mark, TalkBranch } from '../types'

export interface Gate {
  /** Stable: names the entry on both sides (`gate-<id>`). Never rename or remove: saves continue there. */
  id: string
  /** The map it leads into. */
  land: string
  /** The hand-made map it leads back to. */
  home: 'overworld' | 'wildwood'
}

export const GATES: Gate[] = [
  // North out of Whisper Woods, past a boulder.
  { id: 'fell', land: 'paperwood', home: 'overworld' },
  // North out of the Wildwood's Riddle Grove.
  { id: 'quarry', land: 'paperwood', home: 'wildwood' },
]

const gate = (id: string): Gate => {
  const g = GATES.find(x => x.id === id)
  if (!g) throw new Error(`no gate ${id}`)
  return g
}

/** What either warden says to one who has won THE B-SIDE and left it lying: where, before anything else he has to say. */
export const LEFT_BEHIND: TalkBranch[] = [
  {
    when: { flags: ['boss'], not: ['item:cassette', 'gateShut'] },
    lines: [
      'WARDEN: THE KING IS DOWN? ODD. NOBODY HAS TOLD THE GATE.',
      'WARDEN: HE WILL HAVE DROPPED SOMETHING. THEY ALWAYS DO. LOOK AGAIN IN THE SHRINE.',
    ],
  },
  {
    when: { flags: ['gateShut'], not: ['item:cassette'] },
    lines: [
      'WARDEN: THE DOOR UNDER THE DEEP LAB IS SHUT? ODD. NOBODY HAS TOLD THIS ONE.',
      'WARDEN: SOMETHING WILL HAVE COME LOOSE DOWN THERE. IT ALWAYS DOES. GO BACK AND LOOK.',
    ],
  },
]

/** A gate's warp tile on its hand-made map: into its land, at the gate. */
export function gateWarp(id: string): Mark {
  return { ent: { t: 'warp', to: gate(id).land, entry: `gate-${id}` }, tile: ',' }
}

/** A gate's warp tile on its land's rim: back to the hand-made map, at the gate. */
export function gateHome(id: string): Mark {
  const g = gate(id)
  return { ent: { t: 'warp', to: g.home, entry: `gate-${id}` }, tile: ',' }
}
