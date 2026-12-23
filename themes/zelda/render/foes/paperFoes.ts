/**
 * Pictures of the Paperwood's small foes (`../../engine/foes/paperFoes.ts`): sprite rows here (the letters of `PAL`),
 * what else they are in a `FoePic` (`../pics.ts`). All of them are cut paper: a cream edge (`e`), a fold or two, the
 * dark of the wood behind it, and one light inside each that says what it is about.
 */
import type { Enemy } from '../../types'
import { TILE } from '../../types'
import { GUARD, guardFaces, WORM, wormLink } from '../../engine/foes/paperFoes'
import type { FoePic, G } from '../pics'
import { edit, rowsAt, type Rows } from '../spritesWildKit'

const T = TILE
const num = (v: unknown) => (v as number | undefined) ?? 0

// ---------------------------------------------------------------------------
// SILVERFISH: a tear of silver scales, two feelers, three bristles. Its light is one cyan eye.
// ---------------------------------------------------------------------------

const fish0: Rows = [
  '.............k.k',
  '............k.k.',
  '...kkkkkk..k.k..',
  '..keWgWgWkkkkk..',
  'k.kWGgGgGwWwwwk.',
  '.kgGuGgGgWgwckk.',
  'k.kGuGuGgGgwwWk.',
  '.kkuGuGuGGgWWk..',
  'k..kkkkkkkkkkk..',
  '...k..k..k..k...',
]
const fish1: Rows = [
  '..............kk',
  '............kk..',
  '...kkkkkk..k.kk.',
  'k.keWgWgWkkkkk..',
  '.kkWGgGgGwWwwwk.',
  'k.gGuGgGgWgwckk.',
  '.kkGuGuGgGgwwWk.',
  'k.kuGuGuGGgWWk..',
  '...kkkkkkkkkkk..',
  '....k..k..k..k..',
]
/** Reared up, feelers straight, the eye lit. */
const fishTell: Rows = [
  '...........k..k.',
  '...........k..k.',
  '..........kk.kk.',
  '..........kwwwk.',
  '.........kwwccwk',
  '........kWgwccwk',
  '...kkk.kWgGgwwk.',
  '.kkeWgkWgGuGWk..',
  'k.kWGgGgGuGgk...',
  '.kgGuGgGuGgWk...',
  'k.kuGuGuGGgk....',
  '...kkkkkkkk.....',
  '....k..k..k.....',
]
/** Stretched along its own line. */
const fishDart: Rows = [
  '....................',
  '..kkk.kkkkkkkk..kkkk',
  'kk..kkeWgWgWgWkkk...',
  '.kkkeWGgGgGgGwwwwkk.',
  'k..gGuGuGgGgGgWwccwk',
  '.kkkkuGuGuGuGgWWWkk.',
  'kk..kkkkkkkkkkkk....',
]
/** Rolled up: all scales, no head. */
const fishCurl: Rows = [
  '................',
  '....kkkkkkk.....',
  '...kWWgWgWWk....',
  '..kWgGgGgGgWk...',
  '..kgGuGkGuGgk...',
  '..kWGgkckgGWk...',
  '..kgGuGkGuGgk...',
  '..kkGgGgGgGkk...',
  '.k.kkuGuGukk.k..',
  '....kkkkkkk.....',
]
const fishHurt = edit(fish0, [12, 5, 'k'], [11, 4, 'k'], [13, 4, 'k'], [4, 3, 'w'], [6, 3, 'w'], [8, 3, 'w'], [14, 0, '.'], [13, 1, '.'])

// ---------------------------------------------------------------------------
// CRANE: a square sheet with its creases showing; then the bird that was in it. Its light is the fold under its wing.
// ---------------------------------------------------------------------------

const craneFlat: Rows = [
  '........kk........',
  '.....kkkwwkkk.....',
  '..kkkwwwWewwwkkk..',
  'kkwwWwwwWewwwWwwkk',
  'kwWWWWWWgyWWWWWWek',
  'kkegGgggGygggGgekk',
  '..kkkeggGeggekkk..',
  '.....kkkeekkk.....',
  '........kk........',
]
/** One corner of it lifts, and it breathes. */
const craneFlat1 = rowsAt(craneFlat, 0, [
  '.............kk...',
  '.....kkkkkkkkwek..',
  '..kkkwwwWewwwWek..',
])
const craneUnfold: Rows = [
  '...kk..........kk...',
  '...kwk........kwk...',
  '...kwWk......kwWk...',
  '...keWWk.kk.kwWWk...',
  '....kwWWkwwkwWWek...',
  '....keWWgwwgWWgk....',
  '.....kwWgyygWgek....',
  '..kkkkwgGyyGggkkkk..',
  'kkwwwWwgGyyGgWWwwekk',
  'kkegggggGGGGgggggekk',
  '..kkkkeggGGggekkkk..',
  '......kkkkkkkk......',
]
/** On the wing, seen from the side: neck out, tail up. */
const crane0: Rows = [
  '.......kk...............',
  '.......kwk..............',
  '.......kwwk.............',
  '.......kewwk............',
  '........kwwWk...........',
  '........kewWWk..........',
  'kk.......kwWWgk......kkk',
  'kwkk.....kewWggk....kwkk',
  '.kwwkk...kwWWggGk..kwWk.',
  '..keWWkk.kewWggGkkkwWk..',
  '...kegWWkkkyyyggGwwWk...',
  '....kegGgggyyyWWWwWk....',
  '.....kkegGGGGgWWWgk.....',
  '.......kkkegggggkk......',
  '..........kkkkkk........',
]
const crane1: Rows = [
  '........................',
  '........................',
  'kk...................kkk',
  'kwkk................kwkk',
  '.kwwkk..kkkkkkk....kwWk.',
  '..keWWkkWWwwWWWkkkkwWk..',
  '...kegWWkkkyyyWWWwwWk...',
  '....kegGgkeyyyggWwWk....',
  '.....kkegkWWggGgWgk.....',
  '.......kkewWWggGkk......',
  '.........kewWgggk.......',
  '..........kewWggk.......',
  '...........kewWgk.......',
  '............kewk........',
  '.............kk.........',
]
/** Down: on its two points, wings fallen open, for as long as it takes to fold. */
const craneLand: Rows = [
  '................kkk.',
  '...............kwwkk',
  '...............kWkk.',
  '...kk.........kwWk..',
  '..kwwkk......kwWk...',
  '..kewWWkkkkkkwWk....',
  '...kewWggyyyWWgk....',
  '..kkegWWgGyyggWkk...',
  '.kwWWkegWWgGggWwwk..',
  'kewwWWkkegWgkWWwwek.',
  '.kkeewwWkkkkWwwekk..',
  '...kkkkk.kGk.kkk....',
  '........kGk.kGk.....',
  '........kk...kk.....',
]
const craneLand1 = rowsAt(craneLand, 8, [
  '.kkWWkegWWgGggWwkk..',
  'kwwwWWkkegWgkWWwwwk.',
  'keewwwwWkkkkWwwweek.',
  '.kkkkkkk.kGk.kkkkk..',
])
const craneHurt: Rows = [
  '..kk......kk........',
  '.kwwk....kwwk..kk...',
  '.kewWk..kwWk..kwwk..',
  '..kewWk.kwWk.kwWkk..',
  '...kegWkkWgkkwWk....',
  '....kkgWkrrkWWk.....',
  '..kkkegGkrrkggkkk...',
  '.kwwWggGGkkGgWWwwk..',
  '.kkeewWggGGgWweekk..',
  '....kkkkewWgkkk.....',
  '........kewk........',
  '.........kk.........',
]

// ---------------------------------------------------------------------------
// TAPEWORM: the head is the end of a cassette, spools for eyes and a mouth where the tape goes in. Its light is in the
// spools. The body is what it runs on, and lies on the floor (`floor`).
// ---------------------------------------------------------------------------

const worm0: Rows = [
  '....kkkkkkkk....',
  '..kkennnnnnekk..',
  '.kennNNNNNNnnek.',
  '.knNkkkNNkkkNnk.',
  '.knkoyokkoyoknk.',
  '.knkykykkykyknk.',
  '.knkoyokkoyoknk.',
  '.knNkkkNNkkkNnk.',
  '.knNNNNNNNNNNnk.',
  '.kNkkkkkkkkkkNk.',
  '.kkwkwkwwkwkwkk.',
  '..kkkKKKKKKkkk..',
  '...kwkwkkwkwk...',
  '...kNnKnNKnNk...',
  '..kNnKNnNKNnNk..',
  '..kkkkkkkkkkkk..',
]
const worm1 = edit(rowsAt(worm0, 4, [
  '.knkykykkykyknk.',
  '.knkoyokkoyoknk.',
  '.knkykykkykyknk.',
]), [4, 13, 'K'], [5, 13, 'N'], [7, 13, 'K'], [8, 13, 'n'], [10, 13, 'N'], [11, 13, 'n'])
/** The mouth open: all of its reels in there. */
const wormTell: Rows = [
  '....kkkkkkkk....',
  '..kkennnnnnekk..',
  '.kennkkkkkknnek.',
  '.knkkywkkwykknk.',
  '.knkywwkkwwyknk.',
  '.knNkkkNNkkkNnk.',
  '.kNkkkkkkkkkkNk.',
  '.kkwKwKwwKwKwkk.',
  '..kKaKaKKaKaKk..',
  '..kaRaRaaRaRak..',
  '..kKaKaKKaKaKk..',
  '.kkwKwKwwKwKwkk.',
  '..kkkkkkkkkkkk..',
  '...kNnKnNKnNk...',
  '..kNnKNnNKNnNk..',
  '..kkkkkkkkkkkk..',
]
const wormHurt = edit(rowsAt(worm0, 3, [
  '.knkkkkNNkkkknk.',
  '.knkwkwkkwkwknk.',
  '.knkkwkkkkwkknk.',
  '.knkwkwkkwkwknk.',
]), [2, 1, 'k'], [13, 1, 'k'])

// ---------------------------------------------------------------------------
// HISS: a figure of noise with no face. From behind it has a spine, and the spine is lit.
// ---------------------------------------------------------------------------

const noise = (rows: Rows, seed: number): Rows => rows.map((r, y) => [...r].map((ch, x) => {
  if (ch !== '#' && ch !== '%') return ch
  let h = (x * 374761393 + y * 668265263 + seed * 97) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  const n = ((h ^ (h >>> 16)) >>> 0) / 4294967296
  return ch === '#' ? (n < 0.3 ? 'w' : n < 0.55 ? 'W' : n < 0.8 ? 'g' : 'G') : (n < 0.18 ? 'W' : n < 0.4 ? 'g' : n < 0.75 ? 'G' : 'u')
}).join(''))
const HISS_FRONT: Rows = [
  '......####......',
  '....########....',
  '...##kkkkkk##...',
  '...#kkkkkkkk#...',
  '...#kkkkkkkk#...',
  '...##kkkkkk##...',
  '....%##kk##%....',
  '..%%%##%%##%%%..',
  '.##%%%####%%%##.',
  '.##%#%%##%%#%##.',
  '.##.%#%%%%#%.##.',
  '..#.%%#%%#%%.#..',
  '....%#%%%%#%....',
  '....%%%#%%%%....',
  '.....%#..#%.....',
  '.....%....%.....',
  '....#..%...#....',
]
const HISS_BACK: Rows = [
  '......####......',
  '....########....',
  '...####yy####...',
  '...###%yy%###...',
  '...###%ww%###...',
  '...###%yy%###...',
  '....%%#ww#%%....',
  '..%%%#yyyy#%%%..',
  '.##%%#kwwk#%%##.',
  '.##%##yyyy##%##.',
  '.##.%#kwwk#%.##.',
  '..#.%#yyyy#%.#..',
  '....%#kwwk#%....',
  '....%%#yy#%%....',
  '.....%#ww#%.....',
  '.....%....%.....',
  '....#..%...#....',
]
const HISS_SIDE: Rows = [
  '......####......',
  '....########....',
  '...y####kkkk#...',
  '..yw####kkkkk...',
  '..yw####kkkkk...',
  '...y####kkkk#...',
  '...yw%###k#%....',
  '..yww%%##%%%....',
  '..kwy%%####%##..',
  '..yww%%%##%%###.',
  '..kwy%#%%%%#.##.',
  '..yww%%#%%#%.#..',
  '...wy#%%%%#%....',
  '...yw%%#%%%%....',
  '.....%#..#%.....',
  '.....%....%.....',
  '....#..%...#....',
]
const HISS_REACH: Rows = [
  '..##........##..',
  '.##.#..##..#.##.',
  '.#..########..#.',
  '.#.##kkkkkk##.#.',
  '.###kkkkkkkk###.',
  '..##kkwkkwkk##..',
  '..###kkkkkk###..',
  '...%%##kk##%%...',
  '...%%%####%%%...',
  '...%#%%##%%#%...',
  '...%%#%%%%#%%...',
  '....%%#%%#%%....',
  '....%#%%%%#%....',
  '....%%%#%%%%....',
  '.....%#..#%.....',
  '.....%....%.....',
  '....#..%...#....',
]
const HISS_SPENT: Rows = [
  '................',
  '................',
  '................',
  '.....######.....',
  '...##########...',
  '...##kkkkkk##...',
  '...#kkkkkkkk#...',
  '...##kkkkkk##...',
  '..%%%##kk##%%%..',
  '.%##%%####%%##%.',
  '.##%%#%%%%#%%##.',
  '.##.%%#%%#%%.##.',
  '.##.%#%%%%#%.##.',
  '###.%%%#%%%%.###',
  '#.#..%#..#%..#.#',
  '....#%....%#....',
]

// ---------------------------------------------------------------------------
// PAPER GUARD: a conscript cut out of a daily newspaper, with a folded hat and a pike. His light is behind the slits.
// ---------------------------------------------------------------------------

const guard0: Rows = [
  '.......kk.......',
  '......kwwk......',
  '.....kwWggk.....',
  '....kwWWgggk....',
  '.k.kwWWWggggk.k.',
  '.kekwWWWggggkek.',
  '.keeeeeeeeeeeek.',
  '..kWkkWkgkkggk..',
  '...kkkkkkkkkk...',
  '...kqqkkkkqqk...',
  '...kwwwkWWWgk...',
  '...kkWkkkkgkk...',
  '..kkkWWWgggkkk..',
  '.kwwWkwwkggWggk.',
  '.kwkWWWwWgggkGk.',
  '.kwkWkkwkkkgkGk.',
  '.kskWWWwWgggksk.',
  '..k.kWkwkkgk.k..',
  '....kWWkgggk....',
  '....kWWk.kggk...',
  '....kwWk.kgGk...',
  '...kKKKk.kKKKk..',
  '...kkkkk.kkkkk..',
]
const guard1 = rowsAt(guard0, 18, [
  '....kWWWgggk....',
  '...kWWk.kggk....',
  '...kwWk.kgGk....',
  '..kKKKk.kKKKk...',
  '..kkkkk.kkkkk...',
])
/** Shoulders down behind the pike, the slits wide. */
const guardTell: Rows = [
  '................',
  '.......kk.......',
  '......kwwk......',
  '.....kwWggk.....',
  '....kwWWgggk....',
  '.k.kwWWWggggk.k.',
  '.kekwWWWggggkek.',
  '.keeeeeeeeeeeek.',
  '..kWkkWkgkkggk..',
  '..kkkkkkkkkkkk..',
  '...kqqqkkqqqk...',
  '...kkqqkkqqkk...',
  '..kkwkkkkkkgkk..',
  '.kwwkWWWgggkggk.',
  '.kwWkkwwkggkgGk.',
  '.kssWWWwWgggssk.',
  '..kkkkkwkkkgkk..',
  '....kWWwWggk....',
  '...kWWWkggggk...',
  '..kWWWk..kgggk..',
  '..kwWk....kgGk..',
  '.kKKKk....kKKKk.',
  '.kkkkk....kkkkk.',
]
const guardHurt = edit(rowsAt(guard0, 9, [
  '...kwkwkkwkwk...',
  '...kkwkkkkwkk...',
  '...kWkkrrkkgk...',
]), [6, 1, 'k'], [7, 2, 'k'], [6, 3, 'k'], [7, 14, 'k'], [8, 15, 'k'], [7, 16, 'k'], [6, 17, 'k'], [4, 14, 'k'])
/** One sheet, seen from its edge, in profile: the peak of the hat, a nose, a boot, a light behind the slit, and a glove that has hold of the pike. */
const guardEdge: Rows = [
  '.....k.....',
  '....kwk....',
  '....kwWk...',
  '...kwwWk...',
  '...kwwWk...',
  '..kwwwWgk..',
  '..keeeeeek.',
  '...kkkkkkk.',
  '...kwwWk...',
  '...kwwqkk..',
  '...kwwWwwk.',
  '...kwwWkk..',
  '...kwwWk...',
  '...kwwWkkk.',
  '...kwwWwwsk',
  '...kwwWwwsk',
  '...kwwWkkk.',
  '...kwwWk...',
  '...kwwWk...',
  '...kwwWk...',
  '...kwwWkk..',
  '...kKKKKKk.',
  '...kkkkkkk.',
]
const guardEdge1 = rowsAt(guardEdge, 18, [
  '...kwwWk...',
  '..kwwkwWk..',
  '..kwk.kWk..',
  '..kKKk.kKKk',
  '..kkkk.kkkk',
])
/** Halfway round, on the fold down his middle. */
const guardTurn: Rows = [
  '....k....',
  '...kwk...',
  '..kwgk...',
  '..kwggk..',
  '.kwWggk..',
  'kekwWggek',
  'keeeeeeek',
  '.kWkgkgk.',
  '..kkkkk..',
  '..kqkqk..',
  '..kwWgk..',
  '..kkkgk..',
  '.kkWggkk.',
  '.kwkwkgk.',
  '.kwWwggk.',
  '.kskwksk.',
  '..kWwgk..',
  '..kWkgk..',
  '..kWggk..',
  '..kWkgk..',
  '..kwkGk..',
  '..kKkKk..',
  '..kkkkk..',
]

export const PAPER_FOE_ROWS: Record<string, string[]> = {
  silverfish_0: fish0, silverfish_1: fish1, silverfish_tell: fishTell, silverfish_hurt: fishHurt, silverfish_dart: fishDart, silverfish_curl: fishCurl,
  crane_0: crane0, crane_1: crane1, crane_tell: craneUnfold, crane_hurt: craneHurt, crane_flat_0: craneFlat, crane_flat_1: craneFlat1, crane_land_0: craneLand, crane_land_1: craneLand1,
  tapeworm_0: worm0, tapeworm_1: worm1, tapeworm_tell: wormTell, tapeworm_hurt: wormHurt,
  hiss_0: noise(HISS_FRONT, 1), hiss_1: noise(HISS_FRONT, 2), hiss_2: noise(HISS_FRONT, 3),
  hiss_back_0: noise(HISS_BACK, 1), hiss_back_1: noise(HISS_BACK, 2), hiss_back_2: noise(HISS_BACK, 3),
  hiss_side_0: noise(HISS_SIDE, 1), hiss_side_1: noise(HISS_SIDE, 2), hiss_side_2: noise(HISS_SIDE, 3),
  hiss_tell: noise(HISS_REACH, 4), hiss_tell_1: noise(HISS_REACH, 5), hiss_hurt: noise(HISS_SPENT, 7), hiss_spent_0: noise(HISS_SPENT, 5), hiss_spent_1: noise(HISS_SPENT, 6),
  paperguard_0: guard0, paperguard_1: guard1, paperguard_tell: guardTell, paperguard_hurt: guardHurt,
  paperguard_edge_0: guardEdge, paperguard_edge_1: guardEdge1, paperguard_turn: guardTurn,
}

// ---------------------------------------------------------------------------
// What they are besides
// ---------------------------------------------------------------------------

const mode = (e: Enemy) => e.ai.mode
const beat = (time: number, hz: number, n: number) => Math.floor(time * hz) % n
/** An angle to the nearest sixteenth of a turn: a card is painted anew for every new picture of itself. */
const eighth = (a: number) => Math.round((a * 8) / Math.PI) * (Math.PI / 8)

export const silverfish: FoePic = {
  hidden: e => mode(e) === 'under',
  frame(e, { f, hurt, time }) {
    const m = mode(e)
    const flip = e.dir === 'left' || (e.dir === 'up' && m !== 'dart')
    if (hurt) return { name: 'silverfish_hurt', flip }
    if (m === 'tell') return { name: 'silverfish_tell', flip }
    if (m === 'dart') return { name: 'silverfish_dart', flip }
    // On its back, all its legs in the air.
    if (m === 'spent') return { name: 'silverfish_curl', flip: beat(time, 9, 2) === 1 }
    return { name: `silverfish_${m === 'flee' ? beat(time, 14, 2) : f}`, flip }
  },
  light: e => (mode(e) === 'tell' || mode(e) === 'dart' ? { x: e.x, y: e.y - 0.4, r: 1.3, color: '#c4fbff', a: 0.55 } : { x: e.x, y: e.y - 0.2, r: 1, color: '#cfc6ff', a: 0.4 }),
}

export const crane: FoePic = {
  flies: e => mode(e) === 'swoop',
  frame(e, { f, hurt, time }) {
    const m = mode(e)
    const flip = e.dir === 'left' || e.dir === 'up'
    if (hurt) return { name: 'crane_hurt', flip }
    if (m === 'unfold') return { name: 'crane_tell', flip }
    if (m === 'swoop') return { name: `crane_${beat(time, 12, 2)}`, flip }
    if (m === 'land') return { name: e.ai.t > 0.25 ? `crane_land_${f}` : 'crane_tell', flip }
    // (Flat, a corner of it lifts now and then.)
    return { name: `crane_flat_${beat(time + e.home.x, 1.6, 5) === 0 ? 1 : 0}`, flip: e.home.x % 2 < 1 }
  },
  light(e) {
    const flat = mode(e) === 'flat' || mode(e) === 'idle'
    return { x: e.x, y: e.y - (flat ? 0 : 0.5), r: flat ? 1 : 1.7, color: flat ? '#cfc6ff' : '#fff1b0', a: flat ? 0.3 : 0.5 }
  },
}

/** The body, on the floor: tape on its way, turning over as it runs, its dark side and its brown side by turns. */
function ribbon(e: Enemy, time: number) {
  return (g: G, cx: number, cy: number) => {
    const at: Array<[number, number]> = []
    for (let i = 0; i <= WORM.links * 2; i++) { const p = wormLink(e, i / 2); if (p) at.push(p) }
    if (at.length < 2) return
    const paint = (more: number, color: (i: number) => string) => {
      at.forEach(([x, y], i) => {
        const next = at[i + 1] ?? at[i]!
        for (const k of [0, 0.5]) {
          const px = (x + (next[0] - x) * k) * T - cx
          const py = (y + (next[1] - y) * k) * T - cy
          const w = Math.max(2, Math.round((i === at.length - 1 ? 3 : 4) + 2 * Math.abs(Math.sin(i * 0.62 - time * 7)))) + more
          g.fillStyle = color(i)
          g.fillRect(Math.round(px - w / 2), Math.round(py - w / 2), w, w)
        }
      })
    }
    const over = (i: number) => Math.sin(i * 0.62 - time * 7) > 0
    paint(4, () => 'rgba(255,47,160,0.42)')
    paint(2, () => '#0b0616')
    paint(0, i => (over(i) ? '#6a4432' : '#3a2418'))
    g.fillStyle = '#b0543a'
    at.forEach(([x, y], i) => { if (over(i)) g.fillRect(Math.round(x * T - cx) - 1, Math.round(y * T - cy) - 1, 2, 1) })
    g.fillStyle = '#fff1b0'
    at.forEach(([x, y], i) => { if (i % 5 === 2) g.fillRect(Math.round(x * T - cx), Math.round(y * T - cy), 1, 1) })
  }
}
/** The tear it comes up by. */
function tear(e: Enemy, open: number) {
  return (g: G, cx: number, cy: number) => {
    const x = Math.round((e.ai.mode === 'run' || e.ai.mode === 'end' ? (e.ai.x0 as number) : e.x) * T - cx)
    const y = Math.round((e.ai.mode === 'run' || e.ai.mode === 'end' ? (e.ai.y0 as number) : e.y) * T - cy) + 3
    const r = Math.max(2, Math.round(9 * open))
    for (let dy = -Math.ceil(r * 0.6); dy <= Math.ceil(r * 0.6); dy++) {
      const half = Math.round(r * Math.sqrt(Math.max(0, 1 - (dy / (r * 0.6 + 0.5)) ** 2)))
      const jag = (dy * 7 + 30) % 3
      g.fillStyle = '#fff1b0'
      g.fillRect(x - half - 1 - jag, y + dy, half * 2 + 2 + jag * 2, 1)
      g.fillStyle = '#0b0616'
      g.fillRect(x - half + 1, y + dy, Math.max(0, half * 2 - 2), 1)
    }
  }
}

export const tapeworm: FoePic = {
  hidden: e => mode(e) === 'under' || mode(e) === 'idle' || (mode(e) === 'rise' && e.ai.tell > 0.2),
  frame(e, { hurt, time }) {
    const m = mode(e)
    if (hurt) return { name: 'tapeworm_hurt', flip: false }
    if (m === 'end') return { name: `tapeworm_${beat(time, 4, 2)}`, flip: false }
    return { name: m === 'run' || m === 'rise' ? (beat(time, 7, 2) ? 'tapeworm_tell' : 'tapeworm_1') : 'tapeworm_0', flip: false }
  },
  draw(g, e, x, feet, k) {
    // Up out of the tear, and down into it again.
    const up = mode(e) === 'rise' ? 1 - e.ai.tell / 0.2 : mode(e) === 'dive' ? Math.max(0, e.ai.t / WORM.dive) : 1
    const { name, flip } = tapeworm.frame!(e, { f: 0, hurt: e.flash > 0 || (e.stagger ?? 0) > 0, time: k.time })
    const lean = mode(e) === 'run' ? Math.round(Math.cos((e.ai.head as number | undefined) ?? 0) * 2) : 0
    k.put(g, name, x + lean, feet, flip, k.flash, 1, Math.max(0.2, Math.round(up * 5) / 5))
  },
  floor(e, time) {
    const m = mode(e)
    if (m === 'under' || m === 'idle') return null
    const hole = tear(e, m === 'rise' ? 1 - Math.max(0, e.ai.tell - 0.15) / WORM.tell : m === 'dive' ? Math.max(0.3, e.ai.t / WORM.dive) : 0.9)
    const body = m === 'run' || m === 'end' ? ribbon(e, time) : null
    return (g, cx, cy) => { hole(g, cx, cy); body?.(g, cx, cy) }
  },
  light: e => (mode(e) === 'under' || mode(e) === 'idle' ? null : { x: e.x, y: e.y - 0.4, r: 1.7, color: '#ff8a3d', a: 0.75 }),
}

/** There on Side B only. */
export const hiss: FoePic = {
  frame(e, { hurt, time }) {
    const n = beat(time, 9, 3)
    const m = mode(e)
    if (hurt) return { name: 'hiss_hurt', flip: n === 1 }
    if (m === 'spent') return { name: `hiss_spent_${n % 2}`, flip: false }
    if (m === 'tell' && e.dir !== 'up') return { name: n % 2 ? 'hiss_tell' : 'hiss_tell_1', flip: false }
    if (e.dir === 'down') return { name: `hiss_${n}`, flip: false }
    if (e.dir === 'up') return { name: `hiss_back_${n}`, flip: false }
    return { name: `hiss_side_${n}`, flip: e.dir === 'left' }
  },
  light(e) {
    const a = (e.ai.a as number | undefined) ?? 0
    const cold = { x: e.x, y: e.y - 0.5, r: 2.4, color: '#cfc6ff', a: mode(e) === 'tell' ? 0.95 : 0.8 }
    return [cold, { x: e.x - Math.cos(a) * 0.45, y: e.y - Math.sin(a) * 0.45 - 0.4, r: 0.8, color: '#ffd23f', a: 0.4 }]
  },
}

/**
 * His pike, `from` to `to` px along `a` from (x, y): a pencil, sharpened. (The ground leans away from the eye: what points
 * up or down the screen is shorter.) `hot`: the point has the light in it, which is what he is about to do.
 */
function pike(g: G, x: number, y: number, a: number, from: number, to: number, hot: boolean) {
  const ux = Math.cos(a)
  const uy = Math.sin(a) * 0.72
  const at = (d: number, w: number) => g.fillRect(Math.round(x + ux * d) - (w >> 1), Math.round(y + uy * d) - (w >> 1), w, w)
  g.fillStyle = '#0b0616'
  for (let d = from; d < to; d++) at(d, 3)
  for (let d = from; d <= to; d++) {
    g.fillStyle = d < from + 3 ? '#ff8ae0' : d < from + 5 ? '#cfc6ff' : d > to - 3 ? (hot ? '#ffffff' : '#5a5285') : d > to - 7 ? '#ffd2a0' : d % 6 === 0 ? '#c4861c' : '#ffd23f'
    at(d, 1)
  }
  if (!hot) return
  g.fillStyle = '#ffffff'
  const [px, py] = [Math.round(x + ux * to), Math.round(y + uy * to)]
  g.fillRect(px - 3, py, 7, 1)
  g.fillRect(px, py - 3, 1, 7)
}

export const paperguard: FoePic = {
  frame(e, { f, hurt }) {
    const m = mode(e)
    const flip = Math.cos((e.ai.a as number | undefined) ?? 0) < 0 && m !== 'post' && m !== 'idle'
    if (hurt) return { name: 'paperguard_hurt', flip }
    // Round in three: his edge, the fold, his face; and back over the fold.
    const thin = { name: `paperguard_edge_${f}`, flip: Math.cos(num(e.ai.edge)) < 0 }
    if (m === 'edge') return num(e.ai.t) > (e.ai.last ? 0.26 : 0.6) ? { name: 'paperguard_turn', flip } : thin
    if (m === 'turn') return num(e.ai.t) > GUARD.flip * 0.67 ? thin : num(e.ai.t) > GUARD.flip * 0.33 ? { name: 'paperguard_turn', flip } : { name: 'paperguard_0', flip }
    if (m === 'tell' || m === 'thrust') return { name: 'paperguard_tell', flip }
    if (m === 'open') return { name: `paperguard_${f}`, flip }
    return { name: 'paperguard_0', flip: false }
  },
  over(g, e, x, feet, k) {
    const m = mode(e)
    const a = eighth(num(e.ai.a))
    const hot = beat(k.time, 14, 2) === 0 || k.reduced
    const up = -Math.PI / 2
    if (m === 'tell') pike(g, x, feet - 8, a, -15, 19, hot)
    else if (m === 'thrust') pike(g, x, feet - 8, a, -2, 39, true)
    // Spent: the point of it in the ground.
    else if (m === 'open') pike(g, x + (Math.cos(a) < 0 ? -6 : 6), feet - 9, Math.cos(a) < 0 ? Math.PI * 0.8 : Math.PI * 0.2, -14, 15, false)
    else if (m === 'salute') pike(g, x, feet - 6, up, -4, 38, hot)
    else pike(g, x + (m === 'edge' ? (Math.cos(num(e.ai.edge)) < 0 ? -4 : 4) : m === 'turn' ? 5 : 7), feet - 6, up, -7, 38, false)
    // The last of a hundred: what is behind the slits is another colour now.
    if (e.ai.last && guardFaces(e) && !(e.flash > 0)) {
      g.fillStyle = '#ff2fa0'
      const y = Math.round(feet) - (m === 'tell' || m === 'thrust' ? 13 : 14)
      g.fillRect(Math.round(x) - 4, y, 3, 1)
      g.fillRect(Math.round(x) + 2, y, 3, 1)
    }
  },
  // His seal on what he is posted round: a strip of paper about the lid, and red wax, for as long as he stands.
  more(e, k) {
    if (!e.ai.seal || k.s.flags[e.ai.seal as string]) return []
    const n = e.ai.sealN as number
    return [{
      x: e.ai.sealX as number, y: (e.ai.sealY as number) + 0.3 + n * 0.01,
      draw(g, x0, feet) {
        const x = Math.round(x0)
        const y = Math.round(feet) - 20
        const dot = (c: string, dx: number, dy: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h) }
        if (n === 0 || !k.s.map.enemies.some(o => o !== e && !o.dead && o.ai.seal === e.ai.seal && (o.ai.sealN as number) < n)) {
          dot('#0b0616', -11, -1, 22, 7)
          dot('#fff4de', -10, 0, 20, 5)
          dot('#c9b8a8', -10, 4, 20, 1)
          for (let i = -9; i < 9; i += 2) dot('#8f86b8', i, 2, 1, 1)
        }
        const at = (n - 1) * 7
        dot('#0b0616', at - 3, -1, 6, 7)
        dot('#ff2fa0', at - 2, 0, 4, 5)
        dot('#ffd2ec', at - 1, 1, 1, 2)
        dot('#8a1c66', at - 2, 4, 4, 1)
        dot('#fff4de', at - 2, 6, 1, 3)
        dot('#fff4de', at + 1, 6, 1, 4)
      },
    }]
  },
  light(e) {
    const m = mode(e)
    return { x: e.x, y: e.y - 0.6, r: m === 'tell' || m === 'salute' ? 1.7 : 1.3, color: e.ai.last ? '#ffc2e6' : '#e6f4ff', a: m === 'edge' || m === 'turn' ? 0.3 : 0.48 }
  },
}
