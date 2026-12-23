/**
 * What a drop looks like, in every land and on both sides of the tape: the ground is paper, and here it has been torn
 * through. A broken cream lip all the way round, a hard shadow under it, the ends of the plies below going down on the
 * sides one can see, each darker than the last, and then nothing. (The near side shows its lip only: the rest is under
 * the ground one stands on.) No ground anyone walks on has a cream edge or this black, and nothing in a hole has a
 * ground's colour, light or pattern.
 *
 * Pure: a pixel in, what lies there out. Who asks has the inks (`paintDrop`; `paper/zones/pw/ground.ts`).
 */

import { hash2, noise } from './tiles'

/** The ground still (0; `RIM`: its last pixel), the lip, its inner edge in shade; then for each ply its cut edge and its face; and from `VOID` up the dark, a px further from the edge a number. */
export const RIM = -1
export const LIP = 1
export const LIP_D = 2
export const PLY = 3
const PLIES = 3
export const VOID = 16

/** The hole at (X, Y), px of the map, in a tile that is one; `solid`: is the tile that far from it ground? */
export function dropAt(X: number, Y: number, solid: (dx: number, dy: number) => boolean): number {
  const x = X & 15
  const y = Y & 15
  // (A hole a tile wide is torn finer, one two tiles deep a little so, or its edges would fill it.)
  const low = solid(0, -1) && solid(0, 1)
  const slim = low || (solid(-1, 0) && solid(1, 0))
  const fine = slim ? 0.5 : (solid(0, -1) && solid(0, 2)) || (solid(0, -2) && solid(0, 1)) ? 0.7 : 1
  let edge = 99
  let wall = 99
  let [a, b] = [99, 99]
  for (let j = -2; j < 2; j++) for (let i = -1; i < 2; i++) {
    if (!(i || j) || !solid(i, j)) continue
    const across = i < 0 ? x + 1 : i > 0 ? 16 - x : 0
    const down = j < 0 ? y - 15 - j * 16 : j > 0 ? 16 - y : 0
    edge = Math.min(edge, Math.hypot(across, down))
    if (!j) a = Math.min(a, across)
    if (!i) b = Math.min(b, down)
    // (The sides are seen from above: foreshortened.)
    if (j < 1) wall = Math.min(wall, Math.max(across * (fine < 1 ? 2.8 : 1.8), down))
  }
  // (No hand tears a square corner; and a small hole with corners would be a hatch.)
  const r = slim ? 7 : 8 * fine
  if (a < r && b < r) edge = Math.min(edge, r - Math.hypot(r - a, r - b))
  // Torn, not cut: in long bites, rough along them, and with a flap left hanging here and there.
  const back = (noise(X, Y + 90, 9) * 4 - 1) * fine
  const at = edge - back - hash2(X, Y) * 0.8
  const lip = 2 + noise(X, Y, 6) ** 2 * 5 * fine
  if (at <= 0) return at > -1.2 ? RIM : 0
  if (at < lip) return at > lip - 1 ? LIP_D : LIP
  const deep = wall - back - lip - 2.6
  if (deep >= 0) for (let n = 0; n < (low ? 1 : fine < 1 ? 2 : PLIES); n++) {
    const d = deep / fine - n * 4 - noise(X, n * 40, 6) * 2.4 + 1.2
    if (d < 4) return d < 0 && !n ? VOID : PLY + n * 2 + (d * fine < 1 ? 0 : 1)
  }
  return VOID + Math.min(99, at | 0)
}

/** By what `dropAt` says, up to `VOID`. */
const INKS = ['', '#f6ead6', '#a48f92', '#94849a', '#332a42', '#5c5068', '#211b2e', '#3a3246', '#14101e']
export const DARK = '#04020a'

/** A tile of it on a canvas. `far`: the colour of something small a long way down. */
export function paintDrop(g: CanvasRenderingContext2D, px: number, py: number, tx: number, ty: number, solid: (dx: number, dy: number) => boolean, far = '#5a4478') {
  const near = Array.from({ length: 15 }, (_, i) => solid((i % 3) - 1, Math.floor(i / 3) - 2))
  const is = (dx: number, dy: number) => near[(dy + 2) * 3 + dx + 1]!
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = dropAt(tx * 16 + x, ty * 16 + y, is)
    if (c < LIP) continue
    g.fillStyle = c < VOID ? INKS[c]! : DARK
    g.fillRect(px + x, py + y, 1, 1)
  }
  if (hash2(tx, ty) > 0.66 && !near.slice(3, 12).some((s, i) => s && i !== 4)) {
    g.fillStyle = far
    for (const x of [4, 7]) g.fillRect(px + x + Math.floor(hash2(ty, tx) * 5), py + 9, 1, 1)
  }
}
