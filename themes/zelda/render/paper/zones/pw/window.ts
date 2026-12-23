/**
 * What is under THE WINDOW on Side B: the pane is clear then, and one looks down into a tunnel book. Sheets with a hole
 * cut in each, every one deeper and its hole smaller, their edges burning in a colour of their own; at the bottom the
 * Understory, all its lights on; and Bo's van, on its nose, one lamp still blinking.
 *
 * The camera looks north and down, so what lies `d` tiles deep is seen about 0.84 d further north than the pane is.
 */
import { rnd } from '../../forestSheets'
import { Art, type Cards, RAMP, tone } from './cards'
import { I } from './inks'

const MID = { x: 47, z: 30 } as const
const PX = 16

/** A sheet with a hole: `w` × `h` tiles, the hole `hw` × `hh`, its edge cut like the edge of a wood. */
function sheet(w: number, h: number, hw: number, hh: number, inks: readonly [body: number, dim: number, mark: number, edge: number], seed: number): Art {
  const a = new Art(w * PX, h * PX)
  const cx = a.w / 2
  const cy = a.h / 2
  // The hole's rim as half-round leaves, every one a little different.
  const n = 46
  const leaf = Array.from({ length: n }, (_, i) => rnd(i, seed, 401))
  const inside = (x: number, y: number) => {
    const u = (x - cx) / (hw * PX / 2)
    const v = (y - cy) / (hh * PX / 2)
    const r = (Math.abs(u) ** 3.4 + Math.abs(v) ** 3.4) ** (1 / 3.4)
    const at = ((Math.atan2(v, u) / (Math.PI * 2) + 1) % 1) * n
    const k = at % 1
    return r + (0.05 + leaf[Math.floor(at) % n]! * 0.1) * Math.sqrt(Math.max(0, 1 - (k * 2 - 1) ** 2)) * 1.3
  }
  a.fill((x, y) => inside(x, y) >= 1, (x, y) => {
    const d = inside(x, y) - 1
    if (d < 0.013) return inks[3]
    const vein = Math.floor(x + y * 0.7 + rnd(Math.floor(y / 9), Math.floor(x / 23), seed) * 14) % 23 === 0
    return d < 0.07 ? inks[2] : vein ? inks[2] : (Math.floor(x / 2) + Math.floor(y / 2)) % 2 && d > 0.3 ? inks[1] : inks[0]
  })
  return a
}

/** The wood under the wood, from far above: paths, clearings, and a light in every one. */
function below(): Art {
  const a = new Art(22 * PX, 17 * PX)
  // (A plain dark: the inks of the static crawl, and here all of the depth would blink with them.)
  a.rect(0, 0, a.w, a.h, I.pit0)
  for (let i = 0; i < 420; i++) {
    const x = rnd(i, 1, 411) * a.w
    const y = rnd(i, 2, 411) * a.h
    const r = 4 + rnd(i, 3, 411) * 7
    a.disc(x, y + 2, r, I.pit1, r * 0.8).disc(x, y, r, i % 5 ? I.vi0 : I.gn0, r * 0.8).disc(x - r * 0.2, y - r * 0.24, r * 0.5, i % 5 ? I.vi1 : I.gn1, r * 0.3)
  }
  // Rooms, and the lamps in them; strings of lights along the ways between.
  const rooms: Array<[number, number]> = []
  for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 6; gx++) rooms.push([(gx + 0.5 + (rnd(gx, gy, 413) - 0.5) * 0.5) * a.w / 6, (gy + 0.5 + (rnd(gx, gy, 414) - 0.5) * 0.4) * a.h / 4])
  rooms.forEach(([x, y], i) => {
    for (const j of [i + 1, i + 6]) {
      const to = rooms[j]
      if (!to || (j === i + 1 && j % 6 === 0) || rnd(i, j, 417) < 0.2) continue
      const len = Math.hypot(to[0] - x, to[1] - y)
      for (let q = 0; q < len; q += 1) {
        const k = q / len
        const px = x + (to[0] - x) * k + Math.sin(k * 6 + i) * 4
        const py = y + (to[1] - y) * k + Math.sin(k * Math.PI) * 5
        a.rect(px - 2, py - 1, 4, 3, I.vi2)
        if (q % 6 === 4) a.rect(px, py - 2, 2, 2, [I.ambL, I.cyaL, I.magL][i % 3]!)
      }
    }
  })
  rooms.forEach(([x, y], i) => {
    const [hot, dim] = [[I.ambL, I.ambD], [I.cyaL, I.cyaD], [I.magL, I.redD]][(i * 5 + (i >> 2)) % 3]!
    const r = 11 + rnd(i, 1, 418) * 5
    a.fill((px, py) => { const d = Math.hypot((px - x) / (r + 6), (py - y) / (r * 0.7 + 5)); return d < 1 && ((px | 0) + (py | 0)) % 2 === 0 }, dim!, [x - r - 6, y - r, x + r + 6, y + r])
    a.disc(x, y, r, dim!, r * 0.7)
    for (let k = 0; k < 8; k++) { const px = x + (rnd(i, k, 415) - 0.5) * r * 1.4; const py = y + (rnd(i, k, 416) - 0.5) * r; a.rect(px, py, k < 3 ? 3 : 2, k < 3 ? 3 : 2, k < 6 ? hot! : I.whtL) }
  })
  return a
}

/** Bo's van from the side, nose to the right; then stood on it. */
function van(): Art {
  const a = new Art(92, 46)
  const roof = (x: number, y: number) => x > 3 && x < 86 && y > 5 && y < 36 && !(x > 62 && y < 5 + (x - 62) * 0.86 && y < 21) && !(x > 82 && y < 25) && !(x < 6 && y < 8)
  a.fill(roof, (x, y) => tone([I.vi1, I.vi2, I.vi3, I.cr2], 0.82 - (y - 6) / 44, x | 0, y | 0))
  // The stripe he paid extra for: two colours, a kink over the back wheel.
  a.over((x, y) => { const s = y - (x < 34 ? 17 + (34 - x) * 0.22 : 17); return s > 0 && s < 4 && roof(x, y) }, I.ambL)
  a.over((x, y) => { const s = y - (x < 34 ? 21 + (34 - x) * 0.22 : 21); return s > 0 && s < 3 && roof(x, y) }, I.redL)
  // Glass: the cab's side and screen. A lamp is on in there.
  a.poly([[52, 9], [63, 9], [71, 18], [52, 18]], I.ambL).line(63, 9, 72, 18, I.dark, 2).line(52, 8, 52, 34, I.dark).line(66, 20, 66, 34, I.dark).rect(56, 22, 4, 1, I.st4)
  a.poly([[13, 9], [23, 9], [23, 16], [13, 16]], I.dark).disc(18, 12.5, 2.4, I.cyaD)
  // Bumpers, lamps, wheels in their arches.
  a.rect(1, 30, 5, 5, I.st3).rect(84, 29, 6, 5, I.st3).rect(82, 23, 4, 4, I.whtL).rect(3, 18, 3, 7, I.blink)
  for (const x of [21, 70]) a.disc(x, 35, 9, I.dark).disc(x, 36, 7.4, I.st0).disc(x, 36, 3.8, I.st3).disc(x, 36, 1.6, I.dark)
  a.rect(28, 34, 34, 2, I.dark)
  a.cut(I.cut)
  // The rack on top, with what was on it still on it.
  a.rect(14, 3, 38, 1, I.st4).rect(18, 3, 1, 3, I.st4).rect(46, 3, 1, 3, I.st4).rect(22, 0, 14, 3, I.or2).rect(38, 1, 7, 2, I.gn2)
  const out = new Art(a.h, a.w)
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) out.px[x * out.w + (a.h - 1 - y)] = a.px[y * a.w + x]!
  return out
}

/** The beams of its headlamps, on the bottom. */
function beam(): Art {
  const a = new Art(64, 40)
  a.fill((x, y) => { const d = Math.hypot((x - 32) / 31, (y - 20) / 19); return d < 1 && (d < 0.55 || ((x | 0) + (y | 0)) % 2 === 0) }, (x, y) => (Math.hypot((x - 32) / 31, (y - 20) / 19) < 0.32 ? I.whtL : I.ambL))
  return a
}

/** The mesh this goes in: only there while Side B shows. */
export const UNDER = 'under'

export function buildWindow(cards: Cards): void {
  const o = { bare: 0, chunk: UNDER }
  const at = (d: number) => ({ x: MID.x, z: MID.z - d * 0.8, y: -d })
  cards.lay(below(), { ...at(5.7), ...o, scale: 16 })
  cards.lay(sheet(20, 17, 12.4, 10.2, [I.vi0, I.pit1, I.vi1, I.labE], 5), { ...at(3.4), ...o })
  cards.lay(sheet(19, 16, 13.2, 11, [I.gn0, I.vi0, I.gn1, I.cut], 9), { ...at(1.9), ...o })
  cards.lay(sheet(18, 15, 13.9, 11.9, [I.g1, I.g1d, I.g1m, I.g1e], 14), { ...at(0.72), ...o })
  // Off the middle, and not quite straight, as he parks.
  const v = van()
  const w = v.w / PX / 2 * 0.84
  const h = (v.h / PX) * 0.84
  const foot = { x: 49.4, y: -5.6, z: 27.5 }
  cards.lay(beam(), { x: foot.x, z: foot.z + 0.2, y: foot.y - 0.02, ...o })
  for (let k = 3; k >= 0; k--) {
    const z = foot.z - k * 0.13
    cards.quad(v, [foot.x - w + 0.7, foot.y + h, z - 0.5], [foot.x - w, foot.y, z], [foot.x + w, foot.y, z], [foot.x + w + 0.7, foot.y + h, z - 0.5], { ...o, tint: k ? 0.42 : 1 })
  }
}
