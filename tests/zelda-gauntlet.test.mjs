// The boss gauntlet: every boss in its own room on the real maps, played through `stepGame` by scripted heroes.
//   - one who stands still is hurt;
//   - one who does what the fight asks (the blade at the right time, the hook, the llama's own spit batted back) fells
//     it without god mode, and its flag is set;
//   - all along both fights its bar is gold exactly while the blade bites: every few frames a blow from the front is
//     tried on a copy of the game and compared with `bossOpen`, which the renderer paints the bar by.
// A new boss in `BIG` adds its fight here.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

/** Bosses whose rooms are parked (docs/worlds/parked.md): no map holds one. */
const PARKED = new Set(['mixtral', 'parrot', 'sycophant', 'grok', 'orca', 'copilot', 'bard', 'golem', 'weaver', 'blackbox', 'falcon', 'hallucinator', 'titan', 'maximizer'])

/**
 * Each boss: its map, the flag its fall sets, the B item the fight takes, and the states the two fights must have
 * seen (so that the bar was checked in each; `+` after a name is the same state stunned).
 */
const BOSSES = {
  knight: { map: 'shrine', flag: 'miniboss', item: 'disc', states: ['walk', 'tell', 'charge', 'dazed', 'walk+'] },
  king: { map: 'shrine', flag: 'boss', states: ['float', 'down', 'rise'] },
  llama: { map: 'lab1', flag: 'llama', item: 'disc', states: ['walk', 'aim', 'rear', 'charge', 'walk+'] },
  // (`stand`: where the hero who only stands is put, in the room's tiles. Mistral's wind only shoves: he is hurt by
  // the pits it shoves him into, so he stands by them. By the door he is never hurt.)
  mistral: { map: 'lab1', flag: 'mistral', item: 'hook', stand: [4, 4], states: ['float', 'inhale', 'blow', 'spin', 'down', 'rise'] },
  deepseek: { map: 'deep1', flag: 'deepseek', item: 'hook', states: ['under', 'rise', 'up', 'hauled'] },
  gemini: { map: 'deep2', flag: 'gemini', item: 'disc', states: ['orbit', 'down', 'orbit+'] },
  bert: { map: 'understory', flag: 'under.bert', states: ['bow', 'deal', 'show', 'cross', 'hang', 'snap', 'tell', 'lunge', 'spent', 'struck', 'sweep', 'guard'] },
  whisper: { map: 'understory', flag: 'under.whisper', states: ['listen', 'turn', 'leap', 'land', 'still', 'note', 'write', 'hark'] },
  overdub: { map: 'understory', flag: 'under.overdub', flags: ['under.machine', 'under.overdub.met'], late: ['under.overdub.two', 'under.overdub.three'], states: ['reel', 'lunge', 'change', 'over', 'duel', 'record', 'fury', 'lift', 'claw', 'slip', 'rush', 'pant', 'call', 'last'] },
}

const FPS = 60
const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const unit = (x, y, k = 1) => { const d = Math.hypot(x, y) || 1; return { x: (x / d) * k, y: (y / d) * k } }
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/** A game with the hero in the boss's room, a few tiles off it on open floor, with the blade and `hearts`. */
function arena(kind, seed, hearts) {
  const { map, item } = BOSSES[kind]
  const info = Z.mapInfo(Z.WORLD, map)
  const s = Z.createGame(Z.WORLD, { seed, at: { map, entry: Object.keys(info.entries)[0] } })
  Object.assign(s.inv, { sword: true })
  // (What must have happened before it can be fought.)
  for (const f of BOSSES[kind].flags ?? []) s.flags[f] = true
  if (item) Object.assign(s.inv, { [item]: true, selected: item })
  const bosses = s.map.enemies.filter(e => e.kind === kind)
  assert.ok(bosses.length, `${kind} stands in ${map}`)
  const cell = bosses[0].cell
  const room = Z.cellRect(info, cell)
  const open = (x, y) => { const t = s.map.tiles[y * s.map.w + x]; return !Z.TILE_INFO[t].solid && !Z.TILE_INFO[t].pit }
  // The open tile nearest to five tiles from the room's middle toward its south: clear of the walls and of every boss.
  let best = null
  for (let y = room.y + 2; y < room.y + room.h - 2; y++) {
    for (let x = room.x + 2; x < room.x + room.w - 2; x++) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => open(x + dx, y + dy))) continue
      if (bosses.some(b => Math.hypot(b.x - x - 0.5, b.y - y - 0.5) < 4)) continue
      const d = Math.hypot(x + 0.5 - (room.x + room.w / 2), y + 0.5 - (room.y + room.h - 3))
      if (!best || d < best.d) best = { x: x + 0.5, y: y + 0.5, d }
    }
  }
  assert.ok(best, `${kind}: floor to stand on`)
  Object.assign(s.hero, { x: best.x, y: best.y, safe: { x: best.x, y: best.y }, auto: null, hp: hearts * 2, maxHp: hearts * 2 })
  s.zoneIndex = cell
  s.zone = room
  s.mode = 'play'
  s.dialog = null
  return { s, bosses, room }
}

/** Does a blow of the blade from the front take anything off `boss` as the game stands? Tried on a copy. */
function bites(s, boss) {
  const copy = structuredClone(s)
  const e = copy.map.enemies.find(o => o.id === boss.id)
  e.invuln = 0
  const hp = e.hp
  const [dx, dy] = DIR[e.dir]
  Z.hitEnemy(Z.ctx(Z.WORLD, copy, []), e, 1, e.x + dx * 2, e.y + dy * 2, 'sword')
  return e.hp < hp || e.dead
}

/**
 * Plays up to `seconds`, `policy` giving each frame's input in play (a talk or a find is pressed through), looking at
 * every living boss's bar as it goes. Stops when `until` says so, or the hero falls.
 */
function play(kind, a, policy, seconds, seen, until = () => a.bosses.every(b => b.dead)) {
  const { s, bosses } = a
  const mem = {}
  let f = 0
  for (; f < seconds * FPS && !until(); f++) {
    const input = s.mode === 'play' ? policy(a, f, mem) : inp({ aPress: f % 20 === 0 })
    Z.stepGame(Z.WORLD, s, 1 / FPS, input)
    if (s.mode === 'dying') break
    for (const b of bosses) {
      if (b.dead) continue
      const state = `${b.ai.mode}${b.stun > 0 ? '+' : ''}`
      const first = !seen.has(state)
      seen.add(state)
      // (The idle moment before a boss takes its first step has no bar to speak of.)
      if (b.ai.mode === 'idle' || !(first || f % 5 === 0)) continue
      const gold = Z.bossOpen(b)
      if (bites(s, b) !== gold) assert.fail(`${kind} ${state}: the bar is ${gold ? 'gold and the blade clanks' : 'pink and the blade bites'}`)
    }
  }
  return f / FPS
}

// ---- the hands ------------------------------------------------------------------------------------------------

/** What every hand needs of a frame: the hero, the boss, how far, the way to it. */
function look({ s }, e) {
  const h = s.hero
  const d = Math.hypot(e.x - h.x, e.y - h.y)
  const to = (k = 1) => unit(e.x - h.x, e.y - h.y, k)
  const away = (k = 1) => unit(h.x - e.x, h.y - e.y, k)
  const reach = Z.SWORD_REACH + e.r - 0.25
  return { h, d, to, away, reach }
}
/** Runs in and cuts. */
function strike(a, e, f) {
  const { d, to, reach } = look(a, e)
  return d > reach ? inp({ move: to() }) : inp({ move: to(0.05), aPress: f % 5 === 0, a: true })
}
/** The disc, from close by, until the boss has been seen stunned once (so that its bar is looked at stunned too). */
function stunOnce(a, e, f, mem) {
  mem.stunned ||= e.stun > 0
  if (mem.stunned || f > 20 * FPS) return null
  return look(a, e).d > 3.5 ? inp({ move: look(a, e).to() }) : use(a, e, f)
}
/** Faces the boss and presses B, one throw at a time. */
function use(a, e, f) {
  const { to } = look(a, e)
  return inp({ move: to(0.05), bPress: f % 8 === 0 && !a.s.hook })
}
/** Rolls square to a charge, toward the middle of the room. */
function dodge(a, e) {
  const { s, room } = a
  const h = s.hero
  const [dx, dy] = DIR[e.dir]
  let p = { x: -dy, y: dx }
  if (p.x * (room.x + room.w / 2 - h.x) + p.y * (room.y + room.h / 2 - h.y) < 0) p = { x: -p.x, y: -p.y }
  return inp({ move: p, rollPress: !h.roll })
}
/** Keeps between `near` and `far` of the boss, facing it. */
function keep(a, e, near, far) {
  const { d, to, away } = look(a, e)
  return inp({ move: d < near ? away() : d > far ? to() : to(0.05) })
}

const HANDS = {
  /**
   * Turns the tape when the masks are shown, sees whose eyes are lit, follows that one with its own, turns the tape back
   * when they hang, and cuts it. It knows no more than the screen shows: which is his only on Side B, while they are lit.
   * The first time it guesses.
   */
  bert(a, f, mem) {
    const { s } = a
    const e = a.bosses[0]
    const { h, d, away } = look(a, e)
    const lunge = s.map.enemies.flatMap(o => Z.stencilsOf(o)).filter(z => z.t === 'lane')[0]
    if (e.ai.mode === 'deal') { mem.eyes = null; mem.held = 0 }
    const hangs = ['deal', 'show', 'cross', 'hang'].includes(e.ai.mode)
    if (hangs) {
      if (!mem.guessed) {
        // Knowing nothing of the tape: the nearest.
        const any = s.map.enemies.filter(o => o.ai.mask).sort((p, q) => Math.hypot(p.x - h.x, p.y - h.y) - Math.hypot(q.x - h.x, q.y - h.y))[0]
        if (e.ai.mode !== 'hang') return inp()
        return strike(a, any, f)
      }
      if (e.ai.mode !== 'hang' || !mem.eyes) {
        if (s.view !== 'iso') { Z.setViewRule(s, 'iso'); return inp() }
        // (A quarter of a second of looking.)
        // (Past half his eyes are lit only while he shows the four.)
        if ((e.ai.mode === 'show' || (e.ai.mode !== 'deal' && e.ai.phase !== 2)) && ++mem.held > FPS / 4) mem.eyes = e.id
        return inp()
      }
      if (s.view === 'iso') Z.setViewRule(s, 'flat')
      return strike(a, s.map.enemies.find(o => o.id === mem.eyes), f)
    }
    if (s.view === 'iso') Z.setViewRule(s, 'flat')
    if (e.ai.mode === 'snap') mem.guessed = true
    if (Z.bossOpen(e)) return strike(a, e, f)
    // Out of the paint: square to a lunge's lane, straight out of a ring.
    if (lunge || e.ai.mode === 'lunge') {
      const v = { x: -Math.sin(e.ai.a), y: Math.cos(e.ai.a) }
      const off = (h.x - e.ai.x0) * v.x + (h.y - e.ai.y0) * v.y
      // (The side he is on already, or toward the middle of the room.)
      const k = Math.abs(off) > 0.3 ? Math.sign(off) : Math.sign((a.room.x + a.room.w / 2 - h.x) * v.x + (a.room.y + a.room.h / 2 - h.y) * v.y) || 1
      return inp({ move: { x: v.x * k, y: v.y * k }, rollPress: e.ai.mode === 'tell' && e.ai.tell < 0.1 })
    }
    if (e.ai.mode === 'sweep' || e.ai.mode === 'snap') return inp({ move: away(), rollPress: e.ai.mode === 'sweep' })
    const mid = unit(a.room.x + a.room.w / 2 - h.x, a.room.y + a.room.h / 2 - h.y)
    return inp({ move: d < 3 ? away() : Math.hypot(a.room.x + a.room.w / 2 - h.x, a.room.y + a.room.h / 2 - h.y) > 1 ? mid : { x: 0, y: 0 } })
  },
  // On tiptoe but for one thing: a cut into the air, far off, and out of the way of what comes for it; then, while it
  // writes that down, cut it. Off the rows it writes; still while its own ring goes by.
  whisper(a, f, mem) {
    const e = a.bosses[0]
    const { h, d, to, away, reach } = look(a, e)
    const quiet = v => inp({ move: { x: v.x * 0.6, y: v.y * 0.6 } })
    const { mode } = e.ai
    if (e.ai.ping > 0 || mode === 'hark') return d > 2.5 || e.ai.ping > d + 0.6 ? inp() : inp({ move: away() })
    const rows = (e.mind?.notes ?? []).filter(n => n.hot && n.t < 2.3)
    const row = rows.find(n => Math.abs(n.y - h.y) < 1.1)
    if (row) {
      const up = [h.y - 1, h.y + 1].map(y => (y < a.room.y + 1.6 || y > a.room.y + a.room.h - 1.6 ? -9 : Math.min(...rows.map(n => Math.abs(n.y - y)))))
      return quiet({ x: 0, y: up[0] > up[1] ? -1 : 1 })
    }
    if (mode === 'note') return d > reach ? inp({ move: to() }) : strike(a, e, f)
    if (mode === 'turn' || mode === 'leap' || mode === 'land' || mode === 'still') {
      const off = Math.hypot(h.x - e.ai.tx, h.y - e.ai.ty)
      const mid = unit(a.room.x + a.room.w / 2 - h.x, a.room.y + a.room.h / 2 - h.y)
      const out = unit(h.x - e.ai.tx + mid.x * 0.2, h.y - e.ai.ty + mid.y * 0.2, 0.62)
      return off < 2.4 ? inp({ move: out }) : inp()
    }
    if (mode !== 'listen') return inp()
    mem.wait = (mem.wait ?? 0) + 1
    // (One quiet spell to the end of it, so that its own words are seen.)
    if (e.ai.lines ?? 0 ? mem.wait % 90 !== 0 : true) return d < 4 ? quiet(away()) : inp()
    return inp({ aPress: true, a: true })
  },
  // The first movement: keep moving, cut only while he changes the reel. The second: turn the tape to the side
  // his guard is not on and stand by him where the blades lock. The third: cut, and step out of the paint.
  overdub(a, f) {
    const e = a.bosses[0]
    const { s, room } = a
    const { h, d, away } = look(a, e)
    if (e.ai.mode === 'duel' && s.view === e.ai.guard) Z.setViewRule(s, s.view === 'iso' ? 'flat' : 'iso')
    const paint = Z.stencilsOf(e).filter(p => Z.inStencil(p, h.x, h.y))
    if (paint.length) {
      // The nearest dry floor.
      let best = null
      for (let k = 0; k < 16; k++) {
        for (const r of [0.8, 1.6, 2.6]) {
          const x = h.x + Math.cos(k * Math.PI / 8) * r
          const y = h.y + Math.sin(k * Math.PI / 8) * r
          if (x < room.x + 1.4 || y < room.y + 1.4 || x > room.x + room.w - 1.4 || y > room.y + room.h - 1.4) continue
          if (Z.stencilsOf(e).some(p => Z.inStencil(p, x, y))) continue
          if (!best || r < best.r) best = { x, y, r }
        }
      }
      if (best) return inp({ move: unit(best.x - h.x, best.y - h.y) })
    }
    if (Z.bossOpen(e)) return strike(a, e, f)
    if (d < 2) return inp({ move: away() })
    // Round the room, and not over his own tracks too soon.
    const mid = { x: room.x + room.w / 2, y: room.y + room.h / 2 + 0.5 }
    const w = Math.atan2(h.y - mid.y, h.x - mid.x) + 0.6
    const at = e.ai.mode === 'duel' ? { x: e.x, y: e.y + 2.4 } : { x: mid.x + Math.cos(w) * 4.6, y: mid.y + Math.sin(w) * 3.2 }
    return inp({ move: unit(at.x - h.x, at.y - h.y, Math.hypot(at.x - h.x, at.y - h.y) < 0.3 ? 0 : 1) })
  },
  // The disc once, then wait for the charge to end against a wall (or the stun) and cut while the bar is gold.
  knight(a, f, mem) {
    const e = a.bosses[0]
    const disc = stunOnce(a, e, f, mem)
    if (disc) return disc
    if (Z.bossOpen(e)) return strike(a, e, f)
    if (e.ai.mode === 'charge') return dodge(a, e)
    return keep(a, e, 3, 5)
  },
  // Cut the shards off; when he drops, cut him.
  king(a, f) {
    const e = a.bosses[0]
    if (Z.bossOpen(e)) return strike(a, e, f)
    const shard = [0, 1, 2, 3].filter(i => e.ai.shards & (1 << i)).map(i => Z.shardPos(e, i))
      .sort((p, q) => Math.hypot(p.x - a.s.hero.x, p.y - a.s.hero.y) - Math.hypot(q.x - a.s.hero.x, q.y - a.s.hero.y))[0]
    if (!shard || e.ai.mode !== 'float') return keep(a, e, 4, 6)
    const { h } = look(a, e)
    const d = Math.hypot(shard.x - h.x, shard.y - h.y)
    const way = unit(shard.x - h.x, shard.y - h.y, d > 1.2 ? 1 : 0.05)
    return inp({ move: way, aPress: d < 1.6 && f % 5 === 0, a: d < 1.6 })
  },
  // The disc once, then stand at a spit's distance and bat each spit back.
  llama(a, f, mem) {
    const e = a.bosses[0]
    const disc = stunOnce(a, e, f, mem)
    if (disc) return disc
    const { h } = look(a, e)
    const spit = a.s.map.projectiles.find(p => p.kind === 'spit' && !p.friendly && Math.hypot(p.x - h.x, p.y - h.y) < 1.5)
    if (spit) return inp({ move: unit(spit.x - h.x, spit.y - h.y, 0.05), aPress: true, a: true })
    if (e.ai.mode === 'charge') return dodge(a, e)
    return keep(a, e, 3, 4.5)
  },
  // Wait in the middle of the room, between its pillars; hook it while it draws breath; cut it on the floor.
  mistral(a, f) {
    const e = a.bosses[0]
    if (Z.bossOpen(e)) return strike(a, e, f)
    const { h, d } = look(a, e)
    // (Not into a pillar: the hook would bite it and reel the hero off.)
    if ((e.ai.mode === 'inhale' || e.ai.mode === 'blow') && d <= 6 && Z.lineClear(Z.WORLD, a.s.map, h.x, h.y, e.x, e.y)) return use(a, e, f)
    const mid = { x: a.room.x + a.room.w / 2, y: a.room.y + a.room.h / 2 }
    const off = Math.hypot(mid.x - h.x, mid.y - h.y)
    return off > 0.5 ? inp({ move: unit(mid.x - h.x, mid.y - h.y) }) : keep(a, e, 0, 9)
  },
  // Hook it from under the floor; cut it while it is up.
  deepseek(a, f) {
    const e = a.bosses[0]
    if (Z.bossOpen(e)) return strike(a, e, f)
    return look(a, e).d > 5 ? inp({ move: look(a, e).to() }) : use(a, e, f)
  },
  // Wear both down evenly, so that the second falls before the first gets up.
  gemini(a, f, mem) {
    const up = a.bosses.filter(b => !b.dead && b.ai.mode !== 'down')
    const e = up.sort((x, y) => y.hp - x.hp)[0]
    if (!e) return inp()
    return stunOnce(a, e, f, mem) ?? strike(a, e, f)
  },
}

// ---- the gauntlet ---------------------------------------------------------------------------------------------

describe('the boss gauntlet', () => {
  it('has a fight for every boss', () => {
    assert.deepEqual([...Z.BIG].filter(k => !BOSSES[k] && !PARKED.has(k)), [])
  })

  it('the King keeps his second phase, and calls his bats again, when the hero steps out of the room and back', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'shrine', entry: 'start' } })
    // In the great lock's doorway, its two tiles open.
    Z.enterMap(Z.WORLD, s, 'shrine', 'start', [], { x: 23.9, y: 12.6 })
    Object.assign(s, { mode: 'play', dialog: null })
    for (const x of [23, 24]) s.map.tiles[12 * s.map.w + x] = '.'
    s.map.version++
    const step = (move, f = 0) => { s.hero.invuln = 1; Z.stepGame(Z.WORLD, s, 1 / FPS, s.mode === 'dialog' ? inp({ aPress: f % 10 === 0, a: f % 10 === 0 }) : inp({ move: { x: 0, y: move } })) }
    const walk = (move, inThrone) => {
      for (let f = 0; f < 5 * FPS && !((s.zoneIndex === 1) === inThrone && s.mode === 'play'); f++) step(move, f)
      assert.equal(s.zoneIndex === 1, inThrone)
    }
    walk(-1, true)
    const king = s.map.enemies.find(e => e.kind === 'king')
    for (let f = 0; f < FPS; f++) step(0)
    // Half his hit points gone, as the blade leaves him.
    Object.assign(king, { hp: king.maxHp / 2 })
    king.ai.phase = 2
    walk(1, false)
    walk(-1, true)
    for (let f = 0; f < FPS; f++) step(0)
    assert.deepEqual([king.hp, king.ai.phase], [king.maxHp / 2, 2])
    assert.equal(s.map.enemies.filter(e => e.id.startsWith('king.bat')).length, 2)
  })

  it('nobody waits out BERT, WHISPER or LORD OVERDUB in a corner', () => {
    for (const [kind, flags] of [['bert', []], ['whisper', []], ['overdub', []], ['overdub', ['under.overdub.two']], ['overdub', ['under.overdub.two', 'under.overdub.three']]]) {
      for (const [x, y] of [[1.5, 2.5], [14.5, 2.5], [1.5, 10.4], [14.5, 10.4]]) {
        const a = arena(kind, 7, 30)
        for (const f of flags) a.s.flags[f] = true
        Object.assign(a.s.hero, { x: a.room.x + x, y: a.room.y + y, safe: { x: a.room.x + x, y: a.room.y + y } })
        play(kind, a, () => inp(), 60, new Set(), () => a.s.hero.hp < a.s.hero.maxHp)
        assert.ok(a.s.hero.hp < a.s.hero.maxHp, `${kind} ${flags.at(-1) ?? ''}: a minute unharmed at ${x},${y}`)
      }
    }
  })

  for (const [kind, { flag, states, late }] of Object.entries(BOSSES)) {
    it(`${kind}: hurts a hero who stands, falls to one who fights it as it asks, and is gold exactly while the blade bites`, () => {
      const seen = new Set()
      // Standing still.
      const still = arena(kind, 1, 30)
      const { stand } = BOSSES[kind]
      if (stand) {
        const at = { x: still.room.x + stand[0] + 0.5, y: still.room.y + stand[1] + 0.5 }
        Object.assign(still.s.hero, { ...at, safe: { ...at } })
      }
      play(kind, still, () => inp(), 60, seen, () => still.s.hero.hp < still.s.hero.maxHp)
      assert.ok(still.s.hero.hp < still.s.hero.maxHp, `${kind}: stood a minute unharmed`)
      assert.ok(!still.s.flags[flag])
      // Fighting: thirty hearts, every blow taken as it comes.
      const a = arena(kind, 2, 30)
      assert.ok(!a.s.flags[flag])
      if (kind === 'gemini') {
        // One twin brought down and left alone gets up again.
        const [first] = a.bosses
        play(kind, a, (g, f) => strike(g, first, f), 90, seen, () => first.ai.mode === 'down')
        assert.equal(first.ai.mode, 'down', 'the first twin falls')
        play(kind, a, g => keep(g, first, 6, 9), 5, seen, () => first.ai.mode !== 'down')
        assert.ok(first.ai.mode === 'orbit' && first.hp > 0 && !first.dead && !a.s.flags[flag], 'and gets up again')
      }
      const seconds = play(kind, a, HANDS[kind], 240, seen)
      const left = a.bosses.map(b => b.hp)
      assert.ok(a.bosses.every(b => b.dead), `${kind}: not felled in ${seconds.toFixed(0)} s (hp ${left}, hero ${a.s.hero.hp})`)
      assert.equal(a.s.flags[flag], true, `${kind}: its flag`)
      assert.ok(a.s.hero.hp > 0)
      if (process.env.GAUNTLET) console.log(`${kind}: ${seconds.toFixed(1)} s, ${a.s.hero.maxHp - a.s.hero.hp} of ${a.s.hero.maxHp} half hearts lost; states ${[...seen].join(' ')}`)
      // (A quick win can miss some of what it does: then somebody who only keeps his distance sees the rest.)
      const all = () => states.every(state => seen.has(state))
      if (!all()) {
        const b = arena(kind, 3, 60)
        for (const f of late ?? []) b.s.flags[f] = true
        play(kind, b, g => keep(g, b.bosses[0], 4, 6), 60, seen, all)
      }
      for (const state of states) assert.ok(seen.has(state), `${kind}: the bar was never checked ${state} (seen ${[...seen].join(' ')})`)
    })
  }
})
