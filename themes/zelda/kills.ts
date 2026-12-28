/**
 * Lightweight kill-tracking helpers for the engine (`combat.ts`, `game.ts`).
 * Kept separate from `bestiary.ts` (names, habitats, flavor text) so `world/core.ts` stays lean on `/`.
 */
import type { Enemy, EnemyKind } from './types'

export type BestiaryId = Exclude<EnemyKind, 'eye' | 'blade'>

export const BOOK_COMPLETE_FLAG = 'book.complete'

/** Every Bestiary entry id (`bestiary.ts`), kept here as a tiny list so `bestiary.ts` stays off `/`. */
export const BESTIARY_KEYS: readonly BestiaryId[] = [
  'blob', 'bat', 'dasher', 'spitter', 'zapper', 'skull', 'hound', 'drone', 'crab', 'wisp',
  'wraith', 'toad', 'boar', 'glitch', 'coil', 'floater', 'silverfish', 'crane', 'tapeworm', 'hiss', 'paperguard',
  'knight', 'king', 'llama', 'mistral', 'deepseek', 'gemini', 'bert', 'whisper', 'overdub',
]

/** Boss `once` flags matching `bestiary.ts` so veteran saves count bosses already felled before kill tracking. */
const BOSS_ONCE: Readonly<Partial<Record<BestiaryId, readonly string[]>>> = {
  knight: ['miniboss', 'echobarrow.shield1', 'echobarrow.shield2'],
  king: ['boss'],
  llama: ['llama'],
  mistral: ['mistral'],
  deepseek: ['deepseek'],
  gemini: ['gemini'],
  bert: ['under.bert'],
  whisper: ['under.whisper'],
  overdub: ['under.overdub'],
}

/** True once every Bestiary entry has been defeated (counting veteran boss `once` flags). */
export function isBookComplete(
  kills: Partial<Record<string, number>> | undefined,
  hasFlag: (flag: string) => boolean,
): boolean {
  for (const id of BESTIARY_KEYS) {
    if ((kills?.[id] ?? 0) > 0) continue
    const once = BOSS_ONCE[id]
    if (!once || !once.some(hasFlag)) return false
  }
  return true
}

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
