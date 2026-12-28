/**
 * Horizon Lab: Project Horizon's building in the Wildwood, two floors of
 * 3×3 camera rooms. The power is off: its breaker is down on B1, behind a
 * locked door and pink crystal blocks that only drop when the switch up in
 * the stairwell turns the whole lab cyan. With the power on, the lobby's
 * shutter opens onto the hub. East, Luna slides a psi block onto a plate;
 * the LLAMA guards the grappling hook. The hub's shaft drops to a sealed
 * room on B1 (the second key), the dorms hold Toby's walkie-talkie behind
 * cyan blocks, and the coolant vault is crossed hook by hook to the big key.
 * MISTRAL waits north of the hub.
 *
 * Side B of both labs is not forty years ago but the night the sun stuck, a Tuesday: the door was opened, SUBJECT L left,
 * and somebody pulled the breaker. What is written there was written that night, and nothing in here carries a year.
 * SHIFT 44's few notes, here and in `lab2.ts`, are one man's, and so are the bunk and the crossword. The hero may meet him
 * elsewhere; nothing in the game says that it is he, and no QUEST line or BOOK page may either.
 *
 *   floor 1 (lab1)                      B1 (lab1b)
 *   (0,0) vault   (1,0) MISTRAL (2,0) LLAMA      ·        ·         ·
 *   (0,1) dorms   (1,1) hub     (2,1) psi room   ·     (1,1) shaft     ·
 *   (0,2) security(1,2) lobby   (2,2) stairwell  ·     (1,2) breaker (2,2) landing
 */
import type { Dir, GhostKey, GhostTrack, MapDef } from '../types'
import { joinCells, ROCK } from './cells'

// ---------------------------------------------------------------- floor 1

const VAULT = [
  '################',
  '#.....I.k.....t#',
  '#..............#',
  '#~~~~~~~~~~~~~~#',
  '#~~~~~~|~~~~~~~#',
  '#~~~~~..~~~~~~~#',
  '#~~~~~~~~~~~~~~#',
  '#~~~~~~~~~~~~~~#',
  '#..............#',
  '#t....I.......t#',
  '#..............#',
  '#######..#######',
]

const MISTRAL = [
  '################',
  '#t............t#',
  '#xx..........xx#',
  '#xx..I....I..xx#',
  '#xx..........xx#',
  '#xx.....Q....xx#',
  '#xx..........xx#',
  '#xx..I....I..xx#',
  '#xx..........xx#',
  '#xx....0.....xx#',
  '#t............t#',
  '#######..#######',
]

const LLAMA = [
  '################',
  '#t............t#',
  '#..............#',
  '#...I......I...#',
  '#..............#',
  '#.......N......#',
  '#.......H......#',
  '#..............#',
  '#...I......I...#',
  '#..............#',
  '#t............t#',
  '#######..#######',
]

const DORMS = [
  '#######..#######',
  '#nn.nn....nn.nn#',
  '#..............#',
  '#..a.......a...#',
  '#š.............#',
  '#......h........',
  '#...............',
  '#nn.nn....CCC..#',
  '#.........CWC..#',
  '#.........CCC..#',
  '#t............t#',
  '################',
]

const HUB = [
  '#######KK#######',
  '#t.....::.....t#',
  '#......::......#',
  '#..I........I..#',
  '#.....OOOO.....#',
  'L.....OOOO......',
  'L.....OOOO......',
  '#.....OOOO.....#',
  '#..I........I..#',
  '#......::......#',
  '#t.....::.....t#',
  '#######..#######',
]

const PSI = [
  '#######Xg#######',
  '#......j.......#',
  '#..............#',
  '#.............S#',
  '#....I.....I...#',
  '...............#',
  '...............#',
  '#..............#',
  '#..B....I......#',
  '#..............#',
  '#t............t#',
  '################',
]

const SECURITY = [
  '################',
  '#M.M.M..w.M.M.M#',
  '#..I......I....#',
  '#...d..IJ..d...#',
  '#.............I#',
  '#...B..1........',
  '#...............',
  '#..............#',
  '#..nn......nn..#',
  '#.....nd.......#',
  '#t.........q..t#',
  '################',
]

const LOBBY = [
  '#######Xp#######',
  '#t............t#',
  '#....m.s.......#',
  '#..M..nnnn..M..#',
  '#..............#',
  '................',
  '................',
  '#..M........M..#',
  '#..............#',
  '#......r.......#',
  '#t.....@......t#',
  '#######VV#######',
]

const STAIRS = [
  '################',
  '#t.........P4P.#',
  '#.....c....PPP.#',
  '#..............#',
  '#..I.......I...#',
  '...............#',
  '...............#',
  '#..I.......I...#',
  '#######........#',
  '#.5□..◇.....Ev.#',
  '#t.□..◇.......t#',
  '################',
]

// ---------------------------------------------------------------- B1

const SHAFT = [
  '################',
  '#t............t#',
  '#..............#',
  '#..h........h..#',
  '#..............#',
  '#.....::::.....#',
  '#.....::::.....#',
  '#..............#',
  '#......2.......#',
  '#..d........d..#',
  '#t............t#',
  '#######Xq#######',
]

const BREAKER = [
  '#######..#######',
  '#t............t#',
  '#..M}M.........#',
  '#...m.I.....I..#',
  '#..............#',
  '#...............',
  '#......s........',
  '#..............#',
  '#..I........I..#',
  '#...........T..#',
  '#t............t#',
  '################',
]

const LANDING = [
  '################',
  '#t............t#',
  '#......c.......#',
  '#..............#',
  '#..I.......I...#',
  'LP.............#',
  'LP.............#',
  '#..I.......I...#',
  '#..............#',
  '#...........Uu.#',
  '#t............t#',
  '################',
]

const NOTE = (lines: string[], b?: string[]) => ({
  tile: 'S' as const,
  ent: { t: 'sign' as const, lines, ...(b ? { alt: { when: { view: 'iso' as const }, lines: b } } : {}) },
})

const WAFFLE_NOTE = 'LAB NOTE: SUBJECT L MOVED A 40-KILO BLOCK TODAY. THEN ASKED FOR A WAFFLE.'
/** A key of the test floor's tape: seconds, then a tile of the room (it starts at row 24). One second is one tile of floor. */
const at = (t: number, x: number, y: number, dir: Dir, pose?: string): GhostKey => ({ t, x: x + 0.5, y: 24 + y + 0.5, dir, ...(pose ? { pose } : {}) })
/** SUBJECT L, TAKE ONE: the block goes right, down, right, up, left. The second push and the third are lost. */
const TAKE_ONE: GhostTrack[] = [
  {
    id: 'take.block', look: 'psiblock', keys: [
      at(0, 4, 5, 'down'), at(1.6, 4, 5, 'down'), at(2.4, 6, 5, 'down'), at(3.6, 6, 5, 'down', 'off'),
      at(6.4, 10, 8, 'down'), at(8, 10, 8, 'down'), at(8.8, 10, 3, 'down'), at(10.4, 10, 3, 'down'), at(11, 8, 3, 'down'),
    ],
  },
  {
    id: 'take.luna', look: 'luna', keys: [
      at(0, 2, 5, 'right'), at(1, 3, 5, 'right'), at(1.5, 3, 5, 'right', 'psi'), at(2.5, 3, 5, 'right'), at(3.6, 5, 4, 'right', 'off'),
      at(6.4, 9, 9, 'right'), at(7.2, 10, 9, 'up'), at(7.9, 10, 9, 'up', 'psi'), at(8.9, 10, 9, 'up'), at(9.6, 10, 5, 'up'), at(9.8, 11, 4, 'up'),
      at(10, 11, 3, 'left'), at(10.3, 11, 3, 'left', 'psi'), at(11, 11, 3, 'left'), at(11.6, 11, 3, 'right'),
    ],
  },
  { id: 'take.guard', look: 'guard', keys: [
    at(0, 13, 9, 'left'), at(9.6, 13, 9, 'left'), at(10.6, 13, 5, 'left'), at(11.4, 12, 3, 'left'),
    // The test is over. He looks right, he looks left, he bends down.
    at(11.9, 12, 3, 'right'), at(12.2, 12, 3, 'left'), at(12.5, 12, 3, 'left', 'use'),
  ] },
]

export const LAB1: MapDef = {
  id: 'lab1',
  name: 'HORIZON LAB',
  kind: 'dungeon',
  resume: true,
  keyring: 'lab1',
  track: 'lab',
  look: 'lab',
  crystal: 'lab1',
  cell: { w: 16, h: 12 },
  cells: {
    '1,0': {
      track: 'boss',
      events: [
        { when: { notFlag: 'mistral' }, lines: ['MISTRAL, THE COLD WIND. IT BLOWS FROM THE NORTH AND NEVER STOPS TO LISTEN.'], set: 'mistral.met' },
        {
          when: { flag: 'mistral' },
          who: 'luna',
          lines: ['LUNA: THE WIND IS GONE.', 'LUNA: NOW THE LIFT IN THE DEEP WOODS WILL RUN.', 'LUNA: PAST THE RAVINE, IN THE BUNKER. THE GATE IS DOWN THERE.'],
          set: 'mistral.told',
        },
      ],
    },
    '2,0': {
      track: 'boss',
      events: [{ when: { notFlag: 'llama' }, lines: ['L.L.A.M.A.: LAB LLAMA, ACCESS MANAGEMENT ASSISTANT.', 'IT HAS OPINIONS, AND IT SPITS THEM.'], set: 'llama.met' }],
    },
    '0,1': { dark: true, lit: 'lab1.power' },
    '1,1': { dark: true, lit: 'lab1.power' },
    '0,2': { dark: true, lit: 'lab1.power' },
  },
  rows: joinCells([
    [VAULT, MISTRAL, LLAMA],
    [DORMS, HUB, PSI],
    [SECURITY, LOBBY, STAIRS],
  ]),
  below: 'lab1b',
  walks: [{ at: { x: 0, y: 24, w: 16, h: 12 }, from: 1.5, to: 14.5, row: 30, when: { flag: 'lab1.power' }, tracks: TAKE_ONE }],
  marks: {
    '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
    V: { tile: '>', ent: { t: 'warp', to: 'wildwood', entry: 'lab' } },
    v: { tile: '>', ent: { t: 'warp', to: 'lab1b', entry: 'up' } },
    E: { ent: { t: 'entry', id: 'down', dir: 'left' } },
    // The lobby's shutter opens with the power.
    p: { tile: 'X', ent: { t: 'gate', open: { flag: 'lab1.power' } } },
    // Luna's block on the plate opens the way to the llama.
    g: { tile: 'X', ent: { t: 'gate', open: { plates: ['lab1.psi'] } } },
    j: { ent: { t: 'plate', id: 'lab1.psi' } },
    '1': { ent: { t: 'chest', id: 'lab1.key1', item: 'smallKey', appear: { clear: true } } },
    w: { ent: { t: 'chest', id: 'lab1.picture', item: 'picture', appear: { plates: ['lab1.take'] } } },
    J: { ent: { t: 'plate', id: 'lab1.take' } },
    q: NOTE(
      ['TEST FLOOR 2. ONE BLOCK, ONE MARK, FIVE PUSHES. PRIZE: OUTSIDE.'],
      ['TEST FLOOR 2, AN OLD TAPE. THE MIDDLE OF IT IS GONE. SOMEBODY SAT ON IT.'],
    ),
    '4': { ent: { t: 'chest', id: 'lab1.bits', item: 'bits20' } },
    '5': { ent: { t: 'chest', id: 'lab1.sideb', item: 'heartPiece' } },
    m: { ent: { t: 'npc', id: 'then.lab1.clerk', look: 'guard', dir: 'down', ghost: true, talk: [] } },
    H: { ent: { t: 'chest', id: 'lab1.hook', item: 'hook', big: true, appear: { flag: 'llama' } } },
    k: { ent: { t: 'chest', id: 'lab1.bigkey', item: 'bigKey', big: true } },
    W: { ent: { t: 'chest', id: 'lab1.walkie', item: 'walkie' } },
    '0': { ent: { t: 'item', id: 'lab1.container', item: 'heartContainer', appear: { flag: 'mistral' } } },
    N: { ent: { t: 'enemy', kind: 'llama', once: 'llama', dir: 'down' } },
    Q: { ent: { t: 'enemy', kind: 'mistral', once: 'mistral' } },
    // (The coils of the security room are gone for good once its key is out and the power is on: the room is a test floor again.)
    d: { ent: { t: 'enemy', kind: 'coil', hide: { flags: ['lab1.power', 'appear:lab1.key1'] } } },
    h: { ent: { t: 'enemy', kind: 'hound' } },
    a: { ent: { t: 'enemy', kind: 'glitch' } },
    r: NOTE([
      'A TERMINAL, STILL ON: PROJECT HORIZON.',
      'WE LISTEN TO THE STATIC BETWEEN THE STATIONS. IT IS NOT NOISE. IT IS A PLACE.',
      'POWER: OFFLINE. MAIN BREAKER: SUBLEVEL B1.',
    ], [
      'NIGHT DESK, TUESDAY, 23:10. THE SUN IS STILL IN THE WINDOW.',
      'I HAVE CALLED THE DEPARTMENT OF SUNSETS. THEY ARE LOOKING AT IT TOO.',
      "SEVEN ACROSS, FIVE LETTERS: 'NOT NOISE, BUT A...' IT WILL COME TO ME.",
    ]),
    s: NOTE(
      [WAFFLE_NOTE],
      ['LAB NOTE, TUESDAY: SUBJECT L MOVED A 200-KILO DOOR TONIGHT.', 'SHE DID NOT ASK FOR A WAFFLE. SHE TOOK ALL OF THEM, AND LEFT.'],
    ),
    // The same note in the dorms, over somebody's bunk.
    'š': NOTE(
      [WAFFLE_NOTE, '(PINNED OVER A BUNK. UNDER IT, IN PENCIL: GAVE HER MINE.)'],
      ['(SOMEBODY IS OUT ON THE NIGHT ROUND. HIS TORCH IS ON THE PILLOW.)'],
    ),
    S: NOTE(
      ['LAB NOTE: THE PINK AND CYAN CRYSTALS ARE WIRED THROUGH THE WHOLE BUILDING.', 'FLIP ONE AND EVERY FLOOR CHANGES.'],
      ['LAB NOTE, TUESDAY, 20:37: EVERY CRYSTAL CHANGED COLOUR AT ONCE. NOBODY WAS NEAR ONE.', 'WE HAVE AGREED THAT IT WAS THE CLEANER.'],
    ),
  },
}

export const LAB1B: MapDef = {
  id: 'lab1b',
  name: 'HORIZON LAB B1',
  kind: 'dungeon',
  resume: true,
  keyring: 'lab1',
  track: 'lab',
  look: 'lab',
  crystal: 'lab1',
  cell: { w: 16, h: 12 },
  cells: {
    '1,1': { dark: true, lit: 'lab1.power' },
  },
  rows: joinCells([
    [ROCK, ROCK, ROCK],
    [ROCK, SHAFT, ROCK],
    [ROCK, BREAKER, LANDING],
  ]),
  marks: {
    U: { ent: { t: 'entry', id: 'up', dir: 'left' } },
    u: { tile: '>', ent: { t: 'warp', to: 'lab1', entry: 'down' } },
    q: { tile: 'X', ent: { t: 'gate', open: { clear: true } } },
    '2': { ent: { t: 'chest', id: 'lab1.key2', item: 'smallKey', appear: { clear: true } } },
    T: { ent: { t: 'chest', id: 'lab1.tube', item: 'tube' } },
    '}': { ent: { t: 'lever', flag: 'lab1.power' } },
    d: { ent: { t: 'enemy', kind: 'coil' } },
    h: { ent: { t: 'enemy', kind: 'hound' } },
    m: { ent: { t: 'npc', id: 'then.lab1b.tech', look: 'guard', dir: 'up', ghost: true, talk: [] } },
    s: NOTE(
      ['MAIN BREAKER. STUCK SINCE TUESDAY.', '(SCRATCHED UNDER IT: THE OTHER DOOR IS IN THE DEEP LAB, PAST THE RAVINE. DO NOT GO.)'],
      ['MAIN BREAKER LOG, TUESDAY, 23:52: I AM PULLING IT.', 'IF IT STICKS, IT STICKS.'],
    ),
  },
}
