/**
 * Map derivation and tile queries. `mapInfo` resolves a MapDef once (markers
 * → entries, warps, chests, signs, gates, plates, camera rooms) and caches
 * it; `loadMap` builds the mutable MapState for the current progress.
 */
import type {
  Cond, Decal, Dir, EntDef, ExitSpot, GameState, MapDef, MapState, Rect, Spot, TapeDef, TileChar, ViewSide, Warp, World, Enemy, EnemyKind, Npc, Pickup,
} from '../types'
import { HERO_R, TOUGH } from '../types'
import { TILE_INFO, blockUp, isTileChar, isViewBlock } from '../world/tiles'
import { puzzleMarkTile } from '../world/puzzles'
import { DUSK_DUEL_COND, hourIn, wildwoodDuskMarks } from './dusk'
import { loadPuzzleTiles } from './puzzles/load'
import { spawnEnemy } from './spawn'
import { terrainAbove, terrainLevel, terrainLoad } from './terrain'
import { DIRS, LUNA_GAP, dirVec, opposite, trailPoint } from './util'

export interface MarkAt { x: number; y: number; ent: EntDef }
export interface ChestInfo { id: string; item: import('../types').ItemId; big: boolean; appear?: Cond; held?: EnemyKind; idx: number; x: number; y: number; cell: number }
/** `trap`: a gate that starts open and shuts behind the hero (`open` is then the room's `clear`). */
/** `latch`: a held gate, open while `open` holds until the latch does. */
export interface GateInfo { id: string; tiles: number[]; open: Cond; cell: number; trap?: boolean; when?: Cond; latch?: Cond }
export interface WaitingWarpGroup {
  key: string
  when: Cond
  warps: Array<Required<Omit<Warp, 'when'>> & Pick<Warp, 'when'>>
}

/** A spool or a deck on its tile (solid: the tile is `Z`), and the ground drawn under it. */
export interface PostAt { idx: number; x: number; y: number; ent: Extract<EntDef, { t: 'spool' | 'deck' }>; ground: TileChar }

export interface MapInfo {
  def: MapDef
  w: number
  h: number
  base: TileChar[]
  /** Static check: whether the map has any square/diamond view blocks (`isViewBlock`). */
  hasViewBlocks: boolean
  /** The map's joinable follower mark (Luna's fort), if any. */
  lunaHome: MarkAt | null
  /** Warps gated by a `when` condition, pre-grouped by target + condition. */
  waitingWarps: WaitingWarpGroup[]
  marks: MarkAt[]
  entries: Record<string, Spot>
  warps: Array<Required<Omit<Warp, 'when'>> & Pick<Warp, 'when'>>
  chests: Map<number, ChestInfo>
  chestList: ChestInfo[]
  signs: Map<number, Extract<EntDef, { t: 'sign' }>>
  /** Exits by tile index; `exitLines` holds a solid exit's dialog. */
  exits: Map<number, ExitSpot>
  exitLines: Map<number, string[]>
  gates: GateInfo[]
  plates: Map<number, string>
  /** Pot stands (`stand` marks): their tiles. */
  stands: number[]
  /** Spools and decks, by tile index. */
  posts: Map<number, PostAt>
  /** Letter stones: tile index → letter. */
  glyphs: Map<number, string>
  /** Levers: tile index → the flag a hit sets. */
  levers: Map<number, string>
  /** Authored push blocks ('b') and psi blocks ('B'), per camera room: [tile index, char]. */
  blocks: Map<number, Array<[number, TileChar]>>
  cw: number
  ch: number
  cols: number
  rows: number
  /** Grid cells that belong to a taller room above them (`CellDef.tall`): cell index → the room's. */
  heads: ReadonlyMap<number, number>
}

const cache = new WeakMap<MapDef, MapInfo>()

/** A map's def; undefined for an id the world has not (a dungeon whose chunk has not come). */
export function mapDef(world: World, id: string): MapDef | undefined {
  return Object.prototype.hasOwnProperty.call(world.maps, id) ? world.maps[id] : undefined
}

export function mapInfo(world: World, id: string): MapInfo {
  const def = mapDef(world, id)
  if (!def) throw new Error(`zelda: unknown map ${id}`)
  let info = cache.get(def)
  if (!info) {
    info = buildInfo(def)
    cache.set(def, info)
  }
  return info
}

function buildInfo(def: MapDef): MapInfo {
  const h = def.rows.length
  const w = def.rows[0]!.length
  const base: TileChar[] = []
  const marks: MarkAt[] = []
  for (let y = 0; y < h; y++) {
    const row = def.rows[y]!
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? '#'
      const mark = def.marks[ch]
      if (mark) {
        marks.push({ x, y, ent: mark.ent })
        base.push(mark.tile ?? defaultTile(mark.ent))
      } else {
        base.push(isTileChar(ch) ? ch : '.')
      }
    }
  }
  // Markers without an explicit tile take the path look if they sit on a path.
  for (const m of marks) {
    const idx = m.y * w + m.x
    if (base[idx] !== '.' || def.marks[def.rows[m.y]![m.x]!]!.tile) continue
    let n = 0
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ch = def.rows[m.y + dy]?.[m.x + dx]
      if (ch === ',') n++
    }
    if (n >= 2) base[idx] = ','
  }
  // S10: inject Wildwood Shore's living dusk practice marks and hide stationary Alma during dusk 0..60 (0 edits to world/wildwood.ts).
  if (def.id === 'wildwood') {
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i]!
      if (m.ent.t === 'npc' && m.ent.id === 'alma') {
        marks[i] = { ...m, ent: { ...m.ent, when: { flag: 'pw.done' }, hide: DUSK_DUEL_COND } }
      }
    }
    marks.push(...wildwoodDuskMarks())
  }
  const cw = def.cell?.w ?? w
  const chh = def.cell?.h ?? h
  const info: MapInfo = {
    def, w, h, base,
    hasViewBlocks: base.some(isViewBlock),
    lunaHome: marks.find(mk => mk.ent.t === 'npc' && mk.ent.join) ?? null,
    waitingWarps: [],
    marks,
    entries: { ...(def.entries ?? {}) },
    warps: (def.warps ?? []).map(wp => ({ w: 1, h: 1, ...wp })),
    chests: new Map(), chestList: [], signs: new Map(), exits: new Map(), exitLines: new Map(), gates: [], plates: new Map(), stands: [], posts: new Map(),
    glyphs: new Map(), levers: new Map(), blocks: new Map(),
    cw, ch: chh, cols: Math.ceil(w / cw), rows: Math.ceil(h / chh), heads: new Map(),
  }
  for (const [key, cd] of Object.entries(def.cells ?? {})) {
    const [cx, cy] = key.split(',').map(Number) as [number, number]
    for (let k = 1; k < (cd.tall ?? 1); k++) (info.heads as Map<number, number>).set((cy + k) * info.cols + cx, cy * info.cols + cx)
  }
  for (const m of marks) {
    const idx = m.y * w + m.x
    const e = m.ent
    const cell = cellIndex(info, m.x + 0.5, m.y + 0.5)
    if (e.t === 'entry') info.entries[e.id] = { x: m.x + 0.5, y: m.y + 0.5, dir: e.dir ?? 'down' }
    else if (e.t === 'warp') info.warps.push({ x: m.x, y: m.y, w: 1, h: 1, to: e.to, entry: e.entry, ...(e.when ? { when: e.when } : {}) })
    else if (e.t === 'chest') {
      const c: ChestInfo = { id: e.id, item: e.item, big: !!e.big, appear: e.appear, ...(e.held ? { held: e.held } : {}), idx, x: m.x, y: m.y, cell }
      info.chests.set(idx, c)
      info.chestList.push(c)
    } else if (e.t === 'sign') info.signs.set(idx, e)
    else if (e.t === 'plate') info.plates.set(idx, e.id)
    else if (e.t === 'glyph') info.glyphs.set(idx, e.ch)
    else if (e.t === 'lever') info.levers.set(idx, e.flag)
    else if (e.t === 'stand') info.stands.push(idx)
    else if (e.t === 'spool' || e.t === 'deck') { info.posts.set(idx, { idx, x: m.x + 0.5, y: m.y + 0.5, ent: e, ground: base[idx]! }); base[idx] = 'Z' }
    else if (e.t === 'gate') info.gates.push({ id: `${def.id}.${m.x},${m.y}`, tiles: ownRun(info, floodRun(base, w, h, idx, 'X'), cell), cell, ...(e.trap ? { open: { clear: true }, trap: true, when: e.when } : { open: e.open, ...(e.latch ? { latch: e.latch } : {}) }) })
  }
  // A trap gate is its own room's: one in the doorway beyond the rim, touching it, is another gate.
  for (const g of info.gates) if (g.trap) g.tiles = g.tiles.filter(i => cellIndex(info, (i % w) + 0.5, Math.floor(i / w) + 0.5) === g.cell)
  // A trap gate is floor as authored: open on every load, and on the chart.
  for (const g of info.gates) if (g.trap) for (const i of g.tiles) base[i] = '.'
  // Exits, and the entry beside each one (after the entry markers, which win a name clash).
  for (const m of marks) {
    const e = m.ent
    if (e.t !== 'exit') continue
    const idx = m.y * w + m.x
    const walk = !TILE_INFO[base[idx]!].solid
    info.exits.set(idx, {
      id: e.id, x: m.x + 0.5, y: m.y + 0.5, to: e.to, look: e.look ?? (walk ? 'door' : 'sign'), art: e.art, label: e.label, walk,
    })
    if (!walk && e.lines?.length) info.exitLines.set(idx, e.lines)
    const side = e.side ?? 'down'
    const v = dirVec(side)
    if (!info.entries[e.id]) info.entries[e.id] = { x: m.x + v.x + 0.5, y: m.y + v.y + 0.5, dir: walk ? side : opposite(side) }
  }
  base.forEach((t, i) => {
    if (t !== 'b' && t !== 'B') return
    const cell = cellIndex(info, (i % w) + 0.5, Math.floor(i / w) + 0.5)
    const list = info.blocks.get(cell) ?? []
    list.push([i, t])
    info.blocks.set(cell, list)
  })
  const wgroups = new Map<string, WaitingWarpGroup>()
  for (const wp of info.warps) {
    if (!wp.when) continue
    const key = `${wp.to} ${wp.entry} ${JSON.stringify(wp.when)}`
    let g = wgroups.get(key)
    if (!g) { g = { key, when: wp.when, warps: [] }; wgroups.set(key, g) }
    g.warps.push(wp)
  }
  info.waitingWarps = [...wgroups.values()]
  return info
}

/**
 * A gate's tiles out of the run it stands in: where the run goes on into a room that has a gate mark of its own (a
 * room's trap gate back to back with the next room's shutter, across one doorway), that room's tiles are its gate's.
 */
function ownRun(info: MapInfo, run: number[], cell: number): number[] {
  const roomOf = (i: number) => cellIndex(info, (i % info.w) + 0.5, Math.floor(i / info.w) + 0.5)
  const theirs = new Set(info.marks.filter(m => m.ent.t === 'gate' && run.includes(m.y * info.w + m.x)).map(m => roomOf(m.y * info.w + m.x)).filter(c => c !== cell))
  return theirs.size ? run.filter(i => !theirs.has(roomOf(i))) : run
}

function defaultTile(e: EntDef): TileChar {
  switch (e.t) {
    case 'chest': return e.appear ? '.' : '$'
    case 'sign': return 'S'
    case 'plate': return '_'
    case 'gate': return 'X'
    case 'shop': return 'n'
    case 'exit': return 'D'
    case 'glyph': return '{'
    case 'lever': return '}'
    case 'stand': return 'o'
    default: return puzzleMarkTile(e) ?? '.'
  }
}

/** 4-connected run of `ch` tiles starting at idx. */
export function floodRun(tiles: readonly TileChar[], w: number, h: number, idx: number, ch: TileChar): number[] {
  const out: number[] = []
  const seen = new Set<number>([idx])
  const stack = [idx]
  while (stack.length) {
    const i = stack.pop()!
    if (tiles[i] !== ch) continue
    out.push(i)
    const x = i % w
    const y = Math.floor(i / w)
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const j = ny * w + nx
      if (!seen.has(j)) { seen.add(j); stack.push(j) }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Camera rooms
// ---------------------------------------------------------------------------

export function cellIndex(info: MapInfo, x: number, y: number): number {
  const cx = Math.max(0, Math.min(info.cols - 1, Math.floor(x / info.cw)))
  const cy = Math.max(0, Math.min(info.rows - 1, Math.floor(y / info.ch)))
  const i = cy * info.cols + cx
  return info.heads.get(i) ?? i
}

export function cellRect(info: MapInfo, i: number): Rect {
  const cx = i % info.cols
  const cy = Math.floor(i / info.cols)
  return { x: cx * info.cw, y: cy * info.ch, w: info.cw, h: info.ch * (cellDef(info, i)?.tall ?? 1) }
}

export function cellDef(info: MapInfo, i: number) {
  return info.def.cells?.[`${i % info.cols},${Math.floor(i / info.cols)}`]
}

// ---------------------------------------------------------------------------
// Flags and conditions
// ---------------------------------------------------------------------------

export const has = (s: GameState, f: string) => s.flags[f] === true
export function setFlag(s: GameState, f: string) {
  if (!s.demo || !f.startsWith('item:')) {
    if (!s.flags[f]) { s.flags[f] = true; s.flagsVersion = (s.flagsVersion ?? 0) + 1 }
  }
}
export function clearFlag(s: GameState, f: string) {
  if (s.flags[f]) { delete s.flags[f]; s.flagsVersion = (s.flagsVersion ?? 0) + 1 }
}

/** Does it hold? Every key that is there must (`{ view: 'iso', notFlag: 'pw.done' }` asks both). */
export function condMet(s: GameState, world: World, c: Cond | undefined, cell: number): boolean {
  if (!c) return true
  if ('flag' in c && !has(s, c.flag)) return false
  if ('notFlag' in c && has(s, c.notFlag)) return false
  if ('plates' in c && !c.plates.every(p => s.map.plates.includes(p))) return false
  if ('item' in c && !has(s, `item:${c.item}`)) return false
  if ('session' in c && s.session !== c.session) return false
  if ('view' in c && s.view !== c.view) return false
  if ('eve' in c && !s.eve) return false
  if ('hour' in c && !hourIn(s.daytime, c.hour)) return false
  if ('flags' in c && !(c.flags.every(f => has(s, f)) && !(c.not ?? []).some(f => has(s, f)))) return false
  if (!('clear' in c)) return true
  // clear: the room's enemies are all dead (and it had some)
  const inCell = clearFoes(s, cell)
  return inCell.length > 0 && inCell.every(e => e.dead)
}

/** Is this living NPC mark present now (checks `ghost`, positive `when`, and negative `hide`)? */
export function npcPresent(s: GameState, world: World, e: Extract<EntDef, { t: 'npc' }>): boolean {
  if (e.ghost) return false
  if (e.when && !condMet(s, world, e.when, -1)) return false
  if (e.hide && condMet(s, world, e.hide, -1)) return false
  return true
}

/** How near a chest they stand who hold it shut, tiles. */
export const HELD = 6.5
/** Is this chest still held shut by those posted round it? */
export const chestHeld = (s: GameState, ch: ChestInfo) =>
  !!ch.held && s.map.enemies.some(e => e.kind === ch.held && !e.dead && Math.hypot(e.home.x - ch.x - 0.5, e.home.y - ch.y - 0.5) < HELD)

/** The foes a room's `clear` counts, dead or alive: all but the statues and the spike traps, which cannot fall. */
export function clearFoes(s: GameState, cell: number): Enemy[] {
  return s.map.enemies.filter(e => e.cell === cell && e.kind !== 'eye' && e.kind !== 'blade')
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export function loadMap(world: World, s: GameState, id: string): MapState {
  const info = mapInfo(world, id)
  const tiles = info.base.slice()
  const flag = (f: string) => s.flags[f] === true
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!
    if ((t === 'R' || t === '%') && flag(`bomb:${id}:${i}`)) tiles[i] = '.'
    else if ((t === 'L' || t === 'K') && flag(`door:${id}:${i}`)) tiles[i] = '.'
  }
  if (s.session) for (let i = 0; i < tiles.length; i++) if (tiles[i] === '¤') tiles[i] = '.'
  for (const g of info.gates) if (flag(`gate:${g.id}`)) for (const i of g.tiles) tiles[i] = '.'
  // Floor a flag has laid (`MapDef.stamps`), and the tapes that are taut (`MapDef.tapes`).
  for (const st of info.def.stamps ?? []) if (flag(st.flag)) for (const i of st.at) tiles[i] = st.ch
  const taut = info.def.tapes?.map(t => tapeTaut(s, t))
  const viewTapes = info.def.tapes?.filter(t => t.view)
  info.def.tapes?.forEach((t, k) => { for (const i of t.at) tiles[i] = taut![k] ? TAPE : 'O' })
  for (const c of info.chestList) if (c.appear) tiles[c.idx] = flag(`appear:${c.id}`) ? '$' : '.'
  // A warp that waits (`when`) is floor until its condition holds, read live as the map loads.
  for (const w of info.warps) if (w.when && !condMet(s, world, w.when, -1)) tiles[w.y * info.w + w.x] = '.'
  // Psi blocks moved out in the open, and blocks dropped here from the floor above.
  for (const f of Object.keys(s.flags)) {
    const p = f.split(':')
    if (p[0] === 'psi' && p[1] === id) { const from = Number(p[2]); const to = Number(p[3]); if (tiles[from] === 'B') tiles[from] = '.'; tiles[to] = 'B' }
    else if (p[0] === 'drop' && p[1] === id) tiles[Number(p[2])] = 'B'
  }
  loadPuzzleTiles(info, s, tiles)

  const enemies: Enemy[] = []
  const npcs: Npc[] = []
  const pickups: Pickup[] = []
  for (const m of info.marks) {
    const e = m.ent
    const cx = m.x + 0.5
    const cy = m.y + 0.5
    if (e.t === 'enemy') {
      if ((e.once && flag(e.once)) || (e.hide && condMet(s, world, e.hide, -1))) continue
      const foe = spawnEnemy(`${id}:${m.x},${m.y}`, e.kind, cx, cy, e.dir ?? 'down', cellIndex(info, cx, cy), e.once, e.carries)
      if (e.calm) foe.calm = true
      if (e.tough && (e.kind === 'sentry' || e.kind === 'hound')) { foe.tough = true; foe.hp = foe.maxHp = TOUGH.hp[e.kind] }
      if (e.first !== undefined) foe.first = e.first
      if (e.wakes) foe.wakes = e.wakes
      enemies.push(foe)
    } else if (e.t === 'npc') {
      // (Somebody of Side B is a ghost, never one of the people: `ghosts.ts`.)
      if (!npcPresent(s, world, e)) continue
      npcs.push(npcAt(m))
    } else if (e.t === 'item') {
      if (flag(`took:${e.id}`) || (e.item === 'sword' && s.inv.sword)) continue
      pickups.push({ id: e.id, item: e.item, x: cx, y: cy, appear: e.appear, hidden: !!e.appear, ...(e.atFall ? { atFall: true } : {}), ...(e.lines ? { lines: e.lines } : {}) })
    } else if (e.t === 'shop') {
      if (e.once && flag(`took:${e.id}`)) continue
      pickups.push({ id: e.id, item: e.item, x: cx, y: cy, shop: { price: e.price, once: !!e.once }, hidden: false })
    }
  }
  // The ground's heights (`terrain.ts`).
  const terrain = info.def.terrain ? terrainLoad(info.def) : undefined
  return {
    ...(terrain ? { terrain } : {}),
    // (Read through, so there is one truth and nothing to keep in step.)
    get view() { return s.view },
    id, w: info.w, h: info.h, tiles, version: 1,
    enemies, projectiles: [], drops: [], bombs: [], blasts: [], thrown: [], moving: [],
    npcs, pickups, exits: [...info.exits.values()].map(x => ({ ...x })), plates: [], pending: [], crystal: {},
    crystalAll: info.def.crystal ? (flag(`crystal:${info.def.crystal}`) ? 'cyan' : 'pink') : undefined,
    spell: '', spellTiles: [], onGlyph: -1, ring: info.def.keyring ?? 'shrine',
    ...(info.def.kind === 'side' ? { side: true as const } : {}),
    laid: s.flagsVersion ?? 0, ...(taut ? { taut } : {}), ...(viewTapes?.length ? { viewTapes } : {}),
  }
}

/** The floor a taut tape is. */
export const TAPE: TileChar = ','

/** Is this length of tape taut now? Evaluates `flag` and/or `view` (Side-B "Then-Bridges"), inverted by `invert`. */
export const tapeTaut = (s: GameState, t: Pick<TapeDef, 'flag' | 'view' | 'invert'>, view: ViewSide = s.view): boolean => {
  const on = (t.flag ? has(s, t.flag) : true) && (t.view ? view === t.view : true)
  return on !== !!t.invert
}

/** Somebody at their mark. */
export function npcAt(m: MarkAt): Npc {
  const e = m.ent as Extract<EntDef, { t: 'npc' }>
  const x = m.x + 0.5
  const y = m.y + 0.5
  return { id: e.id, look: e.look, x, y, dir: e.dir ?? 'down', home: { x, y }, wander: !!e.wander, t: 0, vx: 0, vy: 0 }
}

const shownDecals = new WeakMap<Decal[], { key: string; list: Decal[] }>()
/** The map's painted letters whose `when` holds. The same list until one comes or goes, so a painter may cache on it. */
export function decalsShown(world: World, s: GameState): Decal[] | undefined {
  const all = mapDef(world, s.map.id)?.decals
  if (!all?.some(d => d.when)) return all
  const on = all.filter(d => condMet(s, world, d.when, -1))
  const key = on.map(d => all.indexOf(d)).join()
  const was = shownDecals.get(all)
  if (was?.key === key) return was.list
  shownDecals.set(all, { key, list: on })
  return on
}

// ---------------------------------------------------------------------------
// Tile queries and collision
// ---------------------------------------------------------------------------

export function tileAt(m: MapState, tx: number, ty: number): TileChar {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return '#'
  return m.tiles[ty * m.w + tx]!
}

export function setTile(m: MapState, tx: number, ty: number, t: TileChar) {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return
  m.tiles[ty * m.w + tx] = t
  m.version++
}

/** Crystal state of the camera room holding tile (tx, ty). */
export function crystalAt(world: World, m: MapState, tx: number, ty: number): 'pink' | 'cyan' {
  if (m.crystalAll) return m.crystalAll
  const info = mapInfo(world, m.id)
  return m.crystal[cellIndex(info, tx + 0.5, ty + 0.5)] ?? 'pink'
}

export function raised(world: World, m: MapState, tx: number, ty: number): boolean {
  const t = tileAt(m, tx, ty)
  if (t !== 'P' && t !== 'C') return false
  if (m.pending.includes(ty * m.w + tx)) return false
  const st = crystalAt(world, m, tx, ty)
  return t === 'P' ? st === 'pink' : st === 'cyan'
}

/**
 * Who is moving: the hero, a walking enemy (also avoids pits/spikes), a flying creature, or a shot: whatever goes
 * through the air or looks along a line (projectiles, the disc, the hook, a thrown pot, a line of sight).
 */
export type MoveMode = 'hero' | 'enemy' | 'fly' | 'shot'

/**
 * Does tile (tx, ty) block this mover? A view block is solid to every creature but the hero in both views (so nothing
 * but the hero can be where one rises); to the hero and to a shot only while it is up (`blockUp`).
 */
export function solidTile(world: World, m: MapState, tx: number, ty: number, mode: MoveMode = 'hero'): boolean {
  const t = tileAt(m, tx, ty)
  if (isViewBlock(t)) return mode === 'enemy' || mode === 'fly' || blockUp(t, m.view)
  if (mode === 'fly' || mode === 'shot') return TILE_INFO[t].wall
  if (t === 'P' || t === 'C') return raised(world, m, tx, ty)
  if (mode === 'enemy' && (t === 'O' || t === 'x' || t === 'D' || t === '>')) return true
  return TILE_INFO[t].solid
}

function circleHitsTile(x: number, y: number, r: number, tx: number, ty: number): boolean {
  const cx = Math.max(tx, Math.min(x, tx + 1))
  const cy = Math.max(ty, Math.min(y, ty + 1))
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy < r * r - 1e-9
}

/** Over the ground: the terrain's heights do not block it. */
const aloft = (mode: MoveMode) => mode === 'fly' || mode === 'shot'

/**
 * On a map with terrain a tile higher than the mover's level blocks it too (`terrain.ts`): `lv` is that level, by
 * default the one it stands at there (the hero's, kept in `MapState.terrain.z`).
 */
export function circleBlocked(world: World, m: MapState, x: number, y: number, r: number, mode: MoveMode = 'hero', lv?: number): boolean {
  const z = m.terrain && !aloft(mode) ? lv ?? (mode === 'hero' ? m.terrain.z : terrainLevel(m, x, y, r)) : -1
  const x0 = Math.floor(x - r)
  const x1 = Math.floor(x + r)
  const y0 = Math.floor(y - r)
  const y1 = Math.floor(y + r)
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if ((solidTile(world, m, tx, ty, mode) || (z >= 0 && terrainAbove(m, tx, ty, z))) && circleHitsTile(x, y, r, tx, ty)) return true
    }
  }
  if (mode === 'hero') {
    for (const n of m.npcs) if ((n.x - x) ** 2 + (n.y - y) ** 2 < (r + 0.36) ** 2) return true
  }
  return false
}

/** Does a circle overlap tile (tx, ty)? */
export function circleOnTile(x: number, y: number, r: number, tx: number, ty: number): boolean {
  return circleHitsTile(x, y, r, tx, ty)
}

/**
 * Move a circle by (dx, dy) with wall sliding: each axis on its own, and a
 * blocked axis ends flush against the obstacle (bisection).
 */
export function moveCircle(
  world: World, m: MapState, x: number, y: number, r: number, dx: number, dy: number, mode: MoveMode = 'hero',
): { x: number; y: number; hitX: boolean; hitY: boolean } {
  let hitX = false
  let hitY = false
  const lv = m.terrain && !aloft(mode) ? terrainLevel(m, x, y, r) : undefined
  if (dx !== 0) {
    if (!circleBlocked(world, m, x + dx, y, r, mode, lv)) x += dx
    else {
      hitX = true
      let lo = 0
      let hi = 1
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2
        if (circleBlocked(world, m, x + dx * mid, y, r, mode, lv)) hi = mid
        else lo = mid
      }
      x += dx * lo
    }
  }
  if (dy !== 0) {
    if (!circleBlocked(world, m, x, y + dy, r, mode, lv)) y += dy
    else {
      hitY = true
      let lo = 0
      let hi = 1
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2
        if (circleBlocked(world, m, x, y + dy * mid, r, mode, lv)) hi = mid
        else lo = mid
      }
      y += dy * lo
    }
  }
  return { x, y, hitX, hitY }
}

/** Is the straight segment free of wall tiles and view blocks that are up (a shot's rules)? Sampled at 0.2 tiles. */
export function lineClear(world: World, m: MapState, x0: number, y0: number, x1: number, y1: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0)
  const n = Math.max(1, Math.ceil(d / 0.2))
  for (let i = 1; i < n; i++) {
    const t = i / n
    const tx = Math.floor(x0 + (x1 - x0) * t)
    const ty = Math.floor(y0 + (y1 - y0) * t)
    if (solidTile(world, m, tx, ty, 'shot')) return false
  }
  return true
}

/** A dark room stays dark until its `lit` flag is set (the lab's power coming back). */
export function cellIsDark(s: GameState, info: MapInfo, i: number): boolean {
  const cd = cellDef(info, i)
  return !!cd?.dark && !(cd.lit && has(s, cd.lit))
}

// ---------------------------------------------------------------------------
// The view as a rule
// ---------------------------------------------------------------------------

/** The map has square or diamond blocks: the view matters here. */
export const hasViewBlocks = (m: Pick<MapState, 'tiles'>) => m.tiles.some(isViewBlock)

function blockedViewTileOn(s: GameState, to: ViewSide, tapes?: readonly TapeDef[]): { x: number; y: number } | null {
  if (to === s.view) return null
  const m = s.map
  const vt = tapes ?? m.viewTapes
  const drops = (tx: number, ty: number) => {
    if (!vt?.length || tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return false
    const idx = ty * m.w + tx
    return vt.some(t => !!t.view && t.at.includes(idx) && tapeTaut(s, t) && !tapeTaut(s, t, to))
  }
  const hit = (x: number, y: number, r: number, checkDrops: boolean): { x: number; y: number } | null => {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (!circleHitsTile(x, y, r, tx, ty)) continue
        const t = tileAt(m, tx, ty)
        if ((blockUp(t, to) && !blockUp(t, s.view)) || (checkDrops && drops(tx, ty))) return { x: tx, y: ty }
      }
    }
    return null
  }
  const h = s.hero
  const under = hit(h.x, h.y, HERO_R, true)
  if (under) return under
  const k = s.hook
  if (!k) return null
  const end = k.to ?? k
  const n = Math.max(1, Math.ceil(Math.hypot(end.x - h.x, end.y - h.y) / 0.2))
  for (let i = 1; i <= n; i++) {
    const p = hit(h.x + ((end.x - h.x) * i) / n, h.y + ((end.y - h.y) * i) / n, HERO_R, i === n)
    if (p) return p
  }
  return null
}

/**
 * The offending tile `{ x, y }` that prevents turning to `to` (STAND CLEAR): either a `□`/`◇` block that would rise
 * under the hero or across the hook chain, or a `view`-conditional tape bridge under the hero that would become a pit.
 */
export function blockedViewTile(world: World, s: GameState, to: ViewSide): { x: number; y: number } | null {
  return blockedViewTileOn(s, to, s.map.viewTapes ?? mapDef(world, s.map.id)?.tapes?.filter(t => t.view))
}

/**
 * Would turning to `to` raise a block under the hero (or drop a view-conditional tape bridge underfoot), or cross the
 * hook's chain? Such a turn is refused (STAND CLEAR).
 */
export function risesUnderHero(s: GameState, to: ViewSide): boolean {
  return blockedViewTileOn(s, to) !== null
}

/**
 * Turn the rule to `to`: the one call every committed turn goes through. False, and nothing changes, when a block
 * would rise under the hero or a view-conditional tape bridge underfoot would vanish. The shell lets no step run
 * between the old rule and the new.
 */
export function setViewRule(s: GameState, to: ViewSide): boolean {
  if (to === s.view) return true
  if (risesUnderHero(s, to)) return false
  s.view = to
  const m = s.map
  // (Who is here and which view-tapes are taut may be a matter of which side it is: `layFloor`.)
  m.laid = -1
  let changed = false
  if (m.viewTapes?.length) {
    for (const t of m.viewTapes) {
      const taut = tapeTaut(s, t)
      for (const i of t.at) m.tiles[i] = taut ? TAPE : 'O'
    }
    changed = true
  }
  if (hasViewBlocks(m)) {
    changed = true
    lunaTurned(s)
  }
  if (changed) m.version++
  return true
}

/**
 * Luna has no collision: she walks straight for a point back along the hero's trail, which was open in the view it was
 * laid in. On a turn the trail loses what now lies in a block, and where the straight way to her next point crosses
 * one (or she stands in one) she is brought to the hero's heels, with the trail begun again there.
 */
function lunaTurned(s: GameState) {
  const L = s.luna
  if (!L) return
  const h = s.hero
  const shut = (x: number, y: number) => blockUp(tileAt(s.map, Math.floor(x), Math.floor(y)), s.view)
  L.trail = L.trail.filter(p => !shut(p.x, p.y))
  const next = trailPoint(L.trail.length ? L.trail : [h], LUNA_GAP)
  const n = Math.max(1, Math.ceil(Math.hypot(next.x - L.x, next.y - L.y) / 0.05))
  for (let i = 0; i <= n; i++) {
    if (!shut(L.x + ((next.x - L.x) * i) / n, L.y + ((next.y - L.y) * i) / n)) continue
    L.x = h.x
    L.y = h.y
    L.trail = [{ x: h.x, y: h.y }]
    return
  }
}

/** His feet are this far south of his middle, and this much of a lip still bears him (tiles). */
export const FEET = 0.32
const LIP = 0.14
/** The tile under the feet of whoever's middle is at (x, y), or a `LIP` to one side of them. */
function atFeet(m: MapState, x: number, y: number, d?: Dir): TileChar {
  const v = d ? dirVec(d) : { x: 0, y: 0 }
  return tileAt(m, Math.floor(x + v.x * LIP), Math.floor(y + FEET + v.y * LIP))
}

/** Is he over a drop? His feet decide, and all of them must be past the lip. (A wall that closes a hole on one side is no ground.) */
export const overDrop = (m: MapState, x: number, y: number): boolean =>
  atFeet(m, x, y) === 'O' && DIRS.every(d => { const t = atFeet(m, x, y, d); return t === 'O' || TILE_INFO[t].solid })

/** The drop he has something under him beside: which way it lies. */
export const lipBy = (m: MapState, x: number, y: number): Dir | undefined =>
  DIRS.find(d => atFeet(m, x, y, d) === 'O' && atFeet(m, x, y, opposite(d)) !== 'O')

/** The hero stands in something solid: step to the nearest free spot within three tiles; true if moved. */
export function stepClear(world: World, s: GameState): boolean {
  const h = s.hero
  if (!circleBlocked(world, s.map, h.x, h.y, HERO_R)) return false
  for (let r = 1; r <= 3; r++) {
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const x = Math.floor(h.x) + dx * r + 0.5
      const y = Math.floor(h.y) + dy * r + 0.5
      // (Never onto a pit, a door or a warp: stepping aside must not carry the hero off the map.)
      const tx = Math.floor(x)
      const ty = Math.floor(y)
      const info = mapInfo(world, s.map.id)
      const leads = info.exits.has(ty * info.w + tx) || info.warps.some(w => tx >= w.x && tx < w.x + w.w && ty >= w.y && ty < w.y + w.h)
      if (!circleBlocked(world, s.map, x, y, HERO_R) && tileAt(s.map, tx, ty) !== 'O' && !leads) { h.x = x; h.y = y; h.safe = { x, y }; return true }
    }
  }
  return false
}

// ---------------------------------------------------------------------------
// Keys: each dungeon keeps its own (see MapDef.keyring)
// ---------------------------------------------------------------------------

export function keyCount(s: GameState, ring = s.map.ring): number {
  return ring === 'shrine' ? s.inv.keys : s.inv.keyrings[ring] ?? 0
}

export function addKeys(s: GameState, n: number, ring = s.map.ring) {
  if (ring === 'shrine') s.inv.keys += n
  else s.inv.keyrings = { ...s.inv.keyrings, [ring]: Math.max(0, (s.inv.keyrings[ring] ?? 0) + n) }
}

export function hasBigKey(s: GameState, ring = s.map.ring): boolean {
  return ring === 'shrine' ? s.inv.bigKey : has(s, `bigkey:${ring}`)
}

/**
 * The shell's word on whether the visitor has family access. Opens the velvet rope
 * on the map they stand in (other maps read it when they load), or closes it
 * again, unless the hero is standing on a rope tile: that one stays open until
 * the map next loads.
 */
export function setSession(world: World, s: GameState, on: boolean) {
  if (s.session === on) return
  s.session = on
  const info = mapInfo(world, s.map.id)
  const m = s.map
  let changed = false
  for (let i = 0; i < info.base.length; i++) {
    if (info.base[i] !== '¤') continue
    if (!on && i === Math.floor(s.hero.y) * m.w + Math.floor(s.hero.x)) continue
    const want = on ? '.' : '¤'
    if (m.tiles[i] !== want) { m.tiles[i] = want; changed = true }
  }
  if (changed) m.version++
}
