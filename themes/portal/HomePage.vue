<template>
  <!-- The front page's words over the world. `site--placed`: the world is drawn, and the links lie over their signs. -->
  <div ref="root" class="site" :class="{ 'site--placed': placed }" :inert="!active">
    <div class="site-sky" aria-hidden="true" />
    <div ref="copy" class="site-copy">
      <div class="site-wrap">
        <!-- (The editable file's own markup: `homepage.html`.) -->
        <section class="site-intro" :class="{ 'site-intro--away': spot }" v-html="page.introHtml" />
        <section class="site-spot" aria-live="polite">
          <div v-if="spot" :key="spot.id" class="site-spot-in" :style="{ '--accent': spot.accent }">
            <div v-html="spot.detailsHtml" />
            <a v-if="spot.href" class="site-cta" :href="spot.href" target="_blank" rel="noopener noreferrer">
              {{ spot.cta }} <span aria-hidden="true">&#8599;</span>
            </a>
          </div>
        </section>
      </div>
    </div>

    <nav ref="links" class="site-links" aria-label="Profiles">
      <a
        v-for="(s, i) in page.spots"
        :key="s.id"
        :href="s.href || undefined"
        target="_blank"
        rel="me noopener noreferrer"
        class="site-link"
        :class="{ 'site-link--on': i === at }"
        :style="{ '--accent': s.accent }"
      ><span>{{ s.label }}</span></a>
    </nav>

    <button ref="down" type="button" class="site-down" :title="page.stairs.subtitle" @click="emit('down')">
      <span>{{ page.stairs.title }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3v17M5 13.5l7 7 7-7" /></svg>
    </button>

    <!-- Subtle navigation whisper on the terrace: fades in gently once the world is up, gone on the first step. -->
    <p
      ref="nudge"
      class="site-nudge"
      :class="{ 'site-nudge--gone': moved || !active }"
      aria-hidden="true"
    >
      <template v-if="touch">
        <span class="site-nudge-stick"><span class="site-nudge-dot" /></span>
        <span>Drag anywhere to walk</span>
      </template>
      <template v-else>
        <span class="site-nudge-keys">
          <kbd>&#8592;</kbd><kbd>&#8593;</kbd><kbd>&#8595;</kbd><kbd>&#8594;</kbd>
        </span>
        <span>Walk around</span>
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * The front page's words: Petter's name and lines, a link for each profile, and the arrow down to the Neon Coast. What
 * is under them is the world itself (`zelda/Zelda.vue`): the terrace on Petter's house, its signs and the hero. The
 * text is `homepage.html`, read by `homepageParser.ts`. `place` is called with every picture of the world: the links go
 * where their signs are, and as the hero walks down the stairs the words roll off the top of the screen with the sky.
 */
import type { ParsedHomepage } from './homepageParser'
import { SIGN_Z, STAIRS, STAIR_MID, TERRACE, signX } from '~/themes/zelda/world/stairs'

const props = defineProps<{
  page: ParsedHomepage
  /** The page is up: its links can be reached. */
  active: boolean
  /** The sign the hero stands before, -1 for none. */
  at: number
  /** The visitor has already walked the hero: the subtle hint stays hidden. */
  moved?: boolean
}>()
const emit = defineEmits<{ down: [] }>()

const { isTouch } = useInputMode()
const coarse = ref(false)
const touch = computed(() => isTouch.value || coarse.value)
onMounted(() => {
  try { coarse.value = window.matchMedia('(hover: none) and (pointer: coarse)').matches } catch { /* ignore */ }
})

const root = ref<HTMLElement | null>(null)
const copy = ref<HTMLElement | null>(null)
const links = ref<HTMLElement | null>(null)
const down = ref<HTMLElement | null>(null)
const nudge = ref<HTMLElement | null>(null)
const placed = ref(false)
const spot = computed(() => props.page.spots[props.at] ?? null)

/** How high a sign stands over the terrace, tiles, and how much room a label takes above it, px. */
const SIGN_H = 2.25
const LABEL = 25

function place(k: number, at: ((x: number, y: number, up: number) => { x: number; y: number }) | null) {
  if (!root.value || !copy.value || !links.value || !down.value) return
  root.value.style.visibility = k > 0 ? '' : 'hidden'
  if (k <= 0) return
  copy.value.style.transform = `translate3d(0, ${((k - 1) * 105).toFixed(2)}%, 0)`
  const seen = String(Math.max(0, Math.min(1, k * 2.5 - 1.5)))
  if (placed.value || k < 1) {
    links.value.style.opacity = down.value.style.opacity = seen
    if (nudge.value && k < 1) nudge.value.style.opacity = seen
  }
  if (!at) return
  placed.value = true
  // (The arrow hangs on the roof over the doorway the stairs come out of.)
  const door = at(STAIR_MID, STAIRS.z1, 1.9)
  down.value.style.top = `${door.y.toFixed(1)}px`
  down.value.style.left = `${door.x.toFixed(1)}px`
  // Keep the subtle navigation hint clear of the down arrow on short viewports.
  if (nudge.value) {
    const tight = window.innerHeight - door.y < 52
    nudge.value.classList.toggle('site-nudge--side', tight)
  }
  Array.from(links.value.children).forEach((el, i) => {
    const foot = at(signX(i), SIGN_Z, TERRACE.y)
    const top = at(signX(i), SIGN_Z, TERRACE.y + SIGN_H)
    const s = (el as HTMLElement).style
    s.transform = `translate(-50%, 0) translate(${foot.x.toFixed(1)}px, ${(top.y - LABEL).toFixed(1)}px)`
    s.height = `${(foot.y - top.y + LABEL).toFixed(1)}px`
    s.minWidth = `${(at(signX(i + 1), SIGN_Z, TERRACE.y).x - foot.x).toFixed(1)}px`
  })
}
defineExpose({ place })
</script>

<style>
.site {
  --ink: #fff6e5;
  --quiet: #e6d3ea;
  position: absolute;
  inset: 0;
  z-index: 5;
  overflow: hidden;
  pointer-events: none;
  color: var(--ink);
  font-family: var(--font-person, system-ui, sans-serif);
}

.site a,
.site button { pointer-events: auto; }

/* Plain night until the world is drawn: then page and world come up together. Where the world never comes (no WebGL, no
   script) the words come by themselves after a while, over a dusk of their own. */
.site:not(.site--placed) > :not(.site-sky) {
  opacity: 0;
  animation: site-late 0.4s ease 8s forwards;
}

.site--placed > :not(.site-sky) { animation: site-late 0.4s ease; }

@keyframes site-late {
  from { opacity: 0; }
  to { opacity: 1; }
}

.site-sky {
  position: absolute;
  inset: 0;
  background: #160e37;
  transition: opacity 0.4s ease;
}

.site-sky::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #1c1544 0%, #3a2466 34%, #8e4a8e 50%, #3a2450 62%, #1a1030 100%);
  opacity: 0;
  animation: site-late 0.4s ease 8s forwards;
}

.site--placed .site-sky::after { animation: none; }

.site--placed .site-sky { opacity: 0; }

/* ---- The words ---- */
.site-copy {
  position: absolute;
  inset: 0 0 auto;
  height: 42%;
  background: linear-gradient(180deg, rgba(18, 11, 48, 0.6) 0%, rgba(18, 11, 48, 0.4) 70%, rgba(18, 11, 48, 0) 100%);
}

.site-wrap {
  position: relative;
  box-sizing: border-box;
  height: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: calc(var(--app-safe-top, 0px) + clamp(16px, 3.4vh, 32px)) calc(var(--app-safe-right, 0px) + clamp(20px, 4vw, 48px)) 0 calc(var(--app-safe-left, 0px) + clamp(20px, 4vw, 48px));
}

.site p,
.site h1,
.site h2,
.site ul { margin: 0; padding: 0; }

/* The first line is the page's own bar: whose site it is, and where. */
.site .hp-eyebrow {
  font-size: 17px;
  font-weight: 600;
  line-height: 24px;
  letter-spacing: -0.01em;
}

.site .hp-meta {
  position: absolute;
  top: calc(var(--app-safe-top, 0px) + clamp(16px, 3.4vh, 32px));
  right: calc(var(--app-safe-right, 0px) + clamp(20px, 4vw, 48px));
  font-size: 14px;
  line-height: 24px;
  color: var(--quiet);
}

.site h1 {
  margin-top: clamp(20px, 6vh, 60px);
  font-size: clamp(2.75rem, min(7.4vw, 11vh), 6.5rem);
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.035em;
}

/* (Before a sign, its own words stand under the bar.) */
.site-intro--away > :not(.hp-eyebrow):not(.hp-meta) { display: none; }
.site-spot-in { margin-top: clamp(8px, 2.4vh, 24px); }

.site h2 {
  font-size: clamp(2rem, min(4.6vw, 6.4vh), 3.25rem);
  font-weight: 500;
  line-height: 1.05;
  letter-spacing: -0.03em;
}

.site .hp-lead {
  max-width: 46em;
  margin-top: clamp(10px, 2vh, 18px);
  font-size: clamp(1.0625rem, 1.7vw, 1.3125rem);
  font-weight: 400;
  line-height: 1.45;
  text-wrap: pretty;
}

.site .hp-handle {
  font-size: 15px;
  line-height: 24px;
  color: var(--quiet);
}

.site-spot-in { animation: site-in 0.18s ease-out; }

.site-spot .hp-tags {
  display: none;
  flex-wrap: wrap;
  gap: 2px 18px;
  margin-top: 8px;
  list-style: none;
  font-size: 14px;
  line-height: 22px;
  color: var(--quiet);
}

.site-cta {
  display: inline-block;
  margin-top: clamp(10px, 2vh, 18px);
  padding: 9px 16px;
  font-size: 16px;
  font-weight: 500;
  line-height: 22px;
  color: #1d1230;
  text-decoration: none;
  background: var(--ink);
  border-radius: 4px;
}

.site-cta:hover { background: #ffffff; }

@keyframes site-in {
  from { opacity: 0; transform: translateY(6px); }
}

/* ---- The links: a row of words until the world is here, then each over its sign ---- */
.site-links {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  gap: clamp(8px, 2vw, 28px);
  padding: 54vh 12px 0;
}

.site--placed .site-links { display: block; padding: 0; }

.site-link {
  height: 24px;
  color: var(--ink);
  text-align: center;
  text-decoration: none;
  white-space: nowrap;
  font-size: 15px;
  font-weight: 500;
  line-height: 20px;
  -webkit-tap-highlight-color: transparent;
}

.site--placed .site-link {
  position: absolute;
  top: 0;
  left: 0;
}

.site-link span {
  padding: 1px 5px 2px;
  border-radius: 3px;
  text-shadow: 0 1px 6px rgba(18, 11, 48, 0.9), 0 0 2px rgba(18, 11, 48, 0.8);
}

.site-link:hover span,
.site-link--on span {
  color: #1d1230;
  text-shadow: none;
  background: var(--ink);
}

/* ---- Down to the coast ---- */
.site-down {
  position: absolute;
  bottom: calc(var(--app-safe-bottom, 0px) + clamp(12px, 2.6vh, 24px));
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  box-sizing: content-box;
  width: 7.6em;
  padding: 8px 14px 6px;
  text-align: center;
  text-wrap: balance;
  color: var(--ink);
  font: inherit;
  font-size: 16px;
  font-weight: 500;
  line-height: 20px;
  letter-spacing: -0.01em;
  background: rgba(24, 14, 52, 0.82);
  border: 0;
  border-radius: 6px;
  transform: translateX(-50%);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.site--placed .site-down {
  bottom: auto;
  transform: translate(-50%, -100%);
}

.site-down svg {
  flex: none;
  width: 26px;
  height: 26px;
  fill: none;
  stroke: #ffd23f;
  stroke-width: 2.4;
  stroke-linecap: square;
}

.site-down:hover { background: #180e34; }
.site-down:hover svg { transform: translateY(3px); }
.site-down svg { transition: transform 0.15s ease; }

/* ---- Subtle navigation hint on the terrace ---- */
.site-nudge {
  position: absolute;
  left: 50%;
  bottom: calc(var(--app-safe-bottom, 0px) + clamp(12px, 2.2vh, 22px));
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(18, 11, 48, 0.42);
  font-size: 12.5px;
  font-weight: 400;
  line-height: 18px;
  letter-spacing: 0.01em;
  color: rgba(255, 246, 229, 0.82);
  text-shadow: 0 1px 6px rgba(14, 8, 34, 0.9);
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.45s ease;
}

.site-nudge.site-nudge--side {
  left: calc(var(--app-safe-left, 0px) + 16px);
  transform: none;
}

.site--placed .site-nudge:not(.site-nudge--gone) {
  animation: site-nudge-in 0.7s ease 1.1s forwards;
}

.site-nudge.site-nudge--gone {
  animation: none;
  opacity: 0;
}

@keyframes site-nudge-in {
  to { opacity: 1; }
}

.site-nudge-keys {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.site-nudge-keys kbd {
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  padding: 0 2px;
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 10px;
  line-height: 1;
  color: rgba(255, 246, 229, 0.88);
  border: 1px solid rgba(255, 246, 229, 0.32);
  border-radius: 3px;
  background: rgba(255, 246, 229, 0.08);
}

/* Tiny translucent thumb-ring hinting at the invisible floating stick on touch. */
.site-nudge-stick {
  position: relative;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.25px solid rgba(255, 246, 229, 0.45);
  background: rgba(255, 246, 229, 0.06);
  display: grid;
  place-items: center;
}

.site-nudge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(255, 246, 229, 0.88);
  animation: site-stick-glide 2.6s ease-in-out infinite;
}

@keyframes site-stick-glide {
  0%, 100% { transform: translate(0, 0); }
  25% { transform: translate(4px, 0); }
  55% { transform: translate(-4px, 1px); }
  80% { transform: translate(0, 4px); }
}

.site a:focus-visible,
.site button:focus-visible {
  outline: 3px solid #ffd23f;
  outline-offset: 3px;
}

@media (max-width: 620px), (max-height: 560px) {
  /* (No room for the button under the text: it stands beside the name.) */
  .site-spot-in { position: relative; }
  .site-cta { position: absolute; top: 22px; right: 0; margin: 0; padding: 7px 11px; font-size: 14px; line-height: 20px; }
}

@media (max-width: 620px) {
  .site-link { font-size: 10.5px; letter-spacing: -0.01em; }
  .site-link span { padding: 1px 2px 2px; }
  .site-links { gap: 9px; }
  .site .hp-meta { font-size: 12px; max-width: 14em; text-align: right; line-height: 17px; }
  .site-down { font-size: 14px; line-height: 16px; padding: 6px 8px 3px; }
  .site-down svg { width: 18px; height: 18px; }
}

@media (min-width: 621px) and (min-height: 880px) {
  .site-spot .hp-tags { display: flex; }
}

@media (max-width: 360px) {
  .site h1 { margin-top: 12px; font-size: 2.5rem; }
  .site .hp-lead { margin-top: 6px; font-size: 15px; line-height: 1.35; }
  .site-link { font-size: 9px; letter-spacing: -0.02em; }
}

/* A phone on its side. */
@media (max-height: 480px) {
  .site h1 { margin-top: 2px; font-size: 2.25rem; }
  .site h2 { font-size: 1.75rem; }
  .site-spot-in { margin-top: 2px; }
  .site-spot .hp-handle { display: none; }
  .site-cta { top: 0; }
  .site-link { font-size: 12px; }
  .site .hp-lead { max-width: none; margin-top: 4px; font-size: 14.5px; line-height: 20px; }
  .site-down { flex-direction: row; gap: 8px; width: 13.5em; padding: 5px 12px; font-size: 14px; line-height: 17px; }
  .site-down svg { width: 22px; height: 22px; }
}

@media (prefers-reduced-motion: reduce) {
  .site-spot-in,
  .site-nudge-dot { animation: none; }
  .site-nudge.site-nudge--side {
  left: calc(var(--app-safe-left, 0px) + 16px);
  transform: none;
}

.site--placed .site-nudge:not(.site-nudge--gone) { animation-duration: 0s; animation-delay: 0s; }
  .site-sky,
  .site-down svg,
  .site-nudge { transition: none; }
}
</style>
