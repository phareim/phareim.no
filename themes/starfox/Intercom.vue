<template>
  <Transition name="sf-intercom">
    <div
      v-if="line"
      :key="line.id"
      class="sf-intercom"
      :class="[`sf-intercom--${line.who}`, { 'sf-intercom--talking': typing, 'sf-intercom--pilot': !!pilot }]"
      :style="pilot ? { '--edge': pilot.trim } : undefined"
      role="status"
      aria-live="polite"
    >
      <div class="sf-intercom-portrait" aria-hidden="true">
        <img v-if="pilot" class="sf-intercom-pic" :src="pilot.portrait" width="40" height="40" alt="">
        <template v-else>
          <canvas :ref="el => paint(el, line?.who, 0)" class="sf-intercom-face sf-intercom-face--a" width="13" height="13" />
          <canvas :ref="el => paint(el, line?.who, 1)" class="sf-intercom-face sf-intercom-face--b" width="13" height="13" />
        </template>
      </div>
      <div class="sf-intercom-body">
        <p class="sf-intercom-who">{{ line.name ?? nameLine(line.who) }}</p>
        <p class="sf-intercom-text">
          <span>{{ line.text.slice(0, shown) }}</span><span v-if="typing" class="sf-intercom-caret">▶</span><span class="sf-intercom-ghost">{{ line.text.slice(shown) }}</span>
        </p>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * The Star Fox intercom (OPERATION NIGHTLIGHT, 2026-09-25): one line at a
 * time from the story director (story.ts), typed out in Neon Shrine's
 * dialog box, modelled on Galaga's Intercom.vue.
 *
 * Portraits: the animal pilots (the squad, wombat, cobra) show their 40×40
 * palette-snapped painting (public/starfox/pilots/<id>.png) at a whole
 * scale, 2× on wide screens and 1× in the compact panel, bobbing one image
 * pixel while they talk; the panel edge is their ship trim. Claude (gold
 * spark, lavender edge) and the Hollow (a ringed eye that glitches, violet
 * edge, jittering pink text) keep their drawn 13×13 portraits with a
 * two-frame talking beat. The name line comes from the director
 * ('HERON · WING 2', 'WOMBAT · HANGAR', 'COBRA · HOLLOW').
 *
 * The untyped remainder is laid out invisibly, so the panel never resizes
 * while typing. Top-left on wide screens (clear of the radio widget
 * top-right), full width just under the radio widget on phones (compact,
 * no name line), never over the bottom dock. Fixed; pointer-events none.
 *
 * Usage (Landing.vue; the director lives where the game clock is):
 *
 *   <Intercom :line="intercom" :shown="intercomShown" />
 *
 *   const director = createDirector({ reduced: prefersReducedMotion })
 *   const intercom = ref<{ id: number; who: Speaker; name: string; text: string } | null>(null)
 *   const intercomShown = ref(0)
 *   // every frame, after director.tick(dt) (skip the tick while paused):
 *   const cur = director.current()
 *   if ((cur?.id ?? 0) !== (intercom.value?.id ?? 0)) intercom.value = cur && { id: cur.id, who: cur.who, name: cur.name, text: cur.text }
 *   if ((cur?.shown ?? 0) !== intercomShown.value) intercomShown.value = cur?.shown ?? 0
 */
import { computed, onMounted } from 'vue'
import { PAL } from '~/themes/base/pixel/sprites'
import { PILOTS, nameLine, type PilotId, type Speaker } from './cast'

const props = defineProps<{
  line: { id: number; who: Speaker; text: string; name?: string } | null
  /** Characters typed so far. */
  shown: number
}>()

const typing = computed(() => !!props.line && props.shown < props.line.text.length)
const pilot = computed(() => (props.line ? PILOTS[props.line.who as PilotId] ?? null : null))

// Warm the cache so a pilot's first line does not open on an empty frame.
onMounted(() => {
  for (const p of Object.values(PILOTS)) new Image().src = p.portrait
})

const N = 13
const MID = 6

/** A drawn portrait as a 13×13 pixel map (PAL letters, '.' clear); frame 1 is the talking beat. */
function face(who: 'claude' | 'hollow' | 'shadow', frame: number): string[] {
  const grid = Array.from({ length: N }, () => Array<string>(N).fill('.'))
  const set = (x: number, y: number, ch: string) => { if (x >= 0 && y >= 0 && x < N && y < N) grid[y]![x] = ch }
  if (who === 'claude') {
    // Eight rays round a hot core, long and short alternating; they swap on the beat.
    const dirs = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
    dirs.forEach(([dx, dy], i) => {
      const len = i % 2 === frame ? 6 : 4
      for (let r = 2; r <= len; r++) set(MID + dx! * r, MID + dy! * r, r === len ? 'Y' : 'y')
    })
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) set(MID + x, MID + y, 'e')
    set(MID, MID, 'w')
  } else if (who === 'shadow') {
    // Shadow Wing Rival: horned obsidian/violet flight helm, crimson glowing visor, gold crest.
    const helm = [
      '..P.......P..',
      '.PPp.....pPP.',
      '.PppPpppPppP.',
      '..pPppppppP..',
      '..ppppppppp..',
      '..pkrrrrrkp..',
      '..pkrwkrwkp..',
      '..pkrrrrrkp..',
      '...ppppppp...',
      '...pPyyyPp...',
      '....ppppp....',
      '.....pPp.....',
      '.............',
    ]
    for (let y = 0; y < N; y++) {
      const row = helm[y]!
      for (let x = 0; x < N; x++) set(x, y, row[x]!)
    }
    if (frame) {
      // Talking beat: visor flares cyan-white at the glint and horns shimmer gold.
      set(5, 6, 'c'); set(9, 6, 'c')
      set(4, 6, 'w'); set(8, 6, 'w')
      set(2, 0, 'y'); set(10, 0, 'y')
      set(6, 9, 'w')
    }
  } else {
    // A dark ringed eye: outer ring, an almond lid, a hollow iris.
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.round(Math.hypot(x - MID, y - MID))
      if (d === 6) set(x, y, 'P')
      const u = (x - MID) / 5
      const lid = Math.round(3.2 * (1 - u * u))
      if (Math.abs(x - MID) <= 5 && Math.abs(y - MID) <= lid) {
        set(x, y, Math.abs(y - MID) === lid ? 'p' : 'k')
      }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - MID, y - MID)
      if (d > 1.2 && d <= 2.4) set(x, y, 'm')
    }
    set(MID, MID, 'k')
    set(MID + 1, MID - 1, 'w')
    if (frame) {
      // The glitch: three rows slip sideways, the lid tears.
      for (const [row, dx] of [[4, 2], [6, -1], [8, 1]] as const) {
        const r = grid[row]!
        grid[row] = r.map((_, x) => r[(x - dx + N) % N]!)
      }
      set(1, MID - 2, 'c')
      set(11, MID + 2, 'c')
    }
  }
  return grid.map(r => r.join(''))
}

// Called by Vue with the element on mount and null on unmount (when the
// line may already be gone).
function paint(el: unknown, who: Speaker | undefined, frame: number) {
  if ((who !== 'claude' && who !== 'hollow' && who !== 'shadow') || !(el instanceof HTMLCanvasElement) || el.dataset.who === who) return
  el.dataset.who = who
  const g = el.getContext('2d')
  if (!g) return
  g.clearRect(0, 0, N, N)
  face(who, frame).forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return
    g.fillStyle = PAL[ch] ?? '#ffffff'
    g.fillRect(x, y, 1, 1)
  }))
}
</script>

<style scoped>
/* Neon Shrine's dialog box (themes/zelda/render/hud.ts box()) at 2 CSS px
   per pixel: four offset shadows draw a one-pixel border with notched
   corners; the ::before line is the faint rule inside the top edge.
   Text width in font pixels is pinned by tests/starfox-story.test.mjs
   (desktop 171 = 460 − 26 padding − 80 portrait − 12 gap, over 2; a 375 px
   phone 144): change both together. */
.sf-intercom {
  --edge: #cfc6ff;
  position: fixed;
  z-index: 4;
  left: 18px;
  top: max(14px, var(--app-safe-top, 0px));
  /* Clear of the radio widget top-right (up to 340 px wide). */
  width: clamp(260px, calc(100vw - 400px), 460px);
  box-sizing: border-box;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 14px 12px 12px;
  background: rgba(11, 6, 22, 0.88);
  box-shadow: 0 -2px 0 0 var(--edge), 0 2px 0 0 var(--edge), -2px 0 0 0 var(--edge), 2px 0 0 0 var(--edge);
  pointer-events: none;
  font-family: var(--font-pixel);
  -webkit-font-smoothing: none;
}
.sf-intercom::before {
  content: '';
  position: absolute;
  left: 4px;
  right: 4px;
  top: 4px;
  height: 2px;
  background: var(--edge);
  opacity: 0.35;
}

.sf-intercom--hollow {
  --edge: #9a4ff0;
}
.sf-intercom--shadow {
  --edge: #ff3b5c;
}

.sf-intercom-portrait {
  position: relative;
  flex: none;
  width: 80px;
  height: 80px;
  overflow: hidden;
  background: #0b0616;
  box-shadow: 0 0 0 2px #1c1030;
}

/* Paintings: 40×40 at 2×. */
.sf-intercom-pic {
  display: block;
  width: 80px;
  height: 80px;
  image-rendering: pixelated;
}
.sf-intercom--talking .sf-intercom-pic {
  animation: sf-bob 0.36s steps(1) infinite;
}
@keyframes sf-bob {
  50% { transform: translateY(-2px); }
}
@keyframes sf-bob-1 {
  50% { transform: translateY(-1px); }
}

/* Drawn portraits: 13×13 at 6×. */
.sf-intercom-face {
  position: absolute;
  left: 1px;
  top: 1px;
  width: 78px;
  height: 78px;
  image-rendering: pixelated;
}
.sf-intercom-face--b {
  visibility: hidden;
}
.sf-intercom--talking .sf-intercom-face--a {
  animation: sf-face-a 0.32s steps(1) infinite;
}
.sf-intercom--talking .sf-intercom-face--b {
  animation: sf-face-b 0.32s steps(1) infinite;
}
/* The Hollow's eye glitches in bursts, not on an even beat. */
.sf-intercom--hollow.sf-intercom--talking .sf-intercom-face--a {
  animation: sf-glitch-a 0.9s steps(1) infinite;
}
.sf-intercom--hollow.sf-intercom--talking .sf-intercom-face--b {
  animation: sf-glitch-b 0.9s steps(1) infinite;
}
@keyframes sf-face-a {
  50% { visibility: hidden; }
}
@keyframes sf-face-b {
  50% { visibility: visible; }
}
@keyframes sf-glitch-a {
  20%, 30%, 70% { visibility: hidden; }
  25%, 40%, 80% { visibility: visible; }
}
@keyframes sf-glitch-b {
  20%, 30%, 70% { visibility: visible; }
  25%, 40%, 80% { visibility: hidden; }
}

/* Short landscape screens: a compact panel in the corner, portraits at 1×. */
@media (min-width: 641px) and (max-height: 520px) {
  .sf-intercom {
    left: 12px;
    top: max(10px, var(--app-safe-top, 0px));
    width: clamp(240px, calc(100vw - 400px), 380px);
    padding: 8px 10px 8px 8px;
    gap: 8px;
  }
  .sf-intercom::before { display: none; }
  .sf-intercom .sf-intercom-who { display: none; }
  .sf-intercom .sf-intercom-text { line-height: 18px; }
}

/* Phones: full width just under the radio widget; the portrait and the
   edge colour say who talks, the name line goes. */
@media (max-width: 640px) {
  .sf-intercom {
    left: 10px;
    right: 10px;
    width: auto;
    top: calc(max(12px, var(--app-safe-top, 0px)) + 48px);
    padding: 8px 10px 8px 8px;
    gap: 8px;
    background: rgba(11, 6, 22, 0.78);
  }
  .sf-intercom::before { display: none; }
  .sf-intercom .sf-intercom-who { display: none; }
  .sf-intercom .sf-intercom-text { line-height: 18px; }
}

@media (max-width: 640px), (min-width: 641px) and (max-height: 520px) {
  .sf-intercom-portrait { width: 40px; height: 40px; }
  .sf-intercom-pic { width: 40px; height: 40px; }
  .sf-intercom-face { left: 0; top: 0; width: 39px; height: 39px; }
  .sf-intercom--talking .sf-intercom-pic { animation-name: sf-bob-1; }
}

.sf-intercom-body {
  min-width: 0;
  flex: 1;
}

.sf-intercom-who {
  margin: 0 0 6px;
  font-size: 16px;
  line-height: 1;
  color: var(--edge);
  text-shadow: 2px 2px 0 #0b0616;
}

.sf-intercom-text {
  margin: 0;
  font-size: 16px;
  line-height: 22px;
  color: #fff4ff;
  text-shadow: 2px 2px 0 #3a1a4a;
  text-align: left;
  text-transform: uppercase;
}
.sf-intercom--hollow .sf-intercom-text {
  color: #ff8ae0;
}
.sf-intercom--hollow.sf-intercom--talking .sf-intercom-text {
  animation: sf-hollow-jitter 0.18s steps(2) infinite;
}
@keyframes sf-hollow-jitter {
  0% { transform: translateX(0); }
  50% { transform: translateX(2px); text-shadow: -2px 0 0 rgba(47, 243, 255, 0.6), 2px 2px 0 #3a1a4a; }
}

.sf-intercom-caret {
  color: var(--edge);
  animation: sf-caret 0.5s steps(2) infinite;
}
@keyframes sf-caret {
  50% { opacity: 0; }
}

.sf-intercom-ghost {
  visibility: hidden;
}

.sf-intercom-enter-active {
  transition: opacity 0.24s steps(3), transform 0.24s steps(3);
}
.sf-intercom-leave-active {
  transition: opacity 0.2s steps(2);
}
.sf-intercom-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}
.sf-intercom-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .sf-intercom--talking .sf-intercom-pic,
  .sf-intercom--talking .sf-intercom-face--a,
  .sf-intercom--talking .sf-intercom-face--b,
  .sf-intercom--hollow.sf-intercom--talking .sf-intercom-face--a,
  .sf-intercom--hollow.sf-intercom--talking .sf-intercom-face--b,
  .sf-intercom--hollow.sf-intercom--talking .sf-intercom-text,
  .sf-intercom-caret {
    animation: none;
  }
  .sf-intercom-enter-active { transition: opacity 0.2s; }
  .sf-intercom-enter-from { transform: none; }
}
</style>
