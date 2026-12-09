/**
 * The years of a film's reels (`MapDef.era`): the colours a side map's world wears. A year dresses the world only,
 * its tiles, backdrop, props and ordinary foes; the hero, the hearts, the HUD, the deck, a card's words, every pink
 * warning and every gold marker keep their own colours, and no year uses pink, gold or the hero's cyan.
 *
 * 1958 is five greys from near black to bone; 1986 slate blue, olive and bone; 2086 violet and acid green under a
 * white-lilac light (a violet far from the pink of danger); `screen` is the blank screen with the projector off, dark
 * slate and pale-grey pencil, so that pink and gold read on it. A map without a year wears its own look.
 *
 * Backdrops adapt cleanly to the visible camera window (both zoomed-in widescreen desktop and tall portrait phone)
 * and render at full 2× hi-res detail on the side-view buffer.
 */
import type { Era, MapDef, Rect } from '../types'
import { TILE } from '../types'
import { drawText, textWidth } from '../../base/pixel/font'
import { hash2 } from './tiles'
import { makeCanvas } from './sheet'
import { backdropImage, drawBackdropImage } from './backdropPack'
import type { Ink, SideKit } from './side'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement
const T = TILE

/** 1958's five steps. */
export const GREY = ['#0e0e10', '#232327', '#47474c', '#8b8987', '#dcd5c2'] as const
const [BLACK, DARK, MID, LIGHT, BONE] = GREY

interface Year {
  ink: Ink
  /** The side view's light over the picture, and the colour of the hero's own lamp: neither tints the year. */
  ambient: string
  lamp: string
  /** A card's plate (the year's darkest tone), its double rule, its title and its lines. */
  card: { plate: string; rule: string; title: string; text: string }
  /** The year's own sky behind the map `id`; absent: the side view's. */
  backdrop?: (k: SideKit, z: Rect, id: string) => void
  /** Its ordinary foes are dressed in these five tones, dark to light: against this year's stone their own do not read. */
  foes?: readonly [string, string, string, string, string]
}

const YEARS: Partial<Record<Era, Year>> = {
  1958: {
    ink: { sky: BLACK, sky2: '#17171a', far: DARK, face: MID, shade: DARK, mortar: '#343438', top: LIGHT, lip: BONE, wood: '#6c6a68', woodL: '#b9b4a6', coil: LIGHT },
    ambient: '#dcdcdc',
    lamp: '#909090',
    card: { plate: BLACK, rule: LIGHT, title: BONE, text: BONE },
    backdrop: town,
    foes: [BLACK, '#6c6a68', LIGHT, '#b9b4a6', BONE],
  },
  1986: {
    ink: { sky: '#141b2c', sky2: '#1a2236', far: '#263149', face: '#48587a', shade: '#2f3b57', mortar: '#3d4b6a', top: '#8a8a52', lip: '#e4dabc', wood: '#6a6a3e', woodL: '#c6bf96', coil: '#9a9ea8' },
    ambient: '#dcdcdc',
    lamp: '#909090',
    card: { plate: '#141b2c', rule: '#8a8a52', title: '#e4dabc', text: '#e4dabc' },
    backdrop: (k, z, id) => (id === 'chase1986' ? road : store)(k, z),
  },
  2086: {
    ink: { sky: '#120a22', sky2: '#190f2e', far: '#291b4a', face: '#473274', shade: '#2d1f4e', mortar: '#3b2a62', top: '#5c8c28', lip: '#b6f23c', wood: '#4c6a22', woodL: '#c4ea66', coil: '#a58cff' },
    ambient: '#dcdcdc',
    lamp: '#909090',
    card: { plate: '#120a22', rule: '#a58cff', title: '#e8e0ff', text: '#e8e0ff' },
    backdrop: overgrown,
    // Violet foes on violet stone read poorly: acid green here.
    foes: ['#0b0616', '#3d5a1c', '#6c9a2a', '#a6d83c', '#e8e0ff'],
  },
  screen: {
    ink: { sky: '#222730', sky2: '#282e38', far: '#343c48', face: '#4a525f', shade: '#323944', mortar: '#3f4753', top: '#8d949e', lip: '#d2d6dc', wood: '#68707b', woodL: '#cdd1d6', coil: '#cdd1d6' },
    ambient: '#dcdcdc',
    lamp: '#909090',
    card: { plate: '#222730', rule: '#8d949e', title: '#e8eaec', text: '#cdd1d6' },
    backdrop: blank,
  },
}

const year = (era: Era | 'stage' | undefined) => (era && era !== 'stage' ? YEARS[era] : undefined)

export const eraInk = (def: Pick<MapDef, 'era'>): Ink | null => year(def.era)?.ink ?? null
export const eraLight = (def: Pick<MapDef, 'era'>) => year(def.era) ?? null
export const eraBackdrop = (def: Pick<MapDef, 'era'>) => year(def.era)?.backdrop ?? null
export const eraFoes = (def: Pick<MapDef, 'era'>) => year(def.era)?.foes ?? null

/** A stage's card (Act Three): the fog's own dusk, with no pink and no gold. */
const STAGE_CARD = { plate: '#101c26', rule: '#7fa0a8', title: '#f4f0fa', text: '#c4d4dc' }
/** A card's plate and letters, by its year or the stage's; the booth's own for a year not dressed here. */
export const eraCard = (era: Era | 'stage') => era === 'stage' ? STAGE_CARD : year(era)?.card ?? { plate: '#0b0616', rule: '#9690c4', title: '#fff4ff', text: '#cfc6ff' }

// ---------------------------------------------------------------------------
// The film's look, over the set and under everything else
// ---------------------------------------------------------------------------

/**
 * Subtle cinema and VHS atmosphere laid over the set and under actors/signals:
 * - 1958: smooth cinema vignette around the visible room frame, delicate silver-halide dust motes and occasional
 *   hairline vertical film scratch (at 0.5-logical-px hi-res precision).
 * - 1986: warm subtle CRT scanline sheen and a gentle, delicate translucent VHS shimmer band that never tears or
 *   corrupts ledges or doorways.
 * Reduced motion keeps only the still vignette.
 */
export function eraFilm(k: SideKit, def: Pick<MapDef, 'era'>, z: Rect) {
  const { g, cx, cy, vw, vh, time, reduced } = k
  if (def.era !== '1958' && def.era !== '1986') return
  const x = Math.max(0, z.x * T - cx)
  const y = Math.max(0, z.y * T - cy)
  const w = Math.min(vw, (z.x + z.w) * T - cx) - x
  const h = Math.min(vh, (z.y + z.h) * T - cy) - y
  if (w <= 0 || h <= 0) return

  if (def.era === '1986') {
    // Subtle phosphor edge vignette.
    const grad = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.38, x + w / 2, y + h / 2, Math.max(w, h) * 0.72)
    grad.addColorStop(0, 'rgba(20,27,44,0)')
    grad.addColorStop(1, 'rgba(10,14,26,0.28)')
    g.fillStyle = grad
    g.fillRect(x, y, w, h)
    if (reduced) return
    // Delicate translucent VHS head-switch shimmer rolling softly down every ~9 seconds (never tearing tiles).
    const at = ((time * 28) % (h + 150)) - 12
    if (at >= 0 && at + 4 <= h) {
      g.globalAlpha = 0.09
      r(g, '#e4dabc', x, y + at, w, 1.5)
      g.globalAlpha = 0.05
      r(g, '#8fa6cc', x, y + at + 1.5, w, 2)
      const beat = Math.floor(time * 14)
      g.globalAlpha = 0.22
      for (let i = 0; i < 4; i++) {
        r(g, '#e4dabc', x + hash2(i, beat, 71) * (w - 16), y + at + (i % 3) * 0.5, 4 + hash2(i, beat, 72) * 9, 0.5)
      }
      g.globalAlpha = 1
    }
    return
  }

  // 1958: smooth cinema frame vignette + delicate projector dust & hairline scratch.
  const grad = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.34, x + w / 2, y + h / 2, Math.max(w, h) * 0.74)
  grad.addColorStop(0, 'rgba(0,0,0,0)')
  grad.addColorStop(0.75, 'rgba(0,0,0,0.16)')
  grad.addColorStop(1, 'rgba(0,0,0,0.48)')
  g.fillStyle = grad
  g.fillRect(x, y, w, h)
  if (reduced) return
  const beat = Math.floor(time * 12)
  g.globalAlpha = 0.28
  for (let i = 0; i < 28; i++) {
    const sz = i % 9 === 0 ? 1 : 0.5
    r(g, i % 3 ? BONE : BLACK, x + hash2(i, beat, 73) * (w - 1), y + hash2(i, beat, 74) * (h - 1), sz, sz)
  }
  // Occasional fine vertical hair scratch (0.5 logical px = 1 hi-res px).
  if (hash2(beat, 1, 75) > 0.84) {
    g.globalAlpha = 0.16
    r(g, BONE, x + hash2(beat, 2, 76) * (w - 1), y, 0.5, h)
  }
  g.globalAlpha = 1
}

// ---------------------------------------------------------------------------
// A foe in the year's tones
// ---------------------------------------------------------------------------

const toned = new WeakMap<readonly string[], WeakMap<Canvas, Canvas>>()

/** The sprite in five tones: its outline stays near black, everything else is lifted clear of the set's. */
export function toneSprite(src: Canvas, tones: readonly string[]): Canvas {
  let made = toned.get(tones)
  if (!made) toned.set(tones, made = new WeakMap())
  let c = made.get(src)
  if (c) return c
  c = makeCanvas(src.width, src.height)
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0)
  const img = g.getImageData(0, 0, c.width, c.height)
  const d = img.data
  const steps = tones.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const lum = (0.3 * d[i]! + 0.59 * d[i + 1]! + 0.11 * d[i + 2]!) / 255
    const s = steps[lum < 0.12 ? 0 : lum < 0.3 ? 1 : lum < 0.48 ? 2 : lum < 0.68 ? 3 : 4]!
    d[i] = s[0]!
    d[i + 1] = s[1]!
    d[i + 2] = s[2]!
  }
  g.putImageData(img, 0, 0)
  made.set(src, c)
  return c
}

// ---------------------------------------------------------------------------
// 1958: noir cinema town at night
// ---------------------------------------------------------------------------

const r = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

function town(k: SideKit, z: Rect) {
  const { g, cx, cy, vw, vh, time, reduced } = k
  const x = z.x * T - cx
  const y = z.y * T - cy
  const w = z.w * T
  const h = z.h * T
  const ground = y + h - 3 * T
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  const img = backdropImage('era1958')
  if (img) {
    drawBackdropImage(g, img, x, y, w, h, cx, cy, vw, vh, z, { color: BLACK, alpha: 0.12 })
    // Gentle warm drifting street dust motes in the lamp glow.
    const visTop = Math.max(y, 0)
    const visH = Math.max(32, ground - visTop)
    g.globalAlpha = 0.24
    for (let i = 0; i < 16; i++) {
      const t = reduced ? 0 : time
      const px = x + ((hash2(i, z.x, 68) * w + t * (2 + (i % 3))) % w)
      const py = visTop + ((hash2(i, z.x, 69) * visH + Math.sin(t + i) * 3 + visH) % visH)
      r(g, i % 3 ? BONE : LIGHT, px, py, 0.5, 0.5)
    }
    g.globalAlpha = 1
    g.restore()
    return
  }
  // Procedural fallback when offline/SSR.
  const visTop = Math.max(y, 0)
  const visH = Math.max(60, ground - visTop)
  const grad = g.createLinearGradient(0, visTop, 0, ground)
  grad.addColorStop(0, BLACK)
  grad.addColorStop(0.65, '#19191d')
  grad.addColorStop(1, '#26262c')
  g.fillStyle = grad
  g.fillRect(x, y, w, h)
  for (let i = 0; i < 60; i++) r(g, i % 4 ? MID : LIGHT, x + hash2(i, z.x, 61) * w, visTop + hash2(i, z.x, 62) * (visH * 0.7), 0.5, 0.5)
  const dx = Math.round((cx - (z.x * T + (w - vw) / 2)) / 2)
  // Full moon in upper sky.
  const mx = x + (z.x % 32 ? 52 : 188)
  const my = visTop + Math.min(46, visH * 0.28)
  g.fillStyle = 'rgba(220,213,194,0.12)'
  g.beginPath(); g.arc(mx, my, 18, 0, Math.PI * 2); g.fill()
  g.fillStyle = BONE
  g.beginPath(); g.arc(mx, my, 10, 0, Math.PI * 2); g.fill()
  // Town silhouettes.
  for (let i = -1; i < w / 44 + 2; i++) {
    const wide = 28 + Math.floor(hash2(i, z.x, 63) * 14)
    const tall = 22 + Math.floor(hash2(i, z.x, 64) * 34)
    const bx = x + dx + i * 44
    const by = ground - tall
    r(g, DARK, bx + 2, by, wide - 4, tall + 40)
    r(g, MID, bx + 1, by, wide - 2, 1.5)
    if (hash2(i, z.x, 65) > 0.45) {
      r(g, LIGHT, bx + 8, by + 6, 5, 7)
      r(g, DARK, bx + 10, by + 6, 1, 7)
    }
  }
  g.restore()
}

// ---------------------------------------------------------------------------
// 1986: Video Store & The Midnight Highway (high-res 2× parallax!)
// ---------------------------------------------------------------------------

/** The room's box on the picture, clipped to: `paint` gets its corner and size, and how far the camera has slid it. */
function boxed(k: SideKit, z: Rect, paint: (g: G, x: number, y: number, w: number, h: number, dx: number, dy: number) => void) {
  const { g, cx, cy, vw, vh } = k
  const x = Math.round(z.x * T) - cx
  const y = z.y * T - cy
  const w = z.w * T
  const h = z.h * T
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  paint(g, x, y, w, h, Math.round((cx - (z.x * T + (w - vw) / 2)) / 2), Math.round((cy - (z.y * T + (h - vh) / 2)) / 2))
  g.restore()
}

const SLATE = ['#111828', '#1a2338', '#25314d', '#344468'] as const
const OLIVE = ['#3c3d2a', '#58593a', '#8a8a52'] as const
const IVORY = '#e4dabc'

function store(k: SideKit, z: Rect) {
  boxed(k, z, (g, x, y, w, h, dx) => {
    const img = backdropImage('era1986')
    if (img) {
      drawBackdropImage(g, img, x, y, w, h, k.cx, k.cy, k.vw, k.vh, z, { color: SLATE[0], alpha: 0.14 })
      return
    }
    const floor = y + h - 3 * T
    const visTop = Math.max(y, 0)
    r(g, SLATE[0], x, y, w, h)
    // Ceiling tiles and glowing fluorescent strip fixtures.
    for (let i = 0; i < w; i += 24) r(g, SLATE[1], x + i, visTop, 0.5, 16)
    r(g, SLATE[2], x, visTop + 16, w, 2)
    for (const at of [30, 162]) {
      r(g, IVORY, x + at, visTop + 20, 64, 2.5)
      const cone = g.createLinearGradient(0, visTop + 22, 0, visTop + 70)
      cone.addColorStop(0, 'rgba(228,218,188,0.14)')
      cone.addColorStop(1, 'rgba(228,218,188,0)')
      g.fillStyle = cone
      g.fillRect(x + at - 14, visTop + 22, 92, 48)
    }
    // Tape bays along the back wall.
    for (let bay = -1; bay < 5; bay++) {
      const bx = x + bay * 66 + (dx >> 1)
      const top = floor - 96
      r(g, SLATE[1], bx, top, 58, 112)
      r(g, SLATE[3], bx, top, 58, 2)
      for (let row = 0; row < 5; row++) {
        const sy = top + 6 + row * 20
        for (let t = 0; t < 17; t++) {
          const n = hash2(bay * 31 + t, row, 71)
          if (n > 0.86) continue
          const tall = 11 + Math.floor(n * 4)
          r(g, [SLATE[3], OLIVE[0], OLIVE[1], SLATE[2]][Math.floor(hash2(t, bay + row * 7, 72) * 4)]!, bx + 3 + t * 3, sy + 14 - tall, 2, tall)
        }
        r(g, SLATE[3], bx + 1, sy + 14, 56, 1.5)
      }
    }
  })
}

/**
 * 1986 Midnight Highway (`chase1986`): rich multi-depth hi-res parallax anchored cleanly to the visible camera window
 * and road floor so moon, stars, clouds, rim-lit desert mesas, distant town glow, floodlit billboards, steel highway
 * guardrail and catenary utility poles fill the frame with genuine 16-bit depth at any zoom level.
 */
function road(k: SideKit, z: Rect) {
  const { time, reduced } = k
  boxed(k, z, (g, x, y, w, h) => {
    const floor = y + h - 3 * T
    const visTop = Math.max(y, 0)
    const skyH = Math.max(72, floor - visTop)
    const left = z.x * T

    /** Where a thing `far` times as fast as the world, `every` logical px apart, stands across the screen. */
    const slide = (far: number, every: number, each: (px: number, i: number) => void) => {
      const off = left * far
      for (let i = Math.floor(off / every) - 1; i * every - off < w + every; i++) each(x + (i * every - off), i)
    }

    // 1. Multi-stop midnight desert twilight gradient sky.
    const grad = g.createLinearGradient(0, visTop, 0, floor)
    grad.addColorStop(0, '#0a0f1d')
    grad.addColorStop(0.45, '#131c31')
    grad.addColorStop(0.8, '#1e2b45')
    grad.addColorStop(1, '#2b3a58')
    g.fillStyle = grad
    g.fillRect(x, y, w, h)

    // 2. Layered twinkling starfield (0.5 logical px = crisp 1 hi-res px).
    for (let i = 0; i < 85; i++) {
      const tw = reduced ? 1 : 0.55 + 0.45 * Math.sin(time * (1.8 + (i % 4)) + i * 2.1)
      const sx = x + ((hash2(i, 3, 81) * w - left * 0.015) % w + w) % w
      const sy = visTop + 4 + hash2(i, 3, 82) * (skyH * 0.65)
      g.globalAlpha = (i % 5 === 0 ? 0.9 : 0.48) * tw
      const sz = i % 13 === 0 ? 1 : 0.5
      r(g, i % 5 ? '#9ab0d4' : IVORY, sx, sy, sz, sz)
    }
    g.globalAlpha = 1

    // 3. Luminous cratered full moon with soft atmospheric halo.
    const mx = x + w * 0.78
    const my = visTop + Math.min(34, skyH * 0.24)
    const halo = g.createRadialGradient(mx, my, 6, mx, my, 30)
    halo.addColorStop(0, 'rgba(228,218,188,0.28)')
    halo.addColorStop(0.5, 'rgba(130,154,196,0.10)')
    halo.addColorStop(1, 'rgba(20,27,44,0)')
    g.fillStyle = halo
    g.fillRect(mx - 30, my - 30, 60, 60)
    g.fillStyle = IVORY
    g.beginPath(); g.arc(mx, my, 11.5, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#c4baa0'
    g.beginPath(); g.arc(mx - 3.5, my - 2.5, 3, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.arc(mx + 4, my + 3, 2, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#d4cbb0'
    g.beginPath(); g.arc(mx + 2, my - 5, 1.5, 0, Math.PI * 2); g.fill()

    // 4. Slow twilight stratus clouds.
    slide(0.05, 140, (px, i) => {
      const cy2 = visTop + Math.min(skyH * 0.45, 22 + hash2(i, 1, 83) * (skyH * 0.34))
      r(g, '#1f2b46', px, cy2, 68, 2.5)
      r(g, '#293859', px + 14, cy2 - 2, 36, 2)
      r(g, '#192338', px + 24, cy2 + 2.5, 58, 1.5)
    })

    // 5. Far desert mesas & buttes with cool moonlit rim highlights.
    slide(0.14, 108, (px, i) => {
      const tall = Math.min(skyH * 0.56, 30 + hash2(i, 2, 84) * 34)
      const wide = 44 + hash2(i, 2, 85) * 38
      const topY = floor - tall
      g.fillStyle = '#1b2640'
      g.beginPath()
      g.moveTo(px - 14, floor)
      g.lineTo(px, topY)
      g.lineTo(px + wide, topY)
      g.lineTo(px + wide + 14, floor)
      g.closePath()
      g.fill()
      // Subtle stepped cliff strata & rim light.
      r(g, '#3b4e74', px, topY, wide, 1)
      r(g, '#243252', px + 4, topY + 6, wide - 8, 1)
      r(g, '#162036', px + wide * 0.6, topY + 1, wide * 0.4 + 2, tall - 1)
    })

    // 6. Distant highway town lights twinkling along the valley horizon.
    slide(0.24, 92, (px, i) => {
      if (hash2(i, 7, 89) < 0.35) return
      const ly = floor - 14
      for (let k2 = 0; k2 < 5; k2++) {
        const lx = px + k2 * 7 + hash2(i, k2, 90) * 4
        r(g, k2 % 2 ? '#e4dabc' : '#8fa6cc', lx, ly - (k2 % 2), 1, 1)
      }
    })

    // 7. Mid-parallax rolling scrubland hills.
    slide(0.32, 76, (px, i) => {
      const tall = 12 + hash2(i, 4, 86) * 18
      g.fillStyle = '#151e34'
      g.beginPath()
      g.moveTo(px - 24, floor)
      g.quadraticCurveTo(px + 20, floor - tall * 1.4, px + 64, floor)
      g.closePath()
      g.fill()
      r(g, '#23304f', px + 6, floor - tall * 0.68, 28, 0.5)
    })

    // 8. Floodlit 1986 highway billboards on twin steel truss legs.
    slide(0.58, 260, (px, i) => {
      const bx = Math.round(px + 64)
      const bw = 78
      const bh = 32
      const by = Math.round(floor - Math.min(skyH * 0.72, 76 + (i & 1) * 10))
      // Steel legs & diagonal cross-bracing.
      for (const leg of [10, bw - 13]) {
        r(g, '#0e1422', bx + leg, by + bh, 3, floor - by - bh)
        r(g, '#2f3d5c', bx + leg + 2, by + bh, 1, floor - by - bh)
      }
      // Outer metallic frame & olive signboard.
      r(g, '#0a0f1c', bx - 2.5, by - 2.5, bw + 5, bh + 5)
      r(g, '#4b5c82', bx - 1.5, by - 1.5, bw + 3, bh + 3)
      r(g, OLIVE[0], bx, by, bw, bh)
      r(g, '#4b4c33', bx + 1, by + 1, bw - 2, 1.5)
      // Overhead gooseneck floodlights casting soft cones onto the billboard.
      for (const lx of [18, bw - 18]) {
        r(g, '#4b5c82', bx + lx - 0.5, by - 6, 1, 5)
        r(g, IVORY, bx + lx - 2, by - 6.5, 4, 1.5)
        const lamp = g.createRadialGradient(bx + lx, by - 4, 1, bx + lx, by + 12, 26)
        lamp.addColorStop(0, 'rgba(228,218,188,0.22)')
        lamp.addColorStop(1, 'rgba(228,218,188,0)')
        g.fillStyle = lamp
        g.fillRect(bx, by, bw, bh)
      }
      const word = i & 1 ? 'DRIVE ON' : 'NEXT REEL'
      drawText(g, word, Math.round(bx + bw / 2 - textWidth(word) / 2), by + 8, IVORY)
      r(g, OLIVE[2], bx + 10, by + 20, bw - 20, 1.5)
      r(g, OLIVE[1], bx + 18, by + 25, bw - 36, 1)
    })

    // 9. Steel highway guardrail with posts and subtle reflectors behind the road.
    r(g, '#101624', x, floor - 10, w, 10)
    r(g, '#293652', x, floor - 9, w, 3.5)
    r(g, '#44557a', x, floor - 9, w, 1)
    r(g, '#182136', x, floor - 6.5, w, 1)
    slide(0.85, 22, px => {
      r(g, '#141c2e', px, floor - 10, 2, 10)
      r(g, '#39486b', px, floor - 10, 0.5, 10)
      r(g, IVORY, px + 0.5, floor - 8, 1, 1)
    })

    // 10. Foreground utility poles & sagging catenary power lines (1:1 world scroll!).
    slide(1, 112, px => {
      const top = visTop + Math.min(18, skyH * 0.14)
      r(g, '#090d18', px, top, 2.5, floor - top)
      r(g, '#354566', px + 2.5, top, 1, floor - top)
      for (const [at, half] of [[5, 13], [14, 9]] as const) {
        r(g, '#090d18', px - half + 1, top + at, half * 2 + 1, 1.5)
        r(g, '#354566', px - half + 1, top + at, half * 2 + 1, 0.5)
        r(g, IVORY, px - half + 1, top + at - 1.5, 1.5, 1.5)
        r(g, IVORY, px + half, top + at - 1.5, 1.5, 1.5)
      }
      // Smooth dual sagging catenary wires.
      g.strokeStyle = 'rgba(72, 92, 130, 0.85)'
      g.lineWidth = 0.75
      for (const [wy, sag] of [[top + 5, 10], [top + 14, 13]] as const) {
        g.beginPath()
        g.moveTo(px + 2, wy)
        g.quadraticCurveTo(px + 58, wy + sag, px + 114, wy)
        g.stroke()
      }
    })
  })
}

// ---------------------------------------------------------------------------
// 2086: the overgrown drive-in
// ---------------------------------------------------------------------------

const VIOLET = ['#120a22', '#190f2e', '#241842', '#33245c'] as const
const ACID = ['#27391a', '#3d5a1c', '#6c9a2a'] as const
const LILAC = '#d9d0ff'

function overgrown(k: SideKit, z: Rect) {
  const { time, reduced } = k
  boxed(k, z, (g, x, y, w, h, dx) => {
    const floor = y + h - 3 * T
    const visTop = Math.max(y, 0)
    const visH = Math.max(60, floor - visTop)
    const seed = z.x
    const img = backdropImage('era2086')
    if (img) {
      drawBackdropImage(g, img, x, y, w, h, k.cx, k.cy, k.vw, k.vh, z, { color: VIOLET[0], alpha: 0.22 })
      // Drifting bioluminescent spores with soft glow halos over the ruined drive-in.
      for (let i = 0; i < 22; i++) {
        const t = reduced ? 0 : time
        const px = x + ((hash2(i, seed, 98) * w + t * (2.6 + (i % 3))) % w)
        const py = floor - 6 - ((hash2(i, seed, 99) * visH + t * (3.2 + (i % 4))) % visH)
        const col = i % 3 === 0 ? '#b6f23c' : i % 3 === 1 ? LILAC : '#8f80c8'
        g.globalAlpha = 0.24
        r(g, col, px - 1, py - 1, 2.5, 2.5)
        g.globalAlpha = 0.85
        r(g, col, px, py, 0.5, 0.5)
      }
      g.globalAlpha = 1
      return
    }
    // Procedural fallback when offline/SSR.
    const grad = g.createLinearGradient(0, visTop, 0, floor)
    grad.addColorStop(0, VIOLET[0])
    grad.addColorStop(1, VIOLET[2])
    g.fillStyle = grad
    g.fillRect(x, y, w, h)
    for (let i = 0; i < 70; i++) r(g, i % 4 ? VIOLET[3] : LILAC, x + hash2(i, seed, 91) * w, visTop + hash2(i, seed, 92) * (visH * 0.7), 0.5, 0.5)
    // Torn drive-in skeleton.
    const sx = x + (seed % 32 ? 112 : 24) + (dx >> 1)
    const sy = floor - 86
    for (const leg of [6, 52, 96]) r(g, VIOLET[3], sx + leg, sy + 56, 4, 34)
    r(g, VIOLET[2], sx, sy, 106, 58)
    r(g, VIOLET[3], sx + 3, sy + 3, 100, 52)
    for (let i = 0; i < 18; i++) {
      const t = reduced ? 0 : time
      const px = x + ((hash2(i, seed, 98) * w + t * (3 + (i % 3))) % w)
      const py = floor - 8 - ((hash2(i, seed, 99) * visH + t * (4 + (i % 4))) % visH)
      r(g, i % 3 ? '#8f80c8' : LILAC, px, py, 0.5, 0.5)
    }
  })
}

// ---------------------------------------------------------------------------
// The blank screen (THE WEAVER)
// ---------------------------------------------------------------------------

/** A hand as a pencil would leave it: its outline, open, fingers up. */
const HAND = [
  '.......oo.........',
  '....oo.o.o.oo.....',
  '...o..oo.oo..o....',
  '...o..oo.oo..o....',
  '...o..oo.oo..o.oo.',
  '...o..oo.oo..oo..o',
  '.o.o..oo.oo..oo..o',
  'o.oo.........oo..o',
  'o..o..........o..o',
  '.o..o............o',
  '..o..o..........o.',
  '...o............o.',
  '....o..........o..',
  '.....o........o...',
  '......o......o....',
  '......o......o....',
]

export function pencilHand(g: G, c: string, x: number, y: number, size = 1, flip = false) {
  HAND.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'o') r(g, c, x + (flip ? row.length - 1 - i : i) * size, y + j * size, size, size) })
}

function blank(k: SideKit, z: Rect) {
  boxed(k, z, (g, x, y, w, h) => {
    const img = backdropImage('weaver')
    if (img) {
      drawBackdropImage(g, img, x, y, w, h, k.cx, k.cy, k.vw, k.vh, z, { color: '#141822', alpha: 0.2 })
      return
    }
    const floor = y + h - 3 * T
    const visTop = Math.max(y, 0)
    // Tactile dark slate projection cloth with subtle radial projector glow from above.
    const grad = g.createRadialGradient(x + w / 2, visTop + (floor - visTop) * 0.32, 12, x + w / 2, visTop + (floor - visTop) * 0.45, Math.max(w, floor - visTop) * 0.72)
    grad.addColorStop(0, '#2c333e')
    grad.addColorStop(0.55, '#242a34')
    grad.addColorStop(1, '#1a1f27')
    g.fillStyle = grad
    g.fillRect(x, y, w, h)

    // Subtle overhead projector beam cone from top center.
    const beam = g.createLinearGradient(0, visTop, 0, floor)
    beam.addColorStop(0, 'rgba(205,212,224,0.08)')
    beam.addColorStop(0.5, 'rgba(205,212,224,0.03)')
    beam.addColorStop(1, 'rgba(205,212,224,0)')
    g.fillStyle = beam
    g.beginPath()
    g.moveTo(x + w * 0.36, visTop)
    g.lineTo(x + w * 0.64, visTop)
    g.lineTo(x + w * 0.9, floor)
    g.lineTo(x + w * 0.1, floor)
    g.closePath()
    g.fill()

    // Fine woven canvas cloth grain & panel seams (0.5 logical px = 1 hi-res px).
    g.fillStyle = 'rgba(255,255,255,0.022)'
    for (let j = 4; j < h; j += 4) g.fillRect(x, y + j, w, 0.5)
    g.fillStyle = 'rgba(0,0,0,0.12)'
    for (let i = 64; i < w; i += 64) g.fillRect(x + i, y + 16, 0.5, h - 16)

    // Subtle dark theater proscenium curtain pleats framing the left & right edges inside the walls.
    for (const side of [0, 1] as const) {
      const cx0 = side === 0 ? x + T : x + w - T - 10
      for (let i = 0; i < 10; i += 2) {
        r(g, i % 4 === 0 ? '#181c24' : '#1e232d', cx0 + i, y, 2, h)
      }
    }

    // Cinema 35mm film-strip frame border & sprocket holes running neatly along the visible screen.
    const frameL = x + 24
    const frameR = x + w - 25
    const frameT = y + 20
    const frameB = floor - 4
    r(g, '#4f5866', frameL, frameT, frameR - frameL, 0.5)
    r(g, '#4f5866', frameL, frameT, 0.5, frameB - frameT)
    r(g, '#4f5866', frameR, frameT, 0.5, frameB - frameT)
    for (let j = 28; j < frameB - y; j += 14) {
      for (const at of [17.5, w - 21.5]) {
        r(g, '#161a22', x + at, y + j, 4, 6)
        r(g, '#3e4654', x + at + 0.5, y + j + 0.5, 3, 5)
      }
    }

    // Charcoal drafting studies of hands scattered thoughtfully across both upper and playable zones.
    const tries = [
      [42, 42, 2, 0], [156, 54, 1.5, 1], [102, 102, 1.5, 0],
      [40, 178, 1.5, 1], [174, 186, 2, 1], [96, 204, 1, 0],
      [194, 244, 1.5, 0], [44, 250, 1, 1], [118, 256, 1.5, 0],
    ] as const
    tries.forEach(([hx, hy, s, f], i) => {
      const col = i % 3 ? '#363e4b' : '#424b5a'
      pencilHand(g, col, x + hx, y + hy, s, !!f)
      // Fine drafting cross-out line on rejected sketches.
      if (i % 3 === 0) {
        g.strokeStyle = '#485263'
        g.lineWidth = 0.5
        g.beginPath()
        g.moveTo(x + hx - 3, y + hy + 16 * s)
        g.lineTo(x + hx + 18 * s, y + hy - 2)
        g.stroke()
      }
    })
  })
}
