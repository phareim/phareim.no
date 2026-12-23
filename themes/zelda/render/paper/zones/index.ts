/**
 * Registry & lazy chunk loader for Paper × Neon-CRT × Analog Cassette biome decorator modules.
 *
 * `townCoastZone` stays eagerly bundled so Portal Town, Pier, Coast, Arcade, Radio, Home,
 * Library, VIP, Hut, Shop, Cave and Shrine mount with zero pop-in on `/`. The rest of the world
 * (`wildLabs`, `paperwood`, `understory`) is `import()`ed when the hero comes near a way in (`foresee`), or on the first
 * visit, which keeps it out of the `paper` chunk.
 */
import type * as THREE from 'three'
import type { GameState, MapDef, World } from '../../../types'
import { mapInfo } from '../../../engine/index'
import type { PaperMapAtlas } from '../atlas8bit'
import { createZonePropRig } from './kit'
import { townCoastZone } from './townCoast'
import type { ZonePropModule, ZonePropRig, ZoneSharedPool } from './types'

type LazyKey = 'wildLabs' | 'paperwood' | 'understory'

/** Each lazy module: the maps it decorates, and how it is fetched. */
const LAZY: Record<LazyKey, { maps: ReadonlySet<string>; load: () => Promise<ZonePropModule> }> = {
  wildLabs: {
    maps: new Set(['wildwood', 'mossa', 'lab1', 'lab1b', 'deep1', 'deep2']),
    load: () => import('./wildLabs').then(m => m.wildLabsZone),
  },
  paperwood: {
    maps: new Set(['paperwood', 'bindery']),
    load: () => import('./paperwood').then(m => m.paperwoodZone),
  },
  understory: {
    maps: new Set(['understory']),
    load: () => import('./understory').then(m => m.understoryZone),
  },
}

function lazyKeyFor(mapId: string, def: MapDef): LazyKey | null {
  if (def.kind === 'side') return null
  return (Object.keys(LAZY) as LazyKey[]).find(k => LAZY[k].maps.has(mapId)) ?? null
}

const loadedLazy = new Map<LazyKey, ZonePropModule>()
const pendingLazy = new Map<LazyKey, Promise<ZonePropModule>>()

function loadLazyModule(key: LazyKey): Promise<ZonePropModule> {
  const existing = pendingLazy.get(key)
  if (existing) return existing
  const promise = LAZY[key].load().then((mod) => {
    loadedLazy.set(key, mod)
    return mod
  })
  // A fetch that failed may be tried again after a while.
  promise.catch(() => setTimeout(() => pendingLazy.delete(key), 5000))
  pendingLazy.set(key, promise)
  return promise
}

/** So close to a way in that its zone is worth fetching, tiles. */
const NEAR = 12

/**
 * Fetch the zone behind a warp the hero is about to reach, so the first visit does not open on a bare stage.
 * Called every frame; far from any such way it is a handful of comparisons.
 */
export function foresee(world: World, s: GameState): void {
  for (const w of mapInfo(world, s.map.id).warps) {
    if (Math.abs(w.x + w.w / 2 - s.hero.x) > NEAR || Math.abs(w.y + w.h / 2 - s.hero.y) > NEAR) continue
    // (The Spine is a side view and has no zone: what it leads down to has.)
    const to = w.to === 'spine' ? 'understory' : w.to
    for (const key in LAZY) if (LAZY[key as LazyKey].maps.has(to) && !pendingLazy.has(key as LazyKey)) void loadLazyModule(key as LazyKey).catch(() => {})
  }
}

const NOOP_RIG: ZonePropRig = {
  update() {},
  dispose() {},
}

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

  // Fast synchronous path for Portal Town, Coast, Town interiors & Shrine.
  if (townCoastZone.matches(mapId, def)) {
    return createZonePropRig(parent, world, state, atlas, getGroundY, [townCoastZone], sharedPool)
  }

  const lazyKey = lazyKeyFor(mapId, def)
  if (!lazyKey) return NOOP_RIG

  // Synchronous path when the zone's chunk has already been fetched.
  const cached = loadedLazy.get(lazyKey)
  if (cached) {
    return createZonePropRig(parent, world, state, atlas, getGroundY, [cached], sharedPool)
  }

  // First visit: stream its zone decorator chunk and mount cleanly in-place!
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
