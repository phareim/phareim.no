/**
 * Which voices of the wood's own track (`paperwood`, `audio.ts`) are heard now. Its four voices were recorded one night
 * forty years ago and lie scattered: each found track puts its own in, for good, wherever that music plays. The shell
 * asks every frame and tells the audio when the answer changes.
 */
import type { GameState, ItemId, World } from './types'
import type { Part } from './audio'
import { cellDef, has, mapInfo } from './engine/map'

/** The track a voice lies on: boots, engine, steel, voice. */
export const PART_OF: Readonly<Record<Extract<ItemId, 'trackBoots' | 'trackEngine' | 'trackSteel' | 'trackVoice'>, Part>> = {
  trackBoots: 'drums', trackEngine: 'bass', trackSteel: 'chords', trackVoice: 'melody',
}

export function partsHeard(world: World, s: GameState): Part[] {
  const hush = cellDef(mapInfo(world, s.map.id), s.zoneIndex)?.hush
  if (hush && !has(s, hush)) return []
  return (Object.keys(PART_OF) as Array<keyof typeof PART_OF>).filter(t => has(s, `item:${t}`)).map(t => PART_OF[t])
}
