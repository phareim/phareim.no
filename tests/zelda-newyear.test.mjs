// New Year in the NIGHT MARKET (`engine/newyear.ts`), end to end: the KID asks for three of his bombs, is refused, is
// short, is given them; no midnight counts before there is one; one that passes with the hero somewhere else is not
// spent; by the fountain it is all five, once, and one small one every midnight after.
import { it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

const NO = () => ({ ...Z.NO_INPUT, move: { x: 0, y: 0 } })

it('New Year: three bombs, and a midnight he is there for', () => {
  let s = Z.createGame(Z.WORLD, { seed: 4, at: { map: 'overworld', entry: 'market' } })
  const heard = []
  const step = (n, inp = {}) => { for (let k = 0; k < n; k++) for (const e of Z.stepGame(Z.WORLD, s, 1 / 60, { ...NO(), ...inp })) if (e.type === 'newYear') heard.push(e.what + (e.full ? '' : ' small')) }
  const till = (hour, at = [119.6, 14.4]) => { heard.length = 0; Z.setDaytime(Z.WORLD, s, hour); [s.hero.x, s.hero.y] = at }
  /** Talk to somebody by his id: every line of it, `pick` at a question (0, 1; null: B). */
  const talk = (id, pick = 0) => {
    const p = s.map.npcs.find(n => n.id === id)
    Object.assign(s.hero, { x: p.x, y: p.y + 1, dir: 'up', act: 'idle', talkRest: 0 })
    const said = []
    step(1, { aPress: true })
    for (let k = 0; k < 40 && s.dialog; k++) {
      said.push(...s.dialog.lines.slice(s.dialog.line, s.dialog.line + 1))
      s.dialog.chars = 999
      s.dialog.held = false
      const asks = s.dialog.ask && s.dialog.line === s.dialog.lines.length - 1
      if (asks && s.dialog.choice !== undefined && pick !== null) s.dialog.choice = pick
      step(1, asks && pick === null ? { bPress: true } : { aPress: true })
      step(2)
    }
    step(30)
    return [...new Set(said)].join('\n')
  }
  step(60)
  Object.assign(s.inv, { sword: true, bombBag: true, bombs: 2 })
  Object.assign(s.flags, { 'item:sword': true, 'item:bombBag': true })
  const rack = () => s.map.npcs.some(n => n.id === 'ny.rack')

  // The chest first; then what was in it.
  assert.match(talk('kid'), /MY CHEST/)
  assert.match(talk('kid', 1), /NEVER NEW YEAR[^]*THREE/)
  assert.ok(!s.flags['ny.given'], 'NOT NOW is not yes')
  talk('kid', null)
  assert.ok(!s.flags['ny.given'], 'neither is B')
  assert.match(talk('kid'), /I CAN COUNT TO THREE/)
  assert.deepEqual([s.inv.bombs, s.flags['ny.given'], rack()], [2, undefined, false], 'two are not three, and he keeps them')
  s.inv.bombs = 5
  assert.match(talk('kid'), /THREE!/)
  assert.deepEqual([s.inv.bombs, s.flags['ny.given']], [2, true])
  step(60)
  assert.ok(rack(), 'they hang by the fountain')

  // There is no midnight yet.
  step(60 * 30)
  assert.deepEqual([heard, s.daytime], [[], null])
  // With the Prism home there is one; in the wood, or just outside the market, it goes by.
  s.inv.prism = s.flags['item:prism'] = true
  till(Z.DAY.midnight - 1, [50, 9])
  step(120)
  till(Z.DAY.midnight - 1, [119.6, 28])
  step(120)
  assert.deepEqual([heard, s.flags['ny.done']], [[], undefined])
  // By the fountain, but nobody is here to draw them (the shell says): they hang where they hang, and he can still be talked to.
  s.rockets = false
  ;[s.hero.x, s.hero.y] = [119.6, 14.4]
  step(60)
  assert.deepEqual(heard, [])
  assert.match(talk('kid'), /WITHOUT YOU/)
  // He said he would wait: the same night, hours late, they go. A map left in the middle of it, and they go again.
  s.rockets = true
  till(Z.DAY.midnight + 95)
  step(60 * 4)
  assert.ok(s.newYear && s.flags['ny.done'] === undefined)
  const kid = s.map.npcs.find(n => n.id === 'kid')
  assert.equal(kid.dir, 'up')
  Z.enterMap(Z.WORLD, s, 'shop', 'door', [])
  step(30)
  assert.ok(!s.newYear)
  Z.enterMap(Z.WORLD, s, 'overworld', 'market', [])
  till(Z.DAY.midnight - 1)
  s.mode = 'play'; s.hero.auto = null
  const from = s.elapsed
  while (!s.flags['ny.done'] && s.elapsed < from + 30) step(1)
  assert.deepEqual(heard, ['start', 'up', 'open', 'up', 'open', 'up', 'open', 'up', 'fut', 'up', 'open', 'over'])
  assert.ok(s.elapsed - from > 9 && s.elapsed - from < 12, `${s.elapsed - from} s`)
  // Never two lights in a second, whatever is changed in the table.
  const lights = [...Z.FIVE].filter(r => r.shape !== 'carrot').map(r => r.open)
  assert.ok(lights.every((t, i) => !i || t - lights[i - 1] >= 1), lights.join())

  // Over: the same night has no more of it, the KID wants it again, and the next midnight has one.
  heard.length = 0
  step(60 * 12)
  assert.deepEqual(heard, [])
  assert.match(talk('kid'), /AGAIN!/)
  s = Z.createGame(Z.WORLD, { save: Z.parseSave(JSON.parse(JSON.stringify(Z.toSave(s)))), at: { map: 'overworld', entry: 'market' } })
  step(60)
  assert.ok(s.flags['ny.done'] && rack(), 'saved')
  till(Z.DAY.midnight - 1)
  step(60 * 6)
  assert.deepEqual(heard, ['start small', 'up small', 'open small', 'over small'])
  // And on the last day of the visitor's own year the KID in town says so, once.
  s.eve = true
  assert.match(talk('townkid'), /HAPPY NEW YEAR/)
  assert.doesNotMatch(talk('townkid'), /HAPPY NEW YEAR/)
})
