/**
 * Places somebody lives in: which of their tiles `../paper/zones/rooms/homes.ts` stands up itself, and what they are
 * papered and floored with. (They come with the rooms' cards, `../paper/zones/rooms.ts`: until those are here a table is
 * a table.)
 */
import { dither } from '../foes/cutout'
import type { Look } from './base'
import { near, way } from './worn'

const T = 16
type G = CanvasRenderingContext2D
const dot = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

// ---- The Keeper's hut ----------------------------------------------------------------------------------------------

const [BOARD, BOARD_L, SEAM, TROD] = ['#553633', '#64423a', '#3c2628', '#8a6250']
/** From the door to the supper table, and from there to the board he draws at. */
const trodden = (x: number, y: number) => Math.max(near(way(x, y, 6.5, 8, 6.6, 5.4), 0.7, 0.2), near(way(x, y, 6.6, 5.4, 8.6, 4.1), 0.7, 0.25), 0.8 * near(way(x, y, 6.4, 5.2, 3.3, 2.6), 0.75, 0.25))

function boards(g: G, px: number, py: number, tx: number, ty: number, underWall: boolean) {
  dot(g, BOARD, px, py, T, T)
  // Four planks to a tile, each laid from wall to wall in lengths.
  for (let i = 0; i < 4; i++) {
    const row = ty * 4 + i
    if (row % 3 === 0) dot(g, BOARD_L, px, py + i * 4, T, 1)
    dot(g, SEAM, px, py + i * 4 + 3, T, 1)
    const joint = (row * 23) % 48 - (tx % 3) * T
    if (joint >= 0 && joint < T) dot(g, SEAM, px + joint, py + i * 4, 1, 3)
  }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (y % 4 !== 3 && dither(x, y, trodden(tx + x / T, ty + y / T) * 0.9)) dot(g, TROD, px + x, py + y)
  if (underWall) dot(g, '#241620', px, py, T, 2)
}
/** Wallpaper he put up himself: a small sun to each length, every other one lower down. */
const SUN = ['..y.y..', '.......', 'y.ooo.y', '..ooo..', 'y.ooo.y', '.......', '..y.y..']
function suns(g: G, px: number, py: number, tx: number) {
  dot(g, '#4c3a56', px, py, T, T)
  dot(g, '#33253e', px, py, T, 1)
  for (let x = 0; x < T; x += 8) dot(g, '#443250', px + x, py + 1, 1, 10)
  SUN.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') dot(g, c === 'o' ? '#c88a4c' : '#8a6050', px + 5 + i, py + (tx % 2 ? 1 : 3) + j) }))
  dot(g, '#ffb45c', px, py + 11, T, 1)
  dot(g, '#33232c', px, py + 12, T, 4)
  for (let x = 2; x < T; x += 5) dot(g, '#46303a', px + x, py + 13, 3, 3)
}

export const HUT: Look = {
  inside: { wall: '#33253e', wallL: '#4c3a56', trim: '#ffb45c', rug: '#7a3040', rugL: '#a8505a' },
  // One kind of oil in all his lamps.
  lamp: () => '#ffb45c',
  zone: t => t === 'n' || t === 'S',
  paint(g, pass, t, px, py, tx, ty, at) {
    if (pass === 'objects') {
      if (t !== '#' || '#D'.includes(at(0, 1)) || ty > 0) return false
      suns(g, px, py, tx)
      return true
    }
    if ('#,D'.includes(t)) return false
    boards(g, px, py, tx, ty, at(0, -1) === '#')
    return true
  },
}

/** The two labs, where somebody sleeps in them: the DORMS' six bunks, and the bed in ROOM 11. (All four maps wear one look; no other has a bench on these tiles.) */
export const LAB: Look = {
  zone: (t, tx, ty) => t === 'n' && tx < 16 && ((ty === 13 && tx !== 7) || (ty === 19 && tx < 6) || ((ty === 2 || ty === 3) && (tx === 2 || tx === 3))),
}
