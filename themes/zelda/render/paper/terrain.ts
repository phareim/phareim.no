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
import { type Look, OPEN } from '../looks/base'
import { lookOf } from '../looks/index'
import type { GameState, MapKind, MapState, TileChar, World } from '../../types'
import { TILE } from '../../types'
import { isRamp, mapInfo, terrainRise } from '../../engine/index'
import { LAB } from '../labTiles'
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
  eavesOf,
  ridgeOf,
  type BuildingBox,
  type PaperMapAtlas,
  type PaperTier,
} from './atlas8bit'
import { createPaperForest, UNPRINTED } from './forest'
import { buildZoneProps, foresee, sceneryState } from './zones'
import { HANDMADE } from './handmade'
import { cutRock, rockKey } from './rock'
import { paintWallTops, WALL_TOP_TILES, wallTopCanvas } from './wallPrint'
import type { ZonePropRig } from './zones/types'

const T = TILE

/** Tile span per frustum-culled spatial chunk on large maps (>24×24). */
const CHUNK_SIZE = 16

/** Warm cream craft-paper core colours for folded edges, eaves & cut rims. */
const COL_PAPER_CORE = new THREE.Color('#f7f0db')
const COL_FENCE = new THREE.Color('#5a3040')
/** A fence's cream. (Its blue is under what the paper shader lights on Side B: the rails across us are cards, and stay card.) */
const COL_FENCE_EDGE = new THREE.Color('#dcc8a6')
/** The dark line inside every cut edge. */
const COL_INK = new THREE.Color('#150d2a')
const COL_GATE = new THREE.Color('#3a1c4c')
const COL_PAPER_EDGE_SHADE = new THREE.Color('#dfd3bc')
const COL_KRAFT_FLUTE_HI = new THREE.Color('#cbb690')
const COL_KRAFT_FLUTE_LO = new THREE.Color('#b39b74')
const COL_PAPER_WALL_CAP = new THREE.Color('#271c44')
const COL_PAPER_WALL_CAP_LAB = new THREE.Color('#182038')
const COL_PIER_WOOD = new THREE.Color('#5a3040')
const COL_SHORE_BANK = new THREE.Color('#3e3262')
const COL_TERRAIN_SIDE = new THREE.Color('#4a3c70')
const COL_STAGE = new THREE.Color('#3a2850')
const COL_STAGE_APRON = new THREE.Color('#1e1532')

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

const BOX_UV = [[0, 1], [0, 0], [1, 0], [1, 1]] as const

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

  /** Axis-aligned solid paper box (primarily for trim strips, eaves & sills). `ink`: the one point of the picture it is all of. */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    topCol?: THREE.Color,
    sideCol: THREE.Color | undefined = topCol,
    ink?: readonly [number, number],
  ): void {
    const [a, b, c, d] = ink ? [ink, ink, ink, ink] : BOX_UV
    // Top (+Y)
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], a, b, c, d, topCol)
    // South (+Z)
    this.quad([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, 0, 1], a, b, c, d, topCol)
    // North (-Z)
    this.quad([x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [0, 0, -1], a, b, c, d, sideCol)
    // East (+X)
    this.quad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [1, 0, 0], a, b, c, d, sideCol)
    // West (-X)
    this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], a, b, c, d, sideCol)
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

/** The strips a sheet of waves holds, one above another, all with the same scallops: they differ in the light on their crowns. */
const SWELL = { shore: 0, mid: 1, far: 2, bare: 3, fire: 4 } as const
type Swell = (typeof SWELL)[keyof typeof SWELL]
const SWELLS = 5
const WAVE_W = T * 8
const WAVE_H = 6

/** The sea's strips: cut paper in scallops, both even (top half) and odd (bottom half) variants packed into one sheet. */
function createScallopWaveTexture(kind: MapKind, look: string | undefined): THREE.CanvasTexture {
  const H = WAVE_H - 1
  const canvas = makeCanvas(WAVE_W, WAVE_H * SWELLS * 2)
  const g = canvas.getContext('2d')!
  let ink = { base: '#173e84', deep: '#0d2660', light: '#2a62b8', foam: '#7ce4ff' }
  if (look === 'lab') ink = { base: LAB.coolant, deep: LAB.coolantD, light: '#146e78', foam: LAB.coolantL }
  else if (kind !== 'overworld') ink = { base: '#14266a', deep: '#0c1848', light: '#23429a', foam: '#78dcff' }
  ink = lookOf(look).waves ?? ink
  // Long, unlike scallops; only the crown of each catches the light, less of it and on fewer the further out, and one of them has a cream edge.
  for (const variant of [0, 1] as const) {
    const arcs = variant ? [23, 17, 24, 21, 27, 16] : [19, 26, 19, 24, 15, 25]
    const yBase = variant * WAVE_H * SWELLS
    for (let swell = 0; swell < SWELLS; swell++) {
      const put = (c: string, x: number, y: number, h = 1) => { g.fillStyle = c; g.fillRect(x, yBase + swell * WAVE_H + y, 1, h) }
      let x = 0
      arcs.forEach((wide, n) => {
        const crown = swell === SWELL.shore ? 4 : swell === SWELL.mid ? (n % 3 === 2 ? 0 : 3) : swell === SWELL.far ? (n % 3 ? 0 : 2) : swell === SWELL.fire ? 7 : 0
        const lit = swell === SWELL.fire ? (n % 2 ? '#ffd27a' : '#ff9a4c') : n === 1 && swell === SWELL.shore ? PAPER_PALETTE.coreHex : ink.foam
        for (let i = 0; i < wide; i++, x++) {
          const e = Math.min(i, wide - 1 - i)
          const top = e < 2 ? 2 : e < 6 ? 1 : 0
          put(variant ? ink.light : ink.base, x, top, H - top)
          put(e > wide / 2 - crown ? lit : ink.light, x, top)
          // (Firelight lies on the wave's face as well.)
          if (swell === SWELL.fire && e > wide / 2 - crown + 2) put('#96506a', x, top + 1)
          if (e < 2) put(ink.deep, x, top)
          put(variant ? ink.base : ink.deep, x, H - 1)
        }
      })
    }
  }
  return repeatingTexture(canvas, THREE.ClampToEdgeWrapping)
}

function repeatingTexture(canvas: HTMLCanvasElement, wrapT: THREE.Wrapping): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = wrapT
  return tex
}

/** The shingles of `tiles.ts`, for the side of a roof that faces away: no name is written on that one. */
function createRoofShingleTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(T, T)
  const g = canvas.getContext('2d')!
  g.fillStyle = '#8c2e72'
  g.fillRect(0, 0, T, T)
  for (let row = 0; row < 4; row++) {
    g.fillStyle = '#5a1c4c'
    g.fillRect(0, row * 4 + 3, T, 1)
    g.fillStyle = '#b8468f'
    for (let i = row % 2 ? 2 : 0; i < T; i += 4) g.fillRect(i, row * 4, 2, 1)
  }
  return repeatingTexture(canvas, THREE.RepeatWrapping)
}

/** The window in a gable: somebody is in. Cut out, its ink line inside the cream. */
function createGableWindowTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(18, 18)
  const g = canvas.getContext('2d')!
  const ink = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
  ink('#dfd3bc', 0, 0, 18, 18)
  ink('#1a0f2a', 1, 1, 16, 16)
  ink('#8a5a78', 2, 2, 14, 13)
  ink('#1a0f2a', 3, 3, 12, 11)
  for (let y = 4; y < 13; y++) for (let x = 4; x < 14; x++) if (x !== 8 && x !== 9 && y !== 8) ink(y > 9 && (x + y) % 2 ? '#e08a4c' : '#ffd27a', x, y, 1, 1)
  // (A plant on the sill.)
  ink('#1a0f2a', 11, 10, 2, 3)
  ink('#1a0f2a', 10, 9, 1, 2)
  ink('#b98aa0', 2, 15, 14, 1)
  return repeatingTexture(canvas, THREE.ClampToEdgeWrapping)
}

/** The boards of a house's front, for its sides: one storey high; over it (the gable) the boards go on. */
function createBoardTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(T, T * 2)
  const g = canvas.getContext('2d')!
  const ink = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
  ink(OPEN.wall, 0, 0, T, T * 2)
  for (let i = 0; i < T; i += 4) ink(OPEN.wallD, i, 0, 1, T * 2)
  ink(OPEN.wallL, 5, 7, 3, 1)
  ink(OPEN.wallL, 9, 20, 3, 1)
  ink(OPEN.wallD, 13, 13, 3, 1)
  ink(OPEN.wallD, 1, 25, 3, 1)
  ink('#1a0f2a', 0, T * 2 - 2, T, 2)
  return repeatingTexture(canvas, THREE.ClampToEdgeWrapping)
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
  const zoneRoot = new THREE.Group()
  zoneRoot.name = 'paper-zone-root'
  reliefRoot.add(zoneRoot)
  terrainGroup.add(waterRoot, groundRoot, reliefRoot)
  /** The woods (tile 'T'), cut in sheets: `forest.ts`. */
  const forest = createPaperForest(reliefRoot)

  let atlas: PaperMapAtlas | null = null
  let zoneRig: ZonePropRig | null = null
  let zoneWalls = true
  let currentMapId = ''
  let worn: Look | undefined
  let lastZoneKey = ''
  let lastMovingKey = ''
  let lastK = -1
  let lastWaveStopT = -1

  // Persistent materials reused across map warps (disposed ONLY in `PaperTerrain.dispose()`) -> 0 shader recompiles!
  let groundMat: THREE.MeshLambertMaterial | null = null
  /** The ground of the map's own that the mounted quads wear. */
  let shownGround: PaperMapAtlas['ground'] = null
  let archMat: THREE.MeshLambertMaterial | null = null
  let roofShingleTex: THREE.CanvasTexture | null = null
  let roofBackMat: THREE.MeshLambertMaterial | null = null
  let boardMat: THREE.MeshLambertMaterial | null = null
  let gableMat: THREE.MeshLambertMaterial | null = null
  let wallTopTex: THREE.CanvasTexture | null = null
  let wallTopMat: THREE.MeshLambertMaterial | null = null
  /** Whose walls the tops are printed for now. */
  let printedAs = ''
  let trimMat: THREE.MeshLambertMaterial | null = null
  let rockMat: THREE.MeshLambertMaterial | null = null
  let cutoutMat: THREE.MeshLambertMaterial | null = null
  let cutoutDepthMat: THREE.MeshDepthMaterial | null = null
  let waveMat: THREE.MeshLambertMaterial | null = null

  // Per-map wave texture (disposed cleanly on map swap while `waveMat` persists).
  let waveTex: THREE.CanvasTexture | null = null

  // Spatially chunked mesh lists owned per map (frustum-culled per 16×16 tile chunk).
  let groundMeshes: THREE.Mesh[] = []
  let raisedGroundMeshes: THREE.Mesh[] = []
  let groundRimMeshes: THREE.Mesh[] = []
  let waveMeshes: THREE.Mesh[] = []
  let buildingMeshes: THREE.Mesh[] = []
  let roofBackMeshes: THREE.Mesh[] = []
  let buildingTrimMeshes: THREE.Mesh[] = []
  let wallMeshes: THREE.Mesh[] = []
  let wallTrimMeshes: THREE.Mesh[] = []
  let rockMeshes: THREE.Mesh[] = []
  let rockTex: THREE.DataTexture | null = null
  let rockWas = ''
  let wallTopMeshes: THREE.Mesh[] = []
  let cutoutMeshes: THREE.Mesh[] = []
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

  /** Dispose per-map geometries, atlas textures, and wave textures while keeping persistent materials alive! */
  function disposeMapResources(): void {
    zoneRig?.dispose()
    zoneRig = null

    groundMeshes = clearMeshes(groundMeshes, groundRoot)
    raisedGroundMeshes = clearMeshes(raisedGroundMeshes, groundRoot)
    groundRimMeshes = clearMeshes(groundRimMeshes, groundRoot)
    waveMeshes = clearMeshes(waveMeshes, waterRoot)
    buildingMeshes = clearMeshes(buildingMeshes, reliefRoot)
    roofBackMeshes = clearMeshes(roofBackMeshes, reliefRoot)
    buildingTrimMeshes = clearMeshes(buildingTrimMeshes, reliefRoot)
    wallMeshes = clearMeshes(wallMeshes, reliefRoot)
    wallTrimMeshes = clearMeshes(wallTrimMeshes, reliefRoot)
    rockMeshes = clearMeshes(rockMeshes, reliefRoot)
    rockTex?.dispose()
    rockTex = null
    rockWas = ''
    wallTopMeshes = clearMeshes(wallTopMeshes, reliefRoot)
    cutoutMeshes = clearMeshes(cutoutMeshes, reliefRoot)

    waveTex?.dispose()
    atlas?.dispose()

    waveTex = null
    atlas = null
    currentMapId = ''
    lastZoneKey = ''
    lastMovingKey = ''
    lastWaveStopT = -1
  }

  /** Dispose persistent terrain materials on full `PaperTerrain.dispose()`. */
  function disposePersistentMaterials(): void {
    groundMat?.dispose()
    archMat?.dispose()
    roofBackMat?.dispose()
    roofShingleTex?.dispose()
    boardMat?.map?.dispose()
    boardMat?.dispose()
    gableMat?.map?.dispose()
    gableMat?.dispose()
    wallTopTex?.dispose()
    wallTopMat?.dispose()
    trimMat?.dispose()
    rockMat?.dispose()
    cutoutMat?.dispose()
    cutoutDepthMat?.dispose()
    waveMat?.dispose()

    groundMat = null
    archMat = null
    roofBackMat = null
    roofShingleTex = null
    boardMat = null
    gableMat = null
    wallTopTex = null
    wallTopMat = null
    printedAs = ''
    trimMat = null
    rockMat = null
    cutoutMat = null
    cutoutDepthMat = null
    waveMat = null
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
    raisedGroundMeshes = clearMeshes(raisedGroundMeshes, groundRoot)
    groundRimMeshes = clearMeshes(groundRimMeshes, groundRoot)
    waveMeshes = clearMeshes(waveMeshes, waterRoot)

    const cols = a.cols
    const rows = a.rows
    const groundChunks = new ChunkedBuilders(cols, rows, false)
    const raisedGroundChunks = new ChunkedBuilders(cols, rows, false)
    const rimChunks = new ChunkedBuilders(cols, rows, true)
    const waveChunks = new ChunkedBuilders(cols, rows, false)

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
      if (yLipBot > yLo + 0.008 && nz > -0.5) {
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

      // 3. Lower bank / pier skirt
      if (yNext > yLo + 0.005) {
        const lowerCol =
          tileHi === '=' ? COL_PIER_WOOD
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

    // How many tiles from land each stretch of open water is (the map's edge is no land), up to nine.
    const offshore = new Uint8Array(cols * rows)
    const reach = (x: number, y: number, d: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? 9 : offshore[y * cols + x]! + d)
    for (let i = 0; i < offshore.length; i++) if (a.tiers[i] === 'water') offshore[i] = Math.min(9, reach(i % cols - 1, Math.floor(i / cols), 1), reach(i % cols, Math.floor(i / cols) - 1, 1))
    for (let i = offshore.length - 1; i >= 0; i--) if (offshore[i]) offshore[i] = Math.min(offshore[i]!, reach(i % cols + 1, Math.floor(i / cols), 1), reach(i % cols, Math.floor(i / cols) + 1, 1))

    /** Fires burning by the water, and the first row of it south of each: their light lies on it, towards the one who looks. */
    const fires: Array<{ x: number; y: number }> = []
    for (const n of m.npcs) {
      if (n.look !== 'bonfire') continue
      for (let y = Math.floor(n.y); y < Math.min(rows, n.y + 4); y++) if (a.tiers[y * cols + Math.floor(n.x)] === 'water') { fires.push({ x: n.x, y }); break }
    }
    /** The lane on one row of waves, from and to: wider, looser and with more gaps the further from the fire. */
    const laneOn = (row: number, x: number): readonly [number, number] | null => {
      for (const f of fires) {
        const out = row / 2 - f.y
        if (out < 0 || out > 8 || Math.abs(x + 0.5 - f.x) > 4 || hash01(row, 3, 77) < (out - 1.5) * 0.075) continue
        const half = 0.45 + out * 0.12 + hash01(row, 1, 77) * 0.5
        const mid = f.x + (hash01(row, 2, 77) - 0.5) * (0.4 + out * 0.12)
        return [Math.round((mid - half) * T) / T, Math.round((mid + half) * T) / T]
      }
      return null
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

        // 1. Recessed water sheet (batched with flat ground) & merged scalloped cut-paper wave strips (also under '=' pier/bridge!).
        if (tier === 'water' || t === '=') {
          const wy = TIER_Y.water - 0.02
          groundChunks.at(x, y).quad(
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
            const zTop = zFoot - 0.26
            const yFoot = TIER_Y.water - 0.03
            const yTop = TIER_Y.water + 0.13 + sub * 0.015
            const row = y * 2 + sub
            const variant = row & 1
            const target = waveChunks.at(x, y)
            // Each row begins somewhere else on the sheet, and one in four has no light on it: else the crowns stand in columns.
            const from = Math.floor(hash01(row, 5, 23) * WAVE_W) / WAVE_W
            const out = offshore[idx]! + hash01(row, 6, 23) * 2
            const swell = hash01(row, 7, 23) > 0.76 ? SWELL.bare : out < 2.5 ? SWELL.shore : out < 5 ? SWELL.mid : SWELL.far
            const cut = (x0: number, x1: number, kind: Swell) => {
              if (x1 <= x0) return
              const [u0, u1] = [from + x0 / 8, from + x1 / 8]
              const v1 = 1 - (variant * SWELLS + kind) / (SWELLS * 2)
              const v0 = v1 - (WAVE_H - 1) / (WAVE_H * SWELLS * 2)
              target.quad([x0, yTop, zTop], [x0, yFoot, zFoot], [x1, yFoot, zFoot], [x1, yTop, zTop], [0, 0.58, 0.81], [u0, v1], [u0, v0], [u1, v0], [u1, v1])
            }
            const lane = laneOn(row, x)
            if (!lane || lane[1] <= x || lane[0] >= x + 1) { cut(x, x + 1, swell); continue }
            cut(x, lane[0], swell)
            cut(Math.max(x, lane[0]), Math.min(x + 1, lane[1]), SWELL.fire)
            cut(lane[1], x + 1, swell)
          }
          if (tier === 'water') continue
        }

        // 2. Terrain ramp slopes (raised shadow casters).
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
          raisedGroundChunks.at(x, y).quad(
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

        // (One sees the floor between the bars of a laser gate.)
        if (t === 'X') groundChunks.at(x, y).quad([x, elev, y], [x, elev, y + 1], [x + 1, elev, y + 1], [x + 1, elev, y], [0, 1, 0], uvNW, uvSW, uvSE, uvNE)

        // 3. Regular stepped craft-paper ground tile (skip under solid walls; only overhanging piers/terraces cast shadows).
        if (tier !== 'wall') {
          const castSlab = t === '=' || (!!m.terrain && terrainRise(m, x, y) > 0)
          ;(castSlab ? raisedGroundChunks : groundChunks).at(x, y).quad(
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
      groundMeshes = groundChunks.mount(groundRoot, floor, 'paper-ground', false, true)
      raisedGroundMeshes = raisedGroundChunks.mount(groundRoot, floor, 'paper-ground-raised', true, true)
    }
    if (trimMat) {
      groundRimMeshes = rimChunks.mount(groundRoot, trimMat, 'paper-ground-rim', true, true)
    }
    if (waveMat) {
      waveMeshes = waveChunks.mount(waterRoot, waveMat, 'paper-waves', false, true)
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
    if (a.buildings.length === 0 || HANDMADE[a.mapId]?.houses) return

    const meshChunks = new ChunkedBuilders(a.cols, a.rows, false)
    const roofBackChunks = new ChunkedBuilders(a.cols, a.rows, false)
    const sideChunks = new ChunkedBuilders(a.cols, a.rows, false)
    const trimChunks = new ChunkedBuilders(a.cols, a.rows, true)
    const windowChunks = new ChunkedBuilders(a.cols, a.rows, false)

    for (const b of a.buildings) {
      const cx = (b.x0 + b.x1) * 0.5
      const cy = (b.y0 + b.y1) * 0.5
      emitFoldedBuilding(
        a,
        b,
        meshChunks.at(cx, cy),
        roofBackChunks.at(cx, cy),
        sideChunks.at(cx, cy),
        trimChunks.at(cx, cy),
        windowChunks.at(cx, cy),
      )
    }

    if (archMat) {
      buildingMeshes = meshChunks.mount(reliefRoot, archMat, 'paper-buildings', true, true)
    }
    if (roofBackMat) {
      roofBackMeshes = roofBackChunks.mount(reliefRoot, roofBackMat, 'paper-roof-backs', true, true)
    }
    if (boardMat) {
      roofBackMeshes.push(...sideChunks.mount(reliefRoot, boardMat, 'paper-building-sides', true, true))
    }
    if (gableMat) {
      roofBackMeshes.push(...windowChunks.mount(reliefRoot, gableMat, 'paper-gable-windows', false, true))
    }
    if (trimMat) {
      buildingTrimMeshes = trimChunks.mount(reliefRoot, trimMat, 'paper-building-trim', true, true)
    }
  }

  function emitFoldedBuilding(
    a: PaperMapAtlas,
    b: BuildingBox,
    meshB: MeshBuilder,
    roofBackB: MeshBuilder,
    sideB: MeshBuilder,
    trimB: MeshBuilder,
    windowB: MeshBuilder,
  ): void {
    const x0 = b.x0
    const x1 = b.x1 + 1
    const z0 = b.y0
    const z1 = b.y1 + 1
    const depth = z1 - z0
    const yBase = 0.0
    const yWall = eavesOf(b)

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

    if (b.hall && b.doorCols[0] !== undefined) {
      // Project the striped lintel over the step, with a row of lights on its lip.
      const l = b.doorCols[0] - 0.5
      const r = l + 2
      const v = b.wallTopRow
      const y = yWall - 0.28
      const z = z1 + 0.48
      meshB.quad(
        [l, yWall, z1], [l, y, z], [r, y, z], [r, yWall, z1], [0, 0.86, 0.5],
        mapUV(a, l, v), mapUV(a, l, v + 5 / T), mapUV(a, r, v + 5 / T), mapUV(a, r, v),
      )
      meshB.quad(
        [l, y, z], [l, y - 0.19, z], [r, y - 0.19, z], [r, y, z], [0, 0, 1],
        mapUV(a, l, v + 5 / T), mapUV(a, l, v + 8 / T), mapUV(a, r, v + 8 / T), mapUV(a, r, v + 5 / T),
      )
    }

    // The sides are boarded (a texture of their own: the map's picture has nothing for them).
    const board = (z: number, y: number): [number, number] => [z, y / yWall]
    sideB.quad([x0, yWall, z0], [x0, yBase, z0], [x0, yBase, z1], [x0, yWall, z1], [-1, 0, 0], board(z0, yWall), board(z0, 0), board(z1, 0), board(z1, yWall))
    sideB.quad([x1, yWall, z1], [x1, yBase, z1], [x1, yBase, z0], [x1, yWall, z0], [1, 0, 0], board(z1, yWall), board(z1, 0), board(z0, 0), board(z0, yWall))
    // North back wall (-Z) for solid shadow casting
    sideB.quad([x1, yWall, z0], [x1, yBase, z0], [x0, yBase, z0], [x0, yWall, z0], [0, 0, -1], board(x1, yWall), board(x1, 0), board(x0, 0), board(x0, yWall))

    // 2. Pitched folded-cardboard roof with overhanging cream craft-paper eaves!
    const eaveX = 0.22
    const eaveS = 0.14
    const eaveN = 0.1
    const rx0 = x0 - eaveX
    const rx1 = x1 + eaveX
    const zEaveS = z1 + eaveS
    const zEaveN = z0 - eaveN

    if (b.roofRows >= 1 && depth >= 3) {
      const { y: yRidge, z: zRidge } = ridgeOf(b)
      const frontSpan = zEaveS - zRidge
      const yPitch = yRidge - yWall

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
      if (b.hall) {
        // Repeat a clear strip of the front slate down the back, outside the neon sign.
        const u = b.x0 + 4 / T
        const v = b.y0 + 3 / T
        for (let x = rx0; x < rx1; x += 0.5) {
          const end = Math.min(x + 0.5, rx1)
          const right = u + end - x
          meshB.quad(
            [x, yWall, zEaveN], [x, yRidge, zRidge], [end, yRidge, zRidge], [end, yWall, zEaveN],
            nBack, mapUV(a, u, v + backSpan), mapUV(a, u, v), mapUV(a, right, v), mapUV(a, right, v + backSpan),
          )
        }
      } else {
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
      }

      sideB.tri([x0, yRidge, zRidge], [x0, yWall, z0], [x0, yWall, z1], [-1, 0, 0], board(zRidge, yRidge), board(z0, yWall), board(z1, yWall))
      sideB.tri([x1, yRidge, zRidge], [x1, yWall, z1], [x1, yWall, z0], [1, 0, 0], board(zRidge, yRidge), board(z1, yWall), board(z0, yWall))

      // The verge: a cut edge down the gable's own two slopes, a pixel deep, and up under it the window.
      const p = 1 / T
      for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
        const out = x + s * eaveX
        for (const [z, dz] of [[zEaveS, 1], [zEaveN, -1]] as const) {
          const at = [[out, yRidge + 0.02, zRidge], [out, yRidge - p * 1.4, zRidge], [out, yWall - p * 1.4, z], [out, yWall + 0.02, z]] as Array<[number, number, number]>
          if (s * dz > 0) at.reverse()
          trimB.quad(at[0]!, at[1]!, at[2]!, at[3]!, [s, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1], COL_PAPER_CORE)
        }
        const [za, zb] = [zRidge - 9 * p * s, zRidge + 9 * p * s]
        const [w, y0] = [x + s * 0.012, 0.62]
        const y1 = y0 + 18 * p
        // (Left to right as one stands before it.)
        windowB.quad([w, y1, zb], [w, y0, zb], [w, y0, za], [w, y1, za], [s, 0, 0], [0, 1], [0, 0], [1, 0], [1, 1])
      }

      const trimT = 0.055
      trimB.box(rx0, yWall - trimT, zEaveS - 0.03, rx1, yWall + 0.015, zEaveS + 0.025, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
      trimB.box(rx0, yRidge - 0.015, zRidge - 0.032, rx1, yRidge + 0.035, zRidge + 0.032, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)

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
    }

    trimB.box(x0 - 0.015, yBase, z1 - 0.015, x0 + 0.025, yWall, z1 + 0.02, COL_PAPER_EDGE_SHADE)
    trimB.box(x1 - 0.025, yBase, z1 - 0.015, x1 + 0.015, yWall, z1 + 0.02, COL_PAPER_EDGE_SHADE)
    // The sides are cards as the front is: a cut edge along the ground and up the back corner.
    const q = 1 / T
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
      const [a0, a1] = [Math.min(x, x + s * 0.02), Math.max(x, x + s * 0.02)]
      trimB.box(a0, yBase, z0, a1, yBase + q, z1, COL_PAPER_EDGE_SHADE)
      trimB.box(a0, yBase, z0, a1, yWall, z0 + q, COL_PAPER_EDGE_SHADE)
    }

  }

  /** The rock outdoors, cut again only when the rock itself has changed. */
  function buildRock(a: PaperMapAtlas, m: MapState): void {
    const tile = (x: number, y: number) => m.tiles[y * a.cols + x]!
    const key = rockKey(a.cols, a.rows, tile)
    if (key === rockWas) return
    rockWas = key
    rockMeshes = clearMeshes(rockMeshes, reliefRoot)
    const chunks = new ChunkedBuilders(a.cols, a.rows, false)
    const pic = cutRock(a.cols, a.rows, tile, (x, y) => chunks.at(x, y))
    if (!pic) return
    rockTex?.dispose()
    rockTex = new THREE.DataTexture(pic.bytes as Uint8Array<ArrayBuffer>, pic.w, pic.h)
    rockTex.colorSpace = THREE.SRGBColorSpace
    rockTex.magFilter = rockTex.minFilter = THREE.NearestFilter
    rockTex.needsUpdate = true
    rockMat ??= createPaperSurfaceMaterial({ map: rockTex, fibreScale: 2.2, fibreStrength: 0.85, cutEdge: 0.1, foldCrease: 0.05 })
    rockMat.map = rockTex
    rockMeshes = chunks.mount(reliefRoot, rockMat, 'paper-rock', true, true)
  }

  /**
   * Build extruded 3D folded-card dungeon walls and open-front matchbox
   * interior room walls partitioned into frustum-culled 16×16 tile chunks.
   */
  function buildWalls(a: PaperMapAtlas, s: GameState): void {
    wallMeshes = clearMeshes(wallMeshes, reliefRoot)
    wallTrimMeshes = clearMeshes(wallTrimMeshes, reliefRoot)
    wallTopMeshes = clearMeshes(wallTopMeshes, reliefRoot)

    if (HANDMADE[a.mapId]?.walls) return
    if (a.kind === 'overworld') buildRock(a, s.map)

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

    /** A laser gate indoors is no wall but a cage of bars (`gate` below): the walls beside it show their sides. */
    const isGateAt = (x: number, y: number): boolean => a.kind !== 'overworld' && isWallAt(x, y) && m.tiles[y * cols + x] === 'X'

    const wallHeightAt = (x: number, y: number): number => {
      if (!isWallAt(x, y) || isGateAt(x, y)) return 0
      if (isInterior && y === rows - 1) return cutawayH
      if (isDungeon) {
        if (y === rows - 1) return cutawayH
        if (y === zSouth && x >= s.zone.x && x < s.zone.x + s.zone.w) {
          return cutawayH
        }
      }
      return fullH
    }

    /**
     * A laser gate: bars over the top and down each open side of its tile, so that it is a gate from the north, from the
     * south and in a side wall, with a rail along the edges they are bent over and one along the floor. Their light is a
     * pixel of the tile's own art, which flickers.
     */
    const gate = (x: number, y: number) => {
      const p = 1 / T
      const south = isDungeon && y === zSouth && x >= s.zone.x && x < s.zone.x + s.zone.w
      const h = south || y === rows - 1 ? 0.5 : fullH
      const open = (dx: number, dy: number) => !isWallAt(x + dx, y + dy)
      const barB = wallChunks.at(x, y)
      const railB = trimChunks.at(x, y)
      const [n, so, w, e] = [open(0, -1), open(0, 1), open(-1, 0), open(1, 0)]
      for (let i = 1; i < T; i += 4) {
        const ink = mapUV(a, x + (i + 1.5) * p, y + 0.5)
        const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => barB.box(x0, y0, z0, x1, y1, z1, undefined, undefined, ink)
        const [b0, b1] = [i * p, (i + 2) * p]
        bar(x + b0, h - 2 * p, y, x + b1, h - p, y + 1)
        if (so) bar(x + b0, 0, y + 1 - 2 * p, x + b1, h - p, y + 1 - p)
        if (n) bar(x + b0, 0, y + p, x + b1, h - p, y + 2 * p)
        if (w) bar(x + p, 0, y + b0, x + 2 * p, h - p, y + b1)
        if (e) bar(x + 1 - 2 * p, 0, y + b0, x + 1 - p, h - p, y + b1)
      }
      const rail = (x0: number, z0: number, x1: number, z1: number) => {
        for (const [y0, y1] of [[0, 2 * p], [h - 3 * p, h]] as const) {
          railB.box(x0, y0, z0, x1, y1, z1, COL_GATE)
          railB.box(x0, y1, z0, x1, y1 + p, z1, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
        }
      }
      if (so) rail(x, y + 1 - 2 * p, x + 1, y + 1)
      if (n) rail(x, y, x + 1, y + 2 * p)
      if (w) rail(x, y, x + 2 * p, y + 1)
      if (e) rail(x + 1 - 2 * p, y, x + 1, y + 1)
    }

    // A room stands on a stage: two sheets of board under it, each a step wider.
    if (isInterior && !ownTiles?.('#', 0, 0)) for (const [out, y1, c] of [[1.1, -0.06, COL_STAGE], [2.6, -0.24, COL_STAGE_APRON]] as const) {
      trimChunks.at(0, 0).box(-out, y1 - 0.14, -out, cols + out, y1, rows + out, COL_PAPER_EDGE_SHADE)
      trimChunks.at(0, 0).box(-out + 1 / T, y1 - 0.1, -out + 1 / T, cols + out - 1 / T, y1 + 0.004, rows + out - 1 / T, COL_INK)
      trimChunks.at(0, 0).box(-out + 2 / T, y1 - 0.1, -out + 2 / T, cols + out - 2 / T, y1 + 0.008, rows + out - 2 / T, c)
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        // A fence that runs away from us: its two rails, from the post before to this one.
        if (a.kind === 'overworld' && m.tiles[y * cols + x] === 'F' && y > 0 && m.tiles[(y - 1) * cols + x] === 'F') {
          for (const h of [0.24, 0.6]) {
            trimChunks.at(x, y).box(x + 0.15, h, y - 0.1, x + 0.27, h + 1 / T, y + 0.9, COL_FENCE_EDGE)
            trimChunks.at(x, y).box(x + 0.16, h - 1.5 / T, y - 0.1, x + 0.26, h, y + 0.9, COL_FENCE)
          }
        }
        if (!isWallAt(x, y)) continue
        const h = wallHeightAt(x, y)
        const t = m.tiles[y * cols + x]!
        if (ownTiles?.(t, x, y) || (a.kind === 'overworld' && isWallChar(t))) continue
        if (isGateAt(x, y)) { gate(x, y); continue }
        const below = y + 1 < rows ? m.tiles[(y + 1) * cols + x]! : '#'
        const isClassicFace =
          !isWallChar(below) && !(isDungeon && (below === 'L' || below === 'K'))
          || isDoorChar(t)
          || t === 'D'

        const wallB = wallChunks.at(x, y)
        const trimB = trimChunks.at(x, y)
        // Outdoors a gate is a card of its own, a pixel of cream round its bars.
        if (a.kind === 'overworld') {
          const p = 1 / T
          const z = y + 0.34
          trimB.box(x - p, 0, z - 0.05, x + 1 + p, 1 + p, z, COL_PAPER_CORE, COL_PAPER_EDGE_SHADE)
          wallB.quad([x, 1, z + 0.004], [x, 0, z + 0.004], [x + 1, 0, z + 0.004], [x + 1, 1, z + 0.004], [0, 0, 1], mapUV(a, x, y), mapUV(a, x, y + 1), mapUV(a, x + 1, y + 1), mapUV(a, x + 1, y))
          continue
        }

        const uvNW = mapUV(a, x, y)
        const uvSW = mapUV(a, x, y + 1)
        const uvSE = mapUV(a, x + 1, y + 1)
        const uvNE = mapUV(a, x + 1, y)

        const hS = wallHeightAt(x, y + 1)
        const hN = wallHeightAt(x, y - 1)
        const hE = wallHeightAt(x + 1, y)
        const hW = wallHeightAt(x - 1, y)

        // (A locked door in a side wall is seen from above, so it is there one must see what it is.)
        const sideDoor = (t === 'L' || t === 'K') && (!isWallAt(x - 1, y) || !isWallAt(x + 1, y))
        if (printed && !sideDoor) topQuad(x, y, h, t === '%')
        else if (sideDoor || (!isClassicFace && h > cutawayH + 0.05)) {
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

        // The cut edge of a wall's top: a pixel of cream, and the ink line inside it, on the world's own pixels.
        const p = 1 / T
        const [w0, w1] = [hW < h ? x + p : x, hE < h ? x + 1 - p : x + 1]
        const line = (ax: number, az: number, bx: number, bz: number) => trimB.box(ax, h - 0.01, az, bx, h + 0.006, bz, COL_INK)
        const rim = (ax: number, az: number, bx: number, bz: number, c: THREE.Color) => trimB.box(ax, h - 0.04, az, bx, h + 0.012, bz, c, COL_PAPER_EDGE_SHADE)
        if (hS < h) { rim(x, y + 1 - p, x + 1, y + 1.01, COL_PAPER_CORE); line(w0, y + 1 - 2 * p, w1, y + 1 - p) }
        if (hN < h) { rim(x, y - 0.01, x + 1, y + p, COL_PAPER_CORE); line(w0, y + p, w1, y + 2 * p) }
        if (hW < h) { rim(x - 0.01, y, x + p, y + 1, COL_PAPER_EDGE_SHADE); line(x + p, y, x + 2 * p, y + 1) }
        if (hE < h) { rim(x + 1 - p, y, x + 1.01, y + 1, COL_PAPER_EDGE_SHADE); line(x + 1 - 2 * p, y, x + 1 - p, y + 1) }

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
  function buildForest(a: PaperMapAtlas, world: World, m: MapState, focus: { x: number; y: number }, tall: boolean): void {
    forest.build({
      mapId: m.id,
      look: a.look,
      cols: a.cols,
      rows: a.rows,
      isTree: (col, row) => m.tiles[row * a.cols + col] === 'T' && !a.isExitTile(col, row),
      isHole: (col, row) => mapInfo(world, m.id).def.rows[row]?.[col] === 'O',
      groundY: (col, row) => a.elevations[row * a.cols + col] ?? 0,
      unprinted: UNPRINTED[m.id],
      focus,
      tall,
    })
  }

  /** Initialize all textures, reuse persistent materials, and build 3D paper meshes for a newly entered map. */
  function initMap(world: World, s: GameState, focus: { x: number; y: number }, tall: boolean): void {
    disposeMapResources()

    const a = createPaperMapAtlas(world, s)
    atlas = a
    currentMapId = s.map.id

    waveTex = createScallopWaveTexture(a.kind, a.look)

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
        cutEdge: 0.04,
        foldCrease: 0.04,
      })
      boardMat = createPaperSurfaceMaterial({ map: createBoardTexture(), fibreScale: 2.2, fibreStrength: 0.85, cutEdge: 0.1, foldCrease: 0.05 })
      const pane = createGableWindowTexture()
      gableMat = createPaperSurfaceMaterial({ map: pane, emissiveMap: pane, emissiveIntensity: 0.4, fibreScale: 2.2, fibreStrength: 0.6, cutEdge: 0, foldCrease: 0 })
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
      waveMat = createPaperSurfaceMaterial({
        map: waveTex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        fibreScale: 2.0,
        fibreStrength: 0.85,
        cutEdge: 0.5,
      })
    } else {
      // Swap textures in-place on persistent materials -> 0 WebGL program recompiles on map warps!
      groundMat.map = a.groundTexture
      archMat!.map = a.archTexture
      archMat!.emissiveMap = a.emissiveTexture
      cutoutMat!.map = a.cutoutTexture
      cutoutMat!.emissiveMap = a.cutoutEmissiveTexture
      cutoutDepthMat!.map = a.cutoutTexture
      waveMat!.map = waveTex
    }

    // Out of doors the cut edges (a house's corners and eaves, a bank) are lit on Side B, as the woods' are.
    ;(trimMat!.userData.paperUniforms as { uCrtEmissive: { value: number } }).uCrtEmissive.value = a.kind === 'overworld' ? 1 : 0

    buildGroundAndWater(a, s.map)
    buildBuildings(a)
    buildWalls(a, s)
    buildTileCutouts(a, s.map)
    buildForest(a, world, s.map, focus, tall)

    zoneRig = buildZoneProps(zoneRoot, world, s, a, (tx, ty) => a.getGroundElevation(tx, ty))

    lastZoneKey = a.kind === 'dungeon' ? `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}` : ''
    lastMovingKey = s.map.moving.length ? s.map.moving.map(mv => `${mv.tx},${mv.ty}`).join(';') : ''
    lastK = -1
    lastWaveStopT = -1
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
      // (Or the look it wears has come, with its zone's cards.)
      const look = lookOf(mapInfo(world, s.map.id).def.look)
      if (!atlas || currentMapId !== s.map.id || look !== worn) {
        worn = look
        initMap(world, s, focus, vw < vh)
      }
      const a = atlas!
      const { groundDirty, archDirty, cutoutsDirty, forestDirty } = a.update(s, time, reduced, lights, night, cx, cy, vw, vh, poses, renderer)

      if (groundDirty) buildGroundAndWater(a, s.map)
      if (archDirty) {
        buildBuildings(a)
        buildWalls(a, s)
        if (a.kind === 'dungeon') lastZoneKey = `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}`
      }
      if (cutoutsDirty) {
        buildTileCutouts(a, s.map)
        lastMovingKey = s.map.moving.length ? s.map.moving.map(mv => `${mv.tx},${mv.ty}`).join(';') : ''
      }
      if (forestDirty) {
        buildForest(a, world, s.map, focus, vw < vh)
      } else {
        if (renderer) forest.more(renderer, focus)
      }

      if (!archDirty) {
        foresee(world, s)
        if (zoneWalls !== (sceneryState(a.mapId) === 'here')) buildWalls(a, s)
        if (a.kind === 'dungeon') {
          const zk = `${s.zone.x},${s.zone.y},${s.zone.w},${s.zone.h}`
          if (zk !== lastZoneKey) {
            lastZoneKey = zk
            buildWalls(a, s)
          }
        }
      }
      if (!groundDirty && a.ground && a.ground !== shownGround) {
        // The zone's chunk has come and brought a ground.
        buildGroundAndWater(a, s.map)
      }
      if (!cutoutsDirty) {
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
        if (waveMat) {
          const uWaveOff = (waveMat.userData.paperUniforms as { uWaveOff?: { value: THREE.Vector2 } } | undefined)?.uWaveOff
          if (uWaveOff) {
            uWaveOff.value.set(
              Math.round(((stopT * 0.045 + Math.sin(stopT * 0.9) * 0.02) % 1) * WAVE_W) / WAVE_W,
              Math.round(((-stopT * 0.035 + Math.cos(stopT * 0.8) * 0.022) % 1) * WAVE_W) / WAVE_W,
            )
          }
        }
      }

      const viewTilesW = vw / T
      const viewTilesH = vh / T
      const focusX = (cx + vw * 0.5) / T
      const focusZ = (cy + vh * 0.5) / T
      // The zone's set pieces: their beat and their lights.
      if (zoneRig) {
        zoneUpdateState.s = s
        zoneUpdateState.time = time
        zoneUpdateState.stopTime = stopT
        zoneUpdateState.reduced = reduced
        zoneUpdateState.night = night
        zoneUpdateState.sideMix = Math.max(0, Math.min(1, sideMix))
        zoneUpdateState.degauss = Math.max(0, Math.min(1, degaussPulse))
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
