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
import { drawText, textWidth } from '../../base/pixel/font'
import type { GameState } from '../types'
import { WARP_TIME } from '../types'
import { wake } from '../pace'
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
/** G5 Part 2 ("The Tape Is Eaten, and Rewound"): death spill + post-respawn mechanical rewind state. */
const TAPE_IN = 0.72
const TAPE_FULL = 1.62
export const REWIND_DUR = 0.75
export const REWIND_REDUCED = 0.45
let wasDying = false
let rewindElapsed = -1
let rewindDur = REWIND_DUR
let dyingSeed = 7
let dyingNight = false

export function resetDying(): void {
  wasDying = false
  rewindElapsed = -1
  rewindDur = REWIND_DUR
}

onForget(() => { shown = ''; resetDying() })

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

export interface DyingPhase {
  /** 0..1 magnetic ferric-oxide tape spill across the scene. */
  spilled: number
  /** 0..1 dark sheet curtain opacity / Bayer coverage. */
  curtain: number
  /** Show the cut-paper `REW <<` deck card stamp. */
  rewCard: boolean
  /** Show rapid VHS horizontal rewind tracking bars (never under reducedMotion). */
  tracking: boolean
  /** Whether the HUD should remain visible over the frame. */
  hud: boolean
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** Pure G5 death / rewind envelope used by `drawDying` & `hudStands` (exported for unit tests). */
export function dyingPhase(dyingT: number | null, rewindProgress: number | null): DyingPhase {
  if (dyingT !== null) {
    const spilled = clamp01((dyingT - TAPE_IN) / (TAPE_FULL - TAPE_IN))
    const curtain = clamp01((dyingT - 0.85) / 0.72)
    return {
      spilled,
      curtain,
      rewCard: dyingT >= 1.32,
      tracking: false,
      hud: dyingT < 1.15,
    }
  }
  if (rewindProgress !== null && rewindProgress >= 0 && rewindProgress < 1) {
    const p = clamp01(rewindProgress)
    const ease = p * p * (3 - 2 * p)
    return {
      spilled: Math.max(0, 1 - p * p * 1.18),
      curtain: Math.max(0, 1 - ease * 1.12),
      rewCard: p < 0.62,
      tracking: p < 0.85,
      hud: p >= 0.48,
    }
  }
  return { spilled: 0, curtain: 0, rewCard: false, tracking: false, hud: true }
}

/** Paint tangled unspooled magnetic cassette tape loops curling from dual cassette capstan guides (continuous pixel ribbons). */
function paintTapeLoops(g: G, vw: number, vh: number, spill: number, night: boolean, seed: number, time: number, rewinding: boolean) {
  if (spill <= 0.01) return
  const oxide = night ? '#1d144a' : '#4a2b22'
  const gloss = night ? '#5cf8e0' : '#8f6046'
  const altGloss = night ? '#ff5fd0' : '#b88864'
  const shadow = '#07030f'
  const reelL = Math.round(vw * 0.24)
  const reelR = Math.round(vw * 0.76)
  // During rewind, slack loops whip rapidly taut upward toward the dual capstan guides!
  const slack = rewinding ? Math.max(0.14, spill * spill) : spill
  const loops = 5
  const segs = 32
  for (let l = 0; l < loops; l++) {
    const fromX = l % 2 === 0 ? reelL : reelR
    const toX = l % 2 === 0 ? reelR : reelL
    const sway = (hash2(l, seed, 11) - 0.5) * vw * 0.52
    const deep = vh * (0.30 + 0.145 * l) * spill
    const twist = 2.2 + hash2(l, seed, 12) * 1.9
    const phase = hash2(l, seed, 13) * Math.PI * 2 + (rewinding ? -time * 18 : time * 1.2)
    const ribbonLit = l % 2 === 0 ? gloss : altGloss
    const reach = Math.max(3, Math.floor(segs * Math.min(1, spill * 1.15)))
    let prevX = fromX
    let prevY = -2
    for (let i = 1; i <= reach; i++) {
      const u = i / segs
      const arch = Math.sin(u * Math.PI)
      const nx = Math.round(fromX + (toX - fromX) * u + sway * arch + Math.sin(u * Math.PI * twist + phase) * (15 + l * 5) * slack)
      const ny = Math.round(-2 + deep * arch + Math.cos(u * Math.PI * (twist * 0.75) + phase) * (9 + l * 3.5) * slack)
      const dist = Math.max(Math.abs(nx - prevX), Math.abs(ny - prevY), 1)
      const steps = Math.max(1, Math.ceil(dist / 2))
      for (let s = 0; s <= steps; s++) {
        const px = Math.round(prevX + ((nx - prevX) * s) / steps)
        const py = Math.round(prevY + ((ny - prevY) * s) / steps)
        g.fillStyle = shadow
        g.fillRect(px - 1, py + 2, 3, 2)
        g.fillStyle = oxide
        g.fillRect(px - 1, py - 1, 3, 3)
        g.fillStyle = ribbonLit
        g.fillRect(px - 1, py - 1, 3, 1)
      }
      prevX = nx
      prevY = ny
    }
  }
  // Twin cassette deck guide teeth at top edge where the unspooled tape feeds out
  if (spill > 0.08) {
    for (const rx of [reelL, reelR]) {
      g.fillStyle = shadow
      g.fillRect(rx - 5, 0, 10, 4)
      g.fillStyle = night ? '#2a346e' : '#6c5a74'
      g.fillRect(rx - 4, 0, 8, 3)
      g.fillStyle = gloss
      g.fillRect(rx - 3, 1, 6, 1)
    }
  }
}

/** Paint crisp horizontal VHS rewind tracking creases zipping up the screen during mechanical rewind. */
function paintRewindBars(g: G, vw: number, vh: number, time: number, night: boolean, strength: number) {
  const hi = night ? '#5cf8e0' : '#fff2dc'
  const lo = night ? '#ff5fd0' : '#0b0616'
  g.globalAlpha = Math.min(0.85, strength * 0.9)
  for (let i = 0; i < 3; i++) {
    const y = Math.floor(((vh - ((time * (210 + i * 55) + i * 73) % (vh + 16))) + vh + 16) % (vh + 16)) - 8
    g.fillStyle = lo
    g.fillRect(0, y + 1, vw, 2)
    g.fillStyle = hi
    g.fillRect(0, y, vw, 1)
  }
  g.globalAlpha = 1
}

/** Crisp G4 cut-paper `REW <<` cassette deck card stamp centered in the lower third. */
function paintRewCard(g: G, vw: number, vh: number, night: boolean, time: number, reduced: boolean) {
  const label = 'REW'
  const tw = textWidth(label)
  const w = tw + 22
  const h = 15
  const x = Math.round((vw - w) / 2)
  const y = Math.round(vh * 0.72)
  const body = night ? '#0b0a2a' : '#f0e2c6'
  const lit = night ? '#5cf8e0' : '#fffaec'
  const shade = night ? '#2a7f9c' : '#c0a488'
  const line = night ? '#04040e' : '#0b0616'
  const fg = night ? '#d8f4ff' : '#2a1838'
  const pip = night ? '#ff5fd0' : '#b02a5c'
  // 1 px outline + drop shadow + G4 cut-paper card face
  g.fillStyle = 'rgba(7,3,15,0.55)'
  g.fillRect(x + 1, y + 2, w + 1, h)
  g.fillStyle = line
  g.fillRect(x - 1, y, w + 2, h)
  g.fillRect(x, y - 1, w, h + 2)
  g.fillStyle = body
  g.fillRect(x, y, w, h)
  g.fillStyle = lit
  g.fillRect(x, y, w, 1)
  g.fillRect(x, y, 1, h)
  g.fillStyle = shade
  g.fillRect(x, y + h - 1, w, 1)
  g.fillRect(x + w - 1, y, 1, h)
  drawText(g, label, x + 5, y + 4, fg)
  // Twin left-pointing mechanical rewind arrows `<<` (blinking softly on beat, steady under reducedMotion)
  if (reduced || Math.floor(time * 5) % 2 === 0) {
    g.fillStyle = pip
    const ax = x + tw + 9
    const ay = y + 7
    for (const dx of [0, 5]) {
      for (let col = 0; col < 4; col++) g.fillRect(ax + dx + col, ay - col, 1, col * 2 + 1)
    }
  }
}

/**
 * G5 Part 2 ("The Tape Is Eaten, and Rewound"):
 * On death, ferric-oxide tape unspools across the darkening sheet with a `REW <<` cut-paper card;
 * on respawn, the tangled loops zip taut back onto the reels with horizontal VHS tracking bars.
 * Under `reducedMotion`, runs a gentle 4-step Bayer halftone fade out and back in.
 */
export function drawDying(g: G, f: DoorFrame): number {
  const { dying, mode, view, map } = f.s
  if (mode === 'exit' || mode === 'won') {
    resetDying()
    return 0
  }
  const night = view === 'iso'
  if (dying) {
    if (!wasDying) {
      wasDying = true
      rewindElapsed = -1
      dyingNight = night
      dyingSeed = (Math.floor(f.time * 13) + map.id.length * 31) & 0xfff
    }
    if (!f.reduced) wake(0.35)
    const ph = dyingPhase(dying.t, null)
    if (ph.curtain > 0) {
      if (f.reduced) {
        const step = Math.min(4, Math.ceil(ph.curtain * 4))
        g.fillStyle = step >= 4 ? (night ? NIGHT : DAY).sheet : dots(g, step, night)
        g.fillRect(0, 0, f.vw, f.vh)
      } else {
        dark(g, f, ph.curtain)
      }
    }
    if (!f.reduced && ph.spilled > 0) paintTapeLoops(g, f.vw, f.vh, ph.spilled, night, dyingSeed, f.time, false)
    if (ph.rewCard) paintRewCard(g, f.vw, f.vh, night, f.time, f.reduced)
    return ph.curtain
  }

  // Exact transition out of `s.dying` -> `respawn()`: launch mechanical rewind back onto the doorway!
  if (wasDying) {
    wasDying = false
    rewindDur = f.reduced ? REWIND_REDUCED : REWIND_DUR
    rewindElapsed = 0
    if (!f.reduced) wake(rewindDur + 0.1)
  }

  if (rewindElapsed >= 0) {
    rewindElapsed += f.dt
    const progress = rewindElapsed / rewindDur
    if (progress >= 1) {
      rewindElapsed = -1
      return 0
    }
    const ph = dyingPhase(null, progress)
    const useNight = dyingNight || night
    if (ph.curtain > 0) {
      if (f.reduced) {
        const step = Math.min(4, Math.ceil(ph.curtain * 4))
        g.fillStyle = step >= 4 ? (useNight ? NIGHT : DAY).sheet : dots(g, step, useNight)
        g.fillRect(0, 0, f.vw, f.vh)
      } else {
        dark(g, f, ph.curtain)
      }
    }
    if (!f.reduced) {
      if (ph.spilled > 0) paintTapeLoops(g, f.vw, f.vh, ph.spilled, useNight, dyingSeed, f.time, true)
      if (ph.tracking) paintRewindBars(g, f.vw, f.vh, f.time, useNight, 1 - progress)
    }
    if (ph.rewCard) paintRewCard(g, f.vw, f.vh, useNight, f.time, f.reduced)
    return ph.curtain
  }
  return 0
}

/** Is the HUD on the picture? Steps out cleanly while the eaten tape covers the screen and snaps back during rewind. */
export const hudStands = (s: GameState): boolean => {
  if (s.dying) return dyingPhase(s.dying.t, null).hud
  if (rewindElapsed >= 0) return dyingPhase(null, rewindElapsed / rewindDur).hud
  return true
}
