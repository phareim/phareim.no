// Pure Russian Block Game engine: Guideline SRS, 7-bag (with optional Daily
// seeded PRNG), lock delay with move-reset cap, T-Spin (Full & Mini),
// Back-to-Back, Combo, All-Clear, Neon Zone freeze-and-cascade, and four modes:
// Classic Marathon, 40L Sprint, 2-Min Ultra, and 18L Dig / Cheese Survival.
// No Vue, no DOM — fully deterministic given rng or seed.

export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export type CellType = PieceType | 'G'
export type GameMode = 'classic' | 'sprint' | 'ultra' | 'dig'
export type TSpinKind = 'none' | 'mini' | 'full'
export type GameOutcome = 'none' | 'topout' | 'win' | 'timeup' | 'quit'

export const PIECE_TYPES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']
export const SPRINT_TARGET_LINES = 40
export const ULTRA_DURATION_MS = 120_000
export const DIG_TARGET_LINES = 18
export const DIG_INITIAL_ROWS = 10
export const ZONE_MAX_CHARGE = 100
export const ZONE_DURATION_MS = 6000
export const LOCK_DELAY_MS = 500
export const MAX_LOCK_RESETS = 15

/** UTC calendar date key (`YYYY-MM-DD`) used for the shared Daily 40L Sprint seed. */
export function dailyDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Deterministic 32-bit FNV-1a hash (always non-zero). */
export function hashSeed(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h === 0 ? 0x9e3779b9 : h
}

/** Deterministic Mulberry32 PRNG returning floats in [0, 1). */
export function createSeededRng(seed: number | string): () => number {
  let a = (typeof seed === 'string' ? hashSeed(seed) : seed) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Iconic multi-line cascade names for Neon Zone detonations. */
export function zoneClearLabel(count: number): string {
  if (count <= 0) return ''
  const table: Record<number, string> = {
    1: 'ZONE SINGLE',
    2: 'ZONE DOUBLE',
    3: 'ZONE TRIPLE',
    4: 'ZONE TETRIS',
    5: 'PENTRIS',
    6: 'HEXTRIS',
    7: 'HEPTRIS',
    8: 'OCTRIS',
    9: 'NONATRIS',
    10: 'DECATRIS',
    11: 'UNDECATRIS',
    12: 'DODECATRIS',
  }
  if (table[count]) return table[count]!
  if (count <= 15) return 'ULTIMATRIS'
  if (count <= 17) return 'PERFECTRIS'
  return 'ASTRALTRIS'
}

function rotateMatrixCW(m: number[][]): number[][] {
  const n = m.length
  const out: number[][] = []
  for (let i = 0; i < n; i++) {
    const row: number[] = []
    for (let j = 0; j < n; j++) {
      const src = m[n - 1 - j]
      row.push(src ? (src[i] === 1 ? 1 : 0) : 0)
    }
    out.push(row)
  }
  return out
}

const BASE_SHAPES: Record<PieceType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
}

function buildStates(base: number[][]): number[][][] {
  const states: number[][][] = [base]
  for (let k = 1; k < 4; k++) {
    const prev = states[k - 1] as number[][]
    states.push(rotateMatrixCW(prev))
  }
  return states
}

export const PIECE_SHAPES: Record<PieceType, number[][][]> = {
  I: buildStates(BASE_SHAPES.I),
  O: buildStates(BASE_SHAPES.O),
  T: buildStates(BASE_SHAPES.T),
  S: buildStates(BASE_SHAPES.S),
  Z: buildStates(BASE_SHAPES.Z),
  J: buildStates(BASE_SHAPES.J),
  L: buildStates(BASE_SHAPES.L),
}

// SRS wall kicks, x right+, y down+ (Guideline tables converted from y-up)
export const KICKS: {
  JLSTZ: Record<string, [number, number][]>
  I: Record<string, [number, number][]>
} = {
  JLSTZ: {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  },
  I: {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  },
}

export interface ClearInfo {
  rows: number[]
  count: number
  tSpin: TSpinKind
  b2b: boolean
  b2bCount: number
  combo: number
  allClear: boolean
  zone: boolean
  points: number
  label: string
}

export type EngineEvent =
  | {
    type: 'lock'
    tSpin: TSpinKind
    points: number
    hardDrop: boolean
    dropDist: number
    cells: { x: number, y: number, type: PieceType }[]
  }
  | { type: 'clear', rows: number[], count: number, info: ClearInfo }
  | { type: 'levelup', level: number }
  | { type: 'over', outcome: GameOutcome }
  | { type: 'score', score: number }
  | { type: 'rotate', kickIndex: number, tSpin: TSpinKind }
  | { type: 'zoneReady' }
  | { type: 'zoneStart', durationMs: number }
  | { type: 'zoneLine', added: number, total: number, tSpin: TSpinKind }
  | { type: 'zoneEnd', lines: number, label: string, points: number }

export interface ActivePiece {
  type: PieceType
  rot: number
  x: number
  y: number
}

export interface RunStats {
  piecesPlaced: number
  tSpins: number
  quads: number
  allClears: number
  maxCombo: number
  maxB2b: number
  b2bClears: number
  zoneActivations: number
  maxZoneLines: number
}

export interface TetrisEngineOpts {
  cols?: number
  rows?: number
  mode?: GameMode
  seed?: string | null
  onEvent?: (e: EngineEvent) => void
  rng?: () => number
}

const CLEAR_SCORES = [0, 100, 300, 500, 800] as const
const MINI_TSPIN_SCORES = [100, 200, 400, 400, 400] as const
const FULL_TSPIN_SCORES = [400, 800, 1200, 1600, 1600] as const
const ALL_CLEAR_BONUS = [0, 800, 1200, 1800, 2000] as const
const ZONE_CLEAR_CHARGE = [0, 8, 16, 26, 40] as const

// Smooth arcade-tuned Guideline gravity curve (ms per row), levels 1..20+.
const GRAVITY_TABLE_MS = [
  780, 680, 580, 490, 400,
  320, 250, 195, 150, 115,
  90, 72, 58, 46, 36,
  28, 24, 20, 18, 16,
] as const

function shapeOf(type: PieceType, rot: number): number[][] {
  const states = PIECE_SHAPES[type] as number[][][]
  return (states[((rot % 4) + 4) % 4] as number[][]) || []
}

function clearLabel(count: number, tSpin: TSpinKind): string {
  const names = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS']
  if (tSpin === 'full') return count > 0 ? `T-SPIN ${names[count] ?? ''}`.trim() : 'T-SPIN'
  if (tSpin === 'mini') return count > 0 ? `MINI T-SPIN ${names[count] ?? ''}`.trim() : 'MINI T-SPIN'
  return names[count] ?? ''
}

export class TetrisEngine {
  cols = 10
  rows = 20
  mode: GameMode = 'classic'
  seedKey: string | null = null
  board: (CellType | null)[][] = []
  active: ActivePiece | null = null
  hold: PieceType | null = null
  canHold = true
  score = 0
  lines = 0
  level = 1
  over = false
  outcome: GameOutcome = 'none'
  pendingClear: number[] = []
  combo = -1
  b2b = false
  b2bCount = 0
  elapsedMs = 0
  // Dig / Cheese Survival state
  digTotal = 0
  digCleared = 0
  digQueued = 0
  // Neon Zone state (enabled in Classic Marathon & 2-Min Ultra)
  zoneCharge = 0
  zoneActive = false
  zoneRemainingMs = 0
  zoneLines = 0
  stats: RunStats = {
    piecesPlaced: 0,
    tSpins: 0,
    quads: 0,
    allClears: 0,
    maxCombo: 0,
    maxB2b: 0,
    b2bClears: 0,
    zoneActivations: 0,
    maxZoneLines: 0,
  }

  private queue: PieceType[] = []
  private bag: PieceType[] = []
  private baseRng: () => number
  private rng: () => number
  private onEvent?: (e: EngineEvent) => void
  private fallTimer = 0
  private lockTimer = 0
  private lockResets = 0
  private lowestY = -99
  private lastAction: 'none' | 'move' | 'rotate' | 'drop' = 'none'
  private lastKickIndex = 0
  private pendingOutcome: GameOutcome = 'none'
  private ultraClockMs = 0
  private pendingDigFeed = 0
  private lastGarbageHole = -1
  private zoneSpins = 0

  constructor(opts: TetrisEngineOpts = {}) {
    if (opts.cols !== undefined) this.cols = opts.cols
    if (opts.rows !== undefined) this.rows = opts.rows
    if (opts.mode !== undefined) this.mode = opts.mode
    this.onEvent = opts.onEvent
    this.baseRng = opts.rng || Math.random
    this.rng = this.baseRng
    this.reset(this.mode, { seed: opts.seed ?? null })
  }

  /** First upcoming piece (compat getter for callers reading `engine.next`). */
  get next(): PieceType {
    this.ensureQueue(1)
    return this.queue[0] ?? 'T'
  }

  /** Set the immediate next piece (helpful for deterministic setups/tests). */
  set next(type: PieceType) {
    this.ensureQueue(1)
    this.queue[0] = type
  }

  /** Return the next `count` upcoming pieces from the 7-bag queue. */
  nextQueue(count = 4): PieceType[] {
    this.ensureQueue(Math.max(1, count))
    return this.queue.slice(0, count)
  }

  /** Remaining lines in Sprint mode, or 0 in other modes. */
  get linesLeft(): number {
    return this.mode === 'sprint' ? Math.max(0, SPRINT_TARGET_LINES - this.lines) : 0
  }

  /** Remaining garbage lines to clear in Dig mode, or 0 in other modes. */
  get digLeft(): number {
    return this.mode === 'dig' ? Math.max(0, this.digTotal - this.digCleared) : 0
  }

  /** True once all underground garbage rows have surfaced and the glowing floor is right beneath row 19. */
  get digFloorExposed(): boolean {
    return this.mode === 'dig' && this.digQueued === 0
  }

  /** Remaining time in ms in Ultra mode (pauses during Neon Zone), or 0 in other modes. */
  get remainingMs(): number {
    return this.mode === 'ultra' ? Math.max(0, ULTRA_DURATION_MS - this.ultraClockMs) : 0
  }

  /** Whether Neon Zone is available in the current mode (Marathon & Ultra). */
  get zoneEnabled(): boolean {
    return this.mode === 'classic' || this.mode === 'ultra'
  }

  /** True when Neon Zone is charged and ready to trigger. */
  get zoneReady(): boolean {
    return this.zoneEnabled && !this.zoneActive && this.zoneCharge >= ZONE_MAX_CHARGE
  }

  /** 0..1 meter fill: charge level when inactive, remaining time fraction when active. */
  get zoneProgress(): number {
    if (!this.zoneEnabled) return 0
    if (this.zoneActive) return Math.max(0, Math.min(1, this.zoneRemainingMs / ZONE_DURATION_MS))
    return Math.max(0, Math.min(1, this.zoneCharge / ZONE_MAX_CHARGE))
  }

  /** Pieces per second across the run so far. */
  get pps(): number {
    if (this.elapsedMs < 250) return 0
    return this.stats.piecesPlaced / (this.elapsedMs / 1000)
  }

  /** Current lock delay duration in ms (slightly tighter at extreme master levels). */
  lockDelayMs(): number {
    if (this.level <= 15) return LOCK_DELAY_MS
    return Math.max(300, LOCK_DELAY_MS - (this.level - 15) * 40)
  }

  /** 0..1 progress through lock delay when grounded, 0 when airborne or in Neon Zone. */
  get lockProgress(): number {
    const a = this.active
    if (!a || this.over || this.pendingClear.length > 0 || this.zoneActive) return 0
    if (!this.collides(a.type, a.rot, a.x, a.y + 1)) return 0
    return Math.min(1, Math.max(0, this.lockTimer / this.lockDelayMs()))
  }

  /** How close the stack is to the ceiling: 0 (safe) to 1 (top rows occupied). */
  dangerLevel(): number {
    for (let r = 0; r < this.rows; r++) {
      const row = this.board[r]
      if (row && row.some(c => c !== null)) {
        if (r >= 6) return 0
        return Math.min(1, (6 - r) / 5)
      }
    }
    return 0
  }

  reset(mode: GameMode = this.mode, opts?: { seed?: string | null }): void {
    this.mode = mode
    if (opts && 'seed' in opts) {
      this.seedKey = opts.seed ? opts.seed : null
    } else if (mode !== 'sprint') {
      this.seedKey = null
    }
    this.rng = this.seedKey ? createSeededRng(`tetris-daily:${this.seedKey}`) : this.baseRng

    this.board = []
    for (let r = 0; r < this.rows; r++) {
      this.board.push(this.emptyRow())
    }
    this.score = 0
    this.lines = 0
    this.level = 1
    this.over = false
    this.outcome = 'none'
    this.pendingOutcome = 'none'
    this.hold = null
    this.canHold = true
    this.pendingClear = []
    this.combo = -1
    this.b2b = false
    this.b2bCount = 0
    this.elapsedMs = 0
    this.ultraClockMs = 0
    this.digTotal = 0
    this.digCleared = 0
    this.digQueued = 0
    this.pendingDigFeed = 0
    this.lastGarbageHole = -1
    this.zoneCharge = 0
    this.zoneActive = false
    this.zoneRemainingMs = 0
    this.zoneLines = 0
    this.zoneSpins = 0
    this.stats = {
      piecesPlaced: 0,
      tSpins: 0,
      quads: 0,
      allClears: 0,
      maxCombo: 0,
      maxB2b: 0,
      b2bClears: 0,
      zoneActivations: 0,
      maxZoneLines: 0,
    }
    this.queue = []
    this.bag = []
    this.fallTimer = 0
    this.lockTimer = 0
    this.lockResets = 0
    this.lowestY = -99
    this.lastAction = 'none'
    this.lastKickIndex = 0

    if (this.mode === 'dig') {
      this.initDigBoard()
    }
    this.ensureQueue(7)
    this.spawnActive()
  }

  /** Activate Neon Zone when charged in Marathon or Ultra (freezes gravity for 6s). */
  activateZone(): boolean {
    if (!this.zoneEnabled || this.over || this.zoneActive) return false
    if (this.zoneCharge < ZONE_MAX_CHARGE) return false
    if (this.pendingClear.length > 0 || !this.active) return false
    this.zoneActive = true
    this.zoneCharge = 0
    this.zoneRemainingMs = ZONE_DURATION_MS
    this.zoneLines = 0
    this.zoneSpins = 0
    this.fallTimer = 0
    this.lockTimer = 0
    this.stats.zoneActivations += 1
    this.emit({ type: 'zoneStart', durationMs: ZONE_DURATION_MS })
    return true
  }

  /** Conclude Neon Zone and detonate all stacked Zone rows in a single cascade. */
  endZone(): void {
    if (!this.zoneActive) return
    this.zoneActive = false
    this.zoneRemainingMs = 0
    this.fallTimer = 0
    this.lockTimer = 0
    const count = this.zoneLines
    const spins = this.zoneSpins
    this.zoneLines = 0
    this.zoneSpins = 0

    if (count <= 0) {
      this.emit({ type: 'zoneEnd', lines: 0, label: '', points: 0 })
      return
    }

    const clearedRows: number[] = []
    for (let r = this.rows - count; r < this.rows; r++) clearedRows.push(r)
    this.pendingClear = clearedRows

    const difficult = count >= 4 || spins > 0
    const wasB2b = this.b2b
    let b2bTriggered = false
    if (difficult) {
      if (wasB2b) {
        b2bTriggered = true
        this.b2bCount += 1
        this.stats.b2bClears += 1
        if (this.b2bCount > this.stats.maxB2b) this.stats.maxB2b = this.b2bCount
      } else {
        this.b2b = true
        this.b2bCount = 0
      }
    } else {
      this.b2b = false
      this.b2bCount = 0
    }

    if (count >= 4) this.stats.quads += 1
    if (count > this.stats.maxZoneLines) this.stats.maxZoneLines = count

    this.combo += 1
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo

    // Check All-Clear: every row above the Zone slab is empty.
    let allClear = true
    for (let r = 0; r < this.rows - count && allClear; r++) {
      const row = this.board[r]
      if (row && row.some(v => v !== null)) allClear = false
    }
    let allClearPoints = 0
    if (allClear) {
      this.stats.allClears += 1
      allClearPoints = count >= 8 ? 4000 : (ALL_CLEAR_BONUS[Math.min(4, count)] ?? 2000)
    }

    const baseRaw = count <= 4
      ? Math.round((CLEAR_SCORES[count] ?? 0) * 1.5)
      : count * 350 + (count - 4) * 200
    const baseWithB2b = b2bTriggered ? Math.round(baseRaw * 1.5) : baseRaw
    const spinBonus = spins * 400
    const comboBonus = this.combo >= 1 ? 50 * this.combo : 0
    const gained = (baseWithB2b + spinBonus + comboBonus + allClearPoints) * this.level

    this.score += gained
    this.lines += count

    const label = zoneClearLabel(count)
    const info: ClearInfo = {
      rows: clearedRows.slice(),
      count,
      tSpin: 'none',
      b2b: b2bTriggered,
      b2bCount: this.b2bCount,
      combo: this.combo,
      allClear,
      zone: true,
      points: gained,
      label,
    }

    // Preserve any airborne active piece so the 7-bag sequence stays intact after collapse.
    if (this.active) {
      this.queue.unshift(this.active.type)
      this.active = null
    }

    this.emit({ type: 'zoneEnd', lines: count, label, points: gained })
    this.emit({ type: 'clear', rows: clearedRows.slice(), count, info })
    this.emit({ type: 'score', score: this.score })

    if (this.mode === 'classic' || this.mode === 'ultra') {
      const nextLevel = Math.floor(this.lines / 10) + 1
      if (nextLevel > this.level) {
        this.level = nextLevel
        this.emit({ type: 'levelup', level: this.level })
      }
    }
  }

  move(dx: -1 | 1): boolean {
    const a = this.active
    if (!a || this.over || this.pendingClear.length > 0) return false
    if (this.collides(a.type, a.rot, a.x + dx, a.y)) return false
    a.x += dx
    this.lastAction = 'move'
    this.bumpLockDelay()
    return true
  }

  rotate(dir: 1 | -1): boolean {
    const a = this.active
    if (!a || this.over || this.pendingClear.length > 0) return false
    if (a.type === 'O') return false
    const from = ((a.rot % 4) + 4) % 4
    const to = (((a.rot + dir) % 4) + 4) % 4
    const table = a.type === 'I' ? KICKS.I : KICKS.JLSTZ
    const kicks = table[`${from}>${to}`] || [[0, 0]]
    for (let i = 0; i < kicks.length; i++) {
      const kick = kicks[i]!
      const dx = kick[0]
      const dy = kick[1]
      if (!this.collides(a.type, to, a.x + dx, a.y + dy)) {
        a.rot = to
        a.x += dx
        a.y += dy
        this.lastAction = 'rotate'
        this.lastKickIndex = i
        if (a.y > this.lowestY) {
          this.lowestY = a.y
          this.lockResets = 0
        }
        this.bumpLockDelay()
        const tSpin = this.detectTSpin(a)
        this.emit({ type: 'rotate', kickIndex: i, tSpin })
        return true
      }
    }
    return false
  }

  softDrop(): boolean {
    const a = this.active
    if (!a || this.over || this.pendingClear.length > 0) return false
    if (this.collides(a.type, a.rot, a.x, a.y + 1)) return false
    a.y += 1
    this.onDescend(a.y)
    this.lastAction = 'drop'
    this.score += 1
    this.fallTimer = 0
    this.emit({ type: 'score', score: this.score })
    return true
  }

  hardDrop(): number {
    const a = this.active
    if (!a || this.over || this.pendingClear.length > 0) return 0
    const target = this.ghostY()
    const dist = target - a.y
    a.y = target
    if (dist > 0) {
      this.onDescend(a.y)
      this.lastAction = 'drop'
      this.score += dist * 2
      this.emit({ type: 'score', score: this.score })
    }
    this.lockPiece(true, dist)
    return dist
  }

  holdPiece(): boolean {
    const a = this.active
    if (!a || this.over || !this.canHold || this.pendingClear.length > 0) return false
    if (this.hold === null) {
      this.hold = a.type
      this.spawnActive()
    } else {
      const swapped = this.hold
      this.hold = a.type
      this.spawnPieceOfType(swapped)
    }
    this.canHold = false
    return true
  }

  tick(dtMs: number): void {
    if (this.over || dtMs <= 0) return
    if (this.pendingOutcome === 'none') {
      this.elapsedMs += dtMs
      if (this.zoneActive) {
        this.zoneRemainingMs = Math.max(0, this.zoneRemainingMs - dtMs)
        if (this.zoneRemainingMs <= 0) {
          this.endZone()
        }
        // Gravity, lock timer, and Ultra run countdown are frozen inside Neon Zone.
        return
      }
      if (this.mode === 'ultra') {
        this.ultraClockMs += dtMs
        if (this.ultraClockMs >= ULTRA_DURATION_MS) {
          this.ultraClockMs = ULTRA_DURATION_MS
          if (this.pendingClear.length > 0) {
            this.pendingOutcome = 'timeup'
          } else {
            this.finishWith('timeup')
          }
          return
        }
      }
    }
    if (!this.active || this.pendingClear.length > 0) return
    const a = this.active
    if (this.collides(a.type, a.rot, a.x, a.y + 1)) {
      this.lockTimer += dtMs
      if (this.lockTimer >= this.lockDelayMs()) this.lockPiece(false, 0)
      return
    }
    this.lockTimer = 0
    this.fallTimer += dtMs
    const step = this.gravityMs()
    while (this.fallTimer >= step) {
      this.fallTimer -= step
      if (!this.collides(a.type, a.rot, a.x, a.y + 1)) {
        a.y += 1
        this.onDescend(a.y)
        this.lastAction = 'drop'
        if (this.collides(a.type, a.rot, a.x, a.y + 1)) {
          this.fallTimer = 0
          break
        }
      } else {
        break
      }
    }
  }

  ghostY(): number {
    const a = this.active
    if (!a) return 0
    let y = a.y
    while (!this.collides(a.type, a.rot, a.x, y + 1)) y += 1
    return y
  }

  gravityMs(): number {
    const idx = Math.max(0, Math.min(GRAVITY_TABLE_MS.length - 1, this.level - 1))
    return GRAVITY_TABLE_MS[idx]!
  }

  cells(): { x: number, y: number, type: PieceType }[] {
    const a = this.active
    if (!a) return []
    const out: { x: number, y: number, type: PieceType }[] = []
    const shape = shapeOf(a.type, a.rot)
    for (let dy = 0; dy < shape.length; dy++) {
      const row = shape[dy] as number[]
      if (!row) continue
      for (let dx = 0; dx < row.length; dx++) {
        if (row[dx] === 1) out.push({ x: a.x + dx, y: a.y + dy, type: a.type })
      }
    }
    return out
  }

  finishClear(): void {
    if (this.pendingClear.length === 0) return
    const doomed = new Set(this.pendingClear)
    const kept: (CellType | null)[][] = []
    for (let r = 0; r < this.rows; r++) {
      if (!doomed.has(r)) {
        const row = this.board[r] as (CellType | null)[]
        kept.push(row ? row.slice() : this.emptyRow())
      }
    }
    while (kept.length < this.rows) kept.unshift(this.emptyRow())

    // Dig mode: feed underground staggered garbage rows from the bottom as you clear.
    if (this.mode === 'dig' && this.pendingDigFeed > 0 && this.pendingOutcome === 'none') {
      const feed = Math.min(this.pendingDigFeed, this.digQueued, this.pendingClear.length)
      for (let i = 0; i < feed; i++) {
        kept.shift()
        kept.push(this.makeGarbageRow())
        this.digQueued -= 1
      }
    }
    this.pendingDigFeed = 0

    this.board = kept
    this.pendingClear = []
    if (this.pendingOutcome !== 'none') {
      const out = this.pendingOutcome
      this.pendingOutcome = 'none'
      this.active = null
      this.finishWith(out)
      return
    }
    if (!this.over && !this.active) {
      this.canHold = true
      this.spawnActive()
    }
  }

  /** Cancel an active run cleanly into game over with outcome `'quit'`. */
  quit(): void {
    if (this.over) return
    this.zoneActive = false
    this.zoneRemainingMs = 0
    this.zoneLines = 0
    this.zoneSpins = 0
    this.pendingClear = []
    this.pendingOutcome = 'none'
    this.pendingDigFeed = 0
    this.active = null
    this.finishWith('quit')
  }

  /** Detect Guideline 3-corner + front-corner T-Spin for piece `a`. */
  detectTSpin(a: ActivePiece | null = this.active): TSpinKind {
    if (!a || a.type !== 'T' || this.lastAction !== 'rotate') return 'none'
    const solid = (bx: number, by: number): boolean => {
      if (bx < 0 || bx >= this.cols || by >= this.rows) return true
      if (by < 0) return false
      return (this.board[by]?.[bx] ?? null) !== null
    }
    // 4 corners of the 3x3 T bounding box: TL, TR, BR, BL
    const tl = solid(a.x, a.y)
    const tr = solid(a.x + 2, a.y)
    const br = solid(a.x + 2, a.y + 2)
    const bl = solid(a.x, a.y + 2)
    const count = (tl ? 1 : 0) + (tr ? 1 : 0) + (br ? 1 : 0) + (bl ? 1 : 0)
    if (count < 3) return 'none'
    const rot = ((a.rot % 4) + 4) % 4
    const frontTwo =
      rot === 0 ? (tl && tr)
        : rot === 1 ? (tr && br)
          : rot === 2 ? (br && bl)
            : (bl && tl)
    if (frontTwo || this.lastKickIndex === 4) return 'full'
    return 'mini'
  }

  private emptyRow(): (CellType | null)[] {
    const row: (CellType | null)[] = []
    for (let c = 0; c < this.cols; c++) row.push(null)
    return row
  }

  private makeGarbageRow(): (CellType | null)[] {
    let hole = Math.floor(this.rng() * this.cols)
    if (this.cols > 1 && hole === this.lastGarbageHole) {
      hole = (hole + 1 + Math.floor(this.rng() * (this.cols - 1))) % this.cols
    }
    this.lastGarbageHole = hole
    const row: (CellType | null)[] = []
    for (let c = 0; c < this.cols; c++) {
      row.push(c === hole ? null : 'G')
    }
    return row
  }

  private initDigBoard(): void {
    this.digTotal = DIG_TARGET_LINES
    this.digCleared = 0
    const initial = Math.min(DIG_INITIAL_ROWS, Math.max(1, this.rows - 4))
    this.digQueued = Math.max(0, this.digTotal - initial)
    for (let r = this.rows - initial; r < this.rows; r++) {
      this.board[r] = this.makeGarbageRow()
    }
  }

  private addZoneCharge(amount: number): void {
    if (!this.zoneEnabled || this.zoneActive || amount <= 0) return
    const wasReady = this.zoneCharge >= ZONE_MAX_CHARGE
    this.zoneCharge = Math.min(ZONE_MAX_CHARGE, this.zoneCharge + amount)
    if (!wasReady && this.zoneCharge >= ZONE_MAX_CHARGE) {
      this.emit({ type: 'zoneReady' })
    }
  }

  private ensureQueue(minLen: number): void {
    while (this.queue.length < minLen) {
      this.queue.push(this.drawFromBag())
    }
  }

  private drawFromBag(): PieceType {
    if (this.bag.length === 0) {
      const fresh: PieceType[] = PIECE_TYPES.slice()
      for (let i = fresh.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1))
        const tmp = fresh[i] as PieceType
        fresh[i] = fresh[j] as PieceType
        fresh[j] = tmp
      }
      this.bag = fresh
    }
    return (this.bag.pop() as PieceType) || 'T'
  }

  private spawnX(type: PieceType): number {
    const w = type === 'I' ? 4 : type === 'O' ? 2 : 3
    return Math.max(0, Math.floor((this.cols - w) / 2))
  }

  private spawnActive(): void {
    this.ensureQueue(7)
    const type = this.queue.shift() ?? this.drawFromBag()
    this.ensureQueue(7)
    this.spawnPieceOfType(type)
  }

  private spawnPieceOfType(type: PieceType): void {
    const x = this.spawnX(type)
    let y = 0
    if (this.collides(type, 0, x, y)) {
      if (!this.collides(type, 0, x, -1)) {
        y = -1
      } else {
        // Topping out during Neon Zone detonates buffered Zone lines instead of killing you!
        if (this.zoneActive) {
          if (this.zoneLines > 0) {
            this.queue.unshift(type)
            this.active = null
            this.endZone()
            return
          }
          this.endZone()
        }
        this.active = null
        this.finishWith('topout')
        return
      }
    }
    this.active = { type, rot: 0, x, y }
    this.resetPieceClock(y)
  }

  private resetPieceClock(startY = 0): void {
    this.fallTimer = 0
    this.lockTimer = 0
    this.lockResets = 0
    this.lowestY = startY
    this.lastAction = 'none'
    this.lastKickIndex = 0
  }

  private onDescend(y: number): void {
    if (y > this.lowestY) {
      this.lowestY = y
      this.lockResets = 0
    }
  }

  private bumpLockDelay(): void {
    const a = this.active
    if (!a || this.zoneActive) return
    if (this.lockResets >= MAX_LOCK_RESETS) return
    if (this.lockTimer > 0 || this.collides(a.type, a.rot, a.x, a.y + 1)) {
      this.lockTimer = 0
      this.lockResets += 1
    }
  }

  private collides(type: PieceType, rot: number, x: number, y: number): boolean {
    const shape = shapeOf(type, rot)
    for (let dy = 0; dy < shape.length; dy++) {
      const row = shape[dy] as number[]
      if (!row) continue
      for (let dx = 0; dx < row.length; dx++) {
        if (row[dx] !== 1) continue
        const bx = x + dx
        const by = y + dy
        if (bx < 0 || bx >= this.cols || by >= this.rows) return true
        if (by < 0) continue
        const brow = this.board[by] as (CellType | null)[]
        if (brow && brow[bx] !== null) return true
      }
    }
    return false
  }

  private lockPiece(hardDrop: boolean, dropDist: number): void {
    const a = this.active
    if (!a || this.over) return
    const tSpin = this.detectTSpin(a)
    const lockedCells = this.cells()
    let allAboveTop = true
    for (const cell of lockedCells) {
      if (cell.y >= 0) allAboveTop = false
      if (cell.y < 0 || cell.x < 0 || cell.x >= this.cols || cell.y >= this.rows) continue
      const brow = this.board[cell.y] as (CellType | null)[]
      if (brow) brow[cell.x] = a.type
    }
    this.stats.piecesPlaced += 1

    // Inside Neon Zone, completed rows above the existing Zone slab are banked at the bottom!
    if (this.zoneActive) {
      const playableRows = this.rows - this.zoneLines
      const full: number[] = []
      for (let r = 0; r < playableRows; r++) {
        const row = this.board[r] as (CellType | null)[]
        if (row && row.every(v => v !== null)) full.push(r)
      }

      let lockBonus = 0
      if (full.length === 0 && tSpin !== 'none') {
        const base = tSpin === 'full' ? FULL_TSPIN_SCORES[0] : MINI_TSPIN_SCORES[0]
        lockBonus = base * this.level
        this.score += lockBonus
        this.stats.tSpins += 1
      }

      this.emit({ type: 'lock', tSpin, points: lockBonus, hardDrop, dropDist, cells: lockedCells })
      if (lockBonus > 0) this.emit({ type: 'score', score: this.score })

      if (full.length > 0) {
        const doomed = new Set(full)
        const remaining: (CellType | null)[][] = []
        const banked: (CellType | null)[][] = []
        for (let r = 0; r < playableRows; r++) {
          const row = (this.board[r] as (CellType | null)[]).slice()
          if (doomed.has(r)) banked.push(row)
          else remaining.push(row)
        }
        const existingZone = this.board.slice(playableRows)
        this.board = [...remaining, ...banked, ...existingZone]
        this.zoneLines += banked.length
        if (tSpin !== 'none') {
          this.stats.tSpins += 1
          this.zoneSpins += 1
        }
        this.emit({ type: 'zoneLine', added: banked.length, total: this.zoneLines, tSpin })
        if (this.zoneLines >= this.rows) {
          this.active = null
          this.endZone()
          return
        }
      }

      if (allAboveTop) {
        this.active = null
        if (this.zoneLines > 0) {
          this.endZone()
        } else {
          this.endZone()
          this.finishWith('topout')
        }
        return
      }

      this.canHold = true
      this.spawnActive()
      return
    }

    const full: number[] = []
    for (let r = 0; r < this.rows; r++) {
      const row = this.board[r] as (CellType | null)[]
      if (row && row.every(v => v !== null)) full.push(r)
    }

    // Zero-line T-Spin bonus (never breaks B2B, breaks combo)
    let lockBonus = 0
    if (full.length === 0) {
      this.combo = -1
      if (tSpin !== 'none') {
        const base = tSpin === 'full' ? FULL_TSPIN_SCORES[0] : MINI_TSPIN_SCORES[0]
        lockBonus = base * this.level
        this.score += lockBonus
        this.stats.tSpins += 1
        this.addZoneCharge(tSpin === 'full' ? 20 : 14)
      }
    }

    this.emit({ type: 'lock', tSpin, points: lockBonus, hardDrop, dropDist, cells: lockedCells })
    if (lockBonus > 0) this.emit({ type: 'score', score: this.score })

    if (full.length > 0) {
      this.pendingClear = full
      const count = full.length
      const difficult = count === 4 || tSpin !== 'none'
      const wasB2b = this.b2b
      let b2bTriggered = false
      if (difficult) {
        if (wasB2b) {
          b2bTriggered = true
          this.b2bCount += 1
          this.stats.b2bClears += 1
          if (this.b2bCount > this.stats.maxB2b) this.stats.maxB2b = this.b2bCount
        } else {
          this.b2b = true
          this.b2bCount = 0
        }
      } else {
        this.b2b = false
        this.b2bCount = 0
      }

      if (tSpin !== 'none') this.stats.tSpins += 1
      if (count === 4) this.stats.quads += 1

      this.combo += 1
      if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo

      const baseRaw =
        tSpin === 'full' ? (FULL_TSPIN_SCORES[count] ?? 0)
          : tSpin === 'mini' ? (MINI_TSPIN_SCORES[count] ?? 0)
            : (CLEAR_SCORES[count] ?? 0)
      const baseWithB2b = b2bTriggered ? Math.round(baseRaw * 1.5) : baseRaw
      const comboBonus = this.combo >= 1 ? 50 * this.combo : 0

      // All-Clear: every cell outside the cleared rows is empty.
      const doomed = new Set(full)
      let allClear = true
      for (let r = 0; r < this.rows && allClear; r++) {
        if (doomed.has(r)) continue
        const row = this.board[r]
        if (row && row.some(v => v !== null)) allClear = false
      }
      let allClearPoints = 0
      if (allClear) {
        this.stats.allClears += 1
        allClearPoints = count === 4 && b2bTriggered ? 3200 : (ALL_CLEAR_BONUS[count] ?? 2000)
      }

      // Charge Neon Zone from stylish clears, combos, B2B and All-Clears.
      let charge = tSpin === 'full' ? 40 : tSpin === 'mini' ? 28 : (ZONE_CLEAR_CHARGE[count] ?? 40)
      if (b2bTriggered) charge += 15
      if (this.combo >= 1) charge += 6 * this.combo
      if (allClear) charge += 50
      this.addZoneCharge(charge)

      const gained = (baseWithB2b + comboBonus + allClearPoints) * this.level
      this.score += gained
      this.lines += count

      // Dig mode tracks garbage rows cleared (rows containing at least one 'G' cell).
      if (this.mode === 'dig') {
        let clearedGarbage = 0
        for (const r of full) {
          const row = this.board[r]
          if (row && row.some(c => c === 'G')) clearedGarbage += 1
        }
        this.digCleared = Math.min(this.digTotal, this.digCleared + clearedGarbage)
        this.pendingDigFeed = this.digCleared >= this.digTotal ? 0 : Math.min(this.digQueued, clearedGarbage)
      }

      const info: ClearInfo = {
        rows: full.slice(),
        count,
        tSpin,
        b2b: b2bTriggered,
        b2bCount: this.b2bCount,
        combo: this.combo,
        allClear,
        zone: false,
        points: gained,
        label: clearLabel(count, tSpin),
      }
      this.emit({ type: 'clear', rows: full.slice(), count, info })
      this.emit({ type: 'score', score: this.score })

      if (this.mode === 'sprint' && this.lines >= SPRINT_TARGET_LINES) {
        this.pendingOutcome = 'win'
        this.active = null
        return
      }

      if (this.mode === 'dig' && this.digCleared >= this.digTotal) {
        this.pendingOutcome = 'win'
        this.active = null
        return
      }

      if (this.mode !== 'sprint' && this.mode !== 'dig') {
        const nextLevel = Math.floor(this.lines / 10) + 1
        if (nextLevel > this.level) {
          this.level = nextLevel
          this.emit({ type: 'levelup', level: this.level })
        }
      }

      // Defer spawning the next piece until finishClear() collapses cleared rows.
      this.active = null
      return
    }

    if (allAboveTop) {
      this.active = null
      this.finishWith('topout')
      return
    }
    this.canHold = true
    this.spawnActive()
  }

  private finishWith(outcome: GameOutcome): void {
    if (this.over) return
    this.over = true
    this.outcome = outcome
    this.emit({ type: 'over', outcome })
  }

  private emit(e: EngineEvent): void {
    if (this.onEvent) this.onEvent(e)
  }
}
