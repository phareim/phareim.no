/**
 * Mossa's writing on the label (`ground.ts`): DO NOT ERASE, in strokes of a soft pencil as wide as a man, over the
 * five ruled lines. The last word has been rubbed out: it is there in an ink that is next to nothing now and stands in
 * full on Side B, which is then; and over everything lie the strokes of the rubber.
 */
import { rnd } from '../../forestSheets'
import { I } from './inks'

type Stroke = ReadonlyArray<readonly [number, number]>
/** Each letter on a field 0..10 wide and 0..14 high, written by somebody in a hurry. */
const LETTERS: Record<string, readonly Stroke[]> = {
  D: [[[1, 0.4], [0.8, 7], [1.1, 14]], [[0.2, 0.6], [5, 0.4], [8.6, 3], [9.4, 7.2], [7.8, 11.6], [4.4, 13.8], [0.4, 13.8]]],
  O: [[[5.4, 0.3], [2, 1.8], [0.4, 6], [1, 11], [4, 13.8], [7.6, 12.8], [9.6, 8.6], [9, 3.2], [6.4, 0.5], [4.4, 0.9]]],
  N: [[[1, 14], [1.2, 7], [0.8, 0.2]], [[0.9, 0.3], [4.8, 7.4], [8.8, 13.9]], [[8.9, 14], [9.2, 6], [9, 0]]],
  T: [[[0, 0.9], [5, 0.5], [10, 0]], [[5.1, 0.6], [4.8, 7], [5.2, 14]]],
  E: [[[1.2, 0.3], [0.8, 7], [1.1, 13.9]], [[0.8, 0.6], [5, 0.7], [9.2, 0]], [[0.9, 6.9], [4, 6.6], [7.6, 6.7]], [[0.8, 13.6], [5, 13.8], [9.6, 13.2]]],
  R: [[[1, 0.2], [0.9, 7], [1.2, 14]], [[0.6, 0.6], [5.4, 0.2], [8.8, 2.2], [8.4, 5.4], [5, 7.2], [1, 7.3]], [[4.2, 7.2], [6.6, 10.4], [9.6, 14]]],
  A: [[[0.2, 14], [2.6, 7], [5, 0]], [[5, 0], [7.4, 7], [9.8, 14]], [[1.8, 9], [5, 8.6], [8.6, 8.8]]],
  S: [[[9, 2], [6.4, 0.3], [2.8, 0.5], [0.8, 2.8], [1.8, 5.6], [5.4, 7], [8.8, 9], [9, 12], [6, 13.9], [2.4, 13.6], [0.2, 11.6]]],
}
/** The words: where each begins, tiles, and whether the rubber has been over it. */
const WORDS = [{ text: 'DO', x: 13.8, gone: false }, { text: 'NOT', x: 25, gone: false }, { text: 'ERASE', x: 41.6, gone: true }] as const
const TOP = 7.9
/** One field unit, px, across and down, and the pencil's half width. */
const SX = 5.6
const SY = 5.9
const NIB = 6.4
const STEP = 4.55 * 16

const X0 = 12 * 16
const Y0 = 6 * 16
const W = 59 * 16
const H = 11 * 16

export interface Writing { at(x: number, y: number): number }

let done: Writing | null = null

export function writing(): Writing {
  if (done) return done
  const px = new Uint8Array(W * H)
  const set = (x: number, y: number, c: number) => { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c }

  for (const word of WORDS) {
    ;[...word.text].forEach((ch, n) => {
      const ox = word.x * 16 + n * STEP - X0
      const oy = TOP * 16 - Y0 + (rnd(n, word.x | 0, 301) - 0.5) * 7
      const turn = (rnd(n, word.x | 0, 302) - 0.5) * 0.09
      LETTERS[ch]!.forEach((stroke, si) => {
        // Along the stroke a step at a time; the nib is flat and the lead is soft, so its edges and its ends are dry.
        for (let i = 1; i < stroke.length; i++) {
          const [ax, ay] = stroke[i - 1]!
          const [bx, by] = stroke[i]!
          const len = Math.hypot((bx - ax) * SX, (by - ay) * SY)
          for (let q = 0; q <= len; q += 1) {
            const k = q / len
            const gx = (ax + (bx - ax) * k) * SX
            const gy = (ay + (by - ay) * k) * SY
            const cx = ox + gx + gy * turn
            const cy = oy + gy - gx * turn
            const nib = NIB * (0.86 + 0.2 * Math.sin((q + si * 40 + n * 17) * 0.05))
            for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
              const d = Math.hypot(dx * 0.94 + dy * 0.2, dy) / nib
              if (d > 1) continue
              const X = Math.round(cx + dx)
              const Y = Math.round(cy + dy)
              // The paper's tooth shows through where the pencil pressed least.
              const tooth = rnd(X, Y, 303) * 0.6 + rnd(X >> 1, Y, 304) * 0.4
              if (d > 0.62 && tooth < (d - 0.62) * 1.9) continue
              const old = X >= 0 && Y >= 0 && X < W && Y < H ? px[Y * W + X]! : 0
              const deep = word.gone ? I.gone : I.ink
              if (old === deep) continue
              set(X, Y, tooth < 0.17 + d * 0.16 ? (word.gone ? I.goneL : I.inkL) : deep)
            }
          }
        }
      })
    })
  }

  // The rubber: a hand going back and forth over the last word, and once, a long way off, over nothing at all.
  const rubs: Array<[number, number, number, number]> = []
  for (let i = 0; i < 30; i++) rubs.push([41 + i * 0.86 + rnd(i, 1, 311), 7.7 + rnd(i, 2, 311) * 1.4, 4.4 + rnd(i, 3, 311) * 2.2, 1])
  for (let i = 0; i < 9; i++) rubs.push([26 + i * 1.5 + rnd(i, 4, 311) * 2, 13.6 + rnd(i, 5, 311) * 0.6, 1.2 + rnd(i, 6, 311), 0])
  for (const [rx, ry, len, hard] of rubs) {
    for (let q = 0; q < len * 16; q++) {
      const cx = (rx - q / 16 * 0.42) * 16 - X0
      const cy = ry * 16 + q - Y0
      for (let d = -5; d <= 5; d++) {
        const X = Math.round(cx + d)
        const Y = Math.round(cy + d * 0.3)
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue
        const n = rnd(X, Y >> 2, 312)
        const c = px[Y * W + X]!
        if (!c || c === I.rub || c === I.rubD) { if (n < 0.5 - Math.abs(d) * 0.05) px[Y * W + X] = Math.abs(d) > 3 ? I.rubD : I.rub }
        else if (!hard && n < 0.3 && c === I.ink) px[Y * W + X] = I.inkL
      }
    }
  }
  // What a rubber leaves.
  for (let i = 0; i < 90; i++) {
    const x = Math.floor((40 + rnd(i, 7, 313) * 28) * 16 - X0)
    const y = Math.floor((9 + rnd(i, 8, 313) * 6.4) * 16 - Y0)
    const bend = rnd(i, 9, 313) < 0.5 ? 1 : -1
    for (let k = 0; k < 4; k++) set(x + k, y + (k > 1 ? bend : 0), I.crumb)
  }

  return (done = { at: (x, y) => { const X = x - X0; const Y = y - Y0; return X >= 0 && Y >= 0 && X < W && Y < H ? px[Y * W + X]! : 0 } })
}
