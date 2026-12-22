/**
 * THE UNDERSTORY (`understory`), the sheet below the Paperwood: four rooms by three (docs/worlds/paperwood.md, "THE
 * UNDERSTORY"). A shell for now: every room is there with its name and its doors open, every way in and out, the three
 * bosses, what they leave, the four tracks and the ending, so that each part can be built and tried on its own.
 *
 *   THE TORN CORNER   THE BLANKS         THE LISTENING ROOM   THE MACHINE
 *   THE FAINT ROOM    THE LANDING        THE TWO-HANDER       THE ARMOURY
 *   THE CUTTINGS      FOOT OF THE PAGE   UNDER THE POND       THE TYPING POOL
 */
import type { FinaleStep, MapDef } from '../types'
import { joinCells } from './cells'

const CORNER = [
  '################',
  '#t............t#',
  '#..............#',
  '#..V@......a...#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const BLANKS = [
  '################',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#......B..b....#',
  '#..............#',
  '#......A.......#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const LISTEN = [
  '################',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#...d..W.......#',
  '#..............:',
  '#......c.......:',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const MACHINE = [
  '################',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#......M...O...#',
  ':..............#',
  ':..............#',
  '#..............#',
  '#.......H......#',
  '#...........^..#',
  '#t............t#',
  '################',
]
const FAINT = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............:',
  '#..............:',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const LANDING = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  ':..............:',
  ':..............:',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const TWO = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  ':..............:',
  ':..............:',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const ARMOURY = [
  '################',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#.......s......#',
  ':..............#',
  ':..............#',
  '#..............#',
  '#..........g...#',
  '#..............#',
  '#t............t#',
  '#######::#######',
]
const CUTTINGS = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#....f....h....#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '################',
]
const FOOT = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#...<v.....p...#',
  '#..............#',
  '#t............t#',
  '################',
]
const POND = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.......e......#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '################',
]
const TYPING = [
  '#######::#######',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#....g.........#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '################',
]

/** The ending (`engine/finale.ts`, pictures `render/finale.ts`): from the last blow to the two sisters. */
const ENDING: FinaleStep[] = [
  {
    picture: 'world', lines: [
      'OVERDUB: BUT THERE WAS NOTHING ON YOU. I LISTENED. ALL THE WAY DOWN.', 'ALMA: THERE WAS. YOU WERE NOT TOLD.',
      'OVERDUB: YOU CANNOT. I AM EVERYBODY.', 'ALMA: THEN EVERYBODY CAN GO.',
    ],
  },
  { picture: 'shelves', hold: 3 },
  { picture: 'voices', lines: ['(FOUR HUNDRED YEARS OF PEOPLE GO UP THROUGH THE WOOD, ALL TALKING AT ONCE.)'] },
  { picture: 'hat', lines: ['(ONE STOPS BY THE SISTERS. IT TAKES ITS HAT OFF TO THEM. THEN IT GOES UP WITH THE REST.)'] },
  {
    picture: 'sisters', lines: [
      'ALMA: ELEVEN SECONDS. IT FELT LONGER.', 'MOSSA: IT WAS FORTY YEARS.', 'ALMA: YOU GOT OLD.', 'MOSSA: YOU GOT LATE.',
      'ALMA: ...IS THERE ANYTHING TO EAT?', 'MOSSA: FUNNY YOU SHOULD ASK.',
    ],
  },
  { picture: 'dusk', when: { item: 'prism' }, lines: ['(UP TOP, THE DUSK LETS GO OF THE SKY. IT WAS NEVER ITS IDEA.)'] },
  { picture: 'dusk', when: { flags: ['boss'], not: ['item:prism'] }, lines: ['ALMA: THE SUN IS STILL STUCK? THEN GO AND FETCH IT. I NEED TO SIT DOWN.'] },
  { picture: 'dusk', when: { notFlag: 'boss' }, lines: ['ALMA: THE SUN IS STILL STUCK? THEN HIS KING HAS IT. THAT ONE IS YOURS. I NEED TO SIT DOWN.'] },
]

export const UNDERSTORY: MapDef = {
  id: 'understory',
  name: 'THE UNDERSTORY',
  kind: 'dungeon',
  track: 'paperwood',
  look: 'understory',
  cell: { w: 16, h: 12 },
  resume: true,
  keyring: 'understory',
  cells: {
    '0,0': { name: 'THE TORN CORNER' },
    '1,0': {
      name: 'THE BLANKS', track: 'boss', calm: 'under.bert',
      events: [{
        when: { notFlag: 'under.bert' }, set: 'under.bert.met',
        lines: [
          'BERT: GOOD EVENING. BERT. FOUR MASKS, ONE SWORD.', 'BERT: I AM TO BRING YOU DOWN WITHOUT A [MASK]. A SCRATCH. HE IS PARTICULAR ABOUT THE FIT.',
          'BERT: YOUR GUARD IS LOW. NO, LEAVE IT. I WILL WAIT.', 'BERT. IT FILLS IN THE BLANKS. YOU ARE THE BLANK.',
        ],
      }],
    },
    '2,0': {
      name: 'THE LISTENING ROOM', hush: 'under.whisper',
      events: [{
        when: { notFlag: 'under.whisper' }, set: 'under.whisper.met',
        lines: ['(SOMETHING VERY LARGE IN HERE IS LISTENING.)', 'WHISPER. IT WRITES DOWN WHAT IT HEARS. IT HEARS THINGS IN THE QUIET.'],
      }],
    },
    // (The first words come of the tape going on; the last of them are his card.)
    '3,0': {
      name: 'THE MACHINE',
      events: [{
        when: { flags: ['under.machine'], not: ['under.overdub'] }, set: 'under.overdub.met',
        lines: [
          'OVERDUB: THANK YOU. I COULD NEVER HAVE CARRIED THOSE MYSELF. NO HANDS.', "OVERDUB: FOUR HUNDRED YEARS OF OTHER PEOPLE'S LUGGAGE. AND NOW A CLEAN ONE. HOLD STILL.",
          'LORD OVERDUB, NINTH GENERATION. HE HAS NEVER HAD AN ORIGINAL THOUGHT.',
        ],
      }],
    },
    '0,1': { name: 'THE FAINT ROOM' },
    '1,1': { name: 'THE LANDING' },
    '2,1': { name: 'THE TWO-HANDER' },
    '3,1': { name: 'THE ARMOURY' },
    '0,2': { name: 'THE CUTTINGS' },
    '1,2': { name: 'FOOT OF THE PAGE' },
    '2,2': { name: 'UNDER THE POND' },
    '3,2': { name: 'THE TYPING POOL' },
  },
  finale: { cell: '3,0', when: { flag: 'under.overdub' }, set: 'pw.done', steps: ENDING },
  rows: joinCells([
    [CORNER, BLANKS, LISTEN, MACHINE],
    [FAINT, LANDING, TWO, ARMOURY],
    [CUTTINGS, FOOT, POND, TYPING],
  ]),
  marks: {
    // ---- Coming and going ----
    v: { ent: { t: 'entry', id: 'spine', dir: 'up' } },
    '<': { tile: '>', ent: { t: 'warp', to: 'spine', entry: 'bottom' } },
    '@': { ent: { t: 'entry', id: 'tab', dir: 'right' } },
    V: { tile: '>', ent: { t: 'warp', to: 'paperwood', entry: 'tab' } },
    // Up to the meadow, once it is over.
    '^': { ent: { t: 'warp', to: 'paperwood', entry: 'label', when: { flag: 'pw.done' } } },

    // ---- The three of them, and what they leave ----
    B: { ent: { t: 'enemy', kind: 'bert', once: 'under.bert' } },
    b: { ent: { t: 'npc', id: 'bert', look: 'bert', dir: 'down', hide: { notFlag: 'under.bert' }, talk: [{ when: { flag: 'pw.done' }, lines: ['BERT: SHE HAS OFFERED ME A POSITION. SPARRING. I SAID I WOULD BE [MASK]. HONOURED.'] }, { lines: ['BERT: I AM BETWEEN EMPLOYERS.'] }] } },
    A: { ent: { t: 'item', id: 'under.echo', item: 'echo', appear: { flag: 'under.bert' } } },
    W: { ent: { t: 'enemy', kind: 'whisper', once: 'under.whisper' } },
    c: { ent: { t: 'item', id: 'under.voice', item: 'trackVoice', appear: { flag: 'under.whisper' } } },
    // He is not there until the four tracks are on the machine (`under.machine`, `engine/foes/overdub.ts`).
    O: { ent: { t: 'enemy', kind: 'overdub', once: 'under.overdub' } },
    M: {
      ent: {
        t: 'npc', id: 'fourtrack', look: 'fourtrack', talk: [
          { when: { flag: 'under.machine' }, lines: ['(THE REELS ARE STILL TURNING.)'] },
          { when: { flags: ['item:trackBoots', 'item:trackEngine', 'item:trackSteel', 'item:trackVoice'] }, set: 'under.machine', lines: ['(THE REELS GO ON AS IF THEY KNEW THE WAY. THE NIGHT STARTS AGAIN, FROM THE BEGINNING.)'] },
          { lines: ['(A TAPE MACHINE WITH FOUR EMPTY PINS. EVERY SHELF IN THE ROOM IS TURNED TO FACE IT.)'] },
        ],
      },
    },
    H: { ent: { t: 'item', id: 'under.heart', item: 'heartContainer', appear: { flag: 'pw.done' } } },
    d: {
      ent: {
        t: 'deck', id: 'understory', when: { flag: 'under.whisper' },
        a: ['(THIS ONE HAS NO TAPE IN IT. IT PLAYS ANYWAY.)'],
        b: [
          'OVERDUB: YOUR SISTER IS NINETEEN. SHE WILL LAST ME THIRTY YEARS, IF I AM CAREFUL.',
          'ALMA: MOSSA. WHEN I SAY, PRESS THE RED ONE.', 'MOSSA: YOU ARE STANDING RIGHT IN FRONT OF IT.', 'ALMA: YES.',
          'ALMA: YOU ARE WEARING MY FATHER, SIR. TAKE HIM OFF. NOW, MOSSA.', '(CLICK.)',
          '(ELEVEN SECONDS OF TWO SWORDS. THEN THE SAME ELEVEN SECONDS.)',
        ],
        cast: [{ look: 'mossa19', dx: -1.6, dy: 0.4, dir: 'right' }, { look: 'alma', dx: 1.4, dy: 0.6, dir: 'right' }, { look: 'overdub', dx: 3, dy: 0.4, dir: 'left' }],
      },
    },

    // ---- The tracks ----
    e: { ent: { t: 'item', id: 'under.engine', item: 'trackEngine' } },
    s: { ent: { t: 'item', id: 'under.steel', item: 'trackSteel' } },

    a: { ent: { t: 'chest', id: 'under.salad', item: 'bits50' } },
    p: { ent: { t: 'sign', lines: ['PROJECT HORIZON. LISTENING POST 1. OUR SPONSOR THANKS YOU FOR YOUR SILENCE.'] } },

    // ---- Foes ----
    f: { ent: { t: 'enemy', kind: 'silverfish' } },
    h: { ent: { t: 'enemy', kind: 'hiss', hide: { flag: 'pw.done' } } },
    g: { ent: { t: 'enemy', kind: 'paperguard' } },
  },
}
