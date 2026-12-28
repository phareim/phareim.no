// The Paperwood and what lies under it (docs/worlds/paperwood.md), with the real step function: tape across a gap that
// is ground while it is taut and stops every move the hero has while it is slack; the wood from each of its gates, in the
// order it means to be taken, down to the ending; what a save carries of it; and what the validator refuses.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

let Z, P
before(async () => { Z = await load(); P = walker(Z) })

const DT = 1 / 60
const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const step = (s, i = inp()) => Z.stepGame(Z.WORLD, s, DT, i)

/** A hero with the blade and everything he may have brought, on `map` at `entry`, on Side A. */
function hero(map, entry, items = []) {
  const s = Z.createGame(Z.WORLD, { seed: 3, at: { map, entry } })
  Object.assign(s.inv, { sword: true, disc: true, hook: true, bombBag: true, bombs: 10, arts: ['artHop'], stomp: true })
  for (const f of ['item:sword', 'item:disc', 'item:hook', 'item:bombBag', 'item:cassette', ...items.map(i => `item:${i}`)]) s.flags[f] = true
  Z.enterMap(Z.WORLD, s, map, entry, [])
  s.dialog = null
  s.mode = 'play'
  s.hero.auto = null
  Z.setViewRule(s, 'flat')
  return s
}

describe('the ways in', () => {
  it('sets nobody down inside a person or a wall', () => {
    for (const map of ['paperwood', 'bindery', 'understory']) {
      for (const id of Object.keys(Z.mapInfo(Z.WORLD, map).entries)) {
        const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => {
          const s = hero(map, id)
          const at = { ...s.hero }
          for (let k = 0; k < 20 && s.map.id === map; k++) { step(s, inp({ move: { x, y } })); if (s.mode === 'dialog') Object.assign(s, { dialog: null, mode: 'play' }) }
          return s.map.id !== map || Math.hypot(s.hero.x - at.x, s.hero.y - at.y) > 0.5
        })
        assert.ok(free, `he can walk away from ${map} ${id}`)
      }
    }
  })

  it('takes him through a stair once for one push, whatever stands beside where he comes out', () => {
    const s = hero('spine', 'bottom')
    s.flags['spine.foot'] = s.flags['under.landing.seen'] = true
    const seen = [s.map.id]
    for (let k = 0; k < 600; k++) {
      step(s, inp({ move: { x: -1, y: 0 } }))
      if (s.map.id !== seen.at(-1)) seen.push(s.map.id)
    }
    assert.deepEqual(seen, ['spine', 'understory'])
    // Let go and pushed the other way and back, it takes him.
    for (let k = 0; k < 10; k++) step(s)
    for (let k = 0; k < 120 && s.map.id === 'understory'; k++) step(s, inp({ move: { x: 1, y: 0 } }))
    for (let k = 0; k < 120 && s.map.id === 'understory'; k++) step(s, inp({ move: { x: -1, y: 0 } }))
    assert.equal(s.map.id, 'spine')
  })
})

describe('the lip of a drop', () => {
  it('lets him walk along it and stop at it, warned, from every side; takes him by his feet when he goes on', () => {
    const sides = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
    const seen = new Set()
    for (const map of ['paperwood', 'wildwood', 'understory', 'lab1']) {
      const m = hero(map, Object.keys(Z.mapInfo(Z.WORLD, map).entries)[0]).map
      const free = (x, y) => !Z.circleBlocked(Z.WORLD, m, x + 0.5, y + 0.5, 0.34, 'hero') && '.,;:#'.includes(m.tiles[y * m.w + x])
      for (const [dir, [dx, dy]] of Object.entries(sides)) {
        // Three tiles of open ground in a row, with the hole along all of them.
        const [ax, ay] = [Math.abs(dy), Math.abs(dx)]
        let at = null
        for (let y = 2; y < m.h - 2 && !at; y++) for (let x = 2; x < m.w - 2 && !at; x++) {
          if ([0, 1, 2].every(k => free(x + ax * k, y + ay * k) && free(x + ax * k - dx, y + ay * k - dy) && m.tiles[(y + ay * k + dy) * m.w + x + ax * k + dx] === 'O')) at = [x, y]
        }
        if (!at) continue
        seen.add(dir)
        const tag = `${map} ${at} ${dir}`
        const start = () => {
          const s = hero(map, Object.keys(Z.mapInfo(Z.WORLD, map).entries)[0])
          s.map.enemies = []
          Object.assign(s.hero, { x: at[0] + 0.5, y: at[1] + 0.5 })
          s.hero.safe = { x: s.hero.x, y: s.hero.y }
          // (The room come into, and what the place has to say, said.)
          for (let k = 0; k < 60; k++) { step(s); if (s.mode === 'dialog') Object.assign(s, { dialog: null, mode: 'play' }) }
          Object.assign(s.hero, { x: at[0] + 0.5, y: at[1] + 0.5, lip: null })
          return s
        }
        const fell = s => s.hero.act === 'fall'
        // Up to it, and let go when the warning comes.
        const s = start()
        for (let k = 0; k < 60 && !s.hero.lip; k++) step(s, inp({ move: { x: dx, y: dy } }))
        assert.equal(s.hero.lip?.dir, dir, `${tag}: he feels it`)
        for (let k = 0; k < 8; k++) step(s, inp({ move: { x: dx, y: dy } }))
        for (let k = 0; k < 30; k++) step(s)
        assert.ok(!fell(s), `${tag}: a step too far is forgiven`)
        // Along it, the stick a little askew.
        for (let k = 0; k < 18; k++) step(s, inp({ move: { x: ax * 0.95 + dx * 0.3, y: ay * 0.95 + dy * 0.3 } }))
        assert.ok(!fell(s), `${tag}: along the lip`)
        assert.ok((s.hero.x - at[0] - 0.5) * ax + (s.hero.y - at[1] - 0.5) * ay > 1, `${tag}: and he got along`)
        // On over it.
        let n = 0
        for (; n < 40 && !fell(s); n++) step(s, inp({ move: { x: dx, y: dy } }))
        assert.ok(fell(s), `${tag}: he falls if he goes on`)
      }
    }
    assert.equal(seen.size, 4)
  })
})

describe('tape over a gap', () => {
  it('holds back every move the hero has while it is slack, and carries him while it is taut', () => {
    // The ground he can walk, as patches that no step connects.
    const patches = (s) => {
      const m = s.map
      const of = new Int32Array(m.w * m.h)
      let n = 0
      const ok = i => !Z.solidTile(Z.WORLD, m, i % m.w, Math.floor(i / m.w), 'hero') && m.tiles[i] !== 'O'
      for (let i = 0; i < of.length; i++) {
        if (of[i] || !ok(i)) continue
        n++
        for (const q = [i]; q.length;) {
          const j = q.pop()
          if (of[j]) continue
          of[j] = n
          for (const [d, e] of [[1, j % m.w < m.w - 1], [-1, j % m.w > 0], [m.w, j + m.w < of.length], [-m.w, j >= m.w]]) if (e && ok(j + d) && !of[j + d]) q.push(j + d)
        }
      }
      return of
    }
    const press = (o) => ({ ...inp(), ...o })
    // What he may try, each a list of [frames, input] with `v` the way over.
    const TRIES = {
      walk: v => [[60, press({ move: v })]],
      roll: v => [[8, press({ move: v })], [1, press({ move: v, rollPress: true })], [50, press({ move: v })]],
      'roll, chop': v => [[8, press({ move: v })], [1, press({ move: v, rollPress: true })], [6, press({ move: v })], [1, press({ move: v, aPress: true, a: true })], [50, press({ move: v })]],
      'roll, hop, cut': v => [[8, press({ move: v })], [1, press({ move: v, rollPress: true })], [8, press({ move: v })], [1, press({ move: v, bPress: true })], [8, press({ move: v })], [1, press({ move: v, aPress: true, a: true })], [50, press({ move: v })]],
      hop: v => [[1, press({ move: v, bPress: true })], [60, press({ move: v })]],
      'hop, roll': v => [[1, press({ move: v, bPress: true })], [14, press({ move: v })], [1, press({ move: v, rollPress: true })], [50, press({ move: v })]],
      chain: v => [0, 1, 2, 3].flatMap(() => [[1, press({ move: v, aPress: true, a: true })], [12, press({ move: v })]]),
      'chain, roll': v => [[1, press({ move: v, aPress: true, a: true })], [6, press({ move: v })], [1, press({ move: v, rollPress: true })], [50, press({ move: v })]],
      hook: v => [[2, press({ move: { x: v.x * 0.1, y: v.y * 0.1 } })], [1, press({ bPress: true })], [70, inp()]],
      thrown: v => [['knock', 1], [40, inp()]],
      'thrown, roll': v => [['knock', 1], [4, press({ move: v })], [1, press({ move: v, rollPress: true })], [50, press({ move: v })]],
    }
    const over = []
    for (const [id, def] of Object.entries(Z.WORLD.maps)) {
      for (const t of def.tapes ?? []) {
        const tag = t.flag ?? `view:${t.view}`
        const s0 = hero(id, Object.keys(Z.mapInfo(Z.WORLD, id).entries)[0])
        if (t.flag && t.invert) s0.flags[t.flag] = true
        if (t.view) Z.setViewRule(s0, t.invert ? t.view : (t.view === 'iso' ? 'flat' : 'iso'))
        Z.enterMap(Z.WORLD, s0, id, s0.entry.entry, [])
        const { w } = s0.map
        const of = patches(s0)
        const near = new Set()
        // (The rim of the whole pit the tape crosses.)
        const pit = new Set(t.at)
        const ends = new Set()
        for (const i of t.at) {
          assert.equal(s0.map.tiles[i], 'O', `${tag}: a pit while it is slack`)
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (of[i + dy * w + dx]) ends.add(of[i + dy * w + dx])
        }
        for (const i of pit) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = i + dy * w + dx
          if (s0.map.tiles[j] === 'O') pit.add(j)
          else if (of[j]) near.add(j)
        }
        for (const from of near) for (const [name, moves] of Object.entries(TRIES)) for (const [vx, vy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
          // (Only from where the pit lies that way.)
          if (s0.map.tiles[from + Math.sign(vy) * w + Math.sign(vx)] !== 'O') continue
          if (t.view && !ends.has(of[from])) continue
          const s = s0
          s.map.enemies = []
          s.mode = 'play'
          s.dialog = null
          Object.assign(s.hero, { x: (from % w) + 0.5 + Math.sign(vx) * 0.45, y: Math.floor(from / w) + 0.5 + Math.sign(vy) * 0.45, hp: s.hero.maxHp, invuln: 9, knock: null, act: 'idle', air: null, swing: null, spin: null, vx: 0, vy: 0, auto: null, hook: null })
          s.hero.safe = { x: (from % w) + 0.5, y: Math.floor(from / w) + 0.5 }
          s.hero.artCool = {}
          s.inv.selected = name === 'hook' ? 'hook' : 'artHop'
          const v = { x: vx, y: vy }
          for (const [n, i] of moves(v)) {
            if (n === 'knock') { s.hero.knock = { vx: vx * 10, vy: vy * 10, t: 0.16 }; continue }
            for (let k = 0; k < n; k++) step(s, i)
          }
          for (let k = 0; k < 40; k++) step(s)
          const at = of[Math.floor(s.hero.y) * w + Math.floor(s.hero.x)]
          if (at && at !== of[from] && (!t.view || ends.has(at))) over.push(`${tag}: ${name} from ${from % w},${Math.floor(from / w)} along ${vx},${vy} lands at ${s.hero.x.toFixed(1)},${s.hero.y.toFixed(1)}`)
        }
        // Taut: he walks over.
        if (t.flag) {
          if (t.invert) delete s0.flags[t.flag]
          else s0.flags[t.flag] = true
          s0.flagsVersion++
        }
        if (t.view) Z.setViewRule(s0, t.invert ? (t.view === 'iso' ? 'flat' : 'iso') : t.view)
        s0.hero.invuln = 1
        step(s0)
        for (const i of t.at) assert.notEqual(s0.map.tiles[i], 'O', `${tag}: ground while it is taut`)
      }
    }
    assert.deepEqual(over, [])
  })
})

/** Where something of a map is: its tile. */
const where = (map, pred) => { const m = Z.mapInfo(Z.WORLD, map).marks.find(v => pred(v.ent)); assert.ok(m, `it is on ${map}`); return m }
/** Walk up to a solid thing at (x, y), face it and press A once. */
function useAt(s, { x, y }) {
  const spot = [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']].find(([dx, dy]) => P.path(s, x + dx, y + dy))
  assert.ok(spot, `a way to ${x},${y} in ${s.map.id} from ${s.hero.x},${s.hero.y}`)
  P.walkTo(s, x + spot[0], y + spot[1])
  P.face(s, spot[2])
  step(s, P.inp({ aPress: true, a: true }))
}
const wind = (s, flag) => { useAt(s, where('paperwood', e => e.t === 'spool' && e.flag === flag)); P.frames(s, 50) }
const reload = (s) => {
  const save = Z.parseSave(JSON.parse(JSON.stringify(Z.toSave(s))))
  return Z.createGame(Z.WORLD, { save, at: Z.loadSpot(Z.WORLD, save, null, true) })
}
/** Play a deck: on Side A it says what it is, on Side B the scene plays and is remembered. */
function playDeck(s, id) {
  const at = where(s.map.id, e => e.t === 'deck' && e.id === id)
  Z.setViewRule(s, 'flat')
  assert.deepEqual(Z.ghostsOn(Z.WORLD, s), [], 'nobody is there on Side A')
  useAt(s, at)
  assert.equal(s.dialog.lines[0], at.ent.a[0])
  P.settle(s)
  assert.ok(!s.flags[`deck.${id}`])
  Z.setViewRule(s, 'iso')
  assert.equal(Z.ghostsOn(Z.WORLD, s).filter(g => g.id.startsWith(`${id}.`)).length, at.ent.cast.length)
  useAt(s, at)
  assert.deepEqual(s.dialog.lines, at.ent.b)
  P.settle(s)
  assert.ok(s.flags[`deck.${id}`])
  Z.setViewRule(s, 'flat')
}

/** The hero on a side map: along the ground, onto a ledge with a jump, along a ladder, down through a sheet. */
function climber(s) {
  const feet = () => s.hero.y + Z.HERO_R
  const at = () => `${s.map.id} ${s.hero.x.toFixed(2)}, feet ${feet().toFixed(2)}`
  const tick = (o = {}) => { if (s.mode === 'dialog') P.settle(s); else step(s, { ...Z.NO_INPUT, ...inp(o) }) }
  const standing = () => s.mode === 'play' && !!s.hero.side?.ground
  const rest = (row) => { for (let k = 0; k < 120 && !standing(); k++) tick(); assert.ok(standing() && Math.abs(feet() - row) < 0.02, `on row ${row}: ${at()}`) }
  const walk = (x, row) => {
    const map = s.map.id
    for (let k = 0; k < 500 && s.map.id === map && Math.abs(s.hero.x - x) > 0.07; k++) tick({ move: { x: Math.sign(x - s.hero.x), y: 0 } })
    if (row) rest(row)
  }
  const jump = (x, row) => {
    tick({ bPress: true, jumpPress: true, jumpHeld: true })
    for (let k = 0; k < 120 && (k < 8 || !standing()); k++) tick({ jumpHeld: true, move: { x: Math.abs(x - s.hero.x) > 0.1 ? Math.sign(x - s.hero.x) : 0, y: 0 } })
    rest(row)
  }
  const ladder = (y, row) => { for (let k = 0; k < 900 && (k < 20 || !standing()); k++) tick({ move: { x: 0, y } }); rest(row) }
  const drop = (row) => { for (let k = 0; k < 3; k++) tick({ move: { x: 0, y: 1 } }); rest(row) }
  const read = (dir, words) => { P.face(s, dir); step(s, inp({ aPress: true, a: true })); assert.match(s.dialog?.lines[0] ?? '', words, at()); P.settle(s) }
  return { walk, jump, ladder, drop, read, rest }
}
/** Down the Spine from its top to its foot, or back up, past all that is scratched in it. */
function spineDown(s) {
  const c = climber(s)
  P.settle(s)
  assert.ok(s.flags['spine.seen'])
  c.rest(4)
  c.walk(7.4, 4)
  c.walk(9.6, 5)
  c.walk(12, 7)
  c.walk(14.5, 9)
  c.read('right', /FIRST TRY/)
  c.walk(2.5, 9)
  c.ladder(1, 15)
  c.walk(1.5, 15)
  c.read('left', /NINTH TRY/)
  c.walk(7.5, 15)
  c.drop(18)
  c.drop(21)
  c.walk(12.5, 21)
  c.read('right', /BO WAS HERE/)
  c.walk(8.5, 21)
  c.ladder(1, 29)
  c.walk(13.5, 29)
  c.read('right', /KNEES/)
  c.ladder(1, 35)
  P.settle(s)
  assert.ok(s.flags['spine.foot'])
  c.walk(14.5, 35)
  c.read('right', /NOBODY HAS WRITTEN/)
  c.walk(3.5)
  P.until(s, () => s.map.id === 'understory' && s.mode === 'play')
}
function spineUp(s) {
  const c = climber(s)
  P.settle(s)
  c.rest(35)
  c.walk(14.5, 35)
  c.read('right', /THIRTY-SECOND TRY. GOOD SHOES/)
  c.walk(13.5, 35)
  c.ladder(-1, 29)
  c.walk(8.5, 29)
  c.ladder(-1, 21)
  c.walk(7.5, 21)
  c.jump(7.5, 18)
  c.jump(7.5, 15)
  c.walk(2.5, 15)
  c.ladder(-1, 9)
  c.walk(12, 9)
  c.jump(11.5, 7)
  c.jump(9.5, 5)
  c.jump(7, 4)
  c.walk(2.5)
  P.until(s, () => s.map.id === 'paperwood' && s.mode === 'play')
}

describe('the way through the wood', () => {
  for (const gate of ['fell', 'quarry']) {
    it(`leads from the ${gate} gate to the end of the tape, and what is done stays done`, () => {
      const home = gate === 'fell' ? 'overworld' : 'wildwood'
      let s = hero(home, `gate-${gate}`)
      const out = Z.mapInfo(Z.WORLD, home).warps.find(w => w.to === 'paperwood')
      s.map.enemies = []
      // (The coast's gate is behind a boulder, which a bomb sees to.)
      for (const i of [1, 2].map(k => (out.y + k) * s.map.w + out.x)) if (s.map.tiles[i] === 'R') s.map.tiles[i] = ','
      P.walkTo(s, out.x, out.y)
      P.until(s, () => s.map.id === 'paperwood' && s.mode === 'play')
      assert.ok(s.flags['seen:paperwood'])
      P.settle(s)

      // The first deck, by the road in from the coast. (From the other end it is reached by the south road too.)
      playDeck(s, 'leader')
      // A spool is no use without the pencil, which lies on the Label.
      wind(s, 'pw.tape.down')
      P.settle(s)
      assert.ok(!s.flags['pw.tape.down'])
      assert.equal(P.path(s, 48, 49), null, 'the hole in the road is out of reach')
      const pencil = where('paperwood', e => e.t === 'item' && e.item === 'pencil')
      // (Two rings round it, each a wall on one side of the tape and a print on the other: in through one, over, in
      // through the next. And no side is one to be caught on.)
      const between = [pencil.x, pencil.y - 3]
      const turnTo = (x, y) => { const side = ['flat', 'iso'].find((v) => { Z.setViewRule(s, v); return P.path(s, x, y) }); assert.ok(side, `${x},${y} from ${s.hero.x},${s.hero.y}`); P.walkTo(s, x, y); return side }
      const first = turnTo(...between)
      assert.notEqual(turnTo(pencil.x, pencil.y), first)
      P.settle(s)
      assert.ok(s.flags['item:pencil'])
      turnTo(...between)
      turnTo(66, 9)
      Z.setViewRule(s, 'flat')
      playDeck(s, 'label')

      // Into the reel from the north, and back out of a reload with the tape still taut.
      const boots = where('paperwood', e => e.t === 'chest' && e.item === 'trackBoots')
      assert.equal(P.path(s, boots.x, boots.y - 1) ?? P.path(s, boots.x + 1, boots.y), null, 'the reel is shut')
      wind(s, 'pw.tape.north')
      assert.ok(s.flags['pw.tape.north'])
      // Sealed, for as long as one of its guards stands. The way out is open all the while.
      const post = s.map.enemies.filter(e => e.kind === 'paperguard' && Math.hypot(e.home.x - boots.x, e.home.y - boots.y) < 8)
      for (const g of [null, ...post]) {
        if (g) Z.killEnemy(Z.ctx(Z.WORLD, s, []), g)
        useAt(s, boots)
        P.settle(s)
        assert.equal(!!s.flags['item:trackBoots'], g === post.at(-1))
        assert.ok(P.path(s, 70, 22), 'and he may leave')
      }
      // Home by the south of it: one more slack tape, and THE HEADS are just below.
      const long = P.path(s, 60, 47)
      wind(s, 'pw.tape.salad')
      const short = P.path(s, 60, 47)
      assert.ok(short && short.length * 3 < long.length, `${short?.length} for ${long?.length} tiles`)
      playDeck(s, 'reel')
      s = reload(s)
      s.mode = 'play'
      s.dialog = null
      assert.ok(s.flags['item:pencil'] && s.flags['deck.reel'] && s.map.id === 'paperwood')
      assert.notEqual(s.map.tiles[18 * s.map.w + 69], 'O', 'the tape is taut after a reload')

      // Down under RECORD, over the edge of the page, past all thirty-one tries.
      wind(s, 'pw.tape.down')
      const hole = Z.mapInfo(Z.WORLD, 'paperwood').warps.find(w => w.to === 'spine')
      P.walkTo(s, hole.x, hole.y)
      P.until(s, () => s.map.id === 'spine' && s.mode === 'play')
      spineDown(s)
      // (Its rooms are played in `zelda-understory.test.mjs`: here every gate and lock of them has been seen to.)
      const under = Z.mapInfo(Z.WORLD, 'understory')
      for (const g of under.gates) s.flags[`gate:${g.id}`] = true
      under.base.forEach((t, i) => { if (t === 'L' || t === 'K') s.flags[`door:understory:${i}`] = true })
      Z.enterMap(Z.WORLD, s, 'understory', 'spine', [])
      s.mode = 'play'
      P.frames(s, 5)
      P.settle(s)
      for (const t of ['trackEngine', 'trackSteel']) s.flags[`item:${t}`] = true

      // The three of them, each in a room of their own, and the four tracks.
      const go = (map, pred) => { const m = where(map, pred); P.walkTo(s, m.x, m.y); P.settle(s) }
      for (const boss of ['bert', 'whisper', 'overdub']) {
        if (boss === 'overdub') for (const t of ['trackVoice']) go('understory', e => e.t === 'item' && e.item === t)
        const b = where('understory', e => e.t === 'enemy' && e.kind === boss)
        P.walkTo(s, b.x, b.y + 3)
        P.settle(s)
        if (boss === 'overdub') {
          // He is not there before the four tracks are on.
          const he = s.map.enemies.find(e => e.kind === 'overdub')
          Object.assign(he, { x: s.hero.x, y: s.hero.y - 0.8 })
          P.swing(s, 'up')
          assert.equal(he.hp, he.maxHp)
          useAt(s, where('understory', e => e.t === 'npc' && e.id === 'fourtrack'))
          P.settle(s)
          assert.ok(s.flags['under.machine'])
          P.frames(s, 3)
          P.settle(s)
          assert.ok(s.flags['under.overdub.met'], 'his card')
        }
        P.killCell(s)
        P.frames(s, 5)
        assert.ok(s.flags[`under.${boss}`], boss)
        if (boss === 'bert') go('understory', e => e.t === 'item' && e.item === 'echo')
      }
      assert.ok(s.inv.echo)
      // The ending begins by itself, says its lines, and gives the wood back.
      P.until(s, () => s.mode === 'finale')
      const seen = []
      for (let k = 0; k < 20000 && s.mode === 'finale'; k++) {
        const now = s.finale.steps[s.finale.at].picture
        if (seen.at(-1) !== now) seen.push(now)
        assert.ok(!s.flags['pw.done'], 'not before it is over')
        step(s, P.inp({ aPress: k % 15 === 0, a: k % 15 === 0 }))
      }
      assert.deepEqual([s.mode, s.flags['pw.done']], ['play', true])
      assert.ok(seen.length >= 4, seen.join())
      go('understory', e => e.t === 'item' && e.item === 'heartContainer')
      const up = under.warps.find(w => w.when?.flag === 'pw.done')
      P.walkTo(s, up.x, up.y)
      P.until(s, () => s.map.id === 'spine' && s.mode === 'play')
      spineUp(s)
      assert.deepEqual(Z.decalsShown(Z.WORLD, s).filter(d => d.text.startsWith('DO NOT')).map(d => d.text), ['DO NOT ERASE'])
      const later = reload(s)
      for (const f of ['pw.done', 'item:trackBoots', 'item:trackEngine', 'item:trackSteel', 'item:trackVoice', 'deck.label', 'under.bert']) assert.ok(later.flags[f], `${f} is saved`)
      assert.ok(!later.map.enemies.some(e => e.kind === 'hiss' && !e.dead), 'nothing hisses any more')
    })
  }

  it('gives the bridge his answer, and he lies down over the gap at once', () => {
    const s = hero('paperwood', 'gate-quarry')
    assert.match(P.talkTo(s, 'bridge')[0], /^BRIDGE: NO/)
    assert.ok(s.flags['q.bridge.met'])
    s.flags['q.bridge.word'] = true
    assert.equal(s.map.tiles[40 * s.map.w + 10], 'O')
    P.talkTo(s, 'bridge')
    assert.ok(s.flags['bridge.down'])
    assert.equal(s.map.tiles[40 * s.map.w + 10], '=')
  })

  it('hangs his pages up for the binder as they come home, and has nobody in the room on Side B', () => {
    const s = hero('bindery', 'door')
    const hooks = () => s.map.tiles.slice(0, s.map.w).filter(t => t === '^').length
    const book = () => { useAt(s, where('bindery', e => e.t === 'sign')); const l = s.dialog.lines[0]; P.settle(s); return l }
    assert.match(P.talkTo(s, 'folio')[0], /COME IN/)
    assert.equal(hooks(), 0)
    s.flags['took:pw.page3'] = true
    s.flagsVersion++
    P.frames(s, 2)
    assert.equal(hooks(), 1)
    assert.match(P.talkTo(s, 'folio')[0], /ONE OF MINE/)
    for (const n of [1, 2, 4, 5]) s.flags[`took:pw.page${n}`] = true
    assert.match(book(), /EMPTY COVER/)
    assert.equal(P.talkTo(s, 'folio').length, 3)
    P.settle(s)
    assert.equal(hooks(), 5)
    assert.ok(s.flags['got:folio:heartPiece'])
    assert.match(P.talkTo(s, 'folio')[0], /NEEDS AN ENDING/)
    assert.match(book(), /FIVE PAGES/)
    // Turned over: the night before, and the plan. Turned back, they are where they were.
    Z.setViewRule(s, 'iso')
    P.frames(s, 1)
    assert.deepEqual(s.map.npcs, [])
    assert.match(book(), /A PLAN/)
    Z.setViewRule(s, 'flat')
    P.frames(s, 1)
    assert.deepEqual(s.map.npcs.map(n => n.id).sort(), ['folio', 'stamp'])
    s.flags['pw.done'] = true
    assert.match(book(), /SIXTH PAGE/)
    assert.match(P.talkTo(s, 'folio')[0], /IN PERSON/)
  })

  it('tells a fight\'s beat once a try, and runs the past of its room on a clock', () => {
    const s = hero('understory', 'spine')
    const boss = s.map.enemies.find(e => e.kind === 'overdub')
    const c = Z.ctx(Z.WORLD, s, [])
    assert.ok(Z.beat(c, boss, 'half', ['OVERDUB: ENOUGH. RECORD.'], null, ['under.said']))
    assert.equal(s.mode, 'dialog')
    P.settle(s)
    assert.ok(s.flags['under.said'] && s.hero.invuln > 0.2, 'a breath after it')
    assert.ok(!Z.beat(c, boss, 'half', ['OVERDUB: ENOUGH. RECORD.']) && s.mode === 'play', 'once')
    Z.startReel(c, [{ id: 'alma', look: 'alma', keys: [{ t: 0, x: 50, y: 5, dir: 'right' }, { t: 2, x: 54, y: 5, dir: 'right' }, { t: 11, x: 50, y: 5, dir: 'left' }] }])
    const alma = () => Z.ghostsOn(Z.WORLD, s).find(g => g.id === 'alma')
    Z.setViewRule(s, 'flat')
    assert.ok(!Z.ghostsOn(Z.WORLD, s).length)
    P.frames(s, 60)
    Z.setViewRule(s, 'iso')
    assert.ok(Math.abs(alma().x - 52) < 0.2, 'halfway there after a second')
    P.frames(s, 60 * 11)
    assert.ok(Math.abs(alma().x - 52) < 0.2, 'and again, eleven seconds later')
  })

  it('hides Mossa\'s seventeenth-try thermos nook on the west shelf of THE DARK, reachable and cleanly left', () => {
    const s = hero('spine', 'top')
    const c = climber(s)
    P.settle(s)
    // Climb naturally down to THE DARK's row-29 landing (then detour west off the ladder landing).
    c.walk(7.4, 4); c.walk(9.6, 5); c.walk(12, 7); c.walk(2.5, 9)
    c.ladder(1, 15); c.walk(7.5, 15); c.drop(18); c.drop(21)
    c.walk(8.5, 21); c.ladder(1, 29)
    // Hop west from the row-29 platform (x=7) across the 2-tile gap onto the west shelf (x=1..4, y=29).
    c.walk(7.3, 29)
    c.jump(3.2, 29)
    c.walk(2.5, 29)
    c.read('left', /SEVENTEENTH TRY\. DROPPED THE THERMOS/)
    // Jump up through the upper tissue shelf (row 27) and open the hidden thermos cache (50 bits).
    c.jump(2.5, 27)
    const before = s.inv.bits
    P.face(s, 'left')
    step(s, inp({ aPress: true, a: true }))
    P.settle(s)
    assert.ok(s.flags['chest:spine.thermos'], 'opened hidden Spine thermos chest')
    assert.equal(s.inv.bits, before + 50)
    // Drop back to row 29 and jump cleanly back to the main platform.
    c.drop(29)
    c.walk(4.6, 29)
    c.jump(8.0, 29)
  })
})

describe('the validator', () => {
  it('refuses a tape over nothing, a spool that pulls nothing, a deck nobody can hear and an ending without a room', () => {
    const base = Z.WORLD.maps.paperwood
    const with_ = (over) => Z.validateWorld({ ...Z.WORLD, maps: { ...Z.WORLD.maps, paperwood: { ...base, ...over } } }).filter(l => l.startsWith('paperwood'))
    assert.deepEqual(with_({}), [])
    const marks = over => ({ marks: { ...base.marks, ...over } })
    const deck = base.marks['1']
    for (const [name, over] of Object.entries({
      'a tape on the grass': { tapes: [...base.tapes.slice(1), { ...base.tapes[0], at: [50 * 96 + 30] }] },
      'a tape no spool pulls': { tapes: [...base.tapes, { flag: 'pw.tape.lost', at: [base.tapes[0].at[0]] }] },
      'a spool with no tape': { tapes: base.tapes.slice(1) },
      'a deck with no scene': marks({ '1': { ...deck, ent: { ...deck.ent, b: [] } } }),
      'two decks of one name': marks({ '1': { ...deck, ent: { ...deck.ent, id: 'label' } } }),
      'an ending in a room that is not there': { finale: { cell: '9,9', when: { flag: 'x' }, set: 'pw.done', steps: [{ picture: 'dusk' }] } },
    })) assert.ok(with_(over).length, `${name} is let through`)
  })
})
