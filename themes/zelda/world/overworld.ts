/**
 * The overworld: one 144×48 map the camera scrolls over freely. The town
 * (PHAREIM.NO, phareim.no's front door) fills the west 40 columns: Petter's
 * house and the library with the terrace on top (the front page) and the stairs down through it
 * (`stairs.ts`), the arcade, the fountain, CHECK IN, the NEW LOOK
 * stall above the beach, the KODING KATA stand west of
 * Sleeper News (two nerds and their old computers; kata.phareim.no), the coast with
 * the SLEEPER newsstand (Sleeper's feed, read in a panel), the pier, and east of it a quiet beach (two DJs,
 * a bonfire, people lying about). The coast road
 * runs east along the water into Home Glade and round to the Keeper's hut. The square leads straight east into Whisper Woods.
 * East of that the old Neon Coast: Whisper Woods (NW), Night Market (N),
 * Hollow Graves (NE, the Shrine's door), Home Glade (SW), the Crossroads and
 * Mirror Lake (SE).
 *
 * One gate leads on from the coast (`gates.ts`): north out of Whisper Woods, past a boulder, between two lamp posts,
 * into the Paperwood (`paperwood.ts`). The pier ends at its last step: past the cape the sea is not recorded yet.
 *
 * The start stands out in the middle of the plaza (tile 17,10), facing Petter's
 * house, so its door and at least two buildings are in view on a phone and on a
 * desktop. tests/portal-world.test.mjs checks both. The town has no enemies.
 * Tile legend: types.ts. Marker chars are listed in `marks` below.
 */
import type { MapDef, Mark, TalkAsk, TalkBranch } from '../types'
import { INTRO } from './intro'
import { gateWarp, LEFT_BEHIND } from './gates'

/** The town is the first 40 columns; everything east of it is the coast, including the expanded woods. */
export const TOWN_W = 40

/** The Keeper's own share in it, and what became of it: he tells the first once the king is down, the second when the sun has set. */
const OFFER = ["KEEPER: IT'S DANGEROUS TO GO ALONE, TAKE THIS"]
const SOUP = ['KEEPER: FORTY-ONE YEARS I KEPT THAT SHRINE. ONE TUESDAY I WENT HOME FOR SUPPER.', 'KEEPER: IT WAS ONLY SOUP.']
const SET = 'KEEPER: THE SUN SET. I WENT UP AND WROTE IT DOWN. TONIGHT I AM SITTING UP WITH IT, TO BE SURE.'

/** Where things are, from the KID in town; and what he says first on the last and the first day of the year outside. */
const WAYS = [
  'KID: IF IT GLOWS, PRESS {A}. ARCADE WEST. PETTER NORTH, UNDER HIS NAME.',
  'KID: THE SUN IS STUCK, SO NO BEDTIME. THE KEEPER, BY THE FOUNTAIN, WANTS IT MENDED. NO HURRY.',
]
const EVE = 'KID: HAPPY NEW YEAR, OUT THERE! IN HERE IT IS UP TO MY COUSIN. HE LIVES IN THE NIGHT MARKET.'
/** What the KID in the NIGHT MARKET keeps his word on, and how he asks for his bombs back (`why` first, `yes` when he has them). */
const MIDNIGHT = 'MIDNIGHT, BY THE FOUNTAIN. I WILL NOT START WITHOUT YOU.'
const threeBombs = (why: string, yes: string): Pick<TalkBranch, 'lines' | 'ask'> => ({
  lines: [why, 'KID: IF YOU HAVE SOME LEFT, I NEED THREE. FOR SCIENCE. DO NOT ASK MY MOM.'],
  ask: {
    options: ['THREE BOMBS', 'NOT NOW'],
    replies: [[yes], ['KID: THAT IS WHAT MOM SAYS.']],
    set: ['ny.given', null],
    cost: { bombs: 3, short: ['KID: THAT IS NOT THREE. I CAN COUNT TO THREE.'] },
  },
})

/** What Bo is told of the letter in the wood. The hero has never said a word, and NOTHING is the one time that is a lie. (It is under the pointer: he asks again after it, and a letter given is given.) */
const LETTER: TalkAsk = {
  options: ['THE LETTER', 'NOTHING'],
  from: 1,
  replies: [
    ['(HE READS IT. IT IS ONE WORD. IT TAKES HIM SOME TIME.)', 'BO: ...WELL. SHE SPELLED MY NAME RIGHT.', '(HE FOLDS IT BACK THE WAY IT WAS. NOT AS WELL.)'],
    ['BO: NO. I DID NOT THINK SO.'],
  ],
  set: ['bo.letter', 'bo.turn'],
}
/** What the ghost remembers of his grave: two stones lie by the baker, and one of them has that man at its feet. */
const BESIDE = 'GHOST: I HAD THE BAKER BESIDE ME. SHE ROSE EARLY. AT MY FEET, A MAN WHO WAS PROVED RIGHT.'
/** A stone in the Hollow Graves, and what is cut in it. */
const grave = (line: string): Mark => ({ tile: 'G', ent: { t: 'sign', lines: [line] } })
/**
 * One of the five the rain has had the name off. `was`: what it still says on Side B, where the rain has not been yet. The ghost
 * has forgotten which is his, and once he has asked (`grave.asked`) each of them can be answered for him: `felt` is what a
 * hand on the stone says to HIS, and `found` is on the one it is true of. Nothing else tells them apart, least of all their
 * looks (`render/paper/zones/coast/graves.ts`).
 */
const worn = (was: string, felt: string, found = false): Mark => ({
  tile: 'G',
  ent: {
    t: 'sign',
    lines: ['(THE NAME HAS WORN OFF.)'],
    alt: [
      { when: { view: 'iso' }, lines: [was] },
      ...(found ? [{ when: { flag: 'grave.found' }, lines: [was] }] : []),
      {
        when: { flags: ['grave.asked'], not: ['grave.found'] },
        lines: ['(THE NAME HAS WORN OFF. IS THIS THE GHOST\'S?)'],
        ask: { options: ['HIS', 'NOT HIS'], replies: [[felt], ['(YOU LEAVE IT TO WHOEVER IT IS.)']], set: [found ? 'grave.found' : null, null] },
      },
    ],
  },
})

/** The middle of the sun that shines in Mirror Lake, tiles. */
export const LAKE_SUN = { x: 133, y: 35.7 } as const

export const OVERWORLD: MapDef = {
  id: 'overworld',
  name: 'THE NEON COAST',
  kind: 'overworld',
  look: 'coast',
  track: 'overworld',
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTƧTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT####################################',
    'TTTTTTTTTTTTTTT,,,,,,,,,,,,,,,,TTTTTTTTTTTTTtRtTTTTTTTTTTTTTTTTTTTTTTTTT...TTTTTTTTTTTTTTTTTTTTTTTTT.TTTTTTT#T:..................:T######II#####',
    'TTTTTTTTTTTTTTT,,,,,,,,,,,,,,,,TTTTTTTTTTTT:.Ʒ;;:TTTT.ł.TTTTTTT.:.TTTT.......TTTTTTT..TT;TT..TTTTT.....TTTTT#..HHHHHHH....HHHHHHH..#####IVVI####',
    'TTHHHHHHHHHTHHHHHHHHHH,,HHHHHHHTTTTTTTTTTT..Ɓ,...TTTT□□□TTTTTTT.5.TTT.........TTTTT.....~..::.TTTT..Ǵ:.T;TTT#..HHHHHHH....HHHHHHH..#####IW.I####',
    'TTHHHHHHHHHTHHHHHHHHHH,,HHHHHHH....:..TTTT:..4..Œ:.....;;..TTTT...TTT..ZZZZZ..TT;.....~~~~~.;:.TTT....;...TT#t.HHHMHHH.t..HHHMHHH.t######RR#####',
    'TTHHHHHHHHHTHHHHHHHHHH,,HHHHHHH.:.....TTTT..:.....TTTTT;;;..TTTTRTTT...ZZZZZ..T..a....~~~.~~.;.TTTT:.TT.:.TT#..HHHBHHH....HHHÛHHH..##T:...,..:T#',
    'TTHHHHHHHHHtHHHHHHHHHH,,HHHHHHHt......TTTTT:......Į.TTTT;;..TTTT.TTT...ZZƇZZ...:...............TTTTTTTTT*TTT#.....E....:.N...,.....##.Āz.ā,.Ă..#',
    'TTHHHHßHHHH.HHHHHpHHHH,,HHHŁHHH...:..:TTTTTT........;TTTT...TTT;.;TTT.t.,,,.t.T.....T..........:.;.TTTT..:TT#.t,,,,,,,,,,,,,,,,,,t.##..ň..,....#',
    'TTTT,¤¤¤Ð,,,,,,,,,,,,,,,,,,,,,,,......TTTTTTT..TTT;;;;TT..a..TT...TTT....,...TT.:..TT.........;..;...TT.TTTT#..,:,,,,,,,,,,,,,,:,..##.ă..Ą,.ą.g#',
    'TTT.,,,,,,,,,::,,,,,,,,,,,,,,::......TTTTTTT...TTTT;;TTT.....TT.;.TT.ǳ:..,...TTT...TT..........,,,,,.:.:....#..,,,,,t~~~~t,,,,,,,..##z....,....#',
    'TT..:.......::,,,@,,,,,,2,3,,,...:....TTTTT;..;..TTTTTTT..d,,,..;...,,,,,,,,...;.;............:....;,,,;.:.,...,,,,,,~~~~,,,,y,,,..##.Ć..ć,.Ĉ..#',
    'TT....:...:..,,,,,t~~~~t,,,,,,....T...TTTTT;;...;TTTTTTTT.,,,...;...,.;.;:..,,,..;..:.t.....t.T.T.:;.:.,,,,,...,,,,,,~~~~,,,,,,,,..##:....,....#',
    'TT...........,,,,,,~~~~,,,,,,,ZZZ.....TTTTTT;...;.Ħ.TTTTT,,,T;;TTTTTTTTT....:..,,,,,,,.......TTTTT...;......#..,,,,,t~~~~t,,,,,,,....,,,,,,.,,,,',
    'TT..HHHHHHHHH,,,8,,~~~~,,,,,,,ZǼZ.....TT...TTa.;;...TTTT,,,T;;;;TTTTTTT............:.:;..TTTTTTT........TTTT#..,:,,,,,,,,,Ж,,,,:,.......+...,,,,',
    'TT..HHHHHHHHH,,,,,t~~~~tu,,,,,,,.v:..ΩTT.Đ.TT...d..;TTT,,,;;*;;TTTTTTT.........T...T.T~.TTTTTTT.........TTTT#.t,,,,,,,k,,,,,,,,,,t.##.ĉ..Ċ..ċ..#',
    'TT..HHHHHHHHH,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,.....,,,,TT;;*;*;TTTTTT..........TTTT~~~~~~~TTTTT.........TTTT#T..:nn..,,,,...nn:..T.##.....ō....#',
    'TTTtHHHHHHHHHt,,,,,,,,,,9,,,,,,,,,,,,,,,,,,,,,T..TTTT;;;;;;;*;TTTTTTTT..........T.T~~~~~~~T.TT..........TTTT#TT*....:,,,,:....*..TT##T.Č..č..Ď.#',
    'TT..HHHHUHHHH,,,,,,,,,,,,,,:........TTTTTTTT,,...TTTTTTTTTTTTTTTTTTTT..............~~~~~~~:..............TTT#TTT*...,,,,,,....*TTTT##T.........#',
    'TT..,,,,,,,,,,,,,,,,,,,,,,::..........TTTTTT,,...TTTTTTTTTTTTTTTTTTTTT.t.....t.....;....;:.e....t.....t.TTTT#TTTT..&.,,,,,...TTTTTT##TT.......T#',
    'TT...:T....t.......,,,.......t...:T...TTTTTT,,..TTTTTTTTTTTTTTTTTTTTTTTT..........;......;.............TTTTT#TTTTTTTTTT,,TTTTTTTTTT##TT..*..*.T#',
    'TT.............::..,,,0.::............TTTTTT,,..TTTTTTTTTTTTTTTTTTTTTTTTTT..:.T:TT.;...;....;TTTT:....TTTTTTTTTTTTTTTTT,,TTTTTTTTTTT#TTT..z..TT#',
    'TTTTTTTTTTTTTTTTTT.,,,.TTTTTTTTTTTTTTTTTTTTT,,...TTTTTTTTTT:.:TTTTTTTTTTTT.....TTTTT........TTTTT.;;..TTTTTTTTTTTT:....,,.....:...TT#TT;;..;;TT#',
    'TT......T.....HHH..........T.......T..TTTTTT,,.,..:TTTTTT*......*TTT.TTT;;.....TTTTTT;;.....T.:.:......TTT.TTTTTT..j...,,......*...T#T;;;...;TT#',
    'TT..T:......T.HHH::,,,:.:.....ZZZ.....TTTTT.,,.,..........................;...;.:.TTT.::;;....;,,,,...::.......,,,,,,,,,,,..!......T#T;..q..;;T#',
    'TT.*..;;.ZZZ..HHH..,,,...*...*ZÞZ;:.*.TTTT.....,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,....T.T:.T;...,,..::,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..;.....;TT#',
    'TTT.)...ZZķZZtnmnt.,,,t:ë..:..t......TTTTT..HHHHHH.,.:........;;;.......;....;.,,,...;.;.;:,,...;......;;...t.qTT........,,,,,,,,,,,...;..;..TT#',
    '<,**,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,HHHHHH.,..........;;;....;.T...:...;..,,,,,,,,,....TTTTT;:.;...T...TTT..*....,,..j...:TT#TTTTTTTTTT#',
    '<,**,,,,,,,,,,,,,,,,,,J,,,,,,,,,,,,,,,,,,,,,HHHHHH.,...t..e...;;;...TTT.....:.T.....t..t.:..TTTTTTT...:..;TT...TTTTTTTTTT,,TTTTTTTTT############',
    'TT.T...............t,t-Ǯ--------------TTTT,,HHHhHH.,.......:........TTT:...:;..~~~~~~==~~~~~~TTTTTT...d;:.TT...TTTTTTTTTT,,TTTTTTTTTTTTTTTTTTTTT',
    'TT~~~~~~~~~~~~~~~~~~=Ŋ--ZZZ-----ZZZ---TTTT,,t......,.........*..*...TTT.......~~~~~~~==~~~~~~~~TTT:..;;..;.T...TTT:.....,,...:..*....:....TTTTTT',
    'TT~~~~~~~~~~~~~~~~~~=---ZØZ--ü--Z]Z---TTTT,,,,1....,............e...TTT..e..;.~~~~~~~==~~~~~~~~~TTT.......TT...TT.....,,,,,,,,,,,,,,,,,,,,,,,,,,',
    'TT~~~~~~~~~~~~~~~~~~=-t--------------tTTTT:?.o.....,.......:........TTT...;..~~~~~~~~==~~~~~~~~~TTT.......TT...TT...,,...~~~~~~~~~~~~~~~~~.,,.,,',
    'TT~~~~~~~~~~~~~~~~~~=------Æ-å-Å---Ș--TTTT....,,,,,,.....;;;;.....*.TTTT;;...TT~~~~~~==~~~~~~~TTTTTT.....TTT...TT..,,..~~~~~~~~~~~~~~~~~~~~~,,.T',
    'TT~~~~~~~~~~~~~~~~~~=--é----æ-ø-------TTTTT..,.................;;...TTTTT;....T..T..t;.t~....:..T.TT.:...TTT...TT..,..~~~~~~~~~~~~~~~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~=~~~~~~~~~~~~~~~Ē~TTTTTT.,..:.....*.................;T.;;......,,,,,,,,,,,.....:........:..TT..,.~~~~~~~~~~~~~~~~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~ĳ~~~~~~~~~~~~~~~~~TTTTT..,.....*..*..e..........;.;.;..:..:,,,,.:.:....:.;,,,,;..:.;.......TT..,.~~~~~~~~~Ŏŏ..Ŧ.~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~=~~~~~~~~~~~~~~~~~TTTT...,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,.....T;..TT..T;....,,,,,,,,,,,,,,,,,,===========.6...~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~Ƒ~~~~~~~~~~~~~~~~~TTTT:...;;;.......:.......;;..............;TTTTTTTTTTTTT....:..;...;:;...,,,,,.~~~~~~~~~.....~~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~Ƥ~~~~~~~~~~~~~~~~~TTTT...;;;;;..rrr.....*.......;TT:..TT.......TTTTTTTT...........T...TT...TT..,.~~~~~~~~~~~~~~~~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT....;;;.rr.7.r....:.....e.TTTTTTTT:.......TT:TTTT;.:..:..TTTTTTTTT...TT../..~~~~~~~~~~~~~~~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT........rr...r........*...TTTTTTTT....e..;.:...;....:.;..TTTTTTTTT...TT..,,..~~~~~~~~~~~~~~~~~~~~~.,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT.:.......rrrr..........;;;TTTTTTTT;.......:..:...;.a....TTTTTTTTTT...TT...,,...~~~~~~~~~~~~~~~~~...,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT..~~~.............:...;;;;TTTTTTTTT:..:.......;..:.....TTTTTTTTTTT...TT.....,,,,,,,,,,,,,,,,,,,,,,,,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT.~~~~~.....*.............:TTTTTTTTTT.T.TT....ǵ...TTTTTTTTTTTTTTTTT..TTT.:...`.......;;;......`...:...T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT..~~~.....:.......*.......TTTTTTTTTTTTTTTT;....TTTTTTTTTTTTTTTTTTTTTTTT....*..j.......;;;....tA......T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTTT......TT.....TT......TTTTTTTTTTTTTTTTTTTTTT.TTTTTTTTTTTTTTTTTTTTTTTTTT#######################%#######',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT#######################Q#######',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT################################',
  ],
  areas: [
    // The beach plays its own slow track while you are on the sand (first match wins).
    { name: 'THE BEACH', x: 21, y: 28, w: 17, h: 6, track: 'beach', entry: 'start' },
    { name: 'PHAREIM.NO', x: 0, y: 0, w: 40, h: 48, track: 'village', entry: 'start' },
    { name: 'WHISPER WOODS', x: 40, y: 0, w: 68, h: 20, entry: 'woods' },
    { name: 'NIGHT MARKET', x: 108, y: 0, w: 24, h: 20, track: 'village', entry: 'market' },
    { name: 'HOLLOW GRAVES', x: 132, y: 0, w: 12, h: 28, entry: 'graves' },
    // Arriving without the blade, the Keeper calls you over and tells the story (once).
    {
      name: 'HOME GLADE', x: 40, y: 20, w: 72, h: 28, entry: 'glade',
      intro: { lines: INTRO, who: 'keeper', flag: 'intro', when: { notFlag: 'item:sword' } },
    },
    { name: 'THE CROSSROADS', x: 112, y: 20, w: 20, h: 8, entry: 'crossroads' },
    { name: 'MIRROR LAKE', x: 112, y: 28, w: 32, h: 20, entry: 'lake' },
  ],
  // Neon on the commercial roofs. The library has a wooden sign over its door.
  decals: [
    { x: 8.5, y: 14, text: 'ARCADE', scale: 2, align: 'center', tone: 'rose' },
    { x: 6.5, y: 3.8125, text: 'VIP', scale: 3, align: 'center', tone: 'gold' },
    // The newsstand's roof: the wordmark of sleeper.phareim.md, over the stand's own NEWS board.
    { x: 15.5, y: 22.1, text: 'SLEEPER_', scale: 1, align: 'center', tone: 'rose' },
    // Night Market's second arcade hall, mirroring the Night Market Shop across the plaza.
    { x: 125.5, y: 2.55, text: 'ARCADE II', scale: 2, align: 'center', tone: 'cyan' },
  ],
  // Continue points per area (death puts you back at the last one visited),
  // the Keeper's hut door (stepping out of it), and where the town's doors put you back outside.
  entries: {
    hut: { x: 47.5, y: 28.5, dir: 'down', out: true },
    woods: { x: 47, y: 17.5, dir: 'up' },
    market: { x: 120, y: 17.5, dir: 'up' },
    graves: { x: 133.5, y: 12.5, dir: 'right' },
    crossroads: { x: 120.5, y: 24.5, dir: 'right' },
    lake: { x: 122, y: 29.5, dir: 'down' },
    home: { x: 17.5, y: 8.5, dir: 'down' },
    library: { x: 27.5, y: 8.5, dir: 'down' },
    wildwood: { x: 1.5, y: 26.5, dir: 'right' },
    arcade: { x: 8.5, y: 18.5, dir: 'down' },
    nightarcade: { x: 125.5, y: 6.5, dir: 'down' },
    // The VIP hall's door is roped off without a family session; the rope is the row in front of it, so out is a row further.
    vip: { x: 6.5, y: 9.5, dir: 'down' },
    // Back from the auth page: in front of the guard, who asked for the login.
    vipguard: { x: 8.5, y: 9.5, dir: 'up' },
    // Back from the Paperwood through the gate: on the road just south of the warden (and clear for old saves without item:cassette).
    'gate-fell': { x: 45.5, y: 3.5, dir: 'down' },
    // The three gates that are healed over (docs/worlds/parked.md): a save made at one continues where it stood.
    'gate-spore': { x: 121.5, y: 2.5, dir: 'down' },
    'gate-sand': { x: 141.5, y: 12.5, dir: 'left' },
    'gate-lawns': { x: 141.5, y: 37.5, dir: 'left' },
  },
  // The gate's lamps (their posts are lamp tiles; this is their glow on the ground).
  props: [
    { kind: 'glow', x: 45.5, y: 1, w: 3.5, tone: 'gold' },
  ],
  marks: {
    // The pier: a place to stand and look out. (The entry keeps the ferry's name: saves continue at it.)
    'Ƒ': { ent: { t: 'entry', id: 'ferry', dir: 'up' }, tile: '=' },
    'Ŋ': {
      ent: {
        t: 'sign',
        lines: ['THE PIER. MIND THE LAST STEP.', 'THE FERRY IS TIED UP. ASK THE FERRYMAN AT THE END.'],
        alt: {
          when: { view: 'iso' },
          lines: ['FERRY TIMETABLE - 1986: 06:00 NORTH CAPE. 18:00 LAST CROSSING.'],
        },
      },
    },
    'ĳ': { tile: '=', ent: { t: 'npc', id: 'then.pier.waiter', look: 'driver', dir: 'down', ghost: true, talk: [] } },
    'Ƥ': {
      tile: '=',
      ent: {
        t: 'npc', id: 'ferryman', look: 'guard',
        talk: [
          // With Luna at the hero's heels. (Nobody says how they know each other.)
          {
            when: { flags: ['luna', 'gateShut'], not: ['luna.home', 'said.ferryman.across'] }, set: 'said.ferryman.across',
            lines: ['FERRYMAN: EVENING, MISS. ...SEVEN ACROSS STILL HAS ME BEAT.', 'LUNA: PLACE.', 'FERRYMAN: PLACE. ...WELL. THERE IT IS.'],
          },
          { when: { flags: ['item:prism'], not: ['said.ferryman.night'] }, set: 'said.ferryman.night', lines: ['FERRYMAN: SO NOW IT GETS DARK. THE VIEW IS STILL FREE. THERE IS ONLY LESS OF IT.'] },
          {
            lines: [
              'FERRYMAN: NO BOAT TODAY. PAST THE CAPE THE SEA IS BLANK TAPE.',
              'FERRYMAN: NOBODY HAS RECORDED IT YET. I ROWED OUT ONCE. IT HISSES.',
              'FERRYMAN: STAND HERE AS LONG AS YOU LIKE, THOUGH. THE VIEW IS FREE.',
            ],
          },
        ],
      },
    },
    // TUVA by the pier and BO on the beach (forty years ago he was the one with the van: docs/worlds/paperwood.md).
    'Ǯ': {
      tile: '-',
      ent: {
        t: 'npc', id: 'q.map.kid', look: 'kid',
        talk: [
          { when: { flags: ['item:prism'], not: ['said.tuva.night'] }, set: 'said.tuva.night', lines: ['TUVA: THE WAVES ARE NOT THE SAME IN THE DARK. I HAVE HAD TO START AGAIN.'] },
          { when: { flag: 'pw.done' }, lines: ['TUVA: A LADY WITH A SWORD ASKED ME WHAT YEAR IT WAS. I TOLD HER. SHE SAT DOWN FOR A BIT.'] },
          { lines: ['TUVA: I AM COUNTING THE WAVES. THAT ONE DOES NOT COUNT. I HAVE HAD IT BEFORE.'] },
        ],
      },
    },
    'Ș': {
      tile: '-',
      ent: {
        t: 'npc', id: 'q.act.busker', look: 'bo',
        talk: [
          {
            when: { flags: ['deck.whisper', 'deck.grove', 'deck.troll', 'deck.leader', 'deck.label', 'deck.window', 'deck.reel', 'deck.understory'], not: ['said.bo.alldecks'] },
            set: 'said.bo.alldecks',
            lines: ['BO: EIGHT REELS? LOOK, THE POND WAS DARK, THE HEADLIGHTS WERE GOOD, AND MOSTLY I LED IT.'],
          },
          // The letter in the wood (`paperboat`, `paperwood.ts`): he asks once on top of everything. Told NOTHING he asks again, and
          // given it he speaks of the boat till it is seen on the water, every other time (`bo.turn`: it has just been said).
          { when: { flags: ['said.boat.read'], not: ['bo.asked'] }, set: 'bo.asked', lines: ['BO: YOU HAVE BEEN UP THERE. THERE WAS NOTHING FOR ME, WAS THERE?'], ask: LETTER },
          { when: { flags: ['deck.label'], not: ['pw.done', 'said.bo.sign'] }, set: 'said.bo.sign', lines: ['BO: SHE WROTE IT ON A FIELD, SO NOBODY COULD SAY THEY DID NOT SEE IT. I SAW IT.'] },
          { when: { flags: ['item:prism'], not: ['item:trackEngine', 'pw.done', 'said.bo.night'] }, set: 'said.bo.night', lines: ['BO: TWO LIGHTS UP NORTH, LOW DOWN, CLOSE TOGETHER. ONLY AT NIGHT. ...I KNOW THOSE LIGHTS.'] },
          { when: { flags: ['bo.asked'], not: ['bo.letter', 'bo.turn'] }, lines: ['BO: YOU ARE SURE THERE WAS NOTHING?'], ask: LETTER },
          { when: { flags: ['bo.letter'], not: ['said.boat.afloat', 'bo.turn'] }, set: 'bo.turn', lines: ['BO: IT WAS A GOOD BOAT. SOMEBODY SHOULD PUT IT IN THE WATER.'] },
          { when: { flag: 'pw.done' }, clear: 'bo.turn', lines: ['BO: SHE IS BACK? TALL, SWORD, GIVES ORDERS? ...SHE IS GOING TO ASK ABOUT THE VAN.'] },
          { when: { item: 'trackEngine' }, clear: 'bo.turn', lines: ['BO: THE LIGHTS ARE STILL ON? ...I TOLD THEM THAT WAS A GOOD VAN.'] },
          { when: { flag: 'deck.window' }, clear: 'bo.turn', lines: ['BO: I DID NOT CRASH IT. I PARKED IT. THE POND WAS NOT MARKED.'] },
          ...['deck.whisper', 'deck.leader', 'deck.label'].map(flag => ({ when: { flag }, clear: 'bo.turn', lines: ['BO: FORTY YEARS AGO? SURE I WAS THERE. I MORE OR LESS LED IT.'] })),
          { clear: 'bo.turn', lines: ['BO: THIS ONE HAS NO ENDING. I PLAY IT TILL PEOPLE LEAVE. IT WORKS EVERY TIME.'] },
        ],
      },
    },
    // Folded again and put on the sea by the time one next comes by. Nobody says by whom.
    'Ē': {
      tile: '~',
      ent: {
        t: 'npc', id: 'bo.boat', look: 'boatlet', hide: { notFlag: 'bo.letter' }, later: true,
        talk: [{ set: 'said.boat.afloat', lines: ['(A PAPER BOAT, FOLDED TWICE. ONE OF THE TIMES BADLY. IT FLOATS.)'] }],
      },
    },
    // ---- The gate into the Paperwood (gates.ts): the warp's entry over there is `gate-<id>` ----
    'Ƨ': gateWarp('fell'),
    'Ɓ': { tile: 'S', ent: { t: 'sign', lines: ['↑ THE PAPERWOOD. THE SAME FOREST, FURTHER IN.', 'KEEP YOUR VOICE DOWN. IT KEEPS THINGS.'] } },
    // THE DRIVER: the first of the old decks (docs/worlds/paperwood.md, "Decks"), in the glade before the gate, clear of the boulder and the chest.
    'Œ': {
      ent: {
        t: 'deck', id: 'whisper',
        a: ['(A TAPE MACHINE, HALF SWALLOWED BY MOSS. IT IS WARM.)'],
        b: [
          'BO: SO YOU WANT A VAN.',
          'ALMA: A VAN, A DRIVER, AND NO QUESTIONS.',
          'BO: LADY, I HAVE DRIVEN THROUGH HAIL, HORNETS AND A MARRIAGE. WHAT IS IN THE WOODS?',
          'MOSSA: A FOUR HUNDRED YEAR OLD SORCERER WHO WEARS PEOPLE.',
          'BO: ...THAT IS EXTRA.',
        ],
        cast: [{ look: 'alma', dx: -1.5, dy: 0.2, dir: 'right' }, { look: 'mossa19', dx: -1.9, dy: 1.9, dir: 'right' }, { look: 'driver', dx: 1.05, dy: 0.35, dir: 'left' }],
      },
    },
    // The Paperwood needs Side B to cross its view blocks: the warden holds the gate until THE B-SIDE is earned.
    'Ʒ': {
      tile: ',',
      ent: {
        t: 'npc', id: 'warden.woods', look: 'guard', hide: { flag: 'item:cassette' },
        talk: [
          ...LEFT_BEHIND,
          {
            lines: [
              'WARDEN: FIVE WENT UP ONCE, WITH A VAN. FOUR CAME DOWN. NO VAN.',
              'WARDEN: THE GATE IS NOT LOCKED. IT IS STUCK, LIKE THE SUN. SOMEBODY MUST MAKE THE STATIC LET GO.',
            ],
          },
        ],
      },
    },
    // ---- The town ----
    '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
    p: { tile: 'D', ent: { t: 'warp', to: 'home', entry: 'door' } },
    'Ł': { tile: 'D', ent: { t: 'warp', to: 'library', entry: 'door' } },
    U: { tile: 'D', ent: { t: 'warp', to: 'arcade', entry: 'door' } },
    // The VIP hall, north of the arcade: the kids' games. The rope ('¤') across its door is down for family.
    'ß': { tile: 'D', ent: { t: 'warp', to: 'vip', entry: 'door' } },
    'Ð': {
      tile: ',',
      ent: {
        t: 'npc', id: 'vipguard', look: 'guard', dir: 'left',
        talk: [
          {
            when: { session: true },
            lines: ['GUARD: EVENING. THE ROPE IS DOWN FOR YOU. GO RIGHT IN.', 'GUARD: THE KIDS\' GAMES ARE INSIDE. NO TROUBLE FROM ME.'],
          },
          {
            lines: ['GUARD: HOLD ON. THE VIP HALL IS FAMILY ONLY.', 'GUARD: LOG IN WITH A FAMILY ACCOUNT TO COME IN.'],
            panel: 'account',
          },
        ],
      },
    },
    // The newsstand leaves nothing: A opens the shell's `news` panel, where Sleeper's feed
    // (sleeper.phareim.md, what the AI agents on Petter's server write) is read inside the game.
    m: { tile: 'n', ent: { t: 'exit', id: 'kiosk', to: { panel: 'news' }, look: 'kiosk', label: 'SLEEPER NEWS', side: 'down' } },
    // The beach, east of the pier: two DJ booths on the sand, each a table between two speakers
    // with the DJ behind it (the Z tiles around the exit are the speakers and the DJ's spot). The one
    // who builds it live leads to Jam, the one with the records to the radio.
    'Ø': {
      tile: 'Z',
      ent: {
        t: 'exit', id: 'jam', to: { url: 'https://jam.phareim.no' }, look: 'booth', art: 'mixer', label: 'JAM', side: 'down',
        lines: ['DJ: NO HURRY. I LAY ONE LOOP ON ANOTHER AND SEE WHERE THE TIDE TAKES IT.', 'THERE IS ROOM FOR ONE MORE. WANT TO PLAY ALONG?'],
      },
    },
    ']': {
      tile: 'Z',
      ent: {
        t: 'exit', id: 'radio', to: { url: 'https://radio.phareim.no/?from=phareim' }, look: 'booth', art: 'records', label: 'RADIO', side: 'down',
        lines: ['DJ: JUST RECORDS, FRIEND. RADIO PHAREIM: TEN STATIONS, AND THE MUSIC IS MADE UP AS IT PLAYS.', 'TUNE IN?'],
      },
    },
    // The tree above the coast road, across from the beach (its crown is drawn by render/tree.ts from the day's counts).
    'ë': { tile: '.', ent: { t: 'npc', id: 'coast.tree', look: 'tree', talk: [{ lines: ['(A TREE ON THE COAST ROAD. THE LEAVES TURN TOWARD THE SEA.)'] }] } },
    // The people on the sand and their fire (letters with marks, since the town has used up the plain ones). What a night
    // is to each of them (`said.<who>.night`, here and on the rest of the coast) is said once, and is true at any hour.
    'å': { tile: '-', ent: { t: 'npc', id: 'bonfire', look: 'bonfire', talk: [{ lines: ['(THE FIRE CRACKLES. SOMEBODY HAS PUT A KETTLE ON IT.)'] }] } },
    'æ': {
      tile: '-',
      ent: {
        t: 'npc', id: 'beach.smoker', look: 'smoker', dir: 'right',
        talk: [
          { when: { flag: 'item:prism' }, lines: ['(A LONG, SLOW EXHALE.)', 'SMOKER: LOOK AT THAT. IT ALL WORKED OUT. SIT DOWN ANYWAY.'] },
          { when: { notFlag: 'item:sword' }, lines: ['(A LONG, SLOW EXHALE.)', 'SMOKER: EASY, LITTLE ONE. WHATEVER IT IS, IT CAN WAIT UNTIL THE SONG IS OVER.'] },
          { lines: ['(A LONG, SLOW EXHALE.)', 'SMOKER: A STATIC KING, YOU SAY? SIT DOWN A MINUTE. HE ISN\'T GOING ANYWHERE.'] },
        ],
      },
    },
    'ø': {
      tile: '-',
      ent: {
        t: 'npc', id: 'beach.guitar', look: 'guitar', dir: 'left',
        talk: [
          { when: { flags: ['item:prism'], not: ['said.guitar.night'] }, set: 'said.guitar.night', lines: ['GUITAR: THERE IS A FOURTH CHORD. IT ONLY WORKS AT NIGHT.'] },
          { lines: ['GUITAR: I KNOW THREE CHORDS. THE SEA DOESN\'T MIND.'] },
        ],
      },
    },
    'Æ': { tile: '-', ent: { t: 'npc', id: 'beach.hippie1', look: 'hippie', dir: 'right', talk: [{ when: { flag: 'item:prism' }, lines: ['HIPPIE: IT FINALLY SET. GOOD FOR IT. WE WILL CATCH THE NEXT ONE.'] }, { lines: ['HIPPIE: THE SUN HAS BEEN SETTING FOR THREE NIGHTS. BEST SUNSET I EVER SAW.'] }] } },
    'Å': {
      tile: '-',
      ent: {
        t: 'npc', id: 'beach.hippie2', look: 'hippie', dir: 'left',
        talk: [
          { when: { flags: ['item:prism'], not: ['said.hippie.night'] }, set: 'said.hippie.night', lines: ['HIPPIE: THE RADIO SAID GOODNIGHT. IT HAS NEVER DONE THAT BEFORE.'] },
          { lines: ['HIPPIE: THAT DJ HAS PLAYED SINCE BEFORE THE SUN STUCK. NOBODY HAS ASKED THEM TO STOP.'] },
        ],
      },
    },
    'ü': {
      tile: '-',
      ent: {
        t: 'npc', id: 'beach.twirler', look: 'twirler',
        talk: [
          { when: { flags: ['item:prism'], not: ['said.dancer.night'] }, set: 'said.dancer.night', lines: ['DANCER: IN THE DARK NOBODY CAN SEE THAT YOU ARE NOT DANCING.'] },
          { lines: ['DANCER: YOU DON\'T DANCE TO THIS. YOU LET IT DANCE YOU.'] },
        ],
      },
    },
    'é': {
      tile: '-',
      ent: {
        t: 'npc', id: 'beach.sleeper', look: 'sleeper',
        talk: [
          { when: { flags: ['item:prism'], not: ['said.sleeper.night'] }, set: 'said.sleeper.night', lines: ['ZZZ...', '(THERE IS A NIGHT FOR THAT NOW. THEY HAVE A HEAD START.)'] },
          { lines: ['ZZZ...', '(SOMEBODY HAS BUILT A SANDCASTLE ON THEIR STOMACH.)'] },
        ],
      },
    },
    '8': {
      ent: {
        t: 'npc', id: 'townkid', look: 'kid', wander: true,
        talk: [
          // (On two days of the visitor's year, once.)
          { when: { eve: true, flags: ['item:sword'], not: ['said.townkid.eve'] }, set: 'said.townkid.eve', lines: [EVE] },
          { when: { eve: true, notFlag: 'said.townkid.eve' }, set: 'said.townkid.eve', lines: [EVE, ...WAYS] },
          { when: { notFlag: 'item:sword' }, lines: WAYS },
          { when: { flags: ['item:prism'], not: ['said.townkid.night'] }, set: 'said.townkid.night', lines: ['KID: IT GETS DARK NOW. I HAVE A BEDTIME AGAIN. I HOPE YOU ARE HAPPY.'] },
          { lines: ['KID: IS THAT A REAL BLADE? DON\'T SWING IT AT THE CAT.', 'KID: THE ARCADE IS WEST. PETTER AND THE LIBRARY ARE UP NORTH.'] },
        ],
      },
    },
    '9': { ent: { t: 'npc', id: 'towncat', look: 'cat', wander: true, talk: [{
      lines: ['A CAT SITS IN THE MIDDLE OF THE ROAD, AS IF IT OWNED IT.'],
      ask: {
        options: ['TALK', 'PET'],
        replies: [
          ['MRRROW.', '(THE CAT WAS HERE FIRST.)'],
          ['YOU SCRATCH THE CAT BEHIND THE EARS.', 'THE CAT APPROVES.'],
        ],
      },
    }] } },
    '0': {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: [
          "↑ PETTER'S HOUSE AND THE LIBRARY.  → WHISPER WOODS.  ↓ KODING KATA, SLEEPER NEWS AND NEW LOOK.",
          "← THE ARCADE AND THE VIP HALL.  ↓ THE COAST, THE BEACH AND THE KEEPER'S HUT.",
        ],
      },
    },
    // The west road: into the Wildwood, through a thicket only a blade gets through.
    '<': { tile: ',', ent: { t: 'warp', to: 'wildwood', entry: 'town' } },
    ')': { tile: 'S', ent: { t: 'sign', lines: ['← THE WILDWOOD', 'THE THICKET HAS GROWN OVER THE ROAD AGAIN. YOU WOULD NEED A BLADE.'] } },
    J: { tile: 'S', ent: { t: 'sign', lines: ['THE NEON COAST.   ← SLEEPER NEWS   ↓ THE BEACH', "FOLLOW THE ROAD EAST TO THE KEEPER'S HUT."] } },
    u: { tile: 'S', ent: { t: 'sign', lines: ['THE FOUNTAIN. MAKE A WISH.', 'NO COINS, PLEASE. THOSE ARE FOR THE ARCADE.'] } },
    v: { tile: 'S', ent: { t: 'sign', lines: ["THE KEEPER'S HUT: EAST, THEN SOUTH.", 'THE SUN WON\'T SET. THE KEEPER IS LOOKING FOR SOMEONE TO GO GET IT BACK.'], alt: { when: { item: 'prism' }, lines: ["THE KEEPER'S HUT: EAST, THEN SOUTH.", 'THE SUN SETS AGAIN. SOMEBODY GOT IT BACK.'] } } },
    'Ƈ': {
      tile: 'Z', ent: {
        t: 'exit', id: 'middag', look: 'chef', label: 'CHEF', side: 'down',
        to: { url: 'https://middag.phareim.no' },
        lines: [
          'CHEF: THE KEEPER STILL OWES ME A SOUP BOWL.',
          'CHEF: WANT TO SEE THE RECIPES ON MIDDAG?',
        ],
      },
    },
    'Đ': {
      tile: 'Z', ent: {
        t: 'exit', id: 'underskog', look: 'profile', side: 'down', label: "UNDERSKOG",
        to: { url: 'https://underskog.no/medlem/phareim' },
        lines: ["DEEPER INTO THE WOODS? VISIT PETTER ON UNDERSKOG?"],
      },
    },
    'Ħ': {
      tile: 'Z', ent: {
        t: 'exit', id: 'flickr', look: 'profile', side: 'down', label: "FLICKR",
        to: { url: 'https://www.flickr.com/photos/petterhareim/' },
        lines: ["SEE THE WORLD THROUGH PETTER'S LENS ON FLICKR?"],
      },
    },
    'Į': {
      tile: 'Z', ent: {
        t: 'exit', id: 'threads', look: 'profile', side: 'down', label: "THREADS",
        to: { url: 'https://www.threads.com/@phareim' },
        lines: ["FOLLOW THE THREAD TO PETTER ON THREADS?"],
      },
    },
    'Ŧ': {
      tile: 'Z', ent: {
        t: 'exit', id: 'thesis', look: 'thesis', side: 'down', label: "MASTER'S THESIS",
        to: { url: 'https://nva.sikt.no/registration/019c914c469f-1bc944b6-28df-4ab5-8897-b547243b6e0a' },
        lines: ["OPEN PETTER'S MASTER'S THESIS IN THE NATIONAL RESEARCH ARCHIVE?"],
      },
    },
    // The tape post on the east road: A flips the cassette once THE B-SIDE is unlocked (`Zelda.vue` gates `panel: 'view'`).
    'Ω': { tile: 'Z', ent: { t: 'exit', id: 'view', to: { panel: 'view' }, look: 'scope', label: 'TAPE POST', side: 'down' } },
    'Ǽ': { tile: 'Z', ent: { t: 'exit', id: 'checkin', to: { panel: 'account' }, look: 'stall', label: 'CHECK IN', side: 'down' } },
    // The NEW LOOK stall, above the beach: A at the counter opens the mirror
    // (the shell's `look` panel), where every part of the hero can be changed. The Z tiles are the rest of the stall.
    'Þ': { tile: 'Z', ent: { t: 'exit', id: 'look', to: { panel: 'look' }, look: 'stall', label: 'NEW LOOK', side: 'down' } },
    // The KODING KATA stand west of Sleeper News (2026-10-27): two nerds at a desk, old computers piled round it,
    // and kata.phareim.no behind it, small JavaScript and Java tasks with pixel monsters. `from=phareim` gives kata its
    // «Til byen» button back here. A stall like NEW LOOK, drawn as its own (`art: 'kata'`); the Z tiles are the rest.
    'ķ': {
      tile: 'Z',
      ent: {
        t: 'exit', id: 'kata', to: { url: 'https://kata.phareim.no/?from=phareim' }, look: 'stall', art: 'kata', label: 'KODING KATA', side: 'down',
        lines: [
          'ADA: PSST. YOU LOOK LIKE SOMEONE WHO CAN WRITE A LOOP.',
          'LINUS: SMALL PUZZLES IN JAVASCRIPT OR JAVA. SORT, TIDY AND MOVE PIXEL MONSTERS WITH CODE.',
          'LINUS: THE TASKS ARE IN NORWEGIAN.',
          '(THE COMPUTERS LOOK OLDER THAN THE TOWN. NONE OF THEM ARE PLUGGED IN. ALL OF THEM ARE ON.)',
          'PULL UP A CHAIR?',
        ],
      },
    },
    // ---- Home Glade ----
    '1': { ent: { t: 'entry', id: 'glade', dir: 'up' } },
    '2': { ent: { t: 'item', id: 'ow.sword', item: 'sword', lines: OFFER } },
    '3': {
      ent: {
        t: 'npc', id: 'keeper', look: 'keeper', dir: 'left',
        hide: { flags: ['item:prism', 'item:artHop'], hour: [0, 40] },
        talk: [
          {
            when: { notFlag: 'item:sword' },
            give: 'sword',
            lines: OFFER,
          },
          {
            // The art (`engine/moves.ts`): once, as soon as the blade is in hand.
            when: { flags: ['item:sword'], not: ['item:artHop'] },
            give: 'artHop',
            lines: ['KEEPER: ONE MORE THING. WHEN SOMETHING SWINGS, DO NOT BE THERE.'],
          },
          // His own share in it, once each, and what he knew of Alma; then the quest as ever. Never more than two of these
          // stand before it (tests/zelda-old-places.test.mjs).
          {
            when: { flags: ['fell', 'item:bombBag'], not: ['boss', 'gateShut', 'said.keeper.place'] }, set: 'said.keeper.place',
            lines: ['KEEPER: YOU FELL OVER SOMEWHERE. I KEPT YOUR PLACE.'],
          },
          { when: { flags: ['boss'], not: ['item:prism', 'said.keeper.soup'] }, set: 'said.keeper.soup', lines: SOUP },
          // (With the Gate shut first the prism lies there the moment the king falls: nobody comes by in between, and he tells
          // it all at once.)
          { when: { flags: ['item:prism', 'said.keeper.soup'], not: ['said.keeper.set'] }, set: 'said.keeper.set', lines: [SET] },
          { when: { flags: ['item:prism'], not: ['said.keeper.set'] }, set: 'said.keeper.set', lines: [...SOUP, SET] },
          {
            when: { flags: ['pw.done'], not: ['said.keeper.done'] }, set: 'said.keeper.done',
            lines: ['KEEPER: SO THE KING HAD A MASTER, AND ALMA HAD HIM BY THE COLLAR ALL THIS TIME.', 'KEEPER: AND I WAS CROSS THAT SHE NEVER WROTE.'],
          },
          {
            when: { flags: ['deck.leader'], not: ['pw.done', 'said.keeper.alma'] }, set: 'said.keeper.alma',
            lines: ['KEEPER: ALMA? SHE LEFT HER SPARE BLADE WITH ME, THAT DUSK. IN THE SQUARE. YES. THAT ONE.'],
          },
          {
            when: { flags: ['item:cassette'], not: ['deck.leader', 'pw.done', 'said.keeper.sideb'] }, set: 'said.keeper.sideb',
            lines: [
              'KEEPER: A BROKEN-TAB CASSETTE? I KNOW THAT HISS. IT DRIFTS FROM NORTH OF WHISPER WOODS.',
              'KEEPER: TURN IT OVER AND YOU WALK THE DUSK THEY LEFT IN. MIND WHAT YOU WAKE.',
            ],
          },
          {
            when: { notFlag: 'item:bombBag' },
            lines: ['KEEPER: THE KING? NORTH OF THE HOLLOW GRAVES, BEHIND RUBBLE. BOMBS FIRST. TRY THE WOODS.'],
          },
          {
            when: { flags: ['item:bombBag'], not: ['boss', 'gateShut'] },
            lines: [
              'KEEPER: BOMBS. GOOD. THE KING IS NORTH OF THE HOLLOW GRAVES, IN THE SHRINE, BEHIND THE RUBBLE.',
              'KEEPER: OR GO WEST FIRST. THEY LEFT A DOOR OPEN UNDER THE OLD LAB. BOTH WANT DOING.',
            ],
          },
          {
            when: { flags: ['boss'], not: ['gateShut'] },
            lines: [
              'KEEPER: THE KING IS DOWN, BUT THE SUN STAYS PUT. THE DOOR HE CAME THROUGH IS STILL OPEN.',
              'KEEPER: WEST ALONG THE SHORE, UNDER THE LAB IN THE WILDWOOD. SHUT IT. THEN THE PRISM.',
            ],
          },
          {
            when: { notFlag: 'boss' },
            lines: [
              'KEEPER: THE DOOR IS SHUT! NOW TO THE SHRINE, NORTH OF THE HOLLOW GRAVES.',
              'KEEPER: MIND THE JELLIES. THEY BITE BACK.',
            ],
          },
          {
            when: { notFlag: 'item:prism' },
            lines: [
              'KEEPER: THE KING IS DOWN AND THE DOOR IS SHUT.',
              'KEEPER: THE SUN PRISM WAITS IN THE SHRINE. GO GET IT.',
            ],
          },
          { lines: ['KEEPER: LOOK AT THAT SKY. WELL DONE, KID.'] },
        ],
      },
    },
    '?': { tile: 'S', ent: { t: 'sign', lines: ["KEEPER'S HUT.   ↑ WHISPER WOODS   → NIGHT MARKET   ← PHAREIM.NO"] } },
    'h': { tile: 'D', ent: { t: 'warp', to: 'hut', entry: 'door' } },
    // Middag fills the 5×3 clearing at (73,5). Three free sites remain at (89,9), (74,16), (99,16).
    'ǳ': { tile: 'S', ent: { t: 'sign', lines: ['← TOWN    ↑ MIDDAG    → NIGHT MARKET', 'FOUR PAIRS OF LAMPS. THE FIFTH PAIR IS A WOLF.'] } },
    'Ǵ': { ent: { t: 'chest', id: 'ow.whisper.cache', item: 'bits20' } },
    'ǵ': { tile: 'S', ent: { t: 'sign', lines: ['YOU HAVE REACHED THE END OF SIDE A.', '(SOMEONE HAS TAPED OVER THE SILENCE.)'], alt: { when: { view: 'iso' }, lines: ['SIDE B. A VERY SMALL VOICE COUNTS TO FOUR.', 'ONE. TWO. THREE. ... IS THIS ON?'] } } },
    '7': { ent: { t: 'chest', id: 'ow.rockring', item: 'bits20' } },
    // ---- Whisper Woods ----
    '4': { ent: { t: 'chest', id: 'ow.bombbag', item: 'bombBag' } },
    '5': { ent: { t: 'item', id: 'ow.piece.woods', item: 'heartPiece' } },
    'ł': { ent: { t: 'chest', id: 'ow.woods.sideb', item: 'bits50' } },
    // ---- Night Market ----
    'B': { tile: 'D', ent: { t: 'warp', to: 'shop', entry: 'door' } },
    'E': { ent: { t: 'entry', id: 'shop', dir: 'down' } },
    'Û': { tile: 'D', ent: { t: 'warp', to: 'nightarcade', entry: 'door' } },
    'N': { tile: 'S', ent: { t: 'sign', lines: ['ARCADE II. BACK IN BUSINESS IN NIGHT MARKET!', 'ELEVEN MORE CABINETS INSIDE. THE MAIN ARCADE STILL STANDS WEST IN TOWN.'] } },
    'k': {
      ent: {
        t: 'npc', id: 'kid', look: 'kid', wander: true,
        talk: [
          { when: { eve: true, notFlag: 'item:bombBag' }, lines: ['KID: NEW YEAR? NOT WITHOUT MY BOMBS. THEY ARE IN A CHEST IN THE WOODS. IT IS A LONG STORY.'] },
          { when: { notFlag: 'item:bombBag' }, lines: ['KID: BUSHES AND POTS HIDE BITS. THE SHOP TAKES BITS. DO THE MATH.'] },
          // New Year (`engine/newyear.ts`): his bombs, asked for once he has owned up to the chest; then a midnight.
          { when: { flag: 'ny.done' }, lines: ['KID: AGAIN! MOM SAYS ONCE A YEAR. HOW LONG IS A YEAR? IS IT OVER YET?'] },
          { when: { flags: ['ny.given', 'item:prism'] }, lines: ['KID: IT GETS DARK NOW! ' + MIDNIGHT] },
          { when: { flag: 'ny.given' }, lines: ['KID: NOW I ONLY NEED A MIDNIGHT. DO YOU KNOW ANYBODY WHO CAN FIX THAT?'] },
          { when: { flags: ['item:prism'], not: ['said.kid.night'] }, set: 'said.kid.night', lines: ['KID: MOM SAYS THERE ARE NIGHTS NOW. I SAID WE HAD ONE ALREADY. WE ARE NOT SPEAKING.'] },
          { when: { flags: ['said.kid.chest', 'item:prism'] }, ...threeBombs('KID: THOSE BOMBS WERE FOR NEW YEAR. NOW WE HAVE A MIDNIGHT, AND I HAVE NOTHING TO LIGHT.', 'KID: THREE! ' + MIDNIGHT) },
          { when: { flag: 'said.kid.chest' }, ...threeBombs('KID: THOSE BOMBS WERE FOR NEW YEAR. BUT IT IS NEVER MIDNIGHT, SO IT IS NEVER NEW YEAR.', 'KID: THREE! NOW I ONLY NEED A MIDNIGHT. DO YOU KNOW ANYBODY WHO CAN FIX THAT?') },
          { set: 'said.kid.chest', lines: ['KID: YOU FOUND THE BOMBS IN THE WOODS? THAT WAS MY CHEST. DON\'T TELL MY MOM.'] },
        ],
      },
    },
    'Ж': {
      ent: {
        t: 'npc', id: 'ny.rack', look: 'rack', hide: { notFlag: 'ny.given' },
        talk: [
          { when: { flag: 'ny.done' }, lines: ['(AN EMPTY WASHING LINE, AND ONE SMALL ROCKET. SOMEBODY WATERS THE CARROT.)'] },
          { lines: ['(A WASHING LINE OF ROCKETS, TIED TO STICKS. ONE IS A CARROT.)'] },
        ],
      },
    },
    'y': { ent: { t: 'npc', id: 'cat', look: 'cat', wander: true, talk: [{ lines: ['MRRROW.'] }] } },
    '&': { tile: 'S', ent: { t: 'sign', lines: ['NIGHT MARKET. OPEN ALL NIGHT.', '(IT IS ALWAYS NIGHT.)'], alt: { when: { item: 'prism' }, lines: ['NIGHT MARKET. OPEN ALL NIGHT.', '(AND ALL DAY. WE KEPT THE HABIT.)'] } } },
    // ---- Hollow Graves ----
    'V': { tile: '>', ent: { t: 'warp', to: 'shrine', entry: 'start' } },
    'W': { ent: { t: 'entry', id: 'shrine', dir: 'down' } },
    'g': {
      ent: {
        t: 'npc', id: 'ghost', look: 'ghost', dir: 'left',
        // He has lost his grave (the stones below). What he remembers of it, and later how it was to lie there, he says every
        // other time (`ghost.turn`: it has just been said), so that it hides nothing he has always said.
        talk: [
          {
            when: { flags: ['grave.found'], not: ['got:ghost:bits50'] }, set: 'ghost.turn', give: 'bits50',
            lines: ['GHOST: RESERVED? ...THEN I AM NOT LATE. I AM EARLY.', 'GHOST: HERE. I PUT THIS BY FOR WHOEVER CAME. NOBODY CAME, SO IT HAS GROWN.'],
          },
          { when: { flags: ['pw.done'], not: ['said.ghost.done'] }, set: 'said.ghost.done', lines: ['GHOST: FOUR HUNDRED YEARS OF THEM CAME OVER, ALL AT ONCE. ONE ASKED ME THE WAY. I SAID UP.'] },
          { when: { notFlag: 'item:bombBag' }, lines: ['GHOST: BOO. SORRY. HABIT.', 'GHOST: THE SHRINE IS SEALED BY RUBBLE. ONLY A BLAST WILL MOVE IT.'] },
          {
            when: { flags: ['item:cassette'], not: ['pw.done', 'said.ghost.sideb'] }, set: 'said.ghost.sideb',
            lines: [
              'GHOST: OH, LOVELY. YOU FOUND THE OLD REEL. NOW EVEN THE DEAD HAVE RERUNS.',
              'GHOST: SOMETHING NORTH OF THE WOODS JUST TURNED OVER IN ITS SLEEP.',
            ],
          },
          {
            when: { flags: ['item:bombBag'], not: ['grave.asked'] }, set: 'grave.asked',
            lines: ['GHOST: ONE OF THESE IS MINE. THE RAIN TOOK THE NAMES, AND I WAS NEVER GOOD WITH FACES.', BESIDE],
          },
          { when: { flags: ['grave.asked'], not: ['grave.found', 'ghost.turn'] }, set: 'ghost.turn', lines: [BESIDE] },
          { when: { flags: ['got:ghost:bits50'], not: ['ghost.turn'] }, set: 'ghost.turn', lines: ['GHOST: I HAVE LAIN ON IT. IT FITS. I GOT UP AGAIN. THERE IS NO HURRY.'] },
          {
            when: { notFlag: 'gateShut' }, clear: 'ghost.turn',
            lines: [
              'GHOST: THE STATIC HUMS IN THE GROUND HERE, LIKE A DEAD CHANNEL.',
              'GHOST: IT COMES FROM SOMEWHERE FAR WEST. A DOOR THAT WILL NOT SHUT.',
              'GHOST: THE KING IS ONLY THE FIRST THING THROUGH IT.',
            ],
          },
          { when: { flag: 'item:prism' }, clear: 'ghost.turn', lines: ['GHOST: IT WENT DOWN, AND IT CAME UP AGAIN. MOST OF US HERE ONLY MANAGED THE FIRST HALF.'] },
          { clear: 'ghost.turn', lines: ['GHOST: THE JELLIES SPARK WHEN STRUCK. ASK ME HOW I KNOW.'] },
        ],
      },
    },
    // Who lies here, from the back row to the front, west to east.
    'Ā': worn('SHE SANG. THE CHOIR HAS BEEN IN TUNE SINCE.', '(NO. THIS FEELS LIKE SOMEBODY WHO SANG.)'),
    'ā': grave('HE ALWAYS SAID HE WOULD BE LATE FOR THIS.'),
    'Ă': grave('SHE READ THE SIGN. SHE WENT IN ANYWAY.'),
    'ă': worn('RESERVED.', '(YOU RUB OFF THE MOSS WITH YOUR SLEEVE. THERE IS ONE WORD: RESERVED.)', true),
    'Ą': grave('THE BAKER. FOR ONCE SHE IS NOT UP FIRST.'),
    'ą': worn('NO FLOWERS. NO VISITORS. THIS MEANS YOU.', '(NO. THIS FEELS LIKE SOMEBODY WHO WANTS TO BE LEFT ALONE.)'),
    'Ć': grave('HE SAID IT WOULD RAIN.'),
    'ć': grave('BELOVED BY EVERYBODY WHO OWED HIM MONEY.'),
    'Ĉ': grave('HE COULD SWIM. IT WAS THE OTHER THING.'),
    'ĉ': grave('SHE WANTED TO BE NEAR THE DOOR.'),
    'Ċ': grave('IT WAS NOT THE MUSHROOMS.'),
    'ċ': worn('PLEASE KEEP OFF.', '(NO. YOU ARE STANDING ON HER. SHE MINDS.)'),
    'Č': grave('HE LEFT EVERYTHING TO THE CAT. THE CAT IS FINE.'),
    'č': worn('BISCUIT. A GOOD DOG. A VERY SMALL ONE.', '(NO. THIS FEELS LIKE A VERY SMALL DOG.)'),
    'Ď': grave('SHE WAS IN THE MIDDLE OF A'),
    '+': {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['HOLLOW GRAVES.   ↑ THE NEON SHRINE   ← NIGHT MARKET', 'PLEASE DO NOT WAKE THE NEIGHBOURS.'],
        alt: {
          when: { view: 'iso' },
          lines: ['SUNDIAL SHRINE. BUILT TO KEEP THE DUSK MOVING.', 'OPEN EVERY DAY. CLOSED FOR ABOUT A MINUTE AT SUNSET.'],
        },
      },
    },
    'ň': { ent: { t: 'npc', id: 'then.graves.1', look: 'ghost', dir: 'down', ghost: true, talk: [] } },
    'ō': { ent: { t: 'npc', id: 'then.graves.2', look: 'alma', dir: 'up', ghost: true, talk: [] } },
    // ---- Crossroads ----
    '!': { tile: 'S', ent: { t: 'sign', lines: ['↑ NIGHT MARKET   → HOLLOW GRAVES   ↓ MIRROR LAKE   ← HOME GLADE, PHAREIM.NO'] } },
    // ---- Mirror Lake ----
    '6': { ent: { t: 'chest', id: 'ow.island', item: 'bits50' } },
    'ŏ': { ent: { t: 'npc', id: 'then.lake.keeper', look: 'keeper', dir: 'down', ghost: true, talk: [] } },
    // At dusk after the sun moves again, he comes down to clock it from the island (`engine/day.ts`); Side B swaps to his 1986 ghost.
    'Ŏ': {
      ent: {
        t: 'npc', id: 'keeper.lake', look: 'keeper', dir: 'down',
        when: { flags: ['item:prism', 'item:artHop'], hour: [0, 40] },
        hide: { view: 'iso' },
        talk: [{ lines: ['KEEPER: SHH. IT IS NEARLY DOWN. ...20:31.'] }],
      },
    },
    '/': {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['MIRROR LAKE. THE SUN STILL SHINES IN IT.'],
        alt: {
          when: { view: 'iso' },
          lines: ['MIRROR LAKE - 1986. TWO SUNSETS EVERY EVENING, ONE OF THEM UPSIDE DOWN.'],
        },
      },
    },
    'A': { ent: { t: 'entry', id: 'cave', dir: 'down' } },
    'Q': { tile: 'D', ent: { t: 'warp', to: 'cave', entry: 'door' } },
    // ---- Enemies (none in the town) ----
    'e': { ent: { t: 'enemy', kind: 'blob' } },
    'a': { ent: { t: 'enemy', kind: 'wisp' } },
    'd': { ent: { t: 'enemy', kind: 'dasher' } },
    'j': { ent: { t: 'enemy', kind: 'spitter' } },
    'q': { ent: { t: 'enemy', kind: 'wraith' } },
    'z': { ent: { t: 'enemy', kind: 'zapper' } },
    '`': { ent: { t: 'enemy', kind: 'crab' } },
  },
}
