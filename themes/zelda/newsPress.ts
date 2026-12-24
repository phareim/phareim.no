/**
 * The newsstand's printing press: everything on the panel that is neither
 * type nor a rule. Only `NewsStand.vue`'s chunk imports it.
 *
 * Every picture is drawn once, a pixel at a time, handed over as a PNG data
 * address, and the canvas it was drawn on is given back at once. Phones cap
 * canvas memory, and iOS may empty a canvas behind the page's back; the panel
 * keeps none. One pixel here is two CSS px, the pixel of the letters.
 *
 * Side B of the tape is the paper's carbon copy: a waxy violet coating on the
 * same cream stock (every cut, tear and rubbed corner still shows the cream),
 * light type, and what lay on the left lies on the right.
 */

/** CSS px to one pixel of the paper. */
export const PRESS_PX = 2

export type Side = 'a' | 'b'
type RGB = readonly [number, number, number]

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

interface Inks {
  /** The sheets in the pile: yesterday's news, and the supplements between them. */
  news: RGB; aged: RGB; rose: RGB; sky: RGB
  /** The cut edge, the line inside it, the small print, the spot colour, the stand's other lamp, the side of a pile. */
  lip: RGB; ink: RGB; type: RGB; spot: RGB; cool: RGB; edge: RGB
  wood: RGB; wood2: RGB
  /** What a clipping is printed on (`--nw-paper-hi` in the style sheet). */
  slip: RGB
}

const INKS: Record<Side, Inks> = {
  a: {
    news: hex('#d9cbac'), aged: hex('#c6b591'), rose: hex('#dba9ae'), sky: hex('#9fc0c6'),
    lip: hex('#fbf2dd'), ink: hex('#24152f'), type: hex('#5a4a62'), spot: hex('#ff2fa0'), cool: hex('#2fd9ff'), edge: hex('#a08a76'),
    wood: hex('#472a44'), wood2: hex('#371f37'), slip: hex('#f3ead4'),
  },
  b: {
    news: hex('#2b2050'), aged: hex('#3a2f63'), rose: hex('#611f50'), sky: hex('#174f66'),
    lip: hex('#dccdb4'), ink: hex('#0a0612'), type: hex('#9a8bbd'), spot: hex('#2fd9ff'), cool: hex('#ff2fa0'), edge: hex('#8375a0'),
    wood: hex('#1e1640'), wood2: hex('#150f30'), slip: hex('#46367a'),
  },
}

/** A small repeatable dice: the same seed, the same paper. */
function dice(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Is this pixel among the share `k` (0..1) that is lit, in a 4 × 4 screen? */
const lit = (x: number, y: number, k: number) => k * 16 > BAYER[(y & 3) * 4 + (x & 3)]! + 0.5

/** Pixels, plainly: a buffer with a put that blends. */
class Plate {
  readonly d: Uint8ClampedArray<ArrayBuffer>
  constructor(readonly w: number, readonly h: number) { this.d = new Uint8ClampedArray(w * h * 4) }

  put(x: number, y: number, c: RGB, a = 1) {
    x |= 0; y |= 0
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return
    const i = (y * this.w + x) * 4
    const d = this.d
    const under = d[i + 3]! / 255
    const out = a + under * (1 - a)
    for (let k = 0; k < 3; k++) d[i + k] = (c[k]! * a + d[i + k]! * under * (1 - a)) / out
    d[i + 3] = out * 255
  }

  box(c: RGB, x: number, y: number, w: number, h: number, a = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, a)
  }

  /** Darken what is there: a hard shadow never paints where nothing lies. */
  dim(x: number, y: number, k: number) {
    x |= 0; y |= 0
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 4
    this.d[i] = this.d[i]! * k; this.d[i + 1] = this.d[i + 1]! * k; this.d[i + 2] = this.d[i + 2]! * Math.min(1, k * 1.14)
  }

  add(x: number, y: number, c: RGB, k: number) {
    const i = (y * this.w + x) * 4
    for (let n = 0; n < 3; n++) this.d[i + n] = this.d[i + n]! + c[n]! * k
  }

  url(): string {
    return onCanvas(this.w, this.h, g => g.putImageData(new ImageData(this.d, this.w, this.h), 0, 0))
  }
}

/** Draws on a canvas of `w` × `h`, returns it as a data address and frees it. */
function onCanvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  let url = ''
  if (g) {
    paint(g)
    try { url = c.toDataURL('image/png') } catch { /* a picture that may not be read: none */ }
  }
  c.width = c.height = 0
  return url
}

const WHITE: RGB = [255, 255, 255]

// ── The masthead ────────────────────────────────────────────────────────────

/** Blackletter, hand-set: ascender on row 0, x-height on row 5, baseline under row 14, tails below it. */
const LETTERS: Record<string, string[]> = {
  S: [
    '.....#####....', '...#########.#', '..###..#..####', '.###..##...###', '.###..##....##', '.####.##.....#', '..######......', '...#########..', '.....#########',
    '......##..####', '#.....##...###', '##....##...###', '###...##..###.', '#.#########...', '....#####.....',
  ],
  N: [
    '..###.....###..', '.#####...#####.', '##.####.##.####', '#...####....###', '....#####...###', '.#..###.##..###', '###.###.##..###', '.#..###..##.###', '....###..##.###',
    '....###...#####', '....###....####', '....###....####', '.#..###.....###', '######......###', '.####.......##.', '............#..',
  ],
  l: ['.##..', '####.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.###.', '.####', '..##.'],
  e: ['', '', '', '', '', '...##..', '..####.', '.###.##', '###..##', '###.##.', '####...', '###....', '###...#', '.#####.', '..###..'],
  p: ['', '', '', '', '.#.......', '###.##...', '.#######.', '.###.####', '.###..###', '.###..###', '.###..###', '.###..###', '.###..###', '.###.###.', '.######..', '.###.#...', '.###.....', '.###.....', '..##.....'],
  r: ['', '', '', '', '', '.##..##', '####.##', '.######', '.###.#.', '.###...', '.###...', '.###...', '.###...', '.####..', '..##...'],
  w: ['', '', '', '', '.#....#.......', '###..###..##..', '.###..###.###.', '.###..###..###', '.###..###..###', '.###..###..###', '.###..###..###', '.###..###..###', '.###..###..##.', '.####.####.#..', '..####..###...'],
  s: ['', '', '', '', '', '..###..', '.######', '###..##', '###....', '.####..', '..####.', '...####', '.#..###', '######.', '.####..'],
}
const SPACE = 6
const ROWS = 19

export interface Lettering { d: string; w: number; h: number }

/** A line of the masthead's letters as one SVG path, a square per pixel run. `worn` is how many pixels in a thousand did not take ink. */
export function blackletter(text: string, worn = 0): Lettering {
  let d = ''
  let x = 0
  const rnd = dice(77)
  for (const ch of text) {
    const g = LETTERS[ch]
    if (!g) { x += SPACE; continue }
    const w = Math.max(...g.map(r => r.length))
    g.forEach((row, y) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== '#') continue
        let n = 1
        while (row[i + n] === '#' && rnd() * 1000 >= worn) n++
        d += `M${x + i} ${y}h${n}v1h-${n}z`
        i += row[i + n] === '#' ? n : n - 1
      }
    })
    x += w + 1
  }
  return { d, w: x - 1, h: ROWS }
}

// ── Reels ───────────────────────────────────────────────────────────────────

/** A filled pixel disc of radius `r` about (cx, cy), as an SVG path. */
export function disc(cx: number, cy: number, r: number): string {
  let d = ''
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, (r + 0.4) ** 2 - y * y)))
    if (Math.abs(y) > r + 0.4) continue
    d += `M${cx - half} ${cy + y}h${half * 2 + 1}v1h-${half * 2 + 1}z`
  }
  return d
}

/** One turn of tape on a reel: the rim of that disc, a pixel wide. */
export function ring(cx: number, cy: number, r: number): string {
  let d = ''
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    if (Math.round(Math.hypot(x, y)) === r && (x + y * 3) % 7) d += `M${cx + x} ${cy + y}h1v1h-1z`
  }
  return d
}

// ── The stock ───────────────────────────────────────────────────────────────

/** Newsprint: short fibres, specks of unbleached pulp, and the odd fleck of ink from the last job. The carbon has its own: where the coating is rubbed. */
function newsprint(side: Side): Plate {
  const n = 128
  const p = new Plate(n, n)
  const rnd = dice(1986)
  const at = () => Math.floor(rnd() * n)
  const dark: RGB = side === 'a' ? [74, 48, 36] : [4, 2, 10]
  const pale: RGB = side === 'a' ? [255, 250, 232] : INKS.b.lip
  const [d1, l1, d2, d3] = side === 'a' ? [0.05, 0.17, 0.08, 0.13] : [0.2, 0.085, 0.24, 0.4]
  for (let i = 0; i < 430; i++) {
    const half = rnd() < 0.5
    p.box(half ? dark : pale, at(), at(), 1 + Math.floor(rnd() * 3), 1, half ? d1 : l1)
  }
  for (let i = 0; i < 44; i++) {
    const x = at(), y = at()
    p.box(dark, x, y, 2, 1, d2); p.box(dark, x + 2, y + 1, 1 + Math.floor(rnd() * 2), 1, d2)
  }
  for (let i = 0; i < 9; i++) p.put(at(), at(), [29, 18, 48], d3)
  return p
}

/** The wax on the carbon: broad bands of shine across the sheet, a screen of dots where one turns into the next. The tile's edges meet. */
function sheen(): Plate {
  const W = 160, H = 320
  const p = new Plate(W, H)
  const c: RGB = [176, 150, 255]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = ((x + y * 0.5) % W) / W * Math.PI * 2
    const t = Math.max(0, Math.sin(a) + 0.5 * Math.sin(a * 2 + 1)) * 2
    const f = Math.floor(t), n = f + (lit(x, y, (t - f - 0.55) / 0.45) ? 1 : 0)
    if (n) p.put(x, y, c, Math.min(3, n) * 0.035)
  }
  return p
}

/** Where hands have been at the carbon: the coating rubbed through at a corner, a thumb beside it. For the top right; the style sheet lays one more at the foot. */
function rubbed(k: Inks): Plate {
  const W = 72, H = 60
  const p = new Plate(W, H)
  const r = dice(12)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = 1 - Math.hypot((W - x) / W, y / H) * 1.25 + (r() - 0.5) * 0.12
    if (d > 0 && (y + (x >> 3)) % 3 && lit(x, y, d * 0.9)) p.put(x, y, k.lip, 0.2)
  }
  for (let y = -11; y <= 11; y++) for (let x = -8; x <= 8; x++) {
    const d = Math.hypot(x / 8, y / 11)
    if (d < 1 && Math.floor(Math.hypot(x * 1.2, y - 4) + Math.sin(x * 0.7) * 0.8) % 3 === 0) p.put(26 + x, 24 + y, k.lip, 0.14)
  }
  return p
}

/** A mask for big type: whole, but for the pinholes where the plate was tired. */
function wornType(): string {
  const n = 96
  return onCanvas(n, n, g => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, n, n)
    const rnd = dice(41)
    for (let i = 0; i < 150; i++) g.clearRect(Math.floor(rnd() * n), Math.floor(rnd() * n), rnd() < 0.25 ? 2 : 1, 1)
  })
}

/**
 * A cut edge, as a border picture: the lip where the knife went, the line of
 * ink inside it. The line was laid down by hand: here and there it runs a
 * pixel further in. 4 px of corner; the sides are long, so it does not repeat
 * where one can see it.
 */
const CUT = { w: 220, h: 408 }
function cut(k: Inks): Plate {
  const { w, h } = CUT
  const p = new Plate(w, h)
  const edge = (seed: number, len: number, put: (t: number, depth: number, c: RGB) => void) => {
    const r = dice(seed)
    let slip = 0
    let next = 30 + r() * 80
    for (let t = 0; t < len; t++) {
      if (t > next) { slip = 10 + r() * 26; next = t + slip + 90 + r() * 120 }
      slip--
      put(t, 0, k.lip)
      put(t, 1, k.lip)
      if (t < 2 || t > len - 3) continue
      if (slip > 0 && t > 3 && t < len - 4) { put(t, 2, k.lip); put(t, 3, k.ink) } else put(t, 2, k.ink)
    }
  }
  edge(3, w, (t, d, c) => p.put(t, d, c))
  edge(7, w, (t, d, c) => p.put(t, h - 1 - d, c))
  edge(5, h, (t, d, c) => p.put(d, t, c))
  edge(9, h, (t, d, c) => p.put(w - 1 - d, t, c))
  return p
}

/** A torn edge along the top of `stock` (flip it for the bottom): the fibres stand out pale where the sheet parted. */
function torn(k: Inks, stock: RGB, seed: number): Plate {
  const W = 168, H = 9
  const p = new Plate(W, H)
  const r = dice(seed)
  const n = [r() * 6, r() * 6, r() * 6]
  for (let x = 0; x < W; x++) {
    const a = (x / W) * Math.PI * 2
    const y = Math.round(3 + 1.6 * Math.sin(a * 3 + n[0]!) + 1.1 * Math.sin(a * 8 + n[1]!) + 0.7 * Math.sin(a * 19 + n[2]!) + (r() - 0.5) * 1.2)
    const lip = 1 + (r() * 2.4 | 0)
    for (let j = Math.max(0, y); j < H; j++) p.put(x, j, j < y + lip ? k.lip : stock)
    if (r() < 0.1 && y > 0) p.put(x, y - 1, k.lip, 0.7)
  }
  return p
}

/** A bit of tape: the serrated ends, the shine along it, the sheet showing through. */
function tape(k: Inks, side: Side): Plate {
  const W = 40, H = 12
  const p = new Plate(W, H)
  const c: RGB = side === 'a' ? [214, 176, 112] : [120, 200, 230]
  const a = side === 'a' ? 0.72 : 0.4
  for (let y = 0; y < H; y++) {
    const z = y % 4 < 2 ? 0 : 1
    for (let x = z; x < W - (y % 4 < 2 ? 1 : 0); x++) {
      p.put(x, y, c, a)
      if (y === 1 || y === 2 && x % 9 < 5) p.put(x, y, WHITE, 0.35)
      if (y === H - 1) p.put(x, y, k.ink, 0.3)
    }
  }
  for (const [x, l] of [[9, 5], [25, 6], [32, 4]] as const) for (let j = 0; j < l; j++) p.put(x + (j > 3 ? 1 : 0), 4 + j, WHITE, 0.25)
  return p
}

/** The kiosk's awning (`render/exits.ts`, `kioskCanvas`), seen from under its edge: broad stripes, a shaded box along the top, a scalloped hem. */
function awning(side: Side): Plate {
  const W = 20, H = 28
  const p = new Plate(W, H)
  const k = hex('#0b0616')
  const [pink, pinkLo, pinkHi, white, whiteLo, whiteHi] = (side === 'a'
    ? ['#e42a90', '#a11a68', '#ff62b8', '#f0dfd6', '#bfa8b4', '#fff4ea']
    : ['#a3216f', '#6c164d', '#cf3f94', '#a99cc8', '#74679c', '#cbbfe6']).map(hex) as [RGB, RGB, RGB, RGB, RGB, RGB]
  for (let x = 0; x < W; x++) {
    const first = x < W / 2, i = x % (W / 2), last = W / 2 - 1
    const [c, lo, hi] = first ? [pink, pinkLo, pinkHi] : [white, whiteLo, whiteHi]
    const hem = i === 0 || i === last ? 24 : i === 1 || i === last - 1 ? 26 : 27
    for (let y = 0; y < hem; y++) {
      p.put(x, y, y === 0 || y === 21 ? k : y < 4 ? lo : y === 7 || (i === 0 && y < 20) ? hi : y > 18 && y < 21 ? lo : c)
      // The cloth sags between its ribs: a screen of shade down the last third.
      if (y > 12 && y < 19 && i > 0 && lit(x, y, (y - 12) / 14)) p.put(x, y, lo)
    }
    p.put(x, hem, k)
  }
  return p
}

/** A little picture from rows of letters, each letter an ink. */
function sprite(rows: string[], inks: Record<string, RGB>): Plate {
  const p = new Plate(Math.max(...rows.map(r => r.length)), rows.length)
  rows.forEach((row, y) => [...row].forEach((ch, x) => { const c = inks[ch]; if (c) p.put(x, y, c) }))
  return p
}

/** The printer's fist: every old advertisement has one, and it points at what is to be had. */
const HAND = [
  '.......####', '......#oooo##', '.....#ooooooo###########', 'sss##ooooooooooooooooooo#', 's#s#ooooooo#############', 's#s#oooooo#ooooo#', 's#s#ooooooo######',
  's#s#oooooo#oooo#', 's#s#ooooooo#####', 's#s#oooooo#ooo#', 'sss##oooooo###', '.....######',
]
/** The clip on the piece that is chosen. */
const CLIP = [
  '..#####', '.#ccccc#', '#cc###cc#', '#c#...#c#', '#c#####c#', '#c#ccc#c#', '#c#c#c#c#', '#c#c#c#c#', '#c#c#c#c#', '#c#c#c#c#', '#c#c#c#c#', '#c#c#c#c#', '#c#c#c#c#', '#c#c#c###', '#cc##c#', '.#cccc#', '..####',
]

/** The front edge of the counter: a ledge of card, its cut core on top, boards below. */
function ledge(k: Inks, side: Side): Plate {
  const W = 128, H = 64
  const p = new Plate(W, H)
  const r = dice(23)
  const hi = hex(side === 'a' ? '#7a4a62' : '#40349a')
  p.box(k.wood, 0, 0, W, H)
  for (let y = 7; y < H; y++) for (let x = 0; x < W; x++) if (lit(x, y, (y - 5) / 34)) p.put(x, y, k.wood2)
  for (let i = 0; i < 60; i++) { const x = Math.floor(r() * W), y = 8 + Math.floor(r() * (H - 8)), n = 5 + r() * 16; for (let j = 0; j < n; j++) p.put((x + j) % W, y, r() < 0.5 ? k.wood2 : k.ink, 0.45) }
  for (const x of [0, 64]) { p.box(k.ink, x, 7, 1, H); p.box(hi, x + 1, 7, 1, H, 0.6); p.box(k.ink, x + 4, 11, 2, 2); p.box(k.ink, x + 59, 11, 2, 2) }
  p.box(k.ink, 0, 0, W, 1)
  p.box(k.lip, 0, 1, W, 2)
  for (const x of [22, 71, 103]) p.box(k.lip, x, 3, 9, 1)
  for (let x = 0; x < W; x++) if (p.d[(3 * W + x) * 4]! !== k.lip[0]) p.put(x, 3, k.ink); else p.put(x, 4, k.ink)
  for (let x = 0; x < W; x++) if (lit(x, 5, 0.8)) p.put(x, 5, hi)
  p.box(hi, 0, 6, W, 1)
  return p
}

/** A lamp's light on that edge, from the left. */
function spill(c: RGB): Plate {
  const W = 110, H = 30
  const p = new Plate(W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = tone((1 - Math.hypot(x / W, (y - 4) / 40)) * 3, x, y)
    if (n) p.put(x, y, c, n * 0.13)
  }
  return p
}

/** One of the stand's posts: card on edge, cut by hand, so its outline wanders. */
function post(k: Inks): Plate {
  const W = 12, H = 260
  const p = new Plate(W, H)
  const r = dice(31)
  let out = 0, until = 20
  for (let y = 0; y < H; y++) {
    if (y > until) { out = Math.floor(r() * 3); until = y + 14 + r() * 46 }
    p.box(k.ink, out, y, W - out, 1)
    p.box(k.lip, out + 1, y, 2, 1)
    p.box(k.wood, out + 4, y, W - out - 5, 1)
    p.put(out + 4, y, hex('#7a4a62'), 0.7)
    for (let x = out + 5; x < W - 1; x++) if (lit(x, y, 0.35 + x / 40)) p.put(x, y, k.wood2)
  }
  return p
}

// ── The stand's light ───────────────────────────────────────────────────────

/** Which of a few flat tones a level comes to, with a screen of dots only where one turns into the next. */
function tone(t: number, x: number, y: number): number {
  if (t <= 0) return 0
  const f = Math.floor(t)
  return f + (lit(x, y, (t - f - 0.6) / 0.4) ? 1 : 0)
}

/**
 * The stand's own light on what lies there: the board's from above and the two
 * lamps' from the sides, in flat tints. `w` and `h` are CSS px, `open` the
 * sheet (as for `counter`): the light takes its cut edges and the strip under
 * the awning, and leaves what is read alone. On Side B the lamps have changed
 * places, as in the world.
 */
export function standLight(w: number, h: number, side: Side, open: { x: number; w: number } | null): string {
  const W = Math.max(1, Math.ceil(w / PRESS_PX))
  const H = Math.max(1, Math.ceil(h / PRESS_PX))
  const k = INKS[side]
  const p = new Plate(W, H)
  const m = (x: number) => (side === 'a' ? x : W - x)
  const pools = [
    { x: m(W * 0.2), y: 0, rx: W * 0.55, ry: H * 0.62, c: k.spot },
    { x: m(W + 4), y: H * 0.62, rx: W * 0.42, ry: H * 0.6, c: k.cool },
  ]
  const x0 = open ? open.x / PRESS_PX : W, x1 = open ? (open.x + open.w) / PRESS_PX : 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const into = Math.min(x - x0, x1 - x)
    const lets = into < 0 ? 1 : Math.max(0, 1 - into / 9, 0.7 - (y - 9) / 9)
    if (lets <= 0) continue
    for (const o of pools) {
      const n = tone((1 - Math.hypot((x - o.x) / o.rx, (y - o.y) / o.ry)) * 3.4 * Math.min(1, lets), x, y)
      if (n) p.put(x, y, o.c, n * 0.075)
    }
  }
  return p.url()
}

// ── The counter ─────────────────────────────────────────────────────────────

/** A paper lying askew: every pixel asked where on the paper it is, so its edges come out in steps, like everything cut in this world. */
function sheet(p: Plate, k: Inks, o: { x: number; y: number; w: number; h: number; turn: number; stock: RGB; mirror: boolean; seed: number; thick: number; plain?: boolean }) {
  const cos = Math.cos(o.turn), sin = Math.sin(o.turn)
  const hw = o.w / 2, hh = o.h / 2
  const rx = Math.abs(cos) * hw + Math.abs(sin) * hh + 8 + o.thick, ry = Math.abs(sin) * hw + Math.abs(cos) * hh + 8 + o.thick
  const x0 = Math.max(0, Math.floor(o.x - rx)), x1 = Math.min(p.w, Math.ceil(o.x + rx)), y0 = Math.max(0, Math.floor(o.y - ry)), y1 = Math.min(p.h, Math.ceil(o.y + ry))
  const line = dice(o.seed)
  const ends = Array.from({ length: 200 }, () => 0.55 + line() * 0.45)
  const inside = (u: number, v: number) => u >= 0 && v >= 0 && u < o.w && v < o.h
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const on = (dx: number, dy: number) => { const a = x - dx - o.x, b = y - dy - o.y; return [a * cos + b * sin + hw, -a * sin + b * cos + hh] as const }
    const [u, v] = on(0, 0)
    if (inside(u, v)) {
      const m = Math.min(u, v, o.w - 1 - u, o.h - 1 - v)
      p.put(x, y, m < 2 ? k.lip : m < 3 && !o.plain ? k.ink : o.stock)
      if (m <= 9) continue
      // Type too small to read: a masthead, columns of lines, a picture box.
      const uu = (o.mirror ? o.w - u : u) - 12, vv = v - 12
      if (vv < 22) {
        if (vv > 3 && vv < 15 && uu > o.w * 0.2 && uu < o.w * 0.8 - 24 && Math.sin(uu * 0.55 + o.seed) > -0.6 && lit(x, y, 0.8)) p.put(x, y, k.type, 0.8)
        if (Math.floor(vv) === 18) p.put(x, y, k.type, 0.8)
        continue
      }
      const col = o.w > 320 ? 5 : o.w > 150 ? 3 : 2, cw = (o.w - 24) / col
      const ci = Math.floor(uu / cw), cu = uu - ci * cw, row = Math.floor((vv - 22) / 4), rv = vv - 22 - row * 4
      if (uu <= 0 || ci >= col || row < 0) continue
      const e = ends[(row + ci * 61) % 200]!
      if ((row + ci * 13) % 34 < 9) { if (cu < cw - 8 && lit(x, y, 0.2 + 0.5 * e)) p.put(x, y, k.type, 0.55) }
      else if (rv < 1.2 && cu < (cw - 8) * ((row % 7) === 6 ? e * 0.6 : 0.96) && Math.sin(cu * 0.9 + row * 5.1) > -0.7) p.put(x, y, k.type, 0.75)
      continue
    }
    // The pile's side: copies under this one, then the hard shadow.
    let done = false
    for (let t = 1; t <= o.thick && !done; t++) { const [a, b] = on(t * 0.6, t); if (inside(a, b)) { p.put(x, y, t % 2 ? k.ink : k.edge); done = true } }
    if (done) continue
    const [a, b] = on(5 + o.thick * 0.6, 6 + o.thick)
    if (inside(a, b)) p.dim(x, y, 0.42)
  }
}

/** Neon from outside, in dots: the sign's from one side, the lamp's from the other. */
function neon(p: Plate, k: Inks) {
  const { w, h } = p
  // Five steps with dots between, never a smooth fall.
  const step = (x: number, y: number, v: number) => { const t = Math.max(0, v) * 5, f = Math.floor(t); return (f + (lit(x, y, t - f) ? 1 : 0)) / 5 }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = step(x, y, 1 - Math.hypot(x / (w * 0.42), y / (h * 0.75)))
    const b = step(x, y, 1 - Math.hypot((w - x) / (w * 0.42), y / (h * 0.75)))
    if (a) p.add(x, y, k.spot, a * 0.26)
    if (b) p.add(x, y, k.cool, b * 0.2)
  }
}

/**
 * The counter seen from above, with the other papers on it, for a well of
 * `w` × `h` CSS px. `open` is the sheet that lies on top (its left edge and
 * width in CSS px); without one the pile is all there is to see.
 */
export function counter(w: number, h: number, side: Side, open: { x: number; w: number } | null, seed: number): string {
  const W = Math.ceil(w / PRESS_PX), H = Math.ceil(h / PRESS_PX)
  if (W < 8 || H < 8) return ''
  const k = INKS[side]
  const p = new Plate(W, H)
  const r = dice(seed)
  // Boards, worn.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const b = Math.floor(y / 26), v = y % 26
    p.put(x, y, v === 0 ? k.ink : (b % 2 ? lit(x, y, 0.4) : v === 1) ? k.wood2 : k.wood)
  }
  for (let i = 0; i < H * 1.2; i++) { const x = r() * W, y = r() * H, n = 4 + r() * 18, c = r() < 0.5 ? k.wood2 : k.ink; for (let j = 0; j < n; j++) p.put(x + j, y, c, 0.5) }
  neon(p, k)
  const phone = !!open && (W - (open.w / PRESS_PX)) / 2 <= 20
  const wide = Math.min(250, Math.round(W * 0.78))
  const s = open ? { x: Math.round(open.x / PRESS_PX), w: Math.round(open.w / PRESS_PX) } : { x: Math.round((W - wide) / 2), w: wide }
  const flip = side === 'a' ? 1 : -1
  /** How much counter shows beside the open paper: a lot on a desktop, slivers on a phone. */
  const room = open ? (W - s.w) / 2 : 40
  // Beside a phone's sheet there is no room for a pile to be seen as one: a single paper, and only its corner.
  if (phone && open) sheet(p, k, { x: s.x + s.w / 2 + flip * 4, y: H / 2 + 6, w: s.w - 7, h: H - 8, turn: flip * Math.min(0.03, 9 / H), stock: k.rose, mirror: side === 'b', seed: seed + 1, thick: 0, plain: true })
  const pile = phone ? [] : [k.rose, k.news, k.sky, k.aged]
  pile.reverse().forEach((stock, i) => {
    const depth = pile.length - i // 1 lies right under the open sheet
    const way = flip * (depth % 2 ? 1 : -1)
    const lean = room > 60 ? 0.006 + depth * 0.0075 : 0.003 + depth * 0.0035
    sheet(p, k, {
      x: s.x + s.w / 2 + way * (room > 60 ? 7 + depth * 4 : 5 + depth * 2), y: open ? H / 2 + 4 + depth * 2 : H / 2 + 26 - depth * 3,
      w: s.w + (room > 60 ? 4 : 0), h: open ? H - 20 + depth * 4 : H, turn: way * lean * (open ? 1 : 3),
      stock, mirror: side === 'b', seed: seed + depth, thick: depth === pile.length ? 7 : 1,
    })
  })
  // The open sheet's own hard shadow, all the way down.
  if (open) for (let y = 0; y < H; y++) for (let x = 0; x < (room > 60 ? 5 : room > 20 ? 3 : 1); x++) p.dim(s.x + s.w + x, y, 0.42)
  // Under the awning it is dark: a hard line and then dots.
  for (let y = 0; y < 16; y++) for (let x = 0; x < W; x++) if (y < 9 || lit(x, y, 1 - (y - 8) / 8)) p.dim(x, y, 0.45)
  return p.url()
}

// ── The cassette ────────────────────────────────────────────────────────────

/** The whole cassette that lies by an open piece, in its own pixels, and the window its reels turn in. */
export const CASSETTE = { w: 94, h: 62, window: { x: 17, y: 21, w: 55, h: 17 } }

/** The shell: card like everything else, a label the page writes on, screws. The reels are the page's (they turn). */
function cassette(side: Side): Plate {
  const k = INKS[side]
  const { w: W, h: H, window: win } = CASSETTE
  const p = new Plate(W, H)
  const [sh, hi, lo] = (side === 'a' ? ['#43315f', '#5c4680', '#2c1e44'] : ['#2a2068', '#40349a', '#181242']).map(hex) as [RGB, RGB, RGB]
  // Shadow, thickness, lip, ink, shell.
  p.box([8, 4, 16], 4, 5, W - 4, H - 5, 0.5)
  p.box(k.ink, 0, 0, W - 3, H - 3)
  p.box(k.edge, 1, 1, W - 4, H - 4)
  p.box(k.lip, 0, 0, W - 5, H - 5)
  p.box(k.ink, 1, 1, W - 7, H - 7)
  p.box(sh, 2, 2, W - 9, H - 9)
  p.box(hi, 2, 2, W - 9, 1)
  for (let y = 4; y < H - 9; y++) for (let x = 3; x < W - 8; x++) if (lit(x, y, (y / H) * 0.5)) p.put(x, y, lo)
  // The label, cut from the paper it came with, a band of the spot colour along its foot.
  const lx = 7, lw = W - 19, ly = 6, lh = 36
  p.box(k.ink, lx - 1, ly - 1, lw + 2, lh + 2)
  p.box(hex(side === 'a' ? '#efe3ca' : '#d8c9b2'), lx, ly, lw, lh)
  p.box(k.ink, lx, ly + 12, lw, 1, 0.8)
  p.box(hex(side === 'a' ? '#c4126f' : '#1b8fae'), lx, ly + lh - 5, lw, 3)
  p.box(k.ink, win.x - 1, win.y - 1, win.w + 2, win.h + 2)
  p.box(hex('#12081e'), win.x, win.y, win.w, win.h)
  // The foot, where the heads go in.
  const fy = H - 17
  for (let y = 0; y < 10; y++) { const s = 17 - (y >> 1); p.box(y === 0 ? k.ink : lo, s, fy + y, W - 5 - s * 2, 1); p.put(s, fy + y, k.ink); p.put(W - 6 - s, fy + y, k.ink) }
  for (const x of [25, 34, W - 41, W - 32]) { p.box(k.ink, x, fy + 4, 3, 3); p.put(x + 1, fy + 5, k.edge) }
  for (const [x, y] of [[4, H - 13], [W - 13, H - 13]] as const) { p.box(k.ink, x, y, 4, 4); p.box(k.edge, x + 1, y + 1, 2, 2); p.put(x + 1, y + 1, k.lip) }
  return p
}

// ── The set for a side ──────────────────────────────────────────────────────

const printed: Partial<Record<Side, Record<string, string>>> = {}

/** The style sheet's pictures for one side, as `--nw-*` addresses, drawn the first time they are asked for. */
export function press(side: Side): Record<string, string> {
  const had = printed[side]
  if (had) return had
  const k = INKS[side]
  const out: Record<string, string> = {}
  const set = (name: string, url: string) => { if (url) out[`--nw-${name}`] = `url("${url}")` }
  set('grain', newsprint(side).url())
  set('worn', wornType())
  set('cut', cut(k).url())
  set('torn', torn(k, k.slip, 4).url())
  set('tape', tape(k, side).url())
  set('awning', awning(side).url())
  set('cassette', cassette(side).url())
  set('ledge', ledge(k, side).url())
  set('spill', spill(k.spot).url())
  set('spill-far', spill(k.cool).url())
  set('post', post(k).url())
  set('hand', sprite(HAND, { '#': side === 'a' ? k.ink : k.lip, o: side === 'a' ? k.lip : k.ink, s: hex(side === 'a' ? '#c4126f' : '#2fd9ff') }).url())
  set('clip', sprite(CLIP, { '#': k.ink, c: hex(side === 'a' ? '#c4126f' : '#2fd9ff') }).url())
  if (side === 'b') { set('sheen', sheen().url()); set('rubbed', rubbed(k).url()) }
  return (printed[side] = out)
}

// ── The picture desk ────────────────────────────────────────────────────────

/** The first picture in a cleaned piece, for the front page. */
export function firstPicture(html: string): string | null {
  const m = /<img src="(https:[^"]+)"/.exec(html)
  return m ? m[1]!.replace(/&amp;/g, '&') : null
}

function loadPicture(src: string): Promise<HTMLImageElement | null> {
  return new Promise(done => {
    const im = new Image()
    const late = setTimeout(() => done(null), 8000)
    im.crossOrigin = 'anonymous'
    im.referrerPolicy = 'no-referrer'
    im.onload = () => { clearTimeout(late); done(im) }
    im.onerror = () => { clearTimeout(late); done(null) }
    im.src = src
  })
}

/** Longer than this and a picture is taken down in one go first: the canvases on the way would not fit in a phone. */
const DESK_PX = 1600

/**
 * A picture as this press prints it: one ink in a coarse screen of dots, and
 * the spot colour, laid down a pixel out of register, wherever the picture was
 * warm. The tones are drawn together to three before the screen (solid, half,
 * clear) and grain is melted: a night full of lit windows prints as static
 * otherwise. On newsprint the ink is the dark and the paper the light;
 * on the carbon the light is rubbed out of the coating, so the picture is
 * the right way round on both. `w` × `h` CSS px, cut to fill. What is not
 * printed is left clear. Empty when the picture cannot be had.
 */
export async function halftone(src: string, w: number, h: number, side: Side): Promise<string> {
  const im = await loadPicture(src)
  if (!im || !im.naturalWidth) return ''
  const W = Math.max(8, Math.floor(w / PRESS_PX))
  const H = Math.max(8, Math.floor(h / PRESS_PX))
  const ink = side === 'a' ? '#1d1230' : '#e6d9c4', spot = side === 'a' ? '#c4126f' : '#1fa9c4'
  return onCanvas(W, H, g => {
    // A small picture shows less of the scene, so what it is of keeps its size.
    const s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * (W < 200 ? 1.3 : 1.06)
    const dw = im.naturalWidth * s; const dh = im.naturalHeight * s
    g.imageSmoothingQuality = 'high'
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    // Down by halves: one long step skips rows, and a skyline comes out as static.
    let from: CanvasImageSource = im
    let fw = im.naturalWidth; let fh = im.naturalHeight
    const steps: HTMLCanvasElement[] = []
    while (fw > dw * 2) {
      const k = Math.min(0.5, DESK_PX / Math.max(fw, fh))
      const c = document.createElement('canvas')
      c.width = Math.ceil(fw * k); c.height = Math.ceil(fh * k)
      const cg = c.getContext('2d')
      if (!cg) break
      cg.imageSmoothingQuality = 'high'
      cg.drawImage(from, 0, 0, c.width, c.height)
      steps.push(c)
      from = c; fw = c.width; fh = c.height
    }
    g.drawImage(from, (W - dw) / 2, (H - dh) * 0.4, dw, dh)
    for (const c of steps) c.width = c.height = 0
    let px: Uint8ClampedArray
    try { px = g.getImageData(0, 0, W, H).data } catch { g.clearRect(0, 0, W, H); return }
    let lum = new Float32Array(W * H)
    const warm = new Float32Array(W * H)
    for (let i = 0; i < W * H; i++) {
      const r = px[i * 4]!; const gg = px[i * 4 + 1]!; const b = px[i * 4 + 2]!
      lum[i] = 0.3 * r + 0.55 * gg + 0.15 * b
      warm[i] = Math.max(r, gg, b) < 60 ? 0 : (r - Math.min(gg, b)) / Math.max(r, gg, b)
    }
    // Halfway to the calmest quarter of each pixel's neighbourhood: grain melts together, outlines stay.
    const raw = lum
    const at = (x: number, y: number) => raw[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]!
    lum = new Float32Array(W * H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let calm = Infinity, mean = 0
      for (const [qx, qy] of [[-2, -2], [0, -2], [-2, 0], [0, 0]] as const) {
        let a = 0, b = 0
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const v = at(x + qx + i, y + qy + j); a += v; b += v * v }
        a /= 9
        const v = b / 9 - a * a
        if (v < calm) { calm = v; mean = a }
      }
      lum[y * W + x] = (raw[y * W + x]! + mean) / 2
    }
    // The darkest tenth and the lightest twentieth go solid and clear: the game's pictures are dusk, and dusk prints as mud.
    const sorted = Float32Array.from(lum).sort()
    const lo = sorted[Math.floor(sorted.length * 0.1)]!
    const hi = Math.max(lo + 24, sorted[Math.floor(sorted.length * 0.95)]!)
    g.clearRect(0, 0, W, H)
    const grey = (x: number, y: number) => Math.min(1, Math.max(0, (lum[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]! - lo) / (hi - lo)))
    const dots: [number, number][] = []
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = grey(x, y)
      const around = (grey(x - 1, y) + grey(x + 1, y) + grey(x, y - 1) + grey(x, y + 1)) / 4
      // Three tones, a narrow slope between them.
      const v = Math.pow(Math.min(1, Math.max(0, t + (t - around) * 0.7)), 0.85) * 2, n = Math.floor(v)
      const level = (n + Math.min(1, Math.max(0, (v - n - 0.4) / 0.2))) / 2
      const screen = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16
      if ((level < screen) === (side === 'a')) dots.push([x, y])
      const c = warm[y * W + x]!
      if (c > 0.36 && t > 0.3 && c * 1.1 > (BAYER[(x & 3) * 4 + (y & 3)]! + 0.5) / 16) { g.fillStyle = spot; g.fillRect(x + 1, y + 1, 1, 1) }
    }
    g.fillStyle = ink
    for (const [x, y] of dots) g.fillRect(x, y, 1, 1)
  })
}

// ── Datelines ───────────────────────────────────────────────────────────────

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']

/** `2026-10-20` as a dateline: `TUESDAY 20 OCTOBER 2026`, or `20 OCT 2026` when short. */
export function dateline(iso: string, short = false): string {
  const [y, m, d] = iso.split('-').map(Number)
  const month = MONTHS[(m ?? 0) - 1]
  if (!y || !month || !d) return iso
  if (short) return `${d} ${month.slice(0, 3)} ${y}`
  return `${DAYS[new Date(Date.UTC(y, m! - 1, d)).getUTCDay()]} ${d} ${month} ${y}`
}
