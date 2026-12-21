/**
 * Eventyrland `papir`-inspired layered cut-paper terrain, scalloped sliding
 * paper water, 3D folded-cardboard buildings with pitched overhanging roofs,
 * extruded cliffs/matchbox room walls (with south-wall camera cutaway), and
 * upright die-cut 8-bit tile cutouts (trees, bushes, lamps, signs, furniture).
 *
 * Coordinate contract:
 *   1.0 3D unit = 1 game tile (TILE = 16 classic px)
 *   +X = East (col), +Z = South (row), +Y = Elevation (0 = base ground)
 */
import * as THREE from 'three'
import type { GameState, MapKind, MapState, TileChar, World } from '../../types'
import { TILE } from '../../types'
import { isRamp, mapInfo, terrainRise } from '../../engine/index'
import { LAB } from '../labTiles'
import { CLASSIC, realmLook } from '../looks'
import type { Light } from '../tiles'
import { makeCanvas } from '../sheet'
import {
  createPaperDepthMaterial,
  createPaperStandeeMaterial,
  createPaperSurfaceMaterial,
  PAPER_PALETTE,
} from './paperShader'
import {
  createPaperMapAtlas,
  CUTOUT_CELL_H,
  CUTOUT_CELL_W,
  CUTOUT_PAD_TOP,
  CUTOUT_PAD_X,
  TERRAIN_STEP_Y,
  TIER_Y,
  type BuildingBox,
  type PaperMapAtlas,
  type PaperTier,
} from './atlas8bit'

const T = TILE

/** Warm cream craft-paper core colours for folded edges, eaves & cut rims. */
const COL_PAPER_CORE = new THREE.Color('#f7f0db')
const COL_PAPER_EDGE_SHADE = new THREE.Color('#dfd3bc')
const COL_PAPER_WALL_CAP = new THREE.Color('#271c44')
const COL_PAPER_WALL_CAP_DUNE = new THREE.Color('#5a3e28')
const COL_PAPER_WALL_CAP_LAB = new THREE.Color('#182038')
const COL_PIER_WOOD = new THREE.Color('#5a3040')
const COL_PIT_WALL = new THREE.Color('#1a1230')
const COL_SHORE_BANK = new THREE.Color('#3e3262')
const COL_TERRAIN_SIDE = new THREE.Color('#4a3c70')
const COL_STAGE_APRON = new THREE.Color('#1e1532')
const COL_DOORMAT = new THREE.Color('#7a455a')

const isWallChar = (t: TileChar) => t === '#' || t === '%' || t === '^'
const isDoorChar = (t: TileChar) => t === 'L' || t === 'K' || t === 'X'

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

/** Deterministic fast hash in [0, 1) for subtle hand-placed paper-tree variation. */
function hash01(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Lightweight indexed BufferGeometry builder for merged craft-paper meshes. */
class MeshBuilder {
  readonly pos: number[] = []
  readonly norm: number[] = []
  readonly uv: number[] = []
  readonly col: number[] = []
  readonly idx: number[] = []
  private readonly withColors: boolean

  constructor(withColors = false) {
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

  /** Push a CCW quad (p0 -> p1 -> p2 -> p3). */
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

  /** Push a CCW triangle (p0 -> p1 -> p2). */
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

  /** Axis-aligned solid paper box (primarily for trim strips, eaves & sills). */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    topCol: THREE.Color,
    sideCol: THREE.Color = topCol,
  ): void {
    // Top (+Y)
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], [0, 1], [0, 0], [1, 0], [1, 1], topCol)
    // South (+Z)
    this.quad([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, 0, 1], [0, 1], [0, 0], [1, 0], [1, 1], topCol)
    // North (-Z)
    this.quad([x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [0, 0, -1], [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
    // East (+X)
    this.quad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
    // West (-X)
    this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], sideCol)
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
    geom.computeBoundingSphere()
    return geom
  }
}

/**
 * Procedural 8-bit scalloped cut-paper wave ribbon texture (Eventyrland `papir/land.ts`).
 * Features repeating semicircular paper arches along the top edge with a crisp 2 px cream
 * scissor-cut paper rim, bright pixel foam crest, and realm-matched 8-bit ocean blue paper.
 */
function createScallopWaveTexture(
  kind: MapKind,
  look: string | undefined,
  variant: 0 | 1,
): THREE.CanvasTexture {
  const W = 64
  const H = 24
  const canvas = makeCanvas(W, H)
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false

  const realm = realmLook(look)
  let baseHex = '#173e84'
  let deepHex = '#0d2660'
  let lightHex = '#2a62b8'
  let foamHex = '#7ce4ff'

  if (look === 'lab') {
    baseHex = LAB.coolant
    deepHex = LAB.coolantD
    lightHex = '#146e78'
    foamHex = LAB.coolantL
  } else if (realm && CLASSIC[realm]) {
    baseHex = CLASSIC[realm].water ?? baseHex
    deepHex = CLASSIC[realm].waterD ?? deepHex
    lightHex = CLASSIC[realm].bank ?? lightHex
    foamHex = CLASSIC[realm].foam ?? foamHex
  } else if (kind !== 'overworld') {
    baseHex = '#14266a'
    deepHex = '#0c1848'
    lightHex = '#23429a'
    foamHex = '#78dcff'
  }

  // Slight sheet-to-sheet tone step so adjacent strips read as distinct cut craft-paper layers.
  const bodyCol = variant === 0 ? baseHex : lightHex
  const shadeCol = variant === 0 ? deepHex : baseHex

  // Two semicircular scalloped arches across 64 px (each arch 32 px wide = 1.0 tile!).
  const archW = 32
  const rArch = 16
  for (let x = 0; x < W; x++) {
    const localX = ((x + variant * 16) % archW) - rArch + 0.5
    const norm = localX / rArch
    const h = Math.round(Math.sqrt(Math.max(0, 1 - norm * norm)) * 7.5)
    const topY = 9 - h // crest at y=1..2, trough at y=9

    // 2 px cream scissor-cut paper core along the scalloped crest!
    g.fillStyle = PAPER_PALETTE.coreHex
    g.fillRect(x, topY, 1, 2)

    // 1 px crisp foam accent tucked just below the cream paper cut edge.
    g.fillStyle = foamHex
    g.fillRect(x, topY + 2, 1, 1)

    // Craft-paper blue body descending to the strip foot.
    g.fillStyle = bodyCol
    g.fillRect(x, topY + 3, 1, H - (topY + 3))

    // Lower overlapping shadow band so each strip visibly casts shade on the next.
    g.fillStyle = shadeCol
    g.fillRect(x, H - 5, 1, 5)
  }

  // Subtle crisp 8-bit pixel shimmer dashes.
  g.fillStyle = foamHex
  for (let i = 0; i < 4; i++) {
    const sx = (i * 17 + variant * 7 + 4) % (W - 4)
    const sy = 12 + (i % 2) * 3
    g.fillRect(sx, sy, 3, 1)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

/**
 * Decal-free 16×16 repeating 8-bit classic roof shingle texture (matching `tiles.ts` lines 561-566)
 * for the rear north-facing roof slopes of folded-cardboard buildings so roof decals never duplicate on the back.
 */
function createRoofShingleTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(T, T)
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.fillStyle = '#8c2e72'
  g.fillRect(0, 0, T, T)
  for (let row = 0; row < 4; row++) {
    g.fillStyle = '#5a1c4c'
    g.fillRect(0, row * 4 + 3, T, 1)
    const off = row % 2 ? 2 : 0
    g.fillStyle = '#b8468f'
    for (let i = off; i < T; i += 4) g.fillRect(i, row * 4, 2, 1)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

/**
 * Module-level active terrain reference so `@paper-actors` can also import the
 * top-level `getGroundElevation` and `isExtrudedBuildingCell` helpers directly.
 */
let activeTerrain: PaperTerrain | null = null

export function getGroundElevation(tileX: number, tileY: number): number {
  return activeTerrain ? activeTerrain.getGroundElevation(tileX, tileY) : 0
}

export function isExtrudedBuildingCell(col: number, row: number): boolean {
  return activeTerrain ? activeTerrain.isExtrudedBuildingCell(col, row) : false
}

export interface PaperTerrain {
  readonly mapId: string
  readonly atlas: PaperMapAtlas | null
  /**
   * Sync terrain geometry & 8-bit textures to the current game state and frame.
   * Collects visible tile lights (lamps, windows, doorways, signs, chests) into `lights`.
   */
  sync(
    world: World,
    s: GameState,
    time: number,
    reduced: boolean,
    lights: Light[],
    night: number,
    cx: number,
    cy: number,
    vw: number,
    vh: number,
    k: number,
    poses?: number,
  ): void
  /** Exact 3D paper surface Y elevation at world tile coordinates `(tileX, tileY)`. */
  getGroundElevation(tileX: number, tileY: number): number
  /** True if `(col, row)` is part of an extruded 3D overworld building. */
  isExtrudedBuildingCell(col: number, row: number): boolean
  /** True if `(col, row)` is occupied by an extruded building, wall, or static tile cutout. */
  isTerrainOccupiedCell(col: number, row: number): boolean
  /** Release all Three.js geometries, materials, and textures. */
  dispose(): void
}

/**
 * Create the 3D Paper Theatre terrain controller mounted into `stage.terrainGroup`.
 */
export function createPaperTerrain(terrainGroup: THREE.Group): PaperTerrain {
  // Sub-groups so `k` (0 -> 1) smoothly collapses/raises 3D vertical relief cleanly.
  const groundRoot = new THREE.Group()
  groundRoot.name = 'paper-ground-root'
  const reliefRoot = new THREE.Group()
  reliefRoot.name = 'paper-relief-root'
  const waterRoot = new THREE.Group()
  waterRoot.name = 'paper-water-root'
  terrainGroup.add(waterRoot, groundRoot, reliefRoot)

  let atlas: PaperMapAtlas | null = null
  let currentMapId = ''
  let lastZoneKey = ''
  let lastMovingKey = ''
  let lastK = -1

  // Materials owned per map (disposed cleanly on map swap / dispose).
  let groundMat: THREE.MeshLambertMaterial | null = null
  let archMat: THREE.MeshLambertMaterial | null = null
  let roofShingleTex: THREE.CanvasTexture | null = null
  let roofBackMat: THREE.MeshLambertMaterial | null = null
  let trimMat: THREE.MeshLambertMaterial | null = null
  let cutoutMat: THREE.MeshLambertMaterial | null = null
  let cutoutDepthMat: THREE.MeshDepthMaterial | null = null
  let waveTexEven: THREE.CanvasTexture | null = null
  let waveTexOdd: THREE.CanvasTexture | null = null
  let waveMatEven: THREE.MeshLambertMaterial | null = null
  let waveMatOdd: THREE.MeshLambertMaterial | null = null

  // Meshes owned per map.
  let groundMesh: THREE.Mesh | null = null
  let groundRimMesh: THREE.Mesh | null = null
  let waterBaseMesh: THREE.Mesh | null = null
  let waveMeshEven: THREE.Mesh | null = null
  let waveMeshOdd: THREE.Mesh | null = null
  let buildingsMesh: THREE.Mesh | null = null
  let roofBackMesh: THREE.Mesh | null = null
  let buildingTrimMesh: THREE.Mesh | null = null
  let wallsMesh: THREE.Mesh | null = null
  let wallTrimMesh: THREE.Mesh | null = null
  let cutoutsMesh: THREE.Mesh | null = null

  function clearMesh(mesh: THREE.Mesh | null, parent: THREE.Group): null {
    if (mesh) {
      parent.remove(mesh)
      mesh.geometry.dispose()
    }
    return null
  }

  function disposeMapResources(): void {
    groundMesh = clearMesh(groundMesh, groundRoot)
    groundRimMesh = clearMesh(groundRimMesh, groundRoot)
    waterBaseMesh = clearMesh(waterBaseMesh, waterRoot)
    waveMeshEven = clearMesh(waveMeshEven, waterRoot)
    waveMeshOdd = clearMesh(waveMeshOdd, waterRoot)
    buildingsMesh = clearMesh(buildingsMesh, reliefRoot)
    roofBackMesh = clearMesh(roofBackMesh, reliefRoot)
    buildingTrimMesh = clearMesh(buildingTrimMesh, reliefRoot)
    wallsMesh = clearMesh(wallsMesh, reliefRoot)
    wallTrimMesh = clearMesh(wallTrimMesh, reliefRoot)
    cutoutsMesh = clearMesh(cutoutsMesh, reliefRoot)

    groundMat?.dispose()
    archMat?.dispose()
    roofBackMat?.dispose()
    roofShingleTex?.dispose()
    trimMat?.dispose()
    cutoutMat?.dispose()
    cutoutDepthMat?.dispose()
    waveMatEven?.dispose()
    waveMatOdd?.dispose()
    waveTexEven?.dispose()
    waveTexOdd?.dispose()
    atlas?.dispose()

    groundMat = null
    archMat = null
    roofBackMat = null
    roofShingleTex = null
    trimMat = null
    cutoutMat = null
    cutoutDepthMat = null
    waveMatEven = null
    waveMatOdd = null
    waveTexEven = null
    waveTexOdd = null
    atlas = null
    currentMapId = ''
    lastZoneKey = ''
    lastMovingKey = ''
  }

  /** Helper: UV coordinates in `atlas` textures for tile corner `(tx, ty)` (flipY = true). */
  function mapUV(a: PaperMapAtlas, tx: number, ty: number): [number, number] {
    return [tx / a.cols, 1 - ty / a.rows]
  }

  /**
   * Build the stepped craft-paper ground sheets, folded step-edge cream rims,
   * shoreline banks, dark paper pits, Lumenby ramps/benches, and scalloped water strips.
   */
  function buildGroundAndWater(a: PaperMapAtlas, m: MapState): void {
    groundMesh = clearMesh(groundMesh, groundRoot)
    groundRimMesh = clearMesh(groundRimMesh, groundRoot)
    waterBaseMesh = clearMesh(waterBaseMesh, waterRoot)
    waveMeshEven = clearMesh(waveMeshEven, waterRoot)
    waveMeshOdd = clearMesh(waveMeshOdd, waterRoot)

    const cols = a.cols
    const rows = a.rows
    const groundB = new MeshBuilder(false)
    const rimB = new MeshBuilder(true)
    const waterBaseB = new MeshBuilder(false)
    const waveEvenB = new MeshBuilder(false)
    const waveOddB = new MeshBuilder(false)

    const tierAt = (x: number, y: number): PaperTier => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return a.kind === 'overworld' ? 'grass' : 'wall'
      return a.tiers[y * cols + x]!
    }
    const elevAt = (x: number, y: number): number => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return TIER_Y.grass
      return a.elevations[y * cols + x]!
    }

    /** Emit a stepped craft-paper vertical edge skirt with cream scissor-cut lip between `yHi` and `yLo`. */
    const emitStepSkirt = (
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      nx: number,
      nz: number,
      yHi: number,
      yLo: number,
      tierHi: PaperTier,
      tierLo: PaperTier,
      tileHi: TileChar,
    ) => {
      const drop = yHi - yLo
      if (drop <= 0.005) return
      const isEW = Math.abs(nx) > 0.5
      const lipCol = isEW ? COL_PAPER_EDGE_SHADE : COL_PAPER_CORE
      const lipH = Math.min(drop, 0.032)
      const yLipBot = yHi - lipH

      // Top cream scissor-cut paper thickness edge.
      rimB.quad(
        [x0, yHi, z0],
        [x0, yLipBot, z0],
        [x1, yLipBot, z1],
        [x1, yHi, z1],
        [nx, 0, nz],
        [0, 1],
        [0, 0],
        [1, 0],
        [1, 1],
        lipCol,
      )

      // Deeper card drop (pier deck, shoreline bank, chasm wall, or raised terrain cliff).
      if (yLipBot > yLo + 0.005) {
        const lowerCol =
          tileHi === '=' ? COL_PIER_WOOD
            : tierLo === 'pit' ? COL_PIT_WALL
              : tierLo === 'water' ? COL_SHORE_BANK
                : COL_TERRAIN_SIDE
        rimB.quad(
          [x0, yLipBot, z0],
          [x0, yLo, z0],
          [x1, yLo, z1],
          [x1, yLipBot, z1],
          [nx, 0, nz],
          [0, 1],
          [0, 0],
          [1, 0],
          [1, 1],
          lowerCol,
        )
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x
        const t = m.tiles[idx]!
        const tier = a.tiers[idx]!
        const elev = a.elevations[idx]!
        const uvNW = mapUV(a, x, y)
        const uvSW = mapUV(a, x, y + 1)
        const uvSE = mapUV(a, x + 1, y + 1)
        const uvNE = mapUV(a, x + 1, y)

        // 1. Recessed water sheet & scalloped layered cut-paper wave strips (also under '=' pier/bridge!).
        if (tier === 'water' || t === '=') {
          const wy = TIER_Y.water - 0.02
          waterBaseB.quad(
            [x, wy, y],
            [x, wy, y + 1],
            [x + 1, wy, y + 1],
            [x + 1, wy, y],
            [0, 1, 0],
            uvNW,
            uvSW,
            uvSE,
            uvNE,
          )
          // Two staggered horizontal scalloped cut-paper wave ribbons per water tile row!
          // Tilted toward the south camera so the overlapping scalloped paper arches read in 3D.
          for (let sub = 0; sub < 2; sub++) {
            const zFoot = y + 0.32 + sub * 0.5
            const zTop = zFoot - 0.14
            const yFoot = TIER_Y.water - 0.03
            const yTop = TIER_Y.water + 0.11 + sub * 0.015
            const target = ((y * 2 + sub) & 1) === 0 ? waveEvenB : waveOddB
            const uStart = x * 0.5
            const uEnd = (x + 1) * 0.5
            // Normal tilted slightly up and south (+Y, +Z).
            target.quad(
              [x, yTop, zTop],
              [x, yFoot, zFoot],
              [x + 1, yFoot, zFoot],
              [x + 1, yTop, zTop],
              [0, 0.58, 0.81],
              [uStart, 1],
              [uStart, 0],
              [uEnd, 0],
              [uEnd, 1],
            )
          }
          if (tier === 'water') continue
        }

        // 2. Terrain ramp slopes (Lumenby etc.).
        if (m.terrain && isRamp(t)) {
          const rise = Math.max(0, terrainRise(m, x, y))
          const loY = TIER_Y.floor + rise * TERRAIN_STEP_Y
          const hiY = loY + TERRAIN_STEP_Y
          const yNW = t === 'ж' || t === 'й' ? hiY : loY
          const yNE = t === 'ж' || t === 'и' ? hiY : loY
          const ySE = t === 'з' || t === 'и' ? hiY : loY
          const ySW = t === 'з' || t === 'й' ? hiY : loY
          const n: [number, number, number] =
            t === 'ж' ? [0, 0.8, 0.6]
              : t === 'з' ? [0, 0.8, -0.6]
                : t === 'и' ? [-0.6, 0.8, 0]
                  : [0.6, 0.8, 0]
          groundB.quad(
            [x, yNW, y],
            [x, ySW, y + 1],
            [x + 1, ySE, y + 1],
            [x + 1, yNE, y],
            n,
            uvNW,
            uvSW,
            uvSE,
            uvNE,
          )
          // Triangular side skirts on ramps so they look like folded cardboard wedges.
          if (ySW > loY || ySE > loY) {
            rimB.quad(
              [x, ySW, y + 1],
              [x, loY, y + 1],
              [x + 1, loY, y + 1],
              [x + 1, ySE, y + 1],
              [0, 0, 1],
              [0, 1],
              [0, 0],
              [1, 0],
              [1, 1],
              COL_TERRAIN_SIDE,
            )
          }
          continue
        }

        // 3. Regular stepped craft-paper ground tile (skip full-opaque base under solid walls).
        if (tier !== 'wall') {
          groundB.quad(
            [x, elev, y],
            [x, elev, y + 1],
            [x + 1, elev, y + 1],
            [x + 1, elev, y],
            [0, 1, 0],
            uvNW,
            uvSW,
            uvSE,
            uvNE,
          )

          // Emit crisp cream cut-paper step edges wherever this sheet sits higher than a neighbour!
          const sElev = elevAt(x, y + 1)
          const sTier = tierAt(x, y + 1)
          if (elev > sElev + 0.005 && sTier !== 'wall') {
            emitStepSkirt(x, y + 1, x + 1, y + 1, 0, 1, elev, sElev, tier, sTier, t)
          }
          const nElev = elevAt(x, y - 1)
          const nTier = tierAt(x, y - 1)
          if (elev > nElev + 0.005 && nTier !== 'wall') {
            emitStepSkirt(x + 1, y, x, y, 0, -1, elev, nElev, tier, nTier, t)
          }
          const eElev = elevAt(x + 1, y)
          const eTier = tierAt(x + 1, y)
          if (elev > eElev + 0.005 && eTier !== 'wall') {
            emitStepSkirt(x + 1, y + 1, x + 1, y, 1, 0, elev, eElev, tier, eTier, t)
          }
          const wElev = elevAt(x - 1, y)
          const wTier = tierAt(x - 1, y)
          if (elev > wElev + 0.005 && wTier !== 'wall') {
            emitStepSkirt(x, y, x, y + 1, -1, 0, elev, wElev, tier, wTier, t)
          }

          // Pier / bridge wooden pilings under '=' tiles over water!
          if (t === '=' && (x + y) % 2 === 0) {
            rimB.box(x + 0.08, TIER_Y.water - 0.06, y + 0.08, x + 0.22, elev - 0.01, y + 0.22, COL_PIER_WOOD)
            rimB.box(x + 0.78, TIER_Y.water - 0.06, y + 0.08, x + 0.92, elev - 0.01, y + 0.22, COL_PIER_WOOD)
          }
        }
      }
    }

    // Thick cardboard stage apron around the outer map edges so the diorama has solid base depth.
    const apronBot = -0.65
    rimB.quad([0, 0.05, rows], [0, apronBot, rows], [cols, apronBot, rows], [cols, 0.05, rows], [0, 0, 1], [0, 1], [0, 0], [1, 0], [1, 1], COL_STAGE_APRON)
    rimB.quad([cols, 0.05, rows], [cols, apronBot, rows], [cols, apronBot, 0], [cols, 0.05, 0], [1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], COL_STAGE_APRON)
    rimB.quad([0, 0.05, 0], [0, apronBot, 0], [0, apronBot, rows], [0, 0.05, rows], [-1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], COL_STAGE_APRON)

    if (!groundB.empty && groundMat) {
      groundMesh = new THREE.Mesh(groundB.build(), groundMat)
      groundMesh.name = 'paper-ground-sheets'
      groundMesh.castShadow = true
      groundMesh.receiveShadow = true
      groundRoot.add(groundMesh)
    }

    if (!rimB.empty && trimMat) {
      groundRimMesh = new THREE.Mesh(rimB.build(), trimMat)
      groundRimMesh.name = 'paper-ground-rims'
      groundRimMesh.castShadow = true
      groundRimMesh.receiveShadow = true
      groundRoot.add(groundRimMesh)
    }

    if (!waterBaseB.empty && groundMat) {
      waterBaseMesh = new THREE.Mesh(waterBaseB.build(), groundMat)
      waterBaseMesh.name = 'paper-water-base'
      waterBaseMesh.receiveShadow = true
      waterRoot.add(waterBaseMesh)
    }

    if (!waveEvenB.empty && waveMatEven) {
      waveMeshEven = new THREE.Mesh(waveEvenB.build(), waveMatEven)
      waveMeshEven.name = 'paper-waves-even'
      waveMeshEven.receiveShadow = true
      waterRoot.add(waveMeshEven)
    }

    if (!waveOddB.empty && waveMatOdd) {
      waveMeshOdd = new THREE.Mesh(waveOddB.build(), waveMatOdd)
      waveMeshOdd.name = 'paper-waves-odd'
      waveMeshOdd.receiveShadow = true
      waterRoot.add(waveMeshOdd)
    }
  }

  /**
   * Build 3D folded-cardboard buildings for overworld maps (`PETTER HAREIM`,
   * `LIBRARY`, `ARCADE`, `VIP`, `SLEEPER_` newsstand, Keeper's Hut, Night Market Shop).
   */
  function buildBuildings(a: PaperMapAtlas): void {
    buildingsMesh = clearMesh(buildingsMesh, reliefRoot)
    roofBackMesh = clearMesh(roofBackMesh, reliefRoot)
    buildingTrimMesh = clearMesh(buildingTrimMesh, reliefRoot)
    if (a.buildings.length === 0) return

    const meshB = new MeshBuilder(false)
    const roofBackB = new MeshBuilder(false)
    const trimB = new MeshBuilder(true)

    for (const b of a.buildings) {
      emitFoldedBuilding(a, b, meshB, roofBackB, trimB)
    }

    if (!meshB.empty && archMat) {
      buildingsMesh = new THREE.Mesh(meshB.build(), archMat)
      buildingsMesh.name = 'paper-buildings'
      buildingsMesh.castShadow = true
      buildingsMesh.receiveShadow = true
      reliefRoot.add(buildingsMesh)
    }

    if (!roofBackB.empty && roofBackMat) {
      roofBackMesh = new THREE.Mesh(roofBackB.build(), roofBackMat)
      roofBackMesh.name = 'paper-roof-backs'
      roofBackMesh.castShadow = true
      roofBackMesh.receiveShadow = true
      reliefRoot.add(roofBackMesh)
    }

    if (!trimB.empty && trimMat) {
      buildingTrimMesh = new THREE.Mesh(trimB.build(), trimMat)
      buildingTrimMesh.name = 'paper-building-trim'
      buildingTrimMesh.castShadow = true
      buildingTrimMesh.receiveShadow = true
      reliefRoot.add(buildingTrimMesh)
    }
  }

  function emitFoldedBuilding(
    a: PaperMapAtlas,
    b: BuildingBox,
    meshB: MeshBuilder,
    roofBackB: MeshBuilder,
    trimB: MeshBuilder,
  ): void {
    const x0 = b.x0
    const x1 = b.x1 + 1
    const z0 = b.y0
    const z1 = b.y1 + 1
    const depth = z1 - z0
    const yBase = 0.0
    const yWall = 1.72

    // 1. South front facade (+Z): exact classic 2-row wall pixels (windows, neon sign M, doorway D!).
    const uvWallTL = mapUV(a, b.x0, b.wallTopRow)
    const uvWallBL = mapUV(a, b.x0, b.y1 + 1)
    const uvWallBR = mapUV(a, b.x1 + 1, b.y1 + 1)
    const uvWallTR = mapUV(a, b.x1 + 1, b.wallTopRow)
    meshB.quad(
      [x0, yWall, z1],
      [x0, yBase, z1],
      [x1, yBase, z1],
      [x1, yWall, z1],
      [0, 0, 1],
      uvWallTL,
      uvWallBL,
      uvWallBR,
      uvWallTR,
    )

    // Side-wall clean texture strip sampled from the leftmost / rightmost wall column (no windows).
    const uvSideL0 = mapUV(a, b.x0 + 0.06, b.wallTopRow)
    const uvSideL1 = mapUV(a, b.x0 + 0.38, b.y1 + 1)
    const uvSideR0 = mapUV(a, b.x1 + 0.62, b.wallTopRow)
    const uvSideR1 = mapUV(a, b.x1 + 0.94, b.y1 + 1)

    // West side wall (-X)
    meshB.quad(
      [x0, yWall, z0],
      [x0, yBase, z0],
      [x0, yBase, z1],
      [x0, yWall, z1],
      [-1, 0, 0],
      [uvSideL0[0], uvSideL0[1]],
      [uvSideL0[0], uvSideL1[1]],
      [uvSideL1[0], uvSideL1[1]],
      [uvSideL1[0], uvSideL0[1]],
    )
    // East side wall (+X)
    meshB.quad(
      [x1, yWall, z1],
      [x1, yBase, z1],
      [x1, yBase, z0],
      [x1, yWall, z0],
      [1, 0, 0],
      [uvSideR0[0], uvSideR0[1]],
      [uvSideR0[0], uvSideR1[1]],
      [uvSideR1[0], uvSideR1[1]],
      [uvSideR1[0], uvSideR0[1]],
    )
    // North back wall (-Z) for solid shadow casting
    meshB.quad(
      [x1, yWall, z0],
      [x1, yBase, z0],
      [x0, yBase, z0],
      [x0, yWall, z0],
      [0, 0, -1],
      [uvSideR0[0], uvSideR0[1]],
      [uvSideR0[0], uvSideR1[1]],
      [uvSideL0[0], uvSideL1[1]],
      [uvSideL0[0], uvSideL0[1]],
    )

    // 2. Pitched folded-cardboard roof with overhanging cream craft-paper eaves!
    const eaveX = 0.12
    const eaveS = 0.14
    const eaveN = 0.1
    const rx0 = x0 - eaveX
    const rx1 = x1 + eaveX
    const zEaveS = z1 + eaveS
    const zEaveN = z0 - eaveN

    if (b.roofRows >= 1 && depth >= 3) {
      // Position the roof ridge so the front south-facing slope holds the exact classic roof rows + decals
      // at near-1:1 aspect ratio, angled smoothly toward the 50° camera!
      const frontSpan = Math.min(depth - 0.45, b.roofRows + 0.35)
      const zRidge = zEaveS - frontSpan
      const yPitch = Math.min(0.84, 0.4 + b.roofRows * 0.11)
      const yRidge = yWall + yPitch

      // Front sloped roof normal (+Y, +Z)
      const fLen = Math.hypot(frontSpan, yPitch) || 1
      const nFront: [number, number, number] = [0, frontSpan / fLen, yPitch / fLen]

      // Exact classic roof + decals UVs (`y0 .. y0 + roofRows`, e.g. PETTER HAREIM, PHAREIM.NO, LIBRARY, ARCADE, VIP, SLEEPER_!).
      const uvRoofNW = mapUV(a, b.x0, b.y0)
      const uvRoofSW = mapUV(a, b.x0, b.y0 + b.roofRows)
      const uvRoofSE = mapUV(a, b.x1 + 1, b.y0 + b.roofRows)
      const uvRoofNE = mapUV(a, b.x1 + 1, b.y0)

      meshB.quad(
        [rx0, yRidge, zRidge],
        [rx0, yWall, zEaveS],
        [rx1, yWall, zEaveS],
        [rx1, yRidge, zRidge],
        nFront,
        uvRoofNW,
        uvRoofSW,
        uvRoofSE,
        uvRoofNE,
      )

      // Back sloped roof: decal-free repeating 8-bit classic shingles so roof lettering
      // (`PETTER HAREIM`, `LIBRARY`, `ARCADE`, `VIP`, `SLEEPER_`) appears strictly on the front slope.
      const backSpan = Math.max(0.25, zRidge - zEaveN)
      const bLen = Math.hypot(backSpan, yPitch) || 1
      const nBack: [number, number, number] = [0, backSpan / bLen, -yPitch / bLen]
      const tileW = rx1 - rx0
      roofBackB.quad(
        [rx0, yWall, zEaveN],
        [rx0, yRidge, zRidge],
        [rx1, yRidge, zRidge],
        [rx1, yWall, zEaveN],
        nBack,
        [0, 0],
        [0, backSpan],
        [tileW, backSpan],
        [tileW, 0],
      )

      // Folded triangular gable ends on West (-X) and East (+X).
      meshB.tri(
        [x0, yRidge, zRidge],
        [x0, yWall, z0],
        [x0, yWall, z1],
        [-1, 0, 0],
        [uvSideL0[0], uvSideL0[1]],
        [uvSideL0[0], uvSideL1[1]],
        [uvSideL1[0], uvSideL1[1]],
      )
      meshB.tri(
        [x1, yRidge, zRidge],
        [x1, yWall, z1],
        [x1, yWall, z0],
        [1, 0, 0],
        [uvSideR0[0], uvSideR0[1]],
        [uvSideR0[0], uvSideR1[1]],
        [uvSideR1[0], uvSideR1[1]],
      )

      // Cream scissor-cut paper fascia along the south eave overhang + folded ridge crease!
      const trimT = 0.055
      trimB.box(rx0, yWall - trimT, zEaveS - 0.03, rx1, yWall + 0.015, zEaveS + 0.025, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
      // Folded ridge crease strip
      trimB.box(rx0, yRidge - 0.015, zRidge - 0.03, rx1, yRidge + 0.03, zRidge + 0.03, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
      // West & East gable rake cream paper edge strips (front slope)
      const rakeT = 0.045
      trimB.quad(
        [rx0 - rakeT, yRidge + 0.02, zRidge],
        [rx0 - rakeT, yWall + 0.01, zEaveS],
        [rx0 + 0.01, yWall + 0.01, zEaveS],
        [rx0 + 0.01, yRidge + 0.02, zRidge],
        nFront,
        [0, 1],
        [0, 0],
        [1, 0],
        [1, 1],
        COL_PAPER_CORE,
      )
      trimB.quad(
        [rx1 - 0.01, yRidge + 0.02, zRidge],
        [rx1 - 0.01, yWall + 0.01, zEaveS],
        [rx1 + rakeT, yWall + 0.01, zEaveS],
        [rx1 + rakeT, yRidge + 0.02, zRidge],
        nFront,
        [0, 1],
        [0, 0],
        [1, 0],
        [1, 1],
        COL_PAPER_CORE,
      )
    } else {
      // Flat fallback folded-paper box roof for any shallow 1–2 row structure.
      const uvNW = mapUV(a, b.x0, b.y0)
      const uvSW = mapUV(a, b.x0, b.y1 + 1)
      const uvSE = mapUV(a, b.x1 + 1, b.y1 + 1)
      const uvNE = mapUV(a, b.x1 + 1, b.y0)
      meshB.quad(
        [rx0, yWall, zEaveN],
        [rx0, yWall, zEaveS],
        [rx1, yWall, zEaveS],
        [rx1, yWall, zEaveN],
        [0, 1, 0],
        uvNW,
        uvSW,
        uvSE,
        uvNE,
      )
      trimB.box(rx0, yWall - 0.05, zEaveS - 0.03, rx1, yWall + 0.015, zEaveS + 0.025, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
    }

    // Subtle folded-paper corner seam strips + welcome doorstep cards in front of doors.
    trimB.box(x0 - 0.015, yBase, z1 - 0.015, x0 + 0.025, yWall, z1 + 0.02, COL_PAPER_EDGE_SHADE)
    trimB.box(x1 - 0.025, yBase, z1 - 0.015, x1 + 0.015, yWall, z1 + 0.02, COL_PAPER_EDGE_SHADE)

    for (const dc of b.doorCols) {
      trimB.box(dc + 0.1, 0.05, z1, dc + 0.9, 0.085, z1 + 0.24, COL_DOORMAT, COL_PAPER_CORE)
    }
  }

  /**
   * Build extruded 3D folded-card cliffs, dungeon walls, and open-front matchbox
   * interior room walls (keeping the south perimeter wall low at Y = 0.24 so the
   * 50° camera always has a crystal-clear sightline into every room!).
   */
  function buildWalls(a: PaperMapAtlas, s: GameState): void {
    wallsMesh = clearMesh(wallsMesh, reliefRoot)
    wallTrimMesh = clearMesh(wallTrimMesh, reliefRoot)

    const m = s.map
    const cols = a.cols
    const rows = a.rows
    const wallB = new MeshBuilder(false)
    const trimB = new MeshBuilder(true)

    const isInterior = a.kind === 'interior'
    const isDungeon = a.kind === 'dungeon'
    const fullH = isInterior ? 1.48 : 1.16
    const cutawayH = 0.24
    const capCol =
      a.look === 'dune' ? COL_PAPER_WALL_CAP_DUNE
        : a.look === 'lab' ? COL_PAPER_WALL_CAP_LAB
          : COL_PAPER_WALL_CAP

    // Determine active dungeon room south row so its south perimeter stays cutaway.
    const zSouth = isDungeon ? s.zone.y + s.zone.h - 1 : -1

    const isWallAt = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return false
      return a.wallMask[y * cols + x] === 1
    }

    const wallHeightAt = (x: number, y: number): number => {
      if (!isWallAt(x, y)) return 0
      if (isInterior && y === rows - 1) return cutawayH
      if (isDungeon) {
        if (y === rows - 1) return cutawayH
        if (y === zSouth && x >= s.zone.x && x < s.zone.x + s.zone.w) {
          // Cutaway the south wall of the active dungeon room so camera sightline is never blocked.
          return cutawayH
        }
      }
      return fullH
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!isWallAt(x, y)) continue
        const h = wallHeightAt(x, y)
        const t = m.tiles[y * cols + x]!
        const below = y + 1 < rows ? m.tiles[(y + 1) * cols + x]! : '#'
        const isClassicFace =
          !isWallChar(below) && !(isDungeon && (below === 'L' || below === 'K'))
          || isDoorChar(t)
          || t === 'D'

        const uvNW = mapUV(a, x, y)
        const uvSW = mapUV(a, x, y + 1)
        const uvSE = mapUV(a, x + 1, y + 1)
        const uvNE = mapUV(a, x + 1, y)

        const hS = wallHeightAt(x, y + 1)
        const hN = wallHeightAt(x, y - 1)
        const hE = wallHeightAt(x + 1, y)
        const hW = wallHeightAt(x - 1, y)

        // 1. Top face (+Y):
        // On classic wall-top tiles (plateau / dressed dungeon stone), map the authentic classic top texture;
        // on single-row face walls (like interior north walls carrying pictures/decals) or low cutaways,
        // use clean dark matchbox folded-cardboard top cap + cream scissor-cut rim!
        if (!isClassicFace && h > cutawayH + 0.05) {
          wallB.quad(
            [x, h, y],
            [x, h, y + 1],
            [x + 1, h, y + 1],
            [x + 1, h, y],
            [0, 1, 0],
            uvNW,
            uvSW,
            uvSE,
            uvNE,
          )
        } else {
          trimB.quad(
            [x, h, y],
            [x, h, y + 1],
            [x + 1, h, y + 1],
            [x + 1, h, y],
            [0, 1, 0],
            [0, 1],
            [0, 0],
            [1, 0],
            [1, 1],
            capCol,
          )
        }

        // Cream scissor-cut top edge rim along exposed wall tops.
        const rimT = 0.04
        if (hS < h) {
          trimB.box(x, h - 0.025, y + 1 - rimT, x + 1, h + 0.012, y + 1 + 0.01, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
        }
        if (hN < h && (isInterior || isDungeon)) {
          trimB.box(x, h - 0.025, y - 0.01, x + 1, h + 0.012, y + rimT, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
        }
        if (hW < h) {
          trimB.box(x - 0.01, h - 0.025, y, x + rimT, h + 0.012, y + 1, COL_PAPER_EDGE_SHADE)
        }
        if (hE < h) {
          trimB.box(x + 1 - rimT, h - 0.025, y, x + 1 + 0.01, h + 0.012, y + 1, COL_PAPER_EDGE_SHADE)
        }

        // 2. South vertical face (+Z): carries classic bricks, rock strata, framed pictures '^',
        //    neon dungeon strips, and north-wall decals (`VIP LOUNGE`, `BAR`, `LIBRARY`)!
        if (hS < h) {
          const yBot = hS
          if (h <= cutawayH + 0.05) {
            trimB.quad(
              [x, h, y + 1],
              [x, yBot, y + 1],
              [x + 1, yBot, y + 1],
              [x + 1, h, y + 1],
              [0, 0, 1],
              [0, 1],
              [0, 0],
              [1, 0],
              [1, 1],
              capCol,
            )
          } else {
            wallB.quad(
              [x, h, y + 1],
              [x, yBot, y + 1],
              [x + 1, yBot, y + 1],
              [x + 1, h, y + 1],
              [0, 0, 1],
              uvNW,
              uvSW,
              uvSE,
              uvNE,
            )
          }
        }

        // 3. North vertical face (-Z) when exposed (e.g. freestanding cliff/wall or cutaway sill interior edge).
        if (hN < h) {
          const yBot = hN
          trimB.quad(
            [x + 1, h, y],
            [x + 1, yBot, y],
            [x, yBot, y],
            [x, h, y],
            [0, 0, -1],
            [0, 1],
            [0, 0],
            [1, 0],
            [1, 1],
            capCol,
          )
        }

        // 4. East (+X) and West (-X) folded paper side returns.
        if (hE < h) {
          const yBot = hE
          wallB.quad(
            [x + 1, h, y + 1],
            [x + 1, yBot, y + 1],
            [x + 1, yBot, y],
            [x + 1, h, y],
            [1, 0, 0],
            uvNE,
            uvSE,
            uvSW,
            uvNW,
          )
        }
        if (hW < h) {
          const yBot = hW
          wallB.quad(
            [x, h, y],
            [x, yBot, y],
            [x, yBot, y + 1],
            [x, h, y + 1],
            [-1, 0, 0],
            uvNW,
            uvSW,
            uvSE,
            uvNE,
          )
        }
      }
    }

    if (!wallB.empty && archMat) {
      wallsMesh = new THREE.Mesh(wallB.build(), archMat)
      wallsMesh.name = 'paper-walls'
      wallsMesh.castShadow = true
      wallsMesh.receiveShadow = true
      reliefRoot.add(wallsMesh)
    }

    if (!trimB.empty && trimMat) {
      wallTrimMesh = new THREE.Mesh(trimB.build(), trimMat)
      wallTrimMesh.name = 'paper-wall-trim'
      wallTrimMesh.castShadow = true
      wallTrimMesh.receiveShadow = true
      reliefRoot.add(wallTrimMesh)
    }
  }

  /**
   * Build the single merged mesh of upright die-cut 8-bit paper tile cutouts
   * (trees, bushes, lamps, tiki torches, signs, gravestones, fences, velvet ropes,
   * bookshelves, sofas, desks, potted plants, counters, chests, crystals, pillars).
   */
  function buildTileCutouts(a: PaperMapAtlas, m: MapState): void {
    cutoutsMesh = clearMesh(cutoutsMesh, reliefRoot)
    if (a.cutouts.length === 0 || !cutoutMat) return

    const cutB = new MeshBuilder(false)
    const moving = m.moving

    // Slight backward lean (~10°) so upright paper cutouts face the 50° theatre camera crisply.
    const tiltRad = (10 * Math.PI) / 180
    const sinT = Math.sin(tiltRad)
    const cosT = Math.cos(tiltRad)
    const ny = sinT
    const nz = cosT

    const cellWUnits = CUTOUT_CELL_W / T // 1.5 tiles
    const cellHUnits = CUTOUT_CELL_H / T // 2.0 tiles
    // In a 32-px cutout cell, tile pixels occupy py = CUTOUT_PAD_TOP .. CUTOUT_PAD_TOP + 15 (13..28).
    // Anchor the tile bottom (py = 29, including 1 px cream lip) cleanly on `groundY`.
    const bottomPadUnits = (CUTOUT_CELL_H - (CUTOUT_PAD_TOP + T + 1)) / T

    for (const inst of a.cutouts) {
      if (inst.hideWhenMoving && moving.some(mv => mv.tx === inst.col && mv.ty === inst.row)) {
        continue
      }

      const slot = inst.slot
      const cx = inst.col + 0.5
      const cz = inst.row + 0.62
      const groundY = a.getGroundElevation(inst.col + 0.5, inst.row + 0.5)

      let xLeft = cx - cellWUnits * 0.5
      let xRight = cx + cellWUnits * 0.5
      let u0 = slot.u0
      let u1 = slot.u1

      // Continuous horizontal furniture/fence runs trim their inner pad so adjacent tiles meet seamlessly!
      if (slot.flushEdges) {
        const atL = inst.col > 0 && m.tiles[inst.row * a.cols + (inst.col - 1)] === inst.tile
        const atR = inst.col + 1 < a.cols && m.tiles[inst.row * a.cols + (inst.col + 1)] === inst.tile
        if (atL) {
          xLeft = inst.col
          u0 = (slot.ax + CUTOUT_PAD_X) / a.cutoutWidth
        }
        if (atR) {
          xRight = inst.col + 1
          u1 = (slot.ax + CUTOUT_PAD_X + T) / a.cutoutWidth
        }
      }

      // Subtle hand-placed paper stagger on forest trees so woods look lush and layered.
      let zOff = 0
      let yaw = 0
      if (inst.tile === 'T') {
        zOff = (hash01(inst.col, inst.row, 11) - 0.5) * 0.16
        yaw = (hash01(inst.col, inst.row, 23) - 0.5) * 0.14
      }

      const hTotal = cellHUnits * slot.scaleH
      const yBot = groundY - bottomPadUnits * slot.scaleH
      const yTop = yBot + hTotal * cosT
      const zBot = cz + zOff
      const zTop = zBot - hTotal * sinT

      const halfW = (xRight - xLeft) * 0.5
      const midX = (xLeft + xRight) * 0.5
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)

      const lx = midX - halfW * cy
      const rx = midX + halfW * cy
      const lzOff = halfW * sy
      const rzOff = -halfW * sy

      cutB.quad(
        [lx, yTop, zTop + lzOff],
        [lx, yBot, zBot + lzOff],
        [rx, yBot, zBot + rzOff],
        [rx, yTop, zTop + rzOff],
        [sy * nz, ny, cy * nz],
        [u0, slot.v1],
        [u0, slot.v0],
        [u1, slot.v0],
        [u1, slot.v1],
      )
    }

    if (!cutB.empty) {
      cutoutsMesh = new THREE.Mesh(cutB.build(), cutoutMat)
      cutoutsMesh.name = 'paper-tile-cutouts'
      cutoutsMesh.castShadow = true
      cutoutsMesh.receiveShadow = true
      if (cutoutDepthMat) cutoutsMesh.customDepthMaterial = cutoutDepthMat
      reliefRoot.add(cutoutsMesh)
    }
  }

  /** Initialize all textures, materials, and 3D paper meshes for a newly entered map. */
  function initMap(world: World, s: GameState): void {
    disposeMapResources()

    const a = createPaperMapAtlas(world, s)
    atlas = a
    currentMapId = s.map.id

    groundMat = createPaperSurfaceMaterial({
      map: a.groundTexture,
      fibreScale: 2.8,
      fibreStrength: 0.9,
      cutEdge: 0.25,
      bumpScale: 0.01,
    })

    archMat = createPaperSurfaceMaterial({
      map: a.archTexture,
      emissiveMap: a.emissiveTexture,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      emissiveBoost: 1.15,
      fibreScale: 2.2,
      fibreStrength: 0.85,
      cutEdge: 0.35,
      bumpScale: 0.012,
    })

    roofShingleTex = createRoofShingleTexture()
    roofBackMat = createPaperSurfaceMaterial({
      map: roofShingleTex,
      fibreScale: 2.2,
      fibreStrength: 0.85,
      cutEdge: 0.3,
      bumpScale: 0.012,
    })

    trimMat = createPaperSurfaceMaterial({
      vertexColors: true,
      fibreScale: 2.0,
      fibreStrength: 0.75,
      cutEdge: 0.45,
      bumpScale: 0.008,
    })

    cutoutMat = createPaperStandeeMaterial({
      map: a.cutoutTexture,
      emissiveMap: a.cutoutEmissiveTexture,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      emissiveBoost: 1.15,
      alphaTest: 0.5,
      fibreScale: 1.6,
      fibreStrength: 0.75,
      cutEdge: 0.4,
      wobble: 0.3,
      side: THREE.DoubleSide,
    })

    cutoutDepthMat = createPaperDepthMaterial(a.cutoutTexture, 0.5, 0.3)

    waveTexEven = createScallopWaveTexture(a.kind, a.look, 0)
    waveTexOdd = createScallopWaveTexture(a.kind, a.look, 1)

    waveMatEven = createPaperSurfaceMaterial({
      map: waveTexEven,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      fibreScale: 2.0,
      fibreStrength: 0.85,
      cutEdge: 0.5,
      bumpScale: 0.008,
    })
    waveMatOdd = createPaperSurfaceMaterial({
      map: waveTexOdd,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      fibreScale: 2.0,
      fibreStrength: 0.85,
      cutEdge: 0.5,
      bumpScale: 0.008,
    })

    buildGroundAndWater(a, s.map)
    buildBuildings(a)
    buildWalls(a, s)
    buildTileCutouts(a, s.map)

    lastZoneKey = a.kind === 'dungeon' ? `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}` : ''
    lastMovingKey = s.map.moving.map(mv => `${mv.tx},${mv.ty}`).join(';')
    lastK = -1
  }

  const terrain: PaperTerrain = {
    get mapId() {
      return currentMapId
    },
    get atlas() {
      return atlas
    },
    sync(
      world: World,
      s: GameState,
      time: number,
      reduced: boolean,
      lights: Light[],
      night: number,
      cx: number,
      cy: number,
      vw: number,
      vh: number,
      k: number,
      poses = 12,
    ): void {
      if (!atlas || currentMapId !== s.map.id) {
        initMap(world, s)
      }
      const a = atlas!
      const { geometryDirty } = a.update(s, time, reduced, lights, night, cx, cy, vw, vh, poses)

      if (geometryDirty) {
        buildGroundAndWater(a, s.map)
        buildBuildings(a)
        buildWalls(a, s)
        buildTileCutouts(a, s.map)
      } else {
        // In dungeons, update south-wall cutaway whenever the active camera room changes.
        if (a.kind === 'dungeon') {
          const zk = `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}`
          if (zk !== lastZoneKey) {
            lastZoneKey = zk
            buildWalls(a, s)
          }
        }
        // Hide static tile cutout while a push block/mirror is actively sliding.
        const mk = s.map.moving.length ? s.map.moving.map(mv => `${mv.tx},${mv.ty}`).join(';') : ''
        if (mk !== lastMovingKey) {
          lastMovingKey = mk
          buildTileCutouts(a, s.map)
        }
      }

      // Slide scalloped cut-paper water strips gently sideways in opposite directions on the stop-motion clock!
      const fps = Math.max(4, Math.min(24, poses || 12))
      const stopT = reduced ? 0 : Math.floor(time * fps) / fps
      if (waveTexEven) {
        waveTexEven.offset.x = (stopT * 0.18 + Math.sin(stopT * 0.9) * 0.08) % 1
      }
      if (waveTexOdd) {
        waveTexOdd.offset.x = (-stopT * 0.14 + Math.cos(stopT * 0.8) * 0.09 + 0.5) % 1
      }

      // Smooth k (0 -> 1) vertical relief scaling for seamless classic <-> paper transition.
      const ek = smoothstep01(k)
      if (Math.abs(ek - lastK) > 1e-4) {
        lastK = ek
        const reliefScale = 0.02 + 0.98 * ek
        reliefRoot.scale.y = reliefScale
        groundRoot.scale.y = 0.1 + 0.9 * ek
        waterRoot.scale.y = 0.1 + 0.9 * ek
      }
      void mapInfo
    },
    getGroundElevation(tileX: number, tileY: number): number {
      return atlas ? atlas.getGroundElevation(tileX, tileY) : 0
    },
    isExtrudedBuildingCell(col: number, row: number): boolean {
      return atlas ? atlas.isExtrudedBuildingCell(col, row) : false
    },
    isTerrainOccupiedCell(col: number, row: number): boolean {
      if (!atlas) return false
      if (col < 0 || row < 0 || col >= atlas.cols || row >= atlas.rows) return false
      const idx = row * atlas.cols + col
      return atlas.buildingMask[idx] === 1 || atlas.wallMask[idx] === 1 || atlas.standeeMask[idx] === 1
    },
    dispose(): void {
      disposeMapResources()
      terrainGroup.remove(waterRoot, groundRoot, reliefRoot)
      if (activeTerrain === terrain) activeTerrain = null
    },
  }

  activeTerrain = terrain
  return terrain
}
