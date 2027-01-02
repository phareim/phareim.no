/**
 * The top of Petter's house: the roof terrace the front page stands on, and the flight of stairs that runs from it down
 * through the house and out of a doorway onto the plaza (`overworld`). One set of measures for the ground's height
 * (`render/paper/atlas8bit.ts`), what is built there (`render/paper/zones/house.ts`), the flat picture (`render/tiles.ts`)
 * and the shell, which shows the front page while the hero is up here (`Zelda.vue`, docs/games/portal.md).
 *
 * Tiles throughout; x and z are the map's own columns and rows, y is up.
 */

/** The terrace: two rows deep, over the house and the library beside it. */
export const TERRACE = { x0: 15, x1: 31, z0: 1, z1: 3, y: 3 } as const

/** How far the floor and its railing stand out over the front. */
export const TERRACE_LIP = 0.28

/** The flight: two tiles wide, as deep as the house. The last of it runs under the roof, from `cover` to the doorway at `z1`. */
export const STAIRS = { x0: 22, x1: 24, z0: 3, z1: 8, foot: 0.07, steps: 13, cover: 6.45 } as const

export const STAIR_MID = (STAIRS.x0 + STAIRS.x1) / 2
export const STAIR_RISE = (TERRACE.y - STAIRS.foot) / STAIRS.steps
export const STAIR_TREAD = (STAIRS.z1 - STAIRS.z0) / STAIRS.steps

/** Where a visit begins: at the head of the stairs. */
export const HOME_SPOT = { x: STAIR_MID, y: 2.5 } as const
/** Where the stairs let the hero out. */
export const FOOT_SPOT = { x: STAIR_MID, y: 8.9 } as const

export const onTerrace = (x: number, z: number) => x >= TERRACE.x0 && x < TERRACE.x1 && z >= TERRACE.z0 && z < TERRACE.z1
export const onStairs = (x: number, z: number) => x >= STAIRS.x0 && x < STAIRS.x1 && z >= STAIRS.z0 && z < STAIRS.z1

const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }

/** Which step the hero is on, 0 at the head; -1 off the stairs. A change is a footfall. */
export const stepAt = (x: number, z: number) => (onStairs(x, z) ? Math.floor((z - STAIRS.z0) / STAIR_TREAD) : -1)

/**
 * How high the ground is up here, or null where it is the map's own. A step is level and the foot comes down at its
 * edge, so walking the flight goes step by step; it is no ramp.
 */
export function houseY(mapId: string, x: number, z: number): number | null {
  if (mapId !== 'overworld') return null
  if (onTerrace(x, z)) return TERRACE.y
  // (The floor goes on to the railing: whoever stands close behind it is drawn a little in front of his feet.)
  if (onTerrace(x, z - TERRACE_LIP) && !onStairs(x, z)) return TERRACE.y
  if (!onStairs(x, z)) return null
  const at = (z - STAIRS.z0) / STAIR_TREAD
  const i = Math.floor(at)
  return TERRACE.y - STAIR_RISE * (i + ease((at - i - 0.5) / 0.5))
}

/** How much of the front page is up, 1 on the terrace to 0 near the foot of the stairs: the page rolls off as the hero walks down. */
export function frontOf(mapId: string, x: number, z: number): number {
  if (mapId !== 'overworld' || !(onTerrace(x, z) || onStairs(x, z))) return 0
  return 1 - ease((z - STAIRS.z0 - 0.2) / (STAIRS.z1 - STAIRS.z0 - 1.4))
}

/** The front page's signs along the back of the terrace: one per profile in `homepage.html`, handed over by the page (`portal/Landing.vue`). */
export const SIGNS: { icon: string; color: string }[] = []
/** How far apart the signs stand (the page sets it by the screen's width), and the one the hero is at (-1: none). */
export const signs = { gap: 2.4, at: -1 }
export const SIGN_Z = 1.2
export const signX = (i: number) => STAIR_MID + (i - (SIGNS.length - 1) / 2) * signs.gap
/** While walking between two signs, keep the last one until the next takes over. */
export function signAt(x: number, z: number, previous = -1): number {
  if (!onTerrace(x, z) || z > 1.95) return -1
  const reach = signs.gap * 0.45
  for (let i = 0; i < SIGNS.length; i++) if (Math.abs(x - signX(i)) < reach) return i
  // Only an internal gap beside the previous sign can carry its text.
  if (previous >= 0 && x > signX(0) && x < signX(SIGNS.length - 1)
    && Math.abs(x - signX(previous)) < signs.gap) return previous
  return -1
}
