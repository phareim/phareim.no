// Neon Shrine's expanded hero combat patterns:
// Heavy Cleave (delayed 3rd hit + shockwave), Parry Riposte (after THE NO refusal or SLIP edge),
// Lance Thrust (roll from full charge), Super Whirl (extended 2-turn spin), Echo Resonance,
// and Side-View Rising Uppercut (Up + A midair hang boost).
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, rollPress: false, jumpPress: false, jumpHeld: false, cycle: false, autoFace: false, ...o })

function arena(foes = { z: { ent: { t: 'enemy', kind: 'sentry', dir: 'left' } } }, extra = {}) {
  const rows = [
    '##############',
    '#............#',
    '#............#',
    '#............#',
    '#...@..z.....#',
    '#............#',
    '#............#',
    '#............#',
    '##############',
  ]
  const def = { id: 'arena', name: 'ARENA', kind: 'interior', track: 'indoor', rows, marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'right' } }, ...foes }, ...extra }
  const W = { maps: { arena: def }, start: { map: 'arena', entry: 'start' } }
  const s = Z.createGame(W, { seed: 7 })
  s.mode = 'play'
  s.dialog = null
  s.inv.sword = true
  s.hero.dir = 'right'
  s.hero.aim = 0
  s.hero.maxHp = s.hero.hp = 20
  const ev = []
  const go = (i = inp(), n = 1) => { for (let k = 0; k < n; k++) ev.push(...Z.stepGame(W, s, 1 / 60, i)) }
  return { W, s, ev, go }
}

describe('Hero expanded combat patterns', () => {
  it('Heavy Cleave triggers on delayed 3rd swing and emits a shockwave event', () => {
    const r = arena({ z: { ent: { t: 'enemy', kind: 'blob' } } })
    const foe = r.s.map.enemies[0]
    foe.hp = 40
    foe.x = r.s.hero.x + 1.3
    foe.y = r.s.hero.y
    // Step into combo state after Hit 2 (`n: 1`) with combo.t inside the delayed cleave sweet-spot (<= CLEAVE_WINDOW).
    r.s.hero.combo = { n: 1, t: 0.08 }
    r.go(inp({ aPress: true, a: true }))
    assert.equal(r.s.hero.swing?.cleave, true, 'delayed 3rd hit becomes a heavy cleave')
    assert.ok(r.ev.some(e => e.type === 'swing' && e.cleave), 'swing event tagged with cleave')
    // Step through windup and active swing to release the shockwave ring.
    r.go(inp(), 25)
    assert.ok(r.ev.some(e => e.type === 'cleaveRing'), 'cleave shockwave emitted')
    assert.ok(foe.hp < 40, 'cleave damages the foe')
  })

  it('Parry Riposte triggers after THE NO refusal or during SLIP edge', () => {
    // Case 1: after THE NO refusal (`riposteT > 0`)
    const r1 = arena({ z: { ent: { t: 'enemy', kind: 'blob' } } })
    const f1 = r1.s.map.enemies[0]
    f1.hp = 30
    f1.x = r1.s.hero.x + 1.15
    f1.y = r1.s.hero.y
    r1.s.hero.riposteT = 0.35
    r1.go(inp({ aPress: true, a: true }))
    assert.equal(r1.s.hero.swing?.riposte, true, 'riposte triggered from riposteT')
    assert.ok(r1.ev.some(e => e.type === 'swing' && e.riposte), 'swing event tagged with riposte')
    r1.go(inp(), 15)
    assert.ok(f1.hp < 30, 'riposte lands damage')

    // Case 2: during SLIP critical edge (`edge === true`)
    const r2 = arena({ z: { ent: { t: 'enemy', kind: 'blob' } } })
    r2.s.hero.edge = true
    r2.go(inp({ aPress: true, a: true }))
    assert.equal(r2.s.hero.swing?.riposte, true, 'riposte triggered from SLIP edge')
  })

  it('Lance Thrust triggers when rolling from full sword charge and pierces through foes', () => {
    const r = arena({ z: { ent: { t: 'enemy', kind: 'blob' } } })
    const foe = r.s.map.enemies[0]
    foe.hp = 30
    foe.x = r.s.hero.x + 1.4
    foe.y = r.s.hero.y
    const startX = r.s.hero.x
    // Hold full sword charge, then press Roll while still holding A.
    r.s.hero.charge = Z.CHARGE_TIME + 0.1
    r.go(inp({ a: true, rollPress: true }))
    assert.equal(r.s.hero.air?.kind, 'lance', 'lance thrust started')
    r.go(inp(), 22)
    assert.ok(r.s.hero.x > startX + 1.0, 'hero dashed forward')
    assert.ok(foe.hp < 30, 'lance pierced and damaged foe')
  })

  it('Super Whirl triggers after extended charge and deals two full spin waves', () => {
    const r = arena({ z: { ent: { t: 'enemy', kind: 'blob' } } })
    const foe = r.s.map.enemies[0]
    foe.hp = 40
    foe.x = r.s.hero.x + 1.25
    foe.y = r.s.hero.y
    r.s.hero.charge = Z.SUPER_CHARGE_TIME + 0.05
    // Release A to unleash Super Whirl.
    r.go(inp({ a: false }))
    assert.equal(r.s.hero.spin?.super, true, 'super whirl started')
    assert.ok(r.ev.some(e => e.type === 'spin' && e.super), 'super spin event emitted')
    // Keep foe within reach so both halves of the double spin connect.
    for (let i = 0; i < 45; i++) {
      foe.x = r.s.hero.x + 1.15
      foe.y = r.s.hero.y
      foe.invuln = 0
      r.go(inp())
    }
    const hits = r.ev.filter(e => e.type === 'hit')
    assert.ok(hits.length >= 2, `expected >= 2 hits from double-turn super whirl, got ${hits.length}`)
  })

  it('Echo Resonance grants bonus damage when Hero and Echo both strike the same foe', () => {
    const r = arena({ z: { ent: { t: 'enemy', kind: 'blob' } } })
    const foe = r.s.map.enemies[0]
    foe.hp = 30
    foe.x = r.s.hero.x + 1.05
    foe.y = r.s.hero.y
    // Place an active Echo on the other side of the foe so both Hero and Echo strike it in the same swing.
    r.s.echo = { x: foe.x + 1.0, y: foe.y, dir: 'left', life: 4, max: 4 }
    r.go(inp({ aPress: true, a: true }))
    r.go(inp(), 20)
    assert.ok(r.ev.some(e => e.type === 'resonance'), 'echo resonance event emitted')
    assert.ok(foe.hp <= 26, `expected hero + echo + resonance bonus damage, hp=${foe.hp}`)
  })

  it('Side-View Rising Uppercut boosts hero upward once per jump on midair Up + A', () => {
    const rows = [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#...@........#',
      '##############',
    ]
    const def = {
      id: 'sideroom', name: 'SIDEROOM', kind: 'side', track: 'indoor', rows,
      marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'right' } } },
    }
    const W = { maps: { sideroom: def }, start: { map: 'sideroom', entry: 'start' } }
    const s = Z.createGame(W, { seed: 3 })
    s.mode = 'play'
    s.dialog = null
    s.inv.sword = true
    const ev = []
    const go = (i = inp(), n = 1) => { for (let k = 0; k < n; k++) ev.push(...Z.stepGame(W, s, 1 / 60, i)) }
    // Step once on floor so side state initializes, then jump into the air.
    go(inp(), 2)
    go(inp({ bPress: true, jumpPress: true, jumpHeld: true }))
    go(inp({ jumpHeld: true }), 8)
    assert.ok(s.hero.side && !s.hero.side.ground, 'hero is airborne')
    // Press Up + A midair for rising uppercut.
    s.hero.side.vy = 2 // falling so the upward lift is unmistakable
    go(inp({ move: { x: 0, y: -1 }, aPress: true, a: true }))
    assert.equal(s.hero.dir, 'up', 'hero aims upward')
    assert.equal(s.hero.side.airCut, true, 'airCut consumed for this jump')
    assert.ok(s.hero.side.vy < 0, `expected upward boost, got vy=${s.hero.side.vy}`)
  })
})
