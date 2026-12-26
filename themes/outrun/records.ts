/**
 * Pure Round 2 ("Legend Edition") data & logic for Nova & Rex' Drive to the
 * Mountains:
 * - 5 distinct Mountain/Coast Postcard Endings (A–E) & persistent discovery
 *   (`outrunEndings`, `X/5 POSTCARDS`),
 * - 15-node Route Pyramid coordinates & edges (shared by canvas & finish card),
 * - Per-route Personal-Best checkpoint split times, arcade split deltas
 *   (`-1.4S AHEAD` / `+0.8S BEHIND`) & Ghost Pace Car interpolation
 *   (`outrunSplits`),
 * - Beat-sync timing & accent inks for all 10 Global Radio stations.
 *
 * Pure and dependency-free of DOM/canvas/Vue/AudioContext and runtime relative
 * imports so plain `node --test` covers every branch directly (our tests assert
 * alignment against `themes/radio/catalog.ts`, `tracks.ts`, `engine.ts` &
 * `banter.ts`).
 */
import type { EndingLetter, GhostSample } from './engine'

export type { EndingLetter, GhostSample }
export type EndingTheme = 'maple' | 'cabin' | 'notch' | 'chalet' | 'aurora'

const CREAM = '#ffe9c4'
const GOLD = '#ffe45c'
const ORANGE = '#ff9a2c'
const RED = '#e2343f'
const TEAL = '#6cf0e8'
const AURORA_GREEN = '#4cf09a'
const AURORA_VIOLET = '#b06cf0'

const OUTRUN_OFFSET = 3
const ARCADE_OFFSET = 6

export interface EndingPostcard {
  node: 0 | 1 | 2 | 3 | 4
  letter: EndingLetter
  stage: string
  title: string
  /** Postcard epilogue line on the finish card. */
  blurb: string
  /** Short pixel-art header stamp on the goal postcard canvas. */
  stamp: string
  theme: EndingTheme
  accent: string
  secondary: string
}

export const ENDING_LETTERS: readonly EndingLetter[] = ['A', 'B', 'C', 'D', 'E']

/** Five distinct mountain destinations for column 5 (easiest left A -> hardest summit E). */
export const ENDING_POSTCARDS: readonly EndingPostcard[] = [
  {
    node: 0,
    letter: 'A',
    stage: 'MAPLE VALLEY',
    title: 'MAPLE PANCAKE DINER',
    blurb: 'SYRUP, RED MAPLES AND ZERO PAYPHONES. REX ORDERS A SHORT STACK FOR THE PIZZA.',
    stamp: 'POSTCARD A · MAPLE PANCAKE DINER',
    theme: 'maple',
    accent: ORANGE,
    secondary: GOLD,
  },
  {
    node: 1,
    letter: 'B',
    stage: 'CABIN ROAD',
    title: 'PINE RIDGE CABIN',
    blurb: 'CEDAR PORCH, WOODSTOVE AND NO PHONE LINE. REX TRIES TO TOAST A SLICE ON THE HEARTH.',
    stamp: 'POSTCARD B · PINE RIDGE CABIN',
    theme: 'cabin',
    accent: GOLD,
    secondary: CREAM,
  },
  {
    node: 2,
    letter: 'C',
    stage: 'THE NOTCH',
    title: 'GRANITE NOTCH LOOKOUT',
    blurb: 'TWO GRANITE WALLS AND A TICKING ENGINE. SIDE B CLICKS OVER ALL BY ITSELF.',
    stamp: 'POSTCARD C · GRANITE NOTCH',
    theme: 'notch',
    accent: CREAM,
    secondary: ORANGE,
  },
  {
    node: 3,
    letter: 'D',
    stage: 'SNOW LINE',
    title: 'ALPINE CHALET TERRACE',
    blurb: 'FIRST SNOW OF 1989 AGAIN. REX BUILDS A SNOWMAN AND LENDS IT HIS HEADBAND.',
    stamp: 'POSTCARD D · ALPINE CHALET',
    theme: 'chalet',
    accent: TEAL,
    secondary: CREAM,
  },
  {
    node: 4,
    letter: 'E',
    stage: 'SUMMIT ROAD',
    title: 'AURORA OBSERVATORY',
    blurb: 'TOP OF THE WORLD UNDER GREEN AURORA. NOVA CALLS IT A HILL. SHE IS SMILING.',
    stamp: 'POSTCARD E · AURORA OBSERVATORY',
    theme: 'aurora',
    accent: AURORA_GREEN,
    secondary: AURORA_VIOLET,
  },
]

export const ENDINGS_STORAGE_KEY = 'outrunEndings'
export const SPLITS_STORAGE_KEY = 'outrunSplits'
/** Seconds between recorded Ghost Pace Car samples along a stage. */
export const GHOST_SAMPLE_STEP = 0.75
export const GHOST_MAX_SAMPLES = 160

export function endingForNode(node: number): EndingPostcard {
  const idx = Math.max(0, Math.min(ENDING_POSTCARDS.length - 1, Math.floor(node)))
  return ENDING_POSTCARDS[idx]!
}

export function destinationLetter(node: number): EndingLetter {
  return endingForNode(node).letter
}

/** Parses persisted discovered endings (`outrunEndings`), ignoring corrupt or duplicate entries. */
export function parseEndings(raw: string | null | undefined): EndingLetter[] {
  if (!raw) return []
  let items: unknown[] = []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) items = parsed
    else if (typeof parsed === 'string') items = parsed.split(/[\s,]+/)
  } catch {
    items = raw.split(/[\s,]+/)
  }
  const seen = new Set<EndingLetter>()
  for (const item of items) {
    if (typeof item === 'string') {
      const up = item.trim().toUpperCase()
      if ((ENDING_LETTERS as readonly string[]).includes(up)) seen.add(up as EndingLetter)
    } else if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item < ENDING_LETTERS.length) {
      seen.add(ENDING_LETTERS[item]!)
    }
  }
  return ENDING_LETTERS.filter(l => seen.has(l))
}

export function serializeEndings(endings: readonly EndingLetter[]): string {
  const clean = ENDING_LETTERS.filter(l => endings.includes(l))
  return JSON.stringify(clean)
}

export function recordEnding(
  current: readonly EndingLetter[],
  node: number,
): { endings: EndingLetter[], letter: EndingLetter, isNew: boolean } {
  const letter = destinationLetter(node)
  const isNew = !current.includes(letter)
  const endings = ENDING_LETTERS.filter(l => l === letter || current.includes(l))
  return { endings, letter, isNew }
}

export function formatPostcardsBadge(endings: readonly EndingLetter[]): string {
  const count = ENDING_LETTERS.filter(l => endings.includes(l)).length
  return `${count}/${ENDING_LETTERS.length} POSTCARDS`
}

// ------------------------------------------------ route pyramid geometry

export interface PyramidNode {
  col: number
  node: number
  /** Normalized 0..1 coordinates inside a horizontal pyramid box (col 0 left -> col 4 right). */
  nx: number
  ny: number
  letter?: EndingLetter
}

export interface PyramidEdge {
  fromCol: number
  fromNode: number
  toCol: number
  toNode: number
}

const PYRAMID_COLS = 5

export const PYRAMID_NODES: readonly PyramidNode[] = (() => {
  const out: PyramidNode[] = []
  for (let col = 0; col < PYRAMID_COLS; col++) {
    const nx = col / (PYRAMID_COLS - 1)
    for (let node = 0; node <= col; node++) {
      // Spread vertically around 0.5 so col 4 spans [0..1] cleanly.
      const ny = 0.5 + (node - col / 2) / (PYRAMID_COLS - 1)
      out.push({
        col,
        node,
        nx,
        ny,
        letter: col === PYRAMID_COLS - 1 ? ENDING_LETTERS[node] : undefined,
      })
    }
  }
  return out
})()

export const PYRAMID_EDGES: readonly PyramidEdge[] = (() => {
  const out: PyramidEdge[] = []
  for (let col = 0; col < PYRAMID_COLS - 1; col++) {
    for (let node = 0; node <= col; node++) {
      out.push({ fromCol: col, fromNode: node, toCol: col + 1, toNode: node })
      out.push({ fromCol: col, fromNode: node, toCol: col + 1, toNode: node + 1 })
    }
  }
  return out
})()

// ------------------------------------------------ PB splits & ghost pace

/** One recorded ghost sample: [segments past stageStartSeg, lateral offset from road center]. */
export interface SplitRecord {
  /** Best stage time in seconds for this route prefix. */
  time: number
  /** Optional ghost trace recorded on the PB stage run. */
  ghost?: GhostSample[]
}

export type SplitStore = Record<string, SplitRecord>

/** Canonical route-prefix key, e.g. [0] -> "0", [0, 1, 2] -> "0-1-2". */
export function routeKey(routePrefix: readonly number[]): string {
  return routePrefix.join('-')
}

function cleanGhost(raw: unknown): GhostSample[] | undefined {
  if (!Array.isArray(raw) || raw.length < 2) return undefined
  const out: GhostSample[] = []
  for (const item of raw) {
    if (!Array.isArray(item) || item.length < 2) continue
    const seg = Number(item[0])
    const relX = Number(item[1])
    if (!Number.isFinite(seg) || !Number.isFinite(relX)) continue
    if (seg < -50 || seg > 10000 || Math.abs(relX) > 4) continue
    out.push([Math.round(seg * 10) / 10, Math.round(relX * 100) / 100])
    if (out.length >= GHOST_MAX_SAMPLES) break
  }
  return out.length >= 2 ? out : undefined
}

export function parseSplitStore(raw: string | null | undefined): SplitStore {
  if (!raw) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const store: SplitStore = {}
  for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
    if (!/^[0-4](?:-[0-4]){0,4}$/.test(key)) continue
    if (typeof val === 'number' && Number.isFinite(val) && val > 1 && val < 600) {
      store[key] = { time: Math.round(val * 100) / 100 }
      continue
    }
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue
    const rec = val as { time?: unknown, ghost?: unknown }
    if (typeof rec.time !== 'number' || !Number.isFinite(rec.time) || rec.time <= 1 || rec.time >= 600) continue
    const ghost = cleanGhost(rec.ghost)
    store[key] = ghost ? { time: Math.round(rec.time * 100) / 100, ghost } : { time: Math.round(rec.time * 100) / 100 }
  }
  return store
}

export function serializeSplitStore(store: SplitStore): string {
  return JSON.stringify(store)
}

export interface SplitEvaluation {
  key: string
  splitTime: number
  prevBest: number | null
  /** `splitTime - prevBest`: negative means ahead of PB, positive means behind PB, null on first clear. */
  delta: number | null
  isNewPb: boolean
  nextStore: SplitStore
}

/** Evaluates a completed stage split against stored per-route PBs and returns the updated store. */
export function evaluateSplit(
  store: SplitStore,
  routePrefix: readonly number[],
  splitTime: number,
  ghost?: readonly GhostSample[],
): SplitEvaluation {
  const key = routeKey(routePrefix)
  const rounded = Math.round(Math.max(0.01, splitTime) * 100) / 100
  const prev = store[key]
  const prevBest = prev ? prev.time : null
  const delta = prevBest !== null ? Math.round((rounded - prevBest) * 100) / 100 : null
  const isNewPb = prevBest === null || rounded < prevBest - 0.005
  let nextStore = store
  if (isNewPb) {
    const cleaned = cleanGhost(ghost)
    nextStore = {
      ...store,
      [key]: cleaned ? { time: rounded, ghost: cleaned } : { time: rounded },
    }
  }
  return { key, splitTime: rounded, prevBest, delta, isNewPb, nextStore }
}

export interface SplitDeltaBadge {
  /** Arcade banner text, e.g. `-1.4S AHEAD` or `+0.8S BEHIND`. */
  text: string
  /** Compact lap-table text, e.g. `-1.4S`, `+0.8S`, or `PB`. */
  short: string
  ahead: boolean
  color: string
}

export function formatSplitDelta(delta: number | null, isNewPb = false): SplitDeltaBadge {
  if (delta === null) {
    return { text: 'FIRST SPLIT PB!', short: 'PB', ahead: true, color: GOLD }
  }
  const abs = Math.abs(delta)
  if (abs < 0.05) {
    return { text: '0.0S EVEN PACE', short: '0.0S', ahead: true, color: GOLD }
  }
  const tenths = abs.toFixed(1)
  if (delta < 0) {
    return {
      text: `-${tenths}S AHEAD`,
      short: isNewPb ? `-${tenths}S` : `-${tenths}S`,
      ahead: true,
      color: TEAL,
    }
  }
  return {
    text: `+${tenths}S BEHIND`,
    short: `+${tenths}S`,
    ahead: false,
    color: RED,
  }
}

export function lookupStageGhost(store: SplitStore, routePrefix: readonly number[]): SplitRecord | null {
  return store[routeKey(routePrefix)] ?? null
}

export interface GhostPose {
  /** World segment position (`z / SEG_LEN`). */
  segPos: number
  /** Lateral offset from road center in road half-widths. */
  relX: number
}

/** Interpolates the PB Ghost Pace Car position along the current stage at `stageT`. */
export function sampleGhostPose(
  ghost: readonly GhostSample[] | undefined,
  stageT: number,
  stageStartSeg: number,
): GhostPose | null {
  if (!ghost || ghost.length < 2 || stageT < 0) return null
  const idxF = stageT / GHOST_SAMPLE_STEP
  const i0 = Math.floor(idxF)
  if (i0 >= ghost.length - 1) return null
  const t = idxF - i0
  const a = ghost[i0]!
  const b = ghost[i0 + 1]!
  const relSeg = a[0] + (b[0] - a[0]) * t
  const relX = a[1] + (b[1] - a[1]) * t
  return { segPos: stageStartSeg + relSeg, relX }
}

// ------------------------------------------------ radio beat sync & banter routing

export interface StationBeatDef {
  name: string
  bpm: number
  accent: string
  secondary: string
}

/** Beat tempos and horizon-glow accents for all 10 Global Radio stations (dial order 0–9). */
export const STATION_BEATS: readonly StationBeatDef[] = [
  { name: 'STARDUST RUN', bpm: 128, accent: TEAL, secondary: AURORA_VIOLET },
  { name: 'VOID CHOIR', bpm: 96, accent: AURORA_VIOLET, secondary: TEAL },
  { name: 'BULLET BALLET', bpm: 142, accent: RED, secondary: GOLD },
  { name: 'FOR NOVA', bpm: 124, accent: ORANGE, secondary: GOLD },
  { name: 'SOUTHIE NIGHTS', bpm: 102, accent: AURORA_VIOLET, secondary: ORANGE },
  { name: 'SIDE B SUNRISE', bpm: 136, accent: GOLD, secondary: RED },
  { name: 'SOLAR MONOLITH', bpm: 116, accent: GOLD, secondary: ORANGE },
  { name: 'FORCE POD RUN', bpm: 138, accent: TEAL, secondary: RED },
  { name: 'HIVE PROTOCOL', bpm: 122, accent: AURORA_GREEN, secondary: AURORA_VIOLET },
  { name: 'CROWN OF NEON', bpm: 110, accent: GOLD, secondary: CREAM },
]

export function stationBeatDef(stationIndex: number): StationBeatDef {
  const idx = Number.isInteger(stationIndex) && stationIndex >= 0 && stationIndex < STATION_BEATS.length ? stationIndex : 0
  return STATION_BEATS[idx]!
}

/**
 * Crisp quarter-note beat pulse envelope (0..1) for the horizon glow and
 * mini tape equalizer. Returns 0 when muted, inactive or reduced-motion.
 */
export function beatPulse(
  now: number,
  origin: number,
  stationIndex: number,
  active: boolean,
  reduced: boolean,
): number {
  if (!active || reduced) return 0
  const { bpm } = stationBeatDef(stationIndex)
  const beatDur = 60 / bpm
  const elapsed = Math.max(0, now - origin)
  const phase = (elapsed % beatDur) / beatDur
  return Math.pow(1 - phase, 2.5)
}

export type RadioBanterCue = 'radio' | 'radio-space' | 'radio-solar' | 'radio-force' | 'radio-hive' | 'radio-crown'

/** Maps a Global Radio dial index (0–9) to the matching Nova & Rex banter cue. */
export function radioCueForStation(stationIndex: number): RadioBanterCue {
  if (stationIndex < OUTRUN_OFFSET) return 'radio-space'
  if (stationIndex < ARCADE_OFFSET) return 'radio'
  const st = STATION_BEATS[stationIndex]
  switch (st?.name) {
    case 'SOLAR MONOLITH': return 'radio-solar'
    case 'FORCE POD RUN': return 'radio-force'
    case 'HIVE PROTOCOL': return 'radio-hive'
    case 'CROWN OF NEON': return 'radio-crown'
    default: return 'radio'
  }
}
