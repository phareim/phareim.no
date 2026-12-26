<template>
  <canvas ref="canvas" class="invasive-canvas"></canvas>
  <EscHold :is-active="escActive" :paused="paused" :show-paused="false" @tap="togglePause" @hold="quitToGameOver" />
</template>

<script setup lang="ts">
/**
 * INVASIVE (Invaders Mk II). The rules are in ./engine.ts (pure, tested in
 * tests/invasive-engine.test.mjs), the art in ./pixel.ts, the sound in
 * ./audio.ts. This file is the glue: the canvas on Neon Shrine's pixel
 * stage, the loop, input, severed-mass physics, surgical sightline, ambient
 * stage ecologies, and what it reports up to Landing.vue.
 *
 * The same shell contract as the other canvas games: a full-viewport canvas
 * behind the landing overlay that plays itself (silently) until Enter or a
 * tap starts a run. `togglePause` and `quitToGameOver` are exposed for the
 * pause card.
 */
import EscHold from '../base/EscHold.vue'
import { createPixelStage, type PixelStage } from '../base/pixel/stage'
import { bigTextWidth, drawBigText, drawText, mix, textWidth, wrapText } from '../base/pixel/sprites'
import { safeBottom } from '../base/safeBottom'
import { parkRadio, unparkRadio, useSound } from '~/composables/useSound'
import {
  ARTERY, CHITIN, COMBO_WINDOW, FLESH, HEART, LANCE_TIME, NAUTILUS_EXPOSED_TIME, POD, REGEN, ROOT, STEM, SYNAPSE, TIP, WINDOWS,
  autopilot, chargeNeeded, createGame, dailySpecimenFor, danger, descent, inspectCut, lowestIn, mulberry32, osloDateKey, quitRun, setField, startDaily, startDemo, startRun, stepGame,
  type BossKind, type Game, type GameMode, type Input, type MedalId,
} from './engine'
import {
  CELL, CRIMSON, CYAN, GOLD, HOUSE_H, INK, LIME, PART, WHITE, WINDOW_X, WINDOW_Y,
  cannonSprite, cellSprite, hasChimney, heartSprite, lookFor, lookKeyFor, paintBackdrop, paintHouse, paintPillar, paintStreetLamp, podSprite,
  type Look,
} from './pixel'
import { voice } from './audio'

interface RunStats {
  bestCut: number
  maxCombo: number
  heartsKilled: number
  totalSevered: number
  medals: Record<MedalId, number>
  dailyCleared: boolean
  dailyParMet: boolean
  dailyParCut: number
  dailyLatinName: string
  dailyTrait: string
}

const props = withDefaults(defineProps<{
  mode?: GameMode
  dailyDateKey?: string
}>(), {
  mode: 'invasion',
  dailyDateKey: '',
})

interface DailyInfo {
  dateKey: string
  latinName: string
  trait: string
  parCut: number
}

const emit = defineEmits<{
  score: [n: number]
  layer: [n: number, name: string, ecology: string, boss: boolean, bossKind: BossKind, bossTitle: string]
  combo: [count: number, ratio: number]
  stats: [s: RunStats]
  dailyInfo: [info: DailyInfo]
  hint: [text: string]
  paused: [v: boolean]
  started: [mode: GameMode]
  restart: [mode: GameMode]
  /** The run has ended (the moment the last window goes out or specimen is dissected). */
  over: []
  /** A moment later, once the town has gone dark (or specimen cleared): show debrief text. */
  death: []
}>()

const sound = useSound()
const canvas = ref<HTMLCanvasElement | null>(null)
const paused = ref(false)

let stage: PixelStage | null = null
let game: Game | null = null
let backdrop: HTMLCanvasElement | null = null
let backdropKey = ''
let raf = 0
let running = false
let lastT = 0
let W = 0
let H = 0
let coarsePointer = false
let reducedMotion = false
/** The field on the stage, logical px. */
const lay = { x0: 0, y0: 0, roofY: 0, groundY: 0, cols: 30, rows: 45 }

interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Chunk { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size: number }
interface Ring { x: number; y: number; r: number; maxR: number; life: number; maxLife: number; color: string }
interface Arc { x0: number; y0: number; x1: number; y1: number; mx: number; my: number; life: number; color: string }
interface Popup { x: number; y: number; text: string; life: number; color: string }
interface Flash { x: number; y: number; r: number; life: number; color: string }
interface Banner { text: string; sub: string; life: number; color: string }
interface MedalToast { label: string; sub: string; life: number; color: string }

let sparks: Spark[] = []
let chunks: Chunk[] = []
let rings: Ring[] = []
let arcs: Arc[] = []
let popups: Popup[] = []
let flashes: Flash[] = []
let banner: Banner | null = null
let medalToasts: MedalToast[] = []
let shake = 0
let hitstop = 0
let whiteFlash = 0
let redPulse = 0
let stormFlash = 0
let beatAge = 9 // seconds since the last thump
let frameN = 0
let humAcc = 0
let overAt = 0
let deathEmitted = false
let reportedScore = -1
let reportedCombo = -1
let reportedComboStep = -1
let hints = new Set<string>()
let hintUntil = 0

/** Cached surgical aim preview for the current column. */
let aimCache = { col: -1, beats: -1, dying: -1, y: -1, kind: -1, n: 0, roots: 0, arteries: 0, synapses: 0 }

/** Dev only: `&bot` lets the autopilot play the run, for `scripts/invasive-lab/shot.mjs`. */
let labBot = false

const keys: Record<string, boolean> = {}
let pointerX: number | null = null
let pointerFire = false
/** A tap or click shorter than a frame still fires its one bolt. */
let queuedShot = false

// ---------------------------------------------------------------- run control

function playing(): boolean {
  return !!game && !game.demo && !game.over
}

function escActive(): boolean {
  return playing()
}

function activeLook(g: Game): Look {
  return lookFor(g.layer, g.species.bossKind, g.mode === 'daily' ? g.daily?.lookIndex : undefined)
}

function activeLookKey(g: Game): string {
  return lookKeyFor(g.layer, g.species.bossKind, g.mode === 'daily' ? g.daily?.lookIndex : undefined)
}

function activeScaleIdx(g: Game): number {
  if (g.species.bossKind === 'nautilus') return 5
  if (g.species.bossKind === 'overmind') return 6
  if (g.mode === 'daily' && g.daily) return g.daily.lookIndex
  return (g.layer - 1) % 5
}

function emitStats() {
  if (!game) return
  emit('stats', {
    bestCut: game.bestCut,
    maxCombo: game.maxCombo,
    heartsKilled: game.heartsKilled,
    totalSevered: game.totalSevered,
    medals: { ...game.medals },
    dailyCleared: game.dailyCleared,
    dailyParMet: game.dailyParMet,
    dailyParCut: game.daily?.parCut ?? 0,
    dailyLatinName: game.daily?.latinName ?? '',
    dailyTrait: game.daily?.trait ?? '',
  })
}

function syncBackdrop(force = false) {
  if (!stage || !game) return
  const key = activeLookKey(game)
  if (!force && backdrop && backdropKey === key) return
  backdropKey = key
  backdrop = paintBackdrop(
    stage.vw, stage.vh, lay.groundY, game.layer, game.species.bossKind,
    game.mode === 'daily' ? game.daily?.lookIndex : undefined,
  )
}

function startGame(overrideMode?: GameMode) {
  if (!game) return
  const runMode: GameMode = overrideMode ?? props.mode
  if (runMode === 'daily') {
    const liveKey = osloDateKey()
    const spec = startDaily(game, liveKey)
    emit('dailyInfo', {
      dateKey: spec.dateKey,
      latinName: spec.latinName,
      trait: spec.trait,
      parCut: spec.parCut,
    })
  } else {
    startRun(game)
  }
  game.events.length = 0
  sparks = []
  chunks = []
  rings = []
  arcs = []
  popups = []
  flashes = []
  banner = null
  medalToasts = []
  shake = 0
  hitstop = 0
  whiteFlash = 0
  redPulse = 0
  stormFlash = 0
  deathEmitted = false
  reportedScore = -1
  reportedCombo = -1
  reportedComboStep = -1
  aimCache.col = -1
  hints = new Set()
  paused.value = false
  pointerX = null
  pointerFire = false
  syncBackdrop(true)
  sound.unlock()
  parkRadio()
  voice.start()
  emit('restart', runMode)
  emit('started', runMode)
  emit('layer', game.layer, game.species.name, game.species.ecology, game.species.boss, game.species.bossKind, game.species.bossTitle ?? game.species.name)
  emit('combo', 0, 0)
  emitStats()
  report()
  if (runMode === 'daily' && game.daily) {
    hint('daily', `${game.daily.latinName} · TARGET PAR CUT ${game.daily.parCut}+`, 8)
  } else {
    hint('cut', 'CUT A TENDRIL · ALL THAT HANGS BELOW IT DIES', 9)
  }
}

function togglePause() {
  if (!playing()) return
  paused.value = !paused.value
  clearInput()
  if (paused.value) emitStats()
  emit('paused', paused.value)
}

/** A 3 s Escape hold ends the run: the town goes dark, as if it had fallen. */
function quitToGameOver() {
  if (!playing() || !game) return
  paused.value = false
  emit('paused', false)
  clearInput()
  quitRun(game)
}

function report() {
  if (!game || game.demo) return
  if (game.score !== reportedScore) {
    reportedScore = game.score
    emit('score', game.score)
  }
  const ratio = game.combo > 0 ? Math.max(0, Math.min(1, game.comboTimer / COMBO_WINDOW)) : 0
  const step = Math.round(ratio * 16)
  if (game.combo !== reportedCombo || (game.combo > 0 && step !== reportedComboStep)) {
    reportedCombo = game.combo
    reportedComboStep = step
    emit('combo', game.combo, ratio)
  }
}

/** A line of advice, once per run. */
function hint(id: string, text: string, seconds = 6) {
  if (!game || game.demo || hints.has(id)) return
  hints.add(id)
  hintUntil = game.time + seconds
  emit('hint', text)
}

// ---------------------------------------------------------------- setup

function setupCanvas() {
  const c = canvas.value
  if (!c) return
  W = c.offsetWidth
  H = c.offsetHeight
  if (!stage) stage = createPixelStage(c)
  // Three CSS px per pixel on a phone, three or four on a desk: a cell is a
  // fingertip wide and the whole sky is still a few thousand of them.
  if (H < 500) stage.resize(W, H, window.devicePixelRatio || 1, 160, 118)
  else if (W < 600) stage.resize(W, H, window.devicePixelRatio || 1, 120, 160)
  else stage.resize(W, H, window.devicePixelRatio || 1, 240, 200)
  coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const band = Math.ceil(safeBottom() / stage.k)
  // Under the street: the bottom band, and on touch a strip for the finger.
  const pad = coarsePointer ? Math.round(Math.min(64, H * 0.12) / stage.k) : 2
  lay.groundY = stage.vh - band - pad - 4
  lay.roofY = lay.groundY - 4 - HOUSE_H
  const cols = Math.max(16, Math.min(52, Math.floor((stage.vw - 2) / CELL)))
  const rows = Math.max(14, Math.min(56, Math.floor(lay.roofY / CELL)))
  if (!game) game = createGame({ cols, rows, rng: mulberry32((Math.random() * 2 ** 32) >>> 0) })
  else setField(game, cols, rows)
  syncBackdrop(true)
  place()
}

/** Where the engine's grid sits on the stage (the run keeps its own size until its next layer). */
function place() {
  if (!stage || !game) return
  lay.cols = game.cols
  lay.rows = game.rows
  lay.x0 = Math.floor((stage.vw - game.cols * CELL) / 2)
  lay.y0 = lay.roofY - game.rows * CELL
  aimCache.col = -1
}

/** A client x (CSS px) as a cell coordinate. */
function cellX(clientX: number): number {
  return stage ? (clientX / stage.k - lay.x0) / CELL : 0
}

// ---------------------------------------------------------------- effects

function burst(x: number, y: number, color: string, n: number, speed = 40) {
  if (sparks.length > 420) return
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2
    const s = speed * (0.3 + Math.random())
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 10, life: 0.25 + Math.random() * 0.35, color })
  }
}

function spawnChunk(x: number, y: number, color: string, size = 2, biasX = 0) {
  if (chunks.length > 180) return
  const vx = biasX * 14 + (Math.random() - 0.5) * 28
  const vy = -12 - Math.random() * 24
  const maxLife = 0.55 + Math.random() * 0.45
  chunks.push({ x, y, vx, vy, life: maxLife, maxLife, color, size })
}

function addRing(x: number, y: number, maxR: number, color: string, maxLife = 0.3) {
  if (rings.length > 18) return
  rings.push({ x, y, r: 2, maxR, life: maxLife, maxLife, color })
}

function addArc(x0: number, y0: number, x1: number, y1: number, color: string) {
  if (arcs.length > 36) return
  const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 6
  const my = (y0 + y1) / 2 + (Math.random() - 0.5) * 6
  arcs.push({ x0, y0, x1, y1, mx, my, life: 0.22, color })
}

function flash(x: number, y: number, r: number, color: string, life = 0.2) {
  if (flashes.length < 18) flashes.push({ x, y, r, life, color })
}

function addPopup(x: number, y: number, text: string, color: string, life = 1.15) {
  if (popups.length > 16) popups.shift()
  popups.push({ x, y, text, life, color })
}

function addMedalToast(label: string, sub: string, color = GOLD) {
  if (medalToasts.length >= 3) medalToasts.shift()
  medalToasts.push({ label, sub, life: 2.2, color })
}

/** Cell → the centre of it in logical px. */
function cx(x: number): number { return lay.x0 + x * CELL + CELL / 2 }
function cy(y: number): number { return lay.y0 + y * CELL + CELL / 2 }

function organColor(kind: number, look: Look, severed: boolean): string {
  if (kind === POD) return GOLD
  if (kind === ARTERY) return look.veinHi
  if (kind === CHITIN) return look.chitinHi
  if (kind === SYNAPSE) return look.synapse
  if (kind === REGEN) return look.regen
  return severed ? look.hi : look.mid
}

function consume(g: Game) {
  const demo = g.demo
  const look = activeLook(g)
  const speciesIdx = activeScaleIdx(g)
  const root = 57 + (speciesIdx % 5) * 2
  const twinHearts = g.hearts.filter(h => h.alive).length >= 2

  for (const e of g.events) {
    switch (e.t) {
      case 'shot':
        if (!demo) voice.shot()
        break
      case 'pop': {
        const px = cx(e.x)
        const py = cy(e.y)
        const col = organColor(e.kind, look, e.severed)
        burst(px, py, col, e.severed ? 2 : 3, e.severed ? 32 : 46)
        if (e.severed) {
          const bias = Math.sign(e.x - g.cutX)
          const big = e.kind === ARTERY || e.kind === CHITIN || e.kind === POD || e.kind === SYNAPSE || e.kind === REGEN
          if (big || (e.chain & 1) === 1) spawnChunk(px, py, col, big ? 3 : 2, bias)
          if (e.chain % 5 === 1) flash(px, py, 10, look.glow, 0.16)
        } else if (e.kind === CHITIN) {
          spawnChunk(px, py, look.chitinHi, 3, 0)
          burst(px, py, WHITE, 6, 55)
          if (!demo) voice.chitinBreak()
        }
        if (!demo) voice.pop(e.chain, root, speciesIdx, g.combo)
        break
      }
      case 'clank': {
        const px = cx(e.x)
        const py = cy(e.y) + 2
        if (e.kind === CHITIN) {
          burst(px, py, look.chitinHi, 4, 42)
          if (!demo) voice.chitinHit(e.hpLeft)
          if (g.species.bossKind === 'nautilus' && g.lance > 0 && g.nautilusExposed <= 0) {
            hint('nautilus', 'AIM THE OPEN VALVE · OR SEVER OUTER RIBS TO EXPOSE CORE', 7)
          } else {
            hint('chitin', 'CHITIN ARMOR · CUT ABOVE IT TO SHATTER IT FREE', 7)
          }
        } else {
          burst(px, py, WHITE, 2, 30)
          if (!demo) voice.clank()
        }
        break
      }
      case 'sever': {
        const px = cx(e.x)
        const py = cy(e.y)
        flash(px, py, 16 + Math.min(26, e.n / 3), e.arteriesCut > 0 ? GOLD : WHITE, 0.28)
        if (e.n >= 6) addRing(px, py, 10 + Math.min(34, e.n * 0.7), e.arteriesCut > 0 ? GOLD : e.combo >= 3 ? CYAN : WHITE, 0.34)
        if (e.n >= 4) {
          const label = e.combo >= 2 ? `${e.n} X${e.combo}` : `${e.n}`
          addPopup(px, py, label, e.n >= 35 || e.combo >= 4 ? GOLD : e.combo >= 2 ? CYAN : WHITE, 1.25)
        }
        if (e.n >= 65) addPopup(px, py - 9, 'EXTIRPATION!', GOLD, 1.5)
        else if (e.n >= 35) addPopup(px, py - 9, 'AMPUTATION!', GOLD, 1.35)
        else if (e.rootsCut > 0) addPopup(px, py - 9, 'ROOT CUT!', LIME, 1.2)
        if (e.n >= 25 && !reducedMotion) {
          shake = Math.max(shake, Math.min(1, e.n / 80))
          hitstop = Math.max(hitstop, e.n >= 45 ? 0.048 : 0.028)
        }
        if (!demo) voice.sever(e.n, e.combo, e.arteriesCut > 0)
        if (e.n >= 5) hint('gold', 'CATCH THE GOLD · IT CHARGES THE LANCE', 7)
        break
      }
      case 'artery': {
        const px = cx(e.x)
        const py = cy(e.y)
        burst(px, py, GOLD, 10, 65)
        burst(px, py, CRIMSON, 6, 48)
        addRing(px, py, 18, GOLD, 0.35)
        flash(px, py, 20, GOLD, 0.25)
        if (e.ruptured && !demo) {
          addPopup(px, py - 6, 'ARTERY!', GOLD, 1.0)
          voice.artery()
          hint('artery', 'ARTERY RUPTURED · EXTRA GOLD & HEART CALMED', 7)
        }
        break
      }
      case 'synapse': {
        const px = cx(e.x)
        const py = cy(e.y)
        flash(px, py, 18, CYAN, 0.22)
        addRing(px, py, 14, CYAN, 0.25)
        for (const t of e.targets) {
          addArc(px, py, cx(t.x), cy(t.y), CYAN)
          burst(cx(t.x), cy(t.y), CYAN, 3, 52)
        }
        if (!demo) {
          addPopup(px, py - 6, 'ARC!', CYAN, 0.95)
          voice.synapse()
          hint('synapse', 'SYNAPSE ARC · ZAPS ADJACENT TENDRILS', 7)
        }
        break
      }
      case 'regen': {
        const px = cx(e.x)
        const py = cy(e.y)
        burst(px, py, LIME, 4, 28)
        flash(px, py, 10, LIME, 0.2)
        if (!demo) {
          voice.regen()
          hint('regen', 'HYDRA BUD REGROWS BELOW · CUT ABOVE IT', 7)
        }
        break
      }
      case 'mutate': {
        const px = cx(e.x)
        const py = cy(e.y)
        burst(px, py, GOLD, 28, 90)
        burst(px, py, CRIMSON, 18, 70)
        addRing(px, py, 44, CRIMSON, 0.55)
        addRing(px, py, 32, GOLD, 0.45)
        flash(px, py, 64, GOLD, 0.55)
        whiteFlash = reducedMotion ? 0.25 : 0.65
        if (!reducedMotion) {
          shake = Math.max(shake, 0.85)
          hitstop = Math.max(hitstop, 0.06)
        }
        if (!demo) {
          voice.mutate(e.split)
          banner = e.split
            ? { text: 'HEART SPLIT!', sub: 'SEVER THE AORTA BRIDGE', life: 2.2, color: GOLD }
            : { text: 'APEX FURY!', sub: 'FINAL HEART ENRAGED', life: 1.8, color: CRIMSON }
        }
        break
      }
      case 'aortaHeal': {
        const px = cx(e.x)
        const py = cy(e.y)
        addRing(px, py, 18, CRIMSON, 0.4)
        burst(px, py, CRIMSON, 6, 36)
        if (!demo) voice.aortaHeal()
        break
      }
      case 'nautilusValve': {
        const px = cx(e.x)
        const py = cy(e.y)
        burst(px, py, CYAN, 4, 34)
        flash(px, py, 12, CYAN, 0.16)
        if (!demo) voice.nautilusValve()
        break
      }
      case 'bossPhase': {
        const px = cx(e.x)
        const py = cy(e.y)
        if (e.boss === 'nautilus' && e.action === 'expose') {
          burst(px, py + 6, GOLD, 26, 85)
          burst(px, py + 6, WHITE, 16, 70)
          addRing(px, py, 42, GOLD, 0.5)
          addRing(px, py, 28, CYAN, 0.4)
          flash(px, py, 56, GOLD, 0.45)
          whiteFlash = reducedMotion ? 0.2 : 0.5
          if (!reducedMotion) {
            shake = Math.max(shake, 0.7)
            hitstop = Math.max(hitstop, 0.045)
          }
          if (!demo) {
            voice.shellCrack(true)
            banner = { text: 'SHELL CRACKED!', sub: 'NAUTILUS CORE EXPOSED', life: 2.0, color: GOLD }
          }
        } else if (e.boss === 'nautilus' && e.action === 'close') {
          addRing(px, py, 24, look.chitinHi, 0.35)
          if (!demo) {
            voice.shellCrack(false)
            addPopup(px, py + 12, 'CARAPACE SEALED', look.chitinHi, 1.3)
          }
        } else if (e.action === 'surge') {
          burst(px, py, e.boss === 'overmind' ? CYAN : GOLD, 28, 90)
          addRing(px, py, 44, e.boss === 'overmind' ? CYAN : CRIMSON, 0.55)
          flash(px, py, 60, e.boss === 'overmind' ? CYAN : GOLD, 0.5)
          whiteFlash = reducedMotion ? 0.2 : 0.55
          if (!reducedMotion) {
            shake = Math.max(shake, 0.8)
            hitstop = Math.max(hitstop, 0.055)
          }
          if (!demo) {
            voice.mutate(true)
            banner = e.boss === 'overmind'
              ? { text: 'NEURAL SURGE!', sub: 'AMPUTATE NEW RELAYS', life: 2.1, color: CYAN }
              : { text: 'SHELL SURGE!', sub: 'CARAPACE RE-ARMORED', life: 2.1, color: GOLD }
          }
        }
        break
      }
      case 'overmindCharge': {
        for (const n of e.nodes) {
          addRing(cx(n.x), cy(n.y), 14, CYAN, 0.3)
          flash(cx(n.x), cy(n.y), 16, CYAN, 0.22)
        }
        if (!demo) {
          voice.overmindCharge()
          hint('overmind', 'AMPUTATE RELAY GANGLIA TO SHOCK THE OVERMIND HEART', 8)
        }
        break
      }
      case 'overmindPulse': {
        stormFlash = reducedMotion ? 0.15 : 0.65
        for (let idx = 0; idx < e.nodes.length; idx++) {
          const a = e.nodes[idx]!
          burst(cx(a.x), cy(a.y), CYAN, 7, 56)
          if (idx + 1 < e.nodes.length) {
            const b = e.nodes[idx + 1]!
            addArc(cx(a.x), cy(a.y), cx(b.x), cy(b.y), WHITE)
            addArc(cx(a.x), cy(a.y), cx(b.x), cy(b.y), CYAN)
          }
        }
        if (!demo) voice.overmindPulse()
        break
      }
      case 'feedbackShock': {
        const fx = cx(e.fromX)
        const fy = cy(e.fromY)
        const tx = cx(e.toX)
        const ty = cy(e.toY)
        const strands = e.amplified ? 3 : 1
        for (let s = 0; s < strands; s++) {
          addArc(fx, fy, tx, ty, s === 0 ? WHITE : CYAN)
        }
        burst(tx, ty, CYAN, e.amplified ? 22 : 8, e.amplified ? 85 : 48)
        addRing(tx, ty, e.amplified ? 38 : 16, CYAN, 0.42)
        flash(tx, ty, e.amplified ? 48 : 20, WHITE, 0.35)
        if (e.amplified && !reducedMotion) {
          shake = Math.max(shake, 0.72)
          hitstop = Math.max(hitstop, 0.048)
        }
        if (!demo) {
          voice.feedbackShock(e.amplified)
          addPopup(tx, ty + 10, e.amplified ? `FEEDBACK -${e.damage}!` : `SHOCK -${e.damage}`, e.amplified ? GOLD : CYAN, 1.35)
        }
        break
      }
      case 'medal': {
        if (!demo) {
          voice.medal()
          const col = e.id === 'no_miss_layer' || e.id === 'heartstrike' ? GOLD : CYAN
          addMedalToast(e.label, `+${e.bonus} MEDAL`, col)
          emitStats()
        }
        break
      }
      case 'dailyPar': {
        if (!demo) {
          voice.medal()
          addMedalToast('PAR CUT MET!', `${e.cut} CELLS · +500`, GOLD)
          emitStats()
        }
        break
      }
      case 'dailyClear': {
        if (!demo) {
          voice.dailyClear()
          banner = {
            text: 'DISSECTED!',
            sub: e.parMet ? 'PAR SURGEON BONUS MET' : `BEST CUT ${e.bestCut}`,
            life: 2.0,
            color: GOLD,
          }
          emitStats()
        }
        break
      }
      case 'combo':
        if (!demo) {
          voice.comboUp(e.combo)
          addPopup(cx(g.cannon.x - 0.5), lay.groundY - 16, `COMBO X${e.combo}!`, e.combo >= 5 ? GOLD : CYAN, 1.1)
        }
        break
      case 'lanceReady':
        if (!demo) {
          voice.lanceReady()
          addPopup(cx(g.cannon.x - 0.5), lay.groundY - 15, 'LANCE SOON!', GOLD, 1.0)
        }
        break
      case 'beat':
        beatAge = 0
        if ((look.feature === 'storm' || look.feature === 'neural') && (e.n % 5 === 0) && !reducedMotion) stormFlash = 0.55
        if (!demo) voice.beat(danger(g), twinHearts, g.arteryCalm > 0)
        if (g.layer === 1 && g.mode === 'invasion' && g.charge >= chargeNeeded(g) * 0.6) {
          hint('heart', 'ALMOST CHARGED · GET UNDER THE HEART', 7)
        }
        break
      case 'heartHit':
        burst(cx(e.x), cy(e.y) + 5, WHITE, 3, 65)
        if (!reducedMotion) shake = Math.max(shake, 0.25)
        if (!demo) voice.heartHit(e.ratio)
        break
      case 'heartDown':
        burst(cx(e.x), cy(e.y), WHITE, 42, 115)
        burst(cx(e.x), cy(e.y), look.hi, 24, 85)
        addRing(cx(e.x), cy(e.y), 52, WHITE, 0.55)
        addRing(cx(e.x), cy(e.y), 38, GOLD, 0.45)
        flash(cx(e.x), cy(e.y), 74, WHITE, 0.6)
        whiteFlash = reducedMotion ? 0.3 : 0.9
        if (!reducedMotion) {
          shake = 1
          hitstop = Math.max(hitstop, 0.065)
        }
        if (!demo) voice.heartDown(e.last)
        if (e.last && !demo) addPopup(cx(e.x), cy(e.y) + 10, `+${500 * g.layer}`, GOLD, 1.8)
        break
      case 'latch':
        redPulse = Math.max(redPulse, 0.6)
        if (!demo) voice.latch()
        hint('root', 'A ROOT ON A ROOF DRINKS ITS LIGHT · CUT IT', 7)
        break
      case 'window': {
        const h = g.houses[e.house]!
        flash(cx((h.x0 + h.x1) / 2), lay.roofY + 6, 26, CRIMSON, 0.4)
        redPulse = 1
        if (!demo) voice.window()
        break
      }
      case 'relight':
        for (const h of g.houses) {
          const hx = cx((h.x0 + h.x1) / 2)
          flash(hx, lay.roofY + 6, 26, GOLD, 0.6)
          burst(hx, lay.roofY + 4, GOLD, 6, 36)
        }
        if (!demo) voice.relight()
        break
      case 'sporePop':
        burst(lay.x0 + e.x * CELL, lay.y0 + e.y * CELL, CRIMSON, 5, 42)
        if (!demo) voice.clank()
        break
      case 'stun':
        redPulse = 1
        if (!reducedMotion) shake = Math.max(shake, 0.6)
        if (!demo) voice.stun()
        hint('spore', 'SPORES SNARE THE CANNON · DODGE OR SHOOT THEM', 6)
        break
      case 'mote':
        flash(cx(g.cannon.x - 0.5), lay.groundY - 4, e.rich ? 14 : 10, GOLD, 0.16)
        if (e.rich) burst(cx(g.cannon.x - 0.5), lay.groundY - 6, GOLD, 4, 34)
        if (!demo) voice.mote(e.rich)
        break
      case 'lance':
        if (e.on) {
          whiteFlash = Math.max(whiteFlash, 0.38)
          addRing(cx(g.cannon.x - 0.5), lay.groundY - 8, 22, GOLD, 0.32)
          if (!demo) voice.lanceOn()
          hint('lance', 'THE LANCE! ONLY IT CAN KILL THE HEART', 6)
        }
        break
      case 'layer':
        place()
        syncBackdrop(true)
        if (!demo) {
          voice.layer(g.species.boss)
          emit('layer', e.n, g.species.name, g.species.ecology, g.species.boss, g.species.bossKind, g.species.bossTitle ?? g.species.name)
        }
        break
      case 'over':
        overAt = performance.now()
        if (!g.dailyCleared) redPulse = 1
        emitStats()
        if (!demo) {
          if (!g.dailyCleared) voice.over()
          unparkRadio()
          emit('over')
        }
        break
    }
  }
  g.events.length = 0
}

// ---------------------------------------------------------------- update

function update(dt: number) {
  const g = game
  if (!g) return
  if (hitstop > 0) {
    hitstop = Math.max(0, hitstop - dt)
    shake = Math.max(0, shake - dt * 1.4)
    whiteFlash = Math.max(0, whiteFlash - dt * 1.5)
    return
  }
  let input: Input
  if (g.demo) input = autopilot(g, 1, 0.5)
  else if (labBot) input = autopilot(g, 1, 0.4)
  else {
    const left = keys.ArrowLeft || keys.KeyA
    const right = keys.ArrowRight || keys.KeyD
    input = {
      move: (right ? 1 : 0) - (left ? 1 : 0),
      target: pointerX,
      fire: pointerFire || queuedShot || !!keys.Space || !!keys.ArrowUp || !!keys.KeyW || !!keys.KeyZ,
    }
    queuedShot = false
  }
  stepGame(g, dt, input)
  consume(g)
  report()
  if (!g.demo && g.lance > 0) {
    humAcc += dt
    if (humAcc > 0.11) { humAcc = 0; voice.lanceHum(g.lanceExt > 0) }
  }
  if (!g.demo && hintUntil && g.time > hintUntil) { hintUntil = 0; emit('hint', '') }
  const deathWait = g.dailyCleared ? 950 : 1900
  if (g.over && !deathEmitted && performance.now() - overAt > deathWait) {
    deathEmitted = true
    emitStats()
    emit('death')
  }
  // Effects.
  beatAge += dt
  shake = Math.max(0, shake - dt * 2.4)
  whiteFlash = Math.max(0, whiteFlash - dt * 2.2)
  redPulse = Math.max(0, redPulse - dt * 1.6)
  stormFlash = Math.max(0, stormFlash - dt * 2.6)
  if (banner) {
    banner.life -= dt
    if (banner.life <= 0) banner = null
  }
  let mtW = 0
  for (const mt of medalToasts) {
    mt.life -= dt
    if (mt.life > 0) medalToasts[mtW++] = mt
  }
  medalToasts.length = mtW
  let w = 0
  for (const s of sparks) {
    s.life -= dt
    if (s.life <= 0) continue
    s.vy += 90 * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
    sparks[w++] = s
  }
  sparks.length = w
  w = 0
  for (const ch of chunks) {
    ch.life -= dt
    if (ch.life <= 0) continue
    ch.vy += 105 * dt
    ch.x += ch.vx * dt
    ch.y += ch.vy * dt
    if (ch.y >= lay.groundY - 1) {
      burst(ch.x, lay.groundY - 1, ch.color, 2, 24)
      continue
    }
    chunks[w++] = ch
  }
  chunks.length = w
  w = 0
  for (const r of rings) {
    r.life -= dt
    if (r.life <= 0) continue
    r.r = r.maxR * (1 - r.life / r.maxLife)
    rings[w++] = r
  }
  rings.length = w
  w = 0
  for (const a of arcs) {
    a.life -= dt
    if (a.life > 0) arcs[w++] = a
  }
  arcs.length = w
  w = 0
  for (const p of popups) {
    p.life -= dt
    if (p.life <= 0) continue
    p.y -= 9 * dt
    popups[w++] = p
  }
  popups.length = w
  w = 0
  for (const f of flashes) {
    f.life -= dt
    if (f.life > 0) flashes[w++] = f
  }
  flashes.length = w
}

// ---------------------------------------------------------------- draw

/** Ambient atmospheric sky phenomenon per species ecology. */
function drawEcologySky(g: CanvasRenderingContext2D, st: PixelStage, gm: Game, look: Look) {
  const t = gm.time
  const horizon = lay.groundY - 18
  if (look.feature === 'aurora') {
    // Undulating pixel aurora ribbons above the far ridge.
    for (let x = 2; x < st.vw; x += 4) {
      const wave = Math.sin(t * 0.9 + x * 0.06) * 0.5 + Math.sin(t * 1.6 - x * 0.03) * 0.5
      if (wave < -0.1) continue
      const h = Math.round(8 + wave * 18)
      const top = Math.max(lay.y0 + gm.body * CELL, horizon - 28 - Math.round(Math.sin(x * 0.05 + t * 0.5) * 6))
      g.globalAlpha = 0.22 + wave * 0.2
      g.fillStyle = wave > 0.5 ? LIME : '#3fd8b0'
      g.fillRect(x, top, 2, h)
    }
    g.globalAlpha = 1
  } else if (look.feature === 'storm' && stormFlash > 0.02) {
    // Sheet lightning glow low behind the far mountain ridge.
    g.globalAlpha = stormFlash * 0.28
    g.fillStyle = '#cfc6ff'
    g.fillRect(0, Math.max(0, horizon - 24), st.vw, 24)
    g.globalAlpha = 1
  } else if (look.feature === 'embers') {
    // Rising volcanic reef embers.
    g.fillStyle = '#ff8a3d'
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(((i * 37 + Math.sin(t * 0.8 + i) * 7) % st.vw + st.vw) % st.vw)
      const y = Math.floor(lay.groundY - ((t * (7 + (i % 4) * 2) + i * 19) % Math.max(24, lay.groundY - 12)))
      g.fillStyle = i % 3 === 0 ? GOLD : '#ff8a3d'
      g.fillRect(x, y, 1, 1)
    }
  } else if (look.feature === 'pollen') {
    // Gently drifting dusk bioluminescence specks.
    g.fillStyle = '#ff8ae0'
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(((i * 53 + t * 3 + Math.sin(t + i) * 6) % st.vw + st.vw) % st.vw)
      const y = Math.floor(lay.y0 + gm.body * CELL + ((i * 23 + t * 4) % Math.max(16, lay.roofY - lay.y0 - gm.body * CELL)))
      g.globalAlpha = 0.45
      g.fillRect(x, y, 1, 1)
    }
    g.globalAlpha = 1
  } else if (look.feature === 'eclipse') {
    // Pulsing solar corona shimmer over the eclipsed sun.
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4)
    st.light(Math.round(st.vw * 0.5), Math.max(18, lay.groundY - 22), 36 + pulse * 10, '#ff8a3d', 0.45 + pulse * 0.2)
  } else if (look.feature === 'abyss') {
    // Rising pearl-cyan deep-sea bubbles and ammonite halo shimmer.
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.8)
    st.light(Math.round(st.vw * 0.5), Math.max(20, lay.groundY - 24), 34 + pulse * 8, '#48b8d0', 0.38 + pulse * 0.16)
    g.fillStyle = '#ffe49e'
    for (let i = 0; i < 12; i++) {
      const bx = Math.floor(((i * 43 + Math.sin(t * 0.9 + i * 1.7) * 6) % st.vw + st.vw) % st.vw)
      const by = Math.floor(lay.groundY - ((t * (5 + (i % 3) * 2) + i * 21) % Math.max(24, lay.groundY - 12)))
      g.globalAlpha = 0.45
      g.fillRect(bx, by, 1, 1)
    }
    g.globalAlpha = 1
  } else if (look.feature === 'neural') {
    // High-voltage synaptic flashes across the far neural sky.
    if (stormFlash > 0.02) {
      g.globalAlpha = stormFlash * 0.26
      g.fillStyle = CYAN
      g.fillRect(0, Math.max(0, horizon - 28), st.vw, 28)
      g.globalAlpha = 1
    }
    for (let i = 0; i < 10; i++) {
      const nx = Math.floor(((i * 57 + t * 8) % st.vw + st.vw) % st.vw)
      const ny = Math.floor(lay.y0 + gm.body * CELL + ((i * 19 + Math.sin(t * 2 + i) * 6) % Math.max(16, lay.roofY - lay.y0 - gm.body * CELL)))
      g.globalAlpha = 0.4
      g.fillStyle = i % 2 === 0 ? CYAN : '#ff2fa0'
      g.fillRect(nx, ny, 2, 1)
    }
    g.globalAlpha = 1
  }
}

/** The ceiling past the field's edges and above its first row: the same flesh, out of reach. */
function drawBeyond(g: CanvasRenderingContext2D, st: PixelStage, look: Look, body: number, off: number, beats: number) {
  const bottom = lay.y0 + body * CELL
  const left = lay.x0
  const right = lay.x0 + lay.cols * CELL
  for (let y = bottom - CELL; y > -CELL - off; y -= CELL) {
    const row = Math.round((y - lay.y0) / CELL)
    for (let x = left - CELL; x > -CELL; x -= CELL) g.drawImage(cellSprite(look, PART.Flesh, (beats + row + x / CELL) & 1, 0), x, y - off)
    for (let x = right; x < st.vw; x += CELL) g.drawImage(cellSprite(look, PART.Flesh, (beats + row + x / CELL) & 1, 0), x, y - off)
    if (row < 0) for (let x = left; x < right; x += CELL) g.drawImage(cellSprite(look, PART.Flesh, (beats + row + x / CELL) & 1, 0), x, y - off)
  }
}

function drawMass(g: CanvasRenderingContext2D, st: PixelStage, gm: Game, look: Look, off: number) {
  const { cols, rows, kind, hp, dist, dieAt, birth, beats } = gm
  const I = gm.beatInterval
  const tb = gm.phase === 'play' ? gm.beatT : 99
  const spEvery = gm.species.sporeEvery
  for (let y = 0; y < rows; y++) {
    const py = lay.y0 + y * CELL - off
    if (py < -CELL) continue
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      const k = kind[i]!
      if (!k || k === HEART) continue
      const px = lay.x0 + x * CELL
      const frame = (beats + x + y) & 1
      if (dieAt[i]) {
        // Incandescent fuse: white-hot right before popping, gold/lavender earlier.
        const rem = dieAt[i]! - gm.time
        const heat = rem < 0.08 ? 2 : ((frameN + x + y) & 1) ? 1 : 0
        g.drawImage(cellSprite(look, PART.Dying, frame, heat), px, py)
        st.emit(px, py, CELL, CELL)
        continue
      }
      // The pulse leaves the heart on the thump and runs out through the tissue.
      let u = tb - dist[i]! * (k === ARTERY ? 0.014 : 0.02)
      u = tb > 50 ? 9 : ((u % I) + I) % I
      const wave = u < 0.085 ? 2 : u < 0.21 ? 1 : 0
      if (k === FLESH) {
        g.drawImage(cellSprite(look, PART.Flesh, frame, wave), px, py)
      } else if (k === STEM) {
        if (hp[i]! > 1) g.drawImage(cellSprite(look, PART.Bark, 0, wave), px, py)
        else g.drawImage(cellSprite(look, PART.Stem, frame, wave === 2 ? 2 : 1), px, py)
      } else if (k === TIP) {
        g.drawImage(cellSprite(look, PART.Tip, frame, wave === 2 ? 2 : 1), px, py)
        st.emit(px, py, CELL, CELL)
        st.light(px + 2, py + 2, 8, look.glow, 0.7)
      } else if (k === ROOT) {
        const hot = (frameN >> 3) & 1
        g.drawImage(cellSprite(look, PART.Root, frame, hot ? 2 : 1), px, py)
        st.emit(px, py, CELL, CELL)
        st.light(px + 2, py + 2, 12, CRIMSON, 0.6 + hot * 0.3)
      } else if (k === POD) {
        const age = beats - birth[i]!
        const soon = age > 0 && ((age + 1) % spEvery === 0)
        const stagePod: 0 | 1 | 2 = soon ? 2 : wave > 0 ? 1 : 0
        g.drawImage(podSprite(look, stagePod), px - 1, py - 1)
        if (soon) st.emit(px, py, CELL, CELL)
        st.light(px + 2, py + 2, soon ? 12 : 9, soon ? CRIMSON : GOLD, soon ? 0.8 : 0.55)
      } else if (k === ARTERY) {
        g.drawImage(cellSprite(look, PART.Artery, frame, wave), px, py)
        st.emit(px, py, CELL, CELL)
        if (wave >= 1) st.light(px + 2, py + 2, 11, look.veinHi, wave === 2 ? 0.85 : 0.45)
      } else if (k === CHITIN) {
        const level = Math.max(0, Math.min(2, hp[i]! - 1))
        g.drawImage(cellSprite(look, PART.Chitin, 0, level), px, py)
        if (level === 0) st.emit(px, py, CELL, CELL)
      } else if (k === SYNAPSE) {
        const spark = ((frameN >> 2) + x + y) & 1
        g.drawImage(cellSprite(look, PART.Synapse, spark, wave === 2 || spark ? 2 : 1), px, py)
        st.emit(px, py, CELL, CELL)
        st.light(px + 2, py + 2, 11, look.synapse, 0.65 + spark * 0.25)
      } else if (k === REGEN) {
        const throb = ((frameN >> 3) + x) & 1
        g.drawImage(cellSprite(look, PART.Regen, throb, wave === 2 ? 2 : 1), px, py)
        st.emit(px, py, CELL, CELL)
        st.light(px + 2, py + 2, 9, look.regen, 0.6)
      }
    }
  }
  for (const h of gm.hearts) {
    if (!h.alive) continue
    const hx = lay.x0 + (h.x - 1) * CELL
    const hy = lay.y0 + (h.y - 1) * CELL - off
    const thump = gm.phase === 'play' && beatAge < 0.11
    const hurt = h.hp < h.maxHp * 0.34 ? 2 : h.hp < h.maxHp * 0.67 ? 1 : 0
    const struck = gm.lance > 0 && gm.beamTop >= 0 && Math.abs(Math.floor(gm.cannon.x) - h.x) <= 1 && (frameN & 1) === 0
    const img = heartSprite(look, hurt, thump, struck, h.mutated, gm.species.bossKind)
    if (thump) g.drawImage(img, hx - 1, hy - 1, 14, 14)
    else g.drawImage(img, hx, hy)
    st.emit(hx, hy, 12, 12)
    const auraColor = gm.arteryCalm > 0
      ? CYAN
      : gm.species.bossKind === 'nautilus' && gm.nautilusExposed > 0
        ? GOLD
        : h.mutated
          ? CRIMSON
          : look.glow
    st.light(hx + 6, hy + 6, thump ? 48 : 36, auraColor, thump ? 1 : 0.75)
    // Crisp pixel vitality bar right above a damaged (or boss) heart.
    if (gm.phase === 'play' && (h.hp < h.maxHp || gm.species.boss)) {
      const by = Math.max(1, hy - 3)
      g.fillStyle = INK
      g.fillRect(hx, by, 12, 2)
      const fill = Math.max(1, Math.round((h.hp / h.maxHp) * 10))
      g.fillStyle = h.mutated ? CRIMSON : hurt === 2 ? CRIMSON : GOLD
      g.fillRect(hx + 1, by, fill, 1)
      // Mark the Phase-2 50% threshold on any unsplit apex boss heart.
      if (gm.species.boss && !gm.bossSplit) {
        g.fillStyle = WHITE
        g.fillRect(hx + 6, by, 1, 1)
      }
      st.emit(hx, by, 12, 2)
    }
    // ARMORED NAUTILUS: rotating valve slot beacon or core-exposed countdown bar!
    if (gm.phase === 'play' && gm.species.bossKind === 'nautilus') {
      const valveY = Math.min(gm.body - 1, h.y + 2)
      const vyPx = lay.y0 + valveY * CELL - off
      if (gm.nautilusExposed > 0) {
        const expW = Math.max(1, Math.round((gm.nautilusExposed / NAUTILUS_EXPOSED_TIME) * 12))
        g.fillStyle = INK
        g.fillRect(hx, vyPx + 1, 12, 2)
        g.fillStyle = (frameN & 2) ? WHITE : GOLD
        g.fillRect(hx, vyPx + 1, expW, 1)
        st.emit(hx, vyPx + 1, 12, 2)
      } else {
        const vxPx = lay.x0 + (h.x + gm.nautilusValve) * CELL
        const pulse = ((frameN >> 2) & 1) ? WHITE : GOLD
        g.fillStyle = pulse
        g.fillRect(vxPx + 1, vyPx, 2, 1)
        g.fillRect(vxPx, vyPx + 1, 4, 1)
        g.fillStyle = CYAN
        g.fillRect(vxPx + 1, vyPx + 2, 2, 2)
        st.emit(vxPx, vyPx, 4, 4)
        st.light(vxPx + 2, vyPx + 2, 14, GOLD, 0.8)
      }
    }
  }
}

function drawTown(g: CanvasRenderingContext2D, st: PixelStage, gm: Game) {
  let totalLit = 0
  for (const h of gm.houses) totalLit += h.lights
  const townAlive = totalLit > 0

  for (let i = 0; i < gm.houses.length; i++) {
    const h = gm.houses[i]!
    const x = lay.x0 + h.x0 * CELL
    paintHouse(g, x, lay.roofY, h.lights, i)
    for (let w = 0; w < WINDOW_X.length; w++) {
      if (w < WINDOW_X.length - h.lights) continue
      st.emit(x + WINDOW_X[w]!, lay.roofY + WINDOW_Y, 2, 3)
    }
    if (h.lights > 0) {
      st.light(x + 10, lay.roofY + 7, 14 + h.lights * 4, GOLD, 0.3 + h.lights * 0.13)
      // Lazy chimney smoke from warm, lit houses.
      if (hasChimney(i)) {
        for (let p = 0; p < 2; p++) {
          const rise = ((gm.time * 5 + i * 3.1 + p * 5) % 10)
          const sx = Math.round(x + 14 + Math.sin(gm.time * 1.4 + i + p) * 1.5)
          const sy = Math.round(lay.roofY - 3 - rise)
          g.globalAlpha = Math.max(0.12, 0.45 - rise * 0.04)
          g.fillStyle = '#8f86b8'
          g.fillRect(sx, sy, 1, 1)
        }
        g.globalAlpha = 1
      }
    }
    // Creeping red vascular roots drink the house's light.
    if (h.roots && h.lights > 0) {
      g.fillStyle = CRIMSON
      for (let r = 0; r < Math.min(3, h.roots); r++) {
        const rx = x + 4 + r * 6
        const len = 5 + ((frameN >> 3) + r) % 4
        g.fillRect(rx, lay.roofY, 1, len)
        if ((frameN >> 2) & 1) g.fillRect(rx + (r & 1 ? -1 : 1), lay.roofY + len - 2, 1, 2)
      }
    }
    // Tiny street lamp standing between neighboring houses.
    if (i < gm.houses.length - 1) {
      const next = gm.houses[i + 1]!
      const lx = Math.round(lay.x0 + ((h.x1 + 1 + next.x0) / 2) * CELL)
      const lampLit = townAlive && (h.lights > 0 || next.lights > 0)
      paintStreetLamp(g, lx, lay.groundY, lampLit)
      if (lampLit) st.light(lx, lay.groundY - 8, 8, GOLD, 0.32)
    }
  }
  // On a wide screen the field ends at two stone pillars.
  if (lay.x0 > 8) {
    paintPillar(g, lay.x0 - 4, 0, lay.groundY)
    paintPillar(g, lay.x0 + lay.cols * CELL + 1, 0, lay.groundY)
  }
}

function drawCannon(g: CanvasRenderingContext2D, st: PixelStage, gm: Game) {
  const c = gm.cannon
  const x = Math.round(lay.x0 + c.x * CELL - 5.5)
  const y = lay.groundY - 7
  const snared = c.stun > 0
  const almostLance = gm.lance <= 0 && gm.charge >= chargeNeeded(gm) * 0.8
  const mode = snared ? 'snared' : gm.lance > 0 ? 'lance' : almostLance ? 'ready' : 'plain'
  // A flicker of grace after it shakes the spores off.
  if (c.grace > 0 && (frameN & 2)) return
  g.drawImage(cannonSprite(mode), x, y)
  if (snared) {
    g.fillStyle = CRIMSON
    for (let i = 0; i < 4; i++) g.fillRect(x + ((i * 3 + (frameN >> 2)) % 11), y + 1 + (i % 3) * 2, 2, 1)
  } else if (!paused.value && almostLance && (frameN & 3) === 0) {
    burst(x + 5, y, GOLD, 1, 22)
  }
  // Subtle thumb-rail indicator in the touch pad strip below the street.
  if (coarsePointer && !gm.demo && !gm.over) {
    const railY = Math.min(st.vh - 3, lay.groundY + 7)
    g.fillStyle = gm.lance > 0 ? GOLD : CYAN
    g.globalAlpha = 0.45
    g.fillRect(x + 2, railY, 7, 1)
    g.fillRect(x + 5, railY - 1, 1, 1)
    g.globalAlpha = 1
  }
  st.light(x + 5, y + 3, snared ? 8 : almostLance ? 15 : 12, snared ? CRIMSON : gm.lance > 0 || almostLance ? GOLD : CYAN, 0.6)
}

/** Draws the surgical column laser sight & cut-value bracket on the aimed tissue cell. */
function drawSightline(g: CanvasRenderingContext2D, gm: Game) {
  if (gm.demo || gm.phase !== 'play' || gm.cannon.stun > 0 || gm.lance > 0) return
  const col = Math.max(0, Math.min(gm.cols - 1, Math.floor(gm.cannon.x)))
  const ty = lowestIn(gm, col)
  if (ty < 0) return
  const idx = ty * gm.cols + col
  const k = gm.kind[idx]!
  const x = lay.x0 + col * CELL
  const topY = lay.y0 + (ty + 1) * CELL
  const botY = lay.groundY - 8

  if (
    aimCache.col !== col || aimCache.beats !== gm.beats ||
    aimCache.dying !== gm.dying.length || aimCache.y !== ty || aimCache.kind !== k
  ) {
    const v = k === HEART || k === FLESH ? { n: 0, roots: 0, arteries: 0, synapses: 0 } : inspectCut(gm, idx)
    aimCache = { col, beats: gm.beats, dying: gm.dying.length, y: ty, kind: k, n: v.n, roots: v.roots, arteries: v.arteries, synapses: v.synapses }
  }

  const sweet = aimCache.n >= 5 || aimCache.roots > 0 || k === SYNAPSE || k === ARTERY || k === REGEN
  const huge = aimCache.n >= 14 || aimCache.roots > 0 || k === ARTERY
  const lineCol = k === HEART ? (gm.charge >= chargeNeeded(gm) * 0.8 ? GOLD : '#8f86b8') : huge ? GOLD : CYAN

  // Crisp dotted column guide.
  g.fillStyle = lineCol
  g.globalAlpha = sweet ? 0.34 : 0.16
  for (let py = botY; py > topY; py -= 5) g.fillRect(x + 1, py, 1, 2)

  // Surgical target bracket on juicy cut points or special organs.
  if (sweet && !gm.dieAt[idx]) {
    const bx = x - 1
    const by = lay.y0 + ty * CELL - 1
    const pulse = ((frameN >> 3) & 1) ? 0.95 : 0.65
    g.globalAlpha = pulse
    g.fillStyle = huge ? GOLD : k === REGEN ? LIME : CYAN
    g.fillRect(bx, by, 2, 1); g.fillRect(bx, by, 1, 2)
    g.fillRect(bx + 4, by, 2, 1); g.fillRect(bx + 5, by, 1, 2)
    g.fillRect(bx, by + 5, 2, 1); g.fillRect(bx, by + 4, 1, 2)
    g.fillRect(bx + 4, by + 5, 2, 1); g.fillRect(bx + 5, by + 4, 1, 2)
  }
  g.globalAlpha = 1
}

function drawGlowing(g: CanvasRenderingContext2D, st: PixelStage, gm: Game, look: Look) {
  // The curb is the lance's gauge: it fills with gold from the left, pulses at >=80%, and burns down while lit.
  const fw = lay.cols * CELL
  const need = chargeNeeded(gm)
  if (gm.lance > 0) {
    g.fillStyle = (frameN & 2) ? WHITE : GOLD
    g.fillRect(lay.x0, lay.groundY, Math.round(fw * Math.min(1, gm.lance / LANCE_TIME)), 2)
  } else if (gm.charge > 0) {
    const frac = gm.charge / need
    g.fillStyle = frac >= 0.8 && (frameN & 4) ? WHITE : GOLD
    g.fillRect(lay.x0, lay.groundY, Math.round(fw * frac), frac >= 0.8 ? 2 : 1)
  }

  // Surgical sightline.
  drawSightline(g, gm)

  // SYNAPSE OVERMIND neural web filaments & synchronized column lightning telegraph!
  if (gm.phase === 'play' && gm.species.bossKind === 'overmind') {
    const oh = gm.hearts.find(h => h.alive)
    if (oh) {
      const hx = cx(oh.x)
      const hy = cy(oh.y)
      const pulseOn = gm.overmindCharged
      // Draw faint neural filaments from Overmind heart to live Relay Ganglia.
      for (let i = 0; i < gm.kind.length; i++) {
        if (gm.kind[i] !== SYNAPSE || gm.dieAt[i] || gm.dist[i] === -1) continue
        const nx = cx(i % gm.cols)
        const ny = cy((i - (i % gm.cols)) / gm.cols)
        g.globalAlpha = pulseOn ? 0.65 : 0.22
        g.fillStyle = pulseOn && (frameN & 2) ? WHITE : CYAN
        const steps = 8
        for (let s = 1; s < steps; s++) {
          const t = s / steps
          const jx = pulseOn ? (((frameN + s * 3) & 1) ? 1 : -1) : 0
          g.fillRect(Math.round(hx + (nx - hx) * t + jx), Math.round(hy + (ny - hy) * t), 1, 1)
        }
      }
      g.globalAlpha = 1
      // Flashing telegraph warning columns right before synchronized lightning relay discharge!
      if (pulseOn && gm.overmindPulseCols.length) {
        for (const col of gm.overmindPulseCols) {
          const px = lay.x0 + col * CELL + 1
          g.globalAlpha = ((frameN >> 1) & 1) ? 0.72 : 0.28
          g.fillStyle = ((frameN >> 1) & 1) ? WHITE : CYAN
          for (let py = lay.y0 + gm.body * CELL; py < lay.groundY - 6; py += 4) {
            g.fillRect(px, py, 2, 2)
          }
        }
        g.globalAlpha = 1
      }
    }
  }

  // Bolts (bright cyan core with faint pixel tail).
  for (const b of gm.bolts) {
    const bx = lay.x0 + b.col * CELL + 1
    const by = Math.round(lay.y0 + b.y * CELL)
    g.fillStyle = CYAN
    g.fillRect(bx, by, 2, 4)
    g.fillStyle = WHITE
    g.fillRect(bx, by, 2, 1)
  }

  // The lance: multi-layered plasma column with crackling gold corona.
  if (gm.lance > 0 && gm.cannon.stun <= 0) {
    const col = Math.max(0, Math.min(gm.cols - 1, Math.floor(gm.cannon.x)))
    const x = lay.x0 + col * CELL
    const top = gm.beamTop < 0 ? 0 : lay.y0 + (gm.beamTop + 1) * CELL
    const bottom = lay.groundY - 7
    g.globalAlpha = 0.35
    g.fillStyle = gm.lanceExt > 0 ? CYAN : GOLD
    g.fillRect(x - 1, top, CELL + 2, bottom - top)
    g.globalAlpha = 1
    g.fillStyle = GOLD
    g.fillRect(x, top, CELL, bottom - top)
    g.fillStyle = WHITE
    g.fillRect(x + 1, top, 2, bottom - top)
    // Impact flare at beam tip.
    g.fillStyle = WHITE
    g.fillRect(x - 1, top - 1, CELL + 2, 2)
    if (!paused.value && (frameN & 1)) burst(x + 2, top, GOLD, 2, 55)
  }

  // Synapse bio-electric arcs.
  for (const a of arcs) {
    g.globalAlpha = Math.min(1, a.life * 6)
    g.fillStyle = a.color
    const steps = 6
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const px = t < 0.5 ? a.x0 + (a.mx - a.x0) * (t * 2) : a.mx + (a.x1 - a.mx) * ((t - 0.5) * 2)
      const py = t < 0.5 ? a.y0 + (a.my - a.y0) * (t * 2) : a.my + (a.y1 - a.my) * ((t - 0.5) * 2)
      g.fillRect(Math.round(px), Math.round(py), 1, 1)
    }
  }
  g.globalAlpha = 1

  // Expanding pixel shockwave rings.
  for (const r of rings) {
    g.globalAlpha = Math.min(1, (r.life / r.maxLife) * 0.9)
    g.fillStyle = r.color
    const segs = Math.max(12, Math.round(r.r * 1.4))
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2
      g.fillRect(Math.round(r.x + Math.cos(ang) * r.r), Math.round(r.y + Math.sin(ang) * r.r), 1, 1)
    }
  }
  g.globalAlpha = 1

  // Glowing severed-mass physics chunks!
  for (const ch of chunks) {
    const frac = ch.life / ch.maxLife
    g.globalAlpha = Math.min(1, frac * 1.6)
    g.fillStyle = frac > 0.68 ? WHITE : ch.color
    const s = frac < 0.3 ? 1 : ch.size
    g.fillRect(Math.round(ch.x - s / 2), Math.round(ch.y - s / 2), s, s)
  }
  g.globalAlpha = 1

  // Spores: red living drops (or crackling electric cyan Overmind relay bolts).
  for (const s of gm.spores) {
    const x = Math.round(lay.x0 + s.x * CELL)
    const y = Math.round(lay.y0 + s.y * CELL)
    if (s.electric) {
      g.fillStyle = CYAN
      g.fillRect(x - 1, y - 2, 2, 5)
      g.fillStyle = WHITE
      g.fillRect(x - 1 + ((frameN >> 1) & 1), y - 1, 1, 3)
      g.fillStyle = GOLD
      g.fillRect(x - 1, y + 2, 2, 1)
    } else {
      g.fillStyle = CRIMSON
      g.fillRect(x - 1, y - 1, 2, 3)
      g.fillStyle = WHITE
      g.fillRect(x - 1, y + 1, 2, 1)
      g.fillStyle = '#9e1638'
      g.fillRect(x - 1 + ((frameN >> 2) & 1), y - 3, 1, 2)
    }
  }

  // Motes: gold (and bright cyan-gold rich arterial) seeds twinkling on the way down.
  for (let i = 0; i < gm.motes.length; i++) {
    const m = gm.motes[i]!
    const x = Math.round(lay.x0 + m.x * CELL)
    const y = Math.round(lay.y0 + m.y * CELL)
    const tw = ((frameN >> 2) + i) & 3
    g.fillStyle = tw === 0 ? WHITE : GOLD
    g.fillRect(x, y, 1, 1)
    if (m.rich || tw < 2) {
      g.fillStyle = m.rich && tw === 1 ? WHITE : GOLD
      g.fillRect(x - 1, y, 3, 1)
      g.fillRect(x, y - 1, 1, 3)
    }
  }

  for (const s of sparks) {
    g.globalAlpha = Math.min(1, s.life * 3)
    g.fillStyle = s.color
    g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1)
  }
  g.globalAlpha = 1

  if (redPulse > 0.02) {
    g.globalAlpha = redPulse * 0.3
    g.fillStyle = CRIMSON
    const e = 3
    g.fillRect(0, 0, st.vw, e)
    g.fillRect(0, st.vh - e, st.vw, e)
    g.fillRect(0, 0, e, st.vh)
    g.fillRect(st.vw - e, 0, e, st.vh)
    g.globalAlpha = 1
  }
  void look
}

/** Picks the largest pixel-block scale `<= maxN` that fits inside `st.vw - 8` without clipping. */
function fitBigScale(st: PixelStage, text: string, maxN: number): number {
  let n = maxN
  while (n > 1 && bigTextWidth(text, n) > st.vw - 8) n--
  return n
}

/** Draws centered subtitle line(s), wrapping cleanly on narrow phone stages (vw ~ 120 px). */
function drawCenteredLines(h: CanvasRenderingContext2D, st: PixelStage, text: string, y: number, color: string): number {
  const lines = wrapText(text, Math.max(40, st.vw - 8))
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const w = textWidth(line)
    drawText(h, line, Math.max(1, Math.round((st.vw - w) / 2)), y + i * 9, color, INK)
  }
  return y + lines.length * 9
}

function drawHud(h: CanvasRenderingContext2D, st: PixelStage, gm: Game, look: Look) {
  if (paused.value) return
  for (const p of popups) {
    const w = textWidth(p.text)
    const x = Math.max(1, Math.min(st.vw - w - 1, Math.round(p.x - w / 2)))
    h.globalAlpha = Math.min(1, p.life * 2)
    drawText(h, p.text, x, Math.round(p.y), p.color, INK)
  }
  h.globalAlpha = 1
  if (gm.demo) return
  // Live Surgical Precision Medal callouts (stacked cleanly in upper-mid sky).
  if (medalToasts.length) {
    let curY = Math.max(22, lay.y0 + gm.body * CELL + 4)
    for (let idx = 0; idx < medalToasts.length; idx++) {
      const mt = medalToasts[idx]!
      h.globalAlpha = Math.min(1, mt.life * 2)
      curY = drawCenteredLines(h, st, mt.label, curY, mt.color)
      curY = drawCenteredLines(h, st, mt.sub, curY - 1, WHITE) + 2
    }
    h.globalAlpha = 1
  }
  const mid = Math.round(lay.y0 + (gm.rows * CELL) * 0.54)
  const baseN = st.vw > 200 ? 3 : 2
  if (banner) {
    const n = fitBigScale(st, banner.text, baseN)
    h.globalAlpha = Math.min(1, banner.life * 2)
    drawBigText(h, banner.text, Math.max(1, Math.round((st.vw - bigTextWidth(banner.text, n)) / 2)), mid - 4 * n, n, banner.color, INK)
    drawCenteredLines(h, st, banner.sub, mid + 5 * n, WHITE)
    h.globalAlpha = 1
  } else if (gm.phase === 'descend' && gm.phaseT < 1.55) {
    if (gm.mode === 'daily' && gm.daily) {
      const title = 'SPECIMEN'
      const n = fitBigScale(st, title, baseN)
      drawBigText(h, title, Math.max(1, Math.round((st.vw - bigTextWidth(title, n)) / 2)), mid - 5 * n, n, GOLD, INK)
      let nextY = drawCenteredLines(h, st, gm.daily.latinName, mid + 4 * n, look.hi)
      nextY = drawCenteredLines(h, st, `PAR CUT ${gm.daily.parCut}`, nextY + 1, GOLD)
      drawCenteredLines(h, st, gm.daily.trait, nextY + 1, '#b9a8d9')
    } else {
      const title = gm.species.boss ? `APEX ${gm.layer}` : `LAYER ${gm.layer}`
      const n = fitBigScale(st, title, baseN)
      drawBigText(h, title, Math.max(1, Math.round((st.vw - bigTextWidth(title, n)) / 2)), mid - 5 * n, n, look.hi, INK)
      const tier = Math.floor((gm.layer - 1) / 5)
      const baseName = gm.species.bossTitle ?? gm.species.name
      const name = tier > 0 && !gm.species.boss ? `${baseName} MK ${tier + 1}` : baseName
      const nextY = drawCenteredLines(h, st, name, mid + 4 * n, look.mid)
      drawCenteredLines(h, st, gm.species.ecology, nextY + 1, '#b9a8d9')
    }
  } else if (gm.phase === 'between') {
    const title = 'HEART DOWN'
    const n = fitBigScale(st, title, baseN)
    if ((frameN >> 3) & 1 || gm.phaseT > 0.8) {
      drawBigText(h, title, Math.max(1, Math.round((st.vw - bigTextWidth(title, n)) / 2)), mid - 4 * n, n, GOLD, INK)
    }
  } else if (gm.cannon.stun > 0 && (frameN >> 2) & 1) {
    const t = 'SNARED'
    const x = Math.max(1, Math.min(st.vw - textWidth(t) - 1, Math.round(lay.x0 + gm.cannon.x * CELL - textWidth(t) / 2)))
    drawText(h, t, x, lay.groundY - 18, CRIMSON, INK)
  }
}

function draw() {
  const st = stage
  const gm = game
  if (!st || !gm || !backdrop) return
  if (!paused.value) frameN++
  const look = activeLook(gm)
  const g = st.begin()
  g.drawImage(backdrop, 0, 0)
  drawEcologySky(g, st, gm, look)
  // A new ceiling comes down from above the screen.
  const off = Math.round(descent(gm) * (lay.y0 + gm.body * CELL + 6))
  const empty = gm.phase === 'between' || (gm.phase === 'collapse' && !gm.dying.length)
  if (!empty && gm.phase !== 'collapse') drawBeyond(g, st, look, gm.body, off, gm.beats)
  drawMass(g, st, gm, look, off)
  drawTown(g, st, gm)
  drawCannon(g, st, gm)
  for (const b of gm.bolts) st.light(lay.x0 + b.col * CELL + 2, lay.y0 + b.y * CELL + 2, 7, CYAN, 0.8)
  for (let i = 0; i < gm.motes.length && i < 14; i++) {
    const m = gm.motes[i]!
    st.light(lay.x0 + m.x * CELL, lay.y0 + m.y * CELL, m.rich ? 8 : 6, GOLD, m.rich ? 0.78 : 0.6)
  }
  for (const s of gm.spores) st.light(lay.x0 + s.x * CELL, lay.y0 + s.y * CELL, s.electric ? 10 : 7, s.electric ? CYAN : CRIMSON, s.electric ? 0.85 : 0.7)
  for (const f of flashes) st.light(f.x, f.y, f.r, f.color, Math.min(1, f.life * 5))
  if (gm.lance > 0 && gm.cannon.stun <= 0) {
    const x = lay.x0 + Math.floor(gm.cannon.x) * CELL + 2
    const top = gm.beamTop < 0 ? 0 : lay.y0 + (gm.beamTop + 1) * CELL
    for (let y = lay.groundY - 10; y > top; y -= 16) st.light(x, y, 18, GOLD, 0.92)
  }
  drawHud(st.hud, st, gm, look)
  // The town's windows are the light: every one that goes out darkens the whole picture.
  let lit = 0
  for (const h of gm.houses) lit += h.lights
  const f = lit / Math.max(1, gm.houses.length * WINDOWS)
  const ambient = gm.over ? '#1c1638' : mix('#3a3064', gm.demo ? '#7468a8' : '#9486cc', f)
  const m = (reducedMotion || paused.value) ? 0 : shake * 2.5
  st.present({
    ambient,
    shakeX: m ? (Math.random() - 0.5) * m * 2 : 0,
    shakeY: m ? (Math.random() - 0.5) * m * 2 : 0,
    flash: whiteFlash > 0.01 ? { color: '#ffffff', a: whiteFlash * 0.5 } : null,
    afterLight: g2 => drawGlowing(g2, st, gm, look),
  })
}

function frame(now: number) {
  if (!running) return
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000))
  lastT = now
  if (!paused.value) update(dt)
  draw()
  raf = requestAnimationFrame(frame)
}

// ---------------------------------------------------------------- input

function isInteractive(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  if (!e || !e.closest) return false
  return !!e.closest('a, button, input')
}

function clearInput() {
  for (const k in keys) keys[k] = false
  pointerFire = false
  queuedShot = false
  pointerX = null
  touchId = null
}

function onKeyDown(e: KeyboardEvent) {
  if (isInteractive(e.target)) return
  // Escape belongs to EscHold (tap = pause, 3 s hold = quit); P pauses too.
  if (e.code === 'Escape') return
  if (e.code === 'KeyP' && !e.repeat) {
    if (playing()) { e.preventDefault(); togglePause() }
    return
  }
  if (paused.value) return
  if (!playing()) {
    if (e.code === 'Enter' && !e.repeat && (!game || !game.over || deathEmitted)) startGame()
    return
  }
  keys[e.code] = true
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault()
  // The keys take the cannon back from the mouse.
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') pointerX = null
}

function onKeyUp(e: KeyboardEvent) {
  keys[e.code] = false
}

function onMouseMove(e: MouseEvent) {
  if (!playing() || paused.value || performance.now() - lastTouchEnd < 700) return
  pointerX = cellX(e.clientX)
}

function onMouseDown(e: MouseEvent) {
  // A tap also sends a mousedown after touchend.
  if (performance.now() - lastTouchEnd < 700) return
  if (e.button !== 0 || isInteractive(e.target) || !playing() || paused.value) return
  pointerX = cellX(e.clientX)
  pointerFire = true
  queuedShot = true
}

function onMouseUp() {
  if (touchId === null) pointerFire = false
}

let touchId: number | null = null
let tapX = 0
let tapY = 0
let tapT = 0
let lastTouchEnd = -Infinity

function onTouchStart(e: TouchEvent) {
  if (isInteractive(e.target)) return
  // The first finger keeps the cannon while it is on the glass. One whose lift was never heard (the text under it went away,
  // or the phone took it) does not.
  if (touchId !== null && Array.from(e.touches).some(q => q.identifier === touchId)) return
  const t = e.changedTouches[0]
  if (!t) return
  touchId = t.identifier
  tapX = t.clientX
  tapY = t.clientY
  tapT = performance.now()
  // Idle: a tap starts (on touchend), a swipe does nothing.
  if (!playing() || paused.value) return
  e.preventDefault()
  pointerX = cellX(t.clientX)
  pointerFire = true
  queuedShot = true
}

function onTouchMove(e: TouchEvent) {
  const t = Array.from(e.changedTouches).find(q => q.identifier === touchId)
  if (!t || !pointerFire) return
  e.preventDefault()
  pointerX = cellX(t.clientX)
}

function onTouchEnd(e: TouchEvent) {
  const t = Array.from(e.changedTouches).find(q => q.identifier === touchId)
  if (!t) return
  const tap = Math.hypot(t.clientX - tapX, t.clientY - tapY) < 15 && performance.now() - tapT < 400
  if (tap && !playing() && !paused.value && !isInteractive(e.target) && (!game || !game.over || deathEmitted)) startGame()
  touchId = null
  pointerFire = false
  pointerX = null
  lastTouchEnd = performance.now()
}

function onTouchCancel(e: TouchEvent) {
  if (Array.from(e.changedTouches).some(q => q.identifier === touchId)) clearInput()
}

function onVisibility() {
  if (document.hidden) clearInput()
}

let resizeT: ReturnType<typeof setTimeout> | null = null
function onResize() {
  if (resizeT) clearTimeout(resizeT)
  resizeT = setTimeout(() => { resizeT = null; setupCanvas() }, 150)
}

defineExpose({ togglePause, quitToGameOver, startGame })

onMounted(() => {
  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  labBot = import.meta.dev && new URLSearchParams(location.search).has('bot')
  const spec = dailySpecimenFor(osloDateKey())
  emit('dailyInfo', {
    dateKey: spec.dateKey,
    latinName: spec.latinName,
    trait: spec.trait,
    parCut: spec.parCut,
  })
  setupCanvas()
  if (game) startDemo(game)
  place()
  running = true
  lastT = performance.now()
  raf = requestAnimationFrame(frame)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('resize', onResize)
  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mousedown', onMouseDown)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('touchstart', onTouchStart, { passive: false })
  window.addEventListener('touchmove', onTouchMove, { passive: false })
  window.addEventListener('touchend', onTouchEnd)
  window.addEventListener('touchcancel', onTouchCancel)
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', onVisibility)
})

onBeforeUnmount(() => {
  running = false
  unparkRadio()
  if (resizeT) clearTimeout(resizeT)
  if (raf) cancelAnimationFrame(raf)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mousedown', onMouseDown)
  window.removeEventListener('mouseup', onMouseUp)
  window.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchmove', onTouchMove)
  window.removeEventListener('touchend', onTouchEnd)
  window.removeEventListener('touchcancel', onTouchCancel)
  window.removeEventListener('blur', clearInput)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<style scoped>
/* Full-viewport playfield behind the landing overlay. */
.invasive-canvas {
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
