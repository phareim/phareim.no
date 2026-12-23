/**
 * LORD OVERDUB (docs/worlds/paperwood.md, "THE UNDERSTORY"): he can only guard one side of the tape. Comes with the lazy
 * chunk (`../../dungeonChunk.ts`). Picture: `render/foes/overdub.ts`; the ending after him: `render/finale.ts`.
 *
 * He is not there until the four tracks are on the machine (`HERE`). All his harm is painted on the floor first, his
 * touch does none. Three movements, by what is left of him (`HP`), each with one way in:
 *
 * 1. **The copy** (`reel`, `change`). A reel lasts eleven seconds. He writes down where the hero went and what the hero
 *    cut, and `LAG` seconds later it comes back: a copy that walks and cuts as he did (`OverdubMind.took`). When the
 *    reel is out he turns his back and changes it: open, for as long as that takes.
 * 2. **The other side** (`duel`). The tape turns over by itself, once, and she is there. Her eleven seconds go round
 *    the room (`HERS`, his part of them `HIS`) for the rest of the fight, whichever side is up. Twice in them the blades
 *    lock (`LOCKS`): his guard is on her side then, so on Side A he is open. After the second he throws her down and turns
 *    on the hero.
 * 3. **RECORD** (`record`, then `fury`). Mossa, and the iron. No sword and no guard: open always, and never still.
 *
 * `last`: nothing left of him, and he stands, says it, and is cut from both sides (`STROKES`); then he falls as any foe.
 *
 * The words come once: how far he has been brought is a flag (`FLAG`), so whoever falls to him starts at the movement
 * he had reached, with no word of it said again.
 */
import type { Enemy, GhostTrack } from '../../types'
import type { FoeBrain } from '../foeBrain'
import type { Stencil, StencilShape } from '../stencils'
import { beat } from '../beats'
import { hurtHero, killEnemy, type Ctx } from '../combat'
import { heroDist, pointEnd, walk } from '../enemies'
import { reelAt, startReel } from '../ghosts'
import { aimOf } from '../hero'
import { cellRect, has, setViewRule } from '../map'
import { inStencil } from '../stencils'
import { clamp, rndRange, toDir } from '../util'

/** The flag the machine sets (`world/understory.ts`, the npc `fourtrack`). */
export const HERE = 'under.machine'
/** Movement two and three, once reached. */
const FLAG = { two: 'under.overdub.two', three: 'under.overdub.three' }
/** What is left of him as each movement begins (the first: `STATS`). */
const HP = { two: 32, three: 20 }

export const REEL = 11
/** Seconds the copy is behind the hero. */
export const LAG = 4
export const CHANGE = 3.2
/** The most one opening gives. */
const TAKE = 5
const LOCK_TAKE = 4

const LUNGE = { tell: 0.66, dash: 0.2, rest: 0.55, len: 5.2, w: 1.15 }
const RUSH = { tell: 0.46, dash: 0.26, rest: 0.3, len: 7, w: 1.5 }
/** A row of shelves stands up out of the floor as the page of a book does: the paint, the snap, and flat again. */
export const RACK = { tell: 1, snap: 0.14, up: 0.55, down: 0.3, w: 1.5 }
export const BURST = { tell: 0.6, r: 2.5 }
const CUT = { r: 1.6, arc: 2.2, tell: 0.5 }

/** His last moment: her stroke, the hero's, a breath, and he comes apart. */
export const STROKES = { first: 0.35, second: 0.95, tear: 1.6, end: 3 }

// ---- her eleven seconds ------------------------------------------------------------------------------------------
// (Room tiles.)
const LOCKS: [number, number][] = [[2.2, 4.1], [6.5, 8.3]]
/** Where a blow of hers meets his, and rings, without a lock. */
const CLASH = [0.9, 5.9]
const THROWN = 8.3
const HERS: GhostTrack['keys'] = [
  { t: 0, x: 3.4, y: 8.8, dir: 'right' },
  { t: 0.8, x: 6.3, y: 7.4, dir: 'right', pose: 'cut' },
  { t: 1.1, x: 6.3, y: 7.4, dir: 'right' },
  { t: 1.7, x: 8.9, y: 8.7, dir: 'right' },
  { t: 2.2, x: 9.9, y: 6.4, dir: 'left', pose: 'lock' },
  { t: 4.1, x: 9.9, y: 6.4, dir: 'left' },
  { t: 4.5, x: 10.9, y: 4.6, dir: 'left' },
  { t: 5.3, x: 7.4, y: 3.6, dir: 'left' },
  { t: 5.8, x: 5.6, y: 4.6, dir: 'right', pose: 'cut' },
  { t: 6.1, x: 5.6, y: 4.6, dir: 'right' },
  { t: 6.5, x: 5, y: 6.6, dir: 'right', pose: 'lock' },
  { t: 8.3, x: 5, y: 6.6, dir: 'right', pose: 'thrown' },
  { t: 8.7, x: 2.7, y: 9, dir: 'right', pose: 'down' },
  { t: 10.4, x: 2.7, y: 9, dir: 'right' },
]
const HIS: GhostTrack['keys'] = [
  { t: 0, x: 8, y: 6.4, dir: 'left' }, { t: 0.8, x: 7.7, y: 6.9, dir: 'left' }, { t: 1.4, x: 7.9, y: 6.9, dir: 'down' },
  { t: 2.2, x: 8.4, y: 6.4, dir: 'right' }, { t: 4.1, x: 8.4, y: 6.4, dir: 'right' }, { t: 4.6, x: 7.9, y: 5.8, dir: 'right' },
  { t: 5.3, x: 7.4, y: 5.4, dir: 'up' }, { t: 5.8, x: 6.9, y: 5.4, dir: 'left' }, { t: 6.5, x: 6.5, y: 6.6, dir: 'left' }, { t: 8.3, x: 6.5, y: 6.6, dir: 'left' },
]
/** Before the tape goes round (she has only just been found), and after the iron, when she stands and waits. */
const LOOKS: GhostTrack['keys'] = [{ t: 0, x: 10.2, y: 6, dir: 'left', pose: 'guard' }]
const WAITS: GhostTrack['keys'] = [{ t: 0, x: 3, y: 5.4, dir: 'right', pose: 'guard' }]
/** Where Mossa comes in, and where she stands with the iron, by the machine. */
export const MOSSA = { from: { x: 0.8, y: 5.9 }, iron: { x: 6.1, y: 4.8 }, at: { x: 5.2, y: 2.6 } }

// ---- what he keeps -----------------------------------------------------------------------------------------------
/** The hero as he was, every `EVERY` seconds of the reel, and his cuts (`a`: the way they went). */
export interface Take { t: number; x: number; y: number; dir: Enemy['dir']; walk: boolean }
export interface TakeCut { t: number; x: number; y: number; a: number }
export interface Rack { x0: number; y0: number; ux: number; uy: number; len: number; t: number }
export interface OverdubMind { took: Take[]; cuts: TakeCut[]; swing: object | null; racks: Rack[]; rings: { x: number; y: number; t: number }[] }
const EVERY = 0.05

const num = (v: unknown) => (v as number | undefined) ?? 0
export function overdubMind(e: Enemy): OverdubMind {
  return (e.mind ??= { took: [], cuts: [], swing: null, racks: [], rings: [] } satisfies OverdubMind as unknown as Record<string, unknown>) as unknown as OverdubMind
}

/** The copy as it stands `t` seconds into the reel, or null when none is up. */
export function copyAt(e: Enemy): (Take & { cut: TakeCut | null; k: number }) | null {
  if (e.ai.mode === 'change' || num(e.ai.phase) > 1) return null
  const m = overdubMind(e)
  const at = num(e.ai.reel) - LAG
  if (at < 0) return null
  let p: Take | null = null
  for (let i = Math.min(m.took.length - 1, Math.floor(at / EVERY) + 2); i >= 0; i--) if (m.took[i]!.t <= at) { p = m.took[i]!; break }
  if (!p) return null
  const cut = m.cuts.find(q => at >= q.t - 0.06 && at < q.t + 0.22) ?? null
  return { ...p, cut, k: cut ? clamp((at - cut.t + 0.06) / 0.28, 0, 1) : 0 }
}
const cutShape = (q: TakeCut): StencilShape => ({ t: 'arc', x: q.x, y: q.y, r: CUT.r, a: q.a, arc: CUT.arc })

export const locked = (e: Enemy) => e.ai.mode === 'duel' && !!e.ai.lock
export const isOpen = (e: Enemy) => {
  switch (e.ai.mode) {
    case 'change': return num(e.ai.took) < TAKE
    // Her side has all the guard he has.
    case 'duel': return !!e.ai.lock && e.ai.side === 'flat' && num(e.ai.took) < LOCK_TAKE
    default: return num(e.ai.phase) === 3 && e.ai.mode !== 'record' && e.ai.mode !== 'last'
  }
}

const lane = (e: Enemy): StencilShape => ({ t: 'lane', x0: num(e.ai.x0), y0: num(e.ai.y0), x1: num(e.ai.x1), y1: num(e.ai.y1), a: num(e.ai.a), w: num(e.ai.w), cap: 0.5 })
const rackShape = (r: Rack): StencilShape => ({ t: 'strip', x0: r.x0, y0: r.y0, ux: r.ux, uy: r.uy, len: r.len, w: RACK.w })

/** He keeps this far in from the walls (left and right, far, near): he is tall, and he likes to be seen. */
const ROOM = { side: 2.2, far: 3.8, near: 1.8 }
function keep(c: Ctx, e: Enemy, x = e.x, y = e.y) {
  const z = cellRect(c.info, e.cell)
  return { x: clamp(x, z.x + ROOM.side, z.x + z.w - ROOM.side), y: clamp(y, z.y + ROOM.far, z.y + z.h - ROOM.near) }
}

/** Levels the blade at the hero, and marks the way it will go. */
function level(c: Ctx, e: Enemy, how: typeof LUNGE, mode: 'lunge' | 'rush') {
  const h = c.s.hero
  const ai = e.ai
  const d = Math.hypot(h.x - e.x, h.y - e.y) || 1
  const ux = (h.x - e.x) / d
  const uy = (h.y - e.y) / d
  const end = pointEnd(c, e, ux, uy, how.len)
  const stop = keep(c, e, end.x, end.y)
  Object.assign(ai, { sx: stop.x, sy: stop.y, mode, t: how.tell, tell: how.tell, full: how.tell, a: Math.atan2(uy, ux), x0: e.x, y0: e.y, x1: end.x, y1: end.y, w: how.w, bit: false, step: 'tell' })
  e.dir = toDir(ux, uy, e.dir)
}
/** The run down the marked lane: true when he has stood up from it. */
function run(c: Ctx, e: Enemy, how: typeof LUNGE): boolean {
  const ai = e.ai
  if (ai.step === 'tell') {
    if (ai.t > 0) return false
    ai.step = 'dash'
    ai.t = how.dash
    c.ev.push({ type: 'sound', name: num(ai.phase) === 3 ? 'crumple' : 'blades' })
  }
  if (ai.step === 'dash') {
    const k = clamp(1 - ai.t / how.dash, 0, 1)
    e.x = num(ai.x0) + (num(ai.sx) - num(ai.x0)) * k
    e.y = num(ai.y0) + (num(ai.sy) - num(ai.y0)) * k
    const h = c.s.hero
    const u = (h.x - num(ai.x0)) * Math.cos(num(ai.a)) + (h.y - num(ai.y0)) * Math.sin(num(ai.a))
    // (The point runs to the end of the paint, whether or not he does.)
    const at = Math.hypot(num(ai.x1) - num(ai.x0), num(ai.y1) - num(ai.y0)) * k
    if (!ai.bit && u <= at + 1 && inStencil(lane(e), h.x, h.y) && hurtHero(c, 2, num(ai.x0), num(ai.y0), false, true)) ai.bit = true
    if (k < 1) return false
    ai.step = 'rest'
    ai.t = how.rest
  }
  return ai.t <= 0
}

/** A row of shelves through where the hero is, across the room or (`down`) along it. */
function rack(c: Ctx, e: Enemy, down: boolean) {
  const z = cellRect(c.info, e.cell)
  const h = c.s.hero
  overdubMind(e).racks.push(down
    ? { x0: clamp(h.x, z.x + 1.8, z.x + z.w - 1.8), y0: z.y + 1, ux: 0, uy: 1, len: z.h - 2, t: 0 }
    : { x0: z.x + 1, y0: clamp(h.y, z.y + 1.8, z.y + z.h - 1.8), ux: 1, uy: 0, len: z.w - 2, t: 0 })
  c.ev.push({ type: 'sound', name: 'fold' })
}
function stepRacks(c: Ctx, m: OverdubMind, dt: number) {
  for (const r of m.racks) {
    const was = r.t
    r.t += dt
    if (was < RACK.tell && r.t >= RACK.tell) { c.ev.push({ type: 'sound', name: 'shelves' }); c.s.shake = Math.max(c.s.shake, 0.2) }
    if (r.t >= RACK.tell && r.t < RACK.tell + RACK.snap + 0.1 && inStencil(rackShape(r), c.s.hero.x, c.s.hero.y)) {
      const h = c.s.hero
      hurtHero(c, 2, r.uy ? r.x0 : h.x, r.uy ? h.y : r.y0, false, true)
    }
  }
  if (m.racks.length) m.racks = m.racks.filter(r => r.t < RACK.tell + RACK.snap + RACK.up + RACK.down)
}

/** Slowly after the hero, with all the time in the world. */
function stalk(c: Ctx, e: Enemy, v: number, near: number, dt: number) {
  const h = c.s.hero
  const d = heroDist(c, e) || 1
  e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
  if (d > near) walk(c, e, ((h.x - e.x) / d) * v, ((h.y - e.y) / d) * v, dt)
  Object.assign(e, keep(c, e))
}

const inRoom = (c: Ctx, e: Enemy, keys: GhostTrack['keys']): GhostTrack['keys'] => {
  const z = cellRect(c.info, e.cell)
  return keys.map(k => ({ ...k, x: z.x + k.x, y: z.y + k.y }))
}
const alma = (c: Ctx, e: Enemy, keys: GhostTrack['keys']) => startReel(c, [{ id: 'alma', look: 'alma', keys: inRoom(c, e, keys) }], REEL)
/** To (x, y), in a hurry. */
function glide(e: Enemy, x: number, y: number, v: number, dt: number) {
  const d = Math.hypot(x - e.x, y - e.y)
  const k = d < v * dt ? 1 : (v * dt) / d
  e.x += (x - e.x) * k
  e.y += (y - e.y) * k
}

function newReel(e: Enemy, m: OverdubMind) {
  Object.assign(e.ai, { mode: 'reel', reel: 0, took: 0, tell: 0, next: 1.4, racked: false })
  m.took = []
  m.cuts = []
}
const begin = { duel: (e: Enemy) => Object.assign(e.ai, { mode: 'duel', phase: 2, tell: 0, took: 0, lock: 0, act: '' }), fury: (e: Enemy) => Object.assign(e.ai, { mode: 'fury', phase: 3, t: 0.6, tell: 0, took: 0, runs: 0 }) }

export const overdub: FoeBrain = {
  gone: s => !has(s, HERE),
  step(c, e, dt) {
    const s = c.s
    const ai = e.ai
    const m = overdubMind(e)
    ai.side = s.view
    if (ai.mode === 'idle') {
      if (ai.t > 0) return
      // From where he had been brought to, the last time.
      if (has(s, FLAG.three)) { e.hp = Math.min(e.hp, HP.three); begin.fury(e); alma(c, e, WAITS) } else if (has(s, FLAG.two)) { e.hp = Math.min(e.hp, HP.two); begin.duel(e); alma(c, e, HERS) } else { ai.phase = 1; ai.reels = 0; newReel(e, m) }
    }
    ai.parry = Math.max(0, num(ai.parry) - dt)
    stepRacks(c, m, dt)
    for (const r of m.rings) r.t += dt
    if (m.rings.length) m.rings = m.rings.filter(r => r.t < 0.7)
    switch (ai.mode) {
      case 'reel': case 'lunge': if (num(ai.phase) === 1) { first(c, e, m, dt); return } break
      case 'change':
        if (ai.t > 0 && num(ai.took) < TAKE) return
        ai.reels = num(ai.reels) + 1
        c.ev.push({ type: 'sound', name: 'tapeRun' })
        newReel(e, m)
        return
      case 'over': {
        // The tape goes over by itself; he makes room for her, not by choice.
        const z = cellRect(c.info, e.cell)
        glide(e, z.x + 8, z.y + 6, 5, dt)
        e.dir = 'right'
        if (ai.t > 0) return
        if (beat(c, e, 'two', ['(SHE LOOKS AT YOU. NOBODY ON THIS SIDE HAS EVER DONE THAT.)', 'ALMA: ABOUT TIME. YOU TAKE THAT SIDE. I HAVE HAD THIS ONE FOR A WHILE.'], null, [FLAG.two])) return
        begin.duel(e)
        alma(c, e, HERS)
        return
      }
      case 'duel': duel(c, e, m, dt); return
      case 'record': record(c, e, dt); return
      case 'last': last(c, e, dt); return
    }
    if (num(ai.phase) === 3) fury(c, e, dt)
  },
  harmless: () => true,
  hit(c, e, b) {
    const ai = e.ai
    if (ai.mode === 'last' || ai.mode === 'idle') return false
    if (b.src === 'hook' || b.src === 'disc' || !isOpen(e)) {
      // Turned aside, without looking.
      if (ai.mode === 'reel' || ai.mode === 'duel') {
        ai.parry = 0.32
        if (!ai.lock) e.dir = toDir(b.fromX - e.x, b.fromY - e.y, e.dir)
        if (ai.mode === 'reel') ai.next = Math.min(num(ai.next), 0.45)
      }
      return b.clank()
    }
    const floor = ai.phase === 1 ? HP.two : ai.phase === 2 ? HP.three : 0.01
    const cap = ai.mode === 'change' ? TAKE - num(ai.took) : ai.mode === 'duel' ? LOCK_TAKE - num(ai.took) : Infinity
    const had = e.hp
    const landed = b.strike(Math.min(b.dmg, cap, e.hp - floor))
    ai.took = num(ai.took) + had - e.hp
    if (e.hp > floor) return landed
    // The end of a movement.
    m0(e)
    c.ev.push({ type: 'hitStop', ms: 160 })
    s0(c)
    if (ai.phase === 1) {
      Object.assign(ai, { mode: 'over', phase: 2, t: 1.3, tell: 0, took: 0 })
      setViewRule(c.s, 'iso')
      alma(c, e, LOOKS)
      c.ev.push({ type: 'bossPhase', phase: 2 }, { type: 'sound', name: 'tapeRun' })
    } else if (ai.phase === 2) {
      Object.assign(ai, { mode: 'record', phase: 3, step: 0, t: 0.9, tell: 0, took: 0, lock: 0 })
      alma(c, e, WAITS)
      c.ev.push({ type: 'bossPhase', phase: 3 }, { type: 'sound', name: 'record' })
    } else Object.assign(ai, { mode: 'last', t: 0, tell: 0, at: -1.1 })
    return landed
  },
  open: isOpen,
  stencils(e) {
    const ai = e.ai
    const out: Stencil[] = []
    if (ai.step === 'tell' || ai.step === 'dash') out.push({ ...lane(e), k: ai.step === 'dash' ? 1 : clamp(1 - ai.t / num(ai.full), 0, 1) } as Stencil)
    if (ai.mode === 'burst') out.push({ t: 'ring', x: e.x, y: e.y, r: BURST.r, k: clamp(1 - ai.t / BURST.tell, 0, 1) })
    const m = e.mind as unknown as OverdubMind | undefined
    for (const r of m?.racks ?? []) if (r.t < RACK.tell + RACK.snap) out.push({ ...rackShape(r), k: clamp(r.t / RACK.tell, 0, 1) } as Stencil)
    if (m && num(ai.phase) === 1 && ai.mode !== 'change') {
      const at = num(ai.reel) - LAG
      for (const q of m.cuts) if (at >= q.t - CUT.tell && at < q.t + 0.12) out.push({ ...cutShape(q), k: clamp((at - q.t + CUT.tell) / CUT.tell, 0, 1) } as Stencil)
    }
    return out
  },
}
/** Nothing of the movement before goes on into the next. */
function m0(e: Enemy) { const m = overdubMind(e); m.racks = []; m.took = []; m.cuts = []; e.ai.step = '' }
function s0(c: Ctx) { c.s.map.projectiles.length = 0; c.s.shake = Math.max(c.s.shake, 0.4); c.s.hero.invuln = Math.max(c.s.hero.invuln, 1.2) }

// ---- the first movement ------------------------------------------------------------------------------------------
function first(c: Ctx, e: Enemy, m: OverdubMind, dt: number) {
  const s = c.s
  const h = s.hero
  const ai = e.ai
  const was = num(ai.reel)
  const t = (ai.reel = was + dt)
  // What the hero does goes on the reel.
  if (!m.took.length || t - m.took[m.took.length - 1]!.t >= EVERY) m.took.push({ t, x: h.x, y: h.y, dir: h.dir, walk: Math.hypot(h.vx, h.vy) > 1 })
  const blow = h.swing ?? h.spin
  if (blow && blow !== m.swing) m.cuts.push({ t: t + 0.05, x: h.x, y: h.y, a: h.swing?.a ?? aimOf(h) })
  m.swing = blow
  // And comes off it again.
  const copy = copyAt(e)
  if (copy) {
    if (was - LAG < 0) c.ev.push({ type: 'sound', name: 'static' })
    const at = t - LAG
    for (const q of m.cuts) {
      if (at - dt < q.t && at >= q.t) {
        c.ev.push({ type: 'sound', name: 'blades' })
        if (inStencil(cutShape(q), h.x, h.y)) hurtHero(c, 2, q.x, q.y, false, true)
      }
    }
    // (Its touch is a sting: do not go back the way you came.)
    if (Math.hypot(copy.x - h.x, copy.y - h.y) < 0.55) hurtHero(c, 1, copy.x, copy.y, true, true)
  }
  if (ai.mode === 'lunge') {
    if (!run(c, e, LUNGE)) return
    ai.mode = 'reel'
    ai.step = ''
    ai.next = rndRange(s, 1.5, 2.3)
    return
  }
  if (t >= REEL) {
    ai.mode = 'change'
    ai.t = CHANGE
    ai.took = 0
    ai.tell = 0
    e.dir = toDir(e.x - h.x, e.y - h.y, e.dir)
    c.ev.push({ type: 'sound', name: 'tapeRun' })
    return
  }
  // (Near the end of it he has an eye on the reel, and starts nothing more.)
  if (t > REEL - 1) return
  if (num(ai.reels) > 0 && !ai.racked && t > 6) { ai.racked = true; ai.point = 0.6; rack(c, e, num(ai.reels) % 2 === 0) }
  ai.point = Math.max(0, num(ai.point) - dt)
  if (ai.point > 0) return
  stalk(c, e, 1.7, 2.6, dt)
  if ((ai.next = num(ai.next) - dt) <= 0) level(c, e, LUNGE, 'lunge')
}

// ---- the second --------------------------------------------------------------------------------------------------
function duel(c: Ctx, e: Enemy, m: OverdubMind, dt: number) {
  const s = c.s
  const ai = e.ai
  if (!s.map.reel) alma(c, e, HERS)
  const t = s.map.reel!.t
  const z = cellRect(c.info, e.cell)
  const lock = LOCKS.findIndex(([a, b]) => t >= a && t < b) + 1
  const ring = (x: number, y: number) => { m.rings.push({ x, y, t: 0 }); c.ev.push({ type: 'sound', name: 'blades' }) }
  // She is down: he has the whole of the room for the hero.
  if (t >= THROWN && t < REEL - 0.15) {
    if (ai.act !== 'turn') { ai.act = 'turn'; ai.next = 0.25; ai.lock = 0; ai.step = ''; ai.runs = 0; ring(e.x - 0.8, e.y); s.shake = Math.max(s.shake, 0.2) }
    if (ai.step === 'tell' || ai.step === 'dash' || ai.step === 'rest') {
      if (run(c, e, LUNGE)) { ai.step = ''; ai.next = 0.1 }
      return
    }
    stalk(c, e, 2, 2, dt)
    if ((ai.next = num(ai.next) - dt) <= 0 && num(ai.runs) < 2 && t < REEL - 1.2) {
      // (As long as the way to him: no wall is far enough off to wait by.)
      level(c, e, { ...LUNGE, len: Math.max(LUNGE.len, heroDist(c, e) + 1) }, 'lunge')
      ai.mode = 'duel'
      ai.runs = num(ai.runs) + 1
    }
    return
  }
  if (ai.act !== 'fence') { ai.act = 'fence'; ai.step = ''; ai.tell = 0 }
  const p = reelAt({ id: '', look: 'overdub', keys: HIS }, t, REEL)
  glide(e, z.x + p.x, z.y + p.y, 9, dt)
  e.dir = p.dir
  const her = reelAt({ id: '', look: 'alma', keys: HERS }, t, REEL)
  const mid = { x: z.x + (p.x + her.x) / 2, y: z.y + (p.y + her.y) / 2 }
  if (lock !== num(ai.lock)) {
    ai.lock = lock
    ai.took = 0
    ai.beat = 0
  }
  // Locked, it rings again and again, on both sides.
  if (lock && (ai.beat = num(ai.beat) - dt) <= 0) { ai.beat = 0.6; ring(mid.x, mid.y) }
  for (const q of CLASH) if (t - dt < q && t >= q) ring(mid.x, mid.y)
}

// ---- the third ---------------------------------------------------------------------------------------------------
function record(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const z = cellRect(c.info, e.cell)
  glide(e, z.x + (num(ai.step) < 3 ? 9.4 : 8.6), z.y + 4.7, 5, dt)
  e.dir = num(ai.step) < 2 ? 'down' : 'left'
  if (ai.t > 0) return
  switch (ai.step) {
    case 0:
      ai.step = 1
      ai.t = 0.35
      beat(c, e, 'three', ['OVERDUB: ENOUGH. RECORD.', '(NOTHING HAPPENS.)', 'OVERDUB: ...RECORD.', 'MOSSA: NOT ON THIS TAPE, DEAR.'])
      return
    case 1:
      // She comes in by the door, in her own time.
      ai.step = 2
      ai.t = ai.full = 1.5
      return
    case 2:
      ai.step = 3
      ai.t = 0.3
      beat(c, e, 'iron', ["(IT IS ALMA'S SISTER, FORTY YEARS ON. GOOD SHOES, A STRIP OF BROWN TAPE, AND A WAFFLE IRON.)", 'OVERDUB: IS THAT MY BREASTPLATE?'])
      return
    case 3:
      ai.step = 4
      ai.t = 0.8
      c.ev.push({ type: 'clank', x: z.x + 7, y: z.y + 4.2 }, { type: 'sound', name: 'blades' })
      c.s.shake = Math.max(c.s.shake, 0.35)
      return
    case 4:
      ai.step = 5
      ai.t = ai.full = 0.7
      beat(c, e, 'shut', ['(SHE SHUTS THE IRON ON HIS SWORD, AND TURNS IT. THE SWORD STAYS IN.)'], null, [FLAG.three])
      return
    default: begin.fury(e)
  }
}

function fury(c: Ctx, e: Enemy, dt: number) {
  const s = c.s
  const ai = e.ai
  if (!s.map.reel) alma(c, e, WAITS)
  // (Cut enough times on end, he throws off everybody near.)
  if (num(ai.took) >= 4 && ai.mode !== 'burst' && ai.step !== 'dash') {
    Object.assign(ai, { mode: 'burst', t: BURST.tell, tell: BURST.tell, took: 0, step: '' })
    return
  }
  switch (ai.mode) {
    case 'fury':
      stalk(c, e, 3, 1.6, dt)
      if (ai.t > 0) return
      if (num(ai.runs) < 3) { ai.runs = num(ai.runs) + 1; level(c, e, RUSH, 'rush'); return }
      ai.runs = 0
      ai.mode = 'call'
      ai.t = ai.tell = 0.7
      rack(c, e, false)
      rack(c, e, true)
      return
    case 'rush':
      if (!run(c, e, RUSH)) return
      Object.assign(ai, num(ai.runs) >= 3 ? { mode: 'pant', t: 1.4 } : { mode: 'fury', t: 0.12 }, { step: '' })
      return
    case 'pant': if (ai.t <= 0) { ai.mode = 'fury'; ai.t = 0.2 } return
    case 'call': if (ai.t <= 0) { ai.mode = 'fury'; ai.t = 0.9 } return
    case 'burst':
      if (ai.t > 0) return
      c.ev.push({ type: 'boom', x: e.x, y: e.y }, { type: 'sound', name: 'static' })
      s.shake = Math.max(s.shake, 0.3)
      if (inStencil({ t: 'ring', x: e.x, y: e.y, r: BURST.r }, s.hero.x, s.hero.y)) hurtHero(c, 2, e.x, e.y, true, true)
      ai.mode = 'fury'
      ai.t = 0
      ai.took = 0
      // (And is at the hero again before he can be cut again.)
      e.invuln = Math.max(e.invuln, 0.7)
  }
}

// ---- and the last cut --------------------------------------------------------------------------------------------
function last(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  c.s.hero.invuln = Math.max(c.s.hero.invuln, 0.5)
  e.dir = 'down'
  const was = num(ai.at)
  const t = (ai.at = was + dt)
  // (To the middle of the floor, where everybody on the shelves can see him.)
  const z = cellRect(c.info, e.cell)
  if (t < 0) glide(e, z.x + 8, z.y + 6.4, 9, dt)
  if (was < 0 && t >= 0) {
    beat(c, e, 'last', ['OVERDUB: BUT THERE WAS NOTHING ON YOU. I LISTENED. ALL THE WAY DOWN.', 'ALMA: THAT WAS SOMEBODY LISTENING BACK.', 'OVERDUB: YOU CANNOT. I AM EVERYBODY.', 'ALMA: THEN EVERYBODY CAN GO.'])
    return
  }
  for (const k of [STROKES.first, STROKES.second]) if (was < k && t >= k) { c.ev.push({ type: 'sound', name: 'blades' }, { type: 'hitStop', ms: 180 }); c.s.shake = Math.max(c.s.shake, 0.35) }
  if (was < STROKES.tear && t >= STROKES.tear) c.ev.push({ type: 'sound', name: 'crumple' })
  if (t >= STROKES.end) { delete e.mind; killEnemy(c, e) }
}
