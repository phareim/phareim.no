<template><canvas ref="canvas" class="tetris-horizon" aria-hidden="true" /></template>
<script setup lang="ts">
// The town at dusk behind the cabinet, on Neon Shrine's pixel stage
// (themes/base/pixel, scene in ./pixel.ts). Evolves through five Neon Coast
// chapters as levels rise; locks pulse the horizon, clears flare the sun
// with a shock ring, Neon Zone cascades launch prism fireworks across the
// dusk sky, and near layers lean with the falling piece.
import { createPixelStage, type PixelStage } from '~/themes/base/pixel/stage'
import { createTetrisScene } from './pixel'
import { stageAt } from './stages'

const canvas = ref<HTMLCanvasElement | null>(null)
let stage: PixelStage | null = null
let observer: ResizeObserver | null = null
let raf = 0
let last = 0
const scene = createTetrisScene()
let reduced = false
let view = 0
let viewTarget = 0
let beat = 0
let flare = 0
let garden = 0
let stageIdx = 0
let energy = 0
let energyTarget = 0
let zone = false

function draw(time: number) {
  if (!stage) return
  if (!document.hidden) {
    const dt = reduced ? 0 : Math.min((time - (last || time)) / 1000, .05)
    view += (viewTarget - view) * Math.min(1, dt * 3)
    energy += (energyTarget - energy) * Math.min(1, dt * 2.5)
    beat = Math.max(0, beat - dt * 2.4)
    flare = Math.max(0, flare - dt * 0.85)
    stage.begin()
    scene.draw(stage, reduced ? 0 : time / 1000, view, beat, flare, garden, stageIdx, energy, zone)
    const pal = stageAt(stageIdx).palette
    stage.present({
      ambient: pal.horizonAmbient,
      flash: flare > 0.65 && !reduced ? { color: zone ? '#3ff0ff' : pal.pulse, a: (flare - 0.65) * 0.25 } : null,
    })
  }
  last = time
  if (!reduced) raf = requestAnimationFrame(draw)
}

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!canvas.value) return
  stage = createPixelStage(canvas.value)
  observer = new ResizeObserver(([entry]) => {
    if (!entry || !stage) return
    const { width, height } = entry.contentRect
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

defineExpose({
  setGarden(lines: number) {
    garden = lines
    if (reduced) draw(0)
  },
  setStage(idx: number) {
    if (stageIdx !== idx) {
      stageIdx = idx
      if (!reduced) { beat = 1; flare = Math.max(flare, 0.7) }
      else draw(0)
    }
  },
  setEnergy(val: number) {
    energyTarget = Math.max(0, Math.min(1, val))
  },
  setZone(active: boolean) {
    if (zone !== active) {
      zone = active
      if (!reduced && active) { beat = 1; flare = Math.max(flare, 0.85) }
      else if (reduced) draw(0)
    }
  },
  fireworks(bursts = 6) {
    if (!reduced) {
      scene.fireworks(bursts)
      beat = 1
      flare = Math.max(flare, 1.15)
    }
  },
  setView(x: number) {
    viewTarget = x
  },
  beat(clear: boolean, big = false) {
    if (!reduced) {
      beat = 1
      if (clear) flare = big ? 1.15 : 0.85
    }
  },
})
</script>
<style scoped>
.tetris-horizon { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: -1; }
</style>
