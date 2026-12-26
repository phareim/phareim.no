/**
 * Pure simulation state machine for the Hangar's 3D Ship Garage.
 * Zero Three.js or DOM dependencies so Node tests exercise every interaction:
 * turntable drag + inertia, pitch clamp, spring camera reset, staggered
 * test-fire weapon volleys + recoil, live afterburner surge + exhaust sparks,
 * and holographic blueprint scanline sweep.
 */

export type Vec3 = readonly [number, number, number]

export interface BayBolt {
  /** Local-space start position (x, y, z; ship nose points -Z). */
  x: number
  y: number
  z: number
  /** Remaining lifetime in seconds. */
  life: number
  maxLife: number
  /** Visual scale (heavier for Vandal chin cannon). */
  heavy: boolean
}

export interface BaySpark {
  /** Local-space exhaust spark behind the engine (+Z). */
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
}

interface PendingShot {
  delay: number
  muzzles: readonly Vec3[]
  heavy: boolean
}

export interface BaySnapshot {
  rotY: number
  rotX: number
  hoverY: number
  recoilZ: number
  burnLevel: number
  burnJitterX: number
  burnJitterY: number
  muzzleFlash: number
  scanY: number
  blueprint: boolean
  dragging: boolean
  yawDeg: number
  pitchDeg: number
  burnPct: number
  bolts: readonly BayBolt[]
  sparks: readonly BaySpark[]
  /** True while motion or FX still need animation frames (for reduced-motion sleep). */
  needsFrame: boolean
}

export interface BaySim {
  readonly state: BaySnapshot
  /** Begin mouse or touch orbit drag. */
  beginDrag(): void
  /** Drag delta in CSS pixels. */
  drag(dx: number, dy: number): void
  /** End drag (keeps gentle rotational inertia). */
  endDrag(): void
  /** Smoothly spring yaw and pitch back to the hero three-quarter angle. */
  resetView(): void
  /** Queue a 3-round staggered test-fire volley from the ship's hardpoints. */
  fireVolley(muzzles: readonly Vec3[], heavy?: boolean): void
  /** Hold/release live afterburner. */
  setBurnHeld(held: boolean): void
  /** Trigger a timed afterburner pulse (tap/click friendly). */
  pulseBurn(seconds?: number): void
  /** Toggle or set holographic blueprint inspection mode. */
  setBlueprint(on: boolean): void
  /** Clear active bolts/sparks when swapping hulls. */
  clearFx(): void
  /** Advance simulation by `dt` seconds (`reduced` skips idle hover/swing). */
  step(dt: number, reduced?: boolean): BaySnapshot
}

export const HERO_YAW = Math.PI
export const HERO_PITCH = 0.14
export const PITCH_LIMIT = 0.65
const MAX_BOLTS = 24
const MAX_SPARKS = 28
const BOLT_SPEED = 42
const BOLT_LIFE = 0.42
const IDLE_RESUME_SEC = 2.4

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2)
  if (a > Math.PI) a -= Math.PI * 2
  if (a < -Math.PI) a += Math.PI * 2
  return a
}

function wrapDeg(rad: number): number {
  const d = Math.round(((rad - HERO_YAW) * 180) / Math.PI) % 360
  return ((d + 540) % 360) - 180
}

export function createBaySim(seed = 1): BaySim {
  let rngState = (seed | 0) || 1
  const nextRand = () => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) | 0
    return ((rngState >>> 0) / 4294967296)
  }

  let clock = 0
  let baseY = HERO_YAW
  let swing = 0.55
  let rotY = baseY + Math.sin(swing) * 0.72
  let rotX = HERO_PITCH
  let velY = 0
  let velX = 0
  let dragging = false
  let idlePause = 0
  let resetting = false

  let recoilZ = 0
  let muzzleFlash = 0
  let burnHeld = false
  let burnPulse = 0
  let burnLevel = 0
  let sparkCooldown = 0

  let blueprint = false
  let scanPhase = 0

  const bolts: BayBolt[] = []
  const sparks: BaySpark[] = []
  const queue: PendingShot[] = []

  const snapshot: BaySnapshot = {
    rotY,
    rotX,
    hoverY: 0,
    recoilZ: 0,
    burnLevel: 0,
    burnJitterX: 0,
    burnJitterY: 0,
    muzzleFlash: 0,
    scanY: 0,
    blueprint: false,
    dragging: false,
    yawDeg: wrapDeg(rotY),
    pitchDeg: Math.round((rotX * 180) / Math.PI),
    burnPct: 0,
    bolts,
    sparks,
    needsFrame: false,
  }

  function spawnShot(muzzles: readonly Vec3[], heavy: boolean) {
    for (const [mx, my, mz] of muzzles) {
      if (bolts.length >= MAX_BOLTS) bolts.shift()
      bolts.push({
        x: mx,
        y: my,
        z: mz - 0.15,
        life: BOLT_LIFE,
        maxLife: BOLT_LIFE,
        heavy,
      })
    }
    recoilZ = Math.min(0.32, recoilZ + (heavy ? 0.17 : 0.12))
    muzzleFlash = 1
  }

  function syncSnapshot(reduced: boolean) {
    const hoverY = reduced ? 0 : Math.sin(clock * 1.45) * 0.08
    const jitterAmp = reduced ? 0 : burnLevel * 0.032
    snapshot.rotY = rotY
    snapshot.rotX = rotX
    snapshot.hoverY = hoverY
    snapshot.recoilZ = recoilZ
    snapshot.burnLevel = burnLevel
    snapshot.burnJitterX = jitterAmp ? Math.sin(clock * 58) * jitterAmp : 0
    snapshot.burnJitterY = jitterAmp ? Math.cos(clock * 73) * jitterAmp : 0
    snapshot.muzzleFlash = muzzleFlash
    snapshot.scanY = blueprint ? Math.sin(scanPhase) * 1.25 : 0
    snapshot.blueprint = blueprint
    snapshot.dragging = dragging
    snapshot.yawDeg = wrapDeg(rotY)
    snapshot.pitchDeg = Math.round((rotX * 180) / Math.PI)
    snapshot.burnPct = Math.round(burnLevel * 100)
    snapshot.needsFrame = dragging
      || resetting
      || Math.abs(velY) > 0.004
      || Math.abs(velX) > 0.004
      || queue.length > 0
      || bolts.length > 0
      || sparks.length > 0
      || recoilZ > 0.002
      || muzzleFlash > 0.01
      || burnHeld
      || burnPulse > 0
      || burnLevel > 0.01
  }

  return {
    state: snapshot,

    beginDrag() {
      dragging = true
      resetting = false
      velY = 0
      velX = 0
      // Absorb current swing offset into baseY so there is zero jump on grab.
      baseY = rotY
      swing = 0
      idlePause = IDLE_RESUME_SEC
      syncSnapshot(false)
    },

    drag(dx: number, dy: number) {
      if (!dragging) return
      const dYaw = dx * 0.012
      const dPitch = dy * 0.0085
      baseY += dYaw
      rotY = baseY
      rotX = clamp(rotX + dPitch, -PITCH_LIMIT, PITCH_LIMIT)
      velY = clamp(velY * 0.45 + dYaw * 20, -6, 6)
      velX = clamp(velX * 0.45 + dPitch * 20, -4, 4)
      idlePause = IDLE_RESUME_SEC
      syncSnapshot(false)
    },

    endDrag() {
      dragging = false
      idlePause = IDLE_RESUME_SEC
      syncSnapshot(false)
    },

    resetView() {
      dragging = false
      velY = 0
      velX = 0
      baseY = HERO_YAW + normalizeAngle(rotY - HERO_YAW)
      rotY = baseY
      swing = 0
      resetting = true
      idlePause = 0.9
      syncSnapshot(false)
    },

    fireVolley(muzzles: readonly Vec3[], heavy = false) {
      if (!muzzles.length) return
      // Cap queued shots so spamming Fire stays crisp and responsive.
      if (queue.length > 6) queue.length = 0
      // Immediate first shot + 2 staggered follow-ups (3-round arcade burst).
      spawnShot(muzzles, heavy)
      queue.push({ delay: 0.085, muzzles, heavy })
      queue.push({ delay: 0.17, muzzles, heavy })
      syncSnapshot(false)
    },

    setBurnHeld(held: boolean) {
      burnHeld = held
      syncSnapshot(false)
    },

    pulseBurn(seconds = 1.25) {
      burnPulse = Math.max(burnPulse, Math.max(0.15, seconds))
      syncSnapshot(false)
    },

    setBlueprint(on: boolean) {
      blueprint = on
      if (on) scanPhase = -Math.PI / 2
      syncSnapshot(false)
    },

    clearFx() {
      bolts.length = 0
      sparks.length = 0
      queue.length = 0
      recoilZ = 0
      muzzleFlash = 0
      syncSnapshot(false)
    },

    step(rawDt: number, reduced = false) {
      const dt = clamp(rawDt, 0, 0.05)
      clock += dt

      // --- Turntable orientation ---
      if (!dragging) {
        if (resetting) {
          const k = 1 - Math.exp(-9 * dt)
          const targetY = HERO_YAW + (reduced ? 0 : Math.sin(0.55) * 0.72)
          baseY += (targetY - baseY) * k
          rotX += (HERO_PITCH - rotX) * k
          rotY = baseY
          if (Math.abs(targetY - baseY) < 0.008 && Math.abs(HERO_PITCH - rotX) < 0.008) {
            baseY = HERO_YAW
            swing = reduced ? 0 : 0.55
            rotY = baseY + Math.sin(swing) * 0.72
            rotX = HERO_PITCH
            resetting = false
          }
        } else {
          // Inertia glide after drag release
          if (Math.abs(velY) > 0.004 || Math.abs(velX) > 0.004) {
            baseY += velY * dt
            rotX = clamp(rotX + velX * dt, -PITCH_LIMIT, PITCH_LIMIT)
            const damp = Math.exp(-5.5 * dt)
            velY *= damp
            velX *= damp
            if (Math.abs(velY) <= 0.004) velY = 0
            if (Math.abs(velX) <= 0.004) velX = 0
          }

          if (!reduced) {
            if (idlePause > 0) {
              idlePause = Math.max(0, idlePause - dt)
              rotY = baseY
            } else {
              swing += dt * 0.42
              rotY = baseY + Math.sin(swing) * 0.72
            }
          } else {
            rotY = baseY
          }
        }
      }

      // --- Weapon volley & bolts ---
      for (let i = queue.length - 1; i >= 0; i--) {
        const item = queue[i]!
        item.delay -= dt
        if (item.delay <= 0) {
          spawnShot(item.muzzles, item.heavy)
          queue.splice(i, 1)
        }
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]!
        b.z -= BOLT_SPEED * dt
        b.life -= dt
        if (b.life <= 0) bolts.splice(i, 1)
      }
      recoilZ *= Math.exp(-16 * dt)
      if (recoilZ < 0.001) recoilZ = 0
      muzzleFlash = Math.max(0, muzzleFlash - dt * 11)

      // --- Afterburner surge & exhaust sparks ---
      if (burnPulse > 0) burnPulse = Math.max(0, burnPulse - dt)
      const wantBurn = burnHeld || burnPulse > 0
      const targetBurn = wantBurn ? 1 : 0
      const burnRate = wantBurn ? 9 : 4.2
      burnLevel += (targetBurn - burnLevel) * (1 - Math.exp(-burnRate * dt))
      if (!wantBurn && burnLevel < 0.008) burnLevel = 0

      if (burnLevel > 0.18 && !reduced) {
        sparkCooldown -= dt
        if (sparkCooldown <= 0) {
          sparkCooldown = 0.032
          if (sparks.length >= MAX_SPARKS) sparks.shift()
          const spread = 0.55 + burnLevel * 0.45
          sparks.push({
            x: (nextRand() - 0.5) * 0.42,
            y: -0.05 + (nextRand() - 0.5) * 0.34,
            z: 1.85,
            vx: (nextRand() - 0.5) * spread,
            vy: (nextRand() - 0.5) * spread,
            vz: 7.5 + nextRand() * 6.5 * burnLevel,
            life: 0.34,
            maxLife: 0.34,
          })
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]!
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.z += s.vz * dt
        s.life -= dt
        if (s.life <= 0) sparks.splice(i, 1)
      }

      // --- Blueprint laser scan sweep ---
      if (blueprint && !reduced) {
        scanPhase += dt * 1.9
      }

      syncSnapshot(reduced)
      return snapshot
    },
  }
}
