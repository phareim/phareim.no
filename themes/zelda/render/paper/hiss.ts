/**
 * Where the Other Side leaks in (THE DEEP WOODS, the rooms marked `mood: 'static'`). The hole is in the paper and in the
 * tape at once. The picture burns in from its edges: a few large bites, deepest in the lower corners, with an ember
 * line that never breaks. Torn pages lift off the ground, burn as they rise and go toward the hole, with ash between
 * them. Now and then a dropout rolls up through the picture: the lines are pulled aside, some lose their colour, and
 * its front is a crease. When nobody is after the hero it may leave the Static King standing behind it for a moment.
 * Side B has the same bites, pages and crease in the colours of a tube, with snow where Side A has a hole.
 *
 * Nobody may be harder to see for it. The fire draws back from the hero and whoever is after him, pages keep to open
 * ground away from everyone, a dropout goes round the hero and does not come while a foe is near (so never in a boss's
 * room before he is gone), and the ember in the ground (`uLeak` in `paperShader.ts`) is not on figures. Shots, bars and
 * the HUD are drawn over all of it, and the bites leave the hearts, the counters and the map their corners.
 *
 * Cost: two draws (scraps, all instances of one square; the parts of the picture's edge that can burn) and a handful of
 * uniforms. A dropout is one more, and copies the strip it lies on, on the GPU. In a place that never leaks, nothing.
 */
import * as THREE from 'three'
import { cellDef, foeGone, mapInfo, solidTile } from '../../engine/index'
import { spriteRows } from '../sheet'
import type { GameState, World } from '../../types'
import { roomed, SCROLL_TIME } from '../../types'
import { gateClosing } from '../wild'
import { glides, wake } from '../../pace'
import { PAPER_UNIFORMS } from './paperShader'

/** P6 pacing hook for static leaks: dropouts run at full 60 Hz; rising torn pages hold on-twos (~30 FPS). */
export function paceHiss(reduced: boolean, dropoutVisible: boolean, pagesActive: boolean): 'wake' | 'glides' | 'none' {
  if (reduced) return 'none'
  if (dropoutVisible) { wake(0.3); return 'wake' }
  if (pagesActive) { glides(0.25); return 'glides' }
  return 'none'
}

/** Where the hole is, as near as each map comes to it: the way down to the lab, and the gate itself. The closer, the worse. */
const HOLES: Record<string, readonly [number, number]> = { wildwood: [10.5, 14.5], deep2: [24, 1.5] }
/** So far off (tiles) it is at its faintest, and how faint that is. */
const REACH = 30
const FAINT = 0.4
/** How far past its border an area leaks, and how far inside it has all of its strength (tiles). */
const OUT = 2
const IN = 6
/** What is left when the gate has been shut: one page at a time, which sinks and is whole again when it lies down. */
const SHUT = 0.42
/** Under the first nothing shows; from there one page, whole; from the second the edges burn, the ash flies and the tape wears. */
const ONE = 0.13
const ALL = 0.45

// ---- the scraps ----------------------------------------------------------------------

/** A scrap's cell in the sheet (px), the poses it turns through (flat, turned, on edge) and the steps it burns in. */
const C = 16
const POSES = 3
const BURNS = 8
/** At most so many pages in the air, and so much ash. */
const PAGES = 6
const ASH = 90

/**
 * Drawn by hand: `#` the page, `=` print on it, `s` its underside where it curls. With each, where the fire has hold of
 * it (px in the drawing).
 */
const SHAPES: readonly { rows: readonly string[]; fire: readonly [number, number] }[] = [
  // The corner of a page, dog-eared.
  {
    fire: [0.5, 12.5],
    rows: [
      '..########....',
      '.#########s...',
      '.##=====##ss..',
      '.#########sss.',
      '.##======#####',
      '##############',
      '##===#=====###',
      '##############',
      '###=======####',
      '#############.',
      '##====#===###.',
      '.############.',
      '..####..####..',
      '...#......#...',
    ],
  },
  // A strip torn across, with a heading.
  {
    fire: [13, 1],
    rows: [
      '.........##...',
      '.....#########',
      '..############',
      '.###===#==####',
      '####===#==####',
      '##############',
      '.#===========#',
      '.#############',
      '..######..###.',
      '...##.........',
    ],
  },
  // A cassette's label: a band of its colour, two holes.
  {
    fire: [13.5, 9],
    rows: [
      '.############.',
      '##############',
      '#=###########=',
      '##############',
      '==============',
      '##############',
      '###..####..###',
      '###..####..###',
      '##############',
      '.###########..',
      '..###..####...',
    ],
  },
  // A page that has curled up.
  {
    fire: [1.5, 0.5],
    rows: [
      '...######.....',
      '..##########..',
      '.############.',
      '.##=======###s',
      '.###########ss',
      '..##=====##sss',
      '..########sss.',
      '..##====##ss..',
      '..########s...',
      '.##########...',
      '.sssss#####...',
      '..sssss###....',
      '....sss.......',
    ],
  },
]
/** What drifts between them: a few pixels of char. */
const CRUMBS: readonly (readonly string[])[] = [['c'], ['ca'], ['.c', 'ca'], ['.a.', 'cce', '.c.']]
/** What a pixel is, times 28 in the sheet's red: the page, its print, its underside, scorched, char, ember; then ash and a crumb that still glows. */
const INK: Record<string, number> = { '#': 1, '=': 2, s: 3, b: 4, c: 5, e: 6, a: 7, d: 8 }

function scrapSheet(): THREE.DataTexture {
  const w = C * POSES * BURNS
  const h = C * (SHAPES.length + 1)
  const d = new Uint8Array(w * h * 4)
  const set = (col: number, row: number, x: number, y: number, ink: number) => {
    const at = ((C * row + C - 1 - y) * w + C * col + x) * 4
    d[at] = ink * 28
    d[at + 3] = 255
  }
  // (The rim of a bite is uneven, the same in every step of the burning.)
  const rag = (x: number, y: number) => Math.sin(x * 1.9 + y * 0.7) * 0.7 + Math.sin(y * 2.3 - x * 0.9) * 0.6
  SHAPES.forEach(({ rows, fire }, i) => {
    const sw = rows[0]!.length
    const sh = rows.length
    for (let p = 0; p < POSES; p++) {
      const k = [1, 0.68, 0.22][p]!
      const wide = Math.round(sw * k)
      const x0 = (C - wide) >> 1
      const y0 = (C - sh) >> 1
      const ink = (x: number, y: number) => {
        const ch = rows[y]?.[Math.floor(((x + 0.5) / wide) * sw)] ?? '.'
        // (On edge one sees the page's side: no print.)
        return x < 0 || x >= wide || ch === '.' ? 0 : p === 2 ? 1 : INK[ch]!
      }
      const reach = Math.hypot(Math.max(fire[0], sw - fire[0]), Math.max(fire[1], sh - fire[1])) + 1.5
      for (let b = 0; b < BURNS; b++) {
        const r = 2.6 + (reach - 2.6) * Math.pow(b / BURNS, 1.25)
        // How far a pixel is from the hole the fire has made, in px (0 and under: gone).
        const left = (x: number, y: number) => Math.hypot((x + 0.5) / k - fire[0], y + 0.5 - fire[1]) + rag(x, y) - r
        for (let y = 0; y < sh; y++) for (let x = 0; x < wide; x++) {
          const is = ink(x, y)
          if (!is || left(x, y) <= 0) continue
          const lit = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => ink(x + a!, y + c!) && left(x + a!, y + c!) <= 0)
          const far = left(x, y)
          set(p * BURNS + b, i, x0 + x, y0 + y, lit ? 6 : far < 2.1 ? 5 : far < 3.6 && (x + y) % 2 ? 4 : is)
        }
      }
    }
  })
  CRUMBS.forEach((rows, i) => rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] !== '.') set(i, SHAPES.length, x + 7, y + 7, INK[row[x] === 'e' ? 'd' : row[x]!]!)
  }))
  const t = new THREE.DataTexture(d, w, h)
  t.needsUpdate = true
  return t
}

const SCRAP_VS = /* glsl */ `
attribute vec4 aSeed; // ash: where in the box (x, z), where in its climb, chance
attribute vec4 aKind; // what it is (0 a page's shadow, 1 a page, 2 ash), which, pace, chance again
uniform vec4 uPage[${PAGES}]; // where: x, height, y; whether it is there
uniform vec4 uLook[${PAGES}]; // its cell in the sheet, turned the other way, chance
uniform vec3 uBox;    // what is filled round the middle of the picture: wide, high, deep
uniform vec2 uMid;
uniform vec4 uArea;   // x0, x1, y0, y1
uniform vec2 uHole;
uniform float uRise, uTurn, uKeep, uSide;
uniform vec2 uHero;
varying vec2 vUv;
varying float vB, vRow, vShade, vChance;
float box(float seed, float mid, float size) { return mid + mod(seed * size - mid, size) - size * 0.5; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vShade = 0.0;
  vec3 p;
  vec2 cell;
  float way = 1.0;
  if (aKind.x < 1.5) {
    int i = int(aKind.y);
    if (uPage[i].w < 0.5) return;
    p = floor(uPage[i].xyz * 16.0 + 0.5) / 16.0;
    cell = uLook[i].xy;
    way = uLook[i].z;
    vChance = uLook[i].w;
  } else {
    float t = fract(aSeed.z + uRise * aKind.z);
    p = vec3(box(aSeed.x, uMid.x, uBox.x), -0.2 + t * uBox.y, box(aSeed.y, uMid.y, uBox.z));
    vec4 in4 = smoothstep(vec4(-${OUT}.0), vec4(${IN}.0), vec4(p.x - uArea.x, uArea.y - p.x, p.z - uArea.z, uArea.w - p.z));
    vec2 to = uHole - p.xz;
    float far = length(to);
    // The hole draws it, more the higher it is.
    p.xz += to / max(far, 0.01) * min(far * 0.5, 2.6) * t * t;
    p.x += sin(uTurn * 0.35 + aSeed.w * 40.0) * 0.25;
    p = floor(p * 16.0 + 0.5) / 16.0;
    // None where there is little of it, none round the hero, and it does not last to the top.
    vec2 off = vec2(p.x, p.z - p.y * 0.75) - uHero;
    if (min(min(in4.x, in4.y), min(in4.z, in4.w)) * uKeep <= aSeed.w || length(off) < 2.4 || t > 0.5 + 0.5 * aKind.w) return;
    cell = vec2(aKind.y, ${SHAPES.length}.0);
    vChance = aSeed.w;
  }
  vB = step(vChance, uSide * 1.01 - 0.005);
  vec2 uv = position.xy + 0.5;
  vRow = uv.y * ${C}.0;
  vUv = (cell + vec2(way > 0.0 ? uv.x : 1.0 - uv.x, uv.y)) / vec2(${POSES * BURNS}.0, ${SHAPES.length + 1}.0);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (aKind.x < 0.5) {
    // (Flat on the ground, a little to the side: a hard shadow says it is in the air.)
    vShade = 1.0;
    p = vec3(p.x + p.y * 0.2, 0.05, p.z);
    up = vec3(0.0, 0.0, -1.0);
  }
  p += vec3(position.x, 0.0, 0.0) + up * position.y;
  // (Nearer on the eye's own line: the ground is not level, and the page lies over its shadow.)
  p += normalize(cameraPosition - p) * (vShade > 0.5 ? 0.15 : 0.8);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`

const SCRAP_FS = /* glsl */ `
uniform sampler2D map;
uniform float uTurn;
varying vec2 vUv;
varying float vB, vRow, vShade, vChance;
const vec3 A[9] = vec3[9](vec3(0.0), vec3(0.80, 0.71, 0.62), vec3(0.47, 0.32, 0.38), vec3(0.52, 0.41, 0.42), vec3(0.42, 0.25, 0.20), vec3(0.11, 0.06, 0.08), vec3(0.93, 0.36, 0.17), vec3(0.31, 0.25, 0.28), vec3(0.42, 0.15, 0.12));
const vec3 B[9] = vec3[9](vec3(0.0), vec3(0.62, 0.56, 0.92), vec3(0.22, 0.46, 0.66), vec3(0.34, 0.27, 0.62), vec3(0.24, 0.16, 0.46), vec3(0.07, 0.04, 0.17), vec3(0.84, 0.40, 0.88), vec3(0.30, 0.25, 0.48), vec3(0.44, 0.20, 0.46));
void main() {
  vec2 uv = vUv;
  // On Side B a line of it slips.
  float row = floor(vRow);
  uv.x += step(0.86, fract(sin(row * 12.9 + floor(uTurn * 0.34) * 3.7 + vChance * 90.0) * 437.5)) * vB / ${C * POSES * BURNS}.0;
  vec4 s = texture2D(map, uv);
  if (s.a < 0.5) discard;
  if (vShade > 0.5) { gl_FragColor = vec4(0.03, 0.01, 0.05, 0.55); return; }
  int ink = int(s.r * 255.0 / 28.0 + 0.5);
  gl_FragColor = vec4(vB > 0.5 ? B[ink] * (mod(row, 2.0) < 0.5 ? 0.7 : 1.0) : A[ink], 1.0);
}`

// ---- the edges -----------------------------------------------------------------------

/** The king's picture is as wide and as high. */
const KING = 48
const N = 64
/** Soft bumps that tile, 0..1. */
function bumps(): Float32Array {
  let n = 99
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  const layer = (step: number) => {
    const m = N / step
    const v = Array.from({ length: m * m }, rnd)
    return (x: number, y: number) => {
      const fx = x / step
      const fy = y / step
      const x0 = Math.floor(fx)
      const y0 = Math.floor(fy)
      const a = (i: number, j: number) => v[((y0 + j) % m) * m + ((x0 + i) % m)]!
      const u = smooth(fx - x0)
      const top = a(0, 0) + (a(1, 0) - a(0, 0)) * u
      const low = a(0, 1) + (a(1, 1) - a(0, 1)) * u
      return top + (low - top) * smooth(fy - y0)
    }
  }
  const big = layer(16)
  const mid = layer(8)
  const small = layer(4)
  return Float32Array.from({ length: N * N }, (_, i) => big(i % N, i / N | 0) * 0.5 + mid(i % N, i / N | 0) * 0.3 + small(i % N, i / N | 0) * 0.2)
}

/** Red: bumps. Green: hiss. Blue: the king (dark, body, bright, and the crown and the iris, from the sprite's own letters). */
function noiseSheet(bump: Float32Array): THREE.DataTexture {
  const d = new Uint8Array(N * N * 4)
  let n = 4711
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = Math.round(255 * bump[i]!)
    d[i * 4 + 1] = (n = (n * 16807) % 2147483647) % 256
    d[i * 4 + 3] = 255
  }
  spriteRows('king_0')?.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x]!
      if (c !== '.') d[((KING - 1 - y) * N + x) * 4 + 2] = c === 'k' ? 60 : 'pPmR'.includes(c) ? 255 : 'wW'.includes(c) ? 190 : 120
    }
  })
  const t = new THREE.DataTexture(d, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

/** A corner of the picture that belongs to the HUD, in cells from its own corner. */
export interface HudBox { w: number; h: number }
/** The bites: where on the picture's edge (0..1, from the top left) and how deep, in parts of its shorter side. The one along the top goes between the HUD's corners. */
const BITES: readonly (readonly [number, number, number])[] = [[0, 1, 0.27], [1, 1, 0.19], [1, 0.47, 0.115], [0, 0.42, 0.085], [0.4, 1, 0.07]]
/** The scale of what `burnMap` keeps: 1 is so much in the first byte, the second has 256ths of it. */
const FULL = 32
const orderAt = (burn: Uint8Array, i: number) => (burn[i]! + burn[i + 2]! / 256) / FULL

/**
 * When each pixel of the picture burns: red and blue, the wear at which it goes; green, how much wear a
 * pixel's step is there. Made once for a size of picture; `cells` are its columns and rows, the rows from the foot.
 */
function burnMap(cols: number, rows: number, hud: { left: HudBox; right: HudBox }, bump: Float32Array, top = true): Uint8Array<ArrayBuffer> {
  const d = new Uint8Array(cols * rows * 4)
  const m = Math.min(cols, rows)
  const gap = cols - hud.left.w - hud.right.w
  const bites = BITES.map(([u, v, r]) => [u * cols, v * rows, r * m] as const)
  if (top && gap > 20) bites.push([hud.left.w + gap * 0.5, 0, Math.min(0.12 * m, gap * 0.36)])
  const at = (x: number, y: number) => bump[(Math.floor(y) & (N - 1)) * N + (Math.floor(x) & (N - 1))]! * 2 - 1
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    // A narrow singe goes all the way round, so that the ember line does.
    const deep = 2.6 + 1.7 * at(x * 0.35 + 9, y * 0.35 + 31)
    let order = (Math.min(x, y, cols - 1 - x, rows - 1 - y) + 0.6 + at(x, y)) / deep
    let step = 1 / deep
    for (const [bx, by, r] of bites) {
      const o = (Math.hypot(x + 0.5 - bx, y + 0.5 - by) + at(x * 0.55 + r, y * 0.55) * r * 0.42 + at(x * 1.3, y * 1.3 + r) * 1.6) / r
      if (o < order) { order = o; step = 1 / r }
    }
    // Clear of the HUD's corners, and thinning out toward them.
    const off = Math.min(Math.hypot(Math.max(0, x - hud.left.w), Math.max(0, y - hud.left.h)), Math.hypot(Math.max(0, cols - 1 - x - hud.right.w), Math.max(0, y - hud.right.h)))
    if (off < 10) { order += (1 - off / 10) * 1.3; step *= off / 10 }
    const i = ((rows - 1 - y) * cols + x) * 4
    const o = Math.max(0.01, Math.min(255.9, order * FULL))
    d[i] = Math.floor(o)
    d[i + 1] = Math.min(255, Math.round(step * 255))
    d[i + 2] = Math.floor((o % 1) * 256)
    d[i + 3] = 255
  }
  return d
}

/** Squares over the parts of the picture that can burn, in its own coordinates (-1..1): the middle costs nothing. */
function burnPatches(burn: Uint8Array, cols: number, rows: number): THREE.BufferGeometry {
  const S = 8
  const pos: number[] = []
  const idx: number[] = []
  for (let y = 0; y < rows; y += S) for (let x = 0; x < cols; x += S) {
    let any = false
    for (let j = y; j < Math.min(rows, y + S) && !any; j++) for (let i = x; i < Math.min(cols, x + S) && !any; i++) {
      const o = (j * cols + i) * 4
      any = orderAt(burn, o) <= 1.06 + (burn[o + 1]! / 255) * 9
    }
    if (!any) continue
    const n = pos.length / 3
    const [x0, x1, y0, y1] = [x, Math.min(cols, x + S), y, Math.min(rows, y + S)]
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0)
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

/** A mesh in the picture's own pixels, from its lower left corner. */
const FLAT_VS = /* glsl */ `
uniform vec2 uSize;
uniform float uPx;
uniform vec4 uAt;
void main() { gl_Position = vec4((uAt.xy + position.xy * uAt.zw) * uPx / uSize * 2.0 - 1.0, 0.0, 1.0); }`

const DOTS = /* glsl */ `
float dots(vec2 c) {
  vec2 q = mod(c, 4.0);
  vec2 h = floor(q / 2.0);
  vec2 l = mod(q, 2.0);
  return (mod(l.x * 2.0 + l.y * 3.0, 4.0) * 4.0 + mod(h.x * 2.0 + h.y * 3.0, 4.0) + 0.5) / 16.0;
}
`

const EDGE_FS = /* glsl */ `
uniform sampler2D map;
uniform highp sampler2D uBurn;
uniform float uPx, uWear, uSide, uTurn;
${DOTS}
vec4 burnt(vec2 c) { return texelFetch(uBurn, clamp(ivec2(c), ivec2(0), textureSize(uBurn, 0) - 1), 0); }
float order(vec2 c) { return dot(burnt(c).rb, vec2(255.0, 255.0 / 256.0)) / ${FULL}.0; }
void main() {
  vec2 c = floor(gl_FragCoord.xy / uPx);
  float step1 = burnt(c).g;
  float v = order(c) - uWear;
  if (v > step1 * 9.0) discard;
  bool gone = v < 0.0;
  bool rim = (order(c + vec2(1.0, 0.0)) < uWear) != gone || (order(c - vec2(1.0, 0.0)) < uWear) != gone
    || (order(c + vec2(0.0, 1.0)) < uWear) != gone || (order(c - vec2(0.0, 1.0)) < uWear) != gone;
  bool b = dots(c + 2.0) < uSide;
  float tick = floor(uTurn * 0.25);
  // The glow wanders along the line and never goes out.
  float glow = sin(c.x * 0.19 + tick * 0.31) + sin(c.y * 0.23 - tick * 0.23);
  vec3 o;
  float a = 1.0;
  if (gone) {
    // What is behind the paper: the tube, nearly dark on Side A, snow on Side B. (Dashes: tape goes by sideways.)
    float hiss = texture2D(map, (vec2(floor((c.x + mod(c.y * 7.0, 5.0)) / 4.0), c.y) + floor(fract(floor(uTurn * 0.5) * vec2(0.618, 0.377)) * 64.0) + 0.5) / 64.0).g;
    if (rim) o = b ? vec3(0.36, 0.12, 0.46) : vec3(0.42, 0.10, 0.07);
    else if (b) o = hiss < 0.05 ? vec3(0.62, 0.58, 0.95) : hiss < 0.20 ? vec3(0.30, 0.20, 0.56) : vec3(0.05, 0.02, 0.11);
    else o = hiss < 0.05 ? vec3(0.17, 0.10, 0.28) : vec3(0.035, 0.012, 0.045);
  } else if (rim) {
    o = b ? (glow > 0.7 ? vec3(0.96, 0.70, 1.0) : glow > -0.7 ? vec3(0.80, 0.36, 0.86) : vec3(0.58, 0.24, 0.72))
      : (glow > 0.7 ? vec3(1.0, 0.62, 0.26) : glow > -0.7 ? vec3(0.95, 0.36, 0.16) : vec3(0.74, 0.21, 0.13));
  } else if (v < step1 * 2.4) {
    o = b ? vec3(0.08, 0.03, 0.16) : vec3(0.09, 0.035, 0.05);
  } else {
    // Scorched, in dots that thin out.
    if (dots(c) > 1.0 - v / (step1 * 9.0)) discard;
    o = b ? vec3(0.13, 0.05, 0.24) : vec3(0.16, 0.055, 0.06);
    a = 0.75;
  }
  gl_FragColor = vec4(o, a);
}`

/** The king: there where the dropout has just been, whole for a moment, then going out in dots from the feet up. */
const KING_FS = /* glsl */ `
uniform sampler2D map;
uniform float uPx, uTurn, uLow;
uniform vec4 uAt;
${DOTS}
void main() {
  vec2 c = floor(gl_FragCoord.xy / uPx);
  float under = uLow - c.y;
  if (under < 0.0 || clamp((under - 62.0) / 26.0, 0.0, 1.0) > dots(c)) discard;
  vec2 q = c - uAt.xy;
  float hiss = texture2D(map, (vec2(floor(c.x / 5.0) + floor(uTurn * 0.34) * 11.0, c.y * 7.0) + 0.5) / 64.0).g;
  float w = texture2D(map, (q + 0.5) / 64.0).b;
  if (w < 0.1) discard;
  vec3 o = w > 0.9 ? vec3(0.92, 0.18, 0.42) : w > 0.7 ? vec3(0.93, 0.86, 0.94) : w > 0.4 ? (hiss > 0.7 ? vec3(0.46, 0.34, 0.56) : vec3(0.27, 0.14, 0.35)) : vec3(0.05, 0.01, 0.07);
  gl_FragColor = vec4(o * (mod(c.y, 2.0) < 0.5 ? 0.86 : 1.0), 1.0);
}`

/** The most lines a dropout is high, and the most figures it goes round. */
const BAND = 20
const KEEPS = 8

/** The strip of the picture a dropout lies on, laid back with its lines pulled aside. `row` counts down from its front. */
const ROLL_FS = /* glsl */ `
uniform sampler2D map;    // hiss
uniform sampler2D uUnder; // the strip, as it was drawn
uniform vec2 uUnderAt;    // its lowest line and how high it is, in the picture's px
uniform vec2 uSize;
uniform float uPx, uTurn, uSide, uTop, uBand;
uniform vec4 uKeep[${KEEPS}];
const float PULL[6] = float[6](5.0, 4.0, -2.0, 3.0, 2.0, 1.0);
void main() {
  vec2 c = floor(gl_FragCoord.xy / uPx);
  // The front is a crease, not a ruled line: it steps a line up or down.
  float kink = floor(texture2D(map, (vec2(floor(c.x / 13.0) * 7.0, 5.0) + 0.5) / 64.0).r * 8.0) - 2.0;
  float row = uTop - 1.0 - clamp(kink, 0.0, 3.0) - c.y;
  if (row < 0.0 || row >= uBand) discard;
  float rag = floor(texture2D(map, (vec2(3.0, c.y * 5.0) + 0.5) / 64.0).g * 4.0);
  for (int i = 0; i < ${KEEPS}; i++) {
    vec4 k = uKeep[i];
    if (c.x > k.x - rag && c.x < k.y + rag && c.y > k.z && c.y < k.w) discard;
  }
  if (row < 1.0) { gl_FragColor = vec4(mix(vec3(0.82, 0.71, 0.63), vec3(0.72, 0.72, 1.0), uSide), 1.0); return; }
  if (row < 2.0) { gl_FragColor = vec4(mix(vec3(0.07, 0.03, 0.06), vec3(0.05, 0.02, 0.12), uSide), 1.0); return; }
  float part = floor((row - 2.0) / 3.0);
  float by = PULL[int(min(part, 5.0))] + step(0.72, texture2D(map, (vec2(part * 9.0 + 2.0, floor(uTurn * 0.25) * 5.0) + 0.5) / 64.0).g);
  vec2 from = vec2(clamp(gl_FragCoord.x - by * uPx, 0.5, uSize.x - 0.5), gl_FragCoord.y - uUnderAt.x);
  vec3 o = texture2D(uUnder, from / vec2(uSize.x, uUnderAt.y)).rgb;
  // Two lots of lines have lost their colour.
  if (part == 1.0 || part == 3.0 || row == 2.0) o = (dot(o, vec3(0.3, 0.59, 0.11)) * 1.15 + 0.05) * mix(vec3(1.0, 0.92, 0.86), vec3(0.82, 0.84, 1.1), uSide);
  gl_FragColor = vec4(o, 1.0);
}`

function smooth(t: number): number { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }

/** The part of an outdoor map that leaks, its open sides moved out of reach where they are the map's own. */
function areaOf(world: World, s: GameState, out: THREE.Vector4): boolean {
  const def = mapInfo(world, s.map.id).def
  if (roomed(def.kind)) {
    out.set(-99, 999, -99, 999)
    return !!def.cells && Object.values(def.cells).some(c => c?.mood === 'static')
  }
  const a = def.areas?.find(x => x.track === 'static')
  if (!a) return false
  out.set(a.x > 0 ? a.x : -99, a.x + a.w < s.map.w ? a.x + a.w : 999, a.y > 0 ? a.y : -99, a.y + a.h < s.map.h ? a.y + a.h : 999)
  return true
}

/** So long after its last blow a foe is still where it fell (s). */
const FALLS = 1.5

interface Page { on: boolean; x: number; y: number; z: number; x0: number; y0: number; t: number; pace: number; shape: number; seed: number; gone: boolean }

export interface HissFrame {
  world: World
  s: GameState
  /** Where it is felt. */
  x: number
  y: number
  /** The middle of the picture, and how much of the world it takes in: tiles, as the camera has it now, shaken or not. */
  midX: number
  midY: number
  wide: number
  deep: number
  /** The picture's size and the size of a world pixel in it, in its own px. */
  rw: number
  rh: number
  px: number
  /** What the HUD needs of the upper corners, on a screen so wide (device px). */
  hud: { left: HudBox; right: HudBox }
  screenW: number
  hero: boolean
  side: number
  dt: number
  reduced: boolean
  /** Where a point comes in the picture. */
  at: (x: number, y: number, z: number) => { x: number; y: number }
}

export interface Hiss {
  /** Before the picture is taken. */
  update(o: HissFrame): void
  dispose(): void
}

export function createHiss(group: THREE.Group): Hiss {
  const bump = bumps()
  const map = scrapSheet()
  const noise = noiseSheet(bump)
  const area = new THREE.Vector4()
  const shared = { uTurn: { value: 0 }, uRise: { value: 0 }, uSide: { value: 0 }, uPx: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) } }

  const quad = new THREE.PlaneGeometry(1, 1)
  const geo = new THREE.InstancedBufferGeometry()
  geo.index = quad.index
  geo.setAttribute('position', quad.getAttribute('position'))
  const count = PAGES * 2 + ASH
  const seed = new Float32Array(count * 4)
  const kind = new Float32Array(count * 4)
  let n = 4242
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    seed.set([rnd(), rnd(), rnd(), rnd()], i * 4)
    const of = i < PAGES ? 0 : i < PAGES * 2 ? 1 : 2
    kind.set(of < 2 ? [of, i % PAGES, 0, 0] : [2, Math.min(3, Math.floor(rnd() * 4.4)), 0.07 + rnd() * 0.06, rnd()], i * 4)
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 4))
  geo.instanceCount = count
  const su = {
    ...shared, map: { value: map }, uBox: { value: new THREE.Vector3(24, 6, 20) }, uMid: { value: new THREE.Vector2() },
    uArea: { value: area }, uHole: { value: new THREE.Vector2() }, uHero: { value: new THREE.Vector2() }, uKeep: { value: 0 },
    uPage: { value: Array.from({ length: PAGES }, () => new THREE.Vector4()) }, uLook: { value: Array.from({ length: PAGES }, () => new THREE.Vector4()) },
  }
  const scrapMat = new THREE.ShaderMaterial({ vertexShader: SCRAP_VS, fragmentShader: SCRAP_FS, uniforms: su, transparent: true, depthWrite: false })
  const scraps = new THREE.Mesh(geo, scrapMat)
  // (Under what burns between the twins, `tether.ts`: that is what hurts.)
  scraps.renderOrder = 5

  const over = { transparent: true, depthTest: false, depthWrite: false }
  const eu = { ...shared, map: { value: noise }, uAt: { value: new THREE.Vector4(0, 0, 1, 1) }, uBurn: { value: null as THREE.DataTexture | null }, uWear: { value: 0 } }
  const edgeMat = new THREE.ShaderMaterial({ vertexShader: FLAT_VS, fragmentShader: EDGE_FS, uniforms: eu, ...over })
  const edge = new THREE.Mesh(new THREE.BufferGeometry(), edgeMat)
  edge.renderOrder = 991

  const square = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0)
  const ku = { ...shared, map: { value: noise }, uAt: { value: new THREE.Vector4(0, 0, KING, KING) }, uLow: { value: -1 } }
  const kingMat = new THREE.ShaderMaterial({ vertexShader: FLAT_VS, fragmentShader: KING_FS, uniforms: ku, ...over })
  const lord = new THREE.Mesh(square, kingMat)
  lord.renderOrder = 992

  const ru = {
    ...shared, map: { value: noise }, uAt: { value: new THREE.Vector4() }, uUnder: { value: null as THREE.FramebufferTexture | null }, uUnderAt: { value: new THREE.Vector2(0, 1) },
    uTop: { value: 0 }, uBand: { value: 0 }, uKeep: { value: Array.from({ length: KEEPS }, () => new THREE.Vector4()) },
  }
  const rollMat = new THREE.ShaderMaterial({ vertexShader: FLAT_VS, fragmentShader: ROLL_FS, uniforms: ru, ...over })
  const roll = new THREE.Mesh(square, rollMat)
  roll.renderOrder = 993
  const from = new THREE.Vector2()
  roll.onBeforeRender = (renderer) => {
    if (ru.uUnder.value) renderer.copyFramebufferToTexture(ru.uUnder.value, from.set(0, ru.uUnderAt.value.x))
  }

  const all = [scraps, edge, lord, roll]
  for (const m of all) { m.frustumCulled = false; m.visible = false }
  group.add(...all)

  let mapId = ''
  let leaks = false
  /** Drawn once where it can be felt, so that its shaders are there before one walks into it. */
  let warm = false
  let shut = 0
  let clock = 0
  let wear = 0
  // What is measured from the camera is held still: a blow and a shake move it, and every scrap would jump.
  let held = ''
  let px = 0
  let burn = new Uint8Array(0)
  let cols = 0
  let rows = 0
  const pages: Page[] = Array.from({ length: PAGES }, () => ({ on: false, x: 0, y: 0, z: 0, x0: 0, y0: 0, t: 0, pace: 0, shape: 0, seed: 0, gone: false }))
  let last = -1
  let wait = 0
  let rest = 5
  let run = 0
  let band = 0
  let king = false
  let kx = 0
  let ky = 0

  function fit(o: HissFrame): void {
    const key = `${o.s.map.id} ${o.rw} ${o.rh}`
    const box = su.uBox.value
    const w = o.wide + 7
    const d = o.deep + 6
    if (key !== held || w > box.x || d > box.z) box.set(Math.ceil(w + 2), 6.5, Math.ceil(d + 2))
    if (key === held && Math.abs(o.px - px) < 0.75) return
    held = key
    px = Math.max(2, Math.round(o.px))
    shared.uPx.value = px
    shared.uSize.value.set(o.rw, o.rh)
    cols = Math.ceil(o.rw / px)
    rows = Math.ceil(o.rh / px)
    const k = o.rw / o.screenW / px
    const cells = (b: HudBox) => ({ w: b.w * k, h: b.h * k })
    burn = burnMap(cols, rows, { left: cells(o.hud.left), right: cells(o.hud.right) }, bump,
      // (Not where the hole itself hangs on the north wall: it is to be seen.)
      !(HOLES[o.s.map.id] && roomed(mapInfo(o.world, o.s.map.id).def.kind)))
    eu.uBurn.value?.dispose()
    const t = new THREE.DataTexture(burn, cols, rows)
    t.needsUpdate = true
    eu.uBurn.value = t
    edge.geometry.dispose()
    edge.geometry = burnPatches(burn, cols, rows)
    const high = Math.min(o.rh, (BAND + 1) * px)
    ru.uUnder.value?.dispose()
    ru.uUnder.value = new THREE.FramebufferTexture(o.rw, high)
    ru.uUnderAt.value.y = high
  }

  /** The wear at which the fire would reach what stands at (x, y). */
  function reaches(o: HissFrame, x: number, y: number): number {
    const p = o.at(x, y, 0.5)
    const cx = Math.floor(p.x / px)
    const cy = Math.floor(rows - p.y / px)
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return 9
    let least = 9
    for (const [i, j] of [[0, 0], [-13, 0], [13, 0], [0, -14], [0, 16]] as const) {
      const a = Math.max(0, Math.min(cols - 1, cx + i))
      const b = Math.max(0, Math.min(rows - 1, cy + j))
      least = Math.min(least, orderAt(burn, (b * cols + a) * 4))
    }
    return least
  }

  /** Is the ground open where a page seen over (x, y) would be, and a little below, where something tall would come up behind it? */
  function open(o: HissFrame, x: number, y: number): boolean {
    const m = o.s.map
    for (let j = -1; j <= 2; j++) for (let i = -1; i <= 1; i++) {
      const tx = Math.floor(x + i * 0.8)
      const ty = Math.floor(y + j)
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h || solidTile(o.world, m, tx, ty, 'hero')) return false
    }
    return true
  }

  function movePages(o: HissFrame, level: number, foes: readonly { x: number; y: number }[], fight: boolean, hx: number, hy: number): void {
    const { s } = o
    const most = level < ONE ? 0 : level < ALL ? 1 : Math.min(PAGES, Math.max(2, Math.round(o.wide * o.deep / 130 * level)))
    const want = fight ? Math.min(2, most) : most
    /** Where in the picture, -1..1. */
    const seen = (x: number, y: number, z: number) => { const p = o.at(x, y, z); return [p.x / o.rw * 2 - 1, p.y / o.rh * 2 - 1] as const }
    let up = 0
    for (const p of pages) {
      if (!p.on) continue
      // (Seen over the ground behind it, the higher the further.)
      const over = p.y - p.z * 0.75
      if (!p.gone && (Math.hypot(p.x - s.hero.x, over - s.hero.y) < 2.8 || Math.hypot(p.x - s.hero.x, p.y - s.hero.y) < 2 || foes.some(f => Math.hypot(p.x - f.x, over - f.y) < 2.4))) p.gone = true
      p.t += p.gone ? o.dt * 3 : o.reduced ? 0 : o.dt * p.pace * (shut > 0.5 ? -1 : 1)
      if (p.t >= 1 || p.t < 0 || (p.gone && o.reduced)) { p.on = false; continue }
      const [nx, ny] = seen(p.x, p.y, p.z)
      if (Math.abs(nx) > 1.25 || Math.abs(ny) > 1.25) { p.on = false; continue }
      up++
    }
    wait -= o.reduced ? 1 : o.dt
    // One at a time takes to the air, and they are strewn about: a few tries a frame until there is room.
    for (let k = 0; k < 16 && up < want && wait <= 0; k++) {
      const p = pages.find(q => !q.on)!
      const x = o.midX + (Math.random() - 0.5) * o.wide
      const y = o.midY + (Math.random() - 0.5) * o.deep
      const far = Math.hypot(hx - x, hy - y)
      const go = Math.min(1, 1.6 / Math.max(0.1, far))
      const x1 = x + (hx - x) * go
      const y1 = y + (hy - y) * go
      if (x < area.x || x > area.y || y < area.z || y > area.w) continue
      if (roomed(mapInfo(o.world, s.map.id).def.kind) && (s.scroll || x < s.zone.x + 1 || y < s.zone.y + 1 || x > s.zone.x + s.zone.w - 1 || y > s.zone.y + s.zone.h - 1)) continue
      const [nx, ny] = seen(x, y, 0.6)
      if (Math.abs(nx) > 0.88 || Math.abs(ny) > 0.86 || Math.max(Math.abs(nx), Math.abs(ny)) < (fight ? 0.6 : 0.36)) continue
      if (ny < -1 + 2 * Math.max(o.hud.left.h, o.hud.right.h) * o.rw / o.screenW / o.rh + 0.08) continue
      // (Nor under a thumb's buttons.)
      if (nx > 0.25 && ny > 0.5) continue
      if (Math.hypot(x - s.hero.x, y - s.hero.y) < 4.2 || foes.some(f => Math.hypot(x - f.x, y - f.y) < 4)) continue
      if (pages.some(q => q.on && Math.hypot(x - q.x, y - q.y) < 4.5)) continue
      if (reaches(o, x, y) < 1.05 || reaches(o, x1, y1 - 1.1) < 1.05) continue
      if (!open(o, x, y) || !open(o, (x + x1) / 2, (y + y1) / 2 - 0.5) || !open(o, x1, y1 - 1.1)) continue
      last = (last + 1) % SHAPES.length
      // (Shut, it is on its way down. Still, it hangs half burnt.)
      Object.assign(p, { on: true, x0: x, y0: y, t: o.reduced ? 0.42 : shut > 0.5 ? 0.75 : 0, pace: 0.085 + Math.random() * 0.03, shape: last, seed: Math.random(), gone: false })
      up++
      wait = 0.7 + Math.random() * 1.6
    }
    pages.forEach((p, i) => {
      const at = su.uPage.value[i]!
      if (!p.on) { at.w = 0; return }
      const step = Math.floor(clock * 12) / 12
      const far = Math.max(0.1, Math.hypot(hx - p.x0, hy - p.y0))
      const go = Math.min(far, 1.6) * p.t * p.t
      p.x = p.x0 + ((hx - p.x0) / far) * go + Math.sin(step * 1.7 + p.seed * 9) * 0.16
      p.y = p.y0 + ((hy - p.y0) / far) * go
      p.z = 0.55 + 1.4 * p.t
      at.set(p.x, p.z, p.y, 1)
      // It peels off the ground on edge, and turns now one way, now the other.
      const beat = Math.floor(step * 3 + p.seed * 16)
      const turn = p.t < 0.02 ? 2 : p.t < 0.05 ? 1 : [0, 0, 0, 0, 0, 1, 2, 1][beat % 8]!
      const way = Math.floor((beat + 1) / 8) % 2 ? -1 : 1
      const b = Math.max(0, Math.min(BURNS - 1, Math.floor(Math.pow(p.t, 1.6) * BURNS)))
      su.uLook.value[i]!.set(turn * BURNS + b, p.shape, way, p.seed)
    })
  }

  return {
    update(o) {
      const { world, s, x, y, hero, side, dt, reduced, at } = o
      if (mapId !== s.map.id) {
        mapId = s.map.id
        leaks = areaOf(world, s, area)
        shut = gateClosing(s) ? 1 : 0
        rest = 5
        band = wear = 0
        for (const p of pages) p.on = false
      }
      PAPER_UNIFORMS.uLeak.value.x = 0
      if (!leaks) {
        for (const m of all) m.visible = false
        return
      }
      fit(o)
      shut = Math.max(0, Math.min(1, shut + (gateClosing(s) ? dt : -dt) / 3))
      let here = 1
      const info = mapInfo(world, mapId)
      const rooms = roomed(info.def.kind)
      if (rooms) {
        const now = cellDef(info, s.zoneIndex)?.mood === 'static' ? 1 : 0
        const next = s.scroll ? (cellDef(info, s.scroll.index)?.mood === 'static' ? 1 : 0) : now
        here = now + (next - now) * smooth((s.scroll?.t ?? 0) / SCROLL_TIME)
      }
      here *= 1 - (1 - SHUT) * smooth(shut)
      const [hx, hy] = HOLES[mapId] ?? [x, y - REACH / 2]
      const near = Math.min(x - area.x, area.y - x, y - area.z, area.w - y)
      const level = here * smooth((near + OUT) / (IN + OUT)) * (1 + (FAINT - 1) * Math.min(1, Math.hypot(hx - x, hy - y) / REACH))
      const full = smooth((level - ALL) / (0.92 - ALL))

      // Whoever is about, until he has fallen; and whether one of them is near enough to be a fight.
      const foes = s.map.enemies.filter(e => (!e.dead || (!e.away && (e.deathT ?? FALLS) < FALLS)) && !foeGone(e, s) && (!rooms || e.cell === s.zoneIndex || e.cell === s.scroll?.index))
      const fight = foes.some(e => rooms || Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 11)

      if (!reduced) {
        clock += dt
        shared.uRise.value += dt * (shut > 0.5 ? -0.3 : 1)
      }
      shared.uTurn.value = Math.floor(clock * 12)
      shared.uSide.value = side
      su.uMid.value.set(o.midX, o.midY)
      su.uHole.value.set(hx, hy)
      su.uHero.value.set(hero ? s.hero.x : -99, hero ? s.hero.y : -99)
      su.uKeep.value = full * (fight ? 0.5 : 0.9)
      if (dt > 0 || !warm) movePages(o, level, foes, fight, hx, hy)

      // The fire creeps, and draws back from the hero and from whoever is after him.
      let to = full > 0 ? (0.3 + 0.7 * full) * (fight ? 0.8 : 1) * (1 + 0.035 * Math.sin(clock * 0.5) + 0.025 * Math.sin(clock * 0.83)) : 0
      if (to > 0) {
        if (hero) to = Math.min(to, reaches(o, s.hero.x, s.hero.y) - 0.1)
        for (const e of foes) if (rooms || Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 8) to = Math.min(to, reaches(o, e.x, e.y) - 0.1)
      }
      to = Math.max(0, to)
      wear = reduced && dt > 0 ? to : to < wear ? Math.max(to, wear - dt * 1.6) : Math.min(to, wear + dt * 0.35)
      eu.uWear.value = wear
      PAPER_UNIFORMS.uLeak.value.set(full, px, o.rw, o.rh)

      // The dropout: seldom, slowly from the foot of the picture to the top and out of it. Never with a foe near.
      if (reduced || fight || full < 0.05) { band = 0; king = false; rest = Math.max(rest, 4) }
      else if (band > 0) {
        run += dt * 44
        if (run > rows + band + (king ? 88 : 0)) { band = 0; rest = 26 - 11 * full + Math.random() * 8 }
      } else if ((rest -= dt) <= 0 && !s.dialog && !s.scroll) {
        band = Math.round(14 + 6 * full)
        run = 0
        king = hero && level > 0.6 && !s.flags.boss && !s.flags.gateShut && Math.random() < 0.5
        // Between the hero and the hole, or in the hole if that is as near.
        const d = Math.hypot(hx - s.hero.x, hy - s.hero.y)
        const t = Math.min(1, 5 / Math.max(d, 0.1))
        kx = s.hero.x + (hx - s.hero.x) * t
        ky = s.hero.y + (hy - s.hero.y) * t
      }
      // (He belongs to the room he was seen in.)
      if (s.scroll || s.dialog) king = false
      lord.visible = false
      if (band && king) {
        const p = at(kx, ky, 0)
        const x0 = Math.floor(Math.max(4, Math.min(cols - KING - 4, p.x / px - KING / 2)))
        const y0 = Math.floor(Math.max(4, Math.min(rows - KING - 4, rows - p.y / px)))
        const h = at(s.hero.x, s.hero.y, 0.6)
        // (Never over the hero.)
        lord.visible = Math.abs(x0 + KING / 2 - h.x / px) > KING / 2 + 9 || Math.abs(y0 + KING / 2 - rows + h.y / px) > KING / 2 + 11
        ku.uAt.value.set(x0, y0, KING, KING)
        ku.uLow.value = Math.floor(run)
      }
      const top = Math.floor(run)
      ru.uTop.value = top
      ru.uBand.value = band
      ru.uAt.value.set(0, Math.max(0, top - band - 4), cols, band + 4)
      ru.uUnderAt.value.x = Math.max(0, Math.min(o.rh - ru.uUnderAt.value.y, (top - band - 3) * px))
      if (band) {
        const keep = ru.uKeep.value
        let k = 0
        const round = (ex: number, ey: number, r: number) => {
          if (k >= KEEPS) return
          const p = at(ex, ey, 0.5)
          keep[k++]!.set(p.x / px - r, p.x / px + r, rows - p.y / px - r - 1, rows - p.y / px + r + 5)
        }
        if (hero) round(s.hero.x, s.hero.y, 13)
        for (const e of foes) if (Math.abs(e.x - o.midX) < o.wide && Math.abs(e.y - o.midY) < o.deep) round(e.x, e.y, Math.max(12, e.r * 16 + 7))
        while (k < KEEPS) keep[k++]!.set(-1, -1, -1, -1)
      }

      const dropoutOn = band > 0 && top - band < rows
      const pagesOn = level >= ONE && pages.some(p => p.on)
      scraps.visible = !warm || level >= ONE
      edge.visible = !warm || wear > 0.02
      roll.visible = !warm || dropoutOn
      if (!warm) { lord.visible = true; ku.uLow.value = -1 }
      warm = true
      paceHiss(reduced, dropoutOn, pagesOn)
    },
    dispose() {
      for (const t of [map, noise, quad, geo, scrapMat, edge.geometry, edgeMat, square, kingMat, rollMat, eu.uBurn.value, ru.uUnder.value]) t?.dispose()
      group.remove(...all)
    },
  }
}
