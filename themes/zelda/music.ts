/**
 * What the wood's own track (`paperwood`, `audio.ts`) does now. Its four voices were recorded one night forty years ago
 * and lie scattered: each found track puts its own in, for good, wherever that music plays. Behind them, until it is over,
 * lie tape hiss and two blades far off, eleven seconds and again; they lie towards the hole they come out of. When the
 * night is played from the start the song is the same one at half again the speed (`overdub`). The shell asks every
 * frame and tells the audio when an answer changes.
 */
import type { GameState, ItemId, TrackId, World } from './types'
import type { Duel, FarSound, Part } from './audio'
import { DAY } from './engine/day'
import { cellDef, has, mapInfo } from './engine/map'

/** The track a voice lies on: boots, engine, steel, voice. */
export const PART_OF: Readonly<Record<Extract<ItemId, 'trackBoots' | 'trackEngine' | 'trackSteel' | 'trackVoice'>, Part>> = {
  trackBoots: 'drums', trackEngine: 'bass', trackSteel: 'chords', trackVoice: 'melody',
}

/** A room that keeps quiet for now (`CellDef.hush`). */
function hushed(world: World, s: GameState): boolean {
  const hush = cellDef(mapInfo(world, s.map.id), s.zoneIndex)?.hush
  return !!hush && !has(s, hush)
}

export function partsHeard(world: World, s: GameState): Part[] {
  if (hushed(world, s)) return []
  return (Object.keys(PART_OF) as Array<keyof typeof PART_OF>).filter(t => has(s, `item:${t}`)).map(t => PART_OF[t])
}

const SILENCE: FarSound = { hiss: 0, blades: 0, pan: 0 }
/** How near the fight sounds under the wood, a floor nearer each; out in it, that goes by the way to the hole. */
const NEAR: Readonly<Record<string, number>> = { bindery: 0.35, spine: 0.8, understory: 1 }
/** Tiles from the hole at which the blades are at their faintest. */
const FAR = 64

/** The hiss and the blades. They stop for good when the sisters have (`pw.done`); where something listens there is only the hiss. */
export function farHeard(world: World, s: GameState): FarSound {
  if (has(s, 'pw.done')) return SILENCE
  if (hushed(world, s)) return { hiss: 0.6, blades: 0, pan: 0 }
  const near = NEAR[s.map.id]
  const hole = near === undefined ? world.maps[s.map.id]?.entries?.spine : undefined
  if (!hole) return { hiss: 1, blades: near ?? 0.5, pan: 0 }
  const dx = hole.x - s.hero.x
  const dy = hole.y - s.hero.y
  const k = Math.min(1, Math.hypot(dx, dy) / FAR)
  // (In steps, so that a walk is not a hundred messages.)
  const step = (v: number) => Math.round(v * 20) / 20
  return { hiss: 1, blades: step(0.75 - 0.4 * k), pan: step(Math.max(-0.7, Math.min(0.7, dx / 40))) }
}

/**
 * The song instead of `now`, or `now`: with LORD OVERDUB up and walking, the wood's march is the fight's; when he falls it
 * stops dead, and the ending says when it is played again. The STATIC KING's stops with him too: the Shrine's own is back when
 * his hall has said its one line, or, with nothing left to say, when the hero walks out or takes what he sat on.
 */
export function songNow(s: GameState, now: TrackId | null): TrackId | null {
  if (s.map.id === 'shrine' && has(s, 'boss')) {
    if (now === 'boss') return null
    if (now === null && s.mode === 'play' && has(s, 'king.warned')) return 'dungeon'
  }
  if (now !== 'paperwood' && now !== 'overdub') return now
  if (now === 'overdub' && has(s, 'under.overdub')) return null
  return has(s, 'under.machine') && s.map.enemies.some(e => e.kind === 'overdub' && !e.dead && e.cell === s.zoneIndex) ? 'overdub' : 'paperwood'
}

/** How long the practice lasts, and how far it carries. */
const PRACTICE = 11
const CARRIES = 15

/**
 * Every dusk, outside the cottage on Wildwood Shore: two swords, eleven seconds, and then they go in and eat. Once the
 * sun sets again (`daytime`) and Alma is home.
 */
export function duskBlades(world: World, s: GameState): Duel | null {
  if (s.map.id !== 'wildwood' || s.daytime === null || !has(s, 'pw.done')) return null
  const t = s.daytime - DAY.dusk
  const door = world.maps.wildwood?.entries?.mossa
  if (t < 0 || t >= PRACTICE || !door) return null
  const dx = door.x - s.hero.x
  const d = Math.hypot(dx, door.y - s.hero.y)
  if (d > CARRIES) return null
  return { t, near: Math.round((1 - d / CARRIES) * 20) / 20, pan: Math.round(Math.max(-0.8, Math.min(0.8, dx / 10)) * 10) / 10 }
}
