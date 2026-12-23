import type { Look } from './base'

/**
 * The Understory (`look: 'understory'`): the wood from behind. A room is a hole cut down through a stack of card, so
 * its floor is the lowest sheet, dull and printed through from the other side, and light only comes out of the gaps and
 * down through the holes. Each of the twelve rooms burns in a colour of its own; its scenery and its walls
 * (`../paper/zones/understory.ts`) take theirs from the same table.
 */

/** By room, west to east and north to south: what burns in the gaps, what burns now and then, the floor's two cards. */
export const ROOM_INKS: ReadonlyArray<readonly [glow: string, spark: string, floor: string, floorL: string]> = [
  ['#ffb45c', '#ff7a5c', '#302630', '#362b36'], ['#ff5cc8', '#8cf8f8', '#2c223b', '#322643'], ['#5ca8ff', '#ff9ade', '#1e2340', '#232a48'], ['#ff5a6e', '#ffc24a', '#261e32', '#2c233a'],
  ['#b08cff', '#8cf8f8', '#262343', '#2c294c'], ['#6ff6ff', '#ff9ade', '#202b46', '#25324e'], ['#ff9a4c', '#8cf8f8', '#2e2536', '#342b3e'], ['#ffd070', '#9cb6ff', '#26283e', '#2c2e46'],
  ['#ff7aa8', '#ffc24a', '#2e223a', '#342641'], ['#b4f078', '#ffb45c', '#232a3a', '#293042'], ['#3fe0c0', '#ffe08a', '#1d2b3b', '#223242'], ['#7dffb8', '#ff5cc8', '#1c2932', '#212f3a'],
]
const COLS = 4
const roomAt = (tx: number, ty: number) => Math.max(0, Math.min(2, Math.floor(ty / 12))) * COLS + Math.max(0, Math.min(COLS - 1, Math.floor(tx / 16)))
export const roomInk = (tx: number, ty: number) => ROOM_INKS[roomAt(tx, ty)]!

const hash = (x: number, y: number, k: number) => {
  let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const SEAM = '#120e21'
const VOID = '#05030c'
/** A card of the floor is this many tiles, and every other row of them is laid half a card over. */
const CARD_W = 4
const CARD_H = 3

const blend = (a: string, b: string, k: number) => {
  const [p, q] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)]
  return `#${[16, 8, 0].map(n => Math.round(((p >> n) & 255) * (1 - k) + ((q >> n) & 255) * k).toString(16).padStart(2, '0')).join('')}`
}
/** How thick a sheet is, px, seen down the far wall of a hole; how many of them can be told apart. */
const SHEET = 5
const SHEETS = 6
/**
 * A hole goes on down through the stack. Its sheets are contours: each turns every corner as one line, like the walls
 * overhead, and lies a step darker than the one above it, down to nothing. The far wall shows them whole and the side
 * walls foreshortened; of the near edge there is only the torn lip, for the rest of it is under the floor one stands on.
 * And at the bottom, far down, here and there, two small lights side by side.
 */
function hole(g: CanvasRenderingContext2D, px: number, py: number, tx: number, ty: number, glow: string, spark: string, solid: (dx: number, dy: number) => boolean) {
  const near = [-2, -1, 0, 1, 2].map(dy => [-1, 0, 1].map(dx => (dy || dx) && solid(dx, dy)))
  const is = (dx: number, dy: number) => near[dy + 2]![dx + 1]!
  const wave = (n: number, k: number) => Math.round((hash(n >> 2, k, 91) - 0.5) * 2.4)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const X = tx * 16 + x
    const Y = ty * 16 + y
    // How far down this pixel looks, by the wall it looks at: the nearest wins, and where two are as near is the mitre.
    let d = 99
    const wall = (across: number, down: number, dx: number, dy: number) => { if (is(dx, dy)) d = Math.min(d, Math.max(across, down)) }
    const [l, r] = [(x + wave(Y, tx)) * 1.7, (15 - x + wave(Y, tx + 1)) * 1.7]
    const n = y + wave(X, ty)
    wall(0, n, 0, -1); wall(0, n + 16, 0, -2)
    wall(l, 0, -1, 0); wall(r, 0, 1, 0)
    wall(l, n, -1, -1); wall(r, n, 1, -1); wall(l, n + 16, -1, -2); wall(r, n + 16, 1, -2)
    d = Math.max(0, d)
    const k = Math.floor(d / SHEET)
    const at = Math.floor(d) - k * SHEET
    let c = VOID
    if (k < SHEETS) {
      const deep = (k + 0.6) / SHEETS
      const lit = k < 2 && hash(X >> 3, k, 17) > 0.35
      c = at === 0 ? blend(k ? blend('#c9a6b4', glow, 0.35) : '#f0dcd8', VOID, deep * 0.95) : at === SHEET - 1 ? blend('#0b0716', VOID, deep) : at === 1 && lit ? blend(glow, VOID, 0.25 + deep * 0.6) : blend('#352a58', VOID, Math.min(1, deep * 1.05))
    }
    // The near lip: torn, and lit from below.
    const lip = 15 - y + Math.round(hash(X >> 1, ty, 23) * 1.6)
    if (is(0, 1) && lip < 3) c = lip < 1 ? '#f0dcd8' : lip < 2 ? blend(glow, VOID, 0.15) : blend(glow, VOID, 0.7)
    g.fillStyle = c
    g.fillRect(px + x, py + y, 1, 1)
  }
  if (hash(tx, ty, 77) > 0.62 && [[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]].every(([dx, dy]) => !is(dx!, dy!))) {
    const x = 3 + Math.floor(hash(tx, ty, 78) * 8)
    g.fillStyle = blend(hash(tx, ty, 79) > 0.5 ? spark : glow, VOID, 0.55)
    g.fillRect(px + x, py + 11, 1, 1); g.fillRect(px + x + 3, py + 11, 1, 1)
  }
}

/** What a room's floor is laid with, by room: cards, unless it says. */
type Floor = 'boards' | 'mat' | 'lino' | 'print'
const FLOORS: Readonly<Record<number, Floor>> = { 2: 'boards', 6: 'boards', 7: 'lino', 8: 'mat', 9: 'print', 11: 'lino' }

export const UNDERSTORY: Look = {
  rooms: {
    floor: '#262343', floorL: '#2c294c', grout: SEAM, crack: '#211b3a',
    top: '#120e24', topL: '#1e1838', topD: '#0b0818', face: '#2e2854', faceL: '#8e7a90', faceD: '#1a1534', neon: '#ffb45c', neonD: '#6a3f22', neonC: '#7dffb8',
    moss: '#7dffb8',
  },
  wallCap: '#120e24',
  key: { color: '#c8b4ff', k: 0.4 },
  // (The floors below are inked a good step darker for it, so what this lifts is whoever stands on them.)
  fill: 1.9,
  hero: { color: '#fff0dc', r: 2.8, a: 0.62 },
  // (What a room is about stands at its back wall.)
  stage: { low: 6, far: 1.07, north: [1.85, 0.85] },
  lamp: (tx, ty) => roomInk(tx, ty)[0],
  // (The sign in the Typing Pool is a machine, and the fence at the foot of the page a rail of cables.)
  zone: (t, tx, ty) => '#%^[IMwi'.includes(t) || (t === 'S' && roomAt(tx, ty) === 11) || (t === 'F' && roomAt(tx, ty) === 9),
  paint(g, pass, t, px, py, tx, ty, at) {
    const r = (c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(px + x, py + y, w, h) }
    const [glow, spark, floor, floorL] = roomInk(tx, ty)
    if (pass === 'objects') {
      if (t === ':') { for (let i = 1; i < 16; i += 4) r(glow, i, 7, 2, 1); return true }
      if (t === ';') {
        // Cuttings: strips and corners off everybody who was cut out here.
        for (let i = 0; i < 5; i++) {
          const x = Math.floor(hash(tx, ty, 40 + i) * 12)
          const y = 2 + Math.floor(hash(tx, ty, 50 + i) * 11)
          const c = i === 0 ? glow : i === 1 ? spark : i === 2 ? '#c4a4ae' : '#7a6a94'
          if (hash(tx, ty, 60 + i) > 0.5) { r(SEAM, x, y + 1, 5, 1); r(c, x, y, 5, 1) } else { r(SEAM, x + 1, y + 1, 2, 3); r(c, x, y, 2, 3); r(c, x + 2, y + 1) }
        }
        return true
      }
      if (t === 'f') {
        // Marked out for the knife: crop marks at the corners, a cross in the middle.
        for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]] as const) { r(glow, x < 8 ? 1 : 11, y, 4, 1); r(glow, x, y < 8 ? 1 : 11, 1, 4) }
        g.globalAlpha = 0.5
        r(spark, 7, 5, 1, 5)
        r(spark, 5, 7, 5, 1)
        g.globalAlpha = 1
        return true
      }
      if (UNDERSTORY.zone!(t, tx, ty)) return true
      if (t === '>') {
        // Up: a flight of cut card in a hatch, each step nearer the light than the one below it.
        r(SEAM, 0, 0, 16, 16)
        const steps = ['#fff6dc', '#ecd2b0', '#c49a92', '#8c6a82', '#5c4a6c']
        for (let i = 0; i < 5; i++) {
          const w = 8 + i * 1.5
          r(steps[i]!, 8 - Math.floor(w / 2), i * 3 + 1, Math.floor(w), 2)
        }
        for (const x of [0, 15]) r(glow, x, 0, 1, 16)
        r(glow, 0, 0, 16, 1)
        return true
      }
      if (t !== 't') return false
      // A paper lantern on a foot; the flame in it is the lamp's own.
      r('#120c20', 5, 13, 6, 2)
      r('#6e5a72', 4, 14, 8, 1)
      r(glow, 4, 2, 8, 10)
      g.globalAlpha = 0.55
      r('#1a1030', 4, 2, 8, 10)
      g.globalAlpha = 1
      for (let y = 3; y < 12; y += 3) r(glow, 4, y, 8, 1)
      r('#f6efe2', 5, 1, 6, 1)
      r('#c4a4ae', 5, 12, 6, 1)
      return true
    }
    if (t === '#' || t === '%' || t === '^' || t === '~' || t === '=') return false
    if (t === 'O') {
      hole(g, px, py, tx, ty, glow, spark, (dx, dy) => { const q = at(dx, dy); return q !== 'O' && q !== ',' })
      return true
    }
    if (t === ',') {
      // Tape, pulled taut across the hole: brown, with a light along it.
      const over = at(0, -1) === ',' || at(0, 1) === ',' || (at(-1, 0) === 'O' && at(1, 0) === 'O')
      r(VOID, 0, 0, 16, 16)
      const band = (c: string, d: number, w: number) => (over ? r(c, d, 0, w, 16) : r(c, 0, d, 16, w))
      band('#2a1a20', 1, 14)
      band('#5c3a30', 3, 10)
      band('#7e5240', 5, 5)
      band('#d8a878', 6, 1)
      band('#8a5a48', 12, 1)
      return true
    }
    const laid = FLOORS[roomAt(tx, ty)]
    if (laid === 'boards') {
      // Long boards, no two of a length, a nail at each end.
      for (let i = 0; i < 2; i++) {
        const row = ty * 2 + i
        const end = (tx + row * 3) % 5 === 0
        const board = Math.floor((tx + row * 3) / 5)
        const v = hash(board, row, 3)
        r(v > 0.5 ? floorL : floor, 0, i * 8, 16, 8)
        r(v > 0.5 ? floor : floorL, Math.floor(hash(tx, row, 4) * 8), i * 8 + 2 + Math.floor(hash(tx, row, 6) * 4), 8, 1)
        r(SEAM, 0, i * 8 + 7, 16, 1)
        if (end) { r(SEAM, 0, i * 8, 1, 8); r('#8a7a94', 2, i * 8 + 3) }
      }
      // THE LISTENING ROOM's are worn in rings about the ear: a groove, never a light (a ring of light in there is a sound).
      if (roomAt(tx, ty) === 2) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const d = Math.hypot((tx % 16) * 16 + x - 134, ((ty % 12) * 16 + y - 18) * 1.1) % 21
        if (d < 1) r(SEAM, x, y)
      }
      return true
    }
    if (laid === 'lino') {
      const on = (tx + ty) % 2 === 0
      r(on ? floorL : floor, 0, 0, 16, 16)
      r(SEAM, 0, 15, 16, 1)
      r(SEAM, 15, 0, 1, 16)
      r(on ? floor : floorL, 3 + Math.floor(hash(tx, ty, 8) * 8), 4 + Math.floor(hash(tx, ty, 9) * 8), 3, 1)
      if (hash(tx, ty, 31) > 0.95) r(glow, 7, 8)
      return true
    }
    if (laid === 'mat') {
      // A cutting mat: its ruled squares, and the knife's marks.
      r(floor, 0, 0, 16, 16)
      g.globalAlpha = 0.24
      r(glow, 0, 15, 16, 1)
      r(glow, 15, 0, 1, 16)
      g.globalAlpha = 0.5
      for (let i = 3; i < 15; i += 4) { r(floorL, i, 7, 1, 2); r(floorL, 7, i, 2, 1) }
      g.globalAlpha = 1
      if (hash(tx, ty, 12) > 0.6) for (let i = 0; i < 9; i++) r(SEAM, 3 + i, 3 + Math.floor(i * hash(tx, ty, 13)))
      return true
    }
    // The floor: long cards, butted together.
    const row = Math.floor(ty / CARD_H)
    const x = tx + (row % 2 ? 2 : 0)
    const card = Math.floor(x / CARD_W)
    const inX = x - card * CARD_W
    const inY = ty - row * CARD_H
    const light = hash(card, row, 3) > 0.5
    const [body, other] = light ? [floorL, floor] : [floor, floorL]
    r(body, 0, 0, 16, 16)
    for (let i = 0; i < 3; i++) r(other, Math.floor(hash(tx, ty, 10 + i) * 13), Math.floor(hash(tx, ty, 20 + i) * 16), 3, 1)
    if (laid === 'print' && inX < CARD_W - 1) for (let y = 3; y < 13; y += 5) r(other, inX ? 0 : 4, y, inX === 2 ? Math.floor(5 + hash(card, ty * 9 + y, 7) * 9) : 12 + (inX ? 4 : 0), 2)
    // What is printed on the other side comes through, backwards and faint.
    if (!laid && hash(card, row, 5) > 0.62 && inX > 0 && inX < 3) for (let y = 3; y < 14; y += 4) r(other, inX === 2 ? 0 : 3, y, inX === 2 ? Math.floor(5 + hash(card, ty * 9 + y, 7) * 9) : 13, 2)
    if (inY === CARD_H - 1) { r(SEAM, 0, 15, 16, 1); r(other, 0, 14, 16, 1) }
    if (inX === CARD_W - 1) { r(SEAM, 15, 0, 1, 16); r(other, 14, 0, 1, 16) }
    if (inY === 0) r('#483d5a', 0, 0, 16, 1)
    if (inX === 0 && inY === 0) r('#483d5a', 2, 2)
    if (inX === CARD_W - 1 && inY === CARD_H - 1) r(SEAM, 12, 12)
    // A pinhole, with the light of the sheet below in it.
    if (hash(tx, ty, 31) > 0.9) r(hash(tx, ty, 32) > 0.75 ? spark : glow, 3 + Math.floor(hash(tx, ty, 33) * 10), 4 + Math.floor(hash(tx, ty, 34) * 8))
    return true
  },
}
