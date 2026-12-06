/**
 * The world's named colours in this look. World data names a `Tone`
 * (`types.ts`); a view with another palette brings its own table.
 */
import type { Ambience, Tone } from '../types'

export const TONES: Record<Tone, string> = {
  pink: '#ff2fa0',
  cyan: '#2ff3ff',
  violet: '#9a4ff0',
  gold: '#ffd23f',
  rose: '#ff5fd0',
  teal: '#6ff6ff',
  lilac: '#c87ae0',
  amber: '#ffb13f',
  fire: '#ff8a3d',
  cream: '#fff1b0',
  ice: '#bfefff',
  red: '#ff3b5c',
}

/** Light-map base colour of a room that names its own light level. */
export const AMBIENCE: Record<Ambience, string> = {
  dim: '#8a76b8',
  // A warm room of sandstone (the Examination).
  sandstone: '#b89a8a',
  // Cozy warm reading-lamp plum-amber (the town Library).
  library: '#b494a8',
}
