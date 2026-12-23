/**
 * BERT's picture (`../../engine/foes/bert.ts`). His sprites are `bertFight_*`: `bert_0`, `bert_1` are the npc look, him
 * sitting, after (`../folk/paperFolk.ts`).
 *
 * A pale oval mask over a long coat, cut in `bertCut.ts`; behind the mask no face at all, only a light. On its string each
 * of the four is that mask alone, twice as large, the same picture to the last px, and its eyes are lit on Side B only, and
 * only in the one he is behind.
 */
import type { Enemy } from '../../types'
import { BERT, bertEyes, bertHangs } from '../../engine/foes/bert'
import { gazeAt, seenWide } from '../../engine/util'
import type { FoePic, G, PicKit } from '../pics'
import { blank, rowsAt, type Rows } from '../spritesWildKit'
import { BERT_SHEET, cutBert, cutFace, FACE_SHEET, HILT, SWING, type BertPose, type FacePose } from './bertCut'
import { sheet, turned } from './cutout'

/** His small likeness, in the Monster Book: the figure himself is cut in `bertCut.ts`. */
const small: Rows = [
  '......kkkk......',
  '.....kwwwwk.....',
  '....kwwwwwwk....',
  '....kWwwwwwk....',
  '..kvkkwwwwkkVk..',
  '..kvkWkkkkwkVk..',
  '..kvkWwwwwwkVk..',
  '..kVkWkwkwkkVk..',
  '...kkkWwwwkkk...',
  '..kvvVkWwkVvVk..',
  '.kvVvVkwwkVvVVk.',
  '.kvkvVywwyVvkVk.',
  '.kVkvVVwwVVvkVk.',
  '.kwkvVyVVyVvkwk.',
  '..kkyyyyyyyykk..',
  '...kvVVkkVVvk...',
  '...kvVuk.kVvk...',
  '...kvVuk.kVvk...',
  '..kvVVuk.kuVvk..',
  '..kvVkuk.kukVk..',
  '..kVkGGk.kGGkk..',
  '...kkkkk.kkkkk..',
]
/** What each of them hangs from: a spool, high up, with the tape paid out. */
const spool0: Rows = [
  '...kkkkkk...',
  '.kknnnnnnkk.',
  '.knNNkkNNnk.',
  'knNkkWWkkNnk',
  'knNkwkkwkNnk',
  'knkWkyykWknk',
  'knkWkyykWknk',
  'knNkwkkwkNnk',
  'knNkkWWkkNnk',
  '.knNNkkNNnk.',
  '.kknnnnnnkk.',
  '...kkkkkk...',
]
const spool1 = rowsAt(spool0, 3, [
  'knNkWkkWkNnk',
  'knNWwkkwWNnk',
  'knkkkyykkknk',
  'knkkkyykkknk',
  'knNWwkkwWNnk',
  'knNkWkkWkNnk',
])

export const BERT_ROWS: Record<string, string[]> = {
  bertFight_0: small, bertFight_1: [blank(16, 1)[0]!.join(''), ...small.slice(0, 14), ...small.slice(15)],
  bertFight_spool_0: spool0, bertFight_spool_1: spool1,
}

const eighth = (a: number) => Math.round((a * 8) / Math.PI) * (Math.PI / 8)
const UP = -Math.PI / 2
/** A rapier, `from` to `to` px along `a` from (x, y): one bright line with ink about it. (What points up or down the screen is shorter, as the ground leans.) */
function rod(g: G, x: number, y: number, a: number, from: number, to: number, ink: (d: number) => string) {
  const at = (d: number, w: number) => g.fillRect(Math.round(x + Math.cos(a) * d) - (w >> 1), Math.round(y + Math.sin(a) * d * (a === UP ? 1 : 0.72)) - (w >> 1), w, w)
  g.fillStyle = '#0b0616'
  for (let d = from; d <= to; d++) at(d, 3)
  for (let d = from; d <= to; d++) { g.fillStyle = ink(d); at(d, 1) }
  // The guard, round the hand.
  g.fillStyle = '#ffd23f'
  const [c, s] = [Math.cos(a), Math.sin(a)]
  for (let v = -3; v <= 3; v++) g.fillRect(Math.round(x + c * 2 - s * v), Math.round(y + s * 2 + c * v), 1, 1)
}
/** His sword: straight, narrow, a gold guard, and light along it while it means something. */
const steel = (hilt: number, hot: boolean) => (d: number) => (d < hilt ? '#ffd23f' : hot ? '#ffffff' : d % 5 === 0 ? '#c4fbff' : '#cfc6ff')

/** The string: a length of tape from the back of the mask up to its spool, which turns while they move. */
const LINE = 17
function string(g: G, x: number, top: number, len: number, turn: number, k: PicKit) {
  g.fillStyle = '#3a2418'
  g.fillRect(Math.round(x), Math.round(top - len), 1, Math.max(0, Math.round(len)) + 1)
  k.put(g, `bertFight_spool_${turn}`, x, top - len + 1)
}
/** How far along its way a mask is as they are dealt: the same sum as the brain's (`slide`), 0 to 1. */
const dealt = (e: Enemy) => Math.min(1, Math.max(0, (1 - e.ai.t / BERT.deal - ((e.ai.slot as number | undefined) ?? 0) * 0.14) / 0.5))

const figure = (pose: BertPose) => sheet(`bert.${pose}`, BERT_SHEET.w, BERT_SHEET.h, p => cutBert(p, pose), BERT_SHEET.x, BERT_SHEET.y)
const faceOf = (pose: FacePose, swing: number, beat: number) => sheet(`bert.${pose}.${swing}.${beat}`, FACE_SHEET.w, FACE_SHEET.h, p => cutFace(p, pose, swing, beat), FACE_SHEET.x, FACE_SHEET.y)
const WHITE = '#fff4ff'

/** A mask of his, its chin at (x, y). */
function hung(g: G, pose: FacePose, x: number, y: number, swing: number, beat: number, flash: boolean) {
  const c = faceOf(pose, swing, beat)
  g.drawImage(turned(`bert.${pose}.${swing}.${beat}`, c, false, flash ? WHITE : undefined), Math.round(x) - FACE_SHEET.x, Math.round(y) - FACE_SHEET.y)
}
/** How high over its place a hung chin is, how tall the face over it, px. */
const CHIN = 24
const TALL = 30
/**
 * Which way it swings: all of them do, each in a time of its own, so at any moment they hang at different angles and
 * none of them can be known again by it. (With nothing moving it is the place that says.)
 */
const swingOf = (e: Enemy, k: PicKit) => (k.reduced ? Math.abs(Math.round(e.x + e.y)) % 3 : Math.max(0, Math.min(2, Math.round(1 + 1.3 * Math.sin(k.time * 1.3 + num(e.ai.slot) * 2.3)))))
const num = (v: unknown) => (v as number | undefined) ?? 0

function onString(g: G, e: Enemy, x: number, feet: number, k: PicKit & { flash: boolean }) {
  const slot = num(e.ai.slot)
  const m = e.ai.mode
  let y = feet - CHIN + (k.reduced ? 0 : Math.round(Math.sin(k.time * 2.4 + slot * 1.7)))
  let bare = false
  if (m === 'deal') {
    const d = dealt(e)
    // The pack in the air; a mask by itself on its way; and what hangs from it comes down out of it.
    if (d <= 0) { hung(g, 'pack', x, feet - 20, 0, 0, k.flash); return }
    bare = d < 1
    if (bare) y -= Math.round(Math.sin(d * Math.PI) * 8)
  }
  const swing = swingOf(e, k)
  // (The string is at the crown, and the crown goes with the swing.)
  string(g, x + Math.round(TALL * SWING[swing]!), y - TALL, LINE, m === 'hang' ? 0 : Math.floor(k.time * 10) % 2, k)
  const lit = k.sideB && !e.ai.mask && (bertEyes(e) || !bertHangs(e))
  hung(g, lit ? 'lit' : bare ? 'bare' : 'hung', x, y, swing, k.reduced ? 0 : Math.floor(k.time * (m === 'cross' ? 9 : 2.5) + slot) % 2, k.flash)
}

export const bert: FoePic = {
  tells: true,
  lift: 1.5,
  hidden: e => !!e.ai.mask && (e.ai.mode === 'idle' || (e.ai.mode === 'up' && e.ai.t <= 0)),
  frame: (_e, { f }) => ({ name: `bertFight_${f}`, flip: false }),
  draw(g, e, x, feet, k) {
    const m = e.ai.mode
    if (bertHangs(e)) { onString(g, e, x, feet, k); return }
    if (m === 'up') {
      // Straight up, as fast as a hand can pull.
      const rise = Math.round((1 - Math.max(0, e.ai.t) / 0.35) ** 2 * 7) * 8
      string(g, x, feet - CHIN - TALL - rise, Math.max(3, LINE - rise), Math.floor(k.time * 16) % 2, k)
      hung(g, 'hung', x, feet - CHIN - rise, 1, Math.floor(k.time * 12) % 2, false)
      return
    }
    if (m === 'bite') {
      const wide = num(e.ai.tell) < BERT.bite * 0.55
      string(g, x, feet - CHIN - TALL + 6, LINE, 0, k)
      hung(g, wide ? 'bite1' : 'bite0', x, feet - CHIN + 8, 1, 0, k.flash)
      return
    }
    const a = eighth(num(e.ai.a))
    const flip = (m === 'tell' || m === 'lunge') && Math.cos(num(e.ai.a)) < 0
    const beat = k.reduced ? 0 : Math.floor(k.time * 2.4) % 2
    const greets = m === 'wait' || (m === 'bow' && (num(e.ai.t) >= BERT.bow - 0.3 || num(e.ai.t) <= 0.4))
    const pose: BertPose = m === 'tell' ? 'tell' : m === 'lunge' ? 'lunge' : m === 'struck' ? (e.flash > 0 || beat ? 'struck1' : 'struck0') : greets ? 'salute' : m === 'bow' ? 'bow' : beat ? 'stand1' : 'stand0'
    const side = flip ? -1 : 1
    const hot = k.reduced || Math.floor(k.time * 14) % 2 === 0
    const [hx, hy] = HILT[pose]
    const [px, py] = [x + side * hx, feet + hy]
    // Behind him: what points away from the eye, and the one he has dropped.
    const back = Math.sin(a) < -0.3
    const sword = () => {
      if (m === 'tell') rod(g, px, py, a, -5, 28, steel(0, hot && num(e.ai.tell) < 0.35))
      else if (m === 'lunge') rod(g, px, py, a, -3, 26, steel(2, true))
      // The salute, before the face: he means it. (A second time as he straightens up.)
      else if (greets) rod(g, px, py, UP, -4, 40, steel(1, m === 'bow' && hot))
      else if (m === 'bow') rod(g, px, py, 0.55, -3, 22, steel(1, false))
      else if (m === 'struck') rod(g, px, py, 0.1, -3, 18, steel(1, false))
      else if (m === 'sweep') rod(g, x, feet - 14, eighth(k.reduced ? 0 : k.time * 9), 6, 32, steel(9, hot))
      else rod(g, px, py, m === 'spent' ? 1.2 : 0.7, -3, 22, steel(1, false))
    }
    if (back || m === 'struck') sword()
    const c = turned(`bert.${pose}`, figure(pose), flip, k.flash ? WHITE : undefined)
    g.drawImage(c, Math.round(x) - (flip ? BERT_SHEET.w - BERT_SHEET.x : BERT_SHEET.x), Math.round(feet) - BERT_SHEET.y)
    if (!back && m !== 'struck') sword()
    // Half a face, on the floor where it fell.
    if (m === 'struck') { g.fillStyle = '#0b0616'; g.fillRect(Math.round(x) - 19, Math.round(feet) - 6, 10, 6); g.fillStyle = '#fff4ff'; g.fillRect(Math.round(x) - 18, Math.round(feet) - 5, 8, 4); g.fillStyle = '#0b0616'; g.fillRect(Math.round(x) - 15, Math.round(feet) - 4, 3, 1); g.fillStyle = '#b898c4'; g.fillRect(Math.round(x) - 18, Math.round(feet) - 2, 8, 1) }
  },
  light(e, k) {
    const m = e.ai.mode
    if (bertHangs(e) || m === 'up') {
      if (!k.sideB) return { x: e.x, y: e.y - 1.6, r: 2.5, color: '#fff0d0', a: 1 }
      return e.ai.mask ? { x: e.x, y: e.y - 1.6, r: 2, color: '#b8b0e0', a: 0.5 } : { x: e.x, y: e.y - 1.8, r: 2.6, color: '#fff1b0', a: 0.85 }
    }
    if (m === 'bite') return { x: e.x, y: e.y - 0.8, r: 2, color: '#ff2fa0', a: 0.7 }
    return { x: e.x, y: e.y - 1.6, r: m === 'struck' ? 2.8 : 2.6, color: m === 'struck' ? '#fff1b0' : '#fff0fa', a: 1 }
  },
  tall: 57,
  // (While the four are up, all four of them, and the hero, on however narrow a screen.)
  holds: (e, s) => (!e.ai.mask && bertHangs(e) && s.sight && !s.dialog ? gazeAt(e.ai.mid as number, s.hero.x, s.zone, seenWide(s.sight)) : !!s.dialog && !e.ai.mask),
}
