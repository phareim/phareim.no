/**
 * Tegneboka, the library's fourth station (draw.phareim.no): a painter's easel
 * with a big sketchbook whose pages draw themselves. An enchanted brush runs a
 * glowing line over the page, colour floods in behind it, and then the picture
 * wakes: a fish swims off the paper, the lamp's cord is pulled and it is night
 * over a small house, a flower grows out over the top of the book. The page
 * turns and it begins again.
 *
 * One painter, two sizes. The classic view paints a page of 26 × 20 px on the
 * easel drawn here; the isometric view stands `libEasel` and `libPaints`
 * (`iso/libraryProps.ts`) and has the same page painted at its own density,
 * 48 × 36 px, on the easel's front (`Item.fine`). The pictures are strokes in
 * the page's own units (48 × 36), rasterized once for each size; what moves is
 * worked out from the clock alone, so nothing is kept from frame to frame.
 */
import type { ExitSpot } from '../types'
import type { Emit } from './exits'
import { makeCanvas } from './sheet'
import type { Light } from './tiles'
import type { Item } from './wild'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement

/** Height (classic px above tile bottom) used by `drawExitLabels`. */
export const EASEL_H = 50

/** The page in its own units: what the strokes below count in, and its size in px in the isometric view. */
const PAGE_W = 48
const PAGE_H = 36

/** Where a view puts the page and the cord, in that view's px from the easel's foot (y down). */
interface Sheet { left: number; top: number; w: number; h: number; /** The lamp's cord: where it hangs from, and how long. */ cx: number; cy: number; cl: number; /** The bulb's lower edge under the shade. */ bx: number; by: number; bw: number }
const CLASSIC: Sheet = { left: -13, top: -39, w: 26, h: 20, cx: 17, cy: -46, cl: 11, bx: 7, by: -44, bw: 7 }
/** (Matched by `libEasel`: the book's front lies `FINE_Y` px south of the easel's middle.) */
const FINE: Sheet = { left: -24, top: -57, w: PAGE_W, h: PAGE_H, cx: 30, cy: -61, cl: 19, bx: 12, by: -60, bw: 11 }
const FINE_Y = 3

const INK = '#4a2a9e'
const PAPER = '#ead6ac'
const PAPER_LIT = '#f8e8c4'
const PAPER_DIM = '#cdb488'

function r(g: G, c: string, x: number, y: number, w = 1, h = 1) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c) }
/** A px's own number, 0..1, always the same. */
const grain = (x: number, y: number) => { const n = Math.sin(x * 12.99 + y * 78.23) * 43758.55; return n - Math.floor(n) }

// ---------------------------------------------------------------------------
// The pictures: strokes, and the colour inside them
// ---------------------------------------------------------------------------

/** One stroke of the brush: points (u, v, u, v …) a smooth line runs through, and its ink. */
interface Stroke { p: readonly number[]; c?: string }
/** What a view keeps of a drawing: its line px in the order they are drawn, its colour px, and the whole of it on a canvas. */
interface Part { line: Array<[number, number, string]>; fill: Array<[number, number, string]>; done: Canvas }
/** Colour at a point of the page (its units), `inside`: enclosed by the drawing's own lines. */
type Paint = (u: number, v: number, inside: boolean, x: number, y: number) => string | null

function trace(strokes: readonly Stroke[], k: number, kv: number): Array<[number, number, string]> {
  const out: Array<[number, number, string]> = []
  for (const { p, c } of strokes) {
    const n = p.length / 2
    const at = (i: number, o: number) => p[clamp(i, 0, n - 1) * 2 + o]!
    const run: Array<[number, number, string]> = []
    for (let i = 0; i < n - 1; i++) for (let s = 0; s <= 24; s++) {
      const t = s / 24
      // Catmull-Rom: through every point, with no corner in it.
      const q = (o: number) => {
        const a = at(i - 1, o), b = at(i, o), d = at(i + 1, o), e = at(i + 2, o)
        return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))
      }
      const x = Math.floor(q(0) * k), y = Math.floor(q(1) * kv)
      const last = run[run.length - 1]
      if (last && last[0] === x && last[1] === y) continue
      // (A corner px between two that already touch goes: a line is one px wide.)
      const prev = run[run.length - 2]
      if (prev && Math.abs(prev[0] - x) <= 1 && Math.abs(prev[1] - y) <= 1) run.pop()
      run.push([x, y, c ?? INK])
    }
    out.push(...run)
  }
  return out
}

function part(sheet: Sheet, strokes: readonly Stroke[], paint: Paint, recolour?: (c: string) => string): Part {
  const { w, h } = sheet
  const k = w / PAGE_W, kv = h / PAGE_H
  const line = trace(strokes, k, kv)
  // What the outside reaches without crossing a line is outside.
  const seen = new Uint8Array((w + 2) * (h + 2))
  for (const [x, y] of line) if (x >= 0 && y >= 0 && x < w && y < h) seen[(y + 1) * (w + 2) + x + 1] = 2
  const queue = [0]
  seen[0] = 1
  while (queue.length) {
    const i = queue.pop()!
    const x = i % (w + 2), y = Math.floor(i / (w + 2))
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (a < 0 || b < 0 || a > w + 1 || b > h + 1 || seen[b * (w + 2) + a]) continue
      seen[b * (w + 2) + a] = 1
      queue.push(b * (w + 2) + a)
    }
  }
  const done = makeCanvas(w, h)
  const g = done.getContext('2d')!
  const fill: Array<[number, number, string]> = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = paint((x + 0.5) / k, (y + 0.5) / kv, seen[(y + 1) * (w + 2) + x + 1] !== 1, x, y)
    if (c) { fill.push([x, y, c]); r(g, c, x, y) }
  }
  for (const [x, y, c] of line) r(g, recolour ? recolour(c) : c, x, y)
  return { line, fill, done }
}

const FISH: readonly Stroke[] = [
  // Body and tail in one go, from the tail's root over the back, round the nose and home.
  { p: [33, 17, 28, 11.5, 20, 9.5, 12.5, 12.5, 8, 18.5, 12.5, 25, 20, 28, 28, 25.5, 33, 20.5, 38, 26, 42.5, 29.5, 41, 24, 39.5, 18.8, 41, 13.5, 42.5, 8, 38, 11.5, 33, 17] },
  { p: [17, 10, 20, 4.5, 26, 5, 29, 12] },
  { p: [17, 11, 19.5, 18.5, 17, 26.5] },
  { p: [22, 19.5, 28, 20, 24, 24, 22, 19.5] },
]
/** A pond's wash round the fish: a blot of water with a wet edge. */
const pond: Paint = (u, v) => {
  const d = Math.hypot((u - 24) / 21.5, (v - 19) / 15) + 0.09 * Math.sin(u * 0.75 + v * 0.4) + 0.05 * Math.sin(v * 1.3 - u * 0.3)
  if (d > 1) return null
  if (d > 0.9) return '#3fb0d8'
  return Math.sin(v * 1.05 + Math.sin(u * 0.45) * 1.4) > 0.86 ? '#c4f6ff' : v > 24 ? '#58c4e4' : '#84dcf0'
}
const fishy: Paint = (u, v, inside) => {
  if (!inside) return null
  if (Math.hypot(u - 13.2, v - 17) < 1.5) return u < 13.2 && v < 17 ? '#ffffff' : '#1a0a3e'
  if (u > 34 || v < 9.5) return (Math.floor(v * 0.9) & 1) ? '#ff2fa0' : '#ff6fc4'
  if (u > 21.5 && u < 28 && v > 19 && v < 24.5) return '#ff5fb0'
  if (Math.hypot(u - 14, v - 21.5) < 1.7) return '#ff7ea8'
  if (u < 18.3) return v < 14 ? '#ffb13f' : v < 22 ? '#ffd23f' : '#ffe98a'
  // Two pale bands, like a clownfish's.
  if (Math.abs(u - 21 + (v - 19) * (v - 19) * 0.03) < 1.4 || Math.abs(u - 30.5) < 1.2) return '#fff8ea'
  return v < 14 ? '#ff5a3c' : v < 22 ? '#ff8a3d' : '#ffb13f'
}

const HILLS = (u: number) => 28.5 - 3.2 * Math.sin((u + 4) * 0.13) + 1.2 * Math.sin(u * 0.31)
const HOUSE = { x: 12, y: 24.8 }
/** The house's ink: at night it stays dark, where the rest of the line shines. */
const EAVES = '#4a2a9f'
/** A star's four points, drawn as a cross. */
const STARS = [[8, 7, 2], [18, 12, 1], [21, 4, 2], [42, 23, 1], [5, 16, 1], [44, 5, 1]] as const
const NIGHT: readonly Stroke[] = [
  { p: Array.from({ length: 13 }, (_, i) => [i * 4, HILLS(i * 4)]).flat() },
  { p: [8, 28, 8, 22, 8, 22], c: EAVES }, { p: [5.6, 22.5, 5.6, 22.5, 12, 16, 12, 16, 18.4, 22.5, 18.4, 22.5], c: EAVES }, { p: [16, 22, 16, 27.5, 16, 27.5], c: EAVES },
  // The moon in one line: out round its back, and home along the inside.
  { p: [35.5, 4.5, 40, 8, 41, 13.5, 38, 19.5, 32, 22, 26, 20, 31, 18.5, 34.5, 14, 35.5, 9, 35.5, 4.5] },
  ...STARS.flatMap(([x, y, s]): Stroke[] => [{ p: [x, y - s, x, y + s] }, { p: [x - s, y, x + s, y] }]),
]
const nightly: Paint = (u, v, _in, x, y) => {
  if (Math.abs(u - HOUSE.x) < 1.9 && Math.abs(v - HOUSE.y) < 1.9) return '#ffe28a'
  if (u > 8 && u < 16.4 && v > 22 && v < 29) return '#8a4ab8'
  if (v > 16 && v < 22.6 && Math.abs(u - 12) < (v - 15.6) * 0.98) return '#ff5f8a'
  if (v > HILLS(u) + 4) return '#1c1450'
  if (v > HILLS(u)) return '#2c2272'
  const m = Math.hypot(u - 30.8, v - 12.6), bite = Math.hypot(u - 26.6, v - 10.2)
  if (m < 10.4 && bite > 9) {
    // A sleeping face: one closed eye, a round cheek.
    if (Math.abs(v - 11.5) < 0.6 && Math.abs(u - 37.6) < 1.6) return '#a8641c'
    if (Math.hypot(u - 36.7, v - 14.6) < 1.1) return '#ff9ab8'
    return m > 9 ? '#ffd23f' : '#fff1b0'
  }
  // The night sky, lighter toward the hills and round the moon, in dithered steps.
  const l = v / 30 + (m < 13 && bite > 7 ? 0.45 : 0) + ((x + y) & 1 ? 0.12 : -0.12)
  return l > 0.98 ? '#5a48c0' : l > 0.62 ? '#3f34a0' : l > 0.3 ? '#2d2486' : '#221a6c'
}

const HEAD = { x: 17, y: 11 }
const petal = (a: number) => 5.2 + 3.6 * Math.abs(Math.cos(a * 2.5))
const GARDEN: readonly Stroke[] = [
  { p: [3, 33, 10, 31.8, 18, 32.8, 28, 31.6, 37, 32.8, 45, 31.8] },
  { p: [18, 32.5, 16.2, 26, 18.6, 20, 17, 15], c: '#1b8a5a' },
  { p: [17, 28, 11, 27.5, 7.5, 22.5, 13, 23, 17, 28], c: '#1b8a5a' },
  { p: [17.5, 24, 23, 23.5, 27, 18.5, 21, 19, 17.5, 24], c: '#1b8a5a' },
]
const gardenly: Paint = (u, v, inside) => {
  if (inside && v < 31) return (u + v) % 5 < 1.2 ? '#8ff0b0' : '#3fc87a'
  if (v > 32.6) return v > 34.4 ? '#a8e8b0' : '#7edc98'
  // A pale sun behind it, wet at the edge.
  const d = Math.hypot(u - 34, v - 12.5) + Math.sin(Math.atan2(v - 12.5, u - 34) * 5) * 0.35
  return d < 6.6 ? '#ffd86a' : d < 8 ? '#ffb13f' : null
}
const BLOOM: readonly Stroke[] = [
  { p: Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + (i / 40) * Math.PI * 2; return [HEAD.x + Math.cos(a) * petal(a + Math.PI / 2), HEAD.y + Math.sin(a) * petal(a + Math.PI / 2)] }).flat(), c: '#b01874' },
]
const bloomy: Paint = (u, v, inside) => {
  if (!inside) return null
  const d = Math.hypot(u - HEAD.x, v - HEAD.y)
  if (d < 2.9) return u + v < HEAD.x + HEAD.y - 0.6 ? '#fff1b0' : '#ffd23f'
  return d < 4.2 ? '#c42a9a' : u + v < HEAD.x + HEAD.y ? '#ff9ae0' : '#ff5fc0'
}

interface Pictures { pond: Part; fish: Part; night: Part; garden: Part; head: Part; order: { fish: Part['line']; night: Part['line']; flower: Part['line'] } }
const made = new Map<Sheet, Pictures>()
function pictures(sheet: Sheet): Pictures {
  let p = made.get(sheet)
  if (!p) {
    const fish = part(sheet, FISH, fishy)
    const night = part(sheet, NIGHT, nightly, c => c === EAVES ? '#160e44' : '#bfe4ff')
    const garden = part(sheet, GARDEN, gardenly)
    const head = part(sheet, BLOOM, bloomy)
    p = { pond: part(sheet, [], pond), fish, night, garden, head, order: { fish: fish.line, night: night.line, flower: [...garden.line, ...head.line] } }
    made.set(sheet, p)
  }
  return p
}

// ---------------------------------------------------------------------------
// The show: what happens when
// ---------------------------------------------------------------------------

const DRAW0 = 0.35
const DRAW1 = 3.5
const TURN = 0.75
const SHOWS = [{ id: 'fish', len: 9.4 }, { id: 'night', len: 10.4 }, { id: 'flower', len: 10 }] as const
type ShowId = typeof SHOWS[number]['id']
const CYCLE = SHOWS.reduce((a, s) => a + s.len, 0)
/** The cord is pulled: into the night, and out of it. */
const DARK = 3.9
const LIGHT = 8.7
/** Reduced motion holds one picture still: the flower, out over the edge of its page. */
const STILL = SHOWS[0].len + SHOWS[1].len + 7.1

interface Moment { id: ShowId; t: number; len: number; /** How far the turning page has come, 0..1. */ turn: number }
function momentOf(t: number, reduced: boolean): Moment {
  let s = reduced ? STILL : ((t % CYCLE) + CYCLE) % CYCLE
  for (const show of SHOWS) {
    if (s < show.len) return { id: show.id, t: s, len: show.len, turn: clamp((s - (show.len - TURN)) / TURN) }
    s -= show.len
  }
  return { id: 'fish', t: 0, len: SHOWS[0].len, turn: 0 }
}
const dark = (m: Moment) => m.id === 'night' && m.t > DARK && m.t < LIGHT
/** How far down the cord is held, 0..1, with a swing when it is let go. */
function tug(m: Moment): number {
  if (m.id !== 'night') return 0
  let d = 0
  for (const at of [DARK, LIGHT]) {
    const q = m.t - at
    if (q > -0.35 && q <= 0) d = ease((q + 0.35) / 0.35)
    else if (q > 0 && q < 1.2) d = Math.exp(-q * 5) * Math.cos(q * 16)
  }
  return d
}

// ---------------------------------------------------------------------------
// The painter
// ---------------------------------------------------------------------------

/** A four-pointed glint: a px, a small cross, or a larger one with a white heart. */
function glint(g: G, c: string, x: number, y: number, size: number) {
  if (size > 0) {
    r(g, c, x - size, y, size * 2 + 1, 1)
    r(g, c, x, y - size, 1, size * 2 + 1)
  }
  r(g, size > 0 ? '#ffffff' : c, x, y)
}

/** The brush that nobody holds: its wet tip at (x, y), leaning with the way it goes. */
function brush(g: G, x: number, y: number, k: number, lean: number) {
  const n = Math.round(15 * k) + 1
  const at = (i: number) => x + Math.round(i * (0.55 + lean * 0.3))
  for (let i = n; i > 0; i--) {
    const c = i < n * 0.3 ? '#2ff3ff' : i < n * 0.48 ? '#ffd23f' : i > n - 2 ? '#ffb0ec' : '#e0487a'
    r(g, '#1a0a2e', at(i) - 1, y - i, k > 0.8 ? 4 : 3, 1)
    r(g, c, at(i), y - i, k > 0.8 ? 2 : 1, 1)
  }
  r(g, '#ffffff', x, y - 1)
}

function drawPage(g: G, S: Sheet, m: Moment, clock: number, reduced: boolean) {
  const P = pictures(S)
  const { left, top, w, h } = S
  const k = w / PAGE_W, kv = h / PAGE_H
  /** Longer than a px where the px are fine. */
  const big = k > 0.8 ? 1 : 0
  // The page, with the lamp's light on its upper right in dithered steps.
  r(g, PAPER, left, top, w, h)
  for (let y = 0; y < h * 0.6; y++) for (let x = Math.floor(w * 0.3); x < w; x++) {
    if (Math.hypot((x / w - 0.72) * 1.3, y / h) * 2.2 + ((x + y) & 1 ? 0.25 : 0) < 0.95) r(g, PAPER_LIT, left + x, top + y)
  }
  r(g, PAPER_DIM, left, top + h - 1, w, 1)
  r(g, PAPER_DIM, left, top, 1, h)

  const order = P.order[m.id]
  const drawn = Math.floor(order.length * ease((m.t - DRAW0) / (DRAW1 - DRAW0)))
  const wet = clamp((m.t - DRAW1 + 0.15) / 1.1)
  /** The colour floods out from (u, v), and its front is ragged. */
  const flood = (p: Part, u: number, v: number) => {
    if (wet >= 1) { g.drawImage(p.done, left, top); return }
    if (wet <= 0) return
    const R = wet * 40
    for (const [x, y, c] of p.fill) {
      const d = Math.hypot(x / k - u, y / kv - v) + grain(x, y) * 7
      if (d < R) r(g, d > R - 3 ? '#ffffff' : c, left + x, top + y)
    }
  }
  /** The line as far as it has come: white-hot at its head, cooling to its own ink, and a halo on the paper. */
  const lines = () => {
    const hot = 26 * k
    for (let i = Math.max(0, Math.floor(drawn - hot)); i < drawn; i++) {
      const [x, y] = order[i]!
      if (wet > 0 || (drawn - i) > hot * 0.8 && (i & 1)) continue
      r(g, '#bdf4ff', left + x - 1, top + y, 3, 1)
      r(g, '#bdf4ff', left + x, top + y - 1, 1, 3)
    }
    for (let i = 0; i < drawn; i++) {
      const [x, y, c] = order[i]!
      const age = wet > 0 ? 99 : (drawn - i) / k
      r(g, age < 5 ? '#ff2fa0' : age < 13 ? '#c02fe0' : age < 24 ? '#7a3cf0' : c, left + x, top + y)
    }
  }

  if (m.id === 'fish') {
    flood(P.pond, 20, 20)
    // It wriggles where it is, then slips off over the edge of the paper.
    const go = m.t - 6
    const out = go > 0 ? go * go * 11 + go * 5 : 0
    if (m.t < 4.6) { flood(P.fish, 12, 18); lines() }
    else if (out < 64) {
      const wake = clamp((m.t - 4.6) / 0.7)
      const dx = -Math.round(out * k)
      const hop = -Math.round(Math.sin(clamp(out / 60) * Math.PI * 0.8) * 9 * kv)
      const fade = clamp((out - 40) / 22)
      for (let x = 0; x < w; x++) {
        const u = x / k
        const dy = Math.round(Math.sin(u * 0.2 - m.t * (out ? 13 : 8)) * (0.5 + u * 0.055) * wake * (k > 0.8 ? 1 : 0.62))
        if (fade <= 0) { g.drawImage(P.fish.done, x, 0, 1, h, left + x + dx, top + dy + hop, 1, h); continue }
        // Out in the air it comes apart in glitter, nose first.
        for (const y of [0, 1, 2, 3].map(q => Math.floor(q * h / 4))) {
          if (grain(x, y) > fade * 1.25 - 0.1 + (u / 48) * 0.2) g.drawImage(P.fish.done, x, y, 1, h / 4, left + x + dx, top + y + dy + hop, 1, h / 4)
        }
      }
      // Rings where it left the water, drops in the air behind it.
      if (out > 6) for (let i = 0; i < 7; i++) {
        const q = go - 0.35 - i * 0.09
        if (q < 0 || q > 0.9) continue
        r(g, i & 1 ? '#7ef8ff' : '#ffffff', left + Math.round((4 - i * 2.4 - q * 9) * k), top + Math.round((17 + (i % 3) * 3 - q * 15 + q * q * 32) * kv), 1 + big, 1 + big)
      }
    }
    if (go > 0.2) for (let i = 0; i < 3; i++) {
      const q = ((go * 0.7 + i / 3) % 1)
      if (reduced || go > 2.6) continue
      const a = q * 13 * k + 1
      r(g, '#ffffff', left + Math.round(22 * k - a), top + Math.round(20 * kv), Math.max(1, Math.round(a * 0.5)), 1)
      r(g, '#ffffff', left + Math.round(22 * k + a * 0.5), top + Math.round(20 * kv), Math.max(1, Math.round(a * 0.5)), 1)
    }
  } else if (m.id === 'night') {
    const n = m.t < LIGHT ? clamp((m.t - DARK) / 0.55) : 1 - clamp((m.t - LIGHT) / 0.35)
    if (n < 1) lines()
    if (n > 0) {
      // Night comes over the page from the lamp's side, row by row of a widening circle.
      const R = n * w * 1.25
      for (let y = 0; y < h; y++) {
        const reach = Math.sqrt(Math.max(0, R * R - y * y)) + (y & 1)
        const x0 = Math.max(0, Math.floor(w - reach))
        if (x0 < w) g.drawImage(P.night.done, x0, y, w - x0, 1, left + x0, top + y, w - x0, 1)
      }
    }
    if (n >= 1) {
      STARS.forEach(([u, v, s], i) => {
        const tw = Math.sin(clock * (2 + i * 0.37) + i * 2.1)
        glint(g, i % 2 ? '#7ef8ff' : '#ffe98a', left + Math.floor(u * k), top + Math.floor(v * kv), Math.round((s - 1 + (tw > 0.2 ? 1 : 0) + (tw > 0.85 ? 1 : 0)) * k))
      })
      // Smoke from the chimney, and the window's light flickers.
      if (Math.sin(clock * 9) > 0.7) r(g, '#fff8d8', left + Math.floor(HOUSE.x * k), top + Math.floor(HOUSE.y * kv))
      // Stars let go of the paper and rise into the room.
      for (let i = 0; i < 6; i++) {
        const q = (m.t - DARK - 0.9 - i * 0.55) / 2.4
        if (q < 0 || q > 1) continue
        const x = left + Math.round((9 + i * 6.7 + Math.sin(q * 5 + i) * 2.4) * k)
        const y = top + Math.round((13 - (i % 3) * 3 - q * 33) * kv)
        glint(g, i % 3 === 1 ? '#7ef8ff' : i % 3 ? '#ffb0ec' : '#ffe98a', x, y, q > 0.8 ? 0 : 1 + (big && Math.sin(clock * 7 + i) > 0 ? 1 : 0))
      }
      // One falls across the page and out over its edge.
      const f = (m.t - 6.6) / 0.8
      if (f > 0 && f < 1) for (let i = 0; i < 9; i++) r(g, i < 2 ? '#ffffff' : i < 5 ? '#bfefff' : '#6f8af0', left + Math.round((30 - f * 56 + i * 1.6) * k), top + Math.round((3 + f * 20 - i * 0.6) * kv), 1 + (i < 3 ? big : 0), 1)
    }
  } else {
    flood(P.garden, 18, 30)
    if (m.t < 4.6) { flood(P.head, HEAD.x, HEAD.y); lines() }
    else {
      // It grows: out over the top of the book, nodding.
      const up = ease((m.t - 4.7) / 1.7)
      const rise = Math.round(up * 13 * kv)
      const nod = reduced ? 1 : Math.round(Math.sin(clock * 1.7) * 1.6 * up * (k > 0.8 ? 1 : 0.7))
      const hx = Math.floor(HEAD.x * k), hy = Math.floor(HEAD.y * kv)
      for (let y = hy - rise; y < hy + Math.round(5 * kv); y++) {
        const q = clamp((hy + 5 * kv - y) / (rise + 5 * kv))
        r(g, '#1b8a5a', left + hx + Math.round(nod * q), top + y, 1 + big, 1)
        if (big) r(g, '#6ef094', left + hx + Math.round(nod * q), top + y)
      }
      g.drawImage(P.head.done, left + nod, top - rise)
      // Small ones open along the ground after it.
      const kin = [[8, '#ffd23f'], [26, '#7ef8ff'], [33, '#ff8a3d'], [41, '#c87ae0']] as const
      kin.forEach(([u, c], i) => {
        const q = m.t - 5.5 - i * 0.28
        if (q < 0) return
        const x = left + Math.floor(u * k), y = top + Math.floor((q < 0.15 ? 31 : 28.5 - (i % 2) * 2) * kv)
        r(g, '#1b8a5a', x, y + 1, 1, top + Math.floor(32 * kv) - y)
        if (q < 0.15) { r(g, c, x, y); return }
        r(g, c, x - 1, y, 3, 1); r(g, c, x, y - 1, 1, 3)
        if (big) { r(g, c, x - 2, y - 1, 2, 1); r(g, c, x + 1, y - 1, 2, 1); r(g, c, x - 1, y - 2, 3, 1) }
        r(g, '#fff8ea', x, y)
      })
      // Petals on the draught from the door.
      for (let i = 0; i < 5; i++) {
        const q = reduced ? 0.2 + i * 0.13 : (m.t - 6.4 - i * 0.5) / 2.6
        if (q < 0 || q > 1) continue
        r(g, i & 1 ? '#ffb0ec' : '#ff5fc0', left + Math.round((HEAD.x - 6 - q * 26 + Math.sin(q * 8 + i) * 3) * k), top - rise + Math.round((HEAD.y - 4 + (i % 3) * 4 + q * q * 34) * kv), 1 + big, 1 + (Math.sin(q * 14 + i) > 0 ? big : 0))
      }
    }
  }

  // The head of the line: a star, what flies off it, and the brush.
  if (m.t > DRAW0 && drawn < order.length && drawn > 0) {
    const [x, y] = order[drawn - 1]!
    const b = order[Math.max(0, drawn - 9)]!
    for (let i = 0; i < 4; i++) {
      const back = order[Math.max(0, drawn - 5 - i * 7)]!
      const f = (clock * 3 + i * 0.29) % 1
      r(g, i & 1 ? '#ffd23f' : '#2fd8ff', left + back[0] + Math.round(Math.sin(i * 2.4 + clock) * 3 * k), top + back[1] - Math.round((2 + f * 8) * kv))
    }
    glint(g, '#2ff3ff', left + x, top + y, 1 + big)
    brush(g, left + x + 1, top + y, k, clamp((x - b[0]) / 8, -1, 1))
  }

  // The page turns: its lower corner is taken and folded up over the top, a clean one under it.
  if (m.turn > 0) {
    const q = ease(m.turn)
    for (let x = 0; x < w; x++) {
      const f = Math.round(h * 1.28 - q * h * 1.6 + (x / w) * h * 0.26)
      const curl = Math.round((3 + Math.sin(q * Math.PI) * 5) * kv)
      if (f + curl < h) r(g, PAPER, left + x, top + Math.max(0, f + curl), 1, h - Math.max(0, f + curl))
      for (let i = 0; i < curl + 2 * (1 + big); i++) {
        const y = f + i
        if (y >= h || y < -4 * kv) continue
        const c = i >= curl ? '#cdb98e' : i < 1 + big ? '#ffffff' : i > curl * 0.62 ? '#d8c49a' : '#f3e6c6'
        if (y >= 0 || i < curl) r(g, c, left + x, top + y)
      }
    }
  }
  // The spiral that binds it.
  for (let x = 1; x < w - 1; x += k > 0.8 ? 4 : 3) {
    r(g, '#2a1f4a', left + x, top - 1 - big, 1 + big, 2 + big)
    r(g, '#e6e0ff', left + x, top - 2 - big, 1 + big, 2 + big)
  }
}

/** The cord with its brass bead, and the light under the shade while the lamp is lit. */
function drawCord(g: G, S: Sheet, m: Moment, clock: number, reduced: boolean) {
  const big = S.w > 40 ? 1 : 0
  const down = Math.round(tug(m) * (big ? 5 : 3))
  const sway = reduced ? 0 : Math.sin(clock * 1.3) * (big ? 1.2 : 0.6)
  const n = S.cl + down
  for (let i = 0; i < n; i++) r(g, i & 1 ? '#ffd23f' : '#c4861c', S.cx + Math.round(sway * (i / n) ** 2), S.cy + i)
  const x = S.cx + Math.round(sway), y = S.cy + n
  r(g, '#0b0616', x - 1, y - 1, 3 + big, 4 + big)
  r(g, '#ffd23f', x - (big ? 0 : 0), y, 1 + big, 2 + big)
  r(g, '#fff4c8', x, y)
  if (!dark(m)) {
    r(g, '#fff1b0', S.bx, S.by, S.bw, 1 + big)
    r(g, '#ffffff', S.bx + 2, S.by, S.bw - 4, 1 + big)
  }
}

/** Motes that rise off the paint pots and round the easel. */
function drawMotes(g: G, S: Sheet, clock: number, reduced: boolean) {
  const k = S.w / PAGE_W
  const tones = ['#ff5fd0', '#2ff3ff', '#ffd23f', '#6ef094'] as const
  for (let i = 0; i < 7; i++) {
    const q = reduced ? (i * 0.37) % 1 : (clock * (0.16 + (i % 3) * 0.04) + i * 0.37) % 1
    const x = Math.round(((i % 2 ? 1 : -1) * (29 + (i * 5) % 9) + Math.sin(q * 6 + i * 2) * 3) * k)
    const y = Math.round((-6 - q * 58) * k)
    if (!reduced && Math.sin(clock * 5 + i * 1.9) < -0.5) continue
    glint(g, tones[i % 4]!, x, y, q > 0.25 && q < 0.6 && i % 3 === 0 ? 1 : 0)
  }
}

// ---------------------------------------------------------------------------
// The classic easel
// ---------------------------------------------------------------------------

const SPLATS = [[-20, 0, 4, 1, '#ff2fa0'], [-19, 1, 2, 1, '#ff5fd0'], [-7, 2, 3, 1, '#2ff3ff'], [4, 1, 2, 1, '#ffd23f'], [11, 3, 4, 1, '#9a4ff0'], [12, 2, 2, 1, '#c87ae0'], [22, 1, 2, 1, '#2ff3ff'], [-13, 3, 1, 1, '#ffd23f']] as const

function easel(g: G) {
  r(g, 'rgba(8,4,20,0.45)', -14, -2, 28, 3)
  for (const [x, y, w, h, c] of SPLATS) r(g, c, x, y - 1, w, h)
  // Two legs apart in front, the third behind them.
  r(g, '#0b0616', -2, -18, 4, 16); r(g, '#472536', -1, -18, 2, 15)
  for (const s of [-1, 1]) for (let i = 0; i < 19; i++) {
    const x = s * (9 + Math.round(i * 0.2)) - 1
    r(g, '#0b0616', x - 1, -19 + i, 4, 1)
    r(g, i > 16 ? '#ffd23f' : '#8a5240', x, -19 + i, 2, 1)
    if (i <= 16) r(g, '#b8768a', x, -19 + i)
  }
  r(g, '#0b0616', -9, -9, 18, 3); r(g, '#6e3d4e', -9, -8, 18, 1)
  // The mast, and the lamp on its arm.
  r(g, '#0b0616', -2, -47, 4, 7); r(g, '#8a5240', -1, -46, 2, 6)
  r(g, '#0b0616', -2, -49, 20, 3); r(g, '#c4861c', -1, -48, 18, 1); r(g, '#ffd23f', 3, -48, 6, 1)
  r(g, '#0b0616', 6, -48, 9, 5); r(g, '#0b0616', 5, -46, 11, 3)
  r(g, '#1a9f8c', 7, -47, 7, 2); r(g, '#3fd8b0', 7, -47, 3, 1); r(g, '#147890', 6, -45, 9, 1)
  // The board behind the book, and the ledge it stands on.
  r(g, '#0b0616', -16, -42, 32, 25)
  r(g, '#6e3d4e', -15, -41, 30, 23); r(g, '#9a5d6e', -15, -41, 30, 1); r(g, '#9a5d6e', -15, -41, 1, 23)
  r(g, '#0b0616', -17, -19, 34, 4)
  r(g, '#8a5240', -16, -18, 32, 2); r(g, '#b8768a', -16, -18, 32, 1); r(g, '#ffd23f', -16, -16, 32, 1)
}

/** Little open pots of colour on the left, a jar of brushes on the right. */
function pots(g: G, clock: number, reduced: boolean) {
  const pot = (x: number, y: number, c: string, hi: string, i: number) => {
    r(g, '#0b0616', x - 1, y - 6, 7, 7)
    r(g, '#cfc6ff', x, y - 4, 5, 4); r(g, '#8f86b8', x + 3, y - 4, 2, 4)
    r(g, c, x, y - 5, 5, 2); r(g, hi, x + (reduced ? 1 : Math.floor(clock * 1.5 + i) % 4), y - 5)
    r(g, c, x + 1, y - 3, 1, 2)
  }
  pot(-23, -3, '#2ff3ff', '#ffffff', 0)
  pot(-17, -2, '#ffd23f', '#ffffff', 1)
  pot(-22, 1, '#ff2fa0', '#ffb0ec', 2)
  const x = 17
  for (const [dx, up, c] of [[0, 15, '#2ff3ff'], [2, 18, '#ff2fa0'], [5, 14, '#ffd23f']] as const) {
    r(g, '#0b0616', x + dx, -up - 1, 3, up - 5)
    r(g, '#d9a44a', x + dx + 1, -up, 1, up - 6)
    r(g, c, x + dx + 1, -up, 1, 3)
  }
  r(g, '#0b0616', x, -9, 8, 10)
  r(g, '#1a9fc4', x + 1, -8, 6, 8); r(g, '#6ff6ff', x + 1, -8, 1, 7); r(g, '#147890', x + 5, -8, 2, 8); r(g, '#ffd23f', x + 1, -5, 6, 1)
}

export function queueEasel(
  g: G, e: ExitSpot, px: number, bottom: number,
  t: number, reduced: boolean, items: Item[], lights: Light[], emit: Emit[],
) {
  const m = momentOf(t, reduced)
  const clock = reduced ? 0.4 : t
  const live = (c: G, S: Sheet) => {
    drawPage(c, S, m, clock, reduced)
    drawCord(c, S, m, clock, reduced)
    drawMotes(c, S, clock, reduced)
  }
  items.push({
    x: e.x,
    y: e.y + 0.5,
    ay: e.y,
    big: true,
    props: [{ id: 'libEasel' }, { id: 'libPaints', dy: 11 / 32 }],
    shade: { dx: 0, dy: 0.05, tall: 1.5, wide: 0.75, deep: 0.3 },
    fine: { y: FINE_Y / 32, glow: dark(m) ? 0.55 : 0.34, x0: -70, y0: -92, x1: 60, y1: 0, draw: c => live(c, FINE) },
    draw: () => {
      g.save()
      g.translate(px, bottom)
      easel(g)
      live(g, CLASSIC)
      pots(g, clock, reduced)
      g.restore()
    },
  })
  const off = dark(m)
  emit.push({ x: px + CLASSIC.left, y: bottom + CLASSIC.top - 1, w: CLASSIC.w, h: CLASSIC.h + 1 })
  if (!off) emit.push({ x: px + CLASSIC.bx, y: bottom + CLASSIC.by, w: CLASSIC.bw, h: 1 })
  const breathe = reduced ? 1 : 0.92 + 0.08 * Math.sin(t * 2.3)
  if (off) {
    lights.push(
      { x: e.x + 0.3, y: e.y - 0.9, r: 2.6, color: '#7a6cff', a: 0.6 * breathe },
      { x: e.x, y: e.y + 0.7, r: 2.4, color: '#bfefff', a: 0.3 * breathe },
    )
  } else {
    lights.push(
      { x: e.x + 0.4, y: e.y - 1, r: 2.4, color: '#ffd98a', a: 0.42 },
      { x: e.x, y: e.y + 0.6, r: 2.2, color: m.id === 'fish' ? '#6ff6ff' : '#fff1b0', a: 0.3 * breathe },
    )
  }
}
