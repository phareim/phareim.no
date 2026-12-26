<template>
  <DefaultLanding>
    <template #background>
      <ClientOnly>
        <Shooter
          ref="shooter"
          @score="(s: number) => score = s"
          @distance="(m: number) => distance = m"
          @lives="(n: number) => lives = n"
          @sector="(c: string) => sector = c"
          @mode="(m) => gameMode = m"
          @rush-status="(r) => rushStatus = r"
          @medals="onMedalsUpdate"
          @force-state="(f) => forceInfo = f"
          @charge-tier="(t: number) => chargeTier = t"
          @death="onGameOver"
          @restart="onGameRestart"
          @started="onGameStarted"
          @menu="onMenuChange"
        />
      </ClientOnly>
    </template>

    <template #body>
      <SoundToggle />
      <template v-if="gameOver">
        <div class="rtype-gameover">
          <h1 class="px-title rtype-px" :class="{ 'rtype-clear': gameMode === 'boss_rush' && rushStatus.completed }">
            {{ gameMode === 'boss_rush' && rushStatus.completed ? 'RUSH CLEAR!' : 'GAME OVER' }}
          </h1>
          <template v-if="gameMode === 'boss_rush'">
            <p class="px-hud">
              {{ rushStatus.completed ? `${rushStatus.total}/${rushStatus.total} BOSSES` : `BOSS ${rushStatus.bossIndex + 1}/${rushStatus.total}` }}
              · {{ formatRushTime(rushStatus.time) }} · SCORE {{ score }}
            </p>
            <p v-if="newRushTimeRecord" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW BEST RUSH TIME!</p>
            <p v-else-if="newRushScoreRecord" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW BEST RUSH SCORE!</p>
            <p v-else-if="rushBest.bestTime !== null" class="px-hud px-dim">
              BEST RUSH {{ formatRushTime(rushBest.bestTime) }} · {{ rushBest.bestScore }}
            </p>
            <p v-else class="px-hud px-dim">BEST RUSH SCORE {{ rushBest.bestScore }}</p>
          </template>
          <template v-else>
            <p class="px-hud">{{ sector }} · SCORE {{ score }} · DIST {{ distance }}M</p>
            <p v-if="score >= highScore && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW HIGH SCORE!</p>
            <p v-else class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
            <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>
          </template>
          <div v-if="runMedals.length" class="rtype-medals">
            <span
              v-for="m in runMedals"
              :key="m"
              class="px-hud rtype-medal-chip"
              :style="{ color: MEDAL_META[m].color }"
            >★ {{ MEDAL_META[m].label }}</span>
          </div>
          <p class="px-hint px-blink rtype-px">▶ {{ hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN') }} ◀</p>
          <button type="button" class="px-btn rtype-title-btn" @click.stop="shooter?.choose('title')">TITLE MENU</button>
        </div>
      </template>
      <template v-else-if="menu">
        <div v-if="menu.kind === 'pause'" class="rtype-dim" />
        <div class="rtype-menu" :class="`rtype-menu--${menu.kind}`">
          <template v-if="menu.kind === 'title'">
            <h1 class="px-title rtype-px rtype-logo">G-TYPE</h1>
            <p class="px-hud px-dim">(C) 2Q88, Sleepy Productions</p>
            <div class="rtype-mode-switch" role="group" aria-label="Game Mode">
              <button
                type="button"
                class="px-btn rtype-mode-btn"
                :class="{ 'is-active': gameMode === 'campaign' }"
                :aria-pressed="gameMode === 'campaign'"
                @click="shooter?.choose('mode:campaign')"
              >CAMPAIGN</button>
              <button
                type="button"
                class="px-btn rtype-mode-btn"
                :class="{ 'is-active': gameMode === 'boss_rush' }"
                :aria-pressed="gameMode === 'boss_rush'"
                @click="shooter?.choose('mode:boss_rush')"
              >BOSS RUSH</button>
            </div>
          </template>
          <template v-else-if="menu.kind === 'pause'">
            <h1 class="px-title rtype-px">PAUSED</h1>
            <p v-if="gameMode === 'boss_rush'" class="px-hud">
              BOSS {{ rushStatus.bossIndex + 1 }}/{{ rushStatus.total }} · SCORE {{ score }} · {{ formatRushTime(rushStatus.time) }}
            </p>
            <p v-else class="px-hud">{{ sector }} · SCORE {{ score }} · DIST {{ distance }}M</p>
            <div v-if="runMedals.length" class="rtype-medals">
              <span
                v-for="m in runMedals"
                :key="m"
                class="px-hud rtype-medal-chip"
                :style="{ color: MEDAL_META[m].color }"
              >★ {{ MEDAL_META[m].short }}</span>
            </div>
          </template>
          <template v-else>
            <h1 class="px-title rtype-px">HOW TO PLAY</h1>
            <div class="px-box rtype-help">
              <p v-for="line in controls" :key="line" class="px-hud">{{ line }}</p>
            </div>
          </template>

          <nav class="rtype-menu-items">
            <button
              v-for="(item, i) in menu.items"
              :key="item.id"
              type="button"
              class="px-btn rtype-menu-item"
              :class="{ 'is-on': i === menu.index }"
              @click="shooter?.choose(item.id)"
            >{{ i === menu.index ? '▶ ' : '  ' }}{{ menuItemLabel(item) }}{{ i === menu.index ? ' ◀' : '  ' }}</button>
          </nav>

          <template v-if="menu.kind === 'title'">
            <p v-if="gameMode === 'campaign'" class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
            <p v-else-if="rushBest.bestTime !== null" class="px-hud px-dim">
              BEST RUSH {{ formatRushTime(rushBest.bestTime) }} · {{ rushBest.bestScore }}
            </p>
            <p v-else-if="rushBest.bestScore > 0" class="px-hud px-dim">
              ALL 6 BOSSES · BEST {{ rushBest.bestScore }}
            </p>
            <p v-else class="px-hud px-dim">ALL 6 BOSSES · MID-RUSH RESUPPLY</p>
            <div v-if="savedMedals.length" class="rtype-medals">
              <span
                v-for="m in savedMedals"
                :key="m"
                class="px-hud rtype-medal-chip"
                :style="{ color: MEDAL_META[m].color }"
              >★ {{ MEDAL_META[m].short }}</span>
            </div>
          </template>
          <p v-if="menu.kind !== 'help'" class="px-hint px-dim">
            {{ menu.kind === 'title'
              ? hint('W/S PICK · A/D MODE · ENTER SELECTS', 'TAP A BUTTON')
              : hint('ARROWS OR W/S PICK · ENTER SELECTS', 'TAP A BUTTON') }}
          </p>
        </div>
      </template>
      <template v-else-if="gameStarted">
        <p v-if="gameMode === 'boss_rush'" class="px-hud rtype-hud-live">
          RUSH {{ rushStatus.bossIndex + 1 }}/{{ rushStatus.total }} · {{ score }} · {{ formatRushClock(rushStatus.time) }} · {{ '▶'.repeat(Math.max(0, lives)) }}
        </p>
        <p v-else class="px-hud rtype-hud-live">
          {{ sector }} · SCORE {{ score }} · {{ distance }}M · {{ '▶'.repeat(Math.max(0, lives)) }}
        </p>
        <button type="button" class="px-btn rtype-pause-btn" aria-label="Pause" @click="shooter?.choose('pause')">II</button>
        <div v-if="isTouch" class="rtype-touch-actions">
          <button
            type="button"
            class="px-btn rtype-touch-btn"
            :class="{ 'is-ready': chargeTier >= 1, 'is-max': chargeTier >= 3 }"
            aria-label="Fire Wave Cannon"
            @touchstart.stop.prevent="shooter?.choose('beam')"
            @click.stop="shooter?.choose('beam')"
          >{{ chargeTier >= 3 ? 'NOVA!' : chargeTier >= 1 ? `WAVE ${chargeTier}` : 'WAVE' }}</button>
          <button
            type="button"
            class="px-btn rtype-touch-btn"
            aria-label="Flip Force Pod Front or Rear"
            @touchstart.stop.prevent="shooter?.choose('flip')"
            @click.stop="shooter?.choose('flip')"
          >{{ forceInfo.mode === 'rear' ? 'REAR' : 'FRONT' }}</button>
          <button
            type="button"
            class="px-btn rtype-touch-btn rtype-touch-btn--pod"
            aria-label="Launch or Recall Force Pod"
            @touchstart.stop.prevent="shooter?.choose('pod')"
            @click.stop="shooter?.choose('pod')"
          >{{ forceInfo.mode === 'launched' || forceInfo.mode === 'returning' ? 'CALL' : 'POD' }}</button>
        </div>
      </template>
    </template>
  </DefaultLanding>
</template>

<script setup lang="ts">
import DefaultLanding from '~/themes/base/DefaultLanding.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'

/** The game is its own chunk (2026-09-30): the landing is the title screen. */
const Shooter = defineAsyncComponent(() => import('./Shooter.vue'))

/** What Shooter's menus look like: the title, the help card or the pause menu. */
interface MenuState {
  kind: 'title' | 'help' | 'pause'
  items: readonly { id: string; label: string }[]
  index: number
}

type GameMode = 'campaign' | 'boss_rush'
type MedalId = 'pod_master' | 'one_life_sector' | 'resonance_kill'

interface BossRushBest {
  bestScore: number
  bestTime: number | null
}

const MEDAL_META: Record<MedalId, { label: string; short: string; color: string }> = {
  pod_master: { label: 'POD MASTER', short: 'POD', color: '#2ff3ff' },
  one_life_sector: { label: 'ONE-LIFE SECTOR', short: '1-LIFE', color: '#ffd23f' },
  resonance_kill: { label: 'RESONANCE KILL', short: 'RES', color: '#ff8ae0' },
}

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
const rank = computed(() => gameMode.value === 'campaign'
  && lastSubmission.value?.game === 'rtype'
  && lastSubmission.value.score === score.value
  ? lastSubmission.value
  : null)
const { hint, isTouch } = useInputMode()

const controls = computed(() => hint(
  'ARROWS / WASD: MOVE · SPACE: FIRE / HOLD WAVE CANNON · SHIFT: LAUNCH / RECALL FORCE POD · Q / E: FLIP FRONT / REAR · RESONANCE: FIRE T2/3 WAVE THROUGH LAUNCHED POD · P / ESC: PAUSE (HOLD ESC QUIT)',
  'DRAG: MOVE & FIRE · RELEASE / WAVE: CHARGE BEAM · DOUBLE-TAP / POD: LAUNCH FORCE · FRONT / REAR: FLIP DOCK · RESONANCE: FIRE T2/3 WAVE THROUGH LAUNCHED POD · II: PAUSE',
).split(' · '))

const shooter = ref<{ choose: (id: string) => void } | null>(null)
const menu = ref<MenuState | null>(null)
const gameMode = ref<GameMode>('campaign')
const score = ref(0)
const distance = ref(0)
const lives = ref(3)
const sector = ref('S1')
const rushStatus = ref({ bossIndex: 0, total: 6, time: 0, completed: false })
const runMedals = ref<MedalId[]>([])
const savedMedals = ref<MedalId[]>([])
const forceInfo = ref<{ mode: string; level: number; crystal: string | null }>({ mode: 'front', level: 1, crystal: null })
const chargeTier = ref(0)
const highScore = ref(0)
const rushBest = ref<BossRushBest>({ bestScore: 0, bestTime: null })
const newRushTimeRecord = ref(false)
const newRushScoreRecord = ref(false)
const gameOver = ref(false)
const gameStarted = ref(false)

function formatRushTime(sec: number): string {
  const s = Math.max(0, sec)
  const mins = Math.floor(s / 60)
  const rem = Math.floor(s % 60)
  const tenths = Math.floor((s * 10) % 10)
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`
}

function formatRushClock(sec: number): string {
  const s = Math.max(0, sec)
  const mins = Math.floor(s / 60)
  const rem = Math.floor(s % 60)
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

function menuItemLabel(item: { id: string; label: string }): string {
  if (item.id === 'start' && gameMode.value === 'boss_rush') return 'START BOSS RUSH'
  return item.label
}

onMounted(() => {
  try {
    highScore.value = parseInt(localStorage.getItem('rtypeHighScore') || '0', 10) || 0
    const rawRush = localStorage.getItem('rtypeBossRushBest')
    if (rawRush) {
      const parsed = JSON.parse(rawRush)
      rushBest.value = {
        bestScore: Number(parsed?.bestScore) || 0,
        bestTime: typeof parsed?.bestTime === 'number' && parsed.bestTime > 0 ? parsed.bestTime : null,
      }
    }
    const rawMedals = localStorage.getItem('rtypeMedals')
    if (rawMedals) {
      const arr = JSON.parse(rawMedals)
      if (Array.isArray(arr)) {
        savedMedals.value = arr.filter((m): m is MedalId => m in MEDAL_META)
      }
    }
  } catch { /* ignore storage errors */ }
})

onBeforeUnmount(() => { navigationLocked.value = false })

function onMenuChange(m: MenuState | null) {
  menu.value = m
  if (m?.kind === 'title') {
    gameOver.value = false
    gameStarted.value = false
    navigationLocked.value = false
  }
}

function onMedalsUpdate(list: MedalId[]) {
  runMedals.value = list
  let changed = false
  const merged = [...savedMedals.value]
  for (const m of list) {
    if (!merged.includes(m)) {
      merged.push(m)
      changed = true
    }
  }
  if (changed) {
    savedMedals.value = merged
    try { localStorage.setItem('rtypeMedals', JSON.stringify(merged)) } catch { /* ignore */ }
  }
}

function onGameStarted() {
  gameStarted.value = true
  navigationLocked.value = true
}

function onGameOver() {
  gameOver.value = true
  navigationLocked.value = false
  newRushTimeRecord.value = false
  newRushScoreRecord.value = false

  if (gameMode.value === 'campaign') {
    if (score.value > 0) submitScore('rtype', score.value)
    if (score.value > highScore.value) {
      highScore.value = score.value
      try { localStorage.setItem('rtypeHighScore', String(highScore.value)) } catch { /* ignore */ }
    }
  } else {
    // Boss Rush tracks local best clear time & best score ONLY (never submits to Hall of Fame).
    const nextBest: BossRushBest = { ...rushBest.value }
    if (score.value > nextBest.bestScore) {
      nextBest.bestScore = score.value
      newRushScoreRecord.value = true
    }
    if (rushStatus.value.completed && rushStatus.value.time > 0) {
      if (nextBest.bestTime === null || rushStatus.value.time < nextBest.bestTime) {
        nextBest.bestTime = Math.round(rushStatus.value.time * 10) / 10
        newRushTimeRecord.value = true
      }
    }
    rushBest.value = nextBest
    try { localStorage.setItem('rtypeBossRushBest', JSON.stringify(nextBest)) } catch { /* ignore */ }
  }
}

function onGameRestart() {
  gameOver.value = false
  runMedals.value = []
  newRushTimeRecord.value = false
  newRushScoreRecord.value = false
  navigationLocked.value = true
}
</script>

<style>
/* Text styles: themes/base/pixel/pixel.css (.px-*); G-Type's call to
   action and title stay in its orange danger hue. */
.landing .rtype-px {
  --px-hint: #ff8a3d;
  --px-title: #ff8a3d;
}

/* During a run the score line sits at the top centre; on phones it sits below
   the top-left Force status row so nothing collides. */
.landing .rtype-hud-live {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  margin: 0;
  text-align: center;
  white-space: nowrap;
  pointer-events: none;
}
@media (max-width: 640px) {
  .landing .rtype-hud-live {
    top: calc(max(0.6rem, var(--app-safe-top, 0px)) + 56px);
    left: 12px;
    right: 54px;
    width: auto;
    transform: none;
    text-align: left;
    font-size: 16px;
    white-space: nowrap;
    overflow: hidden;
  }
}

/* Pause button sits left of the score line (radio owns top-right, sound toggle
   owns bottom-left). On phones it anchors cleanly on the right of the score row. */
.landing .rtype-pause-btn {
  position: absolute;
  top: 14px;
  right: calc(50% + 215px);
  pointer-events: auto;
  z-index: 2;
}
@media (max-width: 900px) and (min-width: 641px) {
  .landing .rtype-pause-btn {
    right: auto;
    left: 205px;
  }
}
@media (max-width: 640px) {
  .landing .rtype-pause-btn {
    top: calc(max(0.6rem, var(--app-safe-top, 0px)) + 52px);
    right: 12px;
  }
}

/* Touch-only tactical buttons anchored bottom-right above --app-safe-bottom
   (HomeChip is hidden while navigationLocked is true during a run). */
.landing .rtype-touch-actions {
  position: fixed;
  right: 12px;
  bottom: calc(14px + var(--app-safe-bottom, 0px));
  display: flex;
  gap: 6px;
  z-index: 40;
  pointer-events: auto;
}
.landing .rtype-touch-btn {
  --px-edge: #2ff3ff;
  font-size: 16px;
  padding: 8px 8px;
  min-height: 36px;
  touch-action: manipulation;
  opacity: 0.88;
}
.landing .rtype-touch-btn--pod {
  --px-edge: #ff8a3d;
}
.landing .rtype-touch-btn.is-ready {
  --px-edge: #ffd23f;
  color: #ffd23f;
}
.landing .rtype-touch-btn.is-max {
  --px-edge: #ffd23f;
  background: #ffd23f;
  color: #0b0616;
}

/* Menus: a column of pixel buttons; the cursor row is gold. */
.landing .rtype-dim {
  position: fixed;
  inset: 0;
  background: rgba(6, 3, 16, 0.74);
  pointer-events: none;
}
.landing .rtype-menu {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
}
.landing .rtype-menu-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 8px;
}
.landing .rtype-menu-item {
  --px-edge: #ff8a3d;
  --px-u: 2px;
  min-width: 15em;
  font-size: 18px;
  padding: 8px 14px;
  color: #ff8a3d;
  pointer-events: auto;
  white-space: pre;
}
.landing .rtype-menu-item.is-on {
  --px-edge: #ffd23f;
  color: #ffd23f;
}
.landing .rtype-mode-switch {
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-top: 2px;
}
.landing .rtype-mode-btn {
  --px-edge: #5a5285;
  --px-u: 2px;
  font-size: 16px;
  padding: 6px 12px;
  color: #b9a8d9;
  pointer-events: auto;
}
.landing .rtype-mode-btn.is-active {
  --px-edge: #2ff3ff;
  color: #2ff3ff;
  background: rgba(47, 243, 255, 0.14);
}
.landing .rtype-medals {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
.landing .rtype-medal-chip {
  font-size: 14px;
  margin: 0;
}
.landing .rtype-gameover {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
}
.landing .rtype-clear {
  --px-title: #ffd23f;
}
.landing .rtype-title-btn {
  --px-edge: #2ff3ff;
  --px-u: 2px;
  font-size: 16px;
  padding: 6px 14px;
  color: #2ff3ff;
  pointer-events: auto;
  margin-top: 4px;
}
.landing .rtype-help {
  max-width: min(36em, calc(100vw - 28px));
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
@media (max-width: 640px) {
  .landing .rtype-help .px-hud {
    font-size: 14px;
  }
  .landing .rtype-mode-btn {
    font-size: 14px;
    padding: 6px 10px;
  }
}
</style>
