/**
 * SPACE INVADERS (Neon Coast Edition): pure game simulation.
 *
 * No DOM, no canvas, no audio, no wall-clock calls. Time advances via `dt`
 * (seconds) and randomness through an injected `rng`, so every wave, diver,
 * splitter, boss pattern, scorch crater, power-up, and combo streak is
 * deterministic and unit-testable in Node (`tests/invaders-engine.test.mjs`).
 *
 * Geometry stays in CSS pixels so touch/mouse coordinates map 1:1; the pixel
 * stage (`Invaders.vue` + `pixel.ts`) converts to logical pixels on draw.
 */

export type Rng = () => number

/** Small deterministic seeded PRNG (mulberry32). */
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

// ---------------------------------------------------------------- constants

export const ROWS = 5
export const LIVES = 3
export const MAX_LIVES = 4
export const EXTRA_AT = 2500
export const BUNKER_GW = 22
export const BUNKER_GH = 16
export const WEAPON_DURATION = 10
export const COMBO_WINDOW = 2.2
export const FEVER_THRESHOLD = 100
export const FEVER_DURATION = 6.5
export const FEVER_MAX_EXT = 2.5
export const BOSS_EVERY = 4
export const WAVE_PAUSE_DUR = 1.4
export const BUNKER_REVEAL_DUR = 0.8
export const FORM_REVEAL_DUR = 0.9

export type InvaderRole = 'squid' | 'crab' | 'octopus' | 'diver' | 'shielded' | 'splitter'
export type WeaponKind = 'pierce' | 'blast' | 'spread' | 'rapid'
export type PickupKind = WeaponKind | 'repair'
export type BombStyle = 'zigzag' | 'plunger' | 'rolling' | 'plasma'
export type BossState = 'enter' | 'patrol' | 'charge' | 'beam' | 'overheat' | 'dying'

export const PICKUP_LABELS: Record<PickupKind, { code: string; name: string; color: string }> = {
  pierce: { code: 'P', name: 'RAIL', color: '#2ff3ff' },
  blast: { code: 'B', name: 'BLAST', color: '#ff8a3d' },
  spread: { code: 'S', name: 'SPREAD', color: '#ff2fa0' },
  rapid: { code: 'R', name: 'RAPID', color: '#b6ff4a' },
  repair: { code: '+', name: 'REPAIR', color: '#3fd8b0' },
}

export const WAVE_NAMES = [
  'FIRST CONTACT',
  'SHIELD WALL',
  'MITOSIS SWARM',
  'DREADNOUGHT',
  'NEON STORM',
  'HUNTER SQUAD',
  'HYPER MITOSIS',
  'APEX DREADNOUGHT',
] as const

export function waveTitle(wave: number): string {
  if (isBossWave(wave)) {
    const tier = Math.floor(wave / BOSS_EVERY)
    return tier === 1 ? 'DREADNOUGHT' : `DREADNOUGHT MK ${tier}`
  }
  const idx = (wave - 1) % WAVE_NAMES.length
  return WAVE_NAMES[idx] ?? `WAVE ${wave}`
}

export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % BOSS_EVERY === 0
}

/** 1978 classic bitmaps (hitbox dimensions match rows[0].length * px). */
export const SQUID_A = [
  '...XX...',
  '..XXXX..',
  '.XXXXXX.',
  'XX.XX.XX',
  'XXXXXXXX',
  '..X..X..',
  '.X.XX.X.',
  'X.X..X.X',
] as const
export const SQUID_B = [
  '...XX...',
  '..XXXX..',
  '.XXXXXX.',
  'XX.XX.XX',
  'XXXXXXXX',
  '.X.XX.X.',
  'X......X',
  '.X....X.',
] as const
export const CRAB_A = [
  '..X.....X..',
  '...X...X...',
  '..XXXXXXX..',
  '.XX.XXX.XX.',
  'XXXXXXXXXXX',
  'X.XXXXXXX.X',
  'X.X.....X.X',
  '...XX.XX...',
] as const
export const CRAB_B = [
  '..X.....X..',
  '.X.X...X.X.',
  'X.XXXXXXX.X',
  'XXX.XXX.XXX',
  'XXXXXXXXXXX',
  '.XXXXXXXXX.',
  '..X.....X..',
  '.X.......X.',
] as const
export const OCTO_A = [
  '....XXXX....',
  '.XXXXXXXXXX.',
  'XXXXXXXXXXXX',
  'XX.XX.XX.XX.',
  'XXXXXXXXXXXX',
  '...XX..XX...',
  '..XXXXXXXX..',
  '.XX......XX.',
] as const
export const OCTO_B = [
  '....XXXX....',
  '.XXXXXXXXXX.',
  'XXXXXXXXXXXX',
  'XX.XX.XX.XX.',
  'XXXXXXXXXXXX',
  '..XXX..XXX..',
  '.XX..XX..XX.',
  '..XX....XX..',
] as const
export const SPLITTER_A = [
  '..XX...XX..',
  '.XXXXXXXXX.',
  'XX.XX.XX.XX',
  'XXXXXXXXXXX',
  '.XXXX.XXXX.',
  '..XX...XX..',
  '.X..X.X..X.',
  'X.........X',
] as const
export const SPLITTER_B = [
  '.XX.....XX.',
  '..XXXXXXX..',
  'XX.XX.XX.XX',
  'XXXXXXXXXXX',
  '.XXXX.XXXX.',
  '.X..X.X..X.',
  '..X.....X..',
  '.X.......X.',
] as const
export const MITE_A = [
  '..XXX..',
  '.XXXXX.',
  'XX.X.XX',
  'XXXXXXX',
  '.X...X.',
  'X.....X',
] as const
export const MITE_B = [
  '..XXX..',
  '.XXXXX.',
  'XX.X.XX',
  'XXXXXXX',
  '..X.X..',
  '.X...X.',
] as const
export const CANNON = [
  '......X......',
  '.....XXX.....',
  '....XXXXX....',
  '...XXXXXXX...',
  '.XXXXXXXXXXX.',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
  'XXXXXXXXXXXXX',
] as const
export const UFO_SPRITE = [
  '.....XXXXXX.....',
  '...XXXXXXXXXX...',
  '..XXXXXXXXXXXX..',
  '.XX.XX.XX.XX.XX.',
  'XXXXXXXXXXXXXXXX',
  '..XXX..XX..XXX..',
  '...X........X...',
] as const
export const COMMAND_SPRITE = [
  '.......XXXXXXXX.......',
  '....XXXXXXXXXXXXXX....',
  '..XXXXXXXXXXXXXXXXXX..',
  '.XX.XX.XXXXXXXX.XX.XX.',
  'XXXXXXXXXXXXXXXXXXXXXX',
  '.XXXX..XXXXXXXX..XXXX.',
  '...XX....XXXX....XX...',
  '....X............X....',
] as const

export function spriteRowsForRole(role: InvaderRole, frame: number): readonly string[] {
  if (role === 'squid' || role === 'diver') return frame ? SQUID_B : SQUID_A
  if (role === 'splitter') return frame ? SPLITTER_B : SPLITTER_A
  if (role === 'crab' || role === 'shielded') return frame ? CRAB_B : CRAB_A
  return frame ? OCTO_B : OCTO_A
}

export function roleBaseScore(role: InvaderRole): number {
  switch (role) {
    case 'diver': return 40
    case 'squid': return 30
    case 'splitter': return 35
    case 'shielded': return 30
    case 'crab': return 20
    case 'octopus': return 10
  }
}

// ---------------------------------------------------------------- types

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Invader {
  id: number
  row: number
  col: number
  role: InvaderRole
  hp: number
  maxHp: number
  shield: number
  points: number
  hitFlash: number
  diving: boolean
}

export interface Diver {
  id: number
  row: number
  col: number
  role: InvaderRole
  startX: number
  startY: number
  targetX: number
  peakY: number
  x: number
  y: number
  t: number
  dur: number
  fired: boolean
  points: number
  /** Slight tilt (-1..1) for drawing. */
  bank: number
}

export interface Mite {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  phase: number
  age: number
}

export interface PlayerBolt {
  id: number
  volleyId: number
  x: number
  y: number
  vx: number
  vy: number
  weapon: WeaponKind | null
  fever: boolean
  hitIds: Set<number>
  trail: { x: number; y: number }[]
}

export interface Bomb {
  id: number
  style: BombStyle
  x: number
  baseX: number
  y: number
  vx: number
  vy: number
  t: number
  frame: number
  trail: { x: number; y: number }[]
}

export interface Pickup {
  id: number
  x: number
  y: number
  kind: PickupKind
  bob: number
}

export interface Saucer {
  kind: 'ufo' | 'command'
  x: number
  y: number
  dir: number
  v: number
  hp: number
  maxHp: number
  hitFlash: number
  firedVolley: boolean
}

export interface BossTurret {
  id: number
  side: -1 | 1
  hp: number
  maxHp: number
  hitFlash: number
}

export interface Boss {
  tier: number
  x: number
  y: number
  targetY: number
  w: number
  h: number
  vx: number
  coreId: number
  coreHp: number
  coreMaxHp: number
  coreFlash: number
  turrets: [BossTurret, BossTurret]
  state: BossState
  stateT: number
  phase: 1 | 2
  beamX: number
  beamActive: boolean
  beamTick: number
  fireAcc: number
  deathPops: number
}

export interface Bunker {
  x: number
  y: number
  w: number
  h: number
  cell: number
  gw: number
  gh: number
  grid: Uint8Array
  template: Uint8Array
  charred: Uint8Array
  scorch: Float32Array
  hasScorch: boolean
  scorchAcc: number
  repairWave: number
  dirty: boolean
  pix?: HTMLCanvasElement | null
}

export interface RailBeam {
  x: number
  y0: number
  y1: number
  t: number
  dur: number
  color: string
}

export interface InputState {
  left: boolean
  right: boolean
  fire: boolean
  /** Direct X steering target from touch (null when using keyboard). */
  touchX: number | null
}

export type GameEvent =
  | { type: 'step'; stepCount: number; wave: number; aliveFrac: number; fever: boolean }
  | { type: 'shoot'; x: number; y: number; weapon: WeaponKind | null; fever: boolean }
  | { type: 'kill'; x: number; y: number; role: InvaderRole; rows: readonly string[]; rx: number; ry: number; points: number; streak: number; fever: boolean; diveBonus?: boolean; sniped?: boolean }
  | { type: 'shieldHit'; x: number; y: number; broken: boolean }
  | { type: 'diverWarn'; x: number; y: number }
  | { type: 'splitterPop'; x: number; y: number; vaporized: boolean }
  | { type: 'miteKill'; x: number; y: number; points: number; streak: number }
  | { type: 'blast'; x: number; y: number; radius: number }
  | { type: 'bunkerHit'; bi: number; x: number; y: number; fromPlayer: boolean }
  | { type: 'bunkerRepair'; fortified: boolean }
  | { type: 'bomb'; x: number; y: number; style: BombStyle }
  | { type: 'bombShot'; x: number; y: number }
  | { type: 'pickup'; x: number; y: number; kind: PickupKind }
  | { type: 'saucerSpawn'; kind: 'ufo' | 'command' }
  | { type: 'saucerHit'; x: number; y: number; kind: 'ufo' | 'command'; killed: boolean; points: number }
  | { type: 'feverStart' }
  | { type: 'extraLife'; x: number; y: number }
  | { type: 'cannonHit'; x: number; y: number; fatal: boolean }
  | { type: 'waveClear'; wave: number; isBoss: boolean }
  | { type: 'waveStart'; wave: number; title: string; isBoss: boolean }
  | { type: 'bossWarn'; tier: number }
  | { type: 'bossCharge'; x: number; y: number }
  | { type: 'bossBeam'; x: number }
  | { type: 'bossHit'; x: number; y: number; part: 'core' | 'turret'; crit: boolean; destroyed: boolean; points: number }
  | { type: 'bossExplosion'; x: number; y: number; final: boolean }
  | { type: 'bossBeat'; phase: 1 | 2; charge: boolean }
  | { type: 'popup'; x: number; y: number; text: string; color: string }
  | { type: 'over' }
  | { type: 'death' }

export interface Game {
  rng: Rng
  SW: number
  SH: number
  band: number
  px: number
  stageK: number | null
  margin: number
  cellW: number
  cellH: number
  formW: number
  formH: number

  started: boolean
  over: boolean
  paused: boolean
  t: number
  score: number
  wave: number
  lives: number
  extraAwarded: boolean
  maxStreak: number
  bossesDefeated: number
  shotsFired: number

  // Formation
  cols: number
  grid: (Invader | null)[][]
  aliveCount: number
  totalCount: number
  fx: number
  fy: number
  marchDir: number
  marchFrame: number
  stepAcc: number
  stepCount: number

  // Active specials
  diverTelegraph: { row: number; col: number; t: number } | null
  diverCooldown: number
  divers: Diver[]
  mites: Mite[]
  boss: Boss | null
  bossBeatAcc: number

  // Cannon
  cannonX: number
  cannonY: number
  cannonVX: number
  prevCannonX: number
  invulnUntil: number
  dying: number
  deathAt: number
  deathEmitted: boolean
  recoil: number
  fireCooldown: number

  // Projectiles & pickups
  shots: PlayerBolt[]
  railBeams: RailBeam[]
  weapon: WeaponKind | null
  weaponTime: number
  pickups: Pickup[]
  pickupKills: number
  pickupSerial: number
  bombs: Bomb[]
  bombAcc: number
  volleyHits: Map<number, number>
  nextId: number

  // Bunkers & saucer
  bunkers: Bunker[]
  saucer: Saucer | null
  saucerTimer: number
  saucerSerial: number

  // Combo & Fever Overdrive
  streak: number
  mult: number
  lastKillT: number
  comboTimer: number
  feverGauge: number
  feverTime: number
  feverExtUsed: number

  // Transitions & juice
  hitstop: number
  wavePause: number
  waveBannerT: number
  waveBannerText: string
  bunkerRevealT: number
  formRevealT: number
  demoCooldown: number
  overLockT: number

  events: GameEvent[]
}

// ---------------------------------------------------------------- layout & geometry

export function stageMinW(sw: number): number {
  return sw < 600 ? 104 : 240
}

export function colsForWidth(sw: number): number {
  return sw >= 900 ? 11 : sw >= 600 ? 8 : 5
}

export function bunkerTopFor(sw: number, sh: number, band: number, cannonY: number): number {
  const h = sh - band
  return h < 500 ? cannonY - 66 : sw < 600 ? cannonY - 74 : h * 0.865 - (h * 0.95 - cannonY)
}

export function cannonYFor(sw: number, sh: number, band: number): number {
  const h = sh - band
  return h < 500 ? h - 60 : sw < 600 ? h - 100 : Math.min(h * 0.95, band ? h - 44 : h)
}

export function bunkerTop(g: Game): number {
  return bunkerTopFor(g.SW, g.SH, g.band, g.cannonY)
}

export function groundLine(g: Game): number {
  return bunkerTop(g) + g.px * 5
}

export function cannonSpeed(g: Game): number {
  const base = Math.max(350, g.SW * 0.46)
  return g.feverTime > 0 ? base * 1.18 : base
}

export function clampCannon(g: Game, x: number): number {
  const inset = Math.max(24, (CANNON[0].length * g.px) / 2 + 2)
  return clamp(x, inset, Math.max(inset, g.SW - inset))
}

export function cannonRect(g: Game): Rect {
  const w = CANNON[0].length * g.px
  const h = CANNON.length * g.px
  return { x: g.cannonX - w / 2, y: g.cannonY - h / 2, w, h }
}

export function invaderRect(g: Game, r: number, c: number): Rect {
  const inv = g.grid[r]?.[c]
  const rows = inv ? spriteRowsForRole(inv.role, 0) : (r === 0 ? SQUID_A : r <= 2 ? CRAB_A : OCTO_A)
  const w = rows[0].length * g.px
  const h = rows.length * g.px
  const x = g.fx + c * g.cellW + (g.cellW - w) / 2
  const y = g.fy + r * g.cellH + (g.cellH - h) / 2
  return { x, y, w, h }
}

export function layoutGeometry(g: Game): void {
  g.margin = Math.max(12, g.SW * 0.04)
  g.cannonY = cannonYFor(g.SW, g.SH, g.band)
  const bt = bunkerTop(g)
  const widthScale = Math.floor((g.SW * (g.SW < 600 ? 0.8 : 0.7)) / (g.cols * 14))
  const heightScale = Math.floor((bt - g.SH * 0.085) / ((ROWS + 1.5) * 11))
  g.px = g.stageK ?? clamp(Math.min(widthScale, heightScale), 2, 5)
  g.cellW = 14 * g.px
  g.cellH = 11 * g.px
  g.formW = g.cols * g.cellW
  g.formH = ROWS * g.cellH
  g.fx = clamp(g.fx || (g.SW - g.formW) / 2, g.margin, Math.max(g.margin, g.SW - g.margin - g.formW))
  g.fy = Math.max(0, Math.min(g.fy || g.SH * 0.085, bt - g.formH - g.cellH))
  g.cannonX = clampCannon(g, g.cannonX || g.SW / 2)
  g.prevCannonX = g.cannonX
}

// ---------------------------------------------------------------- bunkers

function buildBunkerTemplate(): Uint8Array {
  const grid = new Uint8Array(BUNKER_GW * BUNKER_GH)
  for (let gy = 0; gy < BUNKER_GH; gy++) {
    for (let gx = 0; gx < BUNKER_GW; gx++) {
      let solid = true
      if (gx + gy < 2 || (BUNKER_GW - 1 - gx) + gy < 2) solid = false
      const dx = gx - (BUNKER_GW - 1) / 2
      const archW = BUNKER_GW * 0.22 * (0.4 + 0.6 * (gy / BUNKER_GH))
      if (gy > BUNKER_GH * 0.45 && Math.abs(dx) < archW) solid = false
      grid[gy * BUNKER_GW + gx] = solid ? 1 : 0
    }
  }
  return grid
}

export function resetBunkers(g: Game): void {
  const n = g.SW < 600 ? 3 : 4
  const bp = g.px
  const bw = BUNKER_GW * bp
  const bh = BUNKER_GH * bp
  const gap = bw * 0.9
  const totalW = n * bw + (n - 1) * gap
  let x = (g.SW - totalW) / 2
  const y = Math.round(bunkerTop(g) / g.px) * g.px
  const tmpl = buildBunkerTemplate()
  g.bunkers = []
  for (let i = 0; i < n; i++) {
    g.bunkers.push({
      x: Math.round(x / g.px) * g.px,
      y,
      w: bw,
      h: bh,
      cell: bp,
      gw: BUNKER_GW,
      gh: BUNKER_GH,
      grid: new Uint8Array(tmpl),
      template: new Uint8Array(tmpl),
      charred: new Uint8Array(BUNKER_GW * BUNKER_GH),
      scorch: new Float32Array(BUNKER_GW * BUNKER_GH),
      hasScorch: false,
      scorchAcc: 0,
      repairWave: 0,
      dirty: true,
      pix: null,
    })
    x += bw + gap
  }
}

export function resizeGame(g: Game, sw: number, sh: number, stageK: number | null, band = 0): void {
  const oldBunkers = g.bunkers
  const prevCols = g.cols
  g.SW = sw
  g.SH = sh
  g.stageK = stageK
  g.band = band
  g.cols = colsForWidth(sw)
  layoutGeometry(g)
  resetBunkers(g)
  for (let i = 0; i < Math.min(oldBunkers.length, g.bunkers.length); i++) {
    const o = oldBunkers[i]!
    const nb = g.bunkers[i]!
    if (o.gw !== nb.gw || o.gh !== nb.gh) continue
    for (let k = 0; k < o.grid.length; k++) {
      nb.grid[k] = o.grid[k]!
      nb.charred[k] = o.charred[k]!
      nb.scorch[k] = o.scorch[k]!
    }
    nb.hasScorch = o.hasScorch
  }
  if (prevCols && prevCols !== g.cols && !g.boss) {
    buildWave(g)
  }
  if (g.saucer) g.saucer.y = Math.max(26, g.SH * 0.055)
  if (g.boss) {
    g.boss.w = Math.min(g.SW * 0.62, 46 * g.px)
    g.boss.h = Math.round(g.boss.w * 0.4)
    g.boss.targetY = Math.max(50, g.SH * 0.14)
    g.boss.x = clamp(g.boss.x, g.margin + g.boss.w / 2, g.SW - g.margin - g.boss.w / 2)
  }
}

export function bunkerIntegrity(g: Game): number {
  let total = 0
  let live = 0
  for (const b of g.bunkers) {
    for (let k = 0; k < b.template.length; k++) {
      if (b.template[k]) {
        total++
        if (b.grid[k]) live++
      }
    }
  }
  return total > 0 ? live / total : 1
}

export function eraseBunkerRect(b: Bunker, x: number, y: number, w: number, h: number): void {
  if (x + w < b.x || x > b.x + b.w || y + h < b.y || y > b.y + b.h) return
  const gx0 = clamp(Math.floor((x - b.x) / b.cell), 0, b.gw - 1)
  const gx1 = clamp(Math.floor((x + w - b.x) / b.cell), 0, b.gw - 1)
  const gy0 = clamp(Math.floor((y - b.y) / b.cell), 0, b.gh - 1)
  const gy1 = clamp(Math.floor((y + h - b.y) / b.cell), 0, b.gh - 1)
  let touched = false
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const k = gy * b.gw + gx
      if (b.grid[k]) {
        b.grid[k] = 0
        b.scorch[k] = 0
        b.charred[k] = 0
        touched = true
      }
    }
  }
  if (touched) {
    // Scorch immediate surviving rim around eroded swath.
    const rx0 = Math.max(0, gx0 - 1)
    const rx1 = Math.min(b.gw - 1, gx1 + 1)
    const ry0 = Math.max(0, gy0 - 1)
    const ry1 = Math.min(b.gh - 1, gy1 + 1)
    for (let gy = ry0; gy <= ry1; gy++) {
      for (let gx = rx0; gx <= rx1; gx++) {
        const k = gy * b.gw + gx
        if (b.grid[k]) {
          b.charred[k] = 1
          b.scorch[k] = Math.max(b.scorch[k]!, 0.75)
          b.hasScorch = true
        }
      }
    }
    b.dirty = true
  }
}

export function splatBunker(g: Game, b: Bunker, sx: number, sy: number, radius: number): void {
  const ccx = (sx - b.x) / b.cell
  const ccy = (sy - b.y) / b.cell
  let touched = false
  for (let gy = 0; gy < b.gh; gy++) {
    for (let gx = 0; gx < b.gw; gx++) {
      const k = gy * b.gw + gx
      if (!b.grid[k]) continue
      const d = Math.hypot(gx - ccx, gy - ccy)
      if (d < radius * (0.72 + g.rng() * 0.56)) {
        b.grid[k] = 0
        b.scorch[k] = 0
        b.charred[k] = 0
        touched = true
      } else if (d < radius + 1.85) {
        b.charred[k] = 1
        const heat = clamp(1 - (d - radius * 0.75) / 2.2, 0.35, 1)
        b.scorch[k] = Math.max(b.scorch[k]!, heat)
        b.hasScorch = true
        touched = true
      }
    }
  }
  if (touched) b.dirty = true
}

export function hitBunkerAt(g: Game, sx: number, sy: number, radius: number, fromPlayer: boolean): boolean {
  for (let i = 0; i < g.bunkers.length; i++) {
    const b = g.bunkers[i]!
    if (sx < b.x || sx > b.x + b.w || sy < b.y || sy > b.y + b.h) continue
    const gx = clamp(Math.floor((sx - b.x) / b.cell), 0, b.gw - 1)
    const gy = clamp(Math.floor((sy - b.y) / b.cell), 0, b.gh - 1)
    if (b.grid[gy * b.gw + gx]) {
      splatBunker(g, b, sx, sy, radius)
      g.events.push({ type: 'bunkerHit', bi: i, x: sx, y: sy, fromPlayer })
      return true
    }
  }
  return false
}

export function hitBunkerSegment(
  g: Game,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  fromPlayer: boolean,
): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0)
  const steps = Math.max(1, Math.ceil(dist / 2))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    if (hitBunkerAt(g, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, fromPlayer)) return true
  }
  return false
}

export function repairBunkers(g: Game, fraction = 0.58): boolean {
  const integrity = bunkerIntegrity(g)
  const fortified = integrity >= 0.99
  if (!fortified) {
    for (const b of g.bunkers) {
      // Collect missing template cells bottom-up so repairs rebuild structurally.
      const missing: number[] = []
      for (let gy = b.gh - 1; gy >= 0; gy--) {
        for (let gx = 0; gx < b.gw; gx++) {
          const k = gy * b.gw + gx
          if (b.template[k] && !b.grid[k]) missing.push(k)
        }
      }
      const toRestore = Math.ceil(missing.length * fraction)
      for (let i = 0; i < toRestore; i++) {
        const k = missing[i]!
        b.grid[k] = 1
        b.charred[k] = 0
        b.scorch[k] = 0
      }
      // Also clean charred rims on remaining bricks.
      for (let k = 0; k < b.charred.length; k++) {
        if (b.grid[k] && b.charred[k]) b.charred[k] = 0
      }
      b.repairWave = 1
      b.dirty = true
    }
  } else {
    for (const b of g.bunkers) {
      b.repairWave = 1
      b.dirty = true
    }
    addScore(g, 250)
  }
  g.events.push({ type: 'bunkerRepair', fortified })
  g.events.push({
    type: 'popup',
    x: g.cannonX,
    y: g.cannonY - 38,
    text: fortified ? 'FORTIFIED +250' : 'BUNKERS REPAIRED',
    color: '#3fd8b0',
  })
  return fortified
}

function updateBunkerScorch(g: Game, dt: number): void {
  for (const b of g.bunkers) {
    if (b.repairWave > 0) {
      b.repairWave = Math.max(0, b.repairWave - dt * 1.45)
    }
    if (!b.hasScorch) continue
    let any = false
    for (let k = 0; k < b.scorch.length; k++) {
      const s = b.scorch[k]!
      if (s > 0) {
        const ns = Math.max(0, s - dt * 0.72)
        b.scorch[k] = ns
        if (ns > 0.02) any = true
        else b.scorch[k] = 0
      }
    }
    b.hasScorch = any
    b.scorchAcc += dt
    if (!any || b.scorchAcc >= 0.08) {
      b.scorchAcc = 0
      b.dirty = true
    }
  }
}

// ---------------------------------------------------------------- creation & wave setup

export function createGame(opts: {
  SW?: number
  SH?: number
  stageK?: number | null
  band?: number
  rng?: Rng
} = {}): Game {
  const SW = opts.SW ?? 375
  const SH = opts.SH ?? 667
  const g: Game = {
    rng: opts.rng ?? mulberry32(0x1978c0a5),
    SW,
    SH,
    band: opts.band ?? 0,
    px: 4,
    stageK: opts.stageK ?? null,
    margin: 24,
    cellW: 40,
    cellH: 32,
    formW: 400,
    formH: 160,

    started: false,
    over: false,
    paused: false,
    t: 0,
    score: 0,
    wave: 1,
    lives: LIVES,
    extraAwarded: false,
    maxStreak: 0,
    bossesDefeated: 0,
    shotsFired: 0,

    cols: colsForWidth(SW),
    grid: [],
    aliveCount: 0,
    totalCount: 1,
    fx: 0,
    fy: 0,
    marchDir: 1,
    marchFrame: 0,
    stepAcc: 0,
    stepCount: 0,

    diverTelegraph: null,
    diverCooldown: 6,
    divers: [],
    mites: [],
    boss: null,
    bossBeatAcc: 0,

    cannonX: SW / 2,
    cannonY: 0,
    cannonVX: 0,
    prevCannonX: SW / 2,
    invulnUntil: 0,
    dying: 0,
    deathAt: 0,
    deathEmitted: false,
    recoil: 0,
    fireCooldown: 0,

    shots: [],
    railBeams: [],
    weapon: null,
    weaponTime: 0,
    pickups: [],
    pickupKills: 0,
    pickupSerial: 0,
    bombs: [],
    bombAcc: 1,
    volleyHits: new Map(),
    nextId: 1,

    bunkers: [],
    saucer: null,
    saucerTimer: 16,
    saucerSerial: 0,

    streak: 0,
    mult: 1,
    lastKillT: -10,
    comboTimer: 0,
    feverGauge: 0,
    feverTime: 0,
    feverExtUsed: 0,

    hitstop: 0,
    wavePause: 0,
    waveBannerT: 0,
    waveBannerText: '',
    bunkerRevealT: 0,
    formRevealT: 0,
    demoCooldown: 0,
    overLockT: 0,

    events: [],
  }
  layoutGeometry(g)
  buildWave(g)
  resetBunkers(g)
  return g
}

function roleForSlot(wave: number, r: number, c: number, cols: number): InvaderRole {
  const center = Math.floor(cols / 2)
  const isFlank = c === 0 || c === cols - 1
  const isMidFlank = cols >= 8 ? (c === 1 || c === cols - 2) : isFlank
  if (r === 0) {
    if (wave === 1) return c === center ? 'diver' : 'squid'
    if (wave === 2) return (c === center || isMidFlank) ? 'diver' : 'squid'
    // Wave 3+: alternating divers along the top row
    return (c % 2 === 0 || c === center) ? 'diver' : 'squid'
  }
  if (r === 1) {
    if (wave === 1) return isFlank ? 'shielded' : 'crab'
    if (wave === 2) return (isFlank || c === center) ? 'shielded' : 'crab'
    return (c % 2 === 0) ? 'shielded' : 'crab'
  }
  if (r === 2) {
    if (wave >= 3) {
      if (wave === 3) return (c === center || isMidFlank) ? 'splitter' : 'crab'
      return (c % 2 === 1 || c === center) ? 'splitter' : 'crab'
    }
    return 'crab'
  }
  // Rows 3 & 4: classic 1-HP vanguard octopuses (wave 5+ puts a couple splitters on row 3 flanks)
  if (r === 3 && wave >= 5 && isFlank) return 'splitter'
  return 'octopus'
}

function spawnBoss(g: Game): void {
  const tier = Math.max(1, Math.floor(g.wave / BOSS_EVERY))
  const w = Math.min(g.SW * 0.62, 46 * g.px)
  const h = Math.round(w * 0.4)
  const turretMax = 4 + tier * 2
  const coreMax = 14 + tier * 6
  const targetY = Math.max(50, g.SH * 0.14)
  g.boss = {
    tier,
    x: g.SW / 2,
    y: -h - 8,
    targetY,
    w,
    h,
    vx: Math.max(68, g.SW * 0.14) * (1 + (tier - 1) * 0.15),
    coreId: g.nextId++,
    coreHp: coreMax,
    coreMaxHp: coreMax,
    coreFlash: 0,
    turrets: [
      { id: g.nextId++, side: -1, hp: turretMax, maxHp: turretMax, hitFlash: 0 },
      { id: g.nextId++, side: 1, hp: turretMax, maxHp: turretMax, hitFlash: 0 },
    ],
    state: 'enter',
    stateT: 1.1,
    phase: 1,
    beamX: g.SW / 2,
    beamActive: false,
    beamTick: 0,
    fireAcc: 1.0,
    deathPops: 0,
  }
  g.grid = Array.from({ length: ROWS }, () => Array.from({ length: g.cols }, () => null))
  g.aliveCount = 0
  g.totalCount = 1
  g.bossBeatAcc = 0
  g.events.push({ type: 'bossWarn', tier })
}

export function buildWave(g: Game): void {
  g.cols = colsForWidth(g.SW)
  g.diverTelegraph = null
  g.divers = []
  g.mites = []
  g.boss = null
  g.marchDir = 1
  g.marchFrame = 0
  g.stepAcc = 0
  g.stepCount = 0
  layoutGeometry(g)

  if (g.started && isBossWave(g.wave)) {
    spawnBoss(g)
  } else {
    g.grid = []
    let count = 0
    for (let r = 0; r < ROWS; r++) {
      const row: (Invader | null)[] = []
      for (let c = 0; c < g.cols; c++) {
        const role = g.started ? roleForSlot(g.wave, r, c, g.cols) : (r === 0 ? 'squid' : r <= 2 ? 'crab' : 'octopus')
        const shield = role === 'shielded' ? 1 : 0
        row.push({
          id: g.nextId++,
          row: r,
          col: c,
          role,
          hp: 1,
          maxHp: 1,
          shield,
          points: roleBaseScore(role),
          hitFlash: 0,
          diving: false,
        })
        count++
      }
      g.grid.push(row)
    }
    g.aliveCount = count
    g.totalCount = count
    const bt = bunkerTop(g)
    const maxExtra = Math.max(0, Math.floor((bt - g.cellH * 1.5 - g.formH - g.SH * 0.085) / g.cellH))
    const extra = Math.min(Math.max(0, g.wave - 1 - Math.floor((g.wave - 1) / BOSS_EVERY)), maxExtra, 4)
    g.fy = g.SH * 0.085 + extra * g.cellH
    g.fx = (g.SW - g.formW) / 2
    g.diverCooldown = g.wave === 1 ? 7.5 : Math.max(3.2, 6.2 - g.wave * 0.45)
  }

  if (g.started) {
    const title = waveTitle(g.wave)
    g.waveBannerText = isBossWave(g.wave) ? `WARNING · ${title}` : `WAVE ${g.wave} · ${title}`
    g.waveBannerT = isBossWave(g.wave) ? 2.4 : 1.9
    g.events.push({ type: 'waveStart', wave: g.wave, title, isBoss: isBossWave(g.wave) })
  }
}

export function resetWeapons(g: Game): void {
  g.weapon = null
  g.weaponTime = 0
  g.pickups = []
  g.pickupKills = 0
  g.pickupSerial = 0
}

function resetRunState(g: Game, started: boolean): void {
  g.started = started
  g.over = false
  g.paused = false
  g.t = 0
  g.score = 0
  g.wave = 1
  g.lives = LIVES
  g.extraAwarded = false
  g.maxStreak = 0
  g.bossesDefeated = 0
  g.shotsFired = 0
  g.dying = 0
  g.deathAt = 0
  g.deathEmitted = false
  g.invulnUntil = 0
  g.recoil = 0
  g.fireCooldown = 0
  g.shots = []
  g.railBeams = []
  g.bombs = []
  g.bombAcc = 1
  g.volleyHits.clear()
  g.saucer = null
  g.saucerTimer = started ? 14 + g.rng() * 10 : 4
  g.saucerSerial = 0
  g.streak = 0
  g.mult = 1
  g.lastKillT = -10
  g.comboTimer = 0
  g.feverGauge = 0
  g.feverTime = 0
  g.feverExtUsed = 0
  g.hitstop = 0
  g.wavePause = 0
  g.waveBannerT = 0
  g.waveBannerText = ''
  g.bunkerRevealT = 0
  g.formRevealT = 0
  g.demoCooldown = 0
  g.overLockT = 0
  g.events = []
  resetWeapons(g)
  buildWave(g)
  resetBunkers(g)
  g.cannonX = clampCannon(g, g.SW / 2)
  g.prevCannonX = g.cannonX
}

export function startDemo(g: Game): void {
  resetRunState(g, false)
}

export function startRun(g: Game): void {
  resetRunState(g, true)
}

export function quitRun(g: Game): void {
  if (!g.started || g.over) return
  g.paused = false
  g.lives = 0
  g.dying = 0
  g.shots = []
  g.bombs = []
  g.divers = []
  g.mites = []
  g.over = true
  g.deathAt = g.t
  g.overLockT = 0.45
  g.events.push({ type: 'cannonHit', x: g.cannonX, y: g.cannonY, fatal: true })
  g.events.push({ type: 'over' })
}

// ---------------------------------------------------------------- scoring, combo & fever

function computeMult(streak: number, fever: boolean): number {
  if (fever) return streak >= 14 ? 8 : 6
  if (streak >= 6) return 4
  if (streak >= 3) return 3
  if (streak >= 1) return 2
  return 1
}

export function addScore(g: Game, delta: number): void {
  if (!g.started || delta <= 0) return
  g.score += Math.round(delta)
  if (g.score >= EXTRA_AT && !g.extraAwarded) {
    g.extraAwarded = true
    if (g.lives < MAX_LIVES) g.lives++
    g.events.push({ type: 'extraLife', x: g.cannonX, y: g.cannonY - 56 })
    g.events.push({ type: 'popup', x: g.cannonX, y: g.cannonY - 56, text: 'EXTRA ▲', color: '#ffd23f' })
  }
}

function registerKillCombo(g: Game, basePoints: number, feverCharge: number): number {
  const gap = g.t - g.lastKillT
  g.streak = gap <= COMBO_WINDOW ? g.streak + 1 : 0
  if (g.streak > g.maxStreak) g.maxStreak = g.streak
  g.lastKillT = g.t
  g.comboTimer = COMBO_WINDOW

  if (g.started) {
    if (g.feverTime > 0) {
      if (g.feverExtUsed < FEVER_MAX_EXT) {
        const ext = Math.min(0.35, FEVER_MAX_EXT - g.feverExtUsed)
        g.feverTime += ext
        g.feverExtUsed += ext
      }
    } else {
      g.feverGauge = Math.min(FEVER_THRESHOLD, g.feverGauge + feverCharge)
      if (g.feverGauge >= FEVER_THRESHOLD) {
        g.feverGauge = FEVER_THRESHOLD
        g.feverTime = FEVER_DURATION
        g.feverExtUsed = 0
        g.events.push({ type: 'feverStart' })
        g.events.push({ type: 'popup', x: g.cannonX, y: g.cannonY - 46, text: 'FEVER OVERDRIVE!', color: '#ffd23f' })
      }
    }
  }

  g.mult = computeMult(g.streak, g.feverTime > 0)
  const awarded = basePoints * g.mult
  addScore(g, awarded)
  return awarded
}

function breakCombo(g: Game, penaltyGauge = 25): void {
  g.streak = 0
  g.comboTimer = 0
  if (g.feverTime <= 0) {
    g.mult = 1
    g.feverGauge = Math.max(0, g.feverGauge - penaltyGauge)
  } else {
    g.mult = 6
  }
}

// ---------------------------------------------------------------- formation & divers

export function stepIntervalMs(g: Game): number {
  const frac = g.aliveCount / Math.max(1, g.totalCount)
  const base = 42 + 520 * Math.pow(Math.max(0, frac), 1.2)
  const waveAccel = 1 + Math.min(0.35, (g.wave - 1) * 0.05)
  let speed = g.started ? base / (1.15 * waveAccel) : base * 1.9
  if (g.feverTime > 0) speed /= 1.12
  return Math.max(36, speed)
}

export function lowestInColumn(g: Game, c: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    const inv = g.grid[r]?.[c]
    if (inv && !inv.diving) return r
  }
  return -1
}

export function invaderBottom(g: Game): number {
  let bottom = 0
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < g.cols; c++) {
      const inv = g.grid[r]?.[c]
      if (!inv || inv.diving) continue
      const rc = invaderRect(g, r, c)
      if (rc.y + rc.h > bottom) bottom = rc.y + rc.h
    }
  }
  return bottom
}

function eatBunkers(g: Game): void {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < g.cols; c++) {
      const inv = g.grid[r]?.[c]
      if (!inv || inv.diving) continue
      const rc = invaderRect(g, r, c)
      for (const b of g.bunkers) eraseBunkerRect(b, rc.x, rc.y, rc.w, rc.h)
    }
  }
}

function checkInvasion(g: Game): void {
  if (g.over || g.dying > 0 || g.boss) return
  if (invaderBottom(g) < g.cannonY - 4 * g.px) return
  if (!g.started) {
    buildWave(g)
    g.bombs = []
    g.shots = []
    return
  }
  g.over = true
  g.deathAt = g.t
  g.overLockT = 0.45
  g.events.push({ type: 'cannonHit', x: g.cannonX, y: g.cannonY, fatal: true })
  g.events.push({ type: 'over' })
}

export function doStep(g: Game): void {
  if (g.boss || g.aliveCount <= 0) return
  g.marchFrame ^= 1
  g.stepCount++
  const dx = Math.max(2, Math.round(g.cellW * 0.16))
  const dy = Math.max(4, Math.round(g.cellH * 0.7))

  let liveMin = Infinity
  let liveMax = -Infinity
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < g.cols; c++) {
      const inv = g.grid[r]?.[c]
      if (!inv || inv.diving) continue
      const rc = invaderRect(g, r, c)
      if (rc.x < liveMin) liveMin = rc.x
      if (rc.x + rc.w > liveMax) liveMax = rc.x + rc.w
    }
  }

  const nx = g.fx + g.marchDir * dx
  if (Number.isFinite(liveMin)) {
    const minOff = liveMin - g.fx
    const maxOff = liveMax - g.fx
    if (g.marchDir > 0 && nx + maxOff > g.SW - g.margin) {
      g.fy += dy
      g.marchDir = -1
      g.fx = g.SW - g.margin - maxOff
    } else if (g.marchDir < 0 && nx + minOff < g.margin) {
      g.fy += dy
      g.marchDir = 1
      g.fx = g.margin - minOff
    } else {
      g.fx = nx
    }
  }

  g.events.push({
    type: 'step',
    stepCount: g.stepCount,
    wave: g.wave,
    aliveFrac: g.aliveCount / Math.max(1, g.totalCount),
    fever: g.feverTime > 0,
  })
  eatBunkers(g)
  checkInvasion(g)
}

function updateDivers(g: Game, dt: number): void {
  if (!g.started || g.boss) return
  const maxDivers = g.wave >= 3 ? 2 : 1
  // Telegraph countdown -> launch dive
  if (g.diverTelegraph) {
    g.diverTelegraph.t -= dt
    const inv = g.grid[g.diverTelegraph.row]?.[g.diverTelegraph.col]
    if (!inv || inv.diving) {
      g.diverTelegraph = null
    } else if (g.diverTelegraph.t <= 0) {
      const rc = invaderRect(g, inv.row, inv.col)
      inv.diving = true
      const peakY = Math.min(bunkerTop(g) - 2 * g.px, g.cannonY - 11 * g.px)
      g.divers.push({
        id: inv.id,
        row: inv.row,
        col: inv.col,
        role: inv.role,
        startX: rc.x + rc.w / 2,
        startY: rc.y + rc.h / 2,
        targetX: clamp(g.cannonX + (g.rng() - 0.5) * 60, g.margin + 20, g.SW - g.margin - 20),
        peakY,
        x: rc.x + rc.w / 2,
        y: rc.y + rc.h / 2,
        t: 0,
        dur: Math.max(1.9, 2.5 - g.wave * 0.08),
        fired: false,
        points: inv.points,
        bank: 0,
      })
      g.diverTelegraph = null
    }
  } else if (g.divers.length < maxDivers) {
    g.diverCooldown -= dt
    const readyByAttrition = g.wave > 1 || g.aliveCount <= Math.ceil(g.totalCount * 0.8)
    if (g.diverCooldown <= 0 && readyByAttrition) {
      const candidates: Invader[] = []
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < g.cols; c++) {
          const inv = g.grid[r]?.[c]
          if (inv && inv.role === 'diver' && !inv.diving) candidates.push(inv)
        }
      }
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(g.rng() * candidates.length)]!
        const rc = invaderRect(g, pick.row, pick.col)
        g.diverTelegraph = { row: pick.row, col: pick.col, t: 0.55 }
        g.events.push({ type: 'diverWarn', x: rc.x + rc.w / 2, y: rc.y + rc.h / 2 })
        g.diverCooldown = Math.max(2.6, 5.4 - g.wave * 0.35) + g.rng() * 1.6
      } else {
        g.diverCooldown = 3
      }
    }
  }

  // Advance active divers along smooth swoop curve
  const cr = cannonRect(g)
  for (let i = g.divers.length - 1; i >= 0; i--) {
    const d = g.divers[i]!
    const prevX = d.x
    d.t += dt / d.dur
    if (d.t >= 1) {
      const home = g.grid[d.row]?.[d.col]
      if (home) home.diving = false
      g.divers.splice(i, 1)
      continue
    }
    const homeRc = invaderRect(g, d.row, d.col)
    const homeX = homeRc.x + homeRc.w / 2
    const homeY = homeRc.y + homeRc.h / 2
    // Swoop down on first half, bank wide and return to live formation slot on second half.
    const u = d.t
    const s = Math.sin(u * Math.PI)
    const lateral = Math.sin(u * Math.PI * 2) * Math.min(54, g.SW * 0.14)
    const anchorX = d.startX * (1 - u) + homeX * u
    d.x = clamp(anchorX + (d.targetX - anchorX) * s + lateral * (1 - s * 0.4), g.margin + 12, g.SW - g.margin - 12)
    const anchorY = d.startY * (1 - u) + homeY * u
    d.y = anchorY + (d.peakY - anchorY) * Math.pow(s, 0.85)
    d.bank = clamp((d.x - prevX) / Math.max(1, dt * 160), -1, 1)

    // Aimed plasma bolt near dive apex.
    if (!d.fired && u >= 0.42) {
      d.fired = true
      const dx = g.cannonX - d.x
      const dy = Math.max(40, g.cannonY - d.y)
      const mag = Math.hypot(dx, dy) || 1
      const spd = bombSpeed(g) * 1.15
      g.bombs.push({
        id: g.nextId++,
        style: 'plasma',
        x: d.x,
        baseX: d.x,
        y: d.y + 4 * g.px,
        vx: (dx / mag) * spd * 0.55,
        vy: Math.max(spd * 0.85, (dy / mag) * spd),
        t: 0,
        frame: 0,
        trail: [],
      })
      g.events.push({ type: 'bomb', x: d.x, y: d.y, style: 'plasma' })
    }

    // Bunker graze
    hitBunkerAt(g, d.x, d.y + 3 * g.px, 2.2, false)

    // Cannon collision
    const hw = 4 * g.px
    const hh = 4 * g.px
    if (
      g.t >= g.invulnUntil &&
      g.dying <= 0 &&
      d.x + hw > cr.x &&
      d.x - hw < cr.x + cr.w &&
      d.y + hh > cr.y &&
      d.y - hh < cr.y + cr.h
    ) {
      // Kill diver on collision too
      const inv = g.grid[d.row]?.[d.col]
      if (inv) {
        g.grid[d.row]![d.col] = null
        g.aliveCount = Math.max(0, g.aliveCount - 1)
      }
      g.divers.splice(i, 1)
      onCannonHit(g)
      return
    }
  }
}

function updateMites(g: Game, dt: number): void {
  const cr = cannonRect(g)
  for (let i = g.mites.length - 1; i >= 0; i--) {
    const m = g.mites[i]!
    m.age += dt
    const prevX = m.x
    const prevY = m.y
    // Quick outward hop then brisk sinusoidal drop
    m.vy = Math.min(135 + g.wave * 8, m.vy + 290 * dt)
    m.vx *= Math.pow(0.28, dt)
    const weave = Math.cos(m.age * 7.5 + m.phase) * 70
    m.x += (m.vx + weave) * dt
    m.y += m.vy * dt
    if (m.x < g.margin + 8) { m.x = g.margin + 8; m.vx = Math.abs(m.vx) }
    if (m.x > g.SW - g.margin - 8) { m.x = g.SW - g.margin - 8; m.vx = -Math.abs(m.vx) }

    if (hitBunkerSegment(g, prevX, prevY, m.x, m.y, 2.2, false)) {
      g.mites.splice(i, 1)
      checkWaveClear(g)
      continue
    }

    if (
      g.t >= g.invulnUntil &&
      g.dying <= 0 &&
      m.x + 3 * g.px > cr.x &&
      m.x - 3 * g.px < cr.x + cr.w &&
      m.y + 3 * g.px >= cr.y &&
      prevY - 3 * g.px <= cr.y + cr.h
    ) {
      g.mites.splice(i, 1)
      onCannonHit(g)
      return
    }

    if (m.y > g.SH + 20) {
      g.mites.splice(i, 1)
      checkWaveClear(g)
    }
  }
}

// ---------------------------------------------------------------- boss (Neon Dreadnought)

export function bossTurretRect(g: Game, b: Boss, side: -1 | 1): Rect {
  const tw = Math.max(18, 10 * g.px)
  const th = Math.max(14, 7 * g.px)
  const cx = b.x + side * b.w * 0.36
  const cy = b.y + b.h * 0.64
  return { x: cx - tw / 2, y: cy - th / 2, w: tw, h: th }
}

export function bossCoreRect(g: Game, b: Boss): Rect {
  const cw = Math.max(24, 16 * g.px)
  const ch = Math.max(18, 11 * g.px)
  return { x: b.x - cw / 2, y: b.y + b.h * 0.5 - ch / 2, w: cw, h: ch }
}

export function bossHullRect(b: Boss): Rect {
  return { x: b.x - b.w / 2, y: b.y, w: b.w, h: b.h }
}

function updateBoss(g: Game, dt: number): void {
  const b = g.boss
  if (!b) return

  b.coreFlash = Math.max(0, b.coreFlash - dt * 6)
  for (const t of b.turrets) t.hitFlash = Math.max(0, t.hitFlash - dt * 6)

  // Dying cascade
  if (b.state === 'dying') {
    b.stateT -= dt
    b.beamActive = false
    const popsDue = Math.min(4, Math.floor((0.95 - Math.max(0, b.stateT)) / 0.22) + 1)
    while (b.deathPops < popsDue) {
      b.deathPops++
      const ox = (g.rng() - 0.5) * b.w * 0.8
      const oy = g.rng() * b.h * 0.8
      g.events.push({ type: 'bossExplosion', x: b.x + ox, y: b.y + oy, final: false })
    }
    if (b.stateT <= 0) {
      const bounty = 1000 * b.tier
      addScore(g, bounty)
      g.bossesDefeated++
      g.events.push({ type: 'bossExplosion', x: b.x, y: b.y + b.h / 2, final: true })
      g.events.push({ type: 'popup', x: b.x, y: b.y + b.h / 2, text: `DREADNOUGHT +${bounty}`, color: '#ffd23f' })
      if (g.lives < MAX_LIVES) {
        g.lives++
        g.events.push({ type: 'extraLife', x: g.cannonX, y: g.cannonY - 56 })
      }
      resetBunkers(g)
      g.bunkerRevealT = BUNKER_REVEAL_DUR
      g.boss = null
      g.bombs = []
      g.mites = []
      g.shots = []
      g.wavePause = 1.65
      g.events.push({ type: 'waveClear', wave: g.wave, isBoss: true })
    }
    return
  }

  // Boss pulse beat for dynamic bass audio
  const beatEvery = b.state === 'charge' ? 0.16 : b.phase === 2 ? 0.28 : 0.38
  g.bossBeatAcc += dt
  if (g.bossBeatAcc >= beatEvery) {
    g.bossBeatAcc -= beatEvery
    g.events.push({ type: 'bossBeat', phase: b.phase, charge: b.state === 'charge' })
  }

  // Entry descent
  if (b.state === 'enter') {
    b.stateT -= dt
    const p = clamp(1 - b.stateT / 1.1, 0, 1)
    const ease = 1 - Math.pow(1 - p, 3)
    b.y = (-b.h - 8) * (1 - ease) + b.targetY * ease
    if (b.stateT <= 0) {
      b.y = b.targetY
      b.state = 'patrol'
      b.stateT = 2.8
    }
    return
  }

  // Phase 2 transition at <= 50% core HP
  if (b.phase === 1 && b.coreHp <= Math.ceil(b.coreMaxHp * 0.5)) {
    b.phase = 2
    g.hitstop = Math.max(g.hitstop, 0.045)
    g.events.push({ type: 'popup', x: b.x, y: b.y + b.h, text: 'PHASE 2 · OVERLOAD!', color: '#ff2fa0' })
  }

  const minX = g.margin + b.w / 2
  const maxX = Math.max(minX, g.SW - g.margin - b.w / 2)

  if (b.state === 'patrol') {
    b.beamActive = false
    const spdMult = b.phase === 2 ? 1.38 : 1
    b.x += b.vx * spdMult * dt
    if (b.x <= minX) { b.x = minX; b.vx = Math.abs(b.vx) }
    if (b.x >= maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) }

    // Wing turret & core volleys
    b.fireAcc -= dt
    if (b.fireAcc <= 0) {
      const liveTurrets = b.turrets.filter(t => t.hp > 0)
      if (liveTurrets.length > 0) {
        for (const t of liveTurrets) {
          const tr = bossTurretRect(g, b, t.side)
          const tx = tr.x + tr.w / 2
          const ty = tr.y + tr.h
          const spd = Math.min(340, 185 + b.tier * 22 + (b.phase === 2 ? 35 : 0))
          g.bombs.push({
            id: g.nextId++,
            style: b.phase === 2 ? 'zigzag' : 'plunger',
            x: tx,
            baseX: tx,
            y: ty,
            vx: b.phase === 2 ? t.side * 28 : 0,
            vy: spd,
            t: g.rng() * 6,
            frame: 0,
            trail: [],
          })
          g.events.push({ type: 'bomb', x: tx, y: ty, style: 'plunger' })
        }
      } else {
        // Both turrets down: core fires a brisk rolling shot
        const spd = Math.min(340, 210 + b.tier * 20)
        g.bombs.push({
          id: g.nextId++,
          style: 'rolling',
          x: b.x,
          baseX: b.x,
          y: b.y + b.h,
          vx: 0,
          vy: spd,
          t: 0,
          frame: 0,
          trail: [],
        })
        g.events.push({ type: 'bomb', x: b.x, y: b.y + b.h, style: 'rolling' })
      }
      b.fireAcc = b.phase === 2 ? 0.85 : 1.18
    }

    b.stateT -= dt
    if (b.stateT <= 0) {
      b.state = 'charge'
      b.stateT = 1.3
      b.beamX = b.x
      g.events.push({ type: 'bossCharge', x: b.x, y: b.y + b.h * 0.7 })
    }
  } else if (b.state === 'charge') {
    b.beamActive = false
    // Track cannon gently during the first half of charge, then lock lane so player can cleanly dodge.
    if (b.stateT > 0.65) {
      const dx = clamp(g.cannonX, minX, maxX) - b.x
      const trackSpd = Math.abs(b.vx) * 1.1
      b.x += clamp(dx, -trackSpd * dt, trackSpd * dt)
    }
    b.beamX = b.x
    b.stateT -= dt
    if (b.stateT <= 0) {
      b.state = 'beam'
      b.stateT = 0.85
      b.beamActive = true
      b.beamTick = 0
      g.events.push({ type: 'bossBeam', x: b.beamX })
    }
  } else if (b.state === 'beam') {
    b.beamActive = true
    b.beamTick -= dt
    const halfW = Math.max(8, 3.2 * g.px)
    if (b.beamTick <= 0) {
      b.beamTick = 0.06
      for (const bk of g.bunkers) {
        if (b.beamX + halfW >= bk.x && b.beamX - halfW <= bk.x + bk.w) {
          // Carve down from the top of the bunker
          for (let gy = 0; gy < bk.gh; gy++) {
            const gx = clamp(Math.floor((b.beamX - bk.x) / bk.cell), 0, bk.gw - 1)
            if (bk.grid[gy * bk.gw + gx]) {
              splatBunker(g, bk, b.beamX, bk.y + gy * bk.cell, 2.3)
              g.events.push({ type: 'bunkerHit', bi: g.bunkers.indexOf(bk), x: b.beamX, y: bk.y + gy * bk.cell, fromPlayer: false })
              break
            }
          }
        }
      }
    }
    // Check cannon caught in plasma beam
    const cr = cannonRect(g)
    if (g.t >= g.invulnUntil && g.dying <= 0 && b.beamX + halfW > cr.x + 3 && b.beamX - halfW < cr.x + cr.w - 3) {
      onCannonHit(g)
      return
    }
    b.stateT -= dt
    if (b.stateT <= 0) {
      b.beamActive = false
      b.state = 'overheat'
      b.stateT = 2.0
      // Launch 2 flanking drone mites when venting heat (if fewer than 4 active)
      if (g.mites.length <= 2) {
        for (const side of [-1, 1] as const) {
          g.mites.push({
            id: g.nextId++,
            x: b.x + side * b.w * 0.28,
            y: b.y + b.h * 0.8,
            vx: side * 85,
            vy: -30,
            phase: g.rng() * Math.PI * 2,
            age: 0,
          })
        }
      }
    }
  } else if (b.state === 'overheat') {
    b.beamActive = false
    // Slow drift while exposed for 2x critical hits!
    b.x += b.vx * 0.45 * dt
    if (b.x <= minX) { b.x = minX; b.vx = Math.abs(b.vx) }
    if (b.x >= maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) }
    b.stateT -= dt
    if (b.stateT <= 0) {
      b.state = 'patrol'
      b.stateT = b.phase === 2 ? 2.1 : 2.9
    }
  }
}

function damageBossPart(
  g: Game,
  b: Boss,
  part: 'core' | 'turret',
  turretIdx: number,
  bolt: PlayerBolt,
  hx: number,
  hy: number,
): void {
  if (b.state === 'enter' || b.state === 'dying') return
  const baseDmg = bolt.weapon === 'pierce' || bolt.weapon === 'blast' ? 2 : 1
  if (part === 'turret') {
    const t = b.turrets[turretIdx]!
    if (t.hp <= 0) return
    t.hp = Math.max(0, t.hp - baseDmg)
    t.hitFlash = 1
    const destroyed = t.hp <= 0
    const pts = destroyed ? 300 * b.tier : 20
    if (destroyed) {
      const awarded = registerKillCombo(g, pts, 24)
      g.hitstop = Math.max(g.hitstop, 0.045)
      dropPickup(g, hx, hy)
      g.events.push({ type: 'bossHit', x: hx, y: hy, part: 'turret', crit: false, destroyed: true, points: awarded })
      g.events.push({ type: 'popup', x: hx, y: hy, text: `TURRET +${awarded}`, color: '#ffd23f' })
    } else {
      addScore(g, pts)
      g.events.push({ type: 'bossHit', x: hx, y: hy, part: 'turret', crit: false, destroyed: false, points: pts })
    }
    return
  }

  // Core damage: 2x CRITICAL during overheat!
  const crit = b.state === 'overheat'
  const dmg = crit ? baseDmg * 2 : baseDmg
  b.coreHp = Math.max(0, b.coreHp - dmg)
  b.coreFlash = 1
  const pts = crit ? 40 : 15
  if (crit) {
    registerKillCombo(g, pts, 14)
  } else {
    addScore(g, pts)
  }
  const destroyed = b.coreHp <= 0
  g.events.push({ type: 'bossHit', x: hx, y: hy, part: 'core', crit, destroyed, points: pts })
  if (crit && !destroyed) {
    g.events.push({ type: 'popup', x: hx, y: hy - 10, text: 'CRIT!', color: '#ffd23f' })
  }
  if (destroyed) {
    b.state = 'dying'
    b.stateT = 0.95
    b.beamActive = false
    b.deathPops = 0
    g.hitstop = Math.max(g.hitstop, 0.09)
  }
}

// ---------------------------------------------------------------- pickups & weapons

const WEAPON_CYCLE: WeaponKind[] = ['pierce', 'blast', 'spread', 'rapid']

export function dropPickup(g: Game, x: number, y: number, forceKind?: PickupKind): void {
  if (g.pickups.length >= 3) return
  let kind: PickupKind
  if (forceKind) {
    kind = forceKind
  } else {
    const idx = g.pickupSerial++
    // Inject Bunker Repair smartly once bunkers take meaningful damage (< 75%),
    // while keeping the first two intact drops clean: pierce, blast, spread, rapid.
    if (idx >= 2 && idx % 3 === 2 && bunkerIntegrity(g) < 0.75) {
      kind = 'repair'
    } else {
      kind = WEAPON_CYCLE[idx % WEAPON_CYCLE.length]!
    }
  }
  g.pickups.push({
    id: g.nextId++,
    x: clamp(x, 22, Math.max(22, g.SW - 22)),
    y,
    kind,
    bob: g.rng() * Math.PI * 2,
  })
}

export function updateWeapons(g: Game, dt: number): void {
  if (g.weaponTime > 0) {
    g.weaponTime = Math.max(0, g.weaponTime - dt)
    if (g.weaponTime <= 0) g.weapon = null
  }
  const rc = cannonRect(g)
  const fallSpd = Math.max(88, g.SH * 0.16)
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const p = g.pickups[i]!
    const prevY = p.y
    p.y += fallSpd * dt
    p.bob += dt * 5
    if (
      p.x >= rc.x - 14 &&
      p.x <= rc.x + rc.w + 14 &&
      prevY <= rc.y + rc.h + 14 &&
      p.y >= rc.y - 14
    ) {
      if (p.kind === 'repair') {
        repairBunkers(g)
      } else {
        g.weapon = p.kind
        g.weaponTime = WEAPON_DURATION
        g.events.push({
          type: 'popup',
          x: p.x,
          y: g.cannonY - 34,
          text: PICKUP_LABELS[p.kind].name,
          color: PICKUP_LABELS[p.kind].color,
        })
      }
      g.events.push({ type: 'pickup', x: p.x, y: g.cannonY, kind: p.kind })
      g.pickups.splice(i, 1)
    } else if (p.y > g.SH + 20) {
      g.pickups.splice(i, 1)
    }
  }
}

// ---------------------------------------------------------------- firing & combat

export function shotSpeed(g: Game, weapon: WeaponKind | null, fever: boolean): number {
  let spd = Math.max(620, g.SH * 1.08)
  if (weapon === 'pierce') spd *= 1.42
  else if (weapon === 'rapid') spd *= 1.15
  if (fever) spd *= 1.2
  return spd
}

export function canFire(g: Game): boolean {
  if (!g.started || g.over || g.dying > 0 || g.paused || g.wavePause > 0) return false
  if (g.fireCooldown > 0) return false
  const fever = g.feverTime > 0
  if (g.weapon === 'rapid') return g.shots.length < (fever ? 4 : 3)
  if (g.weapon === 'spread') return g.shots.length < (fever ? 9 : 6)
  // Classic single-shot soul when un-powered (and during pierce/blast),
  // boosted to twin-shot during Fever Overdrive!
  const cap = fever ? 2 : 1
  return g.shots.length < cap
}

export function fire(g: Game): boolean {
  if (!canFire(g)) return false
  const fever = g.feverTime > 0
  const weapon = g.weapon
  const spd = shotSpeed(g, weapon, fever)
  const sy = g.cannonY - 4 * g.px - 6
  const volleyId = g.nextId++
  g.volleyHits.set(volleyId, 0)
  g.shotsFired++
  g.recoil = 1

  if (weapon === 'spread') {
    const angles = [-0.22, 0, 0.22]
    for (const ang of angles) {
      g.shots.push({
        id: g.nextId++,
        volleyId,
        x: g.cannonX,
        y: sy,
        vx: Math.sin(ang) * spd,
        vy: -Math.cos(ang) * spd,
        weapon,
        fever,
        hitIds: new Set(),
        trail: [],
      })
    }
    g.fireCooldown = fever ? 0.24 : 0.32
  } else {
    g.shots.push({
      id: g.nextId++,
      volleyId,
      x: g.cannonX,
      y: sy,
      vx: 0,
      vy: -spd,
      weapon,
      fever,
      hitIds: new Set(),
      trail: [],
    })
    if (weapon === 'rapid') g.fireCooldown = fever ? 0.1 : 0.14
    else if (fever) g.fireCooldown = 0.2
    else g.fireCooldown = 0
  }

  g.events.push({ type: 'shoot', x: g.cannonX, y: sy, weapon, fever })
  return true
}

function fireDemoShot(g: Game): void {
  if (g.over || g.dying > 0 || g.shots.length > 0) return
  g.demoCooldown = 1.4 + g.rng() * 0.8
  const spd = shotSpeed(g, null, false)
  g.shots.push({
    id: g.nextId++,
    volleyId: g.nextId++,
    x: g.cannonX,
    y: g.cannonY - 4 * g.px - 6,
    vx: 0,
    vy: -spd,
    weapon: null,
    fever: false,
    hitIds: new Set(),
    trail: [],
  })
}

function checkWaveClear(g: Game): void {
  if (g.over || g.wavePause > 0 || g.boss) return
  if (g.aliveCount <= 0 && g.divers.length === 0 && g.mites.length === 0) {
    g.wavePause = WAVE_PAUSE_DUR
    g.shots = []
    g.bombs = []
    g.volleyHits.clear()
    g.events.push({ type: 'waveClear', wave: g.wave, isBoss: false })
  }
}

export function killInvader(
  g: Game,
  r: number,
  c: number,
  opts: { weapon?: WeaponKind | null; fromBlast?: boolean; diveBonus?: boolean; cx?: number; cy?: number } = {},
): void {
  const inv = g.grid[r]?.[c]
  if (!inv) return

  const rc = invaderRect(g, r, c)
  const cx = opts.cx ?? rc.x + rc.w / 2
  const cy = opts.cy ?? rc.y + rc.h / 2

  // Check if this invader was telegraphing a dive (snipe bonus!)
  const sniped = !!g.diverTelegraph && g.diverTelegraph.row === r && g.diverTelegraph.col === c
  if (sniped) g.diverTelegraph = null

  g.grid[r]![c] = null
  g.aliveCount = Math.max(0, g.aliveCount - 1)

  // Drop pickup every 5th kill
  if (g.started && ++g.pickupKills % 5 === 0) dropPickup(g, cx, cy)

  let basePts = inv.points
  if (opts.diveBonus) basePts *= 2
  else if (sniped) basePts = Math.round(basePts * 1.5)

  const charge = opts.diveBonus || inv.role === 'splitter' || inv.role === 'shielded' ? 18 : 12
  const awarded = registerKillCombo(g, basePts, charge)

  // Hitstop on heavy/special kills
  if (g.started && !opts.fromBlast) {
    if (opts.diveBonus || inv.role === 'splitter' || inv.role === 'shielded' || sniped) {
      g.hitstop = Math.max(g.hitstop, 0.028)
    }
  }

  const rows = spriteRowsForRole(inv.role, g.marchFrame)
  g.events.push({
    type: 'kill',
    x: cx,
    y: cy,
    role: inv.role,
    rows,
    rx: cx - (rows[0]!.length * g.px) / 2,
    ry: cy - (rows.length * g.px) / 2,
    points: awarded,
    streak: g.streak,
    fever: g.feverTime > 0,
    diveBonus: opts.diveBonus,
    sniped,
  })

  if (opts.diveBonus) {
    g.events.push({ type: 'popup', x: cx, y: cy - 8, text: `DIVE +${awarded}`, color: '#ffd23f' })
  } else if (sniped) {
    g.events.push({ type: 'popup', x: cx, y: cy - 8, text: `SNIPED +${awarded}`, color: '#2ff3ff' })
  }

  // Splitter releases 2 Mini-Mites unless cleanly vaporized by Piercing Rail!
  if (inv.role === 'splitter' && g.started) {
    const vaporized = opts.weapon === 'pierce'
    g.events.push({ type: 'splitterPop', x: cx, y: cy, vaporized })
    if (vaporized) {
      g.events.push({ type: 'popup', x: cx, y: cy - 10, text: 'VAPORIZED!', color: '#2ff3ff' })
    } else {
      for (const side of [-1, 1] as const) {
        g.mites.push({
          id: g.nextId++,
          x: clamp(cx + side * 6, g.margin + 10, g.SW - g.margin - 10),
          y: cy,
          vx: side * (88 + g.rng() * 30),
          vy: -65,
          phase: g.rng() * Math.PI * 2,
          age: 0,
        })
      }
    }
  }

  checkWaveClear(g)
}

function hitInvader(g: Game, r: number, c: number, bolt: PlayerBolt): boolean {
  const inv = g.grid[r]?.[c]
  if (!inv || inv.diving || bolt.hitIds.has(inv.id)) return false
  bolt.hitIds.add(inv.id)
  g.volleyHits.set(bolt.volleyId, (g.volleyHits.get(bolt.volleyId) ?? 0) + 1)

  const rc = invaderRect(g, r, c)
  const cx = rc.x + rc.w / 2
  const cy = rc.y + rc.h / 2

  // Shielded Crabs absorb 1 non-piercing hit, shattering their shield!
  if (inv.shield > 0 && bolt.weapon !== 'pierce') {
    inv.shield = 0
    inv.hitFlash = 1
    g.hitstop = Math.max(g.hitstop, 0.025)
    addScore(g, 15)
    g.events.push({ type: 'shieldHit', x: cx, y: cy, broken: true })
    g.events.push({ type: 'popup', x: cx, y: cy - 8, text: 'SHIELD BREAK', color: '#2ff3ff' })
    if (bolt.weapon === 'blast') triggerBlast(g, cx, cy)
    return true
  }

  if (inv.shield > 0 && bolt.weapon === 'pierce') {
    inv.shield = 0
    g.events.push({ type: 'shieldHit', x: cx, y: cy, broken: true })
  }

  killInvader(g, r, c, { weapon: bolt.weapon })
  if (bolt.weapon === 'blast') triggerBlast(g, cx, cy)
  return true
}

export function triggerBlast(g: Game, x: number, y: number): void {
  const radius = g.cellW * 1.35
  g.events.push({ type: 'blast', x, y, radius })
  // Damage nearby formation invaders
  for (let r = ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < g.cols; c++) {
      const inv = g.grid[r]?.[c]
      if (!inv || inv.diving) continue
      const rc = invaderRect(g, r, c)
      if (Math.hypot(rc.x + rc.w / 2 - x, rc.y + rc.h / 2 - y) <= radius) {
        if (inv.shield > 0) {
          inv.shield = 0
          inv.hitFlash = 1
          g.events.push({ type: 'shieldHit', x: rc.x + rc.w / 2, y: rc.y + rc.h / 2, broken: true })
        } else {
          killInvader(g, r, c, { weapon: 'blast', fromBlast: true })
        }
      }
    }
  }
  // Damage nearby divers
  for (let i = g.divers.length - 1; i >= 0; i--) {
    const d = g.divers[i]!
    if (Math.hypot(d.x - x, d.y - y) <= radius) {
      g.divers.splice(i, 1)
      killInvader(g, d.row, d.col, { weapon: 'blast', fromBlast: true, diveBonus: true, cx: d.x, cy: d.y })
    }
  }
  // Vaporize nearby mites
  for (let i = g.mites.length - 1; i >= 0; i--) {
    const m = g.mites[i]!
    if (Math.hypot(m.x - x, m.y - y) <= radius) {
      const awarded = registerKillCombo(g, 25, 14)
      g.events.push({ type: 'miteKill', x: m.x, y: m.y, points: awarded, streak: g.streak })
      g.mites.splice(i, 1)
      checkWaveClear(g)
    }
  }
  // Clear nearby bombs
  g.bombs = g.bombs.filter(b => Math.hypot(b.x - x, b.y - y) > radius)
}

function cleanupVolleyIfGone(g: Game, volleyId: number, missedTop: boolean): void {
  const stillFlying = g.shots.some(s => s.volleyId === volleyId)
  if (stillFlying) return
  const hits = g.volleyHits.get(volleyId) ?? 0
  g.volleyHits.delete(volleyId)
  if (missedTop && hits === 0 && g.started) {
    breakCombo(g)
  }
}

function segmentHitsRect(x0: number, y0: number, x1: number, y1: number, rc: Rect): boolean {
  const minX = Math.min(x0, x1)
  const maxX = Math.max(x0, x1)
  const minY = Math.min(y0, y1)
  const maxY = Math.max(y0, y1)
  if (maxX < rc.x || minX > rc.x + rc.w || maxY < rc.y || minY > rc.y + rc.h) return false
  // Fine sample check for angled bolts
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const px = x0 + (x1 - x0) * t
    const py = y0 + (y1 - y0) * t
    if (px >= rc.x && px <= rc.x + rc.w && py >= rc.y && py <= rc.y + rc.h) return true
  }
  return false
}

export function updateShots(g: Game, dt: number): void {
  for (let i = g.shots.length - 1; i >= 0; i--) {
    const s = g.shots[i]!
    const prevX = s.x
    const prevY = s.y
    s.trail.push({ x: s.x, y: s.y })
    if (s.trail.length > (s.weapon === 'pierce' ? 6 : 4)) s.trail.shift()

    s.x += s.vx * dt
    s.y += s.vy * dt

    if (s.y < -20 || s.x < -20 || s.x > g.SW + 20) {
      const vid = s.volleyId
      const offTop = s.y < -20
      g.shots.splice(i, 1)
      cleanupVolleyIfGone(g, vid, offTop)
      continue
    }

    let consumed = false

    // 1. Bunkers erode pixel by pixel BEFORE enemies (classic bunker protection)
    if (hitBunkerSegment(g, prevX, prevY, s.x, s.y, 2, true)) {
      g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
      consumed = true
    }

    // 2. Saucer / Command Ship
    if (!consumed && g.saucer) {
      const spr = g.saucer.kind === 'command' ? COMMAND_SPRITE : UFO_SPRITE
      const uw = spr[0]!.length * g.px
      const uh = spr.length * g.px
      const ur: Rect = { x: g.saucer.x - uw / 2, y: g.saucer.y, w: uw, h: uh }
      if (segmentHitsRect(prevX, prevY, s.x, s.y, ur)) {
        g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
        const dmg = s.weapon === 'pierce' || s.fever ? 2 : 1
        g.saucer.hp = Math.max(0, g.saucer.hp - dmg)
        g.saucer.hitFlash = 1
        const killed = g.saucer.hp <= 0
        if (killed) {
          const pts = saucerPoints(g, g.saucer.kind)
          const awarded = g.started ? registerKillCombo(g, pts, 24) : pts
          g.hitstop = Math.max(g.hitstop, g.saucer.kind === 'command' ? 0.05 : 0.04)
          g.events.push({ type: 'saucerHit', x: g.saucer.x, y: g.saucer.y + uh / 2, kind: g.saucer.kind, killed: true, points: awarded })
          g.events.push({
            type: 'popup',
            x: g.saucer.x,
            y: g.saucer.y + uh,
            text: g.saucer.kind === 'command' ? `COMMAND +${awarded}` : String(awarded),
            color: '#ffd23f',
          })
          if (g.started) {
            const preferRepair = g.saucer.kind === 'command' && bunkerIntegrity(g) < 0.7 ? 'repair' : undefined
            dropPickup(g, g.saucer.x, g.saucer.y + uh / 2, preferRepair)
          }
          g.saucer = null
        } else {
          g.events.push({ type: 'saucerHit', x: g.saucer.x, y: g.saucer.y + uh / 2, kind: g.saucer.kind, killed: false, points: 0 })
        }
        if (s.weapon !== 'pierce') consumed = true
      }
    }

    // 3. Boss Dreadnought
    if (!consumed && g.boss && g.boss.state !== 'enter' && g.boss.state !== 'dying') {
      const b = g.boss
      let hitBoss = false
      // Check turrets first
      for (let ti = 0; ti < 2; ti++) {
        const t = b.turrets[ti]!
        if (t.hp <= 0 || s.hitIds.has(t.id)) continue
        const tr = bossTurretRect(g, b, t.side)
        if (segmentHitsRect(prevX, prevY, s.x, s.y, tr)) {
          s.hitIds.add(t.id)
          g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
          damageBossPart(g, b, 'turret', ti, s, s.x, tr.y + tr.h / 2)
          if (s.weapon === 'blast') triggerBlast(g, s.x, tr.y + tr.h / 2)
          hitBoss = true
          break
        }
      }
      // Check core / center hull
      if (!hitBoss && !s.hitIds.has(b.coreId)) {
        const cr = bossCoreRect(g, b)
        const hr = bossHullRect(b)
        if (segmentHitsRect(prevX, prevY, s.x, s.y, cr) || segmentHitsRect(prevX, prevY, s.x, s.y, hr)) {
          s.hitIds.add(b.coreId)
          g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
          damageBossPart(g, b, 'core', -1, s, s.x, cr.y + cr.h / 2)
          if (s.weapon === 'blast') triggerBlast(g, s.x, cr.y + cr.h / 2)
          hitBoss = true
        }
      }
      if (hitBoss && s.weapon !== 'pierce') consumed = true
    }
    if (g.wavePause > 0 || g.over) return

    // 4. Mini-Mites (closest / lowest first)
    if (!consumed) {
      for (let mi = g.mites.length - 1; mi >= 0; mi--) {
        const m = g.mites[mi]!
        if (s.hitIds.has(m.id)) continue
        const mr: Rect = { x: m.x - 4 * g.px, y: m.y - 3.5 * g.px, w: 8 * g.px, h: 7 * g.px }
        if (segmentHitsRect(prevX, prevY, s.x, s.y, mr)) {
          s.hitIds.add(m.id)
          g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
          const awarded = registerKillCombo(g, 25, 16)
          g.events.push({ type: 'miteKill', x: m.x, y: m.y, points: awarded, streak: g.streak })
          g.mites.splice(mi, 1)
          if (s.weapon === 'blast') triggerBlast(g, m.x, m.y)
          checkWaveClear(g)
          if (g.wavePause > 0 || g.over) return
          if (s.weapon !== 'pierce') { consumed = true; break }
        }
      }
    }

    // 5. Active Divers
    if (!consumed) {
      for (let di = g.divers.length - 1; di >= 0; di--) {
        const d = g.divers[di]!
        if (s.hitIds.has(d.id)) continue
        const dr: Rect = { x: d.x - 4.5 * g.px, y: d.y - 4.5 * g.px, w: 9 * g.px, h: 9 * g.px }
        if (segmentHitsRect(prevX, prevY, s.x, s.y, dr)) {
          s.hitIds.add(d.id)
          g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
          g.divers.splice(di, 1)
          killInvader(g, d.row, d.col, { weapon: s.weapon, diveBonus: true, cx: d.x, cy: d.y })
          if (s.weapon === 'blast') triggerBlast(g, d.x, d.y)
          if (g.wavePause > 0 || g.over) return
          if (s.weapon !== 'pierce') { consumed = true; break }
        }
      }
    }

    // 6. Formation invaders (sweep upward from lowest row so slow frames hit first target)
    if (!consumed) {
      for (let r = ROWS - 1; r >= 0; r--) {
        for (let c = 0; c < g.cols; c++) {
          const inv = g.grid[r]?.[c]
          if (!inv || inv.diving) continue
          const rc = invaderRect(g, r, c)
          if (segmentHitsRect(prevX, prevY, s.x, s.y, rc)) {
            if (hitInvader(g, r, c, s)) {
              if (s.weapon === 'pierce') {
                g.railBeams.push({ x: s.x, y0: prevY, y1: s.y, t: 0.22, dur: 0.22, color: '#2ff3ff' })
              } else {
                consumed = true
                break
              }
            }
          }
          if (g.wavePause > 0 || g.over) return
        }
        if (consumed) break
      }
    }

    // 7. Shoot enemy bombs out of the sky
    if (!consumed && g.wavePause <= 0) {
      for (let bi = g.bombs.length - 1; bi >= 0; bi--) {
        const b = g.bombs[bi]!
        const br: Rect = { x: b.x - 8, y: b.y - 10, w: 16, h: 20 }
        if (segmentHitsRect(prevX, prevY, s.x, s.y, br)) {
          g.volleyHits.set(s.volleyId, (g.volleyHits.get(s.volleyId) ?? 0) + 1)
          g.events.push({ type: 'bombShot', x: b.x, y: b.y })
          g.bombs.splice(bi, 1)
          if (s.weapon !== 'pierce') { consumed = true; break }
        }
      }
    }

    if (consumed) {
      const vid = s.volleyId
      // Ensure wavePause didn't already clear g.shots
      const curIdx = g.shots.indexOf(s)
      if (curIdx >= 0) g.shots.splice(curIdx, 1)
      cleanupVolleyIfGone(g, vid, false)
    }
  }
}

// ---------------------------------------------------------------- bombs & saucer

export function maxBombs(g: Game): number {
  if (!g.started) return 2
  const base = g.wave >= 5 ? 5 : g.wave >= 3 ? 4 : g.wave === 2 ? 3 : 2
  return g.feverTime > 0 ? base + 1 : base
}

export function bombSpeed(g: Game): number {
  const frac = g.aliveCount / Math.max(1, g.totalCount)
  if (!g.started) return 150
  return Math.min(410, 170 + g.wave * 20 + (1 - frac) * 58)
}

export function spawnBomb(g: Game): void {
  const liveCols: number[] = []
  for (let c = 0; c < g.cols; c++) {
    if (lowestInColumn(g, c) >= 0) liveCols.push(c)
  }
  if (!liveCols.length) return
  const c = liveCols[Math.floor(g.rng() * liveCols.length)]!
  const r = lowestInColumn(g, c)
  const rc = invaderRect(g, r, c)
  const styles: BombStyle[] = ['zigzag', 'plunger', 'rolling']
  const style = styles[Math.floor(g.rng() * styles.length)]!
  const spd = bombSpeed(g) * (style === 'plunger' ? 1.24 : style === 'rolling' ? 0.92 : 1)
  g.bombs.push({
    id: g.nextId++,
    style,
    x: rc.x + rc.w / 2,
    baseX: rc.x + rc.w / 2,
    y: rc.y + rc.h + 2,
    vx: 0,
    vy: spd,
    t: g.rng() * 10,
    frame: 0,
    trail: [],
  })
  g.events.push({ type: 'bomb', x: rc.x + rc.w / 2, y: rc.y + rc.h + 2, style })
}

export function spawnSaucer(g: Game, forceKind?: 'ufo' | 'command'): void {
  const dir = g.rng() < 0.5 ? 1 : -1
  const serial = g.saucerSerial++
  const kind: 'ufo' | 'command' = forceKind ?? (g.started && g.wave >= 2 && serial % 2 === 1 ? 'command' : 'ufo')
  const hp = kind === 'command' ? 3 : 1
  g.saucer = {
    kind,
    x: dir > 0 ? -70 : g.SW + 70,
    y: Math.max(26, g.SH * 0.055),
    dir,
    v: Math.max(kind === 'command' ? 92 : 120, g.SW / (kind === 'command' ? 8.2 : 6.4)),
    hp,
    maxHp: hp,
    hitFlash: 0,
    firedVolley: false,
  }
  g.events.push({ type: 'saucerSpawn', kind })
}

function saucerPoints(g: Game, kind: 'ufo' | 'command'): number {
  if (kind === 'command') return 450 + Math.min(300, (g.wave - 1) * 50)
  // Classic 1978 shot-counter homage: shot 23 and every 15th thereafter guarantees 300!
  if (g.shotsFired === 23 || (g.shotsFired > 23 && (g.shotsFired - 23) % 15 === 0)) return 300
  const table = [50, 100, 150, 200, 300]
  return table[Math.floor(g.rng() * table.length)]!
}

export function updateBombs(g: Game, dt: number): void {
  const cr = cannonRect(g)
  for (let i = g.bombs.length - 1; i >= 0; i--) {
    const b = g.bombs[i]!
    b.t += dt
    const prevX = b.x
    const prevY = b.y
    b.y += b.vy * dt
    b.baseX += b.vx * dt
    b.x = b.baseX
    if (b.style === 'zigzag') b.x = b.baseX + Math.sin(b.t * 9) * g.cellW * 0.22
    else if (b.style === 'rolling') {
      b.x = b.baseX + Math.sin(b.t * 5) * g.cellW * 0.1
      b.frame = Math.floor(b.t * 8) % 2
    }
    b.trail.push({ x: b.x, y: b.y })
    if (b.trail.length > 3) b.trail.shift()

    if (b.y > g.SH + 14) {
      g.bombs.splice(i, 1)
      continue
    }

    if (hitBunkerSegment(g, prevX, prevY + 6, b.x, b.y + 6, 2.5, false)) {
      g.bombs.splice(i, 1)
      continue
    }

    if (
      g.t >= g.invulnUntil &&
      g.dying <= 0 &&
      segmentHitsRect(prevX, prevY, b.x, b.y, cr)
    ) {
      g.bombs.splice(i, 1)
      onCannonHit(g)
      return
    }
  }
}

export function onCannonHit(g: Game): void {
  if (g.t < g.invulnUntil || g.dying > 0 || g.over) return
  resetWeapons(g)
  g.shots = []
  g.bombs = []
  g.volleyHits.clear()
  g.streak = 0
  g.mult = 1
  g.comboTimer = 0
  g.feverGauge = 0
  g.feverTime = 0
  g.feverExtUsed = 0
  g.hitstop = Math.max(g.hitstop, 0.085)

  // Return active divers to their slots cleanly so respawn is fair.
  for (const d of g.divers) {
    const home = g.grid[d.row]?.[d.col]
    if (home) home.diving = false
  }
  g.divers = []
  g.diverTelegraph = null
  if (g.boss && (g.boss.beamActive || g.boss.state === 'charge')) {
    g.boss.beamActive = false
    g.boss.state = 'patrol'
    g.boss.stateT = 2.2
  }

  if (!g.started) {
    g.dying = 1.0
    g.invulnUntil = g.t + 3.0
    g.events.push({ type: 'cannonHit', x: g.cannonX, y: g.cannonY, fatal: false })
    return
  }

  g.lives--
  const fatal = g.lives <= 0
  g.events.push({ type: 'cannonHit', x: g.cannonX, y: g.cannonY, fatal })
  if (fatal) {
    g.over = true
    g.deathAt = g.t
    g.overLockT = 0.45
    g.events.push({ type: 'over' })
  } else {
    g.dying = 1.0
    g.invulnUntil = g.t + 3.5
  }
}

// ---------------------------------------------------------------- autopilot (attract mode)

function autopilot(g: Game, dt: number): void {
  let targetX = g.SW / 2
  let bestD = Infinity
  for (let c = 0; c < g.cols; c++) {
    const r = lowestInColumn(g, c)
    if (r < 0) continue
    const rc = invaderRect(g, r, c)
    const cx = rc.x + rc.w / 2
    const d = Math.abs(cx - g.cannonX)
    if (d < bestD) { bestD = d; targetX = cx }
  }
  const aimX = targetX
  for (const b of g.bombs) {
    if (b.y > g.cannonY - 260 && b.y < g.cannonY && Math.abs(b.x - g.cannonX) < 46) {
      targetX = g.cannonX < b.x ? g.cannonX - 120 : g.cannonX + 120
      break
    }
  }
  const tx = clampCannon(g, targetX)
  const dx = tx - g.cannonX
  const spd = cannonSpeed(g)
  if (Math.abs(dx) < spd * dt) g.cannonX = tx
  else g.cannonX += Math.sign(dx) * spd * dt

  g.demoCooldown -= dt
  if (g.shots.length === 0 && g.demoCooldown <= 0 && Math.abs(aimX - g.cannonX) < 40) {
    if (g.rng() < 0.35) {
      g.cannonX = clampCannon(g, g.cannonX + (g.rng() < 0.5 ? -1 : 1) * (50 + g.rng() * 60))
    }
    fireDemoShot(g)
  }
}

// ---------------------------------------------------------------- main tick

export function stepGame(g: Game, rawDt: number, input: InputState): void {
  if (g.paused) return
  const dt = clamp(rawDt > 0 ? rawDt : 0.016, 0, 0.05)
  g.t += dt

  g.recoil = Math.max(0, g.recoil - dt * 8.5)
  g.fireCooldown = Math.max(0, g.fireCooldown - dt)
  g.bunkerRevealT = Math.max(0, g.bunkerRevealT - dt)
  g.formRevealT = Math.max(0, g.formRevealT - dt)
  g.waveBannerT = Math.max(0, g.waveBannerT - dt)
  g.overLockT = Math.max(0, g.overLockT - dt)

  for (let i = g.railBeams.length - 1; i >= 0; i--) {
    g.railBeams[i]!.t -= dt
    if (g.railBeams[i]!.t <= 0) g.railBeams.splice(i, 1)
  }

  updateBunkerScorch(g, dt)

  // Delayed death emit after explosion plays out
  if (g.over) {
    if (!g.deathEmitted && g.t - g.deathAt > 0.9) {
      g.deathEmitted = true
      g.events.push({ type: 'death' })
    }
    return
  }

  // Hitstop freezes gameplay physics briefly for visceral punch!
  if (g.hitstop > 0) {
    g.hitstop = Math.max(0, g.hitstop - dt)
    return
  }

  // Invader damage flash decay
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < g.cols; c++) {
      const inv = g.grid[r]?.[c]
      if (inv && inv.hitFlash > 0) inv.hitFlash = Math.max(0, inv.hitFlash - dt * 6)
    }
  }

  // Death freeze
  if (g.dying > 0) {
    g.dying -= dt
    if (g.dying <= 0 && !g.over) {
      g.cannonX = clampCannon(g, g.SW / 2)
      g.prevCannonX = g.cannonX
      checkWaveClear(g)
    }
    return
  }

  // Wave pause countdown
  if (g.wavePause > 0) {
    g.wavePause -= dt
    if (g.wavePause <= 0) {
      g.wave = g.started ? g.wave + 1 : 1
      buildWave(g)
      g.bombs = []
      g.shots = []
      g.volleyHits.clear()
      g.bunkerRevealT = BUNKER_REVEAL_DUR
      g.formRevealT = FORM_REVEAL_DUR
    }
    return
  }

  // Combo & Fever timers
  if (g.comboTimer > 0) {
    g.comboTimer -= dt
    if (g.comboTimer <= 0) {
      g.streak = 0
      g.mult = g.feverTime > 0 ? 6 : 1
    }
  }
  if (g.feverTime > 0) {
    g.feverTime = Math.max(0, g.feverTime - dt)
    g.feverGauge = (g.feverTime / FEVER_DURATION) * FEVER_THRESHOLD
    if (g.feverTime <= 0) {
      g.feverGauge = 0
      g.mult = computeMult(g.streak, false)
    }
  } else if (g.comboTimer <= 0 && g.feverGauge > 0) {
    // Gentle fever gauge decay when not chaining kills
    g.feverGauge = Math.max(0, g.feverGauge - dt * 6)
  }

  // Formation march OR Boss update
  if (g.boss) {
    updateBoss(g, dt)
    if (g.over || g.wavePause > 0) return
  } else {
    g.stepAcc += dt * 1000
    let guard = 0
    while (g.stepAcc >= stepIntervalMs(g) && guard++ < 8) {
      g.stepAcc -= stepIntervalMs(g)
      doStep(g)
      if (g.over) return
    }

    // Bombs from lowest formation invaders
    g.bombAcc -= dt
    if (g.bombAcc <= 0) {
      if (g.bombs.length < maxBombs(g) && g.aliveCount > 0) spawnBomb(g)
      const frac = g.aliveCount / Math.max(1, g.totalCount)
      const feverTempo = g.feverTime > 0 ? 0.8 : 1
      g.bombAcc = (0.5 + g.rng() * 0.7) * (g.started ? 1 : 1.6) * (0.5 + frac * 0.8) * feverTempo
    }

    updateDivers(g, dt)
    if (g.over) return
  }

  updateMites(g, dt)
  if (g.over) return

  // Saucer / Command Ship crossing (disabled during boss waves to keep visual clarity)
  if (!g.boss) {
    g.saucerTimer -= dt
    if (g.saucerTimer <= 0 && !g.saucer) {
      spawnSaucer(g)
      g.saucerTimer = 18 + g.rng() * 12
    }
  }
  if (g.saucer) {
    g.saucer.hitFlash = Math.max(0, g.saucer.hitFlash - dt * 6)
    g.saucer.x += g.saucer.dir * g.saucer.v * dt
    // Command Ship fires a twin flank volley near mid-screen
    if (
      g.saucer.kind === 'command' &&
      !g.saucer.firedVolley &&
      Math.abs(g.saucer.x - g.SW / 2) < g.SW * 0.12
    ) {
      g.saucer.firedVolley = true
      const spd = bombSpeed(g) * 1.05
      for (const side of [-1, 1] as const) {
        g.bombs.push({
          id: g.nextId++,
          style: 'plasma',
          x: g.saucer.x + side * 14,
          baseX: g.saucer.x + side * 14,
          y: g.saucer.y + 8 * g.px,
          vx: side * 42,
          vy: spd,
          t: 0,
          frame: 0,
          trail: [],
        })
      }
      g.events.push({ type: 'bomb', x: g.saucer.x, y: g.saucer.y + 8 * g.px, style: 'plasma' })
    }
    if ((g.saucer.dir > 0 && g.saucer.x > g.SW + 80) || (g.saucer.dir < 0 && g.saucer.x < -80)) {
      g.saucer = null
    }
  }

  // Cannon steering
  if (!g.started) {
    autopilot(g, dt)
  } else {
    if (input.touchX !== null) {
      g.cannonX = clampCannon(g, input.touchX)
    } else {
      const m = (input.right ? 1 : 0) - (input.left ? 1 : 0)
      if (m !== 0) g.cannonX = clampCannon(g, g.cannonX + m * cannonSpeed(g) * dt)
    }
  }
  g.cannonX = clampCannon(g, g.cannonX)
  g.cannonVX = dt > 0 ? (g.cannonX - g.prevCannonX) / dt : 0
  g.prevCannonX = g.cannonX

  updateWeapons(g, dt)
  if (g.started && input.fire) fire(g)
  updateShots(g, dt)
  updateBombs(g, dt)
  checkWaveClear(g)
}
