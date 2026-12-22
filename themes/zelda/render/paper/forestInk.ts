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
export const SHEETS = 5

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
  trunkD: 96,
  trunkM: 97,
  trunkL: 98,
  barkW: 99,
  barkS: 100,
  barkK: 101,
  tape: 102,
  tapeL: 103,
  hub: 104,
  hubD: 105,
  capM: 106,
  capC: 107,
  capA: 108,
  capD: 109,
  stem: 110,
  eye: 111,
  star: 112,
  ringL: 113,
  ringD: 114,
  sparkM: 115,
  sparkC: 116,
  sparkA: 117,
  wire: 118,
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
  ['#ffd6f4', '#ff5cc8', '#d02a98', '#7c2476', '#46225e'],
  ['#e2ffff', '#4ff2f4', '#1fa8c0', '#1a6686', '#1b4468'],
  ['#fff2c4', '#ffc24a', '#d9803a', '#8a4a48', '#4e3250'],
]

const COAST: ForestLook = {
  sheets: [
    ['#c9a99c', '#2c6478', '#1c4a5e', '#173c50', '#0f2438', '#3f8c94', '#0b1a2c'],
    ['#f1dfca', '#3f9c90', '#23716f', '#1c5c62', '#123c4c', '#5cc4aa', '#0e2c3e'],
    ['#d3b9ae', '#33788a', '#205a70', '#1b4a62', '#12304a', '#4a9aa4', '#0e243c'],
    ['#a08ca0', '#33508a', '#243c70', '#1e3162', '#141f46', '#4a68a8', '#101838'],
    ['#7a6a94', '#33366e', '#262858', '#20214c', '#161638', '#454a8a', '#12122e'],
  ],
  lamps: LAMPS,
  leaves: [
    ['#0a2430', '#13444e', '#1f6a66', '#2f9080', '#74e0bc', '#ff4fae'],
    ['#12143a', '#222a60', '#334688', '#4a66b4', '#9cb6ff', '#ff5cc8'],
    ['#081e30', '#11384c', '#19525e', '#267070', '#5cc0a8', '#e0489c'],
    ['#123642', '#26706c', '#3f9c84', '#74cc98', '#d0f8b8', '#ffd070'],
    ['#2c0f34', '#5c1f58', '#98307c', '#d0509a', '#ffb0d0', '#ffd070'],
    ['#0a2430', '#164a52', '#257468', '#46a488', '#a4ecc0', '#ff5cc8'],
  ],
  trunk: ['#24142c', '#4a2a48', '#7a4a60'],
  phosphor: ['#2ff3ff', '#5cf8e0', '#3fb4ff', '#6a7cff', '#a05cff'],
  lit: 0.42,
  hues: [0.5, 0.36, 0.14],
  trees: { round: 0.36, moon: 0.13, spruce: 0.2, birch: 0.14, flame: 0.12, bare: 0, ember: 0.04, reel: 0.012 },
}

const WILD: ForestLook = {
  ...COAST,
  sheets: [
    ['#b89aa4', '#3a4678', '#28335e', '#212a52', '#151a38', '#5668a0', '#10122c'],
    ['#e6cfc8', '#4a5ca0', '#334480', '#2a386e', '#1a234c', '#6e86cc', '#141a3c'],
    ['#bfa4b0', '#54488e', '#3c3270', '#322a62', '#1f1a44', '#7462b0', '#181436'],
    ['#8e7a9c', '#4a3478', '#34245c', '#2b1e50', '#1b1338', '#644a98', '#150e2c'],
    ['#66568a', '#33245a', '#251a46', '#1f153c', '#140d2a', '#46357a', '#0f0a22'],
  ],
  leaves: [
    ['#12143a', '#20285c', '#303f80', '#4660aa', '#94acfa', '#ff5cc8'],
    ['#1c1038', '#34205e', '#4e3488', '#7050b4', '#b89cf4', '#ff5cc8'],
    ['#0a1a34', '#132e50', '#1c4666', '#2a647c', '#64b4bc', '#d8489c'],
    ['#1c2c50', '#36567c', '#5484a0', '#88b8bc', '#dcfce8', '#8ff6ff'],
    ['#2c0f3c', '#561f62', '#8a3090', '#bc54b4', '#f8b0e4', '#ffd070'],
    ['#12143a', '#243462', '#365484', '#5480ac', '#a4d4f0', '#ff5cc8'],
  ],
  trunk: ['#1c1230', '#3c2a54', '#66507c'],
  phosphor: ['#4ad8ff', '#6af0ff', '#5a94ff', '#8a68ff', '#c04cff'],
  lit: 0.4,
  hues: [0.44, 0.42, 0.14],
  trees: { round: 0.1, moon: 0.3, spruce: 0.3, birch: 0.1, flame: 0.05, bare: 0.12, ember: 0.02, reel: 0.012 },
}

/** The Paperwood: the same wood in warmer stock, cardboard and manila under dusk; more white rims, more birch. */
const PAPER: ForestLook = {
  ...COAST,
  sheets: [
    ['#d8c0a8', '#7a5c7c', '#5a4468', '#4a385c', '#2c2142', '#9a7a94', '#22193a'],
    ['#fbf0da', '#5c94a0', '#3c6f86', '#325c76', '#1f3c58', '#86c0bc', '#182c48'],
    ['#e6d2be', '#5a6ca4', '#404f86', '#354274', '#212a54', '#8294c4', '#1a2046'],
    ['#b8a2ac', '#6a4c92', '#4e3674', '#412c66', '#291b48', '#8a68b0', '#20143c'],
    ['#8a769c', '#4a2f6c', '#372254', '#2e1c4a', '#1d1134', '#624688', '#170d2a'],
  ],
  phosphor: ['#ffb45c', '#5cf8e0', '#4ac0ff', '#8a7cff', '#d05cff'],
  lit: 0.46,
  hues: [0.36, 0.3, 0.34],
  trees: { round: 0.24, moon: 0.14, spruce: 0.18, birch: 0.24, flame: 0.12, bare: 0.02, ember: 0.05, reel: 0.03 },
}

/** The Understory: lit from behind. Nearly black card, and most of the gaps burning. */
const UNDERSTORY: ForestLook = {
  ...WILD,
  sheets: [
    ['#8e7a90', '#2a2450', '#1c183c', '#171332', '#0e0b22', '#443c74', '#0a0818'],
    ['#b89aa8', '#352c62', '#241e4a', '#1e183e', '#120e2a', '#54488a', '#0d0a20'],
    ['#927a9c', '#33245a', '#231842', '#1c1338', '#110b26', '#4e3a80', '#0c081c'],
    ['#6c5a88', '#2a1c4c', '#1d1338', '#170f2e', '#0e0820', '#42306c', '#0a0618'],
    ['#50447a', '#22163e', '#180f2e', '#130b26', '#0b061a', '#36265a', '#080412'],
  ],
  lit: 0.72,
  hues: [0.4, 0.34, 0.26],
  trees: { round: 0, moon: 0.22, spruce: 0.18, birch: 0.16, flame: 0, bare: 0.4, ember: 0.02, reel: 0.05 },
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
const PENCIL: Rgb = [92, 90, 108]
const PENCIL_FAINT: Rgb = [178, 174, 180]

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
    const dusk = mix(mix(INDIGO_D, INDIGO_L, Math.min(1, lum(c) * 1.15)), c, 0.16)
    put(1, n, burn ? mix(dusk, burn, 0.5) : light > 0.3 ? c : dusk)
    put(2, n, white)
    put(3, n, mix(BLACK, c, light))
    put(4, n, burn ? mix(BLACK, burn, 0.62) : mix(BLACK, c, Math.min(1, light * 1.1)))
  }

  look.sheets.forEach((s, i) => {
    const card: Rgb = [244 - i * 3, 240 - i * 3, 232 - i * 2]
    const burn = rgb(look.phosphor[i]!)
    ink(sheetInk(i, Sheet.Edge), s[0], 0, i < 2 ? PENCIL : mix(PENCIL, PENCIL_FAINT, 0.4), burn)
    ink(sheetInk(i, Sheet.Lit), s[1], 0, card, null)
    ink(sheetInk(i, Sheet.Body), s[2], 0, card, null)
    ink(sheetInk(i, Sheet.Deep), s[3], 0, card, null)
    ink(sheetInk(i, Sheet.Shade), s[4], 0, mix(card, [150, 144, 164], 0.55), null)
    ink(sheetInk(i, Sheet.Mark), s[5], 0, PENCIL_FAINT, null)
    ink(sheetInk(i, Sheet.Dark), s[6], 0, mix(card, [120, 114, 140], 0.7), null)
  })
  look.lamps.forEach((l, h) => {
    const light = [1, 0.9, 0.62, 0.4, 0.2]
    const blank: Rgb[] = [[214, 208, 214], [214, 208, 214], [222, 216, 218], [232, 226, 222], [240, 234, 226]]
    l.forEach((hex, k) => ink(glowInk(h, k), hex, light[k]!, blank[k]!, null))
  })
  look.leaves.forEach((l, f) => {
    const card: Rgb = [246, 242, 234]
    ink(leafInk(f, LeafTone.Line), l[0], 0, PENCIL, null)
    ink(leafInk(f, LeafTone.Dark), l[1], 0, mix(card, [170, 164, 180], 0.3), null)
    ink(leafInk(f, LeafTone.Mid), l[2], 0, mix(card, [170, 164, 180], 0.12), null)
    ink(leafInk(f, LeafTone.Light), l[3], 0, card, null)
    ink(leafInk(f, LeafTone.High), l[4], 0.06, PENCIL_FAINT, null)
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
