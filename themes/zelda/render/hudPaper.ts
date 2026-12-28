/**
 * The frame round the picture, cut from the same paper as the world: a sheet of cream card with a torn foot and a bit
 * of tape for what is said, dusk card with its edge cut pale for the hearts, and a label maker's tape for every name (who
 * speaks, a door, the answer pointed at). On Side B each of them is the same shape as lines of light on the dark
 * (`skinFor`). And the strip a boss's name and strength stand on (`drawBossStrip`).
 *
 * All of it is hard px on the HUD's own grid, painted once for each size and kept.
 */
import type { Aside, GameState, Enemy } from '../types'
import { BIG, bossOpen } from '../engine/index'
import { BESTIARY } from '../bestiary'
import { drawText, textWidth, GLYPH_H } from '../../base/pixel/font'
import { keptMap } from '../../base/pixel/kept'
import { makeCanvas } from './sheet'
import { BANNER_TIME, NEON_SKIN, NOTHING, type Box, type HudSkin } from './hud'
import type { FrameUI, SafeInsets } from './renderer'

type G = CanvasRenderingContext2D
type Side = 'A' | 'B'
/** What a px of a drawing is painted with; null: nothing. */
type Inks = (x: number, y: number) => string | null

const kept = keptMap<string, HTMLCanvasElement>()

/** A drawing `w` by `h`, painted row by row in runs of one ink, and kept under `key`. */
function print(key: string, w: number, h: number, ink: Inks): HTMLCanvasElement {
  const had = kept.get(key)
  if (had) return had
  if (kept.size > 60) kept.delete(kept.keys().next().value!)
  const c = makeCanvas(w, h)
  const q = c.getContext('2d')!
  for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
    const now = ink(x, y)
    let end = x + 1
    while (end < w && ink(end, y) === now) end++
    if (now) { q.fillStyle = now; q.fillRect(x, y, end - x, 1) }
    x = end
  }
  kept.set(key, c)
  return c
}

const speck = (a: number, b: number) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

/** A sort of card: its face and the specks in it, the edge the light falls on, the edge in shade, the line round it and what it throws on the world. */
interface Stock { body: string; fleck: string; lit: string; shade: string; line: string; fall: string }
const LINE = '#0b0616'
const NIGHT: Stock = { body: '#0b0a2a', fleck: '#1b1a56', lit: '#5cf8e0', shade: '#2a7f9c', line: '#04040e', fall: 'rgba(4,4,14,0.55)' }
const STOCK = {
  A: {
    card: { body: '#f0e2c6', fleck: '#e2cfae', lit: '#fffaec', shade: '#c0a488', line: LINE, fall: 'rgba(11,6,22,0.5)' },
    dusk: { body: '#241a3c', fleck: '#30234c', lit: '#f0d8b4', shade: '#a88c86', line: LINE, fall: 'rgba(11,6,22,0.5)' },
    /** The dusk card with the last heart on it: its edge goes warm, and stays so, so that it is seen without a blink. */
    last: { body: '#38162e', fleck: '#451c38', lit: '#ff7aa8', shade: '#c03a68', line: LINE, fall: 'rgba(11,6,22,0.5)' },
  },
  B: { card: NIGHT, dusk: { ...NIGHT, lit: '#2a7f9c', shade: '#1f5a80' }, last: { ...NIGHT, body: '#260a30', lit: '#ff5fd0', shade: '#a8348c' } },
} satisfies Record<Side, Record<string, Stock>>
type Sort = keyof typeof STOCK.A

/** Which edge of a sheet was torn and not cut: its foot (a talk), both its ends (a banner). */
type Torn = 'foot' | 'ends' | null
/** Long bites and short ones, 0 to 3 px. */
const bite = (at: number, seed: number) => Math.min(3, Math.floor(speck(at >> 2, seed) * 2.4 + speck(at, seed + 9) * 1.2))

/** Tape over the sheet's top edge, near its right end: sellotape, see-through, a little of the edge in it. */
const TAPE = { A: ['#ffb3cf', '#f07fae', '#c94f86'], B: ['#ffb0ec', '#ff5fd0', '#8a2a7c'] } as const
const TAPE_W = 19

/** Room round a sheet on its canvas: its line, on the far sides the shade it throws, and over it the tape. */
const RIM = 1
const FALL = 3
const OVER = 4

function sheet(g: G, side: Side, sort: Sort, x: number, y: number, w: number, h: number, torn: Torn = null, taped = false): Box {
  const over = taped ? OVER : RIM
  const c = print(`${side}${sort}${torn}${taped}:${w}:${h}`, w + RIM + FALL, h + over + FALL, (cx, cy) => {
    const k = STOCK[side][sort]
    const i = cx - RIM
    const j = cy - over
    const on = (px: number, py: number) => {
      if (px < 0 || py < 0 || px >= w || py >= h) return false
      if (torn === 'foot') return py < h - bite(px, w) && !(py === 0 && (px === 0 || px === w - 1))
      if (torn === 'ends') return px >= bite(py, w) && px < w - bite(py, w + 5)
      return !((px === 0 || px === w - 1) && (py === 0 || py === h - 1))
    }
    if (taped) {
      const tx = i - (w - 15 - TAPE_W)
      const ty = j + 3
      if (ty >= 0 && ty < 6 && tx >= (speck(ty, 3) > 0.5 ? 1 : 0) && tx < TAPE_W - (speck(ty, 5) > 0.5 ? 1 : 0)) return TAPE[side][ty === 0 || (tx + ty * 2) % 7 === 0 ? 0 : ty === 5 ? 2 : 1]
    }
    if (!on(i, j)) return on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1) ? k.line : on(i - 2, j - 2) ? k.fall : null
    const cut = !on(i, j - 1) || !on(i - 1, j)
    if (side === 'A' && torn === 'foot') {
      // Where it was torn the white core of the card shows, and over it lies its own shade.
      if (!on(i, j + 1)) return k.lit
      if (!on(i, j + 2)) return k.shade
    }
    if (torn === 'ends' && (!on(i - 1, j) || !on(i + 1, j))) return k.lit
    if (cut) return k.lit
    if (!on(i, j + 1) || !on(i + 1, j)) return k.shade
    return speck(i, j) > 0.985 ? k.fleck : k.body
  })
  g.drawImage(c, x - RIM, y - over)
  return [x - RIM, y - over, c.width, c.height]
}

/** The label maker's tapes: the ribbon, its lit edge, its low edge, and the letters pressed out of it. */
const LABEL = {
  A: ['#b02a5c', '#e0608a', '#701438', '#fff4e4'],
  B: ['#141a5c', '#ff5fd0', '#8a2a7c', '#ffd0f4'],
  /** Luna's own. */
  luna: ['#2a4aa8', '#6a90e8', '#16285e', '#eef4ff'],
} as const

/** A length of it, cut off with the machine's own teeth. */
function label(g: G, of: keyof typeof LABEL, x: number, y: number, w: number, h: number): Box {
  const [body, lit, low] = LABEL[of]
  const c = print(`label${of}:${w}:${h}`, w + 4, h + 4, (cx, cy) => {
    const i = cx - 1
    const j = cy - 1
    const on = (px: number, py: number) => px >= 0 && py >= 0 && px < w && py < h && !((px === 0 || px === w - 1) && py % 2 === 1)
    if (!on(i, j)) return on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1) ? LINE : on(i - 1, j - 2) ? 'rgba(11,6,22,0.5)' : null
    return j === 0 ? lit : j === h - 1 ? low : body
  })
  g.drawImage(c, x - 1, y - 1)
  return [x - 1, y - 1, w + 4, h + 4]
}

const HEART = ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...']
/** Face, light, shade, its cut edge; and of the hole it leaves: the dark, the lip in shade, the lip in light. */
const HEARTS = {
  A: ['#ff2f78', '#ff9cc0', '#a8124c', '#fff2dc', '#07040e', '#53406a', '#a08ab4'],
  B: ['#ff3fae', '#ffd0f4', '#7a1a68', '#5cf8e0', '#04040e', '#1f5a80', '#3aa0b8'],
} as const

/** A heart pressed out of the card, or the hole it was pushed out of: `left` halves of it are there. The `last` one has a crease down it. */
function heart(side: Side, left: number, last: boolean): HTMLCanvasElement {
  const [face, light, low, rim, hole, dark, lip] = HEARTS[side]
  const on = (x: number, y: number) => HEART[y]?.[x] === '#'
  return print(`heart${side}${left}${last}`, 10, 9, (cx, cy) => {
    const x = cx - 1
    const y = cy - 1
    const there = left >= 2 || (left === 1 && x < 4)
    if (on(x, y)) {
      if (!there) return !on(x, y - 1) ? '#000000' : hole
      if (last && x === 3 + (y % 2) && y > 0) return low
      return !on(x, y - 1) || (x === 1 && y === 1) ? light : !on(x, y + 1) || !on(x + 1, y) || (left === 1 && x === 3) ? low : face
    }
    if (!on(x - 1, y) && !on(x + 1, y) && !on(x, y - 1) && !on(x, y + 1)) return null
    // (The light comes from the upper left: it falls on the hole's far lip.)
    return there ? rim : on(x, y - 1) || on(x - 1, y) ? lip : dark
  })
}

/** What goes, thins out in the checks of a print: of what is painted in `b`, `left` of it (0 to 1) stays. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
function thin(g: G, b: Box, left: number) {
  const n = Math.round(left * 8) * 2
  if (n >= 16) return
  const p = g.createPattern(print(`thin${n}`, 4, 4, (x, y) => (BAYER[y * 4 + x]! >= n ? '#000000' : null)), 'repeat')
  if (!p) return
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = p
  g.fillRect(...b)
  g.restore()
}

/** The turn-the-page mark: a pip of the label's red, up and down a px. */
function more(ink: string) {
  return (g: G, x: number, y: number, time: number) => {
    g.fillStyle = ink
    const at = y - 2 - (Math.floor(time * 3) % 2)
    for (let j = 0; j < 3; j++) g.fillRect(x + j, at + j, 5 - 2 * j, 1)
  }
}

/** What is written on a card with: the words, and the quiet ones. (No shadow: on paper ink has none.) */
const INK = { A: { text: '#2a1838', dim: '#6a5068', shadow: undefined }, B: { text: '#d8f4ff', dim: '#8f9ce4', shadow: undefined } } as const

const dress = (side: Side): HudSkin => ({
  // (The menu's pages lie on their own dark veil and keep the colours they have: only what is written on card takes card's.)
  ...NEON_SKIN,
  panel: (g, x, y, w, h, tone) => { sheet(g, side, 'card', x, y, w, h, tone === 'hot' ? 'foot' : null, tone === 'hot' && w > 90) },
  tray: (g, x, y, w, h, last) => sheet(g, side, last ? 'last' : 'dusk', x, y, w, h),
  // A strip torn off the same sheet: it comes in from the left, and goes as print goes.
  banner(g, text, t, vw, vh, still) {
    const w = textWidth(text) + 24
    const x = Math.round((vw - w) / 2) - (still ? 0 : Math.ceil(Math.max(0, 1 - t * 6) * 4) * 2)
    const y = Math.round(vh * 0.22) - 5
    const b = sheet(g, side, 'card', x, y, w, GLYPH_H + 10, 'ends')
    drawText(g, text, x + 12, y + 5, INK[side].text)
    thin(g, b, Math.min(1, t * 8, (BANNER_TIME - t) * 3))
    return b
  },
  heart: (left, last) => heart(side, left, last),
  heartStep: 10,
  plate: true,
  label: { draw: (g, x, y, w, h) => { label(g, side, x, y, w, h) }, text: LABEL[side][3], shadow: LABEL[side][2], key: '#ffe08a' },
  more: more(side === 'A' ? '#b02a5c' : '#5cf8e0'),
  card: INK[side],
})
/** Side A: now, in card. */
export const PAPER_A: HudSkin = dress('A')
/** Side B: then, in light. */
export const PAPER_B: HudSkin = dress('B')

/** A dress, and while it is taking over the one it takes over from and how far down the screen it has come (0 to 1): `Kit.hudLayer`. */
export interface Dress { skin: HudSkin; from?: { skin: HudSkin; mix: number } }

/** What the HUD wears in this frame; `turning`: what is left of the tape's turn to the side it is on (1 to 0), whose line goes down the screen from the top. */
export function skinFor(s: GameState, _ui: FrameUI, turning = 0): Dress {
  const [skin, old] = s.view === 'iso' ? [PAPER_B, PAPER_A] : [PAPER_A, PAPER_B]
  return turning > 0.01 ? { skin, from: { skin: old, mix: 1 - turning } } : { skin }
}

/**
 * One row over somebody's head: a length of label tape, Luna's in her blue; a ghost has no tape, only letters of light.
 * (x, y): the middle of its foot; it keeps 4 px off the sides of a screen `vw` wide. 28 letters fit the narrowest phone.
 * `tip`: the tape's nick towards who says it, at that x, under the tape or (`up`) over it.
 */
export function drawAside(g: G, x: number, y: number, text: string, who: 'luna' | 'ghost' | 'town', side: Side, vw: number, tip?: { x: number; up: boolean }): Box {
  const w = textWidth(text) + 8
  const at = Math.max(4, Math.min(vw - w - 4, Math.round(x - w / 2)))
  const top = Math.round(y) - ROW_H
  if (who === 'ghost') {
    for (let i = 0; i < 9; i++) if (i !== 4) drawText(g, text, at + 3 + (i % 3), top + 1 + Math.floor(i / 3), '#04040e')
    drawText(g, text, at + 4, top + 2, '#c8fff0')
    return [at, top, w, ROW_H]
  }
  const of = who === 'luna' ? 'luna' : side
  const b = label(g, of, at, top, w, ROW_H)
  if (tip) {
    const px = Math.max(at + 6, Math.min(at + w - 7, Math.round(tip.x)))
    for (let i = 0; i < TIP; i++) {
      const row = tip.up ? top - 1 - i : top + ROW_H + i
      const half = TIP - 1 - i
      g.fillStyle = LINE
      g.fillRect(px - half - 1, row, half * 2 + 3, 1)
      if (i === TIP - 1) g.fillRect(px, row + (tip.up ? -1 : 1), 1, 1)
      g.fillStyle = LABEL[of][tip.up ? 1 : 2]
      g.fillRect(px - half, row, half * 2 + 1, 1)
    }
  }
  drawText(g, text, at + 4, top + 2, LABEL[of][3], LABEL[of][2])
  return tip ? [b[0], b[1] - (tip.up ? TIP : 0), b[2], b[3] + TIP] : b
}
const ROW_H = GLYPH_H + 4
/** How far the nick stands out. */
const TIP = 3

/** Where things are for a row, all in the HUD's own px. */
export interface RowPlace {
  vw: number
  vh: number
  /** Clear of the notch. */
  safe: { top: number; right: number; left: number }
  side: Side
  /** Under the hearts' foot, and how far across they reach. */
  hudEnd: number
  hudFoot: number
  /** The ground at a point in tiles, and the row over the head of a person who stands there. */
  place(x: number, y: number): { x: number; y: number }
  head(x: number, y: number, tall?: number): number
  /** How tall whoever says it is, px of their drawing. */
  tall: number
  /** Half a person's breadth. */
  half: number
  /** The name that is up over a machine or a door, if one is. */
  name: Box
  reduced: boolean
}

/** On which side of whoever says it a row lies: it stays there as they walk, for as long as it can (one is reading it). */
let lies: { of: Aside | null; low: boolean } = { of: null, low: false }
const COMES = 0.12
const GOES = 0.2

/**
 * A row in passing (`engine/asides.ts`) where it belongs: over the head of whoever says it, or at their feet when over it
 * would be on the hero (she walks a step behind him, so on the way up he is just over her), on the hearts or on the name
 * of a machine. Nobody in the picture, no row. It rises into place and goes as print goes; with reduced motion on it is
 * there, and then not.
 */
export function layAside(g: G, a: Aside, hero: { x: number; y: number }, p: RowPlace): Box {
  const at = p.place(a.x, a.y)
  if (at.x < -p.half || at.x > p.vw + p.half || at.y < 0 || p.head(a.x, a.y, p.tall) > p.vh) return NOTHING
  const w = textWidth(a.line) + 8
  const { top, left, right } = p.safe
  const x = Math.max(left + 4, Math.min(p.vw - right - w - 4, Math.round(at.x - w / 2)))
  const h = p.place(hero.x, hero.y)
  const [heroTop, heroFoot] = [p.head(hero.x, hero.y) - 2, h.y + 3]
  /** Would a row whose foot is on `y` be over him? */
  const onHim = (y: number) => x < h.x + p.half + 2 && x + w > h.x - p.half - 2 && y > heroTop && y - ROW_H - TIP < heroFoot
  /** The name of a machine or a door goes first: is a row there in its way? */
  const [nx, ny, nw, nh] = p.name
  const onName = (y: number) => nw > 0 && x < nx + nw + 2 && x + w > nx - 2 && y + TIP + 3 > ny && y - ROW_H - TIP - 2 < ny + nh
  /** As high as it may lie: on the screen, clear of the hearts and of the corner's chart. */
  const roof = ROW_H + 3 + Math.max(top, x < p.hudEnd + 3 ? p.hudFoot : 0, x + w > p.vw - right - CORNER_W ? top + CORNER_FOOT : 0)
  const free = (y: number) => !onHim(y) && !onName(y)
  const over = p.head(a.x, a.y, p.tall) - TIP - 1
  const under = at.y + ROW_H + TIP + 4
  const [canOver, canUnder] = [over >= roof && free(over), under - TIP - 1 >= roof && free(under)]
  if (lies.of !== a) lies = { of: a, low: false }
  if (lies.low ? !canUnder : !canOver && canUnder) lies.low = !lies.low
  // (With no room for it on the screen over a head, a little lower; never on him.)
  const foot = lies.low ? under : Math.max(over, roof)
  if (!lies.low && !free(foot)) return NOTHING
  const still = p.reduced
  const comes = still ? 1 : Math.min(1, a.t / COMES)
  const box = drawAside(g, x + w / 2, foot + Math.round((1 - comes) * 3) * (lies.low ? -1 : 1), a.line, a.who, p.side, p.vw, { x: at.x, up: lies.low })
  if (!still) thin(g, box, Math.min(1, 0.4 + a.t / COMES, (a.stays - a.t) / GOES))
  return box
}

// ---- a boss's strip ---------------------------------------------------------------------------------------------

/** Where a boss's strip may lie, all in the HUD's own px. */
export interface StripPlace {
  vw: number
  vh: number
  /** What the notch, the status bar and the home bar take. */
  safe: SafeInsets
  /** Where the hearts and the counters end: on their right, and at their foot. */
  hudEnd: number
  hudFoot: number
  /** The row the hero stands on. */
  heroRow: number
  time: number
  reduced: boolean
  touch: boolean
  /** The name of the place is up. */
  named: boolean
  /** The bosses who are in this room and seen, the fallen with them. */
  foes: readonly Enemy[]
}

/** The narrowest strip that holds the longest name between its reels. */
const LEAST = 116
/** The corner's chart, on the right at the top: what it takes across, and the row under it. */
const CORNER_W = 62
const CORNER_FOOT = 51
/** The bosses in the order of the book: their place on the tape. Six on the first side, then the wood's. */
const TRACKS = BESTIARY.filter(b => b.boss)
const SIDE_A = 6

/** The strip as it lies: whose it is, since when, how much of him it shows (of each, where they are two), how long he has been down, whether at the foot of the screen. */
const strip = { of: '', t: 0, shown: [] as number[], down: 0, at: 0, low: true }
/** How long the strip takes to slide in, how fast (of the whole, a second) the tape follows a blow, and how long it stays when he has fallen. */
const SLIDE = 0.16
const RUN = 0.55
const STAYS = 1.4

/** Does a boss have his strength on the strip? Then there is no bar over his head. (In the rooms, that is: a side view keeps the bar.) */
export const onStrip = (e: Enemy, s: GameState): boolean => BIG.has(e.kind) && e.cell >= 0 && e.cell === s.zoneIndex && !s.map.side

/** What is left of him: its face, its light, its shade; and of two, the left track and the right one, as their beam is cyan and pink. */
const TAPES = {
  A: { shut: ['#d8245f', '#ff8ab4', '#8a103c'], open: ['#ffb81c', '#fff0a0', '#c47a10'], left: ['#19b8d0', '#8af4ff', ''], right: ['#e8307c', '#ff9cc0', ''] },
  B: { shut: ['#ff3fae', '#ffd0f4', '#8a1a68'], open: ['#ffd23f', '#fff6c0', '#c48a18'], left: ['#2ff3ff', '#d8fcff', ''], right: ['#ff3fae', '#ffd0f4', ''] },
} as const

const REEL = 6
/** A reel with `wound` of the tape on it (0 to 1), its hub's four teeth straight or, half a step on, aslant. */
function reel(g: G, side: Side, cx: number, cy: number, wound: number, turn: number) {
  const k = STOCK[side].card
  const step = Math.round(wound * 6)
  const aslant = turn % 2 !== 0
  g.drawImage(print(`reel${side}${step}${aslant}`, 13, 13, (px, py) => {
    const x = px - REEL
    const y = py - REEL
    const d = Math.hypot(x, y)
    if (d > 6.4) return null
    const hole = d < 1.5 && (aslant ? Math.abs(x) === Math.abs(y) : !x || !y)
    return d > 5.6 || hole ? k.line : d < 2.6 ? k.lit : d <= 2.6 + step / 2 ? (side === 'A' ? '#5a3a30' : '#a8348c') : side === 'A' ? k.shade : k.body
  }), cx - REEL, cy - REEL)
}

/**
 * Who he is, on the spine of a cassette's card, and what is left of his tape: it runs from the one reel to the other as
 * he is worn down, gold and cut in notches while the blade can take more. The twins are one tape in stereo: a track for
 * each, in the colour of its own end of the beam between them. Beside a keyboard it lies at the foot of the screen, over
 * the wall that is there, and while the hero stands so low, as on touch, at the top: between the hearts and the chart, or
 * on an upright phone under them. Away while somebody talks.
 */
export function drawBossStrip(g: G, s: GameState, skin: HudSkin, at: StripPlace): Box {
  const foes = at.foes
  const n = TRACKS.findIndex(b => b.id === foes[0]?.kind)
  const of = n < 0 ? '' : `${s.map.id}:${foes[0]!.cell}`
  // (The masks that hang beside BERT are foes of his kind, with no strength of their own.)
  const his = foes.filter(e => !e.ai.mask)
  const left = his.map(e => (e.dead ? 0 : Math.max(0, e.hp) / e.maxHp))
  const alive = left.some(l => l > 0)
  const dt = Math.max(0, Math.min(0.1, at.time - strip.at))
  strip.at = at.time
  // (He who lies there already when the hero comes in has none.)
  if (strip.of !== of || (alive && strip.down)) Object.assign(strip, { of, t: 0, shown: left, down: alive ? 0 : STAYS, low: true })
  if (!of || strip.down >= STAYS) return NOTHING
  // A dialog in this room is his: the strip comes when it has been said.
  if (s.dialog) { strip.t = 0; if (!alive) strip.down = STAYS; return NOTHING }
  // (Nor does it come in under the name of the place.)
  if (at.named && !strip.t) return NOTHING
  strip.t += dt
  if (!alive) strip.down += dt
  strip.shown = left.map((l, i) => (at.reduced ? l : Math.max(l, (strip.shown[i] ?? 0) - RUN * dt)))
  const wound = strip.shown.reduce((a, l) => a + l, 0) / his.length

  const { vw, vh, safe } = at
  const low = !at.touch && at.heroRow < vh - (strip.low ? 40 : 56)
  if (low !== strip.low) Object.assign(strip, { low, t: 0 })
  const beside = vw - safe.right - CORNER_W - at.hudEnd - 4
  const top = !low && beside >= LEAST
  // (Upright it keeps to the chart's left where that is wide enough: a row higher, off what stands along the back wall.)
  const lane = vw - safe.right - CORNER_W - safe.left - 2
  const under = !low && !top && lane >= LEAST
  const w = Math.min(top ? beside : under ? lane : vw - safe.left - safe.right - 14, 264)
  const one = w >= 236
  const h = one ? 15 : 25
  const x = top ? at.hudEnd + 4 + Math.floor((beside - w) / 2) : under ? safe.left + 2 : safe.left + Math.round((vw - safe.left - safe.right - w) / 2)
  const slide = at.reduced ? 0 : Math.ceil(Math.max(0, 1 - strip.t / SLIDE, 1 - (STAYS - strip.down) / SLIDE) * 3) * 8
  const y = low ? vh - safe.bottom - h - 4 + slide : (top ? safe.top + 3 : Math.max(at.hudFoot + 4, vw - safe.right - CORNER_W < x + w ? safe.top + CORNER_FOOT : 0)) - slide

  const side: Side = skin === PAPER_B ? 'B' : 'A'
  const ink = INK[side]
  const b = sheet(g, side, 'card', x, y, w, h)
  const track = `TRACK ${n < SIDE_A ? n + 1 : n + 1 - SIDE_A}`
  const name = TRACKS[n]!.name
  const tx = one ? x + 6 : x + 19
  // (His place on the tape gives way where the strip is short.)
  const text = w < 166 ? 0 : textWidth(track) + 5
  if (text) drawText(g, track, tx, y + 4, ink.dim)
  drawText(g, name, tx + text, y + 4, ink.text)
  // The tape between its reels.
  const x0 = one ? tx + text + textWidth(name) + 21 : x + 18
  const x1 = x + w - 19
  const row = one ? y + 5 : y + 14
  const mid = one ? y + 7 : y + 13
  const room = x1 - x0
  const box = (c: string, dx: number, dy: number, bw: number, bh: number) => { g.fillStyle = c; g.fillRect(x0 + dx, row + dy, bw, bh) }
  box(STOCK[side].card.line, -1, -1, room + 2, 7)
  // (The empty length is darker than the tape on the reels: the red has to be told from it by those who see no red.)
  box(side === 'A' ? '#2e1c20' : '#141a5c', 0, 0, room, 5)
  const two = his.length > 1
  his.forEach((e, i) => {
    const open = !two && bossOpen(e)
    const [face, lit, foot] = TAPES[side][two ? (i ? 'right' : 'left') : open ? 'open' : 'shut']
    const from = i * 3
    const high = two ? 2 : 5
    const now = left[i]! > 0 ? Math.max(1, Math.round(room * left[i]!)) : 0
    // What the last blow took goes pale before it runs off.
    box(side === 'A' ? '#fff2dc' : '#d8f4ff', 0, from, Math.round(room * strip.shown[i]!), high)
    box(face, 0, from, now, high)
    box(lit, 0, from, now, 1)
    if (!two) box(foot, 0, 4, now, 1)
    if (open) for (let n = 5; n < now; n += 6) box(STOCK[side].card.line, n, 1, 1, 3)
  })
  const turn = Math.round((1 - wound) * 40)
  reel(g, side, x0 - 9, mid, wound, turn)
  reel(g, side, x1 + 9, mid, 1 - wound, turn)
  return b
}
