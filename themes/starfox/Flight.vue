<template>
  <div class="sfx-wrap">
    <canvas ref="canvas" class="sfx-canvas"></canvas>
    <button
      v-if="running"
      class="sfx-pause px-btn"
      type="button"
      :aria-label="paused ? 'Resume' : 'Pause'"
      :title="paused ? 'RESUME (P / ESC)' : 'PAUSE (P / ESC)'"
      @touchstart.prevent.stop="onPauseButton"
      @click.prevent.stop="onPauseButton"
    >
      {{ paused ? '▶' : 'II' }}
    </button>
    <div v-if="paused && running" class="sfx-paused-layer" role="dialog" aria-label="Game paused">
      <div class="sfx-paused-card px-box">
        <p class="px-hud sfx-paused-title">PAUSED</p>
        <div class="sfx-paused-actions">
          <button
            class="px-btn sfx-paused-btn sfx-paused-btn--resume"
            type="button"
            @touchstart.prevent.stop="onPauseButton"
            @click.prevent.stop="onPauseButton"
          >
            ▶ RESUME
          </button>
          <button
            class="px-btn sfx-paused-btn sfx-paused-btn--quit"
            type="button"
            @touchstart.prevent.stop="quitToGameOver"
            @click.prevent.stop="quitToGameOver"
          >
            QUIT RUN
          </button>
        </div>
        <p class="px-hint px-dim sfx-paused-hint">{{ hint('ESC OR P RESUMES · HOLD ESC QUITS', 'TAP RESUME OR QUIT') }}</p>
      </div>
    </div>
    <div v-if="showBomb" class="sfx-thrust-btns">
      <button
        class="sfx-thrust-btn sfx-thrust-btn--boost px-btn"
        type="button"
        aria-label="Boost"
        @touchstart.prevent.stop="setThrustTouch('boost', true)"
        @touchend.prevent.stop="setThrustTouch('boost', false)"
        @touchcancel.prevent.stop="setThrustTouch('boost', false)"
        @mousedown.prevent="setThrustTouch('boost', true)"
        @mouseup.prevent="setThrustTouch('boost', false)"
        @mouseleave="setThrustTouch('boost', false)"
      >
        BST
      </button>
      <button
        class="sfx-thrust-btn sfx-thrust-btn--brake px-btn"
        type="button"
        aria-label="Brake"
        @touchstart.prevent.stop="setThrustTouch('brake', true)"
        @touchend.prevent.stop="setThrustTouch('brake', false)"
        @touchcancel.prevent.stop="setThrustTouch('brake', false)"
        @mousedown.prevent="setThrustTouch('brake', true)"
        @mouseup.prevent="setThrustTouch('brake', false)"
        @mouseleave="setThrustTouch('brake', false)"
      >
        BRK
      </button>
    </div>
    <button
      v-if="showBomb"
      class="sfx-bomb px-btn"
      type="button"
      aria-label="Nova bomb"
      @touchstart.prevent.stop="onBombButton"
      @click.prevent="onBombButton"
    >
      BOMB
    </button>
    <EscHold :is-active="escActive" :paused="paused" :show-paused="false" @tap="togglePause" @hold="quitToGameOver" />
  </div>
</template>

<script setup lang="ts">
/**
 * Star Fox — OPERATION NIGHTLIGHT (redesign 2026-09-25). The Vue shell of
 * an on-rails 3D shooter in three.js behind the landing overlay: the
 * render loop, input, the pixel stage, and events up to Landing.vue for
 * the HUD. The scene itself lives in ./scene (one module per system,
 * sharing a context; see scene/ctx.ts):
 *
 *   env        sky, sun, biome ground, ridges, warp, chase camera
 *   obstacles  biome props (tall/float), mines, arches
 *   player     the Hangar ship, roll, lasers, charge shot, bomb, shield
 *   squad      three wingmen on their own brains
 *   enemies    pools per kind + behaviours (+ setpieces: rival, Dingo)
 *   shots      lasers, bolts, charge orbs, nova bombs
 *   pickups    capsules and rings
 *   fx         sparks, debris, rings, shockwaves, light flashes
 *   boss       the five sector bosses (scene/bosses/, rules in bosses.ts)
 *   encounter  the scripted travel (encounters.ts) → spawns and cues
 *   storyGlue  the intercom director on the game clock
 *   run        sectors, phases, arsenal timers, the end of a run
 *   overlay    lights for the stage's light map, HUD marks on the stage
 *
 * Events: score distance health sector boss squad arsenal toast alert
 * callout title intercom intercomShown started restart over death.
 * `?debug=starfox` adds window.__starfox (scene/debug.ts).
 */
import * as THREE from 'three'
import EscHold from '../base/EscHold.vue'
import { safeBottom } from '../base/safeBottom'
import { createPixelStage, type PixelStage } from '../base/pixel/stage'
import { HP_MAX, type SectorPhase } from './balance'
import { createArsenal } from './arsenal'
import { callsignFrom, squadFor } from './story'
import { createPixelPipeline, type PixelPipeline } from './pixel'
import { P, disposeModelCaches } from './models/core'
import { makeGlowTexture } from '~/themes/ships/three'
import { readStoredPlayer } from '~/composables/useLeaderboard'
import { useSound } from '~/composables/useSound'
import {
  LANE_Y_HI, LANE_Y_LO, createSfx, live,
  type ArsenalHud, type Ctx, type DeathSummary, type IntercomView, type Out, type RunMode, type SectorClearMedalView, type SquadHud,
} from './scene/ctx'
import { createEnv } from './scene/env'
import { createFx } from './scene/fx'
import { createObstacles } from './scene/obstacles'
import { createShots } from './scene/shots'
import { createStoryGlue } from './scene/storyGlue'
import { createBoss } from './scene/boss'
import { createPhantom } from './scene/phantom'
import { createEnemies } from './scene/enemies'
import { createPlayer } from './scene/player'
import { createSquad } from './scene/squad'
import { createPickups } from './scene/pickups'
import { createSetPieces } from './scene/setpieces'
import { createEncounters } from './scene/encounter'
import { createRun, type StartOpts } from './scene/run'
import { createOverlay, type Overlay } from './scene/overlay'
import { installDebug, type FrameStats } from './scene/debug'

const emit = defineEmits<{
  score: [n: number]
  distance: [km: number]
  health: [hp: number, max: number]
  sector: [n: number, phase: SectorPhase]
  boss: [hp: number, max: number, active: boolean, name: string]
  squad: [list: SquadHud[]]
  arsenal: [a: ArsenalHud]
  medal: [m: SectorClearMedalView]
  toast: [text: string]
  alert: [text: string]
  callout: [text: string]
  title: [card: string]
  intercom: [line: IntercomView | null]
  intercomShown: [n: number]
  started: [mode: RunMode]
  restart: [mode: RunMode]
  titleReturn: []
  over: []
  death: [s: DeathSummary]
}>()

const sound = useSound()
const { isTouch, hint } = useInputMode()
const canvas = ref<HTMLCanvasElement | null>(null)
const paused = ref(false)
const running = ref(false)
const showBomb = computed(() => running.value && isTouch.value && !paused.value)
let lastPauseBtnAt = 0

let renderer: THREE.WebGLRenderer | null = null
let glCanvas: HTMLCanvasElement | null = null
let pipeline: PixelPipeline | null = null
let stage: PixelStage | null = null
let overlay: Overlay | null = null
let glowTex: THREE.CanvasTexture | null = null
let ctx: Ctx | null = null
let raf = 0
let last = 0
let idleTimer: ReturnType<typeof setTimeout> | null = null
let undebug: (() => void) | null = null
const stats: FrameStats = { fps: 60, frameMs: 16.7, workMs: 0, updateMs: 0, renderMs: 0, readMs: 0, stageMs: 0, calls: 0, tris: 0, lights: 0 }
const flashOpt = { color: P.hot as string, a: 0 }
const presentOpt = { ambient: '#c9bde6', flash: null as { color: string; a: number } | null }

const out: Out = {
  score: n => emit('score', n),
  distance: km => emit('distance', km),
  health: (hp, max) => emit('health', hp, max),
  sector: (n, phase) => emit('sector', n, phase),
  boss: (hp, max, active, name) => emit('boss', hp, max, active, name),
  squad: list => emit('squad', list.map(s => ({ ...s }))),
  arsenal: a => emit('arsenal', { ...a }),
  medal: m => emit('medal', { ...m }),
  toast: text => emit('toast', text),
  alert: text => emit('alert', text),
  callout: text => emit('callout', text),
  title: card => emit('title', card),
  intercom: line => emit('intercom', line),
  intercomShown: n => emit('intercomShown', n),
  started: mode => { running.value = true; emit('started', mode) },
  restart: mode => emit('restart', mode),
  over: () => { running.value = false; paused.value = false; emit('over') },
  death: s => emit('death', s),
}

// ---- loop -------------------------------------------------------------------
function update(c: Ctx, dt: number) {
  let simDt = dt
  if (c.hitStop > 0) {
    c.hitStop = Math.max(0, c.hitStop - dt)
    simDt = dt * 0.14
  }
  c.now += simDt
  c.run.update(simDt)
  c.enc.update(simDt)
  c.sets.update(simDt)
  c.player.update(simDt)
  c.squad.update(simDt)
  c.enemies.update(simDt)
  c.boss.update(simDt)
  c.phantom.update(simDt)
  c.shots.update(simDt)
  c.obstacles.update(simDt)
  c.pickups.update(simDt)
  c.fx.update(dt)
  c.env.update(simDt)
  c.story.update(simDt)
  if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 2.2)
}

function frame(nowMs: number) {
  raf = requestAnimationFrame(frame)
  const t0 = performance.now()
  const gap = nowMs - last || 16.7
  const dt = Math.min(0.05, gap / 1000)
  last = nowMs
  stats.frameMs += (gap - stats.frameMs) * 0.1
  stats.fps = 1000 / Math.max(1, stats.frameMs)
  const c = ctx
  if (!c || !pipeline || !stage || !glCanvas || !overlay) return
  if (!paused.value) update(c, dt)
  const t1 = performance.now()
  renderer!.info.reset()
  pipeline.render(c.scene, c.camera)
  const t2 = performance.now()
  const g = stage.begin()
  g.drawImage(glCanvas, 0, 0)
  stats.readMs += (performance.now() - t2 - stats.readMs) * 0.1
  overlay.lights()
  overlay.hud()
  if (c.flash > 0) {
    flashOpt.color = c.flashColor
    flashOpt.a = c.flash * 0.4
    presentOpt.flash = flashOpt
  } else presentOpt.flash = null
  stage.present(presentOpt)
  const t3 = performance.now()
  stats.workMs += (t3 - t0 - stats.workMs) * 0.1
  stats.updateMs += (t1 - t0 - stats.updateMs) * 0.1
  stats.renderMs += (t2 - t1 - stats.renderMs) * 0.1
  stats.stageMs += (t3 - t2 - stats.stageMs) * 0.1
  stats.calls = renderer!.info.render.calls
  stats.tris = renderer!.info.render.triangles
  stats.lights = stage.lights.length
}

function resize() {
  const c = ctx
  if (!renderer || !stage || !pipeline || !c) return
  const W = window.innerWidth
  const H = window.innerHeight
  c.portrait = H > W
  c.laneX = c.portrait ? 6.5 : 11
  // The 3D renders at the stage's logical size: ~320×200 on a monitor,
  // ~195×420 on a portrait phone, scaled up by a whole number.
  stage.resize(W, H, window.devicePixelRatio || 1, c.portrait ? 180 : 320, 180)
  pipeline.setSize(stage.vw, stage.vh)
  c.camera.aspect = stage.vw / stage.vh
  c.camera.fov = c.portrait ? 80 : 62
  // Render the view higher (the canvas stays full-bleed): by the bottom
  // band in the installed web app, and by 6 % more on portrait phones, so
  // the ship at the lane floor stays clear of the squad row and the dock.
  const bandL = Math.round(safeBottom() / stage.k) + (c.portrait ? Math.round(stage.vh * 0.06) : 0)
  if (bandL > 0) c.camera.setViewOffset(stage.vw, stage.vh, 0, bandL, stage.vw, stage.vh)
  else c.camera.clearViewOffset()
  c.camera.updateProjectionMatrix()
  c.env.resize()
}

// ---- Esc pause / hold-quit ----------------------------------------------------
function escActive(): boolean {
  return !!ctx && live(ctx)
}

function clearInput() {
  keys.clear()
  const inp = ctx?.player.input
  if (inp) {
    inp.left = inp.right = inp.up = inp.down = inp.fire = inp.charging = inp.boost = inp.brake = false
    inp.touch = false
  }
  steer.id = null
  chargeId = null
}

function togglePause(): void {
  if (!ctx || !live(ctx)) return
  paused.value = !paused.value
  clearInput()
  if (paused.value) sound.music.stop(false)
  else sound.music.start('starfox')
}

function onPauseButton(): void {
  const now = performance.now()
  if (now - lastPauseBtnAt < 120) return
  lastPauseBtnAt = now
  togglePause()
}

// A 3 s Escape hold cancels the run: the same end as losing the hull.
function quitToGameOver(): void {
  if (!ctx || !live(ctx)) return
  paused.value = false
  clearInput()
  ctx.run.end('quit')
}

function startRun(opts?: StartOpts) {
  if (!ctx) return
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  ctx.touch = isTouch.value
  clearInput()
  paused.value = false
  ctx.run.start(opts)
}

function startCampaign() {
  startRun({ mode: 'campaign', sector: 1 })
}

function startScoreAttack(sector: number) {
  startRun({ mode: 'scoreAttack', sector })
}

function returnToTitle() {
  if (!ctx) return
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  clearInput()
  paused.value = false
  running.value = false
  ctx.run.returnToTitle()
  emit('titleReturn')
}

defineExpose({ startCampaign, startScoreAttack, returnToTitle, togglePause, quitToGameOver })

// ---- input ----------------------------------------------------------------------
const keys = new Set<string>()
let lastLeftTap = 0
let lastRightTap = 0

function syncKeys() {
  const inp = ctx?.player.input
  if (!inp || inp.touch) return
  inp.left = keys.has('ArrowLeft') || keys.has('KeyA')
  inp.right = keys.has('ArrowRight') || keys.has('KeyD')
  inp.up = keys.has('ArrowUp') || keys.has('KeyW')
  inp.down = keys.has('ArrowDown') || keys.has('KeyS')
  inp.fire = keys.has('Space')
  inp.charging = keys.has('Space')
  inp.boost = keys.has('KeyE') || keys.has('KeyC')
  inp.brake = keys.has('KeyQ') || keys.has('KeyZ')
}

function onKeyDown(e: KeyboardEvent) {
  if (!ctx) return
  if (e.code === 'Enter' && !e.repeat && !isUiTarget(e.target) && (!ctx.started || (ctx.over && ctx.run.deathEmitted))) {
    if (ctx.over && ctx.mode === 'scoreAttack') startScoreAttack(ctx.scoreAttackSector)
    else startCampaign()
    return
  }
  // Escape belongs to EscHold (tap = pause, 3 s hold = quit); P pauses too.
  if (e.code === 'Escape') return
  if (e.code === 'KeyP' && !e.repeat) {
    if (live(ctx)) togglePause()
    return
  }
  if (!live(ctx) || paused.value) return
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault()
  if (e.repeat) return
  ctx.player.input.touch = false
  keys.add(e.code)
  const now = performance.now()
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    if (now - lastLeftTap < 280) ctx.player.roll(-1)
    lastLeftTap = now
  }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    if (now - lastRightTap < 280) ctx.player.roll(1)
    lastRightTap = now
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    const l = keys.has('ArrowLeft') || keys.has('KeyA')
    const r = keys.has('ArrowRight') || keys.has('KeyD')
    ctx.player.roll(r && !l ? 1 : l && !r ? -1 : 1)
  }
  if (e.code === 'KeyB' || e.code === 'KeyX') ctx.player.bomb()
  syncKeys()
}

function onKeyUp(e: KeyboardEvent) {
  keys.delete(e.code)
  syncKeys()
}

// Touch: the first finger steers (auto-fire); a second finger held charges,
// lifting it fires; a double tap rolls; the BOMB button throws a bomb.
/** The finger's id, or null. Never read its sign: Safari on iOS hands out negative identifiers. */
const steer = { id: null as number | null, startX: 0, startY: 0, baseX: 0, baseY: 0, t: 0 }
let chargeId: number | null = null
let tapStart: { x: number; y: number; t: number } | null = null
let lastTapEnd = 0

function isUiTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el?.closest?.('a, button, input')
}

function onTouchStart(e: TouchEvent) {
  if (!ctx || isUiTarget(e.target)) return
  // A finger whose lift was never reported (a system gesture took it) must not hold the ship or the charge.
  const down = (id: number | null) => Array.from(e.touches).some(t => t.identifier === id)
  if (!down(steer.id)) steer.id = null
  if (chargeId !== null && !down(chargeId)) { chargeId = null; ctx.player.input.charging = false }
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i]!
    if (!live(ctx)) { tapStart = { x: t.clientX, y: t.clientY, t: performance.now() }; continue }
    e.preventDefault()
    const inp = ctx.player.input
    if (steer.id === null) {
      steer.id = t.identifier
      steer.startX = t.clientX
      steer.startY = t.clientY
      steer.baseX = ctx.player.x
      steer.baseY = ctx.player.y
      steer.t = performance.now()
      inp.touch = true
      inp.fire = true
      inp.tx = ctx.player.x
      inp.ty = ctx.player.y
    } else if (chargeId === null) {
      chargeId = t.identifier
      inp.charging = true
    }
  }
}

function onTouchMove(e: TouchEvent) {
  if (!ctx || steer.id === null) return
  for (let i = 0; i < e.touches.length; i++) {
    const t = e.touches[i]!
    if (t.identifier !== steer.id) continue
    e.preventDefault()
    const W = window.innerWidth
    const H = window.innerHeight
    const sx = (ctx.laneX * 3) / Math.max(1, W)
    const sy = 20 / Math.max(1, H)
    const tx = steer.baseX + (t.clientX - steer.startX) * sx
    const ty = steer.baseY - (t.clientY - steer.startY) * sy
    const cx = Math.max(-ctx.laneX, Math.min(ctx.laneX, tx))
    const cy = Math.max(LANE_Y_LO, Math.min(LANE_Y_HI, ty))
    // Past the lane's edge, drag the anchor along, so the ship answers the
    // moment the finger turns back instead of after a dead stretch.
    if (cx !== tx) steer.startX += (tx - cx) / sx
    if (cy !== ty) steer.startY -= (ty - cy) / sy
    ctx.player.input.tx = cx
    ctx.player.input.ty = cy
  }
}

function onTouchEnd(e: TouchEvent) {
  if (!ctx) return
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i]!
    if (t.identifier === chargeId) {
      chargeId = null
      ctx.player.input.charging = false
      continue
    }
    if (t.identifier === steer.id) {
      steer.id = null
      ctx.player.input.fire = false
      const moved = Math.hypot(t.clientX - steer.startX, t.clientY - steer.startY)
      if (moved < 14 && performance.now() - steer.t < 400) {
        const now = performance.now()
        if (now - lastTapEnd < 350) ctx.player.roll(1)
        lastTapEnd = now
      }
      continue
    }
    if (!live(ctx) && tapStart && !isUiTarget(e.target)) {
      const moved = Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y)
      if (moved < 14 && performance.now() - tapStart.t < 400 && (!ctx.started || ctx.run.deathEmitted)) {
        if (ctx.over && ctx.mode === 'scoreAttack') startScoreAttack(ctx.scoreAttackSector)
        else startCampaign()
      }
      tapStart = null
    }
  }
}

function onBombButton() {
  if (paused.value) return
  ctx?.player.bomb()
}

function setThrustTouch(kind: 'boost' | 'brake', on: boolean) {
  const inp = ctx?.player.input
  if (!inp || !ctx) return
  if (on && (!live(ctx) || paused.value)) return
  if (kind === 'boost') inp.boost = on
  else inp.brake = on
}

function onBlur() {
  clearInput()
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden' && ctx && live(ctx) && !paused.value) {
    togglePause()
  }
}

// ---- lifecycle ---------------------------------------------------------------------
onMounted(() => {
  try {
    glCanvas = document.createElement('canvas')
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, powerPreference: 'low-power' })
  } catch { return }
  renderer.info.autoReset = false
  stage = createPixelStage(canvas.value!)
  pipeline = createPixelPipeline(renderer)
  glowTex = makeGlowTexture()
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200)
  camera.position.set(0, 3.6, 10.5)
  camera.lookAt(0, 1.2, -40)
  const c = {
    scene, camera, glowTex, rng: Math.random,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    touch: isTouch.value, laneX: 11, portrait: false, now: 0,
    started: false, over: false, god: false, holdWings: false, runs: 0, score: 0, mult: 1, killCount: 0, streakT: 0,
    hp: HP_MAX, invulnUntil: 0, sector: 1, phase: 'travel' as SectorPhase, phaseT: 0, worldSpeed: 26, elapsed: 0, distance: 0,
    arsenal: createArsenal(), shake: 0, flash: 0, flashColor: P.hot as string,
    hitStop: 0, thrustMode: 'cruise', thrustSpeedMul: 1, thrustFov: 0,
    squadIds: squadFor(callsignFrom(readStoredPlayer()?.name)), bestBefore: 0, rivalGone: false,
    mode: 'campaign' as RunMode, scoreAttackSector: 1,
    sectorStartScore: 0, sectorKills: 0, sectorParries: 0, sectorPhantomCleared: false, runMedals: [],
    out, sfx: createSfx(sound, () => !!ctx && live(ctx)),
  } as unknown as Ctx
  ctx = c
  c.env = createEnv(c)
  c.fx = createFx(c)
  c.obstacles = createObstacles(c)
  c.shots = createShots(c)
  c.story = createStoryGlue(c)
  c.boss = createBoss(c)
  c.phantom = createPhantom(c)
  c.enemies = createEnemies(c)
  c.player = createPlayer(c)
  c.squad = createSquad(c)
  c.pickups = createPickups(c)
  c.sets = createSetPieces(c)
  c.enc = createEncounters(c)
  c.run = createRun(c, sound)
  c.squad.setup(c.squadIds)
  overlay = createOverlay(c, stage)
  resize()
  if (new URLSearchParams(window.location.search).get('debug') === 'starfox') undebug = installDebug(c, stats)
  // Claude says hello once per page load while the title screen waits.
  idleTimer = setTimeout(() => { if (ctx && !ctx.started) { ctx.touch = isTouch.value; ctx.story.idle() } }, 1400)
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('touchstart', onTouchStart, { passive: false })
  window.addEventListener('touchmove', onTouchMove, { passive: false })
  window.addEventListener('touchend', onTouchEnd)
  window.addEventListener('touchcancel', onTouchEnd)
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVisibilityChange)
  last = performance.now()
  raf = requestAnimationFrame(frame)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  if (idleTimer) clearTimeout(idleTimer)
  undebug?.()
  sound.music.stop()
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchmove', onTouchMove)
  window.removeEventListener('touchend', onTouchEnd)
  window.removeEventListener('touchcancel', onTouchEnd)
  window.removeEventListener('blur', onBlur)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  ctx?.scene.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose?.()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(mat)) mat.forEach(x => x.dispose())
    else mat?.dispose?.()
  })
  disposeModelCaches()
  glowTex?.dispose()
  pipeline?.dispose()
  pipeline = null
  stage = null
  ctx = null
  renderer?.dispose()
  renderer?.forceContextLoss()
  renderer = null
})
</script>

<style>
.sfx-wrap {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.sfx-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  z-index: 1;
}
/* The Escape hold-to-quit pill sits in open sky under the intercom. */
.sfx-wrap .esc-hold-layer.esc-hold-layer {
  top: 24vh;
}
/* Tactile pause chip: top-right under RadioWidget on desktop (>640px),
   top-left clear of RadioWidget & Intercom on phones (<=640px). */
.sfx-pause.px-btn {
  position: fixed;
  top: calc(max(12px, var(--app-safe-top, 0px)) + 48px);
  right: 14px;
  z-index: 45;
  --px-u: 2px;
  --px-edge: #2ff3ff;
  min-width: 38px;
  min-height: 34px;
  padding: 0 8px;
  font-size: 16px;
  line-height: 1;
  color: #2ff3ff;
  background: rgba(11, 6, 22, 0.86);
  touch-action: manipulation;
  -webkit-user-select: none;
  user-select: none;
}
@media (max-width: 640px) {
  .sfx-pause.px-btn {
    top: max(12px, var(--app-safe-top, 0px));
    left: max(12px, var(--app-safe-left, 0px));
    right: auto;
    min-width: 36px;
    min-height: 32px;
    font-size: 14px;
  }
}
/* Interactive paused card: works cleanly with mouse, touch, P, and Esc. */
.sfx-paused-layer {
  position: fixed;
  top: 38vh;
  left: 50%;
  transform: translateX(-50%);
  z-index: 55;
  pointer-events: auto;
}
@media (max-height: 520px) {
  .sfx-wrap .esc-hold-layer.esc-hold-layer { top: 14vh; }
  .sfx-paused-layer { top: 32vh; }
}
.sfx-paused-card {
  --px-edge: #2ff3ff;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  min-width: 240px;
  max-width: calc(100vw - 32px);
  box-sizing: border-box;
  background: rgba(11, 6, 22, 0.94);
  text-align: center;
}
.sfx-paused-title {
  margin: 0;
  --px-hud: #ffd23f;
}
.sfx-paused-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: center;
}
.sfx-paused-btn.px-btn {
  --px-u: 2px;
  min-height: 36px;
  padding: 0 12px;
  font-size: 16px;
  background: #140b26;
}
.sfx-paused-btn--resume.px-btn {
  --px-edge: #3fd8b0;
  color: #3fd8b0;
}
.sfx-paused-btn--quit.px-btn {
  --px-edge: #ff2fa0;
  color: #ff8ae0;
}
.landing p.px-hint.sfx-paused-hint {
  margin: 0;
  font-size: 8px;
  line-height: 12px;
}
/* Touch only, during a run: bottom-right, above the bottom band (the home
   chip is hidden while a run holds the navigation lock). */
.sfx-thrust-btns {
  position: fixed;
  right: 14px;
  bottom: calc(74px + var(--app-safe-bottom, 0px));
  z-index: 6;
  display: flex;
  gap: 4px;
}
.sfx-thrust-btn.px-btn {
  --px-u: 2px;
  min-width: 36px;
  min-height: 34px;
  padding: 0 5px;
  font-size: 8px;
  background: #140b26;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.sfx-thrust-btn--boost.px-btn {
  --px-edge: #2ff3ff;
  color: #2ff3ff;
}
.sfx-thrust-btn--brake.px-btn {
  --px-edge: #ffd23f;
  color: #ffd23f;
}
.sfx-bomb.px-btn {
  position: fixed;
  right: 14px;
  bottom: calc(16px + var(--app-safe-bottom, 0px));
  z-index: 6;
  --px-u: 3px;
  --px-edge: #ff2fa0;
  min-width: 76px;
  min-height: 50px;
  padding: 0 12px;
  font-size: 16px;
  color: #ff8ae0;
  background: #140b26;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
</style>
