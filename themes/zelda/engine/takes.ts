/**
 * The takes (docs/games/neon-shrine.md, "The takes"): the cassette has been recording since he picked up the blade. The
 * last eleven seconds of the hero are always on it (`GameState.rec`, never saved). When something happens to him for the
 * first time (`TAKES`, by the flags the game sets anyway) they are kept, and on Side B he stands in that place again as he
 * was, over and over: himself, with nobody else in the picture. Nothing in the game says so.
 *
 * A take is a string in the save (`Inventory.takes`), about 140 letters: where, then a key each quarter second. A save from
 * before the takes has the flags and no strings. It is never given a take it does not have: where the flag says he stood he
 * is seen quite still, as in a photograph (`still`).
 *
 * They are ghosts like all others on that side (`ghostsOn`, `reelAt` in `ghosts.ts`), and like all of them he never looks
 * at the hero.
 */
import type { Dir, GameState, Ghost, GhostKey, GhostTrack, ItemId, MapDef, Recorder, TakePose, World } from '../types'
import { HERO_SPEED, roomed } from '../types'
import { BIG, falling, type Ctx } from './combat'
import { reelAt, walkAt } from './ghosts'
import { cellIndex, condMet, has, mapInfo } from './map'

/** A take's keys at most, and the seconds between two: eleven seconds. */
const KEYS = 44
const EVERY = 0.25
/** It runs on for so long after the moment itself, s; one of fewer keys than this is not worth keeping; the dark between two rounds, s. */
const AFTER = 2.5
/** He holds a thing up for as long as its words are read; the tape has this much of the reading, s. */
const LIFT = 1.25
const LEAST = 10
const DARK = 2
/** The tape is turned over, or he has come in at the door: so long before anybody is there, s. */
const LEAD = 0.5
/** He comes up out of the dark, and goes back into it, in so many seconds. */
const FADE = 0.4
/** Further than this in one step and it was no step, tiles: he has been put somewhere else. */
const JUMP = 3

/** One of the moments worth keeping. */
interface TakeDef {
  id: string
  /** It has happened when this is set (null: when he has died). */
  flag: string | null
  /** Where a save without the take has him, and what he holds up there. None: then he is not seen at all. */
  still?: { map: string; x: number; y: number; pose: TakePose; item?: ItemId }
}

/** In the order they give way to each other: there is one of him in a room. The ids are the save's. */
export const TAKES: readonly TakeDef[] = [
  { id: 'blade', flag: 'item:sword', still: { map: 'overworld', x: 46.5, y: 30.5, pose: 'get', item: 'sword' } },
  { id: 'bombs', flag: 'item:bombBag', still: { map: 'overworld', x: 45.5, y: 5.5, pose: 'get', item: 'bombBag' } },
  { id: 'king', flag: 'boss', still: { map: 'shrine', x: 23.5, y: 8.5, pose: 'idle' } },
  { id: 'luna', flag: 'luna.fed', still: { map: 'wildwood', x: 37.5, y: 32.5, pose: 'use' } },
  { id: 'hook', flag: 'item:hook', still: { map: 'lab1', x: 40.5, y: 7.5, pose: 'get', item: 'hook' } },
  { id: 'arc', flag: 'item:arc', still: { map: 'deep1', x: 23.5, y: 30.5, pose: 'get', item: 'arc' } },
  { id: 'gate', flag: 'gateShut', still: { map: 'deep2', x: 23.5, y: 8.5, pose: 'idle' } },
  { id: 'ahead', flag: 'chest:cave.sideb', still: { map: 'cave', x: 10.5, y: 2.5, pose: 'use' } },
  { id: 'pencil', flag: 'item:pencil', still: { map: 'paperwood', x: 77.5, y: 12.5, pose: 'get', item: 'pencil' } },
  { id: 'bert', flag: 'under.bert', still: { map: 'understory', x: 23.5, y: 7.5, pose: 'idle' } },
  { id: 'fall', flag: null },
]

// ---------------------------------------------------------------------------
// The string
// ---------------------------------------------------------------------------

// The places in these three lists are what a save holds: add at the end of a list if ever, and never move one.
const POSES: readonly TakePose[] = ['idle', 'walk', 'swing', 'back', 'lunge', 'spin', 'charge', 'carry', 'push', 'use', 'hurt', 'get', 'fall', 'dead', 'roll', 'air']
const WAYS: readonly Dir[] = ['down', 'up', 'left', 'right']
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
/**
 * `<map>|<x>.<y>.<keys>`, and `|<item>` where he lifts one: x and y of the first key in eighths of a tile, then three
 * letters a key: the step to it, east and south, and the way he looks with what he does.
 */
const TAKE = new RegExp(`^([\\w-]{1,24})\\|([0-9a-z]{1,3})\\.([0-9a-z]{1,3})\\.((?:[\\w-]{3}){1,${KEYS}})(?:\\|(\\w{1,16}))?$`)

type Key = Recorder['keys'][number]

function pack({ map, keys, item }: Recorder): string {
  let x = Math.max(0, Math.round(keys[0]!.x * 8))
  let y = Math.max(0, Math.round(keys[0]!.y * 8))
  let out = `${map}|${x.toString(36)}.${y.toString(36)}.`
  // (What does not go into one step is carried on into the next.)
  const step = (d: number) => Math.max(-31, Math.min(31, d))
  for (const k of keys) {
    const dx = step(Math.round(k.x * 8) - x)
    const dy = step(Math.round(k.y * 8) - y)
    x += dx
    y += dy
    out += LETTERS[dx + 32]! + LETTERS[dy + 32]! + LETTERS[WAYS.indexOf(k.dir) * 16 + POSES.indexOf(k.pose)]!
  }
  return item && keys.some(k => k.pose === 'get') ? `${out}|${item}` : out
}

/** One as it is played: its seconds (0: a photograph), and what he lifts in it. */
interface Take { map: string; track: GhostTrack; len: number; item?: string }

/** What a string holds; null for one that is no take. */
function unpack(id: string, raw: string): Take | null {
  const m = TAKE.exec(raw)
  if (!m) return null
  let x = parseInt(m[2]!, 36)
  let y = parseInt(m[3]!, 36)
  const keys: GhostKey[] = []
  for (let i = 0; i < m[4]!.length; i += 3) {
    const [dx, dy, how] = [0, 1, 2].map(j => LETTERS.indexOf(m[4]![i + j]!)) as [number, number, number]
    x += dx - 32
    y += dy - 32
    keys.push({ t: (i / 3) * EVERY, x: x / 8, y: y / 8, dir: WAYS[how >> 4]!, pose: POSES[how & 15]! })
  }
  return { map: m[1]!, track: { id: `take.${id}`, look: 'hero', keys }, len: keys.length * EVERY, item: m[5] }
}

/** Those read once (a handful in a save). */
const read = new Map<string, Take | null>()
function takeOf(id: string, raw: string): Take | null {
  const key = `${id}:${raw}`
  let t = read.get(key)
  if (t === undefined) {
    if (read.size > 40) read.clear()
    read.set(key, t = unpack(id, raw))
  }
  return t
}

/** The takes a save has, with everything that is none of ours left out: an id nobody knows, a string that is no take. */
export function cleanTakes(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, string> = {}
  for (const { id } of TAKES) {
    const v = Object.prototype.hasOwnProperty.call(raw, id) ? (raw as Record<string, unknown>)[id] : undefined
    if (typeof v === 'string' && v.length <= 180 && TAKE.test(v)) out[id] = v
  }
  return Object.keys(out).length ? out : undefined
}

/**
 * What a new game is given of the one that ends (`Inventory.under`): a tape that is recorded over is never quite clean.
 * What he did in this one, and beneath it what he did in those before and not again.
 */
export function handOn(s: GameState): Record<string, string> | undefined {
  return cleanTakes({ ...s.inv.under, ...s.inv.takes })
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

/** What he does for as long as it lasts, by what is to be seen of it when a quarter second holds two. */
const LOUD: readonly TakePose[] = ['idle', 'walk', 'push', 'carry', 'charge', 'air', 'roll', 'spin', 'fall', 'get', 'dead']
const CHAIN: readonly TakePose[] = ['swing', 'back', 'lunge']

/** What he does now that lasts. */
function doing(s: GameState): TakePose {
  const h = s.hero
  switch (h.act) {
    case 'spin': case 'push': case 'get': case 'fall': case 'dead': case 'roll': case 'air': case 'walk': return h.act
    case 'carry': case 'lift': return 'carry'
    case 'idle': return h.charge > 0.12 && s.inv.sword && !h.carry ? 'charge' : 'idle'
    default: return 'idle'
  }
}

/** What he has just done that is over in a blink (a blow, a throw, being hit), or null. `was`: his blow and his act a step ago. */
function moment(s: GameState, was: Recorder): TakePose | null {
  const h = s.hero
  if (h.swing && h.swing !== was.swing) return h.swing.cleave || h.swing.riposte ? 'lunge' : CHAIN[h.swing.n]!
  if (h.act === was.act) return null
  return h.act === 'hurt' ? 'hurt' : h.act === 'use' || h.act === 'throw' || h.act === 'hook' ? 'use' : null
}

function newRecorder(s: GameState): Recorder {
  return {
    keys: [], t: 0, soon: [], lift: 0, map: s.map.id, cell: s.zoneIndex, x: s.hero.x, y: s.hero.y, act: s.hero.act, swing: null,
    flags: s.flagsVersion ?? 0, had: TAKES.filter(d => d.flag && has(s, d.flag)).map(d => d.id), due: [], shown: null, wait: null,
  }
}

function keep(s: GameState, id: string) {
  const r = s.rec!
  r.due = r.due.filter(d => d.id !== id)
  if (s.inv.takes?.[id] || r.keys.length < LEAST) return
  s.inv.takes = { ...s.inv.takes, [id]: pack(r) }
  // (On Side B he is not to rise up beside himself on the spot: the next time he comes, or turns the tape.)
  r.wait = id
}

/** The tape is cut: he is somewhere else, or somebody again. What was to be kept is kept as far as it goes. */
function cut({ s, w }: Ctx) {
  const r = s.rec!
  // (Not in a side view: nobody is seen there on Side B, and it is his next fall that counts.)
  if (r.keys.at(-1)?.pose === 'dead' && mapInfo(w, r.map).def.kind !== 'side') keep(s, 'fall')
  for (const d of [...r.due]) keep(s, d.id)
  r.keys = []
  r.t = 0
  r.soon = []
  r.wait = null
}

/** The last thing in a step: the tape runs. (Not while somebody talks, a room slides or a door shuts: he is not to be seen reading.) */
export function stepTakes(c: Ctx, dt: number) {
  const s = c.s
  const lifts = s.mode === 'dialog' && !!s.get
  if (s.demo || (s.mode !== 'play' && s.mode !== 'get' && s.mode !== 'dying' && !lifts)) return
  const h = s.hero
  const r = s.rec ??= newRecorder(s)
  r.lift = lifts ? r.lift + dt : 0
  if (r.lift > LIFT) return
  // What has happened to him for the first time, whoever set the flag.
  if (r.flags !== (s.flagsVersion ?? 0)) {
    r.flags = s.flagsVersion ?? 0
    for (const d of TAKES) if (d.flag && has(s, d.flag) && !r.had.includes(d.id)) {
      r.had.push(d.id)
      r.due.push({ id: d.id, t: AFTER })
    }
  }
  if (r.map !== s.map.id || r.cell !== s.zoneIndex || (r.act === 'dead' && h.act !== 'dead') || Math.hypot(h.x - r.x, h.y - r.y) > JUMP) cut(c)
  r.map = s.map.id
  r.cell = s.zoneIndex
  const did = moment(s, r)
  if (did && r.soon.length < 3) r.soon.push({ pose: did, dir: h.swing?.dir ?? h.dir })
  if (s.get) r.item = s.get.item
  r.x = h.x
  r.y = h.y
  r.act = h.act
  r.swing = h.swing
  r.t -= dt
  if (r.t <= 0) {
    // A key: where he is, and what he does until the next one. (The oldest is used again.)
    r.t = Math.max(0, r.t + EVERY)
    const k = r.keys.length < KEYS ? {} as Key : r.keys.shift()!
    const first = r.soon.shift()
    k.x = h.x
    k.y = h.y
    k.pose = first?.pose ?? 'idle'
    k.dir = first?.dir ?? h.dir
    k.told = !!first
    r.keys.push(k)
  }
  const k = r.keys.at(-1)!
  if (!k.told) {
    const first = r.soon.shift()
    const now = first?.pose ?? doing(s)
    if (first || LOUD.indexOf(now) >= LOUD.indexOf(k.pose)) { k.pose = now; k.dir = first?.dir ?? h.dir }
    k.told = !!first
  }
  // (What he does when a boss has fallen begins when it is down: until then he stands and looks.)
  if (!falling(s)) for (const d of [...r.due]) if ((d.t -= dt) <= 0) keep(s, d.id)
  stepShown(c, dt)
}

// ---------------------------------------------------------------------------
// Showing
// ---------------------------------------------------------------------------

const stillOf = (d: TakeDef): Take | null => d.still
  ? { map: d.still.map, len: 0, item: d.still.item, track: { id: `take.${d.id}`, look: 'hero', keys: [{ t: 0, x: d.still.x, y: d.still.y, dir: d.still.pose === 'get' ? 'down' : 'up', pose: d.still.pose }] } }
  : null
const STILL: Readonly<Record<string, Take | null>> = Object.fromEntries(TAKES.map(d => [d.id, stillOf(d)]))

/** Has he not done it yet in this game, somebody did in the last (`Inventory.under`): that take, or nothing. */
function under(s: GameState, d: TakeDef): Take | null {
  const raw = s.inv.under?.[d.id]
  return raw && !s.inv.takes?.[d.id] && !(d.flag && has(s, d.flag)) ? takeOf(d.id, raw) : null
}

/** What this save has of a moment: its take, the photograph, or nothing. */
function kept(s: GameState, d: TakeDef): Take | null {
  const raw = s.inv.takes?.[d.id]
  return (raw && takeOf(d.id, raw)) || (d.flag && has(s, d.flag) && !s.rec?.due.some(o => o.id === d.id) ? STILL[d.id]! : null)
}

/** Out of doors he is seen from where the picture reaches him, and so much further, tiles. */
const EDGE = 2

/** Whom of himself he could see from where he stands, on Side B: one in a room, and none where somebody else's past is shown, a master of the place lives, or he is still to go ahead of himself. */
function inReach(world: World, s: GameState): TakeDef | null {
  if (s.view !== 'iso' || s.map.side || s.map.reel) return null
  const h = s.hero
  const info = mapInfo(world, s.map.id)
  const wound = walkAt(info.def, h.x, h.y)
  const { ahead } = info.def
  if ((wound && condMet(s, world, wound.when, -1)) || roomOf(world, s) || (ahead && condMet(s, world, ahead.when, -1))) return null
  const rooms = roomed(info.def.kind)
  const wide = (s.sight?.x ?? 28) / 2 + EDGE
  const high = (s.sight?.y ?? 18) / 2 + EDGE
  const near = (x: number, y: number) => (rooms ? cellIndex(info, x, y) === s.zoneIndex : info.def.kind === 'interior' || (Math.abs(x - h.x) < wide && Math.abs(y - h.y) < high))
  const here = (t: Take | null) => t?.map === s.map.id && t.track.keys.some(k => near(k.x, k.y))
  // (Of this game before one of the last.)
  const def = TAKES.find(d => here(kept(s, d))) ?? (s.inv.under && TAKES.find(d => here(under(s, d))))
  return def && !s.map.enemies.some(e => BIG.has(e.kind) && !e.dead && near(e.x, e.y)) ? def : null
}

/** The clock of the one who is seen: from the start whenever the tape is turned over or he comes to the place, so that the first thing he sees is himself, coming. */
function stepShown(c: Ctx, dt: number) {
  const s = c.s
  const r = s.rec!
  const id = roomOf(c.w, s) ? '*' : inReach(c.w, s)?.id
  if (r.wait && r.wait !== id) r.wait = null
  r.shown = !id || id === r.wait ? null : r.shown?.id === id ? { id, t: r.shown.t + dt } : { id, t: -LEAD }
}

/** `take` as it is `t` seconds after it began; null in the dark before it and between two rounds. */
function frameOf(take: Take, t: number): Ghost | null {
  const { keys } = take.track
  const photo = take.len === 0
  const at = photo ? 0 : t % (take.len + DARK)
  if (t < 0 || (!photo && at >= take.len)) return null
  const g = reelAt(take.track, at, take.len + DARK)
  const pose = g.pose as TakePose
  // How far he is through what he is doing: a blow is over in one key, a roll or a fall lasts for as many as say so.
  let a = Math.min(keys.length - 1, Math.floor(at / EVERY))
  let b = a
  const to = keys[a + 1]
  const pace = to ? Math.hypot(to.x - keys[a]!.x, to.y - keys[a]!.y) / EVERY : 0
  if (!CHAIN.includes(pose)) {
    while (a > 0 && keys[a - 1]!.pose === pose) a--
    while (b < keys.length - 1 && keys[b + 1]!.pose === pose) b++
  }
  return {
    ...g,
    take: {
      pose, pace, t: at, p: Math.min(0.999, (at - a * EVERY) / ((b - a + 1) * EVERY)), still: photo,
      show: photo ? Math.min(1, t / FADE) : Math.max(0, Math.min(1, at / FADE, (take.len - at) / FADE)),
      ...(take.item ? { holds: take.item } : {}),
    },
  }
}

/** The room where all of them are seen at once, if he is in it and it is open (`MapDef.takes`). */
function roomOf(world: World, s: GameState): NonNullable<MapDef['takes']> | null {
  if (s.view !== 'iso') return null
  const info = mapInfo(world, s.map.id)
  const m = info.def.takes
  return m && s.zoneIndex === cellIndex(info, m.floor.x, m.floor.y) && condMet(s, world, m.when, -1) ? m : null
}

/** `v` kept between `lo` and `hi` by turning round at either; and whether he is on his way back. */
function fold(v: number, lo: number, hi: number): [number, boolean] {
  const n = hi - lo
  const q = (((v - lo) % (2 * n)) + 2 * n) % (2 * n)
  return q <= n ? [lo + q, false] : [hi - (q - n), true]
}
const BACK: Readonly<Record<Dir, Dir>> = { up: 'down', down: 'up', left: 'right', right: 'left' }
/** So long after one another they come up, s. */
const NEXT = 0.3

/** So far in front of him the one ahead goes, tiles; and when he is this near the end himself there is nobody there. */
const STEPS = 3
const NEAR = 1.6

/**
 * Him who goes ahead (`MapDef.ahead`): what lies on a tape a turn further in is heard through it, faintly, before it
 * comes. He is wound by the hero's own steps: he goes when the hero goes, stands when he stands, and goes backwards, his
 * face still to the way, when the hero turns round. At the end he does what is to be done there.
 */
function aheadOn(world: World, s: GameState): Ghost | null {
  const a = mapInfo(world, s.map.id).def.ahead
  if (!a || !condMet(s, world, a.when, -1)) return null
  const h = s.hero
  const { way } = a
  // How far along it he is, by the nearest place on it; and how long it is.
  let gone = 0
  let all = 0
  let off = Infinity
  way.slice(1).forEach((b, i) => {
    const p = way[i]!
    const len = Math.hypot(b.x - p.x, b.y - p.y)
    const k = Math.max(0, Math.min(1, ((h.x - p.x) * (b.x - p.x) + (h.y - p.y) * (b.y - p.y)) / (len * len)))
    const d = Math.hypot(p.x + (b.x - p.x) * k - h.x, p.y + (b.y - p.y) * k - h.y)
    if (d < off) { off = d; gone = all + k * len }
    all += len
  })
  const left = all - gone
  if (left < NEAR) return null
  let to = Math.min(all, gone + STEPS)
  const there = to >= all
  let i = 1
  for (; i < way.length - 1; i++) {
    const len = Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.y - way[i - 1]!.y)
    if (to <= len) break
    to -= len
  }
  const [p, b] = [way[i - 1]!, way[i]!]
  const len = Math.hypot(b.x - p.x, b.y - p.y)
  const k = Math.min(1, to / len)
  const [dx, dy] = [b.x - p.x, b.y - p.y]
  const pace = Math.hypot(h.vx, h.vy)
  return {
    id: 'take.next', look: 'hero', x: p.x + dx * k, y: p.y + dy * k,
    dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up',
    // (His legs go by the ground he covers, as far as the hero's own would take him in a second.)
    take: { pose: there ? 'use' : pace > 0.5 ? 'walk' : 'idle', p: 0, t: gone / HERO_SPEED, pace, show: Math.min(1, (left - NEAR) / 0.4), still: true, ahead: true },
  }
}

/** Every one he sees of himself now. */
export function takesOn(world: World, s: GameState): Ghost[] {
  const next = aheadOn(world, s)
  if (next) return [next]
  const shown = s.rec?.shown
  if (!shown || s.view !== 'iso') return []
  if (shown.id !== '*') {
    const d = TAKES.find(o => o.id === shown.id)
    const own = d && kept(s, d)
    const take = own ?? (d && under(s, d))
    const g = take && take.map === s.map.id ? frameOf(take, shown.t) : null
    if (g && !own) g.take!.under = true
    return g ? [g] : []
  }
  const room = roomOf(world, s)
  if (!room) return []
  const { x, y, w, h } = room.floor
  const out: Ghost[] = []
  TAKES.forEach((d, i) => {
    const take = kept(s, d)
    const mark = room.at[i % room.at.length]!
    const t = shown.t - i * NEXT
    const g = take && frameOf(take, t)
    if (!g) return
    // From his own mark in this room, the way he went there; at a wall he turns.
    const from = take!.track.keys[0]!
    const [gx, turnX] = fold(mark.x + g.x - from.x, x, x + w)
    const [gy, turnY] = fold(mark.y + g.y - from.y, y, y + h)
    const side = g.dir === 'left' || g.dir === 'right'
    out.push({ ...g, x: gx, y: gy, dir: (side ? turnX : turnY) ? BACK[g.dir] : g.dir })
  })
  return out
}
