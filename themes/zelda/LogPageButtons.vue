<!-- The interactive buttons on the menu's LOG page, painted on the canvas (`render/logPage.ts`): OLDER, NEWER (when
  another page exists), the DEV MODE switch, and — only while DEV MODE is on — TEST CARD. Placed cleanly over the
  canvas boxes so pointer taps act immediately without keeping focus; Tab owns Enter, Space, and Tab (`data-game-keys`). -->
<template>
  <button
    v-for="b in buttons"
    :key="b.id"
    type="button"
    class="zelda-log-button"
    :style="b.style"
    data-game-keys
    :aria-label="b.label"
    :aria-pressed="b.id === 'dev' ? dev : undefined"
    :aria-keyshortcuts="b.keys"
    @pointerdown.prevent="press(b.id, $event)"
    @mousedown.prevent
    @click="$event.detail === 0 && act(b.id)"
    @keydown="noRepeat"
    @contextmenu.prevent
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LogTargets } from './render/renderer'
import { lastLogCardLayout } from './render/logPage'

const props = defineProps<{ at: LogTargets; dev: boolean }>()
const emit = defineEmits<{ older: []; newer: []; dev: []; 'run-card': [] }>()

type Id = 'newer' | 'older' | 'dev' | 'card'
const NAMES: Record<Id, { label: string; keys?: string }> = {
  newer: { label: 'Newer changes', keys: 'ArrowUp' },
  older: { label: 'Older changes', keys: 'ArrowDown' },
  dev: { label: 'Dev mode', keys: 'D' },
  card: { label: 'Test card' },
}

function cardCssBox() {
  if (!props.dev) return null
  const lay = lastLogCardLayout()
  if (!lay?.cardHit || !lay.devHit.w || !lay.devHit.h) return null
  const devCss = props.at.dev
  const sx = devCss.w / lay.devHit.w
  const sy = devCss.h / lay.devHit.h
  return {
    x: Math.round(devCss.x + (lay.cardHit.x - lay.devHit.x) * sx),
    y: Math.round(devCss.y + (lay.cardHit.y - lay.devHit.y) * sy),
    w: Math.round(lay.cardHit.w * sx),
    h: Math.round(lay.cardHit.h * sy),
  }
}

const buttons = computed(() => {
  const out: Array<{ id: Id; label: string; keys?: string; style: Record<string, string> }> = []
  for (const id of ['newer', 'older', 'dev'] as const) {
    const b = props.at[id]
    if (b) out.push({ id, ...NAMES[id], style: { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` } })
  }
  const c = cardCssBox()
  if (c) out.push({ id: 'card', ...NAMES.card, style: { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` } })
  return out
})

function act(id: Id) {
  if (id === 'newer') emit('newer')
  else if (id === 'older') emit('older')
  else if (id === 'card') emit('run-card')
  else emit('dev')
}
/** (The click that follows a pointer is not a second press.) */
function press(id: Id, e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  act(id)
}
function noRepeat(e: KeyboardEvent) {
  if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault()
}
</script>

<style scoped>
.zelda-log-button {
  position: absolute;
  z-index: 4;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: transparent;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.zelda-log-button:focus { outline: none; }
.zelda-log-button:focus-visible { outline: 2px solid #ffd23f; outline-offset: -2px; }
</style>
