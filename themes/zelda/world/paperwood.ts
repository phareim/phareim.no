/**
 * THE PAPERWOOD (map `paperwood`, 96×60): the old forest, further in. North of Whisper Woods and of the Wildwood's
 * Riddle Grove, it makes the two one ring. The design, the story and what every place is for:
 * docs/worlds/paperwood.md.
 *
 * Seen from above it is a cassette, at a cassette's proportions, and nothing in the game says so. The rows were laid
 * out once by a script and are edited by hand since; mind the geometry (the two reels, the rollers, the window, the
 * label, the three heads, the tabs) when a tile moves. The tape road is `,`.
 *
 * The order a new visitor can take it in: the Leader (or the Run-out, from the west) → the Heads → the Window → the
 * Label, where the pencil lies → with it the three slack tapes: into the Take-up Reel from the north or the east, and
 * down under RECORD.
 */
import type { Cond, Dir, MapDef, Mark, NpcLook, TalkBranch } from '../types'
import { gateHome } from './gates'

const npc = (id: string, look: NpcLook, talk: TalkBranch[], extra: { wander?: boolean; dir?: Dir; hide?: Cond } = {}, tile: Mark['tile'] = '.'): Mark =>
  ({ tile, ent: { t: 'npc', id, look, talk, ...extra } })
const at = (...tiles: Array<[number, number]>) => tiles.map(([x, y]) => y * 96 + x)

/** Five pages of Folio's chronicle, with Mossa's pencil in the margins. Read where they are found. */
const page = (n: 1 | 2 | 3 | 4 | 5, lines: string[], tile: Mark['tile'] = '.'): Mark =>
  ({ tile, ent: { t: 'item', id: `pw.page${n}`, item: 'page', lines } })

export const PAPERWOOD: MapDef = {
  id: 'paperwood',
  name: 'THE PAPERWOOD',
  kind: 'overworld',
  track: 'paperwood',
  look: 'paper',
  away: true,
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTT;;;;.TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT.....TTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTT;.@;;TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT..h..TTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTT.;.;;TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT.....TTTTTTTTTTTTTT',
    'TTTTZZZTTTTTTTTT*TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT□TTTTTTTTTZZZTTTT',
    'TTTTZZZTTTTTTTTT*TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT□TTTTTTTTTZZZTTTT',
    'TTTTZZZTTTTT................;...............;;.;.....;.....;................;.;;....TTTTTZZZTTTT',
    'TTTTTTTTTTT...r..............;;................;....;;;;..;;...........□□□□□□□□□□□□□;TTTTTTTTTTT',
    'TTTTTTTTTT...:::::::::::::::.:::::::::::::::::::::::::::::::::::::..;..□......;;.;;□;;TTTTTTTTTT',
    'TTTTTTTTTT......;;.;.;..;.;.............;.;........;;.;;.f..........2;;□...◇◇◇◇◇;;;□..TTTTTTTTTT',
    'TTTTTTTTTT...::::::::::::::::::::::::::::::::::::::::;::::::::::::..;;.□...◇...◇;;;□.;TTTTTTTTTT',
    'TTTTTTTTTT......;;.;.;.;;;.....f...........;....;;;;..;;..f..........;.□...◇.%.◇;;;□..TTTTTTTTTT',
    'TTTTTTTTTT...::::::.::.::::::::::f::::::::::::::::::::::f::::::::::....□...◇...◇;;.□.;TTTTTTTTTT',
    'TTTTTTTTTT...............;;;:...f...;...;;;;..........;.......j........□...◇◇◇◇◇.;;□;;TTTTTTTTTT',
    'TTTTTTTTTT...:::::::::::::::::::::::::::::::::::::::::::::::::::::.....□...........□;.TTTTTTTTTT',
    'TTTTTTTTTT......:.....k.;.;..........;;;;;;;:.........;;...............□□□□□□□□□□□□□;.TTTTTTTTTT',
    'TTTTTTTTTTT.;::::::::::::::::::::::::::.::::::::::::::::::::::::::....;;..;;....;;l..TTTTTTTTTTT',
    'TTTTTTTTTTTT;;;.;;.;...;................;;;.;.;.........;;;;.........,,.A;;.........TTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTT..TTTTTTTTTTTTTTTTTTT...TTTTTTTTTTTTTTTTTTTOOTTTTTTTTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTT..TTTTTTTTTTTTTTTTTT.;.TTTTTTTTTTTTTTTTT..TOOT..TTTTTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTT..TTTTTTTTTTTTTTTTTT....TTTTTTTTTTTTTT.,,,,OO,,,,;TTTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTT..TTTTTTTTTTTTTTTTTTT..TTTTTTTTTTTTTT.,,.TTTTTT;,,.TTTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTT;......TTTTTTTTTT..............TTTTTTTT.,;TTT.;..TTT;,.TTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTT;;...T.....TTTTTTT;............3..TTTTTT.,.TT;,,,,,,;TT.,wTTTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTT....HHHHHH...TTTTT;;.~~~~~~~~~~~~...TTTT.,.TT.,,....,,;TT.,.TTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTT...HHHHHH..TTTTTT.;~~~~~~~~~~~~~~..TTTT,,TT.,.TT..TT.,;TT,,TTTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTT...HHdHHH..TTTTTT..~~~~~~~~~~~~~~..TTT.,.T.,.TT....TT;,.T.,.TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTT..T.....e.....T..TTT;.~~~~~~~~~~~~~~..TTT.,TT,,TT......TT,,TT,.TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTT..............;;;TTT..~~~~~~~~~~~~~~..TTT;,T.,.T;.....E.T.,.T,.TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTT...............;;;....~~~~~~~~~~~~~~..TTT,,T.,.T;n....n.TOOOT,,TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTT......................~~~~~~~~~~~~~~..TTT,,T.u;T....4:..TOOOT,,TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTT..............;..;....~~~~~~~~~~~~~~..TTT.,T.,.T......;;TOOOT,.TTTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTT;;:...T....;.;.:..T..TTT..~~~~~~~~~~~~~~..TTT.,TT,,TT.$.;;;TT,,T.,...TTTTTTTTTTTTT',
    'TTTTTTTTTTTTT..,,,.TT......;..v.TTTTTT..~~~~~~~~~~~~~~..TTT.w.T.,.TT..n;TT.,.T.,,,..TTTTTTTTTTTT',
    'TTTTTTTTTTTT;;,,,,.TT....;;;....TTTTTT..~~~~~~~~~~~~~~..TTTT,,TT.,.TTTTTT.,;TT,,,,,..TTTTTTTTTTT',
    'TTTTTTTTTTT.;,w,,,.T....;;;;.....TTTTT...~~~~~~~~~~~~...TTTT.,.TT.,,;;;.,,.TT.,,,,,,..TTTTTTTTTT',
    'TTTTTTTTTT..,,,,,;.TT;....T.....TTTTTTTk....;.;........TTTTTT.,.TT.,,,,,,.TT.,..,,,,,..TTTTTTTTT',
    'TTTTTTTTT..,,,,,..TTTTT;..T...TTTTTTTTTTs......;...:..TTTTTTTT.,.TTT....TTT.,.T.,,,,,,..TTTTTTTT',
    'TTTTTTTT..,g,,,.;TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT...TTTTTTTTTTTTT.,,.TT..TT.,,.TT..,,,,,,..TTTTTTT',
    'TTTTTTTOOOOOOOOOTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT;.TTTTTTTTTTTTTTT.,,,,..,,,,.TTTTOOOOOOOOOOTTTTTT',
    'TTTTTTOOOOOOOOOTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT.;..TTTTTTTTTTTTTTTT...,,...TTTTTTTOOOOOOOOOOTTTTT',
    'TTTTT;OOOOOOOOTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT...TTTTTTTTTTTTTTTT.;;,,....:TTTTTTOOOOOOOOOTTTTT',
    'TTTT..,,,,,..TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT.;..TTTTTTTTTTTTT.;.ZZF,,;ZZ..cTTTTTT.;,,,,,;;TTTT',
    'TTTT.,,,,,...TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT;;.TTTTTTTTTTTTTTTTTTTTOOTTTTTTTTTTTT..;,,,,B;TTTT',
    'TTTT.,,,,;...TTTTTTTTTTTTTTTTTTTTTTTTTTT;;;.............TTTTTTTTTTTTTOOTTTTTTTTTTTT....,,,,.TTTT',
    'TTTT.,,,ZZZ;..TTTTTTTTTTT;;..;....;;..;.;;;.ZZZZZZZZ......:.;.;......,,:TTTTTTTTTT...ZZZ,,,.TTTT',
    'TTTT:,,.ZZZ...TTTTTTTTTT...;.;.;;....;k;..OOZZZZZZZZOO......;..;........TTTTTTTTTT...ZZZ.,,;TTTT',
    'TTTT.,,.ZZZ;..TTTTTTTTTT....;.;;.;;..ZZZZ.OOZZZZZZZZOO.ZZZZ.....;.......:TTTTTTTTT...ZZZ;,,;TTTT',
    'TTTT.,,,.....TTTTTTTTTT.........;..;.ZZZZ.OOOO;D.;OOOO.ZZZZ.........;..;.TTTTTTTTTT.....,,,.TTTT',
    'TTTT.,,,.....TTTTTTTTTT....I......;..ZZZZ.OOOO;;..OOOO.ZZZZ........:I..;..TTTTTTTTT.....,,,.TTTT',
    'TTTT.,,,,j...TTTTTTTTT...........j..;..x..OOOOOOOOOOOO...z..........;.;;..TTTTTTTT.....,,,,..TTT',
    'TTT..,,,,......l;;;;...........:.....;;;..OOOOOOOOOOOO................;;....;;;.....p..,,,,..TTT',
    'TTT:..,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,y,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,;..TT',
    'TT....,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,C,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,.TTT',
    'TT...,,,.....................;;;....;.............;;;..;...........j.............;;;;..;.,,,,.TT',
    'TTT.,,,.....q.TTTTTT.........;;;....;............;;;;..;.k...................TTTT;;.1;.;;;,,,,.T',
    'TTT;,,....:.;.TTTTT..;;..........;.;.....;;;...............:..;;.....;;;.....TTTT.......;;;,,,.T',
    'TTT;,........TTTTZZZTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTZZZTTT.......;...,.T',
    'TTT.,.......TTTTTZZZTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTZZZTTT.......;.T.,,T',
    'TTTt<tTTTTTTTTTTTZZZTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTZZZTTTTTTTTTTTTTTt>t',
  ],
  // The tape road before THE HEADS, from its one end to the other: 58 tiles of 12 s, and a day has 60.
  dayRoad: { x: 20, y: 52, w: 58, h: 2, set: 'pw.road' },
  areas: [
    {
      name: 'THE LABEL', x: 0, y: 0, w: 96, h: 21, entry: 'label',
      intro: { flag: 'pw.label.seen', who: null, lines: ['(A MEADOW, RULED IN FIVE LINES, AND WRITTEN ON IN LETTERS THE SIZE OF HOUSES.)', '(DO NOT, IT SAYS. THE REST HAS BEEN RUBBED OUT.)'] },
    },
    { name: 'THE BINDERY', x: 0, y: 21, w: 37, h: 18, entry: 'bindery' },
    { name: 'THE WINDOW', x: 37, y: 21, w: 20, h: 23, entry: 'window' },
    { name: 'THE TAKE-UP REEL', x: 57, y: 21, w: 39, h: 23, entry: 'reel' },
    {
      name: 'THE RUN-OUT', x: 0, y: 39, w: 20, h: 21, entry: 'gate-quarry',
      intro: { flag: 'pw.runout.seen', who: null, when: { notFlag: 'pw.done' }, lines: ['(THE TREES HERE ARE BLANK. THERE ARE OLD BOOT PRINTS IN THE ROAD, FAR APART. ALL OF THEM LEAD OUT.)', '(SOMEWHERE EAST, TWO SWORDS. THEY STOP. YOU WAIT. THEY START AGAIN.)'] },
    },
    {
      name: 'THE HEADS', x: 20, y: 44, w: 58, h: 16, entry: 'heads',
      intro: { flag: 'pw.heads.seen', who: null, lines: ['(THERE IS A HOLE IN THE ROAD WITH STATIC IN IT. THE STATIC TURNS ROUND.)', '???: OH. A QUIET ONE. HOW VERY NICE.'] },
    },
    {
      name: 'THE LEADER', x: 78, y: 44, w: 18, h: 16, entry: 'gate-fell',
      intro: { flag: 'pw.leader.seen', who: null, when: { notFlag: 'pw.done' }, lines: ['(THE TREES HERE ARE WHITE. NOBODY HAS PRINTED ANYTHING ON THEM.)', '(FAR OFF, TWO SWORDS. THEY STOP. THEN THEY START AGAIN, EXACTLY THE SAME.)'] },
    },
  ],
  entries: {
    'gate-fell': { x: 94.5, y: 58.5, dir: 'up' },
    'gate-quarry': { x: 4.5, y: 58.5, dir: 'up' },
    label: { x: 48, y: 17.5, dir: 'up' },
    bindery: { x: 26.5, y: 27.5, dir: 'down' },
    window: { x: 48, y: 37.5, dir: 'up' },
    reel: { x: 70, y: 22.5, dir: 'down' },
    // (Clear of RECORD, who stands in the middle of the road.)
    heads: { x: 51.5, y: 52.5, dir: 'up' },
    // Up again from the page's edge, and out of the hole in the north-west corner.
    spine: { x: 48, y: 49.5, dir: 'down' },
    tab: { x: 16.5, y: 3.5, dir: 'down' },
    // (Saves made here while this was a plain wood continue at these.)
    camp: { x: 51.5, y: 52.5, dir: 'up' },
    understory: { x: 48, y: 17.5, dir: 'down' },
  },
  // Mossa's sign, on the first two ruled lines: as she left it the night the sun stuck, rubber in hand, and as it stands after.
  decals: [
    { x: 14, y: 8, text: 'DO NOT', tone: 'cream', scale: 3, when: { notFlag: 'pw.done' } },
    { x: 14, y: 8, text: 'DO NOT ERASE', tone: 'gold', scale: 3, when: { flag: 'pw.done' } },
  ],
  stamps: [
    // THE BRIDGE lies down over the gap where the left run snapped.
    { flag: 'bridge.down', ch: '=', at: at([10, 39], [11, 39], [12, 39], [9, 40], [10, 40], [11, 40], [8, 41], [9, 41], [10, 41]) },
  ],
  // The slack tapes: each spool draws its own tight (`engine/tapes.ts`).
  tapes: [
    { flag: 'pw.tape.north', at: at([69, 18], [70, 18], [69, 19], [70, 19], [69, 20], [70, 20]) },
    { flag: 'pw.tape.east', at: at([85, 39], [86, 39], [87, 39], [86, 40], [87, 40], [88, 40], [87, 41], [88, 41], [89, 41]) },
    { flag: 'pw.tape.down', at: at([47, 50], [48, 50], [47, 51], [48, 51]) },
    // (Out of the reel by its south, down to THE HEADS: the spool is on the inside.)
    { flag: 'pw.tape.salad', at: at([69, 43], [70, 43], [69, 44], [70, 44]) },
    { flag: 'pw.tape.reel', at: at([76, 29], [77, 29], [76, 30], [77, 30], [76, 31], [77, 31]) },
  ],
  marks: {
    // ---- Coming and going ----
    '>': gateHome('fell'),
    '<': gateHome('quarry'),
    d: { tile: 'D', ent: { t: 'warp', to: 'bindery', entry: 'door' } },
    e: { ent: { t: 'entry', id: 'binderyDoor', dir: 'down' } },
    D: { tile: '>', ent: { t: 'warp', to: 'spine', entry: 'top' } },
    '@': { tile: '>', ent: { t: 'warp', to: 'understory', entry: 'tab' } },

    // ---- The spools ----
    A: { ent: { t: 'spool', flag: 'pw.tape.north' } },
    B: { ent: { t: 'spool', flag: 'pw.tape.east' } },
    C: { tile: ',', ent: { t: 'spool', flag: 'pw.tape.down' } },
    E: { ent: { t: 'spool', flag: 'pw.tape.reel' } },
    F: { ent: { t: 'spool', flag: 'pw.tape.salad' } },

    // ---- The decks: Side B is then, forty years ago, one job told as a serial ----
    '1': {
      ent: {
        t: 'deck', id: 'leader',
        a: ['(A TAPE MACHINE ON A STUMP. ON THE LID, IN PENCIL: SIDE A IS NOW. SIDE B IS THEN. DO NOT MIX THEM UP.)'],
        b: [
          'ALMA: IS IT RUNNING? GOOD. IF WE DO NOT COME BACK, THIS IS WHO WE WERE.',
          'ALMA: I AM ALMA. THE SWORD. THIS IS MY SISTER MOSSA. SHE STEALS THINGS.',
          'MOSSA: ALLEGEDLY.',
          'BO: BO. DRIVER. MORE OR LESS IN CHARGE.',
          'ALMA: HE IS NOT. WE GO IN AT DUSK. LORD OVERDUB HAS OUR FATHER. WE WILL ASK ONCE.',
        ],
        cast: [{ look: 'alma', dx: -1.5, dy: 0.5, dir: 'right' }, { look: 'mossa19', dx: 1.4, dy: 0.5, dir: 'left' }, { look: 'driver', dx: 2.6, dy: 0.1, dir: 'left' }, { look: 'owl', dx: -2.4, dy: 0.1, dir: 'right' }, { look: 'troll', dx: -3.4, dy: 0.4, dir: 'right' }],
      },
    },
    '2': {
      ent: {
        t: 'deck', id: 'label',
        a: ['(A TAPE MACHINE. THE DATE ON THE LID IS A MONTH AFTER ALL THE OTHERS.)'],
        b: [
          'BO: YOU ARE WRITING ON A FIELD.',
          'MOSSA: SO NOBODY CAN SAY THEY DID NOT SEE IT.',
          'BO: IT HAS BEEN A MONTH, KID. COME DOWN TO THE COAST. THERE IS A BEACH.',
          'MOSSA: SOMEBODY HAS TO KEEP IT RUNNING.',
          'BO: ...THEN I WILL BE ON THE BEACH. IN CASE.',
        ],
        cast: [{ look: 'mossa19', dx: -1.5, dy: 0.5, dir: 'left' }, { look: 'driver', dx: 1.5, dy: 0.2, dir: 'left' }],
      },
    },
    '3': {
      ent: {
        t: 'deck', id: 'window',
        a: ['(THE MACHINE STANDS AT THE EDGE OF THE WATER. THERE ARE TYRE TRACKS. THEY ONLY GO ONE WAY.)'],
        b: [
          'ALMA: BO. THAT IS A POND.',
          'BO: THAT IS A SHORT CUT. I HAVE DRIVEN THIS ROAD A HUNDRED TIMES.',
          'MOSSA: YOU SAID YOU HAD NEVER BEEN HERE.',
          'BO: SEAT BELTS.',
          '(AN ENGINE. A LONG SILENCE. A SPLASH.)',
          'MOSSA: HE WAS RIGHT, THOUGH. LOOK. THERE ARE LIGHTS DOWN THERE.',
        ],
        cast: [{ look: 'alma', dx: -1.5, dy: -0.2, dir: 'down' }, { look: 'mossa19', dx: 1.4, dy: 0, dir: 'down' }],
      },
    },
    '4': {
      ent: {
        t: 'deck', id: 'reel',
        a: ['(EVERYTHING THAT HAS BEEN PLAYED ENDS UP HERE. IT IS WOUND VERY NEATLY.)'],
        b: [
          'MOSSA: HE KEEPS THEM. LOOK DOWN THERE. EVERYBODY HE HAS EVER BEEN, ON SHELVES.',
          'ALMA: FIND FATHER.',
          'MOSSA: ALMA, THERE ARE FOUR HUNDRED YEARS OF THEM.',
          'ALMA: THEN WE LET THEM ALL OUT.',
          '(A MAN STEPS OUT AND LIFTS HIS HAT. IT IS THEIR FATHER.)',
          'OWL: WHO?',
          '(IT IS NOT THEIR FATHER.)',
        ],
        cast: [{ look: 'alma', dx: -1.6, dy: 0.4, dir: 'right' }, { look: 'mossa19', dx: -2.6, dy: 0, dir: 'right' }, { look: 'owl', dx: -1.6, dy: -0.9, dir: 'right' }, { look: 'overdub', dx: 2.2, dy: 0.4, dir: 'left' }],
      },
    },

    // ---- The pages: Folio's chronicle, with somebody else's pencil in the margin ----
    p: page(1, ['PAGE 1. "IN THE AGE BEFORE THE REWIND THERE SAT IN THE WOOD A LORD WHO HAD NO FACE OF HIS OWN."', '(IN PENCIL: HE HAD PLENTY. THEY WERE OTHER PEOPLE\'S.)']),
    q: page(2, ['PAGE 2. "HE WROTE HIMSELF UPON THE LIVING, FOUR HUNDRED YEARS, AND EACH COPY WAS FAINTER."', '(IN PENCIL: BY THE END HE WAS MOSTLY HISS.)']),
    r: page(3, ['PAGE 3. "THREE SERVANTS HAD HE. ONE WORE A CROWN, ONE WORE FOUR MASKS, AND ONE HAD NO EYES."', '(IN PENCIL: THE ONE WITH THE MASKS WAS ALWAYS POLITE.)']),
    s: page(4, ['PAGE 4. "THEN CAME ALMA WITH A SWORD, AND FIVE STOOD AGAINST HIS HUNDRED."', '(IN PENCIL: FOUR. BO WAS IN THE POND.)']),
    u: page(5, ['PAGE 5. "AND SHE HOLDS HIM YET, BLADE TO BLADE, FOR AS LONG AS THE TAPE SHALL RUN."', '(IN PENCIL, PRESSED HARD: SOMEBODY SHOULD GO AND GET HER.)'], ','),

    // ---- What is lying about ----
    '%': { ent: { t: 'item', id: 'pw.pencil', item: 'pencil', lines: ['(A PENCIL, SIX-SIDED. SOMEBODY DROPPED IT HERE. THE RUBBER AT THE END IS WORN DOWN TO NOTHING.)', '(IT FITS A REEL, WHICH IS WHAT MOST PENCILS WERE FOR.)'] } },
    $: { ent: { t: 'chest', id: 'pw.boots', item: 'trackBoots', big: true, held: 'paperguard' } },
    h: { ent: { t: 'item', id: 'pw.tabheart', item: 'heartPiece' } },
    c: { ent: { t: 'chest', id: 'pw.salad', item: 'bits50' } },

    // ---- The heads ----
    x: npc('erase', 'headErase', [
      { when: { flag: 'pw.done' }, lines: ['ERASE: HE IS GONE, AND I NEVER TOUCHED HIM. TWO SWORDS DID IT.', 'ERASE: CLEAN EDGE. I COULD NOT HAVE DONE IT BETTER.'] },
      {
        when: { flags: [], not: ['pw.erase.met'] }, set: 'pw.erase.met',
        lines: [
          'ERASE: NOT SO CLOSE. I HAVE UNMADE KINGS. A SONG TAKES ME THREE MINUTES. SO DOES A KING.',
          'ERASE: THE NIGHT THE SUN STUCK, I TOOK OUT ELEVEN SECONDS THAT WERE HOLDING A DOOR SHUT.',
          'ERASE: I ONLY GO WHERE I AM POINTED. ASK WHO POINTED.',
        ],
      },
      { when: { view: 'iso', notFlag: 'pw.done' }, lines: ['ERASE: ON THIS SIDE MY HEAD IS WARM. FORTY YEARS AGO I STILL HAD MY WORK AHEAD OF ME.'] },
      { when: { item: 'trackBoots' }, lines: ['ERASE: IS THAT THEM? KEEP IT AWAY FROM ME. I MEAN IT KINDLY.'] },
      { lines: ['ERASE: I ONLY GO WHERE I AM POINTED. ASK WHO POINTED.'] },
    ]),
    y: npc('record', 'headRecord', [
      { when: { flag: 'pw.done' }, lines: ['RECORD: THE TAB IS OFF, AND IT STAYS OFF. I HAVE NEVER BEEN SO GLAD TO BE OUT OF WORK.'] },
      {
        when: { flags: [], not: ['pw.record.met'] }, set: 'pw.record.met',
        lines: [
          'RECORD: MIND THE HOLE. A KING GOT OFF THE TAPE THERE. THE LAB ONLY HELD THE DOOR FOR HIM.',
          'RECORD: SOMEBODY PUT BROWN TAPE OVER A BROKEN TAB AND LEANED ON ME WITH BOTH HANDS.',
          'RECORD: SHE HAD PUT HER GOOD SHOES ON FOR IT. I DO NOT ASK.',
        ],
      },
      { when: { view: 'iso', notFlag: 'pw.done' }, lines: ['RECORD: PRESS THE RED ONE, SHE SAID. THEN BREAK THE TAB. BOTH HANDS SHOOK EVEN THEN.'] },
      { when: { flag: 'pw.tape.down' }, lines: ['RECORD: HE IS DOWN THERE, AND WHAT HE HAS ON IS NEARLY WORN OUT.', 'RECORD: HE WILL WANT SOMETHING CLEAN. DO NOT LET HIM GET ME AND YOU IN ONE ROOM.'] },
      { when: { item: 'pencil' }, lines: ['RECORD: THAT PENCIL. SHE HAD IT BEHIND HER EAR, THE ONE WHO LEANED ON ME.'] },
      { lines: ['RECORD: BROWN TAPE, OVER A BROKEN TAB. IT WAS GOOD TAPE, TOO.'] },
    ], {}, ','),
    z: npc('play', 'headPlay', [
      { when: { flags: ['pw.road'], not: ['said.play.road'] }, set: 'said.play.road', lines: ['PLAY: THAT WAS YOU, WALKING. I ONLY LISTEN.'] },
      { when: { flag: 'pw.done' }, lines: ['PLAY: I KEPT A COPY OF THE FIGHT. NOT OF HIM. ONLY OF HER.'] },
      { when: { view: 'iso', notFlag: 'pw.done' }, lines: ['PLAY: ON THIS SIDE THE REEL IS STILL FULL. ELEVEN SECONDS HAVE NOT EVEN STARTED YET.'] },
      {
        lines: [
          'PLAY: FORTY YEARS I PLAYED THE SAME ELEVEN SECONDS. A WOMAN AND A SORCERER, SWORD TO SWORD.', 'PLAY: SHE NEVER LOST ONCE.',
          'PLAY: THE TAPE WENT THE NIGHT THE SUN STUCK. THE CROWN CAME OUT FIRST. THE OTHER ONE WAITED.',
          'PLAY: IT IS THE PATIENT KIND YOU WANT TO WATCH.',
        ],
      },
    ]),

    // ---- THE BRIDGE ----
    g: npc('bridge', 'bridge', [
      { when: { flag: 'msg.done:bridge' }, lines: ['BRIDGE: WALK IN THE MIDDLE. MY KNEES ARE PINE, NOT OAK, AND HE KNOWS IT.'] },
      { when: { flag: 'bridge.down' }, lines: ['BRIDGE: WALK IN THE MIDDLE. THANK YOU.'] },
      {
        when: { flag: 'q.bridge.word' }, set: 'bridge.down',
        lines: [
          'BRIDGE: THE BANG? THAT WAS HIM?',
          'BRIDGE: FORTY YEARS I HAVE TOLD PEOPLE HE RAN.',
          'BRIDGE: ...I WILL LIE DOWN. NOT FOR HIM. IT IS MY BACK.',
        ],
      },
      { when: { flag: 'q.bridge.met' }, lines: ['BRIDGE: IF YOU SEE A TROLL, YOU HAVE NOT SEEN ME.', 'BRIDGE: ...HAS HE STILL GOT THE HAT?'] },
      {
        set: 'q.bridge.met',
        lines: [
          'BRIDGE: NO.',
          'BRIDGE: YES, THERE IS A GAP. YES, I AM A BRIDGE. I SEE WHAT YOU ARE GETTING AT.',
          'BRIDGE: A TROLL ONCE SAID TO ME, HOLD THEM HERE, I WILL BE RIGHT BACK.',
          'BRIDGE: I HELD A HUNDRED PAPER SOLDIERS TILL MORNING.',
          'BRIDGE: HE HAD GONE BACK FOR HIS HAT.',
        ],
      },
    ], {}, ','),

    // ---- Folk of folded paper ----
    v: npc('papersoldier', 'papersoldier', [
      { when: { flag: 'msg.done:soldier' }, lines: ['SOLDIER: OFF DUTY. I AM GOING TO SIT DOWN. VERY CAREFULLY, SO I DO NOT CREASE.'] },
      { when: { flag: 'pw.done' }, lines: ['SOLDIER: WE LOST? ...WHO DO I GIVE THE TREE TO?'] },
      { when: { view: 'iso', notFlag: 'pw.done' }, lines: ['SOLDIER: HALT! THERE ARE A HUNDRED OF US ON THIS SIDE. DO NOT COUNT TOO CLOSELY.'] },
      { lines: ['SOLDIER: HALT! WHO GOES THERE, AND WHO IS WINNING?', 'SOLDIER: I AM TO HOLD THIS TREE UNTIL RELIEVED. THAT WAS A WEDNESDAY.'] },
    ]),
    // (Read, it is a thing Bo can be told of: `overworld.ts`. Once he has it, it lies here no more.)
    l: npc('paperboat', 'paperboat', [
      { when: { view: 'iso' }, set: 'said.boat.read', lines: ['(ON THIS SIDE IT IS STILL A LETTER. "DEAR BO," IT SAYS, "NO.")'] },
      { lines: ['(A PAPER BOAT, A LONG WAY FROM ANY WATER. SOMEBODY FOLDED IT IN A TEMPER.)'] },
    ], { hide: { flag: 'bo.letter' } }, ','),

    // ---- Foes ----
    f: { tile: ':', ent: { t: 'enemy', kind: 'silverfish' } },
    k: { ent: { t: 'enemy', kind: 'crane' } },
    w: { tile: ',', ent: { t: 'enemy', kind: 'tapeworm' } },
    j: { ent: { t: 'enemy', kind: 'hiss', hide: { flag: 'pw.done' } } },
    // The last of the hundred, still on guard round THE BOOTS.
    n: { ent: { t: 'enemy', kind: 'paperguard' } },
  },
}
