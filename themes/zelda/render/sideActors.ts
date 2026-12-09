/**
 * High-resolution (2×, 32 px/tile) actor art for the 2D side-view engine (`side.ts`, `renderer.ts`).
 *
 * Lazily imports the isometric view's hand-drawn 2× hero, blade and foe modules (`./iso/hero`, `./iso/folk`) the first
 * time a side map is entered, so `/` never pays a byte of their weight in its initial bundle. Until those modules arrive
 * (or for sprites without a 2× drawing, such as bosses), crisp EPX (`scale2x`) pixel-art upscaling smooths 1× sprites
 * to 2× with zero blur and zero invented colours.
 */
import { makeCanvas, type SpriteTag } from './sheet'
import type { HeroPic } from './iso/hero'
import type { FolkPic } from './iso/folk'

type Canvas = HTMLCanvasElement

interface SideModules {
  heroPic: typeof import('./iso/hero').heroPic
  bladePic: typeof import('./iso/hero').bladePic
  folkPic: typeof import('./iso/folk').folkPic
  ensureFolkPack: typeof import('./iso/folkPack').ensureFolkPack
}

let mods: SideModules | null = null
let loading: Promise<void> | null = null

/** Kick off lazy loading of the 2× hero & folk art modules and side-view PNG packs once a side map is active. Safe in Node/SSR. */
export function ensureSideActors(): void {
  if (mods) {
    void mods.ensureFolkPack('bosses-frontier')
    void mods.ensureFolkPack('monsters-wild')
    return
  }
  if (loading) return
  loading = Promise.all([import('./iso/hero'), import('./iso/folk'), import('./iso/folkPack')])
    .then(([h, f, fp]) => {
      mods = { heroPic: h.heroPic, bladePic: h.bladePic, folkPic: f.folkPic, ensureFolkPack: fp.ensureFolkPack }
      void fp.ensureFolkPack('bosses-frontier')
      void fp.ensureFolkPack('monsters-wild')
    })
    .catch(() => {
      loading = null
    })
}

export interface SidePic { c: Canvas; ax: number; ay: number }

/**
 * Maps a side-view hero sprite name to a 2× 16-bit `HeroPic` that keeps the hero's 3/4 face visible when facing
 * either left or right (never showing their back when running left), while showing their back on ladders.
 */
export function sideHeroPic(name: string, flip: boolean, ladder: boolean, flash = false): SidePic | null {
  ensureSideActors()
  if (!mods) return null
  const color = flash ? '#ffffff' : undefined
  if (name === 'hero_get' || name === 'hero_hurt' || name === 'hero_dead' || name.startsWith('hero_fall_')) {
    return mods.heroPic({ name, flip, color })
  }
  const m = /^hero_side_(.+)$/.exec(name)
  if (!m) return mods.heroPic({ name, flip, color })
  const pose = m[1]!
  // Climbing a ladder faces away from the camera (`hero_up_*`), else 3/4 front mirrored left/right (`hero_down_*`).
  if (ladder) return mods.heroPic({ name: `hero_up_${pose}`, flip: !flip, color })
  // In `heroArtFrame`, `hero_down_*` with `flip=true` faces right; `flip=false` faces left.
  return mods.heroPic({ name: `hero_down_${pose}`, flip: !flip, color })
}

/** 2× 16-bit sword blade picture for the side view, matching `iso/hero.ts` (`bladePic`). */
export function sideBladePic(tag: SpriteTag): HeroPic | null {
  ensureSideActors()
  if (!mods) return null
  return mods.bladePic(tag)
}

/**
 * 2× 16-bit foe or NPC picture for the side view. Keeps 3/4 front facing for left/right patrol on side maps so
 * grounded foes (sentries, blobs, guards) stay expressive when walking left as well as right.
 */
export function sideFolkPic(name: string, flip: boolean, flash = false, tint?: string): FolkPic | null {
  ensureSideActors()
  if (!mods) return null
  const color = tint ?? (flash ? '#ffffff' : undefined)
  // Side-patrol names like `sentry_side_0` map flip=true to back in isometric; remap to `*_down_*` mirrored so they face left cleanly.
  // Skip side-only families (`copilot_side_*`) whose pack frames are already side-on.
  const sideM = /^([a-z0-9_]+)_side_(.+)$/.exec(name)
  if (sideM && sideM[1] !== 'copilot') {
    const [, fam, pose] = sideM
    const front = mods.folkPic({ name: `${fam}_down_${pose}`, flip: !flip, color })
    if (front) return front
  }
  return mods.folkPic({ name, flip, color })
}

// ---------------------------------------------------------------------------
// EPX (Scale2x) pixel-art upscaler — crisp 2× smoothing for sprites without custom 2× art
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
