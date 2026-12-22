/**
 * Lazy loader for the side-view pixel-art backdrops (`1958`, `1986`, `2086`, Act Three stage), pinned to immutable
 * `media.fixer.ink` PNGs. Safe in Node/SSR (`typeof Image === 'undefined'` returns `null`), retries failed loads after
 * `RETRY_MS` instead of every frame, and draws with viewport-locked parallax so the full widescreen painting stays
 * framed cleanly without cropping away its landmarks or exposing gaps at any viewport aspect.
 */
import type { Rect } from '../types'
import { TILE } from '../types'
import { makeCanvas } from './sheet'
import { scale2x } from './sideActors'

export type BackdropId = 'era1958' | 'era1986' | 'era2086' | 'actthree' | 'weaver' | 'actsky'

export const BACKDROP_URLS: Readonly<Record<BackdropId, string>> = {
  era1958: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-1958/picture-cfe2191f.png',
  era1986: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-1986/picture-a15c271b.png',
  era2086: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-2086/picture-a977285b.png',
  actthree: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-actthree/picture-ff8491a4.png',
  weaver: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-weaver/picture-b12882a4.png',
  actsky: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-actsky/picture-d02cc811.png',
}

const RETRY_MS = 15_000

const loaded = new Map<BackdropId, HTMLCanvasElement | HTMLImageElement>()
const pending = new Set<BackdropId>()
const failedAt = new Map<BackdropId, number>()

/** Pre-scales a decoded 384×216 backdrop via EPX (`scale2x`) to 768×432 so drawing into the 2× buffer is razor-sharp. */
function crispBackdrop(img: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
  try {
    const raw = makeCanvas(img.naturalWidth, img.naturalHeight)
    const rg = raw.getContext('2d')
    if (!rg) return img
    rg.drawImage(img, 0, 0)
    return scale2x(raw)
  } catch {
    return img
  }
}

/** Returns the decoded (and EPX-sharpened) backdrop once ready, or `null` while loading, offline, or in Node/SSR. */
export function backdropImage(id: BackdropId): HTMLCanvasElement | HTMLImageElement | null {
  const ready = loaded.get(id)
  if (ready) return ready
  if (typeof Image === 'undefined') return null
  if (pending.has(id)) return null
  const failed = failedAt.get(id)
  if (failed !== undefined && Date.now() - failed < RETRY_MS) return null
  pending.add(id)
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    pending.delete(id)
    failedAt.delete(id)
    if (img.naturalWidth > 0 && img.naturalHeight > 0) loaded.set(id, crispBackdrop(img))
  }
  img.onerror = () => {
    pending.delete(id)
    failedAt.set(id, Date.now())
  }
  img.src = BACKDROP_URLS[id]
  return null
}

/**
 * Draws a widescreen pixel-art backdrop clipped to room `(x, y, w, h)` in logical coordinates.
 */
export function drawBackdropImage(
  g: CanvasRenderingContext2D,
  img: HTMLCanvasElement | HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  cx: number,
  cy: number,
  vw: number,
  vh: number,
  z: Rect,
  scrim?: { color: string; alpha: number },
): void {
  const nw = img instanceof HTMLCanvasElement ? img.width : img.naturalWidth
  const nh = img instanceof HTMLCanvasElement ? img.height : img.naturalHeight
  // Visible vertical window of this room on screen (with a gentle parallax overhang when scrolling vertically).
  const visTop = Math.max(y, 0)
  const visBot = Math.min(y + h, vh)
  const visH = Math.max(1, visBot - visTop)
  const tallScroll = h > vh + 8
  const targetH = tallScroll ? Math.min(h, Math.max(visH, vh) * 1.18) : Math.min(h, Math.max(visH, vh))
  // Cover both room width and target height cleanly while preserving the 16:9 aspect ratio.
  const coverW = Math.min(w, Math.max(vw, w))
  const scale = Math.max(coverW / nw, targetH / nh)
  const dw = nw * scale
  const dh = nh * scale

  // Subtle horizontal parallax bounded so edges never show gaps.
  const dx = (cx - (z.x * TILE + (w - vw) / 2)) * 0.22
  const rawBx = x + (w - dw) / 2 + dx
  const bx = Math.max(x + w - dw, Math.min(x, rawBx))

  // Vertical framing: when the room scrolls vertically, glide smoothly from ceiling rigging (top) to stage floor (bottom).
  let by: number
  if (!tallScroll || dh >= h) {
    by = Math.min(visTop, Math.max(visBot - dh, y + h - dh))
  } else {
    const p = Math.max(0, Math.min(1, (cy - z.y * TILE) / Math.max(1, h - vh)))
    const slack = Math.max(0, dh - visH)
    by = visTop - p * slack
  }
  by = Math.min(visTop, Math.max(visBot - dh, by))

  const prevSmooth = g.imageSmoothingEnabled
  const prevQual = g.imageSmoothingQuality
  // Downsampling our 768×432 EPX-sharpened canvas onto the 2× buffer gives crisp pixel-art edges without stair-stepping.
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, bx, by, dw, dh)
  g.imageSmoothingEnabled = prevSmooth
  g.imageSmoothingQuality = prevQual

  if (scrim && scrim.alpha > 0) {
    const prevAlpha = g.globalAlpha
    g.globalAlpha = prevAlpha * scrim.alpha
    g.fillStyle = scrim.color
    g.fillRect(x, y, w, h)
    g.globalAlpha = prevAlpha
  }

  // Subtle shadow-box paper-stage edge recess so painted flats sit physically behind foreground ledges.
  const prevAlpha = g.globalAlpha
  g.globalAlpha = prevAlpha * 0.22
  const edgeH = Math.min(20, Math.round(visH * 0.14))
  const topShadow = g.createLinearGradient(0, visTop, 0, visTop + edgeH)
  topShadow.addColorStop(0, 'rgba(6, 4, 14, 0.7)')
  topShadow.addColorStop(1, 'rgba(6, 4, 14, 0)')
  g.fillStyle = topShadow
  g.fillRect(x, visTop, w, edgeH)
  g.globalAlpha = prevAlpha
}
