/**
 * Space Voyagers II: Ace Gauntlet — escalating 3-round Boss & Ace Skirmish Mode.
 * Accessed from the Deep Dish break-room arcade cabinet or the title screen.
 * Tracks local best score & Ace Medal rank (`S` / `A` / `B` / `C`) in its own
 * storage key (`voyagers2.gauntlet`), never touching the main Campaign Hall of Fame.
 */
import type { MissionDef } from './missions.ts'
import type { PilotId, ShipKind, SpawnGroup } from './types.ts'

export type AceRank = 'S' | 'A' | 'B' | 'C'

export const ACE_RANK_ORDER: Record<AceRank, number> = { C: 1, B: 2, A: 3, S: 4 }

export const ACE_RANK_TITLES: Record<AceRank, string> = {
  S: 'GOLDEN CALZONE ACE',
  A: 'OVEN ACE',
  B: 'HOT DELIVERY',
  C: 'CRUSTY CONTENDER',
}

export const GAUNTLET_STORAGE_KEY = 'voyagers2.gauntlet'

export interface GauntletRun {
  won: boolean
  score: number
  roundsCleared: number
  maxStreak: number
  torpSaves: number
  hullPct: number
  secs: number
  pilot: PilotId
}

export interface GauntletRecord {
  version: 1
  bestScore: number
  bestRank: AceRank
  clears: number
  bestSecs: number
  pilot: PilotId
}

const g = (kind: ShipKind, count: number, from: SpawnGroup['from'], range: number, extra: Partial<SpawnGroup> = {}): SpawnGroup => ({
  kind, count, from, range, goFor: 'player', delay: 0, ...extra,
})

/**
 * 3-Round Ace & Boss Gauntlet:
 *   Round 1: Prince Parmesan (Golden Grater, 3 phases) + Rat flankers
 *   Round 2: Hans Duo (Century Pigeon, 2 phases + Kessel Sprint) + Bear escorts
 *   Round 3: Capital Strike Blitz — OUTLET PRIME (turrets + fighter bay) + Hounds & Gorilla
 */
export const ACE_GAUNTLET: MissionDef = {
  id: 'gauntlet',
  title: 'ACE GAUNTLET',
  tagline: 'THREE ROUNDS. PARMESAN, HANS DUO, THEN OUTLET PRIME. NO RETREATS.',
  act: 3,
  wing: ['ridley'],
  torps: 3,
  goal: { type: 'kill', kind: 'outlet', endOnKill: true },
  placed: [{
    kind: 'outlet',
    nav: 3,
    at: [0, 0, -2500],
    name: 'OUTLET PRIME',
    launcher: { group: g('rat', 2, 'far', 320, { skill: 0.55 }), every: 26, max: 3 },
  }],
  navs: [
    { name: 'DEEP DISH', at: [0, 0, 0], groups: [] },
    {
      name: 'R1: PARMESAN',
      at: [0, 0, -26],
      groups: [
        g('parmesan', 1, 'ahead', 2400, { skill: 0.82, ace: 'parmesan' }),
        g('rat', 2, 'left', 2600, { delay: 5, skill: 0.5 }),
      ],
    },
    {
      name: 'R2: HANS DUO',
      at: [18, 2, -52],
      groups: [
        g('pigeon', 1, 'ahead', 2400, { skill: 0.84, ace: 'duo' }),
        g('bear', 2, 'right', 2600, { delay: 6, skill: 0.56 }),
      ],
    },
    {
      name: 'R3: CAPITAL BLITZ',
      at: [-14, -2, -78],
      groups: [
        g('hound', 2, 'ahead', 2700, { skill: 0.52 }),
        g('gorilla', 1, 'left', 2500, { delay: 9, skill: 0.56 }),
        g('bear', 1, 'right', 2400, { delay: 16, skill: 0.55 }),
      ],
    },
  ],
}

/** Compute the Ace Medal rank (`S` / `A` / `B` / `C`) for a finished Gauntlet run. */
export function computeAceMedal(run: Omit<GauntletRun, 'pilot'>): AceRank {
  if (!run.won) return 'C'
  const cleanBonus = (run.hullPct >= 70 ? 1 : 0) + (run.maxStreak >= 3 ? 1 : 0) + (run.torpSaves >= 1 ? 1 : 0)
  if (run.score >= 22000 || (run.score >= 18000 && cleanBonus >= 2)) return 'S'
  if (run.score >= 14500 || (run.score >= 12000 && cleanBonus >= 1)) return 'A'
  return 'B'
}

export function isAceRank(v: unknown): v is AceRank {
  return v === 'S' || v === 'A' || v === 'B' || v === 'C'
}

export function readGauntletRecord(raw: string | null): GauntletRecord | null {
  if (!raw) return null
  try {
    const r = JSON.parse(raw) as Partial<GauntletRecord>
    if (r.version !== 1 || !isAceRank(r.bestRank)) return null
    if (r.pilot !== 'rex' && r.pilot !== 'nova') return null
    return {
      version: 1,
      bestScore: Math.max(0, Math.round(Number(r.bestScore) || 0)),
      bestRank: r.bestRank,
      clears: Math.max(0, Math.round(Number(r.clears) || 0)),
      bestSecs: Math.max(0, Math.round(Number(r.bestSecs) || 0)),
      pilot: r.pilot,
    }
  } catch {
    return null
  }
}

export function updateGauntletRecord(
  prev: GauntletRecord | null,
  run: GauntletRun,
): { record: GauntletRecord; rank: AceRank; isNewBest: boolean } {
  const rank = computeAceMedal(run)
  const score = Math.max(0, Math.round(run.score))
  const isNewBest = !prev || score > prev.bestScore
  const bestRank: AceRank = !prev || ACE_RANK_ORDER[rank] > ACE_RANK_ORDER[prev.bestRank] ? rank : prev.bestRank
  const clears = (prev?.clears ?? 0) + (run.won ? 1 : 0)
  const bestSecs = run.won
    ? (prev && prev.bestSecs > 0 ? Math.min(prev.bestSecs, Math.max(1, run.secs)) : Math.max(1, run.secs))
    : (prev?.bestSecs ?? 0)
  const record: GauntletRecord = {
    version: 1,
    bestScore: isNewBest ? score : prev!.bestScore,
    bestRank,
    clears,
    bestSecs,
    pilot: isNewBest ? run.pilot : prev!.pilot,
  }
  return { record, rank, isNewBest }
}
