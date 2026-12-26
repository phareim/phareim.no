import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  PHANTOM, SHADOW_RIVAL, SHADOW_TELEGRAPH_FLOOR,
  phantomRivalHp, phantomRivalBounty, shadowAttackFor, shadowHitCue,
  phantomCrystalWall, phantomRingPos, shadowWeave,
  createPhantomState, beginPhantomDetour, collectPhantomRing,
  breakPhantomCrystal, damageShadowRival, stepPhantom,
} from '../themes/starfox/phantom.ts'
import { LANE, LANES, laneOf } from '../themes/starfox/balance.ts'
import { mulberry32 } from '../themes/starfox/encounters.ts'

describe('Star Fox Phantom Belt detour', () => {
  it('walks entering → gauntlet → rival → exiting → inactive without softlocking', () => {
    const st = createPhantomState(1)
    assert.equal(st.phase, 'inactive')
    beginPhantomDetour(st, 1)
    assert.equal(st.phase, 'entering')

    const seenPhases = new Set([st.phase])
    let waves = 0
    let rings = 0
    let rivalArrived = false
    let rivalEscaped = false
    let finished = false
    const ev = {
      enteredGauntlet: false, spawnWave: null, spawnRing: null,
      rivalArrive: false, rivalEscaped: false, startExit: false, finished: false,
    }
    const maxSteps = 2000
    for (let i = 0; i < maxSteps && !finished; i++) {
      stepPhantom(st, 1 / 30, ev)
      seenPhases.add(st.phase)
      if (ev.spawnWave !== null) waves++
      if (ev.spawnRing !== null) rings++
      if (ev.rivalArrive) rivalArrived = true
      if (ev.rivalEscaped) rivalEscaped = true
      if (ev.finished) finished = true
    }

    assert.equal(finished, true, 'Phantom Belt always terminates cleanly')
    assert.equal(st.phase, 'inactive')
    assert.ok(seenPhases.has('gauntlet') && seenPhases.has('rival') && seenPhases.has('exiting'))
    assert.equal(waves, PHANTOM.crystalWaves)
    assert.equal(rings, PHANTOM.ringCount)
    assert.equal(rivalArrived, true)
    assert.equal(rivalEscaped, true, 'if rival is not shot down he escapes when time expires')
  })

  it('always leaves at least two open lanes in every crystal asteroid wall', () => {
    const rng = mulberry32(42)
    for (let w = 0; w < 20; w++) {
      const wall = phantomCrystalWall(w, rng)
      assert.equal(wall.lanes.length, LANES)
      const open = wall.lanes.filter(blocked => !blocked).length
      assert.ok(open >= 2, `wave ${w} leaves ${open} open lanes`)
      assert.equal(wall.lanes[wall.gapLane], false, `wave ${w} gapLane is open`)
      assert.ok(wall.yNorm >= 0.2 && wall.yNorm <= 0.85)
    }
  })

  it('places all 5 Phantom gold score rings inside open lanes of their paired crystal waves and pays boost + full-sweep bonuses', () => {
    const rng = mulberry32(99)
    for (let i = 0; i < PHANTOM.ringCount; i++) {
      const p = phantomRingPos(i)
      assert.ok(Math.abs(p.x) <= 0.85 && p.y >= 0.2 && p.y <= 0.85, `ring ${i}`)
      const pairedWall = phantomCrystalWall(i + 1, rng)
      const lane = laneOf(p.x)
      assert.equal(pairedWall.lanes[lane], false, `ring ${i} (lane ${lane}) must sit inside an open lane of crystal wave ${i + 1}`)
    }
    const st = createPhantomState(1)
    beginPhantomDetour(st, 1)
    const normal = collectPhantomRing(st, false)
    const boosted = collectPhantomRing(st, true)
    assert.equal(normal.score, PHANTOM.ringScore)
    assert.equal(normal.heal, PHANTOM.ringHeal)
    assert.ok(boosted.score > normal.score, 'boosting through a Phantom ring pays more')
    assert.equal(normal.allCleared, false)
    collectPhantomRing(st, false)
    collectPhantomRing(st, false)
    const fifth = collectPhantomRing(st, false)
    assert.equal(fifth.allCleared, true)
    assert.equal(fifth.score, PHANTOM.ringScore + PHANTOM.allRingsBonus)
    // Extra ring does not re-trigger allRingsBonus
    const extra = collectPhantomRing(st, false)
    assert.equal(extra.allCleared, false)
  })

  it('awards Crystal Breaker bonus once when shattering enough crystal asteroids', () => {
    const st = createPhantomState(1)
    beginPhantomDetour(st, 1)
    let breakerCount = 0
    for (let i = 1; i <= PHANTOM.crystalBreakerTarget + 2; i++) {
      const res = breakPhantomCrystal(st, 2)
      assert.equal(res.score, PHANTOM.crystalScore * 2)
      if (res.breakerBonus > 0) {
        breakerCount++
        assert.equal(i, PHANTOM.crystalBreakerTarget)
        assert.equal(res.breakerBonus, PHANTOM.crystalBreakerBonus)
      }
    }
    assert.equal(breakerCount, 1)
  })
})

describe('Star Fox Shadow Wing Rival encounter', () => {
  it('scales rival HP and huge bounty across ECHO loops and enforces telegraph floor', () => {
    assert.equal(phantomRivalHp(1), SHADOW_RIVAL.baseHp)
    assert.ok(phantomRivalHp(6) > phantomRivalHp(1))
    assert.ok(phantomRivalHp(11) > phantomRivalHp(6))
    assert.equal(phantomRivalBounty(1), SHADOW_RIVAL.baseBounty)
    assert.ok(phantomRivalBounty(6) > phantomRivalBounty(1))
    assert.ok(SHADOW_RIVAL.baseBounty >= 3000)

    for (let step = 0; step < 9; step++) {
      const atk = shadowAttackFor(step)
      assert.ok(atk.telegraph >= SHADOW_TELEGRAPH_FLOOR, `${atk.id} telegraph >= floor`)
      assert.ok(atk.bolts >= 2 && atk.boltMul >= 1)
    }
  })

  it('flies an in-bounds figure-8 weave across desktop and portrait corridors', () => {
    const pt = { x: 0, y: 0, z: 0 }
    for (const laneX of [LANE.xWide, LANE.xPortrait]) {
      for (let t = 0; t <= 12; t += 0.25) {
        shadowWeave(t, laneX, pt)
        assert.ok(Math.abs(pt.x) <= laneX, `x=${pt.x} within ±${laneX}`)
        assert.ok(pt.y >= LANE.yLo && pt.y <= LANE.yHi, `y=${pt.y} inside vertical lane`)
        assert.ok(pt.z <= -30 && pt.z >= -65, `z=${pt.z} in mid-field arena`)
      }
    }
  })

  it('triggers intercom trash-talk hit cues and transitions to early victory + return warp on defeat', () => {
    assert.equal(shadowHitCue(0.7, 0.6), 'shadow:hit')
    assert.equal(shadowHitCue(0.4, 0.25), 'shadow:hit')
    assert.equal(shadowHitCue(0.5, 0.45), null)

    const st = createPhantomState(3)
    beginPhantomDetour(st, 3)
    // Advance until Shadow Wing arrives
    while (st.phase !== 'rival') stepPhantom(st, 0.1)

    const chip = damageShadowRival(st, Math.ceil(st.rivalMaxHp * 0.4))
    assert.equal(chip.defeated, false)
    assert.equal(chip.cue, 'shadow:hit')

    const finish = damageShadowRival(st, st.rivalMaxHp)
    assert.equal(finish.defeated, true)
    assert.equal(finish.cue, 'shadow:down')
    assert.equal(finish.bounty, phantomRivalBounty(3))
    assert.equal(st.phase, 'victory')
    assert.equal(st.rivalDefeated, true)
    assert.ok(st.totalBonus >= finish.bounty)

    // Victory transitions smoothly to exiting → inactive without rivalEscaped
    let startExit = false
    let finished = false
    let escaped = false
    for (let i = 0; i < 400 && !finished; i++) {
      const ev = stepPhantom(st, 0.05)
      if (ev.startExit) startExit = true
      if (ev.rivalEscaped) escaped = true
      if (ev.finished) finished = true
    }
    assert.equal(startExit, true)
    assert.equal(finished, true)
    assert.equal(escaped, false)
    assert.equal(st.phase, 'inactive')
  })
})
