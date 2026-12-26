<template>
  <canvas ref="canvas" class="breakout-canvas"></canvas>
  <EscHold :is-active="escActive" :paused="paused" :show-paused="false" @tap="togglePause" @hold="quitToGameOver" />
</template>

<script setup>
import EscHold from '../base/EscHold.vue'
/**
 * SPACE PADDLE — THE ODYSSEY (Legend Edition). The rules are in ./engine.ts
 * (pure, tested in tests/breakout-engine.test.mjs); the look is in ./pixel.ts
 * on Neon Shrine's pixel stage; procedural SFX live in ./audio.ts. This file
 * is the glue: canvas, loop, hitstop, particles/lightning/medal stamps/popups,
 * input, sound, and the events and HUD/stats state it reports up to Landing.vue.
 *
 * Full-viewport canvas behind the landing card. Before the run starts the AI
 * demo plays itself (curving, parrying, and chaining bricks live behind the
 * title screen). `togglePause`, `quitToGameOver`, and `startNow` are exposed
 * for the touch pause button, pause card, and start CTA.
 */
const props = defineProps({
  mode: { type: String, default: 'odyssey' },
  dailyKey: { type: String, default: '' },
})

const emit = defineEmits(['score', 'death', 'restart', 'started', 'lives', 'level', 'paused', 'hud', 'cycle-mode', 'daily-info'])

import { createPixelStage } from '../base/pixel/stage'
import { drawBigText, bigTextWidth, drawText, textWidth, wrapText } from '../base/pixel/sprites'
import {
  boltCanvas, bossCanvas, brickCanvas, bumperCanvas, capsuleCanvas,
  createOdyssey, drawAimLine, drawLightning, drawMedalStamp, hazardCanvas,
  mirrorCanvas, orbCanvas, paddleCanvas, planetCanvas, portalCanvas, ring,
} from './pixel'
import {
  POWER_INFO, RUSH_BOSSES, SYNERGY_INFO, createGame, startDemo, startRun,
  stepGame, resize, setPaddleX, triggerAction, quitRun, isOpen, mulberry32,
  sectorFor, comboMultiplier, hasSynergy, isPlasmaBall, isOverdriveBall,
  osloDateKey, dailySpec,
} from './engine'
import { odysseyAudio } from './audio'
import { safeBottom } from '../base/safeBottom'
import { useSound } from '~/composables/useSound'

const sound = useSound()

const canvas = ref(null)
let animationFrameId = null
let gameRunning = false
let W = 0
let H = 0
let dpr = 1
let stage = null // Neon Shrine's pixel stage (themes/base/pixel/stage.ts)
const odyssey = createOdyssey() // synthwave cosmic backdrops (./pixel.ts)
let game = null // the rules (./engine.ts)

let flare = 0 // sun & horizon brighten on impacts, chains, and Fever
let hitstop = 0 // micro freeze-frames on big hits (skipped in demo/reduced-motion)
let screenFlash = { color: '#ffffff', a: 0 }
let particles = []
let shockwaves = []
let voltArcs = []
let warpStreaks = []
let popups = []
let stamps = []
let deathFlash = 0 // red edge flash after a lost life, ~0.4 s decay
let deathEmitted = false
let shake = 0
let paddleFlash = 0
let paddleRecoil = 0 // positive = pushed down on impact, negative = lunged up on Kinetic Pulse
let animSec = 0 // visual clock that freezes cleanly while paused
let keys = {}
let lastTime = 0
let reportedScore = -1
let reportedLives = -1
let reportedLevel = -1
let reportedHudKey = ''
let reducedMotion = false
// Esc tap pauses (EscHold owns Escape); a 3 s hold quits into game over. P pauses too.
const paused = ref(false)

const CYAN = '#2ff3ff'
const PINK = '#ff2fa0'
const GOLD = '#ffd23f'
const ORANGE = '#ff5e3a'
const TEAL = '#3fd8b0'
const INK = '#0b0616'

// ---------------------------------------------------------------- run control

function playing() {
  return !!game && !game.demo && !game.over
}

/** True only when starting/restarting cannot skip the 0.9 s death/submitScore emit. */
function canStart() {
  return !!game && (game.demo || (game.over && deathEmitted))
}

function inRun() {
  return !!game && !game.demo
}

function activePaletteIndex(g) {
  if (g.mode === 'rush') {
    const idx = Math.min(Math.max(0, g.level - 1), RUSH_BOSSES.length - 1)
    return RUSH_BOSSES[idx].sectorIdx
  }
  if (g.mode === 'daily') {
    return g.dailyInfo?.sectorIdx ?? 0
  }
  return sectorFor(g.level).index
}

function clearFx() {
  particles = []
  shockwaves = []
  voltArcs = []
  warpStreaks = []
  popups = []
  stamps = []
  hitstop = 0
  screenFlash = { color: '#ffffff', a: 0 }
  deathEmitted = false
  deathFlash = 0
  shake = 0
  paddleFlash = 0
  paddleRecoil = 0
}

function resolveDailyKey() {
  return props.dailyKey || osloDateKey()
}

function startAttract() {
  game = game || createGame({ W, H, bandBottom: safeBottom(), rng: mulberry32((Math.random() * 2 ** 32) >>> 0) })
  startDemo(game, { mode: props.mode, dateKey: resolveDailyKey() })
  odyssey.setSector(activePaletteIndex(game))
  clearFx()
  paused.value = false
  keys = {}
}

function resetGame() {
  if (!canvas.value || !game) return
  const dk = props.mode === 'daily' ? osloDateKey() : resolveDailyKey()
  if (props.mode === 'daily' && dk !== props.dailyKey) {
    const ds = dailySpec(dk)
    emit('daily-info', { dateKey: dk, codename: ds.codename, anomalyLabel: ds.anomalyLabel })
  }
  startRun(game, { mode: props.mode, dateKey: dk })
  game.events.length = 0
  odyssey.setSector(activePaletteIndex(game))
  clearFx()
  paused.value = false
  keys = {}
  sound.unlock()
  sound.sfx.uiStart()
  sound.music.start('breakout')
  emit('restart')
  emit('started')
  reportedScore = -1
  reportedLives = -1
  reportedLevel = -1
  reportedHudKey = ''
  reportAll()
}

function startNow() {
  if (canStart()) resetGame()
}

watch(
  () => props.mode,
  () => {
    if (game && game.demo) startAttract()
  },
)
watch(
  () => props.dailyKey,
  (next, prev) => {
    if (next && next !== prev && props.mode === 'daily' && game && game.demo) startAttract()
  },
)

// ---------------------------------------------------------------- setup

function setupCanvas() {
  const c = canvas.value
  if (!c) return
  dpr = window.devicePixelRatio || 1
  W = c.offsetWidth
  H = c.offsetHeight
  if (!stage) stage = createPixelStage(c)
  stage.resize(W, H, dpr, W < 600 ? 128 : 360, 225)
  const band = safeBottom()
  if (!game) {
    game = createGame({ W, H, bandBottom: band, rng: mulberry32((Math.random() * 2 ** 32) >>> 0) })
  } else {
    resize(game, W, H, band)
  }
  odyssey.setSector(activePaletteIndex(game))
  odyssey.layout(stage.vw, stage.vh, L(H * 0.62))
}

/** CSS px → logical px. */
function L(v) {
  return Math.round(v / stage.k)
}

// ---------------------------------------------------------------- effects

function spawnParticles(x, y, color, count = 10, spread = 220) {
  const cap = 170
  if (particles.length > cap) particles.splice(0, particles.length - cap)
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2
    const s = 40 + Math.random() * spread
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 1,
      decay: 1.5 + Math.random() * 1.8,
      size: 2 + Math.random() * 3,
      color,
    })
  }
}

function triggerShockwave(x, y, color = PINK, maxR = 260) {
  if (shockwaves.length > 24) shockwaves.shift()
  shockwaves.push({ x, y, radius: 6, life: 1, color, speed: Math.max(300, maxR * 1.8) })
}

function addPopup(x, y, text, color = '#ffffff') {
  if (!inRun()) return
  if (popups.length >= 20) popups.shift()
  popups.push({ x, y, text, color, life: 1, vy: -38 })
}

function addMedalStamp(x, y, label, points, color) {
  if (!inRun()) return
  if (stamps.length >= 5) stamps.shift()
  // Stagger vertically if another stamp is already near this y so plaques stay crisp.
  let sy = Math.max(H * 0.24, Math.min(H * 0.62, y))
  for (const prev of stamps) {
    if (Math.abs(prev.y - sy) < 62) sy = Math.max(H * 0.2, sy - 64)
  }
  stamps.push({ x: Math.max(W * 0.22, Math.min(W * 0.78, x)), y: sy, label, points, color, life: 1.85, maxLife: 1.85 })
}

function addHitstop(sec) {
  if (reducedMotion || !inRun()) return
  hitstop = Math.min(0.12, Math.max(hitstop, sec))
}

function flashScreen(color, a) {
  if (reducedMotion || !inRun()) return
  if (a > screenFlash.a) screenFlash = { color, a }
}

/** Turn the rules' events into sound, hitstop, particles, medal stamps, popups and HUD updates. */
function handleEvents() {
  const ev = game.events.splice(0)
  for (const e of ev) {
    const live = inRun()
    switch (e.type) {
      case 'launch':
        if (live) {
          odysseyAudio.launch(!!e.chrono)
          if (e.chrono) addPopup(game.paddle.x, game.paddle.y - 16, 'CHRONO SHOT!', '#9a4ff0')
        }
        break
      case 'wall':
        if (live) odysseyAudio.wall()
        break
      case 'bumper':
        flare = Math.max(flare, 0.55)
        triggerShockwave(e.x, e.y, CYAN, 130)
        spawnParticles(e.x, e.y, GOLD, 10, 190)
        if (live) odysseyAudio.bumper()
        break
      case 'mirror':
        flare = Math.max(flare, 0.65)
        triggerShockwave(e.x, e.y, '#ff8ae0', 150)
        spawnParticles(e.x, e.y, CYAN, 12, 210)
        spawnParticles(e.x, e.y, PINK, 6, 170)
        if (live) {
          addPopup(e.x, e.y - 10, 'PRISM BANK!', '#ff8ae0')
          odysseyAudio.mirror()
        }
        break
      case 'medal':
        flare = Math.max(flare, 1.1)
        shake = Math.max(shake, 0.45)
        flashScreen(e.color, 0.14)
        triggerShockwave(e.x, e.y, e.color, 220)
        spawnParticles(e.x, e.y, e.color, 22, 270)
        spawnParticles(e.x, e.y, GOLD, 10, 220)
        addMedalStamp(e.x, e.y, e.label, e.points, e.color)
        if (live) odysseyAudio.medal()
        break
      case 'paddle':
        paddleFlash = 1
        paddleRecoil = 3.5
        flare = Math.max(flare, 0.5)
        if (live) odysseyAudio.paddle(e.spin)
        triggerShockwave(e.x, e.y, Math.abs(e.spin) >= 0.45 ? PINK : CYAN, 140)
        break
      case 'spin':
        spawnParticles(e.x, e.y, PINK, 10, 180)
        addPopup(e.x, e.y - 14, 'CURVE!', PINK)
        break
      case 'catch':
        paddleFlash = 0.8
        paddleRecoil = 2
        spawnParticles(e.x, e.y, TEAL, 8, 130)
        if (live) odysseyAudio.catchBall()
        break
      case 'pulse':
        paddleFlash = 1
        paddleRecoil = -4.5
        triggerShockwave(e.x, e.y, CYAN, 170)
        if (live) odysseyAudio.pulse()
        break
      case 'parry':
        paddleFlash = 1.2
        paddleRecoil = -5
        flare = Math.max(flare, 1.1)
        shake = Math.max(shake, 0.75)
        addHitstop(0.042)
        flashScreen(GOLD, 0.16)
        triggerShockwave(e.x, e.y, GOLD, 220)
        spawnParticles(e.x, e.y, GOLD, 18, 260)
        addPopup(e.x, e.y - 18, e.kind === 'hazard' ? 'COUNTER!' : 'PARRY!', GOLD)
        if (live) odysseyAudio.parry(e.kind === 'hazard')
        break
      case 'shield':
        triggerShockwave(e.x, e.y, e.aegis ? GOLD : POWER_INFO.shield.color, 210)
        spawnParticles(e.x, e.y, e.aegis ? GOLD : POWER_INFO.shield.color, 16, 220)
        if (e.aegis) addPopup(e.x, e.y - 14, 'AEGIS SALVO!', GOLD)
        if (live) odysseyAudio.shield(!!e.aegis)
        break
      case 'solid':
        triggerShockwave(e.x, e.y, CYAN, 90)
        if (live) odysseyAudio.solid()
        break
      case 'brick':
        flare = Math.max(flare, 0.35)
        spawnParticles(e.x, e.y, e.color, 5, 130)
        if (live) odysseyAudio.brickHit(e.hpLeft)
        break
      case 'break':
        flare = Math.max(flare, 0.45)
        spawnParticles(e.x, e.y, e.color, e.kind === 'vault' ? 18 : 10, e.kind === 'vault' ? 240 : 210)
        triggerShockwave(e.x, e.y, e.kind === 'vault' ? GOLD : e.color, 130)
        if (e.mult >= 2 || e.kind === 'vault') {
          addPopup(e.x, e.y - 4, `+${e.points}`, e.mult >= 4 ? GOLD : e.color)
        }
        if (live) odysseyAudio.brickBreak(e.combo, game.feverTimer > 0)
        break
      case 'nova':
        flare = Math.max(flare, 1.0)
        shake = Math.max(shake, 0.65 + Math.min(0.4, e.chain * 0.12))
        addHitstop(0.026)
        flashScreen(ORANGE, 0.14)
        triggerShockwave(e.x, e.y, GOLD, e.radius * 2.2)
        triggerShockwave(e.x, e.y, ORANGE, e.radius * 1.5)
        spawnParticles(e.x, e.y, ORANGE, 20, 290)
        spawnParticles(e.x, e.y, GOLD, 10, 200)
        addPopup(e.x, e.y - 8, e.chain > 0 ? `CHAIN x${e.chain + 1}!` : 'NOVA!', GOLD)
        if (live) odysseyAudio.nova(e.chain)
        break
      case 'volt':
        flare = Math.max(flare, 0.9)
        shake = Math.max(shake, 0.5)
        addHitstop(0.022)
        voltArcs.push({ y: e.y, life: 1, seed: Math.random() * 100 })
        spawnParticles(e.x, e.y, CYAN, 16, 240)
        addPopup(e.x, e.y - 8, 'VOLT ZAP!', CYAN)
        if (live) odysseyAudio.volt(e.chain)
        break
      case 'prism':
        flare = Math.max(flare, 0.85)
        addHitstop(0.022)
        triggerShockwave(e.x, e.y, '#ff8ae0', 190)
        spawnParticles(e.x, e.y, '#ff8ae0', 16, 250)
        spawnParticles(e.x, e.y, CYAN, 8, 220)
        addPopup(e.x, e.y - 8, e.split ? 'PRISM SPLIT!' : 'OVERCHARGE!', '#ff8ae0')
        if (live) odysseyAudio.prism()
        break
      case 'warp':
        warpStreaks.push({ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, life: 1 })
        triggerShockwave(e.x1, e.y1, CYAN, 120)
        triggerShockwave(e.x2, e.y2, PINK, 140)
        spawnParticles(e.x2, e.y2, CYAN, 12, 180)
        addPopup(e.x2, e.y2 - 10, 'WARP!', CYAN)
        if (live) odysseyAudio.warp()
        break
      case 'slingshot':
        flare = Math.max(flare, 0.7)
        triggerShockwave(e.x, e.y, TEAL, 160)
        spawnParticles(e.x, e.y, GOLD, 12, 200)
        addPopup(e.x, e.y - 10, `SLINGSHOT +${e.points}`, TEAL)
        if (live) odysseyAudio.slingshot()
        break
      case 'powerup': {
        const info = POWER_INFO[e.power]
        spawnParticles(game.paddle.x, game.paddle.y, info.color, 16, 180)
        paddleFlash = 1
        addPopup(game.paddle.x, game.paddle.y - 16, info.name, info.color)
        if (live) odysseyAudio.powerup(e.power === 'life')
        break
      }
      case 'synergy': {
        const sinfo = SYNERGY_INFO[e.id]
        flare = Math.max(flare, 1.2)
        shake = Math.max(shake, 0.55)
        flashScreen(sinfo.color, 0.16)
        triggerShockwave(e.x, e.y, sinfo.color, 260)
        spawnParticles(e.x, e.y, sinfo.color, 24, 280)
        addPopup(e.x, e.y - 26, `${sinfo.name}!`, sinfo.color)
        if (live) odysseyAudio.synergy()
        break
      }
      case 'fever':
        if (e.active) {
          flare = 1.5
          shake = Math.max(shake, 0.7)
          addHitstop(0.048)
          flashScreen(GOLD, 0.22)
          triggerShockwave(W / 2, H * 0.55, GOLD, 360)
          addPopup(W / 2, H * 0.48, 'ODYSSEY FEVER x2!', GOLD)
          if (live) odysseyAudio.feverStart()
        }
        break
      case 'laser':
        if (live) odysseyAudio.laser(!!e.heavy)
        break
      case 'bosstelegraph':
        triggerShockwave(e.x, e.y, '#ff3b5c', 160)
        if (live) odysseyAudio.bossTelegraph()
        break
      case 'bosshit':
        flare = Math.max(flare, 0.8)
        shake = Math.max(shake, e.wing ? 0.35 : 0.65)
        if (!e.wing) addHitstop(0.025)
        spawnParticles(e.x, e.y, e.wing ? CYAN : GOLD, e.wing ? 10 : 18, 250)
        triggerShockwave(e.x, e.y, e.wing ? CYAN : ORANGE, 160)
        addPopup(e.x, e.y + 14, e.wing ? 'ARMOR!' : `-${e.dmg}`, e.wing ? CYAN : GOLD)
        if (live) odysseyAudio.bossHit(e.wing)
        break
      case 'corebreach':
        flare = 1.4
        shake = 1.0
        addHitstop(0.065)
        flashScreen(PINK, 0.22)
        triggerShockwave(e.x, e.y, PINK, 280)
        spawnParticles(e.x, e.y, GOLD, 26, 300)
        addPopup(e.x, e.y + 18, 'CORE BREACH!', PINK)
        if (live) odysseyAudio.coreBreach()
        break
      case 'bossphase':
        flare = 1.3
        shake = 1.0
        addHitstop(0.065)
        flashScreen('#ff3b5c', 0.2)
        triggerShockwave(e.x, e.y, '#ff3b5c', 320)
        spawnParticles(e.x, e.y, GOLD, 28, 300)
        addPopup(e.x, e.y + 20, `PHASE ${e.phase}!`, '#ff3b5c')
        if (live) odysseyAudio.bossPhase()
        break
      case 'bossdefeat':
        flare = 2.0
        shake = 1.4
        addHitstop(0.11)
        flashScreen('#ffffff', 0.32)
        triggerShockwave(e.x, e.y, GOLD, 420)
        triggerShockwave(e.x, e.y, PINK, 300)
        spawnParticles(e.x, e.y, GOLD, 44, 360)
        spawnParticles(e.x, e.y, PINK, 30, 320)
        addPopup(e.x, e.y, `BOSS DOWN +${e.bonus}!`, GOLD)
        if (live) odysseyAudio.bossDefeat()
        break
      case 'rushvictory':
        flare = 2.0
        flashScreen(GOLD, 0.28)
        triggerShockwave(W / 2, H * 0.45, GOLD, 440)
        spawnParticles(W / 2, H * 0.45, GOLD, 48, 380)
        spawnParticles(W / 2, H * 0.45, CYAN, 32, 340)
        addMedalStamp(W / 2, H * 0.42, 'RUSH CLEAR!', e.bonus + e.livesBonus, GOLD)
        if (live) odysseyAudio.rushVictory()
        break
      case 'jolt':
        shake = Math.max(shake, 0.7)
        deathFlash = Math.max(deathFlash, 0.65)
        spawnParticles(e.x, e.y, '#ff3b5c', 16, 220)
        addPopup(e.x, e.y - 16, 'JOLTED!', '#ff3b5c')
        if (live) odysseyAudio.jolt()
        break
      case 'lost':
        if (live) {
          deathFlash = 1
          sound.sfx.lifeLost()
        }
        shake = 1
        triggerShockwave(e.x, e.y, CYAN, 220)
        spawnParticles(e.x, e.y, '#ffffff', 24, 280)
        break
      case 'gameover':
        shake = 1
        if (!e.victory) deathFlash = 1
        triggerShockwave(e.x, e.y, e.victory ? GOLD : CYAN, 280)
        spawnParticles(e.x, e.y, e.victory ? GOLD : CYAN, 40, 320)
        spawnParticles(e.x, e.y, '#ffffff', 12, 120)
        if (live) {
          if (!e.victory) sound.sfx.gameOver()
          sound.music.stop()
        }
        break
      case 'levelclear':
        odyssey.setSector(activePaletteIndex(game))
        flare = 1.5
        flashScreen(e.sector.accent, 0.16)
        spawnParticles(W / 2, H / 2, e.sector.accent, 34, 320)
        sound.sfx.levelClear()
        break
      case 'death':
        if (!deathEmitted) {
          reportAll()
          deathEmitted = true
          emit('death')
        }
        break
    }
  }
}

/** The HUD's numbers, run stats, and compact meter state, sent up only when values change. */
function reportAll() {
  if (game.score !== reportedScore) { reportedScore = game.score; emit('score', game.score) }
  if (game.lives !== reportedLives) { reportedLives = game.lives; emit('lives', game.lives) }
  if (game.level !== reportedLevel) { reportedLevel = game.level; emit('level', game.level) }

  const sec = sectorFor(game.level)
  const feverActive = game.feverTimer > 0
  const mult = comboMultiplier(game.combo, feverActive)
  const feverPct = Math.round(game.fever / 2) * 2
  const powers = []
  for (const k of ['expand', 'laser', 'warp', 'catch', 'plasma']) {
    const rem = game.timers[k]
    if (rem > 0) {
      const info = POWER_INFO[k]
      powers.push({ id: k, label: info.label, name: info.name, color: info.color, sec: Math.ceil(rem) })
    }
  }
  if (game.shield) {
    powers.push({ id: 'shield', label: POWER_INFO.shield.label, name: 'SHIELD', color: POWER_INFO.shield.color, sec: 0 })
  }
  const synergies = game.synergies.map(id => ({ id, name: SYNERGY_INFO[id].name, color: SYNERGY_INFO[id].color }))

  let stageBadge = `S${sec.stage}`
  let sectorName = sec.stageName
  let sectorAccent = sec.accent
  if (game.mode === 'rush') {
    const idx = Math.min(Math.max(0, game.level - 1), RUSH_BOSSES.length - 1)
    const r = RUSH_BOSSES[idx]
    stageBadge = `B${idx + 1}/3`
    sectorName = r.name
    sectorAccent = r.accent
  } else if (game.mode === 'daily') {
    stageBadge = `D${game.level}`
    sectorName = game.dailyInfo?.codename ?? 'DAILY SECTOR'
    sectorAccent = CYAN
  }

  const st = game.stats
  const key = `${game.mode}:${stageBadge}:${sectorName}:${sec.loop}:${game.combo}:${mult}:${game.maxCombo}:${feverPct}:${feverActive ? 1 : 0}:${powers.map(p => `${p.id}${p.sec}`).join(',')}:${synergies.map(s => s.id).join(',')}:${game.boss ? 1 : 0}:${game.victory ? 1 : 0}:${st.bricksBroken}:${st.parries}:${st.medals}:${st.bossesDefeated}`
  if (key !== reportedHudKey) {
    reportedHudKey = key
    emit('hud', {
      mode: game.mode,
      stageBadge,
      sectorNum: sec.stage,
      sectorName,
      sectorAccent,
      loop: sec.loop,
      combo: game.combo,
      mult,
      maxCombo: game.maxCombo,
      fever: feverPct,
      feverActive,
      powers,
      synergies,
      bossActive: !!game.boss,
      victory: game.victory,
      stats: {
        bricksBroken: st.bricksBroken,
        parries: st.parries,
        medals: st.medals,
        sectorsCleared: st.sectorsCleared,
        bossesDefeated: st.bossesDefeated,
        maxCombo: st.maxCombo,
        synergiesTriggered: st.synergiesTriggered,
      },
    })
  }
}

// ---------------------------------------------------------------- pause and quit

function escActive() {
  return playing()
}

function togglePause() {
  if (!playing()) return
  paused.value = !paused.value
  keys = {}
  if (paused.value) sound.music.stop(false)
  else sound.music.start('breakout')
  emit('paused', paused.value)
}

// A 3 s Escape hold (or pause card QUIT) cancels the run: the same game over as losing the last life.
function quitToGameOver() {
  if (!playing()) return
  const wasPaused = paused.value
  paused.value = false
  if (wasPaused) emit('paused', false)
  keys = {}
  quitRun(game)
  handleEvents()
  reportAll()
}

// ---------------------------------------------------------------- update

function update(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05) || 0
  lastTime = now
  animSec += dt

  flare = Math.max(0, flare - dt * 2.3)
  shake = Math.max(0, shake - 2.8 * dt)
  deathFlash = Math.max(0, deathFlash - dt / 0.4)
  paddleFlash = Math.max(0, paddleFlash - 4.2 * dt)
  paddleRecoil *= Math.max(0, 1 - 16 * dt)
  if (screenFlash.a > 0) screenFlash.a = Math.max(0, screenFlash.a - dt * 1.8)

  if (hitstop > 0) {
    hitstop = Math.max(0, hitstop - dt)
    return
  }

  const input = game.demo || game.over
    ? {}
    : { left: !!(keys.ArrowLeft || keys.KeyA), right: !!(keys.ArrowRight || keys.KeyD) }
  stepGame(game, dt, input)
  handleEvents()
  reportAll()

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vy += 300 * dt
    p.vx *= 0.99
    p.life -= p.decay * dt
    if (p.life <= 0) particles.splice(i, 1)
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i]
    sw.radius += sw.speed * dt
    sw.life -= 1.8 * dt
    if (sw.life <= 0) shockwaves.splice(i, 1)
  }
  for (let i = voltArcs.length - 1; i >= 0; i--) {
    voltArcs[i].life -= 4.2 * dt
    if (voltArcs[i].life <= 0) voltArcs.splice(i, 1)
  }
  for (let i = warpStreaks.length - 1; i >= 0; i--) {
    warpStreaks[i].life -= 3.5 * dt
    if (warpStreaks[i].life <= 0) warpStreaks.splice(i, 1)
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i]
    pop.y += pop.vy * dt
    pop.vy *= 0.94
    pop.life -= 1.15 * dt
    if (pop.life <= 0) popups.splice(i, 1)
  }
  for (let i = stamps.length - 1; i >= 0; i--) {
    const st = stamps[i]
    st.y -= 14 * dt
    st.life -= dt
    if (st.life <= 0) stamps.splice(i, 1)
  }
}

// ---------------------------------------------------------------- draw

function drawBricks(g) {
  for (const b of game.bricks) {
    const x0 = L(b.x)
    const y0 = L(b.y)
    const w = L(b.x + b.w) - x0
    const h = L(b.y + b.h) - y0
    const pulse = b.kind === 'pulse'
    const open = !pulse || isOpen(b, game.t)
    const img = brickCanvas(w, h, b.kind, b.color, b.maxHp - b.hp, open)
    g.drawImage(img, x0, y0)
    if (b.flash > 0.05) {
      g.globalAlpha = Math.min(1, b.flash)
      g.fillStyle = '#ffffff'
      g.fillRect(x0 + 1, y0 + 1, Math.max(1, w - 2), Math.max(1, h - 2))
      g.globalAlpha = 1
    }
    if (open) {
      const bright = b.kind === 'nova' || b.kind === 'volt' || b.kind === 'prism' || b.kind === 'vault'
      if (b.kind !== 'stone') stage.emit(x0 + 2, y0 + Math.max(1, Math.floor(h / 2)), Math.max(1, w - 4), 1)
      stage.light(x0 + w / 2, y0 + h / 2, w * (bright ? 0.85 : 0.6), b.color, bright ? 0.55 : pulse ? 0.45 : 0.25)
    }
  }
}

function drawPlanet(g, nowSec) {
  const pl = game.planet
  if (!pl) return
  const px = L(pl.x)
  const py = L(pl.y)
  const pr = L(pl.r)
  const pulse = reducedMotion ? 0 : Math.sin(nowSec * 3) * 1.5
  g.globalAlpha = 0.28
  ring(g, px, py, pr * 2.1 + pulse, TEAL)
  g.globalAlpha = 0.14
  ring(g, px, py, pr * 3.6 - pulse, '#9a4ff0')
  g.globalAlpha = 1

  const img = planetCanvas(pr)
  g.drawImage(img, px - (img.width >> 1), py - (img.height >> 1))
  stage.light(px, py, pr * 2.6, '#9a4ff0', 0.45)
}

function drawPortals(g, nowSec) {
  if (!game.portals) return
  for (const pt of game.portals) {
    const px = L(pt.x)
    const py = L(pt.y)
    const pr = Math.max(4, L(pt.r))
    const img = portalCanvas(pr, pt.color)
    g.drawImage(img, px - (img.width >> 1), py - (img.height >> 1))
    if (!reducedMotion) {
      for (let k = 0; k < 3; k++) {
        const a = nowSec * 4.5 + (k * Math.PI * 2) / 3
        g.fillStyle = '#ffffff'
        g.fillRect(Math.round(px + Math.cos(a) * (pr + 1)), Math.round(py + Math.sin(a) * (pr + 1)), 1, 1)
      }
    }
    stage.emit(px - pr, py - pr, pr * 2, pr * 2)
    stage.light(px, py, pr * 2.6, pt.color, 0.75)
  }
}

function drawBumpers(g) {
  for (const bm of game.bumpers) {
    const bw = Math.max(8, L(bm.w))
    const bh = Math.max(3, L(bm.h))
    const bx = L(bm.x) - (bw >> 1)
    const by = L(bm.y) - (bh >> 1)
    const img = bumperCanvas(bw, bh, bm.flash > 0.25)
    g.drawImage(img, bx, by)
    stage.emit(bx + 2, by + Math.floor(bh / 2), Math.max(1, bw - 4), 1)
    stage.light(L(bm.x), L(bm.y), bw * 0.7, bm.flash > 0.25 ? GOLD : CYAN, bm.flash > 0.25 ? 0.85 : 0.45)
  }
}

function drawMirrors(g) {
  for (const m of game.mirrors) {
    const img = mirrorCanvas(Math.max(8, L(m.len)), m.slope, m.flash > 0.25)
    const mx = L(m.x)
    const my = L(m.y)
    g.drawImage(img, mx - (img.width >> 1), my - (img.height >> 1))
    stage.emit(mx - 2, my - 2, 4, 4)
    stage.light(mx, my, img.width * 1.1, m.flash > 0.25 ? GOLD : '#ff8ae0', m.flash > 0.25 ? 0.95 : 0.55)
  }
}

function drawBoss(g, nowSec) {
  const bs = game.boss
  if (!bs) return
  const bw = Math.max(24, L(bs.w))
  const bh = Math.max(9, L(bs.h))
  const bx = L(bs.x) - (bw >> 1)
  const crownOffset = bs.variant === 'crown' ? 3 : 0
  const by = L(bs.y) - (bh >> 1) - crownOffset
  const telegraphOn = bs.telegraph > 0 && (reducedMotion || Math.floor(nowSec * 18) % 2 === 0)
  const img = bossCanvas(bw, bh, bs.phase, bs.shieldLeft, bs.shieldRight, telegraphOn, bs.flash > 0.3, {
    variant: bs.variant,
    coreLeftAlive: (bs.coreLeft ?? 1) > 0,
    coreRightAlive: (bs.coreRight ?? 1) > 0,
    crownShield: bs.crownShield ?? 0,
  })
  g.drawImage(img, bx, by)
  const coreCol = telegraphOn ? '#ffffff' : bs.phase === 3 ? '#ff3b5c' : bs.variant === 'crown' ? PINK : GOLD
  stage.emit(bx + Math.floor(bw * 0.25), by + crownOffset + 1, Math.floor(bw * 0.5), bh - 2)
  stage.light(L(bs.x), L(bs.y), bw * 0.9, coreCol, telegraphOn ? 1.0 : 0.78)
}

function drawDrops(g) {
  for (const d of game.drops) {
    const info = POWER_INFO[d.power]
    const img = capsuleCanvas(info.label, info.color)
    g.drawImage(img, L(d.x) - (img.width >> 1), L(d.y) - (img.height >> 1))
    stage.light(L(d.x), L(d.y), 16, info.color, 0.85)
  }
}

function drawPaddle(g) {
  const p = game.paddle
  if (!p.visible) return
  const w = Math.max(6, L(p.x + p.w / 2) - L(p.x - p.w / 2))
  const h = Math.max(3, L(p.h) + 1)
  const laser = game.timers.laser > 0
  const heavy = hasSynergy(game, 'twinbeam')
  const img = paddleCanvas(w, h, {
    flash: paddleFlash > 0.45 || game.pulseTimer > 0,
    laser,
    heavy,
    catch: game.timers.catch > 0,
    jolt: game.joltTimer > 0,
    fever: game.feverTimer > 0,
  })
  const x = L(p.x) - (w >> 1)
  const extraTop = laser ? 2 : 0
  const y = L(p.y + paddleRecoil) - extraTop
  g.drawImage(img, x, y)

  if (Math.abs(p.vx) > 90 && !reducedMotion) {
    const side = p.vx > 0 ? x - 2 : x + w
    g.fillStyle = game.feverTimer > 0 ? GOLD : PINK
    g.fillRect(side, y + extraTop + Math.floor(h / 2), 2, 1)
  }

  const glowCol = game.joltTimer > 0 ? '#ff3b5c' : game.feverTimer > 0 ? GOLD : game.timers.catch > 0 ? TEAL : CYAN
  stage.light(L(p.x), y + extraTop + 1, w * 0.85 + paddleFlash * 10, glowCol, 0.55 + paddleFlash * 0.4)

  if (game.shield) {
    const aegis = hasSynergy(game, 'aegis')
    const sy = L(p.y + p.h + 10)
    const col = aegis ? GOLD : POWER_INFO.shield.color
    stage.emit(0, sy, stage.vw, 1)
    g.fillStyle = col
    g.fillRect(0, sy, stage.vw, 1)
    if (aegis) stage.light(stage.vw / 2, sy, stage.vw * 0.4, GOLD, 0.35)
  }
}

function drawBolts(g) {
  for (const bolt of game.bolts) {
    const heavy = !!bolt.heavy
    const img = boltCanvas(heavy)
    g.drawImage(img, L(bolt.x) - (img.width >> 1), L(bolt.y))
    stage.light(L(bolt.x), L(bolt.y), heavy ? 13 : 8, heavy ? PINK : POWER_INFO.laser.color, heavy ? 0.8 : 0.6)
  }
}

function drawGlowing(g, nowSec) {
  for (const ball of game.balls) {
    if (ball.stuck && ball.caught) {
      const chrono = hasSynergy(game, 'chrono')
      drawAimLine(g, L(ball.x), L(ball.y), ball.aimAngle ?? 0, chrono ? 76 : 48, chrono ? '#9a4ff0' : TEAL)
    }
  }

  for (const hz of game.hazards) {
    const img = hazardCanvas(hz.deflected, !!hz.prismatic)
    g.drawImage(img, L(hz.x) - (img.width >> 1), L(hz.y) - (img.height >> 1))
  }

  const big = stage.k < 3.5
  for (const ball of game.balls) {
    const plasma = isPlasmaBall(game, ball)
    const spinning = Math.abs(ball.spin ?? 0) >= 0.35
    const mode = plasma ? 'plasma' : spinning ? 'spin' : 'normal'
    const trailCol = plasma ? GOLD : spinning ? PINK : game.feverTimer > 0 ? GOLD : CYAN
    const orb = orbCanvas(big, mode)
    const half = orb.width >> 1
    g.fillStyle = trailCol
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i]
      const f = (i + 1) / ball.trail.length
      g.globalAlpha = f * (plasma ? 0.65 : 0.45)
      const n = f > 0.55 ? 2 : 1
      g.fillRect(L(t.x) - (n >> 1), L(t.y) - (n >> 1), n, n)
    }
    g.globalAlpha = 1
    g.drawImage(orb, L(ball.x) - half, L(ball.y) - half)
    if (isOverdriveBall(game, ball) && !reducedMotion) {
      g.globalAlpha = 0.5
      ring(g, L(ball.x), L(ball.y), half + 1 + (Math.floor(nowSec * 12) % 2), GOLD)
      g.globalAlpha = 1
    }
  }

  for (const va of voltArcs) {
    g.globalAlpha = Math.max(0, va.life)
    drawLightning(g, 1, stage.vw - 2, L(va.y), va.seed + nowSec * 12)
  }
  g.globalAlpha = 1

  for (const ws of warpStreaks) {
    g.globalAlpha = Math.max(0, ws.life * 0.85)
    g.strokeStyle = CYAN
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(L(ws.x1), L(ws.y1))
    g.lineTo(L(ws.x2), L(ws.y2))
    g.stroke()
  }
  g.globalAlpha = 1

  for (const sw of shockwaves) {
    g.globalAlpha = Math.max(0, sw.life)
    ring(g, L(sw.x), L(sw.y), L(sw.radius), sw.color)
  }
  g.globalAlpha = 1

  for (const p of particles) {
    g.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4))
    g.fillStyle = p.color
    const n = Math.max(1, Math.round(p.size / stage.k))
    g.fillRect(L(p.x) - (n >> 1), L(p.y) - (n >> 1), n, n)
  }
  g.globalAlpha = 1

  if (game.pulseTimer > 0 && game.paddle.visible) {
    const p = game.paddle
    const f = game.pulseTimer / 0.16
    g.globalAlpha = f * 0.85
    const pw = L(p.w) + 4
    g.fillStyle = GOLD
    g.fillRect(L(p.x) - (pw >> 1), L(p.y) - 3 - Math.round((1 - f) * 6), pw, 1)
    g.globalAlpha = 1
  }

  if (game.feverTimer > 0 && !game.demo) {
    const pulse = reducedMotion ? 0.7 : 0.45 + 0.4 * Math.sin(nowSec * 12)
    g.globalAlpha = pulse
    g.fillStyle = GOLD
    g.fillRect(0, 0, 2, stage.vh)
    g.fillRect(stage.vw - 2, 0, 2, stage.vh)
    g.globalAlpha = 1
  }

  if (deathFlash > 0.01) {
    g.globalAlpha = deathFlash * 0.35
    g.fillStyle = '#ff3b5c'
    const e = Math.max(3, L(Math.max(18, W * 0.03)))
    g.fillRect(0, 0, stage.vw, e)
    g.fillRect(0, stage.vh - e, stage.vw, e)
    g.fillRect(0, 0, e, stage.vh)
    g.fillRect(stage.vw - e, 0, e, stage.vh)
    g.globalAlpha = 1
  }
}

function drawHudCanvas(nowSec) {
  const hud = stage.hud

  // Subtle arcade demo tag at top-left during Live AI Attract Mode.
  if (game.demo) {
    hud.globalAlpha = reducedMotion ? 0.65 : 0.45 + 0.25 * Math.sin(nowSec * 3.2)
    drawText(hud, 'AI DEMO', 5, 5, CYAN, INK)
    hud.globalAlpha = 1
  }

  // Boss HP bar & label cleanly below the Boss, clear of top HUD and row-4 guard bricks.
  if (game.boss && !game.demo) {
    const bs = game.boss
    const barW = Math.min(stage.vw - 28, Math.max(76, Math.round(stage.vw * 0.56)))
    const barH = 4
    const bx = Math.round((stage.vw - barW) / 2)
    const by = L(bs.y + bs.h / 2) + 3
    hud.fillStyle = INK
    hud.fillRect(bx - 1, by - 1, barW + 2, barH + 2)
    hud.fillStyle = '#2a163e'
    hud.fillRect(bx, by, barW, barH)
    const fillW = Math.max(0, Math.round((bs.hp / bs.maxHp) * barW))
    hud.fillStyle = bs.phase === 3 ? '#ff3b5c' : bs.phase === 2 ? ORANGE : bs.variant === 'crown' ? CYAN : PINK
    hud.fillRect(bx, by, fillW, barH)
    hud.fillStyle = '#fff1b0'
    hud.fillRect(bx, by, fillW, 1)

    // Twin-Core Eclipse core pips on left/right of HP bar.
    if (bs.variant === 'eclipse') {
      hud.fillStyle = (bs.coreLeft ?? 0) > 0 ? PINK : '#3b2654'
      hud.fillRect(bx - 5, by, 3, barH)
      hud.fillStyle = (bs.coreRight ?? 0) > 0 ? CYAN : '#3b2654'
      hud.fillRect(bx + barW + 2, by, 3, barH)
    }
    const label = bs.name
    drawText(hud, label, Math.round((stage.vw - textWidth(label)) / 2), by + barH + 2, GOLD, INK)
  }

  // Floating score & arcade callout popups.
  for (const pop of popups) {
    hud.globalAlpha = Math.max(0, Math.min(1, pop.life * 1.5))
    const tw = textWidth(pop.text)
    const px = Math.max(2, Math.min(stage.vw - tw - 2, L(pop.x) - (tw >> 1)))
    const py = Math.max(10, L(pop.y))
    drawText(hud, pop.text, px, py, pop.color, INK)
  }
  hud.globalAlpha = 1

  // Celebratory floating pixel medal stamps!
  for (const st of stamps) {
    const alpha = Math.min(1, st.life * 2.2)
    drawMedalStamp(hud, stage.vw, st.label, st.points, st.color, L(st.x), L(st.y), alpha)
  }

  // Mode-aware sector/boss transition banner in crisp pixel typography.
  const blinkOff = !reducedMotion && game.banner < 0.4 && Math.floor(nowSec * 8) % 2 === 1
  if (game.banner > 0 && !game.demo && !blinkOff) {
    const n = stage.vw > 210 ? 3 : 2
    let title = ''
    let sub = ''
    let warn = ''
    let accent = GOLD

    if (game.mode === 'rush') {
      const idx = Math.min(Math.max(0, game.level - 1), RUSH_BOSSES.length - 1)
      const r = RUSH_BOSSES[idx]
      title = `BOSS ${idx + 1}/3`
      sub = r.name
      warn = r.sub
      accent = r.accent
    } else if (game.mode === 'daily') {
      title = game.level === 1 ? 'DAILY SECTOR' : `DAILY W${game.level}`
      sub = game.dailyInfo?.codename ?? 'OSLO SEEDED'
      warn = game.dailyInfo?.anomalyLabel ?? ''
      accent = CYAN
    } else {
      const sec = sectorFor(game.level)
      title = sec.loop > 2 ? `LOOP ${sec.loop} · S${sec.index + 1}` : `SECTOR ${sec.stage}`
      sub = sec.stageName
      warn = game.boss ? `${game.boss.name}` : sec.sub
      accent = sec.accent
    }

    const tw = bigTextWidth(title, n)
    const useN = tw > stage.vw - 12 ? Math.max(1, n - 1) : n
    const tw2 = bigTextWidth(title, useN)
    const cy = Math.round(L(H * 0.56) - 3.5 * useN)
    drawBigText(hud, title, Math.round((stage.vw - tw2) / 2), cy, useN, accent, INK)
    const sw = textWidth(sub)
    drawText(hud, sub, Math.round((stage.vw - sw) / 2), cy + 7 * useN + 4, '#fff4ff', INK)
    if (warn) {
      const lines = wrapText(warn, stage.vw - 8)
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        drawText(hud, line, Math.round((stage.vw - textWidth(line)) / 2), cy + 7 * useN + 14 + i * 9, GOLD, INK)
      }
    }
  }
}

function draw() {
  if (!stage || !game) return
  const demo = game.demo
  const nowSec = animSec
  const fever = game.feverTimer > 0 && !demo
  const g = stage.begin()
  odyssey.drawBack(g, stage, nowSec, reducedMotion, fever, flare)
  drawPlanet(g, nowSec)
  drawPortals(g, nowSec)
  drawMirrors(g)
  drawBumpers(g)
  drawBricks(g)
  drawBoss(g, nowSec)
  drawDrops(g)
  drawBolts(g)
  drawPaddle(g)

  for (const ball of game.balls) {
    const col = isPlasmaBall(game, ball) ? GOLD : Math.abs(ball.spin ?? 0) >= 0.35 ? PINK : CYAN
    stage.light(L(ball.x), L(ball.y), isPlasmaBall(game, ball) ? 26 : 20, col, 0.95)
  }
  for (const hz of game.hazards) {
    stage.light(L(hz.x), L(hz.y), 16, hz.deflected ? CYAN : hz.prismatic ? PINK : '#ff3b5c', 0.85)
  }
  for (const sw of shockwaves) {
    stage.light(L(sw.x), L(sw.y), Math.max(4, L(sw.radius)), sw.color, sw.life * 0.5)
  }

  drawHudCanvas(nowSec)

  const m = (shake * 6) / stage.k
  const activeShake = !paused.value && !reducedMotion && shake > 0
  stage.present({
    ambient: demo ? '#786cb0' : fever ? '#a884c8' : '#8e80c4',
    flash: screenFlash.a > 0.01 ? screenFlash : null,
    shakeX: activeShake ? (Math.random() - 0.5) * m : 0,
    shakeY: activeShake ? (Math.random() - 0.5) * m : 0,
    afterLight: g2 => drawGlowing(g2, nowSec),
  })
}

function gameLoop(now) {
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

function isInteractiveElement(el) {
  if (!el || !el.closest) return false
  const tag = el.tagName
  if (tag === 'A' || tag === 'BUTTON' || tag === 'INPUT') return true
  if (el.closest('a, button, .social-links, .flip-container, .odyssey-modes')) return true
  return false
}

function handleKeyDown(e) {
  // Escape belongs to EscHold (tap = pause, 3 s hold = quit); P pauses too.
  // M belongs to RadioWidget globally.
  if (e.code === 'Escape') return
  if (e.code === 'KeyP' && !e.repeat) {
    if (playing()) {
      e.preventDefault()
      togglePause()
    }
    return
  }
  keys[e.code] = true
  if (paused.value) return
  if (!playing()) {
    if (!e.repeat && !isInteractiveElement(e.target) && canStart()) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault()
        emit('cycle-mode', -1)
        return
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault()
        emit('cycle-mode', 1)
        return
      }
      if (e.code === 'Enter') {
        e.preventDefault()
        resetGame()
      }
    }
    return
  }
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
    e.preventDefault()
    if (!e.repeat) triggerAction(game)
  }
}

function handleKeyUp(e) {
  keys[e.code] = false
}

function handleResize() {
  setupCanvas()
}

function handleMouseMove(e) {
  if (!playing() || paused.value) return
  setPaddleX(game, e.clientX)
}

function handleMouseDown(e) {
  if (performance.now() - lastTouchEnd < 700) return
  if (e.button !== 0 || isInteractiveElement(e.target)) return
  if (!playing() || paused.value) return
  triggerAction(game)
}

let touchActive = false
let tapStartX = 0
let tapStartY = 0
let tapStartTime = 0
let lastTouchEnd = -Infinity

function handleTouchStart(e) {
  if (isInteractiveElement(e.target)) return
  const t = e.touches[0]
  tapStartX = t.clientX
  tapStartY = t.clientY
  tapStartTime = performance.now()
  if (!playing() || paused.value) return
  touchActive = true
  setPaddleX(game, t.clientX)
}

function handleTouchMove(e) {
  if (!touchActive || paused.value) return
  if (isInteractiveElement(e.target)) return
  e.preventDefault()
  setPaddleX(game, e.touches[0].clientX)
}

function handleTouchEnd(e) {
  if (isInteractiveElement(e.target)) {
    touchActive = false
    lastTouchEnd = performance.now()
    return
  }
  const t = e.changedTouches[0]
  const isTap = t && Math.hypot(t.clientX - tapStartX, t.clientY - tapStartY) < 15 && performance.now() - tapStartTime < 380
  if (isTap && !playing()) {
    if (canStart()) resetGame()
  } else if (isTap && !paused.value) {
    triggerAction(game)
  }
  touchActive = false
  lastTouchEnd = performance.now()
}

defineExpose({ togglePause, quitToGameOver, startNow, playing: () => playing() })

onMounted(() => {
  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const dk = resolveDailyKey()
  const ds = dailySpec(dk)
  emit('daily-info', { dateKey: dk, codename: ds.codename, anomalyLabel: ds.anomalyLabel })
  setupCanvas()
  startAttract()
  gameRunning = true
  lastTime = performance.now()
  animationFrameId = requestAnimationFrame(gameLoop)

  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('resize', handleResize)
  window.addEventListener('mousemove', handleMouseMove)
  window.addEventListener('mousedown', handleMouseDown)
  window.addEventListener('touchstart', handleTouchStart, { passive: false })
  window.addEventListener('touchmove', handleTouchMove, { passive: false })
  window.addEventListener('touchend', handleTouchEnd)
})

onBeforeUnmount(() => {
  gameRunning = false
  sound.music.stop()
  if (animationFrameId) cancelAnimationFrame(animationFrameId)
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('mousemove', handleMouseMove)
  window.removeEventListener('mousedown', handleMouseDown)
  window.removeEventListener('touchstart', handleTouchStart)
  window.removeEventListener('touchmove', handleTouchMove)
  window.removeEventListener('touchend', handleTouchEnd)
})
</script>

<style scoped>
/* Full-viewport playfield behind the landing overlay. */
.breakout-canvas {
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
