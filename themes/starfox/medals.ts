/**
 * Star Fox Mission Medals & Score-Attack records — pure grading and
 * localStorage persistence with no three.js, Vue or DOM imports, so
 * tests/starfox-medals.test.mjs can verify every rank and storage edge case.
 *
 * Clearing any of the 5 sectors awards a medal ribbon (BRONZE / SILVER /
 * GOLD / ACE) computed from sector score, enemy hits, squad survival,
 * barrel-roll counter-parries, and optional Phantom Belt mastery.
 *
 * Hall of Fame integrity: `submitScore('starfox', score)` remains strictly
 * tied to main campaign runs; Score-Attack single-sector sorties persist
 * local medals and sector bests here without ever touching Hall of Fame.
 */

import { SECTOR_COUNT } from './ids.ts'

export type MedalRank = 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD' | 'ACE'

export const MEDAL_ORDER: readonly MedalRank[] = ['NONE', 'BRONZE', 'SILVER', 'GOLD', 'ACE']

export const MEDAL_META: Readonly<Record<MedalRank, { short: string; label: string; color: string; bg: string }>> = {
  NONE: { short: '---', label: 'UNRANKED', color: '#5a5285', bg: '#140b26' },
  BRONZE: { short: 'BRZ', label: 'BRONZE', color: '#ff8a3d', bg: '#381c10' },
  SILVER: { short: 'SLV', label: 'SILVER', color: '#cfc6ff', bg: '#271f50' },
  GOLD: { short: 'GLD', label: 'GOLD', color: '#ffd23f', bg: '#45310f' },
  ACE: { short: 'ACE', label: 'ACE', color: '#2ff3ff', bg: '#12384a' },
}

export const MEDAL_STORAGE_KEY = 'starfoxMedalsV1'

/** Per-sector (0..4) score & hit par targets for full mastery points. */
export const SECTOR_PAR: readonly { score: number; hits: number }[] = [
  { score: 4500, hits: 18 },
  { score: 6500, hits: 22 },
  { score: 8500, hits: 24 },
  { score: 10000, hits: 26 },
  { score: 12500, hits: 28 },
]

export const MEDAL_WEIGHTS = {
  scoreMax: 40,
  hitsMax: 25,
  squadMax: 20,
  parryEach: 5,
  parryMax: 15,
  phantomBonus: 10,
} as const

export const MEDAL_THRESHOLDS = {
  silver: 45,
  gold: 68,
  ace: 88,
} as const

export interface SectorPerformance {
  /** 0..4 base sector index. */
  sectorIndex: number
  /** Score earned during this sector sortie. */
  score: number
  /** Enemies destroyed by the player during this sector. */
  hits: number
  /** Wingmen still alive at Mission Clear (0..squadTotal). */
  squadAlive: number
  /** Total wingmen flying (default 3). */
  squadTotal?: number
  /** Barrel-roll deflections / counter-parries performed in this sector. */
  parries: number
  /** Defeated the Shadow Wing Rival inside this sector's Phantom Belt. */
  phantomCleared?: boolean
}

export interface MedalEvaluation {
  rank: MedalRank
  points: number
  breakdown: {
    scorePts: number
    hitsPts: number
    squadPts: number
    parryPts: number
    bonusPts: number
  }
  nextRank: MedalRank | null
  tip: string
}

export function rankValue(rank: MedalRank): number {
  const i = MEDAL_ORDER.indexOf(rank)
  return i >= 0 ? i : 0
}

export function isHigherMedal(candidate: MedalRank, current: MedalRank): boolean {
  return rankValue(candidate) > rankValue(current)
}

/** Grade a cleared sector sortie into BRONZE / SILVER / GOLD / ACE. */
export function evaluateSectorMedal(perf: SectorPerformance): MedalEvaluation {
  const idx = ((Math.floor(perf.sectorIndex) % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT
  const par = SECTOR_PAR[idx]!
  const score = Math.max(0, perf.score)
  const hits = Math.max(0, perf.hits)
  const squadTotal = Math.max(1, perf.squadTotal ?? 3)
  const squadAlive = Math.max(0, Math.min(squadTotal, perf.squadAlive))
  const parries = Math.max(0, perf.parries)

  const scorePts = Math.min(MEDAL_WEIGHTS.scoreMax, Math.round((score / par.score) * MEDAL_WEIGHTS.scoreMax))
  const hitsPts = Math.min(MEDAL_WEIGHTS.hitsMax, Math.round((hits / par.hits) * MEDAL_WEIGHTS.hitsMax))
  const squadPts = Math.round((squadAlive / squadTotal) * MEDAL_WEIGHTS.squadMax)
  const parryPts = Math.min(MEDAL_WEIGHTS.parryMax, parries * MEDAL_WEIGHTS.parryEach)
  const bonusPts = perf.phantomCleared ? MEDAL_WEIGHTS.phantomBonus : 0
  const points = scorePts + hitsPts + squadPts + parryPts + bonusPts

  const aceEligible = (squadAlive === squadTotal || !!perf.phantomCleared) && parries >= 1
  let rank: MedalRank = 'BRONZE'
  if (points >= MEDAL_THRESHOLDS.ace && aceEligible) rank = 'ACE'
  else if (points >= MEDAL_THRESHOLDS.gold) rank = 'GOLD'
  else if (points >= MEDAL_THRESHOLDS.silver) rank = 'SILVER'

  let nextRank: MedalRank | null = null
  let tip = 'FLAWLESS SORTIE'
  if (rank === 'BRONZE') {
    nextRank = 'SILVER'
    tip = hits < par.hits * 0.6 ? 'CHAIN MORE KILLS' : 'PROTECT YOUR SQUAD'
  } else if (rank === 'SILVER') {
    nextRank = 'GOLD'
    tip = parries === 0 ? 'ROLL-PARRY BOLTS' : 'PUSH SCORE & MULTIPLIER'
  } else if (rank === 'GOLD') {
    nextRank = 'ACE'
    if (parries < 1) tip = 'LAND A ROLL PARRY FOR ACE'
    else if (squadAlive < squadTotal && !perf.phantomCleared) tip = 'KEEP FULL SQUAD OR CLEAR PHANTOM BELT'
    else tip = 'HIT WARP RING OR HIGHER COMBO'
  }

  return {
    rank,
    points,
    breakdown: { scorePts, hitsPts, squadPts, parryPts, bonusPts },
    nextRank,
    tip,
  }
}

export interface MedalRecord {
  rank: MedalRank
  bestScore: number
  bestHits: number
  bestParries: number
  clears: number
  phantomCleared: boolean
}

export type MedalStore = Partial<Record<number, MedalRecord>>

function validRank(v: unknown): MedalRank {
  return typeof v === 'string' && (MEDAL_ORDER as readonly string[]).includes(v) ? (v as MedalRank) : 'NONE'
}

function nonNegInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0
}

/** Parse persisted JSON cleanly; malformed or tampered payloads fall back safely. */
export function parseMedalStore(raw: string | null | undefined): MedalStore {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: MedalStore = {}
    for (let i = 0; i < SECTOR_COUNT; i++) {
      const entry = (parsed as Record<string, unknown>)[String(i)]
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const rec = entry as Record<string, unknown>
      const rank = validRank(rec.rank)
      if (rank === 'NONE') continue
      out[i] = {
        rank,
        bestScore: nonNegInt(rec.bestScore),
        bestHits: nonNegInt(rec.bestHits),
        bestParries: nonNegInt(rec.bestParries),
        clears: Math.max(1, nonNegInt(rec.clears)),
        phantomCleared: !!rec.phantomCleared,
      }
    }
    return out
  } catch {
    return {}
  }
}

export function serializeMedalStore(store: MedalStore): string {
  return JSON.stringify(store)
}

/** Merge a newly cleared sector evaluation into the store; returns updated store + upgrade flags. */
export function mergeMedalRecord(
  store: MedalStore,
  perf: SectorPerformance,
  evaluation: MedalEvaluation,
): { store: MedalStore; upgradedRank: boolean; newBestScore: boolean } {
  const idx = ((Math.floor(perf.sectorIndex) % SECTOR_COUNT) + SECTOR_COUNT) % SECTOR_COUNT
  const prev = store[idx]
  const score = Math.max(0, Math.floor(perf.score))
  const hits = Math.max(0, Math.floor(perf.hits))
  const parries = Math.max(0, Math.floor(perf.parries))
  const upgradedRank = !prev || isHigherMedal(evaluation.rank, prev.rank)
  const newBestScore = !prev || score > prev.bestScore
  const next: MedalRecord = {
    rank: upgradedRank ? evaluation.rank : prev!.rank,
    bestScore: prev ? Math.max(prev.bestScore, score) : score,
    bestHits: prev ? Math.max(prev.bestHits, hits) : hits,
    bestParries: prev ? Math.max(prev.bestParries, parries) : parries,
    clears: (prev?.clears ?? 0) + 1,
    phantomCleared: !!(prev?.phantomCleared || perf.phantomCleared),
  }
  return {
    store: { ...store, [idx]: next },
    upgradedRank,
    newBestScore,
  }
}

export function medalSummaryCounts(store: MedalStore): { earned: number; aces: number; golds: number; total: number } {
  let earned = 0
  let aces = 0
  let golds = 0
  for (let i = 0; i < SECTOR_COUNT; i++) {
    const r = store[i]?.rank ?? 'NONE'
    if (r !== 'NONE') earned++
    if (r === 'ACE') aces++
    if (r === 'GOLD' || r === 'ACE') golds++
  }
  return { earned, aces, golds, total: SECTOR_COUNT }
}

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function readMedalStore(storage?: StorageLike | null): MedalStore {
  try {
    const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
    return parseMedalStore(s?.getItem(MEDAL_STORAGE_KEY))
  } catch {
    return {}
  }
}

export function saveMedalStore(store: MedalStore, storage?: StorageLike | null): boolean {
  try {
    const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null)
    if (!s) return false
    s.setItem(MEDAL_STORAGE_KEY, serializeMedalStore(store))
    return true
  } catch {
    return false
  }
}
