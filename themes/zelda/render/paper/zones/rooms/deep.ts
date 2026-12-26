/**
 * What the Deep Lab has to say, in paper: the wall of lights that spells a word (`Prop` 'lights'), the Gate ('rift') and
 * the lift up ('lift'). The 2D picture paints the three flat (`../../../wild.ts`); here they are cards in the
 * Paperwood's inks, each a chunk of its own that is there when its `Prop.when` says so. Only the static in the Gate is
 * no card: it is one sheet with a shader of its own, on the same 16 px to a tile.
 *
 * All of it is drawn a little taller than it is wide (`TALL`), as the camera looks down on what stands.
 */
import * as THREE from 'three'
import type { GameState, Prop } from '../../../../types'
import { condMet } from '../../../../engine/index'
import { gateClosing, litLetters } from '../../../wild'
import { rnd } from '../../forestSheets'
import { PAPER_UNIFORMS } from '../../paperShader'
import type { ZoneBuildContext, ZoneUpdateState } from '../types'
import { Art, type Cards, RAMP, type Side, tone } from '../pw/cards'
import { I } from '../pw/inks'
import { write } from './pieces'

/** Once a beat for the mesh of a chunk: may move it, and says whether it is there. */
export type Beat = (mesh: THREE.Object3D, u: ZoneUpdateState) => boolean
type Pt = readonly [x: number, y: number]

const TALL = 1.3
/** (The Gate is as high as a wide screen has room for.) */
const GATE_TALL = 1.1
/** Stand a picture straight up, its left edge at `x`, its foot at `y` over the floor. (Of what is empty round it, nothing is sent to be drawn.) */
function up(cards: Cards, a: Art, x: number, y: number, z: number, chunk: string, o: { side?: Side; tint?: number; tall?: number } = {}) {
  let [u0, v0, u1, v1] = [a.w, a.h, 0, 0]
  for (let v = 0; v < a.h; v++) for (let u = 0; u < a.w; u++) if (a.px[v * a.w + u]) { u0 = Math.min(u0, u); u1 = Math.max(u1, u + 1); v0 = Math.min(v0, v); v1 = Math.max(v1, v + 1) }
  if (u1 <= u0) return
  const tall = (o.tall ?? TALL) / 16
  const [l, r, top, foot] = [x + u0 / 16, x + u1 / 16, y + (a.h - v0) * tall, y + (a.h - v1) * tall]
  cards.quad(a, [l, top, z], [l, foot, z], [r, foot, z], [r, top, z], { bare: 0, chunk, side: o.side, tint: o.tint, crop: [u0, v0, u1, v1] })
}
const cellOf = (ctx: ZoneBuildContext, x: number, y: number) => `${Math.floor(x / ctx.def.cell!.w)},${Math.floor(y / ctx.def.cell!.h)}`

export function furnishDeep(ctx: ZoneBuildContext, cards: Cards, beats: Map<string, Beat>): void {
  for (const p of ctx.def.props ?? []) {
    const there = (s: GameState) => condMet(s, ctx.world, p.when, -1)
    if (p.kind === 'lights') lightsWall(ctx, cards, beats, p)
    else if (p.kind === 'rift') gate(ctx, cards, beats, p, there)
    else if (p.kind === 'lift') lift(ctx, cards, beats, p, there)
  }
}

// ---- The wall of lights --------------------------------------------------------------------------------------------

/** The alphabet as somebody in a hurry painted it with a wide brush, 7 by 9. */
const BRUSH = `
..###.. #####.. ..####. ####... ####### ####### ..####. ##...## .####.. ...#### ##..##. ##..... ##...##
.##.##. ##..##. .##..## ##.##.. ##..... ##..... .##..## ##...## ..##... ....##. ##.##.. ##..... ###.###
##...## ##..##. ##..... ##..##. ##..... ##..... ##..... ##...## ..##... ....##. ####... ##..... #######
##...## #####.. ##..... ##...## #####.. #####.. ##..... ####### ..##... ....##. ###.... ##..... ##.#.##
####### ##..##. ##..... ##...## ##..... ##..... ##.#### ##...## ..##... ....##. ####... ##..... ##.#.##
##...## ##...## ##..... ##...## ##..... ##..... ##...## ##...## ..##... ....##. ##.##.. ##..... ##...##
##...## ##...## ##...## ##..##. ##..... ##..... ##...## ##...## ..##... ##..##. ##..##. ##..... ##...##
##...## ##..##. .##..## ##.##.. ##..... ##..... .##..## ##...## ..##... ##..##. ##...## ##..... ##...##
##...## #####.. ..####. ####... ####### ##..... ..####. ##...## .####.. .####.. ##...## ####### ##...##

##...## ..###.. #####.. ..###.. #####.. .#####. ####### ##...## ##...## ##...## ##...## ##...## #######
###..## .##.##. ##..##. .##.##. ##..##. ##...## ...##.. ##...## ##...## ##...## ##...## ##...## .....##
###..## ##...## ##...## ##...## ##...## ##..... ...##.. ##...## ##...## ##...## .##.##. .##.##. ....##.
####.## ##...## ##...## ##...## ##..##. ###.... ...##.. ##...## ##...## ##.#.## ..###.. ..###.. ...##..
##.#### ##...## ##..##. ##...## #####.. .#####. ...##.. ##...## .##.##. ##.#.## ..###.. ...##.. ...##..
##..### ##...## #####.. ##...## ####... ....### ...##.. ##...## .##.##. ##.#.## ..###.. ...##.. ..##...
##..### ##...## ##..... ##.#.## ##.##.. .....## ...##.. ##...## .##.##. ####### .##.##. ...##.. .##....
##...## .##.##. ##..... .##.##. ##..##. ##...## ...##.. .##.##. ..###.. ###.### ##...## ...##.. ##.....
##...## ..###.. ##..... ..##.## ##...## .#####. ...##.. ..###.. ...#... ##...## ##...## ...##.. #######`
  .trim().split('\n\n').flatMap(half => half.split('\n').map(r => r.split(' ')).reduce<string[][]>((abc, row) => { row.forEach((r, i) => (abc[i] ??= []).push(r)); return abc }, []))

const PER_ROW = 13
/** A letter's cell, and where in it the letter and the bulb over it are. */
const CELL = 10
const LINE = 18
const EDGE = 7
const TOP = 5
const at = (i: number): Pt => [EDGE + (i % PER_ROW) * CELL + Math.round(rnd(i, 3, 5) * 1.4 - 0.2), TOP + Math.floor(i / PER_ROW) * LINE + 7 + Math.round(rnd(i, 4, 5))]
/** The cord, from nail to nail over every other letter. */
const cord = (x: number, row: number) => TOP + row * LINE - 1 + Math.round(Math.abs(Math.sin(((x - EDGE + 2) / (CELL * 3.25)) * Math.PI)) * 2.4)

/** The bulbs' colours in turn, as in the 2D picture: burning, and as good as out. */
const GLASS = [[I.redL, I.rd2, I.rd0], [I.ambL, I.or2, I.or0], [I.grnL, I.gn2, I.gn0], [I.cyaL, I.cyaD, I.vi0], [I.magL, I.vi2, I.vi0]] as const

/** A bulb hanging with its cap at (x, y), 4 by 5. */
function bulb(a: Art, x: number, y: number, inks: readonly [hot: number, mid: number, low: number]) {
  a.rect(x + 1, y, 2, 1, I.gn1)
  a.rect(x, y + 1, 4, 3, inks[1]).rect(x + 1, y + 4, 2, 1, inks[2])
  a.rect(x + 3, y + 1, 1, 3, inks[2]).set(x + 1, y + 1, I.cr2)
}

/** The sheet itself: what a printer spits out by the metre, bands of shade and holes along both edges, torn off by hand. */
function printout(w: number, h: number): Art {
  const a = new Art(w, h)
  const tear = (y: number, k: number) => 1 + Math.floor(rnd(y >> 1, k, 31) * 3) + (y % 7 === k ? 1 : 0)
  a.fill((x, y) => x > tear(y | 0, 1) && x < w - tear(y | 0, 2), (x, y) => ((y - 5) % 6 < 3 ? I.labD : I.lab))
  // (The perforation it was meant to be torn at.)
  for (const x of [Math.round(w * 0.36), Math.round(w * 0.71)]) for (let y = 1; y < h; y += 2) a.set(x, y, I.labS)
  for (let x = 6; x < w - 5; x += 5) a.set(x, 2, I.dark).set(x, h - 3, I.dark)
  a.over((x, y) => x > w - 12 && y > h - 9 && x + y > w + h - 14, I.labS)
  for (const [i, rows] of BRUSH.entries()) a.rows(...at(i), rows, { '#': I.regK })
  // Paint runs.
  for (const [i, dx, n] of [[3, 1, 2], [9, 4, 3], [16, 3, 2], [20, 1, 3], [25, 5, 1]] as const) { const [x, y] = at(i); a.rect(x + dx, y + 9, 1, n, I.regK) }
  return a.cut()
}

function lightsWall(ctx: ZoneBuildContext, cards: Cards, beats: Map<string, Beat>, p: Prop) {
  const word = p.text ?? ''
  const w = PER_ROW * CELL + EDGE * 2 - 3
  const h = TOP + LINE * 2 + 5
  // (A little east of the middle, as a desk stands under the west end; and no wider than a phone sees from the middle of the room.)
  const x0 = p.x + (p.w ?? PER_ROW) / 2 - w / 32 + 0.3
  const z = p.y + 1.05
  const y0 = 0.24
  const room = cellOf(ctx, p.x, p.y)

  // Two laths behind it, and tape over its corners.
  const lath = new Art(3, h + 6)
  lath.rect(0, 0, 3, h + 6, I.dark).rect(1, 1, 1, h + 4, I.kr2)
  const sheet = printout(w, h)

  const wire = new Art(w + 26, h + 14)
  for (let row = 0; row < 2; row++) for (let x = 1; x < w - 2; x++) wire.rect(x, cord(x, row), 1, 1, I.gn1)
  // It goes down the side from one line to the next, and to a plug by the floor.
  for (let y = cord(w - 3, 0); y <= cord(w - 3, 1); y++) wire.set(w - 2 + Math.round(Math.sin(y * 0.5) * 1.2), y, I.gn1)
  for (let q = 0; q <= 60; q++) { const t = q / 60; wire.set(w - 2 + t * 18 + Math.sin(t * 6) * 2, cord(w - 3, 1) + t * (h + 10 - cord(w - 3, 1)), I.gn1) }
  wire.rect(w + 14, h + 8, 6, 5, I.dark).rect(w + 15, h + 9, 4, 3, I.st3).set(w + 16, h + 10, I.redL)
  for (let i = 0; i < 26; i++) { const [x] = at(i); const row = Math.floor(i / PER_ROW); bulb(wire, x + 1, cord(x + 3, row) + 1, GLASS[i % 5]!) }
  for (const [x, y, flip] of [[2, 0, false], [w - 13, 1, true], [3, h - 4, true]] as const) wire.fill((u, v) => u > x && u < x + 11 && v > y + (flip ? (u - x) * 0.2 : 2 - (u - x) * 0.2) && v < y + 3 + (flip ? (u - x) * 0.2 : 2 - (u - x) * 0.2), (u, v) => ((u | 0) === x || (u | 0) === x + 10 ? I.cr2 : (u + v) % 5 < 1 ? I.cr1 : I.kr3))
  up(cards, wire, x0, y0 - (14 * TALL) / 16, z + 0.05, room)
  // (The nearest first: what it hides is then not painted under it.)
  up(cards, sheet, x0, y0, z, room)
  up(cards, sheet, x0 + 1 / 16, y0 - 0.06, z - 0.015, room, { tint: 0.35 })
  for (const x of [14, w - 17]) up(cards, lath, x0 + x / 16, 0, z - 0.03, room)

  // The one that is lit: her bulb, and the paper round the letter washed in it.
  for (const ch of new Set(word)) {
    const i = ch.charCodeAt(0) - 65
    const [x, y] = at(i)
    const inks = GLASS[i % 5]!
    const [ox, oy] = [x - 8, y - 11]
    const key = `${room},${ch}`
    for (const side of ['A', 'B'] as const) {
      const a = new Art(23, 26)
      a.fill((u, v) => { const d = Math.hypot(u - 11.5, (v - 15.5) * 0.85); return d < 6.6 || (d < 9 && (Math.floor(u) + Math.floor(v)) % 2 === 0) }, (u, v) => (side === 'A' ? inks[0] : Math.hypot(u - 11.5, (v - 15.5) * 0.85) < 6.6 ? I.vi0 : inks[1]))
      a.rows(8, 11, BRUSH[i]!, { '#': side === 'A' ? I.dark : I.whtL })
      const [bx, by] = [x - ox, cord(x + 3, Math.floor(i / PER_ROW)) - 1 - oy]
      a.rect(bx, by, 6, 6, I.dark).rect(bx + 1, by + 1, 4, 4, inks[0]).rect(bx + 2, by + 2, 2, 2, I.whtL).rect(bx + 1, by, 4, 1, I.gn1)
      // (No further than the sheet goes.)
      a.over((u, v) => u + ox < 3 || u + ox > w - 3 || v + oy < 1 || v + oy > h - 1, 0)
      up(cards, a, x0 + ox / 16, y0 + ((h - oy - a.h) / 16) * TALL, z + 0.07, key, { side })
    }
    const on = (u: ZoneUpdateState) => litLetters(word, u.stopTime, u.reduced).includes(ch)
    beats.set(key, (_, u) => on(u))
    ctx.addLight({ x: x0 + (x + 3) / 16, y: z + 0.5, z: y0 + ((h - y) / 16) * TALL, r: 4, color: ['#ff3b5c', '#ffd23f', '#b6ff4a', '#2ff3ff', '#ff2fa0'][i % 5]!, a: 1, level: u => (on(u) ? 1 : 0) })
  }
  // What the small bulbs give between them: enough to read the sheet by.
  for (const k of [0.17, 0.5, 0.83]) ctx.addLight({ x: x0 + (w / 16) * k, y: z + 1.1, z: 1.7, r: 4.2, color: '#ffe0b8', a: 0.62 })
}

// ---- The Gate ------------------------------------------------------------------------------------------------------

/** Its picture: 8.5 tiles wide, and the middle of the hole in it. */
const GW = 136
const GH = 55
const MID: Pt = [68, 33]
/** Where the paper has cracked to, all the way round: between two of them a flap has been thrown open toward the room. */
const CRACKS: readonly Pt[] = [[30, 38], [33, 27], [44, 18], [52, 14], [71, 13], [79, 16], [95, 15], [102, 25], [108, 33], [101, 44], [90, 50], [75, 53], [56, 52], [42, 51], [34, 46]]
/** How far each flap stands out, px, and how far its tip has curled to one side. */
const FLAPS: ReadonlyArray<readonly [out: number, curl: number]> = [[13, 4], [17, -5], [6, 2], [12, 7], [8, -2], [14, -6], [8, 3], [13, -3], [19, 5], [10, -4], [5, 3], [4, 2], [5, -3], [6, 2], [17, 3]]

/** The hole, `k` of its size, its edge torn (`salt`: each sheet tore its own way). */
function mouth(k: number, salt: number): Pt[] {
  const out: Pt[] = []
  CRACKS.forEach((a, i) => {
    const b = CRACKS[(i + 1) % CRACKS.length]!
    for (let q = 0; q < 4; q++) {
      const t = q / 4
      const r = k + (q ? (rnd(i, q, salt) - 0.5) * 0.075 : 0.02)
      out.push([MID[0] + (a[0] + (b[0] - a[0]) * t - MID[0]) * r, MID[1] + (a[1] + (b[1] - a[1]) * t - MID[1]) * r])
    }
  })
  return out
}
function inside(poly: readonly Pt[], x: number, y: number): boolean {
  let on = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!
    const [xj, yj] = poly[j]!
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on
  }
  return on
}
/** The box round it, `more` px wider each way: all a picture has to look through. */
const box = (poly: readonly Pt[], more = 0) => [Math.min(...poly.map(p => p[0])) - more, Math.min(...poly.map(p => p[1])) - more, Math.max(...poly.map(p => p[0])) + more, Math.max(...poly.map(p => p[1])) + more] as const
/** How far (x, y) is from the edge, px. */
function off(poly: readonly Pt[], x: number, y: number): number {
  let least = 99
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j]!
    const [bx, by] = poly[i]!
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)))
    least = Math.min(least, Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y))
  }
  return least
}

/** A pixel of an edge that still burns: the fire crawls along it (`I.ember0`, `turnInks`). */
const ember = (x: number, y: number) => I.ember0 + ((Math.floor(x * 0.5) + Math.floor(y * 0.7) + Math.floor(rnd(x | 0, y | 0, 8) * 3)) % 8)

/** One sheet with the hole in it, seen past the edge of the one before it. */
function ply(k: number, salt: number, edge: number, face: number, low: number): Art {
  const a = new Art(GW, GH)
  const hole = mouth(k, salt)
  const rim = mouth(1.09, 1)
  a.fill((x, y) => inside(rim, x, y) && !inside(hole, x, y), (x, y) => {
    const d = off(hole, x, y)
    return d < 1.1 ? edge : d < 2.4 ? ember(x, y) : (x + y) % 5 < 1 ? low : face
  }, box(rim))
  return a
}

/** The sheet that tore: what is left of it round the hole, and its flaps, thrown open, their backs toward us, burnt to the tips. */
function flaps(): Art {
  const a = new Art(GW, GH)
  const hole = mouth(0.98, 1)
  const around = mouth(1.1, 2)
  a.fill((x, y) => inside(around, x, y) && !inside(hole, x, y), (x, y) => (off(hole, x, y) < 1.2 ? I.torn : I.vi1), box(around))
  FLAPS.forEach(([out, curl], i) => {
    const p = CRACKS[i]!
    const q = CRACKS[(i + 1) % CRACKS.length]!
    const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    const n: Pt = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]
    const tip: Pt = [m[0] + n[0] * out - n[1] * curl, m[1] + n[1] * out + n[0] * curl]
    const side = (e: Pt, k: number): Pt => [e[0] + (tip[0] - e[0]) * 0.5 + n[0] * k, e[1] + (tip[1] - e[1]) * 0.5 + n[1] * k]
    const poly: Pt[] = [p, side(p, 2.2), tip, side(q, 1.4), q]
    // Its shade on the wall, hard, down and to the right; then the flap in a line of ink.
    a.poly(poly.map(([x, y]) => [x + 2, y + 2.4] as const), I.dark)
    a.fill((x, y) => inside(poly, x, y) || off(poly, x, y) < 1, I.dark, box(poly, 1.5))
    // (The light comes from above and the left; and from the hole.)
    const lit = 0.62 - n[1] * 0.3 - n[0] * 0.12
    a.fill((x, y) => inside(poly, x, y), (x, y) => {
      const far = ((x - m[0]) * n[0] + (y - m[1]) * n[1]) / out
      const burn = far + (rnd(x | 0, y | 0, i) - 0.5) * 0.22
      if (burn > 0.78) return burn > 0.9 ? I.dark : ember(x, y)
      if (burn > 0.66) return I.kr0
      if (off([p, q], x, y) < 1.2) return I.kr1
      return off(poly, x, y) < 1.1 ? I.cut : tone([I.kr1, I.cr0, I.cr1, I.cr2], lit - far * 0.4 + 0.1, x | 0, y | 0)
    }, box(poly))
  })
  return a
}

/** A length of tape along a line, `wide(t)` px of it: dark, an edge that shines, and the light that still runs in it. */
function tape(a: Art, line: (t: number) => Pt, wide: (t: number) => number, n: number, o: { live: boolean; from?: number }) {
  for (const pass of [0, 1]) for (let i = 0; i <= n; i++) {
    const t = i / n
    const [x, y] = line(t)
    const [x1, y1] = line(Math.min(1, t + 0.01))
    const l = Math.hypot(x1 - x, y1 - y) || 1
    const [nx, ny] = [-(y1 - y) / l, (x1 - x) / l]
    const w = wide(t) / 2
    if (!pass) { for (let k = -w - 1; k <= w + 1; k += 0.5) a.set(x + nx * k, y + ny * k, I.dark); continue }
    for (let k = -w; k <= w; k += 0.5) {
      const e = Math.abs(k) > w - 0.75 && w > 0.9
      a.set(x + nx * k, y + ny * k, e ? (k < 0 ? I.tapeW : I.tapeE) : w > 2.4 && Math.abs(k) < 1.1 && o.live ? I.run0 + ((((Math.floor(t * n * 0.2) + (o.from ?? 0)) % 12) + 12) % 12) : Math.abs(k) < w * 0.45 ? I.tape3 : I.tape2)
    }
  }
}

const bezier = (a: Pt, b: Pt, c: Pt, d: Pt) => (t: number): Pt => {
  const s = 1 - t
  const [p, q, r, u] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
  return [a[0] * p + b[0] * q + c[0] * r + d[0] * u, a[1] * p + b[1] * q + c[1] * r + d[1] * u]
}

/** The tape that ran past here: out of the machines on both sides, pulled thinner and thinner, and into the hole. `pose`: how it shivers. */
function strained(pose: number): Art {
  const a = new Art(GW, GH)
  const j = pose ? 1 : 0
  // What still holds, right across.
  for (const [x0, y0, x1, y1, sag, w, from] of [[38, 41, 100, 24, 4, 1.5, 0], [36, 45, 101, 43, 3, 2.8, 5]] as const) {
    tape(a, bezier([x0, y0], [54, y0 + sag + j], [82, y1 + sag - j], [x1, y1]), t => w * (0.4 + 1.2 * Math.abs(t - 0.5)) + 0.5, 110, { live: true, from })
  }
  // What did not: two ends, curled up as tape does.
  for (const [x, y, d, s] of [[43, 27, 1, 0.6], [92, 33, -1, 0.5]] as const) for (let q = 0; q < 46; q++) {
    const t = q / 46
    const r = 6 * (1 - t) + 0.6
    const th = t * 9 * d + (pose ? s * 0.4 : 0) + (d > 0 ? Math.PI : 0)
    a.rect(x + 6 * d + Math.cos(th) * r, y - 5 + Math.sin(th) * r * 0.9, 2, 1, q % 7 < 2 ? I.tapeW : I.tape3)
  }
  return a
}

/** The band on the wall, from the machine on either side to the edge of the hole; whole again once it is shut, and spliced. */
function band(live: boolean): Art {
  const a = new Art(GW, GH)
  const y = 47
  if (live) {
    const thin = (t: number) => 9 - 6.4 * Math.max(0, t - 0.25) ** 1.4 + Math.sin(t * 26) * t * 0.8
    tape(a, bezier([0, y], [14, y], [24, y + 1], [38, y - 5]), thin, 60, { live, from: 0 })
    tape(a, bezier([GW, y - 1], [122, y - 1], [112, y + 1], [99, y - 6]), thin, 60, { live, from: 6 })
    return a
  }
  tape(a, bezier([0, y], [46, y], [90, y - 1], [GW, y - 1]), () => 9, 190, { live: true })
  // (It has been stretched, and stays so: it will never lie flat there.)
  for (let x = 44; x < 94; x++) if (x % 5 < 2) a.over((u, v) => (u | 0) === x && v > y - 5 && v < y + 4 && (v | 0) % 3 !== x % 3, I.tape1)
  a.fill((u, v) => Math.abs(u - 68 - (v - y) * 0.45) < 8 && Math.abs(v - y + 0.5) < 6, (u, v) => {
    const k = Math.abs(u - 68 - (v - y) * 0.45)
    const e = Math.abs(v - y + 0.5)
    return k > 7 || e > 5 ? I.dark : k > 6 || e > 4 ? I.cut : (u | 0) % 4 === 0 && v > y + 1 ? I.kr1 : k < 0.8 ? I.redD : (u + v) % 6 < 1 ? I.cr1 : I.cr2
  })
  return a
}

/** Where it has closed: the wall is swollen there, with a long burnt seam in it, a thread of hiss at the bottom of the seam, and strips of tape over it to be sure. */
function scar(): Art {
  const a = new Art(GW, GH)
  const crest = (x: number) => 23 + 26 * Math.abs((x - 67) / 43) ** 2.4 + Math.round(rnd(Math.floor(x / 7), 1, 21) * 2)
  const seam = (x: number) => Math.round(34.5 - (x - 67) * 0.05 + Math.sin(x * 0.27) * 1.8 + (rnd(Math.floor(x / 3), 5, 22) - 0.5) * 3)
  a.fill((x, y) => y > crest(x), I.dark)
  a.fill((x, y) => y > crest(x) + 1, (x, y) => {
    const d = y - crest(x)
    if (d < 2) return I.cut
    // (Its folds all run to the seam.)
    const fold = Math.sin((x - 67) * 0.75 + (y - 34) * (x < 67 ? 0.5 : -0.5) + rnd(Math.floor(x / 9), 3, 23) * 2)
    return fold > 0.93 ? I.dark : tone([I.vi0, I.vi1, I.vi2, I.vi3], 0.72 - d * 0.03 + fold * 0.13, x | 0, y | 0)
  })
  const [from, to] = [36, 100]
  // Soot, in dots, thickest at the seam.
  a.over((x, y) => x > from - 5 && x < to + 5 && y > crest(x) + 4 && rnd(x | 0, y | 0, 3) > 0.3 + Math.abs(y - 1 - seam(x)) / 7, I.dark)
  for (let x = from; x < to; x++) {
    const y = seam(x)
    const thin = Math.min(1, (x - from) / 9, (to - x) / 9)
    const lip = Math.round((1 + rnd(x >> 1, 6, 22) * 2.4) * thin)
    a.rect(x, y - 1 - lip, 1, 1, I.dark).rect(x, y - lip, 1, lip, I.torn)
    const low = Math.round((0.6 + rnd(x >> 1, 7, 22) * 1.8) * thin)
    a.rect(x, y, 1, 2, I.dark).rect(x, y + 2, 1, low, I.tornS).set(x, y + 2 + low, I.dark)
    if (thin === 1) a.set(x, y + (x % 5 < 2 ? 1 : 0), I.hiss0 + ((x * 3) % 8))
  }
  for (const [cx, lean, tall] of [[48, 0.35, 7], [67, -0.2, 8], [87, 0.28, 7]] as const) {
    const cy = seam(cx) + 1
    const u = (x: number, y: number) => Math.abs(x - cx - (y - cy) * lean)
    a.fill((x, y) => y > crest(x) + 3 && u(x, y) < 3.4 && Math.abs(y - cy) < tall, I.dark)
    a.fill((x, y) => y > crest(x) + 4 && u(x, y) < 2.5 && Math.abs(y - cy) < tall - 1 - rnd(x | 0, cx, 4) * 1.6, (x, y) => (u(x, y) > 1.6 ? I.cr1 : Math.abs(y - cy) < 1 ? I.kr1 : (x + y * 2) % 7 < 1 ? I.cr0 : I.kr3))
  }
  return a
}

/** What came out of it and lies there: tape by the armful, round and over itself as it falls, and scraps of the wall. */
function heap(live: boolean, salt: number): Art {
  const a = new Art(104, 30)
  for (let i = 0; i < 4; i++) {
    const deep = 7 + i * 5.2
    const reach = 34 + rnd(i, 1, salt) * 14
    const turns = 3 + Math.floor(rnd(i, 2, salt) * 3)
    const flip = i % 2 ? -1 : 1
    const wild = (t: number, k: number) => Math.sin(t * 11 + i * 2 + k + salt) * 0.35 + 0.9
    tape(a, t => [52 + flip * ((t - 0.5) * 2 * reach + Math.cos(t * turns * Math.PI * 2) * 8 * wild(t, 0)), deep + Math.sin(t * turns * Math.PI * 2 + i) * 4.6 * wild(t, 2)], () => (i % 2 ? 1.2 : 1.8), 210, { live: false })
    if (live && i % 2 === salt % 2) for (let q = 0; q < 210; q++) {
      const t = q / 210
      a.set(52 + flip * ((t - 0.5) * 2 * reach + Math.cos(t * turns * Math.PI * 2) * 8 * wild(t, 0)), deep + Math.sin(t * turns * Math.PI * 2 + i) * 4.6 * wild(t, 2), I.run0 + (Math.floor(q / 6) % 12))
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = 14 + (i + rnd(i, 7, salt) * 0.8) * 20
    const y = 4 + rnd(i, 8, salt) * 17
    const poly: Pt[] = [[x, y + 3], [x + 2, y], [x + 7, y + 1], [x + 8 + rnd(i, 9, salt) * 3, y + 4], [x + 4, y + 5]]
    a.fill((u, v) => inside(poly, u, v) || off(poly, u, v) < 1, I.dark, box(poly, 1.5))
    a.fill((u, v) => inside(poly, u, v), (u, v) => (u - x > 7 ? (live ? ember(u, v) : I.kr0) : v - y > 3 ? I.cr0 : I.cr1), box(poly))
  }
  return a
}

/** Two lengths of it still hang out over the lip. */
function drool(): Art {
  const a = new Art(GW, GH)
  for (const [x, y, dx, w] of [[52, 45, -7, 2.6], [84, 46, 12, 2], [76, 49, 2, 1.4]] as const) tape(a, bezier([x, y], [x + dx * 0.2, y - 3], [x + dx, y + 2], [x + dx, GH]), t => 0.6 + w * Math.abs(Math.cos(t * 5 + x)), 40, { live: true, from: x })
  return a
}

const HISS_VS = /* glsl */ `
varying vec2 vPx;
uniform vec2 uSize;
void main() {
  vPx = vec2(uv.x, 1.0 - uv.y) * uSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const HISS_FS = /* glsl */ `
varying vec2 vPx;
uniform sampler2D uDeep;     // how far inside the edge of the last sheet, px, times 6
uniform vec2 uMid;
uniform float uT, uEyes, uSideBMix;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float deep(vec2 p) { return texelFetch(uDeep, ivec2(clamp(p, vec2(0.0), vec2(${GW - 1}.0, ${GH - 1}.0))), 0).r * 42.5; }
void main() {
  vec2 p = floor(vPx);
  float d = deep(p);
  if (d <= 0.0) discard;
  float tick = floor(uT * 8.0);
  // Now and then a few lines of it slip.
  float slip = floor((h(vec2(floor(p.y / 3.0), floor(tick / 3.0))) - 0.5) * 14.0) * step(0.8, h(vec2(floor(p.y / 7.0), floor(tick / 2.0) + 9.0)));
  vec2 q = vec2(p.x + slip, p.y) - uMid;
  q.y *= ${GATE_TALL};
  float r = length(q * vec2(0.62, 1.0));
  // It comes toward us: rings, in the static's own dots, out of a dark that is a long way off.
  float ring = 0.5 + 0.5 * sin(7.5 * log(r + 2.0) - uT * 3.2);
  float dark = smoothstep(10.0, 1.0, r);
  float roll = smoothstep(0.86, 1.0, sin((p.y / ${GH}.0) * 6.283 + uT * 1.1));
  float n = h(vec2(floor((p.x + slip) / 2.0), p.y) + tick * vec2(17.0, 5.0));
  float v = n * (0.5 + 0.66 * ring) * (1.0 - 0.8 * dark) * (1.0 - 0.55 * roll);
  vec3 a = v < 0.16 ? vec3(0.043, 0.024, 0.086) : v < 0.32 ? vec3(0.227, 0.031, 0.125) : v < 0.5 ? vec3(0.44, 0.10, 0.27) : v < 0.68 ? vec3(0.60, 0.46, 0.66) : vec3(1.0, 0.93, 0.92);
  vec3 b = v < 0.16 ? vec3(0.012, 0.016, 0.063) : v < 0.32 ? vec3(0.03, 0.08, 0.26) : v < 0.5 ? vec3(0.10, 0.32, 0.62) : v < 0.68 ? vec3(0.18, 0.78, 0.94) : vec3(0.93, 1.0, 1.0);
  // The last sheet's shade lies on it, deep under the upper edge, and past that the light of the fire.
  float over = deep(p - vec2(0.0, 4.0));
  if (d < 1.2 || over <= 0.0) { a *= 0.22; b *= 0.22; }
  else if (d < 5.0 && n > 0.45 + d * 0.1) { a = mix(a, vec3(0.86, 0.14, 0.22), 0.8); b = mix(b, vec3(1.0, 0.18, 0.63), 0.8); }
  // Somebody. Two slits, at the end of it.
  vec2 e = vec2(abs(p.x - uMid.x + 0.5) - 5.0, p.y - uMid.y - 1.0);
  if (uEyes > 0.0 && r < 13.0) {
    if (n < 0.75) { a = vec3(0.043, 0.024, 0.086); b = vec3(0.012, 0.016, 0.063); }
    if (e.x > -2.5 && e.x < 2.5 && abs(e.y + floor(e.x * 0.5 + 0.5)) < uEyes) { a = vec3(1.0, 0.23, 0.36); b = vec3(1.0, 0.32, 0.70); }
  }
  gl_FragColor = vec4(mix(a, b, uSideBMix), 1.0);
}`

/** The static in the hole. */
function hiss(ctx: ZoneBuildContext, x: number, z: number) {
  const hole = mouth(0.87, 7)
  const bytes = new Uint8Array(GW * GH)
  for (let y = 0; y < GH; y++) for (let i = 0; i < GW; i++) if (inside(hole, i + 0.5, y + 0.5)) bytes[y * GW + i] = Math.min(255, 1 + Math.round(off(hole, i + 0.5, y + 0.5) * 6))
  const deep = new THREE.DataTexture(bytes, GW, GH, THREE.RedFormat, THREE.UnsignedByteType)
  deep.unpackAlignment = 1
  deep.needsUpdate = true
  const mat = new THREE.ShaderMaterial({
    vertexShader: HISS_VS, fragmentShader: HISS_FS,
    uniforms: { uDeep: { value: deep }, uSize: { value: new THREE.Vector2(GW, GH) }, uMid: { value: new THREE.Vector2(...MID) }, uT: { value: 0 }, uEyes: { value: 0 }, uSideBMix: PAPER_UNIFORMS.uSideBMix },
  })
  const geo = new THREE.PlaneGeometry(GW / 16, (GH / 16) * GATE_TALL)
  geo.translate(x + GW / 32, (GH / 32) * GATE_TALL, z)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'gate-static'
  // (Drawn once from anywhere in the map, so that its shader is there before one walks in on it.)
  mesh.frustumCulled = false
  mesh.onAfterRender = () => { mesh.frustumCulled = true }
  for (const r of [deep, geo, mat]) ctx.trackDisposable(r)
  ctx.addDynamic(mesh)
  return { mesh, u: mat.uniforms }
}

/** It screams, it shrinks, it folds shut: seconds of each. */
const SCREAM = 0.5
const SHRINK = 1.1

function gate(ctx: ZoneBuildContext, cards: Cards, beats: Map<string, Beat>, p: Prop, there: (s: GameState) => boolean) {
  const x = p.x + (p.w ?? 6) / 2 - MID[0] / 16
  const z = 1.14
  const room = cellOf(ctx, p.x, p.y)
  const keys = { open: `${room},open`, a: `${room},a`, b: `${room},b`, heap: `${room},heap`, shut: `${room},shut` }

  const put = (a: Art, at: number, chunk: string) => up(cards, a, x, 0, at, chunk, { tall: GATE_TALL })

  const back = [[0.86, 7, I.cut2, I.ply2, I.pit1], [0.91, 5, I.cut1, I.ply1, I.ply2], [0.955, 3, I.cut0, I.ply0, I.ply1]] as const
  // (The nearest first: what it hides is then not painted under it.)
  put(drool(), z + 0.44, keys.open)
  put(flaps(), z + 0.34, keys.open)
  put(band(true), z + 0.2, keys.open)
  for (const i of [2, 1, 0]) { const [k, salt, edge, face, low] = back[i]!; put(ply(k, salt, edge, face, low), z + 0.05 + i * 0.09, keys.open) }
  for (const [i, key] of [keys.a, keys.b].entries()) put(strained(i), z + 0.4, key)
  put(scar(), z + 0.1, keys.shut)
  put(band(false), z + 0.24, keys.shut)
  // (Nobody can walk in the two rows before it: this is why.)
  const cx = x + MID[0] / 16
  for (const live of [true, false]) {
    const chunk = live ? keys.heap : keys.shut
    for (const [salt, y, dz] of [[3, 0.05, 2.05], [12, 0.15, 1.9]] as const) cards.lay(heap(live, salt), { x: cx + (salt % 5) * 0.1 - 0.2, z: dz, y, bare: 0, chunk })
  }

  const still = hiss(ctx, x, z)
  const top = Number(room.split(',')[1]) * ctx.def.cell!.h
  /** Since it began to close, s: it waits for the line that says so. */
  let shut = there(ctx.state) ? -1 : 99
  let last = -1
  ctx.addAnimator((u) => {
    const dt = last < 0 ? 0 : Math.max(0, Math.min(0.2, u.stopTime - last))
    last = u.stopTime
    if (there(u.s)) shut = -1
    else if (u.reduced) shut = 99
    else if (shut < 0) shut = gateClosing(u.s) ? 0 : -1
    else shut += dt
    still.u.uT!.value = u.stopTime
    // Every so often somebody looks out, and blinks.
    const e = u.stopTime % 13
    still.mesh.visible = top <= u.s.zone.y && pull(still.mesh, u)
    still.u.uEyes!.value = shut >= 0 || e < 9.6 || u.reduced ? 0 : e < 9.8 || e > 12.4 || (e > 11 && e < 11.15) ? 0.6 : 1.6
  })
  /** The hole and all that hangs in it, drawn together about its middle. */
  const pull = (mesh: THREE.Object3D, u: ZoneUpdateState): boolean => {
    let sx = 1
    let sy = 1
    if (shut >= 0) {
      const t = shut < SCREAM ? 0 : (shut - SCREAM) / SHRINK
      if (t >= 1) return false
      const cry = shut < SCREAM ? Math.sin(u.stopTime * 40) * 0.05 + 0.08 : 0
      sx = (1 + cry) * (1 - t * t * 0.97)
      sy = (1 + cry * 0.5) * (1 - t * t * t * 0.55)
    }
    mesh.scale.set(sx, sy, 1)
    mesh.position.set(cx * (1 - sx), 0, 0)
    return true
  }
  beats.set(keys.open, pull)
  // (The strands shiver, never faster than the eye would mind.)
  beats.set(keys.a, (m, u) => pull(m, u) && (u.reduced || Math.floor(u.stopTime * 4) % 3 !== 0))
  beats.set(keys.b, (m, u) => pull(m, u) && !u.reduced && Math.floor(u.stopTime * 4) % 3 === 0)
  beats.set(keys.heap, () => shut < SCREAM + SHRINK)
  beats.set(keys.shut, () => shut >= SCREAM + SHRINK)
  const open = () => (shut < 0 ? 1 : Math.max(0, 1 - Math.max(0, shut - SCREAM) / SHRINK))
  ctx.addLight({ x: cx, y: 2.2, z: 1.6, r: 6.5, color: '#ff3b5c', a: 0.8, pulseAmp: 0.2, pulseHz: 0.27, level: open })
  ctx.addLight({ x: cx, y: 1.9, z: 2.2, r: 3.4, color: '#e8b0ff', a: 0.5, level: open })
  ctx.addLight({ x: cx, y: 2.4, z: 1, r: 3, color: '#b08cf0', a: 0.4, level: () => 1 - open() })
}

// ---- The lift ------------------------------------------------------------------------------------------------------

/** A shaft with its back to the north, 28 by 40: two rails, a cable, a lamp over it that says where it goes. */
function shaft(): Art {
  const a = new Art(28, 40)
  a.rect(2, 9, 24, 31, I.dark).fill((x, y) => x > 6 && x < 22 && y > 11, (x, y) => tone([I.dark, I.vi0, I.vi1, I.cyaD], (y - 10) / 44, x | 0, y | 0))
  for (const x of [2, 22]) a.rect(x, 9, 4, 31, I.st1).rect(x + 1, 9, 1, 31, I.st4).rect(x + 2, 9, 1, 31, I.st3)
  for (let y = 12; y < 40; y += 6) for (const x of [2, 25]) a.set(x, y, I.ambL)
  for (const x of [11, 16]) for (let y = 9; y < 40; y++) a.set(x, y, y % 3 ? I.st2 : I.st4)
  a.rect(0, 0, 28, 11, I.dark).rect(1, 1, 26, 9, I.st1).rect(2, 2, 24, 7, I.vi0)
  return write(a, 'UP', 4, 2, I.cyaL).cut()
}
/** What moves: arrows on their way up the shaft, one over the floor, and the one in the lamp. `k` of three. */
function arrows(a: Art, xs: readonly number[], y0: number, y1: number, k: number, ink: (n: number) => number): Art {
  for (let n = 0, y = y1 + 3 - k * 3; y > y0 - 3; y -= 9, n++) for (const x of xs) for (let q = 0; q < 4; q++) for (const s of [-1, 1]) for (const t of [0, 1]) {
    const yy = y + q + t
    if (yy >= y0 && yy < y1) a.set(x + (s < 0 ? -q - 1 : q), yy, ink(n))
  }
  return a
}

function lift(ctx: ZoneBuildContext, cards: Cards, beats: Map<string, Beat>, p: Prop, there: (s: GameState) => boolean) {
  const key = `${cellOf(ctx, p.x, p.y)},lift`
  // (Not before the Gate goes.)
  const runs = (s: GameState) => there(s) && gateClosing(s)
  const z = Math.floor(p.y) + 0.06
  up(cards, shaft(), p.x - 14 / 16, 0.02, z, key)
  const plate = new Art(18, 18)
  plate.rect(0, 0, 18, 18, I.dark).rect(1, 1, 16, 16, I.st2).rect(2, 2, 14, 14, I.st1)
  for (let i = -18; i < 18; i += 6) plate.over((x, y) => (x < 3 || x > 15 || y < 3 || y > 15) && (((x + y - i) % 6) + 6) % 6 < 3, I.ambD)
  plate.cut()
  cards.lay(plate, { x: p.x, z: p.y, y: 0.14, thick: 0.1, bare: 0, chunk: key })
  beats.set(key, (_, u) => runs(u.s))
  for (let k = 0; k < 3; k++) {
    const a = arrows(new Art(28, 40), [14], 12, 38, k, n => (n % 3 === 0 ? I.cyaL : I.cyaD))
    arrows(a, [21], 2, 9, k, () => I.grnL)
    up(cards, a, p.x - 14 / 16, 0.02, z + 0.03, `${key}${k}`)
    cards.lay(arrows(new Art(18, 18), [9], 3, 15, k, () => I.cyaL), { x: p.x, z: p.y, y: 0.16, bare: 0, chunk: `${key}${k}` })
    beats.set(`${key}${k}`, (_, u) => runs(u.s) && Math.floor(u.stopTime * 4) % 3 === k)
  }
  ctx.addLight({ x: p.x, y: p.y, z: 0.7, r: 3.4, color: '#2ff3ff', a: 0.9, pulseAmp: 0.1, pulseHz: 0.6, level: u => (runs(u.s) ? 1 : 0) })
}
