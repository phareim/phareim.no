import type { GameEvent, World } from '../types'
import {
  CYAN, GOLD, L, MID, NEAR, ORANGE, PINK, SKY,
  clamp, disc, glow, hash, poly, rect,
  type Pt, type Scene, type View,
} from './core'

// World-space flat-polygon particles, expanding signal rings, camera shake and
// brief screen flashes. Strictly visual (lives in the renderer, never touches
// engine state or determinism). Suppressed cleanly under reduced motion.

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  grav: number
  size: number
  color: string
  glow: boolean
  life: number
  maxLife: number
  /** 'sq' = crisp block, 'shard' = angled diamond, 'streak' = velocity bar */
  shape: 'sq' | 'shard' | 'streak'
}

interface Ring {
  x: number
  y: number
  r0: number
  r1: number
  color: string
  life: number
  maxLife: number
  sides: number
}

interface Flash {
  color: string
  a: number
  life: number
  maxLife: number
}

export interface FxState {
  particles: Particle[]
  rings: Ring[]
  shakeT: number
  shakeMax: number
  shakeMag: number
  flash: Flash | null
  seed: number
  lastTime: number
  lastWorld: World | null
  beastDustAcc: number
  chainSparkAcc: number
}

const MAX_PARTICLES = 140

export function createFxState(): FxState {
  return {
    particles: [],
    rings: [],
    shakeT: 0,
    shakeMax: 0.01,
    shakeMag: 0,
    flash: null,
    seed: 1,
    lastTime: 0,
    lastWorld: null,
    beastDustAcc: 0,
    chainSparkAcc: 0,
  }
}

function rnd(fx: FxState): number {
  fx.seed = (fx.seed + 1) | 0
  return hash(fx.seed * 7919 + 17)
}

function addParticle(fx: FxState, p: Particle): void {
  if (fx.particles.length >= MAX_PARTICLES) fx.particles.shift()
  fx.particles.push(p)
}

function addRing(fx: FxState, x: number, y: number, r0: number, r1: number, color: string, dur: number, sides = 12): void {
  fx.rings.push({ x, y, r0, r1, color, life: dur, maxLife: dur, sides })
}

function addShake(fx: FxState, mag: number, dur: number): void {
  if (mag >= fx.shakeMag || fx.shakeT <= 0.02) {
    fx.shakeMag = mag
    fx.shakeT = Math.max(fx.shakeT, dur)
    fx.shakeMax = Math.max(fx.shakeT, 0.01)
  }
}

function addFlash(fx: FxState, color: string, a: number, dur: number): void {
  fx.flash = { color, a, life: dur, maxLife: dur }
}

function burst(
  fx: FxState,
  x: number,
  y: number,
  n: number,
  opts: {
    color: string
    glow?: boolean
    speed?: [number, number]
    angle?: [number, number]
    grav?: number
    size?: [number, number]
    life?: [number, number]
    shape?: Particle['shape']
  },
): void {
  const [s0, s1] = opts.speed ?? [40, 180]
  const [a0, a1] = opts.angle ?? [-Math.PI, 0]
  const [z0, z1] = opts.size ?? [2, 4]
  const [l0, l1] = opts.life ?? [0.22, 0.52]
  for (let i = 0; i < n; i++) {
    const ang = a0 + rnd(fx) * (a1 - a0)
    const spd = s0 + rnd(fx) * (s1 - s0)
    const life = l0 + rnd(fx) * (l1 - l0)
    addParticle(fx, {
      x: x + (rnd(fx) - 0.5) * 6,
      y: y + (rnd(fx) - 0.5) * 6,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      grav: opts.grav ?? 380,
      size: z0 + rnd(fx) * (z1 - z0),
      color: opts.color,
      glow: !!opts.glow,
      life,
      maxLife: life,
      shape: opts.shape ?? 'sq',
    })
  }
}

/** Feed drained engine events into the visual FX layer. */
export function ingestFxEvents(fx: FxState, events: readonly GameEvent[], world: World, accent: string): void {
  const p = world.player
  const f = p.facing < 0 ? -1 : 1
  const muzzleX = p.x + f * 22
  const muzzleY = p.y - (p.crouching ? 13 : 36)

  for (const e of events) {
    switch (e.type) {
      case 'shot':
        burst(fx, muzzleX, muzzleY, 5, {
          color: accent, glow: true, speed: [80, 220],
          angle: f > 0 ? [-0.5, 0.5] : [Math.PI - 0.5, Math.PI + 0.5],
          grav: 0, size: [1.8, 3.2], life: [0.08, 0.18], shape: 'streak',
        })
        break
      case 'beam':
        addShake(fx, 3.2, 0.24)
        addFlash(fx, accent, 0.14, 0.12)
        addRing(fx, muzzleX, muzzleY, 4, 34, accent, 0.24, 10)
        burst(fx, muzzleX, muzzleY, 14, {
          color: '#ffffff', glow: true, speed: [120, 340],
          angle: f > 0 ? [-0.65, 0.65] : [Math.PI - 0.65, Math.PI + 0.65],
          grav: 60, size: [2, 4.5], life: [0.16, 0.34], shape: 'shard',
        })
        break
      case 'chargeFull':
        addRing(fx, muzzleX, muzzleY, 2, 22, '#ffffff', 0.2, 8)
        break
      case 'shield': {
        const sx = e.owner === 'player' ? p.x + f * 24 : (world.shields.find(s => s.owner === 'guard')?.x ?? p.x)
        const sy = e.owner === 'player' ? p.y - 28 : (world.shields.find(s => s.owner === 'guard')?.y ?? p.y) - 30
        const c = e.owner === 'player' ? accent : PINK
        burst(fx, sx, sy, 8, { color: c, glow: true, speed: [30, 120], angle: [-Math.PI, Math.PI], grav: -40, size: [1.8, 3.2], life: [0.18, 0.36], shape: 'shard' })
        break
      }
      case 'shieldHit': {
        const sh = world.shields[0]
        const sx = sh ? sh.x : p.x + f * 24
        const sy = sh ? sh.y - sh.h * 0.55 : p.y - 30
        const c = sh?.owner === 'player' ? accent : PINK
        addShake(fx, 1.4, 0.1)
        burst(fx, sx, sy, 9, { color: '#ffffff', glow: true, speed: [90, 240], angle: [-Math.PI, Math.PI], grav: 120, size: [1.6, 3], life: [0.14, 0.28], shape: 'streak' })
        burst(fx, sx, sy, 5, { color: c, glow: true, speed: [50, 160], angle: [-Math.PI, Math.PI], grav: 200, size: [2, 3.5], life: [0.2, 0.38], shape: 'shard' })
        break
      }
      case 'shieldBreak': {
        const playerShield = world.shields.find(s => s.owner === 'player')
        const alertGuard = world.actors.find(a => a.kind === 'guard' && a.state === 'alert')
        const isGuard = !!playerShield && !!alertGuard && alertGuard.kind === 'guard'
        const sx = isGuard ? alertGuard.x + alertGuard.facing * 26 : p.x + f * 24
        const sy = (isGuard ? alertGuard.y : p.y) - 30
        const col = isGuard ? PINK : accent
        addShake(fx, 2.8, 0.22)
        addRing(fx, sx, sy, 6, 44, '#ffffff', 0.26, 8)
        burst(fx, sx, sy, 18, { color: col, glow: true, speed: [80, 260], angle: [-Math.PI, Math.PI], grav: 420, size: [2.2, 5], life: [0.28, 0.58], shape: 'shard' })
        break
      }
      case 'bolt': {
        const g = world.actors.find(a => a.kind === 'guard' && a.state === 'alert')
        if (g && g.kind === 'guard') {
          const gf = g.facing < 0 ? -1 : 1
          burst(fx, g.x + gf * 22, g.y - (g.crouch ? 20 : 36), 5, {
            color: PINK, glow: true, speed: [70, 190],
            angle: gf > 0 ? [-0.45, 0.45] : [Math.PI - 0.45, Math.PI + 0.45],
            grav: 0, size: [1.6, 3], life: [0.09, 0.18], shape: 'streak',
          })
        }
        break
      }
      case 'guardDie': {
        const g = world.actors.find(a => a.kind === 'guard' && a.state === 'dying' && a.t < 0.1)
        const gx = g ? g.x : p.x + f * 120
        const gy = g ? g.y - 34 : p.y - 34
        addShake(fx, 2.2, 0.18)
        burst(fx, gx, gy, 16, { color: PINK, glow: true, speed: [40, 180], angle: [-Math.PI, Math.PI], grav: -30, size: [2, 4.2], life: [0.28, 0.62], shape: 'shard' })
        burst(fx, gx, gy, 8, { color: '#ffffff', glow: true, speed: [20, 110], angle: [-Math.PI, 0], grav: -60, size: [1.6, 2.8], life: [0.16, 0.34], shape: 'sq' })
        break
      }
      case 'doorDeflect': {
        const door = world.platforms.find(pl => pl.kind === 'door')
        const dx = door ? door.x : p.x + f * 90
        const dy = p.y - 34
        addShake(fx, 1.2, 0.09)
        addRing(fx, dx, dy, 3, 20, PINK, 0.18, 8)
        burst(fx, dx, dy, 10, { color: PINK, glow: true, speed: [80, 220], angle: [Math.PI * 0.6, Math.PI * 1.4], grav: 240, size: [1.8, 3.4], life: [0.16, 0.34], shape: 'streak' })
        break
      }
      case 'door': {
        const dx = world.chapter === 4 ? 1463 : p.x + f * 120
        const dy = world.chapter === 4 ? 340 : p.y - 70
        addShake(fx, 4.8, 0.38)
        addFlash(fx, PINK, 0.22, 0.18)
        addRing(fx, dx, dy, 8, 84, PINK, 0.36, 12)
        burst(fx, dx, dy, 24, { color: PINK, glow: true, speed: [90, 320], angle: [-Math.PI, Math.PI], grav: 480, size: [2.6, 6], life: [0.32, 0.72], shape: 'shard' })
        burst(fx, dx, dy, 12, { color: '#ffffff', glow: true, speed: [60, 200], angle: [-Math.PI, Math.PI], grav: 300, size: [2, 4], life: [0.18, 0.36], shape: 'sq' })
        break
      }
      case 'kickHit':
      case 'leechDie':
        addShake(fx, 1.3, 0.08)
        burst(fx, p.x + f * 26, p.y - 8, 8, { color: PINK, glow: true, speed: [60, 170], angle: [-Math.PI * 0.85, -0.15], grav: 420, size: [1.6, 3], life: [0.18, 0.38], shape: 'sq' })
        break
      case 'splash':
        burst(fx, p.x, p.y - 6, 14, { color: '#8ad4ff', glow: false, speed: [70, 200], angle: [-Math.PI * 0.85, -Math.PI * 0.15], grav: 520, size: [2, 4], life: [0.25, 0.55], shape: 'sq' })
        break
      case 'stroke':
        burst(fx, p.x, p.y - 24, 5, { color: '#9fb2e8', glow: false, speed: [25, 80], angle: [-Math.PI, Math.PI], grav: -45, size: [1.6, 2.8], life: [0.22, 0.45], shape: 'sq' })
        break
      case 'climb':
        burst(fx, p.x + f * 10, p.y - 4, 6, { color: '#9fb2e8', glow: false, speed: [30, 95], angle: [-Math.PI * 0.9, -0.2], grav: 320, size: [1.6, 2.8], life: [0.18, 0.38], shape: 'sq' })
        break
      case 'land':
        if (e.hard) {
          addShake(fx, 2.4, 0.18)
          burst(fx, p.x, p.y - 2, 12, { color: '#9fb2e8', glow: false, speed: [40, 150], angle: [-Math.PI, 0], grav: 320, size: [2, 4], life: [0.22, 0.48], shape: 'sq' })
        } else {
          burst(fx, p.x, p.y - 2, 4, { color: '#6d6a9a', glow: false, speed: [20, 75], angle: [-Math.PI, 0], grav: 240, size: [1.5, 2.6], life: [0.14, 0.28], shape: 'sq' })
        }
        break
      case 'step':
        if (p.sprintT > 0.3) {
          burst(fx, p.x - f * 6, p.y - 2, 3, { color: '#6d6a9a', glow: false, speed: [20, 65], angle: f > 0 ? [-Math.PI, -Math.PI * 0.55] : [-Math.PI * 0.45, 0], grav: 220, size: [1.4, 2.6], life: [0.14, 0.28], shape: 'sq' })
        }
        break
      case 'rockfall':
        addShake(fx, 1.2, 0.16)
        break
      case 'rockLand': {
        const rock = world.hazards.find(hz => hz.kind === 'rockfall' && hz.state === 'landed')
        const rx = rock && rock.kind === 'rockfall' ? rock.x + rock.w * 0.5 : p.x + 80
        const ry = rock && rock.kind === 'rockfall' ? rock.y + rock.h : p.y
        addShake(fx, 4.4, 0.34)
        burst(fx, rx, ry - 4, 20, { color: '#9fb2e8', glow: false, speed: [60, 230], angle: [-Math.PI, 0], grav: 520, size: [2.4, 5.2], life: [0.28, 0.64], shape: 'shard' })
        break
      }
      case 'cageCreak':
        if (world.cage) {
          burst(fx, world.cage.pivotX, world.cage.pivotY + 6, 4, { color: GOLD, glow: true, speed: [30, 110], angle: [0.2, Math.PI - 0.2], grav: 440, size: [1.6, 2.6], life: [0.18, 0.36], shape: 'sq' })
        }
        break
      case 'cageSnap':
        if (world.cage) {
          addShake(fx, 2.6, 0.2)
          burst(fx, world.cage.pivotX, world.cage.pivotY + 8, 14, { color: GOLD, glow: true, speed: [60, 220], angle: [0, Math.PI], grav: 520, size: [2, 3.8], life: [0.24, 0.52], shape: 'shard' })
        }
        break
      case 'cageCrash':
        addShake(fx, 5.2, 0.42)
        addFlash(fx, '#f4f0ff', 0.16, 0.12)
        if (world.cage) {
          burst(fx, world.cage.x, world.groundY - 4, 22, { color: '#9fb2e8', glow: false, speed: [70, 260], angle: [-Math.PI, 0], grav: 500, size: [2.4, 5.2], life: [0.28, 0.65], shape: 'shard' })
        }
        break
      case 'beastRoar':
        addShake(fx, 3.4, 0.42)
        break
      case 'beastPounce':
        addShake(fx, 4.6, 0.35)
        addFlash(fx, PINK, 0.25, 0.16)
        break
      case 'thunder':
        addShake(fx, 2.2, 0.26)
        break
      case 'gun':
        addRing(fx, p.x, p.y - 26, 4, 42, GOLD, 0.36, 10)
        burst(fx, p.x, p.y - 24, 12, { color: GOLD, glow: true, speed: [40, 140], angle: [-Math.PI, 0], grav: -40, size: [2, 3.6], life: [0.3, 0.6], shape: 'shard' })
        break
      case 'lamp':
        if (e.final) {
          addShake(fx, 3.6, 0.48)
          addFlash(fx, GOLD, 0.38, 0.45)
          addRing(fx, p.x, p.y - 40, 10, 220, GOLD, 0.85, 16)
          addRing(fx, p.x, p.y - 40, 6, 150, ORANGE, 0.65, 14)
          burst(fx, p.x, p.y - 40, 30, { color: GOLD, glow: true, speed: [40, 220], angle: [-Math.PI, 0], grav: -60, size: [2.2, 4.8], life: [0.5, 1.15], shape: 'shard' })
        } else {
          addRing(fx, p.x, p.y - 52, 4, 48, GOLD, 0.42, 10)
          burst(fx, p.x, p.y - 52, 10, { color: GOLD, glow: true, speed: [25, 95], angle: [-Math.PI, 0], grav: -55, size: [1.8, 3.2], life: [0.34, 0.72], shape: 'sq' })
        }
        break
      case 'echo': {
        const ec = world.echoes.find(x => x.id === e.id)
        const ex = ec ? ec.x : p.x
        const ey = ec ? ec.y - 22 : p.y - 28
        addFlash(fx, GOLD, 0.18, 0.22)
        addRing(fx, ex, ey, 4, 72, GOLD, 0.56, 14)
        addRing(fx, ex, ey, 2, 48, CYAN, 0.42, 10)
        burst(fx, ex, ey, 18, { color: GOLD, glow: true, speed: [35, 145], angle: [-Math.PI, Math.PI], grav: -55, size: [2, 3.8], life: [0.42, 0.88], shape: 'shard' })
        break
      }
      case 'prism': {
        const pr = world.prisms.find(x => x.lit) ?? world.prisms[0]
        const col = e.chain ? GOLD : accent
        addShake(fx, e.chain ? 3.8 : 2.6, 0.3)
        addFlash(fx, col, e.chain ? 0.22 : 0.15, 0.18)
        if (pr) {
          addRing(fx, pr.x, pr.y - 12, 4, 42, col, 0.32, 10)
          addRing(fx, pr.relayX, pr.relayY + 10, 4, 52, '#ffffff', 0.36, 10)
          addRing(fx, pr.targetX, pr.y - 34, 6, 64, col, 0.4, 12)
          burst(fx, pr.relayX, pr.relayY + 10, 14, { color: col, glow: true, speed: [60, 220], angle: [0, Math.PI], grav: 240, size: [2, 4.2], life: [0.24, 0.54], shape: 'shard' })
          burst(fx, pr.targetX, pr.y - 34, 18, { color: '#ffffff', glow: true, speed: [70, 260], angle: [-Math.PI, Math.PI], grav: 280, size: [2, 4.5], life: [0.24, 0.58], shape: 'shard' })
          if (e.chain && pr.chainRelayX !== undefined && pr.chainRelayY !== undefined && pr.chainTargetX !== undefined) {
            addRing(fx, pr.chainRelayX, pr.chainRelayY + 10, 4, 48, GOLD, 0.36, 10)
            addRing(fx, pr.chainTargetX, pr.y - 34, 6, 68, GOLD, 0.42, 12)
            burst(fx, pr.chainTargetX, pr.y - 34, 16, { color: GOLD, glow: true, speed: [70, 240], angle: [-Math.PI, Math.PI], grav: 260, size: [2.2, 4.6], life: [0.26, 0.6], shape: 'shard' })
          }
        }
        break
      }
      case 'leviathan':
        break
      case 'death':
        addShake(fx, 3.4, 0.28)
        if (e.cause === 'bolt') addFlash(fx, PINK, 0.26, 0.16)
        break
    }
  }
}

/** Advance FX timers and passive ambient bursts (driven by world clock delta). */
export function stepFx(fx: FxState, world: World): void {
  if (fx.lastWorld !== world) {
    fx.lastWorld = world
    fx.lastTime = world.time
    // Clear stale particles on hard chapter cut, but keep brief flash/shake if decaying.
    fx.particles.length = 0
    fx.rings.length = 0
    fx.beastDustAcc = 0
    fx.chainSparkAcc = 0
    return
  }
  const dt = clamp(world.time - fx.lastTime, 0, 0.08)
  fx.lastTime = world.time
  if (dt <= 0) return

  if (fx.shakeT > 0) {
    fx.shakeT = Math.max(0, fx.shakeT - dt)
    if (fx.shakeT === 0) fx.shakeMag = 0
  }
  if (fx.flash) {
    fx.flash.life -= dt
    if (fx.flash.life <= 0) fx.flash = null
  }

  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const pt = fx.particles[i]!
    pt.life -= dt
    if (pt.life <= 0) { fx.particles.splice(i, 1); continue }
    pt.vy += pt.grav * dt
    pt.x += pt.vx * dt
    pt.y += pt.vy * dt
  }
  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const rg = fx.rings[i]!
    rg.life -= dt
    if (rg.life <= 0) fx.rings.splice(i, 1)
  }

  // Passive visual feedback: beast gallop dust in Chapter II.
  for (const a of world.actors) {
    if (a.kind === 'beast' && a.state === 'chase') {
      fx.beastDustAcc += dt
      if (fx.beastDustAcc >= 0.09) {
        fx.beastDustAcc = 0
        burst(fx, a.x - 24, a.y - 2, 3, { color: '#332c61', glow: false, speed: [30, 90], angle: [-Math.PI, -Math.PI * 0.55], grav: 240, size: [2, 4], life: [0.18, 0.36], shape: 'sq' })
      }
    }
  }
  // Passive visual feedback: cage chain sparks as swing nears breaking angle.
  if (world.cage && world.cage.state === 'hang' && Math.abs(world.cage.theta) > 0.36) {
    fx.chainSparkAcc += dt
    if (fx.chainSparkAcc >= 0.14) {
      fx.chainSparkAcc = 0
      burst(fx, world.cage.pivotX, world.cage.pivotY + 6, 3, { color: GOLD, glow: true, speed: [25, 95], angle: [0.2, Math.PI - 0.2], grav: 420, size: [1.5, 2.5], life: [0.16, 0.34], shape: 'sq' })
    }
  }
}

export function currentShake(fx: FxState, reduced: boolean): { x: number; y: number } {
  if (reduced || fx.shakeT <= 0 || fx.shakeMag <= 0) return { x: 0, y: 0 }
  const k = fx.shakeT / fx.shakeMax
  const amp = fx.shakeMag * k
  const t = fx.lastTime * 62
  return {
    x: Math.round(Math.sin(t * 1.37) * amp),
    y: Math.round(Math.cos(t * 1.91) * amp * 0.7),
  }
}

export function currentFlash(fx: FxState, reduced: boolean): { color: string; a: number } | null {
  if (reduced || !fx.flash) return null
  const k = clamp(fx.flash.life / fx.flash.maxLife, 0, 1)
  return { color: fx.flash.color, a: fx.flash.a * k }
}

/** Draw world-space particles and expanding polygonal rings. */
export function drawFx(ctx: CanvasRenderingContext2D, v: View, sc: Scene, fx: FxState): void {
  const s = v.s
  for (const rg of fx.rings) {
    const u = 1 - clamp(rg.life / rg.maxLife, 0, 1)
    const r = (rg.r0 + (rg.r1 - rg.r0) * (1 - (1 - u) * (1 - u))) * s
    const cx = v.X(rg.x)
    const cy = v.Y(rg.y)
    if (cx + r < -20 || cx - r > v.width + 20) continue
    const w = Math.max(1.2, (1 - u) * 2.8 * s)
    const draw = () => {
      for (let i = 0; i < rg.sides; i++) {
        const a0 = (i / rg.sides) * Math.PI * 2
        const a1 = ((i + 0.65) / rg.sides) * Math.PI * 2
        const p0: Pt = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r]
        const p1: Pt = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r]
        const nx = Math.cos((a0 + a1) * 0.5) * w
        const ny = Math.sin((a0 + a1) * 0.5) * w
        poly(ctx, [p0, p1, [p1[0] - nx, p1[1] - ny], [p0[0] - nx, p0[1] - ny]], rg.color)
      }
    }
    glow(ctx, rg.color, 10, draw, v.cheap, 0.55 * (1 - u))
  }

  for (const pt of fx.particles) {
    const sx = v.X(pt.x)
    const sy = v.Y(pt.y)
    if (sx < -20 || sx > v.width + 20 || sy < -20 || sy > v.height + 20) continue
    const k = clamp(pt.life / pt.maxLife, 0, 1)
    const sz = Math.max(1.2, pt.size * (0.4 + 0.6 * k) * s)
    const col = pt.color || sc.pal[MID + L]
    const draw = () => {
      if (pt.shape === 'shard') {
        poly(ctx, [[sx, sy - sz], [sx + sz * 0.85, sy], [sx, sy + sz], [sx - sz * 0.85, sy]], col)
      } else if (pt.shape === 'streak') {
        const len = clamp(Math.hypot(pt.vx, pt.vy) * 0.025, 2, 10) * s
        const ang = Math.atan2(pt.vy, pt.vx)
        const dx = Math.cos(ang) * len
        const dy = Math.sin(ang) * len
        const nx = -Math.sin(ang) * sz * 0.45
        const ny = Math.cos(ang) * sz * 0.45
        poly(ctx, [[sx + nx, sy + ny], [sx - dx + nx, sy - dy + ny], [sx - dx - nx, sy - dy - ny], [sx - nx, sy - ny]], col)
      } else {
        rect(ctx, sx - sz * 0.5, sy - sz * 0.5, sz, sz, col)
      }
    }
    if (pt.glow) glow(ctx, col, 8, draw, v.cheap, 0.5 * k)
    else draw()
  }
  void NEAR; void SKY; void disc
}
