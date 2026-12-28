/**
 * The tile painter's inks (`../tiles.ts`), as the coast wears them, and what a land may put in their place: a `Look` is
 * one land's stock of paper, keyed as the game keys a map's look (`MapDef.look`) in `index.ts`. Both sides of the tape
 * are painted from them. A name left out is the coast's. (The woods' inks are `../paper/forestInk.ts`'s, the MAP page's
 * `../worldMap.ts`'s `CHART_INKS`, the labs' own tiles `../labTiles.ts`'s.)
 */

import type { TileChar } from '../../types'

/** Out of doors. */
export const OPEN = {
  g0: '#245573', g1: '#2d6682', g2: '#1b4560', g3: '#163a52', blade: '#3f8fa8', tip: '#6fd2d6',
  path: '#7d4d7c', pathL: '#9b6593', pathD: '#5e3862', pebble: '#b784ad', pathRim: '#4a2a50',
  canopyD: '#0f3445', canopyM: '#1b5763', canopyL: '#2a8579', canopyH: '#5fd6b8', rim: '#d0509e', trunk: '#3a2240', trunkD: '#24142c',
  rock: '#5b4b8e', rockL: '#7a68b0', rockD: '#3a2c66', rockDD: '#271c4a', plateau: '#1d4560', plateauL: '#2a5a76',
  water: '#123372', waterD: '#0b2358', bank: '#2b55a4', foam: '#7ce4ff',
  wood: '#6e3d4e', woodL: '#8e5566', woodD: '#472536',
  roof: '#8c2e72', roofL: '#b8468f', roofD: '#5a1c4c', wall: '#3b2b62', wallL: '#4f3c7e', wallD: '#271c46', window: '#ffd23f',
  stone: '#6f6aa0', stoneL: '#9690c4', stoneD: '#443f72',
  bush: '#237a6c', bushL: '#46b595', bushD: '#12483f',
  sand: '#a8846a', sandL: '#c29c7c', sandD: '#866651', sandW: '#5e4a56',
  moonD: '#1a1f4c', moonM: '#27366e', moonL: '#3f58a4', moonH: '#86a2ff',
  bushO: '#0b2c2a', berry: '#ff5fd0', bloom: '#ff8ae0', tallD: '#15505a', tallM: '#23828a', tallL: '#56c9b8',
}
/** A dungeon's rooms. */
export const ROOMS = {
  floor: '#2b2553', floorL: '#332c61', grout: '#201a40', crack: '#1a1535',
  top: '#1f1a3c', topL: '#2c2552', topD: '#171230', face: '#3a2f70', faceL: '#4a3d88', faceD: '#271f50', neon: '#ff3fae', neonD: '#7a1a58', neonC: '#3ff0ff',
  moss: '#3fd8b0',
}
/** Indoors. */
export const INSIDE = {
  floor: '#4b2c44', floorL: '#5a3752', floorD: '#3a2034', wall: '#2b1c40', wallL: '#3d2a58', trim: '#ff5fb8', rug: '#8a2a6a', rugL: '#b03a88',
}

export type OpenInk = typeof OPEN
export type RoomInk = typeof ROOMS
export type InsideInk = typeof INSIDE

/** 0 to 1 while `v` goes from a to b, gently at both ends (for a `gaze`). */
export const ramp = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

export interface Look {
  open?: Partial<OpenInk>
  rooms?: Partial<RoomInk>
  inside?: Partial<InsideInk>
  /** How many of the crowns out of doors are the violet kind, 0 to 1 (the coast: about a third). */
  moonlit?: number
  /** The top of a cut wall in the paper engine. */
  wallCap?: string
  /** The rows of cut waves on its water: the sheet, its shade, its light, its crest. */
  waves?: { base: string; deep: string; light: string; foam: string }
  /** The two rows of hills behind its north rim, by day and dusk. */
  hills?: { back: string; front: string }
  /** What its paper is lit with: this much of the key light is this colour. */
  key?: { color: string; k: number }
  /** Its indoor light, times this: 1 unless said. (Lights the floors and everybody on them alike.) */
  fill?: number
  /** A light the hero has with him wherever he goes in it, so that he is never the dimmest thing in a room. */
  hero?: { color: string; r: number; a: number }
  /** How the camera looks into its rooms: this much lower than in others (degrees), this much further off (times), and
   *  so far north of the room's middle (tiles) with the hero at its north wall and at its south. */
  stage?: { low: number; far: number; north: readonly [number, number] }
  /** Fireflies over its grass after dark, 1 as many as in the Wildwood. */
  fireflies?: number
  /** Paints a tile itself, in place of the stock's painter: true when it did. `at` is the tile that far away. */
  paint?(g: CanvasRenderingContext2D, pass: 'base' | 'objects', t: TileChar, px: number, py: number, tx: number, ty: number, at: (dx: number, dy: number) => TileChar): boolean
  /** Tiles that the look's own zone (`../paper/zones/`) stands up: the engine raises neither a wall nor a card there. */
  zone?(t: TileChar, tx: number, ty: number): boolean
  /** How many tiles further north the camera looks while the hero is at (x, y), in a view wider than it is tall. */
  gaze?(x: number, y: number): number
  /** The colour of the lamp on a tile. */
  lamp?(tx: number, ty: number): string
}
