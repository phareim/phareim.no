/**
 * Capsules and rings. Capsules are the models in models/capsules.ts, one
 * of each type per pool slot (built up front); fly through one to take it
 * (arsenal.ts `applyCapsule`). Silver rings heal; gold rings sit off the
 * easy line, heal more, and three in one sector pay ALL GOLD.
 */
import { HP_MAX, heal, laneY } from '../balance'
import {
  CAPSULES, applyCapsule, collectRing, completeRingGate, enterWarpRing, pickCapsule, shieldUp, type CapsuleType,
} from '../arsenal'
import { CAPSULE_IDS, createCapsule, createRing, CAPSULE_INFO, type CapsuleModel, type RingModel } from '../models/capsules'
import { P, eachLight } from '../models/core'
import { SPAWN_Z, addScore, clamp, live, rand, triggerHitStop, type Ctx } from './ctx'

export interface Pickups {
  /** A capsule at world (x, y, z); `type` null picks one by need. */
  capsule(type: CapsuleType | null, x: number, y: number, z?: number): void
  /** A ring at normalised (xn, yn). */
  ring(xn: number, yn: number, gold: boolean, z?: number): void
  /** Hidden prismatic warp ring at normalised (xn, yn). */
  warpRing(xn: number, yn: number, z?: number): void
  ringGate(xs: readonly number[], ys: readonly number[], spacing: number): void
  update(dt: number): void
  clear(): void
  lights(add: (x: number, y: number, z: number, r: number, color: string, a: number) => void): void
  /** Visible capsules, for the HUD letter badge. */
  eachCapsule(cb: (x: number, y: number, z: number, type: CapsuleType, model: CapsuleModel) => void): void
  /** Visible warp rings, for the HUD WARP marker. */
  eachWarpRing(cb: (x: number, y: number, z: number) => void): void
  readonly count: number
}

const CAPSULE_SLOTS = 4
const SILVER = 12
const GOLD = 3
const WARP_SLOTS = 2
const PICK_R = 2.4

interface CapSlot { models: Record<CapsuleType, CapsuleModel>; active: boolean; type: CapsuleType; x: number; y: number; z: number }
interface RingSlot { m: RingModel; kind: 'silver' | 'gold' | 'warp'; active: boolean; x: number; y: number; z: number; flash: number; gateId: number }

export function createPickups(ctx: Ctx): Pickups {
  const caps: CapSlot[] = []
  for (let i = 0; i < CAPSULE_SLOTS; i++) {
    const models = {} as Record<CapsuleType, CapsuleModel>
    for (const t of CAPSULE_IDS) {
      const m = createCapsule(t)
      m.root.visible = false
      ctx.scene.add(m.root)
      models[t] = m
    }
    caps.push({ models, active: false, type: 'laser', x: 0, y: 0, z: 0 })
  }
  const rings: RingSlot[] = []
  for (let i = 0; i < SILVER + GOLD + WARP_SLOTS; i++) {
    const kind = i < SILVER ? 'silver' : i < SILVER + GOLD ? 'gold' : 'warp'
    const m = createRing(kind)
    m.root.visible = false
    ctx.scene.add(m.root)
    rings.push({ m, kind, active: false, x: 0, y: 0, z: 0, flash: 0, gateId: 0 })
  }
  let count = 0
  let nextGateId = 1
  let gateIdActive = 0
  let gateTotal = 0
  let gateHit = 0
  let gateBroken = false

  function need(): CapsuleType {
    let down = 0
    for (const m of ctx.squad.members) if (!m.alive) down++
    return pickCapsule({ hp: ctx.hp, bombs: ctx.arsenal.bombs, laser: ctx.arsenal.laser, wingsDown: down, shieldOn: shieldUp(ctx.arsenal) })
  }

  function takeCapsule(c: CapSlot) {
    c.active = false
    c.models[c.type].root.visible = false
    count--
    const info = CAPSULE_INFO[c.type]
    ctx.fx.sparks(c.x, c.y, c.z, info.color, 30, 12)
    ctx.fx.sparks(c.x, c.y, c.z, P.white, 12, 8)
    ctx.fx.wave(c.x, c.y, c.z, info.color)
    ctx.flash = Math.max(ctx.flash, 0.35)
    ctx.flashColor = info.color
    if (!live(ctx)) return
    const r = applyCapsule(ctx.arsenal, c.type)
    addScore(ctx, r.score * ctx.mult)
    if (r.respawnWing && ctx.squad.reviveAll() > 0) ctx.story.cue('wing:rally')
    if (r.cue) ctx.story.cue(r.cue)
    const a = ctx.arsenal
    const label = c.type === 'laser' ? ['TWIN', 'TWIN+', 'HYPER'][a.laser - 1]! : c.type === 'bomb' ? `NOVA BOMB ${a.bombs}` : CAPSULES[c.type].name
    ctx.out.toast(label)
    ctx.sfx.powerup()
    ctx.run.arsenalDirty()
  }

  function takeRing(r: RingSlot) {
    r.flash = 1
    if (r.kind === 'warp') {
      ctx.fx.sparks(r.x, r.y, r.z, P.cyan, 34, 15)
      ctx.fx.sparks(r.x, r.y, r.z, P.hot, 24, 13)
      ctx.fx.wave(r.x, r.y, -12, P.cyan, 1.8)
      ctx.flash = Math.max(ctx.flash, 0.65)
      ctx.flashColor = P.cyan
      ctx.shake = Math.max(ctx.shake, 0.5)
      triggerHitStop(ctx, 0.045)
      if (!live(ctx)) return
      const res = enterWarpRing(ctx.arsenal, ctx.thrustMode === 'boost')
      addScore(ctx, res.score)
      if (ctx.hp < HP_MAX) {
        ctx.hp = heal(ctx.hp, res.heal)
        ctx.out.health(ctx.hp, HP_MAX)
      }
      // Threading a Warp Ring during travel opens the secret PHANTOM BELT detour!
      if (ctx.phase === 'travel' && !ctx.phantom.active && ctx.phantom.enter()) {
        ctx.run.arsenalDirty()
        return
      }
      ctx.env.slipstreamPulse()
      ctx.enemies.spawnAceSquadron()
      ctx.story.cue(res.cue)
      ctx.out.toast(`SLIPSTREAM WARP · +${res.score}`)
      ctx.sfx.warp()
      ctx.run.arsenalDirty()
      return
    }
    const gold = r.kind === 'gold'
    ctx.fx.sparks(r.x, r.y, r.z, gold ? P.gold : P.lavender, 26, 12)
    ctx.flash = Math.max(ctx.flash, gold ? 0.45 : 0.3)
    ctx.flashColor = gold ? P.gold : P.pink
    if (!live(ctx)) return
    const res = collectRing(ctx.arsenal, gold ? 'gold' : 'silver')
    const boostBonus = gold && ctx.thrustMode === 'boost' ? 1.5 : 1
    addScore(ctx, Math.round(res.score * (gold ? boostBonus : ctx.mult)))
    if (ctx.hp < HP_MAX) {
      ctx.hp = heal(ctx.hp, res.heal)
      ctx.out.health(ctx.hp, HP_MAX)
    }
    if (res.cue) ctx.story.cue(res.cue)
    if (gold) {
      ctx.out.toast(res.cue === 'gold:all' ? 'ALL GOLD · +3000' : `GOLD RING ${ctx.arsenal.gold}/3`)
      if (res.cue === 'gold:all') {
        const anyDown = ctx.squad.members.some(m => !m.alive)
        ctx.pickups.capsule(anyDown ? 'wing' : 'overdrive', clamp(ctx.player.x, -ctx.laneX * 0.6, ctx.laneX * 0.6), clamp(ctx.player.y, 0.5, 4.5), -95)
      }
      ctx.run.arsenalDirty()
    } else if (r.gateId !== 0 && r.gateId === gateIdActive && !gateBroken) {
      gateHit++
      if (gateHit >= gateTotal) {
        gateIdActive = 0
        const bonus = completeRingGate(ctx.arsenal)
        addScore(ctx, bonus.score)
        if (ctx.hp < HP_MAX) {
          ctx.hp = heal(ctx.hp, bonus.heal)
          ctx.out.health(ctx.hp, HP_MAX)
        }
        ctx.out.toast(`PERFECT GATE · +${bonus.score}`)
        ctx.story.cue(bonus.cue)
        ctx.enemies.spawnAceSquadron()
        ctx.sfx.warp()
        ctx.run.arsenalDirty()
      }
    }
    ctx.sfx.ring()
  }

  function spawnRing(kind: 'silver' | 'gold' | 'warp', xn: number, yn: number, z = SPAWN_Z - rand(0, 20), gateId = 0) {
    let r: RingSlot | null = null
    for (const v of rings) if (v.kind === kind && !v.active) { r = v; break }
    if (!r) return
    r.active = true
    r.x = xn * ctx.laneX
    r.y = laneY(yn)
    r.z = z
    r.flash = 0
    r.gateId = gateId
    r.m.root.visible = true
    r.m.root.scale.setScalar(1)
    r.m.root.position.set(r.x, r.y, r.z)
  }

  function ring(xn: number, yn: number, gold: boolean, z = SPAWN_Z - rand(0, 20)) {
    spawnRing(gold ? 'gold' : 'silver', xn, yn, z, 0)
  }

  function warpRing(xn: number, yn: number, z = SPAWN_Z - rand(0, 20)) {
    spawnRing('warp', xn, yn, z, 0)
  }

  return {
    get count() { return count },
    capsule(type, x, y, z = SPAWN_Z - rand(0, 20)) {
      let c: CapSlot | null = null
      for (const v of caps) if (!v.active) { c = v; break }
      if (!c) return
      c.type = type ?? need()
      c.active = true
      c.x = x; c.y = y; c.z = z
      const m = c.models[c.type]
      m.root.visible = true
      m.root.position.set(x, y, z)
      count++
    },
    ring,
    warpRing,
    ringGate(xs, ys, spacing) {
      gateIdActive = nextGateId++
      gateTotal = xs.length
      gateHit = 0
      gateBroken = false
      for (let i = 0; i < xs.length; i++) spawnRing('silver', xs[i]!, ys[i]!, SPAWN_Z - i * spacing, gateIdActive)
    },
    update(dt) {
      const ws = ctx.worldSpeed
      const p = ctx.player
      const t = ctx.now
      for (const c of caps) {
        if (!c.active) continue
        const pz = c.z
        c.z += ws * dt
        const m = c.models[c.type]
        m.root.position.set(c.x, c.y, c.z)
        m.animate(t, dt)
        if (pz < 0 && c.z >= 0 && p.visible && !ctx.over) {
          const dx = p.x - c.x, dy = p.y - c.y
          if (dx * dx + dy * dy < PICK_R * PICK_R) { takeCapsule(c); continue }
        }
        if (c.z > 3) { c.active = false; m.root.visible = false; count-- }
      }
      for (const r of rings) {
        if (!r.active) continue
        const pz = r.z
        r.z += ws * dt
        r.m.root.position.set(r.x, r.y, r.z)
        r.m.animate(t, dt)
        if (r.flash > 0) {
          r.flash = Math.max(0, r.flash - dt * 2.5)
          r.m.root.scale.setScalar(1 + r.flash * 0.9)
        }
        const pickR = r.kind === 'warp' ? 2.75 : 2.2
        if (pz < 0 && r.z >= 0 && r.flash <= 0 && p.visible && !ctx.over) {
          const dx = p.x - r.x, dy = p.y - r.y
          if (dx * dx + dy * dy < pickR * pickR) takeRing(r)
          else if (r.gateId !== 0 && r.gateId === gateIdActive) gateBroken = true
        }
        if (r.z > 3 && r.flash <= 0) { r.active = false; r.m.root.visible = false }
      }
    },
    clear() {
      for (const c of caps) { c.active = false; c.models[c.type].root.visible = false }
      count = 0
      gateIdActive = 0
      for (const r of rings) { r.active = false; r.m.root.visible = false }
    },
    lights(add) {
      for (const c of caps) if (c.active) eachLight(c.models[c.type].lights, add)
      for (const r of rings) if (r.active) eachLight(r.m.lights, add)
    },
    eachCapsule(cb) {
      for (const c of caps) if (c.active) cb(c.x, c.y, c.z, c.type, c.models[c.type])
    },
    eachWarpRing(cb) {
      for (const r of rings) if (r.active && r.kind === 'warp' && r.flash <= 0) cb(r.x, r.y, r.z)
    },
  }
}
