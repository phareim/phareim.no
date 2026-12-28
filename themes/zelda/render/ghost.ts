/**
 * Side B's people (`ghostsOn` in `engine/ghosts.ts`): who was here then, in phosphor (`sheet.ts` `ghostSprite`), standing
 * where they stood. A picture each, no shadow, nothing solid, and a light for the two nearest the hero. One loop for them
 * all: a deck's cast, a mark's, a fight's reel. The painter (`queueTape` in `renderer.ts`) queues what comes of it with everything else that stands.
 *
 * And the hero himself, from a take (`engine/takes.ts`): his own frames, as he looks today, with his blade and with what
 * he lifts. Everything about him comes from the take and its clock, never from the painter's: a frame of him is the same
 * whoever asks for it.
 */
import { keptMap } from '../../base/pixel/kept'
import type { Dir, GameState, Ghost, ItemId, TakeFrame } from '../types'
import { COMBO, TILE, WINDUP } from '../types'
import { swingAngle } from '../engine/index'
import { glides } from '../pace'
import type { Blow } from './blow'
import { itemSpriteName } from './itemIcon'
import { ghostSprite, sprite, spriteRows } from './sheet'
import type { Light } from './tiles'
import type { Item } from './wild'

type G = CanvasRenderingContext2D
const T = TILE

/** The light of the past. */
export const GHOST_LIGHT = '#7dffb8'
/** So many of them bring one, the nearest to the hero: the stage has six lamps (`paper/stage.ts`), and he, a deck and the place itself want theirs. */
const LIT = 2

/** What the painter lends. */
export interface GhostEnv {
  g: G
  s: GameState
  /** The camera, px. */
  cx: number
  cy: number
  /** Its clock (s), and true when nothing may move for show. */
  time: number
  reduced: boolean
  /** A blade, for one who has one in his hand (`blow.ts`), and an angle of the world as the view shows it. */
  blade: Blow['blade']
  aim: (a: number) => number
  /** Which of the hero's drawings shows him looking that way, as the view is turned. */
  key: (d: Dir) => { key: string; flip: boolean }
}

/** How many of a picture's lines are there, as he comes up out of the dark and goes back into it: every fourth, then two, then three. */
const LINES = [0, 2, 1, 3]
const thin = keptMap<string, HTMLCanvasElement>()

/** One of his frames printed twice, in cyan and in magenta, a px apart: what is heard through the tape before it comes. */
function apart(name: string, flip: boolean): HTMLCanvasElement {
  const key = `${name}|${flip}|apart`
  let c = thin.get(key)
  if (c) return c
  const src = sprite(name, flip)
  const { width: w, height: h } = src
  const from = src.getContext('2d')!.getImageData(0, 0, w, h).data
  // (How much ink is on px x of a row: the dark line round him takes none.)
  const inked = (x: number, y: number) => {
    const i = (y * w + x) * 4
    return x < 0 || x >= w || !from[i + 3] ? 0 : 0.42 + 0.58 * Math.sqrt((from[i]! * 0.3 + from[i + 1]! * 0.59 + from[i + 2]! * 0.11) / 255)
  }
  c = document.createElement('canvas')
  c.width = w + 1
  c.height = h
  const g = c.getContext('2d')!
  const img = g.createImageData(w + 1, h)
  for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) {
    const cyan = inked(x, y)
    const magenta = inked(x - 1, y)
    if (!cyan && !magenta) continue
    img.data.set([Math.round(47 + 208 * magenta), Math.round(20 + 200 * cyan), 235, 255], (y * (w + 1) + x) * 4)
  }
  g.putImageData(img, 0, 0)
  thin.set(key, c)
  return c
}

/** One of his frames in phosphor, with `n` of every four of its lines (4: all). */
function lines(name: string, flip: boolean, n: number, ahead = false): HTMLCanvasElement {
  const whole = ahead ? apart(name, flip) : ghostSprite(name, flip, false, true)
  if (n >= 4) return whole
  const key = `${name}|${flip}|${n}|${ahead}`
  let c = thin.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = whole.width
  c.height = whole.height
  const g = c.getContext('2d')!
  for (let y = 0; y < c.height; y++) if (LINES.indexOf(y % 4) < n) g.drawImage(whole, 0, y, c.width, 1, 0, y, c.width, 1)
  thin.set(key, c)
  return c
}

/** What has not happened yet, or not in this game, is no cardboard: this thin, the paper view gives a drawing neither an edge nor a shadow (`paper/standees.ts`). */
const FAINT = 4 / 6

/** Round and round, a quarter at a time. */
const ROUND: readonly Dir[] = ['down', 'left', 'up', 'right']
/** A key of a take, s (`engine/takes.ts`): a blow has this long, and stands still for what is left of it. */
const BLOW = 0.25
const FACING: Readonly<Record<Dir, number>> = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }

/** The frame he is in, how far he is off the ground (px), and where his blade points if he has it out (a world angle, and how far out). */
function posed(dir: Dir, f: TakeFrame): { way: Dir; pose: string; bare?: true; lift: number; blade?: { a: number; r: number } } {
  const { p } = f
  const of = (n: number) => Math.min(n - 1, Math.floor(p * n))
  const swing = (n: 0 | 1 | 2) => {
    const q = Math.min(1, (p * BLOW) / COMBO[n].time)
    const pose = q < WINDUP ? 'atk_wind' : n === 1 ? 'atk_back' : n === 0 ? 'atk' : q < 0.7 ? 'atk_lunge' : 'atk_land'
    return { way: dir, pose, lift: 0, blade: { a: swingAngle({ dir, n, side: n === 1 ? -1 : 1 }, q), r: 11 } }
  }
  switch (f.pose) {
    case 'swing': return swing(0)
    case 'back': return swing(1)
    case 'lunge': return swing(2)
    case 'spin': return { way: ROUND[(ROUND.indexOf(dir) + of(4)) % 4]!, pose: 'atk', lift: 0, blade: { a: FACING[dir] + p * Math.PI * 2, r: 12 } }
    case 'charge': return { way: dir, pose: 'charge', lift: 0, blade: { a: FACING[dir], r: 9 } }
    case 'walk': return { way: dir, pose: f.pace >= 4.5 ? `run_${Math.floor(f.t * 12) % 6}` : String([1, 0, 2, 0][Math.floor(f.t * 8.5) % 4]), lift: 0 }
    case 'carry': return { way: dir, pose: `carry_${f.pace > 0.5 ? Math.floor(f.t * 8.5) % 2 : 0}`, lift: 0 }
    case 'push': return { way: dir, pose: Math.floor(f.t * 6) % 2 ? 'push_1' : 'push', lift: 0 }
    case 'use': return { way: dir, pose: f.still || p < 0.7 ? 'atk' : '0', lift: 0 }
    case 'roll': return { way: dir, pose: `roll_${of(4)}`, lift: 0 }
    case 'air': return { way: dir, pose: `roll_${of(4)}`, lift: Math.round(p * (1 - p) * 4 * 14) }
    case 'hurt': return { way: dir, pose: p >= 0.5 ? 'stagger' : dir === 'down' ? 'hero_hurt' : 'hurt', lift: 0, ...(p < 0.5 && dir === 'down' ? { bare: true } : {}) }
    case 'get': return { way: 'down', pose: 'hero_get', bare: true, lift: 0 }
    case 'fall': return { way: dir, pose: `hero_fall_${of(3)}`, bare: true, lift: 2 }
    case 'dead': return p < 0.45 ? { way: ROUND[Math.floor(p * 18) % 4]!, pose: '0', lift: 0 } : { way: dir, pose: 'hero_dead', bare: true, lift: 0 }
    default: return { way: dir, pose: !f.still && Math.floor(f.t / 0.7) % 2 ? 'idle_1' : '0', lift: 0 }
  }
}

/** How he is drawn now. */
function himself(env: GhostEnv, n: Ghost, f: TakeFrame): (() => void) | null {
  const { g, cx, cy, reduced } = env
  const there = reduced ? 4 : Math.ceil(f.show * 4)
  if (!there) return null
  const at = posed(n.dir, f)
  const { key, flip } = env.key(at.way)
  const name = at.bare ? at.pose : `hero_${key}_${at.pose}`
  if (!spriteRows(name)) return null
  // (He is not at rest: the picture is painted for every frame of the screen for as long as he moves.)
  if (!f.still || (f.ahead && f.pace > 0.5)) glides()
  return () => {
    const c = lines(name, !at.bare && flip, there, f.ahead)
    const x = n.x * T - cx
    const feet = n.y * T - cy + 6 - at.lift
    const { blade } = at
    g.globalAlpha = f.ahead || f.under ? FAINT : 1
    const hold = () => { if (blade && there === 4) env.blade(g, x, feet - 7, env.aim(blade.a), { ink: 'ghost', rx: blade.r, body: c }) }
    const over = f.pose === 'carry' ? 'pot' : f.pose === 'get' && f.holds ? itemSpriteName(f.holds as ItemId) : null
    hold()
    g.drawImage(c, Math.round(x - c.width / 2), Math.round(feet - c.height))
    if (over && spriteRows(over)) {
      const o = lines(over, false, there)
      g.drawImage(o, Math.round(x - o.width / 2), Math.round(feet - (f.pose === 'carry' ? 28 : 18 + o.height)))
    }
    g.globalAlpha = 1
  }
}

/** How one of them is drawn now; null: not to be seen (no drawing for it). */
function figure(env: GhostEnv, n: Ghost): (() => void) | null {
  if (n.take) return himself(env, n, n.take)
  const { g, cx, cy, time, reduced } = env
  const f = Math.floor(time * 2 + n.x) % 2
  const name = n.pose && spriteRows(`${n.look}_${n.pose}`) ? `${n.look}_${n.pose}` : `${n.look}_${f}`
  if (!spriteRows(name)) return null
  return () => {
    const c = ghostSprite(name, n.dir === 'left')
    // (The tube wanders a px out of register now and then.)
    const off = !reduced && Math.floor(time * 6 + n.x) % 17 === 0 ? 1 : 0
    g.globalAlpha = 0.82
    g.drawImage(c, Math.round(n.x * T - cx - c.width / 2) + off, Math.round(n.y * T - cy + 6 - c.height))
    g.globalAlpha = 1
  }
}

/** Everybody on `list`, among what stands in the world (`items`), and their lights. */
export function drawGhosts(env: GhostEnv, items: Item[], lights: Light[], list: readonly Ghost[]): void {
  const { hero } = env.s
  const seen: Ghost[] = []
  for (const n of list) {
    const draw = figure(env, n)
    if (!draw) continue
    items.push({ x: n.x, foot: 6 / T, y: n.y, draw })
    seen.push(n)
  }
  const far = (n: Ghost) => Math.hypot(n.x - hero.x, n.y - hero.y)
  for (const n of seen.sort((a, b) => far(a) - far(b)).slice(0, LIT)) {
    lights.push({ x: n.x, y: n.y - 0.4, r: n.take ? 2.5 : 1.6, color: n.take?.ahead ? '#b06cff' : GHOST_LIGHT, a: n.take ? (n.take.ahead || n.take.under ? 0.4 : 0.6) * (env.reduced ? 1 : n.take.show) : 0.45 })
  }
}
