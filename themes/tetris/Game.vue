<template>
  <div
    ref="surfaceRef"
    class="tetris-game"
    role="group"
    aria-label="Russian Block Game board"
    :style="{ width: boardW + 'px', height: boardH + 'px' }"
    @click="onTap"
  >
    <canvas ref="canvasRef" class="tetris-board" />
    <!-- Floating arcade callouts: T-Spins, Back-to-Back, Combos, All-Clears, Neon Zone, Stage shifts -->
    <div v-if="callout && phase === 'playing'" :key="callout.id" class="tetris-callout" :class="`tone-${callout.tone}`" aria-live="polite">
      <strong class="callout-title">{{ callout.title }}</strong>
      <span v-if="callout.sub" class="callout-sub">{{ callout.sub }}</span>
    </div>
    <div v-if="phase === 'idle'" class="tetris-overlay tetris-overlay-idle">
      <div class="tetris-box">
        <span class="overlay-hint">CRYSTAL GARDEN</span>
        <span class="tetris-gameover">LET IT GROW</span>
        <div class="mode-picker" role="radiogroup" aria-label="Game mode" @click.stop>
          <button
            v-for="m in MODES"
            :key="m.id"
            type="button"
            class="mode-btn"
            :class="{ active: mode === m.id }"
            role="radio"
            :aria-checked="mode === m.id"
            @click.stop="selectMode(m.id, $event)"
          >{{ m.short }}</button>
        </div>
        <button
          v-if="mode === 'sprint'"
          type="button"
          class="daily-toggle"
          :class="{ active: dailySprint }"
          role="switch"
          :aria-checked="dailySprint"
          @click.stop="toggleDailySprint($event)"
        >DAILY {{ dailyShort }} {{ dailySprint ? 'ON' : 'OFF' }}</button>
        <span class="mode-desc">{{ activeModeDesc }}</span>
        <button class="play-button" @click.stop="start">▶ {{ hint('PRESS ENTER', 'TAP TO PLAY') }} ◀</button>
        <span class="overlay-hint">{{ activeModeMeta.hint }}</span>
      </div>
    </div>
    <div v-else-if="phase === 'over'" class="tetris-overlay tetris-overlay-over">
      <div class="tetris-box over-box">
        <span class="tetris-gameover" :class="{ 'is-win': outcome === 'win', 'is-time': outcome === 'timeup' }">{{ overTitle }}</span>
        <div class="over-score"><span>{{ overPrimaryLabel }}</span><strong>{{ overPrimaryValue }}</strong></div>
        <span v-if="overNewBest" class="tetris-newbest">{{ overNewBestLabel }}</span>
        <span v-else-if="overBestLine" class="over-best">{{ overBestLine }}</span>
        <div class="mastery-grid" aria-label="Run mastery telemetry">
          <div class="m-cell"><span>PPS</span><b>{{ mastery.pps }}</b></div>
          <div class="m-cell"><span>TSPIN</span><b>{{ mastery.tSpins }}</b></div>
          <div class="m-cell"><span>COMBO</span><b>{{ mastery.maxCombo }}×</b></div>
          <div class="m-cell"><span>B2B</span><b>{{ mastery.b2b }}</b></div>
          <div class="m-cell"><span>PC</span><b>{{ mastery.allClears }}</b></div>
          <div class="m-cell"><span>BLOOM</span><b>{{ mastery.blooms }}</b></div>
        </div>
        <span v-if="rank && overMode === 'classic'" class="tetris-rank">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</span>
        <span v-else-if="masteryHighlight" class="over-highlight">{{ masteryHighlight }}</span>
        <div class="mode-picker" role="radiogroup" aria-label="Game mode" @click.stop>
          <button
            v-for="m in MODES"
            :key="m.id"
            type="button"
            class="mode-btn"
            :class="{ active: mode === m.id }"
            role="radio"
            :aria-checked="mode === m.id"
            @click.stop="selectMode(m.id, $event)"
          >{{ m.short }}</button>
        </div>
        <button
          v-if="mode === 'sprint'"
          type="button"
          class="daily-toggle"
          :class="{ active: dailySprint }"
          role="switch"
          :aria-checked="dailySprint"
          @click.stop="toggleDailySprint($event)"
        >DAILY {{ dailyShort }} {{ dailySprint ? 'ON' : 'OFF' }}</button>
        <button class="play-button" @click.stop="start">▶ {{ hint('ENTER TO RETRY', 'TAP TO RETRY') }} ◀</button>
      </div>
    </div>
    <div v-else-if="phase === 'paused'" class="tetris-overlay tetris-overlay-paused">
      <div class="tetris-box">
        <span class="tetris-gameover">PAUSED</span>
        <span class="overlay-hint">{{ activeModeMeta.label }} · STAGE {{ currentStage.code }}</span>
        <button class="play-button" @click.stop="togglePause">▶ {{ hint('P TO RESUME', 'RESUME') }} ◀</button>
      </div>
    </div>
    <!-- EscHold owns Escape: tap pauses/resumes, a 3 s hold quits into game over. -->
    <EscHold :is-active="escActive" :paused="false" :show-paused="false" @tap="escTap" @hold="quitToGameOver" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import EscHold from '../base/EscHold.vue'
import { useSound } from '~/composables/useSound'
import { tetrisAudio } from './audio'
import { TetrisGesture } from './gestures'
import {
  DIG_TARGET_LINES,
  PIECE_SHAPES,
  SPRINT_TARGET_LINES,
  TetrisEngine,
  ULTRA_DURATION_MS,
  dailyDateKey,
  zoneClearLabel,
  type CellType,
  type ClearInfo,
  type EngineEvent,
  type GameMode,
  type GameOutcome,
  type PieceType,
} from './engine'
import { createPixelStage, type PixelStage } from '../base/pixel/stage'
import {
  FRAME,
  PRISM_COLORS,
  addDropTrail,
  addShockwave,
  bloom,
  drawDropTrails,
  drawShockwaves,
  drawSparks,
  dropSparks,
  ghostTile,
  paintWell,
  prismSparks,
  rowSparks,
  stepDropTrails,
  stepShockwaves,
  stepSparks,
  tile,
  tones,
  type DropTrail,
  type Shockwave,
  type Spark,
} from './pixel'
import { stageAt, stageIndexFor } from './stages'

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
const { hint } = useInputMode()
const sound = useSound()

const MODES: readonly { id: GameMode; short: string; label: string; desc: string; hint: string }[] = [
  { id: 'classic', short: 'MARATHON', label: 'MARATHON', desc: 'ENDLESS · ZONE · HOF', hint: 'COMPLETE A ROW · FILL NEON ZONE' },
  { id: 'sprint', short: '40L', label: '40L SPRINT', desc: 'CLEAR 40 LINES FAST', hint: 'PURE SPEED · OPTIONAL DAILY SEED' },
  { id: 'ultra', short: '2M', label: '2-MIN ULTRA', desc: '2 MIN · ZONE · MAX PTS', hint: 'CHAIN T-SPINS · ZONE CASCADE' },
  { id: 'dig', short: '18L DIG', label: '18L DIG', desc: 'DIG TO GLOWING FLOOR', hint: '18 CHEESE ROWS · FEWEST PIECES' },
]

export interface TetrisState {
  phase: 'idle' | 'playing' | 'paused' | 'over'
  mode: GameMode
  outcome: GameOutcome
  score: number
  lines: number
  linesLeft: number
  digLeft: number
  digCleared: number
  digFloorExposed: boolean
  piecesPlaced: number
  level: number
  stage: number
  stageName: string
  best: number
  sprintBestMs: number
  dailySprint: boolean
  dailyDate: string
  dailySprintBestMs: number
  ultraBest: number
  digBestMs: number
  digBestPieces: number
  elapsedMs: number
  remainingMs: number
  pps: number
  next: PieceType | null
  nextQueue: PieceType[]
  hold: PieceType | null
  canHold: boolean
  combo: number
  b2bCount: number
  danger: number
  zoneEnabled: boolean
  zoneCharge: number
  zoneReady: boolean
  zoneActive: boolean
  zoneRemainingMs: number
  zoneLines: number
  zoneProgress: number
  newBest: boolean
  levelUpUntil: number
}

interface Callout {
  id: number
  title: string
  sub: string
  tone: 'cyan' | 'pink' | 'gold'
  until: number
}

interface MasteryTelemetry {
  pps: string
  tSpins: number
  maxCombo: number
  b2b: number
  allClears: number
  blooms: number
  pieces: number
  maxZoneLines: number
}

const props = withDefaults(defineProps<{ cellSize?: number }>(), { cellSize: 26 })

const emit = defineEmits<{
  state: [value: TetrisState]
  started: []
  over: []
  exit: []
  beat: [clear: boolean, big?: boolean]
  fireworks: [bursts: number]
  view: [position: { x: number, y: number }]
}>()

const COLS = 10
const ROWS = 20
const DAS_MS = 135
const ARR_MS = 32
const SOFT_MS = 32
const CLEAR_FLASH_MS = 280
const IDLE_STEP_MS = 900
const BEST_KEY = 'tetrisHighScore'
const SPRINT_BEST_KEY = 'tetrisSprintBestMs'
const SPRINT_DAILY_KEY = 'tetrisSprintDailyBest'
const ULTRA_BEST_KEY = 'tetrisUltraBest'
const DIG_BEST_MS_KEY = 'tetrisDigBestMs'
const DIG_BEST_PIECES_KEY = 'tetrisDigBestPieces'

const surfaceRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const phase = ref<TetrisState['phase']>('idle')
const mode = ref<GameMode>('classic')
const outcome = ref<GameOutcome>('none')
const score = ref(0)
const lines = ref(0)
const linesLeft = ref(0)
const digLeft = ref(DIG_TARGET_LINES)
const digCleared = ref(0)
const digFloorExposed = ref(false)
const piecesPlaced = ref(0)
const level = ref(1)
const stageIdx = ref(0)
const best = ref(0)
const sprintBestMs = ref(0)
const dailySprint = ref(false)
const dailyDate = ref('')
const dailySprintBestMs = ref(0)
const ultraBest = ref(0)
const digBestMs = ref(0)
const digBestPieces = ref(0)
const elapsedMs = ref(0)
const remainingMs = ref(ULTRA_DURATION_MS)
const pps = ref(0)
const combo = ref(-1)
const b2bCount = ref(0)
const danger = ref(0)
const zoneEnabled = ref(true)
const zoneCharge = ref(0)
const zoneReady = ref(false)
const zoneActive = ref(false)
const zoneRemainingMs = ref(0)
const zoneLines = ref(0)
const zoneProgress = ref(0)
const newBest = ref(false)
const overMode = ref<GameMode>('classic')
const overDailySprint = ref(false)
const overDailyDate = ref('')
const overNewBest = ref(false)
const levelUpUntil = ref(0)
const nextPiece = ref<PieceType | null>(null)
const nextQueueRef = ref<PieceType[]>([])
const holdPieceRef = ref<PieceType | null>(null)
const canHoldRef = ref(true)
const callout = ref<Callout | null>(null)
const mastery = ref<MasteryTelemetry>({
  pps: '0.00',
  tSpins: 0,
  maxCombo: 0,
  b2b: 0,
  allClears: 0,
  blooms: 0,
  pieces: 0,
  maxZoneLines: 0,
})

const activeModeMeta = computed(() => MODES.find(m => m.id === mode.value) ?? MODES[0]!)
const currentStage = computed(() => stageAt(stageIdx.value))
const dailyShort = computed(() => dailyDate.value ? dailyDate.value.slice(5) : '')
const activeModeDesc = computed(() => {
  if (mode.value === 'sprint' && dailySprint.value) {
    return dailySprintBestMs.value > 0
      ? `SHARED 7-BAG · PB ${formatClock(dailySprintBestMs.value, true)}`
      : 'SHARED DAILY 7-BAG SEQUENCE'
  }
  return activeModeMeta.value.desc
})

/** This run's world rank, once the Hall of Fame has answered (Classic only). */
const rank = computed(() => lastSubmission.value?.game === 'tetris' && lastSubmission.value.score === score.value ? lastSubmission.value : null)

const scoreText = computed(() => String(score.value).padStart(6, '0'))
const overBestText = computed(() => String(overMode.value === 'ultra' ? ultraBest.value : best.value).padStart(6, '0'))
const overTitle = computed(() => {
  if (outcome.value === 'win') return overMode.value === 'dig' ? 'FLOOR CLEAR!' : '40L CLEAR!'
  if (outcome.value === 'timeup') return 'TIME UP!'
  return 'GAME OVER'
})
const overPrimaryLabel = computed(() => {
  if (overMode.value === 'sprint') return outcome.value === 'win' ? 'TIME' : 'LINES'
  if (overMode.value === 'dig') return outcome.value === 'win' ? 'TIME' : 'DIG'
  return 'SCORE'
})
const overPrimaryValue = computed(() => {
  if (overMode.value === 'sprint') {
    return outcome.value === 'win' ? formatClock(elapsedMs.value, true) : `${lines.value}/${SPRINT_TARGET_LINES}`
  }
  if (overMode.value === 'dig') {
    return outcome.value === 'win' ? formatClock(elapsedMs.value, true) : `${digCleared.value}/${DIG_TARGET_LINES}`
  }
  return scoreText.value
})
const overNewBestLabel = computed(() => (overMode.value === 'sprint' && overDailySprint.value) ? 'NEW DAILY PB!' : 'NEW BEST')
const overBestLine = computed(() => {
  if (overMode.value === 'sprint') {
    const ms = overDailySprint.value ? dailySprintBestMs.value : sprintBestMs.value
    return ms > 0 ? `${overDailySprint.value ? 'DAILY' : 'BEST'} ${formatClock(ms, true)}` : ''
  }
  if (overMode.value === 'dig') {
    return digBestMs.value > 0 ? `BEST ${formatClock(digBestMs.value, true)}` : ''
  }
  return `BEST ${overBestText.value}`
})
const masteryHighlight = computed(() => {
  if (overMode.value === 'dig') {
    return digBestPieces.value > 0
      ? `${mastery.value.pieces} PIECES · BEST ${digBestPieces.value}`
      : `${mastery.value.pieces} PIECES`
  }
  if (mastery.value.maxZoneLines >= 4) {
    return `ZONE PEAK ${mastery.value.maxZoneLines}L · ${zoneClearLabel(mastery.value.maxZoneLines)}`
  }
  if (overMode.value === 'sprint' && overDailySprint.value && overDailyDate.value) {
    return `DAILY SEED · ${overDailyDate.value.slice(5)}`
  }
  return ''
})

// The board is a pixel stage (themes/base/pixel): each cell is a T×T
// mineral cell scaled by a whole number s, so T·s device px is as close to
// the layout's cell size as it gets. The stone rim adds FRAME px each side.
const dprRef = ref(1)
const grid = computed(() => {
  const target = props.cellSize * dprRef.value
  let pick = { T: Math.max(3, Math.floor(target)), s: 1 }
  let bestP = 0
  for (let T = 10; T >= 6; T--) {
    const s = Math.floor(target / T)
    if (s >= 1 && T * s > bestP) { bestP = T * s; pick = { T, s } }
  }
  return pick
})
/** CSS px per cell, what the gestures measure drags in. */
const cellPx = computed(() => grid.value.T * grid.value.s / dprRef.value)
const boardW = computed(() => (COLS * grid.value.T + FRAME * 2) * grid.value.s / dprRef.value)
const boardH = computed(() => (ROWS * grid.value.T + FRAME * 2) * grid.value.s / dprRef.value)

let engine: TetrisEngine | null = null
let stage: PixelStage | null = null
let well: HTMLCanvasElement | null = null
let wellStage = -1
const sparks: Spark[] = []
const dropTrails: DropTrail[] = []
const shockwaves: Shockwave[] = []
let rafId = 0
let lastT = 0
let running = false
let mounted = false
let dirty = true
let lastEmitKey = ''
let lastViewX = NaN
let lastViewY = NaN
let reducedMotion = false
let softActive = false
let softAcc = 0
let leftHeld = false
let rightHeld = false
let heldDir = 0
let dasAcc = 0
let arrAcc = 0
let dasDone = false
let idleAcc = 0
let clearStarted = 0
let lockStarted = 0
let lockCells: { x: number; y: number; type: PieceType }[] = []
let clearTimer: ReturnType<typeof setTimeout> | null = null
let idleBoard: (PieceType | null)[][] = []
let idlePiece: { type: PieceType, x: number, y: number } | null = null
let calloutSeq = 0
let bounceY = 0
let bounceVel = 0
let clearShake = 0
let boardFlash: { color: string; a: number } | null = null
let announcedDigFloor = false

function formatClock(ms: number, centis = false): string {
  const clamped = Math.max(0, Math.floor(ms))
  const totalSec = Math.floor(clamped / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  if (!centis) return base
  const cs = Math.floor((clamped % 1000) / 10)
  return `${base}.${String(cs).padStart(2, '0')}`
}

function showCallout(title: string, sub: string, tone: Callout['tone'], ms = 1350): void {
  callout.value = { id: ++calloutSeq, title, sub, tone, until: performance.now() + ms }
}

function emptyBoard(): (PieceType | null)[][] {
  const b: (PieceType | null)[][] = []
  for (let r = 0; r < ROWS; r++) {
    const row: (PieceType | null)[] = []
    for (let c = 0; c < COLS; c++) row.push(null)
    b.push(row)
  }
  return b
}

function refreshStageFromEngine(announce = false): void {
  if (!engine) return
  const nextIdx = stageIndexFor(engine.level, engine.mode, engine.lines, engine.elapsedMs, engine.digCleared)
  if (nextIdx !== stageIdx.value) {
    stageIdx.value = nextIdx
    if (wellStage !== nextIdx) {
      well = paintWell(COLS, ROWS, grid.value.T, nextIdx)
      wellStage = nextIdx
    }
    if (announce && phase.value === 'playing') {
      const st = stageAt(nextIdx)
      levelUpUntil.value = Date.now() + 1400
      tetrisAudio.levelUp(nextIdx)
      showCallout(`STAGE ${st.code}`, st.name, 'gold', 1500)
      emit('beat', true, true)
    }
  }
  const d = engine.dangerLevel()
  danger.value = d
  const energy = Math.min(1, Math.max(0, (engine.zoneActive ? 0.5 : 0) + engine.combo * 0.16 + engine.b2bCount * 0.22 + d * 0.35))
  tetrisAudio.setState({ stage: stageIdx.value, energy, danger: d, zone: engine.zoneActive })
}

function syncHud(): void {
  if (!engine) return
  score.value = engine.score
  lines.value = engine.lines
  linesLeft.value = engine.linesLeft
  digLeft.value = engine.digLeft
  digCleared.value = engine.digCleared
  digFloorExposed.value = engine.digFloorExposed
  piecesPlaced.value = engine.stats.piecesPlaced
  level.value = engine.level
  elapsedMs.value = engine.elapsedMs
  remainingMs.value = engine.remainingMs
  pps.value = engine.pps
  combo.value = engine.combo
  b2bCount.value = engine.b2bCount
  outcome.value = engine.outcome
  zoneEnabled.value = mode.value === 'classic' || mode.value === 'ultra'
  zoneCharge.value = engine.zoneCharge
  zoneReady.value = engine.zoneReady
  zoneActive.value = engine.zoneActive
  zoneRemainingMs.value = engine.zoneRemainingMs
  zoneLines.value = engine.zoneLines
  zoneProgress.value = engine.zoneProgress
  if (phase.value === 'idle') {
    nextPiece.value = null
    nextQueueRef.value = []
    holdPieceRef.value = null
    canHoldRef.value = true
    stageIdx.value = 0
    danger.value = 0
    digLeft.value = DIG_TARGET_LINES
    digCleared.value = 0
    digFloorExposed.value = false
    zoneCharge.value = 0
    zoneReady.value = false
    zoneActive.value = false
    zoneRemainingMs.value = 0
    zoneLines.value = 0
    zoneProgress.value = 0
  } else {
    nextPiece.value = engine.next
    nextQueueRef.value = engine.nextQueue(4)
    holdPieceRef.value = engine.hold
    canHoldRef.value = engine.canHold
    refreshStageFromEngine(phase.value === 'playing')
    if (phase.value === 'playing' && mode.value === 'dig' && engine.digFloorExposed && !announcedDigFloor) {
      announcedDigFloor = true
      tetrisAudio.digFloor()
      showCallout('GLOWING FLOOR!', 'FINAL 10 ROWS', 'gold', 1350)
    }
  }
  if (phase.value === 'playing') {
    if (engine.mode === 'classic' && engine.score > best.value) {
      best.value = engine.score
      newBest.value = true
    } else if (engine.mode === 'ultra' && engine.score > ultraBest.value) {
      ultraBest.value = engine.score
      newBest.value = true
    }
  }
  dirty = true
}

function getState(): TetrisState {
  const st = stageAt(stageIdx.value)
  return {
    phase: phase.value,
    mode: mode.value,
    outcome: outcome.value,
    score: score.value,
    lines: lines.value,
    linesLeft: linesLeft.value,
    digLeft: digLeft.value,
    digCleared: digCleared.value,
    digFloorExposed: digFloorExposed.value,
    piecesPlaced: piecesPlaced.value,
    level: level.value,
    stage: stageIdx.value,
    stageName: st.name,
    best: best.value,
    sprintBestMs: sprintBestMs.value,
    dailySprint: dailySprint.value,
    dailyDate: dailyDate.value,
    dailySprintBestMs: dailySprintBestMs.value,
    ultraBest: ultraBest.value,
    digBestMs: digBestMs.value,
    digBestPieces: digBestPieces.value,
    elapsedMs: elapsedMs.value,
    remainingMs: remainingMs.value,
    pps: pps.value,
    next: nextPiece.value,
    nextQueue: nextQueueRef.value,
    hold: holdPieceRef.value,
    canHold: canHoldRef.value,
    combo: combo.value,
    b2bCount: b2bCount.value,
    danger: danger.value,
    zoneEnabled: zoneEnabled.value,
    zoneCharge: zoneCharge.value,
    zoneReady: zoneReady.value,
    zoneActive: zoneActive.value,
    zoneRemainingMs: zoneRemainingMs.value,
    zoneLines: zoneLines.value,
    zoneProgress: zoneProgress.value,
    newBest: newBest.value,
    levelUpUntil: levelUpUntil.value,
  }
}

function emitView(): void {
  const cells = phase.value === 'idle' ? [] : engine?.cells() ?? []
  const x = cells.length ? cells.reduce((sum, cell) => sum + cell.x + .5, 0) / cells.length / COLS * 2 - 1 : 0
  const y = cells.length ? cells.reduce((sum, cell) => sum + cell.y + .5, 0) / cells.length / ROWS * 2 - 1 : 0
  if (x === lastViewX && y === lastViewY) return
  lastViewX = x
  lastViewY = y
  emit('view', { x, y })
}

function maybeEmit(): void {
  const s = getState()
  // Quantize fast timers for state emission so HUD stays crisp without thrashing every ms.
  const key = JSON.stringify({
    ...s,
    elapsedMs: Math.floor(s.elapsedMs / 100),
    remainingMs: Math.floor(s.remainingMs / 100),
    zoneRemainingMs: Math.floor(s.zoneRemainingMs / 100),
    zoneProgress: Math.round(s.zoneProgress * 50),
    pps: Math.round(s.pps * 20),
  })
  if (key !== lastEmitKey) {
    lastEmitKey = key
    emit('state', s)
  }
}

function persistBests(): void {
  try {
    localStorage.setItem(BEST_KEY, String(best.value))
    if (sprintBestMs.value > 0) localStorage.setItem(SPRINT_BEST_KEY, String(Math.round(sprintBestMs.value)))
    if (dailySprintBestMs.value > 0 && dailyDate.value) {
      localStorage.setItem(SPRINT_DAILY_KEY, JSON.stringify({ date: dailyDate.value, ms: Math.round(dailySprintBestMs.value) }))
    }
    if (ultraBest.value > 0) localStorage.setItem(ULTRA_BEST_KEY, String(ultraBest.value))
    if (digBestMs.value > 0) localStorage.setItem(DIG_BEST_MS_KEY, String(Math.round(digBestMs.value)))
    if (digBestPieces.value > 0) localStorage.setItem(DIG_BEST_PIECES_KEY, String(digBestPieces.value))
  } catch {
    // storage unavailable — ignore
  }
}

function captureMastery(): void {
  if (!engine) return
  mastery.value = {
    pps: engine.pps.toFixed(2),
    tSpins: engine.stats.tSpins,
    maxCombo: engine.stats.maxCombo,
    b2b: engine.stats.b2bClears,
    allClears: engine.stats.allClears,
    blooms: engine.lines,
    pieces: engine.stats.piecesPlaced,
    maxZoneLines: engine.stats.maxZoneLines,
  }
}

function announceClear(info: ClearInfo): void {
  const badges: string[] = []
  if (info.zone) badges.push(`${info.count} LINES`)
  if (info.b2b) badges.push(info.b2bCount > 1 ? `B2B ×${info.b2bCount}` : 'BACK-TO-BACK')
  if (info.combo >= 1) badges.push(`${info.combo}× COMBO`)
  badges.push(`+${info.points}`)
  const sub = badges.join(' · ')

  if (info.zone) {
    showCallout(info.allClear ? `PERFECT ${info.label}!!` : `${info.label}!!`, sub, 'gold', 1900)
  } else if (info.allClear) {
    showCallout('ALL CLEAR!!', `${info.label} · ${sub}`, 'gold', 1700)
  } else if (info.tSpin !== 'none') {
    showCallout(`${info.label}!`, sub, info.b2b ? 'gold' : 'pink', 1500)
  } else if (info.count >= 4) {
    showCallout('TETRIS!', sub, 'gold', 1500)
  } else if (info.count === 3 || info.combo >= 2 || info.b2b) {
    const title = info.count === 3 ? 'TRIPLE!' : info.combo >= 2 ? `${info.combo}× COMBO!` : `${info.label}!`
    showCallout(title, sub, 'cyan', 1200)
  }
}

function finishRun(runOutcome: GameOutcome): void {
  cancelGesture()
  if (clearTimer !== null) {
    clearTimeout(clearTimer)
    clearTimer = null
  }
  phase.value = 'over'
  outcome.value = runOutcome
  overMode.value = mode.value
  overDailySprint.value = dailySprint.value
  overDailyDate.value = engine?.seedKey ?? dailyDate.value
  softActive = false
  leftHeld = false
  rightHeld = false
  heldDir = 0
  navigationLocked.value = false
  callout.value = null

  if (engine && runOutcome === 'win') {
    const finishMs = Math.round(engine.elapsedMs)
    if (overMode.value === 'sprint') {
      if (overDailySprint.value) {
        if (dailySprintBestMs.value === 0 || finishMs < dailySprintBestMs.value) {
          dailySprintBestMs.value = finishMs
          newBest.value = true
        }
      } else if (sprintBestMs.value === 0 || finishMs < sprintBestMs.value) {
        sprintBestMs.value = finishMs
        newBest.value = true
      }
    } else if (overMode.value === 'dig') {
      if (digBestMs.value === 0 || finishMs < digBestMs.value) {
        digBestMs.value = finishMs
        newBest.value = true
      }
      if (engine.stats.piecesPlaced > 0 && (digBestPieces.value === 0 || engine.stats.piecesPlaced < digBestPieces.value)) {
        digBestPieces.value = engine.stats.piecesPlaced
      }
    }
  }
  overNewBest.value = newBest.value
  captureMastery()
  persistBests()

  // Keep Hall of Fame clean and honest: only Classic Marathon submits, and never 0.
  if (overMode.value === 'classic' && score.value > 0) {
    submitScore('tetris', score.value)
  }

  syncHud()
  maybeEmit()
  tetrisAudio.stop()
  if (runOutcome === 'win') {
    tetrisAudio.victory()
    emit('fireworks', 8)
  } else {
    tetrisAudio.gameOver()
  }
  emit('over')
}

function handleEngineEvent(e: EngineEvent): void {
  if (!mounted) return
  if (e.type === 'rotate') {
    tetrisAudio.rotate(e.kickIndex, e.tSpin)
    return
  }
  if (e.type === 'zoneReady') {
    tetrisAudio.zoneReady()
    showCallout('ZONE READY!', hint('PRESS E', 'TAP ZONE'), 'gold', 1350)
    emit('beat', false, true)
    syncHud()
    return
  }
  if (e.type === 'zoneStart') {
    tetrisAudio.zoneStart()
    showCallout('NEON ZONE!', 'GRAVITY FROZEN · 6S', 'cyan', 1200)
    emit('beat', true, true)
    if (!reducedMotion) boardFlash = { color: '#3ff0ff', a: 0.24 }
    syncHud()
    return
  }
  if (e.type === 'zoneLine') {
    tetrisAudio.zoneLine(e.total)
    const tag = e.total >= 5 ? zoneClearLabel(e.total) : (e.tSpin !== 'none' ? 'T-SPIN BANKED' : 'ZONE STACK')
    showCallout(`+${e.total}L ZONE`, tag, e.total >= 8 ? 'gold' : 'pink', 900)
    emit('beat', false, true)
    if (!reducedMotion && engine) {
      const T = grid.value.T
      addShockwave(shockwaves, [ROWS - e.total], T, '#3ff0ff', e.total >= 4)
    }
    syncHud()
    return
  }
  if (e.type === 'zoneEnd') {
    syncHud()
    return
  }
  if (e.type === 'lock') {
    lockStarted = performance.now()
    lockCells = e.cells
    emit('beat', false, false)
    if (e.hardDrop) {
      tetrisAudio.hardDrop(e.dropDist)
      if (!reducedMotion) {
        const T = grid.value.T
        addDropTrail(dropTrails, e.cells, e.dropDist, T)
        dropSparks(sparks, e.cells, T)
        bounceVel = Math.min(26, 11 + e.dropDist * 0.85)
      }
    } else {
      tetrisAudio.lock(e.tSpin)
    }
    if (e.tSpin !== 'none' && e.points > 0) {
      showCallout(e.tSpin === 'full' ? 'T-SPIN!' : 'MINI T-SPIN', `+${e.points}`, 'pink', 1100)
    }
    syncHud()
    return
  }
  if (e.type === 'score') {
    syncHud()
    return
  }
  if (e.type === 'clear') {
    clearStarted = performance.now()
    const big = e.info.zone || e.count >= 4 || e.info.tSpin !== 'none' || e.info.allClear || e.info.b2b
    emit('beat', true, big)
    if (e.info.zone) {
      emit('fireworks', Math.min(12, Math.max(5, e.count + 2)))
    } else if (e.info.allClear) {
      emit('fireworks', 6)
    }
    if (engine && !reducedMotion) {
      const T = grid.value.T
      const waveCol = e.info.zone || e.info.allClear || e.count >= 4
        ? '#ffd23f'
        : e.info.tSpin !== 'none' ? '#ff4fb8' : '#2ff3ff'
      if (e.info.zone) {
        engine.pendingClear.forEach((r, idx) => {
          addShockwave(shockwaves, [r], T, PRISM_COLORS[idx % PRISM_COLORS.length]!, true)
        })
        prismSparks(sparks, engine.pendingClear, T, COLS)
      } else {
        addShockwave(shockwaves, engine.pendingClear, T, waveCol, big)
        for (const r of engine.pendingClear) {
          const colors = ['#ffffff', waveCol]
          for (const v of engine.board[r] ?? []) if (v) colors.push(tones(v).spark)
          rowSparks(sparks, FRAME + r * T + T / 2, FRAME, COLS * T, colors, big ? 1.55 : 1)
        }
      }
      clearShake = e.info.zone ? Math.min(4.2, 2 + e.count * 0.25) : e.info.allClear ? 3 : big ? 2.2 : 0.8
      if (big) boardFlash = { color: waveCol, a: e.info.zone ? 0.36 : e.info.allClear ? 0.32 : 0.2 }
    }
    if (e.info.zone) tetrisAudio.zoneDetonate(e.count, e.info.allClear)
    else tetrisAudio.clear(e.info)
    announceClear(e.info)
    syncHud()
    if (!engine) return
    if (reducedMotion) {
      engine.finishClear()
      syncHud()
    } else if (clearTimer === null) {
      clearTimer = setTimeout(() => {
        clearTimer = null
        if (!mounted || !engine) return
        engine.finishClear()
        syncHud()
      }, CLEAR_FLASH_MS)
    }
    return
  }
  if (e.type === 'levelup') {
    levelUpUntil.value = Date.now() + 1200
    const prevStage = stageIdx.value
    refreshStageFromEngine(true)
    if (stageIdx.value === prevStage) tetrisAudio.levelUp(stageIdx.value)
    syncHud()
    return
  }
  if (e.type === 'over') {
    finishRun(e.outcome)
  }
}

function buildIdle(): void {
  const b = emptyBoard()
  const gap = 4
  const palette: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']
  for (let r = ROWS - 5; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (c === gap) continue
      if (r === ROWS - 5 && c % 3 === 0) continue
      b[r]![c] = palette[Math.floor(Math.random() * palette.length)] as PieceType
    }
  }
  idleBoard = b
  spawnIdlePiece()
}

function spawnIdlePiece(): void {
  const palette: PieceType[] = ['T', 'S', 'Z', 'J', 'L', 'I', 'O']
  const type = (palette[Math.floor(Math.random() * palette.length)] as PieceType) || 'T'
  idlePiece = { type, x: 1 + Math.floor(Math.random() * (COLS - 5)), y: 0 }
}

function idleCollides(): boolean {
  if (!idlePiece) return true
  const p = idlePiece
  const cells = PIECE_SHAPES[p.type][0]!.flatMap((row, y) => row.flatMap((v, x) => v ? [[x, y]] : []))
  for (const [dx, dy] of cells) {
    const bx = p.x + (dx as number)
    const by = p.y + (dy as number)
    if (by >= ROWS) return true
    if (by < 0) continue
    const row = idleBoard[by]
    if (row && row[bx] !== null) return true
  }
  return false
}

function stepIdle(): void {
  if (!idlePiece) {
    spawnIdlePiece()
    return
  }
  idlePiece.y += 1
  if (idleCollides()) spawnIdlePiece()
}

function refreshDailyDate(): void {
  const today = dailyDateKey()
  if (today === dailyDate.value) return
  dailyDate.value = today
  dailySprintBestMs.value = 0
  try {
    const savedDaily = localStorage.getItem(SPRINT_DAILY_KEY)
    if (savedDaily) {
      const parsed = JSON.parse(savedDaily) as { date?: string; ms?: number }
      if (parsed?.date === today && typeof parsed.ms === 'number' && parsed.ms > 0) {
        dailySprintBestMs.value = parsed.ms
      }
    }
  } catch {
    // storage unavailable — ignore
  }
}

function selectMode(nextMode: GameMode, e?: MouseEvent): void {
  if (e && e.detail > 0) (e.currentTarget as HTMLElement | null)?.blur()
  if (phase.value === 'playing' || phase.value === 'paused') return
  if (mode.value === nextMode) return
  mode.value = nextMode
  zoneEnabled.value = nextMode === 'classic' || nextMode === 'ultra'
  if (nextMode === 'sprint') refreshDailyDate()
  if (phase.value !== 'over') newBest.value = false
  sound.unlock()
  tetrisAudio.uiSelect()
  maybeEmit()
}

function toggleDailySprint(e?: MouseEvent): void {
  if (e && e.detail > 0) (e.currentTarget as HTMLElement | null)?.blur()
  if (phase.value === 'playing' || phase.value === 'paused') return
  refreshDailyDate()
  dailySprint.value = !dailySprint.value
  if (phase.value !== 'over') newBest.value = false
  sound.unlock()
  tetrisAudio.uiSelect()
  maybeEmit()
}

function start(): void {
  if (!engine) return
  if (clearTimer !== null) {
    clearTimeout(clearTimer)
    clearTimer = null
  }
  cancelGesture()
  refreshDailyDate()
  const seed = mode.value === 'sprint' && dailySprint.value ? dailyDate.value : null
  engine.reset(mode.value, { seed })
  sparks.length = 0
  dropTrails.length = 0
  shockwaves.length = 0
  lockCells = []
  callout.value = null
  announcedDigFloor = false
  bounceY = 0
  bounceVel = 0
  clearShake = 0
  boardFlash = null
  stageIdx.value = 0
  well = paintWell(COLS, ROWS, grid.value.T, 0)
  wellStage = 0
  phase.value = 'playing'
  outcome.value = 'none'
  newBest.value = false
  levelUpUntil.value = 0
  navigationLocked.value = true
  softActive = false
  softAcc = 0
  leftHeld = false
  rightHeld = false
  heldDir = 0
  dasAcc = 0
  arrAcc = 0
  dasDone = false
  lastT = 0
  syncHud()
  maybeEmit()
  sound.unlock()
  tetrisAudio.uiStart()
  tetrisAudio.start(0, sound.muted.value)
  emit('started')
}

function move(dx: -1 | 1): void {
  if (phase.value !== 'playing' || !engine) return
  if (engine.move(dx)) tetrisAudio.move(engine.active?.x ?? 4)
  syncHud()
}

function pressDir(dir: -1 | 1): void {
  if (phase.value !== 'playing' || !engine) return
  if (dir === -1) leftHeld = true
  else rightHeld = true
  if (engine.move(dir)) tetrisAudio.move(engine.active?.x ?? 4)
  heldDir = dir
  dasAcc = 0
  arrAcc = 0
  dasDone = false
  syncHud()
}

function releaseDir(dir: -1 | 1): void {
  if (dir === -1) leftHeld = false
  else rightHeld = false
  if (heldDir === dir) {
    // Resume the opposing held direction smoothly on overlapping key presses.
    if (dir === -1 && rightHeld) {
      heldDir = 1
      dasAcc = 0
      arrAcc = 0
      dasDone = false
    } else if (dir === 1 && leftHeld) {
      heldDir = -1
      dasAcc = 0
      arrAcc = 0
      dasDone = false
    } else {
      heldDir = 0
      dasAcc = 0
      arrAcc = 0
      dasDone = false
    }
  }
}

function softDropStart(): void {
  if (phase.value !== 'playing' || !engine) return
  softActive = true
  softAcc = 0
  if (engine.softDrop()) tetrisAudio.softDrop()
  syncHud()
}

function softDropStop(): void {
  softActive = false
  softAcc = 0
}

function hardDrop(): void {
  if (phase.value !== 'playing' || !engine) return
  engine.hardDrop()
  syncHud()
}

function rotate(dir: 1 | -1): void {
  if (phase.value !== 'playing' || !engine) return
  engine.rotate(dir)
  syncHud()
}

function hold(): void {
  if (phase.value !== 'playing' || !engine) return
  if (engine.holdPiece()) tetrisAudio.hold()
  syncHud()
}

function activateZone(): void {
  if (phase.value !== 'playing' || !engine) return
  if (engine.activateZone()) syncHud()
}

function togglePause(): void {
  cancelGesture()
  if (phase.value === 'playing') {
    phase.value = 'paused'
    softActive = false
    leftHeld = false
    rightHeld = false
    heldDir = 0
    dirty = true
    maybeEmit()
    tetrisAudio.pause()
  } else if (phase.value === 'paused') {
    phase.value = 'playing'
    lastT = 0
    dirty = true
    maybeEmit()
    emitView()
    tetrisAudio.resume(sound.muted.value)
  }
}

function exit(): void {
  cancelGesture()
  if (clearTimer !== null) {
    clearTimeout(clearTimer)
    clearTimer = null
  }
  persistBests()
  if (engine) engine.reset(mode.value, { seed: null })
  sparks.length = 0
  dropTrails.length = 0
  shockwaves.length = 0
  callout.value = null
  announcedDigFloor = false
  buildIdle()
  phase.value = 'idle'
  outcome.value = 'none'
  stageIdx.value = 0
  well = paintWell(COLS, ROWS, grid.value.T, 0)
  wellStage = 0
  navigationLocked.value = false
  softActive = false
  leftHeld = false
  rightHeld = false
  heldDir = 0
  syncHud()
  maybeEmit()
  tetrisAudio.stop()
  emit('exit')
}

function escActive(): boolean {
  return phase.value === 'playing' || phase.value === 'paused'
}

function escTap(): void {
  if (escActive()) togglePause()
}

// A 3 s Escape hold cancels the run into the GAME OVER screen with the
// run's score — the same state as topping out.
function quitToGameOver(): void {
  if (!escActive()) return
  if (engine && !engine.over) engine.quit()
  else finishRun('quit')
}

function isEditableTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  const tag = t.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return t.isContentEditable
}

function isInteractiveElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  if (tag === 'A' || tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return el.closest('a, button, .social-links, .profile-card') !== null
}

function onTap(e: Event): void {
  if (performance.now() < suppressClickUntil) return
  if (isInteractiveElement(e.target)) return
  if (phase.value === 'idle' || phase.value === 'over') start()
  else if (phase.value === 'paused') togglePause()
}

function cycleMode(delta: -1 | 1): void {
  const idx = MODES.findIndex(m => m.id === mode.value)
  const next = MODES[((idx + delta) + MODES.length) % MODES.length]!
  selectMode(next.id)
}

function handleKeyDown(e: KeyboardEvent): void {
  if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
  if ((e.code === 'Space' || e.code === 'Enter') && isInteractiveElement(e.target)) return
  const code = e.code
  if (code === 'Enter') {
    if (e.repeat || isInteractiveElement(e.target)) return
    if (phase.value === 'idle' || phase.value === 'over') {
      start()
    } else if (phase.value === 'paused') {
      togglePause()
    }
    return
  }
  if (code === 'Escape') {
    // Playing/paused belong to EscHold (tap = pause, hold = game over);
    // on the GAME OVER screen a tap dismisses back to idle (claimed, so the
    // shell does not also take it as "back to the portal").
    if (phase.value === 'over' && !e.repeat) {
      e.preventDefault()
      exit()
    }
    return
  }
  if (code === 'KeyP') {
    if (e.repeat) return
    if (phase.value === 'playing' || phase.value === 'paused') togglePause()
    return
  }
  if (phase.value === 'idle' || phase.value === 'over') {
    if (e.repeat) return
    if (code === 'Digit1') { selectMode('classic'); return }
    if (code === 'Digit2') { selectMode('sprint'); return }
    if (code === 'Digit3') { selectMode('ultra'); return }
    if (code === 'Digit4') { selectMode('dig'); return }
    if (code === 'ArrowLeft') { e.preventDefault(); cycleMode(-1); return }
    if (code === 'ArrowRight') { e.preventDefault(); cycleMode(1); return }
    return
  }
  if (phase.value !== 'playing') return
  switch (code) {
    case 'ArrowLeft':
    case 'KeyA':
      e.preventDefault()
      if (!e.repeat) pressDir(-1)
      break
    case 'ArrowRight':
    case 'KeyD':
      e.preventDefault()
      if (!e.repeat) pressDir(1)
      break
    case 'ArrowDown':
    case 'KeyS':
      e.preventDefault()
      if (!e.repeat) softDropStart()
      break
    case 'ArrowUp':
    case 'KeyX':
      e.preventDefault()
      if (!e.repeat) rotate(1)
      break
    case 'KeyZ':
      if (!e.repeat) rotate(-1)
      break
    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      if (!e.repeat) hold()
      break
    case 'KeyE':
      if (!e.repeat) activateZone()
      break
    case 'Space':
      e.preventDefault()
      if (!e.repeat) hardDrop()
      break
    default:
      break
  }
}

function handleKeyUp(e: KeyboardEvent): void {
  const code = e.code
  if (code === 'ArrowLeft' || code === 'KeyA') releaseDir(-1)
  else if (code === 'ArrowRight' || code === 'KeyD') releaseDir(1)
  else if (code === 'ArrowDown' || code === 'KeyS') softDropStop()
}

// Touch starts on the surface (excluding overlay buttons so taps hit mode/play buttons cleanly).
let touchId: number | null = null
let gesture: TetrisGesture | null = null
let gesturePiece: TetrisEngine['active'] = null
let touchStartX = 0, touchStartY = 0, touchTravel = 0
let suppressClickUntil = 0
let gesturePhase: TetrisState['phase'] = 'idle'
function cancelGesture(): void {
  touchId = null
  gesture = null
  gesturePiece = null
}
function findTouch(e: TouchEvent): Touch | undefined {
  return Array.from(e.changedTouches).find(t => t.identifier === touchId)
}
function onTouchStart(e: TouchEvent): void {
  if (phase.value !== 'playing' && isInteractiveElement(e.target)) return
  if (e.touches.length !== 1 || touchId !== null) { cancelGesture(); suppressClickUntil = performance.now() + 700; return }
  const t = e.changedTouches[0]
  if (!t) return
  touchId = t.identifier
  touchStartX = t.clientX
  touchStartY = t.clientY
  touchTravel = 0
  gesturePhase = phase.value
  gesturePiece = engine?.active ?? null
  gesture = new TetrisGesture(t.clientX, t.clientY, performance.now(), cellPx.value)
  if (phase.value === 'playing') e.preventDefault()
}
function onTouchMove(e: TouchEvent): void {
  const t = findTouch(e)
  if (!t || !gesture) return
  touchTravel = Math.max(touchTravel, Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY))
  if (gesturePhase !== 'playing' || phase.value !== 'playing' || !engine) return
  e.preventDefault()
  if (engine.active !== gesturePiece) return
  const action = gesture.move(t.clientX, t.clientY, performance.now())
  for (let i = 0; i < Math.abs(action.horizontal); i++) {
    if (engine.move(action.horizontal > 0 ? 1 : -1)) tetrisAudio.move(engine.active?.x ?? 4)
  }
  for (let i = 0; i < action.down && engine.active === gesturePiece; i++) {
    if (engine.softDrop()) tetrisAudio.softDrop()
  }
  syncHud()
}
function onTouchEnd(e: TouchEvent): void {
  const t = findTouch(e)
  if (!t || !gesture) return
  // Suppress the compatibility click, including after a swipe over an overlay.
  e.preventDefault()
  suppressClickUntil = performance.now() + 700
  const action = gesture.end(t.clientX, t.clientY, performance.now())
  if (gesturePhase === phase.value) {
    if (phase.value === 'playing' && engine?.active === gesturePiece) {
      if (action === 'rotate') rotate(1)
      if (action === 'drop') hardDrop()
      if (action === 'hold') hold()
    } else if (touchTravel < 10 && action === 'rotate') {
      if (phase.value === 'paused') togglePause()
      else if (phase.value === 'idle' || phase.value === 'over') start()
    }
  }
  cancelGesture()
}
function onTouchCancel(): void {
  suppressClickUntil = performance.now() + 700
  cancelGesture()
}

function onVisibility(): void {
  if (document.hidden && phase.value === 'playing') togglePause()
}

function onBlur(): void {
  if (phase.value === 'playing') togglePause()
}

function setupCanvas(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  dprRef.value = canvasPixelRatio(3)
  const { T, s: scale } = grid.value
  const lw = COLS * T + FRAME * 2
  const lh = ROWS * T + FRAME * 2
  const d = dprRef.value
  if (!stage) stage = createPixelStage(canvas)
  canvas.style.width = (lw * scale) / d + 'px'
  canvas.style.height = (lh * scale) / d + 'px'
  stage.resize((lw * scale) / d, (lh * scale) / d, d, lw, lh)
  well = paintWell(COLS, ROWS, T, stageIdx.value)
  wellStage = stageIdx.value
  sparks.length = 0
  dropTrails.length = 0
  shockwaves.length = 0
}

function draw(): void {
  if (!stage || !engine || !well) return
  const T = grid.value.T
  const F = FRAME
  const g = stage.begin()
  g.drawImage(well, 0, 0)
  const lw = COLS * T + F * 2
  const lh = ROWS * T + F * 2
  const now = performance.now()
  const time = now / 1000
  const pal = stageAt(stageIdx.value).palette
  const inZone = phase.value !== 'idle' && engine.zoneActive

  // Stage-colored canopy above and roots below; Neon Zone shifts to prism glow; danger adds a rose pulse.
  if (inZone) {
    const zCol = PRISM_COLORS[Math.floor(time * 4) % 4]!
    stage.light(lw / 2, F, lw, zCol, 0.78)
    stage.light(lw / 2, lh - F, lw * 0.9, '#ffd23f', 0.65)
  } else {
    stage.light(lw / 2, F, lw, pal.canopy, .45)
    stage.light(lw / 2, lh - F, lw * .8, pal.root, .35)
    if (phase.value === 'playing' && danger.value > 0.1) {
      const pulse = reducedMotion ? 0.5 : 0.35 + 0.35 * Math.sin(time * 9)
      stage.light(lw / 2, F, lw * 0.85, '#ff2fa0', danger.value * pulse)
    }
  }

  // Dig mode: glowing bedrock floor waiting beneath the 18 cheese rows.
  if (mode.value === 'dig' && phase.value !== 'idle') {
    const exposed = engine.digFloorExposed
    const floorPulse = reducedMotion ? 0.8 : 0.68 + 0.32 * Math.sin(time * (exposed ? 6 : 2.5))
    const floorCol = exposed ? '#ffd23f' : '#ff4fb8'
    g.globalAlpha = exposed ? 0.95 : 0.45
    g.fillStyle = floorCol
    g.fillRect(F, F + ROWS * T - 1, COLS * T, 2)
    if (exposed) {
      g.fillStyle = '#3ff0ff'
      g.fillRect(F, F + ROWS * T, COLS * T, 1)
    }
    g.globalAlpha = 1
    stage.emit(F, F + ROWS * T - 1, COLS * T, 2)
    stage.light(lw / 2, F + ROWS * T, lw * (exposed ? 0.95 : 0.65), floorCol, (exposed ? 0.82 : 0.38) * floorPulse)
  }

  // Hard-drop vertical light beams behind landed stack.
  if (!reducedMotion && dropTrails.length > 0) drawDropTrails(g, dropTrails)

  const put = (img: HTMLCanvasElement, c: number, r: number) => g.drawImage(img, F + c * T, F + r * T)
  const board = phase.value === 'idle' ? idleBoard : engine.board
  const zoneStartRow = inZone ? ROWS - engine.zoneLines : ROWS
  const linksAt = (c: number, r: number, type: CellType) =>
    (board[r - 1]?.[c] === type ? 1 : 0) | (board[r]?.[c + 1] === type ? 2 : 0) |
    (board[r + 1]?.[c] === type ? 4 : 0) | (board[r]?.[c - 1] === type ? 8 : 0)
  for (let r = 0; r < ROWS; r++) {
    const isZoneRow = inZone && r >= zoneStartRow
    for (let c = 0; c < COLS; c++) {
      const v = board[r]?.[c]
      if (!v) continue
      put(tile(v, T, linksAt(c, r, v)), c, r)
      const x = F + (c + .5) * T, y = F + (r + .5) * T
      if (isZoneRow) {
        // Banked Neon Zone prism rows shimmer with iridescent energy!
        const pCol = PRISM_COLORS[(r + c + (reducedMotion ? 0 : Math.floor(time * 8))) % PRISM_COLORS.length]!
        g.globalAlpha = reducedMotion ? 0.42 : 0.32 + 0.22 * Math.sin(time * 10 - r * 0.8 + c * 0.6)
        g.fillStyle = pCol
        g.fillRect(F + c * T + 1, F + r * T + 1, Math.max(1, T - 2), Math.max(1, T - 2))
        g.globalAlpha = 1
        stage.emit(F + c * T, F + r * T, T, T)
      } else {
        const pulse = reducedMotion ? .5 : .35 + .25 * Math.sin(time * 2.2 - r * .5 + c * .7)
        g.globalAlpha = v === 'G' ? pulse * 0.65 : pulse
        g.fillStyle = tones(v).hi
        g.fillRect(Math.floor(x), Math.floor(y), 1, 1)
        g.globalAlpha = 1
        stage.emit(Math.floor(x), Math.floor(y), 1, 1)
      }
    }
    if (isZoneRow) {
      stage.light(lw / 2, F + (r + 0.5) * T, lw * 0.7, PRISM_COLORS[r % 4]!, 0.48)
    }
  }

  // Top-of-well Neon Zone countdown filament.
  if (inZone) {
    const barW = Math.max(1, Math.round(COLS * T * engine.zoneProgress))
    const barCol = PRISM_COLORS[Math.floor(time * 6) % 3]!
    g.fillStyle = barCol
    g.fillRect(F, F, barW, 2)
    stage.emit(F, F, barW, 2)
  }

  // On landing the light runs out through the newly rooted piece.
  const rooted = (now - lockStarted) / 420
  if (!reducedMotion && rooted >= 0 && rooted < 1) for (const cell of lockCells) {
    if (cell.y < 0) continue
    const x = F + (cell.x + .5) * T, y = F + (cell.y + .5) * T
    stage.light(x, y, T * (1 + rooted * 3), tones(cell.type).hi, (1 - rooted) * .55)
  }

  if (phase.value === 'idle') {
    if (idlePiece && !reducedMotion) {
      const p = idlePiece
      g.globalAlpha = 0.5
      PIECE_SHAPES[p.type][0]!.forEach((row, y) => row.forEach((v, x) => { if (v) put(tile(p.type, T), p.x + x, p.y + y) }))
      g.globalAlpha = 1
    }
  } else {
    if (engine.pendingClear.length > 0) {
      const age = Math.min(1, (now - clearStarted) / CLEAR_FLASH_MS)
      const bigCascade = engine.pendingClear.length >= 5
      for (const r of engine.pendingClear) for (let c = 0; c < COLS; c++) {
        const type = board[r]?.[c]
        if (!type) continue
        const x = F + c * T, y = F + r * T
        g.fillStyle = '#101923'
        g.fillRect(x, y, T, T)
        const col = bigCascade ? PRISM_COLORS[(r + c) % PRISM_COLORS.length]! : tones(type).hi
        bloom(g, x, y, T, col, Math.min(1, age * 2))
        stage.emit(x + 1, y + 1, T - 2, T - 2)
        stage.light(x + T / 2, y + T / 2, T * (bigCascade ? 2.8 : 2.2), bigCascade ? col : '#ffd23f', bigCascade ? .62 : .45)
      }
    }
    const a = engine.active
    if (a && phase.value !== 'over') {
      const cells = engine.cells()
      const has = (x: number, y: number) => cells.some(c => c.x === x && c.y === y)
      const gy = engine.ghostY()
      if (gy !== a.y) {
        const dy = gy - a.y
        for (const cell of cells) {
          const gr = cell.y + dy
          if (gr < 0) continue
          const links = (has(cell.x, cell.y - 1) ? 1 : 0) | (has(cell.x + 1, cell.y) ? 2 : 0) |
            (has(cell.x, cell.y + 1) ? 4 : 0) | (has(cell.x - 1, cell.y) ? 8 : 0)
          put(ghostTile(cell.type, T, links), cell.x, gr)
          stage.emit(F + cell.x * T, F + gr * T, T, T)
        }
      }
      // The falling piece glows: full brightness, a pool of its own colour, and a lock-delay heat pulse.
      let lx = 0, ly = 0, n = 0
      const lockP = engine.lockProgress
      for (const cell of cells) {
        if (cell.y < 0) continue
        const links = (has(cell.x, cell.y - 1) ? 1 : 0) | (has(cell.x + 1, cell.y) ? 2 : 0) |
          (has(cell.x, cell.y + 1) ? 4 : 0) | (has(cell.x - 1, cell.y) ? 8 : 0)
        put(tile(cell.type, T, links), cell.x, cell.y)
        if (!reducedMotion && lockP > 0.05) {
          g.globalAlpha = lockP * (0.28 + 0.18 * Math.sin(time * 28))
          g.fillStyle = '#fff4ff'
          g.fillRect(F + cell.x * T + 1, F + cell.y * T + 1, Math.max(1, T - 2), Math.max(1, T - 2))
          g.globalAlpha = 1
        }
        stage.emit(F + cell.x * T, F + cell.y * T, T, T)
        lx += cell.x; ly += cell.y; n++
      }
      if (n) stage.light(F + (lx / n + 0.5) * T, F + (ly / n + 0.5) * T, T * 4, tones(a.type).body, 0.7 + lockP * 0.25)
    }
  }

  const shakeX = !reducedMotion && clearShake > 0.08 ? (Math.random() - 0.5) * clearShake * 2 : 0
  const shakeY = !reducedMotion ? bounceY + (clearShake > 0.08 ? (Math.random() - 0.5) * clearShake * 1.4 : 0) : 0

  stage.present({
    ambient: pal.ambient,
    flash: !reducedMotion ? boardFlash : null,
    shakeX,
    shakeY,
    afterLight: g2 => {
      if (!reducedMotion && shockwaves.length > 0) drawShockwaves(g2, shockwaves, lw)
      drawSparks(g2, sparks)
    },
  })
}

function step(dt: number): void {
  if (!engine) return
  if (phase.value === 'playing') {
    if (heldDir !== 0) {
      dasAcc += dt
      if (!dasDone && dasAcc >= DAS_MS) {
        dasDone = true
        arrAcc = 0
      }
      if (dasDone) {
        arrAcc += dt
        while (arrAcc >= ARR_MS) {
          arrAcc -= ARR_MS
          if (engine.move(heldDir as -1 | 1)) tetrisAudio.move(engine.active?.x ?? 4)
        }
        dirty = true
      }
    }
    if (softActive) {
      softAcc += dt
      while (softAcc >= SOFT_MS) {
        softAcc -= SOFT_MS
        if (!engine.softDrop()) {
          softAcc = 0
          break
        }
        tetrisAudio.softDrop()
        dirty = true
      }
    }
    engine.tick(dt)
    dirty = true
  } else if (phase.value === 'idle' && !reducedMotion) {
    idleAcc += dt
    while (idleAcc >= IDLE_STEP_MS) {
      idleAcc -= IDLE_STEP_MS
      stepIdle()
      dirty = true
    }
  }
}

function stepJuice(dtSec: number): void {
  stepSparks(sparks, dtSec)
  stepDropTrails(dropTrails, dtSec)
  stepShockwaves(shockwaves, dtSec)
  // Critically damped spring for hard-drop board bounce (in logical pixels).
  if (Math.abs(bounceY) > 0.02 || Math.abs(bounceVel) > 0.05) {
    const k = 280
    const damp = 28
    bounceVel += (-k * bounceY - damp * bounceVel) * dtSec
    bounceY = Math.max(-1, Math.min(2.2, bounceY + bounceVel * dtSec))
  } else {
    bounceY = 0
    bounceVel = 0
  }
  clearShake = Math.max(0, clearShake - dtSec * 11)
  if (boardFlash) {
    boardFlash.a = Math.max(0, boardFlash.a - dtSec * 1.1)
    if (boardFlash.a <= 0.005) boardFlash = null
  }
  if (callout.value && performance.now() > callout.value.until) {
    callout.value = null
  }
}

function frame(t: number): void {
  if (!running) return
  rafId = requestAnimationFrame(frame)
  const dt = Math.min(100, Math.max(0, t - (lastT || t)))
  lastT = t
  step(dt)
  stepJuice(dt / 1000)
  draw()
  if (phase.value === 'playing' || dirty) {
    dirty = false
    syncHudLight()
    maybeEmit()
    emitView()
  }
}

function syncHudLight(): void {
  if (!engine) return
  score.value = engine.score
  lines.value = engine.lines
  linesLeft.value = engine.linesLeft
  digLeft.value = engine.digLeft
  digCleared.value = engine.digCleared
  digFloorExposed.value = engine.digFloorExposed
  piecesPlaced.value = engine.stats.piecesPlaced
  level.value = engine.level
  elapsedMs.value = engine.elapsedMs
  remainingMs.value = engine.remainingMs
  pps.value = engine.pps
  combo.value = engine.combo
  b2bCount.value = engine.b2bCount
  zoneEnabled.value = mode.value === 'classic' || mode.value === 'ultra'
  zoneCharge.value = engine.zoneCharge
  zoneReady.value = engine.zoneReady
  zoneActive.value = engine.zoneActive
  zoneRemainingMs.value = engine.zoneRemainingMs
  zoneLines.value = engine.zoneLines
  zoneProgress.value = engine.zoneProgress
  if (phase.value !== 'idle') {
    nextPiece.value = engine.next
    nextQueueRef.value = engine.nextQueue(4)
    holdPieceRef.value = engine.hold
    canHoldRef.value = engine.canHold
    refreshStageFromEngine(phase.value === 'playing')
  }
  if (phase.value === 'playing') {
    if (engine.mode === 'classic' && engine.score > best.value) {
      best.value = engine.score
      newBest.value = true
    } else if (engine.mode === 'ultra' && engine.score > ultraBest.value) {
      ultraBest.value = engine.score
      newBest.value = true
    }
  }
}

watch(() => props.cellSize, () => {
  setupCanvas()
  draw()
})

watch(sound.muted, (m) => {
  tetrisAudio.syncMute(m)
})

onMounted(() => {
  mounted = true
  running = true
  try {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    reducedMotion = false
  }
  try {
    const saved = localStorage.getItem(BEST_KEY)
    if (saved) best.value = parseInt(saved, 10) || 0
    const savedSprint = localStorage.getItem(SPRINT_BEST_KEY)
    if (savedSprint) sprintBestMs.value = parseInt(savedSprint, 10) || 0
    const savedUltra = localStorage.getItem(ULTRA_BEST_KEY)
    if (savedUltra) ultraBest.value = parseInt(savedUltra, 10) || 0
    const savedDigMs = localStorage.getItem(DIG_BEST_MS_KEY)
    if (savedDigMs) digBestMs.value = parseInt(savedDigMs, 10) || 0
    const savedDigPieces = localStorage.getItem(DIG_BEST_PIECES_KEY)
    if (savedDigPieces) digBestPieces.value = parseInt(savedDigPieces, 10) || 0
  } catch {
    best.value = 0
  }
  refreshDailyDate()
  if (!engine) engine = new TetrisEngine({ onEvent: handleEngineEvent })
  buildIdle()
  setupCanvas()
  syncHud()
  maybeEmit()
  const canvas = surfaceRef.value
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('blur', onBlur)
  if (canvas) {
    canvas.addEventListener('touchstart', onTouchStart, { passive: false })
    canvas.addEventListener('touchmove', onTouchMove, { passive: false })
    canvas.addEventListener('touchend', onTouchEnd, { passive: false })
    canvas.addEventListener('touchcancel', onTouchCancel)
  }
  rafId = requestAnimationFrame(frame)
})

onBeforeUnmount(() => {
  persistBests()
  navigationLocked.value = false
  mounted = false
  running = false
  tetrisAudio.stop()
  cancelAnimationFrame(rafId)
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('blur', onBlur)
  cancelGesture()
  const canvas = surfaceRef.value
  if (canvas) {
    canvas.removeEventListener('touchstart', onTouchStart)
    canvas.removeEventListener('touchmove', onTouchMove)
    canvas.removeEventListener('touchend', onTouchEnd)
    canvas.removeEventListener('touchcancel', onTouchCancel)
  }
  if (clearTimer !== null) {
    clearTimeout(clearTimer)
    clearTimer = null
  }
})

engine = new TetrisEngine({ onEvent: handleEngineEvent })

defineExpose({
  start,
  selectMode,
  toggleDailySprint,
  move,
  softDropStart,
  softDropStop,
  hardDrop,
  rotate,
  hold,
  activateZone,
  togglePause,
  exit,
  getState,
  syncHud,
})
</script>

<style scoped>
/* The well and its stone rim are drawn on the canvas (./pixel.ts); the
   overlays are Neon Shrine dialog boxes in the 5×7 font (--font-pixel).
   One box pixel is 2 CSS px, like 16 px text. */
.tetris-game { position: relative; flex: 0 0 auto; overflow: hidden; background: #0b0616; box-shadow: 6px 6px 0 #0b0616aa; touch-action: none; user-select: none; -webkit-user-select: none; }
.tetris-board { display: block; image-rendering: pixelated; }

.tetris-callout {
  position: absolute;
  left: 6px;
  right: 6px;
  top: 24%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
  pointer-events: none;
  z-index: 4;
  animation: callout-pop 1.35s ease-out forwards;
}
.callout-title {
  font: 16px/1.15 var(--font-pixel);
  -webkit-font-smoothing: none;
  color: var(--tetris-accent);
  text-shadow: 2px 2px 0 #0b0616, -1px -1px 0 #0b0616, 0 0 12px rgba(47, 243, 255, .65);
}
.callout-sub {
  font: 8px/1.3 var(--font-pixel);
  -webkit-font-smoothing: none;
  color: #fff4ff;
  background: rgba(11, 6, 22, .78);
  padding: 2px 5px;
  text-shadow: 1px 1px 0 #0b0616;
}
.tetris-callout.tone-pink .callout-title {
  color: var(--tetris-pink);
  text-shadow: 2px 2px 0 #0b0616, -1px -1px 0 #0b0616, 0 0 14px rgba(255, 47, 160, .8);
}
.tetris-callout.tone-gold .callout-title {
  color: var(--tetris-gold);
  text-shadow: 2px 2px 0 #0b0616, -1px -1px 0 #0b0616, 0 0 16px rgba(255, 210, 63, .85);
}
@keyframes callout-pop {
  0% { opacity: 0; transform: translateY(8px) scale(0.92); }
  14% { opacity: 1; transform: translateY(0) scale(1.04); }
  24% { opacity: 1; transform: translateY(0) scale(1); }
  78% { opacity: 1; transform: translateY(-4px); }
  100% { opacity: 0; transform: translateY(-14px); }
}

.tetris-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 4px; text-align: center; background: #0b061672; z-index: 5; }
.tetris-overlay > .tetris-box { display: flex; flex-direction: column; align-items: center; gap: 7px; width: min(100%, 248px); max-height: 100%; overflow: hidden; }
.tetris-overlay > .tetris-box.over-box { gap: 5px; padding: 8px 6px; }
.tetris-box { max-width: 100%; box-sizing: border-box; padding: 10px 6px; background: rgba(11, 6, 22, .92); border: 2px solid var(--tetris-pink); box-shadow: inset 0 0 0 2px rgba(11, 6, 22, .92), inset 0 4px 0 0 rgba(47, 243, 255, .35), 4px 4px 0 #0b0616; clip-path: polygon(2px 0, calc(100% - 2px) 0, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 0 calc(100% - 2px), 0 2px); font: 16px/1.25 var(--font-pixel); -webkit-font-smoothing: none; color: #fff4ff; text-shadow: 2px 2px 0 #3a1a4a; }
.tetris-gameover { font-size: 16px; color: var(--tetris-pink); text-shadow: 3px 3px 0 #0b0616, 0 0 16px #ff2fa080; }
@media (min-width: 600px) and (min-height: 540px) { .tetris-gameover { font-size: 24px; } .over-box .tetris-gameover { font-size: 16px; } }
.tetris-gameover.is-win { color: var(--tetris-gold); text-shadow: 3px 3px 0 #0b0616, 0 0 16px #ffd23f80; }
.tetris-gameover.is-time { color: var(--tetris-accent); text-shadow: 3px 3px 0 #0b0616, 0 0 16px #2ff3ff80; }
.over-score { display: flex; align-items: baseline; justify-content: center; gap: 6px; line-height: 1.1; }
.over-score span { font-size: 8px; color: var(--tetris-text-muted); text-shadow: 1px 1px 0 #0b0616; }
.over-score strong { font-size: 16px; font-weight: normal; color: #fff4ff; font-variant-numeric: tabular-nums; text-shadow: 2px 2px 0 #0b0616; }
.over-best { font-size: 8px; line-height: 1.2; color: var(--tetris-text-muted); text-shadow: 1px 1px 0 #0b0616; font-variant-numeric: tabular-nums; }
.over-highlight { font-size: 8px; line-height: 1.2; color: var(--tetris-gold); text-shadow: 1px 1px 0 #0b0616; }
.tetris-newbest { font-size: 8px; line-height: 1.2; color: var(--tetris-gold); animation: tetris-blink 1.1s steps(1) infinite; text-shadow: 1px 1px 0 #0b0616; }
.tetris-rank { font-size: 8px; line-height: 1.2; color: var(--tetris-pink, #ff2fa0); text-shadow: 1px 1px 0 #0b0616; }

.mastery-grid { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; }
.m-cell { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 3px 1px; background: rgba(20, 11, 38, .9); border: 1px solid #356b75; }
.m-cell span { font-size: 8px; line-height: 1; color: var(--tetris-text-muted); white-space: nowrap; text-shadow: 1px 1px 0 #0b0616; }
.m-cell b { font-size: 8px; line-height: 1.1; font-weight: normal; color: var(--tetris-accent); white-space: nowrap; font-variant-numeric: tabular-nums; text-shadow: 1px 1px 0 #0b0616; }

.mode-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px; width: 100%; }
.mode-btn { min-height: 24px; padding: 3px 2px; border: 2px solid #356b75; background: rgba(18, 12, 36, .95); color: var(--tetris-text-muted); font: 8px/1.2 var(--font-pixel); white-space: nowrap; text-shadow: 1px 1px 0 #0b0616; cursor: pointer; touch-action: manipulation; }
.mode-btn.active { border-color: var(--tetris-accent); background: rgba(47, 243, 255, .18); color: var(--tetris-accent); box-shadow: inset 0 -2px 0 rgba(47, 243, 255, .45); }
.mode-btn:focus-visible { outline: 2px solid var(--tetris-accent); outline-offset: 1px; }
.daily-toggle { width: 100%; min-height: 22px; padding: 3px 2px; border: 2px solid #356b75; background: rgba(18, 12, 36, .95); color: var(--tetris-text-muted); font: 8px/1.2 var(--font-pixel); white-space: nowrap; text-shadow: 1px 1px 0 #0b0616; cursor: pointer; touch-action: manipulation; }
.daily-toggle.active { border-color: var(--tetris-gold); background: rgba(255, 210, 63, .16); color: var(--tetris-gold); }
.daily-toggle:focus-visible { outline: 2px solid var(--tetris-gold); outline-offset: 1px; }
.mode-desc { font-size: 8px; color: var(--tetris-accent); text-shadow: 1px 1px 0 #0b0616; line-height: 1.35; }

.play-button { width: 100%; max-width: 100%; min-height: 40px; padding: 7px 4px; white-space: normal; line-height: 1.3; background: #ff2fa022; border: 2px solid var(--tetris-pink); border-radius: 0; color: var(--tetris-pink); font: 16px var(--font-pixel); text-shadow: 2px 2px 0 #0b0616; cursor: pointer; touch-action: manipulation; animation: tetris-blink 1.1s steps(1) infinite; }
.over-box .play-button { min-height: 40px; font-size: 8px; padding: 6px 4px; }
.play-button:focus-visible { outline: 2px solid var(--tetris-accent); outline-offset: 2px; }
.overlay-hint { font-size: 8px; color: var(--tetris-text-muted); text-shadow: 1px 1px 0 #0b0616; line-height: 1.45; }
@keyframes tetris-blink { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) {
  .play-button, .tetris-newbest, .tetris-callout { animation: none; }
}
@media (max-height: 480px) {
  .tetris-overlay > .tetris-box, .tetris-overlay > .tetris-box.over-box { gap: 3px; padding: 5px 4px; }
  .tetris-gameover { font-size: 16px; }
  .over-score strong { font-size: 8px; }
  .m-cell { padding: 2px 1px; gap: 1px; }
  .mode-btn { min-height: 20px; padding: 2px; }
  .daily-toggle { min-height: 18px; padding: 2px; }
  .play-button, .over-box .play-button { min-height: 30px; font-size: 8px; padding: 4px; }
  .overlay-hint, .mode-desc, .over-highlight { display: none; }
}
</style>
