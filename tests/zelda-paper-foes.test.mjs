// The Paperwood's small foes (`engine/foes/paperFoes.ts`): each asks the hands one question. Played, not read: for each
// a hero who does nothing is hurt, one who only swings gets nowhere, and one who answers it wins without a scratch.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

const FPS = 60
const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const unit = (x, y, k = 1) => { const d = Math.hypot(x, y) || 1; return { x: (x / d) * k, y: (y / d) * k } }
const cut = (h, e) => inp({ move: unit(e.x - h.x, e.y - h.y, 0.35), aPress: true, a: true })
const gap = (h, e) => Math.hypot(e.x - h.x, e.y - h.y)

/** An open room of 20 by 14 with the hero in the middle and foes at `at` (tiles from him). */
function room(kind, at, seed = 5) {
  const rows = Array.from({ length: 14 }, (_, y) => Array.from({ length: 20 }, (_, x) => (x % 19 && y % 13 ? '.' : '#')))
  rows[7][10] = '@'
  at.forEach((_, i) => { rows[1][1 + i] = `${i}` })
  const def = { id: 'proom', name: 'PROOM', kind: 'interior', track: 'indoor', rows: rows.map(r => r.join('')), marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'down' } }, ...Object.fromEntries(at.map((_, i) => [i, { ent: { t: 'enemy', kind } }])) } }
  const W = { maps: { proom: def }, start: { map: 'proom', entry: 'start' } }
  const s = Z.createGame(W, { seed })
  Object.assign(s, { mode: 'play', dialog: null })
  Object.assign(s.inv, { sword: true, disc: true, selected: 'disc' })
  Object.assign(s.hero, { auto: null, hp: 20, maxHp: 20 })
  s.map.enemies.forEach((e, i) => { e.x = s.hero.x + at[i][0]; e.y = s.hero.y + at[i][1]; e.home = { x: e.x, y: e.y } })
  const ev = []
  /** Plays until `done` or the time is out; true if it came to `done`. */
  const play = (policy, secs, done = () => s.map.enemies.every(e => e.dead)) => {
    for (let f = 0; f < secs * FPS; f++) {
      if (done()) return true
      ev.push(...Z.stepGame(W, s, 1 / FPS, policy(s, f)))
    }
    return done()
  }
  return { W, s, h: s.hero, foes: s.map.enemies, ev, play, unhurt: () => s.hero.hp === s.hero.maxHp }
}
/** Out of every shape on the floor, by the shortest way. */
function clear(s) {
  const h = s.hero
  const paint = s.map.enemies.flatMap(e => Z.stencilsOf(e))
  if (!paint.some(p => Z.inStencil({ ...p, ...('w' in p ? { w: p.w + 0.8 } : { r: p.r + 0.4 }) }, h.x, h.y))) return null
  let best = null
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2
    for (const d of [0.6, 1.2, 2]) {
      const x = h.x + Math.cos(a) * d
      const y = h.y + Math.sin(a) * d
      if (x > 1.4 && y > 1.4 && x < 18.6 && y < 12.6 && (!best || d < best.d) && !paint.some(p => Z.inStencil({ ...p, ...('w' in p ? { w: p.w + 0.8 } : { r: p.r + 0.4 }) }, x, y))) best = { a, d }
    }
  }
  return best ? inp({ move: { x: Math.cos(best.a), y: Math.sin(best.a) } }) : null
}
const mash = (s, f) => { const e = s.map.enemies.filter(o => !o.dead).sort((p, q) => gap(s.hero, p) - gap(s.hero, q))[0]; return e && f % 6 === 0 ? cut(s.hero, e) : inp() }

const PACKS = {
  silverfish: [[-3, -2], [3, -2], [0, 4]], crane: [[2.8, 0]], tapeworm: [[4, 2]], hiss: [[3, -2]], paperguard: [[2.6, 0], [-1, -2.6], [1, -2.6]],
}

describe("the Paperwood's small foes", () => {
  it('each of them hurts a hero who only stands there', () => {
    for (const [kind, at] of Object.entries(PACKS)) {
      const r = room(kind, at)
      if (kind === 'hiss') r.s.view = 'iso'
      assert.ok(r.play(() => inp(), 20, () => !r.unhurt()), `${kind}: stood twenty seconds unharmed`)
    }
  })

  it('SILVERFISH: a swinging blade scatters them; a hero who holds still has them one at a time', () => {
    const loud = room('silverfish', PACKS.silverfish)
    loud.play((_, f) => inp({ aPress: f % 6 === 0, a: true, move: unit(Math.cos(f / 20), Math.sin(f / 20), 0.05) }), 1.5, () => loud.foes.some(e => e.ai.mode === 'flee'))
    assert.ok(loud.foes.some(e => e.ai.mode === 'flee'), 'light sends them off')
    for (const seed of [1, 2, 3]) {
      const r = room('silverfish', PACKS.silverfish, seed)
      const won = r.play((s) => {
        assert.ok(r.foes.filter(e => !e.dead && (e.ai.mode === 'tell' || e.ai.mode === 'dart')).length < 2, 'one at a time')
        const e = r.foes.find(o => !o.dead && o.ai.mode === 'dart' && gap(r.h, o) < 2.1)
        return e ? cut(r.h, e) : inp()
      }, 30)
      assert.ok(won && r.unhurt(), `seed ${seed}: ${r.foes.filter(e => !e.dead).length} left, ${r.h.hp} of 20`)
    }
  })

  it('CRANE: only paper while it is flat; cut out of the air, or on its feet after', () => {
    const r = room('crane', PACKS.crane)
    const e = r.foes[0]
    assert.ok(!Z.hitEnemy(Z.ctx(r.W, r.s, []), e, 2, r.h.x, r.h.y, 'sword') && e.hp === e.maxHp, 'a blade goes over a sheet of paper')
    assert.ok(r.play(s => clear(s) ?? inp(), 5, () => e.ai.mode === 'land') && r.unhurt(), 'out of its lane is clear of it')
    assert.ok(r.play((s, f) => (gap(r.h, e) > 1.3 ? inp({ move: unit(e.x - r.h.x, e.y - r.h.y) }) : f % 6 === 0 ? cut(r.h, e) : inp()), 1.5), 'it is a bird until it has folded')
    const air = room('crane', PACKS.crane)
    assert.ok(air.play(() => (air.foes[0].ai.mode === 'swoop' && gap(air.h, air.foes[0]) < 2.3 ? cut(air.h, air.foes[0]) : inp()), 5) && air.unhurt(), 'one cut in the air')
    // With a gap behind the hero it comes down on his side of it.
    const rim = room('crane', PACKS.crane)
    const bird = rim.foes[0]
    const side = Math.sign(rim.h.x - bird.x) || 1
    for (let y = 1; y < 13; y++) for (let k = 1; k < 5; k++) rim.s.map.tiles[y * rim.s.map.w + Math.floor(rim.h.x) + side * k] = 'O'
    assert.ok(rim.play(() => inp(), 5, () => bird.ai.mode === 'land'), 'it swoops')
    assert.ok(!Z.TILE_INFO[rim.s.map.tiles[Math.floor(bird.y) * rim.s.map.w + Math.floor(bird.x)]].pit, 'and lands on floor')
  })

  it('CRANE, TAPEWORM: while they lie low, A still talks to whoever stands there', () => {
    for (const kind of ['crane', 'tapeworm']) {
      const r = room(kind, [[4, 0]])
      r.s.map.npcs.push({ id: 'folk', look: 'dusty', x: r.h.x, y: r.h.y + 1, dir: 'up' })
      r.h.dir = 'down'
      r.play(() => inp(), 0.05)
      const swings = () => { const c = structuredClone(r.s); Z.stepGame(r.W, c, 1 / FPS, inp({ aPress: true, a: true })); return !!c.hero.swing }
      assert.ok(!swings(), `${kind} ${r.foes[0].ai.mode}`)
      r.foes[0].ai.mode = kind === 'crane' ? 'unfold' : 'run'
      assert.ok(swings(), `${kind} awake`)
    }
  })

  it('TAPEWORM: its body is tape; the head is all of it', () => {
    for (const seed of [1, 2, 3]) {
      const r = room('tapeworm', PACKS.tapeworm, seed)
      const e = r.foes[0]
      const won = r.play((s, f) => {
        const out = clear(s)
        if (out) return out
        if (e.ai.mode === 'end') return gap(r.h, e) > 1.35 ? inp({ move: unit(e.x - r.h.x, e.y - r.h.y) }) : f % 6 === 0 ? cut(r.h, e) : inp()
        if (e.ai.mode !== 'run') return inp()
        if (gap(r.h, e) < 1.6) return cut(r.h, e)
        // Beside its line, at a blade's length.
        const off = (r.h.x - e.ai.x0) * -Math.sin(e.ai.a) + (r.h.y - e.ai.y0) * Math.cos(e.ai.a)
        const k = off >= 0 ? 1 : -1
        return Math.abs(off) < 1.9 ? inp({ move: { x: -Math.sin(e.ai.a) * k, y: Math.cos(e.ai.a) * k } }) : inp()
      }, 60)
      assert.ok(won && r.unhurt(), `seed ${seed}: ${e.hp} left, ${r.h.hp} of 20`)
    }
  })

  it('HISS: nothing from the front; turn the tape, go round, and there is its back', () => {
    const r = room('hiss', [[0, -2.5]])
    const e = r.foes[0]
    r.s.view = 'iso'
    r.play(mash, 1.5, () => false)
    assert.equal(e.hp, e.maxHp, 'a blade from the front goes through')
    const s = room('hiss', [[0, -2.2]])
    const f0 = s.foes[0]
    s.s.view = 'iso'
    s.play(() => inp(), 0.5, () => false)
    Z.setViewRule(s.s, 'flat')
    const at = { x: f0.x, y: f0.y }
    // Round it by the side, on Side A, where it is not.
    const way = [[1.6, 0], [1.1, -1.4], [0, -1.35]].map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy }))
    s.play(() => { const p = way[0]; if (Math.hypot(p.x - s.h.x, p.y - s.h.y) < 0.15) way.shift(); return way[0] ? inp({ move: unit(way[0].x - s.h.x, way[0].y - s.h.y) }) : inp() }, 3, () => !way.length)
    assert.deepEqual({ x: f0.x, y: f0.y }, at, 'it stood where it was')
    Z.setViewRule(s.s, 'iso')
    assert.ok(s.play(() => cut(s.h, f0), 0.6) && s.unhurt(), 'one cut from behind')
  })

  it('PAPER GUARD: edge-on there is nothing of him; make him look, and the last man of a post is another man', () => {
    const lone = room('paperguard', [[2.2, 0]])
    lone.play(() => inp(), 3, () => lone.foes[0].ai.mode === 'edge')
    assert.ok(!Z.hitEnemy(Z.ctx(lone.W, lone.s, []), lone.foes[0], 2, lone.h.x, lone.h.y, 'sword'), 'a blade along his edge')
    for (const seed of [1, 2, 3]) {
      const r = room('paperguard', PACKS.paperguard, seed)
      let saluted = 0
      const won = r.play((s, f) => {
        assert.ok(r.foes.filter(e => !e.dead && (e.ai.mode === 'tell' || e.ai.mode === 'thrust')).length < 2, 'one at a time')
        saluted += r.foes.some(e => e.ai.mode === 'salute') ? 1 : 0
        const out = clear(s)
        if (out) return out
        const e = r.foes.find(o => !o.dead && o.ai.mode === 'open' && !r.foes.some(p => !p.dead && (p.ai.mode === 'tell' || p.ai.mode === 'thrust')))
        if (e) return gap(r.h, e) > 1.35 ? inp({ move: unit(e.x - r.h.x, e.y - r.h.y) }) : f % 6 === 0 ? cut(r.h, e) : inp()
        if (r.foes.some(o => !o.dead && (o.ai.mode === 'tell' || o.ai.mode === 'thrust'))) return inp()
        const mid = { x: 10.5 - r.h.x, y: 7 - r.h.y }
        return Math.hypot(mid.x, mid.y) > 1 ? inp({ move: unit(mid.x, mid.y) }) : inp()
      }, 90)
      assert.ok(won && r.unhurt(), `seed ${seed}: ${r.foes.map(e => e.hp)} left, ${r.h.hp} of 20`)
      assert.ok(saluted > 0, 'the last man salutes')
    }
  })
})
