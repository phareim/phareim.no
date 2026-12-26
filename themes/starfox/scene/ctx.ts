/**
 * The flight scene's shared context (OPERATION NIGHTLIGHT, 2026-09-25).
 *
 * Flight.vue was one 3000-line file; the scene now lives in ./scene as
 * systems that share one `Ctx`: the three.js scene and camera, the run's
 * state (score, hull, sector, phase, arsenal), the game clock, and a
 * reference to every other system. Each system is built with
 * `createX(ctx)` and hung on the context (`ctx.enemies = createEnemies(ctx)`),
 * so systems call each other through `ctx` at run time and only import
 * each other's types (no import cycles).
 *
 * Units: world units, the ship at z = 0 flying toward −z, the ground at
 * y = −5; the lane is ±`laneX` across (11 wide screens, 6.5 portrait) and
 * LANE_Y_LO…LANE_Y_HI high. `ctx.now` is the game clock in seconds: it
 * stops while paused, so every timer (invulnerability, respawns, the
 * intercom) freezes with the world.
 *
 * `ctx.out` is how the scene talks to the Vue shell (Flight.vue turns
 * the calls into emits for Landing.vue). Nothing in the frame loop
 * allocates: pools are built up front, per-frame scratch lives here.
 */
import type * as THREE from 'three'
import type { SectorPhase, WingId } from '../balance'
import type { ArsenalState, ThrustMode } from '../arsenal'
import type { MedalRank } from '../medals'
import type { Speaker } from '../story'
import { playNoise, playTone } from '~/composables/useSound'
import type { Env } from './env'
import type { Obstacles } from './obstacles'
import type { Shots } from './shots'
import type { Fx } from './fx'
import type { Player } from './player'
import type { Squad } from './squad'
import type { Enemies } from './enemies'
import type { Pickups } from './pickups'
import type { Boss } from './boss'
import type { Phantom } from './phantom'
import type { StoryGlue } from './storyGlue'
import type { Encounters } from './encounter'
import type { SetPieces } from './setpieces'
import type { Run } from './run'

export type RunMode = 'campaign' | 'scoreAttack'

export const SPAWN_Z = -230
export const KILL_Z = 18
export const GROUND_Y = -5
export const LANE_Y_LO = -1.5
export const LANE_Y_HI = 6
export const MULT_STEPS = [1, 2, 3, 4, 6, 8] as const

export interface SquadHud { id: WingId; hp: number; max: number; alive: boolean; respawn: number; trouble: boolean; sos: boolean; assist: boolean }
export interface ArsenalHud {
  laser: number; bombs: number; charge: number; shield: number; overdrive: number; wingOd: number
  thrust: number; thrustMode: ThrustMode; mult: number; streak: number; slipstream: number
  phantom: boolean; phantomT: number; volley: boolean
}
export interface SectorClearMedalView {
  sector: number
  sectorIndex: number
  name: string
  rank: MedalRank
  points: number
  score: number
  hits: number
  squadAlive: number
  squadTotal: number
  parries: number
  phantomCleared: boolean
  upgradedRank: boolean
  newBestScore: boolean
  tip: string
}
export interface DeathSummary {
  mode: RunMode
  cleared: boolean
  sector: number; index: number; loop: number; name: string; survivors: string; score: number
  deflects: number; warps: number; aces: number; rivals: number; volleys: number
  medals: { sector: number; name: string; rank: MedalRank }[]
  clearMedal: SectorClearMedalView | null
}
export interface IntercomView { id: number; who: Speaker; name: string; text: string }

/** What the scene tells the Vue shell. */
export interface Out {
  score(n: number): void
  distance(km: number): void
  health(hp: number, max: number): void
  sector(n: number, phase: SectorPhase): void
  boss(hp: number, max: number, active: boolean, name: string): void
  squad(list: SquadHud[]): void
  arsenal(a: ArsenalHud): void
  /** Per-sector mission medal ribbon emitted on boss clear. */
  medal(m: SectorClearMedalView): void
  /** A short message in the dock (pickups, ALL GOLD). */
  toast(text: string): void
  /** A blinking warning in the dock (BEHIND). */
  alert(text: string): void
  /** A terse wingman callout in the dock ('HERON ▶ ENGAGING'). */
  callout(text: string): void
  /** Sector title card, e.g. 'SECTOR 2 · WHISPER WOODS'. */
  title(card: string): void
  intercom(line: IntercomView | null): void
  intercomShown(n: number): void
  started(mode: RunMode): void
  restart(mode: RunMode): void
  over(): void
  death(s: DeathSummary): void
}

/** Throttled sound effects (lasers and kills fire several times a second). */
export interface Sfx {
  laser(): void
  boom(big?: boolean): void
  zap(): void
  tick(): void
  hit(): void
  ring(): void
  powerup(): void
  roll(): void
  charge(): void
  beam(): void
  deflect(perfect?: boolean): void
  lock(): void
  boost(): void
  brake(): void
  warp(): void
  weakHit(): void
  phaseShift(): void
  assist(): void
  rollSmash(): void
  volley(): void
  shadowArrive(): void
  medal(ace?: boolean): void
}

export interface Ctx {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  glowTex: THREE.Texture
  rng: () => number
  reduced: boolean
  touch: boolean
  laneX: number
  portrait: boolean
  /** Game clock (s); stops while paused. */
  now: number
  // ---- the run
  started: boolean
  over: boolean
  god: boolean
  /** Debug: the wingmen hold their fire (screenshots of live enemies). */
  holdWings: boolean
  /** Runs started this page load (1 on the first). */
  runs: number
  score: number
  mult: number
  killCount: number
  streakT: number
  hp: number
  invulnUntil: number
  /** Absolute 1-based sector (6 = ECHO I's coast). */
  sector: number
  phase: SectorPhase
  phaseT: number
  worldSpeed: number
  elapsed: number
  distance: number
  arsenal: ArsenalState
  shake: number
  flash: number
  flashColor: string
  /** Tactile impact hit-stop (s); zero when reduced motion is enabled. */
  hitStop: number
  /** Active boost/brake state from player thruster step. */
  thrustMode: ThrustMode
  thrustSpeedMul: number
  thrustFov: number
  /** The three wingmen in slot order. */
  squadIds: [WingId, WingId, WingId]
  /** High score when the run began (for the `best` cue). */
  bestBefore: number
  /** MEGA COBRA went down this run: he stays gone, ECHO loops included. */
  rivalGone: boolean
  /** Main campaign (Hall of Fame) vs single-sector Score-Attack replay (local medals). */
  mode: RunMode
  /** Sector targeted by Score-Attack replay (1..5). */
  scoreAttackSector: number
  /** Per-sector performance metrics for Mission Medal grading. */
  sectorStartScore: number
  sectorKills: number
  sectorParries: number
  sectorPhantomCleared: boolean
  runMedals: { sector: number; name: string; rank: MedalRank }[]
  // ---- systems
  env: Env
  obstacles: Obstacles
  shots: Shots
  fx: Fx
  player: Player
  squad: Squad
  enemies: Enemies
  pickups: Pickups
  boss: Boss
  phantom: Phantom
  story: StoryGlue
  enc: Encounters
  sets: SetPieces
  run: Run
  out: Out
  sfx: Sfx
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export function rand(lo: number, hi: number): number {
  return lo + Math.random() * (hi - lo)
}

/** True while a run is on (started, not over). */
export function live(ctx: Ctx): boolean {
  return ctx.started && !ctx.over
}

let lastScoreSent = -1

export function addScore(ctx: Ctx, n: number): void {
  if (!live(ctx) || n <= 0) return
  const before = ctx.score
  ctx.score += n
  if (ctx.score !== lastScoreSent) {
    lastScoreSent = ctx.score
    ctx.out.score(ctx.score)
  }
  if (ctx.bestBefore > 0 && before <= ctx.bestBefore && ctx.score > ctx.bestBefore) ctx.story.cue('best')
}

export function resetScoreSent(): void {
  lastScoreSent = -1
}

/** A kill feeds the streak multiplier and scores `base × mult`. */
export function scoreKill(ctx: Ctx, base: number): void {
  ctx.killCount++
  ctx.streakT = 3
  const i = Math.min(Math.floor(ctx.killCount / 2), MULT_STEPS.length - 1)
  ctx.mult = MULT_STEPS[i] ?? 1
  addScore(ctx, base * ctx.mult)
}

export function breakStreak(ctx: Ctx): void {
  ctx.killCount = 0
  ctx.mult = 1
  ctx.streakT = 0
}

/** Brief arcade hit-stop pulse on heroic impacts (no-op under reduced motion). */
export function triggerHitStop(ctx: Ctx, secs: number): void {
  if (ctx.reduced) return
  ctx.hitStop = Math.min(0.08, Math.max(ctx.hitStop, secs))
}

interface SoundLike {
  sfx: {
    laser(): void; explosion(big?: boolean): void; enemyShoot(): void; hit(): void; ring(): void
    powerup(): void; roll(): void; charge(): void; beam(): void
  }
}

export function createSfx(sound: SoundLike, isLive: () => boolean): Sfx {
  const last = { laser: 0, boom: 0, zap: 0, tick: 0, weak: 0, lock: 0 }
  const gate = (k: keyof typeof last, ms: number): boolean => {
    if (!isLive()) return false
    const now = performance.now()
    if (now - last[k] < ms) return false
    last[k] = now
    return true
  }
  return {
    laser() { if (gate('laser', 80)) sound.sfx.laser() },
    boom(big = false) { if (gate('boom', 100)) sound.sfx.explosion(big) },
    zap() { if (gate('zap', 220)) sound.sfx.enemyShoot() },
    tick() { if (gate('tick', 90)) sound.sfx.hit() },
    hit() { if (isLive()) sound.sfx.hit() },
    ring() { if (isLive()) sound.sfx.ring() },
    powerup() { if (isLive()) sound.sfx.powerup() },
    roll() { if (isLive()) sound.sfx.roll() },
    charge() { if (isLive()) sound.sfx.charge() },
    beam() { if (isLive()) sound.sfx.beam() },
    deflect(perfect = false) {
      if (!isLive()) return
      playTone({ freq: perfect ? 1320 : 980, glideTo: perfect ? 2400 : 1520, dur: perfect ? 0.14 : 0.09, type: 'triangle', vol: 0.42 })
      if (perfect) playTone({ note: 88, dur: 0.16, type: 'sine', vol: 0.38, delay: 0.05 })
    },
    lock() {
      if (!gate('lock', 120)) return
      playTone({ freq: 1040, dur: 0.045, type: 'square', vol: 0.24 })
      playTone({ freq: 1480, dur: 0.06, type: 'square', vol: 0.26, delay: 0.045 })
    },
    boost() {
      if (!isLive()) return
      playTone({ freq: 210, glideTo: 620, dur: 0.22, type: 'sawtooth', vol: 0.26 })
      playNoise({ dur: 0.24, vol: 0.26, cutoff: 2600, highpass: 500 })
    },
    brake() {
      if (!isLive()) return
      playTone({ freq: 420, glideTo: 150, dur: 0.16, type: 'triangle', vol: 0.22 })
      playNoise({ dur: 0.18, vol: 0.22, cutoff: 1400, highpass: 350 })
    },
    warp() {
      if (!isLive()) return
      for (const [i, n] of [74, 79, 83, 86, 91].entries()) {
        playTone({ note: n, dur: 0.14, type: 'triangle', vol: 0.36, delay: i * 0.045 })
      }
      playNoise({ dur: 0.35, vol: 0.22, cutoff: 3200, highpass: 800 })
    },
    weakHit() {
      if (!gate('weak', 70)) return
      playTone({ freq: 720, glideTo: 360, dur: 0.07, type: 'square', vol: 0.3 })
      playTone({ freq: 1180, dur: 0.05, type: 'triangle', vol: 0.24, delay: 0.02 })
    },
    phaseShift() {
      if (!isLive()) return
      playTone({ freq: 130, glideTo: 65, dur: 0.45, type: 'sawtooth', vol: 0.45 })
      playTone({ note: 62, dur: 0.14, type: 'square', vol: 0.32, delay: 0.08 })
      playTone({ note: 69, dur: 0.24, type: 'square', vol: 0.35, delay: 0.2 })
    },
    assist() {
      if (!isLive()) return
      playTone({ note: 76, dur: 0.08, type: 'triangle', vol: 0.36 })
      playTone({ note: 81, dur: 0.08, type: 'triangle', vol: 0.36, delay: 0.07 })
      playTone({ note: 88, dur: 0.18, type: 'triangle', vol: 0.38, delay: 0.14 })
    },
    rollSmash() {
      if (!isLive()) return
      playTone({ freq: 440, glideTo: 920, dur: 0.11, type: 'sawtooth', vol: 0.34 })
      playNoise({ dur: 0.14, vol: 0.32, cutoff: 2200 })
    },
    volley() {
      if (!isLive()) return
      for (const [i, n] of [72, 76, 79, 84, 88].entries()) {
        playTone({ note: n, dur: 0.18, type: 'triangle', vol: 0.36, delay: i * 0.05 })
      }
      playTone({ freq: 320, glideTo: 960, dur: 0.55, type: 'sawtooth', vol: 0.24, delay: 0.12 })
    },
    shadowArrive() {
      if (!isLive()) return
      playTone({ freq: 180, glideTo: 72, dur: 0.38, type: 'sawtooth', vol: 0.4 })
      playTone({ note: 66, dur: 0.14, type: 'square', vol: 0.28, delay: 0.12 })
      playTone({ note: 63, dur: 0.28, type: 'square', vol: 0.32, delay: 0.26 })
    },
    medal(ace = false) {
      if (!isLive()) return
      const notes = ace ? [76, 80, 83, 88, 92] : [72, 76, 79, 84]
      for (const [i, n] of notes.entries()) {
        playTone({ note: n, dur: 0.16, type: 'triangle', vol: 0.36, delay: i * 0.065 })
      }
    },
  }
}
