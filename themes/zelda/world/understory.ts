/**
 * THE UNDERSTORY (`understory`), the sheet below the Paperwood: four rooms by three (docs/worlds/paperwood.md, "THE
 * UNDERSTORY"). Each room is one idea, said, twisted and paid off:
 *
 *   THE TORN CORNER   crates that fill a tear; the first is the road the second goes over
 *   THE FAINT ROOM    a wall on one side is ink on the other, and one tape that is two bridges
 *   THE CUTTINGS      an empty cage, sealed on the side where it is empty
 *   FOOT OF THE PAGE  a plate that wants somebody to stay on it
 *   THE LANDING       a plate too far from its gate to run: somebody has to stand there while you go
 *   THE TWO-HANDER    two plates on two reels, and only one of them has a bridge at a time
 *   UNDER THE POND    two moats on one wheel, and the wheel is behind you
 *   THE ARMOURY       daylight, led by two shields: one is turned by you, one by the take that holds the shutter
 *   THE TYPING POOL   a room that writes down what you do, and is right
 *
 * and three rooms with somebody in them: THE BLANKS, THE LISTENING ROOM, THE MACHINE. Flags of the rooms: `under.*`.
 *
 * Nothing shuts for good: every gate is held, thrown from the inside or won; every toggle can be thrown back from
 * both of its banks (`tests/zelda-understory.test.mjs` floods the states of each room and walks the whole way).
 */
import type { FinaleStep, MapDef, Mark, TalkBranch } from '../types'
import { CELL_H, CELL_W, joinCells } from './cells'

/** The map's tile index of (x, y) in room (cx, cy). */
const at = (cx: number, cy: number, x: number, y: number) => (cy * CELL_H + y) * 4 * CELL_W + cx * CELL_W + x

/** Both reels of THE TWO-HANDER held down. */
const REELS = [`w:${at(2, 1, 4, 4)}`, `w:${at(2, 1, 11, 4)}`]

/**
 * The boss rooms' letters are their own: some of them are tiles in every other room (a pit, a crate, a machine), so
 * their rows and their marks both go through this.
 */
const BOSS: Record<string, string> = { B: 'Ƀ', b: 'ƀ', A: 'Ⱥ', W: 'Ŵ', c: 'ć', d: 'đ', O: 'Ø', M: 'Ɱ', H: 'Ĥ' }
const bossRows = (rows: string[]) => rows.map(r => [...r].map(ch => BOSS[ch] ?? ch).join(''))
const bossMarks = (m: Record<string, Mark>) => Object.fromEntries(Object.entries(m).map(([ch, v]) => [BOSS[ch] ?? ch, v]))

const CORNER = [
  '################',
  '#V@..t.##O..O..#',
  '#...b..#OO..Oa.#',
  '#........O..####',
  '#......#OO..%q.#',
  '#..b..##O...####',
  '#.....#OO......#',
  '#....##O......##',
  '######OO...}..##',
  '#####OO.......##',
  '######......####',
  '#######66#######',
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
  '#######ŧŧ#######',
]
// (Bare floor from wall to wall: nothing to hide behind, and four pots to be somewhere else with.)
const LISTEN = [
  '################',
  '#t.d..o..o....t#',
  '#..............#',
  '#......W.......#',
  '#..............#',
  '#..............:',
  '#o.....c......o:',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t......ý.....t#',
  '#######::#######',
]
// (The machine against the far wall, he a sword's length to the side of whoever stands at it, so that all three are
// seen as he comes, and the whole floor for the rest. A step behind his place, ž, stands what is left when he is gone.)
const MACHINE = [
  '################',
  '#t............t#',
  '#......M.......#',
  '#.........ž....#',
  '#.........O....#',
  'Ŧ..............#',
  'Ŧ..............#',
  '#.......H......#',
  '#..............#',
  '#............^.#',
  '#t............t#',
  '################',
]
const FAINT = [
  '#######::#######',
  '###o........o###',
  '###..........###',
  '#####◇◇#########',
  '#..□....OOO..P.#',
  '#u.□....OOO..u.:',
  '#..□....OOO....:',
  '####◇##OOOOOOOO#',
  '#O...OOOOOOOOOO#',
  '#O...OO......OO#',
  '#OO..OO......OO#',
  '#######::#######',
]
const LANDING = [
  '#######LL#######',
  '#####..ŋ...#####',
  '####........####',
  '###..........###',
  '###...::::...###',
  ':.t...::::....:4',
  ':.5...::::....:4',
  '###...::::...###',
  '###..........###',
  '####........####',
  '#####......#####',
  '#######::#######',
]
const TWO = [
  '#######KK#######',
  '#..............#',
  '#.OOOOO..OOOOO.#',
  '#.O...O..O...O.#',
  '#.O.7.O..O.8.O.#',
  ':.O...O..O...O.9',
  ':.OOOOO.UOOOOO.9',
  '#.......m......#',
  '#l.####..####..#',
  '#..###....###..#',
  '####........####',
  '#######00#######',
]
const ARMOURY = [
  '####β#######ρ###',
  '#..I..I..I...###',
  '#............#s#',
  '#..I..I..I...#y#',
  '#..............#',
  ':..............#',
  ':..............#',
  '#..If.I..I..f..#',
  '#..fμf..g..fνθ.#',
  '#..If.I..I..f..#',
  '#..............#',
  '#######::#######',
]
const CUTTINGS = [
  '#######::#######',
  '#[[[[..;;..[[[[#',
  '#;;.r.;;;;...;;#',
  '#;..□□□□□□□..;;#',
  '#[;.□.....□.;;[#',
  '#[;.□.....□..;[#',
  '#[;.□..h..□.;r[#',
  '#;;.□.....□.;;;#',
  '#;..□□□□□□□..;;#',
  '#;;;...k...;;;;#',
  '#[[[;;;.r;;;[[[#',
  '################',
]
const FOOT = [
  '#######11#######',
  '#[[[[##..##[[[[#',
  '#..◇...........#',
  '#□FFFF....ww.ww#',
  '#fb....2...ffff#',
  '#FFFFF....ww.ww#',
  '####........####',
  '###..........###',
  '##t...<v..p..t##',
  '##............##',
  '###..........###',
  '################',
]
const POND = [
  '#######::#######',
  '#x#............#',
  '#.#.ωωωωωωωω...#',
  '#.#ωω......ωω..#',
  '#..ω..ψψψψ..ω..#',
  '#..ω.ψx.ZZψ.ω..#',
  '#..ω.ψ.eZZψ.ω..#',
  '#..ω..ψψψψ..ω..#',
  '#..ωω......ωω..#',
  '#...ωωωωωωωω...#',
  '#..............#',
  '################',
]
const TYPING = [
  '#######TT#######',
  '#..............#',
  '#.ww.ww..ww.ww.#',
  '#.G..E....E..G.#',
  '#.ww.ww..ww.ww.#',
  '#.E..G....E..E.#',
  '#.ww.ww..ww.ww.#',
  '#.E..E....E..E.#',
  '#..............#',
  '#..............#',
  '#.ww.wwjCww.ww.#',
  '################',
]

/** What was said the night it was taped: the deck in THE LISTENING ROOM, or the machine itself if nobody has heard it there. */
const THE_NIGHT = [
  'OVERDUB: YOUR SISTER IS NINETEEN. SHE WILL LAST ME THIRTY YEARS, IF I AM CAREFUL.',
  'ALMA: MOSSA. WHEN I SAY, PRESS THE RED ONE. THEN BREAK THE TAB OFF.', 'MOSSA: YOU ARE STANDING RIGHT IN FRONT OF IT.', 'ALMA: YES.',
  'ALMA: YOU ARE WEARING MY FATHER, SIR. TAKE HIM OFF. NOW, MOSSA.', '(CLICK.)',
  '(ELEVEN SECONDS OF TWO SWORDS. THEN THE SAME ELEVEN SECONDS.)',
]

/** The one machine that was still typing, on Side B, when all is over. */
const STOPPED = '(THE MACHINE HAS STOPPED. IT IS WAITING FOR THE NEXT LINE.)'

/** The four pins and what is written under them; what the machine says with some of them bare, one branch for each way that can be. */
const PINS: [string, string][] = [['item:trackBoots', 'BOOTS'], ['item:trackEngine', 'ENGINE'], ['item:trackSteel', 'STEEL'], ['item:trackVoice', 'VOICE']]
const ALL_ON = PINS.map(p => p[0])
const bare = (): TalkBranch[] => {
  const out: TalkBranch[] = []
  for (let k = 1; k < 15; k++) {
    const off = PINS.filter((_, i) => k & (1 << i))
    out.push({
      when: { flags: ALL_ON.filter(f => !off.some(o => o[0] === f)), not: off.map(o => o[0]) },
      lines: [`(${['ONE PIN IS', 'TWO PINS ARE', 'THREE PINS ARE'][off.length - 1]} STILL EMPTY.)`, `(UNDER ${off.length > 1 ? 'THEM' : 'IT'}, IN PENCIL: ${off.map(o => o[1]).join(', ')}.)`],
    })
  }
  return out
}

/** All eight tape decks across the coast, Wildwood, Paperwood and Understory. */
const ALL_DECKS = ['deck.whisper', 'deck.grove', 'deck.troll', 'deck.leader', 'deck.label', 'deck.window', 'deck.reel', 'deck.understory']

/** The ending (`engine/finale.ts`, pictures `render/finale.ts`): from the shelves letting go to the two sisters. (His last words are the fight's: `engine/foes/overdub.ts`.) */
const ENDING: FinaleStep[] = [
  { picture: 'shelves', hold: 5 },
  { picture: 'sheets', lines: ['(FOUR HUNDRED YEARS OF PEOPLE GO UP THROUGH THE WOOD, ALL TALKING AT ONCE.)'] },
  { picture: 'crowns', hold: 6 },
  // (Nothing is said: it is the hat, and the chain with no watch on it.)
  { picture: 'hat', hold: 6 },
  { picture: 'sisters', lines: ['ALMA: ELEVEN SECONDS. IT FELT LONGER.', 'MOSSA: IT WAS FORTY YEARS.', 'ALMA: YOU GOT OLD.', 'MOSSA: YOU GOT LATE.', 'MOSSA: I TRIED TO CUT YOU LOOSE. A KING GOT OUT.'] },
  { picture: 'king', when: { item: 'prism' }, lines: ['MOSSA: THAT ONE SAW TO HIM.'] },
  { picture: 'king', when: { flags: ['boss'], not: ['item:prism'] }, lines: ['ALMA: THE SUN IS STILL STUCK? THEN WHAT ARE YOU STANDING HERE FOR?'] },
  { picture: 'king', when: { not: ['boss', 'item:prism'], flags: [] }, lines: ['ALMA: AND TOOK THE SUN. THAT ONE IS YOURS.'] },
  {
    picture: 'iron',
    when: { flags: ALL_DECKS },
    lines: [
      'ALMA: ...IS THERE ANYTHING TO EAT?',
      '(MOSSA LOOKS AT THE IRON. IT IS STILL WARM.)',
      '(BESIDE IT ON THE CRATE, ALL EIGHT TAPES LIE IN ORDER.)',
    ],
  },
  { picture: 'iron', lines: ['ALMA: ...IS THERE ANYTHING TO EAT?', '(MOSSA LOOKS AT THE IRON. IT IS STILL WARM.)'] },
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
    '0,0': {
      name: 'THE TORN CORNER',
      // (The crates come home each time: one pushed wrong is never lost.)
      homeBlocks: true,
      events: [{ set: 'under.corner.seen', lines: ['(THE HOLE OVERHEAD IS TAPED OVER, BY SOMEBODY WHOSE HANDS SHOOK. YOU FOUND THE PART THEY MISSED.)'] }],
    },
    '1,0': {
      // (`stair`: whoever falls in here begins again outside the door. The door itself shuts as the fight begins.)
      name: 'THE BLANKS', track: 'boss', calm: 'under.bert', stair: 'blanks',
      events: [{
        when: { notFlag: 'under.bert' }, set: 'under.bert.met',
        lines: [
          'BERT: GOOD EVENING. BERT. FOUR MASKS, ONE SWORD.', 'BERT: I AM TO BRING YOU DOWN WITHOUT A [MASK]. A SCRATCH. HE IS PARTICULAR ABOUT THE FIT.',
          'BERT: YOUR GUARD IS LOW. NO, LEAVE IT. I WILL WAIT.', 'BERT. IT FILLS IN THE BLANKS. YOU ARE THE BLANK.',
        ],
      }],
    },
    // (`stair`: whoever falls to it, or to him next door, begins again at this door.)
    '2,0': {
      name: 'THE LISTENING ROOM', hush: 'under.whisper', stair: 'listen',
      events: [{
        when: { notFlag: 'under.whisper' }, set: 'under.whisper.met',
        lines: ['(SOMETHING VERY LARGE IN HERE IS LISTENING.)', '(SCRATCHED INTO THE DOOR POST: IT ONLY HEARS PEOPLE IN A HURRY.)', '(HOLD {A}: WITH THE BLADE RAISED YOU WALK SOFTLY.)', 'WHISPER. IT WRITES DOWN WHAT IT HEARS. IT HEARS THINGS IN THE QUIET.'],
      }],
    },
    // (The tape going on is what he has waited for; the last of his words is his card. What the fight says itself is in
    // `engine/foes/overdub.ts`.)
    '3,0': {
      name: 'THE MACHINE',
      events: [
        { when: { flags: ['under.machine'], not: ['under.overdub', 'deck.understory'] }, set: 'deck.understory', lines: THE_NIGHT },
        {
          when: { flags: ['under.machine'], not: ['under.overdub'] }, set: 'under.overdub.met',
          lines: [
            'OVERDUB: THANK YOU. NOBODY CAN WALK OUT OF A NIGHT THAT IS IN FOUR PIECES. NOW IT IS IN ONE.',
            'OVERDUB: I CHANGE AT DUSK. SO I SENT A KING FOR THE SUN.', 'OVERDUB: AND HERE YOU ARE, WITH A WHOLE EVENING UNDER YOUR ARM.',
            'OVERDUB: I SHOULD LIKE TO WEAR YOU. IF YOU OBJECT, YOU NEED ONLY SAY SO.', 'OVERDUB: ...NOTHING? HOW VERY KIND. HOLD STILL.',
            'LORD OVERDUB. NINTH GENERATION. HE HAS COME ABOUT THE TENTH.',
          ],
        },
      ],
    },
    '0,1': { name: 'THE FAINT ROOM' },
    '1,1': {
      name: 'THE LANDING',
      events: [{ set: 'under.landing.seen', lines: ['OVERDUB: THERE YOU ARE. I HAD THE FRONT DOOR LEFT OPEN.'] }],
    },
    '2,1': { name: 'THE TWO-HANDER' },
    '3,1': {
      name: 'THE ARMOURY',
      events: [{ set: 'under.armoury.seen', lines: ['(TWO SHIELDS ON POSTS. THE ONE BY THE PLATE HANGS ON A SPRING, AND NEVER STAYS TURNED FOR LONG.)'] }],
    },
    '0,2': { name: 'THE CUTTINGS', dark: true },
    '1,2': { name: 'FOOT OF THE PAGE' },
    '2,2': {
      name: 'UNDER THE POND',
      events: [
        { set: 'under.pond.seen', lines: ['(A VAN HAS COME IN THROUGH THE CEILING. THAT WAS SOME TIME AGO. THE LIGHTS ARE STILL ON.)'] },
        { when: { item: 'trackEngine' }, set: 'under.said.engine', lines: ['OVERDUB: BEFORE THE CLOCKMAKER THERE WAS A TALKER. I WORE HIM FOR A SUMMER. NEVER AGAIN.'] },
      ],
    },
    '3,2': {
      name: 'THE TYPING POOL',
      events: [{
        when: { flag: 'bigkey:understory' }, set: 'under.said.key',
        lines: ['OVERDUB: EVERYBODY I EVER WORE CAME WITH SOMETHING ALREADY ON THE TAPE. OPINIONS. MOTHERS.', 'OVERDUB: AND THEN YOU. NOT ONE WORD, ALL THIS WAY. DO YOU KNOW HOW RARE THAT IS?'],
      }],
    },
  },
  // The last tape, on Side B: whoever has walked all this way without a word (`engine/takes.ts`). Each begins on a mark of his own.
  takes: {
    floor: { x: 50, y: 3.4, w: 12, h: 6.2 }, when: { flag: 'pw.done' },
    at: [[56, 6.4], [51.6, 4.6], [60.6, 4.6], [53.4, 8.8], [59, 8.6], [51.2, 7], [61, 6.8], [54.2, 5.4], [58.4, 6], [56.4, 9.2], [61, 9]].map(([x, y]) => ({ x: x!, y: y! })),
  },
  finale: { cell: '3,0', when: { flag: 'under.overdub' }, set: 'pw.done', steps: ENDING },
  rows: joinCells([
    [CORNER, bossRows(BLANKS), bossRows(LISTEN), bossRows(MACHINE)],
    [FAINT, LANDING, TWO, ARMOURY],
    [CUTTINGS, FOOT, POND, TYPING],
  ]),
  tapes: [
    // One tape, two bridges: while one is taut the other hangs.
    { flag: 'under.faint', at: [8, 9, 10].map(x => at(0, 1, x, 6)) },
    { flag: 'under.faint', at: [5, 6].map(x => at(0, 1, x, 9)), invert: true },
    { flag: 'under.reels', at: [at(2, 1, 6, 4)], invert: true },
    { flag: 'under.reels', at: [at(2, 1, 9, 4)] },
  ],
  props: [
    // The Window, from below.
    { kind: 'glow', x: 24, y: 18, w: 4.6, tone: 'ice' },
    // The headlamps, still on.
    { kind: 'glow', x: 41, y: 30, w: 3.4, tone: 'cream' },
    // The one machine still typing.
    { kind: 'glow', x: 55.5, y: 34, w: 2.4, tone: 'amber' },
  ],
  marks: {
    // ---- Coming and going ----
    v: { ent: { t: 'entry', id: 'spine', dir: 'up' } },
    '<': { tile: '>', ent: { t: 'warp', to: 'spine', entry: 'bottom' } },
    '@': { ent: { t: 'entry', id: 'tab', dir: 'right' } },
    V: { tile: '>', ent: { t: 'warp', to: 'paperwood', entry: 'tab' } },
    // Out to the foot of the Spine, once it is over: the way home climbs past every try she made.
    '^': { ent: { t: 'warp', to: 'spine', entry: 'bottom', when: { flag: 'pw.done' } } },

    // ---- The three of them, and what they leave ----
    ...bossMarks({
    B: { ent: { t: 'enemy', kind: 'bert', once: 'under.bert' } },
    b: {
      ent: {
        t: 'npc', id: 'bert', look: 'bert', dir: 'down', hide: { notFlag: 'under.bert' },
        talk: [
          {
            when: { flags: ['book.complete'], not: ['said.bert.book'] }, set: 'said.bert.book',
            lines: ['BERT: EVERY LAST ONE OF US IN YOUR LITTLE BOOK? I DO HOPE YOU GOT MY GOOD [MASK]. PROFILE.'],
          },
          {
            when: { flags: ['moves.mastered'], not: ['said.bert.moves'] }, set: 'said.bert.moves',
            lines: ['BERT: NINE FORMS, AND NOT ONE WASTED STEP. MY [MASK]. COMPLIMENTS.'],
          },
          { when: { flag: 'pw.done' }, lines: ['BERT: SHE HAS OFFERED ME A POSITION. SPARRING. I SAID I WOULD BE [MASK]. HONOURED.'] },
          { lines: ['BERT: I AM BETWEEN EMPLOYERS.'] },
        ],
      },
    },
    A: { ent: { t: 'item', id: 'under.echo', item: 'echo', appear: { flag: 'under.bert' } } },
    W: { ent: { t: 'enemy', kind: 'whisper', once: 'under.whisper' } },
    c: { ent: { t: 'item', id: 'under.voice', item: 'trackVoice', appear: { flag: 'under.whisper' }, lines: ['(ELEVEN SECONDS, VERY FAINT. TWO SWORDS, AND A WOMAN OUT OF BREATH. SHE SAYS: AGAIN.)'] } },
    ý: { ent: { t: 'entry', id: 'listen', dir: 'up' } },
    // The two doors that shut on a fight, and open when it is won. A hero who falls wakes outside, and it stands open.
    ŧ: { ent: { t: 'gate', trap: true, when: { flag: 'under.bert.met' } } },
    Ŧ: { ent: { t: 'gate', trap: true, when: { flag: 'under.overdub.met' } } },
    // He is not there until the four tracks are on the machine (`under.machine`, `engine/foes/overdub.ts`).
    O: { ent: { t: 'enemy', kind: 'overdub', once: 'under.overdub' } },
    M: {
      ent: {
        t: 'npc', id: 'fourtrack', look: 'fourtrack', talk: [
          { when: { flag: 'under.machine' }, lines: ['(THE REELS ARE STILL TURNING.)'] },
          { when: { flags: ALL_ON }, set: 'under.machine', lines: ['(THE REELS GO ON AS IF THEY KNEW THE WAY. THE NIGHT STARTS AGAIN, FROM THE BEGINNING.)'] },
          ...bare(),
          { lines: ['(A TAPE MACHINE WITH FOUR EMPTY PINS. EVERY SHELF IN THE ROOM IS TURNED TO FACE IT.)'] },
        ],
      },
    },
    // (Nobody says whose it is. No `deck`: those are eight.)
    ž: {
      ent: {
        t: 'npc', id: 'lasttape', look: 'lasttape', hide: { notFlag: 'pw.done' },
        talk: [{ when: { view: 'flat' }, lines: ['(ONE TAPE IS LEFT. THERE IS NO NAME ON IT. IT IS NEARLY FULL.)'] }],
      },
    },
    H: { ent: { t: 'item', id: 'under.heart', item: 'heartContainer', appear: { flag: 'pw.done' } } },
    d: {
      ent: {
        t: 'deck', id: 'understory', when: { flag: 'under.whisper' },
        a: ['(THIS ONE HAS NO TAPE IN IT. IT PLAYS ANYWAY.)'],
        b: THE_NIGHT,
        cast: [{ look: 'mossa19', dx: -1.6, dy: 0.4, dir: 'right' }, { look: 'alma', dx: 1.4, dy: 0.6, dir: 'right' }, { look: 'overdub', dx: 3, dy: 0.4, dir: 'left' }],
      },
    },
    }),

    // ---- FOOT OF THE PAGE: the gate is open while somebody stands on the plate, and for good once you are through. ----
    p: {
      ent: {
        t: 'sign',
        lines: ['PROJECT HORIZON. LISTENING POST 1. OUR SPONSOR THANKS YOU FOR YOUR SILENCE.'],
        alt: {
          when: { view: 'iso' },
          lines: ['PROJECT HORIZON. LISTENING POST 1 - 1986.', 'CONTRACT SIGNED IN PENCIL. SIGNATURE UNREADABLE.'],
        },
      },
    },
    '1': { ent: { t: 'gate', open: { plates: ['foot'] }, latch: { flag: 'under.landing.seen' } } },
    '2': { tile: 'θ', ent: { t: 'plate', id: 'foot' } },

    ŋ: { ent: { t: 'entry', id: 'blanks', dir: 'up' } },

    // ---- THE LANDING: the same plate, at the other end of the room. On Side B it is seen who stood there. ----
    '4': { ent: { t: 'gate', open: { plates: [`w:${at(1, 1, 2, 6)}`] }, latch: { flag: 'under.landing.open' } } },
    '5': { tile: 'θ', ent: { t: 'npc', id: 'then.landing', look: 'troll', dir: 'right', ghost: true, talk: [] } },

    // ---- THE FAINT ROOM ----
    u: { ent: { t: 'spool', flag: 'under.faint', toggle: true } },
    P: {
      ent: {
        t: 'sign',
        lines: ['NOTICE. STAFF MUST NOT LEAVE GAPS IN CONVERSATION. SOMETHING FILLS THEM.'],
        alt: {
          when: { view: 'iso' },
          lines: ['NOTICE - 1986: NIGHT SHIFT REPORTS A POLITE VOICE ON THE INTERCOM.', 'WE DO NOT HAVE AN INTERCOM.'],
        },
      },
    },

    // ---- THE CUTTINGS: the small key, when nothing in there moves any more, on either side. ----
    r: { tile: ';', ent: { t: 'enemy', kind: 'silverfish' } },
    h: { ent: { t: 'enemy', kind: 'hiss', hide: { flag: 'pw.done' } } },
    k: { ent: { t: 'chest', id: 'under.key', item: 'smallKey', appear: { clear: true } } },

    // ---- THE TWO-HANDER ----
    l: { ent: { t: 'lever', flag: 'under.landing.open' } },
    U: { ent: { t: 'spool', flag: 'under.reels', toggle: true } },
    '7': { tile: 'θ', ent: { t: 'npc', id: 'then.left', look: 'alma', dir: 'down', ghost: true, talk: [] } },
    '8': { tile: 'θ', ent: { t: 'npc', id: 'then.right', look: 'driver', dir: 'down', ghost: true, talk: [] } },
    m: { ent: { t: 'npc', id: 'then.spool', look: 'mossa19', dir: 'up', ghost: true, talk: [] } },
    '9': { ent: { t: 'gate', open: { plates: REELS } } },
    '0': { ent: { t: 'gate', open: { plates: REELS } } },

    // ---- UNDER THE POND: the outer moat runs dry as the inner one fills. A wheel on the shore, one by the van. ----
    x: { ent: { t: 'valve', flag: 'under.valve' } },
    'ω': { ent: { t: 'sluice', flag: 'under.valve' } },
    'ψ': { ent: { t: 'sluice', flag: 'under.valve', invert: true } },
    e: { ent: { t: 'item', id: 'under.engine', item: 'trackEngine', lines: ['(A STRIP OF TAPE, FROM A GLOVE BOX. ON IT: A VAN, FLAT OUT, AND A MAN SAYING: TRUST ME.)'] } },

    // ---- THE ARMOURY: the shutter in the ceiling is open while somebody stands on the plate. ----
    'β': { ent: { t: 'emitter', dir: 'down', when: { plates: [`w:${at(3, 1, 13, 8)}`] } } },
    'ρ': { ent: { t: 'receiver', flag: 'under.case' } },
    // (The shield by the plate turns back by itself: only somebody standing there, at the right moment, turns it.)
    'ν': { tile: 'ν', ent: { t: 'sprung', hold: 1.6, until: 'under.case' } },
    y: { ent: { t: 'gate', open: { flag: 'under.case' } } },
    s: { ent: { t: 'item', id: 'under.steel', item: 'trackSteel', lines: ['(A STRIP OF TAPE WITH A NICK IN IT. ON IT: TWO SWORDS. NEITHER OF THEM SOUNDS TIRED.)'] } },
    g: { ent: { t: 'enemy', kind: 'paperguard' } },

    // ---- THE TYPING POOL: read what the last machine is typing, walk away from it, and it is so. ----
    j: {
      ent: {
        t: 'sign', set: 'under.typing.read',
        lines: ['TRANSCRIPT. NIGHT 1: (SILENCE). NIGHT 2: (SILENCE). NIGHT 3: THANK YOU FOR WATCHING.', '(ONE MACHINE IS STILL TYPING. IT SAYS: STANDS. READS THIS. LOOKS BEHIND.)'],
        alt: [
          // (On Side B it is his own page.)
          { when: { flags: ['pw.done', 'got:troll:bigBag'], view: 'iso' }, lines: ['TRANSCRIPT, LAST PAGE: GAVE A TROLL HIS HAT. WALKED A GIRL HOME. SAID NOTHING.', STOPPED] },
          { when: { flag: 'pw.done', view: 'iso' }, lines: ['TRANSCRIPT, LAST PAGE: WALKED A GIRL HOME. SAID NOTHING.', STOPPED] },
          {
            when: { flag: 'pw.done' },
            lines: ['TRANSCRIPT. NIGHT 1: (SILENCE). NIGHT 2: (SILENCE). NIGHT 3: THANK YOU FOR WATCHING.', '(THE PAPER FEED HAS STOPPED. ONE LAST LINE IN PENCIL: THANK YOU FOR LISTENING.)'],
          },
        ],
      },
    },
    T: { ent: { t: 'gate', trap: true, when: { flag: 'under.typing.read' } } },
    G: { tile: 'i', ent: { t: 'enemy', kind: 'paperguard', wakes: 'under.typing.read' } },
    // (On Side B everybody is at work. Three chairs are empty.)
    E: { tile: 'i', ent: { t: 'npc', id: 'then.typist', look: 'papersoldier', dir: 'up', ghost: true, talk: [] } },
    C: { ent: { t: 'chest', id: 'under.bigkey', item: 'bigKey', appear: { clear: true } } },

    // ---- THE TORN CORNER ----
    a: { ent: { t: 'chest', id: 'under.salad', item: 'bits50' } },
    q: { ent: { t: 'item', id: 'under.piece', item: 'heartPiece' } },
    '}': { ent: { t: 'lever', flag: 'under.corner' } },
    '6': { ent: { t: 'gate', open: { flag: 'under.corner' } } },
  },
}
