/**
 * Lightweight kill-tracking helpers for the engine (`combat.ts`, `game.ts`).
 * Kept separate from `bestiary.ts` (names, habitats, flavor text) so `world/core.ts` stays lean on `/`.
 */
import type { Enemy, EnemyKind } from './types'

export type BestiaryId = Exclude<EnemyKind, 'eye' | 'blade'>

const VALID_ID = /^[a-z]{2,16}$/

/** Map a live enemy to its Bestiary entry id, or null for invulnerable hazards (`eye`, `blade`). */
export function bestiaryKeyOf(e: Pick<Enemy, 'kind'>): BestiaryId | null {
  if (e.kind === 'eye' || e.kind === 'blade') return null
  return e.kind as BestiaryId
}

/** Sanitize a sparse `kills` record from untrusted save data (positive integers 1..999). A kind today's world does not know is kept: the count is the player's. */
export function cleanKills(raw: unknown): Partial<Record<string, number>> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Partial<Record<string, number>> = {}
  let count = 0
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k === 'eye' || k === 'blade' || !VALID_ID.test(k) || typeof v !== 'number' || !Number.isFinite(v) || v < 1) continue
    out[k] = Math.min(999, Math.floor(v))
    count++
  }
  return count ? out : undefined
}
