/** The two fronts below the terrace, printed once in the building atlas. The
 * lamps and glass use the atlas's warm inks, so they light up with the town. */
import { TILE } from '../../types'
import type { BuildingBox } from './atlas8bit'

const INK = '#211933'
const TRIM = '#ffe5c7'
const SHADE = '#aa7a72'
const GOLD = '#ffb653'
const LIGHT = '#ffde80'
const BOOKS = ['#bf7156', '#6d988e', '#f39350', '#965977', '#df9b6c']

export function printTerraceFront(g: CanvasRenderingContext2D, b: BuildingBox) {
  const library = b.terrace === 'library'
  const entry = b.doorCols[0]
  if (entry === undefined) return
  const door = (entry + 0.5 - b.x0) * TILE
  const w = (b.x1 + 1 - b.x0) * TILE
  const roof = b.roofRows * TILE
  const put = (c: string, x: number, y: number, width = 1, height = 1) => {
    g.fillStyle = c
    g.fillRect(x, y, width, height)
  }
  g.save()
  g.translate(b.x0 * TILE, b.wallTopRow * TILE)
  // Six overlapping courses of slate. Each lip catches a thin line of sky.
  put('#202541', 0, -roof, w, roof)
  const slate = ['#434e77', '#48537a', '#404b72']
  for (let i = 0; i < roof / 8; i++) {
    const y = i * 8 - roof
    for (let x = (i % 2) * -4; x < w; x += 8) {
      const a = Math.max(x, 0)
      const width = Math.min(w, x + 7) - a
      put(slate[(i + (x + 4) * 13) % 3]!, a, y + 1, width, 7)
      put('#353f63', a, y + 1, width, 2)
      put('#59648d', a, y + 7, width)
    }
  }
  put('#7382a0', 0, -roof + 1, w, 2)
  put('#232440', 0, -3, w, 3)
  put('#8283a1', 0, -2, w)

  // Painted timber, a shadow under the eave and a stone foundation.
  const [board, seam, edge] = library
    ? ['#24626a', '#142d47', '#457d7d'] as const
    : ['#a23441', '#591e33', '#c5564c'] as const
  put(board, 0, 0, w, 32)
  for (let x = 0; x < w; x += 4) {
    put(seam, x, 0, 1, 26)
    put(edge, x + 1, 5, 1, 21)
  }
  put(INK, 0, 0, w, 3)
  put(seam, 0, 3, w, 2)
  put(INK, 0, 26, w, 6)
  put(SHADE, 0, 26, w)
  for (let x = 1; x < w; x += 8) put('#655574', x, 28, 7, 3)
  for (const x of [2, w - 5]) {
    put(SHADE, x, 3, 3, 24)
    put(TRIM, x, 4, 1, 22)
  }

  // A pair of large windows. Curtains and lamps at home, full shelves next door.
  for (const x of [Math.floor(door / 2) - 13, Math.floor((w + door) / 2) - 13]) {
    put(INK, x - 3, 5, 32, 21)
    put(SHADE, x - 2, 6, 30, 18)
    put(TRIM, x - 3, 6, 32)
    put('#582d30', x, 8, 26, 15)
    if (library) {
      for (const y of [11, 16, 21]) {
        for (let i = 0; i < 12; i++) {
          const h = 2 + (i + y) % 3
          put(BOOKS[(i * 7 + y + (i >> 2)) % BOOKS.length]!, x + 1 + 2 * i, y - h + 1, 2, h)
          put('#7b4243', x + 1 + 2 * i, y - h + 1, 1, h)
          if (i % 3 === 1) put(GOLD, x + 2 + 2 * i, y - 1)
        }
        put('#c5804f', x, y + 1, 26)
      }
    } else {
      put('#e67d43', x, 8, 26, 14)
      put(GOLD, x + 2, 12, 22, 9)
      // Gingham curtains, pulled back in the middle.
      for (let j = 0; j < 14; j++) {
        const fold = 2 + Math.floor(Math.abs(9 - j) / 2)
        for (let i = 0; i < fold; i++) {
          const c = (i % 3 === 0 || j % 3 === 0) ? '#ffc790' : '#b73d49'
          put(c, x + i, 8 + j)
          put(c, x + 25 - i, 8 + j)
        }
      }
    }
    put('#8d4435', x + 12, 8, 2, 15)
    put('#e5af82', x + 12, 8, 1, 15)
    put('#6f3832', x, 12, 26)
    put('#532530', x + 18, 18, 2, 5)
    put('#ed8545', x + 15, 16, 8, 4)
    put(LIGHT, x + 17, 15, 4, 3)
    put(LIGHT, x + 16, 17, 6, 2)
    put(TRIM, x - 3, 23, 32)
    put(SHADE, x - 2, 24, 30)
  }

  // The jambs flank the actual warp tile, including on the wider left house.
  put(INK, door - 11, 9, 22, 22)
  put(TRIM, door - 10, 10, 20, 20)
  put('#572736', door - 8, 11, 16, 19)
  put('#a25036', door - 7, 12, 14, 17)
  for (const dx of [-5, 1]) {
    for (const y of [13, 17]) put(LIGHT, door + dx, y, 4, 3)
    put('#642738', door + dx, 22, 4, 6)
    put('#9f442d', door + dx + 1, 23, 3, 5)
  }
  put(GOLD, door + 5, 21, 2, 2)
  put('#d3a086', door - 11, 30, 22)
  if (!library) {
    for (let i = 0; i < 15; i++) {
      const y = 2 + Math.floor(i / 2)
      for (const x of [door - i, door + i]) {
        put('#702939', x, y, 1, 11 - y)
        put(INK, x, y - 1)
        put(TRIM, x, y, 1, 2)
      }
    }
  }
  for (const x of library ? [door - 14, door + 14] : [door + 14]) {
    put(INK, x - 2, 13, 5, 8)
    put(GOLD, x - 1, 14, 3, 5)
    put(LIGHT, x, 15, 1, 3)
    put(INK, x, 11, 1, 2)
  }
  g.restore()
}
