/**
 * The squad: three wingmen from `squadFor(callsign)` (HERON, BISON, DINGO,
 * or a reserve for a pilot who shares the player's animal), each flying
 * its WINGMEN slot on its own brain (wingmanAi.ts, stepped together with
 * `stepSquad` so they spread over targets). Own hull, death, respawn and
 * callouts; they draw part of the Hollow's aimed fire (`pickAggroTarget`)
 * and fire through the shared laser pool. The W capsule revives everyone.
 * Set pieces can take one over (Dingo's trouble).
 */
import * as THREE from 'three'
import { WINGMEN, WING_INVULN, pickAggroTarget, type WingId, type WingProfile } from '../balance'
import {
  FORMATION_VOLLEY, WING_ASSIST, applyWingAssist, canTriggerFormationVolley,
  formationVolleyBeamActive, formationVolleyPos, wingFireMul,
} from '../arsenal'
import { createWingAi, stepSquad, turnRate, type SquadMember, type WingAi, type WingStep } from '../wingmanAi'
import { buildWingShip, WING_TRIMS, type WingShipModel } from '../models/allies'
import { P, eachLight, geo, glowMat, mesh } from '../models/core'
import { SHADOW_TARGET_ID } from './phantom'
import { LANE_Y_HI, LANE_Y_LO, addScore, clamp, live, triggerHitStop, type Ctx, type SquadHud } from './ctx'

export interface WingMember {
  id: WingId
  slot: number
  prof: WingProfile
  model: WingShipModel
  ai: WingAi
  hp: number
  alive: boolean
  respawnT: number
  invulnUntil: number
  fireT: number
  x: number
  y: number
  z: number
  /** A set piece flies this one (Dingo's trouble): it heads for (tx, ty, tz). */
  trouble: boolean
  /** Low-hull SOS rescue window: killing a threat near this wingman pays a rescue + assist. */
  sos: boolean
  assistCool: number
  assistFlashT: number
  /** Heron Ace Sweep railgun burst counter. */
  sweepLeft: number
  sweepT: number
  /** Synchronized emerald/gold V-formation finisher beam group attached to ship nose. */
  volleyBeam: THREE.Group
  tx: number
  ty: number
  tz: number
}

export interface Squad {
  readonly members: WingMember[]
  /** Ids of the wingmen flying right now (slot order). */
  readonly aliveIds: WingId[]
  readonly volleyActive: boolean
  setup(ids: readonly WingId[]): void
  reset(): void
  update(dt: number): void
  /** Trigger the rare ALL-RANGE FORMATION VOLLEY (returns false if conditions not met unless forced). */
  triggerVolley(force?: boolean): boolean
  damage(slot: number, dmg: number): void
  /** A blast at (x, y, z): every wingman inside `r` takes `dmg`. */
  blast(x: number, y: number, z: number, r: number, dmg: number): void
  kill(slot: number): void
  /** The W capsule: every downed wingman back at full hull. Returns how many. */
  reviveAll(): number
  /** Player scored a kill at (x, y, z): triggers SOS wingman rescues & signature assists. */
  onPlayerKill(x: number, y: number, z: number): void
  /** Dingo rescued from his set-piece chasers: tangible combat payoff. */
  dingoSavedReward(): void
  /** Who an aimed shot goes for: a wing slot, or −1 for the player. */
  aggro(): number
  slotOf(id: WingId): number
  /** A wingman scored a kill (story: Heron counts). */
  credit(slot: number): void
  lights(add: (x: number, y: number, z: number, r: number, color: string, a: number) => void): void
  /** Trim colour of a slot. */
  trim(slot: number): string
  /** Something the HUD shows changed (a set piece took a wingman). */
  touch(): void
}

const CALLOUT_GAP = 2.6
/** The wing ships fly a little smaller and further ahead than their
 * WINGMEN slot depth, so none sits between the camera and the lead. */
const WING_SCALE = 0.72
const WING_Z_SHIFT = -3
const WING_X_SCALE = 1.3
const HUNT_Z = -16
/** On travel the wingmen fire this much slower than their profile (the
 * profile rate is the boss-fight rate bosses.ts counts on): the player
 * gets most kills. */
const TRAVEL_FIRE_SLOW = 2.2
const TRAVEL_FIRE_Z = -45

/** The formation slot in the scene: the WINGMEN slot spread a little wider and never behind the lead. */
function slotX(p: WingProfile) { return p.slot.x * WING_X_SCALE }
function slotY(p: WingProfile) { return Math.max(p.slot.y, -0.6) }
function slotZ(p: WingProfile) { return Math.min(p.slot.z + WING_Z_SHIFT, -0.6) }

export function createSquad(ctx: Ctx): Squad {
  const members: WingMember[] = []
  const aliveIds: WingId[] = []
  const stepMembers: SquadMember[] = []
  const stepOf: WingMember[] = []
  const inputs: SquadMember[] = []
  const avoid = { x: 0, y: 0 }
  const loc = { x: 0, y: 0, z: 0 }
  const volleyPos = { x: 0, y: 0, z: 0 }
  const hud: SquadHud[] = []
  let hudDirty = true
  let lastCallout = -10
  let volleyT = 0
  let volleyCool = 0
  let volleyFireT = 0

  function makeVolleyBeam(): THREE.Group {
    const g = new THREE.Group()
    g.position.set(0, 0.06, -2.0)
    // Outer emerald beam lance + inner gold energy core extending straight ahead (−Z)
    mesh(geo('squad/volley-outer', b => { b.box(0, 0, -48, 0.56, 0.42, 96) }), glowMat(P.jade), g)
    mesh(geo('squad/volley-core', b => { b.box(0, 0, -48, 0.24, 0.2, 96) }), glowMat(P.gold), g)
    mesh(geo('squad/volley-hot', b => { b.box(0, 0, -48, 0.1, 0.1, 96) }), glowMat(P.white), g)
    g.visible = false
    return g
  }

  function build(id: WingId, slot: number): WingMember {
    const model = buildWingShip(id)
    model.root.scale.setScalar(WING_SCALE)
    const volleyBeam = makeVolleyBeam()
    model.bank.add(volleyBeam)
    ctx.scene.add(model.root)
    const prof = WINGMEN[id]
    return {
      id, slot, prof, model, ai: createWingAi(id), hp: prof.hp, alive: true, respawnT: 0, invulnUntil: 0, fireT: 0,
      x: slotX(prof), y: slotY(prof), z: slotZ(prof), trouble: false, sos: false, assistCool: 0, assistFlashT: 0,
      sweepLeft: 0, sweepT: 0, volleyBeam, tx: 0, ty: 0, tz: 0,
    }
  }

  function makeInput(m: WingMember): SquadMember {
    return {
      ai: m.ai,
      input: {
        dt: 0, now: 0, buddy: { x: 0, y: 0 }, ship: { x: 0, y: 0, hp: 100 }, formation: { x: 0, y: 0 },
        lane: { xMax: 11, yLo: LANE_Y_LO, yHi: LANE_Y_HI }, targets: ctx.enemies.wingTargets, demo: false,
      },
    }
  }

  function refreshAlive() {
    aliveIds.length = 0
    for (const m of members) if (m.alive) aliveIds.push(m.id)
    hudDirty = true
  }

  function formationX(m: WingMember) { return clamp(ctx.player.x + slotX(m.prof), -ctx.laneX, ctx.laneX) }
  function formationY(m: WingMember) { return clamp(ctx.player.y + slotY(m.prof), LANE_Y_LO, LANE_Y_HI) }

  function respawn(m: WingMember, invuln: number) {
    m.alive = true
    m.hp = m.prof.hp
    m.sos = false
    m.assistFlashT = 0
    m.sweepLeft = 0
    m.volleyBeam.visible = false
    m.x = formationX(m)
    m.y = formationY(m)
    m.z = slotZ(m.prof)
    Object.assign(m.ai, createWingAi(m.id))
    m.invulnUntil = ctx.now + invuln
    m.model.root.visible = true
    m.model.down(false)
    ctx.fx.sparks(m.x, m.y, m.z, WING_TRIMS[m.id][0], 24, 10)
  }

  function triggerAssist(m: WingMember, rescue: boolean) {
    const res = applyWingAssist(ctx.arsenal, m.id)
    m.assistCool = WING_ASSIST.assistCooldown
    m.assistFlashT = 1.6
    hudDirty = true
    if (res.score > 0) addScore(ctx, res.score * ctx.mult)
    if (res.clearBolts) ctx.shots.clearBoltsNear(ctx.player.x, ctx.player.y, -4, 16)
    if (res.chargeFill) ctx.player.fillCharge()
    if (res.railgunShots > 0) { m.sweepLeft = res.railgunShots; m.sweepT = 0 }
    ctx.fx.sparks(m.x, m.y, m.z, WING_TRIMS[m.id][0], 22, 11)
    ctx.fx.flashLight(m.x, m.y, m.z, 5, WING_TRIMS[m.id][0], 0.4)
    ctx.sfx.assist()
    ctx.story.wing(rescue ? 'save' : 'assist', m.slot)
    ctx.out.toast(rescue ? `SAVED ${m.prof.name} · ${res.label}` : `${m.prof.name} · ${res.label}`)
    ctx.run.arsenalDirty()
  }

  function emitHud() {
    hudDirty = false
    for (let i = 0; i < members.length; i++) {
      const m = members[i]!
      const h = hud[i] ?? (hud[i] = { id: m.id, hp: 0, max: 0, alive: true, respawn: 0, trouble: false, sos: false, assist: false })
      h.id = m.id
      h.hp = Math.ceil(m.hp)
      h.max = m.prof.hp
      h.alive = m.alive
      h.respawn = Math.ceil(m.respawnT)
      h.trouble = m.trouble
      h.sos = m.sos
      h.assist = m.assistFlashT > 0
    }
    hud.length = members.length
    ctx.out.squad(hud)
  }

  function say(m: WingMember, step: WingStep) {
    if (!step.sayKey || step.sayKey === 'lock' || step.sayKey === 'hit' || step.sayKey === 'down' || step.sayKey === 'online') return
    if (step.sayKey === 'cover') ctx.story.wing('cover', m.slot)
    if (ctx.now - lastCallout < CALLOUT_GAP || !step.say) return
    lastCallout = ctx.now
    ctx.out.callout(`${m.prof.name} ▶ ${step.say}`)
  }

  function startVolley(force = false): boolean {
    if (!live(ctx)) return false
    if (!force && !canTriggerFormationVolley({
      squad: members.map(m => ({ alive: m.alive, hpFrac: m.prof.hp > 0 ? m.hp / m.prof.hp : 0, trouble: m.trouble, sos: m.sos })),
      killCount: ctx.killCount,
      mult: ctx.mult,
      cooldown: volleyCool,
      active: volleyT > 0,
    })) return false
    if (volleyT > 0) return false
    if (!members.some(m => m.alive)) return false
    volleyT = FORMATION_VOLLEY.duration
    volleyCool = FORMATION_VOLLEY.cooldown
    volleyFireT = 0
    ctx.arsenal.volleys++
    ctx.arsenal.thrust = 1
    ctx.arsenal.thrustDelay = 0
    for (const m of members) {
      if (!m.alive) continue
      m.assistFlashT = FORMATION_VOLLEY.duration
      m.invulnUntil = Math.max(m.invulnUntil, ctx.now + FORMATION_VOLLEY.duration + 0.8)
    }
    hudDirty = true
    ctx.flash = Math.max(ctx.flash, 0.45)
    ctx.flashColor = P.jade
    ctx.shake = Math.max(ctx.shake, 0.45)
    triggerHitStop(ctx, 0.04)
    ctx.sfx.volley()
    ctx.story.cue('squad:volley')
    ctx.out.alert('★ ALL-RANGE FORMATION VOLLEY ★')
    ctx.out.callout('SQUAD ▶ V-FORMATION BEAM SWEEP')
    ctx.run.arsenalDirty()
    return true
  }

  function stepVolleyBeams(m: WingMember, firing: boolean, doDamageTick: boolean) {
    m.volleyBeam.visible = firing
    if (!firing) return
    const pulse = 0.85 + 0.35 * Math.sin(ctx.now * 38 + m.slot * 2.1)
    m.volleyBeam.scale.set(pulse, pulse, 1)
    if (!doDamageTick) return
    const beamCol = m.slot === 1 ? P.gold : P.jade
    ctx.shots.laser(m.x, m.y + 0.06, m.z - 2.2, beamCol, FORMATION_VOLLEY.beamDamage, m.slot, 2)
    ctx.fx.sparks(m.x, m.y + 0.06, m.z - 2.2, beamCol, 3, 5)
    // Beam corridor hits enemies, phantom targets & boss open weak points directly in front of the wingman
    for (const e of ctx.enemies.list) {
      if (!e.active || e.invuln || e.z > m.z || e.z < -130) continue
      if (Math.abs(e.x - m.x) < e.radius + 2.4 && Math.abs(e.y - m.y) < e.radius + 2.8) {
        ctx.enemies.damage(e, FORMATION_VOLLEY.beamDamage, m.slot)
        ctx.fx.sparks(e.x, e.y, e.z, P.gold, 5, 7)
      }
    }
    if (ctx.phantom.locate(SHADOW_TARGET_ID, loc) && Math.abs(loc.x - m.x) < 3.4 && Math.abs(loc.y - m.y) < 3.4) {
      ctx.phantom.laserHit(loc.x, loc.y, loc.z, FORMATION_VOLLEY.beamDamage)
    }
    if (ctx.boss.active) ctx.boss.blast(m.x, m.y, ctx.boss.z, 4.5, FORMATION_VOLLEY.bossDamage, FORMATION_VOLLEY.bossDamage)
    ctx.shots.clearBoltsNear(m.x, m.y, m.z - 14, 14)
  }

  const squad: Squad = {
    members,
    aliveIds,
    get volleyActive() { return volleyT > 0 },
    triggerVolley: startVolley,
    setup(ids) {
      const same = members.length === ids.length && members.every((m, i) => m.id === ids[i])
      if (!same) {
        for (const m of members) {
          ctx.scene.remove(m.model.root)
        }
        members.length = 0
        inputs.length = 0
        ids.forEach((id, i) => {
          const m = build(id, i)
          members.push(m)
          inputs.push(makeInput(m))
        })
      }
      squad.reset()
    },
    reset() {
      for (const m of members) {
        m.trouble = false
        m.sos = false
        m.assistCool = 0
        m.assistFlashT = 0
        m.sweepLeft = 0
        m.volleyBeam.visible = false
        respawn(m, 1.5)
        m.fireT = 0
      }
      lastCallout = -10
      volleyT = 0
      volleyCool = 0
      volleyFireT = 0
      refreshAlive()
    },
    update(dt) {
      const demo = !ctx.started || ctx.over
      const p = ctx.player
      if (volleyCool > 0 && live(ctx)) volleyCool = Math.max(0, volleyCool - dt)
      let volleyFiring = false
      let volleyTick = false
      let volleyU = 0
      if (volleyT > 0) {
        if (!live(ctx)) {
          volleyT = 0
          for (const m of members) m.volleyBeam.visible = false
        } else {
          volleyT = Math.max(0, volleyT - dt)
          volleyU = 1 - volleyT / FORMATION_VOLLEY.duration
          volleyFiring = formationVolleyBeamActive(volleyU)
          if (volleyFiring) {
            volleyFireT -= dt
            if (volleyFireT <= 0) {
              volleyFireT = FORMATION_VOLLEY.beamTick
              volleyTick = true
            }
          }
          if (volleyT === 0) {
            for (const m of members) m.volleyBeam.visible = false
            addScore(ctx, FORMATION_VOLLEY.bonusScore)
            ctx.out.toast(`FORMATION VOLLEY · +${FORMATION_VOLLEY.bonusScore}`)
            ctx.run.arsenalDirty()
          }
        }
      }
      stepMembers.length = 0
      stepOf.length = 0
      for (let i = 0; i < members.length; i++) {
        const m = members[i]!
        if (!m.alive) {
          if (live(ctx)) {
            const before = Math.ceil(m.respawnT)
            m.respawnT -= dt
            if (m.respawnT <= 0) {
              respawn(m, WING_INVULN)
              refreshAlive()
              ctx.story.wing('back', m.slot)
            } else if (Math.ceil(m.respawnT) !== before) hudDirty = true
          }
          continue
        }
        const si = inputs[i]!
        const inp = si.input
        inp.dt = dt
        inp.now = ctx.now
        inp.buddy.x = m.x
        inp.buddy.y = m.y
        inp.ship.x = p.x
        inp.ship.y = p.y
        inp.ship.hp = ctx.hp
        inp.formation.x = formationX(m)
        inp.formation.y = formationY(m)
        inp.lane.xMax = ctx.laneX
        inp.targets = ctx.enemies.wingTargets
        inp.demo = demo || m.trouble || volleyT > 0
        stepMembers.push(si)
        stepOf.push(m)
      }
      const steps = stepSquad(stepMembers)
      const wingMul = wingFireMul(ctx.arsenal)
      for (let k = 0; k < steps.length; k++) {
        const m = stepOf[k]!
        const step = steps[k]!
        let tx = step.tx
        let ty = step.ty
        let rate = turnRate(m.ai, step.mode)
        // Hunting, a wingman pushes ahead: small on screen, not parked between the camera and its target.
        let tz = slotZ(m.prof)
        if (step.mode === 'hunt' && m.ai.targetId !== null && ctx.enemies.locate(m.ai.targetId, loc)) tz = clamp(loc.z + 10, HUNT_Z, tz)
        if (volleyT > 0) {
          formationVolleyPos(m.slot, volleyU, ctx.laneX, volleyPos)
          tx = volleyPos.x
          ty = volleyPos.y
          tz = volleyPos.z
          rate = 8.5
        } else if (m.trouble) {
          tx = m.tx
          ty = m.ty
          tz = m.tz
          rate = 3
        } else {
          ctx.obstacles.avoid(tx, ty, avoid)
          tx = clamp(avoid.x, -ctx.laneX, ctx.laneX)
          ty = clamp(avoid.y, LANE_Y_LO, LANE_Y_HI)
          if (!demo) say(m, step)
        }
        const kk = 1 - Math.exp(-rate * dt)
        const bankTarget = clamp((tx - m.x) * -0.12, -0.7, 0.7)
        m.x += (tx - m.x) * kk
        m.y += (ty - m.y) * kk
        m.z += (tz - m.z) * (1 - Math.exp(-(volleyT > 0 ? 6 : 2) * dt))
        const bank = m.model.bank
        bank.rotation.z += (bankTarget - bank.rotation.z) * Math.min(1, dt * 8)
        const t = ctx.now
        m.model.root.position.set(m.x, m.y + Math.sin(t * 2.1 + m.slot * 1.3) * 0.08, m.z)
        m.model.root.visible = volleyT > 0 || t >= m.invulnUntil || Math.floor(t * 12) % 2 === 0
        m.model.animate(t, dt, wingMul > 1 || m.assistFlashT > 0 || volleyT > 0 ? 1 : 0)
        stepVolleyBeams(m, volleyFiring, volleyTick)
        if (m.assistCool > 0) m.assistCool = Math.max(0, m.assistCool - dt)
        if (m.assistFlashT > 0) {
          m.assistFlashT = Math.max(0, m.assistFlashT - dt)
          if (m.assistFlashT === 0) hudDirty = true
        }
        if (m.sweepLeft > 0 && live(ctx)) {
          m.sweepT -= dt
          if (m.sweepT <= 0) {
            m.sweepT = 0.08
            m.sweepLeft--
            ctx.shots.counterLaser(m.x, m.y + 0.1, m.z - 1.2, ctx.player.x + (m.sweepLeft % 2 ? -0.9 : 0.9), ctx.player.y + 0.1, -55, P.gold, 2, 1)
            ctx.fx.sparks(m.x, m.y, m.z - 1, WING_TRIMS[m.id][0], 5, 6)
          }
        }
        if (live(ctx) && !m.trouble && volleyT <= 0 && !ctx.holdWings) {
          m.fireT += dt
          const iv = m.prof.fireInterval / wingMul * (ctx.phase === 'boss' ? 1 : TRAVEL_FIRE_SLOW)
          if (m.fireT >= iv) {
            // On travel they leave the mid-field approach to the player and
            // open up only on what has come close.
            const close = ctx.phase === 'boss' || (m.ai.targetId !== null && ctx.enemies.locate(m.ai.targetId, loc) && loc.z > TRAVEL_FIRE_Z)
            if (step.fire && close) {
              m.fireT = 0
              ctx.shots.laser(m.x, m.y + 0.05, m.z - 1.2, WING_TRIMS[m.id][0], 1, m.slot, 0)
            } else m.fireT = iv
          }
        }
      }
      if (hudDirty) emitHud()
    },
    damage(slot, dmg) {
      const m = members[slot]
      if (!m || !m.alive || !live(ctx) || ctx.now < m.invulnUntil) return
      m.hp -= dmg
      hudDirty = true
      if (m.hp <= 0) { squad.kill(slot); return }
      m.invulnUntil = ctx.now + 0.6
      ctx.fx.sparks(m.x, m.y, m.z, WING_TRIMS[m.id][0], 12, 8)
      if (!m.sos && !m.trouble && m.hp / m.prof.hp <= WING_ASSIST.dangerHpFrac) {
        m.sos = true
        ctx.story.wing('sos', slot)
      }
    },
    blast(x, y, z, r, dmg) {
      for (let i = 0; i < members.length; i++) {
        const m = members[i]!
        if (!m.alive) continue
        const dx = m.x - x, dy = m.y - y, dz = m.z - z
        if (dx * dx + dy * dy + dz * dz < r * r) squad.damage(i, dmg)
      }
    },
    kill(slot) {
      const m = members[slot]
      if (!m || !m.alive) return
      m.alive = false
      m.hp = 0
      m.trouble = false
      m.sos = false
      m.assistFlashT = 0
      m.sweepLeft = 0
      m.volleyBeam.visible = false
      m.respawnT = m.prof.respawn
      m.model.root.visible = false
      ctx.fx.explode(m.x, m.y, m.z, WING_TRIMS[m.id][0], 1.6)
      ctx.shake = Math.max(ctx.shake, 0.6)
      ctx.sfx.boom(true)
      refreshAlive()
      if (live(ctx)) ctx.story.wing('down', slot)
    },
    reviveAll() {
      let n = 0
      for (const m of members) {
        if (m.alive) { m.hp = m.prof.hp; m.sos = false; continue }
        respawn(m, WING_INVULN)
        n++
      }
      refreshAlive()
      return n
    },
    onPlayerKill(x, y, z) {
      if (!live(ctx)) return
      // 1. Mid-mission SOS rescue: clearing a threat while a wingman is low triggers rescue + signature assist!
      for (const m of members) {
        if (!m.alive || !m.sos || m.trouble) continue
        const dx = x - m.x, dy = y - m.y
        if (dx * dx + dy * dy < 18 * 18 || z > -75) {
          m.sos = false
          m.hp = Math.min(m.prof.hp, m.hp + WING_ASSIST.rescueHeal)
          addScore(ctx, WING_ASSIST.rescueScore * ctx.mult)
          triggerAssist(m, true)
          return
        }
      }
      // 2. Rare ALL-RANGE FORMATION VOLLEY when full squad is healthy and combo climbs high!
      if (startVolley(false)) return
      // 3. High-streak synchronized wingman assist (every 10-kill streak milestone when off cooldown)
      if (ctx.killCount > 0 && ctx.killCount % 10 === 0) {
        for (const m of members) {
          if (m.alive && !m.trouble && m.assistCool <= 0) {
            triggerAssist(m, false)
            return
          }
        }
      }
    },
    dingoSavedReward() {
      const slot = squad.slotOf('dingo')
      const m = members[slot]
      if (!m || !live(ctx)) return
      m.hp = m.prof.hp
      m.sos = false
      m.assistFlashT = 2.0
      hudDirty = true
      addScore(ctx, WING_ASSIST.dingoBonusScore)
      ctx.arsenal.wingOdT = Math.max(ctx.arsenal.wingOdT, WING_ASSIST.dingoWingOd)
      ctx.arsenal.thrust = 1
      ctx.fx.sparks(m.x, m.y, m.z, P.gold, 28, 12)
      ctx.sfx.assist()
      ctx.out.toast(`DINGO SAVED · +${WING_ASSIST.dingoBonusScore} · WING OD`)
      ctx.pickups.capsule(null, clamp(m.x, -ctx.laneX * 0.7, ctx.laneX * 0.7), clamp(m.y, 0.5, 4.5), Math.min(-34, m.z))
      ctx.run.arsenalDirty()
    },
    aggro() {
      const id = pickAggroTarget(aliveIds, Math.random())
      if (!id) return -1
      for (const m of members) if (m.id === id) return m.slot
      return -1
    },
    slotOf(id) {
      for (const m of members) if (m.id === id) return m.slot
      return -1
    },
    credit(slot) {
      if (members[slot]?.id === 'heron') ctx.story.wing('kill', slot)
    },
    lights(add) {
      for (const m of members) {
        if (!m.alive || !m.model.root.visible) continue
        eachLight(m.model.lights, add)
        if (m.volleyBeam.visible) {
          add(m.x, m.y + 0.06, m.z - 8, 3.6, P.jade, 0.9)
          add(m.x, m.y + 0.06, m.z - 26, 4.2, P.gold, 0.85)
        }
      }
    },
    touch() { hudDirty = true },
    trim(slot) {
      const m = members[slot]
      return m ? WING_TRIMS[m.id][0] : '#ffd23f'
    },
  }
  return squad
}
