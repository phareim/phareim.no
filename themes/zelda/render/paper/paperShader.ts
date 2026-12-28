/**
 * Paper Theatre × Neon-CRT × Analog Cassette ("Papirklipp + CRT") craft-paper textures,
 * stop-motion & cassette-polarity clock uniforms, and Three.js WebGL2 material factories.
 *
 * Keeps phareim.no's 8-bit classic pixel art crisp (THREE.NearestFilter) while giving
 * surfaces physical rag/kraft cardstock tooth (1-tap analytic relief), fold-crease
 * highlights, cream scissor-cut rims, CRT phosphor scanline/triad emissives + halation
 * bleed, curved CRT glass screens, and iridescent ferric-oxide cassette tape ribbons.
 */
import * as THREE from 'three'

/** Craft-paper palette constants adapted from Eventyrland `papir/paper.ts` & `papir/hour.ts`. */
export const PAPER_PALETTE = {
  /** Pale craft-paper core visible along scissor-cut edges (sRGB-ish display). */
  core: [0.97, 0.94, 0.86] as const,
  coreHex: '#f7f0db',
  /** Tinted shadow card tone by day (cool blue-violet, never muddy grey). */
  shadeDay: [0.5, 0.48, 0.62] as const,
  /** Deeper plum-violet shadow card tone by night under warm wing lamps. */
  shadeNight: [0.3, 0.22, 0.52] as const,
  /** Side-B synthwave indigo-violet shadow card tone under CRT phosphor light. */
  shadeSideB: [0.32, 0.26, 0.62] as const,
  /** Minimum linear paper floor so shadowed craft paper stays coloured card, never dead black. */
  floor: [0.032, 0.027, 0.066] as const,
  /** Far stage-flat paper colour under night wing lamps (dusky rose, linear). */
  lamplit: [0.38, 0.18, 0.28] as const,
  /** Darkest sheet in the craft-paper box (linear). */
  darkest: [0.01, 0.01, 0.022] as const,
  /** Colour-snapping box dimensions. */
  values: 8,
  hues: 6,
  calm: 0.36,
  vivid: 1.12,
  /** Default stop-motion frame rate ("a film on twos"). */
  defaultPoses: 12,
} as const

/** Size of the tileable procedural craft-paper fibre texture (px). */
export const FIBRE_SIZE = 256

/** Shared uniforms updated once per frame by `updatePaperClock` / `stage.ts`. */
export const PAPER_UNIFORMS = {
  /** Stop-motion time in seconds, quantized to `poses` fps (0 when reducedMotion). */
  uStopTime: { value: 0 },
  /** Smooth wall clock in seconds for subtle CRT phosphor shimmer & tape sheen (0 when reducedMotion). */
  uTime: { value: 0 },
  /** Global craft-paper fibre amplitude (~0.21 at default `fibre = 0.75`). */
  uFibreStrength: { value: 0.21 },
  /** Global paper-hand stop-motion wobble multiplier (0 when reducedMotion). */
  uWobbleStrength: { value: 1.0 },
  /** Current shadow card tint (blends `shadeDay` -> `shadeNight` / `shadeSideB`). */
  uShadeTint: { value: new THREE.Vector3(...PAPER_PALETTE.shadeDay) },
  /** Minimum linear craft-paper floor. */
  uPaperFloor: { value: new THREE.Vector3(...PAPER_PALETTE.floor) },
  /** In a dark room what is cut out and stands (foes above all) and what is as pale as the lip of a drop keep this much of their own colour, lit or not. */
  uPitch: { value: 0 },
  /** 0 by day/dusk, 1 at deep night. */
  uNightMix: { value: 0 },
  /** Cassette polarity: 0 = Side A (warm craft paper), 1 = Side B (Neon-CRT phosphor). */
  uSideBMix: { value: 0 },
  /** Decaying 0..1 CRT degauss pulse on Side A <-> Side B flip (0 when reducedMotion). */
  uDegauss: { value: 0 },
  /** Where the hero stands, tiles: a figure with `peep` that stands in front of him gives way round him. */
  uHero: { value: new THREE.Vector2(-99, -99) },
  /** Where the Other Side leaks in (`hiss.ts`): how much, the size of a world pixel in the picture, and the picture's size (px). */
  uLeak: { value: new THREE.Vector4(0, 1, 1, 1) },
  /** Spatial magnetic-tape flip wipe: x = GL lineY (px from bottom), y = 1/featherPx, z = targetSide (0|1), w = active (0|1). */
  uFlipLine: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** G10 Paperwood storm bare-card strip: 0 = printed ink, 1 = bare unprinted cardstock (0 outside storms). */
  uBare: { value: 0 },
}

export interface PaperClockOptions {
  /** Stop-motion poses per second (default 12). */
  poses?: number
  /** Disable wobble & quantize motion gently when true. */
  reducedMotion?: boolean
  /** Fibre slider 0..1 (default 0.75 -> ~0.21 grain amplitude). */
  fibre?: number
  /** Wobble slider 0..2 (default 1.0). */
  wobble?: number
  /** Night mix 0..1 (default 0). */
  night?: number
  /** Cassette polarity 0..1 (0 = Side A Paper, 1 = Side B CRT). */
  sideBMix?: number
  /** Decaying CRT degauss pulse 0..1. */
  degauss?: number
}

/**
 * Update the global stop-motion clock & paper/CRT shader uniforms for this frame.
 * Returns the quantized stop-motion time (seconds).
 */
export function updatePaperClock(timeSec: number, opts: PaperClockOptions = {}): number {
  const poses = Math.max(1, opts.poses ?? PAPER_PALETTE.defaultPoses)
  const reduced = !!opts.reducedMotion
  const stopTime = reduced ? 0 : Math.floor(timeSec * poses) / poses
  const fibreParam = opts.fibre ?? 0.75
  const wobbleParam = opts.wobble ?? 1.0
  const night = Math.max(0, Math.min(1, opts.night ?? 0))
  const sideB = Math.max(0, Math.min(1, opts.sideBMix ?? 0))
  const degauss = reduced ? 0 : Math.max(0, Math.min(1, opts.degauss ?? 0))

  PAPER_UNIFORMS.uStopTime.value = stopTime
  PAPER_UNIFORMS.uTime.value = reduced ? 0 : timeSec
  PAPER_UNIFORMS.uFibreStrength.value = Math.max(0, fibreParam) * 0.28
  PAPER_UNIFORMS.uWobbleStrength.value = reduced ? 0 : Math.max(0, wobbleParam)
  PAPER_UNIFORMS.uNightMix.value = night
  PAPER_UNIFORMS.uSideBMix.value = sideB
  PAPER_UNIFORMS.uDegauss.value = degauss

  const sd = PAPER_PALETTE.shadeDay
  const sn = PAPER_PALETTE.shadeNight
  const sb = PAPER_PALETTE.shadeSideB
  const nr = sd[0] + (sn[0] - sd[0]) * night
  const ng = sd[1] + (sn[1] - sd[1]) * night
  const nb = sd[2] + (sn[2] - sd[2]) * night
  PAPER_UNIFORMS.uShadeTint.value.set(
    nr + (sb[0] - nr) * sideB * 0.6,
    ng + (sb[1] - ng) * sideB * 0.6,
    nb + (sb[2] - nb) * sideB * 0.6,
  )
  return stopTime
}

/**
 * Deterministic tileable rag/kraft craft-paper fibre field (single-channel bytes, 128 = neutral).
 * Ported from Eventyrland `papir/paper.ts`: fine tooth + directional wood-pulp fibres + kraft flecks.
 */
export function fibreBytes(size: number = FIBRE_SIZE): Uint8Array {
  let seed = 0x9e3779b9
  const rnd = () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  const v = new Float32Array(size * size)
  // Fine rag-paper tooth
  for (let i = 0; i < v.length; i++) v[i] = (rnd() - 0.5) * 0.28
  // Subtle laid/ribbed paper grain bands
  for (let y = 0; y < size; y++) {
    const rib = Math.sin((y / size) * Math.PI * 2 * 32) * 0.045
    const rowOff = y * size
    for (let x = 0; x < size; x++) v[rowOff + x]! += rib
  }
  // Directional wood-pulp fibres
  const fibres = Math.round((size * size) / 26)
  for (let n = 0; n < fibres; n++) {
    // 88% aligned roughly with paper grain; 12% cross-fibres.
    const a = rnd() < 0.88 ? (rnd() - 0.5) * 1.0 : rnd() * Math.PI
    const len = 5 + rnd() * rnd() * 36
    const tone = (rnd() < 0.5 ? -1 : 1) * (0.28 + rnd() * 0.54)
    let x = rnd() * size
    let y = rnd() * size
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    for (let t = 0; t < len; t++) {
      const k = tone * Math.sin((t / len) * Math.PI)
      const fy = y - Math.floor(y)
      const xi = ((Math.floor(x) % size) + size) % size
      const y0 = ((Math.floor(y) % size) + size) % size
      const y1 = (y0 + 1) % size
      v[y0 * size + xi]! += k * (1 - fy)
      v[y1 * size + xi]! += k * fy
      x += dx
      y += dy
    }
  }
  // Tiny dark kraft pulp flecks (authentic recycled cardstock character)
  const flecks = Math.round((size * size) / 380)
  for (let f = 0; f < flecks; f++) {
    const fx = Math.floor(rnd() * size)
    const fy = Math.floor(rnd() * size)
    v[fy * size + fx]! -= 0.42 + rnd() * 0.35
  }
  const out = new Uint8Array(size * size)
  for (let i = 0; i < v.length; i++) {
    out[i] = Math.max(0, Math.min(255, Math.round(128 + v[i]! * 116)))
  }
  return out
}

let cachedFibreBytes: Uint8Array | null = null
let cachedFibreTex: THREE.DataTexture | null = null
let cachedBumpTex: THREE.DataTexture | null = null
const sharedFibreUniform: { value: THREE.DataTexture | null } = { value: null }

function getCachedFibreBytes(): Uint8Array {
  if (!cachedFibreBytes) cachedFibreBytes = fibreBytes(FIBRE_SIZE)
  return cachedFibreBytes
}

/**
 * Lazy singleton tileable rag/kraft fibre + precomputed 1-tap relief DataTexture (RGBA):
 *   R = fibre grain + kraft flecks
 *   G = dFibre/du horizontal slope (128 = flat)
 *   B = dFibre/dv vertical slope (128 = flat)
 *   A = subtle deckle tooth mask
 */
export function getPaperFibreTexture(): THREE.DataTexture {
  if (cachedFibreTex) return cachedFibreTex
  const s = FIBRE_SIZE
  const bytes = getCachedFibreBytes()
  const rgba = new Uint8Array(s * s * 4)
  for (let y = 0; y < s; y++) {
    const ym = (y - 1 + s) % s
    const yp = (y + 1) % s
    const row = y * s
    for (let x = 0; x < s; x++) {
      const xm = (x - 1 + s) % s
      const xp = (x + 1) % s
      const idx = row + x
      const v = bytes[idx]!
      const du = (bytes[row + xp]! - bytes[row + xm]!) * 0.65
      const dv = (bytes[yp * s + x]! - bytes[ym * s + x]!) * 0.65
      const o = idx * 4
      rgba[o] = v
      rgba[o + 1] = Math.max(0, Math.min(255, Math.round(128 + du)))
      rgba[o + 2] = Math.max(0, Math.min(255, Math.round(128 + dv)))
      rgba[o + 3] = Math.max(0, Math.min(255, Math.round(128 + (v - 128) * 0.55)))
    }
  }
  const tex = new THREE.DataTexture(rgba, s, s, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  cachedFibreTex = tex
  sharedFibreUniform.value = tex
  return tex
}

/** Lazy singleton subtle craft-paper bump/roughness DataTexture (only allocated if explicitly requested). */
export function getPaperBumpTexture(): THREE.DataTexture {
  if (cachedBumpTex) return cachedBumpTex
  const bytes = getCachedFibreBytes()
  const rgba = new Uint8Array(FIBRE_SIZE * FIBRE_SIZE * 4)
  for (let i = 0; i < bytes.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(128 + (bytes[i]! - 128) * 0.7)))
    const o = i * 4
    rgba[o] = v
    rgba[o + 1] = v
    rgba[o + 2] = v
    rgba[o + 3] = 255
  }
  const tex = new THREE.DataTexture(rgba, FIBRE_SIZE, FIBRE_SIZE, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  cachedBumpTex = tex
  return tex
}

/** Release cached GPU fibre/bump textures on full view disposal. */
export function disposePaperTextures(): void {
  if (cachedFibreTex) {
    cachedFibreTex.dispose()
    cachedFibreTex = null
    sharedFibreUniform.value = null
  }
  if (cachedBumpTex) {
    cachedBumpTex.dispose()
    cachedBumpTex = null
  }
}

/** Configure any 8-bit classic pixel-art CanvasTexture/DataTexture for razor-sharp pixel fidelity. */
export function configurePixelTexture<T extends THREE.Texture>(tex: T): T {
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** A picture in inks ('#rrggbb', or '#rrggbbaa' for a thin one), `w` pixels to a row from the top (null: cut away), as a texture. Plain bytes, no canvas: nothing a phone could empty. */
export function inkTexture(px: ReadonlyArray<string | null | undefined>, w: number): THREE.DataTexture {
  const h = Math.ceil(px.length / w)
  const bytes = new Uint8Array(w * h * 4)
  px.forEach((ink, i) => {
    if (!ink) return
    const v = parseInt(ink.slice(1, 7), 16)
    // (The first row of the bytes is v = 0, the foot of the picture.)
    const o = ((h - 1 - Math.floor(i / w)) * w + (i % w)) * 4
    bytes[o] = v >> 16
    bytes[o + 1] = (v >> 8) & 255
    bytes[o + 2] = v & 255
    bytes[o + 3] = ink.length > 7 ? parseInt(ink.slice(7), 16) : 255
  })
  return configurePixelTexture(new THREE.DataTexture(bytes, w, h, THREE.RGBAFormat))
}

export interface PaperSurfaceOptions {
  map?: THREE.Texture | null
  color?: THREE.ColorRepresentation
  emissive?: THREE.ColorRepresentation
  emissiveMap?: THREE.Texture | null
  emissiveIntensity?: number
  alphaTest?: number
  transparent?: boolean
  opacity?: number
  side?: THREE.Side
  vertexColors?: boolean
  /** World tiles per craft-paper fibre repeat (default 2.4). */
  fibreScale?: number
  /** Local fibre & analytic tooth relief strength multiplier (default 1.0). */
  fibreStrength?: number
  /** Cream scissor-cut edge highlight strength 0..1 (default 0.38). */
  cutEdge?: number
  /** Fold-crease highlight intensity 0..1 on angled planes & roof folds (default 0.32). */
  foldCrease?: number
  /** CRT phosphor scanline/triad/halation treatment on emissive pixels 0..1 (default 0.85 if emissiveMap else 0). */
  crtEmissive?: number
  /** Stop-motion hand-wobble multiplier (default 0 for static terrain/buildings). */
  wobble?: number
  /** Extra emissive glow multiplier for lit gel/CRT cutouts (default 1.0). */
  emissiveBoost?: number
  polygonOffset?: boolean
  polygonOffsetFactor?: number
  polygonOffsetUnits?: number
  depthWrite?: boolean
  /** Bump depth for optional hardware bump map (default 0; 1-tap analytic relief is always active). */
  bumpScale?: number
}

export interface PaperStandeeOptions {
  map: THREE.Texture
  color?: THREE.ColorRepresentation
  emissiveMap?: THREE.Texture | null
  emissive?: THREE.ColorRepresentation
  emissiveIntensity?: number
  alphaTest?: number
  /** World tiles per fibre repeat (default 1.6). */
  fibreScale?: number
  /** Local fibre & tooth relief strength multiplier (default 0.9). */
  fibreStrength?: number
  /** Scissor-cut cream paper rim highlight 0..1 (default 0.48). */
  cutEdge?: number
  /** Subtle crease sheen 0..1 (default 0.18). */
  foldCrease?: number
  /** CRT phosphor scanline/triad/halation treatment on emissive pixels 0..1 (default 0.9 if emissiveMap else 0). */
  crtEmissive?: number
  /** Stop-motion wobble multiplier (default 1.0). */
  wobble?: number
  /** Extra emissive boost for glowing screens / flames / neon signs (default 1.15). */
  emissiveBoost?: number
  /** So tall that it opens round the hero when he stands behind it. */
  peep?: boolean
  side?: THREE.Side
}

interface PaperLocalUniforms {
  uLocalFibre: { value: number }
  uInvFibreScale: { value: number }
  uCutEdge: { value: number }
  uFoldCrease: { value: number }
  uCrtEmissive: { value: number }
  uLocalWobble: { value: number }
  uIsStandee: { value: number }
  uEmissiveBoost: { value: number }
  uPeep: { value: number }
  uWaveOff: { value: THREE.Vector2 }
}

const VERT_HEADER_PATCH = /* glsl */ `
#include <common>
uniform float uStopTime;
uniform float uWobbleStrength;
uniform float uLocalWobble;
uniform vec2 uWaveOff;
varying vec3 vPaperWorldPos;
varying vec3 vPaperWorldNormal;
float paperHash(float n) { return fract(sin(n) * 43758.5453123); }
`

const VERT_UV_WAVE_PATCH = /* glsl */ `
#include <uv_vertex>
#ifdef USE_MAP
if (uWaveOff.x != 0.0 || uWaveOff.y != 0.0) {
  vMapUv.x += vMapUv.y > 0.505 ? uWaveOff.x : uWaveOff.y;
}
#endif
`

const VERT_WOBBLE_PATCH = /* glsl */ `
#include <begin_vertex>
if (uLocalWobble > 0.0 && uWobbleStrength > 0.0) {
  vec4 pAnchor = vec4(0.0, 0.0, 0.0, 1.0);
  #ifdef USE_INSTANCING
    pAnchor = instanceMatrix * pAnchor;
  #endif
  pAnchor = modelMatrix * pAnchor;
  float pSeed = uStopTime * 31.7 + pAnchor.x * 13.7 + pAnchor.z * 29.3 + pAnchor.y * 7.1;
  transformed.x += (paperHash(pSeed) - 0.5) * 0.032 * uWobbleStrength * uLocalWobble;
  transformed.y += (paperHash(pSeed + 17.3) - 0.5) * 0.022 * uWobbleStrength * uLocalWobble;
}
`

const VERT_WORLDPOS_PATCH = /* glsl */ `
#include <worldpos_vertex>
vec4 paperWp = vec4(transformed, 1.0);
vec3 paperWn = objectNormal;
#ifdef USE_INSTANCING
  paperWp = instanceMatrix * paperWp;
  paperWn = mat3(instanceMatrix) * paperWn;
#endif
paperWp = modelMatrix * paperWp;
vPaperWorldPos = paperWp.xyz;
vPaperWorldNormal = normalize(mat3(modelMatrix) * paperWn);
`

const FRAG_HEADER_PATCH = /* glsl */ `
#include <common>
uniform sampler2D uPaperFibreTex;
uniform float uTime;
uniform float uFibreStrength;
uniform float uLocalFibre;
uniform float uInvFibreScale;
uniform float uCutEdge;
uniform float uFoldCrease;
uniform float uCrtEmissive;
uniform float uIsStandee;
uniform vec3 uShadeTint;
uniform vec3 uPaperFloor;
uniform float uPitch;
uniform float uEmissiveBoost;
uniform float uSideBMix;
uniform float uDegauss;
uniform vec4 uLeak;
uniform vec4 uFlipLine;
uniform float uBare;
#ifdef USE_ALPHATEST
uniform float uPeep;
uniform vec2 uHero;
#endif
float paperBayer( vec2 p ) {
  vec2 q = floor( mod( p, 4.0 ) );
  vec2 h = floor( q / 2.0 );
  vec2 l = mod( q, 2.0 );
  return ( mod( l.x * 2.0 + l.y * 3.0, 4.0 ) * 4.0 + mod( h.x * 2.0 + h.y * 3.0, 4.0 ) + 0.5 ) / 16.0;
}
/** Screen-space magnetic-tape wipe mix: 0 = Side A craft paper, 1 = Side B CRT phosphor, Bayer-dithered across uFlipLine. */
float paperSideMix() {
  if ( uFlipLine.w < 0.5 ) return uSideBMix;
  float t = smoothstep( -1.0, 1.0, ( gl_FragCoord.y - uFlipLine.x ) * uFlipLine.y );
  float passed = step( paperBayer( floor( gl_FragCoord.xy * 0.5 ) ), t );
  return mix( 1.0 - uFlipLine.z, uFlipLine.z, passed );
}
varying vec3 vPaperWorldPos;
varying vec3 vPaperWorldNormal;
/** A lamp's light falls off in flat steps, with dots on the world's own pixels between one step and the next. (On what walks it stays even: dots would crawl over it.) */
float paperLamp( float f ) {
  if ( uIsStandee > 0.5 ) return f;
  if ( f < 0.02 ) return 0.0;
  vec3 n = abs( vPaperWorldNormal );
  vec2 at = n.y >= max( n.x, n.z ) ? vPaperWorldPos.xz : n.x >= n.z ? vPaperWorldPos.zy : vPaperWorldPos.xy;
  float s = log2( f ) / 1.4;
  float k = floor( s );
  return exp2( ( k + 0.5 + step( paperBayer( floor( at * 16.0 ) ), smoothstep( 0.45, 1.0, s - k ) ) - 0.3 ) * 1.4 );
}
`

// P4 #3: skip dead (all-zero colour) or out-of-range point lights before `sqrt`/`normalize`/`paperLamp`,
// keeping all 6 slots compiled so Three never rebuilds shaders while saving fragment ALU on mobile GPUs.
const POINT_LIGHT_SKIP = /* glsl */ `\tvoid getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
\t\tif ( dot( pointLight.color, pointLight.color ) <= 0.0 ) {
\t\t\tlight.color = vec3( 0.0 );
\t\t\tlight.visible = false;
\t\t\treturn;
\t\t}
\t\tvec3 lVector = pointLight.position - geometryPosition;
\t\tfloat distSq = dot( lVector, lVector );
\t\tif ( pointLight.distance > 0.0 && distSq >= pointLight.distance * pointLight.distance ) {
\t\t\tlight.color = vec3( 0.0 );
\t\t\tlight.visible = false;
\t\t\treturn;
\t\t}
\t\tfloat lightDistance = sqrt( distSq );
\t\tlight.direction = lVector / max( lightDistance, 1e-5 );
\t\tlight.color = pointLight.color;
\t\tlight.color *= paperLamp( getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay ) );
\t\tlight.visible = ( light.color != vec3( 0.0 ) );
\t}`

const LAMPS_STEPPED = THREE.ShaderChunk.lights_pars_begin.replace(
  /[\t ]*void getPointLightInfo[\s\S]*?\n[\t ]*\}/,
  POINT_LIGHT_SKIP,
)

/**
 * Replaces Three.js's default smooth Lambert direct lighting with Eventyrland `papir`'s
 * two-tone stepped matte craft-paper diffuse terminator (`base ~ 0.84`, crisp `t1 ~ 0.06`, zero shine).
 */
const FRAG_LAMBERT_STEPPED = /* glsl */ `
varying vec3 vViewPosition;
struct LambertMaterial {
  vec3 diffuseColor;
  float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float rawNL = dot( geometryNormal, directLight.direction );
  float nl = uIsStandee > 0.5 ? max( rawNL, 0.32 ) : rawNL;
  float stepped = mix( 0.14, 0.88, smoothstep( 0.02, 0.11, nl ) );
  vec3 irradiance = stepped * directLight.color;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`

const FRAG_FINISH_PATCH = /* glsl */ `
{
  vec3 pWorldN = normalize( vPaperWorldNormal );
  vec3 pAbsN = abs( pWorldN );
  vec2 pFibreUV = pAbsN.y >= max( pAbsN.x, pAbsN.z )
    ? vPaperWorldPos.xz
    : ( pAbsN.x >= pAbsN.z ? vPaperWorldPos.zy : vPaperWorldPos.xy );
  // Single texture tap carries both rag/kraft fibre grain (R) and precomputed relief slopes (G, B)
  vec4 pTex = texture2D( uPaperFibreTex, pFibreUV * uInvFibreScale );
  float pFibreAmp = uFibreStrength * uLocalFibre;
  float pRelief = dot( pTex.gb - 0.5, vec2( 0.76, 0.76 ) ) * pFibreAmp * 1.48;
  float pGrain = 1.0 + ( pTex.r - 0.5 ) * pFibreAmp * 1.15 + pRelief;

  float directLum = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float litMix = smoothstep( 0.02, 0.18, directLum );
  vec3 basePaper = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  vec3 shadowCard = basePaper * mix( vec3( 1.0 ), uShadeTint * 1.48, 0.42 );
  vec3 paperLit = mix( shadowCard, basePaper, litMix );
  vec3 floorCard = max( min( diffuseColor.rgb, uPaperFloor ), diffuseColor.rgb * uPitch * max( uIsStandee, step( 0.36, diffuseColor.g ) ) );
  paperLit = max( paperLit, floorCard ) * pGrain;

  float pSide = paperSideMix();
  vec3 pCore = mix( vec3( 0.97, 0.94, 0.86 ), vec3( 0.38, 0.96, 0.90 ), pSide * 0.85 );
  if ( pSide > 0.001 ) {
    // Side B ("then"): shift matte craft paper into deeper magnetic-tape indigo & phosphor dusk while keeping contrast crisp.
    float pLum = dot( paperLit, vec3( 0.299, 0.587, 0.114 ) );
    if ( uIsStandee < 0.5 ) {
      vec3 tapeInk = mix( vec3( 0.045, 0.032, 0.145 ) * ( 1.0 - 2.4 * uPitch ), vec3( 0.26, 0.32, 0.72 ), smoothstep( 0.02, 0.78, pLum ) );
      float scanB = 0.94 + 0.06 * sin( gl_FragCoord.y * 1.5707963 );
      paperLit = mix( paperLit, mix( tapeInk, paperLit * vec3( 0.58, 0.64, 1.08 ), 0.44 ) * scanB, pSide * 0.82 );
      // The lines that keep the land's shape in the dark take the woods' phosphor: the pixels the ground's print half
      // lets through (phosphorLine, atlas8bit.ts), and the cream of a cut edge where its sheet asks for it (uCrtEmissive).
      #ifndef USE_ALPHATEST
        #ifdef USE_COLOR
          float pLine = step( 0.4, vColor.b ) * uCrtEmissive;
        #else
          float pLine = step( diffuseColor.a, 0.75 );
        #endif
        paperLit = mix( paperLit, vec3( 0.045, 0.30, 0.34 ) * ( 0.7 + pLum ), pLine * pSide );
      #endif
    } else {
      // Standees keep full silhouette clarity with a cool CRT phosphor balance so they sit naturally in Side B.
      paperLit = mix( paperLit, paperLit * vec3( 0.84, 0.90, 1.14 ) + vec3( 0.015, 0.022, 0.055 ) * pLum, pSide * 0.65 );
    }
  }
  if ( uCutEdge > 0.001 || uFoldCrease > 0.001 ) {
    vec3 pViewDir = normalize( vViewPosition );
    float pRimBase = 1.0 - saturate( abs( dot( normalize( normal ), pViewDir ) ) );
    float pRim = pRimBase * pRimBase * pRimBase;
    float pTopBias = uIsStandee > 0.5 ? 0.46 : smoothstep( 0.10, 0.80, pWorldN.y );
    float pEdgeMix = pRim * pTopBias * uCutEdge * ( 0.56 + pSide * 0.32 + uDegauss * 0.35 );
    // Crisp fold-crease highlight along angled folded roofs & cardstock joints
    float pFold = ( 1.0 - abs( pWorldN.y - 0.55 ) * 1.65 ) * pRimBase * pRimBase;
    pEdgeMix += max( 0.0, pFold ) * uFoldCrease * ( 0.36 + pSide * 0.22 );
    paperLit = mix( paperLit, mix( paperLit, pCore, 0.76 + pSide * 0.18 ), saturate( pEdgeMix ) );
  }

  // Neon-CRT phosphor emissive path: crisp scanlines, RGB triad shimmer, Side-B/degauss boost & halation bleed onto matte paper
  vec3 emissiveOut = totalEmissiveRadiance * uEmissiveBoost;
  if ( uCrtEmissive > 0.001 ) {
    float emLum = dot( totalEmissiveRadiance, vec3( 0.299, 0.587, 0.114 ) );
    if ( emLum > 0.04 ) {
      float scan = 0.87 + 0.13 * sin( gl_FragCoord.y * 1.85 );
      float triad = gl_FragCoord.x * 2.0943951;
      vec3 rgbMask = vec3(
        0.95 + 0.06 * sin( triad ),
        0.95 + 0.06 * sin( triad + 2.0943951 ),
        0.95 + 0.06 * sin( triad + 4.1887902 )
      );
      float flicker = 0.985 + 0.015 * sin( uTime * 28.0 + vPaperWorldPos.x * 1.7 );
      float crtLift = 1.0 + pSide * 0.36 + uDegauss * 0.45;
      vec3 crtCol = emissiveOut * mix( vec3( 1.0 ), rgbMask * scan * flicker, uCrtEmissive * 0.85 ) * crtLift;
      // Soft neon halation bleed catching surrounding craft-paper tooth
      vec3 halation = totalEmissiveRadiance * ( 0.14 + 0.14 * pSide ) * pGrain * uCrtEmissive;
      emissiveOut = crtCol + halation;
    } else {
      emissiveOut *= mix( 1.0, pGrain, 0.32 );
    }
  } else {
    emissiveOut *= mix( 1.0, pGrain, 0.32 );
  }

  outgoingLight = paperLit + emissiveOut;

  // Where the Other Side leaks in, the sheets go toward ember from the picture's edges inward, a step at a time and in
  // dots between the steps. (Not what is cut out and stands: figures keep their own paper.)
  if ( uLeak.x > 0.0 && uIsStandee < 0.5 ) {
    vec2 pCell = floor( gl_FragCoord.xy / uLeak.y );
    vec2 pOut = max( vec2( 0.0 ), 1.0 - min( gl_FragCoord.xy, uLeak.zw - gl_FragCoord.xy ) / ( 0.4 * min( uLeak.z, uLeak.w ) ) );
    float pHeat = min( 0.99, length( pOut ) * uLeak.x ) * 3.0;
    pHeat = ( floor( pHeat ) + step( paperBayer( pCell ), smoothstep( 0.4, 0.9, fract( pHeat ) ) ) ) / 3.0;
    float pLum = dot( outgoingLight, vec3( 0.3, 0.5, 0.2 ) );
    outgoingLight = mix( outgoingLight, mix( vec3( 1.5, 0.26, 0.12 ), vec3( 0.92, 0.26, 1.15 ), pSide ) * ( pLum + 0.006 ), pHeat * 0.72 );
  }
}
#include <opaque_fragment>
`

/**
 * A figure so tall that the hero is lost behind it opens round him: a hole with a checkered edge, on the eye's line to
 * where he stands (about 0.6 of a tile up), only while he is the further off of the two. Only cut-out figures have it:
 * a `discard` in every sheet of the ground would cost a phone its early depth test.
 */
const FRAG_PEEP_PATCH = /* glsl */ `
#include <alphatest_fragment>
#ifdef USE_ALPHATEST
if ( uPeep > 0.5 && uHero.y < vPaperWorldPos.z + vPaperWorldPos.y * 0.21 - 0.05 ) {
  vec2 pPeep = vec2( vPaperWorldPos.x, ( vPaperWorldPos.z - vPaperWorldPos.y * 0.75 ) + 0.5 ) - uHero;
  pPeep.y *= 0.82;
  if ( smoothstep( 0.78, 1.24, length( pPeep ) ) < paperBayer( floor( vPaperWorldPos.xy * 16.0 ) ) ) discard;
}
#endif
`

function applyPaperShader(mat: THREE.MeshLambertMaterial, local: PaperLocalUniforms): void {
  mat.userData.paperUniforms = local
  mat.customProgramCacheKey = () => 'paper-lambert-v8'
  getPaperFibreTexture()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperFibreTex = sharedFibreUniform
    shader.uniforms.uStopTime = PAPER_UNIFORMS.uStopTime
    shader.uniforms.uTime = PAPER_UNIFORMS.uTime
    shader.uniforms.uFibreStrength = PAPER_UNIFORMS.uFibreStrength
    shader.uniforms.uWobbleStrength = PAPER_UNIFORMS.uWobbleStrength
    shader.uniforms.uShadeTint = PAPER_UNIFORMS.uShadeTint
    shader.uniforms.uPaperFloor = PAPER_UNIFORMS.uPaperFloor
    shader.uniforms.uPitch = PAPER_UNIFORMS.uPitch
    shader.uniforms.uSideBMix = PAPER_UNIFORMS.uSideBMix
    shader.uniforms.uDegauss = PAPER_UNIFORMS.uDegauss
    shader.uniforms.uLeak = PAPER_UNIFORMS.uLeak
    shader.uniforms.uFlipLine = PAPER_UNIFORMS.uFlipLine
    shader.uniforms.uBare = PAPER_UNIFORMS.uBare
    shader.uniforms.uLocalFibre = local.uLocalFibre
    shader.uniforms.uInvFibreScale = local.uInvFibreScale
    shader.uniforms.uCutEdge = local.uCutEdge
    shader.uniforms.uFoldCrease = local.uFoldCrease
    shader.uniforms.uCrtEmissive = local.uCrtEmissive
    shader.uniforms.uLocalWobble = local.uLocalWobble
    shader.uniforms.uIsStandee = local.uIsStandee
    shader.uniforms.uEmissiveBoost = local.uEmissiveBoost
    shader.uniforms.uPeep = local.uPeep
    shader.uniforms.uWaveOff = local.uWaveOff
    shader.uniforms.uHero = PAPER_UNIFORMS.uHero

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEADER_PATCH)
      .replace('#include <uv_vertex>', VERT_UV_WAVE_PATCH)
      .replace('#include <begin_vertex>', VERT_WOBBLE_PATCH)
      .replace('#include <worldpos_vertex>', VERT_WORLDPOS_PATCH)

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_HEADER_PATCH)
      .replace('#include <alphatest_fragment>', FRAG_PEEP_PATCH)
      .replace('#include <lights_pars_begin>', LAMPS_STEPPED)
      .replace('#include <lights_lambert_pars_fragment>', FRAG_LAMBERT_STEPPED)
      .replace('#include <opaque_fragment>', FRAG_FINISH_PATCH)
  }
}

/**
 * Create a matte craft-paper surface material for layered ground sheets,
 * folded-cardboard buildings, roofs, cliffs, room walls, and scalloped water.
 */
export function createPaperSurfaceMaterial(options: PaperSurfaceOptions = {}): THREE.MeshLambertMaterial {
  if (options.map) configurePixelTexture(options.map)
  if (options.emissiveMap) configurePixelTexture(options.emissiveMap)

  // Single-tap analytic relief in `uPaperFibreTex` replaces Three.js's 3-tap bumpMap by default.
  const bumpScale = options.bumpScale ?? 0
  const mat = new THREE.MeshLambertMaterial({
    map: options.map ?? null,
    color: options.color ?? 0xffffff,
    emissive: options.emissive ?? (options.emissiveMap ? 0xffffff : 0x000000),
    emissiveMap: options.emissiveMap ?? null,
    emissiveIntensity: options.emissiveIntensity ?? (options.emissiveMap ? 1.0 : 0.0),
    alphaTest: options.alphaTest ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    vertexColors: options.vertexColors ?? false,
    polygonOffset: options.polygonOffset ?? false,
    polygonOffsetFactor: options.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: options.polygonOffsetUnits ?? 0,
    depthWrite: options.depthWrite ?? true,
    ...(bumpScale > 0 ? { bumpMap: getPaperBumpTexture(), bumpScale } : {}),
  })

  applyPaperShader(mat, {
    uLocalFibre: { value: options.fibreStrength ?? 1.0 },
    uInvFibreScale: { value: 1 / Math.max(0.1, options.fibreScale ?? 2.4) },
    uCutEdge: { value: options.cutEdge ?? 0.38 },
    uFoldCrease: { value: options.foldCrease ?? 0.32 },
    uCrtEmissive: { value: options.crtEmissive ?? (options.emissiveMap ? 0.85 : 0.0) },
    uLocalWobble: { value: options.wobble ?? 0.0 },
    uIsStandee: { value: 0.0 },
    uEmissiveBoost: { value: options.emissiveBoost ?? 1.0 },
    uPeep: { value: 0.0 },
    uWaveOff: { value: new THREE.Vector2(0, 0) },
  })
  return mat
}

/**
 * Create a die-cut 8-bit craft-paper standee ("Papirdukke") material.
 * Preserves crisp `NearestFilter` 8-bit pixels, supports `alphaTest: 0.5` silhouette cutouts,
 * subtle stop-motion wobble, cream paper-core rim, and CRT phosphor glow on lit screens/signs.
 * Pair with `createPaperDepthMaterial(map)` on `mesh.customDepthMaterial` for exact pixel-silhouette 3D shadows.
 */
export function createPaperStandeeMaterial(options: PaperStandeeOptions): THREE.MeshLambertMaterial {
  configurePixelTexture(options.map)
  if (options.emissiveMap) configurePixelTexture(options.emissiveMap)

  const mat = new THREE.MeshLambertMaterial({
    map: options.map,
    color: options.color ?? 0xffffff,
    emissive: options.emissive ?? (options.emissiveMap ? 0xffffff : 0x000000),
    emissiveMap: options.emissiveMap ?? null,
    emissiveIntensity: options.emissiveIntensity ?? (options.emissiveMap ? 1.0 : 0.0),
    alphaTest: options.alphaTest ?? 0.5,
    transparent: false,
    side: options.side ?? THREE.DoubleSide,
  })

  applyPaperShader(mat, {
    uLocalFibre: { value: options.fibreStrength ?? 0.9 },
    uInvFibreScale: { value: 1 / Math.max(0.1, options.fibreScale ?? 1.6) },
    uCutEdge: { value: options.cutEdge ?? 0.48 },
    uFoldCrease: { value: options.foldCrease ?? 0.18 },
    uCrtEmissive: { value: options.crtEmissive ?? (options.emissiveMap ? 0.9 : 0.0) },
    uLocalWobble: { value: options.wobble ?? 1.0 },
    uIsStandee: { value: 1.0 },
    uEmissiveBoost: { value: options.emissiveBoost ?? 1.15 },
    uPeep: { value: options.peep ? 1.0 : 0.0 },
    uWaveOff: { value: new THREE.Vector2(0, 0) },
  })
  return mat
}

/**
 * Create a matching shadow-caster `MeshDepthMaterial` for alpha-cutout 8-bit paper standees
 * so their 3D directional shadows match exact die-cut pixel silhouettes and stop-motion wobble.
 */
export function createPaperDepthMaterial(
  map: THREE.Texture | null,
  alphaTest = 0.5,
  wobble = 1.0,
): THREE.MeshDepthMaterial {
  if (map) configurePixelTexture(map)
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: map ?? undefined,
    alphaTest,
  })
  if (wobble > 0) {
    const uLocalWobble = { value: wobble }
    depthMat.userData.uLocalWobble = uLocalWobble
    depthMat.customProgramCacheKey = () => 'paper-depth-wobble-v1'
    depthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uStopTime = PAPER_UNIFORMS.uStopTime
      shader.uniforms.uWobbleStrength = PAPER_UNIFORMS.uWobbleStrength
      shader.uniforms.uLocalWobble = uLocalWobble
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uStopTime;
uniform float uWobbleStrength;
uniform float uLocalWobble;
float paperHash(float n) { return fract(sin(n) * 43758.5453123); }`,
        )
        .replace('#include <begin_vertex>', VERT_WOBBLE_PATCH)
    }
  }
  return depthMat
}
