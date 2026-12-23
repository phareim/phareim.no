/**
 * BERT's picture (`../../engine/foes/bert.ts`). His sprites are `bertFight_*`: `bert_0`, `bert_1` are the npc look, him
 * sitting, after (`../folk/paperFolk.ts`).
 *
 * A blank white mask between square brackets over a cloak folded from violet paper; behind the mask no face at all, only
 * a light. On its string each of the four is the same picture to the last px, and a mask's eyes are lit on Side B only,
 * and only in the one he is behind.
 */
import type { Enemy } from '../../types'
import { BERT, bertEyes, bertHangs } from '../../engine/foes/bert'
import { gazeAt, seenWide } from '../../engine/util'
import type { FoePic, G, PicKit } from '../pics'
import { blank, edit, join, rowsAt, stamp, type Rows } from '../spritesWildKit'
import { rod } from './paperFoes'

/** The mask alone, as it is dealt. */
const mask: Rows = [
  '.....kkkkkkkk.....',
  '....kwwwwwwwwk....',
  '...kwwwwwwwwwWk...',
  '..kvvwwwwwwwwVVk..',
  '..kvkkwwwwwwkkVk..',
  '..kvwkkkwwkkkWVk..',
  '..kvwwkkwwkkWWVk..',
  '..kvwwwwwwwwWWVk..',
  '..kvvwwwwwwwWVVk..',
  '...kwwwVVVVwWWk...',
  '....kWwwwwwWWk....',
  '.....kWwwwWWk.....',
  '......kWWWWk......',
  '.......kkkk.......',
]
/** Under it, the cloak unrolled and nobody's feet. */
const hang0: Rows = [
  '.......kkkkkkkk.......',
  '......kwwwwwwwwk......',
  '.....kwwwwwwwwwWk.....',
  '....kvvwwwwwwwwVVk....',
  '....kvkkwwwwwwkkVk....',
  '....kvwkkkwwkkkWVk....',
  '....kvwwkkwwkkWWVk....',
  '....kvwwwwwwwwWWVk....',
  '....kvvwwwwwwwWVVk....',
  '.....kwwwVVVVwWWk.....',
  '......kWwwwwwWWk......',
  '.......kWwwwWWk.......',
  '...kkkkkkWWWWkkkkkk...',
  '..kvvVkKKkkkkKKkVvvk..',
  '.kevvVVkKKyyKKkVVvvek.',
  '.kvvVvvVkKKKKkVvvVvvk.',
  '.kvvVvvVVkKKkVVvvVvvk.',
  '.kvVVvvVVVkkVVVvvVVvk.',
  '.kvVvvVVvVkkVvVVvvVvk.',
  '.kvVvvVvvVkkVvvVvvVvk.',
  '.kvVVvVvvVkkVvvVvVVvk.',
  '.kvVvvVVvVkkVvVVvvVvk.',
  '.kvVvvVvvVkkVvvVvvVvk.',
  '.keVvvVvvVkkVvvVvvVek.',
  '..keVvVvVVkkVVvVvVek..',
  '..kkeVeVvekkevVeVekk..',
  '...k.kekekk.kkekek.k..',
  '......k.k.....k.k.....',
]
const hang1 = rowsAt(hang0, 22, [
  '.kvVvvVvvVkkVvvVvvVvk.',
  '..keVvvVvVkkVvvVvvVek.',
  '..kkeVvVvVkkVVvVvVekk.',
  '...kkeVeVvekkevVeVek..',
  '....kkekekk..kekekkk..',
  '.......k.k.....k.k....',
])
/** On his feet. */
const stand0: Rows = [
  '.......kkkkkkkk.......',
  '......kwwwwwwwwk......',
  '.....kwwwwwwwwwWk.....',
  '....kvvwwwwwwwwVVk....',
  '....kvkkwwwwwwkkVk....',
  '....kvwkkkwwkkkWVk....',
  '....kvwwkkwwkkWWVk....',
  '....kvwwwwwwwwWWVk....',
  '....kvvwwwwwwwWVVk....',
  '.....kwwwVVVVwWWk.....',
  '......kWwwwwwWWk......',
  '.......kWwwwWWk.......',
  '....kkkkkWWWWkkkkk....',
  '...kvvkkkkkkkkkkVvk...',
  '..kevVkKKKyyKKKkVvek..',
  '..kvvVkKGKKKKGKkVvvk..',
  '..kvVVkKGKyyKGKkVVvk..',
  '..kvVvkKKKKKKKKkVVvk..',
  '..kvkskGKKyyKKGkskvk..',
  '..kekkkKKKKKKKKkkkek..',
  '..kvVvkKGKkkKGKkVVvk..',
  '..kvVkkKKKkkKKKkkVvk..',
  '..keVkkKGKkkKGKkkVek..',
  '...kekkKKKkkKKKkkek...',
  '....k.kGGKk.kKGGk.....',
  '.....kGGGGk.kGGGGk....',
  '.....kkkkkk.kkkkkk....',
]
const stand1 = rowsAt(stand0, 20, [
  '..kvVvkKGKkkKGKkVVvk..',
  '..kvVVkKKKkkKKKkVVvk..',
  '...keVkKGKkkKGKkVek...',
  '....kekKKKkkKKKkek....',
])
/** The bow: the mask goes down, and the cloak goes out behind. */
const bow: Rows = [
  '......................',
  '......................',
  '......................',
  '......................',
  '......kkkkkkkkkk......',
  '....kkVvvvvvvvVVkk....',
  '...kvvVVvvvvvvVVvvk...',
  '..kvvkkkkkkkkkkkkvvk..',
  '..kvkwwwwwwwwwwWWkvk..',
  '..kvkwwwwwwwwwwWWkvk..',
  '..kvkvvkkkwwkkkVVkvk..',
  '..kekvwwwwwwwwwWVkek..',
  '..kvkvvwwVVVVwWVVkvk..',
  '..kvVkWWwwwwwWWWkVvk..',
  '..kvVVkkkkkkkkkkVVvk..',
  '..kvVskKKKyyKKKKkVvk..',
  '..kvkkkKGKKKKGKksskk..',
  '..kvVvkKKKyyKKKkkkvk..',
  '..kvVvkKGKKKKGKkVVvk..',
  '..kvVvkKKKkkKKKkVVvk..',
  '..kvVkkKGKkkKGKkkVvk..',
  '..keVkkKKKkkKKKkkVek..',
  '...kekkKKKkkKKKkkek...',
  '....k.kGGKk.kKGGk.....',
  '.....kGGGGk.kGGGGk....',
  '.....kkkkkk.kkkkkk....',
]
/** Side on, wound up, the free hand out in front of him. */
const tell: Rows = [
  '........................',
  '..........kkkkkkk.......',
  '........kkwwwwwwWk......',
  '.......kwwwwwwwwwWk.....',
  '.......kvvwwwwwwwwk.....',
  '.......kvwwwkkwwwkk.....',
  '.......kvwwwkkkwkkk.....',
  '.......kvwwwwkkwwkk.....',
  '.......kvwwwwwwwwWk.....',
  '.......kvvwwwwwwwWk.....',
  '........kwwwwwVVVk......',
  '........kWwwwwwwWk......',
  '......kkkkWwwwwWk.......',
  '.....kvvVVkWWWWkkk......',
  '....kvvVVVKkkkkKKKk.....',
  '...kevVVVkKGKKyyKkkkk...',
  '...kvVVVVkKKKKKKKKKssk..',
  '..kevVVVVkKGKKyykkkkk...',
  '..kvVVVVVkKKKKKKk.......',
  '..kvVVVVVVkKKKKKKk......',
  '.keVVVVVVVkKGKKKKKk.....',
  '.kvVVVVVVkKKKKkKKKKk....',
  '.kekVVVkkKKKKk.kKKKKk...',
  '..kkekkkKKGKk...kKGKKk..',
  '....k.kKKKKk.....kKKKk..',
  '.....kGGGGk......kGGGGk.',
  '....kGGGGGk......kGGGGGk',
  '....kkkkkkk......kkkkkkk',
]
const lunge: Rows = [
  '...................kkkkkkk....',
  '.................kkwwwwwwWk...',
  '................kwwwwwwwwwWk..',
  '................kvvwwwwwwwwk..',
  '................kvwwwkkwwwkk..',
  '................kvwwwkkkwkkk..',
  '................kvwwwwkkwwkk..',
  '................kvwwwwwwwwWk..',
  '................kvvwwwwwwwWk..',
  '.................kwwwwwVVVk...',
  '......kkkkk......kWwwwwwwWk...',
  '...kkkvvvvvkkkk...kWwwwwWk....',
  '..kevvvVVvvvvvVkkkkkWWWWkkk...',
  '...kkkVVVvvvVVVVVVkkkkkkKKKkkk',
  '.....keVVVVVVVVVVkKGKKKKKKKKss',
  '....kevVVVVVVVVVkKKKyyKKkkkkkk',
  '...kevvkkeVVVVVVkKGKKKKk......',
  '....kkk..kevVVVkKKKKyyKk......',
  '..........kekkkKKKKKKKKKk.....',
  '...........k.kKKGKKkKKKKKk....',
  '............kKKKKkk.kKKGKKk...',
  '..........kkKKGKk....kKKKKk...',
  '........kkKKKKkk......kKKKk...',
  '......kkGGKkkk........kGGKk...',
  '.....kGGGGk...........kGGGGkk.',
  '.....kkkkkk...........kkkkkkk.',
]
/** The mask split down the middle: half of it is on the floor, and what was behind it is light. */
const struck0: Rows = [
  '......................',
  '.......kkkkk..........',
  '......kwwwwwkkkk......',
  '.....kwwwwwkKKKKk.....',
  '....kvvwwwwwkKKKKk....',
  '....kvkkwwwkKeeeKk....',
  '....kvwkkkwkKywyKk....',
  '....kvwwkkwwkeeeKk....',
  '....kvwwwwwkKKKKKk....',
  '....kvvwwwkKKKKKKk....',
  '.....kwwwVwkKKKKk.....',
  '......kWwwwkKKKk......',
  '...kkkkkWwwkKKkkkk....',
  '..kvvkkkkWkKKkkkVvk...',
  '.kevVVkKKkkkkKKkVVvk..',
  '.kvvVVkKGKKKKGKkVVvek.',
  '.kvVVkkKGKyyKGKkkVvvk.',
  '.kvVkskKKKKKKKKkskVvk.',
  '.kvVkkkGKKyyKKGkkkVvk.',
  '.keVvVkKKKKKKKKkVVVek.',
  '..kvVVkKGKkkKGKkVVvk..',
  '..kvVkKKKKkkKKKKkVvk..',
  '..kekkKKGKkkKGKKkkek..',
  '...k.kKKKk..kKKKk.k...',
  '....kGGGk....kGGGk....',
  '...kGGGGk....kGGGGk...',
  '...kkkkkk....kkkkkk...',
]
const struck1 = edit(struck0, [12, 6, 'y'], [13, 6, 'e'], [14, 6, 'y'], [2, 15, 'v'], [8, 3, 'k'], [7, 2, 'k'])
/** The four of them in one hand: the pack he deals from. */
const pack: Rows = (() => {
  const g = blank(26, 20)
  const back = mask.map(r => r.replace(/[wWvV]/g, ch => (ch === 'w' || ch === 'W' ? 'g' : 'V')))
  for (const [x, y] of [[8, 0], [5, 2], [3, 4]] as const) stamp(g, back, x, y)
  stamp(g, mask, 0, 6)
  return join(g)
})()
/** A wrong one: it was all mouth. */
const biteA: Rows = [
  '.....kkkkkkkk.....',
  '....kwwwwwwwwk....',
  '...kwwwwwwwwwWk...',
  '..kvvwwwwwwwwVVk..',
  '..kvkkwwwwwwkkVk..',
  '..kvwkkkwwkkkWVk..',
  '..kvwwkpwwpkWWVk..',
  '..kkwwwwwwwwWWkk..',
  '..kkkwkwkwkwkkkk..',
  '..kRkRkRkRkRkRRk..',
  '..kRRkwkwkwkRRRk..',
  '..kkwkwwwwwwkwkk..',
  '...kwwwwwwwWWWk...',
  '....kWwwwwWWWk....',
  '.....kkkkkkkk.....',
]
const biteB: Rows = [
  '.....kkkkkkkk.....',
  '....kwwwwwwwwk....',
  '..kkvwwwwwwwwVkk..',
  '..kvkkkwwwwkkkVk..',
  '..kvwkkpwwpkkWVk..',
  '..kvwwwwwwwwWWVk..',
  '..kkwkwkwkwkwkkk..',
  '..kRkRkRkRkRkRRk..',
  '..kRRRRRrrRRRRRk..',
  '..kRRRRrrrrRRRRk..',
  '..kRRRRRrrRRRRRk..',
  '..kRRkRkRkRkRkRk..',
  '..kkkwkwkwkwkwkk..',
  '..kvwwwwwwwwWWVk..',
  '...kwwwwwwwWWWk...',
  '....kWwwwwWWWk....',
  '.....kkkkkkkk.....',
]
/** The one he is behind, on Side B: the light comes through it from the back, and the face is dark. */
const lit: Rows = edit(mask.map(r => r.replace(/[wWvV]/g, ch => ({ w: 'V', W: 'u', v: 'v', V: 'V' })[ch]!)),
  ...[[4, 4, 'y'], [5, 4, 'y'], [6, 4, 'y'], [4, 5, 'y'], [5, 5, 'w'], [6, 5, 'w'], [7, 5, 'y'], [5, 6, 'y'], [6, 6, 'w'], [7, 6, 'w'], [7, 7, 'y'],
    [13, 4, 'y'], [12, 4, 'y'], [11, 4, 'y'], [13, 5, 'y'], [12, 5, 'w'], [11, 5, 'w'], [10, 5, 'y'], [12, 6, 'y'], [11, 6, 'w'], [10, 6, 'w'], [10, 7, 'y'],
    [7, 9, 'y'], [8, 9, 'e'], [9, 9, 'e'], [10, 9, 'y']] as Array<[number, number, string]>)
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
  bertFight_0: stand0, bertFight_1: stand1, bertFight_hurt: struck1, bertFight_tell: tell, bertFight_lunge: lunge, bertFight_bow: bow,
  bertFight_struck_0: struck0, bertFight_struck_1: struck1, bertFight_mask: mask, bertFight_hang_0: hang0, bertFight_hang_1: hang1, bertFight_pack: pack,
  bertFight_bite_0: biteA, bertFight_bite_1: biteB, bertFight_lit: lit, bertFight_spool_0: spool0, bertFight_spool_1: spool1,
}

const eighth = (a: number) => Math.round((a * 8) / Math.PI) * (Math.PI / 8)
const UP = -Math.PI / 2
/** His sword: straight, narrow, a gold guard, and light along it while it means something. */
const steel = (hilt: number, hot: boolean) => (d: number) => (d < hilt ? '#ffd23f' : hot ? '#ffffff' : d % 5 === 0 ? '#c4fbff' : '#cfc6ff')

/** The string: a length of tape from the back of the mask up to its spool, which turns while they move. */
const LINE = 28
function string(g: G, x: number, top: number, len: number, turn: number, k: PicKit) {
  g.fillStyle = '#3a2418'
  g.fillRect(Math.round(x), Math.round(top - len), 1, Math.max(0, Math.round(len)) + 1)
  k.put(g, `bertFight_spool_${turn}`, x, top - len + 1)
}
/** How far along its way a mask is as they are dealt: the same sum as the brain's (`slide`), 0 to 1. */
const dealt = (e: Enemy) => Math.min(1, Math.max(0, (1 - e.ai.t / BERT.deal - ((e.ai.slot as number | undefined) ?? 0) * 0.14) / 0.5))

function onString(g: G, e: Enemy, x: number, feet: number, k: PicKit & { flash: boolean }) {
  const slot = (e.ai.slot as number | undefined) ?? 0
  const m = e.ai.mode
  let y = feet - 5 + (k.reduced ? 0 : Math.round(Math.sin(k.time * 2.4 + slot * 1.7)))
  let name = `bertFight_hang_${m === 'cross' ? Math.floor(k.time * 9 + slot) % 2 : Math.floor(k.time * 2.5 + slot) % 2}`
  if (m === 'deal') {
    const d = dealt(e)
    // The pack in the air; a mask by itself on its way; and the cloak comes down out of it.
    if (d <= 0) { k.put(g, 'bertFight_pack', x, feet - 8, false, k.flash); return }
    if (d < 1) name = 'bertFight_mask'
    if (d < 1) y = feet - 15 - Math.round(Math.sin(d * Math.PI) * 6)
  }
  string(g, x, y - (name === 'bertFight_mask' ? 13 : 28), name === 'bertFight_mask' ? LINE + 8 : LINE, m === 'hang' ? 0 : Math.floor(k.time * 10) % 2, k)
  k.put(g, name, x, y, false, k.flash)
  if (k.sideB && !e.ai.mask && (bertEyes(e) || !bertHangs(e))) k.put(g, 'bertFight_lit', x, y - (name === 'bertFight_mask' ? 0 : 15), false, k.flash)
}

export const bert: FoePic = {
  tells: true,
  hidden: e => !!e.ai.mask && (e.ai.mode === 'idle' || (e.ai.mode === 'up' && e.ai.t <= 0)),
  frame(e, { f, hurt }) {
    const m = e.ai.mode
    const flip = Math.cos((e.ai.a as number | undefined) ?? 0) < 0
    if (m === 'tell') return { name: 'bertFight_tell', flip }
    if (m === 'lunge') return { name: 'bertFight_lunge', flip }
    if (bertHangs(e) || m === 'up' || m === 'bite') return { name: 'bertFight_hang_0', flip: false }
    if (m === 'struck') return { name: `bertFight_struck_${hurt ? 1 : f}`, flip: false }
    if (m === 'bow') return { name: e.ai.t < BERT.bow - 0.2 && e.ai.t > 0.3 ? 'bertFight_bow' : 'bertFight_0', flip: false }
    return { name: hurt ? 'bertFight_hurt' : `bertFight_${f}`, flip: false }
  },
  draw(g, e, x, feet, k) {
    const m = e.ai.mode
    if (bertHangs(e)) { onString(g, e, x, feet, k); return }
    if (m === 'up') {
      // Straight up, as fast as a hand can pull.
      const rise = Math.round((1 - Math.max(0, e.ai.t) / 0.35) ** 2 * 9) * 8
      const reel = Math.min(LINE - 3, rise)
      string(g, x, feet - 33 - rise, LINE - reel, Math.floor(k.time * 16) % 2, k)
      k.put(g, 'bertFight_hang_1', x, feet - 5 - rise)
      return
    }
    if (m === 'bite') {
      const wide = e.ai.tell < BERT.bite * 0.55
      string(g, x, feet - 24, LINE + 6, 0, k)
      k.put(g, wide ? 'bertFight_bite_1' : 'bertFight_bite_0', x, feet - 10)
      return
    }
    const { name, flip } = bert.frame!(e, { f: Math.floor(k.time * 3) % 2, hurt: e.flash > 0, time: k.time })
    const a = eighth((e.ai.a as number | undefined) ?? 0)
    const side = flip ? -1 : 1
    const hot = k.reduced || Math.floor(k.time * 14) % 2 === 0
    // Behind him: what points away from the eye, and the one he has dropped.
    const back = Math.sin(a) < -0.3
    const sword = () => {
      if (m === 'tell') rod(g, x - side * 2, feet - 15, a, -7, 25, steel(-1, hot && e.ai.tell < 0.35))
      else if (m === 'lunge') rod(g, x + side * 11, feet - 12, a, -2, 24, steel(2, true))
      else if (m === 'bow') rod(g, x, feet - 11, UP, -3, 24, steel(1, e.ai.t < 0.4 && hot))
      else if (m === 'struck') rod(g, x + 5, feet - 1, 0.1, -3, 16, steel(1, false))
      else if (m === 'sweep') rod(g, x, feet - 11, eighth(k.reduced ? 0 : k.time * 9), 5, 30, steel(9, hot))
      // He has marked somebody: the point goes up, before the face.
      else if (m === 'wait') rod(g, x + 7, feet - 10, UP, -3, 22, steel(1, false))
      else rod(g, x + 8, feet - 10, m === 'spent' ? 1.1 : 0.55, -3, 18, steel(1, false))
    }
    if (back || m === 'struck') sword()
    k.put(g, name, x, feet, flip, k.flash)
    if (!back && m !== 'struck') sword()
    // Half a mask, on the floor where it fell.
    if (m === 'struck') { g.fillStyle = '#0b0616'; g.fillRect(Math.round(x) + 10, Math.round(feet) - 5, 7, 5); g.fillStyle = '#fff4ff'; g.fillRect(Math.round(x) + 11, Math.round(feet) - 4, 5, 3); g.fillStyle = '#0b0616'; g.fillRect(Math.round(x) + 12, Math.round(feet) - 3, 2, 1) }
  },
  light(e, k) {
    const m = e.ai.mode
    if (bertHangs(e) || m === 'up') {
      if (!k.sideB) return { x: e.x, y: e.y - 0.8, r: 1.9, color: '#e6dcff', a: 0.6 }
      return e.ai.mask ? { x: e.x, y: e.y - 0.8, r: 1.4, color: '#8f86b8', a: 0.25 } : { x: e.x, y: e.y - 1.2, r: 2.3, color: '#fff1b0', a: 0.75 }
    }
    if (m === 'bite') return { x: e.x, y: e.y - 0.8, r: 2, color: '#ff2fa0', a: 0.7 }
    return { x: e.x, y: e.y - 0.9, r: m === 'struck' ? 2.4 : 2, color: m === 'struck' ? '#fff1b0' : '#e6dcff', a: 0.6 }
  },
  tall: 5,
  // (While the four are up, all four of them, and the hero, on however narrow a screen.)
  holds: (e, s) => (!e.ai.mask && bertHangs(e) && s.sight && !s.dialog ? gazeAt(e.ai.mid as number, s.hero.x, s.zone, seenWide(s.sight)) : !!s.dialog && !e.ai.mask),
}
