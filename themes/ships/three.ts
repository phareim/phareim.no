import * as THREE from 'three'
import { applyShipFlair, readShipFlair, shipHardpoints, type ShipDef } from './ships'

/**
 * Shared low-poly player ships, built from a ship def. Only ever imported
 * from async components (Star Fox Flight, Hangar ShipViewer), never from the
 * theme registry path, so three.js stays out of the initial bundle.
 */

export interface PlayerShipModel {
  root: THREE.Group
  bank: THREE.Group
  engine: THREE.Sprite
}

export interface BuildShipOptions {
  /** Optional Hangar flair id; defaults to the browser's saved flair (`factory` when unset). */
  flairId?: string | null
  /** Lift dark hull materials toward Neon Shrine's dusk violet so the ship reads cleanly in the Hangar bay. */
  hangarLighting?: boolean
}

const HANGAR_HULL_LIFT = new THREE.Color(0x8f86b8)
const BLUEPRINT_FILL = new THREE.Color(0x1b3a66)
const BLUEPRINT_EMISSIVE = new THREE.Color(0x0d2648)

function hex(css: string): number {
  return Number.parseInt(css.slice(1), 16)
}

function edgeLines(mesh: THREE.Mesh, color: number, opacity: number): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 20)
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity })
  const lines = new THREE.LineSegments(edges, mat)
  lines.position.copy(mesh.position)
  lines.rotation.copy(mesh.rotation)
  lines.scale.copy(mesh.scale)
  lines.userData = { shipRole: 'edge', baseColor: color, baseOpacity: opacity }
  return lines
}

function tagHull(mesh: THREE.Mesh, role: 'hull' | 'wing'): THREE.Mesh {
  const mat = mesh.material as THREE.MeshStandardMaterial
  mesh.userData = {
    shipRole: role,
    baseColor: mat.color.getHex(),
    baseMetalness: mat.metalness,
    baseRoughness: mat.roughness,
  }
  return mesh
}

function tagTip(mesh: THREE.Mesh, color: number): THREE.Mesh {
  mesh.userData = { shipRole: 'tip', baseColor: color }
  return mesh
}

/** Soft round sprite texture for engine glows (no asset files). */
export function makeGlowTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

/**
 * Builds the player's ship for `def`. `dart` is the classic swept-wing
 * Arwing; `vandal` is a heavier striker: straight wide wings, twin tail
 * fins and a chin gun. Hull bodies stay dark metal so both read against
 * the violet-black sky; the def's colours (plus optional Hangar flair)
 * carry edges, tips and engine.
 */
export function buildPlayerShip(
  def: ShipDef,
  glowTex: THREE.Texture,
  opts?: BuildShipOptions,
): PlayerShipModel {
  const flairId = opts?.flairId !== undefined ? opts.flairId : readShipFlair()
  const styled = applyShipFlair(def, flairId)

  const root = new THREE.Group()
  const bank = new THREE.Group()
  root.add(bank)

  const edge = hex(styled.colors.trim)
  const tipA = hex(styled.colors.hull)
  const tipB = hex(styled.colors.glow)
  const engineCol = hex(styled.colors.glow)
  const vandal = styled.variant === 'vandal'
  const hardpoints = shipHardpoints(styled.id)

  const chromeColor = new THREE.Color(vandal ? 0x3a2c14 : 0x232c44)
  const darkColor = new THREE.Color(0x11162a)
  if (opts?.hangarLighting) {
    chromeColor.lerp(HANGAR_HULL_LIFT, 0.45)
    darkColor.lerp(HANGAR_HULL_LIFT, 0.45)
  }

  const makeChrome = () => new THREE.MeshStandardMaterial({
    color: chromeColor.clone(),
    metalness: opts?.hangarLighting ? 0.15 : 0.85,
    roughness: opts?.hangarLighting ? 0.7 : 0.35,
    flatShading: true,
  })
  const makeDark = () => new THREE.MeshStandardMaterial({
    color: darkColor.clone(),
    metalness: opts?.hangarLighting ? 0.15 : 0.6,
    roughness: opts?.hangarLighting ? 0.7 : 0.5,
    flatShading: true,
  })

  // Fuselage: nose spike forward (-Z).
  const noseLen = vandal ? 2.8 : 3.4
  const nose = tagHull(new THREE.Mesh(new THREE.ConeGeometry(vandal ? 0.68 : 0.55, noseLen, 6), makeChrome()), 'hull')
  nose.rotation.x = -Math.PI / 2
  nose.position.z = -0.6
  bank.add(nose, edgeLines(nose, edge, 0.9))

  // Cockpit hump.
  const cockpit = tagHull(new THREE.Mesh(new THREE.SphereGeometry(vandal ? 0.5 : 0.42, 8, 6), makeChrome()), 'hull')
  cockpit.position.set(0, vandal ? 0.5 : 0.42, 0.4)
  cockpit.scale.set(1, 0.7, 1.6)
  bank.add(cockpit, edgeLines(cockpit, edge, 0.9))

  // Main wings: swept dart vs straight wide striker.
  const span = vandal ? 2.3 : 1.7
  const wingGeo = new THREE.BoxGeometry(vandal ? 4.6 : 3.4, vandal ? 0.16 : 0.12, vandal ? 1.4 : 1.1)
  for (const [idx, s] of ([-1, 1] as const).entries()) {
    const wing = tagHull(new THREE.Mesh(wingGeo, makeDark()), 'wing')
    wing.position.set(s * span, -0.05, 0.7)
    if (!vandal) {
      wing.rotation.y = s * -0.35
      wing.rotation.z = s * -0.12
    }
    bank.add(wing, edgeLines(wing, edge, 0.75))
    // Wingtip gun.
    const [mx, my, mz] = hardpoints.muzzles[idx]!
    const gun = tagHull(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, vandal ? 2.4 : 2.0, 6), makeChrome()), 'hull')
    gun.rotation.x = Math.PI / 2
    gun.position.set(mx, my, -0.1)
    bank.add(gun, edgeLines(gun, edge, 0.55))
    const tipColor = s < 0 ? tipA : tipB
    const tip = tagTip(new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: tipColor })), tipColor)
    tip.position.set(mx, my, mz)
    bank.add(tip)
  }

  // Tail fins: one pair swept (dart) vs twin upright pairs (vandal).
  const finGeo = new THREE.BoxGeometry(0.1, vandal ? 1.2 : 1.0, 0.9)
  const finOffsets = vandal ? [-0.7, -0.25, 0.25, 0.7] : [-0.5, 0.5]
  for (const fx of finOffsets) {
    const fin = tagHull(new THREE.Mesh(finGeo, makeChrome()), 'hull')
    fin.position.set(fx, 0.5, 1.4)
    if (!vandal) fin.rotation.z = Math.sign(fx) * -0.25
    bank.add(fin, edgeLines(fin, edge, 0.7))
  }

  // Chin gun, vandal only.
  if (vandal && hardpoints.muzzles[2]) {
    const [cx, cy, cz] = hardpoints.muzzles[2]
    const chin = tagHull(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 6), makeChrome()), 'hull')
    chin.rotation.x = Math.PI / 2
    chin.position.set(cx, cy, -0.6)
    bank.add(chin, edgeLines(chin, edge, 0.55))
    const chinTip = tagTip(new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: tipB })), tipB)
    chinTip.position.set(cx, cy, cz)
    bank.add(chinTip)
  }

  // Engine glow sprite.
  const engMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: engineCol,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const engine = new THREE.Sprite(engMat)
  const [ex, ey, ez] = hardpoints.engine
  engine.position.set(ex, ey, ez)
  engine.scale.set(vandal ? 0.9 : 0.7, vandal ? 0.9 : 0.7, 1)
  bank.add(engine)

  return { root, bank, engine }
}

/**
 * Switches a Hangar ship between normal solid dusk-lit hull and holographic
 * wireframe blueprint inspection without rebuilding geometries.
 */
export function setShipBlueprint(root: THREE.Object3D, enabled: boolean, accentCss = '#2ff3ff'): void {
  const accent = hex(accentCss)
  root.traverse((o) => {
    const role = o.userData?.shipRole as string | undefined
    if (!role) return
    if (role === 'hull' || role === 'wing') {
      const mesh = o as THREE.Mesh
      const mat = mesh.material
      if (!(mat instanceof THREE.MeshStandardMaterial)) return
      if (enabled) {
        mat.wireframe = true
        mat.transparent = true
        mat.opacity = 0.52
        mat.color.copy(BLUEPRINT_FILL)
        mat.emissive.copy(BLUEPRINT_EMISSIVE)
      } else {
        mat.wireframe = false
        mat.transparent = false
        mat.opacity = 1
        mat.color.setHex(o.userData.baseColor ?? 0x232c44)
        mat.emissive.setHex(0x000000)
      }
      mat.needsUpdate = true
    } else if (role === 'edge') {
      const lines = o as THREE.LineSegments
      const mat = lines.material
      if (!(mat instanceof THREE.LineBasicMaterial)) return
      if (enabled) {
        mat.color.setHex(accent)
        mat.opacity = 1
      } else {
        mat.color.setHex(o.userData.baseColor ?? accent)
        mat.opacity = o.userData.baseOpacity ?? 0.8
      }
      mat.needsUpdate = true
    } else if (role === 'tip') {
      const mesh = o as THREE.Mesh
      const mat = mesh.material
      if (!(mat instanceof THREE.MeshBasicMaterial)) return
      mat.color.setHex(enabled ? 0xfff4ff : (o.userData.baseColor ?? 0x2ff3ff))
      mat.needsUpdate = true
    }
  })
}

/** Safely disposes every geometry and material in a built ship group (deduping shared geometries). */
export function disposeShipGroup(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>()
  const mats = new Set<THREE.Material>()
  root.traverse((o) => {
    const maybe = o as THREE.Mesh | THREE.LineSegments | THREE.Sprite
    if ('geometry' in maybe && maybe.geometry instanceof THREE.BufferGeometry) geos.add(maybe.geometry)
    if ('material' in maybe && maybe.material) {
      const m = maybe.material as THREE.Material | THREE.Material[]
      if (Array.isArray(m)) m.forEach(x => mats.add(x))
      else mats.add(m)
    }
  })
  for (const g of geos) g.dispose()
  for (const m of mats) m.dispose()
}
