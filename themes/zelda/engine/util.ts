/** Small pure helpers shared by the engine modules. */
import type { Dir, GameState, Vec } from '../types'

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by)

export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right']

export function dirVec(d: Dir): Vec {
  switch (d) {
    case 'up': return { x: 0, y: -1 }
    case 'down': return { x: 0, y: 1 }
    case 'left': return { x: -1, y: 0 }
    default: return { x: 1, y: 0 }
  }
}

export function dirAngle(d: Dir): number {
  switch (d) {
    case 'up': return -Math.PI / 2
    case 'down': return Math.PI / 2
    case 'left': return Math.PI
    default: return 0
  }
}

/** Dominant axis of (dx, dy) as a direction; `fallback` for a zero vector. */
export function toDir(dx: number, dy: number, fallback: Dir): Dir {
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return fallback
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right'
  return dy < 0 ? 'up' : 'down'
}

export function opposite(d: Dir): Dir {
  return d === 'up' ? 'down' : d === 'down' ? 'up' : d === 'left' ? 'right' : 'left'
}

/** Smallest absolute difference between two angles. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return Math.abs(d)
}

/** mulberry32 over state.rng — the only gameplay randomness. */
export function rnd(s: GameState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const rndRange = (s: GameState, lo: number, hi: number) => lo + rnd(s) * (hi - lo)
export const chance = (s: GameState, p: number) => rnd(s) < p
export function pick<T>(s: GameState, arr: readonly T[]): T {
  return arr[Math.floor(rnd(s) * arr.length) % arr.length]!
}

export const nextId = (s: GameState) => ++s.nextId

/** How far behind the hero Luna walks, along their trail (tiles). */
export const LUNA_GAP = 1.15

/** The point `gap` tiles back along a trail (its newest point last): its oldest one where the trail is shorter. */
export function trailPoint(trail: ReadonlyArray<{ x: number; y: number }>, gap: number): { x: number; y: number } {
  let need = gap
  let at = trail[trail.length - 1]!
  for (let i = trail.length - 1; i > 0; i--) {
    const a = trail[i]!
    const b = trail[i - 1]!
    const len = Math.hypot(a.x - b.x, a.y - b.y)
    if (len >= need) return { x: a.x + ((b.x - a.x) * need) / len, y: a.y + ((b.y - a.y) * need) / len }
    need -= len
    at = b
  }
  return { x: at.x, y: at.y }
}

/** Where a picture `wide` tiles across looks to have `mid` in the middle of it, and the hero (at `hx`) still in it, in the room `z`. */
export function gazeAt(mid: number, hx: number, z: { x: number; w: number }, wide: number): number {
  const half = Math.min(wide, z.w) / 2
  return clamp(clamp(mid, hx - half + 0.8, hx + half - 0.8), z.x + half, z.x + z.w - half)
}

/**
 * How many tiles of a room are seen from side to side. `GameState.sight` is the whole picture's grid; in a room the camera
 * stands nearer (`updateCamera` in `render/paper/stage.ts`): on an upright phone just under ten, on a wide screen by height.
 */
export function seenWide(sight?: { x: number; y: number }): number {
  if (!sight) return 99
  return sight.y > sight.x ? Math.min(sight.x, 9.4) : Math.min(sight.x, (11.5 * sight.x) / sight.y)
}
