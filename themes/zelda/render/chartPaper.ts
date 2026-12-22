/**
 * The Paperwood on the chart (`worldMap.ts`: the corner's window and the MAP page). Its ground is laid out as a cassette
 * lies (docs/worlds/paperwood.md), and here it is drawn in a cassette's materials instead of a wood's: smoked plastic
 * where the crowns are, a paper label with pencil on it, two reels, glass, a brown tape with a pale leader at either
 * end, screws. The tiles say what is where; the geometry only says which part a tile belongs to. The game never says a
 * word about it.
 *
 * Pure. One ink a tile.
 */
import type { TileChar } from '../types'

/** A map drawn in materials of its own. */
export interface ChartArt {
  /** The ink of a seen tile, or null to leave it to the look's table. `kind`: what `worldMap.ts` takes the tile for. `done`: the land's story is over. */
  ink(x: number, y: number, kind: string, tile: TileChar, o: { iso: boolean; done: boolean; at(x: number, y: number): string | null }): string | null
  /** The grain of the fog: true for its lighter ink. */
  grain(x: number, y: number): boolean
  /** The flag after which `done` holds. */
  done: string
  /** Where an area's pin stands, by the area's name, clear of what there is to see. */
  pins: Readonly<Record<string, readonly [number, number]>>
}

const [W, H] = [96, 60]
/** The shell's moulded rim, what lies outside it, and a hole through it. (Its plastic, the tape and the glass are the look's own table, `CHART_INKS.paper`.) */
const RIM = '#66568e'
const OUT = '#0b0616'
const HOLE = '#08050f'
/** The label: dusk on cream paper, its ruling, its two printed stripes, the pencil, and where a rubber has been. */
const PAPER = '#c4ae96'
const PAPER2 = '#bba38c'
const RULE = '#957f86'
const STRIPE = ['#d8683c', '#a83a68'] as const
const PENCIL = '#2a1d4a'
const RUBBED = '#d6c6ae'
/** The reels: pale plastic hubs with dark teeth, tape wound round them in turns. */
const HUB = '#a99cc4'
const HUB2 = '#9f91bc'
const TOOTH = '#3a2f5e'
const WOUND = ['#3c2226', '#4b2c2a'] as const
/** The light along the tape, on Side B. */
const LIT = '#e08a4c'
const LEADER = '#b9a6b4'
const METAL = '#a89fc0'
const GLARE = '#26418a'

const REELS = [
  { x: 26, y: 29.6, hub: 8.4, r: 10.4 },
  { x: 69.6, y: 30.2, hub: 6.6, r: 12.6 },
] as const

/** One of a hub's six teeth: straight up and down, and the four between. */
const tooth = (dx: number, dy: number) => [[0, 1], [0.866, 0.5], [0.866, -0.5]].some(([a, b]) => Math.abs(dx * b! - dy * a!) < 1)

/** A hand's capitals, four wide, by one who presses hard. */
const HAND: Readonly<Record<string, string>> = {
  D: '###.|#..#|#..#|#..#|#..#|#..#|###.', O: '.##.|#..#|#..#|#..#|#..#|#..#|.##.', N: '#..#|##.#|##.#|#.##|#.##|#..#|#..#', T: '###|.#.|.#.|.#.|.#.|.#.|.#.',
  E: '####|#...|#...|###.|#...|#...|####', R: '###.|#..#|#..#|###.|#.#.|#..#|#..#', A: '.##.|#..#|#..#|####|#..#|#..#|#..#', S: '.###|#...|#...|.##.|...#|...#|###.', ' ': '.|.|.|.|.|.|.',
}
/** The pencil on the label: row by row, `#` where it wrote. */
const written = (text: string) => Array.from({ length: 7 }, (_, j) => [...text].map(ch => HAND[ch]!.split('|')[j]).join('.'))
const LINE = { x: 12, y: 8 }
const DO_NOT = /* @__PURE__ */ written('DO NOT ')
const ERASE = /* @__PURE__ */ written('ERASE')

function label(x: number, y: number, tile: TileChar, done: boolean): string {
  if (y >= 16) return STRIPE[y - 16]!
  const [i, j] = [x - LINE.x, y - LINE.y]
  if (j >= 0 && j < 7 && i >= 0) {
    if (DO_NOT[j]![i] === '#') return PENCIL
    const k = i - DO_NOT[0]!.length - 1
    if (done && ERASE[j]![k] === '#') return PENCIL
    // (What was rubbed out: the ruling gone with it, in strokes.)
    if (!done && k >= 0 && k < ERASE[0]!.length - (j % 3) && j > 0 && j < 6) return RUBBED
  }
  return tile === ':' ? RULE : (x * 7 + y * 3) % 11 === 0 ? PAPER2 : PAPER
}

export const PAPER_CHART: ChartArt = {
  done: 'pw.done',
  pins: {
    'THE LABEL': [67, 11], 'THE BINDERY': [12, 27], 'THE WINDOW': [47, 41], 'THE TAKE-UP REEL': [87, 28],
    'THE RUN-OUT': [15, 49], 'THE HEADS': [27, 50], 'THE LEADER': [80, 50],
  },
  // Paper nobody has written on yet: ruled, and that is all.
  grain: (x, y) => y % 4 === 1 && (x * 5 + y * 3) % 23 !== 0,
  ink(x, y, kind, tile, { iso, done, at }) {
    // The shell's own shape: corners cut, a rim moulded round it.
    const ex = Math.min(x, W - 1 - x)
    const ey = Math.min(y, H - 1 - y)
    if (ex + ey < 3) return OUT
    const plain = kind === 'tree' || kind === 'ground' || kind === 'low' || kind === 'bush'
    if ((ex === 0 || ey === 0 || ex + ey === 3) && kind === 'tree') return RIM
    // The tabs over the label: one broken out, one whole.
    if (y >= 1 && y <= 3 && plain && kind !== 'tree') return x < W / 2 ? HOLE : RIM
    // Screws and irons; a lone rail of stones is no part of the machine.
    if (tile === 'Z' && at(x, y - 1) !== 'Z' && at(x, y + 1) !== 'Z') return null
    if (tile === 'Z') return at(x - 1, y) === 'Z' && at(x + 1, y) === 'Z' && at(x, y - 1) === 'Z' && at(x, y + 1) === 'Z' ? OUT : METAL
    if (y >= 6 && y <= 17 && kind !== 'tree') return kind === 'wall' ? PENCIL : kind === 'road' || plain ? label(x, y, tile, done) : null
    if (kind === 'road') {
      // (The last yards at either end are leader.)
      if (y >= 55) return LEADER
      return iso && at(x, y - 1) !== ',' ? LIT : null
    }
    for (const r of REELS) {
      const d = Math.hypot(x + 0.5 - r.x, y + 0.5 - r.y)
      if (d > r.r || !plain) continue
      // (The crowns that stand in the glade are the teeth, a step longer here so that all six are seen.)
      if (d <= r.hub) return kind === 'tree' || (d > r.hub - 3 && tooth(x + 0.5 - r.x, y + 0.5 - r.y)) ? TOOTH : kind === 'low' ? HUB2 : HUB
      if (kind === 'tree') return WOUND[Math.floor(d) & 1]!
    }
    // A pane has light lying on it.
    if (kind === 'water') {
      const g = x + y
      return (g === 71 || g === 72 || g === 75) && at(x - 1, y) === '~' && at(x + 1, y) === '~' && at(x, y - 1) === '~' && at(x, y + 1) === '~' ? GLARE : null
    }
    // Four tick marks under the pane.
    if (y === 36 && plain && kind !== 'tree' && x > 40 && x < 53 && (x - 42) % 3 === 0) return PAPER
    return null
  },
}
