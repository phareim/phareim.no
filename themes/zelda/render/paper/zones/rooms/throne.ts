/**
 * The STATIC KING's room in the Shrine: a wall of old televisions, all of them looking at whoever comes in, and the
 * step in the middle of the floor with the Sun Prism on it, dark, and a cable from it to the wall.
 *
 * The sets are his strength (one of them goes out for each part of it that is gone, the outermost first) and go out as
 * he will. One dot is left on the middle one until the Gate in the Deep Lab is shut: as long as it is there, something
 * still draws on the Prism. Nobody says so.
 *
 * What is on the glass is one small picture with a face for each thing a set can show; a set is a quad that is moved
 * about on it (`FACES`). They give no light of their own but the three lamps the hall has always had.
 */
import * as THREE from 'three'
import type { GameState } from '../../../../types'
import { falling, has } from '../../../../engine/index'
import { OUT } from '../../../pics'
import { rnd } from '../../forestSheets'
import type { ZoneBuildContext, ZoneUpdateState } from '../types'
import { Art, type Cards, RAMP, type Side, tone } from '../pw/cards'
import { I } from '../pw/inks'
import type { Beat } from './deep'

/** The room's corner, and how much taller than wide what stands is (`Cards.stand`). */
const X = 16
const TALL = 1.25 / 16

// ---- What a set can show -------------------------------------------------------------------------------------------

const FACES = ['off', 'line', 'dot', 'left', 'mid', 'right', 'reels'] as const
type Face = (typeof FACES)[number]

/** All the faces side by side, each `w` by `h`. */
function faces(w: number, h: number): Art {
  const a = new Art(w * FACES.length, h)
  const m = (w - 1) / 2
  const c = (h - 1) / 2
  FACES.forEach((f, i) => {
    const x0 = i * w
    a.fill(x => x > x0 && x < x0 + w, (x, y) => ((x | 0) + (y | 0) * 2 - x0 < h ? I.pit2 : I.pit0))
    if (f === 'off') a.line(x0 + 1, 2, x0 + 2, 1, I.vi2).set(x0 + 3, 1, I.vi2)
    else if (f === 'line') a.rect(x0, Math.floor(c), w, 1, I.whtL)
    else if (f === 'dot') a.rect(x0 + Math.floor(m), Math.floor(c), w > 12 ? 2 : 1, w > 12 ? 2 : 1, I.whtL)
    else if (f === 'reels') {
      a.fill(x => x > x0 && x < x0 + w, I.vi0)
      const r = h * 0.3
      for (const [k, ink] of [[0.26, I.cyaL], [0.74, I.magL]] as const) {
        const cx = x0 + (w - 1) * k + 0.5
        a.ring(cx, c + 0.5, r + 0.4, 1, ink)
        a.set(cx - 0.5, c, I.run0 + (k < 0.5 ? 0 : 6))
      }
      a.rect(x0 + 1, h - 1, w - 2, 1, I.cyaD)
    } else {
      // Him: an eye in the snow, and the snow falls.
      a.fill(x => x > x0 && x < x0 + w, (x, y) => I.hiss0 + Math.floor(rnd(x | 0, y | 0, 5) * 8))
      const [rx, ry] = [w * 0.42, h * 0.4]
      const on = (x: number, y: number, k: number) => ((x - x0 - m - 0.5) / (rx * k)) ** 2 + ((y - c - 0.5) / (ry * k)) ** 2 < 1
      a.fill((x, y) => x > x0 && x < x0 + w && on(x, y, 1.32), I.dark)
      a.fill((x, y) => x > x0 && x < x0 + w && on(x, y, 1), I.magL)
      const px = x0 + Math.floor(m) + (f === 'left' ? -1 : f === 'right' ? 1 : 0) * Math.round(w * 0.17) - (w > 12 ? 1 : 0)
      const n = w > 12 ? 3 : 2
      a.rect(px, Math.round(c - n / 2 + 0.01), n, n + (h % 2 ? 1 : 0) - (n % 2 ? 1 : 0), I.dark)
      a.set(px, Math.round(c - n / 2 + 0.01), I.whtL)
    }
  })
  return a
}

// ---- The sets ------------------------------------------------------------------------------------------------------

type Ramp = readonly number[]
type Hand = (a: Art, x: number, y: number) => void
interface Box {
  /** Its case, px, and where the glass is in it. */
  w: number
  h: number
  glass: readonly [x: number, y: number]
  ramp: Ramp
  big?: boolean
  /** How far it reaches up over the case, and how long its legs are. */
  up?: number
  legs?: number
  /** What no other has, on the case (its corner is (x, y)), and what stands up from it. */
  own: Hand
  top?: Hand
}
const SMALL = [10, 7] as const
const BIG = [16, 11] as const
/** Round each: a line of ink, and the card outside it. */
const RIM = 2

/** Grow what is there by a pixel of `ink` all round. */
function round(a: Art, ink: number, corners: boolean) {
  const was = a.px.slice()
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < a.w && y < a.h ? was[y * a.w + x]! : 0)
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) || (corners && (at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1))))) a.set(x, y, ink)
  }
}

function box(b: Box): Art {
  const up = b.up ?? 0
  const legs = b.legs ?? 0
  const a = new Art(b.w + RIM * 2, b.h + up + legs + RIM * 2)
  const [x, y] = [RIM, up + RIM]
  const [gw, gh] = b.big ? BIG : SMALL
  a.fill((u, v) => u > x && u < x + b.w && v > y && v < y + b.h, (u, v) => tone(b.ramp, 0.86 - (u - x) / b.w * 0.34 - (v - y) / b.h * 0.36, u | 0, v | 0))
  a.rect(x, y, b.w, 1, b.ramp[b.ramp.length - 1]!)
  b.own(a, x, y)
  a.rect(x + b.glass[0] - 1, y + b.glass[1] - 1, gw + 2, gh + 2, I.dark)
  if (legs) for (const u of [x + 1, x + b.w - 3]) a.rect(u, y + b.h, 2, legs, b.ramp[0]!)
  round(a, I.dark, false)
  b.top?.(a, x, y)
  round(a, I.cut, false)
  return a
}

/** Two knobs, one over the other. */
const knobs = (a: Art, x: number, y: number, ink: number) => { for (const v of [0, 3]) a.rect(x, y + v, 2, 2, I.dark).set(x, y + v, ink) }
/** Bars a loudspeaker looks out between. */
const grille = (a: Art, x: number, y: number, w: number, h: number, ink: number) => { for (let v = 0; v < h; v += 2) a.rect(x, y + v, w, 1, ink) }

const { steel, plastic, red, orange, green, violet, kraft, cream } = RAMP
/** The fourteen, each as its owner left it. */
const BOXES: Record<string, Box> = {
  // In walnut, on legs.
  walnut: { w: 18, h: 13, glass: [2, 2], ramp: kraft, legs: 2, own: (a, x, y) => { a.rect(x, y + 11, 18, 1, I.kr0); knobs(a, x + 14, y + 3, I.ambL) } },
  // One to carry, with its handle up.
  carry: { w: 14, h: 13, glass: [2, 2], ramp: plastic, up: 4, own: (a, x, y) => { a.rect(x + 2, y + 11, 4, 1, I.redD).rect(x + 8, y + 11, 4, 1, I.plK) }, top: (a, x, y) => { a.rect(x + 2, y - 4, 10, 1, I.st2).rect(x + 2, y - 4, 1, 3, I.st2).rect(x + 11, y - 4, 1, 3, I.st2) } },
  // From the year when everything was round and red.
  moon: { w: 18, h: 14, glass: [4, 3], ramp: red, own: (a, x, y) => { for (const [u, v] of [[0, 0], [1, 0], [0, 1], [17, 0], [16, 0], [17, 1], [0, 13], [1, 13], [0, 12], [17, 13], [16, 13], [17, 12]] as const) a.set(x + u, y + v, 0); a.rect(x + 7, y + 12, 4, 1, I.cr2) } },
  rabbit: { w: 14, h: 12, glass: [2, 2], ramp: steel, up: 7, own: (a, x, y) => { a.rect(x + 2, y + 10, 8, 1, I.st1).set(x + 11, y + 10, I.grnL) }, top: (a, x, y) => { a.line(x + 7, y - 2, x + 2, y - 7, I.st1).line(x + 7, y - 2, x + 12, y - 6, I.st1) } },
  // It has been in a caravan.
  loop: { w: 16, h: 11, glass: [2, 2], ramp: green, up: 7, own: (a, x, y) => grille(a, x + 13, y + 2, 2, 7, I.gn0), top: (a, x, y) => { a.ring(x + 5, y - 3.5, 3.4, 1.1, I.st1) } },
  // The good one, for the good room.
  parlour: {
    w: 24, h: 18, glass: [4, 3], ramp: kraft, big: true, legs: 2,
    own: (a, x, y) => { a.rect(x, y + 15, 24, 3, I.kr1).rect(x, y + 15, 24, 1, I.kr0); for (let u = 2; u < 22; u += 2) a.set(x + u, y + 16, I.ambD); a.rect(x + 10, y + 16, 4, 1, I.ambL); a.rect(x + 1, y + 1, 1, 13, I.kr0).rect(x + 22, y + 1, 1, 13, I.kr0) },
  },
  plum: { w: 14, h: 11, glass: [1, 2], ramp: violet, own: (a, x, y) => { a.set(x + 12, y + 3, I.cyaL).set(x + 12, y + 5, I.vi0).set(x + 12, y + 7, I.vi0) } },
  // Its aerial is a coat hanger and half a roll of tape.
  hanger: { w: 14, h: 11, glass: [2, 2], ramp: cream, up: 8, own: (a, x, y) => { a.rect(x + 3, y + 10, 5, 1, I.cr0) }, top: (a, x, y) => { a.rect(x + 7, y - 4, 1, 3, I.st1).line(x + 2, y - 4, x + 12, y - 4, I.st1).line(x + 2, y - 4, x + 7, y - 7, I.st1).line(x + 7, y - 7, x + 12, y - 4, I.st1); a.rect(x + 6, y - 2, 3, 3, I.kr2) } },
  tangerine: { w: 17, h: 12, glass: [2, 2], ramp: orange, own: (a, x, y) => { knobs(a, x + 14, y + 3, I.cr2); a.rect(x + 2, y + 10, 8, 1, I.or0) } },
  // One that takes tapes as well.
  combi: { w: 17, h: 16, glass: [3, 2], ramp: steel, own: (a, x, y) => { a.rect(x + 2, y + 11, 13, 3, I.dark).rect(x + 4, y + 12, 7, 1, I.tapeE).set(x + 13, y + 12, I.redL) } },
  school: { w: 17, h: 12, glass: [2, 2], ramp: [I.st1, I.vi1, I.vi2, I.vi3], legs: 3, own: (a, x, y) => { grille(a, x + 14, y + 2, 2, 8, I.st4); a.rect(x + 3, y + 10, 5, 1, I.cr2) } },
  // Somebody put a plant on it once.
  fern: { w: 15, h: 11, glass: [2, 2], ramp: kraft, up: 8, own: (a, x, y) => { a.set(x + 13, y + 3, I.ambL).set(x + 13, y + 6, I.dark) }, top: (a, x, y) => { a.rect(x + 8, y - 4, 5, 3, I.or1); for (const [u, v] of [[6, 6], [7, 7], [10, 8], [13, 7], [15, 5]] as const) a.line(x + 10, y - 5, x + u, y - v, I.gn1) } },
  mint: { w: 14, h: 12, glass: [2, 2], ramp: green, own: (a, x, y) => { a.rect(x + 2, y + 10, 2, 1, I.ambL).rect(x + 5, y + 10, 2, 1, I.gn0).rect(x + 8, y + 10, 2, 1, I.gn0) } },
  toy: { w: 15, h: 11, glass: [2, 2], ramp: red, up: 5, own: (a, x, y) => { a.rect(x + 13, y + 3, 1, 4, I.cr2) }, top: (a, x, y) => { a.line(x + 11, y - 2, x + 13, y - 5, I.st1).set(x + 13, y - 5, I.redL) } },
}
/** Where each stands: its middle in the room, tiles, and what it stands on (px over the floor; 0 is the floor). In the order they go out. */
const WALL: ReadonlyArray<readonly [name: string, x: number, on: number, z?: number]> = [
  ['walnut', 2.75, 0], ['toy', 13.2, 13], ['tangerine', 13.3, 0], ['carry', 4, 0],
  ['fern', 12.05, 16], ['school', 12.05, 0], ['loop', 10.95, 17], ['mint', 5.2, 15],
  // (On the one pillar.)
  ['combi', 10.8, 0], ['moon', 5.2, 0], ['rabbit', 6.5, 18, 1.5], ['plum', 7.5, 21],
  ['hanger', 8.5, 21], ['parlour', 8, 0],
]

// ---- The step, and the Prism ---------------------------------------------------------------------------------------

/** The middle of the step, tiles in the room. */
const STEP = [9.5, 8.62] as const

/** One slab of it, seen from where we stand: `w` by `d` px of top, and its front, `RISE` px. */
const RISE = 3
function slab(w: number, d: number, top: boolean): Art {
  const a = new Art(w, d + RISE)
  const on = (x: number, y: number) => y > 0 && y < d && Math.min(x, w - x) + Math.min(y, d - y) > 3
  a.fill((x, y) => on(x, y) || on(x, y - RISE), I.vi0)
  a.fill((x, y) => on(x, y), (x, y) => tone([I.vi1, I.vi2, I.vi3], (top ? 0.8 : 0.62) - x / w * 0.4 - y / d * 0.3, x | 0, y | 0))
  // The edge of the top catches the light, and there is a joint in the front here and there.
  a.fill((x, y) => on(x, y) && !on(x, y + 1), I.vi3)
  for (let x = 7; x < w - 4; x += 11) a.rect(x, d, 1, RISE - 1, I.dark)
  // What it lies in: a ring of steel.
  if (top) a.fill((x, y) => { const r = Math.hypot(x - w / 2, (y - d / 2 - 1) * 1.6); return r < 7.4 && r > 4 }, (x, y) => (Math.hypot(x - w / 2, (y - d / 2 - 1) * 1.6) > 6.4 ? I.dark : x + y < w / 2 + d / 2 ? I.st4 : I.st2))
  return a.cut()
}

/** The Prism with no light in it: the same stone, in card. */
function stone(lit: boolean): Art {
  const a = new Art(20, 20)
  const half = (y: number) => (y < 5 ? 2 + y : y < 10 ? 7 : 16 - y)
  const e = lit ? I.cyaL : I.pl3
  const [ox, oy] = [2, 2]
  a.fill((x, y) => y > oy && y < 16 + oy && Math.abs(x - 8 - ox) < half((y - oy) | 0), (x, y) => (x + y < 16 ? (lit ? I.cyaD : I.st3) : x < 10 ? I.st2 : I.vi2))
  // The sun that was in it.
  a.fill((x, y) => Math.hypot(x - 8 - ox, y - 8.5 - oy) < 4 && ((y | 0) < 8 || (y | 0) % 2 === 0), lit ? I.gleam : I.vi1)
  for (let y = 0; y < 16; y++) a.set(ox + 8 - half(y), y + oy, e).set(ox + 7 + half(y), y + oy, y < 9 ? e : I.st3)
  a.rect(ox + 6, oy, 4, 1, e)
  round(a, I.dark, false)
  round(a, I.cut, false)
  return a
}

/** The cables on the floor: a cord from every bank, and the thick one from the step to the middle of the wall. `run`: with something going along it. */
function cables(run: boolean): Art {
  const a = new Art(200, 128)
  const wire = (at: (t: number) => readonly [number, number], n: number, fat: boolean) => {
    const pts = Array.from({ length: n + 1 }, (_, i) => at(i / n))
    if (!run) {
      for (const [x, y] of pts) a.rect(x, y + 1, fat ? 3 : 2, fat ? 3 : 1, I.dark)
      pts.forEach(([x, y], i) => { a.rect(x, y, fat ? 2 : 1, fat ? 2 : 1, fat ? I.tape2 : I.st1); if (fat && i % 9 < 6) a.set(x, y, I.tapeW) })
    } else pts.forEach(([x, y], i) => { if (i % 2 === 0) a.rect(x, y, 2, 2, I.run0 + (Math.floor(i / 7) % 12)) })
  }
  // (From the step up to the wall: that is the way it goes.)
  const x1 = (STEP[0] - 1.75) * 16
  wire(t => [x1 - 4 - 22 * t + Math.sin(t * 7.2) * 7 * (1 - t * 0.5), 112 - 108 * t], 260, true)
  if (!run) for (const [x, sag, s] of [[14, 9, 1], [40, 13, 2], [58, 7, 3], [186, 12, 4], [160, 8, 5], [140, 14, 6]] as const) {
    wire(t => [x + (100 - x) * t ** 1.3 + Math.sin(t * 9 + s) * 2, 3 + Math.sin(t * Math.PI) * sag + Math.sin(t * 13 + s) * 1.5], 170, false)
  }
  return a
}

// ---- The room ------------------------------------------------------------------------------------------------------

/** How many of the sets are on: his strength; the last goes out with him. */
function strength(s: GameState): number {
  const e = s.map.enemies.find(e => e.kind === 'king')
  if (!e) return has(s, 'boss') ? 0 : WALL.length
  if (e.dead) return e.deathT !== undefined && e.deathT < 1 ? 1 : 0
  return Math.max(1, Math.ceil((WALL.length * e.hp) / e.maxHp))
}
/** Is something still on at the other end: until the Gate is shut, and he is gone. */
const drawn = (s: GameState) => !has(s, 'boss') || !has(s, 'gateShut') || !!falling(s)
const taken = (s: GameState) => has(s, 'took:shrine.prism') || s.inv.prism

export function furnishThrone(ctx: ZoneBuildContext, cards: Cards, beats: Map<string, Beat>): void {
  const sets = '1,0,sets'
  const glass = '1,0,glass'
  const strips = { small: faces(...SMALL), big: faces(...BIG) }
  const quads: Array<{ big: boolean; side: Side; i: number }> = []
  WALL.forEach(([name, x, on, at], i) => {
    const b = BOXES[name]!
    const a = box(b)
    const z = at ?? 1.2 - (on ? 0.05 : 0) + (i % 3) * 0.02
    const y = on * TALL
    cards.stand(a, { x: X + x, z, y, thick: 2, upright: true, bare: 0, chunk: sets })
    const [gw, gh] = b.big ? BIG : SMALL
    const l = X + x - a.w / 32 + (RIM + b.glass[0]) / 16
    const t = y + (a.h - (b.up ?? 0) - RIM - b.glass[1]) * TALL
    for (const side of ['A', 'B'] as const) {
      cards.quad(b.big ? strips.big : strips.small, [l, t, z + 0.015], [l, t - gh * TALL, z + 0.015], [l + gw / 16, t - gh * TALL, z + 0.015], [l + gw / 16, t, z + 0.015], { bare: 0, chunk: glass, side, crop: [0, 0, gw, gh] })
      quads.push({ big: !!b.big, side, i })
    }
  })

  const [sx, sz] = [X + STEP[0], STEP[1]]
  ;[[38, 21], [30, 15], [23, 10]].forEach(([w, d], i) => cards.lay(slab(w!, d!, i === 2), { x: sx, z: sz + 0.12 - i * 0.1, y: 0.03 + i * 0.02, bare: 0, chunk: '1,0,step' }))
  cards.lay(cables(false), { x: X + 8.25, z: 5.15, y: 0.02, bare: 0, chunk: '1,0,step' })
  cards.lay(cables(true), { x: X + 8.25, z: 5.15, y: 0.026, bare: 0, chunk: '1,0,run' })
  cards.stand(stone(false), { x: sx, z: sz + 0.19, y: 0.14, thick: 1, bare: 0, chunk: '1,0,dark' })
  cards.stand(stone(true), { x: sx, z: sz + 0.19, y: 0.14, thick: 1, bare: 0, chunk: '1,0,spark' })

  beats.set('1,0,run', (_, u) => drawn(u.s))
  // (It tries, now and then, once there is nobody on it.)
  const spark = (u: ZoneUpdateState) => has(u.s, 'boss') && !falling(u.s) && !u.reduced && u.stopTime % 5.3 < 0.4 && Math.floor(u.stopTime * 12) % 2 === 0
  const there = (s: GameState) => !taken(s) && drawn(s)
  beats.set('1,0,dark', (_, u) => there(u.s) && !spark(u))
  beats.set('1,0,spark', (_, u) => there(u.s) && spark(u))

  // Which face each has, and when it went out (`LONG`: before anybody looked).
  const LONG = -2
  const shows = new Int8Array(quads.length).fill(-1)
  const out = new Float32Array(WALL.length).fill(-1)
  let known = -1
  beats.set(glass, (mesh, u) => {
    const s = u.s
    const n = strength(s)
    for (let i = 0; i < WALL.length; i++) {
      // (The first in the list is the first to go.)
      const on = WALL.length - i <= n
      if (on) out[i] = -1
      else if (out[i] === -1) out[i] = known < 0 || u.reduced ? LONG : u.stopTime
    }
    known = n
    const uv = (mesh as THREE.Mesh).geometry.getAttribute('uv') as THREE.BufferAttribute
    quads.forEach((q, k) => {
      const last = q.i === WALL.length - 1
      const x = X + WALL[q.i]![1]
      const gone = out[q.i] === LONG ? Infinity : u.stopTime - out[q.i]!
      const dot = last ? drawn(s) : gone < OUT.dot
      let f: Face = 'off'
      if (out[q.i] === -1) { const d = s.hero.x - x; f = d < -1.6 ? 'left' : d > 1.6 ? 'right' : 'mid' }
      else if (gone < OUT.line) f = 'line'
      else if (dot) f = 'dot'
      else if (q.side === 'B') f = 'reels'
      const at = FACES.indexOf(f)
      if (shows[k] === at) return
      const w = (q.big ? BIG : SMALL)[0]
      const by = (at - Math.max(0, shows[k]!)) * w
      for (let v = 0; v < 4; v++) uv.setX(k * 4 + v, uv.getX(k * 4 + v) + by)
      shows[k] = at
      uv.needsUpdate = true
    })
    return true
  })

  // The hall's three lamps: what the glass gives, a bank each, less as they go.
  const share = (from: number, to: number) => {
    const mine = WALL.flatMap(([, x], i) => (x > from && x < to ? [i] : []))
    return (u: ZoneUpdateState) => 0.2 + 0.8 * (mine.filter(i => WALL.length - i <= strength(u.s)).length / mine.length)
  }
  for (const [x, from, to, r] of [[4.1, 0, 6, 3.8], [8, 6, 10, 3.4], [12, 10, 16, 3.8]] as const) {
    ctx.addLight({ x: X + x, y: 2, z: 0.9, r, color: '#ff80c8', a: 0.5, pulseAmp: 0.14, pulseHz: 3.1, phase: x, sideBBoost: 1.5, level: share(from, to) })
  }
}
