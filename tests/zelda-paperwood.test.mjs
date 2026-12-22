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
  for (const f of ['item:sword', 'item:disc', 'item:hook', 'item:bombBag', ...items.map(i => `item:${i}`)]) s.flags[f] = true
  Z.enterMap(Z.WORLD, s, map, entry, [])
  s.dialog = null
  s.mode = 'play'
  s.hero.auto = null
  Z.setViewRule(s, 'flat')
  return s
}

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
        const s0 = hero(id, Object.keys(Z.mapInfo(Z.WORLD, id).entries)[0])
        if (t.invert) s0.flags[t.flag] = true
        Z.enterMap(Z.WORLD, s0, id, s0.entry.entry, [])
        const { w } = s0.map
        const of = patches(s0)
        const near = new Set()
        // (The rim of the whole pit the tape crosses.)
        const pit = new Set(t.at)
        for (const i of t.at) assert.equal(s0.map.tiles[i], 'O', `${t.flag}: a pit while it is slack`)
        for (const i of pit) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = i + dy * w + dx
          if (s0.map.tiles[j] === 'O') pit.add(j)
          else if (of[j]) near.add(j)
        }
        for (const from of near) for (const [name, moves] of Object.entries(TRIES)) for (const [vx, vy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
          // (Only from where the pit lies that way.)
          if (s0.map.tiles[from + Math.sign(vy) * w + Math.sign(vx)] !== 'O') continue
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
          if (at && at !== of[from]) over.push(`${t.flag}: ${name} from ${from % w},${Math.floor(from / w)} along ${vx},${vy} lands at ${s.hero.x.toFixed(1)},${s.hero.y.toFixed(1)}`)
        }
        // Taut: he walks over.
        if (t.invert) delete s0.flags[t.flag]
        else s0.flags[t.flag] = true
        s0.flagsVersion++
        s0.hero.invuln = 1
        step(s0)
        for (const i of t.at) assert.notEqual(s0.map.tiles[i], 'O', `${t.flag}: ground while it is taut`)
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
      useAt(s, boots)
      P.settle(s)
      assert.ok(s.flags['item:trackBoots'])
      playDeck(s, 'reel')
      s = reload(s)
      s.mode = 'play'
      s.dialog = null
      assert.ok(s.flags['item:pencil'] && s.flags['deck.reel'] && s.map.id === 'paperwood')
      assert.notEqual(s.map.tiles[18 * s.map.w + 69], 'O', 'the tape is taut after a reload')

      // Down under RECORD, over the edge of the page. (The Spine's climb is a side map's own: `zelda-reach` walks it.)
      wind(s, 'pw.tape.down')
      const hole = Z.mapInfo(Z.WORLD, 'paperwood').warps.find(w => w.to === 'spine')
      P.walkTo(s, hole.x, hole.y)
      P.until(s, () => s.map.id === 'spine' && s.mode === 'play')
      Z.enterMap(Z.WORLD, s, 'understory', 'spine', [])
      s.mode = 'play'
      P.frames(s, 5)

      // The three of them, each in a room of their own, and the four tracks.
      const go = (map, pred) => { const m = where(map, pred); P.walkTo(s, m.x, m.y); P.settle(s) }
      for (const boss of ['bert', 'whisper', 'overdub']) {
        if (boss === 'overdub') for (const t of ['trackEngine', 'trackSteel', 'trackVoice']) go('understory', e => e.t === 'item' && e.item === t)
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
      const up = Z.mapInfo(Z.WORLD, 'understory').warps.find(w => w.when?.flag === 'pw.done')
      P.walkTo(s, up.x, up.y)
      P.until(s, () => s.map.id === 'spine' && s.mode === 'play')
      Z.enterMap(Z.WORLD, s, 'paperwood', 'label', [])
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
    P.frames(s, 60)
    assert.ok(Math.abs(Z.reelGhost(s, 'alma').x - 52) < 0.2, 'halfway there after a second')
    Z.setViewRule(s, 'flat')
    assert.ok(!Z.ghostsOn(Z.WORLD, s).length)
    Z.setViewRule(s, 'iso')
    assert.ok(Z.ghostsOn(Z.WORLD, s).some(g => g.id === 'alma'))
    P.frames(s, 60 * 11)
    assert.ok(Math.abs(Z.reelGhost(s, 'alma').x - 52) < 0.2, 'and again, eleven seconds later')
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
