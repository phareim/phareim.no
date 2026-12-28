/**
 * The people of the far maps (`NpcLook`): the three heads' own voices, the bridge, the folk of folded paper, Folio and his cat, Bert
 * after, Lord Overdub as the decks show him, and the machine with four pins. Rows `<look>_0`, `<look>_1` (16 wide, or
 * larger with `big`), and what else they are in a `FolkPic` (`../pics.ts`). (Alma, Mossa at nineteen and Bo at thirty are
 * also seen by the decks of the old places, so theirs are in `../spritesTape.ts`, with the machine itself.)
 */
import type { NpcLook } from '../../types'
import { has } from '../../engine/index'
import type { FolkPic } from '../pics'
import { type Rows, edit, mirror, rowsAt } from '../spritesWildKit'

/** A figure the same both sides, from its left half. */
const both = (half: Rows): Rows => half.map((l, i) => l + mirror(half)[i])

// ---------------------------------------------------------------------------
// The three heads speak through somebody who stands at their feet: ERASE an executioner in a red hood with a flat iron
// for a face, RECORD a stout sacristan with two meters for eyes, PLAY a bravo with a fan for a collar.
// ---------------------------------------------------------------------------
const headErase: Rows = both([
  '........kk',
  '.......kRR',
  '......kRrR',
  '.....kRRrR',
  '....kRRrRR',
  '....kRrRRR',
  '...kRRrkkk',
  '...kRRkGgg',
  '...kRkGgWg',
  '...kRkGggg',
  '...kRkrrkg',
  '...kRkkrrk',
  '...kRkGgkk',
  '...kRkGggk',
  '..kRRkkGgk',
  '.kRRRRRkkk',
  'kRRRrRRRRk',
  'kRRrRkRRRk',
  'kRrRkRRRRk',
  'kRrkkRRRkk',
  'kGgkRRRRkr',
  'kGgkRRRkkk',
  '.kkkRRRk..',
  '..kRRRRk..',
  '..kkkkkk..',
])
const headRecord: Rows = both([
  '.......kkkk',
  '.....kkiiii',
  '....kioooii',
  '...kiooiiii',
  '...kkkkkkkk',
  '..kGgGGggGG',
  '..kgkkkkkgG',
  '..kkeeeeekk',
  '..kkekeeekk',
  '..kkeekeekk',
  '..kgkkkkkgG',
  '..kGgggGGGk',
  '..kkGggggyy',
  '.kiikkGgyyy',
  'kiooiikkkyy',
  'kiooiaaaiik',
  'kioiiaeaiik',
  'kioikaaaiik',
  'kioikaeaiik',
  'kGgkkaaaiik',
  'kGgkiaeaiik',
  '.kkkiaaaiik',
  '..kiiaaaiik',
  '..kkkkkkkkk',
])
const headPlay: Rows = [
  '......kkkkkkkkk.......',
  '...kkkLlkLlkLlkkkk....',
  '..kLlkkLlkLlkLlkkLlk..',
  '.kkkLlkLlkLlkLlkLlkkk.',
  'kLlkkLlkLlkLlkLlkkLlk.',
  'klLlkkLkkkkkkkkLkkLllk',
  'kkkLkkGgggWggGkkLLkkk.',
  '..kkkkGgggWgggGkkkk...',
  '.....kGkkkggkkGk......',
  '.....kGklkggklGk......',
  '.....kGgggGgggGk......',
  '.....kGgkllllkGk......',
  '......kGgkkkkGk.......',
  '....kkkLLkGkLLkkk.....',
  '...kTTkLllkllLkTTk....',
  '..kTttTkkLllLkkTTTkkk.',
  '..kTtTkTTkkkTTkTTkGgkk',
  '..kTtTkTttkttTkkkkgkwk',
  '..kGgkkTttkttTk...kwk.',
  '..kGgkkkyyyykkk..kwk..',
  '...kk.kTtkktTk..kwk...',
  '......kTtk.ktTkkwk....',
  '.....kTTk..kTTkwk.....',
  '.....kLLk..kLLkk......',
  '....kkkkk..kkkkk......',
]

// ---------------------------------------------------------------------------
// THE BRIDGE. Folded: planks drawn up like a concertina, arms across them, and no. Lying down it is under one's boots (`zones/pw/ground.ts`),
// and only the head is left, chin on the bank.
// ---------------------------------------------------------------------------
const bridge: Rows = [
  '......kkkkkkkkkkkkkkk.......',
  '....kkNnnnnnnnnnnnnNNkk.....',
  '...kNnndndddddddndnnnNNk....',
  '...kNkkkkkkkkkkkkkkkkkNk....',
  '...kNnndddddddddddnnnnNk....',
  '...kNkkkknnnnnnnkkkknNNk....',
  '...kNnkyykknnnkkyykknnNk....',
  '...kNnkkkknndnnkkkknnnNk....',
  '...kNnnnnnndddnnnnnnnnNk....',
  '...kNnndnkkkkkkkkkndnnNk....',
  '...kNnnnkkNNNNNNNkknnnNk....',
  '...kkkkkkkkkkkkkkkkkkkkk....',
  '..kNnnddddddddddddddnnNNk...',
  '..kkkkkkkkkkkkkkkkkkkkkkk...',
  '.knNnnnnnnnnnnnnnnnnnnnNNnk.',
  'knnkkkkkkkkkkkkkkkkkkkkkknnk',
  'knnnkkkNnnddddddddnnNkkknNnk',
  'knNnnnnkkkkkkkkkkkkkkknnnNNk',
  '.kNNnnnnnddkNnnnkddnnnnnNNk.',
  '..kkkNnnnndddkkkdddnnnNkkk..',
  '...kNkkkkkkkkkkkkkkkkkkNk...',
  '...kNnnddddddddddddddnnNk...',
  '...kkkkkkkkkkkkkkkkkkkkkk...',
  '...kNnndddddddddddddnnnNk...',
  '...kkkkkkkkkkkkkkkkkkkkkk...',
  '..kYk..................kYk..',
]
const bridgeDown: Rows = [
  '..kkkkkkkkkkkkkkkkkkkk..',
  '.kNnnnnnnnnnnnnnnnnnNNk.',
  'kNnndndddddddddddndnnNNk',
  'kNkkkkkkkkkkkkkkkkkkkkNk',
  'kNnndddddddddddddddnnnNk',
  'kNnkkkkknnnnnnnkkkkknnNk',
  'kNnnkyyknndddnnkyyknnnNk',
  'kNnnnkknnndddnnnkknnnnNk',
  'kNnndnnkkkkkkkkkknnndnNk',
  'kNnnnnkNNNNNNNNNNknnnnNk',
  '.kkkkkkkkkkkkkkkkkkkkkk.',
]

// ---------------------------------------------------------------------------
// Folded folk. The soldier: one sheet, a hat made of the front page, a pencil for a pike. The boat: a letter, once.
// ---------------------------------------------------------------------------
const papersoldier: Rows = [
  '.............kyk....',
  '.......kk....kYk....',
  '......kwWk..kwwWk...',
  '.....kwwWWk.kyyYk...',
  '....kwwgWWWkkyyYk...',
  '...kwwwwWWWWkyyYk...',
  '..kwkkgwWgkWWkyYk...',
  '.kwwwwwwWWWWWWkYk...',
  '.kkkkkkkkkkkkkkYk...',
  '...kwwwwwWWWk.kyk...',
  '...kkkkwwkkkk.kyk...',
  '...kwkkwwkkWk.kyk...',
  '...kwwwWWwWWk.kyk...',
  '....kwkkkkWk..kyk...',
  '...kkkwwWWkkkkkyk...',
  '..kwwwkwWkWWWWwyk...',
  '..kwgwwkkwWgWkkyk...',
  '..kwkwwwWWWWk.kyk...',
  '..kwkgggWgWGk.kyk...',
  '..kwkwwwWWWWk.kyk...',
  '..kkkggwWggWk.kyk...',
  '....kwwwWWWWk.kYk...',
  '....kwwkkWWWk.kGk...',
  '....kwwk.kWWk.kkk...',
  '...kwwwk.kWWWk......',
  '...kkkkk.kkkkk......',
]
const paperboat: Rows = [
  '.............kk.............',
  '............kwWk............',
  '...........kwwWWk...........',
  '..........kwwwWWWk..........',
  '.........kwggwWWWWk.........',
  '........kwwwwwWWgGWk........',
  '.......kwggggwWWWWWWk.......',
  '......kwwwwwwwWWgGGWWk......',
  'kkk..kwwggggwwWWWWWWWWk..kkk',
  'kwwkkkkkkkkkkkkkkkkkkkkkkWWk',
  '.kwwwWWWWWWWWWWWWWWWWWWWWWk.',
  '..kwggwggggWggWgggWggWgGWk..',
  '...kwwwwwwwwwwWWWWWWWWWWk...',
  '....kwgggwgggwWgGGWGGWWk....',
  '.....kwwwwwwwwWWWWWWWWk.....',
  '......kkkkkkkkkkkkkkkk......',
]

// ---------------------------------------------------------------------------
// Folio: two metres of him, half-moon glasses, an apron full of needles, and a pen he points with.
// ---------------------------------------------------------------------------
const folio: Rows = [
  '......kkkkk.........',
  '.....kgWWWgk........',
  '....kgWkkkWWk.......',
  '....kWkssssWk.......',
  '....kgksssskk.......',
  '....kksssSsk........',
  '....kykkyykyk.......',
  '....kskeksekk.......',
  '....ksssSssk........',
  '.....ksssSsk........',
  '.....kskkksk........',
  '......kSssk.........',
  '....kkkwWkkkk.......',
  '...knnnkwknnnk......',
  '..knnNnnknnNnnk.....',
  '..knnkeeeeekNnnk....',
  '..knnkewewekkNnnk..k',
  '..knnkekekeekkNsskkw',
  '..knnkeeeeeek.kssWwk',
  '..knnkeWeWeek..kkkk.',
  '..knnkekekeek.......',
  '..kNskeeeeeek.......',
  '..kssk.eeeeYk.......',
  '...kkkeeeeeYk.......',
  '....kkeeeeeYk.......',
  '....kNkeeeYkk.......',
  '....kNNkkkNNk.......',
  '....kNNk.kNNk.......',
  '....kNNk.kNNk.......',
  '...kkkkk.kkkkk......',
]

// ---------------------------------------------------------------------------
// STAMP: a cat cut round the perforations. Forty øre, postmarked, and not for sale.
// ---------------------------------------------------------------------------
const stampCat: Rows = [
  '....k......k........',
  '...kwk....kwk.......',
  '..kwjwk..kwjwk......',
  '..kjijwkkwjijk......',
  '.kwjjjjwwjjjjwk.....',
  '.kjjijjijjijjjk.....',
  'kwjkkkjjjjkkkjwk....',
  '.kjyykjjjjkyyjk.kkk.',
  'kwjjjjkrrkjjjjwkwjwk',
  '.kjjwwwkkwwwjjk.kijk',
  '..kwjwkwwkwjwk.kwjk.',
  '...kjjjjjjjjk..kijk.',
  '..kwijjjjjjiwk.kjwk.',
  '..kjjjjjjjjjjkkjik..',
  '.kwijjwkkwjjiwkjjk..',
  '.kjjjjkeekjjjjkjk...',
  'kwiijjwkkwjjiiwk....',
  '.kjjjjjjjjjjjjk.....',
  'kwjjwkjjjjkwjjwk....',
  '.kwkwkwkwkwkwkwk....',
  '..k.k.k.k.k.k.k.....',
]

// ---------------------------------------------------------------------------
// BERT, after: seated on his own cloak, straight as a rule, a mask in his lap and nothing at all where one would look for a face.
// ---------------------------------------------------------------------------
const bert: Rows = [
  '........kkkkkkkk........',
  '.......kvvvvvvVVk.......',
  '......kvvkkkkkkVVk......',
  '......kvkKKKKKKkVk......',
  '......kvkKeKKeKkVk......',
  '......kvkKKKKKKkVk......',
  '......kvvkKKKKkVVk......',
  '.......kvvkkkkVVk.......',
  '.....kkkvvvyyVVVkkk.....',
  '....kvvvKKKyyKKKvVVk....',
  '...kvvvkKGKKKKGKkvVVk...',
  '...kvvVkKGKyyKGKkVVVk...',
  '..kvvvkKKKkkkkKKKkvVVk..',
  '..kvvVkKkkwwwwkkKkVVVk..',
  '..kvvkKskwwwwwWkskKkVVk.',
  '.kvvVkkskkwwwkkkskkVVVk.',
  '.kvvVkKkkkwwkkWkKkkVVVk.',
  '.kvvkkKKkwwwwWkKKKkkVVk.',
  'kvvVkGGKKkvvVkKKGGGkVVVk',
  'kvvVkGGGGKkkkKGGGGGkVVVk',
  'kevvVkkkkkkkkkkkkkkVVVek',
  '.keevvvvVVvvvVVvvVVVeek.',
  '..kkkkkkkkkkkkkkkkkkkk..',
]

// ---------------------------------------------------------------------------
// LORD OVERDUB as he was received: a good suit, a tall hat, and a face put on in a hurry: one half has slipped.
// ---------------------------------------------------------------------------
const overdub: Rows = [
  '......kkkkkkkk........',
  '......kKKKKgGk........',
  '......kKKKKgGk........',
  '......kKKKKgGk........',
  '......kKKKKgGk........',
  '......kpPPPPPk........',
  '...kkkkkkkkkkkkkk.....',
  '...kGGGGGGGGGGGGk.....',
  '....kkkkkkkkkkkk......',
  '.....kwwwwkkkk........',
  '.....kwwwwkSSSk.......',
  '.....kwkkwkSSSk.......',
  '.....kwpkwkkkSk.......',
  '.....kwwwwkcSSk.......',
  '.....kwwwwSkSSk.......',
  '......kkkwkSSSk.......',
  '......kwwwkkkSk.......',
  '......kkwwkSSSk.......',
  '....kkkkkkkSSkkkk.....',
  '...kGGKwkppkwKGGGk....',
  '..kGgKKwwpPwwKKGGGk...',
  '..kGgKKKwPwwKKKkGGk...',
  '..kGgkKKKPwKKKKkGGk...',
  '..kGgkKKKKKKKKkkGGk...',
  '..kGgkKKyKKKKKk.kGGk..',
  '..kGgkKKKKKKKKk.kwwk..',
  '..kwwkKKyKKKKKk..kk...',
  '...kkKKKKkKKKKKk......',
  '....kKKKKkKKKKKk......',
  '....kKKkkkkkkKKk......',
  '....kGGk....kGGk......',
  '....kGGk....kGGk......',
  '...kkkkk....kkkkk.....',
]
/** And lifting it. There is no more under it than there was. */
const overdubHat: Rows = [
  '................kkkkk.',
  '..............kkKgGGk.',
  '.............kKKKgGk..',
  '.............kKKgGGk..',
  '......kkkkkk.kKKgGk...',
  '.....kwwwkGGkkpPPPk...',
  '.....kwwwkGGGkkkkkkkk.',
  '.....kwwwwkGGkkGGGGGk.',
  '.....kwwwwkSSSkkkkkk..',
  ...overdub.slice(9, 18),
  '....kkkkkkkSSkkkSk....',
  '...kGGKwkppkwKGGkSSk..',
  '..kGgKKwwpPwwKKGGGSk..',
  '..kGgKKKwPwwKKKGGGk...',
  '..kGgkKKKPwKKKKkGk....',
  '..kGgkKKKKKKKKk.k.....',
  '..kGgkKKyKKKKKk.......',
  '..kGgkKKKKKKKKk.......',
  '..kwwkKKyKKKKKk.......',
  ...overdub.slice(27),
]

// ---------------------------------------------------------------------------
// The machine with four pins: a studio deck on castors, its four spindles in a square, bare until a track is found for each.
// ---------------------------------------------------------------------------
const FW = 40
const fourtrackRows = (turn: number): Rows => {
  const g = Array.from({ length: 40 }, () => Array<string>(FW).fill('.'))
  const rect = (x: number, y: number, w: number, h: number, c: string) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j]![i] = c }
  rect(1, 0, 38, 28, 'k'); rect(2, 1, 36, 26, 'G'); rect(2, 1, 36, 1, 'g'); rect(2, 1, 1, 26, 'g'); rect(37, 2, 1, 25, 'u'); rect(3, 26, 35, 1, 'u')
  // Screws at the corners, and the four pins, each in a dark well.
  for (const [x, y] of [[3, 2], [36, 2], [3, 25], [36, 25]] as const) g[y]![x] = 'W'
  for (const [cx, cy] of PINS) {
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
      const d = Math.hypot(x, y)
      if (d < 6.4) g[cy + y]![cx + x] = d > 5.3 ? 'u' : 'K'
    }
    rect(cx - 1, cy - 1, 3, 3, 'W'); g[cy]![cx] = 'k'
    for (const [dx, dy] of turn ? [[-2, -2], [2, -2], [2, 2], [-2, 2]] : [[0, -2], [2, 0], [0, 2], [-2, 0]]) g[cy + dy!]![cx + dx!] = 'g'
  }
  // Between them: the heads, small, and the way the tape will go.
  rect(18, 10, 4, 8, 'k'); rect(19, 11, 2, 2, 'r'); rect(19, 13, 2, 2, 'o'); rect(19, 15, 2, 2, 'l')
  // The desk under it: meters, keys, the red one.
  rect(0, 28, 40, 9, 'k'); rect(1, 29, 38, 7, 'n'); rect(1, 29, 38, 1, 'd'); rect(1, 35, 38, 1, 'N')
  for (const x of [3, 11]) { rect(x, 30, 7, 4, 'k'); rect(x + 1, 31, 5, 2, 'e'); g[31]![x + (turn ? 4 : 2)] = 'k'; g[32]![x + 3] = 'k' }
  for (let i = 0; i < 5; i++) { rect(20 + i * 3, 31, 2, 3, 'W'); rect(20 + i * 3, 33, 2, 1, 'g') }
  rect(35, 31, 3, 3, 'r'); g[31]![35] = 'm'
  for (const x of [3, 33]) { rect(x, 37, 4, 3, 'k'); rect(x + 1, 37, 2, 2, 'G') }
  return g.map(r => r.join(''))
}
/** The middles of the four pins. */
const PINS = [[10, 8], [29, 8], [10, 20], [29, 20]] as const
const TRACKS = [['trackBoots', 'o', 'i'], ['trackEngine', 'c', 'C'], ['trackSteel', 'l', 'L'], ['trackVoice', 'p', 'P']] as const
const reel = (light: string, dark: string, turn: number): Rows => Array.from({ length: 13 }, (_, y) => Array.from({ length: 13 }, (_, x) => {
  const dx = x - 6
  const dy = y - 6
  const d = Math.hypot(dx, dy)
  if (d > 6.4) return '.'
  if (d > 5.4) return 'k'
  if (d < 1.2) return 'k'
  if (d < 2.4) return 'W'
  const a = (Math.atan2(dy, dx) / (Math.PI * 2) + (turn ? 1 / 6 : 0) + 1) % (1 / 3) * 3
  return d > 4.5 ? light : a < 0.42 ? 'N' : dx + dy < 0 ? light : dark
}).join(''))

export const FOLK_ROWS: Record<string, string[]> = {
  headErase_0: headErase,
  headErase_1: edit(headErase, [6, 10, 'k'], [7, 10, 'k'], [12, 10, 'k'], [13, 10, 'k'], [7, 11, 'k'], [12, 11, 'k']),
  headRecord_0: edit(headRecord, [14, 8, 'e'], [16, 8, 'k'], [15, 9, 'k'], [13, 9, 'e']),
  headRecord_1: edit(headRecord, [5, 8, 'e'], [6, 9, 'e'], [7, 8, 'k'], [6, 9, 'k'], [14, 8, 'k'], [15, 9, 'k'], [16, 8, 'e'], [13, 9, 'e']),
  headPlay_0: headPlay,
  headPlay_1: edit(headPlay, [8, 9, 'k'], [7, 9, 'l'], [13, 9, 'k'], [12, 9, 'l'], [9, 11, 'k'], [12, 11, 'k']),
  bridge_0: bridge,
  bridge_1: edit(bridge, [7, 6, 'k'], [8, 6, 'k'], [16, 6, 'k'], [17, 6, 'k']),
  bridge_down_0: bridgeDown,
  bridge_down_1: edit(bridgeDown, [5, 6, 'k'], [6, 6, 'k'], [16, 6, 'k'], [17, 6, 'k']),
  papersoldier_0: papersoldier,
  papersoldier_1: rowsAt(papersoldier, 10, ['...kwwwwwWWWk.kyk...', '...kkkkwwkkkk.kyk...']),
  paperboat_0: paperboat,
  paperboat_1: paperboat,
  folio_0: folio,
  folio_1: edit(folio, [6, 7, 's'], [8, 7, 's'], [10, 7, 'k'], [19, 16, '.'], [19, 15, 'k'], [18, 16, 'k'], [19, 17, 'k'], [18, 17, 'w'], [19, 18, '.']),
  stamp_0: stampCat,
  // One eye shut, and the end of the tail across.
  stamp_1: edit(stampCat, [10, 7, 'k'], [11, 7, 'k'], [12, 7, 'k'], [10, 6, 'j'], [11, 6, 'j'], [12, 6, 'j'], [16, 7, '.'], [17, 7, '.'], [16, 8, 'k'], [17, 8, 'k'], [18, 7, 'k']),
  bert_0: bert,
  bert_1: edit(bert, [10, 4, 'K'], [13, 4, 'K'], [10, 5, 'K']),
  overdub_0: overdub,
  overdub_1: overdubHat,
  fourtrack_0: fourtrackRows(0),
  fourtrack_1: fourtrackRows(1),
  ...Object.fromEntries(TRACKS.flatMap(([id, a, b]) => [0, 1].map(f => [`fourtrack_${id}_${f}`, reel(a, b, f)]))),
}

export const FOLK_PICS: Partial<Record<NpcLook, FolkPic>> = {
  bridge: {
    big: true,
    draw(g, x, feet, k) { k.put(g, `${has(k.s, 'bridge.down') ? 'bridge_down' : 'bridge'}_${k.f}`, x, feet, k.flip) },
  },
  paperboat: { big: true },
  headErase: { big: true, light: (x, y) => ({ x, y: y - 0.8, r: 1.4, color: '#ff3b5c', a: 0.6 }) },
  headRecord: { big: true, light: (x, y) => ({ x, y: y - 0.8, r: 1.4, color: '#ff8a3d', a: 0.6 }) },
  headPlay: { big: true, light: (x, y) => ({ x, y: y - 0.8, r: 1.4, color: '#b6ff4a', a: 0.6 }) },
  // (The decks' own drawing, its reels turning on Side B.)
  lasttape: {
    draw(g, x, feet, k) { k.put(g, `deck_${k.sideB && !k.reduced ? Math.floor(k.time * 4) % 2 : 0}`, x, feet + 1) },
    light: (x, y, k) => ({ x, y: y - 0.4, r: k.sideB ? 2.4 : 1, color: k.sideB ? '#7dffb8' : '#ff8a3d', a: k.sideB ? 0.6 : 0.4 }),
  },
  fourtrack: {
    big: true,
    draw(g, x, feet, k) {
      const runs = has(k.s, 'under.machine') && !k.reduced
      const f = runs ? Math.floor(k.time * 6) % 2 : 0
      k.put(g, `fourtrack_${f}`, x, feet)
      TRACKS.forEach(([id], i) => {
        if (!has(k.s, `item:${id}`)) return
        const [px, py] = PINS[i]!
        k.put(g, `fourtrack_${id}_${f}`, x - FW / 2 + px + 0.5, feet - 40 + py + 7)
      })
    },
    light: (x, y, k) => ({ x, y: y - 0.6, r: has(k.s, 'under.machine') ? 3.2 : 1.6, color: '#ff5a4a', a: 0.6 }),
  },
}
