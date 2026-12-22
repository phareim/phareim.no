/**
 * Bespoke Paper × Neon-CRT × Analog Cassette (`kassett-bånd`) 3D set-pieces for
 * Portal Town, Neon Coast, Town Interiors, Keeper's Hut, Night Market Shop,
 * Lakeside Cave, The Neon Shrine, and The Turn Room.
 *
 * Strictly zero gameplay obstruction: every prop sits on roofs, matchbox wall
 * rims, water surfaces, solid furniture tops, or non-walkable scenic margins.
 * Strictly zero per-frame allocations in every registered animator.
 */
import * as THREE from 'three'
import type { MapDef } from '../../../types'
import { makeCanvas } from '../../sheet'
import type { BuildingBox } from '../atlas8bit'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const ASSIGNED_MAPS = new Set([
  'overworld',
  'arcade',
  'home',
  'library',
  'vip',
  'radio',
  'hut',
  'shop',
  'cave',
  'shrine',
  'turnroom',
])

const INTERIOR_WALL_Y = 1.48
const DUNGEON_WALL_Y = 1.16
const OVERWORLD_WALL_Y = 1.16
const WATER_BOAT_Y = -0.005

const COL_CREAM = new THREE.Color('#f7f0db')
const COL_TAPE = new THREE.Color('#ead7a6')
const COL_BRASS = new THREE.Color('#e0b44c')

interface RoofInfo {
  readonly box: BuildingBox
  readonly yWall: number
  readonly yRidge: number
  readonly zRidge: number
  readonly zEaveS: number
  readonly xMid: number
}

function tileAt(ctx: ZoneBuildContext, col: number, row: number): string {
  if (row < 0 || col < 0 || row >= ctx.rows || col >= ctx.cols) return ''
  return ctx.def.rows[row]?.[col] ?? ''
}

function isWaterTile(ctx: ZoneBuildContext, col: number, row: number): boolean {
  return tileAt(ctx, col, row) === '~'
}

/** Match `terrain.ts`'s folded-cardboard building roof ridge geometry exactly. */
function findBuildingRoof(ctx: ZoneBuildContext, col: number, row: number): RoofInfo | null {
  for (const b of ctx.atlas.buildings) {
    if (col >= b.x0 && col <= b.x1 && row >= b.y0 && row <= b.y1) {
      const z0 = b.y0
      const z1 = b.y1 + 1
      const depth = z1 - z0
      const yWall = 1.72
      const zEaveS = z1 + 0.14
      if (b.roofRows >= 1 && depth >= 3) {
        const frontSpan = Math.min(depth - 0.45, b.roofRows + 0.35)
        const zRidge = zEaveS - frontSpan
        const yPitch = Math.min(0.84, 0.4 + b.roofRows * 0.11)
        return {
          box: b,
          yWall,
          yRidge: yWall + yPitch,
          zRidge,
          zEaveS,
          xMid: (b.x0 + b.x1 + 1) * 0.5,
        }
      }
      return {
        box: b,
        yWall,
        yRidge: yWall,
        zRidge: (z0 + z1) * 0.5,
        zEaveS,
        xMid: (b.x0 + b.x1 + 1) * 0.5,
      }
    }
  }
  return null
}

/**
 * Build a closed, wide-hull folded-paper origami boat geometry (vertex-colored for
 * `ctx.materials.paper`): multi-facet diamond hull, recessed folded deck, crisp
 * triangular origami central sail peak, and bright cream fold-ridge highlights.
 * Every triangle is auto-oriented outward so zero faces backface-cull from any angle.
 */
function buildOrigamiBoatGeometry(
  hullHex: string,
  sailHex: string,
  stripeHex: string,
  scale: number,
): THREE.BufferGeometry {
  const pos: number[] = []
  const norm: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []

  const cHull = new THREE.Color(hullHex)
  const cHullShade = cHull.clone().multiplyScalar(0.84)
  const cHullDeep = cHull.clone().multiplyScalar(0.72)
  const cDeck = COL_CREAM.clone().multiplyScalar(0.92)
  const cSail = new THREE.Color(sailHex)
  const cSailShade = cSail.clone().multiplyScalar(0.84)
  const cStripe = new THREE.Color(stripeHex)
  const vA = new THREE.Vector3()
  const vB = new THREE.Vector3()
  const vC = new THREE.Vector3()
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const fn = new THREE.Vector3()

  const tri = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    outX: number,
    outY: number,
    outZ: number,
    color: THREE.Color,
  ) => {
    vA.set(a[0] * scale, a[1] * scale, a[2] * scale)
    vB.set(b[0] * scale, b[1] * scale, b[2] * scale)
    vC.set(c[0] * scale, c[1] * scale, c[2] * scale)
    e1.subVectors(vB, vA)
    e2.subVectors(vC, vA)
    fn.crossVectors(e1, e2)
    const dot = fn.x * outX + fn.y * outY + fn.z * outZ
    if (dot < 0) {
      const tx = vB.x
      const ty = vB.y
      const tz = vB.z
      vB.copy(vC)
      vC.set(tx, ty, tz)
      fn.negate()
    }
    if (fn.lengthSq() < 0.000001) fn.set(outX, outY, outZ)
    fn.normalize()
    const base = pos.length / 3
    pos.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z)
    norm.push(fn.x, fn.y, fn.z, fn.x, fn.y, fn.z, fn.x, fn.y, fn.z)
    uv.push(0, 0, 1, 0, 0.5, 1)
    col.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b)
    idx.push(base, base + 1, base + 2)
  }

  // Wide, closed folded-paper origami hull (bow +X, stern -X, starboard +Z, port -Z)
  const bow: [number, number, number] = [0.54, 0.25, 0]
  const stern: [number, number, number] = [-0.54, 0.25, 0]
  const keelBow: [number, number, number] = [0.36, 0.01, 0]
  const keelStern: [number, number, number] = [-0.36, 0.01, 0]

  // Flared gunwale shoulders so the boat reads chunky & unmistakable from every camera yaw
  const gunFS: [number, number, number] = [0.24, 0.21, 0.23]
  const gunMS: [number, number, number] = [0.0, 0.2, 0.31]
  const gunAS: [number, number, number] = [-0.24, 0.21, 0.23]
  const gunFP: [number, number, number] = [0.24, 0.21, -0.23]
  const gunMP: [number, number, number] = [0.0, 0.2, -0.31]
  const gunAP: [number, number, number] = [-0.24, 0.21, -0.23]

  const chineS: [number, number, number] = [0.0, 0.01, 0.19]
  const chineP: [number, number, number] = [0.0, 0.01, -0.19]
  const deckMid: [number, number, number] = [0.0, 0.11, 0]

  // 1. Starboard outer folded hull (+Z outward)
  tri(bow, keelBow, gunFS, 0.35, -0.1, 0.9, cHull)
  tri(gunFS, keelBow, chineS, 0.25, -0.2, 0.92, cHullShade)
  tri(gunFS, chineS, gunMS, 0.1, -0.1, 0.98, cHull)
  tri(gunMS, chineS, gunAS, -0.1, -0.1, 0.98, cHullShade)
  tri(gunAS, chineS, keelStern, -0.25, -0.2, 0.92, cHullDeep)
  tri(gunAS, keelStern, stern, -0.35, -0.1, 0.9, cHullShade)

  // 2. Port outer folded hull (-Z outward)
  tri(bow, gunFP, keelBow, 0.35, -0.1, -0.9, cHullShade)
  tri(gunFP, chineP, keelBow, 0.25, -0.2, -0.92, cHullDeep)
  tri(gunFP, gunMP, chineP, 0.1, -0.1, -0.98, cHullShade)
  tri(gunMP, gunAP, chineP, -0.1, -0.1, -0.98, cHull)
  tri(gunAP, keelStern, chineP, -0.25, -0.2, -0.92, cHullShade)
  tri(gunAP, stern, keelStern, -0.35, -0.1, -0.9, cHull)

  // 3. Closed flat keel underside (-Y outward)
  tri(keelBow, chineP, chineS, 0, -1, 0, cHullDeep)
  tri(keelStern, chineS, chineP, 0, -1, 0, cHullDeep)

  // 4. Recessed cream folded cockpit deck (+Y outward)
  tri(bow, gunFS, deckMid, 0, 1, 0, COL_CREAM)
  tri(gunFS, gunMS, deckMid, 0, 1, 0, cDeck)
  tri(gunMS, gunAS, deckMid, 0, 1, 0, cDeck)
  tri(gunAS, stern, deckMid, 0, 1, 0, COL_CREAM)
  tri(bow, deckMid, gunFP, 0, 1, 0, COL_CREAM)
  tri(gunFP, deckMid, gunMP, 0, 1, 0, cDeck)
  tri(gunMP, deckMid, gunAP, 0, 1, 0, cDeck)
  tri(gunAP, deckMid, stern, 0, 1, 0, COL_CREAM)

  // 5. Crisp bright cream scissor-cut rim bevel along the outer gunwale edge (+Y/+Z & +Y/-Z)
  const rimOff = 0.025
  const rimBow: [number, number, number] = [0.54, 0.275, 0]
  const rimStern: [number, number, number] = [-0.54, 0.275, 0]
  const rimMS: [number, number, number] = [0.0, 0.225, 0.31 + rimOff]
  const rimMP: [number, number, number] = [0.0, 0.225, -0.31 - rimOff]
  tri(bow, gunMS, rimMS, 0.1, 0.65, 0.75, COL_CREAM)
  tri(bow, rimMS, rimBow, 0.1, 0.65, 0.75, COL_CREAM)
  tri(stern, rimMS, gunMS, -0.1, 0.65, 0.75, COL_CREAM)
  tri(stern, rimStern, rimMS, -0.1, 0.65, 0.75, COL_CREAM)
  tri(bow, rimMP, gunMP, 0.1, 0.65, -0.75, COL_CREAM)
  tri(bow, rimBow, rimMP, 0.1, 0.65, -0.75, COL_CREAM)
  tri(stern, gunMP, rimMP, -0.1, 0.65, -0.75, COL_CREAM)
  tri(stern, rimMP, rimStern, -0.1, 0.65, -0.75, COL_CREAM)

  // 6. Classic triangular origami central sail peak (solid 4-facet folded pyramid)
  const peak: [number, number, number] = [0.02, 0.56, 0]
  const sailBow: [number, number, number] = [0.28, 0.13, 0]
  const sailStern: [number, number, number] = [-0.26, 0.13, 0]
  const sailS: [number, number, number] = [0.0, 0.13, 0.14]
  const sailP: [number, number, number] = [0.0, 0.13, -0.14]

  tri(peak, sailBow, sailS, 0.35, 0.35, 0.85, cSail)
  tri(peak, sailS, sailStern, -0.35, 0.35, 0.85, cStripe)
  tri(peak, sailP, sailBow, 0.35, 0.35, -0.85, cStripe)
  tri(peak, sailStern, sailP, -0.35, 0.35, -0.85, cSailShade)

  // 7. Bright cream fold-ridge highlight rib running up both edges of the origami sail peak
  const peakHi: [number, number, number] = [0.02, 0.585, 0]
  const ribBowS: [number, number, number] = [0.29, 0.145, 0.024]
  const ribBowP: [number, number, number] = [0.29, 0.145, -0.024]
  const ribSternS: [number, number, number] = [-0.27, 0.145, 0.024]
  const ribSternP: [number, number, number] = [-0.27, 0.145, -0.024]
  tri(peakHi, ribBowS, ribBowP, 0.8, 0.6, 0, COL_CREAM)
  tri(peakHi, ribSternP, ribSternS, -0.8, 0.6, 0, COL_CREAM)

  // Tiny masking-tape / brass origami pennant at the sail peak (double-sided)
  const flagBase: [number, number, number] = [0.02, 0.57, 0]
  const flagTip: [number, number, number] = [-0.14, 0.53, 0.02]
  const flagLow: [number, number, number] = [0.02, 0.47, 0]
  tri(flagBase, flagLow, flagTip, 0, 0.2, 1, COL_TAPE)
  tri(flagBase, flagTip, flagLow, 0, 0.2, -1, COL_BRASS)

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geom.setIndex(idx)
  geom.computeBoundingBox()
  geom.computeBoundingSphere()
  return geom
}

/** Mount a bobbing folded origami paper boat on water (`~`), animated on the 12 fps beat. */
function addOrigamiBoat(
  ctx: ZoneBuildContext,
  x: number,
  z: number,
  opts: {
    hull: string
    sail: string
    stripe?: string
    scale?: number
    rotY?: number
    phase?: number
    lanternColor?: string
  },
): void {
  const col = Math.floor(x)
  const row = Math.floor(z)
  if (!isWaterTile(ctx, col, row)) return

  const scale = opts.scale ?? 1.0
  const baseY = WATER_BOAT_Y
  const baseRotY = opts.rotY ?? 0
  const phase = opts.phase ?? x * 0.7 + z * 0.43

  const geom = buildOrigamiBoatGeometry(opts.hull, opts.sail, opts.stripe ?? '#f7f0db', scale)
  ctx.trackDisposable(geom)

  const mesh = new THREE.Mesh(geom, ctx.materials.paper)
  mesh.name = `origami-boat-${col}-${row}`
  mesh.position.set(x, baseY, z)
  mesh.rotation.y = baseRotY
  mesh.castShadow = true
  mesh.receiveShadow = true
  ctx.addDynamic(mesh)

  if (opts.lanternColor) {
    ctx.addLight({
      x,
      y: z,
      z: 0.42 * scale,
      r: 2.2,
      color: opts.lanternColor,
      a: 0.34,
      pulseAmp: 0.14,
      pulseHz: 0.85,
      phase,
    })
  }

  ctx.addAnimator((u) => {
    if (u.reduced) {
      mesh.position.set(x, baseY, z)
      mesh.rotation.set(0, baseRotY, 0)
      return
    }
    const t = u.stopTime * 1.65 + phase
    mesh.position.x = x + Math.sin(t * 0.45) * 0.045
    mesh.position.y = baseY + Math.sin(t) * 0.032
    mesh.position.z = z + Math.cos(t * 0.35) * 0.03
    mesh.rotation.x = Math.sin(t * 0.9 + 0.8) * 0.085
    mesh.rotation.y = baseRotY + Math.sin(t * 0.4) * 0.09
    mesh.rotation.z = Math.cos(t * 0.85) * 0.065
  })
}

/**
 * Create a pulsing catenary magnetic-tape energy conduit whose glow intensifies on
 * Side B (`u.sideMix`) and flashes on CRT degauss (`u.degauss`). Zero per-frame allocations.
 */
function addSideMixTapeConduit(
  ctx: ZoneBuildContext,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  opts?: {
    sag?: number
    width?: number
    segments?: number
    sideAColor?: string
    sideBColor?: string
    phase?: number
  },
): void {
  const sag = opts?.sag ?? 0.28
  const halfW = (opts?.width ?? 0.06) * 0.5
  const segs = opts?.segments ?? 14
  const phase = opts?.phase ?? 0

  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []

  const dx = x1 - x0
  const dz = z1 - z0
  const horiz = Math.hypot(dx, dz) || 1
  const px = (-dz / horiz) * halfW
  const pz = (dx / horiz) * halfW

  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const x = x0 + dx * t
    const z = z0 + dz * t
    const y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag
    const twist = Math.sin(t * Math.PI * 2) * halfW * 0.45
    pos.push(x - px, y + twist, z - pz)
    pos.push(x + px, y - twist, z + pz)
    uv.push(t, 0, t, 1)
    if (i < segs) {
      const b = i * 2
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geom.setIndex(idx)
  geom.computeVertexNormals()
  geom.computeBoundingBox()
  geom.computeBoundingSphere()

  const sideACol = new THREE.Color(opts?.sideAColor ?? '#8c4b28')
  const sideBCol = new THREE.Color(opts?.sideBColor ?? '#5cf4ff')
  const flashCol = new THREE.Color('#ff6cf4')
  const workCol = new THREE.Color().copy(sideACol)

  const mat = new THREE.MeshBasicMaterial({
    color: workCol,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  })

  ctx.trackDisposable(geom)
  ctx.trackDisposable(mat)

  const mesh = new THREE.Mesh(geom, mat)
  mesh.name = 'cassette-sidemix-conduit'
  mesh.renderOrder = 2
  ctx.addDynamic(mesh)

  ctx.addAnimator((u) => {
    const pulse = u.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(u.stopTime * 3.4 + phase)
    const mix = Math.min(1, Math.max(0, u.sideMix))
    workCol.copy(sideACol).lerp(sideBCol, mix)
    if (u.degauss > 0.01) {
      workCol.lerp(flashCol, Math.min(1, u.degauss * 0.85))
    }
    mat.color.copy(workCol)
    mat.opacity = 0.38 + mix * (0.42 + pulse * 0.18) + u.degauss * 0.2
  })
}

/**
 * Create a live 64×48 pixel-art CRT oscilloscope screen texture for Dusty's Radio Tower.
 * Zero per-frame allocations; repaints only when the 12 fps beat advances.
 */
function createOscilloscopeTexture(ctx: ZoneBuildContext): THREE.CanvasTexture | undefined {
  const W = 64
  const H = 48
  const canvas = makeCanvas(W, H)
  const g = canvas.getContext('2d')
  if (!g) return undefined
  g.imageSmoothingEnabled = false

  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  ctx.trackDisposable(tex)

  let lastKey = -999

  const paint = (beat: number, sideMix: number, degauss: number) => {
    g.fillStyle = '#07131d'
    g.fillRect(0, 0, W, H)

    // Subtle phosphor graticule grid
    g.fillStyle = '#113244'
    for (let gx = 8; gx < W; gx += 8) g.fillRect(gx, 0, 1, H)
    for (let gy = 8; gy < H; gy += 8) g.fillRect(0, gy, W, 1)

    // Center axis
    g.fillStyle = '#1f5a70'
    g.fillRect(0, H >> 1, W, 1)

    // Primary cyan carrier wave
    const t = beat * 0.42
    const amp = 11 + sideMix * 4 + degauss * 6
    g.fillStyle = '#56f7ff'
    for (let x = 2; x < W - 2; x++) {
      const s = Math.sin(x * 0.22 + t) * Math.cos(x * 0.07 - t * 0.5)
      const y = Math.round(H * 0.5 + s * amp)
      g.fillRect(x, y, 1, 2)
    }

    // Secondary magenta harmonic trace
    g.fillStyle = '#ff5de0'
    for (let x = 2; x < W - 2; x += 2) {
      const s2 = Math.sin(x * 0.34 - t * 1.4)
      const y2 = Math.round(H * 0.5 + s2 * (6 + sideMix * 5))
      g.fillRect(x, y2, 2, 1)
    }

    // Tiny blinking REC/TX dot in top-left
    g.fillStyle = (beat & 4) === 0 ? '#ff5578' : '#552030'
    g.fillRect(4, 4, 4, 4)

    // CRT scanline darken every other row
    g.fillStyle = 'rgba(0,0,0,0.22)'
    for (let y = 1; y < H; y += 2) g.fillRect(0, y, W, 1)

    tex.needsUpdate = true
  }

  paint(0, 0, 0)

  ctx.addAnimator((u) => {
    const beat = u.reduced ? 0 : Math.floor(u.stopTime * 12)
    const key = beat * 16 + Math.round(u.sideMix * 8) + Math.round(u.degauss * 4)
    if (key === lastKey) return
    lastKey = key
    paint(beat, u.sideMix, u.degauss)
  })

  return tex
}

/** Stacked folded craft-paper book tower with cream page rims, masking-tape spine, and brass clasp. */
function addBookStack(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  baseRotY: number,
  palette: readonly string[],
): void {
  let curY = y
  const count = palette.length
  for (let i = 0; i < count; i++) {
    const shrink = 1 - i * 0.09
    const w = 0.42 * shrink
    const d = 0.3 * shrink
    const h = 0.085
    const rot = baseRotY + (i % 2 === 0 ? 0.12 : -0.15) * (i * 0.45)
    kit.addFoldedCard(x, curY, z, w, h, d, rot, palette[i]!, i === count - 1)
    curY += h + 0.004
  }
  kit.addBrassBrad(x + 0.06, curY + 0.006, z, 0.028)
}

/** Corrugated kraft-cardboard acoustic baffle panel with paper cones & 4 corner brass brads. */
function addAcousticBaffle(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  facingEast: boolean,
): void {
  const rotY = facingEast ? Math.PI * 0.5 : -Math.PI * 0.5
  const dir = facingEast ? 1 : -1

  // Kraft backing slab mounted flush on the matchbox interior wall
  kit.addFoldedCard(x, y, z, 1.15, 0.72, 0.06, rotY, '#b99364', true)

  // Three pleated paper-cone acoustic baffles projecting inward slightly (<=0.12 tiles, strictly on wall!)
  const coneColors = ['#e9d9b8', '#d7c097', '#e9d9b8'] as const
  for (let i = -1; i <= 1; i++) {
    const cz = z + i * 0.34
    const cy = y + 0.36
    const xOut = x + dir * 0.06
    const xTip = x + dir * 0.14
    kit.addBox(
      Math.min(xOut, xTip),
      cy - 0.14,
      cz - 0.13,
      Math.max(xOut, xTip),
      cy + 0.14,
      cz + 0.13,
      coneColors[i + 1]!,
      'paper',
    )
    kit.addBrassBrad(xTip + dir * 0.008, cy, cz, 0.032)
  }

  // Four corner brass fastener brads + diagonal masking tape
  const bradX = x + dir * 0.038
  kit.addBrassBrad(bradX, y + 0.08, z - 0.48, 0.03)
  kit.addBrassBrad(bradX, y + 0.08, z + 0.48, 0.03)
  kit.addBrassBrad(bradX, y + 0.64, z - 0.48, 0.03)
  kit.addBrassBrad(bradX, y + 0.64, z + 0.48, 0.03)
  kit.addMaskingTape(bradX, y + 0.72, z, 0.42, 0.08, rotY, 0.1)
}

/** Add a rooftop CRT + tape banner accent safely clear of roof wordmark decals. */
function decorateOverworldBuildings(ctx: ZoneBuildContext, kit: ZoneKit): void {
  // 1. Arcade roof (`cols 4..12, rows 10..14`; `ARCADE` decal at x=8.5, y=10.55 — keep center clean!)
  const arcadeRoof = findBuildingRoof(ctx, 8, 12)
  if (arcadeRoof) {
    const yR = arcadeRoof.yRidge
    const zR = arcadeRoof.zRidge
    const xL = arcadeRoof.box.x0 + 0.9
    const xR = arcadeRoof.box.x1 - 0.55
    const xMixtape = arcadeRoof.box.x1 + 0.55

    // Flanking glowing rooftop CRT marquee beacons along the roof ridge
    kit.addCrtMonitor({
      x: xL,
      z: zR,
      y: yR,
      rotY: 0.22,
      scale: 0.78,
      screenColor: '#ff5eb8',
      bezelColor: '#261d3a',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.4,
      lightAlpha: 0.42,
    })
    kit.addCrtMonitor({
      x: xR,
      z: zR,
      y: yR,
      rotY: -0.18,
      scale: 0.78,
      screenColor: '#56f5ff',
      bezelColor: '#261d3a',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.4,
      lightAlpha: 0.42,
    })

    // Angled gable mixtape cassette perched cleanly on the east roof ridge crest
    kit.addCassette({
      x: xMixtape,
      z: zR,
      y: yR,
      rotY: -0.28,
      scale: 0.74,
      stance: 'angled',
      shellColor: '#231b36',
      labelColor: '#ff69b4',
      accentColor: '#66f6ff',
      spinSpeed: 1.5,
      sideLabel: 'B',
    })

    // Magnetic cassette-tape ribbons routed horizontally along the Arcade roof ridge
    kit.addTapeRibbon({
      x0: xL + 0.15,
      y0: yR + 0.55,
      z0: zR,
      x1: xR - 0.15,
      y1: yR + 0.55,
      z1: zR,
      sag: 0.22,
      width: 0.08,
      segments: 14,
    })
    kit.addTapeRibbon({
      x0: xR + 0.22,
      y0: yR + 0.48,
      z0: zR,
      x1: xMixtape - 0.12,
      y1: yR + 0.44,
      z1: zR,
      sag: 0.1,
      width: 0.06,
      segments: 8,
    })

    // Warm tissue-paper awning lanterns pinned to front south eave corners (clear of doorway at col 8)
    kit.addTissueLamp({
      x: arcadeRoof.box.x0 + 0.25,
      z: arcadeRoof.zEaveS + 0.02,
      y: arcadeRoof.yWall - 0.18,
      height: 0.32,
      radius: 0.16,
      color: '#ff96d2',
      pole: false,
      lightRadius: 2.6,
      lightAlpha: 0.35,
    })
    kit.addTissueLamp({
      x: arcadeRoof.box.x1 + 0.75,
      z: arcadeRoof.zEaveS + 0.02,
      y: arcadeRoof.yWall - 0.18,
      height: 0.32,
      radius: 0.16,
      color: '#6df3ff',
      pole: false,
      lightRadius: 2.6,
      lightAlpha: 0.35,
    })
    kit.addMaskingTape(arcadeRoof.box.x0 + 0.3, arcadeRoof.yWall + 0.04, arcadeRoof.zEaveS, 0.45, 0.09, 0.2)
    kit.addBrassBrad(arcadeRoof.box.x1 + 0.75, arcadeRoof.yWall + 0.04, arcadeRoof.zEaveS, 0.04)
  }

  // 2. Petter's House (`cols 12..22, rows 3..7`; keep `PETTER HAREIM` / `PHAREIM.NO` center decals clear!)
  const homeRoof = findBuildingRoof(ctx, 17, 5)
  if (homeRoof) {
    const yR = homeRoof.yRidge
    const zR = homeRoof.zRidge
    // Cozy amber weather-CRT beacon on the far east gable crest
    kit.addCrtMonitor({
      x: homeRoof.box.x1 + 0.25,
      z: zR,
      y: yR,
      rotY: -0.35,
      scale: 0.62,
      screenColor: '#ffbf5e',
      bezelColor: '#3a2c24',
      antenna: true,
      paperFrame: true,
      lightRadius: 2.8,
      lightAlpha: 0.34,
    })
    // Small upright craft-paper mixtape chimney/vane on the far west gable
    kit.addCassette({
      x: homeRoof.box.x0 + 0.75,
      z: zR,
      y: yR,
      rotY: 0.25,
      scale: 0.65,
      stance: 'upright',
      shellColor: '#f2e4c4',
      labelColor: '#5ad8e6',
      accentColor: '#ff8a5b',
      spinSpeed: 0.85,
      sideLabel: 'A',
    })
    // Warm porch tissue lanterns pinned to front eaves (well clear of front door at col 17)
    kit.addTissueLamp({
      x: homeRoof.box.x0 + 0.4,
      z: homeRoof.zEaveS,
      y: homeRoof.yWall - 0.16,
      height: 0.28,
      radius: 0.14,
      color: '#ffdc96',
      pole: false,
      lightRadius: 2.5,
      lightAlpha: 0.34,
    })
    kit.addTissueLamp({
      x: homeRoof.box.x1 + 0.6,
      z: homeRoof.zEaveS,
      y: homeRoof.yWall - 0.16,
      height: 0.28,
      radius: 0.14,
      color: '#ffdc96',
      pole: false,
      lightRadius: 2.5,
      lightAlpha: 0.34,
    })
  }

  // 3. Sleeper Newsstand (`cols 14..16, rows 22..24`; keep `SLEEPER_` decal at x=15.5, y=22.35 clear!)
  const newsRoof = findBuildingRoof(ctx, 15, 23)
  if (newsRoof) {
    kit.addCrtMonitor({
      x: newsRoof.box.x1 + 0.55,
      z: newsRoof.zRidge + 0.2,
      y: newsRoof.yWall + 0.2,
      rotY: -0.45,
      scale: 0.52,
      screenColor: '#ff70a8',
      antenna: true,
      paperFrame: true,
      lightRadius: 2.4,
      lightAlpha: 0.34,
    })
    kit.addMaskingTape(newsRoof.box.x0 + 0.4, newsRoof.yWall + 0.04, newsRoof.zEaveS, 0.4, 0.08, -0.15)
  }

  // 4. Keeper's Hut exterior (`cols 44..49, rows 25..28`)
  const hutRoof = findBuildingRoof(ctx, 46, 26)
  if (hutRoof) {
    kit.addOrigamiMonument({
      x: hutRoof.box.x0 + 0.8,
      z: hutRoof.zRidge,
      y: hutRoof.yRidge,
      rotY: 0.3,
      scale: 0.55,
      kind: 'crystal',
      color: '#ffd978',
      accentColor: '#f7f0db',
      glowColor: '#ffba48',
    })
    kit.addTissueLamp({
      x: hutRoof.box.x1 + 0.55,
      z: hutRoof.zEaveS,
      y: hutRoof.yWall - 0.16,
      height: 0.3,
      radius: 0.15,
      color: '#ffcf7d',
      pole: false,
      lightRadius: 2.8,
      lightAlpha: 0.38,
    })
  }

  // 5. Night Market Shop building (`cols 71..77, rows 2..5`)
  const shopRoof = findBuildingRoof(ctx, 74, 3)
  if (shopRoof) {
    const yR = shopRoof.yRidge
    const zR = shopRoof.zRidge
    kit.addCrtMonitor({
      x: shopRoof.box.x0 + 1.0,
      z: zR,
      y: yR,
      rotY: 0.2,
      scale: 0.72,
      screenColor: '#ff5ed6',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.2,
      lightAlpha: 0.4,
    })
    kit.addCassette({
      x: shopRoof.box.x1 - 0.1,
      z: zR,
      y: yR,
      rotY: -0.25,
      scale: 0.78,
      stance: 'angled',
      shellColor: '#1f1833',
      labelColor: '#ffd45e',
      accentColor: '#ff5ed6',
      spinSpeed: 1.4,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({
      x0: shopRoof.box.x0 + 1.15,
      y0: yR + 0.45,
      z0: zR,
      x1: shopRoof.box.x1 - 0.25,
      y1: yR + 0.45,
      z1: zR,
      sag: 0.18,
      width: 0.07,
      segments: 10,
    })
  }
}

/** Build all Portal Town, Pier, Coast, Night Market, Hollow Graves, and Mirror Lake props. */
function buildOverworld(ctx: ZoneBuildContext, kit: ZoneKit): void {
  decorateOverworldBuildings(ctx, kit)

  // --- A. Portal Town Plaza: Cassette View-Master Kiosk around Viewfinder `Ω` at (25, 12) ---
  // `Ω` is solid tile `'Z'` at x∈[25,26], z∈[12,13]; player interacts from south (25.5, 13.5).
  // Keep all props strictly within the solid (25, 12) tile and the solid lamp post at (27, 11).
  const plazaY = ctx.groundY(25.5, 12.5)
  // Kraft cardstock plinth backing along north edge of the viewfinder tile
  kit.addBox(25.06, plazaY, 12.04, 25.94, plazaY + 0.18, 12.36, '#c8ab7c', 'kraft')
  kit.addMaskingTape(25.5, plazaY + 0.19, 12.08, 0.56, 0.09, 0)
  kit.addBrassBrad(25.14, plazaY + 0.19, 12.22, 0.032)
  kit.addBrassBrad(25.86, plazaY + 0.19, 12.22, 0.032)

  // Angled C-90 cassette easel (Side A) on the NW corner of the viewfinder plinth
  kit.addCassette({
    x: 25.25,
    z: 12.18,
    y: plazaY + 0.18,
    rotY: 0.32,
    scale: 0.52,
    stance: 'angled',
    shellColor: '#f3e5c6',
    labelColor: '#56e8ff',
    accentColor: '#ff6ba8',
    spinSpeed: 1.25,
    sideLabel: 'A',
  })
  // Glowing mini CRT monitor (Side B) on the NE corner of the viewfinder plinth
  kit.addCrtMonitor({
    x: 25.78,
    z: 12.2,
    y: plazaY + 0.18,
    rotY: -0.35,
    scale: 0.44,
    screenColor: '#60f8ff',
    bezelColor: '#221b38',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.0,
    lightAlpha: 0.42,
  })

  // Folded-cardboard A/B signpost fastened with masking tape & brass brads at solid lamp post (27, 11)
  const postY = ctx.groundY(27.5, 11.5)
  kit.addFoldedCard(27.52, postY + 0.58, 11.44, 0.62, 0.42, 0.06, -0.32, '#f4e6c4', true)
  kit.addBox(27.28, postY + 0.68, 11.49, 27.5, postY + 0.88, 11.52, '#d8b482', 'kraft')
  kit.addBox(27.54, postY + 0.68, 11.49, 27.76, postY + 0.88, 11.52, '#54e8ff', 'tissue')
  kit.addMaskingTape(27.32, postY + 0.96, 11.48, 0.28, 0.07, -0.55)
  kit.addMaskingTape(27.72, postY + 0.62, 11.48, 0.26, 0.07, 0.45)
  kit.addBrassBrad(27.52, postY + 0.94, 11.48, 0.035)
  kit.addBrassBrad(27.52, postY + 0.62, 11.48, 0.035)

  // Draped magnetic cassette-tape ribbon arching overhead from View-Master kiosk to signpost
  kit.addTapeRibbon({
    x0: 25.68,
    y0: plazaY + 0.95,
    z0: 12.18,
    x1: 27.46,
    y1: postY + 1.08,
    z1: 11.44,
    sag: 0.22,
    width: 0.055,
    segments: 12,
  })
  // Plus a gentle pulsing Side-B light on the viewfinder kiosk
  ctx.addLight({
    x: 25.5,
    y: 12.3,
    z: 0.85,
    r: 3.4,
    color: '#78f4ff',
    a: 0.36,
    pulseAmp: 0.14,
    pulseHz: 0.9,
    sideBBoost: 1.55,
  })

  // --- B. Pier & Open Ocean (`col 20, rows 29..38`) ---
  // Folded origami paper boats gently bobbing on the 12 fps stop-motion beat off the pier & beach
  addOrigamiBoat(ctx, 16.8, 32.6, {
    hull: '#f7f0db',
    sail: '#5ee8ff',
    stripe: '#ff70b8',
    scale: 1.12,
    rotY: 0.34,
    phase: 0.3,
    lanternColor: '#ffda88',
  })
  addOrigamiBoat(ctx, 23.6, 35.4, {
    hull: '#f3dfb8',
    sail: '#ff7b89',
    stripe: '#ffe29a',
    scale: 1.06,
    rotY: -0.42,
    phase: 1.9,
    lanternColor: '#ffba74',
  })
  addOrigamiBoat(ctx, 14.3, 37.9, {
    hull: '#ebe2c8',
    sail: '#7effc4',
    stripe: '#58d8ff',
    scale: 0.98,
    rotY: 0.48,
    phase: 3.4,
  })
  addOrigamiBoat(ctx, 26.2, 38.4, {
    hull: '#f4e8d1',
    sail: '#c59bff',
    stripe: '#72f0ff',
    scale: 1.02,
    rotY: -0.32,
    phase: 4.7,
    lanternColor: '#98e8ff',
  })
  addOrigamiBoat(ctx, 18.4, 41.4, {
    hull: '#f7edd4',
    sail: '#ffd666',
    stripe: '#ff7aa8',
    scale: 0.94,
    rotY: 0.22,
    phase: 5.5,
  })

  // Translucent warm tissue-paper string lanterns flanking the pier (just outside col 20 deck over water!)
  const pierY = ctx.groundY(20.5, 31.5)
  const pierLanternRows = [30.4, 33.4, 36.4] as const
  for (let i = 0; i < pierLanternRows.length; i++) {
    const rz = pierLanternRows[i]!
    const warmCol = i % 2 === 0 ? '#ffd584' : '#ff9cc4'
    kit.addTissueLamp({
      x: 19.72,
      z: rz,
      y: pierY,
      height: 1.42,
      radius: 0.17,
      color: warmCol,
      pole: true,
      lightRadius: 3.1,
      lightAlpha: 0.42,
    })
    kit.addTissueLamp({
      x: 21.28,
      z: rz,
      y: pierY,
      height: 1.42,
      radius: 0.17,
      color: i % 2 === 0 ? '#ff9cc4' : '#ffd584',
      pole: true,
      lightRadius: 3.1,
      lightAlpha: 0.42,
    })
    // Overhead festoon tape string across the pier between west & east poles (high at y=1.55)
    kit.addTapeRibbon({
      x0: 19.72,
      y0: pierY + 1.48,
      z0: rz,
      x1: 21.28,
      y1: pierY + 1.48,
      z1: rz,
      sag: 0.16,
      width: 0.045,
      segments: 8,
    })
    if (i > 0) {
      const prevZ = pierLanternRows[i - 1]!
      kit.addTapeRibbon({
        x0: 19.72,
        y0: pierY + 1.44,
        z0: prevZ,
        x1: 19.72,
        y1: pierY + 1.44,
        z1: rz,
        sag: 0.24,
        width: 0.04,
        segments: 10,
      })
      kit.addTapeRibbon({
        x0: 21.28,
        y0: pierY + 1.44,
        z0: prevZ,
        x1: 21.28,
        y1: pierY + 1.44,
        z1: rz,
        sag: 0.24,
        width: 0.04,
        segments: 10,
      })
    }
  }

  // Beach DJ booths (`ZZZ` at row 29, cols 24..26 and 32..34): cassette decks & mini CRT eqs on solid Z corners
  const beachY = ctx.groundY(25.5, 29.5)
  kit.addCassette({
    x: 24.38,
    z: 29.28,
    y: beachY + 0.72,
    rotY: 0.25,
    scale: 0.5,
    stance: 'angled',
    shellColor: '#221c35',
    labelColor: '#66f4ff',
    accentColor: '#ff70c0',
    spinSpeed: 2.1,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 26.62,
    z: 29.28,
    y: beachY + 0.72,
    rotY: -0.25,
    scale: 0.42,
    screenColor: '#66f4ff',
    paperFrame: true,
    lightRadius: 2.4,
    lightAlpha: 0.34,
  })
  kit.addCrtMonitor({
    x: 32.38,
    z: 29.28,
    y: beachY + 0.72,
    rotY: 0.25,
    scale: 0.42,
    screenColor: '#ff70c0',
    paperFrame: true,
    lightRadius: 2.4,
    lightAlpha: 0.34,
  })
  kit.addCassette({
    x: 34.62,
    z: 29.28,
    y: beachY + 0.72,
    rotY: -0.25,
    scale: 0.5,
    stance: 'angled',
    shellColor: '#f3e3bf',
    labelColor: '#ff8a5c',
    accentColor: '#ffe066',
    spinSpeed: 2.0,
    sideLabel: 'B',
  })

  // --- C. Whisper Woods & Coast Road ---
  // Scenic forest trail spire & warm tissue lantern tucked on solid `T` tree border near Woods Gate
  if (tileAt(ctx, 43, 1) === 'T') {
    const wy = ctx.groundY(43.5, 1.5)
    kit.addOrigamiMonument({
      x: 43.5,
      z: 1.5,
      y: wy,
      rotY: 0.25,
      scale: 0.85,
      kind: 'spire',
      color: '#4c785c',
      accentColor: '#f7f0db',
      glowColor: '#ffe078',
    })
    kit.addTissueLamp({
      x: 42.6,
      z: 2.3,
      y: wy,
      height: 1.25,
      radius: 0.18,
      color: '#ffd67c',
      pole: true,
      lightRadius: 3.2,
      lightAlpha: 0.4,
    })
  }
  // Mid-Whisper Woods cassette trail marker on solid `T` tree bank (`col 52, row 5`)
  if (tileAt(ctx, 52, 5) === 'T') {
    const wy = ctx.groundY(52.5, 5.5)
    kit.addCassette({
      x: 52.5,
      z: 5.5,
      y: wy + 0.35,
      rotY: -0.35,
      scale: 0.72,
      stance: 'angled',
      shellColor: '#3a5444',
      labelColor: '#f2e4c2',
      accentColor: '#76ffaa',
      spinSpeed: 0.9,
      sideLabel: 'A',
    })
    kit.addTissueLamp({
      x: 53.5,
      z: 5.5,
      y: wy,
      height: 1.15,
      radius: 0.17,
      color: '#98ffbe',
      pole: true,
      lightRadius: 3.0,
      lightAlpha: 0.36,
    })
    kit.addTapeRibbon({
      x0: 52.5,
      y0: wy + 0.92,
      z0: 5.5,
      x1: 53.5,
      y1: wy + 1.18,
      z1: 5.5,
      sag: 0.14,
      width: 0.046,
      segments: 8,
    })
  }
  // Coast Road lantern posts along the solid `T` treeline (`row 21`)
  if (tileAt(ctx, 24, 21) === 'T' && tileAt(ctx, 34, 21) === 'T') {
    const cy = ctx.groundY(24.5, 21.5)
    kit.addTissueLamp({
      x: 24.5,
      z: 21.55,
      y: cy,
      height: 1.32,
      radius: 0.18,
      color: '#ffd888',
      pole: true,
      lightRadius: 3.2,
      lightAlpha: 0.38,
    })
    kit.addTissueLamp({
      x: 34.5,
      z: 21.55,
      y: cy,
      height: 1.32,
      radius: 0.18,
      color: '#ff96c4',
      pole: true,
      lightRadius: 3.2,
      lightAlpha: 0.38,
    })
    kit.addFoldedCard(24.5, cy + 0.62, 21.72, 0.52, 0.32, 0.05, 0.12, '#f4e6c4', true)
    kit.addBrassBrad(24.5, cy + 0.9, 21.75, 0.032)
  }

  // --- D. Night Market (`cols 68..91, rows 0..19`) ---
  // Backlit vellum lanterns perched along the solid north wall (`row 0`, clear of gate `Ɗ` at col 81)
  const marketLanternXs = [71.5, 76.5, 85.5, 89.5] as const
  for (let i = 0; i < marketLanternXs.length; i++) {
    const lx = marketLanternXs[i]!
    kit.addTissueLamp({
      x: lx,
      z: 0.52,
      y: OVERWORLD_WALL_Y,
      height: 0.72,
      radius: 0.22,
      color: i % 2 === 0 ? '#ffcf74' : '#ff7ec6',
      pole: true,
      lightRadius: 3.5,
      lightAlpha: 0.44,
    })
  }
  // Overhead cassette-tape lantern strings along the Night Market north wall
  kit.addTapeRibbon({
    x0: 71.5,
    y0: OVERWORLD_WALL_Y + 0.76,
    z0: 0.52,
    x1: 76.5,
    y1: OVERWORLD_WALL_Y + 0.76,
    z1: 0.52,
    sag: 0.26,
    width: 0.055,
    segments: 12,
  })
  kit.addTapeRibbon({
    x0: 85.5,
    y0: OVERWORLD_WALL_Y + 0.76,
    z0: 0.52,
    x1: 89.5,
    y1: OVERWORLD_WALL_Y + 0.76,
    z1: 0.52,
    sag: 0.22,
    width: 0.055,
    segments: 10,
  })

  // Boombox cassette stalls on solid `nn` counters (`row 3`, cols `83..84` and `86..87`)
  const stallY = ctx.groundY(83.5, 3.5)
  kit.addCassette({
    x: 83.6,
    z: 3.42,
    y: stallY + 0.72,
    rotY: 0.14,
    scale: 0.62,
    stance: 'upright',
    shellColor: '#231b38',
    labelColor: '#ff70b8',
    accentColor: '#60f4ff',
    spinSpeed: 1.8,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 84.55,
    z: 3.44,
    y: stallY + 0.72,
    rotY: -0.22,
    scale: 0.44,
    screenColor: '#66ff9e',
    paperFrame: true,
    lightRadius: 2.6,
    lightAlpha: 0.38,
  })
  kit.addCrtMonitor({
    x: 86.55,
    z: 3.44,
    y: stallY + 0.72,
    rotY: 0.22,
    scale: 0.46,
    screenColor: '#ffcb5c',
    antenna: true,
    paperFrame: true,
    lightRadius: 2.6,
    lightAlpha: 0.38,
  })
  kit.addCassette({
    x: 87.55,
    z: 3.42,
    y: stallY + 0.72,
    rotY: -0.18,
    scale: 0.58,
    stance: 'angled',
    shellColor: '#f2e4c2',
    labelColor: '#56e8ff',
    accentColor: '#ff74ba',
    spinSpeed: 1.55,
    sideLabel: 'B',
  })
  kit.addTapeRibbon({
    x0: 83.6,
    y0: stallY + 1.38,
    z0: 3.42,
    x1: 87.55,
    y1: stallY + 1.32,
    z1: 3.42,
    sag: 0.18,
    width: 0.048,
    segments: 10,
  })

  // Floating glowing vellum lotus lantern in the Night Market pool (`cols 76..79, rows 9..12`)
  if (isWaterTile(ctx, 77, 10)) {
    kit.addOrigamiMonument({
      x: 78.0,
      z: 11.0,
      y: WATER_BOAT_Y,
      rotY: 0.4,
      scale: 0.65,
      kind: 'beacon',
      color: '#ffd996',
      accentColor: '#ff7ec6',
      glowColor: '#ffbb66',
    })
  }

  // --- D. Hollow Graves (`cols 92..103, rows 0..27`) ---
  // Folded origami paper obelisks perched on solid `#` cliff walls flanking the graveyard
  const obeliskSpots: ReadonlyArray<readonly [number, number, number]> = [
    [92.5, 5.5, 1.05],
    [103.5, 5.5, 1.05],
    [92.5, 15.5, 0.95],
    [103.5, 15.5, 0.95],
    [94.5, 1.5, 1.18],
    [102.5, 1.5, 1.18],
  ]
  for (let i = 0; i < obeliskSpots.length; i++) {
    const [ox, oz, sc] = obeliskSpots[i]!
    kit.addOrigamiMonument({
      x: ox,
      z: oz,
      y: OVERWORLD_WALL_Y,
      rotY: i % 2 === 0 ? 0.18 : -0.18,
      scale: sc,
      kind: 'spire',
      color: '#4e446b',
      accentColor: '#e5dac2',
      glowColor: '#58ff9a',
    })
  }
  // Eerie green-phosphor CRT memorial lantern on the north shrine cliff wall (`(95.5, 4.4)` is solid `#`)
  kit.addCrtMonitor({
    x: 95.4,
    z: 4.45,
    y: OVERWORLD_WALL_Y,
    rotY: 0.28,
    scale: 0.72,
    screenColor: '#52ff96',
    bezelColor: '#1d1c2e',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.48,
  })
  ctx.addLight({
    x: 95.4,
    y: 4.6,
    z: OVERWORLD_WALL_Y + 0.5,
    r: 4.4,
    color: '#52ff96',
    a: 0.42,
    pulseAmp: 0.2,
    pulseHz: 0.75,
    sideBBoost: 1.5,
  })
  // Draped ferric tape ribbon between the west graveyard wall obelisk and the CRT memorial
  kit.addTapeRibbon({
    x0: 92.5,
    y0: OVERWORLD_WALL_Y + 0.95,
    z0: 5.5,
    x1: 95.3,
    y1: OVERWORLD_WALL_Y + 0.65,
    z1: 4.45,
    sag: 0.2,
    width: 0.055,
    segments: 10,
  })

  // --- E. Mirror Lake (`cols 77..100, rows 31..41`) ---
  // Origami crystal spires rising from open lake water (strictly verified `~` tiles, well clear of island 87..89)
  if (isWaterTile(ctx, 94, 34)) {
    kit.addOrigamiMonument({
      x: 94.5,
      z: 34.5,
      y: WATER_BOAT_Y - 0.04,
      rotY: 0.25,
      scale: 1.38,
      kind: 'crystal',
      color: '#bceeff',
      accentColor: '#f7f0db',
      glowColor: '#5cf4ff',
    })
    ctx.addLight({
      x: 94.5,
      y: 34.5,
      z: 1.15,
      r: 4.6,
      color: '#66f4ff',
      a: 0.45,
      pulseAmp: 0.16,
      pulseHz: 0.65,
      sideBBoost: 1.4,
    })
  }
  if (isWaterTile(ctx, 83, 39)) {
    kit.addOrigamiMonument({
      x: 83.5,
      z: 39.5,
      y: WATER_BOAT_Y - 0.04,
      rotY: -0.45,
      scale: 0.95,
      kind: 'crystal',
      color: '#d4c6ff',
      accentColor: '#f7f0db',
      glowColor: '#98c8ff',
    })
  }
  // Shimmering tape-ribbon reed markers standing in Mirror Lake's water margins
  const reedPairs: ReadonlyArray<readonly [number, number, number, number]> = [
    [80.5, 33.4, 83.4, 32.4],
    [96.6, 33.4, 98.4, 36.6],
    [95.4, 39.4, 92.4, 40.2],
  ]
  for (const [ax, az, bx, bz] of reedPairs) {
    if (!isWaterTile(ctx, Math.floor(ax), Math.floor(az))) continue
    if (!isWaterTile(ctx, Math.floor(bx), Math.floor(bz))) continue
    kit.addBox(ax - 0.04, WATER_BOAT_Y - 0.08, az - 0.04, ax + 0.04, 0.86, az + 0.04, '#b89b6c', 'kraft')
    kit.addBrassBrad(ax, 0.88, az, 0.036)
    kit.addBox(bx - 0.04, WATER_BOAT_Y - 0.08, bz - 0.04, bx + 0.04, 0.82, bz + 0.04, '#b89b6c', 'kraft')
    kit.addBrassBrad(bx, 0.84, bz, 0.036)
    kit.addTapeRibbon({
      x0: ax,
      y0: 0.82,
      z0: az,
      x1: bx,
      y1: 0.78,
      z1: bz,
      sag: 0.16,
      width: 0.048,
      segments: 10,
    })
    addSideMixTapeConduit(ctx, ax, 0.8, az, bx, 0.76, bz, {
      sag: 0.19,
      width: 0.036,
      segments: 10,
      sideAColor: '#70c8e8',
      sideBColor: '#76f8ff',
      phase: ax * 0.4,
    })
  }
  // Origami paper swan-boat drifting gently on Mirror Lake
  addOrigamiBoat(ctx, 91.6, 37.8, {
    hull: '#f7f0db',
    sail: '#a8f0ff',
    stripe: '#ff9ae0',
    scale: 1.0,
    rotY: -0.45,
    phase: 2.6,
    lanternColor: '#7ef6ff',
  })
}

/** Build Arcade (`arcade`, 17×11) giant mixtape monument, wall-rim CRTs, tape ribbons, & cable patches. */
function buildArcade(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Giant C-90 analog mixtape monument centered proudly over the Hall of Fame board (`col 8, row 0`)
  kit.addCassette({
    x: 8.5,
    z: 0.44,
    y: yTop,
    rotY: 0,
    scale: 1.55,
    stance: 'upright',
    shellColor: '#22183a',
    labelColor: '#ff64b8',
    accentColor: '#56f5ff',
    spinSpeed: 1.5,
    sideLabel: 'A',
  })
  kit.addMaskingTape(7.45, yTop + 0.04, 0.88, 0.46, 0.09, 0.25)
  kit.addMaskingTape(9.55, yTop + 0.04, 0.88, 0.46, 0.09, -0.25)

  // Glowing CRT broadcast monitors along the north wall rim (staying clear of HANGAR door at col 13!)
  kit.addCrtMonitor({
    x: 3.2,
    z: 0.48,
    y: yTop,
    rotY: 0.14,
    scale: 0.82,
    screenColor: '#56f5ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 11.4,
    z: 0.48,
    y: yTop,
    rotY: -0.14,
    scale: 0.8,
    screenColor: '#ff62c8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 15.2,
    z: 0.48,
    y: yTop,
    rotY: -0.24,
    scale: 0.7,
    screenColor: '#ffd15c',
    paperFrame: true,
    lightRadius: 3.0,
    lightAlpha: 0.36,
  })

  // HIGH SCORES west wall (`col 0`, right above Q HIGH SCORES sign at row 8)
  kit.addCrtMonitor({
    x: 0.48,
    z: 7.7,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.82,
    screenColor: '#5cf4ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCassette({
    x: 0.46,
    z: 4.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.92,
    stance: 'upright',
    shellColor: '#f3e5c4',
    labelColor: '#ff68a8',
    accentColor: '#ffd45e',
    spinSpeed: 1.2,
    sideLabel: 'B',
  })

  // East wall rim (`col 16`) broadcast monitor + prize shelf card
  kit.addCrtMonitor({
    x: 16.52,
    z: 4.8,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.78,
    screenColor: '#ff70c4',
    paperFrame: true,
    lightRadius: 3.2,
    lightAlpha: 0.4,
  })
  kit.addFoldedCard(16.45, yTop, 7.6, 0.8, 0.5, 0.08, -Math.PI * 0.5, '#d6b684', true)
  kit.addBrassBrad(16.4, yTop + 0.42, 7.3, 0.036)
  kit.addBrassBrad(16.4, yTop + 0.42, 7.9, 0.036)

  // Unspooled magnetic cassette ribbons stringing high along the upper matchbox wall rim
  kit.addTapeRibbon({ x0: 3.3, y0: yTop + 0.52, z0: 0.54, x1: 7.6, y1: yTop + 0.88, z1: 0.5, sag: 0.18, width: 0.07 })
  kit.addTapeRibbon({ x0: 9.4, y0: yTop + 0.88, z0: 0.5, x1: 11.3, y1: yTop + 0.52, z1: 0.54, sag: 0.14, width: 0.07 })
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.46, z0: 0.65, x1: 3.1, y1: yTop + 0.52, z1: 0.54, sag: 0.16, width: 0.06 })
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.46, z0: 0.65, x1: 0.56, y1: yTop + 0.62, z1: 4.5, sag: 0.22, width: 0.06 })
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.62, z0: 4.5, x1: 0.56, y1: yTop + 0.52, z1: 7.6, sag: 0.2, width: 0.06 })
  kit.addTapeRibbon({ x0: 15.3, y0: yTop + 0.48, z0: 0.55, x1: 16.46, y1: yTop + 0.52, z1: 4.8, sag: 0.24, width: 0.06 })

  // Central island pillar topper tissue lanterns (`I` pillars at (5, 4) & (10, 4) — solid tiles!)
  kit.addTissueLamp({
    x: 5.5,
    z: 4.5,
    y: 1.18,
    height: 0.34,
    radius: 0.18,
    color: '#6af5ff',
    pole: false,
    lightRadius: 2.8,
    lightAlpha: 0.34,
  })
  kit.addTissueLamp({
    x: 10.5,
    z: 4.5,
    y: 1.18,
    height: 0.34,
    radius: 0.18,
    color: '#ff80cc',
    pole: false,
    lightRadius: 2.8,
    lightAlpha: 0.34,
  })

  // Flat masking-tape floor/wall cable patches (paper-thin, zero obstruction!)
  const floorY = ctx.groundY(8.5, 5.5) + 0.014
  kit.addMaskingTape(1.18, floorY, 7.6, 0.55, 0.11, 0.12)
  kit.addMaskingTape(1.22, floorY, 8.2, 0.45, 0.1, -0.22)
  kit.addMaskingTape(5.5, floorY, 5.05, 0.48, 0.1, 0.05)
  kit.addMaskingTape(10.5, floorY, 5.05, 0.48, 0.1, -0.05)
  kit.addMaskingTape(8.5, yTop + 0.02, 0.96, 0.85, 0.1, 0)
  kit.addBrassBrad(1.02, yTop - 0.12, 7.7, 0.034)
  kit.addBrassBrad(1.02, yTop - 0.12, 4.5, 0.034)
}

/** Build Dusty's Radio Tower (`radio`, 10×8): dual-reel cassette rack, acoustic baffles, CRT oscilloscope. */
function buildRadio(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const scopeTex = createOscilloscopeTexture(ctx)

  // Spinning dual-reel C-90 cassette wall rack along north matchbox rim (`row 0`)
  const rackX = [2.0, 3.6, 5.2] as const
  const rackLabels = ['#ff6a78', '#56f0ff', '#ffd460'] as const
  for (let i = 0; i < rackX.length; i++) {
    const rx = rackX[i]!
    kit.addCassette({
      x: rx,
      z: 0.46,
      y: yTop,
      rotY: 0,
      scale: 0.95,
      stance: 'upright',
      shellColor: i === 1 ? '#201a34' : '#f1e2c0',
      labelColor: rackLabels[i]!,
      accentColor: i === 1 ? '#ff64c8' : '#3a2c44',
      spinSpeed: 1.4 + i * 0.45,
      sideLabel: i === 1 ? 'B' : 'A',
    })
  }

  // Pulsing cyan/magenta CRT oscilloscope monitor on north-east wall console (`x=7.5, z=0.5`)
  kit.addCrtMonitor({
    x: 7.55,
    z: 0.5,
    y: yTop,
    rotY: -0.18,
    scale: 0.92,
    screenColor: '#56f7ff',
    bezelColor: '#1d1c30',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.5,
    screenMap: scopeTex,
  })
  ctx.addLight({
    x: 7.55,
    y: 0.85,
    z: yTop + 0.5,
    r: 4.4,
    color: '#ff5de0',
    a: 0.32,
    pulseAmp: 0.22,
    pulseHz: 1.3,
    sideBBoost: 1.6,
  })

  // Secondary tabletop mini CRT monitor on solid `ww` desk (`row 1, cols 3..4`)
  const deskY = ctx.groundY(3.5, 1.5)
  kit.addCrtMonitor({
    x: 4.15,
    z: 1.38,
    y: deskY + 0.72,
    rotY: -0.25,
    scale: 0.44,
    screenColor: '#56f7ff',
    paperFrame: true,
    lightRadius: 2.2,
    lightAlpha: 0.34,
    screenMap: scopeTex,
  })

  // Paper-cone acoustic baffles fastened with brass brads along west (`col 0`) & east (`col 9`) walls
  addAcousticBaffle(kit, 0.94, 0.58, 2.6, true)
  addAcousticBaffle(kit, 0.94, 0.58, 4.6, true)
  addAcousticBaffle(kit, 9.06, 0.58, 2.6, false)
  addAcousticBaffle(kit, 9.06, 0.58, 4.6, false)

  // Overhead magnetic cassette-tape leads linking the spinning rack to the oscilloscope & walls
  kit.addTapeRibbon({ x0: 2.0, y0: yTop + 0.6, z0: 0.52, x1: 3.6, y1: yTop + 0.6, z1: 0.52, sag: 0.14, width: 0.05 })
  kit.addTapeRibbon({ x0: 3.6, y0: yTop + 0.6, z0: 0.52, x1: 5.2, y1: yTop + 0.6, z1: 0.52, sag: 0.14, width: 0.05 })
  kit.addTapeRibbon({ x0: 5.2, y0: yTop + 0.6, z0: 0.52, x1: 7.45, y1: yTop + 0.55, z1: 0.52, sag: 0.18, width: 0.055 })
  kit.addTapeRibbon({ x0: 0.52, y0: yTop + 0.12, z0: 2.6, x1: 2.0, y1: yTop + 0.56, z1: 0.52, sag: 0.2, width: 0.048 })
  kit.addTapeRibbon({ x0: 7.75, y0: yTop + 0.55, z0: 0.52, x1: 9.48, y1: yTop + 0.12, z1: 2.6, sag: 0.2, width: 0.048 })
}

/** Build Petter's House (`home`, 15×10): desk amber CRT, angled mixtape, book towers, reading lamps. */
function buildHome(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const deskY = ctx.groundY(1.5, 3.5)

  // Petter's desk (`ww` solid at row 3, cols 1..2): warm amber-phosphor CRT + angled mixtape cassette
  kit.addCrtMonitor({
    x: 1.44,
    z: 3.36,
    y: deskY + 0.68,
    rotY: 0.36,
    scale: 0.46,
    screenColor: '#ffba52',
    bezelColor: '#3a2d24',
    paperFrame: true,
    lightRadius: 2.8,
    lightAlpha: 0.4,
  })
  kit.addCassette({
    x: 2.44,
    z: 3.44,
    y: deskY + 0.68,
    rotY: -0.42,
    scale: 0.42,
    stance: 'angled',
    shellColor: '#f4e6c6',
    labelColor: '#ff8a4c',
    accentColor: '#56d8e6',
    spinSpeed: 1.0,
    sideLabel: 'A',
  })

  // Stacked folded craft-paper book towers on wall ledges (clear of framed print S at col 3)
  addBookStack(kit, 1.5, yTop, 0.5, 0.12, ['#c85c52', '#4c7e8c', '#d8a852', '#7a628e', '#e8d8b6'])
  addBookStack(kit, 13.4, yTop, 0.5, -0.22, ['#547c64', '#b86448', '#d6b468', '#52688c'])
  addBookStack(kit, 0.52, yTop, 5.4, 0.4, ['#8c5a74', '#d89c54', '#548c84', '#e5d4b0'])
  addBookStack(kit, 14.48, yTop, 5.4, -0.35, ['#5c6c94', '#c87258', '#d4b060'])

  // Warm tissue-paper reading lamps along west & east matchbox rims
  kit.addTissueLamp({
    x: 0.54,
    z: 3.4,
    y: yTop,
    height: 0.66,
    radius: 0.2,
    color: '#ffe09c',
    pole: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addTissueLamp({
    x: 14.46,
    z: 3.4,
    y: yTop,
    height: 0.66,
    radius: 0.2,
    color: '#ffd68c',
    pole: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })

  // Mini Sleeper status CRT perched atop the east wall above the login console (`col 13, row 3`)
  kit.addCrtMonitor({
    x: 14.48,
    z: 1.9,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.56,
    screenColor: '#66f2ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 2.8,
    lightAlpha: 0.36,
  })
  // Thin cassette tape line connecting the north terminals across to Sleeper
  kit.addTapeRibbon({
    x0: 7.5,
    y0: yTop + 0.16,
    z0: 0.56,
    x1: 14.42,
    y1: yTop + 0.42,
    z1: 1.9,
    sag: 0.22,
    width: 0.044,
    segments: 12,
  })
  kit.addMaskingTape(1.5, yTop + 0.02, 0.92, 0.42, 0.08, 0.1)
}

/** Build The Library (`library`, 17×11): craft-paper book towers, amber CRT microfiche, reading lamps. */
function buildLibrary(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Book towers perched along north wall ledges (clear of plaques `^` at cols 3, 13 and `LIBRARY` decal at 8.5)
  addBookStack(kit, 1.7, yTop, 0.48, 0.15, ['#8c3c48', '#426c7c', '#cfa052', '#5c7c58', '#e8d8b6'])
  addBookStack(kit, 5.7, yTop, 0.48, -0.18, ['#4e6088', '#b86844', '#d8b264', '#7a526c'])
  addBookStack(kit, 11.3, yTop, 0.48, 0.24, ['#587c66', '#9e4c52', '#d2a656', '#4a6882', '#ebe0c4'])
  addBookStack(kit, 15.3, yTop, 0.48, -0.14, ['#7a5068', '#c4784a', '#527c78', '#dfc07c'])

  // Side wall book towers
  addBookStack(kit, 0.52, yTop, 2.5, 0.3, ['#944a4e', '#4c7484', '#d4aa5a'])
  addBookStack(kit, 16.48, yTop, 2.5, -0.3, ['#54745c', '#b4624c', '#d8b468'])

  // Warm amber archival microfiche CRT reader on west wall ledge & audiobook C-90 cassette on east ledge
  kit.addCrtMonitor({
    x: 0.52,
    z: 4.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.68,
    screenColor: '#ffcb66',
    bezelColor: '#3a2b20',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.4,
  })
  kit.addCassette({
    x: 16.48,
    z: 4.5,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.78,
    stance: 'angled',
    shellColor: '#f3e4c2',
    labelColor: '#d99a48',
    accentColor: '#4c788c',
    spinSpeed: 0.8,
    sideLabel: 'A',
  })

  // Tissue-paper reading lamps above the two velvet sofas & flanking the north reading frieze
  const lampCoords: ReadonlyArray<readonly [number, number]> = [
    [0.54, 7.5],
    [16.46, 7.5],
    [6.6, 0.52],
    [10.4, 0.52],
  ]
  for (const [lx, lz] of lampCoords) {
    kit.addTissueLamp({
      x: lx,
      z: lz,
      y: yTop,
      height: 0.68,
      radius: 0.21,
      color: '#ffdb92',
      pole: true,
      lightRadius: 3.6,
      lightAlpha: 0.44,
    })
  }
  kit.addTapeRibbon({
    x0: 1.7,
    y0: yTop + 0.52,
    z0: 0.48,
    x1: 5.7,
    y1: yTop + 0.46,
    z1: 0.48,
    sag: 0.14,
    width: 0.044,
    segments: 10,
  })
  kit.addTapeRibbon({
    x0: 11.3,
    y0: yTop + 0.52,
    z0: 0.48,
    x1: 15.3,
    y1: yTop + 0.46,
    z1: 0.48,
    sag: 0.14,
    width: 0.044,
    segments: 10,
  })
}

/** Build The VIP Hall (`vip`, 17×11): dim neon-CRT lounge monitors, mixtape deck, velvet tissue lamps. */
function buildVip(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Dual-reel VIP mixtape cassette on the NW wall ledge (keeping x=9.5..15.5 clear for VIP LOUNGE / BAR decals!)
  kit.addCassette({
    x: 4.5,
    z: 0.46,
    y: yTop,
    rotY: 0,
    scale: 1.2,
    stance: 'upright',
    shellColor: '#24173c',
    labelColor: '#ff64bc',
    accentColor: '#ffd45e',
    spinSpeed: 1.65,
    sideLabel: 'B',
  })

  // Neon-CRT lounge monitors on west & east wall ledges
  kit.addCrtMonitor({
    x: 0.5,
    z: 3.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.72,
    screenColor: '#ff66cc',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 0.5,
    z: 6.8,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.72,
    screenColor: '#62f2ff',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 16.5,
    z: 6.8,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.72,
    screenColor: '#ffd260',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })

  // Backlit tissue-paper lounge lanterns + origami disco crystals on wall corners
  kit.addTissueLamp({ x: 0.54, z: 1.4, y: yTop, height: 0.62, radius: 0.2, color: '#ff78c8', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 0.54, z: 8.9, y: yTop, height: 0.62, radius: 0.2, color: '#a878ff', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 16.46, z: 8.9, y: yTop, height: 0.62, radius: 0.2, color: '#ffd468', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addOrigamiMonument({ x: 16.48, z: 4.6, y: yTop, rotY: -0.4, scale: 0.65, kind: 'crystal', color: '#ff9ae0', accentColor: '#f7f0db', glowColor: '#ff64c8' })

  // Tape streamers linking NW cassette down the west lounge wall
  kit.addTapeRibbon({ x0: 0.54, y0: yTop + 0.62, z0: 1.4, x1: 4.1, y1: yTop + 0.72, z1: 0.5, sag: 0.18, width: 0.055 })
  kit.addTapeRibbon({ x0: 0.54, y0: yTop + 0.52, z0: 3.5, x1: 0.54, y1: yTop + 0.52, z1: 6.8, sag: 0.22, width: 0.05 })
  addBookStack(kit, 7.6, yTop, 0.5, 0.12, ['#ff74b8', '#68d4f4', '#f4d274'])
}

/** Build Keeper's Hut (`hut`, 12×9): origami prism shrine model, CRT diagnostic monitor, field-log tapes. */
function buildHut(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const tableY = ctx.groundY(1.5, 1.5)

  // Keeper's origami prism shrine model on the solid NW `nn` table (`cols 1..2, rows 1..2`)
  kit.addOrigamiMonument({
    x: 1.9,
    z: 1.75,
    y: tableY + 0.72,
    rotY: 0.35,
    scale: 0.72,
    kind: 'crystal',
    color: '#ffd86b',
    accentColor: '#f7f0db',
    glowColor: '#ffba48',
  })
  ctx.addLight({
    x: 1.9,
    y: 1.75,
    z: tableY + 1.15,
    r: 3.4,
    color: '#ffcf66',
    a: 0.44,
    pulseAmp: 0.16,
    pulseHz: 0.9,
  })
  // Flat cassette field-log tape resting beside the prism model on solid `nn` table
  kit.addCassette({
    x: 1.65,
    z: 2.55,
    y: tableY + 0.72,
    rotY: 0.45,
    scale: 0.46,
    stance: 'flat',
    shellColor: '#f3e4c2',
    labelColor: '#ff964c',
    accentColor: '#48c8d8',
    spinSpeed: 0.5,
    sideLabel: 'A',
  })

  // Glowing CRT diagnostic monitor on the solid east `nn` table (`cols 9..10, rows 3..4`)
  kit.addCrtMonitor({
    x: 9.85,
    z: 3.75,
    y: tableY + 0.72,
    rotY: -0.55,
    scale: 0.56,
    screenColor: '#5cffd8',
    bezelColor: '#222034',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.2,
    lightAlpha: 0.44,
  })
  // Angled cassette field-log tape beside the diagnostic monitor
  kit.addCassette({
    x: 10.25,
    z: 4.5,
    y: tableY + 0.72,
    rotY: -0.35,
    scale: 0.45,
    stance: 'angled',
    shellColor: '#251e38',
    labelColor: '#5cffd8',
    accentColor: '#ffd460',
    spinSpeed: 1.3,
    sideLabel: 'B',
  })

  // Archive field-log master cassette on the north wall rim + warm reading lamp on west wall rim
  kit.addCassette({
    x: 5.8,
    z: 0.46,
    y: yTop,
    rotY: 0,
    scale: 1.0,
    stance: 'upright',
    shellColor: '#f2e4c2',
    labelColor: '#ffc858',
    accentColor: '#56e8d8',
    spinSpeed: 0.9,
    sideLabel: 'A',
  })
  kit.addTissueLamp({
    x: 0.54,
    z: 4.5,
    y: yTop,
    height: 0.64,
    radius: 0.2,
    color: '#ffd98c',
    pole: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  kit.addTapeRibbon({
    x0: 5.8,
    y0: yTop + 0.62,
    z0: 0.52,
    x1: 9.85,
    y1: tableY + 1.38,
    z1: 3.75,
    sag: 0.28,
    width: 0.048,
    segments: 12,
  })
  addBookStack(kit, 11.48, yTop, 2.2, -0.25, ['#c87c4a', '#4c7c88', '#e0be6c'])
}

/** Build Night Market Shop (`shop`, 14×10): CRT stock monitors, boombox cassette, vellum lanterns. */
function buildShop(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const counterY = ctx.groundY(1.5, 3.5)

  // Overhead north wall rim boombox cassette flanked by glowing CRT price monitors
  kit.addCassette({
    x: 7.0,
    z: 0.46,
    y: yTop,
    rotY: 0,
    scale: 1.22,
    stance: 'upright',
    shellColor: '#22183a',
    labelColor: '#ff6ac4',
    accentColor: '#ffd45e',
    spinSpeed: 1.6,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 3.4,
    z: 0.48,
    y: yTop,
    rotY: 0.16,
    scale: 0.74,
    screenColor: '#5cf5ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  kit.addCrtMonitor({
    x: 10.6,
    z: 0.48,
    y: yTop,
    rotY: -0.16,
    scale: 0.74,
    screenColor: '#ff64c8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  kit.addTapeRibbon({ x0: 3.5, y0: yTop + 0.52, z0: 0.52, x1: 6.4, y1: yTop + 0.72, z1: 0.5, sag: 0.16, width: 0.055 })
  kit.addTapeRibbon({ x0: 7.6, y0: yTop + 0.72, z0: 0.5, x1: 10.5, y1: yTop + 0.52, z1: 0.52, sag: 0.16, width: 0.055 })

  // Warm vellum lanterns strung along west & east walls
  kit.addTissueLamp({ x: 0.52, z: 2.6, y: yTop, height: 0.64, radius: 0.2, color: '#ffca72', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 0.52, z: 6.2, y: yTop, height: 0.64, radius: 0.2, color: '#ff80c4', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 13.48, z: 2.6, y: yTop, height: 0.64, radius: 0.2, color: '#ff80c4', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 13.48, z: 6.2, y: yTop, height: 0.64, radius: 0.2, color: '#ffca72', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTapeRibbon({ x0: 0.52, y0: yTop + 0.66, z0: 2.6, x1: 0.52, y1: yTop + 0.66, z1: 6.2, sag: 0.22, width: 0.048 })
  kit.addTapeRibbon({ x0: 13.48, y0: yTop + 0.66, z0: 2.6, x1: 13.48, y1: yTop + 0.66, z1: 6.2, sag: 0.22, width: 0.048 })

  // Folded-paper price cards pinned to outer counter ends (cols 1 & 12, well clear of shop items at 3, 6, 9)
  kit.addFoldedCard(1.45, counterY + 0.72, 3.42, 0.48, 0.34, 0.05, 0.22, '#f4e6c6', true)
  kit.addBrassBrad(1.45, counterY + 1.0, 3.45, 0.03)
  kit.addFoldedCard(12.45, counterY + 0.72, 3.42, 0.48, 0.34, 0.05, -0.22, '#f4e6c6', true)
  kit.addBrassBrad(12.45, counterY + 1.0, 3.45, 0.03)
}

/** Build Lakeside Cave (`cave`, 14×10, dark): bioluminescent origami crystals & sunken sonar CRT. */
function buildCave(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Bioluminescent origami crystal clusters on solid `#` rock ledges
  const crystals: ReadonlyArray<readonly [number, number, number, string, string]> = [
    [0.95, 1.35, 0.92, '#7ceeff', '#52e8ff'],
    [13.05, 1.35, 0.92, '#c89eff', '#a470ff'],
    [0.52, 5.5, 0.82, '#7ceeff', '#52e8ff'],
    [13.48, 5.5, 0.82, '#c89eff', '#a470ff'],
  ]
  for (let i = 0; i < crystals.length; i++) {
    const [cx, cz, sc, col, glow] = crystals[i]!
    kit.addOrigamiMonument({
      x: cx,
      z: cz,
      y: yTop,
      rotY: i * 0.6,
      scale: sc,
      kind: 'crystal',
      color: col,
      accentColor: '#f7f0db',
      glowColor: glow,
    })
  }

  // Forgotten sonar CRT & cassette beacon perched on the central north rock spur (`cols 6..7, row 0..1`)
  kit.addCrtMonitor({
    x: 6.5,
    z: 0.65,
    y: yTop,
    rotY: 0,
    scale: 0.76,
    screenColor: '#56ffd2',
    bezelColor: '#1a2434',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.0,
    lightAlpha: 0.46,
  })
  kit.addCassette({
    x: 7.45,
    z: 0.95,
    y: yTop,
    rotY: -0.35,
    scale: 0.62,
    stance: 'angled',
    shellColor: '#1f263c',
    labelColor: '#56ffd2',
    accentColor: '#a470ff',
    spinSpeed: 0.85,
    sideLabel: 'B',
  })

  // Magnetic tape ribbons stretching cleanly overhead from the rock spur to the twin solid `I` pillars (`cols 6..7, row 4`)
  kit.addTapeRibbon({ x0: 6.5, y0: yTop + 0.48, z0: 0.75, x1: 6.5, y1: 1.25, z1: 4.5, sag: 0.25, width: 0.048 })
  kit.addTapeRibbon({ x0: 7.45, y0: yTop + 0.42, z0: 0.95, x1: 7.5, y1: 1.25, z1: 4.5, sag: 0.25, width: 0.048 })
}

/** Build The Neon Shrine (`shrine`, 48×48, 3×4 rooms of 16×12): origami altar spires, CRT beacons, tape conduits. */
function buildShrine(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = DUNGEON_WALL_Y

  // === Room (1,0) BOSS — THE STATIC KING (`cols 16..31, rows 0..11`) ===
  // Twin Grand Origami Altar Spires flanking the north sanctuary wall
  kit.addOrigamiMonument({
    x: 18.5,
    z: 0.5,
    y: yTop,
    rotY: 0.15,
    scale: 1.45,
    kind: 'spire',
    color: '#34225e',
    accentColor: '#f7f0db',
    glowColor: '#ff66d8',
  })
  kit.addOrigamiMonument({
    x: 29.5,
    z: 0.5,
    y: yTop,
    rotY: -0.15,
    scale: 1.45,
    kind: 'spire',
    color: '#34225e',
    accentColor: '#f7f0db',
    glowColor: '#5cf4ff',
  })

  // Triple CRT Static-King Broadcast Crown along the north wall rim
  kit.addCrtMonitor({
    x: 21.5,
    z: 0.52,
    y: yTop,
    rotY: 0.18,
    scale: 0.82,
    screenColor: '#5cf4ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.48,
  })
  kit.addCrtMonitor({
    x: 24.0,
    z: 0.48,
    y: yTop,
    rotY: 0,
    scale: 1.05,
    screenColor: '#ffd45c',
    bezelColor: '#1b1430',
    antenna: true,
    paperFrame: true,
    lightRadius: 5.0,
    lightAlpha: 0.54,
  })
  kit.addCrtMonitor({
    x: 26.5,
    z: 0.52,
    y: yTop,
    rotY: -0.18,
    scale: 0.82,
    screenColor: '#ff5ce0',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.48,
  })

  // Flanking upright Master C-90 Tape Reels on west & east boss wall rims
  kit.addCassette({
    x: 16.5,
    z: 4.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 1.25,
    stance: 'upright',
    shellColor: '#1e1634',
    labelColor: '#5cf4ff',
    accentColor: '#ffd45c',
    spinSpeed: 2.2,
    sideLabel: 'A',
  })
  kit.addCassette({
    x: 31.5,
    z: 4.5,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 1.25,
    stance: 'upright',
    shellColor: '#1e1634',
    labelColor: '#ff5ce0',
    accentColor: '#ffd45c',
    spinSpeed: 2.2,
    sideLabel: 'B',
  })

  // Magnetic tape conduits leading along the boss walls toward the north crown & prism pedestal
  kit.addTapeRibbon({ x0: 16.55, y0: yTop + 0.72, z0: 4.5, x1: 18.5, y1: yTop + 1.15, z1: 0.55, sag: 0.24, width: 0.07 })
  kit.addTapeRibbon({ x0: 31.45, y0: yTop + 0.72, z0: 4.5, x1: 29.5, y1: yTop + 1.15, z1: 0.55, sag: 0.24, width: 0.07 })
  kit.addTapeRibbon({ x0: 16.55, y0: yTop + 0.65, z0: 4.5, x1: 16.55, y1: yTop + 0.35, z1: 8.8, sag: 0.2, width: 0.06 })
  kit.addTapeRibbon({ x0: 31.45, y0: yTop + 0.65, z0: 4.5, x1: 31.45, y1: yTop + 0.35, z1: 8.8, sag: 0.2, width: 0.06 })
  addSideMixTapeConduit(ctx, 18.6, yTop + 0.95, 0.56, 29.4, yTop + 0.95, 0.56, {
    sag: 0.18,
    width: 0.06,
    segments: 16,
    sideAColor: '#ffba52',
    sideBColor: '#5cf4ff',
  })

  // === Room (1,1) ANTE (`cols 16..31, rows 12..23`) ===
  // Flanking CRT prism beacons framing the Big-Key Boss Door (`KK` at cols 23..24, row 12)
  kit.addCrtMonitor({
    x: 20.5,
    z: 12.48,
    y: yTop,
    rotY: 0.16,
    scale: 0.76,
    screenColor: '#ff64d0',
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 27.5,
    z: 12.48,
    y: yTop,
    rotY: -0.16,
    scale: 0.76,
    screenColor: '#5cf4ff',
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addTapeRibbon({ x0: 20.6, y0: yTop + 0.54, z0: 12.5, x1: 27.4, y1: yTop + 0.54, z1: 12.5, sag: 0.2, width: 0.065 })
  // Glowing origami crystals rising out of the non-walkable moat water (`rows 15..17`)
  if (isWaterTile(ctx, 19, 16)) {
    kit.addOrigamiMonument({ x: 19.5, z: 16.5, y: WATER_BOAT_Y, rotY: 0.3, scale: 0.9, kind: 'crystal', color: '#7ceeff', accentColor: '#f7f0db', glowColor: '#58f4ff' })
  }
  if (isWaterTile(ctx, 28, 16)) {
    kit.addOrigamiMonument({ x: 28.5, z: 16.5, y: WATER_BOAT_Y, rotY: -0.3, scale: 0.9, kind: 'crystal', color: '#ff96e0', accentColor: '#f7f0db', glowColor: '#ff64d0' })
  }

  // === Room (1,2) HUB (`cols 16..31, rows 24..35`) ===
  // Central Origami Prism Beacon perched atop the solid central `II` plinth (`cols 23..24, rows 28..29`)
  kit.addOrigamiMonument({
    x: 24.0,
    z: 29.0,
    y: 1.12,
    rotY: 0.25,
    scale: 0.92,
    kind: 'beacon',
    color: '#5cf4ff',
    accentColor: '#f7f0db',
    glowColor: '#ffd45c',
  })
  // Four magnetic tape conduits radiating from the hub beacon to the internal `#` spurs
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 22.5, y1: yTop + 0.55, z1: 25.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 25.5, y1: yTop + 0.55, z1: 25.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 22.5, y1: yTop + 0.45, z1: 33.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 25.5, y1: yTop + 0.45, z1: 33.5, sag: 0.18, width: 0.05 })
  kit.addCrtMonitor({ x: 22.5, z: 25.5, y: yTop, rotY: 0.2, scale: 0.58, screenColor: '#5cf4ff', paperFrame: true, lightRadius: 2.8, lightAlpha: 0.38 })
  kit.addCrtMonitor({ x: 25.5, z: 25.5, y: yTop, rotY: -0.2, scale: 0.58, screenColor: '#ff64d0', paperFrame: true, lightRadius: 2.8, lightAlpha: 0.38 })

  // === Room (1,3) ENTRY (`cols 16..31, rows 36..47`) ===
  // Flanking origami altar spires on north wall corners & mini CRT prism beacons on the 4 `I` pillars
  kit.addOrigamiMonument({ x: 17.5, z: 36.5, y: yTop, rotY: 0.2, scale: 1.15, kind: 'spire', color: '#423070', accentColor: '#f7f0db', glowColor: '#5cf4ff' })
  kit.addOrigamiMonument({ x: 30.5, z: 36.5, y: yTop, rotY: -0.2, scale: 1.15, kind: 'spire', color: '#423070', accentColor: '#f7f0db', glowColor: '#ff64d0' })
  const entryPillars: ReadonlyArray<readonly [number, number, string]> = [
    [21.5, 40.5, '#5cf4ff'],
    [26.5, 40.5, '#ff64d0'],
    [21.5, 43.5, '#ffd45c'],
    [26.5, 43.5, '#5cf4ff'],
  ]
  for (const [px, pz, col] of entryPillars) {
    kit.addOrigamiMonument({ x: px, z: pz, y: 1.08, rotY: 0.4, scale: 0.48, kind: 'beacon', color: col, accentColor: '#f7f0db', glowColor: col })
  }
  kit.addTapeRibbon({ x0: 17.5, y0: yTop + 0.92, z0: 36.5, x1: 21.5, y1: 1.48, z1: 40.5, sag: 0.22, width: 0.05 })
  kit.addTapeRibbon({ x0: 30.5, y0: yTop + 0.92, z0: 36.5, x1: 26.5, y1: 1.48, z1: 40.5, sag: 0.22, width: 0.05 })

  // === Side Shrine Rooms (wall-rim landmarks, zero floor obstruction) ===
  // (0,1) Miniboss room (`cols 0..15, rows 12..23`)
  kit.addOrigamiMonument({ x: 3.5, z: 12.5, y: yTop, rotY: 0.2, scale: 1.05, kind: 'spire', color: '#4b3878', accentColor: '#f7f0db', glowColor: '#ff70b8' })
  kit.addOrigamiMonument({ x: 12.5, z: 12.5, y: yTop, rotY: -0.2, scale: 1.05, kind: 'spire', color: '#4b3878', accentColor: '#f7f0db', glowColor: '#ff70b8' })
  kit.addCrtMonitor({ x: 8.0, z: 12.5, y: yTop, rotY: 0, scale: 0.78, screenColor: '#ff6098', antenna: true, paperFrame: true, lightRadius: 3.4, lightAlpha: 0.42 })

  // (0,2) Crystal room (`cols 0..15, rows 24..35`)
  kit.addOrigamiMonument({ x: 4.5, z: 24.5, y: yTop, rotY: 0.3, scale: 1.05, kind: 'crystal', color: '#78f2ff', accentColor: '#f7f0db', glowColor: '#5cf4ff' })
  kit.addCrtMonitor({ x: 11.5, z: 24.5, y: yTop, rotY: -0.2, scale: 0.72, screenColor: '#5cf4ff', paperFrame: true, lightRadius: 3.4, lightAlpha: 0.42 })
  kit.addTapeRibbon({ x0: 4.5, y0: yTop + 0.82, z0: 24.5, x1: 11.4, y1: yTop + 0.52, z1: 24.5, sag: 0.18, width: 0.055 })

  // (0,3) Secret room (`cols 0..15, rows 36..47`)
  kit.addCassette({ x: 7.5, z: 36.5, y: yTop, rotY: 0, scale: 1.05, stance: 'upright', shellColor: '#f4e4bc', labelColor: '#ffd45c', accentColor: '#ff78b8', spinSpeed: 1.1, sideLabel: 'A' })
  kit.addTissueLamp({ x: 3.5, z: 36.5, y: yTop, height: 0.65, radius: 0.2, color: '#ffda88', pole: true, lightRadius: 3.2, lightAlpha: 0.4 })

  // (2,1) Dark room (`cols 32..47, rows 12..23`) — subtle dim crystal glints
  kit.addOrigamiMonument({ x: 35.5, z: 12.5, y: yTop, rotY: 0.2, scale: 0.85, kind: 'crystal', color: '#6488cc', accentColor: '#d0d8f0', glowColor: '#5898ff' })
  kit.addOrigamiMonument({ x: 44.5, z: 12.5, y: yTop, rotY: -0.2, scale: 0.85, kind: 'crystal', color: '#8864cc', accentColor: '#d0d8f0', glowColor: '#a468ff' })

  // (2,2) Block puzzle room (`cols 32..47, rows 24..35`)
  kit.addCrtMonitor({ x: 39.5, z: 24.5, y: yTop, rotY: 0, scale: 0.72, screenColor: '#66ffd2', paperFrame: true, lightRadius: 3.2, lightAlpha: 0.38 })
  kit.addFoldedCard(35.5, yTop, 24.55, 0.76, 0.48, 0.07, 0.12, '#e4d2aa', true)
  kit.addBrassBrad(35.5, yTop + 0.42, 24.6, 0.036)

  // (2,3) Spikes + bats room (`cols 32..47, rows 36..47`)
  kit.addCrtMonitor({ x: 39.5, z: 36.5, y: yTop, rotY: 0, scale: 0.7, screenColor: '#ffaa52', paperFrame: true, lightRadius: 3.0, lightAlpha: 0.38 })
  kit.addOrigamiMonument({ x: 47.5, z: 40.5, y: yTop, rotY: -0.4, scale: 0.9, kind: 'spire', color: '#4c3468', accentColor: '#f7f0db', glowColor: '#ffaa52' })
  kit.addOrigamiMonument({ x: 47.5, z: 43.5, y: yTop, rotY: -0.4, scale: 0.9, kind: 'spire', color: '#4c3468', accentColor: '#f7f0db', glowColor: '#ffaa52' })
}

/** Build The Turn Room (`turnroom`, 32×12): Side-A Paper Cassette vs Side-B CRT Tower + reactive ribbons! */
function buildTurnRoom(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = DUNGEON_WALL_Y

  // === Room 1 (0,0) THE TURN ROOM (`cols 0..15, rows 0..11`) ===
  // WEST FLANK (`col 0`): Side-A Craft-Paper Cassette Monument (`sideLabel: 'A'`)
  kit.addCassette({
    x: 0.52,
    z: 6.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 1.55,
    stance: 'upright',
    shellColor: '#f4e6c6',
    labelColor: '#ff8a58',
    accentColor: '#4cc4d4',
    spinSpeed: 1.25,
    sideLabel: 'A',
  })
  // Square Side-A craft-paper plaques with masking tape & brass brads + warm paper lamps
  kit.addFoldedCard(0.54, yTop, 3.6, 0.82, 0.62, 0.08, Math.PI * 0.5, '#f2e2be', true)
  kit.addBrassBrad(0.6, yTop + 0.52, 3.3, 0.038)
  kit.addBrassBrad(0.6, yTop + 0.52, 3.9, 0.038)
  kit.addTissueLamp({
    x: 0.54,
    z: 2.2,
    y: yTop,
    height: 0.7,
    radius: 0.22,
    color: '#ffdb8e',
    pole: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addTissueLamp({
    x: 0.54,
    z: 9.4,
    y: yTop,
    height: 0.7,
    radius: 0.22,
    color: '#ffdb8e',
    pole: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })

  // EAST / NE SOLID PLATFORM (`cols 13..15, row 4`): Side-B Glowing CRT Monitor Tower (`sideLabel: 'B'`)
  // Base pedestal + stacked twin CRT monitors + Side-B dark cassette
  kit.addBox(13.7, yTop, 3.95, 14.8, yTop + 0.28, 4.95, '#241a3e', 'crtBezel')
  kit.addCrtMonitor({
    x: 14.25,
    z: 4.45,
    y: yTop + 0.28,
    rotY: -Math.PI * 0.5,
    scale: 0.96,
    screenColor: '#5cf4ff',
    bezelColor: '#1a1530',
    paperFrame: true,
    lightRadius: 4.5,
    lightAlpha: 0.48,
  })
  kit.addCrtMonitor({
    x: 14.25,
    z: 4.45,
    y: yTop + 1.06,
    rotY: -Math.PI * 0.5 + 0.14,
    scale: 0.72,
    screenColor: '#ff5ce8',
    bezelColor: '#1a1530',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.0,
    lightAlpha: 0.46,
  })
  kit.addCassette({
    x: 14.2,
    z: 1.45,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 1.05,
    stance: 'upright',
    shellColor: '#1e1634',
    labelColor: '#ff5ce8',
    accentColor: '#5cf4ff',
    spinSpeed: 1.9,
    sideLabel: 'B',
  })
  // Companion Side-B CRT on SE wall (`col 15, row 9`)
  kit.addCrtMonitor({
    x: 15.45,
    z: 9.2,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.74,
    screenColor: '#5cf4ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  // Side-B boosting glow on the CRT Tower so flipping Side A <-> Side B dramatically shifts the room
  ctx.addLight({
    x: 14.25,
    y: 4.45,
    z: yTop + 1.15,
    r: 5.2,
    color: '#5cf4ff',
    a: 0.36,
    pulseAmp: 0.18,
    pulseHz: 1.1,
    sideBBoost: 2.0,
  })

  // North wall crown (`row 0`): Side-A cassette (left) facing Side-B CRT (right)
  kit.addCassette({
    x: 3.5,
    z: 0.48,
    y: yTop,
    rotY: 0.15,
    scale: 1.05,
    stance: 'upright',
    shellColor: '#f4e6c6',
    labelColor: '#ff9658',
    accentColor: '#58d8e6',
    spinSpeed: 1.1,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 11.5,
    z: 0.48,
    y: yTop,
    rotY: -0.15,
    scale: 0.86,
    screenColor: '#ff5ce8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.8,
    lightAlpha: 0.44,
  })

  // Ferric-oxide magnetic tape ribbons + Side-B pulsing conduits linking Side A <-> Side B!
  kit.addTapeRibbon({ x0: 3.6, y0: yTop + 0.68, z0: 0.52, x1: 11.4, y1: yTop + 0.58, z1: 0.52, sag: 0.24, width: 0.068, segments: 16 })
  addSideMixTapeConduit(ctx, 3.6, yTop + 0.66, 0.55, 11.4, yTop + 0.56, 0.55, {
    sag: 0.27,
    width: 0.055,
    segments: 16,
    sideAColor: '#c48648',
    sideBColor: '#5cf4ff',
    phase: 0.2,
  })
  // High overhead span across Room 1 connecting West Side-A Monument to East Side-B CRT Tower (y >= 1.9!)
  kit.addTapeRibbon({ x0: 0.62, y0: yTop + 1.05, z0: 6.5, x1: 14.1, y1: yTop + 1.48, z1: 4.45, sag: 0.34, width: 0.065, segments: 18 })
  addSideMixTapeConduit(ctx, 0.62, yTop + 1.02, 6.5, 14.1, yTop + 1.45, 4.45, {
    sag: 0.38,
    width: 0.052,
    segments: 18,
    sideAColor: '#b8723a',
    sideBColor: '#ff5ce8',
    phase: 1.5,
  })
  // Wall rim conduit from West Side-A Monument north to NW corner
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.92, z0: 6.5, x1: 0.56, y1: yTop + 0.72, z1: 2.2, sag: 0.2, width: 0.052 })
  kit.addTapeRibbon({ x0: 14.2, y0: yTop + 0.72, z0: 1.5, x1: 14.2, y1: yTop + 1.32, z1: 4.45, sag: 0.16, width: 0.052 })

  // === Room 2 (1,0) THE LIGHT TURN (`cols 16..31, rows 0..11`) ===
  // North wall triad directly above west receiver `u` (18), optical prism `π` (23), east receiver `v` (28)
  kit.addCassette({
    x: 18.5,
    z: 0.48,
    y: yTop,
    rotY: 0.12,
    scale: 1.0,
    stance: 'upright',
    shellColor: '#f4e6c6',
    labelColor: '#58e4ff',
    accentColor: '#ff9658',
    spinSpeed: 1.2,
    sideLabel: 'A',
  })
  kit.addOrigamiMonument({
    x: 23.5,
    z: 0.48,
    y: yTop,
    rotY: 0,
    scale: 1.15,
    kind: 'crystal',
    color: '#d8f4ff',
    accentColor: '#f7f0db',
    glowColor: '#ffd45c',
  })
  kit.addCrtMonitor({
    x: 28.5,
    z: 0.48,
    y: yTop,
    rotY: -0.12,
    scale: 0.84,
    screenColor: '#ff5ce8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.8,
    lightAlpha: 0.46,
  })
  // Reactive magnetic tape ribbons along Room 2's north wall linking Side A -> Prism -> Side B
  kit.addTapeRibbon({ x0: 18.6, y0: yTop + 0.64, z0: 0.52, x1: 23.4, y1: yTop + 0.92, z1: 0.52, sag: 0.18, width: 0.058 })
  kit.addTapeRibbon({ x0: 23.6, y0: yTop + 0.92, z0: 0.52, x1: 28.4, y1: yTop + 0.58, z1: 0.52, sag: 0.18, width: 0.058 })
  addSideMixTapeConduit(ctx, 18.6, yTop + 0.62, 0.56, 28.4, yTop + 0.56, 0.56, {
    sag: 0.16,
    width: 0.048,
    segments: 16,
    sideAColor: '#e8b458',
    sideBColor: '#5cf4ff',
    phase: 2.8,
  })

  // Vault roof beacon (`cols 28..31, rows 4..8` — solid `#` walls around the 50-bit vault)
  kit.addCrtMonitor({
    x: 31.48,
    z: 6.5,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.78,
    screenColor: '#ffd45c',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addOrigamiMonument({
    x: 29.5,
    z: 4.48,
    y: yTop,
    rotY: 0.3,
    scale: 0.78,
    kind: 'pyramid',
    color: '#4a3672',
    accentColor: '#f7f0db',
    glowColor: '#ffd45c',
  })
}

export const townCoastZone: ZonePropModule = {
  id: 'town-coast',

  matches(mapId: string, _def: MapDef): boolean {
    return ASSIGNED_MAPS.has(mapId)
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    switch (ctx.mapId) {
      case 'overworld':
        buildOverworld(ctx, kit)
        break
      case 'arcade':
        buildArcade(ctx, kit)
        break
      case 'radio':
        buildRadio(ctx, kit)
        break
      case 'home':
        buildHome(ctx, kit)
        break
      case 'library':
        buildLibrary(ctx, kit)
        break
      case 'vip':
        buildVip(ctx, kit)
        break
      case 'hut':
        buildHut(ctx, kit)
        break
      case 'shop':
        buildShop(ctx, kit)
        break
      case 'cave':
        buildCave(ctx, kit)
        break
      case 'shrine':
        buildShrine(ctx, kit)
        break
      case 'turnroom':
        buildTurnRoom(ctx, kit)
        break
    }
  },
}
