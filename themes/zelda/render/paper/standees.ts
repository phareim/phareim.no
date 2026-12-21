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
 *   - LRU GPU CanvasTexture caching by pixel content hash (zero per-frame leaks)
 *   - Exact ground elevation anchoring + automatic air/jump lift
 *   - Smooth `k` (0 -> 1) pop-up storybook tilt from flat top-down to -12° upright
 *   - Snappy 0.12 s 180° paper-card Y-flip on horizontal facing reversal
 *   - Soft ground-level paper-tab contact shadow beneath every standing actor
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

/** Maximum cached standee textures kept in GPU memory before LRU eviction. */
const MAX_CACHE_ENTRIES = 320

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

interface StandeeSlot {
  pivot: THREE.Group
  mesh: THREE.Mesh
  shadow: THREE.Mesh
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
  /** Scratch 2D canvas context to pass into `kit.queue(...)`. */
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

  // Scratch canvases: `scratchCanvas` is passed into `kit.queue` (big enough for both normal and big items).
  const scratchCanvas = makeCanvas(BIG_CAP.w, BIG_CAP.h)
  const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true })!
  scratchCtx.imageSmoothingEnabled = false

  const flatCanvas = makeCanvas(16, 16)
  const flatCtx = flatCanvas.getContext('2d')!
  flatCtx.imageSmoothingEnabled = false

  // Reusable pixel classification buffer for building die-cut borders without per-miss allocations.
  let solidMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)
  let borderMask = new Uint8Array(BIG_CAP.w * BIG_CAP.h)

  // LRU texture/material cache keyed by 64-bit pixel+emit signature.
  const cache = new Map<string, CachedStandee>()
  const slots: StandeeSlot[] = []
  let activeSlots = 0
  let frameCounter = 0

  // Horizontal flip tracker for snappy 180° paper-card turns when actors reverse left <-> right.
  const flips = new Map<string, FlipState>()
  let lastMapId = ''

  // Reusable emit bucket buffer.
  const matchedEmits: LocalEmitRect[] = []

  // Reusable actor-direction lookup list rebuilt cheaply each frame from `s`.
  const dirActors: Array<{ key: string; x: number; y: number; dir: Dir }> = []

  function ensureSlot(index: number): StandeeSlot {
    let slot = slots[index]
    if (slot) return slot
    const pivot = new THREE.Group()
    pivot.name = `paper-standee-${index}`

    const mesh = new THREE.Mesh(unitPlane)
    mesh.castShadow = true
    mesh.receiveShadow = true
    pivot.add(mesh)

    const shadow = new THREE.Mesh(shadowGeo, shadowMat)
    shadow.renderOrder = 1
    shadow.castShadow = false
    shadow.receiveShadow = false

    root.add(pivot, shadow)
    slot = { pivot, mesh, shadow }
    slots[index] = slot
    return slot
  }

  function disposeEntry(entry: CachedStandee): void {
    entry.map.dispose()
    if (entry.emissiveMap) entry.emissiveMap.dispose()
    entry.material.dispose()
    if (entry.depthMaterial) entry.depthMaterial.dispose()
  }

  function evictIfNeeded(currentFrame: number): void {
    if (cache.size <= MAX_CACHE_ENTRIES) return
    const target = Math.floor(MAX_CACHE_ENTRIES * 0.8)
    // Collect entries not used on the current frame, oldest first.
    const candidates: CachedStandee[] = []
    for (const entry of cache.values()) {
      if (entry.lastUsedFrame < currentFrame) candidates.push(entry)
    }
    candidates.sort((a, b) => a.lastUsedFrame - b.lastUsedFrame)
    for (const entry of candidates) {
      if (cache.size <= target) break
      cache.delete(entry.key)
      disposeEntry(entry)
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
    // Smooth ease-out from ±PI (looks like previous facing!) through edge-on ±PI/2 to 0 (new facing!).
    const eased = st.progress * st.progress * (3 - 2 * st.progress)
    return st.sign * eased * Math.PI
  }

  /**
   * Build a die-cut 8-bit craft-paper texture + optional emissive mask from the
   * trimmed scratch buffer region `[minX..maxX, minY..maxY]`.
   */
  function buildStandeeEntry(
    key: string,
    src: Uint8ClampedArray,
    srcW: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    isTranslucent: boolean,
    wobbleVal: number,
    emits: readonly LocalEmitRect[],
  ): CachedStandee {
    const boxW = maxX - minX + 1
    const boxH = maxY - minY + 1
    const outW = boxW + BORDER_PAD * 2
    const outH = boxH + BORDER_PAD * 2
    const total = outW * outH
    if (solidMask.length < total) {
      solidMask = new Uint8Array(total)
      borderMask = new Uint8Array(total)
    }
    solidMask.fill(0, 0, total)
    borderMask.fill(0, 0, total)

    const outCanvas = makeCanvas(outW, outH)
    const outCtx = outCanvas.getContext('2d')!
    const outImg = outCtx.createImageData(outW, outH)
    const dst = outImg.data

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

    // 1. Copy kept crisp 8-bit sprite pixels into the padded output buffer.
    for (let sy = minY; sy <= maxY; sy++) {
      const oy = sy - minY + BORDER_PAD
      for (let sx = minX; sx <= maxX; sx++) {
        const si = (sy * srcW + sx) * 4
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

        // Check whether this pixel falls inside an explicit `kit.emit` rectangle (arcade screens, marquees, signs).
        let inEmit = false
        for (let ei = 0; ei < emits.length; ei++) {
          const er = emits[ei]!
          if (ox >= er.x0 && ox < er.x1 && oy >= er.y0 && oy < er.y1) {
            inEmit = true
            break
          }
        }

        if (inEmit) {
          const ed = ensureEmissive()
          ed[di] = r
          ed[di + 1] = g
          ed[di + 2] = b
          ed[di + 3] = 255
        } else if (!isTranslucent) {
          // Subtle emissive lift for vivid neon / fire pixels (flames, glowing blades, crystals, neon eyes).
          const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b)
          const minC = r < g ? (r < b ? r : b) : (g < b ? g : b)
          const vividNeon = maxC >= 228 && (maxC - minC) * 100 >= maxC * 52
          const fireGlow = r >= 235 && g >= 115 && b <= 95
          if (vividNeon || fireGlow) {
            const ed = ensureEmissive()
            ed[di] = Math.round(r * 0.55)
            ed[di + 1] = Math.round(g * 0.55)
            ed[di + 2] = Math.round(b * 0.55)
            ed[di + 3] = 255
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
          // Check 8-connected neighbours for solid sprite pixel.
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
            // Warm cardboard-lip shade right beneath the bottom edge; crisp cream paper core everywhere else.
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

      // Subtle 1 px lower cardboard bevel right under bottom cream edge pixels so every standee reads as thick cut card.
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

  function sync(input: StandeeSyncInput): void {
    const { items, emit, s, ui, cx, cy, k, dt, wobble, getGroundElevation } = input
    frameCounter++

    if (s.map.id !== lastMapId) {
      lastMapId = s.map.id
      flips.clear()
    }

    // Build cheap per-frame lookup of actors with cardinal directions for paper-card Y-flip.
    dirActors.length = 0
    if (!ui.attract && s.hero.x > -10) {
      dirActors.push({ key: 'hero', x: s.hero.x, y: s.hero.y, dir: s.hero.dir })
    }
    for (let i = 0; i < s.map.npcs.length; i++) {
      const n = s.map.npcs[i]!
      dirActors.push({ key: `npc:${i}`, x: n.x, y: n.y, dir: n.dir })
    }
    for (let i = 0; i < s.map.enemies.length; i++) {
      const e = s.map.enemies[i]!
      if (e.dead) continue
      dirActors.push({ key: `foe:${e.home.x},${e.home.y},${e.kind},${i}`, x: e.x, y: e.y, dir: e.dir })
    }

    // Sort queued items back-to-front by world anchor Z so closely overlapping standees get a stable tiny Z bias.
    const ordered = items
      .map((item, idx) => ({ item, idx, wz: (item.ay ?? item.y) + (item.foot ?? 0) }))
      .sort((a, b) => a.wz - b.wz || a.item.y - b.item.y || a.idx - b.idx)

    const ek = smoothstep01(k)
    const reduced = ui.reducedMotion
    const stepDt = ui.paused ? 0 : dt

    let used = 0
    let prevWz = -Infinity
    let stackCount = 0

    for (let oi = 0; oi < ordered.length; oi++) {
      const { item: it, wz } = ordered[oi]!
      const cap = it.big ? BIG_CAP : SMALL_CAP
      const capW: number = cap.w
      const capH: number = cap.h
      const capAx: number = cap.ax
      const capAy: number = cap.ay

      // 1. Capture authentic 8-bit classic drawing into scratch buffer anchored at (capAx, capAy).
      scratchCtx.setTransform(1, 0, 0, 1, 0, 0)
      scratchCtx.globalAlpha = 1
      scratchCtx.globalCompositeOperation = 'source-over'
      scratchCtx.clearRect(0, 0, capW, capH)

      const baseTx = Math.round(capAx - (it.x * T - cx))
      const baseTy = Math.round(capAy - (wz * T - cy))
      scratchCtx.save()
      scratchCtx.beginPath()
      scratchCtx.rect(0, 0, capW, capH)
      scratchCtx.clip()
      scratchCtx.setTransform(1, 0, 0, 1, baseTx, baseTy)
      try {
        it.draw()
      } catch {
        scratchCtx.restore()
        continue
      }
      scratchCtx.restore()

      // 2. Scan captured pixels in a single pass to find bounds & distinguish opaque sprites vs translucent ghosts.
      const imgData = scratchCtx.getImageData(0, 0, capW, capH).data
      let maxAlpha = 0
      let anyMinX = capW
      let anyMinY = capH
      let anyMaxX = -1
      let anyMaxY = -1
      let solMinX = capW
      let solMinY = capH
      let solMaxX = -1
      let solMaxY = -1

      for (let py = 0; py < capH; py++) {
        const rowOff = py * capW
        for (let px = 0; px < capW; px++) {
          const i = (rowOff + px) * 4
          const a = imgData[i + 3]!
          if (a < 24) continue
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

      if (maxAlpha < 24 || anyMaxX < anyMinX) continue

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

      const boxW = maxX - minX + 1
      const boxH = maxY - minY + 1

      // 3. Match any `kit.emit` rectangles belonging to this item (arcade screens, marquees, newsstand, terminals, stalls).
      matchedEmits.length = 0
      const itemAy = it.ay ?? it.y
      for (let ei = 0; ei < emit.length; ei++) {
        const em = emit[ei]!
        if (em.ax === undefined || em.ay === undefined) continue
        if (Math.abs(em.ax - it.x) > 0.2 || Math.abs(em.ay - itemAy) > 0.65) continue
        const x0 = Math.round(em.x + baseTx - minX + BORDER_PAD)
        const y0 = Math.round(em.y + baseTy - minY + BORDER_PAD)
        const x1 = x0 + Math.round(em.w)
        const y1 = y0 + Math.round(em.h)
        if (x1 > 0 && y1 > 0 && x0 < boxW + BORDER_PAD * 2 && y0 < boxH + BORDER_PAD * 2) {
          matchedEmits.push({ x0, y0, x1, y1 })
        }
      }

      // Static furniture/machines/wall-boards get gentler hand wobble than lively characters & creatures.
      const isStaticProp = !!(it.box || it.wall || it.tile || it.things?.length || it.props?.length)
      const wobbleBucket = isStaticProp ? 0 : 1
      const wobbleVal = isStaticProp ? 0.18 * wobble : 0.95 * wobble

      // 4. Compute fast 64-bit FNV-1a content hash over kept pixels + emit rects for GPU cache lookup.
      let h1 = 0x811c9dc5
      let h2 = 0x9e3779b9
      h1 = Math.imul(h1 ^ boxW, 0x01000193)
      h1 = Math.imul(h1 ^ boxH, 0x01000193)
      h2 = Math.imul(h2 ^ ((isTranslucent ? 1 : 0) | (wobbleBucket << 1)), 0x01000193)

      for (let sy = minY; sy <= maxY; sy++) {
        const rowOff = sy * capW
        for (let sx = minX; sx <= maxX; sx++) {
          const i = (rowOff + sx) * 4
          const a = imgData[i + 3]!
          const r = imgData[i]!
          const g = imgData[i + 1]!
          const b = imgData[i + 2]!
          const kept = a >= 24 && (isTranslucent || a >= 170 || (a >= 64 && r + g + b >= 120))
          const packed = kept
            ? ((r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16) | (((isTranslucent ? a : 255) & 0xff) << 24))
            : 0
          h1 = Math.imul(h1 ^ packed, 0x01000193)
          h2 = Math.imul(h2 ^ (packed >>> 11) ^ (sx + sy * 17), 0x01000193)
        }
      }
      for (let ei = 0; ei < matchedEmits.length; ei++) {
        const er = matchedEmits[ei]!
        const ep = (er.x0 & 0xff) | ((er.y0 & 0xff) << 8) | ((er.x1 & 0xff) << 16) | ((er.y1 & 0xff) << 24)
        h1 = Math.imul(h1 ^ ep, 0x01000193)
        h2 = Math.imul(h2 ^ (ep >>> 7), 0x01000193)
      }

      const key = `${boxW}x${boxH}:${wobbleBucket}:${isTranslucent ? 1 : 0}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`
      let entry = cache.get(key)
      if (!entry) {
        entry = buildStandeeEntry(key, imgData, capW, minX, minY, maxX, maxY, isTranslucent, wobbleVal, matchedEmits)
        cache.set(key, entry)
      }
      entry.lastUsedFrame = frameCounter

      // 5. Compute exact 3D placement anchored on ground elevation (+ automatic air/jump lift!).
      const groundY = getGroundElevation(it.x, wz)
      const trimX0 = minX - BORDER_PAD
      const trimY0 = minY - BORDER_PAD
      const trimW = entry.outW
      const trimH = entry.outH

      const leftTiles = (trimX0 - capAx) / T
      const rightTiles = (trimX0 + trimW - capAx) / T
      // Shift up by 2 px so the 1 px cream border + 1 px cardboard bottom lip rest right ON groundY.
      const footBiasPx = isTranslucent ? 0 : 2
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

      // 6. Snappy 0.12 s 180° paper-card Y-flip when hero/NPC/enemy reverses horizontal direction.
      let flipYaw = 0
      if (it.hero) {
        flipYaw = stepFlip('hero', s.hero.dir, stepDt, reduced)
      } else if (!isStaticProp && !isTranslucent) {
        for (let ai = 0; ai < dirActors.length; ai++) {
          const da = dirActors[ai]!
          if (da.key === 'hero') continue
          if (Math.abs(da.x - it.x) < 0.14 && Math.abs(da.y - it.y) < 0.14) {
            flipYaw = stepFlip(da.key, da.dir, stepDt, reduced)
            break
          }
        }
      }

      // 7. Assign pooled slot geometry/materials & pop-up storybook tilt (`k = 0` flat -> `k = 1` upright -12°).
      const slot = ensureSlot(used++)
      slot.pivot.visible = true
      slot.pivot.position.set(it.x, yBase, zWorld)

      const targetLeanDeg = it.wall ? -3 : -12
      const tiltRad = lerp(-Math.PI * 0.495, (targetLeanDeg * Math.PI) / 180, ek)
      slot.pivot.rotation.set(tiltRad, flipYaw, 0)

      slot.mesh.material = entry.material
      slot.mesh.customDepthMaterial = entry.depthMaterial ?? undefined
      slot.mesh.castShadow = !isTranslucent && !it.wall && !it.tile && ek > 0.12
      slot.mesh.receiveShadow = !isTranslucent
      slot.mesh.scale.set(widthTiles, heightTiles, 1)
      slot.mesh.position.set(localCenterX, localCenterY, 0)

      // 8. Ground-level soft paper-tab contact shadow beneath the standee's feet (shrinks when airborne).
      const showShadow = !isTranslucent && !it.wall && !it.tile && ek > 0.15
      slot.shadow.visible = showShadow
      if (showShadow) {
        const airLift = Math.max(0, botTiles + (it.z ?? 0))
        const airShrink = Math.max(0.35, 1 - airLift * 0.35)
        const footW = Math.max(0.45, Math.min(3.6, (boxW / T) * 0.85)) * airShrink
        const footD = Math.max(0.28, Math.min(1.1, footW * 0.42)) * airShrink
        slot.shadow.position.set(it.x + localCenterX, groundY + 0.012, zWorld - 0.02)
        slot.shadow.scale.set(footW, 1, footD)
      }
    }

    // Hide any unused pooled slots from previous frames.
    for (let i = used; i < slots.length; i++) {
      const slot = slots[i]!
      slot.pivot.visible = false
      slot.shadow.visible = false
    }
    activeSlots = used

    // Prune stale flip entries & evict LRU GPU textures if cache grew past cap.
    if (frameCounter % 120 === 0) {
      for (const [fk, fv] of flips) {
        if (frameCounter - fv.lastSeenFrame > 180) flips.delete(fk)
      }
    }
    evictIfNeeded(frameCounter)
  }

  function dispose(): void {
    for (const entry of cache.values()) {
      disposeEntry(entry)
    }
    cache.clear()
    flips.clear()
    unitPlane.dispose()
    shadowGeo.dispose()
    shadowTex.dispose()
    shadowMat.dispose()
    actorGroup.remove(root)
    slots.length = 0
    activeSlots = 0
  }

  return {
    scratchContext: scratchCtx,
    flatContext: flatCtx,
    sync,
    activeCount: () => activeSlots,
    cacheSize: () => cache.size,
    dispose,
  }
}
