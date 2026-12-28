/**
 * The Neon Shrine: a 3×4 grid of 16×12 camera rooms (48×48 tiles). Walking
 * through a doorway scrolls the camera to the next room, LTTP style.
 *
 *   (1,0) BOSS — the Static King
 *   (0,1) Miniboss (Chrome Knight → Big Key)   (1,1) Ante (disc switch, big-key door)   (2,1) Dark room (key 2)
 *   (0,2) Crystal room (Prism Disc)            (1,2) Hub (locked door west)              (2,2) Block puzzle (gate north)
 *   (0,3) Secret (bomb the west wall)          (1,3) Entry (stairs out)                  (2,3) Spikes + bats (key 1)
 */
import type { MapDef } from '../types'

export const SHRINE: MapDef = {
  id: 'shrine',
  name: 'THE NEON SHRINE',
  kind: 'dungeon',
  track: 'dungeon',
  cell: { w: 16, h: 12 },
  cells: {
    '1,0': {
      track: 'boss',
      events: [
        {
          when: { notFlag: 'boss' },
          lines: ['THE STATIC KING. HE DOES NOT SPEAK. THE STATIC IS HIS VOICE.'],
          set: 'king.met',
        },
        // He fell before the Gate in the Deep Lab was shut: the prism waits for it.
        {
          when: { flags: ['boss'], not: ['gateShut'] },
          lines: [
            'THE STATIC KING FALLS. THE SUN PRISM FLICKERS ON ITS PEDESTAL, DARK.',
            'HIS DOOR IS STILL OPEN: THE DEEP LAB, WEST IN THE WILDWOOD. SHUT IT, THEN COME BACK FOR THE PRISM.',
          ],
          set: 'king.warned',
        },
      ],
    },
    '2,1': { dark: true },
  },
  // He puts it back. The first picture says nothing, and nobody may hurry it the first time.
  finale: {
    cell: '1,0', set: 'won', when: { item: 'prism' }, track: 'ending',
    steps: [
      { picture: 'sun.last', hold: 8.4, least: 6.6 },
      { picture: 'sun.beach', wait: 2, rest: 1.2, lines: ['(THE BEACH CLAPS. ONE OF THEM SLEEPS THROUGH IT.)'] },
      { picture: 'sun.market', wait: 3.2, rest: 1, lines: ['VENDOR: ...OH. SO THAT IS WHAT THE LAMPS ARE FOR.'] },
      { picture: 'sun.keeper', wait: 3, rest: 1.4, lines: ['KEEPER: 20:33.'] },
      { picture: 'sun.luna', wait: 2.6, rest: 4, lines: ['LUNA: IT IS DARK. IT IS SUPPOSED TO BE DARK.', 'LUNA: ...IS IT ALWAYS THIS BIG?'] },
    ],
  },
  rows: [
    '################################################',
    '#################t....I..I....t#################',
    '#################..............#################',
    '#################..............#################',
    '#################..............#################',
    '#################.......Q......#################',
    '#################..............#################',
    '#################..............#################',
    '#################.....h..Y.....#################',
    '#################......k.......#################',
    '#################t.......z....t#################',
    '#######################..#######################',
    '#######################KK#######################',
    '#t....I..I....t##t.....PP.....t##..............#',
    '#..............##......PP......##..............#',
    '#..............##~~~~~~..~~~~~~##...a......a...#',
    '#..............##~~c~~~..~~~~~~##..............#',
    '#.......N......##~~~~~~..~~~~~~##......2.......#',
    '#..............##..............##..............#',
    '#.......3......##.E..........E.##...s......s...#',
    '#..............##..............##..............#',
    '#..............##..o........o..##..............#',
    '#t............t##t............t##..............#',
    '#######..##############..##############..#######',
    '#######LL##############..##############gX#######',
    '#......CC......##t....#..#..◇9t##..............#',
    '#......CC......##..w..#..#..◇..##..............#',
    '#..............##..o.....#□□#####...I......I...#',
    '#PPPPP.........##......II......##.....b........#',
    '#P...P..........L......II......................#',
    '#P.B.P.....c....L..........................I...#',
    '#P...P.........##..s........s..##.........IjI..#',
    '#PPPPP.........##..............##...I..........#',
    '#.....e....e...##o....#..#....o##..............#',
    '#..o........o..##t....#..#....t##..............#',
    '#######################..##############..#######',
    '#######################..##############..#######',
    '#..............##t............t##..............#',
    '#.o..........o.##..o........o..##.xx........xx.#',
    '#..............##..............##.x..........x.#',
    '#......::......##....I....I....##......a.......#',
    '#.....:5:.......%...................a......a...#',
    '#......::.......%..e........e..................#',
    '#..............##....I....I....##......1.......#',
    '#.o....8.....o.##..............##.x..........x.#',
    '#..............##..o...@....o..##.xx........xx.#',
    '#..............##t.....VV.....t##..............#',
    '################################################',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
    'V': { tile: '>', ent: { t: 'warp', to: 'overworld', entry: 'shrine' } },
    '1': { ent: { t: 'chest', id: 'shrine.key1', item: 'smallKey', appear: { clear: true } } },
    '2': { ent: { t: 'chest', id: 'shrine.key2', item: 'smallKey', appear: { clear: true } } },
    '3': { ent: { t: 'chest', id: 'shrine.bigkey', item: 'bigKey', big: true, appear: { flag: 'miniboss' } } },
    'B': { ent: { t: 'chest', id: 'shrine.disc', item: 'disc', big: true } },
    '5': { ent: { t: 'item', id: 'shrine.piece', item: 'heartPiece' } },
    '8': { ent: { t: 'chest', id: 'shrine.secret', item: 'bits50' } },
    '9': { ent: { t: 'chest', id: 'shrine.sideb', item: 'heartPiece' } },
    'k': {
      ent: {
        t: 'item', id: 'shrine.cassette', item: 'cassette',
        appear: { flags: ['boss'], not: ['item:cassette'] },
        lines: [
          'YOU GOT THE B-SIDE!',
          "(IT FELL FROM THE KING'S CROWN. WARM PLASTIC, ONE TAB BROKEN OFF.)",
          'PRESS {VIEW} TO TURN THE TAPE OVER. SIDE A IS NOW. SIDE B IS THEN.',
        ],
      },
    },
    'w': { ent: { t: 'npc', id: 'then.shrine.guard', look: 'guard', dir: 'down', ghost: true, talk: [] } },
    'g': { tile: 'X', ent: { t: 'gate', open: { plates: ['push'] } } },
    'j': { tile: '_', ent: { t: 'plate', id: 'push' } },
    'N': { ent: { t: 'enemy', kind: 'knight', once: 'miniboss', dir: 'down' } },
    'Q': { ent: { t: 'enemy', kind: 'king', once: 'boss' } },
    'h': { ent: { t: 'item', id: 'shrine.container', item: 'heartContainer', appear: { flag: 'boss' } } },
    'Y': { ent: { t: 'item', id: 'shrine.prism', item: 'prism', appear: { flags: ['boss', 'gateShut'] } } },
    'E': { tile: 'I', ent: { t: 'enemy', kind: 'eye' } },
    'e': { ent: { t: 'enemy', kind: 'blob' } },
    'a': { ent: { t: 'enemy', kind: 'bat' } },
    's': { ent: { t: 'enemy', kind: 'skull' } },
    // (No way leads here: saves made under the pedestal continue at it, `atlas.ts`.)
    'z': { ent: { t: 'entry', id: 'lid', dir: 'down' } },
  },
}
