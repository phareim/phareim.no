<template><canvas ref="canvas" class="lb-hall" aria-hidden="true" /></template>
<script setup lang="ts">
// The shrine's hall of champions behind the ranking, on Neon Shrine's pixel
// stage (themes/base/pixel, scene in ./pixel.ts). Reacts to the active cabinet
// tint and Arcade Legend gold aura. Reduced motion: draws one static frame.
import { createPixelStage, type PixelStage } from '~/themes/base/pixel/stage'
import { createHallScene } from './pixel'

const props = withDefaults(defineProps<{
  accent?: string
  isLegend?: boolean
  pulseKey?: number
}>(), {
  accent: '#ffd23f',
  isLegend: true,
  pulseKey: 0,
})

const canvas = ref<HTMLCanvasElement | null>(null)
let stage: PixelStage | null = null
let observer: ResizeObserver | undefined
let raf = 0
const scene = createHallScene()
let reduced = false

function draw(time: number): void {
  if (!stage) return
  if (!document.hidden) {
    stage.begin()
    scene.draw(stage, reduced ? 0 : time / 1000)
  }
  if (!reduced) raf = requestAnimationFrame(draw)
}

watch(() => [props.accent, props.isLegend] as const, ([accent, isLegend]) => {
  scene.setTheme(accent, isLegend)
  if (reduced && stage) draw(0)
}, { immediate: true })

watch(() => props.pulseKey, (next, prev) => {
  if (next !== prev && !reduced) scene.triggerPulse()
})

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!canvas.value) return
  stage = createPixelStage(canvas.value)
  scene.setTheme(props.accent, props.isLegend)
  observer = new ResizeObserver(([entry]) => {
    if (!entry || !stage) return
    const { width, height } = entry.contentRect
    if (!width || !height) return
    stage.resize(width, height, devicePixelRatio || 1, width < 600 ? 160 : 240, 180)
    scene.layout(stage.vw, stage.vh)
    if (reduced) draw(0)
  })
  observer.observe(canvas.value)
  if (!reduced) raf = requestAnimationFrame(draw)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  observer?.disconnect()
})
</script>
<style scoped>
.lb-hall { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; }
</style>
