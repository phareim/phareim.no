<template>
  <!-- Owns the page: the Russian Block Game cabinet over the Neon Coast horizon. The
    profile column was removed 2026-09-07 — the portal carries the person,
    this theme is only the game. -->
  <div class="tetris-landing">
    <ClientOnly>
      <Horizon ref="horizon" />
      <Arcade
        @state="onState"
        @beat="(clear, big) => horizon?.beat(clear, big)"
        @fireworks="(n) => horizon?.fireworks(n)"
        @view="horizon?.setView($event.x)"
      />
    </ClientOnly>
    <SoundToggle />
  </div>
</template>

<script setup lang="ts">
import SoundToggle from '~/themes/base/SoundToggle.vue'

/** The cabinet and its marquee are their own chunks (2026-09-30). */
const Arcade = defineAsyncComponent(() => import('./Arcade.vue'))
const Horizon = defineAsyncComponent(() => import('./Horizon.vue'))
const horizon = ref<InstanceType<typeof Horizon> | null>(null)
// The game itself owns navigationLocked while a run is active; reset here too
// so a mid-run theme switch never leaves the shell locked.
const { navigationLocked } = useTheme()
function onState(s: {
  lines: number
  stage: number
  phase: string
  combo: number
  b2bCount: number
  danger: number
  zoneActive: boolean
}): void {
  horizon.value?.setGarden(s.lines)
  horizon.value?.setStage(s.stage)
  horizon.value?.setZone(s.phase === 'playing' && s.zoneActive)
  const energy = s.phase === 'playing'
    ? Math.min(1, Math.max(0, (s.zoneActive ? 0.55 : 0) + s.combo * 0.16 + s.b2bCount * 0.22 + s.danger * 0.35))
    : 0
  horizon.value?.setEnergy(energy)
}
onBeforeUnmount(() => { navigationLocked.value = false })
</script>

<style scoped>
.tetris-landing { position: relative; isolation: isolate; height: var(--app-height, 100dvh); overflow: hidden; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: 12px; padding: max(12px, var(--app-safe-top, 0px)) max(16px, var(--app-safe-right, 0px)) max(54px, calc(42px + var(--app-safe-bottom, 0px))) max(16px, var(--app-safe-left, 0px)); }
/* The cabinet keeps the desktop sizing it was tuned for: at ≥900px it is a
   row with one item, and Arcade.vue caps itself at 780px tall. */
@media (min-width: 900px) { .tetris-landing { flex-direction: row; justify-content: center; padding-top: 24px; } }
@media (max-height: 480px) { .tetris-landing { padding-top: 6px; gap: 4px; } }
</style>
