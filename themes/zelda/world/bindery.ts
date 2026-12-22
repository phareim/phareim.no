/**
 * THE BINDERY (`bindery`): the binder's house in the Paperwood's left reel, and FOLIO, who is writing THE DEED OF ALMA
 * and was not there (docs/worlds/paperwood.md). A shell for now: the room, its door, Folio, his cat and the book's stand.
 */
import type { MapDef } from '../types'

export const BINDERY: MapDef = {
  id: 'bindery',
  name: 'THE BINDERY',
  kind: 'interior',
  track: 'paperwood',
  look: 'paper',
  resume: true,
  rows: [
    '##############',
    '#MM..M..M..MM#',
    '#............#',
    '#...f........#',
    '#nnn......b..#',
    '#............#',
    '#o....,,....o#',
    '#.....,,.c...#',
    '#o....,,....o#',
    '#.....,@.....#',
    '#######D######',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'paperwood', entry: 'binderyDoor' } },
    f: { ent: { t: 'npc', id: 'folio', look: 'folio', dir: 'down', talk: [{ lines: ['FOLIO: COME IN, COME IN. I AM WRITING THE ONE TRUE CHRONICLE OF THE DEED.', 'FOLIO: NO, I WAS NOT THERE. A CHRONICLER KEEPS A PROPER DISTANCE.'] }] } },
    c: { ent: { t: 'npc', id: 'stamp', look: 'stamp', dir: 'down', talk: [{ lines: ['(THE CAT HAS A SCALLOPED EDGE. IT IS WORTH A GOOD DEAL, AND KNOWS IT.)'] }] } },
    b: { ent: { t: 'sign', lines: ['(AN EMPTY COVER. ON THE SPINE, IN GOLD: THE DEED OF ALMA. BELOW THAT: CONTAINS FENCING.)'] } },
  },
}
