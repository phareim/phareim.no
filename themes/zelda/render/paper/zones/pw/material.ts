/**
 * How the Paperwood's inks (`inks.ts`) come to the stage: the stage's own craft-paper shader reading ink numbers and a
 * palette, as the woods do (`../../forestMaterial.ts`), in two forms.
 *
 * - `ground`: `PaperMapAtlas`'s ground quads (`two`: a second picture under the first, for Side B). The ink is looked up by where on the map a pixel is. What the game paints
 *   on the floor (a foe's word, the echo's ring, an exit) goes on the atlas's canvas as everywhere: where the canvas is
 *   no longer the colour this ink has there, the canvas is right.
 * - `card`: the landmarks (`cards.ts`). `aCard`: how unprinted (0..1), how dark (and 2 or 4 over that when it is there
 *   on one side only), how far it sways, its phase. A card
 *   between the camera and the hero opens round him, in printer's dots: nothing here ever hides him.
 *
 * An ink whose palette alpha is 0 is a hole on that side of the tape; turning the tape opens it dot by dot.
 */
import * as THREE from 'three'
import { createPaperSurfaceMaterial, PAPER_UNIFORMS } from '../../paperShader'
import { I, PW_INKS, PW_ROWS } from './inks'

const DOTS = /* glsl */ `
float pwDots(vec2 t) {
  vec2 c = floor(mod(t, 4.0));
  float a = mod(c.x + c.y, 2.0);
  vec2 h = floor(c * 0.5);
  return (a * 8.0 + mod(h.x + h.y, 2.0) * 4.0 + mod(c.x, 2.0) * 2.0 + h.x + 0.5) / 16.0;
}
`
/** `pwInk`, `pwBare`, `pwTexel` (for the dots), `pwSideMix` and `pwTint` are set; writes the colour and keeps the light for later. */
const COLOUR = /* glsl */ `
vec4 pwA = texelFetch(uPwPalette, ivec2(pwInk, pwBare ? 2 : 0), 0);
vec4 pwB = pwBare ? vec4(pwA.rgb * vec3(0.36, 0.38, 0.74), 1.0) : texelFetch(uPwPalette, ivec2(pwInk, 1), 0);
if (mix(pwA.a, pwB.a, pwSideMix) < pwDots(pwTexel) * 0.98 + 0.01) discard;
diffuseColor.rgb = mix(pwA.rgb, pwB.rgb, pwSideMix) * pwTint;
vec3 pwGlow = mix(
  pwBare ? pwA.rgb * pwA.rgb * vec3(0.2, 0.22, 0.3) : texelFetch(uPwPalette, ivec2(pwInk, 3), 0).rgb,
  texelFetch(uPwPalette, ivec2(pwInk, 4), 0).rgb * (pwBare ? 0.4 : 1.0), pwSideMix) * pwTint;
`
const LIGHT = 'totalEmissiveRadiance = pwGlow;'

const SWAY_HEAD = /* glsl */ `
attribute vec4 aCard;
uniform vec3 uPwHero;
varying vec2 vPwUv;
varying vec2 vPwCard;
varying vec3 vPwAt;
varying vec4 vPwClip;
varying vec4 vPwHero;
`
const SWAY = /* glsl */ `
#include <begin_vertex>
vPwUv = uv;
vPwCard = aCard.xy;
transformed.x += floor(sin(uStopTime * 0.9 + aCard.w * 6.283) * 2.0 + 0.5) * 0.5 * aCard.z;
`
const SWAY_END = /* glsl */ `
#include <project_vertex>
vPwAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
vPwClip = gl_Position;
vPwHero = projectionMatrix * viewMatrix * vec4(uPwHero, 1.0);
vPwHero.z = projectionMatrix[1][1];
`

export interface PwMaterials {
  readonly ground: THREE.MeshLambertMaterial
  readonly card: THREE.MeshLambertMaterial
  readonly depth: THREE.MeshDepthMaterial
  readonly palette: THREE.DataTexture
  readonly floor: THREE.DataTexture | null
  /** Where the hero stands (his middle), world. */
  readonly hero: THREE.Vector3
  dispose(): void
}

function bytesTexture(bytes: Uint8Array, w: number, h: number, rgba: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(bytes as Uint8Array<ArrayBuffer>, w, h, rgba ? THREE.RGBAFormat : THREE.RedFormat, THREE.UnsignedByteType)
  if (rgba) t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.NearestFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

export function createPwMaterials(palette: Uint8Array, atlas: { ink: Uint8Array; w: number; h: number }, ground: { ink: Uint8Array; w: number; h: number; two?: boolean; canvas: THREE.Texture } | null): PwMaterials {
  const pal = bytesTexture(palette, PW_INKS, PW_ROWS, true)
  const cards = bytesTexture(atlas.ink, atlas.w, atlas.h, false)
  const floor = ground ? bytesTexture(ground.ink, ground.w, ground.h * (ground.two ? 2 : 1), false) : null
  const hero = new THREE.Vector3(0, -99, 0)
  const uPalette = { value: pal }
  const uCards = { value: cards }
  const uHero = { value: hero }

  const lit = (m: THREE.MeshLambertMaterial, key: string, patch: (s: THREE.WebGLProgramParametersWithUniforms) => void) => {
    m.emissive.set(0xffffff)
    m.emissiveIntensity = 1
    const paper = m.onBeforeCompile
    m.customProgramCacheKey = () => key
    m.onBeforeCompile = (shader, renderer) => {
      paper.call(m, shader, renderer)
      shader.uniforms.uPwPalette = uPalette
      patch(shader)
    }
    return m
  }

  const groundMat = lit(createPaperSurfaceMaterial({ map: ground?.canvas ?? null, fibreScale: 2.8, fibreStrength: 0.8, cutEdge: 0.12, foldCrease: 0.12, crtEmissive: 0.5 }), `pw-ground-v5-${ground?.two ? 2 : 1}`, (shader) => {
    shader.uniforms.uPwFloor = { value: floor }
    shader.vertexShader = `varying vec3 vPwAt;\n${shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPwAt = (modelMatrix * vec4(transformed, 1.0)).xyz;')}`
    shader.fragmentShader = `#define PW_SIDES ${ground?.two ? 2 : 1}\n#define PW_TAPE ${I.tape0}\nuniform highp sampler2D uPwFloor;\nuniform sampler2D uPwPalette;\nvarying vec3 vPwAt;\n${DOTS}${shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
ivec2 pwSize = textureSize(uPwFloor, 0) / ivec2(1, PW_SIDES);
ivec2 pwPx = clamp(ivec2(floor(vPwAt.xz * 16.0)), ivec2(0), pwSize - 1);
int pwRaw = int(texelFetch(uPwFloor, pwPx, 0).r * 255.0 + 0.5);
bool pwOrigBare = pwRaw > 127;
int pwInk = pwRaw & 127;
vec2 pwTexel = vec2(pwPx);
bool pwBare = pwOrigBare || (uBare > 0.001 && uBare > pwDots(pwTexel));
float pwSideMix = paperSideMix();
if (PW_SIDES > 1 && pwSideMix > pwDots(pwTexel) * 0.98 + 0.01) pwInk = int(texelFetch(uPwFloor, pwPx + ivec2(0, pwSize.y), 0).r * 255.0 + 0.5);
float pwTint = 1.0;
${COLOUR}
// Tape shines: one broad band of the evening over all of it that lies in sight, violet to cyan, going with whoever looks.
if (pwInk >= PW_TAPE && pwInk < PW_TAPE + 4 && !pwBare) {
  vec2 pwTo = (pwTexel + 0.5) / 16.0 - cameraPosition.xz;
  float pwBand = pwTo.x * 0.8 + pwTo.y * 0.6 + 6.4;
  float pwLit = floor(max(0.0, 1.0 - abs(pwBand) / 3.4) * 3.2 + pwDots(pwTexel)) / 3.0;
  float pwInkLit = 0.35 + 0.3 * float(pwInk - PW_TAPE);
  vec3 pwHue = mix(vec3(0.30, 0.10, 0.52), vec3(0.06, 0.42, 0.55), step(pwDots(pwTexel + 1.0), smoothstep(-2.4, 2.4, pwBand)));
  diffuseColor.rgb += pwHue * pwLit * pwInkLit * 0.8;
  pwGlow += pwHue * pwLit * pwInkLit * 0.22;
}
vec4 pwLaid = texelFetch(map, ivec2(pwPx.x, pwSize.y - 1 - pwPx.y), 0);
vec3 pwWas = texelFetch(uPwPalette, ivec2(pwRaw & 127, pwOrigBare ? 2 : 5), 0).rgb;
if (pwLaid.a > 0.5 && any(greaterThan(abs(pwLaid.rgb - pwWas), vec3(0.012)))) { diffuseColor.rgb = pwLaid.rgb; pwGlow = pwLaid.rgb * 0.35; }
`)
      .replace('#include <emissivemap_fragment>', LIGHT)}`
  })

  const card = lit(createPaperSurfaceMaterial({ side: THREE.DoubleSide, fibreScale: 2.4, fibreStrength: 0.7, cutEdge: 0.12, foldCrease: 0.1, crtEmissive: 0.6 }), 'pw-card-v4', (shader) => {
    shader.uniforms.uPwCards = uCards
    shader.uniforms.uPwHero = uHero
    shader.vertexShader = SWAY_HEAD + shader.vertexShader.replace('#include <begin_vertex>', SWAY).replace('#include <project_vertex>', SWAY_END)
    shader.fragmentShader = `uniform highp sampler2D uPwCards;\nuniform sampler2D uPwPalette;\nvarying vec2 vPwUv;\nvarying vec2 vPwCard;\nvarying vec3 vPwAt;\nvarying vec4 vPwClip;\nvarying vec4 vPwHero;\nuniform vec3 uPwHero;\n${DOTS}${shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
int pwInk = int(texelFetch(uPwCards, ivec2(floor(vPwUv)), 0).r * 255.0 + 0.5);
if (pwInk == 0) discard;
vec2 pwTexel = floor(vPwUv);
float pwSide = floor(vPwCard.y * 0.5 + 0.001);
float pwSideMix = paperSideMix();
if (pwSide > 0.5 && (pwSide > 1.5 ? pwSideMix : 1.0 - pwSideMix) < pwDots(pwTexel) * 0.98 + 0.01) discard;
if (vPwAt.z > uPwHero.z + 0.35 && vPwAt.y > 0.3) {
  // Tiles, on the screen, from the hero's middle to here.
  vec2 pwOff = (vPwClip.xy / vPwClip.w - vPwHero.xy / vPwHero.w) * vPwHero.w / vPwHero.z;
  pwOff.x *= vPwHero.z / PW_ACROSS;
  if (smoothstep(1.75, 1.05, length(pwOff)) > pwDots(floor(gl_FragCoord.xy / 3.0))) discard;
}
bool pwBare = max(smoothstep(0.34, 0.66, vPwCard.x), uBare) > pwDots(pwTexel);
float pwTint = vPwCard.y - pwSide * 2.0;
${COLOUR}
`.replace('PW_ACROSS', 'vPwAcross'))
      .replace('#include <emissivemap_fragment>', LIGHT)}`
    // (The screen's own proportions: a second number out of the same matrix.)
    shader.vertexShader = `varying float vPwAcross;\n${shader.vertexShader.replace('vPwHero.z = projectionMatrix[1][1];', 'vPwHero.z = projectionMatrix[1][1];\nvPwAcross = projectionMatrix[0][0];')}`
    shader.fragmentShader = `varying float vPwAcross;\n${shader.fragmentShader}`
  })

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  depth.customProgramCacheKey = () => 'pw-card-depth-v2'
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uPwCards = uCards
    shader.uniforms.uStopTime = PAPER_UNIFORMS.uStopTime
    shader.uniforms.uSideBMix = PAPER_UNIFORMS.uSideBMix
    shader.uniforms.uPwHero = uHero
    shader.vertexShader = `uniform float uStopTime;\n${SWAY_HEAD}${shader.vertexShader.replace('#include <begin_vertex>', SWAY)}`
    shader.fragmentShader = `uniform highp sampler2D uPwCards;\nuniform float uSideBMix;\nvarying vec2 vPwUv;\nvarying vec2 vPwCard;\n${shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
if (texelFetch(uPwCards, ivec2(floor(vPwUv)), 0).r < 0.002) discard;
if (vPwCard.y > 1.9 && (vPwCard.y > 3.9) != (uSideBMix > 0.5)) discard;
`)}`
  }

  return {
    ground: groundMat, card, depth, palette: pal, floor, hero,
    dispose() { for (const r of [pal, cards, floor, groundMat, card, depth]) r?.dispose() },
  }
}
