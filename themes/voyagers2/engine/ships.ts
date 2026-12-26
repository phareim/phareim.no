/**
 * Space Voyagers II: ships in the world: making them, finding them, and what
 * a hit does. Damage goes through the shield on the side it came from (front
 * or back), then the armour on that side (front, back, left, right), then the
 * core; the core gone and the ship is lost (DESIGN.md, "Damage").
 */
import { BOSS, SHIPS, TACTICS } from './balance.ts'
import { makeControls } from './flight.ts'
import { q4, qCopyTo, unrotateTo, subTo, v3, copyTo, normTo, rotateTo, addTo, dist } from './math.ts'
import type { Q4, V3 } from './math.ts'
import type { Ai, AiMode, GameEvent, Ship, ShipKind, Side, Turret, World } from './types.ts'

export function shipAt(w: World, id: number): Ship | null {
  if (id < 0) return null
  for (const s of w.ships) if (s.id === id) return s
  return null
}

/** Alive and in the fight: not dead, not escaped. */
export function live(s: Ship | null): s is Ship {
  return s !== null && s.dead === 0 && !s.gone
}

export function emit(w: World, e: GameEvent): void {
  w.events.push(e)
}

export function makeAi(mode: AiMode, skill: number, nerve = 0.6): Ai {
  return {
    mode, t: 0, think: 0, aim: v3(), err: v3(), leader: -1, slot: v3(), skill, nerve, order: null, out: makeControls(),
  }
}

export interface SpawnOpts {
  name?: string
  pilot?: string
  ai?: AiMode | null
  skill?: number
  nerve?: number
  role?: Ship['role']
  speed?: number
}

export function spawnShip(w: World, kind: ShipKind, side: Side, pos: V3, q: Q4 = q4(), o: SpawnOpts = {}): Ship {
  const k = SHIPS[kind]
  const turrets: Turret[] = (k.turrets ?? []).map(t => {
    const dir = normTo(v3(), v3(t.dir[0], t.dir[1], t.dir[2]))
    return { at: v3(t.at[0], t.at[1], t.at[2]), dir, cone: t.cone, aim: copyTo(v3(), dir), cool: 0, target: -1, hp: 1 }
  })
  const s: Ship = {
    id: w.nextId++,
    kind,
    side,
    name: o.name ?? k.label,
    pilot: o.pilot ?? '',
    pos: copyTo(v3(), pos),
    vel: v3(),
    q: qCopyTo(q4(), q),
    rate: v3(),
    speed: o.speed ?? k.cruise,
    cruise: k.cruise,
    fuel: 1,
    burning: false,
    shieldF: k.shield,
    shieldB: k.shield,
    armour: { f: k.armour, b: k.armour, l: k.armour, r: k.armour },
    core: k.core,
    energy: 1,
    gunCool: 0,
    gunSide: 1,
    missiles: k.missiles,
    missileCool: 0,
    lock: 0,
    decoys: k.decoys,
    target: -1,
    sinceHit: 9999,
    lastHitBy: -1,
    turrets,
    ai: o.ai ? makeAi(o.ai, o.skill ?? 0.5, o.nerve ?? 0.6) : null,
    dead: 0,
    gone: false,
    role: o.role ?? '',
    r: k.r,
    kills: 0,
    parent: -1,
    mount: v3(),
    torps: 0,
    bossPhase: kind === 'parmesan' || kind === 'outlet' || kind === 'buffet' || (kind === 'pigeon' && side === 'them') ? 1 : 0,
    bossState: '',
    bossTimer: 0,
    rattled: 0,
    hitByPlayerAt: -9999,
  }
  w.ships.push(s)
  // A big ship's guns are ships of their own, fixed to its hull: they can be targeted and shot off.
  for (const m of k.mounts ?? []) {
    const at = v3(m.at[0], m.at[1], m.at[2])
    const t = spawnShip(w, 'turret', side, addTo(v3(), s.pos, rotateTo(v3(), s.q, at)), s.q, { name: s.name + ' GUN' })
    t.parent = s.id
    copyTo(t.mount, at)
    const dir = normTo(v3(), v3(m.dir[0], m.dir[1], m.dir[2]))
    copyTo(t.turrets[0]!.dir, dir)
    copyTo(t.turrets[0]!.aim, dir)
  }
  return s
}

/** Fix a ship to another at a point of its hull (the Hut's vent). */
export function attach(s: Ship, parent: Ship, at: V3): void {
  s.parent = parent.id
  copyTo(s.mount, at)
  placeAttached(s, parent)
}

export function placeAttached(s: Ship, parent: Ship): void {
  rotateTo(s.pos, parent.q, s.mount)
  addTo(s.pos, s.pos, parent.pos)
  qCopyTo(s.q, parent.q)
  copyTo(s.vel, parent.vel)
}

const LOCAL = v3()
const REL = v3()

export type HitSide = 'f' | 'b' | 'l' | 'r'

/** Which side of `s` a hit from `from` lands on. */
export function sideOf(s: Ship, from: V3): HitSide {
  subTo(REL, from, s.pos)
  unrotateTo(LOCAL, s.q, REL)
  // The nose is -z: a source with negative local z is in front.
  const ax = Math.abs(LOCAL.x), az = Math.abs(LOCAL.z)
  if (az >= ax) return LOCAL.z < 0 ? 'f' : 'b'
  return LOCAL.x < 0 ? 'l' : 'r'
}

export interface HitResult {
  /** Points the shield took, the armour took, the core took. */
  shield: number
  armour: number
  core: number
  side: HitSide
  killed: boolean
}

/** True when at least one friendly combat wingman is flanking close enough to project Shield Wall. */
export function hasWallWingman(w: World, me: Ship): boolean {
  for (const s of w.ships) {
    if (!live(s) || s.side !== me.side || s.id === me.id || s.parent >= 0 || SHIPS[s.kind].capital || s.role === 'protect') continue
    if (dist(s.pos, me.pos) <= TACTICS.wallRange) return true
  }
  return false
}

/**
 * Hurt `s` by `dmg` from a point `from` (where the shot came from), done by
 * ship `by`. Returns what was taken where; emits the hit and, when it is
 * the last, the kill. A ship that is already dead takes nothing.
 */
export function hurt(w: World, s: Ship, dmg: number, from: V3, by: number, at: V3 = s.pos, pierce = false): HitResult {
  const res: HitResult = { shield: 0, armour: 0, core: 0, side: 'f', killed: false }
  if (!live(s) || dmg <= 0) return res
  const k = SHIPS[s.kind]
  // Exposed cooling vents / weak spots take amplified damage and pierce residual shield flicker.
  const exposed = s.bossState === 'exposed'
  const walled = s.id === w.player && w.wallTicks > 0 && hasWallWingman(w, s)
  const effectiveDmg = exposed ? Math.round(dmg * BOSS.exposedMult) : walled ? Math.max(1, Math.round(dmg * TACTICS.wallDmgMult)) : dmg
  // A big ship takes damage as one pool (the front shield, the front armour, the core): a strike is
  // counted in torpedoes, wherever they land.
  const side = k.capital || k.fixed ? 'f' : sideOf(s, from)
  res.side = side
  let left = effectiveDmg
  const front = side !== 'b'
  // The shield on the side the hit comes from; left and right hits share the front shield's
  // half that faces them: half on each.
  if (pierce || exposed) {
    // A torpedo (or an exposed weak-spot hit) goes through the shield.
  } else if (side === 'f' || side === 'b') {
    const take = Math.min(left, front ? s.shieldF : s.shieldB)
    if (front) s.shieldF -= take; else s.shieldB -= take
    left -= take; res.shield = take
  } else {
    const half = left / 2
    const tf = Math.min(half, s.shieldF), tb = Math.min(half, s.shieldB)
    s.shieldF -= tf; s.shieldB -= tb
    left -= tf + tb; res.shield = tf + tb
  }
  if (left > 0) {
    const take = Math.min(left, s.armour[side])
    s.armour[side] -= take
    left -= take; res.armour = take
  }
  if (left > 0) {
    const take = Math.min(left, s.core)
    s.core -= take
    res.core = take
  }
  s.sinceHit = 0
  s.lastHitBy = by
  if (by === w.player) s.hitByPlayerAt = w.tick
  emit(w, { type: res.armour > 0 || res.core > 0 ? 'armourHit' : 'shieldHit', a: s.id, b: by, pos: copyTo(v3(), at), value: effectiveDmg, kind: side })
  if (s.core <= 0) {
    res.killed = true
    kill(w, s, by)
  }
  return res
}

/** The ship is lost: it explodes (and its pilot ejects, in this game, always). */
export function kill(w: World, s: Ship, by: number): void {
  if (s.dead > 0) return
  s.dead = 1
  s.core = 0
  const killer = shipAt(w, by)
  if (killer && killer.side !== s.side) killer.kills++
  emit(w, { type: 'kill', a: s.id, b: by, kind: s.kind, pos: copyTo(v3(), s.pos), value: SHIPS[s.kind].points })
}

/** Fractions for the damage display: shield f/b, armour f/b/l/r and the core, each 0..1. */
export function condition(s: Ship): { sf: number; sb: number; af: number; ab: number; al: number; ar: number; core: number } {
  const k = SHIPS[s.kind]
  return {
    sf: k.shield ? s.shieldF / k.shield : 0,
    sb: k.shield ? s.shieldB / k.shield : 0,
    af: s.armour.f / k.armour,
    ab: s.armour.b / k.armour,
    al: s.armour.l / k.armour,
    ar: s.armour.r / k.armour,
    core: s.core / k.core,
  }
}

/** How whole a ship is, 0..1: armour and core together (shields left out). */
export function wholeness(s: Ship): number {
  const k = SHIPS[s.kind]
  const a = s.armour
  // A big ship's damage is one pool: its front armour and its core.
  if (k.capital || k.fixed) return (a.f + s.core) / (k.armour + k.core)
  return (a.f + a.b + a.l + a.r + s.core) / (k.armour * 4 + k.core)
}
