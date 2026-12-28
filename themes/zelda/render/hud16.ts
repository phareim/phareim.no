/**
 * The 16-bit view's HUD skin at double density: every logical pixel of the
 * layout is two pixels here (`hudLayer` scales the canvas 2×, so half a unit
 * is one pixel). The window is the console RPG's: a gradient that changes a
 * little on every scanline, in the steps the machine's fifteen-bit colour
 * allowed, behind a bevelled border (two pixels of white and a softer one
 * inside) with round corners, an inner dark line and a soft shadow on the
 * world. The lettering is font16.ts, the
 * hearts, the counters' icons and the pointing hand are drawn here, and the
 * few other icons are the classic sprites through EPX; so is one of these the
 * studio has redrawn.
 */
import { drawText16, textWidth16, wrapText16 } from '../../base/pixel/font16'
import { epxCanvas } from '../../base/pixel/epx'
import { makeCanvas, paintRows, sprite } from './sheet'
import type { HudFont, HudSkin } from './hud'
import { keptMap } from '../../base/pixel/kept'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement

/** Under the letters in a window, and round the ones that lie straight on the world. */
const SHADOW = '#0a0c38'
const RIM = '#06081f'

const FONT: HudFont = {
  width: text => textWidth16(text) / 2,
  wrap: (text, maxWidth) => wrapText16(text, maxWidth * 2),
  // The capitals are twelve pixels in the layout's fourteen-pixel line: one pixel down. Text handed the rim colour lies on the world and gets a line all the way round.
  draw: (g, text, x, y, color, shadow) => drawText16(g, text, x, y + 0.5, color, shadow ?? SHADOW, 0.5, shadow === RIM ? 'rim' : 'drop'),
}

// ---------------------------------------------------------------------------
// The window
// ---------------------------------------------------------------------------

interface Tone { top: [number, number, number]; bottom: [number, number, number]; hi: string; lo: string; hi2: string; lo2: string }
const TONES: Record<'hot' | 'cool', Tone> = {
  // Deep blue down to indigo: the dialog box, a label's plate, the view in use.
  hot: { top: [58, 74, 204], bottom: [36, 14, 104], hi: '#ffffff', lo: '#aab2ea', hi2: '#c8d0ff', lo2: '#6c74c4' },
  // Sea green down to night blue: the pause screen, the item box, a name plate.
  cool: { top: [34, 132, 164], bottom: [12, 44, 92], hi: '#ffffff', lo: '#a4c8e4', hi2: '#c4ecff', lo2: '#5c98c0' },
}

/** A filled box with its corners cut: `cuts[i]` pixels off each end of row i from the top and from the bottom. */
function box(g: G, x: number, y: number, w: number, h: number, cuts: number[], fill: string) {
  g.fillStyle = fill
  const n = Math.min(cuts.length, Math.floor(h / 2))
  for (let i = 0; i < n; i++) {
    const c = Math.min(cuts[i]!, Math.floor(w / 2))
    g.fillRect(x + c, y + i, w - c * 2, 1)
    g.fillRect(x + c, y + h - 1 - i, w - c * 2, 1)
  }
  g.fillRect(x, y + n, w, h - n * 2)
}

/** One channel in the machine's five bits. */
const five = (v: number) => Math.min(248, Math.round(v / 8) * 8)

/** Room on the canvas left of and over the window (its outline), and right of and under it (outline and shadow). */
const LEAD = 1
const TRAIL = 5

/** A window of w × h pixels, drawn once: outline, bevel, gradient, inner line, and its shadow on the world. */
function paintWindow(w: number, h: number, tone: Tone): Canvas {
  const c = makeCanvas(w + LEAD + TRAIL, h + LEAD + TRAIL)
  const g = c.getContext('2d')!
  const round = [3, 2, 1]
  // The shadow, in three steps that soften its edge.
  box(g, 3, 4, w + 2, h + 2, [4, 2, 1, 1], 'rgba(4,4,30,0.14)')
  box(g, 2, 3, w + 2, h + 2, round, 'rgba(4,4,30,0.2)')
  box(g, 1, 2, w + 2, h + 2, round, 'rgba(4,4,30,0.22)')
  box(g, 0, 0, w + 2, h + 2, round, '#070a2c')
  // The border, three pixels of light: two of the brightest and a softer one inside, each darker along the bottom and the right.
  box(g, 1, 1, w, h, [2, 1], tone.lo)
  box(g, 1, 1, w - 2, h - 2, [2, 1], tone.hi)
  box(g, 3, 3, w - 4, h - 4, [1], tone.lo2)
  box(g, 3, 3, w - 5, h - 5, [1], tone.hi2)
  // The gradient: a new colour wherever the five-bit value of a channel changes.
  const rows = h - 6
  for (let r = 0; r < rows; r++) {
    const f = rows > 1 ? r / (rows - 1) : 0
    const ch = (i: number) => five(tone.top[i]! + (tone.bottom[i]! - tone.top[i]!) * f)
    g.fillStyle = `rgb(${ch(0)},${ch(1)},${ch(2)})`
    g.fillRect(4, 4 + r, w - 6, 1)
  }
  // The dark line inside the border, heavier under the top and the left edge where the border's own shadow falls.
  g.fillStyle = 'rgba(6,8,44,0.62)'
  g.fillRect(4, 4, w - 6, 1)
  g.fillRect(4, 5, 1, h - 7)
  g.fillStyle = 'rgba(6,8,44,0.36)'
  g.fillRect(5, h - 3, w - 7, 1)
  g.fillRect(w - 3, 5, 1, h - 8)
  return c
}

/** The windows painted so far, by size and tone (a number made of the three in `panel`). */
const windows = keptMap<number, Canvas>()

function panel(g: G, x: number, y: number, w: number, h: number, tone: 'hot' | 'cool' = 'hot') {
  const pw = Math.max(8, Math.round(w * 2))
  const ph = Math.max(8, Math.round(h * 2))
  const key = (pw * 8192 + ph) * 2 + (tone === 'hot' ? 0 : 1)
  let c = windows.get(key)
  if (!c) {
    // Sizes come and go with what is said; the few on screen are painted again when the store is emptied.
    if (windows.size > 40) windows.clear()
    c = paintWindow(pw, ph, TONES[tone])
    windows.set(key, c)
  }
  g.drawImage(c, Math.round(x * 2) / 2 - LEAD / 2, Math.round(y * 2) / 2 - LEAD / 2, c.width / 2, c.height / 2)
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

const INK: Record<string, string> = {
  k: '#12061c', // rim
  w: '#ffffff',
  m: '#ffa0e4', // light on the heart
  p: '#ff3aa8',
  P: '#c2187c', // the heart's shaded side
  D: '#7c0e58',
  K: '#2c1e58', // an empty heart, and the lighter line inside its rim that shows it against a dark sky
  u: '#7462b8',
  g: '#c8cef4', // the glove's shade
  e: '#eaffb4', // the bit: a cut stone, lit from the upper left
  l: '#b6ff4a',
  d: '#7cd238',
  L: '#4f9a2a',
  f: '#2c661c',
  b: '#3f6fe0', // the bomb
  B: '#1f3a94',
  N: '#131f5a',
  y: '#ffd23f', // fuse and key
  Y: '#c4861c',
  E: '#fff1b0',
  o: '#ff8a3d',
  // The silver of a heart turned to a clip.
  v: '#ffffff', x: '#c9d0de', X: '#8b93a8',
}

/** The hearts, twice as fine as the classic 8 × 8: a light on the left lobe, a shaded right side, a dark rim. */
const HEART_FULL = [
  '..kkkk...kkkk...',
  '.kmmppk.kppppk..',
  'kmwwpppkpppppPk.',
  'kmwpppppppppPPk.',
  'kmppppppppppPPk.',
  'kpppppppppppPPk.',
  'kppppppppppPPDk.',
  '.kpppppppppPDk..',
  '..kpppppppPDk...',
  '...kpppppPDk....',
  '....kpppPDk.....',
  '.....kpPDk......',
  '......kDk.......',
  '.......k........',
  '................',
  '................',
]
const HEART_HALF = [
  '..kkkk...kkkk...',
  '.kmmppk.kuuuuk..',
  'kmwwpppkuKKKKuk.',
  'kmwppppkKKKKKuk.',
  'kmpppppkKKKKKuk.',
  'kppppppkKKKKKuk.',
  'kppppppkKKKKKuk.',
  '.kpppppkKKKKuk..',
  '..kppppkKKKuk...',
  '...kpppkKKuk....',
  '....kppkKuk.....',
  '.....kpkuk......',
  '......kkk.......',
  '.......k........',
  '................',
  '................',
]
const HEART_EMPTY = [
  '..kkkk...kkkk...',
  '.kuuuuk.kuuuuk..',
  'kuKKKKukuKKKKuk.',
  'kuKKKKKuKKKKKuk.',
  'kuKKKKKKKKKKKuk.',
  'kuKKKKKKKKKKKuk.',
  'kuKKKKKKKKKKKuk.',
  '.kuKKKKKKKKKuk..',
  '..kuKKKKKKKuk...',
  '...kuKKKKKuk....',
  '....kuKKKuk.....',
  '.....kuKuk......',
  '......kuk.......',
  '.......k........',
  '................',
  '................',
]
const BIT = [
  '......kkkk......',
  '.....kellLk.....',
  '....keelllLk....',
  '...keewllllLk...',
  '..kelwwlllldLk..',
  '.kellwllllldLLk.',
  'kellllllllddLLLk',
  'klllllllldddLLLk',
  'klllllllddddLLfk',
  'kdlllllddddLLLfk',
  '.kddlldddLLLLfk.',
  '..kdddddLLLLfk..',
  '...kdddLLLLfk...',
  '....kdLLLLfk....',
  '.....kLLffk.....',
  '......kkkk......',
]
const BOMB = [
  '...........kk...',
  '..........kyok..',
  '.........kYyk...',
  '........kYYk....',
  '....kkkkkkk.....',
  '..kkbbbbBBkk....',
  '.kbbwbbbbBBBk...',
  '.kbwwbbbbBBBk...',
  'kbbwbbbbBBBBBk..',
  'kbbbbbbbBBBBBk..',
  'kbbbbbbBBBBBBk..',
  'kbbbbbBBBBBBNk..',
  '.kbbBBBBBBBNk...',
  '.kBBBBBBBBNNk...',
  '..kkBBBBNNkk....',
  '....kkkkkk......',
]
const KEY = [
  '................',
  '................',
  '................',
  '..kkkk..........',
  '.kEEyyk.........',
  'kEykkyYk........',
  'kEk..kyYkkkkkkkk',
  'kyk..kyyyyyyyyYk',
  'kyykkyYYYYYYYYYk',
  '.kyyYYkkkkkYkYk.',
  '..kkkk....kYkYk.',
  '..........kkkkk.',
  '................',
  '................',
  '................',
  '................',
]
const BIG_KEY = [
  '................',
  '....kkkkkk......',
  '...kEEyyEEk.....',
  '..kEykppkyEk....',
  '..kEkppppkEk....',
  '..kEykppkyEk....',
  '...kEEyyEEk.....',
  '....kkYYkk......',
  '.....kyYk.......',
  '.....kyYkkk.....',
  '.....kyYYYk.....',
  '.....kyYkk......',
  '.....kyYkkk.....',
  '.....kyYYYk.....',
  '.....kkkkk......',
  '................',
]
const DRAWN: Record<string, string[]> = { hud_heart_full: HEART_FULL, hud_heart_half: HEART_HALF, hud_heart_empty: HEART_EMPTY, hud_bit: BIT, hud_bomb: BOMB, hud_key: KEY, hud_bigkey: BIG_KEY }

/** The pointing glove at an answer. */
const HAND = [
  '.....kkkk.....',
  '....kwwwwkkkk.',
  '.kkkwwwwwwwwwk',
  'kwwwwwwwwwwwwk',
  'kwwwwwwkkkkkk.',
  'kwwwwwwwwk....',
  'kwwwwwwgk.....',
  'kwwwwwwwwk....',
  '.kwwwwwgk.....',
  '..kggggk......',
  '...kkkk.......',
]

const drawn = keptMap<string, Canvas>()
/** What each classic sprite canvas is shown as. A sprite the studio redraws is a new canvas, so it is looked at again. */
const shown = new WeakMap<Canvas, Canvas>()

function art(name: string, rows: string[]): Canvas {
  let c = drawn.get(name)
  if (!c) { c = paintRows(rows, INK); drawn.set(name, c) }
  return c
}

/**
 * A sprite at twice its pixels: the drawing here when there is one, else the classic one (or the studio's) through EPX.
 */
function icon(name: string): Canvas {
  const spr = sprite(name)
  let big = shown.get(spr)
  if (!big) {
    const rows = DRAWN[name]
    // Core 16-bit HUD icons stay consistently crisp in HIRES_WINDOW_SKIN (prevents mixed 8-bit/16-bit hearts when
    // studio.phareim.no tweaks a classic 8-bit icon like `hud_heart_empty` or `hud_bomb`).
    big = rows ? art(name, rows) : epxCanvas(spr)
    shown.set(spr, big)
  }
  return big
}

/** The heart pieces as one heart in four parts, for each count found, and the two hearts they were cut from. */
let quartered: { full: Canvas; empty: Canvas; by: Array<Canvas | undefined> } | null = null

/**
 * The heart pieces found, as quarters of one heart (top left, top right,
 * bottom left, bottom right), as large as the items over it: the HUD's heart
 * cut in four on its own pixels, then through EPX like the item pictures.
 */
function pieces(g: G, x: number, y: number, have: number) {
  const full = icon('hud_heart_full')
  const empty = icon('hud_heart_empty')
  if (!quartered || quartered.full !== full || quartered.empty !== empty) quartered = { full, empty, by: [] }
  const n = Math.max(0, Math.min(4, Math.floor(have)))
  let c = quartered.by[n]
  if (!c) {
    const cut = makeCanvas(16, 16)
    const cg = cut.getContext('2d')!
    cg.drawImage(empty, 0, 0)
    for (let i = 0; i < n; i++) {
      const sx = i % 2 ? 8 : 0
      const sy = i > 1 ? 7 : 0
      cg.drawImage(full, sx, sy, 8, i > 1 ? 9 : 7, sx, sy, 8, i > 1 ? 9 : 7)
    }
    // The cuts between the quarters.
    cg.fillStyle = INK.k!
    cg.fillRect(7, 2, 1, 11)
    cg.fillRect(1, 6, 13, 1)
    c = epxCanvas(cut)
    quartered.by[n] = c
  }
  // Sixteen logical px, centred on the label's line like the things carried at the row's other end.
  g.drawImage(c, x, y - 4, 16, 16)
}

/** The "more" mark: a small arrow that dips and comes back, and is gone for a moment in between. */
function more(g: G, x: number, y: number, time: number) {
  const beat = (time * 1.6) % 1
  if (beat > 0.72) return
  const dy = beat > 0.36 ? 0.5 : 0
  const rows = [10, 8, 6, 4, 2]
  rows.forEach((n, r) => {
    g.fillStyle = SHADOW
    g.fillRect(x + (10 - n) / 4 + 0.5, y + dy + r / 2 + 0.5, n / 2, 0.5)
  })
  rows.forEach((n, r) => {
    g.fillStyle = r === 0 ? '#e4fbff' : '#8cecff'
    g.fillRect(x + (10 - n) / 4, y + dy + r / 2, n / 2, 0.5)
  })
}

/** The glove points at the answer and nudges toward it. */
function pointer(g: G, x: number, y: number, time: number) {
  const c = art('hand', HAND)
  const dx = Math.floor(time * 3) % 2 === 0 ? 0 : 0.5
  g.drawImage(c, x - 1 + dx, y + 1, c.width / 2, c.height / 2)
}

// ---------------------------------------------------------------------------
// The coarse stand-in, and the skin
// ---------------------------------------------------------------------------

const WINDOW_HOT = ['#3a46c8', '#2f38b0', '#262c98', '#1d2180', '#151868'] as const
const WINDOW_COOL = ['#1f7a9a', '#1a6888', '#155676', '#104464', '#0b3252'] as const
const windowCache = keptMap<string, HTMLCanvasElement>()

function paintWindowPanel(g: G, x: number, y: number, w: number, h: number, tone: 'hot' | 'cool') {
  const bands = tone === 'hot' ? WINDOW_HOT : WINDOW_COOL
  for (let r = 0; r < h; r++) {
    const f = (r / Math.max(1, h - 1)) * (bands.length - 1)
    const i = Math.min(bands.length - 1, Math.floor(f))
    g.fillStyle = bands[i]!
    g.fillRect(x, y + r, w, 1)
    // The row before a band changes is every other pixel of the next one.
    if (f - i > 0.75 && i + 1 < bands.length) {
      g.fillStyle = bands[i + 1]!
      for (let c = (r + x) % 2; c < w; c += 2) g.fillRect(x + c, y + r, 1, 1)
    }
  }
  // Bevel: dark outside, white, then a soft blue inside.
  g.fillStyle = '#0a0e30'
  g.fillRect(x + 2, y - 1, w - 4, 1); g.fillRect(x + 2, y + h, w - 4, 1)
  g.fillRect(x - 1, y + 2, 1, h - 4); g.fillRect(x + w, y + 2, 1, h - 4)
  g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 1); g.fillRect(x + w - 2, y, 2, 1); g.fillRect(x + w - 1, y + 1, 1, 1)
  g.fillRect(x, y + h - 1, 2, 1); g.fillRect(x, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 1, 2, 1); g.fillRect(x + w - 1, y + h - 2, 1, 1)
  g.fillStyle = '#f4f6ff'
  g.fillRect(x + 2, y, w - 4, 1); g.fillRect(x + 2, y + h - 1, w - 4, 1)
  g.fillRect(x, y + 2, 1, h - 4); g.fillRect(x + w - 1, y + 2, 1, h - 4)
  g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + w - 2, y + 1, 1, 1); g.fillRect(x + 1, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 2, 1, 1)
  g.fillStyle = 'rgba(160,190,255,0.5)'
  g.fillRect(x + 2, y + 1, w - 4, 1)
  g.fillRect(x + 1, y + 2, 1, h - 4)
  g.fillStyle = 'rgba(6,8,40,0.45)'
  g.fillRect(x + 2, y + h - 2, w - 4, 1)
  g.fillRect(x + w - 2, y + 2, 1, h - 4)
}

/**
 * A 16-bit window: a blue gradient in bands (the machine had the colours for
 * it, and a dither where two bands meet), a white bevel, corners cut round.
 * Cached by size and tone in a small LRU so dithered borders aren't drawn pixel-by-pixel each frame.
 */
function windowPanel(g: G, x: number, y: number, w: number, h: number, tone: 'hot' | 'cool' = 'hot') {
  const iw = Math.max(4, Math.round(w))
  const ih = Math.max(4, Math.round(h))
  const key = `${iw}:${ih}:${tone}`
  let c = windowCache.get(key)
  if (c) {
    windowCache.delete(key)
    windowCache.set(key, c)
  } else {
    if (windowCache.size >= 16) windowCache.delete(windowCache.keys().next().value!)
    c = makeCanvas(iw + 2, ih + 2)
    paintWindowPanel(c.getContext('2d')!, 1, 1, iw, ih, tone)
    windowCache.set(key, c)
  }
  g.drawImage(c, Math.round(x) - 1, Math.round(y) - 1)
}

/** The same windows at the layout's own px, for a screen with no finer px to draw them with. */
export const WINDOW_SKIN: HudSkin = {
  panel: windowPanel,
  text: '#ffffff', shadow: '#0a0e30', dim: '#b8c8ff', faint: '#6a78c0',
  hot: '#ff9ad8', cool: '#8fe8ff', prize: '#ffe066', ok: '#a8f070',
  outline: '#0a0e30', veil: 'rgba(8,10,44,0.72)', slot: 'rgba(160,190,255,0.14)', off: '#2a3080',
}

/** The isometric view's windows at double density: `kit.hudLayer(…, HIRES_WINDOW_SKIN)`. */
export const HIRES_WINDOW_SKIN: HudSkin = {
  panel,
  density: 2,
  font: FONT,
  icon,
  more,
  pointer,
  pieces,
  plate: true,
  underHud: true,
  coarse: () => WINDOW_SKIN,
  text: '#ffffff', shadow: SHADOW, dim: '#b8c6fa', faint: '#7482cc',
  hot: '#ff8fd4', cool: '#8cecff', prize: '#ffe070', ok: '#aaf472',
  outline: RIM, veil: 'rgba(8,10,44,0.72)', slot: 'rgba(170,196,255,0.16)', off: '#262c7c',
}
