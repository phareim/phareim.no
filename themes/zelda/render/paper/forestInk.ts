/**
 * The forest's inks: every colour the paper woods (`forest.ts`) are printed in, as one table a look.
 *
 * The art of the wood (its sheets, its trees) is drawn once in ink NUMBERS, one byte a pixel, and a small palette
 * texture says what each number looks like: on Side A, on Side B under the phosphor tube, and where the sheet has not
 * been printed yet (white card, pencil lines). So a new look is a row in `LOOKS` and nothing else, turning the tape
 * is a mix of two palette rows, and "unprinted" can be said per tile without drawing anything twice.
 *
 * Pure: no Three.js, no canvas.
 */

/** Sheets of the lightbox, from the leaf litter on the ground (0) to the highest crowns. */
export const SHEETS = 6

/** The tones of one sheet. */
export const SHEET_TONES = 7
export enum Sheet { Edge, Lit, Body, Deep, Shade, Mark, Dark }

/** The lamps in the gaps: magenta, cyan, amber. */
export const HUES = 3
/** Steps of a lamp, from the tube itself to its last trace on the card. */
export const GLOW_STEPS = 5

/** The leaf papers the trees are cut from. */
export const LEAVES = 6
export const LEAF_TONES = 6
export enum Leaf { Round, Moon, Spruce, Birch, Ember, Low }
export enum LeafTone { Line, Dark, Mid, Light, High, Rim }

export const INK = {
  none: 0,
  /** The scissor-cut rim of a card, and the same rim turned away from the light. */
  cut: 1,
  cutShade: 2,
  /** The rim of a card lying on another card: quieter, so a tree is one thing and not three. */
  ply: 3,
  plyShade: 4,
  sheet: 8,
  glow: 8 + SHEETS * SHEET_TONES,
  leaf: 8 + SHEETS * SHEET_TONES + HUES * GLOW_STEPS,
  trunkD: 104,
  trunkM: 105,
  trunkL: 106,
  barkW: 107,
  barkS: 108,
  barkK: 109,
  tape: 110,
  tapeL: 111,
  hub: 112,
  hubD: 113,
  capM: 114,
  capC: 115,
  capA: 116,
  capD: 117,
  stem: 118,
  eye: 119,
  star: 120,
  ringL: 121,
  ringD: 122,
  sparkM: 123,
  sparkC: 124,
  sparkA: 125,
  wire: 126,
} as const
export const INKS = 128

export const sheetInk = (sheet: number, tone: Sheet): number => INK.sheet + sheet * SHEET_TONES + tone
export const glowInk = (hue: number, step: number): number => INK.glow + hue * GLOW_STEPS + Math.max(0, Math.min(GLOW_STEPS - 1, step))
export const leafInk = (leaf: Leaf, tone: LeafTone): number => INK.leaf + leaf * LEAF_TONES + tone

/** One sheet's paper: rim, the step inside the rim, the sheet, further in, under a higher sheet, leaf marks, darkest. */
type SheetPaper = readonly [edge: string, lit: string, body: string, deep: string, shade: string, mark: string, dark: string]
/** One leaf paper: its line, three plies from the back to the front, the catch-light, the neon rim. */
type LeafPaper = readonly [line: string, dark: string, mid: string, light: string, high: string, rim: string]
type Lamp = readonly [string, string, string, string, string]

export interface ForestLook {
  sheets: readonly SheetPaper[]
  lamps: readonly Lamp[]
  leaves: readonly LeafPaper[]
  trunk: readonly [string, string, string]
  /** Side B: what the sheets' cut rims burn in, the lowest sheet first. */
  phosphor: readonly string[]
  /** How often a gap is lit, 0..1, and how the three lamps share the lit ones. */
  lit: number
  hues: readonly [number, number, number]
  /** How often an edge tile takes each kind of tree (`forestTrees.ts`). */
  trees: Readonly<Record<TreeKind, number>>
}

export type TreeKind = 'round' | 'moon' | 'spruce' | 'birch' | 'flame' | 'bare' | 'ember' | 'reel'

const LAMPS: readonly Lamp[] = [
  ['#ff9ade', '#ff49b8', '#c62a94', '#7e2476', '#4c2260'],
  ['#8cf8f8', '#2fdce8', '#1c9cb8', '#1a6686', '#1c466a'],
  ['#ffdc8a', '#ffae40', '#cf7838', '#8a4a48', '#523450'],
]

const COAST: ForestLook = {
  sheets: [
    ['#c9a99c', '#5c4266', '#45304e', '#3a2844', '#1c1532', '#86506c', '#140f26'],
    ['#f6e6d0', '#4fb488', '#2a7e66', '#1c5a4c', '#15463e', '#6ccc98', '#0f3030'],
    ['#dcc2b4', '#37928a', '#1d6260', '#164a4c', '#103a40', '#4cae9c', '#0c2a32'],
    ['#b49cac', '#2f7484', '#1a4c62', '#153f54', '#0e2a40', '#4490a0', '#0b1e30'],
    ['#8c7a9e', '#465c94', '#283c68', '#213258', '#141f3c', '#5874ac', '#0f1730'],
    ['#6e6094', '#50407e', '#312752', '#292046', '#191330', '#60508e', '#120d26'],
  ],
  lamps: LAMPS,
  leaves: [
    ['#0a2430', '#13444e', '#1f6a66', '#2f9080', '#74e0bc', '#ff4fae'],
    ['#12143a', '#222a60', '#334688', '#4a66b4', '#9cb6ff', '#ff5cc8'],
    ['#0c2c40', '#14485a', '#1c6268', '#2e8a7c', '#72d4b4', '#ff4fae'],
    ['#103440', '#1c6e64', '#2c9878', '#52c48c', '#92eeb0', '#ffd070'],
    ['#2c0f34', '#5c1f58', '#98307c', '#d0509a', '#ffb0d0', '#ffd070'],
    ['#0a2430', '#164a52', '#257468', '#46a488', '#a4ecc0', '#ff5cc8'],
  ],
  trunk: ['#2e1a30', '#6e4652', '#b08074'],
  phosphor: ['#2ff3ff', '#5cf8e0', '#3fc4ff', '#4f8cff', '#7a68ff', '#a05cff'],
  lit: 0.36,
  hues: [0.5, 0.36, 0.14],
  trees: { round: 0.36, moon: 0.13, spruce: 0.2, birch: 0.14, flame: 0.12, bare: 0, ember: 0.025, reel: 0.004 },
}

const WILD: ForestLook = {
  ...COAST,
  sheets: [
    ['#b89aa4', '#544066', '#3c2c50', '#322544', '#1a152e', '#6e5480', '#120e22'],
    ['#ecd6d0', '#9474bc', '#5c4a8c', '#443470', '#2e2254', '#be8cc8', '#2a183e'],
    ['#c8acb8', '#7a5aac', '#513a7e', '#3c2862', '#2b1e4a', '#9274c0', '#1d1436'],
    ['#a08cac', '#584a9c', '#392e6c', '#2e245c', '#1e1842', '#6c5eb0', '#141030'],
    ['#7e6c98', '#523878', '#362454', '#2d1d48', '#1e1332', '#664a90', '#150d26'],
    ['#62528a', '#402c62', '#291b42', '#22163a', '#160e28', '#523a7a', '#0f0920'],
  ],
  leaves: [
    ['#12143a', '#20285c', '#303f80', '#4660aa', '#94acfa', '#ff5cc8'],
    ['#1c1038', '#34205e', '#4e3488', '#7050b4', '#b89cf4', '#ff5cc8'],
    ['#10264a', '#1a3e66', '#265a7c', '#387e94', '#7accd0', '#ff5cc8'],
    ['#182a4c', '#26546e', '#30809a', '#4cacb4', '#8ce6dc', '#8ff6ff'],
    ['#2c0f3c', '#561f62', '#8a3090', '#bc54b4', '#f8b0e4', '#ffd070'],
    ['#12143a', '#22305a', '#304874', '#44669a', '#7aa4d0', '#ff5cc8'],
  ],
  trunk: ['#281a3a', '#5e466c', '#9c86a8'],
  phosphor: ['#4ad8ff', '#6af0ff', '#58a8ff', '#6c7cff', '#9a5cff', '#c04cff'],
  lit: 0.4,
  hues: [0.44, 0.42, 0.14],
  trees: { round: 0.1, moon: 0.3, spruce: 0.3, birch: 0.1, flame: 0.05, bare: 0.12, ember: 0.015, reel: 0.005 },
}

/** The Paperwood: the same wood in warmer stock, cardboard and manila under dusk; more white rims, more birch. */
const PAPER: ForestLook = {
  ...COAST,
  sheets: [
    ['#e0c8ae', '#94684e', '#6c4a4c', '#5c3e46', '#3c2838', '#c08a5c', '#2a1c2c'],
    ['#fff4de', '#7cbc9a', '#4c8e74', '#407c68', '#29584e', '#9cd8b0', '#1c4040'],
    ['#eedac4', '#5c9c98', '#3a726e', '#306260', '#1f464a', '#7cbcae', '#17323a'],
    ['#c4aeb4', '#687e94', '#485c74', '#3d4e66', '#28344a', '#809cac', '#1b2436'],
    ['#9e88a6', '#7a649a', '#524674', '#463a66', '#2f2648', '#9080b0', '#201a34'],
    ['#7e6a98', '#604480', '#402c5a', '#36244e', '#241736', '#785a98', '#190f28'],
  ],
  phosphor: ['#ffb45c', '#5cf8e0', '#4ac0ff', '#6c8cff', '#a06cff', '#d05cff'],
  lit: 0.46,
  hues: [0.36, 0.3, 0.34],
  trees: { round: 0.24, moon: 0.14, spruce: 0.18, birch: 0.24, flame: 0.12, bare: 0.02, ember: 0.04, reel: 0.012 },
}

/** The Understory: lit from behind. Nearly black card, and most of the gaps burning. */
const UNDERSTORY: ForestLook = {
  ...WILD,
  sheets: [
    ['#8e7a90', '#2e2854', '#1f1b40', '#191535', '#0f0c24', '#4a427c', '#0a0818'],
    ['#c4a4ae', '#3e3872', '#2a2454', '#231e47', '#15112e', '#5e5494', '#0f0c22'],
    ['#9e84a4', '#3e2c6a', '#2a1d4c', '#221740', '#150e2a', '#58448a', '#0e091e'],
    ['#7a6694', '#34225c', '#221640', '#1b1136', '#110a24', '#4a367a', '#0c0618'],
    ['#5e5084', '#2a1a4c', '#1b1036', '#160c2c', '#0d071c', '#3e2c66', '#090413'],
    ['#4a3f72', '#22143e', '#160c2a', '#110922', '#0a0516', '#322254', '#070310'],
  ],
  lit: 0.72,
  hues: [0.4, 0.34, 0.26],
  trees: { round: 0, moon: 0.22, spruce: 0.18, birch: 0.16, flame: 0, bare: 0.4, ember: 0.02, reel: 0.02 },
}

/** Every look a wood can be printed in. A map whose `look` has no row here is printed as the coast is. */
export const LOOKS: Readonly<Record<string, ForestLook>> = { coast: COAST, wild: WILD, paper: PAPER, understory: UNDERSTORY }

export const forestLook = (look: string | undefined): ForestLook => (look && LOOKS[look]) || COAST

/** What is the same in every look: rims, bark, tape, caps, small lights. `[ink, side A, how much of it is light]`. */
const COMMON: ReadonlyArray<readonly [ink: number, color: string, light: number]> = [
  [INK.cut, '#f6efe2', 0],
  [INK.cutShade, '#b59a96', 0],
  [INK.ply, '#b9b4a8', 0],
  [INK.plyShade, '#3a3450', 0],
  [INK.barkW, '#efe6dc', 0],
  [INK.barkS, '#a89cb4', 0],
  [INK.barkK, '#2c2038', 0],
  [INK.tape, '#2a1a20', 0],
  [INK.tapeL, '#7a5a68', 0],
  [INK.hub, '#f4ead8', 0],
  [INK.hubD, '#8a7a94', 0],
  [INK.capM, '#ff5cc8', 0.8],
  [INK.capC, '#4ff2f4', 0.8],
  [INK.capA, '#ffc24a', 0.8],
  [INK.capD, '#7c2476', 0.25],
  [INK.stem, '#d8c8c4', 0.1],
  [INK.eye, '#ffd23f', 1],
  [INK.star, '#8fb0e0', 0.35],
  [INK.ringL, '#c8a088', 0],
  [INK.ringD, '#7c5464', 0],
  [INK.sparkM, '#ff5cc8', 0.9],
  [INK.sparkC, '#6ff6ff', 0.9],
  [INK.sparkA, '#ffd070', 0.9],
  [INK.wire, '#1c1228', 0],
]

/**
 * The stage's light at dusk takes about half of a colour, most of it from the greens, so sheets and leaves are printed
 * this much stronger than the tables say.
 */
const PRINT: Rgb = [1.12, 1.34, 1.3]

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const lum = (c: Rgb): number => (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) / 255

/** The palette texture's rows: Side A, Side B, unprinted, and the light the ink itself gives on either side. */
export const PALETTE_ROWS = 5

const INDIGO_D: Rgb = [14, 10, 44]
const INDIGO_L: Rgb = [92, 104, 214]
const PENCIL: Rgb = [70, 66, 92]
const PENCIL_FAINT: Rgb = [170, 166, 182]

/** `INKS × PALETTE_ROWS` RGBA bytes for one look. */
export function forestPalette(look: ForestLook): Uint8Array {
  const out = new Uint8Array(INKS * PALETTE_ROWS * 4)
  const put = (row: number, ink: number, c: Rgb) => {
    const o = (row * INKS + ink) * 4
    out[o] = Math.round(c[0])
    out[o + 1] = Math.round(c[1])
    out[o + 2] = Math.round(c[2])
    out[o + 3] = 255
  }
  const BLACK: Rgb = [0, 0, 0]
  /** `light`: how much the ink glows by itself; `white`: what it is before printing; `burn`: its phosphor on Side B. */
  const ink = (n: number, hex: string, light: number, white: Rgb, burn: Rgb | null) => {
    const c = rgb(hex)
    put(0, n, c)
    // Under the tube the card goes to indigo by how bright it was; what glows keeps its hue.
    const dusk = mix(mix(INDIGO_D, INDIGO_L, Math.min(1, lum(c) ** 0.8 * 1.35)), c, 0.18)
    put(1, n, burn ? mix(dusk, burn, 0.5) : light > 0.3 ? c : dusk)
    put(2, n, white)
    put(3, n, mix(BLACK, c, light))
    put(4, n, burn ? mix(BLACK, burn, 0.62) : mix(BLACK, c, Math.min(1, light * 1.1)))
  }

  const strong = (hex: string): string => '#' + rgb(hex).map((c, i) => Math.min(255, Math.round(c * PRINT[i]!)).toString(16).padStart(2, '0')).join('')

  look.sheets.forEach((s, i) => {
    const card: Rgb = [244 - i * 3, 240 - i * 3, 232 - i * 2]
    const burn = rgb(look.phosphor[i]!)
    // The litter lies in the shade of it all and stays the plum it is.
    const warm = i === 0 ? (hex: string) => hex : strong
    ink(sheetInk(i, Sheet.Edge), s[0], 0, i < 2 ? PENCIL : mix(PENCIL, PENCIL_FAINT, 0.4), burn)
    ink(sheetInk(i, Sheet.Lit), warm(s[1]), 0, card, null)
    ink(sheetInk(i, Sheet.Body), warm(s[2]), 0, card, null)
    ink(sheetInk(i, Sheet.Deep), warm(s[3]), 0, i ? PENCIL_FAINT : card, null)
    ink(sheetInk(i, Sheet.Shade), s[4], 0, mix(card, [150, 144, 164], 0.55), null)
    ink(sheetInk(i, Sheet.Mark), strong(s[5]), 0, PENCIL_FAINT, null)
    ink(sheetInk(i, Sheet.Dark), s[6], 0, mix(card, [120, 114, 140], 0.7), null)
  })
  look.lamps.forEach((l, h) => {
    const light = [1, 0.85, 0.58, 0.34, 0.16]
    const blank: Rgb[] = [[214, 208, 214], [214, 208, 214], [222, 216, 218], [232, 226, 222], [240, 234, 226]]
    l.forEach((hex, k) => ink(glowInk(h, k), hex, light[k]!, blank[k]!, null))
  })
  look.leaves.forEach((l, f) => {
    const card: Rgb = [246, 242, 234]
    ink(leafInk(f, LeafTone.Line), l[0], 0, PENCIL, null)
    ink(leafInk(f, LeafTone.Dark), strong(l[1]), 0, mix(PENCIL_FAINT, PENCIL, 0.25), null)
    ink(leafInk(f, LeafTone.Mid), strong(l[2]), 0, mix(card, [170, 164, 180], 0.12), null)
    ink(leafInk(f, LeafTone.Light), strong(l[3]), 0, card, null)
    ink(leafInk(f, LeafTone.High), strong(l[4]), 0.06, card, null)
    ink(leafInk(f, LeafTone.Rim), l[5], 0.55, PENCIL_FAINT, null)
  })
  const [td, tm, tl] = look.trunk
  ink(INK.trunkD, td, 0, PENCIL, null)
  ink(INK.trunkM, tm, 0, [236, 230, 222], null)
  ink(INK.trunkL, tl, 0, [248, 244, 236], null)
  for (const [n, hex, light] of COMMON) {
    const c = rgb(hex)
    const dark = lum(c) < 0.3
    const rim = n === INK.cut || n === INK.ply
    ink(n, hex, light, rim || dark ? PENCIL : n === INK.cutShade ? [200, 194, 196] : light > 0.3 ? PENCIL_FAINT : [246, 242, 234],
      n === INK.cut ? rgb(look.phosphor[1]!) : n === INK.ply ? mix(BLACK, rgb(look.phosphor[2]!), 0.6) : null)
  }
  return out
}
