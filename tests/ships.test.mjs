import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  SHIPS, SHIP_IDS, STARTER_SHIP, UNLOCK_DISTINCT_GAMES,
  shipById, isShipId, unlockedShipIds, isShipUnlocked,
  unlockProgress, shipStates,
  SHIP_SPECS, shipSpecs, SHIP_HARDPOINTS, shipHardpoints,
  SHIP_FLAIRS, FLAIR_IDS, DEFAULT_FLAIR, SHIP_FLAIR_STORAGE_KEY,
  flairById, isFlairId, applyShipFlair, readShipFlair, writeShipFlair,
} from '../themes/ships/ships.ts'
import {
  PILOT_RANKS, computePilotMastery, rankForPoints, nextRankFor,
} from '../themes/hangar/mastery.ts'
import {
  HERO_YAW, HERO_PITCH, PITCH_LIMIT, createBaySim,
} from '../themes/hangar/baySim.ts'
import {
  createHangarAudio, cueFire, cueBlueprint, cueFlair,
} from '../themes/hangar/audioCues.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

describe('ship catalogue', () => {
  it('lists exactly two ships with distinct ids and valid hex colours', () => {
    assert.deepEqual(SHIP_IDS, ['dart', 'vandal'])
    assert.equal(new Set(SHIP_IDS).size, SHIPS.length)
    for (const s of SHIPS) {
      assert.ok(s.name.length > 0, s.id)
      assert.ok(s.tagline.length > 0, s.id)
      assert.ok(['dart', 'vandal'].includes(s.variant), s.id)
      for (const c of Object.values(s.colors)) {
        assert.match(c, /^#[0-9a-f]{6}$/i, `${s.id} colour ${c}`)
      }
    }
  })

  it('resolves defs by id and rejects the rest', () => {
    assert.equal(shipById('dart')?.name, 'Dart')
    assert.equal(shipById('vandal')?.variant, 'vandal')
    assert.equal(shipById('x-wing'), undefined)
    assert.equal(shipById(42), undefined)
    assert.equal(isShipId('dart'), true)
    assert.equal(isShipId('tie-fighter'), false)
    assert.equal(isShipId(null), false)
  })

  it('starts every player on the dart', () => {
    assert.equal(STARTER_SHIP, 'dart')
    assert.ok(isShipId(STARTER_SHIP))
  })
})

describe('ship unlock', () => {
  it('needs four distinct games for the second ship', () => {
    assert.equal(UNLOCK_DISTINCT_GAMES, 4)
    assert.deepEqual(unlockedShipIds(0), ['dart'])
    assert.deepEqual(unlockedShipIds(3), ['dart'])
    assert.deepEqual(unlockedShipIds(4), ['dart', 'vandal'])
    assert.deepEqual(unlockedShipIds(6), ['dart', 'vandal'])
  })

  it('gates each ship on the distinct count', () => {
    assert.equal(isShipUnlocked('dart', 0), true)
    assert.equal(isShipUnlocked('vandal', 3), false)
    assert.equal(isShipUnlocked('vandal', 4), true)
  })

  it('reports progress toward the unlock', () => {
    assert.deepEqual(unlockProgress(1), { unlocked: false, remaining: 3 })
    assert.deepEqual(unlockProgress(4), { unlocked: true, remaining: 0 })
    assert.deepEqual(unlockProgress(9), { unlocked: true, remaining: 0 })
  })

  it('builds per-ship states with reserved xp/level fields', () => {
    const states = shipStates(2)
    assert.equal(states.length, 2)
    assert.deepEqual(states[0], { id: 'dart', unlocked: true, xp: 0, level: 1 })
    assert.deepEqual(states[1], { id: 'vandal', unlocked: false, xp: 0, level: 1 })
    assert.equal(shipStates(4)[1].unlocked, true)
  })
})

describe('ship specs, hardpoints and flairs', () => {
  it('exposes bounded 1..5 specs and distinct dart vs vandal weapon hardpoints', () => {
    for (const id of SHIP_IDS) {
      const sp = shipSpecs(id)
      assert.ok(sp.role.length > 0 && sp.frame.length > 0 && sp.armament.length > 0)
      for (const n of [sp.speed, sp.armor, sp.firepower, sp.handling]) {
        assert.ok(Number.isInteger(n) && n >= 1 && n <= 5, `${id} stat ${n}`)
      }
    }
    assert.ok(SHIP_SPECS.dart.handling > SHIP_SPECS.vandal.handling)
    assert.ok(SHIP_SPECS.vandal.firepower > SHIP_SPECS.dart.firepower)
    assert.equal(shipHardpoints('dart').muzzles.length, 2)
    assert.equal(shipHardpoints('vandal').muzzles.length, 3)
    assert.ok(SHIP_HARDPOINTS.vandal.viewerZ > SHIP_HARDPOINTS.dart.viewerZ)
    // Unknown ship falls back safely to starter.
    assert.deepEqual(shipSpecs('nope'), SHIP_SPECS.dart)
    assert.deepEqual(shipHardpoints('nope'), SHIP_HARDPOINTS.dart)
  })

  it('defines valid neon-palette flairs and applies overrides without mutating base defs', () => {
    assert.equal(DEFAULT_FLAIR, 'factory')
    assert.equal(new Set(FLAIR_IDS).size, SHIP_FLAIRS.length)
    assert.equal(isFlairId('factory'), true)
    assert.equal(isFlairId('neon'), true)
    assert.equal(isFlairId('invalid-livery'), false)
    for (const fl of SHIP_FLAIRS) {
      assert.match(fl.swatch, /^#[0-9a-f]{6}$/i)
      assert.match(fl.accent, /^#[0-9a-f]{6}$/i)
      if (fl.colors) {
        for (const c of Object.values(fl.colors)) assert.match(c, /^#[0-9a-f]{6}$/i)
      }
    }
    const dart = shipById('dart')
    assert.ok(dart)
    assert.equal(applyShipFlair(dart, 'factory'), dart)
    assert.equal(applyShipFlair(dart, 'unknown'), dart)
    const solar = applyShipFlair(dart, 'solar')
    assert.notEqual(solar, dart)
    assert.equal(solar.colors.hull, flairById('solar').colors.hull)
    assert.equal(dart.colors.hull, '#2ff3ff', 'base def must remain untouched')
  })

  it('reads and writes ship flair safely with or without localStorage', () => {
    const prev = globalThis.localStorage
    try {
      delete globalThis.localStorage
      assert.equal(readShipFlair(), DEFAULT_FLAIR)
      writeShipFlair('neon') // no-op without throwing

      const store = new Map()
      globalThis.localStorage = {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)) },
        removeItem: k => { store.delete(k) },
      }
      assert.equal(readShipFlair(), DEFAULT_FLAIR)
      writeShipFlair('jade')
      assert.equal(store.get(SHIP_FLAIR_STORAGE_KEY), 'jade')
      assert.equal(readShipFlair(), 'jade')
      writeShipFlair('bogus')
      assert.equal(readShipFlair(), 'jade', 'invalid flair must not overwrite valid selection')
      store.set(SHIP_FLAIR_STORAGE_KEY, 'corrupt')
      assert.equal(readShipFlair(), DEFAULT_FLAIR)
    } finally {
      if (prev === undefined) delete globalThis.localStorage
      else globalThis.localStorage = prev
    }
  })
})

describe('pilot mastery and callsign rank badges', () => {
  it('starts a fresh pilot as CADET with 0 MP and all badges unearned', () => {
    const m = computePilotMastery({ bests: {}, distinctGames: 0, saves: {} })
    assert.equal(m.points, 0)
    assert.equal(m.rank.id, 'cadet')
    assert.equal(m.nextRank?.id, 'scout')
    assert.equal(m.progressPct, 0)
    assert.equal(m.pointsToNext, PILOT_RANKS[1].minPoints)
    assert.equal(m.crowns, 0)
    assert.equal(m.podiums, 0)
    assert.equal(m.bestRank, null)
    assert.equal(m.badges.length, 6)
    assert.ok(m.badges.every(b => !b.earned))
  })

  it('advances ranks monotonically and awards commendation badges from existing profile data', () => {
    const mid = computePilotMastery({
      bests: {
        starfox: { score: 48_000, rank: 1 },
        breakout: { score: 25_000, rank: 2 },
        rtype: { score: 12_000, rank: 5 },
        invaders: { score: 8_000, rank: 14 },
        invasive: null,
      },
      distinctGames: 4,
      saves: {
        zelda: { data: { step: 3 }, savedAt: 10, best: null, clears: 0 },
        anotherworld: { data: null, savedAt: 20, best: 420, clears: 1 },
      },
    })
    assert.equal(mid.crowns, 1)
    assert.equal(mid.podiums, 2)
    assert.equal(mid.bestRank, 1)
    assert.equal(mid.startedAdventures, 2)
    assert.equal(mid.clearedAdventures, 1)
    assert.ok(mid.points >= PILOT_RANKS[4].minPoints)
    assert.ok(mid.progressPct >= 0 && mid.progressPct <= 100)
    const earned = new Set(mid.badges.filter(b => b.earned).map(b => b.id))
    assert.ok(earned.has('first-flight'))
    assert.ok(earned.has('vandal-wing'))
    assert.ok(earned.has('cabinet-crown'))
    assert.ok(earned.has('podium-ace'))
    assert.ok(earned.has('quest-walker'))
    assert.ok(!earned.has('arcade-tour'))

    // Full arcade legend caps cleanly at rank VII with 100% progress and no nextRank.
    const legend = computePilotMastery({
      bests: {
        voyagers2: { score: 400_000, rank: 1 },
        breakout: { score: 200_000, rank: 1 },
        rtype: { score: 350_000, rank: 1 },
        invaders: { score: 120_000, rank: 1 },
        invasive: { score: 900_000, rank: 1 },
        starfox: { score: 500_000, rank: 1 },
        outrun: { score: 1_200_000, rank: 1 },
      },
      distinctGames: 7,
      saves: {
        zelda: { data: null, savedAt: 1, best: 900, clears: 2 },
        anotherworld: { data: null, savedAt: 2, best: 300, clears: 1 },
      },
    })
    assert.equal(legend.rank.id, 'legend')
    assert.equal(legend.nextRank, null)
    assert.equal(legend.progressPct, 100)
    assert.equal(legend.pointsToNext, 0)
    assert.equal(legend.crowns, 7)
    assert.ok(legend.badges.every(b => b.earned))
    assert.equal(legend.badges.find(b => b.id === 'cabinet-crown')?.label, 'CROWN ×7')
    assert.equal(nextRankFor(rankForPoints(999_999)), null)
  })
})

describe('hangar 3D bay simulation', () => {
  it('supports drag orbit, clamps pitch, glides with inertia, and springs back on resetView', () => {
    const sim = createBaySim(7)
    const startY = sim.state.rotY
    sim.beginDrag()
    sim.drag(40, 200)
    assert.ok(sim.state.rotY > startY)
    assert.equal(sim.state.rotX, PITCH_LIMIT, 'pitch clamps at upper limit')
    sim.drag(16, -600)
    assert.equal(sim.state.rotX, -PITCH_LIMIT, 'pitch clamps at lower limit')
    sim.endDrag()

    const afterRelease = sim.state.rotY
    sim.step(1 / 60, false)
    assert.ok(sim.state.rotY !== afterRelease, 'momentum carries rotation after release')

    sim.resetView()
    for (let i = 0; i < 90; i++) sim.step(1 / 60, true)
    assert.ok(Math.abs(sim.state.rotY - HERO_YAW) < 0.02)
    assert.ok(Math.abs(sim.state.rotX - HERO_PITCH) < 0.02)
    assert.equal(sim.state.needsFrame, false, 'reduced motion sleeps cleanly once settled')
  })

  it('fires 3-round staggered volleys from all ship hardpoints with recoil and bolt expiry', () => {
    const sim = createBaySim(11)
    // Dart: 2 wingtip cannons
    sim.fireVolley(shipHardpoints('dart').muzzles, false)
    assert.equal(sim.state.bolts.length, 2, 'first dart burst spawns immediately')
    assert.ok(sim.state.recoilZ > 0)
    assert.equal(sim.state.muzzleFlash, 1)

    // Advance past second and third staggered rounds (0.085s and 0.17s)
    for (let i = 0; i < 12; i++) sim.step(1 / 60, false)
    assert.equal(sim.state.bolts.length, 6, 'all three twin rounds in flight')
    assert.ok(sim.state.bolts[0].z < shipHardpoints('dart').muzzles[0][2], 'bolts fly forward along -Z')

    // Let bolts expire cleanly
    for (let i = 0; i < 45; i++) sim.step(1 / 60, false)
    assert.equal(sim.state.bolts.length, 0)
    assert.equal(sim.state.recoilZ, 0)

    // Vandal: 3 muzzles (wingtips + chin cannon)
    sim.fireVolley(shipHardpoints('vandal').muzzles, true)
    assert.equal(sim.state.bolts.length, 3)
    assert.ok(sim.state.bolts.every(b => b.heavy))
  })

  it('ramps afterburner thrust with exhaust sparks and sweeps blueprint scanline', () => {
    const sim = createBaySim(19)
    sim.setBurnHeld(true)
    for (let i = 0; i < 20; i++) sim.step(1 / 60, false)
    assert.ok(sim.state.burnLevel > 0.8)
    assert.ok(sim.state.burnPct >= 80)
    assert.ok(sim.state.sparks.length > 0)

    sim.setBurnHeld(false)
    for (let i = 0; i < 90; i++) sim.step(1 / 60, false)
    assert.equal(sim.state.burnLevel, 0)
    assert.equal(sim.state.sparks.length, 0)

    sim.pulseBurn(0.4)
    for (let i = 0; i < 10; i++) sim.step(1 / 60, false)
    assert.ok(sim.state.burnLevel > 0.5)

    sim.setBlueprint(true)
    const y0 = sim.state.scanY
    for (let i = 0; i < 20; i++) sim.step(1 / 60, false)
    assert.equal(sim.state.blueprint, true)
    assert.notEqual(sim.state.scanY, y0, 'blueprint scan plane sweeps across hull')
  })
})

describe('hangar procedural audio cues and bundle contract', () => {
  it('dispatches valid tone and noise events for every bay interaction', () => {
    const tones = []
    const noises = []
    const audio = createHangarAudio({
      tone: ev => tones.push(ev),
      noise: ev => noises.push(ev),
    })
    audio.click()
    audio.switchShip(1)
    audio.switchShip(-1)
    audio.equip()
    audio.locked()
    audio.fire('dart')
    audio.fire('vandal')
    audio.afterburner()
    audio.blueprint(true)
    audio.blueprint(false)
    audio.flair(2)
    audio.resetView()

    assert.ok(tones.length > 20)
    assert.ok(noises.length >= 6)
    for (const t of tones) assert.ok(t.dur > 0 && t.vol > 0 && t.vol <= 1)
    for (const n of noises) assert.ok(n.dur > 0 && n.vol > 0 && n.vol <= 1)

    // Vandal volley includes noise punch; Dart is crisp twin laser.
    assert.ok(cueFire('vandal').some(e => e.kind === 'noise'))
    assert.ok(cueFire('dart').every(e => e.kind === 'tone'))
    // Blueprint on rises in pitch; off descends.
    const bpOn = cueBlueprint(true)
    const bpOff = cueBlueprint(false)
    assert.ok(bpOn[bpOn.length - 1].note > bpOn[0].note)
    assert.ok(bpOff[bpOff.length - 1].note < bpOff[0].note)
    // Flair wraps negative or out-of-range indexes safely.
    assert.equal(cueFlair(-1).length, 2)
    assert.equal(cueFlair(99).length, 2)
  })

  it('keeps heavy 3D and backdrop modules behind defineAsyncComponent in Hangar Landing.vue', () => {
    const src = readFileSync(resolve(root, 'themes/hangar/Landing.vue'), 'utf8')
    assert.doesNotMatch(src, /^\s*import\s+.*from\s+['"]three['"]/m)
    assert.doesNotMatch(src, /^\s*import\s+.*ShipViewer/m)
    assert.doesNotMatch(src, /^\s*import\s+.*Horizon/m)
    assert.doesNotMatch(src, /^\s*import\s+.*themes\/ships\/three/m)
    assert.match(src, /defineAsyncComponent\(\(\) => import\('\.\/ShipViewer\.vue'\)\)/)
    assert.match(src, /defineAsyncComponent\(\(\) => import\('\.\/Horizon\.vue'\)\)/)
  })
})
