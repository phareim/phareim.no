import type { GameState, Rect } from '../../types'
import { dither, hash, mix, noise, Pix } from '../paper/zones/under/pix'
import type { SideScene } from '../pics'
import { SIDE_PAD } from '../../engine/game'
import type { SideKit } from '../side'
import { onForget, watchInk } from '../../../base/pixel/kept'

/**
 * THE SPINE from the side: the edge of the page, cut open from the wood's floor to the dark under it, one tall picture
 * that three rooms look into. What a depth is made of (`BEDS`) is asked for by how far down the map it lies, never by
 * row, so the ladders and ledges may be moved without a line changing here. Two pictures at 32 px a tile, painted once
 * and kept: what is seen between the sheets, and the sheets' own cut ends, which are the walls and the floors. The rest
 * moves: the lamps, whoever walks behind the tissue, the light along the tape, and once it is over, what goes up.
 */

const P = 32
/** Tiles of picture past either side of the map, for the camera's lean. */
const MARGIN = 1

type Bed = 'litter' | 'board' | 'tissue' | 'tape' | 'dark'
/** From the top, as parts of the whole depth: where each begins, its cards, their lit edge, and the light in its gaps. */
const BEDS: ReadonlyArray<{ bed: Bed; from: number; cards: readonly string[]; edge: string; glow: string }> = [
  { bed: 'litter', from: 0, cards: ['#5a2f58', '#7a3f5c', '#3f3a66', '#8a4f4c', '#31505c'], edge: '#ffd9b0', glow: '#ff9a5c' },
  { bed: 'board', from: 0.25, cards: ['#7a5240', '#8c6048', '#6a4638', '#94694c'], edge: '#ffe0b0', glow: '#ffb45c' },
  { bed: 'tissue', from: 0.435, cards: ['#6a4a86', '#7a4a7c', '#54488c', '#8a5a86'], edge: '#ffe0f4', glow: '#ff7acc' },
  { bed: 'tape', from: 0.665, cards: ['#4a2c28', '#5c3a30', '#3c2424', '#6a4436'], edge: '#f0b88a', glow: '#ff8a4c' },
  { bed: 'dark', from: 0.845, cards: ['#1c1634', '#241c40', '#151028', '#2a2148'], edge: '#8a7ab8', glow: '#7dffb8' },
]
const bedAt = (u: number) => { let i = 0; while (i + 1 < BEDS.length && u >= BEDS[i + 1]!.from) i++; return BEDS[i]! }

/** A leaf as it was printed: its colour a little beside its outline, half of it in dots. */
function leaf(p: Pix, x: number, y: number, r: number, turn: number, c: string, line: string) {
  const at = (a: number, b: number) => [x + Math.cos(turn) * a - Math.sin(turn) * b, y + Math.sin(turn) * a + Math.cos(turn) * b] as const
  const shape = [at(-r, 0), at(-r * 0.5, -r * 0.46), at(r * 0.15, -r * 0.5), at(r, 0), at(r * 0.15, r * 0.5), at(-r * 0.5, r * 0.46)]
  p.poly(mix(c, '#0b0616', 0.45), shape.map(([a, b]) => [a + 2, b + 3] as const)).poly(c, shape)
  for (let i = -r * 0.6; i < r * 0.7; i += 3) for (let j = 1; j < r * 0.4; j += 3) { const [a, b] = at(i, j); p.r(mix(c, '#0b0616', 0.3), a, b, 1.5, 1.5) }
  const [a, b] = at(-r * 1.35, 0)
  const [d, e] = at(r * 0.8, 0)
  p.line(line, a, b, d, e)
  for (let i = -1; i < 3; i++) for (const s of [-1, 1]) { const [f, g] = at(i * r * 0.28, 0); const [k, l] = at(i * r * 0.28 + r * 0.22, s * r * 0.3); p.line(line, f, g, k, l) }
}

/** What is between the sheets. `lit`: every one of them, once it is over. */
function paintDeep(wide: number, tall: number, lit: boolean): Pix {
  const p = new Pix(wide, tall)
  const Y = (u: number) => Math.round(u * tall)
  p.r('#0a0716', 0, 0, wide, tall)
  const wash = (y0: number, y1: number, c: string, k0: number, k1: number, base: string) => {
    const steps = [0.12, 0.24, 0.38, 0.54, 0.72].map(q => mix(base, c, q))
    p.r(base, 0, y0, wide, y1 - y0)
    for (let y = y0; y < y1; y += 2) {
      const v = (k0 + (k1 - k0) * ((y - y0) / (y1 - y0))) * steps.length
      for (let x = 0; x < wide; x += 2) {
        const w = v + (noise(x, y, 90, 3) - 0.5) * 1.6
        const i = Math.min(4, Math.floor(w) - (dither(x >> 1, y >> 1, w - Math.floor(w)) ? 0 : 1))
        if (i >= 0) p.r(steps[i]!, x, y, 2, 2)
      }
    }
  }

  // LITTER. The dusk of the wood comes in at the top, between the leaves.
  const l1 = Y(BEDS[1]!.from)
  wash(0, l1, '#ff9a5c', lit ? 1.1 : 0.95, lit ? 0.8 : 0.3, '#2a1838')
  for (let i = 0; i < 7; i++) { const x = hash(i, 2) * wide; p.poly(mix('#2a1838', '#ffb46a', lit ? 0.62 : 0.46), [[x, 0], [x + 16 + hash(i, 3) * 20, 0], [x - 40, l1 * 0.72], [x - 66, l1 * 0.72]]) }
  const LEAVES = ['#c8485c', '#e0803c', '#7a3f8a', '#2f7a80', '#b03a80', '#4c4a9a']
  for (let row = 0; row < 6; row++) {
    const y = l1 * (0.04 + row * 0.158)
    const far = row / 6
    // A sheet of it, cut round its leaves along the lower edge.
    p.r(mix(BEDS[0]!.cards[row % 5]!, '#0b0616', 0.25), 0, y - 9, wide, 14).r(BEDS[0]!.edge, 0, y - 10, wide, 1)
    for (let i = 0; i * 23 < wide + 30; i++) {
      const v = hash(i, row, 7)
      const c = mix(LEAVES[Math.floor(v * 61) % 6]!, '#1a0f2c', 0.1 + far * 0.34 - (lit ? 0.15 : 0))
      leaf(p, i * 23 + v * 16, y + 2 + hash(i, row, 8) * 20, 10 + hash(i, row, 9) ** 2 * 20, hash(i, row, 10) * 3.1, c, mix(c, '#ffe0b0', 0.42))
    }
  }
  // Roots go down through all of it, and a good way into the board.
  for (const [x, w, len] of [[96, 9, 0.3], [212, 6, 0.24], [330, 11, 0.34], [452, 7, 0.27], [500, 5, 0.22]] as const) {
    let at = x
    for (let y = 0; y < len * tall; y++) {
      at += (noise(x, y, 26, 5) - 0.5) * 1.5
      const t = w * (1 - y / (len * tall)) ** 0.7 + 1
      p.r('#241230', at - t / 2, y, t, 1).r('#8a5058', at - t / 2, y)
      if (y % 47 === 20) p.line('#241230', at, y, at + (hash(y, x) - 0.5) * 60, y + 26, 2)
    }
  }

  // BOARD. Corrugated: flutes between liners, coarse and fine, and a carton's own face with its marks.
  const b1 = Y(BEDS[2]!.from)
  wash(l1, b1, '#ffb45c', lit ? 1 : 0.62, lit ? 0.9 : 0.4, '#2c1a24')
  const flute = (y: number, h: number, n: number, c: string) => {
    for (let x = 0; x < wide; x++) {
      const s = y + h / 2 + Math.sin((x / n) * Math.PI * 2) * (h / 2 - 3)
      p.r('#160c16', x, s + 2, 1, 5).r(c, x, s - 2, 1, 5).r(mix(c, '#ffe0b0', Math.cos((x / n) * Math.PI * 2) > 0.2 ? 0.7 : 0.25), x, s - 2, 1, 1)
    }
    for (const e of [y - 3, y + h - 3]) p.r('#160c16', 0, e + 6, wide, 3).r(c, 0, e, wide, 6).r('#ffe0b0', 0, e, wide, 1).r(mix(c, '#160c16', 0.4), 0, e + 4, wide, 2)
  }
  const bh = b1 - l1
  flute(l1 + bh * 0.04, 44, 52, '#94694c')
  flute(l1 + bh * 0.27, 17, 17, '#7a5240')
  flute(l1 + bh * 0.428, 30, 34, '#8c6048')
  const face = Math.round(l1 + bh * 0.56)
  p.r('#5c3c34', 0, face, wide, bh * 0.42).r('#ffe0b0', 0, face, wide, 1).r('#160c16', 0, face + bh * 0.42 - 3, wide, 3)
  for (let x = 0; x < wide; x += 7) if (hash(x, 3) > 0.4) p.r('#664238', x, face + 2, 2, bh * 0.42 - 6)
  const mark = lit ? '#ffb45c' : '#a86a44'
  for (let i = 0; i < 4; i++) {
    const x = 48 + i * 136
    const y = face + 20
    // This way up; keep it dry; it breaks; and a cassette.
    for (const o of [0, 26]) p.poly(mark, [[x + o, y + 16], [x + o + 10, y], [x + o + 20, y + 16]]).r(mark, x + o + 6, y + 14, 8, 24)
    p.r(mark, x, y + 42, 46, 3)
    const q = x + 64
    if (i % 2) { p.r(mark, q, y + 6, 44, 30).r('#5c3c34', q + 3, y + 9, 38, 24).r(mark, q + 8, y + 14, 28, 11).ell('#5c3c34', q + 14, y + 19, 4).ell('#5c3c34', q + 30, y + 19, 4) }
    else p.ell(mark, q + 20, y + 18, 20, 16).r('#5c3c34', q, y + 18, 42, 18).r(mark, q + 19, y + 16, 3, 22).r(mark, q + 13, y + 38, 9, 3)
  }

  // TISSUE. Three sheets of it with lamps behind, and pleats that the light comes through.
  const t1 = Y(BEDS[3]!.from)
  const th = t1 - b1
  p.r('#3a2050', 0, b1, wide, th)
  const lampAt = lampsOf(wide)
  for (let y = b1; y < t1; y += 2) for (let x = 0; x < wide; x += 2) {
    let v = lit ? 0.5 : 0.16
    for (const [lx, ly] of lampAt) v = Math.max(v, 1.12 - Math.hypot(x - lx, (y - b1 - ly * th) * 1.05) / 92)
    const pleat = Math.abs(((x + noise(x, y, 60, 9) * 16) % 26) - 13) / 13
    v += (pleat - 0.5) * 0.18
    const s = v * 5
    const i = Math.max(0, Math.min(5, Math.floor(s) + (dither(x >> 1, y >> 1, s - Math.floor(s)) ? 1 : 0)))
    p.r(['#3a2050', '#5c2f6c', '#94407c', '#d85c94', '#ff9a9c', '#ffe0b8'][i]!, x, y, 2, 2)
  }
  for (const [k, c] of [[0, '#ffd8f0'], [0.31, '#ffc0e0'], [0.7, '#ffd8f0']] as const) {
    const y = b1 + k * th
    if (!k) { p.r('#8a4a86', 0, y, wide, 3).r(c, 0, y, wide, 1); for (let x = 0; x < wide; x += 12) p.poly('#6a3a78', [[x, y + 3], [x + 12, y + 3], [x + 6, y + 9]]); continue }
    p.r('#2a1640', 0, y + 7, wide, 3).r('#8a4a86', 0, y, wide, 7).r(c, 0, y, wide, 1)
    // Its hem, cut in points, and what is cut out of it.
    for (let x = 0; x < wide; x += 18) p.poly('#6a3a78', [[x, y + 7], [x + 18, y + 7], [x + 9, y + 19]]).r(c, x + 8, y + 11, 2, 2)
  }

  // TAPE. Wound: hundreds of turns, seen from the side, with a splice or two and the hub at the middle of it.
  const d0 = Y(BEDS[4]!.from)
  p.r('#1c0f18', 0, t1, wide, d0 - t1)
  const cx = wide * 0.72
  const cy = d0 + 120
  // (Its inks beforehand, by how much of the light along it they have.)
  const SHINES = 12
  const ramp = (from: string, to: string, add: number, k: number) => Array.from({ length: SHINES + 1 }, (_, i) => mix(from, to, Math.min(1, (i / SHINES) * k + add)))
  const up = lit ? 0.12 : 0
  const [red, white] = [ramp('#c83a5c', '#ffd0d8', 0, 0.6), ramp('#d8ccc0', '#ffffff', 0, 1)]
  const turns = [ramp('#4a2c28', '#ffb48a', up, 0.55), ramp('#5c3a30', '#ffb48a', up, 0.55), ramp('#4a2c28', '#ffb48a', up + 0.16, 0.55), ramp('#5c3a30', '#ffb48a', up + 0.16, 0.55)]
  for (let y = t1; y < d0; y++) for (let x = 0; x < wide; x++) {
    const r = Math.hypot(x - cx, (y - cy) * 1.25)
    const turn = Math.floor(r / 7)
    const in7 = r - turn * 7
    if (in7 < 1.7) { p.r('#160a14', x, y); continue }
    const v = hash(turn, 5)
    const shine = Math.round(Math.max(0, 1 - Math.abs(Math.atan2(y - cy, x - cx) + 1.9 + (v - 0.5) * 0.3) / 0.34) * SHINES)
    const ink = turn === 34 ? red : turn === 41 ? white : turns[(v > 0.5 ? 1 : 0) + (in7 < 3 ? 2 : 0)]!
    p.r(ink[shine]!, x, y)
  }
  p.r('#160a14', 0, t1 - 2, wide, 5).r('#f0b88a', 0, t1 - 3, wide, 1)

  // DARK. The sheets go on; there is only their edges. Things on shelves look up.
  const wash1 = (y: number) => Math.min(1, (y - d0) / (tall - d0))
  p.r('#090616', 0, d0, wide, tall - d0)
  for (let k = 0; k < 11; k++) {
    const y = d0 + ((tall - d0) * k) / 11
    const c = lit ? ['#ff9a5c', '#ff7acc', '#8cf8f8', '#ffd070', '#7dffb8'][k % 5]! : mix('#3a3060', '#090616', 0.2 + wash1(y) * 0.55)
    for (let x = 0; x < wide; x += 2) {
      const e = y + Math.round((noise(x, k * 50, 40, 6) - 0.5) * 7)
      p.r(c, x, e, 2, 1)
      if (lit) { p.r(mix(c, '#090616', 0.55), x, e + 1, 2, 3); if (dither(x >> 1, k, 0.5)) p.r(mix(c, '#090616', 0.75), x, e + 4, 2, 4) }
      else if (noise(x, k * 30, 24, 8) > 0.66) p.r(mix(c, '#090616', 0.6), x, e + 1, 2, 2)
    }
  }
  if (!lit) for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash(i, 11) * wide)
    const y = d0 + 22 + Math.floor(hash(i, 12) * (tall - d0 - 40))
    const c = mix(hash(i, 13) > 0.5 ? '#ffb45c' : '#ff5a6e', '#090616', 0.15 + hash(i, 14) * 0.45)
    p.r(c, x, y, 3, 3).r(c, x + 9, y, 3, 3)
  }
  // From the room at the foot of it, a line of light under the last sheet.
  for (let y = tall - 90; y < tall; y += 2) for (let x = 0; x < wide; x += 2) if (dither(x >> 1, y >> 1, ((y - tall + 90) / 90) ** 1.6 * 0.8)) p.r(mix('#090616', '#b4f078', 0.42), x, y, 2, 2)
  return p
}

/** The lamps behind the tissue: across, and how far down it. */
const lampsOf = (wide: number) => [[wide * 0.24, 0.42], [wide * 0.52, 0.16], [wide * 0.8, 0.5], [wide * 0.4, 0.88]] as const

const SOLID = new Set(['#', '%', '^', 'R'])

/** The walls and the floors: the sheets' own ends, some further out than others, and a lit edge wherever one stands. */
function paintEnds(s: GameState, lit: boolean): Pix {
  const { w, h, tiles } = s.map
  const p = new Pix(w * P, (h + SIDE_PAD * 2) * P)
  over(p, SIDE_PAD * P - GROUND, lit)
  p.g.translate(0, SIDE_PAD * P)
  const solid = (x: number, y: number) => y >= -1 && (x < 0 || y < 0 || x >= w || y >= h || SOLID.has(tiles[y * w + x]!))
  for (let ty = -1; ty < h + SIDE_PAD; ty++) for (let tx = 0; tx < w; tx++) {
    if (!solid(tx, ty)) continue
    const X = tx * P
    const Y = ty * P
    // (Under the foot of it the sheets go on into the dark, and nothing is lit.)
    const deep = Math.max(0, ty - h + 1) / SIDE_PAD
    const [l, r, up, down] = [!solid(tx - 1, ty), !solid(tx + 1, ty), !solid(tx, ty - 1), !solid(tx, ty + 1)]
    // How thick each sheet is, down the whole map alike, so that a sheet goes on from tile to tile.
    for (let y = 0; y < P;) {
      const at = Y + y
      const bed = bedAt(at / (h * P))
      const thick = bed.bed === 'board' ? 8 : bed.bed === 'tape' ? 3 : bed.bed === 'tissue' ? 2 : 4
      const n = Math.floor(at / thick)
      const t = Math.min(P - y, (n + 1) * thick - at)
      const v = hash(n, 21)
      const c = mix(bed.cards[Math.floor(v * 41) % bed.cards.length]!, '#0b0616', 0.36 + deep * 0.5)
      const out = Math.floor(hash(n, 22) * 4)
      const x0 = l ? 3 - out : 0
      const x1 = r ? P - 3 + out : P
      p.r(c, X + x0, at, x1 - x0, t).r(mix(c, '#0b0616', 0.45), X + x0, at + t - 1, x1 - x0, 1)
      if (thick >= 4) p.r(mix(c, bed.edge, 0.2), X + x0, at, x1 - x0, 1)
      // The board's flutes, end on.
      if (bed.bed === 'board' && n % 2) for (let x = Math.ceil((X + x0) / 8) * 8; x < X + x1 - 4; x += 8) p.r('#1c0f18', x + 1, at + 2, 5, 3).r(bed.glow, x + 2, at + 3, lit || hash(x, n) > 0.75 ? 2 : 0, 1)
      // Light in a gap here and there.
      const gap = hash(n, 23) > (lit ? 0.35 : 0.8) + deep * 0.5 && bed.bed !== 'board'
      if (gap) for (let x = X + x0; x < X + x1; x += 2) { const k = noise(x, n * 40, 22, 24); if (k > 0.42) p.r(k > 0.62 ? mix(bed.glow, '#ffffff', 0.2) : mix(bed.glow, c, 0.4), x, at + t - 1, 2, 1) }
      if (l) p.r(bed.edge, X + x0, at, 1, t).r(mix(c, bed.edge, 0.4), X + x0 + 1, at, 1, t)
      if (r) p.r(mix(c, bed.edge, 0.75), X + x1 - 1, at, 1, t).r(mix(c, bed.edge, 0.3), X + x1 - 2, at, 1, t)
      y += t
    }
    const bed = bedAt((Y + (down ? P : 0)) / (h * P))
    if (up && ty >= 0) {
      // What is stood on: the brightest line there is in the picture.
      const b = bedAt(Y / (h * P))
      p.r('#fff4de', X, Y, P, 2).r(b.edge, X, Y + 2, P, 1).r(mix(b.glow, '#0b0616', 0.3), X, Y + 3, P, 2).r('#0b0616', X, Y + 5, P, 1)
      for (let i = 0; i < 4; i++) p.r('#ffffff', X + Math.floor(hash(tx * 4 + i, ty, 25) * P), Y, 3, 1)
    }
    if (down) p.r(mix(bed.glow, '#0b0616', 0.35), X, Y + P - 2, P, 1).r('#0b0616', X, Y + P - 1, P, 1)
    if (l && up) p.cut(X, Y, 1, 1)
    if (r && up) p.cut(X + P - 1, Y, 1, 1)
  }
  p.g.setTransform(1, 0, 0, 1, 0, 0)
  return p
}

/** How much of the last row over the map is ground, px. */
const GROUND = 26
/** Over the edge of the page the wood goes on: dusk, three ranks of cut crowns, and the ground they stand on, `h` px down. */
function over(p: Pix, h: number, lit: boolean) {
  const SKY = ['#2a1440', '#4a1f58', '#7a2f68', '#b8486a', '#f07c5c', '#ffb46a']
  for (let y = 0; y < h; y += 2) for (let x = 0; x < p.w; x += 2) {
    const v = (y / h) * (SKY.length - 1) + (lit ? 0.3 : 0)
    p.r(SKY[Math.min(5, Math.floor(v) + (dither(x >> 1, y >> 1, v - Math.floor(v)) ? 1 : 0))]!, x, y, 2, 2)
  }
  const RANKS = [['#8a3a68', '#ff9a7c', 0.5], ['#54265c', '#ff7a8c', 0.34], ['#2a1640', '#ffb46a', 0.14]] as const
  RANKS.forEach(([c, edge, up], k) => {
    const step = 34 + k * 12
    for (let i = -1; i * step < p.w + step; i++) {
      const x = i * step + hash(i, k, 71) * 22
      const r = 15 + k * 4 + hash(i, k, 72) * 9
      const y = h * up + r + hash(i, k, 73) * 16
      p.r(c, x - 2 - k, y, 5 + k * 2, h - y).r(mix(c, edge, 0.4), x - 2 - k, y, 1, h - y)
      // Each crown is cut twice: the sheet behind stands out a little, and its edge has the light.
      for (const [dx, dy, q, cc] of [[2, -3, r + 2, mix(c, edge, 0.62)], [0, 0, r, c]] as const) {
        const pts: [number, number][] = []
        for (let a = 0; a < 18; a++) { const t = (a / 18) * Math.PI * 2; const w = q * (a % 2 ? 0.86 : 1.04); pts.push([x + dx + Math.cos(t) * w, y + dy + Math.sin(t) * w * 0.86]) }
        p.poly(cc, pts)
      }
      for (let n = 0; n < 7; n++) if (hash(n, i, 74 + k) > 0.45) p.r(mix(c, edge, 0.5), x + (hash(n, i, 75) - 0.5) * r * 1.3, y + (hash(n, i, 76) - 0.6) * r, 3, 1)
    }
  })
  // The road goes past the edge: somebody's lamp, and grass cut along the lip.
  p.r('#1c0f2c', 0, h - 3, p.w, 3)
  for (let x = 0; x < p.w; x += 3) { const t = 3 + hash(x, 77) * 7; p.r(hash(x, 78) > 0.6 ? '#c8485c' : '#4a2450', x, h - t, 2, t).r('#ff9a7c', x, h - t, 1, 1) }
}

/** A picture as Side B has it: indigo by how bright it was, and what burned still burns, colder. */
function past(p: Pix): Pix {
  const img = p.g.getImageData(0, 0, p.w, p.h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!]
    const l = Math.min(1, ((r * 0.3 + g * 0.55 + b * 0.15) / 255) ** 0.85 * 1.3)
    const hot = Math.max(0, l - 0.72) / 0.28
    d[i] = 12 + l * 78 + hot * 80
    d[i + 1] = 9 + l * 118 + hot * 110
    d[i + 2] = 40 + l * 190 + hot * 10
  }
  p.g.putImageData(img, 0, 0)
  return p
}

const DIM = '#2a1040'
const FIGURE_W = 72
/**
 * A shadow on the tissue, facing right, its feet on the lower edge. `guard`: in a wide hat of folded paper with a pike;
 * `lamp`: the same with a lantern held out before him; `alma` and `fool`: who went down this way first. `step` 0–1: the
 * legs; 2: he has stopped, and it is not his nose one sees any more but two holes the light comes through.
 */
function shadow(who: 'guard' | 'lamp' | 'alma' | 'fool', step: number): Pix {
  const tall = who === 'guard' ? 62 : 76
  const p = new Pix(FIGURE_W, tall)
  const c = DIM
  const k = who === 'guard' ? 1 : 1.2
  const X = 30
  const Y = (v: number) => tall - (62 - v) * k
  const poly = (pts: [number, number][]) => p.poly(c, pts.map(([x, y]) => [X + x * k, Y(y)] as const))
  const legs = step === 1 ? [[-1, 0], [2, 0]] : step === 2 ? [[-5, 0], [4, 0]] : [[-8, -3], [7, 2]]
  for (const [to, bend] of legs as [number, number][]) poly([[Math.sign(to) * 4 - 3, 44], [Math.sign(to) * 4 + 3, 44], [to + bend + 3, 54], [to + 3, 60], [to + 6, 60], [to + 6, 62], [to - 3, 62], [to + bend - 3, 54]])
  if (who === 'guard' || who === 'lamp') {
    // The hat: a sheet folded once each way, wider than his shoulders, its crease a line of light.
    poly([[-20, 15], [0, 3], [20, 15], [13, 18], [-13, 18]])
    p.line('#94407c', X, Y(5), X, Y(16))
    poly([[-6, 17], [6, 17], [6, 24], [2, 28], [-4, 28], [-6, 24]])
    if (step === 2) p.r('#ffe0b8', X - 4 * k, Y(20), 3, 2).r('#ffe0b8', X + 2 * k, Y(20), 3, 2)
    else poly([[5, 18], [10, 22], [5, 24]])
    poly([[-13, 28], [12, 28], [15, 33], [11, 34], [11, 44], [15, 53], [-15, 53], [-11, 44], [-11, 34], [-15, 33]])
  }
  if (who === 'guard') {
    // The pike goes past his hat by a hand; it has a blade like a leaf.
    p.r(c, X + 21, Y(0), 2, 62)
    poly([[22, -1], [26, 6], [23, 13], [21, 13], [18, 6]])
    p.r(c, X + 18, Y(14), 8, 2)
    poly([[9, 30], [22, 34], [22, 38], [8, 36]])
  }
  if (who === 'lamp') {
    poly([[8, 29], [28, 25], [29, 28], [9, 35]])
    p.r(c, X + 33, Y(27), 2, 8)
    // The lantern: its frame is all one sees; the rest of it is light.
    p.r('#ffe0b8', X + 29, Y(33), 10, 12).r(c, X + 28, Y(32), 12, 2).r(c, X + 28, Y(43), 12, 2).r(c, X + 28, Y(33), 1, 12).r(c, X + 39, Y(33), 1, 12)
    p.line(c, X - 14, Y(56), X - 26, Y(6), 2).poly(c, [[X - 27, Y(-2)], [X - 22, Y(6)], [X - 26, Y(11)], [X - 31, Y(6)]])
  }
  if (who === 'alma') {
    // Hair cut off with whatever was to hand; a long coat; and a blade longer than she is, over the shoulder.
    poly([[-7, 10], [-2, 7], [5, 9], [7, 15], [10, 19], [6, 21], [5, 25], [-3, 25], [-9, 23], [-8, 15]])
    poly([[-9, 26], [8, 26], [11, 31], [8, 42], [13, 54], [-14, 56], [-9, 42], [-11, 31]])
    p.line(c, X + 14, Y(36), X - 28, Y(9), 3).line('#94407c', X + 4, Y(28), X - 26, Y(9)).line(c, X + 9, Y(38), X + 14, Y(31), 2)
    poly([[6, 28], [14, 34], [13, 38], [4, 34]])
  }
  if (who === 'fool') {
    // A tall hat with a dent in it, a beard, a bent back.
    poly([[-3, 0], [8, 2], [7, 12], [13, 14], [13, 16], [-9, 13], [-8, 11], [-3, 11]])
    poly([[-4, 14], [7, 15], [11, 19], [8, 21], [9, 30], [2, 26], [-5, 22]])
    poly([[-5, 20], [6, 26], [9, 32], [8, 44], [11, 54], [-13, 54], [-11, 44], [-15, 34], [-12, 25]])
    poly([[6, 28], [20, 32], [20, 35], [5, 34]])
    p.r('#ffe0b8', X + 20, Y(39), 9, 10).r(c, X + 19, Y(38), 11, 2).r(c, X + 19, Y(47), 11, 2).r(c, X + 24, Y(33), 1, 6)
  }
  return p
}
type Shades = Record<'guard' | 'lamp' | 'alma' | 'fool', Pix[]>

/** A reel's radius, px, and how many pictures a third of a turn is. */
const REEL_R = 78
const REEL_STEPS = 16
/** A reel as big as a cartwheel, wound full, lit red from below along its rim; three windows in its flange. */
function reel(step: number, glow: string): Pix {
  const p = new Pix(REEL_R * 2, REEL_R * 2)
  const img = p.g.createImageData(p.w, p.h)
  const put = (i: number, c: string, k: number) => { const n = parseInt(mix('#090616', c, k).slice(1), 16); img.data[i] = n >> 16; img.data[i + 1] = (n >> 8) & 255; img.data[i + 2] = n & 255; img.data[i + 3] = 255 }
  const turn = (step / REEL_STEPS) * (Math.PI * 2 / 3)
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const [u, v] = [x - REEL_R + 0.5, y - REEL_R + 0.5]
    const r = Math.hypot(u, v)
    if (r >= REEL_R) continue
    const i = (y * p.w + x) * 4
    const a = Math.atan2(v, u)
    const third = ((((a - turn) / (Math.PI * 2 / 3)) % 1) + 1) % 1
    const low = 0.45 + 0.55 * Math.abs(Math.sin(a))
    const window = r > 30 && r < REEL_R - 11 && third > 0.16 && third < 0.84
    const frame = r > 27 && r < REEL_R - 8 && third > 0.12 && third < 0.88
    if (r > REEL_R - 2) put(i, glow, low)
    else if (r > REEL_R - 4) put(i, glow, 0.35 * low)
    else if (window) { const n = Math.floor(r / 4); put(i, r - n * 4 < 1 ? '#000000' : '#7a3a34', r - n * 4 < 1 ? 0.5 : 0.3 + 0.3 * hash(n, 51) + (Math.abs(Math.sin(a - 0.6)) > 0.96 ? 0.4 : 0)) }
    else if (frame) put(i, glow, 0.62)
    else if (r < 12) put(i, r < 9 ? '#ffd0c0' : glow, r > 9 ? 1 : r > 5 ? 0 : 1)
    else if (r < 14) put(i, '#000000', 0.6)
    else if (Math.abs(third - 0.5) < 0.05 && r < 24 && r > 15) put(i, glow, 0.85)
    else put(i, '#6a3048', 0.36 + (r < 28 && r > 26 ? 0.3 : 0))
  }
  p.g.putImageData(img, 0, 0)
  return p
}

interface Pictures { key: string; deep: Pix; ends: Pix; who: Shades; reels: Pix[] }
let kept: Pictures | null = null
onForget(() => { kept = null })
/** Who is about behind the tissue, how far each has come (px), and how far the reels have turned: they can be stopped. */
const about = { at: 0, walked: [30, 118, 206, 60], turned: [0, 5] }
/** Painted once for a map, a side of the tape, and an ending. */
function pictures(s: GameState): Pictures {
  const lit = !!s.flags['pw.done']
  const then = s.view === 'iso'
  const key = `${s.map.w},${s.map.h},${s.map.version},${lit},${then}`
  if (kept?.key === key) return kept
  const deep = paintDeep((s.map.w + MARGIN * 2) * P, s.map.h * P, lit)
  const ends = paintEnds(s, lit)
  if (then) { past(deep); past(ends) }
  for (const p of [deep, ends]) watchInk(p.c)
  const who = Object.fromEntries((['guard', 'lamp', 'alma', 'fool'] as const).map(k => [k, [0, 1, 2].map(n => then ? past(shadow(k, n)) : shadow(k, n))])) as Shades
  kept = { key, deep, ends, who, reels: lit ? [] : Array.from({ length: REEL_STEPS }, (_, i) => reel(i, then ? '#8ab8ff' : '#ff4a64')) }
  return kept
}

function back(k: SideKit, s: GameState, z: Rect) {
  const { g, cx, cy, vw, vh, time, reduced } = k
  const { deep, who, reels } = pictures(s)
  const dt = Math.max(0, Math.min(0.1, time - about.at))
  about.at = time
  const T = P / 2
  const then = s.view === 'iso'
  const lit = !!s.flags['pw.done']
  const tall = s.map.h * T
  // It lies further in than the ledges do: it follows the camera at three quarters, a little way.
  const lean = (cam: number, from: number, size: number, view: number) => Math.max(-7, Math.min(7, Math.round(((cam - (from * T + (size * T - view) / 2)) / 4) * 2) / 2))
  const ox = -cx - MARGIN * T + lean(cx, z.x, z.w, vw)
  const oy = -cy + lean(cy, z.y, z.h, vh)
  g.drawImage(deep.c, ox, oy, deep.w / 2, deep.h / 2)
  const top = z.y * T
  const end = top + z.h * T
  const inRoom = (y: number) => y > top - 30 && y < end + 30
  const beat = Math.floor(time * 12) / 12

  // Behind the tissue.
  const [t0, t1] = [BEDS[2]!.from * tall, BEDS[3]!.from * tall]
  if (t1 > top && t0 < end) {
    g.save()
    g.beginPath()
    g.rect(0, oy + t0 + 5, vw, t1 - t0 - 6)
    g.clip()
    const wide = deep.w / 2 + 60
    const hx = s.hero.x * T - cx
    const level = s.hero.y * T > t0 - 40 && s.hero.y * T < t1
    /** The one numbered `i`, his feet at `y` of the map; `pace` px a second. */
    const walk = (i: number, name: keyof Shades, pace: number, y: number) => {
      const x = ox - 40 + (pace > 0 ? about.walked[i]! % wide : wide - (about.walked[i]! % wide))
      // Whoever has the hero right in front of him stops, and turns his head.
      const sees = !then && level && Math.abs(x - hx) < 15
      if (!sees && !reduced) about.walked[i]! += Math.abs(pace) * dt
      const p = who[name][sees ? 2 : reduced ? 1 : Math.floor(about.walked[i]! / 5) % 2]!
      const at = (k: number, a: number, dx: number) => {
        g.save()
        g.translate(Math.round((x + dx) * 2) / 2, oy + y)
        if (pace < 0) g.scale(-1, 1)
        g.globalAlpha = a
        g.drawImage(p.c, -15 * k, -p.h / 2 * k, p.w / 2 * k, p.h / 2 * k)
        g.restore()
      }
      if (name === 'lamp' || name === 'fool') {
        // The lamp swings, and he is on the tissue twice: once large, going to and fro over the pleats.
        const swing = reduced ? 0 : Math.round(Math.sin(beat * 1.7) * 9)
        at(1.5, 0.3, (pace > 0 ? -16 : 16) + swing)
        k.lights.push({ x: (x + (pace > 0 ? 17 : -17) + cx) / T, y: (oy + y - 18 + cy) / T, r: 2.6, color: then ? '#c8f0ff' : '#ffd8a0', a: 0.85 })
      }
      at(1, 0.94, 0)
    }
    // (The two galleries' floors: a man's feet are a little lower than the ledge that is before him.)
    const [upper, lower] = [t0 + 40, t0 + 87]
    if (then) { walk(0, 'alma', 7, lower); walk(1, 'fool', 7, lower) }
    else if (!lit) { for (const i of [0, 1, 2]) walk(i, 'guard', 6, upper); walk(3, 'lamp', -5, lower) }
    g.restore()
    lampsOf(deep.w).forEach(([x, y], i) => {
      const ly = t0 + y * (t1 - t0)
      const flick = reduced ? 1 : 0.9 + 0.1 * Math.sin(time * 5 + i * 2.1)
      if (inRoom(ly)) k.lights.push({ x: (x / 2 + ox + cx) / T, y: (ly + oy + cy) / T, r: 4.6, color: then ? '#7ab8ff' : '#ff9ac0', a: 0.55 * flick })
    })
  }

  // The light runs along the tape.
  const [p0, p1] = [BEDS[3]!.from * tall, BEDS[4]!.from * tall]
  if (p1 > top && p0 < end) {
    g.fillStyle = then ? '#c8f0ff' : '#ffd8b0'
    for (let i = 0; i < 7; i++) {
      const y = p0 + 8 + hash(i, 31) * (p1 - p0 - 16)
      const x = ((reduced ? 0 : beat * (18 + hash(i, 32) * 26)) + hash(i, 33) * 400) % (deep.w / 2 + 40) - 20
      g.globalAlpha = 0.35
      g.fillRect(ox + x, oy + y, 14, 0.5)
      g.globalAlpha = 0.7
      g.fillRect(ox + x + 9, oy + y, 4, 0.5)
    }
    g.globalAlpha = 1
  }

  // In the dark at the foot of it two reels look at whoever comes down. They are not in any hurry: but they stop, both of
  // them, while he is on the ladder and has only just come in sight. And there is a row of lights far off between them.
  const floor = (s.map.h - 1) * T
  if (!lit && inRoom(floor - 20)) {
    const seen = !!s.hero.side?.ladder && s.hero.y > s.map.h - 6.4 && s.hero.y < s.map.h - 3.6
    const c = then ? '#8ab8ff' : '#ff5a6e'
    const mid = ox + MARGIN * T + 7.8 * T
    for (let i = 0; i < 11; i++) {
      const u = (i - 5) / 5
      const lamp = reduced || hash(i, Math.floor(time * 1.5), 52) > 0.12
      g.fillStyle = then ? '#8ab8ff' : i % 4 === 1 ? '#ffb45c' : '#ff5a6e'
      g.globalAlpha = lamp ? 0.62 - Math.abs(u) * 0.22 : 0.2
      g.fillRect(Math.round(mid + u * 13), Math.round(oy + floor - 11 + u * u * -5), 1, 1)
    }
    g.globalAlpha = 1
    for (const i of [0, 1]) {
      if (!seen && !reduced) about.turned[i]! += dt * (i ? 2.3 : 1.9)
      const x = mid + (i ? 54 : -54)
      const y = oy + floor - 11
      const p = reels[Math.floor(about.turned[i]!) % REEL_STEPS]!
      g.drawImage(p.c, Math.round(x - REEL_R / 2), Math.round(y - REEL_R / 2), REEL_R, REEL_R)
      k.lights.push({ x: (x + cx) / T, y: (y - 12 + cy) / T, r: 4.4, color: c, a: seen ? 0.8 : 0.55 })
    }
  }

  // Afterwards they go up through it, all of them, a little light each with its end of tape behind it.
  if (lit) for (let i = 0; i < 64; i++) {
    const rise = 9 + hash(i, 41) * 14
    const y = tall - (((reduced ? 0 : beat * rise) + hash(i, 42) * tall) % tall)
    if (!inRoom(y)) continue
    const x = hash(i, 43) * (deep.w / 2) + Math.sin(beat * 1.4 + i) * 5
    const c = ['#ffe0a0', '#ffc0e0', '#c0fff4', '#ffffff'][i % 4]!
    g.fillStyle = c
    const px = Math.round((ox + x) * 2) / 2
    const py = Math.round(oy + y)
    g.globalAlpha = 0.3
    g.fillRect(px - 1.5, py - 1.5, 5, 5)
    g.globalAlpha = 1
    g.fillRect(px, py, 2, 2)
    g.globalAlpha = 0.6
    for (let q = 1; q < 9; q++) g.fillRect(px + 0.5 + Math.round(Math.sin(beat * 1.4 + i - q * 0.5) * 4) / 2, py + q * 2, q < 5 ? 1 : 0.5, 2)
    g.globalAlpha = 1
    if (i % 4 === 0) k.lights.push({ x: (ox + x + cx) / T, y: (oy + y + cy) / T, r: 1.8, color: c, a: 0.4 })
  }

  // The day at the top, and what light there is at the foot.
  const day = then ? '#8ab8ff' : '#ffb46a'
  if (inRoom(20)) for (const x of [0.2, 0.5, 0.8]) k.lights.push({ x: s.map.w * x, y: 1.5, r: 6, color: day, a: 0.6 })
  for (let y = 5; y < s.map.h; y += 4) if (inRoom(y * T)) {
    const bed = bedAt(y / s.map.h)
    const a = lit ? 0.5 : bed.bed === 'dark' ? 0.12 : 0.34
    k.lights.push({ x: s.map.w * (y % 8 === 5 ? 0.3 : 0.7), y, r: 5.5, color: then ? '#6a8cff' : bed.glow, a })
  }
}

export const SPINE_SCENE: SideScene = {
  ink: { sky: '#2a1c2c', sky2: '#0d0a18', far: '#3a2838', face: '#6b4a40', shade: '#4a3230', mortar: '#7c5a4a', top: '#c9a184', lip: '#fff4de', wood: '#6b4230', woodL: '#c08a5c' },
  back,
  front(k, s) {
    const { ends } = pictures(s)
    k.g.drawImage(ends.c, -k.cx, -k.cy - SIDE_PAD * P / 2, ends.w / 2, ends.h / 2)
  },
  leave() {
    if (kept) for (const p of [kept.deep, kept.ends]) p.c.width = p.c.height = 0
    kept = null
  },
}
