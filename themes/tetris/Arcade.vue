<template>
  <section class="tetris-arcade" aria-label="Russian Block Game arcade">
    <header class="arcade-header">
      <div>
        <span class="eyebrow">{{ headerEyebrow }}</span>
        <h2>RUSSIAN BLOCK GAME</h2>
      </div>
      <button v-if="inRun" class="arcade-button pause-button" @click="gameRef?.togglePause()">{{ paused ? 'RESUME' : 'PAUSE' }}</button>
      <span v-else class="eyebrow">{{ tetrisState.phase === 'over' ? 'TRY AGAIN' : modeTag }}</span>
    </header>
    <div class="score-strip px-panel">
      <div><span>{{ stripLeftLabel }}</span><strong>{{ stripLeftValue }}</strong></div>
      <div><span>{{ stripMidLabel }}</span><strong :class="{ 'is-urgent': isUrgent }">{{ stripMidValue }}</strong></div>
      <div><span>{{ stripRightLabel }}</span><strong>{{ stripRightValue }}</strong></div>
    </div>
    <div ref="playArea" class="play-area">
      <div class="game-wrapper">
        <TetrisGame
          ref="gameRef"
          :cell-size="cellSize"
          @state="onGameState"
          @beat="(clear, big) => emit('beat', clear, big)"
          @view="emit('view', $event)"
        />
      </div>
      <aside class="side-rail">
        <div class="preview-panel px-panel next-panel">
          <span class="eyebrow">NEXT</span>
          <div class="preview-slot" :aria-label="`Next piece: ${primaryNext ?? 'none'}`">
            <div v-if="primaryNext" class="piece-grid" :style="pieceGridStyle(primaryNext, 11)">
              <span v-for="(cell, idx) in pieceCells(primaryNext)" :key="idx" :style="cell.on ? previewCss(primaryNext, cell.links) : {}" />
            </div>
          </div>
          <div v-if="upcomingQueue.length > 0" class="mini-queue" aria-label="Upcoming pieces">
            <div v-for="(p, qi) in upcomingQueue" :key="`${qi}-${p}`" class="mini-slot" :class="{ 'mini-third': qi === 2 }">
              <div class="piece-grid" :style="pieceGridStyle(p, 7)">
                <span v-for="(cell, idx) in pieceCells(p)" :key="idx" :style="cell.on ? previewCss(p, cell.links, true) : {}" />
              </div>
            </div>
          </div>
        </div>
        <button class="preview-panel px-panel hold-button arcade-button" :disabled="!playing || !tetrisState.canHold" aria-label="Hold piece" @click="gameRef?.hold()">
          <span class="eyebrow">HOLD</span>
          <div class="preview-slot" aria-hidden="true">
            <div v-if="tetrisState.hold" class="piece-grid" :style="pieceGridStyle(tetrisState.hold, 11)">
              <span v-for="(cell, idx) in pieceCells(tetrisState.hold)" :key="idx" :style="cell.on ? previewCss(tetrisState.hold, cell.links) : {}" />
            </div>
          </div>
          <span class="rail-hint">{{ tetrisState.canHold ? hint('C · SHIFT', 'TAP') : 'USED' }}</span>
        </button>
        <div class="best-panel">
          <span class="eyebrow" :class="{ 'streak-eyebrow': streakText }">{{ streakText || bestLabel }}</span>
          <strong>{{ bestDisplay }}</strong>
        </div>
        <button v-if="inRun" class="arcade-button exit-button" @click="gameRef?.exit()">EXIT</button>
      </aside>
    </div>
    <div class="action-row">
      <button class="arcade-button ccw-button" :disabled="!playing" aria-label="Rotate counter-clockwise" @click="gameRef?.rotate(-1)"><b class="flip-x">↻</b></button>
      <button class="arcade-button" :disabled="!playing" aria-label="Rotate piece" @click="gameRef?.rotate(1)"><b>↻</b> ROTATE</button>
      <button class="arcade-button drop-button" :disabled="!playing" aria-label="Hard drop" @click="gameRef?.hardDrop()"><b>↓</b> DROP</button>
    </div>
    <p class="control-hint">{{ hint('← → MOVE · ↑/X CW · Z CCW · ↓ SOFT', 'DRAG ←→ MOVE · TAP ROTATE') }}<br><span>{{ hint('SPACE DROP · C HOLD · P/ESC PAUSE · HOLD ESC QUIT', 'FLICK ↓ DROP · DRAG ↓ LOWER · SWIPE ↑ HOLD') }}</span></p>
  </section>
</template>

<script setup lang="ts">
import TetrisGame, { type TetrisState } from './Game.vue'
import { PIECE_SHAPES, SPRINT_TARGET_LINES, ULTRA_DURATION_MS, type PieceType } from './engine'
import { previewCss } from './pixel'
import { stageAt } from './stages'

const { hint } = useInputMode()
const emit = defineEmits<{
  state: [value: TetrisState]
  beat: [clear: boolean, big?: boolean]
  view: [position: { x: number, y: number }]
}>()

const gameRef = ref<InstanceType<typeof TetrisGame> | null>(null)
const playArea = ref<HTMLElement | null>(null)
const cellSize = ref(18)
const tetrisState = ref<TetrisState>({
  phase: 'idle',
  mode: 'classic',
  outcome: 'none',
  score: 0,
  lines: 0,
  linesLeft: SPRINT_TARGET_LINES,
  level: 1,
  stage: 0,
  stageName: stageAt(0).name,
  best: 0,
  sprintBestMs: 0,
  ultraBest: 0,
  elapsedMs: 0,
  remainingMs: ULTRA_DURATION_MS,
  pps: 0,
  next: null,
  nextQueue: [],
  hold: null,
  canHold: true,
  combo: -1,
  b2bCount: 0,
  danger: 0,
  newBest: false,
  levelUpUntil: 0,
})

const playing = computed(() => tetrisState.value.phase === 'playing')
const paused = computed(() => tetrisState.value.phase === 'paused')
const inRun = computed(() => playing.value || paused.value)

const headerEyebrow = computed(() => {
  if (inRun.value) {
    const st = stageAt(tetrisState.value.stage)
    return `STAGE ${st.code} · ${st.name}`
  }
  return 'NEON COAST · CRYSTAL GARDEN'
})

const modeTag = computed(() => {
  if (tetrisState.value.mode === 'sprint') return '40L SPRINT'
  if (tetrisState.value.mode === 'ultra') return '2M ULTRA'
  return 'GROW · BLOOM'
})

function formatShortTime(ms: number, tenths = false): string {
  const clamped = Math.max(0, Math.floor(ms))
  const totalSec = Math.floor(clamped / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  if (!tenths) return base
  return `${base}.${Math.floor((clamped % 1000) / 100)}`
}

const stripLeftLabel = computed(() => tetrisState.value.mode === 'sprint' ? 'TIME' : 'SCORE')
const stripLeftValue = computed(() => {
  if (tetrisState.value.mode === 'sprint') return formatShortTime(tetrisState.value.elapsedMs, true)
  return String(tetrisState.value.score).padStart(6, '0')
})

const stripMidLabel = computed(() => {
  if (tetrisState.value.mode === 'sprint') return 'LEFT'
  if (tetrisState.value.mode === 'ultra') return 'TIME'
  return 'LINES'
})
const stripMidValue = computed(() => {
  if (tetrisState.value.mode === 'sprint') return String(tetrisState.value.linesLeft).padStart(2, '0')
  if (tetrisState.value.mode === 'ultra') return formatShortTime(tetrisState.value.remainingMs, false)
  return String(tetrisState.value.lines).padStart(2, '0')
})
const isUrgent = computed(() => tetrisState.value.mode === 'ultra' && playing.value && tetrisState.value.remainingMs <= 15_000)

const stripRightLabel = computed(() => {
  if (tetrisState.value.mode === 'sprint') return 'PPS'
  if (tetrisState.value.mode === 'ultra') return 'LINES'
  return 'LEVEL'
})
const stripRightValue = computed(() => {
  if (tetrisState.value.mode === 'sprint') return tetrisState.value.pps.toFixed(1)
  if (tetrisState.value.mode === 'ultra') return String(tetrisState.value.lines).padStart(2, '0')
  return String(tetrisState.value.level).padStart(2, '0')
})

const primaryNext = computed<PieceType | null>(() => tetrisState.value.nextQueue[0] ?? tetrisState.value.next)
const upcomingQueue = computed<PieceType[]>(() => tetrisState.value.nextQueue.slice(1, 4))

const streakText = computed(() => {
  if (!playing.value) return ''
  if (tetrisState.value.b2bCount > 0) return `B2B ×${tetrisState.value.b2bCount}`
  if (tetrisState.value.combo >= 1) return `${tetrisState.value.combo}× COMBO`
  return ''
})

const bestLabel = computed(() => tetrisState.value.mode === 'sprint' ? 'FASTEST' : 'BEST')
const bestDisplay = computed(() => {
  if (tetrisState.value.mode === 'sprint') {
    return tetrisState.value.sprintBestMs > 0 ? formatShortTime(tetrisState.value.sprintBestMs, true) : '--:--'
  }
  if (tetrisState.value.mode === 'ultra') return String(tetrisState.value.ultraBest)
  return String(tetrisState.value.best)
})

function onGameState(state: TetrisState) {
  tetrisState.value = state
  emit('state', state)
}

interface PreviewCell { on: boolean; links: number }
const previewCellCache = new Map<PieceType, { cols: number; rows: number; cells: PreviewCell[] }>()

function pieceMeta(piece: PieceType) {
  const cached = previewCellCache.get(piece)
  if (cached) return cached
  const shape = PIECE_SHAPES[piece][0]!
  // Crop to the tight bounding box so every tetromino sits optically centered.
  let minR = shape.length, maxR = -1, minC = shape[0]!.length, maxC = -1
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r]!.length; c++) {
      if (shape[r]![c] === 1) {
        if (r < minR) minR = r
        if (r > maxR) maxR = r
        if (c < minC) minC = c
        if (c > maxC) maxC = c
      }
    }
  }
  const rows = maxR - minR + 1
  const cols = maxC - minC + 1
  const cells: PreviewCell[] = []
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const on = shape[r]?.[c] === 1
      const links = on
        ? ((shape[r - 1]?.[c] ? 1 : 0) | (shape[r]?.[c + 1] ? 2 : 0) |
          (shape[r + 1]?.[c] ? 4 : 0) | (shape[r]?.[c - 1] ? 8 : 0))
        : 0
      cells.push({ on, links })
    }
  }
  const meta = { cols, rows, cells }
  previewCellCache.set(piece, meta)
  return meta
}

function pieceCells(piece: PieceType): PreviewCell[] {
  return pieceMeta(piece).cells
}

function pieceGridStyle(piece: PieceType, px: number) {
  const { cols, rows } = pieceMeta(piece)
  return {
    gridTemplateColumns: `repeat(${cols}, ${px}px)`,
    gridTemplateRows: `repeat(${rows}, ${px}px)`,
  }
}

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    // The layout owns the available space, including safe areas. The well's
    // stone rim (Game.vue) takes about 0.9 of a cell across and down.
    cellSize.value = Math.max(4, Math.min(28, Math.floor(Math.min((entry.contentRect.width - 94) / 10.9, entry.contentRect.height / 20.9))))
  })
  if (playArea.value) observer.observe(playArea.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
/* Neon Shrine's pixel look (2026-09-24): the 5×7 font (--font-pixel) at 8/16/32 px
   and dialog-box panels (dark fill, cyan/pink edge with cut corners), one box pixel = 2 CSS px. */
.tetris-arcade { width: min(100%, 436px); min-height: 0; flex: 1; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto auto; gap: 10px; color: var(--tetris-text); font: 16px/1.25 var(--font-pixel); -webkit-font-smoothing: none; text-shadow: 2px 2px 0 #0b0616; }
.px-panel { background: rgba(11, 6, 22, .88); border: 2px solid #356b75; box-shadow: inset 0 0 0 2px rgba(11, 6, 22, .88), inset 0 4px 0 0 rgba(47, 243, 255, .35), 4px 4px 0 #0b0616aa; clip-path: polygon(2px 0, calc(100% - 2px) 0, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 0 calc(100% - 2px), 0 2px); }
.arcade-header { display: flex; justify-content: space-between; align-items: flex-end; min-height: 44px; }
h2 { max-width: 15ch; margin: 4px 0 0; font: 24px/1.15 var(--font-pixel); color: var(--tetris-pink); text-shadow: 4px 4px 0 #0b0616, 0 0 18px #ff2fa066; }
.arcade-header > .eyebrow { max-width: 10ch; text-align: right; line-height: 1.6; }
.eyebrow { font-size: 8px; color: var(--tetris-text-muted); text-shadow: 1px 1px 0 #0b0616; }
.streak-eyebrow { color: var(--tetris-gold); text-shadow: 1px 1px 0 #0b0616, 0 0 8px rgba(255, 210, 63, .6); }
.score-strip { display: flex; justify-content: space-between; padding: 10px 12px 8px; }
.score-strip div { display: grid; gap: 4px; }
.score-strip span { font-size: 8px; color: var(--tetris-text-muted); text-shadow: 1px 1px 0 #0b0616; }
strong { font-size: 16px; font-weight: normal; color: var(--tetris-accent); font-variant-numeric: tabular-nums; text-shadow: 2px 2px 0 #0b0616, 0 0 8px #2ff3ff55; }
strong.is-urgent { color: var(--tetris-pink); text-shadow: 2px 2px 0 #0b0616, 0 0 10px #ff2fa099; }
.play-area { min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 80px; gap: 10px; }
.game-wrapper { min-height: 0; display: flex; justify-content: center; align-items: center; }
.side-rail { min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.preview-panel { display: grid; justify-items: center; gap: 6px; padding: 8px 4px; }
.preview-panel .eyebrow { font-size: 16px; color: var(--tetris-text); text-shadow: 2px 2px 0 #0b0616; }
.preview-slot { height: 24px; display: flex; align-items: center; justify-content: center; }
.piece-grid { display: grid; gap: 0; }
.piece-grid span { display: block; }
.mini-queue { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 5px; padding-top: 6px; border-top: 2px solid rgba(47, 243, 255, .22); }
.mini-slot { height: 14px; display: flex; align-items: center; justify-content: center; opacity: .82; }
.mini-slot:nth-child(2) { opacity: .66; }
.mini-slot:nth-child(3) { opacity: .52; }
.rail-hint { font-size: 8px; text-shadow: 1px 1px 0 #0b0616; }
.best-panel { display: grid; gap: 4px; text-align: center; }
.best-panel strong { color: var(--tetris-gold); font-size: 16px; text-shadow: 2px 2px 0 #0b0616; }
.arcade-button { min-height: 44px; padding: 8px 10px; border: 2px solid #2ff3ff88; border-radius: 0; background: rgba(11, 6, 22, .9); color: var(--tetris-accent); font: 16px var(--font-pixel); text-shadow: 2px 2px 0 #0b0616; box-shadow: inset 0 -4px 0 #1c1030, 4px 4px 0 #0b0616aa; cursor: pointer; touch-action: manipulation; transition: background-color 120ms, border-color 120ms; }
.arcade-button:focus-visible { outline: 2px solid var(--tetris-accent); outline-offset: 2px; }
@media (hover: hover) { .arcade-button:hover:not(:disabled) { background: #2ff3ff1f; border-color: var(--tetris-accent); } }
.arcade-button:active:not(:disabled) { background: #2ff3ff30; box-shadow: inset 0 4px 0 #1c1030; transform: translateY(2px); }
.arcade-button:disabled { opacity: .38; cursor: default; }
.hold-button { padding: 8px 4px; color: var(--tetris-text); }
.hold-button.px-panel { border: 2px solid var(--tetris-pink); }
.exit-button { margin-top: auto; min-height: 36px; font-size: 8px; color: var(--tetris-text-muted); }
.action-row { display: grid; grid-template-columns: 48px minmax(0, 1.18fr) minmax(0, 1fr); gap: 8px; }
.action-row .arcade-button { padding: 8px 6px; white-space: nowrap; }
.action-row b { margin-right: 4px; font-weight: 400; }
.ccw-button { padding: 8px 4px; }
.ccw-button b { margin-right: 0; }
.flip-x { display: inline-block; transform: scaleX(-1); }
.drop-button { color: var(--tetris-pink); border-color: #ff2fa088; }
.control-hint { background: rgba(11, 6, 22, .8); margin: 0; padding: 6px 4px; text-align: center; font-size: 8px; line-height: 2; color: var(--tetris-text-muted); text-shadow: 1px 1px 0 #0b0616; }
.control-hint span { font-size: 8px; }
@media (max-width: 600px) and (min-height: 481px) { .arcade-header { min-height: 88px; } }
@media (max-height: 700px) {
  .side-rail { gap: 6px; }
  .preview-panel { gap: 4px; padding: 6px 4px; }
  .mini-queue { gap: 4px; padding-top: 4px; }
  .mini-third { display: none; }
  .best-panel { gap: 2px; }
}
@media (min-width: 900px) { .tetris-arcade { height: min(780px, 100%); flex: 0 1 436px; } }
@media (max-height: 480px) {
  .tetris-arcade { gap: 4px; }
  .side-rail { gap: 4px; }
  .preview-panel { gap: 4px; padding: 4px; }
  .preview-panel .eyebrow { font-size: 8px; }
  .mini-third, .best-panel { display: none; }
  .score-strip { padding: 4px 10px; }
  .control-hint { font-size: 8px; }
  h2 { font-size: 24px; }
}
@media (max-height: 480px) and (min-width: 540px) {
  .tetris-arcade { width: min(100%, 720px); display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, .85fr); grid-template-rows: auto auto 1fr auto; gap: 10px 20px; }
  .play-area { grid-column: 1; grid-row: 1 / 5; }
  .arcade-header, .score-strip, .action-row, .control-hint { grid-column: 2; }
  .action-row { align-self: end; }
}
</style>
