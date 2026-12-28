/**
 * Fetching the side view's painter (`sideStageChunk.ts`), by the rules the dungeons' chunk has (`../dungeonLoad.ts`): the
 * shell fetches it when the hero comes near a door into a side map (`sideAhead`), the door is held dark until it is here
 * (`Renderer.scenery`), and one that does not come leaves the door shut. A failed fetch is forgotten: the next call asks again.
 */
import type { World } from '../types'
import { mapDef } from '../engine/map'

export type SideStage = typeof import('./sideStageChunk')
const fetchStage = (): Promise<SideStage> => (import.meta.server ? Promise.reject(new Error('client-only')) : import('./sideStageChunk'))

let stage: SideStage | null = null
let flight: Promise<void> | null = null
let failedAt = -Infinity
/** Milliseconds between two tries for a side map that is on screen without its painter. */
const AGAIN = 4000

/** The painter, or null until its chunk is here. */
export const sideStage = (): SideStage | null => stage

export function loadSideStage(load: () => Promise<SideStage> = fetchStage): Promise<void> {
  if (stage) return Promise.resolve()
  return flight ??= load().then((m) => { stage = m }, (e: unknown) => { flight = null; failedAt = performance.now(); throw e })
}

/** Is `map` a side view whose painter is still to come? */
export const sideMissing = (world: World, map: string): boolean => !stage && mapDef(world, map)?.kind === 'side'

/** For a side map on screen without its painter (no door was held for it: a lab's jump): asked for, every few seconds until it comes. */
export function wantSideStage(): void {
  if (!stage && !flight && performance.now() - failedAt > AGAIN) loadSideStage().catch((e: unknown) => console.warn('[side view] its painter did not load:', e))
}
