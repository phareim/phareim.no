/**
 * What drifts in a realm's air in the 16-bit view (`../looks.ts` `MOOD`):
 * snow falling, glowing spores rising, dust and petals on the wind. A few
 * dozen pixels a frame on the effects layer, in classic px over the view
 * (`vx`, `vy` its corner in the world), each one a pure function of the time,
 * so nothing is kept between frames. They slide a little slower than the
 * ground as the camera moves, so they read as air between the eye and it.
 */
import type { Life, Mood } from '../looks'
import { TILE } from '../../types'
import { hash2, type Light } from '../tiles'

type G = CanvasRenderingContext2D

const wrap = (v: number, n: number) => ((v % n) + n) % n

/** Draws the look's air on `g`; spores that glow add their light to `lights` (world tiles). */
export function realmAir(g: G, mood: Mood, vx: number, vy: number, vw: number, vh: number, time: number, lights: Light[]): void {
  const n = mood.count
  if (!n || mood.particles === 'none') return
  const cols = mood.colors
  const t = time
  for (let i = 0; i < n; i++) {
    const a = hash2(i, 1, 71)
    const b = hash2(i, 2, 71)
    const c = cols[i % cols.length]!
    // Nearer ones (a third) are bigger, faster and slide more with the camera.
    const near = i % 3 === 0
    const par = near ? 0.85 : 0.6
    switch (mood.particles) {
      case 'snow': {
        const fall = (near ? 16 : 9) + b * 6
        const x = wrap(a * 900 - vx * par + Math.sin(t * 0.8 + i * 1.7) * 5 + t * 4, vw)
        const y = wrap(b * 700 - vy * par + t * fall, vh)
        g.globalAlpha = near ? 0.95 : 0.7
        g.fillStyle = c
        g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, near ? 1 : 0.5, near ? 1 : 0.5)
        break
      }
      case 'spores': {
        const rise = 2.5 + b * 3
        const x = wrap(a * 900 - vx * par + Math.sin(t * 0.5 + i * 2.3) * 7, vw)
        const y = wrap(b * 700 - vy * par - t * rise, vh)
        const pulse = 0.55 + 0.45 * Math.sin(t * (1.3 + a) + i)
        g.globalAlpha = 0.25 * pulse
        g.fillStyle = c
        g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3)
        g.globalAlpha = 0.9 * pulse
        g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, 1, 1)
        // Every sixth one lights the ground under it a little.
        if (i % 6 === 0) lights.push({ x: (x + vx) / TILE, y: (y + vy) / TILE, r: 1.6, color: c, a: 0.45 * pulse })
        break
      }
      case 'dust': {
        const drift = (near ? 14 : 8) + b * 8
        const x = wrap(a * 900 - vx * par + t * drift, vw)
        const y = wrap(b * 700 - vy * par + Math.sin(t * 0.6 + i * 1.3) * 6, vh)
        g.globalAlpha = (near ? 0.55 : 0.35) * (0.6 + 0.4 * Math.sin(t * 0.9 + i))
        g.fillStyle = c
        g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, near ? 1 : 0.5, 0.5)
        break
      }
      case 'petals': {
        const x = wrap(a * 900 - vx * par + t * (6 + b * 6), vw)
        const y = wrap(b * 700 - vy * par + t * (4 + a * 3) + Math.sin(t * 1.4 + i) * 4, vh)
        const wob = Math.sin(t * 3 + i * 2.1)
        g.globalAlpha = 0.85
        g.fillStyle = c
        g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, wob > 0 ? 1 : 0.5, 0.5)
        break
      }
    }
  }
  g.globalAlpha = 1
}

/** What `realmLife` needs of the view: where a world point is on the effects layer, the tile at a place, the tiles in view. */
export interface LifeView {
  /** A world point (tiles; z up, in tiles) on the effects layer (classic px, whole hi-res px). */
  place(x: number, y: number, z: number): { x: number; y: number }
  tile(x: number, y: number): string
  /** The tiles in view, and the view's size in classic px. */
  x0: number; y0: number; x1: number; y1: number
  vw: number; vh: number
  /** One hi-res px in classic px (a dot's size). */
  px: number
}

const isWater = (t: string) => t === '~' || t === 'ω'
const isOpen = (t: string) => t !== '~' && t !== 'ω' && t !== '#' && t !== '%' && t !== '^' && t !== 'T' && t !== 'H' && t !== 'M'

/**
 * Atmospheric accents in a realm's air (`looks.ts` `Life`), each a pure function of time and world position:
 * paper lanterns rising off open water and quartz glinting on the sand. Ambient wildlife (birds, gulls,
 * butterflies, jumping fish) is drawn as crisp pixel sprites by `../wildlife.ts`. Under reduced motion the
 * time is 0 and transient glints are omitted.
 */
export function realmLife(g: G, life: readonly Life[], v: LifeView, time: number, lights: Light[]): void {
  const t = time
  const u = v.px
  /** Each cell of `n` tiles in view, with the cell's own hash. */
  const cells = (n: number, salt: number, each: (cx: number, cy: number, h: number) => void) => {
    for (let cy = Math.floor(v.y0 / n); cy <= Math.floor(v.y1 / n); cy++) {
      for (let cx = Math.floor(v.x0 / n); cx <= Math.floor(v.x1 / n); cx++) each(cx, cy, hash2(cx, cy, salt))
    }
  }
  for (const kind of life) {
    switch (kind) {
      case 'lanterns':
        // Paper lanterns let go on the water, rising slowly and drifting with the wind, warm against the snow.
        cells(5, 91, (cx, cy, h) => {
          if (h > 0.7) return
          const bx = cx * 5 + Math.floor(hash2(cx, cy, 92) * 5)
          const by = cy * 5 + Math.floor(hash2(cx, cy, 93) * 5)
          if (!isWater(v.tile(bx, by))) return
          const ph = (t / 30 + h * 7) % 1
          const x = bx + 0.5 + Math.sin(t * 0.4 + h * 20) * 0.35 + ph * 1.2
          const y = by + 0.5 - ph * 0.6
          const z = 0.3 + ph * 4
          const a = Math.min(1, ph * 8) * Math.min(1, (1 - ph) * 3)
          const p = v.place(x, y, z)
          // A paper lantern: its warm glow round it, the body, a hot heart, a dark rim on top.
          g.globalAlpha = 0.22 * a
          g.fillStyle = '#ffb13f'
          g.fillRect(p.x - 4 * u, p.y - 5 * u, 10 * u, 10 * u)
          g.globalAlpha = a
          g.fillRect(p.x - u, p.y - 2 * u, 4 * u, 5 * u)
          g.fillStyle = '#fff1b0'
          g.fillRect(p.x, p.y, 2 * u, 2 * u)
          g.fillStyle = '#8a3a2a'
          g.fillRect(p.x - u, p.y - 3 * u, 4 * u, u)
          lights.push({ x, y, z, r: 1.8, color: '#ffb13f', a: 0.7 * a })
        })
        break
      case 'glints':
        // Quartz in the sand catching the sun, one grain at a time.
        if (!t) break
        cells(2, 95, (cx, cy, h) => {
          if (h > 0.45) return
          const x = cx * 2 + hash2(cx, cy, 96) * 2
          const y = cy * 2 + hash2(cx, cy, 97) * 2
          const ph = (t * 0.35 + h * 13) % 1
          if (ph > 0.07 || !isOpen(v.tile(Math.floor(x), Math.floor(y)))) return
          const k = Math.sin((ph / 0.07) * Math.PI)
          const p = v.place(x, y, 0)
          g.globalAlpha = k
          g.fillStyle = '#ffffff'
          g.fillRect(p.x, p.y, u, u)
          if (k > 0.6) {
            g.globalAlpha = k * 0.7
            g.fillStyle = '#fff1b0'
            g.fillRect(p.x - u, p.y, u, u); g.fillRect(p.x + u, p.y, u, u)
            g.fillRect(p.x, p.y - u, u, u); g.fillRect(p.x, p.y + u, u, u)
          }
        })
        break
      // Wildlife (`butterflies`, `birds`, `gulls`, `fish`) is handled by `../wildlife.ts`.
      case 'butterflies': case 'birds': case 'gulls': case 'fish':
        break
    }
  }
  g.globalAlpha = 1
}
