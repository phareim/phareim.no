/**
 * What closes over the picture and opens again: a door (`drawDoor`) and a death (`drawDying`). Drawn on the finished
 * scene, over the world, its lights and its effects and under the bloom and the HUD.
 *
 * A door is a dark sheet with a hole torn in it: it closes on him in nine hard steps, stands shut while the maps change
 * places, and the same tear opens round him on the other side. Each door has a tear of its own. The sheet is painted once
 * a step and kept, the hole where he stood when the step began; shut, it is a plain dark, however long it waits
 * (`warp.hold`). On Side B the hole is a line of light. With reduced motion nothing moves: the picture goes in four steps,
 * dot by dot. A leap into a pit is the old fall into the dark, and so is a death.
 *
 * The painter (`flashFade` in `renderer.ts`) calls both every frame, a door on its way or not, so what outlasts the
 * engine's own moment (the picture coming back after a death) can be kept here. Each returns how much of the bloom the
 * whole picture loses (0 to 1), and `cutGlow` takes from the bloom what lies under the sheet. How long a door or a death
 * takes is the engine's affair (`WARP_TIME`, `dying` in `engine/game.ts`).
 */
import { keptMap, onForget } from '../../base/pixel/kept'
import type { GameState } from '../types'
import { WARP_TIME } from '../types'
import { DOTS, ink } from './blow'
import type { Vec } from './renderer'
import { hash2 } from './tiles'

type G = CanvasRenderingContext2D

/** The frame a door is drawn on. */
export interface DoorFrame {
  s: GameState
  /** The picture's size, px. */
  vw: number
  vh: number
  /** Where he stands in it, half a tile up: what closes, closes on him. */
  at: Vec
  /** How wide a tile is there, px. */
  tile: number
  /** How far round him the world is built, tiles (Infinity: all that can be seen): the hole is never wider. */
  reach: number
  /** The painter's clock, and how long this frame is (0 while the game is paused), s. */
  time: number
  dt: number
  reduced: boolean
}

function dark(g: G, f: DoorFrame, k: number) {
  if (k <= 0) return
  g.globalAlpha = Math.min(1, k)
  g.fillStyle = '#0b0616'
  g.fillRect(0, 0, f.vw, f.vh)
  g.globalAlpha = 1
}

// ---------------------------------------------------------------------------
// The sheet
// ---------------------------------------------------------------------------

const STEPS = 9
/** How the angles round the hole are counted, and how deep the torn edge is at most, px. */
const N = 720
const EDGE = 7
/** The sheet by day and on Side B, and what its edge is made of, from the hole outwards. */
const DAY = { sheet: '#140d26', fleck: '#251a40', edge: ['#fff2dc', '#c0a488', '#4a3448'] }
const NIGHT = { sheet: '#0b0a2a', fleck: '#0b0a2a', edge: ['#5cf8e0', '#1f5a80', '#0b0a2a'] }

/** The sheet as it lies on this frame (none: null), the canvas it is painted on, and which step that shows. */
let over: string | CanvasPattern | HTMLCanvasElement | null = null
let kept: HTMLCanvasElement | null = null
let shown = ''
let cells: ImageData | null = null
onForget(() => { shown = '' })

/** The sheet over the picture; with `cut`, out of it. */
function lay(g: G, vw: number, vh: number, cut = false) {
  if (!over) return
  if (cut) g.globalCompositeOperation = 'destination-out'
  if (over === kept) g.drawImage(kept!, 0, 0)
  else {
    g.fillStyle = over as string | CanvasPattern
    g.fillRect(0, 0, vw, vh)
  }
  if (cut) g.globalCompositeOperation = 'source-over'
}

/** Paints the sheet with its hole, about `r` px wide from (cx, cy). */
function tear(c: HTMLCanvasElement, vw: number, vh: number, cx: number, cy: number, r: number, seed: number, night: boolean) {
  const look = night ? NIGHT : DAY
  const g = c.getContext('2d')!
  if (c.width !== vw) c.width = vw
  if (c.height !== vh) c.height = vh
  // One buffer for them all: a new one each step is half a megabyte to clear away in the middle of a walk.
  if (cells?.width !== vw || cells.height !== vh) cells = g.createImageData(vw, vh)
  const img = cells
  const px = new Uint32Array(img.data.buffer)
  const sheet = ink(look.sheet)
  const [cream, card, dusk] = look.edge.map(e => ink(e)) as [number, number, number]
  const shade = ink('#0b0616', 170)
  px.fill(sheet)
  // Fibres in the card.
  const fleck = ink(look.fleck)
  for (let i = (vw * vh) >> 8; i > 0; i--) {
    const at = Math.floor(hash2(i, seed) * vw * vh)
    px.fill(fleck, at, at + 1 + (i & 1))
  }
  // The tear, by angle: a few long bites, some short ones, and a rough edge; and how broad the card's white core shows.
  const wave = (i: number, m: number, s: number) => {
    const u = (i / N) * m
    const j = Math.floor(u)
    const a = hash2(j, s)
    return a + (hash2((j + 1) % m, s) - a) * (u - j)
  }
  const rough = Math.min(4, r * 0.16)
  const rim = new Float32Array(N)
  const core = new Float32Array(N)
  let lo = Infinity
  let hi = 0
  for (let i = 0; i < N; i++) {
    const e = r * (0.86 + 0.22 * wave(i, 7, seed) + 0.08 * wave(i, 23, seed + 1)) + (wave(i, 90, seed + 2) - 0.5) * rough
    rim[i] = e
    core[i] = night ? 1.1 : 1 + 1.7 * wave(i, 40, seed + 3) ** 2
    lo = Math.min(lo, e)
    hi = Math.max(hi, e)
  }
  // Only the ring the edge runs in is asked px by px.
  const span = (d: number, y: number) => (d > Math.abs(y) ? Math.sqrt(d * d - y * y) : 0)
  for (let j = 0; j < vh; j++) {
    const y = (j - cy) * 1.12
    const out = span(hi + EDGE, y)
    if (!out) continue
    const free = span(lo - EDGE, y)
    const to = Math.min(vw, Math.ceil(cx + out))
    for (let i = Math.max(0, Math.floor(cx - out)); i < to; i++) {
      const x = i - cx
      if (Math.abs(x) < free) {
        const end = Math.min(to, Math.ceil(cx + free))
        px.fill(0, j * vw + i, j * vw + end)
        i = end - 1
        continue
      }
      const a = Math.floor((Math.atan2(y, x) / (Math.PI * 2) + 1) * N) % N
      const d = Math.hypot(x, y) - rim[a]!
      const at = j * vw + i
      if (d >= 0) {
        const w = core[a]!
        if (d < w + 2.6) px[at] = d < w ? cream : d < w + 1.4 ? card : dusk
        continue
      }
      // The sheet's shade on the world under it, down and to the right, its far half in dots.
      const near = i > 1 && j > 1 && px[at - 2 * vw - 2]! >>> 24 === 255
      const far = i > 3 && j > 3 && px[at - 4 * vw - 4]! >>> 24 === 255
      px[at] = !night && (near || (far && (i + j) & 1)) ? shade : 0
    }
  }
  g.putImageData(img, 0, 0)
}

const patterns = keptMap<string, string | CanvasPattern>()

/** What of the picture is covered, with reduced motion: `k` of 4 in the printer's dots, two px large. */
function dots(g: G, k: number, night: boolean): string | CanvasPattern {
  let p = patterns.get(`${k}${night}`)
  if (p) return p
  const c = document.createElement('canvas')
  c.width = c.height = 8
  const o = c.getContext('2d')!
  o.fillStyle = (night ? NIGHT : DAY).sheet
  for (let i = 0; i < 16; i++) if (DOTS[i]! < k * 4) o.fillRect((i & 3) * 2, (i >> 2) * 2, 2, 2)
  p = g.createPattern(c, 'repeat') ?? (night ? NIGHT : DAY).sheet
  patterns.set(`${k}${night}`, p)
  return p
}

/** A door, out of the one map and into the other; and the way out of the game, held shut until the shell has gone on. */
export function drawDoor(g: G, f: DoorFrame): number {
  const { warp, mode, view } = f.s
  const { vw, vh } = f
  const k = mode === 'exit' ? 1 : !warp ? 0 : warp.t < WARP_TIME ? warp.t / WARP_TIME : 2 - warp.t / WARP_TIME
  over = null
  if (k <= 0) return 0
  if (warp?.drop) { dark(g, f, k); return k }
  const night = view === 'iso'
  const n = f.reduced ? 4 : STEPS
  const step = Math.min(n, Math.ceil(k * n))
  if (step === n) over = (night ? NIGHT : DAY).sheet
  else if (f.reduced) over = dots(g, step, night)
  else {
    const door = warp ? `${warp.to}|${warp.entry}|${warp.exit?.id ?? ''}` : ''
    const key = `${door}|${warp?.swapped}|${step}|${vw}|${vh}|${night}`
    kept ??= document.createElement('canvas')
    if (key !== shown) {
      let seed = 7
      for (let i = 0; i < door.length; i++) seed = (seed * 31 + door.charCodeAt(i)) & 0xffff
      const cx = Math.round(f.at.x)
      const cy = Math.round(f.at.y)
      const far = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))
      tear(kept, vw, vh, cx, cy, Math.min(far * (1 - step / n) ** 1.5 + 6, f.reach * f.tile), seed, night)
      shown = key
    }
    over = kept
  }
  lay(g, vw, vh)
  return step === n ? 1 : 0
}

/** The bloom under the sheet, taken away: what glows, glows through the hole only. */
export const cutGlow = (g: G, vw: number, vh: number) => lay(g, vw, vh, true)

/** He is down: a second to see it, then the dark, until he stands at the last way in. */
export function drawDying(g: G, f: DoorFrame): number {
  const { dying } = f.s
  const k = dying ? Math.max(0, (dying.t - 1) / 0.8) : 0
  dark(g, f, k)
  return k
}

/** Is the HUD on the picture? (It may step out of a death.) */
export const hudStands = (_s: GameState): boolean => true
