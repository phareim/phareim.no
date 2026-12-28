/**
 * World checks for the tests, for any World (Neon Shrine's, the portal's):
 * row shapes, known chars, warps that land on real entries, exits (unique
 * ids, a real target, a reachable place to stand), and that every chest,
 * item, NPC, sign and warp can be reached from an entry once every lock,
 * gate, crack and block has given way (by the hook, too). On a map with view blocks (square,
 * diamond: solid in one view each) the routes are walked in both states, a
 * turn allowed on any tile free in both; every entry stands on such a tile,
 * and the map is not a side view. Tapes, stamps, spools, decks and endings
 * (docs/worlds/README.md) are checked by `paperProblems`. Returns human-readable problems; empty means
 * fine.
 */
import type { Dir, EntDef, ExitTarget, MapDef, TileChar, ViewSide, World } from '../types'
import { roomed } from '../types'
import { TILE_INFO, blockUp, isTileChar, isViewBlock } from './tiles'
import { puzzleMarkTile } from './puzzles'

// Tiles that eventually let the hero through.
const PASSABLE = new Set<TileChar>(['.', ',', ':', ';', '*', '=', 'o', 'r', 'R', '%', 'L', 'K', 'X', 'b', '_', 'P', 'C', 'x', 'D', '>', 'i', 'f', 'B', 'l', '{', '-', '¤', 'а', 'б', 'в', 'д', 'е', 'ж', 'з', 'и', 'й', 'к', 'α', 'θ', 'η', 'σ', 'ψ', 'ω', 'μ', 'ν', 'κ', '□', '◇', 'Ħ', '¯'])
const STEP: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/** The tile under a marker, as the engine's map loader places it. */
function markTile(e: EntDef): TileChar {
  switch (e.t) {
    case 'chest': return e.appear ? '.' : '$'
    case 'sign': return 'S'
    case 'shop': return 'n'
    case 'gate': return 'X'
    case 'plate': return '_'
    case 'exit': return 'D'
    case 'glyph': return '{'
    case 'lever': return '}'
    case 'stand': return 'o'
    case 'deck':
    case 'spool': return 'Z'
    default: return puzzleMarkTile(e) ?? '.'
  }
}

function tileOf(def: MapDef, x: number, y: number): TileChar {
  const ch = def.rows[y]?.[x]
  if (ch === undefined) return '#'
  const m = def.marks[ch]
  if (m) return m.tile ?? markTile(m.ent)
  return isTileChar(ch) ? ch : '.'
}

function badTarget(to: ExitTarget): string | null {
  if ('theme' in to) return typeof to.theme === 'string' && to.theme.trim() ? null : 'an empty theme'
  if ('url' in to) return typeof to.url === 'string' && to.url.startsWith('https://') ? null : `url ${String(to.url)} (want https://)`
  if ('home' in to) return to.home === true ? null : 'home not true'
  if ('reset' in to) return to.reset === true ? null : 'reset not true'
  if ('panel' in to) return to.panel === 'account' || to.panel === 'look' || to.panel === 'news' || to.panel === 'view' ? null : `panel ${String(to.panel)}`
  return 'no target'
}

export function validateWorld(world: World): string[] {
  const out: string[] = []
  const set = setFlags(world)
  const entriesOf: Record<string, Set<string>> = {}
  for (const [id, def] of Object.entries(world.maps)) {
    if (def.id !== id) out.push(`${id}: id mismatch (${def.id})`)
    const w = def.rows[0]?.length ?? 0
    def.rows.forEach((r, y) => { if (r.length !== w) out.push(`${id}: row ${y} has ${r.length} chars, want ${w}`) })
    if (def.cell && (w % def.cell.w || def.rows.length % def.cell.h)) out.push(`${id}: size not a multiple of the cell`)
    if (def.kind === 'side') {
      if (!def.cell) out.push(`${id}: a side map has no cell`)
      if (def.rows.some(r => [...r].some(ch => !def.marks[ch] && (ch === '□' || ch === '◇')))) out.push(`${id}: view blocks on a side map, which is shown one way only`)
    }
    const entries = new Set(Object.keys(def.entries ?? {}))
    const markerEntries = new Set<string>()
    for (const [ch, m] of Object.entries(def.marks)) {
      if (m.ent.t === 'entry') { entries.add(m.ent.id); markerEntries.add(m.ent.id) }
      if (!def.rows.some(r => r.includes(ch))) out.push(`${id}: marker '${ch}' is never placed`)
      // A foe that carries something comes back with it on every room re-entry unless it falls for good.
      if (m.ent.t === 'enemy' && m.ent.carries && !m.ent.once) out.push(`${id}: marker '${ch}' carries a ${m.ent.carries} and has no once flag`)
      if (m.ent.t === 'gate') {
        if (m.ent.trap) {
          if (!roomed(def.kind) || !def.cell) out.push(`${id}: marker '${ch}' is a trap gate outside a dungeon's rooms`)
          if (m.ent.open) out.push(`${id}: marker '${ch}' is a trap gate with a condition of its own`)
          if (m.ent.latch) out.push(`${id}: marker '${ch}' is a trap gate with a latch`)
          if (m.ent.when && !liveCond(m.ent.when)) out.push(`${id}: marker '${ch}' is a trap gate that waits on ${JSON.stringify(m.ent.when)} (want a flag, notFlag, item or flags condition)`)
        } else if (!m.ent.open) out.push(`${id}: marker '${ch}' is a gate that nothing opens`)
      }
      if (m.ent.t === 'stand' && (!roomed(def.kind) || !def.cell)) out.push(`${id}: marker '${ch}' is a pot stand outside a dungeon's rooms`)
      if (m.ent.t === 'stand' && !TILE_INFO[m.tile ?? 'o'].lift) out.push(`${id}: marker '${ch}' is a pot stand on a tile that holds no pot`)
      if (m.ent.t === 'enemy' && m.ent.hide && !liveCond(m.ent.hide)) out.push(`${id}: marker '${ch}' is a foe hidden by ${JSON.stringify(m.ent.hide)} (want a flag, notFlag, item or flags condition)`)
      if (m.ent.t === 'enemy' && m.ent.wakes !== undefined && !set.has(m.ent.wakes)) out.push(`${id}: marker '${ch}' is a foe woken by ${m.ent.wakes || '(no flag)'}, which nothing sets`)
      if (m.ent.t === 'sign' && [m.ent.lines, ...[m.ent.alt ?? []].flat().map(a => a.lines)].some(l => !words(l))) out.push(`${id}: marker '${ch}' is a sign with empty lines`)
      if (m.ent.t === 'item' && m.ent.lines && !words(m.ent.lines)) out.push(`${id}: marker '${ch}' is an item with empty lines`)
      if (m.ent.t === 'npc' && m.ent.ghost && m.ent.talk.length) out.push(`${id}: marker '${ch}' is a ghost that talks (a deck does the talking)`)
      if (m.ent.t === 'ledge' && def.kind !== 'side') out.push(`${id}: marker '${ch}' is a safe ledge outside a side map`)
      if (m.ent.t === 'enemy' && m.ent.tough) {
        if (m.ent.kind !== 'sentry' && m.ent.kind !== 'hound') out.push(`${id}: marker '${ch}' is a tough ${m.ent.kind} (only a sentry or a hound may be tough)`)
        if (m.ent.calm) out.push(`${id}: marker '${ch}' is calm and tough at once`)
      }
    }
    // Exits: one placement per id, and each adds an entry of that name.
    const exitIds = new Set<string>()
    def.rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const e = def.marks[r[x]!]?.ent
        if (!e || e.t !== 'exit') continue
        if (!e.id) out.push(`${id}: exit at ${x},${y} has no id`)
        else if (exitIds.has(e.id)) out.push(`${id}: exit id ${e.id} is used twice`)
        else if (markerEntries.has(e.id)) out.push(`${id}: exit id ${e.id} clashes with an entry marker`)
        if (def.resume) out.push(`${id}: exit ${e.id} in a map a reload continues in (\`resume\`)`)
        exitIds.add(e.id)
        entries.add(e.id)
        const bad = badTarget(e.to)
        if (bad) out.push(`${id}: exit ${e.id} goes to ${bad}`)
      }
    })
    for (const [name, e] of Object.entries(def.entries ?? {})) {
      const tx = Math.floor(e.x)
      const ty = Math.floor(e.y)
      const ch = def.rows[ty]?.[tx]
      if (!ch || !PASSABLE.has(tileOf(def, tx, ty))) out.push(`${id}: entry ${name} stands on '${ch}'`)
      if (e.out) {
        const [dx, dy] = STEP[e.dir]
        if (!PASSABLE.has(tileOf(def, tx + dx, ty + dy))) out.push(`${id}: entry ${name} walks out into '${def.rows[ty + dy]?.[tx + dx]}'`)
      }
    }
    entriesOf[id] = entries
    if (!entries.size) out.push(`${id}: no entries`)
    def.rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const ch = r[x]!
        if (!def.marks[ch] && !isTileChar(ch)) out.push(`${id}: unknown char '${ch}' at ${x},${y}`)
      }
    })
  }
  if (!world.maps[world.start.map]) out.push(`start map ${world.start.map} missing`)
  else if (!entriesOf[world.start.map]?.has(world.start.entry)) out.push('start entry missing')
  const landsIn = (to: string): Set<string> | undefined => entriesOf[to]
  out.push(...atlasProblems(world), ...paperProblems(world))
  for (const [id, def] of Object.entries(world.maps)) {
    for (const m of Object.values(def.marks)) {
      if (m.ent.t === 'warp' && !landsIn(m.ent.to)?.has(m.ent.entry) && !(world.lazy?.pending && !world.maps[m.ent.to])) out.push(`${id}: warp to ${m.ent.to}:${m.ent.entry} lands nowhere`)
      if (m.ent.t === 'warp' && m.ent.when !== undefined && !liveCond(m.ent.when)) out.push(`${id}: warp to ${m.ent.to} waits on ${JSON.stringify(m.ent.when)} (want a flag, notFlag, item or flags condition)`)
    }
    out.push(...reachability(id, world))
    out.push(...viewProblems(id, world))
    // Holes: the floor below has the same size and floor under every hole.
    if (def.below) {
      const lo = world.maps[def.below]
      if (!lo) out.push(`${id}: below map ${def.below} missing`)
      else if (lo.rows.length !== def.rows.length || lo.rows[0]!.length !== def.rows[0]!.length) out.push(`${id}: below map ${def.below} has another size`)
      else def.rows.forEach((r, y) => {
        for (let x = 0; x < r.length; x++) {
          if (tileOf(def, x, y) !== 'O') continue
          if (!PASSABLE.has(tileOf(lo, x, y))) out.push(`${id}: the hole at ${x},${y} lands on '${lo.rows[y]![x]}' in ${def.below}`)
        }
      })
    }
    // Words: every letter has a stone.
    const letters = new Set(Object.values(def.marks).flatMap(m => (m.ent.t === 'glyph' ? [m.ent.ch] : [])))
    for (const k of def.codes ?? []) for (const ch of k.word) if (!letters.has(ch)) out.push(`${id}: word ${k.word} needs a '${ch}' stone`)
  }
  return out
}

function reachability(id: string, world: World): string[] {
  const def = world.maps[id]!
  const h = def.rows.length
  const w = def.rows[0]!.length
  // Tape is ground once it is taut, and a stamp is what it lays.
  const laid = new Map<number, TileChar>([
    ...(def.tapes ?? []).flatMap(t => t.at.map(i => [i, '.'] as const)),
    ...(def.stamps ?? []).flatMap(t => t.at.map(i => [i, t.ch] as const)),
  ])
  // A pit on a boulder's road is filled once it rolls (`engine/puzzles/`): floor.
  const filled = new Set<number>()
  def.rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const e = def.marks[r[x]!]?.ent
      if (e?.t !== 'boulder') continue
      const [dx, dy] = STEP[e.dir]
      for (let k = 1, bx = x + dx, by = y + dy; k < 64 && bx >= 0 && by >= 0 && bx < w && by < h; k++, bx += dx, by += dy) {
        const t = tileOf(def, bx, by)
        if (t === 'O') { filled.add(by * w + bx); break }
        if (t !== '%' && t !== 'R' && TILE_INFO[t].solid) break
      }
    }
  })
  // So is a pit one tile wide in a room with a push block: a crate drops into it.
  if (roomed(def.kind) && def.cell) {
    const { w: cw, h: ch } = def.cell
    const crates = new Set<string>()
    const room = (x: number, y: number) => `${Math.floor(x / cw)},${Math.floor(y / ch)}`
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tileOf(def, x, y) === 'b') crates.add(room(x, y))
    const ground = (x: number, y: number) => PASSABLE.has(tileOf(def, x, y))
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (tileOf(def, x, y) === 'O' && crates.has(room(x, y)) && ((ground(x - 1, y) && ground(x + 1, y)) || (ground(x, y - 1) && ground(x, y + 1)))) filled.add(y * w + x)
    }
  }
  // A trap gate starts open and only ever shuts for a fight: floor, the whole run of it.
  const trapped = new Set<number>()
  def.rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const e = def.marks[r[x]!]?.ent
      if (e?.t !== 'gate' || !e.trap) continue
      for (const st = [[x, y]]; st.length;) {
        const [a, b] = st.pop() as [number, number]
        if (a < 0 || b < 0 || a >= w || b >= h || trapped.has(b * w + a) || tileOf(def, a, b) !== 'X') continue
        trapped.add(b * w + a)
        st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1])
      }
    }
  })
  // A warp that waits on a condition is floor to the walk (its stair appears later, and is walkable too).
  const waits = (x: number, y: number) => { const e = def.marks[def.rows[y]?.[x] ?? '']?.ent; return e?.t === 'warp' && !!e.when }
  const tile = (x: number, y: number): TileChar => (filled.has(y * w + x) || trapped.has(y * w + x) || waits(x, y) ? '.' : laid.get(y * w + x) ?? tileOf(def, x, y))
  // The states a route may be walked in: one, or on a map with view blocks one a view. `seen` and the stack hold
  // tile + state × (w × h).
  const sides: Array<ViewSide | null> = hasBlocks(def) ? ['flat', 'iso'] : [null]
  const N = w * h
  const open = (x: number, y: number, k: number) => {
    const t = tile(x, y)
    const side = sides[k]!
    return PASSABLE.has(t) && !(side && blockUp(t, side))
  }
  let seen = new Uint8Array(N * sides.length)
  const stack: number[] = []
  const push = (i: number) => { if (!seen[i]) { seen[i] = 1; stack.push(i) } }
  const starts: Array<[number, number]> = []
  const seed = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    starts.push([x, y])
  }
  /** Where a route may begin: in every state (an entry on a map with view blocks is free in both: `viewProblems`). */
  const begin = (x: number, y: number) => sides.forEach((_, k) => { if (sides.length === 1 || open(x, y, k)) push(y * w + x + k * N) })
  // From the entry markers and the authored entries (not the ones exits add:
  // the place in front of an exit has to be reachable on its own).
  def.rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const m = def.marks[r[x]!]
      if (m && m.ent.t === 'entry') seed(x, y)
    }
  })
  for (const e of Object.values(def.entries ?? {})) seed(Math.floor(e.x), Math.floor(e.y))
  // A land's passes: open rim tiles with open ground on the next map of the grid (`atlasProblems` checks both sides).
  const o = world.atlas?.[id]
  if (o) {
    for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (PASSABLE.has(tile(x, y)) && atlasTile(world, o.x + x, o.y + y + (y ? 1 : -1), id)) seed(x, y)
    for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (PASSABLE.has(tile(x, y)) && atlasTile(world, o.x + x + (x ? 1 : -1), o.y + y, id)) seed(x, y)
  }
  // Landing spots under the holes of the floor above.
  for (const up of Object.values(world.maps)) {
    if (up.below !== id || up.rows.length !== h || up.rows[0]!.length !== w) continue
    up.rows.forEach((r, y) => { for (let x = 0; x < w; x++) if (tileOf(up, x, y) === 'O' && PASSABLE.has(tile(x, y))) seed(x, y) })
  }
  const cw = def.cell?.w ?? w
  const chh = def.cell?.h ?? h
  const cellOf = (x: number, y: number) => Math.floor(x / cw) * 1000 + Math.floor(y / chh)
  const flood = () => { while (stack.length) {
    const n = stack.pop()!
    const k = Math.floor(n / N)
    const i = n % N
    const x = i % w
    const y = Math.floor(i / w)
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !open(nx, ny, k)) continue
      push(ny * w + nx + k * N)
    }
    // A turn: on a tile free in both states.
    if (sides.length > 1 && !isViewBlock(tile(x, y))) for (let o = 0; o < sides.length; o++) if (o !== k) push(i + o * N)
    // The hook: along each axis, over anything low, to an anchor in the same room.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      for (let a = 1; a <= 7; a++) {
        const ax = x + dx * a
        const ay = y + dy * a
        if (ax < 0 || ay < 0 || ax >= w || ay >= h || cellOf(ax, ay) !== cellOf(x, y)) break
        const t = tile(ax, ay)
        if (TILE_INFO[t].hook) {
          const lx = ax - dx
          const ly = ay - dy
          if (a > 1 && open(lx, ly, k)) push(ly * w + lx + k * N)
          break
        }
        // (A view block stops the chain only while it is up.)
        if (isViewBlock(t) ? blockUp(t, sides[k]!) : TILE_INFO[t].wall) break
      }
    }
  } }
  const reached = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && sides.some((_, k) => !!seen[y * w + x + k * N])
  const out: string[] = []
  // On a map with view blocks the entries are one place too: each is reached from the first by walking and turning.
  const doors = sides.length > 1 ? [...def.rows.flatMap((r, y) => [...r].flatMap((ch, x) => (def.marks[ch]?.ent.t === 'entry' ? [{ x, y }] : []))), ...Object.values(def.entries ?? {}).map(e => ({ x: Math.floor(e.x), y: Math.floor(e.y) }))] : []
  if (doors.length > 1) {
    begin(doors[0]!.x, doors[0]!.y)
    flood()
    for (const d of doors) if (!reached(d.x, d.y)) out.push(`${id}: entry at ${d.x},${d.y} is unreachable from the entry at ${doors[0]!.x},${doors[0]!.y} in either view`)
    seen = new Uint8Array(N * sides.length)
  }
  for (const [x, y] of starts) begin(x, y)
  flood()
  const near = (x: number, y: number) =>
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const nx = x + dx!
      const ny = y + dy!
      if (reached(nx, ny)) return true
      // Across a shop counter.
      if (tile(nx, ny) === 'n') return reached(nx + dx!, ny + dy!)
      return false
    })
  def.rows.forEach((r, y) => {
    for (let x = 0; x < w; x++) {
      const m = def.marks[r[x]!]
      if (!m || m.ent.t === 'entry') continue
      if (m.ent.t === 'enemy' || m.ent.t === 'plate' || m.ent.t === 'gate') continue
      // Puzzle parts work from afar (a beam, a lever's flag, a sluice); their kits are checked by `engine/puzzles/kits.ts`.
      if (m.ent.t === 'emitter' || m.ent.t === 'receiver' || m.ent.t === 'boulder' || m.ent.t === 'sluice' || m.ent.t === 'sprung') continue
      if (m.ent.t === 'exit') {
        // Walk-on exits need their own tile reached; face-and-press ones the tile in front.
        const walk = !TILE_INFO[tile(x, y)].solid
        const [dx, dy] = STEP[m.ent.side ?? 'down']
        if (!PASSABLE.has(tile(x + dx, y + dy))) out.push(`${id}: exit ${m.ent.id} has no floor on its ${m.ent.side ?? 'down'} side`)
        else if (walk ? !reached(x, y) : !reached(x + dx, y + dy)) out.push(`${id}: exit ${m.ent.id} at ${x},${y} is unreachable`)
        continue
      }
      if (!near(x, y)) out.push(`${id}: ${m.ent.t} at ${x},${y} is unreachable`)
    }
  })
  return out
}

/** A condition a warp may wait on: progress read live, nothing of a room's own. */
function liveCond(c: object): boolean {
  const k = c as Record<string, unknown>
  const text = (v: unknown) => typeof v === 'string' && v.length > 0
  if ('flag' in k) return text(k.flag)
  if ('notFlag' in k) return text(k.notFlag)
  if ('item' in k) return text(k.item)
  if ('view' in k) return k.view === 'flat' || k.view === 'iso'
  if ('flags' in k) return Array.isArray(k.flags) && k.flags.length > 0 && k.flags.every(text)
  return false
}

/** Lines somebody can read. */
const words = (l: unknown): boolean => Array.isArray(l) && l.length > 0 && l.every(s => typeof s === 'string' && s.trim().length > 0)

/** The flags something in the world sets: a tape waits on one of these, or it never moves. */
function setFlags(world: World): Set<string> {
  const out = new Set<string>()
  for (const def of Object.values(world.maps)) for (const { ent: e } of Object.values(def.marks)) {
    if (e.t === 'spool' || e.t === 'lever' || e.t === 'valve' || e.t === 'receiver') out.add(e.flag)
    else if (e.t === 'sign') { if (e.set) out.add(e.set); for (const a of [e.alt ?? []].flat()) for (const f of a.ask?.set ?? []) if (f) out.add(f) }
    else if (e.t === 'npc') for (const b of e.talk) { if (b.set) out.add(b.set); for (const f of b.ask?.set ?? []) if (f) out.add(f) }
    else if (e.t === 'deck') { out.add(`deck.${e.id}`); if (e.set) out.add(e.set) }
  }
  return out
}

/** What the Paperwood brought: tapes over pits and the spools that wind them, stamps, decks and their ghosts, decals that wait, endings. */
function paperProblems(world: World): string[] {
  const out: string[] = []
  const set = setFlags(world)
  const decks = new Map<string, string>()
  const spools = new Map<string, boolean>()
  const taped = new Set(Object.values(world.maps).flatMap(d => (d.tapes ?? []).flatMap(t => (t.flag ? [t.flag] : []))))
  for (const [id, def] of Object.entries(world.maps)) {
    const w = def.rows[0]?.length ?? 0
    const n = w * def.rows.length
    const at = (i: number) => `${i % w},${Math.floor(i / w)}`
    const inside = (i: number) => Number.isInteger(i) && i >= 0 && i < n
    const over = new Set<number>()
    for (const t of def.tapes ?? []) {
      const what = `${id}: the tape of ${t.flag || (t.view ? `view:${t.view}` : '(no flag)')}`
      if (!t.flag && !t.view) out.push(`${what} hangs on nothing`)
      else if (t.flag && !set.has(t.flag)) out.push(`${what} is wound by no spool, lever, valve or talk`)
      if (t.view && def.kind === 'side') out.push(`${what} is on a side map, where the cassette stays on Side A`)
      if (!t.at.length) out.push(`${what} lies nowhere`)
      for (const i of t.at) {
        if (!inside(i)) { out.push(`${what} runs off the map at ${i}`); continue }
        const ch = tileOf(def, i % w, Math.floor(i / w))
        if (ch !== 'O') out.push(`${what} lies on '${ch}' at ${at(i)} (want a pit)`)
        if (over.has(i)) out.push(`${what} crosses another tape at ${at(i)}`)
        over.add(i)
      }
    }
    for (const t of def.stamps ?? []) {
      const what = `${id}: the stamp of ${t.flag || '(no flag)'}`
      if (!t.flag) out.push(`${what} waits on nothing`)
      if (!isTileChar(t.ch)) out.push(`${what} lays '${String(t.ch)}', which is no tile`)
      for (const i of t.at) {
        if (!inside(i)) out.push(`${what} runs off the map at ${i}`)
        else if (over.has(i)) out.push(`${what} lies over a tape at ${at(i)}`)
      }
    }
    for (const d of def.decals ?? []) if (d.when && !liveCond(d.when)) out.push(`${id}: the lettering "${d.text}" waits on ${JSON.stringify(d.when)} (want a flag, notFlag, item or flags condition)`)
    def.rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const e = def.marks[r[x]!]?.ent
        if (e?.t === 'spool') {
          const what = `${id}: the spool at ${x},${y}`
          if (!e.flag) out.push(`${what} has no flag`)
          else if (!taped.has(e.flag)) out.push(`${what} winds no tape (${e.flag})`)
          const had = spools.get(e.flag)
          if (had !== undefined && had !== !!e.toggle) out.push(`${what} and another of ${e.flag} are not the same kind (toggle)`)
          spools.set(e.flag, !!e.toggle)
        } else if (e?.t === 'deck') {
          const what = `${id}: deck ${e.id || '(no id)'} at ${x},${y}`
          if (!e.id) out.push(`${what} has no id`)
          else if (decks.has(e.id)) out.push(`${what} has the id of the one in ${decks.get(e.id)}`)
          decks.set(e.id, id)
          if (!words(e.a) || !words(e.b)) out.push(`${what} has a side with nothing on it`)
          if (e.when && !liveCond(e.when)) out.push(`${what} waits on ${JSON.stringify(e.when)} (want a flag, notFlag, item or flags condition)`)
          if (def.kind === 'side') out.push(`${what} is on a side map, where the cassette stays on Side A`)
          for (const c of e.cast ?? []) {
            if (Math.hypot(c.dx, c.dy) > 5) out.push(`${what}: ${c.look} stands ${Math.hypot(c.dx, c.dy).toFixed(1)} tiles away (want 5 at most)`)
            else if (Math.hypot(c.dx, c.dy) < 0.8) out.push(`${what}: ${c.look} stands in the machine`)
            const t = tileOf(def, Math.floor(x + 0.5 + c.dx), Math.floor(y + 0.5 + c.dy))
            if (TILE_INFO[t].wall) out.push(`${what}: ${c.look} stands inside '${t}'`)
          }
        }
      }
    })
    const f = def.finale
    if (f) {
      const [cx, cy] = f.cell.split(',').map(Number)
      if (!def.cell || !roomed(def.kind) || !(cx! >= 0 && cy! >= 0 && cx! * def.cell.w < w && cy! * def.cell.h < def.rows.length)) out.push(`${id}: the ending is played in ${f.cell}, which is no room of it`)
      if (!liveCond(f.when)) out.push(`${id}: the ending waits on ${JSON.stringify(f.when)} (want a flag, notFlag, item or flags condition)`)
      if (!f.set || ('flag' in f.when && f.when.flag === f.set)) out.push(`${id}: the ending sets no flag of its own, so it would never be over`)
      if (!f.steps.length || f.steps.some(s => !s.picture || (s.lines && !words(s.lines)))) out.push(`${id}: the ending has a step without a picture, or with empty lines`)
    }
  }
  return out
}

/** The map has square or diamond blocks, so the view is a rule on it. */
function hasBlocks(def: MapDef): boolean {
  return def.rows.some((r, y) => { for (let x = 0; x < r.length; x++) if (isViewBlock(tileOf(def, x, y))) return true; return false })
}

/**
 * What a map with view blocks owes the player, whichever side the cassette is on: that it can be turned, and every place a
 * hero can be put down (an entry, the step out of its door, a drop through a hole) free in both states, so a turn
 * forced on the way in can never be refused.
 */
function viewProblems(id: string, world: World): string[] {
  const def = world.maps[id]!
  if (!hasBlocks(def)) return []
  const out: string[] = []
  const where = (x: number, y: number) => `${x},${y} ('${tileOf(def, x, y)}')`
  if (def.kind === 'side') {
    const y = def.rows.findIndex((r, j) => [...r].some((_, x) => isViewBlock(tileOf(def, x, j))))
    const x = [...def.rows[y]!].findIndex((_, i) => isViewBlock(tileOf(def, i, y)))
    out.push(`${id}: has a view block at ${where(x, y)} but is a side view, where the cassette stays on Side A`)
  }
  /** Free in both states: floor whichever way the view is. */
  const free = (x: number, y: number) => { const t = tileOf(def, x, y); return PASSABLE.has(t) && !isViewBlock(t) }
  const land = (what: string, x: number, y: number) => { if (!free(x, y)) out.push(`${id}: ${what} lands on ${where(x, y)}, which is not free in both views`) }
  const entry = (name: string, x: number, y: number, walk?: Dir) => {
    land(`entry ${name}`, x, y)
    if (walk) land(`the step out of entry ${name}`, x + STEP[walk][0], y + STEP[walk][1])
  }
  def.rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const e = def.marks[r[x]!]?.ent
      if (e?.t === 'entry') entry(e.id, x, y)
      // (The entry the engine adds beside an exit.)
      else if (e?.t === 'exit') { const [dx, dy] = STEP[e.side ?? 'down']; entry(e.id, x + dx, y + dy) }
    }
  })
  for (const [name, e] of Object.entries(def.entries ?? {})) entry(name, Math.floor(e.x), Math.floor(e.y), e.out ? e.dir : undefined)
  for (const up of Object.values(world.maps)) {
    if (up.below !== id) continue
    up.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (tileOf(up, x, y) === 'O') land(`the hole of ${up.id}`, x, y) })
  }
  return out
}

/** The tile at (gx, gy) on the world's grid, on whichever map of the atlas holds it but `not`; null where none does. */
function atlasTile(world: World, gx: number, gy: number, not?: string): TileChar | null {
  for (const [id, o] of Object.entries(world.atlas ?? {})) {
    const def = world.maps[id]
    if (id === not || !def) continue
    const x = gx - o.x
    const y = gy - o.y
    if (x >= 0 && y >= 0 && y < def.rows.length && x < def.rows[0]!.length) return tileOf(def, x, y)
  }
  return null
}

/**
 * The grid (`World.atlas`): every map on it exists, no two overlap, and every seam is honest: a rim tile a walker
 * can stand on has open ground on the map beyond it (or no map beyond it), and a pass is open on both sides, so
 * walking off an edge always lands somewhere and never into a wall.
 */
function atlasProblems(world: World): string[] {
  const out: string[] = []
  const placed = Object.entries(world.atlas ?? {}).filter(([id]) => {
    if (world.maps[id]) return true
    // (The home page's world, while its far maps are still to come.)
    if (world.lazy?.pending) return false
    out.push(`atlas: ${id} is not a map`)
    return false
  }).map(([id, o]) => ({ id, ...o, w: world.maps[id]!.rows[0]!.length, h: world.maps[id]!.rows.length }))
  for (const a of placed) if (a.far && (a.far.w !== a.w || a.far.h !== a.h)) out.push(`atlas: ${a.id} is ${a.w}×${a.h}, not ${a.far.w}×${a.far.h}`)
  for (const a of placed) for (const b of placed) {
    if (a.id < b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(`atlas: ${a.id} overlaps ${b.id}`)
  }
  for (const a of placed) {
    const def = world.maps[a.id]!
    const check = (x: number, y: number, gx: number, gy: number) => {
      const mine = tileOf(def, x, y)
      const there = atlasTile(world, gx, gy, a.id)
      if (there === null) return
      const open = (t: TileChar) => !TILE_INFO[t].solid
      if (open(mine) && !open(there)) out.push(`atlas: ${a.id} ${x},${y} is open but the map beyond it is closed at ${gx},${gy}`)
    }
    for (let x = 0; x < a.w; x++) { check(x, 0, a.x + x, a.y - 1); check(x, a.h - 1, a.x + x, a.y + a.h) }
    for (let y = 0; y < a.h; y++) { check(0, y, a.x - 1, a.y + y); check(a.w - 1, y, a.x + a.w, a.y + y) }
  }
  return out
}
