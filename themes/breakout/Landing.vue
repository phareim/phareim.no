<template>
  <DefaultLanding>
    <template #background>
      <ClientOnly>
        <Breakout
          ref="game"
          :mode="selectedMode"
          :daily-key="dailyKey"
          @score="(s: number) => score = s"
          @lives="(n: number) => lives = n"
          @level="(n: number) => level = n"
          @paused="(v: boolean) => paused = v"
          @hud="onHud"
          @death="onGameOver"
          @restart="onGameRestart"
          @started="onGameStarted"
          @cycle-mode="cycleMode"
          @daily-info="onDailyInfo"
        />
      </ClientOnly>
    </template>

    <template #body>
      <SoundToggle />
      <template v-if="gameOver">
        <div class="odyssey-start">
          <h1 class="px-title" :class="{ 'odyssey-victory': hud.victory }">
            {{ hud.victory ? 'RUSH CLEAR!' : 'GAME OVER' }}
          </h1>
          <p class="px-hud">
            SCORE {{ score }} · {{ hud.stageBadge }} {{ hud.sectorName }}
          </p>

          <div class="px-box px-box--flat odyssey-stats" aria-label="Run statistics">
            <div class="odyssey-stat">
              <span class="odyssey-stat-k">BRICKS</span>
              <span class="odyssey-stat-v">{{ hud.stats.bricksBroken }}</span>
            </div>
            <div class="odyssey-stat">
              <span class="odyssey-stat-k">COMBO</span>
              <span class="odyssey-stat-v">×{{ Math.max(1, hud.stats.maxCombo) }}</span>
            </div>
            <div class="odyssey-stat">
              <span class="odyssey-stat-k">PARRY</span>
              <span class="odyssey-stat-v">{{ hud.stats.parries }}</span>
            </div>
            <div class="odyssey-stat">
              <span class="odyssey-stat-k">{{ runMode === 'rush' ? 'BOSSES' : 'MEDALS' }}</span>
              <span class="odyssey-stat-v">{{ runMode === 'rush' ? `${hud.stats.bossesDefeated}/3` : hud.stats.medals }}</span>
            </div>
          </div>

          <p v-if="isNewBest" class="px-hud px-blink" style="--px-hud: #ffd23f">
            {{ runMode === 'daily' ? 'NEW DAILY BEST!' : runMode === 'rush' ? 'NEW RUSH BEST!' : 'NEW HIGH SCORE!' }}
          </p>
          <p v-else class="px-hud px-dim">
            {{ bestSummaryLine }}
          </p>
          <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>

          <div class="odyssey-modes" role="radiogroup" aria-label="Arcade mode">
            <button
              v-for="m in GAME_MODES"
              :key="m"
              class="px-btn odyssey-mode-btn"
              :class="{ 'is-active': selectedMode === m }"
              :style="{ '--px-edge': MODE_INFO[m].accent }"
              type="button"
              role="radio"
              :aria-checked="selectedMode === m"
              @click="selectMode(m, $event)"
            >{{ MODE_INFO[m].short }}</button>
          </div>

          <button class="px-hint px-blink odyssey-cta" type="button" @click="startNow">
            ▶ {{ playAgainPrompt }} ◀
          </button>
        </div>
      </template>

      <template v-else-if="gameStarted && paused">
        <div class="px-box odyssey-card">
          <h1 class="px-title odyssey-paused">PAUSED</h1>
          <p class="px-hud">SCORE {{ score }} · {{ hud.stageBadge }}</p>
          <p class="px-hud px-dim">{{ hud.sectorName }}</p>
          <button class="px-btn odyssey-btn" type="button" @click="resume">RESUME</button>
          <button class="px-btn odyssey-btn" type="button" @click="quit">QUIT</button>
          <p class="px-hud px-dim">{{ hint('ESC OR P TO RESUME · HOLD ESC TO QUIT', 'RESUME OR QUIT ABOVE') }}</p>
        </div>
      </template>

      <template v-else-if="gameStarted">
        <div class="breakout-hud-live">
          <div class="odyssey-hud-row">
            <span class="px-hud odyssey-score">{{ score }}</span>
            <span class="px-hud odyssey-sector" :style="{ '--px-hud': hud.sectorAccent }">{{ hud.stageBadge }}</span>
            <span class="px-hud odyssey-hearts">{{ '♥'.repeat(Math.max(0, lives)) }}</span>
            <button class="px-btn odyssey-pause" type="button" aria-label="Pause" @click="pause">II</button>
          </div>
          <div class="odyssey-hud-sub">
            <div class="odyssey-fever" :class="{ 'is-hot': hud.feverActive }" aria-hidden="true">
              <div class="odyssey-fever-fill" :style="{ width: `${hud.fever}%` }"></div>
            </div>
            <span v-if="hud.feverActive" class="px-hud odyssey-tag odyssey-tag--gold">FEVER ×{{ hud.mult }}</span>
            <span v-else-if="hud.combo >= 3" class="px-hud odyssey-tag">×{{ hud.mult }} · {{ hud.combo }}</span>
            <span v-for="s in hud.synergies" :key="s.id" class="px-hud odyssey-tag" :style="{ '--px-hud': s.color }">{{ s.name }}</span>
            <span v-for="p in hud.powers" :key="p.id" class="px-hud odyssey-chip" :style="{ '--px-hud': p.color }">{{ p.label }}{{ p.sec ? p.sec : '' }}</span>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="odyssey-start">
          <h1 class="px-title odyssey-logo">SPACE PADDLE</h1>
          <p class="px-hud odyssey-sub">THE ODYSSEY</p>
          <p class="px-hud px-dim odyssey-review">"en syretripp av et spill. David Bowie nikker anerkjennende."<br>GAMER'S DIGEST · 9/10</p>

          <div class="odyssey-modes" role="radiogroup" aria-label="Arcade mode">
            <button
              v-for="m in GAME_MODES"
              :key="m"
              class="px-btn odyssey-mode-btn"
              :class="{ 'is-active': selectedMode === m }"
              :style="{ '--px-edge': MODE_INFO[m].accent }"
              type="button"
              role="radio"
              :aria-checked="selectedMode === m"
              @click="selectMode(m, $event)"
            >{{ MODE_INFO[m].short }}</button>
          </div>

          <p class="px-hud odyssey-mode-meta" :style="{ '--px-hud': MODE_INFO[selectedMode].accent }">
            {{ modeBlurb }}
          </p>

          <button class="px-hint px-blink odyssey-cta" type="button" @click="startNow">
            ▶ {{ hint('PRESS ENTER TO START', 'TAP TO START') }} ◀
          </button>
          <p class="px-hint px-dim odyssey-controls">{{ hint('← → / MOUSE MOVE · SPACE PARRY · P PAUSE', 'DRAG TO MOVE · TAP TO LAUNCH / PARRY') }}</p>
          <p class="px-hud px-dim odyssey-copy">(C) SLEEPY PRODUCTIONS, 2Q89</p>
        </div>
      </template>
    </template>
  </DefaultLanding>
</template>

<script setup lang="ts">
import DefaultLanding from '~/themes/base/DefaultLanding.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'
import type { GameMode } from './engine'

/** The game is its own chunk (2026-09-30): the landing is only the title screen
 * and imports no runtime code from engine.ts or Breakout.vue. */
const Breakout = defineAsyncComponent(() => import('./Breakout.vue'))

const GAME_MODES: readonly GameMode[] = ['odyssey', 'daily', 'rush']
const MODE_INFO: Record<GameMode, { short: string; accent: string }> = {
  odyssey: { short: 'ODYSSEY', accent: '#ff2fa0' },
  daily: { short: 'DAILY', accent: '#2ff3ff' },
  rush: { short: 'RUSH', accent: '#ffd23f' },
}

interface HudStats {
  bricksBroken: number
  parries: number
  medals: number
  sectorsCleared: number
  bossesDefeated: number
  maxCombo: number
  synergiesTriggered: number
}

interface HudState {
  mode: GameMode
  stageBadge: string
  sectorNum: number
  sectorName: string
  sectorAccent: string
  loop: number
  combo: number
  mult: number
  maxCombo: number
  fever: number
  feverActive: boolean
  powers: { id: string; label: string; name: string; color: string; sec: number }[]
  synergies: { id: string; name: string; color: string }[]
  bossActive: boolean
  victory: boolean
  stats: HudStats
}

const DAILY_BEST_KEY = 'breakoutDailyBest'
const RUSH_BEST_KEY = 'breakoutRushBest'

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
const { hint } = useInputMode()

const game = ref<{ togglePause(): void; quitToGameOver(): void; startNow(): void } | null>(null)
const selectedMode = ref<GameMode>('odyssey')
/** Locked at run start so Hall of Fame / local bests always match the mode actually played. */
const runMode = ref<GameMode>('odyssey')
/** Populated in onMounted (never SSR) to guarantee zero hydration warnings across timezones. */
const dailyKey = ref('')
const dailyAnomalies = ref('')

const score = ref(0)
const lives = ref(3)
const level = ref(1)
const paused = ref(false)
const highScore = ref(0)
const dailyBest = ref(0)
const rushBest = ref(0)
const isNewBest = ref(false)
const gameOver = ref(false)
const gameStarted = ref(false)
const hud = ref<HudState>({
  mode: 'odyssey',
  stageBadge: 'S1',
  sectorNum: 1,
  sectorName: 'SUNSET HORIZON',
  sectorAccent: '#ff2fa0',
  loop: 1,
  combo: 0,
  mult: 1,
  maxCombo: 0,
  fever: 0,
  feverActive: false,
  powers: [],
  synergies: [],
  bossActive: false,
  victory: false,
  stats: {
    bricksBroken: 0,
    parries: 0,
    medals: 0,
    sectorsCleared: 0,
    bossesDefeated: 0,
    maxCombo: 0,
    synergiesTriggered: 0,
  },
})

/** World rank applies strictly to Odyssey runs (Hall of Fame campaign). */
const rank = computed(() =>
  runMode.value === 'odyssey' &&
  lastSubmission.value?.game === 'breakout' &&
  lastSubmission.value.score === score.value
    ? lastSubmission.value
    : null,
)

const modeBlurb = computed(() => {
  if (selectedMode.value === 'odyssey') {
    return highScore.value > 0
      ? `10 SECTORS · HALL OF FAME · BEST ${highScore.value}`
      : '10 SECTORS · HALL OF FAME'
  }
  if (selectedMode.value === 'daily') {
    const parts: string[] = []
    if (dailyKey.value) parts.push(dailyKey.value)
    if (dailyAnomalies.value) parts.push(dailyAnomalies.value)
    if (dailyBest.value > 0) parts.push(`BEST ${dailyBest.value}`)
    return parts.length > 0 ? parts.join(' · ') : 'OSLO SEEDED DAILY BOARD'
  }
  return rushBest.value > 0
    ? `3-BOSS GAUNTLET · BEST ${rushBest.value}`
    : 'MK I → ECLIPSE → PRISM CROWN'
})

const bestSummaryLine = computed(() => {
  if (runMode.value === 'daily') return `DAILY BEST ${dailyBest.value}`
  if (runMode.value === 'rush') return `RUSH BEST ${rushBest.value}`
  return `HIGH SCORE ${highScore.value}`
})

const playAgainPrompt = computed(() => {
  if (selectedMode.value !== runMode.value) {
    const label = MODE_INFO[selectedMode.value].short
    return hint(`PRESS ENTER FOR ${label}`, `TAP FOR ${label}`)
  }
  return hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN')
})

function loadDailyBest(key: string): number {
  try {
    const raw = localStorage.getItem(DAILY_BEST_KEY)
    if (!raw) return 0
    const parsed = JSON.parse(raw) as { date?: string; score?: number }
    return parsed.date === key && typeof parsed.score === 'number' ? parsed.score : 0
  } catch {
    return 0
  }
}

function saveDailyBest(key: string, nextScore: number) {
  try {
    localStorage.setItem(DAILY_BEST_KEY, JSON.stringify({ date: key, score: nextScore }))
  } catch {
    // Ignore storage quota / private-mode failures.
  }
}

onMounted(() => {
  highScore.value = parseInt(localStorage.getItem('breakoutHighScore') || '0', 10) || 0
  rushBest.value = parseInt(localStorage.getItem(RUSH_BEST_KEY) || '0', 10) || 0
})

function onDailyInfo(info: { dateKey: string; codename: string; anomalyLabel: string }) {
  dailyKey.value = info.dateKey
  dailyAnomalies.value = info.anomalyLabel
  dailyBest.value = loadDailyBest(info.dateKey)
}

// The game owns the arrow keys and horizontal touch while it runs.
onBeforeUnmount(() => { navigationLocked.value = false })

function selectMode(mode: GameMode, event?: MouseEvent) {
  selectedMode.value = mode
  // Blur pointer-clicked pill so pressing Enter right after starts the run immediately.
  if (event && event.detail > 0) {
    (event.currentTarget as HTMLElement | null)?.blur()
  }
}

function cycleMode(delta: number) {
  const idx = GAME_MODES.indexOf(selectedMode.value)
  const next = (idx + delta + GAME_MODES.length) % GAME_MODES.length
  selectedMode.value = GAME_MODES[next]!
}

function startNow() { game.value?.startNow() }
function pause() { game.value?.togglePause() }
function resume() { game.value?.togglePause() }
function quit() { game.value?.quitToGameOver() }
function onHud(next: HudState) { hud.value = next }

function onGameStarted() {
  runMode.value = selectedMode.value
  isNewBest.value = false
  gameStarted.value = true
  navigationLocked.value = true
}

function onGameOver() {
  gameOver.value = true
  paused.value = false
  navigationLocked.value = false
  if (runMode.value === 'odyssey') {
    // ONLY Odyssey submits to the Hall of Fame!
    if (score.value > 0) submitScore('breakout', score.value)
    if (score.value > highScore.value) {
      highScore.value = score.value
      isNewBest.value = true
      localStorage.setItem('breakoutHighScore', String(highScore.value))
    }
  } else if (runMode.value === 'daily') {
    if (dailyKey.value && score.value > dailyBest.value) {
      dailyBest.value = score.value
      isNewBest.value = true
      saveDailyBest(dailyKey.value, score.value)
    }
  } else if (runMode.value === 'rush') {
    if (score.value > rushBest.value) {
      rushBest.value = score.value
      isNewBest.value = true
      localStorage.setItem(RUSH_BEST_KEY, String(rushBest.value))
    }
  }
}

function onGameRestart() {
  runMode.value = selectedMode.value
  isNewBest.value = false
  gameOver.value = false
  paused.value = false
  navigationLocked.value = true
}
</script>

<style>
/* Text styles: themes/base/pixel/pixel.css (.px-*). Hard pixel shadows only, no glows. */

/* During a run the HUD sits in the top-left corner, clear of the radio widget
   on the right and clear of the brick top line below on both desktop and 375x667. */
.landing .breakout-hud-live {
  position: absolute;
  top: max(12px, var(--app-safe-top, 0px));
  left: 14px;
  right: min(calc(60vw + 24px), 364px);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  pointer-events: none;
  text-align: left;
}

.landing .odyssey-hud-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.landing .odyssey-hud-row .px-hud {
  margin: 0;
}

.landing .odyssey-hearts {
  --px-hud: #ff2fa0;
}

.landing .odyssey-hud-sub {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.landing .odyssey-hud-sub .px-hud {
  margin: 0;
  font-size: 16px;
  line-height: 1;
}

.landing .odyssey-fever {
  width: 72px;
  height: 8px;
  background: rgba(11, 6, 22, 0.85);
  box-shadow:
    0 -2px 0 0 #7a6a9a,
    0 2px 0 0 #7a6a9a,
    -2px 0 0 0 #7a6a9a,
    2px 0 0 0 #7a6a9a;
  overflow: hidden;
}

.landing .odyssey-fever.is-hot {
  box-shadow:
    0 -2px 0 0 #ffd23f,
    0 2px 0 0 #ffd23f,
    -2px 0 0 0 #ffd23f,
    2px 0 0 0 #ffd23f;
}

.landing .odyssey-fever-fill {
  height: 100%;
  background: linear-gradient(90deg, #ff2fa0, #ffd23f);
  transition: width 80ms linear;
}

.landing .odyssey-tag {
  --px-hud: #ff8a3d;
}

.landing .odyssey-tag--gold {
  --px-hud: #ffd23f;
}

.landing .odyssey-chip {
  opacity: 0.95;
}

/* The touch pause button sits in the HUD line, so it never meets the paddle. */
.landing .odyssey-pause {
  pointer-events: auto;
  padding: 2px 8px;
}

/* The title screen: the logo in pink with a cyan hard shadow, like a 1989 box. */
.landing .odyssey-start {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}
.landing .odyssey-logo {
  color: #ff2fa0;
  text-shadow: 3px 3px 0 #2ff3ff, 6px 6px 0 #0b0616;
  margin: 0;
}
.landing .odyssey-victory {
  --px-title: #ffd23f;
  color: #ffd23f;
  text-shadow: 3px 3px 0 #ff2fa0, 6px 6px 0 #0b0616;
}
.landing .odyssey-sub {
  color: #ffd23f;
  margin: 0;
  letter-spacing: 0.2em;
}
.landing .odyssey-review {
  max-width: 28ch;
  margin: 0;
}

/* Compact 3-mode selector bar: fits one clean row on 375px and desktop. */
.landing .odyssey-modes {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 2px;
}
.landing .odyssey-mode-btn {
  padding: 5px 10px;
  font-size: 16px;
  opacity: 0.72;
}
.landing .odyssey-mode-btn.is-active {
  opacity: 1;
  color: #0b0616;
  background: var(--px-edge);
}
.landing .odyssey-mode-meta {
  margin: 0;
  max-width: 34ch;
}

/* Clickable start / play-again CTA styled identically to .px-hint. */
.landing .odyssey-cta {
  background: transparent;
  border: 0;
  padding: 2px 6px;
  cursor: pointer;
  margin-top: 4px;
  -webkit-tap-highlight-color: transparent;
}
.landing .odyssey-cta:focus-visible {
  outline: 2px solid #2ff3ff;
  outline-offset: 2px;
}

/* Clean Game Over / Victory run stats ribbon. */
.landing .odyssey-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(60px, auto));
  gap: 10px;
  padding: 8px 14px;
  margin: 2px 0;
  --px-edge: #2ff3ff;
}
.landing .odyssey-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.landing .odyssey-stat-k {
  font-size: 12px;
  line-height: 1;
  color: #b9a8d9;
}
.landing .odyssey-stat-v {
  font-size: 16px;
  line-height: 1.1;
  color: #ffd23f;
  text-shadow: 2px 2px 0 #0b0616;
}

.landing .odyssey-controls {
  margin-top: 2px;
}
.landing .odyssey-copy {
  margin-top: 2px;
}
/* The start text sits over the sun: a hard dark shadow keeps it readable. */
.landing .odyssey-start p {
  text-shadow: 2px 2px 0 #0b0616;
}

/* The pause card: a dialog box over the frozen field. */
.landing .odyssey-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px 22px;
  text-align: center;
}
.landing .odyssey-paused {
  color: #2ff3ff;
  text-shadow: 3px 3px 0 #ff2fa0;
  margin: 0;
}
.landing .odyssey-btn {
  min-width: 10em;
}

@media (max-width: 480px) {
  .landing .breakout-hud-live {
    left: 10px;
    right: 100px;
    gap: 4px;
  }
  .landing .odyssey-hud-row {
    gap: 8px;
  }
  .landing .odyssey-fever {
    width: 56px;
  }
  .landing .odyssey-start {
    gap: 6px;
  }
  .landing .odyssey-logo {
    font-size: 36px;
  }
  .landing .odyssey-modes {
    gap: 6px;
  }
  .landing .odyssey-mode-btn {
    padding: 4px 8px;
    font-size: 14px;
  }
  .landing .odyssey-mode-meta,
  .landing .odyssey-controls,
  .landing .odyssey-review,
  .landing .odyssey-copy {
    font-size: 14px;
  }
  .landing .odyssey-stats {
    gap: 8px;
    padding: 6px 10px;
  }
}
</style>
