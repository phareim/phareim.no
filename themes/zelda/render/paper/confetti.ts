/**
 * Eventyrland-inspired 3D fluttering cut-paper confetti & paper-scrap bursts (`papir/confetti.ts`).
 *
 * Pooled InstancedMesh of tiny folded coloured paper squares & strips that pop,
 * flutter, tumble in 3D, rest briefly on the paper floor, and step on the 12 fps
 * stop-motion clock for sword hits, bush cuts, pot shatters, chest opens, and enemy poofs.
 */
import * as THREE from 'three'
import { PAPER_PALETTE } from './paperShader'

/** Saturated craft-paper confetti box from Eventyrland `papir/confetti.ts` (sRGB hex). */
export const CONFETTI_PALETTE = [
  '#ff5a4e',
  '#ff9a3c',
  '#ffd23f',
  '#7ccf5a',
  '#35b8a8',
  '#4a9df0',
  '#8d6fe8',
  '#f06fb5',
  '#fff6e0',
] as const

export type ConfettiKind = 'hit' | 'spark' | 'leaf' | 'cut' | 'shatter' | 'chest' | 'poof' | 'dust'

const MAX_CONFETTI = 240
const paletteColors = CONFETTI_PALETTE.map((hex) => new THREE.Color(hex))
const tmpQuery = new THREE.Color()

/**
 * Snap an arbitrary hex colour to the nearest saturated sheet in Eventyrland's confetti box
 * (matching by hue more than brightness, so a dim blue spark becomes bright blue craft paper).
 */
export function nearestConfettiColor(hex: string, out = new THREE.Color()): THREE.Color {
  try {
    tmpQuery.set(hex)
  } catch {
    return out.copy(paletteColors[2]!)
  }
  const l = Math.max(tmpQuery.r, tmpQuery.g, tmpQuery.b, 1e-4)
  let best = 0
  let least = Infinity
  for (let i = 0; i < paletteColors.length; i++) {
    const c = paletteColors[i]!
    const m = Math.max(c.r, c.g, c.b, 1e-4)
    const d =
      (tmpQuery.r / l - c.r / m) ** 2 +
      (tmpQuery.g / l - c.g / m) ** 2 +
      (tmpQuery.b / l - c.b / m) ** 2
    if (d < least) {
      least = d
      best = i
    }
  }
  return out.copy(paletteColors[best]!)
}

/** Paint a folded-corner paper square glyph with pale core rim (Eventyrland `papir/confetti.ts`). */
function makeConfettiTexture(): THREE.CanvasTexture {
  const s = 32
  const c = document.createElement('canvas')
  c.width = s
  c.height = s
  const g = c.getContext('2d')!
  g.clearRect(0, 0, s, s)

  // Cream scissor-cut core rim
  g.fillStyle = PAPER_PALETTE.coreHex
  g.fillRect(2, 2, 28, 28)

  // Main white square (multiplied by per-instance craft-paper colour)
  g.fillStyle = '#ffffff'
  g.fillRect(4, 4, 24, 24)

  // Folded upper-right corner (bare corner + slightly lighter back-of-paper triangle)
  g.clearRect(20, 2, 10, 10)
  g.fillStyle = 'rgba(255, 250, 238, 0.78)'
  g.beginPath()
  g.moveTo(20, 4)
  g.lineTo(20, 12)
  g.lineTo(28, 12)
  g.closePath()
  g.fill()

  const tex = new THREE.CanvasTexture(c)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

interface Scrap {
  alive: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  rx: number
  ry: number
  rz: number
  vrx: number
  vry: number
  vrz: number
  scaleX: number
  scaleY: number
  age: number
  life: number
  gravity: number
  drag: number
  flutter: number
  phase: number
  color: THREE.Color
}

export interface ConfettiSystem {
  readonly group: THREE.Group
  /**
   * Spawn a 3D burst of tumbling cut-paper confetti/scraps at world `(x, z)` and elevation `y`.
   * Matches the shared 3D coordinate system (`x = tileX`, `z = tileY`, `y = liftTiles`).
   */
  spawn(x: number, z: number, y?: number, color?: string, count?: number, kind?: ConfettiKind): void
  /** Advance paper physics & flutter; snaps visual transforms to 12 fps stop-motion when `!reducedMotion`. */
  update(dt: number, reducedMotion?: boolean, groundY?: number): void
  /** Clear all live scraps immediately (e.g. on map change). */
  clear(): void
  activeCount(): number
  dispose(): void
}

/**
 * Create a pooled 3D cut-paper confetti system attached to `fxGroup`.
 */
export function createConfettiSystem(fxGroup: THREE.Group): ConfettiSystem {
  const group = new THREE.Group()
  group.name = 'paper-confetti'
  fxGroup.add(group)

  const geo = new THREE.PlaneGeometry(0.24, 0.24)
  const tex = makeConfettiTexture()
  const mat = new THREE.MeshLambertMaterial({
    map: tex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  })

  const mesh = new THREE.InstancedMesh(geo, mat, MAX_CONFETTI)
  mesh.castShadow = false
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.visible = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  group.add(mesh)

  const scraps: Scrap[] = []
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0)
  const defaultColor = new THREE.Color('#ffd23f')

  for (let i = 0; i < MAX_CONFETTI; i++) {
    scraps.push({
      alive: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      scaleX: 1,
      scaleY: 1,
      age: 0,
      life: 1,
      gravity: 7,
      drag: 1.8,
      flutter: 0.8,
      phase: 0,
      color: new THREE.Color('#ffd23f'),
    })
    mesh.setMatrixAt(i, zeroMatrix)
    mesh.setColorAt(i, defaultColor)
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

  let cursor = 0
  let live = 0
  let highWater = 0
  let poseAccum = 0
  const dummy = new THREE.Object3D()
  const tmpColor = new THREE.Color()

  function allocScrap(): { scrap: Scrap; index: number } {
    for (let n = 0; n < MAX_CONFETTI; n++) {
      const idx = (cursor + n) % MAX_CONFETTI
      if (!scraps[idx]!.alive) {
        cursor = (idx + 1) % MAX_CONFETTI
        if (idx + 1 > highWater) highWater = idx + 1
        return { scrap: scraps[idx]!, index: idx }
      }
    }
    const idx = cursor
    cursor = (cursor + 1) % MAX_CONFETTI
    highWater = MAX_CONFETTI
    return { scrap: scraps[idx]!, index: idx }
  }

  function spawn(
    x: number,
    z: number,
    y = 0.45,
    color = '#ffd23f',
    count = 10,
    kind: ConfettiKind = 'hit',
  ): void {
    const baseColor = nearestConfettiColor(color, tmpColor)
    const n = Math.max(1, Math.min(48, Math.round(count)))
    for (let i = 0; i < n; i++) {
      const { scrap: s } = allocScrap()
      if (!s.alive) live++
      s.alive = true
      s.age = 0
      const a = Math.random() * Math.PI * 2
      const spread = kind === 'dust' ? 0.16 : 0.26
      s.x = x + Math.cos(a) * Math.random() * spread
      s.z = z + Math.sin(a) * Math.random() * spread
      s.y = Math.max(0.08, y + (Math.random() - 0.3) * 0.25)

      if (kind === 'leaf' || kind === 'cut') {
        const spd = 1.4 + Math.random() * 2.2
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.0 + Math.random() * 2.2
        s.gravity = 4.2
        s.drag = 2.6
        s.flutter = 1.8
        s.life = 0.75 + Math.random() * 0.45
        s.scaleX = 0.75 + Math.random() * 0.55
        s.scaleY = 1.15 + Math.random() * 0.55
        s.color.copy(i % 3 === 0 ? paletteColors[3]! : i % 3 === 1 ? paletteColors[4]! : baseColor)
      } else if (kind === 'shatter') {
        const spd = 2.0 + Math.random() * 3.0
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.6 + Math.random() * 2.4
        s.gravity = 10.5
        s.drag = 1.2
        s.flutter = 0.35
        s.life = 0.6 + Math.random() * 0.35
        s.scaleX = 0.9 + Math.random() * 0.65
        s.scaleY = 0.8 + Math.random() * 0.55
        s.color.copy(i % 4 === 0 ? paletteColors[8]! : baseColor)
      } else if (kind === 'chest') {
        const spd = 1.2 + Math.random() * 2.6
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 3.4 + Math.random() * 2.8
        s.gravity = 4.5
        s.drag = 2.2
        s.flutter = 2.0
        s.life = 1.0 + Math.random() * 0.65
        s.scaleX = 0.85 + Math.random() * 0.55
        s.scaleY = 0.85 + Math.random() * 0.55
        // Festive mix of gold & rainbow craft-paper confetti
        s.color.copy(i % 2 === 0 ? paletteColors[2]! : paletteColors[i % paletteColors.length]!)
      } else if (kind === 'poof') {
        const spd = 1.5 + Math.random() * 2.8
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 1.8 + Math.random() * 2.4
        s.gravity = 3.8
        s.drag = 2.8
        s.flutter = 1.5
        s.life = 0.65 + Math.random() * 0.45
        s.scaleX = 0.85 + Math.random() * 0.6
        s.scaleY = 0.85 + Math.random() * 0.6
        s.color.copy(i % 3 === 0 ? paletteColors[8]! : baseColor)
      } else if (kind === 'dust') {
        const spd = 0.6 + Math.random() * 1.1
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 0.8 + Math.random() * 0.9
        s.gravity = 3.5
        s.drag = 3.2
        s.flutter = 0.6
        s.life = 0.35 + Math.random() * 0.2
        s.scaleX = 0.55 + Math.random() * 0.3
        s.scaleY = 0.55 + Math.random() * 0.3
        s.color.copy(paletteColors[8]!)
      } else {
        // 'hit' | 'spark': crisp combat paper-confetti burst
        const spd = 2.2 + Math.random() * 3.4
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.2 + Math.random() * 2.5
        s.gravity = 7.4
        s.drag = 2.0
        s.flutter = 1.2
        s.life = 0.5 + Math.random() * 0.4
        s.scaleX = 0.75 + Math.random() * 0.55
        s.scaleY = 0.65 + Math.random() * 0.55
        s.color.copy(i % 3 === 0 ? paletteColors[8]! : i % 5 === 0 ? paletteColors[2]! : baseColor)
      }

      s.rx = Math.random() * Math.PI * 2
      s.ry = Math.random() * Math.PI * 2
      s.rz = Math.random() * Math.PI * 2
      s.vrx = (Math.random() - 0.5) * 14
      s.vry = (Math.random() - 0.5) * 14
      s.vrz = (Math.random() - 0.5) * 12
      s.phase = Math.random() * Math.PI * 2
    }
    // Force immediate visual update on next frame and unhide the instanced mesh
    mesh.visible = live > 0
    mesh.count = highWater
    poseAccum = 1
  }

  function update(dt: number, reducedMotion = false, groundY = 0.06): void {
    if (live <= 0) {
      if (mesh.visible) {
        mesh.visible = false
        mesh.count = 0
      }
      return
    }
    const clampedDt = Math.max(0, Math.min(0.05, dt))

    // Integrate physics smoothly every frame only over active range `0 .. highWater`
    let activeNow = 0
    let nextHigh = 0
    for (let i = 0; i < highWater; i++) {
      const s = scraps[i]!
      if (!s.alive) continue
      s.age += clampedDt
      if (s.age >= s.life) {
        s.alive = false
        continue
      }
      activeNow++
      nextHigh = i + 1

      const floorY = groundY + 0.03
      if (s.y > floorY || s.vy > 0) {
        const damp = Math.exp(-s.drag * clampedDt)
        s.vx *= damp
        s.vz *= damp
        s.vy -= s.gravity * clampedDt
        const flut = Math.sin(s.age * 9.5 + s.phase) * s.flutter
        s.x += (s.vx + Math.cos(s.phase) * flut) * clampedDt
        s.z += (s.vz + Math.sin(s.phase) * flut) * clampedDt
        s.y += s.vy * clampedDt
        s.rx += s.vrx * clampedDt
        s.ry += s.vry * clampedDt
        s.rz += s.vrz * clampedDt

        if (s.y < floorY) {
          s.y = floorY
          // Paper settles flat on the ground after touching down
          s.vy = 0
          s.vx *= 0.25
          s.vz *= 0.25
          s.rx = -Math.PI / 2
          s.ry = 0
          s.vrx = 0
          s.vry = 0
          s.vrz = 0
        }
      }
    }
    live = activeNow
    highWater = nextHigh
    if (live === 0) {
      mesh.count = 0
      mesh.visible = false
      return
    }

    // Snap rendered instance transforms onto the 12 fps stop-motion beat
    poseAccum += clampedDt
    const step = reducedMotion ? 0.16 : 1 / PAPER_PALETTE.defaultPoses
    if (poseAccum < step) return
    poseAccum = 0

    for (let i = 0; i < highWater; i++) {
      const s = scraps[i]!
      if (!s.alive) {
        mesh.setMatrixAt(i, zeroMatrix)
        continue
      }
      const rem = Math.max(0, 1 - s.age / s.life)
      const pop = rem < 0.22 ? rem / 0.22 : 1
      dummy.position.set(s.x, s.y, s.z)
      dummy.rotation.set(s.rx, s.ry, s.rz)
      dummy.scale.set(s.scaleX * pop, s.scaleY * pop, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, s.color)
    }
    mesh.count = highWater
    mesh.visible = true
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }

  function clear(): void {
    for (let i = 0; i < highWater; i++) {
      scraps[i]!.alive = false
    }
    live = 0
    highWater = 0
    poseAccum = 1
    mesh.count = 0
    mesh.visible = false
  }

  function dispose(): void {
    geo.dispose()
    tex.dispose()
    mat.dispose()
    fxGroup.remove(group)
  }

  return {
    group,
    spawn,
    update,
    clear,
    activeCount: () => live,
    dispose,
  }
}
