// A scripted player for Neon Shrine tests: step, press A, walk a
// path-finding route (god mode: full hearts, always invulnerable), use the
// B item, clear a room, walk up to a person and talk to them. `Z` is the bundled engine (zelda-load.mjs).
import assert from 'node:assert/strict'

export function walker(Z, W = Z.WORLD) {
  const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
  const step = (s, i = inp(), dt = 1 / 60) => Z.stepGame(W, s, dt, i)
  const frames = (s, n, i) => { for (let k = 0; k < n; k++) { s.hero.invuln = Math.max(s.hero.invuln, 0.2); step(s, i) } }

  /** Press A through any dialog / item-get in progress, then let A rest (TALK_REST) so the next press talks. */
  function settle(s, max = 900) {
    for (let i = 0; i < max && s.mode !== 'play' && s.mode !== 'won'; i++) {
      if (s.mode === 'dialog') { step(s, inp(), 0.3); step(s, inp({ aPress: true, a: true })) } else step(s)
    }
    for (let i = 0; i < 60 && s.mode === 'play' && s.hero.talkRest > 0; i++) { s.hero.invuln = Math.max(s.hero.invuln, 0.2); step(s) }
  }

  /** On to a talk's question, and over to its other answer (what the pointer starts on is what `settle` gives). */
  function other(s) {
    while (s.dialog && !Z.asksChoice(s.dialog)) { step(s, inp(), 0.1); step(s, inp({ aPress: true, a: true })) }
    for (let i = 0; i < 40; i++) step(s, inp(), 0.1)
    step(s, inp({ move: { x: 0, y: 1 } }))
  }

  /** BFS over tiles the hero can stand on. */
  function path(s, tx, ty) {
    const m = s.map
    const sx = Math.floor(s.hero.x)
    const sy = Math.floor(s.hero.y)
    const npc = new Set(m.npcs.flatMap(n => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([a, b]) => Math.floor(n.y + b) * m.w + Math.floor(n.x + a))))
    const ok = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && !Z.solidTile(W, m, x, y, 'hero') && m.tiles[y * m.w + x] !== 'O' && !npc.has(y * m.w + x)
    const prev = new Map()
    const key = (x, y) => y * m.w + x
    const q = [[sx, sy]]
    prev.set(key(sx, sy), null)
    while (q.length) {
      const [x, y] = q.shift()
      if (x === tx && y === ty) break
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        if (!ok(nx, ny) || prev.has(key(nx, ny))) continue
        prev.set(key(nx, ny), [x, y])
        q.push([nx, ny])
      }
    }
    if (!prev.has(key(tx, ty))) return null
    const out = []
    let cur = [tx, ty]
    while (cur) { out.unshift(cur); cur = prev.get(key(cur[0], cur[1])) }
    return out
  }

  /** Walk to tile (tx, ty); stops early if the map changes (a door, stairs, a hole). */
  function walkTo(s, tx, ty, { map = s.map.id, budget = 6000, keepDialog = false } = {}) {
    let p = path(s, tx, ty)
    assert.ok(p, `no path in ${s.map.id} from ${Math.floor(s.hero.x)},${Math.floor(s.hero.y)} to ${tx},${ty} (${s.map.tiles[ty * s.map.w + tx]})`)
    let i = 0
    for (let n = 0; n < budget; n++) {
      s.hero.hp = s.hero.maxHp
      s.hero.invuln = 1
      if (keepDialog && s.mode === 'dialog') return true
      if (s.mode === 'dialog' || s.mode === 'get') { settle(s); continue }
      if (s.mode === 'won') return true
      if (s.mode !== 'play') { step(s); continue }
      if (s.map.id !== map) return true
      const h = s.hero
      if (Math.floor(h.x) === tx && Math.floor(h.y) === ty && Math.hypot(h.x - tx - 0.5, h.y - ty - 0.5) < 0.12) return true
      while (i < p.length - 1 && Math.floor(h.x) === p[i][0] && Math.floor(h.y) === p[i][1] && Math.hypot(h.x - p[i][0] - 0.5, h.y - p[i][1] - 0.5) < 0.25) i++
      const [gx, gy] = p[Math.min(i, p.length - 1)]
      const dx = gx + 0.5 - h.x
      const dy = gy + 0.5 - h.y
      const d = Math.hypot(dx, dy) || 1
      step(s, inp({ move: { x: dx / d, y: dy / d } }))
      if (n % 90 === 89) { p = path(s, tx, ty) ?? p; i = 0 }
    }
    assert.fail(`walkTo ${tx},${ty} timed out at ${s.hero.x.toFixed(2)},${s.hero.y.toFixed(2)} in ${s.map.id}`)
  }

  /** Walk a list of tiles in order (to steer round things a shortest path would step on). */
  function route(s, pts) { for (const [x, y] of pts) walkTo(s, x, y) }

  /** Wait (in play) until the map is `id`, stepping `i`. */
  function until(s, pred, i = inp(), max = 600) {
    for (let k = 0; k < max && !pred(); k++) {
      s.hero.invuln = 1
      if (s.mode === 'dialog' || s.mode === 'get') settle(s)
      else step(s, i)
    }
    assert.ok(pred(), `until: condition never held (${s.map.id} ${s.hero.x.toFixed(2)},${s.hero.y.toFixed(2)} ${s.mode})`)
  }

  function face(s, dir) { s.hero.dir = dir }
  function pressA(s) { step(s, inp({ aPress: true, a: true })); settle(s) }
  function swing(s, dir) { face(s, dir); step(s, inp({ aPress: true, a: true })); frames(s, 30); settle(s) }

  /** Use the B item facing `dir` and let it play out (the hook reels in, a bomb goes off). */
  function useB(s, item, dir, wait = 150) {
    s.inv.selected = item
    face(s, dir)
    step(s, inp({ bPress: true }))
    for (let k = 0; k < wait; k++) { s.hero.invuln = 1; step(s); if (item === 'hook' && !s.hook) break }
    settle(s)
  }

  /** Kill every enemy in the hero's room, and wait out a boss's fall. */
  function killCell(s) {
    const c = Z.ctx(W, s, [])
    for (const e of s.map.enemies) if (e.cell === s.zoneIndex && !e.dead && e.kind !== 'eye') Z.killEnemy(c, e)
    frames(s, 5)
    while (Z.falling(s)) frames(s, 1)
  }

  /** Where an NPC is written: its map and tile. */
  function whereIs(id) {
    for (const [map, def] of Object.entries(W.maps)) {
      for (let y = 0; y < def.rows.length; y++) {
        const row = [...def.rows[y]]
        for (let x = 0; x < row.length; x++) {
          const e = def.marks[row[x]]?.ent
          if (e?.t === 'npc' && e.id === id) return { map, x, y }
        }
      }
    }
    return null
  }

  /** Walk up to `id` (entering its map at the entry nearest to it, the foes cleared), talk to it and return the lines (`other`: a question gets the answer the pointer does not start on). */
  function talkTo(s, id, { other: over = false } = {}) {
    const at = whereIs(id)
    assert.ok(at, `${id} stands somewhere`)
    const entries = Z.mapInfo(W, at.map).entries
    const entry = Object.entries(entries).sort(([, a], [, b]) => Math.abs(a.x - at.x) + Math.abs(a.y - at.y) - (Math.abs(b.x - at.x) + Math.abs(b.y - at.y)))[0][0]
    Z.enterMap(W, s, at.map, entry, [])
    s.mode = 'play'
    s.dialog = null
    for (let i = 0; i < 30; i++) { s.map.enemies = []; step(s); if (s.mode === 'dialog') settle(s) }
    const n = s.map.npcs.find(x => x.id === id)
    assert.ok(n, `${id} is there in ${at.map}`)
    const nx = Math.floor(n.x)
    const ny = Math.floor(n.y)
    const spots = [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']]
    const spot = spots.find(([dx, dy]) => path(s, nx + dx, ny + dy))
    assert.ok(spot, `a way to ${id} in ${at.map}`)
    s.map.enemies = []
    walkTo(s, nx + spot[0], ny + spot[1])
    // (Someone who wanders may have stepped on; face them where they are now.)
    const m = s.map.npcs.find(x => x.id === id)
    const dx = m.x - s.hero.x
    const dy = m.y - s.hero.y
    face(s, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
    step(s, inp({ aPress: true, a: true }))
    const said = s.dialog?.lines
    if (over) other(s)
    settle(s)
    return said
  }

  return { inp, step, frames, settle, other, path, walkTo, route, until, face, pressA, swing, useB, killCell, whereIs, talkTo }
}
