// Space Invaders (Neon Coast Edition): pure simulation tests in Node.
// Covers invader roles (divers, shielded crabs, splitters + mini-mites),
// scorch-edged destructible bunkers + repair, power-ups (pierce, spread,
// rapid, blast, repair), combo streaks & Fever Overdrive, saucers & command
// ships, Dreadnought boss waves, dynamic heartbeat acceleration, and hitstop.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  BOSS_EVERY,
  BOSS_RUSH_ORDER,
  COMBO_WINDOW,
  DAILY_FORMATIONS,
  DAILY_WAVES,
  FEVER_DURATION,
  FEVER_THRESHOLD,
  LIVES,
  MEDALS,
  PICKUP_LABELS,
  ROWS,
  WAVE_NAMES,
  WEAPON_DURATION,
  abductorRect,
  bossCoreRect,
  bossTurretRect,
  bossVariantForWave,
  bossVariantName,
  buildWave,
  bunkerIntegrity,
  canFire,
  createGame,
  dailyDateKey,
  dailyPlanForDate,
  doStep,
  dropPickup,
  evaluateWaveMedals,
  fire,
  hitBunkerAt,
  invaderRect,
  isBossWave,
  killInvader,
  mulberry32,
  onCannonHit,
  quitRun,
  repairBunkers,
  seedFromDateKey,
  spawnAbductor,
  spawnSaucer,
  startDemo,
  startRun,
  stepGame,
  stepIntervalMs,
  updateBombs,
  updateShots,
  wingmanRect,
} from '../themes/invaders/engine.ts'
import { glyphRows } from '../themes/base/pixel/font.ts'

const IDLE = { left: false, right: false, fire: false, touchX: null }
const DT = 1 / 60

function freshRun(seed = 7, SW = 1024, SH = 768) {
  const g = createGame({ SW, SH, stageK: 4, rng: mulberry32(seed) })
  startRun(g)
  g.bombAcc = 999
  g.saucerTimer = 999
  g.diverCooldown = 999
  g.events.length = 0
  return g
}

function advance(g, seconds, input = IDLE) {
  const events = []
  const steps = Math.max(1, Math.round(seconds / DT))
  for (let i = 0; i < steps; i++) {
    stepGame(g, DT, input)
    events.push(...g.events)
    g.events.length = 0
  }
  return events
}

function makeBolt(x, y, opts = {}) {
  return {
    id: opts.id ?? 700,
    volleyId: opts.volleyId ?? 700,
    x,
    y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? -900,
    weapon: opts.weapon ?? null,
    fever: opts.fever ?? false,
    hitIds: new Set(),
    trail: [],
  }
}

describe('escalating waves and distinct invader roles', () => {
  it('assigns classic rows with elite divers, shielded crabs, and wave-3+ splitters', () => {
    const g = freshRun(1, 1024, 768)
    assert.equal(g.cols, 11)
    assert.equal(g.grid[0][5].role, 'diver')
    assert.equal(g.grid[1][0].role, 'shielded')
    assert.equal(g.grid[1][0].shield, 1)
    assert.equal(g.grid[4][5].role, 'octopus')

    // Wave 3 introduces Splitters on row 2
    g.wave = 3
    buildWave(g)
    const splitters = g.grid[2].filter(inv => inv && inv.role === 'splitter')
    assert.ok(splitters.length >= 2, 'wave 3 spawns splitters')

    // Wave 4 spawns the Dreadnought boss instead of a standard formation
    assert.equal(isBossWave(4), true)
    assert.equal(isBossWave(8), true)
    g.wave = 4
    buildWave(g)
    assert.ok(g.boss !== null)
    assert.equal(g.aliveCount, 0)
  })

  it('shielded crabs absorb a normal hit (shattering shield) but fall in one piercing rail shot', () => {
    const g = freshRun(2)
    g.bunkers = []
    // Clear rows below (1, 0) so our bolt hits (1, 0) cleanly
    for (let r = 2; r < ROWS; r++) g.grid[r][0] = null
    const rc = invaderRect(g, 1, 0)
    assert.equal(g.grid[1][0].shield, 1)

    // First normal shot breaks the shield without killing the crab
    g.shots = [makeBolt(rc.x + rc.w / 2, rc.y + rc.h + 2)]
    updateShots(g, 0.03)
    assert.ok(g.grid[1][0] !== null)
    assert.equal(g.grid[1][0].shield, 0)
    assert.ok(g.events.some(e => e.type === 'shieldHit' && e.broken))
    assert.ok(g.hitstop > 0, 'shield break triggers crisp hitstop')

    // Second shot kills the exposed crab
    g.hitstop = 0
    g.shots = [makeBolt(rc.x + rc.w / 2, rc.y + rc.h + 2, { id: 701, volleyId: 701 })]
    updateShots(g, 0.03)
    assert.equal(g.grid[1][0], null)

    // On the right flank (1, cols-1), Piercing Rail punches straight through the shield in one hit!
    const lastC = g.cols - 1
    for (let r = 2; r < ROWS; r++) g.grid[r][lastC] = null
    const rc2 = invaderRect(g, 1, lastC)
    assert.equal(g.grid[1][lastC].shield, 1)
    g.shots = [makeBolt(rc2.x + rc2.w / 2, rc2.y + rc2.h + 2, { id: 702, volleyId: 702, weapon: 'pierce' })]
    updateShots(g, 0.03)
    assert.equal(g.grid[1][lastC], null)
  })

  it('diver telegraphs, swoops down, fires aimed plasma, and awards 2x dive bonus when shot', () => {
    const g = freshRun(3, 375, 667)
    g.bunkers = []
    g.wave = 2
    buildWave(g)
    g.bombAcc = 999
    g.saucerTimer = 999
    g.diverCooldown = 0.05

    const warnEvents = advance(g, 0.15)
    assert.ok(g.diverTelegraph !== null, 'diver enters telegraph phase')
    assert.ok(warnEvents.some(e => e.type === 'diverWarn'))

    // Finish telegraph -> diver detaches, swoops down, and fires aimed plasma near apex
    const diveEvents = advance(g, 1.65)
    assert.equal(g.divers.length, 1)
    assert.ok(g.divers[0].y > g.fy + g.cellH, 'diver swoops downward below top row')
    assert.ok(diveEvents.some(e => e.type === 'bomb' && e.style === 'plasma'), 'diver fires aimed plasma mid-dive')

    // Shoot the diver mid-flight for 2x bonus points
    const d = g.divers[0]
    g.events.length = 0
    g.shots = [makeBolt(d.x, d.y + 12)]
    updateShots(g, 0.03)
    assert.equal(g.divers.length, 0)
    const kill = g.events.find(e => e.type === 'kill')
    assert.ok(kill && kill.diveBonus === true)
    assert.ok(kill.points >= 80, '2x base 40 dive bonus')
  })

  it('splitter releases 2 mini-mites on normal kill, but is cleanly vaporized by piercing rail', () => {
    const g = freshRun(4, 1024, 768)
    g.wave = 3
    buildWave(g)
    g.bunkers = []
    const splitCols = []
    for (let c = 0; c < g.cols; c++) if (g.grid[2][c]?.role === 'splitter') splitCols.push(c)
    assert.ok(splitCols.length >= 2)

    // Normal kill -> 2 mini-mites spawn
    killInvader(g, 2, splitCols[0], { weapon: null })
    assert.equal(g.mites.length, 2)
    assert.ok(g.events.some(e => e.type === 'splitterPop' && !e.vaporized))

    // Pierce kill -> vaporized with 0 additional mites!
    g.events.length = 0
    killInvader(g, 2, splitCols[1], { weapon: 'pierce' })
    assert.equal(g.mites.length, 2)
    assert.ok(g.events.some(e => e.type === 'splitterPop' && e.vaporized))

    // Shooting a mite scores and removes it cleanly
    const m = g.mites[0]
    g.shots = [makeBolt(m.x, m.y + 10)]
    updateShots(g, 0.03)
    assert.equal(g.mites.length, 1)
    assert.ok(g.events.some(e => e.type === 'miteKill'))
  })
})

describe('tactile scorch-edged bunkers and nano-repair', () => {
  it('stamps glowing scorch heat and charred stone around craters, cools down, and repairs cleanly', () => {
    const g = freshRun(5)
    const b = g.bunkers[0]
    const intact = bunkerIntegrity(g)
    assert.equal(intact, 1)

    const hit = hitBunkerAt(g, b.x + b.w / 2, b.y + b.h * 0.3, 2.5, false)
    assert.equal(hit, true)
    assert.ok(bunkerIntegrity(g) < 1)
    assert.equal(b.hasScorch, true)
    const scorchCells = Array.from(b.scorch).filter(v => v > 0.2).length
    const charredCells = Array.from(b.charred).filter(v => v === 1).length
    assert.ok(scorchCells > 0, 'surviving rim cells glow with scorch heat')
    assert.ok(charredCells > 0, 'surviving rim cells are marked charred')

    // Advancing 2 seconds cools molten scorch while leaving permanent charred edge scars
    advance(g, 2.0)
    assert.equal(b.hasScorch, false)
    assert.ok(Array.from(b.charred).some(v => v === 1), 'charred edges persist until repaired')

    // Repair restores eroded cells and cleans charred edges
    const beforeRepair = bunkerIntegrity(g)
    const fortified = repairBunkers(g, 0.6)
    assert.equal(fortified, false)
    assert.ok(bunkerIntegrity(g) > beforeRepair)
    assert.equal(Array.from(b.charred).some(v => v === 1), false)
    assert.ok(b.repairWave > 0.5)

    // Repair when bunkers are already intact grants FORTIFIED +250 score bonus
    repairBunkers(g, 1.0)
    const scoreBefore = g.score
    const wasFortified = repairBunkers(g, 0.6)
    assert.equal(wasFortified, true)
    assert.equal(g.score, scoreBefore + 250)
  })
})

describe('power-ups, combo streaks, and Fever Overdrive', () => {
  it('supports spread 3-way volleys with volley-fair combo protection and rapid multi-bolts', () => {
    const g = freshRun(6)
    g.bunkers = []
    g.weapon = 'spread'
    g.weaponTime = WEAPON_DURATION

    assert.equal(fire(g), true)
    assert.equal(g.shots.length, 3, 'spread fires 3 angled bolts')
    assert.ok(g.shots[0].vx < 0 && g.shots[1].vx === 0 && g.shots[2].vx > 0)

    // Simulate one bolt of the spread volley hitting while the two outer bolts fly off top:
    // combo MUST NOT break when at least one bolt in the volley scored a hit!
    g.streak = 4
    g.mult = 3
    g.comboTimer = COMBO_WINDOW
    const vid = g.shots[0].volleyId
    g.volleyHits.set(vid, 1)
    for (const s of g.shots) s.y = -30
    updateShots(g, 0.016)
    assert.equal(g.streak, 4, 'partial volley hit preserves streak')

    // Rapid fire allows up to 3 simultaneous bolts cleanly
    g.weapon = 'rapid'
    g.weaponTime = WEAPON_DURATION
    g.fireCooldown = 0
    assert.equal(fire(g), true)
    g.fireCooldown = 0
    assert.equal(fire(g), true)
    g.fireCooldown = 0
    assert.equal(fire(g), true)
    g.fireCooldown = 0
    assert.equal(fire(g), false, 'rapid caps at 3 active bolts outside Fever')
    assert.equal(g.shots.length, 3)

    // Repair crate does NOT overwrite active weapon!
    dropPickup(g, g.cannonX, g.cannonY - 10, 'repair')
    advance(g, 0.2)
    assert.equal(g.weapon, 'rapid', 'repair preserves currently equipped weapon')
  })

  it('chains kills into Fever Overdrive (x6/x8 multiplier + twin-shot) and resets on hit', () => {
    const g = freshRun(8)
    g.bunkers = []
    // Chain 9 rapid kills to fill the Fever gauge to 100%
    for (let c = 0; c < 9; c++) {
      killInvader(g, 4, c)
    }
    assert.ok(g.feverTime > 0, 'Fever Overdrive ignites at threshold')
    assert.ok(g.mult >= 6, 'Fever boosts multiplier to at least x6')
    assert.ok(g.events.some(e => e.type === 'feverStart'))

    // Default cannon gets twin-shot during Fever Overdrive!
    g.weapon = null
    g.fireCooldown = 0
    assert.equal(fire(g), true)
    g.fireCooldown = 0
    assert.equal(fire(g), true)
    assert.equal(g.shots.length, 2, 'Fever unlocks twin-shot on default cannon')

    // Further kills extend Fever cleanly and reach x8 at streak >= 14
    for (let c = 0; c < 6; c++) killInvader(g, 3, c)
    assert.equal(g.mult, 8)
    assert.ok(g.feverExtUsed > 0)

    // Taking a hit extinguishes Fever and resets streak/gauge
    onCannonHit(g)
    assert.equal(g.feverTime, 0)
    assert.equal(g.feverGauge, 0)
    assert.equal(g.streak, 0)
    assert.equal(g.mult, 1)
  })
})

describe('saucers, command ships, and Dreadnought boss waves', () => {
  it('spawns multi-HP Command Ship with escort volley, big bounty, and guaranteed crate drop', () => {
    const g = freshRun(9)
    g.wave = 2
    g.bunkers = []
    spawnSaucer(g, 'command')
    assert.equal(g.saucer.kind, 'command')
    assert.equal(g.saucer.hp, 3)

    // Bring Command Ship across mid-screen -> fires twin flank plasma volley
    g.saucer.x = g.SW / 2
    const volleyEvents = advance(g, 0.05)
    assert.equal(g.saucer.firedVolley, true)
    assert.ok(volleyEvents.some(e => e.type === 'bomb' && e.style === 'plasma'))
    g.bombs = []

    // First hit damages without killing
    g.shots = [makeBolt(g.saucer.x, g.saucer.y + 40)]
    updateShots(g, 0.05)
    assert.ok(g.saucer !== null)
    assert.equal(g.saucer.hp, 2)

    // Piercing rail deals 2 dmg and finishes the Command Ship, dropping a crate & big score
    const scoreBefore = g.score
    g.shots = [makeBolt(g.saucer.x, g.saucer.y + 40, { id: 801, volleyId: 801, weapon: 'pierce' })]
    updateShots(g, 0.05)
    assert.equal(g.saucer, null)
    assert.ok(g.score >= scoreBefore + 450)
    assert.equal(g.pickups.length, 1, 'Command Ship guarantees a crate drop')
  })

  it('runs full Dreadnought boss fight: entry, destructible turrets, charge/beam/overheat 2x crit, Phase 2, and defeat', () => {
    const g = freshRun(10, 375, 667)
    g.wave = BOSS_EVERY
    buildWave(g)
    assert.ok(g.boss !== null)
    assert.equal(g.boss.state, 'enter')
    assert.ok(g.boss.w < g.SW, 'boss scales cleanly inside 375px portrait mobile viewport')

    // Entry completes -> patrol
    advance(g, 1.3)
    assert.equal(g.boss.state, 'patrol')

    // Destroy left wing turret -> drops crate and awards bonus
    const leftT = g.boss.turrets[0]
    while (leftT.hp > 0) {
      const tr = bossTurretRect(g, g.boss, -1)
      g.shots = [makeBolt(tr.x + tr.w / 2, tr.y + tr.h + 4, { id: g.nextId++, volleyId: g.nextId++ })]
      g.bunkers = []
      updateShots(g, 0.03)
    }
    assert.equal(leftT.hp, 0)
    assert.ok(g.pickups.length >= 1, 'destroyed turret drops power-up crate')

    // Patrol -> Charge -> Beam -> Overheat cycle (wait out turret-kill hitstop too)
    g.boss.stateT = 0.05
    advance(g, 0.16)
    assert.equal(g.boss.state, 'charge')
    g.cannonX = 30 // dodge left safely away from center beam
    advance(g, 1.35)
    assert.equal(g.boss.state, 'beam')
    assert.equal(g.boss.beamActive, true)

    advance(g, 0.95)
    assert.equal(g.boss.state, 'overheat')
    assert.equal(g.boss.beamActive, false)

    // Overheat core takes 2x CRITICAL damage!
    const hpBeforeCrit = g.boss.coreHp
    const cr = bossCoreRect(g, g.boss)
    g.events.length = 0
    g.shots = [makeBolt(cr.x + cr.w / 2, cr.y + cr.h + 4, { id: g.nextId++, volleyId: g.nextId++ })]
    updateShots(g, 0.03)
    assert.equal(g.boss.coreHp, hpBeforeCrit - 2, 'overheated core takes 2x crit damage')
    assert.ok(g.events.some(e => e.type === 'bossHit' && e.crit))

    // Drop core below 50% -> Phase 2 Overload
    g.boss.coreHp = Math.ceil(g.boss.coreMaxHp * 0.5)
    advance(g, 0.05)
    assert.equal(g.boss.phase, 2)

    // Finish core -> dying cascade -> boss defeat + bunker restoration + wave advances to 5!
    g.boss.coreHp = 1
    const cr2 = bossCoreRect(g, g.boss)
    g.shots = [makeBolt(cr2.x + cr2.w / 2, cr2.y + cr2.h + 4, { id: g.nextId++, volleyId: g.nextId++ })]
    updateShots(g, 0.03)
    assert.equal(g.boss.state, 'dying')

    const defeatEvents = advance(g, 3.0)
    assert.equal(g.boss, null)
    assert.equal(g.bossesDefeated, 1)
    assert.equal(g.wave, BOSS_EVERY + 1)
    assert.equal(bunkerIntegrity(g), 1, 'defeating boss restores bunkers cleanly')
    assert.ok(defeatEvents.some(e => e.type === 'bossExplosion' && e.final))
  })
})

describe('dynamic heartbeat acceleration and Escape hold quit', () => {
  it('accelerates step interval smoothly as invaders die and emits step events', () => {
    const g = freshRun(11)
    const fullMs = stepIntervalMs(g)
    // Kill most invaders
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < g.cols; c++) {
        if (!(r === 0 && c === 0)) g.grid[r][c] = null
      }
    }
    g.aliveCount = 1
    const lastOneMs = stepIntervalMs(g)
    assert.ok(lastOneMs < fullMs * 0.25, 'march heartbeat accelerates dramatically down to last invader')

    g.events.length = 0
    doStep(g)
    const stepEv = g.events.find(e => e.type === 'step')
    assert.ok(stepEv && stepEv.stepCount === 1 && stepEv.aliveFrac < 0.1)
  })

  it('quitRun transitions immediately into game over and emits delayed death', () => {
    const g = freshRun(12)
    quitRun(g)
    assert.equal(g.over, true)
    assert.equal(g.lives, 0)
    assert.ok(g.events.some(e => e.type === 'over'))
    const later = advance(g, 1.0)
    assert.ok(later.some(e => e.type === 'death'))
  })

  it('never drifts formation off-screen when all survivors are diving, and never softlocks on last-diver cannon collision', () => {
    const g = freshRun(13, 375, 667)
    g.bunkers = []
    // Leave only the center diver alive and currently mid-dive
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < g.cols; c++) {
        if (!(r === 0 && c === 2)) g.grid[r][c] = null
      }
    }
    g.aliveCount = 1
    g.grid[0][2].diving = true
    g.divers.push({
      id: g.grid[0][2].id,
      row: 0,
      col: 2,
      role: 'diver',
      startX: g.cannonX,
      startY: g.fy,
      targetX: g.cannonX,
      peakY: g.cannonY,
      x: g.cannonX,
      y: g.cannonY,
      t: 0.5,
      dur: 2.2,
      fired: true,
      points: 40,
      bank: 0,
    })

    // Stepping while all remaining invaders are diving must NOT push fx off-screen
    const fxBefore = g.fx
    for (let i = 0; i < 10; i++) doStep(g)
    assert.equal(g.fx, fxBefore)

    // Last diver hits cannon while player still has lives -> after death freeze, wave clears cleanly!
    g.grid[0][2] = null
    g.aliveCount = 0
    g.divers = []
    onCannonHit(g)
    assert.equal(g.lives, LIVES - 1)
    assert.equal(g.over, false)
    advance(g, 1.15)
    assert.ok(g.wavePause > 0, 'wave clears after death freeze instead of softlocking')
  })

  it('cancels an active Dreadnought beam cleanly when the player loses a life', () => {
    const g = freshRun(14)
    g.wave = BOSS_EVERY
    buildWave(g)
    g.boss.state = 'beam'
    g.boss.beamActive = true
    g.boss.stateT = 0.6
    onCannonHit(g)
    assert.equal(g.boss.beamActive, false)
    assert.equal(g.boss.state, 'patrol')
  })
})

describe('Round 2 arcade modes: Daily Wave & Boss Rush variants', () => {
  it('Daily Wave is deterministic by date key, uses custom formations, and triggers victory after wave 5', () => {
    assert.match(dailyDateKey(new Date(2026, 11, 26)), /^2026-12-26$/)
    assert.equal(seedFromDateKey('2026-12-26'), seedFromDateKey('2026-12-26'))
    assert.notEqual(seedFromDateKey('2026-12-26'), seedFromDateKey('2026-12-27'))

    const planA = dailyPlanForDate('2026-12-26')
    const planB = dailyPlanForDate('2026-12-26')
    assert.deepEqual(planA, planB)
    assert.equal(planA.length, DAILY_WAVES)
    assert.equal(planA[DAILY_WAVES - 1], 'crucible')

    // Two fresh Daily runs on the same date build identical formations & timers
    const g1 = createGame({ SW: 375, SH: 667, stageK: 3 })
    const g2 = createGame({ SW: 375, SH: 667, stageK: 3 })
    startRun(g1, { mode: 'daily', dailyKey: '2026-12-26' })
    startRun(g2, { mode: 'daily', dailyKey: '2026-12-26' })
    assert.equal(g1.dailyFormation, g2.dailyFormation)
    assert.equal(g1.aliveCount, g2.aliveCount)
    assert.equal(g1.saucerTimer, g2.saucerTimer)
    assert.ok(g1.aliveCount >= 15 && g1.aliveCount <= ROWS * g1.cols)
    assert.equal(isBossWave(4, 'daily'), false)

    // Verify all 5 daily waves build custom formations cleanly on desktop too
    const gd = createGame({ SW: 1024, SH: 768, stageK: 4 })
    startRun(gd, { mode: 'daily', dailyKey: '2026-12-26' })
    for (let w = 1; w <= DAILY_WAVES; w++) {
      gd.wave = w
      buildWave(gd)
      assert.equal(gd.boss, null)
      assert.ok(gd.aliveCount >= 20, `daily wave ${w} has healthy formation`)
    }

    // Clearing wave 5 in Daily Wave triggers Victory (not endless wave 6)
    g1.wave = DAILY_WAVES
    buildWave(g1)
    g1.events.length = 0
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < g1.cols; c++) g1.grid[r][c] = null
    g1.aliveCount = 0
    stepGame(g1, DT, IDLE)
    assert.equal(g1.victory, true)
    assert.equal(g1.over, true)
    assert.ok(g1.score >= 1000, 'daily clear awards victory bonus')
    assert.ok(g1.events.some(e => e.type === 'victory' && e.mode === 'daily'))
    assert.ok(g1.events.some(e => e.type === 'over'))
    const later = advance(g1, 1.0)
    assert.ok(later.some(e => e.type === 'death'))

    // Switching back from Daily Wave to Arcade / Boss Rush restores baseRng cleanly (no Daily PRNG leak)
    const baseRng = mulberry32(777)
    const gSwitch = createGame({ SW: 375, SH: 667, stageK: 3, rng: baseRng })
    startRun(gSwitch, { mode: 'daily', dailyKey: '2026-12-26' })
    assert.notEqual(gSwitch.rng, baseRng)
    startRun(gSwitch, { mode: 'arcade' })
    assert.equal(gSwitch.rng, baseRng)
    startRun(gSwitch, { mode: 'bossRush' })
    assert.equal(gSwitch.rng, baseRng)
  })

  it('Boss Rush chains Iron Dreadnought -> Twin-Beam Carrier -> Swarm Mother and ends in Victory', () => {
    const g = createGame({ SW: 375, SH: 667, stageK: 3, rng: mulberry32(99) })
    startRun(g, { mode: 'bossRush' })
    assert.equal(g.boss.variant, 'iron')
    assert.equal(bossVariantForWave('arcade', 4), 'iron')
    assert.equal(bossVariantForWave('arcade', 8), 'twinBeam')
    assert.equal(bossVariantForWave('arcade', 12), 'swarmMother')

    // Advance to Boss 2: Twin-Beam Carrier
    g.wave = 2
    buildWave(g)
    assert.equal(g.boss.variant, 'twinBeam')
    advance(g, 1.2)
    assert.equal(g.boss.state, 'patrol')

    // Trigger Charge -> Beam: Twin-Beam Carrier locks TWO parallel beam lanes with a navigable center gap!
    g.boss.stateT = 0.05
    advance(g, 0.12)
    assert.equal(g.boss.state, 'charge')
    assert.equal(g.boss.beamLanes.length, 2)
    const gap = Math.abs(g.boss.beamLanes[1] - g.boss.beamLanes[0])
    assert.ok(gap >= 80, `twin beams leave fair safe corridor on 375px phone (gap=${gap})`)

    g.cannonX = (g.boss.beamLanes[0] + g.boss.beamLanes[1]) / 2 // thread the needle right down the middle!
    const livesBefore = g.lives
    const beamEvents = advance(g, 1.45)
    assert.equal(g.boss.state, 'beam')
    assert.ok(beamEvents.some(e => e.type === 'bossBeam' && e.lanes.length === 2))
    assert.equal(g.lives, livesBefore, 'centering between twin beams keeps player safe')

    // Advance to Boss 3: Swarm Mother
    g.wave = 3
    buildWave(g)
    assert.equal(g.boss.variant, 'swarmMother')
    g.abductorTimer = 999
    advance(g, 1.2)
    assert.equal(g.boss.state, 'patrol')
    g.boss.broodAcc = 0.05
    advance(g, 0.15)
    assert.ok(g.mites.length >= 1, 'Swarm Mother births weaving Mini-Mites')

    // Defeating Boss 3 (Swarm Mother) completes Boss Rush with Victory!
    g.boss.coreHp = 1
    g.bunkers = []
    const cr = bossCoreRect(g, g.boss)
    g.shots = [makeBolt(cr.x + cr.w / 2, cr.y + cr.h + 4, { id: g.nextId++, volleyId: g.nextId++ })]
    updateShots(g, 0.03)
    assert.equal(g.boss.state, 'dying')
    const endEvents = advance(g, 1.2)
    assert.equal(g.victory, true)
    assert.equal(g.over, true)
    assert.equal(g.boss, null)
    assert.equal(g.bossesDefeated, 1)
    assert.ok(endEvents.some(e => e.type === 'victory' && e.mode === 'bossRush'))
    assert.equal(BOSS_RUSH_ORDER.length, 3)
  })
})

describe('Abductor Drone & Auto-Wingman Turret rescue', () => {
  it('snatches pod if ignored, but blasting Abductor mid-beam rescues an Auto-Wingman that fires synced shots and absorbs 1 hit', () => {
    const g = freshRun(21, 375, 667)
    g.bunkers = []

    // 1. Escape path: if ignored during tractor beam, Abductor escapes with the pod
    const abEscape = spawnAbductor(g, { x: 180 })
    assert.equal(abEscape.state, 'enter')
    advance(g, 0.75)
    assert.equal(g.abductor.state, 'beam')
    const podStart = g.abductor.podStartY
    advance(g, 1.0)
    assert.ok(g.abductor.podY < podStart, 'tractor beam reels allied pod upward')
    advance(g, 4.0)
    assert.ok(!g.abductor || g.abductor.state === 'escape')
    assert.equal(g.wingman, null)

    // 2. Rescue path: blasting Abductor mid-beam deploys Auto-Wingman Drone
    g.abductor = null
    spawnAbductor(g, { x: 180 })
    advance(g, 0.75)
    assert.equal(g.abductor.state, 'beam')
    const ar = abductorRect(g, g.abductor)
    g.events.length = 0
    // 2 normal hits (or 1 piercing hit) destroy Abductor mid-beam
    g.shots = [makeBolt(ar.x + ar.w / 2, ar.y + ar.h + 2, { id: g.nextId++, volleyId: g.nextId++, weapon: 'pierce' })]
    updateShots(g, 0.03)
    assert.equal(g.abductor, null)
    assert.ok(g.wingman !== null, 'Auto-Wingman Drone deploys on mid-beam rescue')
    assert.equal(g.wingmenRescued, 1)
    assert.ok(g.events.some(e => e.type === 'wingmanRescue'))

    // Finish deploy glide so Wingman flanks cannon
    advance(g, 0.6)
    assert.ok(Math.abs(g.wingman.x - g.cannonX) >= 18, 'Wingman flanks cannon cleanly')
    assert.ok(wingmanRect(g) !== null)

    // Synced firing: fire() spawns player bolt + Wingman bolt without breaking 1-shot cap or accuracy!
    g.shots = []
    g.fireCooldown = 0
    const volleysBefore = g.waveVolleysFired
    assert.equal(fire(g), true)
    assert.equal(g.shots.length, 2, 'player + synced Wingman fire together')
    assert.equal(g.shots.filter(s => s.fromWingman).length, 1)
    assert.equal(g.waveVolleysFired, volleysBefore + 1, 'Wingman bolt does not inflate volley count')
    assert.equal(canFire(g), false, 'player classic 1-shot cap still enforced')

    // Missing a Wingman bolt off top must NOT break player combo!
    g.streak = 5
    g.mult = 3
    g.comboTimer = COMBO_WINDOW
    const wBolt = g.shots.find(s => s.fromWingman)
    wBolt.y = -30
    updateShots(g, 0.016)
    assert.equal(g.streak, 5, 'Wingman miss never breaks player combo')

    // Wingman absorbs 1 stray hit aimed at the cannon, preserving lives, weapon & streak!
    g.weapon = 'spread'
    g.weaponTime = WEAPON_DURATION
    const livesBefore = g.lives
    g.events.length = 0
    onCannonHit(g)
    assert.equal(g.wingman, null, 'Wingman sacrificed to absorb 1 stray hit')
    assert.equal(g.lives, livesBefore, 'player life preserved')
    assert.equal(g.weapon, 'spread', 'active weapon preserved')
    assert.equal(g.streak, 5, 'combo streak preserved')
    assert.ok(g.events.some(e => e.type === 'wingmanLost' && e.intercepted))

    // Without Wingman, the next hit (after invuln expires) costs a life normally
    g.invulnUntil = 0
    onCannonHit(g)
    assert.equal(g.lives, livesBefore - 1)
  })

  it('Wingman directly absorbs a bomb hitting its flank hitbox', () => {
    const g = freshRun(22, 375, 667)
    g.bunkers = []
    spawnAbductor(g, { x: 180 })
    advance(g, 0.75)
    const ar = abductorRect(g, g.abductor)
    g.shots = [makeBolt(ar.x + ar.w / 2, ar.y + ar.h + 2, { id: g.nextId++, volleyId: g.nextId++, weapon: 'pierce' })]
    updateShots(g, 0.03)
    advance(g, 0.6)
    assert.ok(g.wingman !== null)

    const livesBefore = g.lives
    g.bombs = [{
      id: 500,
      style: 'plunger',
      x: g.wingman.x,
      baseX: g.wingman.x,
      y: g.wingman.y - 20,
      vx: 0,
      vy: 900,
      t: 0,
      frame: 0,
      trail: [],
    }]
    g.events.length = 0
    updateBombs(g, 0.05)
    assert.equal(g.wingman, null)
    assert.equal(g.bombs.length, 0)
    assert.equal(g.lives, livesBefore)
    assert.ok(g.events.some(e => e.type === 'wingmanLost' && !e.intercepted))
  })
})

describe('Challenge Medals, Wave Intermission Callouts & Attract Skirmish', () => {
  it('awards SHARPSHOOTER (>=75%), BUNKER GUARDIAN (intact), SAUCER HUNTER, and FEVER MASTER with dynamic callout', () => {
    const g = freshRun(30)
    // Simulate 3/4 hits = 75% accuracy, intact bunkers, 1 saucer kill, Fever triggered
    g.waveVolleysFired = 4
    g.waveVolleysHit = 3
    g.waveSaucersKilled = 1
    g.waveFeverTriggered = true

    const scoreBefore = g.score
    const im = evaluateWaveMedals(g)
    assert.deepEqual(im.medals, ['sharpshooter', 'bunkerGuardian', 'saucerHunter', 'feverMaster'])
    assert.equal(im.callout, 'LEGENDARY CLEAR!')
    const expectedBonus = MEDALS.sharpshooter.bonus + MEDALS.bunkerGuardian.bonus + MEDALS.saucerHunter.bonus + MEDALS.feverMaster.bonus
    assert.equal(im.bonus, expectedBonus)
    assert.equal(g.score, scoreBefore + expectedBonus)
    assert.equal(g.medalsEarned.sharpshooter, 1)
    assert.equal(g.medalsEarned.bunkerGuardian, 1)
    assert.equal(g.medalsEarned.saucerHunter, 1)
    assert.equal(g.medalsEarned.feverMaster, 1)

    // Below 75% accuracy + damaged bunker + no saucer + no fever -> 0 medals
    const g2 = freshRun(31)
    g2.waveVolleysFired = 4
    g2.waveVolleysHit = 2
    hitBunkerAt(g2, g2.bunkers[0].x + g2.bunkers[0].w / 2, g2.bunkers[0].y + 8, 2.5, false)
    const im2 = evaluateWaveMedals(g2)
    assert.deepEqual(im2.medals, [])
    assert.equal(im2.bonus, 0)
    assert.equal(im2.callout, 'SECTOR 1 CLEAR')
  })

  it('animated attract-mode skirmish populates elite roles and runs lively silent combat at 0 score', () => {
    const g = createGame({ SW: 1024, SH: 768, stageK: 4, rng: mulberry32(44) })
    startDemo(g)
    assert.equal(g.started, false)
    const roles = new Set()
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < g.cols; c++) {
        if (g.grid[r][c]) roles.add(g.grid[r][c].role)
      }
    }
    assert.ok(roles.has('diver'), 'attract skirmish showcases divers')
    assert.ok(roles.has('shielded'), 'attract skirmish showcases shielded crabs')
    assert.ok(roles.has('splitter'), 'attract skirmish showcases splitters')

    const evs = advance(g, 3.0)
    assert.equal(g.score, 0, 'attract mode never mutates score')
    assert.equal(g.started, false)
    assert.ok(evs.some(e => e.type === 'step'), 'attract formation actively marches')
  })

  it('every canvas HUD label, wave name, boss name, and medal uses only valid Neon Pixel font glyphs', () => {
    const unknown = glyphRows('?')
    const check = (label) => {
      for (const ch of label) {
        if (ch === '?') continue
        assert.notDeepEqual(glyphRows(ch), unknown, `unsupported pixel glyph "${ch}" in "${label}"`)
      }
    }
    for (const s of WAVE_NAMES) check(s)
    for (const s of Object.values(DAILY_FORMATIONS)) check(s)
    for (const v of BOSS_RUSH_ORDER) {
      check(bossVariantName(v, 1, false))
      check(bossVariantName(v, 2, false))
      check(bossVariantName(v, 1, true))
    }
    for (const m of Object.values(MEDALS)) {
      check(`* ${m.label} +${m.bonus}`)
      check(`* ${m.compact}`)
    }
    for (const p of Object.values(PICKUP_LABELS)) check(p.name)
    for (const s of [
      'EXTRA 1UP',
      'FEVER OVERDRIVE!',
      'WINGMAN SAVED YOU!',
      'WINGMAN SHIELD!',
      'RESCUE POD!',
      'POD LOST!',
      'LEGENDARY CLEAR!',
      'FLAWLESS AIM!',
      'OVERDRIVE CLEAR!',
      'CLUTCH DEFENSE!',
      'UNSTOPPABLE!',
      'BOSS RUSH CLEAR!',
      'DAILY COMPLETE!',
      'CORE EXPOSED 2X!',
    ]) check(s)
  })
})
