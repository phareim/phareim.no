/**
 * Eventyrland-inspired "Papirklipp" (Paper Theatre) craft-paper textures,
 * stop-motion clock uniforms, and Three.js WebGL2 material factories.
 *
 * Keeps phareim.no's 8-bit classic pixel art crisp (THREE.NearestFilter) while
 * giving every surface and die-cut standee tactile craft-paper fibre grain,
 * two-tone stepped matte paper lighting, cream scissor-cut edge highlights,
 * tinted paper shadows, and 12 fps stop-motion hand wobble.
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
  /** Global craft-paper fibre amplitude (~0.20 at default `fibre = 0.75`). */
  uFibreStrength: { value: 0.2 },
  /** Global paper-hand stop-motion wobble multiplier (0 when reducedMotion). */
  uWobbleStrength: { value: 1.0 },
  /** Current shadow card tint (blends `shadeDay` -> `shadeNight`). */
  uShadeTint: { value: new THREE.Vector3(...PAPER_PALETTE.shadeDay) },
  /** Minimum linear craft-paper floor. */
  uPaperFloor: { value: new THREE.Vector3(...PAPER_PALETTE.floor) },
  /** 0 by day/dusk, 1 at deep night. */
  uNightMix: { value: 0 },
}

export interface PaperClockOptions {
  /** Stop-motion poses per second (default 12). */
  poses?: number
  /** Disable wobble & quantize motion gently when true. */
  reducedMotion?: boolean
  /** Fibre slider 0..1 (default 0.75 -> ~0.20 grain amplitude). */
  fibre?: number
  /** Wobble slider 0..2 (default 1.0). */
  wobble?: number
  /** Night mix 0..1 (default 0). */
  night?: number
}

/**
 * Update the global stop-motion clock & paper shader uniforms for this frame.
 * Returns the quantized stop-motion time (seconds).
 */
export function updatePaperClock(timeSec: number, opts: PaperClockOptions = {}): number {
  const poses = Math.max(1, opts.poses ?? PAPER_PALETTE.defaultPoses)
  const reduced = !!opts.reducedMotion
  const stopTime = reduced ? 0 : Math.floor(timeSec * poses) / poses
  const fibreParam = opts.fibre ?? 0.75
  const wobbleParam = opts.wobble ?? 1.0
  const night = Math.max(0, Math.min(1, opts.night ?? 0))

  PAPER_UNIFORMS.uStopTime.value = stopTime
  PAPER_UNIFORMS.uFibreStrength.value = Math.max(0, fibreParam) * 0.26
  PAPER_UNIFORMS.uWobbleStrength.value = reduced ? 0 : Math.max(0, wobbleParam)
  PAPER_UNIFORMS.uNightMix.value = night

  const sd = PAPER_PALETTE.shadeDay
  const sn = PAPER_PALETTE.shadeNight
  PAPER_UNIFORMS.uShadeTint.value.set(
    sd[0] + (sn[0] - sd[0]) * night,
    sd[1] + (sn[1] - sd[1]) * night,
    sd[2] + (sn[2] - sd[2]) * night,
  )
  return stopTime
}

/**
 * Deterministic tileable craft-paper fibre field (single-channel bytes, 128 = neutral).
 * Ported from Eventyrland `papir/paper.ts`: fine tooth + short directional wood-pulp fibres.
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
  for (let i = 0; i < v.length; i++) v[i] = (rnd() - 0.5) * 0.24
  const fibres = Math.round((size * size) / 28)
  for (let n = 0; n < fibres; n++) {
    // 90% aligned roughly with paper grain; 10% cross-fibres.
    const a = rnd() < 0.9 ? (rnd() - 0.5) * 1.05 : rnd() * Math.PI
    const len = 5 + rnd() * rnd() * 34
    const tone = (rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.5)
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
  const out = new Uint8Array(size * size)
  for (let i = 0; i < v.length; i++) {
    out[i] = Math.max(0, Math.min(255, Math.round(128 + v[i]! * 112)))
  }
  return out
}

/**
 * Snap a linear RGB colour to the nearest sheet in Eventyrland's craft-paper box.
 * Pure JS helper (usable in tests, sky sheets, and confetti matching).
 */
export function paperRGB(
  r: number,
  g: number,
  b: number,
  values: number = PAPER_PALETTE.values,
  hues: number = PAPER_PALETTE.hues,
  calm: number = PAPER_PALETTE.calm,
): [number, number, number] {
  const sr = Math.sqrt(Math.max(0, r))
  const sg = Math.sqrt(Math.max(0, g))
  const sb = Math.sqrt(Math.max(0, b))
  const snap = (x: number) => Math.floor(x + 0.5)
  const hue = (x: number) => Math.max(0, snap(Math.abs(x) - (0.5 - calm))) * Math.sign(x)
  const y = snap((sr * 0.25 + sg * 0.5 + sb * 0.25) * values) / values
  const co = hue((sr - sb) * PAPER_PALETTE.vivid * hues) / hues
  const cg = hue((sg - (sr + sb) * 0.5) * PAPER_PALETTE.vivid * hues) / hues
  const t = y - cg * 0.5
  const bb = t - co * 0.5
  const sq = (val: number, least: number) => Math.max(Math.max(0, val) ** 2, least)
  return [
    sq(bb + co, PAPER_PALETTE.darkest[0]),
    sq(y + cg * 0.5, PAPER_PALETTE.darkest[1]),
    sq(bb, PAPER_PALETTE.darkest[2]),
  ]
}

let cachedFibreBytes: Uint8Array | null = null
let cachedFibreTex: THREE.DataTexture | null = null
let cachedBumpTex: THREE.DataTexture | null = null
const sharedFibreUniform: { value: THREE.DataTexture | null } = { value: null }

function getCachedFibreBytes(): Uint8Array {
  if (!cachedFibreBytes) cachedFibreBytes = fibreBytes(FIBRE_SIZE)
  return cachedFibreBytes
}

/** Lazy singleton tileable craft-paper fibre DataTexture (RGBA for universal WebGL2 compatibility). */
export function getPaperFibreTexture(): THREE.DataTexture {
  if (cachedFibreTex) return cachedFibreTex
  const bytes = getCachedFibreBytes()
  const rgba = new Uint8Array(FIBRE_SIZE * FIBRE_SIZE * 4)
  for (let i = 0; i < bytes.length; i++) {
    const v = bytes[i]!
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
  cachedFibreTex = tex
  sharedFibreUniform.value = tex
  return tex
}

/** Lazy singleton subtle craft-paper bump/roughness DataTexture (derived from fibre tooth). */
export function getPaperBumpTexture(): THREE.DataTexture {
  if (cachedBumpTex) return cachedBumpTex
  const bytes = getCachedFibreBytes()
  const rgba = new Uint8Array(FIBRE_SIZE * FIBRE_SIZE * 4)
  for (let i = 0; i < bytes.length; i++) {
    // Softer tooth contrast for normal/bump perturbation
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
  /** Local fibre strength multiplier (default 1.0). */
  fibreStrength?: number
  /** Cream scissor-cut edge highlight strength 0..1 (default 0.35). */
  cutEdge?: number
  /** Stop-motion hand-wobble multiplier (default 0 for static terrain/buildings). */
  wobble?: number
  /** Extra emissive glow multiplier for lit gel cutouts (default 1.0). */
  emissiveBoost?: number
  polygonOffset?: boolean
  polygonOffsetFactor?: number
  polygonOffsetUnits?: number
  depthWrite?: boolean
  /** Bump depth for subtle paper tooth (default 0.015; 0 disables). */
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
  /** Local fibre strength multiplier (default 0.85). */
  fibreStrength?: number
  /** Scissor-cut cream paper rim highlight 0..1 (default 0.45). */
  cutEdge?: number
  /** Stop-motion wobble multiplier (default 1.0). */
  wobble?: number
  /** Extra emissive boost for glowing screens / flames / neon signs (default 1.15). */
  emissiveBoost?: number
  side?: THREE.Side
}

interface PaperLocalUniforms {
  uLocalFibre: { value: number }
  uInvFibreScale: { value: number }
  uCutEdge: { value: number }
  uLocalWobble: { value: number }
  uIsStandee: { value: number }
  uEmissiveBoost: { value: number }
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
uniform float uFibreStrength;
uniform float uLocalFibre;
uniform float uInvFibreScale;
uniform float uCutEdge;
uniform float uIsStandee;
uniform vec3 uShadeTint;
uniform vec3 uPaperFloor;
uniform float uEmissiveBoost;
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
  float pFibre = texture2D( uPaperFibreTex, pFibreUV * uInvFibreScale ).r;
  float pGrain = 1.0 + ( pFibre - 0.5 ) * uFibreStrength * uLocalFibre;

  float directLum = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
  float litMix = smoothstep( 0.02, 0.18, directLum );
  vec3 basePaper = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  vec3 shadowCard = basePaper * mix( vec3( 1.0 ), uShadeTint * 1.48, 0.36 );
  vec3 paperLit = mix( shadowCard, basePaper, litMix );
  vec3 floorCard = min( diffuseColor.rgb, uPaperFloor );
  paperLit = max( paperLit, floorCard ) * pGrain;

  if ( uCutEdge > 0.001 ) {
    vec3 pViewDir = normalize( vViewPosition );
    float pRimBase = 1.0 - saturate( abs( dot( normalize( normal ), pViewDir ) ) );
    float pRim = pRimBase * pRimBase * pRimBase;
    float pTopBias = uIsStandee > 0.5 ? 0.38 : smoothstep( 0.12, 0.82, pWorldN.y );
    vec3 pCore = vec3( 0.97, 0.94, 0.86 );
    paperLit = mix( paperLit, mix( paperLit, pCore, 0.68 ), pRim * pTopBias * uCutEdge * 0.45 );
  }

  vec3 emissiveOut = totalEmissiveRadiance * uEmissiveBoost * mix( 1.0, pGrain, 0.32 );
  outgoingLight = paperLit + emissiveOut;
}
#include <opaque_fragment>
`

function applyPaperShader(mat: THREE.MeshLambertMaterial, local: PaperLocalUniforms): void {
  mat.userData.paperUniforms = local
  mat.customProgramCacheKey = () => 'paper-lambert-v2'
  getPaperFibreTexture()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperFibreTex = sharedFibreUniform
    shader.uniforms.uStopTime = PAPER_UNIFORMS.uStopTime
    shader.uniforms.uFibreStrength = PAPER_UNIFORMS.uFibreStrength
    shader.uniforms.uWobbleStrength = PAPER_UNIFORMS.uWobbleStrength
    shader.uniforms.uShadeTint = PAPER_UNIFORMS.uShadeTint
    shader.uniforms.uPaperFloor = PAPER_UNIFORMS.uPaperFloor
    shader.uniforms.uLocalFibre = local.uLocalFibre
    shader.uniforms.uInvFibreScale = local.uInvFibreScale
    shader.uniforms.uCutEdge = local.uCutEdge
    shader.uniforms.uLocalWobble = local.uLocalWobble
    shader.uniforms.uIsStandee = local.uIsStandee
    shader.uniforms.uEmissiveBoost = local.uEmissiveBoost

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEADER_PATCH)
      .replace('#include <begin_vertex>', VERT_WOBBLE_PATCH)
      .replace('#include <worldpos_vertex>', VERT_WORLDPOS_PATCH)

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_HEADER_PATCH)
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

  // World-space `uPaperFibreTex` already provides crisp paper grain in 1 tap; skip Three.js's
  // 3-tap screen-derivative bump map unless explicitly requested via `bumpScale > 0`.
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
    uCutEdge: { value: options.cutEdge ?? 0.35 },
    uLocalWobble: { value: options.wobble ?? 0.0 },
    uIsStandee: { value: 0.0 },
    uEmissiveBoost: { value: options.emissiveBoost ?? 1.0 },
  })
  return mat
}

/**
 * Create a die-cut 8-bit craft-paper standee ("Papirdukke") material.
 * Preserves crisp `NearestFilter` 8-bit pixels, supports `alphaTest: 0.5` silhouette cutouts,
 * subtle stop-motion wobble, cream paper-core rim, and glowing emissive cutouts (arcade screens, flames).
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
    uLocalFibre: { value: options.fibreStrength ?? 0.85 },
    uInvFibreScale: { value: 1 / Math.max(0.1, options.fibreScale ?? 1.6) },
    uCutEdge: { value: options.cutEdge ?? 0.45 },
    uLocalWobble: { value: options.wobble ?? 1.0 },
    uIsStandee: { value: 1.0 },
    uEmissiveBoost: { value: options.emissiveBoost ?? 1.15 },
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
