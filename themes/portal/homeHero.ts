/**
 * Renders Neon Shrine's hero with the Paper Theatre multi-ply die-cut cardstock
 * border (`themes/zelda/render/paper/standees.ts`), reading the visitor's worn
 * look from localStorage so custom outfits match the Neon Coast world.
 */
import { PAL as BASE_PAL } from '~/themes/base/pixel/palette'
import { heroFrames, DRAWN_SHAPE, type HeroShape } from '~/themes/zelda/render/heroFrames'
import { heroPalette, parseHeroColors } from '~/themes/zelda/render/heroColors'
import { HERO_LOOK_KEY, lookPalette, wornLook } from '~/themes/zelda/render/heroLook'
import { HERO_COLORS_KEY } from '~/themes/miniworld/types'
import { FIGUR_HERO_KEY } from '~/themes/figur/types'

export type HeroDir = 'down' | 'up' | 'left' | 'right'

export interface HeroCutoutSprites {
  down: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]
  up: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]
  right: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]
  left: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]
  w: number
  h: number
}

const HERO_BASE_PAL: Record<string, string> = {
  ...BASE_PAL,
  E: '#fff4ff',
  M: '#ff2fa0',
}

/** Multi-ply cream rag + kraft ply + ink/deckle border (matches standees.ts). */
const PAD = 3
const CORE_HEX = '#f7f0db'
const OUT_HEX = '#ede1c9'
const KRAFT_HEX = '#cbb48c'
const INK_HEX = '#26182c'

/** Resolve the visitor's currently worn hero shape + palette from localStorage. */
export function resolveWornHero(): { shape: HeroShape; palette: Record<string, string> } {
  let shape: HeroShape = DRAWN_SHAPE
  let overrides: Record<string, string> = {}
  try {
    const figur = parseHeroColors(localStorage.getItem(FIGUR_HERO_KEY))
    const mini = parseHeroColors(localStorage.getItem(HERO_COLORS_KEY))
    const figColors = figur ?? mini
    const look = wornLook(localStorage.getItem(HERO_LOOK_KEY), figColors)
    if (look) {
      shape = { hair: look.hair, head: look.head, bottom: look.bottom }
      overrides = lookPalette(look)
    } else if (figColors) {
      overrides = heroPalette(figColors)
    }
  } catch {
    /* private mode or SSR: fall back to drawn hero */
  }
  return { shape, palette: { ...HERO_BASE_PAL, ...overrides } }
}

/** Bake a 16×16 pixel-row frame into a 22×22 die-cut cardstock standee canvas. */
function bakeCutoutFrame(rows: string[], pal: Record<string, string>, flipX = false): HTMLCanvasElement {
  const sw = rows[0]?.length ?? 16
  const sh = rows.length
  const w = sw + PAD * 2
  const h = sh + PAD * 2
  const solid = new Uint8Array(w * h)
  const border = new Uint8Array(w * h)

  for (let y = 0; y < sh; y++) {
    const r = rows[y]!
    for (let x = 0; x < sw; x++) {
      const sx = flipX ? sw - 1 - x : x
      const ch = r[sx]
      if (ch && ch !== '.' && pal[ch]) {
        solid[(y + PAD) * w + (x + PAD)] = 1
      }
    }
  }

  // Pass 1: inner 1px cream rag border (8-neighbour)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (solid[i]) continue
      if (
        solid[i - 1] || solid[i + 1] || solid[i - w] || solid[i + w] ||
        solid[i - w - 1] || solid[i - w + 1] || solid[i + w - 1] || solid[i + w + 1]
      ) {
        border[i] = 1
      }
    }
  }
  // Pass 2: outer 1px cardstock ply (4-neighbour)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (solid[i] || border[i]) continue
      if (border[i - 1] === 1 || border[i + 1] === 1 || border[i - w] === 1 || border[i + w] === 1) {
        border[i] = 2
      }
    }
  }
  // Pass 3: crisp hairline ink outline outside cardstock (4-neighbour)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (solid[i] || border[i]) continue
      const u = y > 0 && border[i - w] === 2
      const d = y < h - 1 && border[i + w] === 2
      const l = x > 0 && border[i - 1] === 2
      const r = x < w - 1 && border[i + 1] === 2
      if (u || d || l || r) border[i] = 3
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (border[i] === 3) {
        g.fillStyle = INK_HEX
        g.fillRect(x, y, 1, 1)
      } else if (border[i] === 2) {
        const below = y < h - 1 ? border[i + w] : 0
        g.fillStyle = below === 3 ? KRAFT_HEX : OUT_HEX
        g.fillRect(x, y, 1, 1)
      } else if (border[i] === 1) {
        g.fillStyle = CORE_HEX
        g.fillRect(x, y, 1, 1)
      }
    }
  }

  for (let y = 0; y < sh; y++) {
    const r = rows[y]!
    for (let x = 0; x < sw; x++) {
      const sx = flipX ? sw - 1 - x : x
      const ch = r[sx]
      const col = ch && ch !== '.' ? pal[ch] : undefined
      if (col) {
        g.fillStyle = col
        g.fillRect(x + PAD, y + PAD, 1, 1)
      }
    }
  }

  return canvas
}

/** Build the walking/idle paper-cutout sprite set for the hero. */
export function buildHeroCutoutSprites(): HeroCutoutSprites {
  const { shape, palette } = resolveWornHero()
  const f = heroFrames(shape)
  const mk = (name: string, flip = false) => bakeCutoutFrame(f[name]!, palette, flip)
  return {
    down: [mk('hero_down_0'), mk('hero_down_1'), mk('hero_down_2')],
    up: [mk('hero_up_0'), mk('hero_up_1'), mk('hero_up_2')],
    right: [mk('hero_side_0'), mk('hero_side_1'), mk('hero_side_2')],
    left: [mk('hero_side_0', true), mk('hero_side_1', true), mk('hero_side_2', true)],
    w: 16 + PAD * 2,
    h: 16 + PAD * 2,
  }
}
