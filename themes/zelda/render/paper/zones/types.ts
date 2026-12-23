/**
 * Shared contract for per-biome 3D Paper × Neon-CRT × Analog Cassette set-piece modules.
 *
 * Keeps the zone decorator modules (`townCoast`, `wildLabs`, `rooms`) strictly decoupled with zero circular dependencies, automatic
 * 16×16 spatial frustum chunking, and zero per-frame allocations.
 */
import type * as THREE from 'three'
import type { GameState, MapDef, MapKind, World } from '../../../types'
import type { Light } from '../../tiles'
import type { PaperMapAtlas } from '../atlas8bit'

/** Shared craft-paper, masking-tape, brass, vellum, ferric-oxide, and CRT materials. */
export interface ZoneMaterials {
  /** Vertex-colored matte craft paper (cutouts, folded slabs, origami facets). */
  readonly paper: THREE.MeshLambertMaterial
  /** Warm corrugated / kraft cardstock. */
  readonly kraft: THREE.MeshLambertMaterial
  /** Translucent serrated cream-tan masking tape. */
  readonly tape: THREE.MeshLambertMaterial
  /** Brushed brass paper-fastener brads. */
  readonly brass: THREE.MeshLambertMaterial
  /** Backlit translucent vellum / tissue-paper lantern material. */
  readonly tissue: THREE.MeshLambertMaterial
  /** Ferric-oxide iridescent analog magnetic cassette-tape ribbon. */
  readonly tapeOxide: THREE.MeshLambertMaterial
  /** Dark molded retro CRT housing / bezel. */
  readonly crtBezel: THREE.MeshLambertMaterial
  /** Default glowing scanline phosphor CRT glass screen. */
  readonly crtScreen: THREE.MeshLambertMaterial
}

/** Per-frame read-only animation & Cassette Side A/B state passed to `ZoneAnimator`s. */
export interface ZoneUpdateState {
  readonly time: number
  readonly stopTime: number
  readonly reduced: boolean
  readonly night: number
  /** 0 = Cassette Side A (craft paper) ↔ 1 = Cassette Side B (synthwave CRT phosphor). */
  readonly sideMix: number
  /** 0..1 decaying CRT degauss pulse triggered on Side A ↔ Side B flip. */
  readonly degauss: number
  /** An arrival is held in the dark until the scenery stands (`ZoneBuildContext.addBusy`): every frame counts, not every beat. */
  readonly dark: boolean
  /** The game as it is now (a build's own `state` is the one the map was built from). */
  readonly s: GameState
}

/** Zero-allocation per-frame / per-beat animator callback registered during `build()`. */
export type ZoneAnimator = (u: ZoneUpdateState) => void

/** Static or gently pulsing point light emitted by a CRT monitor, cassette, or tissue lamp. */
export interface ZoneLightDef {
  x: number
  y: number
  r: number
  color: string
  a: number
  z?: number
  fire?: boolean
  /** Optional pulse amplitude (0..0.3) and frequency (Hz) driven on `stopTime`. */
  pulseAmp?: number
  pulseHz?: number
  phase?: number
  /** Optional Side-B intensity multiplier (e.g. 1.45 for glowing CRT monitors). */
  sideBBoost?: number
}

export interface CrtMonitorOpts {
  x: number
  z: number
  y?: number
  rotY?: number
  scale?: number
  screenColor?: string
  bezelColor?: string
  antenna?: boolean
  paperFrame?: boolean
  lightRadius?: number
  lightAlpha?: number
  /** Optional custom CanvasTexture / Texture for bespoke CRT graphics. */
  screenMap?: THREE.Texture
}

export interface CassetteOpts {
  x: number
  z: number
  y?: number
  rotY?: number
  scale?: number
  /** `'upright'` billboard monument, `'flat'` floor prop, or `'angled'` easel stand. */
  stance?: 'upright' | 'flat' | 'angled'
  shellColor?: string
  labelColor?: string
  accentColor?: string
  spinSpeed?: number
  sideLabel?: 'A' | 'B'
}

export interface TapeRibbonOpts {
  x0: number
  y0: number
  z0: number
  x1: number
  y1: number
  z1: number
  sag?: number
  width?: number
  segments?: number
  twist?: number
}

export interface TissueLampOpts {
  x: number
  z: number
  y?: number
  height?: number
  radius?: number
  color?: string
  pole?: boolean
  lightRadius?: number
  lightAlpha?: number
}

export interface OrigamiMonumentOpts {
  x: number
  z: number
  y?: number
  rotY?: number
  scale?: number
  kind: 'pyramid' | 'spire' | 'arch' | 'crystal' | 'beacon' | 'booth'
  color: string
  accentColor?: string
  glowColor?: string
}

export type ZoneBoxMaterial = 'paper' | 'kraft' | 'crtBezel' | 'tissue' | 'tape' | 'brass'

/** Ergonomic Paper × Neon-CRT × Analog Cassette set-piece builder handed to each zone module. */
export interface ZoneKit {
  /** Emit a vertex-colored craft-paper box into the 16×16 frustum-culled chunk bucket. */
  addBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: string,
    mat?: ZoneBoxMaterial,
  ): void
  /** Emit a folded cardstock slab with cream cut-edge rim & optional masking-tape tabs. */
  addFoldedCard(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotY: number,
    color: string,
    taped?: boolean,
  ): void
  /** Emit a translucent serrated masking-tape strip at `(x, y, z)`. */
  addMaskingTape(
    x: number,
    y: number,
    z: number,
    length: number,
    width?: number,
    rotY?: number,
    tiltX?: number,
  ): void
  /** Emit a tiny 6-sided brass paper-fastener brad. */
  addBrassBrad(x: number, y: number, z: number, radius?: number): void
  /** Build a 3D retro curved-bezel CRT monitor/TV with glowing phosphor screen + light. */
  addCrtMonitor(opts: CrtMonitorOpts): void
  /** Build a 3D C-90 analog cassette with animated dual spinning hub reels (12 fps stop-motion). */
  addCassette(opts: CassetteOpts): void
  /** String a draped catenary ferric-oxide magnetic cassette-tape ribbon between two 3D points. */
  addTapeRibbon(opts: TapeRibbonOpts): void
  /** Build a glowing translucent tissue-paper / vellum lantern or pole lamp + light. */
  addTissueLamp(opts: TissueLampOpts): void
  /** Build a multi-facet folded-paper origami monument with cream crease ribs. */
  addOrigamiMonument(opts: OrigamiMonumentOpts): void
}

/** Build context provided to each matching `ZonePropModule` on map load. */
export interface ZoneBuildContext {
  readonly world: World
  readonly state: GameState
  readonly def: MapDef
  readonly mapId: string
  readonly kind: MapKind
  readonly look: string | undefined
  readonly cols: number
  readonly rows: number
  readonly atlas: PaperMapAtlas
  readonly materials: ZoneMaterials
  /** Exact stepped paper surface Y elevation at world `(tileX, tileY)`. */
  groundY(tileX: number, tileY: number): number
  /** True if tile is walkable open ground (not building, wall, water, pit, standee, or exit). */
  isOpenFloor(col: number, row: number): boolean
  /** Mount a dynamic animated `Object3D` (e.g. spinning cassette reel) on the zone group. */
  addDynamic(obj: THREE.Object3D): void
  /** Register a zero-allocation per-beat animator callback. */
  addAnimator(fn: ZoneAnimator): void
  /** Say whether something round the hero is still to be put up. */
  addBusy(fn: () => boolean): void
  /** Register a static/pulsing world light emitted by a CRT, cassette, or tissue lamp. */
  addLight(light: ZoneLightDef): void
  /** Register an owned geometry/material/texture for automatic disposal on map exit. */
  trackDisposable(res: { dispose(): void }): void
}

/** Self-contained decorator module for a group of maps / biomes. */
export interface ZonePropModule {
  readonly id: string
  /** Returns true if this module decorates `mapId` / `def`. */
  matches(mapId: string, def: MapDef): boolean
  /** Populate static chunked set-pieces, animators, and lights for the current map. */
  build(ctx: ZoneBuildContext, kit: ZoneKit): void
}

/** Mounted zone prop rig owned by `terrain.ts` for the currently active map. */
export interface ZonePropRig {
  update(
    u: ZoneUpdateState,
    lights: Light[],
    focusX: number,
    focusZ: number,
    viewW: number,
    viewH: number,
  ): void
  busy?(): boolean
  dispose(): void
}

/**
 * Persistent cross-map material & shared-geometry pool owned by `PaperTerrain`.
 * Reusing these across map warps eliminates WebGL program recompiles on every door transition.
 */
export interface ZoneSharedPool {
  readonly materials: ZoneMaterials
  /** Single vertex-colored CRT phosphor screen material unifying all monitor hues into 1 draw call. */
  readonly crtScreenVertexMat: THREE.MeshLambertMaterial
  getTissueMaterial(color: string): THREE.MeshLambertMaterial
  getReelGeometry(): THREE.BufferGeometry
  dispose(): void
}
