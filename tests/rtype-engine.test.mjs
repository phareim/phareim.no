import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  LIVES_START, MAX_LIVES, PICKUP_CYCLE, PICKUP_SPECS, SECTORS, SECTOR_DURATION,
  BOSS_WARNING_TIME, WAVE_TIERS, QUICK_CHARGE_MUL,
  applyPickup, ceilYAt, chargeTimeForTier, createGame, currentChargeTier, currentSector,
  dropPickup, fireCrystalVolley, fireOnce, flipForce, floorYAt, insideTerrain,
  mulberry32, onShipHit, quitRun, releaseWaveCannon, resizeGame, spawnBoss,
  spawnEdgeStalkerWarning, spawnLaserGate, spawnPowCarrier, startDemo, startRun,
  stepGame, toggleForce,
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
  it('terrain collision matches interpolated ceiling/floor across all 4 sector styles and viewport heights', () => {
    for (let s = 0; s < SECTORS.length; s++) {
      for (const h of [320, 375, 667, 900]) {
        const g = fresh(s + 1, { W: 900, H: h })
        g.sectorIdx = s
        g.sectorElapsed = 30
        g.scrollX = 1273 + s * 411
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
  it('spawns all 4 sector bosses with destructible parts, phase breaks, and sector/loop progression', () => {
    const g = fresh()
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

      // Omega Seraph shatters its rotating Aegis Ring in Phase 3!
      if (b.kind === 'seraph') {
        assert.equal(b.ring.broken, false)
        b.hp = Math.floor(b.maxHp * 0.25)
        g.bullets.push({
          id: 7250, kind: 'helix', x: b.x - 4, y: b.y, baseY: b.y, amp: 0, phase: 0, vx: 100, vy: 0,
          damage: 2, pierce: 0, hitIds: new Set(), color: '#ff3b5c', life: 1, age: 0,
        })
        stepGame(g, DT)
        assert.equal(b.phase, 3)
        assert.equal(b.ring.broken, true)
        g.hitstopT = 0
      }

      // Kill boss -> advances to next sector (and Loop 2 after Sector 4!)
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
    assert.equal(g.loop, 2, 'clearing Sector 4 wraps cleanly into Loop 2')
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
