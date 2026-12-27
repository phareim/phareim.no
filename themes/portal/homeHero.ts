/**
 * Renders Neon Shrine's hero with the Paper Theatre multi-ply die-cut cardstock
 * border (`themes/zelda/render/paper/standees.ts`), plus the exterior-house
 * staircase descent diorama from the homepage down to the Neon Coast.
 */
import { PAL as BASE_PAL } from '~/themes/base/pixel/palette'
import { heroFrames, DRAWN_SHAPE, type HeroShape } from '~/themes/zelda/render/heroFrames'
import { heroPalette, parseHeroColors } from '~/themes/zelda/render/heroColors'
import { HERO_LOOK_KEY, lookPalette, wornLook } from '~/themes/zelda/render/heroLook'
import { HERO_COLORS_KEY } from '~/themes/miniworld/types'
import { FIGUR_HERO_KEY } from '~/themes/figur/types'
import { drawText, textWidth } from '~/themes/base/pixel/font'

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
        // Bottom/right outer lip wears warm corrugated kraft tone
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

/**
 * Draws the animated transition scene: the outside of Petter's house in the
 * Neon Coast style, with the wooden exterior staircase descending from the
 * roof/homepage level down along the east wall onto the purple plaza.
 *
 * `progress` runs 0 -> 1 over the descent (~1.1 s).
 */
export function drawHouseStairsScene(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  sprites: HeroCutoutSprites,
  progress: number,
  timeS: number,
): void {
  const p = Math.max(0, Math.min(1, progress))
  // Crisp integer pixel scaling into a ~240px-wide logical diorama
  const scale = Math.max(2, Math.round(Math.min(cssW / 210, cssH / 165)))
  const vw = Math.ceil(cssW / scale)
  const vh = Math.ceil(cssH / scale)

  ctx.save()
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false

  // Camera pans down from upper paper sky/roof to the Neon Coast plaza below
  const easeP = p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2
  const camY = Math.round(easeP * 44)

  // --- 1. Twilight sky (blending from paper daylight blue into Neon Coast dusk) ---
  ctx.fillStyle = '#2d1c45'
  ctx.fillRect(0, 0, vw, vh)

  const skyBands = ['#2b5498', '#4272b8', '#6896cc', '#94b8dc', '#c6d0e4']
  const skyH = Math.max(54, Math.floor(vh * 0.56))
  for (let i = 0; i < skyBands.length; i++) {
    const y0 = Math.floor((i * skyH) / skyBands.length) - Math.floor(camY * 0.35)
    const y1 = Math.floor(((i + 1) * skyH) / skyBands.length) - Math.floor(camY * 0.35)
    ctx.fillStyle = skyBands[i]!
    ctx.fillRect(0, Math.max(0, y0), vw, Math.max(2, y1 - y0 + 2))
  }

  // Hanging paper clouds on strings (just like the Neon Coast horizon)
  const drawCloud = (cx: number, cy: number, cw: number) => {
    const y = cy - Math.floor(camY * 0.45)
    ctx.fillStyle = '#e7ddc8'
    ctx.fillRect(cx + Math.floor(cw / 2), 0, 1, Math.max(0, y))
    ctx.fillStyle = '#26182c'
    ctx.fillRect(cx - 1, y + 3, cw + 2, 7)
    ctx.fillRect(cx + 3, y, cw - 6, 4)
    ctx.fillStyle = '#f6efe2'
    ctx.fillRect(cx, y + 4, cw, 5)
    ctx.fillRect(cx + 4, y + 1, cw - 8, 4)
    ctx.fillStyle = '#d7c8b8'
    ctx.fillRect(cx + 1, y + 7, cw - 2, 2)
  }
  drawCloud(Math.floor(vw * 0.14), 14, 28)
  drawCloud(Math.floor(vw * 0.46), 9, 34)
  drawCloud(Math.floor(vw * 0.78), 16, 26)

  // Paper sun on a wooden stick with radial rays (matches Neon Coast sky)
  const sunX = Math.floor(vw * 0.72)
  const sunY = 18 - Math.floor(camY * 0.4)
  ctx.fillStyle = '#c4861c'
  ctx.fillRect(sunX, sunY + 7, 2, 46)
  // Rays
  ctx.fillStyle = '#ffd23f'
  ctx.fillRect(sunX - 10, sunY, 22, 2)
  ctx.fillRect(sunX, sunY - 10, 2, 22)
  ctx.fillRect(sunX - 8, sunY - 8, 3, 3)
  ctx.fillRect(sunX + 7, sunY - 8, 3, 3)
  ctx.fillRect(sunX - 8, sunY + 7, 3, 3)
  ctx.fillRect(sunX + 7, sunY + 7, 3, 3)
  // Sun disc
  ctx.fillStyle = '#26182c'
  ctx.fillRect(sunX - 6, sunY - 5, 14, 12)
  ctx.fillRect(sunX - 5, sunY - 6, 12, 14)
  ctx.fillStyle = '#ff9d3b'
  ctx.fillRect(sunX - 5, sunY - 5, 12, 12)
  ctx.fillStyle = '#ffd23f'
  ctx.fillRect(sunX - 4, sunY - 4, 10, 10)
  ctx.fillStyle = '#26182c'
  ctx.fillRect(sunX - 1, sunY - 1, 1, 2)
  ctx.fillRect(sunX + 2, sunY - 1, 1, 2)

  // Distant paper hill silhouette
  const hillBase = Math.floor(vh * 0.52) - Math.floor(camY * 0.55)
  ctx.fillStyle = '#3f5a78'
  ctx.fillRect(0, hillBase, vw, vh - hillBase + 10)
  for (let x = 0; x < vw; x += 2) {
    const bump = Math.round(Math.sin(x * 0.045) * 6 + Math.cos(x * 0.025 + 1) * 5)
    ctx.fillStyle = '#4e6c8c'
    ctx.fillRect(x, hillBase - 8 + bump, 2, 10 - bump)
  }

  // Rounded layered paper-cutout trees behind the house (matching Neon Coast treeline)
  const treeBase = Math.floor(vh * 0.54) - Math.floor(camY * 0.65)
  const treePalette: ReadonlyArray<readonly [string, string, string]> = [
    ['#1e6a64', '#2f9680', '#58c49e'],
    ['#264d84', '#386ea8', '#6098cc'],
    ['#245e54', '#388870', '#64b890'],
  ]
  for (let i = 0, x = -6; x < vw + 14; i++, x += 17) {
    const r = 8 + ((i * 5) % 4)
    const cy = treeBase - 8 - ((i * 7) % 6)
    const [dark, mid, lit] = treePalette[i % treePalette.length]!
    // Cream die-cut halo + ink rim + rounded crown
    const drawDisc = (cx: number, y: number, rad: number, col: string) => {
      ctx.fillStyle = col
      for (let dy = -rad; dy <= rad; dy++) {
        const span = Math.floor(Math.sqrt(Math.max(0, rad * rad - dy * dy)))
        ctx.fillRect(cx - span, y + dy, span * 2 + 1, 1)
      }
    }
    drawDisc(x + 8, cy, r + 2, '#f6efe2')
    drawDisc(x + 8, cy, r + 1, '#26182c')
    drawDisc(x + 8, cy, r, dark)
    drawDisc(x + 7, cy - 1, Math.max(2, r - 2), mid)
    drawDisc(x + 6, cy - 3, Math.max(2, r - 4), lit)
  }

  // --- 2. Petter's House (matching Neon Coast's exact roof, siding, windows, chimney) ---
  const houseW = Math.min(144, Math.max(108, Math.floor(vw * 0.62)))
  const houseX = Math.floor((vw - houseW) * 0.42)
  const roofTop = Math.floor(vh * 0.42) - camY
  const roofH = 34
  const wallTop = roofTop + roofH
  const wallH = 38
  const groundTop = wallTop + wallH

  // Town turf & low garden hedge flanking the house down to the plaza
  ctx.fillStyle = '#2d4b58'
  ctx.fillRect(0, wallTop - 4, vw, groundTop - wallTop + 6)
  ctx.fillStyle = '#3c6872'
  for (let gx = 4; gx < vw; gx += 12) {
    ctx.fillRect(gx, groundTop - 9, 8, 6)
    ctx.fillStyle = '#5a8e94'
    ctx.fillRect(gx + 1, groundTop - 9, 5, 2)
    ctx.fillStyle = '#3c6872'
  }

  // Purple cobblestone plaza below the house
  ctx.fillStyle = '#6c3e7c'
  ctx.fillRect(0, groundTop, vw, vh - groundTop + 20)
  ctx.fillStyle = '#573068'
  for (let gy = groundTop + 4; gy < vh + 12; gy += 7) {
    for (let gx = (gy % 14 === 0 ? 3 : 9); gx < vw; gx += 16) {
      ctx.fillRect(gx, gy, 3, 1)
    }
  }
  // Subtle sidewalk seam along the front of the house
  ctx.fillStyle = '#26182c'
  ctx.fillRect(0, groundTop, vw, 1)
  ctx.fillStyle = '#8b589a'
  ctx.fillRect(0, groundTop + 1, vw, 2)

  // Brick chimney on the left roof ridge + paper smoke puffs
  const chimX = houseX + 12
  const chimY = roofTop - 16
  ctx.fillStyle = '#26182c'
  ctx.fillRect(chimX - 1, chimY - 1, 12, 18)
  ctx.fillStyle = '#a8504a'
  ctx.fillRect(chimX, chimY, 10, 16)
  ctx.fillStyle = '#5a1c2c'
  for (let by = 3; by < 15; by += 3) {
    ctx.fillRect(chimX, chimY + by, 10, 1)
    ctx.fillRect(chimX + ((by % 6 === 0) ? 4 : 7), chimY + by - 2, 1, 2)
  }
  ctx.fillStyle = '#6a5a7c'
  ctx.fillRect(chimX - 1, chimY - 2, 12, 3)
  // Floating paper smoke puffs
  for (let i = 0; i < 3; i++) {
    const k = (timeS * 0.35 + i / 3) % 1
    const px = Math.round(chimX + 4 + k * 10 + Math.sin(k * 8) * 1.5)
    const py = Math.round(chimY - 5 - k * 18)
    const r = i === 0 ? 3 : 4
    ctx.fillStyle = '#26182c'
    ctx.fillRect(px - r - 1, py - r, r * 2 + 2, r * 2)
    ctx.fillStyle = '#f6efe2'
    ctx.fillRect(px - r, py - r + 1, r * 2, r * 2 - 2)
    ctx.fillStyle = '#cbbad4'
    ctx.fillRect(px - r + 1, py + r - 2, r * 2 - 2, 1)
  }

  // Roof body (plum-violet shingled boards)
  ctx.fillStyle = '#26182c'
  ctx.fillRect(houseX - 2, roofTop - 1, houseW + 4, roofH + 2)
  ctx.fillStyle = '#7b3878'
  ctx.fillRect(houseX - 1, roofTop, houseW + 2, roofH)
  for (let ry = roofTop + 3; ry < roofTop + roofH; ry += 4) {
    ctx.fillStyle = '#5b265c'
    ctx.fillRect(houseX - 1, ry, houseW + 2, 1)
    ctx.fillStyle = '#92488e'
    ctx.fillRect(houseX - 1, ry + 1, houseW + 2, 1)
  }
  // Eave fascia trim
  ctx.fillStyle = '#26182c'
  ctx.fillRect(houseX - 2, wallTop - 2, houseW + 4, 3)
  ctx.fillStyle = '#4c2658'
  ctx.fillRect(houseX - 1, wallTop - 1, houseW + 2, 1)

  // Neon roof signs: PETTER HAREIM (cyan) + PHAREIM.NO (gold)
  const title1 = 'PETTER HAREIM'
  const title2 = 'PHAREIM.NO'
  const t1x = Math.round(houseX + (houseW - textWidth(title1)) / 2)
  const t2x = Math.round(houseX + (houseW - textWidth(title2)) / 2)
  drawText(ctx, title1, t1x, roofTop + 6, '#2ff3ff', '#1a102b')
  drawText(ctx, title2, t2x, roofTop + 18, '#ffd23f', '#1a102b')

  // Front house facade (dark purple vertical boards)
  ctx.fillStyle = '#26182c'
  ctx.fillRect(houseX - 1, wallTop, houseW + 2, wallH + 1)
  ctx.fillStyle = '#3d2a5a'
  ctx.fillRect(houseX, wallTop, houseW, wallH)
  ctx.fillStyle = '#2e1f46'
  for (let wx = houseX + 4; wx < houseX + houseW; wx += 5) {
    ctx.fillRect(wx, wallTop, 1, wallH)
  }

  // Glowing yellow windows + warm doorway
  const winOffsets = [0.16, 0.47, 0.78]
  for (const frac of winOffsets) {
    const wx = Math.round(houseX + houseW * frac)
    const wy = wallTop + 9
    ctx.fillStyle = '#26182c'
    ctx.fillRect(wx - 1, wy - 1, 10, 8)
    ctx.fillStyle = '#ffd23f'
    ctx.fillRect(wx, wy, 8, 6)
    ctx.fillStyle = '#fff1b0'
    ctx.fillRect(wx + 1, wy + 1, 2, 4)
    ctx.fillStyle = '#3d2a5a'
    ctx.fillRect(wx + 4, wy, 1, 6)
  }
  const doorX = Math.round(houseX + houseW * 0.5 - 6)
  ctx.fillStyle = '#140c22'
  ctx.fillRect(doorX, groundTop - 14, 12, 14)
  ctx.fillStyle = '#ffd23f'
  ctx.fillRect(doorX + 1, groundTop - 2, 10, 2)

  // --- 3. Exterior Wooden Paper-Cutout Stairs Going Down the Outside of Petter's House ---
  const stairX0 = houseX + houseW
  const stairY0 = roofTop + 16
  const steps = 10
  const stepDx = 3
  const stepDy = 5
  const stairEndX = stairX0 + steps * stepDx
  const stairEndY = stairY0 + steps * stepDy

  // Support timber posts beneath the staircase
  const drawPost = (px: number, py: number) => {
    const ph = Math.max(4, groundTop - py + 1)
    ctx.fillStyle = '#26182c'
    ctx.fillRect(px - 1, py, 4, ph)
    ctx.fillStyle = '#6a4432'
    ctx.fillRect(px, py, 2, ph)
    ctx.fillStyle = '#a8704c'
    ctx.fillRect(px, py, 1, ph)
  }
  drawPost(stairX0 + 10, stairY0 + 18)
  drawPost(stairX0 + 21, stairY0 + 36)
  drawPost(stairEndX + 2, stairEndY - 2)

  // Crisp paper-cutout backing strip tightly tracing the stair stringer
  for (let i = 0; i < steps; i++) {
    const sx = stairX0 + i * stepDx
    const sy = stairY0 + i * stepDy
    ctx.fillStyle = '#f6efe2'
    ctx.fillRect(sx - 1, sy - 2, 10, 7)
  }

  // Steps (tread + riser)
  for (let i = 0; i < steps; i++) {
    const sx = stairX0 + i * stepDx
    const sy = stairY0 + i * stepDy
    ctx.fillStyle = '#26182c'
    ctx.fillRect(sx - 1, sy - 1, 9, 5)
    ctx.fillStyle = '#e5bc85'
    ctx.fillRect(sx, sy, 7, 2)
    ctx.fillStyle = '#8b5738'
    ctx.fillRect(sx, sy + 2, 7, 2)
  }

  // Diagonal handrail & balusters
  for (let i = 0; i < steps; i++) {
    const sx = stairX0 + i * stepDx + 2
    const sy = stairY0 + i * stepDy
    if (i % 2 === 0 || i === steps - 1) {
      ctx.fillStyle = '#26182c'
      ctx.fillRect(sx, sy - 8, 2, 8)
      ctx.fillStyle = '#b98252'
      ctx.fillRect(sx, sy - 7, 1, 7)
    }
    ctx.fillStyle = '#26182c'
    ctx.fillRect(sx - 1, sy - 9, 5, 3)
    ctx.fillStyle = '#f0cc96'
    ctx.fillRect(sx, sy - 8, 4, 1)
  }

  // Tiny warm lantern on the bottom stair post
  const lx = stairEndX + 2
  const ly = stairEndY - 12
  ctx.fillStyle = 'rgba(255, 210, 63, 0.32)'
  ctx.fillRect(lx - 4, ly - 3, 10, 10)
  ctx.fillStyle = '#26182c'
  ctx.fillRect(lx - 1, ly - 1, 4, 5)
  ctx.fillStyle = '#ffd23f'
  ctx.fillRect(lx, ly, 2, 3)
  ctx.fillStyle = '#fff8d4'
  ctx.fillRect(lx, ly, 1, 2)

  // --- 4. The Hero Walking Step-by-Step Down the Outside Stairs ---
  const walkP = Math.min(1, p / 0.86)
  const stepFloat = walkP * steps
  const stepBob = Math.abs(Math.sin(stepFloat * Math.PI)) * 1.6
  const hx = stairX0 + 3 + walkP * (steps * stepDx + 4)
  const hy = stairY0 + 1 + walkP * (steps * stepDy + 2) - stepBob
  const walkFrame = walkP >= 0.99 ? 0 : (Math.floor(timeS * 8) % 2 === 0 ? 1 : 2)
  const heroImg = walkP >= 0.94 ? sprites.down[0] : sprites.right[walkFrame]!

  // Contact shadow on the current tread
  ctx.fillStyle = 'rgba(20, 10, 32, 0.42)'
  ctx.fillRect(Math.round(hx - 4), Math.round(hy + stepBob), 8, 2)
  ctx.drawImage(
    heroImg,
    Math.round(hx - sprites.w / 2),
    Math.round(hy - sprites.h + 3),
  )

  // Soft fade into Neon Coast right at the very end (0.86..1.0)
  if (p > 0.86) {
    const fade = (p - 0.86) / 0.14
    ctx.fillStyle = `rgba(11, 6, 22, ${fade.toFixed(3)})`
    ctx.fillRect(0, 0, vw, vh)
  }

  ctx.restore()
}
