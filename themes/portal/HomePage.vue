<template>
  <div class="hp-root" :class="{ 'hp-root--descending': descending }">
    <!-- Subtle paper grain + warm stationery backdrop -->
    <div class="hp-paper-grain" aria-hidden="true" />

    <div class="hp-shell">
      <!-- UPPER PART: Default traditional homepage intro OR active social profile details -->
      <section class="hp-top" aria-live="polite">
        <div
          class="hp-card"
          :class="{ 'hp-card--spot': !!activeSpot }"
          :style="activeSpot ? { '--spot-accent': activeSpot.accent } : undefined"
        >
          <span class="hp-tape" aria-hidden="true" />
          <span class="hp-dogear" aria-hidden="true" />

          <Transition name="hp-card-swap" mode="out-in">
            <div v-if="activeSpot" :key="activeSpot.id" class="hp-card-body hp-card-body--spot">
              <div class="hp-spot-head">
                <div class="hp-spot-badge" :style="{ '--badge-color': activeSpot.accent }" aria-hidden="true">
                  <svg class="hp-icon-svg" :viewBox="iconDef(activeSpot.icon).viewBox" focusable="false">
                    <path v-for="(d, idx) in iconDef(activeSpot.icon).paths" :key="idx" :d="d" />
                  </svg>
                </div>
                <div class="hp-spot-copy" v-html="activeSpot.detailsHtml" />
              </div>

              <div class="hp-spot-actions">
                <a
                  v-if="activeSpot.href"
                  class="hp-visit-btn"
                  :href="activeSpot.href"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>{{ activeSpot.cta }}</span>
                  <span class="hp-visit-arrow" aria-hidden="true">&#8599;</span>
                </a>
                <span v-if="!isTouch" class="hp-key-tip" aria-hidden="true">Enter</span>
                <button
                  type="button"
                  class="hp-clear-btn"
                  aria-label="Back to overview"
                  @click="stepOffSpot"
                >
                  &times;
                </button>
              </div>
            </div>

            <div v-else key="intro" class="hp-card-body hp-card-body--intro">
              <div class="hp-intro-copy" v-html="parsed.introHtml" />
            </div>
          </Transition>
        </div>
      </section>

      <!-- LOWER WALKABLE STAGE: Social icons + main character + stairs down the outside of Petter's house -->
      <section
        ref="stageEl"
        class="hp-stage"
        aria-label="Interactive homepage floor"
        @pointerdown="onStagePointerDown"
        @pointermove="onStagePointerMove"
        @pointerup="onStagePointerUp"
        @pointercancel="onStagePointerUp"
      >
        <!-- Social icons laid out cleanly as tactile paper-cutout tokens -->
        <ul class="hp-spots" role="list">
          <li v-for="spot in parsed.spots" :key="spot.id" class="hp-spot-item">
            <a
              :ref="el => setSpotEl(spot.id, el as HTMLElement | null)"
              :href="spot.href || '#'"
              target="_blank"
              rel="noopener noreferrer"
              class="hp-token"
              :class="{
                'hp-token--active': activeSpotId === spot.id,
                'hp-token--target': pendingSpotId === spot.id,
              }"
              :style="{ '--token-accent': spot.accent }"
              :data-spot-id="spot.id"
              :aria-current="activeSpotId === spot.id ? 'true' : undefined"
              @click="onTokenClick($event, spot)"
            >
              <span class="hp-token-card">
                <svg class="hp-token-svg" :viewBox="iconDef(spot.icon).viewBox" aria-hidden="true" focusable="false">
                  <path v-for="(d, idx) in iconDef(spot.icon).paths" :key="idx" :d="d" />
                </svg>
              </span>
              <span class="hp-token-label">{{ spot.label }}</span>
            </a>
          </li>
        </ul>

        <!-- Quiet whisper of controls until first walk -->
        <p class="hp-whisper" :class="{ 'hp-whisper--gone': hasMoved }" aria-hidden="true">
          {{ isTouch ? 'Tap or drag to walk · Touch an icon' : 'Arrows / WASD or click to walk · Walk onto an icon' }}
        </p>

        <!-- Stairs going down the outside of Petter's house to the Neon Coast -->
        <button
          ref="stairsEl"
          type="button"
          class="hp-stairs"
          :class="{ 'hp-stairs--near': nearStairs }"
          data-stairs-zone
          :aria-label="`${parsed.stairs.title} — ${parsed.stairs.subtitle}`"
          @click.stop="walkToStairs"
        >
          <span class="hp-stairs-eave" aria-hidden="true">
            <span class="hp-stairs-roof" />
            <span class="hp-stairs-wall">
              <span class="hp-stairs-window" />
            </span>
          </span>

          <span class="hp-stairs-steps" aria-hidden="true">
            <span class="hp-stairs-rail" />
            <span class="hp-stairs-tread hp-stairs-tread--1" />
            <span class="hp-stairs-tread hp-stairs-tread--2" />
            <span class="hp-stairs-tread hp-stairs-tread--3" />
            <span class="hp-stairs-tread hp-stairs-tread--4" />
            <span class="hp-stairs-glow" />
          </span>

          <span class="hp-stairs-sign">
            <span class="hp-stairs-title">{{ parsed.stairs.title }} <span class="hp-stairs-arrow" aria-hidden="true">&#8595;</span></span>
            <span class="hp-stairs-sub">{{ parsed.stairs.subtitle }}</span>
          </span>
        </button>

        <!-- Crisp pixel-paper canvas for the main character & ground tap ring -->
        <canvas ref="heroCanvas" class="hp-hero-canvas" aria-hidden="true" />
      </section>
    </div>

    <!-- Exterior-house staircase descent diorama overlay -->
    <div v-if="descending" class="hp-descent" aria-hidden="true">
      <canvas ref="descentCanvas" class="hp-descent-canvas" />
      <p class="hp-descent-caption">DOWN TO THE NEON COAST...</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import homepageRaw from '~/homepage.html?raw'
import { parseHomepageHtml, type HomeIconKind, type HomeSpot } from './homepageParser'
import {
  buildHeroCutoutSprites,
  drawHouseStairsScene,
  type HeroCutoutSprites,
  type HeroDir,
} from './homeHero'

const emit = defineEmits<{
  'enter-coast': []
  preload: []
}>()

const parsed = parseHomepageHtml(homepageRaw)
const { isTouch } = useInputMode()

interface IconSvgDef {
  viewBox: string
  paths: string[]
}

const ICONS: Record<HomeIconKind, IconSvgDef> = {
  linkedin: {
    viewBox: '0 0 24 24',
    paths: [
      'M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z',
    ],
  },
  x: {
    viewBox: '0 0 24 24',
    paths: [
      'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
    ],
  },
  github: {
    viewBox: '0 0 24 24',
    paths: [
      'M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z',
    ],
  },
  bluesky: {
    viewBox: '0 0 64 57',
    paths: [
      'M13.873 3.805C21.21 9.332 29.103 20.537 32 26.55v15.882c0-.338-.13.044-.41.867-1.512 4.456-7.418 21.847-20.923 7.944-7.111-7.32-3.819-14.64 9.125-16.85-7.405 1.264-15.73-.825-18.014-9.015C1.12 23.022 0 8.51 0 6.55 0-3.268 8.579-.182 13.873 3.805ZM50.127 3.805C42.79 9.332 34.897 20.537 32 26.55v15.882c0-.338.13.044.41.867 1.512 4.456 7.418 21.847 20.923 7.944 7.111-7.32 3.819-14.64-9.125-16.85 7.405 1.264 15.73-.825 18.014-9.015C62.88 23.022 64 8.51 64 6.55c0-9.818-8.578-6.732-13.873-2.745Z',
    ],
  },
  facebook: {
    viewBox: '0 0 24 24',
    paths: [
      'M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z',
    ],
  },
  writing: {
    viewBox: '0 0 24 24',
    paths: [
      'M4 5.5A2.5 2.5 0 0 1 6.5 3H19a1 1 0 0 1 1 1v15.5a1.5 1.5 0 0 1-1.5 1.5H6.5A2.5 2.5 0 0 1 4 18.5v-13zm2.5-.5a.5.5 0 0 0-.5.5V16c.3-.12.64-.2 1-.2h11V5H6.5zm0 12.8c-.3 0-.5.2-.5.7s.2.5.5.5H18v-1.2H6.5zM8 8h8v1.5H8V8zm0 3h6v1.5H8V11z',
    ],
  },
  miles: {
    viewBox: '0 0 44 32',
    paths: [
      'M14.7,10.8C14.7,10.8,14.7,10.8,14.7,10.8c-5,0-9.1-4.1-9-9.1c0,0,0,0,0,0H0V31h5.7V12.7 c0.1,0.2,0.3,0.4,0.5,0.5c2.4,1.9,5.5,2.9,8.5,2.9c3.1,0,6.1-1,8.5-2.9c0.2-0.1,0.3-0.3,0.5-0.5V31h5.7V1.7h-5.7 C23.7,6.7,19.7,10.8,14.7,10.8z',
    ],
  },
  globe: {
    viewBox: '0 0 24 24',
    paths: [
      'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7.93 9h-3.17a15.6 15.6 0 0 0-1.2-5.04A8.03 8.03 0 0 1 19.93 11zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.07 13h3.17c.15 1.78.57 3.5 1.2 5.04A8.03 8.03 0 0 1 4.07 13zm3.17-2H4.07a8.03 8.03 0 0 1 4.37-5.04A15.6 15.6 0 0 0 7.24 11zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.18-1.31-.18-2.69 0-4h4.68c.18 1.31.18 2.69 0 4zm.22 4.04c.63-1.54 1.05-3.26 1.2-5.04h3.17a8.03 8.03 0 0 1-4.37 5.04z',
    ],
  },
}

function iconDef(kind: HomeIconKind): IconSvgDef {
  return ICONS[kind] ?? ICONS.globe
}

const stageEl = ref<HTMLElement | null>(null)
const heroCanvas = ref<HTMLCanvasElement | null>(null)
const descentCanvas = ref<HTMLCanvasElement | null>(null)
const stairsEl = ref<HTMLElement | null>(null)
const spotEls = new Map<string, HTMLElement>()

function setSpotEl(id: string, el: HTMLElement | null) {
  if (el) spotEls.set(id, el)
  else spotEls.delete(id)
}

const activeSpotId = ref<string | null>(null)
const pendingSpotId = ref<string | null>(null)
const nearStairs = ref(false)
const hasMoved = ref(false)
const descending = ref(false)

const activeSpot = computed<HomeSpot | null>(
  () => parsed.spots.find(s => s.id === activeSpotId.value) ?? null,
)

interface RectBox {
  id: string
  cx: number
  cy: number
  left: number
  right: number
  top: number
  bottom: number
}

// --- Hero state (mutable for crisp 60fps loop) ---
let sprites: HeroCutoutSprites | null = null
let stageW = 640
let stageH = 360
let heroX = 320
let heroY = 180
let heroDir: HeroDir = 'down'
let heroMoving = false
let walkAnimT = 0
let flipT = 1 // 0..1 paper-card horizontal flip on left<->right turn
let lastHoriz: 'left' | 'right' = 'right'
let targetX: number | null = null
let targetY: number | null = null
let targetGoal: 'walk' | 'stairs' = 'walk'
let tapRipple: { x: number; y: number; t: number } | null = null
let dragPointerId: number | null = null
let preloaded = false
let reducedMotion = false
let emittedEnter = false

const keys = new Set<string>()
let spotBoxes: RectBox[] = []
let stairsBox: RectBox | null = null
let raf = 0
let lastFrameT = 0
let descentStartT = 0
let resizeObs: ResizeObserver | null = null

function requestPreload() {
  if (preloaded) return
  preloaded = true
  emit('preload')
}

function measureLayout(resetHero = false) {
  const stage = stageEl.value
  const canvas = heroCanvas.value
  if (!stage || !canvas) return
  const sr = stage.getBoundingClientRect()
  if (sr.width < 10 || sr.height < 10) return

  const prevW = stageW
  const prevH = stageH
  stageW = sr.width
  stageH = sr.height

  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.max(1, Math.round(stageW * dpr))
  canvas.height = Math.max(1, Math.round(stageH * dpr))

  const nextSpots: RectBox[] = []
  for (const spot of parsed.spots) {
    const el = spotEls.get(spot.id)
    if (!el) continue
    const r = el.getBoundingClientRect()
    nextSpots.push({
      id: spot.id,
      left: r.left - sr.left,
      right: r.right - sr.left,
      top: r.top - sr.top,
      bottom: r.bottom - sr.top,
      cx: r.left - sr.left + r.width / 2,
      cy: r.top - sr.top + r.height / 2,
    })
  }
  spotBoxes = nextSpots

  if (stairsEl.value) {
    const r = stairsEl.value.getBoundingClientRect()
    stairsBox = {
      id: 'stairs',
      left: r.left - sr.left,
      right: r.right - sr.left,
      top: r.top - sr.top,
      bottom: r.bottom - sr.top,
      cx: r.left - sr.left + r.width / 2,
      cy: r.top - sr.top + r.height / 2,
    }
  } else {
    stairsBox = null
  }

  if (resetHero) {
    // Place the hero in an inviting clear space between the icons and the bottom stairs
    const lowestSpot = nextSpots.reduce((acc, b) => Math.max(acc, b.bottom), stageH * 0.34)
    const stairsTop = stairsBox ? stairsBox.top : stageH - 72
    heroX = Math.max(44, Math.min(stageW - 44, stageW * 0.44))
    heroY = Math.max(
      lowestSpot + 28,
      Math.min(stageH - 34, (lowestSpot + stairsTop) * 0.5 + 8),
    )
    if (heroY > stairsTop - 16 && stairsBox && Math.abs(heroX - stairsBox.cx) < 110) {
      heroX = Math.max(44, stairsBox.left - 44)
    }
    heroDir = 'down'
  } else if (prevW > 0 && prevH > 0) {
    heroX = Math.max(24, Math.min(stageW - 24, (heroX / prevW) * stageW))
    heroY = Math.max(36, Math.min(stageH - 18, (heroY / prevH) * stageH))
  }
}

function setDirection(dx: number, dy: number) {
  let next: HeroDir
  if (Math.abs(dx) >= Math.abs(dy)) {
    next = dx < 0 ? 'left' : 'right'
  } else {
    next = dy < 0 ? 'up' : 'down'
  }
  if ((next === 'left' || next === 'right') && next !== lastHoriz) {
    lastHoriz = next
    flipT = 0
  }
  heroDir = next
}

function startDescent() {
  if (descending.value) return
  descending.value = true
  emittedEnter = false
  requestPreload()
  targetX = null
  targetY = null
  pendingSpotId.value = null
  keys.clear()
  descentStartT = performance.now()
  if (reducedMotion) {
    window.setTimeout(() => {
      if (!emittedEnter) {
        emittedEnter = true
        emit('enter-coast')
      }
    }, 180)
  }
}

function walkToStairs() {
  if (descending.value) return
  requestPreload()
  hasMoved.value = true
  pendingSpotId.value = null
  if (!stairsBox) {
    startDescent()
    return
  }
  const dist = Math.hypot(heroX - stairsBox.cx, heroY - stairsBox.cy)
  if (dist < 42) {
    startDescent()
    return
  }
  targetX = stairsBox.cx
  targetY = stairsBox.cy
  targetGoal = 'stairs'
  tapRipple = { x: stairsBox.cx, y: stairsBox.cy, t: 0 }
}

function onTokenClick(e: MouseEvent, spot: HomeSpot) {
  if (descending.value) {
    e.preventDefault()
    return
  }
  // Modified clicks let the browser open in a new tab immediately
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  // Already standing on this icon? Let the link open normally!
  if (activeSpotId.value === spot.id && spot.href) return
  e.preventDefault()
  e.stopPropagation()
  hasMoved.value = true
  const box = spotBoxes.find(b => b.id === spot.id)
  if (box) {
    pendingSpotId.value = spot.id
    targetX = box.cx
    targetY = box.cy + 14
    targetGoal = 'walk'
    tapRipple = { x: box.cx, y: box.cy + 14, t: 0 }
  } else {
    activeSpotId.value = spot.id
  }
}

function stepOffSpot() {
  activeSpotId.value = null
  pendingSpotId.value = null
  // Nudge hero slightly south of the icon so they don't immediately re-trigger it
  const cur = spotBoxes.find(b => Math.hypot(heroX - b.cx, heroY - b.cy) < 54)
  if (cur) {
    targetX = cur.cx
    targetY = Math.min(stageH - 22, cur.bottom + 36)
    targetGoal = 'walk'
  }
}

function stagePointFromEvent(e: PointerEvent): { x: number; y: number } | null {
  const stage = stageEl.value
  if (!stage) return null
  const r = stage.getBoundingClientRect()
  return {
    x: Math.max(20, Math.min(r.width - 20, e.clientX - r.left)),
    y: Math.max(32, Math.min(r.height - 14, e.clientY - r.top)),
  }
}

function onStagePointerDown(e: PointerEvent) {
  if (descending.value) return
  // Don't hijack clicks on icon links or stairs button
  const target = e.target as HTMLElement | null
  if (target?.closest('a, button')) return
  const pt = stagePointFromEvent(e)
  if (!pt) return
  hasMoved.value = true
  pendingSpotId.value = null
  targetGoal = 'walk'
  targetX = pt.x
  targetY = pt.y
  tapRipple = { x: pt.x, y: pt.y, t: 0 }
  dragPointerId = e.pointerId
  try { stageEl.value?.setPointerCapture(e.pointerId) } catch { /* ignore */ }
}

function onStagePointerMove(e: PointerEvent) {
  if (dragPointerId === null || e.pointerId !== dragPointerId || descending.value) return
  const pt = stagePointFromEvent(e)
  if (!pt) return
  targetGoal = 'walk'
  targetX = pt.x
  targetY = pt.y
}

function onStagePointerUp(e: PointerEvent) {
  if (dragPointerId !== null && e.pointerId === dragPointerId) {
    dragPointerId = null
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (descending.value) return
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return

  const code = e.code
  if (
    code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' ||
    code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
  ) {
    e.preventDefault()
    keys.add(code)
    hasMoved.value = true
    targetX = null
    targetY = null
    pendingSpotId.value = null
    return
  }

  if (code === 'Enter' || code === 'Space') {
    // Let focused buttons/links handle their own Enter/Space
    if (tag === 'A' || tag === 'BUTTON') return
    if (nearStairs.value) {
      e.preventDefault()
      startDescent()
      return
    }
    if (activeSpot.value?.href) {
      e.preventDefault()
      window.open(activeSpot.value.href, '_blank', 'noopener,noreferrer')
    }
  }
}

function onKeyUp(e: KeyboardEvent) {
  keys.delete(e.code)
}

function onBlur() {
  keys.clear()
  dragPointerId = null
}

function refreshHeroSprites() {
  if (typeof document === 'undefined') return
  sprites = buildHeroCutoutSprites()
}

function checkTouches() {
  // Check icon overlap (character feet/body against each die-cut icon card)
  let bestId: string | null = null
  let bestDist = Infinity
  for (const box of spotBoxes) {
    const padX = activeSpotId.value === box.id ? 14 : 8
    const padY = activeSpotId.value === box.id ? 18 : 12
    // Hero's visual body sits ~12px above feet (heroY)
    const bodyY = heroY - 12
    const inside =
      heroX >= box.left - padX &&
      heroX <= box.right + padX &&
      bodyY >= box.top - padY &&
      heroY <= box.bottom + padY
    if (inside) {
      const d = Math.hypot(heroX - box.cx, bodyY - box.cy)
      if (d < bestDist) {
        bestDist = d
        bestId = box.id
      }
    }
  }
  if (bestId !== activeSpotId.value) {
    activeSpotId.value = bestId
  }
  if (bestId && pendingSpotId.value === bestId) {
    pendingSpotId.value = null
  }

  // Check proximity & step-on for the stairs down the outside of Petter's house
  if (stairsBox) {
    const dx = Math.max(stairsBox.left - heroX, 0, heroX - stairsBox.right)
    const dy = Math.max(stairsBox.top - heroY, 0, heroY - stairsBox.bottom)
    const dist = Math.hypot(dx, dy)
    nearStairs.value = dist < 56
    if (dist < 110) requestPreload()

    const steppedOn =
      heroX >= stairsBox.left + 8 &&
      heroX <= stairsBox.right - 8 &&
      heroY >= stairsBox.top + 8 &&
      heroY <= stairsBox.bottom + 8
    if (steppedOn && hasMoved.value) {
      startDescent()
    }
  }
}

function drawHero(nowMs: number) {
  const canvas = heroCanvas.value
  if (!canvas || !sprites) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = canvas.width / Math.max(1, stageW)
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, stageW, stageH)
  ctx.imageSmoothingEnabled = false

  // Subtle ink-and-paper tap target ring
  if (tapRipple) {
    const a = Math.max(0, 1 - tapRipple.t / 0.42)
    const r = 6 + tapRipple.t * 36
    ctx.save()
    ctx.strokeStyle = `rgba(38, 24, 44, ${(a * 0.42).toFixed(3)})`
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(tapRipple.x, tapRipple.y, r, r * 0.56, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // Integer pixel scale so every pixel & cream paper rim stays razor-sharp
  const pxScale = stageW < 520 ? 2 : 3
  const drawW = sprites.w * pxScale
  const drawH = sprites.h * pxScale

  const frameIdx = heroMoving ? (Math.floor(walkAnimT * 7.5) % 2 === 0 ? 1 : 2) : 0
  const img = sprites[heroDir][frameIdx]!
  const idleBob = heroMoving || reducedMotion ? 0 : Math.round(Math.sin(nowMs * 0.0042) * 0.8)
  const walkBob = heroMoving && !reducedMotion ? Math.round(Math.abs(Math.sin(walkAnimT * 7.5 * Math.PI)) * 2) : 0

  // Paper-card turn flip squash (matches Paper Theatre standees.ts FLIP_DURATION)
  const flipScaleX = reducedMotion || flipT >= 1
    ? 1
    : 0.22 + 0.78 * Math.abs(Math.cos((1 - flipT) * Math.PI * 0.5))

  // Grounded elliptical contact shadow under the paper cutout's feet
  ctx.fillStyle = 'rgba(38, 24, 44, 0.22)'
  ctx.beginPath()
  ctx.ellipse(
    Math.round(heroX),
    Math.round(heroY + 1),
    Math.round(drawW * 0.31),
    Math.round(pxScale * 2.1),
    0,
    0,
    Math.PI * 2,
  )
  ctx.fill()

  // Draw the die-cut paper standee hero
  ctx.save()
  ctx.translate(Math.round(heroX), Math.round(heroY - walkBob + idleBob))
  ctx.scale(flipScaleX, 1)
  ctx.drawImage(img, Math.round(-drawW / 2), Math.round(-drawH + pxScale * 2), drawW, drawH)
  ctx.restore()

  ctx.restore()
}

function drawDescent(nowMs: number) {
  const canvas = descentCanvas.value
  if (!canvas || !sprites) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const cw = window.innerWidth
  const ch = window.innerHeight
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr)
    canvas.height = Math.round(ch * dpr)
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const durationMs = 1150
  const progress = Math.min(1, (nowMs - descentStartT) / durationMs)
  drawHouseStairsScene(ctx, cw, ch, sprites, progress, nowMs / 1000)
  if (progress >= 1 && !emittedEnter) {
    emittedEnter = true
    emit('enter-coast')
  }
}

function loop(nowMs: number) {
  raf = requestAnimationFrame(loop)
  const dt = lastFrameT ? Math.min(0.05, (nowMs - lastFrameT) / 1000) : 0.016
  lastFrameT = nowMs

  if (descending.value) {
    if (!reducedMotion) drawDescent(nowMs)
    return
  }

  let vx = 0
  let vy = 0
  if (keys.has('ArrowLeft') || keys.has('KeyA')) vx -= 1
  if (keys.has('ArrowRight') || keys.has('KeyD')) vx += 1
  if (keys.has('ArrowUp') || keys.has('KeyW')) vy -= 1
  if (keys.has('ArrowDown') || keys.has('KeyS')) vy += 1

  const speed = stageW < 520 ? 185 : 240

  if (vx !== 0 || vy !== 0) {
    const len = Math.hypot(vx, vy)
    vx /= len
    vy /= len
    heroX = Math.max(20, Math.min(stageW - 20, heroX + vx * speed * dt))
    heroY = Math.max(32, Math.min(stageH - 14, heroY + vy * speed * dt))
    setDirection(vx, vy)
    heroMoving = true
    walkAnimT += dt
  } else if (targetX !== null && targetY !== null) {
    const dx = targetX - heroX
    const dy = targetY - heroY
    const dist = Math.hypot(dx, dy)
    if (dist <= speed * dt + 2) {
      heroX = targetX
      heroY = targetY
      targetX = null
      targetY = null
      heroMoving = false
      if (targetGoal === 'stairs') {
        targetGoal = 'walk'
        startDescent()
        return
      }
    } else {
      const nx = dx / dist
      const ny = dy / dist
      heroX = Math.max(20, Math.min(stageW - 20, heroX + nx * speed * dt))
      heroY = Math.max(32, Math.min(stageH - 14, heroY + ny * speed * dt))
      setDirection(nx, ny)
      heroMoving = true
      walkAnimT += dt
    }
  } else {
    heroMoving = false
    walkAnimT = 0
  }

  if (flipT < 1) flipT = Math.min(1, flipT + dt / 0.11)
  if (tapRipple) {
    tapRipple.t += dt
    if (tapRipple.t > 0.44) tapRipple = null
  }

  checkTouches()
  drawHero(nowMs)
}

onMounted(() => {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  refreshHeroSprites()
  nextTick(() => {
    measureLayout(true)
    if (stageEl.value) {
      resizeObs = new ResizeObserver(() => measureLayout(false))
      resizeObs.observe(stageEl.value)
    }
  })
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  window.addEventListener('storage', refreshHeroSprites)
  window.addEventListener('focus', refreshHeroSprites)
  // Warm up Neon Coast in the background once idle so taking the stairs is instant
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => requestPreload(), { timeout: 4500 })
  } else {
    globalThis.setTimeout(requestPreload, 2500)
  }
  raf = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  resizeObs?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onBlur)
  window.removeEventListener('storage', refreshHeroSprites)
  window.removeEventListener('focus', refreshHeroSprites)
})
</script>

<style scoped>
.hp-root {
  position: relative;
  width: 100%;
  height: var(--app-height, 100dvh);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  /* Warm cream rag stationery matching Neon Coast Paper Theatre (Side A) */
  background:
    radial-gradient(ellipse 110% 80% at 50% 0%, #fbf6eb 0%, #f3ead8 58%, #e9dcc4 100%);
  color: #26182c;
  font-family: var(--font-person, system-ui, sans-serif);
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

/* Whisper-light paper fiber grain */
.hp-paper-grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.34;
  background-image:
    radial-gradient(rgba(38, 24, 44, 0.055) 1px, transparent 1px),
    radial-gradient(rgba(156, 130, 102, 0.065) 1px, transparent 1px);
  background-size: 24px 24px, 11px 11px;
  background-position: 0 0, 5px 7px;
}

.hp-shell {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  width: min(920px, 100%);
  margin: 0 auto;
  padding:
    calc(max(16px, var(--app-safe-top, 0px)) + 10px)
    clamp(14px, 3vw, 28px)
    calc(max(12px, var(--app-safe-bottom, 0px)) + 6px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: clamp(12px, 2vh, 20px);
}

/* ---- UPPER PART: Profile / Intro Paper Card ---- */
.hp-top {
  flex: 0 0 auto;
}

.hp-card {
  --spot-accent: #e08a4c;
  position: relative;
  min-height: clamp(148px, 23vh, 198px);
  padding: clamp(18px, 2.6vw, 26px) clamp(18px, 3vw, 30px);
  box-sizing: border-box;
  background: linear-gradient(180deg, #fdfaf2 0%, #f8f1e2 100%);
  border: 2px solid #26182c;
  border-radius: 3px;
  box-shadow:
    0 4px 0 0 #d8c3a2,
    0 6px 0 0 #26182c,
    0 14px 28px rgba(38, 24, 44, 0.14);
  display: flex;
  align-items: center;
  overflow: hidden;
  transition: box-shadow 0.2s ease;
}

/* Craft-paper J-card top stripe when showing a social profile */
.hp-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 5px;
  background: var(--spot-accent);
  border-bottom: 1px solid rgba(38, 24, 44, 0.25);
  opacity: 0.72;
  transition: background-color 0.2s ease, opacity 0.2s ease;
}

.hp-card--spot::before {
  opacity: 1;
}

/* Subtle translucent masking-tape strip holding the top sheet */
.hp-tape {
  position: absolute;
  top: -4px;
  left: 50%;
  width: 68px;
  height: 14px;
  transform: translateX(-50%) rotate(-1.2deg);
  background: rgba(234, 215, 167, 0.78);
  border: 1px solid rgba(156, 130, 102, 0.35);
  pointer-events: none;
}

/* Subtle folded dog-ear corner (matching corner.ts) */
.hp-dogear {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 18px;
  height: 18px;
  background: linear-gradient(315deg, #e5d4b7 50%, #d4be9b 50%, #cbb48c 54%, transparent 55%);
  border-top: 1px solid rgba(38, 24, 44, 0.16);
  border-left: 1px solid rgba(38, 24, 44, 0.16);
  pointer-events: none;
}

.hp-card-body {
  width: 100%;
}

.hp-card-body--spot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.hp-spot-head {
  display: flex;
  align-items: flex-start;
  gap: clamp(12px, 2vw, 18px);
  min-width: 0;
  flex: 1;
}

.hp-spot-badge {
  flex: 0 0 auto;
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  background: #fbf7ef;
  border: 2px solid #26182c;
  border-radius: 3px;
  box-shadow: 0 3px 0 #d8c3a2, 0 4px 0 #26182c;
  color: var(--badge-color, #26182c);
}

.hp-icon-svg {
  width: 24px;
  height: 24px;
  fill: currentColor;
}

.hp-spot-copy,
.hp-intro-copy {
  min-width: 0;
}

/* Editable HTML typography inside homepage.html */
.hp-intro-copy :deep(.hp-eyebrow),
.hp-spot-copy :deep(.hp-handle) {
  margin: 0 0 3px;
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6b5873;
}

.hp-intro-copy :deep(h1) {
  margin: 0 0 6px;
  font-size: clamp(1.9rem, 4.4vw, 2.85rem);
  font-weight: 500;
  line-height: 1.06;
  letter-spacing: -0.02em;
  color: #26182c;
}

.hp-spot-copy :deep(h2) {
  margin: 0 0 4px;
  font-size: clamp(1.35rem, 3vw, 1.85rem);
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.015em;
  color: #26182c;
}

.hp-intro-copy :deep(.hp-lead),
.hp-spot-copy :deep(.hp-lead) {
  margin: 0;
  font-size: clamp(0.95rem, 1.8vw, 1.08rem);
  font-weight: 400;
  line-height: 1.45;
  color: #3d2e47;
  max-width: 62ch;
}

.hp-intro-copy :deep(.hp-meta) {
  margin: 8px 0 0;
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 11.5px;
  color: #7c6985;
}

.hp-spot-copy :deep(.hp-tags) {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.hp-spot-copy :deep(.hp-tags li) {
  padding: 2px 8px;
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 11px;
  color: #3d2e47;
  background: #f1e5cf;
  border: 1px solid rgba(38, 24, 44, 0.25);
  border-radius: 2px;
}

.hp-spot-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.hp-visit-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 15px;
  font-family: var(--font-person, system-ui, sans-serif);
  font-size: 14px;
  font-weight: 500;
  color: #fdfaf2;
  background: #26182c;
  border: 2px solid #26182c;
  border-radius: 3px;
  text-decoration: none;
  white-space: nowrap;
  box-shadow: 0 3px 0 #cbb48c;
  transition: transform 0.12s ease, background-color 0.12s ease;
}

.hp-visit-btn:hover,
.hp-visit-btn:focus-visible {
  background: var(--spot-accent, #3a2344);
  transform: translateY(-1px);
  outline: none;
}

.hp-visit-arrow {
  font-size: 13px;
  line-height: 1;
}

.hp-key-tip {
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 11px;
  color: #7c6985;
  padding: 2px 6px;
  border: 1px solid rgba(38, 24, 44, 0.22);
  border-radius: 2px;
  background: #f4ebd8;
}

.hp-clear-btn {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1.5px solid rgba(38, 24, 44, 0.28);
  border-radius: 3px;
  background: #f5ecdc;
  color: #4a3954;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}

.hp-clear-btn:hover,
.hp-clear-btn:focus-visible {
  background: #ebe0ca;
  color: #26182c;
  outline: none;
}

/* Card transition */
.hp-card-swap-enter-active,
.hp-card-swap-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}
.hp-card-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}
.hp-card-swap-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}

/* ---- LOWER WALKABLE STAGE ---- */
.hp-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 220px;
  border: 2px solid rgba(38, 24, 44, 0.22);
  border-radius: 4px;
  background:
    radial-gradient(circle at 50% 42%, rgba(255, 251, 242, 0.72) 0%, rgba(242, 231, 211, 0.56) 72%, rgba(227, 210, 182, 0.6) 100%);
  box-shadow:
    inset 0 2px 10px rgba(38, 24, 44, 0.06),
    0 3px 0 rgba(216, 195, 162, 0.65);
  overflow: hidden;
  cursor: pointer;
}

.hp-stage::before {
  /* Faint stationery / cutting-mat dot guides */
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(rgba(38, 24, 44, 0.11) 1px, transparent 1px);
  background-size: 28px 28px;
  background-position: 14px 14px;
  opacity: 0.55;
}

/* Social icons row / grid */
.hp-spots {
  position: relative;
  z-index: 2;
  margin: clamp(18px, 3.6vh, 38px) clamp(12px, 3vw, 32px) 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: clamp(10px, 2vw, 18px);
  max-width: 780px;
  margin-left: auto;
  margin-right: auto;
  padding-inline: clamp(10px, 2.5vw, 24px);
}

.hp-spot-item {
  display: flex;
  justify-content: center;
}

.hp-token {
  --token-accent: #e08a4c;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  text-decoration: none;
  color: #26182c;
  transition: transform 0.16s ease;
  -webkit-tap-highlight-color: transparent;
}

.hp-token-card {
  width: 56px;
  height: 56px;
  display: grid;
  place-items: center;
  background: #fbf7ef;
  border: 2px solid #26182c;
  border-radius: 4px;
  /* Die-cut paper-cutout cardstock edge */
  box-shadow:
    0 0 0 3px #f7f0db,
    0 0 0 4.5px rgba(38, 24, 44, 0.2),
    0 4px 0 2px #d8c3a2,
    0 6px 0 2px #26182c,
    0 10px 16px rgba(38, 24, 44, 0.14);
  color: #2c1e36;
  transition: transform 0.16s ease, box-shadow 0.16s ease, color 0.16s ease, background-color 0.16s ease;
}

.hp-token-svg {
  width: 26px;
  height: 26px;
  fill: currentColor;
}

.hp-token-label {
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 11.5px;
  font-weight: 400;
  color: #4c3b57;
  padding: 1px 6px;
  border-radius: 2px;
  background: rgba(251, 247, 239, 0.8);
  white-space: nowrap;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.hp-token:hover .hp-token-card,
.hp-token:focus-visible .hp-token-card {
  transform: translateY(-2px);
  color: var(--token-accent);
}

.hp-token--active .hp-token-card {
  transform: translateY(-4px);
  color: var(--token-accent);
  background: #fffdf8;
  box-shadow:
    0 0 0 3px #fffdf8,
    0 0 0 5px var(--token-accent),
    0 5px 0 2px #d8c3a2,
    0 7px 0 2px #26182c,
    0 14px 22px rgba(38, 24, 44, 0.22);
}

.hp-token--active .hp-token-label {
  color: #fdfaf2;
  background: #26182c;
}

.hp-token--target .hp-token-card {
  box-shadow:
    0 0 0 3px #f7f0db,
    0 0 0 5px rgba(224, 138, 76, 0.65),
    0 4px 0 2px #d8c3a2,
    0 6px 0 2px #26182c;
}

.hp-token:focus-visible {
  outline: none;
}

/* Controls whisper at bottom-left of stage */
.hp-whisper {
  position: absolute;
  left: 14px;
  bottom: 12px;
  z-index: 2;
  margin: 0;
  padding: 5px 10px;
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 11px;
  color: #6b5873;
  background: rgba(251, 247, 239, 0.88);
  border: 1px solid rgba(38, 24, 44, 0.2);
  border-radius: 2px;
  pointer-events: none;
  opacity: 0;
  animation: hp-fade-in 0.5s ease 0.9s forwards;
  transition: opacity 0.45s ease;
}

.hp-whisper--gone {
  animation: none;
  opacity: 0;
}

@keyframes hp-fade-in {
  to { opacity: 1; }
}

/* ---- STAIRS DOWN THE OUTSIDE OF PETTER'S HOUSE ---- */
.hp-stairs {
  position: absolute;
  right: clamp(12px, 2.4vw, 24px);
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 10px 12px 10px 10px;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  color: #26182c;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.16s ease;
}

.hp-stairs:hover,
.hp-stairs:focus-visible,
.hp-stairs--near {
  transform: translateY(-2px);
  outline: none;
}

/* Exterior corner of Petter's plum-violet house + warm window */
.hp-stairs-eave {
  position: relative;
  width: 34px;
  height: 54px;
  display: flex;
  flex-direction: column;
  border: 2px solid #26182c;
  border-bottom: 0;
  box-shadow: -3px -2px 0 #f7f0db, -4px -3px 0 rgba(38, 24, 44, 0.22);
  overflow: hidden;
  border-radius: 2px 2px 0 0;
}

.hp-stairs-roof {
  height: 20px;
  background:
    repeating-linear-gradient(180deg, #7b3878 0 4px, #5b265c 4px 5px, #92488e 5px 6px);
  border-bottom: 2px solid #26182c;
}

.hp-stairs-wall {
  flex: 1;
  background:
    repeating-linear-gradient(90deg, #3d2a5a 0 5px, #2e1f46 5px 6px);
  display: grid;
  place-items: center;
}

.hp-stairs-window {
  width: 12px;
  height: 9px;
  background: linear-gradient(90deg, #fff1b0 0 45%, #3d2a5a 45% 55%, #ffd23f 55% 100%);
  border: 1.5px solid #26182c;
  box-shadow: 0 0 8px rgba(255, 210, 63, 0.55);
}

/* Stepping wooden paper-cutout stairs descending into Neon Coast twilight */
.hp-stairs-steps {
  position: relative;
  width: 58px;
  height: 52px;
  margin-left: -10px;
  border: 2px solid #26182c;
  border-bottom: 0;
  border-radius: 2px 2px 0 0;
  background: linear-gradient(180deg, #321d52 0%, #1d1035 58%, #0e071d 100%);
  box-shadow:
    0 0 0 3px #f7f0db,
    0 0 0 4.5px rgba(38, 24, 44, 0.24);
  overflow: hidden;
}

.hp-stairs-rail {
  position: absolute;
  left: 4px;
  top: 5px;
  width: 54px;
  height: 3px;
  background: #e5bc85;
  border: 1px solid #26182c;
  transform: rotate(28deg);
  transform-origin: left center;
  z-index: 3;
}

.hp-stairs-tread {
  position: absolute;
  left: 0;
  height: 8px;
  background: linear-gradient(180deg, #d8a76e 0 4px, #8b5738 4px 8px);
  border-top: 1.5px solid #26182c;
  border-right: 1.5px solid #26182c;
}
.hp-stairs-tread--1 { top: 8px; width: 22px; }
.hp-stairs-tread--2 { top: 18px; width: 32px; }
.hp-stairs-tread--3 { top: 28px; width: 42px; }
.hp-stairs-tread--4 { top: 38px; width: 52px; }

.hp-stairs-glow {
  position: absolute;
  inset: auto 0 0 0;
  height: 16px;
  background: linear-gradient(180deg, transparent, rgba(47, 243, 255, 0.42));
  transition: opacity 0.2s ease;
  opacity: 0.72;
}

.hp-stairs--near .hp-stairs-glow,
.hp-stairs:hover .hp-stairs-glow {
  opacity: 1;
}

/* Signpost beside the stairs */
.hp-stairs-sign {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 11px 6px;
  background: linear-gradient(180deg, #2ff3ff 0 3px, #26182c 3px 4px, #fbf6ec 4px 100%);
  border: 2px solid #26182c;
  border-radius: 3px;
  box-shadow:
    0 3px 0 #d8c3a2,
    0 5px 0 #26182c,
    0 8px 14px rgba(38, 24, 44, 0.16);
}

.hp-stairs-title {
  font-family: var(--font-pixel, var(--font-machine));
  font-size: 13px;
  line-height: 1.25;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #26182c;
}

.hp-stairs-arrow {
  display: inline-block;
  color: #c8458a;
  transition: transform 0.2s ease;
}

.hp-stairs:hover .hp-stairs-arrow,
.hp-stairs--near .hp-stairs-arrow {
  transform: translateY(2px);
}

.hp-stairs-sub {
  font-family: var(--font-machine, ui-monospace, monospace);
  font-size: 10.5px;
  color: #6b5873;
  line-height: 1.25;
}

/* Hero overlay canvas (draws crisp pixel cutout above the stage floor) */
.hp-hero-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 4;
  pointer-events: none;
  image-rendering: pixelated;
}

/* ---- EXTERIOR-HOUSE STAIR DESCENT OVERLAY ---- */
.hp-descent {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: #0b0616;
  animation: hp-descent-in 0.18s ease forwards;
}

.hp-descent-canvas {
  width: 100%;
  height: 100%;
  display: block;
  image-rendering: pixelated;
}

.hp-descent-caption {
  position: absolute;
  left: 50%;
  bottom: calc(24px + var(--app-safe-bottom, 0px));
  transform: translateX(-50%);
  margin: 0;
  padding: 8px 14px;
  font-family: var(--font-pixel, var(--font-machine));
  font-size: 14px;
  letter-spacing: 0.05em;
  color: #26182c;
  background: #f6efe2;
  border: 2px solid #26182c;
  box-shadow: 0 3px 0 #d8c3a2, 0 5px 0 #26182c;
  white-space: nowrap;
}

@keyframes hp-descent-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* ---- RESPONSIVE: Phones & compact viewports (checked at 375x667 and 390x844) ---- */
@media (max-width: 680px) {
  .hp-card {
    min-height: 138px;
    padding: 15px 15px 14px;
  }

  .hp-card-body--spot {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .hp-spot-badge {
    width: 40px;
    height: 40px;
  }

  .hp-icon-svg {
    width: 20px;
    height: 20px;
  }

  .hp-spot-actions {
    width: 100%;
    justify-content: space-between;
    padding-right: 12px;
    box-sizing: border-box;
  }

  .hp-key-tip {
    display: none;
  }

  .hp-visit-btn {
    padding: 8px 13px;
    font-size: 13.5px;
  }

  .hp-spots {
    margin-top: 14px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px 6px;
    padding-inline: 8px;
  }

  .hp-token-card {
    width: 48px;
    height: 48px;
  }

  .hp-token-svg {
    width: 22px;
    height: 22px;
  }

  .hp-token-label {
    font-size: 10.5px;
  }

  .hp-whisper {
    display: none;
  }

  .hp-stairs {
    left: 50%;
    right: auto;
    transform: translateX(-50%);
    padding: 8px 10px 8px;
  }

  .hp-stairs:hover,
  .hp-stairs:focus-visible,
  .hp-stairs--near {
    transform: translateX(-50%) translateY(-2px);
  }

  .hp-stairs-eave {
    width: 28px;
    height: 44px;
  }

  .hp-stairs-steps {
    width: 48px;
    height: 44px;
  }

  .hp-stairs-sub {
    display: none;
  }
}

@media (max-height: 700px) and (max-width: 520px) {
  .hp-shell {
    gap: 8px;
    padding-top: calc(max(10px, var(--app-safe-top, 0px)) + 4px);
  }

  .hp-card {
    min-height: 122px;
    padding: 12px 14px;
  }

  .hp-intro-copy :deep(h1) {
    font-size: 1.65rem;
    margin-bottom: 4px;
  }

  .hp-intro-copy :deep(.hp-lead),
  .hp-spot-copy :deep(.hp-lead) {
    font-size: 0.88rem;
    line-height: 1.38;
  }

  .hp-spot-copy :deep(.hp-tags) {
    margin-top: 6px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hp-card-swap-enter-active,
  .hp-card-swap-leave-active,
  .hp-token,
  .hp-token-card,
  .hp-stairs,
  .hp-whisper,
  .hp-descent {
    animation-duration: 0s;
    transition: none;
  }
}
</style>
