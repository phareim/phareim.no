/**
 * LORD OVERDUB's picture (`../../engine/foes/overdub.ts`): the figure is cut in `overdubCut.ts`, one sheet a pose; here
 * is which, and what a recording worn nine times over does at its edges: bands of him slip sideways, he prints twice
 * in two colours, and the more he loses the worse it gets. Here too what stands round him: the copy of the hero, the
 * shelves, up out of the floor or through the air, his bare hands, Alma, Mossa and the iron (`sistersCut.ts`), and his
 * fall. His rows are his small likeness in the Monster Book. `overdub_0`, `overdub_1` are the ghost of the decks (`../folk/paperFolk.ts`).
 */
import type { Enemy } from '../../types'
import { TILE } from '../../types'
import { almaAt, CLAW, copyAt, cutterAt, isOpen, LAG, MOSSA, overdubMind, RACK, REEL, SLIP, STROKES, THROW, type Flying, type OverdubMind, type Rack } from '../../engine/foes/overdub'
import { gazeAt, seenWide } from '../../engine/util'
import { CELL_H, CELL_W } from '../../world/cells'
import type { FoePic, G, PicKit, Standing } from '../pics'
import { heroWhole, WHOLE } from '../finaleHero'
import { sheet, speck, STRUCK, turned, type Canvas } from './cutout'
import { cutOverdub, OVERDUB_AT, OVERDUB_H, OVERDUB_PAD, OVERDUB_W, type OverdubPose } from './overdubCut'
import { ALMA_POSES, cutAlma, cutIron, cutMossa, HANDS, IRON_AT, PHOSPHOR, SISTER, type AlmaPoseName, type IronState, type MossaPose } from './sistersCut'
import { inRoom } from './whisper'

const HOT = '#ff2fa0'
const COOL = '#2ff3ff'
const num = (v: unknown) => (v as number | undefined) ?? 0
const AX = OVERDUB_AT.x + OVERDUB_PAD.x
const AY = OVERDUB_AT.y + OVERDUB_PAD.y

/** Him in her sister's moment, step by step: RECORD, the door, who is that, the lunge into the iron, and what is left in his hand. */
const RECORD: OverdubPose[] = ['enough', 'enough', 'stand0', 'parry', 'dash', 'dash', 'bend', 'hurt', 'hurt']

/** `now`: the game's own clock. */
function poseOf(e: Enemy, time: number, reduced: boolean, now: number): OverdubPose {
  const { ai } = e
  const beat = (hz: number) => (reduced ? 0 : Math.floor(time * hz) % 2)
  const bare = num(ai.phase) === 3 && ai.mode !== 'record'
  if (ai.mode === 'last') return 'last'
  if (e.flash > 0) return 'hurt'
  if (ai.mode === 'change') return beat(5) ? 'change1' : 'change0'
  if (ai.mode === 'over') return 'hurt'
  if (ai.mode === 'record') return RECORD[num(ai.step)] ?? 'hurt'
  // Both hands over his head, and a shelf in them; the hands themselves; and the half of a moment he is nowhere.
  if (ai.mode === 'lift') return 'call'
  if (ai.mode === 'claw') return ai.step === 'hand' ? 'bareTell' : num(ai.raked) > now ? 'bareDash' : ai.step === 'rest' ? 'pant' : beat(9) ? 'bare1' : 'bare0'
  if (ai.mode === 'slip') return ai.step === 'out' ? 'burst' : 'bareTell'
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
  const pose = poseOf(e, k.time, k.reduced, k.s.elapsed)
  const name = `overdub.${pose}`
  // (His guard goes over to the other side of the tape: for a moment he is turned both ways.)
  const turns = num(e.ai.called) > REEL - 0.6
  const flip = facesLeft(e, k) !== (turns && !k.reduced && Math.floor(k.time * 14) % 2 === 1)
  const cut = sheet(name, OVERDUB_W, OVERDUB_H, p => cutOverdub(p, pose), OVERDUB_PAD.x, OVERDUB_PAD.y)
  const px = Math.round(x) - (flip ? OVERDUB_W - AX : AX)
  const py = Math.round(feet) - AY
  const w = worn(e)
  // (Eight times a second at most, and long still spells between while he is whole.)
  const tick = k.reduced ? 0 : Math.floor(k.time * 8)
  const born = e.ai.mode === 'idle'
  const bad = born ? 1 : k.flash ? 0.9 : Math.min(1, 0.08 + w * 0.85)
  const now = !k.reduced && (born || speck(tick, 5) < 0.12 + w * 0.75)
  if (e.ai.mode === 'last' && num(e.ai.at) >= STROKES.first) { torn(g, turned(name, cut, flip), px, py, Math.round(x) - px, num(e.ai.at)); return }
  // Printed twice, a little apart: magenta one way, cyan the other.
  const off = 1 + Math.round(w * 2) + (now ? 1 : 0)
  if ((w > 0.05 || born || k.flash) && e.ai.mode !== 'slip') {
    g.globalAlpha = 0.85
    g.drawImage(turned(name, cut, flip, HOT), px - off, py)
    g.drawImage(turned(name, cut, flip, COOL), px + off, py)
    g.globalAlpha = 1
  }
  const own = turned(name, cut, flip, k.flash ? STRUCK : undefined)
  const gone = e.ai.mode === 'slip' ? (e.ai.step === 'out' ? 1 - (num(e.ai.t) - SLIP.tell + SLIP.gone) / SLIP.gone : e.ai.step === 'in' ? Math.max(0, num(e.ai.t) - 0.12) / (SLIP.tell - SLIP.gone) : 0) : 0
  if (gone > 0) {
    // Out in bands: every strip of him leaves for a side of its own, and comes back from it.
    const q = Math.min(1, gone)
    for (let at = 0, i = 0; at < own.height; i++) {
      const h = 3 + Math.floor(speck(i, 77) * 7)
      const hh = Math.min(h, own.height - at)
      const off = Math.round((i % 2 ? 1 : -1) * q * q * (26 + speck(i, 78) * 46))
      if (speck(i, 79) > q * 0.8) g.drawImage(i % 3 === 1 && q > 0.3 ? turned(name, cut, flip, i % 2 ? HOT : COOL) : own, 0, at, own.width, hh, px + off, py + at, own.width, hh)
      at += h
    }
  } else if (now || turns) slipped(g, own, px, py, turns ? 1 : bad, tick)
  else g.drawImage(own, px, py)
  if (e.ai.mode === 'lift') shelf(g, x + (flip ? -2 : 2), feet - 62 - (k.reduced ? 0 : Math.floor(k.time * 20) % 2), 0, Math.round(num(e.ai.runs)))
  if (num(e.ai.raked) > k.s.elapsed) rake(g, x, feet - 16, num(e.ai.a), 1 - (num(e.ai.raked) - k.s.elapsed) / 0.2)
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

/** ALMA has said her last line, or is saying it: the two who end him stand there, one at each side, as large as each other. */
const eve = (e: Enemy, s: PicKit['s']) => e.ai.mode === 'last' && num(e.ai.at) >= 0 && (!s.dialog || s.dialog.line >= 3)
/** Those two (`cutterAt`): the same stance, the same sword. The hero is seen from behind, as in the ending. */
function cutters(e: Enemy, k: PicKit): Standing[] {
  if (!eve(e, k.s)) return []
  const t = num(e.ai.at)
  // They come up out of the dark as her line begins: lines of light first.
  const come = k.s.dialog ? Math.min(1, k.s.dialog.chars / 12) : 1
  const lines: Standing[] = t >= STROKES.first && t < STROKES.tear + 0.3
    // (In the air, so it is light and no paper: what is not opaque has no edge cut round it, `paper/standees.ts`.)
    ? [{ x: e.x, y: e.y + 0.05, big: true, draw(g, x, feet) { g.globalAlpha = 0.74 * Math.min(1, (STROKES.tear + 0.3 - t) / 0.3); cutsThrough(g, Math.round(x), Math.round(feet) - AY + OVERDUB_H * 0.5, t, 15, 99); g.globalAlpha = 1 } }]
    : []
  return [...lines, ...(['alma', 'hero'] as const).map((who): Standing => {
    const at = cutterAt(who, t)
    const flip = who === 'alma'
    const S = flip ? SISTER : WHOLE
    const [name, cut] = flip
      ? [`alma.${at.pose === 'cut' ? 'cut' : 'guard'}`, sheet(`alma.${at.pose === 'cut' ? 'cut' : 'guard'}`, SISTER.w, SISTER.h, p => cutAlma(p, at.pose === 'cut' ? 'cut' : 'guard'), SISTER.x, SISTER.y)]
      : [`heroWhole.${at.pose}`, heroWhole(at.pose)]
    return {
      x: e.x + at.x, y: e.y + at.y, big: true,
      draw(g: G, x: number, feet: number) {
        const px = Math.round(x) - (flip ? S.w - S.x : S.x)
        const py = Math.round(feet) - S.y
        const own = flip ? turned(name, cut, true) : cut
        for (let y = 0; y < own.height; y++) if (speck(y, 41) < come) g.drawImage(own, 0, y, own.width, 1, px, py + y, own.width, 1)
        if (at.pose !== 'cut') return
        // What the eye keeps of somebody who has just been there.
        g.globalAlpha = 0.45
        for (let y = 0; y < own.height; y += 2) g.drawImage(own, 0, y, own.width, 1, px + (flip ? 14 : -14), py + y + 4, own.width, 1)
        g.globalAlpha = 1
      },
    }
  })]
}

/**
 * The last cut: her stroke and the hero's, each a thin line through him from low on the one side to high on the other;
 * then the four pieces of him part along them, and turn, and drift down like what they are.
 */
function torn(g: G, c: Canvas, x: number, y: number, at: number, t: number) {
  const mid = { x: at, y: c.height * 0.5 }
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
    // (White inside, as all of it is.)
    if (k > 0) for (const end of [ends[p!]!, ends[q!]!]) {
      g.fillStyle = '#fff4ff'
      for (let i = 0; i < 13; i++) g.fillRect(Math.round(x + mid.x + Math.sign(end[0]) * i), Math.round(y + mid.y + (end[1] / far) * i) - 1, 1, 2 + Math.round(speck(i, end[1]) * 1.4))
    }
    g.restore()
  }
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) piece(a, b)
  // Open, and he does not know it yet: where the two have gone through him he is white.
  if (k <= 0) cutsThrough(g, x + mid.x, y + mid.y, t, 0, 14)
}
/** A cut in paper: a white line no wider than what made it, a nap along one side, from the blade's end on. `least`, `most`: how near and how far from the middle of him. */
function cutsThrough(g: G, x: number, y: number, t: number, least: number, most: number) {
  const stroke = (from: number, color: string, ax: number, ay: number, bx: number, by: number) => {
    const run = Math.min(1, (t - from) / STROKES.pass)
    if (run <= 0) return
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay))
    for (let i = 0; i <= n * run; i++) {
      const q = i / n
      const dx = Math.round(ax + (bx - ax) * q)
      if (Math.abs(dx) > most || Math.abs(dx) < least) continue
      const [sx, sy] = [Math.round(x) + dx, Math.round(y + ay + (by - ay) * q)]
      const nap = Math.round(speck(i, Math.abs(ax)) * 3)
      if (nap > 1) { g.fillStyle = color; g.fillRect(sx, sy + 2, 1, nap - 1) }
      g.fillStyle = '#ffffff'
      g.fillRect(sx, sy, 1, q > 0.1 && q < 0.85 ? 2 : 1)
    }
  }
  stroke(STROKES.first, '#7dffb8', 54, 33, -66, -41)
  stroke(STROKES.second, COOL, -54, 43, 66, -53)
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

/** A shelf off the wall with everything on it, on its way through the air: `turn` quarters round, its middle at (x, y). */
function shelf(g: G, x: number, y: number, turn: number, seed: number) {
  const [w, h] = [40, 20]
  const c = sheet(`shelf.${seed % 3}`, w, h, p => {
    p.poly([1, 1, w - 1, 1, w - 1, h - 1, 1, h - 1], '#1c1030', { lit: '#e0a08a', shade: '#3a2418' })
    for (const r of [0, 1]) {
      p.dot(2, 9 + r * 8, '#a8787a', w - 4, 2)
      for (let i = 0; i < 6; i++) {
        const v = speck(i + r * 9, seed + 3)
        if (v < 0.1) continue
        p.dot(3 + i * 6, 3 + r * 8, ['#7a4a5c', '#4c6a80', '#8a6a4a', '#5c5490', '#9e1638'][Math.floor(v * 41) % 5]!, 5, 6)
        p.dot(3 + i * 6, 3 + r * 8, '#fff4de', 5, 2)
        p.dot(4 + i * 6, 6 + r * 8, HOT)
        p.dot(6 + i * 6, 6 + r * 8, HOT)
      }
    }
  })
  g.save()
  g.translate(Math.round(x), Math.round(y))
  g.rotate((turn % 4) * Math.PI / 2)
  g.drawImage(c, -w / 2, -h / 2)
  g.restore()
}
/** A shelf in the air: over in an arc, turning, and loose tapes after it. */
function flying(q: Flying): Standing {
  const k = Math.min(1, q.t / THROW.fly)
  const z = 60 * (1 - k) + Math.sin(k * Math.PI) * 26
  return {
    x: q.x0 + (q.x - q.x0) * k, y: q.y0 + (q.y - q.y0) * k, big: true,
    draw(g, x, feet) {
      for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? HOT : '#fff4de'; g.fillRect(Math.round(x - (q.x - q.x0) * (3 + i * 3) - 3), Math.round(feet - z - 6 + (speck(i, 9) - 0.5) * 26), 5, 3) }
      shelf(g, x, feet - z - 8, Math.floor(k * 5), Math.round(q.x * 3))
    },
  }
}
/** What is left of one: boards, tapes, and tape. */
function wreck(w: { x: number; y: number; t: number }): Standing {
  const seed = Math.round(w.x * 7 + w.y * 3)
  return {
    x: w.x, y: w.y, big: true,
    draw(g, x, feet) {
      const c = sheet(`wreck.${seed % 3}`, 52, 22, p => {
        p.poly([4, 19, 22, 8, 25, 11, 8, 21], '#6a4432', { lit: '#e0a08a', shade: '#3a2418' })
        p.poly([20, 20, 46, 13, 47, 17, 22, 21], '#8a5a44', { lit: '#e0a08a', shade: '#3a2418' })
        p.poly([28, 14, 33, 2, 37, 3, 33, 16], '#6a4432', { lit: '#e0a08a', shade: '#3a2418' })
        for (let i = 0; i < 6; i++) { const [px, py] = [5 + speck(i, seed) * 38, 11 + speck(i, seed + 1) * 7]; p.poly([px, py, px + 7, py - 1, px + 7, py + 3, px, py + 4], ['#7a4a5c', '#4c6a80', '#9e1638'][i % 3]!, { lit: '#fff4de' }); p.dot(px + 2, py + 1, HOT); p.dot(px + 4, py + 1, HOT) }
      })
      // (It goes the way everything of his goes: in lines.)
      const gone = Math.max(0, (w.t - 4) / 1)
      for (let y = 0; y < c.height; y++) if (speck(y, seed) >= gone) g.drawImage(c, 0, y, c.width, 1, Math.round(x - c.width / 2), Math.round(feet) - c.height + y + 3, c.width, 1)
    },
  }
}
/** The marks of his hands in the air: four of them, side by side, round the way he struck. */
function rake(g: G, x: number, y: number, a: number, k: number) {
  for (let f = 0; f < 4; f++) {
    const r = 17 + f * 6
    for (let i = 0; i <= 26; i++) {
      const u = i / 26
      if (u > k * 1.6 || u < k * 1.2 - 0.6) continue
      const b = a - CLAW.arc / 2 + u * CLAW.arc
      const thick = 1 + Math.round(2 * Math.sin(u * Math.PI))
      g.fillStyle = f % 2 ? HOT : '#fff4ff'
      g.fillRect(Math.round(x + Math.cos(b) * r), Math.round(y + Math.sin(b) * r * 0.85), thick, thick)
    }
  }
}

/**
 * Alma, where the reel has her: phosphor, on Side B. On Side A nothing of her is there but, while the blades are locked,
 * her shape, printed through.
 */
function alma(e: Enemy, k: PicKit): Standing[] {
  const at = almaAt(e, k.s)
  if (!at || e.ai.mode === 'record' || eve(e, k.s) || (!k.sideB && !e.ai.lock)) return []
  const z = roomOf(e)
  const pose: AlmaPoseName = at.pose === 'lock' ? (!k.reduced && Math.floor(k.time * 12) % 2 ? 'lock1' : 'lock0') : at.pose && at.pose in ALMA_POSES ? (at.pose as AlmaPoseName) : at.walk ? (Math.floor(k.time * 7) % 2 ? 'walk1' : 'walk0') : 'guard'
  return [{
    x: z.x + at.x, y: z.y + at.y, big: true,
    draw(g, x, feet) {
      const name = `alma.${pose}`
      const cut = sheet(name, SISTER.w, SISTER.h, p => cutAlma(p, pose), SISTER.x, SISTER.y)
      const flip = at.dir === 'left'
      const px = Math.round(x) - (flip ? SISTER.w - SISTER.x : SISTER.x)
      const py = Math.round(feet) - SISTER.y
      if (!k.sideB) {
        const c = turned(name, cut, flip, PHOSPHOR)
        g.globalAlpha = 0.5
        for (let y = k.reduced ? 0 : Math.floor(k.time * 10) % 2; y < c.height; y += 2) g.drawImage(c, 0, y, c.width, 1, px, py + y, c.width, 1)
        g.globalAlpha = 1
        return
      }
      // The light a tube has round everything bright.
      const glow = turned(name, cut, flip, PHOSPHOR)
      g.globalAlpha = 0.3
      for (const [dx, dy] of [[-2, 0], [2, 0]] as const) g.drawImage(glow, px + dx, py + dy)
      g.globalAlpha = 1
      g.drawImage(turned(name, cut, flip), px, py)
      // (One line of her a moment late.)
      if (!k.reduced) { const y = Math.floor(k.time * 34) % SISTER.h; g.drawImage(glow, 0, y, SISTER.w, 2, px + 3, py + y, SISTER.w, 2) }
    },
  }]
}

const roomOf = (e: Enemy) => ({ x: Math.floor(e.home.x / CELL_W) * CELL_W, y: Math.floor(e.home.y / CELL_H) * CELL_H })
/** Where Mossa is, in the room's tiles, and is she walking? Null before the door. */
export function mossaAt(e: Enemy): { x: number; y: number; walks: boolean } | null {
  const { ai } = e
  if (num(ai.phase) !== 3 || (ai.mode === 'record' && num(ai.step) < 1)) return null
  const done = Math.max(0, Math.min(1, 1 - num(ai.t) / (num(ai.full) || 1)))
  if (ai.mode === 'record') {
    const q = ai.step === 1 ? 0 : ai.step === 2 ? done : 1
    return { x: MOSSA.from.x + (MOSSA.iron.x - MOSSA.from.x) * q, y: MOSSA.from.y + (MOSSA.iron.y - MOSSA.from.y) * q, walks: ai.step === 2 && q < 1 }
  }
  // Out of the way again, and no further than the edge.
  const q = Math.min(1, num(ai.sat))
  return { x: MOSSA.iron.x + (MOSSA.at.x - MOSSA.iron.x) * q, y: MOSSA.iron.y + (MOSSA.at.y - MOSSA.iron.y) * q, walks: q < 1 }
}
const IRONS: IronState[] = ['shut', 'shut', 'shut', 'open', 'open', 'shut', 'turn', 'kept', 'kept']
/** Mossa: in by the door in her good shoes, and then at the edge of it with the iron shut and his sword in it. */
function mossa(e: Enemy, k: PicKit): Standing[] {
  const { ai } = e
  const at = mossaAt(e)
  if (!at) return []
  const z = roomOf(e)
  const step = ai.mode === 'record' ? num(ai.step) : 9
  const pose: MossaPose = at.walks ? (!k.reduced && Math.floor(k.time * 5) % 2 ? 'walk1' : 'walk0') : step < 3 ? 'walk1' : step < 4 ? 'hold' : step < 8 ? 'brace' : Math.floor(k.time * 1.5) % 2 ? 'rest1' : 'rest0'
  return [{
    x: z.x + at.x, y: z.y + at.y, big: true,
    draw(g, x, feet) {
      const cut = sheet(`mossaFull.${pose}`, SISTER.w, SISTER.h, p => cutMossa(p, pose), SISTER.x, SISTER.y)
      const px = Math.round(x) - SISTER.x
      const py = Math.round(feet) - SISTER.y
      // (The light behind her, on every edge she has.)
      const rim = turned(`mossaFull.${pose}`, cut, false, '#ffe0a0')
      g.drawImage(rim, px - 1, py)
      g.drawImage(rim, px, py - 1)
      g.drawImage(cut, px, py)
      const [hx, hy] = HANDS[pose]
      const bite = ai.mode === 'record' && step >= 5 && step <= 7 && num(ai.full) - num(ai.t) < 0.16 ? 1 : 0
      iron(g, Math.round(x) + hx + bite * 2, Math.round(feet) + hy - bite, IRONS[step] ?? 'kept')
      if (ai.mode === 'record' && step === 7) {
        // The rest of the blade, end over end.
        const t = num(ai.full) - num(ai.t)
        const [bx, by, a] = [x + 40 + t * 46, feet - 26 - t * 70 + t * t * 120, t * 15]
        for (let i = -9; i <= 9; i++) { g.fillStyle = i > 5 ? '#ffd23f' : i % 2 ? HOT : '#ffffff'; g.fillRect(Math.round(bx + Math.cos(a) * i), Math.round(by + Math.sin(a) * i), 2, 2) }
      }
    },
  }]
}
/** The waffle iron (it was a breastplate). */
export function iron(g: G, x: number, y: number, state: IronState) {
  g.drawImage(sheet(`theIron.${state}`, IRON_AT.w, IRON_AT.h, p => cutIron(p, state), IRON_AT.x, IRON_AT.y), Math.round(x) - IRON_AT.x, Math.round(y) - IRON_AT.y)
}
/** The door in the west is open and there is day in the passage: a wedge of it over the floor, and where she stands. */
function daylight(g: G, e: Enemy, cx: number, cy: number, time: number) {
  const { ai } = e
  const z = roomOf(e)
  const at = mossaAt(e)
  if (!at) return
  const rec = ai.mode === 'record'
  const k = !rec ? 0 : ai.step === 1 ? 1 - Math.max(0, num(ai.t) / num(ai.full)) : num(ai.step) >= 8 ? 0.4 : 1
  g.fillStyle = '#ffe0a0'
  // (In steps of two px, thinner as it goes: light, printed.)
  if (k > 0) for (let i = 0; i < 100 * k; i++) {
    const half = 14 + i * 0.42
    const x = (z.x + 1) * TILE - cx + i * 2
    const y = (z.y + 6) * TILE - cy
    g.globalAlpha = 0.42 * k * (1 - i / 105)
    g.fillRect(Math.round(x), Math.round(y - half), 2, Math.round(half * 2))
  }
  const [mx, my] = [(z.x + at.x) * TILE - cx, (z.y + at.y) * TILE - cy + 6]
  g.globalAlpha = 0.4 + 0.04 * Math.sin(time * 3)
  for (let dy = -11; dy <= 11; dy++) { const w = Math.round(30 * Math.sqrt(1 - (dy / 11.5) ** 2)); if (dy % 2 === 0 || Math.abs(dy) < 8) g.fillRect(Math.round(mx - w), Math.round(my + dy), w * 2, 1) }
  g.globalAlpha = 1
}

export const overdub: FoePic = {
  prefix: 'overdubFight',
  tall: 58,
  holds: (e, s) => {
    // (Hers, as long as it is: from the door to the snap both of them are in the picture, and nearer her.)
    const at = e.ai.mode === 'record' && num(e.ai.step) > 0 ? mossaAt(e) : null
    if (at) {
      const x = roomOf(e).x + (num(e.ai.step) < 3 ? at.x + 1.2 : (at.x + (e.x - roomOf(e).x)) / 2)
      return gazeAt(x, x, s.zone, seenWide(s.sight))
    }
    // (And while the blades are locked, both who hold them, if the hero is near enough.)
    const she = e.ai.lock && !s.dialog && s.sight ? almaAt(e, s) : null
    if (she) return gazeAt((e.x + roomOf(e).x + she.x) / 2, s.hero.x, s.zone, seenWide(s.sight))
    return e.ai.mode === 'last' || e.ai.mode === 'record' || !!s.dialog
  },
  tells: true,
  light(e, k) {
    const open = isOpen(e)
    const she = almaAt(e, k.s)
    const old = mossaAt(e)
    const z = roomOf(e)
    const dim = !!she && k.sideB && e.ai.mode !== 'record'
    if (e.ai.mode === 'last') {
      const [h, a] = [cutterAt('hero', num(e.ai.at)), cutterAt('alma', num(e.ai.at))]
      return [
        { x: e.x, y: e.y - 1.6, r: 4.2, color: '#ffe8ff', a: 0.95 },
        { x: e.x + h.x, y: e.y + h.y - 0.9, r: 3.6, color: '#d8f6ff', a: 1 },
        ...(eve(e, k.s) ? [{ x: e.x + a.x, y: e.y + a.y - 1.2, r: 3.8, color: '#c8ffe2', a: 1 }] : []),
      ]
    }
    return [
      ...(dim ? [{ x: z.x + she!.x, y: z.y + she!.y - 1, r: 4.4, color: PHOSPHOR, a: 0.7 }] : []),
      ...(old ? [{ x: z.x + old.x + 0.3, y: z.y + old.y - 1, r: 3.6, color: '#ffe0a0', a: 0.7 }, { x: z.x + old.x + 0.8, y: z.y + old.y - 0.8, r: 1.6, color: '#ff8a3d', a: 0.6 }] : []),
      ...(old && e.ai.mode === 'record' ? [{ x: z.x + 0.6, y: z.y + 5.6, r: 6, color: '#ffe0a0', a: 1 }] : []),
      // (While she is there he is the darker of the two.)
      { x: e.x, y: e.y - 1.4, r: 4, color: open ? '#ffd23f' : HOT, a: dim ? 0.4 : 0.6 },
      { x: e.x, y: e.y - 0.4, r: 2.6, color: '#fff4ff', a: dim ? 0.3 : 0.7 },
      ...(e.ai.lock ? [{ x: e.x + (e.dir === 'left' ? -0.8 : 0.8), y: e.y - 0.8, r: 5, color: COOL, a: dim ? 0.45 : 0.9 }] : []),
    ]
  },
  draw: figure,
  more(e, k) {
    const m = e.mind as unknown as OverdubMind | undefined
    return [...copy(e, k), ...(m?.racks ?? []).flatMap(banks), ...(m?.air ?? []).map(flying), ...(m?.wrecks ?? []).map(wreck), ...alma(e, k), ...cutters(e, k), ...mossa(e, k)]
  },
  hero: eve,
  floor(e, time) {
    if (e.ai.mode === 'idle') return null
    if (e.ai.mode === 'last') {
      // The room goes dark round him for as long as the picture is held.
      return (g, cx, cy) => { g.save(); inRoom(g, e, cx, cy); g.globalAlpha = 0.62 * Math.min(1, Math.max(0, num(e.ai.at) + 1.1)); g.fillStyle = '#05030c'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore() }
    }
    return (g, cx, cy) => {
      g.save()
      inRoom(g, e, cx, cy)
      daylight(g, e, cx, cy, time)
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
export const OVERDUB_ROWS: Record<string, string[]> = {
  ...Object.fromEntries(['0', '1', 'hurt', 'tell'].map(f => [`overdubFight_${f}`, SMALL])),
}
