/**
 * The long exterior wooden staircase climbing the outside east wall of Petter's
 * house in the Neon Coast (`overworld`, col 23, rows 1–7).
 * Shared by the Paper Theatre elevation helper (`atlas8bit.ts`), the 3D stair
 * mesh (`zones/coast.ts`), and the shell's walk-up/walk-down handoff (`Zelda.vue`).
 */
export const HOUSE_STAIRS = {
  col: 23,
  topRow: 1,
  bottomRow: 7,
  topY: 2.35,
  bottomY: 0.07,
  /** Hero Y below which walking up transitions seamlessly onto the homepage. */
  ascendY: 1.42,
  /** Where the hero starts at the top of the stairs when walking down from the homepage. */
  spawnX: 23.5,
  spawnY: 1.72,
} as const

/**
 * Exact 3D elevation on Petter's long exterior house stairs, or null anywhere
 * outside the staircase corridor (`overworld`, col 23, rows 1–7).
 */
export function houseStairY(mapId: string, tileX: number, tileY: number): number | null {
  if (mapId !== 'overworld') return null
  if (Math.floor(tileX) !== HOUSE_STAIRS.col) return null
  const zTop = HOUSE_STAIRS.topRow
  const zBot = HOUSE_STAIRS.bottomRow + 1
  if (tileY < zTop || tileY > zBot) return null
  const frac = Math.max(0, Math.min(1, (zBot - tileY) / (zBot - zTop)))
  return HOUSE_STAIRS.bottomY + frac * (HOUSE_STAIRS.topY - HOUSE_STAIRS.bottomY)
}
