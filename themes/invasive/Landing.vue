<template>
  <DefaultLanding :class="{ 'invasive-playing': gameStarted && !gameOver }">
    <template #background>
      <ClientOnly>
        <Game
          ref="game"
          :mode="selectedMode"
          :daily-date-key="dailyInfo?.dateKey ?? ''"
          @score="(s: number) => score = s"
          @layer="onLayer"
          @combo="onCombo"
          @stats="onStats"
          @daily-info="onDailyInfo"
          @hint="(t: string) => hintText = t"
          @paused="onPaused"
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
        <div class="invasive-over-wrap">
          <h1 class="px-title" :class="activeMode === 'daily' && runStats.dailyCleared ? 'invasive-cleared' : 'invasive-dark'">
            {{ activeMode === 'daily' && runStats.dailyCleared ? 'SPECIMEN DISSECTED' : 'THE TOWN IS DARK' }}
          </h1>
          <p v-if="activeMode === 'daily'" class="px-hud">
            SCORE {{ score }} · {{ runStats.dailyLatinName || dailyInfo?.latinName || 'DAILY SPECIMEN' }}
          </p>
          <p v-else class="px-hud">SCORE {{ score }} · L{{ layer }} {{ species }}</p>
          <p v-if="activeMode === 'daily'" class="px-hud" :style="runStats.dailyParMet ? '--px-hud: #ffd23f' : undefined">
            PAR CUT {{ runStats.dailyParCut }} · {{ runStats.dailyParMet ? 'PAR MET! (+500)' : `BEST ${runStats.bestCut}` }}
          </p>
          <p v-if="runStats.bestCut > 0 || runStats.heartsKilled > 0" class="px-hud px-dim invasive-stats">
            BEST CUT {{ runStats.bestCut }} · MAX X{{ Math.max(1, runStats.maxCombo) }} · HEARTS {{ runStats.heartsKilled }}
          </p>
          <div v-if="earnedMedals.length" class="invasive-medals" aria-label="Surgical medals earned">
            <span v-for="m in earnedMedals" :key="m.id" class="px-text invasive-medal-chip">
              * {{ m.short }}{{ m.count > 1 ? ` ×${m.count}` : '' }}
            </span>
          </div>
          <template v-if="activeMode === 'invasion'">
            <p v-if="isNewHigh && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW HIGH SCORE!</p>
            <p v-else class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
            <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>
          </template>
          <template v-else>
            <p v-if="isNewDailyBest && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW DAILY BEST!</p>
            <p v-else-if="dailyBest" class="px-hud px-dim">TODAY BEST {{ dailyBest.score }} · PAR {{ dailyBest.parMet ? 'MET!' : runStats.dailyParCut }}</p>
          </template>
          <div class="invasive-modes invasive-modes--over">
            <button
              class="px-btn invasive-mode-btn"
              :class="{ 'is-active': selectedMode === 'invasion' }"
              type="button"
              @click="selectMode('invasion', $event)"
            >
              INVASION
            </button>
            <button
              class="px-btn invasive-mode-btn"
              :class="{ 'is-active': selectedMode === 'daily' }"
              type="button"
              @click="selectMode('daily', $event)"
            >
              DAILY SPECIMEN
            </button>
          </div>
          <button class="invasive-start-btn px-hint px-blink" type="button" @click="startSelected">
            ▶ {{ hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN') }} ◀
          </button>
        </div>
      </template>

      <template v-else-if="gameStarted && paused">
        <div class="px-box invasive-card" :class="{ 'invasive-card--guide': showFieldGuide }">
          <template v-if="!showFieldGuide">
            <h1 class="px-title invasive-paused">PAUSED</h1>
            <p v-if="activeMode === 'daily'" class="px-hud">
              SCORE {{ score }} · {{ runStats.dailyLatinName || dailyInfo?.latinName }}
            </p>
            <p v-else class="px-hud">SCORE {{ score }} · L{{ layer }} {{ bossTitle || species }}</p>
            <p v-if="runStats.bestCut > 0 || activeMode === 'daily'" class="px-hud px-dim">
              BEST CUT {{ runStats.bestCut }} · MAX X{{ Math.max(1, runStats.maxCombo) }}
              <template v-if="activeMode === 'daily'"> · PAR {{ runStats.dailyParCut }}{{ runStats.dailyParMet ? ' *' : '' }}</template>
            </p>
            <div v-if="earnedMedals.length" class="invasive-medals">
              <span v-for="m in earnedMedals" :key="m.id" class="px-text invasive-medal-chip">
                * {{ m.short }}{{ m.count > 1 ? ` ×${m.count}` : '' }}
              </span>
            </div>
            <button class="px-btn invasive-btn" type="button" @click="resume">RESUME</button>
            <button class="px-btn invasive-btn invasive-btn--gold" type="button" @click="showFieldGuide = true">FIELD GUIDE</button>
            <button class="px-btn invasive-btn" type="button" @click="quit">QUIT</button>
            <p class="px-hud px-dim">{{ hint('ESC OR P TO RESUME · HOLD ESC TO QUIT', 'RESUME OR QUIT ABOVE') }}</p>
          </template>

          <template v-else>
            <h1 class="px-title invasive-paused invasive-guide-title">FIELD GUIDE</h1>
            <p class="px-text invasive-guide-intel">{{ activeSpecimenIntel }}</p>
            <ul class="invasive-guide-list" aria-label="Living tissue legend">
              <li v-for="organ in ORGAN_GUIDE" :key="organ.name" class="invasive-guide-row">
                <span class="invasive-swatch" :class="`is-${organ.tone}`" aria-hidden="true" />
                <span class="px-text invasive-organ-name">{{ organ.name }}</span>
                <span class="px-text invasive-organ-desc">{{ organ.desc }}</span>
              </li>
            </ul>
            <p class="px-text invasive-guide-medals">MEDALS: AMPUTATION · CASCADE · HEARTSTRIKE · NO-MISS</p>
            <button class="px-btn invasive-btn" type="button" @click="showFieldGuide = false">BACK</button>
          </template>
        </div>
      </template>

      <template v-else-if="gameStarted">
        <div class="invasive-hud-live">
          <p class="px-hud invasive-hud-row">
            <template v-if="activeMode === 'daily'">
              <span>{{ score }} · DAILY</span>
              <span class="invasive-par-tag" :class="{ 'is-met': runStats.dailyParMet }">
                PAR {{ runStats.dailyParCut || dailyInfo?.parCut || '-' }}{{ runStats.dailyParMet ? ' *' : '' }}
              </span>
            </template>
            <template v-else>
              <span>{{ score }} · L{{ layer }} {{ species }}</span>
              <span v-if="isBoss" class="invasive-boss-tag">APEX</span>
            </template>
            <button class="px-btn invasive-pause" type="button" aria-label="Pause" @click="pause">II</button>
          </p>
          <div v-if="combo >= 2" class="invasive-combo" :class="{ 'is-hot': combo >= 4 }">
            <span class="px-hud">CUT X{{ combo }}</span>
            <span class="invasive-combo-bar" aria-hidden="true">
              <span class="invasive-combo-fill" :style="{ transform: `scaleX(${comboRatio})` }" />
            </span>
          </div>
          <p v-if="hintText" class="px-hud invasive-tip">{{ hintText }}</p>
        </div>
      </template>

      <template v-else>
        <div class="invasive-start">
          <p class="px-hud invasive-over">INVADERS · MARK II</p>
          <h1 class="px-title invasive-logo">INVASIVE</h1>
          <p class="px-hud invasive-line">THEY STOPPED COMING IN ROWS.<br>NOW THE SKY IS ONE OF THEM.</p>

          <div class="invasive-modes" role="tablist" aria-label="Game mode">
            <button
              class="px-btn invasive-mode-btn"
              :class="{ 'is-active': selectedMode === 'invasion' }"
              type="button"
              role="tab"
              :aria-selected="selectedMode === 'invasion'"
              @click="selectMode('invasion', $event)"
            >
              INVASION
            </button>
            <button
              class="px-btn invasive-mode-btn"
              :class="{ 'is-active': selectedMode === 'daily' }"
              type="button"
              role="tab"
              :aria-selected="selectedMode === 'daily'"
              @click="selectMode('daily', $event)"
            >
              DAILY SPECIMEN
            </button>
          </div>

          <div v-if="selectedMode === 'daily'" class="px-box px-box--gold invasive-daily-card">
            <template v-if="dailyInfo">
              <p class="px-hud invasive-latin">{{ dailyInfo.latinName }}</p>
              <p class="px-text invasive-daily-meta">{{ dailyInfo.trait }} · PAR CUT {{ dailyInfo.parCut }}</p>
              <p v-if="dailyBest" class="px-text invasive-daily-best">
                BEST {{ dailyBest.score }} · {{ dailyBest.cleared ? 'DISSECTED' : `CUT ${dailyBest.bestCut}` }}{{ dailyBest.parMet ? ' · PAR *' : '' }}
              </p>
              <p v-else class="px-text invasive-daily-best">OSLO DAILY · {{ dailyInfo.dateKey }}</p>
            </template>
            <p v-else class="px-text invasive-daily-meta">SEEDING TODAY'S SPECIMEN...</p>
          </div>
          <div v-else class="invasive-mode-meta">
            <p v-if="highScore > 0" class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
            <p class="px-text invasive-boss-line">3 APEX BOSSES · MITOSIS · NAUTILUS · OVERMIND</p>
          </div>

          <button class="invasive-start-btn px-hint px-blink" type="button" @click="startSelected">
            ▶ {{ hint(selectedMode === 'daily' ? 'PRESS ENTER TO DISSECT' : 'PRESS ENTER TO START', selectedMode === 'daily' ? 'TAP TO DISSECT' : 'TAP TO START') }} ◀
          </button>
          <p class="px-hint px-dim invasive-rules">CUT A TENDRIL: ALL BELOW IT DIES<br>THE LANCE KILLS THE HEART</p>
          <p class="px-hint px-dim">{{ hint('← → MOVE · SPACE FIRE · P PAUSE', 'DRAG TO MOVE · TOUCH TO FIRE') }}</p>
        </div>
      </template>
    </template>
  </DefaultLanding>
</template>

<script setup lang="ts">
import DefaultLanding from '~/themes/base/DefaultLanding.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'
import type { BossKind, GameMode, MedalId } from './engine'

interface DailyInfo {
  dateKey: string
  latinName: string
  trait: string
  parCut: number
}

interface DailyBest {
  date: string
  score: number
  bestCut: number
  cleared: boolean
  parMet: boolean
}

interface RunStats {
  bestCut: number
  maxCombo: number
  heartsKilled: number
  totalSevered: number
  medals: Record<MedalId, number>
  dailyCleared: boolean
  dailyParMet: boolean
  dailyParCut: number
  dailyLatinName: string
  dailyTrait: string
}

const ORGAN_GUIDE = [
  { name: 'ARTERY', tone: 'artery', desc: '2× GOLD · CALMS BPM · +LANCE' },
  { name: 'CHITIN', tone: 'chitin', desc: '3 HP ARMOR · CUT ABOVE IT' },
  { name: 'SYNAPSE', tone: 'synapse', desc: 'ARC ZAPS NEARBY TENDRILS' },
  { name: 'REGEN', tone: 'regen', desc: 'REGROWS BELOW · CUT ABOVE' },
  { name: 'POD', tone: 'pod', desc: 'SWELLS & DROPS SNARE SPORES' },
  { name: 'ROOT', tone: 'root', desc: 'DRAINS WINDOWS · 2 HITS' },
] as const

const MEDAL_LABELS: Record<MedalId, string> = {
  clean_amputation: 'CLEAN AMPUTATION',
  cascade_surgeon: 'CASCADE SURGEON',
  heartstrike: 'HEARTSTRIKE',
  no_miss_layer: 'NO-MISS LAYER',
}

function emptyStats(): RunStats {
  return {
    bestCut: 0,
    maxCombo: 0,
    heartsKilled: 0,
    totalSevered: 0,
    medals: { clean_amputation: 0, cascade_surgeon: 0, heartstrike: 0, no_miss_layer: 0 },
    dailyCleared: false,
    dailyParMet: false,
    dailyParCut: 0,
    dailyLatinName: '',
    dailyTrait: '',
  }
}

/** The game is its own chunk: the landing is the title screen. */
const Game = defineAsyncComponent(() => import('./Game.vue'))

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
/** This run's world rank, once the Hall of Fame has answered (Invasion mode only). */
const rank = computed(() =>
  activeMode.value === 'invasion' && lastSubmission.value?.game === 'invasive' && lastSubmission.value.score === score.value
    ? lastSubmission.value
    : null,
)
const { hint } = useInputMode()

const game = ref<{ togglePause(): void, quitToGameOver(): void, startGame(mode?: GameMode): void } | null>(null)
const selectedMode = ref<GameMode>('invasion')
const activeMode = ref<GameMode>('invasion')
const dailyInfo = ref<DailyInfo | null>(null)
const dailyBest = ref<DailyBest | null>(null)
const isNewDailyBest = ref(false)
const score = ref(0)
const layer = ref(1)
const species = ref('MOSS')
const ecology = ref('BIOLUME DUSK')
const isBoss = ref(false)
const bossKind = ref<BossKind>('none')
const bossTitle = ref('')
const combo = ref(0)
const comboRatio = ref(0)
const runStats = ref<RunStats>(emptyStats())
const hintText = ref('')
const paused = ref(false)
const showFieldGuide = ref(false)
const highScore = ref(0)
const isNewHigh = ref(false)
const gameOver = ref(false)
const gameStarted = ref(false)

const earnedMedals = computed(() =>
  (Object.keys(MEDAL_LABELS) as MedalId[])
    .filter(id => (runStats.value.medals[id] ?? 0) > 0)
    .map(id => ({ id, short: MEDAL_LABELS[id], count: runStats.value.medals[id] ?? 0 })),
)

const activeSpecimenIntel = computed(() => {
  if (bossKind.value === 'mitosis') return 'APEX: CROWN MITOSIS · SPLITS AT 50% · SEVER AORTA BRIDGE'
  if (bossKind.value === 'nautilus') return 'APEX: ARMORED NAUTILUS · AIM VALVE OR SEVER OUTER RIBS'
  if (bossKind.value === 'overmind') return 'APEX: SYNAPSE OVERMIND · AMPUTATE RELAYS → HEART SHOCK'
  if (activeMode.value === 'daily') {
    const name = runStats.value.dailyLatinName || dailyInfo.value?.latinName || 'SPECIMEN'
    return `${name} · PAR CUT ${runStats.value.dailyParCut || dailyInfo.value?.parCut || 20}`
  }
  return `L${layer.value} ${species.value} · ${ecology.value}`
})

function loadDailyBest(dateKey: string) {
  try {
    const raw = localStorage.getItem('invasiveDailyBest')
    if (!raw) { dailyBest.value = null; return }
    const parsed = JSON.parse(raw) as DailyBest
    dailyBest.value = parsed && parsed.date === dateKey ? parsed : null
  } catch {
    dailyBest.value = null
  }
}

function saveDailyBest(dateKey: string) {
  const prev = dailyBest.value && dailyBest.value.date === dateKey ? dailyBest.value : null
  const betterScore = !prev || score.value > prev.score
  const next: DailyBest = {
    date: dateKey,
    score: Math.max(prev?.score ?? 0, score.value),
    bestCut: Math.max(prev?.bestCut ?? 0, runStats.value.bestCut),
    cleared: Boolean(prev?.cleared || runStats.value.dailyCleared),
    parMet: Boolean(prev?.parMet || runStats.value.dailyParMet),
  }
  isNewDailyBest.value = betterScore && score.value > 0
  dailyBest.value = next
  try {
    localStorage.setItem('invasiveDailyBest', JSON.stringify(next))
  } catch { /* private storage */ }
}

function selectMode(mode: GameMode, ev?: MouseEvent) {
  selectedMode.value = mode
  // Release button focus after a pointer click so Enter starts the selected mode immediately.
  if (ev && ev.detail > 0 && ev.currentTarget instanceof HTMLElement) {
    ev.currentTarget.blur()
  }
}

function startSelected() {
  game.value?.startGame(selectedMode.value)
}

function onIdleKey(e: KeyboardEvent) {
  if ((gameStarted.value && !gameOver.value) || e.repeat) return
  const el = e.target as HTMLElement | null
  if (el?.closest?.('input, textarea, select')) return
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    e.preventDefault()
    selectedMode.value = 'invasion'
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    e.preventDefault()
    selectedMode.value = 'daily'
  }
}

onMounted(() => {
  const v = parseInt(localStorage.getItem('invasiveHighScore') || '0', 10)
  highScore.value = Number.isNaN(v) ? 0 : v
  if (dailyInfo.value) loadDailyBest(dailyInfo.value.dateKey)
  window.addEventListener('keydown', onIdleKey)
})

// The game owns the arrow keys and horizontal touch while it runs.
onBeforeUnmount(() => {
  navigationLocked.value = false
  window.removeEventListener('keydown', onIdleKey)
})

function pause() { game.value?.togglePause() }
function resume() { showFieldGuide.value = false; game.value?.togglePause() }
function quit() { showFieldGuide.value = false; game.value?.quitToGameOver() }

function onDailyInfo(info: DailyInfo) {
  dailyInfo.value = info
  loadDailyBest(info.dateKey)
}

function onPaused(v: boolean) {
  paused.value = v
  if (!v) showFieldGuide.value = false
}

function onLayer(n: number, name: string, eco: string, boss: boolean, bk: BossKind, title: string) {
  layer.value = n
  species.value = name
  ecology.value = eco
  isBoss.value = boss
  bossKind.value = bk
  bossTitle.value = title
}

function onCombo(count: number, ratio: number) {
  combo.value = count
  comboRatio.value = ratio
}

function onStats(s: RunStats) {
  runStats.value = s
}

function onGameStarted(mode: GameMode) {
  activeMode.value = mode
  gameStarted.value = true
  navigationLocked.value = true
}

// 'over' fires the moment the last window goes out (or specimen clears); 'death' follows once settled.
function onGameEnded() {
  navigationLocked.value = false
  hintText.value = ''
  combo.value = 0
  comboRatio.value = 0
  showFieldGuide.value = false
}

function onGameOver() {
  gameOver.value = true
  paused.value = false
  showFieldGuide.value = false
  navigationLocked.value = false
  if (activeMode.value === 'invasion') {
    if (score.value > 0) submitScore('invasive', score.value)
    isNewHigh.value = score.value > highScore.value
    if (isNewHigh.value) {
      highScore.value = score.value
      localStorage.setItem('invasiveHighScore', String(highScore.value))
    }
  } else if (dailyInfo.value) {
    saveDailyBest(dailyInfo.value.dateKey)
  }
}

function onGameRestart(mode: GameMode) {
  activeMode.value = mode
  gameOver.value = false
  isNewHigh.value = false
  isNewDailyBest.value = false
  paused.value = false
  showFieldGuide.value = false
  hintText.value = ''
  combo.value = 0
  comboRatio.value = 0
  isBoss.value = false
  bossKind.value = 'none'
  bossTitle.value = ''
  runStats.value = emptyStats()
  navigationLocked.value = true
}
</script>

<style>
/* Text styles: themes/base/pixel/pixel.css (.px-*). Hard pixel shadows only. */

/* During a run the score sits top-left, clear of the radio, and lets touches through. */
.invasive-playing .landing-overlay {
  pointer-events: none;
}
.landing .invasive-hud-live {
  position: absolute;
  top: max(12px, var(--app-safe-top, 0px));
  left: 12px;
  right: 12px;
  text-align: left;
  pointer-events: none;
}
.landing .invasive-hud-live .px-hud {
  margin: 0;
}
.landing .invasive-hud-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  max-width: calc(100vw - 110px);
}
@media (min-width: 600px) {
  .landing .invasive-hud-row {
    max-width: calc(100vw - 360px);
  }
}
.landing .invasive-boss-tag,
.landing .invasive-par-tag {
  color: #ffd23f;
  background: rgba(11, 6, 22, 0.85);
  padding: 1px 5px;
  box-shadow: 0 -2px 0 #ff3b5c, 0 2px 0 #ff3b5c, -2px 0 0 #ff3b5c, 2px 0 0 #ff3b5c;
}
.landing .invasive-par-tag {
  color: #2ff3ff;
  box-shadow: 0 -2px 0 #2ff3ff, 0 2px 0 #2ff3ff, -2px 0 0 #2ff3ff, 2px 0 0 #2ff3ff;
}
.landing .invasive-par-tag.is-met {
  color: #ffd23f;
  box-shadow: 0 -2px 0 #ffd23f, 0 2px 0 #ffd23f, -2px 0 0 #ffd23f, 2px 0 0 #ffd23f;
}
.landing .invasive-combo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}
.landing .invasive-combo .px-hud {
  color: #2ff3ff;
}
.landing .invasive-combo.is-hot .px-hud {
  color: #ffd23f;
}
.landing .invasive-combo-bar {
  display: inline-block;
  width: 64px;
  height: 6px;
  background: rgba(11, 6, 22, 0.85);
  box-shadow: 0 0 0 2px #0b0616;
  overflow: hidden;
}
.landing .invasive-combo-fill {
  display: block;
  width: 100%;
  height: 100%;
  background: #2ff3ff;
  transform-origin: left center;
}
.landing .invasive-combo.is-hot .invasive-combo-fill {
  background: #ffd23f;
}
.landing .invasive-hud-live .invasive-tip {
  /* Below the radio widget, which shares the top edge on a phone. */
  margin-top: 22px;
  color: #ffd23f;
  max-width: 34ch;
}
.landing .invasive-pause {
  pointer-events: auto;
  margin-left: 4px;
  padding: 2px 8px;
}

/* The title: pink on a hard gold shadow, over the live sky. */
.landing .invasive-start,
.landing .invasive-over-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
  padding: 0 10px;
}
.landing .invasive-start p,
.landing .invasive-over-wrap p {
  margin: 0;
  text-shadow: 2px 2px 0 #0b0616;
}
.landing .invasive-over {
  color: #2ff3ff;
  letter-spacing: 0.2em;
}
.landing .invasive-logo {
  color: #ff2fa0;
  text-shadow: 3px 3px 0 #ffd23f, 6px 6px 0 #0b0616;
  margin: 0;
}
.landing .invasive-line {
  color: #fff4ff;
}
.landing .invasive-modes {
  display: flex;
  gap: 10px;
  margin-top: 4px;
  flex-wrap: wrap;
  justify-content: center;
}
.landing .invasive-modes--over {
  margin-top: 6px;
}
.landing .invasive-mode-btn {
  --px-edge: #7a6a9a;
  font-size: 14px;
  padding: 5px 10px;
}
.landing .invasive-mode-btn.is-active {
  --px-edge: #ffd23f;
  color: #0b0616;
  background: #ffd23f;
}
.landing .invasive-mode-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-height: 36px;
  justify-content: center;
}
.landing .invasive-boss-line {
  font-size: 12px;
  color: #b9a8d9;
  text-shadow: 2px 2px 0 #0b0616;
}
.landing .invasive-daily-card {
  padding: 8px 12px;
  margin-top: 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  max-width: min(330px, 92vw);
}
.landing .invasive-latin {
  color: #ffd23f;
  font-size: 16px;
}
.landing .invasive-daily-meta {
  font-size: 12px;
  color: #2ff3ff;
}
.landing .invasive-daily-best {
  font-size: 12px;
  color: #b9a8d9;
}
.landing .invasive-start-btn {
  background: transparent;
  border: 0;
  padding: 4px 8px;
  margin-top: 4px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.landing .invasive-rules,
.landing .invasive-stats {
  line-height: 1.3;
  font-size: 14px;
}
.landing .invasive-dark {
  color: #8f86b8;
  text-shadow: 4px 4px 0 #0b0616;
  font-size: 30px;
  margin: 0;
}
.landing .invasive-cleared {
  color: #ffd23f;
  text-shadow: 3px 3px 0 #ff2fa0, 5px 5px 0 #0b0616;
  font-size: 28px;
  margin: 0;
}
@media (min-width: 800px) {
  .landing .invasive-dark { font-size: 48px; }
  .landing .invasive-cleared { font-size: 44px; }
}

.landing .invasive-medals {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin: 2px 0;
  max-width: min(360px, 92vw);
}
.landing .invasive-medal-chip {
  font-size: 11px;
  line-height: 1.2;
  color: #ffd23f;
  background: rgba(11, 6, 22, 0.88);
  padding: 2px 6px;
  box-shadow: 0 -2px 0 #ffd23f, 0 2px 0 #ffd23f, -2px 0 0 #ffd23f, 2px 0 0 #ffd23f;
}

/* The pause card & compact optional Field Guide: crisp dialog over the frozen sky. */
.landing .invasive-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 16px 18px;
  text-align: center;
  pointer-events: auto;
  max-width: min(360px, 92vw);
}
.landing .invasive-card--guide {
  gap: 8px;
  padding: 14px 14px;
}
.landing .invasive-paused {
  color: #2ff3ff;
  text-shadow: 3px 3px 0 #ff2fa0;
  margin: 0;
  font-size: 32px;
}
.landing .invasive-guide-title {
  font-size: 24px;
}
.landing .invasive-guide-intel {
  font-size: 12px;
  line-height: 1.3;
  color: #ffd23f;
  margin: 0;
}
.landing .invasive-guide-list {
  list-style: none;
  margin: 2px 0;
  padding: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 5px;
  text-align: left;
}
.landing .invasive-guide-row {
  display: grid;
  grid-template-columns: 10px 68px 1fr;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  line-height: 1.2;
}
.landing .invasive-swatch {
  display: inline-block;
  width: 8px;
  height: 8px;
  box-shadow: 1px 1px 0 #0b0616;
}
.landing .invasive-swatch.is-artery { background: #ff3b5c; box-shadow: inset 0 0 0 2px #ffd23f; }
.landing .invasive-swatch.is-chitin { background: #b8a4d6; box-shadow: inset 0 2px 0 #fff4ff; }
.landing .invasive-swatch.is-synapse { background: #2ff3ff; }
.landing .invasive-swatch.is-regen { background: #b6ff4a; }
.landing .invasive-swatch.is-pod { background: #ffd23f; box-shadow: inset 0 0 0 2px #ff3b5c; }
.landing .invasive-swatch.is-root { background: #ff3b5c; }
.landing .invasive-organ-name {
  color: #fff4ff;
  font-size: 11px;
}
.landing .invasive-organ-desc {
  color: #b9a8d9;
  font-size: 11px;
}
.landing .invasive-guide-medals {
  font-size: 10px;
  line-height: 1.3;
  color: #2ff3ff;
  margin: 2px 0 0;
}
.landing .invasive-btn {
  min-width: 10em;
}
.landing .invasive-btn--gold {
  --px-edge: #ffd23f;
}
</style>
