/**
 * Ergonomic 3D Paper × Neon-CRT × Analog Cassette set-piece builder (`ZoneKit`)
 * and frustum-culled 16×16 chunk rig (`createZonePropRig`).
 *
 * Phase 3 performance architecture:
 * - Persistent cross-map `ZoneSharedPool` (reused across map warps -> 0 shader recompiles).
 * - Opaque vertex-colored props (`paper`, `kraft`, `crtBezel`, `brass`) merge into ONE
 *   16×16 frustum-culled chunk bucket per chunk (4× fewer draw calls).
 * - Thin accent meshes (`tape`, `tapeOxide`, per-hue `crtScreen`, per-hue `tissue`) merge
 *   into 1 single mesh per material across the map (eliminating per-chunk tiny draw calls).
 * - All spinning cassette hub reels batch into ONE `THREE.InstancedMesh` per map with
 *   precomputed base transforms and zero per-frame heap allocations.
 */
import * as THREE from 'three'
import type { GameState, MapDef, World } from '../../../types'
import { mapInfo } from '../../../engine/index'
import type { Light } from '../../tiles'
import type { PaperMapAtlas } from '../atlas8bit'
import {
  createCassetteTapeMaterial,
  createCrtScreenMaterial,
  createPaperPropMaterial,
} from '../paperShader'
import type {
  ZoneAnimator,
  ZoneBoxMaterial,
  ZoneBuildContext,
  ZoneKit,
  ZoneLightDef,
  ZoneMaterials,
  ZonePropModule,
  ZonePropRig,
  ZoneSharedPool,
} from './types'

export type {
  CassetteOpts,
  CrtMonitorOpts,
  OrigamiMonumentOpts,
  TapeRibbonOpts,
  TissueLampOpts,
  ZoneAnimator,
  ZoneBoxMaterial,
  ZoneBuildContext,
  ZoneKit,
  ZoneLightDef,
  ZoneMaterials,
  ZonePropModule,
  ZonePropRig,
  ZoneSharedPool,
  ZoneUpdateState,
} from './types'

const CHUNK_SIZE = 16
const COL_PAPER_CORE = new THREE.Color('#f7f0db')
const COL_PAPER_CORE_SHADE = new THREE.Color('#e2d6be')
const COL_TAPE = new THREE.Color('#e9d8ac')
const COL_TAPE_EDGE = new THREE.Color('#dcc896')
const COL_BRASS_TOP = new THREE.Color('#e6ba52')
const COL_BRASS_RIM = new THREE.Color('#b8892c')
const COL_WOOD_POLE = new THREE.Color('#5c3d2e')
const COL_METAL_DARK = new THREE.Color('#3b3a4a')
const COL_CRT_LED = new THREE.Color('#ff4a68')
const COL_TAPE_DARK = new THREE.Color('#24161a')

const tmpColA = new THREE.Color()
const tmpColB = new THREE.Color()
const tmpColC = new THREE.Color()
const tmpReelRot = new THREE.Matrix4()
const tmpReelMat = new THREE.Matrix4()
const tmpReelPos = new THREE.Vector3()
const tmpReelQuat = new THREE.Quaternion()
const tmpReelScale = new THREE.Vector3()
const tmpReelEuler = new THREE.Euler(0, 0, 0, 'YXZ')
const tmpReelOffset = new THREE.Matrix4()

function hash01(x: number, y: number, salt = 0): number {
  let h = (Math.floor(x * 13) * 374761393 + Math.floor(y * 17) * 668265263 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function shadeColor(hex: string, mul: number, target: THREE.Color): THREE.Color {
  target.set(hex)
  target.multiplyScalar(mul)
  return target
}

function isWarmColor(hex: string): boolean {
  tmpColA.set(hex)
  return tmpColA.r > 0.65 && tmpColA.r > tmpColA.b * 1.45
}

/** Transform a local point `(lx, ly, lz)` by `tiltX` (around X) then `rotY` (around Y) + translate `(cx, cy, cz)`. */
function xformPt(
  lx: number,
  ly: number,
  lz: number,
  cx: number,
  cy: number,
  cz: number,
  sinY: number,
  cosY: number,
  sinX: number,
  cosX: number,
): [number, number, number] {
  const ty = ly * cosX - lz * sinX
  const tz = ly * sinX + lz * cosX
  const rx = lx * cosY + tz * sinY
  const rz = -lx * sinY + tz * cosY
  return [cx + rx, cy + ty, cz + rz]
}

function xformNorm(
  nx: number,
  ny: number,
  nz: number,
  sinY: number,
  cosY: number,
  sinX: number,
  cosX: number,
): [number, number, number] {
  const ty = ny * cosX - nz * sinX
  const tz = ny * sinX + nz * cosX
  const rx = nx * cosY + tz * sinY
  const rz = -nx * sinY + tz * cosY
  const len = Math.hypot(rx, ty, rz) || 1
  return [rx / len, ty / len, rz / len]
}

/** Lightweight indexed vertex-colored `BufferGeometry` builder for merged zone props. */
class ZoneMeshBuilder {
  readonly pos: number[] = []
  readonly norm: number[] = []
  readonly uv: number[] = []
  readonly col: number[] = []
  readonly idx: number[] = []
  private readonly withColors: boolean

  constructor(withColors = true) {
    this.withColors = withColors
  }

  get empty(): boolean {
    return this.idx.length === 0
  }

  addVertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    c?: THREE.Color,
  ): number {
    const i = this.pos.length / 3
    this.pos.push(x, y, z)
    this.norm.push(nx, ny, nz)
    this.uv.push(u, v)
    if (this.withColors) {
      if (c) this.col.push(c.r, c.g, c.b)
      else this.col.push(1, 1, 1)
    }
    return i
  }

  quad(
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    p3: readonly [number, number, number],
    n: readonly [number, number, number],
    uv0: readonly [number, number],
    uv1: readonly [number, number],
    uv2: readonly [number, number],
    uv3: readonly [number, number],
    c?: THREE.Color,
  ): void {
    const a = this.addVertex(p0[0], p0[1], p0[2], n[0], n[1], n[2], uv0[0], uv0[1], c)
    const b = this.addVertex(p1[0], p1[1], p1[2], n[0], n[1], n[2], uv1[0], uv1[1], c)
    const d = this.addVertex(p2[0], p2[1], p2[2], n[0], n[1], n[2], uv2[0], uv2[1], c)
    const e = this.addVertex(p3[0], p3[1], p3[2], n[0], n[1], n[2], uv3[0], uv3[1], c)
    this.idx.push(a, b, d, a, d, e)
  }

  tri(
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    n: readonly [number, number, number],
    uv0: readonly [number, number],
    uv1: readonly [number, number],
    uv2: readonly [number, number],
    c?: THREE.Color,
  ): void {
    const a = this.addVertex(p0[0], p0[1], p0[2], n[0], n[1], n[2], uv0[0], uv0[1], c)
    const b = this.addVertex(p1[0], p1[1], p1[2], n[0], n[1], n[2], uv1[0], uv1[1], c)
    const d = this.addVertex(p2[0], p2[1], p2[2], n[0], n[1], n[2], uv2[0], uv2[1], c)
    this.idx.push(a, b, d)
  }

  /** Push a CCW triangle with automatic outward face normal. */
  triAuto(
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    c?: THREE.Color,
  ): void {
    const ax = p1[0] - p0[0]
    const ay = p1[1] - p0[1]
    const az = p1[2] - p0[2]
    const bx = p2[0] - p0[0]
    const by = p2[1] - p0[1]
    const bz = p2[2] - p0[2]
    const nx = ay * bz - az * by
    const ny = az * bx - ax * bz
    const nz = ax * by - ay * bx
    const len = Math.hypot(nx, ny, nz) || 1
    this.tri(p0, p1, p2, [nx / len, ny / len, nz / len], [0, 1], [0, 0], [1, 0], c)
  }

  /** Axis-aligned solid box with subtle side shading. */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    topCol: THREE.Color,
    frontCol: THREE.Color = topCol,
    sideCol: THREE.Color = frontCol,
  ): void {
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], [0, 1], [0, 0], [1, 0], [1, 1], topCol)
    this.quad([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, 0, 1], [0, 1], [0, 0], [1, 0], [1, 1], frontCol)
    this.quad([x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [0, 0, -1], [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
    this.quad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
    this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
  }

  /** Local box `(lx0..lx1, ly0..ly1, lz0..lz1)` transformed by `tiltX`, `rotY`, and `(cx, cy, cz)`. */
  localBox(
    lx0: number,
    ly0: number,
    lz0: number,
    lx1: number,
    ly1: number,
    lz1: number,
    cx: number,
    cy: number,
    cz: number,
    sinY: number,
    cosY: number,
    sinX: number,
    cosX: number,
    topCol: THREE.Color,
    frontCol: THREE.Color = topCol,
    sideCol: THREE.Color = frontCol,
  ): void {
    const p = (x: number, y: number, z: number) => xformPt(x, y, z, cx, cy, cz, sinY, cosY, sinX, cosX)
    const n = (x: number, y: number, z: number) => xformNorm(x, y, z, sinY, cosY, sinX, cosX)

    const p010 = p(lx0, ly1, lz0)
    const p011 = p(lx0, ly1, lz1)
    const p111 = p(lx1, ly1, lz1)
    const p110 = p(lx1, ly1, lz0)
    const p000 = p(lx0, ly0, lz0)
    const p001 = p(lx0, ly0, lz1)
    const p101 = p(lx1, ly0, lz1)
    const p100 = p(lx1, ly0, lz0)

    this.quad(p010, p011, p111, p110, n(0, 1, 0), [0, 1], [0, 0], [1, 0], [1, 1], topCol)
    this.quad(p011, p001, p101, p111, n(0, 0, 1), [0, 1], [0, 0], [1, 0], [1, 1], frontCol)
    this.quad(p110, p100, p000, p010, n(0, 0, -1), [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
    this.quad(p111, p101, p100, p110, n(1, 0, 0), [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
    this.quad(p010, p000, p001, p011, n(-1, 0, 0), [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
  }

  /** Faceted vertical prism / frustum (used for brads, poles, lantern shades, spires). */
  frustum(
    cx: number,
    yBot: number,
    yTop: number,
    cz: number,
    rBot: number,
    rTop: number,
    sides: number,
    rotY: number,
    bodyCol: THREE.Color,
    capCol: THREE.Color = bodyCol,
    capTop = true,
    capBot = false,
  ): void {
    const step = (Math.PI * 2) / sides
    for (let i = 0; i < sides; i++) {
      const a0 = rotY + i * step
      const a1 = rotY + (i + 1) * step
      const c0 = Math.cos(a0)
      const s0 = Math.sin(a0)
      const c1 = Math.cos(a1)
      const s1 = Math.sin(a1)

      const b0: [number, number, number] = [cx + c0 * rBot, yBot, cz + s0 * rBot]
      const b1: [number, number, number] = [cx + c1 * rBot, yBot, cz + s1 * rBot]
      const t0: [number, number, number] = [cx + c0 * rTop, yTop, cz + s0 * rTop]
      const t1: [number, number, number] = [cx + c1 * rTop, yTop, cz + s1 * rTop]

      const midA = (a0 + a1) * 0.5
      const slopeY = (rBot - rTop) / Math.max(0.001, yTop - yBot)
      const nLen = Math.hypot(1, slopeY) || 1
      const n: [number, number, number] = [Math.cos(midA) / nLen, slopeY / nLen, Math.sin(midA) / nLen]

      // Alternate slight crease shading per facet so pleated origami catches the light.
      const facetMul = i % 2 === 0 ? 1.0 : 0.91
      tmpColC.copy(bodyCol).multiplyScalar(facetMul)

      if (rTop < 1e-4) {
        this.tri([cx, yTop, cz], b1, b0, n, [0.5, 1], [1, 0], [0, 0], tmpColC)
      } else {
        this.quad(t1, b1, b0, t0, n, [1, 1], [1, 0], [0, 0], [0, 1], tmpColC)
      }

      if (capTop && rTop > 1e-4) {
        this.tri([cx, yTop, cz], t1, t0, [0, 1, 0], [0.5, 0.5], [1, 0], [0, 0], capCol)
      }
      if (capBot && rBot > 1e-4) {
        this.tri([cx, yBot, cz], b0, b1, [0, -1, 0], [0.5, 0.5], [0, 0], [1, 0], capCol)
      }
    }
  }

  build(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3))
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    if (this.withColors) {
      geom.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    }
    geom.setIndex(this.idx)
    geom.computeBoundingBox()
    geom.computeBoundingSphere()
    return geom
  }

  mountSingle(
    parent: THREE.Group,
    mat: THREE.Material,
    name: string,
    castShadow: boolean,
    receiveShadow: boolean,
    disposables: Array<{ dispose(): void }>,
  ): void {
    if (this.empty) return
    const geom = this.build()
    disposables.push(geom)
    const mesh = new THREE.Mesh(geom, mat)
    mesh.name = name
    mesh.castShadow = castShadow
    mesh.receiveShadow = receiveShadow
    mesh.frustumCulled = true
    parent.add(mesh)
  }
}

/** Frustum-culled 16×16 spatial chunk bucket map for opaque zone set-pieces. */
class ZoneChunkedBuilders {
  private readonly map = new Map<number, ZoneMeshBuilder>()
  private readonly chunkSpan: number
  private readonly withColors: boolean

  constructor(cols: number, rows: number, withColors = true) {
    this.chunkSpan = cols > 24 || rows > 24 ? CHUNK_SIZE : Math.max(cols, rows, 1)
    this.withColors = withColors
  }

  at(worldX: number, worldZ: number): ZoneMeshBuilder {
    const cx = Math.floor(Math.max(0, worldX) / this.chunkSpan)
    const cz = Math.floor(Math.max(0, worldZ) / this.chunkSpan)
    const key = cz * 1024 + cx
    let b = this.map.get(key)
    if (!b) {
      b = new ZoneMeshBuilder(this.withColors)
      this.map.set(key, b)
    }
    return b
  }

  mount(
    parent: THREE.Group,
    mat: THREE.Material,
    namePrefix: string,
    castShadow: boolean,
    receiveShadow: boolean,
    disposables: Array<{ dispose(): void }>,
  ): void {
    let i = 0
    for (const b of this.map.values()) {
      if (b.empty) continue
      const geom = b.build()
      disposables.push(geom)
      const mesh = new THREE.Mesh(geom, mat)
      mesh.name = `${namePrefix}-${i++}`
      mesh.castShadow = castShadow
      mesh.receiveShadow = receiveShadow
      mesh.frustumCulled = true
      parent.add(mesh)
    }
  }
}

/** Build one shared lightweight 6-spoke cassette hub reel geometry (reused across all spinning cassettes). */
function createCassetteReelGeometry(): THREE.BufferGeometry {
  const b = new ZoneMeshBuilder(true)
  const colOuter = new THREE.Color('#efe7d6')
  const colTeeth = new THREE.Color('#d2c4aa')
  const colHub = new THREE.Color('#2c2538')

  const rOuter = 0.135
  const rInner = 0.055
  const zFront = 0.014
  const zBack = -0.014
  const spokes = 6
  const segs = 12

  // Outer cream hub collar ring
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2
    const a1 = ((i + 1) / segs) * Math.PI * 2
    const c0 = Math.cos(a0)
    const s0 = Math.sin(a0)
    const c1 = Math.cos(a1)
    const s1 = Math.sin(a1)
    b.quad(
      [c0 * rOuter, s0 * rOuter, zFront],
      [c0 * rInner, s0 * rInner, zFront],
      [c1 * rInner, s1 * rInner, zFront],
      [c1 * rOuter, s1 * rOuter, zFront],
      [0, 0, 1],
      [0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
      colOuter,
    )
    b.quad(
      [c1 * rOuter, s1 * rOuter, zBack],
      [c1 * rInner, s1 * rInner, zBack],
      [c0 * rInner, s0 * rInner, zBack],
      [c0 * rOuter, s0 * rOuter, zBack],
      [0, 0, -1],
      [0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
      colOuter,
    )
  }

  // 6 chunky radial drive teeth so 12 fps stop-motion spin reads unmistakably!
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const px = -sa * 0.018
    const py = ca * 0.018
    const r0 = 0.03
    const r1 = 0.125
    b.quad(
      [ca * r0 - px, sa * r0 - py, zFront + 0.008],
      [ca * r1 - px, sa * r1 - py, zFront + 0.008],
      [ca * r1 + px, sa * r1 + py, zFront + 0.008],
      [ca * r0 + px, sa * r0 + py, zFront + 0.008],
      [0, 0, 1],
      [0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
      i % 2 === 0 ? colHub : colTeeth,
    )
  }
  return b.build()
}

/** Create the shared set of Paper × CRT × Analog Cassette materials. */
export function createZoneMaterials(trackDisposable: (res: { dispose(): void }) => void): ZoneMaterials {
  const paper = createPaperPropMaterial({
    vertexColors: true,
    fibreScale: 2.2,
    fibreStrength: 0.85,
    cutEdge: 0.42,
    foldCrease: 0.45,
  })
  const kraft = createPaperPropMaterial({
    vertexColors: true,
    fibreScale: 1.7,
    fibreStrength: 1.15,
    cutEdge: 0.48,
    foldCrease: 0.55,
  })
  const tape = createPaperPropMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    side: THREE.DoubleSide,
    fibreScale: 1.4,
    fibreStrength: 0.55,
    cutEdge: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const brass = createPaperPropMaterial({
    vertexColors: true,
    fibreScale: 3.4,
    fibreStrength: 0.25,
    cutEdge: 0.22,
  })
  const tissue = createPaperPropMaterial({
    vertexColors: true,
    color: 0xffffff,
    emissive: 0xffe0b8,
    emissiveIntensity: 0.55,
    crtEmissive: 0.18,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    fibreScale: 1.5,
    fibreStrength: 0.9,
    cutEdge: 0.35,
  })
  const tapeOxide = createCassetteTapeMaterial({
    color: '#24161a',
    iridescent: 0.85,
  })
  tapeOxide.side = THREE.DoubleSide

  const crtBezel = createPaperPropMaterial({
    vertexColors: true,
    fibreScale: 2.6,
    fibreStrength: 0.55,
    cutEdge: 0.24,
    foldCrease: 0.32,
  })
  const crtScreen = createCrtScreenMaterial({
    color: '#102836',
    emissiveColor: '#3ef0ff',
    scanlineScale: 1.0,
    curvature: 0.24,
    glassSheen: 0.58,
  })

  trackDisposable(paper)
  trackDisposable(kraft)
  trackDisposable(tape)
  trackDisposable(brass)
  trackDisposable(tissue)
  trackDisposable(tapeOxide)
  trackDisposable(crtBezel)
  trackDisposable(crtScreen)

  return { paper, kraft, tape, brass, tissue, tapeOxide, crtBezel, crtScreen }
}

/**
 * Create a persistent cross-map `ZoneSharedPool` owned by `PaperTerrain`.
 * Keeps shared zone materials & cassette reel geometry alive across door transitions so
 * map warps trigger **zero** WebGL shader recompiles.
 */
export function createZoneSharedPool(): ZoneSharedPool {
  const owned: Array<{ dispose(): void }> = []
  const track = (r: { dispose(): void }) => { owned.push(r) }
  const materials = createZoneMaterials(track)
  const crtScreenVertexMat = createCrtScreenMaterial({
    color: '#464646',
    emissiveColor: '#ffffff',
    vertexColors: true,
    scanlineScale: 1.0,
    curvature: 0.24,
    glassSheen: 0.58,
  })
  owned.push(crtScreenVertexMat)
  const tissueByColor = new Map<string, THREE.MeshLambertMaterial>()
  let reelGeom: THREE.BufferGeometry | null = null

  return {
    materials,
    crtScreenVertexMat,
    getTissueMaterial(color: string): THREE.MeshLambertMaterial {
      const key = color.toLowerCase()
      let mat = tissueByColor.get(key)
      if (!mat) {
        mat = createPaperPropMaterial({
          vertexColors: true,
          color: 0xffffff,
          emissive: color,
          emissiveIntensity: 0.68,
          crtEmissive: 0.16,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          fibreScale: 1.5,
          fibreStrength: 0.85,
          cutEdge: 0.38,
        })
        tissueByColor.set(key, mat)
        owned.push(mat)
      }
      return mat
    },
    getReelGeometry(): THREE.BufferGeometry {
      if (!reelGeom) {
        reelGeom = createCassetteReelGeometry()
        owned.push(reelGeom)
      }
      return reelGeom
    },
    dispose(): void {
      for (let i = 0; i < owned.length; i++) owned[i]!.dispose()
      owned.length = 0
      tissueByColor.clear()
      reelGeom = null
    },
  }
}

interface InstancedReelSpec {
  baseMatrix: THREE.Matrix4
  speed: number
  phase: number
  mul: number
  bias: number
}

/**
 * Build and mount a frustum-culled `ZonePropRig` for `world` / `state` by invoking
 * all matching `ZonePropModule`s.
 */
export function createZonePropRig(
  parent: THREE.Group,
  world: World,
  state: GameState,
  atlas: PaperMapAtlas,
  getGroundY: (tileX: number, tileY: number) => number,
  modules: readonly ZonePropModule[],
  sharedPool?: ZoneSharedPool,
): ZonePropRig {
  const info = mapInfo(world, state.map.id)
  const def: MapDef = info.def
  const mapId = state.map.id
  const cols = atlas.cols
  const rows = atlas.rows

  const zoneGroup = new THREE.Group()
  zoneGroup.name = `paper-zone-props-${mapId}`
  parent.add(zoneGroup)

  const disposables: Array<{ dispose(): void }> = []
  const animators: ZoneAnimator[] = []
  const busy: Array<() => boolean> = []
  const zoneLights: ZoneLightDef[] = []
  // Pre-allocated Light objects so `update()` performs zero per-frame allocations!
  const lightPool: Light[] = []

  const trackDisposable = (res: { dispose(): void }) => {
    disposables.push(res)
  }

  const localPool = sharedPool ? null : createZoneSharedPool()
  const pool = sharedPool ?? localPool!
  if (localPool) trackDisposable(localPool)
  const materials = pool.materials

  // 1. Unified 16×16 frustum-culled opaque vertex-colored prop chunks (`paper` + `kraft` + `crtBezel` + `brass`)
  //    -> 4× fewer draw calls than splitting 4 identical-shader vertex-colored materials across every chunk!
  const opaqueChunks = new ZoneChunkedBuilders(cols, rows, true)

  // 2. Single merged builders for lightweight accent layers (zero per-chunk tiny draw-call fragmentation!)
  const tapeBuilder = new ZoneMeshBuilder(true)
  const oxideBuilder = new ZoneMeshBuilder(false)
  const defaultTissueBuilder = new ZoneMeshBuilder(true)

  // 3. Single unified vertex-colored CRT screen builder (1 draw call for all monitor hues via `USE_COLOR`!)
  //    plus custom `screenMap` monitors and unchunked per-hue tissue lantern builders.
  const crtScreenBuilder = new ZoneMeshBuilder(true)
  const customScreenBuilders: Array<{ mat: THREE.MeshLambertMaterial; builder: ZoneMeshBuilder }> = []
  const tissueColorBuilders = new Map<string, { mat: THREE.MeshLambertMaterial; builder: ZoneMeshBuilder }>()

  // 4. Batched cassette spinning reels -> 1 single `THREE.InstancedMesh` draw call for ALL cassettes in the map!
  const reelSpecs: InstancedReelSpec[] = []

  function getCrtScreenBuilder(screenColor: string, screenMap?: THREE.Texture): { builder: ZoneMeshBuilder; color?: THREE.Color } {
    if (screenMap) {
      const mat = createCrtScreenMaterial({
        map: screenMap,
        color: '#ffffff',
        emissiveColor: screenColor,
        scanlineScale: 1.0,
        curvature: 0.24,
        glassSheen: 0.58,
      })
      trackDisposable(mat)
      const builder = new ZoneMeshBuilder(false)
      customScreenBuilders.push({ mat, builder })
      return { builder }
    }
    return { builder: crtScreenBuilder, color: tmpColA.set(screenColor) }
  }

  function getTissueColorBuilder(color: string): ZoneMeshBuilder {
    const key = color.toLowerCase()
    let entry = tissueColorBuilders.get(key)
    if (!entry) {
      entry = { mat: pool.getTissueMaterial(color), builder: new ZoneMeshBuilder(true) }
      tissueColorBuilders.set(key, entry)
    }
    return entry.builder
  }

  function builderForBoxMat(mat: ZoneBoxMaterial, cx: number, cz: number): ZoneMeshBuilder {
    if (mat === 'tape') return tapeBuilder
    if (mat === 'tissue') return defaultTissueBuilder
    return opaqueChunks.at(cx, cz)
  }

  const ctx: ZoneBuildContext = {
    world,
    state,
    def,
    mapId,
    kind: atlas.kind,
    look: atlas.look,
    cols,
    rows,
    atlas,
    materials,
    groundY: getGroundY,
    isOpenFloor(col: number, row: number): boolean {
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false
      const idx = row * cols + col
      if (atlas.buildingMask[idx] === 1 || atlas.wallMask[idx] === 1 || atlas.standeeMask[idx] === 1) return false
      if (atlas.isExitTile(col, row)) return false
      const tier = atlas.tiers[idx]
      if (tier === 'water' || tier === 'pit' || tier === 'wall' || tier === 'building') return false
      return true
    },
    addDynamic(obj: THREE.Object3D): void {
      zoneGroup.add(obj)
    },
    addAnimator(fn: ZoneAnimator): void {
      animators.push(fn)
    },
    addBusy(fn: () => boolean): void {
      busy.push(fn)
    },
    addLight(light: ZoneLightDef): void {
      zoneLights.push(light)
      lightPool.push({
        x: light.x,
        y: light.y,
        r: light.r,
        color: light.color,
        a: light.a,
        ...(light.z !== undefined ? { z: light.z } : {}),
        ...(light.fire ? { fire: true } : {}),
      })
    },
    trackDisposable,
  }

  const kit: ZoneKit = {
    addBox(x0, y0, z0, x1, y1, z1, color, mat = 'paper'): void {
      const cx = (x0 + x1) * 0.5
      const cz = (z0 + z1) * 0.5
      const top = shadeColor(color, 1.0, tmpColA)
      const front = shadeColor(color, 0.94, tmpColB)
      const side = shadeColor(color, 0.84, tmpColC)
      builderForBoxMat(mat, cx, cz).box(x0, y0, z0, x1, y1, z1, top, front, side)
    },

    addFoldedCard(x, y, z, w, h, d, rotY, color, taped = false): void {
      const sinY = Math.sin(rotY)
      const cosY = Math.cos(rotY)
      const b = opaqueChunks.at(x, z)
      const hw = w * 0.5
      const hd = d * 0.5
      const top = shadeColor(color, 1.0, tmpColA)
      const front = shadeColor(color, 0.95, tmpColB)
      const side = shadeColor(color, 0.84, tmpColC)

      // Main folded cardstock slab
      b.localBox(-hw, 0, -hd, hw, h, hd, x, y, z, sinY, cosY, 0, 1, top, front, side)

      // Cream craft-paper scissor-cut edge rims along top & side edges
      const rim = Math.min(0.032, w * 0.08, h * 0.08)
      b.localBox(-hw - 0.008, h - rim, -hd - 0.008, hw + 0.008, h + 0.012, hd + 0.008, x, y, z, sinY, cosY, 0, 1, COL_PAPER_CORE, COL_PAPER_CORE, COL_PAPER_CORE_SHADE)
      b.localBox(-hw - 0.012, 0, -hd - 0.006, -hw + rim * 0.7, h, hd + 0.006, x, y, z, sinY, cosY, 0, 1, COL_PAPER_CORE_SHADE)
      b.localBox(hw - rim * 0.7, 0, -hd - 0.006, hw + 0.012, h, hd + 0.006, x, y, z, sinY, cosY, 0, 1, COL_PAPER_CORE_SHADE)

      if (taped) {
        const tapeOffX = hw * 0.72
        const tapeOffZ = hd + 0.014
        const pL = xformPt(-tapeOffX, h * 0.86, tapeOffZ, x, y, z, sinY, cosY, 0, 1)
        const pR = xformPt(tapeOffX, h * 0.86, tapeOffZ, x, y, z, sinY, cosY, 0, 1)
        kit.addMaskingTape(pL[0], pL[1], pL[2], Math.min(0.32, w * 0.4), 0.075, rotY - 0.42, 0.08)
        kit.addMaskingTape(pR[0], pR[1], pR[2], Math.min(0.32, w * 0.4), 0.075, rotY + 0.42, 0.08)
      }
    },

    addMaskingTape(x, y, z, length, width = 0.08, rotY = 0, tiltX = 0): void {
      const b = tapeBuilder
      const sinY = Math.sin(rotY)
      const cosY = Math.cos(rotY)
      const sinX = Math.sin(tiltX)
      const cosX = Math.cos(tiltX)
      const hl = length * 0.5
      const hw = width * 0.5
      const zig = Math.min(0.032, length * 0.14)
      const n = xformNorm(0, 1, 0, sinY, cosY, sinX, cosX)

      const p = (lx: number, ly: number, lz: number) => xformPt(lx, ly, lz, x, y, z, sinY, cosY, sinX, cosX)

      // Center translucent tape strip
      const nw = p(-hl + zig, 0.006, -hw)
      const sw = p(-hl + zig, 0.006, hw)
      const se = p(hl - zig, 0.006, hw)
      const ne = p(hl - zig, 0.006, -hw)
      b.quad(nw, sw, se, ne, n, [0.1, 1], [0.1, 0], [0.9, 0], [0.9, 1], COL_TAPE)

      // Torn serrated zigzag teeth at both ends
      const wMid = p(-hl + zig, 0.006, 0)
      const wTip1 = p(-hl, 0.005, -hw * 0.55)
      const wTip2 = p(-hl, 0.005, hw * 0.55)
      b.tri(nw, wTip1, wMid, n, [0, 1], [0, 0.5], [0.1, 0.5], COL_TAPE_EDGE)
      b.tri(wMid, wTip2, sw, n, [0.1, 0.5], [0, 0.5], [0, 0], COL_TAPE_EDGE)

      const eMid = p(hl - zig, 0.006, 0)
      const eTip1 = p(hl, 0.005, -hw * 0.55)
      const eTip2 = p(hl, 0.005, hw * 0.55)
      b.tri(ne, eMid, eTip1, n, [0.9, 1], [0.9, 0.5], [1, 0.5], COL_TAPE_EDGE)
      b.tri(eMid, se, eTip2, n, [0.9, 0.5], [0.9, 0], [1, 0.5], COL_TAPE_EDGE)
    },

    addBrassBrad(x, y, z, radius = 0.045): void {
      const b = opaqueChunks.at(x, z)
      const h = Math.max(0.016, radius * 0.42)
      b.frustum(x, y, y + h, z, radius, radius * 0.72, 6, 0.25, COL_BRASS_RIM, COL_BRASS_TOP, true, false)
    },

    addCrtMonitor(opts): void {
      const s = opts.scale ?? 1.0
      const rotY = opts.rotY ?? 0
      const sinY = Math.sin(rotY)
      const cosY = Math.cos(rotY)
      const baseY = opts.y ?? getGroundY(opts.x, opts.z)
      const screenColor = opts.screenColor ?? '#3ef0ff'
      const bezelHex = opts.bezelColor ?? '#28243a'
      const paperFrame = opts.paperFrame !== false

      const opqB = opaqueChunks.at(opts.x, opts.z)
      const scrTarget = getCrtScreenBuilder(screenColor, opts.screenMap)
      const scrB = scrTarget.builder
      const scrCol = scrTarget.color ? scrTarget.color.clone() : undefined

      const bTop = shadeColor(bezelHex, 1.08, tmpColA)
      const bFront = shadeColor(bezelHex, 0.96, tmpColB)
      const bSide = shadeColor(bezelHex, 0.76, tmpColC)

      // 1. Chunky feet / base plinth
      const footH = 0.07 * s
      opqB.localBox(-0.34 * s, 0, -0.22 * s, 0.34 * s, footH, 0.24 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bSide, bSide, bSide)

      // 2. Main front bezel body + tapered rear cathode-ray tube housing
      const w = 0.84 * s
      const h = 0.68 * s
      const hw = w * 0.5
      const zFront = 0.28 * s
      const zMid = -0.06 * s
      const zRear = -0.34 * s
      const y0 = footH
      const y1 = footH + h

      const lip = 0.085 * s
      const botLip = 0.13 * s
      opqB.localBox(-hw, y1 - lip, zMid, hw, y1, zFront, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bTop, bFront, bSide)
      opqB.localBox(-hw, y0, zMid, hw, y0 + botLip, zFront, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bTop, bFront, bSide)
      opqB.localBox(-hw, y0 + botLip, zMid, -hw + lip, y1 - lip, zFront, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bTop, bFront, bSide)
      opqB.localBox(hw - lip, y0 + botLip, zMid, hw, y1 - lip, zFront, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bTop, bFront, bSide)
      opqB.localBox(-hw + lip * 0.5, y0 + botLip * 0.5, zMid, hw - lip * 0.5, y1 - lip * 0.5, zFront - 0.08 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bSide, bSide, bSide)
      opqB.localBox(-hw * 0.68, y0 + 0.08 * s, zRear, hw * 0.68, y1 - 0.1 * s, zMid, opts.x, baseY, opts.z, sinY, cosY, 0, 1, bTop, bSide, bSide)

      // Tiny power LED pip & tuning dials on bottom bezel
      opqB.localBox(hw - 0.16 * s, y0 + 0.04 * s, zFront, hw - 0.1 * s, y0 + 0.09 * s, zFront + 0.018 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_CRT_LED)
      opqB.localBox(-hw + 0.12 * s, y0 + 0.04 * s, zFront, -hw + 0.28 * s, y0 + 0.085 * s, zFront + 0.016 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_METAL_DARK)

      // 3. Recessed gently curved glowing phosphor CRT screen (3 vertical curved strips)
      const sx0 = -hw + lip * 0.96
      const sx1 = hw - lip * 0.96
      const sy0 = y0 + botLip * 0.96
      const sy1 = y1 - lip * 0.96
      const zScrEdge = zFront - 0.055 * s
      const zScrBulge = zFront - 0.015 * s
      const p = (lx: number, ly: number, lz: number) => xformPt(lx, ly, lz, opts.x, baseY, opts.z, sinY, cosY, 0, 1)
      const nF = xformNorm(0, 0, 1, sinY, cosY, 0, 1)

      const strips = 3
      for (let i = 0; i < strips; i++) {
        const u0 = i / strips
        const u1 = (i + 1) / strips
        const xA = sx0 + (sx1 - sx0) * u0
        const xB = sx0 + (sx1 - sx0) * u1
        const bulgeA = Math.sin(u0 * Math.PI)
        const bulgeB = Math.sin(u1 * Math.PI)
        const zA = zScrEdge + (zScrBulge - zScrEdge) * bulgeA
        const zB = zScrEdge + (zScrBulge - zScrEdge) * bulgeB
        scrB.quad(
          p(xA, sy1, zA),
          p(xA, sy0, zA),
          p(xB, sy0, zB),
          p(xB, sy1, zB),
          nF,
          [u0, 1],
          [u0, 0],
          [u1, 0],
          [u1, 1],
          scrCol,
        )
      }

      // 4. Optional hand-cut cream paper frame collar + masking-tape tab + brass brads
      if (paperFrame) {
        const pfOut = 0.055 * s
        const pfZ = zFront - 0.01 * s
        opqB.localBox(-hw - pfOut, y1 - 0.02 * s, pfZ, hw + pfOut, y1 + pfOut, pfZ + 0.024 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_PAPER_CORE, COL_PAPER_CORE, COL_PAPER_CORE_SHADE)
        opqB.localBox(-hw - pfOut, y0, pfZ, -hw + 0.01 * s, y1, pfZ + 0.024 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_PAPER_CORE, COL_PAPER_CORE, COL_PAPER_CORE_SHADE)
        opqB.localBox(hw - 0.01 * s, y0, pfZ, hw + pfOut, y1, pfZ + 0.024 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_PAPER_CORE, COL_PAPER_CORE, COL_PAPER_CORE_SHADE)

        const tapePt = p(-hw * 0.72, y1 + pfOut * 0.6, pfZ + 0.03 * s)
        kit.addMaskingTape(tapePt[0], tapePt[1], tapePt[2], 0.24 * s, 0.065 * s, rotY - 0.55, 0.15)
        const bradPt = p(hw * 0.85, y1 + pfOut * 0.35, pfZ + 0.025 * s)
        kit.addBrassBrad(bradPt[0], bradPt[1], bradPt[2], 0.032 * s)
      }

      // 5. Optional rabbit-ear twin TV antennas
      if (opts.antenna) {
        const antBase = p(0, y1 + 0.02 * s, 0.02 * s)
        opqB.frustum(antBase[0], antBase[1] - 0.02 * s, antBase[1] + 0.06 * s, antBase[2], 0.08 * s, 0.06 * s, 6, rotY, COL_METAL_DARK, COL_METAL_DARK, true, false)

        const antLen = 0.44 * s
        const antSpread = 0.26 * s
        const antR = 0.016 * s
        for (const side of [-1, 1] as const) {
          const tip = p(side * antSpread, y1 + antLen, -0.04 * s)
          const dx = tip[0] - antBase[0]
          const dz = tip[2] - antBase[2]
          const perpX = -dz
          const perpZ = dx
          const pLen = Math.hypot(perpX, perpZ) || 1
          const ox = (perpX / pLen) * antR
          const oz = (perpZ / pLen) * antR
          opqB.quad(
            [antBase[0] - ox, antBase[1], antBase[2] - oz],
            [antBase[0] + ox, antBase[1], antBase[2] + oz],
            [tip[0] + ox, tip[1], tip[2] + oz],
            [tip[0] - ox, tip[1], tip[2] - oz],
            [0, 0.3, 0.95],
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
            COL_METAL_DARK,
          )
          opqB.quad(
            [tip[0] - ox, tip[1], tip[2] - oz],
            [tip[0] + ox, tip[1], tip[2] + oz],
            [antBase[0] + ox, antBase[1], antBase[2] + oz],
            [antBase[0] - ox, antBase[1], antBase[2] - oz],
            [0, 0.3, -0.95],
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
            COL_METAL_DARK,
          )
          kit.addBrassBrad(tip[0], tip[1], tip[2], 0.028 * s)
        }
      }

      // 6. Auto-register pulsing CRT phosphor point light (intensifies on Cassette Side B!)
      const lRad = opts.lightRadius ?? 2.8 * Math.max(0.75, s)
      const lAlpha = opts.lightAlpha ?? 0.42
      if (lRad > 0 && lAlpha > 0) {
        ctx.addLight({
          x: opts.x,
          y: opts.z,
          r: lRad,
          color: screenColor,
          a: lAlpha,
          z: baseY + 0.52 * s,
          pulseAmp: 0.08,
          pulseHz: 2.3,
          phase: hash01(opts.x, opts.z, 41) * Math.PI * 2,
          sideBBoost: 1.45,
        })
      }
    },

    addCassette(opts): void {
      const s = opts.scale ?? 1.0
      const rotY = opts.rotY ?? 0
      const stance = opts.stance ?? 'upright'
      const tiltX = stance === 'flat' ? -Math.PI * 0.5 : stance === 'angled' ? -0.46 : 0
      const sinY = Math.sin(rotY)
      const cosY = Math.cos(rotY)
      const sinX = Math.sin(tiltX)
      const cosX = Math.cos(tiltX)

      const baseY = opts.y ?? getGroundY(opts.x, opts.z)
      const w = 1.02 * s
      const h = 0.65 * s
      const d = 0.14 * s
      const hw = w * 0.5
      const hh = h * 0.5
      const hd = d * 0.5

      const centerY =
        stance === 'flat' ? baseY + hd + 0.008
          : stance === 'angled' ? baseY + hh * Math.cos(Math.abs(tiltX)) + hd * 0.5
            : baseY + hh

      const shellHex = opts.shellColor ?? '#262038'
      const labelHex = opts.labelColor ?? '#f5eedc'
      const accentHex = opts.accentColor ?? (opts.sideLabel === 'B' ? '#3fe4ff' : '#ff3d9a')

      const opqB = opaqueChunks.at(opts.x, opts.z)
      const oxB = oxideBuilder

      const shTop = shadeColor(shellHex, 1.08, tmpColA)
      const shFront = shadeColor(shellHex, 0.96, tmpColB)
      const shSide = shadeColor(shellHex, 0.78, tmpColC)

      // 1. Main C-90 cassette outer housing + pinch-roller bridge lip
      opqB.localBox(-hw, -hh, -hd, hw, hh, hd, opts.x, centerY, opts.z, sinY, cosY, sinX, cosX, shTop, shFront, shSide)
      opqB.localBox(-hw * 0.74, -hh - 0.01 * s, -hd - 0.015 * s, hw * 0.74, -hh + 0.14 * s, hd + 0.015 * s, opts.x, centerY, opts.z, sinY, cosY, sinX, cosX, shSide, shSide, shSide)

      // 2. Cream craft-paper label sticker + colored Side A / B index stripe
      const labCol = shadeColor(labelHex, 1.0, tmpColA)
      const accCol = shadeColor(accentHex, 1.0, tmpColB)
      opqB.localBox(-hw * 0.88, -hh * 0.42, hd, hw * 0.88, hh * 0.86, hd + 0.014 * s, opts.x, centerY, opts.z, sinY, cosY, sinX, cosX, labCol, labCol, COL_PAPER_CORE_SHADE)
      opqB.localBox(-hw * 0.88, hh * 0.56, hd + 0.008 * s, hw * 0.88, hh * 0.78, hd + 0.02 * s, opts.x, centerY, opts.z, sinY, cosY, sinX, cosX, accCol, accCol, accCol)

      // 3. Recessed dark ferric-oxide tape window between the two reels
      const p = (lx: number, ly: number, lz: number) => xformPt(lx, ly, lz, opts.x, centerY, opts.z, sinY, cosY, sinX, cosX)
      const nF = xformNorm(0, 0, 1, sinY, cosY, sinX, cosX)
      const winW = 0.44 * s
      const winY0 = -0.06 * s
      const winY1 = 0.18 * s
      const winZ = hd + 0.022 * s
      oxB.quad(
        p(-winW, winY1, winZ),
        p(-winW, winY0, winZ),
        p(winW, winY0, winZ),
        p(winW, winY1, winZ),
        nF,
        [0, 1],
        [0, 0],
        [1, 0],
        [1, 1],
        COL_TAPE_DARK,
      )

      // 4 corner tiny brass cassette screws
      const screwR = 0.022 * s
      for (const sx of [-hw * 0.84, hw * 0.84]) {
        for (const sy of [-hh * 0.78, hh * 0.78]) {
          const sp = p(sx, sy, hd + 0.012 * s)
          kit.addBrassBrad(sp[0], sp[1], sp[2], screwR)
        }
      }

      // 4. Register BOTH spinning reels into the map's single shared `InstancedMesh` batch!
      const speed = opts.spinSpeed ?? 1.8
      const phase = hash01(opts.x, opts.z, 73) * Math.PI * 2
      tmpReelEuler.set(tiltX, rotY, 0, 'YXZ')
      tmpReelQuat.setFromEuler(tmpReelEuler)
      tmpReelPos.set(opts.x, centerY, opts.z)
      tmpReelScale.setScalar(s)
      const cassetteBase = new THREE.Matrix4().compose(tmpReelPos, tmpReelQuat, tmpReelScale)

      const leftBase = cassetteBase.clone().multiply(tmpReelOffset.makeTranslation(-0.24, 0.05, 0.088))
      const rightBase = cassetteBase.clone().multiply(tmpReelOffset.makeTranslation(0.24, 0.05, 0.088))
      reelSpecs.push(
        { baseMatrix: leftBase, speed, phase, mul: 1.0, bias: 0.0 },
        { baseMatrix: rightBase, speed, phase, mul: 1.12, bias: 0.4 },
      )
    },

    addTapeRibbon(opts): void {
      const segs = Math.max(4, Math.min(24, opts.segments ?? 10))
      const sag = opts.sag ?? 0.35
      const halfW = (opts.width ?? 0.045) * 0.5
      const twist = opts.twist ?? 0.85
      const b = oxideBuilder

      const dx = opts.x1 - opts.x0
      const dy = opts.y1 - opts.y0
      const dz = opts.z1 - opts.z0
      const horizLen = Math.hypot(dx, dz) || 1
      const sx = -dz / horizLen
      const sz = dx / horizLen

      let prevA: [number, number, number] | null = null
      let prevB: [number, number, number] | null = null
      let prevU = 0

      for (let i = 0; i <= segs; i++) {
        const t = i / segs
        const droop = 4 * t * (1 - t) * sag
        const px = opts.x0 + dx * t
        const py = opts.y0 + dy * t - droop
        const pz = opts.z0 + dz * t

        const ang = t * twist + 0.35
        const ca = Math.cos(ang)
        const sa = Math.sin(ang)
        const wx = sx * ca * halfW
        const wy = sa * halfW
        const wz = sz * ca * halfW

        const pA: [number, number, number] = [px - wx, py - wy, pz - wz]
        const pB: [number, number, number] = [px + wx, py + wy, pz + wz]

        if (prevA && prevB) {
          const nx = -sx * sa
          const ny = ca
          const nz = -sz * sa
          const nLen = Math.hypot(nx, ny, nz) || 1
          b.quad(
            prevA,
            prevB,
            pB,
            pA,
            [nx / nLen, ny / nLen, nz / nLen],
            [prevU, 0],
            [prevU, 1],
            [t, 1],
            [t, 0],
          )
        }
        prevA = pA
        prevB = pB
        prevU = t
      }
    },

    addTissueLamp(opts): void {
      const baseY = opts.y ?? getGroundY(opts.x, opts.z)
      const h = opts.height ?? 1.15
      const r = opts.radius ?? 0.24
      const color = opts.color ?? '#ff9e5e'
      const withPole = opts.pole !== false

      const opqB = opaqueChunks.at(opts.x, opts.z)
      const tisB = getTissueColorBuilder(color)

      const shadeBot = withPole ? baseY + Math.max(0.28, h - r * 2.1) : baseY + 0.04
      const shadeTop = baseY + h
      const shadeMid = (shadeBot + shadeTop) * 0.5

      if (withPole) {
        opqB.frustum(opts.x, baseY, baseY + 0.08, opts.z, r * 0.55, r * 0.32, 6, 0.2, COL_WOOD_POLE, COL_PAPER_CORE_SHADE, true, false)
        opqB.frustum(opts.x, baseY + 0.06, shadeBot + 0.06, opts.z, 0.042, 0.036, 6, 0.2, COL_WOOD_POLE, COL_WOOD_POLE, false, false)
      }

      const tisCol = shadeColor(color, 1.0, tmpColA)
      const tisRim = shadeColor(color, 0.88, tmpColB)
      tisB.frustum(opts.x, shadeBot, shadeMid, opts.z, r * 0.62, r, 8, 0.2, tisCol, tisRim, false, true)
      tisB.frustum(opts.x, shadeMid, shadeTop, opts.z, r, r * 0.58, 8, 0.2, tisCol, tisRim, true, false)

      opqB.frustum(opts.x, shadeBot - 0.025, shadeBot + 0.015, opts.z, r * 0.68, r * 0.68, 8, 0.2, COL_PAPER_CORE_SHADE, COL_PAPER_CORE, true, false)
      opqB.frustum(opts.x, shadeTop - 0.015, shadeTop + 0.025, opts.z, r * 0.64, r * 0.5, 8, 0.2, COL_PAPER_CORE_SHADE, COL_PAPER_CORE, true, false)
      kit.addBrassBrad(opts.x, shadeTop + 0.025, opts.z, Math.max(0.03, r * 0.16))

      const lRad = opts.lightRadius ?? 3.0
      const lAlpha = opts.lightAlpha ?? 0.48
      if (lRad > 0 && lAlpha > 0) {
        ctx.addLight({
          x: opts.x,
          y: opts.z,
          r: lRad,
          color,
          a: lAlpha,
          z: shadeMid,
          fire: isWarmColor(color),
          pulseAmp: 0.07,
          pulseHz: 1.9,
          phase: hash01(opts.x, opts.z, 97) * Math.PI * 2,
          sideBBoost: 1.25,
        })
      }
    },

    addOrigamiMonument(opts): void {
      const s = opts.scale ?? 1.0
      const rotY = opts.rotY ?? 0
      const sinY = Math.sin(rotY)
      const cosY = Math.cos(rotY)
      const baseY = opts.y ?? getGroundY(opts.x, opts.z)
      const papB = opaqueChunks.at(opts.x, opts.z)

      const mainCol = shadeColor(opts.color, 1.0, tmpColA).clone()
      const shadeCol = shadeColor(opts.color, 0.85, tmpColB).clone()
      const accHex = opts.accentColor ?? '#f7f0db'
      const accCol = shadeColor(accHex, 1.0, tmpColC).clone()
      const p = (lx: number, ly: number, lz: number) => xformPt(lx, ly, lz, opts.x, baseY, opts.z, sinY, cosY, 0, 1)

      if (opts.kind === 'pyramid') {
        const r = 0.72 * s
        const h = 1.25 * s
        papB.frustum(opts.x, baseY, baseY + 0.12 * s, opts.z, r * 1.12, r * 1.04, 4, rotY + Math.PI * 0.25, shadeCol, COL_PAPER_CORE, true, false)
        papB.frustum(opts.x, baseY + 0.12 * s, baseY + h, opts.z, r, 0, 4, rotY + Math.PI * 0.25, mainCol, COL_PAPER_CORE, false, false)

        const apex = p(0, h + 0.02 * s, 0)
        for (let i = 0; i < 4; i++) {
          const a = Math.PI * 0.25 + (i * Math.PI) / 2
          const c0 = p(Math.cos(a) * r * 1.01, 0.12 * s, Math.sin(a) * r * 1.01)
          const cOff = p(Math.cos(a + 0.07) * r * 1.01, 0.12 * s, Math.sin(a + 0.07) * r * 1.01)
          papB.triAuto(apex, cOff, c0, COL_PAPER_CORE)
        }
        kit.addBrassBrad(opts.x, baseY + h, opts.z, 0.05 * s)
      } else if (opts.kind === 'spire') {
        const r = 0.42 * s
        const h = 1.85 * s
        papB.frustum(opts.x, baseY, baseY + 0.18 * s, opts.z, r * 1.25, r * 1.05, 6, rotY, shadeCol, COL_PAPER_CORE, true, false)
        papB.frustum(opts.x, baseY + 0.18 * s, baseY + h * 0.72, opts.z, r, r * 0.42, 6, rotY + 0.22, mainCol, accCol, true, false)
        papB.frustum(opts.x, baseY + h * 0.72, baseY + h, opts.z, r * 0.42, 0, 6, rotY + 0.44, accCol, COL_PAPER_CORE, false, false)
        if (opts.glowColor) {
          const tisB = getTissueColorBuilder(opts.glowColor)
          const gc = new THREE.Color(opts.glowColor)
          tisB.frustum(opts.x, baseY + h * 0.45, baseY + h * 0.72, opts.z, r * 0.72, r * 0.52, 6, rotY + 0.22, gc, gc, false, false)
        }
      } else if (opts.kind === 'arch') {
        const span = 1.15 * s
        const h = 1.45 * s
        const legW = 0.24 * s
        const legD = 0.26 * s
        papB.localBox(-span * 0.5 - legW * 0.5, 0, -legD * 0.5, -span * 0.5 + legW * 0.5, h, legD * 0.5, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(span * 0.5 - legW * 0.5, 0, -legD * 0.5, span * 0.5 + legW * 0.5, h, legD * 0.5, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(-span * 0.72, h - 0.16 * s, -legD * 0.68, span * 0.72, h + 0.12 * s, legD * 0.68, opts.x, baseY, opts.z, sinY, cosY, 0, 1, accCol, mainCol, shadeCol)
        papB.localBox(-span * 0.74, h + 0.11 * s, -legD * 0.72, span * 0.74, h + 0.16 * s, legD * 0.72, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_PAPER_CORE, COL_PAPER_CORE, COL_PAPER_CORE_SHADE)
        const jL = p(-span * 0.5, h - 0.04 * s, legD * 0.72)
        const jR = p(span * 0.5, h - 0.04 * s, legD * 0.72)
        kit.addMaskingTape(jL[0], jL[1], jL[2], 0.28 * s, 0.07 * s, rotY + 0.5, 0.1)
        kit.addMaskingTape(jR[0], jR[1], jR[2], 0.28 * s, 0.07 * s, rotY - 0.5, 0.1)
        kit.addBrassBrad(jL[0], jL[1] + 0.12 * s, jL[2], 0.04 * s)
        kit.addBrassBrad(jR[0], jR[1] + 0.12 * s, jR[2], 0.04 * s)
      } else if (opts.kind === 'crystal') {
        const r = 0.42 * s
        const hMid = baseY + 0.76 * s
        const hTop = baseY + 1.48 * s
        papB.frustum(opts.x, baseY, baseY + 0.18 * s, opts.z, r * 1.15, r * 0.85, 6, rotY, shadeCol, COL_PAPER_CORE, true, false)
        const targetB = opts.glowColor ? getTissueColorBuilder(opts.glowColor) : papB
        const gemCol = opts.glowColor ? new THREE.Color(opts.glowColor) : mainCol
        targetB.frustum(opts.x, baseY + 0.22 * s, hMid, opts.z, r * 0.2, r, 6, rotY, gemCol, accCol, false, false)
        targetB.frustum(opts.x, hMid, hTop, opts.z, r, 0, 6, rotY, gemCol, COL_PAPER_CORE, false, false)
      } else if (opts.kind === 'beacon') {
        const r = 0.46 * s
        const hTower = 1.2 * s
        const hLantern = 0.42 * s
        papB.frustum(opts.x, baseY, baseY + hTower, opts.z, r, r * 0.68, 8, rotY, mainCol, COL_PAPER_CORE, true, false)
        papB.frustum(opts.x, baseY + hTower - 0.04 * s, baseY + hTower + 0.06 * s, opts.z, r * 0.92, r * 0.92, 8, rotY, COL_PAPER_CORE, COL_PAPER_CORE, true, false)
        const glowHex = opts.glowColor ?? '#ffd966'
        const tisB = getTissueColorBuilder(glowHex)
        const gc = new THREE.Color(glowHex)
        tisB.frustum(opts.x, baseY + hTower + 0.06 * s, baseY + hTower + hLantern, opts.z, r * 0.62, r * 0.62, 8, rotY, gc, gc, true, false)
        papB.frustum(opts.x, baseY + hTower + hLantern, baseY + hTower + hLantern + 0.42 * s, opts.z, r * 0.84, 0, 8, rotY, accCol, COL_PAPER_CORE, false, false)
        kit.addBrassBrad(opts.x, baseY + hTower + hLantern + 0.42 * s, opts.z, 0.045 * s)
      } else {
        // 'booth': folded-cardboard retro telephone / arcade kiosk booth
        const w = 0.78 * s
        const d = 0.72 * s
        const h = 1.52 * s
        const hw = w * 0.5
        const hd = d * 0.5
        const post = 0.09 * s

        papB.localBox(-hw - 0.04 * s, 0, -hd - 0.04 * s, hw + 0.04 * s, 0.1 * s, hd + 0.04 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, shadeCol, shadeCol, shadeCol)
        papB.localBox(-hw, 0.1 * s, -hd, hw, h, -hd + post, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(-hw, 0.1 * s, hd - post, -hw + post, h, hd, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(hw - post, 0.1 * s, hd - post, hw, h, hd, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(-hw, 0.1 * s, -hd + post, -hw + post, h * 0.52, hd - post, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(hw - post, 0.1 * s, -hd + post, hw, h * 0.52, hd - post, opts.x, baseY, opts.z, sinY, cosY, 0, 1, mainCol, mainCol, shadeCol)
        papB.localBox(-hw - 0.08 * s, h, -hd - 0.08 * s, hw + 0.08 * s, h + 0.18 * s, hd + 0.08 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, accCol, accCol, shadeCol)
        papB.localBox(-hw - 0.09 * s, h - 0.02 * s, hd + 0.06 * s, hw + 0.09 * s, h + 0.03 * s, hd + 0.09 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, COL_PAPER_CORE, COL_PAPER_CORE, COL_PAPER_CORE_SHADE)

        const glowHex = opts.glowColor ?? '#3ef0ff'
        const tisB = getTissueColorBuilder(glowHex)
        tisB.localBox(-hw * 0.56, h * 0.56, -hd + post + 0.02 * s, hw * 0.56, h * 0.92, -hd + post + 0.16 * s, opts.x, baseY, opts.z, sinY, cosY, 0, 1, new THREE.Color(glowHex))

        const tp = p(-hw * 0.7, h + 0.09 * s, hd + 0.09 * s)
        kit.addMaskingTape(tp[0], tp[1], tp[2], 0.24 * s, 0.065 * s, rotY + 0.35, 0.1)
      }

      if (opts.glowColor) {
        ctx.addLight({
          x: opts.x,
          y: opts.z,
          r: 2.8 * Math.max(0.8, s),
          color: opts.glowColor,
          a: 0.44,
          z: baseY + 1.0 * s,
          pulseAmp: 0.06,
          pulseHz: 1.7,
          phase: hash01(opts.x, opts.z, 131) * Math.PI * 2,
          sideBBoost: 1.35,
        })
      }
    },
  }

  // Invoke every matching zone decorator module for this map.
  for (let i = 0; i < modules.length; i++) {
    const mod = modules[i]!
    if (mod.matches(mapId, def)) {
      mod.build(ctx, kit)
    }
  }

  // Finalize merged spatial chunks + single-mesh accent layers into `zoneGroup`.
  opaqueChunks.mount(zoneGroup, materials.paper, 'zone-opaque', true, true, disposables)
  defaultTissueBuilder.mountSingle(zoneGroup, materials.tissue, 'zone-tissue-default', false, true, disposables)
  tapeBuilder.mountSingle(zoneGroup, materials.tape, 'zone-tape', false, true, disposables)
  oxideBuilder.mountSingle(zoneGroup, materials.tapeOxide, 'zone-oxide-tape', true, true, disposables)

  crtScreenBuilder.mountSingle(zoneGroup, pool.crtScreenVertexMat, 'zone-crt-screens', false, false, disposables)
  for (let i = 0; i < customScreenBuilders.length; i++) {
    const entry = customScreenBuilders[i]!
    entry.builder.mountSingle(zoneGroup, entry.mat, `zone-crt-custom-${i}`, false, false, disposables)
  }
  for (const [key, entry] of tissueColorBuilders) {
    entry.builder.mountSingle(zoneGroup, entry.mat, `zone-tissue-${key}`, false, true, disposables)
  }

  // Mount ALL spinning cassette reels as ONE single `InstancedMesh` (1 draw call for entire map!).
  if (reelSpecs.length > 0) {
    const reelInstanced = new THREE.InstancedMesh(pool.getReelGeometry(), materials.paper, reelSpecs.length)
    reelInstanced.name = 'zone-cassette-reels'
    reelInstanced.castShadow = false
    reelInstanced.receiveShadow = true
    reelInstanced.frustumCulled = false
    let anySpinning = false
    for (let i = 0; i < reelSpecs.length; i++) {
      const sp = reelSpecs[i]!
      if (Math.abs(sp.speed) > 1e-4) anySpinning = true
      tmpReelRot.makeRotationZ(sp.phase * sp.mul + sp.bias)
      tmpReelMat.multiplyMatrices(sp.baseMatrix, tmpReelRot)
      reelInstanced.setMatrixAt(i, tmpReelMat)
    }
    reelInstanced.instanceMatrix.needsUpdate = true
    zoneGroup.add(reelInstanced)
    trackDisposable(reelInstanced)

    if (anySpinning) {
      let lastReelStopT = -1
      let lastReelDir = 0
      animators.push((u) => {
        if (u.reduced) return
        const dir = u.sideMix > 0.5 ? -1.35 : 1.0
        if (u.stopTime === lastReelStopT && dir === lastReelDir) return
        lastReelStopT = u.stopTime
        lastReelDir = dir
        for (let i = 0; i < reelSpecs.length; i++) {
          const sp = reelSpecs[i]!
          if (Math.abs(sp.speed) <= 1e-4) continue
          const ang = (sp.phase + u.stopTime * sp.speed * dir) * sp.mul + sp.bias
          tmpReelRot.makeRotationZ(ang)
          tmpReelMat.multiplyMatrices(sp.baseMatrix, tmpReelRot)
          reelInstanced.setMatrixAt(i, tmpReelMat)
        }
        reelInstanced.instanceMatrix.needsUpdate = true
      })
    }
  }

  let hasAnimatedOnce = false
  let wasDark = false
  let lastStopTime = -1
  let lastSideMix = -1

  return {
    update(u, lights, focusX, focusZ, viewW, viewH): void {
      const animNeed =
        !hasAnimatedOnce ||
        u.dark || wasDark ||
        u.stopTime !== lastStopTime ||
        Math.abs(u.sideMix - lastSideMix) > 1e-3 ||
        u.degauss > 1e-3

      if (animNeed && animators.length > 0) {
        hasAnimatedOnce = true
        wasDark = u.dark
        lastStopTime = u.stopTime
        lastSideMix = u.sideMix
        for (let i = 0; i < animators.length; i++) {
          animators[i]!(u)
        }
      }

      // Cull and push pulsing/Side-B-boosted zone lights using pre-allocated `lightPool` (0 allocations!).
      if (zoneLights.length > 0) {
        const halfW = viewW * 0.5 + 2
        const halfH = viewH * 0.5 + 2
        for (let i = 0; i < zoneLights.length; i++) {
          const defL = zoneLights[i]!
          const r = defL.r
          if (
            defL.x + r < focusX - halfW ||
            defL.x - r > focusX + halfW ||
            defL.y + r < focusZ - halfH ||
            defL.y - r > focusZ + halfH
          ) {
            continue
          }
          const out = lightPool[i]!
          let alpha = defL.a
          if (defL.pulseAmp && !u.reduced) {
            const hz = defL.pulseHz ?? 2.0
            const ph = defL.phase ?? 0
            alpha *= 1 + Math.sin(u.stopTime * hz * Math.PI * 2 + ph) * defL.pulseAmp
          }
          if (defL.sideBBoost !== undefined && u.sideMix > 1e-3) {
            alpha *= 1 + (defL.sideBBoost - 1) * u.sideMix
          }
          if (u.degauss > 1e-3) {
            alpha *= 1 + u.degauss * 0.25
          }
          out.a = alpha
          lights.push(out)
        }
      }
    },
    busy: () => busy.some(f => f()),
    dispose(): void {
      parent.remove(zoneGroup)
      for (let i = 0; i < disposables.length; i++) {
        disposables[i]!.dispose()
      }
      disposables.length = 0
      animators.length = 0
      zoneLights.length = 0
      lightPool.length = 0
      reelSpecs.length = 0
    },
  }
}
