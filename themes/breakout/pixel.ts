/**
 * SPACE PADDLE — THE ODYSSEY, on Neon Shrine's pixel stage (themes/base/pixel).
 * Five synthwave space sectors (Sunset Horizon, Chrome Drift, Pulse Nebula,
 * Gravity Well, Solar Monolith), seven tactile brick archetypes, a multi-mode
 * cyber paddle, glowing orbs, warp portals, a ringed gravity planet, and the
 * Solar Monolith boss. Everything is drawn in logical pixels; `Breakout.vue`
 * keeps the rules in CSS pixels and converts.
 */
import { makeCanvas, type PixelStage } from '../base/pixel/stage'
import { drawText, mix, sprite } from '../base/pixel/sprites'
import { drawStars, ditherGradient, paintSun, rect } from '../base/pixel/scenery'
import type { BrickKind } from './engine'

type G = CanvasRenderingContext2D

/** The Odyssey's core colours. Row colours come from the rules (`ROW_COLORS`). */
export const SYN = {
  void: '#05030c',
  sky0: '#05030c', sky1: '#120628', sky2: '#2a0b4a', sky3: '#4a0f5e', sky4: '#7a1a6a',
  floor: '#1a0830', grid: '#ff2fa0', gridFar: '#7a2a9a',
  neon: '#ff2fa0', cyan: '#2ff3ff', gold: '#ffd23f', ink: '#0b0616',
  chrome: '#8a84b8', chromeD: '#3b3566', chromeL: '#d8d2ff',
  orange: '#ff5e3a', teal: '#3fd8b0', violet: '#9a4ff0',
}

interface SectorTheme {
  sky: string[]
  floor: string
  grid: string
  gridFar: string
  wall: string
  sunBand: string
  sunGlow: string
  floorGlow: string
  eclipse?: boolean
}

const SECTOR_THEMES: readonly SectorTheme[] = [
  // 0: Sunset Horizon — classic 1980s synthwave violet/pink sunset
  {
    sky: ['#05030c', '#120628', '#2a0b4a', '#4a0f5e', '#7a1a6a'],
    floor: '#1a0830',
    grid: '#ff2fa0',
    gridFar: '#7a2a9a',
    wall: '#ff2fa0',
    sunBand: '#6a2a7c',
    sunGlow: '#ff8a3d',
    floorGlow: '#ff2fa0',
  },
  // 1: Chrome Drift — midnight indigo & electric cyan
  {
    sky: ['#040614', '#091230', '#12224c', '#183668', '#225082'],
    floor: '#0a1632',
    grid: '#2ff3ff',
    gridFar: '#1f648e',
    wall: '#2ff3ff',
    sunBand: '#1b3f70',
    sunGlow: '#2ff3ff',
    floorGlow: '#2ff3ff',
  },
  // 2: Pulse Nebula — deep amethyst & ultraviolet neon
  {
    sky: ['#080316', '#180736', '#300e5e', '#4f1680', '#7a2299'],
    floor: '#190634',
    grid: '#d050ff',
    gridFar: '#6b289e',
    wall: '#9a4ff0',
    sunBand: '#4f1680',
    sunGlow: '#ff2fa0',
    floorGlow: '#9a4ff0',
  },
  // 3: Gravity Well — deep cosmos sapphire & orbital teal
  {
    sky: ['#040914', '#0a182d', '#112c46', '#18445c', '#20606e'],
    floor: '#0b1e2e',
    grid: '#3fd8b0',
    gridFar: '#1f6b64',
    wall: '#3fd8b0',
    sunBand: '#163f54',
    sunGlow: '#3fd8b0',
    floorGlow: '#3fd8b0',
  },
  // 4: Solar Monolith — crimson eclipse boss sector
  {
    sky: ['#0c0210', '#20061e', '#3c0b2e', '#5e113c', '#8a1a42'],
    floor: '#22061c',
    grid: '#ff8a3d',
    gridFar: '#8c2848',
    wall: '#ffd23f',
    sunBand: '#5e113c',
    sunGlow: '#ffd23f',
    floorGlow: '#ff3b5c',
    eclipse: true,
  },
]

// ---------------------------------------------------------------- bricks

const brickCache = new Map<string, HTMLCanvasElement>()

/**
 * A brick w×h logical pixels across all 7 Odyssey archetypes.
 */
export function brickCanvas(
  w: number,
  h: number,
  kind: BrickKind,
  color: string,
  dmg: number,
  open: boolean,
): HTMLCanvasElement {
  w = Math.max(4, w)
  h = Math.max(3, h)
  const key = `${w}x${h}:${kind}:${color}:${dmg}:${open ? 1 : 0}`
  let c = brickCache.get(key)
  if (c) return c
  c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  rect(g, SYN.ink, 0, 0, w, h)

  if (kind === 'crystal') {
    const hi = mix(color, '#ffffff', 0.5)
    const lo = mix(color, SYN.ink, 0.45)
    rect(g, color, 1, 1, w - 2, h - 2)
    rect(g, hi, 1, 1, w - 2, 1)
    rect(g, hi, 1, 1, 1, h - 2)
    rect(g, lo, 1, h - 2, w - 2, 1)
    rect(g, lo, w - 2, 1, 1, h - 2)
    const cut = Math.round(w * 0.6)
    rect(g, lo, cut, 2, Math.max(0, w - 3 - cut), Math.max(0, h - 4))
    rect(g, '#fff4ff', 2, 2, 1, 1)
  } else if (kind === 'stone') {
    rect(g, SYN.chrome, 1, 1, w - 2, h - 2)
    rect(g, SYN.chromeL, 1, 1, w - 2, 1)
    rect(g, SYN.chromeD, 1, h - 2, w - 2, 1)
    rect(g, SYN.chromeD, w - 2, 1, 1, h - 2)
    const sy = Math.max(2, Math.floor(h / 2))
    rect(g, color, 2, sy, Math.max(1, w - 4), 1)
    for (let i = 0; i < dmg; i++) {
      let x = Math.round(w * (0.3 + 0.25 * i))
      for (let y = 2; y < h - 2; y++) {
        rect(g, SYN.ink, x, y)
        if (y % 2 === 0) x += 1
      }
    }
  } else if (kind === 'pulse') {
    if (open) {
      rect(g, SYN.cyan, 1, 1, w - 2, h - 2)
      rect(g, '#dffdff', 1, 1, w - 2, 1)
      rect(g, '#1a9fc4', 1, h - 2, w - 2, 1)
      rect(g, '#ffffff', Math.floor(w / 2), Math.floor(h / 2), 1, 1)
    } else {
      rect(g, '#1a1030', 1, 1, w - 2, h - 2)
      for (let x = 1; x < w - 1; x += 2) {
        rect(g, SYN.cyan, x, 1)
        rect(g, SYN.cyan, x, h - 2)
      }
    }
  } else if (kind === 'nova') {
    // Explosive Nova core: crimson-orange frame with hot gold starburst center.
    rect(g, '#a81c2c', 1, 1, w - 2, h - 2)
    rect(g, '#ff5e3a', 1, 1, w - 2, 1)
    rect(g, '#ff5e3a', 1, 1, 1, h - 2)
    rect(g, '#520a18', 1, h - 2, w - 2, 1)
    const mx = Math.floor(w / 2)
    const my = Math.floor(h / 2)
    rect(g, SYN.gold, Math.max(2, mx - 2), my, Math.min(5, w - 4), 1)
    rect(g, SYN.gold, mx, Math.max(1, my - 1), 1, Math.min(3, h - 2))
    rect(g, '#ffffff', mx, my, 1, 1)
    // Corner hazard pips.
    rect(g, SYN.gold, 2, 1, 1, 1)
    rect(g, SYN.gold, w - 3, 1, 1, 1)
  } else if (kind === 'volt') {
    // Electric Volt relay: deep indigo housing with bright cyan/gold lightning seam.
    rect(g, '#1d1646', 1, 1, w - 2, h - 2)
    rect(g, '#5a60d0', 1, 1, w - 2, 1)
    rect(g, '#100a28', 1, h - 2, w - 2, 1)
    const my = Math.max(1, Math.floor(h / 2))
    for (let x = 2; x < w - 2; x++) {
      const zig = (x % 4 < 2) ? 0 : (h > 4 ? -1 : 0)
      rect(g, x % 2 === 0 ? SYN.gold : SYN.cyan, x, Math.max(1, my + zig), 1, 1)
    }
    rect(g, '#ffffff', 1, my, 1, 1)
    rect(g, '#ffffff', w - 2, my, 1, 1)
  } else if (kind === 'prism') {
    // Refracting Prism gem: lavender-pink iridescent crystal with cyan & white cross.
    rect(g, '#c84bff', 1, 1, w - 2, h - 2)
    rect(g, '#ff9ef0', 1, 1, w - 2, 1)
    rect(g, SYN.cyan, 1, h - 2, w - 2, 1)
    const mx = Math.floor(w / 2)
    const my = Math.floor(h / 2)
    rect(g, '#ffffff', mx, my, 1, 1)
    if (w >= 8) {
      rect(g, '#dffdff', mx - 1, Math.max(1, my - 1), 1, 1)
      rect(g, '#dffdff', mx + 1, Math.min(h - 2, my + 1), 1, 1)
      rect(g, '#ffe0ff', mx + 1, Math.max(1, my - 1), 1, 1)
      rect(g, '#ffe0ff', mx - 1, Math.min(h - 2, my + 1), 1, 1)
    }
  } else if (kind === 'vault') {
    // Gleaming Gold Vault brick: bullion border + diamond core + crack on damage.
    rect(g, SYN.gold, 1, 1, w - 2, h - 2)
    rect(g, '#fff1b0', 1, 1, w - 2, 1)
    rect(g, '#fff1b0', 1, 1, 1, h - 2)
    rect(g, '#a86c14', 1, h - 2, w - 2, 1)
    rect(g, '#a86c14', w - 2, 1, 1, h - 2)
    if (w >= 6 && h >= 5) {
      rect(g, '#d89a20', 2, 2, w - 4, h - 4)
      const mx = Math.floor(w / 2)
      const my = Math.floor(h / 2)
      rect(g, '#ffffff', mx, my, 1, 1)
      rect(g, '#fff1b0', mx - 1, my, 1, 1)
      rect(g, '#fff1b0', mx + 1, my, 1, 1)
    }
    if (dmg > 0) {
      let x = Math.round(w * 0.45)
      for (let y = 1; y < h - 1; y++) {
        rect(g, SYN.ink, x, y)
        if (y % 2 === 0) x += 1
      }
    }
  }

  brickCache.set(key, c)
  if (brickCache.size > 500) brickCache.clear()
  return c
}

// ---------------------------------------------------------------- paddle, orb, capsule, bolt

export interface PaddleVisualOpts {
  flash?: boolean
  laser?: boolean
  heavy?: boolean
  catch?: boolean
  jolt?: boolean
  fever?: boolean
}

const paddleCache = new Map<string, HTMLCanvasElement>()

/** The shield bar, w×h logical: outline, cyber body, turrets, magnet rails, fever trim. */
export function paddleCanvas(w: number, h: number, opts: boolean | PaddleVisualOpts = false): HTMLCanvasElement {
  const o: PaddleVisualOpts = typeof opts === 'boolean' ? { flash: opts } : opts
  w = Math.max(6, w)
  h = Math.max(3, h)
  const key = `${w}x${h}:${o.flash ? 1 : 0}:${o.laser ? 1 : 0}:${o.heavy ? 1 : 0}:${o.catch ? 1 : 0}:${o.jolt ? 1 : 0}:${o.fever ? 1 : 0}`
  let c = paddleCache.get(key)
  if (c) return c
  const extraTop = o.laser ? 2 : 0
  c = makeCanvas(w, h + 1 + extraTop)
  const g = c.getContext('2d')!
  const y0 = extraTop

  const body = o.flash ? '#dffdff' : o.jolt ? '#ff3b5c' : o.fever ? '#ffd23f' : SYN.cyan
  const shade = o.jolt ? '#9e1638' : o.fever ? '#c46a1c' : '#1a9fc4'
  const topHi = o.catch ? '#5fd6b8' : '#fff4ff'

  rect(g, SYN.ink, 1, y0, w - 2, h)
  rect(g, SYN.ink, 0, y0 + 1, w, h - 2)
  rect(g, body, 1, y0 + 1, w - 2, h - 2)
  rect(g, shade, 1, y0 + h - 2, w - 2, 1)
  rect(g, topHi, 2, y0 + 1, w - 4, 1)
  rect(g, shade, 1, y0 + 2, 1, Math.max(0, h - 4))
  rect(g, shade, w - 2, y0 + 2, 1, Math.max(0, h - 4))

  // Center core gem.
  const m = Math.floor(w / 2)
  rect(g, o.fever ? SYN.neon : SYN.gold, m - 1, y0 + Math.max(1, Math.floor(h / 2) - 1), 3, Math.min(2, h - 2))
  rect(g, '#fff1b0', m - 1, y0 + Math.max(1, Math.floor(h / 2) - 1), 1, 1)

  // Mag-Catch glowing side coils.
  if (o.catch) {
    rect(g, '#dffdff', 2, y0 + 1, 2, 1)
    rect(g, '#dffdff', w - 4, y0 + 1, 2, 1)
  }

  // Laser turret barrels mounted on paddle shoulders (plus center railgun for Twin Beam).
  if (o.laser) {
    const lx = Math.max(2, Math.round(w * 0.15))
    const rx = Math.min(w - 3, w - 1 - lx)
    const tipColor = o.heavy ? '#ff2fa0' : SYN.gold
    rect(g, SYN.ink, lx - 1, 0, 3, 2)
    rect(g, tipColor, lx, 0, 1, 2)
    rect(g, SYN.ink, rx - 1, 0, 3, 2)
    rect(g, tipColor, rx, 0, 1, 2)
    if (o.heavy) {
      rect(g, SYN.ink, m - 1, 0, 3, 2)
      rect(g, '#ffffff', m, 0, 1, 2)
    }
  }

  // Drop shadow underneath.
  rect(g, 'rgba(5,3,12,0.5)', 2, y0 + h, w - 4, 1)

  paddleCache.set(key, c)
  if (paddleCache.size > 300) paddleCache.clear()
  return c
}

/** The orb: a lit ball with a white core (5×5, 7×7 on big pixels' behalf). */
export const ORB = [
  '.ccc.',
  'cwwcc',
  'cwccc',
  'ccccC',
  '.cCC.',
]
export const ORB_BIG = [
  '..ccc..',
  '.cwwcc.',
  'cwwcccc',
  'cwccccc',
  'cccccCC',
  '.ccccC.',
  '..cCC..',
]

export type OrbMode = 'normal' | 'spin' | 'plasma'

const ORB_PALETTES: Record<OrbMode, Record<string, string>> = {
  normal: { c: '#9ff9ff', C: SYN.cyan, w: '#ffffff' },
  spin: { c: '#ff8ae0', C: '#ff2fa0', w: '#fff4ff' },
  plasma: { c: '#ffd23f', C: '#ff5e3a', w: '#ffffff' },
}

export function orbCanvas(big: boolean, mode: OrbMode = 'normal'): HTMLCanvasElement {
  return sprite(big ? ORB_BIG : ORB, ORB_PALETTES[mode])
}

const capsuleCache = new Map<string, HTMLCanvasElement>()
/** A power-up capsule in its colour, with its letter in the 5×7 font. */
export function capsuleCanvas(label: string, color: string): HTMLCanvasElement {
  const key = `${label}:${color}`
  let c = capsuleCache.get(key)
  if (c) return c
  c = makeCanvas(13, 11)
  const g = c.getContext('2d')!
  rect(g, SYN.ink, 1, 0, 11, 11)
  rect(g, SYN.ink, 0, 1, 13, 9)
  rect(g, color, 1, 1, 11, 9)
  rect(g, mix(color, '#ffffff', 0.6), 2, 1, 9, 1)
  rect(g, mix(color, SYN.ink, 0.4), 1, 9, 11, 1)
  rect(g, mix(color, SYN.ink, 0.4), 11, 2, 1, 7)
  drawText(g, label, 4, 2, SYN.ink)
  capsuleCache.set(key, c)
  return c
}

let normalBolt: HTMLCanvasElement | null = null
let heavyBolt: HTMLCanvasElement | null = null

/** A pixel laser bolt (1×4 standard, 3×6 Twin-Beam heavy railgun lance). */
export function boltCanvas(heavy = false): HTMLCanvasElement {
  if (!heavy) {
    if (normalBolt) return normalBolt
    const c = makeCanvas(1, 4)
    const g = c.getContext('2d')!
    rect(g, SYN.gold, 0, 0, 1, 3)
    rect(g, '#ffffff', 0, 0, 1, 1)
    normalBolt = c
    return c
  }
  if (heavyBolt) return heavyBolt
  const c = makeCanvas(3, 6)
  const g = c.getContext('2d')!
  rect(g, SYN.neon, 0, 1, 3, 4)
  rect(g, SYN.gold, 1, 0, 1, 6)
  rect(g, '#ffffff', 1, 0, 1, 2)
  heavyBolt = c
  return c
}

/** A pixel ring (midpoint circle). */
export function ring(g: G, cx: number, cy: number, r: number, color: string) {
  cx = Math.round(cx)
  cy = Math.round(cy)
  r = Math.round(r)
  if (r <= 0) return
  g.fillStyle = color
  let x = r
  let y = 0
  let err = 1 - r
  while (x >= y) {
    g.fillRect(cx + x, cy + y, 1, 1); g.fillRect(cx - x, cy + y, 1, 1)
    g.fillRect(cx + x, cy - y, 1, 1); g.fillRect(cx - x, cy - y, 1, 1)
    g.fillRect(cx + y, cy + x, 1, 1); g.fillRect(cx - y, cy + x, 1, 1)
    g.fillRect(cx + y, cy - x, 1, 1); g.fillRect(cx - y, cy - x, 1, 1)
    y++
    if (err < 0) err += 2 * y + 1
    else { x--; err += 2 * (y - x) + 1 }
  }
}

/** Jagged horizontal electric bolt across a row for Volt brick zaps. */
export function drawLightning(g: G, x1: number, x2: number, y: number, seed: number) {
  const step = 3
  let py = Math.round(y)
  for (let x = Math.round(x1); x <= Math.round(x2); x += step) {
    const h = Math.sin(x * 0.73 + seed * 19.3)
    const ny = Math.round(y + h * 2.2)
    rect(g, SYN.cyan, x, Math.min(py, ny) - 1, step, Math.abs(ny - py) + 3)
    rect(g, '#ffffff', x, ny, step, 1)
    py = ny
  }
}

/** Dotted pixel trajectory sightline for Mag-Catch aiming. */
export function drawAimLine(g: G, x: number, y: number, angle: number, length: number, color: string) {
  const dx = Math.sin(angle)
  const dy = -Math.cos(angle)
  for (let d = 5; d < length; d += 4) {
    const px = Math.round(x + dx * d)
    const py = Math.round(y + dy * d)
    rect(g, d % 8 < 4 ? '#ffffff' : color, px, py, 1, 1)
  }
}

// ---------------------------------------------------------------- planet, portals, boss, hazards

const planetCache = new Map<number, HTMLCanvasElement>()

/**
 * A ringed planet of radius r logical pixels, banded magenta and violet, with
 * a gold ring. The front of the ring crosses the disc; the back hides behind it.
 */
export function planetCanvas(r: number): HTMLCanvasElement {
  r = Math.max(4, Math.round(r))
  let c = planetCache.get(r)
  if (c) return c
  const S = Math.round(r * 5)
  c = makeCanvas(S, S)
  const g = c.getContext('2d')!
  const cx = S / 2
  const cy = S / 2
  const ringA = r * 2.1
  const ringB = r * 0.42
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const inDisc = dx * dx + dy * dy <= r * r
      if (inDisc) {
        const band = Math.floor((dy + r) / Math.max(2, r * 0.22)) % 2 === 0
        const shade = dx < -r * 0.45 ? mix(band ? '#ff2fa0' : '#9a4ff0', '#ffffff', 0.25) : band ? '#ff2fa0' : '#9a4ff0'
        const dark = dx > r * 0.5 ? mix(shade, SYN.ink, 0.35) : shade
        g.fillStyle = dark
        g.fillRect(x, y, 1, 1)
        continue
      }
      const e = (dx * dx) / (ringA * ringA) + (dy * dy) / (ringB * ringB)
      if (e > 0.9 && e < 1.1) {
        g.fillStyle = dy > 0 ? SYN.gold : '#b8861c'
        g.fillRect(x, y, 1, 1)
      }
    }
  }
  planetCache.set(r, c)
  return c
}

const portalCache = new Map<string, HTMLCanvasElement>()

/** A swirling warp portal disc with dark singularity core and bright neon rim. */
export function portalCanvas(r: number, color: string): HTMLCanvasElement {
  r = Math.max(4, Math.round(r))
  const key = `${r}:${color}`
  let c = portalCache.get(key)
  if (c) return c
  const S = r * 2 + 4
  c = makeCanvas(S, S)
  const g = c.getContext('2d')!
  const cx = S / 2
  const cy = S / 2
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d > r + 0.5) continue
      if (d > r - 1.2) rect(g, '#ffffff', x, y)
      else if (d > r - 2.6) rect(g, color, x, y)
      else if (d > r * 0.48) rect(g, mix(color, SYN.ink, 0.55), x, y)
      else rect(g, SYN.ink, x, y)
    }
  }
  portalCache.set(key, c)
  return c
}

const bossCache = new Map<string, HTMLCanvasElement>()

/**
 * THE SOLAR MONOLITH — articulated pixel boss chassis with glowing phase core
 * and destructible left/right wing shields.
 */
export function bossCanvas(
  w: number,
  h: number,
  phase: 1 | 2 | 3,
  shieldL: number,
  shieldR: number,
  telegraph: boolean,
  flash: boolean,
): HTMLCanvasElement {
  w = Math.max(24, Math.round(w))
  h = Math.max(9, Math.round(h))
  const key = `${w}x${h}:${phase}:${shieldL}:${shieldR}:${telegraph ? 1 : 0}:${flash ? 1 : 0}`
  let c = bossCache.get(key)
  if (c) return c
  c = makeCanvas(w, h)
  const g = c.getContext('2d')!

  const wingW = Math.max(5, Math.round(w * 0.24))
  const hull = flash ? '#fff4ff' : '#2c1e4a'
  const hullHi = flash ? '#ffffff' : '#6a52a0'
  const hullLo = flash ? '#cfc6ff' : '#160d28'
  const trim = phase === 3 ? '#ff3b5c' : phase === 2 ? '#ff8a3d' : SYN.neon

  // Outer silhouette with chamfered top & bottom corners.
  rect(g, SYN.ink, 2, 0, w - 4, h)
  rect(g, SYN.ink, 0, 2, w, h - 4)
  rect(g, hull, 2, 1, w - 4, h - 2)
  rect(g, hull, 1, 2, w - 2, h - 4)
  rect(g, hullHi, 3, 1, w - 6, 1)
  rect(g, hullLo, 2, h - 2, w - 4, 1)
  rect(g, trim, 3, h - 3, w - 6, 1)

  // Left & right armored wing plates (cyan when 2 HP, gold/cracked at 1 HP, dark when broken).
  const drawWing = (x0: number, hp: number) => {
    if (hp <= 0) {
      rect(g, '#160d28', x0 + 1, 2, wingW - 2, h - 4)
      return
    }
    const col = flash ? '#ffffff' : hp >= 2 ? SYN.cyan : SYN.gold
    const hi = mix(col, '#ffffff', 0.45)
    rect(g, col, x0 + 1, 2, wingW - 2, h - 4)
    rect(g, hi, x0 + 1, 2, wingW - 2, 1)
    if (hp === 1) {
      rect(g, SYN.ink, x0 + Math.floor(wingW / 2), 3, 1, h - 6)
    }
  }
  drawWing(1, shieldL)
  drawWing(w - wingW - 1, shieldR)

  // Central Solar Core eye.
  const cw = Math.max(6, Math.round(w * 0.28))
  const ch = Math.max(4, h - 4)
  const cx = Math.floor((w - cw) / 2)
  const cy = Math.floor((h - ch) / 2)
  rect(g, SYN.ink, cx - 1, cy - 1, cw + 2, ch + 2)
  const coreOuter = telegraph ? '#ffffff' : phase === 3 ? '#ff3b5c' : phase === 2 ? '#ff8a3d' : SYN.gold
  const coreInner = telegraph ? SYN.gold : '#ffffff'
  rect(g, coreOuter, cx, cy, cw, ch)
  rect(g, coreInner, cx + Math.floor(cw * 0.25), cy + 1, Math.max(2, Math.floor(cw * 0.5)), Math.max(2, ch - 2))

  bossCache.set(key, c)
  if (bossCache.size > 160) bossCache.clear()
  return c
}

const HAZARD_MAP = [
  '..rRr..',
  '.rryrr.',
  'rrywyrr',
  'RywwwyR',
  'rrywyrr',
  '.rryrr.',
  '..rRr..',
]

export function hazardCanvas(deflected: boolean): HTMLCanvasElement {
  return sprite(
    HAZARD_MAP,
    deflected
      ? { r: '#2ff3ff', R: '#1a9fc4', y: '#dffdff', w: '#ffffff' }
      : { r: '#ff3b5c', R: '#9e1638', y: '#ffd23f', w: '#ffffff' },
  )
}

// ---------------------------------------------------------------- the odyssey: sky, sun, grid

export interface Odyssey {
  /** Switch to sector palette `sectorIndex` (0..4); repaints static background on change. */
  setSector(sectorIndex: number): void
  /** Repaint the static parts for a logical size. The horizon is a logical row. */
  layout(w: number, h: number, horizon: number): void
  /** The sky, the sun, the grid and the neon walls, lit. `time` in seconds. */
  drawBack(g: G, stage: PixelStage, time: number, reduced: boolean, fever?: boolean, flare?: number): void
}

export function createOdyssey(): Odyssey {
  let back: HTMLCanvasElement | null = null
  let W = 0
  let H = 0
  let hz = 0
  let sectorIdx = 0

  function repaint() {
    if (W <= 0 || H <= 0) return
    const theme = SECTOR_THEMES[sectorIdx % SECTOR_THEMES.length]!
    back = makeCanvas(W, H)
    const g = back.getContext('2d')!
    rect(g, SYN.void, 0, 0, W, H)
    ditherGradient(g, 0, 0, W, hz, theme.sky)
    rect(g, theme.floor, 0, hz, W, H - hz)
    const sunR = Math.min(W * 0.2, 64)
    paintSun(g, W / 2, hz, sunR, theme.sunBand)
    // On Solar Monolith boss sector, paint a dramatic dark eclipse core with golden corona!
    if (theme.eclipse) {
      const er = Math.max(4, Math.round(sunR * 0.68))
      for (let y = -er; y <= er; y++) {
        const half = Math.floor(Math.sqrt(er * er - y * y))
        rect(g, '#0c0210', Math.round(W / 2 - half), hz + y, half * 2 + 1, 1)
      }
      ring(g, W / 2, hz, er + 1, SYN.gold)
    }
    // Perspective grid: receding lines from the vanishing point.
    for (let i = -8; i <= 8; i++) {
      const bottomX = W / 2 + i * (W / 8)
      for (let y = hz; y < H; y++) {
        const t = (y - hz) / Math.max(1, H - hz)
        const x = Math.round(W / 2 + (bottomX - W / 2) * t)
        rect(g, theme.gridFar, x, y)
      }
    }
    // Neon walls at both edges.
    rect(g, theme.wall, 0, 0, 1, H)
    rect(g, theme.wall, W - 1, 0, 1, H)
  }

  function setSector(sectorIndex: number) {
    const next = ((sectorIndex % SECTOR_THEMES.length) + SECTOR_THEMES.length) % SECTOR_THEMES.length
    if (next === sectorIdx && back) return
    sectorIdx = next
    repaint()
  }

  function layout(w: number, h: number, horizon: number) {
    W = w
    H = h
    hz = Math.round(horizon)
    repaint()
  }

  function drawBack(g: G, stage: PixelStage, time: number, reduced: boolean, fever = false, flare = 0) {
    const theme = SECTOR_THEMES[sectorIdx % SECTOR_THEMES.length]!
    if (back) g.drawImage(back, 0, 0)
    drawStars(g, W, hz, time * (fever ? 2.2 : 1), 1, 11 + sectorIdx * 7)
    // The sun and the horizon glow brighten on hits and during Odyssey Fever.
    const boost = Math.min(0.45, flare * 0.25 + (fever ? 0.25 : 0))
    stage.light(W / 2, hz, W * 0.38, fever ? SYN.gold : theme.sunGlow, 0.4 + boost)
    stage.light(W / 2, H, W * 0.62, fever ? SYN.neon : theme.floorGlow, 0.3 + boost * 0.7)
    // Horizontal grid lines scroll towards the viewer, accelerating in Fever!
    const speed = fever ? 1.35 : 0.7
    const phase = reduced ? 0 : (time * speed) % 1
    const gridCol = fever ? SYN.gold : theme.grid
    for (let k = 0; k < 12; k++) {
      const f = (k + phase) / 12
      const y = Math.round(hz + (H - hz) * f * f)
      if (y <= hz || y >= H) continue
      rect(g, gridCol, 0, y, W, 1)
      stage.emit(0, y, W, 1)
    }
  }

  return { setSector, layout, drawBack }
}
