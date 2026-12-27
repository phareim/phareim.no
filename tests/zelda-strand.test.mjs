// Can the hero always get back? `zelda-reach.test.mjs` asks whether everything can be reached; this asks the other
// way: of every tile he can stand on, can he walk, hook, fall or warp back to the town he started in? The hook is what
// strands him: it lands him beside a post or a chest across water or a counter, and a tile with nothing to hook back to
// is a pocket (five were found and mended on 2026-11-27: a pond island, an estate island, a lake island, a gully ledge
// and a shop counter). A map change that makes a new pocket fails here and names it.
//
// Modelled: a directed graph over (map, tile, view) of everything the hero does by himself, with everything the world
// gives in hand (bombs, the hook, the Arc Blade, Luna) and both view rules (flat and iso: the `□` and `◇`
// tiles are wall in one view and floor in the other; he can turn the view wherever he stands). Edges: a step (over a
// terrain ledge only down or level, ramps given), an ice slide, a fall through a hole to the map below, a warp, the
// walk over a map's edge into the next map of the atlas, and the hook (straight to the first thing that bites, up to
// HOOK_RANGE tiles off, landing on the last open tile before it). The hook's range is the engine's own, 8: the chain is
// 8.35 tiles long, so a target that is the eighth tile counts as reached (at 7 the model calls the Deep Lab's platform
// a pocket, and the real hook does reach its pillar).
// Not modelled: puzzles (a push block, a crystal block, a sluice are taken as given way), gates and
// locks (open: the hero has his keys, and what holds him in a room only holds him once), people standing in a way,
// diagonal hook aims, a block jammed behind him, a room he cannot clear, the side maps (`kind: 'side'`) and the
// moving things. A pocket the model cannot see (one a puzzle or a lock makes) is not guarded.
// Things the hero pushes (a block, a mirror) are not modelled either: every one is taken as floor, so a push that shuts a stair in is not seen here.
// Everything comes through the loader's exports: `WORLD`, `mapInfo`, `cellIndex`, `TILE_INFO` and `HOOK_RANGE`.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
/** Tiles that look solid and give way to something the hero has, or to a push: floor for the model. */
const GIVES_WAY = new Set([...'LKR%lBPC¤bμνωψor*D>'])
const RAMP = { ж: [0, -1], з: [0, 1], и: [1, 0], й: [-1, 0] }

/** The world as a graph of (map, tile, view); returns the nodes, their out-edges and the node he starts on. */
function graph(W) {
  const T = Z.TILE_INFO
  const maps = {}
  for (const [id, def] of Object.entries(W.maps)) {
    const info = Z.mapInfo(W, id)
    const { w, h } = info
    // Terrain: a height per tile; he climbs down or level, never up (a ramp counts one lower).
    let heights = null
    const ground = Math.max(1, Math.min(4, def.terrain?.ground ?? 1))
    if (def.terrain) {
      heights = Array.from({ length: w * h }, (_, i) => {
        const ch = def.terrain.heights?.[Math.floor(i / w)]?.[i % w]
        return ch !== undefined && ch >= '0' && ch <= '9' ? Math.min(4, Number(ch)) : ground
      })
    }
    const gateTiles = new Set(info.gates.flatMap(g => g.tiles))
    const warpAt = new Map()
    for (const v of info.warps) for (let dy = 0; dy < v.h; dy++) for (let dx = 0; dx < v.w; dx++) warpAt.set((v.y + dy) * w + v.x + dx, v)
    const tapeAt = new Map()
    for (const tp of def.tapes ?? []) for (const ti of tp.at) tapeAt.set(ti, tp)
    maps[id] = {
      id, def, info, w, h, heights, ground, gateTiles, warpAt, tapeAt,
      hasView: info.base.some(t => t === '□' || t === '◇') || !!(def.tapes?.some(t => t.view)),
      cellOf: (x, y) => Z.cellIndex(info, x + 0.5, y + 0.5),
    }
  }
  /** Can he stand on tile `i` in view `v` (0 flat, 1 iso, -1 a map with one view)? */
  const passable = (m, i, v) => {
    const t = m.info.base[i]
    if (m.gateTiles.has(i)) return true
    if (t === '□') return v !== 0
    if (t === '◇') return v !== 1
    const tp = m.tapeAt.get(i)
    if (tp) {
      if (!tp.view) return true
      return (tp.view === 'iso' ? v === 1 : v === 0) !== !!tp.invert
    }
    if (GIVES_WAY.has(t)) return true
    return t !== 'O' && !T[t].solid
  }
  // A step up a ledge is not a step: `z` is the height he stands at, a ramp tile counts one lower.
  const above = (m, ti, z) => {
    if (!m.heights) return false
    const reach = z < m.ground ? z + 1 : z
    return RAMP[m.info.base[ti]] ? m.heights[ti] - 1 > reach : m.heights[ti] > reach
  }

  const nodes = new Map()
  const keyOf = []
  const adj = []
  const kind = []
  const nid = (id, i, v) => {
    const k = `${id}|${i}|${maps[id].hasView ? v : -1}`
    let n = nodes.get(k)
    if (n === undefined) { n = keyOf.length; nodes.set(k, n); keyOf.push([id, i, maps[id].hasView ? v : -1]); adj.push([]); kind.push([]) }
    return n
  }
  /** The tile a warp or an entry puts him on (one step out of a door, if the entry is a door). */
  const arrival = (to, entry) => {
    const t = maps[to]
    const e = t.info.entries[entry] ?? t.info.entries[Object.keys(t.info.entries)[0]]
    const d = e.out ? DIRS[e.dir] : [0, 0]
    return Math.floor(e.y + d[1]) * t.w + Math.floor(e.x + d[0])
  }
  /** Arriving on a map with two views, he may be in either where the tile lets him. */
  const arriveAt = (to, i) => (maps[to].hasView ? [0, 1].filter(v => passable(maps[to], i, v)) : [-1]).map(v => nid(to, i, v))

  const queue = []
  const seen = new Set()
  const go = (a, b, k) => {
    if (a !== b) { adj[a].push(b); kind[a].push(k) }
    if (!seen.has(b)) { seen.add(b); queue.push(b) }
  }
  const start = nid(W.start.map, arrival(W.start.map, W.start.entry), 1)
  seen.add(start)
  queue.push(start)

  for (let q = 0; q < queue.length; q++) {
    const a = queue[q]
    const [id, i, v] = keyOf[a]
    const m = maps[id]
    const { w, h, info } = m
    const x = i % w
    const y = (i - x) / w
    const dungeon = m.def.kind === 'dungeon'
    const sameRoom = (px, py) => !dungeon || m.cellOf(px, py) === m.cellOf(x, y)
    const warp = m.warpAt.get(i)
    if (warp) { for (const b of arriveAt(warp.to, arrival(warp.to, warp.entry))) go(a, b, 'warp'); continue }
    if (m.hasView && passable(m, i, 1 - v)) go(a, nid(id, i, 1 - v), 'view')
    const z = m.heights ? m.heights[i] : 0

    for (const [dx, dy] of STEPS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const j = ny * w + nx
      if (info.base[j] === 'O' && !passable(m, j, v)) {
        // A hole: down to the same tile of the floor below, or the nearest open one within three.
        const lo = maps[m.def.below]
        if (!lo) continue
        const lv = lo.hasView ? (v === 0 || v === 1 ? v : 0) : -1
        let land = -1
        if (passable(lo, j, lv)) land = j
        else {
          search: for (let r = 1; r <= 3; r++) for (const [ox, oy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            const lx = nx + ox * r
            const ly = ny + oy * r
            if (lx < 0 || ly < 0 || lx >= lo.w || ly >= lo.h) continue
            if (passable(lo, ly * lo.w + lx, lv) && lo.info.base[ly * lo.w + lx] !== 'O') { land = ly * lo.w + lx; break search }
          }
        }
        if (land >= 0) for (const b of arriveAt(lo.id, land)) go(a, b, 'fall')
        continue
      }
      if (passable(m, j, v) && !above(m, j, z)) go(a, nid(id, j, v), 'step')
    }

    // Ice: a push on an ice tile slides him on until the first tile that is not ice, or the last one before a wall.
    if (info.base[i] === 'α') {
      for (const [dx, dy] of STEPS) {
        let cx = x
        let cy = y
        for (let n = 0; n < 64; n++) {
          const nx = cx + dx
          const ny = cy + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || info.base[ny * w + nx] === 'O' || !passable(m, ny * w + nx, v)) break
          cx = nx
          cy = ny
          if (info.base[ny * w + nx] !== 'α') break
        }
        if (cx !== x || cy !== y) go(a, nid(id, cy * w + cx, v), 'ice')
      }
    }

    // Over a map's edge onto the next land of the atlas: one step in from the rim, if the rim and that are open.
    const ao = W.atlas[id]
    if (ao && (x === 0 || y === 0 || x === w - 1 || y === h - 1)) {
      for (const [dx, dy] of STEPS) {
        if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) continue
        for (const [oid, p] of Object.entries(W.atlas)) {
          const n = maps[oid]
          const nx = ao.x + x + dx - p.x
          const ny = ao.y + y + dy - p.y
          if (oid === id || nx < 0 || ny < 0 || nx >= n.w || ny >= n.h) continue
          const inI = (dy > 0 ? 1 : dy < 0 ? n.h - 2 : ny) * n.w + (dx > 0 ? 1 : dx < 0 ? n.w - 2 : nx)
          if (T[n.info.base[ny * n.w + nx]].solid || T[n.info.base[inI]].solid) continue
          go(a, nid(oid, inI, 1), 'edge')
        }
      }
    }

    // The hook: straight on to the first thing that bites, over anything low; he lands on the last open tile before it.
    for (const [dx, dy] of STEPS) {
      for (let k = 1; k <= Z.HOOK_RANGE; k++) {
        const ax = x + dx * k
        const ay = y + dy * k
        if (ax < 0 || ay < 0 || ax >= w || ay >= h || !sameRoom(ax, ay)) break
        const t = info.base[ay * w + ax]
        if (T[t].hook) {
          for (let n = k - 1; k > 1 && n >= 1; n--) {
            const li = (y + dy * n) * w + x + dx * n
            if (info.base[li] === '~' || !passable(m, li, v)) continue
            go(a, nid(id, li, v), 'hook')
            break
          }
          break
        }
        if ((t === '□' && v === 0) || (t === '◇' && v === 1)) break
        if (T[t].wall && t !== '□' && t !== '◇') break
      }
    }
  }
  return { keyOf, adj, kind, start, maps }
}

/**
 * The tiles he can reach and cannot come back from, grouped into pockets (nodes joined by edges, both views of a tile
 * together), each with the edges that lead in from outside: `{ map, tiles: [[x, y]…], entries: [{ kind, from }] }`.
 */
function findPockets(W) {
  const { keyOf, adj, kind, start, maps } = graph(W)
  // Every node is reached from the start, so "can come back" is: the start is reachable from it.
  const radj = Array.from(adj, () => [])
  adj.forEach((out, a) => out.forEach(b => radj[b].push(a)))
  const back = new Uint8Array(adj.length)
  back[start] = 1
  for (const todo = [start]; todo.length;) for (const p of radj[todo.pop()]) if (!back[p]) { back[p] = 1; todo.push(p) }
  const group = new Map()
  const pockets = []
  for (let a = 0; a < adj.length; a++) {
    if (back[a] || group.has(a)) continue
    const nodes = []
    group.set(a, nodes)
    for (const todo = [a]; todo.length;) {
      const n = todo.pop()
      nodes.push(n)
      for (const b of [...adj[n], ...radj[n]]) if (!back[b] && !group.has(b)) { group.set(b, nodes); todo.push(b) }
    }
    const spot = n => { const [id, i] = keyOf[n]; return { map: id, x: i % maps[id].w, y: Math.floor(i / maps[id].w) } }
    for (const id of new Set(nodes.map(n => keyOf[n][0]))) {
      const here = nodes.filter(n => keyOf[n][0] === id)
      const tiles = [...new Set(here.map(n => keyOf[n][1]))].sort((p, q) => p - q).map(i => [i % maps[id].w, Math.floor(i / maps[id].w)])
      const entries = []
      for (const n of here) for (const p of radj[n]) {
        if (group.get(p) === nodes) continue
        const f = spot(p)
        entries.push({ kind: kind[p][adj[p].indexOf(n)], from: `${f.map === id ? '' : f.map}(${f.x},${f.y})` })
      }
      pockets.push({ map: id, tiles, entries })
    }
  }
  return pockets
}

/** `<map>: (x,y)…  in by <hook|fall|step> from (x,y)`: what a failure says, so the fix is a post or a tile away. */
const say = p => {
  const shown = p.tiles.slice(0, 8).map(([x, y]) => `(${x},${y})`).join('') + (p.tiles.length > 8 ? `…+${p.tiles.length - 8}` : '')
  const ins = [...new Set(p.entries.map(e => `${e.kind} from ${e.from}`))].slice(0, 4).join(', ')
  return `${p.map}: ${shown}  in by ${ins || 'the start'}`
}

describe('the hero can always get back', () => {
  it('leaves no tile he can stand on that he cannot walk, hook, fall or warp back from to the town, in either view', () => {
    const pockets = findPockets(Z.WORLD)
    assert.deepEqual(pockets.map(say), [], 'a pocket: add a post to hook back to, or open the tile')
  })

  it('can say no: an island the hook reaches and nothing on the bank to hook back to is a pocket', () => {
    const lake = bank => ({ id: 'lake', name: 'LAKE', kind: 'overworld', track: 'forest', rows: ['#########', `#@.${bank}....#`, '#.......#', '#~~~~~~~#', '#~~~~~~~#', '#~~...~~#', '#~~.|.~~#', '#########'], marks: { '@': { ent: { t: 'entry', id: 'start', dir: 'down' } } } })
    const pockets = bank => findPockets({ maps: { lake: lake(bank) }, start: { map: 'lake', entry: 'start' }, atlas: {} })
    assert.deepEqual(pockets('|').map(say), [])
    assert.ok(pockets('.').some(p => p.tiles.some(([x, y]) => y >= 5)), 'no pocket found')
  })
})
