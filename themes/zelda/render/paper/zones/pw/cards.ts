/**
 * Things cut from paper: pictures in ink numbers (`Art`), and the plies they are stood up as (`Cards`).
 *
 * An `Art` is drawn from its top left, y down. `cut()` gives it the scissor-cut rim every loose thing in this game has:
 * one px of cream along every edge. A thing is a few of them, one before the other, a few hundredths of a tile apart,
 * so it has a thickness and a shade of its own when the camera goes by.
 */
import * as THREE from 'three'
import { I } from './inks'

export const PX = 16
/** Everything that stands leans back this much, as the trees do. */
const TILT = (10 * Math.PI) / 180
const LEAN = Math.sin(TILT)
const UP = Math.cos(TILT)
/** Seen from above a thing looks shorter than it is, so what stands is made this much taller. */
const TALL = 1.25

export class Art {
  readonly px: Uint8Array
  constructor(readonly w: number, readonly h: number) { this.px = new Uint8Array(w * h) }
  get(x: number, y: number): number { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x]! : 0 }
  set(x: number, y: number, c: number): this { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; return this }
  rect(x: number, y: number, w: number, h: number, c: number): this {
    for (let j = Math.max(0, Math.round(y)); j < Math.min(this.h, Math.round(y + h)); j++) for (let i = Math.max(0, Math.round(x)); i < Math.min(this.w, Math.round(x + w)); i++) this.px[j * this.w + i] = c
    return this
  }
  /** Fill wherever `on` says so; `c` may be an ink or a choice of one. `at`: look no further than this box (x0, y0, x1, y1). */
  fill(on: (x: number, y: number) => boolean, c: number | ((x: number, y: number) => number), at?: readonly [number, number, number, number]): this {
    const x0 = at ? Math.max(0, Math.floor(at[0])) : 0
    const x1 = at ? Math.min(this.w, Math.ceil(at[2])) : this.w
    const y1 = at ? Math.min(this.h, Math.ceil(at[3])) : this.h
    for (let y = at ? Math.max(0, Math.floor(at[1])) : 0; y < y1; y++) for (let x = x0; x < x1; x++) if (on(x + 0.5, y + 0.5)) this.px[y * this.w + x] = typeof c === 'number' ? c : c(x + 0.5, y + 0.5)
    return this
  }
  /** Only where something is drawn already. */
  over(on: (x: number, y: number) => boolean, c: number | ((x: number, y: number) => number)): this { return this.fill((x, y) => this.px[(y | 0) * this.w + (x | 0)] !== 0 && on(x, y), c) }
  disc(cx: number, cy: number, r: number, c: number, ry = r): this { return this.fill((x, y) => ((x - cx) / r) ** 2 + ((y - cy) / ry) ** 2 < 1, c, [cx - r, cy - ry, cx + r, cy + ry]) }
  ring(cx: number, cy: number, r: number, thick: number, c: number, ry = r): this { return this.fill((x, y) => { const d = Math.hypot((x - cx) / r, (y - cy) / ry); return d < 1 && d > 1 - thick / r }, c, [cx - r, cy - ry, cx + r, cy + ry]) }
  poly(points: ReadonlyArray<readonly [number, number]>, c: number | ((x: number, y: number) => number)): this {
    return this.fill((x, y) => {
      let inside = false
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i]!
        const [xj, yj] = points[j]!
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
      }
      return inside
    }, c, [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))])
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number, thick = 1): this {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5) + 1
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n
      const y = y0 + ((y1 - y0) * i) / n
      if (thick <= 1) this.set(x, y, c)
      else this.rect(x - thick / 2, y - thick / 2, thick, thick, c)
    }
    return this
  }
  /** Rows of letters, each an ink; `.` is left. */
  rows(x: number, y: number, rows: readonly string[], inks: Record<string, number>, flip = false): this {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = inks[r[flip ? r.length - 1 - i : i]!]; if (c !== undefined) this.set(x + i, y + j, c) } })
    return this
  }
  /** Mirror the left half onto the right. */
  mirror(): this { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w >> 1; x++) this.px[y * this.w + this.w - 1 - x] = this.px[y * this.w + x]!; return this }
  /** The scissors have been round it: every pixel at an edge turns to `rim`. */
  cut(rim: number = I.cut): this {
    const was = this.px.slice()
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < this.w && y < this.h ? was[y * this.w + x]! : 0)
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (at(x, y) && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1))) this.px[y * this.w + x] = rim
    return this
  }
  /** Cut out along its printed line: `cut`, and the ink line inside it. */
  inked(rim: number = I.cut, ink: number = I.dark): this {
    this.cut(ink)
    const was = this.px.slice()
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < this.w && y < this.h ? was[y * this.w + x]! : 0)
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (at(x, y)) {
      const edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)
      const next = !at(x - 2, y) || !at(x + 2, y) || !at(x, y - 2) || !at(x, y + 2) || !at(x - 1, y - 1) || !at(x + 1, y - 1) || !at(x - 1, y + 1) || !at(x + 1, y + 1)
      if (edge || next) this.px[y * this.w + x] = edge ? rim : ink
    }
    return this
  }
  /** A step of shade inside the rim, down the right side and along the foot; light down the left and along the top. */
  bevel(light: number, dark: number): this {
    const was = this.px.slice()
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < this.w && y < this.h ? was[y * this.w + x]! : 0)
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!at(x, y)) continue
      if (!at(x + 2, y) || !at(x, y + 2)) this.px[y * this.w + x] = dark
      else if (!at(x - 2, y) || !at(x, y - 2)) this.px[y * this.w + x] = light
    }
    return this
  }
}

/** A tone out of a ramp, dark to light, set in dots between two steps: `k` is 0 to 1. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export const tone = (ramp: readonly number[], k: number, x: number, y: number): number => {
  const v = Math.max(0, Math.min(0.999, k)) * (ramp.length - 1) + (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16
  return ramp[Math.min(ramp.length - 1, Math.floor(v))]!
}
export const RAMP = {
  steel: [I.st0, I.st1, I.st2, I.st3, I.st4], plastic: [I.pl0, I.pl1, I.pl2, I.pl3, I.pl4],
  red: [I.rd0, I.rd1, I.rd2, I.rd3], orange: [I.or0, I.or1, I.or2, I.or3], green: [I.gn0, I.gn1, I.gn2, I.gn3],
  violet: [I.vi0, I.vi1, I.vi2, I.vi3], kraft: [I.kr0, I.kr1, I.kr2, I.kr3], cream: [I.cr0, I.cr1, I.cr2], tape: [I.tape0, I.tape1, I.tape2, I.tape3],
} as const

interface Slot { u: number; v: number; w: number; h: number }
type P3 = readonly [number, number, number]

export interface StandOpts {
  /** Middle of its foot. */
  x: number
  z: number
  y?: number
  /** Texels to a tile (16). A big thing may be drawn coarser, never finer. */
  scale?: number
  /** How many plies of card stand behind it, each a step darker. */
  thick?: number
  sway?: number
  bare?: number
  tint?: number
  /** Stand straight up instead of leaning back. */
  upright?: boolean
  flip?: boolean
  side?: Side
  chunk?: string
}

/** There on one side of the tape only: it goes dot by dot as the tape turns. */
export type Side = 'A' | 'B'
const ONLY = { A: 2, B: 4 } as const

const ATLAS_W = 1024

/** Collects the plies of one map in one mesh a chunk. */
export class Cards {
  bytes = new Uint8Array(ATLAS_W * 256)
  private x = 0
  private y = 0
  private shelf = 0
  private slots = new Map<Art, Slot>()
  private chunks = new Map<string, { pos: number[]; norm: number[]; uv: number[]; at: number[]; idx: number[] }>()
  constructor(private groundY: (x: number, z: number) => number, private bareAt: (x: number, z: number) => number) {}

  /** How unprinted a card at (x, z) is (one that turns is built round its own middle and has to be told). */
  bareOf(x: number, z: number): number { return this.bareAt(x, z) }

  get atlas() { const h = this.y + this.shelf + 1; return { ink: this.bytes.slice(0, ATLAS_W * h), w: ATLAS_W, h } }

  slot(a: Art): Slot {
    const known = this.slots.get(a)
    if (known) return known
    if (this.x + a.w + 1 > ATLAS_W) { this.x = 0; this.y += this.shelf; this.shelf = 0 }
    this.shelf = Math.max(this.shelf, a.h + 1)
    while ((this.y + this.shelf + 1) * ATLAS_W > this.bytes.length) { const more = new Uint8Array(this.bytes.length * 2); more.set(this.bytes); this.bytes = more }
    const s = { u: this.x, v: this.y, w: a.w, h: a.h }
    for (let y = 0; y < a.h; y++) this.bytes.set(a.px.subarray(y * a.w, (y + 1) * a.w), (s.v + y) * ATLAS_W + s.u)
    this.x += a.w + 1
    this.slots.set(a, s)
    return s
  }

  /** Any four corners: top left, bottom left, bottom right, top right. `chunk` names a mesh of its own. */
  quad(a: Art, tl: P3, bl: P3, br: P3, tr: P3, o: { tint?: number; bare?: number; sway?: number; swayFoot?: number; phase?: number; chunk?: string; flip?: boolean; side?: Side; crop?: readonly [number, number, number, number] } = {}): void {
    const s = this.slot(a)
    const cx = (tl[0] + br[0]) / 2
    const cz = (tl[2] + br[2]) / 2
    const key = o.chunk ?? `${Math.floor(cx / 16)},${Math.floor(cz / 16)}`
    let c = this.chunks.get(key)
    if (!c) this.chunks.set(key, (c = { pos: [], norm: [], uv: [], at: [], idx: [] }))
    const e1 = [br[0] - bl[0], br[1] - bl[1], br[2] - bl[2]] as const
    const e2 = [tl[0] - bl[0], tl[1] - bl[1], tl[2] - bl[2]] as const
    let nx = e1[1] * e2[2] - e1[2] * e2[1]
    let ny = e1[2] * e2[0] - e1[0] * e2[2]
    let nz = e1[0] * e2[1] - e1[1] * e2[0]
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l; ny /= l; nz /= l
    const i = c.pos.length / 3
    c.pos.push(...tl, ...bl, ...br, ...tr)
    const [x0, y0, x1, y1] = o.crop ?? [0, 0, a.w, a.h]
    const [ua, ub] = o.flip ? [s.u + x1, s.u + x0] : [s.u + x0, s.u + x1]
    c.uv.push(ua, s.v + y0, ua, s.v + y1, ub, s.v + y1, ub, s.v + y0)
    const bare = o.bare ?? this.bareAt(cx, cz)
    for (let k = 0; k < 4; k++) { c.norm.push(nx, ny, nz); c.at.push(bare, (o.tint ?? 1) + (o.side ? ONLY[o.side] : 0), k === 0 || k === 3 ? o.sway ?? 0 : o.swayFoot ?? 0, o.phase ?? 0) }
    c.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** Stand a picture up, facing the audience. */
  stand(a: Art, o: StandOpts): void {
    const per = o.scale ?? PX
    const wide = a.w / per
    const high = (a.h / per) * TALL
    const foot = o.y ?? this.groundY(o.x, o.z) - 0.02
    const lean = o.upright ? 0 : LEAN
    const up = o.upright ? 1 : UP
    for (let k = o.thick ?? 1; k >= 0; k--) {
      const z = o.z - k * 0.07
      const y = foot + k * 0.012
      this.quad(a, [o.x - wide / 2, y + high * up, z - high * lean], [o.x - wide / 2, y, z], [o.x + wide / 2, y, z], [o.x + wide / 2, y + high * up, z - high * lean],
        { tint: (o.tint ?? 1) * (k ? 0.5 : 1), sway: o.sway, phase: o.x * 0.37, bare: o.bare, flip: o.flip, side: o.side, chunk: o.chunk })
    }
  }

  /** Lay a picture down, its top to the north, `y` over the ground, with `thick` of card under it. */
  lay(a: Art, o: { x: number; z: number; y?: number; thick?: number; scale?: number; bare?: number; tint?: number; chunk?: string; steps?: number; side?: Side }): void {
    const per = o.scale ?? PX
    const w = a.w / per / 2
    const h = a.h / per / 2
    const y = o.y ?? this.groundY(o.x, o.z) + 0.05
    const steps = o.steps ?? 2
    for (let k = steps; k >= 0; k--) {
      const yy = y - (k / Math.max(1, steps)) * (o.thick ?? 0)
      if (k && !o.thick) continue
      this.quad(a, [o.x - w, yy, o.z - h], [o.x - w, yy, o.z + h], [o.x + w, yy, o.z + h], [o.x + w, yy, o.z - h], { tint: (o.tint ?? 1) * (k ? 0.55 : 1), bare: o.bare, chunk: o.chunk, side: o.side })
    }
  }

  /** A stack of cut card, `top` on it: every sheet two px under the last, its cut edge and the dark under it. What is round or thick in this wood is made so. */
  pile(top: Art, o: { x: number; z: number; from?: number; to: number; edge?: number; bare?: number }): void {
    const under = new Art(top.w, top.h)
    top.px.forEach((c, i) => { if (c) under.px[i] = I.dark })
    under.cut(o.edge ?? I.ply)
    const n = Math.max(1, Math.round((o.to - (o.from ?? 0.05)) * 8))
    for (let k = n; k >= 0; k--) this.lay(k ? under : top, { x: o.x, z: o.z, y: o.to - k / 8, bare: o.bare })
  }

  geometries(): Array<{ key: string; geometry: THREE.BufferGeometry }> {
    return [...this.chunks].map(([key, c]) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(c.norm, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2))
      g.setAttribute('aCard', new THREE.Float32BufferAttribute(c.at, 4))
      g.setIndex(c.idx)
      g.computeBoundingSphere()
      return { key, geometry: g }
    })
  }
}
