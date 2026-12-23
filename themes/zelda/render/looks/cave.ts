import { hash2 } from '../tiles'
import type { Look } from './base'

const [ROCK, LIT, LOW, DEEP, EDGE] = ['#2c3560', '#46548c', '#1f2648', '#131831', '#7484bc']

/** The hole by the lake: rock round it and rock to walk on, and neither has been near a carpenter. */
export const CAVE: Look = {
  inside: { floor: '#262c50', floorL: '#343d68', floorD: '#1b2040', wall: LOW, wallL: ROCK, trim: LIT },
  paint(g, pass, t, px, py, tx, ty, at) {
    const r = (c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(px + x, py + y, w, h) }
    if (t === '#') {
      if (pass === 'base') return true
      // Lumps, one behind another: each lit from above in dots, dark where it goes in under the next.
      r(LOW, 0, 0, 16, 16)
      for (let row = 0; row < 3; row++) for (let i = -1; i < 3; i++) {
        const x0 = i * 8 + Math.floor(hash2(tx * 2 + i, ty * 3 + row, 5) * 4)
        const y0 = row * 5 + Math.floor(hash2(tx * 2 + i, ty * 3 + row, 6) * 3)
        for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) {
          const X = x0 + x
          if (X < 0 || X > 15 || y0 + y > 15 || (y === 0 && (x < 2 || x > 6)) || (x === 0 && y > 3)) continue
          r(y === 0 ? EDGE : x === 8 || y === 5 ? DEEP : y < 3 && (x + y) % 2 === 0 ? LIT : ROCK, X, y0 + y)
        }
      }
      if (at(0, 1) !== '#') r(DEEP, 0, 14, 16, 2)
      return true
    }
    if (pass === 'objects' || t === 'D') return false
    r('#262c50', 0, 0, 16, 16)
    // Worn stone: a few flat stones a tile, no two alike, grit between.
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 8 + Math.floor(hash2(tx, ty, i) * 3)
      const y = (i >> 1) * 8 + Math.floor(hash2(tx, ty, i + 4) * 3)
      const w = 4 + Math.floor(hash2(tx, ty, i + 8) * 2)
      const h = 3 + Math.floor(hash2(tx, ty, i + 12) * 2)
      r('#1b2040', x, y + 1, w + 1, h); r('#2f3760', x, y, w, h); r('#3d4774', x + 1, y, w - 2)
    }
    if (hash2(tx, ty, 30) > 0.7) r('#1b2040', 7 + (tx % 3), 7, 2)
    if (at(0, -1) === '#') { r('#131831', 0, 0, 16, 2); for (let x = 0; x < 16; x += 2) r('#131831', x + (ty % 2), 2) }
    return true
  },
}
