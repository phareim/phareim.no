/**
 * Side B is then (docs/worlds/paperwood.md): tape machines, and the people of forty years ago who are seen on that side
 * only. A ghost is a picture: never solid, never struck, never spoken to. Five things put one there: a deck's `cast`, an
 * npc mark with `ghost: true`, a fight's reel (`startReel`), the past of a room on a clock, which runs whichever side is
 * up and is only seen on Side B, a past the hero winds by walking (`walkAt`), and he himself (`takes.ts`), the only one
 * of whom anything is saved.
 */
import type { EntDef, GameState, Ghost, GhostTrack, MapDef, WalkReel, World } from '../types'
import { ctx, itemText, type Ctx } from './combat'
import { openDialog } from './hero'
import { clearFlag, condMet, has, mapInfo, setFlag } from './map'
import { takesOn } from './takes'

type Deck = Extract<EntDef, { t: 'deck' }>

/** Said after what a deck is, until the player has turned the tape for the first time (`noteTurned`). */
export const TURN_HINT = '({VIEW} TURNS THE TAPE OVER.)'
/** The flag that says he has. */
export const TURNED = 'turned'

/** The player has turned the tape over (the shell, on a turn he asked for: `setViewRule` also runs as a page loads). */
export function noteTurned(s: GameState) { setFlag(s, TURNED) }

/** Set by `parseSave` on a save it gives THE B-SIDE to: nobody has told him yet. */
export const LOOSE = 'tape.loose'
/**
 * Tell him, once, and take the flag away; true when it was said now. The shell asks when he is out in the world and free
 * (over the front page is no place for it).
 */
export function tellLoose(world: World, s: GameState): boolean {
  if (!has(s, LOOSE) || s.mode !== 'play' || s.hero.auto || s.warp || s.scroll || s.map.side) return false
  clearFlag(s, LOOSE)
  openDialog(ctx(world, s, []), ['THE REEL CAME LOOSE. YOUR TAPE HAS A B-SIDE NOW.', ...itemText(s, 'cassette').slice(1)], null)
  return true
}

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
  openDialog(c, s.view === 'flat' && has(s, 'item:cassette') && !has(s, TURNED) ? [...e.a, TURN_HINT] : e.a, null)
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
  const w = walkAt(info.def, s.hero.x, s.hero.y)
  if (w && condMet(s, world, w.when, -1)) for (const t of w.tracks) {
    const g = reelAt(t, woundTo(w, s.hero.x), w.to - w.from + 1)
    if (g.pose !== 'off') out.push(g)
  }
  const r = s.map.reel
  if (r) for (const t of r.tracks) out.push(reelAt(t, r.t, r.loop))
  out.push(...takesOn(world, s))
  return out
}

/** The past of this spot that is wound by walking, if it has one (`MapDef.walks`). */
export const walkAt = (def: MapDef, x: number, y: number): WalkReel | undefined =>
  def.walks?.find(({ at }) => x >= at.x && x < at.x + at.w && y >= at.y && y < at.y + at.h)
/** How far it is wound with the hero at `x`, s: one second is one tile of floor. */
export const woundTo = (w: WalkReel, x: number): number => Math.max(0, Math.min(w.to, x) - w.from)

/** Scraps of sound to a tile of tape. */
const SCRAPS = 2
/** He has moved the tape since he stood at `x0`, a frame ago: it is heard the way it ran, and where it has a hole only its folds are. */
export function hearWound(c: Ctx, x0: number) {
  const s = c.s
  const w = s.view === 'iso' ? walkAt(c.info.def, s.hero.x, s.hero.y) : undefined
  if (!w) return
  const was = woundTo(w, x0)
  const t = woundTo(w, s.hero.x)
  if (Math.floor(was * SCRAPS) === Math.floor(t * SCRAPS) || !condMet(s, c.w, w.when, -1)) return
  const gone = reelAt(w.tracks[0]!, t, w.to - w.from + 1).pose === 'off'
  c.ev.push({ type: 'sound', name: gone ? 'scrubGap' : t > was ? 'scrubOn' : 'scrubBack' })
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
/** Nobody is seen there any more: the fight is over and told. */
export function stopReel(c: Ctx) { c.s.map.reel = null }

export function stepReel(c: Ctx, dt: number) {
  const r = c.s.map.reel
  if (r) r.t = (r.t + dt) % r.loop
}
