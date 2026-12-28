/**
 * The blow: what the player does most, and what is seen of it. The blade in his hand (`held`, `spun`; `blade` for anybody
 * who has one), the smear it leaves over the lit picture (`trail`), the rings and the stars it throws off, and the light
 * over the whole picture when something has struck (`flash`).
 *
 * All of it is cut on one sheet (`Sheet`) in the px the hero himself is drawn in, his hand in the middle, and laid on the
 * lit picture at the size and the slant his card has there (`gridAt`). So a px of the trail is a px of him, and a circle
 * on the sheet is a circle on the ground: the trail's rim is drawn where the blade reaches (`engine/hero.ts`), and a foe
 * it touches is a foe it strikes. What is north of his hand goes behind him (`body`), the rest before him.
 *
 * The painter (`renderer.ts`) calls all of it and lends what it needs (`BlowEnv`). `held` and `spun` are asked while the
 * hero is drawn, and a view may cut that drawing out as a card that ends at his feet: they bring the light and say how
 * the blade is held, and `trail` lays it over the trail (from the side the blade goes on his drawing as it is). How long
 * a blow takes and how far it reaches is the engine's affair. An angle is the world's until `aim` has turned it.
 */
import { keptMap } from '../../base/pixel/kept'
import type { GameEvent, GameState } from '../types'
import { CHARGE_TIME, CLEAVE_RING, FLIP_CHOP, SPIN_TIME, SUPER_CHARGE_TIME, SWORD_REACH, TEMPEST, TILE, WINDUP } from '../types'
import { airTime, heroZ, spinReach, swingAngle, swingDur, swingReach, tempestReach } from '../engine/index'
import { bladeHeading, longBlade } from './bladeAngles'
import type { Place, Vec } from './renderer'
import { echoSprite, echoTones, ghostSprite, ghostTones, paintRows, sprite, spriteT } from './sheet'
import { PAL } from './sprites'
import { hash2, type Light } from './tiles'

type G = CanvasRenderingContext2D
const T = TILE

/** What the painter lends. */
export interface BlowEnv {
  /** Its clock (s). */
  time(): number
  /** A world angle as the view shows it. */
  aim(a: number): number
  /** The camera, px: a hand is told in the drawing's px, and its light stands in the world. */
  camera(): Vec
  /** The view draws the hero and his blade itself: only the light is wanted of the blade in his hand. */
  bare(): boolean
  /** The picture is a side map's, in px half the size: the blade goes on his drawing, as it is. */
  side(): boolean
  /** A blade's sprite, its middle at (x, y), mirrored either way (in the finer px of a side map's picture by itself). */
  blit(g: G, name: string, fh: boolean, fv: boolean, x: number, y: number): void
}

/** Whose blade it is, and how it is held (one that is not the hero's own). */
export interface Blade {
  /** The Arc Blade, not the neon one. */
  arc?: boolean
  /** Not in its own colours: in the echo's two tones, or in a ghost's phosphor. */
  ink?: 'echo' | 'ghost'
  /** From the hand to its middle, px across the picture and down it (none: 11, and as far down as across). */
  rx?: number
  ry?: number
  /** His own figure as it is drawn: a blade that points away from us goes behind it. */
  body?: HTMLCanvasElement
}

/** Where the blade points instead of the swing or the held charge (the air's moves): a world angle, or with `screen` one on the screen (overhead, straight down: no way along the ground). */
export interface Held {
  a: number
  reach: number
  screen?: boolean
  /** How far its point is from him, tiles, where the move has a reach of its own (else from `reach`). */
  tip?: number
}

/** FLIP CUT's chop: where, which way and when it came down (its pose and its arc hold a moment). */
export interface Chop { x: number; y: number; a: number; at: number }

/** A ring or a star as it was thrown off: how long it lasts (s), and the event it came of. */
export interface Burst { size: number; color: string; life: number; by?: GameEvent['type'] }

/** A light over the whole picture: how long it has left (s), its colour, and whether it is a blow to the hero himself. */
export interface Flash { t: number; color: string; struck?: true }
/** The hero is hit; and by a shock. */
export const HURT: Readonly<Flash> = { t: 0.18, color: '#ff3b5c', struck: true }
export const SHOCK: Readonly<Flash> = { t: 0.22, color: '#b6ff4a', struck: true }

export interface Blow {
  /** A blade in the hand at (x, y), pointing along `angle` on the picture, for anybody. */
  blade(g: G, x: number, y: number, angle: number, how?: Blade): void
  /** The frame the hero himself is drawn in, mirrored and squashed as he is: what is north of his hand goes behind it. */
  body(name: string, flip: boolean, sx?: number, sy?: number): void
  /** The hero's own in a swing, a held charge, or as `at` says, with its lights. (x, y) is his hand. */
  held(g: G, s: GameState, x: number, y: number, lights: Light[], at?: Held): void
  /** The same in the spin. */
  spun(g: G, s: GameState, x: number, y: number, lights: Light[]): void
  /** The blade in his hand and what it has just swept, over the lit picture: asked every frame, blow or no blow. */
  trail(g: G, s: GameState, place: Place, chop: Chop | null): void
  /** A hoop of paper `p` of its way out (0 to 1), its middle at `at`. */
  ring(g: G, at: Vec, b: Burst, p: number): void
  /** The star where a blow lands, `p` of its way out. */
  star(g: G, at: Vec, b: Burst, p: number): void
  /**
   * The light over the picture (vw × vh px) while it lasts; none under reduced motion. A blow to the hero himself is no
   * light: a bite is torn out of the picture's edge on the side it came from (under reduced motion only its rim, still).
   */
  flash(g: G, s: GameState, f: Flash, vw: number, vh: number, reduced: boolean): void
}

// ---------------------------------------------------------------------------
// The sheet
// ---------------------------------------------------------------------------

/** His hand over his feet, px; how far a card's drawing stands over its own foot (its border), and how it leans (`paper/standees.ts`). */
const HAND = 7
const RAISED = 3
const LEAN = Math.PI / 15

/** Where his hand is on the picture, how wide and how high one px of his drawing is there, and whether he is a card (with its border round him). */
interface Grid { x: number; y: number; ux: number; uy: number; card: boolean }

/** The grid of the hero's drawing at (hx, hy), `lift` tiles up. (Asked of what stands, never of the ground beside him: that may be a ledge.) */
function gridAt(place: Place, hx: number, hy: number, lift: number): Grid {
  const foot = place(hx, hy + 6 / T)
  const ux = (place(hx + 0.5, hy).x - place(hx - 0.5, hy).x) / T || 1
  const stands = (foot.y - place(hx, hy + 6 / T, 1).y) / T / ux
  // (From straight above, or by the plain painter, a drawing lies on the picture as it is.)
  const card = stands < 0.98
  const uy = card ? ux * Math.cos(Math.acos(Math.max(0, stands)) - LEAN) : ux
  return { x: foot.x, y: foot.y - (HAND + lift * T + (card ? RAISED : 0)) * uy, ux, uy, card }
}

/** A colour as a pixel of an `ImageData`. */
export const ink = (hex: string, a = 255) => { const v = parseInt(hex.slice(1), 16); return ((a << 24) | ((v & 255) << 16) | (v & 0xff00) | (v >> 16)) >>> 0 }
const LINE = ink('#0b0616')
const CREAM = ink('#fff2dc')
const WHITE = ink('#fffaf0')
/** Printer's dots, 4 by 4: what thins out goes dot by dot. */
export const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const dot = (i: number, j: number) => (DOTS[((j & 3) << 2) | (i & 3)]! + 0.5) / 16

/** The furthest any blow reaches, px, and room for the blade's edge. */
const SHEET_R = 36

/** The sheet: a square of cells about the hand, `den` of them to a px, and how far and which way each lies from it. */
interface Sheet { c: HTMLCanvasElement; g: G; img: ImageData; px: Uint32Array; n: number; den: number; far: Float32Array; way: Float32Array }

function makeSheet(den: number): Sheet {
  const n = SHEET_R * 2 * den
  const c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d')!
  const img = g.createImageData(n, n)
  const far = new Float32Array(n * n)
  const way = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / den - SHEET_R
    const y = (j + 0.5) / den - SHEET_R
    far[j * n + i] = Math.hypot(x, y)
    way[j * n + i] = Math.atan2(y, x)
  }
  return { c, g, img, px: new Uint32Array(img.data.buffer), n, den, far, way }
}

/** A drawing cut out: its px with an ink line and a cream edge round them, two px more on every side. */
interface CutOut { w: number; h: number; px: Uint32Array }
const cuts = new WeakMap<HTMLCanvasElement, CutOut>()

function cutOut(c: HTMLCanvasElement): CutOut {
  let o = cuts.get(c)
  if (o) return o
  const src = new Uint32Array(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.buffer)
  const w = c.width + 4
  const h = c.height + 4
  const px = new Uint32Array(w * h)
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (src[y * c.width + x]! >>> 24 > 127) px[(y + 2) * w + x + 2] = src[y * c.width + x]!
  const edge = (color: number, corners: boolean) => {
    const at: number[] = []
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (px[i]) continue
      if (px[i - 1] || px[i + 1] || px[i - w] || px[i + w] || (corners && (px[i - w - 1] || px[i - w + 1] || px[i + w - 1] || px[i + w + 1]))) at.push(i)
    }
    for (const i of at) px[i] = color
  }
  edge(LINE, false)
  edge(CREAM, false)
  o = { w, h, px }
  cuts.set(c, o)
  return o
}

/** How a drawing gets each of a blade's inks. */
const INKED = {
  own: { sprite: spriteT, tones: (c: HTMLCanvasElement) => c },
  echo: { sprite: echoSprite, tones: echoTones },
  ghost: { sprite: ghostSprite, tones: (c: HTMLCanvasElement) => ghostTones(c) },
}

/** The blade grown longer, cut out: one for each length, heading and way round. */
const grown = new Map<string, CutOut>()

/** A blade cut out, `more` px longer than it is drawn. (Askew it is always 1 px longer: its sprite there is thinner than the others, and reaches too far.) */
function bladeOf(name: string, more: number, fh: boolean, fv: boolean, ink?: Blade['ink']): CutOut {
  if (!more) return cutOut(INKED[ink ?? 'own'].sprite(name, fh, fv))
  const key = `${name}|${more}|${fh ? 'f' : ''}${fv ? 'v' : ''}|${ink ?? ''}`
  let o = grown.get(key)
  if (o) return o
  const c = paintRows(longBlade(name, more), PAL)
  const up = cutOut(INKED[ink ?? 'own'].tones(c))
  const { w, h } = up
  o = { w, h, px: up.px.map((_, i) => up.px[(fv ? h - 1 - Math.floor(i / w) : Math.floor(i / w)) * w + (fh ? w - 1 - (i % w) : i % w)]!) }
  grown.set(key, o)
  return o
}

/** How much longer a blade of this heading is at least, px; and from where on a blade points away from us, behind the one who has it (its sine). */
const askew = (name: string) => (name.endsWith('_d') ? 1 : 0)
const AWAY = -0.3

/** Where a figure is (2) and its card's border (1, 2 px all round), two px more on every side. */
interface Shape { w: number; h: number; on: Uint8Array }
const shapes = new WeakMap<HTMLCanvasElement, Shape>()

function shapeOf(c: HTMLCanvasElement): Shape {
  let o = shapes.get(c)
  if (o) return o
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  const w = c.width + 4
  const h = c.height + 4
  const on = new Uint8Array(w * h)
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (d[(y * c.width + x) * 4 + 3]! < 128) continue
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 4) on[(y + 2 + dy) * w + x + 2 + dx] ||= 1
    on[(y + 2) * w + x + 2] = 2
  }
  o = { w, h, on }
  shapes.set(c, o)
  return o
}

/** One sweep of the blade, as the sheet draws it. */
interface Sweep {
  /** Where the blade is, how far back the trail goes (rad), and which way round it went. */
  head: number
  span: number
  dir: 1 | -1
  /** The px it reaches. */
  out: number
  mid: string
  deep: string
  /** How much of it is left (1: all), how far in it still goes (0: as swept, 1: only its rim), and whether the blade is gone from it (no white then). */
  left: number
  thin: number
  cold: boolean
  /** Its middle from the hand, px (it stays where the blow was; he may have moved on). */
  dx: number
  dy: number
}

/** What is thrown off, cut once and kept: by what it is, its size, its picture (of three) and its colour. */
interface Scrap { c: HTMLCanvasElement; n: number; px: Uint32Array }
const scraps = keptMap<string, Scrap>()

/** A picture (2r + 1) px square, painted px by px from its middle. */
function scrap(key: string, r: number, paint: (x: number, y: number) => number): Scrap {
  let o = scraps.get(key)
  if (o) return o
  const c = document.createElement('canvas')
  const n = c.width = c.height = r * 2 + 1
  const g = c.getContext('2d')!
  const img = g.createImageData(n, n)
  const px = new Uint32Array(img.data.buffer)
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) px[(y + r) * n + x + r] = paint(x, y)
  g.putImageData(img, 0, 0)
  o = { c, n, px }
  scraps.set(key, o)
  return o
}

/** A hoop cut with scissors, in straight snips, `r` px out: whole, with a cream edge, or the pieces of it. */
function hoop(r: number, whole: boolean, color: string): Scrap {
  const snips = r < 9 ? 24 : Math.round(r * 0.35) * 4
  const wide = (Math.PI * 2) / snips
  return scrap(`hoop|${r}|${whole}|${color}`, r + 1, (x, y) => {
    const a = (Math.atan2(y, x) + Math.PI) / wide
    const at = a - Math.floor(a) - 0.5
    // How far in from the edge this px lies.
    const d = (r * Math.cos(wide / 2)) / Math.cos(at * wide) + 0.5 - Math.hypot(x, y)
    if (d < 0 || d >= 2) return 0
    if (whole) return d < 1 ? CREAM : ink(color)
    return d < 1 && hash2(Math.floor(a), 11) > 0.4 ? ink(color) : 0
  })
}

/** A star of four points `size` px long, in an ink line: 0 whole, as it lands, 1 worn thin, 2 its tips flying. */
function spike(size: number, k: 0 | 1 | 2, color: string): Scrap {
  // How far inside the star a px is, px (below 0: outside): four points, and between them four short ones.
  const deep = (x: number, y: number) => {
    const u = Math.max(Math.abs(x), Math.abs(y))
    const v = Math.min(Math.abs(x), Math.abs(y))
    if (u > size || (k === 1 && u < size * 0.3)) return -9
    const corner = k === 0 && u === v ? size * 0.38 - u : -9
    return Math.max((k ? 0.4 : 0.35 + 2.1 * (1 - u / size) ** 1.7) - v, corner)
  }
  return scrap(`star|${size}|${k}|${color}`, size + 1, (x, y) => {
    const u = Math.max(Math.abs(x), Math.abs(y))
    if (k === 2) {
      const v = Math.min(Math.abs(x), Math.abs(y))
      return (v === 0 && u > size * 0.72 && u <= size) || (u === v && u === Math.round(size * 0.55)) ? ink(color) : 0
    }
    const d = deep(x, y)
    if (d >= 0) return u < size * 0.6 && d > (k ? -1 : 0.3) ? WHITE : ink(color)
    return Math.max(deep(x - 1, y), deep(x + 1, y), deep(x, y - 1), deep(x, y + 1)) >= 0 ? LINE : 0
  })
}

type Mask = (i: number, j: number) => boolean

export function createBlow(env: BlowEnv): Blow {
  const sheets: Record<number, Sheet> = {}
  /** Where his hand is on the picture and how large his px are there, and what of the sheet he himself hides (as of this frame's `trail`). */
  let hand: Grid = { x: 0, y: 0, ux: 1, uy: 1, card: false }
  let mask: Mask | null = null
  let spinning = false
  /** The frame he is drawn in now, and how his blade is held, by the painter's clock. */
  let who: { name: string; flip: boolean; sx: number; sy: number; at: number } | null = null
  let grip: { a: number; tip: number; spark: 0 | 1 | 2; at: number } | null = null

  /** The blades that are not his, for this frame's `trail` to lay over the picture: whose hand, which way, how far out its middle is, and what goes before it. */
  let loose: Array<{ o: CutOut; x: number; y: number; a: number; r: number; body?: HTMLCanvasElement; at: number; thin: number }> = []

  function body(name: string, flip: boolean, sx = 1, sy = 1) { who = { name, flip, sx, sy, at: env.time() } }

  function blade(g: G, x: number, y: number, angle: number, how: Blade = {}) {
    const { name: shape, fh, fv } = bladeHeading(angle)
    const name = how.arc ? shape.replace('sword_', 'sword2_') : shape
    const rx = how.rx ?? 11
    const mx = x + Math.cos(angle) * rx
    const my = y + Math.sin(angle) * (how.ry ?? rx)
    if (!how.ink) { env.blit(g, name, fh, fv, mx, my); return }
    // (On its card it would end at the card's foot, and be a paper arm: it goes over the picture as the hero's own does.)
    if (!env.side()) {
      const cam = env.camera()
      loose.push({ o: bladeOf(name, askew(name), fh, fv, how.ink), x: (x + cam.x) / T, y: (y + HAND - 6 + cam.y) / T, a: angle, r: rx, body: how.body, at: env.time(), thin: g.globalAlpha })
      return
    }
    const c = INKED[how.ink].sprite(name, fh, fv)
    g.drawImage(c, Math.round(mx - c.width / 2), Math.round(my - c.height / 2))
  }

  function held(g: G, s: GameState, x: number, y: number, lights: Light[], at?: Held) {
    const h = s.hero
    const { arc } = s.inv
    let wa: number
    let reach = 11
    const p = h.swing ? h.swing.t / swingDur(h.swing) : 0
    if (at) { wa = at.a; reach = at.reach }
    else if (h.swing) wa = swingAngle(h.swing, p)
    else {
      wa = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[h.dir]
      reach = 9
    }
    // The lights stand in the world, so they go by the world's angle; the sprite by the one the view shows.
    const a = at?.screen ? wa : env.aim(wa)
    const time = env.time()
    const cam = env.camera()
    const charged = !at && !h.swing && h.charge >= 0.55
    const superCharged = !at && !h.swing && h.charge >= SUPER_CHARGE_TIME
    const hx = (x + cam.x) / T
    const hy = (y + cam.y) / T
    const color = superCharged ? '#ff2fa0' : (arc || h.swing?.cleave || h.swing?.riposte) ? '#ffd23f' : '#2ff3ff'
    lights.push({ x: hx + (at?.screen ? 0 : Math.cos(wa)), y: hy + (at?.screen ? 0 : Math.sin(wa)), r: superCharged ? 3.2 : charged ? 2.6 : h.swing || at ? 2.4 : 1.8, color, a: charged ? (Math.floor(time * 12) % 2 ? 1 : 0.5) : 0.7 })
    // The sweep's trail lights the ground behind the blade.
    if (h.swing && !at) for (let k = 1; k <= 2; k++) {
      const q = p - 0.12 * k
      if (q < (h.swing.n === undefined ? 0 : WINDUP)) break
      const ta = swingAngle(h.swing, q)
      lights.push({ x: hx + Math.cos(ta) * 0.9, y: hy + Math.sin(ta) * 0.9, r: 1.4, color, a: k === 1 ? 0.5 : 0.2 })
    }
    if (env.bare()) return
    const spark = charged && Math.floor(time * 12) % 2 === 0
    if (!env.side()) {
      // Its point is where it reaches; a charged one grows to what the spin will reach.
      const own = swingReach(s, {})
      const long = superCharged ? spinReach(s, { super: true }) : own + (spinReach(s, {}) - own) * Math.min(1, h.charge / CHARGE_TIME)
      grip = { a, tip: (at ? at.tip ?? (at.reach + 7) / T + own - SWORD_REACH : h.swing ? swingReach(s, h.swing) : long) * T, spark: !spark ? 0 : superCharged ? 2 : 1, at: time }
      return
    }
    blade(g, x, y, a, { arc, rx: reach })
    if (spark) {
      const tx = Math.round(x + Math.cos(a) * 17)
      const ty = Math.round(y + Math.sin(a) * 17)
      if (superCharged) {
        g.fillStyle = '#ff2fa0'
        g.fillRect(tx - 2, ty, 5, 1)
        g.fillRect(tx, ty - 2, 1, 5)
        g.fillStyle = '#ffd23f'
        g.fillRect(tx - 1, ty - 1, 3, 3)
      }
      g.fillStyle = '#ffffff'
      g.fillRect(tx - 1, ty, 3, 1)
      g.fillRect(tx, ty - 1, 1, 3)
    }
  }

  function spun(g: G, s: GameState, x: number, y: number, lights: Light[]) {
    const h = s.hero
    const sup = !!h.spin?.super
    const dur = sup ? SPIN_TIME * 1.45 : SPIN_TIME
    const turns = sup ? 2 : 1
    const p = h.spin ? h.spin.t / dur : 0
    const base = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[h.dir]
    const a = env.aim(base) + p * Math.PI * 2 * turns
    lights.push({ x: h.x, y: h.y, r: sup ? 4.2 : 3.2, color: sup ? '#ffd23f' : '#2ff3ff', a: sup ? 0.95 : 0.8 })
    if (env.bare()) return
    const rx = sup ? 14 : 12
    if (!env.side()) { grip = { a, tip: spinReach(s, h.spin ?? {}) * T, spark: 0, at: env.time() }; return }
    blade(g, x, y, a, { arc: s.inv.arc, rx, ry: rx - 1 })
  }

  /** The finisher's trail as it was when the swing ended, where, and since when it has stood there (-1: it swings yet). */
  let last: { sweep: Sweep; x: number; y: number; since: number } | null = null

  /** What the blade sweeps now, or has just swept (null: nothing). */
  function sweepOf(s: GameState, chop: Chop | null): Sweep | null {
    const h = s.hero
    const { arc } = s.inv
    const time = env.time()
    const own = { mid: arc ? '#ffd23f' : '#2ff3ff', deep: arc ? '#9a4ff0' : '#1a7fc4', left: 1, thin: 0, cold: false, dx: 0, dy: 0 }
    const facing = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[h.dir]
    // Round and round: the trail is never longer than the way it has come.
    const round = (base: number, p: number, turns: number, most: number, reach: number): Sweep =>
      ({ ...own, head: base + Math.PI * 2 * turns * p, span: Math.min(Math.PI * 2 * turns * p, Math.PI * most), dir: 1, out: reach * T })
    if (h.swing) {
      const sw = h.swing
      const p = Math.min(1, sw.t / swingDur(sw))
      const from = sw.n === undefined ? 0 : WINDUP
      if (p <= from + 0.02) { last = null; return null }
      const head = swingAngle(sw, p)
      const third = sw.n === 2 || !!sw.cleave
      // (The third blow's tail waits: most of the arc stands in the air until the blade has come to rest.)
      const tail = swingAngle(sw, third ? Math.max(from, Math.min(0.24, p - 0.5)) : Math.max(from, p - (sw.riposte ? 0.5 : 0.35)))
      const big = sw.cleave ? { mid: '#ffd23f', deep: '#ff2fa0' } : sw.riposte ? { mid: '#ffd23f', deep: '#ff8a3d' } : null
      const sweep: Sweep = { ...own, ...big, head, span: Math.abs(head - tail), dir: head > tail ? 1 : -1, out: swingReach(s, sw) * T }
      last = third ? { sweep, x: h.x, y: h.y, since: -1 } : null
      return sweep
    }
    // (A spin and a TEMPEST leave their last picture in the air too.)
    const stays = (sweep: Sweep): Sweep => { last = { sweep, x: h.x, y: h.y, since: -1 }; return sweep }
    if (h.spin) {
      const sup = !!h.spin.super
      const p = Math.min(1, h.spin.t / (sup ? SPIN_TIME * 1.45 : SPIN_TIME))
      return stays({ ...round(facing, p, sup ? 2 : 1, sup ? 1.65 : 1.25, spinReach(s, h.spin)), ...(sup ? { mid: '#ffd23f', deep: '#ff2fa0' } : {}) })
    }
    if (h.air?.kind === 'tempest') {
      return stays(round(h.air.a, Math.min(1, h.air.t / airTime('tempest')), TEMPEST.turns, 1.4, tempestReach(s)))
    }
    if (chop && time - chop.at < 0.14 && time >= chop.at) {
      // FLIP CUT's chop: the whole arc at once, thinning out.
      last = null
      const q = (time - chop.at) / 0.14
      return { ...own, head: chop.a + FLIP_CHOP.arc / 2, span: FLIP_CHOP.arc, dir: 1, out: FLIP_CHOP.reach * T, left: 1 - Math.max(0, q - 0.3) / 0.7, thin: q, cold: q > 0.4, dx: (chop.x - h.x) * T, dy: (chop.y - h.y) * T }
    }
    if (!last) return null
    // The trail that stays is eaten from the inside, and then goes dot by dot.
    if (last.since < 0) last.since = time
    const q = (time - last.since) / 0.12
    if (q >= 1 || q < 0) { last = null; return null }
    return { ...last.sweep, left: 1 - Math.max(0, q - 0.4) / 0.6, thin: 0.45 + 0.55 * q, cold: true, dx: (last.x - h.x) * T, dy: (last.y - h.y) * T }
  }

  /** The trail: a crescent in three inks, white at the blade, its tail let go row by row, a cream edge along the rim. */
  function cutSweep(S: Sheet, w: Sweep, mask: Mask | null, night: boolean) {
    const { n, den, px, far, way } = S
    const mid = ink(w.mid)
    const deep = ink(w.deep)
    const oi = Math.round(w.dx * den)
    const oj = Math.round(w.dy * den)
    const R = Math.min(n / 2, Math.ceil((w.out + 1) * den))
    // White for as long as a blade is wide, however long the trail.
    const white = w.cold ? 0 : Math.min(0.16, 0.34 / w.span)
    const c = n / 2
    for (let j = c - R; j < c + R; j++) for (let i = c - R; i < c + R; i++) {
      const at = j * n + i
      const d = far[at]!
      if (d > w.out || d < 4) continue
      let a = (w.head - way[at]!) * w.dir
      a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
      const age = a / w.span
      if (age > 1) continue
      // How far in it goes: to the hilt at the blade, less and less behind it.
      const inn = Math.max(0.36 + 0.5 * age ** 0.8, w.thin * 0.86)
      const rim = d > w.out - 1.05
      if (d < w.out * inn) continue
      const row = Math.floor(d)
      // Each row lets go at its own place, the rim last.
      const end = rim ? 1 : 1 - 0.5 * hash2(row, 7)
      if (age > end) continue
      if (!rim && age > end - 0.16 && dot(i, j) < (age - end + 0.16) / 0.16) continue
      if (w.left < 1 && dot(i, j) > w.left) continue
      const ti = i + oi
      const tj = j + oj
      if (ti < 0 || tj < 0 || ti >= n || tj >= n) continue
      if (mask && tj < c && mask(ti, tj)) continue
      if (night) {
        // Side B: the same shape as lines of light.
        if (rim) px[tj * n + ti] = age < 0.6 ? WHITE : mid
        else if (row % 3 === 0) px[tj * n + ti] = age < white ? WHITE : age < 0.6 ? mid : deep
        else px[tj * n + ti] = ink('#0b0a2a', age < 0.6 ? 150 : 90)
      } else px[tj * n + ti] = rim ? (age < 0.7 ? CREAM : mid) : age < white ? WHITE : age < 0.5 ? mid : deep
    }
  }

  function trail(g: G, s: GameState, place: Place, chop: Chop | null) {
    const time = env.time()
    const h = s.hero
    const side = env.side()
    hand = gridAt(place, h.x, h.y, heroZ(h))
    spinning = !!h.spin
    // The hero before what is north of his hand.
    mask = who?.at === time && !side ? maskOf(sprite(who.name, who.flip), hand.card, who.sx, who.sy) : null
    for (const { o, x, y, a, r, body, at: then, thin } of loose) {
      if (then !== time) continue
      const S = sheets[1] ??= makeSheet(1)
      S.px.fill(0)
      const at = gridAt(place, x, y, 0)
      stamp(S, o, Math.round(SHEET_R + Math.cos(a) * r - o.w / 2), Math.round(SHEET_R + Math.sin(a) * r - o.h / 2), body && Math.sin(a) < AWAY ? maskOf(body, at.card) : null)
      g.globalAlpha = thin
      laySheet(g, S, at)
      g.globalAlpha = 1
    }
    loose = []
    const sweep = sweepOf(s, chop)
    const held = grip?.at === time ? grip : null
    grip = null
    if (!sweep && !held) return
    const den = side ? 2 : 1
    const S = sheets[den] ??= makeSheet(den)
    S.px.fill(0)
    if (sweep) cutSweep(S, sweep, mask, s.view === 'iso')
    if (held) cutBlade(S, held, s.inv.arc, mask)
    laySheet(g, S)
  }

  /** The sheet on the picture, its middle at `at` (his hand). */
  function laySheet(g: G, S: Sheet, at: Grid = hand) {
    S.g.putImageData(S.img, 0, 0)
    g.drawImage(S.c, at.x - SHEET_R * at.ux, at.y - SHEET_R * at.uy, SHEET_R * 2 * at.ux, SHEET_R * 2 * at.uy)
  }

  /** A cut out drawing on the sheet, its corner at (x0, y0), less what `behind` hides of it. */
  function stamp(S: Sheet, o: CutOut, x0: number, y0: number, behind: Mask | null) {
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
      const v = o.px[y * o.w + x]!
      const i = x0 + x
      const j = y0 + y
      if (v && i >= 0 && j >= 0 && i < S.n && j < S.n && !behind?.(i, j)) S.px[j * S.n + i] = v
    }
  }

  /** Whether cell (i, j) of the sheet lies under this figure as it is drawn there, on a card (its border too) or bare. */
  function maskOf(body: HTMLCanvasElement, card: boolean, sx = 1, sy = 1): Mask {
    const o = shapeOf(body)
    const least = card ? 1 : 2
    return (i, j) => {
      const x = Math.floor((i + 0.5 - SHEET_R) / sx + o.w / 2)
      const y = Math.floor((j + 0.5 - SHEET_R - HAND) / sy + o.h - 2)
      return x >= 0 && y >= 0 && x < o.w && y < o.h && o.on[y * o.w + x]! >= least
    }
  }

  /** The blade in his hand, cut out, over its own trail. */
  function cutBlade(S: Sheet, b: NonNullable<typeof grip>, arc: boolean, mask: Mask | null) {
    const { n, px } = S
    const c = n / 2
    const { name, fh, fv } = bladeHeading(b.a)
    // (In the hand by the way it is drawn, one of sixteen, so that the hilt never slips.)
    const a = Math.round(b.a / (Math.PI / 8)) * (Math.PI / 8)
    const own = arc ? name.replace('sword_', 'sword2_') : name
    const more = Math.max(askew(name), Math.round(b.tip - SWORD_REACH * T))
    const o = bladeOf(own, more, fh, fv)
    // (Its hilt stays in the hand, whatever its length.)
    const mid = b.tip - (more ? 6.5 + more / 2 : 7)
    stamp(S, o, Math.round(c + Math.cos(a) * mid - o.w / 2), Math.round(c + Math.sin(a) * mid - o.h / 2), Math.sin(a) < AWAY ? mask : null)
    if (!b.spark) return
    // Its point sparks while the charge is held.
    const tx = Math.round(c + Math.cos(a) * b.tip - 0.5)
    const ty = Math.round(c + Math.sin(a) * b.tip - 0.5)
    const put = (dx: number, dy: number, v: number) => { px[(ty + dy) * n + tx + dx] = v }
    if (b.spark === 2) {
      for (let k = -2; k <= 2; k++) { put(k, 0, ink('#ff2fa0')); put(0, k, ink('#ff2fa0')) }
      for (let k = 0; k < 9; k++) put((k % 3) - 1, Math.floor(k / 3) - 1, ink('#ffd23f'))
    }
    for (let k = -1; k <= 1; k++) { put(k, 0, WHITE); put(0, k, WHITE) }
  }

  /** Lays a cut picture on `g`, its middle at `at`, in px as large as the hero's. */
  function lay(g: G, o: Scrap, at: Vec) {
    const w = o.n * hand.ux
    const h = o.n * hand.uy
    g.drawImage(o.c, at.x - w / 2, at.y - h / 2, w, h)
  }

  function ring(g: G, at: Vec, b: Burst, p: number) {
    // Hoop after hoop, some sixteen a second, never fewer than three, the last in pieces.
    const of = Math.max(3, Math.min(8, Math.round(b.life / 0.06)))
    const k = Math.min(of - 1, Math.floor(p * of))
    // (The spin has its trail, all the way round, and the charge's hoops make way for it; a blow is a star before it is a ring.)
    if (b.by === 'spin' || (b.by === 'charged' && spinning) || (b.by === 'hit' && !k)) return
    // As far as the blow itself, where it has a reach.
    const out = b.by === 'cleaveRing' ? CLEAVE_RING * T + (b.size - 1.65) * 8 : b.by === 'touchdown' ? FLIP_CHOP.ring * T : 4 + b.size * 16
    const r = Math.round(out * (0.45 + 0.55 * Math.sqrt(k / (of - 1))))
    const o = hoop(r, k < of - 1, b.color)
    // One about the hero goes round him, as the blade does: at his hand, and behind his head.
    const dx = Math.round((at.x - hand.x) / hand.ux)
    if (!mask || Math.abs(dx) > 8 || Math.abs(at.y - hand.y) / hand.uy > 12 || Math.abs(dx) + r >= SHEET_R) { lay(g, o, at); return }
    const S = sheets[1] ??= makeSheet(1)
    S.px.fill(0)
    for (let j = 0; j < o.n; j++) for (let i = 0; i < o.n; i++) {
      const v = o.px[j * o.n + i]!
      const x = SHEET_R + dx - r - 1 + i
      const y = SHEET_R - r - 1 + j
      if (v && !(y < SHEET_R && mask(x, y))) S.px[y * S.n + x] = v
    }
    laySheet(g, S)
  }

  /** The star where a blow lands: whole at once (the blow holds its breath there), then thin, then its tips gone their ways. */
  function star(g: G, at: Vec, b: Burst, p: number) {
    lay(g, spike(b.size, p < 1 / 3 ? 0 : p < 2 / 3 ? 1 : 2, b.color), at)
  }

  function flash(g: G, s: GameState, f: Flash, vw: number, vh: number, reduced: boolean) {
    if (f.struck) { bite(g, s, f, vw, vh, reduced); return }
    if (reduced) return
    g.globalAlpha = Math.min(0.55, f.t * 2.2)
    g.fillStyle = f.color
    g.fillRect(0, 0, vw, vh)
    g.globalAlpha = 1
  }

  /** The bite on the picture's edge, and which way it was taken (a pit throws nobody: from below). */
  let bitten: Flash | null = null
  let from: Vec = { x: 0, y: 1 }

  function bite(g: G, s: GameState, f: Flash, vw: number, vh: number, reduced: boolean) {
    if (bitten !== f) {
      bitten = f
      const k = s.hero.knock
      const n = k ? Math.hypot(k.vx, k.vy) || 1 : 1
      from = k ? { x: -k.vx / n, y: -k.vy / n } : { x: 0, y: 1 }
    }
    // Out from the middle of the picture the way the blow came, to its edge.
    const far = Math.min(from.x ? vw / 2 / Math.abs(from.x) : Infinity, from.y ? vh / 2 / Math.abs(from.y) : Infinity)
    const ex = vw / 2 + from.x * far
    const ey = vh / 2 + from.y * far
    const flat = Math.abs(ey - vh / 2) > vh / 2 - 1
    const u = Math.max(1, hand.ux)
    const whole = f.color === SHOCK.color ? SHOCK.t : HURT.t
    // In at once, out in two steps.
    const step = reduced ? 1 : f.t > whole * 0.8 ? 0.7 : f.t > whole * 0.4 ? 1 : 0.55
    const long = Math.round((Math.min(vw, vh) * 0.3) / u)
    // Three teeth, the middle one the largest: how deep each has gone at i, px.
    const tooth = (i: number, at: number, r: number) => Math.sqrt(Math.max(0, r * r - (i - at) * (i - at)))
    const deep = (i: number) => Math.max(tooth(i, 0, long * 0.44), tooth(i, -long * 0.62, long * 0.38), tooth(i, long * 0.6, long * 0.4)) * 0.8
    /** From the hole's middle out: behind the picture, the blow's colour, and the torn edge. */
    const layers: ReadonlyArray<readonly [string, number]> = [['#0b0616', 0], [f.color, 3.4], ['#c0a488', 2], ['#fff2dc', 1.2]]
    for (let i = -long; i <= long; i++) {
      let at = Math.round(deep(i) * step + 1.4 * hash2(i, 5))
      for (let n = layers.length - 1; n >= 0; n--) {
        const [color, w] = layers[n]!
        if (reduced && n < 2) break
        const to = n ? Math.max(0, at - Math.round(w)) : 0
        g.fillStyle = color
        const a = to * u
        const b = (at - to) * u
        if (b > 0) {
          if (flat) g.fillRect(ex + i * u, ey > vh / 2 ? vh - a - b : a, u, b)
          else g.fillRect(ex > vw / 2 ? vw - a - b : a, ey + i * u, b, u)
        }
        at = to
      }
    }
  }

  return { blade, body, held, spun, trail, ring, star, flash }
}
