/**
 * What stands behind the stage.
 *
 * Outdoors, a sky of cut paper in the game's own pixels, 16 to a tile: two sheets torn along a wave with stars for holes,
 * lengths of tape across the night, two rows of hills, the sun on its stick or the moon on its thread, and clouds on
 * theirs. Every loose thing has a cream edge with a line of ink inside it, and moves a pixel at a time.
 *
 * Indoors, the folded cardboard box the room stands in.
 */
import * as THREE from 'three'
import { lookOf } from '../looks/index'
import type { MapKind } from '../../types'
import { nightOf, type DayLook } from '../daylight'
import { PAPER_PALETTE, PAPER_UNIFORMS } from './paperShader'
import { terraceSky } from './terraceSky'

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
  /** How much of the front page's text lies over the sky, 0–1: the clouds' threads keep out of it. */
  words?: number
  /** Show distant twin tape reels behind the stuck sun on Side B (until the King / Overdub falls). */
  showReels?: boolean
}

export interface PaperSky {
  readonly group: THREE.Group
  update(state: PaperSkyState): void
  dispose(): void
}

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

/** What is painted here is painted pixel by pixel, 16 to a tile as everything in the game, in flat inks. */
const PX = 16
/** The backdrop and the hills repeat after this many px. */
const SHEET_W = 640
const BACK_H = 112
const HILL_H = 44
const INK = '#1b1238'

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Two inks in dots: true for `k` (0..1) of the pixels. */
const dots = (x: number, y: number, k: number) => (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16 < k

function rgbOf(hex: string): readonly [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
function mixHex(a: string, b: string, k: number): string {
  const p = rgbOf(a)
  const q = rgbOf(b)
  return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * k).toString(16).padStart(2, '0')).join('')}`
}

/** Fill a canvas from an ink for each pixel (null: a hole). */
function print(canvas: HTMLCanvasElement, ink: (x: number, y: number) => string | null): void {
  const g = canvas.getContext('2d')!
  const img = g.createImageData(canvas.width, canvas.height)
  const known = new Map<string, readonly [number, number, number]>()
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    const c = ink(x, y)
    if (!c) continue
    let v = known.get(c)
    if (!v) known.set(c, (v = rgbOf(c)))
    const o = (y * canvas.width + x) * 4
    img.data[o] = v[0]
    img.data[o + 1] = v[1]
    img.data[o + 2] = v[2]
    img.data[o + 3] = 255
  }
  g.putImageData(img, 0, 0)
}

function pixelTexture(canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  if (repeat !== 1) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = repeat }
  return tex
}

/** Something cut out: `inside` says where the paper is; a cream edge, a line of ink inside it, then `fill`. */
function cutOut(w: number, h: number, inside: (x: number, y: number) => boolean, fill: (x: number, y: number) => string, line = INK): HTMLCanvasElement {
  const c = makeCanvas(w, h)
  const rim = (x: number, y: number, r: number) => !inside(x - r, y) || !inside(x + r, y) || !inside(x, y - r) || !inside(x, y + r)
  print(c, (x, y) => (!inside(x, y) ? null : rim(x, y, 1) ? '#fff4e2' : rim(x, y, 2) ? line : fill(x, y)))
  return c
}

/** The two sheets of the sky: the upper one is torn off along a wave, and the evening shows under it. Stars are holes. */
function paintBackdropCanvas(canvas: HTMLCanvasElement, topHex: string, horizonHex: string, starsAlpha: number, sideBMix: number): void {
  const w = canvas.width
  const turn = (Math.PI * 2) / w
  const edge = new Int16Array(w)
  for (let x = 0; x < w; x++) {
    const snip = Math.floor(x / 5)
    edge[x] = Math.round(52 + Math.sin(x * turn * 4 + 1.1) * 3 + Math.sin(x * turn * 9) * 1.5 + (hash1(snip * 3.1 + 1.7) - 0.5) * 2.4)
  }
  const top = sideBMix > 0.05 ? mixHex(topHex, '#0a0724', sideBMix * 0.78) : topHex
  const hor = sideBMix > 0.05 ? mixHex(horizonHex, '#381e74', sideBMix * 0.72) : horizonHex
  const stars = new Map<number, string>()
  const amount = Math.max(starsAlpha, sideBMix * 0.85)
  for (let i = 0; i < 150; i++) {
    if (hash1(i * 31.1) > amount) continue
    const x = Math.floor(hash1(i * 7.3 + 2.1) * w)
    const y = Math.floor(8 + hash1(i * 11.7 + 5.9) * 36)
    const c = sideBMix > 0.5
      ? (i % 4 === 0 ? '#6ff6ff' : i % 5 === 0 ? '#ff6cc8' : '#d8e8ff')
      : hash1(i * 5.1) > 0.6 ? '#ffecae' : mixHex('#ffecae', top, 0.45)
    stars.set(y * w + x, c)
    if (hash1(i * 19.1) > 0.86) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) stars.set((y + dy) * w + ((x + dx + w) % w), mixHex(c, top, 0.5))
  }
  const low = mixHex(top, hor, 0.24)
  const shade = mixHex(hor, top, 0.42)
  const pale = sideBMix > 0.5 ? mixHex(hor, '#6ff6ff', 0.32) : mixHex(hor, '#fff0d8', 0.3)
  const seam = sideBMix > 0.35 ? mixHex('#f7ecd8', '#5cf8e0', Math.min(1, sideBMix)) : '#f7ecd8'
  const scan = sideBMix > 0.4 ? mixHex(hor, '#3ff0ff', 0.28 * sideBMix) : null
  print(canvas, (x, y) => {
    const d = edge[x]! - y
    if (d > 0) return d === 1 ? seam : d === 2 ? INK : stars.get(y * w + x) ?? (dots(x, y, (14 - d) / 14) ? low : top)
    if (d > -3 || (d > -5 && dots(x, y, 0.5))) return shade
    if (scan && y % 3 === 0) return scan
    return dots(x, y, (y - 66) / 22) ? pale : hor
  })
}

/** Hills cut from one sheet, their ridge in steps; `firs`: a wood stands along it. */
function paintHillFlatCanvas(canvas: HTMLCanvasElement, fillHex: string, seed: number, height: number, firs: boolean, sideBMix = 0): void {
  const w = canvas.width
  const h = canvas.height
  const turn = (Math.PI * 2) / w
  const top = new Int16Array(w)
  for (let x = 0; x < w; x++) {
    // Facets, as if cut in straight snips.
    const at = (q: number) => Math.abs(Math.sin(q * turn * 3 + seed) + 0.5 * Math.sin(q * turn * 7 + seed * 1.9)) * height + hash1((((q / 16) | 0) % (w / 16)) * 5.7 + seed) * 3
    const q = Math.floor(x / 16) * 16
    top[x] = Math.round(at(q) + ((at((q + 16) % w) - at(q)) * (x - q)) / 16) + 6
  }
  if (firs) {
    const ground = top.slice()
    for (let i = 0; i < w / 7; i++) {
      if (hash1(i * 3.7 + seed) < 0.3) continue
      const x = Math.floor(i * 7 + hash1(i * 9.1) * 4)
      const tall = 5 + Math.floor(hash1(i * 2.3 + seed) * 6)
      for (let dx = -3; dx <= 3; dx++) { const q = (x + dx + w) % w; top[q] = Math.max(top[q]!, ground[x % w]! + tall - Math.abs(dx) * 2 - (Math.abs(dx) === 2 ? -1 : 0)) }
    }
  }
  const body = sideBMix > 0.05 ? mixHex(fillHex, firs ? '#100c34' : '#1b144a', sideBMix * 0.78) : fillHex
  const light = sideBMix > 0.05 ? mixHex(body, firs ? '#3ff0ff' : '#ff5cc8', 0.24) : mixHex(body, '#ff9ac8', 0.16)
  const dark = mixHex(body, '#060314', 0.34)
  const rim = sideBMix > 0.35 ? mixHex('#f7ecd8', firs ? '#5cf8e0' : '#ff6cc8', Math.min(1, sideBMix)) : '#f7ecd8'
  print(canvas, (x, y) => {
    const up = h - 1 - y
    const d = top[x]! - up
    const side = Math.max(top[(x + 1) % w]!, 0) < up || top[(x + w - 1) % w]! < up
    if (d < 0) return null
    if (d === 0 || side) return rim
    if (d === 1 || top[(x + 2) % w]! < up || top[(x + w - 2) % w]! < up) return INK
    const slope = top[(x + 4) % w]! - top[(x + w - 4) % w]!
    if (slope > 0 && dots(x, y, Math.max(0, 0.7 - d / 14))) return light
    return dots(x, y, slope < 0 ? 0.6 : Math.min(0.5, (h - up) / h - 0.3)) ? dark : body
  })
}

/** Distant phosphor cassette reel silhouette turning behind the stuck dusk on Side B. */
function paintSkyReel(): THREE.CanvasTexture {
  const s = 44
  const m = s / 2
  const c = makeCanvas(s, s)
  print(c, (x, y) => {
    const dx = x + 0.5 - m
    const dy = y + 0.5 - m
    const d = Math.hypot(dx, dy)
    if (d > 20.5 || d < 4.2) return null
    if (d > 19.2) return '#5cf8e0'
    if (d > 18.0) return '#1a1244'
    if (d < 5.6) return '#ff6cc8'
    if (d < 7.2) {
      const tooth = ((Math.atan2(dy, dx) / (Math.PI * 2) + 1) * 6) % 1
      return tooth < 0.4 ? '#5cf8e0' : '#140d34'
    }
    // Three spoke windows cut out of the reel flange.
    const a = ((Math.atan2(dy, dx) / (Math.PI * 2) + 1) * 3) % 1
    if (d > 9.4 && d < 16.4 && a > 0.14 && a < 0.86) return null
    return dots(x, y, d > 13 ? 0.45 : 0.25) ? '#32267a' : '#1c1550'
  })
  return pixelTexture(c)
}

/** A cloud: round lobes on a flat foot, its underside in lilac dots. */
function paintCloud(seed: number, w: number): THREE.CanvasTexture {
  const h = 24
  const lobes = [[0.2, 5.5], [0.4, 9], [0.62, 8], [0.82, 5]].map(([u, r], i) => [w * u! + (hash1(seed + i) - 0.5) * 3, h - 3 - r! * 0.75, r! + (hash1(seed * 3 + i) - 0.5) * 2] as const)
  const inside = (x: number, y: number) => y >= 1 && y < h - 1 && x >= 1 && x < w - 1 && lobes.some(([cx, cy, r]) => (y > cy ? Math.abs(x + 0.5 - cx) < r : Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r))
  return pixelTexture(cutOut(w, h, inside, (x, y) => (dots(x, y, (y - 12) / 9) ? '#c9b4d8' : dots(x, y, (y - 7) / 14) ? '#e9d9e6' : '#ffffff'), '#7a6496'))
}

/** The sun: a disc, twelve rays, a face of dots. */
function paintSun(): THREE.CanvasTexture {
  const s = 35
  const m = s / 2
  const inside = (x: number, y: number) => {
    const dx = x + 0.5 - m
    const dy = y + 0.5 - m
    const d = Math.hypot(dx, dy)
    if (d < 9.6) return true
    const a = ((Math.atan2(dy, dx) / (Math.PI * 2)) * 12 + 12.5) % 1
    const ray = Math.floor((Math.atan2(dy, dx) / (Math.PI * 2)) * 12 + 12.5) % 2 ? 14 : 17
    return d < ray && Math.abs(a - 0.5) * d * 0.52 < (ray - d) * 0.42
  }
  return pixelTexture(cutOut(s, s, inside, (x, y) => (Math.hypot(x + 0.5 - m, y + 0.5 - m) > 8.4 ? '#ffd9a0' : dots(x, y, (x + y - 26) / 26) ? '#e8b48c' : '#ffffff'), '#7a3a2a'))
}

function paintMoon(): THREE.CanvasTexture {
  const s = 28
  const inside = (x: number, y: number) => Math.hypot(x + 0.5 - 13, y + 0.5 - 14) < 12 && Math.hypot(x + 0.5 - 18.4, y + 0.5 - 11.4) > 10
  return pixelTexture(cutOut(s, s, inside, (x, y) => (dots(x, y, (y - 10) / 16) ? '#d8c69a' : '#f8efcc'), '#4a3c66'))
}

/** A length of tape hung across the night: dark oxide, one edge cyan, one magenta, coming and going in dots. */
function paintTapeAurora(): THREE.CanvasTexture {
  const c = makeCanvas(256, 26)
  print(c, (x, y) => {
    const u = x / 256
    const top = Math.round(8 + Math.sin(u * Math.PI * 3) * 5 + Math.cos(u * Math.PI * 6) * 1.5)
    const wide = Math.round(5 + Math.sin(u * Math.PI * 5) * 3)
    const d = y - top
    if (d < 0 || d > wide || !dots(x, y, Math.min(u, 1 - u) * 5)) return null
    return d === 0 ? '#5ff0ff' : d === wide ? '#ff4fb8' : (x + d) % 9 === 0 ? '#6a4a8c' : dots(x, y, 0.3) ? '#4a3270' : '#2c1c46'
  })
  return pixelTexture(c)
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
  phase: number
  mat: THREE.MeshBasicMaterial
  threadMat: THREE.MeshBasicMaterial
}

const SKY_WIPE_VS = /* glsl */ `
uniform float uRepeatX;
varying vec2 vUv;
void main() {
  vUv = vec2(uv.x * uRepeatX, uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const SKY_WIPE_FS = /* glsl */ `
uniform sampler2D uMapA;
uniform sampler2D uMapB;
uniform float uSideBMix;
uniform vec4 uFlipLine;
uniform float uAlphaCut;
varying vec2 vUv;
float skyBayer(vec2 p) {
  vec2 q = floor(mod(p, 4.0));
  vec2 h = floor(q / 2.0);
  vec2 l = mod(q, 2.0);
  return (mod(l.x * 2.0 + l.y * 3.0, 4.0) * 4.0 + mod(h.x * 2.0 + h.y * 3.0, 4.0) + 0.5) / 16.0;
}
float skySideMix() {
  if (uFlipLine.w < 0.5) return uSideBMix;
  float t = smoothstep(-1.0, 1.0, (gl_FragCoord.y - uFlipLine.x) * uFlipLine.y);
  float passed = step(skyBayer(floor(gl_FragCoord.xy * 0.5)), t);
  return mix(1.0 - uFlipLine.z, uFlipLine.z, passed);
}
void main() {
  float m = skySideMix();
  vec4 a = texture2D(uMapA, vUv);
  vec4 b = texture2D(uMapB, vUv);
  vec4 col = mix(a, b, m);
  if (uAlphaCut > 0.5 && col.a < 0.5) discard;
  gl_FragColor = vec4(col.rgb, uAlphaCut > 0.5 ? 1.0 : col.a);
  #include <colorspace_fragment>
}
`

function createDualSkyMaterial(
  mapA: THREE.Texture,
  mapB: THREE.Texture,
  repeatX: number,
  alphaCut: boolean,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SKY_WIPE_VS,
    fragmentShader: SKY_WIPE_FS,
    uniforms: {
      uMapA: { value: mapA },
      uMapB: { value: mapB },
      uRepeatX: { value: repeatX },
      uSideBMix: PAPER_UNIFORMS.uSideBMix,
      uFlipLine: PAPER_UNIFORMS.uFlipLine,
      uAlphaCut: { value: alphaCut ? 1 : 0 },
    },
    transparent: alphaCut,
    depthWrite: false,
    fog: false,
  })
}

/** Outdoors the horizon, indoors the box. */
export function createPaperSky(skyGroup: THREE.Group): PaperSky {
  const root = new THREE.Group()
  root.name = 'paper-sky-root'
  skyGroup.add(root)

  // --- OUTDOOR PAPER THEATRE RIG (diorama-scaled tightly behind the map's north rim Z = 0) ---
  const outdoorGroup = new THREE.Group()
  outdoorGroup.name = 'paper-sky-outdoor'
  const terrace = terraceSky()
  root.add(outdoorGroup, terrace.mesh)

  const wide = (SHEET_W * 3) / PX
  // Pre-baked Side A + Side B sky sheets blended on GPU via `uSideBMix`/`uFlipLine` (0 CPU repaints & 0 uploads on flip!).
  const backdropCanvasA = makeCanvas(SHEET_W, BACK_H)
  const backdropCanvasB = makeCanvas(SHEET_W, BACK_H)
  const backdropTexA = pixelTexture(backdropCanvasA, 3)
  const backdropTexB = pixelTexture(backdropCanvasB, 3)
  // (It goes on upwards in the plain colour of its top row, for the picture that shows more sky: the front page.)
  const over = 8
  const backdropGeo = new THREE.PlaneGeometry(wide, BACK_H / PX + over)
  for (const i of [0, 1]) backdropGeo.attributes.uv!.setY(i, 1 + (over * PX) / BACK_H)
  const backdropMat = createDualSkyMaterial(backdropTexA, backdropTexB, 3, false)
  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat)
  backdropMesh.position.set(0, 4.19 - BACK_H / PX / 2 + over / 2, -4.4)
  backdropMesh.renderOrder = -20
  outdoorGroup.add(backdropMesh)

  // Lengths of tape hung across the upper sky (dusk, night, Side B)
  const auroraTex = paintTapeAurora()
  const auroraGeo = new THREE.PlaneGeometry(16, 26 / PX)
  const auroraMat = new THREE.MeshBasicMaterial({ map: auroraTex, transparent: true, opacity: 0.45, alphaTest: 0.01, depthWrite: false })
  const auroraMeshes: THREE.Mesh[] = []
  const auroraBaseX = [-9.2, 1.4, 11.6]
  for (let i = 0; i < auroraBaseX.length; i++) {
    const am = new THREE.Mesh(auroraGeo, auroraMat)
    am.position.set(auroraBaseX[i]!, 2.25 + (i % 2) * 0.25, -4.05)
    am.renderOrder = -18
    outdoorGroup.add(am)
    auroraMeshes.push(am)
  }

  // Twin distant phosphor cassette reels turning behind the stuck dusk sky on Side B
  const skyReelTex = paintSkyReel()
  const skyReelGeo = new THREE.PlaneGeometry(44 / PX, 44 / PX)
  const skyReelMat = new THREE.MeshBasicMaterial({ map: skyReelTex, transparent: true, opacity: 0, depthWrite: false })
  const skyReelLeft = new THREE.Mesh(skyReelGeo, skyReelMat)
  skyReelLeft.position.set(-3.1, 1.52, -3.72)
  skyReelLeft.renderOrder = -18
  const skyReelRight = new THREE.Mesh(skyReelGeo, skyReelMat)
  skyReelRight.position.set(3.5, 1.52, -3.72)
  skyReelRight.renderOrder = -18
  skyReelLeft.visible = skyReelRight.visible = false
  outdoorGroup.add(skyReelLeft, skyReelRight)

  // Two rows of hills, one before the other (Side A + Side B pre-baked once, blended in shader with `uFlipLine`).
  const hill = (z: number, y: number, order: number) => {
    const canvasA = makeCanvas(SHEET_W, HILL_H)
    const canvasB = makeCanvas(SHEET_W, HILL_H)
    const texA = pixelTexture(canvasA, 3)
    const texB = pixelTexture(canvasB, 3)
    const geo = new THREE.PlaneGeometry(wide, HILL_H / PX)
    const mat = createDualSkyMaterial(texA, texB, 3, true)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(0, y, z)
    mesh.renderOrder = order
    outdoorGroup.add(mesh)
    return { canvasA, canvasB, texA, texB, geo, mat, mesh }
  }
  const hillBack = hill(-3.4, -0.35, -17)
  const hillFront = hill(-1.9, -0.75, -11)

  // The sun on its stick, behind the front hills
  const sunRig = new THREE.Group()
  const sunTex = paintSun()
  const sunMat = new THREE.MeshBasicMaterial({ map: sunTex, color: '#ffb838', transparent: true, alphaTest: 0.5, depthWrite: false })
  const sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(35 / PX, 35 / PX), sunMat)
  sunDisc.renderOrder = -14
  const stickMat = new THREE.MeshBasicMaterial({ color: '#9a6838', depthWrite: false })
  const sunStick = new THREE.Mesh(new THREE.PlaneGeometry(2 / PX, 5.2), stickMat)
  sunStick.position.set(0, -2.6, -0.04)
  sunStick.renderOrder = -15
  sunRig.add(sunStick, sunDisc)
  sunRig.position.set(2.4, 1.48, -2.8)
  outdoorGroup.add(sunRig)

  // The moon on its thread
  const moonRig = new THREE.Group()
  const moonTex = paintMoon()
  const moonMat = new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, alphaTest: 0.5, depthWrite: false })
  const moonDisc = new THREE.Mesh(new THREE.PlaneGeometry(28 / PX, 28 / PX), moonMat)
  moonDisc.renderOrder = -14
  const moonThreadMat = new THREE.MeshBasicMaterial({ color: '#e6d8bd', transparent: true, opacity: 0.82, depthWrite: false })
  const moonThread = new THREE.Mesh(new THREE.PlaneGeometry(1 / PX, 7.0), moonThreadMat)
  moonThread.position.set(-3 / PX, 3.85, -0.04)
  moonThread.renderOrder = -15
  moonRig.add(moonThread, moonDisc)
  moonRig.position.set(-2.0, 1.55, -2.8)
  moonRig.visible = false
  outdoorGroup.add(moonRig)

  // Clouds on their threads, in two rows
  const clouds: CloudProp[] = []
  const cloudGeos: THREE.BufferGeometry[] = []
  const cloudTextures: THREE.Texture[] = []
  const cloudSpecs: Array<{ x: number; y: number; z: number; w: number; seed: number; order: number }> = [
    { x: -15.4, y: 1.74, z: -3.2, w: 46, seed: 0.7, order: -16 },
    { x: -9.5, y: 1.72, z: -3.2, w: 40, seed: 1.1, order: -16 },
    { x: -2.4, y: 1.78, z: -3.1, w: 48, seed: 2.3, order: -16 },
    { x: 5.0, y: 1.72, z: -3.2, w: 40, seed: 3.7, order: -16 },
    { x: 10.8, y: 1.75, z: -3.1, w: 46, seed: 4.9, order: -16 },
    { x: 16.2, y: 1.72, z: -3.2, w: 42, seed: 8.3, order: -16 },
    { x: -5.8, y: 1.66, z: -2.35, w: 36, seed: 5.5, order: -12 },
    { x: 0.2, y: 1.74, z: -2.4, w: 40, seed: 6.7, order: -12 },
    { x: 7.8, y: 1.64, z: -2.35, w: 36, seed: 7.9, order: -12 },
  ]
  const threadGeo = new THREE.PlaneGeometry(1 / PX, 7.0)
  cloudGeos.push(threadGeo)
  for (const sp of cloudSpecs) {
    const pivot = new THREE.Group()
    pivot.position.set(sp.x, sp.y + 3.5, sp.z)
    const cTex = paintCloud(sp.seed, sp.w)
    cloudTextures.push(cTex)
    const cGeo = new THREE.PlaneGeometry(sp.w / PX, 24 / PX)
    cloudGeos.push(cGeo)
    const cMat = new THREE.MeshBasicMaterial({ map: cTex, color: '#fff7ea', transparent: true, alphaTest: 0.5, depthWrite: false })
    const cMesh = new THREE.Mesh(cGeo, cMat)
    cMesh.position.set(0, -3.5, 0)
    cMesh.renderOrder = sp.order

    // Warm kraft-twine hanging thread
    const tMat = new THREE.MeshBasicMaterial({ color: '#e6d8bd', transparent: true, opacity: 0.82, depthWrite: false })
    const tMesh = new THREE.Mesh(threadGeo, tMat)
    tMesh.position.set(0, 0.2, -0.03)
    tMesh.renderOrder = sp.order - 1

    pivot.add(tMesh, cMesh)
    outdoorGroup.add(pivot)
    clouds.push({
      pivot,
      baseX: sp.x,
      phase: sp.seed * 1.7,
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
  let lastOutShowReels = false
  let lastOutWords = NaN
  const tmpColor = new THREE.Color()
  const tmpColor2 = new THREE.Color()

  function update(state: PaperSkyState): void {
    const isOverworld = state.mapKind === 'overworld'
    const words = isOverworld ? state.words ?? 0 : 0
    outdoorGroup.visible = isOverworld && words < 1
    indoorGroup.visible = !isOverworld

    const poses = Math.max(1, state.poses ?? PAPER_PALETTE.defaultPoses)
    const poseT = state.reducedMotion ? 0 : Math.floor(state.time * poses) / poses
    terrace.update(words, poseT)
    if (words >= 1) return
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

    const showReels = state.showReels !== false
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
      sideBStep === lastOutSideBStep &&
      showReels === lastOutShowReels &&
      Math.abs(words - lastOutWords) < 1e-4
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
    lastOutShowReels = showReels
    lastOutWords = words

    // Anchor tightly behind the map's north rim (Z = -0.3), tracking camera focus horizontally with gentle parallax
    outdoorGroup.position.set(state.focusX, 0, -0.3)


    const topHex = state.dayLook?.skyTop ?? '#241b5c'
    const horHex = state.dayLook?.skyHorizon ?? '#e87aa0'
    const effectiveHor = night > 0.55 ? '#5c4b7d' : horHex
    const hills = lookOf(lookTag).hills
    const hillBackHex = night > 0.55
      ? '#56335c'
      : hills?.back ?? (sunH > 0.45
        ? '#5b7ea8'
        : '#5e3c82')
    const hillFrontHex = night > 0.55
      ? '#342254'
      : hills?.front ?? (sunH > 0.45
        ? '#39627e'
        : '#382862')

    const backdropKey = `${quantizeColorKey(topHex)}|${quantizeColorKey(effectiveHor)}|${Math.round(stars * 4)}`
    if (backdropKey !== lastBackdropKey) {
      lastBackdropKey = backdropKey
      paintBackdropCanvas(backdropCanvasA, topHex, effectiveHor, stars, 0)
      paintBackdropCanvas(backdropCanvasB, topHex, effectiveHor, stars, 1)
      backdropTexA.needsUpdate = true
      backdropTexB.needsUpdate = true
    }

    const hillsKey = `${quantizeColorKey(hillBackHex)}|${quantizeColorKey(hillFrontHex)}`
    if (hillsKey !== lastHillsKey) {
      lastHillsKey = hillsKey
      paintHillFlatCanvas(hillBack.canvasA, hillBackHex, 1.3, 13, false, 0)
      paintHillFlatCanvas(hillBack.canvasB, hillBackHex, 1.3, 13, false, 1)
      hillBack.texA.needsUpdate = true
      hillBack.texB.needsUpdate = true
      paintHillFlatCanvas(hillFront.canvasA, hillFrontHex, 3.7, 9, true, 0)
      paintHillFlatCanvas(hillFront.canvasB, hillFrontHex, 3.7, 9, true, 1)
      hillFront.texA.needsUpdate = true
      hillFront.texB.needsUpdate = true
    }

    // Parallax offset of hills as hero moves East/West across the map
    const px = -state.focusX
    hillBack.mesh.position.x = px * 0.08
    hillFront.mesh.position.x = px * 0.15

    // Twin distant cassette reels turning behind the stuck dusk on Side B
    const reelAlpha = showReels ? Math.max(0, (sideB - 0.15) / 0.85) * 0.56 : 0
    const reelsVis = reelAlpha > 0.02
    skyReelLeft.visible = skyReelRight.visible = reelsVis
    if (reelsVis) {
      skyReelMat.opacity = reelAlpha
      // Quantized 12-step stop-motion rotation so the reels turn like a clockwork silhouette
      const stepAng = Math.floor(poseT * 2.4) * ((Math.PI * 2) / 24)
      skyReelLeft.rotation.z = -stepAng
      skyReelRight.rotation.z = -stepAng
    }

    // Cassette-ribbon night/Side-B aurora swaying gently on the 12 fps stop-motion clock
    const auroraVis = Math.max(night * 0.85, stars * 0.45, sideB * 0.96)
    auroraMat.opacity = auroraVis * (0.62 + sideB * 0.24)
    const showAurora = auroraVis > 0.08
    for (let i = 0; i < auroraMeshes.length; i++) {
      const am = auroraMeshes[i]!
      am.visible = showAurora
      if (showAurora) {
        am.position.x = auroraBaseX[i]! + ((px * 0.06) % 10)
        am.position.y = 2.22 + (i % 2) * 0.22 + Math.sin(poseT * 0.7 + i * 2.1) * 0.08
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
      if (sideB > 0.05) tmpColor.lerp(tmpColor2.set('#ff6cc8'), sideB * 0.45)
      sunMat.color.copy(tmpColor)
    } else {
      moonRig.position.x = 2.0 + Math.sin(poseT * 0.15) * 0.3
      moonRig.position.y = 1.55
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
      // (It swings a pixel at a time and never turns.)
      cl.pivot.position.x = cl.baseX + ((px * 0.05) % 8) + Math.round(Math.sin(poseT * 0.55 + cl.phase) * 1.6) / PX
      cl.mat.color.copy(tmpColor)
      cl.threadMat.opacity = lerp(0.82, 0.5, night) * (1 - (state.words ?? 0))
    }
  }

  function dispose(): void {
    terrace.dispose()
    const zeroTex = (t: THREE.Texture) => {
      const img = t.image as HTMLCanvasElement | undefined
      if (img && typeof img.width === 'number') img.width = img.height = 0
      t.dispose()
    }
    backdropGeo.dispose()
    backdropMat.dispose()
    zeroTex(backdropTexA)
    zeroTex(backdropTexB)
    auroraGeo.dispose()
    auroraMat.dispose()
    zeroTex(auroraTex)
    skyReelGeo.dispose()
    skyReelMat.dispose()
    zeroTex(skyReelTex)
    for (const o of [hillBack, hillFront]) {
      o.geo.dispose()
      o.mat.dispose()
      zeroTex(o.texA)
      zeroTex(o.texB)
    }
    sunDisc.geometry.dispose()
    sunStick.geometry.dispose()
    sunMat.dispose()
    stickMat.dispose()
    zeroTex(sunTex)
    moonDisc.geometry.dispose()
    moonThread.geometry.dispose()
    moonMat.dispose()
    moonThreadMat.dispose()
    zeroTex(moonTex)
    for (const g of cloudGeos) g.dispose()
    for (const t of cloudTextures) zeroTex(t)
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
    zeroTex(boxInteriorTex)
    zeroTex(boxDungeonTex)
    skyGroup.remove(root)
  }

  return { group: root, update, dispose }
}
