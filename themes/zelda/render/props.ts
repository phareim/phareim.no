/**
 * What stands about indoors, drawn for the tile painter (`tiles.ts`, `labTiles.ts`) and cut out by the paper stage: lamps,
 * pillars, counters, the tape machine. Each may be 29 px tall: its foot is on the tile, its head reaches up over the next.
 */
import type { TileChar } from '../types'

type G = CanvasRenderingContext2D
type At = (dx: number, dy: number) => TileChar
const K = '#0b0616'

function r(g: G, c: string, x: number, y: number, w = 1, h = 1) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}

/** A light with a shade on a pole; the shade is lit in `col`. */
export function floorLamp(g: G, px: number, py: number, col?: string) {
  if (!col) {
    r(g, K, px + 4, py + 13, 8, 3)
    r(g, '#5a4a86', px + 5, py + 14, 6, 1)
    r(g, K, px + 6, py, 4, 13)
    r(g, '#8a78bc', px + 7, py, 1, 14); r(g, '#4a3c70', px + 8, py, 1, 14)
    return
  }
  for (let i = 0; i < 6; i++) {
    const half = 2 + Math.ceil(i / 2)
    const y = py - 5 + i
    r(g, K, px + 7 - half, y, half * 2 + 2, 1)
    r(g, col, px + 8 - half, y, half * 2, 1)
    // The bulb shows through the paper, in dots.
    if (i > 1) for (let x = 1 - half; x < half - 1; x++) if ((x + i) % 2 === 0) r(g, '#ffffff', px + 8 + x, y)
  }
  r(g, K, px + 5, py - 6, 6, 1)
  r(g, K, px + 2, py + 1, 12, 1)
  // Its cord.
  r(g, K, px + 11, py + 2, 1, 2); r(g, col, px + 11, py + 4)
}

/** The Shrine's fire: a bowl on a foot (`flame` undefined), and what burns in it. */
export function brazier(g: G, px: number, py: number, ink: { face: string; faceL: string; faceD: string }, flame?: { col: string; tall: number; lean: number }) {
  if (!flame) {
    r(g, K, px + 3, py + 12, 10, 4)
    r(g, ink.faceL, px + 4, py + 13, 8, 1); r(g, ink.faceD, px + 4, py + 14, 8, 1)
    r(g, K, px + 5, py + 6, 6, 7)
    r(g, ink.faceL, px + 6, py + 6, 1, 7); r(g, ink.face, px + 7, py + 6, 2, 7); r(g, ink.faceD, px + 9, py + 6, 1, 7)
    for (let i = 0; i < 5; i++) { const w = 14 - i * 2; r(g, K, px + 8 - w / 2, py + 2 + i, w, 1); if (i) r(g, i < 2 ? ink.faceL : ink.face, px + 9 - w / 2, py + 2 + i, w - 2, 1) }
    r(g, K, px + 1, py + 1, 14, 2); r(g, ink.faceL, px + 2, py + 1, 12, 1)
    return
  }
  const { col, tall, lean } = flame
  // (Tongues, widest at the coals.)
  const widths = [2, 4, 4, 6, 8, 8, 10]
  for (let i = 0; i < widths.length; i++) {
    const w = widths[i]!
    r(g, col, px + 8 - w / 2 + (i < 3 ? lean : 0), py - 6 - (i < 4 ? tall : 0) + i, w, 1 + (i === 3 ? tall : 0))
  }
  r(g, col, px + 3, py - 3); r(g, col, px + 12, py - 4 + tall)
  r(g, '#ffd0f0', px + 6, py - 2, 4, 3); r(g, '#ffffff', px + 7, py - 1, 2, 2); r(g, '#ffd0f0', px + 7 + lean, py - 4, 1, 2)
}

/** A stone pillar with a band of light round it. */
export function pillarIn(g: G, px: number, py: number, ink: { face: string; faceL: string; faceD: string }) {
  const slab = (y: number, h: number, x: number, w: number) => {
    r(g, K, px + x, py + y, w, h)
    r(g, ink.face, px + x + 1, py + y + 1, w - 2, h - 2)
    r(g, '#7a68b0', px + x + 1, py + y + 1, w - 2, 1)
  }
  r(g, K, px + 3, py - 4, 10, 16)
  for (let y = -4; y < 11; y++) for (let x = 4; x < 12; x++) {
    // Lit from the left, in dots; two flutes.
    const k = (x - 4) / 8
    r(g, x === 6 || x === 9 ? ink.faceD : k < 0.25 || (k < 0.55 && (x + y) % 2 === 0) ? '#7a68b0' : k > 0.85 ? ink.faceD : ink.faceL, px + x, py + y)
  }
  r(g, K, px + 3, py + 1, 10, 4)
  r(g, '#ff2fa0', px + 3, py + 2, 10, 1); r(g, '#8a1f6a', px + 3, py + 3, 10, 1)
  slab(-6, 3, 2, 12); slab(-9, 4, 1, 14)
  slab(10, 3, 2, 12); slab(12, 4, 1, 14)
}

/** Boards, a top one can lean on, and a line of light under it. */
export function counterFront(g: G, px: number, py: number, at: At) {
  const L = at(-1, 0) !== 'n'
  const R = at(1, 0) !== 'n'
  r(g, '#8e5566', px, py, 16, 4)
  for (let x = 0; x < 16; x++) { if (x % 2) r(g, '#a86a7c', px + x, py + 1); if (x % 7 === 3) r(g, '#6e3d4e', px + x, py + 2, 3) }
  r(g, '#c98a96', px, py, 16, 1); r(g, '#5a3040', px, py + 4, 16, 1); r(g, K, px, py + 5, 16, 1)
  for (let y = 6; y < 14; y++) for (let x = 0; x < 16; x++) r(g, x % 4 === 3 ? '#2a1426' : y < 8 && (x + y) % 2 ? '#3a2034' : '#5a3752', px + x, py + y)
  r(g, '#ff5fb8', px, py + 7, 16, 1)
  r(g, '#2a1426', px, py + 14, 16, 2)
  if (L) { r(g, K, px, py, 1, 16); r(g, '#8e5566', px + 1, py + 6, 1, 8) }
  if (R) r(g, K, px + 15, py, 1, 16)
}

/** A reel of tape, seven across. */
function reel(g: G, x: number, y: number, turn = 0) {
  r(g, '#c8b8a8', x + 1, y, 5, 7); r(g, '#c8b8a8', x, y + 1, 7, 5)
  r(g, '#40261f', x + 2, y + 1, 3, 5); r(g, '#40261f', x + 1, y + 2, 5, 3)
  r(g, '#fff6e4', x + 3, y + 3)
  if (turn % 2) { r(g, '#fff6e4', x + 2, y + 2); r(g, '#fff6e4', x + 4, y + 4); r(g, '#fff6e4', x + 4, y + 2); r(g, '#fff6e4', x + 2, y + 4) }
  else { r(g, '#fff6e4', x + 3, y + 1, 1, 5); r(g, '#fff6e4', x + 1, y + 3, 5, 1) }
}

/** A tape machine as tall as a man: two reels behind glass, its lamps, a label nobody has written on, a loudspeaker. */
export function tapeMachine(g: G, px: number, py: number) {
  r(g, K, px, py - 9, 16, 25); r(g, K, px + 2, py - 11, 12, 2)
  r(g, '#4a3a78', px + 1, py - 9, 14, 23); r(g, '#4a3a78', px + 3, py - 10, 10, 1)
  r(g, '#7a66b4', px + 1, py - 9, 1, 23); r(g, '#7a66b4', px + 3, py - 10, 10, 1); r(g, '#33265a', px + 14, py - 9, 1, 23)
  r(g, '#ff2fa0', px + 2, py - 8, 12, 1)
  r(g, K, px + 2, py - 7, 12, 9)
  r(g, '#120d24', px + 2, py - 6, 12, 7)
  reel(g, px + 1, py - 6); reel(g, px + 8, py - 6, 1)
  r(g, '#40261f', px + 5, py + 1, 6, 1)
  r(g, '#b6ff4a', px + 3, py + 3, 2, 1); r(g, '#ffd23f', px + 6, py + 3, 2, 1); r(g, '#ff2fa0', px + 9, py + 3, 2, 1); r(g, '#2a2148', px + 12, py + 3)
  r(g, '#e2d0ae', px + 3, py + 5, 10, 3); r(g, '#b89c86', px + 4, py + 6, 6, 1)
  for (let y = 9; y < 13; y++) for (let x = 3; x < 13; x++) if ((x + y) % 2) r(g, '#1b1232', px + x, py + y)
  r(g, K, px + 1, py + 14, 14, 2); r(g, '#33265a', px + 2, py + 14, 3, 1); r(g, '#33265a', px + 11, py + 14, 3, 1)
}

/** The lab's own: a rack with a drive in it (`turn`: which way its spokes stand), lamps drawn over it where they are. */
export function labRack(g: G, px: number, py: number, turn: number) {
  r(g, K, px, py - 10, 16, 26)
  r(g, '#3e4c78', px + 1, py - 9, 14, 24); r(g, '#8a9cd0', px + 1, py - 9, 14, 1); r(g, '#5a6ca4', px + 1, py - 8, 1, 22); r(g, '#28314f', px + 14, py - 8, 1, 22)
  r(g, K, px + 1, py - 7, 14, 9)
  reel(g, px + 1, py - 6, turn); reel(g, px + 8, py - 6, turn + 1)
  r(g, '#8a5c40', px + 4, py + 1, 8, 1)
  r(g, '#0b1424', px + 3, py + 3, 10, 5)
  for (let y = 10; y < 14; y += 2) r(g, '#28314f', px + 3, py + y, 10, 1)
  r(g, '#ffd23f', px + 3, py + 9, 2, 1)
  r(g, K, px + 1, py + 14, 14, 2)
}

/** A tube of cold light between two clamps (`lit`), and the stand it is on. */
export function tubeLamp(g: G, px: number, py: number, lit?: number) {
  if (lit === undefined) {
    r(g, K, px + 3, py + 12, 10, 4); r(g, '#5a6ca4', px + 4, py + 13, 8, 1); r(g, '#28314f', px + 4, py + 14, 8, 1)
    r(g, K, px + 5, py - 11, 6, 24)
    r(g, '#5a6ca4', px + 6, py - 10, 4, 2); r(g, '#5a6ca4', px + 6, py + 8, 4, 4); r(g, '#8a9cd0', px + 6, py - 10, 1, 2); r(g, '#8a9cd0', px + 6, py + 8, 1, 4)
    r(g, '#ffd23f', px + 6, py + 9, 2, 1); r(g, '#ffd23f', px + 9, py + 9, 1, 1)
    r(g, '#28465c', px + 6, py - 8, 4, 16)
    return
  }
  if (lit < 0.5) { r(g, '#4f7e94', px + 7, py - 8, 1, 16); return }
  r(g, '#5cf0ff', px + 6, py - 8, 4, 16); r(g, '#ffffff', px + 7, py - 7, 2, 14)
}

/** A steel bench, and what somebody left on it (`n`: a flask, a reel, papers, nothing). */
export function labBench(g: G, px: number, py: number, at: At, n: number) {
  r(g, '#8a96c4', px, py, 16, 4); r(g, '#dce4ff', px, py, 16, 1)
  for (let x = 0; x < 16; x += 2) r(g, '#a4b0dc', px + x, py + 1)
  r(g, '#5a6ca4', px, py + 3, 16, 1); r(g, K, px, py + 4, 16, 1)
  r(g, '#3e4c78', px, py + 5, 16, 9)
  for (let x = 0; x < 16; x++) if (x % 2) r(g, '#28314f', px + x, py + 5)
  r(g, '#5a6ca4', px + 2, py + 7, 12, 1); r(g, '#28314f', px + 2, py + 12, 12, 1); r(g, '#28314f', px + 13, py + 7, 1, 6)
  r(g, '#2ff3ff', px + 7, py + 9, 2, 1)
  r(g, '#1c2238', px, py + 14, 16, 2)
  if (at(-1, 0) !== 'n') r(g, K, px, py, 1, 16)
  if (at(1, 0) !== 'n') r(g, K, px + 15, py, 1, 16)
  if (n === 0) {
    r(g, K, px + 5, py - 7, 4, 3); r(g, K, px + 4, py - 4, 6, 2); r(g, K, px + 3, py - 2, 8, 3)
    r(g, '#a8dcdc', px + 6, py - 6, 2, 3); r(g, '#3fd8b0', px + 5, py - 3, 4, 1); r(g, '#3fd8b0', px + 4, py - 1, 6, 1); r(g, '#b6ff4a', px + 5, py - 2, 1, 1)
  } else if (n === 1) {
    r(g, K, px + 3, py - 8, 9, 9); reel(g, px + 4, py - 7)
  } else if (n === 2) {
    r(g, K, px + 2, py - 2, 11, 3); r(g, '#f4e8d0', px + 3, py - 1, 9, 1); r(g, '#d8c4a8', px + 4, py, 8, 1); r(g, '#ff3b5c', px + 4, py - 1, 2, 1)
  }
}
