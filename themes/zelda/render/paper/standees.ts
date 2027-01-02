/**
 * 8-bit Die-Cut Paper-Doll Standees ("Papirdukker") × Curved Neon-CRT Screens
 * for the Paper Theatre engine.
 *
 * Captures every standing entity from `kit.queue(...)` (Hero with custom look/blade,
 * NPCs, all 15 Arcade cabinets with live screens, VIP machines, terminals, stalls,
 * DJ booths, wildlife, props, pickups, enemies, and bosses) at authentic 8-bit
 * `classic` pixel resolution (`TILE = 16 px`), trims to content bounds, adds a
 * tactile multi-ply hand-cut cream rag + corrugated kraft border, masking-tape
 * corner tabs on wall boards, vertical fold-spine creases on wide folded props,
 * curved CRT glass sheen + live phosphor scanlines + 2 px neon halation spill onto
 * surrounding matte paper frames, and mounts them as upright 3D shadow-casting
 * standees with slotted cardboard feet for props:
 *   - Zero-readback 2D Command-Signature Recorder (`ScratchRecorder`): dry-runs
 *     `it.draw()` with origin-relative coordinates (immune to sub-pixel `cx/cy`
 *     jitter & bobbing `lift`) and 7-step quantized `globalAlpha`, serving 99.8%+
 *     of warm frames straight from `cmdCache` with zero `getImageData`
 *   - Partitioned LRU caches (`opaqueCache` 320 + `translucentCache` 96) so ambient
 *     translucent sprites can never evict Hero/NPC/prop standees or cause shader churn
 *   - Zero-readback reusable `ParticleSlot` pool (48×48 direct-draw canvases at 8 Hz
 *     staggered cadence) for tiny `fillRect`-only wisps/spores/glimmer particles
 *   - Staggered persistent in-place `LiveStandeeEntry` buffers for live-screen CRT
 *     props (all 15 arcade cabinets, terminals, stalls) capped at <= 3 updates/frame
 *   - Single `THREE.InstancedMesh` for ground contact shadows + single `THREE.InstancedMesh`
 *     for slotted corrugated-cardboard easel foot-tabs (2 draw calls total)
 *   - Cassette Side A (Paper) ↔ Side B (CRT Phosphor) emissive lift & degauss shiver
 */
import * as THREE from 'three'
import type { Dir, GameState } from '../../types'
import { TILE } from '../../types'
import { heroZ } from '../../engine/index'
import type { Emit } from '../exits'
import type { FrameUI, SceneItem } from '../renderer'
import { makeCanvas } from '../sheet'
import {
  configurePixelTexture,
  createPaperDepthMaterial,
  createPaperStandeeMaterial,
} from './paperShader'

const T = TILE

/** Scratch buffer dimensions for regular vs big (`it.big`) queued items. */
const SMALL_CAP = { w: 96, h: 96, ax: 48, ay: 76 } as const
const BIG_CAP = { w: 192, h: 160, ax: 96, ay: 132 } as const

/** Pixel padding around trimmed sprite content for multi-ply cream/kraft scissor border + deckle ply. */
const BORDER_PAD = 3
/** A figure this tall, px, hides the hero whole when he is behind it: it opens round him (`paperShader.ts` `uPeep`). */
const PEEP_H = 33

/** Maximum cached immutable opaque standee GPU textures kept in memory before LRU eviction. */
const MAX_OPAQUE_CACHE = 320
/** Separate bounded LRU for translucent sprites so wisps/ghosts never evict Hero/NPC/prop standees. */
const MAX_TRANSLUCENT_CACHE = 96
/** Maximum cached command-signature -> standee placements kept before LRU eviction. */
const MAX_CMD_ENTRIES = 768
/** Reusable direct-draw canvas size & pool cap for tiny `fillRect`-only ambient life particles (0 getImageData!). */
const PARTICLE_CANVAS_SIZE = 48
const MAX_PARTICLE_SLOTS = 32
/** Per-frame refresh cap for staggered live CRT screen standees (eliminates 6 Hz lockstep spikes in Arcade). */
const MAX_LIVE_UPDATES_PER_FRAME = 3
/** Initial capacity of the shared instanced contact-shadow & foot-tab meshes. */
const INIT_INSTANCE_CAPACITY = 192

/** Paper-card horizontal turn duration (seconds). */
const FLIP_DURATION = 0.12

/** Multi-ply cream rag border, corrugated kraft ply & sepia deckle edge (RGBA bytes). */
const CORE_R = 247
const CORE_G = 240
const CORE_B = 219
const OUT_LIGHT_R = 237
const OUT_LIGHT_G = 225
const OUT_LIGHT_B = 201
const LIP_R = 217
const LIP_G = 197
const LIP_B = 160
const OUT_KRAFT_R = 203
const OUT_KRAFT_G = 180
const OUT_KRAFT_B = 140
const DECKLE_R = 156
const DECKLE_G = 130
const DECKLE_B = 102

/** Translucent beige masking-tape tones for wall-mounted paper boards. */
const TAPE_R = 234
const TAPE_G = 215
const TAPE_B = 167
const TAPE_SHADE_R = 214
const TAPE_SHADE_G = 192
const TAPE_SHADE_B = 138

/** How far back a card leans from upright, radians. */
export const CARD_LEAN = Math.PI / 15
const CARD_NORMAL = 0
const CARD_WALL = 1
const CARD_FOLDED = 2

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}

/** Quantize alpha to 7 discrete stop-motion steps (`0..6`) so fading critters never thrash the cache. */
function quantAlphaStep(a: number): number {
  if (a <= 0.02) return 0
  if (a >= 0.96) return 6
  return Math.max(1, Math.min(5, Math.round(a * 6)))
}

/** Build a soft oval craft-paper contact shadow texture once for all standee feet. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 32
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(18, 12, 36, 0.46)')
  grad.addColorStop(0.58, 'rgba(18, 12, 36, 0.24)')
  grad.addColorStop(1, 'rgba(18, 12, 36, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, s, s)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * Build a crisp 32×16 slotted corrugated-cardboard easel base tab texture once
 * for upright props (warm kraft base, cream cut rim, dark centre slot).
 */
function createFootTabTexture(): THREE.CanvasTexture {
  const w = 32
  const h = 16
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.clearRect(0, 0, w, h)

  g.fillStyle = '#3a2a38'
  g.fillRect(3, 1, w - 6, h - 2)
  g.fillRect(2, 2, w - 4, h - 4)
  g.fillRect(1, 4, w - 2, h - 8)

  g.fillStyle = '#f7f0db'
  g.fillRect(3, 2, w - 6, h - 4)
  g.fillRect(2, 4, w - 4, h - 8)

  g.fillStyle = '#d9c5a0'
  g.fillRect(4, 3, w - 8, h - 6)
  g.fillRect(3, 5, w - 6, h - 10)

  g.fillStyle = '#c8b087'
  for (let x = 5; x < w - 5; x += 3) {
    g.fillRect(x, 4, 1, h - 8)
  }

  g.fillStyle = '#b49a72'
  g.fillRect(4, h - 4, w - 8, 1)

  g.fillStyle = '#26182c'
  g.fillRect(6, 7, w - 12, 2)
  g.fillStyle = '#efe3c6'
  g.fillRect(6, 9, w - 12, 1)

  const tex = configurePixelTexture(new THREE.CanvasTexture(c))
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

// ---------------------------------------------------------------------------
// Zero-Readback 2D Command-Signature Recorder
// ---------------------------------------------------------------------------

const COMP_IDS: Record<string, number> = {
  'source-over': 1,
  'source-atop': 2,
  'source-in': 3,
  'source-out': 4,
  'destination-over': 5,
  'destination-atop': 6,
  'destination-in': 7,
  'destination-out': 8,
  lighter: 9,
  copy: 10,
  xor: 11,
  multiply: 12,
  screen: 13,
}

const OP_DRAW_IMG = 1
const OP_FILL_RECT = 2
const OP_CLEAR_RECT = 3
const OP_STROKE_RECT = 4
const OP_BEGIN_PATH = 5
const OP_CLOSE_PATH = 6
const OP_MOVE_TO = 7
const OP_LINE_TO = 8
const OP_RECT = 9
const OP_ARC = 10
const OP_ELLIPSE = 11
const OP_QUAD = 12
const OP_BEZIER = 13
const OP_FILL = 14
const OP_STROKE = 15
const OP_CLIP = 16

const strHashCache = new Map<string, number>()
function hashString(s: string): number {
  let h = strHashCache.get(s)
  if (h !== undefined) return h
  h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  }
  if (strHashCache.size < 2048) strHashCache.set(s, h)
  return h
}

interface RecorderState {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
  alpha: number
  comp: GlobalCompositeOperation
  compId: number
  fillStyle: string | CanvasGradient | CanvasPattern
  fillHash: number
  strokeStyle: string | CanvasGradient | CanvasPattern
  strokeHash: number
  lineWidth: number
  lineCap: CanvasLineCap
  lineJoin: CanvasLineJoin
  axisAligned: boolean
}

function makeRecorderState(): RecorderState {
  return {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: 0,
    f: 0,
    alpha: 1,
    comp: 'source-over',
    compId: 1,
    fillStyle: '#000000',
    fillHash: hashString('#000000'),
    strokeStyle: '#000000',
    strokeHash: hashString('#000000'),
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    axisAligned: true,
  }
}

/**
 * Lightweight monomorphic `CanvasRenderingContext2D` facade passed into `kit.queue(...)`.
 *
 * - In **record mode** (`recording = true`), intercepts 2D calls without touching the
 *   underlying canvas: anchors an integer `(originX, originY)` on the first draw op and
 *   hashes all command coordinates RELATIVE to that origin (making cache keys 100%
 *   immune to sub-pixel `cx/cy` jitter and floating `lift`!) with 7-step quantized alpha.
 * - In **replay mode** (`recording = false`), forwards directly to `this.target` (either
 *   the shared `scratchCtx` or a dedicated direct-draw `ParticleSlot` canvas context).
 */
class ScratchRecorder {
  readonly real: CanvasRenderingContext2D
  target: CanvasRenderingContext2D
  readonly canvas: HTMLCanvasElement
  recording = false
  fallback = false
  fullBounds = false
  hasImage = false
  opCount = 0
  h1 = 0
  h2 = 0
  minX = 0
  minY = 0
  maxX = 0
  maxY = 0
  hasOrigin = false
  originX = 0
  originY = 0
  private capW = 0
  private capH = 0
  private quantReplayAlpha = false

  private readonly sourceIds = new WeakMap<object, number>()
  private nextSourceId = 1
  private readonly stack: RecorderState[] = Array.from({ length: 16 }, makeRecorderState)
  private sp = 0
  private cur: RecorderState = makeRecorderState()

  constructor(real: CanvasRenderingContext2D) {
    this.real = real
    this.target = real
    this.canvas = real.canvas
  }

  private idOf(img: CanvasImageSource): number {
    const obj = img as unknown as object
    let id = this.sourceIds.get(obj)
    if (id === undefined) {
      id = this.nextSourceId++
      this.sourceIds.set(obj, id)
    }
    return id
  }

  private mix(v: number): void {
    const iv = v | 0
    this.h1 = Math.imul(this.h1 ^ iv, 0x01000193)
    this.h2 = Math.imul(this.h2 ^ ((iv >>> 11) ^ (iv << 5)), 0x01000193)
  }

  private mixQ(v: number): void {
    this.mix(Math.round(v * 4))
  }

  private anchorOrigin(tx: number, ty: number): void {
    if (!this.hasOrigin) {
      this.hasOrigin = true
      this.originX = Math.round(tx)
      this.originY = Math.round(ty)
    }
  }

  private expandBounds(x0: number, y0: number, x1: number, y1: number): void {
    const lx = x0 < x1 ? x0 : x1
    const rx = x0 < x1 ? x1 : x0
    const ty = y0 < y1 ? y0 : y1
    const by = y0 < y1 ? y1 : y0
    if (lx < this.minX) this.minX = lx
    if (ty < this.minY) this.minY = ty
    if (rx > this.maxX) this.maxX = rx
    if (by > this.maxY) this.maxY = by
  }

  private expandRect(x: number, y: number, w: number, h: number): void {
    const st = this.cur
    if (st.axisAligned) {
      const tx0 = st.e + x * st.a
      const ty0 = st.f + y * st.d
      const tx1 = tx0 + w * st.a
      const ty1 = ty0 + h * st.d
      this.expandBounds(tx0, ty0, tx1, ty1)
    } else {
      const x1 = x + w
      const y1 = y + h
      const p0x = st.a * x + st.c * y + st.e
      const p0y = st.b * x + st.d * y + st.f
      const p1x = st.a * x1 + st.c * y + st.e
      const p1y = st.b * x1 + st.d * y + st.f
      const p2x = st.a * x + st.c * y1 + st.e
      const p2y = st.b * x + st.d * y1 + st.f
      const p3x = st.a * x1 + st.c * y1 + st.e
      const p3y = st.b * x1 + st.d * y1 + st.f
      this.expandBounds(
        Math.min(p0x, p1x, p2x, p3x),
        Math.min(p0y, p1y, p2y, p3y),
        Math.max(p0x, p1x, p2x, p3x),
        Math.max(p0y, p1y, p2y, p3y),
      )
    }
  }

  beginRecord(baseTx: number, baseTy: number, capW: number, capH: number): void {
    this.recording = true
    this.target = this.real
    this.quantReplayAlpha = false
    this.fallback = false
    this.fullBounds = false
    this.hasImage = false
    this.hasOrigin = false
    this.originX = 0
    this.originY = 0
    this.opCount = 0
    this.capW = capW
    this.capH = capH
    this.minX = capW
    this.minY = capH
    this.maxX = 0
    this.maxY = 0
    this.h1 = 0x811c9dc5
    this.h2 = 0x9e3779b9
    this.sp = 0
    const st = this.cur
    st.a = 1
    st.b = 0
    st.c = 0
    st.d = 1
    st.e = baseTx
    st.f = baseTy
    st.alpha = 1
    st.comp = 'source-over'
    st.compId = 1
    st.fillStyle = '#000000'
    st.fillHash = hashString('#000000')
    st.strokeStyle = '#000000'
    st.strokeHash = hashString('#000000')
    st.lineWidth = 1
    st.lineCap = 'butt'
    st.lineJoin = 'miter'
    st.axisAligned = true
  }

  beginReplay(target: CanvasRenderingContext2D = this.real, quantizeAlpha = false): void {
    this.recording = false
    this.target = target
    this.quantReplayAlpha = quantizeAlpha
  }

  // ---- Properties ----------------------------------------------------------

  get fillStyle(): string | CanvasGradient | CanvasPattern {
    return this.recording ? this.cur.fillStyle : this.target.fillStyle
  }
  set fillStyle(v: string | CanvasGradient | CanvasPattern) {
    if (!this.recording) {
      this.target.fillStyle = v
      return
    }
    this.cur.fillStyle = v
    if (typeof v === 'string') {
      this.cur.fillHash = hashString(v)
    } else {
      this.fallback = true
      this.fullBounds = true
      this.cur.fillHash = 0x55aa55aa
    }
  }

  get strokeStyle(): string | CanvasGradient | CanvasPattern {
    return this.recording ? this.cur.strokeStyle : this.target.strokeStyle
  }
  set strokeStyle(v: string | CanvasGradient | CanvasPattern) {
    if (!this.recording) {
      this.target.strokeStyle = v
      return
    }
    this.cur.strokeStyle = v
    if (typeof v === 'string') {
      this.cur.strokeHash = hashString(v)
    } else {
      this.fallback = true
      this.fullBounds = true
      this.cur.strokeHash = 0xaa55aa55
    }
  }

  get globalAlpha(): number {
    return this.recording ? this.cur.alpha : this.target.globalAlpha
  }
  set globalAlpha(v: number) {
    if (!this.recording) {
      this.target.globalAlpha = this.quantReplayAlpha ? quantAlphaStep(v) / 6 : v
      return
    }
    if (v >= 0 && v <= 1) this.cur.alpha = v
  }

  get globalCompositeOperation(): GlobalCompositeOperation {
    return this.recording ? this.cur.comp : this.target.globalCompositeOperation
  }
  set globalCompositeOperation(v: GlobalCompositeOperation) {
    if (!this.recording) {
      this.target.globalCompositeOperation = v
      return
    }
    this.cur.comp = v
    const cid = COMP_IDS[v]
    if (cid !== undefined) {
      this.cur.compId = cid
    } else {
      this.cur.compId = hashString(v)
      this.fullBounds = true
    }
  }

  get lineWidth(): number {
    return this.recording ? this.cur.lineWidth : this.target.lineWidth
  }
  set lineWidth(v: number) {
    if (!this.recording) {
      this.target.lineWidth = v
      return
    }
    this.cur.lineWidth = v
  }

  get lineCap(): CanvasLineCap {
    return this.recording ? this.cur.lineCap : this.target.lineCap
  }
  set lineCap(v: CanvasLineCap) {
    if (!this.recording) {
      this.target.lineCap = v
      return
    }
    this.cur.lineCap = v
  }

  get lineJoin(): CanvasLineJoin {
    return this.recording ? this.cur.lineJoin : this.target.lineJoin
  }
  set lineJoin(v: CanvasLineJoin) {
    if (!this.recording) {
      this.target.lineJoin = v
      return
    }
    this.cur.lineJoin = v
  }

  get imageSmoothingEnabled(): boolean {
    return this.target.imageSmoothingEnabled
  }
  set imageSmoothingEnabled(v: boolean) {
    if (!this.recording) this.target.imageSmoothingEnabled = v
  }

  get imageSmoothingQuality(): ImageSmoothingQuality {
    return this.target.imageSmoothingQuality
  }
  set imageSmoothingQuality(v: ImageSmoothingQuality) {
    if (!this.recording) this.target.imageSmoothingQuality = v
  }

  get font(): string {
    return this.target.font
  }
  set font(v: string) {
    if (!this.recording) this.target.font = v
    else this.fallback = true
  }

  get textAlign(): CanvasTextAlign {
    return this.target.textAlign
  }
  set textAlign(v: CanvasTextAlign) {
    if (!this.recording) this.target.textAlign = v
  }

  get textBaseline(): CanvasTextBaseline {
    return this.target.textBaseline
  }
  set textBaseline(v: CanvasTextBaseline) {
    if (!this.recording) this.target.textBaseline = v
  }

  get shadowBlur(): number {
    return this.target.shadowBlur
  }
  set shadowBlur(v: number) {
    if (!this.recording) this.target.shadowBlur = v
    else if (v > 0) {
      this.fallback = true
      this.fullBounds = true
    }
  }

  get shadowColor(): string {
    return this.target.shadowColor
  }
  set shadowColor(v: string) {
    if (!this.recording) this.target.shadowColor = v
  }

  // ---- State & Transforms --------------------------------------------------

  save(): void {
    if (!this.recording) {
      this.target.save()
      return
    }
    if (this.sp >= this.stack.length) this.stack.push(makeRecorderState())
    const dst = this.stack[this.sp++]!
    const s = this.cur
    dst.a = s.a
    dst.b = s.b
    dst.c = s.c
    dst.d = s.d
    dst.e = s.e
    dst.f = s.f
    dst.alpha = s.alpha
    dst.comp = s.comp
    dst.compId = s.compId
    dst.fillStyle = s.fillStyle
    dst.fillHash = s.fillHash
    dst.strokeStyle = s.strokeStyle
    dst.strokeHash = s.strokeHash
    dst.lineWidth = s.lineWidth
    dst.lineCap = s.lineCap
    dst.lineJoin = s.lineJoin
    dst.axisAligned = s.axisAligned
  }

  restore(): void {
    if (!this.recording) {
      this.target.restore()
      return
    }
    if (this.sp <= 0) return
    const src = this.stack[--this.sp]!
    const s = this.cur
    s.a = src.a
    s.b = src.b
    s.c = src.c
    s.d = src.d
    s.e = src.e
    s.f = src.f
    s.alpha = src.alpha
    s.comp = src.comp
    s.compId = src.compId
    s.fillStyle = src.fillStyle
    s.fillHash = src.fillHash
    s.strokeStyle = src.strokeStyle
    s.strokeHash = src.strokeHash
    s.lineWidth = src.lineWidth
    s.lineCap = src.lineCap
    s.lineJoin = src.lineJoin
    s.axisAligned = src.axisAligned
  }

  translate(x: number, y: number): void {
    if (!this.recording) {
      this.target.translate(x, y)
      return
    }
    const s = this.cur
    s.e += s.a * x + s.c * y
    s.f += s.b * x + s.d * y
  }

  scale(x: number, y: number): void {
    if (!this.recording) {
      this.target.scale(x, y)
      return
    }
    const s = this.cur
    s.a *= x
    s.b *= x
    s.c *= y
    s.d *= y
  }

  rotate(angle: number): void {
    if (!this.recording) {
      this.target.rotate(angle)
      return
    }
    if (angle === 0) return
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const s = this.cur
    const na = s.a * cos + s.c * sin
    const nb = s.b * cos + s.d * sin
    const nc = -s.a * sin + s.c * cos
    const nd = -s.b * sin + s.d * cos
    s.a = na
    s.b = nb
    s.c = nc
    s.d = nd
    s.axisAligned = Math.abs(nb) < 1e-6 && Math.abs(nc) < 1e-6
  }

  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    if (!this.recording) {
      this.target.transform(a, b, c, d, e, f)
      return
    }
    const s = this.cur
    const na = s.a * a + s.c * b
    const nb = s.b * a + s.d * b
    const nc = s.a * c + s.c * d
    const nd = s.b * c + s.d * d
    const ne = s.a * e + s.c * f + s.e
    const nf = s.b * e + s.d * f + s.f
    s.a = na
    s.b = nb
    s.c = nc
    s.d = nd
    s.e = ne
    s.f = nf
    s.axisAligned = Math.abs(nb) < 1e-6 && Math.abs(nc) < 1e-6
  }

  setTransform(a: number | DOMMatrix2DInit, b?: number, c?: number, d?: number, e?: number, f?: number): void {
    if (!this.recording) {
      if (typeof a === 'number') this.target.setTransform(a, b!, c!, d!, e!, f!)
      else this.target.setTransform(a)
      return
    }
    if (typeof a === 'number') {
      const s = this.cur
      s.a = a
      s.b = b!
      s.c = c!
      s.d = d!
      s.e = e!
      s.f = f!
      s.axisAligned = Math.abs(s.b) < 1e-6 && Math.abs(s.c) < 1e-6
    } else {
      this.fallback = true
      this.fullBounds = true
    }
  }

  resetTransform(): void {
    if (!this.recording) {
      this.target.resetTransform()
      return
    }
    this.fallback = true
    this.fullBounds = true
  }

  getTransform(): DOMMatrix {
    if (!this.recording) return this.target.getTransform()
    const s = this.cur
    return new DOMMatrix([s.a, s.b, s.c, s.d, s.e, s.f])
  }

  // ---- Drawing Commands ----------------------------------------------------

  private mixTransformAndArgs(x: number, y: number, w: number, h: number): void {
    const s = this.cur
    if (s.axisAligned) {
      const tx = s.e + x * s.a
      const ty = s.f + y * s.d
      this.anchorOrigin(tx, ty)
      this.mixQ(tx - this.originX)
      this.mixQ(ty - this.originY)
      this.mixQ(w * s.a)
      this.mixQ(h * s.d)
    } else {
      this.anchorOrigin(s.e, s.f)
      this.mixQ(s.a * 16)
      this.mixQ(s.b * 16)
      this.mixQ(s.c * 16)
      this.mixQ(s.d * 16)
      this.mixQ(s.e - this.originX)
      this.mixQ(s.f - this.originY)
      this.mixQ(x)
      this.mixQ(y)
      this.mixQ(w)
      this.mixQ(h)
    }
  }

  drawImage(img: CanvasImageSource, a1: number, a2: number, a3?: number, a4?: number, a5?: number, a6?: number, a7?: number, a8?: number): void {
    if (!this.recording) {
      if (a5 !== undefined) this.target.drawImage(img, a1, a2, a3!, a4!, a5, a6!, a7!, a8!)
      else if (a3 !== undefined) this.target.drawImage(img, a1, a2, a3, a4!)
      else this.target.drawImage(img, a1, a2)
      return
    }
    this.opCount++
    this.hasImage = true
    const s = this.cur
    this.mix(OP_DRAW_IMG)
    this.mix(this.idOf(img))
    this.mix((quantAlphaStep(s.alpha) & 0xf) | (s.compId << 4))
    if (a5 !== undefined) {
      this.mixQ(a1)
      this.mixQ(a2)
      this.mixQ(a3!)
      this.mixQ(a4!)
      this.mixTransformAndArgs(a5, a6!, a7!, a8!)
      this.expandRect(a5, a6!, a7!, a8!)
    } else if (a3 !== undefined) {
      this.mixTransformAndArgs(a1, a2, a3, a4!)
      this.expandRect(a1, a2, a3, a4!)
    } else {
      const iw = (img as HTMLCanvasElement).width || (img as HTMLImageElement).naturalWidth || 0
      const ih = (img as HTMLCanvasElement).height || (img as HTMLImageElement).naturalHeight || 0
      this.mixTransformAndArgs(a1, a2, iw, ih)
      this.expandRect(a1, a2, iw, ih)
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.target.fillRect(x, y, w, h)
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_FILL_RECT)
    this.mix(s.fillHash)
    this.mix((quantAlphaStep(s.alpha) & 0xf) | (s.compId << 4))
    this.mixTransformAndArgs(x, y, w, h)
    this.expandRect(x, y, w, h)
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.target.strokeRect(x, y, w, h)
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_STROKE_RECT)
    this.mix(s.strokeHash)
    this.mixQ(s.lineWidth)
    this.mix((quantAlphaStep(s.alpha) & 0xf) | (s.compId << 4))
    this.mixTransformAndArgs(x, y, w, h)
    const pad = s.lineWidth + 1
    this.expandRect(x - pad, y - pad, w + pad * 2, h + pad * 2)
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.target.clearRect(x, y, w, h)
      return
    }
    this.opCount++
    this.mix(OP_CLEAR_RECT)
    this.mixTransformAndArgs(x, y, w, h)
  }

  // ---- Paths & Shapes ------------------------------------------------------

  beginPath(): void {
    if (!this.recording) {
      this.target.beginPath()
      return
    }
    this.mix(OP_BEGIN_PATH)
  }

  closePath(): void {
    if (!this.recording) {
      this.target.closePath()
      return
    }
    this.mix(OP_CLOSE_PATH)
  }

  moveTo(x: number, y: number): void {
    if (!this.recording) {
      this.target.moveTo(x, y)
      return
    }
    const s = this.cur
    const tx = s.a * x + s.c * y + s.e
    const ty = s.b * x + s.d * y + s.f
    this.anchorOrigin(tx, ty)
    this.mix(OP_MOVE_TO)
    this.mixQ(tx - this.originX)
    this.mixQ(ty - this.originY)
    this.fullBounds = true
  }

  lineTo(x: number, y: number): void {
    if (!this.recording) {
      this.target.lineTo(x, y)
      return
    }
    const s = this.cur
    const tx = s.a * x + s.c * y + s.e
    const ty = s.b * x + s.d * y + s.f
    this.anchorOrigin(tx, ty)
    this.mix(OP_LINE_TO)
    this.mixQ(tx - this.originX)
    this.mixQ(ty - this.originY)
    this.fullBounds = true
  }

  rect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.target.rect(x, y, w, h)
      return
    }
    this.mix(OP_RECT)
    this.mixTransformAndArgs(x, y, w, h)
    this.expandRect(x, y, w, h)
  }

  arc(x: number, y: number, r: number, start: number, end: number, ccw?: boolean): void {
    if (!this.recording) {
      this.target.arc(x, y, r, start, end, ccw)
      return
    }
    const s = this.cur
    const tx = s.a * x + s.c * y + s.e
    const ty = s.b * x + s.d * y + s.f
    this.anchorOrigin(tx, ty)
    this.mix(OP_ARC)
    this.mixQ(tx - this.originX)
    this.mixQ(ty - this.originY)
    this.mixQ(r * Math.max(Math.abs(s.a), Math.abs(s.d)))
    this.mixQ(start * 16)
    this.mixQ(end * 16)
    this.mix(ccw ? 1 : 0)
    this.expandRect(x - r - 1, y - r - 1, (r + 1) * 2, (r + 1) * 2)
  }

  ellipse(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number, ccw?: boolean): void {
    if (!this.recording) {
      this.target.ellipse(x, y, rx, ry, rot, start, end, ccw)
      return
    }
    const s = this.cur
    const tx = s.a * x + s.c * y + s.e
    const ty = s.b * x + s.d * y + s.f
    this.anchorOrigin(tx, ty)
    this.mix(OP_ELLIPSE)
    this.mixQ(tx - this.originX)
    this.mixQ(ty - this.originY)
    this.mixQ(rx * Math.abs(s.a))
    this.mixQ(ry * Math.abs(s.d))
    this.mixQ(rot * 16)
    this.mixQ(start * 16)
    this.mixQ(end * 16)
    this.mix(ccw ? 1 : 0)
    const mr = Math.max(rx, ry) + 1
    this.expandRect(x - mr, y - mr, mr * 2, mr * 2)
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {
    if (!this.recording) {
      this.target.quadraticCurveTo(cpx, cpy, x, y)
      return
    }
    const s = this.cur
    const tx0 = s.a * cpx + s.c * cpy + s.e
    const ty0 = s.b * cpx + s.d * cpy + s.f
    const tx1 = s.a * x + s.c * y + s.e
    const ty1 = s.b * x + s.d * y + s.f
    this.anchorOrigin(tx0, ty0)
    this.mix(OP_QUAD)
    this.mixQ(tx0 - this.originX)
    this.mixQ(ty0 - this.originY)
    this.mixQ(tx1 - this.originX)
    this.mixQ(ty1 - this.originY)
    this.fullBounds = true
  }

  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void {
    if (!this.recording) {
      this.target.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y)
      return
    }
    const s = this.cur
    const tx0 = s.a * cp1x + s.c * cp1y + s.e
    const ty0 = s.b * cp1x + s.d * cp1y + s.f
    const tx1 = s.a * cp2x + s.c * cp2y + s.e
    const ty1 = s.b * cp2x + s.d * cp2y + s.f
    const tx2 = s.a * x + s.c * y + s.e
    const ty2 = s.b * x + s.d * y + s.f
    this.anchorOrigin(tx0, ty0)
    this.mix(OP_BEZIER)
    this.mixQ(tx0 - this.originX)
    this.mixQ(ty0 - this.originY)
    this.mixQ(tx1 - this.originX)
    this.mixQ(ty1 - this.originY)
    this.mixQ(tx2 - this.originX)
    this.mixQ(ty2 - this.originY)
    this.fullBounds = true
  }

  fill(ruleOrPath?: CanvasFillRule | Path2D, rule?: CanvasFillRule): void {
    if (!this.recording) {
      if (ruleOrPath instanceof Path2D) this.target.fill(ruleOrPath, rule)
      else if (ruleOrPath) this.target.fill(ruleOrPath)
      else this.target.fill()
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_FILL)
    this.mix(s.fillHash)
    this.mix((quantAlphaStep(s.alpha) & 0xf) | (s.compId << 4))
    if (ruleOrPath instanceof Path2D) {
      this.fallback = true
      this.fullBounds = true
    }
  }

  stroke(path?: Path2D): void {
    if (!this.recording) {
      if (path) this.target.stroke(path)
      else this.target.stroke()
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_STROKE)
    this.mix(s.strokeHash)
    this.mixQ(s.lineWidth)
    this.mix((quantAlphaStep(s.alpha) & 0xf) | (s.compId << 4))
    this.fullBounds = true
    if (path) this.fallback = true
  }

  clip(ruleOrPath?: CanvasFillRule | Path2D, rule?: CanvasFillRule): void {
    if (!this.recording) {
      if (ruleOrPath instanceof Path2D) this.target.clip(ruleOrPath, rule)
      else if (ruleOrPath) this.target.clip(ruleOrPath)
      else this.target.clip()
      return
    }
    this.mix(OP_CLIP)
    if (ruleOrPath instanceof Path2D) {
      this.fallback = true
      this.fullBounds = true
    }
  }

  // ---- Rare / Fallback Operations ------------------------------------------

  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradient {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.target.createLinearGradient(x0, y0, x1, y1)
  }

  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradient {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.target.createRadialGradient(x0, y0, r0, x1, y1, r1)
  }

  createPattern(image: CanvasImageSource, repetition: string | null): CanvasPattern | null {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.target.createPattern(image, repetition)
  }

  fillText(text: string, x: number, y: number, maxWidth?: number): void {
    if (!this.recording) {
      this.target.fillText(text, x, y, maxWidth)
      return
    }
    this.opCount++
    this.fallback = true
    this.fullBounds = true
  }

  strokeText(text: string, x: number, y: number, maxWidth?: number): void {
    if (!this.recording) {
      this.target.strokeText(text, x, y, maxWidth)
      return
    }
    this.opCount++
    this.fallback = true
    this.fullBounds = true
  }

  measureText(text: string): TextMetrics {
    return this.target.measureText(text)
  }

  setLineDash(segments: number[]): void {
    if (!this.recording) this.target.setLineDash(segments)
    else this.fallback = true
  }

  getLineDash(): number[] {
    return this.target.getLineDash()
  }

  getImageData(sx: number, sy: number, sw: number, sh: number): ImageData {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.target.getImageData(sx, sy, sw, sh)
  }

  putImageData(imageData: ImageData, dx: number, dy: number): void {
    if (!this.recording) {
      this.target.putImageData(imageData, dx, dy)
      return
    }
    this.opCount++
    this.fallback = true
    this.fullBounds = true
  }

  createImageData(sw: number, sh: number): ImageData {
    return this.target.createImageData(sw, sh)
  }

  /** Clamped tight integer scan rect `[x0, y0, w, h]` for a cache-miss `getImageData` readback. */
  scanBounds(): { x0: number; y0: number; w: number; h: number } {
    if (this.fullBounds || this.fallback || this.maxX <= this.minX || this.maxY <= this.minY) {
      return { x0: 0, y0: 0, w: this.capW, h: this.capH }
    }
    const x0 = Math.max(0, Math.floor(this.minX) - 2)
    const y0 = Math.max(0, Math.floor(this.minY) - 2)
    const x1 = Math.min(this.capW, Math.ceil(this.maxX) + 2)
    const y1 = Math.min(this.capH, Math.ceil(this.maxY) + 2)
    const w = x1 - x0
    const h = y1 - y0
    if (w <= 0 || h <= 0) return { x0: 0, y0: 0, w: 0, h: 0 }
    return { x0, y0, w, h }
  }
}

// ---------------------------------------------------------------------------
// Data Structures
// ---------------------------------------------------------------------------

interface CachedStandee {
  key: string
  map: THREE.CanvasTexture
  emissiveMap: THREE.CanvasTexture | null
  material: THREE.Material
  depthMaterial: THREE.MeshDepthMaterial | null
  outW: number
  outH: number
  isTranslucent: boolean
  lastUsedFrame: number
}

/** Command-signature lookup entry mapping an origin-relative dry-run command hash to a shared `CachedStandee`. */
interface CmdCacheEntry {
  key: string
  /** Null when the draw call produced 0 visible pixels. */
  standee: CachedStandee | null
  /** Offset of trimmed content minX/minY relative to `recorder.originX/originY`. */
  relMinX: number
  relMinY: number
  boxW: number
  boxH: number
  isTranslucent: boolean
  lastUsedFrame: number
}

/**
 * Persistent mutable standee entry for live-animating CRT/screen props (all 15 arcade
 * cabinets, terminals, newsstand, stalls). Reuses ONE canvas + texture + material pair
 * in-place and updates pixels on staggered 6 Hz stop-motion slots with zero churn.
 */
interface LiveStandeeEntry {
  key: string
  staggerPhase: number
  outCanvas: HTMLCanvasElement
  outCtx: CanvasRenderingContext2D
  outImg: ImageData
  emCanvas: HTMLCanvasElement
  emCtx: CanvasRenderingContext2D
  emImg: ImageData
  map: THREE.CanvasTexture
  emissiveMap: THREE.CanvasTexture
  material: THREE.Material
  depthMaterial: THREE.MeshDepthMaterial | null
  minX: number
  minY: number
  boxW: number
  boxH: number
  outW: number
  outH: number
  isTranslucent: boolean
  lastCmdKey: string
  lastBeat: number
  lastUsedFrame: number
}

/**
 * Zero-`getImageData` direct-draw reusable canvas slot for tiny `fillRect`-only ambient
 * life particles (wisps, spores, glimmer dust). Replays directly onto a fixed 48×48
 * CanvasTexture at staggered 8 Hz cadence — zero readbacks, zero texture/material churn.
 */
interface ParticleSlot {
  key: string
  staggerPhase: number
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  map: THREE.CanvasTexture
  material: THREE.MeshBasicMaterial
  minX: number
  minY: number
  lastBeat: number
  lastCmdKey: string
  lastUsedFrame: number
}

interface StandeeSlot {
  pivot: THREE.Group
  mesh: THREE.Mesh
}

interface FlipState {
  horiz: 'left' | 'right'
  /** Remaining flip progress `1 -> 0` (0 = settled). */
  progress: number
  /** +1 or -1 spin direction. */
  sign: number
  lastSeenFrame: number
}

interface LocalEmitRect {
  x0: number
  y0: number
  x1: number
  y1: number
}

interface OrderedItem {
  item: SceneItem
  idx: number
  wz: number
}

interface DirActor {
  key: string
  x: number
  y: number
  dir: Dir
}

export interface StandeeSyncInput {
  items: readonly SceneItem[]
  emit: readonly Emit[]
  s: GameState
  ui: FrameUI
  cx: number
  cy: number
  k: number
  dt: number
  time: number
  poses: number
  wobble: number
  /** Cassette polarity blend: 0 = Side A Craft Paper, 1 = Side B Neon-CRT Phosphor. */
  sideMix?: number
  /** Decaying 0..1 degauss pulse fired on Cassette Side A <-> Side B flip. */
  degaussPulse?: number
  getGroundElevation: (tileX: number, tileY: number) => number
  isExtrudedBuildingCell?: (col: number, row: number) => boolean
  /** Where the camera is: `Item.front` goes towards it. */
  eye?: THREE.Vector3
}

export interface PaperStandees {
  /** Scratch 2D canvas context facade to pass into `kit.queue(...)`. */
  readonly scratchContext: CanvasRenderingContext2D
  /** Capture, cache, place, tilt, and animate all queued 8-bit entities as 3D die-cut paper standees. */
  sync(input: StandeeSyncInput): void
  /** Number of active visible standees on the last frame (for diagnostics/tests). */
  activeCount(): number
  /** Current number of cached GPU standee textures. */
  cacheSize(): number
  /** Release all GPU geometries, materials, and cached standee textures. */
  dispose(): void
}

/** What is light and no card (a picture all of whose dots are seen through): unlit, and no shade of it on the floor. */
export const lightMaterial = (map: THREE.Texture) => new THREE.MeshBasicMaterial({
  map,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
  side: THREE.DoubleSide,
  forceSinglePass: true, // one flat card: three's two passes (back, front) would only draw it twice
})

/**
 * Create the 8-bit die-cut paper-doll standee system mounted into `stage.actorGroup`.
 */
export function createPaperStandees(actorGroup: THREE.Group): PaperStandees {
  const root = new THREE.Group()
  root.name = 'paper-standees-root'
  actorGroup.add(root)

  // Shared unit geometries across all pooled standee slots (zero per-frame geometry allocation).
  const unitPlane = new THREE.PlaneGeometry(1, 1)
  const shadowGeo = new THREE.PlaneGeometry(1, 1)
  shadowGeo.rotateX(-Math.PI / 2)

  // 1. Single InstancedMesh for ALL standee ground contact shadows (1 draw call total).
  const shadowTex = createContactShadowTexture()
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  let shadowCapacity = INIT_INSTANCE_CAPACITY
  let shadowInstanced = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowCapacity)
  shadowInstanced.name = 'paper-standee-shadows'
  shadowInstanced.renderOrder = 1
  shadowInstanced.castShadow = false
  shadowInstanced.receiveShadow = false
  shadowInstanced.frustumCulled = false
  shadowInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  shadowInstanced.count = 0
  shadowInstanced.visible = false
  root.add(shadowInstanced)

  // 2. Single InstancedMesh for ALL slotted corrugated-cardboard easel foot-tabs (+1 draw call total).
  const footTabTex = createFootTabTexture()
  const footTabMat = new THREE.MeshLambertMaterial({
    map: footTabTex,
    transparent: true,
    alphaTest: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  let footTabCapacity = INIT_INSTANCE_CAPACITY
  let footTabInstanced = new THREE.InstancedMesh(shadowGeo, footTabMat, footTabCapacity)
  footTabInstanced.name = 'paper-standee-foottabs'
  footTabInstanced.renderOrder = 2
  footTabInstanced.castShadow = false
  footTabInstanced.receiveShadow = true
  footTabInstanced.frustumCulled = false
  footTabInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  footTabInstanced.count = 0
  footTabInstanced.visible = false
  root.add(footTabInstanced)

  const instMatrix = new THREE.Matrix4()
  const instPos = new THREE.Vector3()
  const instScale = new THREE.Vector3()
  const instQuat = new THREE.Quaternion()

  function ensureShadowCapacity(needed: number): void {
    if (needed <= shadowCapacity) return
    const nextCap = Math.max(needed + 32, shadowCapacity * 2)
    root.remove(shadowInstanced)
    shadowInstanced.dispose()
    shadowCapacity = nextCap
    shadowInstanced = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowCapacity)
    shadowInstanced.name = 'paper-standee-shadows'
    shadowInstanced.renderOrder = 1
    shadowInstanced.castShadow = false
    shadowInstanced.receiveShadow = false
    shadowInstanced.frustumCulled = false
    shadowInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    root.add(shadowInstanced)
  }

  function ensureFootTabCapacity(needed: number): void {
    if (needed <= footTabCapacity) return
    const nextCap = Math.max(needed + 32, footTabCapacity * 2)
    root.remove(footTabInstanced)
    footTabInstanced.dispose()
    footTabCapacity = nextCap
    footTabInstanced = new THREE.InstancedMesh(shadowGeo, footTabMat, footTabCapacity)
    footTabInstanced.name = 'paper-standee-foottabs'
    footTabInstanced.renderOrder = 2
    footTabInstanced.castShadow = false
    footTabInstanced.receiveShadow = true
    footTabInstanced.frustumCulled = false
    footTabInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    root.add(footTabInstanced)
  }

  // Scratch canvas + zero-readback 2D Command-Signature Recorder facade.
  const scratchCanvas = makeCanvas(BIG_CAP.w, BIG_CAP.h)
  const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true })!
  scratchCtx.imageSmoothingEnabled = false
  const recorder = new ScratchRecorder(scratchCtx)

  // Reusable pixel classification buffers for building multi-ply borders & CRT halation without allocations.
  let solidMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)
  let borderMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)
  let emitMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)

  // Partitioned LRU caches (opaque vs translucent) + persistent live-screen & ambient-particle pools.
  const opaqueCache = new Map<string, CachedStandee>()
  const translucentCache = new Map<string, CachedStandee>()
  const cmdCache = new Map<string, CmdCacheEntry>()
  const liveEntries = new Map<string, LiveStandeeEntry>()
  const particleSlots = new Map<string, ParticleSlot>()

  const slots: StandeeSlot[] = []
  let activeSlots = 0
  let frameCounter = 0

  // Horizontal flip tracker for snappy 180° paper-card turns when actors reverse left <-> right.
  const flips = new Map<string, FlipState>()
  let lastMapId = ''
  let lastLiveEmissive = -1
  // Tactile 110ms cardstock landing & roll squash state for the hero standee (feet pinned to the ground).
  const SQUASH_S = 0.11
  let wasHeroAir = false
  let wasHeroRoll = false
  let heroSquashT = 0
  let heroSquashAmp = 1

  // Pre-allocated reusable per-frame working pools (zero per-frame array/object churn).
  const rawEmitsPool: LocalEmitRect[] = []
  const localEmitsPool: LocalEmitRect[] = []
  const dirActorPool: DirActor[] = []
  let dirActorCount = 0
  const orderPool: OrderedItem[] = []
  const ordered: OrderedItem[] = []

  function ensureSlot(index: number): StandeeSlot {
    let slot = slots[index]
    if (slot) return slot
    const pivot = new THREE.Group()
    pivot.name = `paper-standee-${index}`

    const mesh = new THREE.Mesh(unitPlane)
    mesh.castShadow = true
    mesh.receiveShadow = true
    pivot.add(mesh)

    root.add(pivot)
    slot = { pivot, mesh }
    slots[index] = slot
    return slot
  }

  function zeroCanvas(c: unknown): void {
    if (typeof HTMLCanvasElement !== 'undefined' && c instanceof HTMLCanvasElement) {
      c.width = 0
      c.height = 0
    }
  }

  function disposeEntry(entry: CachedStandee): void {
    zeroCanvas(entry.map.image)
    entry.map.dispose()
    if (entry.emissiveMap) {
      zeroCanvas(entry.emissiveMap.image)
      entry.emissiveMap.dispose()
    }
    entry.material.dispose()
    if (entry.depthMaterial) entry.depthMaterial.dispose()
  }

  function disposeLiveEntry(entry: LiveStandeeEntry): void {
    zeroCanvas(entry.outCanvas)
    zeroCanvas(entry.emCanvas)
    entry.map.dispose()
    entry.emissiveMap.dispose()
    entry.material.dispose()
    if (entry.depthMaterial) entry.depthMaterial.dispose()
  }

  function disposeParticleSlot(p: ParticleSlot): void {
    zeroCanvas(p.canvas)
    p.map.dispose()
    p.material.dispose()
  }

  function evictPool(pool: Map<string, CachedStandee>, cap: number, currentFrame: number): void {
    if (pool.size <= cap) return
    const target = Math.floor(cap * 0.8)
    const candidates: CachedStandee[] = []
    for (const entry of pool.values()) {
      if (entry.lastUsedFrame < currentFrame) candidates.push(entry)
    }
    candidates.sort((a, b) => a.lastUsedFrame - b.lastUsedFrame)
    const evicted = new Set<CachedStandee>()
    for (const entry of candidates) {
      if (pool.size <= target) break
      pool.delete(entry.key)
      evicted.add(entry)
      disposeEntry(entry)
    }
    if (evicted.size > 0) {
      for (const [ck, cv] of cmdCache) {
        if (cv.standee && evicted.has(cv.standee)) cmdCache.delete(ck)
      }
    }
  }

  function evictIfNeeded(currentFrame: number): void {
    evictPool(opaqueCache, MAX_OPAQUE_CACHE, currentFrame)
    evictPool(translucentCache, MAX_TRANSLUCENT_CACHE, currentFrame)
    if (cmdCache.size > MAX_CMD_ENTRIES) {
      const target = Math.floor(MAX_CMD_ENTRIES * 0.8)
      const candidates: CmdCacheEntry[] = []
      for (const entry of cmdCache.values()) {
        if (entry.lastUsedFrame < currentFrame) candidates.push(entry)
      }
      candidates.sort((a, b) => a.lastUsedFrame - b.lastUsedFrame)
      for (const entry of candidates) {
        if (cmdCache.size <= target) break
        cmdCache.delete(entry.key)
      }
    }
    if (particleSlots.size > MAX_PARTICLE_SLOTS) {
      let oldest: ParticleSlot | null = null
      for (const p of particleSlots.values()) {
        if (p.lastUsedFrame < currentFrame && (!oldest || p.lastUsedFrame < oldest.lastUsedFrame)) {
          oldest = p
        }
      }
      if (oldest) {
        particleSlots.delete(oldest.key)
        disposeParticleSlot(oldest)
      }
    }
  }

  function stepFlip(actorKey: string, dir: Dir, dt: number, reduced: boolean): number {
    const horiz = dir === 'left' || dir === 'right' ? dir : null
    let st = flips.get(actorKey)
    if (!st) {
      st = { horiz: horiz ?? 'right', progress: 0, sign: 1, lastSeenFrame: frameCounter }
      flips.set(actorKey, st)
      return 0
    }
    st.lastSeenFrame = frameCounter
    if (horiz && horiz !== st.horiz) {
      st.sign = horiz === 'left' ? 1 : -1
      st.horiz = horiz
      st.progress = reduced ? 0 : 1
    }
    if (st.progress > 0 && dt > 0) {
      st.progress = Math.max(0, st.progress - dt / FLIP_DURATION)
    }
    if (reduced || st.progress <= 0) return 0
    const eased = st.progress * st.progress * (3 - 2 * st.progress)
    return st.sign * eased * Math.PI
  }

  /**
   * Paint trimmed 8-bit pixels + multi-ply hand-cut cardstock border (cream rag core,
   * corrugated kraft outer ply, sepia deckle shadow) + masking-tape tabs / fold-spine
   * crease + curved CRT glass scanlines, glass specular glint & 2 px neon halation spill.
   */
  function rasterizePaperCard(
    src: Uint8ClampedArray,
    srcW: number,
    srcOffX: number,
    srcOffY: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    outW: number,
    outH: number,
    isTranslucent: boolean,
    cardKind: number,
    emits: readonly LocalEmitRect[],
    emitCount: number,
    dst: Uint8ClampedArray,
    emDst: Uint8ClampedArray | null,
    ensureEmissive?: () => Uint8ClampedArray,
  ): boolean {
    const total = outW * outH
    if (solidMask.length < total) {
      solidMask = new Uint8Array(total)
      borderMask = new Uint8Array(total)
      emitMask = new Uint8Array(total)
    }
    solidMask.fill(0, 0, total)
    borderMask.fill(0, 0, total)
    emitMask.fill(0, 0, total)
    dst.fill(0)
    if (emDst) emDst.fill(0)

    let hasEmissive = false
    let curEmDst = emDst

    // 1. Copy crisp 8-bit sprite pixels + apply CRT glass curvature/scanlines inside `emit` screens.
    for (let sy = minY; sy <= maxY; sy++) {
      const oy = sy - minY + BORDER_PAD
      const srcRow = (sy - srcOffY) * srcW
      for (let sx = minX; sx <= maxX; sx++) {
        const si = (srcRow + (sx - srcOffX)) * 4
        const a = src[si + 3]!
        if (a < 24) continue
        const r = src[si]!
        const g = src[si + 1]!
        const b = src[si + 2]!
        if (!isTranslucent && a < 170 && r + g + b < 120) {
          continue
        }
        const ox = sx - minX + BORDER_PAD
        const idx = oy * outW + ox
        const di = idx * 4
        solidMask[idx] = 1

        let hitEmit: LocalEmitRect | null = null
        for (let ei = 0; ei < emitCount; ei++) {
          const er = emits[ei]!
          if (ox >= er.x0 && ox < er.x1 && oy >= er.y0 && oy < er.y1) {
            hitEmit = er
            break
          }
        }

        if (hitEmit) {
          emitMask[idx] = 1
          const rw = hitEmit.x1 - hitEmit.x0
          const rh = hitEmit.y1 - hitEmit.y0
          const dx = ox - hitEmit.x0
          const dy = oy - hitEmit.y0
          const isCrtCorner =
            rw >= 6 && rh >= 6 && (dx === 0 || dx === rw - 1) && (dy === 0 || dy === rh - 1)

          if (isCrtCorner) {
            dst[di] = 18
            dst[di + 1] = 10
            dst[di + 2] = 31
            dst[di + 3] = 255
          } else {
            const oddScan = rh >= 5 && (dy & 1) === 1
            const scanDiff = oddScan ? 0.9 : 1.0
            const scanEm = oddScan ? 0.8 : 1.08
            const isGlint =
              rw >= 5 &&
              rh >= 5 &&
              ((dy === 1 && dx >= 1 && dx <= Math.min(3, rw - 3)) || (dy === 2 && dx === 1))
            const glintAdd = isGlint ? 36 : 0

            dst[di] = clampByte(r * scanDiff + glintAdd)
            dst[di + 1] = clampByte(g * scanDiff + glintAdd)
            dst[di + 2] = clampByte(b * scanDiff + glintAdd)
            dst[di + 3] = isTranslucent ? a : 255

            if (!curEmDst && ensureEmissive) curEmDst = ensureEmissive()
            if (curEmDst) {
              curEmDst[di] = clampByte(r * scanEm + glintAdd * 0.6)
              curEmDst[di + 1] = clampByte(g * scanEm + glintAdd * 0.6)
              curEmDst[di + 2] = clampByte(b * scanEm + glintAdd * 0.6)
              curEmDst[di + 3] = 255
              hasEmissive = true
            }
          }
        } else {
          dst[di] = r
          dst[di + 1] = g
          dst[di + 2] = b
          dst[di + 3] = isTranslucent ? a : 255

          if (!isTranslucent) {
            const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b)
            const minC = r < g ? (r < b ? r : b) : (g < b ? g : b)
            const vividNeon = maxC >= 228 && (maxC - minC) * 100 >= maxC * 52
            const fireGlow = r >= 235 && g >= 115 && b <= 95
            if (vividNeon || fireGlow) {
              if (!curEmDst && ensureEmissive) curEmDst = ensureEmissive()
              if (curEmDst) {
                curEmDst[di] = Math.round(r * 0.55)
                curEmDst[di + 1] = Math.round(g * 0.55)
                curEmDst[di + 2] = Math.round(b * 0.55)
                curEmDst[di + 3] = 255
                hasEmissive = true
              }
            }
          }
        }
      }
    }

    // 2. Multi-ply die-cut cardstock border.
    if (!isTranslucent) {
      for (let oy = 2; oy < outH - 2; oy++) {
        for (let ox = 2; ox < outW - 2; ox++) {
          const idx = oy * outW + ox
          if (solidMask[idx]) continue
          const up = solidMask[idx - outW]!
          const dn = solidMask[idx + outW]!
          const lt = solidMask[idx - 1]!
          const rt = solidMask[idx + 1]!
          const ul = solidMask[idx - outW - 1]!
          const ur = solidMask[idx - outW + 1]!
          const dl = solidMask[idx + outW - 1]!
          const dr = solidMask[idx + outW + 1]!
          if (up || dn || lt || rt || ul || ur || dl || dr) {
            borderMask[idx] = 1
            const di = idx * 4
            if (up && !dn) {
              dst[di] = LIP_R
              dst[di + 1] = LIP_G
              dst[di + 2] = LIP_B
              dst[di + 3] = 255
            } else {
              dst[di] = CORE_R
              dst[di + 1] = CORE_G
              dst[di + 2] = CORE_B
              dst[di + 3] = 255
            }
          }
        }
      }

      for (let oy = 1; oy < outH - 1; oy++) {
        for (let ox = 1; ox < outW - 1; ox++) {
          const idx = oy * outW + ox
          if (solidMask[idx] || borderMask[idx]) continue
          const bUp = borderMask[idx - outW] === 1
          const bDn = borderMask[idx + outW] === 1
          const bLt = borderMask[idx - 1] === 1
          const bRt = borderMask[idx + 1] === 1
          if (bUp || bDn || bLt || bRt) {
            borderMask[idx] = 2
            const di = idx * 4
            if (bUp && !bDn && oy >= 2 && solidMask[idx - outW * 2]) {
              dst[di] = DECKLE_R
              dst[di + 1] = DECKLE_G
              dst[di + 2] = DECKLE_B
              dst[di + 3] = 255
            } else if ((bUp && !bDn) || (bLt && !bRt)) {
              dst[di] = OUT_KRAFT_R
              dst[di + 1] = OUT_KRAFT_G
              dst[di + 2] = OUT_KRAFT_B
              dst[di + 3] = 255
            } else {
              dst[di] = OUT_LIGHT_R
              dst[di + 1] = OUT_LIGHT_G
              dst[di + 2] = OUT_LIGHT_B
              dst[di + 3] = 255
            }
          }
        }
      }

      // 3. Subtle vertical paper-fold spine crease on wide folded cardboard props.
      if (cardKind === CARD_FOLDED && outW >= 30) {
        const midX = outW >> 1
        for (let oy = BORDER_PAD; oy < outH - BORDER_PAD; oy++) {
          const lIdx = oy * outW + (midX - 1)
          const rIdx = oy * outW + midX
          if (solidMask[lIdx] && !emitMask[lIdx]) {
            const li = lIdx * 4
            dst[li] = clampByte(dst[li]! + 14)
            dst[li + 1] = clampByte(dst[li + 1]! + 12)
            dst[li + 2] = clampByte(dst[li + 2]! + 10)
          }
          if (solidMask[rIdx] && !emitMask[rIdx]) {
            const ri = rIdx * 4
            dst[ri] = clampByte(dst[ri]! - 16)
            dst[ri + 1] = clampByte(dst[ri + 1]! - 16)
            dst[ri + 2] = clampByte(dst[ri + 2]! - 14)
          }
        }
      }

      // 4. Angled translucent beige masking-tape corner tabs on wall-mounted paper boards (`it.wall`).
      if (cardKind === CARD_WALL && outW >= 18 && outH >= 14) {
        const paintTapePx = (tx: number, ty: number, shade: boolean) => {
          if (tx < 0 || ty < 0 || tx >= outW || ty >= outH) return
          const ti = (ty * outW + tx) * 4
          const tr = shade ? TAPE_SHADE_R : TAPE_R
          const tg = shade ? TAPE_SHADE_G : TAPE_G
          const tb = shade ? TAPE_SHADE_B : TAPE_B
          if (dst[ti + 3]! > 0) {
            dst[ti] = clampByte(dst[ti]! * 0.25 + tr * 0.75)
            dst[ti + 1] = clampByte(dst[ti + 1]! * 0.25 + tg * 0.75)
            dst[ti + 2] = clampByte(dst[ti + 2]! * 0.25 + tb * 0.75)
          } else {
            dst[ti] = tr
            dst[ti + 1] = tg
            dst[ti + 2] = tb
            dst[ti + 3] = 255
          }
        }
        paintTapePx(2, 1, false); paintTapePx(3, 1, false); paintTapePx(4, 1, true)
        paintTapePx(1, 2, false); paintTapePx(2, 2, false); paintTapePx(3, 2, true)
        paintTapePx(1, 3, true); paintTapePx(2, 3, true)
        const rx = outW - 1
        paintTapePx(rx - 4, 1, true); paintTapePx(rx - 3, 1, false); paintTapePx(rx - 2, 1, false)
        paintTapePx(rx - 3, 2, true); paintTapePx(rx - 2, 2, false); paintTapePx(rx - 1, 2, false)
        paintTapePx(rx - 2, 3, true); paintTapePx(rx - 1, 3, true)
      }

      // 5. Colored 2 px neon phosphor halation spill from CRT `emit` screens onto surrounding matte paper/cardboard.
      if (emitCount > 0) {
        for (let ei = 0; ei < emitCount; ei++) {
          const er = emits[ei]!
          const rx0 = Math.max(0, er.x0)
          const ry0 = Math.max(0, er.y0)
          const rx1 = Math.min(outW, er.x1)
          const ry1 = Math.min(outH, er.y1)
          if (rx1 <= rx0 || ry1 <= ry0) continue

          const hx0 = Math.max(0, rx0 - 2)
          const hy0 = Math.max(0, ry0 - 2)
          const hx1 = Math.min(outW - 1, rx1 + 1)
          const hy1 = Math.min(outH - 1, ry1 + 1)

          for (let oy = hy0; oy <= hy1; oy++) {
            const cy = oy < ry0 ? ry0 : oy >= ry1 ? ry1 - 1 : oy
            const dy = oy < ry0 ? ry0 - oy : oy >= ry1 ? oy - (ry1 - 1) : 0
            for (let ox = hx0; ox <= hx1; ox++) {
              const idx = oy * outW + ox
              if (emitMask[idx] || (!solidMask[idx] && !borderMask[idx])) continue
              const cx = ox < rx0 ? rx0 : ox >= rx1 ? rx1 - 1 : ox
              const dx = ox < rx0 ? rx0 - ox : ox >= rx1 ? ox - (rx1 - 1) : 0
              const dist = dx > dy ? dx : dy
              if (dist === 0 || dist > 2) continue

              const si = (cy * outW + cx) * 4
              const sr = dst[si]!
              const sg = dst[si + 1]!
              const sb = dst[si + 2]!
              const maxS = sr > sg ? (sr > sb ? sr : sb) : (sg > sb ? sg : sb)
              if (maxS < 95) continue

              const diffMix = dist === 1 ? 0.22 : 0.1
              const emMix = dist === 1 ? 0.36 : 0.16
              const di = idx * 4
              dst[di] = clampByte(dst[di]! * (1 - diffMix) + sr * diffMix)
              dst[di + 1] = clampByte(dst[di + 1]! * (1 - diffMix) + sg * diffMix)
              dst[di + 2] = clampByte(dst[di + 2]! * (1 - diffMix) + sb * diffMix)

              if (!curEmDst && ensureEmissive) curEmDst = ensureEmissive()
              if (curEmDst) {
                curEmDst[di] = clampByte(Math.max(curEmDst[di]!, sr * emMix))
                curEmDst[di + 1] = clampByte(Math.max(curEmDst[di + 1]!, sg * emMix))
                curEmDst[di + 2] = clampByte(Math.max(curEmDst[di + 2]!, sb * emMix))
                curEmDst[di + 3] = 255
                hasEmissive = true
              }
            }
          }
        }
      }
    }

    return hasEmissive
  }

  /**
   * Build an immutable cached standee GPU texture + material from trimmed scratch pixels.
   */
  function buildStandeeEntry(
    key: string,
    src: Uint8ClampedArray,
    srcW: number,
    srcOffX: number,
    srcOffY: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    isTranslucent: boolean,
    cardKind: number,
    wobbleVal: number,
    emits: readonly LocalEmitRect[],
    emitCount: number,
    peep: boolean,
  ): CachedStandee {
    const outW = maxX - minX + 1 + BORDER_PAD * 2
    const outH = maxY - minY + 1 + BORDER_PAD * 2

    const outCanvas = makeCanvas(outW, outH)
    const outCtx = outCanvas.getContext('2d')!
    const outImg = outCtx.createImageData(outW, outH)

    const emBox: { buf: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData; dst: Uint8ClampedArray } | null } = { buf: null }
    const ensureEmissive = (): Uint8ClampedArray => {
      if (!emBox.buf) {
        const canvas = makeCanvas(outW, outH)
        const ctx = canvas.getContext('2d')!
        const img = ctx.createImageData(outW, outH)
        emBox.buf = { canvas, ctx, img, dst: img.data }
      }
      return emBox.buf.dst
    }

    rasterizePaperCard(
      src,
      srcW,
      srcOffX,
      srcOffY,
      minX,
      minY,
      maxX,
      maxY,
      outW,
      outH,
      isTranslucent,
      cardKind,
      emits,
      emitCount,
      outImg.data,
      null,
      ensureEmissive,
    )

    outCtx.putImageData(outImg, 0, 0)
    const map = configurePixelTexture(new THREE.CanvasTexture(outCanvas))
    map.wrapS = THREE.ClampToEdgeWrapping
    map.wrapT = THREE.ClampToEdgeWrapping

    let emissiveMap: THREE.CanvasTexture | null = null
    if (emBox.buf) {
      emBox.buf.ctx.putImageData(emBox.buf.img, 0, 0)
      emissiveMap = configurePixelTexture(new THREE.CanvasTexture(emBox.buf.canvas))
      emissiveMap.wrapS = THREE.ClampToEdgeWrapping
      emissiveMap.wrapT = THREE.ClampToEdgeWrapping
    }

    let material: THREE.Material
    let depthMaterial: THREE.MeshDepthMaterial | null = null
    if (isTranslucent) {
      material = lightMaterial(map)
    } else {
      material = createPaperStandeeMaterial({
        map,
        emissiveMap,
        emissive: emissiveMap ? 0xffffff : 0x000000,
        emissiveIntensity: emissiveMap ? 0.95 : 0,
        emissiveBoost: 1.25,
        alphaTest: 0.5,
        fibreScale: 1.6,
        fibreStrength: 0.9,
        cutEdge: 0.5,
        foldCrease: cardKind === CARD_FOLDED ? 0.55 : 0.25,
        crtEmissive: emissiveMap ? (emitCount > 0 ? 0.95 : 0.45) : 0,
        wobble: wobbleVal,
        peep,
        side: THREE.DoubleSide,
      })
      depthMaterial = createPaperDepthMaterial(map, 0.5, wobbleVal)
    }

    return {
      key,
      map,
      emissiveMap,
      material,
      depthMaterial,
      outW,
      outH,
      isTranslucent,
      lastUsedFrame: frameCounter,
    }
  }

  /**
   * Create or update in-place a persistent `LiveStandeeEntry` (zero canvas/texture/material churn).
   */
  function upsertLiveStandee(
    existing: LiveStandeeEntry | undefined,
    liveKey: string,
    staggerPhase: number,
    cmdKey: string,
    beat: number,
    src: Uint8ClampedArray,
    srcW: number,
    srcOffX: number,
    srcOffY: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    isTranslucent: boolean,
    cardKind: number,
    wobbleVal: number,
    emits: readonly LocalEmitRect[],
    emitCount: number,
  ): LiveStandeeEntry {
    const boxW = maxX - minX + 1
    const boxH = maxY - minY + 1
    const outW = boxW + BORDER_PAD * 2
    const outH = boxH + BORDER_PAD * 2

    if (existing && existing.outW === outW && existing.outH === outH && existing.isTranslucent === isTranslucent) {
      rasterizePaperCard(
        src,
        srcW,
        srcOffX,
        srcOffY,
        minX,
        minY,
        maxX,
        maxY,
        outW,
        outH,
        isTranslucent,
        cardKind,
        emits,
        emitCount,
        existing.outImg.data,
        existing.emImg.data,
      )
      existing.outCtx.putImageData(existing.outImg, 0, 0)
      existing.emCtx.putImageData(existing.emImg, 0, 0)
      existing.map.needsUpdate = true
      existing.emissiveMap.needsUpdate = true
      existing.minX = minX
      existing.minY = minY
      existing.boxW = boxW
      existing.boxH = boxH
      existing.lastCmdKey = cmdKey
      existing.lastBeat = beat
      existing.lastUsedFrame = frameCounter
      return existing
    }

    if (existing) disposeLiveEntry(existing)

    const outCanvas = makeCanvas(outW, outH)
    const outCtx = outCanvas.getContext('2d')!
    const outImg = outCtx.createImageData(outW, outH)

    const emCanvas = makeCanvas(outW, outH)
    const emCtx = emCanvas.getContext('2d')!
    const emImg = emCtx.createImageData(outW, outH)

    rasterizePaperCard(
      src,
      srcW,
      srcOffX,
      srcOffY,
      minX,
      minY,
      maxX,
      maxY,
      outW,
      outH,
      isTranslucent,
      cardKind,
      emits,
      emitCount,
      outImg.data,
      emImg.data,
    )

    outCtx.putImageData(outImg, 0, 0)
    emCtx.putImageData(emImg, 0, 0)

    const map = configurePixelTexture(new THREE.CanvasTexture(outCanvas))
    map.wrapS = THREE.ClampToEdgeWrapping
    map.wrapT = THREE.ClampToEdgeWrapping

    const emissiveMap = configurePixelTexture(new THREE.CanvasTexture(emCanvas))
    emissiveMap.wrapS = THREE.ClampToEdgeWrapping
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping

    let material: THREE.Material
    let depthMaterial: THREE.MeshDepthMaterial | null = null
    if (isTranslucent) {
      material = lightMaterial(map)
    } else {
      material = createPaperStandeeMaterial({
        map,
        emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: 0.98,
        emissiveBoost: 1.32,
        alphaTest: 0.5,
        fibreScale: 1.6,
        fibreStrength: 0.9,
        cutEdge: 0.5,
        foldCrease: cardKind === CARD_FOLDED ? 0.55 : 0.25,
        crtEmissive: 1.0,
        wobble: wobbleVal,
        side: THREE.DoubleSide,
      })
      depthMaterial = createPaperDepthMaterial(map, 0.5, wobbleVal)
    }

    const created: LiveStandeeEntry = {
      key: liveKey,
      staggerPhase,
      outCanvas,
      outCtx,
      outImg,
      emCanvas,
      emCtx,
      emImg,
      map,
      emissiveMap,
      material,
      depthMaterial,
      minX,
      minY,
      boxW,
      boxH,
      outW,
      outH,
      isTranslucent,
      lastCmdKey: cmdKey,
      lastBeat: beat,
      lastUsedFrame: frameCounter,
    }
    liveEntries.set(liveKey, created)
    return created
  }

  /**
   * Direct-draw reusable `ParticleSlot` for tiny `fillRect`-only ambient life particles
   * (wisps, spores, glimmer dust): replays directly into a fixed 48×48 `CanvasTexture`
   * at staggered 8 Hz cadence — ZERO `getImageData`, ZERO GPU texture/material churn!
   */
  function upsertParticleSlot(
    pKey: string,
    cmdKey: string,
    it: SceneItem,
    baseTx: number,
    baseTy: number,
    recMinX: number,
    recMinY: number,
    recMaxX: number,
    recMaxY: number,
    time: number,
    reduced: boolean,
  ): ParticleSlot | null {
    let slot = particleSlots.get(pKey)
    const staggerPhase = slot ? slot.staggerPhase : (Math.abs(hashString(pKey)) % 8) / 8
    const pBeat = reduced ? 0 : Math.floor(time * 8 + staggerPhase)

    const midX = Math.round((recMinX + recMaxX) * 0.5)
    const midY = Math.round((recMinY + recMaxY) * 0.5)
    const boxMinX = midX - (PARTICLE_CANVAS_SIZE >> 1)
    const boxMinY = midY - (PARTICLE_CANVAS_SIZE >> 1)

    if (slot) {
      slot.lastUsedFrame = frameCounter
      if (slot.lastBeat === pBeat || slot.lastCmdKey === cmdKey) {
        slot.lastBeat = pBeat
        slot.minX = boxMinX
        slot.minY = boxMinY
        return slot
      }
    } else {
      const canvas = makeCanvas(PARTICLE_CANVAS_SIZE, PARTICLE_CANVAS_SIZE)
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      const map = configurePixelTexture(new THREE.CanvasTexture(canvas))
      map.wrapS = THREE.ClampToEdgeWrapping
      map.wrapT = THREE.ClampToEdgeWrapping
      const material = new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      })
      slot = {
        key: pKey,
        staggerPhase,
        canvas,
        ctx,
        map,
        material,
        minX: boxMinX,
        minY: boxMinY,
        lastBeat: -1,
        lastCmdKey: '',
        lastUsedFrame: frameCounter,
      }
      particleSlots.set(pKey, slot)
    }

    const pCtx = slot.ctx
    pCtx.setTransform(1, 0, 0, 1, 0, 0)
    pCtx.globalAlpha = 1
    pCtx.globalCompositeOperation = 'source-over'
    pCtx.clearRect(0, 0, PARTICLE_CANVAS_SIZE, PARTICLE_CANVAS_SIZE)
    pCtx.save()
    pCtx.setTransform(1, 0, 0, 1, baseTx - boxMinX, baseTy - boxMinY)
    recorder.beginReplay(pCtx, false)
    let ok = true
    try {
      it.draw()
    } catch {
      ok = false
    }
    pCtx.restore()
    recorder.beginReplay(scratchCtx, false)
    if (!ok) return null

    slot.minX = boxMinX
    slot.minY = boxMinY
    slot.lastBeat = pBeat
    slot.lastCmdKey = cmdKey
    slot.map.needsUpdate = true
    return slot
  }

  /**
   * Replay `it.draw()` onto the real `scratchCtx` and read back ONLY the tight
   * dirty bounding box (`scanBounds()`), returning content bounds + RGBA pixels.
   */
  function captureScratchPixels(
    it: SceneItem,
    baseTx: number,
    baseTy: number,
    capW: number,
    capH: number,
    scanX0: number,
    scanY0: number,
    scanW: number,
    scanH: number,
    quantizeAlpha: boolean,
  ): {
    imgData: Uint8ClampedArray
    minX: number
    minY: number
    maxX: number
    maxY: number
    isTranslucent: boolean
  } | null {
    if (scanW <= 0 || scanH <= 0) return null

    recorder.beginReplay(scratchCtx, quantizeAlpha)
    scratchCtx.setTransform(1, 0, 0, 1, 0, 0)
    scratchCtx.globalAlpha = 1
    scratchCtx.globalCompositeOperation = 'source-over'
    scratchCtx.clearRect(scanX0, scanY0, scanW, scanH)

    scratchCtx.save()
    scratchCtx.beginPath()
    scratchCtx.rect(scanX0, scanY0, scanW, scanH)
    scratchCtx.clip()
    scratchCtx.setTransform(1, 0, 0, 1, baseTx, baseTy)
    try {
      it.draw()
    } catch {
      scratchCtx.restore()
      return null
    }
    scratchCtx.restore()

    const imgData = scratchCtx.getImageData(scanX0, scanY0, scanW, scanH).data
    let maxAlpha = 0
    let anyMinX = capW
    let anyMinY = capH
    let anyMaxX = -1
    let anyMaxY = -1
    let solMinX = capW
    let solMinY = capH
    let solMaxX = -1
    let solMaxY = -1

    for (let ly = 0; ly < scanH; ly++) {
      const py = scanY0 + ly
      const rowOff = ly * scanW
      for (let lx = 0; lx < scanW; lx++) {
        const i = (rowOff + lx) * 4
        const a = imgData[i + 3]!
        if (a < 24) continue
        const px = scanX0 + lx
        if (a > maxAlpha) maxAlpha = a
        if (px < anyMinX) anyMinX = px
        if (px > anyMaxX) anyMaxX = px
        if (py < anyMinY) anyMinY = py
        if (py > anyMaxY) anyMaxY = py
        const r = imgData[i]!
        const g = imgData[i + 1]!
        const b = imgData[i + 2]!
        if (a >= 170 || (a >= 64 && r + g + b >= 120)) {
          if (px < solMinX) solMinX = px
          if (px > solMaxX) solMaxX = px
          if (py < solMinY) solMinY = py
          if (py > solMaxY) solMaxY = py
        }
      }
    }

    if (maxAlpha < 24 || anyMaxX < anyMinX) return null

    let isTranslucent = maxAlpha < 195
    let minX = isTranslucent ? anyMinX : solMinX
    let minY = isTranslucent ? anyMinY : solMinY
    let maxX = isTranslucent ? anyMaxX : solMaxX
    let maxY = isTranslucent ? anyMaxY : solMaxY

    if (maxX < minX) {
      isTranslucent = true
      minX = anyMinX
      minY = anyMinY
      maxX = anyMaxX
      maxY = anyMaxY
    }

    return { imgData, minX, minY, maxX, maxY, isTranslucent }
  }

  function pushDirActor(key: string, x: number, y: number, dir: Dir): void {
    let slot = dirActorPool[dirActorCount]
    if (!slot) {
      slot = { key, x, y, dir }
      dirActorPool[dirActorCount] = slot
    } else {
      slot.key = key
      slot.x = x
      slot.y = y
      slot.dir = dir
    }
    dirActorCount++
  }

  function sync(input: StandeeSyncInput): void {
    const { items, emit, s, ui, cx, cy, k, dt, time, poses, wobble, getGroundElevation } = input
    const sideMix = Math.max(0, Math.min(1, input.sideMix ?? (s.view === 'iso' ? 1 : 0)))
    const degaussPulse = Math.max(0, Math.min(1, input.degaussPulse ?? 0))
    frameCounter++

    if (s.map.id !== lastMapId) {
      lastMapId = s.map.id
      flips.clear()
      wasHeroAir = false
      wasHeroRoll = false
      heroSquashT = 0
      for (const live of liveEntries.values()) disposeLiveEntry(live)
      liveEntries.clear()
      for (const p of particleSlots.values()) disposeParticleSlot(p)
      particleSlots.clear()
      lastLiveEmissive = -1
    }

    // Build zero-allocation lookup of actors with cardinal directions for paper-card Y-flip.
    dirActorCount = 0
    if (!ui.attract && s.hero.x > -10) {
      pushDirActor('hero', s.hero.x, s.hero.y, s.hero.dir)
    }
    for (let i = 0; i < s.map.npcs.length; i++) {
      const n = s.map.npcs[i]!
      pushDirActor(`npc:${i}`, n.x, n.y, n.dir)
    }
    for (let i = 0; i < s.map.enemies.length; i++) {
      const e = s.map.enemies[i]!
      if (e.dead) continue
      pushDirActor(`foe:${e.home.x},${e.home.y},${e.kind},${i}`, e.x, e.y, e.dir)
    }

    // Sort queued items back-to-front using pre-allocated pooled order structs (zero per-frame allocations).
    ordered.length = items.length
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!
      let o = orderPool[i]
      if (!o) {
        o = { item, idx: i, wz: (item.ay ?? item.y) + (item.foot ?? 0) }
        orderPool[i] = o
      } else {
        o.item = item
        o.idx = i
        o.wz = (item.ay ?? item.y) + (item.foot ?? 0)
      }
      ordered[i] = o
    }
    ordered.sort((a, b) => a.wz - b.wz || a.item.y - b.item.y || a.idx - b.idx)

    const ek = smoothstep01(k)
    const reduced = ui.reducedMotion
    const stepDt = ui.paused ? 0 : dt
    // Step hero cardstock squash-on-land / roll-launch impulse (zero-alloc, off under reducedMotion).
    const hAir = heroZ(s.hero) > 0.08
    const hRoll = !!s.hero.roll
    if (wasHeroAir && !hAir) {
      heroSquashT = SQUASH_S
      heroSquashAmp = 1
    } else if (!wasHeroRoll && hRoll) {
      heroSquashT = SQUASH_S
      heroSquashAmp = 0.72
    }
    wasHeroAir = hAir
    wasHeroRoll = hRoll
    if (heroSquashT > 0) heroSquashT = Math.max(0, heroSquashT - stepDt)
    const squashQ = !reduced && heroSquashT > 0 ? Math.sin((heroSquashT / SQUASH_S) * Math.PI) * heroSquashAmp : 0
    const heroSx = 1 + 0.09 * squashQ
    const heroSy = 1 - 0.11 * squashQ
    // Stop-motion cadence for live-screen arcade cabinets / terminals (staggered 6 Hz, <= 3 updates/frame).
    const liveRate = Math.min(Math.max(4, poses), 6)

    // Smoothly lift CRT standee phosphor intensity on Cassette Side B & degauss flips (zero shader recompiles).
    const targetLiveEmissive = 0.98 + sideMix * 0.44 + (reduced ? 0 : degaussPulse * 0.45)
    if (Math.abs(targetLiveEmissive - lastLiveEmissive) > 0.012) {
      lastLiveEmissive = targetLiveEmissive
      for (const live of liveEntries.values()) {
        if (!live.isTranslucent) {
          ;(live.material as THREE.MeshLambertMaterial).emissiveIntensity = targetLiveEmissive
        }
      }
    }

    let used = 0
    let shadowCount = 0
    let footTabCount = 0
    let liveUpdatesThisFrame = 0
    let prevWz = -Infinity
    let stackCount = 0

    // From up on the terrace, a hovering item on the square can cover a front
    // door. Stand the square's figures up as the player starts down the stairs.
    const squareScale = ui.front ? smoothstep01((1 - ui.front.k) * 4) : 1
    for (let oi = 0; oi < ordered.length; oi++) {
      const ord = ordered[oi]!
      const it = ord.item
      const wz = ord.wz
      const scale = it.hero ? 1 : squareScale
      if (!scale) continue
      const cap = it.big ? BIG_CAP : SMALL_CAP
      const capW: number = cap.w
      const capH: number = cap.h
      const capAx: number = cap.ax
      const capAy: number = cap.ay

      const baseTx = Math.round(capAx - (it.x * T - cx))
      const baseTy = Math.round(capAy - (wz * T - cy))

      // Match `kit.emit` rectangles in scratch-canvas coordinates before dry-run/rasterization.
      let rawEmitCount = 0
      const itemAy = it.ay ?? it.y
      for (let ei = 0; ei < emit.length; ei++) {
        const em = emit[ei]!
        if (em.ax === undefined || em.ay === undefined) continue
        if (Math.abs(em.ax - it.x) > 0.2 || Math.abs(em.ay - itemAy) > 0.65) continue
        const x0 = Math.round(em.x + baseTx)
        const y0 = Math.round(em.y + baseTy)
        const x1 = x0 + Math.round(em.w)
        const y1 = y0 + Math.round(em.h)
        let er = rawEmitsPool[rawEmitCount]
        if (!er) {
          er = { x0, y0, x1, y1 }
          rawEmitsPool[rawEmitCount] = er
        } else {
          er.x0 = x0
          er.y0 = y0
          er.x1 = x1
          er.y1 = y1
        }
        rawEmitCount++
      }

      // Static furniture/machines/wall-boards get gentler hand wobble than lively characters & creatures.
      const isStaticProp = !!(it.box || it.wall || it.tile || it.things?.length || it.props?.length)
      const wobbleBucket = isStaticProp ? 0 : 1
      const wobbleVal = isStaticProp ? 0.18 * wobble : 0.95 * wobble
      const hasLiveScreen = !!(it.screens?.length || (isStaticProp && rawEmitCount > 0))
      const cardKind = it.wall
        ? CARD_WALL
        : it.box && it.box.w >= 24
          ? CARD_FOLDED
          : CARD_NORMAL

      let resolvedMaterial: THREE.Material | null = null
      let resolvedDepthMaterial: THREE.MeshDepthMaterial | null = null
      let resolvedOutW = 0
      let resolvedOutH = 0
      let resolvedMinX = 0
      let resolvedMinY = 0
      let resolvedBoxW = 0
      let resolvedBoxH = 0
      let resolvedTranslucent = false
      let resolvedPad = BORDER_PAD

      if (hasLiveScreen) {
        // (`y` too: what lies on a table stands where the table does.)
        const liveKey = `${Math.round(it.x * 16)},${Math.round(wz * 16)},${Math.round(it.y * 100)},${cardKind},${wobbleBucket}`
        let live = liveEntries.get(liveKey)
        const staggerPhase = live ? live.staggerPhase : (Math.abs(hashString(liveKey)) % 10) / 10
        const itemBeat = reduced ? 0 : Math.floor(time * liveRate + staggerPhase)

        // Fast path: still on this cabinet's staggered beat OR per-frame refresh budget reached -> skip!
        if (live && (live.lastBeat === itemBeat || liveUpdatesThisFrame >= MAX_LIVE_UPDATES_PER_FRAME)) {
          live.lastUsedFrame = frameCounter
          resolvedMaterial = live.material
          resolvedDepthMaterial = live.depthMaterial
          resolvedOutW = live.outW
          resolvedOutH = live.outH
          resolvedMinX = live.minX
          resolvedMinY = live.minY
          resolvedBoxW = live.boxW
          resolvedBoxH = live.boxH
          resolvedTranslucent = live.isTranslucent
        } else {
          recorder.beginRecord(baseTx, baseTy, capW, capH)
          let threw = false
          try {
            it.draw()
          } catch {
            threw = true
          }
          if (threw) continue

          let ch1 = recorder.h1
          let ch2 = recorder.h2
          for (let ei = 0; ei < rawEmitCount; ei++) {
            const er = rawEmitsPool[ei]!
            const rx0 = er.x0 - recorder.originX
            const ry0 = er.y0 - recorder.originY
            const rx1 = er.x1 - recorder.originX
            const ry1 = er.y1 - recorder.originY
            const ep = (rx0 & 0xff) | ((ry0 & 0xff) << 8) | ((rx1 & 0xff) << 16) | ((ry1 & 0xff) << 24)
            ch1 = Math.imul(ch1 ^ ep, 0x01000193)
            ch2 = Math.imul(ch2 ^ (ep >>> 7), 0x01000193)
          }
          const cmdKey = `${capW}x${capH}:${wobbleBucket}:${cardKind}:${recorder.opCount}:${(ch1 >>> 0).toString(36)}:${(ch2 >>> 0).toString(36)}`

          if (live && !recorder.fallback && live.lastCmdKey === cmdKey) {
            live.lastBeat = itemBeat
            live.lastUsedFrame = frameCounter
          } else {
            const sb = recorder.scanBounds()
            const capRes = captureScratchPixels(it, baseTx, baseTy, capW, capH, sb.x0, sb.y0, sb.w, sb.h, false)
            if (!capRes) continue
            const { imgData, minX, minY, maxX, maxY, isTranslucent } = capRes
            const boxW = maxX - minX + 1
            const boxH = maxY - minY + 1

            let localEmitCount = 0
            for (let ei = 0; ei < rawEmitCount; ei++) {
              const er = rawEmitsPool[ei]!
              const x0 = er.x0 - minX + BORDER_PAD
              const y0 = er.y0 - minY + BORDER_PAD
              const x1 = er.x1 - minX + BORDER_PAD
              const y1 = er.y1 - minY + BORDER_PAD
              if (x1 > 0 && y1 > 0 && x0 < boxW + BORDER_PAD * 2 && y0 < boxH + BORDER_PAD * 2) {
                let lr = localEmitsPool[localEmitCount]
                if (!lr) {
                  lr = { x0, y0, x1, y1 }
                  localEmitsPool[localEmitCount] = lr
                } else {
                  lr.x0 = x0
                  lr.y0 = y0
                  lr.x1 = x1
                  lr.y1 = y1
                }
                localEmitCount++
              }
            }

            const wasExisting = !!live
            live = upsertLiveStandee(
              live,
              liveKey,
              staggerPhase,
              cmdKey,
              itemBeat,
              imgData,
              sb.w,
              sb.x0,
              sb.y0,
              minX,
              minY,
              maxX,
              maxY,
              isTranslucent,
              cardKind,
              wobbleVal,
              localEmitsPool,
              localEmitCount,
            )
            if (wasExisting) liveUpdatesThisFrame++
            if (!live.isTranslucent) {
              ;(live.material as THREE.MeshLambertMaterial).emissiveIntensity = targetLiveEmissive
            }
          }

          resolvedMaterial = live.material
          resolvedDepthMaterial = live.depthMaterial
          resolvedOutW = live.outW
          resolvedOutH = live.outH
          resolvedMinX = live.minX
          resolvedMinY = live.minY
          resolvedBoxW = live.boxW
          resolvedBoxH = live.boxH
          resolvedTranslucent = live.isTranslucent
        }
      } else {
        // 1. Dry-run origin-relative command-signature recording: ZERO rasterization & ZERO getImageData on cache hit!
        recorder.beginRecord(baseTx, baseTy, capW, capH)
        let threw = false
        try {
          it.draw()
        } catch {
          threw = true
        }
        if (threw) continue
        if (!recorder.fallback && recorder.opCount === 0) continue

        let ch1 = recorder.h1
        let ch2 = recorder.h2
        for (let ei = 0; ei < rawEmitCount; ei++) {
          const er = rawEmitsPool[ei]!
          const rx0 = er.x0 - recorder.originX
          const ry0 = er.y0 - recorder.originY
          const rx1 = er.x1 - recorder.originX
          const ry1 = er.y1 - recorder.originY
          const ep = (rx0 & 0xff) | ((ry0 & 0xff) << 8) | ((rx1 & 0xff) << 16) | ((ry1 & 0xff) << 24)
          ch1 = Math.imul(ch1 ^ ep, 0x01000193)
          ch2 = Math.imul(ch2 ^ (ep >>> 7), 0x01000193)
        }
        const cmdKey = !recorder.fallback
          ? `${capW}x${capH}:${wobbleBucket}:${cardKind}:${recorder.opCount}:${(ch1 >>> 0).toString(36)}:${(ch2 >>> 0).toString(36)}`
          : null

        // Fast zero-`getImageData` direct-draw path for compact `fillRect`-only ambient life particles (wisps, spores, glimmer dust).
        const isAmbientParticle =
          !isStaticProp &&
          !it.hero &&
          !recorder.hasImage &&
          !recorder.fallback &&
          !recorder.fullBounds &&
          rawEmitCount === 0 &&
          recorder.maxX > recorder.minX &&
          recorder.maxY > recorder.minY &&
          recorder.maxX - recorder.minX <= PARTICLE_CANVAS_SIZE - 4 &&
          recorder.maxY - recorder.minY <= PARTICLE_CANVAS_SIZE - 4

        if (isAmbientParticle && cmdKey) {
          const pKey = `${Math.round(it.x * 2)},${Math.round(wz * 2)}`
          const pSlot = upsertParticleSlot(
            pKey,
            cmdKey,
            it,
            baseTx,
            baseTy,
            recorder.minX,
            recorder.minY,
            recorder.maxX,
            recorder.maxY,
            time,
            reduced,
          )
          if (!pSlot) continue
          resolvedMaterial = pSlot.material
          resolvedDepthMaterial = null
          resolvedOutW = PARTICLE_CANVAS_SIZE
          resolvedOutH = PARTICLE_CANVAS_SIZE
          resolvedMinX = pSlot.minX
          resolvedMinY = pSlot.minY
          resolvedBoxW = PARTICLE_CANVAS_SIZE
          resolvedBoxH = PARTICLE_CANVAS_SIZE
          resolvedTranslucent = true
          resolvedPad = 0
        } else {
          const hitCmd = cmdKey ? cmdCache.get(cmdKey) : undefined
          if (hitCmd) {
            hitCmd.lastUsedFrame = frameCounter
            if (!hitCmd.standee) continue
            hitCmd.standee.lastUsedFrame = frameCounter
            resolvedMaterial = hitCmd.standee.material
            resolvedDepthMaterial = hitCmd.standee.depthMaterial
            resolvedOutW = hitCmd.standee.outW
            resolvedOutH = hitCmd.standee.outH
            resolvedMinX = recorder.originX + hitCmd.relMinX
            resolvedMinY = recorder.originY + hitCmd.relMinY
            resolvedBoxW = hitCmd.boxW
            resolvedBoxH = hitCmd.boxH
            resolvedTranslucent = hitCmd.isTranslucent
          } else {
            // 2. Cache miss: replay into scratchCtx clipped tightly to recorded dirty bounds!
            const sb = recorder.scanBounds()
            const capRes = captureScratchPixels(it, baseTx, baseTy, capW, capH, sb.x0, sb.y0, sb.w, sb.h, true)
            if (!capRes) {
              if (cmdKey && recorder.hasOrigin) {
                cmdCache.set(cmdKey, {
                  key: cmdKey,
                  standee: null,
                  relMinX: 0,
                  relMinY: 0,
                  boxW: 0,
                  boxH: 0,
                  isTranslucent: false,
                  lastUsedFrame: frameCounter,
                })
              }
              continue
            }

            const { imgData, minX, minY, maxX, maxY, isTranslucent } = capRes
            const boxW = maxX - minX + 1
            const boxH = maxY - minY + 1

            let localEmitCount = 0
            for (let ei = 0; ei < rawEmitCount; ei++) {
              const er = rawEmitsPool[ei]!
              const x0 = er.x0 - minX + BORDER_PAD
              const y0 = er.y0 - minY + BORDER_PAD
              const x1 = er.x1 - minX + BORDER_PAD
              const y1 = er.y1 - minY + BORDER_PAD
              if (x1 > 0 && y1 > 0 && x0 < boxW + BORDER_PAD * 2 && y0 < boxH + BORDER_PAD * 2) {
                let lr = localEmitsPool[localEmitCount]
                if (!lr) {
                  lr = { x0, y0, x1, y1 }
                  localEmitsPool[localEmitCount] = lr
                } else {
                  lr.x0 = x0
                  lr.y0 = y0
                  lr.x1 = x1
                  lr.y1 = y1
                }
                localEmitCount++
              }
            }

            // 3. Deduplicate GPU texture/material by exact pixel content hash inside its partitioned pool.
            let h1 = 0x811c9dc5
            let h2 = 0x9e3779b9
            h1 = Math.imul(h1 ^ boxW, 0x01000193)
            h1 = Math.imul(h1 ^ boxH, 0x01000193)
            h2 = Math.imul(h2 ^ ((isTranslucent ? 1 : 0) | (wobbleBucket << 1) | (cardKind << 2)), 0x01000193)

            for (let sy = minY; sy <= maxY; sy++) {
              const rowOff = (sy - sb.y0) * sb.w
              for (let sx = minX; sx <= maxX; sx++) {
                const i = (rowOff + (sx - sb.x0)) * 4
                const a = imgData[i + 3]!
                const r = imgData[i]!
                const g = imgData[i + 1]!
                const b = imgData[i + 2]!
                const kept = a >= 24 && (isTranslucent || a >= 170 || (a >= 64 && r + g + b >= 120))
                const packed = kept
                  ? ((r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16) | (((isTranslucent ? a : 255) & 0xff) << 24))
                  : 0
                h1 = Math.imul(h1 ^ packed, 0x01000193)
                h2 = Math.imul(h2 ^ (packed >>> 11) ^ (sx - minX + (sy - minY) * 17), 0x01000193)
              }
            }
            for (let ei = 0; ei < localEmitCount; ei++) {
              const er = localEmitsPool[ei]!
              const ep = (er.x0 & 0xff) | ((er.y0 & 0xff) << 8) | ((er.x1 & 0xff) << 16) | ((er.y1 & 0xff) << 24)
              h1 = Math.imul(h1 ^ ep, 0x01000193)
              h2 = Math.imul(h2 ^ (ep >>> 7), 0x01000193)
            }

            const pixKey = `${boxW}x${boxH}:${wobbleBucket}:${cardKind}:${isTranslucent ? 1 : 0}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`
            const targetPool = isTranslucent ? translucentCache : opaqueCache
            let entry = targetPool.get(pixKey)
            if (!entry) {
              entry = buildStandeeEntry(
                pixKey,
                imgData,
                sb.w,
                sb.x0,
                sb.y0,
                minX,
                minY,
                maxX,
                maxY,
                isTranslucent,
                cardKind,
                wobbleVal,
                localEmitsPool,
                localEmitCount,
                !isStaticProp && !it.hero && boxH >= PEEP_H,
              )
              targetPool.set(pixKey, entry)
            }
            entry.lastUsedFrame = frameCounter

            // Only store origin-relative `cmdCache` entry when capture wasn't clipped by the scratch edge.
            const unclipped = minX > 0 && minY > 0 && maxX < capW - 1 && maxY < capH - 1
            if (cmdKey && recorder.hasOrigin && unclipped) {
              cmdCache.set(cmdKey, {
                key: cmdKey,
                standee: entry,
                relMinX: minX - recorder.originX,
                relMinY: minY - recorder.originY,
                boxW,
                boxH,
                isTranslucent,
                lastUsedFrame: frameCounter,
              })
            }

            resolvedMaterial = entry.material
            resolvedDepthMaterial = entry.depthMaterial
            resolvedOutW = entry.outW
            resolvedOutH = entry.outH
            resolvedMinX = minX
            resolvedMinY = minY
            resolvedBoxW = boxW
            resolvedBoxH = boxH
            resolvedTranslucent = isTranslucent
          }
        }
      }

      if (!resolvedMaterial) continue

      // 4. Compute exact 3D placement anchored on ground elevation (+ automatic air/jump lift!).
      const groundY = getGroundElevation(it.x, wz)
      const trimX0 = resolvedMinX - resolvedPad
      const trimY0 = resolvedMinY - resolvedPad
      const trimW = resolvedOutW
      const trimH = resolvedOutH

      const leftTiles = (trimX0 - capAx) / T
      const rightTiles = (trimX0 + trimW - capAx) / T
      // Only two of the three padding rows are paper. Put the visible edge on
      // the ground for actors (also the hand height in blow.ts), leaving props in their slots.
      const footBiasPx = resolvedTranslucent ? 0 : it.actor ? 2 : resolvedPad
      const botTiles = (capAy - (trimY0 + trimH) + footBiasPx) / T
      const topTiles = (capAy - trimY0 + footBiasPx) / T

      const widthTiles = trimW / T
      const heightTiles = trimH / T
      const localCenterX = (leftTiles + rightTiles) * 0.5
      const localCenterY = (botTiles + topTiles) * 0.5

      // Prevent z-fighting when multiple standees share the exact same Z row.
      if (Math.abs(wz - prevWz) < 0.015) {
        stackCount++
      } else {
        stackCount = 0
        prevWz = wz
      }
      const wallBias = it.wall ? 0.1 : it.tile ? 0.07 : 0
      const zWorld = wz + wallBias + stackCount * 0.004
      const yBase = groundY + (it.z ?? 0) + (it.tile ? 0.04 : 0.01)

      // 5. Snappy 0.12 s 180° paper-card Y-flip when hero/NPC/enemy reverses horizontal direction.
      let flipYaw = 0
      if (it.hero) {
        flipYaw = stepFlip('hero', s.hero.dir, stepDt, reduced)
      } else if (!isStaticProp && !resolvedTranslucent) {
        for (let ai = 0; ai < dirActorCount; ai++) {
          const da = dirActorPool[ai]!
          if (da.key === 'hero') continue
          if (Math.abs(da.x - it.x) < 0.14 && Math.abs(da.y - it.y) < 0.14) {
            flipYaw = stepFlip(da.key, da.dir, stepDt, reduced)
            break
          }
        }
      }

      // Brief damped horizontal card shiver when flipping Cassette Side A <-> Side B.
      const degaussShift =
        degaussPulse > 0.01 && !reduced
          ? Math.sin(degaussPulse * Math.PI * 6 + it.x * 1.7 + wz * 0.9) * 0.055 * degaussPulse
          : 0

      // 6. Assign pooled slot geometry/materials & pop-up storybook tilt (`k = 0` flat -> `k = 1` upright -12°).
      const slot = ensureSlot(used++)
      slot.pivot.visible = true
      slot.pivot.position.set(it.x + degaussShift, yBase, zWorld)

      // Nearer along the line of sight, and as much smaller: the same place and size in the picture.
      let near = 0
      if (it.front && input.eye) {
        near = it.front / Math.max(1, slot.pivot.position.distanceTo(input.eye))
        slot.pivot.position.lerp(input.eye, near)
      }
      slot.pivot.scale.setScalar((1 - near) * scale)

      const tiltRad = lerp(-Math.PI * 0.495, it.wall ? (-3 * Math.PI) / 180 : -CARD_LEAN, ek)
      slot.pivot.rotation.set(tiltRad, flipYaw, 0)

      slot.mesh.material = resolvedMaterial
      slot.mesh.customDepthMaterial = resolvedDepthMaterial ?? undefined
      slot.mesh.castShadow = !resolvedTranslucent && !it.wall && !it.tile && !near && ek > 0.12
      slot.mesh.receiveShadow = !resolvedTranslucent
      const sx = it.hero ? heroSx : 1
      const sy = it.hero ? heroSy : 1
      slot.mesh.scale.set(widthTiles * sx, heightTiles * sy, 1)
      slot.mesh.position.set(localCenterX, localCenterY * sy, 0)

      // 7. Batch ground-level contact shadow + slotted cardboard easel foot-tab into shared InstancedMeshes.
      if (!resolvedTranslucent && !it.wall && !it.tile && ek > 0.15) {
        ensureShadowCapacity(shadowCount + 1)
        // Measure lift from the sprite itself, independent of the transparent margin.
        const airLift = Math.max(0, (capAy - resolvedMinY - resolvedBoxH) / T + (it.z ?? 0))
        const airShrink = Math.max(0.35, 1 - airLift * 0.35)
        const footW = Math.max(0.45, Math.min(3.6, (resolvedBoxW / T) * (it.actor ? 1.18 : 0.88))) * airShrink
        const footD = Math.max(0.28, Math.min(1.1, footW * 0.42)) * airShrink
        instPos.set(it.x + localCenterX + degaussShift, groundY + 0.01, it.actor ? zWorld : zWorld - 0.02)
        instScale.set(footW * scale, 1, footD * scale)
        instMatrix.compose(instPos, instQuat, instScale)
        shadowInstanced.setMatrixAt(shadowCount++, instMatrix)

        if (!it.actor && ek > 0.25 && airLift < 0.14 && resolvedBoxW >= 8 && !it.afloat) {
          ensureFootTabCapacity(footTabCount + 1)
          const tabW = Math.max(0.46, Math.min(3.2, (resolvedBoxW / T) * 0.78))
          const tabD = Math.max(0.24, Math.min(0.56, tabW * 0.3))
          instPos.set(it.x + localCenterX + degaussShift, groundY + 0.016, zWorld - 0.01)
          instScale.set(tabW * scale, 1, tabD * scale)
          instMatrix.compose(instPos, instQuat, instScale)
          footTabInstanced.setMatrixAt(footTabCount++, instMatrix)
        }
      }
    }

    // Hide any unused pooled standee slots from previous frames.
    for (let i = used; i < slots.length; i++) {
      slots[i]!.pivot.visible = false
    }
    activeSlots = used

    // Commit batched contact shadows & slotted cardboard foot-tabs (2 draw calls total).
    shadowInstanced.count = shadowCount
    shadowInstanced.visible = shadowCount > 0
    if (shadowCount > 0) {
      shadowInstanced.instanceMatrix.needsUpdate = true
    }

    footTabInstanced.count = footTabCount
    footTabInstanced.visible = footTabCount > 0
    if (footTabCount > 0) {
      footTabInstanced.instanceMatrix.needsUpdate = true
    }

    // Prune stale flip / live / particle entries & evict LRU GPU textures if caches grew past cap.
    if (frameCounter % 120 === 0) {
      for (const [fk, fv] of flips) {
        if (frameCounter - fv.lastSeenFrame > 180) flips.delete(fk)
      }
      for (const [lk, lv] of liveEntries) {
        if (frameCounter - lv.lastUsedFrame > 360) {
          disposeLiveEntry(lv)
          liveEntries.delete(lk)
        }
      }
      for (const [pk, pv] of particleSlots) {
        if (frameCounter - pv.lastUsedFrame > 240) {
          disposeParticleSlot(pv)
          particleSlots.delete(pk)
        }
      }
    }
    evictIfNeeded(frameCounter)
  }

  function dispose(): void {
    for (const entry of opaqueCache.values()) disposeEntry(entry)
    opaqueCache.clear()
    for (const entry of translucentCache.values()) disposeEntry(entry)
    translucentCache.clear()
    cmdCache.clear()
    for (const live of liveEntries.values()) disposeLiveEntry(live)
    liveEntries.clear()
    for (const p of particleSlots.values()) disposeParticleSlot(p)
    particleSlots.clear()
    flips.clear()
    zeroCanvas(scratchCanvas)
    zeroCanvas(shadowTex.image)
    zeroCanvas(footTabTex.image)
    unitPlane.dispose()
    shadowGeo.dispose()
    shadowTex.dispose()
    shadowMat.dispose()
    shadowInstanced.dispose()
    footTabTex.dispose()
    footTabMat.dispose()
    footTabInstanced.dispose()
    actorGroup.remove(root)
    slots.length = 0
    activeSlots = 0
  }

  return {
    scratchContext: recorder as unknown as CanvasRenderingContext2D,
    sync,
    activeCount: () => activeSlots,
    cacheSize: () => opaqueCache.size + translucentCache.size + liveEntries.size + particleSlots.size,
    dispose,
  }
}
