<template>
  <div
    ref="padEl"
    class="paper-dpad"
    :class="{ 'paper-dpad--active': active }"
    role="group"
    aria-label="Styrekryss"
    data-paper-dpad
    @pointerdown.prevent.stop="onDown"
    @pointermove.prevent.stop="onMove"
    @pointerup.prevent.stop="onUp"
    @pointercancel.prevent.stop="onUp"
    @contextmenu.prevent
  >
    <!-- Horizontal bar (left + right) -->
    <span class="paper-dpad-arm paper-dpad-arm--h" aria-hidden="true">
      <span class="paper-dpad-key paper-dpad-key--left" :class="{ 'is-pressed': dir.left }">
        <span class="paper-dpad-tri paper-dpad-tri--left" />
      </span>
      <span class="paper-dpad-key paper-dpad-key--right" :class="{ 'is-pressed': dir.right }">
        <span class="paper-dpad-tri paper-dpad-tri--right" />
      </span>
    </span>
    <!-- Vertical bar (up + down) -->
    <span class="paper-dpad-arm paper-dpad-arm--v" aria-hidden="true">
      <span class="paper-dpad-key paper-dpad-key--up" :class="{ 'is-pressed': dir.up }">
        <span class="paper-dpad-tri paper-dpad-tri--up" />
      </span>
      <span class="paper-dpad-key paper-dpad-key--down" :class="{ 'is-pressed': dir.down }">
        <span class="paper-dpad-tri paper-dpad-tri--down" />
      </span>
    </span>
    <!-- Center pivot dimple -->
    <span class="paper-dpad-center" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{
  move: [vec: { x: number; y: number }]
}>()

const padEl = ref<HTMLElement | null>(null)
const active = ref(false)
const dir = reactive({ up: false, down: false, left: false, right: false })

let pointerId: number | null = null
let lastX = 0
let lastY = 0

function publish(x: number, y: number) {
  dir.left = x < -0.2
  dir.right = x > 0.2
  dir.up = y < -0.2
  dir.down = y > 0.2
  if (x === lastX && y === lastY) return
  lastX = x
  lastY = y
  emit('move', { x, y })
}

function updateFromPointer(e: PointerEvent) {
  const el = padEl.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  const dx = e.clientX - cx
  const dy = e.clientY - cy
  const dist = Math.hypot(dx, dy)
  if (dist < 10) {
    publish(0, 0)
    return
  }
  // Snap cleanly to 4 cardinal directions within ±26° so walking a 1-tile stair is effortless,
  // and allow smooth 8-way diagonals in the corners.
  const angle = Math.atan2(dy, dx)
  const sector = Math.round(angle / (Math.PI / 4))
  const DIAG = Math.SQRT1_2
  const table: Record<number, [number, number]> = {
    0: [1, 0],
    1: [DIAG, DIAG],
    2: [0, 1],
    3: [-DIAG, DIAG],
    4: [-1, 0],
    [-4]: [-1, 0],
    [-3]: [-DIAG, -DIAG],
    [-2]: [0, -1],
    [-1]: [DIAG, -DIAG],
  }
  const [vx, vy] = table[sector] ?? [0, 0]
  publish(vx, vy)
}

function onDown(e: PointerEvent) {
  if (pointerId !== null) return
  pointerId = e.pointerId
  active.value = true
  try { padEl.value?.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  updateFromPointer(e)
}

function onMove(e: PointerEvent) {
  if (pointerId === null || e.pointerId !== pointerId) return
  updateFromPointer(e)
}

function release() {
  if (pointerId === null && !active.value && lastX === 0 && lastY === 0) return
  pointerId = null
  active.value = false
  publish(0, 0)
}

function onUp(e: PointerEvent) {
  if (pointerId !== null && e.pointerId !== pointerId) return
  release()
}

onMounted(() => {
  window.addEventListener('blur', release)
})

onBeforeUnmount(() => {
  window.removeEventListener('blur', release)
  release()
})
</script>

<style scoped>
.paper-dpad {
  position: fixed;
  left: max(14px, var(--app-safe-left, 0px));
  bottom: calc(14px + var(--app-safe-bottom, 0px));
  z-index: 20;
  width: 122px;
  height: 122px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  cursor: pointer;
  filter: drop-shadow(0 6px 10px rgba(24, 12, 32, 0.28));
}

.paper-dpad-arm {
  position: absolute;
  display: flex;
  background: #f6efe2;
  border: 2px solid #26182c;
  border-radius: 7px;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.7),
    0 3px 0 #d8c3a2,
    0 5px 0 #26182c;
  box-sizing: border-box;
  overflow: hidden;
}

.paper-dpad-arm--h {
  left: 0;
  right: 0;
  top: 39px;
  height: 44px;
  flex-direction: row;
  justify-content: space-between;
}

.paper-dpad-arm--v {
  top: 0;
  bottom: 0;
  left: 39px;
  width: 44px;
  flex-direction: column;
  justify-content: space-between;
}

/* Cover the interior border crossing cleanly so it reads as one solid plus cutout */
.paper-dpad-center {
  position: absolute;
  left: 41px;
  top: 41px;
  width: 40px;
  height: 40px;
  background: #f6efe2;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.paper-dpad-center::after {
  content: '';
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 35%, #e8d8bc 0%, #d2bc98 100%);
  border: 1.5px solid rgba(38, 24, 44, 0.32);
}

.paper-dpad-key {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  transition: background-color 0.06s ease;
}

.paper-dpad-key.is-pressed {
  background: #e5d2b3;
}

.paper-dpad-tri {
  width: 0;
  height: 0;
  border-style: solid;
}

.paper-dpad-tri--up {
  border-width: 0 7px 10px 7px;
  border-color: transparent transparent #26182c transparent;
  transform: translateY(-2px);
}

.paper-dpad-tri--down {
  border-width: 10px 7px 0 7px;
  border-color: #26182c transparent transparent transparent;
  transform: translateY(2px);
}

.paper-dpad-tri--left {
  border-width: 7px 10px 7px 0;
  border-color: transparent #26182c transparent transparent;
  transform: translateX(-2px);
}

.paper-dpad-tri--right {
  border-width: 7px 0 7px 10px;
  border-color: transparent transparent transparent #26182c;
  transform: translateX(2px);
}

.paper-dpad-key.is-pressed .paper-dpad-tri--up { border-bottom-color: #c8458a; }
.paper-dpad-key.is-pressed .paper-dpad-tri--down { border-top-color: #c8458a; }
.paper-dpad-key.is-pressed .paper-dpad-tri--left { border-right-color: #c8458a; }
.paper-dpad-key.is-pressed .paper-dpad-tri--right { border-left-color: #c8458a; }
</style>
