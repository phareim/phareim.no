/**
 * Fireflies where a look has them (`Look.fireflies`): the Wildwood and the Paperwood, from dusk to dawn. They keep in
 * small loose bands at the wood's edge and over tall grass, each wandering about a place of its own, so it goes behind a
 * trunk and comes out before the next one. By `DayLook.fireflies` there are more of them at night and none by noon.
 *
 * One is an insect first: a small dark head and body on the slant, two wings in a V, and the lamp in the tail, which is
 * lit in steps and goes out again. Out, it is hardly there: it is the light one looks for. Side A cuts it from paper;
 * on Side B the same shape is drawn on the tube, a bright line round flat dark, in cyan or in magenta.
 * What it lights is the ground right under it, in dots on the ground's own pixels, so whoever has a light has its pool
 * and stands just over it. None has a lamp of the stage's: there are six (`MAX_STAGE_LIGHTS`), and in a wood more than
 * that are asked for already.
 *
 * Two draws in all. Everything moves on the stop-motion beat, a pixel at a time, in two buffers made once.
 */
import * as THREE from 'three'
import type { GameState } from '../../types'
import type { DayLook } from '../daylight'
import { lookOf } from '../looks'
import { UNPRINTED } from './forest'
import { inkTexture } from './paperShader'

const PX = 16
/** Room for all that can be in reach at once (the thickest of the Wildwood at night has about 100). */
const MOST = 128
/** One band to so many tiles each way. */
const CELL = 5

// ---- The pictures ----

const SIZE = 11
/** The insect flying to the left, wings up and wings out. w wing, v its root, i head and body, r its collar, y lamp, h the lamp's heart. */
const SHAPES: readonly (readonly string[])[] = [
  ['...........', '...w...w...', '...ww.ww...', '....vwv....', '...iri.....', '....ibb....', '.....byy...', '.....yhhy..', '......yhy..', '.......y...', '...........'],
  ['...........', '..w.....w..', '..ww...ww..', '...wv.vw...', '...iri.....', '....ibb....', '.....byy...', '.....yhhy..', '......yhy..', '.......y...', '...........'],
]
/** How it is inked when it is out (thin, so that it is as faint on the Paperwood's pale sheets as on dark grass), waking, lit, and at its brightest. */
const INKS_A: readonly Record<string, string>[] = [
  { w: '#40385a50', v: '#352c4c50', i: '#1a123070', r: '#2c1c3870', b: '#241a3a70', y: '#3a304060', h: '#3a304060' },
  { w: '#8c7e8c', v: '#6a5c74', i: '#1a1030', r: '#7c2c44', b: '#3a2434', y: '#a8681c', h: '#d8962c' },
  { w: '#d8c8b4', v: '#a08e94', i: '#1a1030', r: '#c03c50', b: '#5c3a2c', y: '#f0b428', h: '#ffe45c' },
  { w: '#fff0cc', v: '#cbb09c', i: '#1a1030', r: '#e04c58', b: '#8a5a28', y: '#ffd838', h: '#fffbc8' },
]
/** Side B: the lamp in one flat tone, the insect in another, and round them and up the wings the fly's own line. */
const LAMPS_B = ['#1e204880', '#a8841c', '#ffd83a', '#fff27a'] as const
const LINES_B = [['#233c6090', '#2a8fae', '#2ff3ff', '#2ff3ff'], ['#3a285690', '#a02c80', '#ff3fb0', '#ff3fb0']] as const
/** The sparks a lamp throws at its brightest: a few, and not in a ring. */
const SPARKS: readonly (readonly [x: number, y: number, ink: string])[] = [[9, 5, '#ffd838'], [4, 9, '#f0b428'], [9, 10, '#ffe45c']]

/** All the pictures, side by side: Side A's, then Side B's in cyan and in magenta; in each a wing beat of four lamps, then the other. */
function printFlies(): { px: Array<string | null>; n: number } {
  const all: Array<Array<string | null>> = []
  for (const line of [-1, 0, 1]) for (const shape of SHAPES) for (let lit = 0; lit < 4; lit++) {
    const body = (x: number, y: number) => /[irbyh]/.test(shape[y]?.[x] ?? '.')
    const pic: Array<string | null> = []
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const c = shape[y]![x]!
      if (line < 0) pic.push(INKS_A[lit]![c] ?? null)
      else if (body(x, y)) pic.push(c === 'y' || c === 'h' ? LAMPS_B[lit]! : lit ? '#120c30' : '#181a4090')
      else pic.push(c !== '.' || body(x - 1, y) || body(x + 1, y) || body(x, y - 1) || body(x, y + 1) ? LINES_B[line]![lit]! : null)
    }
    if (lit === 3) for (const [x, y, ink] of SPARKS) pic[y * SIZE + x] ??= ink
    all.push(pic)
  }
  const px: Array<string | null> = []
  for (let y = 0; y < SIZE; y++) for (const pic of all) px.push(...pic.slice(y * SIZE, (y + 1) * SIZE))
  return { px, n: all.length }
}

const POOL = 32
/** Its light on the ground, `r` pixels out: whole in the middle, then dots, then few. Side B's is one flat tone and a chequered rim. */
function pool(r: number, tube: boolean): Array<string | null> {
  const px: Array<string | null> = []
  for (let y = 0; y < POOL; y++) for (let x = 0; x < POOL; x++) {
    const d = Math.hypot(x + 0.5 - POOL / 2, y + 0.5 - POOL / 2) / r
    const odd = (x + y) % 2 === 1
    if (tube) px.push(d < 0.5 ? '#2cf08c60' : d < 1 && odd ? '#2cf08c60' : null)
    else px.push(d < 0.4 ? '#c4c43870' : d < 0.7 ? (odd ? '#c4c43870' : '#acb43438') : d < 1 && x % 2 === 0 && y % 2 === 0 ? '#bcbc3450' : null)
  }
  return px
}

const hash = (a: number, b: number, salt: number) => {
  let h = (a * 374761393 + b * 668265263 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

interface Fly {
  /** Its place, and where it comes in the order they turn up in (a band comes together). */
  x: number
  z: number
  rank: number
  seed: number
  /** It is about at this hour. */
  about: boolean
  /** How bright it is now, 0 to 3. */
  lit: number
  at: THREE.Vector3
  left: boolean
  /** Active sword/spin/roll gust offset and momentary bright flare (tiles, seconds). */
  gx: number
  gz: number
  gy: number
  flare: number
}

/** The ground one may have its place on. */
const OPEN = new Set(['.', ';', ':', ',', '*', 't'])

function placesOf(s: GameState): Fly[] {
  const { w, h, tiles } = s.map
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 'T' : tiles[y * w + x]!)
  const blank = UNPRINTED[s.map.id]
  const flies: Fly[] = []
  for (let cy = 0; cy < h; cy += CELL) for (let cx = 0; cx < w; cx += CELL) {
    let best = 0
    let [bx, by] = [0, 0]
    for (let y = cy; y < Math.min(h, cy + CELL); y++) for (let x = cx; x < Math.min(w, cx + CELL); x++) {
      const t = at(x, y)
      if (!OPEN.has(t) || (blank && blank(x, y) > 0.4)) continue
      const wood = +(at(x - 1, y) === 'T') + +(at(x + 1, y) === 'T') + +(at(x, y - 1) === 'T') + +(at(x, y + 1) === 'T')
      const score = 0.2 + hash(x, y, 1) * 0.5 + Math.min(2, wood) * 0.5 + (t === ';' || t === '*' ? 0.35 : t === ',' ? -0.15 : 0)
      if (score > best) { best = score; bx = x; by = y }
    }
    if (!best) continue
    // (A wood's edge has bands of two to four with dark between them, open ground now and then one alone.)
    const edge = best > 0.95
    const n = edge ? 2 + Math.floor(hash(cx, cy, 2) * 3) : 1
    const order = hash(cx, cy, 3) * 1.8 + (edge ? 0 : 0.4)
    for (let i = 0; i < n; i++) {
      const a = (i / n + hash(cx, cy, 4)) * Math.PI * 2
      const off = i ? 0.8 + hash(cx, cy, 30 + i) * 0.9 : 0
      flies.push({ x: bx + 0.5 + Math.cos(a) * off, z: by + 0.5 + Math.sin(a) * off, seed: hash(cx, cy, 10 + i) * 100, rank: order + i * 0.08, about: false, lit: 0, at: new THREE.Vector3(), left: true, gx: 0, gz: 0, gy: 0, flare: 0 })
    }
  }
  return flies
}

export interface Fireflies {
  update(o: {
    s: GameState
    look: string | undefined
    day: DayLook | null
    /** Seconds; stands still while the game does. */
    time: number
    reduced: boolean
    poses: number
    sideMix: number
    focusX: number
    focusZ: number
    camera: THREE.Camera
    ground(x: number, z: number): number
  }): void
  dispose(): void
}

/**
 * How far from the picture's middle one's place may be, tiles: past what is seen by as far as it wanders. The picture
 * leans back, so it sees further north than south, and a phone held upright furthest.
 */
const NORTH = 19
const SOUTH = 11
const sideways = (aspect: number) => Math.min(16, 8 + 4.4 * aspect)

export function createFireflies(parent: THREE.Group): Fireflies {
  const { px: flyPx, n: PICS } = printFlies()
  const sheet = inkTexture(flyPx, SIZE * PICS)
  // (By how bright the lamp is, 1 to 3; Side A's three, then Side B's.)
  const pools = [pool(4, false), pool(6.5, false), pool(10, false), pool(4, true), pool(6.5, true), pool(10, true)]
  const poolPx: Array<string | null> = []
  for (let y = 0; y < POOL; y++) for (const p of pools) poolPx.push(...p.slice(y * POOL, (y + 1) * POOL))
  const poolSheet = inkTexture(poolPx, POOL * pools.length)

  const quads = (n: number, mat: THREE.Material, order: number) => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(n * 12)
    const uv = new Float32Array(n * 8)
    const idx: number[] = []
    for (let q = 0; q < n; q++) idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3)
    const posAt = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)
    const uvAt = new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', posAt)
    geo.setAttribute('uv', uvAt)
    geo.setIndex(idx)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.renderOrder = order
    parent.add(mesh)
    let used = 0
    return {
      mesh,
      start() { used = 0 },
      /** A quad round (x, y, z), `half` to each side, up along (0, uy, uz), wearing `u0`..`u1` of its sheet (the other way round: mirrored). */
      put(x: number, y: number, z: number, half: number, uy: number, uz: number, u0: number, u1: number) {
        if (used >= n) return
        const inU = u0 < u1 ? 2e-4 : -2e-4
        for (let i = 0; i < 4; i++) {
          const up = i === 0 || i === 3 ? half : -half
          const p = used * 12 + i * 3
          pos[p] = i < 2 ? x - half : x + half
          pos[p + 1] = y + up * uy
          pos[p + 2] = z + up * uz
          // (A hair inside, or the picture next to it shows along the rim.)
          uv[used * 8 + i * 2] = i < 2 ? u0 + inU : u1 - inU
          uv[used * 8 + i * 2 + 1] = up > 0 ? 0.999 : 0.001
        }
        used++
      },
      end() {
        mesh.visible = used > 0
        geo.setDrawRange(0, used * 6)
        posAt.clearUpdateRanges()
        posAt.addUpdateRange(0, used * 12)
        posAt.needsUpdate = true
        uvAt.clearUpdateRanges()
        uvAt.addUpdateRange(0, used * 8)
        uvAt.needsUpdate = true
      },
      dispose() { parent.remove(mesh); geo.dispose(); mat.dispose() },
    }
  }
  const sparks = quads(MOST, new THREE.MeshBasicMaterial({ map: sheet, alphaTest: 0.1, transparent: true, depthWrite: false }), 3)
  const glows = quads(MOST, new THREE.MeshBasicMaterial({ map: poolSheet, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 2)

  let flies: Fly[] = []
  let fliesOf = ''
  let last = ''
  let warmed = false
  let lastGustId: unknown = null
  let pendingGust = false
  let gustX = 0
  let gustZ = 0
  let gustSpin = false
  let lastBeatTime = 0
  let prevSideMix = 0
  let flipToB = true

  /** Where `f` is at `t`: slow loops about its place, from the grass to a man's shoulder, so that its light lies close under it. */
  function where(f: Fly, t: number, hx: number, hz: number, out: THREE.Vector3): THREE.Vector3 {
    const q = f.seed
    let x = f.x + Math.sin(t * 0.37 + q) * 1.05 + Math.sin(t * 0.91 + q * 3.1) * 0.35
    let z = f.z + Math.cos(t * 0.29 + q * 1.7) * 0.85 + Math.sin(t * 1.07 + q * 2.3) * 0.2
    let y = 0.62 + Math.sin(t * 0.53 + q * 2.9) * 0.26 + Math.sin(t * 1.7 + q) * 0.08
    // It gives the hero room.
    const [dx, dz] = [x - hx, z - hz]
    const d = Math.hypot(dx, dz)
    if (d < 1.4) {
      const k = 1.4 - d
      x += (dx / (d || 1)) * k * 0.7
      z += (dz / (d || 1)) * k * 0.7
      y += k * 0.25
    }
    return out.set(x, y, z)
  }

  /** How bright it is at `t`: it wakes, burns, sinks, and is out for half of the time. */
  function brightness(f: Fly, t: number): number {
    const q = (t / (3.6 + ((f.seed * 3.7) % 1) * 2.8) + f.seed) % 1
    return q < 0.05 ? 1 : q < 0.11 ? 2 : q < 0.34 ? 3 : q < 0.45 ? 2 : q < 0.53 ? 1 : 0
  }

  return {
    update(o) {
      const { s, reduced } = o
      const amount = s.hero.x > -10 ? (lookOf(o.look).fireflies ?? 0) * (o.day?.fireflies ?? 1) : 0
      if (amount <= 0) {
        // (There with nothing to show for one frame of a wood come to by day: their shaders are not to be made at dusk, in the middle of play.)
        const warm = !warmed && s.hero.x > -10 && !!lookOf(o.look).fireflies
        if (warm) {
          warmed = true
          for (const q of [sparks, glows]) { q.start(); q.end() }
        }
        sparks.mesh.visible = glows.mesh.visible = warm
        last = ''
        return
      }
      warmed = true
      // (A bush cut down moves nobody: the places are those of the map as it was come to.)
      const fresh = s.map.id !== fliesOf
      if (fresh) {
        fliesOf = s.map.id
        flies = placesOf(s)
        lastBeatTime = o.time
        lastGustId = null
        pendingGust = false
      }
      // Track cassette wipe direction so both A→B and B→A sweep cleanly north-to-south with `uFlipLine`.
      if (o.sideMix > prevSideMix + 1e-4) flipToB = true
      else if (o.sideMix < prevSideMix - 1e-4) flipToB = false
      prevSideMix = o.sideMix

      // Trigger once per distinct sword swing (even chained combos), spin lap, or dodge roll without extra 60 Hz VBO uploads.
      const gustId = reduced
        ? null
        : s.hero.swing ?? (s.hero.spin ? `sp:${s.hero.spin.lap ?? 0}` : s.hero.roll ?? (s.hero.act === 'roll' ? 'roll' : null))
      if (gustId !== null && gustId !== lastGustId) {
        pendingGust = true
        gustX = s.hero.x
        gustZ = s.hero.y
        gustSpin = s.hero.spin != null
      }
      lastGustId = gustId

      const poses = Math.max(1, Math.min(12, o.poses))
      const beat = reduced ? 0 : Math.floor(o.time * poses)
      const key = reduced ? `${Math.round(s.hero.x)},${Math.round(s.hero.y)},${o.sideMix},${Math.round(amount * 20)}` : `${beat},${o.sideMix}`
      if (fresh || key !== last || pendingGust) {
        last = key
        const t = beat / poses
        const stepDt = lastBeatTime > 0 ? Math.max(0, Math.min(0.25, o.time - lastBeatTime)) : 0
        lastBeatTime = o.time
        const decay = stepDt > 0 ? Math.exp(-stepDt * 3.6) : 1
        // The picture's own up: they face it squarely, so a pixel is a pixel.
        const uy = o.camera.matrixWorld.elements[5]!
        const uz = o.camera.matrixWorld.elements[6]!
        // (With motion off they give way to nobody and burn evenly.)
        const [hx, hz] = reduced ? [-99, -99] : [s.hero.x, s.hero.y]
        const snap = (v: number) => Math.round(v * PX) / PX
        const wide = sideways((o.camera as THREE.PerspectiveCamera).aspect)
        const applyGust = pendingGust
        const gustRadius = gustSpin ? 3.2 : 2.8
        pendingGust = false
        sparks.start()
        glows.start()
        for (const f of flies) {
          f.lit = reduced ? (f.seed * 7) % 1 < 0.6 ? 2 : 0 : brightness(f, t)
          // They come and go unseen, while they are out.
          if (fresh || reduced || f.lit === 0) f.about = f.rank < amount
          if (!f.about) {
            f.gx = f.gz = f.gy = f.flare = 0
            continue
          }
          const south = f.z - o.focusZ
          if (Math.abs(f.x - o.focusX) > wide || south > SOUTH || south < -NORTH) continue
          const was = f.at.x
          where(f, t, hx, hz, f.at)
          if (reduced) {
            f.gx = f.gz = f.gy = f.flare = 0
          } else {
            if (applyGust) {
              const gdx = f.at.x - gustX
              const gdz = f.at.z - gustZ
              const gd = Math.hypot(gdx, gdz)
              if (gd < gustRadius) {
                const fall = 1 - gd / gustRadius
                const rx = gd > 1e-4 ? gdx / gd : Math.cos(f.seed)
                const rz = gd > 1e-4 ? gdz / gd : Math.sin(f.seed)
                const amp = (gustSpin ? 1.35 : 0.95) * (0.45 + 0.55 * fall)
                // Radial push + tangential vortex swirl and a brief bright spark.
                f.gx = Math.max(-1.8, Math.min(1.8, f.gx + (rx * 0.62 - rz * 0.78) * amp))
                f.gz = Math.max(-1.8, Math.min(1.8, f.gz + (rz * 0.62 + rx * 0.78) * amp))
                f.gy = Math.max(-0.2, Math.min(0.95, f.gy + 0.28 + 0.36 * fall))
                f.flare = Math.max(f.flare, 0.52 + 0.24 * fall)
              }
            }
            if (f.flare > 0 || Math.abs(f.gx) > 0.005 || Math.abs(f.gz) > 0.005 || Math.abs(f.gy) > 0.005) {
              f.at.x += f.gx
              f.at.y += f.gy
              f.at.z += f.gz
              if (f.flare > 0) f.lit = 3
              f.gx *= decay
              f.gz *= decay
              f.gy *= decay
              f.flare = Math.max(0, f.flare - stepDt)
            }
          }
          // (Which way it flies, kept while it hangs still.)
          if (Math.abs(f.at.x - was) > 0.004) f.left = f.at.x < was
          const lie = o.ground(f.at.x, f.at.z)
          f.at.set(f.at.x, lie + f.at.y, f.at.z)
          const [x, y, z] = [snap(f.at.x), snap(f.at.y), snap(f.at.z)]
          let tube: boolean
          if (o.sideMix >= 0.999) tube = true
          else if (o.sideMix <= 0.001) tube = false
          else {
            const jitter = ((f.seed * 13) % 1 - 0.5) * 0.06
            const screenFrac = Math.max(0.02, Math.min(0.98, (f.z - o.focusZ + 11) / 20 + jitter))
            tube = flipToB ? o.sideMix > screenFrac : 1 - o.sideMix <= screenFrac
          }
          // The wings go three times a second.
          const beatOf = reduced ? 0 : (Math.floor((beat * 6) / poses + f.seed) & 1)
          const u = (tube ? ((f.seed * 5) % 1 < 0.5 ? 8 : 16) : 0) + beatOf * 4 + f.lit
          sparks.put(x, y, z, SIZE / PX / 2, uy, uz, (f.left ? u : u + 1) / PICS, (f.left ? u + 1 : u) / PICS)
          const under = s.map.tiles[Math.floor(z) * s.map.w + Math.floor(x)]
          if (f.lit > 0 && under && OPEN.has(under)) {
            const g = f.lit - 1 + (tube ? 3 : 0)
            // (Under the lamp, which is in the tail.)
            glows.put(x + (f.left ? 2 : -2) / PX, lie + 0.012, z, 1, 0, -1, g / pools.length, (g + 1) / pools.length)
          }
        }
        sparks.end()
        glows.end()
      }
    },
    dispose() {
      sparks.dispose()
      glows.dispose()
      sheet.dispose()
      poolSheet.dispose()
    },
  }
}
