/**
 * Eventyrland-inspired 3D fluttering cut-paper confetti + analog cassette-tape ribbon curls (`papir/confetti.ts`).
 *
 * Dual pooled InstancedMeshes (both `count = 0, visible = false` when idle for zero draw calls):
 *   1. Folded craft-paper squares/scraps (`MAX_CONFETTI = 240`)
 *   2. Unspooled curly dark ferric-oxide analog magnetic cassette-tape ribbons with cyan/magenta
 *      iridescent specular glints (`MAX_RIBBONS = 64`)
 * Both step on the 12 fps stop-motion beat for sword hits, cassette polarity flips, CRT bursts,
 * bush cuts, pot shatters, chest opens, and enemy poofs.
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

export type ConfettiKind =
  | 'hit'
  | 'spark'
  | 'leaf'
  | 'cut'
  | 'shatter'
  | 'chest'
  | 'poof'
  | 'dust'
  | 'tape'
  | 'crt'

const MAX_CONFETTI = 240
const MAX_RIBBONS = 64
const paletteColors = CONFETTI_PALETTE.map((hex) => new THREE.Color(hex))
const ribbonPalette = [
  new THREE.Color('#2c1a24'),
  new THREE.Color('#24263a'),
  new THREE.Color('#341c2c'),
] as const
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

/** Paint a curly S-wave unspooled analog magnetic cassette-tape ribbon with iridescent cyan/magenta glints. */
function makeTapeRibbonTexture(): THREE.CanvasTexture {
  const w = 32
  const h = 64
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.clearRect(0, 0, w, h)

  // Curly S-loop dark ferric-oxide tape strip
  g.lineCap = 'round'
  g.lineWidth = 7
  g.strokeStyle = '#ffffff' // tinted by dark ferric-oxide instance color
  g.beginPath()
  for (let y = 4; y <= h - 4; y += 2) {
    const t = (y - 4) / (h - 8)
    const x = w * 0.5 + Math.sin(t * Math.PI * 2.5) * 8.5
    if (y === 4) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()

  // Crisp cyan & magenta magnetic-coating specular glint streaks along the curl
  g.lineWidth = 2
  g.strokeStyle = '#5cf6ff'
  g.beginPath()
  for (let y = 6; y <= h * 0.55; y += 2) {
    const t = (y - 4) / (h - 8)
    const x = w * 0.5 + Math.sin(t * Math.PI * 2.5) * 8.5 - 1.5
    if (y === 6) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()

  g.strokeStyle = '#ff5fc0'
  g.beginPath()
  for (let y = Math.floor(h * 0.45); y <= h - 6; y += 2) {
    const t = (y - 4) / (h - 8)
    const x = w * 0.5 + Math.sin(t * Math.PI * 2.5) * 8.5 + 1.5
    if (y === Math.floor(h * 0.45)) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()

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
   * Spawn a 3D burst of tumbling cut-paper confetti and/or analog cassette-tape ribbon curls
   * at world `(x, z)` and elevation `y` (`x = tileX`, `z = tileY`, `y = liftTiles`).
   */
  spawn(x: number, z: number, y?: number, color?: string, count?: number, kind?: ConfettiKind): void
  /** Advance paper & tape-ribbon physics; snaps visual transforms to 12 fps stop-motion when `!reducedMotion`. */
  update(dt: number, reducedMotion?: boolean, groundY?: number): void
  /** Clear all live scraps & tape ribbons immediately (e.g. on map change). */
  clear(): void
  activeCount(): number
  dispose(): void
}

function makeScrapPool(cap: number, defaultHex: string): Scrap[] {
  const out: Scrap[] = []
  for (let i = 0; i < cap; i++) {
    out.push({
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
      color: new THREE.Color(defaultHex),
    })
  }
  return out
}

/**
 * Create a dual-pooled 3D cut-paper confetti + curly cassette-tape ribbon system attached to `fxGroup`.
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

  // Secondary pooled instanced mesh for unspooled curly analog cassette-tape ribbons
  const ribbonGeo = new THREE.PlaneGeometry(0.22, 0.44)
  const ribbonTex = makeTapeRibbonTexture()
  const ribbonMat = new THREE.MeshLambertMaterial({
    map: ribbonTex,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    emissive: '#1e2c3a',
    emissiveIntensity: 0.45,
  })
  const ribbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, MAX_RIBBONS)
  ribbonMesh.castShadow = false
  ribbonMesh.receiveShadow = true
  ribbonMesh.frustumCulled = false
  ribbonMesh.count = 0
  ribbonMesh.visible = false
  ribbonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  group.add(ribbonMesh)

  const scraps = makeScrapPool(MAX_CONFETTI, '#ffd23f')
  const ribbons = makeScrapPool(MAX_RIBBONS, '#2c1a24')
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0)
  const defaultColor = new THREE.Color('#ffd23f')

  for (let i = 0; i < MAX_CONFETTI; i++) {
    mesh.setMatrixAt(i, zeroMatrix)
    mesh.setColorAt(i, defaultColor)
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

  for (let i = 0; i < MAX_RIBBONS; i++) {
    ribbonMesh.setMatrixAt(i, zeroMatrix)
    ribbonMesh.setColorAt(i, ribbonPalette[0])
  }
  ribbonMesh.instanceMatrix.needsUpdate = true
  if (ribbonMesh.instanceColor) ribbonMesh.instanceColor.needsUpdate = true

  let cursor = 0
  let live = 0
  let highWater = 0

  let ribCursor = 0
  let ribLive = 0
  let ribHighWater = 0

  let poseAccum = 0
  const dummy = new THREE.Object3D()
  const tmpColor = new THREE.Color()

  function allocPaper(): Scrap {
    for (let n = 0; n < MAX_CONFETTI; n++) {
      const idx = (cursor + n) % MAX_CONFETTI
      if (!scraps[idx]!.alive) {
        cursor = (idx + 1) % MAX_CONFETTI
        if (idx + 1 > highWater) highWater = idx + 1
        return scraps[idx]!
      }
    }
    const idx = cursor
    cursor = (cursor + 1) % MAX_CONFETTI
    highWater = MAX_CONFETTI
    return scraps[idx]!
  }

  function allocRibbon(): Scrap {
    for (let n = 0; n < MAX_RIBBONS; n++) {
      const idx = (ribCursor + n) % MAX_RIBBONS
      if (!ribbons[idx]!.alive) {
        ribCursor = (idx + 1) % MAX_RIBBONS
        if (idx + 1 > ribHighWater) ribHighWater = idx + 1
        return ribbons[idx]!
      }
    }
    const idx = ribCursor
    ribCursor = (ribCursor + 1) % MAX_RIBBONS
    ribHighWater = MAX_RIBBONS
    return ribbons[idx]!
  }

  function spawnRibbonCurl(x: number, z: number, y: number, idx: number, energetic: boolean): void {
    const s = allocRibbon()
    if (!s.alive) ribLive++
    s.alive = true
    s.age = 0
    const a = Math.random() * Math.PI * 2
    s.x = x + Math.cos(a) * Math.random() * 0.28
    s.z = z + Math.sin(a) * Math.random() * 0.28
    s.y = Math.max(0.12, y + (Math.random() - 0.2) * 0.3)

    const spd = (energetic ? 2.0 : 1.3) + Math.random() * 2.2
    s.vx = Math.cos(a) * spd
    s.vz = Math.sin(a) * spd
    s.vy = (energetic ? 2.6 : 2.1) + Math.random() * 2.0
    s.gravity = 3.6
    s.drag = 2.8
    s.flutter = 2.2
    s.life = 0.85 + Math.random() * 0.55
    s.scaleX = 0.8 + Math.random() * 0.45
    s.scaleY = 0.9 + Math.random() * 0.65
    s.color.copy(ribbonPalette[idx % ribbonPalette.length]!)
    s.rx = Math.random() * Math.PI * 2
    s.ry = Math.random() * Math.PI * 2
    s.rz = Math.random() * Math.PI * 2
    s.vrx = (Math.random() - 0.5) * 10
    s.vry = (Math.random() - 0.5) * 12
    s.vrz = (Math.random() - 0.5) * 9
    s.phase = Math.random() * Math.PI * 2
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
    const total = Math.max(1, Math.min(48, Math.round(count)))

    // Determine how many curly analog magnetic cassette-tape ribbons mix into this burst
    let ribbonCount = 0
    if (kind === 'tape') ribbonCount = Math.max(1, Math.round(total * 0.85))
    else if (kind === 'crt') ribbonCount = Math.max(1, Math.round(total * 0.55))
    else if (kind === 'poof') ribbonCount = Math.max(1, Math.round(total * 0.25))
    else if (kind === 'hit' || kind === 'shatter') ribbonCount = total >= 6 ? Math.max(1, Math.round(total * 0.2)) : 0

    const paperCount = kind === 'tape' ? Math.max(0, total - ribbonCount) : total - Math.floor(ribbonCount * 0.5)

    for (let r = 0; r < ribbonCount; r++) {
      spawnRibbonCurl(x, z, y, r, kind === 'crt' || kind === 'hit' || kind === 'shatter')
    }

    for (let i = 0; i < paperCount; i++) {
      const s = allocPaper()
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
      } else if (kind === 'crt' || kind === 'tape') {
        const spd = 1.8 + Math.random() * 3.0
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.3 + Math.random() * 2.4
        s.gravity = 5.4
        s.drag = 2.3
        s.flutter = 1.5
        s.life = 0.6 + Math.random() * 0.45
        s.scaleX = 0.72 + Math.random() * 0.5
        s.scaleY = 0.72 + Math.random() * 0.5
        s.color.copy(i % 3 === 0 ? paletteColors[4]! : i % 3 === 1 ? paletteColors[7]! : paletteColors[8]!)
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
        // 'hit' | 'spark'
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

    mesh.visible = live > 0
    mesh.count = highWater
    ribbonMesh.visible = ribLive > 0
    ribbonMesh.count = ribHighWater
    poseAccum = 1
  }

  function stepPool(pool: Scrap[], hi: number, clampedDt: number, groundY: number): { active: number; nextHigh: number } {
    let activeNow = 0
    let nextHigh = 0
    const floorY = groundY + 0.03
    for (let i = 0; i < hi; i++) {
      const s = pool[i]!
      if (!s.alive) continue
      s.age += clampedDt
      if (s.age >= s.life) {
        s.alive = false
        continue
      }
      activeNow++
      nextHigh = i + 1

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
    return { active: activeNow, nextHigh }
  }

  function uploadPool(pool: Scrap[], targetMesh: THREE.InstancedMesh, hi: number): void {
    for (let i = 0; i < hi; i++) {
      const s = pool[i]!
      if (!s.alive) {
        targetMesh.setMatrixAt(i, zeroMatrix)
        continue
      }
      const rem = Math.max(0, 1 - s.age / s.life)
      const pop = rem < 0.22 ? rem / 0.22 : 1
      dummy.position.set(s.x, s.y, s.z)
      dummy.rotation.set(s.rx, s.ry, s.rz)
      dummy.scale.set(s.scaleX * pop, s.scaleY * pop, 1)
      dummy.updateMatrix()
      targetMesh.setMatrixAt(i, dummy.matrix)
      targetMesh.setColorAt(i, s.color)
    }
    targetMesh.count = hi
    targetMesh.visible = hi > 0
    targetMesh.instanceMatrix.needsUpdate = true
    if (targetMesh.instanceColor) targetMesh.instanceColor.needsUpdate = true
  }

  function update(dt: number, reducedMotion = false, groundY = 0.06): void {
    if (live <= 0 && ribLive <= 0) {
      if (mesh.visible) {
        mesh.visible = false
        mesh.count = 0
      }
      if (ribbonMesh.visible) {
        ribbonMesh.visible = false
        ribbonMesh.count = 0
      }
      return
    }
    const clampedDt = Math.max(0, Math.min(0.05, dt))

    if (live > 0) {
      const res = stepPool(scraps, highWater, clampedDt, groundY)
      live = res.active
      highWater = res.nextHigh
    }
    if (ribLive > 0) {
      const res = stepPool(ribbons, ribHighWater, clampedDt, groundY)
      ribLive = res.active
      ribHighWater = res.nextHigh
    }

    if (live === 0) {
      mesh.count = 0
      mesh.visible = false
    }
    if (ribLive === 0) {
      ribbonMesh.count = 0
      ribbonMesh.visible = false
    }
    if (live === 0 && ribLive === 0) return

    // Snap rendered instance transforms onto the 12 fps stop-motion beat
    poseAccum += clampedDt
    const step = reducedMotion ? 0.16 : 1 / PAPER_PALETTE.defaultPoses
    if (poseAccum < step) return
    poseAccum = 0

    if (live > 0) uploadPool(scraps, mesh, highWater)
    if (ribLive > 0) uploadPool(ribbons, ribbonMesh, ribHighWater)
  }

  function clear(): void {
    for (let i = 0; i < highWater; i++) scraps[i]!.alive = false
    for (let i = 0; i < ribHighWater; i++) ribbons[i]!.alive = false
    live = 0
    highWater = 0
    ribLive = 0
    ribHighWater = 0
    poseAccum = 1
    mesh.count = 0
    mesh.visible = false
    ribbonMesh.count = 0
    ribbonMesh.visible = false
  }

  function dispose(): void {
    geo.dispose()
    tex.dispose()
    mat.dispose()
    ribbonGeo.dispose()
    ribbonTex.dispose()
    ribbonMat.dispose()
    fxGroup.remove(group)
  }

  return {
    group,
    spawn,
    update,
    clear,
    activeCount: () => live + ribLive,
    dispose,
  }
}
