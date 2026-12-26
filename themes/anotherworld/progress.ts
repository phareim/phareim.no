/**
 * The crossing's progress: this browser's copy in localStorage, the rule
 * for merging it with the copy on the player's profile (newest write wins,
 * as in Neon Shrine), and a summary the Hangar can show without loading the
 * engine. Pure apart from the storage helpers, which swallow every error.
 */
import type { ChapterId, ShoreSave } from './types'

export const SAVE_KEY = 'phareim.shore'
export const CLEARED_KEY = 'phareim.shoreClearedAt'
export const BEST_KEY = 'phareim.shoreBest'
export const RECORDS_KEY = 'phareim.shoreRecords'
export const TIMER_HUD_KEY = 'phareim.shoreTimerHud'

const ROMAN: Record<ChapterId, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' }
const TITLES: Record<ChapterId, string> = { 1: 'THE POOL', 2: 'THE BEAST', 3: 'THE CAGE', 4: 'THE HALL', 5: 'THE LAMP' }

export const CHAPTER_COUNT = 5
export const ECHO_COUNT = 5
export const ALL_ECHOES_MASK = (1 << ECHO_COUNT) - 1

/** Counts discovered echoes in a 5-bit mask. */
export function countEchoes(mask: number): number {
  let n = 0
  let v = mask & ALL_ECHOES_MASK
  while (v) { n += v & 1; v >>= 1 }
  return n
}

/** True when all five optional Echoes have been discovered across the crossing. */
export function hasAllEchoes(mask: number): boolean {
  return (mask & ALL_ECHOES_MASK) === ALL_ECHOES_MASK
}

export interface ShoreSummary {
  chapter: ChapterId
  roman: string
  title: string
  elapsed: number
}

/** Loose read of a save as the API hands it back; null if it is not one. */
export function summarizeShoreRaw(raw: unknown): ShoreSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const ch = r.chapter
  if (ch !== 1 && ch !== 2 && ch !== 3 && ch !== 4 && ch !== 5) return null
  const elapsed = typeof r.elapsed === 'number' && Number.isFinite(r.elapsed) ? r.elapsed : 0
  return { chapter: ch, roman: ROMAN[ch], title: TITLES[ch], elapsed }
}

export function chapterLabel(ch: ChapterId): string {
  return `${ROMAN[ch]} · ${TITLES[ch]}`
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** Speedrun timer readout to tenths of a second (`m:ss.d` or `h:mm:ss.d`). */
export function formatSpeedrunTime(seconds: number): string {
  const tenths = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 10))
  const totalSec = Math.floor(tenths / 10)
  const d = tenths % 10
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const sec = String(totalSec % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}.${d}` : `${m}:${sec}.${d}`
}

// ---- speedrun & challenge records (local-only, never bloats ShoreSave) ----

export interface ShoreRecords {
  bestTime: number | null
  bestNoDeathTime: number | null
  bestAllEchoesTime: number | null
  fewestDeaths: number | null
  clears: number
  noDeathCleared: boolean
  trueEndingCleared: boolean
}

export interface FinishOutcome {
  records: ShoreRecords
  isNewBest: boolean
  isNewNoDeathBest: boolean
  isNewAllEchoesBest: boolean
  isNoDeath: boolean
  isAllEchoes: boolean
}

export function emptyRecords(): ShoreRecords {
  return {
    bestTime: null,
    bestNoDeathTime: null,
    bestAllEchoesTime: null,
    fewestDeaths: null,
    clears: 0,
    noDeathCleared: false,
    trueEndingCleared: false,
  }
}

export function parseRecords(raw: unknown): ShoreRecords {
  const base = emptyRecords()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const posNum = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e7 ? Math.round(v * 10) / 10 : null
  const nonNegInt = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e6 ? Math.floor(v) : null
  return {
    bestTime: posNum(r.bestTime),
    bestNoDeathTime: posNum(r.bestNoDeathTime),
    bestAllEchoesTime: posNum(r.bestAllEchoesTime),
    fewestDeaths: nonNegInt(r.fewestDeaths),
    clears: nonNegInt(r.clears) ?? 0,
    noDeathCleared: r.noDeathCleared === true,
    trueEndingCleared: r.trueEndingCleared === true,
  }
}

/** Updates local speedrun & challenge PBs after a completed crossing. */
export function recordFinish(
  prev: ShoreRecords,
  run: { elapsed: number; deaths: number; echoes: number },
): FinishOutcome {
  const elapsed = Math.max(0.1, Math.round((Number.isFinite(run.elapsed) ? run.elapsed : 0) * 10) / 10)
  const deaths = Math.max(0, Math.floor(Number.isFinite(run.deaths) ? run.deaths : 0))
  const echoes = Math.max(0, Math.min(ECHO_COUNT, Math.floor(Number.isFinite(run.echoes) ? run.echoes : 0)))
  const isNoDeath = deaths === 0
  const isAllEchoes = echoes >= ECHO_COUNT

  const isNewBest = prev.bestTime === null || elapsed < prev.bestTime
  const isNewNoDeathBest = isNoDeath && (prev.bestNoDeathTime === null || elapsed < prev.bestNoDeathTime)
  const isNewAllEchoesBest = isAllEchoes && (prev.bestAllEchoesTime === null || elapsed < prev.bestAllEchoesTime)

  const records: ShoreRecords = {
    bestTime: isNewBest ? elapsed : prev.bestTime,
    bestNoDeathTime: isNewNoDeathBest ? elapsed : prev.bestNoDeathTime,
    bestAllEchoesTime: isNewAllEchoesBest ? elapsed : prev.bestAllEchoesTime,
    fewestDeaths: prev.fewestDeaths === null ? deaths : Math.min(prev.fewestDeaths, deaths),
    clears: prev.clears + 1,
    noDeathCleared: prev.noDeathCleared || isNoDeath,
    trueEndingCleared: prev.trueEndingCleared || isAllEchoes,
  }
  return { records, isNewBest, isNewNoDeathBest, isNewAllEchoesBest, isNoDeath, isAllEchoes }
}

// ---- merging with the profile ----

export interface RemoteSave {
  data: unknown | null
  savedAt: number
  best: number | null
  clears: number
}

export type SyncAction =
  | { kind: 'pull'; save: ShoreSave | null }
  | { kind: 'push'; save: ShoreSave | null; savedAt: number }
  | { kind: 'none' }

/**
 * Newest write wins. `localAt` is this browser's last write (the save's
 * stamp, or the moment it was cleared by a finish or a new crossing).
 */
export function reconcile(local: ShoreSave | null, localAt: number, remote: RemoteSave | null, remoteData: ShoreSave | null): SyncAction {
  if (!remote) return local || localAt > 0 ? { kind: 'push', save: local, savedAt: localAt } : { kind: 'none' }
  if (remote.savedAt > localAt) {
    if (remote.data !== null && !remoteData) return local ? { kind: 'push', save: local, savedAt: localAt } : { kind: 'none' }
    return { kind: 'pull', save: remoteData }
  }
  if (localAt > remote.savedAt) return { kind: 'push', save: local, savedAt: localAt }
  return { kind: 'none' }
}

// ---- this browser ----

function read(key: string): string | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* private mode */ }
}

export function readLocalRaw(): unknown {
  const raw = read(SAVE_KEY)
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export function writeLocalSave(save: ShoreSave): void {
  write(SAVE_KEY, JSON.stringify(save))
}

/** Removes the save and remembers when, so an older profile copy cannot bring it back. */
export function clearLocalSave(at: number): void {
  write(SAVE_KEY, null)
  write(CLEARED_KEY, String(at))
}

export function localSavedAt(save: ShoreSave | null): number {
  if (save?.savedAt) return save.savedAt
  const at = parseInt(read(CLEARED_KEY) || '', 10)
  return Number.isFinite(at) && at > 0 ? at : 0
}

export function readLocalBest(): number | null {
  const v = parseFloat(read(BEST_KEY) || '')
  return Number.isFinite(v) && v > 0 ? v : null
}

export function writeLocalBest(seconds: number): void {
  write(BEST_KEY, String(seconds))
}

export function readLocalRecords(): ShoreRecords {
  const raw = read(RECORDS_KEY)
  let rec = emptyRecords()
  if (raw) {
    try { rec = parseRecords(JSON.parse(raw)) } catch { rec = emptyRecords() }
  }
  // Honour any legacy single-number best time already stored in BEST_KEY.
  const legacyBest = readLocalBest()
  if (legacyBest !== null && (rec.bestTime === null || legacyBest < rec.bestTime)) {
    rec.bestTime = Math.round(legacyBest * 10) / 10
  }
  return rec
}

export function writeLocalRecords(rec: ShoreRecords): void {
  write(RECORDS_KEY, JSON.stringify(rec))
}

export function readTimerHud(): boolean {
  return read(TIMER_HUD_KEY) === '1'
}

export function writeTimerHud(on: boolean): void {
  write(TIMER_HUD_KEY, on ? '1' : '0')
}
