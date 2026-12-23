/** What every room's scenery is hung with: three rails of flat card at the back wall, the light on the floor, and people. */
import { dither, hash, mix, noise, Pix } from './pix'
import type { CardAt, RoomStage, Side } from './stage'

export interface RoomCtx {
  stage: RoomStage
  w: number
  h: number
  glow: string
  spark: string
  /** In the room's own tiles. */
  tile(x: number, y: number): string
  flag(f: string): boolean
}

/** The blackest card, and the one behind it. */
export const INKY = '#0a0716'
export const NIGHT = '#130e26'
/** The scissors' edge with light behind it. */
export const RIM = '#c4a4ae'
export const CREAM = '#f6efe2'

/** The rails, from the light forwards: how far south of the wall's back, how high its foot is, how far it leans back. */
const RAILS = [{ z: 0.3, y: 1.02, lean: 0.5 }, { z: 0.62, y: 0.7, lean: 0.46 }, { z: 0.99, y: 0.2, lean: 0.36 }] as const
const DOOR_H = 30

const wall = (t: string) => t === '#' || t === '%' || t === '^'

export class RoomSet {
  constructor(readonly room: RoomCtx) {}

  /** The columns of the back wall that are a way out. */
  doors(): Array<[number, number]> {
    const out: Array<[number, number]> = []
    let from = -1
    for (let x = 0; x <= this.room.w; x++) {
      const open = x < this.room.w && !wall(this.room.tile(x, 0))
      if (open && from < 0) from = x
      if (!open && from >= 0) { out.push([from, x]); from = -1 }
    }
    return out
  }

  /** A card the width of the room on one of the rails, with the way out cut through it. `p`'s foot is on the rail. */
  hang(p: Pix, rail: 0 | 1 | 2, o: Partial<CardAt> & { x?: number; solid?: boolean; rim?: string } = {}) {
    const { z, y, lean } = RAILS[rail]
    const x = o.x ?? 0
    const pics = o.frames ?? [p]
    if (!o.solid) for (const [a, b] of this.doors()) {
      const l = Math.round((a - x) * 16) - 3
      const r = Math.round((b - x) * 16) + 3
      if (r <= 0 || l >= p.w) continue
      for (const q of pics) {
        q.cut(l, q.h - DOOR_H, r - l, DOOR_H)
        q.cut(l + 2, q.h - DOOR_H - 2, r - l - 4, 2)
        const c = o.rim ?? mix(this.room.glow, INKY, 0.25)
        const edge = (ex: number, ey: number, w: number, h: number) => { q.g.save(); q.g.globalCompositeOperation = 'source-atop'; q.r(c, ex, ey, w, h); q.g.restore() }
        edge(l - 1, q.h - DOOR_H, 1, DOOR_H)
        edge(r, q.h - DOOR_H, 1, DOOR_H)
        edge(l + 2, q.h - DOOR_H - 3, r - l - 4, 1)
        edge(l, q.h - DOOR_H - 2, 2, 2)
        edge(r - 2, q.h - DOOR_H - 2, 2, 2)
      }
    }
    this.room.stage.card(p, { lean, ...o, x, y: o.y ?? y, z: o.z ?? z })
  }

  /** The light itself: a wall of it at the back, strong at the foot and gone at the top, its top edge torn. */
  glowWall(o: { h?: number; c?: string; c2?: string; k?: number; solid?: boolean } = {}) {
    const h = o.h ?? 64
    const c = o.c ?? this.room.glow
    const c2 = o.c2 ?? this.room.spark
    const p = new Pix(256, h)
    p.r(NIGHT, 0, 0, 256, h)
    const steps = [0.14, 0.24, 0.36, 0.5, 0.66]
    for (let y = 0; y < h; y++) for (let x = 0; x < 256; x++) {
      const up = (h - y) / h
      const v = (1 - up) * 1.15 * (o.k ?? 1) + (noise(x, y, 34, 3) - 0.5) * 0.5
      const s = v * steps.length
      const i = Math.min(steps.length - 1, Math.floor(s) - (dither(x, y, s - Math.floor(s)) ? 0 : 1))
      if (i >= 0) p.r(mix(NIGHT, dither(x, y, (noise(x, y, 60, 8) - 0.6) * 5) ? c2 : c, steps[i]!), x, y)
    }
    for (let x = 0; x < 256; x++) p.cut(x, 0, 1, Math.round(noise(x, 0, 13, 6) * 7))
    this.hang(p, 0, { solid: o.solid })
  }

  /** The light that falls on the floor, painted for the whole room; what is not floor stays dark. */
  floor(paint: (p: Pix) => void, o: { wave?: number; side?: Side; foot?: boolean } = {}) {
    const { w, h, tile, glow } = this.room
    const p = new Pix(w * 16, h * 16)
    p.r('#000', 0, 0, p.w, p.h)
    paint(p)
    if (o.foot !== false) {
      // What leaks out from under the lowest sheet.
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (wall(tile(x, y))) continue
        for (let i = 0; i < 16; i++) {
          const near = (n: number, gx: number, gy: number) => noise(gx, gy, 22, 40) > 0.3 && p.haze(mix('#000000', glow, 0.4 - n * 0.09), gx, gy, 1, 1, 1 - n * 0.18)
          if (wall(tile(x, y - 1))) for (let n = 0; n < 4; n++) near(n, x * 16 + i, y * 16 + n)
          if (wall(tile(x - 1, y))) for (let n = 0; n < 3; n++) near(n, x * 16 + n, y * 16 + i)
          if (wall(tile(x + 1, y))) for (let n = 0; n < 3; n++) near(n, x * 16 + 15 - n, y * 16 + i)
        }
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = tile(x, y)
      if (wall(t) || t === 'O' || t === '~') p.r('#000', x * 16, y * 16, 16, 16)
    }
    this.room.stage.floor(p, w, h, o.wave ?? 0, o.side ?? null)
  }
}

/** A pool of light with stepped edges: `k` in the middle, less at each of its rings. */
export function pool(p: Pix, c: string, x: number, y: number, rx: number, ry: number, k: number, rings = 5) {
  for (let i = 0; i < rings; i++) {
    const r = 1 - i / (rings + 1)
    p.ell(mix('#000000', c, (k * (i + 1)) / rings), x, y, rx * r, ry * r)
  }
}

/** Taped down: a strip of brown tape with torn ends, `turn` in px of slant along its length. */
export function strip(p: Pix, x: number, y: number, len: number, w: number, slant: number, o: { c?: string; hi?: string; lo?: string } = {}) {
  const c = o.c ?? '#7a4e34'
  for (let i = 0; i < len; i++) {
    const y0 = Math.round(y + (slant * i) / len)
    const ragged = i < 2 || i >= len - 2 ? Math.round(hash(i, y, 5) * 2) : 0
    if (i === 0 && hash(x, y, 1) > 0.5) continue
    p.r(c, x + i, y0 + ragged, 1, w - ragged * 2)
    p.r(o.hi ?? '#c08a5c', x + i, y0 + ragged)
    p.r(o.lo ?? '#4a2c22', x + i, y0 + w - 1 - ragged)
    if (hash(i >> 1, y, 9) > 0.8) p.r(o.lo ?? '#4a2c22', x + i, y0 + 2 + Math.floor(hash(i, y, 11) * Math.max(1, w - 4)), 1, 2)
  }
  p.r('#e0b080', x + len * 0.2, y + slant * 0.2 + 2, len * 0.3, 1)
}

/** Somebody from the shoulders up, about 13 by 14, standing on (x, y): one of eight sorts of person. */
export function bust(p: Pix, x: number, y: number, kind: number, c: string, eye: string | null, look = 0, rim?: string) {
  const w = [11, 13, 9, 12, 11, 13, 11, 12][kind]!
  const l = x - Math.floor(w / 2)
  p.r(c, l + 2, y - 5, w - 4, 1).r(c, l + 1, y - 4, w - 2, 1).r(c, l, y - 3, w, 3)
  p.r(c, x - 1, y - 6, 3, 2)
  p.r(c, x - 2, y - 11, 5, 5).r(c, x - 3, y - 10, 7, 3)
  if (kind === 0) p.r(c, x - 2, y - 13, 5, 2).r(c, x - 5, y - 11, 11, 1)
  if (kind === 1) p.r(c, x - 3, y - 12, 7, 3).r(c, x - 4, y - 10, 2, 6).r(c, x + 3, y - 10, 2, 6)
  if (kind === 2) p.r(c, x - 1, y - 13, 3, 2)
  if (kind === 3) p.r(c, x - 4, y - 12, 9, 1).r(c, x - 2, y - 16, 5, 4)
  if (kind === 4) p.r(c, x - 3, y - 12, 6, 2).r(c, x + 3, y - 13, 3, 3)
  if (kind === 5) p.r(c, x - 3, y - 12, 7, 2).r(c, x - 3, y - 7, 7, 3)
  if (kind === 6) p.r(c, x - 4, y - 10, 1, 3).r(c, x + 4, y - 10, 1, 3).r(c, x - 1, y - 12, 3, 1)
  if (kind === 7) p.r(c, x - 3, y - 13, 7, 2).r(c, x - 1, y - 14, 3, 1)
  if (rim) p.r(rim, x + 3, y - 10, 1, 3).r(rim, l + w - 1, y - 3, 1, 3).r(rim, l + w - 3, y - 5, 2, 1)
  if (eye) p.r(eye, x - 1 + look, y - 9).r(eye, x + 1 + look, y - 9)
}
export const PEOPLE = 8

/** Somebody whole, arms at the sides, 16 by about 31, standing on (x, y). `c` null cuts the shape out. */
export function person(p: Pix, x: number, y: number, c: string | null, kind = 0, k = 1) {
  const poly = (q: ReadonlyArray<readonly [number, number]>) => { const at = q.map(([a, b]) => [x + a * k, y + b * k] as const); if (c) p.poly(c, at); else p.cutPoly(at) }
  const ell = (a: number, b: number, rx: number, ry: number) => (c ? p.ell(c, x + a * k, y + b * k, rx * k, ry * k) : p.cutEll(x + a * k, y + b * k, rx * k, ry * k))
  ell(0, -26, 3.6, 4.4)
  poly([[-1.6, -23], [1.6, -23], [2, -20], [7.4, -18.4], [8, -9], [5.6, -9], [5, -15], [4.6, -10], [-4.6, -10], [-5, -15], [-5.6, -9], [-8, -9], [-7.4, -18.4], [-2, -20]])
  if (kind === 1) poly([[-4.4, -11], [4.4, -11], [6.6, -3], [-6.6, -3]])
  if (kind === 2) { poly([[-5.5, -28], [5.5, -28], [5.5, -26.8], [-5.5, -26.8]]); poly([[-3.4, -32.5], [3.4, -32.5], [3.4, -28], [-3.4, -28]]) }
  if (kind === 3) poly([[-4.4, -29], [4.4, -29], [5, -20], [3, -20], [3, -24], [-3, -24], [-3, -20], [-5, -20]])
  poly([[-4.6, -10.5], [4.6, -10.5], [4.8, 0], [1.4, 0], [0.4, -7], [-0.4, -7], [-1.4, 0], [-4.8, 0]])
}
