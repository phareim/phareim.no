/**
 * The sun in Mirror Lake: bars of foil laid on the water's own rows of waves, one to a wave, gold at the far end, hot
 * pink at the near one, and below them the broken path the light makes towards the shore. They widen, sway and break a
 * pixel at a time. They lie in the scene, so boats, reeds, lanterns and the banks stand before them, each with dark
 * water round it, and round the hero at the water's edge they thin out: he comes first.
 *
 * It is a round sun at every hour it is up: large and low at the dusk the world is stuck in and at dawn, small and pale
 * gold at noon, its colours moving along one row of foils (`SUN_A`) from the one to the other. As the light goes the bars
 * go one after another, from the shore to the top of the sun, and come back the other way; then the moon has a small
 * cool one in the same place, by the same rule.
 *
 * One mesh, one draw, no texture painted after the first: only the bars' corners move, on the stop-motion beat.
 */
import * as THREE from 'three'
import type { GameState } from '../../types'
import { LAKE_SUN } from '../../world/overworld'
import type { DayLook } from '../daylight'
import { TIER_Y } from './atlas8bit'
import { createPaperStandeeMaterial, inkTexture } from './paperShader'
import { BOATS, drift, LOTUSES, REEDS } from './zones/coast'

const PX = 16
/** The sheet: strips as long as the widest bar, cut at both ends; a bar shows the outer parts of one. */
const STRIP = 128
const STRIP_H = 6
/** Two of each hue, with their glints in other places. */
const CUTS = 2

/** What a strip is printed in: the light along its upper edge, the foil, its shade, and the dots between this hue and the next. */
type Foil = readonly [edge: string, body: string, shade: string]
/** From the palest noon to the last of the dusk, each a small step from the next, so no two bars side by side ever jump. */
const SUN_A: readonly Foil[] = [
  ['#fff6bc', '#ffe98a', '#f2be58'], ['#fff4b0', '#ffe06a', '#f0ac48'], ['#fff0ac', '#ffd450', '#ee983c'], ['#ffeaa8', '#ffc344', '#ec8436'],
  ['#ffe2a4', '#ffae3c', '#e87036'], ['#ffd8a0', '#ff963a', '#e05c3c'], ['#ffcfa4', '#ff7c42', '#d44a48'], ['#ffc6ac', '#ff6450', '#c43a56'],
  ['#ffbcb8', '#fc4e68', '#b03064'], ['#ffb0c4', '#f43e84', '#982a6c'], ['#fca6d0', '#e03698', '#7c266e'], ['#f09cd4', '#c43098', '#5c2068'],
]
/** Side B: the same sun on a tube, its lines a little apart in the colours, and calmer: the picture round it is dark. */
const SUN_B: readonly Foil[] = [
  ['#fff2b0', '#ffe272', '#f0a83c'], ['#ffeea0', '#ffd654', '#f09434'], ['#ffe898', '#ffc840', '#f0802e'], ['#ffdc90', '#ffb232', '#f06a34'],
  ['#ffce88', '#ff9a34', '#ee5444'], ['#ffc090', '#ff803c', '#e8405c'], ['#ffb2a0', '#ff644c', '#de3478'], ['#ffa6b8', '#fc4a68', '#cc2c90'],
  ['#ff9ccc', '#f43a88', '#b028a4'], ['#fa98e0', '#e432a8', '#8c26ac'], ['#e89af0', '#c830c0', '#6824a8'], ['#cc9cf8', '#9c34cc', '#46229c'],
]
const MOON: readonly Foil[] = [['#ffffff', '#e4eeff', '#9cb8ec'], ['#ffffff', '#d4e4fc', '#88a6e4'], ['#eef4ff', '#bcd2f8', '#7490d6'], ['#dceaff', '#a4c0f4', '#5f7cc8']]
/** Side B moonlight: cool phosphor ice-cyan to violet tube bands with chromatic end-fringes like `SUN_B`. */
const MOON_B: readonly Foil[] = [
  ['#ffffff', '#c4fbff', '#58b8e8'],
  ['#e8fbff', '#9ee6ff', '#5c94e4'],
  ['#dceeff', '#94b8ff', '#6c72dc'],
  ['#e4d4ff', '#aa8cff', '#5c46be'],
]
const SETS = [SUN_A, SUN_B, MOON, MOON_B] as const
const [A, B, NIGHT, NIGHT_B] = [0, 1, 2, 3] as const
/** Where each set begins on the sheet, in foils. */
const START = [0, SUN_A.length, SUN_A.length + SUN_B.length, SUN_A.length + SUN_B.length + MOON.length] as const
const FOILS = SUN_A.length + SUN_B.length + MOON.length + MOON_B.length

/** Pure palette selector for a wave row (`rowFrac` 0..1 from far to near) across Side A ↔ Side B wipe. */
export function lakeSetFor(moon: boolean, rowFrac: number, sideMix: number): 'SUN_A' | 'SUN_B' | 'MOON' | 'MOON_B' {
  const isB = rowFrac < sideMix
  return moon ? (isB ? 'MOON_B' : 'MOON') : (isB ? 'SUN_B' : 'SUN_A')
}
export const LAKE_SHEET_FOILS = FOILS

const hash = (n: number, salt: number) => {
  const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }

function printSheet(): THREE.DataTexture {
  const px: Array<string | null> = []
  SETS.forEach((set, n) => set.forEach(([edge, body, shade], hue) => {
    const next = set[Math.min(set.length - 1, hue + 1)]![1]
    for (let cut = 0; cut < CUTS; cut++) for (let y = 0; y < STRIP_H; y++) for (let x = 0; x < STRIP; x++) {
      const e = Math.min(x, STRIP - 1 - x)
      // Snipped at both ends, and scalloped along the top as the waves are.
      const bump = (x + hue * 7 + cut * 11) % 23
      const top = e < 2 ? 2 : e < 5 || bump < 3 ? 1 : 0
      const inset = [0, 0, 0, 1, 2, 3][y]!
      let ink: string | null = null
      if (y >= top && e >= inset) {
        const glint = hash(Math.floor(x / 5) + hue * 40, 3 + cut) > 0.8
        if (y === top) ink = glint || n === NIGHT || n === NIGHT_B ? edge : bump > 6 && bump < 18 ? edge : body
        else if (y === STRIP_H - 1) ink = '#1c1040'
        else if (y === STRIP_H - 2) ink = shade
        else if (y === STRIP_H - 3) ink = (x + y) % 2 ? next : body
        else ink = glint && y === top + 1 ? edge : body
        // (The tube's colours do not quite meet at the ends of a line.)
        if ((n === B || n === NIGHT_B) && e < inset + 2) ink = x < STRIP / 2 ? '#2ff3ff' : '#ff2fa0'
      }
      px.push(ink)
    }
  }))
  return inkTexture(px, STRIP)
}

/** How much of the sun there is, 1 to 0 as it goes under: by its height, not by the hour's glare, which is little at noon too. */
const sunIn = (day: DayLook | null) => (day ? clamp01((day.sun + 0.44) / 0.3) : 1)
/** The same of the moon: it comes when the last of the sun has gone. */
const moonIn = (day: DayLook | null) => (day ? clamp01((-0.5 - day.sun) / 0.3) : 0)

export interface LakeSun {
  /** `k`: how far the stage has turned in (its water rises with it). */
  update(s: GameState, day: DayLook | null, time: number, reduced: boolean, poses: number, sideMix: number, k: number): void
  dispose(): void
}

/** Half the disc's width and half its depth, tiles: seen aslant it is round. */
const WIDE = 2.75
const DEEP = 3.3
/** The waves it lies on, and the most pieces a wave carries. */
const FIRST = Math.floor((LAKE_SUN.y - DEEP) * 2)
const LAST = Math.floor((LAKE_SUN.y + DEEP + 2.6) * 2)
const PIECES = 5
/** How much of its own light it has at dusk. */
const GLOW = 0.62

/** What stands in the light: its foot, how tall and how wide it looks (tiles, pixels), and what of it is afloat. */
const THINGS = [
  ...BOATS.map(([x, z], i) => ({ x, z, tall: 1.4, half: 16, float: i })),
  ...LOTUSES.map(([x, z], i) => ({ x, z, tall: 1.05, half: 14, float: BOATS.length + i })),
  ...REEDS.map(([x, z]) => ({ x, z, tall: 1.7, half: 11, float: -1 })),
].filter(o => Math.abs(o.x - LAKE_SUN.x) < WIDE + 2 && o.z * 2 > FIRST - 1 && o.z * 2 < LAST + 5)

export function createLakeSun(parent: THREE.Group): LakeSun {
  const quads = (LAST - FIRST + 1) * PIECES * 2
  const pos = new Float32Array(quads * 12)
  const uv = new Float32Array(quads * 8)
  const norm = new Float32Array(quads * 12)
  const idx: number[] = []
  for (let q = 0; q < quads; q++) {
    const n = q * 4
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    for (let i = 0; i < 4; i++) norm.set([0, 0.58, 0.81], (n + i) * 3)
  }
  const geo = new THREE.BufferGeometry()
  const posAt = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)
  const uvAt = new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position', posAt)
  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3))
  geo.setAttribute('uv', uvAt)
  geo.setIndex(idx)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(LAKE_SUN.x, 0, LAKE_SUN.y + 1), 8)
  const sheet = printSheet()
  // (What the coast's lit figures wear, so no shader of its own.)
  const mat = createPaperStandeeMaterial({ map: sheet, emissiveMap: sheet, emissiveIntensity: GLOW, fibreScale: 2, fibreStrength: 0.7, cutEdge: 0, wobble: 0 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'paper-lake-sun'
  mesh.receiveShadow = true
  mesh.visible = false
  parent.add(mesh)

  const sheetH = FOILS * CUTS * STRIP_H
  let used = 0
  /** Where the water begins and ends on either side of the sun's middle, a wave's row at a time. */
  let shores: Array<readonly [number, number]> = []
  let shoresOf = -1
  let last = ''

  /** The dark water on the wave being laid: from, to, from, to (pixels from the sun's middle). */
  const gaps: number[] = []
  function openWater(row: number, t: number, hx: number, hy: number): void {
    gaps.length = 0
    // Where the wave is seen, on the ground under it; a thing that stands covers the waves behind it by as much as it is tall.
    const at = (row >> 1) + 0.24 + (row & 1) * 0.5
    for (const o of THINGS) {
      const deep = o.tall / 2 + 0.28
      const d = (at - (o.z + 0.15 - o.tall / 2)) / deep
      if (Math.abs(d) >= 1) continue
      const mid = (o.x - LAKE_SUN.x) * PX + (o.float < 0 ? 0 : drift(o.float, t))
      const half = Math.sqrt(1 - d * d) * o.half
      gaps.push(Math.round(mid - half), Math.round(mid + half))
    }
    // Round him all of it is gone, and a little further out every other wave of it.
    const r = row & 1 ? 2.4 : 1.5
    const d = at - (hy - 0.4)
    if (Math.abs(d) < r) {
      const half = Math.sqrt(r * r - d * d) * PX
      const mid = (hx - LAKE_SUN.x) * PX
      gaps.push(Math.round(mid - half), Math.round(mid + half))
    }
  }

  /** One bar on wave `row`, its ends at `x0` and `x1` (pixels from the sun's middle), cut at the banks and at the dark water. */
  function bar(row: number, x0: number, x1: number, set: number, hue: number, cut: number): void {
    const [lo, hi] = shores[row - FIRST]!
    // (Its length is rounded on its own, or a short one that sways would come and go.)
    const from = Math.round(x0)
    const a = Math.max(lo, from)
    const b = Math.min(hi, from + Math.round(x1 - x0))
    // (The gaps may lie over one another: each takes what the ones before it have left.)
    const open = (l: number, r: number, i: number): void => {
      for (; i < gaps.length; i += 2) {
        if (gaps[i + 1]! <= l || gaps[i]! >= r) continue
        open(l, gaps[i]!, i + 2)
        l = gaps[i + 1]!
      }
      piece(row, l, r, set, hue, cut)
    }
    open(a, b, 0)
  }

  function piece(row: number, a: number, b: number, set: number, hue: number, cut: number): void {
    if (b - a < 4 || used + 2 > quads) return
    const half = Math.min(STRIP / 2, Math.floor((b - a) / 2))
    const mid = a + half
    const sub = row & 1
    // The face of the wave, and a hair before it.
    const foot = (row >> 1) + 0.32 + sub * 0.5
    const [yb, zb] = [TIER_Y.water - 0.03 + 0.012, foot + 0.02]
    const [yt, zt] = [TIER_Y.water + 0.16 + sub * 0.015 + 0.012, foot - 0.29]
    // (A hair inside the strip, or the next one shows along its foot.)
    const v1 = 1 - (((START[set]! + hue) * CUTS + cut) * STRIP_H + 0.05) / sheetH
    const v0 = v1 - (STRIP_H - 0.1) / sheetH
    const put = (l: number, r: number, ul: number, ur: number) => {
      const q = used++
      const L = LAKE_SUN.x + l / PX
      const R = LAKE_SUN.x + r / PX
      for (let i = 0; i < 4; i++) {
        const top = i === 0 || i === 3
        const p = q * 12 + i * 3
        pos[p] = i < 2 ? L : R
        pos[p + 1] = top ? yt : yb
        pos[p + 2] = top ? zt : zb
        uv[q * 8 + i * 2] = i < 2 ? ul : ur
        uv[q * 8 + i * 2 + 1] = top ? v1 : v0
      }
    }
    put(a, mid, 0, half / STRIP)
    put(mid, b, 1 - (b - mid) / STRIP, 1)
  }

  /** `show`: how much of it has come up; `high`: 0 a low sun, 1 the noon's. */
  function lay(t: number, moon: boolean, show: number, high: number, sideMix: number, hx: number, hy: number): void {
    used = 0
    const size = moon ? 0.42 : 1 - 0.36 * high
    const mid = LAKE_SUN.y * 2 - (moon ? 1.5 : high)
    const deep = DEEP * 2 * size
    const wide = WIDE * PX * size
    // The wave the disc's round top lies on: the last to go and the first to come.
    const top = Math.ceil(mid - deep - 0.4)
    // (The bars that are there, and how far the next has come.)
    const there = show * (LAST - top + 2.5)
    for (let row = Math.max(FIRST, top); row <= LAST; row++) {
      const much = ease((there - (row - top)) / 1.5)
      if (much <= 0) break
      const n = row - FIRST
      const down = (row + 0.4 - mid) / deep
      openWater(row, t, hx, hy)
      const isB = n / (LAST - FIRST + 1) < sideMix
      const set = moon ? (isB ? NIGHT_B : NIGHT) : (isB ? B : A)
      // How far down the sun this is, and so its place in the row of foils: a low sun runs all the way along it, a high one stays at the pale end.
      const f = clamp01((down + 1) / 2.4)
      const foil = (more: number) => {
        const at = moon ? f * MOON.length : f * 3.4 * high + (2 + f * 10) * (1 - high)
        return Math.min(SETS[set]!.length - 1, Math.floor(at) + more)
      }
      const sway = Math.sin(t * 1.15 + n * 0.9) * (1 + Math.max(0, down + 0.4) * 1.3)
      const cut = Math.floor(t * 1.4 + hash(n, 2) * 2) % CUTS
      if (down <= 1) {
        const half = (Math.sqrt(1 - down * down) * wide * (1 + 0.04 * Math.sin(t * 0.8 + n * 1.7)) + (hash(n, 4) - 0.5) * 2) * much
        // Far out it lies whole; nearer the eye the water opens it.
        const gap = down > 0.1 && !moon ? Math.round((1 + down * 3) * (0.8 + 0.5 * Math.sin(t * 0.6 + n * 2.3))) : 0
        if (gap > 0 && n % 2) {
          const at = sway + (hash(n, 5) - 0.5) * half + Math.sin(t * 0.33 + n) * 5
          bar(row, sway - half, at - gap, set, foil(0), cut)
          bar(row, at + gap, sway + half, set, foil(0), cut)
        } else bar(row, sway - half, sway + half, set, foil(0), cut)
        // A splinter that has come loose at one end or the other (not at the top, which is round).
        const loose = hash(n, 6) > 0.5 ? 1 : -1
        const long = (3 + hash(n, 7) * 5) * much
        const out = sway + loose * (half + long + 4 + 2 * Math.sin(t * 0.7 + n * 1.3))
        if (!moon && down > 0) bar(row, out - long, out + long, set, foil(1), cut)
      } else {
        // The path to the shore: two or three pieces to a wave, fewer and shorter the nearer they are.
        const far = clamp01((row - mid - deep) / (LAST - mid - deep))
        const reach = wide * (0.62 - far * 0.3) * much
        const pieces = far > 0.75 ? 1 : 2 + (n % 2)
        for (let i = 0; i < pieces; i++) {
          const at = sway + (pieces === 1 ? (hash(n, 8) - 0.5) * 0.8 : ((i + 0.5) / pieces - 0.5) * 2) * reach + Math.sin(t * 0.5 + i * 2.1 + n) * 3 + (hash(n, 10) - 0.5) * 14 * size
          const long = (reach / pieces) * (0.35 + 0.4 * hash(n * 3 + i, 9)) * (1 + 0.25 * Math.sin(t * 0.9 + i * 1.9 + n * 1.1))
          bar(row, at - long, at + long, set, foil(0), cut)
        }
      }
    }
    geo.setDrawRange(0, used * 6)
    posAt.clearUpdateRanges()
    posAt.addUpdateRange(0, used * 12)
    posAt.needsUpdate = true
    uvAt.clearUpdateRanges()
    uvAt.addUpdateRange(0, used * 8)
    uvAt.needsUpdate = true
  }

  return {
    update(s, day, time, reduced, poses, sideMix, k) {
      const sun = sunIn(day)
      const show = sun || moonIn(day)
      mesh.visible = s.map.id === 'overworld' && show > 0
      if (!mesh.visible) return
      mesh.scale.y = 0.1 + 0.9 * ease(k)
      const high = day ? ease((day.sun - 0.12) / 0.6) : 0
      // (By night and on the tube the picture round it is darker, and it would outshine the hero.)
      const calm = 1 - 0.24 * sideMix
      mat.emissiveIntensity = (sun > 0 ? GLOW * (0.7 + 0.3 * sun) - 0.4 * high : 0.55) * calm
      mat.color.setScalar(calm)
      if (shoresOf !== s.map.version) {
        shoresOf = s.map.version
        last = ''
        const wet = (x: number, y: number) => s.map.tiles[y * s.map.w + x] === '~'
        shores = []
        for (let row = FIRST; row <= LAST; row++) {
          const y = row >> 1
          let l = Math.floor(LAKE_SUN.x)
          let r = l
          if (!wet(l, y)) { shores.push([0, 0]); continue }
          while (wet(l - 1, y)) l--
          while (wet(r + 1, y)) r++
          shores.push([Math.ceil((l - LAKE_SUN.x) * PX) + 3, Math.floor((r + 1 - LAKE_SUN.x) * PX) - 3])
        }
      }
      const beat = reduced ? 0 : Math.floor(time * Math.min(8, poses))
      // (Where he stands counts only by the water the sun lies on.)
      const by = Math.abs(s.hero.x - LAKE_SUN.x) < WIDE + 4 && Math.abs(s.hero.y - LAKE_SUN.y - 1) < DEEP + 6
      const [hx, hy] = by ? [Math.round(s.hero.x * 8) / 8, Math.round(s.hero.y * 8) / 8] : [-99, -99]
      const key = `${beat}|${sun > 0}|${Math.round(show * 200)}|${Math.round(high * 40)}|${Math.round(sideMix * 20)}|${hx},${hy}`
      if (key === last) return
      last = key
      lay(beat / Math.min(8, poses), sun === 0, show, high, sideMix, hx, hy)
    },
    dispose() {
      parent.remove(mesh)
      geo.dispose()
      mat.dispose()
      sheet.dispose()
    },
  }
}
