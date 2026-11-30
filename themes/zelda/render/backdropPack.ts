/**
 * Lazy loader for the side-view pixel-art backdrops (`1958`, `1986`, `2086`, Act Three stage), pinned to immutable
 * `media.fixer.ink` PNGs. Safe in Node/SSR (`typeof Image === 'undefined'` returns `null`), retries failed loads after
 * `RETRY_MS` instead of every frame, and draws with nearest-neighbour crispness + bounded parallax.
 */
import type { Rect } from '../types'
import { TILE } from '../types'

export type BackdropId = 'era1958' | 'era1986' | 'era2086' | 'actthree'

export const BACKDROP_URLS: Readonly<Record<BackdropId, string>> = {
  era1958: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-1958/picture-cfe2191f.png',
  era1986: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-1986/picture-a15c271b.png',
  era2086: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-2086/picture-a977285b.png',
  actthree: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-backdrop-actthree/picture-ff8491a4.png',
}

const RETRY_MS = 15_000

const loaded = new Map<BackdropId, HTMLImageElement>()
const pending = new Set<BackdropId>()
const failedAt = new Map<BackdropId, number>()

/** Returns the decoded backdrop image once ready, or `null` while loading, offline, or in headless Node/SSR. */
export function backdropImage(id: BackdropId): HTMLImageElement | null {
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
    if (img.naturalWidth > 0 && img.naturalHeight > 0) loaded.set(id, img)
  }
  img.onerror = () => {
    pending.delete(id)
    failedAt.set(id, Date.now())
  }
  img.src = BACKDROP_URLS[id]
  return null
}

/**
 * Draws a pixel-art backdrop clipped to room `(x, y, w, h)` with crisp nearest-neighbour scaling and bounded parallax
 * that never exposes gaps at any viewport aspect or scroll offset.
 */
export function drawBackdropImage(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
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
  const visH = Math.min(h, Math.max(vh, 192))
  const scale = Math.max(1, w / img.naturalWidth, visH / img.naturalHeight)
  const dw = Math.ceil(img.naturalWidth * scale)
  const dh = Math.ceil(img.naturalHeight * scale)
  const dx = Math.round((cx - (z.x * TILE + (w - vw) / 2)) * 0.25)
  const rawBx = Math.round(x + (w - dw) / 2 + dx)
  const bx = Math.max(x + w - dw, Math.min(x, rawBx))
  let by: number
  if (h <= dh) {
    by = Math.round(y + h - dh)
  } else {
    const p = Math.max(0, Math.min(1, (cy - z.y * TILE) / Math.max(1, h - vh)))
    by = Math.round(y + p * (h - dh))
  }
  const prevSmooth = g.imageSmoothingEnabled
  g.imageSmoothingEnabled = false
  g.drawImage(img, bx, by, dw, dh)
  g.imageSmoothingEnabled = prevSmooth
  if (scrim && scrim.alpha > 0) {
    const prevAlpha = g.globalAlpha
    g.globalAlpha = prevAlpha * scrim.alpha
    g.fillStyle = scrim.color
    g.fillRect(x, y, w, h)
    g.globalAlpha = prevAlpha
  }
}
