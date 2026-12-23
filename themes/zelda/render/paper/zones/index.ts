/**
 * Registry & lazy chunk loader for Paper × Neon-CRT × Analog Cassette biome decorator modules.
 *
 * `townCoastZone` stays eagerly bundled so Portal Town, Pier and Coast mount with zero pop-in on `/`. The rest of the
 * world (`rooms`, `wildLabs`, `paperwood`, `understory`) is `import()`ed when the hero comes near a way in (`foresee`), or on the first
 * visit, which keeps it out of the `paper` chunk.
 */
import type * as THREE from 'three'
import type { GameState, MapDef, World } from '../../../types'
import { mapInfo } from '../../../engine/index'
import type { PaperMapAtlas } from '../atlas8bit'
import { createZonePropRig } from './kit'
import { townCoastZone } from './townCoast'
import type { ZonePropModule, ZonePropRig, ZoneSharedPool } from './types'

type LazyKey = 'rooms' | 'wildLabs' | 'paperwood' | 'understory'

/** Each lazy module: the maps it decorates, how it is fetched, and how close to a way in the hero must be for it (`NEAR` unless said: the town is all doors, and the game begins at one, so there it is not fetched before he walks). */
const LAZY: Record<LazyKey, { maps: ReadonlySet<string>; load: () => Promise<ZonePropModule>; near?: number }> = {
  rooms: {
    maps: new Set(['radio', 'home', 'library', 'vip', 'hut', 'shop', 'cave', 'shrine', 'mossa', 'lab1', 'lab1b', 'deep1', 'deep2']),
    load: () => import('./rooms').then(m => m.roomsZone),
    near: 4,
  },
  wildLabs: {
    maps: new Set(['wildwood']),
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
/** When a module's fetch last failed: it is not asked for every frame. */
const failedAt = new Map<LazyKey, number>()
/** Milliseconds between two tries at a zone that is missed on screen. */
const AGAIN = 4000

function loadLazyModule(key: LazyKey): Promise<ZonePropModule> {
  const existing = pendingLazy.get(key)
  if (existing) return existing
  const promise = LAZY[key].load().then((mod) => {
    loadedLazy.set(key, mod)
    return mod
  }, (err: unknown) => {
    pendingLazy.delete(key)
    failedAt.set(key, performance.now())
    throw err
  })
  pendingLazy.set(key, promise)
  return promise
}

/** Ask for a zone unless it is here, on its way, or has just failed. */
function want(key: LazyKey): void {
  if (pendingLazy.has(key) || performance.now() - (failedAt.get(key) ?? -AGAIN) < AGAIN) return
  void loadLazyModule(key).catch((err: unknown) => console.warn(`[paper/zones] failed to lazy-load ${key}:`, err))
}

/** The maps that are bare without their zone: it holds the Understory's walls, and all of the wood's landmarks. The others miss only set pieces. */
const HELD: readonly LazyKey[] = ['paperwood', 'understory']
const heldKey = (mapId: string) => HELD.find(k => LAZY[k].maps.has(mapId))

/** `View.scenery`: the zone a map is bare without, fetched; null when it is here or the map needs none. */
export function sceneryFor(mapId: string): Promise<void> | null {
  const key = heldKey(mapId)
  return key && !loadedLazy.has(key) ? loadLazyModule(key).then(() => {}) : null
}

/** Is the zone a map is bare without here? 'coming' asks for it; 'missing': its last fetch failed. */
export function sceneryState(mapId: string): 'here' | 'coming' | 'missing' {
  const key = heldKey(mapId)
  if (!key || loadedLazy.has(key)) return 'here'
  want(key)
  return pendingLazy.has(key) ? 'coming' : 'missing'
}

/** So close to a way in that its zone is worth fetching, tiles. */
const NEAR = 12

/**
 * Fetch the zone behind a warp the hero is about to reach, so the first visit does not open on a bare stage.
 * Called every frame; far from any such way it is a handful of comparisons.
 */
export function foresee(world: World, s: GameState): void {
  const still = !s.hero.vx && !s.hero.vy
  for (const w of mapInfo(world, s.map.id).warps) {
    const off = Math.max(Math.abs(w.x + w.w / 2 - s.hero.x), Math.abs(w.y + w.h / 2 - s.hero.y))
    if (off > NEAR) continue
    // (The Spine is a side view and has no zone: what it leads down to has.)
    const to = w.to === 'spine' ? 'understory' : w.to
    for (const key in LAZY) if (LAZY[key as LazyKey].maps.has(to)) {
      const { near } = LAZY[key as LazyKey]
      if (near === undefined || (off <= near && !still)) want(key as LazyKey)
    }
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

  // Fast synchronous path for Portal Town & Coast.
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

  // The zone's chunk is still to come: its set pieces are mounted in place when it is here, and asked for again until then.
  let disposed = false
  let inner: ZonePropRig | null = null

  return {
    update(u, lights, focusX, focusZ, viewW, viewH): void {
      if (disposed) return
      const mod = inner ? null : loadedLazy.get(lazyKey)
      if (mod) inner = createZonePropRig(parent, world, u.s, atlas, getGroundY, [mod], sharedPool)
      else if (!inner) want(lazyKey)
      inner?.update(u, lights, focusX, focusZ, viewW, viewH)
    },
    busy: () => !!inner?.busy?.(),
    dispose(): void {
      disposed = true
      if (inner) {
        inner.dispose()
        inner = null
      }
    },
  }
}
