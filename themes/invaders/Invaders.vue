<template>
  <canvas ref="canvas" class="invaders-canvas"></canvas>
  <EscHold :is-active="escActive" :paused="paused" :show-paused="false" @tap="togglePause" @hold="quitToGameOver" />
</template>

<script setup lang="ts">
/**
 * SPACE INVADERS (Legend Edition): canvas stage, FX, audio & input glue.
 *
 * Pure rules live in `./engine.ts`, procedural Neon Coast audio in `./audio.ts`,
 * and Neon Shrine pixel sprites/bunkers/scenery in `./pixel.ts`.
 *
 * Shell contract: full-viewport canvas locked to `var(--app-height, 100dvh)`,
 * respects `--app-safe-bottom`, silent animated attract-mode skirmish until
 * Enter/tap, Esc tap pauses / 3 s hold quits, P pauses, Hangar ship colours
 * re-read on every start, global radio parked during live runs (kept parked
 * while paused) and unparked on game over / demo / unmount.
 */
import EscHold from '../base/EscHold.vue'
import { createPixelStage, type PixelStage } from '../base/pixel/stage'
import { drawText, mix, silhouette, sprite, textWidth } from '../base/pixel/sprites'
import { safeBottom } from '../base/safeBottom'
import { readShipDef } from '~/composables/useShip'
import { parkRadio, unparkRadio, useSound } from '~/composables/useSound'
import {
  ABDUCTOR_SPRITE,
  BUNKER_REVEAL_DUR,
  CANNON,
  COMMAND_SPRITE,
  FEVER_DURATION,
  FEVER_THRESHOLD,
  FORM_REVEAL_DUR,
  MEDALS,
  MITE_A,
  MITE_B,
  PICKUP_LABELS,
  ROWS,
  UFO_SPRITE,
  WINGMAN_SPRITE,
  bossVariantName,
  clamp,
  clampCannon,
  createGame,
  dailyDateKey,
  fire,
  groundLine,
  invaderRect,
  isBossWave,
  mulberry32,
  quitRun,
  resizeGame,
  spriteRowsForRole,
  stageMinW,
  startDemo,
  startRun,
  stepGame,
  type Game,
  type GameEvent,
  type GameMode,
  type InputState,
  type RunStats,
} from './engine'
import {
  COMMAND_LOOK,
  MITE_LOOK,
  ROLE_LOOK,
  UFO_LOOK,
  cannonRows,
  createInvadersScene,
  drawAbductorGlow,
  drawAbductorSprite,
  drawBossGlow,
  drawBossSprite,
  drawBunkerEmbers,
  drawWingmanSprite,
  paintBunker,
  pickupRowsFor,
  ring,
  shaded,
  type Look,
} from './pixel'
import { invadersAudio } from './audio'

const props = withDefaults(defineProps<{
  mode?: GameMode
  dailyKey?: string
}>(), {
  mode: 'arcade',
  dailyKey: '',
})

const emit = defineEmits<{
  score: [n: number]
  wave: [n: number]
  lives: [n: number]
  paused: [v: boolean]
  stats: [s: RunStats]
  selectMode: [m: GameMode]
  title: []
  death: []
  restart: []
  started: []
  over: []
}>()

const MODE_ORDER: readonly GameMode[] = ['arcade', 'daily', 'bossRush']

const sound = useSound()
const canvas = ref<HTMLCanvasElement | null>(null)
const paused = ref(false)

let stage: PixelStage | null = null
const scene = createInvadersScene()
let game: Game | null = null
let animationFrameId: number | null = null
let gameRunning = false
let lastFrameT = 0
let dpr = 1
let mobileFx = false
let sceneVariant = -1

const PINK = '#ff2fa0'
const CYAN = '#2ff3ff'
const GOLD = '#ffd23f'
const ORANGE = '#ff8a3d'
const LIME = '#b6ff4a'
const MAX_PARTICLES = 320

let shipDef = readShipDef()

// Reported HUD values (avoid spamming emits).
let reportedScore = -1
let reportedWave = -1
let reportedLives = -1

// Visual FX state (purely cosmetic, frame-rate independent).
interface Particle { x: number; y: number; vx: number; vy: number; life: number; decay: number; size: number; color: string }
interface Shockwave { x: number; y: number; radius: number; life: number; color: string }
interface Flash { rows: readonly string[]; look: Look; x: number; y: number; t: number }
interface Popup { x: number; y: number; text: string; t: number; color: string }
interface BunkerJolt { bi: number; t: number }
interface TrailPt { x: number; y: number; t: number }

let particles: Particle[] = []
let shockwaves: Shockwave[] = []
let flashes: Flash[] = []
let popups: Popup[] = []
let cannonTrail: { x: number; t: number }[] = []
let ufoTrail: TrailPt[] = []
let bunkerJolts: BunkerJolt[] = []
let shootStar: { x: number; y: number; vx: number; vy: number; life: number } | null = null
let shootTimer = 18

let pulse = 0
let sunFlare = 0
let shake = 0
let whiteFlash = 0
let redPulse = 0
let bassJolt = 0
let bassDir = 1
let muzzleFlash = 0
let frozenNow = 0

// Input state
let keys: Record<string, boolean> = {}
let touchActive = false
let touchX = 0
let activeTouchId: number | null = null
let tapStartX = 0
let tapStartY = 0
let tapStartTime = 0

function rand(lo: number, hi: number): number {
  return lo + Math.random() * (hi - lo)
}

// ---------------------------------------------------------------- scene & FX helpers

function skyVariantForWave(g: Game): number {
  if (!g.started) return 0
  if (g.boss) {
    if (g.boss.variant === 'twinBeam') return 1
    if (g.boss.variant === 'swarmMother') return 2
    return 3
  }
  if (isBossWave(g.wave, g.mode)) return 3
  return (g.wave - 1) % 3
}

function refreshScene(force = false): void {
  if (!stage || !game) return
  const v = skyVariantForWave(game)
  if (!force && v === sceneVariant) return
  sceneVariant = v
  scene.layout(stage.vw, stage.vh, stage.px(groundLine(game)), v)
}

function resetFx(): void {
  particles = []
  shockwaves = []
  flashes = []
  popups = []
  cannonTrail = []
  ufoTrail = []
  bunkerJolts = []
  shootStar = null
  shootTimer = rand(14, 24)
  pulse = 0
  sunFlare = 0
  shake = 0
  whiteFlash = 0
  redPulse = 0
  bassJolt = 0
  muzzleFlash = 0
}

function spawnParticles(x: number, y: number, color: string, count: number, spread = 220): void {
  if (mobileFx) count = Math.max(2, Math.round(count * 0.6))
  for (let i = 0; i < count; i++) {
    let p: Particle | undefined
    if (particles.length >= MAX_PARTICLES) p = particles.shift()
    const a = Math.random() * Math.PI * 2
    const s = 40 + Math.random() * spread
    if (!p) p = { x: 0, y: 0, vx: 0, vy: 0, life: 0, decay: 1, size: 2, color }
    p.x = x
    p.y = y
    p.vx = Math.cos(a) * s
    p.vy = Math.sin(a) * s
    p.life = 1
    p.decay = 1.4 + Math.random() * 1.6
    p.size = 2 + Math.random() * 3
    p.color = color
    particles.push(p)
  }
}

function shatterSprite(rows: readonly string[], ox: number, oy: number, s: number, color: string): void {
  const colsN = rows[0]!.length
  const w = colsN * s
  const h = rows.length * s
  const cx = ox + w / 2
  const cy = oy + h / 2
  const stride = mobileFx ? 2 : 1
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r]!
    for (let c = 0; c < line.length; c += stride) {
      if (line[c] !== 'X') continue
      let q: Particle | undefined
      if (particles.length >= MAX_PARTICLES) q = particles.shift()
      const px0 = ox + c * s + s / 2
      const py0 = oy + r * s + s / 2
      let dx = px0 - cx
      let dy = py0 - cy
      const d = Math.hypot(dx, dy) || 1
      dx /= d
      dy /= d
      const sp = 60 + Math.random() * 230
      if (!q) q = { x: 0, y: 0, vx: 0, vy: 0, life: 0, decay: 2, size: s, color }
      q.x = px0
      q.y = py0
      q.vx = dx * sp + rand(-40, 40)
      q.vy = dy * sp + rand(-40, 40)
      q.life = 1
      q.decay = 1.85 + Math.random() * 0.55
      q.size = s
      q.color = color
      particles.push(q)
    }
  }
}

function explode(x: number, y: number, big: boolean, color = PINK): void {
  spawnParticles(x, y, '#ffffff', big ? 10 : 5, 170)
  spawnParticles(x, y, color, big ? 24 : 12, 300)
  spawnParticles(x, y, CYAN, big ? 12 : 6, 220)
  shockwaves.push({ x, y, radius: 6, life: 1, color })
  shake = Math.min(1, shake + (big ? 0.65 : 0.28))
}

function reportHud(g: Game): void {
  if (!g.started) return
  if (g.score !== reportedScore) {
    reportedScore = g.score
    emit('score', g.score)
  }
  if (g.wave !== reportedWave) {
    reportedWave = g.wave
    emit('wave', g.wave)
  }
  if (g.lives !== reportedLives) {
    reportedLives = g.lives
    emit('lives', g.lives)
  }
}

function handleEvents(g: Game): void {
  const audible = g.started
  for (const ev of g.events) {
    processEvent(g, ev, audible)
  }
  g.events.length = 0
}

function processEvent(g: Game, ev: GameEvent, audible: boolean): void {
  switch (ev.type) {
    case 'step':
      pulse = 1
      bassJolt = 1
      bassDir = g.marchDir
      if (audible) invadersAudio.marchStep(ev.stepCount, ev.wave, ev.aliveFrac, ev.fever)
      break
    case 'bossBeat':
      pulse = Math.max(pulse, ev.charge ? 0.9 : 0.65)
      if (audible) invadersAudio.bossBeat(ev.phase, ev.charge)
      break
    case 'shoot':
      muzzleFlash = 1
      if (audible) invadersAudio.shoot(ev.weapon, ev.fever)
      break
    case 'kill': {
      const look = ROLE_LOOK[ev.role]
      flashes.push({ rows: ev.rows, look, x: ev.rx, y: ev.ry, t: 0.12 })
      shatterSprite(ev.rows, ev.rx, ev.ry, g.px, look.glow)
      shockwaves.push({ x: ev.x, y: ev.y, radius: 6, life: 1, color: ev.diveBonus ? GOLD : look.glow })
      if (ev.diveBonus || ev.sniped) shake = Math.min(1, shake + 0.35)
      if (audible) invadersAudio.kill(ev.role, ev.streak, ev.fever, !!ev.diveBonus)
      break
    }
    case 'shieldHit':
      spawnParticles(ev.x, ev.y, CYAN, ev.broken ? 18 : 8, 220)
      spawnParticles(ev.x, ev.y, '#ffffff', 6, 150)
      shockwaves.push({ x: ev.x, y: ev.y, radius: 8, life: 1, color: CYAN })
      shake = Math.min(1, shake + 0.25)
      if (audible) invadersAudio.shieldHit(ev.broken)
      break
    case 'diverWarn':
      shockwaves.push({ x: ev.x, y: ev.y, radius: 4, life: 0.9, color: GOLD })
      if (audible) invadersAudio.diverWarn()
      break
    case 'splitterPop':
      spawnParticles(ev.x, ev.y, ev.vaporized ? CYAN : LIME, 14, 220)
      shockwaves.push({ x: ev.x, y: ev.y, radius: 6, life: 1, color: ev.vaporized ? CYAN : LIME })
      if (audible) invadersAudio.splitterPop(ev.vaporized)
      break
    case 'miteKill':
      shatterSprite(MITE_A, ev.x - 3.5 * g.px, ev.y - 3 * g.px, g.px, LIME)
      shockwaves.push({ x: ev.x, y: ev.y, radius: 4, life: 0.85, color: LIME })
      if (audible) invadersAudio.miteKill(ev.streak)
      break
    case 'blast':
      explode(ev.x, ev.y, true, ORANGE)
      shockwaves.push({ x: ev.x, y: ev.y, radius: ev.radius * 0.65, life: 1, color: CYAN })
      pulse = 1
      if (audible) invadersAudio.blast()
      break
    case 'bunkerHit':
      if (bunkerJolts.length < 14) bunkerJolts.push({ bi: ev.bi, t: 0.2 })
      spawnParticles(ev.x, ev.y, ev.fromPlayer ? CYAN : ORANGE, 6, 150)
      spawnParticles(ev.x, ev.y, GOLD, 3, 120)
      if (audible) invadersAudio.bunkerHit()
      break
    case 'bunkerRepair':
      for (const b of g.bunkers) {
        spawnParticles(b.x + b.w / 2, b.y + b.h / 2, '#3fd8b0', 10, 160)
      }
      if (audible) invadersAudio.bunkerRepair()
      break
    case 'bomb':
      if (audible) invadersAudio.bomb()
      break
    case 'bombShot':
      spawnParticles(ev.x, ev.y, '#ffffff', 7, 160)
      if (audible) invadersAudio.bombShot()
      break
    case 'pickup': {
      const col = PICKUP_LABELS[ev.kind].color
      spawnParticles(ev.x, ev.y, col, 18, 190)
      shockwaves.push({ x: ev.x, y: ev.y, radius: 6, life: 1, color: col })
      if (audible) invadersAudio.pickup(ev.kind)
      break
    }
    case 'saucerSpawn':
      if (audible) invadersAudio.saucerSpawn(ev.kind === 'command')
      break
    case 'saucerHit':
      if (ev.killed) {
        const spr = ev.kind === 'command' ? COMMAND_SPRITE : UFO_SPRITE
        shatterSprite(spr, ev.x - (spr[0]!.length * g.px) / 2, ev.y - (spr.length * g.px) / 2, g.px, GOLD)
        explode(ev.x, ev.y, ev.kind === 'command', GOLD)
        shockwaves.push({ x: ev.x, y: ev.y, radius: 8, life: 1, color: GOLD })
      } else {
        spawnParticles(ev.x, ev.y, CYAN, 10, 190)
        shake = Math.min(1, shake + 0.18)
      }
      if (audible) invadersAudio.saucerHit(ev.killed, ev.kind === 'command')
      break
    case 'abductorSpawn':
      if (audible) invadersAudio.abductorSpawn()
      break
    case 'abductorBeam':
      if (audible) invadersAudio.abductorBeam()
      break
    case 'abductorHit':
      if (ev.killed) {
        shatterSprite(
          ABDUCTOR_SPRITE,
          ev.x - (ABDUCTOR_SPRITE[0]!.length * g.px) / 2,
          ev.y - (ABDUCTOR_SPRITE.length * g.px) / 2,
          g.px,
          PINK,
        )
        explode(ev.x, ev.y, true, PINK)
      } else {
        spawnParticles(ev.x, ev.y, GOLD, 10, 180)
        shake = Math.min(1, shake + 0.16)
      }
      break
    case 'wingmanRescue':
      spawnParticles(ev.podX, ev.podY, CYAN, 22, 220)
      spawnParticles(ev.podX, ev.podY, GOLD, 12, 180)
      shockwaves.push({ x: ev.podX, y: ev.podY, radius: 6, life: 1, color: CYAN })
      shockwaves.push({ x: ev.podX, y: ev.podY, radius: 12, life: 1, color: GOLD })
      sunFlare = Math.max(sunFlare, 0.7)
      if (audible) invadersAudio.wingmanRescue()
      break
    case 'wingmanLost':
      shatterSprite(
        WINGMAN_SPRITE,
        ev.x - (WINGMAN_SPRITE[0]!.length * g.px) / 2,
        ev.y - (WINGMAN_SPRITE.length * g.px) / 2,
        g.px,
        CYAN,
      )
      spawnParticles(ev.x, ev.y, '#ffffff', 12, 200)
      shockwaves.push({ x: ev.x, y: ev.y, radius: 10, life: 1, color: CYAN })
      whiteFlash = Math.max(whiteFlash, 0.35)
      shake = Math.min(1, shake + 0.45)
      if (audible) invadersAudio.wingmanLost(ev.intercepted)
      break
    case 'feverStart':
      sunFlare = 1
      whiteFlash = 0.65
      shake = Math.min(1, shake + 0.5)
      shockwaves.push({ x: g.cannonX, y: g.cannonY, radius: 8, life: 1, color: GOLD })
      shockwaves.push({ x: g.cannonX, y: g.cannonY, radius: 14, life: 1, color: PINK })
      if (audible) invadersAudio.feverStart()
      break
    case 'extraLife':
      spawnParticles(ev.x, ev.y, GOLD, 20, 220)
      if (audible) invadersAudio.extraLife()
      break
    case 'cannonHit': {
      explode(ev.x, ev.y, true, PINK)
      const cw = CANNON[0]!.length * g.px
      const ch = CANNON.length * g.px
      shatterSprite(CANNON, ev.x - cw / 2, ev.y - ch / 2, g.px, shipDef.colors.hull)
      whiteFlash = 1
      redPulse = 1
      shake = 1
      if (audible) invadersAudio.cannonHit(ev.fatal)
      break
    }
    case 'waveClear':
      sunFlare = 1
      if (audible) invadersAudio.waveClear()
      break
    case 'medal':
      sunFlare = Math.max(sunFlare, 0.85)
      if (audible) invadersAudio.medal(ev.medals.length)
      break
    case 'victory':
      whiteFlash = 0.55
      sunFlare = 1
      explode(g.SW * 0.3, g.SH * 0.35, true, GOLD)
      explode(g.SW * 0.7, g.SH * 0.35, true, CYAN)
      if (audible) invadersAudio.victory()
      break
    case 'waveStart':
      refreshScene()
      break
    case 'bossWarn':
      redPulse = 0.7
      sunFlare = 0.9
      refreshScene()
      if (audible) invadersAudio.bossWarn()
      break
    case 'bossCharge':
      if (audible) invadersAudio.bossCharge()
      break
    case 'bossBeam':
      shake = Math.min(1, shake + 0.6)
      whiteFlash = Math.max(whiteFlash, 0.35)
      if (audible) invadersAudio.bossBeam()
      break
    case 'bossHit':
      spawnParticles(ev.x, ev.y, ev.crit ? GOLD : ev.destroyed ? ORANGE : CYAN, ev.destroyed ? 24 : ev.crit ? 12 : 7, 240)
      if (ev.destroyed || ev.crit) {
        shockwaves.push({ x: ev.x, y: ev.y, radius: 8, life: 1, color: ev.destroyed ? GOLD : PINK })
        shake = Math.min(1, shake + (ev.destroyed ? 0.55 : 0.22))
      }
      if (audible) invadersAudio.bossHit(ev.crit, ev.destroyed)
      break
    case 'bossExplosion':
      explode(ev.x, ev.y, ev.final, ev.final ? GOLD : PINK)
      if (ev.final) {
        whiteFlash = 1
        sunFlare = 1
        shockwaves.push({ x: ev.x, y: ev.y, radius: 12, life: 1, color: CYAN })
      }
      if (audible) invadersAudio.bossExplosion(ev.final)
      break
    case 'popup':
      popups.push({ x: ev.x, y: ev.y, text: ev.text, t: 0, color: ev.color })
      break
    case 'over': {
      unparkRadio()
      const acc = g.totalVolleysFired > 0 ? clamp(g.totalVolleysHit / g.totalVolleysFired, 0, 1) : 0
      emit('stats', {
        maxStreak: g.maxStreak,
        bossesDefeated: g.bossesDefeated,
        accuracy: acc,
        medals: { ...g.medalsEarned },
        wingmenRescued: g.wingmenRescued,
        victory: g.victory,
        mode: g.mode,
        dailyKey: g.dailyKey,
      })
      emit('over')
      break
    }
    case 'death':
      emit('death')
      break
  }
}

// ---------------------------------------------------------------- setup & run lifecycle

function setupCanvas(): void {
  const c = canvas.value
  if (!c) return
  dpr = window.devicePixelRatio || 1
  const sw = c.offsetWidth
  const sh = c.offsetHeight
  const band = safeBottom()
  if (!stage) stage = createPixelStage(c)
  stage.resize(sw, sh, dpr, stageMinW(sw), 180)
  mobileFx = sw < 600 || sh < 500
  if (!game) {
    game = createGame({
      SW: sw,
      SH: sh,
      stageK: stage.k,
      band,
      rng: mulberry32((Math.random() * 2 ** 32) >>> 0),
    })
  } else {
    resizeGame(game, sw, sh, stage.k, band)
  }
  refreshScene(true)
}

function beginDemo(): void {
  if (!game) return
  unparkRadio()
  paused.value = false
  emit('paused', false)
  clearInput()
  startDemo(game)
  game.events.length = 0
  resetFx()
  refreshScene(true)
}

function returnToTitle(): void {
  beginDemo()
  emit('title')
}

function startGame(overrideMode?: GameMode, overrideDailyKey?: string): void {
  if (!game) return
  shipDef = readShipDef()
  paused.value = false
  emit('paused', false)
  clearInput()
  const mode = overrideMode ?? props.mode ?? 'arcade'
  const dk = overrideDailyKey ?? (props.dailyKey || dailyDateKey())
  startRun(game, { mode, dailyKey: dk })
  resetFx()
  reportedScore = -1
  reportedWave = -1
  reportedLives = -1
  sound.unlock()
  parkRadio()
  invadersAudio.uiStart()
  refreshScene(true)
  emit('restart')
  emit('started')
  reportHud(game)
  handleEvents(game)
}

function escActive(): boolean {
  return !!game && game.started && !game.over
}

function togglePause(): void {
  if (!game || !game.started || game.over) return
  paused.value = !paused.value
  game.paused = paused.value
  clearInput()
  emit('paused', paused.value)
}

function quitToGameOver(): void {
  if (!game || !game.started || game.over) return
  paused.value = false
  emit('paused', false)
  clearInput()
  quitRun(game)
  reportHud(game)
  handleEvents(game)
}

defineExpose({ togglePause, quitToGameOver, startGame, returnToTitle })

// ---------------------------------------------------------------- update FX

function horizonY(): number {
  if (!game) return 200
  return stage && scene.horizon ? scene.horizon * stage.k : game.SH * 0.7
}

function updateFx(g: Game, dt: number): void {
  pulse = Math.max(0, pulse - dt * 2.2)
  sunFlare = Math.max(0, sunFlare - dt * 0.8)
  bassJolt = Math.max(0, bassJolt - dt * 8.3)
  whiteFlash = Math.max(0, whiteFlash - dt * 6)
  redPulse = Math.max(0, redPulse - dt * 2.1)
  shake = Math.max(0, shake - 2.6 * dt)
  muzzleFlash = Math.max(0, muzzleFlash - dt * 14)

  if ((Math.abs(g.cannonVX) > 250 || g.feverTime > 0) && g.dying <= 0 && !g.over) {
    cannonTrail.push({ x: g.cannonX, t: 0.24 })
    if (cannonTrail.length > (g.feverTime > 0 ? 7 : 5)) cannonTrail.shift()
  }
  for (let i = cannonTrail.length - 1; i >= 0; i--) {
    cannonTrail[i]!.t -= dt
    if (cannonTrail[i]!.t <= 0) cannonTrail.splice(i, 1)
  }

  if (g.saucer) {
    if (ufoTrail.length < 22) ufoTrail.push({ x: g.saucer.x, y: g.saucer.y, t: 0.4 })
    else {
      const o = ufoTrail.shift()!
      o.x = g.saucer.x; o.y = g.saucer.y; o.t = 0.4
      ufoTrail.push(o)
    }
  }
  for (let i = ufoTrail.length - 1; i >= 0; i--) {
    ufoTrail[i]!.t -= dt
    if (ufoTrail[i]!.t <= 0) ufoTrail.splice(i, 1)
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= 0.985
    p.vy *= 0.985
    p.life -= p.decay * dt
    if (p.life <= 0) particles.splice(i, 1)
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i]!
    sw.radius += 420 * dt
    sw.life -= 1.75 * dt
    if (sw.life <= 0) shockwaves.splice(i, 1)
  }
  for (let i = flashes.length - 1; i >= 0; i--) {
    flashes[i]!.t -= dt
    if (flashes[i]!.t <= 0) flashes.splice(i, 1)
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i]!.t += dt
    if (popups[i]!.t > 1.35) popups.splice(i, 1)
  }
  for (let i = bunkerJolts.length - 1; i >= 0; i--) {
    bunkerJolts[i]!.t -= dt
    if (bunkerJolts[i]!.t <= 0) bunkerJolts.splice(i, 1)
  }

  shootTimer -= dt
  if (shootTimer <= 0 && !shootStar) {
    const hy = horizonY()
    const y0 = rand(g.SH * 0.04, Math.max(g.SH * 0.06, hy * 0.45))
    const fromLeft = Math.random() < 0.5
    const speed = rand(g.SW * 0.5, g.SW * 0.8)
    shootStar = { x: fromLeft ? -20 : g.SW + 20, y: y0, vx: (fromLeft ? 1 : -1) * speed, vy: speed * 0.28, life: 1.1 }
    shootTimer = rand(14, 24)
  }
  if (shootStar) {
    shootStar.x += shootStar.vx * dt
    shootStar.y += shootStar.vy * dt
    shootStar.life -= dt
    if (shootStar.life <= 0 || shootStar.y > horizonY()) shootStar = null
  }
}

// ---------------------------------------------------------------- draw

function L(v: number): number {
  return Math.round(v / stage!.k)
}

let cannonSpr: HTMLCanvasElement | null = null
let cannonKey = ''
function cannonSprite(): HTMLCanvasElement {
  const hull = shipDef.colors.hull
  const trim = shipDef.colors.trim
  const key = hull + trim
  if (!cannonSpr || key !== cannonKey) {
    cannonKey = key
    cannonSpr = sprite(cannonRows(CANNON), {
      c: hull,
      C: mix(hull, '#0b0616', 0.45),
      w: mix(hull, '#ffffff', 0.55),
      T: trim,
    })
  }
  return cannonSpr
}

const eyes: { ox: number; oy: number; map: string[]; color?: string }[] = []

function drawSpriteAt(g: CanvasRenderingContext2D, rows: readonly string[], x: number, y: number, look: Look, eyeColor?: string): HTMLCanvasElement {
  const map = shaded(rows, look)
  const spr = sprite(map)
  const ox = L(x) - 1
  const oy = L(y) - 1
  g.drawImage(spr, ox, oy)
  eyes.push({ ox, oy, map, color: eyeColor })
  return spr
}

function drawEyes(g: CanvasRenderingContext2D): void {
  const hot = pulse > 0.5
  for (const e of eyes) {
    g.fillStyle = e.color ?? (hot ? '#ffffff' : '#fff1b0')
    for (let y = 0; y < e.map.length; y++) {
      const line = e.map[y]!
      for (let x = 0; x < line.length; x++) {
        if (line[x] === 'e') g.fillRect(e.ox + x, e.oy + y, 1, 1)
      }
    }
  }
}

function drawBunkers(g: CanvasRenderingContext2D, gm: Game): void {
  const revealP = gm.bunkerRevealT > 0 ? 1 - gm.bunkerRevealT / BUNKER_REVEAL_DUR : 1
  for (let i = 0; i < gm.bunkers.length; i++) {
    const b = gm.bunkers[i]!
    let jx = 0
    let jy = 0
    if (!paused.value) {
      for (const j of bunkerJolts) {
        if (j.bi !== i) continue
        jx = Math.round(rand(-1, 1))
        jy = Math.round(rand(-1, 1))
      }
    }
    if (!b.pix || b.dirty) {
      paintBunker(b)
      b.dirty = false
    }
    const x = L(b.x) - 1 + jx
    const y = L(b.y) - 1 + jy
    if (gm.bunkerRevealT > 0 && b.pix) {
      const from = Math.min(b.pix.height - 1, Math.floor((b.gh + 2) * (1 - revealP)))
      g.drawImage(b.pix, 0, from, b.pix.width, b.pix.height - from, x, y + from, b.pix.width, b.pix.height - from)
      stage!.emit(x, y + from, b.pix.width, 1)
      g.fillStyle = '#7ce4ff'
      g.fillRect(x, y + from, b.pix.width, 1)
    } else if (b.pix) {
      g.drawImage(b.pix, x, y)
    }
    if (b.pix) {
      stage!.light(x + b.pix.width / 2, y + 2, b.pix.width * 0.7, b.repairWave > 0 ? '#3fd8b0' : '#3ff0ff', b.repairWave > 0 ? 0.7 : 0.35)
      if (b.hasScorch) {
        stage!.light(x + b.pix.width / 2, y + b.pix.height / 2, b.pix.width * 0.65, ORANGE, 0.35)
      }
    }
  }
}

function drawFormation(g: CanvasRenderingContext2D, gm: Game, now: number): void {
  const revealP = gm.formRevealT > 0 ? 1 - gm.formRevealT / FORM_REVEAL_DUR : 1
  for (let r = 0; r < ROWS; r++) {
    let rowA = 1
    if (gm.formRevealT > 0) {
      rowA = clamp(revealP * ROWS - r, 0, 1)
      if (rowA <= 0) continue
    }
    for (let c = 0; c < gm.cols; c++) {
      const inv = gm.grid[r]?.[c]
      if (!inv || inv.diving) continue
      const rc = invaderRect(gm, r, c)
      const rows = spriteRowsForRole(inv.role, gm.marchFrame)
      const look = ROLE_LOOK[inv.role]
      const telegraph = gm.diverTelegraph && gm.diverTelegraph.row === r && gm.diverTelegraph.col === c
      const jx = telegraph ? Math.round(Math.sin(now * 55) * 2) * gm.px : 0
      g.globalAlpha = rowA
      const spr = drawSpriteAt(g, rows, rc.x + jx, rc.y, look, telegraph ? '#ffffff' : undefined)
      if (inv.hitFlash > 0.15) {
        g.drawImage(silhouette(shaded(rows, look), '#ffffff'), L(rc.x + jx) - 1, L(rc.y) - 1)
      }
      g.globalAlpha = 1
      stage!.light(
        L(rc.x + jx) + spr.width / 2,
        L(rc.y) + spr.height / 2,
        10 + pulse * 3 + (inv.shield > 0 ? 3 : 0),
        inv.shield > 0 ? CYAN : look.glow,
        (0.42 + pulse * 0.32) * rowA,
      )
    }
  }
}

function drawDiversAndMites(g: CanvasRenderingContext2D, gm: Game): void {
  for (const d of gm.divers) {
    const rows = spriteRowsForRole(d.role, gm.marchFrame)
    const look = ROLE_LOOK.diver
    const w = rows[0]!.length * gm.px
    const h = rows.length * gm.px
    drawSpriteAt(g, rows, d.x - w / 2, d.y - h / 2, look, GOLD)
    stage!.light(L(d.x), L(d.y), 14, GOLD, 0.85)
  }
  const miteRows = gm.marchFrame ? MITE_B : MITE_A
  for (const m of gm.mites) {
    const w = miteRows[0]!.length * gm.px
    const h = miteRows.length * gm.px
    drawSpriteAt(g, miteRows, m.x - w / 2, m.y - h / 2, MITE_LOOK, '#ffffff')
    stage!.light(L(m.x), L(m.y), 10, LIME, 0.7)
  }
}

function drawSaucer(g: CanvasRenderingContext2D, gm: Game): void {
  if (!gm.saucer) return
  const s = gm.saucer
  const rows = s.kind === 'command' ? COMMAND_SPRITE : UFO_SPRITE
  const look = s.kind === 'command' ? COMMAND_LOOK : UFO_LOOK
  const w = rows[0]!.length * gm.px
  const spr = drawSpriteAt(g, rows, s.x - w / 2, s.y, look, s.kind === 'command' ? CYAN : undefined)
  if (s.hitFlash > 0.2) {
    g.drawImage(silhouette(shaded(rows, look), '#ffffff'), L(s.x - w / 2) - 1, L(s.y) - 1)
  }
  stage!.light(L(s.x), L(s.y) + spr.height / 2, s.kind === 'command' ? 32 : 26, GOLD, 0.85)
}

function drawCannon(g: CanvasRenderingContext2D, gm: Game, now: number): void {
  const spr = cannonSprite()
  const hull = gm.feverTime > 0 ? GOLD : shipDef.colors.hull
  const cx = L(gm.cannonX)
  const recoilPy = Math.round(gm.recoil * 1.6)
  const cy = L(gm.cannonY) + recoilPy
  const x0 = cx - Math.floor(spr.width / 2)
  const y0 = cy - Math.floor(spr.height / 2)

  if (gm.dying > 0) {
    const k = 1 - gm.dying
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + k * 3
      const d = (k * 46) / stage!.k
      g.globalAlpha = 1 - k
      g.fillStyle = i % 3 === 0 ? '#ffffff' : hull
      g.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.7), 1, 1)
    }
    g.globalAlpha = 1
    stage!.light(cx, cy, 30 * (1 - k), ORANGE, 1)
    return
  }
  const blink = gm.t < gm.invulnUntil && Math.floor(now * 12) % 2 === 0
  if (blink || gm.over) return

  for (const t of cannonTrail) {
    g.globalAlpha = (gm.feverTime > 0 ? 0.34 : 0.24) * (t.t / 0.24)
    g.drawImage(silhouette(cannonRows(CANNON), gm.feverTime > 0 ? PINK : hull), L(t.x) - Math.floor(spr.width / 2), y0)
  }
  g.globalAlpha = 1
  g.fillStyle = 'rgba(5,3,12,0.45)'
  g.fillRect(x0 + 1, y0 + spr.height - 1, spr.width - 2, 2)
  g.drawImage(spr, x0, y0)
  stage!.light(cx, cy - 2, gm.feverTime > 0 ? 28 : 18, hull, gm.feverTime > 0 ? 0.9 : 0.62)
}

function drawPickups(g: CanvasRenderingContext2D, gm: Game): void {
  if (gm.over) return
  for (const p of gm.pickups) {
    const spr = sprite(pickupRowsFor(p.kind))
    const x = L(p.x) - 4
    const y = L(p.y) - 4 + Math.round(Math.sin(p.bob))
    g.drawImage(spr, x, y)
    stage!.light(x + 4, y + 4, 13, PICKUP_LABELS[p.kind].color, 0.85)
  }
}

function drawBomb(g: CanvasRenderingContext2D, b: Game['bombs'][number]): void {
  const x = L(b.x)
  const y = L(b.y)
  const col = b.style === 'plasma' ? GOLD : PINK
  for (let i = 0; i < b.trail.length; i++) {
    g.globalAlpha = ((i + 1) / b.trail.length) * 0.4
    g.fillStyle = col
    g.fillRect(L(b.trail[i]!.x), L(b.trail[i]!.y) - 1, 1, 2)
  }
  g.globalAlpha = 1
  g.fillStyle = '#ffffff'
  if (b.style === 'plasma') {
    g.fillRect(x - 1, y, 3, 3)
    g.fillStyle = PINK
    g.fillRect(x, y - 1, 1, 5)
  } else if (b.style === 'zigzag') {
    for (let i = 0; i < 5; i++) g.fillRect(x + (i % 2 ? 1 : -1), y + i, 1, 1)
  } else if (b.style === 'plunger') {
    g.fillRect(x, y, 1, 5)
    g.fillRect(x - 1, y + 1, 3, 1)
    g.fillRect(x - 1, y + 4, 3, 1)
  } else {
    const off = b.frame ? 1 : -1
    g.fillRect(x - 1, y, 3, 1)
    g.fillRect(x - 1 + off, y + 2, 3, 1)
    g.fillRect(x - 1, y + 4, 3, 1)
  }
  g.fillStyle = col
  g.fillRect(x, y + 5, 1, 1)
}

function drawGlowing(g: CanvasRenderingContext2D, gm: Game, now: number): void {
  const fever = gm.feverTime > 0
  scene.drawGlow(g, now, Math.max(pulse * 0.5, sunFlare), fever)
  drawEyes(g)

  for (const b of gm.bunkers) {
    if (b.hasScorch || b.repairWave > 0.01) {
      drawBunkerEmbers(g, b, L(b.x) - 1, L(b.y) - 1, now)
    }
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < gm.cols; c++) {
      const inv = gm.grid[r]?.[c]
      if (!inv || inv.diving) continue
      const rc = invaderRect(gm, r, c)
      if (inv.shield > 0) {
        const sx = L(rc.x)
        const sy = L(rc.y)
        const sw = Math.max(6, L(rc.w))
        const sh = Math.max(6, L(rc.h))
        g.fillStyle = pulse > 0.45 ? '#ffffff' : CYAN
        g.fillRect(sx - 1, sy + sh, sw + 2, 1)
        g.fillRect(sx - 2, sy + sh - 2, 1, 2)
        g.fillRect(sx + sw + 1, sy + sh - 2, 1, 2)
      }
      if (gm.diverTelegraph && gm.diverTelegraph.row === r && gm.diverTelegraph.col === c) {
        const cx = L(rc.x + rc.w / 2)
        const cy = L(rc.y + rc.h / 2)
        const blink = Math.floor(now * 24) % 2 === 0
        ring(g, cx, cy, 7, blink ? GOLD : PINK)
      }
    }
  }

  // Abductor tractor beam & pod distress glow
  if (gm.abductor) {
    drawAbductorGlow(g, gm.abductor, L, now)
  }

  // Rescued Auto-Wingman guardian shield pip
  if (gm.wingman && !gm.over) {
    const wx = L(gm.wingman.x)
    const wy = L(gm.wingman.y)
    if (gm.wingman.recoil > 0.25) {
      g.fillStyle = '#fff4ff'
      g.fillRect(wx, wy - 5, 1, 2)
    }
    if (Math.floor(now * 8) % 2 === 0) {
      g.fillStyle = CYAN
      g.fillRect(wx - 4, wy + 4, 9, 1)
    }
  }

  // Boss glowing beams (single or twin parallel lanes), telegraph, overheat aura
  if (gm.boss) {
    drawBossGlow(
      g,
      gm.boss,
      L(gm.boss.x),
      L(gm.boss.y),
      L(gm.boss.w),
      L(gm.boss.h),
      stage!.vh,
      now,
      gm.boss.beamLanes.map(lx => L(lx)),
    )
  }

  for (const f of flashes) {
    g.globalAlpha = Math.min(1, f.t / 0.06)
    g.drawImage(silhouette(shaded(f.rows, f.look), '#ffffff'), L(f.x) - 1, L(f.y) - 1)
  }
  g.globalAlpha = 1

  if (shootStar) {
    g.globalAlpha = Math.max(0, Math.min(1, shootStar.life)) * (gm.started ? 0.9 : 0.5)
    g.fillStyle = '#fff4ff'
    for (let i = 0; i < 8; i++) {
      const t = i / 8
      if (i > 3) g.fillStyle = '#8f86b8'
      g.fillRect(L(shootStar.x - shootStar.vx * 0.12 * t), L(shootStar.y - shootStar.vy * 0.12 * t), 1, 1)
    }
    g.globalAlpha = 1
  }

  if (gm.saucer) {
    g.fillStyle = GOLD
    for (const t of ufoTrail) {
      const a = (t.t / 0.4) * 0.5
      if (a <= 0.02) continue
      g.globalAlpha = a
      const len = Math.max(1, Math.round((10 + (1 - t.t / 0.4) * 26) / stage!.k))
      g.fillRect(L(t.x) - (len >> 1), L(t.y) + 3, len, 1)
    }
    g.globalAlpha = 1
    if (gm.saucer.kind === 'command' && gm.saucer.maxHp > 1) {
      const lx = L(gm.saucer.x) - 4
      const ly = L(gm.saucer.y) - 3
      for (let i = 0; i < gm.saucer.maxHp; i++) {
        g.fillStyle = i < gm.saucer.hp ? CYAN : '#2a1f4a'
        g.fillRect(lx + i * 3, ly, 2, 1)
      }
    }
  }

  for (const rb of gm.railBeams) {
    const a = Math.max(0, rb.t / rb.dur)
    const lx = L(rb.x)
    const ly0 = L(rb.y1)
    const ly1 = L(rb.y0)
    const h = Math.max(4, ly1 - ly0)
    g.globalAlpha = a * 0.75
    g.fillStyle = rb.color
    g.fillRect(lx - 1, ly0, 3, h)
    g.fillStyle = '#ffffff'
    g.fillRect(lx, ly0, 1, h)
  }
  g.globalAlpha = 1

  if (muzzleFlash > 0.1 && gm.dying <= 0 && !gm.over) {
    const mx = L(gm.cannonX)
    const my = L(gm.cannonY - 4 * gm.px - 2)
    g.fillStyle = '#ffffff'
    g.fillRect(mx - 1, my - 1, 3, 2)
    g.fillStyle = fever ? GOLD : shipDef.colors.hull
    g.fillRect(mx - 2, my, 5, 1)
  }
  if (fever && gm.dying <= 0 && !gm.over) {
    const blink = Math.floor(now * 16) % 2 === 0
    g.fillStyle = blink ? GOLD : PINK
    g.fillRect(L(gm.cannonX) - 7, L(gm.cannonY) + 4, 15, 1)
  }

  for (const s of gm.shots) {
    const boltCol = s.fromWingman
      ? (s.weapon === 'pierce' ? CYAN : '#7ce4ff')
      : s.weapon
        ? PICKUP_LABELS[s.weapon].color
        : (s.fever ? GOLD : shipDef.colors.hull)
    for (let i = 0; i < s.trail.length; i++) {
      g.globalAlpha = ((i + 1) / s.trail.length) * 0.55
      g.fillStyle = boltCol
      g.fillRect(L(s.trail[i]!.x), L(s.trail[i]!.y - 8), 1, s.weapon === 'pierce' ? 5 : 3)
    }
    g.globalAlpha = 1
    const bx = L(s.x)
    const by = L(s.y - 10)
    g.fillStyle = boltCol
    if (s.weapon === 'pierce') {
      g.fillRect(bx - 1, by - 3, 3, 8)
      g.fillStyle = '#ffffff'
      g.fillRect(bx, by - 4, 1, 10)
    } else if (s.weapon === 'blast') {
      g.fillRect(bx - 1, by, 3, 4)
      g.fillStyle = '#fff1b0'
      g.fillRect(bx, by + 1, 1, 2)
    } else if (s.fromWingman) {
      g.fillRect(bx, by, 1, 4)
      g.fillStyle = '#ffffff'
      g.fillRect(bx, by + 1, 1, 2)
    } else {
      g.fillRect(bx - 1, by + 1, 3, 2)
      g.fillRect(bx, by - 1, 1, 5)
      g.fillStyle = '#ffffff'
      g.fillRect(bx, by, 1, 3)
    }
  }

  for (const b of gm.bombs) drawBomb(g, b)

  for (const sw of shockwaves) {
    g.globalAlpha = Math.max(0, sw.life)
    ring(g, L(sw.x), L(sw.y), L(sw.radius), sw.color)
    if (sw.life > 0.6) ring(g, L(sw.x), L(sw.y), L(sw.radius) - 1, '#ffffff')
  }
  g.globalAlpha = 1

  for (const p of particles) {
    g.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5))
    g.fillStyle = p.color
    const n = Math.max(1, Math.round(p.size / stage!.k))
    g.fillRect(L(p.x) - (n >> 1), L(p.y) - (n >> 1), n, n)
  }
  g.globalAlpha = 1

  if (redPulse > 0.01) {
    g.globalAlpha = redPulse * 0.35
    g.fillStyle = '#ff3b5c'
    const e = Math.max(3, L(Math.max(18, gm.SW * 0.03)))
    g.fillRect(0, 0, stage!.vw, e)
    g.fillRect(0, stage!.vh - e, stage!.vw, e)
    g.fillRect(0, 0, e, stage!.vh)
    g.fillRect(stage!.vw - e, 0, e, stage!.vh)
    g.globalAlpha = 1
  }
}

function fitHudText(text: string, maxW: number): string {
  if (textWidth(text) <= maxW) return text
  let out = text
  while (out.length > 3 && textWidth(out) > maxW) {
    out = out.slice(0, -1)
  }
  return out.trimEnd()
}

function drawHud(h: CanvasRenderingContext2D, gm: Game, now: number): void {
  const vw = stage!.vw
  const vh = stage!.vh
  const compact = vw < 150

  for (const p of popups) {
    if (p.t > 1.05 && Math.floor(now * 16) % 2) continue
    const txt = fitHudText(p.text, vw - 4)
    const w = textWidth(txt)
    const x = clamp(L(p.x) - (w >> 1), 2, vw - w - 2)
    drawText(h, txt, x, L(p.y - p.t * 32) - 3, p.color, '#0b0616')
  }

  if (!gm.started || gm.over) return

  // Dynamic Wave Intermission Callout & Challenge Medals card (hidden behind PAUSED card)
  if (!paused.value && gm.intermission && gm.intermission.t > 0) {
    const im = gm.intermission
    const fadeBlink = im.t < 0.3 && Math.floor(now * 16) % 2 === 1
    if (!fadeBlink) {
      const maxInnerW = vw - 12
      const lines: { text: string; color: string }[] = [
        { text: fitHudText(im.callout, maxInnerW), color: im.isBoss || im.medals.length >= 2 ? GOLD : CYAN },
        {
          text: fitHudText(
            `ACC ${Math.round(im.accuracy * 100)}%${im.bonus > 0 ? ` +${im.bonus}` : ''}`,
            maxInnerW,
          ),
          color: '#fff4ff',
        },
      ]
      for (const mid of im.medals) {
        const def = MEDALS[mid]
        const raw = compact ? `* ${def.compact}` : `* ${def.label} +${def.bonus}`
        lines.push({ text: fitHudText(raw, maxInnerW), color: def.color })
      }
      if (im.nextLabel) {
        lines.push({ text: fitHudText(im.nextLabel, maxInnerW), color: '#b9a8d9' })
      }

      const lineH = 9
      const padX = 5
      const padY = 4
      let boxW = 0
      for (const ln of lines) boxW = Math.max(boxW, textWidth(ln.text))
      boxW = Math.min(vw - 4, boxW + padX * 2)
      const boxH = lines.length * lineH + padY * 2 - 1
      const bx = Math.max(2, (vw - boxW) >> 1)
      const by = clamp(Math.round(vh * 0.38) - (boxH >> 1), 20, vh - boxH - 24)
      const edgeCol = im.medals.length > 0 ? GOLD : CYAN

      h.fillStyle = 'rgba(11, 6, 22, 0.88)'
      h.fillRect(bx, by, boxW, boxH)
      h.fillStyle = edgeCol
      h.fillRect(bx, by - 1, boxW, 1)
      h.fillRect(bx, by + boxH, boxW, 1)
      h.fillRect(bx - 1, by, 1, boxH)
      h.fillRect(bx + boxW, by, 1, boxH)

      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i]!
        const lw = textWidth(ln.text)
        drawText(h, ln.text, Math.max(bx + 2, bx + ((boxW - lw) >> 1)), by + padY + i * lineH, ln.color, '#0b0616')
      }
    }
  } else if (!paused.value && gm.waveBannerT > 0 && gm.waveBannerText) {
    const blink = gm.waveBannerT < 0.45 && Math.floor(now * 14) % 2 === 1
    if (!blink) {
      const col = isBossWave(gm.wave, gm.mode) ? PINK : GOLD
      const txt = fitHudText(gm.waveBannerText, vw - 4)
      const w = textWidth(txt)
      drawText(h, txt, Math.max(2, (vw - w) >> 1), Math.round(vh * 0.44), col, '#0b0616')
    }
  }

  // Boss HP bar (top center, clear of top HUD row & RadioWidget)
  if (gm.boss && gm.boss.state !== 'dying') {
    const b = gm.boss
    const barW = Math.min(vw - 24, 92)
    const bx = (vw - barW) >> 1
    const by = Math.max(18, Math.round(L(gm.SH < 500 ? 34 : 44)))
    const frac = clamp(b.coreHp / Math.max(1, b.coreMaxHp), 0, 1)
    const barCol = b.state === 'overheat'
      ? GOLD
      : b.phase === 2
        ? PINK
        : b.variant === 'swarmMother' ? LIME : CYAN
    h.fillStyle = '#0b0616'
    h.fillRect(bx - 1, by - 1, barW + 2, 5)
    h.fillStyle = '#2a1f4a'
    h.fillRect(bx, by, barW, 3)
    h.fillStyle = barCol
    h.fillRect(bx, by, Math.round(barW * frac), 3)
    const rawLabel = b.state === 'overheat'
      ? 'CORE EXPOSED 2X!'
      : compact
        ? bossVariantName(b.variant, 1, true)
        : (b.phase === 2 ? `${b.name} · OVERLOAD` : b.name)
    const label = fitHudText(rawLabel, vw - 6)
    const lw = textWidth(label)
    drawText(h, label, Math.max(2, (vw - lw) >> 1), by - 8, b.state === 'overheat' ? GOLD : '#fff4ff', '#0b0616')
  }

  if (gm.dying > 0) return

  const cy = L(gm.cannonY)
  const cx = L(gm.cannonX)
  const safeBottomL = L(gm.band)

  if (gm.feverTime > 0) {
    const t = `FEVER X${gm.mult}`
    const w = textWidth(t)
    const col = Math.floor(now * 12) % 2 === 0 ? GOLD : PINK
    drawText(h, t, clamp(cx - (w >> 1), 2, vw - w - 2), cy - 16, col, '#0b0616')
  } else if (gm.mult > 1) {
    const t = `X${gm.mult} COMBO`
    const w = textWidth(t)
    const col = gm.mult >= 4 ? GOLD : gm.mult === 3 ? LIME : CYAN
    drawText(h, t, clamp(cx - (w >> 1), 2, vw - w - 2), cy - 16, col, '#0b0616')
  }

  const bottomLimit = vh - safeBottomL - 9
  const showFeverBar = gm.feverGauge > 4 || gm.feverTime > 0
  if (showFeverBar) {
    const gw = 26
    const gx = clamp(cx - (gw >> 1), 3, vw - gw - 3)
    const gy = Math.min(vh - safeBottomL - (gm.weapon ? 14 : 5), cy + 6)
    const frac = gm.feverTime > 0 ? clamp(gm.feverTime / FEVER_DURATION, 0, 1) : clamp(gm.feverGauge / FEVER_THRESHOLD, 0, 1)
    h.fillStyle = '#0b0616'
    h.fillRect(gx - 1, gy - 1, gw + 2, 4)
    h.fillStyle = '#2a1f4a'
    h.fillRect(gx, gy, gw, 2)
    h.fillStyle = gm.feverTime > 0 ? (Math.floor(now * 14) % 2 === 0 ? GOLD : PINK) : CYAN
    h.fillRect(gx, gy, Math.round(gw * frac), 2)
  }
  if (gm.weapon) {
    const info = PICKUP_LABELS[gm.weapon]
    const t = `${info.name} ${Math.ceil(gm.weaponTime)}S`
    const w = textWidth(t)
    const wy = Math.min(bottomLimit, showFeverBar ? cy + 11 : cy + 7)
    drawText(h, t, clamp(cx - (w >> 1), 2, vw - w - 2), wy, info.color, '#0b0616')
  }
}

function draw(): void {
  if (!stage || !game) return
  const gm = game
  if (!paused.value) frozenNow = performance.now() / 1000
  const now = frozenNow
  const g = stage.begin()
  eyes.length = 0

  const fever = gm.feverTime > 0
  scene.drawBack(g, stage, now, Math.max(pulse * 0.5, sunFlare), fever)
  drawBunkers(g, gm)
  if (gm.boss) {
    drawBossSprite(g, stage, gm.boss, L(gm.boss.x), L(gm.boss.y), L(gm.boss.w), L(gm.boss.h), now)
  } else {
    drawFormation(g, gm, now)
  }
  drawDiversAndMites(g, gm)
  drawSaucer(g, gm)
  if (gm.abductor) {
    drawAbductorSprite(g, stage, gm.abductor, L, now)
  }
  drawPickups(g, gm)
  if (gm.wingman && !gm.over) {
    drawWingmanSprite(g, stage, gm.wingman, L, fever ? GOLD : shipDef.colors.hull, shipDef.colors.trim, now)
  }
  drawCannon(g, gm, now)

  for (const s of gm.shots) {
    const col = s.fromWingman
      ? CYAN
      : s.weapon ? PICKUP_LABELS[s.weapon].color : (s.fever ? GOLD : shipDef.colors.hull)
    stage.light(L(s.x), L(s.y - 8), s.weapon === 'pierce' ? 12 : 8, col, 0.9)
  }
  for (const b of gm.bombs) {
    stage.light(L(b.x), L(b.y) + 2, 6, b.style === 'plasma' ? GOLD : PINK, 0.8)
  }
  for (const sw of shockwaves) {
    stage.light(L(sw.x), L(sw.y), Math.max(4, L(sw.radius)), sw.color, sw.life * 0.6)
  }
  drawHud(stage.hud, gm, now)

  let sx = 0
  let sy = 0
  if (!paused.value) {
    if (shake > 0) sx = ((Math.random() - 0.5) * shake * 7) / stage.k
    if (!mobileFx && bassJolt > 0.3) sx += bassDir
    sy = shake > 0 ? ((Math.random() - 0.5) * shake * 7) / stage.k : 0
  }

  const ambient = !gm.started
    ? '#7a6eb0'
    : fever
      ? '#be9ee2'
      : gm.boss
        ? '#9c7eb8'
        : '#a497d4'

  stage.present({
    ambient,
    shakeX: sx,
    shakeY: sy,
    flash: whiteFlash > 0.01 ? { color: '#ffffff', a: whiteFlash * 0.55 } : null,
    afterLight: g2 => drawGlowing(g2, gm, now),
  })
}

function currentInput(): InputState {
  return {
    left: !!(keys.ArrowLeft || keys.KeyA),
    right: !!(keys.ArrowRight || keys.KeyD),
    fire: !!(touchActive || keys.Space || keys.ArrowUp || keys.KeyW),
    touchX: touchActive ? touchX : null,
  }
}

function frame(now: number): void {
  if (!gameRunning) return
  const dtMs = Math.min(50, Math.max(0, now - lastFrameT))
  lastFrameT = now
  const dt = dtMs / 1000 || 0.016
  if (game && !paused.value) {
    stepGame(game, dt, currentInput())
    updateFx(game, dt)
    reportHud(game)
    handleEvents(game)
  }
  draw()
  animationFrameId = requestAnimationFrame(frame)
}

// ---------------------------------------------------------------- input

function isEditableElement(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  if (!e) return false
  const tag = e.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return !!e.isContentEditable
}

function isButtonOrLink(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  if (!e) return false
  if (e.tagName === 'A' || e.tagName === 'BUTTON') return true
  return !!(e.closest && e.closest('a, button'))
}

function isInteractiveElement(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  if (!e) return false
  if (isEditableElement(e) || isButtonOrLink(e)) return true
  if (e.closest && e.closest('.social-links, .flip-container, .px-box, .invaders-modes')) return true
  return false
}

function clearInput(): void {
  touchActive = false
  activeTouchId = null
  keys = {}
}

function cycleTitleMode(delta: number): void {
  const cur = MODE_ORDER.indexOf(props.mode ?? 'arcade')
  const next = MODE_ORDER[(Math.max(0, cur) + delta + MODE_ORDER.length) % MODE_ORDER.length]!
  invadersAudio.uiMode()
  emit('selectMode', next)
}

function handleKeyDown(e: KeyboardEvent): void {
  if (isEditableElement(e.target)) return
  if (e.code === 'Escape') return
  if (e.code === 'KeyP' && !e.repeat) {
    if (game && game.started && !game.over) {
      e.preventDefault()
      togglePause()
    }
    return
  }

  // Title screen mode selection via arrows / A-D / 1-3
  if ((!game || !game.started) && !e.repeat) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault()
      cycleTitleMode(-1)
      return
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault()
      cycleTitleMode(1)
      return
    }
    if (e.code === 'Digit1') { invadersAudio.uiMode(); emit('selectMode', 'arcade'); return }
    if (e.code === 'Digit2') { invadersAudio.uiMode(); emit('selectMode', 'daily'); return }
    if (e.code === 'Digit3') { invadersAudio.uiMode(); emit('selectMode', 'bossRush'); return }
  }

  const onControl = isButtonOrLink(e.target)
  if (onControl && (e.code === 'Enter' || e.code === 'Space')) return
  keys[e.code] = true
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    if (!game || !game.started || game.over) return
    e.preventDefault()
    if (!e.repeat && !paused.value) {
      if (fire(game)) handleEvents(game)
    }
  }
  if (!game || !game.started || (game.over && game.deathEmitted)) {
    if (e.code === 'Enter' && !e.repeat) startGame()
  }
}

function handleKeyUp(e: KeyboardEvent): void {
  keys[e.code] = false
}

let resizeT: ReturnType<typeof setTimeout> | null = null
function debouncedResize(): void {
  if (resizeT) clearTimeout(resizeT)
  resizeT = setTimeout(() => { resizeT = null; setupCanvas() }, 150)
}

function handleTouchStart(e: TouchEvent): void {
  if (isInteractiveElement(e.target)) return
  if (activeTouchId !== null && Array.from(e.touches).some(q => q.identifier === activeTouchId)) return
  const t = e.changedTouches[0]
  if (!t) return
  activeTouchId = t.identifier
  tapStartX = t.clientX
  tapStartY = t.clientY
  tapStartTime = performance.now()
  if (!game || !game.started || game.over || paused.value) return
  e.preventDefault()
  touchActive = true
  touchX = t.clientX
  if (game.dying <= 0) game.cannonX = clampCannon(game, touchX)
}

function handleTouchMove(e: TouchEvent): void {
  const t = Array.from(e.changedTouches).find(q => q.identifier === activeTouchId)
  if (!t || !touchActive) return
  e.preventDefault()
  touchX = t.clientX
}

function handleTouchEnd(e: TouchEvent): void {
  const t = Array.from(e.changedTouches).find(q => q.identifier === activeTouchId)
  if (!t) return
  const isTap = Math.hypot(t.clientX - tapStartX, t.clientY - tapStartY) < 15 && performance.now() - tapStartTime < 400
  if (game && (!game.started || (game.over && game.deathEmitted)) && isTap) {
    startGame()
  }
  clearInput()
}

function handleTouchCancel(e: TouchEvent): void {
  if (Array.from(e.changedTouches).some(t => t.identifier === activeTouchId)) clearInput()
}

function handleVisibility(): void {
  if (document.hidden) clearInput()
}

onMounted(() => {
  setupCanvas()
  beginDemo()
  gameRunning = true
  lastFrameT = performance.now()
  animationFrameId = requestAnimationFrame(frame)

  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('resize', debouncedResize)
  window.addEventListener('touchstart', handleTouchStart, { passive: false })
  window.addEventListener('touchmove', handleTouchMove, { passive: false })
  window.addEventListener('touchend', handleTouchEnd)
  window.addEventListener('touchcancel', handleTouchCancel)
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', handleVisibility)
})

onBeforeUnmount(() => {
  gameRunning = false
  unparkRadio()
  clearInput()
  if (resizeT) clearTimeout(resizeT)
  if (animationFrameId) cancelAnimationFrame(animationFrameId)
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  window.removeEventListener('resize', debouncedResize)
  window.removeEventListener('touchstart', handleTouchStart)
  window.removeEventListener('touchmove', handleTouchMove)
  window.removeEventListener('touchend', handleTouchEnd)
  window.removeEventListener('touchcancel', handleTouchCancel)
  window.removeEventListener('blur', clearInput)
  document.removeEventListener('visibilitychange', handleVisibility)
})
</script>

<style scoped>
/* Full-viewport playfield behind the landing overlay. */
.invaders-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  height: var(--app-height, 100dvh);
  display: block;
  z-index: 1;
}
</style>
