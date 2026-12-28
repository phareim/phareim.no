/**
 * Tape as ground (docs/worlds/paperwood.md): spools, the lengths of tape they hold taut over the pits, and the floor a
 * flag lays. A `spool` is a solid post; A winds it with the pencil in hand and that sets its flag (a `toggle` one runs
 * out again at the next press). Everything else follows from the flag alone: `MapDef.tapes` are ground while taut and
 * the pit while slack, `MapDef.stamps` are laid once their flag is set. `layFloor` sets the map's tiles by them whenever
 * a flag has changed, so a lever, a talk, a deck or a fallen boss may hold a tape as well as a spool does.
 */
import type { EntDef, GameState } from '../types'
import { HERO_R, WIND_TIME } from '../types'
import { TILE_INFO } from '../world/tiles'
import { BIG, killEnemy, type Ctx } from './combat'
import { openDialog } from './hero'
import { hasHourCond, stepDuskDuel } from './dusk'
import { TAPE, circleBlocked, clearFlag, has, npcAt, npcPresent, setFlag, tapeTaut, tileAt } from './map'
import { STATS } from './spawn'

type Spool = Extract<EntDef, { t: 'spool' }>

/** A spool with nothing to wind it with, and one that is wound. */
export const NO_PENCIL = '(A REEL WITH A SIX-SIDED HOLE IN THE MIDDLE. YOUR FINGER ALMOST FITS.)'
export const TIGHT = '(IT IS TIGHT.)'

/** A press of A on the spool at tile `idx`. */
export function useSpool(c: Ctx, idx: number, e: Spool) {
  const s = c.s
  if (!has(s, 'item:pencil')) { openDialog(c, [NO_PENCIL], null); return }
  if (has(s, e.flag) && !e.toggle) { openDialog(c, [TIGHT], null); return }
  const h = s.hero
  h.wind = { t: 0, idx }
  h.act = 'use'
  h.actT = 0
  h.charge = -1
  c.ev.push({ type: 'wind', x: (idx % c.info.w) + 0.5, y: Math.floor(idx / c.info.w) + 0.5 })
}

/** The hero turns the pencil (`stepHero` stands him still meanwhile). */
export function stepWind(c: Ctx, dt: number) {
  const s = c.s
  const h = s.hero
  const w = h.wind!
  w.t += dt
  h.act = 'use'
  h.vx = h.vy = 0
  if (w.t < WIND_TIME) return
  h.wind = null
  h.act = 'idle'
  h.actT = 0
  const e = c.info.posts.get(w.idx)?.ent
  if (e?.t !== 'spool') return
  const taut = !has(s, e.flag)
  if (taut) setFlag(s, e.flag)
  else clearFlag(s, e.flag)
  c.ev.push({ type: 'wound', x: (w.idx % c.info.w) + 0.5, y: Math.floor(w.idx / c.info.w) + 0.5, flag: e.flag, taut })
}

/**
 * Set the map out by the flags as they are now: nothing to do until one has changed since the last time. The step
 * calls it before the hero moves and as soon as a dialog closes.
 */
export function layFloor(c: Ctx) {
  const s = c.s
  const m = s.map
  const now = s.flagsVersion ?? 0
  if (m.laid === now) return
  const viewTurn = m.laid === -1
  m.laid = now
  let changed = false
  for (const st of c.info.def.stamps ?? []) {
    if (!has(s, st.flag)) continue
    // (Only over the floor as it was authored: what has been pushed onto a stamp since stays.)
    for (const i of st.at) if (m.tiles[i] === c.info.base[i] && m.tiles[i] !== st.ch) { m.tiles[i] = st.ch; changed = true }
  }
  c.info.def.tapes?.forEach((t, k) => {
    const taut = tapeTaut(s, t)
    if (m.taut![k] === taut) return
    m.taut![k] = taut
    for (const i of t.at) m.tiles[i] = taut ? TAPE : 'O'
    changed = true
    const mid = t.at[t.at.length >> 1]!
    c.ev.push({ type: 'tape', x: (mid % m.w) + 0.5, y: Math.floor(mid / m.w) + 0.5, taut })
    if (!taut) letGo(c, new Set(t.at))
  })
  if (changed) m.version++
  comeIn(c, viewTurn)
}

/** The tape has gone from under whatever stood on it. (The hero falls by himself: `underfoot`.) */
function letGo(c: Ctx, at: ReadonlySet<number>) {
  const s = c.s
  const m = s.map
  const on = (x: number, y: number) => at.has(Math.floor(y) * m.w + Math.floor(x))
  for (const e of m.enemies) {
    if (e.dead || STATS[e.kind].flying || !on(e.x, e.y)) continue
    // A foe on foot goes down with it; a boss is home again.
    if (BIG.has(e.kind)) { e.x = e.home.x; e.y = e.home.y } else killEnemy(c, e)
  }
  // Nobody is put back over the hole he fell into.
  const h = s.hero
  if (tileAt(m, Math.floor(h.safe.x), Math.floor(h.safe.y)) === 'O') h.safe = ground(c, h.safe.x, h.safe.y) ?? h.safe
}

/** The middle of the nearest tile to stand on, within eight. */
function ground(c: Ctx, x: number, y: number): { x: number; y: number } | null {
  const m = c.s.map
  let best: { x: number; y: number } | null = null
  let near = Infinity
  for (let ty = Math.floor(y) - 8; ty <= Math.floor(y) + 8; ty++) for (let tx = Math.floor(x) - 8; tx <= Math.floor(x) + 8; tx++) {
    const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y)
    const t = tileAt(m, tx, ty)
    if (d >= near || t === 'O' || t === 'x' || TILE_INFO[t].solid || circleBlocked(c.w, m, tx + 0.5, ty + 0.5, HERO_R)) continue
    if (c.info.warps.some(w => tx >= w.x && tx < w.x + w.w && ty >= w.y && ty < w.y + w.h)) continue
    near = d
    best = { x: tx + 0.5, y: ty + 0.5 }
  }
  return best
}

/**
 * People whose `hide` has stopped holding are at their marks (never on top of the hero: he moves on first), and who is
 * here on one side of the tape only is gone the moment it turns. (Who leaves for any other reason goes after a talk:
 * `refreshNpcs`.)
 */
function comeIn(c: Ctx, viewTurn: boolean) {
  const s = c.s
  for (const mk of c.info.marks) {
    const e = mk.ent
    if (e.t !== 'npc' || e.ghost) continue
    const viewKey = (e.hide && 'view' in e.hide) || (e.when && 'view' in e.when)
    if (!viewKey || npcPresent(s, c.w, e)) continue
    s.map.npcs = s.map.npcs.filter(n => n.id !== e.id)
  }
  let addedDusk = false
  for (const mk of c.info.marks) {
    const e = mk.ent
    if (e.t !== 'npc' || e.ghost || e.join || e.later || (!e.hide && !e.when) || s.map.npcs.some(n => n.id === e.id) || !npcPresent(s, c.w, e)) continue
    // Hour-conditioned folk arrive out of sight via `stepHourNpcs` unless returning right after a cassette flip.
    if (hasHourCond(e) && !viewTurn) continue
    if (Math.hypot(mk.x + 0.5 - s.hero.x, mk.y + 0.5 - s.hero.y) < 1) { s.map.laid = -1; continue }
    s.map.npcs.push(npcAt(mk))
    if (e.id === 'alma.dusk' || e.id === 'mossa.dusk') addedDusk = true
  }
  if (addedDusk) stepDuskDuel(s)
}

/** How far a spool under the hero's hand is wound, 0 to 1 (the painter's; null: nobody winds). */
export const winding = (s: GameState): { idx: number; k: number } | null =>
  s.hero.wind ? { idx: s.hero.wind.idx, k: Math.min(1, s.hero.wind.t / WIND_TIME) } : null
