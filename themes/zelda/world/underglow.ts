/**
 * THE UNDERGLOW: the descent under Lumenby Quarry's deep drift (docs/worlds/realm-underglow.md, atlas.md). Three
 * hand-made floors of 3×2 camera rooms, two of the old six layers on each, each a little stranger than the one above.
 * Not on the grid: the drift's shaft in Lumenby leads down to the first floor's stairs, and the Geyser at the bottom
 * throws the hero back up to the drift's mouth.
 *
 *   underglow1  ECHO LEDGES (top row) and THE UPSIDE GROVE (bottom row)
 *     (0,0) the shaft foot: stairs up, Rut's lift   (1,0) the rails: BROR's camp      (2,0) the old drift (dark): bats, key
 *     (0,1) the hanging garden (dark): heart piece   (1,1) the grove: SIGGE            (2,1) the root stair: locked, stairs down
 *   The key lies in the old drift once its bats are down; the root stair's door takes it. The heart piece sits on an
 *   island in the garden's void, seen from the grove's door; the hook only reaches it from the north ledge (the post
 *   at (8,18) from (8,14); roots shield it from the east and south, and the ledge's torch (9,13) is the way back), and
 *   the north ledge is behind the cracked wall in the shaft foot's south side (bombs; a sign points at it).
 *
 *   underglow2  THE GLASS SEA (top row) and BROADCAST (bottom row)
 *     (0,0) the shore: stairs up, HANNA               (1,0) the still water            (2,0) the far ledge: blobs, key, grotto
 *     (0,1) the low stair (dark): stairs down, lever  (1,1) the consoles: heart piece  (2,1) the masts: ECHO, crystal switch
 *   The still water is crossed by the hook over the broken bridge, or the long way over the stepping stones; a chest on
 *   an islet needs the hook both ways. Pink blocks wall the masts in two; the switch stands on the far side (the hook or
 *   a thrown pot flips it). The consoles' heart piece is caged in cyan blocks: flip the switch back from the inner side.
 *   The low stair's lever opens the shutter up to the shore, the shortcut home. A cracked boulder hides the grotto.
 *
 *   underglow3  THE FOSSIL ARCADE (top row and the vault) and THE CORE (bottom right)
 *     (0,0) the cabinet row: stairs up                (1,0) the herd: the HERDSMAN     (2,0) the bone road: a push block
 *     (0,1) the fossil vault (dark, bomb the crack)   (1,1) the sun below: the Geyser  (2,1) the gold vein: key
 *   The bone road's block on its plate opens the shutter down to the gold vein; its foes guard the key to the Core.
 *   The Sun Below lies in the Core's floor; stepping onto it is the Geyser, which goes all the way up to Lumenby.
 *
 * The new wing: a hollow wall at the east of the rails (a bomb) leads into THE HEAP (`world/heap.ts`: two maps on
 * the same keyring, registered in `dungeons.ts`); `underglow1:heap` is the way back.
 *
 * Entries on every floor: `up` (beside the stairs up) and `down` (beside the stairs down, or the Geyser).
 * Marker chars are listed in each floor's `marks`.
 */
import type { EntDef, IsoLandmark, MapDef, Mark, TalkBranch } from '../types'
import { joinCells } from './cells'
import { at, prop } from './scenery'

type Npc = Extract<EntDef, { t: 'npc' }>
const npc = (id: string, look: Npc['look'], talk: TalkBranch[], more: Partial<Npc> = {}): Mark => ({ ent: { t: 'npc', id, look, talk, ...more } })
const sign = (text: string): Mark => ({ tile: 'S', ent: { t: 'sign', lines: [text] } })
const foe = (kind: Extract<EntDef, { t: 'enemy' }>['kind'], tile?: Mark['tile']): Mark => (tile ? { tile, ent: { t: 'enemy', kind } } : { ent: { t: 'enemy', kind } })

// ======================================================================= underglow1: ECHO LEDGES / THE UPSIDE GROVE

const SHAFT_FOOT = [
  '################',
  '#t.....V......t#',
  '#......@.......#',
  '#..............#',
  '#...OOOO.......#',
  '#...OOOO.=======',
  '#...OOOO........',
  '#...........7..#',
  '#.1......####□□#',
  '#........#5◇...#',
  '#t....3..#.◇..t#',
  '#######%%#######',
]

const RAILS = [
  '################',
  '#t...:....:...t#',
  '#..............#',
  '#..OOOO..OOOO..#',
  '#..OOOO..OOOO..#',
  '================',
  '................',
  '#..............#',
  '#.......g......#',
  '#..............#',
  '#t..2......94.t#',
  '#######..##%####',
]

const OLD_DRIFT = [
  '################',
  '#t....OOO.....t#',
  '#.....OAO......#',
  '#.OO..OOO..OO..#',
  '#.OO..OOO..AO..#',
  '==============.#',
  '......===......#',
  '#.OO..OOO..OO..#',
  '#.AO..OOO..OO..#',
  '#.....OOO......#',
  '#t....OOO....kt#',
  '################',
]

const HANGING_GARDEN = [
  '#######..#######',
  '#T.T.T...t.#####',
  '#..........#####',
  '#OOOOOOOOOO....#',
  '#OOAOOOOOOO....#',
  '#OOOOOTh..O.....',
  '#OOOOOOO|TO.....',
  '#OOOOOOOTAO....#',
  '#OOOOOOOOOO....#',
  '#..............#',
  '#t.....t......t#',
  '################',
]

const GROVE = [
  '#######..#######',
  '#T.T..T..T..T.T#',
  '#..............#',
  '#.:..T....T..:a#',
  '#...T.......T..#',
  '..........:.....',
  '................',
  '#..............#',
  '#.:..T.s..T..:.#',
  '#a.............#',
  '#T..:..TT..:..T#',
  '################',
]

const ROOT_STAIR = [
  '################',
  '#t........T.v.t#',
  '#.........T.E..#',
  '#...:..........#',
  '#..T..T..T.....#',
  'L..............#',
  'L..............#',
  '#..T..T..T..T..#',
  '#.....:........#',
  '#..a.......:...#',
  '#t.....a......t#',
  '################',
]

export const UNDERGLOW1: MapDef = {
  id: 'underglow1',
  name: 'THE UNDERGLOW',
  kind: 'dungeon',
  track: 'dungeon',
  look: 'quarry',
  realm: 'underglow',
  views: ['iso', 'classic'],
  keyring: 'underglow',
  cell: { w: 16, h: 12 },
  cells: {
    '0,0': { name: 'ECHO LEDGES' },
    '1,0': { name: 'ECHO LEDGES' },
    '2,0': { name: 'ECHO LEDGES', dark: true },
    '0,1': { name: 'THE UPSIDE GROVE', track: 'forest', dark: true },
    '1,1': { name: 'THE UPSIDE GROVE', track: 'forest', events: [{ lines: ['(SOMETHING UP IN THE ROOTS IS DARNING THEM WITH A GOLD NEEDLE.)'], set: 'underglow1.grove' }] },
    '2,1': { name: 'THE UPSIDE GROVE', track: 'forest' },
  },
  rows: joinCells([
    [SHAFT_FOOT, RAILS, OLD_DRIFT],
    [HANGING_GARDEN, GROVE, ROOT_STAIR],
  ]),
  // The hollow wall at the east of the rails, once bombed: down into the Heap.
  warps: [{ x: 27, y: 11, w: 1, h: 1, to: 'heap1', entry: 'door' }],
  isoLandmarks: [
    // Bror's camp south of the rails.
    prop('camp_fire', 21.5, 9.0, at(21, 8)),
  ],
  marks: {
    V: { tile: '>', ent: { t: 'warp', to: 'lumenby', entry: 'deep' } },
    '@': { ent: { t: 'entry', id: 'up', dir: 'down' } },
    v: { tile: '>', ent: { t: 'warp', to: 'underglow2', entry: 'up' } },
    E: { ent: { t: 'entry', id: 'down', dir: 'down' } },
    '1': sign('LIFT: HALFWAY DOWN.\nPLEASE WAIT.'),
    '2': sign('THE RAILS HOLD.\n(SCRATCHED UNDER IT: B.G.)'),
    '3': sign('MIND THE CRACK.\nTHE WALL HERE IS HOLLOW.\nSOMETHING GROWS BEHIND IT.'),
    g: npc('q.lamp.bror', 'dusty', [
      { when: { flag: 'q.lamp.done' }, lines: ['BROR: GUNN HAS MY LAMP? GOOD. THE RAILS STILL HOLD. TELL HER SO, NOW AND THEN.'] },
      { when: { flag: 'q.lamp.got' }, lines: ["BROR: GO ON. SHE'LL BE UNDER THE EMPTY SHIFT BOARD. SHE ALWAYS IS."] },
      { lines: ['BROR: FROM UP TOP? TELL MY SISTER GUNN THE RAILS HOLD.', "BROR: TAKE HER MY LAMP. I CAN'T CLIMB ANY MORE, AND I LIKE IT HERE. IT'S WARM."], set: 'q.lamp.got' },
    ]),
    s: npc('d.sigge', 'kid', [
      { when: { item: 'weightCredit' }, lines: [
        'SIGGE: THE WALL ON THE RAILS STOPPED KNOCKING BACK. NOW MY STORY SOUNDS MADE UP.',
        'SIGGE: SOMETHING SHINES IN THE GARDEN, WEST. NO ROAD GOES TO IT FROM THIS SIDE.',
      ] },
      { lines: [
        "SIGGE: I'M ONLY ALLOWED DOWN TO LAYER TWO. THIS IS LAYER TWO. I CHECKED.",
        'SIGGE: SOMETHING SHINES IN THE GARDEN, WEST. NO ROAD GOES TO IT FROM THIS SIDE.',
        'SIGGE: I KNOCKED ON THE WALL BY THE RAILS. IT KNOCKED BACK. I STOPPED KNOCKING.',
      ] },
    ]),
    '9': { ent: { t: 'entry', id: 'heap', dir: 'up' } },
    '4': sign("THE RAILS STOP AT THE WALL.\nSO DOES THE DELVERS' CHART.\n(B.G. DID NOT ASK WHY.)"),
    k: { ent: { t: 'chest', id: 'underglow1.key', item: 'smallKey', appear: { clear: true } } },
    h: { ent: { t: 'item', id: 'underglow1.piece', item: 'heartPiece' } },
    a: foe('oremimic'),
    A: foe('floater', 'O'),
    // The Delvers' cache: square blocks in the way in from the north, then diamond blocks westward.
    '5': { ent: { t: 'chest', id: 'underglow1.cache', item: 'bits50' } },
    '7': sign('DELVERS\' CACHE.\nTHE WAY IN CHANGES\nITS MIND HALFWAY.'),
  },
}

// ======================================================================= underglow2: THE GLASS SEA / BROADCAST

const SHORE = [
  '################',
  '#t.....V......t#',
  '#......@.......#',
  '#..............#',
  '#...........~~~#',
  '#...........~~~.',
  '#..........--...',
  '#....j.....--~~#',
  '#.1.......~~~~~#',
  '#........~~~~~~#',
  '#t......~~~~~~t#',
  '#######..#######',
]

const STILL_WATER = [
  '################',
  '#t~~~~~~~~~~~~t#',
  '#~~~~~~~~~~~4~~#',
  '#~~~~~~~~~~~..~#',
  '#~~~~~~~~~~~~~~#',
  '.====~~~~======.',
  '.====~~~~=|====.',
  '#~.~~~~~~~~..|~#',
  '#~..~...~...~~~#',
  '#~~...~.e.~~~~~#',
  '#t~~~~~~~~~~~~t#',
  '################',
]

const FAR_LEDGE = [
  '################',
  '#t~~~......#.5.#',
  '#~~~.......#...#',
  '#~~.........#R##',
  '#~~...e........#',
  '...............#',
  '...............#',
  '#~~........e...#',
  '#~~~...........#',
  '#~~~~.e........#',
  '#t~~~~...k....t#',
  '#######..#######',
]

const LOW_STAIR = [
  '#######WX#######',
  '#t........y...t#',
  '#..............#',
  '#..v...........#',
  '#..E...........#',
  '#...............',
  '#...............',
  '#..............#',
  '#..............#',
  '#...........a..#',
  '#t............t#',
  '################',
]

const CONSOLES = [
  '################',
  '#t.n.......n..t#',
  '#..............#',
  '#.....CCC......#',
  '#.....ChC......#',
  'L.....CCC.......',
  'L...............',
  '#..............#',
  '#.n....z....n..#',
  '#..............#',
  '#t............t#',
  '################',
]

const MASTS = [
  '#######..#######',
  '#t....P.......t#',
  '#.....P....3...#',
  '#..c..P.....M..#',
  '#.....P........#',
  '......P...z....#',
  '..u...P........#',
  '#.....P.M...Q..#',
  '#.M...P........#',
  '#.....P..oo.z..#',
  '#t....P...o...t#',
  '################',
]

export const UNDERGLOW2: MapDef = {
  id: 'underglow2',
  name: 'THE UNDERGLOW',
  kind: 'dungeon',
  track: 'dungeon',
  look: 'quarry',
  realm: 'underglow',
  views: ['iso', 'classic'],
  keyring: 'underglow',
  crystal: 'underglow2',
  cell: { w: 16, h: 12 },
  cells: {
    '0,0': { name: 'THE GLASS SEA', track: 'beach', events: [{ lines: ['WATER SO STILL IT LOOKS LIKE A FLOOR. IT IS NOT A FLOOR.'], set: 'underglow2.layer' }] },
    '1,0': { name: 'THE GLASS SEA', track: 'beach' },
    '2,0': { name: 'THE GLASS SEA', track: 'beach' },
    '0,1': { name: 'BROADCAST', track: 'static', dark: true, mood: 'static' },
    '1,1': { name: 'BROADCAST', track: 'static', mood: 'static' },
    '2,1': { name: 'BROADCAST', track: 'static', mood: 'static' },
  },
  rows: joinCells([
    [SHORE, STILL_WATER, FAR_LEDGE],
    [LOW_STAIR, CONSOLES, MASTS],
  ]),
  isoLandmarks: [
    // The Delvers' rest on the shore, solid shards, and the broadcast dish.
    prop('camp_fire', 9.5, 5.5, at(9, 5)),
    prop('underglow_shards_0', 3.5, 4.5, at(3, 4)),
    prop('underglow_shards_1', 5.5, 9.5, at(5, 9)),
    prop('underglow_broadcast_dish', 6.5, 20.5, at(4, 19, 5, 3)),
    prop('underglow_shards_0', 41.5, 8.5, at(41, 8)),
    prop('underglow_shards_1', 37.5, 2.5, at(37, 2)),
  ],
  marks: {
    V: { tile: '>', ent: { t: 'warp', to: 'underglow1', entry: 'down' } },
    '@': { ent: { t: 'entry', id: 'up', dir: 'down' } },
    v: { tile: '>', ent: { t: 'warp', to: 'underglow3', entry: 'up' } },
    E: { ent: { t: 'entry', id: 'down', dir: 'down' } },
    '1': sign('STILL WATER. NO SWIMMING.\nNO SPLASHING EITHER.'),
    '3': sign('THE RADIO TALKS BACK.\nDO NOT TALK BACK TO IT.'),
    // HANNA says one word at a time, and every word is true: east over the still water, round by the masts, down.
    j: npc('d.hanna', 'ghost', [
      { when: { flag: 'underglow2.shortcut' }, lines: ['HANNA: DOWN.', 'HANNA: DEEPER.'] },
      { lines: ['HANNA: EAST.', 'HANNA: ACROSS.', 'HANNA: ROUND.', 'HANNA: DOWN.'] },
    ]),
    u: npc('d.echo', 'ghost', [{ lines: ['ECHO: DID I SAY LEFT? I MEANT LEFT.'] }]),
    k: { ent: { t: 'chest', id: 'underglow2.key', item: 'smallKey', appear: { clear: true } } },
    '4': { ent: { t: 'chest', id: 'underglow2.islet', item: 'bits20' } },
    '5': { ent: { t: 'chest', id: 'underglow2.grotto', item: 'bits50' } },
    h: { ent: { t: 'item', id: 'underglow2.piece', item: 'heartPiece' } },
    // The low stair's lever opens the shutter up to the shore.
    W: { tile: 'X', ent: { t: 'gate', open: { flag: 'underglow2.shortcut' } } },
    y: { ent: { t: 'lever', flag: 'underglow2.shortcut' } },
    e: foe('beetle'),
    z: foe('coil'),
    a: foe('floater'),
    Q: foe('eye', 'I'),
  },
}

// ======================================================================= underglow3: THE FOSSIL ARCADE / THE CORE

const CABINET_ROW = [
  '################',
  '#t.....V......t#',
  '#......@.......#',
  '#..............#',
  '#.M..M....M..M.#',
  '#...............',
  '#...............',
  '#.M..M....M..M.#',
  '#..............#',
  '#.1.........s..#',
  '#t............t#',
  '#######%%#######',
]

const HERD = [
  '################',
  '#t............t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '.......g........',
  '................',
  '#..............#',
  '#..............#',
  '#..............#',
  '#t............t#',
  '################',
]

const BONE_ROAD = [
  '################',
  '#t.....##.....t#',
  '#......##......#',
  '#..b...........#',
  '#.......##.....#',
  '........##..s..#',
  '........##..p..#',
  '#..............#',
  '#.M.##.....s.M.#',
  '#...##.........#',
  '#t.s..........t#',
  '#######WX#######',
]

const VAULT = [
  '#######..#######',
  '#t............t#',
  '#..............#',
  '#.M..........M.#',
  '#..............#',
  '#.M....6.....M.#',
  '#..............#',
  '#.M....a.....M.#',
  '#..............#',
  '#......2.......#',
  '#t............t#',
  '################',
]

const SUN_BELOW = [
  '################',
  '#t.....5......t#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#...............',
  '#...............',
  '#....t....t....#',
  '#..............#',
  '#...3..........#',
  '#t...t.E..t...t#',
  '################',
]

const GOLD_VEIN = [
  '#######..#######',
  '#t............t#',
  '#..............#',
  '#..I.......I...#',
  '#....z.........#',
  'L...........s..#',
  'L..............#',
  '#.........z....#',
  '#..I.......I...#',
  '#.......k......#',
  '#t............t#',
  '################',
]

/** One of the herdsman's jukeboxes, grazing; solid where it stands. */
const jukebox = (x: number, y: number): IsoLandmark => prop('machine', x + 0.5, y + 0.5, at(x, y))

export const UNDERGLOW3: MapDef = {
  id: 'underglow3',
  name: 'THE UNDERGLOW',
  kind: 'dungeon',
  track: 'static',
  look: 'quarry',
  realm: 'underglow',
  views: ['iso', 'classic'],
  keyring: 'underglow',
  cell: { w: 16, h: 12 },
  cells: {
    '0,0': { name: 'THE FOSSIL ARCADE' },
    '1,0': { name: 'THE FOSSIL ARCADE' },
    '2,0': { name: 'THE FOSSIL ARCADE' },
    '0,1': { name: 'THE FOSSIL ARCADE', dark: true },
    '1,1': { name: 'THE CORE', track: 'boss', events: [{ lines: ['THE SUN BELOW LIES IN THE FLOOR LIKE A DROPPED COIN, AND THE FLOOR IS WARM.'], set: 'underglow3.core' }] },
    '2,1': { name: 'THE CORE', track: 'boss' },
  },
  rows: joinCells([
    [CABINET_ROW, HERD, BONE_ROAD],
    [VAULT, SUN_BELOW, GOLD_VEIN],
  ]),
  // The Geyser: the Sun Below's middle throws the hero all the way up.
  warps: [{ x: 23, y: 20, w: 2, h: 2, to: 'lumenby', entry: 'deep' }],
  isoLandmarks: [
    // The bone road: tanks.
    prop('tank', 43.5, 1.5, at(43, 1)),
    prop('tank', 44.5, 10.5, at(44, 10)),
    // The gold vein: torches along it.
    ...([[37, 14], [42, 21], [45, 16], [36, 19]] as const).map(([x, y]) => prop('torch', x + 0.5, y + 0.5, at(x, y))),
    // The herd.
    prop('underglow_arcade_titan', 23.5, 3.5, at(21, 2, 5, 2)),
    jukebox(20, 3), jukebox(26, 3), jukebox(19, 8), jukebox(27, 7), jukebox(24, 9),
  ],
  marks: {
    V: { tile: '>', ent: { t: 'warp', to: 'underglow2', entry: 'down' } },
    '@': { ent: { t: 'entry', id: 'up', dir: 'down' } },
    E: { ent: { t: 'entry', id: 'down', dir: 'down' } },
    '1': sign('INSERT COIN.\nNOBODY HAS, FOR A LONG TIME.'),
    '2': sign('HIGH SCORES\n1ST: BROR. 2ND: BROR.\n3RD: A SMUDGE.'),
    '3': sign('THE GEYSER\nGOES UP. ALL THE WAY UP.\nHOLD ON TO YOUR HAT.'),
    g: npc('d.herdsman', 'troll', [{ lines: [
      'HERDSMAN: NOT A COIN IN YEARS. THE HERD IS VERY POLITE ABOUT IT.',
      'HERDSMAN: THE WARM PART IS PAST THE BONE ROAD. THE OLD BLOCK STILL KNOWS ITS PLACE.',
      "HERDSMAN: SOMETHING HUMS BEHIND THE CRACK, WEST. THE HERD WON'T GO NEAR IT.",
    ] }]),
    p: { ent: { t: 'plate', id: 'underglow3.road' } },
    W: { tile: 'X', ent: { t: 'gate', open: { plates: ['underglow3.road'] } } },
    k: { ent: { t: 'chest', id: 'underglow3.key', item: 'smallKey', appear: { clear: true } } },
    '5': { ent: { t: 'chest', id: 'underglow3.prize', item: 'bits50', big: true } },
    '6': { ent: { t: 'chest', id: 'underglow3.vault', item: 'bombs5' } },
    s: foe('glitch'),
    z: foe('coil'),
    a: foe('floater'),
  },
}

/** The Underglow's floors by id (`lands.ts` collects them into the world). */
export const MAPS: Record<string, MapDef> = { underglow1: UNDERGLOW1, underglow2: UNDERGLOW2, underglow3: UNDERGLOW3 }
