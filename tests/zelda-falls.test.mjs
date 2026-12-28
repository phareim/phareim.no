// An old boss falls (`FALL`, `falling` in themes/zelda/engine/combat.ts): his flag is set by the blow, and until he is
// down nothing else has the stage. In the rooms they stand in, by whatever fells them, and through a save in the middle.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

const MET = ['king.met', 'miniboss.met', 'llama.met', 'mistral.met', 'deepseek.met', 'gemini.met', 'luna.said', 'mistral.told']
/** The hero before the boss of a kind, in the room it stands in; `flags` on top of what he knows. */
function stood(kind, flags = []) {
  const [map, def] = Object.entries(Z.WORLD.maps).find(([, d]) => Object.values(d.marks).some(m => m.ent?.t === 'enemy' && m.ent.kind === kind && m.ent.once))
  const ch = Object.keys(def.marks).find(k => def.marks[k].ent?.t === 'enemy' && def.marks[k].ent.kind === kind)
  const y = def.rows.findIndex(r => r.includes(ch))
  const s = Z.createGame(Z.WORLD, { seed: 5 })
  for (const f of [...MET, ...flags]) s.flags[f] = true
  s.inv.sword = true
  const ev = []
  Z.enterMap(Z.WORLD, s, map, '', ev, { x: [...def.rows[y]].indexOf(ch) + 0.5, y: y + 3.5 })
  Object.assign(s, { mode: 'play', dialog: null })
  s.hero.auto = null
  s.hero.hp = s.hero.maxHp = 10
  const go = (n = 1) => { for (let k = 0; k < n; k++) ev.push(...Z.stepGame(Z.WORLD, s, 1 / 60, Z.NO_INPUT)) }
  go()
  const foes = s.map.enemies.filter(e => e.kind === kind)
  return { s, ev, go, foes, c: () => Z.ctx(Z.WORLD, s, ev), once: foes[0].once }
}
/** One blow from dead, open to it. */
function ready({ foes }) { for (const e of foes) { e.hp = 1; e.invuln = 0; e.ai.mode = 'down'; e.ai.t = 5 } }
const lying = s => s.map.pickups.filter(p => !p.hidden).map(p => p.id).sort()

describe('an old boss falls', () => {
  it('has the room to itself for as long as it takes, and then what waited on it is there', () => {
    for (const kind of Object.keys(Z.FALL)) {
      const g = stood(kind)
      const { s, go, foes, once } = g
      const tiles = [...s.map.tiles]
      const had = lying(s)
      g.ev.length = 0
      s.map.projectiles.push({ id: 999, kind: 'spark', x: s.hero.x, y: s.hero.y - 1, vx: 0, vy: 6, r: 0.26, t: 0, life: 9, friendly: false })
      for (const e of foes) Z.killEnemy(g.c(), e)
      assert.equal(s.flags[once], true, `${kind}: the flag is set by the blow`)
      let n = 0
      while (Z.falling(s)) {
        go()
        n++
        assert.ok(n < 200, `${kind} never lands`)
        if (!Z.falling(s)) break
        assert.deepEqual([s.mode, s.hero.hp, s.map.projectiles.length], ['play', 10, 0], `${kind} at ${n}`)
        assert.deepEqual([lying(s), s.map.tiles], [had, tiles], `${kind} at ${n}: something else has the stage`)
        assert.equal(Z.hurtHero(g.c(), 2, s.hero.x, s.hero.y - 1), false)
      }
      assert.deepEqual(g.ev.filter(e => e.type === 'bossLies').map(e => e.kind), [kind], `${kind}: it is said once that it is down`)
      assert.ok(Math.abs(n / 60 - Z.FALL[kind]) < 0.04, `${kind} fell for ${n / 60} s`)
      go(2)
      assert.ok(s.mode === 'dialog' || lying(s).length > had.length || s.map.tiles.some((t, i) => t !== tiles[i]), `${kind}: nothing came of it`)
    }
  })

  it('lets the king go in either order: the heart and the tape are there, the Prism if the Gate is shut', () => {
    for (const gate of [true, false]) {
      const g = stood('king', gate ? ['gateShut'] : [])
      for (const e of g.foes) Z.killEnemy(g.c(), e)
      g.go(3)
      // A tab closed in the middle of it: he is dead, what he leaves lies there, and he does not fall again.
      const back = Z.createGame(Z.WORLD, { save: Z.parseSave(JSON.parse(JSON.stringify(Z.toSave(g.s)))) })
      assert.ok(back.flags.boss && !back.map.enemies.some(e => e.kind === 'king') && !Z.falling(back))
      while (Z.falling(g.s)) g.go()
      g.go(2)
      if (g.s.mode === 'dialog') assert.equal(gate, false, 'with the Gate shut nobody says a word')
      const want = ['shrine.cassette', 'shrine.container', ...(gate ? ['shrine.prism'] : [])]
      assert.deepEqual(want.filter(id => !g.s.map.pickups.some(p => p.id === id && !p.hidden)), [], `gate ${gate}`)
      assert.equal(g.s.map.pickups.some(p => p.id === 'shrine.prism' && !p.hidden), gate)
    }
  })

  it('falls to a bomb, the blade, the arc, the echo and a stone alike; who dies of the same blast has lost', () => {
    for (const src of ['sword', 'spin', 'bomb', 'pot', 'echo', 'shot']) {
      const g = stood('king')
      ready(g)
      const e = g.foes[0]
      assert.ok(Z.hitEnemy(g.c(), e, 3, g.s.hero.x, g.s.hero.y, src), src)
      assert.equal(Z.falling(g.s), e, src)
    }
    const g = stood('king')
    ready(g)
    const h = g.s.hero
    h.hp = 1
    Object.assign(h, { x: g.foes[0].x, y: g.foes[0].y + 1.6 })
    g.s.map.bombs.push({ id: 1, x: h.x, y: h.y - 0.3, t: 99 })
    g.go()
    assert.deepEqual([g.foes[0].dead, g.s.flags.boss, g.s.mode], [true, true, 'dying'])
  })
})
