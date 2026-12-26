<template>
  <DefaultLanding>
    <template #background>
      <ClientOnly>
        <Breakout
          ref="game"
          @score="(s: number) => score = s"
          @lives="(n: number) => lives = n"
          @level="(n: number) => level = n"
          @paused="(v: boolean) => paused = v"
          @hud="onHud"
          @death="onGameOver"
          @restart="onGameRestart"
          @started="onGameStarted"
        />
      </ClientOnly>
    </template>

    <template #body>
      <SoundToggle />
      <template v-if="gameOver">
        <div class="odyssey-start">
          <h1 class="px-title">GAME OVER</h1>
          <p class="px-hud">SCORE {{ score }} · S{{ hud.sectorNum }} {{ hud.sectorName }}</p>
          <p v-if="hud.maxCombo > 1" class="px-hud px-dim">MAX COMBO {{ hud.maxCombo }} · LEVEL {{ level }}</p>
          <p v-if="score >= highScore && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW HIGH SCORE!</p>
          <p v-else class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
          <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>
          <p class="px-hint px-blink">▶ {{ hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN') }} ◀</p>
        </div>
      </template>

      <template v-else-if="gameStarted && paused">
        <div class="px-box odyssey-card">
          <h1 class="px-title odyssey-paused">PAUSED</h1>
          <p class="px-hud">SCORE {{ score }} · LEVEL {{ level }}</p>
          <p class="px-hud px-dim">S{{ hud.sectorNum }} · {{ hud.sectorName }}</p>
          <button class="px-btn odyssey-btn" type="button" @click="resume">RESUME</button>
          <button class="px-btn odyssey-btn" type="button" @click="quit">QUIT</button>
          <p class="px-hud px-dim">{{ hint('ESC OR P TO RESUME · HOLD ESC TO QUIT', 'RESUME OR QUIT ABOVE') }}</p>
        </div>
      </template>

      <template v-else-if="gameStarted">
        <div class="breakout-hud-live">
          <div class="odyssey-hud-row">
            <span class="px-hud odyssey-score">{{ score }}</span>
            <span class="px-hud odyssey-sector" :style="{ '--px-hud': hud.sectorAccent }">S{{ hud.sectorNum }}</span>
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
          <p class="px-hud odyssey-pills">5 SECTORS · CHAIN BRICKS · PARRY &amp; CURVE</p>
          <p v-if="highScore > 0" class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
          <p class="px-hint px-blink">▶ {{ hint('PRESS ENTER TO START', 'TAP TO START') }} ◀</p>
          <p class="px-hint px-dim odyssey-controls">{{ hint('← → / MOUSE MOVE · SPACE LAUNCH / PARRY · P PAUSE', 'DRAG TO MOVE · TAP TO LAUNCH / PARRY') }}</p>
          <p class="px-hud px-dim odyssey-copy">(C) SLEEPY PRODUCTIONS, 2Q89</p>
        </div>
      </template>
    </template>
  </DefaultLanding>
</template>

<script setup lang="ts">
import DefaultLanding from '~/themes/base/DefaultLanding.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'

/** The game is its own chunk (2026-09-30): the landing is the title screen. */
const Breakout = defineAsyncComponent(() => import('./Breakout.vue'))

interface HudState {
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
}

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
/** This run's world rank, once the Hall of Fame has answered. */
const rank = computed(() => lastSubmission.value?.game === 'breakout' && lastSubmission.value.score === score.value ? lastSubmission.value : null)
const { hint } = useInputMode()

const game = ref<{ togglePause(): void, quitToGameOver(): void } | null>(null)
const score = ref(0)
const lives = ref(3)
const level = ref(1)
const paused = ref(false)
const highScore = ref(0)
const gameOver = ref(false)
const gameStarted = ref(false)
const hud = ref<HudState>({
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
})

onMounted(() => {
  highScore.value = parseInt(localStorage.getItem('breakoutHighScore') || '0', 10)
})

// The game owns the arrow keys and horizontal touch while it runs.
onBeforeUnmount(() => { navigationLocked.value = false })

function pause() { game.value?.togglePause() }
function resume() { game.value?.togglePause() }
function quit() { game.value?.quitToGameOver() }
function onHud(next: HudState) { hud.value = next }

function onGameStarted() {
  gameStarted.value = true
  navigationLocked.value = true
}

function onGameOver() {
  gameOver.value = true
  paused.value = false
  navigationLocked.value = false
  if (score.value > 0) submitScore('breakout', score.value)
  if (score.value > highScore.value) {
    highScore.value = score.value
    localStorage.setItem('breakoutHighScore', String(highScore.value))
  }
}

function onGameRestart() {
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
.landing .odyssey-sub {
  color: #ffd23f;
  margin: 0;
  letter-spacing: 0.2em;
}
.landing .odyssey-review {
  max-width: 28ch;
  margin: 0;
}
.landing .odyssey-pills {
  --px-hud: #3fd8b0;
  margin: 2px 0 0;
}
.landing .odyssey-controls {
  margin-top: 4px;
}
.landing .odyssey-copy {
  margin-top: 4px;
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
    font-size: 40px;
  }
}
</style>
