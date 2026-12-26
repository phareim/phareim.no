<template>
  <DefaultLanding
    :class="{ 'invaders-playing': gameStarted && !gameOver && !paused }"
  >
    <template #background>
      <ClientOnly>
        <Invaders
          ref="game"
          :mode="selectedMode"
          :daily-key="dailyKey"
          @score="(s: number) => score = s"
          @wave="(n: number) => wave = n"
          @lives="(n: number) => lives = n"
          @paused="(v: boolean) => paused = v"
          @select-mode="onSelectMode"
          @stats="onStats"
          @title="onBackToTitle"
          @over="onGameEnded"
          @death="onGameOver"
          @restart="onGameRestart"
          @started="onGameStarted"
        />
      </ClientOnly>
    </template>

    <template #body>
      <SoundToggle />
      <template v-if="gameOver">
        <div class="invaders-over">
          <p class="px-hud invaders-over-kicker">{{ overModeTag }}</p>
          <h1 class="px-title" :class="{ 'invaders-victory': victory }">
            {{ victory ? (activeMode === 'bossRush' ? 'BOSS RUSH CLEAR!' : 'DAILY COMPLETE!') : 'GAME OVER' }}
          </h1>
          <p class="px-hud">SCORE {{ score }} · {{ overProgressLabel }}</p>
          <p v-if="accuracyPct > 0 || maxStreak >= 2 || bossesDefeated > 0" class="px-hud px-dim">
            <template v-if="accuracyPct > 0">ACC {{ accuracyPct }}%</template>
            <template v-if="accuracyPct > 0 && maxStreak >= 2"> · </template>
            <template v-if="maxStreak >= 2">STREAK {{ maxStreak }}</template>
            <template v-if="(accuracyPct > 0 || maxStreak >= 2) && bossesDefeated > 0"> · </template>
            <template v-if="bossesDefeated > 0">BOSSES {{ bossesDefeated }}</template>
          </p>
          <div v-if="earnedMedalList.length > 0" class="invaders-medals" aria-label="Medals earned">
            <span
              v-for="m in earnedMedalList"
              :key="m.id"
              class="px-hud invaders-medal-tag"
              :style="{ '--px-hud': m.color }"
            >* {{ m.label }}<template v-if="m.count > 1"> ×{{ m.count }}</template></span>
          </div>
          <p v-if="isNewHigh && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">{{ newBestLabel }}</p>
          <p v-else class="px-hud px-dim">{{ bestScoreLabel }}</p>
          <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>
          <div class="invaders-over-actions">
            <button class="px-btn invaders-mode-switch" type="button" @click="backToModes">MODES</button>
          </div>
          <button class="px-hint px-blink invaders-cta" type="button" @click="playSelected">
            ▶ {{ hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN') }} ◀
          </button>
        </div>
      </template>

      <template v-else-if="gameStarted && paused">
        <div class="px-box invaders-card">
          <h1 class="px-title invaders-paused">PAUSED</h1>
          <p class="px-hud">{{ modeBadge }} · {{ score }} · W{{ wave }}</p>
          <button class="px-btn invaders-btn" type="button" @click="resume">RESUME</button>
          <button class="px-btn invaders-btn" type="button" @click="quit">QUIT</button>
          <button class="px-btn invaders-btn invaders-btn--dim" type="button" @click="backToModes">MODES</button>
          <p class="px-hud px-dim">{{ hint('ESC OR P TO RESUME · HOLD ESC TO QUIT', 'RESUME OR QUIT ABOVE') }}</p>
        </div>
      </template>

      <template v-else-if="gameStarted">
        <p class="location px-hud invaders-hud-live">
          <template v-if="activeMode === 'daily'">D{{ wave }}/5 · </template>
          <template v-else-if="activeMode === 'bossRush'">BR{{ wave }}/3 · </template>
          {{ score }}<template v-if="activeMode === 'arcade'"> · W{{ wave }}</template> · {{ '▲'.repeat(Math.max(0, lives)) }}
          <button class="px-btn invaders-pause" type="button" aria-label="Pause" @click="pause">II</button>
        </p>
      </template>

      <template v-else>
        <div class="invaders-start">
          <p class="px-hud invaders-over-kicker">1978 · NEON COAST</p>
          <h1 class="px-title invaders-logo">SPACE INVADERS</h1>

          <div class="invaders-modes" role="tablist" aria-label="Game mode">
            <button
              v-for="m in MODE_TABS"
              :key="m.id"
              type="button"
              role="tab"
              :aria-selected="selectedMode === m.id"
              class="px-btn invaders-mode-btn"
              :class="[`invaders-mode-btn--${m.id}`, { 'is-active': selectedMode === m.id }]"
              @click="pickMode(m.id, $event)"
            >{{ m.label }}</button>
          </div>

          <p class="px-hud invaders-mode-meta" :style="{ '--px-hud': activeTabColor }">
            {{ selectedModeSummary }}
          </p>

          <button class="px-hint px-blink invaders-cta" type="button" @click="playSelected">
            ▶ {{ hint('PRESS ENTER TO START', 'TAP TO START') }} ◀
          </button>
          <p class="px-hint px-dim">{{ hint('← → MOVE · HOLD SPACE FIRE · P PAUSE', 'DRAG TO MOVE · HOLD TO FIRE') }}</p>
          <p class="px-hint px-dim invaders-crates">CRATES · RESCUE WINGMAN · MEDALS</p>
        </div>
      </template>
    </template>
  </DefaultLanding>
</template>

<script setup lang="ts">
import DefaultLanding from '~/themes/base/DefaultLanding.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'
import type { GameMode, MedalId, RunStats } from './engine'

/** The game is its own chunk (2026-09-30): the landing is the title screen. */
const Invaders = defineAsyncComponent(() => import('./Invaders.vue'))

const DAILY_WAVES = 5
const BOSS_RUSH_COUNT = 3
const MEDAL_BADGES: Record<MedalId, { label: string; color: string }> = {
  sharpshooter: { label: 'SHARPSHOOTER', color: '#2ff3ff' },
  bunkerGuardian: { label: 'BUNKER GUARDIAN', color: '#3fd8b0' },
  saucerHunter: { label: 'SAUCER HUNTER', color: '#ffd23f' },
  feverMaster: { label: 'FEVER MASTER', color: '#ff2fa0' },
}

function localDateKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const MODE_TABS: readonly { id: GameMode; label: string; color: string }[] = [
  { id: 'arcade', label: 'ARCADE', color: '#2ff3ff' },
  { id: 'daily', label: 'DAILY', color: '#ffd23f' },
  { id: 'bossRush', label: 'BOSS RUSH', color: '#ff2fa0' },
]

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
const { hint } = useInputMode()

const game = ref<{
  togglePause(): void
  quitToGameOver(): void
  startGame(mode?: GameMode, dailyKey?: string): void
  returnToTitle(): void
} | null>(null)

const selectedMode = ref<GameMode>('arcade')
const activeMode = ref<GameMode>('arcade')
const dailyKey = ref('')
const activeDailyKey = ref('')

const score = ref(0)
const wave = ref(1)
const lives = ref(3)
const paused = ref(false)
const victory = ref(false)
const maxStreak = ref(0)
const bossesDefeated = ref(0)
const accuracy = ref(0)
const medals = ref<Record<MedalId, number>>({
  sharpshooter: 0,
  bunkerGuardian: 0,
  saucerHunter: 0,
  feverMaster: 0,
})

const highScore = ref(0)
const dailyBest = ref(0)
const bossRushBest = ref(0)
const isNewHigh = ref(false)
const gameOver = ref(false)
const gameStarted = ref(false)

/** World rank applies strictly to Arcade mode Hall of Fame submissions. */
const rank = computed(() =>
  activeMode.value === 'arcade' &&
  lastSubmission.value?.game === 'invaders' &&
  lastSubmission.value.score === score.value
    ? lastSubmission.value
    : null,
)

const activeTabColor = computed(() => MODE_TABS.find(m => m.id === selectedMode.value)?.color ?? '#2ff3ff')
const accuracyPct = computed(() => Math.round(accuracy.value * 100))

const earnedMedalList = computed(() =>
  (Object.keys(MEDAL_BADGES) as MedalId[])
    .filter(id => (medals.value[id] ?? 0) > 0)
    .map(id => ({ id, label: MEDAL_BADGES[id].label, color: MEDAL_BADGES[id].color, count: medals.value[id] })),
)

const modeBadge = computed(() =>
  activeMode.value === 'daily' ? 'DAILY' : activeMode.value === 'bossRush' ? 'BOSS RUSH' : 'ARCADE',
)

const selectedModeSummary = computed(() => {
  if (selectedMode.value === 'daily') {
    const seedPart = dailyKey.value ? `SEED ${dailyKey.value}` : `${DAILY_WAVES}-WAVE SEED`
    return dailyBest.value > 0 ? `${seedPart} · BEST ${dailyBest.value}` : `${DAILY_WAVES}-WAVE ${seedPart}`
  }
  if (selectedMode.value === 'bossRush') {
    const base = `${BOSS_RUSH_COUNT} DREADNOUGHTS`
    return bossRushBest.value > 0 ? `${base} · BEST ${bossRushBest.value}` : base
  }
  return highScore.value > 0 ? `HALL OF FAME · HIGH ${highScore.value}` : 'ENDLESS · HALL OF FAME'
})

const overModeTag = computed(() => {
  if (activeMode.value === 'daily') return activeDailyKey.value ? `DAILY WAVE · ${activeDailyKey.value}` : 'DAILY WAVE'
  if (activeMode.value === 'bossRush') return 'BOSS RUSH'
  return 'ARCADE · HALL OF FAME'
})

const overProgressLabel = computed(() => {
  if (activeMode.value === 'daily') return `WAVE ${Math.min(wave.value, DAILY_WAVES)}/${DAILY_WAVES}`
  if (activeMode.value === 'bossRush') return `${bossesDefeated.value}/${BOSS_RUSH_COUNT} BOSSES`
  return `WAVE ${wave.value}`
})

const newBestLabel = computed(() => {
  if (activeMode.value === 'daily') return 'NEW DAILY BEST!'
  if (activeMode.value === 'bossRush') return 'NEW RUSH BEST!'
  return 'NEW HIGH SCORE!'
})

const bestScoreLabel = computed(() => {
  if (activeMode.value === 'daily') return `DAILY BEST ${dailyBest.value}`
  if (activeMode.value === 'bossRush') return `RUSH BEST ${bossRushBest.value}`
  return `HIGH SCORE ${highScore.value}`
})

function readStoredInt(key: string): number {
  const v = parseInt(localStorage.getItem(key) || '0', 10)
  return Number.isNaN(v) ? 0 : v
}

onMounted(() => {
  dailyKey.value = localDateKey()
  highScore.value = readStoredInt('invadersHighScore')
  dailyBest.value = readStoredInt(`invadersDailyBest:${dailyKey.value}`)
  bossRushBest.value = readStoredInt('invadersBossRushBest')
})

onBeforeUnmount(() => { navigationLocked.value = false })

function pickMode(mode: GameMode, ev?: MouseEvent) {
  selectedMode.value = mode
  if (ev && ev.detail > 0) {
    ;(ev.currentTarget as HTMLElement | null)?.blur?.()
  }
}

function playSelected() {
  const dk = localDateKey()
  dailyKey.value = dk
  game.value?.startGame(selectedMode.value, dk)
}

function onSelectMode(mode: GameMode) {
  selectedMode.value = mode
}

function pause() { game.value?.togglePause() }
function resume() { game.value?.togglePause() }
function quit() { game.value?.quitToGameOver() }
function backToModes() { game.value?.returnToTitle() }

function onBackToTitle() {
  gameStarted.value = false
  gameOver.value = false
  paused.value = false
  victory.value = false
  isNewHigh.value = false
  navigationLocked.value = false
}

function onStats(s: RunStats) {
  maxStreak.value = s.maxStreak
  bossesDefeated.value = s.bossesDefeated
  accuracy.value = s.accuracy
  medals.value = { ...s.medals }
  victory.value = s.victory
  activeMode.value = s.mode
  activeDailyKey.value = s.dailyKey
}

function onGameStarted() {
  activeMode.value = selectedMode.value
  activeDailyKey.value = dailyKey.value
  gameStarted.value = true
  paused.value = false
  navigationLocked.value = true
}

function onGameEnded() {
  paused.value = false
  navigationLocked.value = false
}

function onGameOver() {
  gameOver.value = true
  paused.value = false
  navigationLocked.value = false

  if (activeMode.value === 'arcade') {
    // Hall of Fame submission is strictly for main ARCADE mode (never 0).
    if (score.value > 0) submitScore('invaders', score.value)
    isNewHigh.value = score.value > highScore.value
    if (isNewHigh.value) {
      highScore.value = score.value
      localStorage.setItem('invadersHighScore', String(highScore.value))
    }
  } else if (activeMode.value === 'daily') {
    const key = `invadersDailyBest:${activeDailyKey.value || dailyKey.value}`
    isNewHigh.value = score.value > dailyBest.value
    if (isNewHigh.value) {
      dailyBest.value = score.value
      localStorage.setItem(key, String(dailyBest.value))
    }
  } else if (activeMode.value === 'bossRush') {
    isNewHigh.value = score.value > bossRushBest.value
    if (isNewHigh.value) {
      bossRushBest.value = score.value
      localStorage.setItem('invadersBossRushBest', String(bossRushBest.value))
    }
  }
}

function onGameRestart() {
  gameOver.value = false
  victory.value = false
  isNewHigh.value = false
  paused.value = false
  maxStreak.value = 0
  bossesDefeated.value = 0
  accuracy.value = 0
  medals.value = { sharpshooter: 0, bunkerGuardian: 0, saucerHunter: 0, feverMaster: 0 }
  navigationLocked.value = true
}
</script>

<style>
/* Text styles: themes/base/pixel/pixel.css (.px-*). */
.invaders-playing .landing-overlay {
  align-items: flex-start;
  padding-top: max(12px, var(--app-safe-top, 0px));
  pointer-events: none;
}

.landing .invaders-hud-live {
  position: absolute;
  top: max(12px, var(--app-safe-top, 0px));
  left: 12px;
  margin: 0;
  text-align: left;
  pointer-events: none;
}
.landing .invaders-pause {
  pointer-events: auto;
  margin-left: 10px;
  padding: 2px 8px;
}

/* Title & game-over stacks stay compact so 375x667 never overflows. */
.landing .invaders-start,
.landing .invaders-over {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
  padding: 0 12px;
}
.landing .invaders-start p,
.landing .invaders-over p {
  margin: 0;
  text-shadow: 2px 2px 0 #0b0616;
}
.landing .invaders-crates {
  text-wrap: balance;
}
@media (min-width: 800px) and (min-height: 620px) {
  .landing .invaders-start { margin-top: 64px; }
}
@media (min-width: 800px) and (min-height: 680px) {
  .landing .invaders-start { margin-top: 124px; }
}
.landing .invaders-over-kicker {
  color: #ffd23f;
  letter-spacing: 0.2em;
}
.landing .invaders-logo {
  color: #ff2fa0;
  text-shadow: 3px 3px 0 #2ff3ff, 6px 6px 0 #0b0616;
  margin: 0;
  font-size: 32px;
}
.landing .invaders-victory {
  color: #ffd23f;
  text-shadow: 3px 3px 0 #ff2fa0, 6px 6px 0 #0b0616;
  font-size: 32px;
}
@media (min-width: 480px) {
  .landing .invaders-logo,
  .landing .invaders-victory { font-size: 48px; }
}
@media (min-width: 800px) {
  .landing .invaders-logo,
  .landing .invaders-victory { font-size: 64px; }
}

/* Mode selector pills: single crisp row on 375x667 & desktop. */
.landing .invaders-modes {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
  pointer-events: auto;
}
.landing .invaders-mode-btn {
  font-size: 16px;
  padding: 6px 9px;
  --px-edge: #7a6a9a;
  color: #b9a8d9;
}
.landing .invaders-mode-btn--arcade.is-active {
  --px-edge: #2ff3ff;
  color: #0b0616;
  background: #2ff3ff;
}
.landing .invaders-mode-btn--daily.is-active {
  --px-edge: #ffd23f;
  color: #0b0616;
  background: #ffd23f;
}
.landing .invaders-mode-btn--bossRush.is-active {
  --px-edge: #ff2fa0;
  color: #0b0616;
  background: #ff2fa0;
}
.landing .invaders-mode-meta {
  font-size: 16px;
  letter-spacing: 0.04em;
}
.landing .invaders-cta {
  background: transparent;
  border: 0;
  padding: 2px 6px;
  margin: 4px 0 0;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}
.landing .invaders-cta:focus-visible {
  outline: 2px solid #2ff3ff;
  outline-offset: 2px;
}
@media (min-width: 480px) {
  .landing .invaders-mode-btn { padding: 7px 12px; }
}

/* Medals earned row on end-of-run screen. */
.landing .invaders-medals {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 12px;
  max-width: 350px;
}
.landing .invaders-medal-tag {
  font-size: 16px;
}
.landing .invaders-over-actions {
  margin-top: 2px;
  pointer-events: auto;
}
.landing .invaders-mode-switch {
  font-size: 16px;
  padding: 5px 10px;
  --px-edge: #b9a8d9;
}

/* Pause card over the frozen playfield. */
.landing .invaders-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  text-align: center;
  pointer-events: auto;
}
.landing .invaders-paused {
  color: #2ff3ff;
  text-shadow: 3px 3px 0 #ff2fa0;
  margin: 0;
}
.landing .invaders-btn {
  min-width: 10em;
}
.landing .invaders-btn--dim {
  --px-edge: #b9a8d9;
}

@media (max-width: 600px) {
  .landing .invaders-hud-live {
    left: 10px;
    max-width: calc(100vw - 88px);
  }
  .landing .invaders-pause {
    margin-left: 6px;
    padding: 2px 6px;
  }
}
@media (max-height: 540px) {
  .landing .invaders-crates { display: none; }
}
</style>
