// What is said in passing (`world/asides.ts`, `engine/asides.ts`): every row can be come to and is heard there, once,
// with nothing going on; and what begins sends it away.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

const Z = await load()
const W = Z.WORLD
const { inp, step, path, settle } = walker(Z)
const ROWS = W.asides
const ghost = d => d.who.startsWith('then.')

/** A hero with Luna along who stands at (x, y) of a map, on the side of the tape and with the flags a row asks for. */
function at(d, map, spot, foes = false) {
  const s = Z.createGame(W, { seed: 4 })
  s.dialog = null
  s.mode = 'play'
  if (!d.fresh) Z.grant(s, 'sword')
  for (const f of ['luna', 'intro', 'item:cassette', 'turned', d.when?.flag].filter(Boolean)) if (!d.fresh) s.flags[f] = true
  s.view = ghost(d) ? 'iso' : 'flat'
  Z.enterMap(W, s, map, '', [], spot)
  s.hero.auto = null
  if (!foes) s.map.enemies = []
  return s
}

/** `sec` of play, a small step to and fro all the while; the rows that came, and what was the matter when they did. */
function play(s, sec, before = () => {}) {
  const came = []
  for (let k = 0; k < sec * 60; k++) {
    before(k)
    if (s.mode === 'dialog') settle(s)
    for (const e of step(s, inp({ move: { x: k % 8 < 4 ? 0.5 : -0.5, y: 0 } }))) {
      if (e.type === 'aside') came.push({ id: s.aside.id, line: s.aside.line, foe: Math.min(99, ...s.map.enemies.filter(f => !f.dead).map(f => Math.hypot(f.x - s.hero.x, f.y - s.hero.y))) })
    }
  }
  return came
}

/** Where the hero hears it: tiles of the place he can walk to from one of the map's ways in, off from what has a name of its own to show. */
function spots(d) {
  const info = Z.mapInfo(W, d.map)
  const s = at(d, d.map)
  const speaker = d.near ?? (d.cell ? null : info.marks.map(m => ({ id: m.ent.id, x: m.x + 0.5, y: m.y + 0.5, r: (d.within ?? 5) - 0.6 })).find(m => m.id === d.who))
  assert.ok(speaker || d.cell, `${d.id}: nobody called ${d.who} on ${d.map}`)
  const out = []
  for (let y = 0; y < info.h; y++) for (let x = 0; x < info.w; x++) {
    if (d.cell ? `${Math.floor(x / info.def.cell.w)},${Math.floor(y / info.def.cell.h)}` !== d.cell : Math.hypot(x + 0.5 - speaker.x, y + 0.5 - speaker.y) > speaker.r) continue
    if (s.map.exits.some(e => e.label && Math.hypot(e.x - x - 0.5, e.y - y - 0.5) < 2.6)) continue
    if (!Z.solidTile(W, s.map, x, y, 'hero') && !'OD>'.includes(s.map.tiles[y * info.w + x])) out.push([x, y])
  }
  // (In a dungeon the doors open one after the other: that the rooms can be come to is the play-through's to show.)
  if (info.def.cell) return out
  const ways = Object.values(info.entries)
  return out.filter(([x, y]) => ways.some(e => { s.hero.x = e.x; s.hero.y = e.y; return path(s, x, y) }))
}

describe('Neon Shrine: one row over a head', () => {
  it('every row is short, has a place the hero can walk to, and is heard there once', () => {
    assert.equal(new Set(ROWS.map(d => d.id)).size, ROWS.length, 'an id twice')
    for (const d of ROWS) {
      assert.ok(d.line.length <= 28, `${d.id}: ${d.line.length} letters`)
      if (d.again) continue
      const free = spots(d)
      assert.ok(free.length >= 6, `${d.id}: only ${free.length} tiles to hear it from`)
      const [x, y] = free[Math.floor(free.length / 2)]
      const s = at(d, d.map, { x: x + 0.5, y: y + 0.5 })
      assert.deepEqual(play(s, 9).map(r => r.id), [d.id], `${d.id} at ${x},${y} of ${d.map}`)
      assert.equal(s.flags[Z.heardFlag(d)] ?? false, !ghost(d), `${d.id}: what the save keeps`)
      // Two minutes on, on the same spot: something else, or nothing.
      assert.ok(!play(s, 120).some(r => r.id === d.id), `${d.id} twice`)
    }
  })

  it('is not said beside a foe or over a box, and stops for either', () => {
    const d = ROWS.find(r => r.id === 'luna.beach')
    const spot = { x: 27.5, y: 32.5 }
    const foe = s => ({ ...Z.createGame(W, {}).map.enemies.find(e => e.kind === 'blob'), id: 'here', x: s.hero.x + 4, y: s.hero.y, home: { x: 0, y: 0 }, cell: -1 })
    let s = at(d, 'overworld', spot)
    s.map.enemies = [foe(s)]
    assert.deepEqual(play(s, 6, () => { s.map.enemies[0].x = s.hero.x + 4; s.hero.invuln = 1 }), [], 'beside a foe')
    // It is up, and one comes: gone in the same breath, and not heard yet.
    s = at(d, 'overworld', spot)
    while (!s.aside) play(s, 1 / 60)
    s.map.enemies = [foe(s)]
    step(s)
    assert.equal(s.aside, null)
    assert.ok(!s.flags[Z.heardFlag(d)])
    s.map.enemies = []
    assert.deepEqual(play(s, 100).map(r => r.id), [d.id], 'and another time it is said whole')
    // He walks on, and is out of earshot before it is said: not heard either.
    const kid = ROWS.find(r => r.fresh)
    s = at(kid, 'overworld', { x: 16.5, y: 14.5 })
    while (!s.aside) play(s, 1 / 60)
    s.hero.x += 7
    step(s, inp({ move: { x: 1, y: 0 } }))
    assert.equal(s.aside, null)
    assert.ok(!s.flags[Z.heardFlag(kid)])
    // A box.
    s = at(d, 'overworld', spot)
    while (!s.aside) play(s, 1 / 60)
    s.dialog = { lines: ['X'], line: 0, chars: 0, who: null, after: null, choice: 0, held: true }
    s.mode = 'dialog'
    step(s)
    assert.equal(s.aside, null)
  })

  it('she says AGAIN. of a death, once on each map', () => {
    const d = ROWS.find(r => r.again)
    const s = at(d, 'shrine', { x: 23.5, y: 45.5 }, true)
    const fall = () => { s.mode = 'dying'; s.dying = { t: 0 }; const out = []; for (let k = 0; k < 6 * 60; k++) for (const e of step(s)) if (e.type === 'aside') out.push(s.aside.id); return out }
    assert.deepEqual([fall(), fall()], [[d.id], []])
  })

  it('an hour about the coast with her is company and no chatter', () => {
    const s = at(ROWS[0], 'overworld', { x: 20.5, y: 15.5 }, true)
    const said = []
    let t = 0
    for (const [x, y, sec] of [[20.5, 15.5, 300], [28.5, 31.5, 300], [52.5, 30.5, 500], [48.5, 12.5, 300], [120.5, 16.5, 500], [119.5, 32.5, 500], [137.5, 6.5, 500], [20.5, 15.5, 700]]) {
      s.hero.x = x
      s.hero.y = y
      for (let k = 0; k < sec; k++) { t++; for (const r of play(s, 1, () => { s.hero.invuln = 1; s.hero.hp = 6 })) said.push({ ...r, t }) }
    }
    assert.ok(said.length >= 3 && said.length <= 12, `${said.length} rows in an hour`)
    for (const [i, r] of said.entries()) {
      assert.ok(r.foe >= 7, `${r.line} beside a foe, ${r.foe}`)
      if (i) assert.ok(r.t - said[i - 1].t >= 60, `${r.line} ${r.t - said[i - 1].t} s after ${said[i - 1].line}`)
    }
  })
})
