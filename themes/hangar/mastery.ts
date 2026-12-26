/**
 * Pilot Callsign Rank Badges & Arcade Mastery showcase.
 * Pure client-side derivation from the existing `/api/profile` response
 * (bests, distinctGames, adventure saves) — zero server API changes.
 */

export type RankTone = 'cyan' | 'pink' | 'gold'

export interface PilotRank {
  id: string
  tier: string
  title: string
  motto: string
  minPoints: number
  tone: RankTone
}

export const PILOT_RANKS: readonly PilotRank[] = [
  { id: 'cadet', tier: 'I', title: 'CADET', motto: 'FIRST SORTIE READY', minPoints: 0, tone: 'cyan' },
  { id: 'scout', tier: 'II', title: 'SCOUT', motto: 'COAST PATROL', minPoints: 150, tone: 'cyan' },
  { id: 'wingman', tier: 'III', title: 'WINGMAN', motto: 'SQUADRON CERTIFIED', minPoints: 400, tone: 'cyan' },
  { id: 'striker', tier: 'IV', title: 'STRIKER', motto: 'VANDAL CLASS CLEARANCE', minPoints: 750, tone: 'pink' },
  { id: 'vanguard', tier: 'V', title: 'VANGUARD', motto: 'ARCADE VETERAN', minPoints: 1200, tone: 'pink' },
  { id: 'ace', tier: 'VI', title: 'ACE PILOT', motto: 'TOP OF THE BAY', minPoints: 1750, tone: 'gold' },
  { id: 'legend', tier: 'VII', title: 'NEON LEGEND', motto: 'COAST IMMORTAL', minPoints: 2400, tone: 'gold' },
] as const

export interface PilotBadge {
  id: string
  glyph: string
  label: string
  detail: string
  earned: boolean
  tone: RankTone
  /** Optional counter badge (e.g. number of #1 crowns). */
  count?: number
}

export interface MasteryBest {
  score: number
  rank: number
}

export interface MasterySave {
  data: unknown | null
  savedAt: number
  best: number | null
  clears: number
}

export interface MasteryInput {
  bests: Record<string, MasteryBest | null | undefined>
  distinctGames: number
  saves: Record<string, MasterySave | null | undefined>
  /** Explicit score game ids to evaluate; falls back to keys of `bests`. */
  gameIds?: readonly string[]
  /** Explicit adventure ids to evaluate; falls back to keys of `saves`. */
  adventureIds?: readonly string[]
  /** Pre-counted started adventures (matches Landing's questLine check). */
  startedAdventures?: number
}

export interface PilotMastery {
  points: number
  rank: PilotRank
  nextRank: PilotRank | null
  /** 0..100 progress inside the current rank bracket (100 at max rank). */
  progressPct: number
  pointsToNext: number
  crowns: number
  podiums: number
  topTens: number
  bestRank: number | null
  totalScore: number
  startedAdventures: number
  clearedAdventures: number
  badges: PilotBadge[]
}

const VANDAL_UNLOCK_GAMES = 4
const TOUR_GAMES = 6

export function rankForPoints(points: number): PilotRank {
  const safe = Math.max(0, Number.isFinite(points) ? points : 0)
  let current = PILOT_RANKS[0]!
  for (const r of PILOT_RANKS) {
    if (safe >= r.minPoints) current = r
  }
  return current
}

export function nextRankFor(rank: PilotRank): PilotRank | null {
  const idx = PILOT_RANKS.findIndex(r => r.id === rank.id)
  if (idx < 0 || idx >= PILOT_RANKS.length - 1) return null
  return PILOT_RANKS[idx + 1]!
}

function scoreBonus(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0
  return Math.min(100, Math.round(Math.log10(Math.max(1, score)) * 18))
}

function rankBonus(rank: number): number {
  if (!Number.isFinite(rank) || rank < 1) return 25
  if (rank === 1) return 250
  if (rank <= 3) return 150
  if (rank <= 10) return 75
  return 25
}

export function computePilotMastery(input: MasteryInput): PilotMastery {
  const gameIds = input.gameIds ? [...input.gameIds] : Object.keys(input.bests)
  const adventureIds = input.adventureIds ? [...input.adventureIds] : Object.keys(input.saves)

  let scoredCount = 0
  let crowns = 0
  let podiums = 0
  let topTens = 0
  let bestRank: number | null = null
  let totalScore = 0
  let points = 0

  for (const id of gameIds) {
    const entry = input.bests[id]
    if (!entry || !Number.isFinite(entry.score) || entry.score <= 0) continue
    scoredCount++
    totalScore += Math.floor(entry.score)
    const r = Number.isFinite(entry.rank) && entry.rank >= 1 ? Math.floor(entry.rank) : 999
    if (r === 1) crowns++
    if (r <= 3) podiums++
    if (r <= 10) topTens++
    if (bestRank === null || r < bestRank) bestRank = r
    points += rankBonus(r) + scoreBonus(entry.score)
  }

  const distinct = Math.max(0, Math.floor(input.distinctGames || 0), scoredCount)
  points += distinct * 100

  let computedStarted = 0
  let clearedAdventures = 0
  for (const id of adventureIds) {
    const slot = input.saves[id]
    if (!slot) continue
    const cleared = (slot.clears ?? 0) > 0 || slot.best !== null
    if (cleared) clearedAdventures++
    if (cleared || slot.data !== null) computedStarted++
  }

  const startedAdventures = Math.max(
    clearedAdventures,
    input.startedAdventures !== undefined ? Math.max(0, Math.floor(input.startedAdventures)) : computedStarted,
  )

  points += startedAdventures * 80 + clearedAdventures * 180

  const rank = rankForPoints(points)
  const nextRank = nextRankFor(rank)
  let progressPct = 100
  let pointsToNext = 0
  if (nextRank) {
    const span = Math.max(1, nextRank.minPoints - rank.minPoints)
    progressPct = Math.max(0, Math.min(100, Math.round(((points - rank.minPoints) / span) * 100)))
    pointsToNext = Math.max(0, nextRank.minPoints - points)
  }

  const badges: PilotBadge[] = [
    {
      id: 'first-flight',
      glyph: '▶',
      label: 'SORTIE',
      detail: distinct >= 1 ? `SCORED IN ${distinct} ${distinct === 1 ? 'GAME' : 'GAMES'}` : 'POST ANY ARCADE SCORE',
      earned: distinct >= 1,
      tone: 'cyan',
    },
    {
      id: 'vandal-wing',
      glyph: '◈',
      label: 'VANDAL',
      detail: distinct >= VANDAL_UNLOCK_GAMES ? 'VANDAL STRIKER UNLOCKED' : `SCORE IN ${VANDAL_UNLOCK_GAMES} GAMES (${distinct}/${VANDAL_UNLOCK_GAMES})`,
      earned: distinct >= VANDAL_UNLOCK_GAMES,
      tone: 'gold',
    },
    {
      id: 'cabinet-crown',
      glyph: '★',
      label: crowns > 1 ? `CROWN ×${crowns}` : 'CROWN',
      detail: crowns >= 1 ? `#1 CHAMPION ON ${crowns} ${crowns === 1 ? 'CABINET' : 'CABINETS'}` : 'CLAIM #1 ON ANY CABINET',
      earned: crowns >= 1,
      tone: 'gold',
      count: crowns,
    },
    {
      id: 'podium-ace',
      glyph: '▲',
      label: 'PODIUM',
      detail: podiums >= 2 ? `TOP 3 ON ${podiums} CABINETS` : `TOP 3 IN 2 GAMES (${podiums}/2)`,
      earned: podiums >= 2,
      tone: 'pink',
      count: podiums,
    },
    {
      id: 'arcade-tour',
      glyph: '■',
      label: 'TOUR',
      detail: distinct >= TOUR_GAMES ? `PLAYED ${distinct} CABINETS` : `SCORE IN ${TOUR_GAMES} GAMES (${distinct}/${TOUR_GAMES})`,
      earned: distinct >= TOUR_GAMES,
      tone: 'pink',
    },
    {
      id: 'quest-walker',
      glyph: '◆',
      label: 'QUEST',
      detail: clearedAdventures >= 1
        ? `CLEARED ${clearedAdventures} ${clearedAdventures === 1 ? 'ADVENTURE' : 'ADVENTURES'}`
        : startedAdventures >= 2
          ? `EXPLORED ${startedAdventures} ADVENTURES`
          : 'CLEAR 1 OR START 2 ADVENTURES',
      earned: clearedAdventures >= 1 || startedAdventures >= 2,
      tone: 'cyan',
    },
  ]

  return {
    points,
    rank,
    nextRank,
    progressPct,
    pointsToNext,
    crowns,
    podiums,
    topTens,
    bestRank,
    totalScore,
    startedAdventures,
    clearedAdventures,
    badges,
  }
}
