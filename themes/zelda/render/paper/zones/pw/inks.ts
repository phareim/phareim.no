/**
 * The Paperwood's own inks: what its ground, its landmarks and the Bindery are printed in (`ground.ts`, `cards.ts`),
 * one byte a pixel, as the woods round them are (`../../forestInk.ts`). One palette says what each number looks like
 * now (Side A), then (Side B, under the tube), and before anything was printed on the card.
 *
 * Some inks run: the light along the tape, the static in the hole, the needles of a meter. Nothing is redrawn for
 * that: the palette's own colours are passed round, as an 8-bit machine did it (`RUNS`, `turnInks`).
 *
 * Pure: no Three.js, no canvas.
 */

type Rgb = [number, number, number]
interface Ink {
  /** Side A. */
  a: string
  /** How much of it is its own light, 0 to 1. */
  glow?: number
  /** Side B, when it is not simply the dusk of `a`; '' is clear (a hole one looks through). */
  b?: string
  glowB?: number
  /** Before printing: bare card, a pencil line, a faint one, or a colour. */
  bare?: 'card' | 'line' | 'faint' | 'shade' | string
}

const card = (a: string, more: Partial<Ink> = {}): Ink => ({ a, bare: 'card', ...more })
const line = (a: string, more: Partial<Ink> = {}): Ink => ({ a, bare: 'line', ...more })
const faint = (a: string, more: Partial<Ink> = {}): Ink => ({ a, bare: 'faint', ...more })
const shade = (a: string, more: Partial<Ink> = {}): Ink => ({ a, bare: 'shade', ...more })
const lamp = (a: string, glow: number, b = a, glowB = glow): Ink => ({ a, glow, b, glowB, bare: 'faint' })
const many = <K extends string>(name: K, n: number, of: (i: number) => Ink) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, of(i)])) as Record<`${K}${number}`, Ink>

/** The tape's running light: twelve steps, a comet of four. */
const COMET = ['#ffe6b0', '#e0a066', '#a86a48', '#7c4a38']
const COMET_B = ['#f4ffff', '#58f4ff', '#22a8d8', '#1a5a9c']
/** Static, dark to light (a pane or a tube with nothing on it). */
const HISS = ['#0c0a18', '#1c1634', '#120f24', '#352b4c', '#18132c', '#5a4c70', '#141026', '#86789a']
const HISS_B = ['#030410', '#0a1630', '#060c1e', '#164a70', '#081226', '#2488b0', '#060e20', '#7cd8f0']

const EMBER = ['#160e1c', '#1e1018', '#160e1c', '#5a1420', '#d8402c', '#ffc45c', '#ff7a3c', '#7a1c28']
const EMBER_B = ['#04040e', '#0a0618', '#04040e', '#3c0c48', '#c02090', '#ffd0f4', '#ff4ab8', '#4c1060']

const TABLE = {
  none: card('#000000'),
  // ---- The clearings: sheets of paper, the lowest nearest the wood.
  g0: card('#4a3448'), g0d: card('#402c40'), g0s: shade('#2c1e32'), g0m: faint('#6e4a56'),
  g1: card('#7a4c4a', { b: '#17143e' }), g1d: card('#6c4246', { b: '#131038' }), g1s: shade('#4a2e3a', { b: '#0a0820' }), g1m: faint('#a86a58', { b: '#38348c' }), g1e: line('#e8c4a0', { b: '#c86a3c', glowB: 0.55 }),
  g2: card('#a4714f', { b: '#1c1a4a' }), g2d: card('#94644a', { b: '#181642' }), g2s: shade('#68443e', { b: '#0d0b28' }), g2m: faint('#cc9464', { b: '#4844a4' }), g2e: line('#f8e0bc', { b: '#2f9cb0', glowB: 0.5 }),
  g3: card('#c49a68', { b: '#232258' }), g3d: card('#b48a5e', { b: '#1e1d50' }), g3s: shade('#80584a', { b: '#100e30' }), g3m: faint('#e8c088', { b: '#5c58bc' }), g3e: line('#fff0d4', { b: '#4a7ae0', glowB: 0.45 }),
  // Little printed things on them.
  leafT: faint('#4c9a84', { b: '#2c6c98' }), leafM: faint('#c44a86', { b: '#7a3cc0' }), leafA: faint('#f0a04a', { b: '#a05c50' }), chad: card('#f4e8d4', { b: '#8c94e0' }), chadS: shade('#6c4840', { b: '#0b0a26' }), regK: line('#3a2438', { b: '#54c8e0', glowB: 0.3 }),
  // ---- The tape.
  tape0: card('#1e1214', { b: '#070818' }), tape1: card('#2c1a1a', { b: '#0b0d24' }), tape2: card('#40261f', { b: '#101434' }), tape3: card('#5e3a2a', { b: '#182050' }), tapeE: line('#8a5c40', { b: '#2468a8', glowB: 0.35 }), tapeD: line('#120a0e', { b: '#03040c' }), tapeW: faint('#b4886a', { b: '#4aa0d0', glowB: 0.3 }),
  ...many('run', 12, i => (i < 4 ? { a: COMET[i]!, glow: [0.55, 0.35, 0.15, 0][i]!, b: COMET_B[i]!, glowB: [1, 0.9, 0.6, 0.3][i]!, bare: 'faint' } : { a: '#5a382a', b: '#122046', bare: 'faint' })),
  // ---- The dark of a hole, and static.
  pit0: shade('#1a1226', { b: '#05050f' }), pit1: shade('#04020a', { b: '#010105' }), pit2: shade('#2a1c34', { b: '#0a0a20' }),
  ...many('hiss', 8, i => ({ a: HISS[i]!, glow: i === 7 ? 0.35 : i === 5 ? 0.15 : 0, b: HISS_B[i]!, glowB: i === 7 ? 0.6 : i === 5 ? 0.4 : 0.1, bare: 'shade' })),
  /** One lamp that still goes on and off. */
  blink: lamp('#ff4a5c', 1), eyes: shade('#04020a', { b: '#010105' }),
  // ---- The label.
  lab: card('#efe0c0', { b: '#141340' }), labD: card('#e2d0ae', { b: '#110f38' }), labS: shade('#b89c86', { b: '#0a0926' }), labE: line('#fffaec', { b: '#9c8cff', glowB: 0.6 }),
  rule: faint('#6c9cb4', { b: '#2c6ab0', glowB: 0.4 }), ruleR: faint('#d8606c', { b: '#a03c8c', glowB: 0.4 }), bandA: card('#e8843c', { b: '#6a3828' }), bandB: card('#c83c5c', { b: '#5c2050' }), bandC: card('#5a3c8c', { b: '#2c2474' }),
  ink: { a: '#2a2036', b: '#8cffe4', glowB: 0.95, bare: 'line' }, inkL: { a: '#5c5064', b: '#3cc4b8', glowB: 0.7, bare: 'faint' },
  // What was rubbed out: next to nothing now; then, it stands there in full.
  gone: { a: '#d2bea2', b: '#8cffe4', glowB: 0.95, bare: 'faint' }, goneL: { a: '#dac8aa', b: '#3cc4b8', glowB: 0.7, bare: 'faint' }, rub: card('#f6ead0', { b: '#15143f' }), rubD: card('#cbb49c', { b: '#121038' }), crumb: { a: '#c87a84', b: '#1c1a4c', bare: 'shade' },
  // ---- The pane.
  pane: card('#23425e', { b: '' }), paneD: card('#1b3450', { b: '' }), paneL: card('#4f7e94', { b: '' }), gleam: { a: '#a8dcdc', glow: 0.15, b: '#3a7cc0', glowB: 0.5, bare: 'faint' }, paneT: line('#e8f4e8', { glow: 0.1, b: '#8cffe4', glowB: 0.8 }), paneK: line('#101c30', { b: '#02030a' }),
  // What is seen in it now: the dusk, the crowns upside down, a length of tape across the sky, and her.
  mir0: card('#151a40', { b: '' }), mir1: card('#2a2456', { b: '' }), mir2: card('#4c2e66', { b: '' }), mir3: card('#86406e', { b: '' }), mir4: card('#c85c68', { b: '' }), mir5: card('#f09460', { b: '' }), mir6: card('#ffcf88', { glow: 0.15, b: '' }),
  mirT: card('#15182e', { b: '' }), mirU: card('#223a4c', { b: '' }), mirV: card('#3a2450', { b: '' }), mirE: line('#e08a78', { b: '' }), mirF: line('#4c9a94', { b: '' }), mirW: line('#ffe8c8', { glow: 0.2, b: '' }),
  mirK: card('#241420', { b: '' }), mirH: line('#101020', { b: '' }), mirP: line('#c8ffe0', { glow: 0.6, b: '' }), mirS: { a: '#fff4d8', glow: 0.7, b: '', bare: 'card' },
  ...many('mrun', 8, i => ({ a: i < 4 ? COMET[i]! : '#5a382a', glow: [0.7, 0.45, 0.2, 0][i] ?? 0, b: '', bare: 'faint' })),
  // ---- A torn hole (`../../../drop.ts`, in its order): the lip, and the ends of three plies under it, cut edge and face. Then a tape let go of over one.
  torn: line('#fff6e4', { b: '#5cf8e0', glowB: 0.62 }), tornS: shade('#a48f92', { b: '#1f5a80', glowB: 0.3 }),
  cut0: shade('#94849a', { b: '#2a4a78', glowB: 0.2 }), ply0: shade('#332a42', { b: '#0b0c26' }), cut1: shade('#5c5068', { b: '#172a50', glowB: 0.1 }), ply1: shade('#211b2e', { b: '#070818' }), cut2: shade('#3a3246', { b: '#0d1630' }), ply2: shade('#14101e', { b: '#04050f' }),
  slk0: shade('#1a0f12', { b: '#05061a' }), slk1: shade('#382019', { b: '#0b1030' }), slk2: shade('#583628', { b: '#13204a' }), slkE: line('#a87c5c', { b: '#2c78b8', glowB: 0.4 }),
  // ---- Moulded plastic: the hubs, the teeth, the tabs.
  pl0: card('#5c5060', { b: '#0e0e30' }), pl1: card('#94858c', { b: '#1c1c50' }), pl2: card('#c4b4b0', { b: '#2a2a6c' }), pl3: card('#e6d8cc', { b: '#3c3c8c' }), pl4: card('#fff6e8', { b: '#7c8cf0', glowB: 0.3 }), plK: line('#322838', { b: '#06061a' }),
  // ---- Steel.
  st0: line('#1a1a30', { b: '#050614' }), st1: card('#30344e', { b: '#0e1236' }), st2: card('#4c5672', { b: '#1a2258' }), st3: card('#7c8ca4', { b: '#2e4288' }), st4: card('#c4d4dc', { b: '#6cb4f0', glowB: 0.4 }),
  // ---- Papers the landmarks are cut from.
  rd0: card('#4a1426'), rd1: card('#80203a'), rd2: card('#c03a4c'), rd3: card('#f07a68'),
  or0: card('#5a2818'), or1: card('#96461e'), or2: card('#d8742c'), or3: card('#ffb060'),
  gn0: card('#123830'), gn1: card('#1c6454'), gn2: card('#38a07c'), gn3: card('#90e0a8'),
  vi0: card('#241640'), vi1: card('#42286c'), vi2: card('#6c44a0'), vi3: card('#a880d8'),
  kr0: card('#4c2e28'), kr1: card('#7a4c38'), kr2: card('#a8744e'), kr3: card('#d4a474'),
  cr0: card('#a08878'), cr1: card('#d8c4a8'), cr2: card('#f4e8d0'),
  cut: line('#fff6e4', { b: '#5cf8e0', glowB: 0.62 }), ply: faint('#c8b8a8', { b: '#3c8cc0', glowB: 0.4 }), dark: line('#160e1c', { b: '#04040e' }),
  // ---- Lamps.
  redL: lamp('#ff4a5c', 1), redD: lamp('#a82040', 0.6), ambL: lamp('#ffc45c', 1), ambD: lamp('#c47a30', 0.6), grnL: lamp('#a4ff6c', 1), grnD: lamp('#3c9c50', 0.6), cyaL: lamp('#7cf8f8', 1), cyaD: lamp('#2498b0', 0.6), magL: lamp('#ff6cc8', 1), whtL: lamp('#fff8e0', 1, '#f0ffff', 1),
  // ---- What moves in a lit window: a needle's places, and four pictures of two swords.
  vuB: { a: '#f0d8a0', glow: 0.7, b: '#98e8d8', glowB: 0.8, bare: 'card' }, duelB: { a: '#b8f0a0', glow: 0.8, b: '#98f8e0', glowB: 0.9, bare: 'card' },
  ...many('vu', 6, () => ({ a: '#f0d8a0', glow: 0.7, b: '#98e8d8', glowB: 0.8, bare: 'card' })),
  ...many('duel', 4, () => ({ a: '#b8f0a0', glow: 0.8, b: '#98f8e0', glowB: 0.9, bare: 'card' })),
  // ---- An edge that has not stopped burning (the Gate, `rooms/deep.ts`): soot, and the fire that crawls along it.
  ...many('ember', 8, i => ({ a: EMBER[i]!, glow: [0, 0, 0, 0.3, 0.8, 1, 0.8, 0.3][i]!, b: EMBER_B[i]!, bare: 'shade' })),
} satisfies Record<string, Ink>

/** (Of the inks that run, the first of each and the one that is asked for by name.) */
export type InkName = keyof typeof TABLE | 'run0' | 'mrun0' | 'hiss0' | 'hiss7' | 'vu0' | 'duel0' | 'ember0'
const NAMES = Object.keys(TABLE) as InkName[]
/** The number of each ink. */
export const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<InkName, number>
/** Set on an ink of the ground: this pixel has not been printed. (So the ground's own inks are the first 128.) */
export const BARE = 128
export const PW_INKS = 192
/** Side A, Side B, unprinted, light A, light B, and Side A as the ground's canvas has it (nothing runs there). */
export const PW_ROWS = 6

if (NAMES.length > PW_INKS) throw new Error(`the Paperwood has ${NAMES.length} inks`)

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const lum = (c: Rgb): number => (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) / 255
const NIGHT_D: Rgb = [12, 9, 40]
const NIGHT_L: Rgb = [92, 104, 214]
const WHITE: Rgb = [246, 242, 234]
const BARES: Record<string, Rgb> = { card: WHITE, line: [70, 66, 92], faint: [176, 170, 186], shade: [196, 190, 204] }

export function pwPalette(): Uint8Array {
  const out = new Uint8Array(PW_INKS * PW_ROWS * 4)
  const put = (row: number, i: number, c: Rgb, alpha = 255) => { out.set([Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), alpha], (row * PW_INKS + i) * 4) }
  NAMES.forEach((name, i) => {
    const k = (TABLE as Record<string, Ink>)[name]!
    const a = rgb(k.a)
    const dusk = mix(mix(NIGHT_D, NIGHT_L, Math.min(1, lum(a) ** 0.9 * 1.15)), a, 0.16)
    const b = k.b ? rgb(k.b) : dusk
    put(0, i, a)
    put(5, i, a)
    put(1, i, b, k.b === '' ? 0 : 255)
    const bare = k.bare ? BARES[k.bare] ?? rgb(k.bare) : WHITE
    // (Papers keep a breath of what they will be, so plies tell apart before they are printed.)
    put(2, i, k.bare === 'card' ? mix(mix(bare, [150, 146, 168], (1 - lum(a)) * 0.34), a, 0.03) : bare)
    put(3, i, mix([0, 0, 0], a, k.glow ?? 0))
    put(4, i, mix([0, 0, 0], b, k.glowB ?? k.glow ?? 0))
  })
  return out
}

const copy = (to: Uint8Array, base: Uint8Array, dst: number, src: number) => {
  for (const row of [0, 1, 3, 4]) {
    const d = (row * PW_INKS + dst) * 4
    const s = (row * PW_INKS + src) * 4
    for (let k = 0; k < 4; k++) to[d + k] = base[s + k]!
  }
}

export interface InkState { t: number; reduced: boolean; done: boolean }

/** Pass the running inks round for this moment (s, on the stop-motion clock). `base` is `pwPalette()`, untouched. */
export function turnInks(to: Uint8Array, base: Uint8Array, k: InkState): void {
  const t = k.reduced ? 0 : k.t
  const run = Math.floor(t * 8)
  for (let i = 0; i < 12; i++) copy(to, base, I.run0 + i, I.run0 + ((((run - i) % 12) + 12) % 12))
  for (let i = 0; i < 8; i++) copy(to, base, I.mrun0 + i, I.mrun0 + ((((Math.floor(t * 6) - i) % 8) + 8) % 8))
  // (A star in the pane goes out for a moment now and then. And once she has come home, nobody stands there.)
  copy(to, base, I.mirS, t % 3.1 < 2.7 ? I.mirS : I.mir1)
  if (k.done) { copy(to, base, I.mirH, I.mir5); copy(to, base, I.mirP, I.mir5) }
  const turn = Math.floor(t * 7)
  for (let i = 0; i < 8; i++) copy(to, base, I.hiss0 + i, I.hiss0 + ((i + turn) % 8))
  for (let i = 0; i < 8; i++) copy(to, base, I.ember0 + i, I.ember0 + ((i + Math.floor(t * 5)) % 8))
  // Every eleven seconds it looks at you, and blinks.
  const e = t % 11
  copy(to, base, I.eyes, e > 9.1 && !(e > 9.9 && e < 10.05) ? I.torn : I.eyes)
  copy(to, base, I.blink, t % 1.4 < 0.7 ? I.redL : I.rd0)
  // The needles: a voice nobody can hear.
  const v = Math.max(0, Math.min(5, Math.floor(2.4 + 1.6 * Math.sin(t * 2.1) + 1.7 * Math.sin(t * 5.3 + 1))))
  for (let i = 0; i < 6; i++) copy(to, base, I.vu0 + i, i === v ? I.dark : I.vu0)
  // Two swords, four pictures, over and over.
  const d = Math.floor(t * 5) % 4
  for (let i = 0; i < 4; i++) copy(to, base, I.duel0 + i, i === d ? I.dark : I.duel0)
  // The sign, written over again.
  if (k.done) for (const [w, g] of [[I.ink, I.ambL], [I.inkL, I.ambD], [I.gone, I.ambL], [I.goneL, I.ambD]] as const) copy(to, base, w, g)
}
