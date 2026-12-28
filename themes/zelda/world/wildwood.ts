/**
 * The Wildwood: the forest west of the town, along the shore (its own
 * overworld map, 84×52; the town's west road warps here). A thicket cut
 * open with the blade lets you in from the town; a little way in, cracked
 * boulders need a bomb. Past them: the Party's camp, Luna's hideout in the
 * brambles, Project Horizon's fenced lab (Luna slides the psi block off its
 * door), Radio Hill with Dusty's tower, the Riddle Grove where an owl asks
 * riddles you answer on letter stones, the troll by the broken bridge, and
 * the ravine: crossed with the hook, from post to post, into the Deep Woods
 * and the Deep Lab's bunker. Residents ask for help and give some:
 * Mossa (a waffle; three glowshrooms), Toby (his walkie-talkie), Max
 * (bombs, hints), Dusty (a vacuum tube), the troll (his hat), the owl.
 * A gate leads on north out of the Riddle Grove (`gates.ts`), between two lamp
 * posts, into the Paperwood.
 *
 * Generated once from a layout script, then edited by hand; marker chars
 * are listed in `marks`. Row 0 is the north edge; the sea is the south.
 */
import type { MapDef, Mark, TalkBranch } from '../types'
import { gateWarp, LEFT_BEHIND } from './gates'
import { LUNA_ONCE } from './luna'

const npc = (id: string, look: import('../types').NpcLook, talk: TalkBranch[], extra: Partial<{ wander: boolean; dir: import('../types').Dir; hide: import('../types').Cond }> = {}): Mark =>
  ({ ent: { t: 'npc', id, look, talk, ...extra } })
const sign = (lines: string[], b?: string[]): Mark => ({
  tile: 'S',
  ent: { t: 'sign', lines, ...(b ? { alt: { when: { view: 'iso' }, lines: b } } : {}) },
})
const glyph = (ch: string): Mark => ({ ent: { t: 'glyph', ch } })

/** What Toby has to say to anyone who has not found Luna yet. */
const TOBYS_MISSION = [
  'TOBY: SHH. WE\'RE ON A MISSION. A GIRL FROM THE LAB IS HIDING IN THE BRAMBLES, WEST OF CAMP.',
  'TOBY: SHE WON\'T TALK TO US. MOSSA SAYS SHE STEALS WAFFLES.',
  'TOBY: ALSO, I DROPPED MY WALKIE IN THE LAB WHEN THE DRONES CAME. NOT THAT I WAS SCARED.',
]
/** Luna over her waffle; what she has to say of the king in the middle of it. */
const lunaFed = (...king: string[]) => [
  '... WAFFLE?',
  '(SHE EATS IT IN FOUR BITES.)',
  'LUNA: I AM LUNA. I RAN. THEY OPENED A DOOR IN THE LAB, AND SOMETHING CAME THROUGH.',
  ...king,
  'LUNA: I CAN MOVE THINGS. (A PEBBLE SLIDES AWAY FROM HER.) I WILL HELP. WE CLOSE THE DOOR.',
  'LUNA: IF YOU WANT TO GO ALONE FOR A BIT, WALK ME BACK TO MY FORT. I WILL WAIT THERE.',
]

export const WILDWOOD: MapDef = {
  id: 'wildwood',
  name: 'THE WILDWOOD',
  kind: 'overworld',
  resume: true,
  track: 'forest',
  look: 'wild',
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTtƧtTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT....Ɓ.,Ʒ,.....TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    'TT.......;.T.T........T.T..TTTTT..A;...4....U.T..:......:...:TTTTTTTTTTTTTTTTTTTTTTT',
    'T...;;....;...T...T...T.;..OOOOO.....-...5....T:...HHHHH.....TTTTTTTTTTTTTTTTTTTTTTT',
    'TT..;TT..;T.T..T.T.....T.T.OOOOO...;..........T....HHHHH.:a..TTTTTTTTTTTTTTTTTTTTTTT',
    'T..T......T.........a;.....OOOOO....+..u..6...T.:..HHHHH.....TTTTTTTTTTTTTTTTTTTTTTT',
    'T....T...........T.....T.T.OOOOO........;...`.T....HHHHH.Z...TTTTTTTTTTTTTTTTTTTTTTT',
    'T...T.............T..T..T..OOOOO..;..9...7....T....HHgHH.Z...TTTTTTTTTTTTTTTTTTTTTTT',
    'T.....,,,,,,,,,;...........OOOOO.rrr...8...Œ..T.:....,....###TTTTTTTTTTTTTTTTTTTTTTT',
    'T.;T.......TT.,;........T..OOOOO.r0r..........T.&....,....%2#TTTTTTTTTTTTTTTTTTTTTTT',
    'T..T..TT...TT.,.T..;z......OOOOO.rrr.....a....T......,....###TTTTTTTTTTTTTTTTTTTTTTT',
    'T.T........T.T,T..;...;....OOOOO.,,,,,,,,,,,,,,,,,,,,,,,,,,,,TTTTTTTTTTTTTTTTTTTTTTT',
    'T...T..THHHHHH,.T..........OOOOO.,,,,,,,,,,,,,,,,,,,,,,,,,,,,TTTTTTTTTTTTTTTTTTTTTTT',
    'T.......HHHHHH,.....T...T..OOOOO.TTTTTTT..,,.FFFFFFFFFFFFFFFFTTTTTTTTTTTTTTTTTTTTTTT',
    'TTT.....HHHHHH,.;.TTT......OOOOO...T.T....,,.F..............FTTTTTTTTTTTTTTTTTTTTTTT',
    'T.......HHKHHH,...T......T.OOOOO....`.T...,,.F.HHHHHHHHHHH..FTTTTTTTTTTTTTTTTTTTTTTT',
    'T..TTT....G...,.TT....T....OOOOO...T.TT.T.,,.F.HHHHHHHHHHH..FTTTTTTTTTTTTTTTTTTTTTTT',
    'T....TT...,.].,T..;.T......OOOOO.T.T...T..,,.F.HHHHHHHHHHH..FTTTTTTTTTTTTTTTTTTTTTTT',
    'T.........,,,,,,,,,,,,,,,|.OOOOO.T.a......,,.F.HHHHHHHHHHHz.FTTTTTTTTTTTTTTTTTTTTTTT',
    'T.....T..;....,..T......;..OOOOO.,,,,,,,,,,,.F.HHHHHHHHHHH..FTTTTTTTTTTTTTTTTTTTTTTT',
    'T..;......;...,..TTT..;..T.OOOOO.|........,,.F.HHHHHQHHHHH..FTTTTTTTTTTTTTTTTTTTTTTT',
    'TT.........TT.,...;......T.OOOOO....T.T...,,.F......B.......FTTTTTTTTTTTTTTTTTTTTTTT',
    'T;TT...;..T;.T,.......T..;.OOOOO....T.....,,.F..............FTTTTTTTTTTTTTTTTTTTTTTT',
    'TT..................T..T.T.OOOOO.....TaT..,,.F...ZZZ....z...FTTTTTTTTTTTTTTTTTTTTTTT',
    'T.T......z.;...T........T..OOOOO.....TTT..,,.F.........s....FTTTTTTTTTTTTTTTTTTTTTTT',
    'TT......T...z...T.T....;...OOOOO..T..TT.T.,,.F.k............FTTTTTTTTTTTTTTTTTTTTTTT',
    'T...1...T......TT..T....TT.OOOOO.*********,,.F..............FTTTTT........:......TTT',
    'T..............T.;.T.....T.OOOOO.*.......*,,.FFFFFF,,FFFFFFFFTTT..T..T.........T..TT',
    'T;......T..T..,T.......T...OOOOO.*.......*,,.TTTTTT,,TTTTTTTTTT...............T....T',
    'T....T..TT..TT,T.....T..TT.OOOOO.*..ZZ...*,,.......,,......TTTT.....;.HHHHH:.;.....T',
    'T;..T.T.aT..T.,;..z........OOOOO.*.......*.....;;..,,...;..TTTT..FFFF.HHHHH.;......T',
    'T...;.T.......,T...........OOOOO.*...j...*..................TTT..F:::.HHHHH:....T..T',
    'T.T...........,.........TT.OOOOO.*.......*..................TTT..F:::.HHmHH........T',
    'TT....T..z....,.........T..OOOOO.*......J*....ZZ.....ZZ.....TTT.TF:::...,......:...T',
    'T;..;........T,..T..;T...;.OOOOO.*.......*..................TTT..FFFF.;.,;..Å.ǿ....T',
    'T....;.......T,............OOOOO.*********........Z.........TTT.....:...,:.......T.T',
    'T.......;..T.T,.T;.......T.OOOOO.;.q..Ø;;....;;.y...p;..ZZ..TTT...e.....,:....:.!..T',
    'TTTTTTTTT.....,,,,,,,,,,,|.OOOOO......................;.....TTT...;.....,;...;;...:T',
    'T.T....;T..........T.;.TT..OOOOO.,,,,,,,,,,,,,,,,,,,,,,,,,,,,R,,,,,,,,,,,,,,,,,,,@,<',
    'T.T...;.l......T........TT.OOOOO.,,,,,,,,,,,,,,,,,,,,,,,,,,,,R,,,,,,,,,,,,,,,,,,,,,<',
    'T.T..N..l......T.T....hT...OOOOO.|..e.;..............;......TTT:...........;.......T',
    'T.T.....l.;..............T.OOOOO......V........;..?....e;...TTT....T..e..;...rrr...T',
    'T.T.....T......T.;T..T.T...OOOOO.ğ.............e............TTT...;.......:..r3r...T',
    'TTTTTTTTT......T......;..T.Oß.OO.......e....................TTT............T.rrr..;T',
    'T.........TT...T....T..T...OOOOO..;...;...T;.....;........TTTTTTT....:..:........;TT',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  ],
  areas: [
    { name: 'THE DEEP WOODS', x: 0, y: 0, w: 27, h: 52, track: 'static', entry: 'deep' },
    { name: 'RIDDLE GROVE', x: 27, y: 0, w: 19, h: 13, entry: 'grove' },
    { name: 'RADIO HILL', x: 46, y: 0, w: 16, h: 13, entry: 'radioHill' },
    { name: 'THE BRAMBLES', x: 27, y: 13, w: 18, h: 23, entry: 'brambles' },
    { name: 'TROLL BRIDGE', x: 27, y: 36, w: 15, h: 16, entry: 'bridge' },
    { name: 'HORIZON LAB', x: 45, y: 13, w: 17, h: 15, entry: 'compound' },
    { name: 'THE CAMP', x: 42, y: 28, w: 20, h: 24, entry: 'camp' },
    { name: 'WILDWOOD SHORE', x: 62, y: 0, w: 22, h: 52, entry: 'town' },
  ],
  entries: {
    lab: { x: 52.5, y: 21.5, dir: 'down' },
    mossa: { x: 72.5, y: 33.5, dir: 'down' },
    radio: { x: 53.5, y: 8.5, dir: 'down' },
    deepDoor: { x: 10.5, y: 16.5, dir: 'down' },
    camp: { x: 50.5, y: 38.5, dir: 'left' },
    compound: { x: 52.5, y: 26.5, dir: 'up' },
    radioHill: { x: 53.5, y: 10.5, dir: 'up' },
    grove: { x: 39.5, y: 10.5, dir: 'up' },
    brambles: { x: 42.5, y: 20.5, dir: 'up' },
    bridge: { x: 36.5, y: 38.5, dir: 'left' },
    deep: { x: 26.5, y: 38.5, dir: 'left' },
    // Back from the Paperwood through the gate: on the road beside the warden (39,1) and clear of letter stone E (39,2).
    'gate-quarry': { x: 38.5, y: 1.5, dir: 'down' },
    // The Deep Woods' gate is healed over (docs/worlds/parked.md): a save made at it continues where it stood.
    'gate-fog': { x: 1.5, y: 20.5, dir: 'right' },
  },
  tapes: [
    // The Troll's old bridge pier: broken pit on Side A, intact walkway out to the bonus chest on Side B.
    { view: 'iso', at: [43 * 84 + 30, 43 * 84 + 31] },
  ],
  props: [
    { kind: 'glow', x: 39.5, y: 0.5, w: 3.5, tone: 'gold' },
    { kind: 'tent', x: 47, y: 34 },
    { kind: 'tent', x: 54, y: 34, tone: 'cyan' },
    { kind: 'campfire', x: 50.5, y: 36 },
    { kind: 'bike', x: 56.5, y: 37 },
    { kind: 'bike', x: 57.5, y: 37 },
    { kind: 'van', x: 50.5, y: 24 },
    { kind: 'mast', x: 57.5, y: 8 },
    { kind: 'fort', x: 37, y: 30 },
  ],
  codes: [
    { word: 'ECHO', flag: 'riddle1' },
    { word: 'STEPS', flag: 'riddle2' },
    { word: 'ONCE', flag: 'riddle3', when: { flags: ['riddle1', 'riddle2'] } },
  ],
  marks: {
    // ---- Coming and going ----
    '@': { ent: { t: 'entry', id: 'town', dir: 'left' } },
    '<': { tile: ',', ent: { t: 'warp', to: 'overworld', entry: 'wildwood' } },
    m: { tile: 'D', ent: { t: 'warp', to: 'mossa', entry: 'door' } },
    g: { tile: 'D', ent: { t: 'warp', to: 'radio', entry: 'door' } },
    Q: { tile: 'D', ent: { t: 'warp', to: 'lab1', entry: 'start' } },
    K: { tile: 'D', ent: { t: 'warp', to: 'deep1', entry: 'start' } },
    // The Deep Lab's bunker opens once Mistral's wind has died.
    G: { tile: 'X', ent: { t: 'gate', open: { flag: 'mistral' } } },
    // The gate into the Paperwood (gates.ts): the warp's entry over there is `gate-<id>`.
    'Ƨ': gateWarp('quarry'),
    'Ɓ': sign(['↑ THE PAPERWOOD. (THE END OF IT. THE START IS EAST.)']),
    // The Paperwood needs Side B to cross its view blocks: the warden holds the gate until THE B-SIDE is earned.
    'Ʒ': {
      tile: ',',
      ent: {
        t: 'npc', id: 'warden.grove', look: 'guard', hide: { flag: 'item:cassette' },
        talk: [
          ...LEFT_BEHIND,
          { lines: [
            'WARDEN: THE PAPERWOOD. SOMEBODY FOLDED IT, AND THE STATIC IS HOLDING THE EDGES.',
            'WARDEN: I PUSHED THE GATE. IT PUSHED BACK. TRY AGAIN WHEN THE STATIC HAS LOST A FIGHT.',
          ] },
        ],
      },
    },
    // ---- Signs ----
    '!': sign(['THE WILDWOOD.   ↑ MOSSA\'S COTTAGE   ← THE CAMP   → PHAREIM.NO', 'KEEP TO THE TRAIL. THE WOODS ARE OLDER THAN THE TOWN.']),
    '?': sign(['CAMP OF THE PARTY. NO GROWN-UPS. (EXCEPT MOSSA. MOSSA IS OK.)']),
    s: sign(
      ['PROJECT HORIZON - RESTRICTED AREA.', 'BY ORDER OF THE DEPARTMENT OF SUNSETS.'],
      ['PROJECT HORIZON - RESTRICTED AREA.', 'MEMO: DO NOT SPEAK OF THE WOODS NORTH OF THE GROVE.'],
    ),
    k: sign(
      ['A NOTICE, HALF TORN:', '...THE GATE STAYS OPEN UNTIL THE TEST IS DONE.', 'IF SUBJECT L ESCAPES, DO NOT FOLLOW HER INTO THE BRAMBLES...'],
      ['PROJECT HORIZON MEMO (UN-TORN):', '...THE GATE STAYS OPEN UNTIL THE TEST IS DONE.', 'THE SIGNAL NEVER GAVE A NAME. ONLY A FREQUENCY.'],
    ),
    '&': sign(['RADIO HILL. DUSTY\'S TOWER.', 'IF THE LIGHT ON THE MAST BLINKS, HE IS ON THE AIR.']),
    ']': sign(['HORIZON DEEP SITE. ELEVATOR TO THE DEEP LAB.', 'THE GRILLE OPENS WHEN THE WIND IN THE UPPER LAB IS STILLED.']),
    V: sign(
      ['TROLL BRIDGE. (THE BRIDGE IS GONE. THE TROLL IS NOT.)'],
      ['TROLL BRIDGE - 1986. TOLL: ONE COIN.', '(IN FRESH CHALK: CLOSED TONIGHT. THE BRIDGE IS COMING TOO.)'],
    ),
    // ---- Things to find ----
    '0': { ent: { t: 'chest', id: 'ww.grove', item: 'bits20' } },
    J: { ent: { t: 'chest', id: 'ww.fort', item: 'bits50' } },
    N: { ent: { t: 'chest', id: 'ww.nook', item: 'bits50' } },
    'ß': { ent: { t: 'chest', id: 'ww.bridge.sideb', item: 'heartPiece', appear: { view: 'iso' } } },
    'ğ': { ent: { t: 'npc', id: 'then.ww.troll', look: 'troll', dir: 'left', ghost: true, talk: [] } },
    A: { ent: { t: 'chest', id: 'ww.riddle1', item: 'heartPiece', appear: { flag: 'riddle1' } } },
    U: { ent: { t: 'chest', id: 'ww.riddle2', item: 'heartPiece', appear: { flag: 'riddle2' } } },
    '1': { ent: { t: 'item', id: 'ww.shroom1', item: 'shroom' } },
    '2': { ent: { t: 'item', id: 'ww.shroom2', item: 'shroom' } },
    '3': { ent: { t: 'item', id: 'ww.shroom3', item: 'shroom' } },
    h: { ent: { t: 'item', id: 'ww.hat', item: 'hat' } },
    // ---- The Riddle Grove's letter stones ----
    '4': glyph('E'), '5': glyph('C'), '6': glyph('H'), '7': glyph('O'),
    '8': glyph('S'), '9': glyph('T'), '+': glyph('P'), '-': glyph('N'),
    // ---- Two of the old decks: THE BRAINS and THE MUSCLE (docs/worlds/paperwood.md, "Decks") ----
    'Œ': {
      ent: {
        t: 'deck', id: 'grove',
        a: ['(A TAPE MACHINE. AN OWL HAS CLEARLY BEEN SITTING ON IT.)'],
        b: [
          'ALMA: THEY SAY YOU KNOW THE WAY TO HIS HOUSE.',
          'OWL: WHO?',
          'ALMA: OVERDUB.',
          'OWL: WHO?',
          'MOSSA: ALMA. I THINK THAT IS ALL IT SAYS.',
          'ALMA: THEN IT CAN LEARN THE REST ON THE WAY. GET IN THE VAN.',
        ],
        cast: [{ look: 'alma', dx: -1.5, dy: 0.3, dir: 'right' }, { look: 'mossa19', dx: -2.6, dy: 0, dir: 'right' }, { look: 'owl', dx: 1.5, dy: 0.1, dir: 'left' }],
      },
    },
    'Ø': {
      ent: {
        t: 'deck', id: 'troll',
        a: ['(A TAPE MACHINE IN A NICHE, OUT OF THE RAIN. SOMEBODY LARGE PUT IT THERE.)'],
        b: [
          'TROLL: TOLL.',
          'ALMA: WE ARE ON OUR WAY TO FIGHT LORD OVERDUB. WE WILL PAY YOU ON THE WAY BACK.',
          'TROLL: NOBODY COMES BACK FROM THERE.',
          'ALMA: THEN YOU HAD BETTER COME ALONG AND LOOK AFTER YOUR MONEY.',
          'TROLL: ...HRM. BRIDGE. GET YOUR COAT.',
        ],
        cast: [{ look: 'alma', dx: 1.5, dy: 0.4, dir: 'left' }, { look: 'mossa19', dx: 2.6, dy: 0.1, dir: 'left' }, { look: 'troll', dx: -1.6, dy: 1.2, dir: 'right' }],
      },
    },
    // ---- Residents. What they have to say about the Paperwood is said once each (`said.*`), and under every gift and
    // every step of a quest; then the old lines are back (docs/worlds/README.md, "How the lands speak"). ----
    // Home from the wood, outside her sister's door.
    'Å': npc('alma', 'alma', [
      {
        when: { notFlag: 'pw.alma.met' }, set: 'pw.alma.met',
        lines: [
          'ALMA: THE QUIET ONE. GOOD. EVERYBODY ELSE WANTS TO TELL ME WHAT I MISSED.',
          'ALMA: THAT IS MY SPARE BLADE. KEEP IT. IT HAS SEEN MORE OF THE WORLD THAN MINE.',
          'ALMA: I OWE A TROLL MONEY. AFTER THAT, I AM TAKING THE WEEK OFF.',
        ],
      },
      {
        when: { flags: ['pw.alma.met', 'deck.whisper', 'deck.grove', 'deck.troll', 'deck.leader', 'deck.label', 'deck.window', 'deck.reel', 'deck.understory'], not: ['said.alma.alldecks'] },
        set: 'said.alma.alldecks',
        lines: ["ALMA: ALL EIGHT REELS? EVEN BO'S VERSION? ...KEEP THAT ONE OFF THE SHELF."],
      },
      { lines: ['ALMA: SHE LETS ME WIN. SHE THINKS I HAVE NOT NOTICED.'] },
    ], { hide: { notFlag: 'pw.done' } }),
    'ǿ': npc('alma.wood', 'woodpile', [{ lines: ['(FIREWOOD, FOR A YEAR. EVERY LOG IS THE SAME LENGTH, AND CUT WITH ONE STROKE.)'] }], { hide: { notFlag: 'pw.done' } }),
    u: npc('owl', 'owl', [
      { when: { flags: ['pw.done'], not: ['said.owl.done'] }, set: 'said.owl.done', lines: ['OWL: WHO? NOBODY, NOW. HOO.'] },
      {
        when: { flags: ['deck.grove'], not: ['said.owl.who'] }, set: 'said.owl.who',
        lines: ['OWL: SHE HIRED ME FOR MY WISDOM. I KNEW ONE WORD. WHO.', 'OWL: DOWN AMONG THE SHELVES, IT WAS THE RIGHT WORD.'],
      },
      { when: { flags: ['riddle3'], not: ['said.owl.once'] }, set: 'said.owl.once', lines: ['OWL: HOO. FORTY YEARS IN THIS TREE, AND I NEVER SAW THAT TWICE.'] },
      {
        when: { notFlag: 'riddle1' },
        lines: [
          'OWL: HOO. A RIDDLE FOR A WALKER. ANSWER IT WITH YOUR FEET, ON THE STONES.',
          'OWL: I SPEAK WITH NO MOUTH AND HEAR WITH NO EARS. THE HILLS GIVE ME A BODY. WHAT AM I?',
        ],
      },
      {
        when: { notFlag: 'riddle2' },
        lines: [
          'OWL: HOO! CORRECT. ANOTHER, THEN.',
          'OWL: THE MORE OF ME YOU TAKE, THE MORE OF ME YOU LEAVE BEHIND. WHAT AM I?',
        ],
      },
      { when: { flags: ['item:prism'], not: ['said.owl.night'] }, set: 'said.owl.night', lines: ['OWL: I WORK NIGHTS. THERE HAD NOT BEEN ONE SINCE TUESDAY. I AM VERY FAR BEHIND.'] },
      {
        when: { notFlag: 'riddle3' },
        lines: [
          'OWL: HOO. ONE LAST WORD LIES IN THE STONES. NO CHEST FOR THIS ONE.',
          'OWL: TWICE BREAKS ME. A TAPE CANNOT KEEP ME. HOW MANY TIMES DOES A FIRST TIME COME?',
        ],
      },
      { lines: ['OWL: HOO. YOU ARE WISER THAN YOU LOOK. THAT IS A COMPLIMENT, FROM AN OWL.'] },
    ]),
    y: npc('toby', 'toby', [
      { when: { flags: ['got:toby:bits50', 'item:prism'] }, lines: ['TOBY: MAX, COME IN. THE SUN ACTUALLY SET. OVER.', 'MAX (ON THE WALKIE): I HAVE EYES, TOBY.'] },
      { when: { flag: 'got:toby:bits50' }, lines: ['TOBY: MAX, COME IN. THE HERO BROUGHT MY WALKIE BACK. OVER.', 'MAX (ON THE WALKIE): I\'M RIGHT NEXT TO YOU, TOBY.'] },
      {
        when: { item: 'walkie' },
        lines: ['TOBY: MY WALKIE! YOU WENT INTO THE LAB FOR IT? YOU\'RE INSANE. IN A GOOD WAY.', 'TOBY: HERE, OUR WHOLE ALLOWANCE. DON\'T TELL MAX.'],
        give: 'bits50',
      },
      // (The road from the coast mostly leads here past the king: the camp has heard.)
      { when: { flags: ['boss'], not: ['luna'] }, lines: ['TOBY: WAIT, YOU GOT THE STATIC KING? YOU? MAX SAID YOU WOULD BE TALLER.', ...TOBYS_MISSION] },
      { when: { notFlag: 'luna' }, lines: TOBYS_MISSION },
      { lines: ['TOBY: YOU FOUND LUNA! COOL. COOL COOL COOL.', 'TOBY: MY WALKIE\'S STILL IN THE LAB SOMEWHERE. THE DORMS, I THINK. BEHIND SOME GLOWY BLOCKS.'] },
    ]),
    p: npc('max', 'max', [
      {
        when: { notFlag: 'got:max:bombs5' },
        lines: ['MAX: YOU\'VE GOT BOMBS? SAME. FOUND A CRATE OF THEM IN THE LAB VAN. HAVE A FEW.'],
        give: 'bombs5',
      },
      {
        when: { flags: ['boss'], not: ['luna'] },
        lines: ['MAX: IF THE KING\'S GONE, WHY IS IT STILL CRACKLING OUT HERE? SOMEBODY LEFT A DOOR OPEN.', 'MAX: THE GIRL IN THE BRAMBLES KNOWS. CUT THROUGH THE BUSHES, THEN BE NICE. AND BRING FOOD.'],
      },
      { when: { notFlag: 'luna' }, lines: ['MAX: THE GIRL IN THE BRAMBLES? SHE MOVED A ROCK BY LOOKING AT IT. I SAW IT.', 'MAX: CUT THROUGH THE BUSHES, THEN BE NICE. AND BRING FOOD.'] },
      { when: { notFlag: 'item:hook' }, lines: ['MAX: HI, LUNA.', '(LUNA DOES NOT SAY HI BACK. MAX LOOKS DELIGHTED ANYWAY.)'] },
      { when: { notFlag: 'mistral' }, lines: ['MAX: A HOOK! CAN I TRY IT? NO? OK.'] },
      { when: { flags: ['item:prism'], not: ['said.max.night'] }, set: 'said.max.night', lines: ['MAX: THE NIGHTS ARE BACK. TOBY IS NOT SCARED. HE HAS TOLD ME FOUR TIMES.'] },
      { when: { flag: 'gateShut' }, lines: ['MAX: TWO FLOORS, RIGHT? I KNEW IT. TOBY OWES ME FIVE BITS.'] },
      { lines: ['MAX: THE DEEP LAB IS PAST THE RAVINE. TOBY SAYS IT GOES DOWN FOREVER.', 'MAX: I SAY IT GOES DOWN TWO FLOORS. WE\'LL SEE.'] },
    ]),
    q: npc('troll', 'troll', [
      {
        when: { flags: ['item:hat'], not: ['got:troll:bigBag'] },
        lines: ['TROLL: MY HAT! THE WIND FROM THE LAB TOOK IT OVER THE RAVINE, AND TROLLS DON\'T JUMP.', 'TROLL: HAVE MY BIG BAG. IT HELD MY LUNCH. NOW IT CAN HOLD YOUR BOMBS.'],
        give: 'bigBag',
      },
      // The one line the wood's BRIDGE waits for.
      {
        when: { flags: ['q.bridge.met'], not: ['q.bridge.word'] }, set: 'q.bridge.word',
        lines: [
          'TROLL: MY BRIDGE? IT TOLD YOU ABOUT THE HAT?',
          'TROLL: THE GUNPOWDER WAS IN THE HAT. WHO DOES IT THINK BLEW UP THE ROAD BEHIND THEM?',
          'TROLL: I NEVER SAID. IT WAS STILL HOLDING.',
        ],
      },
      {
        when: { flags: ['pw.done', 'pw.alma.met'], not: ['said.troll.paid'] }, set: 'said.troll.paid',
        lines: ['TROLL: SHE CAME BY. THE TALL ONE. FORTY YEARS LATE, AND SHE PAID THE TOLL. FOR FIVE.', 'TROLL: AND THE VAN. AND ME. I WAS ONE OF THE FIVE. I TOOK THE MONEY.'],
      },
      {
        when: { flags: ['bridge.down'], not: ['said.troll.down'] }, set: 'said.troll.down',
        lines: ['TROLL: IT IS LYING DOWN AGAIN? GOOD. TELL IT TO BEND ITS KNEES. IT NEVER BENDS ITS KNEES.'],
      },
      {
        when: { flags: ['deck.troll'], not: ['said.troll.five'] }, set: 'said.troll.five',
        lines: ["TROLL: FIVE OF US WENT IN. NOBODY PAID ON THE WAY BACK. I DIDN'T LIKE TO ASK."],
      },
      {
        when: { notFlag: 'got:troll:bigBag' },
        lines: [
          'TROLL: HRM. A VISITOR. DON\'T WORRY, I ONLY EAT BROWN CHEESE.',
          'TROLL: THE WIND BLEW MY HAT OVER THE RAVINE. I SEE IT FROM HERE, ON THE FAR RIM.',
          'TROLL: I HAD A BRIDGE ONCE. NOBODY PAID THE TOLL, SO IT LEFT.',
        ],
      },
      { when: { flags: ['item:prism'], not: ['said.troll.night'] }, set: 'said.troll.night', lines: ['TROLL: NIGHTS AGAIN. GOOD. TROLLS GO TO STONE IN THE SUN. IT STARTS IN THE KNEES.'] },
      { lines: ['TROLL: GOOD HAT. IT HAS BEEN THROUGH A LOT. MIND THE RAVINE, LITTLE ONE.', '(THE HAT SMELLS FAINTLY OF FIREWORKS.)'] },
    ]),
    j: {
      ent: {
        t: 'npc', id: 'luna', look: 'luna', dir: 'down', hide: { flags: ['luna.fed'], not: ['luna.home'] }, join: true,
        talk: [
          // At her fort, what she would have said on the way.
          ...LUNA_ONCE.map(b => ({ ...b, when: { flags: ['luna.home', ...b.when.flags], not: b.when.not } })),
          // Her picture of outside hangs by the door, and there are evenings again.
          {
            when: { flags: ['luna.home', 'item:prism', 'said.luna.picture'], not: ['said.luna.moves'] }, set: 'said.luna.moves',
            lines: ['(LUNA LOOKS FROM HER PICTURE TO THE SKY OVER THE TREES.)', 'LUNA: THIS ONE MOVES.'],
          },
          // Left at her fort (walk her back to it): talk to her and she comes along again.
          { when: { flag: 'luna.home' }, lines: ['LUNA: OUT AGAIN? OK. I AM COMING.'], clear: 'luna.home' },
          { when: { notFlag: 'item:waffle' }, lines: ['...', '(THE GIRL HUGS HER KNEES AND WATCHES YOU. HER STOMACH GROWLS.)'] },
          // To one who has met the king already she does not have to say who he is.
          {
            when: { flag: 'boss' }, set: 'luna.fed',
            lines: lunaFed('LUNA: THE STATIC KING. ...YOU MET HIM. YOU STILL SMELL OF IT.', 'LUNA: YOU STOPPED THE KING. YOU DID NOT STOP THE DOOR. IT IS STILL OPEN, DEEP UNDER THE LAB.'),
          },
          { set: 'luna.fed', lines: lunaFed('LUNA: THE STATIC KING. HE TOOK YOUR SUN. THE DOOR IS STILL OPEN, DEEP UNDER THE LAB.') },
        ],
      },
    },
    // ---- Foes ----
    z: { ent: { t: 'enemy', kind: 'hound' } },
    e: { ent: { t: 'enemy', kind: 'toad' } },
    a: { ent: { t: 'enemy', kind: 'wisp' } },
    '`': { ent: { t: 'enemy', kind: 'boar' } },
  },
}
