// The Understory (docs/worlds/paperwood.md), played: a hero with the blade, the pencil and nothing that crosses a gap
// takes the whole way it means to be taken, room by room, each puzzle solved with the real step function, down to the
// four tracks, the ending and the climb home past the Spine's scratches. Then what must never happen: a state of a room
// that no way leads out of, whichever side the tape is on and whichever bank he stands on.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

let Z, P
before(async () => { Z = await load(); P = walker(Z) })

/** A tile of room (cx, cy), in the map's. */
const at = (cx, cy, x, y) => [cx * 16 + x, cy * 12 + y]
const tile = (s, [x, y]) => s.map.tiles[y * s.map.w + x]
const go = (s, room, x, y) => P.walkTo(s, ...at(...room, x, y))
const turn = (s, side) => assert.ok(Z.setViewRule(s, side), `the tape turns to ${side} at ${s.hero.x.toFixed(1)},${s.hero.y.toFixed(1)}`)
const shut = (s, room, x, y) => assert.equal(P.path(s, ...at(...room, x, y)), null, `no way to ${x},${y} of room ${room} yet`)
/** Press A facing `dir` and close whatever is said. */
const use = (s, dir, n = 50) => { P.face(s, dir); P.pressA(s); P.frames(s, n); P.settle(s) }
/** Lean on a crate, along `dir`, until it is on tile (x, y) of the room, or in the pit there. */
function push(s, dir, room, x, y) {
  const move = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[dir]
  const was = tile(s, at(...room, x, y))
  const there = () => (was === 'O' ? tile(s, at(...room, x, y)) !== 'O' : tile(s, at(...room, x, y)) === 'b') && !s.map.moving.length
  for (let k = 0; k < 900 && !there(); k++) P.frames(s, 1, P.inp({ move }))
  assert.ok(there(), `the crate comes to ${x},${y} of room ${room}`)
  P.frames(s, 5)
}
const take = (s) => { P.useB(s, 'echo', s.hero.dir, 10); assert.ok(s.echo, 'the take stands') }

/** Blade, bombs and the pencil: nothing that crosses a gap. */
function hero(entry, items = ['pencil', 'trackBoots']) {
  const s = Z.createGame(Z.WORLD, { seed: 3, at: { map: 'understory', entry } })
  Object.assign(s.inv, { sword: true, bombBag: true, bombs: 10 })
  for (const f of ['item:sword', 'item:bombBag', ...items.map(i => `item:${i}`)]) s.flags[f] = true
  Z.enterMap(Z.WORLD, s, 'understory', entry, [])
  Object.assign(s, { dialog: null, mode: 'play' })
  s.hero.auto = null
  Z.setViewRule(s, 'flat')
  P.frames(s, 3)
  P.settle(s)
  return s
}

const CORNER = [0, 0], FAINT = [0, 1], CUTTINGS = [0, 2], BLANKS = [1, 0], LANDING = [1, 1], FOOT = [1, 2]
const LISTEN = [2, 0], TWO = [2, 1], POND = [2, 2], ARMOURY = [3, 1], TYPING = [3, 2], MACHINE = [3, 0]

describe('the Understory', () => {
  it('shuts a door behind him for a fight, and never for longer', () => {
    for (const [name, flags, cell, door, from] of [
      ['bert', [], BLANKS, [7, 11], [7, 1, LANDING]],
      ['overdub', ['under.bert', 'under.whisper', 'under.machine', 'deck.understory', 'under.overdub.two', 'under.overdub.three'], MACHINE, [0, 5], [13, 5, LISTEN]],
    ]) {
      let s = hero(name === 'bert' ? 'blanks' : 'listen')
      for (const f of ['item:sword', ...flags]) s.flags[f] = true
      const lock = Object.keys(s.map.tiles).filter(i => s.map.tiles[i] === 'L')
      for (const i of lock) s.map.tiles[i] = '.'
      go(s, from[2], from[0], from[1])
      const shutNow = () => tile(s, at(...cell, ...door)) === 'X'
      const enter = () => { for (let k = 0; k < 900 && !shutNow(); k++) { s.hero.invuln = 1; if (s.mode === 'dialog') P.settle(s); else P.frames(s, 1, P.inp({ move: name === 'bert' ? { x: 0, y: -1 } : { x: 1, y: 0 } })) } }
      enter()
      assert.ok(shutNow(), `${name}: shut`)
      // He falls, and wakes outside of an open door; and so does one who comes back another day.
      s.hero.invuln = 0
      s.hero.hp = 1
      Z.respawn(Z.WORLD, s)
      assert.ok(!shutNow() && s.map.id === 'understory', `${name}: open again`)
      assert.notDeepEqual([Math.floor(s.hero.x / 16), Math.floor(s.hero.y / 12)], cell, `${name}: outside`)
      const other = Z.createGame(Z.WORLD, { seed: 1, save: Z.parseSave(JSON.parse(JSON.stringify(Z.toSave(s)))) })
      assert.equal(tile(other, at(...cell, ...door)), '.', `${name}: after a reload`)
      // In again, and he is beaten.
      for (const i of lock) if (s.map.tiles[i] === 'L') s.map.tiles[i] = '.'
      go(s, from[2], from[0], from[1])
      enter()
      assert.ok(shutNow(), `${name}: shut again`)
      Z.killEnemy(Z.ctx(Z.WORLD, s, []), s.map.enemies.find(e => e.kind === name && !e.ai.mask))
      s.mode = 'play'
      s.dialog = null
      P.frames(s, 5)
      assert.ok(!shutNow(), `${name}: open for good`)
      assert.ok(Object.keys(s.flags).some(f => f.startsWith('gate:understory.')))
    }
  })

  it('is solved room by room by a hero with the blade, the pencil and his wits', () => {
    const s = hero('spine')

    // FOOT OF THE PAGE. The gate is open while he stands on the plate, and not a step longer.
    go(s, FOOT, 7, 4)
    P.frames(s, 5)
    assert.equal(tile(s, at(...FOOT, 7, 0)), '.', 'the plate opens the gate')
    P.walkTo(s, ...at(...FOOT, 7, 2))
    P.frames(s, 5)
    assert.equal(tile(s, at(...FOOT, 7, 0)), 'X', 'and it shuts behind him')
    // The crate is behind a wall of one side, and that behind a wall of the other.
    shut(s, FOOT, 1, 4)
    go(s, FOOT, 1, 2)
    turn(s, 'iso')
    go(s, FOOT, 1, 4)
    push(s, 'right', FOOT, 7, 4)
    P.frames(s, 5)
    assert.equal(tile(s, at(...FOOT, 7, 0)), '.')

    // THE LANDING. His voice; a locked door; a plate at one end and its gate at the other.
    go(s, LANDING, 7, 9)
    assert.ok(s.flags['under.landing.seen'])
    P.frames(s, 5)
    assert.ok(s.flags[Object.keys(s.flags).find(f => f.startsWith('gate:understory.'))], 'the way back is open for good')
    shut(s, LANDING, 7, 0)
    go(s, LANDING, 2, 6)
    P.frames(s, 5)
    assert.equal(tile(s, at(...LANDING, 15, 5)), '.')
    P.walkTo(s, ...at(...LANDING, 13, 5), { budget: 400 })
    assert.equal(tile(s, at(...LANDING, 15, 5)), 'X', 'nobody is that quick')

    // THE FAINT ROOM. One tape, two bridges; the reel in the west is behind print.
    turn(s, 'flat')
    go(s, FAINT, 12, 5)
    shut(s, FAINT, 7, 5)
    use(s, 'right')
    assert.ok(s.flags['under.faint'])
    go(s, FAINT, 6, 5)
    go(s, FAINT, 4, 8)
    shut(s, FAINT, 8, 10)
    go(s, FAINT, 6, 5)
    shut(s, FAINT, 2, 5)
    turn(s, 'iso')
    go(s, FAINT, 2, 5)
    use(s, 'left')
    assert.ok(!s.flags['under.faint'])
    shut(s, FAINT, 8, 10)
    go(s, FAINT, 6, 5)
    turn(s, 'flat')
    go(s, FAINT, 8, 10)

    // THE CUTTINGS. Everything that moves is dead, and still something is there: on the side where the cage is open.
    go(s, CUTTINGS, 7, 1)
    const cage = s.map.enemies.find(e => e.kind === 'hiss')
    for (const e of s.map.enemies) if (e.kind === 'silverfish') Z.killEnemy(Z.ctx(Z.WORLD, s, []), e)
    P.frames(s, 30)
    assert.notEqual(tile(s, at(...CUTTINGS, 7, 9)), '$', 'something is still here')
    shut(s, CUTTINGS, 7, 5)
    turn(s, 'iso')
    assert.ok(P.path(s, Math.floor(cage.x), Math.floor(cage.y)))
    for (let k = 0; k < 3000 && !cage.dead; k++) {
      const d = Math.hypot(cage.x - s.hero.x, cage.y - s.hero.y)
      const v = { x: (cage.x - s.hero.x) / d, y: (cage.y - s.hero.y) / d }
      P.frames(s, 1, P.inp({ move: v, ...(d < 1.1 && k % 12 === 0 ? { aPress: true, a: true } : {}) }))
    }
    assert.ok(cage.dead, 'it can be cut on the side where it is')
    P.frames(s, 10)
    assert.equal(tile(s, at(...CUTTINGS, 7, 9)), '$')
    go(s, CUTTINGS, 6, 9)
    use(s, 'right')
    assert.equal(s.inv.keyrings.understory, 1)

    // Back over the chasm, and through the Landing's locked door.
    go(s, FAINT, 4, 9)
    turn(s, 'flat')
    go(s, FAINT, 6, 5)
    turn(s, 'iso')
    go(s, FAINT, 2, 5)
    use(s, 'left')
    go(s, FAINT, 12, 6)
    go(s, LANDING, 7, 1)
    use(s, 'up')
    P.frames(s, 30)
    assert.equal(s.inv.keyrings.understory, 0)
    go(s, BLANKS, 7, 9)
    P.settle(s)
    // (Felled right in front of the door, he sits down beside the way out, not in it.)
    const [dx, dy] = at(...BLANKS, 7, 11)
    for (const e of s.map.enemies) if (e.kind === 'bert') Object.assign(e, { x: dx + 1, y: dy - 0.7 })
    P.killCell(s)
    assert.ok(s.flags['under.bert'])
    const sits = s.map.npcs.find(n => n.id === 'bert')
    assert.ok(sits && Math.hypot(sits.x - dx - 1, sits.y - dy - 0.5) > 2, 'the door is free')
    const echo = Z.mapInfo(Z.WORLD, 'understory').marks.find(m => m.ent.t === 'item' && m.ent.item === 'echo')
    P.walkTo(s, echo.x, echo.y)
    P.settle(s)
    assert.ok(s.inv.echo)

    // With a take of himself on the plate he is on both ends of the Landing at once.
    go(s, LANDING, 2, 6)
    take(s)
    go(s, TWO, 1, 7)
    P.frames(s, 5)
    assert.equal(tile(s, at(...LANDING, 15, 5)), 'X', 'the take is gone, and the gate shut')
    use(s, 'down')
    P.frames(s, 5)
    assert.equal(tile(s, at(...LANDING, 15, 5)), '.', 'the lever inside opens it for good')

    // THE TWO-HANDER. One reel has a bridge and the other has not, and both plates want somebody.
    shut(s, TWO, 11, 4)
    go(s, TWO, 4, 4)
    take(s)
    go(s, TWO, 7, 6)
    use(s, 'right')
    shut(s, TWO, 4, 4)
    assert.equal(tile(s, at(...TWO, 15, 5)), 'X')
    go(s, TWO, 11, 4)
    P.frames(s, 5)
    for (const g of [[15, 5], [7, 11]]) assert.equal(tile(s, at(...TWO, ...g)), '.', 'both ways on are open')

    // UNDER THE POND. The wheel is on the shore, and it wants turning once he is over.
    go(s, POND, 7, 1)
    P.settle(s)
    shut(s, POND, 7, 3)
    go(s, POND, 1, 2)
    use(s, 'up')
    take(s)
    assert.equal(s.echo.dir, 'up')
    go(s, POND, 7, 3)
    shut(s, POND, 7, 6)
    P.swing(s, 'left')
    P.frames(s, 30)
    shut(s, POND, 7, 1)
    go(s, POND, 7, 6)
    P.settle(s)
    assert.ok(s.flags['item:trackEngine'])
    go(s, POND, 7, 3)
    P.swing(s, 'left')
    P.frames(s, 30)
    go(s, POND, 7, 1)
    assert.ok(s.flags['under.said.engine'])

    // THE ARMOURY. The take holds the shutter; he turns one shield, and it turns the other when he cuts.
    const guard = () => s.map.enemies.filter(e => e.kind === 'paperguard' && e.cell === s.zoneIndex)
    go(s, ARMOURY, 2, 5)
    for (const e of guard()) Object.assign(e, { x: e.home.x, y: e.home.y, stun: 999 })
    // Leaning east into the bolted east shield never shoves it off its post onto plate θ at (13, 8).
    go(s, ARMOURY, 11, 8)
    P.frames(s, 60, P.inp({ move: { x: 1, y: 0 } }))
    assert.equal(tile(s, at(...ARMOURY, 12, 8)), 'ν', 'bolted shield stays on its spring post')
    assert.equal(tile(s, at(...ARMOURY, 13, 8)), 'θ', 'plate beside bolted shield stays clear')
    go(s, ARMOURY, 13, 8)
    P.frames(s, 5)
    assert.ok(s.map.phys.beams.length, 'daylight, while he stands there')
    P.face(s, 'left')
    take(s)
    go(s, ARMOURY, 4, 7)
    P.frames(s, 5)
    assert.ok(s.map.phys.beams.length, 'and after he has gone')
    use(s, 'down')
    P.frames(s, 30)
    for (const e of guard()) assert.ok(e.dead, 'paper in a beam of daylight')
    assert.ok(!s.flags['under.case'])
    // (Clear of the shield he has just set: his own blade would turn that one back.)
    go(s, ARMOURY, 5, 5)
    P.swing(s, 'up')
    P.frames(s, 30)
    assert.ok(s.flags['under.case'], 'the take has turned the second')
    const steel = Z.mapInfo(Z.WORLD, 'understory').marks.find(m => m.ent.t === 'item' && m.ent.item === 'trackSteel')
    P.walkTo(s, steel.x, steel.y)
    P.settle(s)
    assert.ok(s.flags['item:trackSteel'])

    // THE TYPING POOL. Nobody is there. Read it, walk away, and they were behind him.
    go(s, TYPING, 7, 9)
    const pool = guard()
    assert.equal(pool.length, 3)
    assert.ok(pool.every(e => Z.foeGone(e, s)), 'three empty chairs')
    P.frames(s, 60)
    assert.equal(tile(s, at(...TYPING, 7, 0)), '.', 'and the door is open')
    use(s, 'down', 5)
    assert.equal(tile(s, at(...TYPING, 7, 0)), '.', 'until he walks away')
    go(s, TYPING, 7, 7)
    P.frames(s, 5)
    assert.equal(tile(s, at(...TYPING, 7, 0)), 'X')
    assert.ok(pool.every(e => !Z.foeGone(e, s)))
    P.killCell(s)
    P.frames(s, 30)
    assert.equal(tile(s, at(...TYPING, 7, 0)), '.')
    go(s, TYPING, 8, 9)
    use(s, 'down')
    P.settle(s)
    P.frames(s, 5)
    P.settle(s)
    assert.ok(s.flags['bigkey:understory'] && s.flags['under.said.key'])

    // The great door, and the two behind it.
    go(s, TWO, 7, 1)
    use(s, 'up')
    P.frames(s, 30)
    go(s, LISTEN, 7, 9)
    P.settle(s)
    P.killCell(s)
    P.frames(s, 5)
    P.settle(s)
    const voice = Z.mapInfo(Z.WORLD, 'understory').marks.find(m => m.ent.t === 'item' && m.ent.item === 'trackVoice')
    P.walkTo(s, voice.x, voice.y)
    P.settle(s)
    for (const t of ['Boots', 'Engine', 'Steel', 'Voice']) assert.ok(s.flags[`item:track${t}`], t)
    go(s, MACHINE, 3, 6)

    // And the way home: past the foot of the Spine.
    s.flags['pw.done'] = s.flags['under.overdub'] = true
    s.flagsVersion++
    P.killCell(s)
    P.frames(s, 5)
    P.settle(s)
    const up = Z.mapInfo(Z.WORLD, 'understory').warps.find(w => w.when?.flag === 'pw.done')
    P.walkTo(s, up.x, up.y)
    P.until(s, () => s.map.id === 'spine' && s.mode === 'play')
  })

  it('owes whoever closed the game on the ending the whole of it, and leaves nobody behind in the room after', () => {
    let s = hero('listen', ['pencil', 'trackBoots', 'trackEngine', 'trackSteel', 'trackVoice'])
    for (const f of ['seen:paperwood', 'under.whisper', 'under.machine', 'deck.understory', 'under.overdub.met', 'under.overdub.two']) s.flags[f] = true
    const into = () => {
      go(s, LISTEN, 13, 5)
      P.until(s, () => { P.step(s, P.inp({ move: { x: 1, y: 0 } })); return s.zoneIndex === 3 && s.mode === 'play' })
    }
    into()
    P.frames(s, 60)
    P.settle(s)
    assert.ok(s.map.reel, 'her night goes round the room')
    P.killCell(s)
    P.until(s, () => s.mode === 'finale')
    const save = Z.parseSave(JSON.parse(JSON.stringify(Z.toSave(s))))
    const watch = () => { for (let k = 0; k < 20000 && s.mode === 'finale'; k++) P.step(s, P.inp({ aPress: k % 15 === 0, a: k % 15 === 0 })) }
    watch()
    assert.ok(s.flags['pw.done'] && !s.map.reel, 'she has gone home')

    // The tab was closed on the first picture instead, and opened again.
    s = Z.createGame(Z.WORLD, { save })
    assert.ok(s.flags['under.overdub'] && !s.flags['pw.done'])
    assert.match(Z.objective(s), /^HE IS DOWN/)
    assert.match(Z.objective(Z.createGame(Z.WORLD, { save, at: Z.WORLD.start })), /^HE IS DOWN/, 'in town too')
    s.hero.auto = null
    into()
    P.until(s, () => s.mode === 'finale')
    watch()
    assert.ok(s.flags['pw.done'])
    assert.doesNotMatch(Z.objective(s), /^HE IS/)
  })

  it('plays exactly one iron epilogue step: default without all 8 tapes, all-8-tapes variant once every deck is heard', () => {
    const ALL_DECKS = ['whisper', 'grove', 'troll', 'leader', 'label', 'window', 'reel', 'understory'].map(d => `deck.${d}`)
    const run = (extraFlags) => {
      const s = hero('listen', ['pencil', 'trackBoots', 'trackEngine', 'trackSteel', 'trackVoice'])
      for (const f of ['seen:paperwood', 'under.whisper', 'under.machine', 'under.overdub', ...extraFlags]) s.flags[f] = true
      assert.equal(Z.startFinale(Z.ctx(Z.WORLD, s, [])), true)
      return s.finale.steps
    }
    const base = run([])
    const baseIron = base.filter(st => st.picture === 'iron')
    assert.equal(baseIron.length, 1, 'exactly one iron step on default ending')
    assert.ok(!baseIron[0].lines.some(l => l.includes('EIGHT TAPES')), baseIron[0].lines.join(' / '))
    const complete = run(ALL_DECKS)
    const completeIron = complete.filter(st => st.picture === 'iron')
    assert.equal(completeIron.length, 1, 'exactly one iron step on all-8-tapes ending (never doubled)')
    assert.ok(completeIron[0].lines.some(l => l.includes('EIGHT TAPES')), completeIron[0].lines.join(' / '))
  })

  it('lets a hero in by the torn corner with nothing done, and out again below', () => {
    const s = hero('tab', [])
    assert.ok(s.flags['under.corner.seen'])
    shut(s, CORNER, 11, 3)
    // The first crate fills the tear; the second goes over it and fills the next.
    go(s, CORNER, 4, 1)
    push(s, 'down', CORNER, 4, 3)
    go(s, CORNER, 3, 3)
    push(s, 'right', CORNER, 9, 3)
    assert.notEqual(tile(s, at(...CORNER, 9, 3)), 'O')
    go(s, CORNER, 3, 6)
    push(s, 'up', CORNER, 3, 3)
    go(s, CORNER, 2, 3)
    push(s, 'right', CORNER, 11, 3)
    shut(s, CORNER, 12, 2)
    go(s, CORNER, 11, 4)
    push(s, 'up', CORNER, 11, 2)
    go(s, CORNER, 10, 2)
    push(s, 'right', CORNER, 12, 2)
    go(s, CORNER, 12, 2)
    use(s, 'right')
    assert.ok(s.flags['chest:under.salad'])
    // What is behind the cracked wall.
    go(s, CORNER, 11, 4)
    P.useB(s, 'bombs', 'right', 200)
    go(s, CORNER, 13, 4)
    P.settle(s)
    assert.ok(s.flags['took:under.piece'])
    // The door opens from the inside, and he is in the Faint Room without the pencil: up again is always open.
    go(s, CORNER, 11, 9)
    use(s, 'up')
    go(s, FAINT, 7, 2)
    go(s, FAINT, 6, 5)
    use(s, 'left')
    go(s, CORNER, 2, 1)
    assert.deepEqual([...tile(s, at(...CORNER, 9, 3))], ['.'], 'what is filled stays filled')
  })

  it('has no state of a room that no way leads out of', () => {
    // Every (tile, side, wheel or reel, where the take is) he can bring a room to, walked with the engine's own idea of
    // what is solid, and from each of them the door he came in by.
    const s = hero('spine')
    const rooms = [
      // (To the Cuttings the way is open only while the second bridge is, and nothing over there lets it go.)
      { room: FAINT, flag: 'under.faint', from: [[14, 5], [7, 1], [7, 10, 0]], use: 'spool' },
      { room: TWO, flag: 'under.reels', from: [[1, 5], [14, 5], [7, 10]], use: 'spool' },
      { room: POND, flag: 'under.valve', from: [[7, 1]], use: 'valve', take: true },
    ]
    for (const r of rooms) {
      const [ox, oy] = at(...r.room, 0, 0)
      const posts = Z.mapInfo(Z.WORLD, 'understory').marks.filter(m => m.ent.t === r.use && m.ent.flag === r.flag && Math.floor(m.x / 16) === r.room[0] && Math.floor(m.y / 12) === r.room[1]).map(m => [m.x - ox, m.y - oy])
      assert.equal(posts.length, r.use === 'spool' && r.room === TWO ? 1 : 2)
      // The ground of the room, by flag and side.
      const free = [false, true].map((on) => {
        if (on) s.flags[r.flag] = true
        else delete s.flags[r.flag]
        Z.enterMap(Z.WORLD, s, 'understory', 'spine', [])
        return ['flat', 'iso'].map((side) => {
          s.view = side
          return Array.from({ length: 192 }, (_, i) => {
            const x = ox + (i % 16), y = oy + Math.floor(i / 16)
            const t = tile(s, [x, y])
            return !Z.solidTile(Z.WORLD, s.map, x, y, 'hero') && t !== 'O'
          })
        })
      })
      const beside = (i, [x, y]) => Math.abs((i % 16) - x) + Math.abs(Math.floor(i / 16) - y) === 1
      const N = 192
      const key = (i, side, on, take) => i + N * (side + 2 * (on + 2 * take))
      const next = (k) => {
        const i = k % N, side = Math.floor(k / N) % 2, on = Math.floor(k / N / 2) % 2, tk = Math.floor(k / N / 4)
        const out = []
        for (const d of [1, -1, 16, -16]) if (free[on][side][i + d] && Math.abs(((i + d) % 16) - (i % 16)) < 2) out.push(key(i + d, side, on, tk))
        if (free[on][1 - side][i]) out.push(key(i, 1 - side, on, tk))
        posts.forEach((p, n) => {
          if (!beside(i, p)) return
          if (free[1 - on][side][i]) out.push(key(i, side, 1 - on, tk))
          if (r.take) out.push(key(i, side, on, n + 1))
        })
        if (tk && free[1 - on][side][i]) out.push(key(i, side, 1 - on, tk))
        return out
      }
      const starts = r.from.flatMap(([x, y, only]) => [0, 1].flatMap(side => (only === undefined ? [0, 1] : [only]).map(on => key(y * 16 + x, side, on, 0))))
      const seen = new Set(starts)
      const back = new Map()
      for (const q = [...starts]; q.length;) {
        const k = q.pop()
        for (const n of next(k)) { back.set(n, [...(back.get(n) ?? []), k]); if (!seen.has(n)) { seen.add(n); q.push(n) } }
      }
      // From which of them the first door can be reached.
      const home = new Set([...seen].filter(k => k % N === r.from[0][1] * 16 + r.from[0][0]))
      for (const q = [...home]; q.length;) for (const k of back.get(q.pop()) ?? []) if (!home.has(k)) { home.add(k); q.push(k) }
      const stuck = [...seen].filter(k => !home.has(k)).map(k => `${k % 16},${Math.floor((k % N) / 16)} side ${Math.floor(k / N) % 2} flag ${Math.floor(k / N / 2) % 2} take ${Math.floor(k / N / 4)}`)
      // (In the Faint Room every bank reaches every other: the pencil is in hand, or he came by the corner and goes back.)
      assert.deepEqual(stuck, [], `room ${r.room}`)
      assert.ok(seen.size > 200, `${seen.size} states`)
    }
  })

  it('auto-aims the Dictaphone Echo at adjacent puzzle mirrors and valves regardless of facing', () => {
    const s = hero('spine')
    // UNDER THE POND: enter POND directly, drop Echo at (1,2) facing DOWN (away from outer valve ξ at (1,1)), cross the moat, and swing.
    const [px, py] = at(...POND, 7, 1)
    Z.enterMap(Z.WORLD, s, 'understory', 'spine', [], { x: px + 0.5, y: py + 0.5 })
    P.settle(s)
    go(s, POND, 1, 2)
    use(s, 'up')
    P.face(s, 'down')
    take(s)
    assert.equal(s.echo.dir, 'down', 'Echo starts facing away from the valve')
    go(s, POND, 7, 3)
    const beforeValve = !!s.flags['under.valve']
    P.swing(s, 'left')
    P.frames(s, 30)
    assert.notEqual(!!s.flags['under.valve'], beforeValve, 'Echo turns the adjacent valve behind its back')

    // THE ARMOURY: enter ARMOURY directly, drop Echo on plate θ(13,8) facing RIGHT (into the wall, away from sprung shield ν(12,8)).
    const [ax, ay] = at(...ARMOURY, 2, 5)
    Z.enterMap(Z.WORLD, s, 'understory', 'spine', [], { x: ax + 0.5, y: ay + 0.5 })
    P.settle(s)
    for (const e of s.map.enemies.filter(q => q.kind === 'paperguard' && q.cell === s.zoneIndex)) e.dead = true
    go(s, ARMOURY, 13, 8)
    P.frames(s, 5)
    P.face(s, 'right')
    take(s)
    assert.equal(s.echo.dir, 'right', 'Echo starts facing the wall away from the sprung shield')
    go(s, ARMOURY, 4, 7)
    use(s, 'down')
    go(s, ARMOURY, 5, 5)
    P.swing(s, 'up')
    P.frames(s, 30)
    assert.ok(s.flags['under.case'], 'Echo auto-aims left and turns the sprung shield to solve THE ARMOURY')
    // Once under.case is solved, Echo stops snapping back to the already-solved sprung shield.
    const solvedTile = tile(s, at(...ARMOURY, 12, 8))
    P.swing(s, 'up')
    P.frames(s, 20)
    assert.equal(tile(s, at(...ARMOURY, 12, 8)), solvedTile, 'solved sprung shield stays undisturbed')
  })
})
