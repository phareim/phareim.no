/**
 * Eventyrland-inspired Paper Theatre × Neon-CRT × Analog Cassette horizon sky & stage wings.
 *
 * Outdoors (`overworld`):
 *   - Two-sheet craft-paper sky backdrop pinned with serrated masking-tape tabs & brass brads,
 *     with warm punched star holes, fold creases, and a faint CRT raster phosphor horizon glow.
 *   - Layered cut-paper distant mountain/hill flats with scissor-cut cream top edges & brass pin joints.
 *   - Cut-paper sun disc + 12 triangular rays pinned with a brass brad onto a visible wooden dowel stick
 *     (day/dusk/dawn), switching to a cream crescent moon hanging from twisted twine at night.
 *   - Two rows of cut-paper clouds suspended on visible twisted twine threads, swaying on the 12 fps beat.
 *   - Magnetic analog cassette-ribbon aurora ribbons draped across the dusk/night/Side-B upper sky!
 *
 * Indoors & dungeons (`interior` / `dungeon`):
 *   - Cozy folded-cardboard theatre box surround with masking-tape corner seams framing the room.
 */
import * as THREE from 'three'
import type { MapKind } from '../../types'
import { nightOf, type DayLook } from '../daylight'
import { MOOD, realmLook } from '../looks'
import { PAPER_PALETTE } from './paperShader'

export interface PaperSkyState {
  mapKind: MapKind
  mapLook?: string
  mapCols: number
  mapRows: number
  focusX: number
  focusZ: number
  dayLook: DayLook | null
  time: number
  reducedMotion: boolean
  /** 0 = classic top-down, 1 = full Paper Theatre diorama. */
  k: number
  /** Stop-motion poses per second (default 12). */
  poses?: number
  /** Cassette polarity: 0 = Side A (warm craft paper), 1 = Side B (CRT phosphor). */
  sideMix?: number
  /** Alias for `sideMix`. */
  sideBMix?: number
}

export interface PaperSky {
  readonly group: THREE.Group
  update(state: PaperSkyState): void
  dispose(): void
}

const SKY_W = 512
const SKY_H = 256

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return s - Math.floor(s)
}

/** Quantize a `#rrggbb` colour key (`>> 2` per channel = 64 levels) so slow daylight drift never thrashes GPU uploads. */
function quantizeColorKey(hex: string): string {
  if (hex.length === 7 && hex.charCodeAt(0) === 35) {
    const n = parseInt(hex.slice(1), 16)
    if (Number.isFinite(n)) {
      const r = (n >>> 18) & 0x3f
      const g = (n >>> 10) & 0x3f
      const b = (n >>> 2) & 0x3f
      return `${r},${g},${b}`
    }
  }
  return hex
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** Paint a translucent serrated masking-tape strip at (cx, cy) rotated by `angle`. */
function drawMaskingTapeTab(g: CanvasRenderingContext2D, cx: number, cy: number, len: number, w: number, angle: number): void {
  g.save()
  g.translate(cx, cy)
  g.rotate(angle)
  const hw = len * 0.5
  const hh = w * 0.5
  // Subtle drop shadow under tape
  g.fillStyle = 'rgba(20, 12, 32, 0.22)'
  g.fillRect(-hw + 1, -hh + 1.5, len, w)
  // Translucent warm beige masking tape with serrated torn ends
  g.fillStyle = 'rgba(234, 215, 172, 0.72)'
  g.beginPath()
  g.moveTo(-hw, -hh)
  g.lineTo(hw, -hh)
  const teeth = 4
  for (let i = 1; i <= teeth; i++) {
    const ty = -hh + (i / teeth) * w
    const tx = hw + (i % 2 === 0 ? 1.5 : -2.2)
    g.lineTo(tx, ty)
  }
  g.lineTo(-hw, hh)
  for (let i = teeth - 1; i >= 0; i--) {
    const ty = -hh + (i / teeth) * w
    const tx = -hw + (i % 2 === 0 ? -1.5 : 2.2)
    g.lineTo(tx, ty)
  }
  g.closePath()
  g.fill()
  // Pale crepe ridge highlight
  g.strokeStyle = 'rgba(255, 250, 236, 0.35)'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(-hw + 3, -hh + 2)
  g.lineTo(hw - 3, -hh + 2)
  g.stroke()
  g.restore()
}

/** Paint a tiny brass paper-fastener brad head + drop shadow. */
function drawBrassBrad(g: CanvasRenderingContext2D, x: number, y: number, r = 3.2): void {
  g.save()
  g.fillStyle = 'rgba(18, 10, 28, 0.4)'
  g.beginPath()
  g.arc(x + 1, y + 1.3, r, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#c89232'
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#f8df90'
  g.beginPath()
  g.arc(x - r * 0.28, y - r * 0.28, r * 0.45, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

/** Paint the craft-paper two-sheet sky backdrop + masking-tape tabs + CRT raster horizon glow + stars. */
function paintBackdropCanvas(
  canvas: HTMLCanvasElement,
  topHex: string,
  horizonHex: string,
  starsAlpha: number,
  nightMix: number,
  sideBMix: number,
): void {
  const g = canvas.getContext('2d')!
  const w = canvas.width
  const h = canvas.height
  g.clearRect(0, 0, w, h)

  // Lower pale horizon sheet
  g.fillStyle = horizonHex
  g.fillRect(0, 0, w, h)

  // Faint CRT phosphor raster scanline glow along the lower horizon sheet (brighter on Side B)
  const rasterAlpha = 0.07 + sideBMix * 0.14
  g.save()
  for (let y = Math.floor(h * 0.44); y < h; y += 3) {
    g.fillStyle = (y / 3) % 2 === 0
      ? `rgba(63, 240, 255, ${(rasterAlpha * 0.7).toFixed(3)})`
      : `rgba(255, 79, 184, ${(rasterAlpha * 0.55).toFixed(3)})`
    g.fillRect(0, y, w, 1)
  }
  g.restore()

  // Scissor-snipped lower edge of the upper great sheet (Eventyrland `papir/sky.ts`: snips along a slow wave)
  const snips = 28
  const baseEdge = h * 0.505
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= snips; i++) {
    const u = i / snips
    const jitter = (hash1(i * 3.1 + 1.7) - 0.5) * h * 0.055
    const wave = Math.sin(u * Math.PI * 2 * 2 + 1.1) * h * 0.025
    pts.push([u * w, baseEdge + jitter + wave])
  }

  // Drop shadow cast by the upper great sheet onto the pale horizon sheet below it
  g.save()
  g.fillStyle = nightMix > 0.5 || sideBMix > 0.5 ? 'rgba(22, 12, 46, 0.48)' : 'rgba(54, 44, 86, 0.32)'
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(w, 0)
  for (let i = snips; i >= 0; i--) g.lineTo(pts[i]![0], pts[i]![1] + 5)
  g.closePath()
  g.fill()
  g.restore()

  // Upper great sheet
  g.fillStyle = topHex
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(w, 0)
  for (let i = snips; i >= 0; i--) g.lineTo(pts[i]![0], pts[i]![1])
  g.closePath()
  g.fill()

  // Pale cream scissor-cut edge along the great sheet's lower snip line
  g.strokeStyle = 'rgba(247, 240, 219, 0.76)'
  g.lineWidth = 2
  g.beginPath()
  for (let i = 0; i <= snips; i++) {
    const [x, y] = pts[i]!
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()

  // Masking-tape tabs holding the snipped sky seam across the stage wings
  drawMaskingTapeTab(g, w * 0.14, pts[4]![1], 32, 11, -0.35)
  drawMaskingTapeTab(g, w * 0.5, pts[14]![1], 34, 11, 0.22)
  drawMaskingTapeTab(g, w * 0.86, pts[24]![1], 32, 11, 0.34)

  // Punched star holes in the dark sheet with warm stage-lamp light glowing behind them
  const effStars = Math.max(starsAlpha, sideBMix * 0.65)
  if (effStars > 0.04) {
    g.save()
    for (let i = 0; i < 84; i++) {
      const sx = hash1(i * 7.3 + 2.1) * w
      const sy = h * 0.14 + hash1(i * 11.7 + 5.9) * (baseEdge - h * 0.18)
      const big = hash1(i * 19.1) > 0.72
      const r = big ? 3.0 : 1.4 + hash1(i * 23.3) * 1.1
      const a = effStars * (0.7 + 0.3 * hash1(i * 31.1))
      g.fillStyle = sideBMix > 0.5 && i % 4 === 0
        ? `rgba(111, 246, 255, ${a.toFixed(3)})`
        : `rgba(255, 236, 174, ${a.toFixed(3)})`
      g.beginPath()
      if (big) {
        g.moveTo(sx, sy - r * 1.55)
        g.lineTo(sx + r * 0.78, sy)
        g.lineTo(sx, sy + r * 1.55)
        g.lineTo(sx - r * 0.78, sy)
        g.closePath()
      } else {
        g.arc(sx, sy, r, 0, Math.PI * 2)
      }
      g.fill()
    }
    g.restore()
  }

  // Subtle vertical & horizontal craft-paper fold creases (like a folded theatre backdrop)
  g.save()
  for (const fx of [w * 0.25, w * 0.5, w * 0.75]) {
    g.fillStyle = 'rgba(255, 250, 238, 0.06)'
    g.fillRect(fx - 1, 0, 1, h)
    g.fillStyle = 'rgba(18, 12, 34, 0.09)'
    g.fillRect(fx, 0, 1.5, h)
  }
  g.fillStyle = 'rgba(18, 12, 34, 0.05)'
  g.fillRect(0, h * 0.42, w, 1.5)
  g.restore()

  // Subtle paper tooth overlay
  g.save()
  for (let i = 0; i < 160; i++) {
    const rx = hash1(i * 41.3) * w
    const ry = hash1(i * 59.7) * h
    const rw = 8 + hash1(i * 71.1) * 28
    g.fillStyle = i % 2 ? 'rgba(255, 250, 235, 0.04)' : 'rgba(16, 12, 32, 0.045)'
    g.fillRect(rx, ry, rw, 1)
  }
  g.restore()
}

/** Paint a layered cut-paper distant hills strip with scissor-cut cream top rim, fold scores & brass brads. */
function paintHillFlatCanvas(
  canvas: HTMLCanvasElement,
  fillHex: string,
  ridgeSeed: number,
  peaks: number,
  amp: number,
  baseFrac: number,
): void {
  const g = canvas.getContext('2d')!
  const w = canvas.width
  const h = canvas.height
  g.clearRect(0, 0, w, h)

  const steps = 40
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const s1 = Math.sin(u * Math.PI * peaks + ridgeSeed) * amp
    const s2 = Math.sin(u * Math.PI * (peaks * 2.1) + ridgeSeed * 1.9) * (amp * 0.42)
    const snip = (hash1(i * 5.7 + ridgeSeed * 13) - 0.5) * (amp * 0.25)
    const y = h * (1 - baseFrac) - Math.abs(s1 + s2) * h - snip * h
    pts.push([u * w, Math.max(8, Math.min(h - 6, y))])
  }

  // Soft pale cream paper core along scissor-cut ridge
  g.fillStyle = PAPER_PALETTE.coreHex
  g.beginPath()
  g.moveTo(0, h)
  for (const [x, y] of pts) g.lineTo(x, y - 4)
  g.lineTo(w, h)
  g.closePath()
  g.fill()

  // Main craft-paper hill sheet
  g.fillStyle = fillHex
  g.beginPath()
  g.moveTo(0, h)
  for (const [x, y] of pts) g.lineTo(x, y)
  g.lineTo(w, h)
  g.closePath()
  g.fill()

  // Folded paper vertical score creases & tiny brass brads pinning hill flats
  g.strokeStyle = 'rgba(255, 248, 232, 0.11)'
  g.lineWidth = 1.5
  for (let i = 4; i < steps; i += 6) {
    const [x, y] = pts[i]!
    g.beginPath()
    g.moveTo(x, y + 1)
    g.lineTo(x + (i % 12 === 4 ? 10 : -10), h)
    g.stroke()
    if (i % 12 === 4) drawBrassBrad(g, x, y + 14, 2.4)
  }
}

/** Paint a puffy cut-paper cloud cutout (flat-cut bottom edge, cream scissor rim, subtle twine eyelet). */
function paintCloudTexture(seed: number): THREE.CanvasTexture {
  const c = makeCanvas(160, 88)
  const g = c.getContext('2d')!
  const cx = 80
  const cy = 54
  const lobes: Array<[number, number, number]> = [
    [-38, 4, 24],
    [-12, -10, 30],
    [18, -6, 28],
    [40, 6, 22],
    [0, 6, 28],
  ]

  const drawLobes = (ox: number, oy: number, inflate: number) => {
    g.beginPath()
    for (const [lx, ly, r] of lobes) {
      const jitter = (hash1(seed + lx) - 0.5) * 3
      g.moveTo(cx + lx + ox + r + inflate, cy + ly + oy)
      g.arc(cx + lx + ox, cy + ly + oy + jitter, r + inflate, 0, Math.PI * 2)
    }
  }

  g.save()
  g.beginPath()
  g.rect(0, 0, 160, cy + 15)
  g.clip()

  g.fillStyle = PAPER_PALETTE.coreHex
  drawLobes(0, 0, 3.2)
  g.fill()

  g.fillStyle = '#ffffff'
  drawLobes(0, 1.5, 0)
  g.fill()

  // Gentle paper crease along lower bottom & tiny twine-tie brad near top center
  g.fillStyle = 'rgba(92, 84, 128, 0.14)'
  g.fillRect(10, cy + 9, 140, 6)
  drawBrassBrad(g, cx, cy - 26, 2.3)
  g.restore()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Paint Eventyrland's cut-paper sun (disc + 12 alternating short/long cut triangles + cream core + center brass brad). */
function paintSunTexture(): THREE.CanvasTexture {
  const s = 192
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  const cx = s / 2
  const cy = s / 2
  const discR = 34
  const rays = 12

  const drawSunShape = (ox: number, oy: number, pad: number) => {
    g.beginPath()
    g.arc(cx + ox, cy + oy, discR + pad, 0, Math.PI * 2)
    g.fill()
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2
      const len = i % 2 === 0 ? 32 : 20
      const baseR = discR + 7
      const halfW = 0.13
      g.beginPath()
      g.moveTo(cx + ox + Math.cos(a) * (baseR + len + pad), cy + oy + Math.sin(a) * (baseR + len + pad))
      g.lineTo(cx + ox + Math.cos(a - halfW) * (baseR - pad * 0.5), cy + oy + Math.sin(a - halfW) * (baseR - pad * 0.5))
      g.lineTo(cx + ox + Math.cos(a + halfW) * (baseR - pad * 0.5), cy + oy + Math.sin(a + halfW) * (baseR - pad * 0.5))
      g.closePath()
      g.fill()
    }
  }

  g.fillStyle = PAPER_PALETTE.coreHex
  drawSunShape(-2, -2, 2.5)
  g.fillStyle = '#ffffff'
  drawSunShape(0, 0, 0)
  // Brass fastener brad pinning the paper sun disc onto its wooden dowel stick
  drawBrassBrad(g, cx, cy + 4, 4.2)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Paint Eventyrland's cut-paper crescent moon cutout. */
function paintMoonTexture(): THREE.CanvasTexture {
  const s = 160
  const c = makeCanvas(s, s)
  const g = c.getContext('2d')!
  const cx = s / 2
  const cy = s / 2
  const r = 46

  g.fillStyle = PAPER_PALETTE.coreHex
  g.beginPath()
  g.arc(cx - 2, cy - 2, r + 2.5, 0, Math.PI * 2)
  g.fill()

  g.fillStyle = '#f2ecc6'
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.fill()

  g.globalCompositeOperation = 'destination-out'
  g.beginPath()
  g.arc(cx + r * 0.42, cy - r * 0.2, r * 0.86, 0, Math.PI * 2)
  g.fill()
  g.globalCompositeOperation = 'source-over'

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Paint a gently draped magnetic analog cassette-tape aurora ribbon (ferric-oxide + iridescent cyan/magenta sheen). */
function paintTapeAuroraTexture(): THREE.CanvasTexture {
  const w = 256
  const h = 48
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  g.clearRect(0, 0, w, h)

  g.beginPath()
  for (let x = 0; x <= w; x += 4) {
    const u = x / w
    const y = 20 + Math.sin(u * Math.PI * 2 * 1.5) * 8 + Math.cos(u * Math.PI * 2 * 3) * 2.5
    if (x === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  for (let x = w; x >= 0; x -= 4) {
    const u = x / w
    const y = 28 + Math.sin(u * Math.PI * 2 * 1.5 + 0.25) * 7 + Math.cos(u * Math.PI * 2 * 3) * 2.5
    g.lineTo(x, y)
  }
  g.closePath()
  const grad = g.createLinearGradient(0, 0, w, 0)
  grad.addColorStop(0, 'rgba(40, 22, 42, 0)')
  grad.addColorStop(0.18, 'rgba(63, 240, 255, 0.55)')
  grad.addColorStop(0.48, 'rgba(40, 22, 34, 0.72)')
  grad.addColorStop(0.75, 'rgba(255, 79, 184, 0.58)')
  grad.addColorStop(1, 'rgba(40, 22, 42, 0)')
  g.fillStyle = grad
  g.fill()

  // Crisp bright iridescent edge filament along the magnetic tape ribbon
  g.strokeStyle = 'rgba(130, 248, 255, 0.65)'
  g.lineWidth = 1.2
  g.beginPath()
  for (let x = 16; x <= w - 16; x += 4) {
    const u = x / w
    const y = 21 + Math.sin(u * Math.PI * 2 * 1.5) * 8 + Math.cos(u * Math.PI * 2 * 3) * 2.5
    if (x === 16) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Paint a dark folded-cardboard theatre box backdrop with masking-tape seams for interior/dungeon rooms. */
function paintBoxBackdropTexture(tintHex: string): THREE.CanvasTexture {
  const c = makeCanvas(256, 256)
  const g = c.getContext('2d')!
  g.fillStyle = tintHex
  g.fillRect(0, 0, 256, 256)

  // Warm theatre-wing lamp vignette glow in center
  const grad = g.createRadialGradient(128, 128, 18, 128, 128, 160)
  grad.addColorStop(0, 'rgba(255, 224, 176, 0.09)')
  grad.addColorStop(1, 'rgba(10, 6, 22, 0.35)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)

  // Corrugated / kraft cardboard subtle vertical ribs & fold creases
  for (let x = 0; x < 256; x += 4) {
    g.fillStyle = x % 8 === 0 ? 'rgba(255, 245, 225, 0.025)' : 'rgba(0, 0, 0, 0.04)'
    g.fillRect(x, 0, 2, 256)
  }
  for (const fx of [64, 128, 192]) {
    g.fillStyle = 'rgba(255, 246, 228, 0.06)'
    g.fillRect(fx - 1, 0, 1, 256)
    g.fillStyle = 'rgba(8, 4, 18, 0.14)'
    g.fillRect(fx, 0, 2, 256)
  }
  drawMaskingTapeTab(g, 64, 52, 26, 9, -0.15)
  drawMaskingTapeTab(g, 192, 68, 26, 9, 0.18)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

interface CloudProp {
  pivot: THREE.Group
  baseX: number
  baseY: number
  baseZ: number
  phase: number
  swayAmp: number
  mat: THREE.MeshBasicMaterial
  threadMat: THREE.MeshBasicMaterial
}

/**
 * Create the 3D Paper Theatre sky, distant cut-paper hills, sun-on-a-stick / moon-on-a-thread,
 * hanging clouds on twine, magnetic cassette-ribbon aurora, and folded-cardboard indoor surround.
 */
export function createPaperSky(skyGroup: THREE.Group): PaperSky {
  const root = new THREE.Group()
  root.name = 'paper-sky-root'
  skyGroup.add(root)

  // --- OUTDOOR PAPER THEATRE RIG (diorama-scaled tightly behind the map's north rim Z = 0) ---
  const outdoorGroup = new THREE.Group()
  outdoorGroup.name = 'paper-sky-outdoor'
  root.add(outdoorGroup)

  const backdropCanvas = makeCanvas(SKY_W, SKY_H)
  const backdropTex = new THREE.CanvasTexture(backdropCanvas)
  backdropTex.colorSpace = THREE.SRGBColorSpace
  const backdropGeo = new THREE.PlaneGeometry(120, 12.0)
  const backdropMat = new THREE.MeshBasicMaterial({ map: backdropTex, fog: false, depthWrite: false })
  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat)
  backdropMesh.position.set(0, 1.0, -4.4)
  backdropMesh.renderOrder = -20
  outdoorGroup.add(backdropMesh)

  // Analog magnetic cassette-ribbon aurora strips suspended across the upper sky (dusk/night/Side-B)
  const auroraTex = paintTapeAuroraTexture()
  const auroraGeo = new THREE.PlaneGeometry(16, 2.2)
  const auroraMat = new THREE.MeshBasicMaterial({
    map: auroraTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  })
  const auroraMeshes: THREE.Mesh[] = []
  const auroraBaseX = [-9.2, 1.4, 11.6]
  for (let i = 0; i < auroraBaseX.length; i++) {
    const am = new THREE.Mesh(auroraGeo, auroraMat)
    am.position.set(auroraBaseX[i]!, 2.25 + (i % 2) * 0.25, -4.05)
    am.renderOrder = -18
    outdoorGroup.add(am)
    auroraMeshes.push(am)
  }

  // Two staggered rows of cut-paper distant hills with crisp cream scissor-cut ridges
  const hillBackCanvas = makeCanvas(512, 128)
  const hillBackTex = new THREE.CanvasTexture(hillBackCanvas)
  hillBackTex.colorSpace = THREE.SRGBColorSpace
  const hillBackGeo = new THREE.PlaneGeometry(112, 3.8)
  const hillBackMat = new THREE.MeshBasicMaterial({ map: hillBackTex, transparent: true, alphaTest: 0.1, depthWrite: false })
  const hillBackMesh = new THREE.Mesh(hillBackGeo, hillBackMat)
  hillBackMesh.position.set(0, -0.45, -3.4)
  hillBackMesh.renderOrder = -17
  outdoorGroup.add(hillBackMesh)

  const hillFrontCanvas = makeCanvas(512, 128)
  const hillFrontTex = new THREE.CanvasTexture(hillFrontCanvas)
  hillFrontTex.colorSpace = THREE.SRGBColorSpace
  const hillFrontGeo = new THREE.PlaneGeometry(106, 3.1)
  const hillFrontMat = new THREE.MeshBasicMaterial({ map: hillFrontTex, transparent: true, alphaTest: 0.1, depthWrite: false })
  const hillFrontMesh = new THREE.Mesh(hillFrontGeo, hillFrontMat)
  hillFrontMesh.position.set(0, -0.58, -1.9)
  hillFrontMesh.renderOrder = -11
  outdoorGroup.add(hillFrontMesh)

  // Cut-paper Sun disc + 12 triangular rays mounted on a visible wooden dowel stick rising behind the front hills
  const sunRig = new THREE.Group()
  const sunTex = paintSunTexture()
  const sunMat = new THREE.MeshBasicMaterial({ map: sunTex, color: '#ffb838', transparent: true, alphaTest: 0.15, depthWrite: false })
  const sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.95), sunMat)
  sunDisc.renderOrder = -14
  const stickMat = new THREE.MeshBasicMaterial({ color: '#9a6838', depthWrite: false })
  const sunStick = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 5.2), stickMat)
  sunStick.position.set(0, -2.6, -0.04)
  sunStick.renderOrder = -15
  sunRig.add(sunStick, sunDisc)
  sunRig.position.set(2.4, 1.48, -2.8)
  outdoorGroup.add(sunRig)

  // Crescent moon hanging from above on a visible twisted twine thread
  const moonRig = new THREE.Group()
  const moonTex = paintMoonTexture()
  const moonMat = new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, alphaTest: 0.15, depthWrite: false })
  const moonDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), moonMat)
  moonDisc.renderOrder = -14
  const moonThreadMat = new THREE.MeshBasicMaterial({ color: '#e6d8bd', transparent: true, opacity: 0.82, depthWrite: false })
  const moonThread = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 7.0), moonThreadMat)
  moonThread.position.set(0, 3.85, -0.04)
  moonThread.renderOrder = -15
  moonRig.add(moonThread, moonDisc)
  moonRig.position.set(-2.0, 1.55, -2.8)
  moonRig.visible = false
  outdoorGroup.add(moonRig)

  // Cut-paper clouds suspended on visible thin twine threads (two depth rows inside the zoomed upper sky band)
  const clouds: CloudProp[] = []
  const cloudGeos: THREE.BufferGeometry[] = []
  const cloudTextures: THREE.Texture[] = []
  const cloudSpecs: Array<{ x: number; y: number; z: number; w: number; h: number; seed: number; order: number }> = [
    { x: -15.4, y: 1.74, z: -3.2, w: 3.1, h: 1.55, seed: 0.7, order: -16 },
    { x: -9.5, y: 1.72, z: -3.2, w: 3.0, h: 1.5, seed: 1.1, order: -16 },
    { x: -2.4, y: 1.78, z: -3.1, w: 3.2, h: 1.6, seed: 2.3, order: -16 },
    { x: 5.0, y: 1.72, z: -3.2, w: 2.9, h: 1.45, seed: 3.7, order: -16 },
    { x: 10.8, y: 1.75, z: -3.1, w: 3.1, h: 1.55, seed: 4.9, order: -16 },
    { x: 16.2, y: 1.72, z: -3.2, w: 3.0, h: 1.5, seed: 8.3, order: -16 },
    { x: -5.8, y: 1.66, z: -2.35, w: 2.55, h: 1.32, seed: 5.5, order: -12 },
    { x: 0.2, y: 1.74, z: -2.4, w: 2.75, h: 1.4, seed: 6.7, order: -12 },
    { x: 7.8, y: 1.64, z: -2.35, w: 2.5, h: 1.3, seed: 7.9, order: -12 },
  ]
  const threadGeo = new THREE.PlaneGeometry(0.052, 7.0)
  cloudGeos.push(threadGeo)
  for (const sp of cloudSpecs) {
    const pivot = new THREE.Group()
    pivot.position.set(sp.x, sp.y + 3.5, sp.z)
    const cTex = paintCloudTexture(sp.seed)
    cloudTextures.push(cTex)
    const cGeo = new THREE.PlaneGeometry(sp.w, sp.h)
    cloudGeos.push(cGeo)
    const cMat = new THREE.MeshBasicMaterial({ map: cTex, color: '#fff7ea', transparent: true, alphaTest: 0.15, depthWrite: false })
    const cMesh = new THREE.Mesh(cGeo, cMat)
    cMesh.position.set(0, -3.5, 0)
    cMesh.renderOrder = sp.order

    // Warm kraft-twine hanging thread
    const tMat = new THREE.MeshBasicMaterial({ color: '#e6d8bd', transparent: true, opacity: 0.82, depthWrite: false })
    const tMesh = new THREE.Mesh(threadGeo, tMat)
    tMesh.position.set(0, -0.2, -0.03)
    tMesh.renderOrder = sp.order - 1

    pivot.add(tMesh, cMesh)
    outdoorGroup.add(pivot)
    clouds.push({
      pivot,
      baseX: sp.x,
      baseY: sp.y,
      baseZ: sp.z,
      phase: sp.seed * 1.7,
      swayAmp: 0.022 + hash1(sp.seed * 9.3) * 0.016,
      mat: cMat,
      threadMat: tMat,
    })
  }

  // --- INDOOR / DUNGEON FOLDED-CARDBOARD THEATRE BOX SURROUND ---
  const indoorGroup = new THREE.Group()
  indoorGroup.name = 'paper-sky-indoor-box'
  root.add(indoorGroup)

  const boxInteriorTex = paintBoxBackdropTexture('#231836')
  const boxDungeonTex = paintBoxBackdropTexture('#161029')
  const boxBackMat = new THREE.MeshBasicMaterial({ map: boxInteriorTex, depthWrite: false })
  const boxWingMat = new THREE.MeshBasicMaterial({ map: boxInteriorTex, color: '#cfc4e0', depthWrite: false })
  const boxFloorMat = new THREE.MeshBasicMaterial({ color: '#140e24', depthWrite: false })

  const boxBackGeo = new THREE.PlaneGeometry(80, 34)
  const boxBack = new THREE.Mesh(boxBackGeo, boxBackMat)
  boxBack.position.set(0, 10, -12)
  boxBack.renderOrder = -18

  const boxWingGeo = new THREE.PlaneGeometry(36, 30)
  const boxLeft = new THREE.Mesh(boxWingGeo, boxWingMat)
  boxLeft.rotation.y = Math.PI * 0.42
  boxLeft.position.set(-22, 9, 4)
  boxLeft.renderOrder = -17

  const boxRight = new THREE.Mesh(boxWingGeo, boxWingMat)
  boxRight.rotation.y = -Math.PI * 0.42
  boxRight.position.set(22, 9, 4)
  boxRight.renderOrder = -17

  const boxBaseGeo = new THREE.PlaneGeometry(90, 90)
  const boxBase = new THREE.Mesh(boxBaseGeo, boxFloorMat)
  boxBase.rotation.x = -Math.PI / 2
  boxBase.position.set(0, -0.55, 4)
  boxBase.renderOrder = -19

  indoorGroup.add(boxBase, boxBack, boxLeft, boxRight)
  indoorGroup.visible = false

  let lastBackdropKey = ''
  let lastHillsKey = ''
  // Fast dirty-check caches so stationary/between-beat frames skip redundant transform & material loops.
  let lastIndoorKind = ''
  let lastIndoorCols = -1
  let lastIndoorRows = -1
  let lastOutLook = ''
  let lastOutFocusX = NaN
  let lastOutPoseT = NaN
  let lastOutSunH = NaN
  let lastOutNight = NaN
  let lastOutStars = NaN
  let lastOutSunAngle = NaN
  let lastOutTop = ''
  let lastOutHor = ''
  let lastOutSideBStep = -1
  const tmpColor = new THREE.Color()
  const tmpColor2 = new THREE.Color()

  function update(state: PaperSkyState): void {
    const isOverworld = state.mapKind === 'overworld'
    outdoorGroup.visible = isOverworld
    indoorGroup.visible = !isOverworld

    const poses = Math.max(1, state.poses ?? PAPER_PALETTE.defaultPoses)
    const poseT = state.reducedMotion ? 0 : Math.floor(state.time * poses) / poses
    const sideB = Math.max(0, Math.min(1, state.sideMix ?? state.sideBMix ?? 0))
    const sideBStep = Math.round(sideB * 10)

    if (!isOverworld) {
      if (
        state.mapKind === lastIndoorKind &&
        state.mapCols === lastIndoorCols &&
        state.mapRows === lastIndoorRows
      ) {
        return
      }
      lastIndoorKind = state.mapKind
      lastIndoorCols = state.mapCols
      lastIndoorRows = state.mapRows
      const cx = state.mapCols * 0.5
      const cz = state.mapRows * 0.5
      indoorGroup.position.set(cx, 0, cz)
      boxBack.position.set(0, 11, -(state.mapRows * 0.5 + 8))
      const wingX = state.mapCols * 0.5 + 9
      boxLeft.position.set(-wingX, 10, 0)
      boxRight.position.set(wingX, 10, 0)
      const isDungeon = state.mapKind === 'dungeon'
      const tex = isDungeon ? boxDungeonTex : boxInteriorTex
      if (boxBackMat.map !== tex) {
        boxBackMat.map = tex
        boxWingMat.map = tex
        boxBackMat.needsUpdate = true
        boxWingMat.needsUpdate = true
      }
      boxFloorMat.color.set(isDungeon ? '#0e091b' : '#181028')
      return
    }

    const night = nightOf(state.dayLook)
    const sunH = state.dayLook?.sun ?? 0.12
    const stars = Math.round((state.dayLook?.stars ?? 0.85) * 10) / 10
    const sunAngle = state.dayLook?.sunAngle ?? 205
    const lookTag = state.mapLook ?? ''
    const skyTopRaw = state.dayLook?.skyTop ?? ''
    const skyHorRaw = state.dayLook?.skyHorizon ?? ''

    if (
      lookTag === lastOutLook &&
      Math.abs(state.focusX - lastOutFocusX) < 1e-4 &&
      poseT === lastOutPoseT &&
      sunH === lastOutSunH &&
      night === lastOutNight &&
      stars === lastOutStars &&
      sunAngle === lastOutSunAngle &&
      skyTopRaw === lastOutTop &&
      skyHorRaw === lastOutHor &&
      sideBStep === lastOutSideBStep
    ) {
      return
    }
    lastOutLook = lookTag
    lastOutFocusX = state.focusX
    lastOutPoseT = poseT
    lastOutSunH = sunH
    lastOutNight = night
    lastOutStars = stars
    lastOutSunAngle = sunAngle
    lastOutTop = skyTopRaw
    lastOutHor = skyHorRaw
    lastOutSideBStep = sideBStep

    // Anchor tightly behind the map's north rim (Z = -0.3), tracking camera focus horizontally with gentle parallax
    outdoorGroup.position.set(state.focusX, 0, -0.3)

    const realm = realmLook(state.mapLook)
    const mood = realm ? MOOD[realm] : null

    const topHex = state.dayLook?.skyTop ?? (mood ? mood.sky[0] : '#241b5c')
    const horHex = state.dayLook?.skyHorizon ?? (mood ? mood.sky[1] : '#e87aa0')
    const effectiveHor = night > 0.55 ? '#5c4b7d' : horHex
    const hillBackHex = night > 0.55
      ? '#56335c'
      : sunH > 0.45
        ? '#5b7ea8'
        : mood
          ? mood.hazeColor
          : '#5e3c82'
    const hillFrontHex = night > 0.55
      ? '#342254'
      : sunH > 0.45
        ? '#39627e'
        : '#382862'

    const backdropKey = `${quantizeColorKey(topHex)}|${quantizeColorKey(effectiveHor)}|${Math.round(stars * 4)}|${Math.round(night * 5)}|${Math.round(sideB * 4)}`
    if (backdropKey !== lastBackdropKey) {
      lastBackdropKey = backdropKey
      paintBackdropCanvas(backdropCanvas, topHex, effectiveHor, stars, night, sideB)
      backdropTex.needsUpdate = true
    }

    const hillsKey = `${quantizeColorKey(hillBackHex)}|${quantizeColorKey(hillFrontHex)}`
    if (hillsKey !== lastHillsKey) {
      lastHillsKey = hillsKey
      paintHillFlatCanvas(hillBackCanvas, hillBackHex, 1.3, 4.2, 0.3, 0.48)
      hillBackTex.needsUpdate = true
      paintHillFlatCanvas(hillFrontCanvas, hillFrontHex, 3.7, 5.4, 0.24, 0.36)
      hillFrontTex.needsUpdate = true
    }

    // Parallax offset of hills as hero moves East/West across the map
    const px = -state.focusX
    hillBackMesh.position.x = (px * 0.08) % 14
    hillFrontMesh.position.x = (px * 0.15) % 12

    // Cassette-ribbon night/Side-B aurora swaying gently on the 12 fps stop-motion clock
    const auroraVis = Math.max(night * 0.85, stars * 0.45, sideB * 0.82)
    auroraMat.opacity = auroraVis * 0.62
    const showAurora = auroraVis > 0.08
    for (let i = 0; i < auroraMeshes.length; i++) {
      const am = auroraMeshes[i]!
      am.visible = showAurora
      if (showAurora) {
        am.position.x = auroraBaseX[i]! + ((px * 0.06) % 10)
        am.position.y = 2.22 + (i % 2) * 0.22 + Math.sin(poseT * 0.7 + i * 2.1) * 0.08
        am.rotation.z = Math.sin(poseT * 0.45 + i * 1.6) * 0.025
      }
    }

    // Sun on a stick vs Crescent moon on a thread (kept inside the open central sky stage window)
    const showMoon = night >= 0.5
    sunRig.visible = !showMoon
    moonRig.visible = showMoon
    if (!showMoon) {
      const sunNorm = Math.max(0, Math.min(1, (sunH + 0.2) / 1.2))
      const sunAngleRad = (sunAngle * Math.PI) / 180
      sunRig.position.x = Math.max(-2.6, Math.min(3.4, 2.2 + Math.cos(sunAngleRad) * 1.1))
      sunRig.position.y = lerp(1.38, 1.75, sunNorm)
      tmpColor.set('#ff8d38').lerp(tmpColor2.set('#ffd23f'), Math.max(0.35, sunNorm))
      sunMat.color.copy(tmpColor)
      sunRig.rotation.z = Math.sin(poseT * 0.8) * 0.018
    } else {
      moonRig.position.x = 2.0 + Math.sin(poseT * 0.15) * 0.3
      moonRig.position.y = 1.55
      moonRig.rotation.z = Math.sin(poseT * 0.65) * 0.035
    }

    // Clouds swaying on their twine threads on the 12 fps pose clock
    tmpColor.set('#3d4978').lerp(tmpColor2.set('#fff8ec'), 1 - night * 0.72)
    if (sunH < 0.35 && night < 0.5) {
      tmpColor.lerp(tmpColor2.set('#ffe2d4'), 0.32)
    }
    if (sideB > 0.05) {
      tmpColor.lerp(tmpColor2.set('#c4d8ff'), sideB * 0.2)
    }
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i]!
      cl.pivot.position.x = cl.baseX + ((px * 0.05) % 8)
      cl.pivot.rotation.z = Math.sin(poseT * 0.55 + cl.phase) * cl.swayAmp
      cl.mat.color.copy(tmpColor)
      cl.threadMat.opacity = lerp(0.82, 0.5, night)
    }
  }

  function dispose(): void {
    backdropGeo.dispose()
    backdropMat.dispose()
    backdropTex.dispose()
    auroraGeo.dispose()
    auroraMat.dispose()
    auroraTex.dispose()
    hillBackGeo.dispose()
    hillBackMat.dispose()
    hillBackTex.dispose()
    hillFrontGeo.dispose()
    hillFrontMat.dispose()
    hillFrontTex.dispose()
    sunDisc.geometry.dispose()
    sunStick.geometry.dispose()
    sunMat.dispose()
    stickMat.dispose()
    sunTex.dispose()
    moonDisc.geometry.dispose()
    moonThread.geometry.dispose()
    moonMat.dispose()
    moonThreadMat.dispose()
    moonTex.dispose()
    for (const g of cloudGeos) g.dispose()
    for (const t of cloudTextures) t.dispose()
    for (const cl of clouds) {
      cl.mat.dispose()
      cl.threadMat.dispose()
    }
    boxBackGeo.dispose()
    boxWingGeo.dispose()
    boxBaseGeo.dispose()
    boxBackMat.dispose()
    boxWingMat.dispose()
    boxFloorMat.dispose()
    boxInteriorTex.dispose()
    boxDungeonTex.dispose()
    skyGroup.remove(root)
  }

  return { group: root, update, dispose }
}
