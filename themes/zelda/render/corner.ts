/**
 * The top right corner as one object: a tactile Craft-Paper Cassette J-Card holding the minimap chart (or indoor
 * doorway stub) with a 45° dog-ear fold, lined J-card index stripe, and an Analog Cassette Reel / A-B Stamp on the
 * right edge. Clicking/tapping the cassette (or pressing V) flips Cassette Polarity between SIDE A (`'flat'`, Paper
 * `□` blocks up) and SIDE B (`'iso'`, Neon-CRT `◇` blocks up) right inside Paper Theatre, spinning the dual miniature
 * tape-reel hubs and flashing `SIDE A` or `SIDE B` on the tag for 1.4 s. On 2D side-view maps (`kind === 'side'`),
 * the cassette is pinned to `SIDE A`.
 *
 * Units: u is the corner's unit (1 CSS px on a 390 phone, 2 on a 1280 desktop). The art is on a 2 u grid, L, and
 * everything here but `cornerLayout` is in L on one canvas of CORNER_W × CORNER_H: the caller scales a context by
 * 2u and `paintCorner` draws whole px on it. The chart is one L a tile: a window of 40 × 40 tiles about the hero's
 * tile, kept inside the land (a smaller land is centred, ink round it).
 *
 * Pure but for the context `paintCorner` is handed: `renderCorner` returns the picture as colours.
 */
import type { GameState, MapDef, ViewSide, World } from '../types'
import { mapDef, mapInfo } from '../engine/map'
import { DAY, DAY_LENGTH } from '../engine/day'
import { glyphAbove, glyphRows, textWidth } from '../../base/pixel/font'
import {
  CHART_INKS, chartLayer, chartLook, chartMarks, drawChartMarks, hasChart, HERO_BLINK, HERO_BODY, HERO_CORE,
  type Box, type ChartView, type MarkInks,
} from './worldMap'
import type { HudSkin } from './hud'

export type { Box, ChartMark, LandPass } from './worldMap'
export { chartMarks, chartNight, hasChart, landPasses, nightLevel } from './worldMap'

// ---- the pure helpers ----------------------------------------------------------------------------------------

/** The canvas, in L: the frame hangs from its top right, the longest tag fits under it. */
export const CORNER_W = 112
export const CORNER_H = 72
/** The frame's right edge and top row on the canvas, in L; two L stay free past them for the ink ring and the gold one. */
const XR = CORNER_W - 2
const Y0 = 2
/** The window, in tiles, and the frame's height in L. */
export const CHART_TILES = 40
/** The stub's side, in L, and how far its right edge stands from the frame's. */
export const STUB = 24
const STUB_IN = 25
export const GEM_W = 12
export const GEM_H = 14
/** Per paper step (0..5): how far the Cassette A/B stamp glides down the tilted right edge. */
const GEM_PAPER_TOP = [0, 1, 2, 4, 5, 6] as const
export const TURN_STEPS = 5
/** How long the arrival tag and a refusal stand, a Cassette flip tag stands (1.4 s), reels spin, and a press is lit. */
export const TAG_TIME = 1.6
export const CASSETTE_TAG_TIME = 1.4
export const FLIP_SPIN_TIME = 0.45
export const PRESS_TIME = 0.09

/** Craft-paper & Analog Cassette J-Card palette for the permanent Paper Theatre corner & MAP page dress. */
export const PAPER_CORNER_COLORS = {
  rim: '#f6efe2',
  flap: '#e8d8bc',
  back: '#d8c3a2',
  crease: '#a88f6e',
  ink: '#26182c',
  door: '#f0dfc4',
  stubA: '#352342',
  stubB: '#26182c',
  stripeA: '#e08a4c',
  stripeB: '#ff4fb8',
  jcardRule: '#c8b28e',
  crtRim: '#2ff3ff',
} as const

/**
 * G4 cut-paper card & embossed label-maker tape palettes for corner tags & plates,
 * matching `render/hudPaper.ts` (`STOCK` / `LABEL` / `INK`) pixel-for-pixel across Side A & Side B.
 */
export const CORNER_TAG_STYLE = {
  flat: {
    card: { body: '#f0e2c6', fleck: '#e2cfae', lit: '#fffaec', shade: '#c0a488', line: '#0b0616', text: '#2a1838', shadow: null as string | null, fall: 'rgba(11,6,22,0.5)' },
    dusk: { body: '#241a3c', fleck: '#30234c', lit: '#f0d8b4', shade: '#a88c86', line: '#0b0616', text: '#fff6e5', shadow: null as string | null, fall: 'rgba(11,6,22,0.5)' },
    tape: { body: '#b02a5c', fleck: '#b02a5c', lit: '#e0608a', shade: '#701438', line: '#0b0616', text: '#fff4e4', shadow: '#701438' as string | null, fall: 'rgba(11,6,22,0.5)' },
  },
  iso: {
    card: { body: '#0b0a2a', fleck: '#1b1a56', lit: '#5cf8e0', shade: '#2a7f9c', line: '#04040e', text: '#d8f4ff', shadow: null as string | null, fall: 'rgba(4,4,14,0.55)' },
    dusk: { body: '#0b0a2a', fleck: '#1b1a56', lit: '#2a7f9c', shade: '#1f5a80', line: '#04040e', text: '#d8f4ff', shadow: null as string | null, fall: 'rgba(4,4,14,0.55)' },
    tape: { body: '#141a5c', fleck: '#141a5c', lit: '#ff5fd0', shade: '#8a2a7c', line: '#04040e', text: '#ffd0f4', shadow: '#8a2a7c' as string | null, fall: 'rgba(4,4,14,0.55)' },
  },
} as const

export type CornerTagKind = keyof typeof CORNER_TAG_STYLE.flat

/** The paper-fold step: permanently full Paper Theatre Craft-Paper J-Card (`TURN_STEPS`). */
export function paperStep(paper?: number): number {
  if (paper === undefined) return TURN_STEPS
  return Math.round(Math.max(0, Math.min(1, paper)) * TURN_STEPS)
}

/** Kept for renderer/shell compatibility: Paper Theatre has zero camera roll (north-up). */
export function turnAmount(radians: number): number {
  return Math.max(0, Math.min(1, (radians || 0) / (Math.PI / 4)))
}

/** Kept for pure helper compatibility. */
export function turnStep(e: number): number {
  return Math.round(Math.max(0, Math.min(1, e || 0)) * TURN_STEPS)
}

export type SunPhase = 'stuck' | 'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk' | 'night'

/** What the day clock shows (`engine/day.ts`). Null: the Sun Prism is not won, the sun stands still. */
export function sunPhase(daytime: number | null): SunPhase {
  if (daytime === null) return 'stuck'
  const t = ((daytime % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH
  if (t < DAY.blueEve) return 'dusk'
  if (t < DAY.blueMorn) return 'night'
  if (t < DAY.morning) return 'dawn'
  if (t < DAY.noon) return 'morning'
  if (t < DAY.noonEnd) return 'noon'
  if (t < DAY.afternoon) return 'afternoon'
  return 'dusk'
}

export type PinName = 'SIDE A'

/**
 * The name on a pinned cassette's plate, or null where Cassette Polarity can flip freely:
 * pinned to `SIDE A` on 2D side-view maps (`kind === 'side'`), free on every other map.
 */
export function pinName(def: { kind?: MapDef['kind'] } | undefined): PinName | null {
  return def?.kind === 'side' ? 'SIDE A' : null
}

/** What a tap on a pinned cassette says. */
export const refusalTag = (pin: PinName) => `${pin} ONLY HERE`
/** The first visit's two lessons. */
export const NUDGE_TAG = { gem: 'TAP TAPE: FLIP', chart: 'TAP MAP: MENU' } as const

/**
 * What a tap on a pinned cassette says: on the tag, and in the live region for a screen reader. Null where polarity
 * can flip freely.
 */
export function oneViewWords(def: { kind?: MapDef['kind'] } | undefined): { tag: string; said: string } | null {
  const pin = pinName(def)
  if (!pin) return null
  return { tag: refusalTag(pin), said: 'Side A only here' }
}

/** What the tag says when Paper Theatre's module failed to load or threw. */
export const VIEW_NOT_LOADED = 'STAGE NOT LOADED'

/** What the tag says when flipping polarity would raise a block under the hero. */
export const STAND_CLEAR = 'STAND CLEAR'

/** Analog Cassette Polarity labels: `SIDE A` (`'flat'`, Paper `□`) ↔ `SIDE B` (`'iso'`, Neon-CRT `◇`). */
export const CASSETTE_TAGS: Readonly<Record<ViewSide, string>> = { flat: 'SIDE A', iso: 'SIDE B' }

/** Chrome alpha helper (always opaque in unified Paper Theatre). */
export function chromeAlpha(e: number): number {
  return Math.min(1, Math.abs(e - 0.5) / 0.2)
}

/** An area's name as the arrival tag says it: capitals, a leading THE dropped. */
export function areaTag(name: string): string {
  return name.toUpperCase().replace(/^THE\s+/, '')
}

/** How far gone the corner is, `ms` after it was sent away: 1–3 the dither steps (75, 50, 25 %), 4 gone; at once when motion is reduced. */
export function awayStep(ms: number, reduced: boolean): 0 | 1 | 2 | 3 | 4 {
  if (ms < 0) return 0
  if (reduced) return 4
  return Math.min(4, 1 + Math.floor(ms / AWAY_STEP_MS)) as 1 | 2 | 3 | 4
}
/** One dither step, ms. */
export const AWAY_STEP_MS = 40

/**
 * Coming back, `ms` after the corner was wanted again: the same steps the other way (25, 50, 75 %, whole), the first
 * at once. `from`: how far gone it was. At once when motion is reduced.
 */
export function backStep(ms: number, from: 0 | 1 | 2 | 3 | 4, reduced: boolean): 0 | 1 | 2 | 3 | 4 {
  if (reduced || from === 0) return 0
  return Math.max(0, Math.min(from, 3) - Math.floor(ms / AWAY_STEP_MS)) as 0 | 1 | 2 | 3
}

// ---- where things lie, in L ----------------------------------------------------------------------------------

/** What decides the corner's shape: all `cornerLayout` needs to know. */
export interface CornerShape {
  /** There is a chart (`hasChart`); else the stub. */
  chart: boolean
  /** Retained for caller compatibility; Craft-Paper J-Card always stays north-up (`step = 0`). */
  e?: number
  /** Retained for caller compatibility; Craft-Paper J-Card is permanently full (`paperStep = TURN_STEPS`). */
  paper?: number
  /** The cassette pinned on `kind === 'side'` maps (`pinName`). */
  pinned: PinName | null
  /** There is a cassette toggle (always, today). Defaults to true. */
  gem?: boolean
  /** The words on the plate under the chart. */
  tag?: string | null
  /** Active Analog Cassette polarity (`'flat'` = SIDE A, `'iso'` = SIDE B). */
  side?: ViewSide
}

export interface Parts {
  step: number
  /** Always `TURN_STEPS` (5) for the permanent Craft-Paper Cassette J-Card. */
  paperStep: number
  /** The frame without its ring: the J-Card trapezoid, or the indoor stub. */
  frame: Box
  /** The Analog Cassette A/B Stamp on the right edge. */
  gem: Box | null
  chain: Box | null
  plate: Box | null
  tag: Box | null
}

export const PLATE_H = 13
export const CAP_W = 9
export const CAP_H = 11

interface FrameSpans {
  w: number
  h: number
  /** Left column (inclusive) relative to `frame.x`, per row `0..h-1`. */
  left: number[]
  /** Right column (exclusive) relative to `frame.x`, per row `0..h-1`. */
  right: number[]
  /** Top-edge perspective inset (L). */
  inset: number
  /** Top-left folded dog-ear corner size in L. */
  fold: number
}

/** Per-row horizontal spans `[left, right)` of the Craft-Paper Cassette J-Card trapezoid (or indoor stub). */
function frameSpans(parts: Parts, chart: boolean): FrameSpans {
  const p = parts.paperStep
  if (!chart) {
    const h = STUB
    const w = STUB
    const fold = Math.min(5, p + 1)
    const left: number[] = []
    const right: number[] = []
    for (let j = 0; j < h; j++) {
      const notch = j === 0 || j === h - 1 ? 1 : 0
      const dog = j < fold ? fold - j : 0
      left.push(Math.max(notch, dog))
      right.push(w - notch)
    }
    return { w, h, left, right, inset: 0, fold }
  }
  // Permanent Craft-Paper Cassette J-Card trapezoid sheet with 45° top-left dog-ear fold.
  const w = CHART_TILES + 2 * p
  const h = CHART_TILES
  const inset = Math.round(p * 1.4)
  const fold = p + 2
  const left: number[] = []
  const right: number[] = []
  for (let j = 0; j < h; j++) {
    const taper = Math.round(inset * (1 - j / (h - 1)))
    const dog = j < fold ? fold - j : 0
    left.push(taper + dog)
    right.push(w - taper)
  }
  return { w, h, left, right, inset, fold }
}

export function cornerParts(sh: CornerShape): Parts {
  const step = 0
  const pStep = TURN_STEPS
  const w = sh.chart ? CHART_TILES + 2 * pStep : STUB
  const h = sh.chart ? CHART_TILES : STUB
  const frame: Box = { x: sh.chart ? XR - w : XR - (sh.gem === false ? 0 : STUB_IN) - STUB, y: Y0, w, h }
  const gem: Box | null = sh.gem === false ? null : {
    x: XR - GEM_W,
    y: sh.chart ? Y0 + GEM_PAPER_TOP[pStep]! : Y0 + STUB / 2 - GEM_H / 2,
    w: GEM_W,
    h: GEM_H,
  }
  let chain: Box | null = null
  let plate: Box | null = null
  // Beside an indoor/side stub (no chart), a pinned cassette hangs its `SIDE A` plate cleanly below it.
  if (gem && sh.pinned && !sh.chart) {
    const pw = textWidth(sh.pinned) + 6
    chain = { x: XR - 7, y: gem.y + GEM_H, w: 2, h: 4 }
    plate = { x: XR - pw, y: gem.y + GEM_H + 4, w: pw, h: PLATE_H }
  }
  let tag: Box | null = null
  if (sh.tag) {
    const tw = Math.min(CORNER_W - 2, textWidth(sh.tag) + 6)
    const paperDrop = 2
    let y = frame.y + frame.h + 2 + paperDrop
    if (plate) y = Math.max(y, plate.y + plate.h + 1)
    if (!sh.chart) y = Math.max(y, Y0 + CHART_TILES + 2)
    tag = { x: XR - tw, y, w: tw, h: PLATE_H }
  }
  return { step, paperStep: pStep, frame, gem, chain, plate, tag }
}

/** The glass and its ink ring as one outline: for each row from the ring above the frame to the ring below, the columns it covers [from, to). */
function outlineRows(parts: Parts, chart: boolean): Array<{ y: number; x0: number; x1: number }> {
  const f = parts.frame
  const spans = frameSpans(parts, chart)
  const row = (j: number): [number, number] | null => (j < 0 || j >= f.h ? null : [f.x + spans.left[j]!, f.x + spans.right[j]!])
  const out: Array<{ y: number; x0: number; x1: number }> = []
  for (let j = -1; j <= f.h; j++) {
    const spansRow: Array<[number, number]> = []
    const own = row(j)
    if (own) spansRow.push([own[0] - 1, own[1] + 1])
    for (const n of [row(j - 1), row(j + 1)]) if (n) spansRow.push(n)
    out.push({ y: f.y + j, x0: Math.min(...spansRow.map(s => s[0])), x1: Math.max(...spansRow.map(s => s[1])) })
  }
  return out
}

/** Those rows as a polygon, clockwise, no point on a straight run. */
function polygonOf(rows: Array<{ y: number; x0: number; x1: number }>): Array<[number, number]> {
  const pts: Array<[number, number]> = []
  for (const r of rows) pts.push([r.x1, r.y], [r.x1, r.y + 1])
  for (let i = rows.length - 1; i >= 0; i--) pts.push([rows[i]!.x0, rows[i]!.y + 1], [rows[i]!.x0, rows[i]!.y])
  const same = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1]
  const uniq = pts.filter((p, i) => !same(p, pts[(i + pts.length - 1) % pts.length]!))
  return uniq.filter((p, i) => {
    const a = uniq[(i + uniq.length - 1) % uniq.length]!
    const b = uniq[(i + 1) % uniq.length]!
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]))
  })
}

// ---- the layout on a screen ----------------------------------------------------------------------------------

/** The corner's distance from the viewport's top and right, in CSS px, inside the safe area. */
export const CORNER_MARGIN = 14
/** A target's least side, in u (u is never under one CSS px). */
const TARGET = 44

export interface CornerLayout {
  u: number
  step: number
  /** Always `TURN_STEPS` (5) for the permanent Craft-Paper Cassette J-Card. */
  paperStep: number
  /** Where the canvas lies: CORNER_W × CORNER_H L, 2u CSS px each. */
  canvas: Box
  /** The frame (or the stub) without its ink ring. */
  frame: Box
  chart: boolean
  /** The chart, or the stub, with its ink ring: the box of the button that opens the menu. */
  menu: Box
  /** The shape of that button in viewport CSS px, for a clip-path: a tap beside it falls through to the game. */
  poly: Array<[number, number]>
  /** The stub's box with its ring, where there is no chart. */
  stub: Box | null
  /** The Cassette A/B stamp's art box. */
  gem: Box | null
  /** The Cassette A/B stamp's touch target, above the menu's: where the two overlap the cassette wins. */
  gemHit: Box | null
  plate: Box | null
  tag: Box | null
}

/**
 * The corner on a viewport: every number a whole number of u, in CSS px. `safe`: the safe-area insets. Pure.
 */
export function cornerLayout(viewW: number, viewH: number, u: number, state: CornerShape, safe: { top?: number; right?: number } = {}): CornerLayout {
  void viewH
  const eps = 1e-6
  const right = Math.floor((viewW - CORNER_MARGIN - (safe.right ?? 0)) / u + eps)
  const top = Math.ceil((CORNER_MARGIN + (safe.top ?? 0)) / u - eps)
  const ox = right - XR * 2
  const oy = top - Y0 * 2
  const parts = cornerParts(state)
  const box = (x: number, y: number, w: number, h: number): Box => ({ x: x * u, y: y * u, w: w * u, h: h * u })
  const of = (b: Box) => box(ox + b.x * 2, oy + b.y * 2, b.w * 2, b.h * 2)
  const rows = outlineRows(parts, state.chart)
  const x0 = Math.min(...rows.map(r => r.x0))
  const x1 = Math.max(...rows.map(r => r.x1))
  const menu = of({ x: x0, y: rows[0]!.y, w: x1 - x0, h: rows.length })
  const poly = polygonOf(rows).map(([x, y]) => [(ox + x * 2) * u, (oy + y * 2) * u] as [number, number])
  const edge = Math.min(right + 8, Math.floor(viewW / u + eps))
  let gemHit: Box | null = null
  if (parts.gem) {
    const gy = Math.max(top, oy + parts.gem.y * 2 + GEM_H - TARGET / 2)
    const gh = parts.plate ? Math.max(TARGET, oy + (parts.plate.y + parts.plate.h) * 2 - gy) : TARGET
    const left = parts.plate ? Math.min(edge - TARGET, ox + parts.plate.x * 2) : edge - TARGET
    gemHit = box(left, gy, edge - left, gh)
  }
  return {
    u,
    step: parts.step,
    paperStep: parts.paperStep,
    canvas: box(ox, oy, CORNER_W * 2, CORNER_H * 2),
    frame: of(parts.frame),
    chart: state.chart,
    menu,
    poly,
    stub: state.chart ? null : menu,
    gem: parts.gem ? of(parts.gem) : null,
    gemHit,
    plate: parts.plate ? of(parts.plate) : null,
    tag: parts.tag ? of(parts.tag) : null,
  }
}

/**
 * The three buttons over the picture, from a layout: the chart's (the map, shaped as the J-Card trapezoid),
 * the pause chip (indoors/side maps where there is no chart), and the Cassette A/B toggle.
 */
export function cornerTargets(lay: CornerLayout): { map: Box | null; clip: string | null; pause: Box | null; view: Box | null } {
  const m = lay.menu
  const clip = lay.chart ? `polygon(${lay.poly.map(([x, y]) => `${+(x - m.x).toFixed(3)}px ${+(y - m.y).toFixed(3)}px`).join(', ')})` : null
  return { map: lay.chart ? m : null, clip, pause: lay.chart ? null : m, view: lay.gemHit }
}

// ---- the painter ---------------------------------------------------------------------------------------------

export interface CornerState {
  /** Retained for caller compatibility (ignored; J-Card is always north-up). */
  e?: number
  /** Retained for caller compatibility (J-Card is permanently Paper Theatre). */
  paper?: number
  /** Active Analog Cassette polarity (`'flat'` = SIDE A, `'iso'` = SIDE B). Defaults to `s.view`. */
  side?: ViewSide
  /** Whether the Analog Cassette A/B stamp is mounted (false before unlocking THE B-SIDE). Defaults to true. */
  gem?: boolean
  /** Miniature tape-reel spoke phase (0..3) while flipping between SIDE A and SIDE B. */
  reel?: number
  /** Seconds, for the hero's blink. */
  time?: number
  reduced?: boolean
  pressed?: 'chart' | 'gem' | null
  /** Keyboard focus. */
  focus?: 'chart' | 'gem' | null
  /** The first visit's ring, and its tag. */
  nudge?: 'gem' | 'chart' | null
  /** The words on the plate: the area's name (`areaTag`), `SIDE A` / `SIDE B`, or a refusal. */
  tag?: string | null
  /** `awayStep`. */
  away?: 0 | 1 | 2 | 3 | 4
  /** Optional explicit polarity badge beside the corner (e.g. unit tests); in play the Cassette stamp itself shows A/B. */
  rule?: ViewSide | null
}

/** The corner's five accent colours: Neon Coast, matching the HUD skin. */
export type CornerSkin = Pick<HudSkin, 'outline' | 'cool' | 'hot' | 'prize' | 'dim'>
export const CORNER_SKIN: CornerSkin = { outline: '#0b0616', cool: '#2ff3ff', hot: '#ff2fa0', prize: '#ffd23f', dim: '#b9a8d9' }

const WHITE = '#f2e9ff'
const PRESS = '#ffffff'
const QUIET = '#6a5aa8'

/** The shape the corner takes for a game and a state. */
export function cornerShape(world: World, s: GameState, st: CornerState = {}): CornerShape {
  const chart = hasChart(world, s)
  const side = st.side ?? s.view
  const gem = st.gem ?? true
  return {
    chart,
    e: 0,
    paper: 1,
    gem,
    pinned: gem ? pinName(mapDef(world, s.map.id)) : null,
    tag: st.tag ?? (st.nudge && (st.nudge !== 'gem' || gem) ? NUDGE_TAG[st.nudge] : null),
    side,
  }
}

/**
 * The Analog Cassette Cartridge / A-B Stamp (12 × 14 L):
 * - `sideA` (`'flat'`): warm cream/kraft cardstock cassette shell with amber J-card header stripe,
 *   crisp square `□` Paper-block cutout, and dual miniature tape-reel hubs in a dark oxide tape window.
 * - `sideB` (`'iso'`): dark CRT-bezel cassette shell with neon magenta header stripe, glowing cyan
 *   diamond `◇` CRT-block cutout, and dual miniature phosphor-accented tape-reel hubs.
 *
 * Legend: `K` ink, `C` J-card stripe, `W` label faceplate, `G` polarity glyph (`□` / `◇`), `#` living sun-tint
 * core, `V` divider/housing, `T` ferric-oxide tape window, `D` pinch-roller base.
 */
export const CASSETTE_ART = {
  sideA: [
    '.KKKKKKKKKK.',
    'KCCCCCCCCCCK',
    'KWWGGGGGGWWK',
    'KWWGKKKKGWWK',
    'KWWGK##KGWWK',
    'KWWGKKKKGWWK',
    'KWWGGGGGGWWK',
    'KVVVVVVVVVVK',
    'KVKTTTTTTKVK',
    'KVTTTTTTTTVK',
    'KVTTTTTTTTVK',
    'KVTTTTTTTTVK',
    'KDDKKKKKKDDK',
    '.KKKKKKKKKK.',
  ],
  sideB: [
    '.KKKKKKKKKK.',
    'KCCCCCCCCCCK',
    'KWWKKGGKKWWK',
    'KWWKGKKGKWWK',
    'KWWGK##KGWWK',
    'KWWKGKKGKWWK',
    'KWWKKGGKKWWK',
    'KVVVVVVVVVVK',
    'KVKTTTTTTKVK',
    'KVTTTTTTTTVK',
    'KVTTTTTTTTVK',
    'KVTTTTTTTTVK',
    'KDDKKKKKKDDK',
    '.KKKKKKKKKK.',
  ],
} as const

const CASSETTE_SIDE_A_LIT = {
  K: PAPER_CORNER_COLORS.ink,
  C: PAPER_CORNER_COLORS.stripeA,
  W: PAPER_CORNER_COLORS.rim,
  G: '#128fa8',
  V: PAPER_CORNER_COLORS.flap,
  D: PAPER_CORNER_COLORS.back,
  T: '#1d1224',
  R: PAPER_CORNER_COLORS.back,
  S: '#fff6e5',
}
const CASSETTE_SIDE_A_DULL = {
  K: PAPER_CORNER_COLORS.ink,
  C: '#9b8b78',
  W: '#cfc4b4',
  G: '#6f7c86',
  V: '#a89c8c',
  D: '#7d7266',
  T: '#1d1522',
  R: '#8a8076',
  S: '#cfc4b4',
}
const CASSETTE_SIDE_B_LIT = {
  K: PAPER_CORNER_COLORS.ink,
  C: PAPER_CORNER_COLORS.stripeB,
  W: '#1b1136',
  G: '#2ff3ff',
  V: '#3b2566',
  D: '#241448',
  T: '#12081e',
  R: '#7c56b8',
  S: '#6ffaff',
}
const CASSETTE_SIDE_B_DULL = {
  K: PAPER_CORNER_COLORS.ink,
  C: '#82567a',
  W: '#2a2240',
  G: '#6f8ea0',
  V: '#4c3e68',
  D: '#352a4c',
  T: '#161020',
  R: '#685b80',
  S: '#9ab0be',
}

/** 4 rotation steps for the opposing bright spoke teeth around a 3×3 miniature cassette reel hub. */
const REEL_SPOKES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[1, 0], [1, 2]], // vertical
  [[2, 0], [0, 2]], // slash
  [[0, 1], [2, 1]], // horizontal
  [[0, 0], [2, 2]], // backslash
]

const SKY: Record<SunPhase, string> = { stuck: '#b01874', dawn: '#ff7ab8', morning: '#1a9fc4', noon: '#1a9fc4', afternoon: '#1a9fc4', dusk: '#b01874', night: '#120a30' }
/** Where the sun is in the 6 × 6 window: the left column of a half sun on the horizon, or the top left of a whole one. */
const SUN: Record<SunPhase, { half: boolean; x: number; y: number } | null> = {
  stuck: { half: true, x: 1, y: 2 }, dawn: { half: true, x: 0, y: 2 }, dusk: { half: true, x: 2, y: 2 },
  morning: { half: false, x: 1, y: 1 }, noon: { half: false, x: 2, y: 0 }, afternoon: { half: false, x: 3, y: 1 },
  night: null,
}

/** The colour of the sun-clock window's px (x, y), 0–5 each way. */
export function windowInk(phase: SunPhase, x: number, y: number): string {
  if (y >= 4) return phase === 'night' ? '#241454' : '#3a1c70'
  const sun = SUN[phase]
  if (!sun) return (x === 1 && y === 1) || (x === 4 && y === 2) ? '#2ff3ff' : SKY[phase]
  if (sun.half) {
    const dx = x - sun.x
    if (y === 2 && dx >= 1 && dx <= 2) return '#fff1b0'
    if (y === 3 && dx >= 0 && dx <= 3) return '#ffd23f'
  } else if (x >= sun.x && x < sun.x + 2 && y >= sun.y && y < sun.y + 2) return y === sun.y ? '#fff1b0' : '#ffd23f'
  return SKY[phase]
}

/** The picture as colours, CORNER_W × CORNER_H, row by row; null is clear. */
export interface CornerPicture {
  w: number
  h: number
  px: Array<string | null>
}

/** A picture being painted, clear to begin with: the corner's canvas, or a size of its own (the MAP page's art). */
export class Buf implements CornerPicture {
  w: number
  h: number
  px: Array<string | null>
  constructor(w = CORNER_W, h = CORNER_H) {
    this.w = w
    this.h = h
    this.px = new Array<string | null>(w * h).fill(null)
  }
  set(x: number, y: number, c: string) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c }
  get(x: number, y: number): string | null { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x]! : null }
  /** A one-px ring round everything `inside` holds, looked for within `within` and a px past it. */
  ring(inside: (x: number, y: number) => boolean, c: string, within: Box = { x: 0, y: 0, w: this.w, h: this.h }) {
    const out: Array<[number, number]> = []
    for (let y = within.y - 1; y <= within.y + within.h; y++) for (let x = within.x - 1; x <= within.x + within.w; x++) {
      if (!inside(x, y) && (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1))) out.push([x, y])
    }
    for (const [x, y] of out) this.set(x, y, c)
  }
  /** A notched plate with an ink fill, a one-px edge and a line of the 5×7 face. */
  plate(b: Box, text: string, fg: string, edge: string, ink: string) {
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
      if ((i === 0 || i === b.w - 1) && (j === 0 || j === b.h - 1)) continue
      this.set(b.x + i, b.y + j, i === 0 || j === 0 || i === b.w - 1 || j === b.h - 1 ? edge : ink)
    }
    this.text(text, b.x + 3, b.y + 3, fg, b.x + b.w - 3)
  }
  text(s: string, x: number, y: number, c: string, end = this.w) {
    let cx = x
    for (const ch of s.toUpperCase()) {
      const up = glyphAbove(ch)
      const rows = [...up, ...glyphRows(ch)]
      const w = rows[0]!.length
      if (cx + w > end) return
      rows.forEach((row, j) => { for (let i = 0; i < w; i++) if (row[i] === '#') this.set(cx + i, y + j - up.length, c) })
      cx += w + 1
    }
  }
}

export interface ChartWindow {
  /** The tile at the window's middle (its corner nearest the frame's centre). */
  wx: number
  wy: number
  /** The hero shows whole there, clear of the cassette and dog-ear fold (false only where no window can). */
  fits: boolean
}

/** A window kept inside the land on one axis, the land in its middle where it is the smaller. */
function clampAxis(hero: number, size: number): number {
  const half = CHART_TILES / 2
  return size <= CHART_TILES ? Math.floor(size / 2) : Math.max(half, Math.min(size - half, Math.floor(hero)))
}

/** North-up chart projection (plus legacy turn steps retained for pure callers). */
export function chartProjection(step: number) {
  const e = step / TURN_STEPS
  const det = 1 - 0.5 * e + 0.5 * e * e
  return {
    to(i: number, j: number): [number, number] {
      if (step === 0) return [i, j]
      if (step === TURN_STEPS) return [i - j, Math.floor((i + j) / 2)]
      const x = i + 0.5
      const y = j + 0.5
      return [Math.floor(x - e * y), Math.floor(0.5 * e * x + (1 - 0.5 * e) * y)]
    },
    from(u: number, v: number): [number, number] {
      if (step === 0) return [u, v]
      if (step === TURN_STEPS) {
        const s = 2 * v + (u & 1)
        return [(s + u) / 2, (s - u) / 2]
      }
      const x = u + 0.5
      const y = v + 0.5
      return [Math.floor(((1 - 0.5 * e) * x + e * y) / det), Math.floor((-0.5 * e * x + y) / det)]
    },
  }
}

/** The glass of the J-Card frame: the px inside the cardstock rim. */
function glassOf(parts: Parts): (x: number, y: number) => boolean {
  const f = parts.frame
  const spans = frameSpans(parts, true)
  const body = (x: number, y: number) => {
    const j = y - f.y
    if (j < 0 || j >= f.h) return false
    const lx = f.x + spans.left[j]!
    const rx = f.x + spans.right[j]!
    return x >= lx && x < rx
  }
  return (x, y) => body(x, y) && body(x - 1, y) && body(x + 1, y) && body(x, y - 1) && body(x, y + 1)
}

const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** What of the chart lies under the cassette stamp, its plate, or the paper dog-ear fold: nothing is marked there. */
function covered(parts: Parts): Box[] {
  const grow = (b: Box): Box => ({ x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 })
  const out: Box[] = [...(parts.gem ? [grow(parts.gem)] : []), ...(parts.plate ? [grow(parts.plate)] : [])]
  const spans = frameSpans(parts, true)
  out.push({ x: parts.frame.x + spans.inset, y: parts.frame.y, w: spans.fold + 2, h: spans.fold + 2 })
  return out
}

/** True where a w × h box at (x, y) lies wholly on the glass and clear of what covers it. */
function clear(glass: (x: number, y: number) => boolean, over: Box[], x: number, y: number, w: number, h: number): boolean {
  if (over.some(b => meets(b, { x, y, w, h }))) return false
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!glass(x + i, y + j)) return false
  return true
}

/**
 * The window on the land for the J-Card frame: about the hero's tile, kept inside the land, nudged minimally if the
 * hero would otherwise fall under the Cassette stamp or the dog-ear fold.
 */
export function chartWindow(size: { w: number; h: number }, hero: { x: number; y: number }, shape: CornerShape): ChartWindow {
  const parts = cornerParts({ ...shape, chart: true })
  const glass = glassOf(parts)
  const over = covered(parts)
  const proj = chartProjection(0)
  const cx = parts.frame.x + parts.frame.w / 2
  const cy = parts.frame.y + parts.frame.h / 2
  const hx = Math.floor(hero.x)
  const hy = Math.floor(hero.y)
  const wx = clampAxis(hero.x, size.w)
  const wy = clampAxis(hero.y, size.h)
  const wide = 3
  const fits = (x: number, y: number) => {
    const [u, v] = proj.to(hx - x, hy - y)
    return clear(glass, over, cx + u - Math.floor((wide - 1) / 2) - 1, cy + v - 2, wide + 2, 5)
  }
  if (fits(wx, wy)) return { wx, wy, fits: true }
  const from = proj.to(hx - wx, hy - wy)
  let best: ChartWindow = { wx, wy, fits: false }
  let cost = Infinity
  for (let r = 16; r <= CHART_TILES * 2 && cost === Infinity; r += 16) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const to = proj.to(hx - wx - dx, hy - wy - dy)
        const c = ((to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2) * 100 + dx * dx + dy * dy
        if (c < cost && fits(wx + dx, wy + dy)) { cost = c; best = { wx: wx + dx, wy: wy + dy, fits: true } }
      }
    }
  }
  return best
}

/** The ink of a pass tab: the land's beyond. */
const tabInk = (world: World) => (to: string) => {
  const def = mapDef(world, to)
  return (def ? CHART_INKS[chartLook(def)] : undefined)?.tab ?? '#b9a8d9'
}

/** Paint the folded-down top-left dog-ear paper triangle flap + crease + 1 L cast shadow. */
function paintDogEar(B: Buf, f: Box, spans: FrameSpans, pressed: boolean) {
  if (spans.fold <= 0) return
  const xCorner = f.x + spans.inset
  const foldRight = xCorner + spans.fold
  const foldBot = f.y + spans.fold
  const flapFill = pressed ? PRESS : PAPER_CORNER_COLORS.flap
  const flapHi = pressed ? PRESS : PAPER_CORNER_COLORS.rim
  const creaseCol = PAPER_CORNER_COLORS.crease
  const shadowCol = PAPER_CORNER_COLORS.ink
  for (let j = 1; j <= spans.fold; j++) {
    const y = f.y + j
    const lx = f.x + spans.left[j]!
    for (let x = lx + 1; x <= foldRight; x++) {
      if (x >= f.x + spans.right[j]! - 1) continue
      const isCrease = j === spans.fold || x === foldRight
      const isHighlight = !isCrease && x === lx + 1
      B.set(x, y, isCrease ? creaseCol : isHighlight ? flapHi : flapFill)
    }
  }
  for (let x = f.x + spans.left[Math.min(f.h - 1, spans.fold + 1)]! + 1; x <= foldRight + 1; x++) {
    if (foldBot + 1 < f.y + f.h - 1 && x < f.x + spans.right[spans.fold + 1]! - 1) B.set(x, foldBot + 1, shadowCol)
  }
  for (let j = 1; j <= spans.fold + 1; j++) {
    if (j < f.h - 1 && foldRight + 1 < f.x + spans.right[j]! - 1) B.set(foldRight + 1, f.y + j, shadowCol)
  }
}

/** Paints the J-Card minimap chart: kraft cardstock trapezoid, lined J-card top index ticks, land, and marks. */
function paintChart(B: Buf, world: World, s: GameState, shape: CornerShape, parts: Parts, st: CornerState, skin: CornerSkin) {
  const info = mapInfo(world, s.map.id)
  const layer = chartLayer(world, s)
  const glass = glassOf(parts)
  const proj = chartProjection(0)
  const f = parts.frame
  const cx = f.x + f.w / 2
  const cy = f.y + f.h / 2
  const spans = frameSpans(parts, true)
  const win = chartWindow(info, s.hero, shape)
  const side: ViewSide = shape.side ?? s.view
  const rimCol = PAPER_CORNER_COLORS.rim
  const edge = st.pressed === 'chart' ? PRESS : rimCol
  const bgInk = PAPER_CORNER_COLORS.ink
  const stripeCol = side === 'iso' ? PAPER_CORNER_COLORS.stripeB : PAPER_CORNER_COLORS.stripeA
  for (let j = 0; j < f.h; j++) {
    const xStart = f.x + spans.left[j]!
    const xEnd = f.x + spans.right[j]!
    for (let x = xStart; x < xEnd; x++) {
      const y = f.y + j
      if (!glass(x, y)) {
        // Tactile J-card polarity accent stripe along the top cardstock border (clear of dog-ear fold).
        const onTopStripe = j === 0 && !st.pressed && x >= xStart + 2 && x < xEnd - 2 && (x % 4 !== 0)
        B.set(x, y, onTopStripe ? stripeCol : edge)
        continue
      }
      const [i, k] = proj.from(x - cx, y - cy)
      const tx = win.wx + i
      const ty = win.wy + k
      B.set(x, y, tx >= 0 && ty >= 0 && tx < layer.w && ty < layer.h ? layer.px[ty * layer.w + tx]! : bgInk)
    }
  }
  paintDogEar(B, f, spans, st.pressed === 'chart')
  const over = covered(parts)
  const at = (tx: number, ty: number): [number, number] => {
    const [u, v] = proj.to(tx - win.wx, ty - win.wy)
    return [cx + u, cy + v]
  }
  const rim: Array<[number, number]> = []
  for (let j = 0; j < f.h; j++) {
    const xStart = f.x + spans.left[j]!
    const xEnd = f.x + spans.right[j]!
    for (let x = xStart; x < xEnd; x++) if (!glass(x, f.y + j)) rim.push([x, f.y + j])
  }
  const view: ChartView = {
    iso: false,
    at,
    fit(x, y, w, h, far, taken) {
      const bx = x - Math.floor((w - 1) / 2)
      const by = y - Math.floor(h / 2)
      const tries: Array<[number, number, number]> = []
      for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) tries.push([dx, dy, dx * dx + dy * dy])
      tries.sort((a, b) => a[2] - b[2])
      for (const [dx, dy] of tries) {
        const box = { x: bx + dx, y: by + dy, w, h }
        const room = { x: box.x - 1, y: box.y - 1, w: w + 2, h: h + 2 }
        if (clear(glass, over, box.x - 1, box.y, w + 2, h) && clear(glass, over, box.x, box.y - 1, w, h + 2) && !taken.some(t => meets(t, room))) return [box.x, box.y]
      }
      return null
    },
    near(tx, ty) {
      return Math.abs(tx + 0.5 - win.wx) < CHART_TILES / 2 && Math.abs(ty + 0.5 - win.wy) < CHART_TILES / 2
    },
    rim(tx, ty, taken) {
      const di = tx + 0.5 - win.wx
      const dj = ty + 0.5 - win.wy
      const k = CHART_TILES / 2 / (Math.max(Math.abs(di), Math.abs(dj)) || 1)
      const qx = cx + di * k
      const qy = cy + dj * k
      const near = rim.map(([x, y]) => [x, y, (x + 0.5 - qx) ** 2 + (y + 0.5 - qy) ** 2] as const).sort((a, b) => a[2] - b[2])
      for (const [x, y] of near) {
        const box = { x: x - 2, y: y - 2, w: 5, h: 5 }
        if (!over.some(o => meets(o, box)) && !taken.some(t => meets(t, box))) return [x, y]
      }
      return null
    },
  }
  const ink: MarkInks = { ink: bgInk, edge: rimCol, hot: skin.hot, prize: skin.prize, dim: skin.dim }
  drawChartMarks((x, y, c) => B.set(x, y, c), chartMarks(world, s), view, ink, blinkOn(st), tabInk(world))
}

const DOOR_ART = [
  '..LLLLLL..',
  '.LL....LL.',
  'LL......LL',
  'L........L',
  'L........L',
  'L........L',
  'L........L',
  'L........L',
  'L........L',
  'L........L',
  'L........L',
  'LLLLLLLLLL',
]

/** The indoor/side stub: a folded craft-paper J-Card tile with a warm paper doorway arch and the hero inside. */
function paintStub(B: Buf, parts: Parts, shape: CornerShape, st: CornerState) {
  const f = parts.frame
  const spans = frameSpans(parts, false)
  const glass = (x: number, y: number) => {
    const j = y - f.y
    return j >= 0 && j < f.h && x >= f.x + spans.left[j]! && x < f.x + spans.right[j]!
  }
  const rimCol = PAPER_CORNER_COLORS.rim
  const bgA = PAPER_CORNER_COLORS.stubA
  const bgB = PAPER_CORNER_COLORS.stubB
  const doorCol = PAPER_CORNER_COLORS.door
  const stripeCol = shape.side === 'iso' ? PAPER_CORNER_COLORS.stripeB : PAPER_CORNER_COLORS.stripeA
  for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) {
    if (!glass(x, y)) continue
    const edge = !glass(x - 1, y) || !glass(x + 1, y) || !glass(x, y - 1) || !glass(x, y + 1)
    const onTopStripe = y === f.y && !st.pressed && x >= f.x + spans.left[0]! + 1 && x < f.x + spans.right[0]! - 1 && (x % 3 !== 0)
    B.set(x, y, edge ? (st.pressed === 'chart' ? PRESS : onTopStripe ? stripeCol : rimCol) : (x + y) & 1 ? bgA : bgB)
  }
  paintDogEar(B, f, spans, st.pressed === 'chart')
  const ax = f.x + (f.w - 10) / 2
  const ay = f.y + 6
  DOOR_ART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 'L') B.set(ax + i, ay + j, doorCol)
      else if (j > 0 && j < DOOR_ART.length - 1 && i > row.indexOf('L') && i < row.lastIndexOf('L')) B.set(ax + i, ay + j, bgB)
    }
  })
  const body = blinkOn(st) ? HERO_BODY : HERO_BLINK
  HERO_IN_DOOR.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 'P') B.set(ax + 3 + i, ay + 6 + j, body)
      else if (row[i] === 'W') B.set(ax + 3 + i, ay + 6 + j, HERO_CORE)
    }
  })
}

const HERO_IN_DOOR = ['.PP.', 'PWWP', 'PWWP', '.PP.']
/** The hero's blink, in steps; steady when motion is reduced. */
const blinkOn = (st: CornerState) => !!st.reduced || Math.floor((st.time ?? 0) * 2.5) % 2 === 0

/**
 * Paint the 12 × 14 Analog Cassette Reel / A-B Stamp at `(x, y)`:
 * - `side = 'flat'` (SIDE A): warm craft cardstock shell with amber stripe & crisp `□` square cutout.
 * - `side = 'iso'` (SIDE B): dark CRT-bezel shell with neon magenta stripe & glowing cyan `◇` diamond cutout.
 * - Dual 3×3 miniature tape-reel hubs sit in the lower tape window and rotate across 4 frames (`reel = 0..3`).
 */
export function stampCassette(
  B: Buf,
  x: number,
  y: number,
  side: ViewSide,
  phase: SunPhase,
  pinned: boolean,
  ring: string,
  reel = 0,
) {
  const isB = side === 'iso' && !pinned
  const art = isB ? CASSETTE_ART.sideB : CASSETTE_ART.sideA
  const pal = isB
    ? (pinned ? CASSETTE_SIDE_B_DULL : CASSETTE_SIDE_B_LIT)
    : (pinned ? CASSETTE_SIDE_A_DULL : CASSETTE_SIDE_A_LIT)
  const on = (i: number, j: number) => { const c = art[j - y]?.[i - x]; return !!c && c !== '.' }
  B.ring(on, ring, { x, y, w: GEM_W, h: GEM_H })
  art.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = row[i]!
      if (c === '#') B.set(x + i, y + j, windowInk(phase, i - 3, 2))
      else if (c !== '.') B.set(x + i, y + j, pal[c as keyof typeof pal]!)
    }
  })
  // Dual miniature 3×3 tape-reel hubs at (x + 2, y + 9) and (x + 7, y + 9).
  const spokeA = REEL_SPOKES[((reel % 4) + 4) % 4]!
  const spokeB = REEL_SPOKES[(((reel + 1) % 4) + 4) % 4]!
  for (const [rx, spokes] of [[x + 2, spokeA], [x + 7, spokeB]] as const) {
    const ry = y + 9
    for (let dj = 0; dj < 3; dj++) for (let di = 0; di < 3; di++) {
      B.set(rx + di, ry + dj, di === 1 && dj === 1 ? pal.K : pal.R)
    }
    for (const [si, sj] of spokes) B.set(rx + si, ry + sj, pal.S)
  }
  // Glowing CRT phosphor indicator pip on the upper-right stripe when Side B is active & unpinned.
  if (isB) {
    const blink = ((reel % 2) + 2) % 2 === 0
    B.set(x + 9, y + 1, blink ? '#6ffaff' : '#ffffff')
    B.set(x + 10, y + 1, '#2ff3ff')
  }
}

function paintGem(B: Buf, s: GameState, shape: CornerShape, parts: Parts, st: CornerState, skin: CornerSkin) {
  if (!parts.gem) return
  const gem = parts.gem
  const side: ViewSide = shape.side ?? s.view
  const ringInk = PAPER_CORNER_COLORS.ink
  // Subtle stop-motion reel spin while Side B plays, plus crisp 2-frame horizontal shudder when jammed (`STAND CLEAR`).
  const isJammed = !st.reduced && shape.tag === STAND_CLEAR
  const jamDx = isJammed ? (Math.floor((st.time ?? 0) * 24) % 2 === 0 ? -1 : 1) : 0
  const idleReel = !st.reduced && side === 'iso' && !shape.pinned ? Math.floor((st.time ?? 0) * 2.2) % 4 : 0
  const reel = st.reduced ? 0 : ((st.reel ?? 0) + idleReel) % 4
  stampCassette(
    B,
    gem.x + jamDx,
    gem.y + (st.pressed === 'gem' ? 1 : 0),
    side,
    sunPhase(s.daytime),
    !!shape.pinned,
    st.focus === 'gem' ? skin.prize : st.nudge === 'gem' ? skin.hot : isJammed ? skin.hot : ringInk,
    reel,
  )
}

/** The chain a pinned Cassette's plate hangs on: two px wide, an ink line on either side. */
export function stampChain(B: Buf, c: Box, skin: CornerSkin = CORNER_SKIN) {
  for (let j = 0; j < c.h; j++) {
    B.set(c.x - 1, c.y + j, skin.outline)
    B.set(c.x, c.y + j, j & 1 ? QUIET : skin.dim)
    B.set(c.x + 1, c.y + j, j & 1 ? skin.dim : QUIET)
    B.set(c.x + 2, c.y + j, skin.outline)
  }
}

/** A key cap with its letter, 9 × 11 L. */
export function stampCap(B: Buf, key: string, b: Box, skin: CornerSkin = CORNER_SKIN) {
  B.plate(b, '', WHITE, QUIET, skin.outline)
  B.text(key, b.x + 2, b.y + 2, WHITE)
}

/** The plate with a label under or beside the Cassette stamp: text width + 6 by 13 L. */
export function stampPlate(B: Buf, text: string, b: Box, skin: CornerSkin = CORNER_SKIN) {
  B.plate(b, text, WHITE, skin.dim, skin.outline)
}

/**
 * Paint a G4-dressed corner tag or plate directly into `Buf`:
 * - `'card'` / `'dusk'`: cut-paper card with notched corners, top-left lit scissor rim, bottom-right bevel, subtle fleck,
 *   1 px dark ink outline, and crisp 1 px drop shadow (matching `hudPaper.ts` `sheet()`).
 * - `'tape'`: embossed label-maker tape with machine-cut vertical end teeth, top highlight, bottom bevel, 1 px ink rim,
 *   and shadowed embossed lettering (matching `hudPaper.ts` `label()`).
 */
export function stampPaperTag(B: Buf, b: Box, text: string, side: ViewSide, kind: CornerTagKind) {
  const st = CORNER_TAG_STYLE[side][kind]
  const isTape = kind === 'tape'
  const on = (i: number, j: number): boolean => {
    if (i < 0 || j < 0 || i >= b.w || j >= b.h) return false
    if (isTape) return !((i === 0 || i === b.w - 1) && j % 2 === 1)
    return !((i === 0 || i === b.w - 1) && (j === 0 || j === b.h - 1))
  }
  for (let j = -1; j <= b.h + 1; j++) {
    for (let i = -1; i <= b.w + 1; i++) {
      if (on(i, j)) {
        if (isTape) {
          B.set(b.x + i, b.y + j, j === 0 ? st.lit : j === b.h - 1 ? st.shade : st.body)
        } else {
          const cutLit = !on(i, j - 1) || !on(i - 1, j)
          const cutShade = !on(i, j + 1) || !on(i + 1, j)
          const speck = ((i * 73 + j * 151) & 63) === 0
          B.set(b.x + i, b.y + j, cutLit ? st.lit : cutShade ? st.shade : speck ? st.fleck : st.body)
        }
      } else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) {
        B.set(b.x + i, b.y + j, st.line)
      } else if (on(i - 1, j - 1) || on(i - 1, j - 2)) {
        if (B.get(b.x + i, b.y + j) === null) B.set(b.x + i, b.y + j, st.fall)
      }
    }
  }
  const end = b.x + b.w - 3
  if (st.shadow) B.text(text, b.x + 3, b.y + 4, st.shadow, end)
  B.text(text, b.x + 3, b.y + 3, st.text, end)
}

/** The 4 × 4 order the away steps thin the picture by. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/**
 * Paint the stacked craft-paper J-Card backing sheet + lined J-card index stripe peeking 2 L beneath the bottom edge.
 * Side A shows a warm amber-kraft J-card rule; Side B pulses a neon CRT magenta/cyan index rule.
 */
function paintPaperBacking(B: Buf, parts: Parts, chart: boolean, side: ViewSide, inkCol: string) {
  const f = parts.frame
  const spans = frameSpans(parts, chart)
  const bx0 = f.x + spans.left[f.h - 1]!
  const bx1 = f.x + spans.right[f.h - 1]!
  const yBack = f.y + f.h + 1
  const x0 = Math.max(1, bx0)
  const x1 = Math.min(XR, bx1 - 1)
  const backCol = PAPER_CORNER_COLORS.back
  const stripeCol = side === 'iso' ? PAPER_CORNER_COLORS.stripeB : PAPER_CORNER_COLORS.stripeA
  const accentCol = side === 'iso' ? PAPER_CORNER_COLORS.crtRim : PAPER_CORNER_COLORS.jcardRule
  B.set(x0 - 1, yBack, inkCol)
  for (let x = x0; x < x1; x++) {
    // Lined J-card index stripe: warm kraft body with repeating ruled index dashes & polarity accent band.
    const rel = x - x0
    const col = rel >= 2 && rel < 8 ? stripeCol : rel % 4 === 0 ? accentCol : backCol
    B.set(x, yBack, col)
  }
  B.set(x1, yBack, inkCol)
  for (let x = x0; x < x1; x++) B.set(x, yBack + 1, inkCol)
}

/** The whole Craft-Paper Cassette J-Card corner as colours. Pure. */
export function renderCorner(world: World, s: GameState, st: CornerState = {}, skin: CornerSkin = CORNER_SKIN): CornerPicture {
  const B = new Buf()
  const away = st.away ?? 0
  if (away >= 4 || (away > 0 && st.reduced)) return B
  const shape = cornerShape(world, s, st)
  const parts = cornerParts(shape)
  const side: ViewSide = shape.side ?? s.view
  const inkCol = PAPER_CORNER_COLORS.ink
  // The ink ring goes down first; the J-Card backing lip and chart/stub fill it.
  const rows = outlineRows(parts, shape.chart)
  for (const r of rows) for (let x = r.x0; x < r.x1; x++) B.set(x, r.y, inkCol)
  paintPaperBacking(B, parts, shape.chart, side, inkCol)
  if (shape.chart) paintChart(B, world, s, shape, parts, st, skin)
  else paintStub(B, parts, shape, st)
  const ring = st.focus === 'chart' ? skin.prize : st.nudge === 'chart' ? skin.hot : null
  if (ring) B.ring((x, y) => B.get(x, y) !== null, ring)
  paintGem(B, s, shape, parts, st, skin)
  if (shape.pinned && parts.chain && parts.plate) {
    stampChain(B, parts.chain, skin)
    stampPaperTag(B, parts.plate, shape.pinned, side, 'dusk')
  }
  if (st.rule) {
    const text = CASSETTE_TAGS[st.rule]
    const w = textWidth(text) + 6
    stampPaperTag(B, { x: parts.frame.x - w - 3, y: parts.frame.y, w, h: PLATE_H }, text, st.rule, 'card')
  }
  if (parts.tag && shape.tag) {
    const isJammed = !st.reduced && shape.tag === STAND_CLEAR
    const jamDx = isJammed ? (Math.floor((st.time ?? 0) * 24) % 2 === 0 ? -1 : 1) : 0
    const tagBox = jamDx
      ? { ...parts.tag, x: Math.max(1, Math.min(B.w - parts.tag.w - 2, parts.tag.x + jamDx)) }
      : parts.tag
    const isRefusal = !!(shape.pinned && shape.tag === refusalTag(shape.pinned))
    const tagKind: CornerTagKind = st.nudge || isJammed ? 'tape' : isRefusal ? 'dusk' : 'card'
    const tagSide: ViewSide = shape.tag === CASSETTE_TAGS.iso
      ? 'iso'
      : shape.tag === CASSETTE_TAGS.flat
        ? 'flat'
        : side
    stampPaperTag(B, tagBox, shape.tag, tagSide, tagKind)
  }
  if (away) {
    const keep = (4 - away) * 4
    for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) if (BAYER[(x & 3) + (y & 3) * 4]! >= keep) B.px[y * B.w + x] = null
  }
  return B
}

type G = CanvasRenderingContext2D

/** Paints the corner on a canvas whose context is scaled to one unit an L (the canvas CORNER_W × CORNER_H of them). */
export function paintCorner(g: G, world: World, s: GameState, st: CornerState = {}, skin: CornerSkin = CORNER_SKIN) {
  const pic = renderCorner(world, s, st, skin)
  g.clearRect(0, 0, pic.w, pic.h)
  for (let y = 0; y < pic.h; y++) {
    for (let x = 0; x < pic.w;) {
      const c = pic.px[y * pic.w + x]
      let end = x + 1
      while (end < pic.w && pic.px[y * pic.w + end] === c) end++
      if (c) { g.fillStyle = c; g.fillRect(x, y, end - x, 1) }
      x = end
    }
  }
}
