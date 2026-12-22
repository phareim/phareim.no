/**
 * THE HEADS (`wood.ts`): three standing irons over the tape road, each as tall as two houses, and no two alike.
 *
 * ERASE is a judge: a blunt hood, three stumps where a crown's points were, two slits of red. RECORD is a cathedral
 * with her arms round the hole: copper windings for sleeves, two meters for eyes, a mouth that opens downwards.
 * PLAY is thin and upright, a comb of fine plates for a head-dress, and behind the glass in her breast two swords
 * cross and cross again, the same eleven seconds.
 */
import { Art, RAMP, tone } from './cards'
import { I } from './inks'

const S = RAMP.steel
/** Brushed metal: a broad light down the middle left, dark to the right, with a line of it now and then. */
const metal = (cx: number, half: number, lift = 0) => (x: number, y: number) => {
  const u = (x - cx) / half
  const k = 0.62 - Math.abs(u + 0.35) * 0.55 + (Math.floor(x) % 7 === 0 ? -0.12 : 0) + lift + (y < 14 ? 0.12 : 0)
  return tone(S, k, x | 0, y | 0)
}

export interface Ply { art: Art; dz: number; dx?: number; dy?: number }

/** 72 × 60. */
export function erase(): Ply[] {
  // Behind: the coil's cheeks, and the three stumps.
  const back = new Art(76, 62)
  back.poly([[4, 62], [6, 30], [14, 16], [20, 12], [20, 3], [29, 5], [30, 9], [34, 8], [34, 0], [43, 2], [43, 9], [47, 9], [48, 4], [57, 2], [57, 12], [62, 16], [70, 30], [72, 62]], (x, y) => tone(RAMP.red, 0.28 - (y / 62) * 0.2 + (x < 38 ? 0.12 : 0), x | 0, y | 0))
  back.over((x, y) => y > 24 && Math.floor(y) % 4 === 0, I.rd0).cut()

  const body = new Art(60, 54)
  const hood = [[2, 54], [3, 26], [7, 15], [15, 6], [24, 2], [36, 2], [45, 6], [53, 15], [57, 26], [58, 54]] as const
  body.poly(hood, metal(30, 30))
  // The brow, a plate of its own colour, worn through at the edge by what it has done.
  body.over((x, y) => y < 21 - Math.abs(x - 30) * 0.2 && y > 5, (x, y) => tone(RAMP.red, 0.72 - Math.abs(x - 24) / 60 - y / 60, x | 0, y | 0))
  body.over((x, y) => Math.abs(y - (21 - Math.abs(x - 30) * 0.2)) < 1, I.dark)
  // Two slits, drawn down towards the middle.
  for (const m of [-1, 1]) for (let i = 0; i < 13; i++) {
    const x = 30 + m * (6 + i)
    const y = 27 - i * 0.42
    body.set(x, y - 1, I.dark).set(x, y, I.redL).set(x, y + 1, i > 1 && i < 11 ? I.redL : I.redD).set(x, y + 2, I.dark)
  }
  // The gap: from between the eyes to the floor. Whatever passes it comes out white.
  body.rect(27, 24, 6, 30, I.dark).rect(29, 26, 2, 28, I.whtL)
  for (let y = 26; y < 54; y += 3) body.rect(28, y, 4, 1, I.redD)
  for (const x of [10, 49]) for (const y of [36, 47]) body.disc(x + 0.5, y + 0.5, 2.4, I.st0).set(x, y, I.st4)
  // (Tallied: one scratch a king.)
  for (let i = 0; i < 9; i++) body.line(37 + i * 1.8 + (i > 4 ? 1 : 0), 41, 36.6 + i * 1.8 + (i > 4 ? 1 : 0), 47, I.st0)
  body.line(36, 45, 45, 42.5, I.st0)
  body.cut()

  const foot = new Art(68, 12)
  foot.poly([[2, 12], [6, 3], [28, 1], [28, 12]], (x, y) => tone(S, 0.55 - y / 30, x | 0, y | 0)).poly([[40, 1], [62, 3], [66, 12], [40, 12]], (x, y) => tone(S, 0.42 - y / 30, x | 0, y | 0)).cut()
  return [{ art: back, dz: -0.5 }, { art: body, dz: -0.16 }, { art: foot, dz: 0 }]
}

/** 136 × 80. The road goes under her chin. */
export function record(): Ply[] {
  const back = new Art(136, 80)
  // The nave: three arches, the middle one the tallest, lit from behind.
  const arch = (cx: number, half: number, top: number) => (x: number, y: number) => Math.abs(x - cx) < half && y > top + Math.max(0, (Math.abs(x - cx) / half) ** 1.7) * half * 1.15
  back.fill(arch(68, 29, 0), I.or0).fill(arch(27, 26, 20), I.or0).fill(arch(109, 26, 20), I.or0)
  back.over((x, y) => (arch(68, 24, 5)(x, y) || arch(27, 21, 25)(x, y) || arch(109, 21, 25)(x, y)) && x % 5 > 1.4 && y % 11 > 1.6, (x, y) => tone([I.or1, I.or2, I.ambD, I.ambL], 0.75 - y / 90 + (Math.abs(x - 68) < 30 ? 0.1 : 0), x | 0, y | 0))
  back.cut()

  const body = new Art(136, 56)
  // Two sleeves of copper wire, wound tight.
  for (const cx of [27, 109]) {
    body.poly([[cx - 22, 56], [cx - 23, 24], [cx - 17, 17], [cx + 17, 17], [cx + 23, 24], [cx + 22, 56]], (x, y) => {
      const u = (x - cx) / 23
      const turn = (y + Math.abs(u) * 3) % 4
      return turn < 1 ? I.or0 : tone(RAMP.orange, 0.75 - Math.abs(u + 0.3) * 0.7 + (turn < 2 ? 0.2 : 0), x | 0, y | 0)
    })
    body.rect(cx - 24, 21, 48, 4, I.st3).rect(cx - 24, 24, 48, 1, I.st1).rect(cx - 24, 49, 48, 4, I.st3).rect(cx - 24, 52, 48, 1, I.st1)
  }
  body.poly([[40, 56], [41, 20], [47, 8], [58, 1], [78, 1], [89, 8], [95, 20], [96, 56]], metal(68, 28, 0.06))
  // Her eyes are two meters.
  for (const cx of [55, 81]) {
    body.rect(cx - 11, 13, 22, 16, I.dark).rect(cx - 10, 14, 20, 14, I.vuB)
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.86 - i * 0.144)
      body.line(cx, 27, cx + Math.cos(a) * 11, 27 - Math.sin(a) * 11, I.vu0 + i)
      body.set(cx + Math.cos(a) * 9.4, 27 - Math.sin(a) * 12.4, i > 3 ? I.redD : I.dark)
    }
    body.rect(cx - 10, 27, 20, 1, I.dark).rect(cx + 4, 15, 5, 2, I.redL)
    body.rect(cx - 12, 11, 24, 2, I.st4)
  }
  // The mouth: a gap that widens to the ground, with a light in it that is not kind.
  body.poly([[66, 32], [70, 32], [75, 44], [80, 56], [56, 56], [61, 44]], I.dark)
  body.poly([[67.4, 35], [68.6, 35], [72, 45], [76, 56], [60, 56], [64, 45]], (x, y) => ((x + y) % 5 < 2.4 ? I.ambL : I.ambD))
  body.cut()

  const crown = new Art(60, 22)
  // On her brow, a broken tab, with brown tape over it. She has not been able to reach it.
  crown.poly([[14, 8], [46, 6], [47, 17], [13, 18]], (x, y) => tone(RAMP.kraft, 0.5 + (x % 6 < 1 ? 0.3 : 0) - y / 60, x | 0, y | 0))
  crown.poly([[10, 10], [14, 8], [13, 18], [9, 17]], I.kr2).poly([[46, 6], [51, 8], [50, 15], [47, 17]], I.kr2)
  crown.line(16, 13, 44, 11, I.kr3).cut(I.kr0)

  const arms = new Art(136, 22)
  for (const [a, b] of [[2, 1], [134, -1]] as const) {
    arms.poly([[a, 22], [a, 7], [a + b * 5, 2], [a + b * 30, 2], [a + b * 39, 8], [a + b * 42, 22], [a + b * 32, 22], [a + b * 29, 12], [a + b * 9, 12], [a + b * 9, 22]], (x, y) => tone(S, 0.66 - y / 34, x | 0, y | 0))
    arms.disc(a + b * 36, 9, 3, I.st0).disc(a + b * 36, 9, 1.6, I.ambL)
  }
  arms.cut()
  return [{ art: back, dz: -0.55 }, { art: body, dz: -0.2 }, { art: crown, dz: -0.12, dy: 47 / 16 }, { art: arms, dz: 0 }]
}

/** Two fencers on the glass, 34 × 20: the swords are drawn four times, a moment each. */
function duel(a: Art, ox: number, oy: number): void {
  a.rect(ox, oy, 34, 21, I.duelB)
  // She: a long coat, one arm back. He: a tall hat, a cloak that has seen better centuries.
  a.rows(ox + 3, oy + 5, ['..kk....', '..kk....', '.kkkk...', 'k.kkkkk.', '..kkk...', '..kkkk..', '..kkkk..', '.kkkkk..', '.kk.kk..', 'kk...k..', 'kk...kk.'], { k: I.dark })
  a.rows(ox + 22, oy + 2, ['...kk...', '...kk...', '..kkkk..', '...kk...', '..kkkkk.', 'kkkkkkkk', '..kkkkkk', '..kkkkkk', '..kkkkkk', '.kkkkkkk', '.kkkkkkk', '.kk..kkk', '.kk...kk', 'kk....kk'], { k: I.dark })
  const blades: ReadonlyArray<readonly [number, number, number, number]> = [[21, 3, 13, 3], [20, 9, 12, 6], [22, 13, 13, 12], [18, 4, 15, 8]]
  blades.forEach(([hx, hy, vx, vy], i) => {
    a.line(ox + 9, oy + 8, ox + hx, oy + hy, I.duel0 + i)
    a.line(ox + 22, oy + 7, ox + vx, oy + vy, I.duel0 + i)
  })
  a.rect(ox, oy + 19, 34, 2, I.dark)
}

/** 58 × 74. */
export function play(): Ply[] {
  const back = new Art(78, 52)
  // Forty fine plates in a fan.
  back.fill((x, y) => { const d = Math.hypot(x - 39, (y - 46) * 0.92); return d < 37 && y < 46 && d > 8 }, (x, y) => {
    const a = Math.atan2(46 - y, x - 39)
    const leaf = Math.floor((a / Math.PI) * 26)
    const d = Math.hypot(x - 39, (y - 46) * 0.92)
    return d > 33 ? (leaf % 2 ? I.gn3 : I.grnL) : ((a / Math.PI) * 26) % 1 < 0.3 ? I.gn0 : tone(RAMP.green, 0.2 + (d / 37) * 0.45 + (leaf % 2) * 0.16, x | 0, y | 0)
  })
  back.cut()

  const body = new Art(48, 74)
  body.poly([[5, 74], [8, 50], [4, 38], [5, 22], [11, 10], [20, 3], [28, 3], [37, 10], [43, 22], [44, 38], [40, 50], [43, 74]], metal(24, 21, 0.1))
  // One eye shut, listening; the other a lens.
  body.line(10, 21, 18, 22, I.dark, 1).line(11, 23, 17, 23, I.st4).disc(33, 21, 5.4, I.dark).disc(33, 21, 4.2, I.gn1).disc(33, 21, 2.4, I.grnL).set(31, 19, I.whtL).set(32, 19, I.whtL)
  // One hair-fine gap: she misses nothing.
  body.rect(23, 7, 2, 22, I.dark).rect(24, 8, 1, 20, I.grnL)
  body.rect(6, 32, 36, 23, I.dark)
  duel(body, 7, 33)
  for (const y of [60, 64, 68]) body.over((x, yy) => Math.abs(yy - y - 0.5) < 0.6 && x > 12 && x < 36, I.st0)
  body.cut()

  const foot = new Art(60, 12)
  foot.poly([[2, 12], [9, 2], [51, 2], [58, 12]], (x, y) => (y < 5 ? tone(RAMP.green, 0.7 - x / 120, x | 0, y | 0) : tone(S, 0.5 - y / 40, x | 0, y | 0))).cut()
  return [{ art: back, dz: -0.45, dy: 34 / 16 }, { art: body, dz: -0.14 }, { art: foot, dz: 0 }]
}
