/** What a zone (the set pieces of a group of maps) is given to build with, and what it gives back. The zones know this file and not each other. */
import type * as THREE from 'three'
import type { GameState, MapDef, World } from '../../../types'
import type { Light } from '../../tiles'
import type { PaperMapAtlas } from '../atlas8bit'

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

/** Static or gently pulsing point light of a set piece. */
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
  /** Optional Side-B intensity multiplier. */
  sideBBoost?: number
  /** How much of it there is now, 0..1: what its piece does with it. */
  level?: (u: ZoneUpdateState) => number
}

/** Build context provided to each matching `ZonePropModule` on map load. */
export interface ZoneBuildContext {
  readonly world: World
  readonly state: GameState
  readonly def: MapDef
  readonly mapId: string
  readonly cols: number
  readonly rows: number
  readonly atlas: PaperMapAtlas
  /** Exact stepped paper surface Y elevation at world `(tileX, tileY)`. */
  groundY(tileX: number, tileY: number): number
  /** Mount a dynamic animated `Object3D` on the zone group. */
  addDynamic(obj: THREE.Object3D): void
  /** Register a zero-allocation per-beat animator callback. */
  addAnimator(fn: ZoneAnimator): void
  /** Say whether something round the hero is still to be put up. */
  addBusy(fn: () => boolean): void
  /** Register a static/pulsing world light of a set piece. */
  addLight(light: ZoneLightDef): void
  /** Register an owned geometry/material/texture for automatic disposal on map exit. */
  trackDisposable(res: { dispose(): void }): void
}

/** Self-contained decorator module for a group of maps / biomes. */
export interface ZonePropModule {
  readonly id: string
  /** Returns true if this module decorates `mapId` / `def`. */
  matches(mapId: string, def: MapDef): boolean
  /** Put up the set pieces, animators, and lights for the current map. */
  build(ctx: ZoneBuildContext): void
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
