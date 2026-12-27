/**
 * What the Understory's rooms are built with. A room is flat cards standing one behind the other, a stack of card cut
 * down around it, and light: every surface is painted as it looks when lit from behind, so none of this takes the
 * stage's lamps, and the whole map draws with four small programs. Side A and Side B are in the same geometry: a card of
 * one side only dissolves, pixel by pixel, as the tape turns.
 */
import * as THREE from 'three'
import { PAPER_UNIFORMS } from '../../paperShader'
import { Pix, rgb } from './pix'

/** Which side of the tape a card is on. */
export type Side = 'A' | 'B' | null

export interface CardAt {
  /** Its left edge and its foot, in tiles from the room's north-west corner. */
  x: number
  y: number
  z: number
  /** Turned about its left edge, radians. */
  turn?: number
  /** Leaning back from its foot, radians. */
  lean?: number
  flip?: boolean
  side?: Side
  /** Hangs from its top and swings this far at its foot, px. */
  sway?: number
  phase?: number
  /** Stands where the hero can go behind it: the paper gives way round him. */
  peep?: boolean
  /** Furniture: it does not fold away with the page. */
  keep?: boolean
  /** How much of its light comes and goes, 0..1. */
  flicker?: number
  /** Several pictures of one size, shown in turn. */
  frames?: readonly Pix[]
  fps?: number
  /** Tiles to a pixel, 1/16 unless said. */
  scale?: number
}

const COMMON = /* glsl */`
uniform float uStopTime;
uniform float uSideBMix;
uniform float uDegauss;
uniform vec4 uFlipLine;
float bayer(vec2 p) {
  vec2 q = floor(mod(p, 4.0));
  vec2 h = floor(q / 2.0);
  vec2 l = mod(q, 2.0);
  float a = mod(l.x * 2.0 + l.y * 3.0, 4.0);
  float b = mod(h.x * 2.0 + h.y * 3.0, 4.0);
  return (a * 4.0 + b + 0.5) / 16.0;
}
float sideNow() {
  if (uFlipLine.w < 0.5) return uSideBMix;
  float t = smoothstep(-1.0, 1.0, (gl_FragCoord.y - uFlipLine.x) * uFlipLine.y);
  float passed = step(bayer(floor(gl_FragCoord.xy * 0.5)), t);
  return mix(1.0 - uFlipLine.z, uFlipLine.z, passed);
}
/* The past is one colour: the card goes to indigo by how bright it was, and what burns keeps most of its hue. */
vec3 tube(vec3 c) {
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  float hi = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  float burns = smoothstep(0.55, 0.85, hi) * smoothstep(0.25, 0.6, (hi - lo) / max(hi, 0.01));
  vec3 card = mix(vec3(0.04, 0.03, 0.16), vec3(0.34, 0.46, 0.92), clamp(pow(l, 0.85) * 1.35, 0.0, 1.0));
  return mix(c, mix(card, mix(c, vec3(0.45, 1.0, 0.85) * hi, 0.35), burns), sideNow());
}
/* Those who were here: two tones of phosphor with the tube's lines across. */
vec3 ghost(vec3 c, float row) {
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 p = l > 0.62 ? vec3(0.85, 1.0, 0.89) : l > 0.26 ? vec3(0.15, 0.58, 0.47) : vec3(0.05, 0.24, 0.23);
  return p * (mod(row, 2.0) < 1.0 ? 1.0 : 0.72);
}
`

const CARD_VS = /* glsl */`
uniform float uStopTime;
attribute vec4 fx;
attribute vec3 reel;
varying vec2 vUv;
varying vec2 vFx;
varying vec3 vAt;
void main() {
  vUv = uv;
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  if (reel.x > 1.0) vUv.x += floor(mod(uStopTime * reel.y + fx.y, reel.x)) * reel.z;
  vec3 p = position;
  float t = uStopTime * 1.3 + fx.y;
  p.x += fx.x * (sin(t) + 0.4 * sin(t * 2.3));
  vFx = vec2(fx.z, 1.0 - fx.w * step(0.62, fract(sin(floor(uStopTime * 9.0) * 12.9 + fx.y * 7.7) * 43.7)));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const CARD_FS = /* glsl */`
${COMMON}
uniform sampler2D map;
uniform vec2 uSize;
uniform vec2 uHero;
varying vec2 vUv;
varying vec2 vFx;
varying vec3 vAt;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) discard;
  vec2 px = floor(vUv * uSize);
  float b = bayer(px);
  float side = vFx.x > 3.5 ? vFx.x - 4.0 : vFx.x;
  if (vFx.x > 3.5 && uHero.y < vAt.z) {
    // Where the eye's line through this pixel meets the floor, from the hero's own.
    vec2 d = vec2(vAt.x, vAt.z - vAt.y * 0.75) - uHero + vec2(0.0, 0.35);
    if (smoothstep(0.75, 1.25, length(d)) < b) discard;
  }
  float sm = sideNow();
  if (side > 1.5) { if (sm <= b) discard; gl_FragColor = vec4(ghost(c.rgb, px.y) * vFx.y, 1.0); return; }
  if (side > 0.5 && sm > b) discard;
  gl_FragColor = vec4(tube(c.rgb * vFx.y) * (1.0 + uDegauss * 0.25), 1.0);
}`

/** The stack's cut edges: the colour in the vertices; `burn` is how much of it is light. */
const EDGE_VS = /* glsl */`
uniform float uStopTime;
attribute float burn;
varying vec3 vColor;
void main() {
  float beat = 0.9 + 0.1 * sin(uStopTime * 1.7 + position.x * 0.9 + position.z * 1.3);
  vColor = color * mix(1.0, beat, burn);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const EDGE_FS = /* glsl */`
${COMMON}
varying vec3 vColor;
void main() { gl_FragColor = vec4(tube(vColor) * (1.0 + uDegauss * 0.3), 1.0); }`

/** The tops of the stack: one picture for all of its sheets, each sheet showing only the pixels that are its own. */
const TOP_VS = /* glsl */`
attribute float ply;
varying vec2 vUv;
varying float vPly;
void main() { vUv = uv; vPly = ply; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const TOP_FS = /* glsl */`
${COMMON}
uniform sampler2D map;
varying vec2 vUv;
varying float vPly;
void main() {
  vec4 c = texture2D(map, vUv);
  if (abs(c.a * 255.0 - vPly) > 0.5) discard;
  gl_FragColor = vec4(tube(c.rgb) * (1.0 + uDegauss * 0.25), 1.0);
}`

/** Light on the floor and in the air: added to what is there. `fall` is how much of it a vertex has. */
const LIGHT_VS = /* glsl */`
attribute float fall;
attribute float side;
varying vec2 vUv;
varying float vFall;
varying float vSide;
varying vec3 vInk;
varying vec2 vAt;
void main() { vUv = uv; vAt = position.xy; vFall = fall; vSide = side; vInk = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const LIGHT_FS = /* glsl */`
${COMMON}
uniform sampler2D map;
uniform vec2 uSize;
uniform float uWave;
varying vec2 vUv;
varying float vFall;
varying float vSide;
void main() {
  vec2 px = floor(vUv * uSize);
  vec2 at = px;
  if (uWave > 0.0) at.x += floor(uWave * sin(px.y * 0.21 + uStopTime * 1.6) + 0.5);
  vec4 c = texture2D(map, (at + 0.5) / uSize);
  float sm = sideNow();
  float on = vSide > 1.5 ? sm : vSide > 0.5 ? 1.0 - sm : 1.0;
  float k = floor(vFall * on * 8.0 + bayer(px)) / 8.0;
  vec3 col = mix(c.rgb, vec3(0.42, 0.72, 0.95) * max(c.r, max(c.g, c.b)), sm * 0.6);
  gl_FragColor = vec4(col * k * (1.0 + uDegauss * 0.4), 1.0);
}`

/** A shaft: flat strips of light one inside the other, thinning out in dots on the way down and along both sides. */
const AIR_FS = /* glsl */`
${COMMON}
varying vec2 vUv;
varying float vFall;
varying float vSide;
varying vec3 vInk;
varying vec2 vAt;
void main() {
  float sm = sideNow();
  float on = vSide > 1.5 ? sm : vSide > 0.5 ? 1.0 - sm : 1.0;
  float k = smoothstep(0.0, 0.8, vUv.y) * smoothstep(0.0, 0.16, min(vUv.x, 1.0 - vUv.x));
  k = vFall * on * floor(k * 2.0 + bayer(floor(vAt * 16.0)) * 0.98) / 2.0;
  vec3 col = mix(vInk, vec3(0.42, 0.72, 0.95) * max(vInk.r, max(vInk.g, vInk.b)), sm * 0.6);
  gl_FragColor = vec4(col * k * (1.0 + uDegauss * 0.4), 1.0);
}`

const shared = () => ({ uStopTime: PAPER_UNIFORMS.uStopTime, uSideBMix: PAPER_UNIFORMS.uSideBMix, uDegauss: PAPER_UNIFORMS.uDegauss, uFlipLine: PAPER_UNIFORMS.uFlipLine })
const additive = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const

function pixelTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.generateMipmaps = false
  t.colorSpace = THREE.NoColorSpace
  return t
}

type V3 = readonly [number, number, number]

class Geo {
  readonly pos: number[] = []
  readonly idx: number[] = []
  readonly attr: Record<string, { size: number; data: number[] }> = {}
  constructor(attrs: Record<string, number>) { for (const [k, size] of Object.entries(attrs)) this.attr[k] = { size, data: [] } }
  quad(p: readonly [V3, V3, V3, V3], per: Record<string, readonly (readonly number[])[]>) {
    const n = this.pos.length / 3
    for (let i = 0; i < 4; i++) {
      this.pos.push(...p[i]!)
      for (const k in this.attr) this.attr[k]!.data.push(...(per[k]![per[k]!.length === 1 ? 0 : i]!))
    }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  mesh(mat: THREE.Material, name: string): THREE.Mesh | null {
    if (!this.idx.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    for (const [k, a] of Object.entries(this.attr)) g.setAttribute(k, new THREE.Float32BufferAttribute(a.data, a.size))
    g.setIndex(this.idx)
    const m = new THREE.Mesh(g, mat)
    m.name = name
    return m
  }
}

/** Where the hero stands, tiles: one for every card that gives way to him. */
export const HERO = new THREE.Vector2(-99, -99)

/** Everything one room owns on the graphics card. */
export class RoomStage {
  /** Stands and falls with the room (`understory.ts`). */
  readonly set = new THREE.Group()
  /** Always there: the stack, and the light on the floor. */
  readonly base = new THREE.Group()
  private readonly cards: Array<{ pix: readonly Pix[]; at: CardAt }> = []
  private readonly beams = new Geo({ uv: 2, fall: 1, side: 1, color: 3 })
  private readonly owned: Array<{ dispose(): void }> = []

  constructor(readonly ox: number, readonly oz: number, private readonly glow: string) {
    this.set.position.set(ox, 0, oz)
    this.base.position.set(ox, 0, oz)
  }

  card(p: Pix, at: CardAt) { this.cards.push({ pix: at.frames ?? [p], at }) }

  /** A shaft of light: from `top` tiles up, `w0` wide there, to `w1` wide on the floor at (x, z). `k` is how much. */
  beam(x: number, z: number, w0: number, w1: number, k: number, o: { top?: number; dx?: number; side?: Side; foot?: number; c?: string } = {}) {
    const top = o.top ?? 6
    const y0 = o.foot ?? 0.02
    const dx = o.dx ?? 0
    const s = o.side === 'A' ? 1 : o.side === 'B' ? 2 : 0
    const ink = rgb(o.c ?? this.glow).map(v => v / 255)
    for (let i = 0; i < 3; i++) {
      const n = 1 - i * 0.24
      this.beams.quad(
        [[x + dx - (w0 / 2) * n, top, z - 0.3], [x - (w1 / 2) * n, y0, z], [x + (w1 / 2) * n, y0, z], [x + dx + (w0 / 2) * n, top, z - 0.3]],
        { uv: [[0, 1], [0, 0], [1, 0], [1, 1]], fall: [[k / 3]], side: [[s]], color: [ink] },
      )
    }
  }

  /** Packs the cards' pictures on one sheet, each once, and stands them up. */
  finish() {
    const W = 512
    let x = 0
    let y = 0
    let row = 0
    const spots = new Map<Pix, { x: number; y: number; w: number; h: number }>()
    // Tall ones first, so that a row of the sheet wastes little.
    for (const c of [...this.cards].sort((a, b) => b.pix[0]!.h - a.pix[0]!.h)) {
      if (spots.has(c.pix[0]!)) continue
      const w = c.pix.reduce((n, p) => n + p.w, 0)
      const h = c.pix[0]!.h
      if (x + w > W) { x = 0; y += row + 1; row = 0 }
      spots.set(c.pix[0]!, { x, y, w: c.pix[0]!.w, h })
      x += w + 1
      row = Math.max(row, h)
    }
    const H = Math.max(4, Math.ceil((y + row) / 4) * 4)
    const sheet = new Pix(W, H)
    const folds = new Geo({ uv: 2, fx: 4, reel: 3 })
    const stays = new Geo({ uv: 2, fx: 4, reel: 3 })
    for (const c of this.cards) {
      const s = spots.get(c.pix[0]!)!
      c.pix.forEach((p, f) => sheet.put(p, s.x + f * s.w, s.y))
      const at = c.at
      const geo = at.keep ? stays : folds
      const k = at.scale ?? 1 / 16
      const w = s.w * k
      const h = s.h * k
      const cos = Math.cos(at.turn ?? 0)
      const sin = Math.sin(at.turn ?? 0)
      const back = Math.sin(at.lean ?? 0) * h
      const up = Math.cos(at.lean ?? 0) * h
      const e = 0.02
      const u0 = (s.x + e) / W
      const u1 = (s.x + s.w - e) / W
      const v1 = 1 - (s.y + e) / H
      const v0 = 1 - (s.y + s.h - e) / H
      const [ul, ur] = at.flip ? [u1, u0] : [u0, u1]
      const side = (at.side === 'A' ? 1 : at.side === 'B' ? 2 : 0) + (at.peep ? 4 : 0)
      const sway = (at.sway ?? 0) / 16
      const fx = (a: number) => [a, at.phase ?? 0, side, at.flicker ?? 0]
      geo.quad(
        [[at.x, at.y + up, at.z - back], [at.x, at.y, at.z], [at.x + w * cos, at.y, at.z - w * sin], [at.x + w * cos, at.y + up, at.z - w * sin - back]],
        { uv: [[ul, v1], [ul, v0], [ur, v0], [ur, v1]], fx: [fx(0), fx(sway), fx(sway), fx(0)], reel: [[c.pix.length, at.fps ?? 4, s.w / W]] },
      )
    }
    this.cards.length = 0
    const map = pixelTexture(sheet.c)
    const mat = new THREE.ShaderMaterial({ vertexShader: CARD_VS, fragmentShader: CARD_FS, uniforms: { ...shared(), map: { value: map }, uSize: { value: new THREE.Vector2(W, H) }, uHero: { value: HERO } }, side: THREE.DoubleSide })
    this.add(this.set, folds.mesh(mat, 'under-cards'))
    this.add(this.base, stays.mesh(mat, 'under-furniture'))
    this.owned.push(map, mat)

    const air = new THREE.ShaderMaterial({ vertexShader: LIGHT_VS, fragmentShader: AIR_FS, uniforms: shared(), vertexColors: true, side: THREE.DoubleSide, ...additive })
    const beams = this.beams.mesh(air, 'under-beams')
    if (beams) beams.renderOrder = 4
    this.add(this.base, beams)
    this.owned.push(air)
  }

  /** Light lying on the floor: one picture of the whole room, 16 px to a tile. */
  floor(p: Pix, w: number, h: number, wave: number, side: Side) {
    const geo = new Geo({ uv: 2, fall: 1, side: 1, color: 3 })
    geo.quad([[0, 0.012, 0], [0, 0.012, h], [w, 0.012, h], [w, 0.012, 0]], { uv: [[0, 1], [0, 0], [1, 0], [1, 1]], fall: [[1]], color: [[1, 1, 1]], side: [[side === 'A' ? 1 : side === 'B' ? 2 : 0]] })
    const map = pixelTexture(p.c)
    map.wrapS = THREE.ClampToEdgeWrapping
    const mat = new THREE.ShaderMaterial({ vertexShader: LIGHT_VS, fragmentShader: LIGHT_FS, uniforms: { ...shared(), map: { value: map }, uSize: { value: new THREE.Vector2(p.w, p.h) }, uWave: { value: wave } }, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...additive })
    const m = geo.mesh(mat, 'under-floorlight')
    if (m) m.renderOrder = 1
    this.add(this.base, m)
    this.owned.push(map, mat)
  }

  add(to: THREE.Group, m: THREE.Mesh | null) {
    if (!m) return
    m.castShadow = false
    m.receiveShadow = false
    to.add(m)
    this.owned.push(m.geometry)
  }

  own(r: { dispose(): void }) { this.owned.push(r) }

  dispose() {
    this.set.removeFromParent()
    this.base.removeFromParent()
    for (const o of this.owned) o.dispose()
    this.owned.length = 0
  }
}

/** Materials the stacks of all rooms share. */
export const edgeMaterial = () => new THREE.ShaderMaterial({ vertexShader: EDGE_VS, fragmentShader: EDGE_FS, uniforms: shared(), vertexColors: true })
export const topMaterial = (map: THREE.Texture) => new THREE.ShaderMaterial({ vertexShader: TOP_VS, fragmentShader: TOP_FS, uniforms: { ...shared(), map: { value: map } } })
export { Geo }
