/**
 * Paper Theatre × Neon-CRT ("Papirklipp + CRT") 3D WebGL2 stage, camera framing,
 * selective texel-snapped shadow rig, Side A <-> Side B cassette polarity lighting,
 * constant-slot point-light pool, and logical-pixel projection helpers.
 *
 * Coordinate contract (shared across paper-core, paper-world, paper-actors):
 *   1.0 unit = 1 game tile (TILE = 16 classic px)
 *   +X = East (tileX), +Z = South / toward viewer (tileY), +Y = Up (elevation)
 *   Camera looks North (-Z) from South-above (+Z, +Y), turn = 0.
 */
import * as THREE from 'three'
import { isLowPowerDevice } from '../../../../composables/useDeviceCapability'
import { lookOf } from '../looks/index'
import { STAIR_MID } from '../../world/stairs'
import type { FrameUI } from '../renderer'
import type { Look } from '../looks/base'
import type { MapKind, ViewSide } from '../../types'
import { TILE } from '../../types'
import { nightOf, type DayLook } from '../daylight'
import type { Light } from '../tiles'
import { PAPER_PALETTE, PAPER_UNIFORMS, disposePaperTextures, updatePaperClock } from './paperShader'

/** Number of dynamic pooled Three.js PointLights synced to `Picture.lights` each frame. */
export const MAX_STAGE_LIGHTS = 6

/** P5 Test Card channel-sweep overrides (only active during DEV MODE Test Card sweeps; null otherwise). */
export interface StageCardOverrides {
  maxMult?: number
  maxLamps?: number
}

let stageCardOverrides: StageCardOverrides | null = null

export function setStageCardOverrides(o: StageCardOverrides | null): void {
  stageCardOverrides = o
  if (typeof globalThis !== 'undefined') {
    (globalThis as { __zeldaStageCard?: StageCardOverrides | null }).__zeldaStageCard = o
  }
}

function readStageCardOverrides(): StageCardOverrides | null {
  const g = typeof globalThis !== 'undefined'
    ? (globalThis as { __zeldaStageCard?: StageCardOverrides | null }).__zeldaStageCard
    : undefined
  return g !== undefined ? g : stageCardOverrides
}

/** Camera FOV (degrees): moderate telephoto diorama lens so standees & roofs look crafted, not distorted. */
const STAGE_FOV = 34

/** Maximum render target dimension to keep SwiftShader / mobile GPUs fast and sharp. */
const MAX_BACKING_PX = 1440
/** How long a lost context is waited for (ms) before the stage is built on a new one. */
const LOST_MS = 4000

/** Texel-snapped directional shadow map resolution (1024² on low-power devices, 1536² on desktop). */
const SHADOW_MAP_SIZE_HIGH = 1536
const SHADOW_MAP_SIZE_LOW = 1024

export interface PaperLightingInput {
  ambientHex: string
  dayLook: DayLook | null
  mapKind: MapKind
  mapLook?: string
  lights: readonly Light[]
  /** Shadow opacity/strength param 0..1 (default 0.85). */
  shadowStrength?: number
  /** Current focus point in tiles for prioritizing nearby lights and fitting the shadow frustum. */
  focusX: number
  focusZ: number
  /** View size in tiles for shadow frustum bounds. */
  viewTilesW: number
  viewTilesH: number
  /** Current clock time (seconds) for stop-motion uniforms. */
  time: number
  /** Frame delta seconds (used when stage eases Side A <-> Side B internally). */
  dt?: number
  reducedMotion?: boolean
  poses?: number
  fibre?: number
  wobble?: number
  /** Active cassette polarity ('flat' = Side A Paper, 'iso' = Side B CRT). */
  viewSide?: ViewSide
  /** Optional externally eased Side B polarity 0..1 (overrides internal easing when supplied). */
  sideMix?: number
  /** Optional externally driven CRT degauss pulse 0..1 (overrides internal pulse when supplied). */
  degaussPulse?: number
  /** Compact hash of dynamic in-frustum shadow-casting NPCs/foes (throttled ≤15 Hz while hero stands). */
  actorStamp?: number
  /** Compact hash of hero position/height & map version (triggers immediate shadow refresh). */
  heroStamp?: number
}

export interface ProjectedPoint {
  /** Logical scene X in `0..vw` (`kit.scene()` pixel space). */
  x: number
  /** Logical scene Y in `0..vh` (`kit.scene()` pixel space). */
  y: number
  /** Logical scene pixels per 1 classic 8-bit pixel at this depth (`Stands.px`). */
  pxScale: number
  /** True when in front of the camera near plane. */
  visible: boolean
}

/**
 * A speck that wears `material` in the first picture it is part of, and in no other. Three links a shader program in the
 * first frame that needs it and throws it away with the last material that does: a thing that is seen once, for a second
 * (the STATIC KING's last light), would link in the middle of it. Whoever owns such a moment hands its material over
 * when its room is built, in the dark of a door, and never disposes of it.
 */
export function kept(material: THREE.Material): THREE.Mesh {
  const speck = new THREE.BufferGeometry()
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) speck.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3), n))
  const mesh = new THREE.Mesh(speck, material)
  mesh.frustumCulled = false
  mesh.onAfterRender = () => { mesh.visible = false }
  return mesh
}

export interface PaperStage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly skyGroup: THREE.Group
  readonly terrainGroup: THREE.Group
  readonly actorGroup: THREE.Group
  readonly fxGroup: THREE.Group
  /** Raw WebGL backing canvas (`renderer.domElement`). */
  readonly canvas: HTMLCanvasElement
  /** Composite 2D output canvas ready for `kit.present(..., stage.outputCanvas)`. */
  readonly outputCanvas: HTMLCanvasElement
  /** Current logical scene dimensions (`vw`, `vh`) and integer/float backing scale. */
  readonly size: { vw: number; vh: number; rw: number; rh: number; mult: number }
  /** Resolved camera focus in world tiles `(x = tileX, z = tileY)` after the last `updateCamera` call. */
  readonly focus: { x: number; z: number }
  /** Current Cassette Side-B mix (`0` = Side A craft paper, `1` = Side B CRT phosphor). */
  readonly sideBMix: number
  /** Current decaying CRT degauss pulse (`0..1`). */
  readonly degauss: number
  /** Resize WebGL & composite canvases to match `kit.size()` and `kit.screen().scale`. */
  resize(vw: number, vh: number, renderScale?: number): void
  /**
   * Frame the south-facing Paper Theatre camera (`turn = 0`), smoothly tilting from
   * straight top-down at `k = 0` (~88.5°) to rich diorama tilt (`tiltDeg`, default 50°) at `k = 1`.
   * When `heroFocus` is provided, zooms & clamps focus using Paper's actual visible span.
   */
  updateCamera(
    focusTileX: number,
    focusTileY: number,
    viewTilesW: number,
    viewTilesH: number,
    k: number,
    nudge: { x: number; y: number },
    mapKind: MapKind,
    mapCols: number,
    mapRows: number,
    tiltDeg?: number,
    heroFocus?: { x: number; y: number },
    look?: Look['stage'],
    /** The front page over the world: how much further off and lower down the picture is (`FrameUI.front`). */
    front?: FrameUI['front'],
  ): { focusX: number; focusZ: number }
  /** Sync key theatre light, Side A/B CRT mood, shadow frustum, stop-motion clock, and pooled point lights. */
  updateLighting(input: PaperLightingInput): void
  /** Request a directional shadow map re-render on the next `render()` call. */
  markShadowDirty(): void
  /** Render the 3D WebGL scene. */
  render(): void
  /**
   * Blit the 3D WebGL frame into `outputCanvas`, apply cached warm vignette & subtle Side-B CRT
   * phosphor/degauss interplay, and run `drawOverlay(ctx, vw, vh, mult)` in logical `vw × vh` pixels.
   */
  composite(
    drawOverlay?: (ctx: CanvasRenderingContext2D, vw: number, vh: number, mult: number) => void,
    paperVignette?: number,
  ): HTMLCanvasElement
  /** Project a world tile coordinate `(tileX, tileY, liftTiles)` into `kit.scene()` logical pixels. */
  projectToScene(tileX: number, tileY: number, liftTiles?: number): ProjectedPoint
  /**
   * The context went and has come back, or is long in coming: what was sent to it piece by piece is not sent again,
   * so all of it is to be made anew. Asked now and then.
   */
  stale(): boolean
  /** Release WebGL context, lights, and cached paper textures. */
  dispose(): void
}

const tmpVec = new THREE.Vector3()
const tmpTop = new THREE.Vector3()
const tmpRight = new THREE.Vector3()
const tmpColorA = new THREE.Color()
const tmpColorB = new THREE.Color()
const tmpColorC = new THREE.Color()
const CORE_COLOR = new THREE.Color(PAPER_PALETTE.coreHex)
const INTERIOR_WARM_TINT = new THREE.Color('#fff0e0')
const DUNGEON_HEMI_TINT = new THREE.Color('#9a88d4')
const SIDE_B_KEY_TINT = new THREE.Color('#b4e6ff')
const SIDE_B_HEMI_SKY = new THREE.Color('#422c9e')
const SIDE_B_HEMI_GROUND = new THREE.Color('#22114a')
const SIDE_B_AMBIENT = new THREE.Color('#402e8a')

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Create the Paper Theatre 3D stage backed by `THREE.WebGLRenderer` (WebGL2).
 * Throws if WebGL2 cannot be created so the caller can gracefully fall back.
 */
export function createPaperStage(): PaperStage {
  const lowPower = isLowPowerDevice()
  const shadowMapSize = lowPower ? SHADOW_MAP_SIZE_LOW : SHADOW_MAP_SIZE_HIGH
  const webglCanvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({
    canvas: webglCanvas,
    antialias: true,
    alpha: false,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  renderer.setPixelRatio(1)
  // (Asking whether a program linked is waiting for it.)
  renderer.debug.checkShaderErrors = import.meta.dev
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  // P4 #4: PCFShadowMap everywhere (Three r186 deprecates PCFSoftShadowMap and swaps it mid-draw, compiling desktop materials twice).
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // Keep 8-bit classic palette vibrant and colour-accurate (no ACES desaturation).
  renderer.toneMapping = THREE.NoToneMapping
  renderer.toneMappingExposure = 1.0

  const outputCanvas = document.createElement('canvas')
  const outCtx = outputCanvas.getContext('2d')!

  // Pre-baked radial vignette canvas (256×256) rebuilt only when vignette strength changes.
  const vignetteCanvas = document.createElement('canvas')
  vignetteCanvas.width = 256
  vignetteCanvas.height = 256
  const vignetteCtx = vignetteCanvas.getContext('2d')!
  let cachedVignetteKey = -1

  // Pre-baked Side-B CRT phosphor edge halation glow (256×256) — zero per-frame allocations.
  const crtEdgeCanvas = document.createElement('canvas')
  crtEdgeCanvas.width = 256
  crtEdgeCanvas.height = 256
  {
    const cg = crtEdgeCanvas.getContext('2d')!
    const grad = cg.createRadialGradient(128, 128, 96, 128, 128, 182)
    grad.addColorStop(0, 'rgba(47, 243, 255, 0)')
    grad.addColorStop(0.75, 'rgba(60, 120, 255, 0.08)')
    grad.addColorStop(1, 'rgba(255, 47, 160, 0.22)')
    cg.fillStyle = grad
    cg.fillRect(0, 0, 256, 256)
  }

  // Pre-baked 1×4 subtle CRT scanline pattern (cached once for Side-B / degauss finish).
  const scanTile = document.createElement('canvas')
  scanTile.width = 2
  scanTile.height = 4
  {
    const sg = scanTile.getContext('2d')!
    sg.fillStyle = 'rgba(10, 6, 24, 1)'
    sg.fillRect(0, 0, 2, 1)
    sg.fillStyle = 'rgba(47, 243, 255, 0.22)'
    sg.fillRect(0, 2, 2, 1)
  }
  const scanPattern = outCtx.createPattern(scanTile, 'repeat')

  const scene = new THREE.Scene()
  const bgColor = new THREE.Color('#1a1230')
  scene.background = bgColor

  const skyGroup = new THREE.Group()
  skyGroup.name = 'paper-sky'
  const terrainGroup = new THREE.Group()
  terrainGroup.name = 'paper-terrain'
  const actorGroup = new THREE.Group()
  actorGroup.name = 'paper-actors'
  const fxGroup = new THREE.Group()
  fxGroup.name = 'paper-fx'
  scene.add(skyGroup, terrainGroup, actorGroup, fxGroup)

  const camera = new THREE.PerspectiveCamera(STAGE_FOV, 16 / 10, 0.5, 220)

  // Warm theatre key light casting crisp layered paper shadows.
  const keyLight = new THREE.DirectionalLight('#ffdfb0', 1.55)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize)
  keyLight.shadow.bias = -0.0005
  keyLight.shadow.normalBias = 0.025
  keyLight.shadow.camera.near = 2
  keyLight.shadow.camera.far = 90
  scene.add(keyLight)
  scene.add(keyLight.target)

  // Coloured sky + warm ground-bounce fill so shadowed craft paper is tinted card, never black.
  const hemiLight = new THREE.HemisphereLight('#a89ce0', '#5e4a38', 0.82)
  scene.add(hemiLight)

  // Soft stage ambient lift.
  const ambientLight = new THREE.AmbientLight('#8e82c4', 0.42)
  scene.add(ambientLight)

  // Pooled dynamic point lights kept permanently `visible = true` so Three.js's active
  // `NUM_POINT_LIGHTS` macro never changes mid-walk (zero mid-game GLSL shader recompilations!).
  const pointLights: THREE.PointLight[] = []
  for (let i = 0; i < MAX_STAGE_LIGHTS; i++) {
    const pl = new THREE.PointLight('#ffd23f', 0, 0.01, 1.5)
    pl.castShadow = false
    pl.visible = true
    pl.position.set(0, -100, 0)
    scene.add(pl)
    pointLights.push(pl)
  }

  // Reusable zero-allocation light-ranking pool.
  interface RankedLight { light: Light | null; score: number }
  const rankedPool: RankedLight[] = Array.from({ length: 64 }, () => ({ light: null, score: 0 }))
  const ranked: RankedLight[] = []

  // Shadow-map dirty tracking: re-render immediately on camera move, hero move, key-light change,
  // Side A/B transition, or explicit dirty mark; throttle nearby NPC/foe-only movement to ≤15 Hz
  // while the hero stands, and skip completely when stationary.
  let shadowDirty = true
  let lastShadowHeroStamp = NaN
  let lastShadowActorStamp = NaN
  let lastShadowNpcTick = -1
  let lastShadowIdleTick = -1
  let lastShadowFocusX = NaN
  let lastShadowFocusZ = NaN
  let lastShadowDx = NaN
  let lastShadowDy = NaN
  let lastShadowDz = NaN
  let lastShadowCast = true
  let lastShadowMapKind = ''
  let lastShadowMapLook = ''
  let lastShadowSideB = -1

  // Cassette Side A <-> Side B internal easing + degauss pulse state.
  let sideBMix = 0
  let degauss = 0
  let lastViewSide: ViewSide | null = null

  function markShadowDirty(): void {
    shadowDirty = true
  }

  // (Nothing yet: the first `resize` must always set the canvas, whatever the screen.)
  const size = { vw: 320, vh: 200, rw: 0, rh: 0, mult: 2 }
  let lastRequestedScale = 2
  let lastOverrideMult: number | undefined
  const focus = { x: 0, z: 0 }
  // Actual zoomed visible tile span at the focus plane (updated each frame by `updateCamera`).
  let lastVisibleW = 16
  let lastVisibleZ = 12

  function resize(vw: number, vh: number, renderScale = 2): void {
    lastRequestedScale = renderScale
    const safeVw = Math.max(1, Math.round(vw))
    const safeVh = Math.max(1, Math.round(vh))
    // On zoomed mobile portraits `vw` is narrower (~156 logical px); keep backing width crisp (>= ~600 px) up to MAX_BACKING_PX.
    const minMult = safeVw < 240 ? Math.min(4, Math.ceil(600 / safeVw)) : 1
    let mult = Math.max(minMult, Math.min(3, renderScale || 2))
    const maxMult = readStageCardOverrides()?.maxMult
    lastOverrideMult = maxMult
    // Clamp Test Card `maxMult` AFTER `minMult` so MULT 2 sweeps take effect even on zoomed 375px portrait phones.
    if (typeof maxMult === 'number' && maxMult >= 1) mult = Math.min(mult, maxMult)
    const maxDim = Math.max(safeVw * mult, safeVh * mult)
    if (maxDim > MAX_BACKING_PX) {
      mult = Math.max(1, MAX_BACKING_PX / Math.max(safeVw, safeVh))
    }
    const rw = Math.max(1, Math.round(safeVw * mult))
    const rh = Math.max(1, Math.round(safeVh * mult))
    if (size.vw === safeVw && size.vh === safeVh && size.rw === rw && size.rh === rh) return

    size.vw = safeVw
    size.vh = safeVh
    size.rw = rw
    size.rh = rh
    size.mult = rw / safeVw

    renderer.setSize(rw, rh, false)
    if (outputCanvas.width !== rw || outputCanvas.height !== rh) {
      outputCanvas.width = rw
      outputCanvas.height = rh
    }
    camera.aspect = safeVw / safeVh
    camera.updateProjectionMatrix()
    shadowDirty = true
  }

  let lastDrop = ''

  function updateCamera(
    focusTileX: number,
    focusTileY: number,
    viewTilesW: number,
    viewTilesH: number,
    k: number,
    nudge: { x: number; y: number },
    mapKind: MapKind,
    mapCols: number,
    mapRows: number,
    tiltDeg = 50,
    heroFocus?: { x: number; y: number },
    look?: Look['stage'],
    front?: FrameUI['front'],
  ): { focusX: number; focusZ: number } {
    const ek = smoothstep01(k)
    const clampedTilt = Math.max(30, Math.min(72, tiltDeg))

    const aspect = Math.max(0.25, size.vw / Math.max(1, size.vh))
    if (Math.abs(camera.aspect - aspect) > 1e-4) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }

    const halfFov = ((STAGE_FOV * Math.PI) / 180) * 0.5
    const tanHalf = Math.tan(halfFov)
    const tanHalfX = tanHalf * aspect
    const isPortrait = aspect < 1

    // 1. At k = 0 match classic's exact vertical footprint so the turn handoff is seamless.
    const classicDist = Math.max(6, (Math.max(6, viewTilesH) * 0.5) / tanHalf)

    // 2. At k = 1 zoom into a cozy diorama framing:
    //    - Portrait / mobile (aspect < 1): governed by horizontal tile width (~8.8 overworld / ~9.6 indoors)
    //      so tall portrait viewTilesH never pulls the 3D camera far back.
    //    - Desktop / wide-format (aspect >= 1): comfortable breathing room (~11.3 vertical tiles overworld /
    //      ~11.5 indoors, up to ~20.8 / ~21.2 wide on 16:9 widescreen), while landscape phones (viewTilesH <= 10.2)
    //      stay cozy via `classicDist * 0.94`.
    let paperDist: number
    if (isPortrait) {
      const targetW = mapKind === 'overworld' ? 8.8 : 9.6
      paperDist = (targetW * 0.5) / tanHalfX
    } else {
      const targetH = mapKind === 'overworld' ? 11.3 : 11.5
      const targetW = mapKind === 'overworld' ? 20.8 : 21.2
      paperDist = Math.min((targetH * 0.5) / tanHalf, (targetW * 0.5) / tanHalfX)
    }
    const maxDistScale = isPortrait
      ? (mapKind === 'overworld' ? 0.94 : 0.98)
      : (viewTilesH <= 10.2 ? 0.94 : 0.96)
    paperDist = Math.max(6, Math.min(paperDist, classicDist * maxDistScale))
    // (A phone's rooms are tall enough to show their walls already.)
    const into = look && !isPortrait ? look : null
    if (into) paperDist *= into.far
    if (front) paperDist = lerp(paperDist, front.span * 0.5 / tanHalf, front.k)
    const dist = lerp(classicDist, paperDist, ek)

    // 3. Measure actual zoomed ground half-spans at k = 1 so camera clamping and north-horizon tilt
    //    match the real zoomed viewport on both desktop and portrait phones.
    const basePitchDeg = mapKind === 'overworld' ? clampedTilt : Math.min(72, clampedTilt + 3)
    const basePitchRad = (basePitchDeg * Math.PI) / 180
    const zoomedVertSpan = 2 * paperDist * tanHalf
    const paperHalfX = (zoomedVertSpan * aspect) * 0.5
    const zoomedHalfZ = (zoomedVertSpan * 0.5) / Math.max(0.35, Math.sin(basePitchRad))

    // 4. Resolve zoomed focus from `heroFocus` (when provided) instead of classic's wide portrait clamp,
    //    lerping cleanly from `(focusTileX, focusTileY)` at k = 0 to `paperFocus` at k = 1.
    let paperFocusX = focusTileX
    let paperFocusY = focusTileY
    if (heroFocus && mapKind === 'overworld') {
      const minX = Math.min(mapCols * 0.5, paperHalfX * 0.92)
      const maxX = Math.max(mapCols * 0.5, mapCols - paperHalfX * 0.92)
      paperFocusX = Math.max(minX, Math.min(maxX, heroFocus.x))

      // On portrait phones, bias camera slightly south of hero so the hero stands in the comfortable
      // upper-middle above touch controls while north building facades (e.g. PETTER HAREIM) stay framed.
      const portraitBias = isPortrait ? 1.8 : 0
      const minY = Math.min(mapRows * 0.5, zoomedHalfZ * (isPortrait ? 0.72 : 0.88))
      const maxY = Math.max(mapRows * 0.5, mapRows - zoomedHalfZ * (isPortrait ? 0.55 : 0.75))
      paperFocusY = Math.max(minY, Math.min(maxY, heroFocus.y + portraitBias))
    } else if (heroFocus && mapKind === 'interior' && mapCols > paperHalfX * 2) {
      const minX = Math.min(mapCols * 0.5, paperHalfX * 0.96)
      const maxX = Math.max(mapCols * 0.5, mapCols - paperHalfX * 0.96)
      paperFocusX = Math.max(minX, Math.min(maxX, heroFocus.x))
    }

    if (into && heroFocus) {
      const south = smoothstep01((heroFocus.y - focusTileY + 4) / 8)
      paperFocusY -= lerp(into.north[0], into.north[1], south)
    }

    if (front && heroFocus) {
      // (The front page stands still round the head of the stairs, and goes along only when the hero would leave it.)
      const room = Math.max(0, paperHalfX - 1.6)
      const off = heroFocus.x - STAIR_MID
      paperFocusX = lerp(paperFocusX, STAIR_MID + Math.sign(off) * Math.max(0, Math.abs(off) - room), front.k)
      paperFocusY = lerp(paperFocusY, zoomedHalfZ * (isPortrait ? 0.72 : 0.88), front.k)
    }

    const resolvedX = lerp(focusTileX, paperFocusX, ek)
    const resolvedZ = lerp(focusTileY, paperFocusY, ek)
    focus.x = resolvedX
    focus.z = resolvedZ

    // When approaching the north rim of an overworld map, gently relax tilt (50° -> 37° desktop / 44° portrait)
    // so the Paper Theatre horizon (cut-paper hills, sun-on-a-stick, hanging clouds) opens cleanly into view.
    const northEdgeDist = resolvedZ - zoomedHalfZ
    const northHorizon = mapKind === 'overworld' ? 1 - smoothstep01((northEdgeDist - 0.15) / 2.8) : 0
    const horizonRelax = isPortrait ? 6 : 13
    const targetPitchDeg =
      mapKind === 'overworld'
        ? Math.max(32, clampedTilt - horizonRelax * northHorizon)
        : Math.min(72, clampedTilt + 3) - (into?.low ?? 0)
    // At k = 0 pitch to 88.5° (near straight top-down looking north, zero gimbal lock).
    // From the terrace, look across the roofs so both front doors are in view.
    // Recover the town's normal pitch as the hero descends.
    const pitchDeg = lerp(88.5, lerp(targetPitchDeg, 22 + 14 * Math.max(0, 1 - aspect), front?.k ?? 0), ek)
    const pitchRad = (pitchDeg * Math.PI) / 180

    const visibleVertSpan = 2 * dist * tanHalf
    lastVisibleW = visibleVertSpan * aspect
    lastVisibleZ = visibleVertSpan / Math.max(0.35, Math.sin(pitchRad))

    const fx = resolvedX + (nudge?.x ?? 0)
    const fz = resolvedZ + (nudge?.y ?? 0)
    // Slight vertical target lift so upright 3D paper standees, roofs & north horizon sit nicely framed.
    const fy = lerp(0, 0.32 + (isPortrait ? 0.42 : 0.68) * northHorizon, ek)

    const horizDist = dist * Math.cos(pitchRad)
    const vertDist = dist * Math.sin(pitchRad)

    camera.up.set(0, 1, 0)
    camera.position.set(fx, fy + vertDist, fz + horizDist)
    camera.lookAt(fx, fy, fz)
    camera.updateMatrixWorld()
    // The front page: the same picture, let down so that the sky has room for the words.
    const drop = front ? Math.round(front.k * ek * front.drop * size.vh * size.mult) / size.mult : 0
    const dropKey = drop ? `${drop},${size.vw},${size.vh}` : ''
    if (dropKey !== lastDrop) {
      lastDrop = dropKey
      shadowDirty = true
      if (drop) camera.setViewOffset(size.vw, size.vh, 0, -drop, size.vw, size.vh)
      else camera.clearViewOffset()
    }

    void viewTilesW
    return { focusX: resolvedX, focusZ: resolvedZ }
  }

  function updateLighting(input: PaperLightingInput): void {
    const { ambientHex, dayLook, mapKind, mapLook, lights, focusX, focusZ, viewTilesW, viewTilesH } = input
    const isOverworld = mapKind === 'overworld'
    const night = isOverworld ? nightOf(dayLook) : 0
    const shadowStr = Math.max(0, Math.min(1, input.shadowStrength ?? 0.85))
    const reduced = !!input.reducedMotion
    const dt = Math.max(0, Math.min(0.1, input.dt ?? 1 / 60))

    // Resolve Cassette Side A ('flat' -> 0) <-> Side B ('iso' -> 1) polarity & degauss pulse.
    if (input.viewSide !== undefined) {
      if (lastViewSide !== null && lastViewSide !== input.viewSide && !reduced) {
        degauss = 1.0
      }
      lastViewSide = input.viewSide
    }
    if (input.sideMix !== undefined) {
      sideBMix = Math.max(0, Math.min(1, input.sideMix))
    } else if (input.viewSide !== undefined) {
      const target = input.viewSide === 'iso' ? 1 : 0
      if (reduced) {
        sideBMix = target
      } else {
        const step = dt / 0.32
        sideBMix = target > sideBMix ? Math.min(target, sideBMix + step) : Math.max(target, sideBMix - step)
      }
    }
    if (input.degaussPulse !== undefined) {
      degauss = reduced ? 0 : Math.max(0, Math.min(1, input.degaussPulse))
    } else if (degauss > 0) {
      degauss = reduced ? 0 : Math.max(0, degauss - dt / 0.42)
    }

    const stopTime = updatePaperClock(input.time, {
      poses: input.poses,
      reducedMotion: reduced,
      fibre: input.fibre,
      wobble: input.wobble,
      night,
      sideBMix,
      degauss,
    })

    // Sync screen-space magnetic-tape wipe line (`uFlipLine`) to the exact pixel row of `composite()`'s tracking crease.
    // WebGL `gl_FragCoord.y` has origin at bottom, whereas `composite()` sweeps top->bottom (`bandYTop = (1 - degauss) * rh`).
    const targetSide = input.viewSide === 'iso' ? 1 : input.viewSide === 'flat' ? 0 : sideBMix > 0.5 ? 1 : 0
    if (!reduced && degauss > 0.01 && size.rh > 0) {
      const stepPx = Math.max(2, Math.round(size.mult))
      const bandYTop = Math.round(((1 - degauss) * size.rh) / stepPx) * stepPx
      PAPER_UNIFORMS.uFlipLine.value.set(size.rh - bandYTop, 1 / (stepPx * 6), targetSide, 1)
    } else {
      PAPER_UNIFORMS.uFlipLine.value.set(0, 1, targetSide, 0)
    }

    // 1. Background card colour behind sky/theatre box
    if (isOverworld) {
      const skyTop = dayLook?.skyTop ?? '#1c1544'
      bgColor.set(skyTop)
      if (sideBMix > 0.01) bgColor.lerp(SIDE_B_HEMI_GROUND, sideBMix * 0.42)
    } else if (mapKind === 'interior') {
      bgColor.set(sideBMix > 0.5 ? '#120c2b' : '#1a1228')
    } else {
      bgColor.set('#120c22')
    }

    // 2. Key theatre directional light (warm wing-lamp gold on Side A; cool synthwave balance on Side B)
    let keyAngleDeg = dayLook?.sunAngle ?? 205
    if (!isOverworld) keyAngleDeg = 228 // classic warm upper-front-left theatre spot indoors
    const rad = (keyAngleDeg * Math.PI) / 180
    const lx = Math.cos(rad)
    let lz = Math.sin(rad)
    // Gently bias light to have a south (+Z) component so front facades never go silhouettes-only
    lz = lz * 0.55 + 0.58
    const elev = isOverworld ? lerp(0.85, 1.35, Math.max(0, dayLook?.sun ?? 0.25)) : 1.35
    const dirLen = Math.hypot(lx, elev, lz) || 1
    const lightDist = 34
    const dx = (lx / dirLen) * lightDist
    const dy = (elev / dirLen) * lightDist
    const dz = (lz / dirLen) * lightDist

    // Snap shadow target to texel increments using the actual zoomed visible tile span for razor-sharp shadows.
    const activeSpan = Math.max(lastVisibleW, lastVisibleZ)
    const frustumHalf = Math.max(8.5, Math.min(18, activeSpan * 0.62))
    const texelWorld = (frustumHalf * 2) / shadowMapSize
    const snapX = Math.round(focusX / texelWorld) * texelWorld
    const snapZ = Math.round(focusZ / texelWorld) * texelWorld
    void viewTilesW
    void viewTilesH

    keyLight.target.position.set(snapX, 0, snapZ)
    keyLight.target.updateMatrixWorld()
    keyLight.position.set(snapX + dx, dy, snapZ + dz)

    const sc = keyLight.shadow.camera
    if (Math.abs(sc.right - frustumHalf) > 0.25) {
      sc.left = -frustumHalf
      sc.right = frustumHalf
      sc.top = frustumHalf
      sc.bottom = -frustumHalf
      sc.updateProjectionMatrix()
      shadowDirty = true
    }
    const castNow = shadowStr > 0.02
    keyLight.castShadow = castNow

    const lookTag = mapLook ?? ''
    const hasHeroStamp = input.heroStamp !== undefined
    const hasActorStamp = input.actorStamp !== undefined
    const heroMoved = hasHeroStamp && input.heroStamp !== lastShadowHeroStamp
    const actorsMoved = hasActorStamp && input.actorStamp !== lastShadowActorStamp
    // Only fall back to a slow 3 Hz refresh when the caller omits both stamps; when tracked and stationary, skip idle depth passes.
    const idleShadowTick = hasActorStamp || hasHeroStamp || reduced ? 0 : Math.floor(input.time * 3)
    const npcTick = Math.floor(input.time * 15)
    const sceneMoved =
      Math.abs(focusX - lastShadowFocusX) > 0.015 ||
      Math.abs(focusZ - lastShadowFocusZ) > 0.015 ||
      Math.abs(dx - lastShadowDx) > 0.08 ||
      Math.abs(dy - lastShadowDy) > 0.08 ||
      Math.abs(dz - lastShadowDz) > 0.08 ||
      Math.abs(sideBMix - lastShadowSideB) > 0.02 ||
      castNow !== lastShadowCast ||
      mapKind !== lastShadowMapKind ||
      lookTag !== lastShadowMapLook ||
      heroMoved
    const npcDue = actorsMoved && npcTick !== lastShadowNpcTick
    if (sceneMoved || npcDue || idleShadowTick !== lastShadowIdleTick) {
      shadowDirty = true
      lastShadowIdleTick = idleShadowTick
      if (sceneMoved) {
        lastShadowFocusX = focusX
        lastShadowFocusZ = focusZ
        lastShadowDx = dx
        lastShadowDy = dy
        lastShadowDz = dz
        lastShadowSideB = sideBMix
        lastShadowCast = castNow
        lastShadowMapKind = mapKind
        lastShadowMapLook = lookTag
        if (hasHeroStamp) lastShadowHeroStamp = input.heroStamp!
      }
      if (actorsMoved) {
        lastShadowActorStamp = input.actorStamp!
        lastShadowNpcTick = npcTick
      }
    }
    void stopTime

    // Key light colour & intensity
    if (isOverworld) {
      const sunHeight = dayLook?.sun ?? 0.12
      const dayFactor = smoothstep01((sunHeight + 0.2) / 0.9)
      // Dusk: warm golden-peach; Noon: crisp warm sunlit paper; Night: honey wing-lamp gold (#ffc884)
      tmpColorA.set('#ffc884') // night wing-lamp honey
      tmpColorB.set('#ffbe88') // stuck dusk warm spotlight
      tmpColorC.set('#fff3db') // noon sunlit paper
      tmpColorB.lerp(tmpColorC, dayFactor)
      tmpColorB.lerp(tmpColorA, night)
      if (sideBMix > 0.01) tmpColorB.lerp(SIDE_B_KEY_TINT, sideBMix * 0.42)
      keyLight.color.copy(tmpColorB)
      const exposureBoost = dayLook?.exposure ?? 0
      keyLight.intensity =
        lerp(1.22, 1.82, dayFactor) *
        lerp(1, 0.82, night) *
        (1 + exposureBoost * 0.35) *
        lerp(0.55, 1.0, shadowStr) *
        lerp(1.0, 0.78, sideBMix)
    } else if (mapKind === 'interior') {
      tmpColorB.set('#ffe4c4')
      if (sideBMix > 0.01) tmpColorB.lerp(SIDE_B_KEY_TINT, sideBMix * 0.35)
      keyLight.color.copy(tmpColorB)
      keyLight.intensity = 1.42 * lerp(0.65, 1.0, shadowStr) * lerp(1.0, 0.82, sideBMix)
    } else {
      // Dungeon: atmospheric yet clearly readable theatrical lavender-gold key
      tmpColorB.set('#dcd0ff')
      if (sideBMix > 0.01) tmpColorB.lerp(SIDE_B_KEY_TINT, sideBMix * 0.32)
      keyLight.color.copy(tmpColorB)
      keyLight.intensity = 1.25 * lerp(0.65, 1.0, shadowStr) * lerp(1.0, 0.85, sideBMix)
    }
    const lamp = lookOf(lookTag).key
    if (lamp) keyLight.color.lerp(tmpColorC.set(lamp.color), lamp.k)

    // G10 Paperwood storm: cool-silver directional flash lifts bare-card cut shadows cleanly off the floor.
    const bareFlash = PAPER_UNIFORMS.uBare.value
    if (bareFlash > 0.001) {
      const kFlash = reduced ? bareFlash * 0.25 : bareFlash * 0.72
      keyLight.color.lerp(tmpColorC.set('#e8f2ff'), kFlash)
      keyLight.intensity *= 1 + bareFlash * (reduced ? 0.14 : 0.45)
    }

    PAPER_UNIFORMS.uPaperFloor.value.set(...PAPER_PALETTE.floor)
    PAPER_UNIFORMS.uPitch.value = 0

    // 3. Hemisphere & ambient fill (warm craft-paper bounce on Side A; synthwave indigo-violet CRT glow on Side B)
    tmpColorA.set(ambientHex || '#8e82c4')
    if (isOverworld) {
      const skyFillHex = night > 0.5 ? '#5e4d8c' : (dayLook?.skyHorizon ?? '#b89ed8')
      const groundFillHex = night > 0.5 ? '#5e4a2a' : '#6c5a6e'
      hemiLight.color.set(skyFillHex).lerp(tmpColorA, 0.45)
      hemiLight.groundColor.set(groundFillHex)
      if (sideBMix > 0.01) {
        hemiLight.color.lerp(SIDE_B_HEMI_SKY, sideBMix * 0.62)
        hemiLight.groundColor.lerp(SIDE_B_HEMI_GROUND, sideBMix * 0.65)
      }
      hemiLight.intensity =
        lerp(0.88, 1.12, smoothstep01(((dayLook?.sun ?? 0.12) + 0.3) / 1.1)) *
        lerp(1, 0.72, night) *
        lerp(1.0, 0.82, sideBMix)
      ambientLight.color.copy(tmpColorA).lerp(CORE_COLOR, 0.25)
      if (sideBMix > 0.01) ambientLight.color.lerp(SIDE_B_AMBIENT, sideBMix * 0.52)
      ambientLight.intensity = lerp(0.62, 0.48, shadowStr) * lerp(1, 0.85, night)
    } else if (mapKind === 'interior') {
      hemiLight.color.set('#f0dcff').lerp(tmpColorA, 0.4)
      hemiLight.groundColor.set('#6e5062')
      if (sideBMix > 0.01) {
        hemiLight.color.lerp(SIDE_B_HEMI_SKY, sideBMix * 0.45)
        hemiLight.groundColor.lerp(SIDE_B_HEMI_GROUND, sideBMix * 0.5)
      }
      hemiLight.intensity = 0.96 * lerp(1.0, 0.84, sideBMix)
      ambientLight.color.copy(tmpColorA).lerp(INTERIOR_WARM_TINT, 0.3)
      if (sideBMix > 0.01) ambientLight.color.lerp(SIDE_B_AMBIENT, sideBMix * 0.4)
      ambientLight.intensity = 0.68
    } else {
      const lum = tmpColorA.r * 0.299 + tmpColorA.g * 0.587 + tmpColorA.b * 0.114
      const darkRoom = lum < 0.12
      const pitch = darkRoom && lookOf(lookTag).fill == null
      hemiLight.color.copy(tmpColorA).lerp(DUNGEON_HEMI_TINT, darkRoom ? 0.18 : 0.42)
      hemiLight.groundColor.set(darkRoom ? '#251a40' : '#4a3a6a')
      if (sideBMix > 0.01 && !darkRoom) {
        hemiLight.color.lerp(SIDE_B_HEMI_SKY, sideBMix * 0.42)
      }
      // (A room meant to be dark is lit by the light the hero carries and by what glows in it, and by little else: also
      // the least a sheet is ever lit comes down. A land with a light of its own has seen to that itself.)
      if (pitch) {
        keyLight.intensity *= 0.3
        PAPER_UNIFORMS.uPaperFloor.value.multiplyScalar(0.3)
        PAPER_UNIFORMS.uPitch.value = 0.22
      }
      hemiLight.intensity = pitch ? 0.22 : darkRoom ? 0.55 : 0.85
      ambientLight.color.copy(tmpColorA)
      ambientLight.intensity = pitch ? 0.2 : darkRoom ? 0.42 : 0.56
      const fill = lookOf(lookTag).fill ?? 1
      hemiLight.intensity *= fill
      ambientLight.intensity *= fill
    }

    // 4. Sync pooled point lights to brightest & nearest `Picture.lights` (zero allocations, constant `visible = true`)
    const crtLightBoost = 1.0 + sideBMix * 0.42 + degauss * 0.36
    ranked.length = 0
    const maxDist = activeSpan * 0.75 + 4
    let poolIdx = 0
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]!
      if (l.a <= 0.01 || l.r <= 0.1) continue
      if (PAPER_UNIFORMS.uPitch.value > 0.01 && (Math.floor(l.x / 16) !== Math.floor(focusX / 16) || Math.floor(l.y / 12) !== Math.floor(focusZ / 12))) continue
      const dxL = l.x - focusX
      const dzL = l.y - focusZ
      const maxR = maxDist + l.r
      if (dxL * dxL + dzL * dzL > maxR * maxR) continue
      const d = Math.hypot(dxL, dzL)
      const score = (l.a * Math.min(8, l.r)) / (1 + d * 0.18)
      let entry = rankedPool[poolIdx]
      if (!entry) {
        entry = { light: null, score: 0 }
        rankedPool.push(entry)
      }
      entry.light = l
      entry.score = score
      ranked.push(entry)
      poolIdx++
    }
    if (ranked.length > 1) ranked.sort((a, b) => b.score - a.score)

    const ov = readStageCardOverrides()
    if (ov?.maxMult !== lastOverrideMult && size.rw > 0) {
      resize(size.vw, size.vh, lastRequestedScale)
    }
    const lampCap = typeof ov?.maxLamps === 'number' ? Math.max(0, Math.min(MAX_STAGE_LIGHTS, Math.floor(ov.maxLamps))) : MAX_STAGE_LIGHTS
    const count = Math.min(lampCap, ranked.length)
    for (let i = 0; i < MAX_STAGE_LIGHTS; i++) {
      const pl = pointLights[i]!
      if (i < count) {
        const l = ranked[i]!.light!
        pl.color.set(l.color)
        pl.position.set(l.x, 0.65 + (l.z ?? 0), l.y)
        pl.distance = Math.max(3.2, l.r * 1.45)
        pl.intensity = Math.min(4.8, l.a * (l.fire ? 2.8 : 2.15) * crtLightBoost)
      } else if (pl.intensity !== 0) {
        pl.intensity = 0
        pl.distance = 0.01
        pl.position.set(0, -100, 0)
      }
    }
  }

  function render(): void {
    if (shadowDirty) {
      renderer.shadowMap.needsUpdate = true
      shadowDirty = false
    }
    renderer.render(scene, camera)
  }

  function ensureVignetteTexture(paperVignette: number): void {
    const key = Math.round(paperVignette * 100)
    if (key === cachedVignetteKey) return
    cachedVignetteKey = key
    vignetteCtx.clearRect(0, 0, 256, 256)
    const grad = vignetteCtx.createRadialGradient(128, 128, 102, 128, 128, 181)
    grad.addColorStop(0, 'rgba(22, 14, 38, 0)')
    grad.addColorStop(1, `rgba(22, 14, 38, ${Math.min(0.45, paperVignette * 0.24)})`)
    vignetteCtx.fillStyle = grad
    vignetteCtx.fillRect(0, 0, 256, 256)
  }

  function composite(
    drawOverlay?: (ctx: CanvasRenderingContext2D, vw: number, vh: number, mult: number) => void,
    paperVignette = 0,
  ): HTMLCanvasElement {
    const { rw, rh, vw, vh, mult } = size
    outCtx.setTransform(1, 0, 0, 1, 0, 0)
    outCtx.globalCompositeOperation = 'source-over'
    outCtx.globalAlpha = 1
    outCtx.imageSmoothingEnabled = false
    outCtx.drawImage(renderer.domElement, 0, 0, rw, rh)

    if (paperVignette > 0.01) {
      ensureVignetteTexture(paperVignette)
      outCtx.imageSmoothingEnabled = true
      outCtx.drawImage(vignetteCanvas, 0, 0, rw, rh)
      outCtx.imageSmoothingEnabled = false
    }

    // Subtle Side-B CRT phosphor edge glow + whisper scanlines & brief flip degauss pulse (cached assets, zero allocs)
    if (sideBMix > 0.02 || degauss > 0.01) {
      const glowA = Math.min(0.75, sideBMix * 0.52 + degauss * 0.48)
      outCtx.imageSmoothingEnabled = true
      outCtx.globalAlpha = glowA
      outCtx.drawImage(crtEdgeCanvas, 0, 0, rw, rh)
      outCtx.imageSmoothingEnabled = false

      if (scanPattern) {
        outCtx.globalAlpha = Math.min(0.14, sideBMix * 0.075 + degauss * 0.075)
        outCtx.fillStyle = scanPattern
        outCtx.fillRect(0, 0, rw, rh)
      }

      if (degauss > 0.01) {
        // Pixel-stepped horizontal CRT tracking-bar / phosphor crease sweeping top-to-bottom on flip (0 allocations).
        const stepPx = Math.max(2, Math.round(mult))
        const sweep = 1 - degauss
        const bandY = Math.round((sweep * rh) / stepPx) * stepPx
        // Dark oxide tape crease directly ahead of the tracking bar
        outCtx.globalAlpha = degauss * 0.52
        outCtx.fillStyle = '#090416'
        outCtx.fillRect(0, bandY - stepPx, rw, stepPx)
        // Bright cyan phosphor scanline head
        outCtx.globalAlpha = degauss * 0.72
        outCtx.fillStyle = '#6ffaff'
        outCtx.fillRect(0, bandY, rw, stepPx)
        // Trailing magenta phosphor ghost bar
        outCtx.globalAlpha = degauss * 0.34
        outCtx.fillStyle = '#ff3fb0'
        outCtx.fillRect(0, bandY + stepPx, rw, stepPx * 2)
        // Subtle deterministic pixel snow dashes riding the tracking crease
        outCtx.globalAlpha = degauss * 0.48
        outCtx.fillStyle = '#e8ffff'
        const dashW = stepPx * 4
        const stride = stepPx * 19
        const offset = ((bandY * 7) % stride)
        for (let dx = offset; dx < rw; dx += stride) {
          outCtx.fillRect(dx, bandY - stepPx, dashW, stepPx)
        }
      }
      outCtx.globalAlpha = 1
    }

    if (drawOverlay) {
      outCtx.save()
      outCtx.scale(mult, mult)
      outCtx.imageSmoothingEnabled = false
      drawOverlay(outCtx, vw, vh, mult)
      outCtx.restore()
    }

    return outputCanvas
  }

  function projectToScene(tileX: number, tileY: number, liftTiles = 0): ProjectedPoint {
    tmpVec.set(tileX, liftTiles, tileY).project(camera)
    const visible = tmpVec.z >= -1 && tmpVec.z <= 1
    const x = (tmpVec.x * 0.5 + 0.5) * size.vw
    const y = (0.5 - tmpVec.y * 0.5) * size.vh

    // Compute logical pixels per classic pixel (TILE = 16 classic px = 1 tile).
    // Measure both vertical (+Y) and horizontal (+X) 1-tile spans so k = 0 (top-down) never collapses to 0.
    tmpTop.set(tileX, liftTiles + 1, tileY).project(camera)
    const topY = (0.5 - tmpTop.y * 0.5) * size.vh
    const vertSpan = Math.abs(y - topY)

    tmpRight.set(tileX + 1, liftTiles, tileY).project(camera)
    const rightX = (tmpRight.x * 0.5 + 0.5) * size.vw
    const horizSpan = Math.abs(rightX - x)

    const tileSpan = Math.max(vertSpan, horizSpan * 0.85, 4)
    return { x, y, pxScale: tileSpan / TILE, visible }
  }

  let restored = false
  webglCanvas.addEventListener('webglcontextrestored', () => { restored = true })
  let lostAt = 0
  function stale(): boolean {
    if (!renderer.getContext().isContextLost()) lostAt = 0
    else if (!lostAt) lostAt = performance.now()
    return restored || (lostAt > 0 && performance.now() - lostAt > LOST_MS)
  }

  function dispose(): void {
    PAPER_UNIFORMS.uBare.value = 0
    keyLight.shadow.map?.dispose()
    renderer.dispose()
    // (Given back now, not when the collector comes: a phone has few of them.)
    renderer.forceContextLoss()
    for (const c of [outputCanvas, vignetteCanvas, crtEdgeCanvas, scanTile, webglCanvas]) c.width = c.height = 0
    disposePaperTextures()
  }

  return {
    renderer,
    scene,
    camera,
    skyGroup,
    terrainGroup,
    actorGroup,
    fxGroup,
    canvas: webglCanvas,
    outputCanvas,
    size,
    focus,
    get sideBMix() { return sideBMix },
    get degauss() { return degauss },
    resize,
    updateCamera,
    updateLighting,
    markShadowDirty,
    render,
    composite,
    projectToScene,
    stale,
    dispose,
  }
}
