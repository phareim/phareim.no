/**
 * 8-bit Die-Cut Paper-Doll Standees ("Papirdukker") for the Paper Theatre engine.
 *
 * Captures every standing entity from `kit.queue(...)` (Hero with custom look/blade,
 * NPCs, all 15 Arcade cabinets with live screens, VIP machines, terminals, stalls,
 * DJ booths, wildlife, props, pickups, enemies, and bosses) at authentic 8-bit
 * `classic` pixel resolution (`TILE = 16 px`), trims to content bounds, adds a
 * crisp cream scissor-cut craft-paper border + cardboard bottom thickness lip,
 * builds emissive cutout masks from `kit.emit` and bright neon/fire pixels, and
 * mounts them as upright 3D shadow-casting paper standees with:
 *   - Zero-readback 2D Command-Signature Recorder (`ScratchRecorder`): dry-runs
 *     `it.draw()` and hashes the camera-invariant command stream before touching
 *     `scratchCtx` or calling `getImageData` (99%+ cache hit rate, zero GPU->CPU
 *     readbacks on warm frames; cache misses read back only the tight dirty bbox)
 *   - Persistent in-place `LiveStandeeEntry` buffers for live-screen props (all 15
 *     animated arcade cabinets, terminals, stalls, newsstand) updated at stop-motion
 *     cadence with zero texture/material/canvas churn and zero shader recompiles
 *   - Single `THREE.InstancedMesh` for all ground contact shadows (1 draw call total)
 *   - Pre-allocated sort/actor/emit pools for near-zero per-frame GC churn
 *   - Exact ground elevation anchoring + automatic air/jump lift
 *   - Smooth `k` (0 -> 1) pop-up storybook tilt from flat top-down to -12° upright
 *   - Snappy 0.12 s 180° paper-card Y-flip on horizontal facing reversal
 */
import * as THREE from 'three'
import type { Dir, GameState } from '../../types'
import { TILE } from '../../types'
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

/** Pixel padding around trimmed sprite content for cream scissor border + card lip. */
const BORDER_PAD = 2

/** Maximum cached immutable standee GPU textures kept in memory before LRU eviction. */
const MAX_CACHE_ENTRIES = 320
/** Maximum cached command-signature -> standee placements kept before LRU eviction. */
const MAX_CMD_ENTRIES = 640
/** Initial capacity of the shared instanced contact-shadow mesh. */
const INIT_SHADOW_CAPACITY = 192

/** Paper-card horizontal turn duration (seconds). */
const FLIP_DURATION = 0.12

/** Cream scissor-cut paper border & bottom card-thickness lip (RGBA bytes). */
const CORE_R = 246
const CORE_G = 239
const CORE_B = 226
const LIP_R = 216
const LIP_G = 203
const LIP_B = 180
const EDGE_SHADOW_R = 196
const EDGE_SHADOW_G = 182
const EDGE_SHADOW_B = 158

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Build a soft oval craft-paper contact shadow texture once for all standee feet. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 32
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(18, 12, 36, 0.44)')
  grad.addColorStop(0.58, 'rgba(18, 12, 36, 0.24)')
  grad.addColorStop(1, 'rgba(18, 12, 36, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, s, s)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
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
 *   underlying canvas: hashes the camera-invariant transformed command stream into a
 *   64-bit signature `(h1, h2)` and tracks the tight axis-aligned pixel bounding box.
 * - In **replay mode** (`recording = false`), forwards directly to the real `scratchCtx`.
 */
class ScratchRecorder {
  readonly real: CanvasRenderingContext2D
  readonly canvas: HTMLCanvasElement
  recording = false
  fallback = false
  fullBounds = false
  opCount = 0
  h1 = 0
  h2 = 0
  minX = 0
  minY = 0
  maxX = 0
  maxY = 0
  private capW = 0
  private capH = 0

  private readonly sourceIds = new WeakMap<object, number>()
  private nextSourceId = 1
  private readonly stack: RecorderState[] = Array.from({ length: 16 }, makeRecorderState)
  private sp = 0
  private cur: RecorderState = makeRecorderState()

  constructor(real: CanvasRenderingContext2D) {
    this.real = real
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
      this.expandBounds(Math.min(p0x, p1x, p2x, p3x), Math.min(p0y, p1y, p2y, p3y), Math.max(p0x, p1x, p2x, p3x), Math.max(p0y, p1y, p2y, p3y))
    }
  }

  beginRecord(baseTx: number, baseTy: number, capW: number, capH: number): void {
    this.recording = true
    this.fallback = false
    this.fullBounds = false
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

  beginReplay(): void {
    this.recording = false
  }

  // ---- Properties ----------------------------------------------------------

  get fillStyle(): string | CanvasGradient | CanvasPattern {
    return this.recording ? this.cur.fillStyle : this.real.fillStyle
  }
  set fillStyle(v: string | CanvasGradient | CanvasPattern) {
    if (!this.recording) {
      this.real.fillStyle = v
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
    return this.recording ? this.cur.strokeStyle : this.real.strokeStyle
  }
  set strokeStyle(v: string | CanvasGradient | CanvasPattern) {
    if (!this.recording) {
      this.real.strokeStyle = v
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
    return this.recording ? this.cur.alpha : this.real.globalAlpha
  }
  set globalAlpha(v: number) {
    if (!this.recording) {
      this.real.globalAlpha = v
      return
    }
    if (v >= 0 && v <= 1) this.cur.alpha = v
  }

  get globalCompositeOperation(): GlobalCompositeOperation {
    return this.recording ? this.cur.comp : this.real.globalCompositeOperation
  }
  set globalCompositeOperation(v: GlobalCompositeOperation) {
    if (!this.recording) {
      this.real.globalCompositeOperation = v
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
    return this.recording ? this.cur.lineWidth : this.real.lineWidth
  }
  set lineWidth(v: number) {
    if (!this.recording) {
      this.real.lineWidth = v
      return
    }
    this.cur.lineWidth = v
  }

  get lineCap(): CanvasLineCap {
    return this.recording ? this.cur.lineCap : this.real.lineCap
  }
  set lineCap(v: CanvasLineCap) {
    if (!this.recording) {
      this.real.lineCap = v
      return
    }
    this.cur.lineCap = v
  }

  get lineJoin(): CanvasLineJoin {
    return this.recording ? this.cur.lineJoin : this.real.lineJoin
  }
  set lineJoin(v: CanvasLineJoin) {
    if (!this.recording) {
      this.real.lineJoin = v
      return
    }
    this.cur.lineJoin = v
  }

  get imageSmoothingEnabled(): boolean {
    return this.real.imageSmoothingEnabled
  }
  set imageSmoothingEnabled(v: boolean) {
    if (!this.recording) this.real.imageSmoothingEnabled = v
  }

  get imageSmoothingQuality(): ImageSmoothingQuality {
    return this.real.imageSmoothingQuality
  }
  set imageSmoothingQuality(v: ImageSmoothingQuality) {
    if (!this.recording) this.real.imageSmoothingQuality = v
  }

  get font(): string {
    return this.real.font
  }
  set font(v: string) {
    if (!this.recording) this.real.font = v
    else this.fallback = true
  }

  get textAlign(): CanvasTextAlign {
    return this.real.textAlign
  }
  set textAlign(v: CanvasTextAlign) {
    if (!this.recording) this.real.textAlign = v
  }

  get textBaseline(): CanvasTextBaseline {
    return this.real.textBaseline
  }
  set textBaseline(v: CanvasTextBaseline) {
    if (!this.recording) this.real.textBaseline = v
  }

  get shadowBlur(): number {
    return this.real.shadowBlur
  }
  set shadowBlur(v: number) {
    if (!this.recording) this.real.shadowBlur = v
    else if (v > 0) {
      this.fallback = true
      this.fullBounds = true
    }
  }

  get shadowColor(): string {
    return this.real.shadowColor
  }
  set shadowColor(v: string) {
    if (!this.recording) this.real.shadowColor = v
  }

  // ---- State & Transforms --------------------------------------------------

  save(): void {
    if (!this.recording) {
      this.real.save()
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
      this.real.restore()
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
      this.real.translate(x, y)
      return
    }
    const s = this.cur
    s.e += s.a * x + s.c * y
    s.f += s.b * x + s.d * y
  }

  scale(x: number, y: number): void {
    if (!this.recording) {
      this.real.scale(x, y)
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
      this.real.rotate(angle)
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
      this.real.transform(a, b, c, d, e, f)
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
      if (typeof a === 'number') this.real.setTransform(a, b!, c!, d!, e!, f!)
      else this.real.setTransform(a)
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
      this.real.resetTransform()
      return
    }
    this.fallback = true
    this.fullBounds = true
  }

  getTransform(): DOMMatrix {
    if (!this.recording) return this.real.getTransform()
    const s = this.cur
    return new DOMMatrix([s.a, s.b, s.c, s.d, s.e, s.f])
  }

  // ---- Drawing Commands ----------------------------------------------------

  private mixTransformAndArgs(x: number, y: number, w: number, h: number): void {
    const s = this.cur
    if (s.axisAligned) {
      this.mixQ(s.e + x * s.a)
      this.mixQ(s.f + y * s.d)
      this.mixQ(w * s.a)
      this.mixQ(h * s.d)
    } else {
      this.mixQ(s.a * 16)
      this.mixQ(s.b * 16)
      this.mixQ(s.c * 16)
      this.mixQ(s.d * 16)
      this.mixQ(s.e)
      this.mixQ(s.f)
      this.mixQ(x)
      this.mixQ(y)
      this.mixQ(w)
      this.mixQ(h)
    }
  }

  drawImage(img: CanvasImageSource, a1: number, a2: number, a3?: number, a4?: number, a5?: number, a6?: number, a7?: number, a8?: number): void {
    if (!this.recording) {
      if (a5 !== undefined) this.real.drawImage(img, a1, a2, a3!, a4!, a5, a6!, a7!, a8!)
      else if (a3 !== undefined) this.real.drawImage(img, a1, a2, a3, a4!)
      else this.real.drawImage(img, a1, a2)
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_DRAW_IMG)
    this.mix(this.idOf(img))
    this.mix((Math.round(s.alpha * 255) & 0xff) | (s.compId << 8))
    if (a5 !== undefined) {
      // 9-arg: sx, sy, sw, sh, dx, dy, dw, dh
      this.mixQ(a1)
      this.mixQ(a2)
      this.mixQ(a3!)
      this.mixQ(a4!)
      this.mixTransformAndArgs(a5, a6!, a7!, a8!)
      this.expandRect(a5, a6!, a7!, a8!)
    } else if (a3 !== undefined) {
      // 5-arg: dx, dy, dw, dh
      this.mixTransformAndArgs(a1, a2, a3, a4!)
      this.expandRect(a1, a2, a3, a4!)
    } else {
      // 3-arg: dx, dy
      const iw = (img as HTMLCanvasElement).width || (img as HTMLImageElement).naturalWidth || 0
      const ih = (img as HTMLCanvasElement).height || (img as HTMLImageElement).naturalHeight || 0
      this.mixTransformAndArgs(a1, a2, iw, ih)
      this.expandRect(a1, a2, iw, ih)
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.real.fillRect(x, y, w, h)
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_FILL_RECT)
    this.mix(s.fillHash)
    this.mix((Math.round(s.alpha * 255) & 0xff) | (s.compId << 8))
    this.mixTransformAndArgs(x, y, w, h)
    this.expandRect(x, y, w, h)
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.real.strokeRect(x, y, w, h)
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_STROKE_RECT)
    this.mix(s.strokeHash)
    this.mixQ(s.lineWidth)
    this.mix((Math.round(s.alpha * 255) & 0xff) | (s.compId << 8))
    this.mixTransformAndArgs(x, y, w, h)
    const pad = s.lineWidth + 1
    this.expandRect(x - pad, y - pad, w + pad * 2, h + pad * 2)
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.real.clearRect(x, y, w, h)
      return
    }
    this.opCount++
    this.mix(OP_CLEAR_RECT)
    this.mixTransformAndArgs(x, y, w, h)
  }

  // ---- Paths & Shapes ------------------------------------------------------

  beginPath(): void {
    if (!this.recording) {
      this.real.beginPath()
      return
    }
    this.mix(OP_BEGIN_PATH)
  }

  closePath(): void {
    if (!this.recording) {
      this.real.closePath()
      return
    }
    this.mix(OP_CLOSE_PATH)
  }

  moveTo(x: number, y: number): void {
    if (!this.recording) {
      this.real.moveTo(x, y)
      return
    }
    const s = this.cur
    this.mix(OP_MOVE_TO)
    this.mixQ(s.a * x + s.c * y + s.e)
    this.mixQ(s.b * x + s.d * y + s.f)
    this.fullBounds = true
  }

  lineTo(x: number, y: number): void {
    if (!this.recording) {
      this.real.lineTo(x, y)
      return
    }
    const s = this.cur
    this.mix(OP_LINE_TO)
    this.mixQ(s.a * x + s.c * y + s.e)
    this.mixQ(s.b * x + s.d * y + s.f)
    this.fullBounds = true
  }

  rect(x: number, y: number, w: number, h: number): void {
    if (!this.recording) {
      this.real.rect(x, y, w, h)
      return
    }
    this.mix(OP_RECT)
    this.mixTransformAndArgs(x, y, w, h)
    this.expandRect(x, y, w, h)
  }

  arc(x: number, y: number, r: number, start: number, end: number, ccw?: boolean): void {
    if (!this.recording) {
      this.real.arc(x, y, r, start, end, ccw)
      return
    }
    const s = this.cur
    this.mix(OP_ARC)
    this.mixQ(s.a * x + s.c * y + s.e)
    this.mixQ(s.b * x + s.d * y + s.f)
    this.mixQ(r * Math.max(Math.abs(s.a), Math.abs(s.d)))
    this.mixQ(start * 16)
    this.mixQ(end * 16)
    this.mix(ccw ? 1 : 0)
    this.expandRect(x - r - 1, y - r - 1, (r + 1) * 2, (r + 1) * 2)
  }

  ellipse(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number, ccw?: boolean): void {
    if (!this.recording) {
      this.real.ellipse(x, y, rx, ry, rot, start, end, ccw)
      return
    }
    const s = this.cur
    this.mix(OP_ELLIPSE)
    this.mixQ(s.a * x + s.c * y + s.e)
    this.mixQ(s.b * x + s.d * y + s.f)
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
      this.real.quadraticCurveTo(cpx, cpy, x, y)
      return
    }
    const s = this.cur
    this.mix(OP_QUAD)
    this.mixQ(s.a * cpx + s.c * cpy + s.e)
    this.mixQ(s.b * cpx + s.d * cpy + s.f)
    this.mixQ(s.a * x + s.c * y + s.e)
    this.mixQ(s.b * x + s.d * y + s.f)
    this.fullBounds = true
  }

  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void {
    if (!this.recording) {
      this.real.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y)
      return
    }
    const s = this.cur
    this.mix(OP_BEZIER)
    this.mixQ(s.a * cp1x + s.c * cp1y + s.e)
    this.mixQ(s.b * cp1x + s.d * cp1y + s.f)
    this.mixQ(s.a * cp2x + s.c * cp2y + s.e)
    this.mixQ(s.b * cp2x + s.d * cp2y + s.f)
    this.mixQ(s.a * x + s.c * y + s.e)
    this.mixQ(s.b * x + s.d * y + s.f)
    this.fullBounds = true
  }

  fill(ruleOrPath?: CanvasFillRule | Path2D, rule?: CanvasFillRule): void {
    if (!this.recording) {
      if (ruleOrPath instanceof Path2D) this.real.fill(ruleOrPath, rule)
      else if (ruleOrPath) this.real.fill(ruleOrPath)
      else this.real.fill()
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_FILL)
    this.mix(s.fillHash)
    this.mix((Math.round(s.alpha * 255) & 0xff) | (s.compId << 8))
    if (ruleOrPath instanceof Path2D) {
      this.fallback = true
      this.fullBounds = true
    }
  }

  stroke(path?: Path2D): void {
    if (!this.recording) {
      if (path) this.real.stroke(path)
      else this.real.stroke()
      return
    }
    this.opCount++
    const s = this.cur
    this.mix(OP_STROKE)
    this.mix(s.strokeHash)
    this.mixQ(s.lineWidth)
    this.mix((Math.round(s.alpha * 255) & 0xff) | (s.compId << 8))
    this.fullBounds = true
    if (path) this.fallback = true
  }

  clip(ruleOrPath?: CanvasFillRule | Path2D, rule?: CanvasFillRule): void {
    if (!this.recording) {
      if (ruleOrPath instanceof Path2D) this.real.clip(ruleOrPath, rule)
      else if (ruleOrPath) this.real.clip(ruleOrPath)
      else this.real.clip()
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
    return this.real.createLinearGradient(x0, y0, x1, y1)
  }

  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradient {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.real.createRadialGradient(x0, y0, r0, x1, y1, r1)
  }

  createPattern(image: CanvasImageSource, repetition: string | null): CanvasPattern | null {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.real.createPattern(image, repetition)
  }

  fillText(text: string, x: number, y: number, maxWidth?: number): void {
    if (!this.recording) {
      this.real.fillText(text, x, y, maxWidth)
      return
    }
    this.opCount++
    this.fallback = true
    this.fullBounds = true
  }

  strokeText(text: string, x: number, y: number, maxWidth?: number): void {
    if (!this.recording) {
      this.real.strokeText(text, x, y, maxWidth)
      return
    }
    this.opCount++
    this.fallback = true
    this.fullBounds = true
  }

  measureText(text: string): TextMetrics {
    return this.real.measureText(text)
  }

  setLineDash(segments: number[]): void {
    if (!this.recording) this.real.setLineDash(segments)
    else this.fallback = true
  }

  getLineDash(): number[] {
    return this.real.getLineDash()
  }

  getImageData(sx: number, sy: number, sw: number, sh: number): ImageData {
    if (this.recording) {
      this.fallback = true
      this.fullBounds = true
    }
    return this.real.getImageData(sx, sy, sw, sh)
  }

  putImageData(imageData: ImageData, dx: number, dy: number): void {
    if (!this.recording) {
      this.real.putImageData(imageData, dx, dy)
      return
    }
    this.opCount++
    this.fallback = true
    this.fullBounds = true
  }

  createImageData(sw: number, sh: number): ImageData {
    return this.real.createImageData(sw, sh)
  }

  /** Clamped tight integer scan rect `[x0, y0, x1, y1)` for a cache-miss `getImageData` readback. */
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

/** Command-signature lookup entry mapping a dry-run command hash to a shared `CachedStandee` + scratch placement. */
interface CmdCacheEntry {
  key: string
  /** Null when the draw call produced 0 visible pixels. */
  standee: CachedStandee | null
  minX: number
  minY: number
  boxW: number
  boxH: number
  isTranslucent: boolean
  lastUsedFrame: number
}

/**
 * Persistent mutable standee entry for live-animating props (all 15 arcade cabinets,
 * terminals, newsstand, stalls). Reuses ONE canvas + texture + material pair in-place
 * and updates pixels at stop-motion cadence, eliminating texture/material/heap churn.
 */
interface LiveStandeeEntry {
  key: string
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
  getGroundElevation: (tileX: number, tileY: number) => number
  isExtrudedBuildingCell?: (col: number, row: number) => boolean
}

export interface PaperStandees {
  /** Scratch 2D canvas context facade to pass into `kit.queue(...)`. */
  readonly scratchContext: CanvasRenderingContext2D
  /** Throwaway 2D context for `kit.queue`'s `flat` argument so flat floor strokes never dirty standee captures. */
  readonly flatContext: CanvasRenderingContext2D
  /** Capture, cache, place, tilt, and animate all queued 8-bit entities as 3D die-cut paper standees. */
  sync(input: StandeeSyncInput): void
  /** Number of active visible standees on the last frame (for diagnostics/tests). */
  activeCount(): number
  /** Current number of cached GPU standee textures. */
  cacheSize(): number
  /** Release all GPU geometries, materials, and cached standee textures. */
  dispose(): void
}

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
  const shadowTex = createContactShadowTexture()
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })

  // Single InstancedMesh for ALL standee ground contact shadows (1 draw call instead of 40-90!).
  let shadowCapacity = INIT_SHADOW_CAPACITY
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

  const shadowMatrix = new THREE.Matrix4()
  const shadowPos = new THREE.Vector3()
  const shadowScale = new THREE.Vector3()
  const shadowQuat = new THREE.Quaternion()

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

  // Scratch canvas + zero-readback 2D Command-Signature Recorder facade.
  const scratchCanvas = makeCanvas(BIG_CAP.w, BIG_CAP.h)
  const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true })!
  scratchCtx.imageSmoothingEnabled = false
  const recorder = new ScratchRecorder(scratchCtx)

  const flatCanvas = makeCanvas(16, 16)
  const flatCtx = flatCanvas.getContext('2d')!
  flatCtx.imageSmoothingEnabled = false

  // Reusable pixel classification buffers for building die-cut borders without per-miss allocations.
  let solidMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)
  let borderMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)

  // Two-tier LRU caches + persistent live-screen standee map.
  const cache = new Map<string, CachedStandee>()
  const cmdCache = new Map<string, CmdCacheEntry>()
  const liveEntries = new Map<string, LiveStandeeEntry>()

  const slots: StandeeSlot[] = []
  let activeSlots = 0
  let frameCounter = 0

  // Horizontal flip tracker for snappy 180° paper-card turns when actors reverse left <-> right.
  const flips = new Map<string, FlipState>()
  let lastMapId = ''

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

  function disposeEntry(entry: CachedStandee): void {
    entry.map.dispose()
    if (entry.emissiveMap) entry.emissiveMap.dispose()
    entry.material.dispose()
    if (entry.depthMaterial) entry.depthMaterial.dispose()
  }

  function disposeLiveEntry(entry: LiveStandeeEntry): void {
    entry.map.dispose()
    entry.emissiveMap.dispose()
    entry.material.dispose()
    if (entry.depthMaterial) entry.depthMaterial.dispose()
  }

  function evictIfNeeded(currentFrame: number): void {
    if (cache.size > MAX_CACHE_ENTRIES) {
      const target = Math.floor(MAX_CACHE_ENTRIES * 0.8)
      const candidates: CachedStandee[] = []
      for (const entry of cache.values()) {
        if (entry.lastUsedFrame < currentFrame) candidates.push(entry)
      }
      candidates.sort((a, b) => a.lastUsedFrame - b.lastUsedFrame)
      const evicted = new Set<CachedStandee>()
      for (const entry of candidates) {
        if (cache.size <= target) break
        cache.delete(entry.key)
        evicted.add(entry)
        disposeEntry(entry)
      }
      if (evicted.size > 0) {
        for (const [ck, cv] of cmdCache) {
          if (cv.standee && evicted.has(cv.standee)) cmdCache.delete(ck)
        }
      }
    }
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
   * Paint trimmed 8-bit pixels + cream scissor-cut border + cardboard lip + emissive mask
   * into caller-supplied RGBA buffers (`dst`, optional `emDst`). Returns `true` if any
   * emissive pixel was written.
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
    }
    solidMask.fill(0, 0, total)
    borderMask.fill(0, 0, total)
    dst.fill(0)
    if (emDst) emDst.fill(0)

    let hasEmissive = false
    let curEmDst = emDst

    // 1. Copy crisp 8-bit sprite pixels into the padded output buffer.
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
          // Strip dark baked 2D floor oval shadow (`rgba(8,4,20,0.45)`).
          continue
        }
        const ox = sx - minX + BORDER_PAD
        const idx = oy * outW + ox
        const di = idx * 4
        dst[di] = r
        dst[di + 1] = g
        dst[di + 2] = b
        dst[di + 3] = isTranslucent ? a : 255
        solidMask[idx] = 1

        let inEmit = false
        for (let ei = 0; ei < emitCount; ei++) {
          const er = emits[ei]!
          if (ox >= er.x0 && ox < er.x1 && oy >= er.y0 && oy < er.y1) {
            inEmit = true
            break
          }
        }

        if (inEmit) {
          if (!curEmDst && ensureEmissive) curEmDst = ensureEmissive()
          if (curEmDst) {
            curEmDst[di] = r
            curEmDst[di + 1] = g
            curEmDst[di + 2] = b
            curEmDst[di + 3] = 255
            hasEmissive = true
          }
        } else if (!isTranslucent) {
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

    // 2. Dilate a crisp 1 px cream scissor-cut craft-paper border + 1 px bottom cardboard thickness lip.
    if (!isTranslucent) {
      for (let oy = 1; oy < outH - 1; oy++) {
        for (let ox = 1; ox < outW - 1; ox++) {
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

      for (let oy = 2; oy < outH; oy++) {
        for (let ox = 1; ox < outW - 1; ox++) {
          const idx = oy * outW + ox
          if (solidMask[idx] || borderMask[idx]) continue
          if (borderMask[idx - outW] && solidMask[idx - outW * 2]) {
            const di = idx * 4
            dst[di] = EDGE_SHADOW_R
            dst[di + 1] = EDGE_SHADOW_G
            dst[di + 2] = EDGE_SHADOW_B
            dst[di + 3] = 255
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
    wobbleVal: number,
    emits: readonly LocalEmitRect[],
    emitCount: number,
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
      material = new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    } else {
      material = createPaperStandeeMaterial({
        map,
        emissiveMap,
        emissive: emissiveMap ? 0xffffff : 0x000000,
        emissiveIntensity: emissiveMap ? 0.95 : 0,
        emissiveBoost: 1.25,
        alphaTest: 0.5,
        fibreScale: 1.6,
        fibreStrength: 0.85,
        cutEdge: 0.45,
        wobble: wobbleVal,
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
      material = new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    } else {
      material = createPaperStandeeMaterial({
        map,
        emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: 0.95,
        emissiveBoost: 1.25,
        alphaTest: 0.5,
        fibreScale: 1.6,
        fibreStrength: 0.85,
        cutEdge: 0.45,
        wobble: wobbleVal,
        side: THREE.DoubleSide,
      })
      depthMaterial = createPaperDepthMaterial(map, 0.5, wobbleVal)
    }

    const created: LiveStandeeEntry = {
      key: liveKey,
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
  ): {
    imgData: Uint8ClampedArray
    minX: number
    minY: number
    maxX: number
    maxY: number
    isTranslucent: boolean
  } | null {
    if (scanW <= 0 || scanH <= 0) return null

    recorder.beginReplay()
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
    frameCounter++

    if (s.map.id !== lastMapId) {
      lastMapId = s.map.id
      flips.clear()
      for (const live of liveEntries.values()) disposeLiveEntry(live)
      liveEntries.clear()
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
    // Stop-motion cadence for live-screen arcade cabinets / terminals (6 Hz looks crisp & stops 60fps churn).
    const liveRate = Math.min(Math.max(4, poses), 6)
    const liveBeat = reduced ? 0 : Math.floor(time * liveRate)

    let used = 0
    let shadowCount = 0
    let prevWz = -Infinity
    let stackCount = 0

    for (let oi = 0; oi < ordered.length; oi++) {
      const ord = ordered[oi]!
      const it = ord.item
      const wz = ord.wz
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

      let resolvedMaterial: THREE.Material | null = null
      let resolvedDepthMaterial: THREE.MeshDepthMaterial | null = null
      let resolvedOutW = 0
      let resolvedOutH = 0
      let resolvedMinX = 0
      let resolvedMinY = 0
      let resolvedBoxW = 0
      let resolvedBoxH = 0
      let resolvedTranslucent = false

      if (hasLiveScreen) {
        const liveKey = `${Math.round(it.x * 16)},${Math.round(wz * 16)},${it.wall ? 1 : 0},${wobbleBucket}`
        let live = liveEntries.get(liveKey)

        // Fast path: still on the same stop-motion beat — skip dry-run, rasterization & readback completely!
        if (live && live.lastBeat === liveBeat) {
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
          // Dry-run record on the new stop-motion beat to check if pixels actually changed.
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
            const ep = (er.x0 & 0xff) | ((er.y0 & 0xff) << 8) | ((er.x1 & 0xff) << 16) | ((er.y1 & 0xff) << 24)
            ch1 = Math.imul(ch1 ^ ep, 0x01000193)
            ch2 = Math.imul(ch2 ^ (ep >>> 7), 0x01000193)
          }
          const cmdKey = `${capW}x${capH}:${wobbleBucket}:${recorder.opCount}:${(ch1 >>> 0).toString(36)}:${(ch2 >>> 0).toString(36)}`

          if (live && !recorder.fallback && live.lastCmdKey === cmdKey) {
            live.lastBeat = liveBeat
            live.lastUsedFrame = frameCounter
          } else {
            const sb = recorder.scanBounds()
            const capRes = captureScratchPixels(it, baseTx, baseTy, capW, capH, sb.x0, sb.y0, sb.w, sb.h)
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

            live = upsertLiveStandee(
              live,
              liveKey,
              cmdKey,
              liveBeat,
              imgData,
              sb.w,
              sb.x0,
              sb.y0,
              minX,
              minY,
              maxX,
              maxY,
              isTranslucent,
              wobbleVal,
              localEmitsPool,
              localEmitCount,
            )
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
        // 1. Dry-run command-signature recording: ZERO rasterization, ZERO getImageData on cache hit!
        recorder.beginRecord(baseTx, baseTy, capW, capH)
        let threw = false
        try {
          it.draw()
        } catch {
          threw = true
        }
        if (threw) continue
        if (!recorder.fallback && recorder.opCount === 0) continue

        let cmdKey: string | null = null
        let hitCmd: CmdCacheEntry | undefined
        if (!recorder.fallback) {
          let ch1 = recorder.h1
          let ch2 = recorder.h2
          for (let ei = 0; ei < rawEmitCount; ei++) {
            const er = rawEmitsPool[ei]!
            const ep = (er.x0 & 0xff) | ((er.y0 & 0xff) << 8) | ((er.x1 & 0xff) << 16) | ((er.y1 & 0xff) << 24)
            ch1 = Math.imul(ch1 ^ ep, 0x01000193)
            ch2 = Math.imul(ch2 ^ (ep >>> 7), 0x01000193)
          }
          cmdKey = `${capW}x${capH}:${wobbleBucket}:${recorder.opCount}:${(ch1 >>> 0).toString(36)}:${(ch2 >>> 0).toString(36)}`
          hitCmd = cmdCache.get(cmdKey)
        }

        if (hitCmd) {
          hitCmd.lastUsedFrame = frameCounter
          if (!hitCmd.standee) continue
          hitCmd.standee.lastUsedFrame = frameCounter
          resolvedMaterial = hitCmd.standee.material
          resolvedDepthMaterial = hitCmd.standee.depthMaterial
          resolvedOutW = hitCmd.standee.outW
          resolvedOutH = hitCmd.standee.outH
          resolvedMinX = hitCmd.minX
          resolvedMinY = hitCmd.minY
          resolvedBoxW = hitCmd.boxW
          resolvedBoxH = hitCmd.boxH
          resolvedTranslucent = hitCmd.isTranslucent
        } else {
          // 2. Cache miss: replay into scratchCtx clipped tightly to recorded dirty bounds!
          const sb = recorder.scanBounds()
          const capRes = captureScratchPixels(it, baseTx, baseTy, capW, capH, sb.x0, sb.y0, sb.w, sb.h)
          if (!capRes) {
            if (cmdKey) {
              cmdCache.set(cmdKey, {
                key: cmdKey,
                standee: null,
                minX: 0,
                minY: 0,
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

          // 3. Deduplicate GPU texture/material by exact pixel content hash.
          let h1 = 0x811c9dc5
          let h2 = 0x9e3779b9
          h1 = Math.imul(h1 ^ boxW, 0x01000193)
          h1 = Math.imul(h1 ^ boxH, 0x01000193)
          h2 = Math.imul(h2 ^ ((isTranslucent ? 1 : 0) | (wobbleBucket << 1)), 0x01000193)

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

          const pixKey = `${boxW}x${boxH}:${wobbleBucket}:${isTranslucent ? 1 : 0}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`
          let entry = cache.get(pixKey)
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
              wobbleVal,
              localEmitsPool,
              localEmitCount,
            )
            cache.set(pixKey, entry)
          }
          entry.lastUsedFrame = frameCounter

          if (cmdKey) {
            cmdCache.set(cmdKey, {
              key: cmdKey,
              standee: entry,
              minX,
              minY,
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

      if (!resolvedMaterial) continue

      // 4. Compute exact 3D placement anchored on ground elevation (+ automatic air/jump lift!).
      const groundY = getGroundElevation(it.x, wz)
      const trimX0 = resolvedMinX - BORDER_PAD
      const trimY0 = resolvedMinY - BORDER_PAD
      const trimW = resolvedOutW
      const trimH = resolvedOutH

      const leftTiles = (trimX0 - capAx) / T
      const rightTiles = (trimX0 + trimW - capAx) / T
      // Shift up by 2 px so the 1 px cream border + 1 px cardboard bottom lip rest right ON groundY.
      const footBiasPx = resolvedTranslucent ? 0 : 2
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
      const yBase = groundY + (it.z ?? 0) + (it.tile ? 0.04 : 0.008)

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

      // 6. Assign pooled slot geometry/materials & pop-up storybook tilt (`k = 0` flat -> `k = 1` upright -12°).
      const slot = ensureSlot(used++)
      slot.pivot.visible = true
      slot.pivot.position.set(it.x, yBase, zWorld)

      const targetLeanDeg = it.wall ? -3 : -12
      const tiltRad = lerp(-Math.PI * 0.495, (targetLeanDeg * Math.PI) / 180, ek)
      slot.pivot.rotation.set(tiltRad, flipYaw, 0)

      slot.mesh.material = resolvedMaterial
      slot.mesh.customDepthMaterial = resolvedDepthMaterial ?? undefined
      slot.mesh.castShadow = !resolvedTranslucent && !it.wall && !it.tile && ek > 0.12
      slot.mesh.receiveShadow = !resolvedTranslucent
      slot.mesh.scale.set(widthTiles, heightTiles, 1)
      slot.mesh.position.set(localCenterX, localCenterY, 0)

      // 7. Batch ground-level soft paper-tab contact shadow into the single InstancedMesh.
      if (!resolvedTranslucent && !it.wall && !it.tile && ek > 0.15) {
        ensureShadowCapacity(shadowCount + 1)
        const airLift = Math.max(0, botTiles + (it.z ?? 0))
        const airShrink = Math.max(0.35, 1 - airLift * 0.35)
        const footW = Math.max(0.45, Math.min(3.6, (resolvedBoxW / T) * 0.85)) * airShrink
        const footD = Math.max(0.28, Math.min(1.1, footW * 0.42)) * airShrink
        shadowPos.set(it.x + localCenterX, groundY + 0.012, zWorld - 0.02)
        shadowScale.set(footW, 1, footD)
        shadowMatrix.compose(shadowPos, shadowQuat, shadowScale)
        shadowInstanced.setMatrixAt(shadowCount++, shadowMatrix)
      }
    }

    // Hide any unused pooled standee slots from previous frames.
    for (let i = used; i < slots.length; i++) {
      slots[i]!.pivot.visible = false
    }
    activeSlots = used

    // Commit batched contact shadows in 1 instanced draw call.
    shadowInstanced.count = shadowCount
    shadowInstanced.visible = shadowCount > 0
    if (shadowCount > 0) {
      shadowInstanced.instanceMatrix.needsUpdate = true
    }

    // Prune stale flip / live entries & evict LRU GPU textures if cache grew past cap.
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
    }
    evictIfNeeded(frameCounter)
  }

  function dispose(): void {
    for (const entry of cache.values()) {
      disposeEntry(entry)
    }
    cache.clear()
    cmdCache.clear()
    for (const live of liveEntries.values()) {
      disposeLiveEntry(live)
    }
    liveEntries.clear()
    flips.clear()
    unitPlane.dispose()
    shadowGeo.dispose()
    shadowTex.dispose()
    shadowMat.dispose()
    shadowInstanced.dispose()
    actorGroup.remove(root)
    slots.length = 0
    activeSlots = 0
  }

  return {
    scratchContext: recorder as unknown as CanvasRenderingContext2D,
    flatContext: flatCtx,
    sync,
    activeCount: () => activeSlots,
    cacheSize: () => cache.size + liveEntries.size,
    dispose,
  }
}
