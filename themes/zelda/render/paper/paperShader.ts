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
  /** 0 by day/dusk, 1 at deep night. */
  uNightMix: { value: 0 },
  /** Cassette polarity: 0 = Side A (warm craft paper), 1 = Side B (Neon-CRT phosphor). */
  uSideBMix: { value: 0 },
  /** Decaying 0..1 CRT degauss pulse on Side A <-> Side B flip (0 when reducedMotion). */
  uDegauss: { value: 0 },
  /** Where the hero stands, tiles: a figure with `peep` that stands in front of him gives way round him. */
  uHero: { value: new THREE.Vector2(-99, -99) },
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

export interface CrtScreenOptions {
  map?: THREE.Texture | null
  color?: THREE.ColorRepresentation
  emissiveColor?: THREE.ColorRepresentation
  emissiveIntensity?: number
  /** Screen scanline density multiplier (default 1.0). */
  scanlineScale?: number
  /** Subtle curved-CRT corner vignette & barrel dark rim 0..1 (default 0.65). */
  curvature?: number
  /** Glossy curved-glass specular reflection streak 0..1 (default 0.55). */
  glassSheen?: number
  side?: THREE.Side
  transparent?: boolean
  opacity?: number
  vertexColors?: boolean
}

export interface CassetteTapeOptions {
  /** Base ferric-oxide tape ribbon tint (default '#24161a'). */
  color?: THREE.ColorRepresentation
  /** Iridescent cyan/magenta magnetic-coating sheen 0..1 (default 0.85). */
  iridescent?: number
  side?: THREE.Side
  transparent?: boolean
  opacity?: number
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
}

const VERT_HEADER_PATCH = /* glsl */ `
#include <common>
uniform float uStopTime;
uniform float uWobbleStrength;
uniform float uLocalWobble;
varying vec3 vPaperWorldPos;
varying vec3 vPaperWorldNormal;
float paperHash(float n) { return fract(sin(n) * 43758.5453123); }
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
uniform float uEmissiveBoost;
uniform float uSideBMix;
uniform float uDegauss;
#ifdef USE_ALPHATEST
uniform float uPeep;
uniform vec2 uHero;
float paperBayer( vec2 p ) {
  vec2 q = floor( mod( p, 4.0 ) );
  vec2 h = floor( q / 2.0 );
  vec2 l = mod( q, 2.0 );
  return ( mod( l.x * 2.0 + l.y * 3.0, 4.0 ) * 4.0 + mod( h.x * 2.0 + h.y * 3.0, 4.0 ) + 0.5 ) / 16.0;
}
#endif
varying vec3 vPaperWorldPos;
varying vec3 vPaperWorldNormal;
`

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
  vec3 floorCard = min( diffuseColor.rgb, uPaperFloor );
  paperLit = max( paperLit, floorCard ) * pGrain;

  vec3 pCore = vec3( 0.97, 0.94, 0.86 );
  if ( uCutEdge > 0.001 || uFoldCrease > 0.001 ) {
    vec3 pViewDir = normalize( vViewPosition );
    float pRimBase = 1.0 - saturate( abs( dot( normalize( normal ), pViewDir ) ) );
    float pRim = pRimBase * pRimBase * pRimBase;
    float pTopBias = uIsStandee > 0.5 ? 0.46 : smoothstep( 0.10, 0.80, pWorldN.y );
    float pEdgeMix = pRim * pTopBias * uCutEdge * 0.56;
    // Crisp fold-crease highlight along angled folded roofs & cardstock joints
    float pFold = ( 1.0 - abs( pWorldN.y - 0.55 ) * 1.65 ) * pRimBase * pRimBase;
    pEdgeMix += max( 0.0, pFold ) * uFoldCrease * 0.36;
    paperLit = mix( paperLit, mix( paperLit, pCore, 0.76 ), saturate( pEdgeMix ) );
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
      float crtLift = 1.0 + uSideBMix * 0.36 + uDegauss * 0.45;
      vec3 crtCol = emissiveOut * mix( vec3( 1.0 ), rgbMask * scan * flicker, uCrtEmissive * 0.85 ) * crtLift;
      // Soft neon halation bleed catching surrounding craft-paper tooth
      vec3 halation = totalEmissiveRadiance * ( 0.14 + 0.14 * uSideBMix ) * pGrain * uCrtEmissive;
      emissiveOut = crtCol + halation;
    } else {
      emissiveOut *= mix( 1.0, pGrain, 0.32 );
    }
  } else {
    emissiveOut *= mix( 1.0, pGrain, 0.32 );
  }

  outgoingLight = paperLit + emissiveOut;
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
  mat.customProgramCacheKey = () => 'paper-lambert-v4'
  getPaperFibreTexture()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperFibreTex = sharedFibreUniform
    shader.uniforms.uStopTime = PAPER_UNIFORMS.uStopTime
    shader.uniforms.uTime = PAPER_UNIFORMS.uTime
    shader.uniforms.uFibreStrength = PAPER_UNIFORMS.uFibreStrength
    shader.uniforms.uWobbleStrength = PAPER_UNIFORMS.uWobbleStrength
    shader.uniforms.uShadeTint = PAPER_UNIFORMS.uShadeTint
    shader.uniforms.uPaperFloor = PAPER_UNIFORMS.uPaperFloor
    shader.uniforms.uSideBMix = PAPER_UNIFORMS.uSideBMix
    shader.uniforms.uDegauss = PAPER_UNIFORMS.uDegauss
    shader.uniforms.uLocalFibre = local.uLocalFibre
    shader.uniforms.uInvFibreScale = local.uInvFibreScale
    shader.uniforms.uCutEdge = local.uCutEdge
    shader.uniforms.uFoldCrease = local.uFoldCrease
    shader.uniforms.uCrtEmissive = local.uCrtEmissive
    shader.uniforms.uLocalWobble = local.uLocalWobble
    shader.uniforms.uIsStandee = local.uIsStandee
    shader.uniforms.uEmissiveBoost = local.uEmissiveBoost
    shader.uniforms.uPeep = local.uPeep
    shader.uniforms.uHero = PAPER_UNIFORMS.uHero

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEADER_PATCH)
      .replace('#include <begin_vertex>', VERT_WOBBLE_PATCH)
      .replace('#include <worldpos_vertex>', VERT_WORLDPOS_PATCH)

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_HEADER_PATCH)
      .replace('#include <alphatest_fragment>', FRAG_PEEP_PATCH)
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
  })
  return mat
}

/**
 * Ergonomic preset for physical craft-paper 3D props (cardstock, masking tape, brass brads, vellum lamps).
 */
export function createPaperPropMaterial(options: PaperSurfaceOptions = {}): THREE.MeshLambertMaterial {
  return createPaperSurfaceMaterial({
    fibreScale: 1.9,
    fibreStrength: 1.12,
    cutEdge: 0.45,
    foldCrease: 0.42,
    ...options,
  })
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
  })
  return mat
}

/**
 * Create a dedicated glowing Neon-CRT phosphor glass screen material for 3D monitors,
 * Side-B phosphor wireframe blocks (`◇`), oscilloscopes, and arcade bezels:
 * curved-glass barrel vignette, crisp scanlines, RGB phosphor triad shimmer,
 * glossy curved-glass specular reflection streak, and Side-B/degauss pulse boost.
 */
export function createCrtScreenMaterial(options: CrtScreenOptions = {}): THREE.MeshLambertMaterial {
  if (options.map) configurePixelTexture(options.map)

  const mat = new THREE.MeshLambertMaterial({
    map: options.map ?? null,
    color: options.color ?? '#22384c',
    emissive: options.emissiveColor ?? options.color ?? '#3ff0ff',
    emissiveMap: options.map ?? null,
    emissiveIntensity: options.emissiveIntensity ?? 1.05,
    side: options.side ?? THREE.FrontSide,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    vertexColors: options.vertexColors ?? false,
  })

  const uScanScale = { value: options.scanlineScale ?? 1.0 }
  const uCurvature = { value: options.curvature ?? 0.65 }
  const uGlassSheen = { value: options.glassSheen ?? 0.55 }
  mat.userData.crtUniforms = { uScanScale, uCurvature, uGlassSheen }
  mat.customProgramCacheKey = () => 'paper-crt-screen-v1'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = PAPER_UNIFORMS.uTime
    shader.uniforms.uSideBMix = PAPER_UNIFORMS.uSideBMix
    shader.uniforms.uDegauss = PAPER_UNIFORMS.uDegauss
    shader.uniforms.uScanScale = uScanScale
    shader.uniforms.uCurvature = uCurvature
    shader.uniforms.uGlassSheen = uGlassSheen

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vCrtUv;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
vCrtUv = uv;`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uSideBMix;
uniform float uDegauss;
uniform float uScanScale;
uniform float uCurvature;
uniform float uGlassSheen;
varying vec2 vCrtUv;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef USE_COLOR
  totalEmissiveRadiance *= vColor.rgb;
#endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec2 cPos = vCrtUv * 2.0 - 1.0;
  // Curved-CRT barrel corner vignette
  float r2 = dot( cPos, cPos );
  float barrel = 1.0 - smoothstep( 0.55, 1.48, r2 ) * uCurvature * 0.62;
  // Crisp horizontal scanlines + subtle vertical roll bar
  float scan = 0.78 + 0.22 * sin( ( vCrtUv.y * 56.0 * uScanScale + gl_FragCoord.y * 0.45 ) * 3.1415926 );
  float roll = 0.94 + 0.06 * sin( vCrtUv.y * 6.28318 - uTime * 2.6 );
  // RGB aperture-grille triad shimmer
  float triad = gl_FragCoord.x * 2.0943951;
  vec3 mask = vec3(
    0.94 + 0.08 * sin( triad ),
    0.94 + 0.08 * sin( triad + 2.0943951 ),
    0.94 + 0.08 * sin( triad + 4.1887902 )
  );
  // Subtle curved-glass diagonal specular streak
  vec3 vDir = normalize( vViewPosition );
  float fresnel = pow( 1.0 - saturate( abs( dot( normalize( normal ), vDir ) ) ), 2.2 );
  float streak = smoothstep( 0.42, 0.82, 1.0 - abs( cPos.x * 0.72 + cPos.y * 0.65 - 0.35 ) ) * 0.22;
  vec3 glass = vec3( 0.88, 0.96, 1.0 ) * ( fresnel * 0.32 + streak ) * uGlassSheen;

  // Degauss chromatic wave on cassette flip
  float degaussWave = uDegauss * ( 0.35 + 0.25 * sin( vCrtUv.y * 18.0 + uTime * 35.0 ) );
  vec3 phosphor = outgoingLight * mask * scan * roll * barrel * ( 1.0 + uSideBMix * 0.42 + degaussWave );
  outgoingLight = phosphor + glass;
}
#include <opaque_fragment>`,
      )
  }
  return mat
}

/**
 * Create a glossy dark ferric-oxide analog magnetic cassette-tape material (`kassett-bånd`)
 * with subtle view-angle cyan/magenta iridescent sheen catching stage lights and Side-B polarity.
 */
export function createCassetteTapeMaterial(options: CassetteTapeOptions = {}): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({
    color: options.color ?? '#24161a',
    side: options.side ?? THREE.DoubleSide,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
  })

  const uIridescent = { value: options.iridescent ?? 0.85 }
  mat.userData.tapeUniforms = { uIridescent }
  mat.customProgramCacheKey = () => 'paper-cassette-tape-v1'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = PAPER_UNIFORMS.uTime
    shader.uniforms.uSideBMix = PAPER_UNIFORMS.uSideBMix
    shader.uniforms.uDegauss = PAPER_UNIFORMS.uDegauss
    shader.uniforms.uIridescent = uIridescent

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vTapeWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 tapeWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  tapeWp = instanceMatrix * tapeWp;
#endif
vTapeWorldPos = ( modelMatrix * tapeWp ).xyz;`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uSideBMix;
uniform float uDegauss;
uniform float uIridescent;
varying vec3 vTapeWorldPos;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 vDir = normalize( vViewPosition );
  float ndv = saturate( abs( dot( normalize( normal ), vDir ) ) );
  float sheen = pow( 1.0 - ndv, 1.8 );
  float band = 0.5 + 0.5 * sin( vTapeWorldPos.x * 3.4 + vTapeWorldPos.z * 2.9 + uTime * 2.2 );
  vec3 irid = mix( vec3( 0.22, 0.92, 1.0 ), vec3( 1.0, 0.28, 0.72 ), band );
  float strength = uIridescent * ( 0.28 + 0.34 * uSideBMix + 0.35 * uDegauss );
  outgoingLight = outgoingLight * ( 0.82 + 0.22 * ndv ) + irid * sheen * strength;
}
#include <opaque_fragment>`,
      )
  }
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
