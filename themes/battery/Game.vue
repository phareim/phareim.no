<template>
  <!-- Night of the Dead Battery: own the page. The canvas is the game (the
    scene, the verb panel and the inventory are drawn on it); the title
    menu, the pause menu (with the Director's Joke Box deed scrapbook) and
    the ending are pixel-font boxes over it. -->
  <div ref="shellRef" class="nb-shell" :class="{ 'nb-touch': isTouch, 'nb-playing': phase === 'playing' }">
    <canvas
      ref="canvasRef"
      class="nb-canvas"
      aria-label="Night of the Dead Battery"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @pointerleave="onPointerLeave"
      @contextmenu.prevent
      @wheel.prevent="onWheel"
    />
    <div ref="probeRef" class="nb-probe" aria-hidden="true" />

    <div v-if="phase === 'title'" class="nb-menu nb-menu--title">
      <h1 class="nb-sr">Night of the Dead Battery</h1>
      <p class="nb-lede">Three friends. One dead battery. A house that doesn't want them to leave.</p>
      <div class="nb-buttons">
        <button v-if="saved" type="button" class="px-btn nb-btn nb-btn--main" @click="continueGame">
          CONTINUE · {{ savedLine }}
        </button>
        <button type="button" class="px-btn nb-btn" :class="{ 'nb-btn--main': !saved }" @click="newGame">
          NEW GAME{{ hint(' — ENTER', '') }}
        </button>
      </div>
      <p v-if="best" class="nb-dim">BEST ESCAPE {{ formatTime(best) }}</p>
    </div>

    <div v-if="phase === 'playing'" class="nb-hud-tools">
      <button type="button" class="px-btn nb-tool-btn" aria-label="Menu" @click="pauseGame">❚❚</button>
      <button type="button" class="px-btn nb-tool-btn" :class="{ 'nb-tool-btn--on': peekActive }" aria-label="Show hotspots" title="Show hotspots (Tab)" @click="flashHotspots">◎</button>
      <button type="button" class="px-btn nb-tool-btn" :class="{ 'nb-tool-btn--hint': hintReady }" aria-label="Ask a friend for a hint" title="Ask a friend for a hint (H)" @click="triggerHint">?</button>
    </div>

    <div v-if="phase === 'paused'" class="nb-menu" role="dialog" aria-label="Paused">
      <div v-if="pauseTab === 'menu'" class="px-box nb-box">
        <p class="nb-head">PAUSED</p>
        <p class="nb-sub">{{ formatTime(playTime) }} · {{ solved }}/{{ SOLVE_COUNT }} PUZZLES · {{ deedsFound }}/{{ DEED_COUNT }} GAGS</p>
        <button type="button" class="px-btn nb-btn nb-btn--main" @click="resumeGame">RESUME{{ hint(' — SPACE', '') }}</button>
        <button type="button" class="px-btn nb-btn nb-btn--gold" @click="openJokeBox">★ JOKE BOX ({{ deedsFound }}/{{ DEED_COUNT }})</button>
        <div class="nb-row">
          <button type="button" class="px-btn nb-btn nb-btn--sm" @click="pauseHint">? HINT</button>
          <button type="button" class="px-btn nb-btn nb-btn--sm" @click="toggleMute">{{ muted ? '♪ OFF' : '♪ ON' }}</button>
        </div>
        <button type="button" class="px-btn nb-btn" @click="quitToTitle">SAVE AND QUIT</button>
        <p class="nb-keys">{{ hint('CLICK: WALK · RIGHT-CLICK: DEFAULT · G P U O L S C T Y: VERBS · 1 2 3: SWITCH · TAB: HOTSPOTS · H: HINT · . SKIP', 'TAP VERB, THEN THING · HOLD: DEFAULT · ◎ HOTSPOTS · ? HINT · TAP FACE TO SWITCH') }}</p>
      </div>

      <div v-else class="px-box nb-box nb-box--deeds">
        <p class="nb-head nb-head--sm">JOKE BOX · {{ deedsFound }}/{{ DEED_COUNT }}</p>
        <p class="nb-rank">{{ pauseRank }}</p>
        <div class="nb-grid" role="list">
          <button
            v-for="d in DEEDS"
            :key="d.id"
            type="button"
            class="nb-tile"
            :class="{ 'nb-tile--got': unlockedSet.has(d.id), 'nb-tile--sel': selectedDeedId === d.id }"
            @click="selectedDeedId = d.id"
          >
            <svg class="nb-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">
              <rect
                v-for="(px, idx) in DEED_PIXELS[d.icon]"
                :key="idx"
                :x="px[0]"
                :y="px[1]"
                :width="px[2]"
                :height="px[3]"
                :fill="unlockedSet.has(d.id) ? px[4] : '#5a4a7a'"
              />
            </svg>
            <span class="nb-tile-name">{{ unlockedSet.has(d.id) ? d.title.toUpperCase() : '???' }}</span>
          </button>
        </div>
        <div v-if="selectedDeed" class="nb-detail">
          <p class="nb-detail-head">{{ unlockedSet.has(selectedDeed.id) ? `★ ${selectedDeed.title.toUpperCase()}` : 'LOCKED SECRET GAG' }}</p>
          <p class="nb-detail-copy">{{ unlockedSet.has(selectedDeed.id) ? selectedDeed.blurb.toUpperCase() : `CLUE: ${selectedDeed.hint.toUpperCase()}` }}</p>
        </div>
        <div class="nb-row">
          <button type="button" class="px-btn nb-btn nb-btn--sm" @click="pauseTab = 'menu'">← BACK</button>
          <button type="button" class="px-btn nb-btn nb-btn--sm nb-btn--main" @click="resumeGame">RESUME</button>
        </div>
      </div>
    </div>

    <div v-if="phase === 'end'" class="nb-menu" role="dialog" aria-label="The end">
      <div v-if="endTab === 'card'" class="px-box nb-box">
        <p class="nb-head">THE END</p>
        <p class="nb-sub">{{ formatTime(endTime) }}<template v-if="newBest"> · NEW BEST!</template> · {{ endDeeds.length }}/{{ DEED_COUNT }} GAGS</p>
        <p class="nb-rank">{{ endRank }}</p>
        <p class="nb-postcard">{{ endPostcard }}</p>
        <div v-if="endDeeds.length" class="nb-deeds">
          <span v-for="d in endDeeds" :key="d.id" class="nb-deed">★ {{ d.title.toUpperCase() }}</span>
        </div>
        <button type="button" class="px-btn nb-btn nb-btn--main" @click="playAgain">PLAY AGAIN</button>
        <div class="nb-row">
          <button type="button" class="px-btn nb-btn nb-btn--sm nb-btn--gold" @click="openEndJokeBox">★ JOKE BOX</button>
          <button type="button" class="px-btn nb-btn nb-btn--sm" @click="toTitle">TITLE</button>
        </div>
      </div>

      <div v-else class="px-box nb-box nb-box--deeds">
        <p class="nb-head nb-head--sm">JOKE BOX · {{ endDeeds.length }}/{{ DEED_COUNT }}</p>
        <p class="nb-rank">{{ endRank }}</p>
        <div class="nb-grid" role="list">
          <button
            v-for="d in DEEDS"
            :key="d.id"
            type="button"
            class="nb-tile"
            :class="{ 'nb-tile--got': endUnlockedSet.has(d.id), 'nb-tile--sel': selectedDeedId === d.id }"
            @click="selectedDeedId = d.id"
          >
            <svg class="nb-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">
              <rect
                v-for="(px, idx) in DEED_PIXELS[d.icon]"
                :key="idx"
                :x="px[0]"
                :y="px[1]"
                :width="px[2]"
                :height="px[3]"
                :fill="endUnlockedSet.has(d.id) ? px[4] : '#5a4a7a'"
              />
            </svg>
            <span class="nb-tile-name">{{ endUnlockedSet.has(d.id) ? d.title.toUpperCase() : '???' }}</span>
          </button>
        </div>
        <div v-if="selectedDeed" class="nb-detail">
          <p class="nb-detail-head">{{ endUnlockedSet.has(selectedDeed.id) ? `★ ${selectedDeed.title.toUpperCase()}` : 'MISSED GAG CLUE' }}</p>
          <p class="nb-detail-copy">{{ endUnlockedSet.has(selectedDeed.id) ? selectedDeed.blurb.toUpperCase() : `CLUE: ${selectedDeed.hint.toUpperCase()}` }}</p>
        </div>
        <div class="nb-row">
          <button type="button" class="px-btn nb-btn nb-btn--sm" @click="endTab = 'card'">← BACK</button>
          <button type="button" class="px-btn nb-btn nb-btn--sm nb-btn--main" @click="playAgain">PLAY AGAIN</button>
        </div>
      </div>
    </div>

    <EscHold :is-active="escActive" :paused="phase === 'paused'" :show-paused="false" label="HOLD ESC: SAVE AND QUIT" @tap="escTap" @hold="quitToTitle" />
  </div>
</template>

<script setup lang="ts">
import EscHold from '../base/EscHold.vue'
import { useSound } from '~/composables/useSound'
import { useGameSave } from '~/composables/useGameSave'
import { createPixelStage, type PixelStage } from '../base/pixel/stage'
import { Game, parseState, stageMin } from './engine/index'
import { CONTENT } from './content/index'
import {
  DEED_COUNT, DEEDS, deedCount, earnedDeeds, endingPostcard, endingRank,
  type DeedDef, type DeedIcon,
} from './content/deeds'
import { createRenderer } from './render/index'
import { drawTitle } from './render/title'
import { createBatteryAudio, type BatteryAudio } from './audio'
import {
  GAME_ID, SOLVE_COUNT, clearLocal, formatTime, readBest, readLocal, solvedCount, writeBest, writeLocal,
  type BatterySave,
} from './progress'
import type { GameEvent } from './types'

type Phase = 'title' | 'playing' | 'paused' | 'end'
type Px = readonly [x: number, y: number, w: number, h: number, fill: string]

/** Crisp 8x8 pixel icons for each secret deed in the Director's Joke Box. */
const DEED_PIXELS: Record<DeedIcon, readonly Px[]> = {
  ears: [
    [1, 1, 2, 4, '#f4ecff'], [5, 2, 2, 3, '#f4ecff'], [6, 1, 2, 1, '#ffd23f'],
    [2, 5, 4, 2, '#c7a6ff'], [3, 6, 2, 1, '#ff7aa2'],
  ],
  mic: [
    [3, 1, 2, 3, '#8fe8ff'], [2, 2, 4, 2, '#c7a6ff'], [3, 4, 2, 2, '#f4ecff'], [2, 6, 4, 1, '#ffd23f'],
  ],
  chalk: [
    [1, 2, 6, 1, '#ffd23f'], [1, 3, 6, 1, '#ff7aa2'], [1, 4, 6, 1, '#7dffb8'], [1, 5, 6, 1, '#ffd23f'],
  ],
  skull: [
    [2, 1, 4, 4, '#f4ecff'], [1, 2, 6, 2, '#f4ecff'], [2, 2, 1, 1, '#120a20'],
    [5, 2, 1, 1, '#120a20'], [2, 5, 1, 2, '#f4ecff'], [4, 5, 1, 2, '#f4ecff'], [5, 5, 1, 2, '#f4ecff'],
  ],
  mouse: [
    [1, 1, 2, 2, '#ffc26b'], [5, 1, 2, 2, '#ffc26b'], [2, 3, 4, 3, '#f4ecff'],
    [3, 4, 1, 1, '#120a20'], [5, 4, 1, 1, '#120a20'], [4, 5, 1, 1, '#ff7aa2'],
  ],
  vinyl: [
    [2, 1, 4, 6, '#c7a6ff'], [1, 2, 6, 4, '#c7a6ff'], [3, 3, 2, 2, '#ffd23f'],
  ],
  tin: [
    [1, 2, 6, 4, '#8fe8ff'], [2, 3, 4, 2, '#1c1030'], [2, 3, 3, 1, '#f4ecff'], [5, 4, 1, 1, '#ffd23f'],
  ],
  emf: [
    [2, 1, 4, 6, '#c7a6ff'], [3, 2, 2, 2, '#7dffb8'], [3, 5, 1, 1, '#ffd23f'], [4, 5, 1, 1, '#ff5c7a'],
  ],
  zap: [
    [4, 0, 2, 2, '#ffd23f'], [3, 2, 3, 2, '#ffd23f'], [2, 4, 4, 1, '#fff4b0'], [3, 5, 2, 3, '#ff9a3d'],
  ],
  ribs: [
    [3, 1, 2, 6, '#f4ecff'], [1, 2, 6, 1, '#ffd23f'], [1, 4, 6, 1, '#ffd23f'], [2, 6, 4, 1, '#c7a6ff'],
  ],
  frame: [
    [1, 1, 6, 1, '#ffd23f'], [1, 6, 6, 1, '#ffd23f'], [1, 1, 1, 6, '#ffd23f'],
    [6, 1, 1, 6, '#ffd23f'], [3, 3, 2, 2, '#7dffb8'],
  ],
  arcade: [
    [2, 1, 4, 6, '#c7a6ff'], [3, 2, 2, 2, '#8fe8ff'], [2, 4, 4, 1, '#ff5c7a'], [3, 5, 2, 2, '#ffd23f'],
  ],
}

const STEP = 1 / 60
const MAX_STEPS = 6
const LONG_PRESS_MS = 450
const PROFILE_EVERY_MS = 20_000

const { navigationLocked } = useTheme()
const { isTouch, hint } = useInputMode()
const sound = useSound()
const muted = computed(() => sound.muted.value)
const profileSave = useGameSave(GAME_ID)

const shellRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const probeRef = ref<HTMLElement | null>(null)
const phase = ref<Phase>('title')
const pauseTab = ref<'menu' | 'deeds'>('menu')
const endTab = ref<'card' | 'deeds'>('card')
const selectedDeedId = ref<string>(DEEDS[0]!.id)
const saved = ref<BatterySave | null>(null)
const best = ref<number | null>(null)
const playTime = ref(0)
const solved = ref(0)
const deedsFound = ref(0)
const unlockedIds = ref<string[]>([])
const endTime = ref(0)
const newBest = ref(false)
const endDeeds = ref<DeedDef[]>([])
const endRank = ref('')
const endPostcard = ref('')
const peekActive = ref(false)
const hintReady = ref(false)

const unlockedSet = computed(() => new Set(unlockedIds.value))
const endUnlockedSet = computed(() => new Set(endDeeds.value.map(d => d.id)))
const pauseRank = computed(() => endingRank(deedsFound.value))
const selectedDeed = computed(() => DEEDS.find(d => d.id === selectedDeedId.value) ?? DEEDS[0]!)

const savedLine = computed(() => {
  const s = saved.value
  if (!s) return ''
  return `${solvedCount(s.state)}/${SOLVE_COUNT} · ${formatTime(s.state.time)}`
})

let game: Game | null = null
let stage: PixelStage | null = null
let renderer = createRenderer()
let audio: BatteryAudio | null = null
let raf = 0
let last = 0
let acc = 0
let titleT = 0
let resizeObserver: ResizeObserver | null = null
let lastProfilePush = 0
let pendingProfile = false
let tabDownAt = 0
let press: { id: number; x: number; y: number; cx: number; cy: number; at: number; timer: ReturnType<typeof setTimeout> | null; long: boolean } | null = null

// ---- canvas coordinates ----

function toLogical(e: PointerEvent): [number, number] | null {
  const canvas = canvasRef.value
  if (!canvas || !stage) return null
  const r = canvas.getBoundingClientRect()
  const dpr = canvas.width / Math.max(1, r.width)
  const W = canvas.width
  const H = canvas.height
  const ox = Math.floor((W - stage.hw * stage.scale) / 2)
  const oy = Math.floor((H - stage.hh * stage.scale) / 2)
  return [((e.clientX - r.left) * dpr - ox) / stage.scale, ((e.clientY - r.top) * dpr - oy) / stage.scale]
}

function onPointerMove(e: PointerEvent) {
  if (phase.value !== 'playing' || !game) return
  if (e.pointerType !== 'mouse') {
    if (press && press.id === e.pointerId && !press.long) {
      if (Math.hypot(e.clientX - press.cx, e.clientY - press.cy) > 10) {
        if (press.timer) clearTimeout(press.timer)
        press.timer = null
      }
    }
    return
  }
  const p = toLogical(e)
  if (p) game.pointerMove(p[0], p[1])
}

function onPointerDown(e: PointerEvent) {
  if (phase.value === 'title') return
  if (phase.value !== 'playing' || !game) return
  ensureAudio()
  const p = toLogical(e)
  if (!p) return
  if (e.pointerType === 'mouse') {
    game.pointerDown(p[0], p[1], e.button === 2 ? 2 : 0)
    return
  }
  // Touch: a tap is a click (with 5-px forgiveness on small hotspots); holding a thing does its default verb.
  if (press?.timer) clearTimeout(press.timer)
  const cur = {
    id: e.pointerId, x: p[0], y: p[1], cx: e.clientX, cy: e.clientY, at: performance.now(),
    timer: null as ReturnType<typeof setTimeout> | null, long: false,
  }
  cur.timer = setTimeout(() => {
    cur.long = true
    cur.timer = null
    game?.pointerDown(cur.x, cur.y, 2, 5)
  }, LONG_PRESS_MS)
  press = cur
  game.pointerMove(p[0], p[1])
}

function onPointerUp(e: PointerEvent) {
  if (!press || press.id !== e.pointerId) return
  const p = press
  press = null
  if (p.timer) clearTimeout(p.timer)
  if (!p.long && game && phase.value === 'playing') game.pointerDown(p.x, p.y, 0, 5)
}

function onPointerCancel() {
  if (press?.timer) clearTimeout(press.timer)
  press = null
}

function onPointerLeave(e: PointerEvent) {
  if (e.pointerType === 'mouse') game?.pointerLeave()
}

// The wheel scrolls the dialogue options, or else the inventory; a
// trackpad's many small deltas add up to one step per 40.
let wheelSum = 0
function onWheel(e: WheelEvent) {
  if (phase.value !== 'playing' || !game) return
  wheelSum += e.deltaMode === 0 ? e.deltaY : e.deltaY * 40
  if (Math.abs(wheelSum) < 40) return
  const dir = wheelSum < 0 ? -1 : 1
  wheelSum = 0
  if (game.choice) game.scrollChoices(dir)
  else if (!game.busy && game.canScroll(dir)) game.invScroll += dir
}

// ---- keys ----

function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
  if (phase.value === 'title') {
    if (!e.repeat && e.key === 'Enter') { e.preventDefault(); if (saved.value) continueGame(); else newGame() }
    return
  }
  if (phase.value === 'paused') {
    if (!e.repeat && (e.key === ' ' || e.key === 'p' || e.key === 'P')) { e.preventDefault(); resumeGame() }
    return
  }
  if (phase.value !== 'playing' || !game) return
  if (e.key === ' ' || e.key === 'p' || e.key === 'P' || e.key === 'F5') {
    e.preventDefault()
    if (!e.repeat) pauseGame()
    return
  }
  if (e.key === 'Escape') return
  if (e.key === 'Tab') {
    e.preventDefault()
    if (!e.repeat) { tabDownAt = performance.now(); game.peek(true) }
    return
  }
  if (e.key.length === 1 || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    if (e.repeat && e.key.toLowerCase() === 'h') return
    game.key(e.key)
  }
}

function onKeyUp(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !game) return
  const held = performance.now() - tabDownAt
  game.peek(false)
  if (held < 260 && phase.value === 'playing') game.flashPeek(2.6)
}

function flashHotspots() {
  if (!game || phase.value !== 'playing') return
  ensureAudio()
  game.flashPeek(2.8)
}

function triggerHint() {
  if (!game || phase.value !== 'playing') return
  ensureAudio()
  game.askHint()
}

function openJokeBox() {
  selectedDeedId.value = unlockedIds.value[0] ?? DEEDS[0]!.id
  pauseTab.value = 'deeds'
}

function openEndJokeBox() {
  selectedDeedId.value = endDeeds.value[0]?.id ?? DEEDS[0]!.id
  endTab.value = 'deeds'
}

function pauseHint() {
  resumeGame()
  triggerHint()
}

// ---- loop ----

function frame(t: number) {
  raf = requestAnimationFrame(frame)
  const dt = last === 0 ? STEP : Math.min((t - last) / 1000, 0.1)
  last = t
  if (!stage) return
  if (phase.value === 'title') {
    titleT += dt
    drawTitle(stage, titleT)
    return
  }
  if (!game) return
  if (phase.value === 'playing') {
    acc += dt
    let n = 0
    while (acc >= STEP && n < MAX_STEPS) {
      game.update(STEP)
      acc -= STEP
      n++
    }
    if (n === MAX_STEPS) acc = 0
    onEvents(game.drain())
    peekActive.value = game.peeking
    hintReady.value = game.hintFriend() !== null
  }
  const hold = press && !press.long && press.timer
    ? { x: press.x, y: press.y, pct: Math.min(1, (performance.now() - press.at) / LONG_PRESS_MS) }
    : null
  renderer.draw(stage, game, { cursor: !isTouch.value && phase.value === 'playing', hold })
}

function onEvents(events: GameEvent[]) {
  for (const e of events) {
    audio?.event(e)
    if (e.t === 'save') saveNow(false)
    if (e.t === 'end') finish()
  }
}

function resize() {
  const canvas = canvasRef.value
  if (!canvas) return
  const r = canvas.getBoundingClientRect()
  const w = Math.max(1, Math.round(r.width))
  const h = Math.max(1, Math.round(r.height))
  if (!stage) stage = createPixelStage(canvas, { bg: '#07040d' })
  // The safe areas as px: a custom property reads back as its unresolved
  // text (max(), env()), so a hidden probe carries them as padding.
  const probe = probeRef.value ? getComputedStyle(probeRef.value) : null
  const safe = parseFloat(probe?.paddingBottom ?? '') || 0
  const safeTop = parseFloat(probe?.paddingTop ?? '') || 0
  const [minW, minH] = stageMin(w, h, safeTop, safe)
  stage.resize(w, h, window.devicePixelRatio || 1, minW, minH)
  game?.resize(stage.vw, stage.vh, Math.ceil(safe / stage.k), Math.ceil(safeTop / stage.k))
}

// ---- saves ----

function saveNow(profileNow: boolean) {
  if (!game || game.ended || game.busy || game.choice) return
  const s = writeLocal(game.s)
  saved.value = s
  pendingProfile = true
  if (profileNow || Date.now() - lastProfilePush > PROFILE_EVERY_MS) pushProfile(s)
}

function pushProfile(s: BatterySave | null = saved.value) {
  if (!s || !pendingProfile) return
  pendingProfile = false
  lastProfilePush = Date.now()
  profileSave.push({ data: s, savedAt: s.savedAt })
}

async function pullProfile() {
  const r = await profileSave.pull()
  if (!r || r === 'offline') return
  if (r.best && (!best.value || r.best < best.value)) { best.value = r.best; writeBest(r.best) }
  const local = readLocal()
  if (r.data && r.savedAt > (local?.savedAt ?? 0)) {
    const raw = r.data as Partial<BatterySave>
    const st = parseState(raw.state, CONTENT)
    if (st && phase.value === 'title') {
      saved.value = writeLocal(st, r.savedAt)
    }
  }
}

// ---- phases ----

function ensureAudio() {
  if (!audio) audio = createBatteryAudio()
  audio.setMuted(sound.muted.value)
  audio.unlock()
}

function startGame(g: Game, fresh: boolean) {
  game = g
  // The dev server exposes the running game for the lab's play-throughs.
  if (import.meta.dev) (window as unknown as { __battery?: Game }).__battery = g
  renderer = createRenderer()
  acc = 0
  last = 0
  pauseTab.value = 'menu'
  endTab.value = 'card'
  phase.value = 'playing'
  navigationLocked.value = true
  ensureAudio()
  audio?.title(false)
  resize()
  if (fresh) g.begin()
  else g.resume()
  ;(document.activeElement as HTMLElement | null)?.blur?.()
}

function newGame() {
  clearLocal()
  if (saved.value) profileSave.push({ data: null, savedAt: Date.now() })
  saved.value = null
  startGame(new Game(CONTENT), true)
}

function playAgain() {
  newGame()
}

function continueGame() {
  const s = saved.value
  const st = s ? parseState(s.state, CONTENT) : null
  if (!st) { newGame(); return }
  startGame(new Game(CONTENT, st), false)
}

function pauseGame() {
  if (phase.value !== 'playing' || !game) return
  playTime.value = game.s.time
  solved.value = solvedCount(game.s)
  const earned = earnedDeeds(game.s)
  deedsFound.value = earned.length
  unlockedIds.value = earned.map(d => d.id)
  pauseTab.value = 'menu'
  game.peek(false)
  phase.value = 'paused'
  audio?.suspend(true)
  saveNow(true)
}

function resumeGame() {
  if (phase.value !== 'paused') return
  pauseTab.value = 'menu'
  phase.value = 'playing'
  last = 0
  acc = 0
  audio?.suspend(false)
}

function quitToTitle() {
  if (game && !game.ended) {
    // A script mid-way can't be saved; the last idle save stands.
    saveNow(true)
    pushProfile()
  }
  toTitle()
}

function toTitle() {
  game = null
  pauseTab.value = 'menu'
  endTab.value = 'card'
  phase.value = 'title'
  navigationLocked.value = false
  audio?.suspend(false)
  audio?.title(true)
  saved.value = readLocal()
  best.value = readBest()
}

function finish() {
  if (!game) return
  const t = game.s.time
  endTime.value = t
  endDeeds.value = earnedDeeds(game.s)
  endRank.value = endingRank(endDeeds.value.length)
  endPostcard.value = endingPostcard(game.s)
  endTab.value = 'card'
  const prev = readBest()
  newBest.value = !prev || t < prev
  writeBest(t)
  best.value = readBest()
  clearLocal()
  saved.value = null
  profileSave.push({ data: null, savedAt: Date.now(), best: Math.round(t), won: true })
  // The credits keep playing behind the box.
  setTimeout(() => {
    if (phase.value === 'playing') { phase.value = 'end'; navigationLocked.value = false }
  }, 400)
}

function escActive() {
  return phase.value === 'playing' || phase.value === 'paused'
}

function escTap() {
  if (phase.value === 'playing') pauseGame()
  else if (phase.value === 'paused') resumeGame()
}

function toggleMute() {
  sound.toggleMute()
  audio?.setMuted(sound.muted.value)
}

function onVisibility() {
  if (document.hidden) {
    if (phase.value === 'playing') pauseGame()
    pushProfile()
  }
}

function onPageHide() {
  if (game && phase.value !== 'title') saveNow(true)
  pushProfile()
}

onMounted(() => {
  saved.value = readLocal()
  best.value = readBest()
  resize()
  resizeObserver = new ResizeObserver(() => resize())
  if (canvasRef.value) resizeObserver.observe(canvasRef.value)
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKeyUp)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onPageHide)
  audio = createBatteryAudio()
  audio.holdRadio()
  raf = requestAnimationFrame(frame)
  void pullProfile()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  resizeObserver?.disconnect()
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keyup', onKeyUp)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('pagehide', onPageHide)
  if (game && phase.value !== 'title') saveNow(true)
  pushProfile()
  audio?.dispose()
  audio = null
  navigationLocked.value = false
})
</script>

<style scoped>
.nb-shell {
  position: relative;
  width: 100%;
  height: var(--app-height, 100dvh);
  overflow: hidden;
  background: #07040d;
  --nb-safe: var(--app-safe-bottom, 0px);
  --nb-safe-top: var(--app-safe-top, 0px);
}
.nb-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  image-rendering: pixelated;
}
.nb-playing:not(.nb-touch) .nb-canvas { cursor: none; }
.nb-probe {
  position: absolute;
  visibility: hidden;
  pointer-events: none;
  padding: var(--nb-safe-top) 0 var(--nb-safe) 0;
}
.nb-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
.nb-menu {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: calc(12px + var(--nb-safe-top)) 12px calc(12px + var(--app-safe-bottom, 0px));
  font-family: var(--font-pixel);
  color: var(--battery-text);
  z-index: 20;
}
.nb-menu--title {
  justify-content: flex-end;
  padding-bottom: calc(40px + var(--app-safe-bottom, 0px));
  background: linear-gradient(to bottom, transparent 55%, rgba(7, 4, 13, 0.75));
}
.nb-lede {
  margin: 0;
  max-width: 34em;
  text-align: center;
  font-size: 16px;
  line-height: 24px;
  color: var(--battery-text-muted);
  text-shadow: 2px 2px 0 #07040d;
}
.nb-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}
.nb-box {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 9px;
  padding: 16px 18px;
  width: min(94vw, 480px);
  max-width: min(94vw, 480px);
  box-sizing: border-box;
  --px-edge: #c7a6ff;
}
.nb-box--deeds {
  gap: 7px;
  padding: 12px 14px;
}
.nb-head {
  margin: 0;
  font-size: 24px;
  line-height: 28px;
  text-align: center;
  color: var(--battery-accent);
}
.nb-head--sm {
  font-size: 16px;
  line-height: 20px;
}
.nb-dim {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  text-align: center;
  color: var(--battery-text-muted);
  text-shadow: 2px 2px 0 #07040d;
}
.nb-sub {
  margin: 0;
  font-size: 8px;
  line-height: 14px;
  text-align: center;
  color: var(--battery-text-muted);
}
.nb-keys {
  margin: 2px 0 0;
  font-size: 8px;
  line-height: 14px;
  text-align: center;
  color: var(--battery-text-subtle);
}
.nb-row {
  display: flex;
  gap: 8px;
}
.nb-row > .nb-btn {
  flex: 1 1 0;
}
.nb-btn {
  font-size: 16px;
  line-height: 20px;
  padding: 7px 12px;
  --px-edge: #c7a6ff;
}
.nb-btn--sm {
  font-size: 8px;
  line-height: 16px;
  padding: 7px 8px;
}
.nb-btn--main { --px-edge: #ffd23f; color: #ffd23f; }
.nb-btn--gold { --px-edge: #ffc26b; color: #fff1b0; }
.nb-rank {
  margin: 0;
  font-size: 8px;
  line-height: 14px;
  text-align: center;
  color: var(--battery-accent);
}
.nb-postcard {
  margin: 0;
  padding: 7px 9px;
  font-size: 8px;
  line-height: 14px;
  text-align: center;
  color: #e8dcff;
  border: 1px solid rgba(199, 166, 255, 0.35);
  background: rgba(28, 16, 48, 0.72);
}
.nb-deeds {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
}
.nb-deed {
  font-size: 8px;
  line-height: 12px;
  padding: 2px 5px;
  border: 1px solid rgba(255, 210, 63, 0.5);
  background: rgba(255, 210, 63, 0.08);
  color: #fff1b0;
}
.nb-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.nb-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 44px;
  padding: 4px 3px;
  border: 1px solid rgba(125, 111, 166, 0.45);
  background: rgba(28, 16, 48, 0.85);
  color: rgba(244, 236, 255, 0.5);
  font-family: var(--font-pixel);
  cursor: pointer;
}
.nb-tile--got {
  border-color: rgba(255, 210, 63, 0.55);
  background: rgba(54, 34, 88, 0.85);
  color: #fff1b0;
}
.nb-tile--sel {
  border-color: #8fe8ff;
  box-shadow: 0 0 0 1px #8fe8ff inset;
}
.nb-icon {
  width: 16px;
  height: 16px;
  flex: none;
  image-rendering: pixelated;
}
.nb-tile-name {
  font-size: 8px;
  line-height: 9px;
  text-align: center;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nb-detail {
  min-height: 50px;
  padding: 6px 8px;
  border: 1px solid rgba(199, 166, 255, 0.4);
  background: rgba(12, 6, 24, 0.86);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}
.nb-detail-head {
  margin: 0;
  font-size: 8px;
  line-height: 12px;
  color: #ffd23f;
}
.nb-detail-copy {
  margin: 0;
  font-size: 8px;
  line-height: 13px;
  color: #f4ecff;
}
.nb-hud-tools {
  position: absolute;
  top: calc(8px + var(--nb-safe-top));
  left: 8px;
  z-index: 10;
  display: flex;
  gap: 6px;
}
.nb-tool-btn {
  font-size: 8px;
  line-height: 16px;
  padding: 2px 8px;
  opacity: 0.58;
  --px-edge: #7d6fa6;
}
.nb-touch .nb-tool-btn {
  padding: 5px 10px;
}
.nb-tool-btn:hover,
.nb-tool-btn:focus-visible,
.nb-tool-btn--on { opacity: 1; --px-edge: #8fe8ff; color: #8fe8ff; }
.nb-tool-btn--hint { opacity: 0.95; --px-edge: #ffd23f; color: #ffd23f; }
</style>
