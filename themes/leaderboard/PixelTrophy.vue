<template>
  <!-- Crisp pixel-art arcade emblems in Neon Shrine's palette (shape-rendering="crispEdges"). -->
  <svg
    v-if="kind === 'crown'"
    class="lb-trophy"
    :class="[`lb-trophy--${tone}`, { 'lb-trophy--gleam': gleam }]"
    viewBox="0 0 11 9"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <!-- Dark pixel outline -->
    <path fill="#0b0616" d="M0 1h2v1h1v1h1V1h1V0h1v1h1v2h1V2h1V1h2v7h-1v1H1V8H0z" />
    <!-- Crown body -->
    <path :fill="pal.mid" d="M1 2h1v2h1v1h1V3h1V1h1v2h1v2h1V4h1V2h1v5H1z" />
    <!-- Top highlight tips -->
    <path :fill="pal.hi" d="M1 2h1v1H1zM5 1h1v2H5zM9 2h1v1H9zM2 5h7v1H2z" />
    <!-- Bottom band shadow -->
    <path :fill="pal.lo" d="M1 7h9v1H1z" />
    <!-- Center & side jewels -->
    <rect x="5" y="5" width="1" height="1" :fill="pal.gem" />
    <rect x="2" y="6" width="1" height="1" :fill="pal.gem2" />
    <rect x="8" y="6" width="1" height="1" :fill="pal.gem2" />
  </svg>

  <svg
    v-else-if="kind === 'cup'"
    class="lb-trophy"
    :class="[`lb-trophy--${tone}`, { 'lb-trophy--gleam': gleam }]"
    viewBox="0 0 11 10"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <path fill="#0b0616" d="M0 1h11v4H9v1H8v1H7v1h2v2H2V8h2V7H3V6H2V5H0z" />
    <!-- Handles -->
    <path :fill="pal.lo" d="M1 2h1v2H1zM9 2h1v2H9z" />
    <!-- Bowl -->
    <path :fill="pal.mid" d="M2 1h7v4H8v1H3V5H2z" />
    <path :fill="pal.hi" d="M3 1h2v4H3zM2 1h7v1H2z" />
    <path :fill="pal.lo" d="M7 2h2v3H8v1H6V5h1z" />
    <!-- Stem & base -->
    <path :fill="pal.mid" d="M5 6h1v2H5zM3 8h5v1H3z" />
    <path :fill="pal.hi" d="M3 8h2v1H3z" />
    <rect x="5" y="3" width="1" height="1" :fill="pal.gem" />
  </svg>

  <svg
    v-else-if="kind === 'medal'"
    class="lb-trophy"
    :class="[`lb-trophy--${tone}`, { 'lb-trophy--gleam': gleam }]"
    viewBox="0 0 9 10"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <path fill="#0b0616" d="M1 0h7v3H7v1h1v4H7v1H6v1H3V9H2V8H1V4h1V3H1z" />
    <!-- Ribbon -->
    <path fill="#ff2fa0" d="M2 1h2v2H2zM5 1h2v2H5z" />
    <path fill="#b01874" d="M3 1h1v2H3zM6 1h1v2H6z" />
    <!-- Medallion -->
    <path :fill="pal.mid" d="M3 3h3v1h1v4H6v1H3V8H2V4h1z" />
    <path :fill="pal.hi" d="M3 4h2v2H3zM3 3h2v1H3z" />
    <path :fill="pal.lo" d="M5 6h2v2H6v1H4V8h1z" />
    <rect x="4" y="5" width="1" height="1" :fill="pal.gem" />
  </svg>

  <svg
    v-else
    class="lb-trophy"
    :class="[`lb-trophy--${tone}`, { 'lb-trophy--gleam': gleam }]"
    viewBox="0 0 11 11"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <!-- Star-crest legend emblem -->
    <path fill="#0b0616" d="M4 0h3v2h2v2h2v3H9v2H7v2H4V9H2V7H0V4h2V2h2z" />
    <path :fill="pal.mid" d="M5 1h1v2h2v1h2v3H8v1H6v2H5V8H3V7H1V4h2V3h2z" />
    <path :fill="pal.hi" d="M5 1h1v3H3V3h2zM2 4h3v1H2z" />
    <path :fill="pal.lo" d="M6 7h2v1H6v2H5V8h1z" />
    <rect x="5" y="5" width="1" height="1" :fill="pal.gem" />
  </svg>
</template>

<script setup lang="ts">
type Kind = 'crown' | 'cup' | 'medal' | 'legend'
type Tone = 'gold' | 'silver' | 'bronze' | 'cyan' | 'pink'

const props = withDefaults(defineProps<{
  kind?: Kind
  tone?: Tone
  gleam?: boolean
}>(), {
  kind: 'crown',
  tone: 'gold',
  gleam: false,
})

const PALETTES: Record<Tone, { hi: string; mid: string; lo: string; gem: string; gem2: string }> = {
  gold: { hi: '#fff1b0', mid: '#ffd23f', lo: '#c4861c', gem: '#2ff3ff', gem2: '#ff2fa0' },
  silver: { hi: '#ffffff', mid: '#d4e4ff', lo: '#6d82b0', gem: '#2ff3ff', gem2: '#ff8ae0' },
  bronze: { hi: '#ffd0a6', mid: '#ff9d5c', lo: '#a64d24', gem: '#fff1b0', gem2: '#2ff3ff' },
  cyan: { hi: '#d6fcff', mid: '#2ff3ff', lo: '#1a9fc4', gem: '#ffd23f', gem2: '#ff2fa0' },
  pink: { hi: '#ffc2ec', mid: '#ff2fa0', lo: '#b01874', gem: '#ffd23f', gem2: '#2ff3ff' },
}

const pal = computed(() => PALETTES[props.tone])
</script>

<style scoped>
.lb-trophy {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.lb-trophy--gold { filter: drop-shadow(0 0 6px rgba(255, 210, 63, 0.45)); }
.lb-trophy--silver { filter: drop-shadow(0 0 5px rgba(212, 228, 255, 0.35)); }
.lb-trophy--bronze { filter: drop-shadow(0 0 5px rgba(255, 157, 92, 0.35)); }
.lb-trophy--cyan { filter: drop-shadow(0 0 5px rgba(47, 243, 255, 0.4)); }
.lb-trophy--pink { filter: drop-shadow(0 0 5px rgba(255, 47, 160, 0.4)); }

.lb-trophy--gleam {
  animation: lb-trophy-bob 2.4s steps(2) infinite;
}

@keyframes lb-trophy-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2px); }
}

@media (prefers-reduced-motion: reduce) {
  .lb-trophy--gleam { animation: none; }
}
</style>
