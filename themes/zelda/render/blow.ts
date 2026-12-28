/**
 * The blow: what the player does most, and what is seen of it. The blade in his hand (`held`, `spun`; `blade` for anybody
 * who has one), the smear it leaves over the lit picture (`trail`), the rings and the stars it throws off, and the light
 * over the whole picture when something has struck (`flash`).
 *
 * The painter (`renderer.ts`) calls all of it and lends what it needs (`BlowEnv`). The blade goes on the hero's own
 * drawing, which a view may cut out as a card (so what swings below his feet is not on it); the trail, the rings, the
 * stars and the flash come after the light, on a layer in classic px that may have finer ones. How long a blow takes and
 * how far it reaches is the engine's affair (`engine/combat.ts`). An angle is the world's until `aim` has turned it.
 */
import type { GameEvent, GameState } from '../types'
import { FLIP_CHOP, SPIN_TIME, SUPER_CHARGE_TIME, TEMPEST, TILE, WINDUP } from '../types'
import { airTime, heroZ, swingAngle, swingDur } from '../engine/index'
import { bladeHeading } from './bladeAngles'
import type { Place, Vec } from './renderer'
import { echoSprite } from './sheet'
import type { Light } from './tiles'

type G = CanvasRenderingContext2D
const T = TILE

/** What the painter lends. */
export interface BlowEnv {
  /** Its clock (s). */
  time(): number
  /** A world angle as the view shows it. */
  aim(a: number): number
  /** The camera, px: a hand is told in the drawing's px, and its light stands in the world. */
  camera(): Vec
  /** The view draws the hero and his blade itself: only the light is wanted of the blade in his hand. */
  bare(): boolean
  /** A blade's sprite, its middle at (x, y), mirrored either way (in the finer px of a side map's picture by itself). */
  blit(g: G, name: string, fh: boolean, fv: boolean, x: number, y: number): void
}

/** Whose blade it is, and how it is held. */
export interface Blade {
  /** The Arc Blade, not the neon one. */
  arc?: boolean
  /** Not in its own colours: in the echo's two tones. */
  ink?: 'echo'
  /** From the hand to its middle, px across the picture and down it (none: 11, and as far down as across). */
  rx?: number
  ry?: number
}

/** Where the blade points instead of the swing or the held charge (the air's moves): a world angle, or with `screen` one on the screen (overhead, straight down: no way along the ground). */
export interface Held { a: number; reach: number; screen?: boolean }

/** FLIP CUT's chop: where, which way and when it came down (its pose and its arc hold a moment). */
export interface Chop { x: number; y: number; a: number; at: number }

/** A ring or a star as it was thrown off; `by` is the event it came of. */
export interface Burst { size: number; color: string; by?: GameEvent['type'] }

/** A light over the whole picture: how long it has left (s), its colour, and whether it is a blow to the hero himself. */
export interface Flash { t: number; color: string; struck?: true }
/** The hero is hit; and by a shock. */
export const HURT: Readonly<Flash> = { t: 0.12, color: '#ff3b5c', struck: true }
export const SHOCK: Readonly<Flash> = { t: 0.16, color: '#b6ff4a', struck: true }

export interface Blow {
  /** A blade in the hand at (x, y), pointing along `angle` on the picture, for anybody. */
  blade(g: G, x: number, y: number, angle: number, how?: Blade): void
  /** The hero's own on his drawing: in a swing, a held charge, or as `at` says, with its lights. (x, y) is his hand. */
  held(g: G, s: GameState, x: number, y: number, lights: Light[], at?: Held): void
  /** The same in the spin. */
  spun(g: G, s: GameState, x: number, y: number, lights: Light[]): void
  /** What the blade has just swept, over the lit picture: asked every frame, blow or no blow. */
  trail(g: G, s: GameState, place: Place, chop: Chop | null): void
  /** A ring `p` of its way out (0 to 1), its middle at `at`; `squash`: how flat the view shows a circle on the ground. */
  ring(g: G, at: Vec, b: Burst, p: number, squash: number): void
  /** The star where a blow lands, `p` of its way out. */
  star(g: G, at: Vec, b: Burst, p: number): void
  /** The light over the picture (vw × vh px) while it lasts (none under reduced motion: the hearts and the sound tell the blow). `s`: where he stands and which way he was thrown. */
  flash(g: G, s: GameState, f: Flash, vw: number, vh: number, reduced: boolean): void
}

export function createBlow(env: BlowEnv): Blow {
  function blade(g: G, x: number, y: number, angle: number, how: Blade = {}) {
    const { name: shape, fh, fv } = bladeHeading(angle)
    const name = how.arc ? shape.replace('sword_', 'sword2_') : shape
    const rx = how.rx ?? 11
    const mx = x + Math.cos(angle) * rx
    const my = y + Math.sin(angle) * (how.ry ?? rx)
    if (!how.ink) { env.blit(g, name, fh, fv, mx, my); return }
    const c = echoSprite(name, fh, fv)
    g.drawImage(c, Math.round(mx - c.width / 2), Math.round(my - c.height / 2))
  }

  function held(g: G, s: GameState, x: number, y: number, lights: Light[], at?: Held) {
    const h = s.hero
    const { arc } = s.inv
    let wa: number
    let reach = 11
    const p = h.swing ? h.swing.t / swingDur(h.swing) : 0
    if (at) { wa = at.a; reach = at.reach }
    else if (h.swing) wa = swingAngle(h.swing, p)
    else {
      wa = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[h.dir]
      reach = 9
    }
    // The lights stand in the world, so they go by the world's angle; the sprite by the one the view shows.
    const a = at?.screen ? wa : env.aim(wa)
    const time = env.time()
    const cam = env.camera()
    const charged = !at && !h.swing && h.charge >= 0.55
    const superCharged = !at && !h.swing && h.charge >= SUPER_CHARGE_TIME
    const hx = (x + cam.x) / T
    const hy = (y + cam.y) / T
    const color = superCharged ? '#ff2fa0' : (arc || h.swing?.cleave || h.swing?.riposte) ? '#ffd23f' : '#2ff3ff'
    lights.push({ x: hx + (at?.screen ? 0 : Math.cos(wa)), y: hy + (at?.screen ? 0 : Math.sin(wa)), r: superCharged ? 3.2 : charged ? 2.6 : h.swing || at ? 2.4 : 1.8, color, a: charged ? (Math.floor(time * 12) % 2 ? 1 : 0.5) : 0.7 })
    // The sweep's trail lights the ground behind the blade.
    if (h.swing && !at) for (let k = 1; k <= 2; k++) {
      const q = p - 0.12 * k
      if (q < (h.swing.n === undefined ? 0 : WINDUP)) break
      const ta = swingAngle(h.swing, q)
      lights.push({ x: hx + Math.cos(ta) * 0.9, y: hy + Math.sin(ta) * 0.9, r: 1.4, color, a: k === 1 ? 0.5 : 0.2 })
    }
    if (env.bare()) return
    blade(g, x, y, a, { arc, rx: reach })
    if (charged && Math.floor(time * 12) % 2 === 0) {
      const tx = Math.round(x + Math.cos(a) * 17)
      const ty = Math.round(y + Math.sin(a) * 17)
      if (superCharged) {
        g.fillStyle = '#ff2fa0'
        g.fillRect(tx - 2, ty, 5, 1)
        g.fillRect(tx, ty - 2, 1, 5)
        g.fillStyle = '#ffd23f'
        g.fillRect(tx - 1, ty - 1, 3, 3)
      }
      g.fillStyle = '#ffffff'
      g.fillRect(tx - 1, ty, 3, 1)
      g.fillRect(tx, ty - 1, 1, 3)
    }
  }

  function spun(g: G, s: GameState, x: number, y: number, lights: Light[]) {
    const h = s.hero
    const sup = !!h.spin?.super
    const dur = sup ? SPIN_TIME * 1.45 : SPIN_TIME
    const turns = sup ? 2 : 1
    const p = h.spin ? h.spin.t / dur : 0
    const base = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[h.dir]
    const a = env.aim(base) + p * Math.PI * 2 * turns
    lights.push({ x: h.x, y: h.y, r: sup ? 4.2 : 3.2, color: sup ? '#ffd23f' : '#2ff3ff', a: sup ? 0.95 : 0.8 })
    if (env.bare()) return
    const rx = sup ? 14 : 12
    blade(g, x, y, a, { arc: s.inv.arc, rx, ry: rx - 1 })
  }

  /** The chain's finisher, held on screen a moment after the swing ends. */
  let lastSwing: { sw: NonNullable<GameState['hero']['swing']>; x: number; y: number } | null = null
  let lingerAt = -1

  /**
   * The blade's smear: a crescent of hard pixels over the arc the blade has just swept, white at its head, then
   * cyan (gold for the Arc Blade), then a dithered deep tail, at the finest px the layer has. It is the circle the
   * blade's sprite sweeps round the hero's hand on the screen (`rOut` px), each px at the world angle the view's
   * ground gives its direction (`place`), so it follows the blade in every view. The chain's finisher is wider and
   * lingers a moment; the spin's goes round the whole circle.
   */
  function trail(g: G, s: GameState, place: Place, chop: Chop | null) {
    const h = s.hero
    const { arc } = s.inv
    const time = env.time()
    let head: number, tail: number, rOut: number, fade = 1
    // The finisher's linger keeps only the rim, narrowing as it fades: a thin crescent, not the swept wedge.
    let rim = 0
    let lift = 0
    let hx = h.x, hy = h.y
    let smearMid = arc ? '#ffd23f' : '#2ff3ff'
    let smearDeep = arc ? '#9a4ff0' : '#1a9fc4'
    if (h.swing) {
      const sw = h.swing
      const p = Math.min(1, sw.t / swingDur(sw))
      const from = sw.n === undefined ? 0 : WINDUP
      if (p <= from + 0.02) { lastSwing = null; return }
      head = swingAngle(sw, p)
      tail = swingAngle(sw, Math.max(from, p - (sw.cleave ? 0.62 : sw.n === 2 || sw.riposte ? 0.5 : 0.35)))
      rOut = (arc ? 18 : 16) * (sw.cleave ? 1.32 : sw.riposte ? 1.24 : sw.n === 2 ? 1.15 : 1)
      if (sw.cleave) { smearMid = '#ffd23f'; smearDeep = '#ff2fa0' }
      else if (sw.riposte) { smearMid = '#ffd23f'; smearDeep = '#fff4ff' }
      lastSwing = sw.n === 2 || sw.cleave ? { sw: { ...sw }, x: h.x, y: h.y } : null
      lingerAt = -1
    } else if (h.spin) {
      const sup = !!h.spin.super
      const dur = sup ? SPIN_TIME * 1.45 : SPIN_TIME
      const turns = sup ? 2 : 1
      const p = Math.min(1, h.spin.t / dur)
      const base = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[h.dir]
      head = base + Math.PI * 2 * turns * p
      tail = head - Math.min(Math.PI * 2 * turns * p, sup ? Math.PI * 1.65 : Math.PI * 1.25)
      rOut = (arc ? 20 : 18) * (sup ? 1.25 : 1)
      if (sup) { smearMid = '#ffd23f'; smearDeep = '#ff2fa0' }
      lastSwing = null
    } else if (h.air?.kind === 'tempest') {
      // The tempest's whirl, round and round, in the air.
      const p = Math.min(1, h.air.t / airTime('tempest'))
      head = h.air.a + Math.PI * 2 * TEMPEST.turns * p
      tail = head - Math.min(Math.PI * 2 * TEMPEST.turns * p, Math.PI * 1.4)
      rOut = arc ? 21 : 19
      lift = heroZ(h)
      lastSwing = null
    } else if (chop && time - chop.at < 0.1 && time >= chop.at) {
      // FLIP CUT's chop: the whole arc at once, thinning out.
      fade = 1 - (time - chop.at) / 0.1
      head = chop.a + FLIP_CHOP.arc / 2
      tail = chop.a - FLIP_CHOP.arc / 2
      rOut = (arc ? 20 : 18) * 1.1
      rim = rOut * (0.35 + 0.4 * (1 - fade))
      hx = chop.x
      hy = chop.y
      lastSwing = null
    } else if (lastSwing) {
      // The finisher's smear stays a moment after the blow, thinning out.
      if (lingerAt < 0) lingerAt = time
      fade = 1 - (time - lingerAt) / 0.06
      if (fade <= 0 || time < lingerAt) { lastSwing = null; return }
      const sw = lastSwing.sw
      head = swingAngle(sw, 1)
      tail = swingAngle(sw, 0.5)
      rOut = (arc ? 18 : 16) * 1.15
      rim = rOut * (0.6 + 0.3 * (1 - fade))
      hx = lastSwing.x
      hy = lastSwing.y
    } else return
    const span0 = Math.abs(head - tail)
    if (span0 < 0.05) return
    const dirS = head > tail ? 1 : -1
    // The ground's axes on the scene at the hero, and back.
    const o = place(hx, hy)
    const ex = place(hx + 1, hy)
    const ey = place(hx, hy + 1)
    const ax = ex.x - o.x, ay = ex.y - o.y, bx = ey.x - o.x, by = ey.y - o.y
    const det = ax * by - bx * ay
    if (Math.abs(det) < 1e-6) return
    // The hand: 7 px up over the feet, as the classic painter holds the blade.
    const hand = place(hx, hy + 6 / T, 7 / T + lift)
    const px = hand.x
    const py = hand.y
    const mid = smearMid
    const deep = smearDeep
    // Crisp 3-band crescent polygon along the swept arc (white head, bright mid, soft deep tail).
    const band = (ageStart: number, ageEnd: number, steps: number, col: string, alpha: number) => {
      if (alpha <= 0.01) return
      g.beginPath()
      for (let i = 0; i <= steps; i++) {
        const age = ageStart + (ageEnd - ageStart) * (i / steps)
        const ang = head - dirS * span0 * age
        const cs = Math.cos(ang), sn = Math.sin(ang)
        const sx = ax * cs + bx * sn, sy = ay * cs + by * sn
        const inv = 1 / (Math.hypot(sx, sy) || 1)
        const ox = px + sx * inv * rOut
        const oy = py + sy * inv * rOut
        if (i === 0) g.moveTo(ox, oy)
        else g.lineTo(ox, oy)
      }
      for (let i = steps; i >= 0; i--) {
        const age = ageStart + (ageEnd - ageStart) * (i / steps)
        const ang = head - dirS * span0 * age
        const cs = Math.cos(ang), sn = Math.sin(ang)
        const sx = ax * cs + bx * sn, sy = ay * cs + by * sn
        const inv = 1 / (Math.hypot(sx, sy) || 1)
        const rIn = Math.min(rOut - 0.5, Math.max(5 + rOut * 0.45 * age, rim))
        g.lineTo(px + sx * inv * rIn, py + sy * inv * rIn)
      }
      g.closePath()
      g.fillStyle = col
      g.globalAlpha = alpha
      g.fill()
    }
    const segs = Math.max(4, Math.min(14, Math.ceil(span0 * 4)))
    band(0.55, 1, segs, deep, fade * 0.52)
    band(0.15, 0.55, segs, mid, fade * 0.94)
    band(0, 0.15, Math.max(3, Math.ceil(segs * 0.5)), '#fff4ff', fade)
    g.globalAlpha = 1
  }

  function ring(g: G, at: Vec, b: Burst, p: number, squash: number) {
    const { x, y } = at
    const rad = 4 + p * 16 * b.size
    g.globalAlpha = 1 - p
    g.strokeStyle = b.color
    g.lineWidth = 1
    g.beginPath()
    if (squash === 1) g.arc(Math.round(x), Math.round(y), rad, 0, Math.PI * 2)
    else g.ellipse(Math.round(x), Math.round(y), rad, rad * squash, 0, 0, Math.PI * 2)
    g.stroke()
    g.globalAlpha = 1
  }

  /** Four rays out from a white core, growing then gone. */
  function star(g: G, at: Vec, b: Burst, p: number) {
    const x = Math.round(at.x)
    const y = Math.round(at.y)
    const len = Math.round(3 + (b.size - 3) * Math.min(1, p * 1.6))
    // The rays in the blow's colour, white toward the middle; short diagonals between them; a dark rim so it
    // reads on a foe flashing white.
    g.globalAlpha = 0.5
    g.fillStyle = '#0b0616'
    g.fillRect(x - len, y - 1, len * 2 + 1, 3)
    g.fillRect(x - 1, y - len, 3, len * 2 + 1)
    g.globalAlpha = 1
    g.fillStyle = b.color
    g.fillRect(x - len, y, len * 2 + 1, 1)
    g.fillRect(x, y - len, 1, len * 2 + 1)
    const d = Math.round(len * 0.45)
    for (let i = 1; i <= d; i++) { g.fillRect(x - i, y - i, 1, 1); g.fillRect(x + i, y - i, 1, 1); g.fillRect(x - i, y + i, 1, 1); g.fillRect(x + i, y + i, 1, 1) }
    const w = Math.max(1, Math.round(len / 2))
    g.fillStyle = '#ffffff'
    g.fillRect(x - w, y, w * 2 + 1, 1)
    g.fillRect(x, y - w, 1, w * 2 + 1)
    g.fillRect(x - 1, y - 1, 2, 2)
  }

  function flash(g: G, _s: GameState, f: Flash, vw: number, vh: number, reduced: boolean) {
    if (reduced) return
    g.globalAlpha = Math.min(0.55, f.t * 2.2)
    g.fillStyle = f.color
    g.fillRect(0, 0, vw, vh)
    g.globalAlpha = 1
  }

  return { blade, held, spun, trail, ring, star, flash }
}
