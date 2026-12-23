/**
 * What is printed on the tops of the walls indoors: boards in a house, dressed stone in the Shrine, plates in a lab. Four
 * tiles square, on the world's own pixels, over and over; beside it the one with a crack. Always lighter than the floor
 * below: dark inside a pale edge is what a drop looks like (`../drop.ts`).
 */
import { TILE } from '../../types'
import { makeCanvas } from '../sheet'
import { hash2 } from '../tiles'

const PX = TILE * 4
type Inks = readonly [base: string, light: string, dark: string, spot: string]
const INKS: Record<'interior' | 'dungeon' | 'lab' | 'cave', Inks> = {
  interior: ['#4a3670', '#5a4484', '#35265a', '#7a5ea4'],
  dungeon: ['#6050a2', '#7262b6', '#43367a', '#8c7cc8'],
  cave: ['#34427a', '#445492', '#24305c', '#6274b4'],
  lab: ['#43578e', '#5368a2', '#2e3c66', '#7e96c8'],
}

export function paintWallTops(canvas: HTMLCanvasElement, kind: string, look: string | undefined): void {
  const g = canvas.getContext('2d')!
  const lab = look === 'lab'
  const [base, light, dark, spot] = INKS[lab ? 'lab' : look === 'cave' ? 'cave' : kind === 'dungeon' ? 'dungeon' : 'interior']
  const dot = (c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
  dot(base, 0, 0, PX, PX)
  // Courses eight px deep; a piece is as long as its kind of thing is.
  const long = lab ? 16 : kind === 'dungeon' ? 16 : 32
  for (let row = 0; row < PX / 8; row++) {
    const y = row * 8
    const off = lab ? 0 : (row * (kind === 'dungeon' ? 8 : 13)) % long
    for (let n = 0; n < PX / long; n++) {
      const x0 = n * long + off
      const at = (x: number) => (x0 + x) % PX
      const k = hash2(n, row, 71)
      // Its light comes in dots, more of them towards its upper edge; every third piece is a shade lighter.
      for (let y1 = 1; y1 < 7; y1++) for (let x = 1; x < long; x++) if ((x + y1 + row) % 2 === 0 && (y1 === 1 || (k > 0.62 && (x % 4 < 2 || y1 < 4)))) dot(light, at(x), y + y1)
      for (let x = 1; x < long - 1; x++) dot(light, at(x), y)
      for (let y1 = 0; y1 < 8; y1++) dot(dark, at(0), y + y1)
      if (lab) { dot(spot, at(2), y + 2); dot(spot, at(long - 2), y + 2) }
      else if (k < 0.3) { dot(dark, at(4 + Math.floor(k * 30)), y + 4, 2); dot(spot, at(5 + Math.floor(k * 30)), y + 3) }
    }
    dot(dark, 0, y + 7, PX)
  }
  // One tile more: the piece that has a crack in it.
  g.drawImage(canvas, 0, 0, TILE, PX, PX, 0, TILE, PX)
  for (let y = 0; y < PX; y += TILE) for (const [x, y1, w, h] of [[7, 1, 1, 4], [6, 5, 1, 3], [8, 5, 2, 1], [9, 6, 1, 4], [5, 8, 1, 3], [4, 11, 1, 3], [10, 10, 2, 1]] as const) dot('#05030c', PX + x, y + y1, w, h)
}

export const wallTopCanvas = (): HTMLCanvasElement => makeCanvas(PX + TILE, PX)
/** Tiles after which the print comes again. */
export const WALL_TOP_TILES = 4
