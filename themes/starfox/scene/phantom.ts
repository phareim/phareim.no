/**
 * The Phantom Belt secret Warp-Ring detour in 3D:
 *   - Dense glowing crystal asteroid gauntlet with fair multi-lane gaps
 *   - 5 golden score rings woven through the crystal belt
 *   - SHADOW WING Rival ace dogfight with boss bar, evasive rolls,
 *     telegraphed volleys, intercom trash-talk and massive bonus payout
 *   - Seamless hyperspace flash entry and exit back to the main sector
 *
 * Pooled up front (zero per-frame allocations). Hooks into shots, enemies,
 * targets and overlay cleanly just like `scene/boss.ts`.
 */
import * as THREE from 'three'
import { DMG, HP_MAX, LANES, heal, laneY, rivalShouldRoll } from '../balance'
import { BOMB, CHARGE, MAXED_SCORE, bombDamage } from '../arsenal'
import { laneX as laneCentreX } from '../bosses'
import {
  PHANTOM, SHADOW_RIVAL, beginPhantomDetour, breakPhantomCrystal, collectPhantomRing,
  createPhantomState, damageShadowRival, phantomCrystalWall, phantomRingPos,
  shadowAttackFor, shadowWeave, stepPhantom, type PhantomState, type PhantomStepEvents,
} from '../phantom'
import { buildShadowRival, SHADOW_RIVAL_RADIUS, type ShadowRivalModel } from '../models/allies'
import { createRing, type RingModel } from '../models/capsules'
import { P, eachLight, geo, glowMat, hullMat, seeded } from '../models/core'
import { drawText, textWidth } from '../../base/pixel/sprites'
import type { PixelStage } from '../../base/pixel/stage'
import { projectTo } from '../pixel'
import { sectorVars } from '../story'
import type { WingTarget } from '../wingmanAi'
import { LANE_Y_HI, LANE_Y_LO, addScore, clamp, live, rand, scoreKill, triggerHitStop, type Ctx } from './ctx'

/** Reserved negative target id for Shadow Wing (boss parts use -1..-8). */
export const SHADOW_TARGET_ID = -500

export interface Phantom {
  readonly active: boolean
  readonly phase: PhantomState['phase']
  readonly remaining: number
  readonly rivalAlive: boolean
  enter(): boolean
  update(dt: number): void
  targets(list: WingTarget[], pool: WingTarget[]): void
  locate(id: number, out: { x: number; y: number; z: number }): boolean
  laserHit(x: number, y: number, z: number, dmg: number): boolean
  blast(x: number, y: number, z: number, r: number, mode: 'bomb' | 'charge'): void
  touching(x: number, y: number, z: number, r: number): boolean
  lights(add: (x: number, y: number, z: number, r: number, color: string, a: number) => void): void
  hud(stage: PixelStage): void
  clear(): void
  state(): Record<string, unknown> | null
}

const MAX_CRYSTALS = 28
const RIVAL_SCALE = 1.28

interface CrystalSlot {
  active: boolean
  x: number
  y: number
  z: number
  r: number
  hp: number
  spin: number
  rotSpd: number
  pink: boolean
}

interface PhantomRingSlot {
  m: RingModel
  active: boolean
  x: number
  y: number
  z: number
  flash: number
}

function buildCrystalGeo(seed: number, scale: number): THREE.BufferGeometry {
  return geo(`phantom/crystal-${seed}-${scale}`, g => {
    const ico = new THREE.IcosahedronGeometry(1, 0)
    const pos = ico.getAttribute('position')
    const rnd = seeded(seed)
    const seen = new Map<string, number>()
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
      let m = seen.get(k)
      if (m === undefined) { m = 0.78 + rnd() * 0.56; seen.set(k, m) }
      pos.setXYZ(i, pos.getX(i) * m * scale, pos.getY(i) * m * scale * 1.18, pos.getZ(i) * m * scale)
    }
    g.add(ico)
  })
}

export function createPhantom(ctx: Ctx): Phantom {
  const st = createPhantomState(1)
  const evs: PhantomStepEvents = {
    enteredGauntlet: false, spawnWave: null, spawnRing: null,
    rivalArrive: false, rivalEscaped: false, startExit: false, finished: false,
  }

  // ---- Pooled Crystal Asteroids (2 instanced meshes: dark crystal hull + bright vein core)
  const rockGeo = buildCrystalGeo(91, 1.0)
  const coreGeo = buildCrystalGeo(97, 0.72)
  const rockMesh = new THREE.InstancedMesh(rockGeo, hullMat(P.purpleDark), MAX_CRYSTALS)
  const coreMesh = new THREE.InstancedMesh(coreGeo, glowMat(P.cyan), MAX_CRYSTALS)
  const pinkMesh = new THREE.InstancedMesh(coreGeo, glowMat(P.pink), MAX_CRYSTALS)
  for (const m of [rockMesh, coreMesh, pinkMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    m.visible = false
    ctx.scene.add(m)
  }
  const crystals: CrystalSlot[] = []
  for (let i = 0; i < MAX_CRYSTALS; i++) {
    crystals.push({ active: false, x: 0, y: 0, z: 0, r: 1.5, hp: 2, spin: 0, rotSpd: 1, pink: i % 3 === 0 })
  }
  const dummy = new THREE.Object3D()
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0)

  // ---- Pooled Phantom Gold Score Rings
  const rings: PhantomRingSlot[] = []
  for (let i = 0; i < PHANTOM.ringCount; i++) {
    const m = createRing('gold')
    m.root.visible = false
    ctx.scene.add(m.root)
    rings.push({ m, active: false, x: 0, y: 0, z: 0, flash: 0 })
  }

  // ---- Shadow Wing Rival model
  const rivalModel: ShadowRivalModel = buildShadowRival()
  rivalModel.root.scale.setScalar(RIVAL_SCALE)
  rivalModel.root.visible = false
  ctx.scene.add(rivalModel.root)

  const rival = {
    active: false,
    entering: false,
    escaping: false,
    x: 0,
    y: 2.5,
    z: -180,
    lat: 0,
    bank: 0,
    t: 0,
    inLineT: 0,
    sinceRoll: 5,
    rollT: 0,
    rollDir: 1,
    rollTargetX: 0,
    atkStep: 0,
    fireT: 1.1,
    telegraph: 0,
    burstLeft: 0,
    burstT: 0,
    flashT: 0,
    hpSent: -1,
    radius: SHADOW_RIVAL_RADIUS * RIVAL_SCALE,
  }
  const weavePt = { x: 0, y: 0, z: 0 }
  const proj = { x: 0, y: 0, r: 0 }

  function emitRivalBar(force = false) {
    if (!rival.active || rival.escaping) return
    const hp = Math.max(0, Math.ceil(st.rivalHp))
    if (!force && hp === rival.hpSent) return
    rival.hpSent = hp
    ctx.out.boss(hp, st.rivalMaxHp, true, 'SHADOW WING')
  }

  function clearRivalBar() {
    if (rival.hpSent >= 0) ctx.out.boss(0, 0, false, '')
    rival.hpSent = -1
  }

  function clearEntities() {
    for (let i = 0; i < MAX_CRYSTALS; i++) {
      crystals[i]!.active = false
      rockMesh.setMatrixAt(i, zeroMat)
      coreMesh.setMatrixAt(i, zeroMat)
      pinkMesh.setMatrixAt(i, zeroMat)
    }
    rockMesh.visible = coreMesh.visible = pinkMesh.visible = false
    rockMesh.instanceMatrix.needsUpdate = true
    coreMesh.instanceMatrix.needsUpdate = true
    pinkMesh.instanceMatrix.needsUpdate = true
    for (const r of rings) { r.active = false; r.m.root.visible = false; r.flash = 0 }
    rival.active = false
    rival.entering = false
    rival.escaping = false
    rivalModel.root.visible = false
    rivalModel.flash(false)
    clearRivalBar()
  }

  function spawnCrystal(x: number, y: number, z: number, r: number, pink: boolean) {
    let slot: CrystalSlot | null = null
    for (const c of crystals) if (!c.active) { slot = c; break }
    if (!slot) return
    slot.active = true
    slot.x = x
    slot.y = y
    slot.z = z
    slot.r = r
    slot.hp = r > 1.8 ? 2 : 1
    slot.spin = rand(0, Math.PI * 2)
    slot.rotSpd = rand(0.9, 2.2) * (Math.random() < 0.5 ? -1 : 1)
    slot.pink = pink
  }

  function spawnWave(waveIdx: number) {
    const wall = phantomCrystalWall(waveIdx, ctx.rng)
    const baseZ = -182
    for (let l = 0; l < LANES; l++) {
      if (!wall.lanes[l]) continue
      const x = laneCentreX(l, ctx.laneX) + rand(-0.35, 0.35)
      const y = clamp(laneY(wall.yNorm) + rand(-1.5, 1.5), LANE_Y_LO + 0.4, LANE_Y_HI - 0.3)
      spawnCrystal(x, y, baseZ - rand(0, 14), rand(1.45, 2.05), (waveIdx + l) % 3 === 0)
    }
    // Decorative flanking rift crystals near the corridor edges for speed parallax
    const side = waveIdx % 2 === 0 ? -1 : 1
    spawnCrystal(side * (ctx.laneX + 2.2), rand(0.5, 5.2), baseZ - 6, rand(1.6, 2.2), true)
  }

  function spawnRing(ringIdx: number) {
    const r = rings[ringIdx]
    if (!r) return
    const pos = phantomRingPos(ringIdx)
    r.active = true
    r.x = pos.x * ctx.laneX
    r.y = laneY(pos.y)
    r.z = -176
    r.flash = 0
    r.m.root.visible = true
    r.m.root.scale.setScalar(1.08)
    r.m.root.position.set(r.x, r.y, r.z)
  }

  function shatterCrystal(c: CrystalSlot, byPlayer: boolean) {
    c.active = false
    const col = c.pink ? P.pink : P.cyan
    ctx.fx.explode(c.x, c.y, c.z, col, 0.85)
    ctx.fx.sparks(c.x, c.y, c.z, P.white, 8, 9)
    if (!byPlayer || !live(ctx)) return
    ctx.sectorKills++
    const res = breakPhantomCrystal(st, ctx.mult)
    addScore(ctx, res.score + res.breakerBonus)
    ctx.sfx.tick()
    if (res.breakerBonus > 0) {
      ctx.fx.wave(c.x, c.y, c.z, P.cyan, 1.6)
      ctx.out.toast(`CRYSTAL BREAKER · +${res.breakerBonus}`)
      ctx.sfx.assist()
    }
  }

  function spawnShadowRival() {
    rival.active = true
    rival.entering = true
    rival.escaping = false
    rival.x = (ctx.player.x > 0 ? -1 : 1) * ctx.laneX * 0.9
    rival.y = 4.2
    rival.z = -175
    rival.lat = 0
    rival.bank = 0
    rival.t = 0
    rival.inLineT = 0
    rival.sinceRoll = 5
    rival.rollT = 0
    rival.atkStep = 0
    rival.fireT = 0.9
    rival.telegraph = 0
    rival.burstLeft = 0
    rival.burstT = 0
    rival.flashT = 0
    rival.hpSent = -1
    rivalModel.root.visible = true
    rivalModel.root.position.set(rival.x, rival.y, rival.z)
    rivalModel.flash(false)
    emitRivalBar(true)
    ctx.sfx.shadowArrive()
    ctx.out.alert('! SHADOW WING INBOUND !')
    ctx.story.cue('shadow:arrive')
  }

  function damageRival(dmg: number) {
    if (!rival.active || rival.entering || rival.escaping || st.phase !== 'rival') return
    const res = damageShadowRival(st, dmg)
    rival.flashT = 0.07
    rivalModel.flash(true)
    ctx.fx.sparks(rival.x, rival.y, rival.z + 1.2, P.gold, 8, 9)
    ctx.sfx.weakHit()
    if (res.cue) ctx.story.cue(res.cue)
    if (res.defeated) {
      rival.active = false
      rivalModel.root.visible = false
      clearRivalBar()
      ctx.arsenal.rivalsBeaten++
      ctx.sectorPhantomCleared = true
      ctx.sectorKills += 3
      ctx.arsenal.thrust = 1
      ctx.arsenal.thrustDelay = 0
      const addBomb = ctx.arsenal.bombs < BOMB.max
      if (addBomb) ctx.arsenal.bombs++
      const totalAward = res.bounty + (addBomb ? 0 : MAXED_SCORE)
      scoreKill(ctx, Math.round(totalAward / Math.max(1, ctx.mult)))
      if (ctx.hp < HP_MAX) {
        ctx.hp = heal(ctx.hp, 25)
        ctx.out.health(ctx.hp, HP_MAX)
      }
      ctx.fx.explode(rival.x, rival.y, rival.z, P.gold, 2.8)
      ctx.fx.explode(rival.x - 2, rival.y + 1, rival.z, P.cyan, 1.8)
      ctx.fx.shock(rival.x, rival.y, rival.z, 22, 0.7)
      ctx.fx.flashLight(rival.x, rival.y, rival.z, 22, P.gold, 0.65)
      ctx.flash = 0.9
      ctx.flashColor = P.gold
      ctx.shake = 1.2
      triggerHitStop(ctx, 0.075)
      ctx.sfx.boom(true)
      ctx.sfx.warp()
      ctx.out.toast(`SHADOW WING DOWN · +${res.bounty}`)
      ctx.pickups.capsule(ctx.arsenal.laser < 3 ? 'laser' : 'overdrive', clamp(rival.x, -ctx.laneX * 0.65, ctx.laneX * 0.65), clamp(rival.y, 0.5, 4.5), Math.min(-45, rival.z))
      ctx.run.arsenalDirty()
      return
    }
    emitRivalBar()
  }

  function updateRival(dt: number) {
    if (!rival.active) return
    rival.t += dt
    if (rival.flashT > 0) {
      rival.flashT -= dt
      if (rival.flashT <= 0) rivalModel.flash(false)
    }
    const prevX = rival.x
    if (rival.entering) {
      rival.z += 118 * dt
      shadowWeave(0, ctx.laneX, weavePt)
      rival.x += (weavePt.x - rival.x) * Math.min(1, dt * 3.5)
      rival.y += (weavePt.y - rival.y) * Math.min(1, dt * 3.5)
      rival.bank = -Math.sign(weavePt.x - rival.x) * 0.65
      if (rival.z >= -52) {
        rival.entering = false
        rival.t = 0
      }
      rivalModel.root.position.set(rival.x, rival.y, rival.z)
      rivalModel.animate(ctx.now, dt, { bank: rival.bank, boost: 1, charge: 0 })
      return
    }
    if (rival.escaping) {
      rival.y += 15 * dt
      rival.z -= 90 * dt
      rival.bank += dt * 5
      rivalModel.root.position.set(rival.x, rival.y, rival.z)
      rivalModel.animate(ctx.now, dt, { bank: rival.bank, boost: 1, charge: 0 })
      if (rival.z < -210 || rival.y > 42) {
        rival.active = false
        rivalModel.root.visible = false
      }
      return
    }
    rival.sinceRoll += dt
    shadowWeave(rival.t, ctx.laneX, weavePt)
    if (Math.abs(rival.x - ctx.player.x) < SHADOW_RIVAL.lineX) rival.inLineT += dt
    else rival.inLineT = 0
    if (rival.rollT <= 0 && rivalShouldRoll(rival.inLineT, rival.sinceRoll)) {
      rival.rollT = SHADOW_RIVAL.roll
      rival.rollDir = rival.x >= ctx.player.x ? 1 : -1
      if (Math.abs(rival.x + rival.rollDir * 5.5) > ctx.laneX) rival.rollDir = -rival.rollDir
      rival.rollTargetX = clamp(rival.x + rival.rollDir * 5.5, -ctx.laneX * 0.88, ctx.laneX * 0.88)
      rival.sinceRoll = 0
      rival.inLineT = 0
    }
    const targetX = rival.rollT > 0 ? rival.rollTargetX : weavePt.x
    const spd = rival.rollT > 0 ? SHADOW_RIVAL.speed * 1.9 : SHADOW_RIVAL.speed
    rival.x += clamp(targetX - rival.x, -spd * dt, spd * dt)
    rival.y += (weavePt.y - rival.y) * Math.min(1, dt * 3.5)
    rival.z += (weavePt.z - rival.z) * Math.min(1, dt * 2.5)
    if (rival.rollT > 0) {
      rival.rollT = Math.max(0, rival.rollT - dt)
      rival.bank = rival.rollDir * (1 - rival.rollT / SHADOW_RIVAL.roll) * Math.PI * 2
    } else {
      rival.bank = clamp(-(targetX - rival.x) * 0.14, -0.75, 0.75)
    }
    rival.lat = dt > 0 ? (rival.x - prevX) / dt : 0

    // Telegraphed attacks
    const atk = shadowAttackFor(rival.atkStep)
    if (rival.burstLeft > 0) {
      rival.burstT -= dt
      if (rival.burstT <= 0) {
        rival.burstT = atk.gap
        rival.burstLeft--
        if (live(ctx)) ctx.enemies.fireAimed(rival.x, rival.y, rival.z + 2.2, atk.boltMul)
      }
    } else if (rival.telegraph > 0) {
      rival.telegraph -= dt
      if (rival.telegraph <= 0) {
        if (atk.id === 'prismFan') {
          const n = atk.bolts
          for (let i = 0; i < n; i++) {
            const off = (i / (n - 1) - 0.5) * atk.spread
            ctx.shots.boltDir(rival.x, rival.y, rival.z + 2.2, off + (ctx.player.x - rival.x) * 0.012, (ctx.player.y - rival.y) * 0.012, atk.boltMul)
          }
        } else {
          rival.burstLeft = atk.bolts
          rival.burstT = 0
        }
        rival.atkStep++
        rival.fireT = rand(SHADOW_RIVAL.attackEvery[0], SHADOW_RIVAL.attackEvery[1])
      }
    } else {
      rival.fireT -= dt
      if (rival.fireT <= 0 && live(ctx)) rival.telegraph = atk.telegraph
    }
    rivalModel.root.position.set(rival.x, rival.y, rival.z)
    rivalModel.animate(ctx.now, dt, {
      bank: rival.bank,
      boost: rival.rollT > 0 ? 1 : 0.45,
      charge: rival.telegraph > 0 ? 1 : 0,
    })
  }

  function updateCrystals(dt: number) {
    const ws = ctx.worldSpeed * 1.05
    const on = live(ctx)
    const p = ctx.player
    let any = false
    for (let i = 0; i < MAX_CRYSTALS; i++) {
      const c = crystals[i]!
      if (!c.active) {
        rockMesh.setMatrixAt(i, zeroMat)
        coreMesh.setMatrixAt(i, zeroMat)
        pinkMesh.setMatrixAt(i, zeroMat)
        continue
      }
      c.z += ws * dt
      c.spin += c.rotSpd * dt
      if (c.z > 5) {
        c.active = false
        rockMesh.setMatrixAt(i, zeroMat)
        coreMesh.setMatrixAt(i, zeroMat)
        pinkMesh.setMatrixAt(i, zeroMat)
        continue
      }
      if (on && p.visible && Math.abs(c.z) < c.r + 0.9) {
        const dx = c.x - p.x, dy = c.y - p.y
        const rr = c.r + 0.9
        if (dx * dx + dy * dy < rr * rr) {
          if (p.rolling) {
            ctx.sfx.rollSmash()
            ctx.shake = Math.max(ctx.shake, 0.32)
            shatterCrystal(c, true)
          } else {
            shatterCrystal(c, false)
            p.damage(DMG.rock)
          }
          rockMesh.setMatrixAt(i, zeroMat)
          coreMesh.setMatrixAt(i, zeroMat)
          pinkMesh.setMatrixAt(i, zeroMat)
          continue
        }
      }
      any = true
      dummy.position.set(c.x, c.y, c.z)
      dummy.rotation.set(c.spin * 0.7, c.spin, c.spin * 0.3)
      dummy.scale.setScalar(c.r)
      dummy.updateMatrix()
      rockMesh.setMatrixAt(i, dummy.matrix)
      if (c.pink) {
        pinkMesh.setMatrixAt(i, dummy.matrix)
        coreMesh.setMatrixAt(i, zeroMat)
      } else {
        coreMesh.setMatrixAt(i, dummy.matrix)
        pinkMesh.setMatrixAt(i, zeroMat)
      }
    }
    rockMesh.visible = coreMesh.visible = pinkMesh.visible = any
    rockMesh.instanceMatrix.needsUpdate = true
    coreMesh.instanceMatrix.needsUpdate = true
    pinkMesh.instanceMatrix.needsUpdate = true
  }

  function updateRings(dt: number) {
    const ws = ctx.worldSpeed
    const p = ctx.player
    const t = ctx.now
    for (const r of rings) {
      if (!r.active) continue
      const pz = r.z
      r.z += ws * dt
      r.m.root.position.set(r.x, r.y, r.z)
      r.m.animate(t, dt)
      if (r.flash > 0) {
        r.flash = Math.max(0, r.flash - dt * 2.5)
        r.m.root.scale.setScalar(1.08 + r.flash * 0.9)
      }
      if (pz < 0 && r.z >= 0 && r.flash <= 0 && p.visible && live(ctx)) {
        const dx = p.x - r.x, dy = p.y - r.y
        if (dx * dx + dy * dy < 2.6 * 2.6) {
          r.flash = 1
          const res = collectPhantomRing(st, ctx.thrustMode === 'boost')
          addScore(ctx, res.score)
          if (ctx.hp < HP_MAX) {
            ctx.hp = heal(ctx.hp, res.heal)
            ctx.out.health(ctx.hp, HP_MAX)
          }
          ctx.fx.sparks(r.x, r.y, r.z, P.gold, 28, 12)
          ctx.flash = Math.max(ctx.flash, 0.35)
          ctx.flashColor = P.gold
          ctx.sfx.ring()
          ctx.out.toast(
            res.allCleared
              ? `ALL PHANTOM RINGS · +${PHANTOM.allRingsBonus}`
              : `PHANTOM RING ${st.ringsCollected}/${PHANTOM.ringCount} · +${res.score}`,
          )
        }
      }
      if (r.z > 4 && r.flash <= 0) { r.active = false; r.m.root.visible = false }
    }
  }

  function finishDetour() {
    clearEntities()
    ctx.shots.clearBolts()
    ctx.env.setPhantom(false)
    ctx.invulnUntil = Math.max(ctx.invulnUntil, ctx.now + PHANTOM.returnInvuln)
    ctx.flash = Math.max(ctx.flash, 0.6)
    ctx.flashColor = P.cyan
    if (st.totalBonus > 0) ctx.out.toast(`PHANTOM CLEAR · +${st.totalBonus} BONUS`)
    ctx.run.arsenalDirty()
  }

  return {
    get active() { return st.phase !== 'inactive' },
    get phase() { return st.phase },
    get remaining() {
      if (st.phase === 'gauntlet') return Math.max(0, PHANTOM.gauntletTime - st.phaseT)
      if (st.phase === 'rival') return Math.max(0, PHANTOM.rivalTime - st.phaseT)
      return 0
    },
    get rivalAlive() { return rival.active && !rival.escaping && st.phase === 'rival' },
    enter() {
      if (!live(ctx) || st.phase !== 'inactive' || ctx.phase !== 'travel') return false
      beginPhantomDetour(st, ctx.sector)
      ctx.arsenal.phantoms++
      ctx.enemies.clear()
      ctx.obstacles.clear()
      ctx.shots.clearBolts()
      ctx.sets.clear()
      clearEntities()
      ctx.env.setPhantom(true)
      ctx.env.warpIn()
      ctx.env.slipstreamPulse()
      ctx.flash = 1
      ctx.flashColor = P.cyan
      ctx.shake = 0.75
      triggerHitStop(ctx, 0.05)
      ctx.sfx.warp()
      ctx.out.title('SECRET ROUTE · PHANTOM BELT')
      ctx.out.toast('PHANTOM BELT · CRYSTAL GAUNTLET')
      ctx.story.cue('phantom:enter')
      ctx.run.arsenalDirty()
      return true
    },
    update(dt) {
      if (st.phase === 'inactive') return
      if (!live(ctx)) { clearEntities(); st.phase = 'inactive'; return }
      stepPhantom(st, dt, evs)
      if (evs.spawnWave !== null) spawnWave(evs.spawnWave)
      if (evs.spawnRing !== null) spawnRing(evs.spawnRing)
      if (evs.rivalArrive) spawnShadowRival()
      if (evs.rivalEscaped) {
        rival.escaping = true
        clearRivalBar()
        ctx.story.cue('shadow:escape')
      }
      if (evs.startExit) {
        ctx.env.warpIn()
        ctx.flash = Math.max(ctx.flash, 0.85)
        ctx.flashColor = P.hot
        ctx.sfx.warp()
        if (!evs.rivalEscaped) ctx.story.cue('phantom:exit', sectorVars(ctx.sector - 1))
      }
      updateCrystals(dt)
      updateRings(dt)
      updateRival(dt)
      if (evs.finished) finishDetour()
    },
    targets(list, pool) {
      if (!rival.active || rival.entering || rival.escaping || st.phase !== 'rival') return
      if (list.length >= pool.length) return
      const w = pool[list.length]!
      w.id = SHADOW_TARGET_ID
      w.kind = 'rival'
      w.x = rival.x; w.y = rival.y; w.z = rival.z
      w.vx = rival.lat
      w.onShip = false
      list.push(w)
    },
    locate(id, out) {
      if (id !== SHADOW_TARGET_ID || !rival.active || rival.escaping) return false
      out.x = rival.x; out.y = rival.y; out.z = rival.z
      return true
    },
    laserHit(x, y, z, dmg) {
      if (st.phase === 'inactive') return false
      // Check Shadow Wing Rival first
      if (rival.active && !rival.entering && !rival.escaping && st.phase === 'rival') {
        const r = rival.radius + 0.45
        if (Math.abs(z - rival.z) <= r + 1.8) {
          const dx = x - rival.x, dy = y - rival.y
          if (dx * dx + dy * dy < r * r) {
            damageRival(dmg)
            return true
          }
        }
      }
      // Check shootable crystal asteroids
      for (const c of crystals) {
        if (!c.active) continue
        const r = c.r + 0.65
        const dx = x - c.x, dy = y - c.y, dz = z - c.z
        if (dx * dx + dy * dy + dz * dz < r * r) {
          c.hp -= dmg
          if (c.hp <= 0) shatterCrystal(c, true)
          else {
            ctx.fx.sparks(x, y, z, P.cyan, 6, 7)
            ctx.sfx.tick()
          }
          return true
        }
      }
      return false
    },
    blast(x, y, z, r, mode) {
      if (st.phase === 'inactive') return
      const dmg = mode === 'bomb' ? bombDamage('rival') : CHARGE.damage
      if (rival.active && !rival.entering && !rival.escaping && st.phase === 'rival') {
        const rr = r + rival.radius
        const dx = rival.x - x, dy = rival.y - y, dz = rival.z - z
        if (dx * dx + dy * dy + dz * dz <= rr * rr) damageRival(dmg)
      }
      for (const c of crystals) {
        if (!c.active) continue
        const rr = r + c.r
        const dx = c.x - x, dy = c.y - y, dz = c.z - z
        if (dx * dx + dy * dy + dz * dz <= rr * rr) shatterCrystal(c, true)
      }
    },
    touching(x, y, z, r) {
      if (st.phase === 'inactive') return false
      if (rival.active && !rival.entering && !rival.escaping && st.phase === 'rival') {
        const rr = r + rival.radius
        const dx = rival.x - x, dy = rival.y - y, dz = rival.z - z
        if (dx * dx + dy * dy + dz * dz < rr * rr) return true
      }
      return false
    },
    lights(add) {
      if (st.phase === 'inactive') return
      for (const c of crystals) {
        if (c.active) add(c.x, c.y, c.z, c.r * 1.4, c.pink ? P.pink : P.cyan, 0.55)
      }
      for (const r of rings) if (r.active) eachLight(r.m.lights, add)
      if (rival.active) eachLight(rivalModel.lights, add, RIVAL_SCALE)
    },
    hud(stage) {
      if (st.phase === 'inactive') return
      const g = stage.hud
      const kx = stage.hw / stage.vw
      const ky = stage.hh / stage.vh
      const pulse = Math.floor(ctx.now * 8) % 2
      if (rival.active && !rival.escaping && projectTo(proj, ctx.camera, stage.vw, stage.vh, rival.x, rival.y, rival.z, 2.7, 5, 42)) {
        const cx = proj.x * kx, cy = proj.y * ky, s = proj.r * kx + 2 + pulse
        const col = rival.telegraph > 0 ? (pulse ? P.white : P.hot) : (pulse ? P.red : P.gold)
        g.fillStyle = col
        const x0 = Math.round(cx - s), y0 = Math.round(cy - s), x1 = Math.round(cx + s), y1 = Math.round(cy + s)
        const l = 3
        g.fillRect(x0, y0, l, 1); g.fillRect(x0, y0, 1, l)
        g.fillRect(x1 - l + 1, y0, l, 1); g.fillRect(x1, y0, 1, l)
        g.fillRect(x0, y1, l, 1); g.fillRect(x0, y1 - l + 1, 1, l)
        g.fillRect(x1 - l + 1, y1, l, 1); g.fillRect(x1, y1 - l + 1, 1, l)
        const label = rival.telegraph > 0 ? 'FIRE' : 'SHADOW'
        drawText(g, label, Math.round(cx - textWidth(label) / 2), Math.round(cy - proj.r * ky - 12), col, P.ink)
      }
    },
    clear() {
      if (st.phase !== 'inactive') ctx.env.setPhantom(false)
      st.phase = 'inactive'
      clearEntities()
    },
    state() {
      if (st.phase === 'inactive') return null
      return {
        phase: st.phase,
        phaseT: +st.phaseT.toFixed(2),
        rings: `${st.ringsCollected}/${PHANTOM.ringCount}`,
        crystals: st.crystalsBroken,
        rivalHp: Math.ceil(st.rivalHp),
        rivalMax: st.rivalMaxHp,
        rivalDefeated: st.rivalDefeated,
        totalBonus: st.totalBonus,
      }
    },
  }
}
