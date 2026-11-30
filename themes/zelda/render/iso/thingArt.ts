/**
 * The things drawn by hand for the isometric view (part 23, roadside lanterns/camp pieces, and the ferry) are now
 * shipped as the pinned `things` PNG art pack (`artIndex.ts`, `artPack.ts`, baked by `scripts/zelda-lab/art-pack.mjs`).
 * This module keeps the `ThingArt` record shape for the baking tools and tests, and an empty `THING_ART` stub.
 */
export interface ThingArt {
  w: number
  h: number
  ax: number
  ay: number
  src?: Record<string, string>
  pal: Record<string, string>
  glow: Record<string, number>
  rows: string[]
  /** A pixel edit of another thing's drawing (a frame): its normals and depth are that one's. */
  like?: string
  npal?: string[]
  nrows?: string[]
  deep?: string
}

export const THING_ART: Record<string, ThingArt> = {}
