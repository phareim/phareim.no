/**
 * LORD OVERDUB's picture (`../../engine/foes/overdub.ts`): the figure is cut in `overdubCut.ts`, one sheet a pose; here
 * is which, and what a recording worn nine times over does at its edges: bands of him slip sideways, he prints twice
 * in two colours, and the more he loses the worse it gets. Here too what stands round him: the copy of the hero, the
 * shelves, Mossa and the iron, and his fall. His rows are his small likeness in the Monster Book, and Alma's poses
 * (`alma_*`), whom the reel draws (`renderer.ts` `queueTape`). `overdub_0`, `overdub_1` are the ghost of the decks (`../folk/paperFolk.ts`).
 */
import type { Enemy } from '../../types'
import { TILE } from '../../types'
import { copyAt, LAG, MOSSA, overdubMind, RACK, REEL, STROKES, type OverdubMind, type Rack } from '../../engine/foes/overdub'
import { CELL_H, CELL_W } from '../../world/cells'
import type { FoePic, G, PicKit, Standing } from '../pics'
import { sheet, speck, turned, type Canvas } from './cutout'
import { cutOverdub, OVERDUB_AT, OVERDUB_H, OVERDUB_PAD, OVERDUB_W, type OverdubPose } from './overdubCut'
import { TAPE_RAW } from '../spritesTape'
import { inRoom } from './whisper'

const HOT = '#ff2fa0'
const COOL = '#2ff3ff'
const num = (v: unknown) => (v as number | undefined) ?? 0
const AX = OVERDUB_AT.x + OVERDUB_PAD.x
const AY = OVERDUB_AT.y + OVERDUB_PAD.y

function poseOf(e: Enemy, time: number, reduced: boolean): OverdubPose {
  const { ai } = e
  const beat = (hz: number) => (reduced ? 0 : Math.floor(time * hz) % 2)
  const bare = num(ai.phase) === 3 && ai.mode !== 'record'
  if (ai.mode === 'last') return 'last'
  if (e.flash > 0) return 'hurt'
  if (ai.mode === 'change') return beat(5) ? 'change1' : 'change0'
  if (ai.mode === 'over') return 'hurt'
  if (ai.mode === 'record') return num(ai.step) < 2 ? 'enough' : num(ai.step) < 4 ? 'parry' : beat(12) ? 'lock1' : 'lock0'
  if (ai.mode === 'pant') return 'pant'
  if (ai.mode === 'burst') return 'burst'
  if (ai.mode === 'call') return 'call'
  if (ai.step === 'tell') return bare ? 'bareTell' : 'tell'
  if (ai.step === 'dash' || ai.step === 'rest') return bare ? 'bareDash' : 'dash'
  if (bare) return beat(6) ? 'bare1' : 'bare0'
  if (ai.lock) return beat(12) ? 'lock1' : 'lock0'
  if (num(ai.parry) > 0) return 'parry'
  if (num(ai.point) > 0) return 'point'
  return beat(2.5) ? 'stand1' : 'stand0'
}

/** Which way he is turned: at the hero, at her while they fence, at Mossa. (Down and up go by where the hero is.) */
function facesLeft(e: Enemy, k: PicKit): boolean {
  if (e.dir === 'left' || e.dir === 'right') return e.dir === 'left'
  return e.ai.mode !== 'last' && k.s.hero.x < e.x
}

/** How far gone he is, 0 to 1. */
const worn = (e: Enemy) => Math.max(0, Math.min(1, 1 - e.hp / e.maxHp))

/** A sheet drawn in bands, some of them out of line: the tape's edge has gone. `amount` 0 to 1; `tick` its beat. */
function slipped(g: G, c: Canvas, x: number, y: number, amount: number, tick: number) {
  let at = 0
  for (let i = 0; at < c.height; i++) {
    const h = 3 + Math.floor(speck(i, tick) * 9)
    const off = speck(i + 40, tick) < amount * 0.55 ? Math.round((speck(i, tick + 7) - 0.5) * (4 + amount * 12)) : 0
    const hh = Math.min(h, c.height - at)
    g.drawImage(c, 0, at, c.width, hh, x + off, y + at, c.width, hh)
    at += h
  }
}

function figure(g: G, e: Enemy, x: number, feet: number, k: PicKit & { flash: boolean }) {
  const pose = poseOf(e, k.time, k.reduced)
  const name = `overdub.${pose}`
  const flip = facesLeft(e, k)
  const cut = sheet(name, OVERDUB_W, OVERDUB_H, p => cutOverdub(p, pose), OVERDUB_PAD.x, OVERDUB_PAD.y)
  const px = Math.round(x) - (flip ? OVERDUB_W - AX : AX)
  const py = Math.round(feet) - AY
  const w = worn(e)
  // (Eight times a second at most, and long still spells between while he is whole.)
  const tick = k.reduced ? 0 : Math.floor(k.time * 8)
  const born = e.ai.mode === 'idle'
  const bad = born ? 1 : k.flash ? 0.9 : Math.min(1, 0.08 + w * 0.85)
  const now = !k.reduced && (born || speck(tick, 5) < 0.12 + w * 0.75)
  if (e.ai.mode === 'last' && num(e.ai.at) >= STROKES.first) { torn(g, cut, turned(name, cut, flip), px, py, num(e.ai.at)); return }
  // Printed twice, a little apart: magenta one way, cyan the other.
  const off = 1 + Math.round(w * 2) + (now ? 1 : 0)
  if (w > 0.05 || born || k.flash) {
    g.globalAlpha = 0.85
    g.drawImage(turned(name, cut, flip, HOT), px - off, py)
    g.drawImage(turned(name, cut, flip, COOL), px + off, py)
    g.globalAlpha = 1
  }
  const own = turned(name, cut, flip, k.flash ? '#fff4ff' : undefined)
  if (now) slipped(g, own, px, py, bad, tick)
  else g.drawImage(own, px, py)
  // Static off his edges.
  const n = Math.round(2 + w * 22) + (born ? 26 : 0)
  for (let i = 0; i < n; i++) {
    const q = k.reduced ? i : i + tick * 31
    const sx = Math.round(x + (speck(q, 1) - 0.5) * 44)
    const sy = Math.round(feet - 6 - speck(q, 2) * 58)
    g.fillStyle = [HOT, COOL, '#fff4ff', '#9a4ff0'][i % 4]!
    g.fillRect(sx, sy, 1 + Math.round(speck(q, 3) * (2 + w * 5)), 1)
  }
}

/**
 * The last cut: a stroke from her side in magenta, one from the hero's in cyan, each as long as the picture is held;
 * then the four pieces of him part along them, and turn, and drift down like what they are.
 */
function torn(g: G, _c: Canvas, c: Canvas, x: number, y: number, t: number) {
  const w = c.width
  const h = c.height
  const mid = { x: w * 0.5, y: h * 0.5 }
  const k = Math.max(0, (t - STROKES.tear) / (STROKES.end - STROKES.tear))
  // Which side of the one stroke, and of the other (they cross at his heart).
  const piece = (a: number, b: number) => {
    g.save()
    const dx = (a ? 1 : -1) * k * 15 * (b ? 0.5 : 1)
    const dy = (b ? 1 : -1) * k * 7 + k * k * 26
    g.translate(Math.round(dx), Math.round(dy))
    g.beginPath()
    // The quarter between the two lines, as a triangle out past the sheet's edge.
    const far = 160
    const ends = [[-far, -far * 0.62], [far, -far * 0.8], [far, far * 0.62], [-far, far * 0.8]] as const
    const [p, q] = a ? (b ? [2, 1] : [1, 0]) : b ? [3, 2] : [0, 3]
    g.moveTo(x + mid.x, y + mid.y)
    g.lineTo(x + mid.x + ends[p!]![0], y + mid.y + ends[p!]![1])
    g.lineTo(x + mid.x + ends[q!]![0], y + mid.y + ends[q!]![1])
    g.closePath()
    g.clip()
    g.globalAlpha = k > 0.75 ? 1 - (k - 0.75) * 4 : 1
    g.drawImage(c, x, y)
    g.restore()
  }
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) piece(a, b)
  if (k > 0.35) return
  const stroke = (from: number, color: string, ax: number, ay: number, bx: number, by: number) => {
    if (t < from) return
    const run = Math.min(1, (t - from) / 0.1)
    for (let i = 0; i <= 90 * run; i++) {
      const q = i / 90
      const thick = 1 + Math.round(3 * Math.sin(q * Math.PI))
      const sx = Math.round(x + mid.x + ax + (bx - ax) * q)
      const sy = Math.round(y + mid.y + ay + (by - ay) * q)
      g.fillStyle = color
      g.fillRect(sx, sy - thick + 1, 2, thick * 2)
      g.fillStyle = '#ffffff'
      g.fillRect(sx, sy, 2, Math.max(1, thick - 1))
    }
  }
  stroke(STROKES.first, HOT, -62, -38, 62, 38)
  stroke(STROKES.second, COOL, 62, -46, -62, 46)
}

// ---- what stands round him ---------------------------------------------------------------------------------------

/** One bank of his shelves, up out of the floor by `k` 0 to 1: boards, and a tape on every one, each with its light. */
function bank(g: G, x: number, feet: number, k: number, seed: number, w: number) {
  const H = 38
  const c = sheet(`rack.${seed % 4}.${w}`, w, H, p => {
    p.poly([0, 0, w, 0, w, H, 0, H], '#1c1030', { lit: '#c98576', shade: '#3a2418', ink: null })
    for (let r = 0; r < 4; r++) {
      const y = 2 + r * 9
      p.dot(1, y + 7, '#6a4432', w - 2, 2)
      p.dot(1, y + 7, '#a8787a', w - 2, 1)
      for (let i = 0; i * 7 + 8 < w; i++) {
        const v = speck(i + r * 9, seed + 3)
        if (v < 0.12) continue
        const col = ['#7a4a5c', '#4c6a80', '#8a6a4a', '#5c5490', '#9e1638'][Math.floor(v * 41) % 5]!
        p.dot(2 + i * 7, y + 1, col, 6, 6)
        p.dot(2 + i * 7, y + 1, '#e8dcc8', 6, 2)
        p.dot(3 + i * 7, y + 4, v > 0.6 ? '#ffd23f' : HOT)
        p.dot(6 + i * 7, y + 4, v > 0.6 ? '#ffd23f' : HOT)
      }
    }
  })
  const h = Math.max(1, Math.round(H * k))
  g.drawImage(c, 0, 0, w, H, Math.round(x - w / 2), Math.round(feet) - h, w, h)
  // The hinge it stands up on.
  g.fillStyle = '#fff4ff'
  g.fillRect(Math.round(x - w / 2), Math.round(feet) - 1, w, 1)
}
function rackUp(r: Rack): number {
  const t = r.t - RACK.tell
  if (t < 0) return 0
  if (t < RACK.snap) return 1.12 * (t / RACK.snap)
  if (t < RACK.snap + RACK.up) return 1
  return Math.max(0, 1 - (t - RACK.snap - RACK.up) / RACK.down)
}
function banks(r: Rack): Standing[] {
  const k = rackUp(r)
  if (k <= 0) return []
  const out: Standing[] = []
  const step = r.uy ? 1.25 : 2
  for (let u = step / 2, i = 0; u < r.len; u += step, i++) {
    out.push({ x: r.x0 + r.ux * u, y: r.y0 + r.uy * u + (r.uy ? 0.2 : 0.35), big: true, draw: (g, x, feet) => bank(g, x, feet, k, i * 3 + Math.round(r.x0 + r.y0), r.uy ? 24 : 32) })
  }
  return out
}

/** The hero as he was: printed twice, a little apart, and a hole where his face would be. */
function copy(e: Enemy, k: PicKit): Standing[] {
  const at = copyAt(e)
  if (!at) return []
  const cut = at.cut
  const dir = cut ? (Math.abs(Math.cos(cut.a)) > 0.7 ? (Math.cos(cut.a) < 0 ? 'left' : 'right') : Math.sin(cut.a) < 0 ? 'up' : 'down') : at.dir
  const key = dir === 'left' || dir === 'right' ? 'side' : dir
  const flip = dir === 'left'
  const name = `hero_${key}_${cut ? 'atk' : at.walk ? Math.floor(at.t * 7) % 2 : 0}`
  return [{
    x: at.x, y: at.y,
    draw(g, x, feet) {
      const j = k.reduced ? 0 : Math.floor(k.time * 12) % 3 === 0 ? 1 : 0
      k.put(g, name, x - 2 - j, feet, flip, false, 1, 1, HOT)
      k.put(g, name, x + 2 + j, feet, flip, false, 1, 1, '#9a4ff0')
      k.put(g, name, x, feet, flip)
      // Worn already: every fourth line of him is gone.
      g.fillStyle = '#1c1030'
      for (let i = 0; i < 4; i++) g.fillRect(Math.round(x) - 6, Math.round(feet) - 2 - i * 4 - (k.reduced ? 0 : Math.floor(k.time * 6) % 4), 12, 1)
      if (!cut) return
      // Its cut, round from the one side to the other.
      const a0 = cut.a - 1.1
      for (let i = 0; i <= 22 * at.k; i++) {
        const a = a0 + (i / 22) * 2.2
        for (const [r, c] of [[20, HOT], [18, '#ffffff'], [16, '#9a4ff0']] as const) {
          g.fillStyle = c
          g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(feet - 6 + Math.sin(a) * r * 0.9), 2, 2)
        }
      }
    },
  }]
}

/** Mossa: in by the door in her good shoes, and then by the machine with the iron shut and his sword in it. */
function mossa(e: Enemy, k: PicKit): Standing[] {
  const { ai } = e
  if (num(ai.phase) !== 3 || (ai.mode === 'record' && num(ai.step) < 2)) return []
  const rx = Math.floor(e.home.x / CELL_W) * CELL_W
  const ry = Math.floor(e.home.y / CELL_H) * CELL_H
  const p = ai.mode === 'record' && ai.step === 2 ? 1 - Math.max(0, num(ai.t) / num(ai.full)) : 1
  const has = ai.mode !== 'record' || num(ai.step) >= 4
  // To him, and, once she has what she came for, back to the machine.
  const back = ai.mode !== 'record' ? 1 : ai.step === 5 ? 1 - Math.max(0, num(ai.t) / num(ai.full)) : 0
  const [from, to, q] = back > 0 ? [MOSSA.iron, MOSSA.at, back] : [MOSSA.from, MOSSA.iron, p]
  const walks = q < 1
  return [{
    x: rx + from.x + (to.x - from.x) * q, y: ry + from.y + (to.y - from.y) * q,
    big: true,
    draw(g, x, feet) {
      const hop = walks && !k.reduced && Math.floor(k.time * 7) % 2 ? 1 : 0
      k.put(g, `mossa_${walks ? 0 : Math.floor(k.time * 2) % 2}`, x, feet - hop, true)
      iron(g, Math.round(x) + 6, Math.round(feet) - 9 - hop, has)
    },
  }]
}
/** The waffle iron (it was a breastplate): shut, and, once it has it, his sword standing out of it. */
export function iron(g: G, x: number, y: number, sword: boolean) {
  const put = (c: string, dx: number, dy: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h) }
  if (sword) {
    for (let i = 0; i < 22; i++) { put('#0b0616', 5 + i, -3 - Math.round(i * 0.5), 1, 4); put('#fff4ff', 5 + i, -2 - Math.round(i * 0.5), 1, 1); put(HOT, 5 + i, -1 - Math.round(i * 0.5), 1, 1) }
    put('#ffd23f', 26, -16, 2, 6)
    put('#0b0616', 28, -14, 4, 3)
  }
  put('#0b0616', -1, -5, 11, 11)
  put('#8f86b8', 0, -4, 9, 4)
  put('#5a5285', 0, 1, 9, 4)
  put('#cfc6ff', 0, -4, 9, 1)
  for (let i = 1; i < 9; i += 2) { put('#1c1030', i, -3, 1, 3); put('#1c1030', i, 1, 1, 3) }
  put('#ff8a3d', 0, 0, 9, 1)
  put('#6a4432', -5, -1, 5, 2)
}

export const overdub: FoePic = {
  prefix: 'overdubFight',
  tall: 48,
  holds: (e, s) => e.ai.mode === 'last' || e.ai.mode === 'record' || !!s.dialog,
  tells: true,
  light(e) {
    const open = e.ai.mode === 'change' || num(e.ai.phase) === 3
    return [
      { x: e.x, y: e.y - 1.4, r: 4, color: open ? '#ffd23f' : HOT, a: 0.6 },
      { x: e.x, y: e.y - 0.4, r: 2.6, color: '#fff4ff', a: 0.7 },
      ...(e.ai.lock ? [{ x: e.x + (e.dir === 'left' ? -0.8 : 0.8), y: e.y - 0.8, r: 5, color: COOL, a: 0.9 }] : []),
    ]
  },
  draw: figure,
  more(e, k) {
    const m = e.mind as unknown as OverdubMind | undefined
    return [...copy(e, k), ...(m?.racks ?? []).flatMap(banks), ...mossa(e, k)]
  },
  floor(e, time) {
    if (e.ai.mode === 'idle') return null
    if (e.ai.mode === 'last') {
      // The room goes dark round him for as long as the picture is held.
      return (g, cx, cy) => { g.save(); inRoom(g, e, cx, cy); g.globalAlpha = 0.62 * Math.min(1, Math.max(0, num(e.ai.at) + 1.1)); g.fillStyle = '#05030c'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore() }
    }
    return (g, cx, cy) => {
      g.save()
      inRoom(g, e, cx, cy)
      const x = e.x * TILE - cx
      const y = e.y * TILE - cy + 6
      const dot = (px: number, py: number, c: string, a: number, w = 1) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(Math.round(px), Math.round(py), w, w) }
      // Eleven ticks about his feet: what is left of the reel. When the last is out he must change it.
      if (num(e.ai.phase) === 1 && e.ai.mode !== 'change') {
        const left = Math.max(0, REEL - num(e.ai.reel))
        for (let i = 0; i < REEL; i++) {
          const a = -Math.PI / 2 + (i / REEL) * Math.PI * 2
          const on = i < Math.ceil(left)
          const last = left < 2.2 && Math.floor(time * 8) % 2 === 0
          for (let r = 31; r < (on ? 39 : 34); r++) dot(x + Math.cos(a) * r, y + Math.sin(a) * r, on ? (last ? '#ffffff' : HOT) : '#5a5285', on ? 1 : 0.7, 2)
        }
        // The way the copy has come and is about to go (it is `LAG` seconds behind).
        const took = overdubMind(e).took
        const at = num(e.ai.reel) - LAG
        for (const q of took) if (q.t > at && q.t < at + 1.1 && Math.floor(q.t * 20) % 3 === 0) dot(q.x * TILE - cx, q.y * TILE - cy + 5, HOT, at > -1 ? 0.8 : 0.35, 2)
      }
      // Where the blades met: rings, one colour out of each side of the tape.
      for (const r of overdubMind(e).rings) {
        const k = r.t / 0.7
        for (const [c, d] of [[COOL, 0], [HOT, 0.35], ['#ffffff', 0.12]] as const) {
          const R = (k * 3.6 + 0.3 - d) * TILE
          if (R < 2) continue
          const n = Math.round(R * 1.8)
          for (let i = 0; i < n; i++) dot(r.x * TILE - cx + Math.cos((i / n) * 6.283) * R, r.y * TILE - cy + Math.sin((i / n) * 6.283) * R, c, 1 - k, 2)
        }
      }
      g.globalAlpha = 1
      g.restore()
    }
  },
}

// ---- rows --------------------------------------------------------------------------------------------------------
const SMALL = [
  '.........kkkkkk.........',
  '........kGgGgGGk........',
  '....k..kgGkkkGGGk..k....',
  '....kPkkGwwksssGkkPk....',
  '....kPPkwwwkwcsskPPk....',
  '....kPPkkkwksssskPPk....',
  '.....kPkkpwkssssskk.....',
  '.....kPkwwwknnnsk.......',
  '......kkwkwkskkk........',
  '.......kwwwkssk.........',
  '......kkkwwkskkk........',
  '.....kvVuwwpwuVvk.......',
  '....kvVuVuwpwVuVvkkkkk..',
  '....kVukVuVpuVukVuVwwkyk',
  '....kVukuVuVuVukkkkkkyk.',
  '....kVukVuVuVuk.....k...',
  '....kwwkuVuVuVk.........',
  '.....kkkVuVuVuVk........',
  '......kVuVkkuVuk........',
  '......kVuk.kPkVuk.......',
  '.....kVuk..kPPkVk.......',
  '.....kVk...kPPkVuk......',
  '.....kkkk...kkkkkk......',
  '....kkkwkk..kkkwkkk.....',
]
/**
 * Alma on the reel, as Side B shows her: her own figure (`spritesTape.ts` `alma_0`: the hair, the coat to her heels) with
 * the sword arm taken off and put back as the pose has it. She walks with that same figure between two of them.
 */
const HER = TAPE_RAW.alma_0!
const PW = 54
const PH = 40
/** Where her left heel's column and her head's top row come in a pose. */
const HX = 16
const HY = PH - HER.length
type Px = [x: number, y: number]
/** What she is without that arm and its blade: the hand and the hilt stood in front of the coat. */
const BODY = HER.map((r, y) => {
  const at = y < 14 ? 14 : [15, 16, 16, 16, 14, 14, 14, 15, 15, 16][y - 14] ?? r.length
  return at >= r.length ? r : y >= 17 && y <= 20 ? `${r.slice(0, 10)}${['yYYYYk', 'yYYk', 'yYYk', 'kkkk'][y - 17]}` : r.slice(0, at)
})

function pose(hand: Px, tip: Px, o: { stride?: number; lean?: number; kneel?: boolean } = {}): string[] {
  const g = Array.from({ length: PH }, () => Array<string>(PW).fill('.'))
  const lean = (y: number) => Math.round(((PH - 1 - y) / 26) * (o.lean ?? 0))
  const set = (x: number, y: number, c: string) => { const X = Math.round(x) + lean(Math.round(y)); const Y = Math.round(y); if (X >= 0 && X < PW && Y >= 0 && Y < PH) g[Y]![X] = c }
  /** A line of ink with a dark edge all round it. */
  const limb = (a: Px, b: Px, wide: number, ink: (k: number, side: number) => string) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)
    const nx = -(b[1] - a[1]) / (n / 2)
    const ny = (b[0] - a[0]) / (n / 2)
    for (const edge of [true, false]) for (let i = 0; i <= n; i++) for (let w = 0; w < wide; w++) {
      const x = a[0] + (b[0] - a[0]) * (i / n) + nx * (w - (wide - 1) / 2)
      const y = a[1] + (b[1] - a[1]) * (i / n) + ny * (w - (wide - 1) / 2)
      if (edge) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) set(x + dx, y + dy, 'k') } else set(x, y, ink(i / n, w))
    }
  }
  const drop = o.kneel ? 6 : 0
  BODY.forEach((r, y) => {
    // On one knee the coat's middle is gone, and its hem lies out over the floor.
    if (o.kneel && y >= 22 && y < 28) return
    const step = y < 23 ? 0 : (o.stride ?? 0) + (o.kneel ? 2 : 0)
    ;[...r].forEach((c, x) => {
      if (c === '.') return
      const X = HX + x + (x < 8 ? -step : x > 9 ? step : 0)
      set(X, HY + y + (y < 22 ? drop : 0), c)
      if (x === 8 || x === 9) for (let q = 1; q <= step; q++) { set(X - q, HY + y, 'Y'); set(X + q, HY + y, 'Y') }
    })
  })
  const from: Px = [HX + 13, HY + 16 + drop]
  const at: Px = [HX + hand[0], HY + hand[1]]
  const end: Px = [HX + tip[0], HY + tip[1]]
  const d = Math.hypot(end[0] - at[0], end[1] - at[1])
  const u: Px = [(end[0] - at[0]) / d, (end[1] - at[1]) / d]
  limb(at, end, 2, (k, side) => (k > 0.96 || !side ? 'w' : 'W'))
  limb([at[0] + u[0] * 2 - u[1] * 3, at[1] + u[1] * 2 + u[0] * 3], [at[0] + u[0] * 2 + u[1] * 3, at[1] + u[1] * 2 - u[0] * 3], 1, () => 'y')
  limb([at[0] - u[0] * 3, at[1] - u[1] * 3], at, 1, () => 'P')
  limb(from, at, 3, k => (k > 0.72 ? 'S' : 'y'))
  return g.map(r => r.join(''))
}
const ALMA: Record<string, string[]> = {
  /** At her ease, the point low. */
  alma_guard: pose([15, 20], [28, 27]),
  alma_cut: pose([18, 15], [34, 13], { stride: 3, lean: 2 }),
  alma_lock: pose([18, 13], [25, -8], { stride: 2, lean: 1 }),
  alma_thrown: pose([16, 9], [24, -5], { stride: 1, lean: -10 }),
  /** On one knee, and up again by the sword. */
  alma_down: pose([18, 19], [18, 29], { kneel: true }),
}
export const OVERDUB_ROWS: Record<string, string[]> = {
  ...Object.fromEntries(['0', '1', 'hurt', 'tell'].map(f => [`overdubFight_${f}`, SMALL])),
  ...ALMA,
}
