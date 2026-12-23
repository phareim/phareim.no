/**
 * Eventyrland `papir`-inspired layered cut-paper terrain, scalloped sliding
 * paper water, 3D folded-cardboard buildings with pitched overhanging roofs,
 * extruded cliffs/matchbox room walls (with south-wall camera cutaway), and
 * upright die-cut 8-bit tile cutouts (trees, bushes, lamps, signs, furniture).
 *
 * Spatial 16×16 tile chunking on large maps (>24×24) lets Three.js automatically
 * frustum-cull ~80-85% of off-screen trees, walls, ground sheets, and waves in
 * both the directional shadow pass and the main camera pass.
 *
 * Coordinate contract:
 *   1.0 3D unit = 1 game tile (TILE = 16 classic px)
 *   +X = East (col), +Z = South (row), +Y = Elevation (0 = base ground)
 */
import * as THREE from 'three'
import { lookOf } from '../looks/index'
import type { GameState, MapKind, MapState, TileChar, World } from '../../types'
import { TILE } from '../../types'
import { isRamp, mapInfo, terrainRise } from '../../engine/index'
import { LAB } from '../labTiles'
import type { Light } from '../tiles'
import { makeCanvas } from '../sheet'
import {
  createCassetteTapeMaterial,
  createCrtScreenMaterial,
  createPaperDepthMaterial,
  createPaperPropMaterial,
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
  type ViewBlockCell,
} from './atlas8bit'
import { createPaperForest, UNPRINTED } from './forest'
import { buildZoneProps, foresee, sceneryState } from './zones'
import { HANDMADE } from './handmade'
import { paintWallTops, WALL_TOP_TILES, wallTopCanvas } from './wallPrint'
import { createZoneSharedPool } from './zones/kit'
import type { ZonePropRig, ZoneSharedPool } from './zones/types'

const T = TILE

/** Tile span per frustum-culled spatial chunk on large maps (>24×24). */
const CHUNK_SIZE = 16

/** Warm cream craft-paper core colours for folded edges, eaves & cut rims. */
const COL_PAPER_CORE = new THREE.Color('#f7f0db')
const COL_PAPER_EDGE_SHADE = new THREE.Color('#dfd3bc')
const COL_KRAFT_FLUTE_HI = new THREE.Color('#cbb690')
const COL_KRAFT_FLUTE_LO = new THREE.Color('#b39b74')
const COL_MASKING_TAPE = new THREE.Color('#e9d8ac')
const COL_MASKING_TAPE_EDGE = new THREE.Color('#dbc693')
const COL_BRASS_BRAD = new THREE.Color('#e0b44c')
const COL_BRASS_RIM = new THREE.Color('#b4862c')
const COL_PAPER_WALL_CAP = new THREE.Color('#271c44')
const COL_PAPER_WALL_CAP_LAB = new THREE.Color('#182038')
const COL_PIER_WOOD = new THREE.Color('#5a3040')
const COL_PIT_WALL = new THREE.Color('#1a1230')
const COL_SHORE_BANK = new THREE.Color('#3e3262')
const COL_TERRAIN_SIDE = new THREE.Color('#4a3c70')
const COL_STAGE_APRON = new THREE.Color('#1e1532')
const COL_DOORMAT = new THREE.Color('#7a455a')
const COL_VIEW_SLOT = new THREE.Color('#241a38')
const COL_VIEW_SIDE_A_BODY = new THREE.Color('#3a2c58')
const COL_VIEW_SIDE_A_SIDE = new THREE.Color('#2c2044')
const COL_VIEW_SIDE_A_CYAN = new THREE.Color('#36d8e8')
const COL_VIEW_SIDE_B_BEZEL = new THREE.Color('#1d1930')
const COL_VIEW_SIDE_B_TRIM = new THREE.Color('#ff49a8')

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
    geom.computeBoundingBox()
    geom.computeBoundingSphere()
    return geom
  }
}

/** Spatial chunk bucket map for `16×16` frustum-culled mesh generation. */
class ChunkedBuilders {
  private readonly map = new Map<number, MeshBuilder>()
  private readonly chunkSpan: number
  private readonly withColors: boolean

  constructor(cols: number, rows: number, withColors = false) {
    // Keep small interiors/dungeons (<=24×24) as 1 single chunk (0 extra draw calls);
    // partition large overworlds & frontier realms into 16×16 tile frustum-culled chunks!
    this.chunkSpan = cols > 24 || rows > 24 ? CHUNK_SIZE : Math.max(cols, rows, 1)
    this.withColors = withColors
  }

  at(tileX: number, tileY: number): MeshBuilder {
    const cx = Math.floor(Math.max(0, tileX) / this.chunkSpan)
    const cy = Math.floor(Math.max(0, tileY) / this.chunkSpan)
    const key = cy * 1024 + cx
    let b = this.map.get(key)
    if (!b) {
      b = new MeshBuilder(this.withColors)
      this.map.set(key, b)
    }
    return b
  }

  /** Finalize every non-empty chunk into a frustum-culled `THREE.Mesh` mounted on `parent`. */
  mount(
    parent: THREE.Group,
    mat: THREE.Material,
    namePrefix: string,
    castShadow: boolean,
    receiveShadow: boolean,
    customDepthMaterial?: THREE.Material | null,
  ): THREE.Mesh[] {
    const out: THREE.Mesh[] = []
    let i = 0
    for (const b of this.map.values()) {
      if (b.empty) continue
      const mesh = new THREE.Mesh(b.build(), mat)
      mesh.name = `${namePrefix}-${i++}`
      mesh.castShadow = castShadow
      mesh.receiveShadow = receiveShadow
      mesh.frustumCulled = true
      if (customDepthMaterial) mesh.customDepthMaterial = customDepthMaterial
      parent.add(mesh)
      out.push(mesh)
    }
    return out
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

  let baseHex = '#173e84'
  let deepHex = '#0d2660'
  let lightHex = '#2a62b8'
  let foamHex = '#7ce4ff'

  if (look === 'lab') {
    baseHex = LAB.coolant
    deepHex = LAB.coolantD
    lightHex = '#146e78'
    foamHex = LAB.coolantL
  } else if (kind !== 'overworld') {
    baseHex = '#14266a'
    deepHex = '#0c1848'
    lightHex = '#23429a'
    foamHex = '#78dcff'
  }
  const waves = lookOf(look).waves
  if (waves) ({ base: baseHex, deep: deepHex, light: lightHex, foam: foamHex } = waves)

  const bodyCol = variant === 0 ? baseHex : lightHex
  const shadeCol = variant === 0 ? deepHex : baseHex

  const archW = 32
  const rArch = 16
  for (let x = 0; x < W; x++) {
    const localX = ((x + variant * 16) % archW) - rArch + 0.5
    const norm = localX / rArch
    const h = Math.round(Math.sqrt(Math.max(0, 1 - norm * norm)) * 7.5)
    const topY = 9 - h

    g.fillStyle = PAPER_PALETTE.coreHex
    g.fillRect(x, topY, 1, 2)

    g.fillStyle = foamHex
    g.fillRect(x, topY + 2, 1, 1)

    g.fillStyle = bodyCol
    g.fillRect(x, topY + 3, 1, H - (topY + 3))

    g.fillStyle = shadeCol
    g.fillRect(x, H - 5, 1, 5)
  }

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
  /** The zone's scenery round the hero is still being put up. */
  readonly busy: boolean
  /** The next syncs are for a picture nobody sees yet (`View.ready`). */
  unseen: boolean
  /**
   * Sync terrain geometry & 8-bit textures to the current game state and frame.
   * Collects visible tile lights (lamps, windows, doorways, signs, chests, CRT props) into `lights`.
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
    sideMix?: number,
    degaussPulse?: number,
    renderer?: THREE.WebGLRenderer,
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
  const groundRoot = new THREE.Group()
  groundRoot.name = 'paper-ground-root'
  const reliefRoot = new THREE.Group()
  reliefRoot.name = 'paper-relief-root'
  const waterRoot = new THREE.Group()
  waterRoot.name = 'paper-water-root'
  const viewBaseRoot = new THREE.Group()
  viewBaseRoot.name = 'paper-viewblocks-base'
  const viewSideARoot = new THREE.Group()
  viewSideARoot.name = 'paper-viewblocks-side-a'
  const viewSideBRoot = new THREE.Group()
  viewSideBRoot.name = 'paper-viewblocks-side-b'
  const zoneRoot = new THREE.Group()
  zoneRoot.name = 'paper-zone-root'
  reliefRoot.add(viewBaseRoot, viewSideARoot, viewSideBRoot, zoneRoot)
  terrainGroup.add(waterRoot, groundRoot, reliefRoot)
  /** The woods (tile 'T'), cut in sheets: `forest.ts`. */
  const forest = createPaperForest(reliefRoot)

  let atlas: PaperMapAtlas | null = null
  let zoneRig: ZonePropRig | null = null
  let zoneWalls = true
  let zoneSharedPool: ZoneSharedPool | null = null
  let currentMapId = ''
  let lastZoneKey = ''
  let lastMovingKey = ''
  let lastK = -1
  let lastWaveStopT = -1
  let lastSideMix = -1
  let lastDegauss = -1
  let viewBlocksWarmFrames = 0

  // Persistent materials reused across map warps (disposed ONLY in `PaperTerrain.dispose()`) -> 0 shader recompiles!
  let groundMat: THREE.MeshLambertMaterial | null = null
  /** The ground of the map's own that the mounted quads wear. */
  let shownGround: PaperMapAtlas['ground'] = null
  let archMat: THREE.MeshLambertMaterial | null = null
  let roofShingleTex: THREE.CanvasTexture | null = null
  let roofBackMat: THREE.MeshLambertMaterial | null = null
  let wallTopTex: THREE.CanvasTexture | null = null
  let wallTopMat: THREE.MeshLambertMaterial | null = null
  /** Whose walls the tops are printed for now. */
  let printedAs = ''
  let trimMat: THREE.MeshLambertMaterial | null = null
  let tapeMat: THREE.MeshLambertMaterial | null = null
  let oxideTapeMat: THREE.MeshLambertMaterial | null = null
  let viewCrtMat: THREE.MeshLambertMaterial | null = null
  let cutoutMat: THREE.MeshLambertMaterial | null = null
  let cutoutDepthMat: THREE.MeshDepthMaterial | null = null
  let waveMatEven: THREE.MeshLambertMaterial | null = null
  let waveMatOdd: THREE.MeshLambertMaterial | null = null

  // Per-map wave textures (disposed cleanly on map swap while `waveMat*` persist).
  let waveTexEven: THREE.CanvasTexture | null = null
  let waveTexOdd: THREE.CanvasTexture | null = null

  // Spatially chunked mesh lists owned per map (frustum-culled per 16×16 tile chunk).
  let groundMeshes: THREE.Mesh[] = []
  let groundRimMeshes: THREE.Mesh[] = []
  let waterBaseMeshes: THREE.Mesh[] = []
  let waveEvenMeshes: THREE.Mesh[] = []
  let waveOddMeshes: THREE.Mesh[] = []
  let buildingMeshes: THREE.Mesh[] = []
  let roofBackMeshes: THREE.Mesh[] = []
  let buildingTrimMeshes: THREE.Mesh[] = []
  let buildingTapeMeshes: THREE.Mesh[] = []
  let wallMeshes: THREE.Mesh[] = []
  let wallTrimMeshes: THREE.Mesh[] = []
  let wallTopMeshes: THREE.Mesh[] = []
  let cutoutMeshes: THREE.Mesh[] = []
  let viewBaseMeshes: THREE.Mesh[] = []
  let viewTrackMeshes: THREE.Mesh[] = []
  let sideAElevGroups: Array<{ group: THREE.Group; meshes: THREE.Mesh[] }> = []
  let sideBElevGroups: Array<{ group: THREE.Group; meshes: THREE.Mesh[] }> = []
  let sideBLightPool: Light[] = []
  // Reusable mutable state struct for zero-allocation `zoneRig.update(...)`.
  const zoneUpdateState = {
    time: 0,
    stopTime: 0,
    reduced: false,
    night: 0,
    sideMix: 0,
    degauss: 0,
    dark: false,
    s: null as unknown as GameState,
  }

  function clearMeshes(meshes: THREE.Mesh[], parent: THREE.Group): THREE.Mesh[] {
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i]!
      parent.remove(mesh)
      mesh.geometry.dispose()
    }
    return []
  }

  function clearElevGroups(
    groups: Array<{ group: THREE.Group; meshes: THREE.Mesh[] }>,
    parent: THREE.Group,
  ): Array<{ group: THREE.Group; meshes: THREE.Mesh[] }> {
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]!
      clearMeshes(g.meshes, g.group)
      parent.remove(g.group)
    }
    return []
  }

  /** Dispose per-map geometries, atlas textures, and wave textures while keeping persistent materials alive! */
  function disposeMapResources(): void {
    zoneRig?.dispose()
    zoneRig = null

    groundMeshes = clearMeshes(groundMeshes, groundRoot)
    groundRimMeshes = clearMeshes(groundRimMeshes, groundRoot)
    waterBaseMeshes = clearMeshes(waterBaseMeshes, waterRoot)
    waveEvenMeshes = clearMeshes(waveEvenMeshes, waterRoot)
    waveOddMeshes = clearMeshes(waveOddMeshes, waterRoot)
    buildingMeshes = clearMeshes(buildingMeshes, reliefRoot)
    roofBackMeshes = clearMeshes(roofBackMeshes, reliefRoot)
    buildingTrimMeshes = clearMeshes(buildingTrimMeshes, reliefRoot)
    buildingTapeMeshes = clearMeshes(buildingTapeMeshes, reliefRoot)
    wallMeshes = clearMeshes(wallMeshes, reliefRoot)
    wallTrimMeshes = clearMeshes(wallTrimMeshes, reliefRoot)
    wallTopMeshes = clearMeshes(wallTopMeshes, reliefRoot)
    cutoutMeshes = clearMeshes(cutoutMeshes, reliefRoot)
    viewBaseMeshes = clearMeshes(viewBaseMeshes, viewBaseRoot)
    viewTrackMeshes = clearMeshes(viewTrackMeshes, viewBaseRoot)
    sideAElevGroups = clearElevGroups(sideAElevGroups, viewSideARoot)
    sideBElevGroups = clearElevGroups(sideBElevGroups, viewSideBRoot)
    sideBLightPool = []

    waveTexEven?.dispose()
    waveTexOdd?.dispose()
    atlas?.dispose()

    waveTexEven = null
    waveTexOdd = null
    atlas = null
    currentMapId = ''
    lastZoneKey = ''
    lastMovingKey = ''
    lastWaveStopT = -1
    lastSideMix = -1
    lastDegauss = -1
    viewBlocksWarmFrames = 0
  }

  /** Dispose persistent terrain materials & shared zone pool on full `PaperTerrain.dispose()`. */
  function disposePersistentMaterials(): void {
    zoneSharedPool?.dispose()
    groundMat?.dispose()
    archMat?.dispose()
    roofBackMat?.dispose()
    roofShingleTex?.dispose()
    wallTopTex?.dispose()
    wallTopMat?.dispose()
    trimMat?.dispose()
    tapeMat?.dispose()
    oxideTapeMat?.dispose()
    viewCrtMat?.dispose()
    cutoutMat?.dispose()
    cutoutDepthMat?.dispose()
    waveMatEven?.dispose()
    waveMatOdd?.dispose()

    zoneSharedPool = null
    groundMat = null
    archMat = null
    roofBackMat = null
    roofShingleTex = null
    wallTopTex = null
    wallTopMat = null
    printedAs = ''
    trimMat = null
    tapeMat = null
    oxideTapeMat = null
    viewCrtMat = null
    cutoutMat = null
    cutoutDepthMat = null
    waveMatEven = null
    waveMatOdd = null
  }

  /** Helper: emit a tiny 6-sided brass paper-fastener brad into a trim `MeshBuilder`. */
  function emitBrassBrad(trimB: MeshBuilder, cx: number, y: number, cz: number, radius = 0.042): void {
    const h = Math.max(0.014, radius * 0.4)
    const sides = 6
    const step = (Math.PI * 2) / sides
    for (let i = 0; i < sides; i++) {
      const a0 = 0.25 + i * step
      const a1 = 0.25 + (i + 1) * step
      const c0 = Math.cos(a0)
      const s0 = Math.sin(a0)
      const c1 = Math.cos(a1)
      const s1 = Math.sin(a1)
      const rTop = radius * 0.72
      const b0: [number, number, number] = [cx + c0 * radius, y, cz + s0 * radius]
      const b1: [number, number, number] = [cx + c1 * radius, y, cz + s1 * radius]
      const t0: [number, number, number] = [cx + c0 * rTop, y + h, cz + s0 * rTop]
      const t1: [number, number, number] = [cx + c1 * rTop, y + h, cz + s1 * rTop]
      const midA = (a0 + a1) * 0.5
      trimB.quad(t1, b1, b0, t0, [Math.cos(midA), 0.35, Math.sin(midA)], [1, 1], [1, 0], [0, 0], [0, 1], COL_BRASS_RIM)
      trimB.tri([cx, y + h, cz], t1, t0, [0, 1, 0], [0.5, 0.5], [1, 0], [0, 0], COL_BRASS_BRAD)
    }
  }

  /** Helper: emit an angled serrated translucent masking-tape corner strip on a vertical wall/corner or hinge. */
  function emitWallTapeTab(
    tapeB: MeshBuilder,
    cx: number,
    cy: number,
    cz: number,
    nx: number,
    ny: number,
    nz: number,
    ux: number,
    uy: number,
    uz: number,
    len: number,
    wid: number,
  ): void {
    // Compute orthogonal tangent `v = n × u`
    const vx = ny * uz - nz * uy
    const vy = nz * ux - nx * uz
    const vz = nx * uy - ny * ux
    const hl = len * 0.5
    const hw = wid * 0.5
    const zig = Math.min(0.028, len * 0.16)
    const pt = (a: number, b: number): [number, number, number] => [
      cx + ux * a + vx * b + nx * 0.008,
      cy + uy * a + vy * b + ny * 0.008,
      cz + uz * a + vz * b + nz * 0.008,
    ]
    const n: [number, number, number] = [nx, ny, nz]
    const nw = pt(-hl + zig, hw)
    const sw = pt(-hl + zig, -hw)
    const se = pt(hl - zig, -hw)
    const ne = pt(hl - zig, hw)
    tapeB.quad(nw, sw, se, ne, n, [0.1, 1], [0.1, 0], [0.9, 0], [0.9, 1], COL_MASKING_TAPE)
    const wMid = pt(-hl + zig, 0)
    tapeB.tri(nw, pt(-hl, hw * 0.5), wMid, n, [0, 1], [0, 0.5], [0.1, 0.5], COL_MASKING_TAPE_EDGE)
    tapeB.tri(wMid, pt(-hl, -hw * 0.5), sw, n, [0.1, 0.5], [0, 0.5], [0, 0], COL_MASKING_TAPE_EDGE)
    const eMid = pt(hl - zig, 0)
    tapeB.tri(ne, eMid, pt(hl, hw * 0.5), n, [0.9, 1], [0.9, 0.5], [1, 0.5], COL_MASKING_TAPE_EDGE)
    tapeB.tri(eMid, se, pt(hl, -hw * 0.5), n, [0.9, 0.5], [0.9, 0], [1, 0.5], COL_MASKING_TAPE_EDGE)
  }

  /** Helper: UV coordinates in `atlas` textures for tile corner `(tx, ty)` (flipY = true). */
  function mapUV(a: PaperMapAtlas, tx: number, ty: number): [number, number] {
    return [tx / a.cols, 1 - ty / a.rows]
  }

  /**
   * Build the stepped craft-paper ground sheets, folded step-edge cream rims,
   * shoreline banks, dark paper pits, ramps and benches, and scalloped water strips
   * partitioned into frustum-culled 16×16 tile chunks.
   */
  function buildGroundAndWater(a: PaperMapAtlas, m: MapState): void {
    shownGround = a.ground
    groundMeshes = clearMeshes(groundMeshes, groundRoot)
    groundRimMeshes = clearMeshes(groundRimMeshes, groundRoot)
    waterBaseMeshes = clearMeshes(waterBaseMeshes, waterRoot)
    waveEvenMeshes = clearMeshes(waveEvenMeshes, waterRoot)
    waveOddMeshes = clearMeshes(waveOddMeshes, waterRoot)

    const cols = a.cols
    const rows = a.rows
    const groundChunks = new ChunkedBuilders(cols, rows, false)
    const rimChunks = new ChunkedBuilders(cols, rows, true)
    const waterBaseChunks = new ChunkedBuilders(cols, rows, false)
    const waveEvenChunks = new ChunkedBuilders(cols, rows, false)
    const waveOddChunks = new ChunkedBuilders(cols, rows, false)

    const tierAt = (x: number, y: number): PaperTier => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return a.kind === 'overworld' ? 'grass' : 'wall'
      return a.tiers[y * cols + x]!
    }
    const elevAt = (x: number, y: number): number => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return TIER_Y.grass
      return a.elevations[y * cols + x]!
    }

    /**
     * 2-ply deckle & corrugated cardstock step edge:
     * 1) Cream rag paper upper ply (`#f7f0db`) with subtle deterministic micro-deckle jitter (`±0.012`).
     * 2) Fluted corrugated kraft inner ply (`#cbb690` / `#b39b74` alternating ribs) on deeper steps.
     * 3) Solid bank / wood pier / pit wall skirt below.
     */
    const emitStepSkirt = (
      rimB: MeshBuilder,
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      nx: number,
      nz: number,
      yHi: number,
      yLo: number,
      tierLo: PaperTier,
      tileHi: TileChar,
    ) => {
      const drop = yHi - yLo
      if (drop <= 0.005) return
      const isEW = Math.abs(nx) > 0.5
      const lipCol = isEW ? COL_PAPER_EDGE_SHADE : COL_PAPER_CORE
      const lipH = Math.min(drop, 0.026)
      const yLipBot = yHi - lipH

      // Deterministic micro-deckle edge relief along exposed paper rims (watertight at tile corners).
      const d0 = (hash01(Math.round(x0), Math.round(z0), 17) - 0.5) * 0.024
      const d1 = (hash01(Math.round(x1), Math.round(z1), 17) - 0.5) * 0.024
      const ax0 = x0 + nx * d0
      const az0 = z0 + nz * d0
      const ax1 = x1 + nx * d1
      const az1 = z1 + nz * d1

      // 1. Top cream rag paper core ply
      rimB.quad(
        [ax0, yHi, az0],
        [ax0, yLipBot, az0],
        [ax1, yLipBot, az1],
        [ax1, yHi, az1],
        [nx, 0, nz],
        [0, 1],
        [0, 0],
        [1, 0],
        [1, 1],
        lipCol,
      )

      // 2. Fluted corrugated kraft inner ply (2 high-contrast ribs on camera-visible S/E/W faces; skip unseen north faces)
      let yNext = yLipBot
      if (yLipBot > yLo + 0.008 && tierLo !== 'pit' && nz > -0.5) {
        const fluteH = Math.min(yLipBot - yLo, 0.042)
        const yFluteBot = yLipBot - fluteH
        const mx = (x0 + x1) * 0.5
        const mz = (z0 + z1) * 0.5
        rimB.quad(
          [x0, yLipBot, z0],
          [x0, yFluteBot, z0],
          [mx, yFluteBot, mz],
          [mx, yLipBot, mz],
          [nx, 0, nz],
          [0, 1],
          [0, 0],
          [0.5, 0],
          [0.5, 1],
          COL_KRAFT_FLUTE_HI,
        )
        rimB.quad(
          [mx, yLipBot, mz],
          [mx, yFluteBot, mz],
          [x1, yFluteBot, z1],
          [x1, yLipBot, z1],
          [nx, 0, nz],
          [0.5, 1],
          [0.5, 0],
          [1, 0],
          [1, 1],
          COL_KRAFT_FLUTE_LO,
        )
        yNext = yFluteBot
      }

      // 3. Lower bank / pier / pit skirt
      if (yNext > yLo + 0.005) {
        const lowerCol =
          tileHi === '=' ? COL_PIER_WOOD
            : tierLo === 'pit' ? COL_PIT_WALL
              : tierLo === 'water' ? COL_SHORE_BANK
                : COL_TERRAIN_SIDE
        rimB.quad(
          [x0, yNext, z0],
          [x0, yLo, z0],
          [x1, yLo, z1],
          [x1, yNext, z1],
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
          waterBaseChunks.at(x, y).quad(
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
          // (A ground of the map's own draws its water too, and that lies still.)
          for (let sub = 0; sub < (a.ground ? 0 : 2); sub++) {
            const zFoot = y + 0.32 + sub * 0.5
            const zTop = zFoot - 0.14
            const yFoot = TIER_Y.water - 0.03
            const yTop = TIER_Y.water + 0.11 + sub * 0.015
            const target = ((y * 2 + sub) & 1) === 0 ? waveEvenChunks.at(x, y) : waveOddChunks.at(x, y)
            const uStart = x * 0.5
            const uEnd = (x + 1) * 0.5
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

        // 2. Terrain ramp slopes.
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
          groundChunks.at(x, y).quad(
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
          if (ySW > loY || ySE > loY) {
            rimChunks.at(x, y).quad(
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

        // 3. Regular stepped craft-paper ground tile (skip under solid walls).
        if (tier !== 'wall') {
          groundChunks.at(x, y).quad(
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

          const rimB = rimChunks.at(x, y)
          const sElev = elevAt(x, y + 1)
          const sTier = tierAt(x, y + 1)
          if (elev > sElev + 0.005 && sTier !== 'wall') {
            emitStepSkirt(rimB, x, y + 1, x + 1, y + 1, 0, 1, elev, sElev, sTier, t)
          }
          const nElev = elevAt(x, y - 1)
          const nTier = tierAt(x, y - 1)
          if (elev > nElev + 0.005 && nTier !== 'wall') {
            emitStepSkirt(rimB, x + 1, y, x, y, 0, -1, elev, nElev, nTier, t)
          }
          const eElev = elevAt(x + 1, y)
          const eTier = tierAt(x + 1, y)
          if (elev > eElev + 0.005 && eTier !== 'wall') {
            emitStepSkirt(rimB, x + 1, y + 1, x + 1, y, 1, 0, elev, eElev, eTier, t)
          }
          const wElev = elevAt(x - 1, y)
          const wTier = tierAt(x - 1, y)
          if (elev > wElev + 0.005 && wTier !== 'wall') {
            emitStepSkirt(rimB, x, y, x, y + 1, -1, 0, elev, wElev, wTier, t)
          }

          if (t === '=' && (x + y) % 2 === 0) {
            rimB.box(x + 0.08, TIER_Y.water - 0.06, y + 0.08, x + 0.22, elev - 0.01, y + 0.22, COL_PIER_WOOD)
            rimB.box(x + 0.78, TIER_Y.water - 0.06, y + 0.08, x + 0.92, elev - 0.01, y + 0.22, COL_PIER_WOOD)
          }
        }
      }
    }

    // Thick cardboard stage apron along outer map edges (split per chunk edge so bounds stay tight).
    const apronBot = -0.65
    for (let x = 0; x < cols; x += CHUNK_SIZE) {
      const x1 = Math.min(cols, x + CHUNK_SIZE)
      rimChunks.at(x, rows - 1).quad([x, 0.05, rows], [x, apronBot, rows], [x1, apronBot, rows], [x1, 0.05, rows], [0, 0, 1], [0, 1], [0, 0], [1, 0], [1, 1], COL_STAGE_APRON)
    }
    for (let y = 0; y < rows; y += CHUNK_SIZE) {
      const y1 = Math.min(rows, y + CHUNK_SIZE)
      rimChunks.at(cols - 1, y).quad([cols, 0.05, y1], [cols, apronBot, y1], [cols, apronBot, y], [cols, 0.05, y], [1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], COL_STAGE_APRON)
      rimChunks.at(0, y).quad([0, 0.05, y], [0, apronBot, y], [0, apronBot, y1], [0, 0.05, y1], [-1, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], COL_STAGE_APRON)
    }

    const floor = a.ground?.material ?? groundMat
    if (floor) {
      groundMeshes = groundChunks.mount(groundRoot, floor, 'paper-ground', true, true)
      waterBaseMeshes = waterBaseChunks.mount(waterRoot, floor, 'paper-water-base', false, true)
    }
    if (trimMat) {
      groundRimMeshes = rimChunks.mount(groundRoot, trimMat, 'paper-ground-rim', true, true)
    }
    if (waveMatEven) {
      waveEvenMeshes = waveEvenChunks.mount(waterRoot, waveMatEven, 'paper-waves-even', false, true)
    }
    if (waveMatOdd) {
      waveOddMeshes = waveOddChunks.mount(waterRoot, waveMatOdd, 'paper-waves-odd', false, true)
    }
  }

  /**
   * Build 3D folded-cardboard buildings for overworld maps (`PETTER HAREIM`,
   * `LIBRARY`, `ARCADE`, `VIP`, `SLEEPER_` newsstand, Keeper's Hut, Night Market Shop)
   * grouped into spatial chunks for frustum culling.
   */
  function buildBuildings(a: PaperMapAtlas): void {
    buildingMeshes = clearMeshes(buildingMeshes, reliefRoot)
    roofBackMeshes = clearMeshes(roofBackMeshes, reliefRoot)
    buildingTrimMeshes = clearMeshes(buildingTrimMeshes, reliefRoot)
    buildingTapeMeshes = clearMeshes(buildingTapeMeshes, reliefRoot)
    if (a.buildings.length === 0 || HANDMADE[a.mapId]?.houses) return

    const meshChunks = new ChunkedBuilders(a.cols, a.rows, false)
    const roofBackChunks = new ChunkedBuilders(a.cols, a.rows, false)
    const trimChunks = new ChunkedBuilders(a.cols, a.rows, true)
    const tapeChunks = new ChunkedBuilders(a.cols, a.rows, true)

    for (const b of a.buildings) {
      const cx = (b.x0 + b.x1) * 0.5
      const cy = (b.y0 + b.y1) * 0.5
      emitFoldedBuilding(
        a,
        b,
        meshChunks.at(cx, cy),
        roofBackChunks.at(cx, cy),
        trimChunks.at(cx, cy),
        tapeChunks.at(cx, cy),
      )
    }

    if (archMat) {
      buildingMeshes = meshChunks.mount(reliefRoot, archMat, 'paper-buildings', true, true)
    }
    if (roofBackMat) {
      roofBackMeshes = roofBackChunks.mount(reliefRoot, roofBackMat, 'paper-roof-backs', true, true)
    }
    if (trimMat) {
      buildingTrimMeshes = trimChunks.mount(reliefRoot, trimMat, 'paper-building-trim', true, true)
    }
    if (tapeMat) {
      buildingTapeMeshes = tapeChunks.mount(reliefRoot, tapeMat, 'paper-building-tape', false, true)
    }
  }

  function emitFoldedBuilding(
    a: PaperMapAtlas,
    b: BuildingBox,
    meshB: MeshBuilder,
    roofBackB: MeshBuilder,
    trimB: MeshBuilder,
    tapeB: MeshBuilder,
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
      const frontSpan = Math.min(depth - 0.45, b.roofRows + 0.35)
      const zRidge = zEaveS - frontSpan
      const yPitch = Math.min(0.84, 0.4 + b.roofRows * 0.11)
      const yRidge = yWall + yPitch

      const fLen = Math.hypot(frontSpan, yPitch) || 1
      const nFront: [number, number, number] = [0, frontSpan / fLen, yPitch / fLen]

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

      const trimT = 0.055
      trimB.box(rx0, yWall - trimT, zEaveS - 0.03, rx1, yWall + 0.015, zEaveS + 0.025, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
      // Folded roof-ridge crease flange (raised rag-paper folded tab along the peak)
      trimB.box(rx0, yRidge - 0.015, zRidge - 0.032, rx1, yRidge + 0.035, zRidge + 0.032, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
      trimB.box(rx0 + 0.06, yRidge + 0.032, zRidge - 0.014, rx1 - 0.06, yRidge + 0.062, zRidge + 0.014, COL_PAPER_CORE, COL_PAPER_CORE)
      // Brass paper-fastener brads pinning the gable ridge ends & south eave corners
      emitBrassBrad(trimB, rx0 + 0.14, yRidge + 0.036, zRidge, 0.055)
      emitBrassBrad(trimB, rx1 - 0.14, yRidge + 0.036, zRidge, 0.055)
      emitBrassBrad(trimB, rx0 + 0.12, yWall + 0.018, zEaveS - 0.02, 0.048)
      emitBrassBrad(trimB, rx1 - 0.12, yWall + 0.018, zEaveS - 0.02, 0.048)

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
      emitBrassBrad(trimB, rx0 + 0.14, yWall + 0.016, zEaveS - 0.02, 0.048)
      emitBrassBrad(trimB, rx1 - 0.14, yWall + 0.016, zEaveS - 0.02, 0.048)
    }

    trimB.box(x0 - 0.015, yBase, z1 - 0.015, x0 + 0.025, yWall, z1 + 0.02, COL_PAPER_EDGE_SHADE)
    trimB.box(x1 - 0.025, yBase, z1 - 0.015, x1 + 0.015, yWall, z1 + 0.02, COL_PAPER_EDGE_SHADE)

    // Angled translucent masking-tape strips holding the folded cardboard building corners together
    emitWallTapeTab(tapeB, x0 + 0.08, yWall * 0.72, z1 + 0.012, 0, 0, 1, 0.86, 0.51, 0, 0.36, 0.1)
    emitWallTapeTab(tapeB, x1 - 0.08, yWall * 0.72, z1 + 0.012, 0, 0, 1, 0.86, -0.51, 0, 0.36, 0.1)
    emitWallTapeTab(tapeB, x0 - 0.012, yWall * 0.42, z1 - 0.12, -1, 0, 0, 0, 0.45, 0.89, 0.34, 0.095)
    emitWallTapeTab(tapeB, x1 + 0.012, yWall * 0.42, z1 - 0.12, 1, 0, 0, 0, 0.45, -0.89, 0.34, 0.095)

    for (const dc of b.doorCols) {
      trimB.box(dc + 0.1, 0.05, z1, dc + 0.9, 0.085, z1 + 0.24, COL_DOORMAT, COL_PAPER_CORE)
    }
  }

  /**
   * Build extruded 3D folded-card cliffs, dungeon walls, and open-front matchbox
   * interior room walls partitioned into frustum-culled 16×16 tile chunks.
   */
  function buildWalls(a: PaperMapAtlas, s: GameState): void {
    wallMeshes = clearMeshes(wallMeshes, reliefRoot)
    wallTrimMeshes = clearMeshes(wallTrimMeshes, reliefRoot)
    wallTopMeshes = clearMeshes(wallTopMeshes, reliefRoot)

    if (HANDMADE[a.mapId]?.walls) return

    const m = s.map
    const cols = a.cols
    const rows = a.rows
    const wallChunks = new ChunkedBuilders(cols, rows, false)
    const trimChunks = new ChunkedBuilders(cols, rows, true)
    const topChunks = new ChunkedBuilders(cols, rows, false)

    const isInterior = a.kind === 'interior'
    const isDungeon = a.kind === 'dungeon'
    const fullH = isInterior ? 1.48 : 1.16
    const cutawayH = 0.24
    const wallCap = lookOf(a.look).wallCap
    // (The zone stands these up; until it is there, they are plain walls.)
    zoneWalls = sceneryState(a.mapId) === 'here'
    const ownTiles = zoneWalls ? lookOf(a.look).zone : undefined
    const capCol =
      a.look === 'lab' ? COL_PAPER_WALL_CAP_LAB
        : wallCap ? new THREE.Color(wallCap)
          : COL_PAPER_WALL_CAP

    // Indoors a wall's top is printed (`wallPrint.ts`), and its sides are papered like its front: a front tile of this map that nothing is written on.
    const printed = (isInterior || isDungeon) && !wallCap
    if (printed && wallTopTex && printedAs !== `${a.kind}:${a.look}`) {
      printedAs = `${a.kind}:${a.look}`
      paintWallTops(wallTopTex.image as HTMLCanvasElement, a.kind, a.look)
      wallTopTex.needsUpdate = true
    }
    const fronts: Array<[number, number]> = []
    if (printed) {
      for (let i = 0; i < cols * (rows - 1) && fronts.length < 3; i++) {
        const y = Math.floor(i / cols)
        if (m.tiles[i] === '#' && a.wallMask[i] && !a.wallMask[i + cols] && !a.writtenOn(i % cols, y)) fronts.push([i % cols, y])
      }
    }
    const topQuad = (x: number, y: number, h: number, cracked: boolean) => {
      const across = 1 / (WALL_TOP_TILES + 1)
      const u0 = (cracked ? WALL_TOP_TILES : x % WALL_TOP_TILES) * across
      const v1 = 1 - (y % WALL_TOP_TILES) / WALL_TOP_TILES
      const d = 1 / WALL_TOP_TILES
      topChunks.at(x, y).quad([x, h, y], [x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [0, 1, 0], [u0, v1], [u0, v1 - d], [u0 + across, v1 - d], [u0 + across, v1])
    }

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
        if (ownTiles?.(t, x, y)) continue
        const below = y + 1 < rows ? m.tiles[(y + 1) * cols + x]! : '#'
        const isClassicFace =
          !isWallChar(below) && !(isDungeon && (below === 'L' || below === 'K'))
          || isDoorChar(t)
          || t === 'D'

        const wallB = wallChunks.at(x, y)
        const trimB = trimChunks.at(x, y)

        const uvNW = mapUV(a, x, y)
        const uvSW = mapUV(a, x, y + 1)
        const uvSE = mapUV(a, x + 1, y + 1)
        const uvNE = mapUV(a, x + 1, y)

        const hS = wallHeightAt(x, y + 1)
        const hN = wallHeightAt(x, y - 1)
        const hE = wallHeightAt(x + 1, y)
        const hW = wallHeightAt(x - 1, y)

        if (printed) topQuad(x, y, h, t === '%')
        else if (!isClassicFace && h > cutawayH + 0.05) {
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

        const front = t === '#' && fronts.length ? fronts[(x + y) % fronts.length]! : null
        const [sNW, sSW, sSE, sNE] = front
          ? [mapUV(a, front[0], front[1]), mapUV(a, front[0], front[1] + 1), mapUV(a, front[0] + 1, front[1] + 1), mapUV(a, front[0] + 1, front[1])]
          : [uvNW, uvSW, uvSE, uvNE]
        const [fNW, fSW, fSE, fNE] = isClassicFace ? [uvNW, uvSW, uvSE, uvNE] : [sNW, sSW, sSE, sNE]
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
              fNW,
              fSW,
              fSE,
              fNE,
            )
          }
        }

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

        if (hE < h) {
          const yBot = hE
          wallB.quad(
            [x + 1, h, y + 1],
            [x + 1, yBot, y + 1],
            [x + 1, yBot, y],
            [x + 1, h, y],
            [1, 0, 0],
            sNW,
            sSW,
            sSE,
            sNE,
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
            sNW,
            sSW,
            sSE,
            sNE,
          )
        }
      }
    }

    if (archMat) {
      wallMeshes = wallChunks.mount(reliefRoot, archMat, 'paper-walls', true, true)
    }
    if (trimMat) {
      wallTrimMeshes = trimChunks.mount(reliefRoot, trimMat, 'paper-wall-trim', true, true)
    }
    if (wallTopMat) {
      wallTopMeshes = topChunks.mount(reliefRoot, wallTopMat, 'paper-wall-tops', true, true)
    }
  }

  /**
   * Build 3D Cassette Side A (`□` folded cardstock pop-up cubes with masking-tape north hinge)
   * and Side B (`◇` glowing phosphor-glass CRT wireframe diamond blocks) linked by glossy
   * ferric-oxide analog magnetic cassette-tape tracks along the floor.
   *
   * Grouping pop-up blocks by quantized `groundY` lets `sync()` animate smooth Y-scale
   * pop-up/down transitions on Cassette Side A ↔ Side B flip with ZERO geometry rebuilds!
   */
  function buildViewBlocks(a: PaperMapAtlas): void {
    viewBaseMeshes = clearMeshes(viewBaseMeshes, viewBaseRoot)
    viewTrackMeshes = clearMeshes(viewTrackMeshes, viewBaseRoot)
    sideAElevGroups = clearElevGroups(sideAElevGroups, viewSideARoot)
    sideBElevGroups = clearElevGroups(sideBElevGroups, viewSideBRoot)
    sideBLightPool = []

    const blocks: ReadonlyArray<ViewBlockCell> = a.viewBlocks
    if (blocks.length === 0) return

    const baseChunks = new ChunkedBuilders(a.cols, a.rows, true)
    const trackChunks = new ChunkedBuilders(a.cols, a.rows, false)

    // Group Side A and Side B meshes by quantized floor elevation so Y-scaling pivots cleanly on each block's floor.
    const sideABuckets = new Map<number, { y: number; trim: MeshBuilder; tape: MeshBuilder }>()
    const sideBBuckets = new Map<number, { y: number; bezel: MeshBuilder; crt: MeshBuilder }>()

    const getSideABucket = (gy: number) => {
      const k = Math.round(gy * 100)
      let e = sideABuckets.get(k)
      if (!e) {
        e = { y: gy, trim: new MeshBuilder(true), tape: new MeshBuilder(true) }
        sideABuckets.set(k, e)
      }
      return e
    }
    const getSideBBucket = (gy: number) => {
      const k = Math.round(gy * 100)
      let e = sideBBuckets.get(k)
      if (!e) {
        e = { y: gy, bezel: new MeshBuilder(true), crt: new MeshBuilder(false) }
        sideBBuckets.set(k, e)
      }
      return e
    }

    for (let i = 0; i < blocks.length; i++) {
      const vb = blocks[i]!
      const x = vb.col
      const z = vb.row
      const cx = x + 0.5
      const cz = z + 0.5
      const gy = a.getGroundElevation(cx, cz)
      const baseB = baseChunks.at(x, z)

      // 1. Static recessed floor slot pad (always visible, marks the lowered footprint cleanly!)
      baseB.box(x + 0.07, gy, z + 0.07, x + 0.93, gy + 0.022, z + 0.93, COL_PAPER_EDGE_SHADE, COL_PAPER_CORE)
      baseB.box(x + 0.13, gy + 0.004, z + 0.13, x + 0.87, gy + 0.028, z + 0.87, COL_VIEW_SLOT, COL_VIEW_SLOT)

      if (vb.shape === 'square') {
        // Square cyan indicator frame inside the floor slot
        baseB.box(x + 0.24, gy + 0.01, z + 0.24, x + 0.76, gy + 0.032, z + 0.76, COL_VIEW_SIDE_A_CYAN, COL_VIEW_SIDE_A_CYAN)
        baseB.box(x + 0.34, gy + 0.014, z + 0.34, x + 0.66, gy + 0.035, z + 0.66, COL_VIEW_SLOT, COL_VIEW_SLOT)

        // Side A pop-up folded cardstock cube (local Y = 0..0.92 above `gy`)
        const sa = getSideABucket(gy)
        const bh = 0.92
        sa.trim.box(x + 0.12, 0, z + 0.12, x + 0.88, bh, z + 0.88, COL_VIEW_SIDE_A_BODY, COL_VIEW_SIDE_A_SIDE)
        // Overhanging cream craft-paper scissor-cut top rim & corner ribs
        sa.trim.box(x + 0.09, bh - 0.035, z + 0.09, x + 0.91, bh + 0.02, z + 0.91, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
        // Recessed cyan square cutout badge on top & south face
        sa.trim.box(x + 0.28, bh + 0.015, z + 0.28, x + 0.72, bh + 0.032, z + 0.72, COL_VIEW_SIDE_A_CYAN, COL_VIEW_SIDE_A_CYAN)
        sa.trim.box(x + 0.36, bh + 0.02, z + 0.36, x + 0.64, bh + 0.038, z + 0.64, COL_VIEW_SIDE_A_BODY, COL_VIEW_SIDE_A_BODY)
        sa.trim.box(x + 0.28, bh * 0.28, z + 0.87, x + 0.72, bh * 0.72, z + 0.905, COL_VIEW_SIDE_A_CYAN, COL_VIEW_SIDE_A_CYAN)
        sa.trim.box(x + 0.37, bh * 0.38, z + 0.885, x + 0.63, bh * 0.62, z + 0.915, COL_VIEW_SIDE_A_BODY, COL_VIEW_SIDE_A_BODY)
        // Brass corner brads on top
        emitBrassBrad(sa.trim, x + 0.18, bh + 0.02, z + 0.18, 0.034)
        emitBrassBrad(sa.trim, x + 0.82, bh + 0.02, z + 0.18, 0.034)
        // Translucent masking-tape north hinge anchoring the pop-up flap to the page!
        emitWallTapeTab(sa.tape, cx, 0.05, z + 0.11, 0, 0.7, -0.7, 1, 0, 0, 0.44, 0.12)
      } else {
        // Diamond magenta indicator pip inside the floor slot
        const dR = 0.26
        const yS = gy + 0.033
        baseB.quad(
          [cx, yS, cz - dR],
          [cx - dR, yS, cz],
          [cx, yS, cz + dR],
          [cx + dR, yS, cz],
          [0, 1, 0],
          [0.5, 1],
          [0, 0.5],
          [0.5, 0],
          [1, 0.5],
          COL_VIEW_SIDE_B_TRIM,
        )

        // Side B pop-up glowing phosphor-glass CRT wireframe diamond prism (local Y = 0..0.96 above `gy`)
        const sb = getSideBBucket(gy)
        const bh = 0.96
        const rOuter = 0.44
        const rInner = 0.38

        // Glowing 4-sided rotated diamond CRT phosphor screen faces (CCW from +Y: N -> W -> S -> E for outward normals!)
        const corners: Array<[number, number]> = [
          [cx, cz - rInner], // N
          [cx - rInner, cz], // W
          [cx, cz + rInner], // S
          [cx + rInner, cz], // E
        ]
        for (let f = 0; f < 4; f++) {
          const c0 = corners[f]!
          const c1 = corners[(f + 1) & 3]!
          const mx = (c0[0] + c1[0]) * 0.5 - cx
          const mz = (c0[1] + c1[1]) * 0.5 - cz
          const nl = Math.hypot(mx, mz) || 1
          sb.crt.quad(
            [c0[0], bh - 0.04, c0[1]],
            [c0[0], 0.04, c0[1]],
            [c1[0], 0.04, c1[1]],
            [c1[0], bh - 0.04, c1[1]],
            [mx / nl, 0, mz / nl],
            [0, 1],
            [0, 0],
            [1, 0],
            [1, 1],
          )
        }
        sb.crt.quad(
          [cx, bh - 0.02, cz - rInner],
          [cx - rInner, bh - 0.02, cz],
          [cx, bh - 0.02, cz + rInner],
          [cx + rInner, bh - 0.02, cz],
          [0, 1, 0],
          [0.5, 1],
          [0, 0.5],
          [0.5, 0],
          [1, 0.5],
        )

        // Dark molded CRT bezel wireframe corner ribs + top/bottom collar rings
        const rib = 0.055
        const outerCorners: Array<[number, number]> = [
          [cx, cz - rOuter], // N
          [cx - rOuter, cz], // W
          [cx, cz + rOuter], // S
          [cx + rOuter, cz], // E
        ]
        for (let f = 0; f < 4; f++) {
          const oc = outerCorners[f]!
          sb.bezel.box(oc[0] - rib, 0, oc[1] - rib, oc[0] + rib, bh + 0.02, oc[1] + rib, COL_VIEW_SIDE_B_BEZEL, COL_VIEW_SIDE_B_BEZEL)
        }
        // Top & bottom neon-rimmed bezel collar diamonds (CCW outward winding)
        const capCol = COL_VIEW_SIDE_B_BEZEL
        for (let f = 0; f < 4; f++) {
          const o0 = outerCorners[f]!
          const o1 = outerCorners[(f + 1) & 3]!
          const mx = (o0[0] + o1[0]) * 0.5 - cx
          const mz = (o0[1] + o1[1]) * 0.5 - cz
          const nl = Math.hypot(mx, mz) || 1
          const nx = mx / nl
          const nz = mz / nl
          // Top collar rail
          sb.bezel.quad([o0[0], bh + 0.025, o0[1]], [o0[0], bh - 0.055, o0[1]], [o1[0], bh - 0.055, o1[1]], [o1[0], bh + 0.025, o1[1]], [nx, 0, nz], [0, 1], [0, 0], [1, 0], [1, 1], capCol)
          // Magenta phosphor top trim bead
          sb.bezel.quad([o0[0], bh + 0.04, o0[1]], [o0[0], bh + 0.02, o0[1]], [o1[0], bh + 0.02, o1[1]], [o1[0], bh + 0.04, o1[1]], [nx, 0.4, nz], [0, 1], [0, 0], [1, 0], [1, 1], COL_VIEW_SIDE_B_TRIM)
          // Bottom collar rail
          sb.bezel.quad([o0[0], 0.06, o0[1]], [o0[0], 0, o0[1]], [o1[0], 0, o1[1]], [o1[0], 0.06, o1[1]], [nx, 0, nz], [0, 1], [0, 0], [1, 0], [1, 1], capCol)
        }

        sideBLightPool.push({
          x: cx,
          y: cz,
          r: 2.2,
          color: '#3ef0ff',
          a: 0.34,
          z: gy + 0.55,
        })
      }
    }

    // 2. Trace glossy ferric-oxide analog magnetic cassette-tape tracks linking nearby view blocks!
    const linked = new Set<string>()
    const emitTapeRun = (ax: number, az: number, bx: number, bz: number) => {
      const dx = bx - ax
      const dz = bz - az
      const dist = Math.hypot(dx, dz)
      if (dist < 0.25) return
      const steps = Math.max(1, Math.ceil(dist))
      const hw = 0.055
      const sx = (-dz / dist) * hw
      const sz = (dx / dist) * hw
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps
        const t1 = (s + 1) / steps
        const px0 = ax + dx * t0
        const pz0 = az + dz * t0
        const px1 = ax + dx * t1
        const pz1 = az + dz * t1
        const mx = (px0 + px1) * 0.5
        const mz = (pz0 + pz1) * 0.5
        const y0 = a.getGroundElevation(px0, pz0) + 0.014
        const y1 = a.getGroundElevation(px1, pz1) + 0.014
        trackChunks.at(mx, mz).quad(
          [px0 - sx, y0, pz0 - sz],
          [px0 + sx, y0, pz0 + sz],
          [px1 + sx, y1, pz1 + sz],
          [px1 - sx, y1, pz1 - sz],
          [0, 1, 0],
          [t0 * dist, 0],
          [t0 * dist, 1],
          [t1 * dist, 1],
          [t1 * dist, 0],
        )
      }
    }

    for (let i = 0; i < blocks.length; i++) {
      const aBlk = blocks[i]!
      let bestJ = -1
      let bestDist = 11
      for (let j = 0; j < blocks.length; j++) {
        if (i === j) continue
        const bBlk = blocks[j]!
        const d = Math.abs(aBlk.col - bBlk.col) + Math.abs(aBlk.row - bBlk.row)
        if (d > 0 && d <= 10 && d < bestDist) {
          bestDist = d
          bestJ = j
        }
      }
      if (bestJ < 0) continue
      const lo = Math.min(i, bestJ)
      const hi = Math.max(i, bestJ)
      const key = `${lo}:${hi}`
      if (linked.has(key)) continue
      linked.add(key)

      const bBlk = blocks[bestJ]!
      const ax = aBlk.col + 0.5
      const az = aBlk.row + 0.5
      const bx = bBlk.col + 0.5
      const bz = bBlk.row + 0.5
      if (aBlk.col === bBlk.col || aBlk.row === bBlk.row) {
        emitTapeRun(ax, az, bx, bz)
      } else {
        // Crisp 90° magnetic tape Manhattan corner with tiny brass tape guide pin!
        emitTapeRun(ax, az, bx, az)
        emitTapeRun(bx, az, bx, bz)
        const gyCorner = a.getGroundElevation(bx, az)
        emitBrassBrad(baseChunks.at(bx, az), bx, gyCorner + 0.012, az, 0.05)
      }
    }

    if (trimMat) {
      viewBaseMeshes = baseChunks.mount(viewBaseRoot, trimMat, 'paper-view-slots', false, true)
    }
    if (oxideTapeMat) {
      viewTrackMeshes = trackChunks.mount(viewBaseRoot, oxideTapeMat, 'paper-view-tracks', false, true)
    }

    for (const entry of sideABuckets.values()) {
      const grp = new THREE.Group()
      grp.position.y = entry.y
      const meshes: THREE.Mesh[] = []
      if (!entry.trim.empty && trimMat) {
        const m = new THREE.Mesh(entry.trim.build(), trimMat)
        m.castShadow = true
        m.receiveShadow = true
        grp.add(m)
        meshes.push(m)
      }
      if (!entry.tape.empty && tapeMat) {
        const m = new THREE.Mesh(entry.tape.build(), tapeMat)
        m.castShadow = false
        m.receiveShadow = true
        grp.add(m)
        meshes.push(m)
      }
      if (meshes.length > 0) {
        viewSideARoot.add(grp)
        sideAElevGroups.push({ group: grp, meshes })
      }
    }

    for (const entry of sideBBuckets.values()) {
      const grp = new THREE.Group()
      grp.position.y = entry.y
      const meshes: THREE.Mesh[] = []
      if (!entry.bezel.empty && trimMat) {
        const m = new THREE.Mesh(entry.bezel.build(), trimMat)
        m.castShadow = true
        m.receiveShadow = true
        grp.add(m)
        meshes.push(m)
      }
      if (!entry.crt.empty && viewCrtMat) {
        const m = new THREE.Mesh(entry.crt.build(), viewCrtMat)
        m.castShadow = false
        m.receiveShadow = false
        grp.add(m)
        meshes.push(m)
      }
      if (meshes.length > 0) {
        viewSideBRoot.add(grp)
        sideBElevGroups.push({ group: grp, meshes })
      }
    }
    lastSideMix = -1
    lastDegauss = -1
    // Pre-warm both Side A & Side B CRT shader programs on frame 1 (sub-mm hidden scale) -> 0 hitch on first `V` flip!
    viewBlocksWarmFrames = sideAElevGroups.length > 0 || sideBElevGroups.length > 0 ? 1 : 0
  }

  /**
   * Build upright die-cut 8-bit paper tile cutouts partitioned into frustum-culled
   * `16×16` tile spatial chunks so Three.js automatically culls ~80-85% of off-screen
   * trees, bushes, lamps, signs, and furniture in both shadow and main passes!
   */
  function buildTileCutouts(a: PaperMapAtlas, m: MapState): void {
    cutoutMeshes = clearMeshes(cutoutMeshes, reliefRoot)
    if (a.cutouts.length === 0 || !cutoutMat) return

    const cutChunks = new ChunkedBuilders(a.cols, a.rows, false)
    const moving = m.moving

    const tiltRad = (10 * Math.PI) / 180
    const sinT = Math.sin(tiltRad)
    const cosT = Math.cos(tiltRad)
    const ny = sinT
    const nz = cosT

    const cellWUnits = CUTOUT_CELL_W / T
    const cellHUnits = CUTOUT_CELL_H / T
    const bottomPadUnits = (CUTOUT_CELL_H - (CUTOUT_PAD_TOP + T + 1)) / T

    for (let i = 0; i < a.cutouts.length; i++) {
      const inst = a.cutouts[i]!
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

      const hTotal = cellHUnits * slot.scaleH
      const yBot = groundY - bottomPadUnits * slot.scaleH
      const yTop = yBot + hTotal * cosT
      const zBot = cz
      const zTop = zBot - hTotal * sinT

      cutChunks.at(inst.col, inst.row).quad(
        [xLeft, yTop, zTop],
        [xLeft, yBot, zBot],
        [xRight, yBot, zBot],
        [xRight, yTop, zTop],
        [0, ny, nz],
        [u0, slot.v1],
        [u0, slot.v0],
        [u1, slot.v0],
        [u1, slot.v1],
      )
    }

    cutoutMeshes = cutChunks.mount(reliefRoot, cutoutMat, 'paper-cutouts', true, true, cutoutDepthMat)
  }

  /** The woods, cut anew only when a tree tile has changed. */
  function buildForest(a: PaperMapAtlas, m: MapState, focus: { x: number; y: number }): void {
    forest.build({
      mapId: m.id,
      look: a.look,
      cols: a.cols,
      rows: a.rows,
      isTree: (col, row) => m.tiles[row * a.cols + col] === 'T' && !a.isExitTile(col, row),
      groundY: (col, row) => a.elevations[row * a.cols + col] ?? 0,
      unprinted: UNPRINTED[m.id],
      focus,
    })
  }

  /** Initialize all textures, reuse persistent materials, and build 3D paper meshes for a newly entered map. */
  function initMap(world: World, s: GameState, focus: { x: number; y: number }): void {
    disposeMapResources()

    const a = createPaperMapAtlas(world, s)
    atlas = a
    currentMapId = s.map.id

    waveTexEven = createScallopWaveTexture(a.kind, a.look, 0)
    waveTexOdd = createScallopWaveTexture(a.kind, a.look, 1)

    if (!groundMat) {
      groundMat = createPaperSurfaceMaterial({
        map: a.groundTexture,
        fibreScale: 2.8,
        fibreStrength: 0.9,
        cutEdge: 0.25,
        foldCrease: 0.25,
        crtEmissive: 0.15,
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
        foldCrease: 0.55,
        crtEmissive: 0.72,
      })
      roofShingleTex = createRoofShingleTexture()
      roofBackMat = createPaperSurfaceMaterial({
        map: roofShingleTex,
        fibreScale: 2.2,
        fibreStrength: 0.85,
        cutEdge: 0.3,
        foldCrease: 0.45,
      })
      wallTopTex = new THREE.CanvasTexture(wallTopCanvas())
      wallTopTex.magFilter = wallTopTex.minFilter = THREE.NearestFilter
      wallTopTex.generateMipmaps = false
      wallTopTex.colorSpace = THREE.SRGBColorSpace
      wallTopTex.wrapS = wallTopTex.wrapT = THREE.RepeatWrapping
      wallTopMat = createPaperSurfaceMaterial({ map: wallTopTex, fibreScale: 2.2, fibreStrength: 0.85, cutEdge: 0.2, foldCrease: 0.2 })
      trimMat = createPaperSurfaceMaterial({
        vertexColors: true,
        fibreScale: 2.0,
        fibreStrength: 0.78,
        cutEdge: 0.45,
        foldCrease: 0.5,
      })
      tapeMat = createPaperPropMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
        side: THREE.DoubleSide,
        fibreScale: 1.4,
        fibreStrength: 0.5,
        cutEdge: 0.24,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
      oxideTapeMat = createCassetteTapeMaterial({
        color: '#24161a',
        iridescent: 0.85,
      })
      oxideTapeMat.side = THREE.DoubleSide
      viewCrtMat = createCrtScreenMaterial({
        color: '#14223a',
        emissiveColor: '#3ef0ff',
        scanlineScale: 1.0,
        curvature: 0.18,
        glassSheen: 0.65,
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
      waveMatEven = createPaperSurfaceMaterial({
        map: waveTexEven,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        fibreScale: 2.0,
        fibreStrength: 0.85,
        cutEdge: 0.5,
      })
      waveMatOdd = createPaperSurfaceMaterial({
        map: waveTexOdd,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        fibreScale: 2.0,
        fibreStrength: 0.85,
        cutEdge: 0.5,
      })
      zoneSharedPool = createZoneSharedPool()
    } else {
      // Swap textures in-place on persistent materials -> 0 WebGL program recompiles on map warps!
      groundMat.map = a.groundTexture
      archMat!.map = a.archTexture
      archMat!.emissiveMap = a.emissiveTexture
      cutoutMat!.map = a.cutoutTexture
      cutoutMat!.emissiveMap = a.cutoutEmissiveTexture
      cutoutDepthMat!.map = a.cutoutTexture
      waveMatEven!.map = waveTexEven
      waveMatOdd!.map = waveTexOdd
    }

    buildGroundAndWater(a, s.map)
    buildBuildings(a)
    buildWalls(a, s)
    buildViewBlocks(a)
    buildTileCutouts(a, s.map)
    buildForest(a, s.map, focus)

    zoneRig = buildZoneProps(zoneRoot, world, s, a, (tx, ty) => a.getGroundElevation(tx, ty), zoneSharedPool!)

    lastZoneKey = a.kind === 'dungeon' ? `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}` : ''
    lastMovingKey = s.map.moving.length ? s.map.moving.map(mv => `${mv.tx},${mv.ty}`).join(';') : ''
    lastK = -1
    lastWaveStopT = -1
    lastSideMix = -1
    lastDegauss = -1
  }

  const terrain: PaperTerrain = {
    get mapId() {
      return currentMapId
    },
    get atlas() {
      return atlas
    },
    unseen: false,
    get busy() {
      return !!zoneRig?.busy?.()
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
      sideMix = s.view === 'iso' ? 1 : 0,
      degaussPulse = 0,
      renderer?: THREE.WebGLRenderer,
    ): void {
      // (With nobody in it, as behind the title, the picture's own middle.)
      const focus = s.hero.x > -10 ? s.hero : { x: (cx + vw / 2) / T, y: (cy + vh / 2) / T }
      if (!atlas || currentMapId !== s.map.id) {
        initMap(world, s, focus)
      }
      const a = atlas!
      const { geometryDirty } = a.update(s, time, reduced, lights, night, cx, cy, vw, vh, poses, renderer)

      if (geometryDirty) {
        buildGroundAndWater(a, s.map)
        buildBuildings(a)
        buildWalls(a, s)
        buildViewBlocks(a)
        buildTileCutouts(a, s.map)
        buildForest(a, s.map, focus)
      } else {
        if (renderer) forest.more(renderer, focus)
        foresee(world, s)
        if (zoneWalls !== (sceneryState(a.mapId) === 'here')) buildWalls(a, s)
        // The zone's chunk has come and brought a ground.
        if (a.ground && a.ground !== shownGround) buildGroundAndWater(a, s.map)
        if (a.kind === 'dungeon') {
          const zk = `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}`
          if (zk !== lastZoneKey) {
            lastZoneKey = zk
            buildWalls(a, s)
          }
        }
        const mk = s.map.moving.length ? s.map.moving.map(mv => `${mv.tx},${mv.ty}`).join(';') : ''
        if (mk !== lastMovingKey) {
          lastMovingKey = mk
          buildTileCutouts(a, s.map)
        }
      }

      // Slide scalloped cut-paper water strips gently sideways on the stop-motion clock (skip when unchanged).
      const fps = Math.max(4, Math.min(24, poses || 12))
      const stopT = reduced ? 0 : Math.floor(time * fps) / fps
      if (stopT !== lastWaveStopT) {
        lastWaveStopT = stopT
        if (waveTexEven) {
          waveTexEven.offset.x = (stopT * 0.18 + Math.sin(stopT * 0.9) * 0.08) % 1
        }
        if (waveTexOdd) {
          waveTexOdd.offset.x = (-stopT * 0.14 + Math.cos(stopT * 0.8) * 0.09 + 0.5) % 1
        }
      }

      // Smoothly animate 3D Cassette Side A (`□`) ↔ Side B (`◇`) pop-up blocks (0 geometry rebuilds!).
      const sm = Math.max(0, Math.min(1, sideMix))
      const dg = Math.max(0, Math.min(1, degaussPulse))
      const warming = viewBlocksWarmFrames > 0
      if (
        (sideAElevGroups.length > 0 || sideBElevGroups.length > 0) &&
        (warming || Math.abs(sm - lastSideMix) > 1e-4 || Math.abs(dg - lastDegauss) > 1e-4)
      ) {
        lastSideMix = warming ? -1 : sm
        lastDegauss = dg
        if (warming) viewBlocksWarmFrames--
        const aOpen = smoothstep01(1 - sm)
        const bOpen = smoothstep01(sm)
        const aBounce = sm < 0.5 ? 1 + dg * 0.06 : 1
        const bBounce = sm >= 0.5 ? 1 + dg * 0.08 : 1
        const visA = warming || aOpen > 0.015
        const visB = warming || bOpen > 0.015
        const scaleA = aOpen > 0.015 ? (0.04 + 0.96 * aOpen) * aBounce : 0.001
        const scaleB = bOpen > 0.015 ? (0.04 + 0.96 * bOpen) * bBounce : 0.001

        viewSideARoot.visible = visA
        if (visA) {
          for (let i = 0; i < sideAElevGroups.length; i++) {
            sideAElevGroups[i]!.group.scale.y = scaleA
          }
        }
        viewSideBRoot.visible = visB
        if (visB) {
          for (let i = 0; i < sideBElevGroups.length; i++) {
            sideBElevGroups[i]!.group.scale.y = scaleB
          }
        }
      }

      // Push visible glowing CRT point lights for raised Side B (`◇`) blocks (pre-allocated, 0 allocations!).
      const viewTilesW = vw / T
      const viewTilesH = vh / T
      const focusX = (cx + vw * 0.5) / T
      const focusZ = (cy + vh * 0.5) / T
      if (sideBLightPool.length > 0 && sm > 0.2) {
        const halfW = viewTilesW * 0.5 + 2
        const halfH = viewTilesH * 0.5 + 2
        const glowAlpha = 0.34 * smoothstep01(sm) * (1 + dg * 0.3)
        for (let i = 0; i < sideBLightPool.length; i++) {
          const l = sideBLightPool[i]!
          if (
            l.x + l.r < focusX - halfW ||
            l.x - l.r > focusX + halfW ||
            l.y + l.r < focusZ - halfH ||
            l.y - l.r > focusZ + halfH
          ) {
            continue
          }
          l.a = glowAlpha
          lights.push(l)
        }
      }

      // Update per-biome Paper × CRT × Cassette set-pieces (12 fps stop-motion reels, lights, zero allocations).
      if (zoneRig) {
        zoneUpdateState.s = s
        zoneUpdateState.time = time
        zoneUpdateState.stopTime = stopT
        zoneUpdateState.reduced = reduced
        zoneUpdateState.night = night
        zoneUpdateState.sideMix = sm
        zoneUpdateState.degauss = dg
        zoneUpdateState.dark = terrain.unseen || (!!s.warp?.swapped && !!s.warp.hold)
        zoneRig.update(zoneUpdateState, lights, focusX, focusZ, viewTilesW, viewTilesH)
      }

      // Smooth k (0 -> 1) vertical relief scaling.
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
      disposePersistentMaterials()
      forest.dispose()
      terrainGroup.remove(waterRoot, groundRoot, reliefRoot)
      if (activeTerrain === terrain) activeTerrain = null
    },
  }

  activeTerrain = terrain
  return terrain
}
