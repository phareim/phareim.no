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

const PAPER = '#cfc2c4'
const FOLD = '#8f7f96'
const DEEP = '#4c4066'

/** A suit of folded card, nobody in it: 22 by 36. `kind` is the crest. */
export function suit(kind: number): Pix {
  const p = new Pix(22, 36)
  const s = (c: string, x: number, y: number, w: number, h = 1) => p.r(c, 11 - x - w, y, w, h).r(mix(c, INKY, 0.22), 11 + x, y, w, h)
  // The pole it hangs on, seen where a body should be.
  p.r('#6a4a3c', 10, 6, 2, 28).r('#a8704c', 10, 6, 1, 28)
  if (kind === 0) for (let i = 0; i < 5; i++) s(CREAM, 3 + i, 4 - i, 1, 2)
  if (kind === 1) p.poly('#ffd070', [[11, 0], [14, 3], [11, 6], [8, 3]])
  if (kind === 2) p.r('#c86a4c', 10, 0, 2, 5).r('#e8906a', 9, 1, 1, 3)
  s(CREAM, 0, 4, 4)
  s(PAPER, 0, 5, 5)
  s(PAPER, 0, 6, 6)
  s(FOLD, 4, 7, 3, 2)
  s('#07040e', 0, 7, 4, 4)
  s(PAPER, 4, 9, 2, 3)
  s(FOLD, 3, 11, 2)
  // Shoulders, in three leaves.
  s(CREAM, 4, 12, 6)
  s(PAPER, 5, 13, 6, 2)
  s(FOLD, 6, 15, 5)
  s(PAPER, 7, 16, 4, 2)
  s(FOLD, 7, 18, 3)
  // The breast: open at the neck, folded down the middle.
  s('#07040e', 0, 12, 3, 2)
  s(PAPER, 1, 14, 4, 6)
  s(CREAM, 0, 14, 1, 7)
  s(FOLD, 1, 17, 4)
  s('#ffd070', 2, 15, 1)
  s(FOLD, 0, 20, 4)
  // Nothing at all, and then the skirt.
  s('#07040e', 0, 21, 3, 2)
  s('#8a4a48', 0, 22, 5)
  for (let i = 0; i < 4; i++) { s(i % 2 ? FOLD : PAPER, 0, 23 + i * 2, 5 + i * 0.6, 2); s(DEEP, 2, 23 + i * 2, 1, 2); s(DEEP, 0, 24 + i * 2, 5 + i * 0.6) }
  p.r('#6a4a3c', 5, 34, 12, 2).r('#a8704c', 5, 34, 12, 1)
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

/** Stands up what the room's tiles say, and who was at it then. */
export function furnishTiles(room: RoomCtx, o: { shelf?: 'sheets' | 'racks'; sign?: 'machine' } = {}) {
  const { glow } = room
  const chairs = chair()
  each(room, 'i', (x, y) => stand(room, chairs, x, y, { dz: -0.1 }))
  const desks = [0, 1, 2].map(desk)
  each(room, 'w', (x, y) => {
    let run = 0
    while (room.tile(x - run - 1, y) === 'w') run++
    if (run % 2 === 0) stand(room, desks[(x * 5 + y) % 3]!, x, y, { wide: 2, peep: true })
  })
  const racks = [0, 1, 2].map(s => [0, 1, 2, 3].map(f => rack(s * 5, f)))
  each(room, o.shelf === 'racks' ? '[' : 'M', (x, y) => stand(room, racks[(x * 7 + y) % 3]![0]!, x, y, { frames: racks[(x * 7 + y) % 3]!, fps: 3, phase: x + y * 3, lean: 0.16 }))
  const suits = [0, 1, 2].map(suit)
  const eyes = new Pix(22, 36)
  // (Then there is somebody in them: a dark in the helmet, and two eyes.)
  eyes.r('#12382c', 7, 7, 8, 4).r('#12382c', 8, 21, 6, 2).r('#4c9a74', 8, 10, 6, 1).r('#ffffff', 8, 8, 2, 1).r('#ffffff', 12, 8, 2, 1)
  each(room, 'I', (x, y) => {
    const k = (x * 5 + y * 3) % 3
    stand(room, suits[k]!, x, y, { peep: true })
    stand(room, eyes, x, y, { side: 'B', dz: 0.03, peep: true })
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
