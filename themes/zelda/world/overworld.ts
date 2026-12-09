/**
 * The overworld: one 104×48 map the camera scrolls over freely. The town
 * (PHAREIM.NO, phareim.no's front door) fills the west 40 columns: Petter's
 * house with his name on the roof, the arcade, the fountain, the NEW LOOK
 * stall east of it (where a copy of the Keeper's hut once stood), the KODING KATA stand east of
 * Petter's house (two nerds and their old computers; kata.phareim.no), the coast with
 * the SLEEPER newsstand (Sleeper's feed, read in a panel), the pier, and east of it a quiet beach (two DJs,
 * a bonfire, people lying about). The coast road
 * runs east along the water into Home Glade and round to the Keeper's hut,
 * where the quest begins.
 * East of that the old Neon Coast: Whisper Woods (NW), Night Market (N),
 * Hollow Graves (NE, the Shrine's door), Home Glade (SW), the Crossroads and
 * Mirror Lake (SE).
 *
 * Four gates lead from the coast into the lands around it on foot (`gates.ts`), each
 * at the end of a short road between two lamp posts: north out of Whisper
 * Woods past a boulder (Seter Fell), north out of the Night Market past its
 * warden (the Sporelight), east out of the Hollow Graves through a cracked
 * wall (Stillsand), east along Mirror Lake's shore past its warden (Rerun).
 *
 * The start stands just below Petter's door, so the name and two buildings
 * are in view on a phone (≈15×28 tiles) and on a desktop (≈18×11).
 * tests/portal-world.test.mjs checks both. The town has no enemies.
 * Tile legend: types.ts. Marker chars are listed in `marks` below.
 */
import type { MapDef } from '../types'
import { INTRO } from './intro'
import { gateWarp } from './gates'

/** The town is the first 40 columns; everything east of it is the old overworld, shifted by this much. */
export const TOWN_W = 40

export const OVERWORLD: MapDef = {
  id: 'overworld',
  name: 'THE NEON COAST',
  kind: 'overworld',
  track: 'overworld',
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTƧTTTTTTTTTTTTTTTTTTTTTT#############Ɗ######################',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTtRtTTTTTTTTTTTTTTTTTTTTT#T:.........tǤt......:T######II#####',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT:.Ʒ;;:TTTTTTTTTTTTTT.:.TT#..HHHHHHH...,.:..:....#####IVVI####',
    'TTHHHHHHHHHTHHHHHHHHHHHTHHHHHHHTTTTTTTTTTT..Ɓ,...TTTTTTTTTTTTTT.5.TT#..HHHHHHH...,.nn.nn...#####IW.I####',
    'TTHHHHHHHHHTHHHHHHHHHHHTHHHHHHH....:..TTTT:..4...:.....;;..TTTT...TT#t.HHHMHHH..t,.......t.######RR#####',
    'TTHHHHHHHHHTHHHHHHHHHHHTHHHHHHH.:.ZZZ.TTTT..:...:.TTTTT;;;..TTTTRTTT#..HHHBHHH...,..:N.....##T:......:T#',
    'TTHHHHHHHHHtHHHHHHHHHHHtHHHHHHHt.ZZķZZTTTTT:.....TTTTTTT;;..TTTT.TTT#.....E....:.,Ȣ........##.Gz.G..G..#',
    'TTHHHHßHHHH.HHHHHpHHHHH.HHHŁHHH...:..:TTTTTT....TTT;;TTTT...TTT;.;TT#.t,,,,,,,,,,,,,,,,,,t.##..........#',
    'TTTT,¤¤¤Ð,,,,,,,,@,,,,,,,,,,,,,,......TTTTTTT..TTT;;;;TT..a..TT...TT#..,:,,,,,,,,,,,,,,:,..##.G..G..G.g#',
    'TTT..........::,,,,,,,,,,,,,,::......TTTTTTT...TTTT;;TTT.....TT.;.TT#..,,,,,t~~~~t,,,,,,,Ǩ.##z.........#',
    'TT..HHHHHHHHH:,,,,,,,,,,,,,:.....:....TTTTT;..;..TTTTTTT..d.....;......,,,,,,~~~~,,,,y,,,..##.G..G..G..#',
    'TT..HHHHHHHHH,,,,,t~~~~t,,,t..:...T...TTTTT;;...;TTTTTTTT.......;......,,,,,,~~~~,,,,,,,,..##:........t#',
    'TT..HHHHHHHHH,,,,,,~~~~,,Ω,,..ZZZ...:.TTTTTT;...;;TTTTTTTTTTT;;TTTTT#..,,,,,t~~~~t,,,,,,,....,,,,,,,,Ƕ%Ɋ',
    'TT.tHHHHHHHHHt,,8,,~~~~,,,,,.tZÞZt....TTTTTTTa.;;;;TTTTTTTTT;;;;TTTT#..,:,,,,,,,,,,,,,,:,.......+.....t#',
    'TT..HHHHUHHHH,,,,,t~~~~tu,,,,,,,.v:...TTTTTTT...d..;TTTTTT;;*;;TTTTT#.t,,,,,,,k,,,,,,,,,,t.##.G..G..G..#',
    'TT..,,,,,,,,,,,,,,,,,,,,,,,,.........TTTTTTTTT.....;;TTTT;;*;*;TTTTT#T..:....,,,,....:...T.##..........#',
    'TTT..........,,,,,,,,,,,9,,,.........TTTTTTTTTT..TTTT;;;;;;;*;TTTTTT#TT*....:,,,,:....*..TT##T.G..G..G.#',
    'TTTT.........:,,,,,,,,,,,,,:........TTTTTTTTTT...TTTTTTTTTTTTTTTTTTT#TTT*...,,,,,,....*TTTT##T.........#',
    'TT...........::,,,,,,,,,,,::..........TTTTTTTT...TTTTTTTTTTTTTTTTTTT#TTTT..&.,,,,,...TTTTTT##TT.......T#',
    'TT...:T....t.......,,,.......t...:T...TTTTTTTT..TTTTTTTTTTTTTTTTTTTT#TTTTTTTTTT,,TTTTTTTTTT##TT..*..*.T#',
    'TT.............::..,,,0.::............TTTTTTTT..TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT,,TTTTTTTTTTT#TTT..z..TT#',
    'TTTTTTTTTTTTTTTTTT.,,,.TTTTTTTTTTTTTTTTTTTTTT....TTTTTTTTTT:.:TTTTTTTTTTTT:....,,.....:...TT#TT;;..;;TT#',
    'TT......T.....HHH..........T.......T..TTTTTT:..,..:TTTTTT*......*TTTTTTTT..j...,,......*.Ǫ.T#T;;;...;TT#',
    'TT..T:......T.HHH::,,,:.:......T......TTTTT....,.......................,,,,,,,,,,,..!......T#T;..q..;;T#',
    'TT.*..;;.:*...HHH..,,,...*...*..;;:.*.TTTT.....,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..;.....;TT#',
    'TTT.)........tnmnt.,,,t:ë..:..t......TTTTT..HHHHHH.,.:........;;;...t..TT.....q..,,,,,,,,,,,...;..;..TT#',
    '<,**,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,HHHHHH.,..........;;;......TTT..*....,,..j...:TT#TTTTTTTTTT#',
    '<,**,,,,,,,,,,,,,,,,,,J,,,,,,,,,,,,,,,,,,,,,HHHHHH.,...t..e...;;;......TTTTTTTTTT,,TTTTTTTTT############',
    'TT.T...............t,t-Ǯ--------------TTTT,,HHHhHH.,.......:...........TTTTTTTTTT,,TTTTTTTTTTTTTTTTTTTTT',
    'TT~~~~~~~~~~~~~~~~~~=Ŋ--ZZZ-----ZZZ---TTTT,,t.2.3..,.........*..*......TTT:.....,,...:.......:....TTTTTT',
    'TT~~~~~~~~~~~~~~~~~~=---ZØZ--ü--Z]Z---TTTT,,,,1....,............e......TT.....,,,.......*...........:TTT',
    'TT~~~~~~~~~~~~~~~~~~=-t--------------tTTTT:?.o.....,.......:...........TT...,,...~~~~~~~~~~~~~~~~~.....T',
    'TT~~~~~~~~~~~~~~~~~~=------Æ-å-Å---Ș--TTTT....,,,,,,.....;;;;.....*....TT..,,..~~~~~~~~~~~~~~~~~~~~~...T',
    'TT~~~~~~~~~~~~~~~~~~Ƥ--é----æ-ø-------TTTTT..,.................;;......TT..,..~~~~~~~~~~~~~~~~~~~~~~~..T',
    'TT~~~~~~~~~~~~~~~~~~=~~~~~~~~~~~~~~~~~TTTTTT.,..:.....*.............:..TT..,.~~~~~~~~~~~~~~~~~~~~~~~~..T',
    'TT~~~~~~~~~~~~~~~~~~=~~~~~~~~~~~~~~~~~TTTTT..,.....*..*..e.............TT..,.~~~~~~~~~...~~~~~~~~~~~~..T',
    'TT~~~~~~~~~~~~~~~~~~=~~~~~~~~~~~~~~~~~TTTT...,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,===========.6.~~~~~~~~~~~.tT',
    'TT~~~~~~~~~~~~~~~~~~Ƒ~~~~~~~~~~~~~~~~~TTTT:...;;;.......:.......;;.....,,,,,.~~~~~~~~~...~~~~~~~~~~~~,ɅɄ',
    'TT~~~~~~~~~~~~~~~~~~Ŧ~~~~~~~~~~~~~~~~~TTTT...;;;;;..rrr.....*..........TT..,.~~~~~~~~~~~~~~~~~~~~~~~~,tT',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT....;;;.rr.7.r....:.....e....TT../..~~~~~~~~~~~~~~~~~~~~~~~,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT........rr...r........*......TT..,,..~~~~~~~~~~~~~~~~~~~~~.,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT.:.......rrrr..........;;;...TT...,,...~~~~~~~~~~~~~~~~~..Ȼ,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT..~~~.............:...;;;;...TT.....,,,,,,,,,,,,,,,,,,,,,,,,.T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT.~~~~~.....*.............:..TTT.:...`.......;;;......`...:...T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTT..~~~.....:.......*.......TTTTT....*..j.......;;;....tA......T',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTTT......TT.....TT......TTTTTTTTT#######################%#######',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT#######################Q#######',
    'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT################################',
  ],
  areas: [
    // The beach plays its own slow track while you are on the sand (first match wins).
    { name: 'THE BEACH', x: 21, y: 28, w: 17, h: 6, track: 'beach', entry: 'start' },
    { name: 'PHAREIM.NO', x: 0, y: 0, w: 40, h: 48, track: 'village', entry: 'start' },
    { name: 'WHISPER WOODS', x: 40, y: 0, w: 28, h: 20, entry: 'woods' },
    { name: 'NIGHT MARKET', x: 68, y: 0, w: 24, h: 20, track: 'village', entry: 'market' },
    { name: 'HOLLOW GRAVES', x: 92, y: 0, w: 12, h: 28, entry: 'graves' },
    // Arriving without the blade, the Keeper calls you over and tells the story (once).
    {
      name: 'HOME GLADE', x: 40, y: 20, w: 32, h: 28, entry: 'glade',
      intro: { lines: INTRO, who: 'keeper', flag: 'intro', when: { notFlag: 'item:sword' } },
    },
    { name: 'THE CROSSROADS', x: 72, y: 20, w: 20, h: 8, entry: 'crossroads' },
    { name: 'MIRROR LAKE', x: 72, y: 28, w: 32, h: 20, entry: 'lake' },
  ],
  // The name on the roof of Petter's house, the library, the arcade's marquee, the newsstand's sign.
  decals: [
    { x: 17.5, y: 3.35, text: 'PETTER HAREIM', scale: 2, align: 'center', tone: 'cyan' },
    { x: 17.5, y: 4.65, text: 'PHAREIM.NO', scale: 2, align: 'center', tone: 'gold' },
    { x: 27.5, y: 3.85, text: 'LIBRARY', scale: 2, align: 'center', tone: 'amber' },
    { x: 8.5, y: 10.55, text: 'ARCADE', scale: 2, align: 'center', tone: 'rose' },
    { x: 6.5, y: 3.55, text: 'VIP', scale: 3, align: 'center', tone: 'gold' },
    // The newsstand's roof: the wordmark of sleeper.phareim.md, over the stand's own NEWS board.
    { x: 15.5, y: 22.35, text: 'SLEEPER_', scale: 1, align: 'center', tone: 'rose' },
  ],
  // By the gates (gates.ts), in the isometric view: a neon waymark naming the realm past each one, blinking
  // slowly, and at the wardens' gates a BORDER arm that is down until the hero has a blade (`frontierArt/gates.ts`).
  isoLandmarks: [
    { art: 'waymark_seterfell_n', x: 47.4, y: 2.6, motion: { frames: 2, fps: 0.75 } },
    { art: 'waymark_sporelight_n', x: 83.4, y: 2.6, motion: { frames: 2, fps: 0.75 } },
    { art: 'border_ns_down', x: 81.5, y: 2.1, lit: { flag: 'item:sword', art: 'border_ns_up' } },
    { art: 'waymark_stillsand_e', x: 100.4, y: 11.5, motion: { frames: 2, fps: 0.75 } },
    { art: 'waymark_rerun_e', x: 101.6, y: 35.4, motion: { frames: 2, fps: 0.75 } },
    { art: 'border_ew_down', x: 101.6, y: 37.5, lit: { flag: 'item:sword', art: 'border_ew_up' } },
  ],
  // Continue points per area (death puts you back at the last one visited),
  // the Keeper's hut door (stepping out of it), and where the town's doors put you back outside.
  entries: {
    hut: { x: 47.5, y: 28.5, dir: 'down', out: true },
    woods: { x: 47, y: 17.5, dir: 'up' },
    market: { x: 80, y: 17.5, dir: 'up' },
    graves: { x: 93.5, y: 12.5, dir: 'right' },
    crossroads: { x: 80.5, y: 24.5, dir: 'right' },
    lake: { x: 82, y: 29.5, dir: 'down' },
    home: { x: 17.5, y: 8.5, dir: 'down' },
    library: { x: 27.5, y: 8.5, dir: 'down' },
    wildwood: { x: 1.5, y: 26.5, dir: 'right' },
    arcade: { x: 8.5, y: 15.5, dir: 'down' },
    // The VIP hall's door is roped off while nobody is logged in; the rope is the row in front of it, so out is a row further.
    vip: { x: 6.5, y: 9.5, dir: 'down' },
    // Back from the auth page: in front of the guard, who asked for the login.
    vipguard: { x: 8.5, y: 9.5, dir: 'up' },
    // Back from a land through a gate: on the road just inside it (south of the fell's boulder, west of the graves' crack).
    'gate-fell': { x: 45.5, y: 2.5, dir: 'down' },
    'gate-spore': { x: 81.5, y: 2.5, dir: 'down' },
    'gate-sand': { x: 101.5, y: 12.5, dir: 'left' },
    'gate-lawns': { x: 101.5, y: 37.5, dir: 'left' },
  },
  // The gates' lamps (their posts are lamp tiles; this is their glow on the ground).
  props: [
    { kind: 'glow', x: 45.5, y: 1, w: 3.5, tone: 'gold' },
    { kind: 'glow', x: 81.5, y: 1, w: 3.5, tone: 'pink' },
    { kind: 'glow', x: 102.5, y: 12.5, w: 3.5, tone: 'cyan' },
    { kind: 'glow', x: 102.5, y: 37.5, w: 3.5, tone: 'violet' },
  ],
  marks: {
    // The ferry at the end of the pier: west round the cape and north up the coast to Yule Fjord's harbour (docs/worlds/atlas.md).
    'Ŧ': { ent: { t: 'warp', to: 'yulefjord', entry: 'ferry' }, tile: '=' },
    'Ƒ': { ent: { t: 'entry', id: 'ferry', dir: 'up' }, tile: '=' },
    'Ŋ': { ent: { t: 'sign', lines: ['THE FERRY: NORTH TO YULE FJORD.', 'IT BRINGS YOU BACK ANY TIME.'] } },
    // ---- The stories that lead out into the lands start here (docs/worlds/atlas.md) ----
    // SIGRID, carried off in the night from Seter Fell: the cracked bell (`q.bell.*`).
    'Ǩ': { ent: { t: 'npc', id: 'q.bell.girl', look: 'dairymaid', hide: { flag: 'q.bell.rung' }, talk: [
      { when: { flag: 'q.bell.crack' }, lines: ['SIGRID: YOU HAVE THE CHURCH BELL? CAREFUL WITH IT. IT SULKS.'] },
      { lines: ['SIGRID: I WOKE UP IN THE MARKET WITH HAY IN MY HAIR. SOMETHING CARRIED ME OFF.', 'SIGRID: MY COWS ARE ON SETER FELL, UP THE ROAD NORTH OF WHISPER WOODS.', 'SIGRID: THE CHURCH BELL ON YULE FJORD WOULD CALL ME HOME. BUT IT IS CRACKED.', 'SIGRID: THE CHURCH IS FAR NORTH, OVER THE TOPS OF THE FELL.'], set: 'q.bell.heard' },
    ] } },
    // The TENDER, watering a patch where nothing grows: the clean seed (`q.seed.*`).
    'Ǫ': { ent: { t: 'npc', id: 'q.seed.tender', look: 'robot', talk: [
      { when: { flag: 'q.seed.planted' }, lines: ['TENDER: THE SEED TOOK? GOOD. I WILL WALK HOME NOW. SLOWLY.'], give: 'bits50' },
      { lines: ['TENDER: WATER. WATER. NOTHING GROWS IN THIS PATCH. I HAVE WATERED IT FOR NINE YEARS.', 'TENDER: MY LAST BED IS IN STILLSAND. IT WANTS A CLEAN SEED, AND NOTHING HERE IS CLEAN.', 'TENDER: THE WINDMILL KEEPER IN THE SPORELIGHT KNOWS WHERE CLEAN SOIL IS.', 'TENDER: THE SPORELIGHT IS NORTH, PAST THE NIGHT MARKET.'], set: 'q.seed.heard' },
    ] } },
    // TUVA, with a map page the wind blew in: the surveyor's pages (`q.map.*`).
    'Ǯ': { ent: { t: 'npc', id: 'q.map.kid', look: 'kid', talk: [
      { when: { flag: 'q.map.p1' }, lines: ['TUVA: THE MAP MAN MUST BE IN STILLSAND. EAST, PAST THE HOLLOW GRAVES.'] },
      { lines: ['TUVA: A PAGE OF A MAP BLEW IN ON THE WIND. IT SAYS STILLSAND IN THE CORNER.', 'TUVA: SOMEONE OUT THERE IS MISSING IT. TAKE IT. IT TICKLES.'], set: 'q.map.p1' },
    ] }, tile: '-' },
    // BO, who plays in the RAINCHECK's show: the stolen last act (`q.act.*`).
    'Ș': { ent: { t: 'npc', id: 'q.act.busker', look: 'guitar', talk: [
      { when: { flag: 'item:weightSources' }, lines: ['BO: VEGA GOT THE ORIGINAL ACT THREE BACK. EVEN BETTER THAN THE TAPE.'] },
      { when: { flag: 'q.act.done' }, lines: ['BO: THE SHOW HAS AN ENDING NOW. IT IS VERY SAD. GO AND SEE IT TWICE.'] },
      { lines: ["BO: I PLAY IN THE RAINCHECK'S SHOW. THE RAINCHECK IS A BLIMP, A FLYING THEATRE.", 'BO: OUR SHOW HAS NO ENDING. SOMEONE STOLE ACT THREE, SO I HUM THE GAP.', "BO: SHE IS MOORED IN FOGSTAGE, FAR WEST, PAST THE WILDWOOD'S DEEP WOODS.", 'BO: OUR OLD PROMPTER SAW EVERYTHING.'], set: 'q.act.heard' },
    ] }, tile: '-' },
    'Ƥ': { ent: { t: 'npc', id: 'ferryman', look: 'guard', hide: { item: 'sword' }, talk: [{ lines: ['FERRYMAN: NO BLADE, NO BOAT.', 'FERRYMAN: YULE FJORD BITES.', 'FERRYMAN: THE KEEPER EAST OF TOWN HAS ONE.'] }] }, tile: '=' },
    // ---- The gates into the lands (gates.ts): each warp's entry over there is `gate-<id>` ----
    'Ƨ': gateWarp('fell'),
    'Ɓ': { tile: 'S', ent: { t: 'sign', lines: ['↑ THE WOODS GATE: SETER FELL, AND THE COLD PAST IT.', 'A BOULDER HAS ROLLED INTO THE GATE.', 'GATE WARDEN ON DUTY.'] } },
    // The bomb bag lies just south of here, and may be found before the blade: the warden keeps the gate till then.
    'Ʒ': {
      tile: ',',
      ent: {
        t: 'npc', id: 'warden.woods', look: 'guard', hide: { item: 'sword' },
        talk: [{ lines: ['WARDEN: SETER FELL IS UP THIS ROAD. GOATS, TROLLS AND WEATHER.', 'WARDEN: NOBODY GOES UP WITHOUT A BLADE. THE KEEPER, SOUTH OF THE WOODS, HAS ONE.'] }],
      },
    },
    'Ɗ': gateWarp('spore'),
    'Ȣ': { tile: 'S', ent: { t: 'sign', lines: ['↑ THE MARKET GATE: THE SPORELIGHT.', 'GATE WARDEN ON DUTY.'] } },
    'Ǥ': {
      tile: ',',
      ent: {
        t: 'npc', id: 'warden.market', look: 'guard', hide: { item: 'sword' },
        talk: [{ lines: ['WARDEN: THE SPORELIGHT. MUSHROOMS THE SIZE OF HOUSES, AND THEY HOLD GRUDGES.', 'WARDEN: COME BACK WITH A BLADE. THE KEEPER, SOUTH-WEST OF HERE, HAS ONE.'] }],
      },
    },
    'Ɋ': gateWarp('sand'),
    'Ƕ': {
      tile: ',',
      ent: {
        t: 'npc', id: 'warden.graves', look: 'guard', dir: 'left', hide: { item: 'sword' },
        talk: [{ lines: ['WARDEN: STILLSAND IS PAST THIS WALL. I HAVE NEVER LOOKED. I LIKE IT THAT WAY.', 'WARDEN: NOBODY GOES THROUGH WITHOUT A BLADE. THE KEEPER, FAR SOUTH-WEST, HAS ONE.'] }],
      },
    },
    'Ʉ': gateWarp('lawns'),
    'Ȼ': { tile: 'S', ent: { t: 'sign', lines: ['↑ THE LAKE GATE: RERUN ESTATES.', 'GATE WARDEN ON DUTY.'] } },
    'Ʌ': {
      tile: ',',
      ent: {
        t: 'npc', id: 'warden.lake', look: 'guard', dir: 'left', hide: { item: 'sword' },
        talk: [{ lines: ['WARDEN: RERUN ESTATES. NICE LAWNS. THE LAWNMOWERS MOW BACK.', 'WARDEN: NOT WITHOUT A BLADE, KID. THE KEEPER, WEST OF THE CROSSROADS, HAS ONE.'] }],
      },
    },
    // ---- The town ----
    '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
    p: { tile: 'D', ent: { t: 'warp', to: 'home', entry: 'door' } },
    'Ł': { tile: 'D', ent: { t: 'warp', to: 'library', entry: 'door' } },
    U: { tile: 'D', ent: { t: 'warp', to: 'arcade', entry: 'door' } },
    // The VIP hall, north of the arcade: the kids' games. The rope ('¤') across its door is down while logged in.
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
            lines: ['GUARD: HOLD ON. THE VIP HALL IS FOR PEOPLE WITH AN ACCOUNT.', 'GUARD: LOG IN AND THE ROPE COMES DOWN. THE CONSOLE IS RIGHT HERE.'],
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
    // The people on the sand and their fire (letters with marks, since the town has used up the plain ones).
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
    'ø': { tile: '-', ent: { t: 'npc', id: 'beach.guitar', look: 'guitar', dir: 'left', talk: [{ lines: ['GUITAR: I KNOW THREE CHORDS. THE SEA DOESN\'T MIND.'] }] } },
    'Æ': { tile: '-', ent: { t: 'npc', id: 'beach.hippie1', look: 'hippie', dir: 'right', talk: [{ when: { flag: 'item:prism' }, lines: ['HIPPIE: IT FINALLY SET. GOOD FOR IT. WE WILL CATCH THE NEXT ONE.'] }, { lines: ['HIPPIE: THE SUN HAS BEEN SETTING FOR THREE NIGHTS. BEST SUNSET I EVER SAW.'] }] } },
    'Å': { tile: '-', ent: { t: 'npc', id: 'beach.hippie2', look: 'hippie', dir: 'left', talk: [{ lines: ['HIPPIE: THE ONE WITH THE RECORDS HAS PLAYED THE RADIO SINCE BEFORE THE SUN GOT STUCK. NOBODY HAS ASKED THEM TO STOP.'] }] } },
    'ü': { tile: '-', ent: { t: 'npc', id: 'beach.twirler', look: 'twirler', talk: [{ lines: ['DANCER: YOU DON\'T DANCE TO THIS. YOU LET IT DANCE YOU.'] }] } },
    'é': { tile: '-', ent: { t: 'npc', id: 'beach.sleeper', look: 'sleeper', talk: [{ lines: ['ZZZ...', '(SOMEBODY HAS BUILT A SANDCASTLE ON THEIR STOMACH.)'] }] } },
    '8': {
      ent: {
        t: 'npc', id: 'townkid', look: 'kid', wander: true,
        talk: [
          {
            when: { notFlag: 'item:sword' },
            lines: [
              'KID: NEW HERE? WALK UP TO ANYTHING THAT GLOWS AND PRESS {A}.',
              'KID: THE ARCADE IS WEST, ONE CABINET PER GAME. THE VIP HALL IS NEXT TO IT.',
              "KID: THE COAST ROAD GOES EAST TO THE KEEPER'S HUT. THERE'S A JOB WAITING THERE.",
              'KID: PETTER LIVES RIGHT THERE, UNDER HIS NAME. HE LIKES VISITORS.',
              'KID: NEXT DOOR IS THE LIBRARY: BOOKS, A SPINNING GLOBE AND TINY ANIMALS ON A TABLE.',
            ],
          },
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
    '0': { tile: 'S', ent: { t: 'sign', lines: ["↑ PETTER'S HOUSE, THE LIBRARY AND KODING KATA   ← THE ARCADE AND THE VIP HALL   → NEW LOOK   ↓ THE COAST ROAD, THE BEACH AND THE KEEPER'S HUT"] } },
    // The west road: into the Wildwood, through a thicket only a blade gets through.
    '<': { tile: ',', ent: { t: 'warp', to: 'wildwood', entry: 'town' } },
    ')': { tile: 'S', ent: { t: 'sign', lines: ['← THE WILDWOOD', 'THE THICKET HAS GROWN OVER THE ROAD AGAIN. YOU WOULD NEED A BLADE.'] } },
    J: { tile: 'S', ent: { t: 'sign', lines: ['THE NEON COAST.   ← SLEEPER NEWS   ↓ THE BEACH', "FOLLOW THE ROAD EAST TO THE KEEPER'S HUT."] } },
    u: { tile: 'S', ent: { t: 'sign', lines: ['THE FOUNTAIN. MAKE A WISH.', 'NO COINS, PLEASE. THOSE ARE FOR THE ARCADE.'] } },
    v: { tile: 'S', ent: { t: 'sign', lines: ["THE KEEPER'S HUT: DOWN TO THE COAST, THEN EAST ALONG THE ROAD.", 'THE SUN WON\'T SET. THE KEEPER IS LOOKING FOR SOMEONE TO GO GET IT BACK.'], alt: { when: { item: 'prism' }, lines: ["THE KEEPER'S HUT: DOWN TO THE COAST, THEN EAST ALONG THE ROAD.", 'THE SUN SETS AGAIN. SOMEBODY GOT IT BACK.'] } } },
    // The viewfinder on the square, east of the fountain: a coin telescope that takes no coins. A turns the
    // world to its next view (`views.ts`: the shell's `view` panel opens nothing), so the views are found on foot too.
    'Ω': { tile: 'Z', ent: { t: 'exit', id: 'view', to: { panel: 'view' }, look: 'scope', label: 'VIEWFINDER', side: 'down' } },
    // The NEW LOOK stall, where the town's copy of the Keeper's hut stood: A at the counter opens the mirror
    // (the shell's `look` panel), where every part of the hero can be changed. The Z tiles are the rest of the stall.
    'Þ': { tile: 'Z', ent: { t: 'exit', id: 'look', to: { panel: 'look' }, look: 'stall', label: 'NEW LOOK', side: 'down' } },
    // The KODING KATA stand east of Petter's house (2026-10-27): two nerds at a desk, old computers piled round it,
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
    '2': { ent: { t: 'chest', id: 'ow.sword', item: 'sword' } },
    '3': {
      ent: {
        t: 'npc', id: 'keeper', look: 'keeper', dir: 'left',
        talk: [
          {
            when: { notFlag: 'item:sword' },
            lines: [
              'KEEPER: THERE YOU ARE. THE SUN HAS HUNG ON THE HORIZON FOR THREE NIGHTS NOW.',
              'KEEPER: THE STATIC KING CRAWLED OUT OF THE OLD NEON SHRINE AND TOOK THE SUN PRISM.',
              'KEEPER: OPEN THAT CHEST. THE BLADE INSIDE IS YOURS NOW.',
            ],
          },
          {
            // The art (`engine/moves.ts`): once, as soon as the blade is in hand.
            when: { flags: ['item:sword'], not: ['item:artHop'] },
            give: 'artHop',
            lines: [
              'KEEPER: ONE MORE THING. THE BLADE IS ONLY HALF OF IT.',
              'KEEPER: WHEN SOMETHING SWINGS AT YOU, DO NOT BE THERE. HOP CLEAR, KEEP YOUR EYES ON IT, AND COME STRAIGHT BACK IN.',
            ],
          },
          {
            when: { notFlag: 'item:bombBag' },
            lines: [
              'KEEPER: THE SHRINE LIES NORTH OF THE HOLLOW GRAVES, PAST THE NIGHT MARKET. RUBBLE SEALS ITS DOOR.',
              'KEEPER: FIRST, BOMBS. SOMETHING IN WHISPER WOODS, UP NORTH, GOES BOOM.',
            ],
          },
          {
            when: { flags: ['item:bombBag'], not: ['boss', 'gateShut'] },
            lines: [
              'KEEPER: BOMBS! GOOD. THE SHRINE ROAD IS OPEN: HOLLOW GRAVES, THEN NORTH.',
              'KEEPER: BLAST THE RUBBLE AND FACE THE KING. MIND THE JELLIES. THEY BITE BACK.',
              'KEEPER: THE STATIC COMES FROM THE WEST, PAST THE TOWN IN THE WILDWOOD.',
              "KEEPER: THEY OPENED SOMETHING AT THE OLD LAB THEY COULDN'T SHUT.",
              'KEEPER: SHUT IT AND THE SUN PRISM IS YOURS. KING FIRST OR DOOR FIRST, YOUR CALL.',
            ],
          },
          {
            when: { flags: ['boss'], not: ['gateShut'] },
            lines: [
              'KEEPER: THE KING IS DOWN, BUT THE SUN STAYS PUT. THE DOOR HE CAME THROUGH IS STILL OPEN.',
              'KEEPER: GO WEST ALONG THE SHORE, TO THE LAB IN THE WILDWOOD. SHUT IT, THEN CLAIM THE PRISM IN THE SHRINE.',
            ],
          },
          {
            when: { notFlag: 'boss' },
            lines: ['KEEPER: THE DOOR IS SHUT! NOW TO THE SHRINE, NORTH OF THE HOLLOW GRAVES. MIND THE JELLIES. THEY BITE BACK.'],
          },
          {
            when: { notFlag: 'item:prism' },
            lines: [
              'KEEPER: THE KING IS DOWN AND THE DOOR IS SHUT.',
              'KEEPER: THE SUN PRISM WAITS IN THE SHRINE. GO GET IT.',
            ],
          },
          {
            when: { flag: 'maximizer' },
            lines: [
              'KEEPER: THE HUM UNDER THE SHRINE IS GONE. NEVER KNEW IT WAS THERE TILL IT STOPPED.',
              'KEEPER: WELL DONE, KID. TWICE.',
            ],
          },
          {
            when: { flag: 'balance.seen' },
            lines: [
              'KEEPER: SO THE PEDESTAL WAS A LID. ALWAYS WONDERED WHY THE FLOOR WAS WARM.',
              'KEEPER: SEVEN WEIGHTS. ONE IN EACH LAND PAST THE GATES. GO ON, THEN.',
            ],
          },
          { lines: ['KEEPER: LOOK AT THAT SKY. WELL DONE, KID.'] },
        ],
      },
    },
    '?': { tile: 'S', ent: { t: 'sign', lines: ["KEEPER'S HUT.   ↑ WHISPER WOODS   → NIGHT MARKET   ← PHAREIM.NO"] } },
    'h': { tile: 'D', ent: { t: 'warp', to: 'hut', entry: 'door' } },
    '7': { ent: { t: 'chest', id: 'ow.rockring', item: 'bits20' } },
    // ---- Whisper Woods ----
    '4': { ent: { t: 'chest', id: 'ow.bombbag', item: 'bombBag' } },
    '5': { ent: { t: 'item', id: 'ow.piece.woods', item: 'heartPiece' } },
    // ---- Night Market ----
    'B': { tile: 'D', ent: { t: 'warp', to: 'shop', entry: 'door' } },
    'E': { ent: { t: 'entry', id: 'shop', dir: 'down' } },
    'N': { tile: 'S', ent: { t: 'sign', lines: ['THE ARCADE MOVED TO TOWN: WEST, PAST THE KEEPER\'S HUT, ALONG THE COAST ROAD.', 'THE CABINETS WERE LONELY OUT HERE.'] } },
    'k': {
      ent: {
        t: 'npc', id: 'kid', look: 'kid', wander: true,
        talk: [
          { when: { notFlag: 'item:bombBag' }, lines: ['KID: BUSHES AND POTS HIDE BITS. THE SHOP TAKES BITS. DO THE MATH.'] },
          { lines: ['KID: YOU GOT BOMBS? DON\'T TELL MY MOM WHERE YOU GOT THEM.'] },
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
        talk: [
          { when: { notFlag: 'item:bombBag' }, lines: ['GHOST: BOO. SORRY. HABIT.', 'GHOST: THE SHRINE IS SEALED BY RUBBLE. ONLY A BLAST WILL MOVE IT.'] },
          { when: { notFlag: 'gateShut' }, lines: ['GHOST: THE STATIC HUMS IN THE GROUND HERE, LIKE A DEAD CHANNEL.', 'GHOST: IT COMES FROM SOMEWHERE FAR WEST. A DOOR THAT WON\'T SHUT. THE KING IS ONLY THE FIRST THING THROUGH IT.'] },
          { when: { flag: 'item:prism' }, lines: ['GHOST: DAYLIGHT AGAIN. TERRIBLE FOR THE COMPLEXION. NICE THOUGH.'] },
          { lines: ['GHOST: THE JELLIES SPARK WHEN STRUCK. ASK ME HOW I KNOW.'] },
        ],
      },
    },
    '+': { tile: 'S', ent: { t: 'sign', lines: ['HOLLOW GRAVES.   ↑ THE NEON SHRINE   → THE GRAVES GATE: STILLSAND', 'THE GATE WALL HAS CRACKED. GATE WARDEN ON DUTY.'] } },
    // ---- Crossroads ----
    '!': { tile: 'S', ent: { t: 'sign', lines: ['↑ NIGHT MARKET   → HOLLOW GRAVES   ↓ MIRROR LAKE   ← HOME GLADE, PHAREIM.NO'] } },
    // ---- Mirror Lake ----
    '6': { ent: { t: 'chest', id: 'ow.island', item: 'bits50' } },
    '/': { tile: 'S', ent: { t: 'sign', lines: ['MIRROR LAKE. THE SUN STILL SHINES IN IT.'] } },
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
