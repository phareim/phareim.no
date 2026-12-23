/**
 * What a map's own set pieces draw in place of the tiles' usual picture (`zones/`), by map id. Read by the atlas and the
 * terrain, so a thing is never there twice, not even before its zone's chunk has come.
 */
export interface Handmade {
  /** Tiles that get no cutout of their own. */
  tiles?: string
  /** Its houses are built by the zone. */
  houses?: true
  /** Roads lie level with the ground (their edge is drawn, not cut). */
  level?: true
  /** Its walls are built by the zone. */
  walls?: true
}

export const HANDMADE: Readonly<Record<string, Handmade>> = {
  paperwood: { tiles: 'IZ', houses: true, level: true },
  bindery: { tiles: '[noMS', walls: true, level: true },
}
