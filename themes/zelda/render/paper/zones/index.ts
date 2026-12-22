/**
 * Registry & lazy chunk loader for Paper × Neon-CRT × Analog Cassette biome decorator modules.
 *
 * `townCoastZone` stays eagerly bundled so Portal Town, Pier, Coast, Arcade, Radio, Home,
 * Library, VIP, Hut, Shop, Cave, Shrine, and Turn Room mount with zero pop-in on `/`.
 * Away realms & dungeons (`wildLabs`, `northEast`, `rerunDungeons`) dynamically `import()`
 * on first visit to slash the initial async `paper` chunk by ~45%.
 */
import type * as THREE from 'three'
import type { GameState, MapDef, World } from '../../../types'
import { mapInfo } from '../../../engine/index'
import type { PaperMapAtlas } from '../atlas8bit'
import { createZonePropRig } from './kit'
import { townCoastZone } from './townCoast'
import type { ZonePropModule, ZonePropRig, ZoneSharedPool } from './types'

type LazyKey = 'wildLabs' | 'northEast' | 'rerunDungeons'

const WILD_LABS_IDS = new Set([
  'wildwood',
  'mossa',
  'lab1',
  'lab1b',
  'deep1',
  'deep2',
  'lumenby',
  'unionhall',
  'underglow1',
  'underglow2',
  'underglow3',
])

const NORTH_EAST_IDS = new Set([
  'seterfell',
  'fellcave',
  'yulefjord',
  'seacave',
  'sporelight',
  'sporeunder',
  'stillsand',
  'makersbox',
  'puzzlelab',
])

const RERUN_DUNGEON_IDS = new Set([
  'rerun',
  'bombshelter',
  'fogstage',
  'understage',
  'showbooth',
  'echobarrow',
  'steamhouse',
  'steamsuite',
  'lighthouse0',
  'lighthouse1',
  'lighthouse2',
  'lighthouse3',
  'examination',
  'examtop',
  'heap1',
  'heap2',
  'balance',
  'supply',
  'supplyroom',
])

function lazyKeyFor(mapId: string, def: MapDef): LazyKey | null {
  if (def.kind === 'side') return null
  if (WILD_LABS_IDS.has(mapId) || mapId.startsWith('underglow')) return 'wildLabs'
  if (NORTH_EAST_IDS.has(mapId)) return 'northEast'
  if (
    RERUN_DUNGEON_IDS.has(mapId) ||
    mapId.startsWith('rerun') ||
    mapId.startsWith('fogstage') ||
    mapId.startsWith('echobarrow') ||
    mapId.startsWith('steam') ||
    mapId.startsWith('lighthouse') ||
    mapId.startsWith('lateshow') ||
    mapId.startsWith('actthree') ||
    mapId.startsWith('exam') ||
    mapId.startsWith('heap') ||
    mapId.startsWith('balance') ||
    mapId.startsWith('supply')
  ) {
    return 'rerunDungeons'
  }
  return null
}

const loadedLazy = new Map<LazyKey, ZonePropModule>()
const pendingLazy = new Map<LazyKey, Promise<ZonePropModule>>()

function loadLazyModule(key: LazyKey): Promise<ZonePropModule> {
  const existing = pendingLazy.get(key)
  if (existing) return existing
  const promise = (
    key === 'wildLabs'
      ? import('./wildLabs').then(m => m.wildLabsZone)
      : key === 'northEast'
        ? import('./northEast').then(m => m.northEastZone)
        : import('./rerunDungeons').then(m => m.rerunDungeonsZone)
  ).then((mod) => {
    loadedLazy.set(key, mod)
    return mod
  })
  pendingLazy.set(key, promise)
  return promise
}

const NOOP_RIG: ZonePropRig = {
  update() {},
  dispose() {},
}

export const ZONE_MODULES: readonly ZonePropModule[] = [townCoastZone]

export function buildZoneProps(
  parent: THREE.Group,
  world: World,
  state: GameState,
  atlas: PaperMapAtlas,
  getGroundY: (tileX: number, tileY: number) => number,
  sharedPool?: ZoneSharedPool,
): ZonePropRig {
  const mapId = state.map.id
  const def = mapInfo(world, mapId).def
  if (def.kind === 'side') return NOOP_RIG

  // Fast synchronous path for Portal Town, Coast, Town interiors, Shrine & Turn Room.
  if (townCoastZone.matches(mapId, def)) {
    return createZonePropRig(parent, world, state, atlas, getGroundY, [townCoastZone], sharedPool)
  }

  const lazyKey = lazyKeyFor(mapId, def)
  if (!lazyKey) return NOOP_RIG

  // Synchronous path when the away-realm chunk has already been fetched.
  const cached = loadedLazy.get(lazyKey)
  if (cached) {
    return createZonePropRig(parent, world, state, atlas, getGroundY, [cached], sharedPool)
  }

  // First visit to an away realm / dungeon: stream its zone decorator chunk and mount cleanly in-place!
  let disposed = false
  let inner: ZonePropRig | null = null

  void loadLazyModule(lazyKey)
    .then((mod) => {
      if (disposed) return
      inner = createZonePropRig(parent, world, state, atlas, getGroundY, [mod], sharedPool)
    })
    .catch((err) => {
      console.warn(`[paper/zones] failed to lazy-load ${lazyKey}:`, err)
    })

  return {
    update(u, lights, focusX, focusZ, viewW, viewH): void {
      if (inner) inner.update(u, lights, focusX, focusZ, viewW, viewH)
    },
    dispose(): void {
      disposed = true
      if (inner) {
        inner.dispose()
        inner = null
      }
    },
  }
}
