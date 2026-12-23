import type { Look } from './base'

/** The hole under THE HEADS, tiles: the one in the wood that is steel all round, and sunk. */
export const underHeads = (tx: number, ty: number) => tx >= 42 && tx <= 53 && ty >= 46 && ty <= 51

/** On the road before THE HEADS one looks up at them: this far north, tiles. */
const HEADS_UP = 3.1
const ramp = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

/**
 * The Paperwood (`look: 'paper'`), and the Bindery's one room: warm stock, manila and cardboard under a held dusk, the
 * road through it brown tape. The paper view draws both maps' ground and landmarks in inks of their own
 * (`render/paper/zones/pw/inks.ts`) and the wood in `forestInk.ts`; from here it takes the light, and the simpler
 * views, the map page and the small map take everything.
 */
export const PAPER: Look = {
  open: {
    g0: '#4e4a5e', g1: '#5e576a', g2: '#403d54', g3: '#322e48', blade: '#8a7f86', tip: '#c9b79a',
    path: '#6b4230', pathL: '#8a5a40', pathD: '#4c2c26', pebble: '#c08a5c',
    canopyD: '#29363f', canopyM: '#407c68', canopyL: '#7cbc9a', canopyH: '#fff4de', rim: '#e0905c',
    rock: '#8a6a5a', rockL: '#c9a184', rockD: '#5a4048', rockDD: '#3a2838',
    bush: '#5c7c64', bushL: '#9cc49a', bushD: '#344a48',
    sand: '#c9ab84', sandL: '#e4cda6', sandD: '#a58763', bank: '#8a6f8c', foam: '#fff4de',
    moonD: '#3a2f52', moonM: '#5c4a78', moonL: '#8f74a6', moonH: '#f0d8e0',
  },
  inside: { floor: '#6a4a3e', floorL: '#7c5a4a', floorD: '#523730', wall: '#4a3440', wallL: '#66485a', trim: '#e0905c', rug: '#7a3a4c', rugL: '#a85a64' },
  moonlit: 0.34,
  wallCap: '#4a3440',
  hills: { back: '#7a5a72', front: '#4c3a58' },
  key: { color: '#ffc890', k: 0.35 },
  fireflies: 0.6,
  gaze: (x, y) => HEADS_UP * ramp(33, 38, x) * ramp(63, 58, x) * ramp(50.6, 52.2, y) * ramp(60, 57, y),
  drawnHole: (tx, ty) => !underHeads(tx, ty),
}
