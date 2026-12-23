/**
 * Foes whose whole behaviour is a value: one `FoeBrain` per kind, looked up by the modules every foe goes through
 * (`enemies.ts`, `combat.ts`, `stencils.ts`). The ones the lazy chunk holds (the Paperwood's: `foes/`) are added to
 * the table as the chunk loads (`../dungeonChunk.ts`), before any map that holds one is there. No other engine file
 * names those kinds, but for their numbers (`spawn.ts`) and who is `BIG` (`combat.ts`).
 */
import type { Enemy, EnemyKind, GameState } from '../types'
import type { Ctx, HitOpts, HitSource } from './combat'
import type { Stencil } from './stencils'

/** A blow on its way in. `strike` lands it as an ordinary one, with whatever damage: mercy, shove, hitstop and the kill. */
export interface Blow {
  dmg: number
  fromX: number
  fromY: number
  src: HitSource
  opt?: HitOpts
  strike(dmg?: number): boolean
  /** Turned aside: the clank, and a moment's mercy. Returns false, to be returned. */
  clank(): boolean
}

export interface FoeBrain {
  /** One step of it. Its clocks (`ai.t`, `ai.tell`), stun, reeling and shoves have been seen to. */
  step(c: Ctx, e: Enemy, dt: number): void
  /**
   * It is not here now: no step of it is taken, nothing touches, strikes or aims at it, and nothing of it is drawn. It
   * stands where it was when it is back, and still counts as alive (a room with one in it is not `clear`).
   */
  gone?(s: GameState): boolean
  /** It lies so low that nobody would know a foe is there: it keeps no one from talking to who stands before him. */
  low?(e: Enemy): boolean
  /** Its touch does no harm now. */
  harmless?(e: Enemy, s: GameState): boolean
  /**
   * What a blow does to it. True: it connected. False: it did not. Null: the ordinary rules (the disc and the hook
   * stun, all else hurts). Left out: always the ordinary rules.
   */
  hit?(c: Ctx, e: Enemy, b: Blow): boolean | null
  /** A boss: open to the blade now (its bar is gold). */
  open?(e: Enemy): boolean
  /** What its blow will hit, on the floor before it lands (`stencils.ts`); strike by the same shapes (`inStencil`). */
  stencils?(e: Enemy): Stencil[]
  /** A boss: at half its hit points `ai.phase` becomes 2 (the event `bossPhase`), and is 2 again when it is met wounded. */
  halves?: true
  /** It has just fallen (`once` is set, the room's small fry are gone). */
  fell?(c: Ctx, e: Enemy): void
}

const BRAINS: Partial<Record<EnemyKind, FoeBrain>> = {}
export const brainOf = (kind: EnemyKind): FoeBrain | undefined => BRAINS[kind]
/** Not here now: by its own nature, or because what wakes it has not happened yet (the mark's `wakes`). */
export const foeGone = (e: Enemy, s: GameState): boolean => (!!e.wakes && s.flags[e.wakes] !== true) || !!BRAINS[e.kind]?.gone?.(s)
export function addBrains(more: Partial<Record<EnemyKind, FoeBrain>>) { Object.assign(BRAINS, more) }
