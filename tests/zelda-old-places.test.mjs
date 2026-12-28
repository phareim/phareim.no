// What the old places say of the Paperwood (docs/worlds/paperwood.md, "The old places answer"), with the real talk code. The
// promise: whatever order the wood and the old quests are taken in, nobody forgets a gift or a step of a quest. Then
// what the wood leaves in the old maps: three decks, the watch on Mossa's table, Alma at the door, and Luna, who will not
// go down.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

const zelda = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')
const esbuild = createRequire(import.meta.url)('esbuild')
let Z, P, X
before(async () => {
  Z = await load()
  P = walker(Z)
  const out = esbuild.buildSync({
    stdin: {
      contents: `export { wrapText } from '../base/pixel/font'; export { subst, TOUCH_KEYS, KEYBOARD_KEYS } from './keys'; export { speakerOf } from './render/hud'; export { MESSAGES } from './world/messages'`,
      resolveDir: zelda, loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  X = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const shrooms = ['took:ww.shroom1', 'took:ww.shroom2', 'took:ww.shroom3']
const night = ['item:prism']
const wood = ['item:trackBoots', 'item:trackVoice', 'pw.done']

/**
 * Who has something to give or to pass on, what may have happened before the hero comes by (each line one happening,
 * in any order among them and between any two talks), and what must have come of it once its needs are met. `atMost`:
 * how many of their once-lines may stand in front of what they always say.
 */
const PEOPLE = {
  'mossa': {
    happen: [['item:cassette'], ['pw.leader.seen'], ...wood.map(f => [f]), shrooms, night, ['luna'], ['luna.home']],
    due: [[[], 'got:mossa:waffle'], [shrooms, 'got:mossa:heartPiece'], [['pw.done'], 'pw.home']],
  },
  'troll': {
    happen: [['item:hat'], ['q.bridge.met'], ['pw.done'], ['pw.alma.met'], ['bridge.down'], ['deck.troll'], night],
    due: [[['item:hat'], 'got:troll:bigBag'], [['q.bridge.met'], 'q.bridge.word']],
  },
  'dusty': {
    happen: [['item:cassette'], ['item:tube'], ['item:trackBoots'], ['pw.done'], ['gateShut'], night],
    due: [[['item:tube'], 'got:dusty:heartPiece']],
  },
  'keeper': {
    happen: [['item:cassette'], ['item:sword'], ['deck.leader'], ['pw.done'], night, ['luna'], ['item:bombBag'], ['boss'], ['gateShut'], ['fell']],
    due: [[['item:sword'], 'got:keeper:artHop']],
    // A gift apart, what he says once never keeps his quest line waiting for more than two presses.
    atMost: 2,
  },
  'luna': {
    happen: [['item:cassette'], ['item:waffle'], ['under.landing.seen'], ['gateShut'], ['pw.done'], ['luna.home'], ['boss'], ['said.mossa.luna'], ['item:picture'], ['item:prism']],
    due: [[['item:waffle'], 'luna.fed']],
  },
  'toby': { happen: [['item:walkie'], ['luna'], ['boss'], night], due: [[['item:walkie'], 'got:toby:bits50']] },
  'max': { happen: [['luna'], ['boss'], ['item:hook'], ['mistral'], ['gateShut'], night], due: [[[], 'got:max:bombs5']] },
  'owl': { happen: [['riddle1', 'riddle2'], ['riddle3'], ['deck.grove'], ['pw.done'], night], due: [] },
  // (He is told of his grave at the stone itself: `grave.found`, below.)
  'ghost': {
    happen: [['item:cassette'], ['item:sword', 'item:bombBag'], ['pw.done'], ['luna'], ['grave.found'], ['gateShut'], night],
    due: [[['item:bombBag', 'grave.found'], 'got:ghost:bits50'], [['item:bombBag'], 'grave.asked']],
  },
  'q.act.busker': { happen: [['deck.whisper'], ['deck.leader'], ['deck.label'], ['deck.window'], ['deck.whisper', 'deck.grove', 'deck.troll', 'deck.leader', 'deck.label', 'deck.window', 'deck.reel', 'deck.understory'], ['item:trackEngine'], ['pw.done'], night, ['said.boat.read'], ['said.boat.afloat']], due: [[['said.boat.read'], 'bo.letter']] },
  'q.map.kid': { happen: [['pw.done'], night], due: [] },
  // (`eve` is no flag but the visitor's own New Year, `GameState.eve`.)
  'kid': { happen: [['item:bombBag'], night, ['said.kid.chest', 'ny.given'], ['said.kid.chest', 'ny.given', 'ny.done'], ['eve']], due: [[['item:bombBag'], 'said.kid.chest']] },
  'vendor': { happen: [['item:sword'], night, ['ny.done']], due: [] },
  'townkid': { happen: [['item:sword'], night, ['eve']], due: [] },
  'ferryman': { happen: [['luna'], ['luna.home'], ['gateShut'], night], due: [] },
  // Who has nothing but what a night is to them.
  ...Object.fromEntries(['beach.guitar', 'beach.hippie2', 'beach.twirler', 'beach.sleeper'].map(id => [id, { happen: [['item:sword'], night], due: [] }])),
}

const entOf = id => Object.values(Z.WORLD.maps).flatMap(m => Object.values(m.marks)).find(m => m.ent.t === 'npc' && m.ent.id === id && !m.ent.id.includes('/')).ent

/** A game with the hero standing at somebody's side, turned to them. `flags`: what has happened. */
function beside(id, flags = []) {
  const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'start' } })
  for (const f of flags) s.flags[f] = true
  const [map, def] = Object.entries(Z.WORLD.maps).find(([, m]) => Object.values(m.marks).some(k => k.ent.t === 'npc' && k.ent.id === id))
  Z.enterMap(Z.WORLD, s, map, Object.keys(Z.mapInfo(Z.WORLD, map).entries)[0], [])
  Object.assign(s, { mode: 'play', dialog: null })
  s.map.enemies = []
  const n = s.map.npcs.find(q => q.id === id)
  assert.ok(n, `${id} is in ${def.name}`)
  const [dx, dy, dir] = [[0, 1, 'up'], [1, 0, 'left'], [-1, 0, 'right'], [0, -1, 'down']].find(([x, y]) => !Z.solidTile(Z.WORLD, s.map, Math.floor(n.x + x), Math.floor(n.y + y), 'hero'))
  Object.assign(s.hero, { x: n.x + dx * 0.9, y: n.y + dy * 0.9, dir, auto: null })
  return s
}

describe('the promise', () => {
  it('nothing old is lost, whatever order it is all taken in', () => {
    let states = 0
    for (const [id, { happen, due, atMost = Infinity }] of Object.entries(PEOPLE)) {
      const s = beside(id)
      const here = { x: s.hero.x, y: s.hero.y, dir: s.hero.dir }
      const n = s.map.npcs.find(q => q.id === id)
      const stand = { x: n.x, y: n.y }
      const start = structuredClone(s.inv)
      const inv0 = { ...start, sword: false }
      /** One press of A beside them with these flags: what is set after it, what was said, and whether it asked for an answer (`second`: the other one is given). */
      const talk = (flags, second = false) => {
        s.flags = Object.fromEntries(flags.map(f => [f, true]))
        s.inv = { ...structuredClone(inv0), sword: flags.includes('item:sword'), bombBag: flags.includes('item:bombBag'), prism: flags.includes('item:prism') }
        s.eve = flags.includes('eve')
        s.mode = 'play'
        s.dialog = null
        s.luna = null
        // (Luna goes along once she is fed: put her back at her fort for the next question.)
        if (!s.map.npcs.includes(n)) s.map.npcs.push(n)
        Object.assign(n, stand)
        Object.assign(s.hero, here, { act: 'idle', auto: null, talkRest: 0 })
        s.map.enemies = []
        Z.stepGame(Z.WORLD, s, 1 / 60, inp({ aPress: true, a: true }))
        assert.equal(s.mode, 'dialog', `${id} says something with ${flags.join(' ') || 'nothing'}`)
        const said = s.dialog.lines.join('|')
        const asks = !!s.dialog.ask
        if (second) P.other(s)
        P.settle(s)
        return { said, asks, flags: Object.keys(s.flags).filter(f => s.flags[f] === true).sort() }
      }
      const seen = new Map()
      /** Where the other answer leads, from wherever there is a question. */
      const over = new Map()
      const heard = new Set()
      const queue = [[]]
      const key = f => f.join(' ')
      const next = (flags) => {
        const k = key(flags)
        if (!seen.has(k)) {
          const r = talk(flags)
          heard.add(r.said)
          seen.set(k, r.flags)
          queue.push(flags)
          if (r.asks) { over.set(k, talk(flags, true).flags); queue.push(over.get(k)) }
        }
        return seen.get(k)
      }
      next([])
      while (queue.length) {
        const flags = queue.shift()
        // A talk, or something happens.
        next(next(flags))
        for (const what of happen) next([...new Set([...flags, ...what])].sort())
        // Whoever comes by often enough from here has everything their happenings have earned, or is asked for it.
        let at = flags
        const had = new Set()
        let once = 0
        for (let i = 0; i < 12; i++) {
          const to = next(at)
          if (to.length > at.length && !to.some(f => f.startsWith('got:') && !at.includes(f))) once++
          for (const f of over.get(key(at)) ?? []) had.add(f)
          at = to
        }
        for (const f of at) had.add(f)
        // (The Prism is had by nobody with the king up or the Gate open.)
        if (!flags.includes('item:prism') || (flags.includes('boss') && flags.includes('gateShut'))) assert.ok(once <= atMost, `${id}: ${once} lines before the quest, from: ${key(flags)}`)
        for (const [needs, gift] of due) {
          if (needs.every(f => flags.includes(f))) assert.ok(had.has(gift), `${id}: ${gift} never comes, from: ${key(flags)}`)
        }
      }
      states += seen.size
      // And nobody has a line of the wood, or of the king's fall, that no order brings out.
      for (const b of entOf(id).talk) {
        const w = b.when ? JSON.stringify(b.when) : ''
        if (/pw\.|deck\.|said\.|track|bridge|under\.|fell|\.night|grave\.|ghost\.|bo\.|"flags?":\[?"boss"/.test(w) || b.clear) assert.ok(heard.has(b.lines.join('|')), `${id} is never heard to say: ${b.lines[0]}`)
      }
    }
    assert.ok(states > 500, `${states} states`)
  })
})

describe('the ghost who has lost his grave', () => {
  it('fifteen stones can be read, one of them fits what he remembers, and HIS is the answer to that one only', () => {
    const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'graves' } })
    Object.assign(s.flags, { 'item:sword': true, 'item:bombBag': true })
    Object.assign(s.inv, { sword: true, bombBag: true })
    const info = Z.mapInfo(Z.WORLD, 'overworld')
    const stones = info.marks.filter(m => m.ent.t === 'sign' && info.base[m.y * info.w + m.x] === 'G')
    assert.equal(stones.length, info.base.filter(t => t === 'G').length)
    assert.equal(stones.length, 15)
    /** Walk up to a stone from the south and read it; `second`: to its question the other answer is given. */
    const read = ({ x, y }, second) => {
      s.map.enemies = []
      P.walkTo(s, x, y + 1)
      P.face(s, 'up')
      P.step(s, inp({ aPress: true, a: true }))
      const { lines, ask } = s.dialog
      if (second) P.other(s)
      P.settle(s)
      return { line: lines[0], asks: !!ask }
    }
    const cut = new Map(stones.map(m => [m, read(m)]))
    assert.ok([...cut.values()].every(r => !r.asks), 'nobody has asked yet')
    const worn = stones.filter(m => cut.get(m).line === '(THE NAME HAS WORN OFF.)')
    assert.equal(worn.length, 5)
    const baker = from => stones.some(m => m.y === from.y && Math.abs(m.x - from.x) === 3 && cut.get(m).line.startsWith('THE BAKER'))
    const feet = from => stones.filter(m => m.x === from.x && m.y > from.y).sort((a, b) => a.y - b.y)[0]
    const fits = worn.filter(m => baker(m) && cut.get(feet(m)).line === 'HE SAID IT WOULD RAIN.')
    assert.equal(fits.length, 1)
    P.talkTo(s, 'ghost')
    assert.ok(s.flags['grave.asked'])
    for (const m of worn.filter(m => m !== fits[0])) assert.ok(read(m).asks && !s.flags['grave.found'], `not ${m.x},${m.y}`)
    read(fits[0], true)
    assert.ok(!s.flags['grave.found'], 'NOT HIS is not an answer')
    // (With a jelly at his elbow the press is a blow, whatever stands before him.)
    const at = { x: s.hero.x + 1.4, y: s.hero.y }
    s.map.enemies = [{ id: 'jelly', kind: 'zapper', ...at, r: Z.STATS.zapper.r, hp: 3, maxHp: 3, dir: 'left', cell: 0, invuln: 0, stun: 0, knock: null, ai: { mode: 'idle', t: 99, tell: 0 }, home: at, dead: false, flash: 0 }]
    assert.equal(Z.aWould(Z.WORLD, s), 'blade')
    s.map.enemies = []
    assert.equal(Z.aWould(Z.WORLD, s), 'read')
    read(fits[0])
    assert.ok(s.flags['grave.found'])
    const { bits } = s.inv
    P.talkTo(s, 'ghost')
    assert.equal(s.inv.bits, bits + 50)
    assert.ok([...worn].every(m => !read(m).asks), 'and nothing is asked of anybody after that')
  })
})

describe('the two sides of the tape', () => {
  it('a line of one side is said there, and never on the other, whatever else it asks for', () => {
    let asked = 0
    for (const [map, def] of Object.entries(Z.WORLD.maps)) {
      for (const { ent } of Object.values(def.marks)) {
        for (const when of [ent.talk, ent.alt].flat().map(b => b?.when)) {
          if (!when?.view) continue
          const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'start' } })
          for (const f of [when.flag, ...(when.flags ?? []), when.item && `item:${when.item}`]) if (f) s.flags[f] = true
          for (const view of ['flat', 'iso']) {
            s.view = view
            assert.equal(Z.condMet(s, Z.WORLD, when, -1), view === when.view, `${map}/${ent.id}: ${JSON.stringify(when)} on ${view}`)
          }
          asked++
        }
      }
    }
    assert.ok(asked >= 20, `${asked} lines belong to one side`)
  })
})

describe('what the wood leaves in the old places', () => {
  it('the QUEST line speaks of the wood in the wood, and after the quest; never once it is quiet', () => {
    const s = Z.createGame(Z.WORLD, { seed: 5 })
    Object.assign(s.inv, { sword: true, bombBag: true })
    const quest = Z.objective(s)
    Z.enterMap(Z.WORLD, s, 'paperwood', 'heads', [])
    const said = new Set()
    for (const f of ['', 'item:pencil', 'item:trackBoots', 'item:trackEngine', 'item:trackSteel', 'item:trackVoice', 'under.machine']) {
      if (f) s.flags[f] = true
      said.add(Z.objective(s))
      assert.ok(Z.objective(s).length <= Z.QUEST_ROOM, Z.objective(s))
    }
    assert.equal(said.size, 7, 'each step has a line of its own')
    assert.ok(!said.has(quest))
    s.flags['pw.done'] = true
    assert.ok(quest.startsWith(Z.objective(s)), 'back to the quest as it was')
    assert.equal(Z.questHint(Z.QUEST_STEPS, true), 'THE PAPERWOOD IS QUIET NOW. THE SUN SETS WHEN IT LIKES.')
  })

  it('three decks stand where nobody has to walk, and play the hiring of the crew on Side B', () => {
    for (const [map, id, first] of [['overworld', 'whisper', 'BO: SO YOU WANT A VAN.'], ['wildwood', 'grove', 'ALMA: THEY SAY YOU KNOW THE WAY TO HIS HOUSE.'], ['wildwood', 'troll', 'TROLL: TOLL.']]) {
      const info = Z.mapInfo(Z.WORLD, map)
      const mark = info.marks.find(m => m.ent.t === 'deck' && m.ent.id === id)
      const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'start' } })
      s.flags['item:sword'] = s.inv.sword = true
      Z.enterMap(Z.WORLD, s, map, Object.keys(info.entries)[0], [])
      const go = (view) => {
        Z.setViewRule(s, view)
        Object.assign(s, { mode: 'play', dialog: null })
        s.map.enemies = []
        Object.assign(s.hero, { x: mark.x + 0.5, y: mark.y + 1.4, dir: 'up', auto: null, talkRest: 0 })
        Z.stepGame(Z.WORLD, s, 1 / 60, inp({ aPress: true, a: true }))
        const said = s.dialog?.lines ?? []
        P.settle(s)
        return said
      }
      assert.equal(go('flat')[0], mark.ent.a[0], id)
      assert.ok(!s.flags[`deck.${id}`], `${id} is not heard on Side A`)
      assert.equal(go('iso')[0], first)
      assert.equal(s.flags[`deck.${id}`], true)
      // It takes no way from anybody: what was joined round it is joined still.
      const free = (x, y) => !Z.solidTile(Z.WORLD, s.map, x, y, 'hero')
      const ring = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, y]) => free(mark.x + x, mark.y + y))
      const parts = ring.filter((v, i) => v && !ring[(i + 7) % 8]).length
      assert.ok(parts <= 1, `${id} stands in a way through`)
    }
  })

  it('Mossa gives the watch when her sister is home, and Alma stands at the door from then on', () => {
    const before = beside('mossa', ['item:sword'])
    Z.enterMap(Z.WORLD, before, 'wildwood', 'mossa', [])
    assert.ok(!before.map.npcs.some(n => n.id === 'alma'), 'nobody at the door before')
    const s = beside('mossa', ['item:sword', 'pw.done', 'got:mossa:waffle', 'got:mossa:heartPiece'])
    const watch = Z.mapInfo(Z.WORLD, 'mossa').marks.find(m => m.ent.id === 'mossa.watch')
    const pieces = s.inv.pieces
    P.pressA(s)
    assert.equal(s.flags['pw.home'], true)
    P.walkTo(s, watch.x, watch.y + 1)
    P.frames(s, 20, inp({ move: { x: 0, y: -1 } }))
    P.settle(s)
    assert.equal(s.flags['took:mossa.watch'], true, 'off the table, from its edge')
    assert.equal(s.inv.pieces, pieces + 1)
    Z.enterMap(Z.WORLD, s, 'wildwood', 'mossa', [])
    P.talkTo(s, 'alma')
    assert.equal(s.flags['pw.alma.met'], true)
  })

  it('the letter in the wood can be given to Bo or kept from him, for as long as he asks; given, it floats when one next comes by', () => {
    const s = beside('paperboat', ['item:cassette'])
    const lies = id => s.map.npcs.some(n => n.id === id)
    P.pressA(s)
    assert.ok(!s.flags['said.boat.read'], 'on Side A it is a boat')
    Z.setViewRule(s, 'iso')
    P.pressA(s)
    assert.ok(s.flags['said.boat.read'])
    Z.setViewRule(s, 'flat')
    // NOTHING, twice, which is what a player says who taps through him; what he has always said is said in between.
    P.talkTo(s, 'q.act.busker')
    assert.ok(s.flags['bo.asked'] && !s.flags['bo.letter'])
    const said = []
    for (let i = 0; i < 4; i++) {
      s.hero.talkRest = 0
      P.step(s, inp({ aPress: true, a: true }))
      said.push(s.dialog.lines[0])
      P.settle(s)
    }
    assert.deepEqual(said.map(l => l === 'BO: YOU ARE SURE THERE WAS NOTHING?'), [false, true, false, true])
    assert.ok(!s.flags['bo.letter'])
    P.pressA(s)
    P.talkTo(s, 'q.act.busker', { other: true })
    assert.ok(s.flags['bo.letter'], 'THE LETTER')
    assert.ok(!lies('bo.boat'), 'not under his eyes')
    Z.enterMap(Z.WORLD, s, 'overworld', 'start', [])
    assert.ok(lies('bo.boat'))
    P.talkTo(s, 'bo.boat')
    assert.ok(s.flags['said.boat.afloat'])
    Z.enterMap(Z.WORLD, s, 'paperwood', 'heads', [])
    assert.ok(!lies('paperboat'), 'and not in the wood any more')
  })

  it('Luna says it once at the hole in the wood, does not go down, and is there again when the hero is up', () => {
    const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'start' } })
    Object.assign(s.flags, { 'item:sword': true, luna: true, 'luna.fed': true, 'pw.tape.down': true, 'pw.heads.seen': true })
    s.inv.sword = true
    Z.enterMap(Z.WORLD, s, 'paperwood', 'heads', [])
    Object.assign(s, { mode: 'play', dialog: null })
    assert.ok(s.luna, 'she is along')
    const hole = Z.mapInfo(Z.WORLD, 'paperwood').entries.spine
    Object.assign(s.hero, { x: hole.x, y: hole.y - 0.4, auto: null })
    s.map.enemies = []
    Z.stepGame(Z.WORLD, s, 1 / 60, inp())
    assert.equal(s.mode, 'dialog')
    assert.match(s.dialog.lines[0], /^LUNA: YOU GO DOWN\./)
    P.settle(s)
    assert.equal(s.flags['said.luna.stays'], true)
    P.frames(s, 30)
    assert.equal(s.mode, 'play', 'once')
    Z.enterMap(Z.WORLD, s, 'understory', 'spine', [])
    assert.equal(s.luna, null, 'not under the wood')
    Z.enterMap(Z.WORLD, s, 'paperwood', 'spine', [])
    assert.ok(s.luna, 'by the hole, listening')
  })

  it('answers when all eight tapes are heard or all thirty foes are in the Monster Book, without masking gifts', () => {
    const ALL_DECKS = ['deck.whisper', 'deck.grove', 'deck.troll', 'deck.leader', 'deck.label', 'deck.window', 'deck.reel', 'deck.understory']
    const PAGES = [1, 2, 3, 4, 5].map(n => `took:pw.page${n}`)
    // Folio still sews the book and gives his Heart Piece before commenting on the Monster Book, all 8 decks, the storm, or blade mastery.
    const f = beside('folio', [...PAGES, ...ALL_DECKS, 'book.complete', 'storm.home', 'moves.mastered'])
    P.pressA(f)
    assert.equal(f.flags['got:folio:heartPiece'], true, 'Folio gift is never masked')
    P.pressA(f)
    assert.equal(f.flags['said.folio.book'], true)
    P.pressA(f)
    assert.equal(f.flags['said.folio.alldecks'], true)
    P.pressA(f)
    assert.equal(f.flags['said.folio.storm'], true)
    P.pressA(f)
    assert.equal(f.flags['said.folio.moves'], true)
    // Alma still sets pw.alma.met on first meeting before commenting on all 8 decks.
    const a = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'start' } })
    for (const flag of ['pw.done', ...ALL_DECKS]) a.flags[flag] = true
    Z.enterMap(Z.WORLD, a, 'wildwood', 'mossa', [])
    P.talkTo(a, 'alma')
    assert.equal(a.flags['pw.alma.met'], true, 'Alma first meet is never masked')
    P.talkTo(a, 'alma')
    assert.equal(a.flags['said.alma.alldecks'], true)
    // Bert & Petter react once to Monster Book 30/30 completion and 9/9 blade mastery.
    const b = beside('bert', ['under.bert', 'book.complete', 'moves.mastered'])
    b.zoneIndex = Math.floor(b.hero.y / 12) * 4 + Math.floor(b.hero.x / 16)
    P.pressA(b)
    assert.equal(b.flags['said.bert.book'], true)
    P.pressA(b)
    assert.equal(b.flags['said.bert.moves'], true)
    const p = beside('petter', ['book.complete', 'moves.mastered'])
    P.pressA(p)
    assert.equal(p.flags['said.petter.book'], true)
    P.pressA(p)
    assert.equal(p.flags['said.petter.moves'], true)
  })

  it('keeps dusk hours at Mirror Lake and outside Mossa\'s cottage without cloning or masking gifts', () => {
    const FACE = /^[A-Z0-9ÆØÅ .,!?'":;\-()[\]/#%&+=*·↑↓←→\n]*$/
    const owMarks = Z.mapInfo(Z.WORLD, 'overworld').marks
    const wwMarks = Z.mapInfo(Z.WORLD, 'wildwood').marks
    const duskMarks = [
      owMarks.find(m => m.ent.t === 'npc' && m.ent.id === 'keeper.lake'),
      wwMarks.find(m => m.ent.t === 'npc' && m.ent.id === 'alma.dusk'),
      wwMarks.find(m => m.ent.t === 'npc' && m.ent.id === 'mossa.dusk'),
    ]
    for (const mk of duskMarks) {
      assert.ok(mk && mk.ent.t === 'npc', 'dusk mark present in mapInfo')
      for (const b of mk.ent.talk) {
        for (const l of b.lines) {
          for (const keys of [X.KEYBOARD_KEYS, X.TOUCH_KEYS]) {
            const shown = X.subst(l, keys)
            assert.match(shown, FACE, `dusk line in pixel font: ${l}`)
            assert.ok(X.speakerOf(shown, mk.ent.look), `dusk line has nameplate: ${l}`)
            assert.ok(X.wrapText(shown, 180).length <= 3, `dusk line <= 3 rows at 180px: ${l}`)
          }
        }
      }
    }

    const talkBeside = (s, id) => {
      const n = s.map.npcs.find(q => q.id === id)
      assert.ok(n, `${id} present on ${s.map.id}`)
      const [dx, dy, dir] = [[0, 1, 'up'], [1, 0, 'left'], [-1, 0, 'right'], [0, -1, 'down']]
        .find(([x, y]) => !Z.solidTile(Z.WORLD, s.map, Math.floor(n.x + x), Math.floor(n.y + y), 'hero'))
      Object.assign(s.hero, { x: n.x + dx * 0.9, y: n.y + dy * 0.9, dir, auto: null, talkRest: 0 })
      s.map.enemies = []
      Z.stepGame(Z.WORLD, s, 1 / 60, inp({ aPress: true, a: true }))
      assert.equal(s.mode, 'dialog', `${id} opens dialog`)
      const lines = [...s.dialog.lines]
      P.settle(s)
      return lines
    }

    // Keeper stays at Home Glade until BOTH item:prism and item:artHop are owned.
    const noHop = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'glade' } })
    noHop.flags['item:prism'] = true
    noHop.daytime = 20
    Z.enterMap(Z.WORLD, noHop, 'overworld', 'glade', [])
    assert.ok(noHop.map.npcs.some(n => n.id === 'keeper'), 'Keeper stays at Home Glade before artHop')
    assert.ok(!noHop.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake hidden before artHop')

    // At dusk 0..40 with prism + artHop: Home Glade Keeper is away, Mirror Lake Keeper clocks 20:31, and Side B swaps to his 1986 ghost.
    const lake = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'overworld', entry: 'lake' } })
    Object.assign(lake.flags, { 'item:prism': true, 'item:artHop': true, 'item:cassette': true })
    lake.daytime = 20
    Z.enterMap(Z.WORLD, lake, 'overworld', 'lake', [])
    assert.ok(!lake.map.npcs.some(n => n.id === 'keeper'), 'Home Glade Keeper away during 0..40')
    assert.deepEqual(talkBeside(lake, 'keeper.lake'), ['KEEPER: SHH. IT IS NEARLY DOWN. ...20:31.'])
    Z.setViewRule(lake, 'iso')
    Z.stepGame(Z.WORLD, lake, 1 / 60, inp())
    assert.ok(!lake.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake hides on Side B (no double Keeper)')
    assert.ok(Z.ghostsOn(Z.WORLD, lake).some(g => g.id === 'then.lake.keeper'), '1986 ghost takes his place on Side B')

    // Past dusk (daytime = 50): Mirror Lake Keeper leaves and Home Glade Keeper is back.
    lake.view = 'flat'
    lake.daytime = 50
    Z.enterMap(Z.WORLD, lake, 'overworld', 'glade', [])
    assert.ok(lake.map.npcs.some(n => n.id === 'keeper'), 'Home Glade Keeper returns after dusk 0..40')
    assert.ok(!lake.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake gone after dusk 0..40')

    // Kitchen Mossa never leaves at dusk if any gift or Alma meeting is still open; once all 6 flags hold, she duels Alma outside on Side A and hides on Side B.
    const DUSK_DUEL = ['item:prism', 'pw.done', 'pw.home', 'pw.alma.met', 'got:mossa:waffle', 'got:mossa:heartPiece']
    for (const drop of DUSK_DUEL) {
      const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'mossa', entry: 'door' } })
      for (const f of DUSK_DUEL) if (f !== drop) s.flags[f] = true
      s.daytime = 20
      Z.enterMap(Z.WORLD, s, 'mossa', 'door', [])
      assert.ok(s.map.npcs.some(n => n.id === 'mossa'), `kitchen Mossa stays when ${drop} is missing`)
      Z.enterMap(Z.WORLD, s, 'wildwood', 'mossa', [])
      assert.ok(!s.map.npcs.some(n => n.id === 'alma.dusk' || n.id === 'mossa.dusk'), `yard duel hidden when ${drop} is missing`)
    }

    const yard = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'mossa', entry: 'door' } })
    for (const f of [...DUSK_DUEL, 'item:cassette']) yard.flags[f] = true
    yard.daytime = 5
    Z.enterMap(Z.WORLD, yard, 'mossa', 'door', [])
    assert.ok(!yard.map.npcs.some(n => n.id === 'mossa'), 'kitchen Mossa away during dusk 0..60 once all gifts are done')
    Z.enterMap(Z.WORLD, yard, 'wildwood', 'mossa', [])
    assert.ok(!yard.map.npcs.some(n => n.id === 'alma'), 'stationary Alma away during dusk duel')
    assert.deepEqual(talkBeside(yard, 'alma.dusk'), ['ALMA: ONE, TWO, AND YOU ARE LATE. AGAIN.'])
    assert.match(talkBeside(yard, 'mossa.dusk')[0], /^MOSSA: /)
    yard.daytime = 25
    assert.match(talkBeside(yard, 'alma.dusk')[0], /^ALMA: /)
    assert.match(talkBeside(yard, 'mossa.dusk')[0], /^MOSSA: /)
    Z.setViewRule(yard, 'iso')
    Z.stepGame(Z.WORLD, yard, 1 / 60, inp())
    assert.ok(!yard.map.npcs.some(n => n.id === 'alma.dusk' || n.id === 'mossa.dusk'), 'dusk duel hides on Side B')
  })

  it('keeps S9 Dictaphone messages and Q5 ONCE riddle/aside pixel-font clean, <= 3 rows at 180px, and post-game reachable', () => {
    const FACE = /^[A-Z0-9ÆØÅ .,!?'":;\-()[\]/#%&+=*·↑↓←→\n]*$/
    assert.equal(X.MESSAGES.length, 5)
    for (const msg of X.MESSAGES) {
      const sender = entOf(msg.from)
      const recipient = entOf(msg.to)
      assert.ok(sender && recipient, `message ${msg.id} marks exist (${msg.from} -> ${msg.to})`)
      for (const [list, who] of [[msg.rec, sender.look], [msg.play, msg.who ?? recipient.look]]) {
        assert.ok(list.length > 0, `message ${msg.id} has lines`)
        for (const l of list) {
          for (const keys of [X.KEYBOARD_KEYS, X.TOUCH_KEYS]) {
            const shown = X.subst(l, keys)
            assert.match(shown, FACE, `S9 pixel font (${msg.id}): ${l}`)
            if (!shown.startsWith('(')) assert.ok(X.speakerOf(shown, who), `S9 nameplate (${msg.id}/${who}): ${l}`)
            assert.ok(X.wrapText(shown, 180).length <= 3, `S9 <= 3 rows at 180px (${msg.id}): ${l}`)
          }
        }
      }
    }

    // Q5 ONCE code gated on riddle1 + riddle2, Owl lines clean, Luna aside <= 28 chars.
    const onceCode = Z.WORLD.maps.wildwood.codes.find(c => c.word === 'ONCE')
    assert.ok(onceCode && onceCode.flag === 'riddle3', 'WILDWOOD has ONCE -> riddle3')
    assert.deepEqual(onceCode.when, { flags: ['riddle1', 'riddle2'] })
    const owl = entOf('owl')
    for (const b of owl.talk) for (const l of b.lines) {
      for (const keys of [X.KEYBOARD_KEYS, X.TOUCH_KEYS]) {
        const shown = X.subst(l, keys)
        assert.match(shown, FACE, `Owl pixel font: ${l}`)
        assert.ok(X.speakerOf(shown, 'owl'), `Owl nameplate: ${l}`)
        assert.ok(X.wrapText(shown, 180).length <= 3, `Owl <= 3 rows at 180px: ${l}`)
      }
    }
    const lunaOnce = Z.WORLD.asides.find(a => a.id === 'luna.once')
    assert.ok(lunaOnce && lunaOnce.line.length <= 28 && FACE.test(lunaOnce.line), 'luna.once aside valid')

    // Post-message Paperwood NPC lines beat pw.done / bridge.down.
    const sol = beside('papersoldier', ['pw.done', 'msg.done:soldier'])
    Z.stepGame(Z.WORLD, sol, 1 / 60, inp({ aPress: true, a: true }))
    assert.match(sol.dialog.lines[0], /^SOLDIER: OFF DUTY\./)
    P.settle(sol)

    const br = beside('bridge', ['bridge.down', 'msg.done:bridge'])
    Z.stepGame(Z.WORLD, br, 1 / 60, inp({ aPress: true, a: true }))
    assert.match(br.dialog.lines[0], /^BRIDGE: WALK IN THE MIDDLE\. MY KNEES ARE PINE/)
    P.settle(br)
  })
})
