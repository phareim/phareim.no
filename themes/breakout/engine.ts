/**
 * SPACE PADDLE — THE ODYSSEY: the rules. Pure: no DOM, no clock, no sound.
 * Time is the game's own `t` (seconds) and randomness the injected `rng`, so
 * a seed gives the same boards and drops every time (tests/breakout-engine.test.mjs).
 * Breakout.vue draws the state, turns the events into sound, hitstop and particles,
 * and reports score, lives, sector and HUD meters up to Landing.vue.
 *
 * Geometry is in CSS px. The ball moves in steps of at most STEP_PX, so at
 * top speed it cannot pass through a brick, the paddle or the boss between steps.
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
export const DEMO_LAUNCH = 1.2 // s before the attract ball is served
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

/** Chance that a destroyed ordinary brick drops a capsule. Vault bricks always drop one. */
export const DROP_CHANCE = 0.17

export type SectorId = 'sunset' | 'drift' | 'nebula' | 'gravity' | 'monolith'

export interface SectorInfo {
  index: number
  loop: number
  id: SectorId
  name: string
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

export function sectorFor(level: number): SectorInfo {
  const n = Math.max(1, Math.floor(level))
  const index = (n - 1) % SECTORS.length
  const loop = Math.floor((n - 1) / SECTORS.length) + 1
  const def = SECTORS[index]!
  return { index, loop, ...def }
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
  /** Remaining seconds of temporary supercharged Plasma state (from Parry / Slingshot / Chrono). */
  charged?: number
  /** Cooldown before entering another warp portal. */
  warpCd?: number
  /** Cooldown before triggering another planet gravity slingshot bonus. */
  slingshotCd?: number
  /** Tiny per-ball guard so a moving boss cannot score multi-hits on one sweep. */
  bossHitCd?: number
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

export interface Boss {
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
  summonCd: number
}

export interface Hazard {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  deflected: boolean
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
  | { type: 'brick'; x: number; y: number; color: string; hpLeft: number }
  | { type: 'break'; x: number; y: number; color: string; kind: BrickKind; points: number; combo: number; mult: number }
  | { type: 'nova'; x: number; y: number; radius: number; chain: number }
  | { type: 'volt'; x: number; y: number; row: number; chain: number }
  | { type: 'prism'; x: number; y: number; split: boolean }
  | { type: 'warp'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'slingshot'; x: number; y: number; points: number }
  | { type: 'powerup'; x: number; y: number; power: PowerType }
  | { type: 'synergy'; id: SynergyId; name: string; x: number; y: number }
  | { type: 'fever'; active: boolean }
  | { type: 'laser'; x: number; y: number; heavy?: boolean }
  | { type: 'bosshit'; x: number; y: number; dmg: number; wing: boolean; hp: number; maxHp: number }
  | { type: 'bosstelegraph'; x: number; y: number }
  | { type: 'bossphase'; phase: 2 | 3; x: number; y: number }
  | { type: 'bossdefeat'; x: number; y: number; bonus: number }
  | { type: 'jolt'; x: number; y: number }
  | { type: 'lost'; x: number; y: number }
  | { type: 'gameover'; x: number; y: number }
  | { type: 'levelclear'; level: number; sector: SectorInfo }
  | { type: 'death' }

export interface Game {
  W: number
  H: number
  bandBottom: number
  rng: Rng
  t: number
  /** Attract mode: the game plays itself, lives do not run out, nothing scores. */
  demo: boolean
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
  /** Attract mode: seconds until the stuck ball is served. */
  launchIn: number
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

// ---------------------------------------------------------------- boards

/**
 * What level `n` brings. Rows add up from 5 to 9; the layout cycles through
 * five Odyssey sectors: Sunset Horizon, Chrome Drift, Pulse Nebula (twin warp
 * portals), Gravity Well (ringed planet), and Solar Monolith (boss anomaly).
 */
export function boardSpec(n: number) {
  const sector = sectorFor(n)
  return {
    rows: Math.min(5 + Math.floor((n - 1) / 2), 9),
    pattern: (n - 1) % 5,
    drifting: n >= 2,
    pulses: n >= 3,
    planet: n >= 4 && n % 2 === 0,
    portals: n >= 3 && sector.id === 'nebula',
    boss: n % 5 === 0,
    sector,
  }
}

function cellPresent(pattern: number, r: number, c: number, cols: number, rows: number): boolean {
  const mid = (cols - 1) / 2
  switch (pattern) {
    case 1: return (r + c) % 2 === 0 // checker
    case 2: return Math.abs(c - mid) <= (cols * (1 - r / (rows + 1))) / 2 // pyramid
    case 3: return c % 4 !== 3 || r % 3 === 0 // columns
    case 4: return (Math.abs(c - mid) + r) % 3 !== 2 // chevrons
    default: return true // full wall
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
  for (const b of g.bricks) {
    b.baseX = geo.margin + b.col * (geo.bw + geo.gap)
    b.y = geo.top + b.row * (geo.bh + geo.gap)
    b.w = geo.bw
    b.h = geo.bh
    b.amp = b.amp > 0 ? (geo.bw + geo.gap) * 0.9 : 0
    b.x = b.baseX + b.amp * Math.sin(g.t * 0.8 + b.phase)
  }
  if (g.planet) {
    g.planet.x = g.W * g.planet.fx
    g.planet.y = g.H * 0.6
  }
  if (g.portals) {
    for (const pt of g.portals) {
      pt.x = g.W * pt.fx
      pt.y = g.H * pt.fy
    }
  }
  if (g.boss) {
    g.boss.w = Math.min(144, Math.max(96, g.W * 0.34))
    g.boss.y = geo.top + 34
    const half = g.boss.w / 2 + 12
    g.boss.x = clamp(g.boss.x, half, Math.max(half, g.W - half))
  }
}

function makeBoss(g: Game, loop: number): Boss {
  const geo = geometry(g.W, g.H, g.cols)
  const w = Math.min(144, Math.max(96, g.W * 0.34))
  const maxHp = 18 + (loop - 1) * 8
  return {
    x: g.W / 2,
    y: geo.top + 34,
    w,
    h: 34,
    vx: 115 + (loop - 1) * 22,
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

function buildBossBoard(g: Game, spec: ReturnType<typeof boardSpec>) {
  const bricks: Brick[] = []
  const mid = (g.cols - 1) / 2
  // Guard formation sits below the Solar Monolith and its HP bar (rows 4..6) with flanking Nova & Volt pylons.
  const startRow = 4
  const endRow = Math.min(6, spec.rows - 1)
  for (let r = startRow; r <= endRow; r++) {
    for (let c = 0; c < g.cols; c++) {
      const dist = Math.abs(c - mid)
      // Leave a central strike lane on the bottom guard row so skilled players can snipe the Core.
      if (r === endRow && dist < 0.75) continue
      let kind: BrickKind = 'crystal'
      let hp = 1
      if (r === startRow && (c === 1 || c === g.cols - 2)) {
        kind = 'nova'
      } else if (r === startRow + 1 && (c === 0 || c === g.cols - 1)) {
        kind = 'volt'
      } else if (r === startRow && Math.abs(dist - 1) < 0.6) {
        kind = 'stone'
        hp = 2
      } else if (r === endRow && (c === 1 || c === g.cols - 2)) {
        kind = 'prism'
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
        amp: 0,
        phase: g.rng() * Math.PI * 2,
        flash: 0,
        color: brickColor(kind, r),
      })
    }
  }
  g.bricks = bricks
  g.boss = makeBoss(g, spec.sector.loop)
  g.hazards = []
}

function buildBoard(g: Game) {
  const spec = boardSpec(g.level)
  g.pendingBlasts = []
  g.hazards = []
  g.boss = null
  g.portals = null

  if (spec.boss) {
    buildBossBoard(g, spec)
    g.planet = spec.planet
      ? { fx: 0.5, x: 0, y: 0, r: 22 + Math.min(g.level, 8) * 2 }
      : null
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

      // Guarantee signature chain-reaction focal points on Sector 1 so the first screen pops.
      if (g.level === 1 && r === 2 && (c === 1 || c === g.cols - 2)) {
        kind = 'nova'
        hp = 1
      } else if (g.level === 1 && r === 3 && c === midCol) {
        kind = 'prism'
        hp = 1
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
  g.planet = spec.planet
    ? { fx: spec.portals ? 0.5 : 0.3 + 0.4 * g.rng(), x: 0, y: 0, r: 24 + Math.min(g.level, 8) * 2 }
    : null
  g.portals = spec.portals
    ? [
        { fx: 0.2, fy: 0.56, x: 0, y: 0, r: 17, color: '#2ff3ff' },
        { fx: 0.8, fy: 0.56, x: 0, y: 0, r: 17, color: '#ff2fa0' },
      ]
    : null
  layoutBricks(g)
}

// ---------------------------------------------------------------- lifecycle

function newGame(W: number, H: number, bandBottom: number, rng: Rng): Game {
  const baseW = Math.min(120, Math.max(72, W * 0.24))
  return {
    W, H, bandBottom, rng,
    t: 0,
    demo: true,
    cols: colsFor(W),
    paddle: { x: W / 2, y: paddleY(H, bandBottom), w: baseW, baseW, h: PADDLE_H, vx: 0, prevX: W / 2, visible: true },
    balls: [],
    bricks: [],
    bolts: [],
    drops: [],
    planet: null,
    portals: null,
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
  return {
    x: g.paddle.x,
    y: g.paddle.y - BALL_R - 1,
    vx: 0,
    vy: 0,
    speed: ballSpeed(g.level),
    stuck: true,
    trail: [],
    spin: 0,
    charged: 0,
    warpCd: 0,
    slingshotCd: 0,
    stuckOffset: 0,
    stuckTime: 0,
    aimAngle: 0,
    caught: false,
  }
}

/** Clears everything a run owns. The clock `t` keeps running. */
function resetRun(g: Game) {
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
  g.banner = 0
  g.paddle.visible = true
  g.paddle.x = g.W / 2
  g.paddle.prevX = g.W / 2
  g.paddle.vx = 0
  g.cols = colsFor(g.W)
  g.level = 1
  buildBoard(g)
  g.balls = [newBall(g)]
}

/** A new run: score 0, three lives, level 1 (Sector 1 — Sunset Horizon). */
export function startRun(g: Game) {
  resetRun(g)
  g.demo = false
  g.score = 0
  g.lives = LIVES
  g.launchIn = 0
  g.banner = 1.6
}

/** Attract mode behind the start card: the game plays itself. */
export function startDemo(g: Game) {
  resetRun(g)
  g.demo = true
  g.lives = LIVES
  g.launchIn = DEMO_LAUNCH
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
  for (const hz of g.hazards) {
    if (hz.deflected) continue
    if (hz.y >= p.y - 46 && hz.y <= p.y + p.h + 10 && Math.abs(hz.x - p.x) <= p.w * 0.65 + hz.r) {
      hz.deflected = true
      hz.vx = (hz.x - p.x) * 1.4
      hz.vy = -680
      addFever(g, 14)
      bumpCombo(g, 1)
      g.events.push({ type: 'parry', x: hz.x, y: hz.y, kind: 'hazard' })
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

function parryBall(g: Game, ball: Ball) {
  const p = g.paddle
  const rel = clamp((ball.x - p.x) / (p.w / 2), -1, 1)
  const angle = rel * (Math.PI / 3)
  ball.speed = Math.min(ball.speed * 1.05, MAX_SPEED)
  ball.vx = Math.sin(angle) * ball.speed
  ball.vy = -Math.cos(angle) * ball.speed
  ball.y = Math.min(ball.y, p.y - BALL_R)
  ball.charged = Math.max(ball.charged ?? 0, 2.2)
  ball.spin = clamp((p.vx / 600) * 0.85, -1, 1)
  bumpCombo(g, 2)
  addFever(g, 18)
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

/** The run ends now, the way a lost last life ends it (the Escape hold). */
export function quitRun(g: Game) {
  if (g.demo || g.over) return
  g.lives = 0
  endRun(g)
}

// ---------------------------------------------------------------- combo & fever

function bumpCombo(g: Game, amount = 1) {
  g.combo += amount
  if (g.combo > g.maxCombo) g.maxCombo = g.combo
}

function addFever(g: Game, amount: number) {
  if (g.demo || g.over) return
  if (g.feverTimer > 0) {
    // Extend active fever slightly on chains, capped at full duration.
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

// ---------------------------------------------------------------- the step

export function stepGame(g: Game, dtIn: number, input: Input = {}): void {
  const dt = clamp(dtIn, 0, 0.05)
  g.t += dt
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

  // Paddle: width from expand + jolt, movement, and horizontal velocity for ball spin.
  const baseScaled = g.timers.expand > 0 ? g.paddle.baseW * EXPAND_SCALE : g.paddle.baseW
  g.paddle.w = g.joltTimer > 0 ? baseScaled * 0.8 : baseScaled
  const prevPaddleX = g.paddle.prevX
  if (g.demo) {
    g.paddle.x += (autopilotX(g) - g.paddle.x) * Math.min(1, dt * 6)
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

/** Bolts check the whole segment they cover this step, so they cannot skip a brick, hazard, or boss. */
function stepBolts(g: Game, dt: number) {
  for (let i = g.bolts.length - 1; i >= 0; i--) {
    const bolt = g.bolts[i]!
    const prevY = bolt.y
    const dmg = bolt.damage ?? 1
    bolt.y -= BOLT_SPEED * dt
    let spent = bolt.y < -10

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

    // Bolts can damage the Solar Monolith boss.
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
        // Heavy Twin-Beam bolts pierce 1-HP bricks; stop on chain bricks since blasts mutate the brick list.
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

  // Collect affected indices first (reverse order so splicing stays valid).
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

// ---------------------------------------------------------------- boss anomaly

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

  // Telegraph & fire plasma shard hazards.
  if (bs.telegraph > 0) {
    bs.telegraph -= dt
    if (bs.telegraph <= 0) {
      const count = bs.phase
      const baseSpeed = 230 + bs.phase * 25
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
  } else {
    bs.attackCd -= dt
    if (bs.attackCd <= 0 && !g.demo) {
      bs.telegraph = 0.65
      g.events.push({ type: 'bosstelegraph', x: bs.x, y: bs.y })
    }
  }

  // If all guard bricks are cleared, occasionally summon fresh flanking Nova/Crystal pylons!
  if (g.bricks.length === 0) {
    bs.summonCd -= dt
    if (bs.summonCd <= 0) {
      bs.summonCd = 8.5
      summonBossPylons(g)
    }
  }
}

function summonBossPylons(g: Game) {
  const spec = boardSpec(g.level)
  const row = 5
  const cols = [1, g.cols - 2].filter(c => c >= 0 && c < g.cols)
  for (const col of cols) {
    if (g.bricks.some(b => b.row === row && b.col === col)) continue
    const kind: BrickKind = g.rng() < 0.6 ? 'nova' : 'crystal'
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
      points: brickPoints(kind, spec.rows, row, 1),
      amp: 0,
      phase: g.rng() * Math.PI * 2,
      flash: 1,
      color: brickColor(kind, row),
    })
  }
  layoutBricks(g)
}

function hitBoss(g: Game, x: number, y: number, dmg: number, bypassWings = false) {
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
  } else {
    bs.hp = Math.max(0, bs.hp - dmg)
  }
  bs.flash = 1
  bumpCombo(g, 1)
  addFever(g, wing ? 5 : 10)
  addScore(g, (wing ? 60 : 140) * dmg * comboMultiplier(g.combo, g.feverTimer > 0))
  g.events.push({ type: 'bosshit', x, y, dmg, wing, hp: bs.hp, maxHp: bs.maxHp })

  // Check phase transitions.
  const ratio = bs.hp / bs.maxHp
  if (bs.hp > 0 && bs.phase === 1 && ratio <= 0.6) {
    bs.phase = 2
    g.events.push({ type: 'bossphase', phase: 2, x: bs.x, y: bs.y })
    summonBossPylons(g)
  } else if (bs.hp > 0 && bs.phase === 2 && ratio <= 0.3) {
    bs.phase = 3
    g.events.push({ type: 'bossphase', phase: 3, x: bs.x, y: bs.y })
    summonBossPylons(g)
  }

  if (bs.hp <= 0) defeatBoss(g)
}

function defeatBoss(g: Game) {
  const bs = g.boss
  if (!bs) return
  const loop = sectorFor(g.level).loop
  const bonus = 2000 * loop
  addScore(g, bonus)
  if (!g.demo && g.lives < MAX_LIVES) g.lives++
  g.events.push({ type: 'bossdefeat', x: bs.x, y: bs.y, bonus })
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

    // Deflected hazard orb strikes the Boss Core for 3 massive damage!
    if (hz.deflected && g.boss) {
      const bs = g.boss
      if (
        hz.x + hz.r >= bs.x - bs.w / 2 && hz.x - hz.r <= bs.x + bs.w / 2 &&
        hz.y - hz.r <= bs.y + bs.h / 2 && hz.y + hz.r >= bs.y - bs.h / 2
      ) {
        g.hazards.splice(i, 1)
        hitBoss(g, hz.x, bs.y, 3, true)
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
        // Caught inside active Kinetic Pulse! Deflect it back.
        g.hazards.push({ x: hz.x, y: p.y - hz.r - 2, vx: (hz.x - p.x) * 1.4, vy: -680, r: hz.r, deflected: true })
        addFever(g, 14)
        g.events.push({ type: 'parry', x: hz.x, y: p.y, kind: 'hazard' })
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
    if ((ball.bossHitCd ?? 0) > 0) ball.bossHitCd = Math.max(0, (ball.bossHitCd ?? 0) - dt)

    if (ball.stuck) {
      const off = clamp(ball.stuckOffset ?? 0, -p.w * 0.42, p.w * 0.42)
      ball.x = p.x + off
      ball.y = p.y - BALL_R - 1
      if (ball.caught) {
        ball.stuckTime = (ball.stuckTime ?? 0) + dt
        // Gentle aim adjustment from paddle movement + subtle sweep.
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
          // Mag-Catch sticks the ball and preserves combo!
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

      // Solar Monolith Boss collision (clean AABB separation handles moving boss sweeps).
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

/**
 * Cleanly separate a ball from a box (including a patrolling boss or drifting
 * brick that swept over it) along the crossed face or minimum penetration axis.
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
  // Swept over by a moving box: eject along minimum penetration axis with outward velocity.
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
  // Perpendicular to velocity: positive spin curves rightward while climbing.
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

/** Twin Warp Portals teleport the ball across the field with a slight slingshot flare. */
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
  // Close orbital slingshot bonus!
  if (d < pl.r * 2.1 && (ball.slingshotCd ?? 0) <= 0) {
    ball.slingshotCd = 1.4
    ball.charged = Math.max(ball.charged ?? 0, 1.4)
    bumpCombo(g, 1)
    addFever(g, 12)
    const pts = 150 * comboMultiplier(g.combo, g.feverTimer > 0)
    addScore(g, pts)
    g.events.push({ type: 'slingshot', x: ball.x, y: ball.y, points: pts })
  }
}

/** A brick takes `damage` hits. Destroyed bricks score (scaled by combo + Fever), trigger archetypes & drops. */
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
  bumpCombo(g, 1)
  const mult = comboMultiplier(g.combo, g.feverTimer > 0)
  const points = b.points * mult
  addScore(g, points)
  addFever(g, 6 + Math.min(g.combo, 8) * 1.2)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  g.events.push({ type: 'break', x, y, color: b.color, kind: b.kind, points, combo: g.combo, mult })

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
    g.launchIn = 0.9
    return
  }
  g.lives--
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
    endRun(g)
    return
  }
  g.balls = [newBall(g)]
}

/** The run is over: the last life is gone or the Escape hold quit it. */
function endRun(g: Game) {
  g.over = true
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
  g.events.push({ type: 'gameover', x: g.paddle.x, y: g.paddle.y })
}

function clearBoard(g: Game) {
  if (g.demo) {
    buildBoard(g)
    g.balls = [newBall(g)]
    g.launchIn = DEMO_LAUNCH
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
