/**
 * Enemy brains. Each kind is a small state machine in `e.ai` (mode + timer);
 * `ai.tell` > 0 means "about to attack" and the renderer shows it.
 */
import type { Enemy, Projectile } from '../types'
import { DARK_HOUND, HERO_R, TOUGH, roomed } from '../types'
import { STATS, spawnEnemy } from './spawn'
import { stepTrek } from './day'
import { deepseek, gemini, llama, mistral, mixtral } from './bosses'
import { orca } from './bossOrca'
import { blackbox } from './bossBlackBox'
import { roundEcho } from './echo'
import { tryRefuse } from './refuse'
import { grok, heapTouch, phi } from './heapFoes'
import { golem, golemHarmless } from './bossGolem'
import { parrot, parrotHarmless } from './parrot'
import { bard } from './bossBard'
import { hallucinator } from './bossHallucinator'
import { sycophant } from './bossSycophant'
import { copilot } from './bossCopilot'
import { weaver } from './bossWeaver'
import { falcon } from './bossFalcon'
import { titan } from './bossTitan'
import { maximizer } from './bossMaximizer'
import { stepWildFoe, wildFoeHarmless } from './wildFoes'
import { lured } from './duck'
import { examBossHarmless } from './exam'
import { BIG, type Ctx, hurtHero, hitEnemy, toughOpen } from './combat'
import { cellRect, lineClear, moveCircle, type MoveMode } from './map'
import { knockHazard } from './puzzles/index'
import { sideEdge, sideWorld } from './side'
import { angleDiff, chance, clamp, dirVec, nextId, opposite, pick, rnd, rndRange, toDir, DIRS } from './util'

export const SHARD_R = 0.42
export const SHARD_ORBIT = 2.1

/** World position of the king's i-th shard (the renderer uses this too). */
export function shardPos(e: Enemy, i: number) {
  const a = (e.ai.ang as number) + (i * Math.PI) / 2
  return { x: e.x + Math.cos(a) * SHARD_ORBIT, y: e.y + Math.sin(a) * SHARD_ORBIT * 0.8 }
}

export function enemyActive(c: Ctx, e: Enemy): boolean {
  if (e.dead) return false
  // Walking in from past the screen's edge, or out of it: further off than the hero's neighbourhood.
  if (e.trek) return true
  const s = c.s
  if (c.info.def.kind === 'overworld') {
    const f = s.demo ? { x: s.zone.x + s.zone.w / 2, y: s.zone.y + s.zone.h / 2 } : s.hero
    return Math.abs(e.x - f.x) < 15 && Math.abs(e.y - f.y) < 12
  }
  return e.cell === s.zoneIndex
}

export function stepEnemies(c: Ctx, dt: number) {
  const list = c.s.map.enemies
  for (let i = 0; i < list.length; i++) {
    const e = list[i]!
    // The renderer's clock for a fallen foe's pop (and the Golem's longer fall).
    if (e.dead && e.deathT !== undefined && e.deathT < 1.5) e.deathT += dt
    if (!enemyActive(c, e)) continue
    stepEnemy(c, e, dt)
  }
  if (c.info.def.kind === 'side') sideWorld(c, dt)
}

export function mode(e: Enemy): MoveMode {
  return STATS[e.kind].flying ? 'fly' : 'enemy'
}

/**
 * Move with collision inside the enemy's own camera room. Returns true if blocked. A walker goes round the echo as
 * round a pot (`engine/echo.ts`); `through`: a charge, which goes through it.
 */
export function walk(c: Ctx, e: Enemy, vx: number, vy: number, dt: number, through = false): boolean {
  // From the side a foe on foot goes left and right (gravity is `side.ts`'s), and stops at an edge unless thrown.
  const afoot = c.info.def.kind === 'side' && !STATS[e.kind].flying
  if (afoot) {
    vy = 0
    if (!e.knock && sideEdge(c, e, vx * dt)) return true
  }
  const r = moveCircle(c.w, c.s.map, e.x, e.y, e.r, vx * dt, vy * dt, mode(e))
  let x = r.x
  let y = r.y
  let hit = r.hitX || r.hitY
  if (roomed(c.info.def.kind)) {
    const z = cellRect(c.info, e.cell)
    const nx = clamp(x, z.x + 1 + e.r, z.x + z.w - 1 - e.r)
    const ny = afoot ? y : clamp(y, z.y + 1 + e.r, z.y + z.h - 1 - e.r + doorway(e))
    if (nx !== x || ny !== y) hit = true
    x = nx
    y = ny
  }
  if (!through && !STATS[e.kind].flying) {
    const r2 = roundEcho(c, e, e.x, e.y, x, y)
    x = r2.x
    y = r2.y
    if (r2.hit) hit = true
  }
  e.x = x
  e.y = y
  return hit
}

/** A tough hound's room reaches one row further south: an open doorway on the border row is no seat out of its lunge. */
const doorway = (e: Enemy) => (e.kind === 'hound' && e.tough ? 1 : 0)

/**
 * Where a straight run of `len` tiles from where `e` stands ends, along the unit way (ux, uy): at its length, or at
 * the first wall (a charge's, which goes through the echo).
 */
export function lineEnd(c: Ctx, e: Enemy, ux: number, uy: number, len: number): { x: number; y: number } {
  const z = cellRect(c.info, e.cell)
  const bounded = roomed(c.info.def.kind)
  let x = e.x
  let y = e.y
  for (let gone = 0; gone < len - 1e-9; gone += 0.075) {
    const step = Math.min(0.075, len - gone)
    const r = moveCircle(c.w, c.s.map, x, y, e.r, ux * step, uy * step, mode(e))
    const nx = bounded ? clamp(r.x, z.x + 1 + e.r, z.x + z.w - 1 - e.r) : r.x
    const ny = bounded ? clamp(r.y, z.y + 1 + e.r, z.y + z.h - 1 - e.r + doorway(e)) : r.y
    const blocked = r.hitX || r.hitY || nx !== r.x || ny !== r.y
    x = nx
    y = ny
    if (blocked) break
  }
  return { x, y }
}

export function seesHero(c: Ctx, e: Enemy, range: number): boolean {
  const h = c.s.hero
  if (c.s.demo || h.act === 'dead') return false
  const d = Math.hypot(h.x - e.x, h.y - e.y)
  return d < range && lineClear(c.w, c.s.map, e.x, e.y, h.x, h.y)
}

export function heroDist(c: Ctx, e: Enemy) {
  return Math.hypot(c.s.hero.x - e.x, c.s.hero.y - e.y)
}

export function shoot(c: Ctx, e: Enemy, kind: Projectile['kind'], vx: number, vy: number, r = 0.22, life = 3) {
  const p = c.s.map.projectiles
  if (p.length > 40) return
  p.push({ id: nextId(c.s), kind, x: e.x, y: e.y, vx, vy, r, t: 0, life, reflect: kind === 'pellet' || kind === 'spit' })
  c.ev.push({ type: 'shoot', x: e.x, y: e.y, kind })
}

export function stepEnemy(c: Ctx, e: Enemy, dt: number) {
  // Time stands (the examination's third round, `exam.ts` `stillK`): nothing about a foe moves, and none decides.
  if (dt <= 0) return
  const ai = e.ai
  if (e.flash > 0) e.flash -= dt
  if (e.invuln > 0) e.invuln -= dt
  if ((e.echoInvuln ?? 0) > 0) e.echoInvuln! -= dt
  if (e.hitT !== undefined && e.hitT < 1) e.hitT += dt
  if (e.tough) toughClocks(c, e, dt)
  // A small foe knocked back or reeling from a blow harms no one: following up is safe.
  const reels = !BIG.has(e.kind)
  if (e.knock) {
    walk(c, e, e.knock.vx, e.knock.vy, dt)
    // Knocked into a pit, water or spikes (on a physical map).
    if (knockHazard(c, e)) return
    e.knock.t -= dt
    if (e.knock.t <= 0) e.knock = null
    if (!reels) contact(c, e)
    return
  }
  if (reels && (e.stagger ?? 0) > 0) {
    e.stagger! -= dt
    // (A tough one keeps the strike it has announced: its warning stays up while it reels from a blast or a pot.)
    if (!e.tough) ai.tell = 0
    return
  }
  if (e.stun > 0) {
    if (!e.tough) e.stun -= dt
    ai.tell = 0
    return
  }
  if (e.trek && stepTrek(c.w, c.s, e, dt)) { contact(c, e); return }
  if (e.dead) return
  // THE DUCK: a foe that is looking at it does nothing else, and still hurts whoever walks into it.
  if (lured(c, e, dt)) { contact(c, e); return }
  ai.t -= dt
  if (ai.tell > 0) ai.tell = Math.max(0, ai.tell - dt)
  switch (e.kind) {
    case 'blob': blob(c, e, dt); break
    case 'spitter': spitter(c, e, dt); break
    case 'sentry': sentry(c, e, dt); break
    case 'bat': bat(c, e, dt); break
    case 'dasher': dasher(c, e, dt); break
    case 'zapper': zapper(c, e, dt); break
    case 'skull': skull(c, e, dt); break
    case 'eye': eye(c, e, dt); break
    case 'blade': blade(c, e, dt); break
    case 'knight': knight(c, e, dt); break
    case 'king': king(c, e, dt); break
    case 'hound': hound(c, e, dt); break
    case 'drone': drone(c, e, dt); break
    case 'llama': llama(c, e, dt); break
    case 'mistral': mistral(c, e, dt); break
    case 'deepseek': deepseek(c, e, dt); break
    case 'gemini': gemini(c, e, dt); break
    case 'mixtral': mixtral(c, e, dt); break
    case 'parrot': parrot(c, e, dt); break
    case 'sycophant': sycophant(c, e, dt); break
    case 'grok': grok(c, e, dt); break
    case 'phi': phi(c, e, dt); break
    case 'orca': orca(c, e, dt); break
    case 'copilot': copilot(c, e, dt); break
    case 'bard': bard(c, e, dt); break
    case 'golem': golem(c, e, dt); break
    case 'weaver': weaver(c, e, dt); break
    case 'blackbox': blackbox(c, e, dt); break
    case 'falcon': falcon(c, e, dt); break
    case 'hallucinator': hallucinator(c, e, dt); break
    case 'titan': titan(c, e, dt); break
    case 'maximizer': maximizer(c, e, dt); break
    default: stepWildFoe(c, e, dt); break
  }
  contact(c, e)
}

function contact(c: Ctx, e: Enemy) {
  if (e.dead || e.stun > 0) return
  // The Heap's two hit with their lanes (`heapFoes.ts`).
  if (e.kind === 'grok' || e.kind === 'phi') { heapTouch(c, e); return }
  if (e.kind === 'golem' && golemHarmless(e)) return
  if (wildFoeHarmless(e)) return
  const st = STATS[e.kind]
  const h = c.s.hero
  const harmless = (e.kind === 'king' && (e.ai.mode === 'down' || e.ai.mode === 'rise')) ||
    (e.kind === 'mistral' && e.ai.mode === 'down') || (e.kind === 'gemini' && e.ai.mode === 'down') ||
    (e.kind === 'deepseek' && (e.ai.mode === 'under' || e.ai.mode === 'rise')) || (e.calm && !e.ai.angry) || toughOpen(e) ||
    (e.kind === 'mixtral' && (e.ai.mode === 'dazed' || e.ai.mode === 'rouse')) || (e.kind === 'parrot' && parrotHarmless(e))
    || examBossHarmless(e)
    || e.kind === 'maximizer'
  if (st.dmg > 0 && !harmless && Math.hypot(h.x - e.x, h.y - e.y) < e.r + HERO_R - 0.05) {
    // THE NO: a cut at the right moment refuses the blow (`refuse.ts`).
    if (tryRefuse(c, e)) return
    hurtHero(c, st.dmg, e.x, e.y, e.kind === 'zapper', true)
  }
  if (e.kind === 'king' && e.ai.mode !== 'down') {
    const bits = e.ai.shards as number
    for (let i = 0; i < 4; i++) {
      if (!(bits & (1 << i))) continue
      const p = shardPos(e, i)
      if (Math.hypot(h.x - p.x, h.y - p.y) < SHARD_R + HERO_R) hurtHero(c, 2, p.x, p.y, false, true)
    }
  }
}

// ---------------------------------------------------------------------------

function blob(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  if (ai.mode === 'hop') {
    walk(c, e, ai.vx as number, ai.vy as number, dt)
    if (ai.t <= 0) { ai.mode = 'idle'; ai.t = rndRange(c.s, 0.5, 1.1) }
    return
  }
  if (ai.t <= 0) {
    const h = c.s.hero
    let a = rnd(c.s) * Math.PI * 2
    if (seesHero(c, e, 6) && chance(c.s, 0.65)) a = Math.atan2(h.y - e.y, h.x - e.x) + rndRange(c.s, -0.4, 0.4)
    ai.vx = Math.cos(a) * 3.2
    ai.vy = Math.sin(a) * 3.2
    ai.mode = 'hop'
    ai.t = 0.38
  }
}

function spitter(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'aim') {
    if (ai.t <= 0) {
      const v = dirVec(e.dir)
      shoot(c, e, 'pellet', v.x * 6.5, v.y * 6.5)
      ai.mode = 'idle'
      ai.t = rndRange(c.s, 0.4, 0.8)
    }
    return
  }
  if (ai.mode === 'walk') {
    const v = dirVec(e.dir)
    if (walk(c, e, v.x * 1.7, v.y * 1.7, dt)) e.dir = opposite(e.dir)
    if (ai.t > 0) return
  }
  if (ai.t > 0) return
  // Decide: shoot if roughly lined up, else wander.
  const dx = h.x - e.x
  const dy = h.y - e.y
  if (seesHero(c, e, 8) && (Math.abs(dx) < 0.8 || Math.abs(dy) < 0.8) && chance(c.s, 0.75)) {
    e.dir = toDir(dx, dy, e.dir)
    ai.mode = 'aim'
    ai.t = 0.45
    ai.tell = 0.45
  } else {
    e.dir = pick(c.s, DIRS)
    ai.mode = 'walk'
    ai.t = rndRange(c.s, 0.8, 1.8)
  }
}

function sentry(c: Ctx, e: Enemy, dt: number) {
  if (e.tough) { toughSentry(c, e, dt); return }
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'alert') {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (ai.t <= 0) { ai.mode = 'chase'; ai.t = 4.5; ai.lost = 0 }
    return
  }
  if (ai.mode === 'chase') {
    const d = heroDist(c, e) || 1
    const vx = ((h.x - e.x) / d) * 3.3
    const vy = ((h.y - e.y) / d) * 3.3
    walk(c, e, vx, vy, dt)
    e.dir = toDir(vx, vy, e.dir)
    ai.lost = seesHero(c, e, 9) ? 0 : (ai.lost as number) + dt
    if (ai.t <= 0 || (ai.lost as number) > 1.4) { ai.mode = 'patrol'; ai.t = 1.2 }
    return
  }
  // patrol
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.4, v.y * 1.4, dt) || ai.t <= 0) {
    e.dir = pick(c.s, DIRS)
    ai.t = rndRange(c.s, 1.2, 2.6)
    ai.mode = 'patrol'
  }
  // A calm one pays the hero no mind until it has been struck.
  if (e.calm && !ai.angry) return
  if (seesHero(c, e, 6)) {
    const dx = h.x - e.x
    const dy = h.y - e.y
    const facing = dx * v.x + dy * v.y > 0
    if (facing || Math.hypot(dx, dy) < 2.5) { ai.mode = 'alert'; ai.t = 0.45; ai.tell = 0.45 }
  }
}

function bat(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'fly') {
    ai.ph = ((ai.ph as number) ?? 0) + dt * 5
    let tx = h.x
    let ty = h.y
    if (!seesHero(c, e, 9)) { tx = e.home.x; ty = e.home.y }
    const d = Math.hypot(tx - e.x, ty - e.y) || 1
    const w = Math.sin(ai.ph as number) * 2.6
    const vx = ((tx - e.x) / d) * 3.4 - ((ty - e.y) / d) * w
    const vy = ((ty - e.y) / d) * 3.4 + ((tx - e.x) / d) * w
    walk(c, e, vx, vy, dt)
    if (ai.t <= 0) { ai.mode = 'rest'; ai.t = rndRange(c.s, 0.6, 1.6) }
    return
  }
  if (ai.t <= 0) { ai.mode = 'fly'; ai.t = rndRange(c.s, 1.4, 2.8); ai.ph = rnd(c.s) * 6 }
}

function dasher(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'dash') {
    const v = dirVec(e.dir)
    if (walk(c, e, v.x * 9, v.y * 9, dt, true) || ai.t <= 0) { ai.mode = 'rest'; ai.t = 0.7 }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) { ai.mode = 'wander'; ai.t = 1 } return }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * 1.3, v.y * 1.3, dt) || ai.t <= 0) {
    e.dir = pick(c.s, DIRS)
    ai.t = rndRange(c.s, 0.8, 1.8)
  }
  const dx = h.x - e.x
  const dy = h.y - e.y
  if ((Math.abs(dx) < 0.45 || Math.abs(dy) < 0.45) && seesHero(c, e, 7)) {
    e.dir = toDir(dx, dy, e.dir)
    ai.mode = 'dash'
    ai.t = 1.2
    ai.tell = 0.12
  }
}

function zapper(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  ai.ph = ((ai.ph as number) ?? 0) + dt
  let vx = Math.cos((ai.ph as number) * 1.3) * 0.6
  let vy = Math.sin((ai.ph as number) * 1.7) * 0.6
  if (seesHero(c, e, 7)) {
    const d = heroDist(c, e) || 1
    vx += ((h.x - e.x) / d) * 0.9
    vy += ((h.y - e.y) / d) * 0.9
  }
  walk(c, e, vx, vy, dt)
}

function skull(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'hop' || ai.mode === 'dodge') {
    walk(c, e, ai.vx as number, ai.vy as number, dt)
    if (ai.t <= 0) { ai.mode = 'idle'; ai.t = rndRange(c.s, 0.5, 1.2) }
    return
  }
  // Dodge a sword in the act.
  if ((h.swing || h.charge > 0.2) && heroDist(c, e) < 2.3 && chance(c.s, 0.08)) {
    const d = heroDist(c, e) || 1
    ai.vx = ((e.x - h.x) / d) * 6.5
    ai.vy = ((e.y - h.y) / d) * 6.5
    ai.mode = 'dodge'
    ai.t = 0.3
    return
  }
  if (ai.t <= 0) {
    let a = rnd(c.s) * Math.PI * 2
    if (seesHero(c, e, 7) && chance(c.s, 0.7)) a = Math.atan2(h.y - e.y, h.x - e.x)
    ai.vx = Math.cos(a) * 3.6
    ai.vy = Math.sin(a) * 3.6
    ai.mode = 'hop'
    ai.t = 0.34
  }
}

function eye(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (typeof ai.ang !== 'number') ai.ang = rnd(c.s) * Math.PI * 2
  if (ai.mode === 'aim') {
    ai.ang = Math.atan2(h.y - e.y, h.x - e.x)
    if (ai.t <= 0) {
      const a = ai.ang as number
      shoot(c, e, 'laser', Math.cos(a) * 13, Math.sin(a) * 13, 0.2, 1.4)
      ai.mode = 'cool'
      ai.t = 1.4
    }
    return
  }
  ai.ang = (ai.ang as number) + dt * 1.1
  if (ai.mode === 'cool' && ai.t > 0) return
  ai.mode = 'sweep'
  const a = Math.atan2(h.y - e.y, h.x - e.x)
  if (seesHero(c, e, 9) && angleDiff(a, ai.ang as number) < 0.4) {
    ai.mode = 'aim'
    ai.t = 0.5
    ai.tell = 0.5
  }
}

function blade(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'go') {
    const v = dirVec(e.dir)
    if (walk(c, e, v.x * 8.5, v.y * 8.5, dt)) { ai.mode = 'back'; c.ev.push({ type: 'clank', x: e.x, y: e.y }) }
    return
  }
  if (ai.mode === 'back') {
    const dx = e.home.x - e.x
    const dy = e.home.y - e.y
    const d = Math.hypot(dx, dy)
    if (d < 0.05) { e.x = e.home.x; e.y = e.home.y; ai.mode = 'wait'; ai.t = 0.4; return }
    const s = Math.min(d, 2.6 * dt)
    e.x += (dx / d) * s
    e.y += (dy / d) * s
    return
  }
  if (ai.t > 0) return
  const dx = h.x - e.x
  const dy = h.y - e.y
  if ((Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5) && seesHero(c, e, 8)) {
    e.dir = toDir(dx, dy, e.dir)
    ai.mode = 'go'
  }
}

function knight(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'idle') { ai.mode = 'walk'; ai.t = 2 }
  if (ai.mode === 'walk') {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    const d = heroDist(c, e) || 1
    walk(c, e, ((h.x - e.x) / d) * 1.3, ((h.y - e.y) / d) * 1.3, dt)
    if (ai.t <= 0) { ai.mode = 'tell'; ai.t = 0.6; ai.tell = 0.6 }
    return
  }
  if (ai.mode === 'tell') {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (ai.t <= 0) { ai.mode = 'charge'; ai.t = 1.5 }
    return
  }
  if (ai.mode === 'charge') {
    const v = dirVec(e.dir)
    if (walk(c, e, v.x * 8.5, v.y * 8.5, dt, true)) {
      ai.mode = 'dazed'
      ai.t = 1.6
      c.s.shake = Math.max(c.s.shake, 0.3)
      c.ev.push({ type: 'boom', x: e.x + v.x * 0.7, y: e.y + v.y * 0.7 })
    } else if (ai.t <= 0) { ai.mode = 'walk'; ai.t = rndRange(c.s, 1.6, 2.4) }
    return
  }
  if (ai.mode === 'dazed' && ai.t <= 0) { ai.mode = 'walk'; ai.t = rndRange(c.s, 1.4, 2.2) }
}

function king(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const s = c.s
  const h = s.hero
  const p2 = ai.phase === 2
  if (typeof ai.ang !== 'number') { ai.ang = 0; ai.shards = 15; ai.fire = 2.5; ai.tx = e.x; ai.ty = e.y; ai.mode = 'float'; ai.phase = ai.phase === 2 ? 2 : 1 }
  ai.ang = (ai.ang as number) + dt * (p2 ? 2.5 : 1.6)
  const room = cellRect(c.info, e.cell)
  if (ai.mode === 'float') {
    const dx = (ai.tx as number) - e.x
    const dy = (ai.ty as number) - e.y
    const d = Math.hypot(dx, dy)
    if (d < 0.2 || ai.t <= 0) {
      ai.tx = rndRange(s, room.x + 3.5, room.x + room.w - 3.5)
      ai.ty = rndRange(s, room.y + 3, room.y + room.h - 4)
      ai.t = 3
    } else {
      const sp = p2 ? 2.2 : 1.5
      e.x += (dx / d) * Math.min(d, sp * dt)
      e.y += (dy / d) * Math.min(d, sp * dt)
    }
    ai.fire = (ai.fire as number) - dt
    if ((ai.fire as number) <= 0.5 && ai.tell <= 0 && (ai.fire as number) > 0) ai.tell = 0.5
    if ((ai.fire as number) <= 0) {
      ai.fire = p2 ? 2.1 : 3.1
      const vol = ((ai.vol as number) ?? 0) + 1
      ai.vol = vol
      if (p2 && vol % 2 === 0) {
        const a = Math.atan2(h.y - e.y, h.x - e.x)
        for (const o of [-0.28, 0, 0.28]) shoot(c, e, 'spark', Math.cos(a + o) * 6.5, Math.sin(a + o) * 6.5, 0.26, 3)
      } else {
        const n = p2 ? 10 : 8
        const off = rnd(s) * Math.PI
        for (let i = 0; i < n; i++) {
          const a = off + (i / n) * Math.PI * 2
          shoot(c, e, 'spark', Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0.26, 3.5)
        }
      }
    }
    if ((ai.shards as number) === 0) {
      ai.mode = 'down'
      ai.t = p2 ? 3 : 3.6
      s.shake = Math.max(s.shake, 0.25)
      c.ev.push({ type: 'boom', x: e.x, y: e.y + 0.6 })
    }
    if (p2 && !ai.summoned) {
      ai.summoned = true
      for (const [ox, oy] of [[-4, 1], [4, 1]] as const) {
        s.map.enemies.push(spawnEnemy(`king.bat${ox}`, 'bat', clamp(e.x + ox, room.x + 2, room.x + room.w - 2), clamp(e.y + oy, room.y + 2, room.y + room.h - 2), 'down', e.cell))
      }
    }
    return
  }
  if (ai.mode === 'down') {
    if (ai.t <= 0) { ai.mode = 'rise'; ai.t = 0.7; ai.tell = 0.7 }
    return
  }
  if (ai.mode === 'rise' && ai.t <= 0) {
    ai.shards = 15
    ai.mode = 'float'
    ai.fire = 1.6
    ai.t = 0
  }
}

/** Break any king shard within `r` of (x, y). Returns true if one broke. */
export function breakShards(c: Ctx, x: number, y: number, r: number): boolean {
  let broke = false
  for (const e of c.s.map.enemies) {
    if (e.kind !== 'king' || e.dead || e.ai.mode !== 'float') continue
    for (let i = 0; i < 4; i++) {
      const bits = e.ai.shards as number
      if (!(bits & (1 << i))) continue
      const p = shardPos(e, i)
      if (Math.hypot(p.x - x, p.y - y) < r + SHARD_R) {
        e.ai.shards = bits & ~(1 << i)
        c.ev.push({ type: 'hit', x: p.x, y: p.y, kind: 'king', killed: false })
        c.ev.push({ type: 'hitStop', ms: 40 })
        broke = true
      }
    }
  }
  return broke
}

export { hitEnemy }

// ---------------------------------------------------------------------------
// The Wildwood's small fry
// ---------------------------------------------------------------------------

/** Static hound: circles at a distance, opens its head, lunges where you stood. */
function hound(c: Ctx, e: Enemy, dt: number) {
  if (e.tough) { toughHound(c, e, dt); return }
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'lunge') {
    const hit = walk(c, e, ai.vx as number, ai.vy as number, dt, true)
    if (hit || ai.t <= 0) { ai.mode = 'rest'; ai.t = rndRange(c.s, 0.5, 0.9) }
    return
  }
  if (ai.mode === 'tell') {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (ai.t <= 0) {
      const d = heroDist(c, e) || 1
      ai.vx = ((h.x - e.x) / d) * 10
      ai.vy = ((h.y - e.y) / d) * 10
      ai.mode = 'lunge'
      ai.t = 0.36
    }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) { ai.mode = 'prowl'; ai.t = rndRange(c.s, 1.2, 2.2) } return }
  prowl(c, e, dt, 0.42)
}

/** The hound's prowl: wandering until it sees the hero, then round him; its time up and near enough, a tell of `tell` s. */
function prowl(c: Ctx, e: Enemy, dt: number, tell: number) {
  const ai = e.ai
  const h = c.s.hero
  const grace = (ai.grace as number | undefined) ?? 0
  if (grace > 0) ai.grace = grace - dt
  if (!seesHero(c, e, 8)) {
    const v = dirVec(e.dir)
    if (walk(c, e, v.x * 1.5, v.y * 1.5, dt) || ai.t <= 0) { e.dir = pick(c.s, DIRS); ai.t = rndRange(c.s, 0.8, 1.6) }
    return
  }
  // Prowl: keep ~3 tiles off, sidestepping round the hero.
  const dx = e.x - h.x
  const dy = e.y - h.y
  const d = Math.hypot(dx, dy) || 1
  const side = (ai.side as number) || (rnd(c.s) < 0.5 ? -1 : 1)
  ai.side = side
  const radial = (3 - d) * 1.6
  const vx = (dx / d) * radial + (-dy / d) * side * 2.4
  const vy = (dy / d) * radial + (dx / d) * side * 2.4
  if (walk(c, e, vx, vy, dt)) ai.side = -side
  e.dir = toDir(-dx, -dy, e.dir)
  if (ai.t <= 0 && d < 5.5 && grace <= 0) {
    ai.mode = 'tell'
    ai.t = tell
    ai.tell = tell
    c.ev.push({ type: 'bark', x: e.x, y: e.y })
  }
}

// ---------------------------------------------------------------------------
// Tough foes (`TOUGH`): a sentry or a hound whose mark says so
// ---------------------------------------------------------------------------

/**
 * A tough foe's clocks, which run whatever is done to it, so the blade cannot hold it open: a stun ends on time (and
 * the next one is shrugged off for a while), and so does the rest after its strike, even while it reels. Shut again,
 * it stops reeling: its poise is back.
 */
function toughClocks(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const shrug = (ai.shrug as number | undefined) ?? 0
  if (shrug > 0) ai.shrug = Math.max(0, shrug - dt)
  const open = toughOpen(e)
  if (open && ((ai.took as number | undefined) ?? 0) >= TOUGH.take) {
    // It has taken what one opening gives: it shakes itself shut, stunned or spent, and starts afresh.
    if (e.stun > 0) { e.stun = 0; ai.shrug = TOUGH.shrug }
    shutAgain(c, e)
    ai.tell = 0
  } else if (e.stun > 0) {
    e.stun = Math.max(0, e.stun - dt)
    // Over: it shrugs the next one off a while, and starts its strike afresh, never striking without a full tell.
    if (e.stun === 0) {
      ai.shrug = TOUGH.shrug
      ai.mode = e.kind === 'hound' ? 'prowl' : 'stalk'
      ai.t = TOUGH.pause
      ai.tell = 0
      ai.again = false
      ai.took = 0
    }
  } else if (open && (e.knock || (e.stagger ?? 0) > 0)) {
    // (Standing, the brain counts this time itself.)
    ai.t -= dt
    if (ai.t <= 0) shutAgain(c, e)
  }
  if (open && !toughOpen(e)) e.stagger = 0
}

/** The opening is over: back to the stalk or the prowl. */
function shutAgain(c: Ctx, e: Enemy) {
  const hound = e.kind === 'hound'
  e.ai.again = false
  e.ai.took = 0
  e.ai.mode = hound ? 'prowl' : 'stalk'
  e.ai.t = hound ? rndRange(c.s, 1.2, 2.2) : TOUGH.pause
}

/** The end of a tell: the line of the strike is fixed on where the hero stands now, to end `TOUGH.past` beyond. */
function aimStrike(c: Ctx, e: Enemy, speed: number, past: number = TOUGH.past) {
  const ai = e.ai
  const h = c.s.hero
  const d = heroDist(c, e)
  const v = d > 1e-6 ? { x: (h.x - e.x) / d, y: (h.y - e.y) / d } : dirVec(e.dir)
  ai.vx = v.x * speed
  ai.vy = v.y * speed
  ai.t = (d + past) / speed
  // From the side the line is level, to end past where the hero stands left or right of it (never up at a shelf).
  if (c.info.def.kind === 'side') { ai.vx = (Math.sign(h.x - e.x) || dirVec(e.dir).x || 1) * speed; ai.vy = 0; ai.t = (Math.abs(h.x - e.x) + past) / speed }
  ai.tell = 0
}

/** One step along the line, without steering. True when the strike is over: its distance run, or a wall met. */
function strikeOver(c: Ctx, e: Enemy, dt: number): boolean {
  const ai = e.ai
  if (!walk(c, e, ai.vx as number, ai.vy as number, dt, true) && ai.t > 0) return false
  // The last step still strikes: what comes after it may be harmless.
  contact(c, e)
  return true
}

/** The tough sentry: stalks, stands and tells, charges in a straight line, stands spent. */
function toughSentry(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'tell') {
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    ai.tell = Math.max(0, ai.t)
    if (ai.t <= 0) { aimStrike(c, e, TOUGH.charge); ai.mode = 'charge' }
    return
  }
  if (ai.mode === 'charge') {
    if (strikeOver(c, e, dt)) { ai.mode = 'spent'; ai.t = TOUGH.spent }
    return
  }
  if (ai.mode === 'spent') { if (ai.t <= 0) shutAgain(c, e); return }
  if (ai.mode !== 'stalk') shutAgain(c, e)
  ai.t = Math.max(0, ai.t)
  if (!seesHero(c, e, TOUGH.sight)) {
    // Out of sight of him, a sentry's patrol.
    const v = dirVec(e.dir)
    ai.turn = ((ai.turn as number | undefined) ?? 1.2) - dt
    if (walk(c, e, v.x * 1.4, v.y * 1.4, dt) || (ai.turn as number) <= 0) {
      e.dir = pick(c.s, DIRS)
      ai.turn = rndRange(c.s, 1.2, 2.6)
    }
    return
  }
  const d = heroDist(c, e) || 1
  const vx = ((h.x - e.x) / d) * TOUGH.stalk
  const vy = ((h.y - e.y) / d) * TOUGH.stalk
  // (From the side: the full stalk left or right, under a hero who is up on something.)
  walk(c, e, c.info.def.kind === 'side' ? (Math.abs(h.x - e.x) > 0.1 ? Math.sign(h.x - e.x) * TOUGH.stalk : 0) : vx, vy, dt)
  e.dir = toDir(vx, vy, e.dir)
  if (ai.t <= 0 && heroDist(c, e) < TOUGH.range) { ai.mode = 'tell'; ai.t = TOUGH.tell; ai.tell = TOUGH.tell }
}

/**
 * A dark hound's aim, taken as its tell begins: the line is fixed on where the hero stands now, to end
 * `TOUGH.houndPast` beyond (a wall ends it sooner), and the lane it will take is kept for the floor (`lx`, `ly`).
 */
function darkAim(c: Ctx, e: Enemy) {
  const ai = e.ai
  const h = c.s.hero
  aimStrike(c, e, TOUGH.lunge, TOUGH.houndPast)
  e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
  ai.run = ai.t
  ai.t = ai.tell = DARK_HOUND.tell
  darkLane(c, e)
}

/** Where the aimed lunge will end from where the hound stands (a blast may have shoved it). */
function darkLane(c: Ctx, e: Enemy) {
  const ai = e.ai
  const vx = ai.vx as number
  const vy = ai.vy as number
  const end = lineEnd(c, e, vx / TOUGH.lunge, vy / TOUGH.lunge, (ai.run as number) * TOUGH.lunge)
  ai.lx = end.x
  ai.ly = end.y
}

/** The tough hound: the hound's prowl and tell, two lunges with a short second tell between, then a long rest. A dark one (`DARK_HOUND`) aims as each tell begins, and both tells are long. */
function toughHound(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  if (ai.mode === 'lunge') {
    if (!strikeOver(c, e, dt)) return
    if (ai.again) { ai.again = false; ai.mode = 'rest'; ai.t = TOUGH.spent; return }
    ai.again = true
    ai.mode = 'tell'
    ai.t = TOUGH.retell
    ai.tell = TOUGH.retell
    if (e.dark) darkAim(c, e)
    c.ev.push({ type: 'bark', x: e.x, y: e.y })
    return
  }
  if (ai.mode === 'tell') {
    ai.tell = Math.max(0, ai.t)
    if (e.dark) {
      darkLane(c, e)
      if (ai.t <= 0) { ai.mode = 'lunge'; ai.t = ai.run as number; ai.tell = 0 }
      return
    }
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    if (ai.t <= 0) { aimStrike(c, e, TOUGH.lunge, TOUGH.houndPast); ai.mode = 'lunge' }
    return
  }
  if (ai.mode === 'rest') { if (ai.t <= 0) shutAgain(c, e); return }
  // (Born 'idle': its first time up is the one it was spawned with.)
  ai.mode = 'prowl'
  prowl(c, e, dt, TOUGH.houndTell)
  if (e.dark && (e.ai.mode as string) === 'tell') darkAim(c, e)
}

/** Lab drone: hovers in a slow figure eight; lined up with the hero it fires a pellet (send it back). */
function drone(c: Ctx, e: Enemy, dt: number) {
  const ai = e.ai
  const h = c.s.hero
  ai.ph = ((ai.ph as number) ?? rnd(c.s) * 6) + dt
  const ph = ai.ph as number
  if (ai.mode === 'aim') {
    if (ai.t <= 0) {
      const v = dirVec(e.dir)
      shoot(c, e, 'pellet', v.x * 7, v.y * 7)
      ai.mode = 'cool'
      ai.t = 1.3
    }
    return
  }
  const tx = e.home.x + Math.sin(ph * 0.9) * 2.2
  const ty = e.home.y + Math.sin(ph * 1.8) * 1.1
  walk(c, e, (tx - e.x) * 2, (ty - e.y) * 2, dt)
  if (ai.mode === 'cool' && ai.t > 0) return
  ai.mode = 'hover'
  const dx = h.x - e.x
  const dy = h.y - e.y
  if ((Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5) && seesHero(c, e, 8)) {
    e.dir = toDir(dx, dy, e.dir)
    ai.mode = 'aim'
    ai.t = 0.45
    ai.tell = 0.45
  }
}
