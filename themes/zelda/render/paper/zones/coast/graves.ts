/**
 * HOLLOW GRAVES: the front of the Shrine, which somebody has switched off, and who lies before it. Two pillars of
 * stacked cassettes with a slab across them, and the slab's ten letters in glass tube: dead, but for two of them.
 * On the B-SIDE, and for good once the sun is home, they all burn.
 */
import { glyphRows } from '../../../../../base/pixel/font'
import { dither, INK, type Plate } from '../../../foes/cutout'
import { hash2 } from '../../../tiles'
import type { ZoneBuildContext, ZoneUpdateState } from '../types'

type Draw = (p: Plate) => void
/** What the coast's sheet lends (`../coast.ts`). */
interface Kit<C, F> {
  cut(w: number, h: number, draw: Draw): C
  stand(c: C, x: number, y: number, z: number): void
  float(c: C, x: number, y: number, z: number): F
}

const [STONE, LIT, LOW] = ['#5f5480', '#8f86b8', '#33284f']
const BONE = '#f0e4d2'
const GOLD = '#f6d878'
/** Twelve labels, no two alike: the paper, and the stripe on it. */
const LABELS = ['#e8607c', '#4fb8d8', '#f0b84c', '#8a6cc8', '#58a878', '#e08a4c', '#d8c8b8', '#b03a5c', '#2c7ca4', '#c8d060', '#c48ab8', '#7c94a8']

const pillar = (side: number): Draw => (p) => {
  for (let i = 0; i < 6; i++) {
    const n = i + side * 6
    const x = 1 + Math.round(hash2(n, 3, 1) * 2)
    p.poly([x, i * 7, x + 20, i * 7, x + 20, i * 7 + 6, x, i * 7 + 6], n % 2 ? '#40346a' : LOW, { lit: LIT, shade: '#1d1636' })
    p.dot(x + 3, i * 7 + 2, LABELS[n]!, 14, 3)
    p.dot(x + 3 + (n % 4) * 3, i * 7 + 2, LABELS[(n * 5 + 3) % 12]!, 2 + (n % 3), 3)
    p.dot(x + 5, i * 7 + 3, INK, 3 + ((n * 7) % 8))
  }
}

/** The slab, its letters burning where `on` says so. */
const slab = (on: (row: number, i: number) => boolean): Draw => (p) => {
  p.poly([0, 3, 3, 0, 73, 0, 76, 3, 76, 31, 0, 31], (x, y) => (dither(x, y, y / 60) ? '#241b40' : LOW), { lit: LIT, shade: '#1d1636' })
  ;['NEON', 'SHRINE'].forEach((word, row) => {
    const big = 2 - row
    ;[...word].forEach((ch, i) => {
      // (An I is two px narrower than the others: it and what comes after it close up.)
      const [x0, y0] = row ? [22 + i * 6 - Math.max(0, Math.min(2, i - 2)), 21] : [16 + i * 12, 4]
      const burns = on(row, i)
      const [core, tube, halo] = burns ? row ? ['#ffffff', '#3ff0ff', '#1f7f9c'] : ['#ffffff', '#ff6cc8', '#8a1f6a'] : ['#a49cc0', '#6a6480', '']
      const each = (f: (x: number, y: number) => void) => glyphRows(ch).forEach((r, j) => { for (let k = 0; k < 5; k++) if (r[k] === '#') f(x0 + k * big, y0 + j * big) })
      // (A tube lights the stone round it, in dots.)
      if (halo) each((x, y) => { for (let v = -2; v < big + 2; v++) for (let u = -2; u < big + 2; u++) if ((x + u + y + v) % 2 === 0) p.dot(x + u, y + v, halo) })
      each((x, y) => { p.dot(x, y, tube, big, big); if (!row || !burns) p.dot(x, y, core) })
    })
  })
}

/** In behind it: nothing, and along the foot of the nothing a line of static that gets out. */
const inside = (f: number): Draw => (p) => {
  p.poly([0, 0, 38, 0, 38, 40, 0, 40], (x, y) => (y > 37 ? (hash2(x, y, f) > 0.45 ? '#a8fbff' : '#4e446b') : y > 33 && hash2(x, y, f + 9) > 0.5 + (37 - y) * 0.12 ? '#4e446b' : '#0c0818'), { ink: null })
}

const slate = (p: Plate) => {
  p.poly([0, 14, 0, 5, 2, 2, 5, 0, 7, 0, 10, 2, 12, 5, 12, 14], (x, y) => (dither(x, y, x / 24) ? '#4e446b' : STONE), { lit: LIT, shade: LOW })
  p.dot(3, 5, LOW, 6); p.dot(4, 8, LOW, 4); p.dot(1, 13, '#3a8a78', 3); p.dot(0, 12, '#3a8a78', 2)
}
/** The ghost's own, once somebody has had a sleeve over it: no moss, and one word. */
const rubbed = (p: Plate) => {
  p.poly([0, 14, 0, 5, 2, 2, 5, 0, 7, 0, 10, 2, 12, 5, 12, 14], (x, y) => (Math.hypot((x - 6) / 6, (y - 7) / 4) < 1 ? '#7a6fa0' : dither(x, y, x / 24) ? '#4e446b' : STONE), { lit: LIT, shade: LOW })
  ;['##.##.#.#', '#.##.##.#'].forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') p.dot(2 + x, 6 + y, BONE) }))
}
const leaning = (p: Plate) => {
  p.poly([3, 14, 0, 4, 2, 1, 7, 0, 10, 3, 13, 14], (x, y) => (dither(x, y, y / 20) ? '#4e446b' : STONE), { lit: LIT, shade: LOW })
  p.line(7, 1, 5, 5, INK); p.line(5, 5, 7, 7, INK); p.dot(5, 10, LOW, 5)
}
/** (Put away on end, as one does with a tape.) */
const cassette = (p: Plate) => {
  p.poly([0, 0, 12, 0, 12, 14, 0, 14], '#40346a', { lit: LIT, shade: LOW })
  p.dot(2, 2, '#cfc2b4', 4, 10); p.dot(2, 2, '#c4707c', 4, 2)
  for (let y = 6; y < 11; y += 2) p.dot(3, y, '#8f7f80', 2)
  for (const y of [4.5, 9.5]) p.disc(9, y, 1.3, 1.3, INK, { ink: LIT })
}
const pencils = (p: Plate) => {
  p.poly([5, 0, 8, 0, 8, 14, 5, 14], x => (x < 6 ? GOLD : x < 7 ? '#e0a83c' : '#a8702c'))
  p.dot(5, 0, '#d86a90', 3, 2); p.dot(5, 2, LIT, 3)
  p.poly([1, 4, 12, 4, 12, 7, 1, 7], (_, y) => (y < 5 ? '#e8806c' : '#b84a44')); p.dot(0, 5, INK); p.dot(1, 4, BONE, 1, 3); p.dot(11, 4, LIT, 1, 3)
  p.line(4, 3, 8, 7, BONE); p.line(8, 3, 4, 7, BONE)
}
/** The small one. Somebody has put his collar round it. */
const collar = (p: Plate) => {
  p.poly([2, 14, 2, 7, 4, 4, 8, 4, 10, 7, 10, 14], STONE, { lit: LIT, shade: LOW })
  p.dot(1, 8, '#d83a52', 10, 2); for (const x of [3, 6, 9]) p.dot(x, 8, GOLD)
  p.disc(6, 11.4, 1.6, 1.6, '#e0a83c', { lit: GOLD })
  p.dot(0, 13, BONE, 5); p.dot(0, 12, BONE); p.dot(4, 12, BONE)
}
/**
 * Who has which, from the back row to the front, west to east. (The rain has had the name off five of them, `worn` in
 * `world/overworld.ts`: they have each a face a name can have stood on, the ghost's own has moss, and but for the dog's no
 * kind is theirs alone.)
 */
const KINDS = '130021310132041'
/** Which of them is the ghost's (`grave.found`). */
const HIS = 3

/** Puts them up; what comes back is called once a step, and says which of the letters burn. */
export function graves<C, F extends { mesh?: { visible: boolean } }>(ctx: ZoneBuildContext, kit: Kit<C, F>): (u: ZoneUpdateState) => void {
  const { cut, stand, float } = kit
  const stones = [slate, leaning, cassette, pencils, collar].map(d => cut(13, 14, d))
  let n = 0
  /** His, with the moss on and off. */
  let his: F[] = []
  ctx.def.rows.forEach((r, row) => {
    for (let x = 0; x < r.length; x++) {
      if ((ctx.def.marks[r[x]!]?.tile ?? r[x]) !== 'G') continue
      const at = [x + 0.5, ctx.groundY(x + 0.5, row + 0.5), row + 0.85] as const
      const c = stones[Number(KINDS[n] ?? 0)]!
      if (n++ === HIS) his = [c, cut(13, 14, rubbed)].map(d => float(d, ...at))
      else stand(c, ...at)
    }
  })

  const y = ctx.groundY(138, 4.5)
  for (const s of [0, 1]) stand(cut(24, 43, pillar(s)), 136.5 + s * 3, y, 4.05)
  const dark = [0, 1].map(f => float(cut(38, 40, inside(f)), 138, y, 3.9))
  // Everything out but two; the second of them wavers; everything on.
  const signs = [(r: number, i: number) => !r && i > 1, (r: number, i: number) => !r && i === 2, () => true].map(on => float(cut(76, 32, slab(on)), 138, y + 3.02, 3.62))
  return (u) => {
    const t = u.reduced ? 0 : u.stopTime
    const lit = u.sideMix > 0.45 || u.s.flags['item:prism'] ? 2 : t % 4.7 > 4.4 ? 1 : 0
    signs.forEach((o, i) => { o.mesh!.visible = i === lit })
    his.forEach((o, i) => { o.mesh!.visible = i === (u.s.flags['grave.found'] ? 1 : 0) })
    dark.forEach((o, i) => { o.mesh!.visible = i === Math.floor(t * 4) % 2 })
  }
}
