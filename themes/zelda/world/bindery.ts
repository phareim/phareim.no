/**
 * THE BINDERY (`bindery`): the binder's house in the Paperwood's left reel (docs/worlds/paperwood.md). FOLIO is writing
 * THE DEED OF ALMA and was not there. Five hooks on the wall fill as his pages come home, wherever he is standing.
 *
 * On Side B it is the crew's camp the night before, and nobody is in: the binder and his cat are people of now
 * (`hide: { view: 'iso' }`), and what the book lies on is a crate with a map on it.
 */
import type { MapDef, TalkBranch } from '../types'

/** The pages, by the hook each hangs on (x along the wall). */
const HOOKS = [3, 5, 7, 9, 11]
const PAGES = HOOKS.map((_, i) => `took:pw.page${i + 1}`)
const SEWN = 'got:folio:heartPiece'

const FOLIO: TalkBranch[] = [
  { when: { flags: ['pw.done', SEWN] }, lines: ['FOLIO: SHE CAME IN PERSON. SHE READ ALL OF IT, STANDING UP. SHE CORRECTED THE SWORDS.'] },
  { when: { flag: SEWN }, lines: ['FOLIO: IT NEEDS AN ENDING. THEY ALL DIE IS TRADITIONAL. I AM OPEN TO OTHER IDEAS.'] },
  {
    when: { flags: PAGES }, give: 'heartPiece',
    lines: [
      'FOLIO: ALL FIVE. STAND CLEAR WHILE I SEW. MEN HAVE BEEN BOUND INTO WORSE BOOKS.',
      'FOLIO: THE DEED OF ALMA. I LEFT OUT THE DULL PARTS. ALSO THE POND.',
      'FOLIO: THIS FELL OUT OF THE BINDING. IT IS BEATING. PAPER SHOULD NOT DO THAT. TAKE IT AWAY.',
    ],
  },
  ...PAGES.map((flag): TalkBranch => ({
    when: { flag },
    lines: ['FOLIO: ONE OF MINE! AND SOMEBODY HAS BEEN AT IT WITH A PENCIL. SOMEBODY ALWAYS HAS.', 'FOLIO: THERE WERE FIVE.'],
  })),
  {
    lines: [
      'FOLIO: COME IN, COME IN. I AM WRITING THE ONE TRUE CHRONICLE OF THE DEED.',
      'FOLIO: NO, I WAS NOT THERE. A CHRONICLER KEEPS A PROPER DISTANCE.',
      'FOLIO: THE NIGHT THE SUN STUCK, A WIND OUT OF THE ROAD TOOK FIVE PAGES.',
      'FOLIO: BRING THEM, AND I WILL PUT YOU IN IT. TALLER.',
    ],
  },
]

export const BINDERY: MapDef = {
  id: 'bindery',
  name: 'THE BINDERY',
  kind: 'interior',
  track: 'paperwood',
  look: 'paper',
  resume: true,
  rows: [
    '##############',
    '#[..........[#',
    '#[..........[#',
    '#...f........#',
    '#..nnn....b..#',
    '#............#',
    '#o....,,....o#',
    '#.....,,.c...#',
    '#nn...,,...nn#',
    '#.....,@.....#',
    '#######D######',
  ],
  // A page a hook.
  stamps: HOOKS.map((x, i) => ({ flag: PAGES[i]!, at: [x], ch: '^' as const })),
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'paperwood', entry: 'binderyDoor' } },
    f: { ent: { t: 'npc', id: 'folio', look: 'folio', dir: 'down', hide: { view: 'iso' }, talk: FOLIO } },
    c: { ent: { t: 'npc', id: 'stamp', look: 'stamp', dir: 'down', hide: { view: 'iso' }, talk: [{ lines: ['(THE CAT HAS A SCALLOPED EDGE. IT IS WORTH FORTY ØRE, AND KNOWS IT.)'] }] } },
    // The book on its stand; and, then, the plan on its crate.
    b: {
      ent: {
        t: 'sign',
        lines: ['(AN EMPTY COVER. ON THE SPINE, IN GOLD: THE DEED OF ALMA. BELOW THAT: CONTAINS FENCING.)'],
        alt: [
          { when: { view: 'iso' }, lines: ['(A PLAN, IN THREE HANDS. STEP ONE: GO IN. STEP TWO HAS BEEN CROSSED OUT.)'] },
          { when: { flags: ['pw.done', SEWN] }, lines: ['(THERE IS A SIXTH PAGE NOW, IN PENCIL. IT SAYS: AND THEN SOMEBODY WENT AND GOT HER.)'] },
          { when: { flag: SEWN }, lines: ['(FIVE PAGES. THE MARGINS ARE FULL OF PENCIL.)'] },
        ],
      },
    },
  },
}
