// Space Voyagers II's engine (themes/voyagers2/engine): flying, damage, guns,
// missiles and decoys, the two seats, a sortie from launch to landing, and the
// bot table on the first sortie. Plain node, no DOM.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, step, makeInput, calzone, autoGoal, destroyCalzone, LAUNCH_TICKS, AUTO_TICKS, LAND_TICKS } from '../themes/voyagers2/engine/world.ts'
import { FIRST_SHIFT, CONVOY, TAKEOUT, HANS_SHOT, DARE } from '../themes/voyagers2/engine/missions.ts'
import { ACE_GAUNTLET } from '../themes/voyagers2/engine/gauntlet.ts'
import { SHIPS, MISSILE, SPACE, STREAK, BOSS, SLIDE, TACTICS, BOND } from '../themes/voyagers2/engine/balance.ts'
import { fly, steerTo, makeControls } from '../themes/voyagers2/engine/flight.ts'
import { spawnShip, hurt, live, kill, wholeness, hasWallWingman } from '../themes/voyagers2/engine/ships.ts'
import { fireGuns, stepShots } from '../themes/voyagers2/engine/guns.ts'
import { launchMissile, stepMissiles, stepLock, dropDecoy, torpLockTime } from '../themes/voyagers2/engine/missiles.ts'
import { SWAP_TICKS, swapSeats } from '../themes/voyagers2/engine/seats.ts'
import { createBot, botInput } from '../themes/voyagers2/engine/bot.ts'
import { v3, q4, qLookTo, forwardTo, angleBetween, normTo, subTo, dist } from '../themes/voyagers2/engine/math.ts'

const idle = makeInput()
const world = (seed = 1, pilot = 'rex') => createWorld({ seed, mission: FIRST_SHIFT, pilot })
/** A world with nobody in it but the Calzone (and the carrier far behind), flying. */
function empty(seed = 1) {
  const w = world(seed)
  w.ships = w.ships.filter(s => s.id === w.player || s.id === w.carrier)
  w.mission.stage = 'fly'
  const me = calzone(w)
  me.speed = me.cruise
  return w
}
const run = (w, n, input = idle) => { for (let i = 0; i < n; i++) step(w, typeof input === 'function' ? input(w) : input) }

test('same seed, same inputs, same sortie', () => {
  const sig = seed => {
    const w = world(seed)
    const bot = createBot('casual', seed)
    run(w, 60 * 40, x => botInput(bot, x))
    return JSON.stringify(w.ships.map(s => [s.id, s.kind, Math.round(s.pos.x * 100), Math.round(s.pos.z * 100), Math.round(s.core)])) + w.score
  }
  assert.equal(sig(3), sig(3))
  assert.notEqual(sig(3), sig(4))
})

test('flying: cruise holds, the afterburner is fast and drains, the brake slows, slow turns tighter', () => {
  const w = empty()
  const s = calzone(w)
  const k = SHIPS.calzone
  const c = makeControls()
  for (let i = 0; i < 60; i++) fly(s, c, 1 / 60)
  assert.ok(Math.abs(s.speed - k.cruise) < 1)
  c.burn = true
  for (let i = 0; i < 90; i++) fly(s, c, 1 / 60)
  assert.ok(s.speed > k.cruise * 2.5, `burn ${s.speed}`)
  assert.ok(s.fuel < 0.8)
  c.burn = false; c.brake = true
  for (let i = 0; i < 180; i++) fly(s, c, 1 / 60)
  assert.ok(s.speed < k.cruise * 0.5)
  // Full pitch for a second, slow vs burning.
  const turned = (brake, burn) => {
    const t = spawnShip(w, 'calzone', 'us', v3(), q4())
    t.speed = brake ? k.min : burn ? k.burn : k.cruise
    const cc = makeControls(); cc.pitch = 1; cc.brake = brake; cc.burn = burn
    for (let i = 0; i < 60; i++) fly(t, cc, 1 / 60)
    return angleBetween(forwardTo(v3(), t.q), v3(0, 0, -1))
  }
  assert.ok(turned(true, false) > turned(false, false) && turned(false, false) > turned(false, true))
})

test('steering puts the nose on a point and keeps it there', () => {
  const w = empty()
  const s = calzone(w)
  for (const p of [v3(2000, 300, 0), v3(-500, -800, 900), v3(0, 0, 3000)]) {
    s.q = q4(); s.rate = v3()
    const c = makeControls()
    const dir = v3()
    let off = 9
    for (let i = 0; i < 60 * 4; i++) {
      normTo(dir, subTo(dir, p, s.pos))
      steerTo(c, s, dir)
      fly(s, c, 1 / 60)
      off = angleBetween(forwardTo(v3(), s.q), dir)
    }
    assert.ok(off < 0.03, `still ${(off * 57.3).toFixed(1)} degrees off ${JSON.stringify(p)}`)
  }
})

test('damage: the shield on the side hit, then that side armour, then the core; the kill is said once', () => {
  const w = empty()
  const r = spawnShip(w, 'rat', 'them', v3(0, 0, -500), qLookTo(q4(), v3(0, 0, 1)))
  const k = SHIPS.rat
  // The rat faces +z: a hit from +z is on its nose.
  const front = v3(0, 0, 0)
  hurt(w, r, k.shield - 1, front, w.player)
  assert.equal(r.shieldF, 1); assert.equal(r.shieldB, k.shield); assert.equal(r.armour.f, k.armour)
  hurt(w, r, 11, front, w.player)
  assert.equal(r.shieldF, 0); assert.equal(r.armour.f, k.armour - 10)
  // From behind: the back shield, untouched armour.
  hurt(w, r, 5, v3(0, 0, -1000), w.player)
  assert.equal(r.shieldB, k.shield - 5)
  w.events.length = 0
  hurt(w, r, 9999, front, w.player)
  assert.equal(r.dead, 1)
  assert.equal(w.events.filter(e => e.type === 'kill').length, 1)
  hurt(w, r, 10, front, w.player)
  assert.equal(w.events.filter(e => e.type === 'kill').length, 1)
})

test('guns: bolts leave the nose, hit what is in front, and draw on the capacitor', () => {
  const w = empty()
  const me = calzone(w)
  forwardTo(me.vel, me.q)
  const ahead = forwardTo(v3(), me.q)
  const r = spawnShip(w, 'rat', 'them', v3(me.pos.x + ahead.x * 600, me.pos.y + ahead.y * 600, me.pos.z + ahead.z * 600), me.q)
  r.speed = 0
  r.ai = null
  const before = r.shieldB + r.shieldF + r.armour.b + r.armour.f
  me.energy = 1
  let fired = 0
  for (let i = 0; i < 60; i++) {
    if (fireGuns(w, me, 'front', null, 0)) fired++
    me.gunCool = Math.max(0, me.gunCool - 1 / 60)
    stepShots(w, 1 / 60)
  }
  assert.ok(fired >= 7, `fired ${fired}`)
  assert.ok(me.energy < 1)
  assert.ok(r.shieldB + r.shieldF + r.armour.b + r.armour.f < before, 'the rat was hit')
})

test('missiles: the lock builds in the cone, a seeker hits, a decoy pulls one off and it misses the ship that dropped it', () => {
  const w = empty()
  const me = calzone(w)
  const ahead = forwardTo(v3(), me.q)
  const b = spawnShip(w, 'bear', 'them', v3(me.pos.x + ahead.x * 1500, me.pos.y + ahead.y * 1500, me.pos.z + ahead.z * 1500), me.q)
  b.ai = null
  me.target = b.id
  let t = 0
  while (me.lock < 1 && t < 200) { stepLock(w, me, 1 / 60); t++ }
  assert.ok(t <= Math.ceil(MISSILE.lockTime * 60) + 1, `lock took ${t} ticks`)
  const m = launchMissile(w, me)
  assert.equal(m.kind, 'seeker')
  let hit = false
  for (let i = 0; i < 600 && w.missiles.length; i++) {
    for (const s of w.ships) if (s.ai === null && s.id !== w.carrier) { forwardTo(s.vel, s.q); s.vel.x *= s.speed; s.vel.y *= s.speed; s.vel.z *= s.speed; s.pos.x += s.vel.x / 60; s.pos.y += s.vel.y / 60; s.pos.z += s.vel.z / 60 }
    w.events.length = 0
    stepMissiles(w, 1 / 60)
    if (w.events.some(e => e.type === 'hit' && e.a === b.id)) hit = true
  }
  assert.ok(hit, 'the seeker hit the bear')
  // Now the other way: the bear's missile at the Calzone, and a decoy.
  const w2 = empty(5)
  const me2 = calzone(w2)
  const back = forwardTo(v3(), me2.q)
  const b2 = spawnShip(w2, 'bear', 'them', v3(me2.pos.x - back.x * 1200, me2.pos.y - back.y * 1200, me2.pos.z - back.z * 1200), me2.q)
  b2.ai = null
  b2.target = me2.id
  b2.lock = 1
  const m2 = launchMissile(w2, b2)
  assert.ok(m2)
  run(w2, 30)
  let pulled = false
  for (let tries = 0; tries < 20 && !pulled; tries++) {
    me2.decoys = 6
    dropDecoy(w2, me2)
    pulled = w2.missiles.some(x => x.target >= 1_000_000)
  }
  assert.ok(pulled, 'a decoy pulled the missile')
  const coreBefore = me2.core + me2.shieldB + me2.armour.b
  run(w2, 240)
  assert.equal(me2.core + me2.shieldB + me2.armour.b, coreBefore, 'the Calzone was not hit by the decoyed missile')
})

test('seats: a change takes its moment; then the partner flies and the player has the turret', () => {
  const w = empty()
  const me = calzone(w)
  assert.equal(w.seat, 'front')
  assert.equal(w.front, 'rex')
  step(w, { ...idle, swap: true })
  assert.equal(w.seat, 'back')
  assert.equal(w.front, 'nova')
  assert.equal(w.back, 'rex')
  assert.ok(me.ai && me.ai.mode === 'turret')
  assert.equal(w.crew.swapping, SWAP_TICKS - 1)
  run(w, SWAP_TICKS)
  // The player swings the turret with the stick.
  const t = me.turrets[0]
  const aim0 = { ...t.aim }
  run(w, 30, { ...idle, yaw: 1 })
  assert.ok(Math.abs(t.aim.x - aim0.x) > 0.05, 'the turret swung')
  step(w, { ...idle, swap: true })
  run(w, SWAP_TICKS)
  assert.equal(w.seat, 'front')
  assert.equal(me.ai, null)
})

test('the back seat shoots what sits on the tail', () => {
  const w = empty(2)
  const me = calzone(w)
  const fwd = forwardTo(v3(), me.q)
  const r = spawnShip(w, 'rat', 'them', v3(me.pos.x - fwd.x * 400, me.pos.y - fwd.y * 400, me.pos.z - fwd.z * 400), me.q, { ai: 'idle', skill: 0 })
  r.speed = me.speed
  let hits = 0
  for (let i = 0; i < 60 * 6; i++) {
    step(w, idle)
    hits += w.events.filter(e => e.type === 'hit' && e.a === r.id && e.seat === 'back').length
    if (!live(r)) break
  }
  assert.ok(hits > 3, `the turret hit ${hits} times`)
})

test('a sortie: launch, autopilot when the sky is clear, a fight at the nav point, and home', () => {
  const w = world(9)
  run(w, LAUNCH_TICKS + 1)
  assert.equal(w.mission.stage, 'fly')
  assert.equal(autoGoal(w), 'nav')
  step(w, { ...idle, auto: true })
  assert.equal(w.mission.stage, 'auto')
  run(w, AUTO_TICKS)
  assert.equal(w.mission.stage, 'fly')
  assert.ok(w.mission.navs[1].met)
  assert.ok(dist(calzone(w).pos, w.mission.navs[1].pos) < SPACE.navReach * 2)
  assert.ok(w.ships.some(s => s.side === 'them' && live(s)), 'the fight began')
  assert.equal(autoGoal(w), 'none', 'no autopilot with bandits near')
})

test('losing the Calzone ejects the seats and loses the sortie', () => {
  const w = world(4)
  run(w, LAUNCH_TICKS + 2)
  destroyCalzone(w)
  run(w, 400)
  assert.equal(w.ejected, true)
  assert.equal(w.mission.result, 'lost')
  assert.equal(w.mission.why, 'eject')
})

test('the first sortie: every bot pilot comes home, with most of the hull', () => {
  for (const profile of ['clumsy', 'casual', 'sharp']) {
    for (const seed of [1, 2]) {
      const w = world(seed, seed % 2 ? 'rex' : 'nova')
      const bot = createBot(profile, seed)
      for (let i = 0; i < 60 * 60 * 6 && w.mission.stage !== 'done'; i++) step(w, botInput(bot, w))
      assert.equal(w.mission.result, 'won', `${profile} seed ${seed}: ${w.mission.result || 'timeout'} ${w.mission.why}`)
      assert.ok(w.score > 2000)
    }
  }
})

test('landing ends the sortie as won', () => {
  const w = world(11)
  const bot = createBot('sharp', 11)
  let landed = false
  for (let i = 0; i < 60 * 60 * 6 && w.mission.stage !== 'done'; i++) {
    step(w, botInput(bot, w))
    if (w.mission.stage === 'land') landed = true
  }
  assert.ok(landed)
  assert.equal(w.mission.why, 'landed')
  void LAND_TICKS
})

test('streak chains multiply score, charge Oven Overdrive, and Overdrive fires superheated twin bolts', () => {
  const w = empty(12)
  const me = calzone(w)
  const ahead = forwardTo(v3(), me.q)
  me.shieldF = 40
  me.fuel = 0.2
  // Four kills in sequence build a 4x streak and fill Overdrive to 1.0.
  for (let i = 0; i < 4; i++) {
    const r = spawnShip(w, 'rat', 'them', v3(me.pos.x + ahead.x * 400, me.pos.y + ahead.y * 400, me.pos.z + ahead.z * 400), me.q, { ai: 'idle' })
    r.shieldF = r.shieldB = r.armour.f = r.armour.b = r.armour.l = r.armour.r = 0
    r.core = 1
    // Fire straight into the weak rat
    step(w, { ...idle, fire: true })
    run(w, 25)
  }
  assert.ok(w.streak >= 4, `streak ${w.streak}`)
  assert.ok(w.maxStreak >= 4)
  assert.ok(w.overdrive >= 1, `overdrive ${w.overdrive}`)
  assert.ok(w.score >= 100 + 200 + 300 + 400, `multiplied score ${w.score}`)
  // Trigger Overdrive: consumes charge, surges shields & fuel, fires twin overdrive bolts!
  const shBefore = me.shieldF
  const fuelBefore = me.fuel
  step(w, { ...idle, overdrive: true, fire: true })
  assert.equal(w.overdrive, 0)
  assert.ok(w.overdriveTicks > 0)
  assert.ok(me.shieldF > shBefore, 'Overdrive surges shields')
  assert.ok(me.fuel > fuelBefore, 'Overdrive boosts fuel')
  const ovrShots = w.shots.filter(s => s.from === me.id && s.overdrive)
  assert.equal(ovrShots.length, 2, 'Overdrive fires both nose guns simultaneously')
  // Streak decays after the window elapses with no kills.
  run(w, Math.round(STREAK.window * 60) + 10)
  assert.equal(w.streak, 0)
})

test('shooting down an enemy torpedo awards a Torp Save and charges Overdrive; back seat drops manual decoys', () => {
  const w = empty(14)
  const me = calzone(w)
  const ahead = forwardTo(v3(), me.q)
  const h = spawnShip(w, 'hound', 'them', v3(me.pos.x + ahead.x * 500, me.pos.y + ahead.y * 500, me.pos.z + ahead.z * 500), qLookTo(q4(), v3(-ahead.x, -ahead.y, -ahead.z)), { ai: 'idle' })
  h.target = w.carrier
  h.lock = 1
  const m = launchMissile(w, h)
  assert.equal(m.kind, 'torpedo')
  m.hp = 4
  m.pos = v3(me.pos.x + ahead.x * 80, me.pos.y + ahead.y * 80, me.pos.z + ahead.z * 80)
  m.vel = v3(0, 0, 0)
  me.speed = 0
  let saved = false
  for (let i = 0; i < 30; i++) {
    step(w, { ...idle, fire: true })
    if (w.torpSaves > 0) { saved = true; break }
  }
  assert.ok(saved, 'torpedo shot down')
  assert.ok(w.overdrive >= STREAK.torpSaveCharge)
  // Back seat manual decoy on missile press.
  step(w, { ...idle, swap: true })
  run(w, SWAP_TICKS)
  const decBefore = me.decoys
  step(w, { ...idle, missile: true })
  assert.equal(me.decoys, decBefore - 1, 'back seat drops manual decoy')
})

test('Hot Seat swap kill bonus and Snap-Slide pivot turn boost + cooldown', () => {
  const w = empty(15)
  const me = calzone(w)
  // Snap-Slide: holding brake while pitching hard activates slideTicks, emits 'slide', and starts SLIDE.cool cooldown.
  me.speed = SHIPS.calzone.cruise
  step(w, { ...idle, brake: true, pitch: 1 })
  assert.ok(w.slideTicks > 0, 'Snap-Slide triggered on brake + hard turn')
  assert.ok(w.events.some(e => e.type === 'slide' && e.a === me.id), 'Snap-Slide emits slide event')
  assert.ok(w.slideCool > SLIDE.duration, 'Snap-Slide sets cooldown')
  // Wait for active slide to finish while still in cooldown: must not re-trigger immediately.
  run(w, SLIDE.duration)
  assert.equal(w.slideTicks, 0)
  me.speed = SHIPS.calzone.cruise
  step(w, { ...idle, brake: true, pitch: 1 })
  assert.equal(w.slideTicks, 0, 'cooldown blocks immediate re-slide')
  // After cooldown elapses, Snap-Slide can trigger again.
  run(w, SLIDE.cool)
  me.speed = SHIPS.calzone.cruise
  step(w, { ...idle, brake: true, pitch: 1 })
  assert.ok(w.slideTicks > 0 && w.events.some(e => e.type === 'slide'), 'Snap-Slide triggers again after cooldown')
  // Swap seats starts Hot Seat bonus window.
  step(w, { ...idle, swap: true })
  assert.ok(w.swapBonusTicks > SWAP_TICKS)
  run(w, SWAP_TICKS)
  assert.ok(w.swapBonusTicks > 0)
})

test('multi-phase boss Prince Parmesan cycles charge -> barrage -> exposed weak spot (1.5x damage)', () => {
  const w = createWorld({ seed: 16, mission: DARE, pilot: 'rex' })
  w.mission.stage = 'fly'
  const me = calzone(w)
  const ahead = forwardTo(v3(), me.q)
  const p = spawnShip(w, 'parmesan', 'them', v3(me.pos.x + ahead.x * 600, me.pos.y + ahead.y * 600, me.pos.z + ahead.z * 600), qLookTo(q4(), v3(-ahead.x, -ahead.y, -ahead.z)), { ai: 'attack', skill: 0.85, pilot: 'parmesan', role: 'ace' })
  p.target = me.id
  assert.equal(p.bossPhase, 1)
  // Drop Parmesan below Phase 2 hull threshold.
  p.shieldF = p.shieldB = 0
  hurt(w, p, 220, me.pos, me.id)
  assert.ok(wholeness(p) <= BOSS.parmesanPhase2)
  let sawPhase2 = false, sawBarrage = false, sawExposed = false
  for (let i = 0; i < BOSS.chargeTicks + BOSS.barrageTicks + 20; i++) {
    step(w, idle)
    if (w.events.some(e => e.type === 'bossPhase' && e.a === p.id && e.value === 2)) sawPhase2 = true
    if (p.bossState === 'barrage') sawBarrage = true
    if (p.bossState === 'exposed') { sawExposed = true; break }
  }
  assert.ok(sawPhase2, 'Phase 2 event fired')
  assert.ok(sawBarrage, 'entered barrage state')
  assert.ok(sawExposed, 'entered exposed cooling weak spot')
  // Exposed weak spot deals 1.5x damage and pierces shields!
  p.shieldF = p.shieldB = 100
  const hullBefore = p.armour.f + p.armour.b + p.armour.l + p.armour.r + p.core
  hurt(w, p, 20, me.pos, me.id)
  assert.equal(p.shieldF, 100, 'weak spot hit pierces front shield')
  assert.equal(p.shieldB, 100, 'weak spot hit pierces back shield')
  const hullAfter = p.armour.f + p.armour.b + p.armour.l + p.armour.r + p.core
  assert.equal(hullBefore - hullAfter, Math.round(20 * BOSS.exposedMult), 'weak spot amplifies damage 1.5x')
  // Entering flee mid-charge clears bossState/bossTimer and never fires bossExposed while fleeing.
  p.bossState = 'charge'
  p.bossTimer = 5
  p.ai.mode = 'flee'
  let exposedWhileFleeing = false
  for (let i = 0; i < 20; i++) {
    step(w, idle)
    if (w.events.some(e => e.type === 'bossExposed' && e.a === p.id)) exposedWhileFleeing = true
  }
  assert.equal(p.bossState, '', 'fleeing ace clears bossState')
  assert.equal(p.bossTimer, 0, 'fleeing ace clears bossTimer')
  assert.equal(exposedWhileFleeing, false, 'fleeing ace never fires bossExposed')
})

test('stripping turrets on OUTLET 451 speeds torpedo lock and exposes its cooling core to guns', () => {
  const w = createWorld({ seed: 17, mission: TAKEOUT, pilot: 'nova' })
  w.mission.stage = 'fly'
  const me = calzone(w)
  const out = spawnShip(w, 'outlet', 'them', v3(0, 0, -1500), q4(), { name: 'OUTLET 451', role: 'kill' })
  const baseLock = torpLockTime(w, out)
  assert.ok(Math.abs(baseLock - MISSILE.calzoneTorpLock) < 0.05)
  // Destroy all its mounted turrets.
  for (const t of w.ships.filter(s => s.parent === out.id)) kill(w, t, me.id)
  step(w, idle)
  assert.equal(out.bossState, 'exposed', 'stripping all turrets exposes the capital cooling core')
  const fastLock = torpLockTime(w, out)
  assert.ok(fastLock < baseLock - 1.5, `lock sped up from ${baseLock}s to ${fastLock}s`)
})

test('systems damage cracks on core hits, blocks autopilot while tape deck is jammed, and auto-repairs', () => {
  const w = createWorld({ seed: 18, mission: TAKEOUT, pilot: 'rex' })
  w.ships = w.ships.filter(s => s.id === w.player || s.id === w.carrier)
  w.mission.stage = 'fly'
  const me = calzone(w)
  me.shieldF = me.shieldB = me.armour.f = 0
  // Crack the tape deck and verify autopilot is briefly held until repaired.
  w.systems.deck = 40
  assert.equal(autoGoal(w), 'none', 'jammed tape deck holds autopilot')
  let fixed = false
  for (let i = 0; i < 60; i++) {
    step(w, idle)
    if (w.events.some(e => e.type === 'sysFix' && e.system === 'deck')) fixed = true
  }
  assert.ok(fixed, 'partner fixes jammed tape deck')
  assert.equal(w.systems.deck, 0)
  assert.equal(autoGoal(w), 'nav', 'autopilot returns once fixed')
})

test('Sugar Crash on HANS SHOT FIRST flips pitch on tremor and awards Iron Stomach after Nav 1', () => {
  const w = createWorld({ seed: 19, mission: HANS_SHOT, pilot: 'rex', sugarCrash: true })
  w.ships = w.ships.filter(s => s.id === w.player || s.id === w.carrier)
  w.mission.stage = 'fly'
  assert.equal(w.sugarCrash, true)
  w.sugarTicks = 10
  step(w, { ...idle, pitch: 1 })
  assert.equal(w.ctl.pitch, -1, 'Spice Twitch flips pitch while active')
  w.mission.navs[1].met = true
  const scoreBefore = w.score
  step(w, idle)
  assert.equal(w.sugarCleared, true)
  assert.equal(w.score, scoreBefore + STREAK.ironStomachBonus)
})

test('dynamic wingman orders answer in the active wingman voice and TAUNT rattles targets', () => {
  const w = createWorld({ seed: 20, mission: CONVOY, pilot: 'rex' })
  w.mission.stage = 'fly'
  const me = calzone(w)
  const rat = spawnShip(w, 'rat', 'them', v3(0, 0, -600), q4(), { ai: 'attack' })
  me.target = rat.id
  step(w, { ...idle, order: 'attack' })
  assert.ok(w.events.some(e => e.type === 'cue' && e.cue === 'order-attack-marge'), 'Big Marge answers on CONVOY')
  step(w, { ...idle, order: 'taunt' })
  assert.ok(rat.rattled > 0, 'TAUNT rattles targeted enemy')
  assert.equal(rat.target, me.id)
})

test('Shield Wall formation reduces damage, boosts shield regen, pulses on clutch, and respects synergy cooldown', () => {
  const w = createWorld({ seed: 21, mission: CONVOY, pilot: 'rex' })
  w.mission.stage = 'fly'
  const me = calzone(w)
  const marge = w.ships.find(s => s.pilot === 'marge' && live(s))
  assert.ok(marge, 'Marge flies on CONVOY')
  marge.pos = v3(me.pos.x + 120, me.pos.y, me.pos.z)
  assert.equal(hasWallWingman(w, me), true)
  // Low shields trigger clutch Shield Wall synergy pulse + score + Overdrive + Bond.
  me.shieldF = 40
  me.shieldB = 40
  const score0 = w.score
  const bond0 = w.bond
  step(w, { ...idle, order: 'wall' })
  assert.ok(w.wallTicks > 0, 'Shield Wall active')
  assert.ok(me.shieldF > 40 && me.shieldB > 40, 'clutch Shield Wall pulses shields')
  assert.equal(w.score, score0 + TACTICS.wallBonus)
  assert.equal(w.bond, bond0 + BOND.synergy)
  assert.ok(w.events.some(e => e.type === 'synergy' && e.kind === 'wall'))
  assert.ok(w.events.some(e => e.type === 'cue' && e.cue === 'order-wall-marge'))
  // Damage taken while flanked under Shield Wall is dampened by TACTICS.wallDmgMult.
  me.shieldF = 100
  hurt(w, me, 50, v3(me.pos.x, me.pos.y, me.pos.z - 500), -1)
  assert.equal(me.shieldF, 100 - Math.round(50 * TACTICS.wallDmgMult))
  // Shield regen kicks in after TACTICS.wallRegenWait (1 s) instead of 3 s.
  me.sinceHit = TACTICS.wallRegenWait * 60 + 2
  const sfBefore = me.shieldF
  step(w, idle)
  assert.ok(me.shieldF > sfBefore, 'Shield Wall accelerates shield regeneration')
  // Spamming Shield Wall while on synergy cooldown must NOT double-pay score or shield pulse.
  const score1 = w.score
  const sf1 = me.shieldF
  me.shieldF = 30
  step(w, { ...idle, order: 'wall' })
  assert.equal(w.score, score1, 'cooldown prevents score farming')
  assert.ok(me.shieldF <= 35, 'cooldown prevents shield pulse spam')
  void sf1
})

test('Focus Blitz, Clutch Cover, and Bait & Switch synergies trigger tactical payoffs', () => {
  // Focus Blitz on priority target (Hound bomber).
  const w1 = createWorld({ seed: 22, mission: CONVOY, pilot: 'nova' })
  w1.mission.stage = 'fly'
  const me1 = calzone(w1)
  const hound = spawnShip(w1, 'hound', 'them', v3(me1.pos.x, me1.pos.y, me1.pos.z - 900), q4(), { ai: 'strike' })
  me1.target = hound.id
  step(w1, { ...idle, order: 'attack' })
  assert.ok(w1.blitzTicks > 0, 'Focus Blitz activated')
  assert.ok(w1.events.some(e => e.type === 'synergy' && e.kind === 'blitz'))

  // Bait & Switch breaks Hound torpedo lock and rattles longer.
  w1.synergyCool = 0
  hound.lock = 0.85
  hound.target = w1.carrier
  step(w1, { ...idle, order: 'taunt' })
  assert.equal(hound.lock, 0, 'Bait & Switch breaks bomber torpedo lock')
  assert.equal(hound.target, me1.id)
  assert.ok(hound.rattled >= 419, 'extended rattle')
  assert.ok(w1.events.some(e => e.type === 'synergy' && e.kind === 'bait'))

  // Clutch Cover intercepts chaser and pulls aggro onto the wingman.
  const w2 = createWorld({ seed: 23, mission: CONVOY, pilot: 'rex' })
  w2.mission.stage = 'fly'
  const me2 = calzone(w2)
  const marge = w2.ships.find(s => s.pilot === 'marge' && live(s))
  const chaser = spawnShip(w2, 'rat', 'them', v3(me2.pos.x, me2.pos.y, me2.pos.z + 600), q4(), { ai: 'attack' })
  chaser.target = me2.id
  step(w2, { ...idle, order: 'help' })
  assert.equal(chaser.target, marge.id, 'Clutch Cover pulls chaser aggro onto wingman')
  assert.ok(w2.events.some(e => e.type === 'synergy' && e.kind === 'cover'))
})

test('Co-Pilot Bond grows from Hot Seat kills & Torp Saves and fires extraCheese cue at 85', () => {
  const w = empty(24)
  w.bond = BOND.extraCheese - 3
  const me = calzone(w)
  const ahead = forwardTo(v3(), me.q)
  // Trigger seat swap then score a Hot Seat kill to push bond across 85.
  step(w, { ...idle, swap: true })
  run(w, SWAP_TICKS)
  const back = forwardTo(v3(), me.q)
  const r = spawnShip(w, 'rat', 'them', v3(me.pos.x - back.x * 220, me.pos.y - back.y * 220, me.pos.z - back.z * 220), me.q, { ai: 'idle' })
  r.shieldF = r.shieldB = r.armour.f = r.armour.b = r.armour.l = r.armour.r = 0
  r.core = 1
  let sawExtra = false
  for (let i = 0; i < 40; i++) {
    step(w, { ...idle, fire: true })
    if (w.events.some(e => e.type === 'cue' && e.cue === 'extraCheese')) sawExtra = true
    if (!live(r)) break
  }
  assert.ok(w.swapKills >= 1, 'recorded Hot Seat swap kill')
  assert.ok(w.bond >= BOND.extraCheese, `bond reached ${w.bond}`)
  assert.ok(sawExtra, 'extraCheese cue fired on crossing 85 bond')
  // Extra Cheese bond widens Hot Seat bonus window by +1 s.
  w.swapBonusTicks = 0
  step(w, { ...idle, swap: true })
  assert.ok(w.swapBonusTicks >= Math.round((STREAK.swapWindow + 1) * 60) + SWAP_TICKS - 2)
  void ahead
})

test('Ace Gauntlet runs 3 escalating boss rounds without ace retreats and tops up on jumps', () => {
  const w = createWorld({ seed: 25, mission: ACE_GAUNTLET, pilot: 'rex' })
  assert.equal(w.gauntletRound, 1)
  assert.equal(w.gauntletCleared, 0)
  assert.ok(w.events.some(e => e.type === 'cue' && e.cue === 'gauntletLaunch'))
  const me = calzone(w)
  assert.equal(me.torps, 3)
  assert.equal(me.missiles, 6)
  // Jump to Round 1 (Prince Parmesan) and verify he starts in bossPhase 1 and does NOT flee at low hull.
  run(w, LAUNCH_TICKS + 1)
  step(w, { ...idle, auto: true })
  run(w, AUTO_TICKS + 2)
  const parm = w.ships.find(s => s.kind === 'parmesan' && live(s))
  assert.ok(parm, 'Prince Parmesan spawned in Round 1')
  assert.equal(parm.bossPhase, 1)
  parm.shieldF = parm.shieldB = 0
  parm.armour.f = parm.armour.b = parm.armour.l = parm.armour.r = 10
  parm.core = 25
  run(w, 60)
  assert.notEqual(parm.ai.mode, 'flee', 'Gauntlet aces never flee')
  // Clear Round 1 manually and jump to Round 2 (Hans Duo): missiles & armour partially restored!
  for (const s of w.ships) if (s.side === 'them' && live(s)) kill(w, s, me.id)
  w.mission.pending.length = 0
  run(w, 5)
  assert.equal(w.gauntletCleared, 1)
  me.missiles = 2
  me.armour.f = 40
  assert.equal(autoGoal(w), 'nav')
  step(w, { ...idle, auto: true })
  run(w, AUTO_TICKS + 2)
  assert.equal(w.gauntletRound, 2)
  assert.equal(me.missiles, 4, 'pit crew tops up +2 missiles between Gauntlet rounds')
  assert.ok(me.armour.f > 40, 'pit crew patches armour between Gauntlet rounds')
  const hans = w.ships.find(s => s.kind === 'pigeon' && s.side === 'them' && live(s))
  assert.ok(hans && hans.name === 'HANS DUO' && hans.bossPhase === 1, 'Hans Duo spawns as Phase 1 boss in Round 2')
})
