// Neon Shrine: the view as a rule (square blocks `□` solid in the 8-bit view, diamond blocks `◇` in the isometric
// one), and a room of them, played through `stepGame` and `setViewRule`. Pure modules, bundled with
// esbuild like the other zelda tests. The shell's own wiring is walked in a real browser, apart from this.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { walker } from './zelda-walk.mjs'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')

let Z
let P
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export * from './engine/index'`,
        `export { ctx } from './engine/combat'`,
        `export { psiPush } from './engine/hero'`,
        `export { explode } from './engine/objects'`,
        `export { spawnEnemy } from './engine/spawn'`,
        `export { enterMap } from './engine/game'`,
        `export { WORLD } from './world/index'`,
        `export { blockUp, isViewBlock, TILE_INFO } from './world/tiles'`,
        `export { validateWorld } from './world/validate'`,
        `export { NO_INPUT, HERO_R } from './types'`,
        `export { createTurn, viewSide } from './render/turn'`,
        `export { ruleMove, ruleLoose } from './viewRule'`,
        `export { ENGINE_LOADERS } from './views'`,
        `export { viewBlockPixels, BLOCK_INK } from './render/viewBlocks'`,
      ].join('; '),
      resolveDir: root, loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error', external: ['./render/paper/view'],
  })
  Z = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
  P = walker(Z)
})

const SIDES = ['flat', 'iso']
const BLOCKS = [['□', 'square'], ['◇', 'diamond']]
/** The rule as the job states it, written out here apart from the code under test. */
const upIn = (t, side) => (t === '□' && side === 'flat') || (t === '◇' && side === 'iso')

// ---- fixtures -----------------------------------------------------------------------------------------------

const W = 16
/** A 16 × 12 walled room with `at` ({ 'x,y': char }) set in it. */
function rows(at = {}) {
  return Array.from({ length: 12 }, (_, y) => Array.from({ length: W }, (_, x) => at[`${x},${y}`] ?? (x === 0 || y === 0 || x === W - 1 || y === 11 ? '#' : '.')).join(''))
}
function worldOf(at, marks = {}, extra = {}) {
  const def = { id: 'fix', name: 'FIX', kind: 'dungeon', track: 'dungeon', cell: { w: 16, h: 12 }, rows: rows({ '2,9': '@', ...at }), marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'up' } }, ...marks }, ...extra }
  return { maps: { fix: def }, start: { map: 'fix', entry: 'start' } }
}
/** A game standing at (x, y) in a fixture, the rule on `side`. */
function game(world, side, x = 5.5, y = 4.5, dir = 'right') {
  const s = Z.createGame(world, { seed: 5, at: world.start })
  s.view = side
  Object.assign(s.inv, { sword: true })
  Object.assign(s.hero, { x, y, dir, auto: null, safe: { x, y } })
  s.mode = 'play'
  return s
}
const inp = (o = {}) => ({ ...Z.NO_INPUT, ...o })
function run(world, s, frames, o, each) {
  const events = []
  for (let i = 0; i < frames; i++) {
    events.push(...Z.stepGame(world, s, 1 / 60, i ? inp({ ...o, aPress: false, bPress: false, rollPress: false }) : inp(o)))
    each?.()
  }
  return events
}
const at = (s, x, y) => s.map.tiles[y * s.map.w + x]
const inSolid = (world, s) => Z.circleBlocked(world, s.map, s.hero.x, s.hero.y, Z.HERO_R)

/** For each kind of block and each view: `fn(tile, side, up)`. */
const each = fn => { for (const [t] of BLOCKS) for (const side of SIDES) fn(t, side, upIn(t, side), `${t} in ${side}`) }

// ---- the rule, mover by mover -------------------------------------------------------------------------------

describe('the view rule, one read for everything that moves or looks', () => {
  it('stops the hero while a block is up, walking and rolling; foes keep off it either way, and an eye sees over a down one', () => {
    each((t, side, up, w) => {
      // The one read, written out apart from the code: a square is up in the 8-bit view, a diamond in the isometric one.
      assert.equal(Z.blockUp(t, side), up, w)
      const world = worldOf({ '7,4': t })
      const s = game(world, side)
      run(world, s, 60, { move: { x: 1, y: 0 } }, () => assert.ok(!inSolid(world, s), w))
      assert.ok(up ? s.hero.x < 6.67 : s.hero.x > 9, `${w}: walked to ${s.hero.x}`)
      // A roll springs off a wall only.
      const r = game(world, side, 5.6, 4.5)
      let sprang = false
      run(world, r, 30, { move: { x: 1, y: 0 }, rollPress: true }, () => { sprang ||= r.hero.air?.kind === 'spring'; assert.ok(!inSolid(world, r), w) })
      assert.equal(sprang, up, `${w}: a roll springs off a wall only`)
      // A blob and a bat, shoved at it and then left to their own brains: never into the tile.
      for (const kind of ['blob', 'bat']) {
        const f = game(world, side, 12.5, 4.5)
        const foe = Z.spawnEnemy('f', kind, 5.5, 4.5, 'right', 0)
        f.map.enemies.push(foe)
        foe.knock = { vx: 12, vy: 0, t: 0.3 }
        for (let i = 0; i < 120; i++) {
          f.hero.invuln = 1
          run(world, f, 1, {})
          assert.ok(!Z.circleBlocked(world, f.map, foe.x, foe.y, foe.r - 0.001, kind === 'bat' ? 'fly' : 'enemy'), `${w}: a ${kind} inside at ${foe.x},${foe.y}`)
        }
      }
      // An eye takes aim across a block only while it is down.
      const sight = worldOf({}, { E: { ent: { t: 'enemy', kind: 'eye' } } })
      sight.maps.fix.rows = rows({ '2,9': '@', '7,4': t, '10,4': 'E' })
      const e = game(sight, side)
      const eye = e.map.enemies[0]
      eye.ai.ang = Math.PI
      eye.ai.t = 0
      run(sight, e, 2, {})
      assert.equal(eye.ai.mode === 'aim', !up, `${w}: the eye takes aim`)
    })
  })

  it('stops the hook, the disc, a shot, a thrown pot and a beam at an up block, and refuses a turn under the hook\'s chain', () => {
    each((t, side, up, w) => {
      // The hook: a clank at an up block, a pull over a down one.
      const post = worldOf({ '7,4': t, '11,4': '|' })
      const h = game(post, side)
      Object.assign(h.inv, { hook: true, selected: 'hook' })
      const events = run(post, h, 90, { bPress: true })
      assert.equal(events.some(e => e.type === 'clank'), up, `${w}: the hook`)
      assert.ok(up ? h.hero.x === 5.5 : h.hero.x > 10, `${w}: the hook pulled to ${h.hero.x}`)
      assert.ok(!inSolid(post, h), w)
      // The disc turns back.
      const lever = worldOf({}, { L: { ent: { t: 'lever', flag: 'fix.lever' } } })
      lever.maps.fix.rows = rows({ '2,9': '@', '7,4': t, '9,4': 'L' })
      const d = game(lever, side)
      Object.assign(d.inv, { disc: true, selected: 'disc' })
      run(lever, d, 90, { bPress: true })
      assert.equal(!!d.flags['fix.lever'], !up, `${w}: the disc`)
      // A shot dies on it, a pot breaks on it.
      const open = worldOf({ '7,4': t })
      const s = game(open, side, 2.5, 8.5)
      s.map.projectiles.push({ id: 1, kind: 'pellet', x: 5.5, y: 4.5, vx: 8, vy: 0, r: 0.2, t: 0, life: 3, reflect: false })
      run(open, s, 30, {})
      assert.equal(s.map.projectiles.length, up ? 0 : 1, `${w}: a shot`)
      const p = game(open, side, 4.6, 4.5)
      p.hero.carry = 'pot'
      p.hero.act = 'carry'
      const broke = run(open, p, 60, { aPress: true }).find(e => e.type === 'shatter')?.x
      assert.ok(broke !== undefined, `${w}: the pot breaks somewhere`)
      assert.ok(up ? broke <= 7.01 : broke > 7.5, `${w}: the pot broke at ${broke}`)
      // A beam.
      const beam = worldOf({}, { e: { ent: { t: 'emitter', dir: 'right' } }, r: { ent: { t: 'receiver', flag: 'fix.lit' } } })
      beam.maps.fix.rows = rows({ '2,9': '@', '3,4': 'e', '7,4': t, '11,4': 'r' })
      const b = game(beam, side, 2.5, 8.5)
      run(beam, b, 5, {})
      assert.equal(!!b.flags['fix.lit'], !up, `${w}: the beam`)
    })
    // While the chain crosses a block that would rise, the turn is refused; granted once the pull is over.
    const world = worldOf({ '7,4': '◇', '11,4': '|' })
    const s = game(world, 'flat')
    Object.assign(s.inv, { hook: true, selected: 'hook' })
    let refused = 0
    run(world, s, 60, { bPress: true }, () => { if (s.hook && s.hook.x > 7 && s.hero.x < 7) { assert.equal(Z.setViewRule(s, 'iso'), false); refused++ } })
    assert.ok(refused > 0)
    assert.ok(s.hero.x > 10 && !s.hook)
    assert.equal(Z.setViewRule(s, 'iso'), true, 'and granted once the pull is over')
  })

  it('never lets a push block, a mirror, a psi block, a boulder or a bomb onto either kind, and a blast breaks none', () => {
    each((t, side, up, w) => {
      // A push block on a plain map, and a mirror and a block under the puzzle rules.
      for (const pushed of ['b', 'μ']) {
        const world = worldOf({ '6,4': pushed, '7,4': t })
        const s = game(world, side, 5.4, 4.5)
        run(world, s, 90, { move: { x: 1, y: 0 } })
        assert.deepEqual([at(s, 6, 4), at(s, 7, 4)], [pushed, t], `${w}: ${pushed}`)
      }
      // A blast shoves a mirror: not onto a block, and the block stands.
      const shoved = worldOf({ '6,4': 'μ', '7,4': t })
      const m = game(shoved, side, 2.5, 8.5)
      Z.explode(Z.ctx(shoved, m, []), 4.9, 4.5)
      assert.deepEqual([at(m, 6, 4), at(m, 7, 4)], ['μ', t], `${w}: a shoved mirror`)
      // Luna's psi block stops short of it.
      const psi = worldOf({ '4,4': 'B', '7,4': t })
      const p = game(psi, side, 2.5, 4.5)
      Z.psiPush(Z.ctx(psi, p, []), 4, 4, 'right')
      assert.deepEqual([at(p, 6, 4), at(p, 7, 4)], ['B', t], `${w}: a psi block`)
      // A rolling stone comes to rest short of it.
      const stone = worldOf({}, { Q: { ent: { t: 'boulder', dir: 'right', flag: 'fix.roll' } } })
      stone.maps.fix.rows = rows({ '2,9': '@', '3,4': 'Q', '7,4': t })
      const r = game(stone, side, 2.5, 8.5)
      r.flags['fix.roll'] = true
      run(stone, r, 120, {})
      assert.deepEqual([at(r, 6, 4), at(r, 7, 4)], ['κ', t], `${w}: a boulder`)
      // Facing a block, a bomb lands at the hero's feet, not on it.
      const open = worldOf({ '7,4': t })
      const b = game(open, side, 6.4, 4.5)
      Object.assign(b.inv, { bombBag: true, bombs: 3, selected: 'bombs' })
      run(open, b, 1, { bPress: true })
      assert.equal(b.map.bombs.length, 1, w)
      assert.ok(b.map.bombs[0].x < 7, `${w}: set at ${b.map.bombs[0].x}`)
      // Standing on a block that is down, facing a wall (so it would lie at the hero's feet): none is set.
      if (up) return
      const walled = worldOf({ '7,4': t, '7,3': '#' })
      const d = game(walled, side, 7.5, 4.5, 'up')
      Object.assign(d.inv, { bombBag: true, bombs: 3, selected: 'bombs' })
      const events = run(walled, d, 1, { bPress: true })
      assert.deepEqual([d.map.bombs.length, d.inv.bombs], [0, 3], w)
      assert.ok(events.some(e => e.type === 'error'), w)
    })
  })
})

// ---- the turn -----------------------------------------------------------------------------------------------

describe('the turn', () => {
  it('is refused on or touching a rising block, granted beside it, and a fall comes back beside one that rose', () => {
    for (const [t, side] of [['□', 'iso'], ['◇', 'flat']]) {
      const to = side === 'iso' ? 'flat' : 'iso'
      const world = worldOf({ '7,4': t })
      for (const [x, y] of [[7.5, 4.5], [7 - 0.33, 4.5]]) {
        const s = game(world, side, x, y)
        const was = JSON.stringify([s.view, s.map.version, s.map.tiles, s.flags, s.hero])
        assert.equal(Z.setViewRule(s, to), false, `${x},${y}`)
        assert.equal(JSON.stringify([s.view, s.map.version, s.map.tiles, s.flags, s.hero]), was, 'and nothing changes')
        // The same side is always granted.
        assert.equal(Z.setViewRule(s, side), true)
      }
      for (const [x, y] of [[7 - 0.35, 4.5], [6.7, 3.7]]) {
        const s = game(world, side, x, y)
        const v = s.map.version
        assert.equal(Z.setViewRule(s, to), true, `${x},${y}`)
        assert.equal(s.view, to)
        assert.ok(s.map.version > v, 'the pictures are made again')
        assert.ok(!inSolid(world, s), `${x},${y}`)
      }
    }
    const world = worldOf({ '7,4': '◇', '9,4': 'O' })
    const s = game(world, 'iso', 9.5, 4.5)
    s.hero.safe = { x: 7.5, y: 4.5 }
    s.hero.act = 'fall'
    s.hero.actT = 1
    run(world, s, 1, {})
    assert.ok(!inSolid(world, s), 'a fall comes back beside the spot')
  })

  it('never leaves Luna in a block that rose on her trail, and leaves her where she is when her way is open', () => {
    /** Is Luna (a point: she has no collision) in a block that is up? */
    const lunaIn = s => Z.blockUp(at(s, Math.floor(s.luna.x), Math.floor(s.luna.y)), s.view)
    for (const [t] of BLOCKS) {
      const side = t === '□' ? 'iso' : 'flat'
      const to = side === 'iso' ? 'flat' : 'iso'
      // Just past the block (the point she walks to lies in it), and further off; at once, and after standing a while.
      for (const [toY, wait] of [[3.66, 30], [3.0, 4], [1.9, 40]]) {
        const world = worldOf({ '7,4': t })
        const s = game(world, side, 7.5, 6.5, 'up')
        s.luna = { x: 7.5, y: 7.6, dir: 'up', walkT: 0, trail: [{ x: 7.5, y: 7.6 }, { x: 7.5, y: 6.5 }], psi: 0 }
        for (let i = 0; i < 200 && s.hero.y > toY; i++) run(world, s, 1, { move: { x: 0, y: -Math.min(1, (s.hero.y - toY) * 6 + 0.1) } })
        run(world, s, wait, {})
        if (toY === 3.66) assert.deepEqual([Math.floor(s.luna.x), Math.floor(s.luna.y)], [7, 4], 'she is on the block as it lies')
        assert.equal(Z.setViewRule(s, to), true)
        const clear = () => assert.ok(!lunaIn(s), `${t} from ${toY} after ${wait}: ${s.luna.x},${s.luna.y}`)
        clear()
        assert.ok(s.luna.trail.every(p => !Z.blockUp(at(s, Math.floor(p.x), Math.floor(p.y)), s.view)), 'no point of the trail lies in a block')
        for (const move of [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]) run(world, s, 40, { move }, clear)
      }
    }
    const world = worldOf({ '7,4': '◇' })
    const s = game(world, 'flat', 3.5, 4.5)
    s.luna = { x: 2.2, y: 4.5, dir: 'right', walkT: 0, trail: [{ x: 2.2, y: 4.5 }, { x: 3.5, y: 4.5 }], psi: 0 }
    assert.equal(Z.setViewRule(s, 'iso'), true)
    assert.deepEqual([s.luna.x, s.luna.y, s.luna.trail.length], [2.2, 4.5, 2])
  })

  it('opens gates and raises chests by view (for good), chooses what is said, and saves no view', () => {
    const marks = {
      g: { ent: { t: 'gate', open: { view: 'flat' } } },
      c: { ent: { t: 'chest', id: 'fix.late', item: 'bits5', appear: { view: 'flat' } } },
      n: { ent: { t: 'npc', id: 'who', look: 'keeper', talk: [{ when: { view: 'flat' }, lines: ['FLAT.'] }, { lines: ['DEEP.'] }] } },
      S: { ent: { t: 'sign', lines: ['DEEP SIGN.'], alt: { when: { view: 'flat' }, lines: ['FLAT SIGN.'] } } },
    }
    const gated = () => { const w = worldOf({}, marks); w.maps.fix.rows = rows({ '2,9': '@', '5,2': 'g', '9,2': 'c', '4,6': 'n', '8,6': 'S' }); return w }
    for (const side of SIDES) {
      const w = gated()
      const s = game(w, side, 2.5, 8.5)
      run(w, s, 3, {})
      assert.equal(!!s.flags['gate:fix.5,2'], side === 'flat')
      assert.equal(!!s.flags['appear:fix.late'], side === 'flat')
      // For good: turned away and back, and loaded again, what opened stays open.
      if (side === 'flat') {
        for (const next of ['iso', 'flat', 'iso']) {
          assert.equal(Z.setViewRule(s, next), true)
          run(w, s, 3, {})
          assert.deepEqual([at(s, 5, 2), at(s, 9, 2)], ['.', '$'], `turned to ${next}`)
          assert.ok(s.flags['gate:fix.5,2'] && s.flags['appear:fix.late'])
        }
        Z.enterMap(w, s, 'fix', 'start', [])
        assert.deepEqual([s.view, at(s, 5, 2), at(s, 9, 2)], ['iso', '.', '$'])
      }
      for (const [x, y, flat, deep] of [[4.5, 7.3, 'FLAT.', 'DEEP.'], [8.5, 7.3, 'FLAT SIGN.', 'DEEP SIGN.']]) {
        const t = game(w, side, x, y, 'up')
        run(w, t, 1, { aPress: true })
        assert.deepEqual(t.dialog?.lines, [side === 'flat' ? flat : deep])
      }
    }
    // The view is saved nowhere: a save made on Side B opens on Side A ('flat'), as a new game does.
    const s = Z.createGame(TURN, { seed: 1 })
    assert.deepEqual([s.view, s.map.view], ['flat', 'flat'])
    s.inv.sword = true
    assert.equal(Z.setViewRule(s, 'iso'), true)
    assert.equal(s.map.view, 'iso')
    const save = Z.toSave(s)
    assert.ok(!('view' in save))
    assert.doesNotMatch(JSON.stringify(save), /"view"|"flat"|"iso"/)
    const again = Z.createGame(TURN, { save: Z.parseSave({ ...JSON.parse(JSON.stringify(save)), view: 'iso' }) })
    assert.deepEqual([again.map.id, again.view], ['turnroom', 'flat'])
  })
})

describe('the validator on a map with view blocks', () => {
  const line = (y, t) => Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`${i + 1},${y}`, t]))
  const chest = { c: { ent: { t: 'chest', id: 'fix.chest', item: 'bits5' } } }
  const check = (at, marks = {}, extra = {}) => { const w = worldOf(at, marks, extra); return Z.validateWorld(w) }

  /**
   * Where the hook is the only way across: a corridor north out of the room, water in it, `mid` in the chain's path
   * between two stretches of water (`near`: the one before the landing), a post at its end and the chest beside the
   * landing. Walking stops at the first water whatever the view.
   */
  function strait(mid, { near = '~', post = '|' } = {}) {
    const walls = Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap(y => Array.from({ length: 14 }, (_, i) => [`${i + 1},${y}`, '#'])))
    return { ...walls, '5,6': '.', '5,5': '~', '5,4': mid, '5,3': near, '5,2': '.', '5,1': post, '6,2': '.', '7,2': 'c' }
  }
  const LOST = ['fix: chest at 7,2 is unreachable']

  it('walks the routes in both states: a chest no turning reaches is named, and the hook\'s crossing agrees with a played game', () => {
    assert.deepEqual(check({ ...line(4, '◇'), ...line(7, '□'), '5,2': 'c' }, chest), [])
    // A row that is a wall one way only is no wall.
    assert.deepEqual(check({ ...line(4, '◇'), '5,2': 'c' }, chest), [])
    // Two rows with nowhere to turn between them.
    assert.deepEqual(check({ ...line(4, '◇'), ...line(5, '□'), '5,2': 'c' }, chest), ['fix: chest at 5,2 is unreachable'])
    // Where the hook is the only way across: over a block that is down, not through a wall, not past one of each.
    for (const [t] of BLOCKS) assert.deepEqual(check(strait(t), chest), [], t)
    assert.deepEqual(check(strait('#'), chest), LOST)
    assert.deepEqual(check(strait('◇', { near: '□' }), chest), LOST)
    // And the game agrees: across in the view where the block is down, not in the other.
    for (const [t] of BLOCKS) {
      for (const side of SIDES) {
        const world = worldOf(strait(t), chest)
        const s = game(world, side, 5.5, 6.5, 'up')
        Object.assign(s.inv, { hook: true, selected: 'hook' })
        run(world, s, 90, { bPress: true })
        assert.ok(upIn(t, side) ? s.hero.y === 6.5 : s.hero.y < 2.6, `${t} in ${side}: ${s.hero.y}`)
      }
    }
    // An entry or a landing must be floor in both views, and a map with view blocks must allow both.
    assert.deepEqual(check({ '9,6': '□' }, {}, { entries: { back: { x: 9.5, y: 6.5, dir: 'down' } } }), ["fix: entry back lands on 9,6 ('□'), which is not free in both views"])
    assert.deepEqual(check({ '9,6': '□' }, {}, { kind: 'side' }).filter(p => /cassette/.test(p)), ["fix: has a view block at 9,6 ('□') but is a side view, where the cassette stays on Side A"])
  })
})

// ---- a room of them ----------------------------------------------------------------------------------------

/** Three steps northwards: a diamond row, a square row, a stagger of both to the chest. And east of it, a beam: turning
 * the mirror sends it into the prism behind the fence, left across a `◇` and right across a `□`. */
const TURN_ROWS = [
  '################################',
  '#.....◇..########.u..◇.π.□..v..#',
  '#.....◇..□..9####.FFFFFFFFFFFF.#',
  '#.....###□...####..............#',
  '#.....###########...□.....◇.####',
  '#□□□□□□□□□□□□□□##...□.....◇.#..#',
  '#.......................□.E.#8.#',
  '#.......................◇...#..#',
  '#◇◇◇◇◇◇◇◇◇◇◇◇◇◇##......μ...k#GX#',
  '#..............##...◇.....□....#',
  '#.......@......##..............#',
  '################################',
]
const turnWorld = () => ({
  start: { map: 'turnroom', entry: 'start' },
  maps: {
    turnroom: {
      id: 'turnroom', name: 'THE TURN ROOM', kind: 'dungeon', track: 'dungeon', resume: true, cell: { w: 16, h: 12 },
      rows: TURN_ROWS, cells: { '1,0': { homeBlocks: true } },
      marks: {
        '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
        '9': { ent: { t: 'chest', id: 'turnroom.prize', item: 'bits20' } },
        k: { tile: 'β', ent: { t: 'emitter', dir: 'left' } },
        u: { tile: 'ρ', ent: { t: 'receiver', flag: 'turnroom.left' } },
        v: { tile: 'ρ', ent: { t: 'receiver', flag: 'turnroom.right' } },
        G: { tile: 'X', ent: { t: 'gate', open: { flags: ['turnroom.left', 'turnroom.right'] } } },
        '8': { ent: { t: 'chest', id: 'turnroom.beam', item: 'bits50' } },
        E: { tile: 'I', ent: { t: 'enemy', kind: 'eye' } },
      },
    },
  },
})
let TURN
before(() => { TURN = turnWorld() })

describe('a room of view blocks', () => {
  const start = (side) => {
    const s = Z.createGame(TURN, { seed: 11 })
    s.inv.sword = true
    assert.equal(Z.setViewRule(s, side), true)
    return s
  }
  const other = side => (side === 'iso' ? 'flat' : 'iso')

  /** A scripted player: walk straight to (x, y) with the stick. True when there. */
  function walkTo(s, x, y, watch) {
    let still = 0
    for (let i = 0; i < 600; i++) {
      const dx = x - s.hero.x
      const dy = y - s.hero.y
      const d = Math.hypot(dx, dy)
      if (d < 0.06) return true
      const m = Math.min(1, d / 0.12)
      const was = [s.hero.x, s.hero.y]
      Z.stepGame(TURN, s, 1 / 60, inp(s.mode === 'play' ? { move: { x: (dx / d) * m, y: (dy / d) * m } } : {}))
      watch?.()
      still = Math.hypot(s.hero.x - was[0], s.hero.y - was[1]) < 1e-4 ? still + 1 : 0
      if (still > 10) return false
    }
    return false
  }
  /** The way through, as waypoints, and the side each leg north of it needs. */
  const ROUTE = [
    { x: 7.5, y: 9.5 },
    { x: 7.5, y: 6.9, need: 'flat' }, // over the diamond row
    { x: 3.5, y: 6.5 },
    { x: 3.5, y: 3.5, need: 'iso' }, // over the square row
    { x: 4.5, y: 1.9 },
    { x: 7.9, y: 1.9, need: 'flat' }, // over the stagger's diamonds
    { x: 8.5, y: 2.5 },
    { x: 11.35, y: 2.5, need: 'iso' }, // over its squares
  ]
  function openChest(s) {
    s.hero.dir = 'right'
    Z.stepGame(TURN, s, 1 / 60, inp({ aPress: true, a: true }))
    return !!s.flags['chest:turnroom.prize']
  }

  it('validates, and is solved by a scripted player from either view', () => {
    assert.deepEqual(Z.validateWorld(TURN), [])
    // Solved by a scripted player: four turns from the isometric view, three from the 8-bit one, twenty bits.
    // Arriving in the isometric view the diamonds stand: they must turn at once. In the 8-bit view the squares come next.
    assert.ok(!walkTo(start('iso'), 8.5, 7.5), 'the diamonds stand')
    const t = start('flat')
    assert.ok(walkTo(t, 8.5, 6.5), 'in the 8-bit view they are floor')
    assert.ok(!walkTo(t, 8.5, 3.5), 'and the squares come next')
    for (const from of SIDES) {
      const s = start(from)
      let turns = 0
      for (const p of ROUTE) {
        if (p.need && s.view !== p.need) { assert.equal(Z.setViewRule(s, p.need), true, `${from}: turning to ${p.need} at ${s.hero.x},${s.hero.y}`); turns++ }
        assert.ok(walkTo(s, p.x, p.y, () => assert.ok(!inSolid(TURN, s))), `${from}: stuck at ${s.hero.x},${s.hero.y} for ${p.x},${p.y}`)
      }
      assert.equal(openChest(s), true, from)
      assert.equal(s.get?.item, 'bits20')
      assert.equal(s.inv.bits, 20)
      assert.equal(turns, from === 'iso' ? 4 : 3, from)
    }
  })

  it('never holds the hero inside a block, with the turn pressed at random while they walk it from either view', () => {
    // One seeded walk: toward the waypoints of the way through and back again, the stick wandering, a roll now and
    // then, and the turn pressed at random. A failure names the seed: `TURN_SEED=<n>` runs that walk again.
    const first = Number(process.env.TURN_SEED ?? 99)
    let seed = first
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647 }
    const there = [...ROUTE, ...ROUTE.slice(0, -1).reverse()]
    for (const from of SIDES) {
      const s = start(from)
      let goal = 0
      let stick = { x: 0, y: -1 }
      let granted = 0
      let refused = 0
      let north = 12
      const reached = new Set()
      for (let i = 0; i < 6000; i++) {
        const p = there[goal % there.length]
        if (Math.hypot(p.x - s.hero.x, p.y - s.hero.y) < 0.5) { reached.add(goal % there.length); goal++ }
        if (i % 12 === 0) {
          const a = rnd() < 0.7 ? Math.atan2(p.y - s.hero.y, p.x - s.hero.x) + (rnd() - 0.5) : rnd() * Math.PI * 2
          stick = { x: Math.cos(a), y: Math.sin(a) }
        }
        if (rnd() < 0.08) { if (Z.setViewRule(s, other(s.view))) granted++; else refused++ }
        // (Not out of the door: no step further south near it, and no roll.)
        const door = s.hero.y > 9.4
        const move = s.hero.y > 10 ? { x: stick.x, y: -Math.abs(stick.y) } : stick
        const roll = rnd() < 0.02 && !door
        Z.stepGame(TURN, s, 1 / 60, inp(s.mode === 'play' ? { move, rollPress: roll, aPress: rnd() < 0.02 } : { aPress: i % 20 === 0 }))
        north = Math.min(north, s.hero.y)
        if (s.map.id !== 'turnroom') assert.fail(`TURN_SEED=${first}: from ${from} the walk left the room at frame ${i}`)
        if (inSolid(TURN, s)) assert.fail(`TURN_SEED=${first}: from ${from}, frame ${i}, the hero is inside a block at ${s.hero.x},${s.hero.y} in ${s.view}`)
      }
      // The walk means something: hundreds of presses, both answers, and past both rows and the stagger.
      const said = `TURN_SEED=${first}: from ${from}, ${granted} granted, ${refused} refused, north to ${north.toFixed(1)}, ${reached.size} waypoints`
      assert.ok(granted + refused > 300 && granted > 100 && refused > 20 && north < 3, said)
    }
  })

  it('lets light obey the view too: mirror + dual-view beam receivers open the vault while view blocks shield from the eye turret', () => {
    const s = start('flat')
    // Cross the diamond row in 8-bit and walk through the east doorway into cell 1,0.
    assert.ok(walkTo(s, 7.5, 6.5))
    assert.ok(walkTo(s, 17.5, 6.5))
    for (let i = 0; i < 60 && s.scroll; i++) Z.stepGame(TURN, s, 1 / 60, inp())
    assert.equal(s.zoneIndex, 1, 'in the room to the east')
    // Before turning the mirror at (23, 8): beam bounces south into the wall, neither receiver is lit, gate stays shut.
    run(TURN, s, 5, {})
    assert.ok(!s.flags['turnroom.left'] && !s.flags['turnroom.right'])
    assert.equal(at(s, 29, 8), 'X', 'vault gate starts shut')
    // Eye turret at (26.5, 6.5) is shielded west along row 6 by □ at (24, 6) in 8-bit, and sees through it in iso;
    // ◇ at (24, 7) does the reverse (rays start just outside the statue's own I tile).
    assert.equal(Z.lineClear(TURN, s.map, 25.9, 6.5, 22.5, 6.5), false, '□ shields row 6 in 8-bit')
    assert.equal(Z.lineClear(TURN, s.map, 25.9, 6.9, 23.5, 7.6), true, '◇ is down in 8-bit')
    assert.equal(Z.setViewRule(s, 'iso'), true)
    assert.equal(Z.lineClear(TURN, s.map, 25.9, 6.5, 22.5, 6.5), true, '□ is down in iso')
    assert.equal(Z.lineClear(TURN, s.map, 25.9, 6.9, 23.5, 7.6), false, '◇ shields the mirror lane in iso')
    // Walk to the mirror at (23, 8) and turn it from μ to ν with the blade (invuln guards the scripted walk).
    Object.assign(s.hero, { x: 22.5, y: 8.5, dir: 'right', invuln: 5 })
    run(TURN, s, 12, { aPress: true, a: true })
    assert.equal(at(s, 23, 8), 'ν', 'mirror turned toward the prism')
    // In iso, □ lowers so the east receiver lights while ◇ keeps the west receiver dark; gate stays shut.
    run(TURN, s, 6, {})
    assert.equal(!!s.flags['turnroom.right'], true, 'east receiver lit in iso')
    assert.equal(!!s.flags['turnroom.left'], false, 'west receiver blocked by ◇ in iso')
    assert.equal(at(s, 29, 8), 'X', 'gate waits for both receivers')
    // Flip to 8-bit: ◇ lowers, west receiver lights, and the vault gate opens.
    assert.equal(Z.setViewRule(s, 'flat'), true)
    run(TURN, s, 6, {})
    assert.equal(!!s.flags['turnroom.left'], true, 'west receiver lit in 8-bit')
    assert.equal(at(s, 29, 8), '.', 'vault gate opened')
    // Claim the 50-bit chest inside the vault.
    Object.assign(s.hero, { x: 29.5, y: 7.4, dir: 'up', invuln: 5 })
    run(TURN, s, 2, { aPress: true, a: true })
    assert.ok(s.flags['chest:turnroom.beam'], 'vault chest opened')
    assert.equal(s.inv.bits, 50)
  })
})

// ---- the moment of the turn ---------------------------------------------------------------------------------

describe('the moment of a turn', () => {
  /** The renderer's turn, as the shell reads it. */
  const state = (t, dark = false) => ({ id: t.id, k: t.k, turning: t.turning, dark })

  it('keeps Paper Theatre decoupled from Cassette Polarity so V / Cassette flips SIDE A ↔ SIDE B cleanly with STAND CLEAR', async () => {
    // Paper Theatre (`paper`) has no iso engine in the round, so `ruleLoose` is true and `ruleMove` never clobbers `s.view`.
    assert.equal(Z.ruleLoose(false, [{ engine: 'paper' }]), true)
    assert.equal(typeof Z.ENGINE_LOADERS.paper, 'function')
    const views = new Set(['paper'])
    const t = Z.createTurn(id => views.has(id), 0.7)
    t.set('paper', true)
    t.step(1 / 60)
    assert.equal(t.id, 'paper')
    const s = Z.createGame(TURN, { seed: 2 })
    assert.equal(s.view, 'flat')
    for (const side of SIDES) {
      assert.equal(Z.setViewRule(s, side), true)
      assert.equal(Z.ruleMove(s, state(t), true), null)
    }
    // Standing on a down diamond block (`◇`) in SIDE A ('flat') refuses flipping to SIDE B ('iso').
    assert.equal(Z.setViewRule(s, 'flat'), true)
    Object.assign(s.hero, { x: 7.5, y: 8.5 })
    assert.equal(Z.setViewRule(s, 'iso'), false)
    assert.equal(s.view, 'flat')
    assert.ok(!inSolid(TURN, s))
  })
})

// ---- the pictures -------------------------------------------------------------------------------------------

describe('the blocks\' pictures', () => {
  /** A down block's outline is paler in the isometric picture, which also lays a shade under it. */
  const floorInk = face => (face === 'iso' ? Z.BLOCK_INK.floorTurned : Z.BLOCK_INK.floor)
  /** Where the cyan lies, as the screen shows it: straight down, or in the isometric picture's own measure. */
  function onScreen(shape, up, face) {
    const px = Z.viewBlockPixels(shape, up, face)
    const ink = up ? Z.BLOCK_INK.cut : floorInk(face)
    const pts = []
    px.forEach((c, i) => {
      if (c !== ink) return
      const u = (i % 16) + 0.5
      const v = Math.floor(i / 16) + 0.5
      pts.push(face === 'flat' ? [u, v] : [u - v, (u + v) / 2])
    })
    return pts
  }
  /** How much of the way into the corners of its box a shape reaches: near 1 a square, near a half a diamond. */
  function cornered(pts) {
    const xs = pts.map(p => p[0])
    const ys = pts.map(p => p[1])
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const w = (Math.max(...xs) - Math.min(...xs)) / 2
    const h = (Math.max(...ys) - Math.min(...ys)) / 2
    return Math.max(...pts.map(([x, y]) => Math.min(Math.abs(x - cx) / w, Math.abs(y - cy) / h)))
  }

  it('tells a square from a diamond by shape on screen, up as stone with a cut and down as an outline, in both pictures', () => {
    for (const face of SIDES) {
      for (const up of [true, false]) {
        const square = cornered(onScreen('square', up, face))
        const diamond = cornered(onScreen('diamond', up, face))
        assert.ok(square > 0.82, `square ${face} up ${up}: ${square}`)
        assert.ok(diamond < 0.68, `diamond ${face} up ${up}: ${diamond}`)
      }
    }
    for (const [, shape] of BLOCKS) {
      for (const face of SIDES) {
        const up = Z.viewBlockPixels(shape, true, face)
        const down = Z.viewBlockPixels(shape, false, face)
        assert.ok(up.every(c => c !== null))
        assert.ok(up.includes(Z.BLOCK_INK.cut) && up.includes(Z.BLOCK_INK.top))
        const inks = face === 'iso' ? [floorInk(face), Z.BLOCK_INK.shade, null] : [floorInk(face), null]
        assert.deepEqual([...new Set(down)].sort(), inks.sort())
        assert.ok(down.filter(c => c === floorInk(face)).length < 80, 'an outline, not a slab')
      }
    }
  })
})

describe('Side B unlock, save backfill, and Then-Bridges', () => {
  it('unlocks Side B via THE B-SIDE key item and gates deck TURN_HINT until earned', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1 })
    assert.equal(s.view, 'flat')
    assert.equal(Z.hasSideB(s), false)
    // Whisper Woods deck stays mysterious before item:cassette (no TURN_HINT).
    const deck = Z.mapInfo(Z.WORLD, 'overworld').marks.find(m => m.ent.t === 'deck')
    assert.ok(deck)
    s.map.enemies = []
    Object.assign(s.hero, { x: deck.x + 0.5, y: deck.y + 1.4, dir: 'up' })
    Z.stepGame(Z.WORLD, s, 1 / 60, { move: { x: 0, y: 0 }, a: true, aPress: true, bPress: false, cycle: false, autoFace: false })
    assert.ok(s.dialog?.lines?.length > 0, 'deck speaks on Side A')
    assert.ok(!s.dialog.lines.some(l => l.includes('{VIEW}')), `unexpected TURN_HINT before unlock: ${s.dialog.lines.join(' / ')}`)
    s.dialog = null
    s.mode = 'play'
    // Granting THE B-SIDE sets item:cassette, leaves B slot untouched, and enables TURN_HINT.
    Z.grant(s, 'cassette')
    assert.equal(Z.hasSideB(s), true)
    assert.equal(s.inv.selected, null)
    assert.deepEqual(Z.itemText(s, 'cassette')[0], 'YOU GOT THE B-SIDE!')
    Z.stepGame(Z.WORLD, s, 1 / 60, { move: { x: 0, y: 0 }, a: true, aPress: true, bPress: false, cycle: false, autoFace: false })
    assert.ok(s.dialog?.lines?.some(l => l.includes('{VIEW}')), `expected TURN_HINT after unlock: ${s.dialog?.lines?.join(' / ')}`)
  })

  it('backfills item:cassette on veteran saves only, never on early Act 1 saves', () => {
    const base = Z.createGame(Z.WORLD, { seed: 1 })
    base.inv.sword = true
    base.inv.bombBag = true
    const raw = JSON.parse(JSON.stringify(Z.toSave(base)))
    const early = Z.parseSave(raw)
    assert.ok(early && !early.flags.includes('item:cassette'), 'early Act 1 save stays locked on Side A')
    const cases = [
      { label: 'boss', patch: { flags: ['boss'] } },
      { label: 'gateShut', patch: { flags: ['gateShut'] } },
      { label: 'prism', patch: { inv: { ...raw.inv, prism: true } } },
      { label: 'seen:paperwood', patch: { flags: ['seen:paperwood'] } },
      { label: 'in paperwood', patch: { map: 'paperwood', entry: 'camp' } },
      { label: 'deck flag', patch: { flags: ['deck.whisper'] } },
    ]
    for (const { label, patch } of cases) {
      const read = Z.parseSave({ ...raw, ...patch })
      assert.ok(read && read.flags.includes('item:cassette'), `${label}: expected item:cassette backfill`)
    }
  })

  it('keeps Side-B Then-Bridges solid only on Side B and blocks flipping back while standing on them', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'wildwood', entry: 'bridge' } })
    const { w } = s.map
    const pier = [43 * w + 30, 43 * w + 31]
    // Side A: ruined bridge is a pit.
    assert.equal(s.view, 'flat')
    for (const i of pier) assert.equal(s.map.tiles[i], 'O')
    // Flip to Side B: Then-Bridge becomes solid ground immediately.
    assert.equal(Z.setViewRule(s, 'iso'), true)
    for (const i of pier) assert.notEqual(s.map.tiles[i], 'O')
    // Standing on the Then-Bridge refuses flipping back to Side A and reports the exact tile.
    Object.assign(s.hero, { x: 30.5, y: 43.5 })
    assert.deepEqual(Z.blockedViewTile(Z.WORLD, s, 'flat'), { x: 30, y: 43 })
    assert.equal(Z.setViewRule(s, 'flat'), false)
    assert.equal(s.view, 'iso')
    // Step back onto solid shore: flip to Side A succeeds and the bridge turns back to a pit.
    Object.assign(s.hero, { x: 32.5, y: 43.5 })
    assert.equal(Z.blockedViewTile(Z.WORLD, s, 'flat'), null)
    assert.equal(Z.setViewRule(s, 'flat'), true)
    for (const i of pier) assert.equal(s.map.tiles[i], 'O')
  })

  it('solves all three upgraded Act 1-2 Kishotenketsu Side-B puzzles cleanly (Shrine airlock, Lab 1 inverted airlock, Deep Lab Ketsu vault)', () => {
    const walkOpen = (s, tx, ty) => {
      assert.ok(P.path(s, tx, ty), `${s.map.id} (${s.view}) should reach (${tx},${ty})`)
      P.walkTo(s, tx, ty)
      P.settle(s)
    }
    const openFacing = (s, dir) => {
      s.hero.dir = dir
      Z.stepGame(Z.WORLD, s, 1 / 60, { ...Z.NO_INPUT, a: true, aPress: true })
      P.settle(s)
      for (let k = 0; k < 20 && s.mode !== 'play'; k++) Z.stepGame(Z.WORLD, s, 0.25, { ...Z.NO_INPUT, a: true, aPress: true })
    }

    // 1. KI — Shrine Hub (1,2): □ entry (26..27,27) → 2×2 airlock (26..27,25..26) → ◇ (28,25..26) → Heart Piece at (29,25).
    {
      const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'shrine', entry: 'start' } })
      s.mode = 'play'; s.dialog = null; s.flags['item:cassette'] = true; s.map.enemies = []
      Object.assign(s.hero, { x: 26.5, y: 28.5 })
      assert.equal(P.path(s, 26, 26), null, 'Shrine airlock blocked by □ on Side A')
      assert.equal(Z.setViewRule(s, 'iso'), true)
      walkOpen(s, 26, 26)
      assert.equal(P.path(s, 29, 26), null, '◇ rises inside Shrine airlock on Side B')
      assert.equal(Z.setViewRule(s, 'flat'), true)
      walkOpen(s, 29, 26)
      openFacing(s, 'up')
      assert.ok(s.flags['chest:shrine.sideb'], 'claimed Shrine Side-B Heart Piece')
      // Exit back out cleanly.
      walkOpen(s, 26, 26)
      assert.equal(Z.setViewRule(s, 'iso'), true)
      walkOpen(s, 26, 28)
    }

    // 2. TEN — Horizon Lab Stairs (2,2): inverted ◇ outer (38,33..34) → airlock (36..37,33..34) → □ inner (35,33..34) → Heart Piece (34,33).
    {
      const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'lab1', entry: 'start' } })
      s.mode = 'play'; s.dialog = null; s.flags['item:cassette'] = true; s.map.enemies = []
      Object.assign(s.hero, { x: 40.5, y: 33.5 })
      // Side A: enter freely through lowered ◇ into airlock, but □ blocks the chest.
      walkOpen(s, 36, 33)
      assert.equal(P.path(s, 34, 34), null, 'Lab 1 chest blocked by □ on Side A')
      // Flip to Side B inside the airlock: ◇ snaps shut behind hero, □ drops ahead!
      assert.equal(Z.setViewRule(s, 'iso'), true)
      assert.equal(P.path(s, 40, 33), null, '◇ seals airlock behind hero on Side B')
      walkOpen(s, 34, 34)
      openFacing(s, 'up')
      assert.ok(s.flags['chest:lab1.sideb'], 'claimed Horizon Lab Side-B Heart Piece')
      // Flip back to Side A in the airlock to exit cleanly through ◇.
      walkOpen(s, 36, 33)
      assert.equal(Z.setViewRule(s, 'flat'), true)
      walkOpen(s, 40, 33)
    }

    // 3. KETSU — Deep Lab Supply (2,2): □ (40,33) + Then-Bridge (41,33) → safe island (42..43,32..34) → ◇ (44,32..34) → Heart Piece (45,33).
    {
      const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'deep2', entry: 'down' } })
      s.mode = 'play'; s.dialog = null; s.flags['item:cassette'] = true; s.map.enemies = []
      const bridgeIdx = 33 * s.map.w + 41
      assert.equal(s.map.tiles[bridgeIdx], 'O', 'Deep Lab chasm is pit on Side A')
      Object.assign(s.hero, { x: 38.5, y: 33.5 })
      assert.equal(P.path(s, 42, 33), null, 'blocked by □ + pit on Side A')
      assert.equal(Z.setViewRule(s, 'iso'), true)
      assert.notEqual(s.map.tiles[bridgeIdx], 'O', 'Then-Bridge snaps across chasm on Side B')
      // Standing on the Then-Bridge refuses flipping back to Side A.
      Object.assign(s.hero, { x: 41.5, y: 33.5 })
      assert.equal(Z.setViewRule(s, 'flat'), false, 'refuses flip on Deep Lab Then-Bridge')
      Object.assign(s.hero, { x: 38.5, y: 33.5 })
      walkOpen(s, 42, 33)
      assert.equal(P.path(s, 45, 32), null, '◇ rises on Side B before Deep Lab Heart Piece')
      assert.equal(Z.setViewRule(s, 'flat'), true)
      assert.equal(s.map.tiles[bridgeIdx], 'O', 'Then-Bridge vanishes behind hero on Side A')
      walkOpen(s, 45, 32)
      openFacing(s, 'down')
      assert.ok(s.flags['chest:deep2.sideb'], 'claimed Deep Lab Side-B Heart Piece')
      // Exit cleanly back over the restored Then-Bridge.
      walkOpen(s, 42, 33)
      assert.equal(Z.setViewRule(s, 'iso'), true)
      walkOpen(s, 38, 33)
    }
  })
})
