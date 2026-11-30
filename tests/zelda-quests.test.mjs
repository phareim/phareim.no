// The five questlines that run through the lands (docs/worlds/atlas.md, "The stories start in the old world"),
// talked through from start to end in the real maps: each person is found where they stand, walked up to and
// talked to, and each step sets the flag the next one reads. The first step of every line stands on the
// hand-made coast or in the Wildwood; the rest are out in the lands.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

let Z
let P
before(async () => {
  Z = await load()
  P = walker(Z)
})

/** A hero out of the old world's start with the gear the lines need, and `flags` already set. */
function hero(...flags) {
  const s = Z.createGame(Z.WORLD, { seed: 3, at: { map: 'overworld', entry: 'start' } })
  Object.assign(s.inv, { sword: true, bombBag: true, bombs: 10, hook: true })
  for (const f of ['item:sword', 'item:bombBag', 'item:hook', 'intro', ...flags]) s.flags[f] = true
  return s
}

const LINES = {
  'the cracked bell': [
    ['q.bell.girl', 'q.bell.heard'], ['q.bell.ringer', 'q.bell.crack'], ['q.bell.forewoman', 'q.bell.ore'], ['q.gunn', 'q.bell.chrome'],
    ['q.bell.forewoman', 'q.bell.cast'], ['q.bell.ringer', 'q.bell.rung'], ['q.bell.home', 'got:q.bell.home:bits50'],
  ],
  'the surveyor\'s pages': [
    ['q.map.kid', 'q.map.p1'], ['q.map.surveyor', 'q.map.asked'], ['q.map.programs', 'q.map.p2'], ['q.map.cairn', 'q.map.p3'],
    ['q.map.paperboy', 'q.map.p4'], ['q.map.surveyor', 'q.map.done'],
  ],
  'the stolen last act': [['q.act.busker', 'q.act.heard'], ['q.act.prompter', 'q.act.trap'], ['q.act.repairman', 'q.act.tape'], ['q.act.director', 'q.act.done']],
  'the clean seed': [
    ['q.seed.tender', 'q.seed.heard'], ['q.seed.keeper', 'q.seed.well'], ['q.seed.spirit', 'q.seed.got'], ['q.seed.bed', 'q.seed.planted'],
    ['q.seed.tender', 'got:q.seed.tender:bits50'],
  ],
  'Bror\'s lamp': [['q.lamp.miner', 'q.lamp.heard'], ['q.gunn', 'q.lamp.ask'], ['q.lamp.bror', 'q.lamp.got'], ['q.gunn', 'q.lamp.done']],
}

describe('the questlines', () => {
  for (const [name, steps] of Object.entries(LINES)) {
    it(`talks ${name} through from the coast to its end`, () => {
      const s = hero()
      for (const [who, flag] of steps) {
        P.talkTo(s, who)
        assert.ok(s.flags[flag], `${who} sets ${flag}`)
      }
      // The first step stands on the hand-made coast or in the Wildwood.
      assert.ok(!Z.WORLD.maps[P.whereIs(steps[0][0]).map].away, `${steps[0][0]} starts the line in the old world`)
    })
  }
})

describe('Gunn, on the story', () => {
  const BOTH = ["GUNN: BROR IS FINE. THE LETTERS ARE LIT. I'VE RUN OUT OF THINGS TO WAIT FOR."]
  const SIGN = ['GUNN: THE SIGN IS LIT. NOW ALL IT NEEDS IS A TOWN UNDER IT.']
  const DUST = ["GUNN: THE SUN SET. EVERY LETTER ON THE HILL IS LIT. I'M NOT CRYING. IT'S LUMEN DUST."]

  it('has a line for a lamp brought home and a sign lit, and speaks of the lumen dust once after the sunset', () => {
    assert.deepEqual(P.talkTo(hero('q.lamp.done', 'q.lumenby.sign.done'), 'q.gunn'), BOTH)
    for (const [flags, after] of [[[], SIGN], [['q.lamp.done'], BOTH]]) {
      const s = hero('item:prism', 'q.lumenby.sign.done', ...flags)
      assert.deepEqual(P.talkTo(s, 'q.gunn'), DUST)
      assert.ok(s.flags['lumenby.sunset'])
      assert.deepEqual(P.talkTo(s, 'q.gunn'), after)
      assert.deepEqual(P.talkTo(s, 'q.gunn'), after)
    }
  })

  it('pays a heart piece for the lamp and one for the sign, whichever comes first, and no third', () => {
    for (const order of [['q.lamp.got', 'q.lumenby.sign7'], ['q.lumenby.sign7', 'q.lamp.got']]) {
      const s = hero('q.lumenby.sign1', 'q.lumenby.sign2', 'q.lumenby.sign3', 'q.lumenby.sign4', 'q.lumenby.sign5', 'q.lumenby.sign6')
      for (const [i, flag] of order.entries()) {
        s.flags[flag] = true
        P.talkTo(s, 'q.gunn')
        assert.equal(s.inv.pieces, i + 1, `a piece after ${flag}`)
      }
      assert.ok(s.flags['q.lamp.done'] && s.flags['q.lumenby.sign.done'])
      P.talkTo(s, 'q.gunn')
      assert.equal(s.inv.pieces, 2, `${order[0]} first: and no third`)
    }
  })
})

describe('Arne, on the story', () => {
  it('pays for the boots and starts the pages with a hero who shut the Gate before they met', () => {
    const s = hero('gateShut')
    const bits = s.inv.bits
    const first = P.talkTo(s, 'q.map.surveyor')
    assert.match(first.at(-1), /HERE, FOR BOOTS/)
    assert.equal(s.inv.bits, bits + 20)
    assert.ok(s.flags['q.map.asked'])
    assert.match(P.talkTo(s, 'q.map.surveyor').at(-1), /THE NEEDLE IS BACK ON NORTH/)
  })
})

describe('NPC talk with live map enemies present (S1)', () => {
  for (const id of ['q.bell.girl', 'sporelight.smelter2']) {
    it(`allows talking to ${id} without clearing s.map.enemies`, () => {
      const at = P.whereIs(id)
      assert.ok(at, `${id} exists`)
      const entries = Z.mapInfo(Z.WORLD, at.map).entries
      const entry = Object.entries(entries).sort(([, a], [, b]) => Math.abs(a.x - at.x) + Math.abs(a.y - at.y) - (Math.abs(b.x - at.x) + Math.abs(b.y - at.y)))[0][0]
      const s = hero()
      Z.enterMap(Z.WORLD, s, at.map, entry, [])
      assert.ok(s.map.enemies.length > 0, `${at.map} keeps its live enemies`)
      s.mode = 'play'
      s.dialog = null
      s.hero.auto = null
      const npc = s.map.npcs.find(n => n.id === id)
      assert.ok(npc, `${id} spawned`)
      const spots = [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']]
      const spot = spots.find(([dx, dy]) => !Z.circleBlocked(Z.WORLD, s.map, Math.floor(npc.x) + dx + 0.5, Math.floor(npc.y) + dy + 0.5, Z.HERO_R))
      assert.ok(spot, `open tile beside ${id}`)
      s.hero.x = Math.floor(npc.x) + spot[0] + 0.5
      s.hero.y = Math.floor(npc.y) + spot[1] + 0.5
      s.hero.dir = spot[2]
      s.hero.talkRest = 0
      assert.equal(Z.aWould(Z.WORLD, s), 'talk', `${id} is talkable with live enemies present`)
    })
  }
})

describe('cross-land whispers between quests and dungeons', () => {
  it('weaves Aslak, Arne, Gunn and Solveig into their lands\' dungeons without spoiling solutions', () => {
    // Aslak: glances at the lighthouse beam upstairs after ringing the bell until REASONS is home.
    const aslakBefore = P.talkTo(hero('q.bell.rung'), 'q.bell.ringer').join(' ')
    assert.match(aslakBefore, /LIGHTHOUSE BEAM/)
    const aslakAfter = P.talkTo(hero('q.bell.rung', 'item:weightReasons'), 'q.bell.ringer').join(' ')
    assert.doesNotMatch(aslakAfter, /LIGHTHOUSE BEAM/)

    // Arne: dry irritation about the examination inside his pyramid once his map is done, until SURPRISE is home.
    const arneBefore = P.talkTo(hero('q.map.done'), 'q.map.surveyor').join(' ')
    assert.match(arneBefore, /EXAMINATION INSIDE MY PYRAMID/)
    const arneAfter = P.talkTo(hero('q.map.done', 'item:weightSurprise'), 'q.map.surveyor').join(' ')
    assert.doesNotMatch(arneAfter, /EXAMINATION/)

    // Gunn: warm one-shot notice that the deep wall past Bror's rails went quiet once CREDIT is home.
    const g = hero('q.lamp.done', 'q.lumenby.sign.done', 'item:weightCredit')
    assert.match(P.talkTo(g, 'q.gunn').join(' '), /DEEP WALL PAST BROR'S RAILS WENT QUIET/)
    assert.ok(g.flags['lumenby.wall.quiet'])
    assert.doesNotMatch(P.talkTo(g, 'q.gunn').join(' '), /DEEP WALL/)

    // Solveig: folklore nod to Echo Barrow after Sigrid is home, until MEANING is held.
    const solveigBefore = P.talkTo(hero('q.bell.rung'), 'q.bell.tail').join(' ')
    assert.match(solveigBefore, /BARROW WEST OF HERE/)
    const solveigAfter = P.talkTo(hero('q.bell.rung', 'item:weightMeaning'), 'q.bell.tail').join(' ')
    assert.doesNotMatch(solveigAfter, /BARROW WEST OF HERE/)
  })
})
