/**
 * Three who see it go (`finaleSun.ts` has the sun itself, and Luna's sky): the beach claps, the VENDOR finds out what his
 * lamps are for, and the Keeper writes down a time. All three in the dusk after it, and there is no star in any of them:
 * the first belongs to Luna. The people are cut in `finaleCoastFolk.ts`.
 */
import { drawText, textWidth } from '../../base/pixel/font'
import { dither, speck, type Canvas } from './foes/cutout'
import { box, clamp, COOL, CREAM, glow, HOT, layer, shine, upright, wash } from './finaleKit'
import { cat, claps, dances, keeper, sleeps, vendor, type Clapper } from './finaleCoastFolk'
import { lay, type Hour } from './finaleSunFolk'
import type { FinaleFrame, G } from './pics'

const { round, floor, min, max, sin, PI } = Math
/** People are cut larger on a phone held upright (as `finaleSun.ts` does). */
const size = (f: { w: number; h: number }) => (upright(f) ? max(1, round((f.w / 180) * 20) / 20) : 1)
/** Where the ground they stand on is: over the words. */
const ground = (f: { w: number; h: number }) => f.h - (upright(f) ? 84 : 47)

// ---- 2: the beach ------------------------------------------------------------------------------------------------
/** Seen from the water, which is where they are all looking. The blue comes down from the top, `n` of five steps. */
function evening(f: FinaleFrame, H: number, n: number): Canvas {
  return layer(f, `beach.sky${n}`, f.w, H, (g, w, h) => {
    wash(g, w, 0, h, ['#4a2470', '#8a3478', '#cc5878', '#f0906a'].map((c, i) => (n > 3 ? ['#241a58', '#3c2468', '#6a3474', '#a04e74'][i]! : c)))
    const blue = ['#070a26', '#0c1138', '#141a4e', '#1e2466', '#2c2c78']
    for (let y = 0; y < h; y++) {
      const k = (n / 5) * 1.05 - y / h
      if (k <= -0.12) break
      const u = (y / h) * 4
      const i = min(3, floor(u))
      for (let x = 0; x < 4; x++) if (dither(x, y, (k + 0.12) * 4.2)) { g.fillStyle = blue[dither(x + 2, y + 1, u - i) ? i + 1 : i]!; for (let q = x; q < w; q += 4) g.fillRect(q, y, 1, 1) }
    }
  })
}
/** The town over the dunes, its lamps not lit yet, two palms, a tent and somebody's boards: three sheets of card, one behind the other. */
function dunes(f: FinaleFrame, H: number, late: boolean): Canvas {
  return layer(f, `beach.dunes${late}`, f.w, f.h - H + 70, (g, w, h) => {
    const [far, farEdge, mid, midEdge, dark] = late ? ['#231a56', '#4a3a86', '#1c1444', '#54407e', '#130d32'] : ['#4a2466', '#b8587c', '#361a50', '#d87a78', '#1e1038']
    const y0 = 70
    // Roofs.
    for (let x = -6, i = 0; x < w; i++) {
      const [bw, bh] = [16 + floor(speck(i, 21) * 20), 9 + floor(speck(i, 22) * 15)]
      const top = y0 - bh
      box(g, far, x, top, bw, bh + 6)
      for (let a = 4; a < bw - 5; a += 6) for (let b = 4; b < bh - 5; b += 7) if (speck(x + a, b) > 0.35) box(g, dark, x + a, top + b, 3, 3)
      if (i % 3 === 0) for (let j = 0; j < bw / 2; j++) { box(g, far, x + j, top - j * 0.7, bw - j * 2, 1); box(g, farEdge, x + j, top - j * 0.7, 1) }
      else { box(g, farEdge, x, top, bw); if (i % 3 === 1) { box(g, far, x + 4, top - 6, 2, 6); box(g, far, x + 2, top - 7, 6) } }
      x += bw + floor(speck(i, 23) * 9)
    }
    // The dunes.
    const line = (x: number) => y0 + 2 + round(sin(x / 41) * 3 + sin(x / 17 + 2) * 1.6)
    for (let x = 0; x < w; x++) { const y = line(x); box(g, mid, x, y, 1, h); box(g, midEdge, x, y); for (let q = 2; q < 26; q++) if (dither(x, q, q / 26)) box(g, dark, x, y + q) }
    // Palms, leaning the way the wind always has.
    for (const [px, tall, seed] of [[w * 0.88, 56, 3], [w * 0.95, 40, 5]] as const) {
      const at = (k: number) => round(px - k * k * 9)
      for (let q = 0; q < tall; q++) { box(g, dark, at(q / tall), y0 + 6 - q, q < 8 ? 4 : 3); box(g, midEdge, at(q / tall), y0 + 6 - q, 1); if (q % 5 === 0) box(g, mid, at(q / tall) + 1, y0 + 6 - q, 2) }
      const [cx, cy] = [at(1) + 1, y0 + 6 - tall]
      for (let i = 0; i < 8; i++) {
        const a = -PI * 0.5 + (i - 3.5) * 0.55
        for (let q = 0; q < 21; q++) {
          const [x, y] = [cx + Math.cos(a) * q, cy + sin(a) * q * 0.7 + (q * q) / 30]
          const l = q < 3 ? 1 : max(1, 5 - floor(q / 5) + floor(speck(q >> 1, seed + i) * 2))
          box(g, dark, x, y, 1, l)
          if (i < 5) box(g, midEdge, x, y)
        }
      }
    }
    // A tent, and three boards stood up in the sand.
    const tx = round(w * 0.62)
    for (let j = 0; j < 22; j++) { box(g, dark, tx - j, y0 - 14 + j, j * 2 + 1); box(g, midEdge, tx - j, y0 - 14 + j); if (j > 7) box(g, mid, tx - round((j - 7) * 0.4), y0 - 14 + j, round((j - 7) * 0.8) + 1) }
    for (const [i, c] of ([[0, HOT], [1, COOL], [2, '#ffd23f']] as const)) {
      const x = round(w * 0.045 + i * 9)
      for (let j = 0; j < 34; j++) { const l = max(0, round(sin(((j + 2) / 42) * PI) * 3.4)); box(g, late ? '#20164a' : '#3c1f58', x - l, y0 - 20 + j + i * 2, l * 2 + 1); box(g, midEdge, x - l, y0 - 20 + j + i * 2) }
      g.globalAlpha = late ? 0.45 : 0.7; box(g, c, x, y0 - 16 + i * 2, 1, 28); g.globalAlpha = 1
    }
  })
}
/** The sand they sit on, and what the fire makes of it. */
function sand(f: FinaleFrame, base: number, fx: number, big: boolean): Canvas {
  return layer(f, `beach.sand${big}`, f.w, f.h, (g, w, h) => {
    const top = base - (upright(f) ? 66 : 30)
    for (let x = 0; x < w; x++) {
      const y = top + round(sin(x / 53 + 1) * 2 + sin(x / 19) * 1.2)
      box(g, '#2e1c46', x, y, 1, h)
      box(g, '#8a5a8a', x, y)
      for (let q = 3; q < h - y; q++) if (dither(x, y + q, (q - 14) / 60)) box(g, '#190f30', x, y + q)
    }
    for (let i = 0; i < w / 7; i++) box(g, '#201436', speck(i, 51) * w, top + 8 + speck(i, 52) * (h - top - 10), 4 + speck(i, 53) * 10)
    const r = round((big ? 1 : 0.93) * (upright(f) ? 88 : 96))
    glow(g, fx, base - 4, r, '#b0506a', 0.55, 0.4)
    glow(g, fx, base - 4, round(r * 0.72), '#ff7a4a', 0.75, 0.38)
    glow(g, fx, base - 4, round(r * 0.44), '#ffb060', 1, 0.36)
  })
}
/** The fire, in tongues: each a leaf of card, three deep, that stands anew every eighth of a second. */
function fire(g: G, x: number, y: number, k: number, beat: number) {
  for (const [c, wide, tall, s] of [['#ff3a5a', 13, 25, 1], ['#ff8a3d', 10, 20, 2], ['#ffd23f', 7, 14, 3], ['#fff4de', 3.6, 7, 4]] as const) {
    for (let i = -1; i <= 1; i++) {
      const w = wide * k * (i ? 0.62 : 1)
      const h = tall * k * (i ? 0.62 : 1) * (0.78 + speck(beat, s * 7 + i) * 0.4)
      const lean = (speck(beat, s * 11 + i) - 0.5) * 6 * k
      for (let q = 0; q < h; q++) {
        const u = q / h
        const l = w * 0.5 * (1 - u) ** 0.8 * (0.72 + 0.5 * sin(min(1, u * 2.4 + 0.25) * PI * 0.5))
        box(g, c, x + i * wide * k * 0.42 + lean * u * u - l, y - q, max(1, round(l * 2)))
      }
    }
  }
  // Stones, and the kettle nobody has taken off.
  for (let i = -2; i <= 2; i++) { box(g, '#120a20', x + i * 5 * k - 3 * k, y - 1 * k, round(6 * k), round(4 * k)); box(g, i < 0 ? '#5a4470' : '#7a5a7c', x + i * 5 * k - 2.4 * k, y - 0.4 * k, round(4.6 * k), round(2 * k)) }
  for (const s of [-1, 1]) for (let q = 0; q < 42 * k; q++) { const at = x + s * (17 * k - q * 0.4); box(g, '#170c22', at, y + 2 - q, max(2, round(1.6 * k))); if (q < 30 * k) box(g, '#c86a4a', at + (s < 0 ? 1 : 0), y + 2 - q) }
  const [kx, ky] = [x + 1, y - 29 * k]
  box(g, '#170c22', kx, ky - 11 * k, 1, round(8 * k))
  const wide = (j: number, r: number) => Math.sqrt(max(0, 1 - (j / r) ** 2)) * (r + 1.2 * k)
  for (let j = round(-4 * k); j <= 4 * k; j++) { const l = round(wide(j, 5 * k)); box(g, '#170c22', kx - l - 1, ky + j, l * 2 + 2); box(g, j > 1.6 * k ? '#ff9a4a' : j > 0 ? '#a8587a' : '#6a5a92', kx - l, ky + j, l * 2) }
  box(g, '#170c22', kx - 6 * k, ky - 3 * k, round(3 * k), round(3 * k)); box(g, '#6a5a92', kx - 8 * k, ky - 4 * k, round(3 * k), max(1, round(1.4 * k)))
  box(g, '#a898d8', kx - 2 * k, ky - 3 * k, round(3 * k)); box(g, '#170c22', kx - 1, ky - 6 * k, 3, round(2 * k))
}
const fireAt = (f: FinaleFrame) => round(f.w * (upright(f) ? 0.35 : 0.325))
const beachH = (f: FinaleFrame) => ground(f) - (upright(f) ? 66 : 30)
/** Who sits where: across the picture, and how far down it they are; when they begin (s), and how fast they are at it. */
type Seat = { who: Clapper | 'dancer' | 'sleeper'; x: number; y: number; from: number; beat: number }
const WIDE: Seat[] = [
  { who: 'hippie', x: 0.1, y: -5, from: 0.5, beat: 4 }, { who: 'smoker', x: 0.205, y: -11, from: 1.35, beat: 3 },
  { who: 'dancer', x: 0.74, y: -9, from: 1.1, beat: 4 }, { who: 'guitar', x: 0.47, y: -8, from: 0.8, beat: 4 },
  { who: 'lime', x: 0.6, y: -3, from: 0.65, beat: 4 }, { who: 'sleeper', x: 0.88, y: 0, from: 99, beat: 1 },
]
const HIGH: Seat[] = [
  { who: 'smoker', x: 0.17, y: -52, from: 1.35, beat: 3 }, { who: 'guitar', x: 0.58, y: -50, from: 0.8, beat: 4 }, { who: 'dancer', x: 0.87, y: -34, from: 1.1, beat: 4 },
  { who: 'hippie', x: 0.115, y: -3, from: 0.5, beat: 4 }, { who: 'lime', x: 0.66, y: -5, from: 0.65, beat: 4 }, { who: 'sleeper', x: 0.7, y: 28, from: 99, beat: 1 },
]
function beach(g: G, f: FinaleFrame) {
  const { w } = f
  const tall = upright(f)
  const k = size(f)
  const base = ground(f)
  const H = beachH(f)
  const t = f.reduced ? 99 : f.t
  const n = clamp(floor((t - 0.2) / 0.55), 0, 5)
  const fx = fireAt(f)
  const beat = f.reduced ? 3 : floor(f.time * 8)
  g.drawImage(evening(f, H + 6, n), 0, 0)
  g.drawImage(dunes(f, H, n > 3), 0, H - 76)
  g.drawImage(sand(f, base, fx, speck(beat >> 1, 2) > 0.5), 0, 0)
  const fy = base - (tall ? 20 : 8)
  let burns = false
  for (const s of tall ? HIGH : WIDE) {
    // (By how near they are: who sits behind the fire is painted before it.)
    if (!burns && base + s.y > fy) { burns = true; flame(g, fx, fy, k, beat) }
    const [x, y] = [round(w * s.x), base + s.y]
    const hour: Hour = x > fx ? 'fireLeft' : 'fireRight'
    for (let q = -13 * k; q < 13 * k; q++) if (dither(floor(x + q) + 400, y, 0.6)) box(g, '#1a0e2c', x + q + (x > fx ? 3 : -3), y + 1, 1, 2)
    if (s.who === 'sleeper') { lay(g, sleeps(hour, !f.reduced && f.time % 3.6 < 1.7, k), x, y); continue }
    const on = f.t >= s.from || f.reduced
    const pose = !on ? 'still' : floor((f.reduced ? 0.3 : f.t - s.from) * s.beat) % 2 ? 'open' : 'shut'
    if (s.who === 'dancer') lay(g, dances(hour, pose, on && !f.reduced ? [-2, 0, 2, 0][floor(f.t * 2) % 4]! : 0, k), x, y)
    else lay(g, claps(s.who, hour, pose, k), x, y)
    // (You can hear it.)
    if (pose === 'shut') for (const [dx, dy] of s.who === 'dancer' ? [[-5, -56], [0, -58], [5, -56]] as const : [[-10, -21], [-13, -17], [10, -21], [13, -17]] as const) box(g, CREAM, x + dx * k, y + dy * k, 1, dx ? 1 : 2)
  }
  if (!burns) flame(g, fx, fy, k, beat)
  // Sparks, going where the sun is not.
  if (!f.reduced) for (let i = 0; i < 9; i++) { const u = (f.time * 0.4 + i / 9) % 1; box(g, u < 0.4 ? '#ffd23f' : u < 0.75 ? '#ff8a3d' : '#a03a5a', fx + sin(i * 7 + u * 6) * (4 + u * 14), fy - 26 * k - u * 60) }
}
const flame = (g: G, x: number, y: number, k: number, beat: number) => { shine(g, x, y - 12 * k, round(28 * k), '#ff8a3d', 0.35); fire(g, x, y, k, beat) }

// ---- 3: the market -----------------------------------------------------------------------------------------------
const LAMPS = 7
/** The lamps' place on their cord. */
const lampAt = (f: FinaleFrame, i: number) => {
  const base = ground(f)
  const k = size(f)
  const u = i / (LAMPS - 1)
  return { x: round(f.w * (0.09 + u * 0.82)), y: round(base - (upright(f) ? 104 : 90) * (upright(f) ? k * 0.92 : 1) + (i % 2) * 6) }
}
const WORD = 'NIGHT MARKET'
const signAt = (f: FinaleFrame) => { const w = textWidth(WORD) + 12; return { x: round(f.w / 2 - w / 2), y: max(3, ground(f) - (upright(f) ? round(124 * size(f)) : 120)), w, h: 15 } }
const LAMP = ['#ff5a7a', '#ffd23f', '#38d8b0', '#ff8a3d', '#c87aff', '#5ad8ff', '#ffe08a']
/** The square of it, twice: as it stands in the dusk, and as it is with the lamps on. */
function stalls(f: FinaleFrame, lit: boolean): Canvas {
  return layer(f, `market.${lit}`, f.w, f.h, (g, w, h) => {
    const base = ground(f)
    const k = size(f)
    const p = (a: string, b: string) => (lit ? a : b)
    const sky = lit ? ['#120f3c', '#241858', '#4a2470', '#7a3a74'] : ['#0a0b2a', '#120f3c', '#1e1650', '#36205e']
    const back = base - round(20 * k)
    wash(g, w, 0, back, sky)
    // Houses across the back, their windows dark: everybody is out here.
    for (let x = -10, i = 0; x < w; i++) {
      const [bw, bh] = [round((30 + speck(i, 61) * 26) * k), round((46 + speck(i, 62) * 42) * k)]
      const top = back - bh
      const c = p(['#4a2a5c', '#3c2a64', '#562c54'][i % 3]!, '#17123c')
      box(g, c, x, top, bw, bh)
      const e = p('#a86a8a', '#2c2458')
      if (i % 2) for (let j = 0; j < 9 * k; j++) { box(g, c, x + j, top - j, bw - j * 2); box(g, e, x + j, top - j) }
      else { box(g, e, x, top, bw); box(g, e, x, top, 1, bh) }
      for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) { const [vx, vy] = [x + round((7 + a * 14) * k), top + round((9 + b * 15) * k)]; if (vx + 7 * k < x + bw && vy < back - 12) { box(g, p('#26183e', '#0e0a28'), vx, vy, round(7 * k), round(8 * k)); box(g, p('#7a4a74', '#241c4c'), vx, vy, round(7 * k)) } }
      x += bw + 1
    }
    // The paving.
    wash(g, w, back, h, lit ? ['#6a3a5e', '#4a2850', '#2a1838'] : ['#201848', '#171238', '#0e0a26'])
    box(g, p('#d8908a', '#3a2c66'), 0, back, w)
    for (let j = 0, y = back + 4; y < h; j++, y += 4 + j * 2) { box(g, p('#3a2046', '#120e30'), 0, y, w); for (let x = (j % 2) * 14 - 8; x < w; x += 24 + j * 3) box(g, p('#3a2046', '#120e30'), x, y - 3 - j * 2, 1, 4 + j * 2) }
    // The sign, on two poles between where the stalls stand.
    const { x: sx, y: sy, w: sw } = signAt(f)
    for (const q of [round(w * 0.42), round(w * 0.58) - 2]) { box(g, '#140b24', q - 1, sy, 4, base - sy - round(20 * k)); box(g, p('#8a5a7a', '#2c2458'), q, sy, 1, base - sy - round(20 * k)) }
    box(g, '#0c0718', sx - 1, sy - 1, sw + 2, 17)
    box(g, p('#3a1448', '#1a1440'), sx, sy, sw, 15)
    box(g, p(HOT, '#3c3270'), sx, sy, sw); box(g, p(HOT, '#2c2458'), sx, sy + 14, sw); box(g, p(HOT, '#3c3270'), sx, sy, 1, 15); box(g, p(HOT, '#2c2458'), sx + sw - 1, sy, 1, 15)
    drawText(g as never, WORD, sx + 6, sy + 4, p('#ffe9f4', '#54488e'))
    // Two stalls.
    for (const [i, x0] of [w * (upright(f) ? 0.06 : 0.13), w * (upright(f) ? 0.55 : 0.6)].entries()) {
      const x = round(x0)
      const [bw, up] = [round(w * (upright(f) ? 0.4 : 0.27)), round(62 * k)]
      const foot = base - round(4 * k)
      box(g, p('#2c1838', '#0e0a28'), x + 3, foot - up + 12, bw - 6, up - 34 * k)
      for (const q of [x + 2, x + bw - 5]) { box(g, '#140b24', q - 1, foot - up, 5, up); box(g, p('#c88a5a', '#2c2458'), q, foot - up, 3, up); box(g, p('#8a5a4a', '#1c163e'), q + 2, foot - up, 1, up) }
      // What is on the shelf and on the counter: tapes in the one, bombs and bottles in the other.
      const top = foot - round(24 * k)
      const shelf = foot - round(41 * k)
      box(g, p('#8a5a4a', '#231b4a'), x + 6, shelf, bw - 12, 2)
      for (let q = x + 9, n = 0; q < x + bw - 13; n++) {
        const c = LAMP[(n * 3 + i) % LAMPS]!
        const dim = p(c, '#2a2256')
        if (i === 0) { box(g, '#140b24', q - 1, shelf - 7, 9, 7); box(g, dim, q, shelf - 6, 7, 5); box(g, p('#fff4de', '#3c3270'), q + 1, shelf - 5, 5, 2); q += 10 + (n % 3 === 2 ? 5 : 0) }
        else { const l = 5 + (n % 3) * 2; box(g, '#140b24', q - 1, shelf - l - 3, 6, l + 3); box(g, dim, q, shelf - l, 4, l); box(g, p('#fff4de', '#3c3270'), q, shelf - l, 1, l - 1); box(g, p('#c88a5a', '#2c2458'), q + 1, shelf - l - 2, 2, 2); q += 9 }
      }
      box(g, '#140b24', x, top - 1, bw, round(25 * k))
      for (let q = 0; q < bw - 2; q++) box(g, q % 9 === 0 ? p('#5a3040', '#120e30') : q % 9 === 1 ? p('#c87a5a', '#2c2458') : p('#94503f', '#1c163e'), x + 1 + q, top + 3, 1, round(24 * k) - 4)
      box(g, p('#ffc890', '#3c3270'), x, top, bw, 2)
      box(g, p('#a8604a', '#231b4a'), x, top + 2, bw)
      for (let q = 0; q < 5; q++) {
        const at = x + round(bw * (0.1 + q * 0.085))
        if (i === 1) { if (q > 3) continue; for (let j = 0; j < 7; j++) { const l = round(Math.sqrt(12.6 - (j - 3) ** 2)); box(g, p(j < 3 ? '#4a3c74' : '#2a1c48', '#17123c'), at + q * 2 - l, top - 7 + j, l * 2) } box(g, p('#fff4de', '#3c3270'), at + q * 2 - 1, top - 6); box(g, p('#ff8a3d', '#2c2458'), at + q * 2 + 1, top - 9, 1, 2) }
        else { box(g, '#140b24', at + q * 3 - 1, top - 6, 10, 6); box(g, p(LAMP[(q + 2) % LAMPS]!, '#2a2256'), at + q * 3, top - 5, 8, 5); box(g, p('#2a1838', '#120e30'), at + q * 3 + 2, top - 3, 4, 2) }
      }
      // The awning, cut in scallops.
      const [a, b] = i ? ['#5a5ae0', '#f4f0ff'] : ['#ff4a7a', '#fff4de']
      const deep = round(15 * k)
      for (let q = -5; q < bw + 5; q++) {
        const s = floor((q + 5) / 9)
        const hang = deep + round(Math.sqrt(max(0, 20 - (((q + 5) % 9) - 4) ** 2)))
        box(g, '#140b24', x + q, foot - up - 7, 1, hang + 2)
        box(g, s % 2 ? p(b, '#332a62') : p(a, '#241c50'), x + q, foot - up - 6, 1, hang)
        for (let j = 0; j < hang; j++) if (dither(x + q, j, (j - deep * 0.5) / deep)) box(g, s % 2 ? p('#c8a0b8', '#261e50') : p(i ? '#3c3aa8' : '#b02c5c', '#1a1440'), x + q, foot - up - 6 + j)
        box(g, p('#ffffff', '#4a4080'), x + q, foot - up - 6)
      }
    }
  })
}
/** What one lamp shows of it: the lit sheet, thinning out in a checker round it, over the unlit one. */
function pool(f: FinaleFrame, i: number): Canvas {
  const { x, y } = lampAt(f, i)
  const r = round(f.w * (upright(f) ? 0.34 : 0.21))
  return layer(f, `market.pool${i}`, r * 2 + 1, r * 3 + 1, (g) => {
    const all = stalls(f, true)
    g.fillStyle = '#000'
    for (let j = 0; j <= r * 3; j++) for (let q = 0; q <= r * 2; q++) {
      const d = Math.hypot(q - r, (j - r) / (j > r ? 1.7 : 0.9)) / r
      if (d < 1 && dither(x - r + q + 400, y - r + j + 400, (1 - d) * 2.1)) g.fillRect(q, j, 1, 1)
    }
    g.globalCompositeOperation = 'source-in'
    g.drawImage(all, x - r, y - r, r * 2 + 1, r * 3 + 1, 0, 0, r * 2 + 1, r * 3 + 1)
    g.globalCompositeOperation = 'source-over'
  })
}
const LIT_FROM = 0.7
const EACH = 0.25
function market(g: G, f: FinaleFrame) {
  const { w } = f
  const k = size(f)
  const base = ground(f)
  const t = f.reduced ? 99 : f.t
  const lit = clamp(floor((t - LIT_FROM) / EACH) + 1, 0, LAMPS)
  g.drawImage(stalls(f, false), 0, 0)
  for (let i = 0; i < lit; i++) { const { x, y } = lampAt(f, i); const c = pool(f, i); const r = (c.width - 1) / 2; g.drawImage(c, x - r, y - r) }
  // The sign comes on with the middle one, all of it at once.
  if (lit > 3) { const { x, y, w: sw, h } = signAt(f); g.drawImage(stalls(f, true), x, y, sw, h, x, y, sw, h) }
  // The cord, and them on it. One that has just come on is white for as long as it takes to see it.
  for (let x = 0; x < w; x++) {
    const u = (x / w - 0.09) / 0.82
    const y = lampAt(f, 0).y + sin((((u * 6) % 1) + 1) % 1 * PI) * 5 - 7 * k
    box(g, '#0c0718', x, y)
  }
  for (let i = 0; i < LAMPS; i++) {
    const { x, y } = lampAt(f, i)
    const on = i < lit
    const new_ = on && t - LIT_FROM - i * EACH < 0.12
    const c = LAMP[i]!
    if (on) shine(g, x, y, round(20 * k), new_ ? '#ffffff' : c, new_ ? 0.9 : 0.5)
    const [a, b] = [round(6 * k), round(7 * k)]
    box(g, '#0c0718', x, y - b - 4, 1, 4)
    for (let j = -b; j <= b; j++) {
      const l = round(Math.sqrt(1 - (j / (b + 0.6)) ** 2) * a)
      box(g, '#0c0718', x - l - 1, y + j, l * 2 + 3)
      box(g, new_ ? '#ffffff' : on ? c : '#2a2256', x - l, y + j, l * 2 + 1)
      if (on && !new_) box(g, Math.abs(j) < b - 2 ? '#fff4de' : c, x - floor(l * 0.45), y + j, floor(l * 0.9) + 1)
      if (j % 4 === 0) box(g, on ? '#a03a4a' : '#17123c', x - l, y + j, l * 2 + 1)
    }
    box(g, '#0c0718', x - 3, y - b - 1, 7, 2); box(g, '#0c0718', x - 3, y + b, 7, 2)
    box(g, on ? c : '#2a2256', x, y + b + 2, 1, round(4 * k))
  }
  // Whose they are. He hears them come, looks along the row, and then up at the last.
  const look = lit >= LAMPS && t > LIT_FROM + LAMPS * EACH + 0.3 ? 'up' : lit > 2 ? 'left' : 'down'
  const vx = lampAt(f, LAMPS - 1).x - round((upright(f) ? 26 : 30) * k)
  const vy = base + round(1 * k)
  const hour: Hour = lit >= LAMPS - 1 ? 'lamp' : 'unlit'
  for (let q = -10 * k; q < 10 * k; q++) box(g, '#180e28', vx + q, vy, 1, 2)
  lay(g, vendor(hour, look, k), vx, vy)
  // Something with wings has found the fourth already.
  if (!f.reduced && lit > 4) for (let i = 0; i < 2; i++) {
    const { x, y } = lampAt(f, 3 + i * 2)
    const a = floor(f.time * 8) * 0.6 + i * 3
    const up = floor(f.time * 8) % 2
    const [mx, my] = [x + Math.cos(a) * 13 * k, y + sin(a * 1.3) * 8 * k]
    box(g, '#fff4de', mx - 1, my - up); box(g, '#fff4de', mx + 1, my - up); box(g, '#8a6a7a', mx, my)
  }
}

// ---- 4: 20:33 ----------------------------------------------------------------------------------------------------
/** The front of his house: planks, eaves, the door open on the light, and the step. */
function front(f: FinaleFrame): Canvas {
  return layer(f, 'keeper.front', f.w, f.h, (g, w, h) => {
    const base = ground(f)
    const k = size(f)
    const at = (u: number) => w / 2 + u * k
    const eave = base - round(128 * k)
    // Planks, one by one, each its own shade.
    for (let i = 0, x = -4; x < w; i++) {
      const l = round((11 + speck(i, 71) * 6) * k)
      const c = ['#2a1c4a', '#241844', '#30204e'][floor(speck(i, 72) * 3)]!
      box(g, c, x, eave, l, h)
      for (let y = eave; y < base; y++) { const d = dither(x + 1, y, (y - eave) / (base - eave) * 0.5); if (d) for (let q = 0; q < l; q += 4) box(g, '#1c1338', x + q, y) }
      box(g, '#140c2a', x + l - 1, eave, 1, h)
      box(g, '#43306a', x, eave, 1, h)
      for (let n = 0; n < 5; n++) { const y = eave + 8 + speck(i, 73 + n) * (base - eave); box(g, '#1a1134', x + 2 + speck(i, 80 + n) * (l - 6), y, 1, 3 + speck(i, 90 + n) * 9) }
      box(g, '#6a58a0', x + round(l / 2), eave + round(12 * k)); box(g, '#6a58a0', x + round(l / 2), base - round(14 * k))
      x += l
    }
    // The roof over it, in shingles, the sky's last light along each row's edge.
    for (let j = 0, y = eave; y > -12; j++, y -= round(9 * k)) for (let i = -1; i < w / (10 * k) + 1; i++) {
      const x = round((i + (j % 2) * 0.5) * 11 * k)
      const l = round(10 * k)
      const c = ['#1c1440', '#201746', '#18113a'][floor(speck(i + 40, j + 7) * 3)]!
      box(g, '#0e0922', x - 1, y - round(9 * k), l + 2, round(11 * k))
      box(g, c, x, y - round(9 * k), l, round(9 * k))
      box(g, '#2a2054', x, y - round(9 * k), 1, round(9 * k))
      // (Round at the lower end, each of them.)
      for (const [q, n] of [[0, 4], [1, 2], [2, 1]] as const) for (const a of [x + q, x + l - 1 - q]) { box(g, '#0e0922', a, y - n, 1, n); box(g, j ? '#3a2c68' : '#6a4a8a', a, y - n - 1) }
      box(g, j ? '#3a2c68' : '#6a4a8a', x + 3, y - 1, l - 6)
    }
    for (let q = 0; q < 7 * k; q++) for (let x = q & 1; x < w; x += 2) box(g, '#0e0922', x, eave + 1 + q)
    // The window: two cups on the sill, one of them dusty.
    const [vx, vy] = [at(-96), base - round(86 * k)]
    if (vx > 4) {
      box(g, '#120a24', vx - 3, vy - 3, round(38 * k), round(34 * k)); box(g, '#5a4488', vx - 2, vy - 2, round(36 * k), 1); box(g, '#5a4488', vx - 2, vy - 2, 1, round(32 * k))
      box(g, '#c87a3c', vx, vy, round(32 * k), round(28 * k)); for (let y = 0; y < 28 * k; y++) for (let x = 0; x < 32 * k; x++) if (dither(x, y, 1 - y / (30 * k))) box(g, '#8a4a44', vx + x, vy + y)
      box(g, '#1a1030', vx + round(15 * k), vy, 2, round(28 * k)); box(g, '#1a1030', vx, vy + round(13 * k), round(32 * k), 2)
      for (const [q, c] of [[7, '#3a1c38'], [21, '#6a4a5a']] as const) { box(g, c, vx + round(q * k), vy + round(21 * k), round(6 * k), round(7 * k)); box(g, c, vx + round((q + 6) * k), vy + round(23 * k), 2, 3) }
      box(g, '#120a24', vx - 5, vy + round(28 * k), round(42 * k), 4); box(g, '#6a4a8a', vx - 5, vy + round(28 * k), round(42 * k))
    }
    // The door: a tall yellow light with a frame round it.
    const [dx, dw, dh] = [round(at(-25)), round(50 * k), round(100 * k)]
    const top = base - round(9 * k) - dh
    box(g, '#0e0820', dx - 6, top - 6, dw + 12, dh + 8)
    box(g, '#5a3a5c', dx - 5, top - 5, dw + 10, dh + 5)
    box(g, '#ffb060', dx - 5, top - 5, dw + 10); box(g, '#9a5a5a', dx - 5, top - 5, 1, dh + 5)
    box(g, '#1a0e24', dx - 1, top - 1, dw + 2, dh + 1)
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) { const v = y / dh; box(g, dither(x, y, v * 1.5 - 0.5) ? '#ffc04a' : dither(x + 1, y + 2, 0.35 - v) ? '#ffc04a' : '#ffe08a', dx + x, top + y) }
    // Inside: the corner of a table, and on it what he came home for on Tuesday.
    const ty = top + round(56 * k)
    box(g, '#c87a3c', dx, ty, round(21 * k), 2); box(g, '#8a4a34', dx, ty + 2, round(20 * k), 2); box(g, '#8a4a34', dx + round(15 * k), ty + 4, 2, round(40 * k)); box(g, '#ffb03f', dx + round(4 * k), ty + 5, round(9 * k), round(30 * k))
    for (let j = 0; j < 6 * k; j++) { const l = round(6.6 * k * Math.sqrt(1 - (j / (6.6 * k)) ** 2)); box(g, j < 1 ? '#fff4de' : '#5a7ad8', dx + round(9 * k) - l, ty - round(6 * k) + j, l * 2) }
    box(g, '#ff8a3d', dx + round(4 * k), ty - round(6 * k), round(10 * k)); for (let q = 0; q < 8 * k; q++) box(g, '#8a5a6a', dx + round(12 * k) + q * 0.5, ty - round(6 * k) - q)
    // The door itself, swung in, and a hook with his coat.
    box(g, '#a85a34', dx + dw - round(7 * k), top, round(7 * k), dh); box(g, '#d8823c', dx + dw - round(7 * k), top, 1, dh); box(g, '#6a3428', dx + dw - round(4 * k), top + round(52 * k), 2, 3)
    // The step, and the grass before it.
    box(g, '#0e0820', dx - round(22 * k), base - round(9 * k) - 1, dw + round(44 * k), round(11 * k))
    box(g, '#6a4a6a', dx - round(21 * k), base - round(9 * k), dw + round(42 * k), round(10 * k)); box(g, '#ffc87a', dx - 2, base - round(9 * k), dw + 4); box(g, '#9a6a7a', dx - round(21 * k), base - round(9 * k), round(20 * k)); box(g, '#9a6a7a', dx + dw + 2, base - round(9 * k), round(19 * k))
    for (let q = 0; q < dw + 42 * k; q += round(17 * k)) box(g, '#4a3054', dx - round(21 * k) + q, base - round(8 * k), 1, round(8 * k))
    wash(g, w, base + 1, h, ['#1c1a3e', '#12102c', '#0c0a20'])
    // The door's light on the ground, as wide as it can get.
    for (let y = base + 1; y < h; y++) { const s = (y - base) * 1.1; for (let x = dx - s; x < dx + dw + s; x++) if (dither(floor(x) + 400, y, 0.8 - (y - base) / (60 * k))) box(g, '#a8683c', x, y) }
    for (let x = 0; x < w; x += 2) { const l = 2 + floor(speck(x, 91) * 5); const near = Math.abs(x - w / 2) < 46 * k; if (near && speck(x, 92) < 0.7) continue; box(g, near ? '#ffb060' : '#3a3468', x, base + 1 - l, 1, l + 2) }
    // His staff by the door, and the stone at the top of it.
    const px = round(at(38))
    for (let q = 0; q < 74 * k; q++) box(g, q % 9 ? '#8a7ab0' : '#5a4a80', px, base - q, 2)
    box(g, '#0e0820', px - 3, base - round(81 * k), 9, 9); box(g, HOT, px - 2, base - round(80 * k), 7, 7); box(g, '#ffd0ea', px - 1, base - round(79 * k), 2, 2)
    // What he goes round with the scythe: a dial, that has been right once a day all week.
    const sx = round(at(upright(f) ? 72 : 104))
    if (sx < w - 12) { box(g, '#0e0820', sx - 7, base - round(20 * k), 15, round(22 * k)); box(g, '#4a4078', sx - 5, base - round(18 * k), 11, round(19 * k)); box(g, '#6a5a9a', sx - 9, base - round(22 * k), 19, 4); box(g, '#a898d8', sx - 9, base - round(22 * k), 19); for (let q = 0; q < 9; q++) box(g, '#8a7ab8', sx - 3 + q * 0.7, base - round(22 * k) - 9 + q, max(1, round(8 - q * 0.8) - 1)) }
  })
}
const WRITES = 2.1
function keep(g: G, f: FinaleFrame) {
  const { w } = f
  const k = size(f)
  const base = ground(f)
  const t = f.reduced ? 99 : f.t
  g.drawImage(front(f), 0, 0)
  const step = base - round(9 * k)
  const kx = round(w / 2 + 4 * k)
  // The lantern on the step: he likes to see what he writes.
  const lx = kx - round(24 * k)
  const beat = f.reduced ? 0 : floor(f.time * 6)
  shine(g, lx, step - 6 * k, round((speck(beat, 4) > 0.7 ? 19 : 20) * k), '#ffd98a', 0.4)
  box(g, '#1a0e24', lx - 4 * k, step - 13 * k, round(8 * k), round(13 * k)); box(g, '#ffe9a0', lx - 2.6 * k, step - 10 * k, round(5.2 * k), round(7 * k)); box(g, '#ffffff', lx - 1, step - (speck(beat, 5) > 0.5 ? 8 : 7) * k, 2, round(4 * k)); box(g, '#1a0e24', lx - 2 * k, step - 16 * k, round(4 * k), 1); box(g, '#1a0e24', lx - 2.6 * k, step - 15 * k, 1, 3); box(g, '#1a0e24', lx + 2 * k, step - 15 * k, 1, 3)
  // The last of the line; then the pencil lies still, and he looks at what he has written about.
  const writes = t < WRITES
  lay(g, keeper(writes ? 'write' : 'up', writes ? ((floor(t * 7) % 2) as 0 | 1) : 0, k), kx, base)
  lay(g, cat(t > WRITES + 0.6 ? 'up' : 'in', !f.reduced && f.time % 2.6 < 0.5 ? 1 : 0, k), kx - round(47 * k), base)
}

export const COAST: Record<string, (g: G, f: FinaleFrame) => void> = { 'sun.beach': beach, 'sun.market': market, 'sun.keeper': keep }
/** Their large sheets, to be painted one at a time while the picture before is still up. */
export const COAST_SHEETS: Record<string, (f: FinaleFrame) => Array<() => void>> = {
  'sun.beach': f => [0, 1, 2, 3, 4, 5].map(n => () => { evening(f, beachH(f) + 6, n); if (n < 2) { dunes(f, beachH(f), n > 0); sand(f, ground(f), fireAt(f), n > 0) } }),
  'sun.market': f => [() => { stalls(f, false) }, () => { stalls(f, true) }, ...Array.from({ length: LAMPS }, (_, i) => () => { pool(f, i) })],
  'sun.keeper': f => [() => { front(f) }],
}
