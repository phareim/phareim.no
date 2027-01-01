/**
 * New Year in the NIGHT MARKET. The bombs in Whisper Woods were the KID's (`world/overworld.ts`), and with three of them
 * back he has rockets on a line by the fountain (`ny.given`). They go up at the first midnight that has the hero by the
 * fountain: five in nine seconds, and he waits for him as long as it is dark, as he said he would. Then it is done
 * (`ny.done`), and there is one small one over the market every midnight after. What the clock says is all that counts,
 * and it only runs with the Sun Prism home: before that it is never midnight. Elsewhere midnight passes and nothing is
 * spent.
 *
 * While the five fly nobody talks, no foe stirs and everybody looks up; the hero may walk, and one who stands still turns to look too. The
 * times are here, for the painter (`render/newyear.ts`) and the sounds to go by.
 */
import type { Input } from '../types'
import type { Ctx } from './combat'
import { DAY } from './day'
import { has, setFlag } from './map'
import { toDir } from './util'

/** The middle of the fountain, tiles; and how near it he is when he is by it. */
export const FOUNTAIN = { x: 119, y: 11 } as const
const BY = 5
/** How long after midnight he waits for him: till the blue of the morning. */
const DARK = DAY.nightEnd + 40
/** Where the KID stands to light them: at the end of the line. */
const LIGHTS = { x: 120.3, y: 14.3 } as const
/** Seconds without a touch before the hero sits down to it. */
export const SITS = 1.4

export type RocketShape = 'ring' | 'rays' | 'waffle' | 'carrot' | 'sun' | 'small'
/** When it leaves the line, when it opens, and when the last of it lets go (s). */
export interface Rocket { shape: RocketShape; up: number; open: number; gone: number }
export const FIVE: readonly Rocket[] = [
  { shape: 'ring', up: 0.7, open: 1.35, gone: 2.5 },
  { shape: 'rays', up: 1.7, open: 2.35, gone: 3.5 },
  { shape: 'waffle', up: 2.8, open: 3.45, gone: 4.7 },
  { shape: 'carrot', up: 4.2, open: 4.85, gone: 5.9 },
  { shape: 'sun', up: 5.6, open: 6.3, gone: 8.9 },
]
export const ONE: readonly Rocket[] = [{ shape: 'small', up: 0.3, open: 0.95, gone: 2 }]
/** When it is over, and the lamps are up again. */
export const yearLasts = (full: boolean) => full ? 9.6 : 3.4

/** Its share of a step, once the clock has moved: `was` is the hour before. */
export function stepNewYear(c: Ctx, dt: number, inp: Input, was: number | null) {
  const s = c.s
  const h = s.hero
  const hour = s.daytime
  if (hour === null || was === null || s.map.id !== 'overworld' || !has(s, 'ny.given')) { if (s.newYear) s.newYear = null; return }
  if (!s.newYear) {
    const full = !has(s, 'ny.done')
    const now = full
      ? hour >= DAY.midnight && hour < DARK && Math.hypot(h.x - FOUNTAIN.x, h.y - FOUNTAIN.y) < BY
      : was < DAY.midnight && hour >= DAY.midnight && s.area === 'NIGHT MARKET'
    // (Whoever is to draw them is not here yet: they hang where they hang, and he waits for that too.)
    if (!now || s.rockets === false) return
    s.newYear = { t: 0, full, still: 0 }
    if (full) s.map.projectiles.length = 0
    c.ev.push({ type: 'newYear', what: 'start', full })
  }
  const n = s.newYear
  const t = n.t
  n.t += dt
  for (const r of n.full ? FIVE : ONE) {
    if (t < r.up && n.t >= r.up) c.ev.push({ type: 'newYear', what: 'up', full: n.full })
    if (t < r.open && n.t >= r.open) c.ev.push({ type: 'newYear', what: r.shape === 'carrot' ? 'fut' : 'open', full: n.full })
  }
  // Everybody looks up, and the KID runs to his matches first (round the hero, that is to say not at all if he is in the way).
  for (const p of s.map.npcs) {
    if (p.look === 'rack' || Math.hypot(p.x - FOUNTAIN.x, p.y - FOUNTAIN.y) > 13) continue
    p.vx = p.vy = 0
    p.t = Math.max(p.t, 0.4)
    p.dir = 'up'
    if (!n.full || p.id !== 'kid') continue
    const dx = LIGHTS.x - p.x
    // (Up to the edge of the water, along it, and down: that way he is before the hero's nose and never through him.)
    const far = Math.abs(dx) > 0.5
    const dy = (far ? 13.5 : LIGHTS.y) - p.y
    const [u, v] = far && dy < -0.1 ? [0, dy] : [dx, dy]
    const way = Math.hypot(u, v)
    const step = Math.min(1, (4.5 * dt) / way)
    const near = Math.hypot(p.x + u * step - h.x, p.y + v * step - h.y)
    if (way < 0.05 || (near < 0.68 && near < Math.hypot(p.x - h.x, p.y - h.y))) continue
    p.x += u * step
    p.y += v * step
    if (far) p.dir = dx < 0 ? 'left' : 'right'
  }
  h.talkRest = Math.max(h.talkRest, 0.1)
  n.still = inp.move.x || inp.move.y || inp.aPress || inp.bPress || inp.rollPress ? 0 : n.still + dt
  if (n.still > SITS && h.act === 'idle') h.dir = 'up'
  if (n.t < yearLasts(n.full)) return
  if (n.full) {
    setFlag(s, 'ny.done')
    // (Nor does any come at him while he still sits there; and the KID has turned to him.)
    s.hush = true
    const kid = s.map.npcs.find(p => p.id === 'kid')
    if (kid) { kid.dir = toDir(h.x - kid.x, h.y - kid.y, 'down'); kid.t = 5 }
  }
  s.newYear = null
  c.ev.push({ type: 'newYear', what: 'over', full: n.full })
}
