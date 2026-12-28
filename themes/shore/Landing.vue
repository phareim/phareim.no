<template>
  <!-- Another Shore II (parked): thin async shell so engine & renderer never land in `/`'s entry chunk. -->
  <ClientOnly>
    <ShoreGame />
    <template #fallback>
      <div class="sh-fallback" />
    </template>
  </ClientOnly>
</template>

<script setup lang="ts">
const ShoreGame = defineAsyncComponent(() => import('./Game.vue'))
</script>

<style scoped>
.sh-fallback {
  height: var(--app-height, 100dvh);
  background: var(--shore-ground, #1f414f);
}
</style>
