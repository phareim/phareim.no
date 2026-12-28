/**
 * The frame round the picture as a thing of the paper's own world: which dress the hearts, the talk box and the names
 * wear on either side of the tape (`skinFor`), and the strip a boss's name and strength stand on (`drawBossStrip`).
 *
 * Both are the place for it so far: the HUD wears the neon dress everywhere, there is no strip, and a boss has a bar over
 * his head (`foeBars` in `renderer.ts`). The painters ask here every frame, so what comes, comes in this file.
 */
import type { Enemy, GameState } from '../types'
import { NEON_SKIN, type HudSkin } from './hud'
import type { FrameUI, SafeInsets } from './renderer'

type G = CanvasRenderingContext2D

/** A dress, and while it is taking over the one it takes over from, `mix` of the way in (0 to 1): `Kit.hudLayer`. */
export interface Dress { skin: HudSkin; from?: { skin: HudSkin; mix: number } }
const NEON: Dress = { skin: NEON_SKIN }

/** What the HUD wears in this frame; `turned`: how far the tape has come round to Side B (0 to 1, on its way in between). */
export function skinFor(_s: GameState, _ui: FrameUI, _turned: number): Dress {
  return NEON
}

/** Where a boss's strip may lie, all in the HUD's own px. */
export interface StripPlace {
  vw: number
  vh: number
  /** What the notch, the status bar and the home bar take. */
  safe: SafeInsets
  /** Where the hearts and the counters end, on their right. */
  hudEnd: number
  /** The row the hero stands on. */
  heroRow: number
  time: number
  reduced: boolean
  touch: boolean
}

/** Does a boss have his strength on the strip now? Then there is no bar over his head. */
export const onStrip = (_e: Enemy, _s: GameState): boolean => false

/** The strip of the boss in this room, if there is one: painted after the hearts, under the labels, the banner and the talk. */
export function drawBossStrip(_g: G, _s: GameState, _skin: HudSkin, _at: StripPlace): void {}
