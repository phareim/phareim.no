/**
 * Star Fox Phantom Belt — pure state, waves, Shadow Wing Rival choreography
 * and reward math for the secret Warp-Ring hyperspace detour (no three.js,
 * Vue or DOM, so tests/starfox-phantom.test.mjs runs it in plain node).
 *
 * Entering a hidden Prismatic Warp Ring during travel flashes the squad
 * into the Phantom Belt:
 *   1. entering  (0.75 s)  hyperspace rift surge
 *   2. gauntlet  (6.25 s)  dense crystal asteroid walls (≥ 2 open lanes) +
 *                          5 golden score rings woven through the gaps
 *   3. rival     (13.5 s)  dogfight with SHADOW WING, a cocky phantom ace
 *                          with unique intercom trash-talk and huge bounty
 *   4. victory   (1.4 s)   if SHADOW WING falls early: celebration & loot
 *   5. exiting   (0.85 s)  hyperspace flash back to the main sector climax
 */

import { LANES, echoMul, laneCenter } from './balance.ts'
import { TELEGRAPH_MIN } from './bosses.ts'
import { loopOf } from './ids.ts'

export type PhantomPhase = 'inactive' | 'entering' | 'gauntlet' | 'rival' | 'victory' | 'exiting'

export const PHANTOM = {
  enterTime: 0.75,
  gauntletTime: 6.25,
  rivalTime: 13.5,
  victoryTime: 1.4,
  exitTime: 0.85,
  /** Total crystal asteroid walls spawned across the gauntlet. */
  crystalWaves: 7,
  /** Seconds between crystal asteroid walls in the gauntlet. */
  crystalWaveEvery: 0.82,
  /** Score per shattered crystal asteroid (multiplied by combo). */
  crystalScore: 120,
  /** Shatter this many crystals to earn the Crystal Breaker bonus. */
  crystalBreakerTarget: 6,
  crystalBreakerBonus: 1200,
  /** Gold score rings woven through the crystal belt. */
  ringCount: 5,
  ringScore: 600,
  ringBoostMul: 1.5,
  ringHeal: 10,
  allRingsBonus: 2500,
  /** Post-return invulnerability grace (s) when warping back to the sector. */
  returnInvuln: 1.6,
  /** Speed multiplier inside the Phantom Belt rift. */
  speedMul: 1.28,
} as const

export type ShadowAttackId = 'fangBurst' | 'prismFan' | 'lanceSnipe'

export interface ShadowAttackDef {
  id: ShadowAttackId
  telegraph: number
  bolts: number
  gap: number
  spread: number
  boltMul: number
}

export const SHADOW_RIVAL = {
  baseHp: 30,
  baseBounty: 4000,
  bountyPerLoop: 1000,
  speed: 17.5,
  dodgeAfter: 0.36,
  lineX: 1.5,
  roll: 0.48,
  rollCooldown: 1.45,
  attackEvery: [1.05, 1.55] as const,
  hitCues: [0.65, 0.3] as const,
  attacks: [
    { id: 'fangBurst', telegraph: 0.45, bolts: 3, gap: 0.11, spread: 0, boltMul: 1.25 },
    { id: 'prismFan', telegraph: 0.52, bolts: 5, gap: 0, spread: 0.76, boltMul: 1.05 },
    { id: 'lanceSnipe', telegraph: 0.5, bolts: 2, gap: 0.16, spread: 0.14, boltMul: 1.42 },
  ] as readonly ShadowAttackDef[],
} as const

/** Shadow Wing Rival HP scales cleanly with ECHO loops. */
export function phantomRivalHp(sector: number): number {
  return Math.max(1, Math.round(SHADOW_RIVAL.baseHp * echoMul(sector)))
}

/** Huge bonus payout for shooting down Shadow Wing before the rift closes. */
export function phantomRivalBounty(sector: number): number {
  return SHADOW_RIVAL.baseBounty + SHADOW_RIVAL.bountyPerLoop * loopOf(sector)
}

/** Pick the next Shadow Wing attack pattern (all telegraphs >= TELEGRAPH_MIN). */
export function shadowAttackFor(step: number): ShadowAttackDef {
  const list = SHADOW_RIVAL.attacks
  const idx = ((Math.floor(step) % list.length) + list.length) % list.length
  return list[idx]!
}

/** Trigger `shadow:hit` when Shadow Wing crosses 65% or 30% HP. */
export function shadowHitCue(prevFrac: number, frac: number): string | null {
  for (const th of SHADOW_RIVAL.hitCues) {
    if (prevFrac > th && frac <= th) return 'shadow:hit'
  }
  return null
}

/**
 * Crystal asteroid wall pattern over the 5 corridor lanes (true = asteroid).
 * Every wall guarantees at least 2 adjacent or reachable open lanes AND
 * returns the centre lane of the main gap so gold score rings thread safely.
 */
export interface CrystalWall {
  lanes: boolean[]
  gapLane: number
  yNorm: number
}

const GAP_PATTERNS: readonly (readonly [number, number])[] = [
  [1, 2],
  [2, 3],
  [3, 4],
  [2, 3],
  [0, 1],
  [1, 2],
  [2, 3],
]

export function phantomCrystalWall(waveIndex: number, rng: () => number = Math.random): CrystalWall {
  const idx = ((Math.floor(waveIndex) % GAP_PATTERNS.length) + GAP_PATTERNS.length) % GAP_PATTERNS.length
  const [g0, g1] = GAP_PATTERNS[idx]!
  const lanes = new Array<boolean>(LANES).fill(true)
  lanes[g0] = false
  lanes[g1] = false
  const gapLane = rng() < 0.5 ? g0 : g1
  const yNorm = 0.25 + ((idx * 0.23 + rng() * 0.18) % 0.55)
  return { lanes, gapLane, yNorm }
}

/**
 * Normalised position (x -1..1, y 0..1) for the i-th Phantom gold score ring.
 * Paired with crystal wave `i + 1`: every ring sits squarely inside an open
 * lane of `GAP_PATTERNS[i + 1]` so threading it never collides with a crystal.
 */
export function phantomRingPos(index: number): { x: number; y: number } {
  const i = ((Math.floor(index) % PHANTOM.ringCount) + PHANTOM.ringCount) % PHANTOM.ringCount
  const waveIdx = (i + 1) % GAP_PATTERNS.length
  const [g0, g1] = GAP_PATTERNS[waveIdx]!
  const lane = i % 2 === 0 ? g0 : g1
  const ys = [0.45, 0.62, 0.36, 0.68, 0.48] as const
  return { x: laneCenter(lane), y: ys[i]! }
}

/** Aerobatic figure-8 flight path for Shadow Wing inside the rift arena. */
export function shadowWeave(
  t: number, laneX: number,
  out: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 },
): { x: number; y: number; z: number } {
  const reach = laneX * 0.78
  out.x = Math.sin(t * 1.15) * reach
  out.y = 2.4 + Math.sin(t * 2.3) * 1.9
  out.z = -46 + Math.cos(t * 0.85) * 11
  return out
}

export interface PhantomState {
  phase: PhantomPhase
  sector: number
  phaseT: number
  elapsed: number
  wavesSpawned: number
  waveTimer: number
  ringsSpawned: number
  ringsCollected: number
  allRingsPaid: boolean
  crystalsBroken: number
  crystalBonusPaid: boolean
  rivalHp: number
  rivalMaxHp: number
  rivalDefeated: boolean
  totalBonus: number
}

export interface PhantomStepEvents {
  enteredGauntlet: boolean
  spawnWave: number | null
  spawnRing: number | null
  rivalArrive: boolean
  rivalEscaped: boolean
  startExit: boolean
  finished: boolean
}

export function createPhantomState(sector = 1): PhantomState {
  const hp = phantomRivalHp(sector)
  return {
    phase: 'inactive',
    sector,
    phaseT: 0,
    elapsed: 0,
    wavesSpawned: 0,
    waveTimer: 0,
    ringsSpawned: 0,
    ringsCollected: 0,
    allRingsPaid: false,
    crystalsBroken: 0,
    crystalBonusPaid: false,
    rivalHp: hp,
    rivalMaxHp: hp,
    rivalDefeated: false,
    totalBonus: 0,
  }
}

export function beginPhantomDetour(st: PhantomState, sector: number): void {
  const hp = phantomRivalHp(sector)
  st.phase = 'entering'
  st.sector = sector
  st.phaseT = 0
  st.elapsed = 0
  st.wavesSpawned = 0
  st.waveTimer = 0.2
  st.ringsSpawned = 0
  st.ringsCollected = 0
  st.allRingsPaid = false
  st.crystalsBroken = 0
  st.crystalBonusPaid = false
  st.rivalHp = hp
  st.rivalMaxHp = hp
  st.rivalDefeated = false
  st.totalBonus = 0
}

/** Collect one Phantom Gold Score Ring. */
export function collectPhantomRing(
  st: PhantomState, boosting = false,
): { score: number; heal: number; allCleared: boolean } {
  st.ringsCollected++
  let score = Math.round(PHANTOM.ringScore * (boosting ? PHANTOM.ringBoostMul : 1))
  let allCleared = false
  if (!st.allRingsPaid && st.ringsCollected >= PHANTOM.ringCount) {
    st.allRingsPaid = true
    allCleared = true
    score += PHANTOM.allRingsBonus
  }
  st.totalBonus += score
  return { score, heal: PHANTOM.ringHeal, allCleared }
}

/** Shatter one Phantom crystal asteroid. */
export function breakPhantomCrystal(
  st: PhantomState, mult = 1,
): { score: number; breakerBonus: number } {
  st.crystalsBroken++
  const base = PHANTOM.crystalScore * Math.max(1, mult)
  let breakerBonus = 0
  if (!st.crystalBonusPaid && st.crystalsBroken >= PHANTOM.crystalBreakerTarget) {
    st.crystalBonusPaid = true
    breakerBonus = PHANTOM.crystalBreakerBonus
  }
  st.totalBonus += base + breakerBonus
  return { score: base, breakerBonus }
}

/** Damage Shadow Wing; returns defeat bounty & hit cue if triggered. */
export function damageShadowRival(
  st: PhantomState, dmg: number,
): { defeated: boolean; bounty: number; cue: string | null } {
  if (st.phase !== 'rival' || st.rivalDefeated || dmg <= 0) return { defeated: false, bounty: 0, cue: null }
  const prevFrac = st.rivalMaxHp > 0 ? st.rivalHp / st.rivalMaxHp : 0
  st.rivalHp = Math.max(0, st.rivalHp - dmg)
  const nextFrac = st.rivalMaxHp > 0 ? st.rivalHp / st.rivalMaxHp : 0
  if (st.rivalHp <= 0) {
    st.rivalDefeated = true
    st.phase = 'victory'
    st.phaseT = 0
    const bounty = phantomRivalBounty(st.sector)
    st.totalBonus += bounty
    return { defeated: true, bounty, cue: 'shadow:down' }
  }
  return { defeated: false, bounty: 0, cue: shadowHitCue(prevFrac, nextFrac) }
}

/** Advance the Phantom Belt detour clock (writes into `out`, zero allocations). */
export function stepPhantom(
  st: PhantomState, dt: number,
  out: PhantomStepEvents = {
    enteredGauntlet: false, spawnWave: null, spawnRing: null,
    rivalArrive: false, rivalEscaped: false, startExit: false, finished: false,
  },
): PhantomStepEvents {
  out.enteredGauntlet = false
  out.spawnWave = null
  out.spawnRing = null
  out.rivalArrive = false
  out.rivalEscaped = false
  out.startExit = false
  out.finished = false
  if (st.phase === 'inactive') return out

  const step = Math.max(0, dt)
  st.elapsed += step
  st.phaseT += step

  switch (st.phase) {
    case 'entering':
      if (st.phaseT >= PHANTOM.enterTime) {
        st.phase = 'gauntlet'
        st.phaseT = 0
        out.enteredGauntlet = true
      }
      break
    case 'gauntlet':
      st.waveTimer -= step
      if (st.waveTimer <= 0 && st.wavesSpawned < PHANTOM.crystalWaves) {
        out.spawnWave = st.wavesSpawned
        if (st.ringsSpawned < PHANTOM.ringCount && st.wavesSpawned > 0) {
          out.spawnRing = st.ringsSpawned
          st.ringsSpawned++
        }
        st.wavesSpawned++
        st.waveTimer = PHANTOM.crystalWaveEvery
      }
      if (st.phaseT >= PHANTOM.gauntletTime) {
        st.phase = 'rival'
        st.phaseT = 0
        out.rivalArrive = true
      }
      break
    case 'rival':
      if (st.phaseT >= PHANTOM.rivalTime) {
        st.phase = 'exiting'
        st.phaseT = 0
        out.rivalEscaped = true
        out.startExit = true
      }
      break
    case 'victory':
      if (st.phaseT >= PHANTOM.victoryTime) {
        st.phase = 'exiting'
        st.phaseT = 0
        out.startExit = true
      }
      break
    case 'exiting':
      if (st.phaseT >= PHANTOM.exitTime) {
        st.phase = 'inactive'
        st.phaseT = 0
        out.finished = true
      }
      break
  }
  return out
}

/** Sanity constant exported for tests verifying Shadow Wing telegraphs. */
export const SHADOW_TELEGRAPH_FLOOR = TELEGRAPH_MIN
