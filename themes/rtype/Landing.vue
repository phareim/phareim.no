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
          @force-state="(f) => forceInfo = f"
          @charge-tier="(t: number) => chargeTier = t"
          @death="onGameOver"
          @restart="onGameRestart"
          @started="onGameStarted"
          @menu="(m: MenuState | null) => menu = m"
        />
      </ClientOnly>
    </template>

    <template #body>
      <SoundToggle />
      <template v-if="gameOver">
        <h1 class="px-title rtype-px">GAME OVER</h1>
        <p class="px-hud">{{ sector }} · SCORE {{ score }} · DIST {{ distance }}M</p>
        <p v-if="score >= highScore && score > 0" class="px-hud px-blink" style="--px-hud: #ffd23f">NEW HIGH SCORE!</p>
        <p v-else class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
        <p v-if="rank" class="px-hud px-dim">WORLD RANK #{{ rank.rank }} · {{ rank.name.toUpperCase() }}</p>
        <p class="px-hint px-blink rtype-px">▶ {{ hint('PRESS ENTER TO PLAY AGAIN', 'TAP TO PLAY AGAIN') }} ◀</p>
      </template>
      <template v-else-if="menu">
        <div v-if="menu.kind === 'pause'" class="rtype-dim" />
        <div class="rtype-menu" :class="`rtype-menu--${menu.kind}`">
          <template v-if="menu.kind === 'title'">
            <h1 class="px-title rtype-px rtype-logo">G-TYPE</h1>
            <p class="px-hud px-dim">(C) 2Q88, Sleepy Productions</p>
          </template>
          <template v-else-if="menu.kind === 'pause'">
            <h1 class="px-title rtype-px">PAUSED</h1>
            <p class="px-hud">{{ sector }} · SCORE {{ score }} · DIST {{ distance }}M</p>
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
            >{{ i === menu.index ? '▶ ' : '  ' }}{{ item.label }}{{ i === menu.index ? ' ◀' : '  ' }}</button>
          </nav>

          <p v-if="menu.kind === 'title'" class="px-hud px-dim">HIGH SCORE {{ highScore }}</p>
          <p v-if="menu.kind !== 'help'" class="px-hint px-dim">{{ hint('ARROWS OR W/S PICK · ENTER SELECTS', 'TAP A BUTTON') }}</p>
        </div>
      </template>
      <template v-else-if="gameStarted">
        <p class="px-hud rtype-hud-live">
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

const { navigationLocked } = useTheme()
const { submitScore, lastSubmission } = useLeaderboard()
const rank = computed(() => lastSubmission.value?.game === 'rtype' && lastSubmission.value.score === score.value ? lastSubmission.value : null)
const { hint, isTouch } = useInputMode()

const controls = computed(() => hint(
  'ARROWS / WASD: MOVE · SPACE: FIRE / HOLD WAVE CANNON · SHIFT: LAUNCH / RECALL FORCE POD · Q / E: FLIP FRONT / REAR DOCK · SHOOT GOLD POW FOR CRYSTALS · P / ESC: PAUSE (HOLD ESC QUIT)',
  'DRAG: MOVE & AUTO-FIRE · RELEASE / WAVE: CHARGE BEAM · DOUBLE-TAP / POD: LAUNCH FORCE · FRONT / REAR: FLIP DOCK · SHOOT GOLD POW FOR CRYSTALS · II: PAUSE',
).split(' · '))

const shooter = ref<{ choose: (id: string) => void } | null>(null)
const menu = ref<MenuState | null>(null)
const score = ref(0)
const distance = ref(0)
const lives = ref(3)
const sector = ref('S1')
const forceInfo = ref<{ mode: string; level: number; crystal: string | null }>({ mode: 'front', level: 1, crystal: null })
const chargeTier = ref(0)
const highScore = ref(0)
const gameOver = ref(false)
const gameStarted = ref(false)

onMounted(() => {
  highScore.value = parseInt(localStorage.getItem('rtypeHighScore') || '0', 10)
})

onBeforeUnmount(() => { navigationLocked.value = false })

function onGameStarted() {
  gameStarted.value = true
  navigationLocked.value = true
}

function onGameOver() {
  gameOver.value = true
  navigationLocked.value = false
  if (score.value > 0) submitScore('rtype', score.value)
  if (score.value > highScore.value) {
    highScore.value = score.value
    localStorage.setItem('rtypeHighScore', String(highScore.value))
  }
}

function onGameRestart() {
  gameOver.value = false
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
  right: calc(50% + 178px);
  pointer-events: auto;
  z-index: 2;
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
.landing .rtype-help {
  max-width: min(36em, calc(100vw - 28px));
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
@media (max-width: 640px) {
  .landing .rtype-help .px-hud {
    font-size: 16px;
  }
}
</style>
