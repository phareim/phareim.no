/**
 * The STATIC KING's picture (`../../engine/enemies.ts` `king`): what he is cut from is in `kingCut.ts`, here is which
 * sheet when. His rows (`king_0`, `king_1`) are only his likeness, in the book, on the walls and in a dropout.
 *
 * And how he goes (`FALL`, `../../engine/combat.ts`): as an old set does. The static tears and runs out, there is a
 * picture under it for a little while, it shuts to a line, a dot, and is out. The crown hangs where it was until then,
 * and is what is left.
 */
import type { Enemy } from '../../types'
import { wake } from '../../pace'
import { OUT, type FoePic, type G, type PicKit, type Standing } from '../pics'
import { CROWN_SHEET, cutCrown, cutCrownDown, cutDark, cutEye, cutKing, cutShut, cutSupper, cutTorn, KING_SHEET, MID, type KingEye, type KingPose } from './kingCut'
import { sheet, STRUCK, turned, type Canvas, type Plate } from './cutout'

const cutOf = (name: string, cut: (p: Plate) => void) => sheet(`king.${name}`, KING_SHEET.w, KING_SHEET.h, cut, KING_SHEET.x, KING_SHEET.y)
const body = (pose: KingPose) => cutOf(pose, p => cutKing(p, pose))
const eyeOf = (eye: KingEye) => cutOf(`eye.${eye}`, p => cutEye(p, eye))
/** The crown by how many shards are left in it and how it leans, tenths of a radian. */
const crown = (n: number, lean: number) => sheet(`king.crown.${n}.${lean}`, CROWN_SHEET.w, CROWN_SHEET.h, p => cutCrown(p, n, lean / 10), CROWN_SHEET.x, CROWN_SHEET.y)
const crownDown = () => sheet('king.crown.down', CROWN_SHEET.w, CROWN_SHEET.h, cutCrownDown, CROWN_SHEET.x, CROWN_SHEET.y)

/** The frames of his fall that are cut, by when each comes up (seconds after the blow). */
const LAST: readonly (readonly [number, string, (p: Plate) => void])[] = [
  [0.07, 'torn0', p => cutTorn(p, 0)], [0.13, 'torn1', p => cutTorn(p, 1)], [0.19, 'torn2', p => cutTorn(p, 2)], [0.25, 'torn3', p => cutTorn(p, 3)],
  [0.3, 'supper3', p => cutSupper(p, 0.35)], [0.38, 'supper7', p => cutSupper(p, 0.72)], [0.46, 'supper', p => cutSupper(p, 1)],
  [1, 'shut9', p => cutShut(p, 9)], [1 + OUT.line * 0.4, 'shut4', p => cutShut(p, 4)], [1 + OUT.line * 0.75, 'shut2', p => cutShut(p, 1.6)],
]
const TABLE = LAST[6]!
const dark = () => cutOf('dark', cutDark)
/** When the picture is a line, and when there is none. */
const LINE = 1 + OUT.line
const GONE = LINE + OUT.dot
/** The crown: knocked up clear of the glass (px) and left hanging over it as long as there is something to see there, and when
    it lets go; the seconds it falls, hops and rolls. It is down as the dot goes out. */
const UP = 14
const LETS = 1.02
const [DROP, HOP, ROLL] = [0.24, 0.14, 0.2]
/** How it leans on the way, tenths of a radian, by how far it has come; then it is on its side. */
const TUMBLE = [3, 4, 8, 13, 10] as const

/** All he goes through is cut before he needs it, a sheet a frame while he is up. */
let cut = 0
function ready() {
  if (cut < LAST.length) { const [, name, how] = LAST[cut]!; cutOf(name, how) }
  else if (cut === LAST.length) crownDown()
  else if (cut === LAST.length + 1) dark()
  else if (cut < LAST.length + 2 + TUMBLE.length) crown(3, TUMBLE[cut - LAST.length - 2]!)
  else return
  cut++
}

const struck = (name: string, c: Canvas) => turned(`king.${name}`, c, false, STRUCK)
const lay = (g: G, c: Canvas, x: number, y: number) => g.drawImage(c, Math.round(x) - KING_SHEET.x, Math.round(y) - KING_SHEET.y)
/** How many of its shards the crown still has, and how it sits: a shard for each third of him, and from the second on it is askew. */
const worn = (e: Enemy) => 3 + Math.min(2, Math.floor((Math.max(0, e.hp) / e.maxHp) * 3 - 0.001))
const LEAN: Record<number, number> = { 5: 0, 4: 1, 3: 2 }
function wear(g: G, c: Canvas, x: number, y: number) { g.drawImage(c, Math.round(x) - CROWN_SHEET.x, Math.round(y) - CROWN_SHEET.y) }
/** Where the band sits on him. */
const BROW = MID - 12

/** Whom he looks at: three places for the eye, no more. */
const looks = (e: Enemy, k: PicKit): KingEye => { const d = k.s.hero.x - e.x; return d < -1.6 ? 'left' : d > 1.6 ? 'right' : 'mid' }

function draw(g: G, e: Enemy, x: number, feet: number, k: PicKit & { flash: boolean }) {
  ready()
  const m = e.ai.mode
  const f = k.reduced ? 0 : Math.floor(k.time * 4) % 2
  const down = m === 'down'
  // (Just after a ring or a fan has left him his hands are still out.)
  const flung = m === 'float' && (e.ai.fire as number) > (e.ai.phase === 2 ? 2.1 : 3.1) - 0.24
  const pose: KingPose = down ? (f ? 'dazed1' : 'dazed0') : e.ai.tell > 0 ? 'breath' : flung ? 'throw' : f ? 'rest1' : 'rest0'
  const eye: KingEye = down ? 'card' : pose === 'breath' ? 'thin' : pose === 'throw' ? 'wide' : looks(e, k)
  // He hangs over his shadow, and is up and down there; low and still while he is dazed.
  const y = feet - 2 - (down || k.reduced ? 0 : m === 'rise' ? Math.round((1 - Math.max(0, e.ai.t) / 0.7) * 2) : Math.round(2 + Math.sin(k.time * 2)))
  const n = worn(e)
  const lean = LEAN[n]! + (down ? 1 : 0)
  const as = (name: string, c: Canvas) => (k.flash ? struck(name, c) : c)
  lay(g, as(pose, body(pose)), x, y)
  lay(g, as(`eye.${eye}`, eyeOf(eye)), x, y)
  wear(g, as(`crown.${n}.${lean}`, crown(n, lean)), x + lean, y + BROW + (down ? 1 : 0))
}

/** Which way the crown rolled, a px count from under him, for each of him: clear of what lies in the room, and it stays where it is when that is taken. */
const rolled = new WeakMap<Enemy, number>()
function rollOf(e: Enemy, k: PicKit): number {
  let d = rolled.get(e)
  if (d === undefined) {
    const y = e.y + e.r
    const free = (px: number) => k.s.map.pickups.every(p => Math.hypot(p.x - e.x - px / 16, (p.y - y) * 0.8) > 1.3)
    rolled.set(e, (d = [30, -30, 44, -44].find(free) ?? 30))
  }
  return d
}

/** The crown on its own, `t` seconds after the blow: over his brow until it lets go, off the side of him, one hop, half a turn, and down. */
function loose(e: Enemy, k: PicKit, t: number): Standing {
  const to = rollOf(e, k)
  const m = Math.sign(to)
  const part = (from: number, s: number) => Math.max(0, Math.min(1, (t - from) / s))
  const fell = part(LETS, DROP)
  const hop = part(LETS + DROP, HOP)
  const roll = part(LETS + DROP + HOP, ROLL)
  const x = m * (3 + (Math.abs(to) - 15) * fell ** 0.7 + 5 * hop + 7 * roll)
  const top = -BROW - 3 + UP * part(0, 0.12) ** 0.5
  const up = fell < 1 ? top * (1 - fell ** 2) : Math.sin(hop * Math.PI) * 6
  const step: number = !fell ? 0 : fell < 0.35 ? 1 : fell < 0.8 ? 2 : hop < 0.6 ? 3 : hop < 1 ? 4 : -1
  const c = step < 0 ? crownDown() : crown(3, TUMBLE[step]!)
  return { x: e.x + Math.round(x) / 16, y: e.y + e.r + 0.5, foot: 0, draw: (g, px, feet) => wear(g, turned(`king.loose.${step}`, c, m < 0), px, feet - 6 - Math.round(up)) }
}

/** What is only light: no card, no edge, not lit by anything. (Three thin sheets of it, one on the other, for one lets the room through.) */
function light(e: Enemy, draw: (g: G, x: number, y: number) => void): Standing[] {
  const one: Standing = { x: e.x, y: e.y, foot: e.r + 1 / 16, big: true, draw: (g, x, feet) => {
    g.globalAlpha = 0.66
    g.fillStyle = '#ffffff'
    draw(g, Math.round(x), Math.round(feet) - 2 + MID)
    g.globalAlpha = 1
  } }
  return [one, one, one]
}

export const king: FoePic = {
  tells: true,
  flies: false,
  tall: 55,
  light: e => ({ x: e.x, y: e.y, r: 5, color: '#ff2fa0', a: e.ai.mode === 'down' || e.ai.tell > 0 ? 1 : 0.7 }),
  draw,
  fall(e, k) {
    const { t } = k
    const still = k.reduced
    const out: Standing[] = []
    // (Then he has not lost it yet.)
    if (!k.sideB || t < LINE) out.push(loose(e, k, still ? 9 : k.sideB ? Math.min(t, LETS) : t))
    if (t >= GONE) return out
    wake(0.3)
    const x = e.x, y = e.y
    const card = (...all: Canvas[]): Standing => ({ x, y, foot: e.r + 1 / 16, big: true, draw: (g, px, feet) => { for (const c of all) lay(g, c, px, feet - 2) } })
    if (still) {
      k.lights.push({ x, y: y - 0.3, r: t < 1 ? 5 : 1.5, color: t < 1 ? '#ffb25c' : '#8a7ab8', a: t < 1 ? 1 : 0.4 })
      out.push(card(t < 1 ? cutOf(TABLE[1], TABLE[2]) : dark()))
      return out
    }
    if (t < LINE) {
      const at = LAST.filter(l => t >= l[0]).at(-1)
      out.push(card(...(at ? [cutOf(at[1], at[2])] : [struck('dazed0', body('dazed0')), struck('eye.card', eyeOf('card'))])))
      k.lights.push({ x, y: y - 0.3, r: t < 0.3 ? 5 : t < 1 ? 5.5 : 4, color: t < 0.3 ? '#ff2fa0' : t < 1 ? '#ffb25c' : '#ffe9c0', a: 1 })
      return out
    }
    const q = Math.floor(((t - LINE) / OUT.dot) * 6)
    const w = [21, 14, 7, 0, 0, 0][q]!
    out.push(...light(e, (g, px, py) => {
      if (w) { g.fillRect(px - w, py, w * 2 + 1, 1); g.fillRect(px - Math.floor(w * 0.6), py - 1, Math.floor(w * 0.6) * 2 + 1, 3) }
      else if (q < 5) { g.fillRect(px - 1, py - 1, 3, 3); g.fillRect(px - 3 + q - 3, py, 7 - (q - 3) * 2, 1); g.fillRect(px, py - 3 + q - 3, 1, 7 - (q - 3) * 2) }
      else g.fillRect(px, py, 1, 1)
    }))
    k.lights.push({ x, y: y - 0.3, r: 3.4 - q * 0.45, color: '#dff4ff', a: 0.95 - q * 0.13 })
    return out
  },
}
