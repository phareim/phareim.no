/**
 * The lands' solid scenery as the classic painters show it. A cart, a crate or a mailbox with a footprint
 * (`IsoLandmark.solid`) is solid to walkers in every view (`MapInfo.scenery`, engine/map.ts), but its picture is
 * the isometric view's own (`iso/frontierArt/`). Wherever that picture is not drawn (the classic view, the view
 * without WebGL2, the isometric view while the realm's chunk is on its way or after it failed) a plain stand-in
 * stands on each solid tile instead (`tiles.ts`), so nothing is in the way that cannot be seen. Pure.
 */
import type { MapDef, MapState, World } from '../types'
import { mapInfo } from '../engine/index'

/**
 * A box (carts, crates, churns, wagons, mowers), a thing on a pole, a mushroom, a lump of stone; and what a box would
 * lie about: a fire, a torch, crystal, a tent, a basin, a headframe, a tank, a loudspeaker, sandbags, a spotlight and a
 * lens. A landmark of several tiles is told apart by where each tile lies in it (`tentL`, `tentR`, `frameL` ...).
 */
export type StandIn = 'crate' | 'post' | 'cap' | 'capTeal' | 'capViolet' | 'capBigTeal' | 'capBigViolet' | 'stone' | 'varde'
  | 'fire' | 'torch' | 'crystal' | 'tent' | 'tentL' | 'tentR' | 'basin' | 'basinTL' | 'basinTR' | 'basinBL' | 'basinBR'
  | 'frameL' | 'frameM' | 'frameR' | 'tank' | 'speaker' | 'sacks' | 'lamp' | 'lens'
  | 'screen' | 'screenT' | 'screenB' | 'car' | 'carL' | 'carR' | 'van' | 'vanL' | 'vanR'
  | 'hay' | 'cart' | 'cartFull' | 'mower' | 'bike' | 'churns' | 'netrack'
  | 'mill' | 'flamingo' | 'mailbox' | 'waystone'
  | 'sofa' | 'sofaL' | 'sofaR' | 'bench' | 'benchL' | 'benchR' | 'shelf' | 'potted' | 'table'

const KINDS: Array<[RegExp, StandIn]> = [
  [/mushroom_large_teal|mothercap/, 'capBigTeal'],
  [/mushroom_large_violet/, 'capBigViolet'],
  [/mushroom.*_teal/, 'capTeal'],
  [/mushroom.*_violet/, 'capViolet'],
  [/mushroom/, 'cap'],
  [/varde/, 'varde'],
  [/island|grazer|troll|glacier|geode|carapace|colossus|sundial|gorge_titan/, 'stone'],
  [/headframe|derrick|water_tower/, 'frameM'],
  [/tent/, 'tent'],
  [/fountain/, 'basin'],
  [/camp_?fire|bonfire|smelter|kiln/, 'fire'],
  [/torch/, 'torch'],
  [/shards/, 'crystal'],
  [/tank/, 'tank'],
  [/speaker/, 'speaker'],
  [/sandbags/, 'sacks'],
  [/spotlight/, 'lamp'],
  [/lens/, 'lens'],
  [/rerun_screen|arcade_titan/, 'screen'],
  [/station_wagon/, 'car'],
  [/^van$/, 'van'],
  [/meadow_hay/, 'hay'],
  [/cart_full/, 'cartFull'],
  [/cart/, 'cart'],
  [/lawnmower/, 'mower'],
  [/^bike$/, 'bike'],
  [/churns/, 'churns'],
  [/net_rack/, 'netrack'],
  [/meadow_mill/, 'mill'],
  [/flamingo/, 'flamingo'],
  [/mailbox/, 'mailbox'],
  [/waystone|proscenium/, 'waystone'],
  [/^sofa/, 'sofa'],
  [/^bench/, 'bench'],
  [/^shelf/, 'shelf'],
  [/^plant$/, 'potted'],
  [/table_records/, 'table'],
  [/sprinkler|mast|dish/, 'post'],
]

/** The stand-in for tile `i` of `n` along a landmark's width (a tent two wide has a left and a right half; a headframe three a left, a middle and a right; a basin two by two its four quarters). */
function part(kind: StandIn, i: number, n: number, j = 0, rows = 1): StandIn {
  if (kind === 'basin' && n > 1 && rows > 1) return `basin${j === 0 ? 'T' : 'B'}${i === 0 ? 'L' : 'R'}` as StandIn
  if (kind === 'screen' && rows > 1) return j === 0 ? 'screenT' : j === rows - 1 ? 'screenB' : 'screen'
  if (kind === 'tent' && n > 1) return i === 0 ? 'tentL' : i === n - 1 ? 'tentR' : 'tent'
  if (kind === 'frameM' && n > 1) return i === 0 ? 'frameL' : i === n - 1 ? 'frameR' : 'frameM'
  if (kind === 'car' && n > 1) return i === 0 ? 'carL' : 'carR'
  if (kind === 'van' && n > 1) return i === 0 ? 'vanL' : 'vanR'
  if (kind === 'sofa' && n > 1) return i === 0 ? 'sofaL' : 'sofaR'
  if (kind === 'bench' && n > 1) return i === 0 ? 'benchL' : 'benchR'
  return kind
}

export function standInOf(art: string): StandIn {
  return KINDS.find(([re]) => re.test(art))?.[1] ?? 'crate'
}

const cache = new WeakMap<MapDef, Map<number, StandIn>>()

/** The map's solid scenery tiles, each with the stand-in its landmark has. */
export function standIns(world: World, mapId: string): ReadonlyMap<number, StandIn> {
  const info = mapInfo(world, mapId)
  let out = cache.get(info.def)
  if (out) return out
  out = new Map()
  if (info.scenery.size) {
    for (const lm of info.def.isoLandmarks ?? []) {
      const r = lm.solid
      if (!r) continue
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        const i = y * info.w + x
        if (info.scenery.has(i) && !out.has(i)) out.set(i, part(standInOf(lm.art), x - r.x, r.w, y - r.y, r.h))
      }
    }
  }
  cache.set(info.def, out)
  return out
}

/**
 * Does a stand-in stand on tile `i` of the map now? Not on terrain raised above the map's level: that rock is
 * in the way and in the picture already.
 */
export function standsIn(m: MapState, i: number): boolean {
  if (!m.scenery?.has(i)) return false
  return !m.terrain || m.terrain.h[i]! <= m.terrain.g
}
