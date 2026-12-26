/**
 * SPACE PADDLE — THE ODYSSEY (Legend Edition): the rules.
 * Pure: no DOM, no wall clock inside stepping, no sound. Time is the game's
 * own `t` (seconds) and randomness the injected `rng`, so a seed gives the
 * same boards, anomalies and drops every time (tests/breakout-engine.test.mjs).
 * Breakout.vue draws the state, turns the events into sound, hitstop, stamps
 * and particles, and reports score, lives, sector, stats and HUD meters up to
 * Landing.vue.
 *
 * Geometry is in CSS px. The ball moves in steps of at most STEP_PX, so at
 * top speed it cannot pass through a brick, bumper, mirror, paddle or boss.
 */

export const BALL_R = 6
export const BASE_SPEED = 520 // px/s at level 1
export const SPEED_PER_LEVEL = 34
export const MAX_SPEED = 1100
export const LIVES = 3
export const MAX_LIVES = 5
export const MAX_BALLS = 12
export const STEP_PX = 3 // longest move inside one sub-step
export const MAX_STEPS = 60 // dt is clamped to 50 ms, so 1100 px/s needs about 19
export const PADDLE_H = 14
export const PADDLE_SPEED = 740
export const EXPAND_SCALE = 1.7
export const LASER_EVERY = 0.28 // s between shots
export const BOLT_SPEED = 920
export const DROP_SPEED = 145
export const GRAVITY = 900 // px/s² at a planet's centre
export const SPIN_ACCEL = 420 // px/s² lateral Magnus curve at full spin
export const PULSE_PERIOD = 2.4 // s; a pulse brick is open for half of it
export const DEMO_LAUNCH = 0.7 // s before the attract ball is served
export const PARRY_WINDOW = 0.16 // s active Kinetic Pulse parry window
export const PARRY_COOLDOWN = 0.52 // s between Kinetic Pulses
export const CATCH_MAX_HOLD = 2.4 // s before a Mag-Catch ball auto-releases
export const FEVER_DURATION = 7.5 // s of Odyssey Fever overdrive
export const CHAIN_DELAY = 0.055 // s domino step between chained blasts
export const POWER_SECONDS = { expand: 12, laser: 9, warp: 8, catch: 11, plasma: 8 } as const
export const ROW_COLORS = ['#ff2fa0', '#ff8a3d', '#ffd23f', '#9a4ff0', '#3fd8b0'] as const

export const POWER_TYPES = ['expand', 'multi', 'laser', 'warp', 'shield', 'life', 'catch', 'plasma'] as const
export type PowerType = (typeof POWER_TYPES)[number]

/** Drop weights out of 100 (a dropped capsule is one of these). */
export const POWER_WEIGHTS: Record<PowerType, number> = {
  multi: 22,
  expand: 16,
  laser: 14,
  plasma: 12,
  catch: 12,
  warp: 10,
  shield: 8,
  life: 6,
}

export const POWER_INFO: Record<PowerType, { label: string; color: string; name: string }> = {
  expand: { label: 'E', color: '#2ff3ff', name: 'EXPAND' },
  multi: { label: 'X', color: '#ff2fa0', name: 'MULTI-BALL' },
  laser: { label: 'L', color: '#ffd23f', name: 'LASER' },
  warp: { label: 'T', color: '#9a4ff0', name: 'TIME WARP' },
  shield: { label: 'S', color: '#3fd8b0', name: 'SHIELD' },
  life: { label: '+', color: '#ff8a3d', name: 'EXTRA LIFE' },
  catch: { label: 'C', color: '#5fd6b8', name: 'MAG-CATCH' },
  plasma: { label: 'P', color: '#ff5e3a', name: 'PLASMA ORB' },
}

export type SynergyId = 'twinbeam' | 'chrono' | 'solar' | 'aegis'

export const SYNERGY_INFO: Record<SynergyId, { name: string; color: string; desc: string }> = {
  twinbeam: { name: 'TWIN BEAM', color: '#ffd23f', desc: 'TRIPLE HEAVY RAILGUN' },
  chrono: { name: 'CHRONO AIM', color: '#9a4ff0', desc: 'SUPERCHARGED RELEASE' },
  solar: { name: 'SOLAR STORM', color: '#ff5e3a', desc: 'PLASMA SPLASH BURSTS' },
  aegis: { name: 'AEGIS TURRET', color: '#3fd8b0', desc: 'SHIELD LASER SALVO' },
}

/** Arcade modes selectable from the title screen. ONLY 'odyssey' submits to Hall of Fame. */
export const GAME_MODES = ['odyssey', 'daily', 'rush'] as const
export type GameMode = (typeof GAME_MODES)[number]

export const MODE_INFO: Record<GameMode, { label: string; short: string; accent: string; desc: string }> = {
  odyssey: { label: 'ODYSSEY', short: 'ODYSSEY', accent: '#ff2fa0', desc: '10 SECTORS · HALL OF FAME' },
  daily: { label: 'DAILY SECTOR', short: 'DAILY', accent: '#2ff3ff', desc: 'OSLO SEEDED CHALLENGE' },
  rush: { label: 'MONOLITH RUSH', short: 'RUSH', accent: '#ffd23f', desc: '3-BOSS GAUNTLET' },
}

/** Trick-shot medals awarded with celebratory pixel stamps and bonus points. */
export const MEDAL_IDS = ['portal_snipe', 'slingshot_kill', 'parry_ace', 'no_miss'] as const
export type MedalId = (typeof MEDAL_IDS)[number]

export const MEDAL_INFO: Record<MedalId, { label: string; points: number; fever: number; color: string }> = {
  portal_snipe: { label: 'PORTAL SNIPE!', points: 350, fever: 14, color: '#2ff3ff' },
  slingshot_kill: { label: 'SLINGSHOT KILL!', points: 400, fever: 16, color: '#3fd8b0' },
  parry_ace: { label: 'PARRY ACE!', points: 450, fever: 18, color: '#ffd23f' },
  no_miss: { label: 'NO-MISS SECTOR!', points: 600, fever: 0, color: '#ff8ae0' },
}

/** Chance that a destroyed ordinary brick drops a capsule. Vault bricks always drop one. */
export const DROP_CHANCE = 0.17

export type SectorId = 'sunset' | 'drift' | 'nebula' | 'gravity' | 'monolith'
export type BossVariant = 'mk1' | 'eclipse' | 'crown'

export interface SectorInfo {
  index: number
  loop: number
  /** 1..10 handcrafted layout stage across Loops 1 and 2. */
  stage: number
  id: SectorId
  /** Core sector family name (Sunset Horizon, Chrome Drift, ...). */
  name: string
  /** Handcrafted stage title (matches `name` on 1..5; distinct Loop 2 names on 6..10). */
  stageName: string
  sub: string
  accent: string
}

export const SECTORS: readonly { id: SectorId; name: string; sub: string; accent: string }[] = [
  { id: 'sunset', name: 'SUNSET HORIZON', sub: 'CRYSTAL BELT', accent: '#ff2fa0' },
  { id: 'drift', name: 'CHROME DRIFT', sub: 'MOVING VECTORS', accent: '#2ff3ff' },
  { id: 'nebula', name: 'PULSE NEBULA', sub: 'PHASE GATES', accent: '#9a4ff0' },
  { id: 'gravity', name: 'GRAVITY WELL', sub: 'ORBITAL LENSING', accent: '#3fd8b0' },
  { id: 'monolith', name: 'SOLAR MONOLITH', sub: 'BOSS ANOMALY', accent: '#ffd23f' },
] as const

export const STAGE_ROSTER: readonly { stage: number; name: string; sub: string; formation: string }[] = [
  { stage: 1, name: 'SUNSET HORIZON', sub: 'CRYSTAL BELT', formation: 'WALL' },
  { stage: 2, name: 'CHROME DRIFT', sub: 'MOVING VECTORS', formation: 'CHECKER' },
  { stage: 3, name: 'PULSE NEBULA', sub: 'PHASE GATES', formation: 'PYRAMID' },
  { stage: 4, name: 'GRAVITY WELL', sub: 'ORBITAL LENSING', formation: 'COLUMNS' },
  { stage: 5, name: 'SOLAR MONOLITH', sub: 'BOSS ANOMALY', formation: 'MONOLITH MK I' },
  { stage: 6, name: 'CRIMSON CITADEL', sub: 'BUMPER GATES', formation: 'TWIN FORTRESS' },
  { stage: 7, name: 'PRISM CORRIDOR', sub: 'MIRROR VECTORS', formation: 'DIAMOND LATTICE' },
  { stage: 8, name: 'PHANTOM RIFT', sub: 'WARP LENSING', formation: 'HOURGLASS' },
  { stage: 9, name: 'GRAVITY GAUNTLET', sub: 'ORBITAL BUMPERS', formation: 'STARBURST' },
  { stage: 10, name: 'ECLIPSE CITADEL', sub: 'TWIN-CORE BOSS', formation: 'ECLIPSE ARENA' },
] as const

export const RUSH_BOSSES: readonly { variant: BossVariant; name: string; sub: string; accent: string; sectorIdx: number; bonus: number }[] = [
  { variant: 'mk1', name: 'SOLAR MONOLITH MK I', sub: 'WING SHIELDS', accent: '#ffd23f', sectorIdx: 4, bonus: 2000 },
  { variant: 'eclipse', name: 'TWIN-CORE ECLIPSE', sub: 'DUAL CORES', accent: '#ff2fa0', sectorIdx: 2, bonus: 3500 },
  { variant: 'crown', name: 'PRISM CROWN', sub: 'PRISM FINALE', accent: '#2ff3ff', sectorIdx: 1, bonus: 5000 },
] as const

export function sectorFor(level: number): SectorInfo {
  const n = Math.max(1, Math.floor(level))
  const index = (n - 1) % SECTORS.length
  const loop = Math.floor((n - 1) / SECTORS.length) + 1
  const stageIdx = (n - 1) % STAGE_ROSTER.length
  const def = SECTORS[index]!
  const st = STAGE_ROSTER[stageIdx]!
  return {
    index,
    loop,
    stage: st.stage,
    id: def.id,
    name: def.name,
    stageName: st.name,
    sub: st.sub,
    accent: def.accent,
  }
}

export type Rng = () => number

/** mulberry32: a small seeded generator. */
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

// ---------------------------------------------------------------- daily sector (Europe/Oslo deterministic)

/** Current Oslo calendar date key (`YYYY-MM-DD`). Pure when given a `Date`. */
export function osloDateKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Oslo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)
    const y = parts.find(p => p.type === 'year')?.value
    const m = parts.find(p => p.type === 'month')?.value
    const d = parts.find(p => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  } catch {
    // Fallback to UTC ISO date if Intl lacks timezone data.
  }
  return date.toISOString().slice(0, 10)
}

/** Deterministic uint32 seed for a given Oslo date key (`YYYY-MM-DD`). */
export function dailySeed(dateKey: string): number {
  let h = 2166136261 >>> 0
  const s = `breakout-daily:${dateKey}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h || 0x9e3779b9
}

export type DailyAnomaly = 'portals' | 'planet' | 'bumpers' | 'mirrors' | 'drift' | 'pulses'

export interface DailySectorSpec {
  dateKey: string
  seed: number
  pattern: number
  sectorIdx: number
  rows: number
  anomalies: DailyAnomaly[]
  anomalyLabel: string
  codename: string
}

const DAILY_PREFIXES = ['NEON', 'SOLAR', 'CHROME', 'PHANTOM', 'PRISM', 'ORBITAL', 'PULSE', 'NOVA'] as const
const DAILY_NOUNS = ['BREACH', 'RIFT', 'GAUNTLET', 'CORRIDOR', 'CITADEL', 'VORTEX', 'SPIRE', 'DRIFT'] as const
const DAILY_ANOMALY_NAMES: Record<DailyAnomaly, string> = {
  portals: 'PORTALS',
  planet: 'GRAVITY',
  bumpers: 'BUMPERS',
  mirrors: 'MIRRORS',
  drift: 'DRIFT',
  pulses: 'PULSES',
}

/** Deterministic Daily Sector challenge descriptor for a given Oslo date key. */
export function dailySpec(dateKey: string, wave = 1): DailySectorSpec {
  const baseSeed = dailySeed(dateKey)
  const r = mulberry32((baseSeed ^ Math.imul(wave, 0x85ebca6b)) >>> 0)
  // Pick among the rich non-trivial handcrafted formations (1..9, avoiding plain wall on wave 1).
  const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const pattern = pool[Math.floor(r() * pool.length)]!
  const sectorIdx = Math.floor(r() * 4) // 0..3 bright cosmic backdrops
  const rows = clamp(6 + Math.min(2, wave - 1) + Math.floor(r() * 2), 6, 8)

  // Always roll a distinctive 2–3 anomaly mix: at least one arena object + one modifier.
  const arenaPool: DailyAnomaly[] = ['portals', 'planet', 'bumpers', 'mirrors']
  const modPool: DailyAnomaly[] = ['drift', 'pulses']
  const firstArena = arenaPool[Math.floor(r() * arenaPool.length)]!
  const restArena = arenaPool.filter(a => a !== firstArena)
  const secondArena = restArena[Math.floor(r() * restArena.length)]!
  const mod = modPool[Math.floor(r() * modPool.length)]!
  const anomalies: DailyAnomaly[] = wave >= 2 ? [firstArena, secondArena, mod] : [firstArena, r() < 0.65 ? secondArena : mod]

  const prefix = DAILY_PREFIXES[Math.floor(r() * DAILY_PREFIXES.length)]!
  const noun = DAILY_NOUNS[Math.floor(r() * DAILY_NOUNS.length)]!
  return {
    dateKey,
    seed: baseSeed,
    pattern,
    sectorIdx,
    rows,
    anomalies,
    anomalyLabel: anomalies.map(a => DAILY_ANOMALY_NAMES[a]).join(' + '),
    codename: `${prefix} ${noun}`,
  }
}

// ---------------------------------------------------------------- entities

export type BrickKind = 'crystal' | 'stone' | 'pulse' | 'nova' | 'volt' | 'prism' | 'vault'

export interface Brick {
  row: number
  col: number
  /** Where the brick sits before any drift. */
  baseX: number
  x: number
  y: number
  w: number
  h: number
  hp: number
  maxHp: number
  /**
   * 'crystal' 1-hit gem; 'stone' 2–3 hit chrome armor; 'pulse' open/shut phase brick;
   * 'nova' explosive 3x3 blast; 'volt' full-row electric zap; 'prism' splits ball;
   * 'vault' 2-hit gold treasure brick (3x score + guaranteed drop).
   */
  kind: BrickKind
  points: number
  /** Drift amplitude in px (0 = still); the row slides left and right. */
  amp: number
  phase: number
  flash: number
  color: string
}

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  speed: number
  stuck: boolean
  trail: { x: number; y: number }[]
  /** Magnus curve spin (-1..1), imparted by moving paddle on impact. */
  spin?: number
  /** Remaining seconds of temporary supercharged Plasma state (from Parry / Slingshot / Chrono / Mirror). */
  charged?: number
  /** Cooldown before entering another warp portal. */
  warpCd?: number
  /** Cooldown before triggering another planet gravity slingshot bonus. */
  slingshotCd?: number
  /** Cooldown before bouncing off another prism mirror. */
  mirrorCd?: number
  /** Cooldown before bouncing off another bumper. */
  bumperCd?: number
  /** Tiny per-ball guard so a moving boss cannot score multi-hits on one sweep. */
  bossHitCd?: number
  /** Trick-shot eligibility windows (seconds remaining). */
  recentPortal?: number
  recentSlingshot?: number
  recentParry?: number
  /** Horizontal offset on paddle when caught by Mag-Catch. */
  stuckOffset?: number
  /** How long this ball has been held by Mag-Catch. */
  stuckTime?: number
  /** Aim angle (radians from straight up) when held by Mag-Catch. */
  aimAngle?: number
  /** Whether this stuck ball was caught mid-run (Mag-Catch) vs fresh serve. */
  caught?: boolean
}

export interface Bolt {
  x: number
  y: number
  damage?: number
  heavy?: boolean
}

export interface Drop { x: number; y: number; power: PowerType }
export interface Planet { fx: number; x: number; y: number; r: number }
export interface Portal { fx: number; fy: number; x: number; y: number; r: number; color: string }

/** Patrolling neon-chrome bumper-pillar that ricochets balls with a kinetic kick. */
export interface Bumper {
  fx: number
  fy: number
  baseX: number
  x: number
  y: number
  w: number
  h: number
  /** Horizontal patrol amplitude fraction of W (clamped safely inside arena walls). */
  ampFrac: number
  amp: number
  speed: number
  phase: number
  flash: number
}

/** Angled 45° crystalline prism mirror that reflects & supercharges balls on bank shots. */
export interface Mirror {
  fx: number
  fy: number
  x: number
  y: number
  len: number
  /** 1 = '/' (bottom-left to top-right), -1 = '\' (top-left to bottom-right). */
  slope: 1 | -1
  flash: number
}

export interface Boss {
  variant: BossVariant
  name: string
  x: number
  y: number
  w: number
  h: number
  vx: number
  hp: number
  maxHp: number
  phase: 1 | 2 | 3
  flash: number
  attackCd: number
  telegraph: number
  shieldLeft: number
  shieldRight: number
  /** Twin-Core Eclipse tracks individual left/right core HP (sum equals hp). */
  coreLeft?: number
  coreRight?: number
  /** Prism Crown tracks center diadem shield HP (refreshes on phase shifts). */
  crownShield?: number
  summonCd: number
}

export interface Hazard {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  deflected: boolean
  /** True for Prism Crown shards (split into twin counter-lances when parried!). */
  prismatic?: boolean
}

export interface PendingBlast {
  kind: 'nova' | 'volt'
  x: number
  y: number
  row: number
  radius: number
  delay: number
  chain: number
}

export interface RunStats {
  bricksBroken: number
  parries: number
  medals: number
  medalCounts: Record<MedalId, number>
  sectorsCleared: number
  bossesDefeated: number
  maxCombo: number
  synergiesTriggered: number
  elapsed: number
}

export interface StartRunOptions {
  mode?: GameMode
  dateKey?: string
}

export type GameEvent =
  | { type: 'launch'; chrono?: boolean }
  | { type: 'wall'; x: number; y: number }
  | { type: 'paddle'; x: number; y: number; spin: number }
  | { type: 'spin'; x: number; y: number; spin: number }
  | { type: 'catch'; x: number; y: number }
  | { type: 'pulse'; x: number; y: number }
  | { type: 'parry'; x: number; y: number; kind: 'ball' | 'hazard' }
  | { type: 'shield'; x: number; y: number; aegis?: boolean }
  | { type: 'solid'; x: number; y: number }
  | { type: 'bumper'; x: number; y: number }
  | { type: 'mirror'; x: number; y: number }
  | { type: 'brick'; x: number; y: number; color: string; hpLeft: number }
  | { type: 'break'; x: number; y: number; color: string; kind: BrickKind; points: number; combo: number; mult: number }
  | { type: 'nova'; x: number; y: number; radius: number; chain: number }
  | { type: 'volt'; x: number; y: number; row: number; chain: number }
  | { type: 'prism'; x: number; y: number; split: boolean }
  | { type: 'warp'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'slingshot'; x: number; y: number; points: number }
  | { type: 'medal'; id: MedalId; label: string; points: number; x: number; y: number; color: string }
  | { type: 'powerup'; x: number; y: number; power: PowerType }
  | { type: 'synergy'; id: SynergyId; name: string; x: number; y: number }
  | { type: 'fever'; active: boolean }
  | { type: 'laser'; x: number; y: number; heavy?: boolean }
  | { type: 'bosshit'; x: number; y: number; dmg: number; wing: boolean; hp: number; maxHp: number }
  | { type: 'bosstelegraph'; x: number; y: number }
  | { type: 'bossphase'; phase: 2 | 3; x: number; y: number }
  | { type: 'corebreach'; side: 'left' | 'right'; x: number; y: number }
  | { type: 'bossdefeat'; x: number; y: number; bonus: number; variant: BossVariant; name: string }
  | { type: 'rushvictory'; bonus: number; livesBonus: number }
  | { type: 'jolt'; x: number; y: number }
  | { type: 'lost'; x: number; y: number }
  | { type: 'gameover'; x: number; y: number; victory?: boolean }
  | { type: 'levelclear'; level: number; sector: SectorInfo }
  | { type: 'death' }

export interface Game {
  W: number
  H: number
  bandBottom: number
  rng: Rng
  /** Base RNG injected at createGame (restored when switching back from Daily seeded mode). */
  baseRng: Rng
  t: number
  /** Attract mode: the game plays itself, lives do not run out, nothing scores. */
  demo: boolean
  /** Selected arcade mode: 'odyssey' (Hall of Fame), 'daily' (Oslo seeded), or 'rush' (3-boss gauntlet). */
  mode: GameMode
  /** Active Oslo date key when mode === 'daily'. */
  dailyKey: string
  /** Current Daily Sector descriptor when mode === 'daily'. */
  dailyInfo: DailySectorSpec | null
  /** True when the player conquered all 3 bosses in Monolith Rush! */
  victory: boolean
  /** Columns of bricks, fixed for a run (from the width when it starts). */
  cols: number
  paddle: {
    x: number
    y: number
    w: number
    baseW: number
    h: number
    vx: number
    prevX: number
    visible: boolean
  }
  balls: Ball[]
  bricks: Brick[]
  bolts: Bolt[]
  drops: Drop[]
  planet: Planet | null
  portals: [Portal, Portal] | null
  bumpers: Bumper[]
  mirrors: Mirror[]
  boss: Boss | null
  hazards: Hazard[]
  pendingBlasts: PendingBlast[]
  /** One-use floor line under the paddle; a ball that reaches it bounces and the line goes. */
  shield: boolean
  timers: { expand: number; laser: number; warp: number; catch: number; plasma: number }
  laserCd: number
  /** Active Kinetic Pulse parry window & cooldown. */
  pulseTimer: number
  pulseCd: number
  /** Brief paddle jolt from a boss hazard hit. */
  joltTimer: number
  /** Odyssey Fever gauge (0..100), active timer, and idle decay grace. */
  fever: number
  feverTimer: number
  feverGrace: number
  /** Active synergies last step, so newly formed synergies emit once. */
  synergies: SynergyId[]
  /** Attract mode: seconds until the stuck ball is served & AI flair timers. */
  launchIn: number
  demoParryCd: number
  demoFlickDir: number
  /** Lives lost in the current sector (0 at clear awards NO-MISS SECTOR!). */
  sectorLivesLost: number
  /** Detailed run statistics for Game Over / Victory ribbon. */
  stats: RunStats
  score: number
  lives: number
  level: number
  combo: number
  maxCombo: number
  over: boolean
  overAt: number
  overEmitted: boolean
  /** Seconds left on the sector/level banner. */
  banner: number
  events: GameEvent[]
}

export interface Input { left?: boolean; right?: boolean }

// ---------------------------------------------------------------- geometry

export interface Geometry {
  margin: number
  gap: number
  bw: number
  bh: number
  top: number
}

export function geometry(W: number, H: number, cols: number): Geometry {
  const margin = Math.max(12, W * 0.04)
  const gap = 5
  const bw = (W - margin * 2 - gap * (cols - 1)) / cols
  const bh = Math.min(22, Math.max(14, bw * 0.38))
  const top = Math.max(82, H * 0.125)
  return { margin, gap, bw, bh, top }
}

export function colsFor(W: number): number {
  return clamp(Math.round(W / 72), 5, 14)
}

export function paddleY(H: number, bandBottom: number): number {
  return H - 56 - bandBottom
}

export function ballSpeed(level: number): number {
  return Math.min(BASE_SPEED + (level - 1) * SPEED_PER_LEVEL, MAX_SPEED)
}

export function comboMultiplier(combo: number, feverActive: boolean): number {
  const base = combo >= 15 ? 6 : combo >= 10 ? 4 : combo >= 6 ? 3 : combo >= 3 ? 2 : 1
  return feverActive ? Math.min(8, base * 2) : base
}

export function activeSynergies(g: Game): SynergyId[] {
  const out: SynergyId[] = []
  if (g.timers.expand > 0 && g.timers.laser > 0) out.push('twinbeam')
  if (g.timers.warp > 0 && g.timers.catch > 0) out.push('chrono')
  if (g.timers.plasma > 0 && g.balls.length >= 2) out.push('solar')
  if (g.shield && g.timers.laser > 0) out.push('aegis')
  return out
}

export function hasSynergy(g: Game, id: SynergyId): boolean {
  return activeSynergies(g).includes(id)
}

export function isPlasmaBall(g: Game, ball: Ball): boolean {
  return g.timers.plasma > 0 || (ball.charged ?? 0) > 0
}

export function isOverdriveBall(g: Game, ball: Ball): boolean {
  return isPlasmaBall(g, ball) || g.feverTimer > 0
}

function emptyStats(): RunStats {
  return {
    bricksBroken: 0,
    parries: 0,
    medals: 0,
    medalCounts: { portal_snipe: 0, slingshot_kill: 0, parry_ace: 0, no_miss: 0 },
    sectorsCleared: 0,
    bossesDefeated: 0,
    maxCombo: 0,
    synergiesTriggered: 0,
    elapsed: 0,
  }
}

// ---------------------------------------------------------------- boards

export interface BoardSpec {
  rows: number
  pattern: number
  drifting: boolean
  pulses: boolean
  planet: boolean
  portals: boolean
  bumpers: number
  mirrors: boolean
  boss: boolean
  bossVariant: BossVariant | null
  sector: SectorInfo
}

/**
 * What Odyssey level `n` brings across all 10 handcrafted layouts (Loops 1 & 2,
 * then cycling with heightened speed & Loop 3 Prism Crown Monolith!).
 */
export function boardSpec(n: number): BoardSpec {
  const sector = sectorFor(n)
  const stage = sector.stage // 1..10
  const isBoss = n % 5 === 0
  const bossVariant: BossVariant | null = !isBoss
    ? null
    : sector.loop % 3 === 0
      ? 'crown'
      : sector.loop % 2 === 0
        ? 'eclipse'
        : 'mk1'
  return {
    rows: Math.min(5 + Math.floor((n - 1) / 2), 9),
    pattern: (n - 1) % 10,
    drifting: n >= 2,
    pulses: n >= 3,
    planet: (n >= 4 && n % 2 === 0) || stage === 9,
    portals: (n >= 3 && sector.id === 'nebula') || stage === 10,
    bumpers: stage === 6 ? 1 : stage === 9 ? 2 : stage === 10 ? 1 : 0,
    mirrors: stage === 7 || stage === 8 || bossVariant === 'crown',
    boss: isBoss,
    bossVariant,
    sector,
  }
}

/** 10 genuinely distinct handcrafted formations across narrow phones (5 cols) to ultrawide (14 cols). */
export function cellPresent(pattern: number, r: number, c: number, cols: number, rows: number): boolean {
  const mid = (cols - 1) / 2
  const rMid = (rows - 1) / 2
  const nx = Math.abs(c - mid) / Math.max(1, mid)
  const ny = Math.abs(r - rMid) / Math.max(1, rMid)
  switch (pattern % 10) {
    case 0: // Sector 1 — Sunset Horizon: classic full crystal wall
      return true
    case 1: // Sector 2 — Chrome Drift: alternating checker vectors
      return (r + c) % 2 === 0
    case 2: // Sector 3 — Pulse Nebula: stepped pyramid
      return Math.abs(c - mid) <= (cols * (1 - r / (rows + 1))) / 2
    case 3: // Sector 4 — Gravity Well: vertical pillars with tie-bars
      return c % 4 !== 3 || r % 3 === 0
    case 4: // Sector 5 (or Daily pattern 4) — Chevrons (symmetric at both even and odd widths)
      return Math.floor(Math.abs(c - mid) + r) % 3 !== 2
    case 5: { // Sector 6 — Crimson Citadel: Twin Fortress towers + upper battlement + Vault courtyard shrine
      const gapHalf = Math.max(0.6, cols * 0.16)
      return r <= 1 || Math.abs(c - mid) > gapHalf || (r === Math.min(rows - 2, 4) && Math.abs(c - mid) <= 0.6)
    }
    case 6: { // Sector 7 — Prism Corridor: hollow Diamond Lattice enclosing a sparkling core
      const manhattan = nx + ny
      return (manhattan >= 0.62 && manhattan <= 1.24) || manhattan <= 0.34
    }
    case 7: { // Sector 8 — Phantom Rift: Twin-Wing Hourglass funnel
      return r === 0 || r === rows - 1 || nx <= 0.34 + 0.66 * ny
    }
    case 8: { // Sector 9 — Gravity Gauntlet: Starburst reactor cross & diagonal ribs
      return Math.abs(c - mid) <= 0.6 || r === Math.floor(rows / 2) || Math.abs(nx - ny) <= 0.26
    }
    case 9: { // Sector 10 (or Daily pattern 9) — Twin Strike Bays with central breach vault
      return (c % 3 !== 1 || r === 0 || r === rows - 1) && !(r === Math.floor(rows / 2) && Math.abs(c - mid) <= 0.6)
    }
    default:
      return true
  }
}

/** Rows drift in the middle of the field, so they keep one free column at each side. */
export function isDriftRow(n: number, r: number): boolean {
  return boardSpec(n).drifting && r % 3 === 2
}

export function isOpen(b: Brick, t: number): boolean {
  return (t + b.phase) % PULSE_PERIOD < PULSE_PERIOD / 2
}

function brickColor(kind: BrickKind, row: number): string {
  switch (kind) {
    case 'pulse': return '#2ff3ff'
    case 'nova': return '#ff5e3a'
    case 'volt': return '#ffd23f'
    case 'prism': return '#ff8ae0'
    case 'vault': return '#ffe066'
    default: return ROW_COLORS[row % ROW_COLORS.length]!
  }
}

function brickPoints(kind: BrickKind, rows: number, row: number, hp: number): number {
  const base = Math.max(1, rows - row) * 10 * hp
  if (kind === 'pulse') return base * 2
  if (kind === 'vault') return base * 3
  if (kind === 'nova' || kind === 'volt' || kind === 'prism') return Math.round(base * 1.5)
  return base
}

function layoutBricks(g: Game) {
  const geo = geometry(g.W, g.H, g.cols)
  let bricksBottom = geo.top + geo.bh * 3
  for (const b of g.bricks) {
    b.baseX = geo.margin + b.col * (geo.bw + geo.gap)
    b.y = geo.top + b.row * (geo.bh + geo.gap)
    b.w = geo.bw
    b.h = geo.bh
    b.amp = b.amp > 0 ? (geo.bw + geo.gap) * 0.9 : 0
    b.x = b.baseX + b.amp * Math.sin(g.t * 0.8 + b.phase)
    bricksBottom = Math.max(bricksBottom, b.y + b.h)
  }

  const pyLimit = g.paddle.y - 46

  if (g.planet) {
    g.planet.x = g.W * g.planet.fx
    const desired = g.H * 0.6
    const lo = Math.min(pyLimit - g.planet.r - 12, Math.max(bricksBottom + g.planet.r + 14, g.H * 0.52))
    const hi = Math.max(lo, pyLimit - g.planet.r - 12)
    g.planet.y = clamp(desired, lo, hi)
  }
  if (g.portals) {
    for (const pt of g.portals) {
      pt.x = clamp(g.W * pt.fx, pt.r + 8, g.W - pt.r - 8)
      const desired = g.H * pt.fy
      const lo = Math.min(pyLimit - pt.r - 8, bricksBottom + pt.r + 12)
      const hi = Math.max(lo, pyLimit - pt.r - 8)
      pt.y = clamp(desired, lo, hi)
    }
  }
  for (const m of g.mirrors) {
    m.len = clamp(g.W * 0.1, 28, 46)
    const half = m.len * 0.42
    m.x = clamp(g.W * m.fx, half + 10, g.W - half - 10)
    const desired = g.H * m.fy
    const lo = Math.min(pyLimit - half - 8, bricksBottom + half + 12)
    const hi = Math.max(lo, pyLimit - half - 8)
    m.y = clamp(desired, lo, hi)
  }
  for (const bm of g.bumpers) {
    bm.w = clamp(g.W * 0.16, 44, 72)
    bm.h = 10
    const safeEdge = geo.margin + bm.w / 2 + 4
    bm.baseX = clamp(g.W * bm.fx, safeEdge, Math.max(safeEdge, g.W - safeEdge))
    const maxAmp = Math.max(0, Math.min(bm.baseX - safeEdge, g.W - safeEdge - bm.baseX))
    bm.amp = Math.min(g.W * bm.ampFrac, maxAmp)
    bm.x = bm.baseX + bm.amp * Math.sin(g.t * bm.speed + bm.phase)
    const desired = g.H * bm.fy
    const lo = Math.min(pyLimit - 14, bricksBottom + 18)
    const hi = Math.max(lo, pyLimit - 14)
    bm.y = clamp(desired, lo, hi)
  }
  if (g.boss) {
    const scale = g.boss.variant === 'crown' ? 0.42 : g.boss.variant === 'eclipse' ? 0.4 : 0.34
    const maxW = g.boss.variant === 'crown' ? 176 : g.boss.variant === 'eclipse' ? 168 : 144
    const minW = g.boss.variant === 'mk1' ? 96 : 112
    g.boss.w = Math.min(maxW, Math.max(minW, g.W * scale))
    g.boss.y = geo.top + 34
    const half = g.boss.w / 2 + 12
    g.boss.x = clamp(g.boss.x, half, Math.max(half, g.W - half))
  }
}

function makeBoss(g: Game, variant: BossVariant, tier: number): Boss {
  const geo = geometry(g.W, g.H, g.cols)
  const scale = variant === 'crown' ? 0.42 : variant === 'eclipse' ? 0.4 : 0.34
  const maxW = variant === 'crown' ? 176 : variant === 'eclipse' ? 168 : 144
  const minW = variant === 'mk1' ? 96 : 112
  const w = Math.min(maxW, Math.max(minW, g.W * scale))
  const extra = Math.max(0, tier - 1)
  if (variant === 'eclipse') {
    const perCore = 12 + extra * 3
    const maxHp = perCore * 2
    return {
      variant,
      name: 'TWIN-CORE ECLIPSE',
      x: g.W / 2,
      y: geo.top + 34,
      w,
      h: 34,
      vx: 126 + extra * 18,
      hp: maxHp,
      maxHp,
      phase: 1,
      flash: 0,
      attackCd: 2.0,
      telegraph: 0,
      shieldLeft: 2,
      shieldRight: 2,
      coreLeft: perCore,
      coreRight: perCore,
      summonCd: 8.5,
    }
  }
  if (variant === 'crown') {
    const maxHp = 30 + extra * 6
    return {
      variant,
      name: 'PRISM CROWN',
      x: g.W / 2,
      y: geo.top + 34,
      w,
      h: 36,
      vx: 136 + extra * 20,
      hp: maxHp,
      maxHp,
      phase: 1,
      flash: 0,
      attackCd: 1.9,
      telegraph: 0,
      shieldLeft: 3,
      shieldRight: 3,
      crownShield: 2,
      summonCd: 8.0,
    }
  }
  const maxHp = 18 + extra * 8
  return {
    variant: 'mk1',
    name: 'SOLAR MONOLITH',
    x: g.W / 2,
    y: geo.top + 34,
    w,
    h: 34,
    vx: 115 + extra * 22,
    hp: maxHp,
    maxHp,
    phase: 1,
    flash: 0,
    attackCd: 2.2,
    telegraph: 0,
    shieldLeft: 2,
    shieldRight: 2,
    summonCd: 9,
  }
}

function buildBossBoard(g: Game, variant: BossVariant, rows: number, tier: number) {
  const bricks: Brick[] = []
  const mid = (g.cols - 1) / 2
  // Guard formation sits below the Boss and its HP bar (rows 4..6).
  const startRow = 4
  const endRow = Math.min(6, Math.max(5, rows - 1))
  for (let r = startRow; r <= endRow; r++) {
    for (let c = 0; c < g.cols; c++) {
      const dist = Math.abs(c - mid)
      // Open strike lanes tuned to each boss silhouette.
      if (variant === 'mk1' && r === endRow && dist < 0.75) continue
      if (variant === 'eclipse' && r === endRow && Math.abs(dist - 1.2) < 0.55) continue
      if (variant === 'crown' && r === endRow && dist < 0.75) continue

      let kind: BrickKind = 'crystal'
      let hp = 1
      if (r === startRow && (c === 1 || c === g.cols - 2)) {
        kind = variant === 'crown' ? 'prism' : 'nova'
      } else if (r === startRow + 1 && (c === 0 || c === g.cols - 1)) {
        kind = 'volt'
      } else if (r === startRow && Math.abs(dist - 1) < 0.6) {
        kind = variant === 'eclipse' ? 'pulse' : 'stone'
        hp = kind === 'stone' ? 2 : 1
      } else if (r === endRow && (c === 1 || c === g.cols - 2)) {
        kind = variant === 'eclipse' ? 'nova' : 'prism'
      } else if (variant === 'crown' && r === startRow && dist < 0.6) {
        kind = 'vault'
        hp = 2
      }

      bricks.push({
        row: r,
        col: c,
        baseX: 0,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        hp,
        maxHp: hp,
        kind,
        points: brickPoints(kind, Math.max(7, rows), r, hp),
        amp: 0,
        phase: g.rng() * Math.PI * 2,
        flash: 0,
        color: brickColor(kind, r),
      })
    }
  }
  g.bricks = bricks
  g.boss = makeBoss(g, variant, tier)
  g.hazards = []

  // Arena flavor specific to each Monolith tier (strictly clear of bricks, boss, and paddle).
  if (variant === 'eclipse') {
    g.portals = [
      { fx: 0.16, fy: 0.62, x: 0, y: 0, r: 16, color: '#2ff3ff' },
      { fx: 0.84, fy: 0.62, x: 0, y: 0, r: 16, color: '#ff2fa0' },
    ]
    g.bumpers = [
      { fx: 0.5, fy: 0.72, baseX: 0, x: 0, y: 0, w: 56, h: 10, ampFrac: 0.14, amp: 0, speed: 1.35, phase: 0, flash: 0 },
    ]
  } else if (variant === 'crown') {
    g.mirrors = [
      { fx: 0.14, fy: 0.63, x: 0, y: 0, len: 36, slope: 1, flash: 0 },
      { fx: 0.86, fy: 0.63, x: 0, y: 0, len: 36, slope: -1, flash: 0 },
    ]
    g.bumpers = [
      { fx: 0.5, fy: 0.73, baseX: 0, x: 0, y: 0, w: 54, h: 10, ampFrac: 0.18, amp: 0, speed: 1.55, phase: 0.8, flash: 0 },
    ]
  }
}

function addArenaFeatures(
  g: Game,
  opts: { planet: boolean; portals: boolean; bumpers: number; mirrors: boolean; level: number },
) {
  const hasCenterStuff = opts.portals || opts.bumpers > 0 || opts.mirrors
  g.planet = opts.planet
    ? { fx: hasCenterStuff ? 0.5 : 0.3 + 0.4 * g.rng(), x: 0, y: 0, r: 24 + Math.min(opts.level, 8) * 2 }
    : null
  g.portals = opts.portals
    ? [
        { fx: 0.2, fy: 0.56, x: 0, y: 0, r: 17, color: '#2ff3ff' },
        { fx: 0.8, fy: 0.56, x: 0, y: 0, r: 17, color: '#ff2fa0' },
      ]
    : null
  g.mirrors = opts.mirrors
    ? [
        { fx: 0.15, fy: 0.67, x: 0, y: 0, len: 36, slope: 1, flash: 0 },
        { fx: 0.85, fy: 0.67, x: 0, y: 0, len: 36, slope: -1, flash: 0 },
      ]
    : []
  g.bumpers = []
  if (opts.bumpers === 1) {
    g.bumpers.push({
      fx: 0.5,
      fy: 0.73,
      baseX: 0,
      x: 0,
      y: 0,
      w: 58,
      h: 10,
      ampFrac: 0.24,
      amp: 0,
      speed: 1.25,
      phase: 0,
      flash: 0,
    })
  } else if (opts.bumpers >= 2) {
    g.bumpers.push(
      { fx: 0.28, fy: 0.73, baseX: 0, x: 0, y: 0, w: 48, h: 10, ampFrac: 0.1, amp: 0, speed: 1.4, phase: 0, flash: 0 },
      { fx: 0.72, fy: 0.73, baseX: 0, x: 0, y: 0, w: 48, h: 10, ampFrac: 0.1, amp: 0, speed: 1.4, phase: Math.PI, flash: 0 },
    )
  }
}

function buildDailyBoard(g: Game) {
  const ds = dailySpec(g.dailyKey, g.level)
  g.dailyInfo = ds
  const has = (a: DailyAnomaly) => ds.anomalies.includes(a)
  const hardRows = Math.min(1 + g.level, 3)
  const bricks: Brick[] = []
  const midCol = Math.floor(g.cols / 2)

  for (let r = 0; r < ds.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      if (!cellPresent(ds.pattern, r, c, g.cols, ds.rows)) continue
      const drifting = has('drift') && r % 3 === 2
      if (drifting && (c === 0 || c === g.cols - 1)) continue
      let hp = r < hardRows ? 2 : 1
      if (g.level >= 3 && r === 0) hp = 3
      let kind: BrickKind = hp > 1 ? 'stone' : 'crystal'

      if (kind === 'crystal') {
        const roll = g.rng()
        if (has('pulses') && roll < 0.18) kind = 'pulse'
        else if (roll < 0.28) kind = 'nova'
        else if (roll < 0.36) kind = 'volt'
        else if (roll < 0.43) kind = 'prism'
        else if (r === 1 && roll < 0.52) { kind = 'vault'; hp = 2 }
      } else if (r === 0 && c === midCol) {
        kind = 'vault'
        hp = 2
      }

      bricks.push({
        row: r,
        col: c,
        baseX: 0,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        hp,
        maxHp: hp,
        kind,
        points: brickPoints(kind, ds.rows, r, hp),
        amp: drifting ? 1 : 0,
        phase: g.rng() * Math.PI * 2,
        flash: 0,
        color: brickColor(kind, r),
      })
    }
  }

  // Guarantee at least one chain focal brick on the Daily board.
  const firstCrystal = bricks.find(b => b.kind === 'crystal')
  if (firstCrystal && !bricks.some(b => b.kind === 'nova' || b.kind === 'volt')) {
    firstCrystal.kind = 'nova'
    firstCrystal.color = brickColor('nova', firstCrystal.row)
    firstCrystal.points = brickPoints('nova', ds.rows, firstCrystal.row, 1)
  }

  g.bricks = bricks
  addArenaFeatures(g, {
    planet: has('planet'),
    portals: has('portals'),
    bumpers: has('bumpers') ? 1 : 0,
    mirrors: has('mirrors'),
    level: Math.max(4, g.level + 3),
  })
  layoutBricks(g)
}

function buildBoard(g: Game) {
  g.pendingBlasts = []
  g.hazards = []
  g.boss = null
  g.portals = null
  g.planet = null
  g.bumpers = []
  g.mirrors = []
  g.sectorLivesLost = 0

  if (g.mode === 'rush') {
    const idx = clamp(g.level - 1, 0, RUSH_BOSSES.length - 1)
    const rushDef = RUSH_BOSSES[idx]!
    buildBossBoard(g, rushDef.variant, 7, 1)
    layoutBricks(g)
    return
  }

  if (g.mode === 'daily') {
    buildDailyBoard(g)
    return
  }

  const spec = boardSpec(g.level)
  if (spec.boss && spec.bossVariant) {
    const tier = Math.max(1, Math.ceil(spec.sector.loop / (spec.bossVariant === 'mk1' ? 1 : 2)))
    buildBossBoard(g, spec.bossVariant, spec.rows, spec.bossVariant === 'mk1' ? spec.sector.loop : tier)
    if (spec.planet && spec.bossVariant === 'mk1') {
      g.planet = { fx: 0.5, x: 0, y: 0, r: 22 + Math.min(g.level, 8) * 2 }
    }
    layoutBricks(g)
    return
  }

  const hardRows = Math.min(g.level, 3)
  const bricks: Brick[] = []
  const midCol = Math.floor(g.cols / 2)
  for (let r = 0; r < spec.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      if (!cellPresent(spec.pattern, r, c, g.cols, spec.rows)) continue
      const drifting = isDriftRow(g.level, r)
      if (drifting && (c === 0 || c === g.cols - 1)) continue
      let hp = r < hardRows ? 2 : 1
      if (g.level >= 4 && r === 0) hp = 3
      let kind: BrickKind = hp > 1 ? 'stone' : 'crystal'

      // Signature & procedural brick archetypes keep every Odyssey sector rich and explosive.
      if (kind === 'crystal') {
        const roll = g.rng()
        if (spec.pulses && roll < 0.14) kind = 'pulse'
        else if (roll < 0.22) kind = 'nova'
        else if (g.level >= 2 && roll < 0.28) kind = 'volt'
        else if (roll < 0.33) kind = 'prism'
        else if (r === 1 && roll < 0.42) { kind = 'vault'; hp = 2 }
      } else if (r === 0 && c === midCol && g.level >= 2) {
        kind = 'vault'
        hp = 2
      }

      // Signature handcrafted focal bricks per sector so every layout has an unmistakable trick!
      if (g.level === 1 && r === 2 && (c === 1 || c === g.cols - 2)) {
        kind = 'nova'; hp = 1
      } else if (g.level === 1 && r === 3 && c === midCol) {
        kind = 'prism'; hp = 1
      } else if (spec.sector.stage === 6 && r === Math.min(spec.rows - 2, 4) && c === midCol) {
        kind = 'vault'; hp = 2 // Crimson Citadel courtyard treasure
      } else if (spec.sector.stage === 7 && r === Math.floor(spec.rows / 2) && c === midCol) {
        kind = 'prism'; hp = 1 // Prism Corridor diamond core
      } else if (spec.sector.stage === 8 && r === Math.floor(spec.rows / 2) && c === midCol) {
        kind = 'nova'; hp = 1 // Phantom Rift hourglass keystone
      } else if (spec.sector.stage === 9 && r === Math.floor(spec.rows / 2) && c === midCol) {
        kind = 'volt'; hp = 1 // Gravity Gauntlet reactor zapper
      }

      bricks.push({
        row: r,
        col: c,
        baseX: 0,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        hp,
        maxHp: hp,
        kind,
        points: brickPoints(kind, spec.rows, r, hp),
        amp: drifting ? 1 : 0,
        phase: g.rng() * Math.PI * 2,
        flash: 0,
        color: brickColor(kind, r),
      })
    }
  }
  g.bricks = bricks
  addArenaFeatures(g, {
    planet: spec.planet,
    portals: spec.portals,
    bumpers: spec.bumpers,
    mirrors: spec.mirrors,
    level: g.level,
  })
  layoutBricks(g)
}

// ---------------------------------------------------------------- lifecycle

function newGame(W: number, H: number, bandBottom: number, rng: Rng): Game {
  const baseW = Math.min(120, Math.max(72, W * 0.24))
  return {
    W, H, bandBottom, rng, baseRng: rng,
    t: 0,
    demo: true,
    mode: 'odyssey',
    dailyKey: '',
    dailyInfo: null,
    victory: false,
    cols: colsFor(W),
    paddle: { x: W / 2, y: paddleY(H, bandBottom), w: baseW, baseW, h: PADDLE_H, vx: 0, prevX: W / 2, visible: true },
    balls: [],
    bricks: [],
    bolts: [],
    drops: [],
    planet: null,
    portals: null,
    bumpers: [],
    mirrors: [],
    boss: null,
    hazards: [],
    pendingBlasts: [],
    shield: false,
    timers: { expand: 0, laser: 0, warp: 0, catch: 0, plasma: 0 },
    laserCd: 0,
    pulseTimer: 0,
    pulseCd: 0,
    joltTimer: 0,
    fever: 0,
    feverTimer: 0,
    feverGrace: 0,
    synergies: [],
    launchIn: 0,
    demoParryCd: 0,
    demoFlickDir: 1,
    sectorLivesLost: 0,
    stats: emptyStats(),
    score: 0,
    lives: LIVES,
    level: 1,
    combo: 0,
    maxCombo: 0,
    over: false,
    overAt: 0,
    overEmitted: false,
    banner: 0,
    events: [],
  }
}

export function createGame(opts: { W: number; H: number; bandBottom?: number; rng: Rng }): Game {
  const g = newGame(opts.W, opts.H, opts.bandBottom ?? 0, opts.rng)
  startDemo(g)
  return g
}

/** Keep the field in step with the window. The brick grid stays as it is. */
export function resize(g: Game, W: number, H: number, bandBottom: number) {
  g.W = W
  g.H = H
  g.bandBottom = bandBottom
  g.paddle.y = paddleY(H, bandBottom)
  g.paddle.baseW = Math.min(120, Math.max(72, W * 0.24))
  g.paddle.x = clamp(g.paddle.x, g.paddle.w / 2, W - g.paddle.w / 2)
  g.paddle.prevX = g.paddle.x
  layoutBricks(g)
  for (const b of g.balls) {
    if (b.stuck) {
      const off = clamp(b.stuckOffset ?? 0, -g.paddle.w * 0.42, g.paddle.w * 0.42)
      b.x = g.paddle.x + off
      b.y = g.paddle.y - BALL_R - 1
    }
  }
}

function newBall(g: Game): Ball {
  const spd = g.mode === 'rush'
    ? ballSpeed(3 + g.level * 2)
    : g.mode === 'daily'
      ? ballSpeed(2 + g.level)
      : ballSpeed(g.level)
  return {
    x: g.paddle.x,
    y: g.paddle.y - BALL_R - 1,
    vx: 0,
    vy: 0,
    speed: spd,
    stuck: true,
    trail: [],
    spin: 0,
    charged: 0,
    warpCd: 0,
    slingshotCd: 0,
    mirrorCd: 0,
    bumperCd: 0,
    recentPortal: 0,
    recentSlingshot: 0,
    recentParry: 0,
    stuckOffset: 0,
    stuckTime: 0,
    aimAngle: 0,
    caught: false,
  }
}

/** Clears everything a run owns. The clock `t` keeps running. */
function resetRun(g: Game, opts?: StartRunOptions) {
  const mode = opts?.mode ?? 'odyssey'
  g.mode = mode
  g.victory = false
  g.dailyInfo = null
  if (mode === 'daily') {
    g.dailyKey = opts?.dateKey || osloDateKey()
    g.rng = mulberry32(dailySeed(g.dailyKey))
  } else {
    g.dailyKey = ''
    g.rng = g.baseRng
  }

  g.combo = 0
  g.maxCombo = 0
  g.over = false
  g.overEmitted = false
  g.timers = { expand: 0, laser: 0, warp: 0, catch: 0, plasma: 0 }
  g.laserCd = 0
  g.pulseTimer = 0
  g.pulseCd = 0
  g.joltTimer = 0
  g.fever = 0
  g.feverTimer = 0
  g.feverGrace = 0
  g.synergies = []
  g.shield = false
  g.bolts = []
  g.drops = []
  g.hazards = []
  g.pendingBlasts = []
  g.boss = null
  g.portals = null
  g.planet = null
  g.bumpers = []
  g.mirrors = []
  g.banner = 0
  g.sectorLivesLost = 0
  g.stats = emptyStats()
  g.paddle.visible = true
  g.paddle.x = g.W / 2
  g.paddle.prevX = g.W / 2
  g.paddle.vx = 0
  g.cols = colsFor(g.W)
  g.level = 1
  buildBoard(g)
  g.balls = [newBall(g)]
}

/** A new run in the requested mode (defaults to 'odyssey', the Hall of Fame campaign). */
export function startRun(g: Game, opts?: StartRunOptions) {
  resetRun(g, opts)
  g.demo = false
  g.score = 0
  g.lives = LIVES
  g.launchIn = 0
  g.banner = 1.7
}

/** Attract mode behind the start card: live AI curves, parries, and chains bricks! */
export function startDemo(g: Game, opts?: StartRunOptions) {
  resetRun(g, opts)
  g.demo = true
  g.lives = LIVES
  g.launchIn = DEMO_LAUNCH
  g.demoParryCd = 0.8
  g.demoFlickDir = 1
}

// ---------------------------------------------------------------- input

export function setPaddleX(g: Game, x: number) {
  g.paddle.x = clamp(x, g.paddle.w / 2, g.W - g.paddle.w / 2)
}

/** Serve every stuck ball (or release Mag-Catch balls along their aim line). True when there was one. */
export function launchBalls(g: Game): boolean {
  let any = false
  const chrono = hasSynergy(g, 'chrono')
  for (const b of g.balls) {
    if (!b.stuck) continue
    const angle = b.caught
      ? clamp(b.aimAngle ?? 0, -1.08, 1.08)
      : g.rng() * 0.6 - 0.3
    b.vx = Math.sin(angle) * b.speed
    b.vy = -Math.cos(angle) * b.speed
    if (b.caught && chrono) b.charged = Math.max(b.charged ?? 0, 2.6)
    b.stuck = false
    b.caught = false
    b.stuckOffset = 0
    b.stuckTime = 0
    any = true
  }
  if (any) g.events.push({ type: 'launch', chrono: chrono || undefined })
  return any
}

/**
 * Primary action button (Space / Enter / ArrowUp / Click / Tap during play):
 * launches any stuck balls first; otherwise triggers the paddle's Kinetic Pulse
 * (parries incoming balls into supercharged Power Shots & deflects Boss hazards).
 */
export function triggerAction(g: Game): boolean {
  if (g.over || !g.paddle.visible) return false
  if (launchBalls(g)) return true
  if (g.pulseCd > 0) return false

  g.pulseTimer = PARRY_WINDOW
  g.pulseCd = PARRY_COOLDOWN
  g.events.push({ type: 'pulse', x: g.paddle.x, y: g.paddle.y })

  const p = g.paddle
  // Deflect nearby incoming boss hazard orbs straight back up!
  for (let i = g.hazards.length - 1; i >= 0; i--) {
    const hz = g.hazards[i]!
    if (hz.deflected) continue
    if (hz.y >= p.y - 46 && hz.y <= p.y + p.h + 10 && Math.abs(hz.x - p.x) <= p.w * 0.65 + hz.r) {
      deflectHazard(g, hz, p.x)
    }
  }

  // Instant Perfect Parry on any descending ball right above the paddle.
  for (const ball of g.balls) {
    if (ball.stuck || ball.vy <= 0) continue
    if (ball.y + BALL_R >= p.y - 26 && ball.y - BALL_R <= p.y + 8 && Math.abs(ball.x - p.x) <= p.w / 2 + BALL_R + 6) {
      parryBall(g, ball)
    }
  }
  return true
}

function deflectHazard(g: Game, hz: Hazard, paddleX: number) {
  hz.deflected = true
  if (hz.prismatic) {
    // Prism Crown shards split into twin upward counter-lances!
    hz.vx = -55
    hz.vy = -720
    g.hazards.push({
      x: hz.x,
      y: hz.y,
      vx: 55,
      vy: -720,
      r: hz.r,
      deflected: true,
      prismatic: false,
    })
    hz.prismatic = false
  } else {
    hz.vx = (hz.x - paddleX) * 1.4
    hz.vy = -680
  }
  addFever(g, 14)
  bumpCombo(g, 1)
  if (!g.demo) g.stats.parries++
  g.events.push({ type: 'parry', x: hz.x, y: hz.y, kind: 'hazard' })
}

function parryBall(g: Game, ball: Ball) {
  const p = g.paddle
  const rel = clamp((ball.x - p.x) / (p.w / 2), -1, 1)
  const angle = rel * (Math.PI / 3)
  ball.speed = Math.min(ball.speed * 1.05, MAX_SPEED)
  ball.vx = Math.sin(angle) * ball.speed
  ball.vy = -Math.cos(angle) * ball.speed
  ball.y = Math.min(ball.y, p.y - BALL_R)
  ball.charged = Math.max(ball.charged ?? 0, 2.2)
  ball.recentParry = 1.6
  ball.spin = clamp((p.vx / 600) * 0.85, -1, 1)
  bumpCombo(g, 2)
  addFever(g, 18)
  if (!g.demo) g.stats.parries++
  g.events.push({ type: 'parry', x: ball.x, y: p.y, kind: 'ball' })
}

/** Where the attract-mode paddle goes: under the lowest falling ball, a little ahead of it. */
export function autopilotX(g: Game): number {
  let target = g.W / 2
  let best = -Infinity
  for (const b of g.balls) {
    if (b.stuck) return b.x
    if (b.vy > 0 && b.y > best) {
      best = b.y
      target = b.x + b.vx * 0.12
    }
  }
  return target
}

/**
 * Live AI attract-mode pilot: tracks falling balls & boss hazards, aims toward
 * explosive Nova/Volt/Prism bricks, executes snappy sideways curve flicks on
 * contact, and fires timed Kinetic Pulse parries!
 */
function stepDemoAI(g: Game, dt: number) {
  g.demoParryCd = Math.max(0, g.demoParryCd - dt)
  const p = g.paddle

  // Look for the most urgent descending ball.
  let urgent: Ball | null = null
  for (const b of g.balls) {
    if (b.stuck) continue
    if (b.vy > 0 && (!urgent || b.y > urgent.y)) urgent = b
  }

  // Also check if a boss hazard is heading right for the paddle to counter-parry!
  let threat: Hazard | null = null
  for (const hz of g.hazards) {
    if (!hz.deflected && hz.vy > 0 && hz.y > p.y - 120 && (!threat || hz.y > threat.y)) threat = hz
  }

  if (threat && g.pulseCd <= 0 && threat.y >= p.y - 36 && Math.abs(threat.x - p.x) <= p.w * 0.6) {
    triggerAction(g)
  }

  if (!urgent) {
    // Drift gently toward center or an incoming hazard when all balls are climbing.
    const idleTarget = threat ? threat.x : g.W / 2
    p.x += (idleTarget - p.x) * Math.min(1, dt * 6)
    return
  }

  const distY = p.y - urgent.y
  const tImpact = distY / Math.max(80, urgent.vy)
  const predictedX = clamp(urgent.x + urgent.vx * Math.min(0.35, Math.max(0, tImpact)), 20, g.W - 20)

  // Pick a signature target brick (Nova, Volt, Prism, or Boss) to angle shots toward chains.
  let aimBias = 0
  const juicy = g.bricks.find(b => b.kind === 'nova' || b.kind === 'volt' || b.kind === 'prism')
  const goalX = juicy ? juicy.x + juicy.w / 2 : g.boss ? g.boss.x : g.W / 2
  aimBias = clamp((predictedX - goalX) / Math.max(120, g.W * 0.45), -0.45, 0.45) * (p.w * 0.34)

  // Timed Kinetic Pulse Parry when the ball enters the sweet spot!
  if (
    g.demoParryCd <= 0 &&
    g.pulseCd <= 0 &&
    urgent.y + BALL_R >= p.y - 22 &&
    urgent.y - BALL_R <= p.y + 4 &&
    Math.abs(urgent.x - p.x) <= p.w * 0.48
  ) {
    triggerAction(g)
    g.demoParryCd = 2.6
    g.demoFlickDir *= -1
    return
  }

  // Snappy Curve Flick right before impact when not parrying!
  if (distY > 0 && distY < 48 && g.demoParryCd > 0.3) {
    // Swipe briskly through the ball so paddle.vx crosses the curve-spin threshold.
    const desired = clamp(predictedX + g.demoFlickDir * p.w * 0.38, p.w / 2, g.W - p.w / 2)
    const step = clamp(desired - p.x, -PADDLE_SPEED * 1.15 * dt, PADDLE_SPEED * 1.15 * dt)
    p.x += step
    if (Math.abs(desired - p.x) < 4) g.demoFlickDir *= -1
    return
  }

  // Pre-position slightly offset behind the ball so the flick has runway.
  const preOffset = distY < 130 && distY >= 48 && g.demoParryCd > 0.3 ? -g.demoFlickDir * p.w * 0.24 : 0
  const target = clamp(predictedX + aimBias + preOffset, p.w / 2, g.W - p.w / 2)
  p.x += (target - p.x) * Math.min(1, dt * 11)
}

/** The run ends now, the way a lost last life ends it (the Escape hold). */
export function quitRun(g: Game) {
  if (g.demo || g.over) return
  g.lives = 0
  endRun(g)
}

// ---------------------------------------------------------------- combo, fever & medals

function bumpCombo(g: Game, amount = 1) {
  g.combo += amount
  if (g.combo > g.maxCombo) g.maxCombo = g.combo
  if (!g.demo && g.maxCombo > g.stats.maxCombo) g.stats.maxCombo = g.maxCombo
}

function addFever(g: Game, amount: number) {
  if (g.demo || g.over) return
  if (g.feverTimer > 0) {
    g.feverTimer = Math.min(FEVER_DURATION, g.feverTimer + amount * 0.025)
    g.fever = (g.feverTimer / FEVER_DURATION) * 100
    return
  }
  g.fever = Math.min(100, g.fever + amount)
  g.feverGrace = 1.6
  if (g.fever >= 100) {
    g.fever = 100
    g.feverTimer = FEVER_DURATION
    g.events.push({ type: 'fever', active: true })
  }
}

function addScore(g: Game, pts: number) {
  if (!g.demo && pts > 0) g.score += Math.round(pts)
}

function awardMedal(g: Game, id: MedalId, x: number, y: number, multOverride = 1) {
  if (g.demo || g.over) return
  const info = MEDAL_INFO[id]
  const pts = info.points * multOverride
  addScore(g, pts)
  addFever(g, info.fever)
  g.stats.medals++
  g.stats.medalCounts[id]++
  g.events.push({ type: 'medal', id, label: info.label, points: pts, x, y, color: info.color })
}

/** Check and consume any trick-shot medal timers on a ball scoring a hit. */
function checkBallTrickMedals(g: Game, ball: Ball | null, x: number, y: number) {
  if (!ball || g.demo) return
  if ((ball.recentPortal ?? 0) > 0) {
    ball.recentPortal = 0
    awardMedal(g, 'portal_snipe', x, y)
  }
  if ((ball.recentSlingshot ?? 0) > 0) {
    ball.recentSlingshot = 0
    awardMedal(g, 'slingshot_kill', x, y)
  }
  if ((ball.recentParry ?? 0) > 0) {
    ball.recentParry = 0
    awardMedal(g, 'parry_ace', x, y)
  }
}

// ---------------------------------------------------------------- the step

export function stepGame(g: Game, dtIn: number, input: Input = {}): void {
  const dt = clamp(dtIn, 0, 0.05)
  g.t += dt
  if (!g.demo && !g.over) g.stats.elapsed += dt
  g.banner = Math.max(0, g.banner - dt)
  for (const k of ['expand', 'laser', 'warp', 'catch', 'plasma'] as const) {
    g.timers[k] = Math.max(0, g.timers[k] - dt)
  }
  g.pulseTimer = Math.max(0, g.pulseTimer - dt)
  g.pulseCd = Math.max(0, g.pulseCd - dt)
  g.joltTimer = Math.max(0, g.joltTimer - dt)

  // Fever timer / decay.
  if (g.feverTimer > 0) {
    g.feverTimer = Math.max(0, g.feverTimer - dt)
    g.fever = (g.feverTimer / FEVER_DURATION) * 100
    if (g.feverTimer <= 0) {
      g.fever = 0
      g.events.push({ type: 'fever', active: false })
    }
  } else if (g.fever > 0) {
    if (g.feverGrace > 0) g.feverGrace = Math.max(0, g.feverGrace - dt)
    else g.fever = Math.max(0, g.fever - 5.5 * dt)
  }

  for (const b of g.bricks) {
    if (b.amp > 0) b.x = b.baseX + b.amp * Math.sin(g.t * 0.8 + b.phase)
    if (b.flash > 0) b.flash = Math.max(0, b.flash - 4 * dt)
  }
  for (const bm of g.bumpers) {
    bm.x = bm.baseX + bm.amp * Math.sin(g.t * bm.speed + bm.phase)
    if (bm.flash > 0) bm.flash = Math.max(0, bm.flash - 4 * dt)
  }
  for (const m of g.mirrors) {
    if (m.flash > 0) m.flash = Math.max(0, m.flash - 4 * dt)
  }

  // Paddle: width from expand + jolt, movement, and horizontal velocity for ball spin.
  const baseScaled = g.timers.expand > 0 ? g.paddle.baseW * EXPAND_SCALE : g.paddle.baseW
  g.paddle.w = g.joltTimer > 0 ? baseScaled * 0.8 : baseScaled
  const prevPaddleX = g.paddle.prevX
  if (g.demo) {
    stepDemoAI(g, dt)
  } else if (!g.over) {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    if (dir) g.paddle.x += dir * PADDLE_SPEED * dt
  }
  setPaddleX(g, g.paddle.x)
  if (dt > 0) {
    const instVx = clamp((g.paddle.x - prevPaddleX) / dt, -1200, 1200)
    g.paddle.vx = g.paddle.vx * 0.45 + instVx * 0.55
  }
  g.paddle.prevX = g.paddle.x

  // Attract mode serves its own ball.
  if (g.demo && g.launchIn > 0) {
    g.launchIn -= dt
    if (g.launchIn <= 0) launchBalls(g)
  }

  if (g.timers.laser > 0 && !g.over) fireLasers(g, dt)
  stepPendingBlasts(g, dt)
  stepBolts(g, dt)
  stepDrops(g, dt)
  stepBoss(g, dt)
  stepHazards(g, dt)
  stepBalls(g, dt)
  syncSynergies(g)

  if (!g.over && !g.boss && g.bricks.length === 0 && g.pendingBlasts.length === 0) clearBoard(g)
  if (g.balls.length === 0 && !g.over) loseBall(g)

  if (g.over && !g.overEmitted && g.t - g.overAt > 0.9) {
    g.overEmitted = true
    g.events.push({ type: 'death' })
  }
}

function syncSynergies(g: Game) {
  const now = activeSynergies(g)
  for (const id of now) {
    if (!g.synergies.includes(id)) {
      if (!g.demo) g.stats.synergiesTriggered++
      g.events.push({ type: 'synergy', id, name: SYNERGY_INFO[id].name, x: g.paddle.x, y: g.paddle.y })
    }
  }
  g.synergies = now
}

function fireLasers(g: Game, dt: number) {
  g.laserCd -= dt
  if (g.laserCd > 0) return
  g.laserCd = LASER_EVERY
  const heavy = hasSynergy(g, 'twinbeam')
  const half = g.paddle.w * (heavy ? 0.38 : 0.35)
  if (heavy) {
    g.bolts.push(
      { x: g.paddle.x - half, y: g.paddle.y, damage: 2, heavy: true },
      { x: g.paddle.x, y: g.paddle.y - 4, damage: 2, heavy: true },
      { x: g.paddle.x + half, y: g.paddle.y, damage: 2, heavy: true },
    )
  } else {
    g.bolts.push(
      { x: g.paddle.x - half, y: g.paddle.y, damage: 1, heavy: false },
      { x: g.paddle.x + half, y: g.paddle.y, damage: 1, heavy: false },
    )
  }
  g.events.push({ type: 'laser', x: g.paddle.x, y: g.paddle.y, heavy: heavy || undefined })
}

/** Bolts check the whole segment they cover this step, so they cannot skip a brick, hazard, bumper or boss. */
function stepBolts(g: Game, dt: number) {
  for (let i = g.bolts.length - 1; i >= 0; i--) {
    const bolt = g.bolts[i]!
    const prevY = bolt.y
    const dmg = bolt.damage ?? 1
    bolt.y -= BOLT_SPEED * dt
    let spent = bolt.y < -10

    // Bumper-pillars block standard bolts (heavy Twin Beam punches past!).
    if (!spent && !bolt.heavy && g.bumpers.length > 0) {
      for (const bm of g.bumpers) {
        if (bolt.x >= bm.x - bm.w / 2 && bolt.x <= bm.x + bm.w / 2 && bm.y + bm.h / 2 >= bolt.y && bm.y - bm.h / 2 <= prevY) {
          bm.flash = 0.7
          g.events.push({ type: 'solid', x: bolt.x, y: bm.y })
          spent = true
          break
        }
      }
    }

    // Bolts can shoot down incoming boss hazard orbs.
    if (!spent && g.hazards.length > 0) {
      for (let h = g.hazards.length - 1; h >= 0; h--) {
        const hz = g.hazards[h]!
        if (hz.deflected) continue
        if (Math.abs(bolt.x - hz.x) <= hz.r + 4 && hz.y + hz.r >= bolt.y && hz.y - hz.r <= prevY) {
          g.hazards.splice(h, 1)
          addScore(g, 100)
          addFever(g, 6)
          g.events.push({ type: 'brick', x: hz.x, y: hz.y, color: '#ff3b5c', hpLeft: 0 })
          spent = !bolt.heavy
          break
        }
      }
    }

    // Bolts can damage the boss.
    if (!spent && g.boss) {
      const bs = g.boss
      if (bolt.x >= bs.x - bs.w / 2 && bolt.x <= bs.x + bs.w / 2 && bs.y + bs.h / 2 >= bolt.y && bs.y - bs.h / 2 <= prevY) {
        hitBoss(g, bolt.x, bs.y + bs.h / 2, dmg)
        spent = true
      }
    }

    if (!spent) {
      for (let j = g.bricks.length - 1; j >= 0; j--) {
        const b = g.bricks[j]!
        if (b.kind === 'pulse' && !isOpen(b, g.t) && !bolt.heavy) continue
        if (bolt.x < b.x - 1 || bolt.x > b.x + b.w + 1) continue
        if (b.y > prevY || b.y + b.h < bolt.y) continue
        const wasOneHp = b.hp <= 1
        const chainKind = b.kind === 'nova' || b.kind === 'volt'
        hitBrick(g, j, bolt.x, b.y + b.h / 2, dmg)
        if (!(bolt.heavy && wasOneHp) || chainKind) {
          spent = true
          break
        }
        j = Math.min(j, g.bricks.length)
      }
    }
    if (spent) g.bolts.splice(i, 1)
  }
}

function stepDrops(g: Game, dt: number) {
  for (let i = g.drops.length - 1; i >= 0; i--) {
    const d = g.drops[i]!
    d.y += DROP_SPEED * dt
    const p = g.paddle
    if (p.visible && d.y >= p.y - 6 && d.y <= p.y + p.h + 6 && Math.abs(d.x - p.x) <= p.w / 2 + 10) {
      applyPower(g, d.power, d.x, d.y)
      g.drops.splice(i, 1)
    } else if (d.y > g.H + 20) {
      g.drops.splice(i, 1)
    }
  }
}

// ---------------------------------------------------------------- chain reactions

function stepPendingBlasts(g: Game, dt: number) {
  if (g.pendingBlasts.length === 0) return
  const ready: PendingBlast[] = []
  for (let i = g.pendingBlasts.length - 1; i >= 0; i--) {
    const pb = g.pendingBlasts[i]!
    pb.delay -= dt
    if (pb.delay <= 0) {
      ready.push(pb)
      g.pendingBlasts.splice(i, 1)
    }
  }
  for (const pb of ready) {
    if (pb.kind === 'nova') executeNovaBlast(g, pb.x, pb.y, pb.radius, pb.chain)
    else executeVoltArc(g, pb.x, pb.y, pb.row, pb.chain)
  }
}

function executeNovaBlast(g: Game, cx: number, cy: number, radius: number, chain: number) {
  g.events.push({ type: 'nova', x: cx, y: cy, radius, chain })
  addFever(g, 6 + chain * 2)

  // Blast can damage the Boss Core if in range!
  if (g.boss) {
    const dx = g.boss.x - cx
    const dy = g.boss.y - cy
    if (Math.hypot(dx, dy) <= radius + g.boss.w * 0.45) {
      hitBoss(g, g.boss.x, g.boss.y, 2, true)
    }
  }

  const victims: number[] = []
  for (let i = 0; i < g.bricks.length; i++) {
    const b = g.bricks[i]!
    const bx = b.x + b.w / 2
    const by = b.y + b.h / 2
    if (Math.hypot(bx - cx, by - cy) <= radius) victims.push(i)
  }
  for (let k = victims.length - 1; k >= 0; k--) {
    const idx = victims[k]!
    const b = g.bricks[idx]
    if (!b) continue
    hitBrick(g, idx, b.x + b.w / 2, b.y + b.h / 2, 1, null, chain + 1)
  }
}

function executeVoltArc(g: Game, cx: number, cy: number, row: number, chain: number) {
  g.events.push({ type: 'volt', x: cx, y: cy, row, chain })
  addFever(g, 5 + chain * 2)
  const victims: number[] = []
  for (let i = 0; i < g.bricks.length; i++) {
    if (g.bricks[i]!.row === row) victims.push(i)
  }
  for (let k = victims.length - 1; k >= 0; k--) {
    const idx = victims[k]!
    const b = g.bricks[idx]
    if (!b) continue
    hitBrick(g, idx, b.x + b.w / 2, b.y + b.h / 2, 1, null, chain + 1)
  }
}

// ---------------------------------------------------------------- boss anomalies (Mk I, Eclipse, Crown)

function stepBoss(g: Game, dt: number) {
  const bs = g.boss
  if (!bs || g.over) return
  if (bs.flash > 0) bs.flash = Math.max(0, bs.flash - 4 * dt)

  // Patrol horizontally, faster in higher phases.
  const speedMult = bs.phase === 3 ? 1.55 : bs.phase === 2 ? 1.25 : 1
  bs.x += bs.vx * speedMult * dt
  const margin = bs.w / 2 + 16
  if (bs.x < margin) { bs.x = margin; bs.vx = Math.abs(bs.vx) }
  if (bs.x > g.W - margin) { bs.x = g.W - margin; bs.vx = -Math.abs(bs.vx) }

  // Telegraph & fire variant-specific hazard volleys.
  if (bs.telegraph > 0) {
    bs.telegraph -= dt
    if (bs.telegraph <= 0) {
      fireBossVolley(g, bs)
    }
  } else {
    bs.attackCd -= dt
    if (bs.attackCd <= 0 && !g.demo) {
      bs.telegraph = 0.65
      g.events.push({ type: 'bosstelegraph', x: bs.x, y: bs.y })
    }
  }

  // If all guard bricks are cleared, summon fresh flanking pylons.
  if (g.bricks.length === 0) {
    bs.summonCd -= dt
    if (bs.summonCd <= 0) {
      bs.summonCd = 8.5
      summonBossPylons(g)
    }
  }
}

function fireBossVolley(g: Game, bs: Boss) {
  const baseSpeed = 230 + bs.phase * 25
  if (bs.variant === 'eclipse') {
    // Twin-Core Eclipse fires paired converging/diverging bursts from each live core!
    const offsets: number[] = []
    if ((bs.coreLeft ?? 1) > 0) offsets.push(-bs.w * 0.24)
    if ((bs.coreRight ?? 1) > 0) offsets.push(bs.w * 0.24)
    if (offsets.length === 0) offsets.push(0)
    for (const ox of offsets) {
      const bolts = bs.phase >= 3 ? 2 : 1
      for (let k = 0; k < bolts; k++) {
        const fan = bolts === 1 ? -Math.sign(ox) * 38 : (k === 0 ? -52 : 52)
        g.hazards.push({
          x: bs.x + ox,
          y: bs.y + bs.h / 2 + 4,
          vx: fan,
          vy: baseSpeed + 10,
          r: 6,
          deflected: false,
        })
      }
    }
    bs.attackCd = bs.phase === 3 ? 1.75 : bs.phase === 2 ? 2.25 : 2.9
    return
  }

  if (bs.variant === 'crown') {
    // Prism Crown fires an ornate 3/4/5 Prismatic Shard fan!
    const count = bs.phase + 2
    for (let i = 0; i < count; i++) {
      const spread = (i / (count - 1) - 0.5) * (170 + bs.phase * 24)
      g.hazards.push({
        x: bs.x + spread * 0.18,
        y: bs.y + bs.h / 2 + 4,
        vx: spread,
        vy: baseSpeed + 15,
        r: 6,
        deflected: false,
        prismatic: true,
      })
    }
    bs.attackCd = bs.phase === 3 ? 1.7 : bs.phase === 2 ? 2.2 : 2.8
    return
  }

  // Classic Solar Monolith Mk I: 1 / 2 / 3 plasma shards.
  const count = bs.phase
  for (let i = 0; i < count; i++) {
    const spread = count === 1 ? 0 : (i / (count - 1) - 0.5) * 140
    g.hazards.push({
      x: bs.x + spread * 0.2,
      y: bs.y + bs.h / 2 + 4,
      vx: spread,
      vy: baseSpeed,
      r: 6,
      deflected: false,
    })
  }
  bs.attackCd = bs.phase === 3 ? 1.85 : bs.phase === 2 ? 2.45 : 3.2
}

function summonBossPylons(g: Game) {
  const row = 5
  const cols = [1, g.cols - 2].filter(c => c >= 0 && c < g.cols)
  for (const col of cols) {
    if (g.bricks.some(b => b.row === row && b.col === col)) continue
    const kind: BrickKind = g.boss?.variant === 'crown'
      ? (g.rng() < 0.55 ? 'prism' : 'nova')
      : (g.rng() < 0.6 ? 'nova' : 'crystal')
    g.bricks.push({
      row,
      col,
      baseX: 0,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      hp: 1,
      maxHp: 1,
      kind,
      points: brickPoints(kind, 7, row, 1),
      amp: 0,
      phase: g.rng() * Math.PI * 2,
      flash: 1,
      color: brickColor(kind, row),
    })
  }
  layoutBricks(g)
}

function hitBoss(g: Game, x: number, y: number, dmg: number, bypassWings = false, fromParry = false) {
  const bs = g.boss
  if (!bs || g.over) return
  const rel = (x - bs.x) / (bs.w / 2)
  let wing = false

  if (!bypassWings && rel < -0.52 && bs.shieldLeft > 0) {
    bs.shieldLeft = Math.max(0, bs.shieldLeft - dmg)
    wing = true
  } else if (!bypassWings && rel > 0.52 && bs.shieldRight > 0) {
    bs.shieldRight = Math.max(0, bs.shieldRight - dmg)
    wing = true
  } else if (!bypassWings && bs.variant === 'crown' && Math.abs(rel) <= 0.28 && (bs.crownShield ?? 0) > 0) {
    bs.crownShield = Math.max(0, (bs.crownShield ?? 0) - dmg)
    wing = true
  } else if (bs.variant === 'eclipse') {
    const leftSide = x <= bs.x
    const prevL = bs.coreLeft ?? 0
    const prevR = bs.coreRight ?? 0
    if (leftSide && prevL > 0) {
      bs.coreLeft = Math.max(0, prevL - dmg)
      if (bs.coreLeft === 0) g.events.push({ type: 'corebreach', side: 'left', x: bs.x - bs.w * 0.22, y: bs.y })
    } else if (!leftSide && prevR > 0) {
      bs.coreRight = Math.max(0, prevR - dmg)
      if (bs.coreRight === 0) g.events.push({ type: 'corebreach', side: 'right', x: bs.x + bs.w * 0.22, y: bs.y })
    } else if (prevL > 0) {
      bs.coreLeft = Math.max(0, prevL - dmg)
      if (bs.coreLeft === 0) g.events.push({ type: 'corebreach', side: 'left', x: bs.x - bs.w * 0.22, y: bs.y })
    } else if (prevR > 0) {
      bs.coreRight = Math.max(0, prevR - dmg)
      if (bs.coreRight === 0) g.events.push({ type: 'corebreach', side: 'right', x: bs.x + bs.w * 0.22, y: bs.y })
    }
    bs.hp = (bs.coreLeft ?? 0) + (bs.coreRight ?? 0)
  } else {
    bs.hp = Math.max(0, bs.hp - dmg)
  }

  bs.flash = 1
  bumpCombo(g, 1)
  addFever(g, wing ? 5 : 10)
  addScore(g, (wing ? 60 : 140) * dmg * comboMultiplier(g.combo, g.feverTimer > 0))
  g.events.push({ type: 'bosshit', x, y, dmg, wing, hp: bs.hp, maxHp: bs.maxHp })
  if (fromParry) awardMedal(g, 'parry_ace', x, y)

  // Check phase transitions.
  const ratio = bs.hp / bs.maxHp
  if (bs.hp > 0 && bs.phase === 1 && ratio <= 0.6) {
    bs.phase = 2
    if (bs.variant === 'crown') bs.crownShield = 2
    g.events.push({ type: 'bossphase', phase: 2, x: bs.x, y: bs.y })
    summonBossPylons(g)
  } else if (bs.hp > 0 && bs.phase === 2 && ratio <= 0.3) {
    bs.phase = 3
    if (bs.variant === 'crown') bs.crownShield = 2
    g.events.push({ type: 'bossphase', phase: 3, x: bs.x, y: bs.y })
    summonBossPylons(g)
  }

  if (bs.hp <= 0) defeatBoss(g)
}

function defeatBoss(g: Game) {
  const bs = g.boss
  if (!bs) return
  const rushEntry = g.mode === 'rush' ? RUSH_BOSSES[clamp(g.level - 1, 0, RUSH_BOSSES.length - 1)] : null
  const loop = sectorFor(g.level).loop
  const bonus = rushEntry ? rushEntry.bonus : 2000 * loop
  addScore(g, bonus)
  if (!g.demo) g.stats.bossesDefeated++
  if (!g.demo && g.lives < MAX_LIVES) g.lives++
  g.events.push({ type: 'bossdefeat', x: bs.x, y: bs.y, bonus, variant: bs.variant, name: bs.name })
  g.boss = null
  g.hazards = []
  g.pendingBlasts = []
  // Shatter all remaining minion bricks for bonus points!
  for (const b of g.bricks) {
    addScore(g, b.points)
    g.events.push({ type: 'break', x: b.x + b.w / 2, y: b.y + b.h / 2, color: b.color, kind: b.kind, points: b.points, combo: g.combo, mult: 1 })
  }
  g.bricks = []
}

function stepHazards(g: Game, dt: number) {
  const p = g.paddle
  for (let i = g.hazards.length - 1; i >= 0; i--) {
    const hz = g.hazards[i]
    if (!hz) continue
    hz.x += hz.vx * dt
    hz.y += hz.vy * dt
    if (hz.x < hz.r) { hz.x = hz.r; hz.vx = Math.abs(hz.vx) }
    if (hz.x > g.W - hz.r) { hz.x = g.W - hz.r; hz.vx = -Math.abs(hz.vx) }

    // Deflected hazard orb strikes the Boss Core for 3 massive damage (+ PARRY ACE medal)!
    if (hz.deflected && g.boss) {
      const bs = g.boss
      if (
        hz.x + hz.r >= bs.x - bs.w / 2 && hz.x - hz.r <= bs.x + bs.w / 2 &&
        hz.y - hz.r <= bs.y + bs.h / 2 && hz.y + hz.r >= bs.y - bs.h / 2
      ) {
        g.hazards.splice(i, 1)
        hitBoss(g, hz.x, bs.y, 3, true, true)
        if (g.hazards.length === 0) break
        continue
      }
    }

    // Undeflected hazard hitting the paddle.
    if (
      !hz.deflected && p.visible &&
      hz.y + hz.r >= p.y && hz.y - hz.r <= p.y + p.h &&
      Math.abs(hz.x - p.x) <= p.w / 2 + hz.r
    ) {
      g.hazards.splice(i, 1)
      if (g.pulseTimer > 0) {
        const rep: Hazard = { x: hz.x, y: p.y - hz.r - 2, vx: 0, vy: 0, r: hz.r, deflected: false, prismatic: hz.prismatic }
        g.hazards.push(rep)
        deflectHazard(g, rep, p.x)
      } else if (g.shield) {
        g.shield = false
        g.events.push({ type: 'shield', x: hz.x, y: p.y })
      } else {
        g.joltTimer = 0.45
        g.combo = 0
        g.events.push({ type: 'jolt', x: hz.x, y: p.y })
      }
      continue
    }

    if (hz.y > g.H + 20 || hz.y < -20) g.hazards.splice(i, 1)
  }
}

// ---------------------------------------------------------------- balls

function stepBalls(g: Game, dt: number) {
  const slow = g.timers.warp > 0 ? (hasSynergy(g, 'chrono') ? 0.55 : 0.6) : 1
  const p = g.paddle
  const shieldY = p.y + p.h + 10
  for (let i = g.balls.length - 1; i >= 0; i--) {
    const ball = g.balls[i]!
    if ((ball.charged ?? 0) > 0) ball.charged = Math.max(0, (ball.charged ?? 0) - dt)
    if ((ball.warpCd ?? 0) > 0) ball.warpCd = Math.max(0, (ball.warpCd ?? 0) - dt)
    if ((ball.slingshotCd ?? 0) > 0) ball.slingshotCd = Math.max(0, (ball.slingshotCd ?? 0) - dt)
    if ((ball.mirrorCd ?? 0) > 0) ball.mirrorCd = Math.max(0, (ball.mirrorCd ?? 0) - dt)
    if ((ball.bumperCd ?? 0) > 0) ball.bumperCd = Math.max(0, (ball.bumperCd ?? 0) - dt)
    if ((ball.bossHitCd ?? 0) > 0) ball.bossHitCd = Math.max(0, (ball.bossHitCd ?? 0) - dt)
    if ((ball.recentPortal ?? 0) > 0) ball.recentPortal = Math.max(0, (ball.recentPortal ?? 0) - dt)
    if ((ball.recentSlingshot ?? 0) > 0) ball.recentSlingshot = Math.max(0, (ball.recentSlingshot ?? 0) - dt)
    if ((ball.recentParry ?? 0) > 0) ball.recentParry = Math.max(0, (ball.recentParry ?? 0) - dt)

    if (ball.stuck) {
      const off = clamp(ball.stuckOffset ?? 0, -p.w * 0.42, p.w * 0.42)
      ball.x = p.x + off
      ball.y = p.y - BALL_R - 1
      if (ball.caught) {
        ball.stuckTime = (ball.stuckTime ?? 0) + dt
        const base = clamp((off / Math.max(1, p.w / 2)) * 0.78, -0.85, 0.85)
        const tilt = clamp(p.vx / 1400, -0.35, 0.35)
        ball.aimAngle = clamp(base + tilt + Math.sin(ball.stuckTime * 3.1) * 0.16, -1.05, 1.05)
        if (ball.stuckTime >= CATCH_MAX_HOLD) {
          const angle = ball.aimAngle
          ball.vx = Math.sin(angle) * ball.speed
          ball.vy = -Math.cos(angle) * ball.speed
          if (hasSynergy(g, 'chrono')) ball.charged = Math.max(ball.charged ?? 0, 2.6)
          ball.stuck = false
          ball.caught = false
          ball.stuckOffset = 0
          ball.stuckTime = 0
          g.events.push({ type: 'launch', chrono: hasSynergy(g, 'chrono') || undefined })
        }
      }
      continue
    }
    if (g.over) continue
    ball.trail.push({ x: ball.x, y: ball.y })
    if (ball.trail.length > 10) ball.trail.shift()

    const dist = Math.hypot(ball.vx, ball.vy) * slow * dt
    const steps = clamp(Math.ceil(dist / STEP_PX), 1, MAX_STEPS)
    const sdt = (dt * slow) / steps
    let lost = false
    for (let s = 0; s < steps && !lost; s++) {
      const prevX = ball.x
      const prevY = ball.y
      if (g.planet) pull(g, ball, sdt)
      applySpin(ball, sdt)
      ball.x += ball.vx * sdt
      ball.y += ball.vy * sdt

      // Twin Warp Portals.
      if (g.portals && (ball.warpCd ?? 0) <= 0) {
        if (checkPortals(g, ball)) continue
      }

      // Angled Prism Mirrors.
      if (g.mirrors.length > 0 && (ball.mirrorCd ?? 0) <= 0) {
        if (checkMirrors(g, ball, prevX, prevY)) continue
      }

      // Patrolling Bumper-Pillars.
      if (g.bumpers.length > 0 && (ball.bumperCd ?? 0) <= 0) {
        if (checkBumpers(g, ball, prevX, prevY)) continue
      }

      // Walls and ceiling.
      if (ball.x - BALL_R < 0) {
        ball.x = BALL_R; ball.vx = Math.abs(ball.vx); ball.spin = (ball.spin ?? 0) * 0.45
        ensureVerticalSlope(ball)
        g.events.push({ type: 'wall', x: ball.x, y: ball.y })
      }
      if (ball.x + BALL_R > g.W) {
        ball.x = g.W - BALL_R; ball.vx = -Math.abs(ball.vx); ball.spin = (ball.spin ?? 0) * 0.45
        ensureVerticalSlope(ball)
        g.events.push({ type: 'wall', x: ball.x, y: ball.y })
      }
      if (ball.y - BALL_R < 0) {
        ball.y = BALL_R; ball.vy = Math.abs(ball.vy); ball.spin = (ball.spin ?? 0) * 0.45
        g.events.push({ type: 'wall', x: ball.x, y: ball.y })
      }

      // The shield line bounces once, then goes (with Aegis Turret synergy firing a free salvo!).
      if (g.shield && ball.vy > 0 && prevY + BALL_R <= shieldY && ball.y + BALL_R >= shieldY) {
        const aegis = hasSynergy(g, 'aegis')
        ball.y = shieldY - BALL_R
        ball.vy = -Math.abs(ball.vy)
        g.shield = false
        if (aegis) {
          addScore(g, 250)
          const half = p.w * 0.35
          g.bolts.push(
            { x: p.x - half, y: p.y, damage: 2, heavy: true },
            { x: p.x, y: p.y - 4, damage: 2, heavy: true },
            { x: p.x + half, y: p.y, damage: 2, heavy: true },
          )
        }
        g.events.push({ type: 'shield', x: ball.x, y: shieldY, aegis: aegis || undefined })
        continue
      }

      if (ball.y - BALL_R > g.H) { lost = true; break }

      // The paddle: a crossing of its top edge, so a fast ball cannot pass through it.
      if (
        p.visible && ball.vy > 0 &&
        prevY + BALL_R <= p.y && ball.y + BALL_R >= p.y &&
        Math.abs(ball.x - p.x) <= p.w / 2 + BALL_R
      ) {
        if (g.pulseTimer > 0) {
          parryBall(g, ball)
          continue
        }
        if (g.timers.catch > 0 && !g.demo) {
          ball.stuck = true
          ball.caught = true
          ball.stuckTime = 0
          ball.stuckOffset = clamp(ball.x - p.x, -p.w * 0.42, p.w * 0.42)
          ball.aimAngle = clamp((ball.stuckOffset / (p.w / 2)) * (Math.PI / 3), -1.05, 1.05)
          ball.vx = 0
          ball.vy = 0
          ball.spin = 0
          ball.y = p.y - BALL_R - 1
          g.events.push({ type: 'catch', x: ball.x, y: p.y })
          break
        }
        const rel = clamp((ball.x - p.x) / (p.w / 2), -1, 1)
        const angle = rel * (Math.PI / 3)
        ball.speed = Math.min(ball.speed * 1.02, MAX_SPEED)
        ball.vx = Math.sin(angle) * ball.speed
        ball.vy = -Math.cos(angle) * ball.speed
        ball.y = p.y - BALL_R
        const spin = clamp((p.vx / 650) * 0.85, -1, 1)
        ball.spin = Math.abs(spin) > 0.08 ? spin : 0
        g.combo = 0
        g.events.push({ type: 'paddle', x: ball.x, y: p.y, spin: ball.spin })
        if (Math.abs(ball.spin) >= 0.45) {
          g.events.push({ type: 'spin', x: ball.x, y: p.y, spin: ball.spin })
        }
        continue
      }

      // Boss collision (clean AABB separation handles moving boss sweeps).
      if (g.boss) {
        const bs = g.boss
        const bx0 = bs.x - bs.w / 2
        const by0 = bs.y - bs.h / 2
        const nx = clamp(ball.x, bx0, bx0 + bs.w)
        const ny = clamp(ball.y, by0, by0 + bs.h)
        const dx = ball.x - nx
        const dy = ball.y - ny
        if (dx * dx + dy * dy <= BALL_R * BALL_R) {
          pushOutOfBox(g, ball, bx0, by0, bs.w, bs.h, prevX, prevY)
          ensureVerticalSlope(ball)
          if ((ball.bossHitCd ?? 0) <= 0) {
            ball.bossHitCd = 0.06
            const dmg = isOverdriveBall(g, ball) ? 2 : 1
            checkBallTrickMedals(g, ball, nx, ny)
            hitBoss(g, nx, ny, dmg, isPlasmaBall(g, ball))
          }
          continue
        }
      }

      // Bricks: the first one the ball overlaps this step takes the hit.
      for (let j = 0; j < g.bricks.length; j++) {
        const b = g.bricks[j]!
        const nx = clamp(ball.x, b.x, b.x + b.w)
        const ny = clamp(ball.y, b.y, b.y + b.h)
        const dx = ball.x - nx
        const dy = ball.y - ny
        if (dx * dx + dy * dy > BALL_R * BALL_R) continue

        const plasma = isPlasmaBall(g, ball)
        const closedPulse = b.kind === 'pulse' && !isOpen(b, g.t)
        const dmg = isOverdriveBall(g, ball) ? 2 : 1
        const willDestroy = (!closedPulse || plasma) && b.hp <= dmg
        const pierce = plasma && willDestroy

        if (!pierce) {
          pushOutOfBox(g, ball, b.x, b.y, b.w, b.h, prevX, prevY)
          ball.spin = (ball.spin ?? 0) * 0.45
          ensureVerticalSlope(ball)
        }

        if (closedPulse && !plasma) {
          g.events.push({ type: 'solid', x: nx, y: ny })
        } else {
          hitBrick(g, j, nx, ny, dmg, ball, 0)
        }
        break
      }
    }
    if (lost) g.balls.splice(i, 1)
  }
}

function checkBumpers(g: Game, ball: Ball, prevX: number, prevY: number): boolean {
  for (const bm of g.bumpers) {
    const x0 = bm.x - bm.w / 2
    const y0 = bm.y - bm.h / 2
    const nx = clamp(ball.x, x0, x0 + bm.w)
    const ny = clamp(ball.y, y0, y0 + bm.h)
    const dx = ball.x - nx
    const dy = ball.y - ny
    if (dx * dx + dy * dy > BALL_R * BALL_R) continue

    pushOutOfBox(g, ball, x0, y0, bm.w, bm.h, prevX, prevY)
    ball.speed = Math.min(ball.speed * 1.04, MAX_SPEED)
    const sp = Math.hypot(ball.vx, ball.vy) || ball.speed
    ball.vx = (ball.vx / sp) * ball.speed
    ball.vy = (ball.vy / sp) * ball.speed
    ensureVerticalSlope(ball)
    ball.bumperCd = 0.08
    bm.flash = 1
    addScore(g, 50 * comboMultiplier(g.combo, g.feverTimer > 0))
    addFever(g, 4)
    g.events.push({ type: 'bumper', x: nx, y: ny })
    return true
  }
  return false
}

function checkMirrors(g: Game, ball: Ball, prevX: number, prevY: number): boolean {
  const s = Math.SQRT1_2
  for (const m of g.mirrors) {
    const half = m.len * 0.5
    // slope = 1 -> '/' (tx = +s, ty = -s); slope = -1 -> '\' (tx = +s, ty = +s)
    const tx = s
    const ty = m.slope === 1 ? -s : s
    const ax = m.x - tx * half
    const ay = m.y - ty * half
    const bx = m.x + tx * half
    const by = m.y + ty * half
    const vx = bx - ax
    const vy = by - ay
    const lenSq = vx * vx + vy * vy
    if (lenSq <= 0) continue

    const t = clamp(((ball.x - ax) * vx + (ball.y - ay) * vy) / lenSq, 0, 1)
    const cx = ax + t * vx
    const cy = ay + t * vy
    const d = Math.hypot(ball.x - cx, ball.y - cy)
    if (d > BALL_R + 3) continue

    // Pick normal facing the incoming side.
    let nx = -ty
    let ny = tx
    if ((prevX - cx) * nx + (prevY - cy) * ny < 0) {
      nx = -nx
      ny = -ny
    }
    ball.x = clamp(cx + nx * (BALL_R + 3.5), BALL_R, g.W - BALL_R)
    ball.y = clamp(cy + ny * (BALL_R + 3.5), BALL_R, g.H - BALL_R)

    const vn = ball.vx * nx + ball.vy * ny
    if (vn < 0) {
      ball.vx -= 2 * vn * nx
      ball.vy -= 2 * vn * ny
    }
    ball.speed = Math.min(ball.speed * 1.04, MAX_SPEED)
    const sp = Math.hypot(ball.vx, ball.vy) || ball.speed
    ball.vx = (ball.vx / sp) * ball.speed
    ball.vy = (ball.vy / sp) * ball.speed
    ensureVerticalSlope(ball)
    ball.mirrorCd = 0.09
    ball.charged = Math.max(ball.charged ?? 0, 1.0)
    m.flash = 1
    addScore(g, 80 * comboMultiplier(g.combo, g.feverTimer > 0))
    addFever(g, 6)
    g.events.push({ type: 'mirror', x: cx, y: cy })
    return true
  }
  return false
}

/**
 * Cleanly separate a ball from a box (including a patrolling boss, bumper, or
 * drifting brick that swept over it) along the crossed face or minimum axis.
 */
function pushOutOfBox(g: Game, ball: Ball, x0: number, y0: number, w: number, h: number, prevX: number, prevY: number) {
  const pad = BALL_R + 0.5
  if (prevX <= x0 - BALL_R) {
    ball.x = clamp(x0 - pad, BALL_R, g.W - BALL_R)
    ball.vx = -Math.abs(ball.vx || ball.speed * 0.5)
    return
  }
  if (prevX >= x0 + w + BALL_R) {
    ball.x = clamp(x0 + w + pad, BALL_R, g.W - BALL_R)
    ball.vx = Math.abs(ball.vx || ball.speed * 0.5)
    return
  }
  if (prevY <= y0 - BALL_R) {
    ball.y = Math.max(BALL_R, y0 - pad)
    ball.vy = -Math.abs(ball.vy || ball.speed * 0.5)
    return
  }
  if (prevY >= y0 + h + BALL_R) {
    ball.y = y0 + h + pad
    ball.vy = Math.abs(ball.vy || ball.speed * 0.5)
    return
  }
  const penL = (ball.x + BALL_R) - x0
  const penR = (x0 + w) - (ball.x - BALL_R)
  const penT = (ball.y + BALL_R) - y0
  const penB = (y0 + h) - (ball.y - BALL_R)
  const minPen = Math.min(penL, penR, penT, penB)
  if (minPen === penL) {
    ball.x = clamp(x0 - pad, BALL_R, g.W - BALL_R)
    ball.vx = -Math.abs(ball.vx || ball.speed * 0.5)
  } else if (minPen === penR) {
    ball.x = clamp(x0 + w + pad, BALL_R, g.W - BALL_R)
    ball.vx = Math.abs(ball.vx || ball.speed * 0.5)
  } else if (minPen === penT) {
    ball.y = Math.max(BALL_R, y0 - pad)
    ball.vy = -Math.abs(ball.vy || ball.speed * 0.5)
  } else {
    ball.y = y0 + h + pad
    ball.vy = Math.abs(ball.vy || ball.speed * 0.5)
  }
}

/** Keep the ball from getting trapped in a near-horizontal loop. */
function ensureVerticalSlope(ball: Ball) {
  if (Math.abs(ball.vy) < ball.speed * 0.18) {
    ball.vy = (ball.vy < 0 ? -1 : 1) * ball.speed * 0.18
    ball.vx = Math.sign(ball.vx || 1) * Math.sqrt(Math.max(0, ball.speed ** 2 - ball.vy ** 2))
  }
}

/** Magnus lateral curve from paddle spin, preserving the ball's exact speed. */
function applySpin(ball: Ball, sdt: number) {
  const spin = ball.spin ?? 0
  if (Math.abs(spin) < 0.02) return
  const sp = Math.hypot(ball.vx, ball.vy)
  if (sp <= 0) return
  const px = -ball.vy / sp
  const py = ball.vx / sp
  const f = spin * SPIN_ACCEL * sdt
  ball.vx += px * f
  ball.vy += py * f
  const nsp = Math.hypot(ball.vx, ball.vy)
  if (nsp > 0) {
    ball.vx = (ball.vx / nsp) * ball.speed
    ball.vy = (ball.vy / nsp) * ball.speed
  }
  ball.spin = spin * Math.max(0, 1 - 0.75 * sdt)
}

/** Twin Warp Portals teleport the ball across the field with a slingshot flare & Portal Snipe window. */
function checkPortals(g: Game, ball: Ball): boolean {
  const [a, b] = g.portals!
  for (const [entry, exit] of [[a, b], [b, a]] as const) {
    const d = Math.hypot(ball.x - entry.x, ball.y - entry.y)
    if (d > entry.r + BALL_R * 0.6) continue
    const sp = Math.hypot(ball.vx, ball.vy) || ball.speed
    const ux = ball.vx / sp
    const uy = ball.vy / sp
    ball.speed = Math.min(ball.speed * 1.06, MAX_SPEED)
    ball.vx = ux * ball.speed
    ball.vy = uy * ball.speed
    ball.x = clamp(exit.x + ux * (exit.r + BALL_R + 2), BALL_R, g.W - BALL_R)
    ball.y = clamp(exit.y + uy * (exit.r + BALL_R + 2), BALL_R, g.H - BALL_R)
    ball.warpCd = 0.45
    ball.recentPortal = 1.4
    ball.trail = []
    bumpCombo(g, 1)
    addFever(g, 10)
    g.events.push({ type: 'warp', x1: entry.x, y1: entry.y, x2: exit.x, y2: exit.y })
    return true
  }
  return false
}

/** Gravity from the planet bends the ball's course and keeps its speed. Close passes earn a slingshot! */
function pull(g: Game, ball: Ball, sdt: number) {
  const pl = g.planet!
  const dx = pl.x - ball.x
  const dy = pl.y - ball.y
  const d = Math.hypot(dx, dy)
  const reach = pl.r * 4
  if (d <= 0 || d >= reach) return
  const f = GRAVITY * (1 - d / reach) * sdt
  ball.vx += (dx / d) * f
  ball.vy += (dy / d) * f
  const sp = Math.hypot(ball.vx, ball.vy)
  if (sp > 0) {
    ball.vx = (ball.vx / sp) * ball.speed
    ball.vy = (ball.vy / sp) * ball.speed
  }
  // Close orbital slingshot bonus + Slingshot Kill medal window!
  if (d < pl.r * 2.1 && (ball.slingshotCd ?? 0) <= 0) {
    ball.slingshotCd = 1.4
    ball.charged = Math.max(ball.charged ?? 0, 1.4)
    ball.recentSlingshot = 1.5
    bumpCombo(g, 1)
    addFever(g, 12)
    const pts = 150 * comboMultiplier(g.combo, g.feverTimer > 0)
    addScore(g, pts)
    g.events.push({ type: 'slingshot', x: ball.x, y: ball.y, points: pts })
  }
}

/** A brick takes `damage` hits. Destroyed bricks score (scaled by combo + Fever), trigger medals, archetypes & drops. */
function hitBrick(g: Game, index: number, x: number, y: number, damage = 1, ball: Ball | null = null, chain = 0) {
  const b = g.bricks[index]
  if (!b) return
  b.hp -= damage
  b.flash = 1
  if (b.hp > 0) {
    g.events.push({ type: 'brick', x, y, color: b.color, hpLeft: b.hp })
    return
  }
  g.bricks.splice(index, 1)
  if (!g.demo) g.stats.bricksBroken++
  bumpCombo(g, 1)
  const mult = comboMultiplier(g.combo, g.feverTimer > 0)
  const points = b.points * mult
  addScore(g, points)
  addFever(g, 6 + Math.min(g.combo, 8) * 1.2)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  g.events.push({ type: 'break', x, y, color: b.color, kind: b.kind, points, combo: g.combo, mult })

  // Trick-shot medal checks on direct ball kills!
  if (chain === 0 && ball) {
    checkBallTrickMedals(g, ball, cx, cy)
  }

  // Solar Storm synergy (PLASMA + MULTI): splash 1 nearby brick on direct ball impact.
  if (chain === 0 && ball && hasSynergy(g, 'solar')) {
    const splashR = Math.max(b.w, b.h) * 1.15
    for (let k = g.bricks.length - 1; k >= 0; k--) {
      const nb = g.bricks[k]!
      if (Math.hypot(nb.x + nb.w / 2 - cx, nb.y + nb.h / 2 - cy) <= splashR) {
        hitBrick(g, k, nb.x + nb.w / 2, nb.y + nb.h / 2, 1, null, 1)
        break
      }
    }
  }

  // Brick archetype triggers!
  if (b.kind === 'nova') {
    const radius = Math.max(b.w * 1.45, 58)
    if (chain === 0) executeNovaBlast(g, cx, cy, radius, 0)
    else g.pendingBlasts.push({ kind: 'nova', x: cx, y: cy, row: b.row, radius, delay: CHAIN_DELAY, chain })
  } else if (b.kind === 'volt') {
    if (chain === 0) executeVoltArc(g, cx, cy, b.row, 0)
    else g.pendingBlasts.push({ kind: 'volt', x: cx, y: cy, row: b.row, radius: 0, delay: CHAIN_DELAY, chain })
  } else if (b.kind === 'prism') {
    const src = ball ?? g.balls.find(bb => !bb.stuck) ?? null
    let split = false
    if (src && g.balls.length < MAX_BALLS) {
      const sp = Math.hypot(src.vx, src.vy) || src.speed
      const base = Math.atan2(src.vy, src.vx)
      const delta = g.rng() < 0.5 ? 0.36 : -0.36
      const twin: Ball = {
        x: src.x,
        y: src.y,
        vx: Math.cos(base + delta) * sp,
        vy: Math.sin(base + delta) * sp,
        speed: src.speed,
        stuck: false,
        trail: [],
        spin: 0,
        charged: src.charged ?? 0,
        warpCd: 0.2,
        slingshotCd: 0,
        mirrorCd: 0,
        bumperCd: 0,
      }
      ensureVerticalSlope(twin)
      g.balls.push(twin)
      split = true
    } else if (src) {
      src.charged = Math.max(src.charged ?? 0, 3.0)
    }
    g.events.push({ type: 'prism', x: cx, y: cy, split })
  }

  // Drops: Vault bricks always drop a capsule; other bricks roll DROP_CHANCE.
  if (!g.demo && (b.kind === 'vault' || g.rng() < DROP_CHANCE)) {
    g.drops.push({ x: cx, y: cy, power: pickPower(g.rng) })
  }
}

export function pickPower(rng: Rng): PowerType {
  let roll = rng() * 100
  for (const p of POWER_TYPES) {
    roll -= POWER_WEIGHTS[p]
    if (roll < 0) return p
  }
  return 'multi'
}

export function applyPower(g: Game, power: PowerType, x: number, y: number) {
  if (power === 'expand') g.timers.expand = POWER_SECONDS.expand
  if (power === 'laser') { g.timers.laser = POWER_SECONDS.laser; g.laserCd = 0 }
  if (power === 'warp') g.timers.warp = POWER_SECONDS.warp
  if (power === 'catch') g.timers.catch = POWER_SECONDS.catch
  if (power === 'plasma') g.timers.plasma = POWER_SECONDS.plasma
  if (power === 'shield') g.shield = true
  if (power === 'life') g.lives = Math.min(MAX_LIVES, g.lives + 1)
  if (power === 'multi') {
    const moving = g.balls.filter(b => !b.stuck)
    if (moving.length === 0) {
      for (let k = 0; k < 2 && g.balls.length < MAX_BALLS; k++) g.balls.push(newBall(g))
    }
    for (const b of moving) {
      const speed = Math.hypot(b.vx, b.vy) || b.speed
      const base = Math.atan2(b.vy, b.vx)
      for (const d of [-0.4, 0.4]) {
        if (g.balls.length >= MAX_BALLS) break
        const spawned: Ball = {
          x: b.x,
          y: b.y,
          vx: Math.cos(base + d) * speed,
          vy: Math.sin(base + d) * speed,
          speed: b.speed,
          stuck: false,
          trail: [],
          spin: 0,
          charged: b.charged ?? 0,
          warpCd: 0,
          slingshotCd: 0,
          mirrorCd: 0,
          bumperCd: 0,
        }
        ensureVerticalSlope(spawned)
        g.balls.push(spawned)
      }
    }
  }
  g.events.push({ type: 'powerup', x, y, power })
  syncSynergies(g)
}

function loseBall(g: Game) {
  g.combo = 0
  g.events.push({ type: 'lost', x: g.paddle.x, y: g.paddle.y })
  if (g.demo) {
    g.balls = [newBall(g)]
    g.launchIn = 0.7
    return
  }
  g.lives--
  g.sectorLivesLost++
  g.timers = { expand: 0, laser: 0, warp: 0, catch: 0, plasma: 0 }
  g.laserCd = 0
  g.joltTimer = 0
  g.shield = false
  g.synergies = []
  if (g.feverTimer > 0) {
    g.feverTimer = 0
    g.events.push({ type: 'fever', active: false })
  }
  g.fever *= 0.5
  if (g.lives <= 0) {
    endRun(g, false)
    return
  }
  g.balls = [newBall(g)]
}

/** The run is over: the last life is gone, Escape hold quit it, or Monolith Rush was conquered! */
function endRun(g: Game, victory = false) {
  g.over = true
  g.victory = victory
  g.overAt = g.t
  g.combo = 0
  g.feverTimer = 0
  g.paddle.visible = false
  g.balls = []
  g.bolts = []
  g.drops = []
  g.hazards = []
  g.pendingBlasts = []
  g.timers = { expand: 0, laser: 0, warp: 0, catch: 0, plasma: 0 }
  g.synergies = []
  g.events.push({ type: 'gameover', x: g.paddle.x, y: g.paddle.y, victory: victory || undefined })
}

function clearBoard(g: Game) {
  if (g.demo) {
    buildBoard(g)
    g.balls = [newBall(g)]
    g.launchIn = DEMO_LAUNCH
    return
  }

  g.stats.sectorsCleared++
  if (g.sectorLivesLost === 0) {
    awardMedal(g, 'no_miss', g.W / 2, g.H * 0.44, Math.max(1, sectorFor(g.level).loop))
  }

  // Monolith Rush Victory after defeating all 3 Monolith bosses!
  if (g.mode === 'rush' && g.level >= RUSH_BOSSES.length) {
    const clearBonus = 3000
    const livesBonus = g.lives * 1000
    addScore(g, clearBonus + livesBonus)
    g.events.push({ type: 'rushvictory', bonus: clearBonus, livesBonus })
    endRun(g, true)
    return
  }

  g.level++
  g.combo = 0
  buildBoard(g)
  g.balls = [newBall(g)]
  g.drops = []
  g.bolts = []
  g.hazards = []
  g.pendingBlasts = []
  g.banner = 1.9
  g.events.push({ type: 'levelclear', level: g.level, sector: sectorFor(g.level) })
}
