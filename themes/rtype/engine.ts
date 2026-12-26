/**
 * G-TYPE — pure horizontal shmup simulation engine.
 *
 * Framework-free, DOM-free, Audio-free and clock-free: `stepGame(g, dt, input)`
 * advances the entire world deterministically with an injected RNG, emitting
 * structured events for `Shooter.vue` (particles, shockwaves, SFX, HUD emits).
 *
 * Geometry is in world CSS px: ship always flies +x (left -> right), ceiling
 * is low y, floor is high y. On portrait phones the stage turns the scene 90°
 * so +x points up; only input mapping and HUD uprightness know about rotation.
 */

// ---------------------------------------------------------------------------
// Constants & tuning
// ---------------------------------------------------------------------------

export const LIVES_START = 3
export const MAX_LIVES = 5
export const SHIP_SPEED = 430
export const SHIP_RAPID_SPEED = 505
export const BULLET_SPEED = 820
export const FIRE_INTERVAL = 0.155
export const FIRE_INTERVAL_RAPID = 0.085
export const CRYSTAL_INTERVAL = 0.28
export const MISSILE_INTERVAL = 0.62
export const TERRAIN_STEP = 64
export const SECTOR_DURATION = 42 // seconds of sector flight before boss warning
export const BOSS_WARNING_TIME = 2.2
export const MULT_STEPS = [1, 2, 3, 4, 6, 8] as const

export const WAVE_TIERS = [
  { tier: 1 as const, name: 'PULSE WAVE', time: 0.55, width: 34, damage: 5, speed: 940, shake: 0.4, flash: 0.12, hitstop: 0 },
  { tier: 2 as const, name: 'PLASMA TORPEDO', time: 1.15, width: 62, damage: 11, speed: 1020, shake: 0.72, flash: 0.22, hitstop: 0.035 },
  { tier: 3 as const, name: 'NOVA CANNON', time: 1.85, width: 96, damage: 22, speed: 1120, shake: 1.0, flash: 0.34, hitstop: 0.055 },
] as const

export const QUICK_CHARGE_MUL = 0.6

export type CrystalType = 'red' | 'blue' | 'yellow'
export type SubWeaponType = 'missiles' | 'rapid' | 'quick'
export type PickupKind = CrystalType | SubWeaponType
export type ForceMode = 'front' | 'rear' | 'launched' | 'returning'
export type DockSide = 'front' | 'rear'
export type GameMode = 'campaign' | 'boss_rush'
export type BossKind = 'dobkera' | 'dreadnought' | 'hydra' | 'seraph' | 'hyperion' | 'leviathan'
export type EnemyKind =
  | 'drone' | 'weaver' | 'hex' | 'gunship' | 'pow' | 'turret'
  | 'shielder' | 'stalker' | 'mine' | 'serpent'
  | 'railgun' | 'sweeper' | 'hunter'
export type TerrainStyle = 'cavern' | 'foundry' | 'hive' | 'citadel' | 'reactor' | 'void'
export type MedalId = 'pod_master' | 'one_life_sector' | 'resonance_kill'

export interface MedalSpec {
  id: MedalId
  label: string
  short: string
  color: string
  bonus: number
}

export const MEDAL_SPECS: Record<MedalId, MedalSpec> = {
  pod_master: { id: 'pod_master', label: 'POD MASTER', short: 'POD', color: '#2ff3ff', bonus: 1000 },
  one_life_sector: { id: 'one_life_sector', label: 'ONE-LIFE SECTOR', short: '1-LIFE', color: '#ffd23f', bonus: 1500 },
  resonance_kill: { id: 'resonance_kill', label: 'RESONANCE KILL', short: 'RES', color: '#ff8ae0', bonus: 1000 },
}

export const ALL_MEDALS: readonly MedalId[] = ['pod_master', 'one_life_sector', 'resonance_kill']

export interface PickupSpec {
  kind: PickupKind
  isCrystal: boolean
  letter: string
  label: string
  short: string
  color: string
}

export const PICKUP_SPECS: Record<PickupKind, PickupSpec> = {
  red: { kind: 'red', isCrystal: true, letter: 'R', label: 'R · HELIX LASER', short: 'HELIX', color: '#ff3b5c' },
  blue: { kind: 'blue', isCrystal: true, letter: 'B', label: 'B · REFLECT LASER', short: 'REFLECT', color: '#2ff3ff' },
  yellow: { kind: 'yellow', isCrystal: true, letter: 'Y', label: 'Y · GROUND FLAME', short: 'GROUND', color: '#ffd23f' },
  missiles: { kind: 'missiles', isCrystal: false, letter: 'M', label: 'M · HOMING MISSILES', short: 'MISSILES', color: '#ff8a3d' },
  rapid: { kind: 'rapid', isCrystal: false, letter: 'S', label: 'S · RAPID THRUST', short: 'RAPID', color: '#3fd8b0' },
  quick: { kind: 'quick', isCrystal: false, letter: 'W', label: 'W · QUICK CHARGE', short: 'QUICK', color: '#ff8ae0' },
}

export const PICKUP_CYCLE: readonly PickupKind[] = ['red', 'missiles', 'blue', 'rapid', 'yellow', 'quick']

export interface SectorDef {
  id: number
  code: string
  name: string
  subtitle: string
  bossKind: BossKind
  bossName: string
  baseScroll: number
  minGap: number
  hasLaserGates: boolean
  hasRearStalkers: boolean
  hasMines: boolean
  hasSerpents: boolean
  hasRailguns: boolean
  hasSweepers: boolean
  hasHunters: boolean
  hasCollapsingCorridors: boolean
  terrainStyle: TerrainStyle
}

export const SECTORS: readonly SectorDef[] = [
  {
    id: 0, code: 'S1', name: 'SHRINE CAVERNS', subtitle: 'CRYSTAL SUBTERRANEAN',
    bossKind: 'dobkera', bossName: 'DOBKERA-PRIME',
    baseScroll: 175, minGap: 0.58,
    hasLaserGates: false, hasRearStalkers: false, hasMines: false, hasSerpents: false,
    hasRailguns: false, hasSweepers: false, hasHunters: false, hasCollapsingCorridors: false,
    terrainStyle: 'cavern',
  },
  {
    id: 1, code: 'S2', name: 'IRON FOUNDRY', subtitle: 'ORBITAL WARSHIP DOCK',
    bossKind: 'dreadnought', bossName: 'AEGIS DREADNOUGHT',
    baseScroll: 195, minGap: 0.56,
    hasLaserGates: true, hasRearStalkers: false, hasMines: false, hasSerpents: false,
    hasRailguns: false, hasSweepers: false, hasHunters: false, hasCollapsingCorridors: false,
    terrainStyle: 'foundry',
  },
  {
    id: 2, code: 'S3', name: 'SPORE SANCTUM', subtitle: 'BIOMECHANICAL HIVE',
    bossKind: 'hydra', bossName: 'HYDRA MATRIX',
    baseScroll: 205, minGap: 0.54,
    hasLaserGates: false, hasRearStalkers: true, hasMines: true, hasSerpents: true,
    hasRailguns: false, hasSweepers: false, hasHunters: false, hasCollapsingCorridors: false,
    terrainStyle: 'hive',
  },
  {
    id: 3, code: 'S4', name: 'OBLIVION CORE', subtitle: 'PRISM SANCTUARY',
    bossKind: 'seraph', bossName: 'OMEGA SERAPH',
    baseScroll: 220, minGap: 0.52,
    hasLaserGates: true, hasRearStalkers: true, hasMines: true, hasSerpents: true,
    hasRailguns: false, hasSweepers: false, hasHunters: false, hasCollapsingCorridors: false,
    terrainStyle: 'citadel',
  },
  {
    id: 4, code: 'S5', name: 'NEON REACTOR', subtitle: 'THERMAL COOLANT CORE',
    bossKind: 'hyperion', bossName: 'HYPERION CORE',
    baseScroll: 232, minGap: 0.52,
    hasLaserGates: true, hasRearStalkers: false, hasMines: false, hasSerpents: false,
    hasRailguns: true, hasSweepers: true, hasHunters: false, hasCollapsingCorridors: false,
    terrainStyle: 'reactor',
  },
  {
    id: 5, code: 'S6', name: 'VOID CITADEL', subtitle: 'COLLAPSING MONOLITH',
    bossKind: 'leviathan', bossName: 'ARCHON LEVIATHAN',
    baseScroll: 245, minGap: 0.50,
    hasLaserGates: false, hasRearStalkers: true, hasMines: true, hasSerpents: true,
    hasRailguns: true, hasSweepers: false, hasHunters: true, hasCollapsingCorridors: true,
    terrainStyle: 'void',
  },
]

// ---------------------------------------------------------------------------
// Deterministic RNG
// ---------------------------------------------------------------------------

export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export interface Ship {
  x: number
  y: number
  vx: number
  vy: number
  alive: boolean
  invulnUntil: number
  respawnAt: number
}

export interface ForcePod {
  mode: ForceMode
  dockSide: DockSide
  level: 1 | 2 | 3
  crystal: CrystalType | null
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  launchGrace: number
  flipT: number
  dockFlash: number
  absorbFlash: number
  ramCooldown: number
}

export interface OrbitalBit {
  side: -1 | 1
  x: number
  y: number
  angle: number
}

export interface PlayerBullet {
  id: number
  kind: 'pulse' | 'helix' | 'reflect' | 'ground' | 'missile' | 'bit'
  x: number
  y: number
  vx: number
  vy: number
  damage: number
  pierce: number
  hitIds: Set<number>
  color: string
  life: number
  age: number
  // Helix
  baseY?: number
  amp?: number
  phase?: number
  // Reflect
  bounces?: number
  trail?: { x: number; y: number }[]
  // Ground crawler
  crawling?: 'ceil' | 'floor' | null
  crawlDir?: number
}

export interface WaveBeam {
  id: number
  tier: 1 | 2 | 3
  x: number
  y: number
  vx: number
  width: number
  damage: number
  life: number
  maxLife: number
  t: number
  hitIds: Set<number>
  amplified: boolean
  ampX?: number
  ampY?: number
}

export interface EnemyBullet {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: string
  homing?: boolean
  life: number
}

export interface Enemy {
  id: number
  kind: EnemyKind
  x: number
  y: number
  vx: number
  vy: number
  size: number
  hp: number
  maxHp: number
  t: number
  score: number
  flash: number
  phase: number
  // Formation bonus tracking
  formationId?: number
  // Weaver
  baseY?: number
  amp?: number
  freq?: number
  // Gunship / turret
  parked?: boolean
  shotT?: number
  telegraphT?: number
  side?: 'ceil' | 'floor'
  aimAngle?: number
  // Shielder
  shielded?: boolean
  // Serpent chain
  serpentGroupId?: number
  serpentIndex?: number
  isHead?: boolean
  // Magnetic Rail Cannon (S5/S6)
  railWarnT?: number
  railTargetY?: number
  // Laser Sweeper (S5)
  sweepAngle?: number
  sweepDir?: number
  sweepWarnT?: number
  sweepActiveT?: number
  // Void Hunter (S6)
  dashT?: number
  // POW drop
  dropKind?: PickupKind
}

export interface LaserGate {
  id: number
  x: number
  cycleT: number
  period: number
  warnDur: number
  activeDur: number
  state: 'idle' | 'warn' | 'active'
  passed: boolean
}

export interface EdgeWarning {
  id: number
  side: 'left' | 'right'
  y: number
  t: number
  duration: number
  spawned: boolean
  enemyKind: 'stalker'
}

export type BossPartKind =
  | 'clawTop' | 'clawBot' | 'turretTop' | 'missileBot'
  | 'shield' | 'node' | 'pylonTop' | 'pylonBot'
  | 'coolRod' | 'pincerTop' | 'pincerBot'

export type PincerJoustState = 'attached' | 'telegraph' | 'lunge' | 'stunned' | 'return'

export interface BossPart {
  id: number
  kind: BossPartKind
  label: string
  ox: number
  oy: number
  orbitAngle?: number
  orbitRadius?: number
  x: number
  y: number
  r: number
  hp: number
  maxHp: number
  alive: boolean
  flash: number
  shotT: number
  score: number
  blocksCore?: boolean
  // Detachable Force-jousting pincers (Archon Leviathan)
  joustState?: PincerJoustState
  joustT?: number
  joustVx?: number
  joustVy?: number
  joustCooldown?: number
}

export interface BossLaser {
  id: number
  x: number
  y: number
  angle: number
  sweepRate?: number
  width: number
  warnT: number
  maxWarn: number
  activeT: number
  maxActive: number
  color: string
  fromPartId?: number
}

export interface Boss {
  id: number
  kind: BossKind
  name: string
  x: number
  y: number
  targetX: number
  coreR: number
  bodyR: number
  hp: number
  maxHp: number
  phase: 1 | 2 | 3
  t: number
  entering: boolean
  flash: number
  shotT: number
  burstT: number
  laserT: number
  spawnT: number
  sweepSign: number
  overheated: boolean
  parts: BossPart[]
  lasers: BossLaser[]
  tail: { x: number; y: number }[]
  ring: { r: number; angle: number; gap: number; broken: boolean } | null
}

export interface Pickup {
  id: number
  kind: PickupKind
  x: number
  y: number
  vy: number
  life: number
  t: number
}

export interface Star {
  x: number
  y: number
  layer: 0 | 1 | 2
}

export interface Upgrades {
  missiles: boolean
  rapid: boolean
  quick: boolean
}

export interface Callout {
  text: string
  x: number
  y: number
  color: string
  t: number
  maxT: number
}

export interface Banner {
  title: string
  subtitle: string
  color: string
  t: number
  maxT: number
}

export interface MedalToast {
  id: MedalId
  label: string
  color: string
  bonus: number
  t: number
  maxT: number
}

// ---------------------------------------------------------------------------
// Events (consumed by Shooter.vue for audio, particles, flashes & Vue emits)
// ---------------------------------------------------------------------------

export type GameEvent =
  | { type: 'shoot'; rapid: boolean }
  | { type: 'crystalFire'; crystal: CrystalType }
  | { type: 'missileFire' }
  | { type: 'chargeTier'; tier: 1 | 2 | 3 }
  | { type: 'waveCannon'; tier: 1 | 2 | 3; x: number; y: number }
  | { type: 'resonanceAmplify'; tier: 2 | 3; x: number; y: number; mult: number }
  | { type: 'forceLaunch'; side: DockSide; x: number; y: number }
  | { type: 'forceRecall'; x: number; y: number }
  | { type: 'forceDock'; side: DockSide; x: number; y: number }
  | { type: 'forceAbsorb'; x: number; y: number }
  | { type: 'forceJoust'; label: string; x: number; y: number; damage: number }
  | { type: 'reflectBounce'; x: number; y: number }
  | { type: 'shieldClank'; x: number; y: number }
  | { type: 'railFire'; x: number; y: number }
  | { type: 'enemyHit'; x: number; y: number }
  | { type: 'enemyKill'; kind: EnemyKind; x: number; y: number; heavy: boolean; score: number }
  | { type: 'formationClear'; x: number; y: number; bonus: number }
  | { type: 'enemyShoot'; x: number; y: number }
  | { type: 'pickup'; kind: PickupKind; levelUp: boolean; level: number; x: number; y: number }
  | { type: 'multUp'; mult: number; x: number; y: number }
  | { type: 'extraLife'; lives: number }
  | { type: 'medal'; id: MedalId; label: string; bonus: number }
  | { type: 'playerHit'; x: number; y: number; lives: number; gameOver: boolean }
  | { type: 'bossWarning'; name: string; sector: number }
  | { type: 'bossPartBreak'; label: string; x: number; y: number; score: number }
  | { type: 'bossPhase'; phase: 2 | 3; name: string; x: number; y: number }
  | { type: 'bossLaserFire'; x: number; y: number }
  | { type: 'bossKill'; name: string; x: number; y: number; score: number; nextSector: number; loop: number }
  | { type: 'bossRushResupply'; x: number; y: number }
  | { type: 'bossRushClear'; score: number; time: number }
  | { type: 'sectorEnter'; sector: number; loop: number; name: string; subtitle: string }
  | { type: 'deathEmit' }

// ---------------------------------------------------------------------------
// Menus (pure state machine shared by Shooter.vue and unit tests)
// ---------------------------------------------------------------------------

export type MenuKind = 'title' | 'help' | 'pause'

export interface MenuItem {
  id: string
  label: string
}

export interface MenuState {
  kind: MenuKind
  items: readonly MenuItem[]
  index: number
}

export const MENUS: Record<MenuKind, readonly MenuItem[]> = {
  title: [{ id: 'start', label: 'START' }, { id: 'help', label: 'HOW TO PLAY' }],
  help: [{ id: 'back', label: 'BACK' }],
  pause: [{ id: 'resume', label: 'RESUME' }, { id: 'restart', label: 'RESTART' }, { id: 'quit', label: 'QUIT RUN' }],
}

export function makeMenu(kind: MenuKind | null, index = 0): MenuState | null {
  if (!kind) return null
  const items = MENUS[kind]
  return { kind, items, index: ((index % items.length) + items.length) % items.length }
}

export function stepMenuIndex(menu: MenuState, delta: number): MenuState {
  const n = menu.items.length
  return { ...menu, index: (menu.index + delta + n) % n }
}

// ---------------------------------------------------------------------------
// Input & Game state
// ---------------------------------------------------------------------------

export interface StepInput {
  mx?: number // -1..1 world x (forward)
  my?: number // -1..1 world y (lateral)
  touchTarget?: { x: number; y: number } | null
  firing?: boolean
}

export interface GameState {
  W: number
  H: number
  portrait: boolean
  bandBottom: number
  rng: Rng
  nextId: number

  mode: GameMode
  started: boolean
  demo: boolean
  gameOver: boolean
  deathAt: number
  deathEmitted: boolean

  t: number // simulation clock (s)
  elapsed: number // total active time (s)
  sectorIdx: number // 0..5
  prevSectorIdx: number
  sectorBlend: number // 0..1 transition blend
  sectorElapsed: number // time in current sector (s)
  loop: number // 1+
  waveStep: number
  spawnT: number
  powTimer: number
  gateTimer: number
  bossWarningT: number
  bossOpen: number // 0..1 smooth terrain widening during boss
  lastWorldSpeed: number

  // Boss Rush progression
  rushBossIndex: number
  rushTime: number
  rushCompleted: boolean
  rushNextBossT: number
  rushResupplyDone: boolean

  score: number
  nextExtraLifeAt: number
  distPx: number
  lives: number
  multIdx: number
  mult: number
  killCount: number

  // Run Medals & mastery telemetry
  medals: MedalId[]
  medalToast: MedalToast | null
  sectorNoHit: boolean
  rushNoHitStreak: number
  podKills: number
  podAbsorbs: number
  podJousts: number
  resonanceKills: number
  resonanceCount: number

  hitstopT: number
  shake: number
  beamShakeT: number
  screenFlash: number
  screenFlashColor: string

  scrollX: number
  terrainPhase: number
  terrainSeedA: number
  terrainSeedB: number

  ship: Ship
  force: ForcePod
  bits: OrbitalBit[]
  upgrades: Upgrades
  pickupCycleIdx: number

  fireT: number
  crystalT: number
  missileT: number
  fireAlt: boolean
  chargeT: number
  lastChargeTier: 0 | 1 | 2 | 3

  bullets: PlayerBullet[]
  beams: WaveBeam[]
  ebullets: EnemyBullet[]
  enemies: Enemy[]
  formationCounts: Map<number, { alive: number; total: number }>
  gates: LaserGate[]
  edgeWarnings: EdgeWarning[]
  boss: Boss | null
  pickups: Pickup[]
  stars: Star[]
  callouts: Callout[]
  banner: Banner | null
  events: GameEvent[]
}

export interface CreateOpts {
  W?: number
  H?: number
  portrait?: boolean
  bandBottom?: number
  rng?: Rng
}

// ---------------------------------------------------------------------------
// Helpers: bounds, terrain, charge
// ---------------------------------------------------------------------------

export function shipMinX(g: GameState): number {
  return g.portrait && g.bandBottom ? g.bandBottom + 36 : 20
}

export function shipMaxY(g: GameState): number {
  return !g.portrait && g.bandBottom ? g.H - g.bandBottom - 36 : g.H - 20
}

export function currentSector(g: GameState): SectorDef {
  return SECTORS[g.sectorIdx % SECTORS.length]!
}

export function chargeTimeForTier(g: GameState, tier: 1 | 2 | 3): number {
  const base = WAVE_TIERS[tier - 1]!.time
  return g.upgrades.quick ? base * QUICK_CHARGE_MUL : base
}

export function currentChargeTier(g: GameState): 0 | 1 | 2 | 3 {
  if (g.chargeT >= chargeTimeForTier(g, 3)) return 3
  if (g.chargeT >= chargeTimeForTier(g, 2)) return 2
  if (g.chargeT >= chargeTimeForTier(g, 1)) return 1
  return 0
}

export function chargeFraction(g: GameState): number {
  const maxT = chargeTimeForTier(g, 3)
  return clamp(g.chargeT / Math.max(0.01, maxT), 0, 1)
}

/** Crisp 0..1 progress through the active sector (or Boss Rush gauntlet). */
export function sectorProgress(g: GameState): number {
  if (g.mode === 'boss_rush') {
    const done = g.rushCompleted ? SECTORS.length : g.rushBossIndex
    return clamp(done / SECTORS.length, 0, 1)
  }
  if (g.boss || g.bossWarningT > 0) return 1
  return clamp(g.sectorElapsed / SECTOR_DURATION, 0, 1)
}

/** True when a launched Force Pod is aligned in front to amplify a Tier-2/3 Wave Cannon. */
export function canResonatePreview(g: GameState): boolean {
  if (!g.started || g.gameOver || !g.ship.alive) return false
  if (currentChargeTier(g) < 2) return false
  const f = g.force
  if (f.mode !== 'launched' && f.mode !== 'returning') return false
  return f.x > g.ship.x + 16 && Math.abs(f.y - g.ship.y) < 46
}

export function gapFrac(g: GameState): number {
  if (!g.started) return 0.9
  const sec = currentSector(g)
  const prog = clamp(g.sectorElapsed / SECTOR_DURATION, 0, 1)
  const baseGap = 0.84 - prog * (0.84 - sec.minGap)
  // Smoothly open into a spacious boss arena during boss warning & boss fight.
  return baseGap + (0.88 - baseGap) * g.bossOpen
}

function centerY(g: GameState): number {
  const amp = 0.055 * (1 - g.bossOpen * 0.7)
  return g.H * 0.5 + Math.sin(g.scrollX * 0.0015 + 1.3) * g.H * amp
}

function noiseY(g: GameState, wx: number, seed: number): number {
  return Math.sin(wx * 0.004 + seed + g.terrainPhase)
    + 0.5 * Math.sin(wx * 0.009 + seed * 1.7 + g.terrainPhase * 1.3)
    + 0.25 * Math.sin(wx * 0.021 + seed * 2.3 + g.terrainPhase * 0.7)
}

function rawWallAt(g: GameState, sx: number, side: 'ceil' | 'floor'): number {
  const wx = sx + g.scrollX
  if (!g.started) {
    const base = side === 'ceil' ? g.H * 0.06 : g.H * 0.94
    return base + Math.sin(wx * 0.004 + g.terrainPhase + (side === 'floor' ? 2 : 0)) * g.H * 0.015
  }
  const gap = g.H * gapFrac(g)
  const c = centerY(g)
  const seed = side === 'ceil' ? g.terrainSeedA : g.terrainSeedB
  let n = noiseY(g, wx, seed)
  const style = currentSector(g).terrainStyle
  if (style === 'foundry') {
    // Stepped industrial bulkheads.
    n = Math.round(n * 2.5) / 2.5
  } else if (style === 'hive') {
    // Rhythmic organic chambers.
    n = Math.sin(wx * 0.0085 + seed) * 1.15 + Math.cos(wx * 0.017) * 0.35
  } else if (style === 'citadel') {
    // Sharp angular monolith ridges.
    const tri = Math.abs(((wx * 0.004 + seed) % 2 + 2) % 2 - 1) * 2 - 1
    n = tri * 0.9 + Math.sin(wx * 0.013 + seed) * 0.45
  } else if (style === 'reactor') {
    // Stepped coolant manifold chambers with pulsing conduit bays.
    const bay = Math.round(Math.sin(wx * 0.0065 + seed) * 2) / 2
    n = bay * 0.95 + Math.sin(wx * 0.019 + g.t * 1.6) * 0.25
  } else if (style === 'void') {
    // Collapsing monolithic corridors: rhythmic jagged pillars that breathe inward!
    const pillar = Math.round(Math.sin(wx * 0.007 + seed) * 1.5) / 1.5
    const collapse = Math.sin(wx * 0.0055 - g.t * 1.45) * 0.72 * (1 - g.bossOpen * 0.9)
    n = pillar * 0.85 + (side === 'ceil' ? Math.abs(collapse) : -Math.abs(collapse))
  }
  const amp = g.H * 0.042 * (1 - g.bossOpen * 0.65)
  return c + (side === 'ceil' ? -gap / 2 : gap / 2) + n * amp
}

/** World-anchored linear-interpolated wall edge — identical to rendered columns. */
export function wallYAt(g: GameState, sx: number, side: 'ceil' | 'floor'): number {
  const wx = sx + g.scrollX
  const col = Math.floor(wx / TERRAIN_STEP)
  const t = wx / TERRAIN_STEP - col
  const style = currentSector(g).terrainStyle
  const peakScale = !g.started
    ? 0.03
    : (style === 'foundry' ? 0.042 : style === 'reactor' ? 0.05 : style === 'citadel' || style === 'void' ? 0.075 : 0.065) * (1 - g.bossOpen * 0.75)

  const sample = (n: number) => {
    const x = n * TERRAIN_STEP - g.scrollX
    const raw = rawWallAt(g, x, side)
    const peak = hash(n * 7 + (side === 'ceil' ? 31 : 79)) ** 3
    return raw + (side === 'ceil' ? 1 : -1) * peak * g.H * peakScale
  }
  const val = sample(col) * (1 - t) + sample(col + 1) * t
  // Hard safety clamp so corridor is always navigable (>= 34% H).
  const minBound = g.H * 0.03
  const maxCeil = g.H * 0.33
  const minFloor = g.H * 0.67
  const maxBound = g.H * 0.97
  return side === 'ceil' ? clamp(val, minBound, maxCeil) : clamp(val, minFloor, maxBound)
}

export function ceilYAt(g: GameState, x: number): number {
  return wallYAt(g, x, 'ceil')
}

export function floorYAt(g: GameState, x: number): number {
  return wallYAt(g, x, 'floor')
}

export function insideTerrain(g: GameState, x: number, y: number, r: number): boolean {
  return [-r, 0, r].some(dx => y - r < ceilYAt(g, x + dx) || y + r > floorYAt(g, x + dx))
}

export function corridorClampY(g: GameState, y: number, x: number, pad = 22): number {
  const lo = ceilYAt(g, x) + pad
  const hi = floorYAt(g, x) - pad
  if (lo > hi) return (lo + hi) / 2
  return clamp(y, lo, hi)
}

export function difficulty(g: GameState) {
  const m = g.distPx / 50
  const sec = currentSector(g)
  const loopMul = 1 + (g.loop - 1) * 0.28
  const world = Math.min(370, (sec.baseScroll + Math.min(115, g.sectorElapsed * 2.1)) * (1 + (g.loop - 1) * 0.12))
  const spawnEvery = Math.max(0.55, (1.42 - g.sectorIdx * 0.1 - g.sectorElapsed * 0.006) / loopMul)
  const speedMul = (1.05 + g.sectorIdx * 0.08 + Math.min(0.45, g.sectorElapsed / 140)) * loopMul
  const hpBonus = Math.floor(g.sectorIdx * 0.5 + (g.loop - 1) * 2)
  const eshot = Math.min(360, (175 + g.sectorIdx * 24 + Math.min(80, g.sectorElapsed * 1.4)) * loopMul)
  return { m, world, spawnEvery, speedMul, hpBonus, eshot, loopMul }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

function makeStars(W: number, H: number, rng: Rng): Star[] {
  const stars: Star[] = []
  for (let i = 0; i < 55; i++) stars.push({ x: rng() * W, y: rng() * H, layer: 0 })
  for (let i = 0; i < 30; i++) stars.push({ x: rng() * W, y: rng() * H, layer: 1 })
  for (let i = 0; i < 16; i++) stars.push({ x: rng() * W, y: rng() * H, layer: 2 })
  return stars
}

function makeForce(shipX: number, shipY: number): ForcePod {
  return {
    mode: 'front',
    dockSide: 'front',
    level: 1,
    crystal: null,
    x: shipX + 28,
    y: shipY,
    vx: 0,
    vy: 0,
    angle: 0,
    launchGrace: 0,
    flipT: 0,
    dockFlash: 0,
    absorbFlash: 0,
    ramCooldown: 0,
  }
}

export function createGame(opts: CreateOpts = {}): GameState {
  const W = opts.W ?? 900
  const H = opts.H ?? 500
  const rng = opts.rng ?? Math.random
  const portrait = opts.portrait ?? false
  const bandBottom = opts.bandBottom ?? 0
  const sx = Math.max(portrait && bandBottom ? bandBottom + 36 : 20, 48, W * 0.18)
  const sy = H / 2
  const g: GameState = {
    W, H, portrait, bandBottom, rng, nextId: 1,
    mode: 'campaign',
    started: false, demo: true, gameOver: false, deathAt: 0, deathEmitted: false,
    t: 0, elapsed: 0, sectorIdx: 0, prevSectorIdx: 0, sectorBlend: 1, sectorElapsed: 0, loop: 1,
    waveStep: 0, spawnT: 1.0, powTimer: 5.5, gateTimer: 9, bossWarningT: 0, bossOpen: 0, lastWorldSpeed: 100,
    rushBossIndex: 0, rushTime: 0, rushCompleted: false, rushNextBossT: 0, rushResupplyDone: false,
    score: 0, nextExtraLifeAt: 15000, distPx: 0, lives: LIVES_START, multIdx: 0, mult: 1, killCount: 0,
    medals: [], medalToast: null, sectorNoHit: true, rushNoHitStreak: 0,
    podKills: 0, podAbsorbs: 0, podJousts: 0, resonanceKills: 0, resonanceCount: 0,
    hitstopT: 0, shake: 0, beamShakeT: 0, screenFlash: 0, screenFlashColor: '#2ff3ff',
    scrollX: 0, terrainPhase: 0, terrainSeedA: 1.7 + rng() * 5, terrainSeedB: 4.2 + rng() * 5,
    ship: { x: sx, y: sy, vx: 0, vy: 0, alive: true, invulnUntil: 0, respawnAt: 0 },
    force: makeForce(sx, sy),
    bits: [],
    upgrades: { missiles: false, rapid: false, quick: false },
    pickupCycleIdx: 0,
    fireT: FIRE_INTERVAL, crystalT: 0, missileT: 0, fireAlt: false, chargeT: 0, lastChargeTier: 0,
    bullets: [], beams: [], ebullets: [], enemies: [], formationCounts: new Map(),
    gates: [], edgeWarnings: [], boss: null, pickups: [], stars: makeStars(W, H, rng),
    callouts: [], banner: null, events: [],
  }
  return g
}

function resetWorldCommon(g: GameState, isDemo: boolean, mode: GameMode = 'campaign'): void {
  g.mode = mode
  g.started = !isDemo
  g.demo = isDemo
  g.gameOver = false
  g.deathAt = 0
  g.deathEmitted = false
  g.t = 0
  g.elapsed = 0
  g.sectorIdx = 0
  g.prevSectorIdx = 0
  g.sectorBlend = 1
  g.sectorElapsed = 0
  g.loop = 1
  g.waveStep = 0
  g.spawnT = isDemo ? 1.1 : 0.7
  g.powTimer = isDemo ? 8 : 5.5
  g.gateTimer = 9
  g.bossWarningT = 0
  g.bossOpen = mode === 'boss_rush' && !isDemo ? 0.85 : 0
  g.rushBossIndex = 0
  g.rushTime = 0
  g.rushCompleted = false
  g.rushNextBossT = 0
  g.rushResupplyDone = false
  g.score = 0
  g.nextExtraLifeAt = 15000
  g.distPx = 0
  g.lives = LIVES_START
  g.multIdx = 0
  g.mult = 1
  g.killCount = 0
  g.medals = []
  g.medalToast = null
  g.sectorNoHit = true
  g.rushNoHitStreak = 0
  g.podKills = 0
  g.podAbsorbs = 0
  g.podJousts = 0
  g.resonanceKills = 0
  g.resonanceCount = 0
  g.hitstopT = 0
  g.shake = 0
  g.beamShakeT = 0
  g.screenFlash = 0
  g.scrollX = 0
  g.terrainPhase = 0
  g.terrainSeedA = 1.7 + g.rng() * 5
  g.terrainSeedB = 4.2 + g.rng() * 5

  const sx = Math.max(shipMinX(g), 48, g.W * 0.18)
  const sy = g.H / 2
  g.ship = { x: sx, y: sy, vx: 0, vy: 0, alive: true, invulnUntil: isDemo ? 0 : 1.5, respawnAt: 0 }
  g.force = makeForce(sx, sy)
  if (isDemo || mode === 'boss_rush') {
    // Attract mode & Boss Rush arm the Force Pod Lv 2 + Red Helix right out of the gate!
    g.force.crystal = 'red'
    g.force.level = 2
  }
  g.bits = []
  g.upgrades = { missiles: false, rapid: false, quick: false }
  g.pickupCycleIdx = 0
  g.fireT = FIRE_INTERVAL
  g.crystalT = 0
  g.missileT = 0
  g.fireAlt = false
  g.chargeT = 0
  g.lastChargeTier = 0

  g.bullets = []
  g.beams = []
  g.ebullets = []
  g.enemies = []
  g.formationCounts.clear()
  g.gates = []
  g.edgeWarnings = []
  g.boss = null
  g.pickups = []
  g.callouts = []
  g.banner = null
  g.events = []
}

export function startRun(g: GameState, mode: GameMode = 'campaign'): void {
  resetWorldCommon(g, false, mode)
  const sec = currentSector(g)
  if (mode === 'boss_rush') {
    g.bossWarningT = 1.6
    g.banner = {
      title: `BOSS RUSH 1/${SECTORS.length}`,
      subtitle: sec.bossName,
      color: '#ff3b5c',
      t: 0,
      maxT: 1.6,
    }
    g.events.push({ type: 'sectorEnter', sector: 0, loop: 1, name: sec.name, subtitle: 'BOSS RUSH' })
    g.events.push({ type: 'bossWarning', name: sec.bossName, sector: 0 })
  } else {
    g.banner = { title: `${sec.code} · ${sec.name}`, subtitle: sec.subtitle, color: '#2ff3ff', t: 0, maxT: 2.6 }
    g.events.push({ type: 'sectorEnter', sector: 0, loop: 1, name: sec.name, subtitle: sec.subtitle })
  }
}

export function startDemo(g: GameState): void {
  resetWorldCommon(g, true, 'campaign')
}

export function resizeGame(g: GameState, W: number, H: number, portrait: boolean, bandBottom: number): void {
  g.W = Math.max(100, W)
  g.H = Math.max(100, H)
  g.portrait = portrait
  g.bandBottom = bandBottom
  g.ship.x = clamp(g.ship.x || g.W * 0.18, shipMinX(g), g.W * 0.48)
  g.ship.y = corridorClampY(g, g.ship.y || g.H / 2, g.ship.x)
  g.ship.y = clamp(g.ship.y, 24, Math.min(g.H - 24, shipMaxY(g)))
  g.stars = makeStars(g.W, g.H, g.rng)
}

export function quitRun(g: GameState): void {
  if (!g.started || g.gameOver) return
  g.lives = 0
  g.ship.alive = false
  g.gameOver = true
  g.deathAt = g.t
  g.chargeT = 0
  g.lastChargeTier = 0
  g.events.push({ type: 'playerHit', x: g.ship.x, y: g.ship.y, lives: 0, gameOver: true })
}

// ---------------------------------------------------------------------------
// Player actions: Force Pod, Weapons, Wave Cannon
// ---------------------------------------------------------------------------

export function toggleForce(g: GameState): boolean {
  if (!g.started || g.gameOver || !g.ship.alive) return false
  const f = g.force
  if (f.mode === 'front' || f.mode === 'rear') {
    const side = f.mode
    f.mode = 'launched'
    f.vx = side === 'front' ? 720 : -560
    f.vy = 0
    f.launchGrace = 0.35
    g.events.push({ type: 'forceLaunch', side, x: f.x, y: f.y })
    return true
  }
  if (f.mode === 'launched') {
    f.mode = 'returning'
    g.events.push({ type: 'forceRecall', x: f.x, y: f.y })
    return true
  }
  // Returning -> stop in place as tactical hover.
  f.mode = 'launched'
  f.vx *= 0.2
  f.vy *= 0.2
  return true
}

/** Quick tactical flip between front and rear dock while docked (or recall if out). */
export function flipForce(g: GameState): boolean {
  if (!g.started || g.gameOver || !g.ship.alive) return false
  const f = g.force
  if (f.mode === 'front' || f.mode === 'rear') {
    const next: DockSide = f.mode === 'front' ? 'rear' : 'front'
    f.mode = next
    f.dockSide = next
    f.flipT = 0.16
    f.dockFlash = 0.8
    g.events.push({ type: 'forceDock', side: next, x: f.x, y: f.y })
    return true
  }
  // If launched, immediately recall.
  f.mode = 'returning'
  g.events.push({ type: 'forceRecall', x: f.x, y: f.y })
  return true
}

function addCallout(g: GameState, text: string, x: number, y: number, color: string, maxT = 1.0): void {
  if (g.callouts.length >= 16) g.callouts.shift()
  g.callouts.push({ text, x, y, color, t: 0, maxT })
}

function checkExtraLife(g: GameState): void {
  while (g.score >= g.nextExtraLifeAt) {
    g.nextExtraLifeAt += 25000
    if (g.lives < MAX_LIVES) {
      g.lives++
      addCallout(g, '1UP!', g.ship.x + 12, g.ship.y - 28, '#3fd8b0', 1.4)
      g.events.push({ type: 'extraLife', lives: g.lives })
    }
  }
}

export function awardMedal(g: GameState, id: MedalId): boolean {
  if (!g.started || g.medals.includes(id)) return false
  const spec = MEDAL_SPECS[id]
  g.medals.push(id)
  g.score += spec.bonus
  checkExtraLife(g)
  g.medalToast = { id, label: spec.label, color: spec.color, bonus: spec.bonus, t: 0, maxT: 2.6 }
  g.events.push({ type: 'medal', id, label: spec.label, bonus: spec.bonus })
  return true
}

function checkPodMasterMedal(g: GameState): void {
  if ((g.force.level >= 3 && (g.podKills >= 5 || g.podAbsorbs >= 10)) || g.podJousts >= 2) {
    awardMedal(g, 'pod_master')
  }
}

function addScore(g: GameState, base: number, x?: number, y?: number, countKill = false): void {
  if (countKill) {
    g.killCount++
    if (g.killCount % 8 === 0 && g.multIdx < MULT_STEPS.length - 1) {
      g.multIdx++
      g.mult = MULT_STEPS[g.multIdx]!
      const px = x ?? g.ship.x + 30
      const py = y ?? g.ship.y - 26
      addCallout(g, `X${g.mult}!`, px, py, g.mult >= 4 ? '#ffd23f' : '#2ff3ff', 1.1)
      g.events.push({ type: 'multUp', mult: g.mult, x: px, y: py })
    }
  }
  if (!g.started) return
  g.score += Math.round(base * g.mult)
  checkExtraLife(g)
}

function syncBits(g: GameState): void {
  if (g.force.level >= 3 && g.bits.length === 0) {
    g.bits = [
      { side: -1, x: g.ship.x - 4, y: g.ship.y - 30, angle: 0 },
      { side: 1, x: g.ship.x - 4, y: g.ship.y + 30, angle: Math.PI },
    ]
  } else if (g.force.level < 3 && g.bits.length > 0) {
    g.bits = []
  }
}

export function fireCrystalVolley(g: GameState): void {
  const f = g.force
  if (!f.crystal) return
  const dir = f.mode === 'rear' ? -1 : 1
  const docked = f.mode === 'front' || f.mode === 'rear'
  const lv = f.level

  if (!docked) {
    // Launched Force still fires directional twin crystal bolts forward.
    for (const oy of [-8, 8]) {
      g.bullets.push({
        id: g.nextId++,
        kind: 'pulse',
        x: f.x + 10,
        y: f.y + oy,
        vx: BULLET_SPEED * 1.05,
        vy: oy * 4,
        damage: 1 + (lv >= 3 ? 1 : 0),
        pierce: 0,
        hitIds: new Set(),
        color: PICKUP_SPECS[f.crystal].color,
        life: 1.5,
        age: 0,
      })
    }
    return
  }

  g.events.push({ type: 'crystalFire', crystal: f.crystal })

  if (f.crystal === 'red') {
    // Red DNA Helix Laser: twin intertwined plasma ribbons, piercing!
    const amp = 10 + lv * 4
    const dmg = 2 + lv
    const pierce = lv >= 2 ? 2 : 1
    for (const phase of [0, Math.PI]) {
      g.bullets.push({
        id: g.nextId++,
        kind: 'helix',
        x: f.x + dir * 12,
        y: f.y,
        baseY: f.y,
        amp,
        phase,
        vx: dir * 880,
        vy: 0,
        damage: dmg,
        pierce,
        hitIds: new Set(),
        color: phase === 0 ? '#ff3b5c' : '#ff8ae0',
        life: 1.4,
        age: 0,
      })
    }
    if (lv >= 3) {
      g.bullets.push({
        id: g.nextId++,
        kind: 'pulse',
        x: f.x + dir * 14,
        y: f.y,
        vx: dir * 960,
        vy: 0,
        damage: 4,
        pierce: 3,
        hitIds: new Set(),
        color: '#fff4ff',
        life: 1.3,
        age: 0,
      })
    }
  } else if (f.crystal === 'blue') {
    // Blue Rebound Laser: angled ±38° lasers that bounce off cave walls!
    const bounces = 1 + lv
    const dmg = 2 + Math.floor(lv / 2)
    const angles = lv >= 3 ? [-0.66, 0.66, -0.3, 0.3] : [-0.66, 0.66]
    for (const a of angles) {
      const speed = 780
      g.bullets.push({
        id: g.nextId++,
        kind: 'reflect',
        x: f.x + dir * 10,
        y: f.y,
        vx: dir * Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        damage: dmg,
        pierce: 0,
        bounces,
        trail: [{ x: f.x + dir * 10, y: f.y }],
        hitIds: new Set(),
        color: '#2ff3ff',
        life: 2.0,
        age: 0,
      })
    }
  } else if (f.crystal === 'yellow') {
    // Yellow Ground Flame: shoots up & down, then crawls forward along ceiling & floor!
    const dmg = 2 + lv
    for (const vy of [-480, 480]) {
      g.bullets.push({
        id: g.nextId++,
        kind: 'ground',
        x: f.x + dir * 6,
        y: f.y,
        vx: dir * 200,
        vy,
        crawlDir: dir,
        crawling: null,
        damage: dmg,
        pierce: 2,
        hitIds: new Set(),
        color: '#ffd23f',
        life: 2.2,
        age: 0,
      })
    }
  }
}

export function shootVolley(g: GameState): void {
  const s = g.ship
  // Primary twin nose cannon
  g.bullets.push({
    id: g.nextId++,
    kind: 'pulse',
    x: s.x + 22,
    y: s.y - 3,
    vx: BULLET_SPEED,
    vy: 0,
    damage: 1,
    pierce: 0,
    hitIds: new Set(),
    color: '#2ff3ff',
    life: 1.5,
    age: 0,
  })
  g.fireAlt = !g.fireAlt
  // Pod pulse gun (always assists when no crystal, or as secondary burst)
  const f = g.force
  const podDir = f.mode === 'rear' ? -1 : 1
  if (g.fireAlt || f.level >= 2) {
    const spreadY = f.level >= 2 ? [-90, 90] : [0]
    for (const vy of spreadY) {
      g.bullets.push({
        id: g.nextId++,
        kind: 'pulse',
        x: f.x + podDir * 10,
        y: f.y,
        vx: podDir * BULLET_SPEED,
        vy,
        damage: 1,
        pierce: 0,
        hitIds: new Set(),
        color: f.crystal ? PICKUP_SPECS[f.crystal].color : '#2ff3ff',
        life: 1.4,
        age: 0,
      })
    }
  }
  // Orbital Bits fire mini darts at Lv 3
  if (g.fireAlt && g.bits.length > 0) {
    for (const bit of g.bits) {
      g.bullets.push({
        id: g.nextId++,
        kind: 'bit',
        x: bit.x + 8,
        y: bit.y,
        vx: BULLET_SPEED * 1.05,
        vy: 0,
        damage: 1,
        pierce: 0,
        hitIds: new Set(),
        color: '#fff4ff',
        life: 1.2,
        age: 0,
      })
    }
  }
}

export function fireMissiles(g: GameState): void {
  if (!g.upgrades.missiles) return
  for (const sy of [-12, 12]) {
    g.bullets.push({
      id: g.nextId++,
      kind: 'missile',
      x: g.ship.x + 6,
      y: g.ship.y + sy,
      vx: 360,
      vy: sy * 14,
      damage: 2,
      pierce: 0,
      hitIds: new Set(),
      color: '#ff8a3d',
      life: 2.6,
      age: 0,
    })
  }
  g.events.push({ type: 'missileFire' })
}

export function fireOnce(g: GameState): boolean {
  if (!g.started || g.gameOver || !g.ship.alive) return false
  shootVolley(g)
  g.events.push({ type: 'shoot', rapid: g.upgrades.rapid })
  g.fireT = 0
  return true
}

export function releaseWaveCannon(g: GameState, forcedTier?: 1 | 2 | 3): 0 | 1 | 2 | 3 {
  const tier = forcedTier ?? currentChargeTier(g)
  g.chargeT = 0
  g.lastChargeTier = 0
  if (tier === 0 || !g.ship.alive || g.gameOver) return 0
  const spec = WAVE_TIERS[tier - 1]!
  const bm: WaveBeam = {
    id: g.nextId++,
    tier,
    x: g.ship.x + 26,
    y: g.ship.y,
    vx: spec.speed,
    width: spec.width,
    damage: spec.damage,
    life: tier === 3 ? 1.55 : 1.35,
    maxLife: tier === 3 ? 1.55 : 1.35,
    t: 0,
    hitIds: new Set(),
    amplified: false,
  }
  g.beams.push(bm)
  g.shake = Math.min(1, g.shake + spec.shake)
  g.beamShakeT = tier === 3 ? 0.22 : tier === 2 ? 0.14 : 0.08
  g.screenFlash = Math.max(g.screenFlash, spec.flash)
  g.screenFlashColor = tier === 3 ? '#fff4ff' : '#2ff3ff'
  if (spec.hitstop > 0) g.hitstopT = Math.max(g.hitstopT, spec.hitstop)
  if (g.started && tier === 3) addCallout(g, 'NOVA CANNON!', g.ship.x + 48, g.ship.y - 26, '#ffd23f', 0.9)
  g.events.push({ type: 'waveCannon', tier, x: bm.x, y: bm.y })
  return tier
}

// ---------------------------------------------------------------------------
// Pickups
// ---------------------------------------------------------------------------

export function dropPickup(g: GameState, x: number, y: number, kind?: PickupKind, forceSpawn = false): Pickup | null {
  if (!g.started || g.gameOver || (!forceSpawn && g.pickups.length >= 4)) return null
  const k = kind ?? PICKUP_CYCLE[g.pickupCycleIdx++ % PICKUP_CYCLE.length]!
  const p: Pickup = {
    id: g.nextId++,
    kind: k,
    x: clamp(x, g.ship.x + 70, g.W - 28),
    y: corridorClampY(g, y, x, 26),
    vy: 0,
    life: 14,
    t: 0,
  }
  g.pickups.push(p)
  return p
}

/** Spawns the guaranteed Mid-Rush POW Resupply crates between Boss 3 and Boss 4. */
export function spawnRushResupply(g: GameState): Pickup[] {
  const dropped: Pickup[] = []
  const cx = Math.max(g.ship.x + 150, g.W * 0.62)
  const cy = g.H / 2
  if (g.lives < LIVES_START) {
    g.lives++
    addCallout(g, '1UP RESUPPLY!', g.ship.x + 20, g.ship.y - 26, '#3fd8b0', 1.5)
    g.events.push({ type: 'extraLife', lives: g.lives })
  }
  const nextCrystal: CrystalType = g.force.crystal === 'red' ? 'blue' : g.force.crystal === 'blue' ? 'yellow' : 'red'
  const nextSub: SubWeaponType = !g.upgrades.quick ? 'quick' : !g.upgrades.rapid ? 'rapid' : 'missiles'
  const p1 = dropPickup(g, cx, cy - 36, nextCrystal, true)
  const p2 = dropPickup(g, cx + 34, cy + 36, nextSub, true)
  if (p1) dropped.push(p1)
  if (p2) dropped.push(p2)
  g.rushResupplyDone = true
  g.events.push({ type: 'bossRushResupply', x: cx, y: cy })
  return dropped
}

export function applyPickup(g: GameState, kind: PickupKind, x: number, y: number): void {
  const spec = PICKUP_SPECS[kind]
  let levelUp = false
  if (spec.isCrystal) {
    const c = kind as CrystalType
    g.force.crystal = c
    if (g.force.level < 3) {
      g.force.level = (g.force.level + 1) as 2 | 3
      levelUp = true
      syncBits(g)
      addCallout(g, `FORCE LV.${g.force.level} · ${spec.short}`, x, y - 16, spec.color, 1.4)
      checkPodMasterMedal(g)
    } else {
      addScore(g, 1000, x, y)
      addCallout(g, `${spec.short} +1000`, x, y - 16, '#ffd23f', 1.2)
    }
  } else {
    const sub = kind as SubWeaponType
    if (g.upgrades[sub]) {
      addScore(g, 500, x, y)
      addCallout(g, `${spec.short} +500`, x, y - 16, '#ffd23f', 1.1)
    } else {
      g.upgrades[sub] = true
      addCallout(g, spec.label, x, y - 16, spec.color, 1.3)
    }
  }
  g.events.push({ type: 'pickup', kind, levelUp, level: g.force.level, x, y })
}

// ---------------------------------------------------------------------------
// Enemy & formation spawning
// ---------------------------------------------------------------------------

function spawnY(g: GameState): number {
  let y = g.rng() * g.H
  if (!g.started && y > g.H * 0.3 && y < g.H * 0.7) {
    y = y < g.H / 2 ? g.H * 0.2 : g.H * 0.8
  }
  return corridorClampY(g, y, g.W - 20, 28)
}

export function spawnPowCarrier(g: GameState, kind?: PickupKind): Enemy {
  const dropKind = kind ?? PICKUP_CYCLE[g.pickupCycleIdx++ % PICKUP_CYCLE.length]!
  const e: Enemy = {
    id: g.nextId++,
    kind: 'pow',
    x: g.W + 36,
    y: corridorClampY(g, g.H * (0.28 + g.rng() * 0.44), g.W, 30),
    vx: 115,
    vy: 0,
    size: 18,
    hp: 3,
    maxHp: 3,
    t: 0,
    score: 200,
    flash: 0,
    phase: g.rng() * Math.PI * 2,
    dropKind,
  }
  g.enemies.push(e)
  return e
}

function spawnWallTurret(g: GameState, side: 'ceil' | 'floor', xOffset = 20): Enemy {
  const x = g.W + xOffset
  const y = side === 'ceil' ? ceilYAt(g, x) + 8 : floorYAt(g, x) - 8
  const hp = 3 + Math.min(3, Math.floor(g.sectorIdx + (g.loop - 1)))
  const e: Enemy = {
    id: g.nextId++,
    kind: 'turret',
    x, y,
    vx: 0, vy: 0, // scrolls at exact world terrain speed!
    size: 16,
    hp, maxHp: hp,
    t: 0,
    score: 150,
    flash: 0,
    phase: 0,
    side,
    shotT: 0.9 + g.rng() * 0.8,
    telegraphT: 0,
    aimAngle: side === 'ceil' ? Math.PI * 0.65 : -Math.PI * 0.65,
  }
  g.enemies.push(e)
  return e
}

function spawnSerpent(g: GameState, d: ReturnType<typeof difficulty>): void {
  const groupId = g.nextId++
  const count = 6
  const baseY = corridorClampY(g, g.H * (0.3 + g.rng() * 0.4), g.W, 44)
  const amp = 46 + g.rng() * 34
  const speed = 165 * d.speedMul
  const phase = g.rng() * Math.PI * 2
  for (let i = 0; i < count; i++) {
    const isHead = i === 0
    const hp = isHead ? 4 + d.hpBonus : 2 + d.hpBonus
    g.enemies.push({
      id: g.nextId++,
      kind: 'serpent',
      x: g.W + 30 + i * 28,
      y: baseY,
      baseY,
      amp,
      freq: 2.3,
      phase: phase - i * 0.42,
      vx: speed,
      vy: 0,
      size: isHead ? 16 : 13,
      hp,
      maxHp: hp,
      t: 0,
      score: isHead ? 220 : 80,
      flash: 0,
      serpentGroupId: groupId,
      serpentIndex: i,
      isHead,
    })
  }
}

export function spawnLaserGate(g: GameState): LaserGate {
  const gate: LaserGate = {
    id: g.nextId++,
    x: g.W + 40,
    cycleT: 0.4,
    period: 3.1,
    warnDur: 0.95,
    activeDur: 1.05,
    state: 'idle',
    passed: false,
  }
  g.gates.push(gate)
  return gate
}

export function spawnEdgeStalkerWarning(g: GameState): EdgeWarning {
  const w: EdgeWarning = {
    id: g.nextId++,
    side: 'left',
    y: corridorClampY(g, g.ship.y + (g.rng() - 0.5) * 90, 20, 32),
    t: 0,
    duration: 0.85,
    spawned: false,
    enemyKind: 'stalker',
  }
  g.edgeWarnings.push(w)
  return w
}

export function spawnRailgun(g: GameState, d = difficulty(g)): Enemy {
  const hp = 4 + Math.min(4, d.hpBonus)
  const e: Enemy = {
    id: g.nextId++,
    kind: 'railgun',
    x: g.W + 44,
    y: corridorClampY(g, g.H * (0.26 + g.rng() * 0.48), g.W, 34),
    vx: 110 * d.speedMul,
    vy: 0,
    size: 20,
    hp, maxHp: hp,
    t: 0,
    score: 260,
    flash: 0,
    phase: g.rng() * Math.PI * 2,
    parked: false,
    shotT: 1.0,
    railWarnT: 0,
    railTargetY: 0,
  }
  g.enemies.push(e)
  return e
}

export function spawnSweeper(g: GameState, d = difficulty(g)): Enemy {
  const hp = 4 + Math.min(4, d.hpBonus)
  const e: Enemy = {
    id: g.nextId++,
    kind: 'sweeper',
    x: g.W + 42,
    y: corridorClampY(g, g.H * (0.3 + g.rng() * 0.4), g.W, 38),
    vx: 105 * d.speedMul,
    vy: 0,
    size: 18,
    hp, maxHp: hp,
    t: 0,
    score: 240,
    flash: 0,
    phase: g.rng() * Math.PI * 2,
    parked: false,
    shotT: 1.1,
    sweepAngle: Math.PI,
    sweepDir: g.rng() > 0.5 ? 1 : -1,
    sweepWarnT: 0,
    sweepActiveT: 0,
  }
  g.enemies.push(e)
  return e
}

export function spawnHunterSquad(g: GameState, d = difficulty(g)): Enemy[] {
  const fid = g.nextId++
  const y0 = corridorClampY(g, g.H * (0.28 + g.rng() * 0.44), g.W, 44)
  const offsets = [[0, 0], [36, -34], [36, 34]] as const
  g.formationCounts.set(fid, { alive: offsets.length, total: offsets.length })
  const out: Enemy[] = []
  for (const [idx, [dx, dy]] of offsets.entries()) {
    const hp = 2 + Math.min(3, d.hpBonus)
    const e: Enemy = {
      id: g.nextId++,
      kind: 'hunter',
      x: g.W + 30 + dx,
      y: corridorClampY(g, y0 + dy, g.W, 24),
      vx: 210 * d.speedMul,
      vy: 0,
      size: 15,
      hp, maxHp: hp,
      t: 0,
      score: 170,
      flash: 0,
      phase: idx * 0.7,
      formationId: fid,
      shotT: 0.9 + idx * 0.2,
      dashT: 0.55 + idx * 0.15,
    }
    g.enemies.push(e)
    out.push(e)
  }
  return out
}

export function spawnWave(g: GameState, d: ReturnType<typeof difficulty>): void {
  const sec = currentSector(g)
  const step = g.waveStep++

  // Opening 10s of Sector 1: crisp V-wedge drones + Weaver squadron so player ramps smoothly.
  if (g.sectorIdx === 0 && g.loop === 1 && g.sectorElapsed < 10) {
    if (step % 2 === 0) {
      // Drone V-Wedge (5 ships)
      const fid = g.nextId++
      const y0 = spawnY(g)
      const offsets = [[0, 0], [34, -26], [34, 26], [68, -52], [68, 52]] as const
      g.formationCounts.set(fid, { alive: offsets.length, total: offsets.length })
      for (const [dx, dy] of offsets) {
        g.enemies.push({
          id: g.nextId++,
          kind: 'drone',
          x: g.W + 26 + dx,
          y: corridorClampY(g, y0 + dy, g.W, 24),
          vx: 225 * d.speedMul,
          vy: 0,
          size: 13,
          hp: 1,
          maxHp: 1,
          t: g.rng() * 4,
          score: 55,
          flash: 0,
          phase: g.rng() * Math.PI * 2,
          formationId: fid,
        })
      }
      return
    }
    // Classic Weaver Sine Train
    const fid = g.nextId++
    const n = 5
    const baseY = spawnY(g)
    g.formationCounts.set(fid, { alive: n, total: n })
    for (let i = 0; i < n; i++) {
      g.enemies.push({
        id: g.nextId++,
        kind: 'weaver',
        x: g.W + 28 + i * 40,
        y: baseY,
        baseY,
        amp: 48,
        freq: 2.1,
        phase: i * 0.45,
        vx: 175 * d.speedMul,
        vy: 0,
        size: 14,
        hp: 1,
        maxHp: 1,
        t: 0,
        score: 75,
        flash: 0,
        formationId: fid,
      })
    }
    return
  }

  // Handcrafted sector-flavored rotation!
  const roll = g.rng()
  if (sec.hasHunters && step % 3 === 1) {
    spawnHunterSquad(g, d)
    return
  }
  if (sec.hasRailguns && step % 4 === 0) {
    spawnRailgun(g, d)
    if (g.sectorIdx >= 4 && g.rng() > 0.55) spawnRailgun(g, d)
    return
  }
  if (sec.hasSweepers && step % 4 === 2) {
    spawnSweeper(g, d)
    return
  }
  if (sec.hasSerpents && step % 5 === 2) {
    spawnSerpent(g, d)
    return
  }
  if (sec.hasRearStalkers && g.started && step % 4 === 3 && !g.boss) {
    spawnEdgeStalkerWarning(g)
  }
  if (roll < 0.25) {
    // Weaver Formation (5–7 ships, formation clear bonus!)
    const fid = g.nextId++
    const n = 5 + Math.floor(g.rng() * 3)
    const baseY = spawnY(g)
    const amp = 38 + g.rng() * 58
    const freq = 1.7 + g.rng() * 1.2
    const phase = g.rng() * Math.PI * 2
    const speed = (155 + g.rng() * 50) * d.speedMul
    g.formationCounts.set(fid, { alive: n, total: n })
    for (let i = 0; i < n; i++) {
      const hp = 1 + (d.hpBonus >= 2 ? 1 : 0)
      g.enemies.push({
        id: g.nextId++,
        kind: 'weaver',
        x: g.W + 26 + i * 42,
        y: baseY,
        baseY, amp, freq,
        phase: phase + i * 0.42,
        vx: speed, vy: 0,
        size: 14, hp, maxHp: hp,
        t: 0, score: 80, flash: 0,
        formationId: fid,
      })
    }
  } else if (roll < 0.44) {
    // Wall Turret Battery (ceiling + floor pair) + drone escort
    spawnWallTurret(g, 'ceil', 24)
    if (g.rng() > 0.35) spawnWallTurret(g, 'floor', 84)
    const y0 = spawnY(g)
    for (let i = 0; i < 3; i++) {
      const hp = 1 + Math.min(2, d.hpBonus)
      g.enemies.push({
        id: g.nextId++,
        kind: 'drone',
        x: g.W + 30 + i * 50,
        y: corridorClampY(g, y0 + (i - 1) * 34, g.W, 24),
        vx: (215 + g.rng() * 65) * d.speedMul,
        vy: 0,
        size: 13, hp, maxHp: hp,
        t: g.rng() * 6, score: 60, flash: 0, phase: i,
      })
    }
  } else if (roll < 0.62) {
    // Shielded Phalanx pair (rewards launched Force, Wave Cannon or Blue Reflect!)
    const n = g.sectorIdx >= 1 ? 2 : 1
    for (let i = 0; i < n; i++) {
      const hp = 3 + Math.min(4, d.hpBonus + g.sectorIdx)
      g.enemies.push({
        id: g.nextId++,
        kind: 'shielder',
        x: g.W + 36 + i * 64,
        y: corridorClampY(g, g.H * (0.3 + i * 0.36 + (g.rng() - 0.5) * 0.12), g.W, 30),
        vx: (105 + g.rng() * 25) * d.speedMul,
        vy: 0,
        size: 19,
        hp, maxHp: hp,
        t: 0,
        score: 180,
        flash: 0,
        phase: i * 1.4,
        shielded: true,
        shotT: 1.5 + g.rng() * 0.8,
      })
    }
  } else if (sec.hasMines && roll < 0.76) {
    // Spore Mine Drift Cluster
    const n = 3 + Math.floor(g.rng() * 2)
    const y0 = spawnY(g)
    for (let i = 0; i < n; i++) {
      const hp = 2 + Math.min(2, d.hpBonus)
      g.enemies.push({
        id: g.nextId++,
        kind: 'mine',
        x: g.W + 30 + i * 56,
        y: corridorClampY(g, y0 + (g.rng() - 0.5) * 140, g.W, 32),
        vx: (85 + g.rng() * 30) * d.speedMul,
        vy: 0,
        size: 15, hp, maxHp: hp,
        t: g.rng() * 6, score: 120, flash: 0, phase: i * 1.7,
      })
    }
  } else if (roll < 0.88) {
    // Armored Hex Sentinel
    const hp = 3 + Math.min(4, d.hpBonus)
    g.enemies.push({
      id: g.nextId++,
      kind: 'hex',
      x: g.W + 40,
      y: spawnY(g),
      vx: (115 + g.rng() * 45) * d.speedMul,
      vy: 0,
      size: 19, hp, maxHp: hp,
      t: 0, score: 130, flash: 0, phase: 0,
    })
  } else {
    // Heavy Gunship Cruiser
    const hp = 5 + Math.min(6, d.hpBonus + g.sectorIdx)
    g.enemies.push({
      id: g.nextId++,
      kind: 'gunship',
      x: g.W + 52,
      y: corridorClampY(g, g.H * (0.24 + g.rng() * 0.52), g.W, 34),
      vx: (90 + g.rng() * 28) * d.speedMul,
      vy: 0,
      size: 24, hp, maxHp: hp,
      t: 0, score: 280, flash: 0, phase: 0,
      shotT: 1.1 + g.rng() * 0.6,
      parked: false,
    })
  }
}

// ---------------------------------------------------------------------------
// Multi-phase biomechanical bosses
// ---------------------------------------------------------------------------

export function spawnBoss(g: GameState): Boss {
  const sec = currentSector(g)
  const scale = 1 + g.sectorIdx * 0.35 + (g.loop - 1) * 0.65
  const baseHp = Math.round(46 * scale)
  const bx = g.W + 140
  const by = g.H / 2
  const targetX = g.W * 0.79

  let parts: BossPart[] = []
  let ring: Boss['ring'] = null
  const tail: { x: number; y: number }[] = []

  if (sec.bossKind === 'dobkera') {
    const clawHp = Math.round(14 * scale)
    parts = [
      { id: g.nextId++, kind: 'clawTop', label: 'UPPER CLAW', ox: -38, oy: -48, x: bx - 38, y: by - 48, r: 20, hp: clawHp, maxHp: clawHp, alive: true, flash: 0, shotT: 1.4, score: 750 },
      { id: g.nextId++, kind: 'clawBot', label: 'LOWER CLAW', ox: -38, oy: 48, x: bx - 38, y: by + 48, r: 20, hp: clawHp, maxHp: clawHp, alive: true, flash: 0, shotT: 1.9, score: 750 },
    ]
    for (let i = 0; i < 6; i++) tail.push({ x: bx + 28 + i * 16, y: by })
  } else if (sec.bossKind === 'dreadnought') {
    const tHp = Math.round(16 * scale)
    const sHp = Math.round(18 * scale)
    parts = [
      { id: g.nextId++, kind: 'turretTop', label: 'TWIN CANNON', ox: -22, oy: -54, x: bx - 22, y: by - 54, r: 19, hp: tHp, maxHp: tHp, alive: true, flash: 0, shotT: 1.2, score: 850 },
      { id: g.nextId++, kind: 'missileBot', label: 'MISSILE POD', ox: -22, oy: 54, x: bx - 22, y: by + 54, r: 19, hp: tHp, maxHp: tHp, alive: true, flash: 0, shotT: 1.7, score: 850 },
      { id: g.nextId++, kind: 'shield', label: 'BOW ARMOR', ox: -44, oy: 0, x: bx - 44, y: by, r: 20, hp: sHp, maxHp: sHp, alive: true, flash: 0, shotT: 99, score: 900, blocksCore: true },
    ]
  } else if (sec.bossKind === 'hydra') {
    const nodeHp = Math.round(13 * scale)
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 2 / 4) * i
      parts.push({
        id: g.nextId++,
        kind: 'node',
        label: `NODE ${i + 1}`,
        ox: Math.cos(a) * 58,
        oy: Math.sin(a) * 58,
        orbitAngle: a,
        orbitRadius: 58,
        x: bx + Math.cos(a) * 58,
        y: by + Math.sin(a) * 58,
        r: 15,
        hp: nodeHp,
        maxHp: nodeHp,
        alive: true,
        flash: 0,
        shotT: 1.1 + i * 0.4,
        score: 650,
      })
    }
  } else if (sec.bossKind === 'seraph') {
    // Omega Seraph: Wing Pylons + Rotating Aegis Ring + Singularity Core!
    const pHp = Math.round(18 * scale)
    parts = [
      { id: g.nextId++, kind: 'pylonTop', label: 'NORTH PYLON', ox: -10, oy: -72, x: bx - 10, y: by - 72, r: 19, hp: pHp, maxHp: pHp, alive: true, flash: 0, shotT: 1.3, score: 1000 },
      { id: g.nextId++, kind: 'pylonBot', label: 'SOUTH PYLON', ox: -10, oy: 72, x: bx - 10, y: by + 72, r: 19, hp: pHp, maxHp: pHp, alive: true, flash: 0, shotT: 1.8, score: 1000 },
    ]
    ring = { r: 52, angle: 0, gap: 0.92, broken: false }
  } else if (sec.bossKind === 'hyperion') {
    // S5 Hyperion Core: 4 destructible Cooling Rods + Meltdown Laser Sweep!
    const rodHp = Math.round(14 * scale)
    const rodCoords = [
      [-26, -58, 'NORTH ROD A'],
      [18, -58, 'NORTH ROD B'],
      [-26, 58, 'SOUTH ROD A'],
      [18, 58, 'SOUTH ROD B'],
    ] as const
    parts = rodCoords.map(([ox, oy, label], idx) => ({
      id: g.nextId++,
      kind: 'coolRod' as const,
      label,
      ox,
      oy,
      x: bx + ox,
      y: by + oy,
      r: 17,
      hp: rodHp,
      maxHp: rodHp,
      alive: true,
      flash: 0,
      shotT: 1.3 + idx * 0.35,
      score: 850,
    }))
  } else {
    // S6 Archon Leviathan: 3-phase biomechanical dreadnought with detachable Force-jousting pincers!
    const pincerHp = Math.round(20 * scale)
    parts = [
      {
        id: g.nextId++, kind: 'pincerTop', label: 'DORSAL PINCER',
        ox: -46, oy: -58, x: bx - 46, y: by - 58, r: 22,
        hp: pincerHp, maxHp: pincerHp, alive: true, flash: 0, shotT: 1.6, score: 1200,
        joustState: 'attached', joustT: 0, joustVx: 0, joustVy: 0, joustCooldown: 2.0,
      },
      {
        id: g.nextId++, kind: 'pincerBot', label: 'VENTRAL PINCER',
        ox: -46, oy: 58, x: bx - 46, y: by + 58, r: 22,
        hp: pincerHp, maxHp: pincerHp, alive: true, flash: 0, shotT: 2.2, score: 1200,
        joustState: 'attached', joustT: 0, joustVx: 0, joustVy: 0, joustCooldown: 3.6,
      },
    ]
    for (let i = 0; i < 7; i++) tail.push({ x: bx + 32 + i * 16, y: by })
  }

  const boss: Boss = {
    id: g.nextId++,
    kind: sec.bossKind,
    name: sec.bossName,
    x: bx,
    y: by,
    targetX,
    coreR: sec.bossKind === 'leviathan' ? 24 : 22,
    bodyR: sec.bossKind === 'seraph' || sec.bossKind === 'leviathan' ? 64 : 54,
    hp: baseHp,
    maxHp: baseHp,
    phase: 1,
    t: 0,
    entering: true,
    flash: 0,
    shotT: 1.4,
    burstT: 3.4,
    laserT: sec.bossKind === 'hyperion' ? 2.8 : 4.6,
    spawnT: 6.5,
    sweepSign: 1,
    overheated: false,
    parts,
    lasers: [],
    tail,
    ring,
  }
  g.boss = boss
  return boss
}

function damageBossPart(g: GameState, boss: Boss, part: BossPart, dmg: number, fromResonance = false, fromPod = false): void {
  if (!part.alive) return
  part.hp -= dmg
  part.flash = 0.08
  if (part.hp <= 0) {
    part.alive = false
    part.hp = 0
    g.hitstopT = Math.max(g.hitstopT, 0.03)
    g.shake = Math.min(1, g.shake + 0.55)
    addScore(g, part.score, part.x, part.y, true)
    addCallout(g, `${part.label} BROKEN!`, part.x, part.y - 16, '#ffd23f', 1.2)
    g.events.push({ type: 'bossPartBreak', label: part.label, x: part.x, y: part.y, score: part.score })
    if (fromResonance) {
      g.resonanceKills++
      awardMedal(g, 'resonance_kill')
    }
    if (fromPod) {
      g.podKills++
      checkPodMasterMedal(g)
    }
    // Hyperion Core enters thermal overheat (+1.5x core damage) when all 4 cooling rods break!
    if (boss.kind === 'hyperion' && !boss.overheated && boss.parts.every(p => p.kind !== 'coolRod' || !p.alive)) {
      boss.overheated = true
      g.screenFlash = Math.max(g.screenFlash, 0.28)
      g.screenFlashColor = '#ffd23f'
      addCallout(g, 'CORE MELTDOWN · 1.5X!', boss.x - 16, boss.y - 42, '#ffd23f', 1.5)
    }
    // Cascade shock damage to core!
    damageBossCore(g, boss, part.kind === 'coolRod' ? 6 : 5, true, fromResonance)
  } else {
    g.events.push({ type: 'enemyHit', x: part.x, y: part.y })
  }
}

function damageBossCore(g: GameState, boss: Boss, dmg: number, pierceShield = false, fromResonance = false): boolean {
  if (!pierceShield) {
    const shieldUp = boss.parts.some(p => p.alive && p.blocksCore)
    if (shieldUp) return false
  }
  let effDmg = dmg
  if (boss.kind === 'hyperion') {
    if (boss.overheated) effDmg = Math.max(dmg + 1, Math.round(dmg * 1.5))
    else if (!pierceShield) effDmg = Math.max(1, Math.round(dmg * 0.65))
  }
  boss.hp -= effDmg
  boss.flash = 0.07
  if (boss.hp <= 0) {
    if (fromResonance) {
      g.resonanceKills++
      awardMedal(g, 'resonance_kill')
    }
    killBoss(g)
    return true
  }
  const frac = boss.hp / boss.maxHp
  if (boss.phase === 1 && frac <= 0.58) {
    boss.phase = 2
    g.hitstopT = Math.max(g.hitstopT, 0.05)
    g.shake = Math.min(1, g.shake + 0.75)
    g.screenFlash = Math.max(g.screenFlash, 0.24)
    g.screenFlashColor = '#ff7a1a'
    // Clear enemy bullets on phase transition for fair momentum.
    g.ebullets = []
    const p2Text = boss.kind === 'hyperion'
      ? 'PHASE 2 · MELTDOWN!'
      : boss.kind === 'leviathan'
        ? 'PHASE 2 · DREADNOUGHT!'
        : 'PHASE 2 · ENRAGED!'
    addCallout(g, p2Text, boss.x - 20, boss.y - 44, '#ff7a1a', 1.5)
    g.events.push({ type: 'bossPhase', phase: 2, name: boss.name, x: boss.x, y: boss.y })
  } else if (boss.phase === 2 && frac <= 0.28 && (boss.kind === 'hydra' || boss.kind === 'seraph' || boss.kind === 'leviathan')) {
    boss.phase = 3
    if (boss.ring && !boss.ring.broken) boss.ring.broken = true
    g.hitstopT = Math.max(g.hitstopT, 0.06)
    g.shake = Math.min(1, g.shake + 0.9)
    g.screenFlash = Math.max(g.screenFlash, 0.3)
    g.screenFlashColor = '#ff2fa0'
    g.ebullets = []
    const p3Text = boss.kind === 'leviathan' ? 'LEVIATHAN OVERDRIVE!' : 'CORE OVERLOAD!'
    addCallout(g, p3Text, boss.x - 20, boss.y - 44, '#ff2fa0', 1.6)
    g.events.push({ type: 'bossPhase', phase: 3, name: boss.name, x: boss.x, y: boss.y })
  } else {
    g.events.push({ type: 'enemyHit', x: boss.x, y: boss.y })
  }
  return true
}

function killBoss(g: GameState): void {
  const b = g.boss
  if (!b) return
  const bx = b.x
  const by = b.y
  const name = b.name
  const bonus = 2500 + g.sectorIdx * 750 + (g.loop - 1) * 1500
  g.boss = null
  g.ebullets = []
  g.hitstopT = Math.max(g.hitstopT, 0.075)
  g.shake = 1.0
  g.screenFlash = 0.42
  g.screenFlashColor = '#fff4ff'
  addScore(g, bonus, bx, by, true)

  // Check ONE-LIFE SECTOR medal!
  if (g.mode === 'campaign') {
    if (g.sectorNoHit) awardMedal(g, 'one_life_sector')
    g.sectorNoHit = true
  } else {
    if (g.sectorNoHit) {
      g.rushNoHitStreak++
      if (g.rushNoHitStreak >= 3) awardMedal(g, 'one_life_sector')
    }
    g.sectorNoHit = true
  }

  // Boss Rush progression: all 6 biomechanical bosses back-to-back!
  if (g.mode === 'boss_rush') {
    if (g.rushBossIndex >= SECTORS.length - 1) {
      // ALL 6 BOSSES DEFEATED — BOSS RUSH CLEAR!
      g.rushCompleted = true
      addScore(g, 5000, bx, by)
      g.gameOver = true
      g.deathAt = g.t
      g.banner = {
        title: 'BOSS RUSH CLEAR!',
        subtitle: `ALL ${SECTORS.length} BOSSES DEFEATED`,
        color: '#ffd23f',
        t: 0,
        maxT: 3.5,
      }
      g.events.push({ type: 'bossKill', name, x: bx, y: by, score: bonus, nextSector: g.sectorIdx, loop: g.loop })
      g.events.push({ type: 'bossRushClear', score: g.score, time: g.rushTime })
      return
    }
    g.prevSectorIdx = g.sectorIdx
    g.rushBossIndex++
    g.sectorIdx = g.rushBossIndex
    g.sectorBlend = 0
    g.sectorElapsed = 0
    const next = currentSector(g)

    // Mid-Rush POW Resupply Crate right after Boss 3 (index becomes 3)!
    if (g.rushBossIndex === 3) {
      spawnRushResupply(g)
      g.rushNextBossT = 3.2
      g.banner = {
        title: 'MID-RUSH RESUPPLY',
        subtitle: `NEXT: ${next.bossName}`,
        color: '#ffd23f',
        t: 0,
        maxT: 3.0,
      }
    } else {
      const crystals: CrystalType[] = ['red', 'blue', 'yellow']
      dropPickup(g, bx - 40, by, crystals[g.rushBossIndex % 3], true)
      g.rushNextBossT = 1.8
      g.banner = {
        title: `BOSS ${g.rushBossIndex + 1}/${SECTORS.length}`,
        subtitle: next.bossName,
        color: '#2ff3ff',
        t: 0,
        maxT: 1.8,
      }
    }
    g.events.push({ type: 'bossKill', name, x: bx, y: by, score: bonus, nextSector: g.sectorIdx, loop: g.loop })
    g.events.push({ type: 'sectorEnter', sector: g.sectorIdx, loop: g.loop, name: next.name, subtitle: 'BOSS RUSH' })
    return
  }

  // Campaign Mode: Guaranteed Crystal drop + advance through all 6 sectors (wrapping into Loop 2+)!
  const crystals: CrystalType[] = ['red', 'blue', 'yellow']
  dropPickup(g, bx - 40, by, crystals[(g.sectorIdx + g.loop) % 3])

  g.prevSectorIdx = g.sectorIdx
  g.sectorIdx = (g.sectorIdx + 1) % SECTORS.length
  g.sectorBlend = 0
  g.sectorElapsed = 0
  g.waveStep = 0
  g.powTimer = 6
  if (g.sectorIdx === 0) {
    g.loop++
    if (g.lives < MAX_LIVES) {
      g.lives++
      g.events.push({ type: 'extraLife', lives: g.lives })
    }
  }
  const next = currentSector(g)
  const loopTag = g.loop > 1 ? ` · LOOP ${g.loop}` : ''
  g.banner = {
    title: `${next.code} · ${next.name}${loopTag}`,
    subtitle: next.subtitle,
    color: '#ffd23f',
    t: 0,
    maxT: 3.0,
  }
  g.events.push({ type: 'bossKill', name, x: bx, y: by, score: bonus, nextSector: g.sectorIdx, loop: g.loop })
  g.events.push({ type: 'sectorEnter', sector: g.sectorIdx, loop: g.loop, name: next.name, subtitle: next.subtitle })
}

// ---------------------------------------------------------------------------
// Enemy death & damage
// ---------------------------------------------------------------------------

function killEnemyAt(g: GameState, idx: number, vaporized = false, fromResonance = false, fromPod = false): void {
  const e = g.enemies[idx]!
  g.enemies.splice(idx, 1)
  const heavy = e.kind === 'gunship' || e.kind === 'shielder' || e.kind === 'railgun' || e.kind === 'sweeper'
    || (e.kind === 'serpent' && !!e.isHead) || e.kind === 'pow'
  if (heavy) g.hitstopT = Math.max(g.hitstopT, 0.022)
  addScore(g, e.score, e.x, e.y, true)
  g.events.push({ type: 'enemyKill', kind: e.kind, x: e.x, y: e.y, heavy, score: e.score })

  if (fromResonance) {
    g.resonanceKills++
    awardMedal(g, 'resonance_kill')
  }
  if (fromPod) {
    g.podKills++
    checkPodMasterMedal(g)
  }

  // POW Carrier drops its guaranteed capsule!
  if (e.kind === 'pow') {
    dropPickup(g, e.x, e.y, e.dropKind)
  }

  // Spore Mine splits into 4 slow plasma orbs unless vaporized by Wave Cannon or Force!
  if (e.kind === 'mine' && !vaporized && g.started) {
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (Math.PI / 2) * k
      g.ebullets.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * 145, vy: Math.sin(a) * 145,
        r: 5, color: '#ff3b5c', life: 4,
      })
    }
  }

  // Serpent Head kill cascades explosions through all remaining segments!
  if (e.kind === 'serpent' && e.isHead && e.serpentGroupId !== undefined) {
    const gid = e.serpentGroupId
    let chain = 0
    for (let j = g.enemies.length - 1; j >= 0; j--) {
      const seg = g.enemies[j]!
      if (seg.serpentGroupId === gid) {
        chain++
        g.enemies.splice(j, 1)
        addScore(g, seg.score, seg.x, seg.y, true)
        g.events.push({ type: 'enemyKill', kind: 'serpent', x: seg.x, y: seg.y, heavy: false, score: seg.score })
      }
    }
    if (chain > 0) addCallout(g, `CHAIN +${chain * 100}!`, e.x, e.y - 16, '#ffd23f', 1.1)
  }

  // Formation clear bonus!
  if (e.formationId !== undefined) {
    const rec = g.formationCounts.get(e.formationId)
    if (rec) {
      rec.alive--
      if (rec.alive <= 0) {
        g.formationCounts.delete(e.formationId)
        const bonus = e.kind === 'hunter' ? 450 : 300
        addScore(g, bonus, e.x, e.y)
        addCallout(g, `FORMATION +${bonus}`, e.x, e.y - 18, '#ffd23f', 1.2)
        g.events.push({ type: 'formationClear', x: e.x, y: e.y, bonus })
      }
    }
  }
}

export function onShipHit(g: GameState): void {
  if (g.t < g.ship.invulnUntil || !g.ship.alive) return
  g.multIdx = 0
  g.mult = 1
  g.killCount = 0
  g.sectorNoHit = false
  g.rushNoHitStreak = 0
  g.shake = Math.min(1, g.shake + 0.9)
  g.screenFlash = Math.max(g.screenFlash, 0.35)
  g.screenFlashColor = '#ff3b5c'
  g.hitstopT = Math.max(g.hitstopT, 0.05)

  if (!g.started) {
    g.ship.alive = false
    g.ship.respawnAt = g.t + 1.0
    g.ship.invulnUntil = g.t + 3.0
    return
  }

  // Classic R-Type stakes: losing a ship strips sub-weapons & resets Force to Lv 1 standard!
  g.force.level = 1
  g.force.crystal = null
  g.force.mode = 'front'
  g.force.dockSide = 'front'
  g.bits = []
  g.upgrades = { missiles: false, rapid: false, quick: false }
  g.chargeT = 0
  g.lastChargeTier = 0

  g.lives--
  g.ship.alive = false
  if (g.lives <= 0) {
    g.lives = 0
    g.gameOver = true
    g.deathAt = g.t
    g.events.push({ type: 'playerHit', x: g.ship.x, y: g.ship.y, lives: 0, gameOver: true })
  } else {
    g.ship.respawnAt = g.t + 1.15
    g.ship.invulnUntil = g.ship.respawnAt + 2.6
    g.events.push({ type: 'playerHit', x: g.ship.x, y: g.ship.y, lives: g.lives, gameOver: false })
  }
}

// ---------------------------------------------------------------------------
// Attract-mode autopilot
// ---------------------------------------------------------------------------

function autopilot(g: GameState, dt: number): void {
  let threatY: number | null = null
  let bestX = Infinity
  for (const b of g.ebullets) {
    if (b.x > g.ship.x - 30 && b.x < g.ship.x + 420 && b.x < bestX) { bestX = b.x; threatY = b.y }
  }
  if (threatY === null) {
    for (const e of g.enemies) {
      if (e.x > g.ship.x && e.x < g.ship.x + 360 && e.x < bestX) { bestX = e.x; threatY = e.y }
    }
  }
  let targetY = g.H / 2 + Math.sin(g.t * 0.75) * g.H * 0.14
  if (threatY !== null) targetY = g.ship.y < threatY ? g.ship.y - 120 : g.ship.y + 120
  targetY = corridorClampY(g, targetY, g.ship.x, 36)
  targetY = clamp(targetY, 26, Math.min(g.H - 26, shipMaxY(g)))
  const targetX = clamp(Math.max(shipMinX(g), 48, g.W * 0.18), 24, g.W * 0.44)
  g.ship.x += clamp(targetX - g.ship.x, -1, 1) * SHIP_SPEED * 0.55 * dt
  g.ship.y += clamp(targetY - g.ship.y, -1, 1) * SHIP_SPEED * 0.9 * dt
}

// ---------------------------------------------------------------------------
// Boss AI update
// ---------------------------------------------------------------------------

function updateBoss(g: GameState, dt: number, d: ReturnType<typeof difficulty>): void {
  const b = g.boss
  if (!b) return
  b.t += dt
  b.flash = Math.max(0, b.flash - dt)

  if (b.entering) {
    b.x -= 155 * dt
    if (b.x <= b.targetX) { b.x = b.targetX; b.entering = false }
  } else {
    const sway = b.phase >= 2 ? 0.95 : 0.65
    const ampY = Math.min(g.H * 0.2, (floorYAt(g, b.x) - ceilYAt(g, b.x)) * 0.28)
    b.y = g.H / 2 + Math.sin(b.t * sway) * ampY
    b.x = b.targetX + Math.sin(b.t * 0.42) * 26 - (b.phase >= 2 && b.kind === 'dreadnought' ? 28 : 0)
  }

  // Update biomechanical tail (Dobkera-Prime)
  if (b.tail.length > 0) {
    for (let i = 0; i < b.tail.length; i++) {
      const seg = b.tail[i]!
      seg.x = b.x + 26 + i * 16
      seg.y = b.y + Math.sin(b.t * 3.4 - i * 0.65) * (10 + i * 3.5)
    }
  }

  // Update rotating Aegis Ring (Omega Seraph)
  if (b.ring && !b.ring.broken) {
    const dir = b.phase === 2 ? -1.15 : 0.72
    b.ring.angle += dt * dir
  }

  // Update destructible boss parts
  for (const part of b.parts) {
    part.flash = Math.max(0, part.flash - dt)
    if (!part.alive) continue
    if (part.orbitAngle !== undefined && part.orbitRadius !== undefined) {
      part.orbitAngle += dt * (b.phase >= 2 ? 1.35 : 0.75)
      part.x = b.x + Math.cos(part.orbitAngle) * part.orbitRadius
      part.y = b.y + Math.sin(part.orbitAngle) * part.orbitRadius
    } else if (part.kind === 'pincerTop' || part.kind === 'pincerBot') {
      // Archon Leviathan Detachable Force-Jousting Pincers!
      const homeX = b.x + part.ox
      const homeY = b.y + part.oy
      const st = part.joustState ?? 'attached'
      if (b.entering || !g.started || g.gameOver) {
        part.joustState = 'attached'
        part.x = homeX
        part.y = homeY
      } else if (st === 'attached') {
        part.x = homeX
        part.y = homeY
        part.joustCooldown = (part.joustCooldown ?? 2.6) - dt
        if (part.joustCooldown <= 0 && g.ship.alive) {
          part.joustState = 'telegraph'
          part.joustT = 0.55
          part.x = homeX - 16
          part.y = homeY
        }
      } else if (st === 'telegraph') {
        part.x = homeX - 18
        part.y += clamp(g.ship.y - part.y, -1, 1) * 90 * dt
        part.y = corridorClampY(g, part.y, part.x, 22)
        part.joustT = (part.joustT ?? 0) - dt
        if (part.joustT <= 0) {
          part.joustState = 'lunge'
          part.joustT = 1.05
          part.joustVx = b.phase >= 2 ? -560 : -470
          part.joustVy = clamp((g.ship.y - part.y) * 1.4, -140, 140)
        }
      } else if (st === 'lunge') {
        part.x += (part.joustVx ?? -480) * dt
        part.y = corridorClampY(g, part.y + (part.joustVy ?? 0) * dt, part.x, 22)
        part.joustT = (part.joustT ?? 0) - dt
        if (part.joustT <= 0 || part.x <= Math.max(64, g.W * 0.08)) {
          part.joustState = 'return'
        }
      } else if (st === 'stunned') {
        part.x = clamp(part.x + (part.joustVx ?? 320) * dt, 40, b.x - 10)
        part.joustVx = (part.joustVx ?? 0) * Math.exp(-3.5 * dt)
        part.joustT = (part.joustT ?? 0) - dt
        if (part.joustT <= 0) part.joustState = 'return'
      } else if (st === 'return') {
        const dx = homeX - part.x
        const dy = homeY - part.y
        const dist = Math.hypot(dx, dy)
        if (dist <= 16) {
          part.x = homeX
          part.y = homeY
          part.joustState = 'attached'
          part.joustCooldown = b.phase >= 3 ? 1.8 : b.phase === 2 ? 2.3 : 3.2
        } else {
          part.x += (dx / dist) * 480 * dt
          part.y += (dy / dist) * 480 * dt
        }
      }
    } else {
      part.x = b.x + part.ox
      part.y = b.y + part.oy
    }
    if (!g.started || b.entering || !g.ship.alive || g.gameOver) continue
    part.shotT -= dt
    if (part.shotT <= 0 && part.kind !== 'shield' && part.joustState !== 'lunge' && part.joustState !== 'stunned') {
      const dx = g.ship.x - part.x
      const dy = g.ship.y - part.y
      const len = Math.hypot(dx, dy) || 1
      const sp = d.eshot * 0.9
      if (part.kind === 'missileBot') {
        part.shotT = b.phase >= 2 ? 1.5 : 2.1
        g.ebullets.push({ x: part.x - 10, y: part.y, vx: -sp * 0.65, vy: dy > 0 ? 70 : -70, r: 5, color: '#ffd23f', homing: true, life: 4.5 })
      } else if (part.kind === 'turretTop') {
        part.shotT = b.phase >= 2 ? 1.4 : 1.9
        const baseA = Math.atan2(dy, dx)
        for (const da of [-0.18, 0, 0.18]) {
          g.ebullets.push({ x: part.x - 12, y: part.y, vx: Math.cos(baseA + da) * sp, vy: Math.sin(baseA + da) * sp, r: 4, color: '#ff8a3d', life: 4 })
        }
      } else if (part.kind === 'pylonTop' || part.kind === 'pylonBot') {
        part.shotT = b.phase >= 2 ? 1.3 : 1.85
        g.ebullets.push({ x: part.x - 12, y: part.y, vx: dx / len * sp, vy: dy / len * sp, r: 4, color: '#ff2fa0', life: 4 })
      } else if (part.kind === 'coolRod') {
        part.shotT = b.phase >= 2 ? 1.55 : 2.15
        const baseA = Math.atan2(dy, dx)
        for (const da of [-0.12, 0.12]) {
          g.ebullets.push({ x: part.x - 10, y: part.y, vx: Math.cos(baseA + da) * sp * 0.95, vy: Math.sin(baseA + da) * sp * 0.95, r: 4, color: '#3fd8b0', life: 4 })
        }
      } else if (part.kind === 'pincerTop' || part.kind === 'pincerBot') {
        part.shotT = b.phase >= 2 ? 1.45 : 2.0
        g.ebullets.push({ x: part.x - 14, y: part.y, vx: dx / len * sp * 1.05, vy: dy / len * sp * 1.05, r: 5, color: '#ff3b5c', life: 4 })
      } else {
        part.shotT = b.phase >= 2 ? 1.35 : 1.95
        g.ebullets.push({ x: part.x - 12, y: part.y, vx: dx / len * sp, vy: dy / len * sp, r: 4, color: '#ff8a3d', life: 4 })
      }
      g.events.push({ type: 'enemyShoot', x: part.x, y: part.y })
    }
  }

  // Update telegraphed Boss Lasers (including Hyperion Meltdown & Leviathan sweeping beams!)
  for (let i = b.lasers.length - 1; i >= 0; i--) {
    const l = b.lasers[i]!
    const part = l.fromPartId ? b.parts.find(p => p.id === l.fromPartId) : null
    if (part && !part.alive) { b.lasers.splice(i, 1); continue }
    l.x = part ? part.x - 14 : b.x - 20
    l.y = part ? part.y : b.y
    if (l.warnT > 0) {
      l.warnT -= dt
      if (l.warnT <= 0) {
        g.shake = Math.min(1, g.shake + 0.35)
        g.events.push({ type: 'bossLaserFire', x: l.x, y: l.y })
      }
    } else {
      if (l.sweepRate) l.angle += l.sweepRate * dt
      l.activeT -= dt
      // Check ship collision with horizontal/angled/sweeping laser beam
      if (g.started && g.ship.alive && !g.gameOver && g.t >= g.ship.invulnUntil) {
        const dx = g.ship.x - l.x
        const dy = g.ship.y - l.y
        const ca = Math.cos(l.angle)
        const sa = Math.sin(l.angle)
        const along = dx * ca + dy * sa
        const perp = Math.abs(-dx * sa + dy * ca)
        if (along > 0 && perp < l.width * 0.5 + 8) {
          onShipHit(g)
        }
      }
      if (l.activeT <= 0) b.lasers.splice(i, 1)
    }
  }

  if (!g.started || b.entering || !g.ship.alive || g.gameOver) return

  // Core attacks per boss & phase
  b.shotT -= dt
  if (b.shotT <= 0) {
    b.shotT = Math.max(0.65, (b.phase >= 2 ? 0.95 : 1.35) - (g.loop - 1) * 0.1)
    const dx = g.ship.x - b.x
    const dy = g.ship.y - b.y
    const baseA = Math.atan2(dy, dx)
    const sp = d.eshot * 0.92
    const spread = b.phase >= 2 ? [-0.22, 0, 0.22] : [0]
    for (const da of spread) {
      g.ebullets.push({ x: b.x - 20, y: b.y, vx: Math.cos(baseA + da) * sp, vy: Math.sin(baseA + da) * sp, r: 5, color: '#ff3b5c', life: 4 })
    }
  }

  b.burstT -= dt
  if (b.burstT <= 0) {
    b.burstT = b.phase >= 3 ? 2.1 : b.phase === 2 ? 2.8 : 3.8
    const count = b.phase >= 3 ? 12 : b.phase === 2 ? 10 : 8
    const sp = d.eshot * (b.phase >= 2 ? 0.68 : 0.58)
    for (let k = 0; k < count; k++) {
      const a = (Math.PI * 2 / count) * k + b.t * 0.7
      g.ebullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 4, color: b.kind === 'hyperion' ? '#ffd23f' : '#ff8a3d', life: 5 })
    }
  }

  // Telegraphed death-beams & sweeping meltdown lasers
  b.laserT -= dt
  if (b.laserT <= 0) {
    if (b.kind === 'hyperion') {
      // Hyperion Core Meltdown Laser Sweep!
      b.laserT = b.phase >= 2 ? 3.5 : 4.1
      const sign = b.sweepSign
      b.sweepSign = -b.sweepSign
      if (b.phase >= 2) {
        // Twin counter-sweeping meltdown scissor beams!
        for (const sgn of [-1, 1]) {
          b.lasers.push({
            id: g.nextId++,
            x: b.x - 20,
            y: b.y,
            angle: Math.PI + sgn * 0.56,
            sweepRate: -sgn * 0.44,
            width: 18,
            warnT: 0.95,
            maxWarn: 0.95,
            activeT: 1.2,
            maxActive: 1.2,
            color: '#ffd23f',
          })
        }
      } else {
        b.lasers.push({
          id: g.nextId++,
          x: b.x - 20,
          y: b.y,
          angle: Math.PI - sign * 0.36,
          sweepRate: sign * 0.62,
          width: 20,
          warnT: 0.9,
          maxWarn: 0.9,
          activeT: 1.15,
          maxActive: 1.15,
          color: '#3fd8b0',
        })
      }
    } else if (b.kind === 'leviathan' && b.phase >= 2) {
      b.laserT = b.phase >= 3 ? 3.1 : 4.2
      const sign = b.sweepSign
      b.sweepSign = -b.sweepSign
      b.lasers.push({
        id: g.nextId++,
        x: b.x - 22,
        y: b.y,
        angle: Math.PI - sign * (b.phase >= 3 ? 0.44 : 0.25),
        sweepRate: sign * (b.phase >= 3 ? 0.68 : 0.4),
        width: b.phase >= 3 ? 24 : 20,
        warnT: 0.95,
        maxWarn: 0.95,
        activeT: 1.0,
        maxActive: 1.0,
        color: '#ff2fa0',
      })
    } else if (b.phase >= 2 || b.kind === 'seraph') {
      b.laserT = b.phase >= 3 ? 3.2 : 4.4
      b.lasers.push({
        id: g.nextId++,
        x: b.x - 20,
        y: b.y,
        angle: Math.PI, // fires dead-left across the arena
        width: b.phase >= 3 ? 24 : 18,
        warnT: 1.0,
        maxWarn: 1.0,
        activeT: 0.75,
        maxActive: 0.75,
        color: b.kind === 'seraph' ? '#ff2fa0' : '#ff8a3d',
      })
    }
  }

  // Bio-spore / hatchling / Hunter escort spawns in Phase 2+
  if (b.phase >= 2 && (b.kind === 'dobkera' || b.kind === 'hydra' || (b.kind === 'leviathan' && b.phase >= 3))) {
    b.spawnT -= dt
    if (b.spawnT <= 0 && g.enemies.length < 6) {
      b.spawnT = 4.8
      for (const oy of [-32, 32]) {
        g.enemies.push({
          id: g.nextId++,
          kind: b.kind === 'leviathan' ? 'hunter' : 'drone',
          x: b.x - 26,
          y: corridorClampY(g, b.y + oy, b.x - 26, 24),
          vx: (b.kind === 'leviathan' ? 220 : 195) * d.speedMul,
          vy: 0,
          size: b.kind === 'leviathan' ? 15 : 12,
          hp: b.kind === 'leviathan' ? 2 : 1,
          maxHp: b.kind === 'leviathan' ? 2 : 1,
          t: 0, score: b.kind === 'leviathan' ? 140 : 60, flash: 0, phase: oy,
          shotT: 1.1, dashT: 0.5,
        })
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Main simulation step
// ---------------------------------------------------------------------------

export function stepGame(g: GameState, rawDt: number, input: StepInput = {}): void {
  const dt = clamp(rawDt > 0 ? rawDt : 0.016, 0.001, 0.05)
  g.t += dt

  // Visual decay always runs (even during hitstop)
  g.shake = Math.max(0, g.shake - 2.8 * dt)
  if (g.beamShakeT > 0) {
    g.beamShakeT -= dt
    g.shake = Math.max(g.shake, 0.5)
  }
  g.screenFlash = Math.max(0, g.screenFlash - 2.6 * dt)
  g.force.dockFlash = Math.max(0, g.force.dockFlash - 3.2 * dt)
  g.force.absorbFlash = Math.max(0, g.force.absorbFlash - 4.5 * dt)

  // Callouts & banners advance smoothly
  for (let i = g.callouts.length - 1; i >= 0; i--) {
    const c = g.callouts[i]!
    c.t += dt
    if (c.t >= c.maxT) g.callouts.splice(i, 1)
  }
  if (g.banner) {
    g.banner.t += dt
    if (g.banner.t >= g.banner.maxT) g.banner = null
  }
  if (g.medalToast) {
    g.medalToast.t += dt
    if (g.medalToast.t >= g.medalToast.maxT) g.medalToast = null
  }

  // Hitstop freezes physical motion briefly for heavy arcade crunch!
  if (g.hitstopT > 0) {
    g.hitstopT = Math.max(0, g.hitstopT - dt)
    return
  }

  const demo = !g.started
  const d = difficulty(g)
  const world = demo ? 95 : d.world
  g.lastWorldSpeed = world

  if (!demo && !g.gameOver) {
    if (g.mode === 'boss_rush') {
      g.rushTime += dt
    } else {
      const prevM = Math.floor(g.distPx / 50)
      g.distPx += world * dt
      const nextM = Math.floor(g.distPx / 50)
      if (nextM > prevM) g.score += (nextM - prevM)
    }
  }
  g.elapsed += dt
  if (!g.boss && g.bossWarningT <= 0 && !g.gameOver && g.mode === 'campaign') {
    g.sectorElapsed += dt
  }
  if (g.sectorBlend < 1) g.sectorBlend = Math.min(1, g.sectorBlend + dt * 0.45)

  // Smoothly open terrain when boss approaches, fights, or during Boss Rush!
  const wantOpen = g.mode === 'boss_rush' || g.boss || g.bossWarningT > 0 ? 1 : 0
  g.bossOpen += (wantOpen - g.bossOpen) * Math.min(1, dt * 2.2)

  // Terrain & starfield scroll
  g.scrollX += world * dt
  g.terrainPhase += dt * 0.26
  for (const s of g.stars) {
    const sp = s.layer === 0 ? world * 0.14 + 6 : s.layer === 1 ? world * 0.36 + 12 : world * 0.85 + 24
    s.x -= sp * dt
    if (s.x < -8) { s.x = g.W + 8; s.y = g.rng() * g.H }
  }

  // Respawn
  if (!g.ship.alive && !g.gameOver && g.t >= g.ship.respawnAt) {
    g.ship.alive = true
    g.ship.x = Math.max(shipMinX(g), 48, g.W * 0.18)
    g.ship.y = g.H / 2
    g.force.mode = 'front'
    g.force.dockSide = 'front'
    g.force.x = g.ship.x + 28
    g.force.y = g.ship.y
  }

  // Ship movement
  if (g.ship.alive && !g.gameOver) {
    const prevX = g.ship.x
    const prevY = g.ship.y
    const speed = g.upgrades.rapid ? SHIP_RAPID_SPEED : SHIP_SPEED
    if (demo) {
      autopilot(g, dt)
    } else if (input.touchTarget) {
      const dx = input.touchTarget.x - g.ship.x
      const dy = input.touchTarget.y - g.ship.y
      const mx = Math.abs(dx) > 5 ? clamp(dx / 55, -1, 1) : 0
      const my = Math.abs(dy) > 5 ? clamp(dy / 55, -1, 1) : 0
      g.ship.x += mx * speed * 1.18 * dt
      g.ship.y += my * speed * 1.18 * dt
    } else {
      let mx = input.mx ?? 0
      let my = input.my ?? 0
      if (mx && my) { const l = Math.hypot(mx, my); mx /= l; my /= l }
      g.ship.x += mx * speed * dt
      g.ship.y += my * speed * dt
    }
    g.ship.x = clamp(g.ship.x, shipMinX(g), g.W * 0.62)
    g.ship.y = clamp(g.ship.y, 18, shipMaxY(g))
    g.ship.vx = (g.ship.x - prevX) / dt
    g.ship.vy = (g.ship.y - prevY) / dt

    // Cave wall collision
    if (!demo && g.t >= g.ship.invulnUntil && insideTerrain(g, g.ship.x, g.ship.y, 8)) {
      onShipHit(g)
    }
  }

  // Force Pod kinematics & classic R-Type front/rear docking
  const f = g.force
  f.angle += dt * (4.4 + f.level * 0.8)
  f.launchGrace = Math.max(0, f.launchGrace - dt)
  f.flipT = Math.max(0, f.flipT - dt)
  f.ramCooldown = Math.max(0, f.ramCooldown - dt)

  if (g.ship.alive && !g.gameOver) {
    if (f.mode === 'front' || f.mode === 'rear') {
      const tx = g.ship.x + (f.mode === 'front' ? 28 : -28)
      const ty = g.ship.y
      if (f.flipT > 0) {
        // Swing smoothly in a tight arc around the hull during quick-flip.
        const p = 1 - f.flipT / 0.16
        const arcA = f.mode === 'rear' ? p * Math.PI : Math.PI + p * Math.PI
        f.x = g.ship.x + Math.cos(arcA) * 28
        f.y = g.ship.y + Math.sin(arcA) * 22
      } else {
        f.x += (tx - f.x) * Math.min(1, dt * 22)
        f.y += (ty - f.y) * Math.min(1, dt * 22)
      }
    } else if (f.mode === 'launched') {
      f.vx *= Math.exp(-3.4 * dt)
      f.x = clamp(f.x + f.vx * dt, 22, g.W * 0.86)
      f.y += (g.ship.y - f.y) * Math.min(1, dt * 3.2)
      f.y = corridorClampY(g, f.y, f.x, 16)
      // Physical contact auto-docks on whichever side the ship approaches!
      if (f.launchGrace <= 0 && Math.hypot(f.x - g.ship.x, f.y - g.ship.y) < 28) {
        const side: DockSide = f.x >= g.ship.x - 4 ? 'front' : 'rear'
        f.mode = side
        f.dockSide = side
        f.dockFlash = 1.0
        g.events.push({ type: 'forceDock', side, x: f.x, y: f.y })
      }
    } else if (f.mode === 'returning') {
      const dx = g.ship.x - f.x
      const dy = g.ship.y - f.y
      const dist = Math.hypot(dx, dy)
      if (dist < 30) {
        const side: DockSide = f.x >= g.ship.x - 4 ? 'front' : 'rear'
        f.mode = side
        f.dockSide = side
        f.dockFlash = 1.0
        g.events.push({ type: 'forceDock', side, x: f.x, y: f.y })
      } else {
        const pull = 940
        f.x += (dx / dist) * pull * dt
        f.y += (dy / dist) * pull * dt
      }
    }

    // Orbital Bits (Lv 3)
    for (const bit of g.bits) {
      bit.angle += dt * 5.2
      const tx = g.ship.x - 4
      const ty = corridorClampY(g, g.ship.y + bit.side * 30, tx, 14)
      bit.x += (tx - bit.x) * Math.min(1, dt * 16)
      bit.y += (ty - bit.y) * Math.min(1, dt * 16)
    }
  }

  // Firing + Multi-tier Wave Cannon charging
  const firing = demo || !!input.firing
  if (firing && g.ship.alive && !g.gameOver) {
    const maxCharge = chargeTimeForTier(g, 3) * 1.05
    g.chargeT = Math.min(maxCharge, g.chargeT + dt)
    const tier = currentChargeTier(g)
    if (tier !== 0 && tier > g.lastChargeTier) {
      g.lastChargeTier = tier
      if (!demo) g.events.push({ type: 'chargeTier', tier })
    }
    const interval = g.upgrades.rapid ? FIRE_INTERVAL_RAPID : FIRE_INTERVAL
    g.fireT += dt
    if (g.fireT >= interval) {
      g.fireT = 0
      shootVolley(g)
      if (!demo) g.events.push({ type: 'shoot', rapid: g.upgrades.rapid })
    }
    if (g.force.crystal) {
      g.crystalT += dt
      const cInt = g.force.crystal === 'yellow' ? CRYSTAL_INTERVAL * 1.25 : CRYSTAL_INTERVAL
      if (g.crystalT >= cInt) {
        g.crystalT = 0
        fireCrystalVolley(g)
      }
    }
    if (g.upgrades.missiles) {
      g.missileT += dt
      if (g.missileT >= MISSILE_INTERVAL) {
        g.missileT = 0
        fireMissiles(g)
      }
    }
    if (demo && g.chargeT >= chargeTimeForTier(g, 2)) {
      releaseWaveCannon(g)
    }
  } else {
    if (!demo && g.chargeT >= chargeTimeForTier(g, 1) && g.ship.alive && !g.gameOver) {
      releaseWaveCannon(g)
    } else {
      g.chargeT = 0
      g.lastChargeTier = 0
    }
    g.fireT = FIRE_INTERVAL
  }

  // Update Player Bullets (Pulse, Helix, Reflect, Ground Crawler, Homing Missiles)
  for (let i = g.bullets.length - 1; i >= 0; i--) {
    const b = g.bullets[i]!
    b.age += dt
    b.life -= dt
    if (b.life <= 0) { g.bullets.splice(i, 1); continue }

    if (b.kind === 'helix') {
      b.x += b.vx * dt
      b.y = (b.baseY ?? b.y) + Math.sin(b.age * 24 + (b.phase ?? 0)) * (b.amp ?? 14)
    } else if (b.kind === 'reflect') {
      b.x += b.vx * dt
      b.y += b.vy * dt
      const cy = ceilYAt(g, b.x) + 4
      const fy = floorYAt(g, b.x) - 4
      if (b.y <= cy && b.vy < 0) {
        if ((b.bounces ?? 0) > 0) {
          b.y = cy
          b.vy = -b.vy
          b.bounces!--
          g.events.push({ type: 'reflectBounce', x: b.x, y: b.y })
        } else {
          g.bullets.splice(i, 1); continue
        }
      } else if (b.y >= fy && b.vy > 0) {
        if ((b.bounces ?? 0) > 0) {
          b.y = fy
          b.vy = -b.vy
          b.bounces!--
          g.events.push({ type: 'reflectBounce', x: b.x, y: b.y })
        } else {
          g.bullets.splice(i, 1); continue
        }
      }
      if (b.trail) {
        b.trail.push({ x: b.x, y: b.y })
        if (b.trail.length > 6) b.trail.shift()
      }
    } else if (b.kind === 'ground') {
      if (!b.crawling) {
        b.x += b.vx * dt
        b.y += b.vy * dt
        const cy = ceilYAt(g, b.x) + 6
        const fy = floorYAt(g, b.x) - 6
        if (b.y <= cy) { b.y = cy; b.crawling = 'ceil'; b.vx = (b.crawlDir ?? 1) * 560; b.vy = 0 }
        else if (b.y >= fy) { b.y = fy; b.crawling = 'floor'; b.vx = (b.crawlDir ?? 1) * 560; b.vy = 0 }
      } else {
        b.x += b.vx * dt
        b.y = b.crawling === 'ceil' ? ceilYAt(g, b.x) + 6 : floorYAt(g, b.x) - 6
      }
    } else if (b.kind === 'missile') {
      // Homing micro-missile locks onto nearest live enemy or boss part ahead.
      let target: { x: number; y: number } | null = null
      let bestD = Infinity
      for (const e of g.enemies) {
        const dist = Math.hypot(e.x - b.x, e.y - b.y)
        if (e.x > b.x - 40 && dist < bestD) { bestD = dist; target = e }
      }
      if (!target && g.boss) {
        const part = g.boss.parts.find(p => p.alive)
        target = part ?? g.boss
      }
      if (target) {
        const dx = target.x - b.x
        const dy = target.y - b.y
        const len = Math.hypot(dx, dy) || 1
        const desiredVx = (dx / len) * 640
        const desiredVy = (dy / len) * 640
        b.vx += (desiredVx - b.vx) * Math.min(1, dt * 7.5)
        b.vy += (desiredVy - b.vy) * Math.min(1, dt * 7.5)
      } else {
        b.vx = Math.min(680, b.vx + 500 * dt)
        b.vy *= Math.exp(-4 * dt)
      }
      b.x += b.vx * dt
      b.y += b.vy * dt
    } else {
      b.x += b.vx * dt
      b.y += b.vy * dt
    }

    if (b.x > g.W + 40 || b.x < -40 || b.y < -40 || b.y > g.H + 40) {
      g.bullets.splice(i, 1)
      continue
    }
    // Pulse/bit/missile die on rock walls (Helix, Reflect & Ground handle walls specially)
    if ((b.kind === 'pulse' || b.kind === 'bit' || b.kind === 'missile') && insideTerrain(g, b.x, b.y, 2)) {
      g.bullets.splice(i, 1)
    }
  }

  // Update Wave Cannon Beams (+ Force Pod Tether Discharge RESONANCE AMPLIFIER!)
  for (let i = g.beams.length - 1; i >= 0; i--) {
    const bm = g.beams[i]!
    bm.t += dt
    bm.x += bm.vx * dt
    bm.life -= dt
    if (bm.life <= 0 || bm.x - 140 > g.W) { g.beams.splice(i, 1); continue }

    // RESONANCE AMPLIFIER: Tier 2/3 Wave Cannon passing through a launched Force Pod ahead!
    if (
      bm.tier >= 2
      && !bm.amplified
      && g.ship.alive
      && !g.gameOver
      && (f.mode === 'launched' || f.mode === 'returning')
      && f.x > g.ship.x + 16
      && Math.abs(bm.x - f.x) < 78
      && Math.abs(bm.y - f.y) < bm.width * 0.58 + 26
    ) {
      bm.amplified = true
      bm.ampX = f.x
      bm.ampY = f.y
      bm.width = Math.round(bm.width * 1.65)
      bm.damage = Math.round(bm.damage * 1.65)
      bm.life = Math.max(bm.life, 1.35)
      g.resonanceCount++
      f.dockFlash = 1.0
      g.hitstopT = Math.max(g.hitstopT, 0.055)
      g.shake = 1.0
      g.beamShakeT = 0.28
      g.screenFlash = Math.max(g.screenFlash, 0.36)
      g.screenFlashColor = '#ff8ae0'
      const wasMax = g.multIdx >= MULT_STEPS.length - 1
      if (!wasMax) {
        g.multIdx++
        g.mult = MULT_STEPS[g.multIdx]!
        g.events.push({ type: 'multUp', mult: g.mult, x: f.x, y: f.y - 24 })
      }
      addScore(g, wasMax ? 1000 : 500, f.x, f.y)
      addCallout(g, `RESONANCE AMP X${g.mult}!`, f.x, f.y - 22, '#ff8ae0', 1.3)
      g.events.push({ type: 'resonanceAmplify', tier: bm.tier as 2 | 3, x: f.x, y: f.y, mult: g.mult })
    }

    // Vaporize enemy bullets in beam path!
    const reachX = bm.amplified ? 120 : 100
    for (let j = g.ebullets.length - 1; j >= 0; j--) {
      const eb = g.ebullets[j]!
      if (Math.abs(eb.x - bm.x) < reachX && Math.abs(eb.y - bm.y) < bm.width * 0.72) {
        g.ebullets.splice(j, 1)
      }
    }
    // Pierce enemies (and safely vaporize Spore Mines & Shielders!)
    for (let j = g.enemies.length - 1; j >= 0; j--) {
      const e = g.enemies[j]!
      if (bm.hitIds.has(e.id)) continue
      if (Math.abs(e.x - bm.x) < (bm.amplified ? 102 : 82) && Math.abs(e.y - bm.y) < bm.width * 0.65 + e.size * 0.5) {
        bm.hitIds.add(e.id)
        e.hp -= bm.damage
        e.flash = 0.08
        if (e.hp <= 0) killEnemyAt(g, j, true, bm.amplified)
        else g.events.push({ type: 'enemyHit', x: e.x, y: e.y })
      }
    }
    // Pierce Boss parts & Core (Wave Cannon punches through bow armor!)
    if (g.boss) {
      const b = g.boss
      for (const part of b.parts) {
        if (!part.alive || bm.hitIds.has(part.id)) continue
        if (Math.abs(part.x - bm.x) < (bm.amplified ? 110 : 90) && Math.abs(part.y - bm.y) < bm.width * 0.62 + part.r) {
          bm.hitIds.add(part.id)
          damageBossPart(g, b, part, bm.damage, bm.amplified)
          if (!g.boss) break
        }
      }
      if (g.boss && !bm.hitIds.has(g.boss.id)) {
        if (Math.abs(g.boss.x - bm.x) < (bm.amplified ? 115 : 95) && Math.abs(g.boss.y - bm.y) < bm.width * 0.62 + g.boss.coreR + 12) {
          bm.hitIds.add(g.boss.id)
          damageBossCore(g, g.boss, bm.damage, bm.tier >= 2, bm.amplified)
        }
      }
    }
  }

  // Pickups
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const p = g.pickups[i]!
    p.t += dt
    p.x -= world * 0.58 * dt
    p.y = corridorClampY(g, p.y + Math.sin(p.t * 3.5) * 18 * dt, p.x, 22)
    p.life -= dt
    if (g.ship.alive && !g.gameOver && Math.hypot(p.x - g.ship.x, p.y - g.ship.y) < 32) {
      applyPickup(g, p.kind, p.x, p.y)
      g.pickups.splice(i, 1)
    } else if (p.life <= 0 || p.x < -30) {
      g.pickups.splice(i, 1)
    }
  }

  // Bulkhead Laser Gates (Sectors 2, 4, 5 — Campaign only)
  const sec = currentSector(g)
  if (g.mode === 'campaign' && sec.hasLaserGates && !g.boss && g.bossWarningT <= 0 && g.started && !g.gameOver) {
    g.gateTimer -= dt
    if (g.gateTimer <= 0) {
      spawnLaserGate(g)
      g.gateTimer = Math.max(7.5, 11.5 - g.loop)
    }
  }
  for (let i = g.gates.length - 1; i >= 0; i--) {
    const gate = g.gates[i]!
    gate.x -= world * dt
    gate.cycleT = (gate.cycleT + dt) % gate.period
    const activeStart = gate.period - gate.activeDur
    const warnStart = activeStart - gate.warnDur
    gate.state = gate.cycleT >= activeStart ? 'active' : gate.cycleT >= warnStart ? 'warn' : 'idle'
    if (gate.state === 'active' && g.started && g.ship.alive && !g.gameOver && g.t >= g.ship.invulnUntil) {
      if (Math.abs(g.ship.x - gate.x) < 12) {
        onShipHit(g)
      }
    }
    if (gate.x < -40) g.gates.splice(i, 1)
  }

  // Rear Ambush Edge Warnings -> spawn Stalker from behind!
  for (let i = g.edgeWarnings.length - 1; i >= 0; i--) {
    const w = g.edgeWarnings[i]!
    w.t += dt
    if (w.t >= w.duration && !w.spawned) {
      w.spawned = true
      const hp = 2 + Math.min(2, d.hpBonus)
      g.enemies.push({
        id: g.nextId++,
        kind: 'stalker',
        x: -20,
        y: corridorClampY(g, w.y, 10, 26),
        vx: -290 * d.speedMul, // negative vx means flies RIGHT (since x -= vx * dt)
        vy: 0,
        size: 14, hp, maxHp: hp,
        t: 0, score: 160, flash: 0, phase: 0,
      })
      g.edgeWarnings.splice(i, 1)
    }
  }

  // POW Carrier schedule (Campaign / Demo only)
  if (!g.gameOver && g.mode === 'campaign' && !g.boss && g.bossWarningT <= 0) {
    g.powTimer -= dt
    if (g.powTimer <= 0) {
      spawnPowCarrier(g)
      g.powTimer = demo ? 11 : 10.5
    }
  }

  // Wave spawning & Boss Warning -> Boss Trigger (Campaign vs Boss Rush)
  if (!g.gameOver) {
    if (g.mode === 'boss_rush') {
      if (!g.boss && g.bossWarningT <= 0 && g.rushNextBossT > 0) {
        g.rushNextBossT -= dt
        if (g.rushNextBossT <= 0) {
          g.rushNextBossT = 0
          g.bossWarningT = 1.4
          g.banner = {
            title: `WARNING // BOSS ${g.rushBossIndex + 1}/${SECTORS.length}`,
            subtitle: sec.bossName,
            color: '#ff3b5c',
            t: 0,
            maxT: 1.4,
          }
          g.events.push({ type: 'bossWarning', name: sec.bossName, sector: g.sectorIdx })
        }
      }
      if (g.bossWarningT > 0) {
        g.bossWarningT -= dt
        if (g.bossWarningT <= 0) {
          g.bossWarningT = 0
          spawnBoss(g)
        }
      }
    } else {
      if (!g.boss && g.bossWarningT <= 0 && !demo && g.sectorElapsed >= SECTOR_DURATION) {
        g.bossWarningT = BOSS_WARNING_TIME
        g.banner = {
          title: 'WARNING // BOSS APPROACHING',
          subtitle: sec.bossName,
          color: '#ff3b5c',
          t: 0,
          maxT: BOSS_WARNING_TIME,
        }
        g.events.push({ type: 'bossWarning', name: sec.bossName, sector: g.sectorIdx })
      }
      if (g.bossWarningT > 0) {
        g.bossWarningT -= dt
        if (g.bossWarningT <= 0) {
          g.bossWarningT = 0
          spawnBoss(g)
        }
      }
      if (g.bossWarningT <= 0) {
        g.spawnT -= dt
        if (g.spawnT <= 0) {
          if (!g.boss) spawnWave(g, d)
          g.spawnT = (demo ? 2.1 : d.spawnEvery) * (0.82 + g.rng() * 0.36)
        }
      }
    }
  }

  if (g.boss) updateBoss(g, dt, d)

  // Update Enemies
  for (let i = g.enemies.length - 1; i >= 0; i--) {
    const e = g.enemies[i]!
    e.t += dt
    e.flash = Math.max(0, e.flash - dt)

    if (e.kind === 'weaver' || e.kind === 'serpent') {
      e.x -= e.vx * dt
      e.y = corridorClampY(g, (e.baseY ?? e.y) + Math.sin(e.t * (e.freq ?? 2) + e.phase) * (e.amp ?? 45), e.x, 20)
    } else if (e.kind === 'drone') {
      e.x -= e.vx * dt
      e.y = corridorClampY(g, e.y + Math.sin(e.t * 3.2 + e.phase) * 42 * dt, e.x, 20)
    } else if (e.kind === 'pow') {
      e.x -= e.vx * dt
      e.y = corridorClampY(g, e.y + Math.sin(e.t * 2.1 + e.phase) * 32 * dt, e.x, 26)
    } else if (e.kind === 'mine') {
      e.x -= e.vx * dt
      e.y = corridorClampY(g, e.y + Math.sin(e.t * 1.5 + e.phase) * 26 * dt, e.x, 26)
    } else if (e.kind === 'hex') {
      e.x -= e.vx * dt
      e.y += Math.cos(e.t * 1.2) * 45 * dt + clamp(g.ship.y - e.y, -1, 1) * 28 * dt
      e.y = corridorClampY(g, e.y, e.x, 24)
    } else if (e.kind === 'stalker') {
      // Flies right (from behind!) and gently tracks player lane.
      e.x -= e.vx * dt
      e.y = corridorClampY(g, e.y + clamp(g.ship.y - e.y, -1, 1) * 60 * dt, e.x, 22)
    } else if (e.kind === 'turret') {
      // Anchored directly to moving cave ceiling/floor!
      e.x -= world * dt
      e.y = e.side === 'ceil' ? ceilYAt(g, e.x) + 8 : floorYAt(g, e.x) - 8
      e.aimAngle = Math.atan2(g.ship.y - e.y, g.ship.x - e.x)
      if (!demo && g.ship.alive && !g.gameOver && e.x > 40 && e.x < g.W - 20) {
        if ((e.telegraphT ?? 0) > 0) {
          e.telegraphT! -= dt
          if (e.telegraphT! <= 0) {
            const sp = d.eshot * 0.92
            g.ebullets.push({
              x: e.x + Math.cos(e.aimAngle) * 10,
              y: e.y + Math.sin(e.aimAngle) * 10,
              vx: Math.cos(e.aimAngle) * sp,
              vy: Math.sin(e.aimAngle) * sp,
              r: 4, color: '#ff8a3d', life: 4,
            })
            g.events.push({ type: 'enemyShoot', x: e.x, y: e.y })
            e.shotT = Math.max(1.2, 2.2 - g.sectorIdx * 0.15)
          }
        } else {
          e.shotT = (e.shotT ?? 1.5) - dt
          if (e.shotT <= 0) e.telegraphT = 0.35
        }
      }
    } else if (e.kind === 'shielder') {
      e.x -= e.vx * dt
      e.y = corridorClampY(g, e.y + Math.sin(e.t * 1.4 + e.phase) * 38 * dt, e.x, 26)
      if (!demo && g.ship.alive && !g.gameOver && e.x < g.W - 30) {
        e.shotT = (e.shotT ?? 1.6) - dt
        if (e.shotT <= 0) {
          e.shotT = 1.9
          g.ebullets.push({ x: e.x - 16, y: e.y, vx: -d.eshot * 0.9, vy: 0, r: 4, color: '#ff8a3d', life: 4 })
          g.events.push({ type: 'enemyShoot', x: e.x, y: e.y })
        }
      }
    } else if (e.kind === 'railgun') {
      // Magnetic Rail Cannon (S5/S6): parks right, locks lane telegraph, fires blazing rail slug!
      if (!e.parked) {
        e.x -= e.vx * dt
        if (e.x <= g.W * 0.80) e.parked = true
      } else {
        // Gentle tracking when not locked in telegraph
        if ((e.railWarnT ?? 0) <= 0) {
          e.y = corridorClampY(g, e.y + clamp(g.ship.y - e.y, -1, 1) * 58 * dt, e.x, 30)
        }
        if (!demo && g.ship.alive && !g.gameOver) {
          if ((e.railWarnT ?? 0) > 0) {
            e.railWarnT! -= dt
            if (e.railWarnT! <= 0) {
              g.ebullets.push({
                x: e.x - 16,
                y: e.railTargetY ?? e.y,
                vx: -Math.max(460, d.eshot * 1.65),
                vy: 0,
                r: 5,
                color: '#2ff3ff',
                life: 3.0,
              })
              g.events.push({ type: 'railFire', x: e.x - 14, y: e.y })
              e.shotT = Math.max(1.5, 2.4 - (g.loop - 1) * 0.2)
            }
          } else {
            e.shotT = (e.shotT ?? 1.2) - dt
            if (e.shotT <= 0) {
              e.railWarnT = 0.65
              e.railTargetY = e.y
            }
          }
        }
      }
    } else if (e.kind === 'sweeper') {
      // Laser Sweeper (S5): parks and projects a sweeping plasma arc!
      if (!e.parked) {
        e.x -= e.vx * dt
        if (e.x <= g.W * 0.72) e.parked = true
      } else {
        e.y = corridorClampY(g, e.y + Math.sin(e.t * 1.1 + e.phase) * 34 * dt, e.x, 34)
        if (!demo && g.ship.alive && !g.gameOver) {
          if ((e.sweepWarnT ?? 0) > 0) {
            e.sweepWarnT! -= dt
            if (e.sweepWarnT! <= 0) {
              e.sweepActiveT = 0.95
              g.events.push({ type: 'bossLaserFire', x: e.x - 10, y: e.y })
            }
          } else if ((e.sweepActiveT ?? 0) > 0) {
            e.sweepActiveT! -= dt
            e.sweepAngle = (e.sweepAngle ?? Math.PI) + (e.sweepDir ?? 1) * 1.15 * dt
            // Check ship hit against 175px sweeping beam
            if (g.t >= g.ship.invulnUntil) {
              const a = e.sweepAngle!
              const dx = g.ship.x - e.x
              const dy = g.ship.y - e.y
              const along = dx * Math.cos(a) + dy * Math.sin(a)
              const perp = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a))
              if (along > 0 && along < 175 && perp < 12) {
                onShipHit(g)
              }
            }
            if (e.sweepActiveT! <= 0) {
              e.sweepDir = -(e.sweepDir ?? 1)
              e.shotT = 1.65
            }
          } else {
            e.shotT = (e.shotT ?? 1.2) - dt
            if (e.shotT <= 0) {
              e.sweepAngle = Math.PI - (e.sweepDir ?? 1) * 0.55
              e.sweepWarnT = 0.6
            }
          }
        }
      }
    } else if (e.kind === 'hunter') {
      // Void Hunter (S6): fast flanking interceptor with lane-lock dash & twin burst!
      e.x -= e.vx * dt
      if ((e.dashT ?? 0) > 0) {
        e.dashT! -= dt
        e.y = corridorClampY(g, e.y + clamp(g.ship.y - e.y, -1, 1) * 140 * dt, e.x, 22)
      } else {
        e.y = corridorClampY(g, e.y + Math.sin(e.t * 3.8 + e.phase) * 52 * dt, e.x, 22)
      }
      if (!demo && g.ship.alive && !g.gameOver && e.x > g.ship.x + 60 && e.x < g.W - 20) {
        e.shotT = (e.shotT ?? 1.0) - dt
        if (e.shotT <= 0) {
          e.shotT = 1.45
          const dx = g.ship.x - e.x
          const dy = g.ship.y - e.y
          const a = Math.atan2(dy, dx)
          const sp = d.eshot * 1.05
          for (const da of [-0.09, 0.09]) {
            g.ebullets.push({ x: e.x - 10, y: e.y, vx: Math.cos(a + da) * sp, vy: Math.sin(a + da) * sp, r: 4, color: '#ff3b5c', life: 4 })
          }
          g.events.push({ type: 'enemyShoot', x: e.x, y: e.y })
        }
      }
    } else if (e.kind === 'gunship') {
      if (!e.parked) {
        e.x -= e.vx * dt
        if (e.x < g.W * 0.74) e.parked = true
      } else {
        e.y = corridorClampY(g, e.y + Math.sin(e.t * 0.95) * 46 * dt, e.x, 30)
      }
      if (e.parked && !demo && g.ship.alive && !g.gameOver) {
        e.shotT = (e.shotT ?? 1.4) - dt
        if (e.shotT <= 0) {
          e.shotT = Math.max(0.95, 1.85 - g.sectorIdx * 0.15)
          const dx = g.ship.x - e.x
          const dy = g.ship.y - e.y
          const baseA = Math.atan2(dy, dx)
          const sp = d.eshot
          for (const da of g.sectorIdx >= 2 ? [-0.14, 0.14] : [0]) {
            g.ebullets.push({ x: e.x - 20, y: e.y, vx: Math.cos(baseA + da) * sp, vy: Math.sin(baseA + da) * sp, r: 4, color: '#ff8a3d', life: 4 })
          }
          g.events.push({ type: 'enemyShoot', x: e.x, y: e.y })
        }
      }
    }

    if (e.x < -70 || (e.kind === 'stalker' && e.x > g.W + 70)) {
      if (e.formationId !== undefined) g.formationCounts.delete(e.formationId)
      g.enemies.splice(i, 1)
      continue
    }

    // Ship collision check
    if (g.ship.alive && !g.gameOver && g.t >= g.ship.invulnUntil) {
      const r = e.size * 0.58 + 10
      if (Math.hypot(e.x - g.ship.x, e.y - g.ship.y) < r) {
        onShipHit(g)
        e.hp -= 2
        if (e.hp <= 0) killEnemyAt(g, i)
      }
    }
  }

  // Force Pod & Orbital Bits: Ram enemies + Force Joust Leviathan pincers + Absorb bullets!
  if (g.ship.alive && !g.gameOver) {
    const podRamR = 13 + f.level * 2
    const ramDps = (f.mode === 'launched' || f.mode === 'returning' ? 115 : 70) + f.level * 30
    for (let j = g.enemies.length - 1; j >= 0; j--) {
      const e = g.enemies[j]!
      if (Math.hypot(e.x - f.x, e.y - f.y) < e.size * 0.6 + podRamR) {
        e.hp -= ramDps * dt
        e.flash = 0.06
        if (e.hp <= 0) killEnemyAt(g, j, true, false, true)
      }
    }

    // FORCE JOUST CLASH: Pod (docked OR launched!) parries Archon Leviathan's lunging pincers!
    if (g.boss && g.boss.kind === 'leviathan') {
      const b = g.boss
      for (const part of b.parts) {
        if (
          part.alive
          && part.joustState === 'lunge'
          && Math.hypot(part.x - f.x, part.y - f.y) < part.r + podRamR + 8
        ) {
          part.joustState = 'stunned'
          part.joustT = 0.65
          part.joustVx = 420
          part.joustVy = 0
          g.podJousts++
          f.dockFlash = 1.0
          g.hitstopT = Math.max(g.hitstopT, 0.045)
          g.shake = Math.min(1, g.shake + 0.65)
          g.ship.invulnUntil = Math.max(g.ship.invulnUntil, g.t + 0.35)
          addCallout(g, 'FORCE JOUST!', part.x, part.y - 22, '#ffd23f', 1.2)
          g.events.push({ type: 'forceJoust', label: part.label, x: part.x, y: part.y, damage: 8 })
          damageBossPart(g, b, part, 8, false, true)
          checkPodMasterMedal(g)
          if (!g.boss) break
        }
      }
    }

    if (g.boss && (f.mode === 'launched' || f.mode === 'returning')) {
      const b = g.boss
      const bossDps = 14 + f.level * 4
      for (const part of b.parts) {
        if (part.alive && Math.hypot(part.x - f.x, part.y - f.y) < part.r + podRamR) {
          damageBossPart(g, b, part, bossDps * dt, false, true)
          if (!g.boss) break
        }
      }
      if (g.boss) {
        const boss = g.boss
        const dist = Math.hypot(boss.x - f.x, boss.y - f.y)
        let ringBlocked = false
        if (boss.ring && !boss.ring.broken && dist < boss.ring.r + podRamR) {
          let ang = Math.atan2(f.y - boss.y, f.x - boss.x) - boss.ring.angle
          while (ang > Math.PI) ang -= Math.PI * 2
          while (ang < -Math.PI) ang += Math.PI * 2
          if (Math.abs(ang) >= boss.ring.gap / 2) {
            ringBlocked = true
            if (f.ramCooldown <= 0) {
              f.ramCooldown = 0.14
              g.events.push({ type: 'shieldClank', x: f.x, y: f.y })
            }
          }
        }
        if (!ringBlocked && dist < boss.coreR + podRamR) {
          damageBossCore(g, boss, bossDps * dt)
        }
      }
    }

    // Bullet absorption (Pod + Lv3 Orbital Bits)
    const eatR = 14 + f.level * 3 + (f.mode === 'launched' ? 4 : 0)
    for (let j = g.ebullets.length - 1; j >= 0; j--) {
      const eb = g.ebullets[j]!
      let eaten = Math.hypot(eb.x - f.x, eb.y - f.y) < eatR + eb.r
      if (!eaten && g.bits.length > 0) {
        eaten = g.bits.some(bit => Math.hypot(eb.x - bit.x, eb.y - bit.y) < 10 + eb.r)
      }
      if (eaten) {
        f.absorbFlash = 1
        g.podAbsorbs++
        checkPodMasterMedal(g)
        // Reward aggressive shielding with a small Wave Cannon charge bump!
        if (firing) g.chargeT = Math.min(chargeTimeForTier(g, 3) * 1.05, g.chargeT + 0.06)
        g.events.push({ type: 'forceAbsorb', x: eb.x, y: eb.y })
        g.ebullets.splice(j, 1)
      }
    }
  }

  // Player Bullets vs Enemies & Boss
  for (let i = g.bullets.length - 1; i >= 0; i--) {
    const b = g.bullets[i]!
    let removeBullet = false

    for (let j = g.enemies.length - 1; j >= 0; j--) {
      const e = g.enemies[j]!
      if (b.hitIds.has(e.id)) continue
      const r = e.size * 0.65 + (b.kind === 'ground' ? 10 : 6)
      if (Math.hypot(b.x - e.x, b.y - e.y) < r) {
        // Shielder deflects frontal normal shots approaching from the left!
        const prevX = b.x - b.vx * dt
        const blockedByShield = e.shielded && prevX <= e.x + 2 && b.vx > 0 && b.kind === 'pulse'
        if (blockedByShield) {
          g.events.push({ type: 'shieldClank', x: b.x, y: b.y })
          removeBullet = true
          break
        }
        b.hitIds.add(e.id)
        e.hp -= b.damage
        e.flash = 0.07
        if (e.hp <= 0) killEnemyAt(g, j)
        else g.events.push({ type: 'enemyHit', x: b.x, y: b.y })

        if (b.pierce > 0) { b.pierce-- } else { removeBullet = true; break }
      }
    }
    if (removeBullet) { g.bullets.splice(i, 1); continue }

    // Boss hits
    if (g.boss) {
      const boss = g.boss
      let hitBoss = false
      // 1. Destructible parts first
      for (const part of boss.parts) {
        if (!part.alive || b.hitIds.has(part.id)) continue
        if (Math.hypot(b.x - part.x, b.y - part.y) < part.r + 6) {
          b.hitIds.add(part.id)
          damageBossPart(g, boss, part, b.damage)
          hitBoss = true
          if (!g.boss) break
          if (b.pierce > 0) b.pierce--
          else { removeBullet = true; break }
        }
      }
      if (removeBullet) { g.bullets.splice(i, 1); continue }
      if (!g.boss) continue

      // 2. Omega Seraph rotating Aegis Ring
      const dist = Math.hypot(b.x - boss.x, b.y - boss.y)
      if (boss.ring && !boss.ring.broken && Math.abs(dist - boss.ring.r) < 11) {
        let ang = Math.atan2(b.y - boss.y, b.x - boss.x) - boss.ring.angle
        while (ang > Math.PI) ang -= Math.PI * 2
        while (ang < -Math.PI) ang += Math.PI * 2
        if (Math.abs(ang) >= boss.ring.gap / 2) {
          g.events.push({ type: 'shieldClank', x: b.x, y: b.y })
          g.bullets.splice(i, 1)
          continue
        }
      }
      // 3. Boss Core
      if (!hitBoss && !b.hitIds.has(boss.id) && dist < boss.coreR + 10) {
        b.hitIds.add(boss.id)
        const dealt = damageBossCore(g, boss, b.damage, b.kind === 'helix')
        if (!dealt) g.events.push({ type: 'shieldClank', x: b.x, y: b.y })
        if (b.pierce > 0 && dealt) b.pierce--
        else g.bullets.splice(i, 1)
      }
    }
  }

  // Update Enemy Bullets
  for (let i = g.ebullets.length - 1; i >= 0; i--) {
    const eb = g.ebullets[i]!
    eb.life -= dt
    if (eb.homing && g.ship.alive && !g.gameOver && eb.x > g.ship.x) {
      const dy = g.ship.y - eb.y
      eb.vy += clamp(dy * 2.4, -180, 180) * dt
      eb.vx -= 45 * dt
    }
    eb.x += eb.vx * dt
    eb.y += eb.vy * dt
    if (eb.life <= 0 || eb.x < -24 || eb.x > g.W + 24 || eb.y < -24 || eb.y > g.H + 24) {
      g.ebullets.splice(i, 1); continue
    }
    if (insideTerrain(g, eb.x, eb.y, 2)) {
      g.ebullets.splice(i, 1); continue
    }
    if (g.ship.alive && !g.gameOver && g.t >= g.ship.invulnUntil) {
      if (Math.hypot(eb.x - g.ship.x, eb.y - g.ship.y) < 11 + eb.r * 0.6) {
        g.ebullets.splice(i, 1)
        onShipHit(g)
      }
    }
  }

  // Boss body ram vs ship (stunned Leviathan pincers cannot hurt the player!)
  if (g.boss && g.ship.alive && !g.gameOver && g.t >= g.ship.invulnUntil) {
    const b = g.boss
    if (Math.hypot(b.x - g.ship.x, b.y - g.ship.y) < b.bodyR * 0.72 + 8) {
      onShipHit(g)
    } else if (b.parts.some(p => p.alive && p.joustState !== 'stunned' && Math.hypot(p.x - g.ship.x, p.y - g.ship.y) < p.r + 8)) {
      onShipHit(g)
    }
  }

  // Delayed game-over emit so the final explosion plays out cleanly.
  if (g.gameOver && !g.deathEmitted && g.t - g.deathAt > 0.65) {
    g.deathEmitted = true
    g.events.push({ type: 'deathEmit' })
  }
}
