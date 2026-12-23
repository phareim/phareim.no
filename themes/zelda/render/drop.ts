/**
 * What a drop looks like, in every land and on both sides of the tape: the ground is paper, and here it has been torn
 * through. A broken cream lip all the way round, a hard shadow under it, the ends of the plies below going down on the
 * sides one can see, each darker than the last, and then nothing. (The near side shows its lip only: the rest is under
 * the ground one stands on.) No ground anyone walks on has a cream edge or this black, and nothing in a hole has a
 * ground's colour, light or pattern.
 *
 * Pure: a pixel in, what lies there out. Who asks has the inks (`paintDrop`; `paper/zones/pw/ground.ts`).
 */

/** The ground still, the lip, its inner edge in shade; then for each ply its cut edge and its face; and from `VOID` up the dark, a px further from the edge a number. */
export const LIP = 1
export const LIP_D = 2
export const PLY = 3
export const PLIES = 3
export const VOID = 16

const hash = (x: number, y: number) => {
  const h = Math.imul((x * 374761393 + y * 668265263) ^ 0x5bd1e995, 1274126177)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
/** Smooth noise, 0..1, a cell every `n` px. */
const wave = (x: number, y: number, n: number) => {
  const X = Math.floor(x / n)
  const Y = Math.floor(y / n)
  const u = x / n - X
  const v = y / n - Y
  const row = (j: number) => hash(X, j) * (1 - u) + hash(X + 1, j) * u
  return row(Y) * (1 - v) + row(Y + 1) * v
}

/** The hole at (X, Y), px of the map, in a tile that is one; `solid`: is the tile that far from it ground? */
export function dropAt(X: number, Y: number, solid: (dx: number, dy: number) => boolean): number {
  const x = X & 15
  const y = Y & 15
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
    if (j < 1) wall = Math.min(wall, Math.max(across * 2.8, down))
  }
  // (No hand tears a square corner.)
  if (a < 8 && b < 8) edge = Math.min(edge, 8 - Math.hypot(8 - a, 8 - b))
  // Torn, not cut: in long bites, rough along them, and with a flap left hanging here and there.
  const back = wave(X, Y + 90, 9) * 4 - 1
  const at = edge - back - hash(X, Y) * 0.8
  const lip = 2 + wave(X, Y, 6) ** 2 * 5
  if (at <= 0) return 0
  if (at < lip) return at > lip - 1 ? LIP_D : LIP
  const deep = wall - back - lip - 2.6
  if (deep >= 0) for (let n = 0; n < PLIES; n++) {
    const d = deep - n * 4 - wave(X, n * 40, 6) * 2.4 + 1.2
    if (d < 4) return d < 0 && !n ? VOID : PLY + n * 2 + (d < 1 ? 0 : 1)
  }
  return VOID + Math.min(99, at | 0)
}

/** A tape let go of over a hole, px along it (0 to `long`) and across (0 its middle): how much of it is to be seen there, 0 none to 3; 4 its edge. */
export function slackAt(along: number, across: number, long: number, wide: number, k: number): number {
  const t = along / long
  // It goes limp over both banks, turns over once on its way down from each, and the dark has the middle of it.
  const near = Math.abs(t - 0.5)
  const light = near * 2.7 - 0.5 + (((along + across) & 1) - 0.5) * 0.2
  const turned = near < 0.33
  const e = wide * (0.16 + Math.min(0.3, Math.abs(near - 0.33) * 2.4)) - Math.abs(across - Math.sin(t * 6 + k * 2) * wide * 0.2)
  if (light <= 0 || e < 0) return 0
  const n = light < 0.22 ? 1 : light < 0.5 || turned ? 2 : 3
  return e < 1.2 ? (n > 1 ? 4 : 2) : e > 2.2 && e < 3.4 && !turned ? 1 : n
}

/** By what `dropAt` says, up to `VOID`. */
const INKS = ['', '#f6ead6', '#a48f92', '#94849a', '#332a42', '#5c5068', '#211b2e', '#3a3246', '#14101e']
export const DARK = '#04020a'

/** A tile of it on a canvas. `far`: the colour of something small a long way down. */
export function paintDrop(g: CanvasRenderingContext2D, px: number, py: number, tx: number, ty: number, solid: (dx: number, dy: number) => boolean, far = '#5a4478') {
  const near = Array.from({ length: 12 }, (_, i) => solid((i % 3) - 1, Math.floor(i / 3) - 2))
  const is = (dx: number, dy: number) => near[(dy + 2) * 3 + dx + 1]!
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = dropAt(tx * 16 + x, ty * 16 + y, is)
    if (!c) continue
    g.fillStyle = c < VOID ? INKS[c]! : DARK
    g.fillRect(px + x, py + y, 1, 1)
  }
  if (hash(tx, ty) > 0.66 && !near.slice(3).some((s, i) => s && i !== 4)) {
    g.fillStyle = far
    for (const x of [4, 7]) g.fillRect(px + x + Math.floor(hash(ty, tx) * 5), py + 9, 1, 1)
  }
}
