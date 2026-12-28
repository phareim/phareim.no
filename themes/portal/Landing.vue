<template>
  <main ref="landing" class="portal-landing" @pointerdown.capture="onSquarePointer">
    <!-- The world, and over it the front page while the hero stands on the terrace. One picture, one hero. -->
    <Zelda
      :home="startHome"
      :go="go"
      @moved="onMoved"
      @phase="p => phase = p"
      @result="onResult"
      @home="onHome"
      @front="onFront"
      @sign="i => sign = i"
      @open="openSign"
      @near="onNearTheme"
    />
    <HomePage ref="site" :page="page" :active="atHome" :at="sign" :moved="moved" />

    <template v-if="!atHome">
      <p
        class="portal-hint"
        :class="{ 'portal-hint--touch': isTouch, 'portal-hint--gone': movedSquare || phase !== 'play' }"
        aria-hidden="true"
      >
        {{ hint(`ARROWS TO WALK · ${talkKey} TO TALK`, 'DRAG TO WALK · TAP TO TALK') }}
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

<script lang="ts">
/**
 * Pure portal-boundary helpers (tested directly in `tests/portal-homepage.test.mjs`):
 * - `isSquareLabel`: true only when the HUD chart reports the `PHAREIM.NO` town square
 *   (false inside dungeons, interiors, side views, Wildwood, Paperwood, or out on the coast road).
 * - `decideBackAction`: browser Back climbs the stairs only from the square; away from the
 *   square it keeps `/?coast=1` and opens the pause menu instead of yanking iPhone players out.
 * - `shouldDismissSquareHint`: arms plaza hint dismissal only once the hero is off the stairs.
 */
export function isSquareLabel(mapLabel: string | null | undefined, awayOut = false): boolean {
  if (awayOut || !mapLabel) return false
  return /\bphareim\.no\b/i.test(mapLabel)
}

export type PortalBackAction = 'stairs' | 'pause' | 'stay'

export function decideBackAction(opts: {
  atHome: boolean
  onCoast: boolean
  phase: 'play' | 'won'
  onSquare: boolean
  paused: boolean
  panel: boolean
  talking: boolean
}): PortalBackAction {
  if (opts.onCoast || opts.atHome || opts.onSquare) return 'stairs'
  if (opts.phase !== 'play' || opts.paused || opts.panel || opts.talking) return 'stay'
  return 'pause'
}

export function shouldDismissSquareHint(opts: {
  atHome: boolean
  movedSquare: boolean
  phase: 'play' | 'won'
  frontK: number
  paused: boolean
  panel: boolean
}): boolean {
  return !opts.atHome && !opts.movedSquare && opts.phase === 'play' && opts.frontK <= 0.01 && !opts.paused && !opts.panel
}

export interface BuildMeta {
  id: string
  timestamp?: number
}

export interface PreloadDeps {
  saveData?: boolean
  onLine?: boolean
  dev?: boolean
  buildId: string
  latestUrl: string
  load: () => Promise<unknown>
  fetchLatest?: (url: string) => Promise<BuildMeta | null>
  onManifestUpdate?: (meta: { id: string; timestamp: number }) => void | Promise<void>
  schedule?: (fn: () => void) => void
}

/**
 * Warms a theme's async landing + stylesheet chunks when the hero nears its cabinet (P9).
 * Skips under Data Saver (`saveData`); if the fetch fails while online and the server is on
 * a newer deploy, fires Nuxt's `app:manifest:update` hook so pressing A on the cabinet turns
 * into a clean full load of the new deploy instead of hitting a stale chunk 404.
 */
export function preloadThemeOnNear(deps: PreloadDeps): void {
  if (deps.saveData) return
  const run = () => {
    void deps.load().catch(async () => {
      if (deps.dev || deps.onLine === false || !deps.buildId || !deps.fetchLatest) return
      try {
        const meta = await deps.fetchLatest(`${deps.latestUrl}?${Date.now()}`)
        if (meta?.id && meta.id !== deps.buildId) {
          await deps.onManifestUpdate?.({ id: meta.id, timestamp: meta.timestamp ?? Date.now() })
        }
      } catch { /* offline or mid-deploy: asyncTheme's fallback checks again on launch */ }
    })
  }
  if (deps.schedule) deps.schedule(run)
  else run()
}
</script>

<script setup lang="ts">
/**
 * The Portal's page: the world (town, coast and Neon Shrine, `zelda/Zelda.vue`)
 * fills the locked viewport, with the front page's words over it while the hero
 * is up on the terrace (`HomePage.vue`), a hint says how to walk until the first step,
 * the ending panel shows when the quest is won, and a hidden index carries
 * the same places as real links. The links' addresses come from the world's
 * exits, so the town and the index cannot drift apart; the newsstand's two
 * come from `zelda/newsLinks.ts`, where the stand's own addresses live.
 */
import { profile } from '~/themes/content'
import { allThemes, liveThemes } from '~/themes'
import HomePage from './HomePage.vue'
import homepageRaw from '~/homepage.html?raw'
import { parseHomepageHtml } from './homepageParser'
import { SIGNS } from '~/themes/zelda/world/stairs'
import { worldExits } from '~/themes/zelda/world/core'
import { NEWS_BASE, WRITING_URL } from '~/themes/zelda/newsLinks'
import { formatPlayTime } from '~/themes/zelda/progress'
import { actionOf, keyboardKeys, onKeysChange, stepOf } from '~/themes/zelda/bindings'
import { setTreeCounts } from '~/themes/zelda/render/tree'

const Zelda = defineAsyncComponent(() => import('~/themes/zelda/Zelda.vue'))

const route = useRoute()
const router = useRouter()
const nuxtApp = useNuxtApp()
const { app: appCfg } = useRuntimeConfig()
const latestBuildUrl = `${appCfg.baseURL.replace(/\/$/, '')}${appCfg.buildAssetsDir}builds/latest.json`
let manifestFlagged = false
const { isTouch, hint } = useInputMode()
const talkKey = ref(keyboardKeys().a)
let stopKeys: (() => void) | null = null

// The front page (`homepage.html`), and its profiles' signs for the world to put up.
const page = parseHomepageHtml(homepageRaw)
SIGNS.splice(0, SIGNS.length, ...page.spots.map(s => ({ icon: s.icon, color: s.accent })))

/** `/` is the front page; `/?coast=1` (and the game's old address) is the town. */
const onCoast = () => route.query.coast === '1' || route.query.theme === 'zelda'
/** Back from a game: the hero stands where he left, not on the terrace. */
const cameBack = () => { try { return !!sessionStorage.getItem('portal.return') } catch { return false } }
const startHome = !onCoast()
const atHome = ref(startHome)
const landing = ref<HTMLElement | null>(null)
const site = ref<InstanceType<typeof HomePage> | null>(null)
const sign = ref(-1)
const go = ref<{ to: 'home' | 'coast'; n: number }>({ to: 'coast', n: 0 })

const moved = ref(false)
// Separate from `moved` (terrace nudge): someone who walked down the stairs still sees the plaza walk/talk hint until they act on the square.
const movedSquare = ref(false)
let frontK = startHome ? 1 : 0
const phase = ref<'play' | 'won'>('play')
const result = ref<{ elapsed: number; best: number | null } | null>(null)
const isNewBest = computed(() => !!result.value && result.value.best !== null && result.value.best === result.value.elapsed)

function onResult(r: { elapsed: number; best: number | null }) {
  result.value = r
}

function onFront(k: number, at: ((x: number, y: number, up: number) => { x: number; y: number }) | null) {
  frontK = k
  site.value?.place(k, at)
}

function onMoved() {
  moved.value = true
  if (!atHome.value && frontK <= 0.01) movedSquare.value = true
}

function squareCanvasState() {
  const canvas = landing.value?.querySelector('.zelda-canvas')
  return {
    paused: !!canvas?.classList.contains('zelda-canvas--paused'),
    panel: !!canvas?.classList.contains('zelda-canvas--panel'),
    talking: !!canvas?.classList.contains('zelda-canvas--talking'),
  }
}

function onSquareKey(e: KeyboardEvent) {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  if ((e.target as HTMLElement | null)?.closest('.portal-index')) return
  if (stepOf(e.code) === null && actionOf(e.code) !== 'a') return
  const { paused, panel } = squareCanvasState()
  if (shouldDismissSquareHint({ atHome: atHome.value, movedSquare: movedSquare.value, phase: phase.value, frontK, paused, panel })) {
    movedSquare.value = true
  }
}

function onSquarePointer(e: PointerEvent) {
  const el = e.target as HTMLElement | null
  if (e.pointerType === 'mouse' && (e.button !== 0 || !el?.closest('.zelda-deck'))) return
  if (el?.closest('.portal-index, .zelda-corner, .zelda-esc')) return
  const { paused, panel } = squareCanvasState()
  if (shouldDismissSquareHint({ atHome: atHome.value, movedSquare: movedSquare.value, phase: phase.value, frontK, paused, panel })) {
    movedSquare.value = true
  }
}

function isOnSquare(): boolean {
  let awayOut = false
  try { awayOut = sessionStorage.getItem('zelda.out') === '1' } catch { /* ignore */ }
  const label = landing.value?.querySelector('.zelda-mini')?.getAttribute('aria-label')
  return isSquareLabel(label, awayOut)
}

function openPause() {
  landing.value?.querySelector<HTMLButtonElement>('.zelda-chip:not(:disabled)')?.click()
}

/** Have the hero walk the stairs, down or up. */
function walk(to: 'home' | 'coast') {
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  go.value = { to, n: go.value.n + 1 }
}

/** The address is changing because the hero walked, not the other way round. */
let walked = false
let stopGuard: (() => void) | null = null

/** The hero has gone down to the town or come up from it: the address follows, so the browser's Back takes the stairs too. */
function onHome(on: boolean) {
  atHome.value = on
  if (on === !onCoast()) return
  walked = true
  if (!on) { void router.push({ path: '/', query: { coast: '1' } }).finally(() => { walked = false }); return }
  if ((window.history.state as { back?: unknown } | null)?.back === '/') router.back()
  else void router.push('/').finally(() => { walked = false })
}

function openSign(i: number) {
  const href = page.spots[i]?.href
  if (href) window.open(href, '_blank', 'noopener,noreferrer')
}

function onNearTheme(id: string) {
  const target = allThemes.find(t => t.id === id)
  if (!target?.load) return
  const saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  preloadThemeOnNear({
    saveData,
    onLine: navigator.onLine !== false,
    dev: import.meta.dev,
    buildId: appCfg.buildId,
    latestUrl: latestBuildUrl,
    load: target.load,
    fetchLatest: async (url) => {
      if (manifestFlagged) return null
      const r = await fetch(url, {
        cache: 'no-store',
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined,
      })
      return r.ok ? (await r.json() as BuildMeta) : null
    },
    onManifestUpdate: async (meta) => {
      if (manifestFlagged) return
      manifestFlagged = true
      await nuxtApp.hooks.callHook('app:manifest:update', meta)
    },
    schedule: (fn) => {
      if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 2000 })
      else window.setTimeout(fn, 300)
    },
  })
}

onMounted(() => {
  stopKeys = onKeysChange(() => { talkKey.value = keyboardKeys().a })
  stopGuard = router.beforeEach((to) => {
    // (The hero went first, and the address after him.)
    if (walked) { walked = false; return true }
    // (Off to another route or arcade game: the page is leaving.)
    if (to.path !== '/' || (to.query.theme && to.query.theme !== 'zelda')) return true
    const coast = to.query.coast === '1' || to.query.theme === 'zelda'
    const { paused, panel, talking } = squareCanvasState()
    const action = decideBackAction({
      atHome: atHome.value,
      onCoast: coast,
      phase: phase.value,
      onSquare: isOnSquare(),
      paused,
      panel,
      talking,
    })
    if (action === 'stairs') { walk(coast ? 'coast' : 'home'); return true }
    // Away from the town square: abort Back so vue-router restores `/?coast=1` atomically
    // without yanking an iPhone player out of a dungeon or interior; open the pause menu when play is live.
    if (action === 'pause') openPause()
    return false
  })
  window.addEventListener('keydown', onSquareKey)
  if (cameBack()) { atHome.value = false; moved.value = true; movedSquare.value = true; frontK = 0 }
  void loadTree()
  countVisit()
})

onBeforeUnmount(() => {
  stopKeys?.()
  stopKeys = null
  stopGuard?.()
  stopGuard = null
  window.removeEventListener('keydown', onSquareKey)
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
  transition: opacity 0.5s ease, background 0.25s ease, color 0.25s ease, box-shadow 0.25s ease;
}

/* Cassette Side B ("then"): shift the J-Card hint from warm kraft paper to dark CRT phosphor matching the corner card. */
.portal-landing .zelda-canvas--side-b ~ .portal-hint {
  color: #e8f8ff;
  text-shadow: 0 2px 0 #090616;
  background: linear-gradient(180deg, #2ff3ff 0 3px, #ff2fa0 3px 5px, #120d2a 5px 55%, #0b0618 100%);
  box-shadow:
    0 -2px 0 0 #2ff3ff,
    0 2px 0 0 #2ff3ff,
    -2px 0 0 0 #2ff3ff,
    2px 0 0 0 #2ff3ff,
    0 4px 0 0 #1b1138,
    0 6px 0 0 #090616,
    -2px 4px 0 0 #090616,
    2px 4px 0 0 #090616,
    0 10px 22px rgba(9, 6, 22, 0.58);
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

/* On touch (or coarse-pointer phones even if a hardware key fires) it sits at the top, clear of the stick and pads:
   under the corner and its tag; on its side, between the hearts and the corner, which leave the middle free. */
.portal-landing .portal-hint.portal-hint--touch,
.portal-landing .zelda-canvas.px16 ~ .portal-hint.portal-hint--touch {
  top: calc(var(--app-safe-top, 0px) + 160px);
  bottom: auto;
}

@media (hover: none) and (pointer: coarse) {
  .portal-landing .portal-hint,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint {
    top: calc(var(--app-safe-top, 0px) + 160px);
    bottom: auto;
  }
}

@media (orientation: landscape) {
  .portal-landing .portal-hint.portal-hint--touch,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint.portal-hint--touch {
    top: calc(var(--app-safe-top, 0px) + 56px);
  }
}

@media (hover: none) and (pointer: coarse) and (orientation: landscape) {
  .portal-landing .portal-hint,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint {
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

.portal-end-start {
  margin: 0.3em 0 0;
  font-size: 16px;
  color: var(--portal-pink);
  animation: portal-end-blink 1.1s steps(1) infinite;
}

@keyframes portal-end-blink {
  50% { opacity: 0.35; }
}

.portal-end-note {
  margin: 0.6em 0 0;
  font-size: 16px;
  color: var(--portal-text-muted);
}

.portal-end-time {
  font-variant-numeric: tabular-nums;
}

@media (prefers-reduced-motion: reduce) {
  .portal-end-start { animation: none; }
  .portal-landing .portal-hint,
  .portal-landing .zelda-canvas.px16 ~ .portal-hint { transition: none; }
}

/* Visually hidden, until a keyboard user tabs into a link. */
.portal-index:not(:focus-within) {
  position: absolute;
  top: 0;
  left: 0;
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
