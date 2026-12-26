<template>
  <!-- Another Shore: the game (engine, pixel renderer, audio) lives in its own
    async chunk so `/` never pays for it; SSR paints the dark stage and title. -->
  <div class="as-landing">
    <ClientOnly>
      <ShoreGame />
      <template #fallback>
        <p class="as-loading">ANOTHER SHORE</p>
      </template>
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
const ShoreGame = defineAsyncComponent(() => import('./Game.vue'))
</script>

<style scoped>
.as-landing {
  position: relative;
  width: 100%;
  height: var(--app-height, 100dvh);
  overflow: hidden;
  background: #0b0616;
}

.as-loading {
  position: absolute;
  inset: 0;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-pixel);
  font-size: 16px;
  color: rgba(47, 243, 255, 0.55);
}
</style>
