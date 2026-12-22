/**
 * Side B is then (docs/worlds/paperwood.md): tape machines, and the people of forty years ago who are seen on that side
 * only. A ghost is a picture: never solid, never struck, never spoken to, and nothing about it is saved. Three things
 * put one there: a deck's `cast`, an npc mark with `ghost: true`, and a fight's reel (`startReel`), the past of a room
 * on a clock, which runs whichever side is up and is only seen on Side B.
 */
import type { EntDef, GameState, Ghost, GhostTrack, World } from '../types'
import type { Ctx } from './combat'
import { openDialog } from './hero'
import { condMet, has, mapInfo, setFlag } from './map'

type Deck = Extract<EntDef, { t: 'deck' }>

/** Said after what a deck is, until the player has turned the tape for the first time (`noteTurned`). */
export const TURN_HINT = '({VIEW} TURNS THE TAPE OVER.)'
/** The flag that says he has. */
export const TURNED = 'turned'

/** The player has turned the tape over (the shell, on a turn he asked for: `setViewRule` also runs as a page loads). */
export function noteTurned(s: GameState) { setFlag(s, TURNED) }

/** Does this deck play now? */
export const deckPlays = (world: World, s: GameState, e: Deck) => condMet(s, world, e.when, -1)

/** A press of A on a deck. */
export function useDeck(c: Ctx, e: Deck) {
  const s = c.s
  if (s.view === 'iso' && deckPlays(c.w, s, e)) {
    const flag = `deck.${e.id}`
    c.ev.push({ type: 'deck', id: e.id, side: 'iso', ...(has(s, flag) ? {} : { first: true as const }) })
    openDialog(c, e.b, null, { set: [flag, ...(e.set ? [e.set] : [])] })
    return
  }
  c.ev.push({ type: 'deck', id: e.id, side: s.view })
  openDialog(c, s.view === 'flat' && !has(s, TURNED) ? [...e.a, TURN_HINT] : e.a, null)
}

/** Everybody Side B shows on this map now; nobody on Side A. */
export function ghostsOn(world: World, s: GameState): Ghost[] {
  if (s.view !== 'iso' || s.map.side) return []
  const out: Ghost[] = []
  const info = mapInfo(world, s.map.id)
  for (const p of info.posts.values()) {
    const e = p.ent
    if (e.t !== 'deck' || !e.cast || !deckPlays(world, s, e)) continue
    e.cast.forEach((g, i) => out.push({ id: `${e.id}.${i}`, look: g.look, x: p.x + g.dx, y: p.y + g.dy, dir: g.dir ?? 'down' }))
  }
  for (const m of info.marks) {
    const e = m.ent
    if (e.t !== 'npc' || !e.ghost || (e.hide && condMet(s, world, e.hide, -1))) continue
    out.push({ id: e.id, look: e.look, x: m.x + 0.5, y: m.y + 0.5, dir: e.dir ?? 'down' })
  }
  const r = s.map.reel
  if (r) for (const t of r.tracks) out.push(reelAt(t, r.t, r.loop))
  return out
}

/** Where a track has its ghost `t` seconds into a reel of `loop`: at its last key, or on the straight way to the next. */
export function reelAt(track: GhostTrack, t: number, loop: number): Ghost {
  const k = track.keys
  const at = ((t % loop) + loop) % loop
  let i = k.length - 1
  while (i > 0 && k[i]!.t > at) i--
  const a = k[i]!
  const b = k[i + 1]
  const p = b && b.t > a.t && at > a.t ? (at - a.t) / (b.t - a.t) : 0
  return { id: track.id, look: track.look, x: a.x + ((b?.x ?? a.x) - a.x) * p, y: a.y + ((b?.y ?? a.y) - a.y) * p, dir: a.dir, ...(a.pose ? { pose: a.pose } : {}) }
}

/** Start the room's past: `tracks` in map tiles, over and over every `loop` seconds. A reel already running is replaced. */
export function startReel(c: Ctx, tracks: GhostTrack[], loop = 11) { c.s.map.reel = { t: 0, loop, tracks } }
export function stopReel(c: Ctx) { c.s.map.reel = null }

/** One ghost of the running reel as it stands now, whichever side is up (a fight asks where the past is). */
export function reelGhost(s: GameState, id: string): Ghost | null {
  const r = s.map.reel
  const t = r?.tracks.find(x => x.id === id)
  return r && t ? reelAt(t, r.t, r.loop) : null
}

export function stepReel(c: Ctx, dt: number) {
  const r = c.s.map.reel
  if (r) r.t = (r.t + dt) % r.loop
}
