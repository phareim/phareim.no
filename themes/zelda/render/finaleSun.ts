/**
 * The first ending's pictures (`MapDef.finale` of `../world/shrine.ts`; a lazy chunk of its own, as the wood's are): the
 * sun goes down for the first time since Tuesday, and what four others make of it. `sun.last` has no words. It goes out as
 * the King's screen does (`OUT`, `pics.ts`): a picture, a line, a dot, and only then the sky, in hard steps. There is not
 * one star before `sun.luna`: they are the first she sees. The scenery is painted once; what moves, moves on the pose clock.
 */
import { dither, speck, type Canvas } from './foes/cutout'
import { box, clamp, CREAM, ease, has, HOT, layer, painterOf, shine, upright, wash } from './finaleKit'
import { heroSits, heroStands, lay, lunaSits, lunaStands } from './finaleSunFolk'
import { COAST, COAST_SHEETS } from './finaleCoast'
import { OUT, type FinaleFrame, type G } from './pics'
import { makeCanvas, sprite } from './sheet'
import { keptMap, onForget } from '../../base/pixel/kept'

const { round, floor, min, max, sin, abs, sqrt, PI } = Math
/** What stands in a picture moves this often (s), like every figure in the game. */
const on = (t: number, step = 0.125) => floor(t / step) * step
/** People are cut larger on a phone held upright. */
const size = (f: { w: number; h: number }) => (upright(f) ? max(1, round((f.w / 180) * 20) / 20) : 1)

// ---- 1: the last of it -------------------------------------------------------------------------------------------
/** The hour that would not pass, and the three that do: sky from the top down, sea from the horizon out, the sand and its edge. */
const SKY = [
  ['#1a1048', '#3a1c78', '#7a2486', '#d03a7a', '#ff7a4a', '#ffc04a'],
  ['#160e40', '#2c176a', '#5c1f7c', '#a02c78', '#d8507a', '#f08a5a'],
  ['#110c34', '#1f1458', '#3a1a70', '#622478', '#8e3a7c', '#b85a78'],
  ['#0a0a22', '#120f3c', '#1c174e', '#2c1f64', '#442a74', '#66387c'],
]
const SEA = [['#8a3a80', '#4a2a78', '#241a58', '#120e34'], ['#5c2c78', '#341f68', '#1d164c', '#0f0c2e'], ['#3a2068', '#231852', '#151038', '#0c0a26'], ['#241a54', '#171242', '#0f0c30', '#090820']]
const SAND = [['#5a2c50', '#3a2040', '#241532', CREAM], ['#38234c', '#281a3c', '#1a122e', '#c8a8c8'], ['#2a1f48', '#1e1738', '#14102a', '#9a8ac0'], ['#1f1a40', '#171332', '#0f0c24', '#7a74b0']]
const WAVE = [['#4a2a80', '#2c1c60', '#ffb090'], ['#382268', '#22174e', '#b070a8'], ['#281c56', '#1a1440', '#7a5a9a'], ['#1c1748', '#131036', '#544a8a']]

/** When it moves, when it is down, when the line and the dot have gone, and when the sky first drops; the rest is dusk. */
const HANG = 1.8
const DOWN = HANG + 3.2
const LINE = DOWN + OUT.line
const DOT = LINE + OUT.dot
const DROP = DOT + 0.35
const NEXT = 0.3
/** Its hour at `t`: 0 till it is out, then a step at a time. */
const hour = (t: number) => (t < DROP ? 0 : min(3, 1 + floor((t - DROP) / NEXT)))

/** The coast that runs out to the east, `w` long, with the Keeper's roof on it: how high it stands over the water at x. */
const cape = (x: number, w: number) => (x >= w ? 0 : round(3 + (1 - x / w) * 14 + (x < w * 0.64 ? 5 : 0) + (x < w * 0.26 ? 6 : 0) + sin(x / 7) * 1.2))
const ROOF = 0.44
function headland(f: FinaleFrame, w: number, n: number): Canvas {
  return layer(f, `last.cape${n}`, w, 46, (g, _w, h) => {
    for (let x = 0; x < w; x++) {
      const [y, y2] = [cape(x, w), round(cape(x + 9, w) * 0.6)]
      box(g, ['#6a2c70', '#43205e', '#2c1a50', '#1a1440'][n]!, x, h - y, 1, y)
      box(g, ['#ff9a7a', '#c86a80', '#8a4c80', '#4a3870'][n]!, x, h - y)
      box(g, ['#3a1c54', '#281648', '#1c123c', '#120e30'][n]!, x, h - y2, 1, y2)
    }
    const dark = ['#2a1444', '#1e103a', '#160d30', '#0f0a28'][n]!
    const [x, y] = [round(w * ROOF), h - cape(round(w * ROOF), w)]
    for (let j = 0; j < 5; j++) box(g, dark, x - 1 - j, y - 9 + j, 3 + j * 2)
    box(g, dark, x - 4, y - 4, 9, 5)
    box(g, dark, x + 3, y - 11, 2, 4)
    for (let i = 0; i < 9; i++) {
      const at = round(w * (0.02 + i * 0.045 + (i > 7 ? 0.2 : 0)))
      const foot = h - cape(at, w)
      const tall = 7 + floor(speck(i, 90) * 5)
      for (let j = 0; j <= tall; j++) { const l = floor(((j % 4) / 4 + j / tall) * 1.6); box(g, dark, at - l, foot - tall + j, l * 2 + 1) }
    }
  })
}
function backdrop(f: FinaleFrame, H: number, n: number): Canvas {
  return layer(f, `last${n}`, f.w, f.h, (g, w, h) => {
    const [sky, sea] = [SKY[n]!, SEA[n]!]
    wash(g, w, 0, H, sky)
    wash(g, w, H, h, sea)
    // Long clouds, cut out of the sky they hang in, the light on the underside of them.
    const rows = upright(f) ? 9 : 6
    for (let i = 0; i < rows; i++) {
      const y = round(H * (0.3 + (i / rows) * 0.62))
      const l = round(w * (0.2 + speck(i, 8) * 0.34))
      const x = round((speck(i, 4) * 1.2 - 0.2) * w)
      const deep = sky[min(4, 1 + floor((i / rows) * 4))]!
      box(g, deep, x, y, l, 3)
      box(g, deep, x + 5 + speck(i, 5) * 9, y - 2, l * 0.6, 2)
      box(g, sky[5]!, x + 2, y + 3, l - 5)
      box(g, sky[4]!, x + 9 + speck(i, 6) * 12, y + 5, l * 0.4)
    }
    // Where the two sheets meet, and the swell: strokes, longer the nearer they are.
    box(g, sky[5]!, 0, H, w)
    for (let y = H + 4; y < h; y += 3 + floor((y - H) / 12)) for (let x = floor(speck(y, 3) * 26); x < w; x += 16 + floor(speck(x, y) * 44)) box(g, sea[floor(speck(x, y + 1) * 2)]!, x, y, 3 + floor((y - H) / 6))
  })
}
/** The sun itself, whole, in the bands it is cut in; `sea`: as the water has it, hotter and in slats. */
function disc(f: FinaleFrame, r: number, sea: boolean): Canvas {
  return layer(f, sea ? 'glass' : 'disc', r * 2 + 2, r + 1, (g) => {
    for (let j = 0; j <= r; j++) {
      const l = floor(sqrt(max(0, r * r - (r - j) ** 2)))
      const k = j / (r * 2)
      // (Its lowest bands: the rest of them it has not shown anybody since.)
      if (!sea && [3, 4, 9, 14].includes(r - j)) continue
      for (let i = -l; i < l; i++) {
        const deep = dither(i + 400, j + 400, sea ? 0.25 + k * 1.5 : k * 1.5 - 0.25)
        box(g, deep ? (sea ? (k > 0.3 ? HOT : '#ff5a6a') : '#ff8a3d') : sea ? '#ff9a5a' : '#ffe9a0', r + 1 + i, j)
      }
      if (!sea) { box(g, CREAM, r - l, j, 2); box(g, CREAM, r + l, j, 2) }
    }
  })
}
const MINE = { reach: 13 }
/** Waves as a theatre has them: a strip of card cut in peaks, pushed to and fro behind the next. The nearest of three is 2. */
function wave(f: FinaleFrame, i: number, n: number): Canvas {
  const deep = 20 + i * 6
  return layer(f, `wave${i}.${n}`, f.w + MINE.reach * 2, deep, (g, w, h) => {
    const [face, low, lip] = WAVE[n]!
    const [L, A] = [17 + i * 8, 3 + i * 1.6]
    for (let x = 0; x < w; x++) {
      const at = (q: number) => round(A * abs(sin(((q + i * 9) / L) * PI)) ** 0.75)
      const y = at(x)
      box(g, face!, x, y, 1, h)
      for (let q = 0; q < h; q++) if (dither(x, q, (q - y - 3) / (h * 0.6))) box(g, low!, x, y + q)
      // (Its lip has the light where the light is.)
      const near = 1 - abs(x - w / 2) / (w * (n ? 0.9 : 0.42))
      const c = n === 0 && dither(x, y, near * 1.4 + 0.1) ? CREAM : lip!
      box(g, c, x, y, 1, max(1, abs(at(x + 1) - y)))
      if (near > 0.45 && n === 0) box(g, lip!, x, y + 1)
    }
  })
}
/** The sand, from its cut edge to us; and what the breeze is seen by. */
function strand(f: FinaleFrame, top: number, n: number): Canvas {
  return layer(f, `strand${n}`, f.w, f.h - top + 14, (g, w, h) => {
    const [lit, body, low, edge] = SAND[n]!
    const line = (x: number) => round(7 + sin(x / 37 + 1) * 3 + sin(x / 13) * 1.6 + speck(x >> 1, 5) * 1.4)
    for (let x = 0; x < w; x++) {
      const y = line(x)
      box(g, body!, x, y, 1, h)
      for (let q = 0; q < h; q++) { if (q < 9 && dither(x, q, 1 - q / 8)) box(g, lit!, x, y + q); if (q > 12 && dither(x, q, (q - 12) / 24)) box(g, low!, x, y + q) }
      box(g, edge!, x, y)
    }
    // Ripples, and the way they came: two tracks from the left.
    for (let i = 0; i < w / 9; i++) box(g, low!, speck(i, 31) * w, 17 + speck(i, 32) * (h - 18), 4 + speck(i, 33) * 9)
    for (let i = 0; i < 12; i++) { const k = i / 12; const x = w * 0.5 - 26 - k * w * 0.5; const y = 20 + k * 9; box(g, low!, x, y + (i % 2) * 3, 3, 1); box(g, low!, x + 25, y + 4 + (i % 2) * 2, 2, 1) }
  })
}
function grass(g: G, x: number, y: number, tall: number, n: number, lean: number, seed: number) {
  const c = ['#1c0f30', '#171030', '#120d2a', '#0c0a22'][n]!
  const edge = ['#ff9a6a', '#8a5a9a', '#5a4a88', '#3a3670'][n]!
  for (let i = 0; i < 17; i++) {
    const l = tall * (0.35 + speck(i, seed) * 0.65)
    const way = (speck(i, seed + 1) - 0.5) * 1.5 + lean * 0.1
    for (let q = 0; q < l; q++) { const k = q / l; const at = x + i * 1.7 - 14 + way * k * k * l * 0.6; box(g, c, at, y - q, k > 0.7 ? 1 : 2); if (k > 0.5) box(g, edge, at - (way < 0 ? 0 : 1), y - q) }
  }
}

function last(g: G, f: FinaleFrame) {
  const { w, h } = f
  const t = f.reduced ? (f.t < 3.6 ? 0.9 : 99) : f.t
  const tall = upright(f)
  const k = size(f)
  const H = round(h * (tall ? 0.52 : 0.55))
  const r = round(tall ? w * 0.25 : min(w * 0.17, h * 0.21))
  const cx = round(w / 2)
  const n = hour(t)
  g.drawImage(backdrop(f, H, n), 0, 0)
  // How much of it is still over the edge. It has hung half down since Tuesday; it starts as if it were not sure.
  const sunk = clamp((t - HANG) / (DOWN - HANG)) ** 1.5
  const over = round(r * (1 - sunk))
  const top = round(h - (tall ? 74 : 32))
  if (t < DOWN) {
    // Its light on the air, less of it each time a quarter is gone.
    const q = floor(sunk * 4)
    g.save(); g.beginPath(); g.rect(0, 0, w, H); g.clip()
    shine(g, cx, H + r * 0.1, round(r * (1.9 - q * 0.22)), '#ffe08a', 0.55)
    g.restore()
    g.drawImage(disc(f, r, false), 0, 0, r * 2 + 2, over, cx - r - 1, H - over, r * 2 + 2, over)
    // The one below comes up to meet it: the same sun, stretched, a slat at a time.
    const glass = disc(f, r, true)
    const beat = on(t, 0.25)
    const long = round(over * 1.5)
    for (let y = 1; y <= long; y++) {
      if ((y + floor(beat * 4)) % 4 === 3) continue
      const from = clamp(over - 1 - floor(y / 1.5), 0, r)
      const sway = round(sin(y * 0.8 + beat * 5) * (0.6 + y / 16))
      const thin = 1 - (y / max(1, long)) * 0.2
      const l = round((r * 2 + 2) * thin)
      g.drawImage(glass, 0, from, r * 2 + 2, 1, cx - (l >> 1) + sway, H + y, l, 1)
    }
    // And from there a road of it to their feet.
    for (let y = H + long + 3; y < h; y += 3) { const l = (1 - sunk * 0.8) * r * (0.22 + speck(y, floor(beat * 4)) * 0.4); box(g, y % 2 ? '#ff9a6a' : '#ffc890', cx - l + sin(y + beat * 5) * 4, y, l * 2) }
  } else if (t < LINE) {
    const l = round(w * 0.46 * (1 - (t - DOWN) / OUT.line) ** 2) + 2
    box(g, '#ffe9a0', cx - l - 3, H - 1, l * 2 + 6, 3)
    box(g, '#ffffff', cx - l, H - 1, l * 2, 2)
  } else if (t < DOT) {
    if (t < LINE + OUT.dot * 0.6) { box(g, '#ffe9a0', cx - 3, H, 7); box(g, '#ffe9a0', cx, H - 3, 1, 7) }
    box(g, '#ffffff', cx - 1, H - 1, 3, 3)
  }
  // (Two of them that have somewhere to be.)
  if (!f.reduced) for (let i = 0; i < 2; i++) {
    const b = on(f.t)
    const x = round(w * (0.78 - i * 0.05) - b * 7)
    const y = round(H * (0.46 + i * 0.05) - b * 1.2)
    const up = floor(b * 3 + i) % 3 === 0 ? -1 : 1
    const c = ['#2a1040', '#2a1448', '#1c1244', '#120e34'][n]!
    box(g, c, x - 3, y - (up > 0 ? 1 : 0), 3); box(g, c, x + 1, y - (up > 0 ? 1 : 0), 3); box(g, c, x, y, 1, 1); if (up < 0) { box(g, c, x - 4, y + 1); box(g, c, x + 4, y + 1) }
  }
  const reach = cx - r - (tall ? 3 : 14)
  g.drawImage(headland(f, reach, n), 0, H - 46)
  // Somebody is up, over there.
  if (t > DROP + NEXT * 3 + 0.35) { const x = round(reach * ROOF); const y = H - cape(x, reach); shine(g, x, y - 2, 6, '#ff8a3d', 0.4); box(g, '#ffc04a', x - 2, y - 4, 4, 4); box(g, '#ffe9a0', x - 1, y - 3, 2, 2); for (let i = 0; i < 3; i++) box(g, '#ffc04a', x - 1 + (i % 2), H + 3 + i * 3, 2) }
  // The sea's edge.
  for (let i = 0; i < 3; i++) {
    const b = f.reduced ? 1 : on(f.t, 0.25)
    const at = round(sin(b * (0.9 + i * 0.13) + i * 2.1) * (4 + i * 3))
    g.drawImage(wave(f, i, n), at - MINE.reach, top - 22 + i * 9 + (i === 2 ? round(sin(b * 0.9) * 1.5) : 0))
  }
  g.drawImage(strand(f, top, n), 0, top - 6)
  const foot = top + round(tall ? 34 : 19)
  // (She may have gone home to her sister before he came here. Then he has it to himself.)
  const hers = !f.s.flags['luna.home']
  const hx = cx - (hers ? round(13 * k) : 0)
  const lx = cx + round(12 * k)
  // Their shade, long and towards us, while there is anything to cast it.
  if (t < DOWN) for (const [x, wide] of [[hx, 7], [lx, hers ? 5 : 0]] as const) if (wide) for (let y = foot; y < h; y++) { const s = 1 + (y - foot) / 40; const l = round(wide * k * s); for (let q = -l; q < l; q++) if (dither(q + 400, y, 0.8 - (y - foot) / 90)) box(g, '#160c28', x + round((x - cx) * (y - foot) / 90) + q, y) }
  const hr = t < DOWN ? 'sun' : 'dusk'
  const fly = f.reduced ? 1 : [0, 1, 2, 1][floor(f.t * 5) % 4]!
  // He holds it up, as he did where he found it; a glint, and the sun goes. Then his arms come down.
  const up = t < HANG + 0.9
  lay(g, heroStands(hr, up ? 'up' : 'down', fly, k), hx, foot)
  if (up) {
    const p = sprite('item_prism')
    const [px, py] = [hx, foot - round(56 * k)]
    shine(g, px, py, 15, '#ffd23f', 0.5)
    g.drawImage(p, px - 8, py - 8)
    const s = t - HANG + 0.5
    if (s > 0 && s < 0.5) { const l = round(sin((s / 0.5) * PI) * 13); box(g, '#ffffff', px - l, py - 2, l * 2 + 1); box(g, '#ffffff', px, py - 2 - l, 1, l * 2 + 1); box(g, '#ffffff', px - 1, py - 3, 3, 3) }
  }
  // Luna, who has read about this, looks round to see if it is meant to do that.
  const him = t > DOT + 0.1 && t < DROP + NEXT * 3 + 0.5
  if (hers) lay(g, lunaStands(hr, him ? 'him' : 'sea', fly, k), lx, foot)
  const b = f.reduced ? 1 : round(sin(on(f.t, 0.25) * 1.7) * 2)
  grass(g, w - 12, h + 3, tall ? 64 : 40, n, b, 60)
  grass(g, w - 40, h + 6, tall ? 40 : 24, n, b, 70)
  grass(g, 6, h + 5, tall ? 48 : 28, n, b, 80)
  // The next hours are large: one sheet of them a frame, while nothing moves yet.
  if (f.t > 0.2 && !f.reduced) { const m = floor((f.t - 0.2) * 12); if (m < 4) backdrop(f, H, m); else if (m < 8) strand(f, top, m - 4); else if (m < 20) wave(f, (m - 8) % 3, floor((m - 8) / 3)) }
  // It opens the way the Prism is cut, out of where he stood with it.
  if (!f.reduced && f.t < 0.6) gem(g, w, h, hx, foot - round(56 * k), ease(f.t / 0.6) ** 1.5 * (w + h) * 0.8)
}
/** Only what is inside a stone's outline round (x, y) is there yet: the world still shows round it. */
function gem(g: G, w: number, h: number, x: number, y: number, r: number) {
  for (let j = 0; j < h; j++) {
    const l = round(min(r - abs(j - y) * 0.7, r * 0.72))
    if (l <= 0) { g.clearRect(0, j, w, 1); continue }
    g.clearRect(0, j, max(0, x - l), 1)
    g.clearRect(x + l, j, w, 1)
    box(g, CREAM, x - l, j, 2); box(g, '#ff8a3d', x - l + 2, j); box(g, CREAM, x + l - 2, j, 2); box(g, HOT, x + l - 3, j)
  }
}
// ---- 5: how big it is ---------------------------------------------------------------------------------------------
/** What there is up there, nearest first to the one that comes first: where, how large, which of four lights. */
let heaven: { of: string; stars: { x: number; y: number; big: number; c: string; d: number }[] } | null = null
function stars(w: number, H: number, sx: number, sy: number) {
  const of = `${w}:${H}`
  if (heaven?.of === of) return heaven.stars
  const inks = ['#d8d0ff', '#a8d8ff', '#ffffff', '#ffe9c0', '#8a86d8', '#ffc8b0', '#b8b0f0']
  const all = Array.from({ length: round((w * H) / 330) }, (_, i) => {
    const [x, y] = [floor(speck(i, 11) * w), floor(speck(i, 12) ** 1.2 * (H - 7))]
    return { x, y, big: i % 41 === 0 ? 2 : i % 9 === 0 ? 1 : 0, c: inks[i % 7]!, d: Math.hypot(x - sx, y - sy) }
  }).filter(s => s.d > 9).sort((a, b) => a.d - b.d)
  heaven = { of, stars: [{ x: sx, y: sy, big: 3, c: '#ffffff', d: 0 }, ...all] }
  return heaven.stars
}
/** The broad band of them, uneven as anything nobody made is, with a dark lane down the middle: its specks in the order they come in, and as many of them as there are so far. */
let river: { of: string; specks: [number, number, string, number][]; c: Canvas; done: number } | null = null
onForget(() => { river = heaven = null })
function band(w: number, h: number, sx: number, sy: number, reach: number): Canvas {
  const of = `${w}:${h}`
  if (river?.of !== of) river = { of, specks: milk(w, h, sx, sy), c: makeCanvas(w, h), done: 0 }
  const { specks, c } = river
  // (Seen once already, and begun again.)
  if (river.done && specks[river.done - 1]![3] > reach + 1) { c.width = w; river.done = 0 }
  const g = c.getContext('2d') as G
  while (river.done < specks.length && specks[river.done]![3] <= reach) { const [x, y, ink] = specks[river.done++]!; g.fillStyle = ink; g.fillRect(x, y, 1, 1) }
  return c
}
function milk(w: number, h: number, sx: number, sy: number) {
  const out: [number, number, string, number][] = []
  const wide = min(w, h * 1.4) * 0.2
  /** Lumps: the specks of a coarse grid, run into one another. */
  const lump = (x: number, y: number, q: number, s: number) => {
    const [i, j] = [floor(x / q), floor(y / q)]
    const [u, v] = [ease(x / q - i), ease(y / q - j)]
    const at = (a: number, b: number) => speck(i + a, (j + b) * 7 + s)
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
  }
  for (let y = 0; y < h - 3; y++) for (let x = 0; x < w; x++) {
    const k = 1 - y / h
    const mid = w * (1.02 - k * 0.86) + sin(k * 4 + 1) * w * 0.06
    const off = ((x - mid) * h) / Math.hypot(h, w * 0.86) / (wide * (0.6 + k * 0.5))
    if (abs(off) > 1.5) continue
    const n = lump(x, y, 23, 1) * 0.6 + lump(x, y, 9, 2) * 0.4
    const lane = max(0, 1 - abs(off + 0.12 + (n - 0.5) * 0.5) * 5) * (lump(x, y, 31, 3) > 0.35 ? 1 : 0.3)
    const v = ((1 - abs(off) / 1.3) * (0.35 + n * 1.1) - lane * 0.75 - 0.18) * clamp((h - y) / 26)
    const far = Math.hypot(x - sx, y - sy) + 60 * (1 - v) + speck(x, y) * 90
    if (v > 0 && dither(x, y, v * 0.95)) out.push([x, y, v > 0.62 && dither(x + 1, y + 2, (v - 0.62) * 2.6) ? '#8a80d0' : v > 0.4 ? '#54489c' : '#33307a', far])
    if (v > 0 && speck(x, y * 3 + 1) < v * 0.022) out.push([x, y, '#e8e0ff', far + 1])
  }
  return out.sort((a, b) => a[3] - b[3])
}
/** When she stopped counting: at her second line, or when the panel is up. By the painter's clock, since the ending's own has stopped by then. */
let gave: { of: unknown; at: number } | null = null
/** And when the last box went. */
let hush: { of: unknown; at: number } | null = null

function luna(g: G, f: FinaleFrame) {
  const { w, h } = f
  const tall = upright(f)
  const k = size(f)
  const base = h - (tall ? 84 : 47)
  const H = base - (tall ? 22 : 13)
  const lx = round(tall ? w * 0.46 : max(57, w * 0.14))
  const [sx, sy] = [lx + round(9 * k), round(h * (tall ? 0.2 : 0.26))]
  // When she has said it we look up as well: the box is gone, and the ground goes down to where it stood.
  const OVER = tall ? 48 : 22
  const over = f.s.mode === 'won' || f.s.finale?.said !== undefined
  if (!over) hush = null
  else if (hush?.of !== f.s.finale) hush = { of: f.s.finale, at: f.time }
  const up = hush ? round(ease(f.reduced ? 1 : (f.time - hush.at - 0.5) / 2.8) * OVER) : 0
  g.save()
  g.translate(0, up)
  g.drawImage(layer(f, 'luna.sky', w, h + OVER, (c, W) => {
    const L = H + OVER
    wash(c, W, 0, L, ['#05051a', '#05051a', '#080824', '#0d0c34', '#151246', '#231a58', '#3c246a'])
    wash(c, W, L - 9, L, ['#3c246a', '#7a3a78'])
    wash(c, W, L, h + OVER, ['#1c1650', '#0f0c30', '#0a0820'])
    box(c, '#c8587c', 0, L, W)
  }), 0, -OVER)
  const line = over ? 9 : f.s.dialog?.line ?? 0
  if (!line) gave = null
  else if (gave?.of !== f.s.finale) gave = { of: f.s.finale, at: f.time }
  const more = gave ? max(0, f.time - gave.at) : 0
  // One; she has to be sure of it; then the ones next to it, and there is no end to them.
  const all = stars(w, H + OVER, sx, sy + OVER)
  const t = f.reduced ? 99 : f.t
  // (Where nothing may move it is one, and then it is all of them.)
  const count = f.reduced ? (line ? 1e4 : 1) : t < 1.2 ? 0 : 1 + max(0, t - 2.4) * 5 + max(0, t - 2.4) ** 2 * 3.4 + more * 25 + more ** 2 * 30
  const many = min(all.length, floor(count))
  // (The band comes after the near ones, and out from her star as they do.)
  const reach = (all[min(all.length - 1, many)]?.d ?? 0) - 40 + max(0, count - all.length) * 1.4
  if (f.t > 0.3 || f.reduced) g.drawImage(band(w, H + OVER, sx, sy + OVER, reach), 0, -OVER)
  const beat = floor(f.time * 4)
  for (let i = 0; i < many; i++) {
    const s = all[i]!
    const at = s.y - OVER
    const fresh = !f.reduced && many < all.length && i > 0 && i > many - 5
    // (Some of them are not quite steady.)
    const dim = !f.reduced && i % 11 === 3 && speck(i, beat) < 0.3
    const big = fresh ? 1 : dim ? 0 : s.big
    if (big > 1) shine(g, s.x, at, big > 2 ? 9 : 5, '#8a80d0', 0.6)
    if (big) { const l = big > 1 ? big : 1; const c = big > 1 ? '#8a86d8' : s.c; box(g, c, s.x - l, at, l * 2 + 1); box(g, c, s.x, at - l, 1, l * 2 + 1) }
    if (big > 1) { box(g, '#ffffff', s.x - 1, at, 3); box(g, '#ffffff', s.x, at - 1, 1, 3) }
    box(g, big ? '#ffffff' : dim ? '#54489c' : s.c, s.x, at)
    // The sea has them too, those that hang low.
    if (at > H * 0.66 && i % 3 === 0) { const y = H + 2 + floor((H - at) * 0.16); if (y < base - 7) box(g, '#5a50a0', s.x + (beat + i) % 2, y, 2) }
  }
  // Now and then one of them has had enough.
  const [n, go] = [floor((more - 2.6) / 9.5), (((more - 2.6) % 9.5) + 9.5) % 9.5 / 0.7]
  if (!f.reduced && more > 2.6 && go < 1) {
    const [x, y] = [w * (0.25 + speck(n, 41) * 0.6), H * (0.06 + speck(n, 42) * 0.3) - up]
    for (let q = 0; q < 16; q++) { const at = go * 40 - q; if (at > 0) box(g, q < 3 ? '#ffffff' : q < 9 ? '#b8b0f0' : '#54489c', x - at * 1.6, y + at * 0.7, 2) }
  }
  g.drawImage(strand(f, base, 3), 0, base - 6)
  const seat = base + round(tall ? 12 : 5)
  // (She may have gone home before he came here, as in the first picture. Then she has this one to herself.)
  const his = !f.s.flags['luna.home']
  if (his) lay(g, heroSits('stars', k), lx - round(27 * k), seat)
  const says = f.s.dialog && f.s.dialog.chars < (f.s.dialog.lines[f.s.dialog.line] ?? '').length
  lay(g, lunaSits('stars', his && line === 1 && (says || more < 1.6) ? 'him' : 'up', many > 0 && many < 24, k), lx, seat)
  g.restore()
}

/** From one to the next: what was there goes a grain at a time, as a wipe of its checker. */
const TURN = 0.45
let was: { c: Canvas; at: number; left: number } | null = null
onForget(() => { was = null; ahead = null })
const mesh = keptMap<number, Canvas>()
/** Sixteenths of a sheet, as grains to lay over it. */
function grains(n: number): Canvas {
  let c = mesh.get(n)
  if (!c) { c = makeCanvas(4, 4); const g = c.getContext('2d') as G; for (let i = 0; i < 16; i++) if (dither(i % 4, i >> 2, (n + 0.5) / 16)) box(g, '#000', i % 4, i >> 2); mesh.set(n, c) }
  return c
}
type Paint = (g: G, f: FinaleFrame) => void
const PAINT: Record<string, Paint> = { 'sun.last': last, ...COAST, 'sun.luna': luna }
/** What is still to be painted of the picture that comes next: a sheet a frame, while this one has nothing left to do. */
let ahead: { of: string; todo: Array<() => void> } | null = null
function paintAhead(f: FinaleFrame) {
  const next = f.s.finale?.steps?.[f.at + 1]?.picture
  const paint = next && PAINT[next]
  const said = f.s.finale?.said
  if (!paint || (said === undefined ? f.t < 7.4 : f.t < said + 0.2)) return
  if (ahead?.of !== next) {
    const spare = makeCanvas(f.w, f.h).getContext('2d') as G
    // (Its first moment and a later one, for the people in it.)
    ahead = { of: next, todo: [...(COAST_SHEETS[next]?.(f) ?? []), ...[0, 2.3].map(t => () => { paint(spare, { ...f, picture: next, at: f.at + 1, t }) })] }
  }
  ahead.todo.shift()?.()
}
const turning = (paint: Paint): Paint => (g, f) => {
  paint(g, f)
  paintAhead(f)
  if (f.reduced || f.s.mode === 'won') return
  if (!was || was.c.width !== f.w || was.c.height !== f.h) was = { c: makeCanvas(f.w, f.h), at: f.at, left: 16 }
  const old = was.c.getContext('2d') as G
  if (f.at !== was.at && f.t < TURN) {
    const n = floor((1 - f.t / TURN) * 16)
    if (n < was.left) { was.left = n; old.globalCompositeOperation = 'destination-in'; old.fillStyle = old.createPattern(grains(n), 'repeat')!; old.fillRect(0, 0, f.w, f.h); old.globalCompositeOperation = 'source-over' }
    g.drawImage(was.c, 0, 0)
    return
  }
  was.at = f.at
  was.left = 16
  old.clearRect(0, 0, f.w, f.h)
  old.drawImage(g.canvas, 0, 0)
}

export const paintFinale = painterOf(Object.fromEntries(Object.entries(PAINT).map(([name, paint]) => [name, turning(paint)])), undefined, 150)
