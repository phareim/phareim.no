/**
 * How the older bosses go, each its own way (`FoePic.fall`; the STATIC KING's is in `king.ts`): held for a moment in
 * the blow, and then nothing but themselves. No light over the picture, no scraps of paper: the room holds still as
 * long as `FALL` (`../../engine/combat.ts`) says. What is left lies there until the hero has left the map.
 */
import { TILE, type Enemy, type EnemyKind } from '../../types'
import { FALL } from '../../engine/combat'
import { wake } from '../../pace'
import type { G, PicKit, Standing } from '../pics'
import { dither, INK, sheet, turned, type Canvas, type Plate } from './cutout'
import { breast, cutLlamaDown, greave, helm, KNIGHT_SHEET, LLAMA_SHEET, llamaStruck, knightStruck, shield, sword, tassets, wayOf } from './oldBosses'

type Kit = PicKit & { t: number }
/** How long the blow is held. */
const HELD = 0.15
/** What lies flat is a card that has slid a little toward us, so that no foot is put under it: px. */
const FLAT = 5

const awake = (e: Enemy, t: number) => { if (t < (FALL[e.kind as EnemyKind] ?? 0)) wake(0.3) }
/** 0 to 1 over the time from a to b. */
const over = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)))
const at = (e: Enemy, dx: number, dy: number, draw: Standing['draw'], big = false): Standing => ({ x: e.x + dx / TILE, y: e.y + dy / TILE, foot: e.r + 1 / TILE, big, draw })
/** Light and no card: three thin sheets of it (see `king.ts`). */
function light(e: Enemy, dy: number, draw: Standing['draw']): Standing[] {
  const one = at(e, 0, dy, (g, x, feet) => { g.globalAlpha = 0.66; draw(g, Math.round(x), Math.round(feet)); g.globalAlpha = 1 })
  return [one, one, one]
}

// ---- THE CHROME KNIGHT: plate by plate, and there was nobody in it -------------------------------------------------

const K = KNIGHT_SHEET
const plate = (name: string, cut: (p: Plate) => void) => sheet(`knight.fall.${name}`, K.w, K.h, cut, K.x, K.y)
const STEEL = { lit: '#f2ecff', shade: '#5b5088' }
/** Each piece: when it lets go, how far up it was and which way it goes (px), as it was on him, and as it lies. */
const PLATES: ReadonlyArray<{ name: string; from: number; up: number; to: number; on: (p: Plate, way: 'down' | 'up' | 'side') => void; lies: (p: Plate) => void }> = [
  { name: 'breast', from: 0.15, up: 17, to: -3, on: (p, way) => breast(p, 0, -4, way), lies: (p) => {
    p.ply((x, y) => (x / 11) ** 2 + ((y + 1) / 8) ** 2 <= 1 && y < 0, (x, y) => (y > -4 && y < -2 ? '#4a3f74' : dither(x + 64, y + 64, 0.5 - x / 24) ? '#dcd3f8' : '#a59acd'), STEEL)
    p.disc(-10, -2, 3.4, 2.4, '#b4a9da', STEEL); p.disc(10, -2, 3.4, 2.4, '#a59acd', STEEL)
  } },
  { name: 'shield', from: 0.27, up: 8, to: -19, on: (p, way) => shield(p, 0, -8, way === 'side' ? 0.6 : 1), lies: (p) => {
    p.ply((x, y) => (x / 9) ** 2 + ((y + 3.6) / 3.8) ** 2 <= 1, '#cfc4f2', STEEL)
    p.ply((x, y) => (x / 7) ** 2 + ((y + 3.8) / 2.6) ** 2 <= 1, (x, y) => ((x / 3.4) ** 2 + ((y + 3.8) / 1.4) ** 2 <= 1 ? '#ffd23f' : '#ff2fa0'), { ink: '#7a1254' })
  } },
  { name: 'sword', from: 0.39, up: 6, to: 17, on: p => sword(p, -2, -6, 0.35, -1), lies: p => sword(p, -8, -5, 1, 0.06, 20) },
  { name: 'tassets', from: 0.51, up: 9, to: 5, on: (p, way) => tassets(p, 0, -6, way), lies: p => tassets(p, 0, -6, 'up') },
]
const bootsUp = (way: 'down' | 'up' | 'side') => plate(`boots.${way}`, (p) => { greave(p, -3.6, -9, -4, 0, way); greave(p, 3.6, -9, 4, 0, way) })
/** One stands, and one does not. */
const bootsOver = () => plate('boots.over', (p) => {
  greave(p, -5, -9, -6, 0, 'side')
  p.limb(14, -2.4, 7, -2.6, 2.4, 2.2, '#8a7eb8', STEEL)
  p.poly([6, -5.6, 3, -5.6, 3, 1, 6, 0], '#6f649c', STEEL)
})

/** What falls `up` px, hops once and lies: how high it is `t` seconds after it let go, and whether it has been down. */
function drop(t: number, up: number): { y: number; down: boolean; on: number } {
  const fell = over(t, 0, 0.07 + up * 0.004)
  if (fell < 1) return { y: up * (1 - fell * fell), down: false, on: fell * 0.8 }
  const hop = over(t, 0.07 + up * 0.004, 0.17 + up * 0.004)
  return { y: Math.sin(hop * Math.PI) * 3, down: true, on: 0.8 + hop * 0.2 }
}

function knight(e: Enemy, k: Kit): Standing[] {
  const t = k.reduced ? (k.t < 0.5 ? 0.16 : 9) : k.t
  const way = wayOf(e.dir)
  const flip = e.dir === 'left'
  const lay = (g: G, name: string, c: Canvas, x: number, y: number) => g.drawImage(turned(`knight.fall.${name}`, c, flip), Math.round(x) - (flip ? K.w - K.x : K.x), Math.round(y) - K.y)
  if (t < HELD) return [at(e, 0, 0, (g, x, feet) => knightStruck(g, e, x, feet))]
  const m = flip ? -1 : 1
  const out: Standing[] = []
  // What still stands comes first, what has fallen before it.
  const boots = over(t, 0.63, 0.75)
  out.push(boots < 1 ? at(e, 0, 0, (g, x, feet) => lay(g, `boots.${way}`, bootsUp(way), x, feet)) : at(e, 0, 1, (g, x, feet) => lay(g, 'boots.over', bootsOver(), x, feet - 3)))
  for (const [i, q] of PLATES.entries()) {
    const d = t < q.from ? null : drop(t - q.from, q.up)
    const lies = !!d?.down
    // (On him: where it sat. The shield and the sword are at his sides.)
    const side = way === 'side' ? 3 : q.name === 'shield' ? -7 : q.name === 'sword' ? 11 : 0
    const home = q.name === 'shield' || q.name === 'sword' ? side : 0
    const name = lies ? `${q.name}.lies` : `${q.name}.${way}`
    const c = lies ? plate(name, q.lies) : plate(name, p => q.on(p, way))
    const x = m * (home + (q.to - home) * (d?.on ?? 0))
    const near = lies ? FLAT + 2 + i * 1.5 : 1 + i * 0.4
    out.push(at(e, x, near, (g, px, feet) => lay(g, name, c, px, feet - (lies ? FLAT : 0) - (d ? Math.round(d.y) : q.up))))
  }
  // The helmet is the last to know, and looks at us.
  const h = t < 0.78 ? null : drop(t - 0.78, 25)
  const lies = !!h?.down
  const [name, c] = lies ? ['helm.lies', plate('helm.lies', p => helm(p, 0, -7, 'down', 0, 5))] : [`helm.${way}`, plate(`helm.${way}`, p => helm(p, 0, -7, way, 0))]
  out.push(at(e, m * 10 * (h?.on ?? 0), lies ? FLAT + 9 : 3, (g, px, feet) => lay(g, name, c, px, feet - (lies ? FLAT : 0) - (h ? Math.round(h.y) : 25))))
  return out
}

// ---- L.L.A.M.A.: on its knees, on its belly, and its neck last ------------------------------------------------------

function llama(e: Enemy, k: Kit): Standing[] {
  const t = k.reduced ? (k.t < 0.5 ? 0.5 : 9) : k.t
  const flip = e.dir === 'left'
  if (t < HELD) return [at(e, 0, 0, (g, x, feet) => llamaStruck(g, e, x, feet))]
  const i = t < 0.38 ? 0 : t < 0.62 ? 1 : t < 0.78 ? 2 : 3
  // Its badge: three times more, and out.
  const lit = t < 0.66 || (t < 1.02 && Math.floor((t - 0.66) / 0.06) % 2 === 1)
  const name = `llama.fall.${i}.${lit ? 1 : 0}.${flip ? 'l' : 'r'}`
  const c = sheet(name, LLAMA_SHEET.w, LLAMA_SHEET.h, p => cutLlamaDown(p, i, lit, flip), LLAMA_SHEET.x, LLAMA_SHEET.y)
  if (lit && t > 0.66) k.lights.push({ x: e.x + (flip ? -0.5 : 0.5), y: e.y + e.r + 1, r: 2, color: '#ffd23f', a: 0.5 })
  return [at(e, 0, 0, (g, x, feet) => g.drawImage(turned(name, c, flip), Math.round(x) - (flip ? LLAMA_SHEET.w - LLAMA_SHEET.x : LLAMA_SHEET.x), Math.round(feet) - LLAMA_SHEET.y))]
}

// ---- MISTRAL: unwound -----------------------------------------------------------------------------------------------

/** Tiles of tape to a card (as many as go on one: where two meet is a seam), and how it is printed: a bright edge, and a
    mark on it every so often that shows which way it runs. */
const REEL = 11.5
function tape(g: G, x: number, y: number, w: number, run: number) {
  g.fillStyle = INK; g.fillRect(x, y - 1, w, 5)
  g.fillStyle = '#1c5fb8'; g.fillRect(x, y, w, 3)
  g.fillStyle = '#7cf4ff'; g.fillRect(x, y, w, 1)
  g.fillStyle = '#ffffff'
  for (let i = ((run % 16) + 16) % 16 - 16; i < w; i += 16) { const a = Math.max(0, i); const b = Math.min(w, i + 5); if (b > a) g.fillRect(x + a, y + 1, b - a, 1) }
}
function mistral(e: Enemy, k: Kit): Standing[] | null {
  const { t } = k
  const heap = (g: G, x: number, feet: number, flash: boolean) => k.put(g, 'mistral_down', x, feet, false, flash)
  if (t < HELD) return [at(e, 0, 0, (g, x, feet) => heap(g, x, feet, true))]
  if (k.reduced) return t < 0.6 ? [at(e, 0, 0, (g, x, feet) => heap(g, x, feet, false))] : null
  if (t >= 1.2) return null
  const out: Standing[] = []
  // Row by row off the top of it, faster and faster.
  const left = Math.round(26 * (1 - over(t, 0.2, 0.86) ** 1.4))
  if (left > 1) out.push(at(e, 0, 0, (g, x, feet) => {
    g.save()
    g.beginPath(); g.rect(Math.round(x) - 24, Math.round(feet) - left, 48, left + 4); g.clip()
    heap(g, x + (Math.floor(t * 30) % 2), feet, false)
    g.restore()
  }))
  k.lights.push({ x: e.x, y: e.y + e.r, r: 1 + left * 0.12, color: '#9ff6ff', a: 0.6 })
  // And out from behind its foot the one line of it, to the east and under the wall.
  const wall = (k.s.zone.x + k.s.zone.w - 1 - e.x) * TILE
  const far = wall * over(t, 0.18, 0.42) ** 0.7
  const near = wall * over(t, 0.84, 1.18) ** 1.6
  const run = Math.floor(t * 30) * 4
  for (let a = 0; a * REEL * TILE < far; a++) {
    const [x0, x1] = [Math.max(near, a * REEL * TILE), Math.min(far, (a + 1) * REEL * TILE)]
    if (x1 - x0 < 6) continue
    const mid = (a + 0.5) * REEL * TILE
    out.push(at(e, mid, -2, (g, x, feet) => { const l = Math.round(x) - (REEL * TILE) / 2 + Math.round(x0 - a * REEL * TILE); tape(g, l, Math.round(feet) - 4, Math.round(x1 - x0), run - Math.round(x0)) }, true))
  }
  return out
}

// ---- DEEPSEEK: down again, and the water closes ---------------------------------------------------------------------

/** One ring of a ripple about (x, y), a px thick, each dot once: what is laid twice is twice as thick a light. */
function ring(g: G, x: number, y: number, r: number) {
  g.fillStyle = '#7cf4ff'
  g.beginPath()
  let was = Math.round(r * 0.42) + 1
  for (let i = 0; i <= r; i++) {
    const h = Math.round(Math.sqrt(1 - (i / r) ** 2) * r * 0.42)
    const n = Math.max(1, was - h)
    for (const u of i ? [i, -i] : [0]) { g.rect(x + u, y - h - n + 1, 1, n); if (h > 0) g.rect(x + u, y + h, 1, n) }
    was = h
  }
  g.fill()
}
/** Where the floor is on it, px over its foot: its ripple is about its middle (`drawEnemy`). */
const RIPPLE = 11
function deepseek(e: Enemy, k: Kit): Standing[] | null {
  const { t } = k
  const flip = e.dir === 'left'
  if (t < HELD || (k.reduced && t < 0.5)) return [at(e, 0, 0, (g, x, feet) => k.put(g, 'deepseek_0', x, feet, flip, !k.reduced))]
  if (k.reduced || t >= 1.1) return null
  const out: Standing[] = []
  const sunk = Math.round(30 * over(t, HELD, 0.78) ** 1.5)
  if (sunk < 30) {
    out.push(at(e, 0, 0, (g, x, feet) => {
      g.save()
      g.beginPath(); g.rect(Math.round(x) - 20, Math.round(feet) - 40, 40, 38 - Math.min(RIPPLE - 4, sunk)); g.clip()
      k.put(g, 'deepseek_0', x, feet + sunk, flip)
      g.restore()
    }))
  }
  // Its light is the last of it, and is seen for a little while through the floor.
  k.lights.push({ x: e.x, y: e.y + 0.5, r: 2.6 * (1 - over(t, 0.7, 1)) + 0.2, color: '#2ff3ff', a: 0.5 })
  for (const from of [0.2, 0.44, 0.68]) {
    const q = over(t, from, from + 0.42)
    if (q > 0 && q < 1) out.push(...light(e, 2, (g, x, feet) => ring(g, x, feet - RIPPLE - 2, Math.round(9 + q * 12))))
  }
  return out
}

// ---- The twins: one is folded, and the other has seen it -----------------------------------------------------------

const CLOAK = { a: ['#7cf4ff', '#2ab4dc', '#1c5fb8', '#143a78'], b: ['#ffa8dc', '#ff5cb4', '#c0207c', '#6a1450'] } as const
/** All that is left of the first: a sheet, folded in four. */
const folded = (w: 'a' | 'b') => sheet(`gemini.${w}.folded`, 40, 20, (p) => {
  const [lit, mid, low, deep] = CLOAK[w]
  p.poly([-12, -2, -4, -6, 13, -5, 6, 0], mid, { lit, shade: low })
  p.poly([-12, -2, -3, -2.4, 13, -5, 6, 0], low, { shade: deep, ink: null })
  p.line(-4, -5, 1, -1, deep)
}, 20, 14)
/** And of the other: the cloak where it fell, and its hood open, with nothing in it. */
const empty = (w: 'a' | 'b') => sheet(`gemini.${w}.empty`, 40, 24, (p) => {
  const [lit, mid, low, deep] = CLOAK[w]
  p.ply((x, y) => y < 0 && (x / 14) ** 2 + (y / (5.4 + Math.sin(x * 0.9) * 1.3)) ** 2 <= 1, (x, y) => ((x + y * 2 + 60) % 6 < 2 ? low : dither(x + 40, y + 40, 0.4) ? mid : low), { lit, shade: deep })
  p.disc(-1, -5.4, 7, 4.6, mid, { lit, shade: low })
  p.disc(0, -4.4, 4.6, 2.8, '#141026', { ink: deep })
}, 20, 18)

function gemini(e: Enemy, k: Kit): Standing[] {
  const t = k.reduced ? (k.t < 0.5 ? 0.2 : 9) : k.t
  const twin = k.s.map.enemies.find(o => o !== e && o.kind === 'gemini' && o.cell === e.cell)
  const w = !twin || e.home.x < twin.home.x ? 'a' : 'b'
  const colour = w === 'a' ? '#2ff3ff' : '#ff2fa0'
  const lying = (c: Canvas, name: string, flip: boolean): Standing => at(e, 0, FLAT, (g, x, feet) => g.drawImage(turned(name, c, flip), Math.round(x) - 20, Math.round(feet) - FLAT - (c.height === 20 ? 14 : 18)))
  if (e.ai.mode === 'down') {
    // It is down already, and is folded away.
    const q = over(t, 0.3, 0.6)
    if (q >= 1) return [lying(folded(w), `gemini.${w}.folded`, false)]
    const s = Math.ceil(q * 3)
    return [at(e, 0, 0, (g, x, feet) => k.put(g, `gemini_${w}_down`, x, feet, false, t < HELD, 1 + s * 0.08, 1 - s * 0.24))]
  }
  const flip = !!twin && twin.x < e.x
  const q = over(t, 0.92, 1.14)
  if (t < 1.1) k.lights.push({ x: e.x, y: e.y - 1, r: 2.4 * (1 - q), color: colour, a: 0.8 })
  if (q >= 1) return [lying(empty(w), `gemini.${w}.empty`, flip)]
  const s = Math.ceil(q * 4)
  // (It has hung in the air till now, and stands on the floor to see.)
  const up = t < HELD ? 6 : Math.round(6 * (1 - over(t, 0.3, 0.5)))
  return [at(e, 0, 0, (g, x, feet) => k.put(g, `gemini_${w}_0`, x, feet - up, flip, t < HELD, 1 + s * 0.07, 1 - s * 0.17))]
}

const FALLS: Partial<Record<EnemyKind, (e: Enemy, k: Kit) => Standing[] | null>> = { knight, llama, mistral, deepseek, gemini }
/** Its fall, by its kind. */
export function fallOf(kind: EnemyKind) {
  const how = FALLS[kind]!
  return (e: Enemy, k: Kit) => { awake(e, k.t); return how(e, k) }
}
