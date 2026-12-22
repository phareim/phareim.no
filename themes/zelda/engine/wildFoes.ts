/**
 * The wild monsters past the first nine (`EnemyKind`): the shore's, the graves', the Wildwood's and the labs'.
 *
 * Each has its own compact state machine in `e.ai`, readable tells (floor stencils where a blow has a shape), and fair
 * counterplay (`wildFoeRule` for armour, phasing and shocks).
 */
import type { Enemy, EnemyKind } from '../types'
import { roomed } from '../types'
import type { Ctx, HitSource } from './combat'
import { hurtHero } from './combat'
import { heroDist, lineEnd, seesHero, shoot, walk } from './enemies'
import { cellRect, circleBlocked } from './map'
import { inStencil, type Stencil } from './stencils'
import { chance, clamp, DIRS, dirVec, opposite, pick, rnd, rndRange, toDir } from './util'

/** The kinds this file answers for. */
export const WILD_KINDS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['crab', 'wisp', 'wraith', 'boar', 'toad', 'glitch', 'coil', 'floater'])

/** True when contact with `e` should NOT deal touch damage (phased, dazed). */
export function wildFoeHarmless(e: Enemy): boolean {
  const m = e.ai.mode
  switch (e.kind) {
    case 'wraith': return m === 'phase'
    case 'boar': return m === 'dazed'
    default: return false
  }
}

/**
 * Armour, phase and flip rules checked by `combat.ts` `hitEnemy` before dealing damage.
 * Returns:
 * - `'ignore'`: blow passes cleanly through (a phased wraith) — no clank, no damage.
 * - `'clank'`: armour turns the blow aside with a metallic clank.
 * - `'shock'`: electric frontal barrier shocks the hero on light melee.
 * - `'flip'`: flips/flushes the foe open and stunned.
 * - `'allow'`: normal damage proceeds.
 */
export function wildFoeRule(
  e: Enemy,
  src: HitSource,
  fromX: number,
  fromY: number,
  heavy = false,
): 'ignore' | 'clank' | 'shock' | 'flip' | 'allow' {
  const ai = e.ai
  const stunTool = src === 'disc' || src === 'hook'
  const v = dirVec(e.dir)
  const inFront = (fromX - e.x) * v.x + (fromY - e.y) * v.y > 0.15

  switch (e.kind) {
    case 'wraith':
      if (ai.mode === 'phase') {
        if (src === 'bomb') {
          ai.mode = 'solid'; ai.t = 1.6; ai.tell = 0; e.stun = 0.8
          return 'allow'
        }
        return 'ignore'
      }
      return 'allow'

    case 'crab':
      if (e.stun <= 0 && src === 'sword' && !heavy && inFront) return 'clank'
      return 'allow'

    case 'coil':
      if (e.stun > 0) return 'allow'
      if (stunTool) { e.stun = 1.4; ai.tell = 0; return 'flip' }
      if (src === 'sword' && !heavy && inFront) return 'shock'
      return 'allow'

    default:
      return 'allow'
  }
}

/** Floor warning stencils (`stencils.ts`). */
export function wildFoeStencils(e: Enemy): Stencil[] {
  const ai = e.ai
  if (e.dead || e.stun > 0 || ai.tell <= 0) return []
  const run = (whole: number) => clamp(1 - ai.tell / whole, 0, 1)
  switch (e.kind) {
    case 'boar':
      if (ai.mode === 'tell' && typeof ai.lx === 'number') {
        const a = Math.atan2((ai.ly as number) - e.y, (ai.lx as number) - e.x)
        return [{ t: 'lane', x0: e.x, y0: e.y, x1: ai.lx as number, y1: ai.ly as number, a, w: 1.05, cap: e.r, k: run(0.65) }]
      }
      return []
    case 'toad':
      if (ai.mode === 'tell' && typeof ai.lx === 'number') {
        const dx = (ai.lx as number) - e.x
        const dy = (ai.ly as number) - e.y
        const d = Math.hypot(dx, dy) || 1
        return [{ t: 'strip', x0: e.x, y0: e.y, ux: dx / d, uy: dy / d, len: d, w: 0.72, k: run(0.55) }]
      }
      return []
    case 'crab':
      if (ai.mode === 'tell' && typeof ai.a === 'number') {
        return [{ t: 'arc', x: e.x, y: e.y, r: 1.55, a: ai.a as number, arc: Math.PI * 0.75, k: run(0.5) }]
      }
      return []
    case 'floater':
      if (ai.mode === 'tell') return [{ t: 'ring', x: e.x, y: e.y, r: 1.45, k: run(0.6) }]
      return []
    default:
      return []
  }
}

/** Helper: fire a stencil ring/arc/strip damage check through `hurtHero`. */
function strikeStencil(c: Ctx, e: Enemy, shape: Stencil, dmg: number, shock = false) {
  const h = c.s.hero
  if (inStencil(shape, h.x, h.y)) {
    hurtHero(c, dmg, e.x, e.y, shock, true)
  }
}

/** Step one of the wild brains; returns true when handled. */
export function stepWildFoe(c: Ctx, e: Enemy, dt: number): boolean {
  switch (e.kind) {
    case 'crab': crab(c, e, dt); return true
    case 'wisp': wisp(c, e, dt); return true
    case 'wraith': wraith(c, e, dt); return true
    case 'boar': boar(c, e, dt); return true
    case 'toad': toad(c, e, dt); return true
    case 'glitch': glitch(c, e, dt); return true
    case 'coil': coil(c, e, dt); return true
    case 'floater': floater(c, e, dt); return true
    default: return false
  }
}

// ---------------------------------------------------------------------------
// 18 brand-new wild species
// ---------------------------------------------------------------------------

/** NEON CRAB: scuttles sideways keeping armored shell toward hero, telegraphs a claw pinch arc. */
function crab(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      strikeStencil(c, e, { t: 'arc', x: e.x, y: e.y, r: 1.55, a: ai.a as number, arc: Math.PI * 0.75, k: 1 }, 2)
      c.ev.push({ type: 'clank', x: e.x, y: e.y })
      ai.mode = 'rest'; ai.t = 0.6
    }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) { ai.mode = 'scuttle'; ai.t = 0.9 } return }
  const d = heroDist(c, e)
  if (seesHero(c, e, 7)) {
    const a = Math.atan2(h.y - e.y, h.x - e.x)
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (d < 1.55 && ai.t <= 0.3) {
      ai.mode = 'tell'; ai.a = a; ai.t = 0.5; ai.tell = 0.5
      return
    }
    // Sideways crab strafe slightly closing in.
    const side = (ai.side as number | undefined) ?? (chance(c.s, 0.5) ? 1 : -1)
    ai.side = side
    const sa = a + side * (Math.PI * 0.42)
    if (walk(c, e, Math.cos(sa) * 2.5, Math.sin(sa) * 2.5, dt) || ai.t <= 0) {
      ai.side = -side
      ai.t = rndRange(c.s, 0.7, 1.4)
    }
    return
  }
  if (ai.t <= 0) { e.dir = pick(c.s, DIRS); ai.t = rndRange(c.s, 0.8, 1.6) }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.6, v.y * 1.6, dt)) e.dir = opposite(e.dir)
}

/** GLOOM WISP: floats smoothly, glows bright (`tell`), fires twin split reflectable sparks. */
function wisp(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  ai.ph = ((ai.ph as number) ?? 0) + dt * 3.2
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      for (const off of [-0.24, 0.24]) shoot(c, e, 'pellet', Math.cos(a + off) * 5.6, Math.sin(a + off) * 5.6)
      ai.mode = 'drift'; ai.t = rndRange(c.s, 1.4, 2.2)
    }
    return
  }
  const d = heroDist(c, e) || 1
  let vx = Math.cos(ai.ph as number) * 1.5
  let vy = Math.sin((ai.ph as number) * 1.3) * 1.5
  if (seesHero(c, e, 8.5)) {
    const pull = d > 4.2 ? 1.4 : d < 2.2 ? -1.4 : 0
    vx += ((h.x - e.x) / d) * pull
    vy += ((h.y - e.y) / d) * pull
    if (ai.t <= 0 && d < 7.5) {
      e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
      ai.mode = 'tell'; ai.t = 0.55; ai.tell = 0.55
      return
    }
  }
  walk(c, e, vx, vy, dt)
  if (ai.t <= 0) ai.t = rndRange(c.s, 0.9, 1.6)
}

/** HOLLOW WRAITH: phases untouchable across obstacles, materializes with pink tell and lunges. */
function wraith(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      ai.vx = Math.cos(a) * 7.8; ai.vy = Math.sin(a) * 7.8
      ai.mode = 'lunge'; ai.t = 0.34
    }
    return
  }
  if (ai.mode === 'lunge') {
    walk(c, e, ai.vx as number, ai.vy as number, dt, true)
    if (ai.t <= 0) { ai.mode = 'solid'; ai.t = 1.1 }
    return
  }
  if (ai.mode === 'solid') {
    const d = heroDist(c, e) || 1
    if (seesHero(c, e, 8)) walk(c, e, ((h.x - e.x) / d) * 1.4, ((h.y - e.y) / d) * 1.4, dt)
    if (ai.t <= 0) { ai.mode = 'phase'; ai.t = rndRange(c.s, 1.2, 1.9) }
    return
  }
  // phase: drift toward hero while untouchable
  ai.mode = 'phase'
  const d = heroDist(c, e) || 1
  if (d < 9.5) {
    walk(c, e, ((h.x - e.x) / d) * 2.8, ((h.y - e.y) / d) * 2.8, dt, true)
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
  }
  if (ai.t <= 0 && d < 4.8) {
    ai.mode = 'tell'; ai.t = 0.45; ai.tell = 0.45
  } else if (ai.t <= 0) {
    ai.t = 0.8
  }
}

/** BRIAR BOAR: paws ground (stencilled charge lane), charges headlong and bonks dazed into walls/trees! */
function boar(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'dazed') {
    if (ai.t <= 0) { ai.mode = 'patrol'; ai.t = 0.9 }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) { ai.mode = 'charge'; ai.t = 0.85 }
    return
  }
  if (ai.mode === 'charge') {
    const a = (ai.a as number) ?? 0
    const hit = walk(c, e, Math.cos(a) * 9.2, Math.sin(a) * 9.2, dt, true)
    if (hit) {
      ai.mode = 'dazed'; ai.t = 1.6; e.stun = 0.9
      c.ev.push({ type: 'clank', x: e.x, y: e.y })
      return
    }
    if (ai.t <= 0) { ai.mode = 'patrol'; ai.t = 1.0 }
    return
  }
  const d = heroDist(c, e)
  if (seesHero(c, e, 7) && d < 6.2 && ai.t <= 0) {
    const a = Math.atan2(h.y - e.y, h.x - e.x)
    const end = lineEnd(c, e, Math.cos(a), Math.sin(a), 6.5)
    e.dir = toDir(Math.cos(a), Math.sin(a), e.dir)
    ai.a = a; ai.lx = end.x; ai.ly = end.y
    ai.mode = 'tell'; ai.t = 0.65; ai.tell = 0.65
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.8, v.y * 1.8, dt) || ai.t <= 0) {
    e.dir = pick(c.s, DIRS)
    ai.t = rndRange(c.s, 0.9, 1.8)
  }
}

/** MIRE TOAD: heavy hop + stencilled straight tongue-snap lane! */
function toad(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const dx = (ai.lx as number) - e.x
      const dy = (ai.ly as number) - e.y
      const d = Math.hypot(dx, dy) || 1
      strikeStencil(c, e, { t: 'strip', x0: e.x, y0: e.y, ux: dx / d, uy: dy / d, len: d, w: 0.72, k: 1 }, 2)
      c.ev.push({ type: 'hookHit', x: ai.lx as number, y: ai.ly as number })
      ai.mode = 'rest'; ai.t = 0.75
    }
    return
  }
  if (ai.mode === 'hop') {
    walk(c, e, ai.vx as number, ai.vy as number, dt)
    if (ai.t <= 0) { ai.mode = 'rest'; ai.t = rndRange(c.s, 0.5, 0.9) }
    return
  }
  if (ai.t > 0) return
  const d = heroDist(c, e)
  if (seesHero(c, e, 5.2) && d > 1.2 && d < 4.8 && chance(c.s, 0.62)) {
    const a = Math.atan2(h.y - e.y, h.x - e.x)
    const end = lineEnd(c, e, Math.cos(a), Math.sin(a), Math.min(4.5, d + 0.7))
    e.dir = toDir(Math.cos(a), Math.sin(a), e.dir)
    ai.lx = end.x; ai.ly = end.y
    ai.mode = 'tell'; ai.t = 0.55; ai.tell = 0.55
    return
  }
  const a = seesHero(c, e, 7) ? Math.atan2(h.y - e.y, h.x - e.x) + rndRange(c.s, -0.5, 0.5) : rnd(c.s) * Math.PI * 2
  e.dir = toDir(Math.cos(a), Math.sin(a), e.dir)
  ai.vx = Math.cos(a) * 3.8; ai.vy = Math.sin(a) * 3.8
  ai.mode = 'hop'; ai.t = 0.36
}

/** STATIC GLITCH: flickers and blinks to a safe spot near the hero, warns briefly, then darts! */
function glitch(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'blink') {
    if (ai.t <= 0) {
      // Find a clear tile ~2.4 tiles from hero inside the same room.
      const z = cellRect(c.info, e.cell)
      const bounded = roomed(c.info.def.kind)
      for (let tries = 0; tries < 8; tries++) {
        const a = rnd(c.s) * Math.PI * 2
        const nx = h.x + Math.cos(a) * 2.5
        const ny = h.y + Math.sin(a) * 2.5
        if (bounded && (nx < z.x + 1.5 || nx > z.x + z.w - 1.5 || ny < z.y + 1.5 || ny > z.y + z.h - 1.5)) continue
        if (!circleBlocked(c.w, c.s.map, nx, ny, e.r)) { e.x = nx; e.y = ny; break }
      }
      e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
      ai.mode = 'tell'; ai.t = 0.45; ai.tell = 0.45
    }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      ai.vx = Math.cos(a) * 7.5; ai.vy = Math.sin(a) * 7.5
      ai.mode = 'dart'; ai.t = 0.32
    }
    return
  }
  if (ai.mode === 'dart') {
    if (walk(c, e, ai.vx as number, ai.vy as number, dt, true) || ai.t <= 0) { ai.mode = 'idle'; ai.t = rndRange(c.s, 0.9, 1.4) }
    return
  }
  if (ai.t <= 0) {
    if (seesHero(c, e, 8) && chance(c.s, 0.72)) {
      ai.mode = 'blink'; ai.t = 0.35; ai.tell = 0.35
    } else {
      const v = dirVec(pick(c.s, DIRS))
      walk(c, e, v.x * 2, v.y * 2, dt)
      ai.t = 0.6
    }
  }
}

/** SPARK COIL: armored frontal electric barrier (shocks light front cuts; hook/disc stuns!), fires sparks. */
function coil(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      shoot(c, e, 'pellet', Math.cos(a) * 6.2, Math.sin(a) * 6.2)
      ai.mode = 'drift'; ai.t = rndRange(c.s, 1.2, 2.0)
    }
    return
  }
  const d = heroDist(c, e) || 1
  if (seesHero(c, e, 7.5)) {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    const speed = d > 3.2 ? 1.5 : 0.4
    walk(c, e, ((h.x - e.x) / d) * speed, ((h.y - e.y) / d) * speed, dt)
    if (ai.t <= 0) { ai.mode = 'tell'; ai.t = 0.5; ai.tell = 0.5 }
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.1, v.y * 1.1, dt) || ai.t <= 0) { e.dir = pick(c.s, DIRS); ai.t = rndRange(c.s, 1.0, 2.0) }
}

/** GLOW FLOATER: drifting cave jellyfish emitting rhythmic stencilled cyan/pink shock rings! */
function floater(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  ai.ph = ((ai.ph as number) ?? 0) + dt * 2.2
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      strikeStencil(c, e, { t: 'ring', x: e.x, y: e.y, r: 1.45, k: 1 }, 1, true)
      c.ev.push({ type: 'psi', x: e.x, y: e.y })
      ai.mode = 'drift'; ai.t = rndRange(c.s, 1.5, 2.4)
    }
    return
  }
  const d = heroDist(c, e) || 1
  let vx = Math.cos(ai.ph as number) * 1.2
  let vy = Math.sin((ai.ph as number) * 1.4) * 1.2
  if (d < 7.5) {
    vx += ((h.x - e.x) / d) * 1.1
    vy += ((h.y - e.y) / d) * 1.1
  }
  walk(c, e, vx, vy, dt)
  if (ai.t <= 0 && d < 3.4) { ai.mode = 'tell'; ai.t = 0.6; ai.tell = 0.6 }
}

// ---------------------------------------------------------------------------
// 9 promoted frontier species (upgraded from skins into genuine EnemyKinds!)
// ---------------------------------------------------------------------------

