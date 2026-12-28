// Neon Shrine's physical puzzles (engine/puzzles/, docs/games/neon-shrine-puzzles.md): the rules met by a scripted
// hero on small fixture rooms (ice, beams, weights, rolling stones, sluices, a blow that knocks a foe in), a kit
// stamped into a map, and the older maps left alone.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from './zelda-load.mjs'

let Z
let KITS
before(async () => {
  Z = await load()
  const esbuild = createRequire(import.meta.url)('esbuild')
  const out = esbuild.buildSync({
    entryPoints: [join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda', 'engine', 'puzzles', 'kits.ts')],
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  KITS = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const DIR = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }

/** A one-room world from rows (`@` is where the hero starts, facing up), with extra marks. */
function room(rows, marks = {}, extra = {}) {
  const def = { id: 't', name: 'T', kind: 'dungeon', track: 'dungeon', rows, marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'up' } }, ...marks }, ...extra }
  const world = { maps: { t: def }, start: { map: 't', entry: 'start' } }
  const s = Z.createGame(world, { seed: 3 })
  s.inv.sword = true
  return { world, s }
}
const step = (w, s, i = inp(), n = 1) => { const ev = []; for (let k = 0; k < n; k++) ev.push(...Z.stepGame(w.world ?? w, s, 1 / 60, i)); return ev }
const at = s => [Math.floor(s.hero.x), Math.floor(s.hero.y)]
const tile = (s, x, y) => s.map.tiles[y * s.map.w + x]
/** Hold a way until the hero has stopped moving (a slide ends, a push is done). */
function hold(w, s, dir, frames = 90, until = () => false) {
  for (let k = 0; k < frames && !until(); k++) { s.hero.invuln = 1; step(w, s, inp({ move: DIR[dir] })) }
  for (let k = 0; k < 45; k++) step(w, s)
}
/** Face a way and press A (talks, lifts, turns a mirror or valve, throws a lever). */
function pressA(w, s, dir) {
  if (dir) s.hero.dir = dir
  step(w, s, inp({ aPress: true, a: true }))
  for (let k = 0; k < 600 && s.mode !== 'play'; k++) step(w, s, s.mode === 'dialog' && k % 20 === 19 ? inp({ aPress: true, a: true }) : inp())
  step(w, s, inp(), 20)
}
const put = (s, x, y) => { s.hero.x = x + 0.5; s.hero.y = y + 0.5 }

describe('ice', () => {
  it('slides the hero, a pushed block (by hand or a bomb) and a thrown pot until something stops them', () => {
    const w = room([
      '#######',
      '#.....#',
      '#αααα.#',
      '#αααα.#',
      '#@αααα.',
      '#######',
    ])
    for (let k = 0; k < 15; k++) step(w, w.s, inp({ move: DIR.right }))
    assert.equal(w.s.map.phys.slide?.dx, 1, 'sliding east')
    hold(w, w.s, 'up', 1)
    // The stick does not steer a slide: he goes on east to the ground past the ice.
    assert.deepEqual(at(w.s), [6, 4])
    hold(w, w.s, 'left', 10)
    // Back west over the ice to the wall.
    assert.deepEqual(at(w.s), [1, 4])
    hold(w, w.s, 'up', 60)
    assert.deepEqual(at(w.s), [1, 1], 'up the ice to the floor beyond')
    // A pushed block slides on, a thrown pot slides and breaks on the wall.
    {
      const w = room([
        '#########',
        '#.......#',
        '#@bααααα#',
        '#.......#',
        '#..o....#',
        '#..ααααα#',
        '#########',
      ])
      hold(w, w.s, 'right', 60)
      assert.equal(tile(w.s, 7, 2), 'b', 'slid to the far wall')
      assert.equal(tile(w.s, 2, 2), '.', 'the floor under it is back')
      // A pot thrown onto the ice keeps going.
      put(w.s, 3, 3)
      pressA(w, w.s, 'down')
      assert.equal(w.s.hero.carry, 'pot')
      put(w.s, 2, 5); w.s.hero.dir = 'right'
      step(w, w.s, inp({ aPress: true, a: true }))
      let far = 0
      let broke = false
      for (let k = 0; k < 120; k++) {
        for (const e of step(w, w.s)) if (e.type === 'shatter') broke = true
        for (const o of w.s.map.thrown) far = Math.max(far, o.x)
      }
      assert.ok(far > 7.2, `the pot slid to ${far}`)
      assert.ok(broke)
    }
    // A bomb shoves a block beside it, and on ice it slides.
    {
      const w = room([
        '#########',
        '#.......#',
        '#..bαααα#',
        '#.......#',
        '#@......#',
        '#########',
      ])
      w.s.map.bombs.push({ id: 99, x: 2.5, y: 2.5, t: 1.69 })
      step(w, w.s, inp(), 40)
      assert.equal(tile(w.s, 7, 2), 'b')
    }
  })

  it('neither the roll nor the swing\'s lunge moves him on ice: only a slide does (2026-11-25)', () => {
    const w = room([
      '#########',
      '#@......#',
      '#ααααααα#',
      '#ααααααα#',
      '#ααααααα#',
      '#ααααααα#',
      '#.......#',
      '#########',
    ])
    put(w.s, 4, 4)
    w.s.hero.dir = 'right'
    w.s.hero.aim = 0
    const x0 = w.s.hero.x
    const y0 = w.s.hero.y
    // The roll, from rest (the stick at rest: the roll would go the way he faces), any way: no roll at all.
    for (const [dir, aim] of [['right', 0], ['down', Math.PI / 4], ['up', -Math.PI / 2]]) {
      w.s.hero.dir = dir
      w.s.hero.aim = aim
      const ev = step(w, w.s, inp({ rollPress: true }))
      ev.push(...step(w, w.s, inp(), 30))
      assert.ok(!ev.some(e => e.type === 'roll'), `rolled on ice (${dir})`)
    }
    w.s.hero.dir = 'right'
    w.s.hero.aim = 0
    // A chain of swings with the stick at rest: they land, but in place.
    let swings = 0
    for (let k = 0; k < 6; k++) {
      swings += step(w, w.s, inp({ aPress: true, a: true })).filter(e => e.type === 'swing').length
      step(w, w.s, inp(), 12)
    }
    assert.ok(swings >= 4, `${swings} swings`)
    assert.ok(Math.abs(w.s.hero.x - x0) < 1e-9 && Math.abs(w.s.hero.y - y0) < 1e-9, `moved to (${w.s.hero.x.toFixed(2)}, ${w.s.hero.y.toFixed(2)})`)
    assert.equal(w.s.map.phys.slide ?? null, null)
    // A roll from the floor onto the ice ends at its edge.
    put(w.s, 4, 1)
    w.s.hero.rollCool = 0
    const ev = step(w, w.s, inp({ rollPress: true, move: { x: 0, y: 1 } }))
    ev.push(...step(w, w.s, inp(), 30))
    assert.ok(ev.some(e => e.type === 'roll'), 'no roll on the floor')
    assert.deepEqual(at(w.s), [4, 2], 'rolled on over the ice')
  })
})

describe('beams and weights', () => {
  it('split by a prism, stopped by a pushed block, latch what they lit, and burn a foe they cross', () => {
    const w = room([
      '#########',
      '#...E...#',
      '#.@b....#',
      '#A..π..B#',
      '#.......#',
      '#########',
    ], {
      E: { ent: { t: 'emitter', dir: 'down' } },
      A: { ent: { t: 'receiver', flag: 'a' } },
      B: { ent: { t: 'receiver', flag: 'b' } },
    })
    step(w, w.s)
    assert.ok(w.s.flags.a && w.s.flags.b, 'both arms lit')
    assert.equal(w.s.map.phys.lit.length, 2)
    // A block pushed into the beam's way stops it, but what was lit stays solved.
    hold(w, w.s, 'right', 40)
    assert.equal(tile(w.s, 4, 2), 'b')
    assert.equal(w.s.map.phys.lit.length, 0)
    assert.ok(w.s.flags.a && w.s.flags.b)
    // A beam burns the foe it crosses.
    {
      const w = room([
        '#######',
        '#E....#',
        '#.....#',
        '#..m..#',
        '#.....#',
        '#..@..#',
        '#######',
      ], { E: { ent: { t: 'emitter', dir: 'down' } }, m: { ent: { t: 'enemy', kind: 'blob' } } })
      const blob = w.s.map.enemies[0]
      blob.x = 1.5; blob.y = 3.5
      blob.ai.mode = 'wait'; blob.ai.t = 99
      step(w, w.s, inp(), 30)
      assert.ok(blob.dead, 'the blob burned')
    }
  })

  const plates = () => room([
    '##########',
    '#.H..o...#',
    '#.....b..#',
    '#.s..s...#',
    '#....@...#',
    '##########',
  ], {
    H: { ent: { t: 'plate', id: 'heavy' }, tile: 'η' },
    s: { ent: { t: 'plate', id: 'scale' }, tile: 'σ' },
  })

  it('press a heavy plate and a scale only with weight enough: a pot in his arms, a block, equal pans', () => {
    const w = plates()
    put(w.s, 2, 1)
    step(w, w.s, inp(), 2)
    assert.equal(Z.weightOn(Z.ctx(w.world, w.s, []), 1 * 10 + 2), 1)
    assert.ok(!w.s.map.plates.includes('heavy'))
    put(w.s, 5, 2)
    pressA(w, w.s, 'up')
    assert.equal(w.s.hero.carry, 'pot')
    put(w.s, 2, 1)
    const ev = step(w, w.s, inp(), 2)
    assert.ok(w.s.map.plates.includes('heavy'))
    assert.ok(ev.some(e => e.type === 'plate'))
    // A scale is down only while its pans carry equal weight.
    {
      const w = plates()
      // The block onto the east pan: 2 against nothing.
      put(w.s, 6, 1)
      hold(w, w.s, 'down', 40)
      assert.equal(tile(w.s, 6, 3), 'b')
      hold(w, w.s, 'left', 3)
      put(w.s, 7, 3)
      hold(w, w.s, 'left', 40)
      assert.equal(tile(w.s, 5, 3), 'b')
      assert.ok(!w.s.map.plates.includes('scale'))
      // The hero alone on the west pan: 1 against 2.
      put(w.s, 2, 3)
      step(w, w.s, inp(), 2)
      assert.ok(!w.s.map.plates.includes('scale'))
      // With a pot in his arms: 2 against 2.
      put(w.s, 5, 2); w.s.map.tiles[1 * 10 + 5] = 'o'
      pressA(w, w.s, 'up')
      put(w.s, 2, 3)
      step(w, w.s, inp(), 2)
      assert.ok(w.s.map.plates.includes('scale'))
    }
    // A weighed plate without a marker presses as any other.
    {
      const w = room(['#####', '#.θ.#', '#.@.#', '#####'])
      const ev = step(w, w.s, inp({ move: DIR.up }), 30)
      assert.ok(w.s.map.plates.includes('w:7'))
      assert.ok(ev.some(e => e.type === 'plate' && e.x === 2.5 && e.y === 1.5))
    }
  })

  it('glow still with reduced motion', async () => {
    const esbuild = createRequire(import.meta.url)('esbuild')
    const render = fileURLToPath(new URL('../themes/zelda/render', import.meta.url))
    const out = esbuild.buildSync({ stdin: { contents: `export { drawBeams } from './puzzleTiles'`, resolveDir: render, loader: 'ts' }, bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error' })
    const { drawBeams } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
    const glow = (time, reduced) => {
      const alphas = []
      const g = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() { alphas.push(this.globalAlpha) } }
      drawBeams(g, { map: { phys: { beams: [{ x0: 1, y0: 1, x1: 1, y1: 5 }] } } }, (x, y) => ({ x, y }), time, reduced)
      return alphas[0]
    }
    assert.notEqual(glow(0.01, false), glow(0.06, false), 'it flickers')
    for (const t of [0.01, 0.06, 1.3]) assert.equal(glow(t, true), 1)
  })
})

describe('rolling stones and sluices', () => {
  const quarry = () => room([
    '###########',
    '#κ....m.%.#',
    '#.........#',
    '#..L......#',
    '#.....O...#',
    '#....@....#',
    '###########',
  ], {
    κ: { ent: { t: 'boulder', dir: 'right', flag: 'go' }, tile: 'κ' },
    L: { ent: { t: 'lever', flag: 'go' } },
    m: { ent: { t: 'enemy', kind: 'sentry' } },
  })

  it('roll when the lever is thrown: a foe crushed, a cracked wall broken, a pit filled, the hero thrown aside, all saved', () => {
    const q = quarry()
    const id = 'fr:1,2'
    const world = { maps: { [id]: { ...q.world.maps.t, id } }, start: { map: id, entry: 'start' } }
    const s = Z.createGame(world, { seed: 3 })
    const w = { world, s }
    // (On a map whose id has colons, as the old frontier's had: the flags still read.)
    const foe = s.map.enemies[0]
    foe.ai.mode = 'idle'; foe.stun = 99
    put(s, 3, 4)
    pressA(w, s, 'up')
    assert.ok(s.flags.go)
    step(w, s, inp(), 120)
    assert.ok(foe.dead, 'crushed')
    assert.equal(tile(s, 8, 1), '.', 'the cracked wall is broken')
    assert.equal(tile(s, 1, 1), '.')
    assert.equal(tile(s, 9, 1), 'κ')
    assert.ok(s.flags[`boulder:${id}:12:20`])
    // A second stone kicked north into the pit fills it.
    s.map.tiles[5 * 11 + 6] = 'κ'
    put(s, 2, 5)
    assert.ok(Z.startRoll(Z.ctx(world, s, []), 5 * 11 + 6, 0, -1))
    step(w, s, inp(), 30)
    assert.ok(s.flags[`fill:${id}:50`])
    const again = Z.createGame(world, { save: Z.toSave(s) })
    assert.equal(again.map.tiles[20], 'κ', 'the stone lies where it came to rest')
    assert.equal(again.map.tiles[12], '.', 'not back at home')
    assert.equal(again.map.tiles[50], '.', 'the pit stays filled')
    assert.equal(again.map.tiles[19], '.', 'and the wall stays broken')
    // The lever's flag is still set: the stone at rest does not roll again, from home or from where it lies.
    step({ world }, again, inp(), 60)
    assert.equal(again.map.tiles[20], 'κ')
    assert.equal(again.map.tiles[12], '.')
    assert.ok(again.flags[`boulder:${id}:12:20`])
    // A stone rolling at the hero hurts him and shoves him off its road.
    {
      const w = quarry()
      const c = Z.ctx(w.world, w.s, [])
      // A boulder rolling at the hero hurts and shoves him off its road.
      w.s.map.tiles[2 * 11 + 1] = 'κ'
      put(w.s, 5, 2)
      w.s.hero.invuln = 0
      const hp = w.s.hero.hp
      assert.ok(Z.startRoll(c, 2 * 11 + 1, 1, 0))
      step(w, w.s, inp(), 40)
      assert.equal(w.s.hero.hp, hp - 2)
      assert.notEqual(Math.floor(w.s.hero.y), 2, 'thrown off the row')
    }
  })

  const basin = () => room([
    '#########',
    '#.WWWW..#',
    '#.WWWWv.#',
    '#.AAAA..#',
    '#@......#',
    '#########',
  ], {
    W: { ent: { t: 'sluice', flag: 'tide' } },
    A: { ent: { t: 'sluice', flag: 'tide', invert: true } },
    v: { ent: { t: 'valve', flag: 'tide' } },
  })

  it('sluices drain one basin as the other floods: the water waits for the hero, drowns a foe, and is saved', () => {
    const w = basin()
    assert.equal(tile(w.s, 3, 1), 'ω')
    assert.equal(tile(w.s, 3, 3), 'ψ')
    put(w.s, 3, 3)
    put(w.s, 6, 3)
    pressA(w, w.s, 'up')
    assert.ok(w.s.flags.tide)
    assert.equal(tile(w.s, 3, 1), 'ψ', 'drained: floor')
    assert.equal(tile(w.s, 3, 3), 'ω', 'flooded')
    // Turn it back while standing in the drained basin's way: his tile stays dry until he leaves it.
    put(w.s, 5, 2)
    pressA(w, w.s, 'right')
    assert.ok(!w.s.flags.tide)
    assert.equal(tile(w.s, 5, 2), 'ψ')
    assert.equal(tile(w.s, 4, 2), 'ω')
    put(w.s, 7, 2)
    step(w, w.s, inp(), 2)
    assert.equal(tile(w.s, 5, 2), 'ω')
    // A save loads the basins as they were left.
    pressA(w, w.s, 'left')
    const again = Z.createGame(w.world, { save: Z.toSave(w.s) })
    assert.equal(again.map.tiles[1 * 9 + 3], 'ψ')
    assert.equal(again.map.tiles[3 * 9 + 3], 'ω')
    // Flooding drowns the foes that walk.
    {
      const w = basin()
      w.s.map.enemies.push({ id: 'x', kind: 'blob', x: 3.5, y: 3.5, r: 0.38, hp: 2, maxHp: 2, dir: 'down', cell: 0, invuln: 0, stun: 99, knock: null, ai: { mode: 'wait', t: 9, tell: 0 }, home: { x: 3.5, y: 3.5 }, dead: false, flash: 0 })
      put(w.s, 6, 3)
      pressA(w, w.s, 'up')
      assert.ok(w.s.map.enemies[0].dead)
    }
  })
})

describe('physical combat', () => {
  /** A bank over a pond: the hero swings south at a blob on the tile beside the water. */
  const bank = physics => room([
    '#######',
    '#.....#',
    '#.@...#',
    '#.m...#',
    '#.~~..#',
    '#.....#',
    '#######',
  ], { m: { ent: { t: 'enemy', kind: 'blob' } } }, physics ? { physics: true } : {})

  /** One press of A, facing the foe; it is held still until the blade lands. */
  function strike(w, e) {
    e.stun = 99
    w.s.hero.dir = 'down'
    w.s.hero.aim = Math.PI / 2
    step(w, w.s, inp({ aPress: true, a: true }))
    step(w, w.s, inp(), 40)
  }

  const pitRoom = physics => room([
    '#######',
    '#.....#',
    '#.mO..#',
    '#.@...#',
    '#.....#',
    '#######',
  ], { m: { ent: { t: 'enemy', kind: 'sentry' } } }, physics ? { physics: true } : {})

  it('knocks a foe into the water or a pit with a blow, on a fixture', () => {
    // The bank: one press of the blade, and it drowns.
    const w = bank(true)
    const e = w.s.map.enemies[0]
    strike(w, e)
    assert.ok(e.dead)
    assert.deepEqual([Math.floor(e.x), Math.floor(e.y)], [2, 4], 'in the water')
    // A pit.
    const p = pitRoom(true)
    const foe = p.s.map.enemies[0]
    foe.stun = 99
    Z.hitEnemy(Z.ctx(p.world, p.s, []), foe, 1, foe.x - 1, foe.y)
    step(p, p.s, inp(), 20)
    assert.ok(foe.dead, 'fell')
  })
})

describe('kits for the generator', () => {
  it('stamp into an ordinary map, which loads, validates, and plays by the kit\'s rules', () => {
    const base = {
      id: 'g', name: 'G', kind: 'dungeon', track: 'dungeon',
      rows: ['############', ...Array.from({ length: 8 }, () => '#..........#'), '############'],
      marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'up' } } },
    }
    base.rows[8] = '#....@.....#'
    let def = base
    const conds = []
    for (const [id, x, y] of [['beam-mirrors', 1, 1], ['sluice', 6, 4]]) {
      const r = KITS.stampKit(def, KITS.puzzleKits.find(k => k.id === id), x, y, `r1.${id}`)
      def = r.def
      conds.push(r.solved)
    }
    assert.deepEqual(conds, [{ flag: 'r1.beam-mirrors.lit' }, { plates: ['r1.sluice.goal'] }])
    const world = { maps: { g: def }, start: { map: 'g', entry: 'start' } }
    assert.deepEqual(Z.validateWorld(world), [])
    const s = Z.createGame(world, { seed: 1 })
    const p = Z.puzzleInfo(Z.mapInfo(world, 'g'))
    assert.ok(p.on)
    assert.equal(p.emitters.length, 1)
    assert.equal(p.sluices[0].flag, 'r1.sluice.drain')
    assert.equal(s.map.tiles[5 * 12 + 6], 'ω')
  })

  it('bolts a sprung mirror to its post: neither pushing nor a bomb shoves it off, while hitting turns it in place', () => {
    const w = room([
      '#########',
      '#.......#',
      '#...@m..#',
      '#.......#',
      '#########',
    ], {
      m: { tile: 'μ', ent: { t: 'sprung', hold: 2, until: 'solved' } },
    })
    w.s.inv.bombBag = true
    w.s.inv.bombs = 4
    w.s.inv.selected = 'bombs'
    // Leaning east against the bolted mirror never pushes it onto (6,2).
    hold(w, w.s, 'right', 60)
    assert.equal(tile(w.s, 5, 2), 'μ', 'push refuses bolted mirror')
    assert.equal(tile(w.s, 6, 2), '.')
    // A bomb beside it never blasts it off its spring post either.
    put(w.s, 4, 2)
    w.s.hero.dir = 'down'
    step(w, w.s, inp({ bPress: true }))
    put(w.s, 1, 2)
    step(w, w.s, inp(), 140)
    assert.equal(tile(w.s, 5, 2), 'μ', 'bomb refuses bolted mirror')
    assert.equal(tile(w.s, 6, 2), '.')
    // Hitting it with A still rotates it in place.
    put(w.s, 4, 2)
    pressA(w, w.s, 'right')
    assert.equal(tile(w.s, 5, 2), 'ν', 'turns in place on its post')
  })
})

describe('the older maps', () => {
  it('have no puzzle tiles and no physics: every puzzle rule stays off there', () => {
    // (The maps as they stood when the rules came: a map built since brings what it needs.)
    const OLDER = ['overworld', 'shrine', 'hut', 'shop', 'cave', 'arcade', 'vip', 'home', 'wildwood', 'mossa', 'radio', 'lab1', 'lab1b', 'deep1', 'deep2']
    for (const id of OLDER) {
      const p = Z.puzzleInfo(Z.mapInfo(Z.WORLD, id))
      assert.deepEqual([p.on, p.physical, Z.WORLD.maps[id].physics], [false, false, undefined], id)
    }
  })
})
