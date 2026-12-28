/**
 * What closes over the picture and opens again: a door (`drawDoor`) and a death (`drawDying`), both a fall into the dark
 * for now. Drawn on the finished scene, over the world, its lights and its effects and under the bloom and the HUD.
 *
 * The painter (`flashFade` in `renderer.ts`) calls both every frame, a door on its way or not, so what outlasts the
 * engine's own moment (the picture coming back after a death) can be kept here. Each returns how much of the picture is
 * covered (0 to 1): `present()` takes that much of the bloom away. How long a door or a death takes is the engine's
 * affair (`WARP_TIME`, `dying` in `engine/game.ts`), and a door that waits for a map stands at full dark (`warp.hold`).
 */
import type { GameState } from '../types'
import { WARP_TIME } from '../types'
import type { Vec } from './renderer'

type G = CanvasRenderingContext2D

/** The frame a door is drawn on. */
export interface DoorFrame {
  s: GameState
  /** The picture's size, px. */
  vw: number
  vh: number
  /** Where he stands in it, half a tile up: what closes, closes on him. */
  at: Vec
  /** How far round him the world is built, tiles (Infinity: all that can be seen). */
  reach: number
  /** The painter's clock, and how long this frame is (0 while the game is paused), s. */
  time: number
  dt: number
  reduced: boolean
}

function dark(g: G, f: DoorFrame, k: number) {
  if (k <= 0) return
  g.globalAlpha = Math.min(1, k)
  g.fillStyle = '#0b0616'
  g.fillRect(0, 0, f.vw, f.vh)
  g.globalAlpha = 1
}

/** A door, out of the one map and into the other; and the way out of the game, held shut until the shell has gone on. */
export function drawDoor(g: G, f: DoorFrame): number {
  const { warp, mode } = f.s
  const k = mode === 'exit' ? 1 : !warp ? 0 : warp.t < WARP_TIME ? warp.t / WARP_TIME : 2 - warp.t / WARP_TIME
  dark(g, f, k)
  return k
}

/** He is down: a second to see it, then the dark, until he stands at the last way in. */
export function drawDying(g: G, f: DoorFrame): number {
  const { dying } = f.s
  const k = dying ? Math.max(0, (dying.t - 1) / 0.8) : 0
  dark(g, f, k)
  return k
}

/** Is the HUD on the picture? (It may step out of a death.) */
export const hudStands = (_s: GameState): boolean => true
