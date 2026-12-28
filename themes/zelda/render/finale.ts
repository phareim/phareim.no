/**
 * The ending's pictures (`MapDef.finale` in `../world/understory.ts`, played by `../engine/finale.ts`): one function a
 * name, each drawing one frame of `f.w` × `f.h` px of its own grid, wide on a desk and narrow and tall on a phone. The first three
 * are one move of the camera, upward: the shelves let go, the tapes and everybody on them rise past the sheets the wood
 * is made of, and out over its crowns, whose lamps light as they pass. Then the one with the hat, the two sisters, what
 * is left of the sky, and the iron. Under reduced motion (`f.reduced`) each stands still at its best moment. The people are
 * cut in `finaleFigures.ts`. Comes with the lazy chunk.
 */
import { drawText, textWidth } from '../../base/pixel/font'
import { dither, INK, speck, type Canvas } from './foes/cutout'
import { alma, BUST, flipped, GENT, gent, HAND, hand, HUES, ironOpen, mossa, voice, VOICE, type Look } from './finaleFigures'
import { BACK, heroBack } from './finaleHero'
import type { FinaleFrame, FinalePainter, G } from './pics'
import { makeCanvas, silhouette, sprite } from './sheet'
import { keptMap, onForget } from '../../base/pixel/kept'

const HOT = '#ff2fa0'
const COOL = '#2ff3ff'
const CREAM = '#fff4de'
const { round, floor, min, max, sin, cos, abs, PI } = Math
const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v))
const ease = (k: number) => { k = clamp(k); return k * k * (3 - 2 * k) }

/** Sheets of the scenery, painted once for a size of screen; only the last size's are kept. */
let size = ''
const kept = keptMap<string, Canvas>()
function layer(f: FinaleFrame, name: string, w: number, h: number, paint: (g: G, w: number, h: number) => void): Canvas {
  const now = `${f.w}x${f.h}`
  if (now !== size) { kept.clear(); size = now }
  let c = kept.get(name)
  if (!c) { c = makeCanvas(w, h); paint(c.getContext('2d') as G, w, h); kept.set(name, c) }
  return c
}
const box = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(round(x), round(y), w, h) }

/** Rows of colours that run into one another in a checker, top to bottom. */
function wash(g: G, w: number, y0: number, y1: number, inks: string[]) {
  for (let y = y0; y < y1; y++) {
    const k = ((y - y0) / (y1 - y0)) * (inks.length - 1)
    const i = min(inks.length - 2, floor(k))
    box(g, inks[i]!, 0, y, w)
    g.fillStyle = inks[i + 1]!
    for (let x = 0; x < 4; x++) if (dither(x, y, k - i)) for (let q = x; q < w; q += 4) g.fillRect(q, y, 1, 1)
  }
}
/** Light with nothing round about it: a disc that thins out in a checker. */
function glow(g: G, x: number, y: number, r: number, c: string, a = 1, flat = 1) {
  x = round(x); y = round(y)
  g.fillStyle = c
  g.globalAlpha = a
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const d = Math.hypot(i, j / flat) / r
    if (d < 1 && dither(x + i, y + j, (1 - d) * 0.75)) g.fillRect(x + i, y + j, 1, 1)
  }
  g.globalAlpha = 1
}
const glows = keptMap<string, Canvas>()
/** The same, made once and laid on (a lamp in every tree would be too many to work out each frame). */
function shine(g: G, x: number, y: number, r: number, c: string, a = 1) {
  const key = `${r}${c}`
  let s = glows.get(key)
  if (!s) { s = makeCanvas(r * 2 + 1, r * 2 + 1); glow(s.getContext('2d') as G, r, r, r, c); glows.set(key, s) }
  g.globalAlpha = a
  g.drawImage(s, round(x) - r, round(y) - r)
  g.globalAlpha = 1
}

/** Brown tape on its way up: a ribbon from (x, y) down, turning over as it goes, one face lit. */
function tape(g: G, x: number, y: number, len: number, t: number, seed: number, wide = 3, bright = true) {
  for (let i = 0; i < len; i += 2) {
    const sway = sin(i / 17 + seed * 2.1 - t * 2.4) * (2 + i * 0.05) + sin(i / 41 + seed) * i * 0.06
    const turn = sin(i / 11 + seed * 5 + t * 1.7)
    const w = max(1, round(abs(turn) * wide))
    const px = round(x + sway - w / 2)
    g.fillStyle = turn > 0 ? (bright ? '#8a5a3c' : '#4a3040') : bright ? '#4a2c24' : '#2a1c34'
    g.fillRect(px, round(y + i), w, 2)
    if (turn > 0.75) { g.fillStyle = bright ? '#ffd2a0' : '#7a5a78'; g.fillRect(px, round(y + i), 1, 2) }
  }
}
/** What is on it, let out: the wave of a voice down the air under it, wide where it speaks up. */
function said(g: G, x: number, y: number, len: number, t: number, seed: number, hue: number) {
  const [hi, mid, low] = HUES[hue]!
  for (let i = 0; i < len; i += 2) {
    const k = i / len
    const x0 = x + sin(i / 23 + seed - t * 2) * (1 + i * 0.09)
    const amp = abs(sin(i * 0.31 + seed * 3 - t * 9) * sin(i * 0.083 + seed - t * 3)) * (1 - k) * 7
    g.fillStyle = k < 0.25 ? hi : k < 0.6 ? mid : low
    if (k > 0.7 && (i >> 1) % 2) continue
    g.fillRect(round(x0 - amp), round(y + i), max(1, round(amp * 2)), 1)
  }
}
/** A cassette, small, in one of six labels. */
const LABELS = ['#e8dcc8', '#ff8a3d', '#7dffb8', '#ffd23f', '#cfc6ff', '#ffb0d0']
function cassette(g: G, x: number, y: number, n: number, lit = true) {
  x = round(x); y = round(y)
  box(g, INK, x - 1, y - 1, 11, 8)
  box(g, lit ? '#4a3a6a' : '#2a1f4a', x, y, 9, 6)
  box(g, lit ? LABELS[n % 6]! : '#6a5a7a', x + 1, y + 1, 7, 2)
  box(g, INK, x + 2, y + 4)
  box(g, INK, x + 6, y + 4)
}
/** One of them on the way up, trailing what they said. */
function goer(g: G, x: number, y: number, i: number, t: number, len: number, up = i % 3 === 0) {
  said(g, x, y - 4, len, t, i * 1.7, i % 5)
  g.drawImage(voice((i * 7) % VOICE.kinds, i % 5, up), round(x) - VOICE.x, round(y) - VOICE.y)
}
/** A sprite of the game's, its feet at (x, y). */
const small = (g: G, name: string, x: number, y: number) => { const s = sprite(name); g.drawImage(s, round(x - s.width / 2), round(y - s.height)) }

// ---- 1: the shelves let go ---------------------------------------------------------------------------------------
const CELL = { w: 13, h: 12 }
function shelves(g: G, f: FinaleFrame) {
  const { w, h } = f
  const t = f.reduced ? 3.1 : f.t
  // The camera waits for the first of them, and then goes with them.
  const cam = f.reduced ? h * 0.22 : ease((t - 2.3) / 3.6) * h * 1.15
  const base = h - 50
  const mid = floor(w / 2)
  box(g, '#0d0a1c', 0, 0, w, h)
  const wall = layer(f, 'wall', w, CELL.h * 4, (c, W, H) => {
    box(c, '#1c1030', 0, 0, W, H)
    for (let y = 0; y < H; y += CELL.h) { box(c, '#6a4432', 0, y + CELL.h - 3, W, 2); box(c, '#a8787a', 0, y + CELL.h - 3, W); box(c, '#0b0616', 0, y + CELL.h - 1, W) }
    for (let x = mid % (CELL.w * 5); x < W; x += CELL.w * 5) { box(c, '#3a2438', x - 2, 0, 3, H); box(c, '#7a4a5c', x - 2, 0, 1, H) }
  })
  const from = floor((base - cam) % (CELL.h * 4)) - CELL.h * 4
  for (let y = from; y < h; y += CELL.h * 4) if (y < base + cam) g.drawImage(wall, 0, y + 0)
  // Every tape in its place, till the word has got to it: from the machine outward.
  const out: [number, number, number, number][] = []
  const rows = Math.ceil((h * 2.3) / CELL.h)
  for (let r = 0; r < rows; r++) {
    const y = base + cam - (r + 1) * CELL.h + 3
    for (let q = -Math.ceil(mid / CELL.w); q <= mid / CELL.w; q++) {
      const n = floor(speck(q + 50, r) * 97)
      const x = mid + q * CELL.w - 4
      // (Some have been lent. Nobody brings them back.)
      if (n % 11 === 0) continue
      const go = 0.75 + Math.hypot(q * 1.1, r) * 0.09 + speck(r, q + 9) * 0.55
      const k = t - go
      if (k < 0) {
        if (y < -8 || y > h) continue
        const near = k > -0.3 && !f.reduced ? (floor(t * 24) % 2) : 0
        cassette(g, x + near, y, n, k > -0.35)
        box(g, k > -0.35 ? '#ffffff' : HOT, x + 4, y + 4)
      } else {
        // (Where it stood: what is left of its light, going out.)
        if (y > -8 && y < h && k < 0.5) { box(g, HUES[n % 5]![k < 0.12 ? 0 : k < 0.28 ? 1 : 2], x + round(k * 6), y + 1 + round(k * 3), 9 - round(k * 12), 5 - round(k * 6)) }
        if (speck(r + 7, q * 3) < 0.36) out.push([x + 4 + sin(k * 3 + n) * k * 5, y - k * k * 34 - k * 14, n, k])
      }
    }
  }
  // Two stacks nearer to us, out of the light: the room goes on.
  const side = layer(f, 'side', 46, CELL.h * 4 + 4, (c, W, H) => {
    box(c, '#0f0920', 0, 0, W - 3, H); box(c, '#3a2444', W - 4, 0, 1, H); box(c, '#c98576', W - 3, 0, 2, H)
    for (let q = 0; q < H; q += 26) { box(c, '#2a1836', 0, q, W - 4, 3); for (let x = 3; x < W - 14; x += 12) if (speck(x, q) > 0.25) { box(c, '#1c1238', x, q + 9, 10, 15); box(c, '#3a2c5a', x + 1, q + 12, 8, 3); box(c, HOT, x + 4, q + 18, 1) } }
  })
  const out2 = w < 260 ? -26 : -4
  for (let y = floor((cam * 1.35) % side.height) - side.height; y < h; y += side.height) {
    g.drawImage(side, out2, y)
    g.save(); g.translate(w - out2, y); g.scale(-1, 1); g.drawImage(side, 0, 0); g.restore()
  }
  // The light they go into.
  if (t > 0.7) {
    const k = clamp((t - 0.7) / 1.6)
    for (let y = 0; y < h; y++) {
      const half = (10 + (h - y) * 0.16) * k
      g.fillStyle = y % 2 ? COOL : HOT
      g.globalAlpha = 0.1 * k
      g.fillRect(round(mid - half), y, round(half * 2), 1)
      g.fillRect(round(mid - half * 0.55), y, round(half * 1.1), 1)
    }
    g.globalAlpha = 1
  }
  for (const [x, y, n, k] of out) if (y > -90 && y < h + 10) tape(g, x, y + 5, min(80, k * 60), t, n)
  for (const [x, y, n] of out) if (y > -9 && y < h) cassette(g, x - 4, y, n)
  // And who was on them.
  for (let i = 0; i < 16; i++) {
    const k = t - 1.7 - i * 0.2
    if (k < 0) continue
    const x = mid + (speck(i, 3) - 0.5) * min(w * 0.86, 330) + sin(t * 1.3 + i) * 5
    goer(g, x, base + cam - 14 - speck(i, 8) * h * 0.6 - k * k * 16 - k * 26, i, t, min(90, k * 60))
  }
  // The floor, and three of them on it, and none of them very big.
  const y = base + cam
  if (y < h + 20) {
    box(g, INK, 0, y, w, h)
    box(g, '#c98576', 0, y, w)
    box(g, '#2a1f4a', 0, y + 1, w, 9)
    box(g, '#1c1030', 0, y + 10, w, 90)
    glow(g, mid, y + 6, 46, t < 0.7 ? HOT : COOL, 0.7, 0.28)
    small(g, `fourtrack_${floor(t * 6) % 2}`, mid, y + 1)
    small(g, 'hero_up_0', mid - 4, y + 22)
    small(g, 'mossa_0', mid - 25, y + 19)
    small(g, 'alma_0', mid + 18, y + 19)
  }
  // Dark till it starts; the picture before was white.
  if (t < 0.5 && !f.reduced) { g.globalAlpha = 1 - t * 2; box(g, CREAM, 0, 0, w, h); g.globalAlpha = 1 }
}

// ---- 2: up through the sheets ------------------------------------------------------------------------------------
/** What the wood is made of, from the shelves up: each a sheet as thick as a room. */
const PLIES: { name: string; body: string; dark: string; draw(g: G, w: number, y: number, h: number): void }[] = [
  { name: 'crowns', body: '#1c4a3a', dark: '#0d2a2c', draw(g, w, y, h) { // the ground: grass, and what grows down out of it
    for (let x = 0; x < w; x += 2) box(g, x % 6 ? '#2a8a5a' : '#7dffb8', x, y - 1 - floor(speck(x, 1) * 5), 1, 6)
    for (let i = 0; i < w / 9; i++) { let x = i * 9 + speck(i, 2) * 8; for (let q = 0; q < h * (0.4 + speck(i, 5) * 0.5); q++) { x += sin(q / 5 + i) * 0.7; box(g, q < 12 ? '#8a5a3c' : '#5a3a34', x, y + 6 + q, q < 14 ? 2 : 1) } }
  } },
  { name: 'litter', body: '#4a2c3a', dark: '#2a1828', draw(g, w, y, h) { // printed leaves, in three inks not quite in line
    for (let i = 0; i < (w * h) / 95; i++) {
      const [x, yy] = [speck(i, 1) * w, y + 3 + speck(i, 2) * (h - 10)]
      const c = ['#ff8a3d', '#c8405c', '#ffd23f', '#8a5a3c', '#e8607a'][i % 5]!
      for (let q = -3; q <= 3; q++) { const l = 2 - (abs(q) >> 1); const sx = i % 2 ? q : -q; box(g, '#2a1828', x + sx + 1, yy + q + 1, l * 2); box(g, c, x + sx - l + 1, yy + q, l * 2); box(g, '#2a1828', x + sx, yy + q) }
    }
  } },
  { name: 'card', body: '#b8845a', dark: '#5c3c38', draw(g, w, y, h) { // cardboard: a wave between two liners, twice
    for (const y0 of [y + 4, y + h / 2 + 1]) {
      const H = h / 2 - 7
      box(g, '#4a2c30', 0, y0, w, H)
      for (let x = 0; x < w; x++) { const v = round((sin(x / 4.2) * 0.5 + 0.5) * (H - 5)); box(g, '#e0b080', x, y0 + v, 1, 3); box(g, '#8a5a44', x, y0 + v + 3, 1, 2) }
    }
    for (let x = 6; x < w; x += 58) { box(g, '#8a5a44', x, y + h / 2 - 1, 20, 1); box(g, '#8a5a44', x + 26, y + h / 2 - 1, 6, 1) }
  } },
  { name: 'tissue', body: '#d890a8', dark: '#6a3a6a', draw(g, w, y, h) { // tissue, and the lamps behind it
    for (let i = 0; i * 47 < w + 40; i++) { const x = i * 47 + 12; glow(g, x, y + h / 2, 30, '#ffd23f', 1); glow(g, x, y + h / 2, 15, '#fff4c8', 1); box(g, '#ffffff', x - 1, y + h / 2 - 3, 3, 6) }
    for (let i = 0; i < w / 5; i++) { const x = speck(i, 4) * w; for (let q = 0; q < h; q += 1) if (speck(i, q >> 3) > 0.4) box(g, i % 2 ? '#ffc8d8' : '#b0688c', x + sin(q / 9 + i) * 3, y + q) }
  } },
  { name: 'wound', body: '#3a2430', dark: '#1c1024', draw(g, w, y, h) { // tape, wound so tight that it is ground
    for (let q = 2; q < h; q += 2) { box(g, q % 6 ? '#54342e' : '#8a5a44', 0, y + q, w); for (let i = 0; i < w / 50; i++) box(g, '#c98576', speck(i, q) * w, y + q, 5 + speck(q, i) * 14) }
    for (let i = 0; i * 96 < w + 60; i++) { const x = i * 96 + 26; const r = floor(h * 0.36); for (let j = -r; j <= r; j++) { const l = round(Math.sqrt(r * r - j * j)); box(g, abs(j) < r - 1 ? '#1c1030' : CREAM, x - l, y + h / 2 + j, l * 2); box(g, CREAM, x - l, y + h / 2 + j); box(g, CREAM, x + l, y + h / 2 + j) } for (let a = 0; a < 6; a++) box(g, COOL, x + cos(a * 1.047) * r * 0.5 - 1, y + h / 2 + sin(a * 1.047) * r * 0.5 - 1, 3, 3) }
  } },
  { name: 'cuttings', body: '#5a2a5c', dark: '#2a1440', draw(g, w, y, h) { // everything that was ever cut out
    for (let i = 0; i < (w * h) / 60; i++) box(g, [HOT, COOL, '#b98cff', '#fff4ff', '#8a1c66', '#1c7a96'][i % 6]!, speck(i, 1) * w, y + 2 + speck(i, 2) * (h - 4), 3 + floor(speck(i, 3) * 13), 1 + (i % 2))
  } },
  { name: 'roof', body: '#23184a', dark: '#120b28', draw(g, w, y, h) { // the machine's own roof, and its empty shelves
    for (let q = 0; q < h; q += CELL.h) { box(g, '#6a4432', 0, y + q + 9, w, 2); box(g, '#a8787a', 0, y + q + 9, w); for (let x = 5; x < w; x += CELL.w) box(g, '#120b28', x, y + q + 1, 10, 7) }
  } },
]
/** The torn hole through them: how far its edges are from the middle at a height. */
const torn = (y: number, side: number, seed: number) => sin(y / 23 + seed) * 7 + sin(y / 9 + side * 2 + seed) * 3 + speck(floor(y / 3), side + seed) * 4
const GAP = 9
function stack(f: FinaleFrame, far: boolean): Canvas {
  const H = max(78, round(f.h * 0.3))
  return layer(f, far ? 'far' : 'near', f.w, PLIES.length * H, (g, w) => {
    const mid = w / 2
    const open = min(w * 0.33, 116) * (far ? 0.7 : 1)
    PLIES.forEach((p, i) => {
      const y = i * H
      const end = y + H - GAP
      box(g, p.body, 0, y, w, H - GAP)
      p.draw(g, w, y, H - GAP)
      // (Farther in: the same sheet with less light on it.)
      if (far) { g.globalAlpha = 0.62; box(g, p.dark, 0, y, w, H - GAP); g.globalAlpha = 1 }
      box(g, INK, 0, end - 1, w, 1)
      for (let q = -6; q < H - GAP; q++) {
        const [l, r] = [round(mid - open - torn(y + q, 0, i * 9)), round(mid + open + torn(y + q, 1, i * 9))]
        g.clearRect(l, y + q, r - l, 1)
        // Cut edge, light on the one side of the hole and deep on the other.
        const c = far ? '#a8787a' : CREAM
        if (q >= 0) { box(g, c, l - 1, y + q, 2); box(g, far ? p.dark : '#c98576', l + 1, y + q, 2); box(g, c, r, y + q, 2); box(g, far ? p.dark : HOT, r - 2, y + q, 2) }
      }
      const [l, r] = [round(mid - open - torn(y, 0, i * 9)), round(mid + open + torn(y, 1, i * 9))]
      if (i) { box(g, far ? '#a8787a' : CREAM, 0, y, l); box(g, far ? '#a8787a' : CREAM, r + 1, y, w - r) }
    })
  })
}
/** The lamps on the edges, by their ply: which side, and how far down it. */
const LAMPS = PLIES.map((_, i) => ({ side: i % 2 ? 1 : -1, at: 0.42 + speck(i, 6) * 0.3 }))
function sheets(g: G, f: FinaleFrame) {
  const { w, h } = f
  const near = stack(f, false)
  const far = stack(f, true)
  const top = near.height - h
  const k = f.reduced ? 0.6 : ease(f.t / 11)
  const cam = top * (1 - k) - (k > 0.985 && !f.reduced ? 0 : 0)
  const t = f.reduced ? 5 : f.t
  const mid = w / 2
  wash(g, w, 0, h, k > 0.7 ? ['#8a2c6a', '#54259e', '#23184a', '#120b28'] : ['#2a1f5a', '#1c1040', '#120b28'])
  // Behind it all, others.
  for (let i = 0; i < 26; i++) tape(g, mid + (speck(i, 21) - 0.5) * w * 0.5, ((speck(i, 22) * (h + 200) - t * (26 + speck(i, 23) * 20)) % (h + 200) + h + 200) % (h + 200) - 120, 70 + speck(i, 24) * 60, t, i, 3, false)
  g.drawImage(far, 0, -round(cam * 0.82 + (near.height - h) * 0.09))
  for (let y = 0; y < h; y += 2) { g.globalAlpha = 0.12; box(g, y % 4 ? HOT : COOL, mid - 34 - y * 0.05, y, round(68 + y * 0.1)); g.globalAlpha = 1 }
  // The middle of the stream: people, and what they are on, faster than we are.
  const run = h + 190
  for (let i = 0; i < 20; i++) {
    const x = mid + (speck(i, 31) - 0.5) * min(w * 0.6, 190) + sin(t * 1.1 + i * 2) * 6
    const y = ((speck(i, 32) * run - t * (40 + speck(i, 33) * 34)) % run + run) % run - 100
    tape(g, x, y, 60 + speck(i, 34) * 70, t, i + 60)
    cassette(g, x - 4, y - 6, i * 5)
  }
  g.drawImage(near, 0, -round(cam))
  const H = near.height / PLIES.length
  const open = min(w * 0.33, 116)
  LAMPS.forEach((l, i) => {
    const yy = i * H + H * l.at
    const y = yy - cam
    if (y < -30 || y > h + 40) return
    const x = mid + l.side * (open + torn(yy, l.side > 0 ? 1 : 0, i * 9) - 5)
    // It lights as they go by.
    lamp(g, x, y, y > h * 0.3 || f.reduced, t, i)
  })
  for (let i = 0; i < 15; i++) {
    const x = mid + (speck(i, 41) - 0.5) * min(w * 0.68, 210) + sin(t * 0.9 + i * 3) * 8
    const y = ((((i * 0.618) % 1) * run - t * (54 + speck(i, 43) * 26)) % run + run) % run - 60
    goer(g, x, y, i, t, 74)
  }
  // (The next picture is large: one sheet of it a frame, while there is time.)
  if (f.t > 2) { const next = RIDGES.findIndex((_, i) => !kept.has(`ridge${i}`)); if (next >= 0) ridge(f, next) }
  if (f.t < 0.35 && !f.reduced) { g.globalAlpha = 1 - f.t / 0.35; box(g, '#0d0a1c', 0, 0, w, h); g.globalAlpha = 1 }
}
function lamp(g: G, x: number, y: number, on: boolean, t: number, seed: number) {
  x = round(x); y = round(y)
  if (on) { shine(g, x, y, 22, '#ff8a3d', 0.5); shine(g, x, y, 11, '#ffd23f', 0.8 + 0.2 * sin(t * 7 + seed)) }
  box(g, INK, x - 3, y - 5, 7, 10)
  box(g, on ? '#ffd23f' : '#3a2c50', x - 2, y - 3, 5, 6)
  box(g, on ? '#ffffff' : '#54427a', x - 1, y - 2, 2, 4)
  box(g, '#c98576', x - 2, y - 5, 5, 1)
  box(g, '#c98576', x, y - 9, 1, 4)
}

// ---- 3: over the crowns ------------------------------------------------------------------------------------------
/** The heads of a row of trees from in front: round ones and pointed ones; how high they stand at x. */
function crownsAt(seed: number, big: number) {
  const heads: [number, number, number, boolean][] = []
  for (let x = -30, i = 0; x < 620; i++) {
    const r = big * (0.7 + speck(i, seed) * 0.6)
    heads.push([x, r, speck(i, seed + 1) * big * 0.7, speck(i, seed + 2) < 0.36])
    x += r * (0.9 + speck(i, seed + 3) * 0.7)
  }
  return (x: number) => {
    let y = 0
    for (const [cx, r, up, sharp] of heads) {
      const d = abs(x - cx)
      if (d >= r) continue
      y = max(y, up + (sharp ? (r * 0.62 - d) * 2.6 + (floor(d / 2) % 3) * 1.3 : Math.sqrt(r * r - d * d)))
    }
    return y
  }
}
const RIDGES = [
  { at: 0.60, big: 10, lit: '#c8507a', body: '#8a2c6a', deep: '#6a2060', edge: '#ffb090', move: 0.12 },
  { at: 0.655, big: 15, lit: '#6a3a90', body: '#4a2478', deep: '#38185c', edge: '#ff8ab0', move: 0.25 },
  { at: 0.73, big: 21, lit: '#2f5a8a', body: '#23386c', deep: '#1a2450', edge: '#e0a0c0', move: 0.45 },
  { at: 0.82, big: 28, lit: '#1f7a6a', body: '#174a52', deep: '#10303c', edge: '#f0c0a0', move: 0.75 },
  { at: 0.94, big: 36, lit: '#14504c', body: '#0f2a38', deep: '#0b1626', edge: CREAM, move: 1.15 },
]
const TOPS = RIDGES.map((r, i) => crownsAt(i * 10 + 3, r.big))
function ridge(f: FinaleFrame, i: number): Canvas {
  const r = RIDGES[i]!
  const top = TOPS[i]!
  const mid = f.w / 2
  return layer(f, `ridge${i}`, f.w, f.h, (c, W, H) => {
    const under = crownsAt(i * 10 + 7, r.big * 0.7)
    const line = H * r.at
    for (let x = 0; x < W; x++) {
      const y = round(line - top(x))
      box(c, r.body, x, y, 1, H - y)
      // Light on the side the sun is on, printed in a screen; the next heads down stand out of the dark.
      const slope = top(x + 1) - top(x - 1)
      const lit = (x < W / 2 ? slope < 0 : slope > 0) || abs(slope) < 1
      for (let q = 0; q < r.big * 1.1; q++) if (lit && dither(x, y + q, 0.75 - q / r.big)) box(c, r.lit, x, y + q)
      const y2 = round(line + r.big * 0.55 - under(x) * 0.8)
      box(c, r.deep, x, y2, 1, H - y2)
      for (let q = 0; q < r.big * 0.5; q++) if (dither(x, y2 + q, 0.5 - q / r.big)) box(c, r.body, x, y2 + q)
    }
    // Cut out by hand: the edge of the paper, lit.
    for (let x = 0; x < W; x++) { const [a, b] = [round(line - top(x)), round(line - top(x + 1))]; box(c, r.edge, x, min(a, b) - 1, 1, abs(a - b) + 1) }
    if (i === 3) for (let j = -7; j <= 7; j++) { const l = round(Math.sqrt(49 - j * j) * 3.2); box(c, abs(j) > 5 ? CREAM : '#ffffff', mid - l, H * 0.76 + j, l * 2); box(c, CREAM, mid - l - 2, H * 0.76 + j, 2); box(c, HOT, mid + l, H * 0.76 + j, 2) }
  })
}
/** The sky at the hour that will not pass, and the sun in it, half down (`free`: at night, then, and no sun but a moon). */
function sky(g: G, f: FinaleFrame, w: number, h: number, sunY: number, free = false, big = 0.24) {
  g.drawImage(layer(f, `sky${free}${w}${h}`, w, h, (c, W, H) => {
    wash(c, W, 0, round(H * 0.68), free ? ['#0b0a24', '#141040', '#2a1f6a', '#54259e', '#8a3a8a'] : ['#1a1048', '#3a1c78', '#7a2486', '#d03a7a', '#ff7a4a', '#ffc04a'])
    box(c, '#54259e', 0, H * 0.68, W, H)
    for (let i = 0; i < (W * H) / (free ? 420 : 900); i++) { const y = speck(i, 2) ** 1.6 * H * 0.5; box(c, i % 5 ? '#cfc6ff' : '#ffffff', speck(i, 1) * W, y); if (i % 17 === 0) { const x = floor(speck(i, 1) * W); box(c, '#ffffff', x - 1, y, 3); box(c, '#ffffff', x, floor(y) - 1, 1, 3) } }
    const [x, r] = [round(W * 0.5), round(min(W * 0.3, H * big))]
    if (free) { const [mx, my, mr] = [round(W * 0.7), round(H * 0.2), 13]; for (let j = -mr; j <= mr; j++) for (let i = -mr; i <= mr; i++) if (i * i + j * j < mr * mr && (i + 6) ** 2 + (j + 3) ** 2 > mr * mr * 0.8) box(c, '#fff4c8', mx + i, my + j); return }
    glow(c, x, sunY, round(r * 1.75), '#ffe08a', 0.55)
    for (let j = -r; j <= r; j++) {
      // The bands it is cut in, wider the lower they are.
      const k = (j + r) / (2 * r)
      if (k > 0.42 && (j + 400) % 9 < 1 + floor(k * 5)) continue
      const l = floor(Math.sqrt(r * r - j * j))
      for (let i = -l; i < l; i++) box(c, dither(i + 400, j + 400, k * 1.5 - 0.25) ? (k > 0.6 ? HOT : '#ff8a3d') : '#ffe9a0', x + i, sunY + j)
      box(c, CREAM, x - l - 1, sunY + j, 2); box(c, CREAM, x + l - 1, sunY + j, 2)
    }
  }), 0, 0)
}
function crowns(g: G, f: FinaleFrame) {
  const { w, h } = f
  const t = f.reduced ? 4.6 : f.t
  const mid = w / 2
  const rise = (1 - ease(t / 3.2)) * h * 0.26
  sky(g, f, w, h, round(h * 0.47))
  // Bands of cloud across the sun, cut from the same sky.
  for (let i = 0; i < 6; i++) { const y = h * (0.2 + i * 0.065); const x = ((speck(i, 7) * w * 1.4 + t * (2 + i)) % (w * 1.4)) - w * 0.2; const l = w * (0.12 + speck(i, 8) * 0.22); box(g, i % 2 ? '#ff9a5a' : '#c8407a', x, y, round(l), 2); box(g, i % 2 ? '#c8407a' : '#7a2486', x + 5, y + 2, round(l * 0.8), 1) }
  const hole = { x: mid, y: h * 0.76 + rise * 0.6 }
  /** Where the i-th of them is at `k` seconds out of the ground: up, and then every way there is. */
  const path = (i: number, k: number) => {
    const s = max(0, k) / 3.4
    const way = (speck(i, 51) - 0.5) * 2
    return { x: hole.x + way * w * 0.62 * s ** 1.7 + sin(k * 1.4 + i) * 5, y: hole.y - h * (0.5 + speck(i, 52) * 0.42) * (1 - (1 - min(1.25, s)) ** 2 * 1) - k * 4 }
  }
  RIDGES.forEach((r, i) => {
    const top = TOPS[i]!
    const oy = rise * r.move
    if (i === 3) { // out of the hole at the Heads
      const k = clamp(t / 0.9)
      for (let y = 0; y < hole.y; y++) {
        const half = 7 + ((hole.y - y) / h) ** 1.4 * w * 0.22
        const a = 0.34 * k * (y / hole.y)
        g.globalAlpha = a; box(g, y % 2 ? '#ffd2ec' : COOL, hole.x - half, y, round(half * 2))
        g.globalAlpha = a * 0.9; box(g, CREAM, hole.x - half * 0.4, y, round(half * 0.8))
      }
      g.globalAlpha = 1
      for (let q = 0; q < 46; q++) {
        const start = q * 0.17 - 1.4
        const k2 = t - start
        if (k2 < 0) continue
        // (After a while up there one of them is a point of light among the others.)
        const life = f.reduced ? k2 % 4.4 : k2
        const p = path(q, life)
        if (life > 4.6) { const tw = f.reduced ? 1 : floor(t * 5 + q) % 4; box(g, HUES[q % 5]![0], p.x, max(5, p.y), 1 + (tw ? 0 : 1), 1 + (tw ? 0 : 1)); continue }
        for (let b = 2; b < 40; b++) { const e = path(q, life - b * 0.035); if (life - b * 0.035 < 0) break; if (b > 26 && b % 2) continue; const c = HUES[q % 5]!; const a = abs(sin(b * 0.8 + q - t * 9)) * (1 - b / 40) * 4; box(g, c[b < 9 ? 0 : b < 22 ? 1 : 2]!, e.x - a / 2, e.y, max(1, round(a)), 2) }
        if (q % 2 === 0) g.drawImage(voice((q * 7) % VOICE.kinds, q % 5, q % 3 === 0), round(p.x) - VOICE.x, round(p.y) - VOICE.y + 6)
        else cassette(g, p.x - 4, p.y - 3, q * 5)
      }
    }
    g.drawImage(ridge(f, i), 0, round(oy))
    // Their lamps: each lights when the first of them have come over it.
    for (let q = 0; q < 5 + i * 2; q++) {
      const x = ((q + 0.2 + speck(q, i + 70) * 0.7) / (5 + i * 2)) * w
      const y = h * r.at - top(x) * (0.55 - speck(q, i + 80) * 0.5) + oy + (i > 2 ? 6 : 1)
      const on = t > 1.1 + (abs(x - mid) / w) * 4.4 + (4 - i) * 0.16 + speck(q, i) * 0.4
      if (i > 2) lamp(g, x, y, on, t, q)
      else { if (on) { shine(g, x, y, 5 + i * 3, '#ff8a3d', 0.7); box(g, '#fff4c8', x - 1, y - 1, 2 + (i >> 1), 2 + (i >> 1)) } else box(g, INK, x, y) }
    }
  })
  if (f.t < 0.4 && !f.reduced) { g.globalAlpha = 1 - f.t / 0.4; box(g, CREAM, 0, 0, w, h); g.globalAlpha = 1 }
}

// ---- the room afterwards -----------------------------------------------------------------------------------------
/** Empty shelves, a shaft of the light from above, and dust in it. `x`: where it falls. */
function emptied(g: G, f: FinaleFrame, x: number, floorY: number) {
  const { w, h } = f
  g.drawImage(layer(f, 'emptied', w, h, (c, W, H) => {
    wash(c, W, 0, H, ['#1c1040', '#2a1a54', '#1c1240'])
    for (let y = floorY % 26; y < floorY - 4; y += 26) {
      for (let q = 6; q < W; q += 44) { box(c, '#130c2c', q, y + 3, 39, 19); box(c, '#0d0820', q, y + 3, 39, 4); if (speck(q, y) < 0.3) { const px = q + 6 + speck(y, q) * 22; box(c, '#54427a', px, y + 16, 9, 6); box(c, '#8a7aa8', px + 1, y + 17, 7, 2) } }
      box(c, '#5a3a44', 0, y + 22, W, 3); box(c, '#a8787a', 0, y + 22, W); box(c, INK, 0, y + 25, W)
    }
    for (let q = 2; q < W; q += 44) { box(c, '#3a2444', q - 1, 0, 4, floorY); box(c, '#7a4a6c', q - 1, 0, 1, floorY) }
    box(c, '#2a1f4a', 0, floorY, W, H)
    box(c, CREAM, 0, floorY, W)
    box(c, '#3a2c64', 0, floorY + 1, W, 4)
  }), 0, 0)
  for (let y = 0; y < h; y++) {
    const half = 26 + y * 0.2
    g.globalAlpha = 0.13
    box(g, y % 2 ? '#ffd2a0' : '#ffb0d0', x - half, y, round(half * 2))
    box(g, '#fff4de', x - half * 0.6, y, round(half * 1.2))
  }
  g.globalAlpha = 1
  const t = f.reduced ? 4 : f.t
  for (let i = 0; i < 26; i++) { const y = ((speck(i, 61) * h + t * (3 + speck(i, 62) * 5)) % h); box(g, i % 3 ? '#ffe8c8' : '#ff8ab0', x + (speck(i, 63) - 0.5) * 90 + sin(t * 0.7 + i) * 5, y) }
}

// ---- 4: the one with the hat -------------------------------------------------------------------------------------
function hat(g: G, f: FinaleFrame) {
  const { w, h } = f
  const t = f.reduced ? 1.9 : f.t
  const floorY = h - 66
  const mid = w / 2
  emptied(g, f, mid + min(40, w * 0.12), floorY)
  // The last of the others, going.
  const slim = w < 260
  for (let i = 0; i < 7; i++) goer(g, slim ? w * (0.06 + speck(i, 91) * 0.3) : w * (i % 2 ? 0.05 + speck(i, 91) * 0.4 : 0.86 + speck(i, 91) * 0.12), ((speck(i, 92) * (h + 200) - t * 36) % (h + 200) + h + 200) % (h + 200) - 110, i + 3, t, 60)
  const x = slim ? w * 0.58 : mid - min(66, w * 0.17)
  const a = alma('still')
  // (Mossa sees what is not on the end of his chain, and looks down. Alma does not.)
  const look = t < 2.4 ? 'up' : 'down'
  const m = mossa(look)
  const y = h - 36 - BUST.h
  // He has come down again by a yard, for this. Then he goes up.
  const away = f.reduced ? 0 : ease((t - 3.6) / 3) * (h + 80)
  const come = f.reduced ? 1 : ease(t / 0.9)
  // (On a phone he is over their heads; there is no room beside them.)
  const gx = slim ? w * 0.68 : mid + min(74, w * 0.31)
  const gy = (slim ? h - 44 - BUST.h : h - 62) - GENT.h - away + (1 - come) * -40 + sin(t * 1.6) * 2
  tape(g, gx - 4, gy + 92, h - gy, t, 5, 5)
  tape(g, gx + 8, gy + 96, h - gy, t, 9, 4)
  said(g, gx + 2, gy + 100, 80, t, 4, 2)
  shine(g, gx, gy + 40, 46, '#7dffb8', 0.35)
  const k = t < 1.2 ? 0 : t < 1.65 ? 1 : t < 3 ? 2 : t < 3.4 ? 1 : 0
  g.drawImage(gent(k as 0 | 1 | 2), round(gx - 36), round(gy))
  // They stand with their backs to the shelves, near us, and look at him.
  const lean = f.reduced ? 0 : round(ease((t - 0.8) / 1.2) * 2)
  g.drawImage(flipped(`mossa.${look}`, m), round(x - BUST.w * 0.5 - (slim ? 76 : 54)), y + 8)
  g.drawImage(a, round(x - BUST.w * 0.42) + lean, y + 2)
  // And past them, to somebody who is nearer than either.
  g.drawImage(heroBack(), round(slim ? -30 : max(-14, x - 176)), h - (slim ? 100 : 104))
  box(g, INK, 0, h - 40, w, 40)
}

// ---- 5, 6: the two of them ---------------------------------------------------------------------------------------
/** Who says the line that is up, and how both look while it is said. */
function looks(f: FinaleFrame): [Look, Look] {
  const line = f.s.dialog?.lines[f.s.dialog.line] ?? ''
  const typing = !!f.s.dialog && f.s.dialog.chars < line.length && (f.reduced || floor(f.time * 7) % 2 === 0)
  const who = line.split(':')[0]
  const n = f.s.dialog?.line ?? 0
  if (f.picture === 'sisters') {
    const rest: [Look, Look][] = [['still', 'still'], ['still', 'still'], ['smile', 'still'], ['still', 'smile'], ['still', 'down']]
    const [a, m] = rest[min(4, n)]!
    return [who === 'ALMA' && typing ? 'talk' : a, who === 'MOSSA' && typing ? 'talk' : m]
  }
  return [who === 'ALMA' && typing ? 'talk' : 'up', who === 'MOSSA' && typing ? 'talk' : 'up']
}
/**
 * A phone held upright: the frame is filled with them, the older low and near on the left, the taller behind her to the
 * right, the one before the other and both cut by the edge. (Mossa is on the left of him with the hat as well.)
 */
function close(g: G, f: FinaleFrame, a: Look, m: Look, x: number, y: number, dy: number, apart = 0) {
  const { h } = f
  const breath = f.reduced ? 0 : round(sin(f.t * 1.5) * 0.7)
  g.drawImage(flipped(`alma.${a}.tall`, alma(a, BUST.tall)), round(x + 32 + apart), y + breath)
  g.drawImage(flipped(`mossa.${m}.tall`, mossa(m, BUST.tall)), round(x - 18 - apart), y + dy - breath)
  box(g, INK, 0, h - 26, f.w, 26)
}
/** `near`: how much closer than arm's length; `low`: how far down they stand, for what is over them to be seen. */
function pair(g: G, f: FinaleFrame, a: Look, m: Look, near = 0, low = 0) {
  const { w, h } = f
  const gap = min(150, w * 0.52)
  const breath = f.reduced ? 0 : round(sin(f.t * 1.5) * 0.7)
  const y = h - 36 - BUST.h + low
  g.drawImage(mossa(m), round(w / 2 + gap / 2 - 64 - near), y + 4 - breath)
  g.drawImage(alma(a), round(w / 2 - gap / 2 - 56 + near), y - 4 + breath)
  // (Under the words the coats go on.)
  box(g, INK, 0, h - 40, w, 40)
}
function sisters(g: G, f: FinaleFrame) {
  emptied(g, f, f.w / 2, f.h - 60)
  const [a, m] = looks(f)
  if (upright(f)) return close(g, f, a, m, f.w / 2 - 65, round(f.h / 3) - 40, min(56, round(f.h * 0.2)), f.reduced ? 0 : round((1 - ease(f.t / 1.4)) * 8))
  pair(g, f, a, m, f.reduced ? 6 : ease(f.t / 1.4) * 6)
}
/** Up through the hole the light comes in by: what is, or is not, in the sky. */
function king(g: G, f: FinaleFrame) {
  const { w, h } = f
  const free = !!f.s.flags['item:prism']
  const up = !free && !f.s.flags.boss
  emptied(g, f, w / 2, f.h - 60)
  // The hole is torn through every sheet; each a little less of it.
  const tall = upright(f)
  const W = round(tall ? w * 0.92 : min(w * 0.62, 210))
  const H = round(min(h * 0.36, 116))
  const x0 = round((w - W) / 2)
  const y0 = tall ? 16 : 22
  // Its edges, from the sheet nearest us to the one the sky is behind.
  const half = (q: number, side: number, n: number) => {
    const v = (q - H / 2) / (H / 2 + n * 4)
    return abs(v) >= 1 ? 0 : round(Math.sqrt(1 - abs(v) ** 2.6) * (W / 2 + n * 5) + (sin(q / 6 + n * 2 + side * 4) + sin(q / 2.3 + n)) * 1.4 + speck(q >> 1, side + n * 7) * 2 - 3)
  }
  const inks = ['#c98576', '#2a1840', CREAM, '#5a2a5c', '#a8787a', '#3a2444', CREAM]
  for (let n = 6; n >= 1; n--) for (let q = -n * 4; q < H + n * 4; q++) { const [l, r] = [half(q, 1, n), half(q, 2, n)]; if (l) { box(g, INK, w / 2 - l - 1, y0 + q + 1, l + r + 2); box(g, inks[n]!, w / 2 - l, y0 + q, l + r) } }
  g.save()
  g.beginPath()
  for (let q = 0; q < H; q++) { const [l, r] = [half(q, 1, 0), half(q, 2, 0)]; g.rect(round(w / 2 - l), y0 + q, l + r, 1) }
  g.clip()
  g.translate(x0, y0)
  sky(g, f, W, H, round(H * 0.5), free, 0.42)
  if (up) crowned(g, W / 2, H * 0.94, f)
  const top = TOPS[0]!
  for (let x = 0; x < W; x++) { const y = round(H * 0.86 - top(x)); box(g, '#1a1440', x, y, 1, H); box(g, '#ff8ab0', x, y - 1) }
  for (let i = 0; i < 6; i++) { const x = W * (0.14 + i * 0.145); shine(g, x, H * 0.86 - 2, 6, '#ff8a3d', 0.8); box(g, '#fff4c8', x - 1, H * 0.86 - 3, 2, 2) }
  g.restore()
  const [a, m] = looks(f)
  if (tall) close(g, f, a, m, w / 2 - 65, y0 + H - 6, 14, 20)
  else pair(g, f, a, m, -min(22, w * 0.05), clamp(y0 + H + 10 - (h - 36 - BUST.h), 0, 44))
  // Between them, with his back to us and the hole's light on his hair: he whom they are both looking at.
  g.drawImage(heroBack(), round(w / 2 - BACK.w / 2 + 1), round(max(h - (tall ? 126 : 112), y0 + H * 0.92)))
  box(g, INK, 0, h - (tall ? 26 : 40), w, 40)
}
/** The King, far off and black against it, who has not been told that he was sent. */
function crowned(g: G, x: number, y: number, f: FinaleFrame) {
  const c = silhouette('king_0', '#1a0c30')
  const j = f.reduced ? 0 : floor(f.time * 9) % 3
  g.drawImage(silhouette('king_0', HOT), round(x - c.width / 2) - 1, round(y - c.height))
  g.drawImage(silhouette('king_0', COOL), round(x - c.width / 2) + 1, round(y - c.height))
  g.drawImage(c, round(x - c.width / 2), round(y - c.height))
  g.drawImage(silhouette('king_0', '#ffd23f'), 0, 0, c.width, 6, round(x - c.width / 2), round(y - c.height), c.width, 6)
  for (let i = 0; i < 6; i++) box(g, i % 2 ? HOT : COOL, x - 14 + speck(i, j) * 22, y - c.height * (0.2 + i * 0.12), 6)
}

// ---- 7: the iron -------------------------------------------------------------------------------------------------
const ALL_DECKS = ['deck.whisper', 'deck.grove', 'deck.troll', 'deck.leader', 'deck.label', 'deck.window', 'deck.reel', 'deck.understory'] as const

/** Diegetic keepsakes on the `THIS SIDE UP` crate, earned by what the player actually finished. */
function keepsakes(g: G, flags: Record<string, boolean>, lx: number, rx: number, px: number, cy: number) {
  // All 8 tape decks heard: a neat stack of eight colour-labelled cassettes on the crate's left edge.
  if (ALL_DECKS.every(id => flags[id] === true)) {
    box(g, '#5c3424', lx - 1, cy + 2, 14, 2)
    for (let i = 0; i < 8; i++) {
      const y = cy - 1 - i * 2
      const ox = (i & 1) ? 1 : 0
      box(g, INK, lx + ox - 1, y - 1, 13, 3)
      box(g, '#3b2c5c', lx + ox, y, 11, 2)
      box(g, LABELS[i % LABELS.length]!, lx + ox + 1, y, 6, 1)
      box(g, CREAM, lx + ox + 8, y, 2, 1)
    }
  }
  // 30/30 Monster Book: leather-bound field tome with gold corner clasp and a hanging gold bookmark ribbon.
  if (flags['book.complete']) {
    box(g, '#5c3424', rx - 1, cy + 2, 18, 2)
    box(g, INK, rx - 1, cy - 8, 18, 11)
    box(g, '#6a2248', rx, cy - 7, 16, 6)
    box(g, '#a83c72', rx + 1, cy - 7, 14, 1)
    box(g, '#ffd23f', rx + 2, cy - 5, 3, 2)
    box(g, '#ffd23f', rx + 12, cy - 6, 2, 2)
    box(g, CREAM, rx + 1, cy - 1, 14, 2)
    box(g, '#c8b28e', rx + 1, cy, 14, 1)
    // Gold ribbon bookmark draped over the crate's front lip.
    box(g, INK, rx + 6, cy + 1, 4, 6)
    box(g, '#ffd23f', rx + 7, cy + 1, 2, 5)
    box(g, '#fff4c8', rx + 7, cy + 1, 1, 3)
  }
  // Folio's 5 pages sewn: the six-sided yellow pencil resting flat beside the iron.
  if (flags['got:folio:heartPiece']) {
    const py = cy + 6
    box(g, '#5c3424', px + 1, py + 3, 21, 1)
    box(g, INK, px - 1, py - 1, 24, 5)
    box(g, '#ff78bc', px, py, 3, 3)
    box(g, '#cfc6ff', px + 3, py, 2, 3)
    box(g, '#ffd23f', px + 5, py, 13, 1)
    box(g, '#e8a83a', px + 5, py + 1, 13, 1)
    box(g, '#b87224', px + 5, py + 2, 13, 1)
    box(g, '#f5c3a8', px + 18, py, 2, 3)
    box(g, '#f5c3a8', px + 20, py + 1, 1, 1)
    box(g, '#1a1030', px + 21, py + 1, 1, 1)
  }
}

function ironed(g: G, f: FinaleFrame) {
  const { w, h } = f
  const t = f.reduced ? 3 : f.t
  const mid = w / 2
  emptied(g, f, mid, h - 60)
  const y = round(h * 0.5 - (h < 240 ? 42 : 30))
  shine(g, mid - 8, y + 58, 80, '#ff8a3d', 0.5)
  // A crate; what it says on it has been true all along.
  const cy = y + 72
  box(g, INK, mid - 91, cy - 1, 182, h)
  box(g, '#a8662a', mid - 90, cy, 180, h)
  box(g, '#ffd98a', mid - 90, cy, 180)
  for (let q = 16; q < h; q += 17) { box(g, '#5c3424', mid - 90, cy + q, 180, 2); box(g, '#c8863a', mid - 90, cy + q + 2, 180) }
  for (let i = 0; i < 60; i++) box(g, '#8a4c24', mid - 88 + speck(i, 1) * 168, cy + 3 + speck(i, 2) * (h - cy), 8)
  const mark = 'THIS SIDE UP'
  drawText(g, mark, round(mid - textWidth(mark) / 2), cy + 22, '#5c3424')
  g.drawImage(ironOpen(), round(mid - 70), y)
  keepsakes(g, f.s.flags, round(mid - 85), round(mid + 64), round(mid + 43), cy)
  // Steam: it says something too.
  steam(g, mid - 36, y + 50, 74, t)
}

/** The same on a phone held upright: near enough to smell it, the crate two boards high, and nobody has waited to be asked. */
function helped(g: G, f: FinaleFrame) {
  const { w, h } = f
  const t = f.reduced ? 3 : f.t
  const mid = w / 2
  emptied(g, f, mid, h - 60)
  const y = round(min(h * 0.52, h - 150))
  shine(g, mid, y + 56, 88, '#ff8a3d', 0.55)
  const cy = y + 70
  const low = cy + 46
  box(g, INK, 0, cy - 1, w, 49)
  for (const [at, c] of [[cy, '#a8662a'], [cy + 23, '#96582a']] as const) { box(g, c, 0, at, w, 22); box(g, '#ffd98a', 0, at, w); box(g, '#5c3424', 0, at + 21, w, 2) }
  for (let i = 0; i < 40; i++) box(g, '#8a4c24', speck(i, 1) * w, cy + 3 + speck(i, 2) * 40, 8)
  for (const x of [5, w - 8]) for (const at of [cy + 7, cy + 32]) { box(g, '#2a1428', x, at, 3, 3); box(g, '#ffd2a0', x, at) }
  const mark = 'THIS SIDE UP'
  drawText(g, mark, round(mid - textWidth(mark) / 2), cy + 31, '#5c3424')
  for (let q = 0; q < h - low; q++) box(g, q < 5 ? '#0b0616' : '#171034', 0, low + q, w)
  g.drawImage(ironOpen(), round(mid - 64), y)
  keepsakes(g, f.s.flags, 7, max(round(mid + 46), w - 21), min(w - 30, round(mid + 20)), cy)
  steam(g, mid - 30, y + 50, min(170, y + 40), t)
  const reach = f.reduced ? 1 : ease((t - 1.1) / 1)
  const shy = f.reduced ? 1 : ease((t - 1.7) / 0.9)
  g.drawImage(hand(true), round(-HAND.w + reach * (mid - 8 - 26)), y + 46)
  g.drawImage(flipped('hand.0', hand(false)), round(w - shy * (w - mid - 8 - 28)), y + 58)
}
function steam(g: G, x: number, y: number, high: number, t: number) {
  for (let i = 0; i < 5; i++) for (let q = 0; q < high; q += 2) {
    const k = q / high
    const at = x + i * 13 + sin(q / 9 + i * 2 - t * 2.2) * (1 + k * 9)
    if (dither(round(at), q + i, (1 - k) * 0.95)) box(g, k < 0.4 ? '#fff4de' : '#ffc8a8', at, y - q, k < 0.5 ? 3 : 2, 2)
  }
}

/** Higher than a page: these are framed for it, and painted larger (`paintFinale`). */
const upright = (f: { w: number; h: number }) => f.h > f.w * 1.5
const NEAR = new Set(['sisters', 'king', 'iron'])
const PICTURES: Record<string, (g: G, f: FinaleFrame) => void> = { shelves, sheets, crowns, hat, sisters, king, iron: (g, f) => (upright(f) ? helped : ironed)(g, f) }
let plate: Canvas | null = null
onForget(() => { plate = null })
/** Where the grid's pixels are small (a phone's whole screen in single points), a picture is painted at half size or less and laid on larger. */
export const paintFinale: FinalePainter = (g, f) => {
  const paint = PICTURES[f.picture]
  const k = NEAR.has(f.picture) && upright(f) ? max(1, round(f.w / 130)) : max(1, floor(min(f.w / 180, f.h / 190)))
  if (!paint || k === 1) return paint?.(g, f)
  const [w, h] = [Math.ceil(f.w / k), Math.ceil(f.h / k)]
  if (!plate || plate.width !== w || plate.height !== h) plate = makeCanvas(w, h)
  const own = plate.getContext('2d') as G
  own.imageSmoothingEnabled = false
  paint(own, { ...f, w, h })
  const soft = g.imageSmoothingEnabled
  g.imageSmoothingEnabled = false
  g.drawImage(plate, 0, 0, w * k, h * k)
  g.imageSmoothingEnabled = soft
}
