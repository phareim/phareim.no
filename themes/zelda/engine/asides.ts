/**
 * One row over somebody's head as the hero goes by (`World.asides`, written in `world/asides.ts`): no press, no box,
 * and the game goes on under it. It is company, so everything here is about when to say nothing: not till he has been a
 * moment in the place, not while anything goes on (a foe near, a blow, a box, a door, something in his hands, the name
 * of the place), not close upon the last, and gone at once when something begins. What is cut short before it could be
 * read has not been heard, and is said another time.
 *
 * Luna's and the town's rows are kept in the save (`heard.<id>`). A ghost's are not: whoever comes back with the tape
 * turned over hears the same evening again, once in a visit, as nothing on that side can change.
 */
import type { AsideClocks, AsideDef, GameState, Input, Vec } from '../types'
import type { Ctx } from './combat'
import { falling } from './combat'
import { enemyActive } from './enemies'
import { ghostsOn } from './ghosts'
import { cellIndex, condMet, has, setFlag } from './map'

/** How often it is looked for, s. */
const LOOK = 0.25
/** How long he is in the place before it is said, and how long nothing has gone on. */
const THERE = 0.75
const CALM = 2.6
/** From one row to the next; from Luna's to Luna's, and from what she last said in a box. */
const REST = 20
const HERS = 70
/** Nobody speaks to a hero who has put the machine down, s without a key. */
const AWAY = 9
/** Set down again: how soon it is said of him, and when it is too late for it. */
const AGAIN = [1.3, 5] as const
/** The KID's: to one who came in from the street so many seconds ago at the most. */
const FRESH = 300
/** With a foe this near, tiles, and awake, nobody begins; and one who is speaking stops for one this near. */
const FOE = 8
const FOE_COMES = 5
/** How near a ghost he hears it; to the side less, as an upright phone shows four tiles and a half that way. */
const HEAR = 5
const SIDEWAYS = 1.2
/** One who walks on is out of earshot so many tiles off. */
const GONE = 6.5
/** A machine or a door this near shows its name, or is about to (`render/exits.ts`): he is reading that. */
const NAMED = 2.4

/** So much of it must have been up for it to have been read. */
const READ = 0.6

/** How long a row stays: a beat to find it, and time to read it. */
export const asideStays = (line: string) => 1.8 + 0.055 * line.length

export const heardFlag = (d: AsideDef) => `heard.${d.id}`

const fresh = (s: GameState): AsideClocks => ({
  next: 0, row: REST, hers: HERS, told: REST, calm: 0, idle: 0,
  map: s.map, zone: s.zoneIndex, area: s.area, view: s.view,
  of: '', there: 0, box: null, fell: null,
  street: !has(s, 'item:sword') && s.entry.map === 'overworld' && s.entry.entry === 'start' ? 0 : null,
  said: {},
})

/** Every frame, whatever the game is doing. */
export function stepAsides(c: Ctx, dt: number, inp: Input) {
  const { s } = c
  if (s.demo || !c.w.asides) return
  const k = s.asides ??= fresh(s)
  if (s.mode !== 'play') {
    if (s.mode === 'dialog') k.box = s.dialog?.who ?? ''
    if (s.mode === 'dying') k.fell = 0
    hold(c, k)
    return
  }
  k.row += dt
  k.hers += dt
  k.told += dt
  k.calm += dt
  if (k.fell !== null) k.fell += dt
  if (k.street !== null) k.street = has(s, 'item:sword') ? null : k.street + dt
  k.idle = inp.move.x || inp.move.y || inp.aPress || inp.bPress || s.once || s.newYear ? 0 : k.idle + dt
  if (k.box !== null) {
    // (He has talked with them: what they would have said in passing has been said.)
    k.said[`box:${k.box}`] = true
    if (k.box === 'luna') k.told = 0
    k.box = null
    hold(c, k)
  }
  if (k.map !== s.map || k.zone !== s.zoneIndex || k.view !== s.view) {
    k.map = s.map; k.zone = s.zoneIndex; k.view = s.view; k.area = s.area
    hold(c, k)
  }
  // (Out of one area into the next the row goes with them, and the name of the place has the top of the screen.)
  if (k.area !== s.area) { k.area = s.area; k.calm = 0 }
  if (s.aside) {
    const at = whereIs(c, s.aside.id)
    if (!at || trouble(c, FOE_COMES)) { hold(c, k); return }
    if (off(s, at) > GONE) { hush(c, k); return }
    s.aside.x = at.x
    s.aside.y = at.y
    s.aside.t += dt
    if (s.aside.t >= s.aside.stays) hush(c, k)
    return
  }
  k.next -= dt
  if (k.next > 0) return
  k.next = LOOK
  // (Set down, and nothing has begun yet: the foes stand still, and she has this to say.)
  if (k.fell !== null && k.fell > AGAIN[1]) k.fell = null
  if (trouble(c, FOE) || handsFull(s)) { hold(c, k); return }
  if (k.idle > AWAY) return
  const d = c.w.asides.find(a => holds(c, k, a))
  if (!d) { k.of = ''; return }
  if (k.of !== d.id) { k.of = d.id; k.there = 0 } else k.there += LOOK
  if (!d.again && (k.there < THERE || k.calm < CALM)) return
  const at = whereIs(c, d.id)
  if (!at) return
  s.aside = { id: d.id, line: d.line, who: d.who === 'luna' ? 'luna' : d.who.startsWith('then.') ? 'ghost' : 'town', look: at.look, x: at.x, y: at.y, t: 0, stays: asideStays(d.line) }
  c.ev.push({ type: 'aside', who: s.aside.who })
}

/** Something goes on: a row that is up is gone, and the quiet begins again when it is over. */
function hold(c: Ctx, k: AsideClocks) {
  k.calm = 0
  k.of = ''
  if (c.s.aside) hush(c, k)
}

/** The row is gone; what could be read of it has been heard. */
function hush(c: Ctx, k: AsideClocks) {
  const { s } = c
  const a = s.aside!
  s.aside = null
  k.of = ''
  k.row = 0
  if (a.who === 'luna') k.hers = 0
  const d = def(c, a.id)
  if (d?.again) k.fell = null
  if (!d || a.t < a.stays * READ) return
  k.said[keyOf(s, d)] = true
  if (!d.again && a.who !== 'ghost') setFlag(s, heardFlag(d))
}

const def = (c: Ctx, id: string): AsideDef | undefined => c.w.asides!.find(d => d.id === id)
/** What it is remembered by in this visit: hers of a death once on each map. */
const keyOf = (s: GameState, d: AsideDef) => (d.again ? `${d.id}:${s.map.id}` : d.id)

/** Who says it, if they are here. */
function whereIs(c: Ctx, id: string): { x: number; y: number; look: string } | null {
  const { s } = c
  const who = def(c, id)?.who
  if (who === 'luna') return s.luna && { x: s.luna.x, y: s.luna.y, look: 'luna' }
  return who?.startsWith('then.') ? ghostsOn(c.w, s).find(g => g.id === who) ?? null : s.map.npcs.find(n => n.id === who) ?? null
}

function holds(c: Ctx, k: AsideClocks, d: AsideDef): boolean {
  const { s } = c
  const h = s.hero
  if ((d.map && d.map !== s.map.id) || k.said[keyOf(s, d)] || has(s, heardFlag(d))) return false
  if (d.again) return !!s.luna && k.fell !== null && k.fell >= AGAIN[0]
  if (k.row < REST || k.fell !== null) return false
  if (d.who === 'luna') {
    if (!s.luna || k.hers < (d.soon ? REST : HERS) || k.told < REST) return false
    if (d.near && Math.hypot(h.x - d.near.x, h.y - d.near.y) > d.near.r) return false
    if (d.cell && cellIndex(c.info, h.x, h.y) !== cellAt(c, d.cell)) return false
  } else {
    const at = whereIs(c, d.id)
    if (!at || off(s, at) > (d.within ?? HEAR)) return false
  }
  // (Walking by, so the help on how to walk is gone; below the stairs, where the front page is; and not to one who has talked to him.)
  if (d.fresh && (k.street === null || k.street > FRESH || h.y < 9.5 || k.idle > 0.6 || k.said[`box:${lookOf(s, d.who)}`])) return false
  return condMet(s, c.w, d.when, s.zoneIndex)
}

/** How far off somebody is, for one who listens. */
const off = (s: GameState, at: Vec) => Math.hypot((s.hero.x - at.x) * SIDEWAYS, s.hero.y - at.y)
const lookOf = (s: GameState, id: string) => s.map.npcs.find(n => n.id === id)?.look
const cellAt = (c: Ctx, cell: string) => {
  const [x, y] = cell.split(',').map(Number) as [number, number]
  const { w, h } = c.info.def.cell!
  return cellIndex(c.info, x * w + 0.5, y * h + 0.5)
}

/** Has something begun that a row would be in the way of? (A foe within `near` tiles.) */
function trouble(c: Ctx, near: number): boolean {
  const { s } = c
  const h = s.hero
  const m = s.map
  if (h.auto || h.knock || h.act === 'hurt' || h.side || m.projectiles.length || falling(s) || s.newYear || s.once) return true
  return !s.hush && m.enemies.some(e => !e.dead && enemyActive(c, e) && Math.hypot(e.x - h.x, e.y - h.y) < near)
}

/** He is at something himself, or at a machine or a door with a name: nobody begins to talk then, but a row that is up may stay (it makes room for the name, `layAside`). */
function handsFull(s: GameState): boolean {
  const h = s.hero
  if ((s.map.exits ?? []).some(e => e.label && Math.hypot(e.x - h.x, e.y - h.y) < NAMED)) return true
  return !!(h.swing || h.spin || h.charge >= 0 || h.carry || h.roll || h.air || h.act === 'push' || s.hook || s.disc || s.luna?.psi || s.map.bombs.length || s.map.blasts.length)
}
