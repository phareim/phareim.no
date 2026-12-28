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
import { computed, ref } from 'vue'
import { lastBookStampLayout, type BookFilter } from './render/bookPage'
import { toggleBookEdition } from './bookShell'
import type { BookTargets } from './render/renderer'

const props = defineProps<{ at: BookTargets }>()
const emit = defineEmits<{ filter: [id: BookFilter]; select: [index: number]; prev: []; next: [] }>()
const flipTick = ref(0)

interface Btn {
  key: string
  kind: 'stamp' | 'filter' | 'card' | 'prev' | 'next'
  filterId?: BookFilter
  index?: number
  label: string
  pressed?: boolean
  style: Record<string, string>
}

const cssBox = (b: { x: number; y: number; w: number; h: number }) => ({
  left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`,
})

function stampCssBox() {
  void flipTick.value
  const lay = lastBookStampLayout()
  const f0 = props.at.filters[0]?.box
  if (!lay?.canFlip || !f0 || !lay.filter0Hit.w || !lay.filter0Hit.h) return null
  const sx = f0.w / lay.filter0Hit.w
  const sy = f0.h / lay.filter0Hit.h
  return {
    box: {
      x: Math.round(f0.x + (lay.stampHit.x - lay.filter0Hit.x) * sx),
      y: Math.round(f0.y + (lay.stampHit.y - lay.filter0Hit.y) * sy),
      w: Math.round(lay.stampHit.w * sx),
      h: Math.round(lay.stampHit.h * sy),
    },
    sideB: lay.sideB,
  }
}

const buttons = computed<Btn[]>(() => {
  const out: Btn[] = []
  const st = stampCssBox()
  if (st) {
    out.push({
      key: 'stamp',
      kind: 'stamp',
      label: st.sideB ? 'Monster Book Side B (switch to Side A)' : 'Monster Book Side A (switch to Side B)',
      pressed: st.sideB,
      style: cssBox(st.box),
    })
  }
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
  if (b.kind === 'stamp') {
    if (toggleBookEdition()) flipTick.value++
  } else if (b.kind === 'filter' && b.filterId) emit('filter', b.filterId)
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
