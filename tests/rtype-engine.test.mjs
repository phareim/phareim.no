import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  LIVES_START, MAX_LIVES, MEDAL_SPECS, PICKUP_CYCLE, PICKUP_SPECS, SECTORS, SECTOR_DURATION,
  BOSS_WARNING_TIME, WAVE_TIERS, QUICK_CHARGE_MUL,
  applyPickup, canResonatePreview, ceilYAt, chargeTimeForTier, createGame, currentChargeTier,
  currentSector, dropPickup, fireCrystalVolley, fireOnce, flipForce, floorYAt, insideTerrain,
  mulberry32, onShipHit, quitRun, releaseWaveCannon, resizeGame, sectorProgress, spawnBoss,
  spawnEdgeStalkerWarning, spawnHunterSquad, spawnLaserGate, spawnPowCarrier, spawnRailgun,
  spawnRushResupply, spawnSweeper, startDemo, startRun, stepGame, toggleForce,
} from '../themes/rtype/engine.ts'

const DT = 1 / 60

function fresh(seed = 1, opts = {}) {
  const g = createGame({ W: 900, H: 460, rng: mulberry32(seed), ...opts })
  startRun(g)
  g.spawnT = 1e9
  g.powTimer = 1e9
  g.gateTimer = 1e9
  g.ship.invulnUntil = 0
  g.events = []
  return g
}

function advance(g, seconds, input = {}) {
  const steps = Math.max(1, Math.round(seconds / DT))
  for (let i = 0; i < steps; i++) stepGame(g, DT, input)
}

describe('Force Pod tactical docking, launch-tether, absorption, and Orbital Bits', () => {
  it('launches forward from front dock, holds hover, and docks REAR when ship flies past it and recalls', () => {
    const g = fresh()
    assert.equal(g.force.mode, 'front')
    assert.equal(toggleForce(g), true)
    assert.equal(g.force.mode, 'launched')
    assert.ok(g.force.vx > 500)
    assert.ok(g.events.some(e => e.type === 'forceLaunch' && e.side === 'front'))

    // Let Force brake into hover ahead of the ship
    advance(g, 0.5)
    const hoverX = g.force.x
    assert.ok(hoverX > g.ship.x + 120)

    // Move ship PAST the Force Pod to the right, then recall -> snaps to REAR!
    g.ship.x = hoverX + 90
    g.events = []
    assert.equal(toggleForce(g), true)
    assert.equal(g.force.mode, 'returning')
    advance(g, 0.35)
    assert.equal(g.force.mode, 'rear')
    assert.equal(g.force.dockSide, 'rear')
    assert.ok(g.events.some(e => e.type === 'forceDock' && e.side === 'rear'))

    // Launching from rear fires backward (-vx)
    g.events = []
    toggleForce(g)
    assert.equal(g.force.mode, 'launched')
    assert.ok(g.force.vx < -400)
    assert.ok(g.events.some(e => e.type === 'forceLaunch' && e.side === 'rear'))
  })

  it('supports quick front/rear dock flip and physical contact auto-dock', () => {
    const g = fresh()
    assert.equal(flipForce(g), true)
    assert.equal(g.force.mode, 'rear')
    assert.equal(flipForce(g), true)
    assert.equal(g.force.mode, 'front')

    // Launch and let grace expire, then touch ship to pod -> auto-docks!
    toggleForce(g)
    advance(g, 0.45)
    g.ship.x = g.force.x - 10
    g.ship.y = g.force.y
    stepGame(g, DT)
    assert.equal(g.force.mode, 'front')
  })

  it('absorbs enemy bullets with Force Pod & Lv 3 Orbital Bits, granting charge bonus', () => {
    const g = fresh()
    g.ebullets.push({ x: g.force.x + 2, y: g.force.y, vx: -100, vy: 0, r: 4, color: '#ff8a3d', life: 3 })
    stepGame(g, DT, { firing: true })
    assert.equal(g.ebullets.length, 0)
    assert.ok(g.events.some(e => e.type === 'forceAbsorb'))
    assert.ok(g.chargeT > DT + 0.04, 'absorbing a bullet boosts Wave Cannon charge')

    // Upgrade to Lv 3 -> spawns 2 Orbital Bits that also absorb bullets!
    applyPickup(g, 'red', g.ship.x, g.ship.y)
    assert.equal(g.force.level, 2)
    assert.equal(g.bits.length, 0)
    applyPickup(g, 'blue', g.ship.x, g.ship.y)
    assert.equal(g.force.level, 3)
    assert.equal(g.bits.length, 2)

    const topBit = g.bits[0]
    g.ebullets.push({ x: topBit.x, y: topBit.y, vx: -100, vy: 0, r: 4, color: '#ff8a3d', life: 3 })
    stepGame(g, DT)
    assert.equal(g.ebullets.length, 0)
  })

  it('rams enemies for heavy contact damage when launched', () => {
    const g = fresh()
    toggleForce(g)
    g.force.x = 400
    g.force.y = 230
    g.force.vx = 0
    g.enemies.push({
      id: 999, kind: 'hex', x: 404, y: 230, vx: 0, vy: 0,
      size: 19, hp: 3, maxHp: 3, t: 0, score: 130, flash: 0, phase: 0,
    })
    advance(g, 0.15)
    assert.equal(g.enemies.length, 0)
    assert.ok(g.events.some(e => e.type === 'enemyKill' && e.kind === 'hex'))
  })
})

describe('Directional Laser Crystals (Red Helix, Blue Reflect, Yellow Ground)', () => {
  it('Red Helix fires piercing twin sine lasers forward when front-docked and backward when rear-docked', () => {
    const g = fresh()
    applyPickup(g, 'red', g.ship.x, g.ship.y)
    g.bullets = []
    fireCrystalVolley(g)
    const helixFwd = g.bullets.filter(b => b.kind === 'helix')
    assert.equal(helixFwd.length, 2)
    assert.ok(helixFwd.every(b => b.vx > 0 && b.pierce >= 2))

    // Flip to REAR dock -> fires backward (-vx)!
    flipForce(g)
    g.bullets = []
    fireCrystalVolley(g)
    const helixRear = g.bullets.filter(b => b.kind === 'helix')
    assert.equal(helixRear.length, 2)
    assert.ok(helixRear.every(b => b.vx < 0))
  })

  it('Blue Reflect fires angled crystal beams that bounce off cave ceilings and floors', () => {
    const g = fresh()
    applyPickup(g, 'blue', g.ship.x, g.ship.y)
    g.bullets = []
    fireCrystalVolley(g)
    const refl = g.bullets.filter(b => b.kind === 'reflect')
    assert.equal(refl.length, 2)
    assert.ok(refl.some(b => b.vy < 0) && refl.some(b => b.vy > 0))

    // Put an upward reflect bolt right below the ceiling -> bounces downward!
    const up = refl.find(b => b.vy < 0)
    up.y = ceilYAt(g, up.x) + 5
    const beforeBounces = up.bounces
    g.events = []
    stepGame(g, DT)
    assert.ok(up.vy > 0, 'reflect bolt inverted vertical velocity on ceiling hit')
    assert.equal(up.bounces, beforeBounces - 1)
    assert.ok(g.events.some(e => e.type === 'reflectBounce'))
  })

  it('Yellow Ground Flame latches onto cave ceiling & floor and crawls forward burning wall turrets', () => {
    const g = fresh()
    applyPickup(g, 'yellow', g.ship.x, g.ship.y)
    g.bullets = []
    fireCrystalVolley(g)
    const crawlers = g.bullets.filter(b => b.kind === 'ground')
    assert.equal(crawlers.length, 2)

    // Step until both latch onto ceiling and floor
    advance(g, 0.5)
    assert.ok(crawlers.some(b => b.crawling === 'ceil'))
    assert.ok(crawlers.some(b => b.crawling === 'floor'))
    assert.ok(crawlers.every(b => b.vx > 400))
  })
})

describe('Multi-tier Wave Cannon charge, hitstop, and beam power', () => {
  it('progresses cleanly across Tier 1, Tier 2, and Tier 3 Nova Cannon with Quick Charge scaling', () => {
    const g = fresh()
    assert.equal(currentChargeTier(g), 0)
    assert.equal(chargeTimeForTier(g, 1), WAVE_TIERS[0].time)

    advance(g, WAVE_TIERS[0].time + 0.05, { firing: true })
    assert.equal(currentChargeTier(g), 1)
    assert.ok(g.events.some(e => e.type === 'chargeTier' && e.tier === 1))

    advance(g, WAVE_TIERS[1].time - WAVE_TIERS[0].time + 0.05, { firing: true })
    assert.equal(currentChargeTier(g), 2)
    assert.ok(g.events.some(e => e.type === 'chargeTier' && e.tier === 2))

    advance(g, WAVE_TIERS[2].time - WAVE_TIERS[1].time + 0.05, { firing: true })
    assert.equal(currentChargeTier(g), 3)
    assert.ok(g.events.some(e => e.type === 'chargeTier' && e.tier === 3))

    // Release firing -> unleashes Tier 3 Nova Cannon with hitstop + screen flash!
    g.events = []
    stepGame(g, DT, { firing: false })
    assert.equal(g.beams.length, 1)
    assert.equal(g.beams[0].tier, 3)
    assert.equal(g.beams[0].damage, WAVE_TIERS[2].damage)
    assert.ok(g.hitstopT >= 0.05)
    assert.ok(g.screenFlash >= 0.3)
    assert.ok(g.events.some(e => e.type === 'waveCannon' && e.tier === 3))

    // Quick charge multiplies thresholds cleanly
    applyPickup(g, 'quick', g.ship.x, g.ship.y)
    assert.ok(Math.abs(chargeTimeForTier(g, 3) - WAVE_TIERS[2].time * QUICK_CHARGE_MUL) < 1e-6)
  })

  it('vaporizes enemy bullets and neutralizes Spore Mines without split-burst', () => {
    const g = fresh()
    g.enemies.push({
      id: 500, kind: 'mine', x: 320, y: g.ship.y, vx: 0, vy: 0,
      size: 15, hp: 4, maxHp: 4, t: 0, score: 120, flash: 0, phase: 0,
    })
    g.ebullets.push({ x: 310, y: g.ship.y + 8, vx: -100, vy: 0, r: 4, color: '#ff8a3d', life: 3 })
    releaseWaveCannon(g, 2)
    g.hitstopT = 0
    advance(g, 0.25)
    assert.equal(g.enemies.length, 0)
    assert.equal(g.ebullets.length, 0, 'vaporized spore mine did not split into 4 orbs')
  })
})

describe('Terrain, multi-sector hazards, and distinct enemy archetypes', () => {
  it('terrain collision matches interpolated ceiling/floor across all 6 sector styles and viewport heights', () => {
    assert.equal(SECTORS.length, 6)
    for (let s = 0; s < SECTORS.length; s++) {
      for (const h of [320, 375, 667, 900]) {
        const g = fresh(s + 1, { W: 900, H: h })
        g.sectorIdx = s
        g.sectorElapsed = 30
        g.scrollX = 1273 + s * 411
        g.t = 3.7 // also tests S6 collapsing corridor oscillation!
        for (let x = 0; x <= 900; x += 29) {
          const cy = ceilYAt(g, x)
          const fy = floorYAt(g, x)
          assert.ok(cy < fy - h * 0.28, `sector ${s} h=${h} x=${x} corridor open`)
          assert.ok(insideTerrain(g, x, cy - 1, 0))
          assert.ok(insideTerrain(g, x, fy + 1, 0))
          assert.ok(!insideTerrain(g, x, (cy + fy) / 2, 8))
        }
      }
    }
  })

  it('POW carrier drops guaranteed pickup; Shielder blocks frontal pulse shots but takes Helix/Wave hits', () => {
    const g = fresh()
    const pow = spawnPowCarrier(g, 'yellow')
    pow.x = 340
    pow.y = g.ship.y
    pow.hp = 1
    g.bullets.push({
      id: 901, kind: 'pulse', x: 336, y: g.ship.y, vx: 800, vy: 0,
      damage: 1, pierce: 0, hitIds: new Set(), color: '#2ff3ff', life: 1, age: 0,
    })
    stepGame(g, DT)
    assert.equal(g.pickups.length, 1)
    assert.equal(g.pickups[0].kind, 'yellow')
    g.hitstopT = 0

    // Shielder deflects frontal pulse shot with shieldClank
    g.enemies.push({
      id: 902, kind: 'shielder', x: 400, y: 220, vx: 0, vy: 0,
      size: 19, hp: 4, maxHp: 4, t: 0, score: 180, flash: 0, phase: 0, shielded: true,
    })
    g.bullets.push({
      id: 903, kind: 'pulse', x: 386, y: 220, vx: 800, vy: 0,
      damage: 2, pierce: 0, hitIds: new Set(), color: '#2ff3ff', life: 1, age: 0,
    })
    g.events = []
    stepGame(g, DT)
    assert.equal(g.enemies[0].hp, 4)
    assert.ok(g.events.some(e => e.type === 'shieldClank'))

    // Helix crystal pierces the Shielder!
    g.bullets.push({
      id: 904, kind: 'helix', x: 388, y: 220, baseY: 220, amp: 0, phase: 0, vx: 800, vy: 0,
      damage: 4, pierce: 1, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
    })
    stepGame(g, DT)
    assert.equal(g.enemies.length, 0)
  })

  it('Bulkhead Laser Gate cycles idle -> warn -> active and damages ship on active contact', () => {
    const g = fresh()
    const gate = spawnLaserGate(g)
    gate.x = g.ship.x + 2
    gate.cycleT = gate.period - gate.activeDur + 0.1
    const livesBefore = g.lives
    stepGame(g, DT)
    assert.equal(gate.state, 'active')
    assert.equal(g.lives, livesBefore - 1)
  })

  it('Rear-Ambush Edge Warning spawns a Stalker flying right from behind', () => {
    const g = fresh()
    const w = spawnEdgeStalkerWarning(g)
    assert.equal(g.edgeWarnings.length, 1)
    advance(g, w.duration + 0.05)
    assert.equal(g.edgeWarnings.length, 0)
    const stalker = g.enemies.find(e => e.kind === 'stalker')
    assert.ok(stalker)
    assert.ok(stalker.vx < 0, 'negative vx moves stalker rightward')
  })
})

describe('Multi-phase Biomechanical Bosses & Sector Progression', () => {
  it('spawns all 6 sector bosses with destructible parts, phase breaks, and sector/loop progression', () => {
    const g = fresh()
    assert.equal(SECTORS.length, 6)
    for (let s = 0; s < SECTORS.length; s++) {
      assert.equal(g.sectorIdx, s)
      const b = spawnBoss(g)
      assert.equal(b.name, SECTORS[s].bossName)
      assert.ok(b.parts.length >= 2, `${b.name} has destructible parts`)
      b.entering = false
      b.targetX = 640
      stepGame(g, DT) // sync boss & part world positions

      // Destroy first part via player bullet
      const part = b.parts[0]
      part.hp = 1
      g.bullets.push({
        id: 7000 + s, kind: 'pulse', x: part.x - 8, y: part.y, vx: 500, vy: 0,
        damage: 2, pierce: 0, hitIds: new Set(), color: '#2ff3ff', life: 1, age: 0,
      })
      g.events = []
      stepGame(g, DT)
      assert.equal(part.alive, false)
      assert.ok(g.events.some(e => e.type === 'bossPartBreak'))
      g.hitstopT = 0

      // Dreadnought Bow Armor blocks core pulse shots until broken or pierced by T2+ beam
      if (b.kind === 'dreadnought') {
        const shield = b.parts.find(p => p.blocksCore)
        assert.ok(shield && shield.alive)
        const hpBefore = b.hp
        g.bullets.push({
          id: 7100, kind: 'pulse', x: b.x - 4, y: b.y, vx: 100, vy: 0,
          damage: 5, pierce: 0, hitIds: new Set(), color: '#2ff3ff', life: 1, age: 0,
        })
        stepGame(g, DT)
        assert.equal(b.hp, hpBefore, 'Bow armor protected Dreadnought core from standard pulse')
        shield.alive = false
      }

      // Drop boss below 55% HP -> Phase 2!
      b.hp = Math.floor(b.maxHp * 0.56)
      g.bullets.push({
        id: 7200 + s, kind: 'helix', x: b.x - 4, y: b.y, baseY: b.y, amp: 0, phase: 0, vx: 100, vy: 0,
        damage: 10, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
      })
      g.events = []
      stepGame(g, DT)
      assert.equal(b.phase, 2)
      assert.ok(g.events.some(e => e.type === 'bossPhase' && e.phase === 2))
      g.hitstopT = 0

      // Omega Seraph & Archon Leviathan have a Phase 3 overdrive!
      if (b.kind === 'seraph' || b.kind === 'leviathan') {
        if (b.kind === 'seraph') assert.equal(b.ring.broken, false)
        b.hp = Math.floor(b.maxHp * 0.25)
        g.bullets.push({
          id: 7250 + s, kind: 'helix', x: b.x - 4, y: b.y, baseY: b.y, amp: 0, phase: 0, vx: 100, vy: 0,
          damage: 2, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
        })
        stepGame(g, DT)
        assert.equal(b.phase, 3)
        if (b.kind === 'seraph') assert.equal(b.ring.broken, true)
        g.hitstopT = 0
      }

      // Kill boss -> advances to next sector (and Loop 2 after Sector 6!)
      b.hp = 1
      g.bullets.push({
        id: 7300 + s, kind: 'helix', x: b.x - 4, y: b.y, baseY: b.y, amp: 0, phase: 0, vx: 100, vy: 0,
        damage: 5, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
      })
      g.events = []
      stepGame(g, DT)
      assert.equal(g.boss, null)
      assert.ok(g.events.some(e => e.type === 'bossKill'))
      assert.equal(g.sectorIdx, (s + 1) % SECTORS.length)
      g.hitstopT = 0
    }
    assert.equal(g.loop, 2, 'clearing Sector 6 wraps cleanly into Loop 2')
    assert.ok(g.lives <= MAX_LIVES)
  })

  it('triggers Boss Warning after SECTOR_DURATION and opens terrain into a boss arena', () => {
    const g = fresh()
    g.sectorElapsed = SECTOR_DURATION
    stepGame(g, DT)
    assert.ok(g.bossWarningT > 0)
    assert.ok(g.events.some(e => e.type === 'bossWarning'))
    advance(g, BOSS_WARNING_TIME + 0.1)
    assert.ok(g.boss !== null)
    assert.ok(g.bossOpen > 0.7, 'terrain opened smoothly for the boss fight')
  })

  it('Force Pod boss ram deals tactical chip damage, respects closed Aegis ring, and piercing part-kill cascade stops cleanly', () => {
    const g = fresh()
    const b = spawnBoss(g)
    b.entering = false
    b.targetX = 640
    stepGame(g, DT)
    const startHp = b.hp
    // Launch pod right onto Dobkera-Prime core for 0.4 s -> chip damage only, nowhere near melting!
    toggleForce(g)
    g.force.vx = 0
    for (let i = 0; i < 24; i++) {
      g.force.x = b.x
      g.force.y = b.y
      stepGame(g, DT)
    }
    assert.ok(g.boss !== null, 'Dobkera-Prime survives 0.4s of Force Pod ramming')
    assert.ok(b.hp > startHp * 0.65, `chip damage should leave >65% HP (got ${b.hp}/${startHp})`)

    // Omega Seraph closed Aegis ring blocks Force Pod core ram with shieldClank
    g.boss = null
    g.sectorIdx = 3
    const seraph = spawnBoss(g)
    seraph.entering = false
    seraph.targetX = 640
    seraph.ring.angle = 0 // gap faces +x (right); -x (left) is closed armor!
    stepGame(g, DT)
    const seraphHp = seraph.hp
    g.force.mode = 'launched'
    g.force.vx = 0
    g.force.x = seraph.x - 16
    g.force.y = seraph.y
    g.force.ramCooldown = 0
    g.events = []
    stepGame(g, DT)
    assert.equal(seraph.hp, seraphHp, 'closed Aegis ring protects Seraph core from Force Pod ram')
    assert.ok(g.events.some(e => e.type === 'shieldClank'))

    // Piercing shot killing a boss part whose 5-HP cascade kills the boss breaks cleanly without hitting remaining parts
    seraph.hp = 2
    seraph.parts[0].hp = 1
    seraph.parts[1].hp = 10
    seraph.parts[1].ox = seraph.parts[0].ox
    seraph.parts[1].oy = seraph.parts[0].oy
    stepGame(g, DT)
    g.bullets.push({
      id: 8801, kind: 'helix', x: seraph.parts[0].x - 4, y: seraph.parts[0].y,
      baseY: seraph.parts[0].y, amp: 0, phase: 0, vx: 200, vy: 0,
      damage: 4, pierce: 3, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
    })
    g.events = []
    stepGame(g, DT)
    assert.equal(g.boss, null)
    assert.equal(seraph.parts[0].alive, false)
    assert.equal(seraph.parts[1].hp, 10, 'second part untouched after cascade killed boss')
  })
})

describe('Lives, death reset, quitRun, safe bottom band, and attract demo', () => {
  it('death strips sub-weapons and resets Force to Lv 1; quitRun emits deathEmit after delay', () => {
    const g = fresh()
    applyPickup(g, 'red', g.ship.x, g.ship.y)
    applyPickup(g, 'missiles', g.ship.x, g.ship.y)
    applyPickup(g, 'rapid', g.ship.x, g.ship.y)
    assert.equal(g.force.level, 2)
    assert.equal(g.upgrades.missiles, true)

    onShipHit(g)
    assert.equal(g.lives, LIVES_START - 1)
    assert.equal(g.force.level, 1)
    assert.equal(g.force.crystal, null)
    assert.equal(g.upgrades.missiles, false)
    assert.equal(g.upgrades.rapid, false)

    // quitRun immediately zeroes lives and emits deathEmit after ~0.9s
    g.hitstopT = 0
    quitRun(g)
    assert.equal(g.gameOver, true)
    assert.equal(g.lives, 0)
    advance(g, 1.0)
    assert.ok(g.events.some(e => e.type === 'deathEmit'))
  })

  it('respects --app-safe-bottom in both landscape and portrait orientations', () => {
    const land = fresh(1, { W: 900, H: 460, portrait: false, bandBottom: 50 })
    land.ship.y = 455
    stepGame(land, DT)
    assert.ok(land.ship.y <= 460 - 50 - 36)

    const port = fresh(2, { W: 667, H: 375, portrait: true, bandBottom: 50 })
    port.ship.x = 5
    stepGame(port, DT)
    assert.ok(port.ship.x >= 50 + 36)
  })

  it('cycles all 6 pickups via dropPickup and attract demo stays alive without emitting death', () => {
    const g = fresh()
    const seen = new Set()
    for (let i = 0; i < PICKUP_CYCLE.length; i++) {
      g.pickups = []
      const p = dropPickup(g, 500, 230)
      assert.ok(p && PICKUP_SPECS[p.kind])
      seen.add(p.kind)
    }
    assert.equal(seen.size, PICKUP_CYCLE.length)

    const demo = createGame({ W: 900, H: 460, rng: mulberry32(42) })
    startDemo(demo)
    advance(demo, 4.0)
    assert.equal(demo.gameOver, false)
    assert.ok(!demo.events.some(e => e.type === 'deathEmit'))
  })
})

describe('Sector 5 (Neon Reactor / Hyperion Core) & Sector 6 (Void Citadel / Archon Leviathan)', () => {
  it('S5 Magnetic Railgun locks lane telegraph and fires fast rail shot; Laser Sweeper sweeps beam arc', () => {
    const g = fresh(5)
    g.sectorIdx = 4
    assert.equal(currentSector(g).name, 'NEON REACTOR')
    const rail = spawnRailgun(g)
    rail.x = g.W * 0.78
    rail.parked = true
    rail.shotT = 0.01
    stepGame(g, DT)
    assert.ok(rail.railWarnT > 0.5, 'railgun enters telegraph state')
    g.events = []
    advance(g, 0.7)
    assert.ok(g.events.some(e => e.type === 'railFire'))
    assert.ok(g.ebullets.some(b => b.vx <= -450 && b.color === '#2ff3ff'))

    // Laser Sweeper telegraphs then sweeps active beam hitting ship in path
    const g2 = fresh(6)
    g2.sectorIdx = 4
    const sw = spawnSweeper(g2)
    sw.x = g2.ship.x + 110
    sw.y = g2.ship.y
    sw.parked = true
    sw.sweepAngle = Math.PI
    sw.sweepDir = 1
    sw.sweepActiveT = 0.5
    const livesBefore = g2.lives
    stepGame(g2, DT)
    assert.equal(g2.lives, livesBefore - 1, 'sweeper active laser damages ship in its beam')
  })

  it('S5 Hyperion Core has 4 destructible Cooling Rods -> Core Overheat (1.5x dmg) & sweeping Meltdown Lasers', () => {
    const g = fresh(11)
    g.sectorIdx = 4
    const b = spawnBoss(g)
    assert.equal(b.kind, 'hyperion')
    assert.equal(b.name, 'HYPERION CORE')
    assert.equal(b.parts.length, 4)
    assert.ok(b.parts.every(p => p.kind === 'coolRod'))
    assert.equal(b.overheated, false)
    b.entering = false
    b.targetX = 640
    stepGame(g, DT)

    // Phase 1 Meltdown Laser Sweep fires a sweeping laser whose angle changes while active
    b.laserT = 0.01
    stepGame(g, DT)
    assert.equal(b.lasers.length, 1)
    assert.ok(Math.abs(b.lasers[0].sweepRate) > 0.3)
    const startAngle = b.lasers[0].angle
    advance(g, b.lasers[0].warnT + 0.25)
    assert.notEqual(b.lasers[0].angle, startAngle, 'Meltdown Laser sweeps across angle while active')

    // Destroy all 4 Cooling Rods -> triggers Core Overheat (1.5x core damage!)
    for (let i = 0; i < b.parts.length; i++) {
      const rod = b.parts[i]
      rod.hp = 1
      g.bullets.push({
        id: 9100 + i, kind: 'pulse', x: rod.x - 4, y: rod.y, vx: 200, vy: 0,
        damage: 2, pierce: 0, hitIds: new Set(), color: '#2ff3ff', life: 1, age: 0,
      })
      stepGame(g, DT)
      g.hitstopT = 0
    }
    assert.equal(b.overheated, true, 'breaking all 4 cooling rods overheats Hyperion Core')

    // Overheated core takes 1.5x amplified damage (10 -> 15)
    const hpBefore = b.hp
    g.bullets.push({
      id: 9199, kind: 'helix', x: b.x - 4, y: b.y, baseY: b.y, amp: 0, phase: 0, vx: 100, vy: 0,
      damage: 10, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
    })
    stepGame(g, DT)
    assert.equal(hpBefore - b.hp, 15, 'overheated Hyperion Core takes 1.5x damage')

    // Phase 2 fires twin counter-sweeping Meltdown Lasers!
    b.lasers = []
    b.phase = 2
    b.laserT = 0.01
    stepGame(g, DT)
    assert.equal(b.lasers.length, 2, 'Phase 2 Hyperion fires twin counter-sweeping meltdown lasers')
    assert.ok(b.lasers[0].sweepRate * b.lasers[1].sweepRate < 0, 'twin lasers sweep in opposite directions')
  })

  it('S6 Void Hunters award 450 formation clear bonus; Archon Leviathan pincers detach & parry via Force Joust', () => {
    const g = fresh(21)
    g.sectorIdx = 5
    assert.equal(currentSector(g).name, 'VOID CITADEL')
    const squad = spawnHunterSquad(g)
    assert.equal(squad.length, 3)
    for (const h of squad) {
      h.x = 400
      h.y = g.ship.y
      h.hp = 1
    }
    g.events = []
    releaseWaveCannon(g, 2)
    g.hitstopT = 0
    advance(g, 0.35)
    assert.ok(g.events.some(e => e.type === 'formationClear' && e.bonus === 450))

    // Archon Leviathan detachable Force-Jousting pincers
    const b = spawnBoss(g)
    assert.equal(b.kind, 'leviathan')
    assert.equal(b.name, 'ARCHON LEVIATHAN')
    assert.equal(b.tail.length, 7)
    assert.equal(b.parts.length, 2)
    b.entering = false
    b.targetX = 660
    const pincer = b.parts[0]
    pincer.joustCooldown = 0.01
    stepGame(g, DT)
    assert.equal(pincer.joustState, 'telegraph')
    advance(g, 0.6)
    assert.equal(pincer.joustState, 'lunge', 'pincer detaches and lunges across the arena')

    // Intercept lunging pincer with Force Pod -> FORCE JOUST PARRY!
    const livesBefore = g.lives
    const hpBefore = pincer.hp
    pincer.x = g.force.x + 12
    pincer.y = g.force.y
    g.events = []
    stepGame(g, DT)
    assert.equal(pincer.joustState, 'stunned', 'Force Joust stuns & rebounds lunging pincer')
    assert.equal(g.lives, livesBefore, 'Force Joust parries cleanly with zero player damage')
    assert.equal(hpBefore - pincer.hp, 8, 'Force Joust deals 8 clash damage to pincer')
    assert.equal(g.podJousts, 1)
    assert.ok(g.events.some(e => e.type === 'forceJoust'))
  })
})

describe('Force Pod Tether Discharge (Resonance Amplifier) & Medals', () => {
  it('only triggers Resonance Amplifier for Tier 2/3 Wave Cannon passing through a launched Force Pod ahead', () => {
    // 1. Docked pod does NOT amplify Tier 2 beam
    const g1 = fresh(31)
    releaseWaveCannon(g1, 2)
    g1.hitstopT = 0
    advance(g1, 0.15)
    assert.equal(g1.resonanceCount, 0, 'docked Force Pod never triggers Resonance Amplifier')

    // 2. Tier 1 beam through launched Force Pod does NOT amplify
    const g2 = fresh(32)
    toggleForce(g2)
    advance(g2, 0.3)
    g2.force.x = g2.ship.x + 110
    g2.force.y = g2.ship.y
    releaseWaveCannon(g2, 1)
    advance(g2, 0.25)
    assert.equal(g2.resonanceCount, 0, 'Tier 1 Pulse Wave does not trigger Resonance Amplifier')

    // 3. Tier 2/3 beam through launched Force Pod ahead triggers RESONANCE AMPLIFIER + RESONANCE KILL medal!
    const g3 = fresh(33)
    toggleForce(g3)
    advance(g3, 0.25)
    g3.force.x = g3.ship.x + 110
    g3.force.y = g3.ship.y
    g3.chargeT = chargeTimeForTier(g3, 3) + 0.05
    assert.equal(canResonatePreview(g3), true, 'preview tether lights up when aligned')

    // Place a tough enemy behind the launched Force Pod
    g3.enemies.push({
      id: 9501, kind: 'gunship', x: g3.force.x + 110, y: g3.ship.y, vx: 0, vy: 0,
      size: 24, hp: 30, maxHp: 30, t: 0, score: 280, flash: 0, phase: 0, parked: true,
    })
    const multBefore = g3.mult
    const baseWidth = WAVE_TIERS[2].width
    const baseDmg = WAVE_TIERS[2].damage
    g3.events = []
    releaseWaveCannon(g3, 3)
    g3.hitstopT = 0
    let sawAmplified = false
    for (let i = 0; i < 30; i++) {
      stepGame(g3, DT)
      g3.hitstopT = 0
      if (g3.beams[0]?.amplified) {
        sawAmplified = true
        assert.ok(g3.beams[0].width > baseWidth * 1.5, 'beam widened by Resonance Amplifier')
        assert.ok(g3.beams[0].damage > baseDmg * 1.5, 'beam damage boosted by Resonance Amplifier')
      }
    }
    assert.equal(sawAmplified, true)
    assert.equal(g3.resonanceCount, 1)
    assert.ok(g3.mult > multBefore, 'Resonance Amplifier bumps score multiplier')
    assert.ok(g3.events.some(e => e.type === 'resonanceAmplify' && e.tier === 3))
    assert.equal(g3.enemies.length, 0, '30 HP gunship obliterated by amplified 36-dmg Nova Resonance!')
    assert.ok(g3.medals.includes('resonance_kill'), 'RESONANCE KILL medal awarded')
    assert.ok(g3.events.some(e => e.type === 'medal' && e.id === 'resonance_kill'))
  })

  it('awards ONE-LIFE SECTOR only when sector boss is cleared without taking a hit, and POD MASTER for Force mastery', () => {
    // Clean sector clear -> ONE-LIFE SECTOR medal!
    const g = fresh(41)
    const b = spawnBoss(g)
    b.entering = false
    b.hp = 1
    stepGame(g, DT)
    g.bullets.push({
      id: 9601, kind: 'helix', x: b.x - 4, y: b.y, baseY: b.y, amp: 0, phase: 0, vx: 100, vy: 0,
      damage: 5, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
    })
    g.events = []
    stepGame(g, DT)
    assert.ok(g.medals.includes('one_life_sector'))
    assert.ok(g.events.some(e => e.type === 'medal' && e.id === 'one_life_sector' && e.bonus === MEDAL_SPECS.one_life_sector.bonus))

    // Taking a hit voids ONE-LIFE SECTOR for that sector
    const gHit = fresh(42)
    onShipHit(gHit)
    gHit.hitstopT = 0
    gHit.ship.alive = true
    const b2 = spawnBoss(gHit)
    b2.entering = false
    b2.hp = 1
    stepGame(gHit, DT)
    gHit.bullets.push({
      id: 9602, kind: 'helix', x: b2.x - 4, y: b2.y, baseY: b2.y, amp: 0, phase: 0, vx: 100, vy: 0,
      damage: 5, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
    })
    stepGame(gHit, DT)
    assert.ok(!gHit.medals.includes('one_life_sector'), 'taking a hit prevents ONE-LIFE SECTOR medal')

    // POD MASTER: Lv 3 Force + 5 pod ram kills
    const gPod = fresh(43)
    applyPickup(gPod, 'red', gPod.ship.x, gPod.ship.y)
    applyPickup(gPod, 'blue', gPod.ship.x, gPod.ship.y)
    assert.equal(gPod.force.level, 3)
    toggleForce(gPod)
    gPod.force.vx = 0
    gPod.force.x = 420
    gPod.force.y = 230
    for (let i = 0; i < 5; i++) {
      gPod.enemies.push({
        id: 9700 + i, kind: 'drone', x: 422, y: 230, vx: 0, vy: 0,
        size: 13, hp: 1, maxHp: 1, t: 0, score: 55, flash: 0, phase: 0,
      })
    }
    advance(gPod, 0.1)
    assert.ok(gPod.medals.includes('pod_master'), 'POD MASTER awarded after Lv3 + 5 Force kills')
  })

  it('tracks crisp sectorProgress(g) from 0 to 1 in Campaign and across all 6 bosses in Boss Rush', () => {
    const g = fresh(51)
    assert.equal(sectorProgress(g), 0)
    g.sectorElapsed = SECTOR_DURATION / 2
    assert.ok(Math.abs(sectorProgress(g) - 0.5) < 1e-6)
    g.boss = spawnBoss(g)
    assert.equal(sectorProgress(g), 1)
  })
})

describe('Boss Rush Mode (6 Back-to-Back Bosses + Mid-Rush POW Resupply + Clear)', () => {
  it('fights all 6 bosses back-to-back, triggers Mid-Rush POW Resupply after Boss 3, and clears after Boss 6', () => {
    const g = createGame({ W: 900, H: 460, rng: mulberry32(99) })
    startRun(g, 'boss_rush')
    assert.equal(g.mode, 'boss_rush')
    assert.equal(g.force.level, 2)
    assert.equal(g.force.crystal, 'red')
    assert.ok(g.bossWarningT > 0)

    const defeated = []
    for (let idx = 0; idx < SECTORS.length; idx++) {
      // Wait for boss warning / inter-boss breather to spawn boss
      let safety = 0
      while (!g.boss && safety++ < 400) {
        stepGame(g, DT)
        g.hitstopT = 0
      }
      assert.ok(g.boss, `Boss ${idx + 1} spawned`)
      assert.equal(g.boss.kind, SECTORS[idx].bossKind)
      assert.equal(g.rushBossIndex, idx)
      assert.equal(sectorProgress(g), idx / SECTORS.length)

      // Simulate losing a life before Boss 3 finishes so Mid-Rush Resupply restores 1UP!
      if (idx === 2) g.lives = LIVES_START - 1

      // Defeat boss
      g.boss.entering = false
      g.boss.hp = 1
      g.boss.parts.forEach(p => { p.alive = false })
      stepGame(g, DT)
      g.bullets.push({
        id: 9800 + idx, kind: 'helix', x: g.boss.x - 4, y: g.boss.y, baseY: g.boss.y, amp: 0, phase: 0,
        vx: 100, vy: 0, damage: 10, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
      })
      g.events = []
      stepGame(g, DT)
      g.hitstopT = 0
      defeated.push(SECTORS[idx].bossKind)

      if (idx === 2) {
        // Right after Boss 3 -> Mid-Rush POW Resupply crate & life restore!
        assert.equal(g.rushResupplyDone, true)
        assert.equal(g.lives, LIVES_START, 'Mid-Rush Resupply restored +1 life')
        assert.ok(g.pickups.length >= 2, 'Mid-Rush Resupply dropped 2 POW crates')
        assert.ok(g.events.some(e => e.type === 'bossRushResupply'))
      }
      if (idx === SECTORS.length - 1) {
        assert.equal(g.rushCompleted, true)
        assert.equal(g.gameOver, true)
        assert.ok(g.rushTime > 0)
        assert.ok(g.events.some(e => e.type === 'bossRushClear'))
      }
    }

    assert.deepEqual(defeated, ['dobkera', 'dreadnought', 'hydra', 'seraph', 'hyperion', 'leviathan'])
    assert.equal(sectorProgress(g), 1)
    assert.equal(g.gates.length, 0, 'Boss Rush never spawns regular bulkhead laser gates')

    // Delayed deathEmit fires cleanly so Landing displays RUSH CLEAR!
    advance(g, 0.8)
    assert.ok(g.events.some(e => e.type === 'deathEmit'))
  })

  it('spawnRushResupply helper drops a crystal + sub-weapon upgrade even when pickups exist', () => {
    const g = fresh(101)
    g.mode = 'boss_rush'
    const drops = spawnRushResupply(g)
    assert.equal(drops.length, 2)
    assert.ok(drops.some(p => PICKUP_SPECS[p.kind].isCrystal))
    assert.ok(drops.some(p => !PICKUP_SPECS[p.kind].isCrystal))
  })
})
