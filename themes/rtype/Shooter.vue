<template>
  <canvas ref="canvas" class="rtype-canvas"></canvas>
  <EscHold :is-active="escActive" :paused="paused" :show-paused="false" @tap="togglePause" @hold="quitToGameOver" />
</template>

<script setup lang="ts">
import EscHold from '../base/EscHold.vue'
import { safeBottom } from '../base/safeBottom'
import { createPixelStage, makeCanvas, type PixelStage } from '../base/pixel/stage'
import { drawText, mix, silhouette, sprite, textWidth } from '../base/pixel/sprites'
import {
  BIT_SPRITE, BOSS_CLAW_BOT, BOSS_CLAW_TOP, BOSS_COOL_ROD, BOSS_NODE,
  BOSS_PINCER_BOT, BOSS_PINCER_TOP, BOSS_PYLON_BOT, BOSS_PYLON_TOP,
  BOSS_SHIELD_PLATE, BOSS_TURRET, CRATE, CRYSTAL_CAPSULE, CRYSTAL_DOWN, CRYSTAL_UP,
  DRONE, ENEMY_SHOT, GUNSHIP, HUNTER, MISSILE_SPRITE, POD, POD_LV2, POD_LV3,
  POW_CARRIER, RAILGUN, ROCK_TW, SECTOR_VISUALS, SERPENT_BODY, SERPENT_HEAD,
  SHIELDER, SHIP_ROWS, SPORE_MINE, STALKER, SWEEPER, TURRET_CEIL, TURRET_FLOOR,
  hash1, hexFrame, line, ridgeStrip, ring, sectorBack, sectorTexture, weaverFrame,
  type TerrainStyle,
} from './pixel'
import {
  MEDAL_SPECS, PICKUP_SPECS, SECTORS, canResonatePreview, chargeFraction, ceilYAt,
  createGame, currentChargeTier, currentSector, fireOnce, flipForce, floorYAt,
  makeMenu, quitRun, releaseWaveCannon, resizeGame, sectorProgress, startDemo,
  startRun, stepGame, stepMenuIndex, toggleForce,
  type Boss, type BossPart, type Enemy, type GameMode, type GameState,
  type MedalId, type MenuKind, type MenuState,
} from './engine'
import { rtypeSfx } from './audio'
import { readShipDef } from '~/composables/useShip'
import { useSound } from '~/composables/useSound'

const emit = defineEmits<{
  score: [value: number]
  distance: [value: number]
  lives: [value: number]
  sector: [code: string]
  mode: [value: GameMode]
  rushStatus: [info: { bossIndex: number; total: number; time: number; completed: boolean }]
  medals: [list: MedalId[]]
  forceState: [info: { mode: string; level: number; crystal: string | null }]
  chargeTier: [tier: number]
  death: []
  restart: []
  started: []
  menu: [state: MenuState | null]
}>()

const sound = useSound()
const canvas = ref<HTMLCanvasElement | null>(null)
let stage: PixelStage | null = null
let animationFrameId = 0
let gameRunning = false

let SW = 0
let SH = 0
let portrait = false
let dpr = 1
let lastTime = 0

const CYAN = '#2ff3ff'
const ORANGE = '#ff8a3d'
const GOLD = '#ffd23f'
const PINK = '#ff2fa0'
const MAX_PARTICLES = 340

// Core pure game simulation state
const game: GameState = createGame({ W: 900, H: 500 })

// Visual-only effects (particles & shockwaves live on the render side)
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  decay: number
  size: number
  color: string
  shard?: boolean
  rot?: number
  rotV?: number
  len?: number
}
interface Shockwave {
  x: number
  y: number
  radius: number
  maxSpeed: number
  life: number
  color: string
}

let particles: Particle[] = []
let shockwaves: Shockwave[] = []

// Hangar ship definition, refreshed live on every reset
let shipDef = readShipDef()

// Menu, mode & pause state
const paused = ref(false)
let menu: MenuState | null = null
let selectedMode: GameMode = 'campaign'

let lastScoreSent = -1
let lastDistSent = -1
let lastLivesSent = -1
let lastSectorSent = ''
let lastForceKey = ''
let lastChargeSent = -1
let lastRushKey = ''
let lastMedalsKey = ''

// Input state
const keys: Record<string, boolean> = {}
let keyFire = false
let touchFire = false
let primaryTouchId: number | null = null
const touchTarget = { x: 0, y: 0, active: false }
let tapStartX = 0
let tapStartY = 0
let tapStartTime = 0
let lastTapTime = 0
const TOUCH_X_OFFSET = -58
const TOUCH_Y_OFFSET = -86
const TOUCH_AHEAD = 86

function emitMenu(): void {
  emit('menu', menu ? { kind: menu.kind, items: [...menu.items], index: menu.index } : null)
}

function setMenu(name: MenuKind | null): void {
  menu = makeMenu(name, 0)
  emitMenu()
}

function syncHudEmits(): void {
  if (game.score !== lastScoreSent) { lastScoreSent = game.score; emit('score', game.score) }
  const m = Math.floor(game.distPx / 50)
  if (m !== lastDistSent) { lastDistSent = m; emit('distance', m) }
  if (game.lives !== lastLivesSent) { lastLivesSent = game.lives; emit('lives', game.lives) }
  const sec = currentSector(game)
  const code = game.loop > 1 ? `${sec.code}·L${game.loop}` : sec.code
  if (code !== lastSectorSent) { lastSectorSent = code; emit('sector', code) }
  const fKey = `${game.force.mode}:${game.force.level}:${game.force.crystal ?? ''}`
  if (fKey !== lastForceKey) {
    lastForceKey = fKey
    emit('forceState', { mode: game.force.mode, level: game.force.level, crystal: game.force.crystal })
  }
  const tier = currentChargeTier(game)
  if (tier !== lastChargeSent) { lastChargeSent = tier; emit('chargeTier', tier) }
  const rTimeTenths = Math.floor(game.rushTime * 10)
  const rKey = `${game.mode}:${game.rushBossIndex}:${rTimeTenths}:${game.rushCompleted ? 1 : 0}`
  if (rKey !== lastRushKey) {
    lastRushKey = rKey
    emit('rushStatus', {
      bossIndex: game.rushBossIndex,
      total: SECTORS.length,
      time: game.rushTime,
      completed: game.rushCompleted,
    })
  }
  const mKey = game.medals.join(',')
  if (mKey !== lastMedalsKey) {
    lastMedalsKey = mKey
    emit('medals', [...game.medals])
  }
}

function resetGame(modeOverride?: GameMode): void {
  if (!canvas.value) return
  if (modeOverride) selectedMode = modeOverride
  shipDef = readShipDef()
  particles = []
  shockwaves = []
  paused.value = false
  setMenu(null)
  for (const k of Object.keys(keys)) keys[k] = false
  keyFire = false
  touchFire = false
  primaryTouchId = null
  touchTarget.active = false
  startRun(game, selectedMode)
  backdropKey = ''
  rockPatStyle = null
  lastScoreSent = -1
  lastDistSent = -1
  lastLivesSent = -1
  lastSectorSent = ''
  lastForceKey = ''
  lastChargeSent = -1
  lastRushKey = ''
  lastMedalsKey = ''
  sound.unlock()
  rtypeSfx.uiStart()
  sound.music.start('rtype')
  emit('mode', selectedMode)
  emit('restart')
  emit('started')
  syncHudEmits()
}

function enterDemo(): void {
  particles = []
  shockwaves = []
  paused.value = false
  for (const k of Object.keys(keys)) keys[k] = false
  keyFire = false
  touchFire = false
  primaryTouchId = null
  touchTarget.active = false
  sound.music.stop()
  startDemo(game)
  backdropKey = ''
  rockPatStyle = null
  emit('mode', selectedMode)
  setMenu('title')
}

function choose(id: string): void {
  if (id === 'start') resetGame(selectedMode)
  else if (id === 'restart') resetGame(game.mode)
  else if (id === 'boss_rush') resetGame('boss_rush')
  else if (id === 'mode:campaign') {
    if (selectedMode !== 'campaign') {
      selectedMode = 'campaign'
      rtypeSfx.menuTick()
      emit('mode', selectedMode)
    }
  } else if (id === 'mode:boss_rush') {
    if (selectedMode !== 'boss_rush') {
      selectedMode = 'boss_rush'
      rtypeSfx.menuTick()
      emit('mode', selectedMode)
    }
  } else if (id === 'title') enterDemo()
  else if (id === 'help') setMenu('help')
  else if (id === 'back') setMenu('title')
  else if (id === 'pause') { if (game.started && !game.gameOver && !paused.value) togglePause() }
  else if (id === 'resume') { if (paused.value) togglePause() }
  else if (id === 'quit') quitToGameOver()
  else if (id === 'pod') { if (!paused.value) doToggleForce() }
  else if (id === 'flip') { if (!paused.value) doFlipForce() }
  else if (id === 'beam') { if (!paused.value) doReleaseBeam() }
}

function handleMenuKey(e: KeyboardEvent): boolean {
  if (!menu) return false
  if (e.code === 'Escape' && menu.kind === 'help') {
    e.preventDefault()
    choose('back')
    return true
  }
  if (
    menu.kind === 'title'
    && (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD')
  ) {
    e.preventDefault()
    if (e.repeat) return true
    selectedMode = selectedMode === 'campaign' ? 'boss_rush' : 'campaign'
    rtypeSfx.menuTick()
    emit('mode', selectedMode)
    return true
  }
  if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault()
    if (e.repeat) return true
    const step = e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1
    menu = stepMenuIndex(menu, step)
    rtypeSfx.menuTick()
    emitMenu()
    return true
  }
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault()
    if (!e.repeat) {
      const item = menu.items[menu.index]
      if (item) choose(item.id)
    }
    return true
  }
  return false
}

// ---------------------------------------------------------------- Esc pause / hold-quit

function escActive(): boolean {
  return game.started && !game.gameOver
}

function togglePause(): void {
  if (!game.started || game.gameOver) return
  paused.value = !paused.value
  for (const k of Object.keys(keys)) keys[k] = false
  keyFire = false
  touchFire = false
  setMenu(paused.value ? 'pause' : null)
  if (paused.value) sound.music.stop(false)
  else sound.music.start('rtype')
}

function quitToGameOver(): void {
  if (!game.started || game.gameOver) return
  paused.value = false
  setMenu(null)
  for (const k of Object.keys(keys)) keys[k] = false
  keyFire = false
  touchFire = false
  quitRun(game)
  drainEvents()
  syncHudEmits()
}

function doToggleForce(): void {
  if (paused.value) return
  if (toggleForce(game)) drainEvents()
}

function doFlipForce(): void {
  if (paused.value) return
  if (flipForce(game)) drainEvents()
}

function doReleaseBeam(): void {
  if (paused.value || !game.started || game.gameOver) return
  if (releaseWaveCannon(game) > 0) drainEvents()
}

// ---------------------------------------------------------------- visual effects

function spawnParticles(x: number, y: number, color: string, count: number, spread = 220): void {
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) particles.shift()
    const a = Math.random() * Math.PI * 2
    const s = 35 + Math.random() * spread
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 1,
      decay: 1.4 + Math.random() * 1.6,
      size: 2 + Math.random() * 3,
      color,
    })
  }
}

function spawnShards(x: number, y: number, color: string, count: number): void {
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) particles.shift()
    const a = Math.random() * Math.PI * 2
    const s = 60 + Math.random() * 230
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 1,
      decay: 1.15 + Math.random() * 1.4,
      size: 2,
      shard: true,
      rot: Math.random() * Math.PI * 2,
      rotV: (Math.random() - 0.5) * 11,
      len: 4 + Math.random() * 7,
      color,
    })
  }
}

function triggerShockwave(x: number, y: number, color = ORANGE, maxSpeed = 460): void {
  shockwaves.push({ x, y, radius: 6, maxSpeed, life: 1, color })
}

function explode(x: number, y: number, big: boolean, accent = ORANGE): void {
  spawnParticles(x, y, '#ffffff', big ? 12 : 6, 170)
  spawnParticles(x, y, accent, big ? 26 : 14, 320)
  spawnParticles(x, y, CYAN, big ? 12 : 6, 230)
  triggerShockwave(x, y, accent, big ? 540 : 420)
}

function drainEvents(): void {
  const audible = game.started
  while (game.events.length > 0) {
    const ev = game.events.shift()!
    switch (ev.type) {
      case 'shoot':
        if (audible) rtypeSfx.shoot(ev.rapid)
        break
      case 'crystalFire':
        if (audible) rtypeSfx.crystal(ev.crystal)
        break
      case 'missileFire':
        if (audible) rtypeSfx.missile()
        break
      case 'chargeTier':
        if (audible) rtypeSfx.chargeTier(ev.tier)
        triggerShockwave(game.ship.x + 20, game.ship.y, ev.tier === 3 ? GOLD : CYAN, 220 + ev.tier * 60)
        spawnParticles(game.ship.x + 20, game.ship.y, ev.tier === 3 ? GOLD : '#ffffff', 6 + ev.tier * 3, 140)
        break
      case 'waveCannon':
        if (audible) rtypeSfx.waveCannon(ev.tier)
        spawnParticles(ev.x, ev.y, ev.tier === 3 ? GOLD : CYAN, 10 + ev.tier * 8, 200 + ev.tier * 60)
        triggerShockwave(ev.x, ev.y, ev.tier === 3 ? '#ffffff' : CYAN, 360 + ev.tier * 120)
        break
      case 'resonanceAmplify':
        if (audible) rtypeSfx.resonanceAmplify(ev.tier)
        spawnParticles(ev.x, ev.y, '#ff8ae0', 22, 320)
        spawnParticles(ev.x, ev.y, GOLD, 16, 260)
        spawnParticles(ev.x, ev.y, CYAN, 14, 220)
        triggerShockwave(ev.x, ev.y, '#ff8ae0', 580)
        triggerShockwave(ev.x, ev.y, GOLD, 410)
        break
      case 'forceJoust':
        if (audible) rtypeSfx.forceJoust()
        spawnParticles(ev.x, ev.y, GOLD, 18, 280)
        spawnParticles(ev.x, ev.y, '#ffffff', 10, 200)
        triggerShockwave(ev.x, ev.y, GOLD, 440)
        break
      case 'railFire':
        if (audible) rtypeSfx.railFire()
        spawnParticles(ev.x, ev.y, CYAN, 8, 190)
        break
      case 'medal':
        if (audible) rtypeSfx.medal()
        spawnParticles(game.ship.x, game.ship.y, MEDAL_SPECS[ev.id].color, 16, 210)
        triggerShockwave(game.ship.x, game.ship.y, MEDAL_SPECS[ev.id].color, 440)
        break
      case 'bossRushResupply':
        if (audible) rtypeSfx.rushResupply()
        triggerShockwave(ev.x, ev.y, GOLD, 480)
        spawnParticles(ev.x, ev.y, GOLD, 20, 240)
        break
      case 'bossRushClear':
        if (audible) {
          rtypeSfx.rushClear()
          sound.music.stop()
        }
        explode(game.W * 0.62, game.H * 0.35, true, GOLD)
        explode(game.W * 0.68, game.H * 0.65, true, PINK)
        explode(game.W * 0.52, game.H * 0.5, true, CYAN)
        break
      case 'forceLaunch':
        if (audible) rtypeSfx.forceLaunch()
        spawnParticles(ev.x, ev.y, CYAN, 10, 180)
        break
      case 'forceRecall':
        if (audible) rtypeSfx.forceRecall()
        break
      case 'forceDock':
        if (audible) rtypeSfx.forceDock()
        triggerShockwave(ev.x, ev.y, CYAN, 280)
        spawnParticles(ev.x, ev.y, '#ffffff', 8, 140)
        break
      case 'forceAbsorb':
        if (audible) rtypeSfx.forceAbsorb()
        spawnParticles(ev.x, ev.y, CYAN, 4, 150)
        break
      case 'reflectBounce':
        if (audible) rtypeSfx.reflectBounce()
        spawnParticles(ev.x, ev.y, CYAN, 4, 120)
        break
      case 'shieldClank':
        if (audible) rtypeSfx.shieldClank()
        spawnParticles(ev.x, ev.y, '#ffffff', 5, 170)
        break
      case 'enemyHit':
        if (audible) rtypeSfx.enemyHit()
        spawnParticles(ev.x, ev.y, ORANGE, 3, 150)
        break
      case 'enemyKill':
        if (audible) rtypeSfx.enemyKill(ev.heavy)
        explode(ev.x, ev.y, ev.heavy, ev.kind === 'pow' ? GOLD : ORANGE)
        spawnShards(ev.x, ev.y, ev.kind === 'pow' ? GOLD : ORANGE, ev.heavy ? 14 : 7)
        break
      case 'formationClear':
        if (audible) rtypeSfx.formationClear()
        triggerShockwave(ev.x, ev.y, GOLD, 420)
        break
      case 'enemyShoot':
        if (audible) rtypeSfx.enemyShoot()
        break
      case 'pickup': {
        const spec = PICKUP_SPECS[ev.kind]
        if (audible) rtypeSfx.pickup(spec.isCrystal)
        spawnParticles(ev.x, ev.y, spec.color, 18, 170)
        triggerShockwave(ev.x, ev.y, spec.color, 360)
        break
      }
      case 'multUp':
        if (audible) rtypeSfx.formationClear()
        break
      case 'extraLife':
        if (audible) rtypeSfx.extraLife()
        triggerShockwave(game.ship.x, game.ship.y, '#3fd8b0', 480)
        break
      case 'playerHit':
        explode(ev.x, ev.y, true, CYAN)
        spawnShards(ev.x, ev.y, CYAN, 14)
        if (audible) {
          rtypeSfx.playerHit(ev.gameOver)
          if (ev.gameOver) sound.music.stop()
        }
        break
      case 'bossWarning':
        if (audible) rtypeSfx.bossWarning()
        break
      case 'bossPartBreak':
        if (audible) rtypeSfx.bossPartBreak()
        explode(ev.x, ev.y, true, GOLD)
        spawnShards(ev.x, ev.y, ORANGE, 16)
        break
      case 'bossPhase':
        if (audible) rtypeSfx.bossPhase()
        triggerShockwave(ev.x, ev.y, PINK, 600)
        spawnParticles(ev.x, ev.y, PINK, 24, 300)
        break
      case 'bossLaserFire':
        if (audible) rtypeSfx.bossLaser()
        break
      case 'bossKill':
        if (audible) rtypeSfx.bossKill()
        explode(ev.x, ev.y, true, GOLD)
        explode(ev.x - 24, ev.y - 20, true, PINK)
        explode(ev.x + 20, ev.y + 18, true, CYAN)
        spawnShards(ev.x, ev.y, ORANGE, 24)
        spawnShards(ev.x, ev.y, CYAN, 14)
        break
      case 'sectorEnter':
        backdropKey = ''
        rockPatStyle = null
        break
      case 'deathEmit':
        emit('death')
        break
    }
  }
}

// ---------------------------------------------------------------- setup & orientation

function toWorld(cx: number, cy: number): { x: number; y: number } {
  return portrait ? { x: SH - cy, y: cx } : { x: cx, y: cy }
}

function setupCanvas(): void {
  const c = canvas.value
  if (!c) return
  dpr = window.devicePixelRatio || 1
  SW = c.offsetWidth
  SH = c.offsetHeight
  portrait = SH > SW
  const W = portrait ? SH : SW
  const H = portrait ? SW : SH
  const band = safeBottom()
  if (!stage) stage = createPixelStage(c)
  const phone = Math.min(SW, SH) < 500
  stage.resize(SW, SH, dpr, phone ? 260 : 400, phone ? 140 : 250, portrait)
  backdropKey = ''
  resizeGame(game, W, H, portrait, band)
}

// ---------------------------------------------------------------- rendering

function L(v: number): number {
  return Math.round(v / stage!.k)
}

function hudAt(wx: number, wy: number): { x: number; y: number } {
  if (!stage!.rotated) return { x: L(wx), y: L(wy) }
  return { x: L(wy), y: stage!.hh - L(wx) }
}

function hudText(text: string, x: number, y: number, color: string, center = false): void {
  const w = textWidth(text)
  drawText(stage!.hud, text, Math.round(center ? x - w / 2 : x), Math.round(y), color, '#0b0616')
}

// --- backdrop & multi-sector ridges -----------------------------------------

let backdropKey = ''
let backC: HTMLCanvasElement | null = null
let ridges: { c: HTMLCanvasElement; speed: number; top: boolean }[] = []

function buildBackdrop(): void {
  const style = currentSector(game).terrainStyle
  const key = `${stage!.vw}x${stage!.vh}:${style}`
  if (key === backdropKey) return
  backdropKey = key
  const vw = stage!.vw
  const vh = stage!.vh
  const vis = SECTOR_VISUALS[style]
  backC = sectorBack(vw, vh, style)
  const w = 512
  const far = Math.max(8, Math.round(vh * 0.25))
  const mid = Math.max(6, Math.round(vh * 0.16))
  ridges = [
    { c: ridgeStrip(w, far, vis.ridgeFarBody, vis.ridgeFarRim, 3 + game.sectorIdx * 5, true), speed: 0.2, top: true },
    { c: ridgeStrip(w, far, vis.ridgeFarBody, vis.ridgeFarRim, 7 + game.sectorIdx * 5, false), speed: 0.2, top: false },
    { c: ridgeStrip(w, mid, vis.ridgeMidBody, vis.ridgeMidRim, 11 + game.sectorIdx * 5, true), speed: 0.45, top: true },
    { c: ridgeStrip(w, mid, vis.ridgeMidBody, vis.ridgeMidRim, 13 + game.sectorIdx * 5, false), speed: 0.45, top: false },
  ]
}

function drawBackdrop(g: CanvasRenderingContext2D, now: number): void {
  if (backC) g.drawImage(backC, 0, 0)
  const streak = Math.max(1, Math.round((3 + game.lastWorldSpeed * 0.03) / stage!.k))
  for (let i = 0; i < game.stars.length; i++) {
    const s = game.stars[i]!
    const lx = L(s.x)
    const ly = L(s.y)
    if (s.layer === 0) {
      g.fillStyle = '#6a5fa0'
      g.fillRect(lx, ly, 1, 1)
    } else if (s.layer === 1) {
      g.fillStyle = Math.sin(now * 3 + i) > 0.6 ? '#fff4ff' : '#cfc6ff'
      g.fillRect(lx, ly, 1, 1)
    } else {
      g.fillStyle = '#8f86b8'
      g.fillRect(lx + 1, ly, streak, 1)
      g.fillStyle = '#fff4ff'
      g.fillRect(lx, ly, 1, 1)
    }
  }
  const off = game.scrollX / stage!.k
  for (const r of ridges) {
    const w = r.c.width
    let x = -Math.floor(off * r.speed) % w
    if (x > 0) x -= w
    const y = r.top ? 0 : stage!.vh - r.c.height
    for (; x < stage!.vw; x += w) g.drawImage(r.c, x, y)
  }
}

// --- terrain: multi-sector tiles, rims, crystals / beacons / bio-veins ------

let terrC: HTMLCanvasElement | null = null
let tg: CanvasRenderingContext2D | null = null
let rockPat: CanvasPattern | null = null
let rockPatStyle: TerrainStyle | null = null
let ceilA = new Int16Array(0)
let floorA = new Int16Array(0)

const CRYSTAL_LOOKS = [
  { pal: { x: '#b01874', X: '#ff2fa0' }, glow: '#ff2fa0' },
  { pal: { x: '#1a9fc4', X: '#2ff3ff' }, glow: '#2ff3ff' },
  { pal: { x: '#c4861c', X: '#ffd23f' }, glow: '#ffd23f' },
]

function drawTerrain(g: CanvasRenderingContext2D, now: number): void {
  const k = stage!.k
  const vw = stage!.vw
  const vh = stage!.vh
  const style = currentSector(game).terrainStyle
  const vis = SECTOR_VISUALS[style]

  if (!terrC || terrC.width !== vw || terrC.height !== vh) {
    terrC = makeCanvas(vw, vh)
    tg = terrC.getContext('2d')!
    rockPat = null
    rockPatStyle = null
    ceilA = new Int16Array(vw + 1)
    floorA = new Int16Array(vw + 1)
  }
  if (!rockPat || rockPatStyle !== style) {
    rockPat = tg!.createPattern(sectorTexture(style), 'repeat')
    rockPatStyle = style
  }

  const off = game.scrollX / k
  const base = Math.floor(off)
  const frac = off - base
  tg!.globalCompositeOperation = 'source-over'
  tg!.clearRect(0, 0, vw, vh)
  tg!.fillStyle = '#000'
  for (let lx = 0; lx <= vw; lx++) {
    const x = (lx - frac + 0.5) * k
    const cy = Math.round(ceilYAt(game, x) / k)
    const fy = Math.round(floorYAt(game, x) / k)
    ceilA[lx] = cy
    floorA[lx] = fy
    if (cy > 0) tg!.fillRect(lx, 0, 1, cy)
    if (fy < vh) tg!.fillRect(lx, fy, 1, vh - fy)
  }
  tg!.globalCompositeOperation = 'source-in'
  tg!.save()
  tg!.translate(-(((base % ROCK_TW) + ROCK_TW) % ROCK_TW), 0)
  tg!.fillStyle = rockPat!
  tg!.fillRect(0, 0, vw + ROCK_TW, vh)
  tg!.restore()
  tg!.globalCompositeOperation = 'source-over'

  for (let lx = 0; lx < vw; lx++) {
    const u = base + lx
    const cy = ceilA[lx]!
    const fy = floorA[lx]!
    tg!.fillStyle = vis.rimFloor
    tg!.fillRect(lx, fy, 1, 1)
    tg!.fillStyle = vis.rimSub
    tg!.fillRect(lx, fy + 1, 1, 1)
    tg!.fillStyle = vis.ceilDark
    tg!.fillRect(lx, cy - 1, 1, 1)

    if (style === 'cavern') {
      const m = hash1(u, 21)
      if (m > 0.5) {
        tg!.fillStyle = m > 0.8 ? vis.accentA : vis.accentB
        tg!.fillRect(lx, fy - 1, 1, m > 0.9 ? 2 : 1)
      }
      if (hash1(u, 22) > 0.84) {
        const len = 1 + Math.floor(hash1(u, 23) * 4)
        tg!.fillStyle = '#3a2c66'
        tg!.fillRect(lx, cy, 1, len)
      }
    } else if (style === 'foundry') {
      // Hazard stripes & girder teeth on bulkhead edges
      if (((u % 12) + 12) % 12 < 3) {
        tg!.fillStyle = vis.accentA
        tg!.fillRect(lx, fy, 1, 1)
        tg!.fillRect(lx, cy - 2, 1, 1)
      }
    } else if (style === 'hive') {
      if (hash1(u, 25) > 0.72) {
        tg!.fillStyle = hash1(u, 26) > 0.5 ? vis.accentA : '#ff2fa0'
        tg!.fillRect(lx, fy - 1, 1, 1)
      }
    } else if (style === 'citadel') {
      if (((u % 16) + 16) % 16 < 2) {
        tg!.fillStyle = '#2ff3ff'
        tg!.fillRect(lx, cy - 1, 1, 2)
      }
    } else if (style === 'reactor') {
      if (((u % 14) + 14) % 14 < 3) {
        tg!.fillStyle = ((u % 28) + 28) % 28 < 14 ? vis.accentA : vis.accentB
        tg!.fillRect(lx, fy, 1, 2)
        tg!.fillRect(lx, cy - 2, 1, 2)
      }
    } else if (style === 'void') {
      if (((u % 18) + 18) % 18 < 2) {
        tg!.fillStyle = vis.accentA
        tg!.fillRect(lx, fy - 1, 1, 2)
        tg!.fillRect(lx, cy - 1, 1, 2)
      }
    }
  }
  g.drawImage(terrC, 0, 0)

  // Glowing wall landmarks (crystals in cavern/citadel, amber beacons in foundry,
  // spore nodes in hive, pulsing coolant conduits in reactor, gold runes in void)
  for (let lx = -4; lx < vw + 4; lx++) {
    const u = base + lx
    if (u % 25 !== 0) continue
    if (hash1(u, 31) < 0.32) continue
    const col = Math.max(0, Math.min(vw, lx))
    const onFloor = hash1(u, 33) > 0.45
    if (style === 'foundry') {
      const y = onFloor ? floorA[col]! - 2 : ceilA[col]!
      const blink = Math.sin(now * 5 + u) > 0
      const colB = blink ? '#ffd23f' : '#ff8a3d'
      g.fillStyle = colB
      g.fillRect(lx - 1, y, 3, 2)
      stage!.emit(lx - 1, y, 3, 2)
      stage!.light(lx, y + 1, 18, colB, blink ? 0.9 : 0.45)
    } else if (style === 'reactor') {
      // Pulsing vertical coolant conduit tubes anchored to floor/ceiling!
      const hTube = 5
      const y = onFloor ? floorA[col]! - hTube : ceilA[col]!
      const pulse = 0.55 + 0.45 * Math.sin(now * 6 + u * 0.4)
      const colC = pulse > 0.72 ? '#b6ff4a' : '#2ff3ff'
      g.fillStyle = '#0b0616'
      g.fillRect(lx - 2, y, 5, hTube)
      g.fillStyle = colC
      g.fillRect(lx - 1, y + 1, 3, hTube - 2)
      g.fillStyle = '#ffffff'
      g.fillRect(lx, y + 1, 1, hTube - 2)
      stage!.emit(lx - 1, y, 3, hTube)
      stage!.light(lx, y + 2, 22, colC, 0.5 + pulse * 0.45)
    } else if (style === 'void') {
      // Glowing crimson/gold monolith obelisk runes!
      const y = onFloor ? floorA[col]! - 4 : ceilA[col]!
      const blink = Math.sin(now * 4.2 + u) > -0.2
      const colV = blink ? '#ffd23f' : '#ff2fa0'
      g.fillStyle = '#0b0616'
      g.fillRect(lx - 2, y, 4, 4)
      g.fillStyle = colV
      g.fillRect(lx - 1, y + 1, 2, 2)
      stage!.emit(lx - 1, y + 1, 2, 2)
      stage!.light(lx, y + 2, 20, colV, blink ? 0.85 : 0.5)
    } else {
      const look = style === 'hive'
        ? (hash1(u, 32) > 0.5 ? { pal: { x: '#4f9a2a', X: '#b6ff4a' }, glow: '#b6ff4a' } : CRYSTAL_LOOKS[0]!)
        : CRYSTAL_LOOKS[Math.floor(hash1(u, 32) * 3)]!
      const spr = sprite(onFloor ? CRYSTAL_UP : CRYSTAL_DOWN, look.pal)
      const x = lx - 2
      const y = onFloor ? floorA[col]! - spr.height + 2 : ceilA[col]! - 2
      g.drawImage(spr, x, y)
      stage!.emit(x, y, spr.width, spr.height)
      stage!.light(x + 2.5, y + 3, 20, look.glow, 0.82)
    }
  }
}

// --- Ship, Force Pod & Orbital Bits ----------------------------------------

let shipSprKey = ''
let shipSpr: HTMLCanvasElement | null = null
function shipSprite(): HTMLCanvasElement {
  const c = shipDef.colors
  const key = shipDef.variant + c.hull + c.trim
  if (key !== shipSprKey || !shipSpr) {
    shipSprKey = key
    shipSpr = sprite(
      SHIP_ROWS[shipDef.variant === 'vandal' ? 'vandal' : 'dart'],
      { c: c.hull, C: mix(c.hull, '#0b0616', 0.45), w: mix(c.hull, '#ffffff', 0.55), T: c.trim },
    )
  }
  return shipSpr
}

function drawShip(now: number): void {
  const blink = game.t < game.ship.invulnUntil && Math.floor(now * 14) % 2 === 0
  if (blink) return
  const g = stage!.g
  const spr = shipSprite()
  const cx = L(game.ship.x)
  const cy = L(game.ship.y)
  const x0 = cx - Math.floor(spr.width * 0.55)
  const y0 = cy - Math.floor(spr.height / 2)
  // Engine thruster flame (longer & bluer with Rapid Thrust!)
  const rapid = game.upgrades.rapid
  const fl = (rapid ? 4 : 2) + Math.floor(Math.random() * 4)
  g.fillStyle = rapid ? '#2ff3ff' : '#ff8a3d'
  g.fillRect(x0 - fl, cy - 1, fl, 3)
  g.fillStyle = rapid ? '#ffffff' : (shipDef.colors.glow || '#ffd23f')
  g.fillRect(x0 - Math.ceil(fl / 2), cy, Math.ceil(fl / 2), 1)
  g.drawImage(spr, x0, y0)
  stage!.emit(x0 - fl, cy - 1, fl, 3)
  stage!.light(x0 - 2, cy, 16, rapid ? CYAN : '#ff8a3d', 0.85)
  stage!.light(cx, cy, 14, shipDef.colors.hull, 0.45)

  // Orbital Bits (Lv 3 Force)
  const bitColor = game.force.crystal ? PICKUP_SPECS[game.force.crystal].color : shipDef.colors.trim
  const bitSpr = sprite(BIT_SPRITE, { T: bitColor, U: mix(bitColor, '#0b0616', 0.45) })
  for (const bit of game.bits) {
    const bx = L(bit.x)
    const by = L(bit.y)
    g.drawImage(bitSpr, bx - 2, by - 2)
    stage!.emit(bx - 2, by - 2, 5, 5)
    stage!.light(bx, by, 10, bitColor, 0.7)
  }
}

function drawForce(): void {
  const g = stage!.g
  const f = game.force
  const tint = f.crystal ? PICKUP_SPECS[f.crystal].color : shipDef.colors.trim
  const rows = f.level >= 3 ? POD_LV3 : f.level === 2 ? POD_LV2 : POD
  const flip = f.mode === 'rear'
  const spr = sprite(rows, { T: tint, U: mix(tint, '#0b0616', 0.45) }, flip)
  const x = L(f.x)
  const y = L(f.y)

  // Tether line while returning, launching, or aligned for RESONANCE AMPLIFIER!
  const resonanceReady = canResonatePreview(game)
  if (resonanceReady) {
    const blink = Math.floor(game.t * 22) % 2 === 0
    line(g, L(game.ship.x) + 6, L(game.ship.y), x, y, blink ? '#ff8ae0' : GOLD, 1)
    ring(g, x, y, 6 + f.level, blink ? '#ffffff' : '#ff8ae0')
  } else if (f.mode === 'returning' || (f.mode === 'launched' && Math.hypot(f.x - game.ship.x, f.y - game.ship.y) < 160)) {
    line(g, L(game.ship.x), L(game.ship.y), x, y, f.mode === 'returning' ? '#ffffff' : mix(tint, '#0b0616', 0.4), 1)
  }
  if (f.mode === 'launched' && Math.abs(f.vx) > 120) {
    const tailLen = Math.round(Math.min(46, Math.abs(f.vx) * 0.06) / stage!.k)
    g.fillStyle = tint
    g.fillRect(f.vx > 0 ? x - tailLen - 3 : x + 4, y, tailLen, 1)
  }

  g.drawImage(spr, x - Math.floor(spr.width / 2), y - Math.floor(spr.height / 2))
  // Orbiting plasma spark
  const a = f.angle
  const rad = 4 + f.level
  g.fillStyle = '#ffffff'
  g.fillRect(Math.round(x + Math.cos(a) * rad), Math.round(y + Math.sin(a) * rad), 1, 1)

  // Dock / absorb flash ring
  if (f.dockFlash > 0) ring(g, x, y, Math.round(5 + (1 - f.dockFlash) * 10), '#ffffff')
  if (f.absorbFlash > 0) ring(g, x, y, Math.round(4 + f.level * 2), CYAN)

  stage!.emit(x - Math.floor(spr.width / 2), y - Math.floor(spr.height / 2), spr.width, spr.height)
  stage!.light(x, y, 13 + f.level * 4, tint, 0.85)
}

// --- Enemies & Laser Gates --------------------------------------------------

function enemyRows(e: Enemy, now: number): string[] {
  if (e.kind === 'drone') return DRONE[Math.floor(now * 6 + e.phase) % 2]!
  if (e.kind === 'weaver') return weaverFrame((e.t * 3 + e.phase) / (Math.PI * 2 / 3))
  if (e.kind === 'hex') return hexFrame((e.t * 0.8) / (Math.PI / 3))
  if (e.kind === 'pow') return POW_CARRIER[Math.floor(now * 7 + e.phase) % 2]!
  if (e.kind === 'turret') return e.side === 'ceil' ? TURRET_CEIL : TURRET_FLOOR
  if (e.kind === 'shielder') return SHIELDER
  if (e.kind === 'stalker') return STALKER
  if (e.kind === 'mine') return SPORE_MINE[Math.floor(now * 5 + e.phase) % 2]!
  if (e.kind === 'serpent') return e.isHead ? SERPENT_HEAD : SERPENT_BODY
  if (e.kind === 'railgun') return RAILGUN
  if (e.kind === 'sweeper') return SWEEPER
  if (e.kind === 'hunter') return HUNTER
  return GUNSHIP
}

function drawEnemy(g: CanvasRenderingContext2D, e: Enemy, now: number): void {
  const rows = enemyRows(e, now)
  const spr = e.flash > 0 ? silhouette(rows, '#ffffff') : sprite(rows)
  const cx = L(e.x)
  const cy = L(e.y)
  const x = cx - Math.floor(spr.width / 2)
  const y = cy - Math.floor(spr.height / 2)
  g.drawImage(spr, x, y)

  // Wall turret rotating barrel + aim telegraph
  if (e.kind === 'turret') {
    const a = e.aimAngle ?? Math.PI
    const bx = cx + Math.cos(a) * 5
    const by = cy + Math.sin(a) * 5
    const telegraph = (e.telegraphT ?? 0) > 0
    line(g, cx, cy, bx, by, telegraph ? '#ffffff' : '#ff8a3d', 2)
    if (telegraph) {
      stage!.emit(Math.round(bx) - 1, Math.round(by) - 1, 3, 3)
      stage!.light(bx, by, 14, '#ffffff', 0.9)
    }
  } else if (e.kind === 'railgun' && (e.railWarnT ?? 0) > 0) {
    // Magnetic Rail Cannon high-voltage lane lock sightline!
    const ly = L(e.railTargetY ?? e.y)
    const blink = Math.floor(now * 28) % 2 === 0
    line(g, cx - 6, ly, 0, ly, blink ? '#ffffff' : CYAN, 1)
    ring(g, cx - 6, ly, Math.max(2, Math.round(5 * (1 - (e.railWarnT ?? 0) / 0.65))), GOLD)
    stage!.light(cx - 6, ly, 18, CYAN, 0.9)
  } else if (e.kind === 'sweeper') {
    // Laser Sweeper telegraph & sweeping emerald plasma beam!
    const a = e.sweepAngle ?? Math.PI
    const len = Math.max(20, L(175))
    const ex = cx + Math.cos(a) * len
    const ey = cy + Math.sin(a) * len
    if ((e.sweepWarnT ?? 0) > 0) {
      const blink = Math.floor(now * 24) % 2 === 0
      line(g, cx, cy, ex, ey, blink ? '#ffffff' : '#b6ff4a', 1)
      stage!.light(cx, cy, 16, '#b6ff4a', 0.85)
    } else if ((e.sweepActiveT ?? 0) > 0) {
      line(g, cx, cy, ex, ey, '#3fd8b0', 3)
      line(g, cx, cy, ex, ey, '#ffffff', 1)
      stage!.light(cx + Math.cos(a) * len * 0.5, cy + Math.sin(a) * len * 0.5, 24, '#3fd8b0', 0.9)
    }
  }
  const lightCol = e.kind === 'pow' ? GOLD
    : e.kind === 'shielder' || e.kind === 'railgun' ? CYAN
      : e.kind === 'sweeper' ? '#3fd8b0'
        : e.kind === 'hunter' ? '#ff3b5c'
          : ORANGE
  stage!.light(cx, cy, Math.max(8, (e.size / stage!.k) * 1.6), lightCol, e.kind === 'pow' ? 0.85 : 0.55)
}

function drawLaserGates(g: CanvasRenderingContext2D, now: number): void {
  for (const gate of game.gates) {
    const lx = L(gate.x)
    const cy = Math.round(ceilYAt(game, gate.x) / stage!.k)
    const fy = Math.round(floorYAt(game, gate.x) / stage!.k)
    // Emitters anchored on ceiling and floor
    g.fillStyle = '#0b0616'
    g.fillRect(lx - 3, cy - 2, 7, 4)
    g.fillRect(lx - 3, fy - 2, 7, 4)
    const capCol = gate.state === 'active' ? '#ff2fa0' : gate.state === 'warn' ? GOLD : '#5a5285'
    g.fillStyle = capCol
    g.fillRect(lx - 2, cy - 1, 5, 2)
    g.fillRect(lx - 2, fy - 1, 5, 2)
    if (gate.state === 'warn' && Math.floor(now * 20) % 2 === 0) {
      g.fillStyle = GOLD
      g.fillRect(lx, cy + 2, 1, Math.max(1, fy - cy - 4))
    } else if (gate.state === 'active') {
      g.fillStyle = PINK
      g.fillRect(lx - 2, cy + 1, 5, Math.max(1, fy - cy - 2))
      g.fillStyle = '#ffffff'
      g.fillRect(lx, cy + 1, 1, Math.max(1, fy - cy - 2))
      for (let y = cy + 8; y < fy; y += 22) stage!.light(lx, y, 18, PINK, 0.85)
    }
  }
}

// --- Multi-phase Biomechanical Boss Rendering -------------------------------

function bossPartRows(p: BossPart): string[] {
  if (p.kind === 'clawTop') return BOSS_CLAW_TOP
  if (p.kind === 'clawBot') return BOSS_CLAW_BOT
  if (p.kind === 'shield') return BOSS_SHIELD_PLATE
  if (p.kind === 'node') return BOSS_NODE
  if (p.kind === 'pylonTop') return BOSS_PYLON_TOP
  if (p.kind === 'pylonBot') return BOSS_PYLON_BOT
  if (p.kind === 'coolRod') return BOSS_COOL_ROD
  if (p.kind === 'pincerTop') return BOSS_PINCER_TOP
  if (p.kind === 'pincerBot') return BOSS_PINCER_BOT
  return BOSS_TURRET
}

function drawBoss(g: CanvasRenderingContext2D, b: Boss, now: number): void {
  const cx = L(b.x)
  const cy = L(b.y)
  const cr = Math.max(4, L(b.coreR))
  const pulse = 0.65 + 0.35 * Math.sin(b.t * (b.phase >= 2 ? 9 : 5))

  if (b.kind === 'dobkera') {
    // Undulating biomechanical segmented spine tail
    for (let i = b.tail.length - 1; i >= 0; i--) {
      const seg = b.tail[i]!
      const sx = L(seg.x)
      const sy = L(seg.y)
      const rad = Math.max(2, Math.round((14 - i * 1.4) / stage!.k))
      ring(g, sx, sy, rad + 1, '#0b0616')
      for (let r2 = rad; r2 >= 1; r2--) ring(g, sx, sy, r2, r2 > rad - 2 ? '#54259e' : '#ff2fa0')
    }
    // Armored biomechanical carapace jaw
    const br = Math.max(8, L(b.bodyR * 0.72))
    ring(g, cx + 2, cy, br + 2, '#0b0616')
    for (let r2 = br; r2 >= cr + 2; r2--) {
      ring(g, cx + 2, cy, r2, r2 % 3 === 0 ? '#9e1638' : '#3a1a4a')
    }
    // Enraged glowing fissures in Phase 2
    if (b.phase >= 2) {
      line(g, cx + 2, cy - br + 2, cx + 6, cy + br - 2, '#ff3b5c', 1)
    }
  } else if (b.kind === 'dreadnought') {
    // Giant warship armored prow extending toward the right edge
    const hullW = Math.max(24, L(120))
    const hullH = Math.max(20, L(110))
    g.fillStyle = '#0b0616'
    g.fillRect(cx - 12, cy - Math.floor(hullH / 2) - 2, hullW + 4, hullH + 4)
    g.fillStyle = '#2a1f4a'
    g.fillRect(cx - 10, cy - Math.floor(hullH / 2), hullW, hullH)
    g.fillStyle = '#5a5285'
    g.fillRect(cx - 10, cy - Math.floor(hullH / 2), hullW, 3)
    g.fillRect(cx - 10, cy - Math.floor(hullH / 2), 3, hullH)
    // Glowing deck conduits
    g.fillStyle = b.phase >= 2 ? '#ff3b5c' : '#ff8a3d'
    g.fillRect(cx + 4, cy - Math.floor(hullH * 0.25), hullW - 8, 2)
    g.fillRect(cx + 4, cy + Math.floor(hullH * 0.25), hullW - 8, 2)
  } else if (b.kind === 'hydra') {
    // Bio-vein energy tethers to orbiting Shield Nodes
    for (const part of b.parts) {
      if (!part.alive) continue
      line(g, cx, cy, L(part.x), L(part.y), b.phase >= 2 ? '#ff2fa0' : '#3fd8b0', 1)
    }
    const br = Math.max(8, L(b.bodyR * 0.65))
    ring(g, cx, cy, br + 1, '#0b0616')
    for (let r2 = br; r2 >= cr + 1; r2--) {
      ring(g, cx, cy, r2, r2 % 2 === 0 ? '#6d2658' : '#2a0d26')
    }
  } else if (b.kind === 'seraph') {
    // Omega Seraph: wing struts + iconic rotating segmented Aegis Ring!
    for (const part of b.parts) {
      if (!part.alive) continue
      line(g, cx, cy, L(part.x), L(part.y), '#54259e', 3)
      line(g, cx, cy, L(part.x), L(part.y), '#2ff3ff', 1)
    }
    if (b.ring && !b.ring.broken) {
      const R = Math.max(6, L(b.ring.r))
      const sides = 10
      const gapHalf = b.ring.gap / 2
      const inGap = (a: number) => {
        let da = a - b.ring!.angle
        while (da > Math.PI) da -= Math.PI * 2
        while (da < -Math.PI) da += Math.PI * 2
        return Math.abs(da) < gapHalf
      }
      for (const [w, col, rr] of [[5, '#0b0616', R], [2, PINK, R + 1], [2, ORANGE, R - 1], [1, GOLD, R - 2]] as const) {
        for (let i = 0; i < sides; i++) {
          const a0 = b.ring.angle + (Math.PI * 2 / sides) * i
          const a1 = a0 + Math.PI * 2 / sides
          if (inGap(a0) || inGap(a1) || inGap((a0 + a1) / 2)) continue
          line(g, cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr, cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr, col, w)
        }
      }
      for (const sd of [-1, 1]) {
        const a = b.ring.angle + sd * gapHalf
        line(g, cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3), cx + Math.cos(a) * (R + 3), cy + Math.sin(a) * (R + 3), '#ffffff', 1)
      }
    }
  } else if (b.kind === 'hyperion') {
    // S5 Hyperion Core: hexagonal fusion reactor housing + coolant manifolds to 4 Cooling Rods!
    for (const part of b.parts) {
      if (!part.alive) continue
      line(g, cx, cy, L(part.x), L(part.y), '#163042', 4)
      line(g, cx, cy, L(part.x), L(part.y), b.phase >= 2 ? GOLD : '#3fd8b0', 2)
    }
    const br = Math.max(10, L(b.bodyR * 0.72))
    ring(g, cx, cy, br + 2, '#0b0616')
    for (let r2 = br; r2 >= cr + 2; r2--) {
      const col = b.overheated
        ? (r2 % 2 === 0 ? '#ff7a1a' : '#ffd23f')
        : (r2 % 3 === 0 ? '#1f7a6e' : '#163042')
      ring(g, cx, cy, r2, col)
    }
    // Thermal containment arcs when rods are alive; golden meltdown flare when overheated!
    if (!b.overheated) {
      ring(g, cx, cy, br + 3, '#3fd8b0')
    } else if (Math.floor(now * 16) % 2 === 0) {
      ring(g, cx, cy, br + 4, GOLD)
    }
  } else {
    // S6 Archon Leviathan: 3-phase biomechanical dreadnought + detachable Force-jousting pincers!
    for (let i = b.tail.length - 1; i >= 0; i--) {
      const seg = b.tail[i]!
      const sx = L(seg.x)
      const sy = L(seg.y)
      const rad = Math.max(2, Math.round((16 - i * 1.4) / stage!.k))
      ring(g, sx, sy, rad + 1, '#0b0616')
      for (let r2 = rad; r2 >= 1; r2--) ring(g, sx, sy, r2, r2 > rad - 2 ? '#4a1848' : '#ff3b5c')
    }
    // Dreadnought armored ribcage
    const hullW = Math.max(22, L(92))
    const hullH = Math.max(22, L(112))
    g.fillStyle = '#0b0616'
    g.fillRect(cx - 10, cy - Math.floor(hullH / 2) - 2, hullW + 4, hullH + 4)
    g.fillStyle = b.phase >= 3 ? '#3a0e3a' : '#240c30'
    g.fillRect(cx - 8, cy - Math.floor(hullH / 2), hullW, hullH)
    for (let ry = -Math.floor(hullH * 0.36); ry <= Math.floor(hullH * 0.36); ry += 6) {
      g.fillStyle = b.phase >= 3 ? GOLD : b.phase === 2 ? PINK : '#9e1638'
      g.fillRect(cx - 4, cy + ry, hullW - 6, 2)
    }
    // Glowing energy tethers & lunge telegraphs for detachable pincers!
    for (const part of b.parts) {
      if (!part.alive) continue
      const px = L(part.x)
      const py = L(part.y)
      const st = part.joustState ?? 'attached'
      line(g, cx - 4, cy + L(part.oy * 0.45), px, py, st === 'stunned' ? CYAN : st === 'lunge' ? GOLD : '#ff3b5c', st === 'lunge' ? 2 : 1)
      if (st === 'telegraph') {
        const blink = Math.floor(now * 26) % 2 === 0
        line(g, px - 6, py, 0, py, blink ? GOLD : '#ff3b5c', 1)
      } else if (st === 'lunge') {
        line(g, px + 4, py, px + 16, py, GOLD, 2)
      } else if (st === 'stunned') {
        ring(g, px, py, Math.max(4, L(part.r) + 2), Math.floor(now * 24) % 2 === 0 ? '#ffffff' : CYAN)
      }
    }
  }

  // Pulsing Core Eye (flashes solid white on hit!)
  ring(g, cx, cy, cr + 1, '#0b0616')
  const coreOuter = b.flash > 0 ? '#ffffff' : b.phase >= 3 ? PINK : b.phase === 2 ? '#ff3b5c' : '#9e1638'
  const coreInner = b.flash > 0 ? '#ffffff' : b.phase >= 3 ? GOLD : ORANGE
  for (let r2 = cr; r2 >= 1; r2--) ring(g, cx, cy, r2, r2 > cr - 2 ? coreOuter : coreInner)
  const pr = Math.max(1, Math.round(2.5 * pulse))
  g.fillStyle = '#ffffff'
  g.fillRect(cx - pr + 1, cy - pr + 1, pr * 2 - 1, pr * 2 - 1)
  stage!.emit(cx - pr, cy - pr, pr * 2, pr * 2)
  stage!.light(cx, cy, L(b.bodyR) * 1.4, b.phase >= 3 ? PINK : ORANGE, 0.55 + 0.4 * pulse)

  // Destructible Boss Parts
  for (const part of b.parts) {
    if (!part.alive) continue
    const rows = bossPartRows(part)
    const spr = part.flash > 0 ? silhouette(rows, '#ffffff') : sprite(rows)
    const px = L(part.x) - Math.floor(spr.width / 2)
    const py = L(part.y) - Math.floor(spr.height / 2)
    g.drawImage(spr, px, py)
    // Tiny HP bar on damaged destructible parts
    if (part.hp < part.maxHp) {
      const pw = Math.max(8, spr.width)
      g.fillStyle = '#0b0616'
      g.fillRect(px, py - 3, pw, 2)
      g.fillStyle = GOLD
      g.fillRect(px, py - 3, Math.max(1, Math.round(pw * (part.hp / part.maxHp))), 2)
    }
    stage!.light(L(part.x), L(part.y), 14, part.blocksCore ? CYAN : ORANGE, 0.6)
  }

  // Telegraphed Boss Lasers
  for (const l of b.lasers) {
    const lx = L(l.x)
    const ly = L(l.y)
    const ex = lx + Math.cos(l.angle) * stage!.vw
    const ey = ly + Math.sin(l.angle) * stage!.vw
    if (l.warnT > 0) {
      const blink = Math.floor(now * 24) % 2 === 0
      line(g, lx, ly, ex, ey, blink ? '#ffffff' : l.color, 1)
      ring(g, lx, ly, Math.max(2, Math.round(6 * (1 - l.warnT / l.maxWarn))), '#ffffff')
      stage!.light(lx, ly, 20, l.color, 0.9)
    } else {
      const w = Math.max(2, Math.round(l.width / stage!.k))
      line(g, lx, ly, ex, ey, l.color, w)
      line(g, lx, ly, ex, ey, '#ffffff', Math.max(1, Math.floor(w * 0.45)))
      for (let d = 0; d < stage!.vw; d += 36) {
        stage!.light(lx + Math.cos(l.angle) * d, ly + Math.sin(l.angle) * d, 24, l.color, 0.9)
      }
    }
  }
}

// --- Glowing Emissive Pass (after light map) --------------------------------

function drawGlowing(g: CanvasRenderingContext2D, now: number): void {
  // Shockwaves
  for (const sw of shockwaves) {
    g.globalAlpha = Math.max(0, sw.life)
    ring(g, L(sw.x), L(sw.y), L(sw.radius), sw.color)
    if (sw.life > 0.6) ring(g, L(sw.x), L(sw.y), Math.max(1, L(sw.radius) - 1), '#ffffff')
  }
  g.globalAlpha = 1

  // Particles & shards
  for (const p of particles) {
    g.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5))
    if (p.shard) {
      const len = Math.max(1, (p.len ?? 5) / stage!.k)
      const dx = Math.cos(p.rot ?? 0) * len
      const dy = Math.sin(p.rot ?? 0) * len
      line(g, L(p.x) - dx, L(p.y) - dy, L(p.x) + dx, L(p.y) + dy, p.color, 1)
    } else {
      const n = Math.max(1, Math.round(p.size / stage!.k))
      g.fillStyle = p.color
      g.fillRect(L(p.x) - (n >> 1), L(p.y) - (n >> 1), n, n)
    }
  }
  g.globalAlpha = 1

  // Gathering inward charge sparks at ship nose while charging Wave Cannon!
  if (game.ship.alive && !game.gameOver && game.chargeT > 0.12) {
    const frac = chargeFraction(game)
    const tier = currentChargeTier(game)
    const nx = L(game.ship.x) + 7
    const ny = L(game.ship.y)
    const col = tier >= 3 ? GOLD : tier >= 2 ? '#ffffff' : CYAN
    const orbR = Math.max(1, Math.round(1.5 + frac * 3.5))
    ring(g, nx, ny, orbR, col)
    g.fillStyle = '#ffffff'
    g.fillRect(nx, ny, 1, 1)
    for (let k = 0; k < 4 + tier * 2; k++) {
      const a = now * 9 + (Math.PI * 2 / (4 + tier * 2)) * k
      const dist = (1 - ((now * 4 + k * 0.27) % 1)) * (6 + frac * 10)
      g.fillStyle = k % 2 === 0 ? col : '#ffffff'
      g.fillRect(Math.round(nx + Math.cos(a) * dist), Math.round(ny + Math.sin(a) * dist), 1, 1)
    }
  }

  // Enemy shots
  const es = sprite(ENEMY_SHOT)
  for (const eb of game.ebullets) {
    g.drawImage(es, L(eb.x) - 2, L(eb.y) - 2)
  }

  // Player shots (Pulse, Helix, Reflect laser trails, Ground Flame crawlers, Homing Missiles!)
  const missileSpr = sprite(MISSILE_SPRITE)
  for (const b of game.bullets) {
    const x = L(b.x)
    const y = L(b.y)
    if (b.kind === 'reflect' && b.trail && b.trail.length >= 2) {
      for (let t = 1; t < b.trail.length; t++) {
        line(g, L(b.trail[t - 1]!.x), L(b.trail[t - 1]!.y), L(b.trail[t]!.x), L(b.trail[t]!.y), CYAN, 2)
        line(g, L(b.trail[t - 1]!.x), L(b.trail[t - 1]!.y), L(b.trail[t]!.x), L(b.trail[t]!.y), '#ffffff', 1)
      }
    } else if (b.kind === 'helix') {
      g.fillStyle = b.color
      g.fillRect(x - 4, y - 1, 8, 3)
      g.fillStyle = '#ffffff'
      g.fillRect(x - 2, y, 4, 1)
    } else if (b.kind === 'ground') {
      ring(g, x, y, 3, GOLD)
      g.fillStyle = '#ffffff'
      g.fillRect(x - 1, y - 1, 3, 3)
    } else if (b.kind === 'missile') {
      g.drawImage(missileSpr, x - 3, y - 2)
      g.fillStyle = GOLD
      g.fillRect(x - 5, y, 2, 1)
    } else {
      g.fillStyle = b.color
      g.fillRect(x - 2, y, 5, 1)
      g.fillStyle = '#ffffff'
      g.fillRect(x - 1, y, 2, 1)
    }
  }

  // Multi-tier Wave Cannon Beams (+ RESONANCE AMPLIFIER iridescent overdrive!)
  for (const bm of game.beams) {
    g.globalAlpha = Math.min(1, bm.life * 1.4)
    const layers: [number, string, number][] = bm.amplified
      ? [[-24, '#ff8ae0', 2], [-15, GOLD, 2], [-7, CYAN, 2], [0, '#ffffff', 4], [7, CYAN, 2], [15, GOLD, 2], [24, '#ff8ae0', 2]]
      : bm.tier === 3
        ? [[-16, GOLD, 2], [-8, CYAN, 2], [0, '#ffffff', 3], [8, CYAN, 2], [16, GOLD, 2]]
        : bm.tier === 2
          ? [[-10, CYAN, 2], [0, '#ffffff', 3], [10, CYAN, 2]]
          : [[-5, CYAN, 1], [0, '#ffffff', 2], [5, CYAN, 1]]
    const span = bm.amplified ? 165 : bm.tier === 3 ? 135 : bm.tier === 2 ? 115 : 85
    for (const [off, color, wdt] of layers) {
      let px: number | null = null
      let py: number | null = null
      for (let x = -24; x <= span; x += 6) {
        const wy = bm.y + off * 0.44 + Math.sin(x * 0.085 + bm.t * 28) * (bm.width * 0.34)
        const lx = L(bm.x + x)
        const ly = L(wy)
        if (px !== null && py !== null) line(g, px, py, lx, ly, color, wdt)
        px = lx
        py = ly
      }
    }
    if (bm.amplified) {
      for (let k = 0; k < 3; k++) {
        const rx = L(bm.x + k * 42)
        const rr = Math.max(3, Math.round((bm.width * 0.28 + Math.sin(bm.t * 24 + k * 2) * 5) / stage!.k))
        ring(g, rx, L(bm.y), rr, k % 2 === 0 ? '#ff8ae0' : GOLD)
      }
    }
  }
  g.globalAlpha = 1
}

function drawLights(): void {
  for (let i = 0; i < game.bullets.length; i++) {
    const b = game.bullets[i]!
    if (b.kind !== 'pulse' || i % 2 === 0) {
      stage!.light(L(b.x), L(b.y), b.kind === 'ground' ? 14 : b.kind === 'helix' ? 11 : 8, b.color, 0.8)
    }
  }
  for (const eb of game.ebullets) {
    stage!.light(L(eb.x), L(eb.y), 8, eb.color, 0.8)
  }
  for (const bm of game.beams) {
    const rad = (bm.amplified ? 38 : 22) + bm.tier * 12 + game.screenFlash * 18
    const col = bm.amplified ? '#ff8ae0' : bm.tier === 3 ? GOLD : CYAN
    for (let x = -20; x <= (bm.amplified ? 150 : 120); x += 38) {
      stage!.light(L(bm.x + x), L(bm.y), rad, col, Math.min(1, bm.life + game.screenFlash))
    }
  }
  for (const sw of shockwaves) {
    stage!.light(L(sw.x), L(sw.y), Math.max(6, L(sw.radius) * 1.2), sw.color, sw.life * 0.7)
  }
  if (game.ship.alive && !game.gameOver && game.chargeT > 0.1) {
    const frac = chargeFraction(game)
    const tier = currentChargeTier(game)
    stage!.light(L(game.ship.x) + 7, L(game.ship.y), 7 + frac * 20, tier >= 3 ? GOLD : CYAN, 0.45 + frac * 0.55)
  }
}

// --- Upright Screen-Space HUD -----------------------------------------------

function drawHud(now: number): void {
  const h = stage!.hud

  // Pickup crate/crystal labels (always upright)
  for (const p of game.pickups) {
    const spec = PICKUP_SPECS[p.kind]
    const at = hudAt(p.x, p.y)
    hudText(spec.letter, at.x + 1, at.y - 3, '#ffffff', true)
    hudText(spec.short, at.x, at.y + 8, spec.color, true)
  }

  // Rear-ambush edge warnings (`<<`)
  for (const w of game.edgeWarnings) {
    if (Math.floor(now * 16) % 2 === 0) continue
    const at = hudAt(18, w.y)
    hudText('>>', at.x, at.y - 3, '#ff3b5c', true)
  }

  // Floating combat callouts
  for (const c of game.callouts) {
    const rise = c.t * 34
    const p = portrait ? hudAt(c.x + rise, c.y) : hudAt(c.x, c.y - rise)
    if (c.t < c.maxT * 0.78 || Math.floor(c.t * 20) % 2 === 0) {
      hudText(c.text, p.x, p.y - 3, c.color, true)
    }
  }

  if (game.demo || game.gameOver) return

  // Top-left weapon, sub-weapons & compact medal pips (clear of RadioWidget & mobile score row!)
  const x0 = L(16)
  let y0 = stage!.rotated ? L(16) : L(22)
  const f = game.force
  const crystalName = f.crystal ? PICKUP_SPECS[f.crystal].short : 'STD'
  const short3 = f.crystal === 'red' ? 'HLX' : f.crystal === 'blue' ? 'RFL' : f.crystal === 'yellow' ? 'GND' : 'STD'
  const dockTag = f.mode === 'front' ? 'FRT' : f.mode === 'rear' ? 'RER' : 'OUT'
  const fCol = f.crystal ? PICKUP_SPECS[f.crystal].color : CYAN
  const fLabel = stage!.rotated
    ? `F${f.level} ${short3} [${dockTag[0]}]`
    : `POD LV${f.level} ${crystalName} [${dockTag}]`
  hudText(fLabel, x0, y0, fCol)
  if (!stage!.rotated && game.medals.length > 0) {
    const mx0 = x0 + textWidth(fLabel) + 4
    for (let i = 0; i < game.medals.length; i++) {
      const mCol = MEDAL_SPECS[game.medals[i]!].color
      const mx = mx0 + i * 5
      h.fillStyle = '#0b0616'
      h.fillRect(mx, y0 + 1, 4, 4)
      h.fillStyle = mCol
      h.fillRect(mx + 1, y0 + 1, 2, 3)
      h.fillRect(mx, y0 + 2, 4, 1)
    }
  }
  y0 += stage!.rotated ? 8 : 9
  const subs: string[] = []
  if (game.upgrades.missiles) subs.push('MSL')
  if (game.upgrades.rapid) subs.push('RPD')
  if (game.upgrades.quick) subs.push('QCK')
  if (subs.length > 0) hudText(subs.join(' · '), x0, y0, GOLD)
  if (stage!.rotated && game.medals.length > 0) {
    const mx0 = subs.length > 0 ? x0 + textWidth(subs.join(' · ')) + 4 : x0
    for (let i = 0; i < game.medals.length; i++) {
      const mCol = MEDAL_SPECS[game.medals[i]!].color
      const mx = mx0 + i * 5
      h.fillStyle = '#0b0616'
      h.fillRect(mx, y0 + 1, 4, 4)
      h.fillStyle = mCol
      h.fillRect(mx + 1, y0 + 1, 2, 3)
      h.fillRect(mx, y0 + 2, 4, 1)
    }
  }

  // Shared top-center progress / boss bar slot (well below HTML score line on desktop & portrait 375x667!)
  const barY = stage!.rotated ? 46 : 24
  if (game.boss) {
    const b = game.boss
    const bw = Math.min(stage!.hw - 28, 136)
    const bx = Math.floor((stage!.hw - bw) / 2)
    const label = game.mode === 'boss_rush' && !stage!.rotated
      ? `BR ${game.rushBossIndex + 1}/${SECTORS.length} · ${b.name} P${b.phase}`
      : `${b.name} P${b.phase}`
    hudText(label, stage!.hw / 2, barY - 9, b.phase >= 2 ? PINK : ORANGE, true)
    h.fillStyle = '#0b0616'
    h.fillRect(bx - 1, barY - 1, bw + 2, 6)
    h.fillStyle = '#3a1a4a'
    h.fillRect(bx, barY, bw, 4)
    const fillW = Math.max(0, Math.round(bw * (b.hp / b.maxHp)))
    h.fillStyle = b.phase >= 3 ? PINK : b.phase === 2 ? '#ff3b5c' : ORANGE
    h.fillRect(bx, barY, fillW, 4)
  } else if (game.mode === 'campaign') {
    // Crisp 6-Sector Progress Bar (zero HUD clutter!)
    const bw = Math.min(stage!.hw - 36, 108)
    const bx = Math.floor((stage!.hw - bw) / 2)
    const prog = sectorProgress(game)
    h.fillStyle = '#0b0616'
    h.fillRect(bx - 1, barY - 1, bw + 2, 5)
    h.fillStyle = '#241844'
    h.fillRect(bx, barY, bw, 3)
    const fillW = Math.max(0, Math.round(bw * prog))
    h.fillStyle = prog >= 0.99 ? '#ff3b5c' : CYAN
    h.fillRect(bx, barY, fillW, 3)
    // Sector pips below bar (6 crisp dots for S1..S6)
    const nSec = SECTORS.length
    const gapX = Math.floor(bw / (nSec - 1))
    for (let s = 0; s < nSec; s++) {
      const px = bx + (s === nSec - 1 ? bw - 2 : s * gapX)
      h.fillStyle = '#0b0616'
      h.fillRect(px - 1, barY + 4, 4, 3)
      h.fillStyle = s < game.sectorIdx ? GOLD : s === game.sectorIdx ? CYAN : '#4a3d7a'
      h.fillRect(px, barY + 5, 2, 1)
    }
    // Tiny boss marker diamond at right end of bar
    h.fillStyle = game.bossWarningT > 0 && Math.floor(now * 16) % 2 === 0 ? '#ffffff' : ORANGE
    h.fillRect(bx + bw + 3, barY, 3, 3)
  } else {
    // Boss Rush 6-Boss Node Strip between bosses
    const nodeW = 10
    const gap = 4
    const totalW = SECTORS.length * nodeW + (SECTORS.length - 1) * gap
    const bx = Math.floor((stage!.hw - totalW) / 2)
    for (let i = 0; i < SECTORS.length; i++) {
      const nx = bx + i * (nodeW + gap)
      h.fillStyle = '#0b0616'
      h.fillRect(nx - 1, barY - 1, nodeW + 2, 6)
      const col = i < game.rushBossIndex || game.rushCompleted
        ? GOLD
        : i === game.rushBossIndex
          ? (Math.floor(now * 10) % 2 === 0 ? '#ff3b5c' : ORANGE)
          : '#32225a'
      h.fillStyle = col
      h.fillRect(nx, barY, nodeW, 4)
    }
  }

  // Non-intrusive Medal Toast (hidden while paused!)
  if (game.medalToast && !paused.value) {
    const mt = game.medalToast
    if (mt.t < mt.maxT * 0.8 || Math.floor(mt.t * 18) % 2 === 0) {
      hudText(`* ${mt.label} +${mt.bonus}`, stage!.hw / 2, barY + 11, mt.color, true)
    }
  }

  // Sector & Boss Warning Center Banner (hidden while paused so it never collides with PAUSED)
  if (game.banner && !paused.value) {
    const b = game.banner
    const blink = b.color === '#ff3b5c' ? Math.floor(now * 12) % 2 === 0 : true
    if (blink) {
      const cy = Math.floor(stage!.hh * 0.28)
      hudText(b.title, stage!.hw / 2, cy, b.color, true)
      hudText(b.subtitle, stage!.hw / 2, cy + 10, '#f2e9ff', true)
    }
  }

  // Ship-adjacent compact Force & 3-tier Wave Cannon charge meter
  if (!game.ship.alive) return
  const col = game.mult >= 4 ? GOLD : CYAN
  const at = portrait ? hudAt(game.ship.x - 24, game.ship.y - 20) : hudAt(game.ship.x - 22, game.ship.y + 20)
  const sx = at.x
  const sy = at.y
  // Force status pip
  h.fillStyle = '#0b0616'
  h.fillRect(sx, sy, 5, 5)
  h.fillStyle = fCol
  if (f.mode === 'front' || f.mode === 'rear') h.fillRect(sx, sy, 4, 4)
  else { h.fillRect(sx, sy, 4, 1); h.fillRect(sx, sy + 3, 4, 1); h.fillRect(sx, sy, 1, 4); h.fillRect(sx + 3, sy, 1, 4) }

  // 3-tier Wave Cannon segmented charge gauge (9 pips: 3 per tier!)
  const frac = chargeFraction(game)
  const tier = currentChargeTier(game)
  const pips = Math.floor(frac * 9)
  for (let i = 0; i < 9; i++) {
    const gap = Math.floor(i / 3) * 2
    const px = sx + 7 + i * 3 + gap
    h.fillStyle = '#0b0616'
    h.fillRect(px + 1, sy + 1, 2, 4)
    const lit = i < pips
    const pipCol = !lit
      ? '#3a2f70'
      : tier >= 3
        ? (Math.floor(now * 18) % 2 === 0 ? '#ffffff' : GOLD)
        : i >= 6 ? GOLD : i >= 3 ? '#ffffff' : CYAN
    h.fillStyle = pipCol
    h.fillRect(px, sy, 2, 4)
  }
  if (game.mult > 1) hudText(`X${game.mult}`, sx + 40, sy - 2, col)
}

function draw(): void {
  if (!stage) return
  const now = performance.now() / 1000
  buildBackdrop()
  const g = stage.begin()
  drawBackdrop(g, now)
  drawTerrain(g, now)
  drawLaserGates(g, now)

  for (const e of game.enemies) drawEnemy(g, e, now)
  if (game.boss) drawBoss(g, game.boss, now)

  // Pickups (glowing diamond Crystal capsules vs gold utility crates)
  const crateSpr = sprite(CRATE)
  for (const p of game.pickups) {
    const spec = PICKUP_SPECS[p.kind]
    const px = L(p.x) - 5
    const py = L(p.y) - 5
    if (spec.isCrystal) {
      const cs = sprite(CRYSTAL_CAPSULE, { X: spec.color, x: mix(spec.color, '#0b0616', 0.45) })
      g.drawImage(cs, px, py)
      stage.emit(px, py, cs.width, cs.height)
    } else {
      g.drawImage(crateSpr, px, py)
    }
    stage.light(L(p.x), L(p.y), 14, spec.color, 0.85)
  }

  if (game.ship.alive && !game.gameOver) {
    drawShip(now)
    drawForce()
  }

  drawLights()
  drawHud(now)

  const sx = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 8 / stage.k : 0
  const sy = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 8 / stage.k : 0
  const vis = SECTOR_VISUALS[currentSector(game).terrainStyle]
  const ambient = game.demo ? '#6a5f9c' : (game.boss || game.bossWarningT > 0 ? vis.ambientBoss : vis.ambient)
  stage.present({
    ambient,
    shakeX: sx,
    shakeY: sy,
    flash: game.screenFlash > 0.01 ? { color: game.screenFlashColor, a: game.screenFlash } : null,
    afterLight: g2 => drawGlowing(g2, now),
  })
}

function update(nowMs: number): void {
  let dt = (nowMs - lastTime) / 1000
  if (!(dt > 0)) dt = 0.016
  dt = Math.min(dt, 0.05)
  lastTime = nowMs

  // Compute directional input in world axes
  const up = !!(keys['ArrowUp'] || keys['KeyW'])
  const dn = !!(keys['ArrowDown'] || keys['KeyS'])
  const lf = !!(keys['ArrowLeft'] || keys['KeyA'])
  const rt = !!(keys['ArrowRight'] || keys['KeyD'])
  let mx = (rt ? 1 : 0) - (lf ? 1 : 0)
  let my = (dn ? 1 : 0) - (up ? 1 : 0)
  if (portrait) {
    const f = my
    my = mx
    mx = -f
  }

  const firing = keyFire || touchFire
  stepGame(game, dt, {
    mx,
    my,
    touchTarget: touchTarget.active ? { x: touchTarget.x, y: touchTarget.y } : null,
    firing,
  })

  // Charge turbine audio hum while building Wave Cannon energy
  if (game.started && !game.gameOver && firing && game.chargeT > 0.25) {
    rtypeSfx.chargeHum(chargeFraction(game))
  }

  // Advance render-side particles & shockwaves (continues smoothly even during hitstop!)
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= 0.985
    p.vy *= 0.985
    if (p.shard && p.rot !== undefined && p.rotV !== undefined) p.rot += p.rotV * dt
    p.life -= p.decay * dt
    if (p.life <= 0) particles.splice(i, 1)
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i]!
    sw.radius += sw.maxSpeed * dt
    sw.life -= 1.75 * dt
    if (sw.life <= 0) shockwaves.splice(i, 1)
  }

  drainEvents()
  syncHudEmits()
}

function gameLoop(now: number): void {
  if (!gameRunning) return
  if (paused.value) {
    lastTime = now
    draw()
  } else {
    update(now)
    draw()
  }
  animationFrameId = requestAnimationFrame(gameLoop)
}

// ---------------------------------------------------------------- input

function isInteractiveElement(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null
  if (!node || !node.closest) return false
  const tag = node.tagName
  if (tag === 'A' || tag === 'BUTTON' || tag === 'INPUT') return true
  if (node.closest('a, button, .social-links, .flip-container')) return true
  return false
}

function handleKeyDown(e: KeyboardEvent): void {
  if (handleMenuKey(e)) return
  if (e.code === 'Escape') return
  if (e.code === 'KeyP' && !e.repeat) {
    if (game.started && !game.gameOver) {
      e.preventDefault()
      togglePause()
    }
    return
  }
  keys[e.code] = true
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat && !paused.value) {
      keyFire = true
      if (fireOnce(game)) drainEvents()
    }
    return
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat) doToggleForce()
    return
  }
  if (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyX') {
    if (!e.repeat) doFlipForce()
    return
  }
  if (!game.started || (game.gameOver && game.deathEmitted)) {
    if (!e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) resetGame()
  }
}

function handleKeyUp(e: KeyboardEvent): void {
  keys[e.code] = false
  if (e.code === 'Space') keyFire = false
}

function handleResize(): void {
  setupCanvas()
}

function setTouchTarget(cx: number, cy: number): void {
  if (portrait) {
    const w = toWorld(cx, cy)
    touchTarget.x = w.x + TOUCH_AHEAD
    touchTarget.y = w.y
  } else {
    touchTarget.x = cx + TOUCH_X_OFFSET
    touchTarget.y = cy + TOUCH_Y_OFFSET
  }
}

function handleTouchStart(e: TouchEvent): void {
  if (isInteractiveElement(e.target)) return
  const t = e.changedTouches[0]
  if (!t) return
  if (primaryTouchId === null) {
    tapStartX = t.clientX
    tapStartY = t.clientY
    tapStartTime = performance.now()
  }
  if (!game.started || game.gameOver) return
  if (primaryTouchId === null) {
    primaryTouchId = t.identifier
    touchFire = true
    setTouchTarget(t.clientX, t.clientY)
    touchTarget.active = true
    if (!paused.value && fireOnce(game)) drainEvents()
  }
}

function handleTouchMove(e: TouchEvent): void {
  if (primaryTouchId === null) return
  if (isInteractiveElement(e.target)) return
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i]!
    if (t.identifier === primaryTouchId) {
      e.preventDefault()
      setTouchTarget(t.clientX, t.clientY)
      break
    }
  }
}

function handleTouchEnd(e: TouchEvent): void {
  if (isInteractiveElement(e.target)) return
  let releasedPrimary: Touch | null = null
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i]!
    if (primaryTouchId === null || t.identifier === primaryTouchId) {
      releasedPrimary = t
      break
    }
  }
  if (!releasedPrimary) return
  const isTap = Math.hypot(releasedPrimary.clientX - tapStartX, releasedPrimary.clientY - tapStartY) < 15
    && performance.now() - tapStartTime < 400
  if (!game.started || game.gameOver) {
    if (isTap && !menu && (!game.gameOver || game.deathEmitted)) resetGame()
  } else if (isTap) {
    const now = performance.now()
    if (now - lastTapTime < 350) doToggleForce()
    lastTapTime = now
  }
  primaryTouchId = null
  touchFire = false
  touchTarget.active = false
}

onMounted(() => {
  setupCanvas()
  enterDemo()
  gameRunning = true
  lastTime = performance.now()
  animationFrameId = requestAnimationFrame(gameLoop)

  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('resize', handleResize)
  window.addEventListener('touchstart', handleTouchStart, { passive: false })
  window.addEventListener('touchmove', handleTouchMove, { passive: false })
  window.addEventListener('touchend', handleTouchEnd)
  window.addEventListener('touchcancel', handleTouchEnd)
})

defineExpose({ choose })

onBeforeUnmount(() => {
  gameRunning = false
  sound.music.stop()
  if (animationFrameId) cancelAnimationFrame(animationFrameId)
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('touchstart', handleTouchStart)
  window.removeEventListener('touchmove', handleTouchMove)
  window.removeEventListener('touchend', handleTouchEnd)
  window.removeEventListener('touchcancel', handleTouchEnd)
})
</script>

<style scoped>
/* Full-viewport playfield behind the landing overlay. */
.rtype-canvas {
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
