<!-- Clickable / touchable hit targets over the canvas-painted Monster Book (`render/bookPage.ts`): filter pills,
  monster cards, and PREV / NEXT pager buttons. Follows `LogPageButtons.vue` & `KeysPageButtons.vue`. -->
<template>
  <button
    v-for="b in buttons"
    :key="b.key"
    type="button"
    class="zelda-book-button"
    :style="b.style"
    data-game-keys
    :aria-label="b.label"
    :aria-pressed="b.pressed"
    @pointerdown.prevent="press(b, $event)"
    @mousedown.prevent
    @click="$event.detail === 0 && act(b)"
    @keydown="noRepeat"
    @contextmenu.prevent
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BookFilter } from './render/bookPage'
import type { BookTargets } from './render/renderer'

const props = defineProps<{ at: BookTargets }>()
const emit = defineEmits<{ filter: [id: BookFilter]; select: [index: number]; prev: []; next: [] }>()

interface Btn {
  key: string
  kind: 'filter' | 'card' | 'prev' | 'next'
  filterId?: BookFilter
  index?: number
  label: string
  pressed?: boolean
  style: Record<string, string>
}

const cssBox = (b: { x: number; y: number; w: number; h: number }) => ({
  left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`,
})

const buttons = computed<Btn[]>(() => {
  const out: Btn[] = []
  for (const f of props.at.filters) {
    out.push({ key: `f:${f.id}`, kind: 'filter', filterId: f.id, label: `Filter: ${f.id}`, pressed: f.active, style: cssBox(f.box) })
  }
  for (const c of props.at.cards) {
    out.push({ key: `c:${c.index}`, kind: 'card', index: c.index, label: c.label, pressed: c.selected, style: cssBox(c.box) })
  }
  if (props.at.prev) out.push({ key: 'prev', kind: 'prev', label: 'Previous monsters page', style: cssBox(props.at.prev) })
  if (props.at.next) out.push({ key: 'next', kind: 'next', label: 'Next monsters page', style: cssBox(props.at.next) })
  return out
})

function act(b: Btn) {
  if (b.kind === 'filter' && b.filterId) emit('filter', b.filterId)
  else if (b.kind === 'card' && b.index !== undefined) emit('select', b.index)
  else if (b.kind === 'prev') emit('prev')
  else if (b.kind === 'next') emit('next')
}

function press(b: Btn, e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  act(b)
}

function noRepeat(e: KeyboardEvent) {
  if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault()
}
</script>

<style scoped>
.zelda-book-button {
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
.zelda-book-button:focus { outline: none; }
.zelda-book-button:focus-visible { outline: 2px solid #ffd23f; outline-offset: -2px; }
</style>
