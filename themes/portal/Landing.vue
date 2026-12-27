<template>
  <main class="portal-landing">
    <!-- Live Neon Coast mounted directly behind the homepage (standby until you step down the stairs: zero loading screen). -->
    <Zelda
      v-if="coastMounted"
      :standby="!inCoast"
      :start-at-stairs="arrivedFromHome"
      :auto-step-down="autoStepDown"
      :dpad="dpadVec"
      @ready="onCoastReady"
      @dpad-visible="v => zeldaDpadVisible = v"
      @moved="moved = true"
      @phase="p => phase = p"
      @result="onResult"
      @ascend="goUpToHome"
    />

    <template v-if="inCoast">
      <button
        v-if="phase === 'play'"
        type="button"
        class="portal-home-up"
        :class="{ 'portal-home-up--touch': showTouchDpad }"
        data-game-keys
        aria-label="Back up the stairs to homepage"
        title="Back up to homepage"
        @click="goUpToHome"
      >
        <span aria-hidden="true">&#8593;</span> HOME
      </button>
      <p class="portal-hint" :class="{ 'portal-hint--gone': moved || phase !== 'play', 'portal-hint--touch': showTouchDpad }" aria-hidden="true">
        {{ hint('ARROWS TO WALK · SPACE TO TALK', 'D-PAD TO WALK · TAP TO TALK') }}
      </p>

      <!-- The ending: over the world, where the prism was taken. -->
      <div v-if="phase === 'won'" class="portal-end">
        <div class="portal-end-panel" role="status">
          <div class="portal-end-sun" aria-hidden="true" />
          <h2 class="portal-end-title">THE SUN SETS AT LAST</h2>
          <p class="portal-end-time">{{ formatPlayTime(result?.elapsed ?? 0) }}</p>
          <p v-if="isNewBest" class="portal-end-best">NEW BEST!</p>
          <p class="portal-end-start">{{ hint('PRESS ENTER TO KEEP EXPLORING', 'TAP TO KEEP EXPLORING') }}</p>
          <p class="portal-end-note">A NEW GAME WAITS IN PETTER'S HOUSE</p>
        </div>
      </div>
    </template>

    <!-- Editable traditional homepage sitting directly at the top of the long exterior house stairs. -->
    <HomePage
      :active="!inCoast"
      :dpad="dpadVec"
      :returned-tick="returnedUpTick"
      @enter-coast="enterCoast"
      @preload="mountCoastSoon"
    />

    <!-- Real mobile D-pad shared across homepage & Neon Coast so your thumb stays uninterrupted down the stairs. -->
    <PaperDpad
      v-if="showTouchDpad && (!inCoast || zeldaDpadVisible)"
      @move="v => dpadVec = v"
    />

    <!-- The town as plain HTML, for search engines and screen readers. Hidden
      until a keyboard user tabs into it; then it shows as a panel. -->
    <nav class="portal-index" aria-label="Petter Hareim">
      <h1>Petter Hareim</h1>
      <p v-for="b in blurbs" :key="b">{{ b }}</p>
      <h2>Games</h2>
      <ul>
        <li v-for="g in liveThemes" :key="g.id"><a :href="`/?theme=${g.id}`">{{ g.name }}</a></li>
      </ul>
      <h2>Writing and projects</h2>
      <ul>
        <li v-for="l in projects" :key="l.href"><a :href="l.href">{{ l.text }}</a></li>
      </ul>
      <h2>Elsewhere</h2>
      <ul>
        <li v-for="l in contacts" :key="l.href"><a :href="l.href" rel="me">{{ l.text }}</a></li>
      </ul>
    </nav>
  </main>
</template>

<script setup lang="ts">
/**
 * The Portal's page: the world (town, coast and Neon Shrine, `zelda/Zelda.vue`)
 * fills the locked viewport, a hint says how to walk until the first step,
 * the ending panel shows when the quest is won, and a hidden index carries
 * the same places as real links. The links' addresses come from the world's
 * exits, so the town and the index cannot drift apart; the newsstand's two
 * come from `zelda/newsLinks.ts`, where the stand's own addresses live.
 */
import { profile } from '~/themes/content'
import { liveThemes } from '~/themes'
import HomePage from './HomePage.vue'
import PaperDpad from './PaperDpad.vue'
import { worldExits } from '~/themes/zelda/world/core'
import { NEWS_BASE, WRITING_URL } from '~/themes/zelda/newsLinks'
import { formatPlayTime } from '~/themes/zelda/progress'
import { setTreeCounts } from '~/themes/zelda/render/tree'

const loadZelda = () => import('~/themes/zelda/Zelda.vue')
const Zelda = defineAsyncComponent(loadZelda)

const route = useRoute()
const router = useRouter()
const { navigationLocked } = useTheme()
const { hint, isTouch } = useInputMode()

const returnedFromGame = ref(false)
const arrivedFromHome = ref(false)
const autoStepDown = ref(false)
const enteredCoast = ref(false)
const coastMounted = ref(false)
const coastReady = ref(false)
const pendingEnter = ref(false)
const returnedUpTick = ref(0)
const dpadVec = ref({ x: 0, y: 0 })
const zeldaDpadVisible = ref(true)
const coarseTouch = ref(false)

const showTouchDpad = computed(() => isTouch.value || coarseTouch.value)

const inCoast = computed(() =>
  route.query.coast === '1' ||
  route.query.theme === 'zelda' ||
  returnedFromGame.value ||
  enteredCoast.value,
)

const moved = ref(false)
const phase = ref<'play' | 'won'>('play')
const result = ref<{ elapsed: number; best: number | null } | null>(null)
const isNewBest = computed(() => !!result.value && result.value.best !== null && result.value.best === result.value.elapsed)

function onResult(r: { elapsed: number; best: number | null }) {
  result.value = r
}

function mountCoastSoon() {
  if (coastMounted.value) return
  void loadZelda().then(() => {
    coastMounted.value = true
  }).catch(() => {})
}

function revealCoast() {
  pendingEnter.value = false
  arrivedFromHome.value = true
  enteredCoast.value = true
  moved.value = false
  phase.value = 'play'
  if (route.query.coast !== '1') {
    void router.push({ path: '/', query: { coast: '1' } })
  }
}

function onCoastReady() {
  coastReady.value = true
  if (pendingEnter.value) revealCoast()
}

function enterCoast(opts?: { autoStep?: boolean }) {
  autoStepDown.value = !!opts?.autoStep
  if (!coastMounted.value) {
    coastMounted.value = true
  }
  if (coastReady.value) {
    revealCoast()
  } else {
    pendingEnter.value = true
  }
}

function goUpToHome() {
  pendingEnter.value = false
  returnedFromGame.value = false
  arrivedFromHome.value = false
  autoStepDown.value = false
  enteredCoast.value = false
  navigationLocked.value = false
  returnedUpTick.value++
  try { sessionStorage.removeItem('portal.return') } catch { /* ignore */ }
  const back = import.meta.client ? (window.history.state as { back?: unknown } | null)?.back : null
  if (back === '/') router.back()
  else void router.push({ path: '/', query: {} })
}

// Browser Back button from `/?coast=1` returns cleanly to the traditional homepage `/`
watch(() => route.query.coast, (val, oldVal) => {
  if (val === '1' && !coastMounted.value) coastMounted.value = true
  if (oldVal === '1' && val !== '1') {
    enteredCoast.value = false
    returnedFromGame.value = false
    returnedUpTick.value++
  }
})

watch(inCoast, (coast) => {
  if (coast && !coastMounted.value) coastMounted.value = true
  if (!coast) {
    navigationLocked.value = false
    arrivedFromHome.value = false
    moved.value = false
    phase.value = 'play'
  }
})

function onFirstTouch(e: PointerEvent) {
  if (e.pointerType === 'touch') coarseTouch.value = true
}

// Back from a game or a page: return straight into the Neon Coast. Otherwise warm up Neon Coast behind the homepage.
onMounted(() => {
  try {
    coarseTouch.value = window.matchMedia('(hover: none) and (pointer: coarse)').matches
  } catch { /* keep false */ }
  window.addEventListener('pointerdown', onFirstTouch, { passive: true })
  try {
    if (sessionStorage.getItem('portal.return')) {
      returnedFromGame.value = true
      moved.value = true
      coastMounted.value = true
    }
  } catch { /* keep default homepage */ }
  if (inCoast.value) {
    coastMounted.value = true
  } else {
    // Mount Neon Coast quietly behind the homepage right after initial paint so walking down the stairs has 0ms wait.
    window.setTimeout(mountCoastSoon, 120)
  }
  void loadTree()
  countVisit()
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onFirstTouch)
})

// The tree on the beach: today's deploys and visitors (server/api/tree.get.ts). Until they arrive it has its plain look.
async function loadTree() {
  try {
    const res = await fetch('/api/tree')
    if (!res.ok) return
    const t = await res.json() as { deploys: number | null; visitors: number | null }
    setTreeCounts({ deploys: t.deploys, visitors: t.visitors })
  } catch { /* the plain tree */ }
}

// One visit per browser for today's count: the id stays in localStorage, the server keeps one row per id and day.
function countVisit() {
  try {
    if (sessionStorage.getItem('tree.counted')) return
    let visitor = localStorage.getItem('tree.visitor')
    if (!visitor) {
      if (!crypto.randomUUID) return
      visitor = crypto.randomUUID()
      localStorage.setItem('tree.visitor', visitor)
    }
    sessionStorage.setItem('tree.counted', '1')
    void fetch('/api/tree-visit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ visitor }),
      keepalive: true,
    }).catch(() => {})
  } catch { /* storage closed: the tree just doesn't count this one */ }
}

const blurbs = profile.blurbs.map(b => b.charAt(0).toUpperCase() + b.slice(1))

const NAMES: Record<string, string> = {
  jam: "jam.phareim.no — make music on the radio's engine",
  radio: 'radio.phareim.no — ten stations of music made up as it plays',
  eventyrland: 'eventyrland.phareim.no — a fairy-tale world in 3D, for account holders',
  adventure: 'adventure.phareim.no — the same world, open to everyone in Norway',
  pizzarescue: 'fighter.phareim.no — Nova & Rex: The Pizza Rescue, a side-scrolling fighter',
  nova: "nova.phareim.no — Nova's Solo Rescue, the sequel",
  horizon: 'space.phareim.no — Vector Horizon, Nova & Max in a space shooter with a story',
  etene: 'game.phareim.no — Etene, a Mœbius-inspired shoot-em-up in drawings',
  vestland: 'vestland.phareim.no — Neon West, a 3D cassette-cowboy steampunk ARPG',
  metroid: 'metroid.phareim.no — Ultra Møtråid, a 2D Metroidvania trilogy starring Kira Vix',
  c64: 'c64.phareim.no — Commodore 64, pixel-perfect breadbin with BASIC V2, 1541 DOS, SID and five games',
  drive: 'drive.phareim.no — DRIVE, real-world 3D street driving with live style switching',
  war: 'war.phareim.no — Ringfall 2089, retro-manga 3D mech-tank action on an inked Earth globe',
  fantasy: 'fantasy.phareim.no — Silk Slap!, a 2D fighter with six fighters, three stages and five tea-debt episodes',
  legacy: 'legacy.phareim.no — LEGACY: The Ancient Wood, a persistent shared-world retro forest text adventure',
  carmen3d: 'carmen.phareim.no — Carmens Eventyr, lineless 3D thief and parkour episodes',
  ganymede: 'ganymede.phareim.no — Ganymede, a cozy hex-globe 4X of moss and music on Jupiter\'s moon',
  terraform: 'terraform.phareim.no — La Portee, wordless Mœbius bande-dessinée strategy on Ganymede',
  blue: 'blue.phareim.no — BLUE, fast 3D arcade comet-looping on tiny planets',
  kata: 'kata.phareim.no — Kodekata, small JavaScript and Java tasks with pixel monsters (in Norwegian)',
  primer: "a-young-ladys-primer.phareim.no — A Young Lady's Primer, illustrated field books",
  carmen: "a-young-ladys-primer.phareim.no/#carmen — Carmen's Atlas, a live 3D world globe",
  dyrewow: 'dyrewow.phareim.no — Dyrewow, an animal book, hamster clock and drawing school (in Norwegian)',
  draw: 'draw.phareim.no — Tegneboka, a magic sketchbook where what you draw comes alive (in Norwegian)',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  bluesky: 'Bluesky',
}

const urlExits = worldExits().flatMap(e => ('url' in e.to ? [{ id: e.id, look: e.look, href: e.to.url, text: NAMES[e.id] ?? e.label ?? e.to.url }] : []))
// The newsstand opens a panel, not an address, so the two sites it stands for are named here.
const writing = [
  { href: `${NEWS_BASE}/`, text: 'sleeper.phareim.md — written by the AI agents on Sleeper, read at the newsstand' },
  { href: WRITING_URL, text: "phareim.md — Petter's writing" },
]
const projects = [...writing, ...urlExits.filter(e => e.look !== 'terminal')]
const contacts = urlExits.filter(e => e.look === 'terminal')
</script>

<style>
.portal-landing {
  position: relative;
  width: 100%;
  height: var(--app-height, 100dvh);
  overflow: hidden;
}

/* Craft-paper chip to walk back up the exterior stairs to the traditional homepage. */
.portal-home-up {
  position: absolute;
  left: max(12px, var(--app-safe-left, 0px));
  bottom: calc(14px + var(--app-safe-bottom, 0px));
  z-index: 4;
  padding: 7px 11px 6px;
  font: 400 13px/16px var(--font-pixel);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #26182c;
  background: linear-gradient(180deg, #e08a4c 0 3px, #c8b28e 3px 4px, #f6efe2 4px 100%);
  border: 0;
  cursor: pointer;
  box-shadow:
    0 -2px 0 0 #26182c,
    0 2px 0 0 #26182c,
    -2px 0 0 0 #26182c,
    2px 0 0 0 #26182c,
    0 4px 0 0 #d8c3a2,
    0 6px 0 0 #26182c,
    0 8px 14px rgba(11, 6, 22, 0.35);
  transition: transform 0.12s ease, opacity 0.2s ease;
}

.portal-home-up:hover,
.portal-home-up:focus-visible {
  transform: translateY(-1px);
  outline: none;
}

/* Hide while paused, in dialog, or when a panel is open over the world. */
.portal-landing .zelda-canvas--paused ~ .portal-home-up,
.portal-landing .zelda-canvas--talking ~ .portal-home-up {
  opacity: 0;
  pointer-events: none;
}

/* On touch, sit cleanly at top-left below any status/hearts row so the top of the house stairs stays completely clear. */
.portal-home-up.portal-home-up--touch {
  top: calc(var(--app-safe-top, 0px) + 56px);
  left: max(12px, var(--app-safe-left, 0px));
  bottom: auto;
  transform: none;
}

.portal-home-up.portal-home-up--touch:hover,
.portal-home-up.portal-home-up--touch:focus-visible {
  transform: translateY(-1px);
}

.portal-landing .portal-hint,
.portal-landing .zelda-canvas.px16 ~ .portal-hint {
  position: absolute;
  left: 50%;
  bottom: calc(28px + var(--app-safe-bottom, 0px));
  z-index: 4;
  box-sizing: border-box;
  width: max-content;
  max-width: calc(100% - 24px);
  margin: 0;
  padding: 13px 18px 10px;
  transform: translateX(-50%);
  white-space: nowrap;
  text-align: center;
  pointer-events: none;
  /* Craft-Paper Cassette J-Card pill matching corner.ts (PAPER_CORNER_COLORS). */
  font: 400 16px/20px var(--font-pixel);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #26182c;
  text-shadow: 0 1px 0 rgba(255, 246, 229, 0.72);
  border: 0;
  border-image: none;
  border-radius: 0;
  background: linear-gradient(180deg, #e08a4c 0 4px, #c8b28e 4px 5px, #f6efe2 5px 52%, #e8d8bc 100%);
  box-shadow:
    0 -2px 0 0 #26182c,
    0 2px 0 0 #26182c,
    -2px 0 0 0 #26182c,
    2px 0 0 0 #26182c,
    0 4px 0 0 #d8c3a2,
    0 6px 0 0 #26182c,
    -2px 4px 0 0 #26182c,
    2px 4px 0 0 #26182c,
    0 10px 18px rgba(24, 12, 32, 0.36);
  opacity: 0;
  animation: portal-hint-in 0.6s ease 0.8s forwards;
  transition: opacity 0.5s ease;
}

@media (max-width: 560px) {
  .portal-landing .portal-hint,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint {
    white-space: normal;
    text-wrap: balance;
    font-size: 14px;
    line-height: 18px;
  }
}

/* On touch it is at the top, clear of the stick's side and the buttons: under the corner and the tag that hangs from it;
   on its side, between the hearts and the corner, which leave the middle free. */
.portal-landing .portal-hint.portal-hint--touch,
.portal-landing .zelda-canvas.px16 ~ .portal-hint.portal-hint--touch {
  top: calc(var(--app-safe-top, 0px) + 160px);
  bottom: auto;
}

@media (orientation: landscape) {
  .portal-landing .portal-hint.portal-hint--touch,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint.portal-hint--touch {
    top: calc(var(--app-safe-top, 0px) + 56px);
  }
}

.portal-landing .portal-hint.portal-hint--gone,
.portal-landing .zelda-canvas.px16 ~ .portal-hint.portal-hint--gone {
  animation: none;
  opacity: 0;
}

@keyframes portal-hint-in {
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .portal-landing .portal-hint,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint { animation-duration: 0s; }
}

/* The ending panel, centred over the world; only the world takes taps. */
.portal-end {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: grid;
  place-items: center;
  padding: 16px;
  pointer-events: none;
}

.portal-end-panel {
  box-sizing: border-box;
  max-width: min(100%, 560px);
  padding: 1.4em 1.8em 1.5em;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  font-family: var(--font-pixel);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  text-shadow: 2px 2px 0 #0b0616;
  background: rgba(11, 6, 22, 0.88);
  box-shadow: 0 -2px 0 0 #ff2fa0, 0 2px 0 0 #ff2fa0, -2px 0 0 0 #ff2fa0, 2px 0 0 0 #ff2fa0;
}

/* The striped synthwave sun, setting. */
.portal-end-sun {
  width: 120px;
  aspect-ratio: 2 / 1;
  margin: 0 auto 0.6em;
  /* Stepped half-disc and hard bands, like paintSun in themes/base/pixel/scenery.ts. */
  clip-path: polygon(0 100%, 0 80%, 4% 60%, 10% 40%, 18% 25%, 28% 12%, 40% 4%, 60% 4%, 72% 12%, 82% 25%, 90% 40%, 96% 60%, 100% 80%, 100% 100%);
  background:
    repeating-linear-gradient(180deg, transparent 0 58%, #0b0616 58% 61%, transparent 61% 67%, #0b0616 67% 71%, transparent 71% 77%, #0b0616 77% 82%, transparent 82% 88%, #0b0616 88% 94%),
    linear-gradient(180deg, #fff1b0 0 25%, #ffd23f 25% 45%, #ff8a3d 45% 70%, #ff2fa0 70%);
}

.portal-end-title {
  margin: 0 0 0.3em;
  font-size: 32px;
  font-weight: 400;
  line-height: 1.1;
  color: #ffd23f;
  text-shadow: 4px 4px 0 #0b0616;
}

.portal-end-time {
  margin: 0.2em 0 0.6em;
  font-size: 32px;
  color: var(--portal-accent);
  text-shadow: 4px 4px 0 #0b0616;
}

.portal-end-best {
  margin: 0 0 0.6em;
  font-size: 16px;
  color: #ffd23f;
}

.portal-end-note {
  margin: 0.6em 0 0;
  font-size: 16px;
  color: var(--portal-text-muted);
}

.portal-end-start {
  margin: 0.3em 0 0;
  font-size: 16px;
  color: var(--portal-pink);
  animation: portal-end-blink 1.1s steps(1) infinite;
}

@keyframes portal-end-blink {
  50% { opacity: 0.35; }
}

@media (prefers-reduced-motion: reduce) {
  .portal-end-note {
  margin: 0.6em 0 0;
  font-size: 16px;
  color: var(--portal-text-muted);
}

.portal-end-start { animation: none; }
}

/* Visually hidden, until a keyboard user tabs into a link. */
.portal-index:not(:focus-within) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.portal-index:focus-within {
  position: absolute;
  z-index: 10;
  top: 16px;
  left: 16px;
  max-width: min(360px, calc(100vw - 32px));
  max-height: calc(var(--app-height, 100dvh) - 32px);
  overflow: auto;
  padding: 16px 20px;
  background: var(--theme-card-bg);
  border: 1px solid var(--theme-card-border);
  border-radius: var(--theme-card-radius);
  box-shadow: 0 12px 40px var(--theme-card-shadow);
  color: var(--theme-text);
  font-family: var(--theme-font-body);
  font-size: 14px;
  line-height: 1.5;
}

.portal-index h1 {
  margin: 0 0 0.4em;
  font-size: 20px;
  font-weight: 500;
}

.portal-index h2 {
  margin: 1em 0 0.3em;
  font-family: var(--portal-mono);
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--theme-text-muted);
}

.portal-index p {
  margin: 0;
  color: var(--theme-text-muted);
}

.portal-index ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.portal-index a {
  color: var(--theme-accent);
  text-decoration: none;
}

.portal-index a:focus-visible {
  outline: 1px solid var(--theme-accent);
  outline-offset: 2px;
}
</style>
