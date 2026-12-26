import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  SEG_LEN, MAX_SPEED, STAGE_SEGS, FORK_SEGS, TRANSITION_SEGS, FORK_SPLIT, CHECKPOINT_AT,
  START_TIME, COUNTDOWN, OFFROAD_MAX, TUMBLE_TIME, CLOSE_PASS_SCORE, GOAL_TIME_SCORE,
  STAGES, STAGE_COUNT, EXTEND_TIME, LANES, TUNNEL_WALL, PLAYER_HALF_W, TUNNELS, CHAIN_WINDOW,
  DRIFT_BOOST_TIME, DRIFT_SUPER_TIME, DRIFT_BONUS_1, DRIFT_BONUS_2, SLINGSHOT_SCORE,
  TURBO_MIN, LANDMARK_SCORE, RIVAL_BEAT_LEAD, RIVALS,
  createGame, stepGame, autopilot, displaySpeed, totalScore, worldX, nearestCenter,
  segmentAt, difficulty, stageWeather, stageLandmark, stageRival, isSlickWeather,
  spawnStageRival, activeRivalCar, forkApproach,
} from '../themes/outrun/engine.ts'

const GAS = { steer: 0, gas: true, brake: false }
const COAST = { steer: 0, gas: false, brake: false }

/** A game past its countdown with no traffic, for clean physics. */
function clean(seed = 1, opts = {}) {
  const s = createGame(seed, { countdown: false, ...opts })
  s.cars = []
  s.spawnT = 1e9
  return s
}

function run(s, seconds, input = GAS, demo = false) {
  const events = []
  for (let t = 0; t < seconds; t += 1 / 60) {
    s.spawnT = Math.max(s.spawnT, 1e8)
    events.push(...stepGame(s, 1 / 60, typeof input === 'function' ? input(s) : input, demo))
  }
  return events
}

/** Flattens a straight, level stretch ahead of the car and parks the car at its start. */
function parkOnStraight(s, len = 30) {
  const i = Math.floor(s.position / SEG_LEN) + 5
  const y = s.segments[i].y
  for (let k = i; k < i + len + 2 && k < s.segments.length; k++) {
    s.segments[k].curve = 0
    s.segments[k].y = y
  }
  s.position = i * SEG_LEN
  s.playerX = s.segments[i].centers[0]
  return i
}

describe('stages', () => {
  it('is a pyramid of fifteen named stages', () => {
    assert.equal(STAGES.length, STAGE_COUNT)
    STAGES.forEach((col, k) => assert.equal(col.length, k + 1))
    const names = STAGES.flat().map(d => d.name)
    assert.equal(new Set(names).size, 15)
  })

  it('gets harder to the right and further in', () => {
    assert.ok(difficulty(0, 0) < difficulty(1, 0))
    assert.ok(difficulty(1, 0) < difficulty(1, 1))
    assert.ok(difficulty(4, 4) > difficulty(4, 0))
  })
})

describe('road', () => {
  it('is deterministic per seed', () => {
    const a = createGame(42)
    const b = createGame(42)
    assert.equal(a.segments.length, b.segments.length)
    assert.deepEqual(a.segments.slice(0, 500).map(s => [s.curve, s.y]), b.segments.slice(0, 500).map(s => [s.curve, s.y]))
    const c = createGame(43)
    assert.notDeepEqual(a.segments.slice(0, 800).map(s => s.curve), c.segments.slice(0, 800).map(s => s.curve))
  })

  it('builds a stage body, a fork and a shared run-in', () => {
    const s = createGame(7)
    assert.ok(s.forkZoneStart >= STAGE_SEGS && s.forkZoneStart < STAGE_SEGS + 80)
    assert.equal(s.segments.length, s.forkZoneStart + FORK_SEGS + TRANSITION_SEGS)
    assert.ok(s.forkDecide > s.forkZoneStart && s.forkDecide < s.forkZoneEnd)
    // Branches open up through the fork and stay apart in the run-in.
    const zone = s.segments.slice(s.forkZoneStart, s.forkZoneEnd)
    assert.ok(zone.some(seg => seg.props.some(p => p.kind === 'gore')))
    const runIn = s.segments[s.forkZoneEnd + 5]
    assert.deepEqual(runIn.centers, [-FORK_SPLIT, FORK_SPLIT])
    assert.ok(s.segments[s.forkZoneEnd + CHECKPOINT_AT].tag === 'checkpoint')
    // A direction board over the road before the split.
    assert.ok(s.segments.slice(s.forkZoneStart - 60, s.forkZoneStart).some(seg => seg.props.some(p => p.kind === 'gantry' && p.label?.includes('|'))))
  })

  it('never puts roadside props on the asphalt', () => {
    const s = createGame(3)
    for (const seg of s.segments) {
      if (seg.centers.length !== 1) continue
      for (const p of seg.props) {
        if (p.kind === 'gantry') continue
        assert.ok(Math.abs(p.rel) > 1.1, `${p.kind} at ${p.rel} on segment ${seg.index}`)
      }
    }
  })

  it('resolves branch placements', () => {
    const seg = { centers: [-2, 2] }
    assert.equal(worldX(seg, -1, 0.5), -1.5)
    assert.equal(worldX(seg, 1, -0.5), 1.5)
    assert.equal(worldX(seg, 0, 0), 0)
    assert.equal(worldX({ centers: [3] }, -1, 0.64), 3.64)
    assert.equal(nearestCenter(seg, -0.1), -2)
    assert.equal(nearestCenter(seg, 0.1), 2)
  })
})

describe('start', () => {
  it('counts down before the car can move', () => {
    const s = createGame(1)
    s.cars = []
    const z0 = s.position
    const events = run(s, COUNTDOWN - 0.1)
    assert.equal(s.status, 'countdown')
    assert.equal(s.position, z0)
    assert.deepEqual(events.filter(e => e.type === 'countdown').map(e => e.n), [2, 1])
    const go = run(s, 0.3)
    assert.ok(go.some(e => e.type === 'go'))
    assert.equal(s.status, 'run')
    assert.equal(s.time <= START_TIME, true)
  })
})

describe('driving', () => {
  it('accelerates through five gears to near top speed', () => {
    const s = clean(5)
    parkOnStraight(s, 400)
    s.speed = 0
    const events = run(s, 14)
    const shifts = events.filter(e => e.type === 'shift').map(e => e.gear)
    assert.deepEqual(shifts.slice(0, 4), [1, 2, 3, 4])
    assert.ok(displaySpeed(s) > 255, `only ${displaySpeed(s)} km/h`)
    assert.ok(displaySpeed(s) < 300)
  })

  it('reaches 200 km/h in a few seconds', () => {
    const s = clean(5)
    parkOnStraight(s, 300)
    s.speed = 0
    run(s, 4.5)
    assert.ok(displaySpeed(s) >= 200, `${displaySpeed(s)} km/h after 4.5 s`)
  })

  it('coasts down without gas and brakes hard', () => {
    const s = clean(5)
    parkOnStraight(s, 400)
    s.speed = MAX_SPEED * 0.9
    run(s, 1, COAST)
    const coasted = s.speed
    assert.ok(coasted < MAX_SPEED * 0.9)
    assert.ok(coasted > MAX_SPEED * 0.75, 'lifting off is not a brake')
    run(s, 1, { steer: 0, gas: false, brake: true })
    assert.ok(s.speed < coasted - MAX_SPEED * 0.5)
  })

  it('bogs down in the dirt', () => {
    const s = clean(5)
    const i = parkOnStraight(s, 300)
    for (let k = i; k < i + 300; k++) s.segments[k].props = []
    s.playerX = s.segments[i].centers[0] + 1.8
    s.speed = MAX_SPEED
    const ev = run(s, 2.5)
    assert.ok(ev.some(e => e.type === 'offroad' && e.on))
    assert.ok(s.speed < OFFROAD_MAX * 1.1, `${displaySpeed(s)} km/h off-road`)
  })

  it('smooths the steering and steers harder at speed', () => {
    const s = clean(5)
    parkOnStraight(s, 400)
    s.speed = MAX_SPEED * 0.8
    stepGame(s, 1 / 60, { steer: 1, gas: true, brake: false })
    assert.ok(s.steer > 0 && s.steer < 0.5)
    const x0 = s.playerX
    run(s, 0.4, { steer: 1, gas: true, brake: false })
    const fast = s.playerX - x0
    assert.ok(fast > 0.4, `moved ${fast}`)
    const t = clean(5)
    parkOnStraight(t, 400)
    t.speed = MAX_SPEED * 0.1
    const y0 = t.playerX
    run(t, 0.4, { steer: 1, gas: false, brake: false })
    assert.ok(t.playerX - y0 < fast / 2)
  })

  it('is pushed to the outside of a bend', () => {
    const s = clean(9)
    let i = s.segments.findIndex((seg, k) => k > 50 && seg.curve > 3 && s.segments[k + 20]?.curve > 3)
    if (i < 0) {
      i = 200
      for (let k = i; k < i + 60; k++) s.segments[k].curve = 4
    }
    s.position = i * SEG_LEN
    s.playerX = s.segments[i].centers[0]
    s.speed = MAX_SPEED
    run(s, 0.25, COAST)
    assert.ok(s.playerX < s.segments[i].centers[0] - 0.05, `drifted to ${s.playerX}`)
  })

  it('changes lanes at speed without scrubbing, squeals in a hard bend', () => {
    const s = clean(5)
    parkOnStraight(s, 400)
    s.speed = MAX_SPEED
    run(s, 0.3, { steer: 1, gas: true, brake: false })
    assert.ok(s.skid < 0.05, `skid ${s.skid} on a straight`)
    const i = Math.floor(s.position / SEG_LEN) + 2
    for (let k = i; k < i + 100; k++) s.segments[k].curve = 6
    s.position = i * SEG_LEN
    s.playerX = s.segments[i].centers[0]
    s.speed = MAX_SPEED
    run(s, 0.6, { steer: 1, gas: true, brake: false })
    assert.ok(s.skid > 0.3, `skid ${s.skid} in the bend`)
  })
})

describe('traffic', () => {
  function withCarAhead(relSpeed, dzSegs = 2) {
    const s = clean(11)
    const i = parkOnStraight(s, 200)
    const c = s.segments[i].centers[0]
    s.playerX = c
    s.speed = MAX_SPEED * 0.9
    s.cars = [{ id: 1, z: s.position + dzSegs * SEG_LEN, side: 1, rel: 0, targetRel: 0, laneT: 99, speed: s.speed - relSpeed, kind: 0, paint: 0, passed: false }]
    return s
  }

  it('bumps on a soft hit', () => {
    const s = withCarAhead(MAX_SPEED * 0.15)
    const ev = run(s, 1)
    assert.ok(ev.some(e => e.type === 'crash' && e.kind === 'bump'))
    assert.equal(s.crashes, 1)
  })

  it('spins out on a hard hit', () => {
    const s = withCarAhead(MAX_SPEED * 0.5, 3)
    const ev = run(s, 1)
    assert.ok(ev.some(e => e.type === 'crash' && e.kind === 'spin'))
    assert.ok(s.speed < MAX_SPEED * 0.5)
  })

  it('pays for a close pass', () => {
    const s = withCarAhead(MAX_SPEED * 0.4, 6)
    s.cars[0].rel = 0.5
    s.cars[0].targetRel = 0.5
    s.playerX = s.segments[Math.floor(s.position / SEG_LEN)].centers[0] + 0.02
    const before = s.score
    const ev = run(s, 1.5)
    assert.ok(ev.some(e => e.type === 'close'))
    assert.ok(s.score - before >= CLOSE_PASS_SCORE)
    assert.equal(s.crashes, 0)
  })
})

describe('close-pass chain', () => {
  /** A straight with a slow car beside the line every few segments, all to be passed close. */
  function slalom(n, gapSegs) {
    const s = clean(12)
    const i = parkOnStraight(s, 600)
    const c = s.segments[i].centers[0]
    s.playerX = c + 0.02
    s.speed = MAX_SPEED * 0.9
    s.cars = Array.from({ length: n }, (_, k) => ({ id: k + 1, z: s.position + (6 + k * gapSegs) * SEG_LEN, side: 1, rel: 0.5, targetRel: 0.5, laneT: 99, speed: MAX_SPEED * 0.4, kind: 0, paint: 0, passed: false }))
    return s
  }

  it('pays each link of a chain more than the one before', () => {
    const s = slalom(3, 30)
    const ev = run(s, 4, { steer: 0, gas: true, brake: false })
    const closes = ev.filter(e => e.type === 'close')
    assert.equal(closes.length, 3)
    assert.deepEqual(closes.map(e => e.chain), [1, 2, 3])
    assert.deepEqual(closes.map(e => e.points), [CLOSE_PASS_SCORE, CLOSE_PASS_SCORE * 2, CLOSE_PASS_SCORE * 3])
  })

  it('breaks when the window runs out', () => {
    const s = slalom(2, 30)
    s.cars[1].z += MAX_SPEED * 0.5 * (CHAIN_WINDOW + 1)
    const ev = run(s, CHAIN_WINDOW + 4, { steer: 0, gas: true, brake: false })
    assert.deepEqual(ev.filter(e => e.type === 'close').map(e => e.chain), [1, 1])
  })

  it('whooshes for every car passed', () => {
    const s = slalom(3, 30)
    const ev = run(s, 4, { steer: 0, gas: true, brake: false })
    const passes = ev.filter(e => e.type === 'pass')
    assert.equal(passes.length, 3)
    assert.ok(passes.every(e => e.dx > 0.3 && e.dx < 0.7))
  })
})

describe('tunnels', () => {
  it('bore through city, pass and peaks stages only, with nothing inside', () => {
    for (const [col, node] of [[1, 1], [2, 1], [2, 2], [0, 0], [2, 0], [3, 1], [3, 3], [1, 0]]) {
      const s = createGame(5, { countdown: false, col, node })
      const biome = STAGES[col][node].biome
      let bores = 0
      for (let i = 1; i < s.segments.length; i++) {
        const seg = s.segments[i]
        if (seg.tunnel && !s.segments[i - 1].tunnel) bores++
        if (seg.tunnel) assert.equal(seg.props.length, 0, `props inside a tunnel on ${biome}`)
      }
      assert.equal(bores, TUNNELS[biome] ?? 0, `${biome}: ${bores} tunnels`)
    }
  })

  it('holds the car on the road and scrapes speed off it', () => {
    const s = clean(6, { col: 1, node: 1 })
    const i = s.segments.findIndex(g => g.tunnel) + 10
    s.position = i * SEG_LEN
    s.playerX = s.segments[i].centers[0]
    s.speed = MAX_SPEED * 0.8
    const ev = run(s, 1.5, { steer: 1, gas: true, brake: false })
    const seg = segmentAt(s, s.position)
    assert.ok(seg.tunnel)
    assert.ok(s.playerX - seg.centers[0] <= TUNNEL_WALL - PLAYER_HALF_W + 1e-6)
    assert.ok(ev.some(e => e.type === 'tunnel' && e.on))
    assert.ok(ev.some(e => e.type === 'scrape' && e.side === 1))
    assert.ok(!ev.some(e => e.type === 'crash'))
    assert.equal(s.offroad, false)
    assert.ok(s.speed < MAX_SPEED * 0.7, `speed ${s.speed / MAX_SPEED} after the scrape`)
  })
})

describe('exhaust', () => {
  it('pops when lifting off at high revs, not when coasting slowly', () => {
    const s = clean(8)
    parkOnStraight(s, 300)
    s.speed = MAX_SPEED * 0.8
    run(s, 0.5, GAS)
    assert.ok(run(s, 0.2, COAST).some(e => e.type === 'backfire'))
    const slow = clean(8)
    parkOnStraight(slow, 300)
    slow.speed = MAX_SPEED * 0.1
    run(slow, 0.3, { steer: 0, gas: true, brake: false })
    slow.rpm = 0.4
    assert.ok(!run(slow, 0.2, COAST).some(e => e.type === 'backfire'))
  })
})

describe('crashes', () => {
  it('tumbles into a roadside prop and restarts on the asphalt', () => {
    const s = clean(13)
    const i = parkOnStraight(s, 200)
    const c = s.segments[i].centers[0]
    for (let k = i; k < i + 200; k++) s.segments[k].props = []
    s.segments[i + 20].props.push({ kind: 'tree', side: 1, rel: 1.6, v: 0 })
    s.playerX = c + 1.6
    s.speed = MAX_SPEED * 0.8
    const ev = run(s, 1)
    assert.ok(ev.some(e => e.type === 'crash' && e.kind === 'tumble'))
    run(s, TUMBLE_TIME, COAST)
    assert.equal(s.crash, null)
    assert.ok(Math.abs(s.playerX - nearestCenter(segmentAt(s, s.position), s.playerX)) <= 0.65)
    assert.ok(s.speed < MAX_SPEED * 0.05)
  })
})

describe('forks and checkpoints', () => {
  function driveThroughFork(side) {
    const s = clean(21)
    s.position = (s.forkZoneStart - 20) * SEG_LEN
    s.playerX = 0
    s.speed = MAX_SPEED * 0.7
    const events = run(s, 8, st => {
      const seg = segmentAt(st, st.position)
      const target = seg.centers.length === 2 ? seg.centers[side < 0 ? 0 : 1] : seg.centers[0] + side * 0.64
      return { steer: Math.max(-1, Math.min(1, (target - st.playerX) * 3)), gas: true, brake: false }
    })
    return { s, events }
  }

  it('takes the left branch to the easier stage', () => {
    const { s, events } = driveThroughFork(-1)
    const fork = events.find(e => e.type === 'fork')
    assert.ok(fork)
    assert.equal(fork.side, -1)
    assert.equal(fork.node, 0)
    const cp = events.find(e => e.type === 'checkpoint')
    assert.ok(cp, 'checkpoint passed')
    assert.equal(s.col, 1)
    assert.equal(s.node, 0)
    assert.deepEqual(s.route, [0, 0])
    assert.equal(cp.extend, EXTEND_TIME[1])
    assert.equal(s.splits.length, 1, 'stage time recorded at the checkpoint')
    assert.ok(s.splits[0] > 0)
    assert.ok(s.stageT < 8)
  })

  it('takes the right branch to the harder stage and keeps one road', () => {
    const { s, events } = driveThroughFork(1)
    assert.equal(events.find(e => e.type === 'fork').node, 1)
    assert.equal(s.node, 1)
    assert.equal(s.base, FORK_SPLIT)
    // The run-in now carries one road, on the chosen side.
    const next = segmentAt(s, s.position + SEG_LEN * 30)
    assert.deepEqual(next.centers, [FORK_SPLIT])
    // The next stage was built onto the run-in.
    assert.ok(s.segments.length > STAGE_SEGS * 2)
  })

  it('extends the clock at the checkpoint', () => {
    const { s, events } = driveThroughFork(-1)
    assert.ok(events.some(e => e.type === 'checkpoint'))
    assert.ok(s.time > START_TIME - 8 + EXTEND_TIME[1] - 1)
  })
})

describe('clock', () => {
  it('runs out into TIME UP and the car rolls to a stop', () => {
    const s = clean(2)
    parkOnStraight(s, 400)
    s.speed = MAX_SPEED * 0.8
    s.time = 0.5
    const ev = run(s, 1)
    assert.ok(ev.some(e => e.type === 'timeup'))
    assert.equal(s.status, 'timeout')
    run(s, 8)
    assert.ok(s.speed < 1)
  })

  it('warns each second under ten', () => {
    const s = clean(2)
    parkOnStraight(s, 400)
    s.time = 5.5
    const ev = run(s, 3)
    assert.deepEqual(ev.filter(e => e.type === 'warn').map(e => e.n), [6, 5, 4, 3])
  })

  it('freezes in demo mode and scores nothing', () => {
    const s = clean(2)
    parkOnStraight(s, 400)
    run(s, 3, GAS, true)
    assert.equal(s.time, START_TIME)
    assert.equal(totalScore(s), 0)
  })

  it('scores with speed', () => {
    const s = clean(2)
    parkOnStraight(s, 600)
    s.speed = MAX_SPEED
    run(s, 2)
    assert.ok(totalScore(s) > 4000)
  })
})

describe('goal', () => {
  it('pays the time left at the goal of the fifth stage', () => {
    const s = clean(4, { col: 4, node: 2 })
    assert.equal(s.route.length, 5)
    assert.ok(s.goalAt > 0)
    s.position = (s.goalAt - 10) * SEG_LEN
    s.playerX = s.segments[s.goalAt].centers[0]
    s.speed = MAX_SPEED * 0.8
    s.time = 12.3
    const ev = run(s, 1.5)
    const goal = ev.find(e => e.type === 'goal')
    assert.ok(goal)
    assert.equal(goal.timeBonus, 13 * GOAL_TIME_SCORE)
    assert.equal(s.status, 'goal')
    assert.equal(s.splits.length, 1, 'the last stage time closes at the goal')
  })
})

describe('autopilot', () => {
  it('drives the attract loop from the start through the first fork', () => {
    const s = createGame(77, { countdown: false })
    let tumbles = 0
    for (let t = 0; t < 80 && s.col === 0; t += 1 / 60) {
      for (const e of stepGame(s, 1 / 60, autopilot(s), true)) if (e.type === 'crash' && e.kind === 'tumble') tumbles++
    }
    assert.equal(s.col, 1, 'reached stage 2')
    assert.equal(tumbles, 0)
  })

  it('keeps to the lanes', () => {
    const s = createGame(78, { countdown: false })
    let off = 0
    let n = 0
    for (let t = 0; t < 40; t += 1 / 60) {
      stepGame(s, 1 / 60, autopilot(s), true)
      if (s.offroad) off++
      n++
    }
    assert.ok(off / n < 0.03, `off-road ${Math.round((off / n) * 100)}% of the time`)
    assert.ok(LANES.length === 3)
  })
})

describe('power drift & skid trails', () => {
  function setupBend(col = 0, node = 0) {
    const s = clean(31, { col, node })
    const i = parkOnStraight(s, 260)
    for (let k = i; k < i + 260; k++) {
      s.segments[k].curve = 4.2
      s.segments[k].tunnel = false
      s.segments[k].props = []
    }
    s.speed = MAX_SPEED * 0.88
    return s
  }

  it('carves a controlled drift in a bend, leaves skid trails, and fires a drift-exit boost', () => {
    const s = setupBend()
    const i = Math.floor(s.position / SEG_LEN)
    // Start on the outside racing line entering a right bend, then carve across the apex.
    s.playerX = s.segments[i].centers[0] - 0.64
    const beforeScore = s.score
    run(s, DRIFT_BOOST_TIME + 0.25, { steer: 1, gas: true, brake: false })
    assert.equal(s.driftDir, 1)
    assert.ok(s.drift > 0.3, `drift intensity ${s.drift}`)
    assert.ok(s.turbo > 0.1, `turbo charged ${s.turbo}`)
    assert.ok(s.skidHistory.length > 2, 'recorded twin tyre skid trails')
    // Straightening out cleanly releases the drift-exit boost!
    const exitEv = run(s, 0.4, { steer: 0, gas: true, brake: false })
    const boost = exitEv.find(e => e.type === 'drift-boost')
    assert.ok(boost, 'fired drift-boost event')
    assert.equal(boost.level, 1)
    assert.equal(boost.points, DRIFT_BONUS_1)
    assert.equal(s.drifts, 1)
    assert.ok(s.boostT > 0.3)
    assert.ok(s.score - beforeScore > DRIFT_BONUS_1)
  })

  it('awards a super drift boost after holding a clean drift past DRIFT_SUPER_TIME', () => {
    const s = setupBend()
    // Keep the car centered in the wide bend while holding the drift.
    run(s, DRIFT_SUPER_TIME + 0.2, st => {
      const c = st.segments[Math.floor(st.position / SEG_LEN)].centers[0]
      if (st.playerX > c + 0.5) st.playerX = c + 0.5
      return { steer: 1, gas: true, brake: false }
    })
    const exitEv = run(s, 0.35, { steer: 0, gas: true, brake: false })
    const boost = exitEv.find(e => e.type === 'drift-boost')
    assert.ok(boost)
    assert.equal(boost.level, 2)
    assert.equal(boost.points, DRIFT_BONUS_2)
  })

  it('charges turbo faster on slick rain/snow roads than on dry asphalt', () => {
    const dry = setupBend(0, 0) // NEO BOSTON (clear)
    const wet = setupBend(1, 1) // MILL TOWNS (rain)
    assert.equal(isSlickWeather(stageWeather(0, 0)), false)
    assert.equal(isSlickWeather(stageWeather(1, 1)), true)
    run(dry, 0.9, { steer: 1, gas: true, brake: false })
    run(wet, 0.9, { steer: 1, gas: true, brake: false })
    assert.ok(wet.turbo > dry.turbo, `wet ${wet.turbo} should exceed dry ${dry.turbo}`)
  })
})

describe('slipstream drafting & turbo overdrive', () => {
  it('builds slipstream behind a car ahead and fires a slingshot boost on pull-out', () => {
    const s = clean(41)
    const i = parkOnStraight(s, 400)
    const c = s.segments[i].centers[0]
    s.playerX = c
    s.speed = MAX_SPEED * 0.78
    s.cars = [{
      id: 1,
      z: s.position + SEG_LEN * 12,
      side: 1,
      rel: 0,
      targetRel: 0,
      laneT: 99,
      speed: MAX_SPEED * 0.74,
      kind: 3,
      paint: 0,
      passed: false,
    }]
    run(s, 0.9, GAS)
    assert.ok(s.draft >= 0.65, `draft reached ${s.draft}`)
    assert.equal(s.draftCarId, 1)
    assert.ok(s.turbo > 0.15)
    // Pull cleanly into the right lane to trigger the slingshot!
    const scoreBefore = s.score
    const ev = run(s, 0.6, { steer: 1, gas: true, brake: false })
    const sling = ev.find(e => e.type === 'slingshot')
    assert.ok(sling, 'slingshot event fired')
    assert.equal(sling.points, SLINGSHOT_SCORE)
    assert.equal(s.drafts, 1)
    assert.ok(s.boostT > 0.4)
    assert.ok(s.score - scoreBefore >= SLINGSHOT_SCORE)
  })

  it('triggers manual turbo overdrive past 300 km/h only when gauge >= TURBO_MIN', () => {
    const s = clean(42)
    parkOnStraight(s, 500)
    s.speed = MAX_SPEED * 0.95
    s.turbo = TURBO_MIN - 0.05
    const blocked = run(s, 0.2, { steer: 0, gas: true, brake: false, boost: true })
    assert.ok(!blocked.some(e => e.type === 'turbo'))
    assert.equal(s.boostT, 0)
    // Release boost key, top up turbo, then fire overdrive.
    run(s, 0.05, GAS)
    s.turbo = 1
    const fired = run(s, 1.4, { steer: 0, gas: true, brake: false, boost: true })
    assert.ok(fired.some(e => e.type === 'turbo' && e.on))
    assert.equal(s.turbo, 0)
    assert.ok(displaySpeed(s) > 300, `expected >300 km/h in turbo overdrive, got ${displaySpeed(s)}`)
    assert.ok(s.topKmh > 300)
  })
})

describe('rivals, landmarks & overpasses', () => {
  it('assigns every stage a unique landmark, valid rival and weather', () => {
    const landmarkIds = new Set()
    for (let col = 0; col < STAGE_COUNT; col++) {
      for (let node = 0; node <= col; node++) {
        const lm = stageLandmark(col, node)
        const rv = stageRival(col, node)
        assert.ok(lm.name.length > 0)
        assert.ok(RIVALS[rv.id])
        assert.ok(stageWeather(col, node))
        landmarkIds.add(lm.id)
      }
    }
    assert.equal(landmarkIds.size, 15)
  })

  it('announces a rival ahead and awards victory bonus when overtaken cleanly', () => {
    const s = clean(51, { col: 1, node: 0 })
    const i = parkOnStraight(s, 500)
    const c = s.segments[i].centers[0]
    s.playerX = c - 0.64
    s.speed = MAX_SPEED * 0.95
    const rival = spawnStageRival(s, 20)
    assert.ok(rival)
    assert.equal(activeRivalCar(s)?.id, rival.id)
    rival.rel = 0.64
    rival.targetRel = 0.64
    rival.laneT = 99
    // Activate turbo so Nova & Rex blow right past Skipper and pull RIVAL_BEAT_LEAD clear.
    s.turbo = 1
    const ev = run(s, 5, { steer: 0, gas: true, brake: false, boost: true })
    assert.ok(ev.some(e => e.type === 'rival-near' && e.rival.id === 'skipper'))
    const win = ev.find(e => e.type === 'rival-beat')
    assert.ok(win, 'rival beaten event fired')
    assert.equal(win.rival.id, 'skipper')
    assert.equal(win.points, RIVALS.skipper.bonus)
    assert.equal(s.rivalsBeaten, 1)
    assert.equal(activeRivalCar(s), null)
    assert.ok(s.position - rival.z >= RIVAL_BEAT_LEAD || !s.cars.includes(rival))
  })

  it('places a scenic landmark on every stage and pays LANDMARK_SCORE on arrival', () => {
    const s = clean(61, { col: 0, node: 0 })
    assert.ok(s.landmarkSeg > 100)
    const lmSeg = s.segments[s.landmarkSeg]
    assert.ok(lmSeg.props.some(p => p.kind === 'landmark'))
    s.position = (s.landmarkSeg - 4) * SEG_LEN
    s.playerX = lmSeg.centers[0]
    s.speed = MAX_SPEED * 0.8
    const before = s.score
    const ev = run(s, 1, GAS)
    const lmEv = ev.find(e => e.type === 'landmark')
    assert.ok(lmEv)
    assert.equal(lmEv.points, LANDMARK_SCORE)
    assert.equal(s.landmarksSeen, 1)
    assert.ok(s.score - before >= LANDMARK_SCORE)
  })

  it('places covered bridges on COVERED BRIDGE and overpasses in city, never overlapping tunnels', () => {
    const bridge = createGame(7, { countdown: false, col: 3, node: 0 })
    assert.ok(bridge.segments.some(seg => seg.overpass === 'covered'))
    const mills = createGame(7, { countdown: false, col: 1, node: 1 })
    assert.ok(mills.segments.some(seg => seg.overpass === 'neon'))
    for (const s of [bridge, mills]) {
      for (const seg of s.segments) {
        assert.ok(!(seg.tunnel && seg.overpass), `segment ${seg.index} cannot be both tunnel and overpass`)
      }
    }
  })

  it('spawns rivals into a clear lane and locates the next stage landmark after a checkpoint', () => {
    const s = clean(71)
    const z = s.position + SEG_LEN * 54
    s.cars = [{ id: 99, z, side: 1, rel: LANES[1], targetRel: LANES[1], laneT: 99, speed: MAX_SPEED * 0.4, kind: 0, paint: 0, passed: false }]
    const rival = spawnStageRival(s, 54)
    assert.ok(rival)
    assert.notEqual(rival.rel, LANES[1], 'rival should avoid stacking on center-lane traffic')
    // Cross the fork into Stage 2 and verify Stage 2 gets its own landmarkSeg.
    s.position = (s.forkZoneStart - 15) * SEG_LEN
    s.playerX = 0
    s.speed = MAX_SPEED * 0.75
    run(s, 8, st => {
      const seg = segmentAt(st, st.position)
      const target = seg.centers.length === 2 ? seg.centers[0] : seg.centers[0] - 0.64
      return { steer: Math.max(-1, Math.min(1, (target - st.playerX) * 3)), gas: true, brake: false }
    })
    assert.equal(s.col, 1)
    assert.ok(s.landmarkSeg > s.stageStartSeg, 'Stage 2 landmark located after entering checkpoint')
    assert.ok(s.segments[s.landmarkSeg].props.some(p => p.kind === 'landmark'))
  })
})

describe('fork highway signs & ghost recording', () => {
  it('surfaces upcoming left/right fork route names, final-fork flag and steer bias before forkDecide', () => {
    const s = clean(81)
    assert.equal(forkApproach(s), null, 'far from fork returns null')
    // Place advance overhead highway sign well ahead of forkZoneStart.
    assert.ok(s.segments.slice(s.forkZoneStart - 130, s.forkZoneStart - 90).some(
      seg => seg.props.some(p => p.kind === 'gantry' && p.label === 'NORTH SHORE|MILL TOWNS'),
    ))
    s.position = (s.forkDecide - 80) * SEG_LEN
    s.playerX = s.base - 0.5
    const fa = forkApproach(s)
    assert.ok(fa)
    assert.equal(fa.leftName, 'NORTH SHORE')
    assert.equal(fa.rightName, 'MILL TOWNS')
    assert.equal(fa.finalFork, false)
    assert.equal(fa.steerSide, -1)

    // Stage 4 -> Stage 5 fork flags finalFork so A-E destination badges appear.
    const late = clean(82, { col: 3, node: 2 })
    late.position = (late.forkDecide - 60) * SEG_LEN
    late.playerX = late.base + 0.5
    const faFinal = forkApproach(late)
    assert.ok(faFinal)
    assert.equal(faFinal.finalFork, true)
    assert.equal(faFinal.leftNode, 2)
    assert.equal(faFinal.rightNode, 3)
    assert.equal(faFinal.steerSide, 1)
  })

  it('records stage ghost samples during driving and emits splitTime, routePrefix and ghost on checkpoint and goal', () => {
    const s = clean(83)
    s.position = (s.forkZoneStart - 25) * SEG_LEN
    s.playerX = 0
    s.speed = MAX_SPEED * 0.75
    const events = run(s, 8, st => {
      const seg = segmentAt(st, st.position)
      const target = seg.centers.length === 2 ? seg.centers[1] : seg.centers[0] + 0.64
      return { steer: Math.max(-1, Math.min(1, (target - st.playerX) * 3)), gas: true, brake: false }
    })
    const cp = events.find(e => e.type === 'checkpoint')
    assert.ok(cp)
    assert.ok(cp.splitTime > 0)
    assert.deepEqual(cp.routePrefix, [0])
    assert.ok(Array.isArray(cp.ghost) && cp.ghost.length >= 2)

    const end = clean(84, { col: 4, node: 4 })
    end.position = (end.goalAt - 25) * SEG_LEN
    end.playerX = end.segments[end.goalAt].centers[0]
    end.speed = MAX_SPEED * 0.8
    const goalEvs = run(end, 3, GAS)
    const goal = goalEvs.find(e => e.type === 'goal')
    assert.ok(goal)
    assert.equal(goal.node, 4)
    assert.ok(goal.splitTime > 0)
    assert.equal(goal.routePrefix.length, 5)
    assert.ok(Array.isArray(goal.ghost) && goal.ghost.length >= 2)
  })
})
