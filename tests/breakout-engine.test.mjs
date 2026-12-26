import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  BALL_R, BASE_SPEED, MAX_SPEED, LIVES, MAX_LIVES, MAX_BALLS, PULSE_PERIOD, EXPAND_SCALE,
  POWER_TYPES, POWER_WEIGHTS, SECTORS, CATCH_MAX_HOLD, FEVER_DURATION, CHAIN_DELAY,
  mulberry32, geometry, colsFor, ballSpeed, boardSpec, sectorFor, isOpen, isDriftRow, paddleY,
  comboMultiplier, activeSynergies,
  createGame, startRun, stepGame, resize, setPaddleX, launchBalls, triggerAction, autopilotX,
  quitRun, applyPower, pickPower,
} from '../themes/breakout/engine.ts'

const W = 400
const H = 800
const DT = 1 / 60

/** A brick in the top-left corner, out of every test's path: keeps the board from clearing. */
function sentinel() {
  return brick(0, 70, { w: 10 })
}

/** A run past its serve, with one sentinel brick and no planet, portals, boss, or drops. */
function game(seed = 1, level = 1) {
  const g = createGame({ W, H, bandBottom: 0, rng: mulberry32(seed) })
  startRun(g)
  g.level = level
  g.bricks = [sentinel()]
  g.planet = null
  g.portals = null
  g.boss = null
  g.hazards = []
  g.pendingBlasts = []
  g.drops = []
  g.events.length = 0
  return g
}

function brick(x, y, opts = {}) {
  return {
    row: 0, col: 0, baseX: x, x, y, w: 40, h: 14,
    hp: 1, maxHp: 1, kind: 'crystal', points: 10, amp: 0, phase: 0, flash: 0, color: '#ff2fa0',
    ...opts,
  }
}

function ball(x, y, vx, vy, speed = Math.hypot(vx, vy), extra = {}) {
  return { x, y, vx, vy, speed, stuck: false, trail: [], ...extra }
}

function run(g, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) stepGame(g, DT, input)
}

function drain(g) {
  const ev = g.events.slice()
  g.events.length = 0
  return ev
}

/** Advance a game cleanly to level `target` by clearing boards. */
function advanceToLevel(g, target) {
  while (g.level < target) {
    g.boss = null
    g.bricks = []
    g.pendingBlasts = []
    stepGame(g, DT, {})
  }
  drain(g)
}

describe('speed', () => {
  it('starts faster than the old game and rises with each level', () => {
    assert.equal(ballSpeed(1), BASE_SPEED)
    assert.ok(BASE_SPEED > 380)
    assert.ok(ballSpeed(2) > ballSpeed(1))
  })

  it('caps at MAX_SPEED', () => {
    assert.equal(ballSpeed(99), MAX_SPEED)
  })
})

describe('no tunnelling at top speed', () => {
  it('a ball at MAX_SPEED breaks a brick it would otherwise pass through in one frame', () => {
    const g = game()
    const target = brick(180, 300)
    g.bricks.push(target)
    g.balls = [ball(200, 240, 0, MAX_SPEED)]
    stepGame(g, 0.05, {})
    assert.ok(!g.bricks.includes(target), 'the brick is gone after one frame')
    assert.ok(drain(g).some(e => e.type === 'break'))
  })

  it('a ball at MAX_SPEED bounces off the paddle instead of falling through it', () => {
    const g = game()
    const p = g.paddle
    g.balls = [ball(p.x, p.y - 40, 0, MAX_SPEED)]
    stepGame(g, 0.05, {})
    assert.equal(g.lives, LIVES)
    assert.equal(g.balls.length, 1)
    assert.ok(g.balls[0].vy < 0, 'the ball goes back up')
    assert.ok(drain(g).some(e => e.type === 'paddle'))
  })
})

describe('the ball and the field', () => {
  it('losing the last ball costs a life and serves a new one', () => {
    const g = game()
    g.balls = [ball(200, H + 10, 0, 100)]
    stepGame(g, DT, {})
    assert.equal(g.lives, LIVES - 1)
    assert.equal(g.balls.length, 1)
    assert.ok(g.balls[0].stuck)
    assert.ok(drain(g).some(e => e.type === 'lost'))
  })

  it('the last life ends the run, and the death event comes 0.9 s later', () => {
    const g = game()
    g.lives = 1
    g.balls = [ball(200, H + 10, 0, 100)]
    stepGame(g, DT, {})
    assert.equal(g.over, true)
    assert.ok(drain(g).some(e => e.type === 'gameover'))
    let death = false
    for (let t = 0; t < 1.2 && !death; t += DT) {
      stepGame(g, DT, {})
      death = drain(g).some(e => e.type === 'death')
    }
    assert.ok(death)
  })

  it('the Escape hold ends a run at once, with the same game over', () => {
    const g = game()
    quitRun(g)
    assert.equal(g.over, true)
    assert.equal(g.lives, 0)
    assert.ok(drain(g).some(e => e.type === 'gameover'))
  })

  it('a shield line bounces one ball once, then goes', () => {
    const g = game()
    g.shield = true
    const shieldY = g.paddle.y + g.paddle.h + 10
    g.balls = [ball(50, shieldY - 20, 0, 400)]
    run(g, 0.2)
    assert.equal(g.shield, false)
    assert.ok(drain(g).some(e => e.type === 'shield'))
    assert.equal(g.lives, LIVES)
  })
})

describe('the planet', () => {
  it('bends the ball and keeps its speed', () => {
    const g = game(1, 4)
    g.planet = { fx: 0.5, x: W / 2 + 90, y: 330, r: 30 }
    g.balls = [ball(W / 2, 260, 0, 500, 500)]
    run(g, 0.5)
    const b = g.balls[0]
    assert.ok(Math.abs(b.vx) > 1, 'the ball is pulled sideways')
    assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 500) < 1e-6, 'speed holds')
  })

  it('a ball far from the planet flies straight', () => {
    const g = game(1, 4)
    g.planet = { fx: 0.5, x: W / 2 + 90, y: 330, r: 30 }
    g.balls = [ball(40, 260, 0, 500, 500)]
    run(g, 0.2)
    assert.equal(g.balls[0].vx, 0)
  })

  it('appears only on even levels from 4', () => {
    assert.equal(boardSpec(3).planet, false)
    assert.equal(boardSpec(4).planet, true)
    assert.equal(boardSpec(5).planet, false)
    assert.equal(boardSpec(6).planet, true)
  })

  it('close orbital pass awards a gravity slingshot bonus and charges the ball', () => {
    const g = game(1, 4)
    g.planet = { fx: 0.5, x: 200, y: 340, r: 30 }
    g.balls = [ball(165, 340, 0, -500, 500)]
    stepGame(g, DT, {})
    const ev = drain(g)
    assert.ok(ev.some(e => e.type === 'slingshot'))
    assert.ok(g.score > 0)
    assert.ok((g.balls[0].charged ?? 0) > 0)
    assert.ok(g.fever > 0)
  })
})

describe('pulse bricks', () => {
  it('a closed pulse brick bounces the ball without taking damage', () => {
    const g = game(1, 3)
    const b = brick(180, 300, { kind: 'pulse', phase: 1.5, color: '#2ff3ff' })
    g.bricks.push(b)
    g.balls = [ball(200, 240, 0, 500, 500)]
    assert.equal(isOpen(b, g.t), false)
    run(g, 0.4)
    assert.ok(g.bricks.includes(b))
    assert.equal(b.hp, 1)
    assert.ok(drain(g).some(e => e.type === 'solid'))
  })

  it('an open pulse brick breaks like any other', () => {
    const g = game(1, 3)
    const b = brick(180, 300, { kind: 'pulse', phase: 0, color: '#2ff3ff' })
    g.bricks.push(b)
    g.balls = [ball(200, 240, 0, 500, 500)]
    assert.equal(isOpen(b, g.t), true)
    run(g, 0.4)
    assert.ok(!g.bricks.includes(b))
    assert.ok(drain(g).some(e => e.type === 'break'))
  })

  it('open and shut in turn, half a period each', () => {
    const b = { phase: 0 }
    assert.equal(isOpen(b, 0), true)
    assert.equal(isOpen(b, PULSE_PERIOD / 2 + 0.01), false)
  })
})

describe('power-ups', () => {
  it('a capsule caught on the paddle applies its power', () => {
    const g = game()
    g.drops = [{ x: g.paddle.x, y: g.paddle.y, power: 'expand' }]
    stepGame(g, DT, {})
    assert.ok(g.timers.expand > 0)
    assert.ok(drain(g).some(e => e.type === 'powerup' && e.power === 'expand'))
  })

  it('EXPAND widens the paddle, and it returns when the timer runs out', () => {
    const g = game()
    const base = g.paddle.baseW
    applyPower(g, 'expand', 0, 0)
    stepGame(g, DT, {})
    assert.equal(g.paddle.w, base * EXPAND_SCALE)
    run(g, 13)
    assert.equal(g.paddle.w, base)
  })

  it('MULTI adds balls, up to the cap (including when all balls are stuck)', () => {
    const g = game()
    g.balls = [ball(200, 400, 0, 500, 500)]
    for (let i = 0; i < 6; i++) applyPower(g, 'multi', 200, 400)
    assert.ok(g.balls.length > 1)
    assert.ok(g.balls.length <= MAX_BALLS)

    // Stuck-ball branch also respects MAX_BALLS.
    const g2 = game()
    for (let i = 0; i < 10; i++) applyPower(g2, 'multi', 200, 400)
    assert.equal(g2.balls.length, MAX_BALLS)
  })

  it('wall bounces and prism/multi splits enforce a minimum vertical slope (no horizontal soft-lock)', () => {
    const g = game()
    // Nearly horizontal ball hitting the right wall gets vertical slope enforced.
    g.balls = [ball(W - BALL_R - 2, 400, 520, 1, 520)]
    stepGame(g, DT, {})
    assert.ok(g.balls[0].vx < 0)
    assert.ok(Math.abs(g.balls[0].vy) >= 520 * 0.179, `wall bounce vy=${g.balls[0].vy}`)

    // Multi-ball split from a nearly horizontal ball also enforces minimum vertical slope on children.
    const g2 = game()
    g2.balls = [ball(200, 400, 520, 0, 520)]
    applyPower(g2, 'multi', 200, 400)
    for (const b of g2.balls.slice(1)) {
      assert.ok(Math.abs(b.vy) >= b.speed * 0.179, `multi child vy=${b.vy}`)
    }

    // Prism split from a nearly horizontal ball also enforces minimum vertical slope.
    const g3 = game()
    const prism = brick(220, 390, { kind: 'prism' })
    g3.bricks.push(prism)
    g3.balls = [ball(200, 397, 520, 0, 520)]
    stepGame(g3, 0.05, {})
    assert.equal(g3.balls.length, 2)
    for (const b of g3.balls) {
      assert.ok(Math.abs(b.vy) >= b.speed * 0.179, `prism ball vy=${b.vy}`)
    }
  })

  it('LASER fires bolts that break a brick above the paddle', () => {
    const g = game()
    // The left bolt leaves at paddle.x - 0.35 w; this brick sits under the right one.
    const target = brick(g.paddle.x + g.paddle.w * 0.35 - 20, 300)
    g.bricks.push(target)
    applyPower(g, 'laser', 0, 0)
    run(g, 2)
    assert.ok(!g.bricks.includes(target))
    assert.ok(drain(g).some(e => e.type === 'laser'))
  })

  it('a capsule is one of the POWER_TYPES and weights sum to 100', () => {
    const rng = mulberry32(5)
    for (let i = 0; i < 200; i++) assert.ok(POWER_TYPES.includes(pickPower(rng)))
    const sum = Object.values(POWER_WEIGHTS).reduce((a, b) => a + b, 0)
    assert.equal(sum, 100)
  })
})

describe('levels and odyssey sectors', () => {
  it('clearing the board starts the next level, with the banner', () => {
    const g = game()
    g.bricks = []
    stepGame(g, DT, {})
    assert.equal(g.level, 2)
    assert.ok(g.banner > 0)
    assert.ok(g.bricks.length > 0)
    assert.ok(drain(g).some(e => e.type === 'levelclear' && e.level === 2))
  })

  it('the same seed gives the same boards', () => {
    const a = createGame({ W, H, rng: mulberry32(9) })
    const b = createGame({ W, H, rng: mulberry32(9) })
    a.level = b.level = 5
    startRun(a)
    startRun(b)
    const shape = g => g.bricks.map(x => [x.row, x.col, x.kind, x.hp, x.amp > 0])
    assert.deepEqual(shape(a), shape(b))
  })

  it('rows grow to nine and the layouts cycle through five patterns', () => {
    assert.equal(boardSpec(1).rows, 5)
    assert.equal(boardSpec(20).rows, 9)
    const patterns = new Set([1, 2, 3, 4, 5].map(n => boardSpec(n).pattern))
    assert.equal(patterns.size, 5)
  })

  it('from level 2 every third row drifts', () => {
    assert.equal(isDriftRow(1, 2), false)
    assert.equal(isDriftRow(2, 2), true)
    assert.equal(isDriftRow(2, 1), false)
  })

  it('cycles five named Odyssey sectors across loops with portals on Sector 3 and boss on Sector 5', () => {
    assert.equal(SECTORS.length, 5)
    assert.equal(sectorFor(1).id, 'sunset')
    assert.equal(sectorFor(1).loop, 1)
    assert.equal(sectorFor(3).id, 'nebula')
    assert.equal(sectorFor(5).id, 'monolith')
    assert.equal(sectorFor(6).id, 'sunset')
    assert.equal(sectorFor(6).loop, 2)
    assert.equal(boardSpec(3).portals, true)
    assert.equal(boardSpec(4).portals, false)
    assert.equal(boardSpec(5).boss, true)
    assert.equal(boardSpec(4).boss, false)
  })
})

describe('brick archetypes and chain reactions', () => {
  it('NOVA brick detonates neighboring bricks and chains into another NOVA after CHAIN_DELAY', () => {
    const g = game()
    const nova1 = brick(140, 300, { kind: 'nova', col: 1 })
    const nova2 = brick(190, 300, { kind: 'nova', col: 2 })
    const farNeighbor = brick(240, 300, { kind: 'crystal', col: 3 })
    const untouched = brick(340, 300, { kind: 'crystal', col: 5 })
    g.bricks.push(nova1, nova2, farNeighbor, untouched)
    g.balls = [ball(160, 260, 0, 500, 500)]
    // Direct hit destroys nova1 and immediately blasts nova2, queueing nova2's chained blast.
    run(g, 0.1)
    assert.ok(!g.bricks.includes(nova1))
    assert.ok(!g.bricks.includes(nova2))
    assert.ok(g.pendingBlasts.length >= 1, 'chained nova blast queued')
    // Advancing past CHAIN_DELAY fires the domino chain into farNeighbor!
    run(g, CHAIN_DELAY + 0.05)
    assert.ok(!g.bricks.includes(farNeighbor), 'chained blast destroyed farNeighbor')
    assert.ok(g.bricks.includes(untouched), 'distant brick untouched')
    const novas = drain(g).filter(e => e.type === 'nova')
    assert.ok(novas.length >= 2)
    assert.ok(novas.some(e => e.chain >= 1))
  })

  it('VOLT brick zaps every brick on its row without touching other rows', () => {
    const g = game()
    const zapper = brick(100, 300, { row: 2, col: 1, kind: 'volt' })
    const sameRowA = brick(220, 300, { row: 2, col: 4, kind: 'crystal' })
    const sameRowB = brick(300, 300, { row: 2, col: 6, kind: 'stone', hp: 2, maxHp: 2 })
    const otherRow = brick(220, 340, { row: 3, col: 4, kind: 'crystal' })
    g.bricks.push(zapper, sameRowA, sameRowB, otherRow)
    g.balls = [ball(120, 260, 0, 500, 500)]
    run(g, 0.12)
    assert.ok(!g.bricks.includes(zapper))
    assert.ok(!g.bricks.includes(sameRowA))
    assert.equal(sameRowB.hp, 1, 'stone on same row took 1 damage from volt arc')
    assert.ok(g.bricks.includes(otherRow), 'brick on other row untouched')
    assert.ok(drain(g).some(e => e.type === 'volt' && e.row === 2))
  })

  it('PRISM brick refracts the hitting ball into a twin (or charges when at MAX_BALLS)', () => {
    const g = game()
    const prism = brick(180, 300, { kind: 'prism' })
    g.bricks.push(prism)
    g.balls = [ball(200, 260, 0, 500, 500)]
    run(g, 0.12)
    assert.ok(!g.bricks.includes(prism))
    assert.equal(g.balls.length, 2)
    assert.ok(drain(g).some(e => e.type === 'prism' && e.split === true))

    // At MAX_BALLS, breaking a prism charges the hitting ball instead of exceeding the cap.
    const g2 = game()
    const prism2 = brick(180, 300, { kind: 'prism' })
    g2.bricks.push(prism2)
    g2.balls = [ball(200, 260, 0, 500, 500)]
    while (g2.balls.length < MAX_BALLS) g2.balls.push(ball(50, 500, 0, -300, 300))
    run(g2, 0.12)
    assert.equal(g2.balls.length, MAX_BALLS)
    assert.ok(g2.balls.some(b => (b.charged ?? 0) > 0))
  })

  it('VAULT brick always drops a power-up capsule when broken', () => {
    const g = game()
    const vault = brick(180, 300, { kind: 'vault', hp: 1, maxHp: 2, points: 90 })
    g.bricks.push(vault)
    g.balls = [ball(200, 260, 0, 500, 500)]
    run(g, 0.12)
    assert.ok(!g.bricks.includes(vault))
    assert.equal(g.drops.length, 1, 'vault guaranteed a capsule drop')
  })
})

describe('paddle spin, catch-aim, plasma, and kinetic pulse parry', () => {
  it('moving paddle imparts spin that curves the ball in flight while preserving speed', () => {
    const g = game()
    // Move paddle briskly right using keyboard input so paddle.vx climbs.
    stepGame(g, DT, { right: true })
    stepGame(g, DT, { right: true })
    stepGame(g, DT, { right: true })
    assert.ok(g.paddle.vx > 500)
    // Drop ball straight down onto the center of the moving paddle.
    g.balls = [ball(g.paddle.x, g.paddle.y - 12, 0, 520, 520)]
    stepGame(g, DT, { right: true })
    const b = g.balls[0]
    assert.ok(Math.abs(b.spin ?? 0) >= 0.45, `expected strong spin, got ${b.spin}`)
    assert.ok(drain(g).some(e => e.type === 'spin'))
    const vxAfterBounce = b.vx
    const speedAfterBounce = b.speed
    run(g, 0.25)
    assert.notEqual(b.vx, vxAfterBounce, 'Magnus spin curved horizontal velocity')
    assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - speedAfterBounce) < 1e-5, 'curve preserves speed')
  })

  it('mouse or touch flick via setPaddleX also imparts strong curve spin', () => {
    const g = game()
    const p = g.paddle
    g.balls = [ball(p.x + 18, p.y - 8, 0, 520, 520)]
    setPaddleX(g, p.x + 18)
    stepGame(g, DT, {})
    assert.ok((g.balls[0].spin ?? 0) >= 0.45, 'mouse/touch flick imparted positive spin')
  })

  it('Kinetic Pulse parries an incoming ball into a supercharged Plasma shot with bonus combo and fever', () => {
    const g = game()
    const p = g.paddle
    g.balls = [ball(p.x, p.y - 16, 0, 520, 520)]
    const fired = triggerAction(g)
    assert.equal(fired, true)
    const ev = drain(g)
    assert.ok(ev.some(e => e.type === 'pulse'))
    assert.ok(ev.some(e => e.type === 'parry' && e.kind === 'ball'))
    assert.ok(g.balls[0].vy < 0, 'ball launched upward')
    assert.ok((g.balls[0].charged ?? 0) > 1.5, 'parried ball is supercharged')
    assert.ok(g.combo >= 2)
    assert.ok(g.fever >= 18)
  })

  it('MAG-CATCH sticks the ball, preserves combo, aims and launches, and auto-releases after max hold', () => {
    const g = game()
    g.combo = 5
    applyPower(g, 'catch', 0, 0)
    const p = g.paddle
    g.balls = [ball(p.x + 15, p.y - 12, 0, 500, 500)]
    stepGame(g, DT * 2, {})
    assert.equal(g.balls[0].stuck, true)
    assert.equal(g.balls[0].caught, true)
    assert.equal(g.combo, 5, 'Mag-Catch preserves combo')
    assert.ok(drain(g).some(e => e.type === 'catch'))

    // Launch via triggerAction releases along aimAngle.
    triggerAction(g)
    assert.equal(g.balls[0].stuck, false)
    assert.ok(g.balls[0].vy < 0)

    // Auto-release after CATCH_MAX_HOLD if player never taps.
    g.balls = [ball(p.x, p.y - 12, 0, 500, 500)]
    stepGame(g, DT * 2, {})
    assert.equal(g.balls[0].stuck, true)
    run(g, CATCH_MAX_HOLD + 0.1)
    assert.equal(g.balls[0].stuck, false, 'caught ball auto-released')
  })

  it('PLASMA ORB pierces 1-HP crystals without bouncing and deals 2 damage to stone', () => {
    const g = game()
    applyPower(g, 'plasma', 0, 0)
    const c1 = brick(180, 300, { kind: 'crystal' })
    const c2 = brick(180, 322, { kind: 'crystal' })
    const stone = brick(180, 344, { kind: 'stone', hp: 3, maxHp: 3 })
    g.bricks.push(c1, c2, stone)
    g.balls = [ball(200, 260, 0, 520, 520)]
    run(g, 0.22)
    assert.ok(!g.bricks.includes(c1), 'pierced first crystal')
    assert.ok(!g.bricks.includes(c2), 'pierced second crystal without bouncing')
    assert.equal(stone.hp, 1, 'dealt 2 damage to 3-HP stone')
    assert.ok(g.balls[0].vy < 0, 'bounced off surviving stone')
  })
})

describe('power synergies', () => {
  it('EXPAND + LASER forms TWIN BEAM: fires 3 heavy bolts that pierce 1-HP bricks', () => {
    const g = game()
    const front = brick(g.paddle.x - 20, 360, { kind: 'crystal' })
    const back = brick(g.paddle.x - 20, 320, { kind: 'crystal' })
    g.bricks.push(front, back)
    applyPower(g, 'expand', 0, 0)
    applyPower(g, 'laser', 0, 0)
    assert.ok(activeSynergies(g).includes('twinbeam'))
    assert.ok(drain(g).some(e => e.type === 'synergy' && e.id === 'twinbeam'))
    stepGame(g, DT, {})
    assert.equal(g.bolts.length, 3, 'triple railgun salvo')
    assert.ok(g.bolts.every(b => b.heavy && b.damage === 2))
    run(g, 0.8)
    assert.ok(!g.bricks.includes(front))
    assert.ok(!g.bricks.includes(back), 'center heavy bolt pierced front crystal into back crystal')
  })

  it('WARP + CATCH forms CHRONO AIM: caught balls release supercharged', () => {
    const g = game()
    applyPower(g, 'warp', 0, 0)
    applyPower(g, 'catch', 0, 0)
    assert.ok(activeSynergies(g).includes('chrono'))
    g.balls = [ball(g.paddle.x, g.paddle.y - 12, 0, 500, 500)]
    stepGame(g, DT * 2, {})
    assert.equal(g.balls[0].caught, true)
    launchBalls(g)
    assert.ok((g.balls[0].charged ?? 0) > 2, 'chrono shot is supercharged')
  })

  it('PLASMA + MULTI forms SOLAR STORM: brick hits splash damage to an adjacent brick', () => {
    const g = game()
    const direct = brick(180, 300, { kind: 'crystal' })
    const neighbor = brick(225, 300, { kind: 'crystal' })
    g.bricks.push(direct, neighbor)
    g.balls = [ball(200, 260, 0, 520, 520), ball(60, 500, 0, -300, 300)]
    applyPower(g, 'plasma', 0, 0)
    assert.ok(activeSynergies(g).includes('solar'))
    run(g, 0.12)
    assert.ok(!g.bricks.includes(direct))
    assert.ok(!g.bricks.includes(neighbor), 'solar storm splashed damage to neighbor')
  })

  it('SHIELD + LASER forms AEGIS TURRET: shield bounce fires a 3-bolt salvo and pays +250', () => {
    const g = game()
    applyPower(g, 'shield', 0, 0)
    applyPower(g, 'laser', 0, 0)
    g.laserCd = 99 // silence regular laser so we isolate the shield salvo
    assert.ok(activeSynergies(g).includes('aegis'))
    const shieldY = g.paddle.y + g.paddle.h + 10
    g.balls = [ball(50, shieldY - 12, 0, 450, 450)]
    run(g, 0.1)
    assert.equal(g.shield, false)
    assert.ok(g.score >= 250)
    assert.equal(g.bolts.length, 3)
    assert.ok(drain(g).some(e => e.type === 'shield' && e.aegis === true))
  })
})

describe('warp portals', () => {
  it('teleports a ball from portal A to portal B with speed boost, combo, and cooldown', () => {
    const g = game(1, 3)
    g.portals = [
      { fx: 0.2, fy: 0.5, x: 80, y: 400, r: 17, color: '#2ff3ff' },
      { fx: 0.8, fy: 0.5, x: 320, y: 400, r: 17, color: '#ff2fa0' },
    ]
    g.balls = [ball(80, 422, 0, -500, 500)]
    stepGame(g, DT, {})
    const b = g.balls[0]
    assert.ok(b.x > 280, `ball warped near portal B, x=${b.x}`)
    assert.ok(b.speed > 500, 'warp slingshot boosted speed')
    assert.ok((b.warpCd ?? 0) > 0.3, 'cooldown prevents immediate ping-pong')
    assert.equal(g.combo, 1)
    assert.ok(drain(g).some(e => e.type === 'warp'))
  })
})

describe('combo fever multiplier', () => {
  it('climbs through multiplier tiers and doubles during Fever up to x8', () => {
    assert.equal(comboMultiplier(1, false), 1)
    assert.equal(comboMultiplier(3, false), 2)
    assert.equal(comboMultiplier(6, false), 3)
    assert.equal(comboMultiplier(10, false), 4)
    assert.equal(comboMultiplier(15, false), 6)
    assert.equal(comboMultiplier(10, true), 8)
    assert.equal(comboMultiplier(15, true), 8)
  })

  it('fills gauge on breaks, ignites Odyssey Fever, tracks maxCombo, and expires cleanly', () => {
    const g = game()
    // Stack 12 crystals vertically for a plasma ball to slice through in one streak.
    applyPower(g, 'plasma', 0, 0)
    for (let i = 0; i < 12; i++) {
      g.bricks.push(brick(180, 120 + i * 18, { kind: 'crystal', row: i }))
    }
    g.balls = [ball(200, 360, 0, -600, 600)]
    run(g, 0.5)
    assert.ok(g.maxCombo >= 10)
    assert.ok(g.feverTimer > 0, 'Odyssey Fever ignited')
    assert.ok(drain(g).some(e => e.type === 'fever' && e.active === true))
    run(g, FEVER_DURATION + 0.2)
    assert.equal(g.feverTimer, 0)
    assert.equal(g.fever, 0)
    assert.ok(drain(g).some(e => e.type === 'fever' && e.active === false))
  })
})

describe('solar monolith boss anomaly', () => {
  it('spawns on level 5 with wing shields and does not clear level when only guard bricks die', () => {
    const g = createGame({ W, H, rng: mulberry32(7) })
    startRun(g)
    advanceToLevel(g, 5)
    assert.equal(g.level, 5)
    assert.ok(g.boss !== null, 'boss spawned on level 5')
    assert.ok(g.boss.hp >= 18)
    assert.ok(g.boss.shieldLeft > 0 && g.boss.shieldRight > 0)
    // Clearing guard bricks alone leaves the boss stage active.
    g.bricks = []
    stepGame(g, DT, {})
    assert.equal(g.level, 5)
    assert.ok(g.boss !== null)
  })

  it('wing shields absorb flank hits, center hits damage core, and counter-parried hazards deal 3 damage', () => {
    const g = createGame({ W, H, rng: mulberry32(7) })
    startRun(g)
    advanceToLevel(g, 5)
    g.bricks = [sentinel()]
    const bs = g.boss
    bs.vx = 0
    bs.x = 200
    const startHp = bs.hp
    const startWing = bs.shieldLeft

    // Flank hit damages left wing shield without reducing core HP.
    g.balls = [ball(bs.x - bs.w * 0.42, bs.y + bs.h / 2 + 12, 0, -500, 500)]
    run(g, 0.08)
    assert.equal(bs.shieldLeft, startWing - 1)
    assert.equal(bs.hp, startHp)

    // Center hit damages core HP directly.
    g.balls = [ball(bs.x, bs.y + bs.h / 2 + 12, 0, -500, 500)]
    run(g, 0.08)
    assert.equal(bs.hp, startHp - 1)

    // Deflecting a hazard orb via Kinetic Pulse slams it back into the boss for 3 damage!
    g.balls = [ball(50, 500, 0, -200, 200)] // keep a live ball in play
    g.pulseCd = 0
    g.hazards = [{ x: g.paddle.x, y: g.paddle.y - 14, vx: 0, vy: 250, r: 6, deflected: false }]
    triggerAction(g)
    assert.equal(g.hazards[0].deflected, true)
    assert.ok(g.hazards[0].vy < 0)
    // Position boss directly above the deflected counter-orb.
    bs.x = g.hazards[0].x
    g.hazards[0].vx = 0
    const hpBeforeCounter = bs.hp
    run(g, 1.5)
    assert.equal(bs.hp, hpBeforeCounter - 3, 'counter-parried hazard dealt 3 core damage')
  })

  it('undeflected boss hazard jolts paddle (or breaks shield) without unfair instant death', () => {
    const g = game(1, 5)
    g.combo = 4
    g.balls = [ball(50, 400, 0, -300, 300)]
    g.hazards = [{ x: g.paddle.x, y: g.paddle.y - 4, vx: 0, vy: 260, r: 6, deflected: false }]
    stepGame(g, DT * 2, {})
    assert.equal(g.lives, LIVES, 'jolt does not cost a life')
    assert.ok(g.joltTimer > 0)
    assert.equal(g.combo, 0)
    assert.ok(drain(g).some(e => e.type === 'jolt'))
  })

  it('defeating the Solar Monolith awards bonus + extra life, shatters minions, and enters Loop 2', () => {
    const g = createGame({ W, H, rng: mulberry32(7) })
    startRun(g)
    advanceToLevel(g, 5)
    const bs = g.boss
    bs.vx = 0
    bs.x = 200
    bs.hp = 1
    const livesBefore = g.lives
    g.balls = [ball(bs.x, bs.y + bs.h / 2 + 10, 0, -520, 520)]
    run(g, 0.12)
    const ev = drain(g)
    assert.ok(ev.some(e => e.type === 'bossdefeat' && e.bonus === 2000))
    assert.ok(ev.some(e => e.type === 'levelclear' && e.level === 6))
    assert.equal(g.level, 6)
    assert.equal(sectorFor(g.level).loop, 2)
    assert.equal(g.boss, null)
    assert.equal(g.lives, Math.min(MAX_LIVES, livesBefore + 1))
    assert.ok(g.score >= 2000)
  })

  it('patrolling boss sweeping sideways onto a ball separates cleanly and deals at most 1 hit', () => {
    const g = createGame({ W, H, rng: mulberry32(7) })
    startRun(g)
    advanceToLevel(g, 5)
    g.bricks = [sentinel()]
    const bs = g.boss
    bs.x = 180
    bs.vx = 180 // patrolling rightward into the ball
    bs.shieldRight = 0 // expose core so we can verify exact hit count
    const startHp = bs.hp
    // Place ball right inside the boss's oncoming right flank sweep path.
    g.balls = [ball(bs.x + bs.w / 2 + 1, bs.y, -40, 400, 402)]
    stepGame(g, 0.05, {})
    const b = g.balls[0]
    assert.equal(bs.hp, startHp - 1, `expected exactly 1 hit on sweep, took ${startHp - bs.hp}`)
    const outsideX = b.x >= bs.x + bs.w / 2 + BALL_R - 0.1 || b.x <= bs.x - bs.w / 2 - BALL_R + 0.1
    const outsideY = b.y >= bs.y + bs.h / 2 + BALL_R - 0.1 || b.y <= bs.y - bs.h / 2 - BALL_R + 0.1
    assert.ok(outsideX || outsideY, 'ball cleanly separated outside boss AABB')
  })

  it('defeating the boss via deflected hazard while other hazards exist clears cleanly without crashing', () => {
    const g = createGame({ W, H, rng: mulberry32(7) })
    startRun(g)
    advanceToLevel(g, 5)
    const bs = g.boss
    bs.vx = 0
    bs.x = 200
    bs.hp = 2
    g.balls = [ball(50, 500, 0, -200, 200)]
    // Two hazards in flight: index 0 is descending, index 1 is deflected directly into the boss core.
    g.hazards = [
      { x: 100, y: 300, vx: 0, vy: 240, r: 6, deflected: false },
      { x: bs.x, y: bs.y + bs.h / 2 + 2, vx: 0, vy: -680, r: 6, deflected: true },
    ]
    stepGame(g, DT, {})
    assert.equal(g.boss, null)
    assert.equal(g.hazards.length, 0)
    assert.equal(g.level, 6)
  })
})

describe('the drifting field', () => {
  it('drift keeps every brick inside the field for a long run', () => {
    const g = game(3)
    g.bricks = []
    stepGame(g, DT, {}) // an empty board clears: level 2 comes with the drifting rows
    assert.equal(g.level, 2)
    assert.ok(g.bricks.some(b => b.amp > 0), 'level 2 has drifting bricks')
    for (let t = 0; t < 30; t += DT) {
      stepGame(g, DT, {})
      for (const b of g.bricks) {
        assert.ok(b.x >= 0 && b.x + b.w <= W, `brick at ${b.x} leaves the field`)
      }
    }
  })
})

describe('layout', () => {
  it('a narrow window keeps the grid inside the field', () => {
    const g = game(2)
    resize(g, 320, 640, 0)
    const geo = geometry(320, 640, colsFor(320))
    assert.ok(geo.bw > 0)
    for (const b of g.bricks) assert.ok(b.x + b.w <= 320)
    assert.equal(g.paddle.y, paddleY(640, 0))
  })

  it('375x667 mobile with safe-bottom keeps bricks, portals, boss, paddle, and shield clear', () => {
    const g = createGame({ W: 375, H: 667, bandBottom: 48, rng: mulberry32(11) })
    startRun(g)
    // Check Sector 3 (portals) and Sector 5 (boss) at 375x667 with 48px safe-bottom.
    advanceToLevel(g, 3)
    assert.ok(g.portals !== null)
    for (const pt of g.portals) {
      assert.ok(pt.x - pt.r >= 0 && pt.x + pt.r <= 375)
      assert.ok(pt.y < g.paddle.y - 40)
    }
    advanceToLevel(g, 5)
    assert.ok(g.boss !== null)
    assert.ok(g.boss.x - g.boss.w / 2 >= 0 && g.boss.x + g.boss.w / 2 <= 375)
    for (const b of g.bricks) {
      assert.ok(b.x >= 0 && b.x + b.w <= 375)
      assert.ok(b.y > g.boss.y + g.boss.h / 2 + 28, 'guard bricks leave room for boss HP bar & label')
    }
    const shieldY = g.paddle.y + g.paddle.h + 10
    assert.ok(shieldY < 667 - 48, 'paddle and shield stay above safe-bottom band')

    // Level 8 (Loop 2 Sector 3): portals and planet both spawn cleanly without overlapping at 375px.
    advanceToLevel(g, 8)
    assert.ok(g.portals !== null && g.planet !== null)
    assert.equal(g.planet.fx, 0.5)
    for (const pt of g.portals) {
      const dist = Math.hypot(pt.x - g.planet.x, pt.y - g.planet.y)
      assert.ok(dist > pt.r + g.planet.r + 12, `portal and planet stay well separated (${dist.toFixed(1)}px)`)
    }
  })

  it('a served ball follows the paddle', () => {
    const g = game(2)
    g.balls = [{ x: 0, y: 0, vx: 0, vy: 0, speed: 500, stuck: true, trail: [] }]
    setPaddleX(g, 123)
    stepGame(g, DT, {})
    assert.equal(g.balls[0].x, 123)
  })
})

describe('attract mode and autopilot', () => {
  it('attract mode serves its own ball and never costs a life', () => {
    const g = createGame({ W, H, rng: mulberry32(4) })
    assert.equal(g.demo, true)
    run(g, 3)
    assert.equal(g.lives, LIVES)
    assert.equal(g.over, false)
    assert.equal(g.score, 0)
  })

  it('the autopilot aims under the lowest falling ball', () => {
    const g = game()
    g.balls = [ball(100, 200, 50, 300, 300), ball(300, 500, -20, 300, 300)]
    assert.ok(Math.abs(autopilotX(g) - (300 - 20 * 0.12)) < 1e-9)
  })

  it('the autopilot plays a real run to level 2 without losing its last life', () => {
    const g = createGame({ W, H, rng: mulberry32(3) })
    startRun(g)
    let t = 0
    while (g.level < 2 && t < 240 && !g.over) {
      setPaddleX(g, autopilotX(g))
      if (g.balls.some(b => b.stuck)) launchBalls(g)
      stepGame(g, DT, {})
      t += DT
    }
    assert.ok(g.level >= 2, `reached level ${g.level} in ${t.toFixed(1)} s`)
  })
})
