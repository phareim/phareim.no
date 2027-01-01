/**
 * The one grid of the world (`docs/worlds/atlas.md`): where each outdoor map's top-left tile lies, x east and y
 * south, the overworld's top-left at (0, 0). Walking off a map's edge where a pass is open carries the hero into
 * the map that holds the next tile (`World.atlas`, `edgeOut` in `engine/game.ts`); the MAP page draws the world
 * from it. `far`: the size of a land that comes with the far maps' chunk (`dungeons.ts`). The hand-made maps' rows never change size, so their places never move.
 */
export const ATLAS: Record<string, { x: number; y: number; far?: { w: number; h: number } }> = {
  overworld: { x: 0, y: 0 },
  eastwood: { x: 104, y: 0 },
  wildwood: { x: -84, y: -12 },
  paperwood: { x: -49, y: -72, far: { w: 96, h: 60 } },
}

/** Where a save made out in each parked land continues: the kept place its road left from. */
type Spot = { map: string; entry: string }
const FELL: Spot = { map: 'overworld', entry: 'gate-fell' }
const FJORD: Spot = { map: 'overworld', entry: 'ferry' }
const SPORE: Spot = { map: 'overworld', entry: 'market' }
const SAND: Spot = { map: 'overworld', entry: 'graves' }
const RERUN: Spot = { map: 'overworld', entry: 'lake' }
const QUARRY: Spot = { map: 'wildwood', entry: 'grove' }
const FOG: Spot = { map: 'wildwood', entry: 'deep' }
/** Under the Shrine's pedestal: back up beside it. */
const LID: Spot = { map: 'shrine', entry: 'lid' }

/**
 * The maps the world no longer has, and where a save made in one continues: the seven lands with their caves and
 * dungeons (parked 2026-12-22, docs/worlds/parked.md), and the two that went before them (2026-11-26: the Old Quarry
 * and the glade under the Sporelight).
 */
const PARKED: Readonly<Record<string, Spot>> = {
  ...places(FELL, 'seterfell fellcave echobarrow'),
  ...places(FJORD, 'yulefjord seacave lighthouse0 lighthouse1 lighthouse2 lighthouse3'),
  ...places(SPORE, 'sporelight sporeunder steamhouse steamsuite arena'),
  ...places(SAND, 'stillsand makersbox puzzlelab turnroom examination examtop'),
  ...places(RERUN, 'rerun bombshelter showbooth reel1958 reel1986 chase1986 reel2086 weaver'),
  ...places(QUARRY, 'lumenby unionhall underglow1 underglow2 underglow3 heap1 heap2 quarry'),
  ...places(FOG, 'fogstage understage actunder actdoors actbard actflats actwings actloft actstudy actcable actgondola'),
  ...places(LID, 'balance supply supplyroom'),
}

function places(to: Spot, ids: string): Record<string, Spot> {
  return Object.fromEntries(ids.split(' ').map(id => [id, to]))
}

/**
 * The generated frontier before the lands (until 2026-11-25): its macro map, one char a region of 64×44, and the kept
 * place nearest each realm. The Green Miles and the Landing continue at the Crossroads and the pier.
 */
const OLD_MACRO = [
  '  YYYYYYYY  ',
  ' QSSSSSSPPP ',
  'QQQSSSGPPPPD',
  'QQQGSGGGPPDD',
  ' QGGGGGGGDDD',
  'FFFGGGGGRDDD',
  'FFFFGGGRRRDD',
  ' FFFGGGRRRR ',
  '   F  L     ',
]
const OLD_REALMS: Record<string, Spot> = {
  Y: FJORD, Q: QUARRY, S: FELL, P: SPORE, D: SAND, F: FOG, R: RERUN,
  G: { map: 'overworld', entry: 'crossroads' }, L: FJORD,
}

/** Where a save made on a map that is gone continues now (`World.rescue`), or null for an id that never was one. */
export function rescueGone(map: string, _entry = ''): Spot | null {
  return parked(map) ? PARKED[map]! : rescueFrontier(map)
}

/** A map that is parked, not gone for good: what a save has seen of it is kept for the day it is back (`World.parked`). */
export function parked(map: string): boolean {
  return Object.prototype.hasOwnProperty.call(PARKED, map)
}

function rescueFrontier(map: string): Spot | null {
  const m = /^fr:(\d+),(\d+)(?::(?:cave|deep)\d+)?$/.exec(map)
  return m ? OLD_REALMS[OLD_MACRO[Number(m[2])]?.[Number(m[1])] ?? ''] ?? null : null
}
