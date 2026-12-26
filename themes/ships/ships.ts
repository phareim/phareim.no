/**
 * The cross-game ship catalogue. Every surface that shows the player's ship
 * reads these defs — the Hangar profile theme, the four ship games, and the
 * server (unlock validation). Plain TS on purpose: shared by the client,
 * the D1 store and the node regression tests, like leaderboard/games.ts.
 *
 * v1: two ships. `dart` is the starter; `vandal` unlocks once the player
 * has a score in UNLOCK_DISTINCT_GAMES different games. XP, per-ship levels
 * and cross-game power-ups are reserved fields for the next iteration —
 * the D1 columns exist, no logic reads them yet.
 */

export interface ShipColors {
  /** Main hull fill / stroke. */
  hull: string
  /** Edges, wings, secondary trim. */
  trim: string
  /** Engine glow, shadows, bolts. */
  glow: string
  /** Cockpit core. */
  cockpit: string
}

export interface ShipDef {
  id: string
  /** Display name, uppercase on the board. */
  name: string
  /** One line under the name in the Hangar. */
  tagline: string
  colors: ShipColors
  /**
   * Geometry variant. 2D games branch on this for the silhouette;
   * the shared three.js builders in ./three.ts switch on it too.
   */
  variant: 'dart' | 'vandal'
  /** Reserved for the XP iteration — no reader yet. */
  xpSlots: number
  /** Reserved for the cross-game power-up iteration — no reader yet. */
  powerupSlots: number
}

export const SHIPS: readonly ShipDef[] = [
  {
    id: 'dart',
    name: 'Dart',
    tagline: 'Light interceptor · always ready',
    colors: { hull: '#2ff3ff', trim: '#2ff3ff', glow: '#2ff3ff', cockpit: '#ffffff' },
    variant: 'dart',
    xpSlots: 3,
    powerupSlots: 2,
  },
  {
    id: 'vandal',
    name: 'Vandal',
    tagline: 'Heavy striker · wide wings · gold trim',
    colors: { hull: '#ffd23f', trim: '#ff2fa0', glow: '#ffd23f', cockpit: '#ffffff' },
    variant: 'vandal',
    xpSlots: 3,
    powerupSlots: 2,
  },
] as const

export const SHIP_IDS = SHIPS.map(s => s.id)

/** The ship a fresh player flies. */
export const STARTER_SHIP = 'dart'

/** Distinct games with a score needed to unlock the second ship. */
export const UNLOCK_DISTINCT_GAMES = 4

export function shipById(id: unknown): ShipDef | undefined {
  return typeof id === 'string' ? SHIPS.find(s => s.id === id) : undefined
}

export function isShipId(id: unknown): id is string {
  return typeof id === 'string' && SHIPS.some(s => s.id === id)
}

/**
 * Which ships a player with scores in `distinctGames` different games
 * may fly. The starter is always in the list; the rest unlock at
 * UNLOCK_DISTINCT_GAMES.
 */
export function unlockedShipIds(distinctGames: number): string[] {
  if (distinctGames >= UNLOCK_DISTINCT_GAMES) return [...SHIP_IDS]
  return [STARTER_SHIP]
}

export function isShipUnlocked(id: string, distinctGames: number): boolean {
  return unlockedShipIds(distinctGames).includes(id)
}

/** 'locked' / how many more games to try, for the Hangar UI. */
export function unlockProgress(distinctGames: number): { unlocked: boolean, remaining: number } {
  const remaining = Math.max(0, UNLOCK_DISTINCT_GAMES - distinctGames)
  return { unlocked: remaining === 0, remaining }
}

/** Per-ship state as the profile API reports it. */
export interface ShipState {
  id: string
  unlocked: boolean
  /** Reserved: cross-game XP, always 0 until the XP iteration. */
  xp: number
  /** Reserved: per-ship level, always 1 until the upgrade iteration. */
  level: number
}

export function shipStates(distinctGames: number): ShipState[] {
  const unlocked = new Set(unlockedShipIds(distinctGames))
  return SHIPS.map(s => ({ id: s.id, unlocked: unlocked.has(s.id), xp: 0, level: 1 }))
}

// ---------------------------------------------------------------------------
// Hangar technical specs, 3D hardpoints and local accent/trail flairs.
// Pure TS so the Hangar, Star Fox's 3D builder and Node tests share them.
// ---------------------------------------------------------------------------

export interface ShipSpecs {
  role: string
  frame: string
  armament: string
  /** 1..5 arcade stat pips. */
  speed: number
  armor: number
  firepower: number
  handling: number
}

export const SHIP_SPECS: Record<'dart' | 'vandal', ShipSpecs> = {
  dart: {
    role: 'INTERCEPTOR',
    frame: 'SWEPT ARWING',
    armament: 'TWIN PULSE',
    speed: 5,
    armor: 3,
    firepower: 3,
    handling: 5,
  },
  vandal: {
    role: 'HEAVY STRIKER',
    frame: 'WIDE DELTA',
    armament: 'TWIN + CHIN',
    speed: 4,
    armor: 5,
    firepower: 5,
    handling: 3,
  },
}

export function shipSpecs(id: unknown): ShipSpecs {
  const def = shipById(id) ?? SHIPS[0]!
  return SHIP_SPECS[def.variant]
}

export type Vec3Tuple = readonly [number, number, number]

export interface ShipHardpoints {
  /** Local-space weapon muzzle tips (nose points -Z). */
  muzzles: readonly Vec3Tuple[]
  /** Local-space primary engine nozzle. */
  engine: Vec3Tuple
  /** Extra Z offset in the Hangar viewer so wider hulls frame identically. */
  viewerZ: number
}

export const SHIP_HARDPOINTS: Record<'dart' | 'vandal', ShipHardpoints> = {
  dart: {
    muzzles: [
      [-3.1, 0.05, -1.1],
      [3.1, 0.05, -1.1],
    ],
    engine: [0, -0.05, 1.7],
    viewerZ: 0,
  },
  vandal: {
    muzzles: [
      [-4.1, 0.05, -1.1],
      [4.1, 0.05, -1.1],
      [0, -0.35, -1.4],
    ],
    engine: [0, -0.05, 1.7],
    viewerZ: 0.9,
  },
}

export function shipHardpoints(id: unknown): ShipHardpoints {
  const def = shipById(id) ?? SHIPS[0]!
  return SHIP_HARDPOINTS[def.variant]
}

/**
 * Custom accent/trail liveries in Neon Shrine's quantized palette.
 * `factory` keeps the ship's canonical colours; the others retint edges,
 * weapon tips, laser test-fire and thruster glow in the Hangar and Star Fox.
 */
export interface ShipFlair {
  id: string
  name: string
  /** Primary chip swatch shown in the Hangar selector. */
  swatch: string
  /** Secondary chip swatch for dual-tone preview. */
  accent: string
  /** Colour override, or null to keep the ship's canonical def.colors. */
  colors: ShipColors | null
}

export const SHIP_FLAIRS: readonly ShipFlair[] = [
  {
    id: 'factory',
    name: 'Factory',
    swatch: '#2ff3ff',
    accent: '#ffd23f',
    colors: null,
  },
  {
    id: 'neon',
    name: 'Neon Coast',
    swatch: '#ff2fa0',
    accent: '#2ff3ff',
    colors: { hull: '#2ff3ff', trim: '#ff2fa0', glow: '#ff2fa0', cockpit: '#fff4ff' },
  },
  {
    id: 'solar',
    name: 'Solar Flare',
    swatch: '#ffd23f',
    accent: '#ff8a3d',
    colors: { hull: '#ffd23f', trim: '#ff8a3d', glow: '#ffd23f', cockpit: '#fff1b0' },
  },
  {
    id: 'jade',
    name: 'Shrine Jade',
    swatch: '#3fd8b0',
    accent: '#b6ff4a',
    colors: { hull: '#3fd8b0', trim: '#b6ff4a', glow: '#3fd8b0', cockpit: '#fff4ff' },
  },
  {
    id: 'void',
    name: 'Void Violet',
    swatch: '#9a4ff0',
    accent: '#ff8ae0',
    colors: { hull: '#9a4ff0', trim: '#ff8ae0', glow: '#9a4ff0', cockpit: '#fff4ff' },
  },
] as const

export const FLAIR_IDS = SHIP_FLAIRS.map(f => f.id)
export const DEFAULT_FLAIR = 'factory'
export const SHIP_FLAIR_STORAGE_KEY = 'phareim.shipFlair'

export function flairById(id: unknown): ShipFlair | undefined {
  return typeof id === 'string' ? SHIP_FLAIRS.find(f => f.id === id) : undefined
}

export function isFlairId(id: unknown): id is string {
  return typeof id === 'string' && SHIP_FLAIRS.some(f => f.id === id)
}

/** Returns a ship def with the chosen flair colours applied (or `def` unchanged for factory/invalid). */
export function applyShipFlair(def: ShipDef, flairId: unknown): ShipDef {
  const flair = flairById(flairId)
  if (!flair || !flair.colors) return def
  return { ...def, colors: { ...flair.colors } }
}

/** Browser-safe sync read of the pilot's saved Hangar flair (`factory` on SSR or fresh browser). */
export function readShipFlair(): string {
  if (typeof localStorage === 'undefined') return DEFAULT_FLAIR
  try {
    const raw = localStorage.getItem(SHIP_FLAIR_STORAGE_KEY)
    if (raw && isFlairId(raw)) return raw
  } catch {
    // storage unavailable — keep factory trim
  }
  return DEFAULT_FLAIR
}

export function writeShipFlair(id: string): void {
  if (!isFlairId(id) || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(SHIP_FLAIR_STORAGE_KEY, id)
  } catch {
    // storage unavailable — live for this session only
  }
}
