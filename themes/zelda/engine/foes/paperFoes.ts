/**
 * The Paperwood's small foes (docs/worlds/paperwood.md, "New foes"): SILVERFISH, CRANE, TAPEWORM, HISS and PAPER
 * GUARD, one `FoeBrain` each. They come with the lazy chunk (`../../dungeonChunk.ts`). Pictures: `render/foes/paperFoes.ts`.
 *
 * Each asks the hands another question. The silverfish: can you hold still? The crane: can you wait for it to be a
 * bird? The tapeworm: can you read a wave, and meet its head? The hiss: whose back is it? The guard: can you make him
 * look at you? All of them show on the floor what they are about to hit (`stencils`), and strike by the same shape.
 */
import type { Enemy } from '../../types'
import { HERO_R } from '../../types'
import type { Ctx } from '../combat'
import { hurtHero } from '../combat'
import { heroDist, lineEnd, seesHero, walk } from '../enemies'
import type { FoeBrain } from '../foeBrain'
import { cellIndex, circleBlocked, has, HELD, lineClear, tileAt } from '../map'
import { TILE_INFO } from '../../world/tiles'
import { inStencil, type Stencil, type StencilShape } from '../stencils'
import { angleDiff, chance, clamp, dirAngle, dirVec, DIRS, pick, rndRange, toDir } from '../util'

const num = (e: Enemy, k: string, or = 0) => (e.ai[k] as number | undefined) ?? or
const go = (e: Enemy, mode: string, t: number) => { e.ai.mode = mode; e.ai.t = t }
const TAU = Math.PI * 2
/** `a` turned toward `to`, by `most` at most. */
function turn(a: number, to: number, most: number): number {
  const d = ((to - a + Math.PI) % TAU + TAU) % TAU - Math.PI
  return a + clamp(d, -most, most)
}
const toHero = (c: Ctx, e: Enemy) => Math.atan2(c.s.hero.y - e.y, c.s.hero.x - e.x)
const face = (e: Enemy, a: number) => { e.dir = toDir(Math.cos(a), Math.sin(a), e.dir) }
/** A small foe struck: does this blow hurt, whatever it was meant for (a stomp, a bomb, a pot, a boulder)? */
const blunt = (src: string) => src !== 'sword' && src !== 'spin' && src !== 'echo' && src !== 'disc' && src !== 'hook'

/**
 * A tell under way: 1 while it runs, 0 on the step it ends, -1 if something else ended it (a blow's reel and a stun take
 * the warning away, and what it warned of must not come without one).
 */
function telling(e: Enemy): 1 | 0 | -1 {
  if (e.ai.tell > 0) { e.ai.held = e.ai.tell; return 1 }
  const cut = num(e, 'held') > 0.06
  e.ai.held = 0
  return cut ? -1 : 0
}

/** Nobody about: a few steps, a stop, never far from home. */
function prowl(c: Ctx, e: Enemy, dt: number, speed: number, leash = 3.5) {
  const v = dirVec(e.dir)
  const away = Math.hypot(e.x - e.home.x, e.y - e.home.y)
  if (e.ai.pause) {
    if (e.ai.t > 0) return
    e.ai.pause = false
    e.ai.t = rndRange(c.s, 0.4, 1.1)
    e.dir = away > leash ? toDir(e.home.x - e.x, e.home.y - e.y, e.dir) : pick(c.s, DIRS)
    return
  }
  if (walk(c, e, v.x * speed, v.y * speed, dt) || e.ai.t <= 0) { e.ai.pause = true; e.ai.t = rndRange(c.s, 0.3, 1) }
}

// ---------------------------------------------------------------------------
// SILVERFISH: it lives on the dark side of a page. A swung blade is a light, and it runs from light; so a hero who
// swings at nothing never gets near one, and a hero who stands still has them come to him, one at a time.
// ---------------------------------------------------------------------------

const FISH = { sight: 6, ring: 2.7, light: 3.2, flee: 0.85, tell: 0.34, dart: 8.2, dartT: 0.42,
  /** On its back after a dart that hit nothing; and gone under the paper, when it is chased into a corner. */
  back: 1.05, under: 1.1 }

/** The hero is making light: a blade out, a charge that glows, the disc or a blast near it. */
function lit(c: Ctx, e: Enemy): boolean {
  const s = c.s
  const h = s.hero
  if ((h.swing || h.spin || h.charge > 0.3) && heroDist(c, e) < FISH.light) return true
  if (s.disc && Math.hypot(s.disc.x - e.x, s.disc.y - e.y) < 1.8) return true
  return s.map.blasts.some(b => Math.hypot(b.x - e.x, b.y - e.y) < 3.4)
}
const busy = (e: Enemy) => e.ai.mode === 'tell' || e.ai.mode === 'dart'

export const silverfish: FoeBrain = {
  step(c, e, dt) {
    const ai = e.ai
    const h = c.s.hero
    switch (ai.mode) {
      // It has made up its mind: no light turns it now.
      case 'tell':
        ai.a = turn(num(e, 'a'), toHero(c, e), ai.tell > 0.12 ? 9 * dt : 0)
        face(e, num(e, 'a'))
        switch (telling(e)) {
          case 0: go(e, 'dart', FISH.dartT); break
          case -1: go(e, 'spent', 0.4)
        }
        return
      case 'dart': {
        const a = num(e, 'a')
        if (walk(c, e, Math.cos(a) * FISH.dart, Math.sin(a) * FISH.dart, dt) || ai.t <= 0) go(e, 'spent', FISH.back)
        return
      }
      case 'spent':
        if (ai.t <= 0) go(e, 'prowl', rndRange(c.s, 0.7, 1.4))
        return
      case 'flee': {
        const away = toHero(c, e) + Math.PI + Math.sin(ai.t * 26 + e.home.x * 3) * 0.7
        face(e, away)
        const x = e.x
        const y = e.y
        walk(c, e, Math.cos(away) * 6.2, Math.sin(away) * 6.2, dt)
        // Nowhere left to run: under the paper, and out again behind whoever chased it.
        ai.stuck = Math.hypot(e.x - x, e.y - y) < 6.2 * dt * 0.45 ? num(e, 'stuck') + dt : 0
        if (num(e, 'stuck') > 0.12) { ai.stuck = 0; go(e, 'under', FISH.under); c.ev.push({ type: 'sound', name: 'fold' }); return }
        if (ai.t <= 0) go(e, 'prowl', rndRange(c.s, 0.5, 1))
        return
      }
      case 'under': {
        if (ai.t > 0) return
        const a = toHero(c, e)
        const room = cellIndex(c.info, e.x, e.y)
        const out = [3.4, 2.6].map(r => ({ x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r })).concat({ ...e.home })
          .find(p => cellIndex(c.info, p.x, p.y) === room && !circleBlocked(c.w, c.s.map, p.x, p.y, e.r))
        if (out) { e.x = out.x; e.y = out.y }
        go(e, 'prowl', 0.9)
        return
      }
    }
    if (!seesHero(c, e, FISH.sight)) { ai.mode = 'idle'; prowl(c, e, dt, 1.6); return }
    if (ai.mode === 'idle') go(e, 'prowl', rndRange(c.s, 0.4, 1))
    if (lit(c, e)) { ai.stuck = 0; go(e, 'flee', FISH.flee); c.ev.push({ type: 'sound', name: 'crumple' }); return }
    // Round him at arm's length and a half, toward his back.
    const from = Math.atan2(e.y - h.y, e.x - h.x)
    const back = dirAngle(h.dir) + Math.PI
    // (Each to its own side of it, so that three of them are three.)
    const at = turn(from, back + Math.sin(e.home.x * 5.3 + e.home.y * 2.7) * 1.2, 0.9)
    const x = h.x + Math.cos(at) * FISH.ring
    const y = h.y + Math.sin(at) * FISH.ring
    const d = Math.hypot(x - e.x, y - e.y)
    if (d > 0.25) {
      const v = 3.1 + (d > 2 ? 0.8 : 0)
      walk(c, e, ((x - e.x) / d) * v, ((y - e.y) / d) * v, dt)
      face(e, Math.atan2(y - e.y, x - e.x))
    } else face(e, toHero(c, e))
    // They take turns.
    if (ai.t <= 0 && heroDist(c, e) < FISH.ring + 0.6 && !c.s.map.enemies.some(o => o !== e && o.kind === 'silverfish' && !o.dead && busy(o) && Math.hypot(o.x - e.x, o.y - e.y) < 10)) {
      ai.mode = 'tell'
      ai.a = toHero(c, e)
      ai.tell = FISH.tell
    }
  },
  harmless: e => e.ai.mode !== 'dart',
  hit: (_c, e) => (e.ai.mode === 'under' ? false : null),
}

// ---------------------------------------------------------------------------
// CRANE: a sheet on the forest floor. Flat it is only paper, and a blade goes over it. It unfolds under somebody who
// comes near, crosses him once in a straight line, and has to fold itself down again where it lands.
// ---------------------------------------------------------------------------

const CRANE = { near: 3.3, tell: 0.6, speed: 9.5, past: 3, land: 1.05, rest: 1.1, w: 0.8 }

export const crane: FoeBrain = {
  step(c, e, dt) {
    const ai = e.ai
    switch (ai.mode) {
      case 'unfold':
        // It follows him until the wings are up; then the crease is made.
        if (ai.tell > 0.24) aimCrane(c, e)
        switch (telling(e)) {
          case 0: go(e, 'swoop', 1.2); c.ev.push({ type: 'sound', name: 'fold' }); break
          case -1: go(e, 'land', CRANE.land)
        }
        return
      case 'swoop': {
        const x1 = num(e, 'x1')
        const y1 = num(e, 'y1')
        const d = Math.hypot(x1 - e.x, y1 - e.y)
        const v = CRANE.speed
        if (d < v * dt * 1.5 || walk(c, e, ((x1 - e.x) / d) * v, ((y1 - e.y) / d) * v, dt) || ai.t <= 0) go(e, 'land', CRANE.land)
        return
      }
      case 'land':
        if (ai.t <= 0) { go(e, 'flat', CRANE.rest); c.ev.push({ type: 'sound', name: 'fold' }) }
        return
      default:
        ai.mode = 'flat'
        if (ai.t <= 0 && seesHero(c, e, CRANE.near)) {
          go(e, 'unfold', CRANE.tell)
          ai.tell = CRANE.tell
          aimCrane(c, e)
          c.ev.push({ type: 'sound', name: 'crumple' })
        }
    }
  },
  low: e => (e.ai.mode ?? 'flat') === 'flat',
  harmless: e => e.ai.mode !== 'swoop',
  hit(_c, e, b) {
    if (e.ai.mode === 'flat' || e.ai.mode === 'idle') {
      if (!blunt(b.src)) return false
      return b.strike(e.hp)
    }
    // Cut out of the air: nothing holds a paper bird up but its folds.
    if (e.ai.mode === 'swoop' && b.src !== 'hook') return b.strike(e.hp)
    if (b.src === 'disc' || b.src === 'hook') return null
    return b.strike()
  },
  stencils(e) {
    if (e.ai.mode !== 'unfold') return []
    const x1 = num(e, 'x1')
    const y1 = num(e, 'y1')
    return [{ t: 'lane', x0: e.x, y0: e.y, x1, y1, a: Math.atan2(y1 - e.y, x1 - e.x), w: CRANE.w, cap: 0.3, k: 1 - e.ai.tell / CRANE.tell }]
  },
}
function aimCrane(c: Ctx, e: Enemy) {
  const a = toHero(c, e)
  const end = lineEnd(c, e, Math.cos(a), Math.sin(a), heroDist(c, e) + CRANE.past)
  // It comes down where a blade can come: short of a gap or water, on the last floor before it.
  let far = Math.hypot(end.x - e.x, end.y - e.y)
  const dry = (d: number) => { const t = TILE_INFO[tileAt(c.s.map, Math.floor(e.x + Math.cos(a) * d), Math.floor(e.y + Math.sin(a) * d))]; return !t.pit && !t.solid }
  while (far > 0.6 && !(dry(far) && dry(far + 0.35))) far -= 0.25
  e.ai.x1 = e.x + Math.cos(a) * far
  e.ai.y1 = e.y + Math.sin(a) * far
  face(e, a)
}

// ---------------------------------------------------------------------------
// TAPEWORM: a length of the tape road that got up. It surfaces near a walker, runs past him in a wave and goes under.
// Its body is tape: a blade does nothing to it and it burns to touch. All of its life is in the head that leads.
// ---------------------------------------------------------------------------

export const WORM = {
  sight: 5.5, leash: 6, under: 1.1, tell: 0.65, speed: 4.1, amp: 0.95, wave: 3.3, run: 6.6, end: 0.85, dive: 0.3,
  /** The body: so many links, so far apart along the way it came. */
  links: 9, gap: 0.4, linkR: 0.26,
}
/** Where the head was, `i` links back (the picture and the harm read the same). `[x, y]`, null: still under the floor. */
export function wormLink(e: Enemy, i: number): [number, number] | null {
  const trail = e.mind?.trail as number[] | undefined
  const k = Math.round(i * 4)
  return trail && k * 2 + 1 < trail.length ? [trail[k * 2]!, trail[k * 2 + 1]!] : null
}
const TRAIL_STEP = WORM.gap / 4

export const tapeworm: FoeBrain = {
  step(c, e, dt) {
    const ai = e.ai
    const h = c.s.hero
    const trail = ((e.mind ??= {}).trail ??= []) as number[]
    const body = () => {
      if (h.act === 'dead') return
      for (let i = 1; i <= WORM.links; i++) {
        const p = wormLink(e, i)
        if (p && Math.hypot(h.x - p[0], h.y - p[1]) < WORM.linkR + HERO_R - 0.08) { hurtHero(c, 1, p[0], p[1], false, true); return }
      }
    }
    /** The body follows the head down the hole it came by. */
    const reel = () => { trail.length = Math.max(0, trail.length - 2) }
    switch (ai.mode) {
      case 'rise':
        if (ai.tell > 0) return
        go(e, 'run', 3)
        ai.u = 0
        ai.px = 0
        trail.length = 0
        c.ev.push({ type: 'sound', name: 'tapeRun' })
        if (inStencil(hole(e), h.x, h.y)) hurtHero(c, 1, e.x, e.y, false, true)
        return
      case 'run': {
        const a = num(e, 'a')
        const u = num(e, 'u') + WORM.speed * dt
        const off = Math.sin((u / WORM.wave) * TAU) * WORM.amp * num(e, 'side', 1)
        const x = num(e, 'x0') + Math.cos(a) * u - Math.sin(a) * off
        const y = num(e, 'y0') + Math.sin(a) * u + Math.cos(a) * off
        ai.u = u
        const ox = e.x
        const oy = e.y
        // (Shoved off its line by a blow, it is back on it within a moment: the pull is no faster than twice its run.)
        const dx = x - e.x
        const dy = y - e.y
        const d = Math.hypot(dx, dy) || 1e-6
        const v = Math.min(d / dt, WORM.speed * 2.2)
        walk(c, e, (dx / d) * v, (dy / d) * v, dt)
        // (It rubs along a trunk; only one it cannot get past ends its run.)
        ai.jam = d > 0.7 ? num(e, 'jam') + dt : 0
        ai.head = Math.atan2(e.y - oy, e.x - ox)
        face(e, num(e, 'head'))
        lay(e, trail)
        body()
        if (num(e, 'jam') > 0.12 || u >= WORM.run) { ai.jam = 0; go(e, 'end', WORM.end) }
        return
      }
      // The end of the tape: the head stands up and looks about, and the rest of it runs in behind.
      case 'end':
        ai.reel = num(e, 'reel') + dt
        while (num(e, 'reel') > TRAIL_STEP / 7) { ai.reel = num(e, 'reel') - TRAIL_STEP / 7; reel() }
        body()
        if (ai.t <= 0) { go(e, 'dive', WORM.dive); trail.length = 0 }
        return
      case 'dive':
        if (ai.t <= 0) go(e, 'under', WORM.under)
        return
      default: {
        if (ai.mode !== 'under') { go(e, 'under', rndRange(c.s, 0.2, 0.7)); trail.length = 0 }
        if (ai.t > 0 || c.s.demo || h.act === 'dead' || heroDist(c, e) > 9) return
        if (Math.hypot(h.x - e.home.x, h.y - e.home.y) > WORM.leash + WORM.sight) return
        const at = surface(c, e)
        if (!at) { ai.t = 0.4; return }
        e.x = at.x
        e.y = at.y
        go(e, 'rise', WORM.tell)
        ai.tell = WORM.tell
        ai.a = toHero(c, e)
        ai.side = chance(c.s, 0.5) ? 1 : -1
        ai.x0 = e.x
        ai.y0 = e.y
        c.ev.push({ type: 'sound', name: 'static' })
      }
    }
  },
  low: e => (e.ai.mode ?? 'under') === 'under',
  harmless: e => e.ai.mode !== 'run',
  hit(_c, e, b) {
    if (e.ai.mode !== 'run' && e.ai.mode !== 'end') return false
    if (b.src === 'disc' || b.src === 'hook') return null
    return b.strike()
  },
  stencils(e) {
    if (e.ai.mode !== 'rise') return []
    const a = num(e, 'a')
    const k = 1 - e.ai.tell / WORM.tell
    // The hole it comes up by, and the way it will run.
    return [{ ...hole(e), k }, { t: 'strip', x0: e.x + Math.cos(a) * 0.9, y0: e.y + Math.sin(a) * 0.9, ux: Math.cos(a), uy: Math.sin(a), len: 2.2, w: 0.3, k: k * 0.5 }]
  },
}
const hole = (e: Enemy): StencilShape => ({ t: 'ring', x: e.x, y: e.y, r: 0.8 })
/** The head's way, a point every quarter of a link, newest first. */
function lay(e: Enemy, trail: number[]) {
  const most = (WORM.links + 1) * 4 * 2
  if (trail.length < 2) { trail.unshift(e.x, e.y); return }
  let d = Math.hypot(e.x - trail[0]!, e.y - trail[1]!)
  for (let n = 0; d >= TRAIL_STEP && n < 8; n++) {
    const k = TRAIL_STEP / d
    trail.unshift(trail[0]! + (e.x - trail[0]!) * k, trail[1]! + (e.y - trail[1]!) * k)
    d = Math.hypot(e.x - trail[0]!, e.y - trail[1]!)
  }
  if (trail.length > most) trail.length = most
}
/** Where it comes up: on the road it is made of if there is road near him, 2.4 to 4.2 tiles off, with room to run. */
function surface(c: Ctx, e: Enemy): { x: number; y: number } | null {
  const h = c.s.hero
  const found: Array<{ x: number; y: number; tape: boolean }> = []
  for (let ty = Math.floor(h.y - 4); ty <= h.y + 4; ty++) {
    for (let tx = Math.floor(h.x - 4); tx <= h.x + 4; tx++) {
      const x = tx + 0.5
      const y = ty + 0.5
      const d = Math.hypot(x - h.x, y - h.y)
      if (d < 2.4 || d > 4.2 || Math.hypot(x - e.home.x, y - e.home.y) > WORM.leash) continue
      if (circleBlocked(c.w, c.s.map, x, y, e.r, 'enemy') || !lineClear(c.w, c.s.map, x, y, h.x, h.y)) continue
      found.push({ x, y, tape: tileAt(c.s.map, tx, ty) === ',' })
    }
  }
  const road = found.filter(p => p.tape)
  const from = road.length ? road : found
  // Of a handful, the one with the longest way through him.
  let best: { x: number; y: number } | null = null
  let far = -1
  for (let i = 0; i < 7 && from.length; i++) {
    const p = pick(c.s, from)
    const d = Math.hypot(h.x - p.x, h.y - p.y)
    const end = lineEnd(c, { ...e, x: p.x, y: p.y }, (h.x - p.x) / d, (h.y - p.y) / d, WORM.run)
    const len = Math.hypot(end.x - p.x, end.y - p.y)
    if (len > far + 0.3) { far = len; best = p }
  }
  return best
}

// ---------------------------------------------------------------------------
// HISS: what is on the tape where nobody spoke. Only Side B has it. A blade from the front goes through the noise; the
// one solid thing is the light it carries behind it. It keeps its face to the hero, and it stands still while he is on
// Side A: turn the tape, walk round it, turn it back. Or let it reach for him, and cut what it reached with.
// ---------------------------------------------------------------------------

export const HISS = { sight: 6.5, speed: 1.5, turn: 2.7, near: 1.75, tell: 0.62, reach: 2, arc: 1.9, spent: 0.85, wake: 0.55, back: 1.15 }

/** The blow comes from behind it. */
const behind = (e: Enemy, x: number, y: number) => angleDiff(Math.atan2(y - e.y, x - e.x), num(e, 'a')) > Math.PI - HISS.back

export const hiss: FoeBrain = {
  /** On Side B only: on Side A nothing of it can be touched, and it stands where it was. */
  gone: s => s.view !== 'iso',
  step(c, e, dt) {
    const ai = e.ai
    const now = c.s.elapsed
    if (ai.a === undefined) ai.a = dirAngle(e.dir)
    // The tape has just been turned to it: a moment to find where he went.
    if (now - num(e, 'seen', -9) > 0.12) { go(e, 'wake', HISS.wake); ai.tell = 0 }
    ai.seen = now
    switch (ai.mode) {
      case 'wake':
        if (ai.t <= 0) go(e, 'drift', 0.3)
        return
      case 'tell':
        switch (telling(e)) {
          case 1: return
          case -1: go(e, 'spent', HISS.spent); return
        }
        c.ev.push({ type: 'sound', name: 'static' })
        if (inStencil(grasp(e), c.s.hero.x, c.s.hero.y) && lineClear(c.w, c.s.map, e.x, e.y, c.s.hero.x, c.s.hero.y)) hurtHero(c, 1, e.x, e.y, false, true)
        go(e, 'spent', HISS.spent)
        return
      case 'spent':
        if (ai.t <= 0) go(e, 'drift', 0.8)
        return
    }
    ai.mode = 'drift'
    if (!seesHero(c, e, HISS.sight)) { prowl(c, e, dt, 0.9); ai.a = turn(num(e, 'a'), dirAngle(e.dir), 2 * dt); return }
    const to = toHero(c, e)
    ai.a = turn(num(e, 'a'), to, HISS.turn * dt)
    face(e, num(e, 'a'))
    const d = heroDist(c, e)
    if (d > 1.2) walk(c, e, Math.cos(num(e, 'a')) * HISS.speed, Math.sin(num(e, 'a')) * HISS.speed, dt)
    if (ai.t <= 0 && d < HISS.near && angleDiff(num(e, 'a'), to) < 0.5) { ai.mode = 'tell'; ai.tell = HISS.tell }
  },
  harmless: () => true,
  hit(c, e, b) {
    if (e.ai.mode === 'spent' || e.stun > 0) return b.src === 'disc' || b.src === 'hook' ? null : b.strike()
    // From behind there is something to hit, and it is all there is of it.
    if (behind(e, b.fromX, b.fromY)) return b.src === 'disc' || b.src === 'hook' ? null : b.strike(e.hp)
    if (blunt(b.src) && b.src !== 'pot' && b.src !== 'shot' && b.src !== 'spit') return b.strike()
    if (num(e, 'fizz', -9) < c.s.elapsed - 0.3) { e.ai.fizz = c.s.elapsed; c.ev.push({ type: 'sound', name: 'static' }) }
    return false
  },
  stencils: e => (e.ai.mode === 'tell' ? [{ ...grasp(e), k: 1 - e.ai.tell / HISS.tell }] : []),
}
const grasp = (e: Enemy): StencilShape => ({ t: 'arc', x: e.x, y: e.y, r: HISS.reach, a: num(e, 'a'), arc: HISS.arc })

// ---------------------------------------------------------------------------
// PAPER GUARD: a soldier one sheet thick. Edge-on there is nothing of him to hit, and he keeps his edge to the hero. To
// thrust he has to turn his face, and a face can be cut. A post of them wakes man by man and strikes one at a time; the
// last man of a post stands to attention once more, and then fights like the hundred he was.
// ---------------------------------------------------------------------------

export const GUARD = {
  wake: 3.8, sight: 7, leash: 7.5, speed: 2.3, turn: 4.6, near: 2.15, hold: 3.1,
  tell: 0.55, reach: 2.5, w: 0.85, thrust: 0.16, open: 0.95, flip: 0.18,
  /** Edge-on, a blow within this of his edge finds nothing. */
  thin: 0.72,
  post: 6, salute: 1.1, last: { speed: 3, tell: 0.42, again: 0.38, open: 0.85 },
}
const mates = (c: Ctx, e: Enemy) => c.s.map.enemies.filter(o => o !== e && o.kind === 'paperguard' && o.cell === e.cell && Math.hypot(o.home.x - e.home.x, o.home.y - e.home.y) < GUARD.post)
/** He shows his face: he can be cut. */
export const guardFaces = (e: Enemy) => e.ai.mode !== 'edge' && e.ai.mode !== 'turn'
const pike = (e: Enemy): StencilShape => { const a = num(e, 'a'); return { t: 'strip', x0: e.x, y0: e.y, ux: Math.cos(a), uy: Math.sin(a), len: GUARD.reach, w: GUARD.w } }

export const paperguard: FoeBrain = {
  step(c, e, dt) {
    const ai = e.ai
    // What he and his mates are posted round is sealed, once by each of them (`chestHeld`).
    if (ai.seal === undefined) {
      const ch = c.info.chestList.find(q => q.held === 'paperguard' && Math.hypot(e.home.x - q.x - 0.5, e.home.y - q.y - 0.5) < HELD)
      const all = [e, ...mates(c, e)].sort((a, b) => a.home.x - b.home.x)
      Object.assign(ai, ch ? { seal: `chest:${ch.id}`, sealX: ch.x + 0.5, sealY: ch.y + 0.5, sealN: all.indexOf(e) } : { seal: '' })
    }
    const h = c.s.hero
    const last = !!ai.last
    const G = last ? { ...GUARD, ...GUARD.last } : { ...GUARD, again: 0 }
    const to = toHero(c, e)
    const d = heroDist(c, e)
    /** His edge to the hero again. */
    const fold = () => { go(e, 'edge', last ? 0.35 : 0.7); ai.edge = to; c.ev.push({ type: 'sound', name: 'fold' }) }
    // The last one at a post that was more: he remembers what he is.
    if (!last && num(e, 'group') > 1 && (ai.mode === 'edge' || ai.mode === 'open' || ai.mode === 'turn') && !mates(c, e).some(o => !o.dead)) {
      ai.last = true
      ai.a = to
      e.hp = e.maxHp
      go(e, 'salute', GUARD.salute)
      c.ev.push({ type: 'sound', name: 'blades' })
      return
    }
    switch (ai.mode) {
      // At his post, at attention, face to the wood.
      case 'post':
      case 'idle': {
        ai.mode = 'post'
        if (c.s.demo || h.act === 'dead') return
        const all = [e, ...mates(c, e)].filter(o => !o.dead)
        const seen = all.some(o => (o.ai.mode !== 'post' && o.ai.mode !== 'idle') || seesHero(c, o, GUARD.wake))
        if (!seen) { ai.wait = 0; return }
        // One after the other, the nearest first.
        const turnOf = all.filter(o => o !== e && Math.hypot(o.x - h.x, o.y - h.y) < d).length
        ai.wait = num(e, 'wait') + dt
        if (num(e, 'wait') > 0.12 + turnOf * 0.38) { ai.group = all.length; fold(); ai.t = 0.5 + turnOf * 0.4 }
        return
      }
      case 'edge': {
        ai.edge = turn(num(e, 'edge'), to, GUARD.turn * dt)
        const others = mates(c, e).filter(o => !o.dead)
        if (h.act === 'dead' || Math.hypot(e.x - e.home.x, e.y - e.home.y) > GUARD.leash || !seesHero(c, e, GUARD.sight + 1.5)) {
          // Back to the post. Orders are orders.
          const hd = Math.hypot(e.home.x - e.x, e.home.y - e.y)
          ai.home = num(e, 'home') + dt
          if (hd < 0.2 || num(e, 'home') > 5) { if (hd < 1.2) { e.x = e.home.x; e.y = e.home.y } ai.home = 0; ai.wait = 0; go(e, 'post', 0) } else walk(c, e, ((e.home.x - e.x) / hd) * 2, ((e.home.y - e.y) / hd) * 2, dt)
          return
        }
        ai.home = 0
        const turnTaken = others.some(o => o.ai.mode === 'turn' || o.ai.mode === 'tell' || o.ai.mode === 'thrust')
        const want = turnTaken || ai.t > 0.3 ? GUARD.hold : GUARD.near - 0.25
        // Closing in, or holding off at a pike's length and round to a side.
        const side = Math.sin(e.home.x * 2.1 + e.home.y) > 0 ? 1 : -1
        const r = d > want + 0.15 ? 1 : d < want - 0.35 ? -0.8 : 0
        const t = turnTaken ? 0.75 * side : r === 0 ? 0.4 * side : 0.15 * side
        const vx = Math.cos(to) * r - Math.sin(to) * t
        const vy = Math.sin(to) * r + Math.cos(to) * t
        walk(c, e, vx * G.speed, vy * G.speed, dt)
        if (ai.t <= 0 && !turnTaken && d < GUARD.near && lineClear(c.w, c.s.map, e.x, e.y, h.x, h.y)) go(e, 'turn', GUARD.flip)
        return
      }
      // Coming round: thin yet.
      case 'turn':
        if (ai.t <= 0) { ai.mode = 'tell'; ai.tell = G.tell; ai.a = to; ai.twice = last }
        return
      case 'tell':
        if (ai.tell > 0.2) { ai.a = turn(num(e, 'a'), to, 5 * dt); face(e, num(e, 'a')) }
        switch (telling(e)) {
          case 1: return
          case -1: go(e, 'open', G.open * 0.7); return
        }
        go(e, 'thrust', GUARD.thrust)
        c.ev.push({ type: 'sound', name: 'blades' })
        return
      case 'thrust':
        if (inStencil(pike(e), h.x, h.y) && lineClear(c.w, c.s.map, e.x, e.y, h.x, h.y)) hurtHero(c, 2, e.x, e.y, false, true)
        if (ai.t > 0) return
        // The last man has a second one in him.
        if (ai.twice) { ai.twice = false; ai.mode = 'tell'; ai.tell = GUARD.last.again; ai.a = to; face(e, to); return }
        go(e, 'open', G.open)
        return
      case 'open':
        if (ai.t <= 0) fold()
        return
      case 'salute':
        if (ai.t <= 0) fold()
    }
  },
  harmless: () => true,
  fell(c, e) {
    if (!e.ai.seal || has(c.s, e.ai.seal as string)) return
    c.ev.push({ type: 'sound', name: 'crumple' })
    if (!mates(c, e).some(o => !o.dead)) c.ev.push({ type: 'secret' })
  },
  hit(c, e, b) {
    const m = e.ai.mode
    // Saluting, he holds the pike across him. It would be rude, and it does not work.
    if (m === 'salute') return b.clank()
    if (m === 'edge' || m === 'turn') {
      const off = angleDiff(Math.atan2(b.fromY - e.y, b.fromX - e.x), num(e, 'edge'))
      const thin = Math.min(off, Math.PI - off) < GUARD.thin
      if (thin && b.src !== 'bomb' && b.src !== 'boulder' && b.src !== 'stomp') {
        if (num(e, 'miss', -9) < c.s.elapsed - 0.25) { e.ai.miss = c.s.elapsed; c.ev.push({ type: 'sound', name: 'fold' }) }
        return false
      }
      e.ai.a = Math.atan2(b.fromY - e.y, b.fromX - e.x)
      go(e, 'open', 0.7)
    }
    if (m === 'post' || m === 'idle') { e.ai.group = 1 + mates(c, e).filter(o => !o.dead).length; go(e, 'open', 0.7); e.ai.a = Math.atan2(b.fromY - e.y, b.fromX - e.x) }
    return b.src === 'disc' || b.src === 'hook' ? null : b.strike()
  },
  stencils: e => (e.ai.mode === 'tell' ? [{ ...pike(e), k: 1 - e.ai.tell / (e.ai.last ? GUARD.last.tell : GUARD.tell) } as Stencil] : []),
}
