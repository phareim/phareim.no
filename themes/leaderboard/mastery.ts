import { GAMES, TOP_N, type BoardRow, type GameBoard } from './games'

/**
 * Client-side Hall of Fame trophy room logic:
 *  - Board tab catalog (virtual Arcade Legend overall board + all GAMES)
 *  - Overall Mastery points computed purely from fetched per-game boards
 *  - Signed-in pilot gap-to-next-rank callouts & progress ratios
 *  - Session-to-session rank-up deltas persisted per player in localStorage
 *  - Unified horizontal + vertical swipe classification
 *
 * Pure TypeScript with zero Vue/Nuxt/DOM dependencies so Node tests can import
 * it directly. Never mutates or re-exports altered `GAMES`.
 */

export const OVERALL_ID = 'overall' as const

export interface BoardTab {
  id: string
  /** Full title shown in the board header. */
  title: string
  /** Crisp 3-letter arcade code for the instant tab bar (pixel-font safe). */
  short: string
  /** One-line subtitle under the title. */
  tagline: string
  /** Accent hex color for the Hall's crystal braziers and highlights. */
  accent: string
  /** True for the combined Arcade Legend board. */
  isOverall: boolean
  /** True for parked legacy cabinets whose scores are preserved. */
  parked?: boolean
}

const GAME_META: Record<string, { short: string; accent: string; parked?: boolean }> = {
  voyagers2: { short: 'SV2', accent: '#2ff3ff' },
  breakout: { short: 'PAD', accent: '#ff8a3d' },
  rtype: { short: 'GTY', accent: '#9a4ff0' },
  invaders: { short: 'INV', accent: '#3fd8b0' },
  invasive: { short: 'MK2', accent: '#ff3b5c' },
  starfox: { short: 'FOX', accent: '#58b4ff' },
  outrun: { short: 'OUT', accent: '#ff2fa0' },
  tetris: { short: 'RBG', accent: '#b6ff4a' },
  galaga: { short: 'SV1', accent: '#cfc6ff', parked: true },
}

/** Ordered list of Hall of Fame tabs: Arcade Legend first, then every score game. */
export function buildBoardTabs(): BoardTab[] {
  const overall: BoardTab = {
    id: OVERALL_ID,
    title: 'Arcade Legend',
    short: 'ALL',
    tagline: 'Overall mastery · all cabinets combined',
    accent: '#ffd23f',
    isOverall: true,
  }
  const perGame: BoardTab[] = GAMES.map((g) => {
    const meta = GAME_META[g.id]
    const fallbackShort = g.id.slice(0, 3).toUpperCase()
    return {
      id: g.id,
      title: g.title,
      short: meta?.short ?? fallbackShort,
      tagline: g.tagline,
      accent: meta?.accent ?? '#2ff3ff',
      isOverall: false,
      parked: meta?.parked,
    }
  })
  return [overall, ...perGame]
}

export const BOARD_TABS: readonly BoardTab[] = buildBoardTabs()

/** Grand Prix points for top-10 finishes per cabinet; 5 pts for ranked participation beyond #10. */
export const RANK_POINTS: readonly number[] = [100, 75, 60, 48, 40, 32, 26, 20, 15, 10]
export const PARTICIPATION_POINTS = 5

export function pointsForRank(rank: number): number {
  if (!Number.isInteger(rank) || rank < 1) return 0
  return rank <= RANK_POINTS.length ? RANK_POINTS[rank - 1]! : PARTICIPATION_POINTS
}

export interface MasteryRow extends BoardRow {
  /** Total Arcade Mastery points across all cabinets (mirrors `score`). */
  points: number
  /** Distinct cabinets where this pilot holds a rank. */
  gamesPlayed: number
  /** Number of #1 finishes. */
  golds: number
  /** Number of #2 finishes. */
  silvers: number
  /** Number of #3 finishes. */
  bronzes: number
  /** Best rank achieved on any cabinet. */
  bestRank: number
  /** Cabinet where this pilot scored highest mastery points (tie-break: GAMES order). */
  topGameId: string | null
}

export interface MasteryBoard {
  top: MasteryRow[]
  total: number
  me: MasteryRow | null
  activeGames: number
  totalGames: number
}

interface PilotAccumulator {
  key: string
  name: string
  avatar: string | null
  me: boolean
  points: number
  gamesPlayed: number
  golds: number
  silvers: number
  bronzes: number
  bestRank: number
  rankSum: number
  topGameId: string | null
  topGamePts: number
}

/**
 * Computes the combined Arcade Legend (Overall Mastery) board purely from the
 * fetched per-game boards. Deduplicates players per cabinet so a signed-in
 * pilot appearing in both `board.top` and `board.me` is counted once per game.
 */
export function computeMasteryBoard(boards: Record<string, GameBoard> | null | undefined): MasteryBoard {
  const totalGames = GAMES.length
  if (!boards) {
    return { top: [], total: 0, me: null, activeGames: 0, totalGames }
  }

  const pilots = new Map<string, PilotAccumulator>()
  let activeGames = 0

  for (const game of GAMES) {
    const board = boards[game.id]
    if (!board) continue
    if (board.total > 0 || board.top.length > 0) activeGames += 1

    const seenInGame = new Set<string>()
    const candidates: BoardRow[] = [...board.top]
    if (board.me) candidates.push(board.me)

    for (const row of candidates) {
      if (!row || !Number.isInteger(row.rank) || row.rank < 1) continue
      const id = row.key || (row.me ? '__me__' : `name:${row.name}`)
      if (seenInGame.has(id)) continue
      seenInGame.add(id)

      const pts = pointsForRank(row.rank)
      let acc = pilots.get(id)
      if (!acc) {
        acc = {
          key: row.key || id,
          name: row.name,
          avatar: row.avatar,
          me: row.me,
          points: 0,
          gamesPlayed: 0,
          golds: 0,
          silvers: 0,
          bronzes: 0,
          bestRank: row.rank,
          rankSum: 0,
          topGameId: null,
          topGamePts: -1,
        }
        pilots.set(id, acc)
      }

      acc.points += pts
      acc.gamesPlayed += 1
      if (row.rank === 1) acc.golds += 1
      else if (row.rank === 2) acc.silvers += 1
      else if (row.rank === 3) acc.bronzes += 1
      if (row.rank < acc.bestRank) acc.bestRank = row.rank
      acc.rankSum += row.rank
      if (row.me) acc.me = true
      if (!acc.avatar && row.avatar) acc.avatar = row.avatar
      if (row.name) acc.name = row.name
      if (pts > acc.topGamePts) {
        acc.topGamePts = pts
        acc.topGameId = game.id
      }
    }
  }

  const sorted = [...pilots.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if (b.golds !== a.golds) return b.golds - a.golds
    const podiumDiff = (b.golds + b.silvers + b.bronzes) - (a.golds + a.silvers + a.bronzes)
    if (podiumDiff !== 0) return podiumDiff
    if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed
    const avgDiff = (a.rankSum / Math.max(1, a.gamesPlayed)) - (b.rankSum / Math.max(1, b.gamesPlayed))
    if (Math.abs(avgDiff) > 1e-9) return avgDiff
    return a.name.localeCompare(b.name)
  })

  const ranked: MasteryRow[] = sorted.map((p, i) => ({
    rank: i + 1,
    key: p.key,
    name: p.name,
    score: p.points,
    points: p.points,
    me: p.me,
    avatar: p.avatar,
    gamesPlayed: p.gamesPlayed,
    golds: p.golds,
    silvers: p.silvers,
    bronzes: p.bronzes,
    bestRank: p.bestRank,
    topGameId: p.topGameId,
  }))

  return {
    top: ranked.slice(0, TOP_N),
    total: ranked.length,
    me: ranked.find(r => r.me) ?? null,
    activeGames,
    totalGames,
  }
}

export interface MasteryTier {
  label: string
  color: 'gold' | 'cyan' | 'pink' | 'muted'
}

export function masteryTier(row: Pick<MasteryRow, 'points' | 'golds' | 'gamesPlayed'> | null | undefined): MasteryTier {
  if (!row || row.points <= 0) return { label: 'ROOKIE', color: 'muted' }
  if (row.points >= 300 || row.golds >= 3) return { label: 'ARCADE LEGEND', color: 'gold' }
  if (row.points >= 180 || row.golds >= 2) return { label: 'GRAND MASTER', color: 'gold' }
  if (row.points >= 100 || row.golds >= 1) return { label: 'CHAMPION', color: 'cyan' }
  if (row.points >= 40 || row.gamesPlayed >= 3) return { label: 'RISING ACE', color: 'pink' }
  return { label: 'CHALLENGER', color: 'cyan' }
}

/** Comma-grouped integer for callouts & podiums (all glyphs exist in neon-pixel.woff). */
export function formatNumber(n: number): string {
  const safe = Math.max(0, Math.round(n))
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Zero-padded 6-digit arcade score for aligned table columns. */
export function formatArcadeScore(n: number): string {
  const safe = Math.max(0, Math.round(n))
  return String(safe).padStart(6, '0')
}

/** Compact number for tight badges (e.g. +1.2K). */
export function formatCompact(n: number): string {
  const safe = Math.max(0, Math.round(n))
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (safe >= 10_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return formatNumber(safe)
}

export interface NextRankCallout {
  kind: 'crown' | 'sole-crown' | 'chase' | 'top10' | 'unranked' | 'empty'
  headline: string
  detail: string | null
  targetRank: number | null
  gap: number
  lead: number
  /** 0..1 progress toward next rank (1 when holding #1). */
  progress: number
}

/**
 * Computes the signed-in pilot's gap to the next rank (or crown lead when #1,
 * or Top-10 cutoff when outside Top 10). Works for both per-game boards and
 * the combined Arcade Legend mastery board.
 */
export function computeNextRankGap(
  board: { top: readonly BoardRow[]; total: number; me: BoardRow | null } | null | undefined,
  opts: { isMastery?: boolean; gameTitle?: string } = {},
): NextRankCallout {
  const isMastery = !!opts.isMastery
  const suffix = isMastery ? ' PTS' : ''

  if (!board || (board.total === 0 && board.top.length === 0)) {
    return {
      kind: 'empty',
      headline: 'UNCLAIMED THRONE',
      detail: 'BE THE FIRST CHAMPION',
      targetRank: 1,
      gap: 1,
      lead: 0,
      progress: 0,
    }
  }

  const { top, total, me } = board

  if (!me) {
    if (total < TOP_N && top.length > 0) {
      return {
        kind: 'unranked',
        headline: isMastery ? 'PLAY ANY CABINET TO RANK' : 'OPEN TOP 10 SPOT',
        detail: `#1 ${formatNumber(top[0]!.score)}${suffix}`,
        targetRank: total + 1,
        gap: 1,
        lead: 0,
        progress: 0,
      }
    }
    const cutoff = top[top.length - 1]
    const bar = cutoff ? cutoff.score : 1
    return {
      kind: 'unranked',
      headline: `TOP 10 BAR ${formatNumber(bar)}${suffix}`,
      detail: top[0] ? `#1 ${formatNumber(top[0].score)}${suffix}` : null,
      targetRank: top.length || TOP_N,
      gap: bar + 1,
      lead: 0,
      progress: 0,
    }
  }

  // Champion (#1)
  if (me.rank === 1) {
    const runnerUp = top.find(r => r.rank === 2) ?? top[1]
    if (!runnerUp || runnerUp.key === me.key) {
      return {
        kind: 'sole-crown',
        headline: isMastery ? 'SOLE ARCADE LEGEND' : 'UNDISPUTED #1',
        detail: isMastery ? `${formatNumber(me.score)} PTS` : `BEST ${formatNumber(me.score)}`,
        targetRank: null,
        gap: 0,
        lead: me.score,
        progress: 1,
      }
    }
    const lead = Math.max(0, me.score - runnerUp.score)
    return {
      kind: 'crown',
      headline: lead > 0 ? `CROWN LEAD +${formatNumber(lead)}${suffix}` : 'TIED #1 · CROWN HELD',
      detail: `OVER ${runnerUp.name.toUpperCase()}`,
      targetRank: null,
      gap: 0,
      lead,
      progress: 1,
    }
  }

  // Inside Top N: chase rank - 1 directly
  const ahead = top.find(r => r.rank === me.rank - 1)
  if (ahead) {
    const diff = Math.max(0, ahead.score - me.score)
    const targetLabel = ahead.rank === 1
      ? '#1 CROWN'
      : ahead.rank <= 3
        ? `#${ahead.rank} PODIUM`
        : `#${ahead.rank}`
    const progress = ahead.score > 0
      ? Math.max(0.06, Math.min(0.98, diff === 0 ? 0.98 : me.score / ahead.score))
      : 0.5
    return {
      kind: 'chase',
      headline: diff > 0 ? `${formatNumber(diff)}${suffix} TO ${targetLabel}` : `+1${suffix} TO PASS ${targetLabel}`,
      detail: `PASS ${ahead.name.toUpperCase()}`,
      targetRank: ahead.rank,
      gap: diff > 0 ? diff : 1,
      lead: 0,
      progress,
    }
  }

  // Outside Top N: chase the Top-N cutoff
  const cutoff = top[top.length - 1]
  if (cutoff) {
    const diff = Math.max(0, cutoff.score - me.score)
    const progress = cutoff.score > 0
      ? Math.max(0.05, Math.min(0.95, diff === 0 ? 0.95 : me.score / cutoff.score))
      : 0
    return {
      kind: 'top10',
      headline: diff > 0 ? `${formatNumber(diff)}${suffix} TO TOP ${top.length}` : `+1${suffix} TO TOP ${top.length}`,
      detail: `RANK #${me.rank} OF ${total}`,
      targetRank: top.length,
      gap: diff > 0 ? diff : 1,
      lead: 0,
      progress,
    }
  }

  return {
    kind: 'top10',
    headline: `RANK #${me.rank} OF ${total}`,
    detail: null,
    targetRank: null,
    gap: 0,
    lead: 0,
    progress: 0,
  }
}

// --- Session-to-session rank-up deltas -------------------------------------

export interface SeenRankEntry {
  rank: number
  score: number
}

export type SeenRankMap = Record<string, SeenRankEntry>

export interface RankDelta {
  kind: 'up' | 'down' | 'new' | 'pb' | 'same'
  places: number
  scoreGain: number
  badge: string
}

const SAME_DELTA: RankDelta = { kind: 'same', places: 0, scoreGain: 0, badge: '' }

export function computeRankDelta(prev: SeenRankEntry | undefined, curr: SeenRankEntry | null | undefined): RankDelta {
  if (!curr || !Number.isInteger(curr.rank) || curr.rank < 1) return SAME_DELTA
  if (!prev) {
    return { kind: 'new', places: 0, scoreGain: curr.score, badge: 'NEW' }
  }
  const scoreGain = Math.max(0, curr.score - prev.score)
  if (curr.rank < prev.rank) {
    const places = prev.rank - curr.rank
    return { kind: 'up', places, scoreGain, badge: `▲+${places}` }
  }
  if (curr.rank > prev.rank) {
    const places = curr.rank - prev.rank
    return { kind: 'down', places, scoreGain, badge: `▼-${places}` }
  }
  if (scoreGain > 0) {
    return { kind: 'pb', places: 0, scoreGain, badge: `PB +${formatCompact(scoreGain)}` }
  }
  return SAME_DELTA
}

/**
 * Compares the player's current ranks across every board against their previous
 * stored snapshot. When `prev` is null (cold start — first time ever opening
 * the upgraded board), returns empty deltas so existing scores are not falsely
 * flagged as NEW.
 */
export function computeRankDeltas(prev: SeenRankMap | null, curr: SeenRankMap): Record<string, RankDelta> {
  const out: Record<string, RankDelta> = {}
  if (!prev) return out
  for (const [id, entry] of Object.entries(curr)) {
    const delta = computeRankDelta(prev[id], entry)
    if (delta.kind !== 'same') out[id] = delta
  }
  return out
}

/** Extracts the signed-in pilot's `{ rank, score }` per board (including Arcade Legend). */
export function extractSeenRanks(
  boards: Record<string, GameBoard> | null | undefined,
  mastery: MasteryBoard | null | undefined,
): SeenRankMap {
  const out: SeenRankMap = {}
  if (mastery?.me) {
    out[OVERALL_ID] = { rank: mastery.me.rank, score: mastery.me.points }
  }
  if (boards) {
    for (const g of GAMES) {
      const me = boards[g.id]?.me
      if (me) out[g.id] = { rank: me.rank, score: me.score }
    }
  }
  return out
}

const SEEN_STORAGE_PREFIX = 'phareim.lb.seen.'

export function readSeenRanks(playerId: string): SeenRankMap | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(SEEN_STORAGE_PREFIX + playerId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const out: SeenRankMap = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        const rank = (v as { rank?: unknown }).rank
        const score = (v as { score?: unknown }).score
        if (typeof rank === 'number' && Number.isInteger(rank) && rank >= 1 && typeof score === 'number' && score >= 0) {
          out[k] = { rank, score }
        }
      }
    }
    return out
  } catch {
    return null
  }
}

export function writeSeenRanks(playerId: string, ranks: SeenRankMap): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(SEEN_STORAGE_PREFIX + playerId, JSON.stringify(ranks))
  } catch {
    // storage unavailable — deltas live for this visit only
  }
}

// --- Touch swipe classification --------------------------------------------

/**
 * Classifies a touch gesture for instant game-tab switching:
 *  - Swipe left / up → +1 (next board)
 *  - Swipe right / down → -1 (previous board)
 *  - Short, slow, or diagonal drags → 0
 */
export function classifySwipe(dx: number, dy: number, elapsedMs: number): -1 | 0 | 1 {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || elapsedMs < 0 || elapsedMs > 700) return 0
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax >= 40 && ax >= ay * 1.2) return dx < 0 ? 1 : -1
  if (ay >= 48 && ay >= ax * 1.2) return dy < 0 ? 1 : -1
  return 0
}
