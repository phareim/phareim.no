/**
 * The tape of a past that is wound by walking (`MapDef.walks`), let out along the floor on Side B: a tick a tile, a tail
 * of loose turns at its beginning, and where the reel has a hole (`pose: 'off'`) it has been sat on. The light on it
 * stands where the hero stands, and what he has walked past is lit: it says that he is the playback head.
 */
import type * as THREE from 'three'
import { condMet, walkAt, woundTo } from '../../../../engine/index'
import type { GameState, WalkReel } from '../../../../types'
import type { ZoneBuildContext } from '../types'
import { Art, type Cards, tone } from '../pw/cards'
import { I } from '../pw/inks'
import type { Beat } from './deep'

/** Texels of tape across, and of bare floor kept over and under it for its folds. */
const WIDE = 14
const ROOM = 5
/** Texels of it the light on it is drawn in at a time. */
const STEP = 4

/** The seconds of it that are gone. */
function hole(w: WalkReel): readonly [from: number, to: number] {
  const keys = w.tracks[0]!.keys
  const i = keys.findIndex(k => k.pose === 'off')
  return i < 0 ? [0, 0] : [keys[i]!.t, keys[i + 1]!.t]
}

/** The middle of the strip at texel `u` along it, and how it lies there: a fold up, a fold down, or flat (0). */
function lie(u: number, crushed: readonly [number, number]): readonly [mid: number, fold: number] {
  if (u < crushed[0] || u >= crushed[1]) return [0, 0]
  // (Folds of seven texels, no two alike.)
  const n = Math.floor((u - crushed[0]) / 7)
  const k = ((u - crushed[0]) % 7) / 7
  const up = n % 2 ? -1 : 1
  return [up * (k - 0.5) * (4 + (n * 5) % 4), up]
}

function strip(w: WalkReel): Art {
  const len = (w.to - w.from) * 16
  const a = new Art(len, WIDE + ROOM * 2)
  const crushed = hole(w).map(t => Math.round(t * 16)) as [number, number]
  const c = a.h / 2
  a.fill((x, y) => Math.abs(y - c - lie(x, crushed)[0]) < WIDE / 2, (x, y) => {
    const [mid, fold] = lie(x, crushed)
    const v = y - c - mid
    if (Math.abs(v) > WIDE / 2 - 1) return I.tapeE
    if (fold) return tone([I.tapeD, I.tape0, I.tape2, I.tape3], fold > 0 ? 0.75 + v * 0.03 : 0.2 - v * 0.03, x | 0, y | 0)
    // Two tracks side by side, and a tick a tile.
    if ((x | 0) % 16 < 1) return Math.abs(v) > WIDE / 2 - 5 ? I.tapeW : I.tapeE
    return Math.abs(v) < 1 ? I.tapeD : tone([I.tape1, I.tape3], 0.5 + v * 0.05, x | 0, y | 0)
  })
  // Each crease catches the light, and two of them have given.
  for (let u = crushed[0], n = 0; u < crushed[1]; u += 7, n++) {
    for (let y = -WIDE / 2; y < WIDE / 2; y++) if (a.get(u, c + lie(u, crushed)[0] + y)) a.set(u, c + lie(u, crushed)[0] + y, n % 3 === 1 ? 0 : I.cut)
    if (n % 3 === 1) for (let y = -WIDE / 2 - 3; y < WIDE / 2 + 3; y++) if ((y * 7 + n) % 5 < 3) a.set(u + 1, c + y, 0)
  }
  return a
}

/** What came off the reel first, in a heap at its beginning. */
function turns(): Art {
  const a = new Art(26, 26)
  for (const [x, y, r, ry] of [[12, 14, 11, 9], [14, 12, 8, 9], [11, 13, 6, 5]] as const) a.ring(x, y, r, 3, I.tape2, ry).ring(x, y, r, 1, I.tapeE, ry)
  return a
}

/** The light in the tape's middle, one length of it. */
const lit = (() => new Art(STEP, 2).rect(0, 0, STEP, 2, I.grnL))()
/** The gap of the head that reads it: a line across, over the edges of the tape. */
const head = (() => new Art(3, WIDE + 6).rect(0, 0, 3, WIDE + 6, I.grnD).rect(1, 1, 1, WIDE + 4, I.whtL))()

export function letOutTapes(ctx: ZoneBuildContext, cards: Cards, beats: Map<string, Beat>): void {
  for (const w of ctx.def.walks ?? []) {
    const cell = `${Math.floor(w.at.x / ctx.def.cell!.w)},${Math.floor(w.at.y / ctx.def.cell!.h)}`
    const there = (s: GameState) => condMet(s, ctx.world, w.when, -1)
    const here = (s: GameState) => walkAt(ctx.def, s.hero.x, s.hero.y) === w
    const mid = (w.from + w.to) / 2
    const floor = ctx.groundY(mid, w.row)
    const [tape, played, gap] = ['tape', 'played', 'head'].map(k => `${cell},${k}`) as [string, string, string]

    cards.lay(turns(), { x: w.from + 0.1, z: w.row + 0.3, y: floor + 0.03, bare: 0, chunk: tape, side: 'B' })
    cards.lay(strip(w), { x: mid, z: w.row, y: floor + 0.045, bare: 0, chunk: tape, side: 'B' })
    beats.set(tape, (_, u) => there(u.s))

    const crushed = hole(w)
    const lengths = (w.to - w.from) * 16 / STEP
    for (let i = 0; i < lengths; i++) {
      const t = (i + 0.5) * STEP / 16
      // (Nothing plays where there is nothing on it.)
      cards.lay(lit, { x: w.from + t, z: w.row, y: floor + (t >= crushed[0] && t < crushed[1] ? -1 : 0.055), bare: 0, chunk: played, side: 'B' })
    }
    keepUp(beats, played, there, here, (m, s) => m.geometry.setDrawRange(0, 6 * Math.floor(woundTo(w, s.hero.x) * 16 / STEP)))

    cards.lay(head, { x: 0, z: w.row, y: floor + 0.065, bare: 0, chunk: gap, side: 'B' })
    keepUp(beats, gap, there, here, (m, s) => { m.matrixWorld.elements[12] = w.from + woundTo(w, s.hero.x) })
  }
}

/** A beat comes twelve times a second, and these two have to keep up with his feet: `to` is asked as they are drawn. */
function keepUp(beats: Map<string, Beat>, chunk: string, there: (s: GameState) => boolean, here: (s: GameState) => boolean, to: (m: THREE.Mesh, s: GameState) => void) {
  let now: GameState | null = null
  beats.set(chunk, (o, u) => {
    const m = o as THREE.Mesh
    if (!now) {
      const first = m.onBeforeRender
      m.frustumCulled = false
      m.onBeforeRender = (...a) => { first.apply(m, a); to(m, now!) }
    }
    now = u.s
    return there(u.s) && here(u.s)
  })
}
