<template>
  <div
    class="zelda-look"
    :class="{
      'zelda-look--open': open && !pinned,
      'zelda-look--paper': activeEngine === 'paper',
      'zelda-look--iso': activeEngine === 'iso',
      'zelda-look--pinned': pinned,
      'zelda-look--hidden': hidden && !open,
      'zelda-look--reduced': reducedMotion,
    }"
    :style="anchorStyle"
    :aria-hidden="(hidden && !open) || undefined"
  >
    <!-- Collapsed: single compact pill showing active look icon + short label + tiny disclosure chevron -->
    <button
      v-if="!open || pinned"
      type="button"
      class="zelda-look-pill"
      data-game-keys
      :disabled="disabled || (hidden && !open)"
      :aria-expanded="pinned ? undefined : false"
      :aria-busy="busy || undefined"
      :aria-label="triggerLabel"
      :aria-keyshortcuts="shortcut || undefined"
      :title="touch ? undefined : triggerTitle"
      @pointerdown.prevent="onTriggerPointer"
      @mousedown.prevent
      @click="onTriggerClick"
      @keydown="onKey"
      @contextmenu.prevent
    >
      <svg class="zelda-look-icon" viewBox="0 0 12 12" width="12" height="12" shape-rendering="crispEdges" aria-hidden="true">
        <template v-if="activeEngine === 'iso'">
          <rect x="5" y="1" width="2" height="1" />
          <rect x="3" y="2" width="2" height="1" />
          <rect x="7" y="2" width="2" height="1" />
          <rect x="1" y="3" width="2" height="1" />
          <rect x="9" y="3" width="2" height="1" />
          <rect x="0" y="4" width="2" height="4" />
          <rect x="10" y="4" width="2" height="4" />
          <rect x="5" y="5" width="2" height="2" />
          <rect x="1" y="8" width="2" height="1" />
          <rect x="9" y="8" width="2" height="1" />
          <rect x="3" y="9" width="2" height="1" />
          <rect x="7" y="9" width="2" height="1" />
          <rect x="5" y="10" width="2" height="1" />
        </template>
        <template v-else-if="activeEngine === 'paper'">
          <rect x="4" y="1" width="6" height="1" />
          <rect x="3" y="2" width="1" height="1" />
          <rect x="4" y="2" width="1" height="2" opacity="0.65" />
          <rect x="2" y="3" width="1" height="1" />
          <rect x="1" y="4" width="1" height="5" />
          <rect x="2" y="4" width="3" height="1" opacity="0.65" />
          <rect x="9" y="2" width="1" height="7" />
          <rect x="1" y="9" width="9" height="1" />
          <rect x="3" y="11" width="8" height="1" opacity="0.6" />
          <rect x="10" y="4" width="1" height="7" opacity="0.6" />
        </template>
        <template v-else>
          <rect x="1" y="1" width="10" height="1" />
          <rect x="1" y="10" width="10" height="1" />
          <rect x="1" y="2" width="1" height="8" />
          <rect x="10" y="2" width="1" height="8" />
          <rect x="5" y="5" width="2" height="2" />
        </template>
      </svg>
      <span class="zelda-look-text">{{ activeLabel }}</span>
      <svg
        v-if="!pinned"
        class="zelda-look-caret"
        viewBox="0 0 7 5"
        width="7"
        height="5"
        shape-rendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="0" y="1" width="7" height="1" />
        <rect x="1" y="2" width="5" height="1" />
        <rect x="2" y="3" width="3" height="1" />
        <rect x="3" y="4" width="1" height="1" />
      </svg>
    </button>

    <!-- Expanded: single-row segmented pixel bar unfolding leftward right in place below the minimap -->
    <div
      v-else
      class="zelda-look-bar"
      role="group"
      aria-label="Choose visual style"
    >
      <button
        v-for="item in views"
        :key="item.id"
        type="button"
        class="zelda-look-chip"
        :class="{ 'zelda-look-chip--active': item.id === activeId }"
        data-game-keys
        :disabled="disabled"
        :aria-pressed="item.id === activeId"
        :aria-label="`${item.label} look`"
        @pointerdown.prevent="onChipPointer(item.id, $event)"
        @mousedown.prevent
        @click="onChipClick(item.id, $event)"
        @keydown="onKey"
        @contextmenu.prevent
      >
        <svg class="zelda-look-icon" viewBox="0 0 12 12" width="12" height="12" shape-rendering="crispEdges" aria-hidden="true">
          <template v-if="item.engine === 'iso'">
            <rect x="5" y="1" width="2" height="1" />
            <rect x="3" y="2" width="2" height="1" />
            <rect x="7" y="2" width="2" height="1" />
            <rect x="1" y="3" width="2" height="1" />
            <rect x="9" y="3" width="2" height="1" />
            <rect x="0" y="4" width="2" height="4" />
            <rect x="10" y="4" width="2" height="4" />
            <rect x="5" y="5" width="2" height="2" />
            <rect x="1" y="8" width="2" height="1" />
            <rect x="9" y="8" width="2" height="1" />
            <rect x="3" y="9" width="2" height="1" />
            <rect x="7" y="9" width="2" height="1" />
            <rect x="5" y="10" width="2" height="1" />
          </template>
          <template v-else-if="item.engine === 'paper'">
            <rect x="4" y="1" width="6" height="1" />
            <rect x="3" y="2" width="1" height="1" />
            <rect x="4" y="2" width="1" height="2" opacity="0.65" />
            <rect x="2" y="3" width="1" height="1" />
            <rect x="1" y="4" width="1" height="5" />
            <rect x="2" y="4" width="3" height="1" opacity="0.65" />
            <rect x="9" y="2" width="1" height="7" />
            <rect x="1" y="9" width="9" height="1" />
            <rect x="3" y="11" width="8" height="1" opacity="0.6" />
            <rect x="10" y="4" width="1" height="7" opacity="0.6" />
          </template>
          <template v-else>
            <rect x="1" y="1" width="10" height="1" />
            <rect x="1" y="10" width="10" height="1" />
            <rect x="1" y="2" width="1" height="8" />
            <rect x="10" y="2" width="1" height="8" />
            <rect x="5" y="5" width="2" height="2" />
          </template>
        </svg>
        <span class="zelda-look-text">{{ item.label }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EngineId } from './viewParams'

export interface LookOption {
  id: string
  engine: EngineId
  label: string
}

const props = defineProps<{
  views: ReadonlyArray<LookOption>
  activeId: string
  activeEngine: EngineId
  activeLabel: string
  open: boolean
  pinned: boolean
  hidden: boolean
  disabled: boolean
  busy: boolean
  rightEdgePx: number
  topPx: number
  maxWidthPx: number
  shortcut?: string
  shortcutName?: string
  touch: boolean
  reducedMotion: boolean
}>()

const emit = defineEmits<{
  toggle: []
  pick: [id: string]
  refuse: []
}>()

const anchorStyle = computed(() => ({
  left: `${+props.rightEdgePx.toFixed(3)}px`,
  top: `${+props.topPx.toFixed(3)}px`,
  maxWidth: `${Math.max(120, Math.floor(props.maxWidthPx))}px`,
}))

const triggerLabel = computed(() =>
  props.pinned
    ? `Look: ${props.activeLabel}. Only this look is available here.`
    : `Look: ${props.activeLabel}. Choose visual style.`,
)

const triggerTitle = computed(() => {
  if (props.pinned) return `${props.activeLabel} only here`
  return props.shortcutName ? `Change look (${props.shortcutName})` : 'Change look'
})

function fireTrigger(el?: HTMLElement | null) {
  if (props.disabled) return
  if (props.pinned) emit('refuse')
  else emit('toggle')
  el?.blur()
}

function onTriggerPointer(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  fireTrigger(e.currentTarget as HTMLElement | null)
}

/** Keyboard Enter/Space or screen-reader activation only (`e.detail === 0`); pointer/touch fires on `pointerdown` so a touch lift never ghost-clicks a newly mounted chip. */
function onTriggerClick(e: MouseEvent) {
  if (e.detail !== 0) return
  fireTrigger(e.currentTarget as HTMLElement | null)
}

function fireChip(id: string, el?: HTMLElement | null) {
  if (props.disabled) return
  emit('pick', id)
  el?.blur()
}

function onChipPointer(id: string, e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  fireChip(id, e.currentTarget as HTMLElement | null)
}

function onChipClick(id: string, e: MouseEvent) {
  if (e.detail !== 0) return
  fireChip(id, e.currentTarget as HTMLElement | null)
}

function onKey(e: KeyboardEvent) {
  if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault()
}
</script>

<style scoped>
.zelda-look {
  --look-bg: rgba(11, 6, 22, 0.92);
  --look-edge: #2ff3ff;
  --look-ink: #090313;
  --look-text: #fff9e8;
  --look-muted: #9bd6e6;
  --look-active-bg: #2ff3ff;
  --look-active-text: #0b0616;
  --look-divider: rgba(47, 243, 255, 0.35);
  --look-hover: rgba(47, 243, 255, 0.16);
  --look-shadow: 0 2px 0 #090313;
  position: absolute;
  z-index: 4;
  /* Parent `.zelda-corner` is 0x0 at viewport (0, 0), so size to content and grow leftward up to `maxWidth`. */
  width: max-content;
  transform: translateX(-100%);
  pointer-events: none;
  display: flex;
  justify-content: flex-end;
  font-family: var(--font-pixel);
  font-weight: 400;
  text-transform: uppercase;
  -webkit-font-smoothing: none;
  font-smooth: never;
  transition: opacity 110ms steps(3);
}

.zelda-look--iso {
  --look-edge: #3ef6ff;
  --look-active-bg: #ffd23f;
  --look-active-text: #160c28;
  --look-divider: rgba(255, 210, 63, 0.32);
  --look-hover: rgba(255, 210, 63, 0.14);
}

.zelda-look--paper {
  --look-bg: rgba(38, 24, 44, 0.95);
  --look-edge: #f6efe2;
  --look-ink: #26182c;
  --look-text: #f6efe2;
  --look-muted: #cbbba3;
  --look-active-bg: #ffd23f;
  --look-active-text: #26182c;
  --look-divider: rgba(246, 239, 226, 0.3);
  --look-hover: rgba(246, 239, 226, 0.14);
  --look-shadow: 0 2px 0 #26182c, 2px 4px 0 #d8c3a2, 2px 4px 0 1px #26182c;
}

.zelda-look--pinned {
  --look-edge: #6f7591;
  --look-text: #b7bed6;
}

.zelda-look--hidden {
  opacity: 0;
  pointer-events: none;
}

.zelda-look--hidden .zelda-look-pill,
.zelda-look--hidden .zelda-look-chip {
  pointer-events: none;
}

.zelda-look--reduced {
  transition: none;
}

.zelda-look-pill,
.zelda-look-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 5px;
  margin: 0;
  padding: 4px 7px;
  min-height: 24px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--look-text);
  font-family: inherit;
  font-size: 16px;
  line-height: 16px;
  letter-spacing: 0;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}

/* Generous invisible touch hit-pad extending mostly below the pill so taps stay effortless without visual bloat or overlapping the minimap above. */
.zelda-look-pill::before {
  content: '';
  position: absolute;
  top: -4px;
  right: -6px;
  bottom: -12px;
  left: -6px;
}

.zelda-look-chip::before {
  content: '';
  position: absolute;
  top: -4px;
  right: 0;
  bottom: -12px;
  left: 0;
}

.zelda-look-pill {
  background: var(--look-bg);
  border: 2px solid var(--look-edge);
  box-shadow: var(--look-shadow);
  text-shadow: 2px 2px 0 var(--look-ink);
}

.zelda-look-pill:hover:not(:disabled) {
  background: color-mix(in srgb, var(--look-bg) 82%, var(--look-edge) 18%);
}

.zelda-look-pill:active:not(:disabled) {
  transform: translateY(1px);
}

.zelda-look-bar {
  display: inline-flex;
  align-items: stretch;
  flex-wrap: nowrap;
  width: max-content;
  max-width: 100%;
  overflow: visible;
  background: var(--look-bg);
  border: 2px solid var(--look-edge);
  box-shadow: var(--look-shadow);
  pointer-events: auto;
  transform-origin: right top;
  animation: look-unfold 110ms steps(3);
}

.zelda-look--reduced .zelda-look-bar {
  animation: none;
}

@keyframes look-unfold {
  from {
    opacity: 0.4;
    transform: scaleX(0.72);
  }
  to {
    opacity: 1;
    transform: scaleX(1);
  }
}

.zelda-look-chip {
  padding: 4px 7px;
  color: var(--look-muted);
  text-shadow: 2px 2px 0 var(--look-ink);
}

.zelda-look-chip + .zelda-look-chip {
  border-left: 2px solid var(--look-divider);
}

.zelda-look-chip:hover:not(:disabled):not(.zelda-look-chip--active) {
  color: var(--look-text);
  background: var(--look-hover);
}

.zelda-look-chip--active {
  background: var(--look-active-bg);
  color: var(--look-active-text);
  text-shadow: none;
}

.zelda-look-icon {
  flex: none;
  display: block;
  width: 12px;
  height: 12px;
  fill: currentColor;
  transform: translateY(-1px);
}

.zelda-look-text {
  display: block;
  /* Pixel font sits 1px low in its 16px line box; nudge optically centered with the icon */
  transform: translateY(1px);
}

.zelda-look-caret {
  flex: none;
  display: block;
  width: 7px;
  height: 5px;
  margin-left: 1px;
  fill: var(--look-edge);
}

.zelda-look-pill:focus-visible,
.zelda-look-chip:focus-visible {
  outline: 2px solid #ffd23f;
  outline-offset: 2px;
}

.zelda-look-pill:focus:not(:focus-visible),
.zelda-look-chip:focus:not(:focus-visible) {
  outline: none;
}

/* Tighter chip padding on narrow portrait phones so 3 chips fit cleanly on one row with comfortable margin */
@media (max-width: 420px) {
  .zelda-look-pill {
    gap: 4px;
    padding: 3px 6px;
  }
  .zelda-look-chip {
    gap: 4px;
    padding: 3px 6px;
  }
}
</style>
