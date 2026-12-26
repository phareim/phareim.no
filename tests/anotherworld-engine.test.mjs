import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './anotherworld-load.mjs'

// Another Shore: physics, the hazards, saves, and a playtester that walks
// every chapter with ordinary button presses — proof that each place can
// be crossed, and crossed without dying when played carefully.

const E = await load()
const DT = 1 / 60
const NONE = { left: false, right: false, up: false, down: false, action: false }
const press = o => ({ ...NONE, ...o })

function run(w, input, seconds) {
  for (let i = 0; i < Math.round(seconds / DT); i++) E.stepWorld(w, typeof input === 'function' ? input(w) : input, DT)
}

// ---- the playtester ----

/**
 * A careful player: runs right, jumps what it must, kicks leeches, waits
 * for the tide and the rock, swings the cage in time, and fights guards
 * the Another World way — shield up, then a charged beam behind it.
 */
function makeBot() {
  let hold = 0 // seconds the action button has been held this press
  let want = 0 // how long to hold it
  let prevUp = false
  let prevAction = false
  return w => {
    const p = w.player
    const out = { ...NONE }
    const edge = (k, v) => {
      // Buttons that need a fresh press every time.
      if (k === 'up') { out.up = v && !prevUp; prevUp = out.up }
    }
    if (w.dying || w.exit) return NONE

    // The cage: push with the swing.
    if (w.cage && w.cage.state !== 'down') {
      const c = w.cage
      return press({ right: c.omega >= 0, left: c.omega < 0 })
    }

    if (p.swimming) {
      const water = w.water[0]
      return press({ up: Math.floor(w.time * 3) % 2 === 0, right: p.y < water.y + 60 })
    }
    if (p.mantle || p.landT > 0) return NONE

    // Holding the gun: finish the press we started.
    if (want > 0) {
      hold += DT
      if (hold < want) return press({ action: true })
      want = 0
      hold = 0
      prevAction = false
      return NONE
    }

    const front = p.x + 11
    const sameFloor = a => Math.abs(a.y - p.y) < 30

    // Guards: shield, then beam.
    const g = w.actors.find(a => a.kind === 'guard' && (a.state === 'alert' || a.state === 'idle' || a.state === 'walk') && a.range > 0 && sameFloor(a) && a.x > p.x && a.x - p.x < 470)
    if (g && p.grounded) {
      const mine = w.shields.find(s => s.owner === 'player')
      if (!mine || mine.life < 1.2 || mine.hp <= 1) { want = 0.32; hold = 0; return press({ action: true }) }
      want = 1.0; hold = 0
      return press({ action: true })
    }
    // Blast doors: a beam.
    const door = w.platforms.find(pl => pl.kind === 'door' && pl.x > p.x && pl.x - p.x < 260 && pl.y < p.y && pl.y + pl.h >= p.y - 1)
    if (door && p.grounded) { want = 1.0; hold = 0; return press({ action: true }) }

    // Leeches: kick them, or with the gun, crouch and shoot.
    const l = w.actors.find(a => a.kind === 'leech' && a.state === 'crawl' && a.x > p.x && a.x - p.x < 90 && Math.abs(a.y - p.y) < 4)
    if (l && p.grounded) {
      if (p.hasGun) {
        if (!p.crouching) return press({ down: true })
        if (p.gunCool <= 0 && !prevAction) { prevAction = true; return press({ down: true, action: true }) }
        prevAction = false
        return press({ down: true })
      }
      if (l.x - p.x > 44) return press({ right: true })
      const kick = p.kickT <= 0 && !prevAction
      prevAction = kick
      return press({ action: kick })
    }
    prevAction = false

    // The lift: stand on it until it has carried us up.
    const lift = w.lifts[0]
    if (lift && p.y > 300 && p.x > 2100 && p.x < 2300) {
      if (lift.state !== 'down' && lift.state !== 'rising') return NONE
      const mid = lift.x + lift.w / 2
      if (Math.abs(p.x - mid) > 10) return press({ right: p.x < mid, left: p.x > mid })
      return NONE
    }
    if (lift && lift.state === 'rising') return NONE

    // Tide and falling rock.
    for (const hz of w.hazards) {
      if (hz.kind === 'tide' && front < hz.x && hz.x - front < 220 && p.grounded) {
        const u = E.tidePhase(hz, w.time)
        if (!(u >= 0.88 || u < 0.05)) return NONE
      }
      if (hz.kind === 'rockfall' && hz.state === 'falling' && front < hz.x + 10 && hz.x - front < 200) return NONE
      if (hz.kind === 'rockfall' && hz.state === 'hanging' && p.y - 10 < hz.y + hz.h + 60 && hz.triggerX - front < 30 && hz.triggerX - front > -40) {
        // Walk into the trigger slowly: the rock comes down ahead.
        return press({ right: Math.floor(w.time * 10) % 3 === 0 })
      }
    }

    if (!p.grounded && p.vy < -50) { out.right = true; out.up = true; prevUp = true; return out }

    let jump = false
    let edgeX = null
    for (const pl of w.platforms) {
      if (Math.abs(pl.y - p.y) <= 3 && p.x + 11 > pl.x && p.x - 11 < pl.x + pl.w) edgeX = edgeX === null ? pl.x + pl.w : Math.max(edgeX, pl.x + pl.w)
    }
    const lead = 20 + Math.max(0, p.vx) * 0.12
    if (edgeX !== null) { if (edgeX - front < lead && edgeX < w.width - 5) jump = true } else if (p.grounded) jump = true
    if (!jump) {
      for (const pl of w.platforms) {
        const gap = pl.x - front
        if (gap >= 0 && gap < 70 && pl.y < p.y - 6 && pl.y + pl.h > p.y - 52 + 6 && pl.kind !== 'door') { jump = true; break }
      }
    }
    out.right = true
    edge('up', jump)
    return out
  }
}

export function playChapter(ch, { checkpoint = -1, gun = ch >= 4, seconds = 150 } = {}) {
  const w = E.buildChapter(ch, checkpoint, gun)
  const bot = makeBot()
  const deaths = []
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    E.stepWorld(w, bot(w), DT)
    for (const e of w.events) if (e.type === 'death') deaths.push(`${e.cause}@${Math.round(w.player.x)},${Math.round(w.player.y)}`)
    w.events.length = 0
    if (w.dying || w.exit) break
  }
  return { w, deaths }
}

// ---- physics ----

test('a running jump clears ~200 px and lands; a standing jump is a hop', () => {
  const w = E.buildChapter(2)
  run(w, press({ right: true }), 0.6)
  const x0 = w.player.x
  E.stepWorld(w, press({ right: true, up: true }), DT)
  assert.equal(w.player.grounded, false)
  run(w, press({ right: true, up: true }), 1)
  assert.ok(w.player.grounded, 'landed')
  assert.ok(w.player.x - x0 > 180, `covered ${w.player.x - x0}`)
  const h = E.buildChapter(2)
  E.stepWorld(h, press({ up: true }), DT)
  assert.equal(h.player.hop, true)
})

test('crouching stops the figure and lowers it; up from a crouch just stands', () => {
  const w = E.buildChapter(2)
  run(w, press({ right: true }), 0.4)
  run(w, press({ down: true, right: true }), 0.4)
  assert.equal(w.player.crouching, true)
  assert.ok(Math.abs(w.player.vx) < 1)
  run(w, press({ up: true }), DT)
  assert.equal(w.player.grounded, true)
})

test('pressing into a ledge within reach pulls the figure up onto it', () => {
  const w = E.buildChapter(1)
  // The shelf at 2150 is 128 high: jump into its face and keep pressing.
  w.player = { ...w.player, x: 2080, y: 420, swimming: false, grounded: true }
  w.hint = null
  run(w, press({ right: true }), 0.2)
  E.stepWorld(w, press({ right: true, up: true }), DT)
  let climbed = false
  for (let i = 0; i < 120; i++) {
    E.stepWorld(w, press({ right: true, up: true }), DT)
    if (w.events.some(e => e.type === 'climb')) climbed = true
    w.events.length = 0
    if (w.player.grounded && w.player.y < 300) break
  }
  assert.ok(w.player.y < 300, `on the shelf (y ${w.player.y})${climbed ? ' via a mantle' : ''}`)
})

// ---- the pool ----

test('the pool: doing nothing, the tentacles take the figure; swimming up and out escapes', () => {
  const w = E.buildChapter(1)
  let cause = null
  for (let i = 0; i < 60 * 12 && !cause; i++) {
    E.stepWorld(w, NONE, DT)
    for (const e of w.events) if (e.type === 'death') cause = e.cause
    w.events.length = 0
  }
  assert.equal(cause, 'tentacles')
  assert.ok(w.time > 3, `grace before the grab (${w.time.toFixed(2)} s)`)

  const s = E.buildChapter(1)
  const bot = makeBot()
  for (let i = 0; i < 60 * 8 && s.player.x < 520; i++) E.stepWorld(s, bot(s), DT)
  assert.ok(s.player.x >= 470 && !s.dying && !s.player.swimming, `out on the bank at ${s.player.x}`)
})

test('the attract loop walks chapter I to its end without dying', () => {
  const w = E.buildChapter(1)
  for (let i = 0; i < 60 * 70; i++) {
    E.stepWorld(w, E.demoInput(w), DT)
    assert.equal(w.dying, null, `the demo died at x ${w.player.x}`)
    if (w.exit) break
  }
  assert.ok(w.exit, `the demo reached the end (x ${Math.round(w.player.x)})`)
})

// ---- every chapter can be crossed ----

for (const ch of [1, 2, 3, 4, 5]) {
  test(`chapter ${ch}: a careful player crosses it without dying`, () => {
    const { w, deaths } = playChapter(ch)
    assert.deepEqual(deaths, [], `deaths in chapter ${ch}`)
    assert.ok(w.exit, `chapter ${ch} not finished; stuck at x ${Math.round(w.player.x)}, y ${Math.round(w.player.y)}`)
    if (ch === 2) assert.equal(w.exitCut, 'capture')
    if (ch === 5) { assert.equal(w.exitCut, 'ending'); assert.ok(w.dawn) }
  })
}

// ---- threats ----

test('the beast runs down a player who stands still', () => {
  const w = E.buildChapter(2, 0)
  w.player.x = E.CHASE_X + 80
  let cause = null
  for (let i = 0; i < 60 * 10 && !cause; i++) {
    E.stepWorld(w, NONE, DT)
    for (const e of w.events) if (e.type === 'death') cause = e.cause
    w.events.length = 0
  }
  assert.equal(cause, 'beast')
})

test('a guard shoots a player who stands in the open; a shield takes the bolt', () => {
  const w = E.buildChapter(4)
  w.player.x = 500
  let cause = null
  for (let i = 0; i < 60 * 4 && !cause; i++) {
    E.stepWorld(w, NONE, DT)
    for (const e of w.events) if (e.type === 'death') cause = e.cause
    w.events.length = 0
  }
  assert.equal(cause, 'bolt')

  const s = E.buildChapter(4)
  s.player.x = 500
  run(s, press({ action: true }), 0.5)
  run(s, NONE, DT)
  assert.equal(s.shields.filter(x => x.owner === 'player').length, 1)
  let hits = 0
  for (let i = 0; i < 60 * 1.6; i++) {
    E.stepWorld(s, NONE, DT)
    hits += s.events.filter(e => e.type === 'shieldHit' || e.type === 'shieldBreak').length
    assert.equal(s.dying, null, 'the shield held')
    s.events.length = 0
  }
  assert.ok(hits > 0, 'a bolt hit the shield')
})

test('a tap fires, a hold shields, a long hold beams; only a beam opens a blast door', () => {
  const w = E.buildChapter(4, 0)
  const door = () => w.platforms.some(p => p.id === 'blast-1')
  w.player.x = 1300
  w.actors = w.actors.filter(a => a.kind !== 'guard')
  run(w, press({ right: true }), 0.1)
  run(w, press({ action: true }), 0.05); run(w, NONE, 0.5)
  assert.ok(door(), 'a shot does not open it')
  run(w, press({ action: true }), 1.0); run(w, NONE, 0.5)
  assert.ok(!door(), 'the beam opened it')
})

test('the cage swings down on the guard, who drops the gun', () => {
  const w = E.buildChapter(3)
  const bot = makeBot()
  for (let i = 0; i < 60 * 20 && w.cage.state !== 'down'; i++) E.stepWorld(w, bot(w), DT)
  assert.equal(w.cage.state, 'down')
  assert.ok(w.actors.some(a => a.kind === 'guard' && (a.state === 'dying' || a.state === 'dead')))
  assert.equal(w.items.length, 1)
})

// ---- the game ----

test('a new game opens on the prologue; skipping moves through the cards into chapter I', () => {
  const g = E.createGame()
  assert.equal(g.cut.id, 'prologue')
  E.skipCut(g)
  assert.equal(g.cut.id, 'card')
  E.skipCut(g)
  assert.equal(g.mode, 'play')
  assert.equal(g.world.chapter, 1)
})

test('a death is a vignette, then the chapter comes back at the last lamp', () => {
  const g = E.createGame({ chapter: 2, checkpoint: 0, skipPrologue: true })
  E.skipCut(g)
  g.world.player.x = 1895 // over the gap
  g.world.player.grounded = false
  for (let i = 0; i < 60 * 3; i++) E.stepGame(g, NONE, DT)
  assert.equal(g.deaths, 1)
  assert.equal(g.world.dying, null)
  assert.equal(g.world.checkpoint, 0)
  assert.ok(Math.abs(g.world.player.x - g.world.lamps[0].x) < 300)
})

test('walking off a chapter cuts to the next; chapter II ends in the capture, then the cage', () => {
  const g = E.createGame({ chapter: 1, checkpoint: 1, skipPrologue: true })
  E.skipCut(g)
  g.world.player.x = g.world.width - 10
  E.stepGame(g, press({ right: true }), DT)
  assert.equal(g.cut?.id, 'card')
  assert.equal(g.world.chapter, 2)
  E.skipCut(g)
  g.world.player.x = E.CAPTURE_X + 20
  E.stepGame(g, NONE, DT)
  assert.equal(g.cut?.id, 'capture')
  E.skipCut(g)
  assert.equal(g.world.chapter, 3)
  assert.ok(g.world.cage && g.world.cage.state === 'hang')
})

test('a save round-trips, and a bad one is refused', () => {
  const g = E.createGame({ chapter: 4, checkpoint: 1, hasGun: true, deaths: 3, elapsed: 400, skipPrologue: true })
  const s = E.saveOf(g, 123)
  assert.deepEqual(E.parseSave(JSON.parse(JSON.stringify(s))), s)
  const back = E.gameFromSave(s)
  assert.equal(back.world.chapter, 4)
  assert.equal(back.world.checkpoint, 1)
  assert.equal(back.deaths, 3)
  assert.equal(E.parseSave({ ...s, chapter: 9 }), null)
  assert.equal(E.parseSave({ ...s, v: 2 }), null)
  assert.equal(E.parseSave(null), null)
  const sum = E.summarizeShoreRaw(s)
  assert.equal(sum.roman, 'IV')
})

test('reconcile: the newer write wins', () => {
  const a = { v: 1, chapter: 2, checkpoint: 0, hasGun: false, deaths: 0, elapsed: 10, savedAt: 100 }
  const b = { ...a, chapter: 3, savedAt: 200 }
  assert.equal(E.reconcile(a, 100, { data: b, savedAt: 200, best: null, clears: 0 }, b).kind, 'pull')
  assert.equal(E.reconcile(b, 200, { data: a, savedAt: 100, best: null, clears: 0 }, a).kind, 'push')
  assert.equal(E.reconcile(null, 0, null, null).kind, 'none')
})

test('the world is deterministic for the same inputs', () => {
  const a = E.buildChapter(1)
  const b = E.buildChapter(1)
  for (let i = 0; i < 60 * 20; i++) {
    E.stepWorld(a, E.demoInput(a), DT)
    E.stepWorld(b, E.demoInput(b), DT)
  }
  assert.equal(a.player.x, b.player.x)
  assert.equal(a.player.y, b.player.y)
})

// ---- sprint, jump forgiveness, extended kick, combat tells & hidden echoes ----

test('sustained running ramps into sprint momentum; reversing direction turns crisply', () => {
  const w = E.buildChapter(1, 0)
  run(w, press({ right: true }), 0.7)
  assert.ok(w.player.sprintT > 0.85, `sprintT ramped to ${w.player.sprintT}`)
  assert.ok(w.player.vx > E.RUN_SPEED + 15, `sprinting at ${w.player.vx}`)
  run(w, press({ left: true }), 0.14)
  assert.equal(w.player.sprintT, 0, 'reversing resets sprint')
  assert.ok(w.player.vx < 0, `turned left briskly (${w.player.vx})`)
})

test('simultaneous direction + jump from standstill launches a stride jump, not a stubbed hop', () => {
  const w = E.buildChapter(2)
  E.stepWorld(w, press({ right: true, up: true }), DT)
  assert.equal(w.player.grounded, false)
  assert.equal(w.player.hop, false)
  assert.ok(w.player.vx >= 130, `stride takeoff vx ${w.player.vx}`)
  run(w, press({ right: true, up: true }), 0.9)
  assert.ok(w.player.grounded)
  assert.ok(w.player.x > 250, `cleared distance to x ${w.player.x}`)
})

test('kick strike stays active across the extended boot pose, not a single substep', () => {
  const w = E.buildChapter(1, 0)
  // Put a crawling leech just outside reach at kick start, sliding into boot range mid-kick.
  w.actors = [{ kind: 'leech', id: 99, x: w.player.x + 50, y: w.player.y, dir: -1, state: 'crawl', vy: 0, minX: 1200, maxX: 1700, t: 0 }]
  E.stepWorld(w, press({ action: true }), DT)
  assert.ok(w.player.kickT > 0)
  // Step forward ~170 ms so the leech crawls inside 48 px during the extended boot window.
  run(w, NONE, 0.2)
  assert.equal(w.dying, null, 'kick killed the leech instead of letting it bite through the boot')
  assert.ok(w.actors.every(a => a.kind !== 'leech' || a.state === 'dead'))
})

test('guard emits a pre-fire charge telegraph before every bolt; tap shots buffer across cooldown', () => {
  const w = E.buildChapter(4)
  w.player.x = 500
  const seq = []
  for (let i = 0; i < 60 * 3 && !seq.includes('bolt'); i++) {
    E.stepWorld(w, NONE, DT)
    for (const e of w.events) if (e.type === 'guardCharge' || e.type === 'bolt') seq.push(e.type)
    w.events.length = 0
  }
  assert.deepEqual(seq.slice(0, 2), ['guardCharge', 'bolt'])

  // Tap shot buffer: fire, tap again just before cooldown ends, verify second shot lands.
  const b = E.buildChapter(4)
  b.actors = []
  E.stepWorld(b, press({ action: true }), DT)
  E.stepWorld(b, NONE, DT)
  assert.equal(b.shots.length, 1)
  // Advance 0.14 s (cooldown is 0.2 s, 0.06 s remaining <= 0.12 s buffer), tap again.
  run(b, NONE, 0.14)
  E.stepWorld(b, press({ action: true }), DT)
  E.stepWorld(b, NONE, DT)
  run(b, NONE, 0.12)
  assert.equal(b.shots.length, 2, 'buffered tap fired as soon as cooldown cleared')
})

test('ordinary shot on a blast door emits doorDeflect and teaches beam; beam clears the hint', () => {
  const w = E.buildChapter(4, 0)
  w.player.x = 1300
  w.actors = []
  let deflected = false
  run(w, press({ right: true }), 0.08)
  E.stepWorld(w, press({ action: true }), DT)
  for (let i = 0; i < 30; i++) {
    E.stepWorld(w, NONE, DT)
    if (w.events.some(e => e.type === 'doorDeflect')) deflected = true
    w.events.length = 0
  }
  assert.ok(deflected, 'blast door deflected normal shot')
  assert.equal(w.hint, 'beam')
  run(w, press({ action: true }), 1.0)
  run(w, NONE, 0.4)
  assert.equal(w.hint, null, 'opening the blast door clears the beam hint')
})

test('chapter I emits beastDistant when passing the ridge beast', () => {
  const w = E.buildChapter(1, 0)
  w.player.x = 1100
  let heard = false
  for (let i = 0; i < 30; i++) {
    E.stepWorld(w, press({ right: true }), DT)
    if (w.events.some(e => e.type === 'beastDistant')) heard = true
    w.events.length = 0
  }
  assert.ok(heard, 'distant beast rumble fired')
})

test('all five hidden Echoes are optional, reachable, persist across respawns and saves, and keep legacy saves valid', () => {
  // Linear playtester walks past every Echo without accidentally claiming them.
  for (const ch of [1, 2, 3, 4, 5]) {
    const { w } = playChapter(ch)
    assert.equal(w.echoes.length, 1, `chapter ${ch} has one hidden echo`)
    assert.equal(w.echoMask, 0, `linear run in chapter ${ch} leaves optional echo untouched`)
  }

  // Chapter I: dive to the sunken wreck, claim Echo I, then still surface before tentacles grab.
  {
    const w = E.buildChapter(1)
    let gotEcho = false
    for (let i = 0; i < 60 * 2 && !gotEcho; i++) {
      E.stepWorld(w, press({ right: true, down: true }), DT)
      if (w.events.some(e => e.type === 'echo')) gotEcho = true
      w.events.length = 0
    }
    assert.ok(gotEcho, 'claimed chapter I wreck echo')
    assert.equal(w.echoMask, 1)
    // Now swim up and mantle onto the bank safely.
    const bot = makeBot()
    for (let i = 0; i < 60 * 8 && w.player.x < 480; i++) E.stepWorld(w, bot(w), DT)
    assert.equal(w.dying, null, 'escaped the pool after diving for Echo I')
    assert.ok(w.player.x >= 470 && !w.player.swimming)
  }

  // Chapter II: climb onto the ruined arch lintel at x 1520, y 300.
  {
    const w = E.buildChapter(2)
    w.player.x = 1380
    run(w, press({ right: true }), 0.22)
    E.stepWorld(w, press({ right: true, up: true }), DT)
    for (let i = 0; i < 90 && w.echoMask === 0; i++) E.stepWorld(w, press({ right: true, up: true }), DT)
    assert.equal(w.echoMask, 1 << 1, `claimed chapter II arch echo (at ${Math.round(w.player.x)},${Math.round(w.player.y)})`)
  }

  // Chapter III: drop cage, then walk back left to the friend's duct vent.
  {
    const w = E.buildChapter(3)
    const bot = makeBot()
    for (let i = 0; i < 60 * 20 && w.cage.state !== 'down'; i++) E.stepWorld(w, bot(w), DT)
    run(w, press({ left: true }), 3.2)
    assert.equal(w.echoMask, 1 << 2, `claimed chapter III vent echo (at ${Math.round(w.player.x)})`)
  }

  // Chapter IV: jump and mantle up onto the high hall watch-balcony at x 1930, y 290.
  {
    const w = E.buildChapter(4, 0)
    w.actors = []
    w.player.x = 1770
    run(w, press({ right: true }), 0.24)
    E.stepWorld(w, press({ right: true, up: true }), DT)
    for (let i = 0; i < 90 && w.echoMask === 0; i++) E.stepWorld(w, press({ right: true, up: true }), DT)
    assert.equal(w.echoMask, 1 << 3, `claimed chapter IV chart echo (at ${Math.round(w.player.x)},${Math.round(w.player.y)})`)
  }

  // Chapter V: leap back left from ledge 1 onto the storm spire at x 545, y 270.
  {
    const w = E.buildChapter(5)
    w.actors = []
    w.player.x = 760
    w.player.y = 300
    run(w, press({ left: true }), 0.24)
    E.stepWorld(w, press({ left: true, up: true }), DT)
    for (let i = 0; i < 90 && w.echoMask === 0; i++) E.stepWorld(w, press({ left: true, up: true }), DT)
    assert.equal(w.echoMask, 1 << 4, `claimed chapter V nest echo (at ${Math.round(w.player.x)},${Math.round(w.player.y)})`)
  }

  // Persistence: Echoes survive deaths, chapter cuts, save round-trip, and legacy v1 saves parse cleanly.
  const g = E.createGame({ chapter: 2, checkpoint: 0, echoMask: 0b00101, skipPrologue: true })
  E.skipCut(g)
  g.world.player.x = 1895
  g.world.player.grounded = false
  for (let i = 0; i < 60 * 3; i++) E.stepGame(g, NONE, DT)
  assert.equal(g.echoMask, 0b00101, 'echoes kept after death respawn')
  assert.equal(g.world.echoMask, 0b00101)

  const saved = E.saveOf(g, 999)
  assert.equal(saved.echoes, 0b00101)
  assert.equal(E.countEchoes(saved.echoes), 2)
  assert.deepEqual(E.parseSave(JSON.parse(JSON.stringify(saved))), saved)
  const restored = E.gameFromSave(saved)
  assert.equal(restored.echoMask, 0b00101)

  // Legacy v1 save without `echoes` field still loads cleanly.
  const legacy = { v: 1, chapter: 3, checkpoint: 0, hasGun: true, deaths: 2, elapsed: 90, savedAt: 500 }
  const parsed = E.parseSave(legacy)
  assert.ok(parsed)
  assert.equal(parsed.echoes, 0)
  // Bad echo masks are rejected.
  assert.equal(E.parseSave({ ...saved, echoes: 99 }), null)
  // Serialized ShoreSave stays compact (< 1 KB D1 save budget).
  assert.ok(JSON.stringify(saved).length < 1024, `save size ${JSON.stringify(saved).length} bytes`)
})

// ---- Round 2: Director's Cut ending, speedrun/no-death records, prism & leviathan, surface steps ----

test('all five Echoes unlock the extended Director\'s Cut ending; fewer than five play the standard ending', () => {
  // 4 of 5 Echoes -> standard 27 s ending.
  const std = E.createGame({ chapter: 5, checkpoint: 1, hasGun: true, echoMask: 0b01111, skipPrologue: true })
  E.skipCut(std)
  std.world.actors = []
  std.world.player.x = 2520
  std.world.player.y = -240
  for (let i = 0; i < 60 * 3 && std.mode === 'play'; i++) E.stepGame(std, NONE, DT)
  assert.equal(std.mode, 'cut')
  assert.equal(std.cut?.id, 'ending')
  assert.equal(std.cut?.length, E.CUT_LENGTH.ending)
  assert.equal(E.isTrueEnding(std), false)
  for (let i = 0; i < 60 * 28 && std.mode !== 'done'; i++) E.stepGame(std, NONE, DT)
  assert.equal(std.mode, 'done')

  // All 5 Echoes -> extended 36 s Director's Cut ending with wordless epilogue beat (t = 19..28).
  const dir = E.createGame({ chapter: 5, checkpoint: 1, hasGun: true, echoMask: E.ALL_ECHOES_MASK, skipPrologue: true })
  E.skipCut(dir)
  dir.world.actors = []
  dir.world.player.x = 2520
  dir.world.player.y = -240
  for (let i = 0; i < 60 * 3 && dir.mode === 'play'; i++) E.stepGame(dir, NONE, DT)
  assert.equal(dir.mode, 'cut')
  assert.equal(dir.cut?.id, 'ending')
  assert.equal(dir.cut?.length, E.ENDING_TRUE_LENGTH)
  assert.ok(E.ENDING_TRUE_LENGTH > E.CUT_LENGTH.ending)
  assert.equal(E.isTrueEnding(dir), true)
  // Still inside the extended epilogue after the standard 27 s mark.
  for (let i = 0; i < 60 * 28; i++) E.stepGame(dir, NONE, DT)
  assert.equal(dir.mode, 'cut', 'Director\'s Cut stays in the epilogue past 27 s')
  // Completes cleanly at 36 s.
  for (let i = 0; i < 60 * 10 && dir.mode !== 'done'; i++) E.stepGame(dir, NONE, DT)
  assert.equal(dir.mode, 'done')

  // Skipping the Director's Cut ending still reaches done cleanly with true-ending status intact.
  const skipped = E.createGame({ chapter: 5, checkpoint: 1, hasGun: true, echoMask: E.ALL_ECHOES_MASK, skipPrologue: true })
  E.skipCut(skipped)
  skipped.world.actors = []
  skipped.world.player.x = 2520
  skipped.world.player.y = -240
  for (let i = 0; i < 60 * 3 && skipped.mode === 'play'; i++) E.stepGame(skipped, NONE, DT)
  assert.equal(skipped.cut?.id, 'ending')
  E.skipCut(skipped)
  assert.equal(skipped.mode, 'done')
  assert.equal(E.isTrueEnding(skipped), true)
})

test('speedrun timer formatting and No-Death / PB challenge records track cleanly', () => {
  assert.equal(E.formatSpeedrunTime(0), '0:00.0')
  assert.equal(E.formatSpeedrunTime(-5), '0:00.0')
  assert.equal(E.formatSpeedrunTime(5.24), '0:05.2')
  assert.equal(E.formatSpeedrunTime(65.96), '1:06.0')
  assert.equal(E.formatSpeedrunTime(3661.5), '1:01:01.5')

  let rec = E.emptyRecords()
  // First clear with 3 falls and 2 echoes.
  const r1 = E.recordFinish(rec, { elapsed: 420.4, deaths: 3, echoes: 2 })
  assert.equal(r1.isNewBest, true)
  assert.equal(r1.isNoDeath, false)
  assert.equal(r1.isNewNoDeathBest, false)
  assert.equal(r1.records.bestTime, 420.4)
  assert.equal(r1.records.fewestDeaths, 3)
  assert.equal(r1.records.clears, 1)
  assert.equal(r1.records.noDeathCleared, false)
  assert.equal(r1.records.trueEndingCleared, false)

  // Slower 0-death 5/5 Echo clear: keeps faster overall PB, unlocks No-Death & True Ending PBs.
  const r2 = E.recordFinish(r1.records, { elapsed: 495.8, deaths: 0, echoes: 5 })
  assert.equal(r2.isNewBest, false)
  assert.equal(r2.isNoDeath, true)
  assert.equal(r2.isNewNoDeathBest, true)
  assert.equal(r2.isNewAllEchoesBest, true)
  assert.equal(r2.records.bestTime, 420.4)
  assert.equal(r2.records.bestNoDeathTime, 495.8)
  assert.equal(r2.records.bestAllEchoesTime, 495.8)
  assert.equal(r2.records.fewestDeaths, 0)
  assert.equal(r2.records.clears, 2)
  assert.equal(r2.records.noDeathCleared, true)
  assert.equal(r2.records.trueEndingCleared, true)

  // Faster 0-death clear updates both overall and No-Death PBs.
  const r3 = E.recordFinish(r2.records, { elapsed: 390.2, deaths: 0, echoes: 3 })
  assert.equal(r3.isNewBest, true)
  assert.equal(r3.isNewNoDeathBest, true)
  assert.equal(r3.isNewAllEchoesBest, false)
  assert.equal(r3.records.bestTime, 390.2)
  assert.equal(r3.records.bestNoDeathTime, 390.2)
  assert.equal(r3.records.bestAllEchoesTime, 495.8)

  // Round-trip & defensive parsing.
  assert.deepEqual(E.parseRecords(JSON.parse(JSON.stringify(r3.records))), r3.records)
  assert.deepEqual(E.parseRecords(null), E.emptyRecords())
  assert.deepEqual(E.parseRecords({ bestTime: -10, clears: 'bad', noDeathCleared: 1 }), E.emptyRecords())
})

test('Chapter IV secret Crystal Prism refracts crouch-shots past guard shields and awakens the Cavern Leviathan', () => {
  // Linear playtester crosses Chapter IV cleanly without triggering the optional floor prism.
  const linear = playChapter(4)
  assert.deepEqual(linear.deaths, [])
  assert.equal(linear.w.prisms.length, 1)
  assert.equal(linear.w.prisms[0].lit, false, 'standing playtester passes cleanly over the low prism')

  // Walking onto the upper hall gallery triggers the Cavern Leviathan cameo once.
  const lev = E.buildChapter(4, 1, true)
  let leviathanCount = 0
  for (let i = 0; i < 60; i++) {
    E.stepWorld(lev, press({ right: true }), DT)
    leviathanCount += lev.events.filter(e => e.type === 'leviathan').length
    lev.events.length = 0
  }
  assert.equal(leviathanCount, 1, 'leviathan event fired once on upper gallery entry')

  // Standing shot passes over the low floor prism without activating it.
  const stand = E.buildChapter(4, 1, true)
  stand.player.x = 2500
  stand.player.facing = 1
  E.stepWorld(stand, press({ action: true }), DT)
  run(stand, NONE, 0.4)
  assert.equal(stand.prisms[0].lit, false, 'standing shot clears the low floor prism')

  // Crouched tap shot activates the prism and refracts over Guard 1's active shield!
  const tap = E.buildChapter(4, 1, true)
  tap.player.x = 2500
  tap.player.facing = 1
  const g1 = tap.actors.find(a => a.kind === 'guard' && a.x === 2900)
  assert.ok(g1)
  // Give Guard 1 an active front shield to prove the ceiling refraction bypasses it.
  tap.shields.push({ owner: 'guard', ownerId: g1.id, x: g1.x - 26, y: g1.y, h: 62, hp: 3, t: 1, life: 5, hitT: 0 })
  run(tap, press({ down: true }), 0.05)
  E.stepWorld(tap, press({ down: true, action: true }), DT)
  let prismEv = null
  for (let i = 0; i < 40; i++) {
    E.stepWorld(tap, press({ down: true }), DT)
    for (const e of tap.events) if (e.type === 'prism') prismEv = e
    tap.events.length = 0
  }
  assert.deepEqual(prismEv, { type: 'prism', chain: false })
  assert.equal(tap.prisms[0].lit, true)
  assert.equal(tap.prisms[0].chained, false)
  assert.ok(g1.state === 'dying' || g1.state === 'dead', 'refracted prism strike bypassed guard shield')

  // Crouched charged beam activates the chain relay: kills Guard 1 and shatters Guard 2's shield!
  const chain = E.buildChapter(4, 1, true)
  chain.player.x = 2500
  chain.player.facing = 1
  const cg1 = chain.actors.find(a => a.kind === 'guard' && a.x === 2900)
  const cg2 = chain.actors.find(a => a.kind === 'guard' && a.x === 3300)
  assert.ok(cg1 && cg2)
  chain.shields.push({ owner: 'guard', ownerId: cg2.id, x: cg2.x - 26, y: cg2.y, h: 62, hp: 3, t: 1, life: 5, hitT: 0 })
  run(chain, press({ down: true }), 0.05)
  run(chain, press({ down: true, action: true }), 1.0)
  let chainEv = null
  let shieldBroken = false
  for (let i = 0; i < 40; i++) {
    E.stepWorld(chain, press({ down: true }), DT)
    for (const e of chain.events) {
      if (e.type === 'prism') chainEv = e
      if (e.type === 'shieldBreak') shieldBroken = true
    }
    chain.events.length = 0
  }
  assert.deepEqual(chainEv, { type: 'prism', chain: true })
  assert.equal(chain.prisms[0].chained, true)
  assert.ok(cg1.state === 'dying' || cg1.state === 'dead', 'primary refraction killed guard 1')
  assert.ok(shieldBroken, 'chain refraction shattered guard 2 shield')
  assert.equal(chain.shields.filter(s => s.ownerId === cg2.id).length, 0)
})

test('footsteps tag surface (stone, metal, wet) and sprint state for richer Web Audio', () => {
  const collectSteps = (w, dur = 0.85) => {
    const steps = []
    for (let i = 0; i < Math.round(dur / DT); i++) {
      E.stepWorld(w, press({ right: true }), DT)
      for (const e of w.events) if (e.type === 'step') steps.push(e)
      w.events.length = 0
    }
    return steps
  }
  const stone = collectSteps(E.buildChapter(2))
  assert.ok(stone.length > 0 && stone.every(e => e.surface === 'stone'))
  assert.ok(stone.some(e => e.sprint === true), 'sustained run emits sprint footsteps')

  const hall = E.buildChapter(4)
  hall.actors = []
  const metal = collectSteps(hall, 0.5)
  assert.ok(metal.length > 0 && metal.every(e => e.surface === 'metal'))

  const storm = E.buildChapter(5)
  storm.actors = []
  const wet = collectSteps(storm, 0.5)
  assert.ok(wet.length > 0 && wet.every(e => e.surface === 'wet'))
})
