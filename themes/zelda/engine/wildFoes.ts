/**
 * Expanded wild & frontier monster species (`EnemyKind`s beyond the original 9).
 *
 * Each species has its own compact state machine in `e.ai`, readable tells (floor stencils where appropriate),
 * fair counterplay (`wildFoeRule` for armour/flips/phasing/shields), and bespoke Nano Banana 3 16-bit art
 * (`monsters-wild` & `frontier-foes` in `render/iso/folkPack.ts`).
 */
import type { Dir, Enemy, EnemyKind } from '../types'
import { HERO_R, roomed } from '../types'
import type { Ctx, HitSource } from './combat'
import { hurtHero, spawnDrop } from './combat'
import { heroDist, lineEnd, seesHero, shoot, walk } from './enemies'
import { inLampBeam } from './lamp'
import { cellRect, circleBlocked, moveCircle } from './map'
import { tryRefuse } from './refuse'
import { inStencil, type Stencil } from './stencils'
import { chance, clamp, DIRS, dirVec, opposite, pick, rnd, rndRange, toDir } from './util'

/** All 27 expanded wild and promoted frontier regular monster species. */
export const WILD_KINDS: ReadonlySet<EnemyKind> = new Set<EnemyKind>([
  'crab', 'wisp', 'wraith', 'boar', 'toad', 'glitch', 'coil', 'trollkin', 'tusse',
  'skater', 'burstcap', 'puffball', 'burrower', 'oremimic', 'floater', 'heckler', 'crawler', 'swooper',
  'draug', 'nokk', 'stonebird', 'cactus', 'mower', 'flamingo', 'mailbox', 'beetle', 'orehopper',
])

/** True when contact with `e` should NOT deal touch damage (phased, underground, disguised, flipped, dazed). */
export function wildFoeHarmless(e: Enemy): boolean {
  const m = e.ai.mode
  switch (e.kind) {
    case 'wraith': return m === 'phase'
    case 'burrower': return m === 'under'
    case 'trollkin': case 'tusse': case 'oremimic': case 'mailbox': return m === 'hide' || m === 'idle' && e.kind === 'oremimic'
    case 'flamingo': return m === 'calm'
    case 'boar': return m === 'dazed'
    case 'beetle': return m === 'flip'
    case 'stonebird': return m === 'rest'
    default: return false
  }
}

/**
 * Armour, phase, flip and wake rules checked by `combat.ts` `hitEnemy` before dealing damage.
 * Returns:
 * - `'ignore'`: blow passes cleanly through (phased wraith, underground burrower) — no clank, no damage.
 * - `'clank'`: armour turns the blow aside with a metallic clank.
 * - `'shock'`: electric frontal barrier shocks the hero on light melee.
 * - `'flip'`: flips/flushes the foe open and stunned (still allows follow-up or deals reduced hit).
 * - `'allow'`: normal damage proceeds (after any wake side effects).
 */
export function wildFoeRule(
  c: Ctx,
  e: Enemy,
  src: HitSource,
  fromX: number,
  fromY: number,
  heavy = false,
): 'ignore' | 'clank' | 'shock' | 'flip' | 'allow' {
  const ai = e.ai
  const heavyBreak = heavy || src === 'bomb' || src === 'boulder' || src === 'stomp' || src === 'spin' || src === 'pot'
  const stunTool = src === 'disc' || src === 'hook'
  const v = dirVec(e.dir)
  const inFront = (fromX - e.x) * v.x + (fromY - e.y) * v.y > 0.15

  switch (e.kind) {
    case 'wraith':
      if (ai.mode === 'phase') {
        if (src === 'beam' || src === 'bomb') {
          ai.mode = 'solid'; ai.t = 1.6; ai.tell = 0; e.stun = 0.8
          return 'allow'
        }
        return 'ignore'
      }
      return 'allow'

    case 'burrower':
      if (ai.mode === 'under') {
        if (src === 'bomb' || src === 'stomp' || src === 'boulder') {
          ai.mode = 'open'; ai.t = 2.0; ai.tell = 0; e.stun = 0.9
          return 'flip'
        }
        return 'ignore'
      }
      return 'allow'

    case 'crab':
      if (e.stun <= 0 && src === 'sword' && !heavy && inFront) return 'clank'
      return 'allow'

    case 'mower':
      if (e.stun <= 0 && src === 'sword' && !heavy && inFront) return 'clank'
      if (!inFront || heavyBreak || stunTool) e.stun = Math.max(e.stun, 0.5)
      return 'allow'

    case 'beetle':
      if (ai.mode === 'flip' || e.stun > 0) return 'allow'
      if (heavyBreak || stunTool) {
        ai.mode = 'flip'; ai.t = 3.2; ai.tell = 0; e.stun = 0.35
        return 'flip'
      }
      if (src === 'sword' || src === 'echo' || src === 'shot' || src === 'spit') return 'clank'
      return 'allow'

    case 'coil':
      if (e.stun > 0) return 'allow'
      if (stunTool) { e.stun = 1.4; ai.tell = 0; return 'flip' }
      if (src === 'sword' && !heavy && inFront) return 'shock'
      return 'allow'

    case 'stonebird':
      if (ai.mode === 'rest') {
        ai.mode = 'fly'; ai.t = 2.4; ai.ph = rnd(c.s) * 6
        if (src === 'sword' && !heavy) return 'clank'
      }
      return 'allow'

    case 'trollkin':
      if (ai.mode === 'hide' || ai.mode === 'idle') {
        ai.mode = 'stalk'; ai.t = 1.1
        if (src === 'sword' && !heavy) return 'clank'
      }
      return 'allow'

    case 'oremimic':
      if (ai.mode === 'hide' || ai.mode === 'idle') { ai.mode = 'hop'; ai.t = 0.3; ai.vx = 0; ai.vy = 0 }
      return 'allow'

    case 'tusse':
      if (ai.mode === 'hide') {
        if (src === 'bomb' || src === 'stomp') { ai.mode = 'peek'; ai.t = 1.2; e.stun = 0.7; return 'allow' }
        return 'ignore'
      }
      return 'allow'

    case 'mailbox':
      if (ai.mode === 'hide') { ai.mode = 'tell'; ai.t = 0.35; ai.tell = 0.35 }
      return 'allow'

    case 'flamingo':
      if (ai.mode === 'calm') {
        wakeFlamingos(c, e)
      }
      return 'allow'

    case 'burstcap':
      if (ai.mode !== 'swell' && (src === 'sword' || src === 'spin' || src === 'echo') && e.hp <= 2) {
        ai.mode = 'swell'; ai.t = 0.65; ai.tell = 0.65
      }
      return 'allow'

    default:
      return 'allow'
  }
}

/** Special loot / death hooks called from `combat.ts` `killEnemy`. */
export function wildFoeOnKill(c: Ctx, e: Enemy) {
  if (e.kind === 'oremimic') {
    spawnDrop(c, e.x + 0.25, e.y, 'bit5')
  }
}

/** Floor warning stencils for expanded species (`stencils.ts`). */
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
    case 'draug':
      if (ai.mode === 'tell' && typeof ai.a === 'number') {
        return [{ t: 'arc', x: e.x, y: e.y, r: 2.1, a: ai.a as number, arc: Math.PI * 0.65, k: run(0.65) }]
      }
      return []
    case 'nokk':
      if (ai.mode === 'tell' && typeof ai.lx === 'number') {
        const dx = (ai.lx as number) - e.x
        const dy = (ai.ly as number) - e.y
        const d = Math.hypot(dx, dy) || 1
        return [{ t: 'strip', x0: e.x, y0: e.y, ux: dx / d, uy: dy / d, len: d + e.r, w: 0.95, k: run(0.5) }]
      }
      return []
    case 'trollkin':
      if (ai.mode === 'tell') return [{ t: 'ring', x: e.x, y: e.y, r: 1.65, k: run(0.65) }]
      return []
    case 'burstcap':
      if (ai.mode === 'swell') return [{ t: 'ring', x: e.x, y: e.y, r: 1.6, k: run(0.65) }]
      return []
    case 'burrower':
      if (ai.mode === 'tell') return [{ t: 'ring', x: e.x, y: e.y, r: 1.3, k: run(0.55) }]
      return []
    case 'floater':
      if (ai.mode === 'tell') return [{ t: 'ring', x: e.x, y: e.y, r: 1.45, k: run(0.6) }]
      return []
    default:
      return []
  }
}

function wakeFlamingos(c: Ctx, e: Enemy) {
  for (const o of c.s.map.enemies) {
    if (o.dead || o.kind !== 'flamingo' || o.cell !== e.cell) continue
    if (Math.hypot(o.x - e.x, o.y - e.y) < 7.5 && o.ai.mode === 'calm') {
      o.ai.mode = 'tell'
      o.ai.t = 0.4
      o.ai.tell = 0.4
    }
  }
}

/** Helper: fire a stencil ring/arc/strip damage check fairly through `tryRefuse` and `hurtHero`. */
function strikeStencil(c: Ctx, e: Enemy, shape: Stencil, dmg: number, shock = false) {
  const h = c.s.hero
  if (inStencil(shape, h.x, h.y)) {
    if (!tryRefuse(c, e)) hurtHero(c, dmg, e.x, e.y, shock, true)
  }
}

/** Step one of the 27 expanded monster brains; returns true when handled. */
export function stepWildFoe(c: Ctx, e: Enemy, dt: number): boolean {
  switch (e.kind) {
    case 'crab': crab(c, e, dt); return true
    case 'wisp': wisp(c, e, dt); return true
    case 'wraith': wraith(c, e, dt); return true
    case 'boar': boar(c, e, dt); return true
    case 'toad': toad(c, e, dt); return true
    case 'glitch': glitch(c, e, dt); return true
    case 'coil': coil(c, e, dt); return true
    case 'trollkin': trollkin(c, e, dt); return true
    case 'tusse': tusse(c, e, dt); return true
    case 'skater': skater(c, e, dt); return true
    case 'burstcap': burstcap(c, e, dt); return true
    case 'puffball': puffball(c, e, dt); return true
    case 'burrower': burrower(c, e, dt); return true
    case 'oremimic': oremimic(c, e, dt); return true
    case 'floater': floater(c, e, dt); return true
    case 'heckler': heckler(c, e, dt); return true
    case 'crawler': crawler(c, e, dt); return true
    case 'swooper': swooper(c, e, dt); return true
    case 'draug': draug(c, e, dt); return true
    case 'nokk': nokk(c, e, dt); return true
    case 'stonebird': stonebird(c, e, dt); return true
    case 'cactus': cactus(c, e, dt); return true
    case 'mower': mower(c, e, dt); return true
    case 'flamingo': flamingo(c, e, dt); return true
    case 'mailbox': mailbox(c, e, dt); return true
    case 'beetle': beetle(c, e, dt); return true
    case 'orehopper': orehopper(c, e, dt); return true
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

/** HOLLOW WRAITH: phases untouchable across obstacles, materializes with pink tell and lunges. Lamp snaps it solid! */
function wraith(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'phase' && inLampBeam(c.s, e)) {
    ai.mode = 'solid'; ai.t = 1.6; ai.tell = 0; e.stun = 0.9
    return
  }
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

/** MOSS TROLLKIN: crouches as a mossy rock until hero nears, rises and slams a stencilled club ring! */
function trollkin(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') ai.mode = 'hide'
  if (ai.mode === 'hide') {
    if (heroDist(c, e) < 3.6 && !c.s.demo) { ai.mode = 'stalk'; ai.t = 1.0 }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      strikeStencil(c, e, { t: 'ring', x: e.x, y: e.y, r: 1.65, k: 1 }, 2)
      c.ev.push({ type: 'slam', x: e.x, y: e.y })
      ai.mode = 'rest'; ai.t = 1.1
    }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) { ai.mode = 'stalk'; ai.t = 1.6 } return }
  const d = heroDist(c, e) || 1
  if (d > 8.5) { ai.mode = 'hide'; return }
  e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
  if (d < 1.55) { ai.mode = 'tell'; ai.t = 0.65; ai.tell = 0.65; return }
  walk(c, e, ((h.x - e.x) / d) * 1.8, ((h.y - e.y) / d) * 1.8, dt)
}

/** FELL TUSSE: pops from turf to lob a reflectable clod, ducks under, and pops up nearby! */
function tusse(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') { ai.mode = 'hide'; ai.t = rndRange(c.s, 0.5, 1.2) }
  if (ai.mode === 'hide') {
    if (ai.t <= 0 && heroDist(c, e) < 8) {
      // Pop up near home
      for (let i = 0; i < 6; i++) {
        const a = rnd(c.s) * Math.PI * 2
        const nx = e.home.x + Math.cos(a) * rndRange(c.s, 0.4, 2.2)
        const ny = e.home.y + Math.sin(a) * rndRange(c.s, 0.4, 2.2)
        if (!circleBlocked(c.w, c.s.map, nx, ny, e.r)) { e.x = nx; e.y = ny; break }
      }
      e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
      ai.mode = 'tell'; ai.t = 0.55; ai.tell = 0.55
    }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      shoot(c, e, 'pellet', Math.cos(a) * 5.8, Math.sin(a) * 5.8)
      ai.mode = 'peek'; ai.t = 0.9
    }
    return
  }
  if (ai.t <= 0) { ai.mode = 'hide'; ai.t = rndRange(c.s, 0.9, 1.6) }
}

/** FJORD SKATER: zips diagonally across ice/stone, ricocheting cleanly 90° off walls! */
function skater(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  if (typeof ai.vx !== 'number' || typeof ai.vy !== 'number') {
    const s = 3.8
    ai.vx = (chance(c.s, 0.5) ? 1 : -1) * s
    ai.vy = (chance(c.s, 0.5) ? 1 : -1) * s
  }
  const vx = ai.vx as number
  const vy = ai.vy as number
  const rx = moveCircle(c.w, c.s.map, e.x, e.y, e.r, vx * dt, 0, 'enemy')
  if (rx.hitX) ai.vx = -vx
  else e.x = rx.x
  const ry = moveCircle(c.w, c.s.map, e.x, e.y, e.r, 0, vy * dt, 'enemy')
  if (ry.hitY) ai.vy = -vy
  else e.y = ry.y
  e.dir = toDir(ai.vx as number, ai.vy as number, e.dir)
}

/** BURSTCAP: glowing mushroom walker; swells with stencilled pink ring then pops in a spore blast! */
function burstcap(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'swell') {
    if (ai.t <= 0) {
      strikeStencil(c, e, { t: 'ring', x: e.x, y: e.y, r: 1.6, k: 1 }, 2)
      c.ev.push({ type: 'boom', x: e.x, y: e.y })
      ai.mode = 'rest'; ai.t = 1.2
    }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) { ai.mode = 'walk'; ai.t = 1.2 } return }
  const d = heroDist(c, e) || 1
  if (seesHero(c, e, 6.5)) {
    if (d < 1.35) { ai.mode = 'swell'; ai.t = 0.65; ai.tell = 0.65; return }
    walk(c, e, ((h.x - e.x) / d) * 1.9, ((h.y - e.y) / d) * 1.9, dt)
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.2, v.y * 1.2, dt) || ai.t <= 0) { e.dir = pick(c.s, DIRS); ai.t = rndRange(c.s, 1.0, 2.0) }
}

/** SPORE PUFFBALL: rooted fungal mortar launching a 4-way burst of slow reflectable spore shots! */
function puffball(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const base = ((ai.spin as number) ?? 0) * (Math.PI / 4)
      ai.spin = (((ai.spin as number) ?? 0) + 1) % 2
      for (let i = 0; i < 4; i++) {
        const a = base + (i * Math.PI) / 2
        shoot(c, e, 'pellet', Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0.22, 2.4)
      }
      ai.mode = 'idle'; ai.t = rndRange(c.s, 1.5, 2.3)
    }
    return
  }
  if (ai.t <= 0 && seesHero(c, e, 7.5)) { ai.mode = 'tell'; ai.t = 0.6; ai.tell = 0.6 }
}

/** DUNE BURROWER: stalks underground (bomb/stomp flushes!), telegraphs eruption ring, bursts out open! */
function burrower(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') { ai.mode = 'under'; ai.t = rndRange(c.s, 0.8, 1.5) }
  if (ai.mode === 'under') {
    const d = heroDist(c, e) || 1
    if (d < 8.5) walk(c, e, ((h.x - e.x) / d) * 2.7, ((h.y - e.y) / d) * 2.7, dt)
    if (d < 1.8 && ai.t <= 0) { ai.mode = 'tell'; ai.t = 0.55; ai.tell = 0.55 }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      strikeStencil(c, e, { t: 'ring', x: e.x, y: e.y, r: 1.3, k: 1 }, 2)
      c.ev.push({ type: 'slam', x: e.x, y: e.y })
      ai.mode = 'open'; ai.t = 1.65
    }
    return
  }
  if (ai.t <= 0) { ai.mode = 'under'; ai.t = rndRange(c.s, 1.1, 1.8) }
}

/** ORE MIMIC: disguised glowing pink crystal until hero approaches, springs out hopping aggressively! */
function oremimic(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') ai.mode = 'hide'
  if (ai.mode === 'hide') {
    if (heroDist(c, e) < 3.2 && !c.s.demo) { ai.mode = 'tell'; ai.t = 0.3; ai.tell = 0.3 }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      ai.vx = Math.cos(a) * 5.2; ai.vy = Math.sin(a) * 5.2
      ai.mode = 'hop'; ai.t = 0.34
    }
    return
  }
  if (ai.mode === 'hop') {
    walk(c, e, ai.vx as number, ai.vy as number, dt)
    if (ai.t <= 0) { ai.mode = 'pause'; ai.t = 0.45 }
    return
  }
  if (ai.t <= 0) {
    if (heroDist(c, e) > 8.5) { ai.mode = 'hide'; return }
    const a = Math.atan2(h.y - e.y, h.x - e.x) + rndRange(c.s, -0.3, 0.3)
    e.dir = toDir(Math.cos(a), Math.sin(a), e.dir)
    ai.vx = Math.cos(a) * 4.6; ai.vy = Math.sin(a) * 4.6
    ai.mode = 'hop'; ai.t = 0.36
  }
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

/** STAGE HECKLER: floats at range jeering reflectable sonic rings; speeds up when another foe is hurt! */
function heckler(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  const riled = c.s.map.enemies.some(o => o !== e && !o.dead && o.cell === e.cell && o.hp < o.maxHp)
  ai.ph = ((ai.ph as number) ?? 0) + dt * (riled ? 4.5 : 2.6)
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      shoot(c, e, 'pellet', Math.cos(a) * (riled ? 7.2 : 5.6), Math.sin(a) * (riled ? 7.2 : 5.6))
      ai.mode = 'drift'; ai.t = riled ? 0.9 : rndRange(c.s, 1.4, 2.2)
    }
    return
  }
  const d = heroDist(c, e) || 1
  let vx = Math.cos(ai.ph as number) * 1.8
  let vy = Math.sin((ai.ph as number) * 1.2) * 1.4
  if (seesHero(c, e, 9)) {
    const want = d < 3.2 ? -1.8 : d > 5.8 ? 1.5 : 0
    vx += ((h.x - e.x) / d) * want
    vy += ((h.y - e.y) / d) * want
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (ai.t <= 0) { ai.mode = 'tell'; ai.t = riled ? 0.35 : 0.5; ai.tell = ai.t }
  }
  walk(c, e, vx, vy, dt)
}

/** RAIL CRAWLER (side-view): agile platform hopper leaping brisk arcs across ledges! */
function crawler(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'hop') {
    const dir = (ai.dirX as number) ?? (e.dir === 'left' ? -1 : 1)
    if (walk(c, e, dir * 3.8, 0, dt)) ai.dirX = -dir
    if (ai.t <= 0) { ai.mode = 'idle'; ai.t = rndRange(c.s, 0.45, 0.9) }
    return
  }
  if (ai.t <= 0) {
    const dir = seesHero(c, e, 7) ? (h.x < e.x ? -1 : 1) : chance(c.s, 0.5) ? -1 : 1
    ai.dirX = dir
    e.dir = dir < 0 ? 'left' : 'right'
    ai.mode = 'hop'; ai.t = 0.48
    if (c.info.def.kind === 'side') e.fall = -7.2
  }
}

/** RAFTER SWOOPER (side-view): clings on ceiling rafters, dives in a parabolic U-curve when hero passes below! */
function swooper(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') { ai.mode = 'hang'; ai.t = 0.8 }
  if (ai.mode === 'hang') {
    if (ai.t <= 0 && !c.s.demo && Math.abs(h.x - e.x) < 4.2 && h.y > e.y - 0.5 && h.y - e.y < 7) {
      e.dir = h.x < e.x ? 'left' : 'right'
      ai.mode = 'tell'; ai.t = 0.5; ai.tell = 0.5
      ai.tx = h.x; ai.ty = h.y; ai.sx = e.x; ai.sy = e.y
    }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) { ai.mode = 'dive'; ai.t = 1.1; ai.p = 0 }
    return
  }
  if (ai.mode === 'dive') {
    const p = clamp(((ai.p as number) ?? 0) + dt / 1.1, 0, 1)
    ai.p = p
    const dir = e.dir === 'left' ? -1 : 1
    const spanX = Math.max(2.6, Math.abs((ai.tx as number) - (ai.sx as number))) * 2
    const dipY = Math.max(1.8, (ai.ty as number) - (ai.sy as number))
    const nx = (ai.sx as number) + dir * spanX * p
    const ny = (ai.sy as number) + Math.sin(p * Math.PI) * dipY
    walk(c, e, (nx - e.x) / Math.max(dt, 0.008), (ny - e.y) / Math.max(dt, 0.008), dt, true)
    if (p >= 1) { ai.mode = 'return'; ai.t = 1.2 }
    return
  }
  // return to perch
  const dx = e.home.x - e.x
  const dy = e.home.y - e.y
  const d = Math.hypot(dx, dy)
  if (d < 0.3 || ai.t <= 0) { ai.mode = 'hang'; ai.t = 0.8; return }
  walk(c, e, (dx / d) * 3.4, (dy / d) * 3.4, dt, true)
}

// ---------------------------------------------------------------------------
// 9 promoted frontier species (upgraded from skins into genuine EnemyKinds!)
// ---------------------------------------------------------------------------

/** FJORD DRAUG: looming coastal revenant with a stencilled chilling dread-wave arc; weak to Storm Lamp! */
function draug(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (inLampBeam(c.s, e)) e.stun = Math.max(e.stun, 0.4)
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      strikeStencil(c, e, { t: 'arc', x: e.x, y: e.y, r: 2.1, a: ai.a as number, arc: Math.PI * 0.65, k: 1 }, 2)
      c.ev.push({ type: 'psi', x: e.x, y: e.y })
      ai.mode = 'rest'; ai.t = 0.9
    }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) { ai.mode = 'stalk'; ai.t = 1.0 } return }
  const d = heroDist(c, e) || 1
  if (seesHero(c, e, 7.5)) {
    const a = Math.atan2(h.y - e.y, h.x - e.x)
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (d < 2.0) { ai.mode = 'tell'; ai.a = a; ai.t = 0.65; ai.tell = 0.65; return }
    walk(c, e, ((h.x - e.x) / d) * 2.0, ((h.y - e.y) / d) * 2.0, dt)
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.1, v.y * 1.1, dt) || ai.t <= 0) { e.dir = pick(c.s, DIRS); ai.t = rndRange(c.s, 1.2, 2.2) }
}

/** WATER NOKK: lurks as twin glowing cyan eyes (`idle`), then surges in a swift stencilled glide lunge! */
function nokk(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    if (ai.t <= 0) { ai.mode = 'lunge'; ai.t = 0.48 }
    return
  }
  if (ai.mode === 'lunge') {
    const a = (ai.a as number) ?? 0
    if (walk(c, e, Math.cos(a) * 8.6, Math.sin(a) * 8.6, dt, true) || ai.t <= 0) { ai.mode = 'risen'; ai.t = 1.0 }
    return
  }
  if (ai.mode === 'risen') {
    if (ai.t <= 0) { ai.mode = 'idle'; ai.t = rndRange(c.s, 0.8, 1.5) }
    return
  }
  // idle: lurking eyes
  if (seesHero(c, e, 6.2) && ai.t <= 0) {
    const a = Math.atan2(h.y - e.y, h.x - e.x)
    const end = lineEnd(c, e, Math.cos(a), Math.sin(a), 4.6)
    e.dir = toDir(Math.cos(a), Math.sin(a), e.dir)
    ai.a = a; ai.lx = end.x; ai.ly = end.y
    ai.mode = 'tell'; ai.t = 0.5; ai.tell = 0.5
  }
}

/** STONEBIRD: perches disguised like sandstone sculpture, bursts into flapping flight and swoops! */
function stonebird(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') ai.mode = 'rest'
  if (ai.mode === 'rest') {
    if (seesHero(c, e, 5.2)) { ai.mode = 'fly'; ai.t = 2.6; ai.ph = rnd(c.s) * 6 }
    return
  }
  ai.ph = ((ai.ph as number) ?? 0) + dt * 5.2
  const tx = seesHero(c, e, 9.5) ? h.x : e.home.x
  const ty = seesHero(c, e, 9.5) ? h.y : e.home.y
  const d = Math.hypot(tx - e.x, ty - e.y) || 1
  const w = Math.sin(ai.ph as number) * 2.2
  const vx = ((tx - e.x) / d) * 3.8 - ((ty - e.y) / d) * w
  const vy = ((ty - e.y) / d) * 3.8 + ((tx - e.x) / d) * w
  e.dir = toDir(vx, vy, e.dir)
  walk(c, e, vx, vy, dt)
  if (ai.t <= 0) { ai.mode = 'rest'; ai.t = rndRange(c.s, 1.0, 1.8) }
}

/** WALKING CACTUS: spiny desert walker; pauses to puff needles (`tell`) and fires a 4-way spine burst! */
function cactus(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      for (const d of DIRS) {
        const v = dirVec(d)
        shoot(c, e, 'pellet', v.x * 5.6, v.y * 5.6, 0.2, 2.2)
      }
      ai.mode = 'walk'; ai.t = rndRange(c.s, 1.3, 2.1)
    }
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.5, v.y * 1.5, dt)) e.dir = opposite(e.dir)
  if (ai.t <= 0) {
    if (seesHero(c, e, 7.2) && chance(c.s, 0.72)) {
      e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
      ai.mode = 'tell'; ai.t = 0.55; ai.tell = 0.55
    } else {
      e.dir = pick(c.s, DIRS)
      ai.t = rndRange(c.s, 1.0, 1.8)
    }
  }
}

/** ROGUE MOWER: drives crisp straight lawn stripes turning 90° at obstacles; armored front, vulnerable flanks/rear! */
function mower(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const v = dirVec(e.dir)
  const fast = seesHero(c, e, 6.5) && ((c.s.hero.x - e.x) * v.x + (c.s.hero.y - e.y) * v.y > 0.6)
  const spd = fast ? 5.2 : 2.6
  if (walk(c, e, v.x * spd, v.y * spd, dt) || ai.t <= 0) {
    const turn: Record<Dir, Dir> = { up: 'right', right: 'down', down: 'left', left: 'up' }
    e.dir = turn[e.dir]
    ai.t = rndRange(c.s, 1.4, 2.6)
  }
}

/** LAWN FLAMINGO: stands serene on 1 leg (`calm`) until approached/struck, then alerts pack for coordinated rush! */
function flamingo(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') ai.mode = 'calm'
  if (ai.mode === 'calm') {
    if (seesHero(c, e, 4.2)) wakeFlamingos(c, e)
    return
  }
  if (ai.mode === 'tell') {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (ai.t <= 0) { ai.mode = 'rush'; ai.t = 2.6 }
    return
  }
  const d = heroDist(c, e) || 1
  if (d > 10 || ai.t <= 0) { ai.mode = 'calm'; ai.t = 0.6; return }
  e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
  walk(c, e, ((h.x - e.x) / d) * 4.4, ((h.y - e.y) / d) * 4.4, dt)
}

/** BITING MAILBOX: stands disguised on suburban lots until hero nears, snaps red flag UP, fires twin junk-mail burst! */
function mailbox(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') ai.mode = 'hide'
  if (ai.mode === 'hide') {
    if (seesHero(c, e, 5.8)) {
      e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
      ai.mode = 'tell'; ai.t = 0.45; ai.tell = 0.45
    }
    return
  }
  if (ai.mode === 'tell') {
    if (ai.t <= 0) {
      const a = Math.atan2(h.y - e.y, h.x - e.x)
      shoot(c, e, 'pellet', Math.cos(a - 0.14) * 6.4, Math.sin(a - 0.14) * 6.4)
      shoot(c, e, 'pellet', Math.cos(a + 0.14) * 6.4, Math.sin(a + 0.14) * 6.4)
      ai.mode = 'snap'; ai.t = 1.1
    }
    return
  }
  if (ai.t <= 0) ai.mode = 'hide'
}

/** TIMBER BEETLE: armored carapace; bomb, disc, hook, boulder, or heavy cleave flips it belly-up! */
function beetle(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'flip') {
    if (ai.t <= 0) { ai.mode = 'walk'; ai.t = 1.2 }
    return
  }
  const d = heroDist(c, e) || 1
  if (seesHero(c, e, 6.5)) {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    walk(c, e, ((h.x - e.x) / d) * 2.1, ((h.y - e.y) / d) * 2.1, dt)
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.4, v.y * 1.4, dt) || ai.t <= 0) { e.dir = pick(c.s, DIRS); ai.t = rndRange(c.s, 1.0, 2.0) }
}

/** ORE HOPPER: bouncy crystalline quarry insect that springs in tall zig-zag leaps and crackles! */
function orehopper(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'hop') {
    walk(c, e, ai.vx as number, ai.vy as number, dt)
    if (ai.t <= 0) {
      ai.mode = 'rest'; ai.t = rndRange(c.s, 0.55, 1.0)
      if (heroDist(c, e) < 1.35) {
        if (!tryRefuse(c, e)) hurtHero(c, 1, e.x, e.y, true, true)
      }
    }
    return
  }
  if (ai.t <= 0) {
    const zig = ((ai.zig as number) ?? 1) * -1
    ai.zig = zig
    const base = seesHero(c, e, 7.5) ? Math.atan2(h.y - e.y, h.x - e.x) + zig * 0.45 : rnd(c.s) * Math.PI * 2
    e.dir = toDir(Math.cos(base), Math.sin(base), e.dir)
    ai.vx = Math.cos(base) * 5.2; ai.vy = Math.sin(base) * 5.2
    ai.mode = 'hop'; ai.t = 0.36
  }
}
