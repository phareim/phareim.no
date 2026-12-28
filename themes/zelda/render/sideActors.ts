/**
 * High-resolution (2×, 32 px/tile) Die-Cut Cardstock Puppet Standee art for the 2D side-view engine
 * (`side.ts`, `renderer.ts`, `bookPage.ts`).
 *
 * Renders the hero, blades, foes, NPCs and bosses directly from the
 * authentic 8-bit classic sprite tables (`sprites.ts`, `sheet.ts`, `heroFrames.ts`, `heroLook.ts`)
 * upscaled via crisp EPX (`scale2x`) and mounted onto physical die-cut cardstock standees with:
 *   - Crisp 1–2 px warm cream scissor-cut paper border (`#faf0dc`)
 *   - Subtle dark kraft paper thickness edge (`#3a2a1d`) along the bottom-right rim
 *   - Strict per-canvas `WeakMap` / bounded caching (zero per-frame allocations or `getImageData`!)
 */
import { longBlade } from './bladeAngles'
import { hasSprite, makeCanvas, paintRows, sprite, spriteT } from './sheet'
import { PAL } from './sprites'

type Canvas = HTMLCanvasElement

export interface SidePic { c: Canvas; ax: number; ay: number }

/** Warm cream scissor-cut craft-paper core (RGB for `#faf0dc`). */
const CREAM_R = 250
const CREAM_G = 240
const CREAM_B = 220

/** Dark kraft cardstock thickness edge (RGB for `#3a2a1d`). */
const KRAFT_R = 58
const KRAFT_G = 42
const KRAFT_B = 29

/** Warm inner cardstock bevel (RGB for `#d6c3a1`) along the lower border edge. */
const LIP_R = 214
const LIP_G = 195
const LIP_B = 161

/** Standard 2× padding (hi-res px) around die-cut actor standees (1.5 logical px). */
const STANDEE_PAD = 3
/** Tighter 2× padding (hi-res px) for blades so swing arcs stay razor-crisp. */
const BLADE_PAD = 2

// ---------------------------------------------------------------------------
// EPX (Scale2x) pixel-art upscaler — crisp 2× smoothing with zero blur
// ---------------------------------------------------------------------------

const epxCache = new WeakMap<Canvas, Canvas>()

/**
 * Scales a 1× pixel-art canvas to 2× using Eric's Pixel Expansion (EPX / AdvMAME2x): diagonal outlines and curved
 * edges become clean 16-bit pixel art without introducing any blur or stray colours. Cached per source canvas.
 */
export function scale2x(src: Canvas): Canvas {
  const hit = epxCache.get(src)
  if (hit) return hit
  const w = src.width
  const h = src.height
  const out = makeCanvas(w * 2, h * 2)
  const sg = src.getContext('2d')
  const dg = out.getContext('2d')
  if (!sg || !dg || w === 0 || h === 0) return out
  const s = sg.getImageData(0, 0, w, h).data
  const dImg = dg.createImageData(w * 2, h * 2)
  const d = dImg.data
  const s32 = new Uint32Array(s.buffer, s.byteOffset, w * h)
  const d32 = new Uint32Array(d.buffer, d.byteOffset, w * h * 4)
  const w2 = w * 2
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0
    const yp = y + 1 < h ? y + 1 : h - 1
    const r0 = y * w
    const rU = ym * w
    const rD = yp * w
    const o0 = y * 2 * w2
    const o1 = o0 + w2
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0
      const xp = x + 1 < w ? x + 1 : w - 1
      const P = s32[r0 + x]!
      const A = s32[rU + x]!
      const B = s32[r0 + xp]!
      const C = s32[r0 + xm]!
      const D = s32[rD + x]!
      let p1 = P
      let p2 = P
      let p3 = P
      let p4 = P
      if (A !== D && C !== B) {
        if (C === A) p1 = A
        if (A === B) p2 = B
        if (D === C) p3 = C
        if (B === D) p4 = D
      }
      const ox = x * 2
      d32[o0 + ox] = p1
      d32[o0 + ox + 1] = p2
      d32[o1 + ox] = p3
      d32[o1 + ox + 1] = p4
    }
  }
  dg.putImageData(dImg, 0, 0)
  epxCache.set(src, out)
  return out
}

// ---------------------------------------------------------------------------
// Die-Cut Cardstock Puppet Standee Baker (baked once per canvas, WeakMap-cached)
// ---------------------------------------------------------------------------

function parseHexRgb(hex: string): [number, number, number] {
  const s = hex.startsWith('#') ? hex.slice(1) : hex
  if (s.length === 3) {
    return [parseInt(s[0]! + s[0]!, 16), parseInt(s[1]! + s[1]!, 16), parseInt(s[2]! + s[2]!, 16)]
  }
  return [
    parseInt(s.slice(0, 2), 16) || 0,
    parseInt(s.slice(2, 4), 16) || 0,
    parseInt(s.slice(4, 6), 16) || 0,
  ]
}

const standeeDefaultCache = new WeakMap<Canvas, SidePic>()
const standeeBladeCache = new WeakMap<Canvas, SidePic>()
const standeeVariantCache = new WeakMap<Canvas, Map<string, SidePic>>()

const MAX_VARIANTS_PER_SPRITE = 12

/**
 * Bakes a 2× hi-res sprite canvas onto a physical die-cut cardstock cutout with:
 * - A warm cream scissor-cut border (`#faf0dc`, `border` hi-res px wide)
 * - A subtle dark kraft paper thickness edge (`#3a2a1d`) along the bottom-right rim
 * - Optional white hit-flash fill (`flash`) or solid color silhouette (`tint`) preserving exact bounds & anchor
 *
 * Strictly cached per source `Canvas` in `WeakMap` so warm frames incur zero allocations and zero `getImageData`.
 */
export function cutoutCard2x(
  src2x: Canvas,
  opts?: { border?: number; pad?: number; centerAnchor?: boolean; flash?: boolean; tint?: string },
): SidePic {
  const border = opts?.border ?? 2
  const pad = opts?.pad ?? STANDEE_PAD
  const centerAnchor = !!opts?.centerAnchor
  const flash = !!opts?.flash
  const tint = opts?.tint

  // Fast-path WeakMap lookup for the two most frequent modes (actor standee & blade cutout).
  const isDefaultActor = !flash && !tint && !centerAnchor && border === 2 && pad === STANDEE_PAD
  const isDefaultBlade = !flash && !tint && centerAnchor && border === 1 && pad === BLADE_PAD
  if (isDefaultActor) {
    const hit = standeeDefaultCache.get(src2x)
    if (hit) return hit
  } else if (isDefaultBlade) {
    const hit = standeeBladeCache.get(src2x)
    if (hit) return hit
  } else {
    const varMap = standeeVariantCache.get(src2x)
    const vKey = `${border}|${pad}|${centerAnchor ? 1 : 0}|${flash ? 1 : 0}|${tint ?? ''}`
    const hit = varMap?.get(vKey)
    if (hit) return hit
  }

  const sw = src2x.width
  const sh = src2x.height
  const ow = sw + pad * 2
  const oh = sh + pad * 2
  const out = makeCanvas(ow, oh)
  const sg = src2x.getContext('2d')
  const dg = out.getContext('2d')

  const ax = ow / 2
  const ay = centerAnchor ? oh / 2 : pad + sh

  if (!sg || !dg || sw === 0 || sh === 0) {
    const pic: SidePic = { c: out, ax, ay }
    return pic
  }

  const srcData = sg.getImageData(0, 0, sw, sh).data
  const dstImg = dg.createImageData(ow, oh)
  const dst = dstImg.data

  // Step 1: Extract binary opacity mask into padded coordinates.
  const solid = new Uint8Array(ow * oh)
  for (let y = 0; y < sh; y++) {
    const sRow = y * sw
    const dRow = (y + pad) * ow + pad
    for (let x = 0; x < sw; x++) {
      if (srcData[(sRow + x) * 4 + 3]! > 127) solid[dRow + x] = 1
    }
  }

  // Step 2: Dilate mask by `border` hi-res px (circular kernel) to form the die-cut cream paper card.
  const card = new Uint8Array(ow * oh)
  const r2 = border * border + (border >= 2 ? 1 : 0) // r=2 -> r2=5 (rounded 2px octagon), r=1 -> r2=1 (4-neighbor + diagonals via <=2)
  const r2Eff = border === 1 ? 2 : r2
  for (let y = 0; y < oh; y++) {
    const y0 = Math.max(0, y - border)
    const y1 = Math.min(oh - 1, y + border)
    const rowOff = y * ow
    for (let x = 0; x < ow; x++) {
      if (solid[rowOff + x]) {
        card[rowOff + x] = 1
        continue
      }
      const x0 = Math.max(0, x - border)
      const x1 = Math.min(ow - 1, x + border)
      let hit = 0
      for (let ny = y0; ny <= y1 && !hit; ny++) {
        const dy = ny - y
        const nRow = ny * ow
        for (let nx = x0; nx <= x1; nx++) {
          const dx = nx - x
          if (dx * dx + dy * dy <= r2Eff && solid[nRow + nx]) {
            hit = 1
            break
          }
        }
      }
      if (hit) card[rowOff + x] = 1
    }
  }

  // Pure tinted silhouette mode (the Monster Book's shadow of a foe not met): matches exact padded bounds!
  if (tint) {
    const [tr, tg, tb] = parseHexRgb(tint)
    for (let i = 0; i < ow * oh; i++) {
      if (!card[i]) continue
      const o = i * 4
      dst[o] = tr
      dst[o + 1] = tg
      dst[o + 2] = tb
      dst[o + 3] = 255
    }
    dg.putImageData(dstImg, 0, 0)
  } else {
    // Step 3: Paint dark kraft paper thickness edge shifted (+1, +1) & (0, +1) under the cream card.
    for (let y = 0; y < oh; y++) {
      const rowOff = y * ow
      for (let x = 0; x < ow; x++) {
        const idx = rowOff + x
        if (card[idx]) continue
        const fromUp = y > 0 && card[idx - ow] === 1
        const fromDiag = y > 0 && x > 0 && card[idx - ow - 1] === 1
        const fromLeft = x > 0 && card[idx - 1] === 1
        if (fromUp || fromDiag || fromLeft) {
          const o = idx * 4
          dst[o] = KRAFT_R
          dst[o + 1] = KRAFT_G
          dst[o + 2] = KRAFT_B
          dst[o + 3] = fromUp || fromDiag ? 235 : 195
        }
      }
    }

    // Step 4: Paint warm cream scissor-cut paper border with subtle tactile paper-tooth & lower edge shade.
    for (let y = 0; y < oh; y++) {
      const rowOff = y * ow
      for (let x = 0; x < ow; x++) {
        const idx = rowOff + x
        if (!card[idx] || solid[idx]) continue
        const o = idx * 4
        const isBottomEdge = y + 1 >= oh || !card[idx + ow]
        const isRightEdge = x + 1 >= ow || !card[idx + 1]
        // Deterministic subtle rag-paper fibre variation (-5..+4).
        const tooth = (((x * 13 + y * 29) ^ (x * 7)) & 7) - 4
        if (isBottomEdge || (isRightEdge && border >= 2)) {
          dst[o] = Math.max(0, Math.min(255, LIP_R + tooth))
          dst[o + 1] = Math.max(0, Math.min(255, LIP_G + tooth))
          dst[o + 2] = Math.max(0, Math.min(255, LIP_B + tooth))
          dst[o + 3] = 255
        } else {
          dst[o] = Math.max(0, Math.min(255, CREAM_R + tooth))
          dst[o + 1] = Math.max(0, Math.min(255, CREAM_G + tooth))
          dst[o + 2] = Math.max(0, Math.min(255, CREAM_B + tooth))
          dst[o + 3] = 255
        }
      }
    }

    // Step 5: Composite authentic 2× sprite pixels (or crisp white flash) cleanly inside the cutout!
    for (let y = 0; y < sh; y++) {
      const sRow = y * sw
      const dRow = (y + pad) * ow + pad
      for (let x = 0; x < sw; x++) {
        const so = (sRow + x) * 4
        const a = srcData[so + 3]!
        if (a <= 127) continue
        const o = (dRow + x) * 4
        if (flash) {
          dst[o] = 255
          dst[o + 1] = 255
          dst[o + 2] = 255
          dst[o + 3] = 255
        } else {
          dst[o] = srcData[so]!
          dst[o + 1] = srcData[so + 1]!
          dst[o + 2] = srcData[so + 2]!
          dst[o + 3] = a
        }
      }
    }

    dg.putImageData(dstImg, 0, 0)
  }

  const pic: SidePic = { c: out, ax, ay }
  if (isDefaultActor) {
    standeeDefaultCache.set(src2x, pic)
  } else if (isDefaultBlade) {
    standeeBladeCache.set(src2x, pic)
  } else {
    let varMap = standeeVariantCache.get(src2x)
    if (!varMap) {
      varMap = new Map()
      standeeVariantCache.set(src2x, varMap)
    }
    if (varMap.size >= MAX_VARIANTS_PER_SPRITE) {
      const oldest = varMap.keys().next().value
      if (oldest !== undefined) varMap.delete(oldest)
    }
    const vKey = `${border}|${pad}|${centerAnchor ? 1 : 0}|${flash ? 1 : 0}|${tint ?? ''}`
    varMap.set(vKey, pic)
  }
  return pic
}

// ---------------------------------------------------------------------------
// Hero, Blade & Folk/Boss 2× Cardstock Puppet Standees
// ---------------------------------------------------------------------------

/**
 * Resolves a side-view hero sprite name to its authentic 8-bit classic sprite (`sheet.ts` / `heroFrames.ts`,
 * automatically respecting the player's chosen `heroLook` and `heroColors`), upscaled to crisp 2× and
 * framed as a die-cut cardstock puppet standee.
 *
 * Climbing a ladder (`ladder = true`) remaps `hero_side_*` -> `hero_up_*` so the hero faces the ladder rungs.
 */
export function sideHeroPic(name: string, flip: boolean, ladder: boolean, flash = false): SidePic | null {
  let resolved = name
  if (ladder) {
    const m = /^hero_side_(.+)$/.exec(name)
    if (m) {
      const upName = `hero_up_${m[1]}`
      resolved = hasSprite(upName) ? upName : 'hero_up_0'
    }
  }
  if (!hasSprite(resolved)) {
    if (hasSprite('hero_side_0')) resolved = 'hero_side_0'
    else return null
  }
  const c2 = scale2x(sprite(resolved, flip))
  return cutoutCard2x(c2, { border: 2, pad: STANDEE_PAD, flash })
}

/**
 * The blade at 45 degrees, cut anew as in `blow.ts`: its sprite there is thinner than the others. One for each sword and
 * way round. (Without the knob's dark pixels: here there is no ink line to tie them to the grip.)
 */
const askew = new Map<string, HTMLCanvasElement>()
function askewBlade(name: string, flip: boolean, flipV: boolean): HTMLCanvasElement {
  const key = `${name}|${flip}|${flipV}`
  let c = askew.get(key)
  if (c) return c
  const rows = longBlade(name, 1).map(row => (flip ? [...row].reverse().join('') : row).replaceAll('k', '.'))
  c = paintRows(flipV ? rows.reverse() : rows, PAL)
  askew.set(key, c)
  return c
}

/**
 * Crisp 2× die-cut sword blade picture for side-view swings, charges and spin attacks,
 * built directly from the classic `sword_*` / `sword2_*` sprites in `sheet.ts`.
 */
export function sideBladePic(name: string, flip: boolean, flipV: boolean): SidePic | null {
  if (!hasSprite(name)) return null
  const c2 = scale2x(name.endsWith('_d') ? askewBlade(name, flip, flipV) : spriteT(name, flip, flipV))
  return cutoutCard2x(c2, {
    border: 1,
    pad: BLADE_PAD,
    centerAnchor: true,
  })
}

/**
 * Crisp 2× die-cut cardstock puppet standee for any foe, NPC, prop or multi-tile boss
 * from the authentic 8-bit sprite tables (`sheet.ts`).
 *
 * Returns `null` if the sprite name is not registered (the caller then draws its own).
 */
export function sideFolkPic(name: string, flip: boolean, flash = false, tint?: string): SidePic | null {
  if (!hasSprite(name)) return null
  const c2 = scale2x(sprite(name, flip))
  return cutoutCard2x(c2, { border: 2, pad: STANDEE_PAD, flash, tint })
}
