<template>
  <DefaultLanding
    :class="{ 'invaders-playing': gameStarted && !gameOver && !paused }"
  >
    <template #background>
      <ClientOnly>
        <Invaders
          ref="game"
          @score="(s: number) => score = s"
          @wave="(n: number) => wave = n"
          @lives="(n: number) => lives = n"
          @paused="(v: boolean) => paused = v"
          @stats="onStats"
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
          <h1 class="px-title">GAME OVER</h1>
          <p class="px-hud">SCORE {{ score }} · WAVE {{ wave }}</p>
          <p v-if="maxStreak >= 2 || bossesDefeated > 0" class="px-hud px-dim">
            <template v-if="maxStreak >= 2">BEST STREAK {{ maxStreak }}</template>
            <template v-if="maxStreak >= 2 && bossesDefeated > 0"> · </template>
            <template v-if="bossesDefeated > 0">BOSSES {{ bossesDefeated }}</template>
          </p>
          <p v-if="isNewHigh && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW HIGH SCORE!</p>
          <p v-else class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
          <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>
          <p class="px-hint px-blink">▶ {{ hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN') }} ◀</p>
        </div>
      </template>

      <template v-else-if="gameStarted && paused">
        <div class="px-box invaders-card">
          <h1 class="px-title invaders-paused">PAUSED</h1>
          <p class="px-hud">SCORE {{ score }} · WAVE {{ wave }}</p>
          <button class="px-btn invaders-btn" type="button" @click="resume">RESUME</button>
          <button class="px-btn invaders-btn" type="button" @click="quit">QUIT</button>
          <p class="px-hud px-dim">{{ hint('ESC OR P TO RESUME · HOLD ESC TO QUIT', 'RESUME OR QUIT ABOVE') }}</p>
        </div>
      </template>

      <template v-else-if="gameStarted">
        <p class="location px-hud invaders-hud-live">
          {{ score }} · W{{ wave }} · {{ '▲'.repeat(Math.max(0, lives)) }}
          <button class="px-btn invaders-pause" type="button" aria-label="Pause" @click="pause">II</button>
        </p>
      </template>

      <template v-else>
        <div class="invaders-start">
          <p class="px-hud invaders-over-kicker">1978 · NEON COAST</p>
          <h1 class="px-title invaders-logo">SPACE INVADERS</h1>
          <p v-if="highScore > 0" class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
          <p class="px-hint px-blink">▶ {{ hint('PRESS ENTER TO START', 'TAP TO START') }} ◀</p>
          <p class="px-hint px-dim">{{ hint('← → / A-D MOVE · HOLD SPACE FIRE · P PAUSE', 'DRAG TO MOVE · HOLD TO FIRE') }}</p>
          <p class="px-hint px-dim invaders-crates">CRATES · P&nbsp;RAIL · S&nbsp;SPREAD · R&nbsp;RAPID · B&nbsp;BLAST · +&nbsp;REPAIR</p>
        </div>
      </template>
    </template>
  </DefaultLanding>
</template>

<script setup lang="ts">
import DefaultLanding from '~/themes/base/DefaultLanding.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'

/** The game is its own chunk (2026-09-30): the landing is the title screen. */
const Invaders = defineAsyncComponent(() => import('./Invaders.vue'))

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
/** This run's world rank, once the Hall of Fame has answered. */
const rank = computed(() => lastSubmission.value?.game === 'invaders' && lastSubmission.value.score === score.value ? lastSubmission.value : null)
const { hint } = useInputMode()

const game = ref<{ togglePause(): void; quitToGameOver(): void } | null>(null)
const score = ref(0)
const wave = ref(1)
const lives = ref(3)
const paused = ref(false)
const maxStreak = ref(0)
const bossesDefeated = ref(0)
const highScore = ref(0)
const isNewHigh = ref(false)
const gameOver = ref(false)
const gameStarted = ref(false)

onMounted(() => {
  const v = parseInt(localStorage.getItem('invadersHighScore') || '0', 10)
  highScore.value = Number.isNaN(v) ? 0 : v
})

// The game owns the arrow keys and horizontal touch while it runs.
onBeforeUnmount(() => { navigationLocked.value = false })

function pause() { game.value?.togglePause() }
function resume() { game.value?.togglePause() }
function quit() { game.value?.quitToGameOver() }

function onStats(s: { maxStreak: number; bossesDefeated: number }) {
  maxStreak.value = s.maxStreak
  bossesDefeated.value = s.bossesDefeated
}

function onGameStarted() {
  gameStarted.value = true
  paused.value = false
  navigationLocked.value = true
}

// 'over' fires the moment the run ends; 'death' ~0.9 s later, after the explosion.
function onGameEnded() {
  paused.value = false
  navigationLocked.value = false
}

function onGameOver() {
  gameOver.value = true
  paused.value = false
  navigationLocked.value = false
  if (score.value > 0) submitScore('invaders', score.value)
  isNewHigh.value = score.value > highScore.value
  if (isNewHigh.value) {
    highScore.value = score.value
    localStorage.setItem('invadersHighScore', String(highScore.value))
  }
}

function onGameRestart() {
  gameOver.value = false
  isNewHigh.value = false
  paused.value = false
  maxStreak.value = 0
  bossesDefeated.value = 0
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
  .landing .invaders-start { margin-top: 48px; }
}
@media (min-width: 800px) and (min-height: 680px) {
  .landing .invaders-start { margin-top: 96px; }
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
@media (min-width: 480px) {
  .landing .invaders-logo { font-size: 48px; }
}
@media (min-width: 800px) {
  .landing .invaders-logo { font-size: 64px; }
}

/* Pause card over the frozen playfield. */
.landing .invaders-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 18px 22px;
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
</style>
