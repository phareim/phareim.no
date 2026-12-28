/**
 * The far maps' chunk (the Paperwood and what lies under it): fetching it, and what the shell does while it is on its
 * way. The home page's world (`world/core.ts`) has none of those maps and its sprite table none of their pictures; this is the one file that asks
 * for them (`dungeonChunk.ts`, which adds the pictures to the table as it loads) and puts the maps into that world in
 * place: in that order, so no frame of a dungeon is asked for before its rows are there. No Vue and no `window`:
 * `Zelda.vue` calls it, and the tests drive it with loaders of their own.
 */
import type { GameState, SaveData, World } from './types'
import { WARP_TIME } from './types'
import { loadSpot } from './engine/game'
import { mapDef, mapInfo } from './engine/map'
import { CORE } from './world/core'

/** Seconds a door is held dark before the shell gives up on it. */
export const HOLD_S = 8
/** The most it is held once the map is there, for the picture of it to be built. */
export const BUILD_S = 2.5

export type FetchMaps = () => Promise<World['maps']>
const fetchDungeons: FetchMaps = () => (import.meta.server ? Promise.reject(new Error('client-only')) : import('./dungeonChunk').then(m => m.DUNGEONS))

/** The fetch on its way, by the world's `lazy` (which its copies share, as they share `maps`). */
const flights = new WeakMap<object, Promise<void>>()

/**
 * The dungeons into `world`, in place; resolves at once when nothing is to come. Callers share one fetch; a fetch
 * that fails is forgotten, so the next call asks again.
 */
export function loadDungeons(load: FetchMaps = fetchDungeons, world: World = CORE): Promise<void> {
  const lazy = world.lazy
  if (!lazy?.pending) return Promise.resolve()
  let p = flights.get(lazy)
  if (!p) {
    p = load().then(
      (maps) => { Object.assign(world.maps, maps); lazy.pending = false },
      (e: unknown) => { flights.delete(lazy); throw e },
    )
    flights.set(lazy, p)
  }
  return p
}

/**
 * Can a failed fetch work on a second try? Not when the build on the server is a newer one (`outdated`: the file this
 * page names is gone), nor when the browser says the answer was no script. Chrome words every failed `import()` the
 * same, so most failures get their second try.
 */
export function mayHeal(e: unknown, outdated: boolean): boolean {
  return !outdated && !/MIME|\b404\b/i.test(String((e as { message?: unknown } | null)?.message ?? e))
}

/** `go`, and once more when it failed in a way a second try can mend. `outdated` is asked only then, and may go and see. */
export function withRetry(go: () => Promise<void> = loadDungeons, outdated: () => boolean | Promise<boolean> = () => false): Promise<void> {
  return go().catch(async (e: unknown) => {
    if (!mayHeal(e, await outdated())) throw e
    return go()
  })
}

/**
 * Where a page load goes first. 'wait': the save continues on a map that has not come yet (a reload inside a
 * dungeon), so `createGame` must not see it before the chunk is there. Everything else begins 'now': a town or land
 * save, and a save on a map the world no longer has (`World.rescue` knows those).
 */
export function bootPlan(world: World, local: SaveData | null, back: World['start'] | null, out: boolean): 'now' | 'wait' {
  if (!local || loadSpot(world, local, back, out) !== null) return 'now'
  return !mapDef(world, local.map) && !world.rescue?.(local.map, local.entry) ? 'wait' : 'now'
}

/** A door this near (tiles, either way) is about to be used: a few seconds' walk. */
export const NEAR_DOOR = 22
/** A cabinet or door into another theme this near (tiles, either way) is about to be opened. */
export const NEAR_CABINET = 3

/**
 * True when a door near the hero leads to a map that has not come yet: the moment to fetch it ahead of him. (Near: the
 * coast has such a door, the gate north out of Whisper Woods, and whoever stays in town downloads nothing.)
 */
export function doorAhead(world: World, map: string, at: { x: number; y: number }): boolean {
  return !!world.lazy?.pending && nearDoor(world, map, at, to => !mapDef(world, to))
}

/** True when a door near the hero leads to a side view: the moment to fetch its painter (`render/sideStage.ts`), whoever has it already. */
export function sideAhead(world: World, map: string, at: { x: number; y: number }): boolean {
  return nearDoor(world, map, at, to => mapDef(world, to)?.kind === 'side')
}

/** Theme ids of cabinets or doors on `map` within `near` tiles of `at`, so the portal can warm their chunks before A is pressed. */
export function cabinetAhead(world: World, map: string, at: { x: number; y: number }, near = NEAR_CABINET): string[] {
  if (!mapDef(world, map)) return []
  const out: string[] = []
  for (const m of mapInfo(world, map).marks) {
    if (m.ent.t !== 'exit' || !('theme' in m.ent.to)) continue
    if (Math.abs(m.x + 0.5 - at.x) <= near && Math.abs(m.y + 0.5 - at.y) <= near) {
      const id = m.ent.to.theme
      if (!out.includes(id)) out.push(id)
    }
  }
  return out
}

const nearDoor = (world: World, map: string, at: { x: number; y: number }, leads: (to: string) => boolean): boolean => !!mapDef(world, map)
  && mapInfo(world, map).warps.some(w => leads(w.to) && Math.abs(w.x + 0.5 - at.x) < NEAR_DOOR && Math.abs(w.y + 0.5 - at.y) < NEAR_DOOR)

/** What `holdStep` remembers of the door it is holding. */
export interface Hold {
  /** Seconds this door has been waited for. */
  t: number
  /** Its fetch has failed. */
  failed: boolean
  /** The warp that is waited for, to tell one walk into a door from the next. */
  warp: GameState['warp']
  load: () => Promise<void>
  /** What the picture of a map cannot be drawn without and does not have yet (`View.scenery`); null when nothing is missing. */
  scenery: (map: string) => Promise<void> | null
  /** `scenery` of the warp that is waited for is still on its way. */
  bare: boolean
  /** Does the picture of the map just entered stand (`View.built`)? */
  built: (s: GameState) => boolean
}

export function newHold(load: () => Promise<void> = () => withRetry(), picture: Partial<Pick<Hold, 'scenery' | 'built'>> = {}): Hold {
  return { t: 0, failed: false, warp: null, load, scenery: () => null, built: () => true, ...picture, bare: false }
}

/**
 * Once a frame, after the game's step. 'none': no door waits for its map. 'wait': one does (the first such frame
 * starts the fetch), or for the scenery that map's walls are in. 'abort': give up on it (`abortWarp`), because the fetch
 * failed (`st.failed` stays true) or `HOLD_S` seconds have passed; said only once the screen is full dark, so the
 * picture never jumps. Past the swap it is the dark that is held, until the new picture stands: what is slow to build is
 * built where nobody sees it, and the light comes up on a whole room.
 */
export function holdStep(state: GameState, world: World, st: Hold, dt: number): 'none' | 'wait' | 'abort' {
  const w = state.warp
  if (state.mode !== 'warp' || !w || w.exit || w.aborted) {
    st.warp = null
    return 'none'
  }
  if (w.swapped) {
    if (st.warp) { st.warp = null; st.t = 0 }
    st.t += dt
    w.hold = w.t < WARP_TIME * 1.5 && st.t < BUILD_S && !st.built(state)
    if (!w.hold) return 'none'
    w.t = WARP_TIME
    return 'wait'
  }
  const away = () => !!world.lazy?.pending && !mapDef(world, w.to)
  if (st.warp !== w) {
    st.warp = w
    st.t = 0
    st.failed = false
    // (A fetch that fails after this door was given up on says nothing about the next one.)
    const no = () => { if (st.warp === w) st.failed = true }
    if (away()) st.load().catch(no)
    const bare = st.scenery(w.to)
    st.bare = !!bare
    bare?.then(() => { if (st.warp === w) st.bare = false }, no)
  }
  w.hold = st.bare
  if (!st.bare && !away()) return 'none'
  st.t += dt
  if ((st.failed || st.t > HOLD_S) && w.t >= WARP_TIME) {
    st.t = 0
    st.warp = null
    return 'abort'
  }
  return 'wait'
}
