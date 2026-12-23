/** What stands in the rooms on tiles of its own (`UNDERSTORY.zone`): a picture for each, stood wherever its tile is. */
import { hash, mix, Pix } from './pix'
import { CREAM, INKY, person, type RoomCtx } from './set'
import type { CardAt } from './stage'

const CASE = '#8a8478'
const CASE_L = '#c4bca8'
const CASE_D = '#4c4850'

/** A Horizon machine: a tube on a typewriter, 18 by 17. */
export function terminal(p: Pix, x: number, y: number, dim: number, lines: number, seed: number, live = false) {
  const d = (c: string) => mix(c, '#0a1416', dim)
  p.r(d(CASE_D), x + 1, y + 1, 16, 12).r(d(CASE), x + 1, y, 16, 12).r(d(CASE_L), x + 1, y, 16, 1).r(d(CASE_L), x + 1, y, 1, 12)
  p.r('#04140e', x + 3, y + 2, 12, 8)
  p.r(live ? '#1c6a44' : '#0c2c20', x + 4, y + 2, 10, 8)
  for (let i = 0; i < lines; i++) {
    const c = live ? (i === lines - 1 ? '#e8fff0' : '#7dffb8') : mix('#7dffb8', '#0c2c20', 0.25 + dim * 0.6)
    p.r(c, x + 5, y + 3 + i * 2, 2 + Math.floor(hash(i, seed, 4) * 7), 1)
  }
  p.r(d(CASE_D), x, y + 13, 18, 4).r(d(CASE_L), x, y + 13, 18, 1)
  for (let i = 0; i < 7; i++) p.r(d('#d8d0bc'), x + 2 + i * 2, y + 15)
  p.r(d('#e06a5a'), x + 15, y + 11)
}

/** Stands a picture on a tile of the room, its foot in the middle of the tile. */
export function stand(room: RoomCtx, p: Pix, tx: number, ty: number, o: Partial<CardAt> & { wide?: number; dz?: number } = {}) {
  room.stage.card(p, { lean: 0.24, keep: true, ...o, x: tx + (o.wide ?? 1) / 2 - p.w / 32 + (o.x ?? 0), y: o.y ?? 0.02, z: ty + 0.62 + (o.dz ?? 0) })
}

/** Every tile of a kind, row by row. */
export function each(room: RoomCtx, t: string, f: (x: number, y: number, n: number) => void) {
  let n = 0
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) if (room.tile(x, y) === t) f(x, y, n++)
}

function desk(seed: number): Pix {
  const p = new Pix(32, 27)
  terminal(p, 1, 1, 0.04, 2 + (seed % 3), seed)
  // What it has typed so far, and the operator's things.
  p.r(CREAM, 21, 5, 8, 10).r('#c9c0a8', 28, 5, 1, 10)
  for (let i = 0; i < 4; i++) p.r('#6a8078', 22, 6 + i * 2, 2 + Math.floor(hash(i, seed, 2) * 4), 1)
  p.r('#22303a', 0, 17, 32, 10).r('#8fb0a4', 0, 17, 32, 1).r('#16202a', 2, 19, 28, 6).r('#3c5058', 21, 20, 8, 1).r('#3c5058', 21, 23, 8, 1).r('#7dffb8', 4, 21, 2, 1)
  return p.rim('#c4bca8', '#8a8478')
}

/** A typist's chair from behind; pushed in. */
function chair(): Pix {
  const p = new Pix(14, 17)
  p.r('#8a4a52', 2, 0, 10, 8).r('#c4767a', 2, 0, 10, 1).r('#6a3440', 3, 3, 8, 4).r('#241c30', 6, 8, 2, 3).r('#8a4a52', 1, 10, 12, 3).r('#c4767a', 1, 10, 12, 1).r('#241c30', 6, 13, 2, 2).r('#4c4860', 2, 15, 10, 1).r('#4c4860', 2, 16, 2, 1).r('#4c4860', 10, 16, 2, 1)
  return p
}

/** A rack of recorders: two reels, its needles, its lamps. A turn of the reels a frame. */
function rack(seed: number, f: number): Pix {
  const p = new Pix(16, 36)
  p.r(CASE_D, 0, 0, 16, 36).r('#2c2c3c', 1, 1, 14, 34).r(CASE_L, 0, 0, 16, 1).r(CASE, 0, 0, 1, 36)
  for (const [x, k] of [[4.5, 0], [11.5, 1]] as const) {
    p.ell('#0c0a16', x, 7, 3.6).ell('#7a4e34', x, 7, 3).ell('#c4bca8', x, 7, 1.6)
    const a = f * 0.7 + k + seed
    p.r('#1a1626', x + Math.cos(a) * 1.4 - 0.5, 7 + Math.sin(a) * 1.4 - 0.5)
  }
  p.r('#7a4e34', 4, 12, 8, 1)
  for (let i = 0; i < 2; i++) { p.r('#ffe08a', 2 + i * 7, 15, 5, 4).r('#a8703c', 2 + i * 7, 18, 5, 1).line('#5a1c2c', 4 + i * 7, 18, 3 + i * 7 + ((seed + f * (i + 1)) % 3), 15) }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) p.r(hash(i + f, j, seed) > 0.62 ? (j === 1 ? '#ff7a5c' : '#b4f078') : '#4a4a5c', 3 + i * 2, 22 + j * 2)
  p.r('#1a1626', 2, 29, 12, 5).r('#4c4860', 2, 29, 12, 1).r('#4c4860', 2, 31, 12, 1).r(CREAM, 11, 32, 2, 1)
  return p
}

export const SUIT_W = 28
export const SUIT_H = 46
/**
 * A suit of folded card with nobody in it, half a head taller than the hero: 28 by 46, facing out. `kind` is who it was
 * made for: the one with the crescent on his helmet and the wide neck guard; the one with the tall cone and a mask with
 * a moustache; and the one whose helmet is gone, dark down into the collar, with a cut across the breast.
 * `was`: then, with somebody in it, seen from the side of his face, his eyes shut.
 */
export function suit(kind: number, was = false): Pix {
  const p = new Pix(SUIT_W, SUIT_H)
  const [LIGHT, CARD, SHADE, DARK] = was ? ['#a8ecc8', '#3f8a6a', '#256048', '#0f3428'] : ['#e4d6d6', '#a896a4', '#75668a', '#3c3258']
  const LACE = was ? '#7fd0a8' : '#c03a54'
  const TRIM = was ? '#c8ffe4' : '#ffd070'
  const HOLLOW = was ? '#0c2c24' : '#07040e'
  /** Both halves alike, `x` from the middle outwards; the right one lies away from the light. */
  const s = (c: string, x: number, y: number, w: number, h = 1) => p.r(c, 14 - x - w, y, w, h).r(mix(c, INKY, 0.24), 14 + x, y, w, h)
  // The pole, the foot and the crossbar it hangs on.
  p.r('#6a4a3c', 13, 12, 2, 32).r('#3c2a34', 8, 44, 12, 2).r('#8a5a48', 8, 44, 12, 1)
  if (kind === 0) {
    // The crescent: thick at the root, thin at the tips.
    p.poly(TRIM, [[14, 9], [8, 7], [4, 3], [3, 0], [6, 2], [10, 4.5], [14, 5]]).poly(mix(TRIM, INKY, 0.25), [[14, 9], [20, 7], [24, 3], [25, 0], [22, 2], [18, 4.5], [14, 5]])
    s(LIGHT, 0, 6, 5); s(CARD, 0, 7, 6, 2); s(SHADE, 0, 9, 7)
    // The neck guard, in three flaring leaves.
    for (let i = 0; i < 3; i++) { s(i ? CARD : LIGHT, 5 + i, 10 + i * 2, 3 + i, 1); s(SHADE, 5 + i, 11 + i * 2, 3 + i, 1); s(LACE, 6 + i, 11 + i * 2, 1) }
    s(HOLLOW, 0, 10, 5, 5)
    s(CARD, 3, 13, 2, 2)
  } else if (kind === 1) {
    for (let y = 0; y < 9; y++) s(y % 4 === 3 ? SHADE : y < 2 ? TRIM : CARD, 0, y, Math.max(1, Math.round(0.6 + y * 0.62)))
    s(LIGHT, 0, 9, 7); s(SHADE, 0, 10, 6)
    // The mask: two slits, a nose, and a moustache like a pair of brushes.
    s(mix(CARD, LACE, 0.3), 0, 11, 5, 5); s(HOLLOW, 1, 12, 3); s(SHADE, 0, 12, 1, 2)
    s(was ? DARK : '#5a4048', 1, 14, 5); s(was ? DARK : '#5a4048', 4, 15, 3); s(HOLLOW, 0, 15, 2)
    s(CARD, 5, 11, 2, 4); s(LACE, 5, 13, 1)
  } else {
    // Only the collar, standing open on the dark.
    s(LIGHT, 4, 11, 3); s(CARD, 5, 12, 2, 4); s(HOLLOW, 0, 11, 4, 1); s(HOLLOW, 0, 12, 5, 4); s(SHADE, 3, 15, 2)
    p.r('#a8704c', 13, 9, 2, 6)
  }
  if (was) {
    // Whoever it was: turned aside, one eye shut, a line for a mouth.
    if (kind === 2) { p.ell('#5fae88', 13, 8, 5, 6).r('#154034', 11, 1, 7, 4).r('#154034', 16, 4, 3, 6).r('#a8ecc8', 9, 5, 6, 8); p.r('#a8ecc8', 7, 8, 2, 2) } else p.r('#a8ecc8', 10, 11, 7, 5).r('#a8ecc8', 9, 13, 1, 1).r('#5fae88', 15, 11, 3, 5)
    p.r('#0c2c24', 10, kind === 2 ? 8 : 12, 3, 1).r('#0c2c24', 9, kind === 2 ? 11 : 15, 3, 1)
  }
  // Shoulders: four stacked leaves a side, laced in red, out past the body.
  for (let i = 0; i < 4; i++) {
    const [x, w] = ([[4, 6], [6, 6], [7, 5], [7, 5]] as const)[i]!
    const y = 16 + i * 3
    s(i ? CARD : LIGHT, x, y, w); s(CARD, x, y + 1, w); s(DARK, x, y + 2, w)
    s(LACE, x + 1, y + 1, 1); s(LACE, x + w - 2, y + 1, 1)
  }
  // The breast, folded down the middle.
  s(CARD, 0, 16, 6, 11); s(LIGHT, 0, 16, 1, 11); s(SHADE, 0, 19, 6); s(SHADE, 0, 23, 6); s(TRIM, 2, 17, 2)
  if (kind === 0) p.ell(mix(TRIM, LACE, 0.4), 14, 21.5, 2, 2)
  // (One of them was not taken off: it was cut open.)
  if (kind === 2) for (let i = 0; i < 9; i++) p.r(HOLLOW, 9 + i, 25 - i, 2, 1).r(LIGHT, 9 + i, 24 - i, 1, 1)
  s(LACE, 0, 27, 5); s(DARK, 0, 28, 5)
  // The skirt: four tails that end in points, each of folded rows.
  for (let i = 0; i < 4; i++) {
    const x0 = [1, 7.5, 14.5, 21][i]!
    const c = i > 1 ? mix(CARD, INKY, 0.24) : CARD
    p.poly(c, [[x0 + (i < 2 ? 2.4 - i * 1.6 : 0), 29], [x0 + 5.5 - (i > 1 ? (i - 2) * 2.4 : 0), 29], [x0 + 6, 38], [x0 + 3, 44], [x0, 38]])
    for (let k = 0; k < 3; k++) p.r(mix(c, DARK, 0.7), x0 + 0.6, 31 + k * 3, 5, 1).r(k % 2 ? LACE : mix(LACE, INKY, 0.2), x0 + 2.6, 32 + k * 3, 1, 1)
  }
  p.rim(was ? '#c8ffe0' : '#fff2e4', LIGHT)
  return p
}

/** A sheet with somebody missing from it, hung by two pegs: 20 by 38. */
export function cutSheet(kind: number, c: string): Pix {
  const p = new Pix(20, 38)
  p.r(c, 0, 2, 20, 36)
  for (let y = 5; y < 36; y += 3) p.r(mix(c, INKY, 0.2), 2, y, 6 + Math.floor(hash(y, kind) * 10), 1)
  person(p, 10, 36, null, kind)
  p.rim(CREAM, '#f0c4cc', mix(c, INKY, 0.4))
  p.r('#ffc24a', 3, 0, 2, 4).r('#ffc24a', 15, 0, 2, 4)
  return p
}

/**
 * The listening post's rail, a tile of it: a tray on two feet, waist high, with the bundled leads of the whole wood in
 * it, and what is plugged in where a lamp is red. `end`: where the bundle goes down into the floor.
 */
function tray(seed: number, end: number, sign: boolean): Pix {
  const p = new Pix(16, sign ? 22 : 15)
  const y = p.h - 15
  p.r('#1a1626', 3, y + 9, 2, 6).r('#5a5670', 3, y + 9, 1, 6).r('#1a1626', 11, y + 9, 2, 6).r('#5a5670', 11, y + 9, 1, 6)
  // Four leads, none of them lying quite still beside the next.
  const LEADS = ['#4a3040', '#2a2438', '#7a3440', '#34406a', '#5a3a34']
  LEADS.forEach((c, i) => { for (let x = 0; x < 16; x++) { const at = y + i * 1.6 + Math.sin((x + i * 5 + seed * 3) * 0.39) * 0.9; p.r(c, x, at, 1, 2).r(mix(c, '#ffffff', (x + seed) % 7 < 5 ? 0.22 : 0), x, at) } })
  // A strap round the lot, and the tray's own lip in front of them.
  p.r('#14101e', 7, y, 2, 8).r('#8a8478', 7, y, 1, 8)
  p.r('#3c3a52', 0, y + 7, 16, 4).r('#9a96b0', 0, y + 7, 16, 1).r('#1a1626', 0, y + 10, 16, 1)
  for (const [x, on] of [[2, hash(seed, 1) > 0.35], [12, hash(seed, 2) > 0.35]] as const) p.r('#14101e', x - 1, y + 8, 4, 2).r(on ? '#ff4a50' : '#5a2a38', x, y + 8, 2, 2).r(on ? '#ffd0c0' : '#7a4a50', x, y + 8)
  if (end) { const x = end < 0 ? 0 : 12; for (let i = 0; i < 4; i++) p.r(LEADS[i]!, x + i, y + 3, 1, 12); p.r('#14101e', x, y + 6, 4, 2) }
  if (sign) {
    p.r('#14101e', 7, 7, 2, 3).r('#14101e', 0, 0, 16, 9).r(CREAM, 0, 0, 16, 8).r('#c9c0a8', 0, 7, 16, 1)
    // Q U I E T, in the smallest hand there is.
    const word = ['###.#.#.#.##.###', '#.#.#.#.#.#...#.', '#.#.#.#.#.##..#.', '###.###.#.##..#.', '..#.............']
    word.forEach((r, j) => { for (let i = 0; i < 16; i++) if (r[i] === '#') p.r('#a82a40', i, 2 + j) })
  }
  return p.rim('#c4bca8')
}

/** Stands up what the room's tiles say, and who was at it then. */
export function furnishTiles(room: RoomCtx, o: { shelf?: 'sheets' | 'racks'; sign?: 'machine' } = {}) {
  const { glow } = room
  const chairs = chair()
  each(room, 'F', (x, y) => {
    const [w, e] = [room.tile(x - 1, y) === 'F', room.tile(x + 1, y) === 'F']
    stand(room, tray(x * 3 + y, w && e ? 0 : w ? 1 : -1, y < 4 && x === 4), x, y, { peep: true, lean: 0.2 })
  })
  each(room, 'i', (x, y) => stand(room, chairs, x, y, { dz: -0.1 }))
  const desks = [0, 1, 2].map(desk)
  each(room, 'w', (x, y) => {
    let run = 0
    while (room.tile(x - run - 1, y) === 'w') run++
    if (run % 2 === 0) stand(room, desks[(x * 5 + y) % 3]!, x, y, { wide: 2, peep: true })
  })
  const racks = [0, 1, 2].map(s => [0, 1, 2, 3].map(f => rack(s * 5, f)))
  each(room, o.shelf === 'racks' ? '[' : 'M', (x, y) => stand(room, racks[(x * 7 + y) % 3]![0]!, x, y, { frames: racks[(x * 7 + y) % 3]!, fps: 3, phase: x + y * 3, lean: 0.16 }))
  const suits = [0, 1, 2].map(k => suit(k))
  // (Then there is somebody in them.)
  const men = [0, 1, 2].map(k => suit(k, true))
  each(room, 'I', (x, y, n) => {
    const k = (n * 2 + (n >> 2)) % 3
    stand(room, suits[k]!, x, y, { peep: true, side: 'A' })
    stand(room, men[k]!, x, y, { side: 'B', dz: 0.03, peep: true })
  })
  const sheets = [0, 1, 2, 3].map(k => cutSheet(k, ['#a8788c', '#8c7ca8', '#a88c78', '#9a7098'][k]!))
  const whole = [0, 1, 2, 3].map((k) => { const q = new Pix(20, 38); person(q, 10, 36, '#3f9070', k); return q.rim('#e0ffe8', '#e0ffe8').r('#ffffff', 8, 10).r('#ffffff', 11, 10) })
  const behind = new Pix(20, 38)
  // (The light behind them is strongest at the head.)
  ;[0.62, 0.42, 0.18, 0].forEach((k, i) => behind.r(k ? mix(glow, '#fff4ea', k) : mix(glow, INKY, 0.12), 1, 5 + i * 8, 18, 9))
  if (o.shelf !== 'racks') each(room, '[', (x, y) => {
    const k = (x * 7 + y * 5) % 4
    const hung = { sway: 0.7, phase: x * 1.3 + y, lean: 0.2 }
    stand(room, behind, x, y, { ...hung, dz: -0.05, sway: 0 })
    stand(room, sheets[k]!, x, y, hung)
    stand(room, whole[k]!, x, y, { ...hung, side: 'B', dz: 0.02 })
  })
  if (o.sign) each(room, 'S', (x, y) => {
    // The one that is still at it: a line more each beat, and the paper it has filled since anybody looked.
    const live = [0, 1, 2, 3].map((f) => {
      const p = new Pix(24, 36)
      p.r(CREAM, 6, 0, 13, 12).r('#c9c0a8', 6, 0, 13, 1).r('#c9c0a8', 18, 0, 1, 12)
      for (let i = 0; i < 5; i++) p.r('#3a5a50', 8, 1 + ((i * 2 + f) % 10), 3 + Math.floor(hash(i + f, 3) * 7), 1)
      terminal(p, 3, 9, 0, 1 + f, 7, true)
      p.r('#22303a', 0, 26, 24, 10).r('#c8ffe4', 0, 26, 24, 1).r('#16202a', 2, 28, 20, 6).r(CREAM, 7, 26, 12, 10).r('#c9c0a8', 7, 31, 12, 1)
      for (let i = 0; i < 4; i++) p.r('#6a8078', 9, 27 + i * 2, 3 + ((i * 5 + f) % 7), 1)
      return p.rim('#e8fff0', '#7dffb8')
    })
    stand(room, live[0]!, x, y, { frames: live, fps: 5, peep: true })
  })
}
