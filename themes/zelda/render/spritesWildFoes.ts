/**
 * Wildwood enemies: the static hound, the lab security drone and the LLAMA
 * miniboss (26×26). Original designs.
 */
import { type Rows, blank, edit, hash, join, outline, rowsAt, stamp } from './spritesWildKit'

/** Turn 'u' fill into flickering TV static (dark greys with a few sparks). */
function staticize(src: Rows, seed: number): Rows {
  return src.map((row, y) => row.split('').map((ch, x) => {
    if (ch !== 'u') return ch
    const n = hash(x, y, seed)
    return n < 0.2 ? 'K' : n < 0.5 ? 'u' : n < 0.82 ? 'G' : n < 0.96 ? 'g' : 'W'
  }).join(''))
}

// ---------------------------------------------------------------------------
// Static hound — lean, eyeless, made of static; the head is a closed bud
// with a pink seam. It opens like a flower before it lunges.
// ---------------------------------------------------------------------------

const HOUND_SIDE_BODY: Rows = [
  '................',
  '................',
  '................',
  '..........kkk...',
  '.........kuuuk..',
  '.kk..k..kuuuuuk.',
  'kuuk.kkkuuuuuPk.',
  '.kuukuuuuuuuPpk.',
  '..kuuuuuuuuukpk.',
  '..kuuuuuuuuuukk.',
  '...kuuuuuuuuuk..',
]
const HOUND_SIDE_LEGS0: Rows = [
  '...kuuk...kuuk..',
  '..kukkuk.kukkuk.',
  '..kukkuk.kukkuk.',
  '.kuk..kukuk..kuk',
  '.kk....k.k....kk',
]
const HOUND_SIDE_LEGS1: Rows = [
  '...kuuk...kuuk..',
  '...kuuk...kuuk..',
  '...kuuk...kuuk..',
  '..kuuk...kuuk...',
  '..kkkk...kkkk...',
]
const houndSide0 = staticize([...HOUND_SIDE_BODY, ...HOUND_SIDE_LEGS0], 3)
const houndSide1 = staticize(edit([...HOUND_SIDE_BODY, ...HOUND_SIDE_LEGS1], [0, 6, '.'], [0, 5, 'k'], [1, 5, 'u'], [2, 5, 'k'], [1, 4, 'k']), 4)

const HOUND_DOWN: Rows = [
  '................',
  '................',
  '................',
  '....kkkkkkkk....',
  '..kkuuuuuuuukk..',
  '..kuuuuuuuuuuk..',
  '..kuuukkkkuuuk..',
  '.kuuukuuuukuuuk.',
  '.kuukuuuuuukuuk.',
  '.kuukuupPuukuuk.',
  '.kuk.kuPpuk.kuk.',
  '.kuk.kuPpuk.kuk.',
  '.kuk..kppk..kuk.',
  '.kuk...kk...kuk.',
  'kuuk........kuuk',
  'kkk..........kkk',
]
const houndDown0 = staticize(HOUND_DOWN, 5)
const houndDown1 = staticize(rowsAt(HOUND_DOWN, 12, [
  '.kuk..kppk..kuk.',
  '.kuk...kk..kuuk.',
  'kuuk.......kkk..',
  'kkk.............',
]), 6)

const HOUND_UP: Rows = [
  '................',
  '................',
  '......kkkk......',
  '.....kuuuuk.....',
  '....kuuuuuuk....',
  '..k.kuuuuuuk.k..',
  '.kuk.kuuuuk.kuk.',
  '.kuk.kuuuuk.kuk.',
  '.kuukuuuuuukuuk.',
  '..kuuuuuuuuuuk..',
  '..kuuuuuuuuuuk..',
  '...kuuukkuuuk...',
  '..kuuuk..kuuuk..',
  '..kuuk....kuuk..',
  '.kuuk......kuuk.',
  '.kkk........kkk.',
]
const houndUp0 = staticize(HOUND_UP, 7)
const houndUp1 = staticize(rowsAt(HOUND_UP, 12, [
  '..kuuuk..kuuuk..',
  '..kuuk...kuuk...',
  '..kuuk....kkk...',
  '..kkk...........',
]), 8)

// The lunge tell: the bud splits into five petals around a pink, toothed maw.
const houndOpen = staticize([
  '................',
  '................',
  '................',
  '....kkkkkkkk....',
  '..kkuuuuuuuukk..',
  '.kukkuuuuuukkuk.',
  'kuuk.kpPPpk.kuuk',
  'kuukkpmwwmpkkuuk',
  '.kuukpwkkwpkuuk.',
  'kuuukpwkkwpkuuuk',
  'kuukkpmwwmpkkuuk',
  '.kk.kkpPPpkk.kk.',
  '.kuk.kukkuk.kuk.',
  '.kuk..k..k..kuk.',
  'kuuk........kuuk',
  'kkk..........kkk',
], 9)

// ---------------------------------------------------------------------------
// Lab security drone — chrome shell, one red eye, twin rotors, a pink
// underside lamp. Frame 1: rotor blades turned, eye glint moved.
// ---------------------------------------------------------------------------

const drone0: Rows = [
  '................',
  'kkkkkk....kkkkkk',
  '..kgk......kgk..',
  '...kk.kkkk.kk...',
  '....kkWWwWkk....',
  '...kWWwWWWggk...',
  '..kWwWWWWWWggk..',
  '..kWWkkkkkkgGk..',
  '..kWkrwrrRkgGk..',
  '..kWkrrrrRkGGk..',
  '..kgWkkkkkkGGk..',
  '...kgggggGGGk...',
  '....kGGGGGGk....',
  '.....kkppkk.....',
  '......kppk......',
  '.......kk.......',
]
const drone1 = rowsAt(edit(drone0, [6, 8, 'r'], [7, 8, 'w']), 1, [
  '..kkk.....kkk...'.replace(/^/, ''),
  '.kkgkk...kkgkk..'.slice(0, 16),
])

// ---------------------------------------------------------------------------
// LLAMA (26×26) — very woolly, smug, in a pink neon lab harness with an
// "L" tag. Built from a fluffy wool body, legs and neck, then a hand-drawn
// head is stamped on top. (Its likeness for the book: it is drawn in `foes/oldBosses.ts`.)
// ---------------------------------------------------------------------------

const LLAMA_HEAD_DOWN: Rows = [
  '.kk......kk.',
  'kWmk....kmWk',
  'kWmkkkkkkmWk',
  '.kWwWwWWwWk.',
  'kWWWwWWwWWWk',
  'kWvvvWWvvvWk',
  'kWwkkWWwkkWk',
  'kWWWWggWWWWk',
  '.kWWggggWWk.',
  '..kgkggkgk..',
  '..kggkkkPk..',
  '...kkkkkk...',
]
const LLAMA_TAG: Rows = [
  '.kkkk.',
  'kyyyyk',
  'kypyyk',
  'kypyyk',
  'kyppyk',
  '.kkkk.',
]

function llama(): Rows {
  const S = 26
  const g = blank(S, S)
  const put = (x: number, y: number, ch: string) => { if (x >= 0 && x < S && y >= 0 && y < S) g[y]![x] = ch }
  const cx = 12.5
  const cy = 15.5
  const rx = 9
  const ry = 5
  // Fluffy wool body: an ellipse with a bumpy rim.
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      const a = Math.atan2(dy, dx)
      const bump = 0.13 * Math.sin(a * 9)
      if (dx * dx + dy * dy <= 1 + bump) put(x, y, 'W')
    }
  }
  // Legs: [x, top, bottom]; back legs end a row higher (further away).
  const legs: Array<[number, number, number]> = [[6, 19, 23], [9, 19, 24], [15, 19, 23], [18, 19, 23]]
  for (const [lx, top, bot] of legs) {
    for (let y = top; y <= bot; y++) {
      const ch = y <= top + 1 ? 'W' : y === bot ? 'G' : 'g'
      put(lx, y, ch); put(lx + 1, y, ch === 'g' ? 'G' : ch)
    }
  }
  // Neck.
  for (let y = 8; y <= 13; y++) for (let x = 9; x <= 16; x++) put(x, y, 'W')
  // Wool texture: curls in white, shade underneath and away from the light.
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (g[y]![x] !== 'W') continue
      const n = hash(x, y, 31)
      // Curls: short staggered dashes, two rows apart, a little jittered.
      const curl = y % 2 === 0 && (x + (y % 4 === 0 ? 0 : 2) + (n < 0.2 ? 1 : 0)) % 4 < 2
      const low = y > cy + ry * 0.35 && y < 19
      const far = x > cx + rx * 0.45
      if (low || far) g[y]![x] = curl ? 'W' : 'g'
      else g[y]![x] = curl ? 'w' : 'W'
    }
  }
  const out = outline(join(g)).map(r => r.split(''))
  // Harness: a strap round the neck base and one round the chest, tag between.
  for (let x = 8; x <= 17; x++) { out[13]![x] = x === 8 || x === 17 ? 'P' : 'p' }
  for (let x = 4; x <= 21; x++) if (out[17]![x] !== 'k' && out[17]![x] !== '.') out[17]![x] = x % 5 === 0 ? 'm' : 'p'
  stamp(out, LLAMA_TAG, 10, 14)
  stamp(out, LLAMA_HEAD_DOWN, 7, 0)
  return join(out)
}

export const FOES: Record<string, Rows> = {
  hound_down_0: houndDown0, hound_down_1: houndDown1,
  hound_up_0: houndUp0, hound_up_1: houndUp1,
  hound_side_0: houndSide0, hound_side_1: houndSide1,
  hound_open: houndOpen,
  drone_0: drone0, drone_1: drone1,
  llama_down_0: llama(),
}
