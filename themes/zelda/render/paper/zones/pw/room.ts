/**
 * The Bindery's floor, in two pictures. Side A: boards, trimmings, and the ribbon of a bookmark for a carpet. Side B:
 * the clearing that was here before the house, trodden flat by five people and one very large pair of boots.
 */
import { drift, rnd } from '../../forestSheets'
import { Art, tone } from './cards'
import type { Ground } from './ground'
import { I } from './inks'

const PX = 16

function boards(w: number, h: number): Art {
  const a = new Art(w, h)
  a.fill(() => true, (x, y) => {
    const n = Math.floor(y / 9)
    const at = y - n * 9
    const from = rnd(n, 1, 501) * 70
    const m = Math.floor((x + from) / 74)
    const u = (x + from) - m * 74
    if (at < 1 || u < 1) return I.kr0
    if (((u > 3 && u < 4) || (u > 71 && u < 72)) && at > 4 && at < 5) return I.st3
    const own = rnd(m, n, 502) * 0.34
    const grain = drift(x, y * 5, 26, 503) * 0.4
    return tone([I.rd0, I.kr0, I.kr1, I.kr2], 0.2 + own + grain * 0.7 + (at < 2 ? 0.16 : 0), x | 0, y | 0)
  })
  // The carpet: a book's ribbon, let in under the door, its end cut in a swallow's tail.
  const x0 = 6 * PX - 4
  const x1 = 8 * PX + 4
  const y0 = 5.7 * PX
  a.fill((x, y) => x > x0 && x < x1 && y > y0 + 9 - Math.abs(x - (x0 + x1) / 2) * 0.5 + 0 && y < 10 * PX, (x, y) => {
    const e = Math.min(x - x0, x1 - x)
    if (e < 1.5) return I.rd0
    if (e > 3 && e < 4.4) return I.or3
    if (e > 5.4 && e < 6.2) return I.or2
    return Math.floor(y) % 3 === 0 ? I.rd1 : tone([I.rd1, I.rd2], 0.62 - Math.abs(x - (x0 + x1) / 2) * 0.02, x | 0, y | 0)
  })
  // Lozenges down the middle, stamped in gold.
  for (let y = y0 + 22; y < 10 * PX - 6; y += 17) a.fill((x, yy) => { const d = Math.abs(x - 7 * PX) + Math.abs(yy - y); return d < 6 && d > 3.6 }, I.or3)
  // Trimmings, ends of thread, a needle he is still looking for.
  for (let i = 0; i < 34; i++) {
    const near = i < 22
    const x = near ? 40 + rnd(i, 2, 511) * 78 : 20 + rnd(i, 2, 511) * (w - 40)
    const y = near ? 82 + rnd(i, 3, 511) ** 2 * 40 : 24 + rnd(i, 3, 511) * (h - 50)
    const l = 2 + rnd(i, 4, 511) * 5
    const t = rnd(i, 5, 511) * 3.1
    if (i % 5 === 4) { let px = x; let py = y; for (let k = 0; k < 14; k++) { const qx = x + Math.cos(k * 0.5 + i) * 4 + k * 0.6; const qy = y + Math.sin(k * 0.7 + i) * 2.4; if (k) a.line(px, py, qx, qy, i % 2 ? I.rd3 : I.vi3); px = qx; py = qy } }
    else { a.line(x, y + 1, x + Math.cos(t) * l, y + Math.sin(t) * l * 0.6 + 1, I.kr0, 2); a.line(x, y, x + Math.cos(t) * l, y + Math.sin(t) * l * 0.6, i % 3 ? I.cr2 : I.cr1, 1.6) }
  }
  a.line(139, 103, 147, 100, I.st4)
  return a
}

/** A boot's sole and heel, no bigger than a man's; or a good deal bigger. */
function boot(a: Art, x: number, y: number, t: number, big: number, ink: number) {
  const c = Math.cos(t)
  const s = Math.sin(t)
  const el = (u: number, rx: number, ry: number) => a.fill((px, py) => { const dx = px - x; const dy = py - y; const p = (dx * c + dy * s - u * big) / (ry * big); const q = (-dx * s + dy * c) / (rx * big); return p * p + q * q < 1 && (Math.floor(dx * c + dy * s) % 3 !== 0) }, ink)
  el(2.2, 1.9, 3.2)
  el(-3, 1.6, 1.6)
}

function clearing(w: number, h: number): Art {
  const a = new Art(w, h)
  const cx = w / 2 - 6
  const cy = h / 2 + 6
  const n = 34
  const reach = (x: number, y: number, size: number, salt: number) => {
    const u = (x - cx) / (w * size)
    const v = (y - cy) / (h * size)
    const r = (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6)
    const at = ((Math.atan2(v, u) / (Math.PI * 2) + 1) % 1) * n
    const k = at % 1
    return r - 0.03 - rnd(Math.floor(at) % n, 3, salt) * 0.07 - 0.07 * Math.sqrt(Math.max(0, 1 - (k * 2 - 1) ** 2))
  }
  a.fill(() => true, (x, y) => {
    // (Everybody going out by the south has gone the same way.)
    const way = Math.abs(x - 7.4 * PX - Math.sin(y * 0.05) * 5) - 15
    const q1 = Math.min(reach(x, y, 0.4, 521), y > cy ? 0.9 + way * 0.02 : 9)
    const q2 = reach(x, y, 0.31, 522)
    if (q1 > 1) return q1 < 1.04 ? I.g0s : drift(x, y, 9, 523) > 0.62 ? I.g0m : I.g0
    if (q1 > 0.975) return I.g1e
    if (q2 > 1) return q2 < 1.05 ? I.g1s : drift(x, y, 12, 524) > 0.7 ? I.g1d : I.g1
    if (q2 > 0.965) return I.g2e
    return drift(x, y, 14, 525) > 0.68 ? I.g2d : I.g2
  })
  for (let i = 0; i < 90; i++) {
    const x = rnd(i, 1, 531) * w
    const y = rnd(i, 2, 531) * h
    if (Math.hypot((x - cx) / w, (y - cy) / h) < 0.22) continue
    for (const d of [-2, 0, 2]) a.line(x + d * 0.4, y, x + d, y - 3 - (d ? 0 : 1), i % 4 ? I.g1m : I.leafT)
  }
  // Where they walked: round the crate and to the fire. One of them takes up more room.
  for (let i = 0; i < 26; i++) {
    const t = (i / 26) * Math.PI * 2
    boot(a, 10.5 * PX + Math.cos(t) * 25 + rnd(i, 1, 533) * 4, 4.9 * PX + Math.sin(t) * 17 + (i % 2) * 5, t + 1.6, 0.8, I.g2s)
  }
  for (let i = 0; i < 9; i++) boot(a, 178 - i * 9 + (i % 2) * 2, 92 + i * 6 + (i % 2) * 11, Math.PI - 0.55, 1.7, I.g2s)
  // A game of noughts and crosses somebody scratched in the dirt, not finished.
  const q = [5 * PX + 4, 6.6 * PX] as const
  for (const d of [6, 13]) a.line(q[0] + d, q[1], q[0] + d - 1, q[1] + 19, I.g2m).line(q[0] - 1, q[1] + d, q[0] + 19, q[1] + d + 1, I.g2m)
  a.line(q[0] + 1, q[1] + 1, q[0] + 4, q[1] + 4, I.g2e).line(q[0] + 4, q[1] + 1, q[0] + 1, q[1] + 4, I.g2e).ring(q[0] + 9.5, q[1] + 9.5, 2.6, 1, I.g2e).line(q[0] + 15, q[1] + 15, q[0] + 18, q[1] + 18, I.g2e).line(q[0] + 18, q[1] + 15, q[0] + 15, q[1] + 18, I.g2e)
  return a
}

export function readRoom(cols: number, rows: number): Ground {
  const w = cols * PX
  const h = rows * PX
  const both = new Uint8Array(w * h * 2)
  both.set(boards(w, h).px)
  both.set(clearing(w, h).px, w * h)
  return { w, h, both, ink: both.subarray(0, w * h), on: () => 'paper', paint() { /* It is all there. */ } }
}
