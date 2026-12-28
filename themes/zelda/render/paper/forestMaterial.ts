/**
 * The material the paper woods are drawn with: the stage's own craft-paper shader (`paperShader.ts`), reading its
 * colour from ink numbers and a palette instead of a picture.
 *
 * - `uForestInk`: one byte a texel, the ink number (0 is a hole). `uv` is in texels, so nothing is ever filtered.
 * - `uForestPalette`: `forestPalette()`, the rows Side A, Side B, unprinted, and the light of each side.
 * - `aForest`: how unprinted the card is (0..1, set in printer's dots, never a fade), how dark this ply is, how far
 *   it sways (over 1: a falling leaf, that many tiles down), and its phase.
 */
import * as THREE from 'three'
import { INKS } from './forestInk'
import { createPaperSurfaceMaterial, PAPER_UNIFORMS } from './paperShader'

const MOVE_HEAD = /* glsl */ `
attribute vec4 aForest;
varying vec2 vForestUv;
varying vec2 vForestInk;
`

/** On the stop-motion clock: crowns lean a little, a loose leaf goes round and round on its way down. */
const MOVE = /* glsl */ `
#include <begin_vertex>
vForestUv = uv;
vForestInk = aForest.xy;
if (aForest.z > 1.0) {
  float fallT = fract(uStopTime * 0.11 + aForest.w);
  transformed.y -= fallT * aForest.z;
  transformed.x += sin(fallT * 19.0 + aForest.w * 40.0) * 0.22;
  transformed.z += fallT * 0.5;
  if (uStopTime <= 0.0 || fallT > 0.96) transformed.y -= 60.0;
} else if (aForest.z > 0.0) {
  transformed.x += floor(sin(uStopTime * 0.8 + aForest.w * 6.283) * 2.0 + 0.5) * 0.5 * aForest.z;
}
`

const INK_READ = /* glsl */ `
uniform highp sampler2D uForestInk;
uniform sampler2D uForestPalette;
varying vec2 vForestUv;
varying vec2 vForestInk;
float forestDots(vec2 t) {
  vec2 c = floor(mod(t, 4.0));
  float a = mod(c.x + c.y, 2.0);
  vec2 h = floor(c * 0.5);
  return (a * 8.0 + mod(h.x + h.y, 2.0) * 4.0 + mod(c.x, 2.0) * 2.0 + h.x + 0.5) / 16.0;
}
`

export interface ForestMaterials {
  readonly card: THREE.MeshLambertMaterial
  readonly depth: THREE.MeshDepthMaterial
  setInk(tex: THREE.DataTexture | null): void
  setPalette(bytes: Uint8Array): void
  dispose(): void
}

export function inkTexture(bytes: Uint8Array, w: number, h: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(bytes as Uint8Array<ArrayBuffer>, w, h, THREE.RedFormat, THREE.UnsignedByteType)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  return tex
}

export function createForestMaterials(): ForestMaterials {
  const uInk: { value: THREE.DataTexture | null } = { value: null }
  const uPalette: { value: THREE.DataTexture | null } = { value: null }

  const card = createPaperSurfaceMaterial({
    side: THREE.DoubleSide,
    fibreScale: 2.4,
    fibreStrength: 0.8,
    cutEdge: 0.12,
    foldCrease: 0.1,
    crtEmissive: 0.6,
  })
  // Lit by its own ink: the light comes from the palette, so the material's emissive colour only has to be there.
  card.emissive.set(0xffffff)
  card.emissiveIntensity = 1
  const paper = card.onBeforeCompile
  card.customProgramCacheKey = () => 'paper-forest-v3'
  card.onBeforeCompile = (shader, renderer) => {
    paper.call(card, shader, renderer)
    shader.uniforms.uForestInk = uInk
    shader.uniforms.uForestPalette = uPalette
    shader.vertexShader = MOVE_HEAD + shader.vertexShader.replace('#include <begin_vertex>', MOVE)
    shader.fragmentShader = INK_READ + shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
int forestInk = int(texelFetch(uForestInk, ivec2(floor(vForestUv)), 0).r * 255.0 + 0.5);
if (forestInk == 0) discard;
// The print gives out over a third of the way from ink to card, in the printer's dots, and is clean on both sides.
// G10 storm: uBare strips printed ink to bare cardstock in printer's dots (full on flash, halftone fade in reducedMotion).
bool forestBlank = max(smoothstep(0.34, 0.66, vForestInk.x), uBare) > forestDots(floor(vForestUv));
float forestSide = paperSideMix();
vec3 forestA = texelFetch(uForestPalette, ivec2(forestInk, forestBlank ? 2 : 0), 0).rgb;
vec3 forestB = forestBlank ? forestA * vec3(0.36, 0.38, 0.74) : texelFetch(uForestPalette, ivec2(forestInk, 1), 0).rgb;
diffuseColor.rgb = mix(forestA, forestB, forestSide) * vForestInk.y;
`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
{
  // Bare card throws back more of the dusk than ink does.
  vec3 forestGlowA = forestBlank ? forestA * forestA * vec3(0.2, 0.22, 0.3) : texelFetch(uForestPalette, ivec2(forestInk, 3), 0).rgb;
  vec3 forestGlowB = texelFetch(uForestPalette, ivec2(forestInk, 4), 0).rgb * (forestBlank ? 0.4 : 1.0);
  totalEmissiveRadiance = mix(forestGlowA, forestGlowB, forestSide) * vForestInk.y * vForestInk.y;
}
`)
  }

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  depth.customProgramCacheKey = () => 'paper-forest-depth-v1'
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uForestInk = uInk
    shader.uniforms.uStopTime = PAPER_UNIFORMS.uStopTime
    shader.vertexShader = `uniform float uStopTime;\n${MOVE_HEAD}${shader.vertexShader.replace('#include <begin_vertex>', MOVE)}`
    shader.fragmentShader = `uniform highp sampler2D uForestInk;\nvarying vec2 vForestUv;\nvarying vec2 vForestInk;\n${shader.fragmentShader.replace('#include <map_fragment>', 'if (texelFetch(uForestInk, ivec2(floor(vForestUv)), 0).r < 0.002) discard;')}`
  }

  return {
    card,
    depth,
    setInk(tex) { uInk.value = tex },
    setPalette(bytes) {
      uPalette.value?.dispose()
      const tex = new THREE.DataTexture(bytes as Uint8Array<ArrayBuffer>, INKS, bytes.length / 4 / INKS, THREE.RGBAFormat, THREE.UnsignedByteType)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.magFilter = THREE.NearestFilter
      tex.minFilter = THREE.NearestFilter
      tex.needsUpdate = true
      uPalette.value = tex
    },
    dispose() {
      uPalette.value?.dispose()
      uPalette.value = null
      card.dispose()
      depth.dispose()
    },
  }
}
