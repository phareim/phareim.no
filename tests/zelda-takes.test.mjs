// The takes (`engine/takes.ts`): what the cassette keeps of the hero is where he was, and no string in a save, however old,
// long or broken, keeps the save from loading or shows him something that did not happen.
import { before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

let Z, W
before(async () => { Z = await load(); W = Z.WORLD })

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const himself = s => Z.ghostsOn(W, s).filter(g => g.look === 'hero')
/** Reloaded, by way of the save, at an entry of a map, on Side B. */
function again(s, map, entry, change = v => v) {
  const read = Z.parseSave(change(JSON.parse(JSON.stringify(Z.toSave(s)))))
  assert.ok(read, 'the save loads')
  const t = Z.createGame(W, { save: read, at: { map, entry } })
  t.hero.auto = null
  Z.setViewRule(t, 'iso')
  return t
}

describe('The takes', () => {
  it('keep the eleven seconds in which he found the blade, and play them where they were', () => {
    const s = Z.createGame(W, { seed: 3, at: { map: 'overworld', entry: 'crossroads' } })
    // Every step in which the tape runs: where he was, by the tape's own clock.
    const way = []
    let clock = 0, kept = 0
    const stepGame = (w, g, dt, i) => {
      const was = g.rec?.t
      const ev = Z.stepGame(w, g, dt, i)
      if (g.rec && g.rec.t !== was) way.push([clock += dt, g.hero.x, g.hero.y])
      if (!kept && g.inv.takes?.blade) kept = clock
      return ev
    }
    const step = i => stepGame(W, s, 1 / 60, i)
    const P = walker({ ...Z, stepGame }, W)
    P.settle(s)
    s.flags['item:cassette'] = true
    // (He walks there from the crossroads by himself; the last stretch, the chest and what follows are ours.)
    P.walkTo(s, 50, 34)
    for (const [x, y, n] of [[-1, 0, 25], [-0.7, -0.7, 20], [0, 0, 20], [-1, 0, 10], [1, 0, 12], [0, -1, 30]]) for (let i = 0; i < n; i++) step(inp({ move: { x, y } }))
    for (let i = 0; i < 400 && Math.hypot(46.5 - s.hero.x, 30.45 - s.hero.y) > 0.1; i++) { const dx = 46.5 - s.hero.x, dy = 30.45 - s.hero.y, d = Math.hypot(dx, dy); step(inp({ move: { x: dx / d, y: dy / d } })) }
    for (let i = 0; i < 6; i++) step(inp({ move: { x: 0, y: -1 } }))
    step(inp({ a: true, aPress: true }))
    for (let i = 0; i < 900 && !kept; i++) step(s.mode === 'dialog' ? inp({ aPress: i % 2 === 0 }) : inp({ move: { x: i % 90 < 45 ? 1 : -1, y: 0 }, aPress: i % 30 === 0 }))
    const raw = s.inv.takes?.blade
    assert.ok(raw, 'kept')
    assert.ok(raw.length <= 180, `${raw.length} letters`)

    const t = again(s, 'overworld', 'glade')
    assert.equal(t.inv.takes.blade, raw, 'the save has it')
    const n = raw.split('.')[2].split('|')[0].length / 3
    const from = Math.floor((kept - 1e-9) / 0.25) * 0.25 - (n - 1) * 0.25
    // At a key he is where he was, to the eighth of a tile the save counts in. Between two keys he goes straight: he
    // cuts a corner by a quarter of what he walks in a key at most, and by the clock he may be out by the half of it,
    // where he turned on his heel.
    const KEY = Z.HERO_SPEED / 4
    for (let i = 0; i < 60 && !himself(t).length; i++) Z.stepGame(W, t, 1 / 60, inp())
    let atKey = 0, offWay = 0, byClock = 0, seen = 0
    const poses = new Set()
    for (let i = 0; i < n * 15 - 16; i++) {
      Z.stepGame(W, t, 1 / 60, inp())
      const g = himself(t)[0]
      assert.ok(g, `he is there ${i} steps in`)
      const at = from + g.take.t
      const off = way.filter(([c]) => Math.abs(c - at) < 0.26).map(([c, x, y]) => [Math.abs(c - at), Math.hypot(g.x - x, g.y - y)])
      if (!off.length) continue
      const now = off.reduce((a, b) => (b[0] < a[0] ? b : a))[1]
      if (i % 15 === 0) atKey = Math.max(atKey, now)
      byClock = Math.max(byClock, now)
      offWay = Math.max(offWay, Math.min(...off.map(o => o[1])))
      poses.add(g.take.pose)
      seen++
    }
    assert.ok(seen > 400, `${seen} steps seen`)
    assert.ok(atKey < 0.2, `at a key he is where he was (${atKey.toFixed(2)} tiles off at worst)`)
    assert.ok(offWay < KEY / 4 + 0.09, `the ghost walks where he walked (${offWay.toFixed(2)} tiles off his way at worst)`)
    assert.ok(byClock < KEY / 2 + 0.09, `and when he did (${byClock.toFixed(2)} tiles)`)
    assert.ok(poses.has('get') && poses.has('swing') && poses.has('walk'), `he does what he did: ${[...poses]}`)
    // The dark between two rounds, and then from the start again.
    for (let i = 0; i < 60; i++) Z.stepGame(W, t, 1 / 60, inp())
    assert.equal(himself(t).length, 0, 'the dark')
    // Nobody on Side A.
    Z.setViewRule(t, 'flat')
    Z.stepGame(W, t, 1 / 60, inp())
    assert.equal(himself(t).length, 0)
  })

  it('an old save shows him still where its flags say he stood, and a broken take is let go', () => {
    const s = Z.createGame(W, { seed: 3, at: { map: 'overworld', entry: 'glade' } })
    s.inv.sword = true
    for (const f of ['item:sword', 'item:cassette', 'fell']) Z.ctx(W, s, []).s.flags[f] = true
    const old = again(s, 'overworld', 'glade')
    for (let i = 0; i < 60; i++) Z.stepGame(W, old, 1 / 60, inp())
    for (let i = 0; i < 200; i++) {
      Z.stepGame(W, old, 1 / 60, inp())
      const g = himself(old)
      assert.deepEqual([g.length, g[0].x, g[0].y, g[0].take.still], [1, 46.5, 30.5, true])
    }
    const good = 'overworld|1f.1f.gggggg'
    const cases = {
      nobody: good, blade: 'x'.repeat(5000), bombs: 'overworld|1f.1f.g!g', king: 7, hook: null, arc: 'overworld|1f.1f.' + 'ggg'.repeat(45), luna: 'a|b', gate: 'no.such.map|1.1.ggg',
      pencil: 'gonemap|1f.1f.gggggg', bert: { a: 1 }, __proto__: good,
    }
    const t = again(s, 'overworld', 'glade', v => ({ ...v, inv: { ...v.inv, takes: cases } }))
    assert.deepEqual(t.inv.takes, { pencil: cases.pencil }, 'only what is a take (one whose map is gone among them)')
    for (const m of ['shrine', 'paperwood', 'overworld']) { Z.enterMap(W, t, m, Object.keys(Z.mapInfo(W, m).entries)[0], []); for (let i = 0; i < 30; i++) Z.stepGame(W, t, 1 / 60, inp()); Z.ghostsOn(W, t) }
    for (const takes of ['x', 3, [], null, {}]) assert.equal(again(s, 'overworld', 'glade', v => ({ ...v, inv: { ...v.inv, takes } })).inv.takes, undefined)
  })

  it('all of them play at once in THE MACHINE when the night is over, each on its own floor', () => {
    const s = Z.createGame(W, { seed: 3, at: { map: 'overworld', entry: 'glade' } })
    // (One that walks 17 tiles east, which is further than the room is wide, and the rest from their flags.)
    s.inv.takes = { blade: `overworld|1f.1f.${'mgR'.repeat(44)}` }
    for (const d of Z.TAKES) if (d.flag) s.flags[d.flag] = true
    s.flags['item:cassette'] = true
    const t = again(s, 'overworld', 'glade')
    const floor = Z.mapInfo(W, 'understory').def.takes.floor
    const there = () => { Z.enterMap(W, t, 'understory', '', [], { x: 57, y: 6.5 }); t.mode = 'play'; t.hero.auto = null; Z.setViewRule(t, 'iso') }
    there()
    for (let i = 0; i < 30; i++) Z.stepGame(W, t, 1 / 60, inp())
    assert.equal(himself(t).length, 0, 'not before')
    t.flags['pw.done'] = t.flags['under.bert'] = t.flags['under.whisper'] = t.flags['under.overdub'] = true
    there()
    let most = 0
    for (let i = 0; i < 840; i++) {
      t.hero.x = 57; t.hero.y = 6.5
      Z.stepGame(W, t, 1 / 60, inp())
      const all = himself(t)
      most = Math.max(most, all.length)
      for (const g of all) assert.ok(g.x >= floor.x && g.x <= floor.x + floor.w && g.y >= floor.y && g.y <= floor.y + floor.h, `${g.id} at ${g.x}, ${g.y}`)
    }
    assert.equal(most, Z.TAKES.length - 1, 'everyone but the one there is no picture of')
    assert.equal(t.mode, 'play', 'and nobody says a word')
  })

  it('in the cave somebody goes three steps ahead until the chest is open, and is behind him afterwards', () => {
    const s = Z.createGame(W, { seed: 3, at: { map: 'overworld', entry: 'glade' } })
    s.flags['item:cassette'] = true
    // (Another game's take of the same chest does not step in beside it.)
    s.inv.under = { ahead: `cave|2c.k.${'ggg'.repeat(44)}` }
    const t = again(s, 'cave', 'door')
    const seen = []
    const go = (x, y) => {
      for (let i = 0; i < 200 && Math.hypot(x - t.hero.x, y - t.hero.y) > 0.1; i++) {
        const dx = x - t.hero.x, dy = y - t.hero.y, d = Math.hypot(dx, dy)
        t.hero.hp = t.hero.maxHp
        Z.stepGame(W, t, 1 / 60, inp({ move: { x: dx / d, y: dy / d } }))
        const g = himself(t)
        assert.ok(g.length <= 1)
        if (g[0]) seen.push({ ahead: g[0].take.ahead, far: Math.hypot(g[0].x - t.hero.x, g[0].y - t.hero.y), y: g[0].y, pose: g[0].take.pose })
      }
    }
    for (const e of t.map.enemies) e.dead = true
    for (const [x, y] of [[8.5, 5.5], [8.5, 4.5], [10.5, 4.5], [10.5, 2.45]]) go(x, y)
    assert.ok(seen.length > 40 && seen.every(g => g.ahead && g.far > 1.2 && g.far < 3.8), 'ahead of him all the way')
    assert.ok(seen.every((g, i) => !i || g.y <= seen[i - 1].y + 1e-6) && seen.at(-1).pose === 'use', 'to the chest, where he does what is to be done')
    assert.equal(himself(t).length, 0, 'nobody when he is there himself')
    t.hero.dir = 'up'
    Z.stepGame(W, t, 1 / 60, inp({ a: true, aPress: true }))
    for (let i = 0; i < 600 && !t.inv.takes?.ahead; i++) Z.stepGame(W, t, 1 / 60, inp({ aPress: i % 20 === 0 }))
    const u = again(t, 'cave', 'door')
    for (let i = 0; i < 90; i++) Z.stepGame(W, u, 1 / 60, inp())
    const [g] = himself(u)
    assert.ok(g && !g.take.ahead && !g.take.still, 'then the tape has him')
  })

  it('a new game is handed what he did in the last, fainter, until he has done it again', () => {
    const s = Z.createGame(W, { seed: 3, at: { map: 'overworld', entry: 'glade' } })
    s.inv.sword = true
    s.inv.takes = { hook: `lab1|90.1o.${'mgR'.repeat(20)}|hook` }
    s.inv.under = { hook: `lab1|90.1o.${'agh'.repeat(20)}`, luna: `wildwood|8c.7c.${'ggg'.repeat(20)}` }
    const under = Z.handOn(s)
    assert.deepEqual(under, { luna: s.inv.under.luna, hook: s.inv.takes.hook }, 'this one over those before it')
    assert.equal(Z.handOn(Z.createGame(W, { seed: 3 })), undefined, 'nothing from a game where nothing happened')
    const fresh = Z.createGame(W, { seed: 4 })
    fresh.inv.sword = true
    fresh.inv.under = under
    fresh.flags['item:cassette'] = true
    const t = again(fresh, 'overworld', 'glade')
    assert.deepEqual(t.inv.under, under, 'the save has them')
    assert.equal(t.inv.takes, undefined, 'and he has done nothing yet')
    const inWood = () => {
      Z.enterMap(W, t, 'wildwood', '', [], { x: 37.5, y: 33.5 })
      t.mode = 'play'; t.hero.auto = null; t.map.enemies.length = 0
      Z.setViewRule(t, 'iso')
      for (let i = 0; i < 90; i++) Z.stepGame(W, t, 1 / 60, inp())
      return himself(t)
    }
    const [g] = inWood()
    assert.ok(g?.take.under, 'somebody has been here')
    t.flags['luna.fed'] = true
    t.flagsVersion = (t.flagsVersion ?? 0) + 1
    assert.ok(inWood().every(o => !o.take.under), 'and is gone when he has done it himself')
  })
})
