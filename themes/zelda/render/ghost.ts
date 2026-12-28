/**
 * Side B's people (`ghostsOn` in `engine/ghosts.ts`): who was here then, in phosphor (`sheet.ts` `ghostSprite`), standing
 * where they stood. A picture each, no shadow, nothing solid, and a light for the two nearest the hero. One loop for them
 * all: a deck's cast, a mark's, a fight's reel. The painter (`queueTape` in `renderer.ts`) queues what comes of it with everything else that stands.
 */
import type { GameState, Ghost } from '../types'
import { TILE } from '../types'
import type { Blow } from './blow'
import { ghostSprite, spriteRows } from './sheet'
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
  /** A blade, for one who has one in his hand (`blow.ts`). */
  blade: Blow['blade']
}

/** How one of them is drawn now; null: not to be seen (no drawing for it). */
function figure(env: GhostEnv, n: Ghost): (() => void) | null {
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
  for (const n of seen.sort((a, b) => far(a) - far(b)).slice(0, LIT)) lights.push({ x: n.x, y: n.y - 0.4, r: 1.6, color: GHOST_LIGHT, a: 0.45 })
}
