/**
 * The Paperwood's ground, drawn whole in ink numbers (`inks.ts`): sheets of paper laid on each other from the wood's
 * edge inwards, and on them the places: the tape road, the ruled label with its writing, the pane, the two hubs, the
 * steel under the heads, the hole with static in it, and the bare card at either end of the tape.
 *
 * Every pixel first gets a KIND and with it a height (`RANK`); where a higher kind meets a lower one there is a cut
 * edge, and its shade falls to the south-east. So whatever lies here lies as paper does. What is along the tape is
 * measured along the tape, however it bends, so the light can run on it.
 *
 * Pure and deterministic, a rectangle of tiles at a time (`paint`): the far ones can wait (`index.ts`).
 */
import { rnd } from '../../forestSheets'
import { BARE, I } from './inks'
import { writing } from './lettering'

export const PX = 16
/** Cell of the fields measured once a map, px. */
const G = 4

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const dots = (x: number, y: number): number => (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16

/** Numbers thrown once and looked up ever after: this file asks for millions. */
const LATTICE = 64
const thrown = Float32Array.from({ length: LATTICE * LATTICE }, (_, i) => rnd(i % LATTICE, (i / LATTICE) | 0, 777))
const die = (x: number, y: number, salt: number): number => thrown[(((y + salt * 11) & 63) << 6) | ((x + salt * 37) & 63)]!
/** Smooth noise, 0..1, one cell to `size` px. */
function drift(x: number, y: number, size: number, salt: number): number {
  const fx = x / size
  const fy = y / size
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const u = fx - x0
  const v = fy - y0
  const su = u * u * (3 - 2 * u)
  const sv = v * v * (3 - 2 * v)
  const a = die(x0, y0, salt)
  const b = die(x0 + 1, y0, salt)
  const c = die(x0, y0 + 1, salt)
  return a + (b - a) * su + (c - a) * sv + (a - b - c + die(x0 + 1, y0 + 1, salt)) * su * sv
}

const enum K { Wood, L0, L1, L2, L3, Hub, Steel, Label, Tape, Bridge, Tab, Strip, Pit, Hiss, Pane, Slack }
/** How high each kind lies (what casts a shade on what). */
const RANK = [0, 0, 1, 2, 3, 4, 4, 4, 5, 5, 4, 5, -1, -1, -1, -1]

/** The hub of a reel: its middle and its rim, in tiles. */
export const HUBS = [{ x: 26.5, y: 30, r: 8.3 }, { x: 70.5, y: 29.2, r: 5.4 }] as const
/** The ruled sheet, in tiles. */
export const LABEL = { x0: 11.6, y0: 6.2, x1: 85.3, y1: 17.7 } as const
const STEEL = { x0: 24.6, y0: 44.7, x1: 71.4, y1: 51.35 } as const
/** The middle of the hole. */
const SWIRL = { x: 48, y: 48.9 } as const

/** ERASE has worked on the ground at her own feet. */
const ERASED = { x: 33, y: 49.6, r: 2.7 } as const

export interface GroundInput {
  cols: number
  rows: number
  tiles: readonly string[]
  /** Tiles a slack tape has gone from (`MapDef.tapes`): a road when taut. */
  slack: ReadonlySet<number>
  unprinted(x: number, y: number): number
}

export interface Ground {
  readonly w: number
  readonly h: number
  readonly ink: Uint8Array
  /** `ink` and after it another picture as large, for Side B; `ink` is a view of its first half. */
  both?: Uint8Array
  /** What lies at (x, y), tiles, of what a plant or a leaf asks about. */
  on(x: number, y: number): 'label' | 'steel' | 'tape' | 'hub' | 'paper'
  /** Draw the tiles from (x0, y0) up to (x1, y1) into `ink`. */
  paint(tiles: readonly string[], x0: number, y0: number, x1: number, y1: number): void
}

/** Distance in px to the nearest cell where `on`, two sweeps of a 5-7-11 mask. */
function distances(w: number, h: number, on: (i: number) => boolean): Float32Array {
  const d = new Float32Array(w * h).fill(9999)
  for (let i = 0; i < d.length; i++) if (on(i)) d[i] = 0
  const relax = (i: number, x: number, y: number, dx: number, dy: number, c: number) => {
    const nx = x + dx
    const ny = y + dy
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return
    const v = d[ny * w + nx]! + c
    if (v < d[i]!) d[i] = v
  }
  const A = G
  const B = G * 1.4
  const C = G * 2.2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    relax(i, x, y, -1, 0, A); relax(i, x, y, 0, -1, A); relax(i, x, y, -1, -1, B); relax(i, x, y, 1, -1, B)
    relax(i, x, y, -2, -1, C); relax(i, x, y, 2, -1, C); relax(i, x, y, -1, -2, C); relax(i, x, y, 1, -2, C)
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x
    relax(i, x, y, 1, 0, A); relax(i, x, y, 0, 1, A); relax(i, x, y, 1, 1, B); relax(i, x, y, -1, 1, B)
    relax(i, x, y, 2, 1, C); relax(i, x, y, -2, 1, C); relax(i, x, y, 1, 2, C); relax(i, x, y, -1, 2, C)
  }
  return d
}

function blur(f: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (src: Float32Array, step: number, n: number, lines: number, off: number) => {
    const out = new Float32Array(src.length)
    for (let l = 0; l < lines; l++) {
      let sum = 0
      const at = (k: number) => src[l * off + Math.max(0, Math.min(n - 1, k)) * step]!
      for (let k = -r; k <= r; k++) sum += at(k)
      for (let k = 0; k < n; k++) { out[l * off + k * step] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r) }
    }
    return out
  }
  return pass(pass(f, 1, w, h, w), w, h, w, 1)
}

/** Small printed things, a letter an ink (`STAMP_INKS`). */
const STAMPS: Record<string, readonly string[]> = {
  tick: ['m...m', '.m.m.', '.m.m.'],
  blade: ['..m...', 'm.m..m', '.mm.m.', '..mm..'],
  twig: ['m....m', '.m..m.', '..mm..', '...m..', '...m..'],
  leafT: ['..tt', '.tte', 'tte.', 'te..', 'e...'],
  leafM: ['nn..', 'enn.', '.enn', '..en'],
  leafA: ['.aa.', 'aaae', '.aae', '..e.'],
  chad: ['.cc.', 'cccc', 'cccc', '.ccs', '.ss.'],
  chad2: ['cc', 'cc', 'ss'],
  reg: ['...k...', '..kkk..', '.k.k.k.', 'kkkkkkk', '.k.k.k.', '..kkk..', '...k...'],
  flowerM: ['.n.', 'nan', '.n.', '.t.', '.t.'],
  flowerA: ['.c.', 'cac', '.c.', '.t.', 't..'],
  bars: ['kkkkkkkkkkkkkkkkk', 'ktttnnnaaacccmmmk', 'ktttnnnaaacccmmmk', 'ktttnnnaaacccmmmk', 'kkkkkkkkkkkkkkkkk'],
}
const STAMP_INKS: Record<string, number> = { t: I.leafT, n: I.leafM, a: I.leafA, c: I.chad, s: I.chadS, k: I.regK }

/** A big boot, sole up, toe to the south. */
const BOOT = ['..kkkk..', '.kkkkkk.', '.kk..kk.', '.kkkkkk.', '..kkkk..', '........', '.kkkkkk.', '.kk..kk.', 'kkkkkkkk', 'kk.kk.kk', 'kkkkkkkk', '.kk..kk.', '.kkkkkk.', '..kkkk..']

/** Is the spot at `q` a sheet below height `r`? */
const lower = (h8: Int8Array, kinds: Uint8Array, q: number, r: number): boolean => { const n = h8[q]!; return n < r && n >= 0 && kinds[q] !== K.Wood }

export function readGround(input: GroundInput): Ground {
  const { cols, rows, slack, unprinted } = input
  const w = cols * PX
  const h = rows * PX
  const ink = new Uint8Array(w * h)
  const gw = cols * PX / G
  const gh = rows * PX / G
  const per = PX / G
  const first = input.tiles
  const tileOf = (i: number) => { const x = i % gw; const y = (i - x) / gw; return Math.floor(y / per) * cols + Math.floor(x / per) }
  const isTape = (t: string, i: number) => t === ',' || slack.has(i)

  // How far any spot is from the wood (or a wall, or a drop).
  const wood = distances(gw, gh, (i) => { const t = first[tileOf(i)]!; return t === 'T' || t === 'H' })
  // The road, its corners rounded: the tiles' own staircase is not to be seen.
  const raw = new Float32Array(gw * gh)
  /** The wound rounds of the take-up reel: the whole lane between two hedges is tape. */
  const wound = (ti: number) => {
    const x = ti % cols
    const y = Math.floor(ti / cols)
    if (x < 59 || x > 81 || y < 19 || y > 40 || !'.;w'.includes(first[ti]!)) return false
    return [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => first[ti + dx! + dy! * cols] === ',')
      && Math.hypot(x + 0.5 - HUBS[1].x, y + 0.5 - HUBS[1].y) > 5.2
  }
  for (let i = 0; i < raw.length; i++) { const ti = tileOf(i); if (isTape(first[ti]!, ti) || wound(ti)) raw[i] = 1 }
  // (Off the map's rim it goes on.)
  const road = blur(blur(raw, gw, gh, 2), gw, gh, 2)
  const side = distances(gw, gh, i => road[i]! < 0.46)
  // How far along the road from where it comes in, on the road's own ground.
  const along = new Float32Array(gw * gh).fill(-1)
  {
    let front: number[] = []
    for (let x = Math.floor(93 * per); x < 96 * per; x++) for (let y = 56 * per; y < 60 * per; y++) if (road[y * gw + x]! > 0.4) { along[y * gw + x] = 0; front.push(y * gw + x) }
    const walk = () => {
      let dist = 0
      while (front.length) {
        const next: number[] = []
        dist++
        for (const i of front) {
          const x = i % gw
          for (const [dx, dy] of dist % 5 < 2 ? NEAR8 : NEAR4) {
            const nx = x + dx
            const j = i + dx + dy * gw
            if (nx < 0 || nx >= gw || j < 0 || j >= along.length || along[j]! >= 0 || road[j]! <= 0.34) continue
            along[j] = dist * G * 1.18
            next.push(j)
          }
        }
        front = next
      }
    }
    walk()
    // Lengths no road leads to (the snapped side, the loops) are measured from their own ends.
    for (let i = 0; i < along.length; i++) if (along[i]! < 0 && road[i]! > 0.46) { along[i] = 0; front = [i]; walk() }
    for (let i = 0; i < along.length; i++) if (along[i]! < 0) along[i] = 0
  }

  const sample = (f: Float32Array, x: number, y: number): number => {
    const fx = Math.max(0, Math.min(gw - 1.001, x / G - 0.5))
    const fy = Math.max(0, Math.min(gh - 1.001, y / G - 0.5))
    const x0 = fx | 0
    const y0 = fy | 0
    const u = fx - x0
    const v = fy - y0
    const i = y0 * gw + x0
    return (f[i]! * (1 - u) + f[i + 1]! * u) * (1 - v) + (f[i + gw]! * (1 - u) + f[i + gw + 1]! * u) * v
  }

  /** Half-round bites and bulges, `size` px across: how far this spot's cut runs out. */
  const scallop = (x: number, y: number, size: number, salt: number): number => {
    const cx = Math.floor(x / size)
    const cy = Math.floor(y / size)
    let best = 1e9
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const dx = (cx + ox + 0.25 + die(cx + ox, cy + oy, salt) * 0.5) * size - x
      const dy = (cy + oy + 0.25 + die(cx + ox, cy + oy, salt + 1) * 0.5) * size - y
      const d = dx * dx + dy * dy
      if (d < best) best = d
    }
    return 0.55 * size - Math.sqrt(best)
  }

  const rounded = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): number => {
    const dx = Math.max(x0 + r - x, x - (x1 - r), 0)
    const dy = Math.max(y0 + r - y, y - (y1 - r), 0)
    return dx || dy ? r - Math.hypot(dx, dy) : Math.min(x - x0, x1 - x, y - y0, y1 - y)
  }

  const kindAt = (tiles: readonly string[], x: number, y: number): K => {
    if (x < 0 || y < 0 || x >= w || y >= h) return K.Wood
    const tx = x >> 4
    const ty = y >> 4
    const ti = ty * cols + tx
    const t = tiles[ti]!
    if (t === '~') return K.Pane
    if (t === 'O') return slack.has(ti) ? K.Slack : tx >= 42 && tx <= 53 && ty >= 46 && ty <= 51 ? K.Hiss : K.Pit
    if (t === 'T') return K.Wood
    if (t === '=') return K.Bridge
    if (sample(road, x, y) > 0.47) return K.Tape
    const fx = x / PX
    const fy = y / PX
    const d = sample(wood, x, y)
    if (ty < 5) {
      // The tab that is whole, and what is left of the other with brown tape slapped across it.
      if (rounded(fx, fy, 75.6, 0.7, 81.4, 4.25, 0.6) >= 0) return K.Tab
      if (tx < 20) {
        if (STRIPS.some(q => strip(fx, fy, q) >= 0)) return K.Strip
        const j = fy + (die(x >> 3, 1, 131) - 0.5) * 0.9 + Math.abs(((fx * 1.7) % 1) - 0.5) * 0.5
        if (j < 1.7 || fx < 14.5 + die(1, y >> 3, 132) * 0.4) return K.Tab
      }
    }
    if (ty >= 5 && ty <= 17 && rounded(x, y, LABEL.x0 * PX, LABEL.y0 * PX, LABEL.x1 * PX, LABEL.y1 * PX, 11) >= 0) return K.Label
    if (ty > 43 && rounded(x, y, STEEL.x0 * PX, STEEL.y0 * PX, STEEL.x1 * PX, STEEL.y1 * PX, 22) >= 0 && d > 7) return K.Steel
    for (const b of HUBS) if ((fx - b.x) ** 2 + (fy - b.y) ** 2 < b.r * b.r && d > 3) return K.Hub
    if (d < 5) return K.L0
    // (Asked only where the answer can go either way.)
    const l = d + drift(x, y, 60, 71) * 16 - 8
    if (l < 2 || (l < 22 && l + scallop(x, y, 13, 61) < 9)) return K.L0
    if (l < 20 || (l < 45 && l + scallop(x, y, 19, 63) < 31)) return K.L1
    if (l < 42 || (l < 82 && l + scallop(x, y, 27, 65) < 58)) return K.L2
    return K.L3
  }

  const LAYER: ReadonlyArray<readonly [body: number, dim: number, shade: number, mark: number, edge: number]> = [
    [I.g0, I.g0d, I.g0s, I.g0m, I.g0m],
    [I.g1, I.g1d, I.g1s, I.g1m, I.g1e],
    [I.g2, I.g2d, I.g2s, I.g2m, I.g2e],
    [I.g3, I.g3d, I.g3s, I.g3m, I.g3e],
  ]
  const text = writing()

  function tape(x: number, y: number): number {
    const m = sample(road, x, y)
    if (m < 0.5) return I.tapeE
    const e = sample(side, x, y)
    const s = sample(along, x, y)
    if (e < 3) return I.tapeD
    // The line of light, near either edge.
    if (e >= 6 && e < 7.6) return I.run0 + (Math.floor(s / 7) % 12 + 12) % 12
    // Creases, where it has been folded and pulled straight again.
    const seg = Math.floor(s / 58)
    const at = s - seg * 58 - rnd(seg, 3, 81) * 40
    if (rnd(seg, 3, 82) < 0.5 && at > 0 && at < 1.4) return I.tapeW
    // Wound layers, a hair apart, and the sheen across them.
    if (e > 9 && Math.floor(e) % 7 === 0) return I.tape1
    const sheen = drift(s * 0.55, e * 2.4, 34, 83) * 1.25 - 0.12 + Math.max(0, 1 - Math.abs(e - 13) / 7) * 0.34
    const k = sheen * 3.2 + dots(x, y) - 0.5
    return k > 2.6 ? I.tape3 : k > 1.7 ? I.tape2 : k > 0.75 ? I.tape1 : I.tape0
  }

  function label(x: number, y: number): number {
    const lx = x - LABEL.x0 * PX
    const ly = y - LABEL.y0 * PX
    const from = Math.min(ly, LABEL.y1 * PX - y)
    // Three bands of colour under the last line, as on something you could buy in a shop once.
    const low = LABEL.y1 * PX - y
    if (low < 11 && low >= 8) return I.bandA
    if (low < 8 && low >= 5) return I.bandB
    if (low < 5 && low >= 2) return I.bandC
    const g = text.at(x, y)
    if (g) return g
    for (let r = 0; r < 5; r++) if (y === (8 + r * 2) * PX + 8 && lx > 22 && x % 5 !== 4) return I.rule
    if (Math.floor(lx) === 26 || Math.floor(lx) === 29) return I.ruleR
    void from
    return drift(x, y, 46, 91) + dots(x, y) * 0.5 > 1.0 ? I.labD : I.lab
  }

  function hub(x: number, y: number): number {
    for (const b of HUBS) {
      const dx = x / PX - b.x
      const dy = y / PX - b.y
      const r = Math.hypot(dx, dy)
      if (r >= b.r) continue
      const a = Math.atan2(dy, dx)
      const px = r * PX
      const rim = b.r * PX
      if (rim - px < 2.2) return I.pl4
      if (rim - px < 4) return I.pl1
      if (Math.abs(rim - px - 15) < 1) return I.pl1
      if (Math.abs(rim - px - 16.6) < 0.8) return I.pl4
      // Six of everything: the notches the spindle takes hold of.
      const six = Math.abs(((a / (Math.PI / 3) + 0.5) % 1 + 1) % 1 - 0.5) * (Math.PI / 3) * px
      if (px > rim * 0.52 && px < rim - 24) {
        if (six < 5) return six > 4 ? I.pl4 : I.pl1
      }
      if (Math.abs(px - rim * 0.5) < 1) return I.pl1
      if (Math.abs(px - rim * 0.5 - 1.8) < 0.8) return I.pl4
      const k = drift(x, y, 40, 95) * 0.6 + (0.5 + 0.5 * Math.cos(a * 2 + 0.9)) * 0.75 + dots(x, y) * 0.4
      return k > 1.12 ? I.pl3 : k > 0.52 ? I.pl2 : I.pl1
    }
    return I.pl2
  }

  function steel(x: number, y: number): number {
    const d = rounded(x, y, STEEL.x0 * PX, STEEL.y0 * PX, STEEL.x1 * PX, STEEL.y1 * PX, 22)
    if (d < 1.4) return I.st4
    if (Math.abs(d - 9) < 0.8) return I.st1
    if (Math.abs(d - 10.4) < 0.7) return I.st3
    // Rivets along the groove.
    const rx = ((x % 64) + 64) % 64 - 32
    const ry = y - (y < 48 * PX ? STEEL.y0 * PX + 17 : STEEL.y1 * PX - 17)
    const rr = Math.hypot(rx, ry)
    if (rr < 3.4) return rx + ry < -1 ? I.st4 : rr > 2.4 ? I.st0 : I.st3
    // Brushed the long way.
    const k = die((x + die(0, y, 96) * 90) >> 5, y, 97) * 0.5 + drift(x, y, 90, 98) * 0.8 + dots(x, y) * 0.3
    return k > 1.12 ? I.st3 : k > 0.62 ? I.st2 : I.st1
  }

  function hiss(x: number, y: number, tiles: readonly string[]): number {
    const ty = y >> 4
    const above = tiles[(ty - 1) * cols + (x >> 4)]
    if (above !== 'O' && (y & 15) < 7) return (y & 15) < 4 ? I.pit1 : I.pit0
    for (const ex of [45.3, 50.9]) {
      const dx = x / PX - ex
      const dy = (y / PX - 50.7) + dx * (ex < 48 ? -0.22 : 0.22)
      if (Math.abs(dy) < 0.3 * (1 - (dx / 1.1) ** 2) && Math.abs(dx) < 1.1) return Math.abs(dx) < 0.14 ? I.pit1 : I.eyes
    }
    const dx = (x >> 1) * 2 / PX - SWIRL.x
    const dy = ((y >> 1) * 2 / PX - SWIRL.y) * 1.5
    const r = Math.hypot(dx, dy)
    const a = Math.atan2(dy, dx) / (Math.PI * 2)
    const n = die(x >> 1, y >> 1, 99) * 0.6 + die(y >> 2, x >> 1, 98) * 0.4
    const v = a * 16 + r * 1.7 + n * 3.1
    if (n > 0.66 && drift(x, y, 20, 9) > 0.45) return I.pit1
    return I.hiss0 + ((Math.floor(v) % 8) + 8) % 8
  }

  function tab(x: number, y: number): number {
    if (x > 40 * PX && y > 1.5 * PX && y < 3.6 * PX && x > 76.5 * PX && x < 80.5 * PX) { const r = y % 6; if (r < 2) return r < 1 ? I.pl4 : I.pl1 }
    return drift(x, y, 40, 95) * 0.8 + dots(x, y) * 0.4 > 0.72 ? I.pl3 : I.pl2
  }

  /** Brown packing tape: threads in it, a shine down the middle, air under it where it was pressed down in a hurry. */
  function brown(x: number, y: number): number {
    const q = STRIPS.find(b => strip(x / PX, y / PX, b) >= 0) ?? STRIPS[0]!
    const c = Math.cos(q[2])
    const v = (-(x / PX - q[0]) * Math.sin(q[2]) + (y / PX - q[1]) * c) * PX
    if (strip(x / PX, y / PX, q) < 0.08) return I.g3
    if (Math.floor(v + 40) % 5 === 0) return I.g1
    return drift(x, y, 13, 133) > 0.7 ? I.g2m : drift(x, y, 13, 133) < 0.3 ? I.g1m : I.g2
  }

  /** THE BRIDGE, lying down: boards across, two rails, his nails. */
  function planks(x: number, y: number, tiles: readonly string[]): number {
    const edge = tiles[(y >> 4) * cols + ((x - 3) >> 4)] !== '=' || tiles[(y >> 4) * cols + ((x + 3) >> 4)] !== '='
    if (edge) return y % 9 < 1 ? I.tapeD : I.tapeW
    const b = y % 6
    const n = Math.floor(y / 6)
    if (b === 0) return I.tapeD
    if (b === 1) return I.g3
    if ((x + 12) % 40 < 2 && b === 3) return I.tapeD
    return die(x >> 3, n, 121) > 0.72 ? I.g2d : die(n, 3, 122) > 0.5 ? I.g2 : I.g1
  }

  function pit(x: number, y: number, tiles: readonly string[]): number {
    const above = tiles[((y >> 4) - 1) * cols + (x >> 4)]
    const k = (above === 'O' ? 1 : (y & 15) / 15) + drift(x, y, 34, 101) * 0.5 + dots(x, y) * 0.4 - 0.4
    return k < 0.5 ? I.pit1 : k > 1.15 ? I.pit2 : I.pit0
  }

  function pane(x: number, y: number, tiles: readonly string[]): number {
    // The frame: the pane's own edge, a dark one and a bright one.
    const wet = (dx: number, dy: number) => tiles[((y + dy) >> 4) * cols + ((x + dx) >> 4)] === '~'
    if (!wet(-3, 0) || !wet(3, 0) || !wet(0, 3) || !wet(0, -3)) return I.paneK
    if (!wet(-5, 0) || !wet(5, 0) || !wet(0, 5) || !wet(0, -5)) return I.paneT
    // The scale along its foot: how much is left.
    const fy = 35 * PX + 9 - y
    if (fy >= 0 && fy < 12) {
      const k = (x - 40 * PX) % 32
      if (k < 2 && fy < ((x - 40 * PX) % 64 < 32 ? 12 : 7)) return I.paneT
    }
    // Two broad gleams across it, set in dots, and a hair of light beside each.
    const u = (x + y * 0.62 - 40 * PX) % 236
    if (u > 62 && u < 64) return I.gleam
    if ((u > 70 && u < 98) || (u > 106 && u < 114)) return dots(x, y) < 0.55 ? I.paneL : I.pane
    return drift(x, y, 50, 105) + dots(x, y) * 0.5 > 1.0 ? I.paneD : I.pane
  }

  function paint(tiles: readonly string[], x0: number, y0: number, x1: number, y1: number): void {
    const px0 = x0 * PX
    const py0 = y0 * PX
    const pw = (x1 - x0) * PX
    const ph = (y1 - y0) * PX
    // Kinds first, with a rim of three so edges and shades know their neighbours.
    const R = 3
    const kw = pw + R * 2
    const kinds = new Uint8Array(kw * (ph + R * 2))
    for (let y = -R; y < ph + R; y++) for (let x = -R; x < pw + R; x++) kinds[(y + R) * kw + x + R] = kindAt(tiles, px0 + x, py0 + y)
    // Heights instead of kinds from here: one array read says who lies on whom. (The wood is no edge to anything.)
    const h8 = new Int8Array(kinds.length)
    for (let i = 0; i < kinds.length; i++) h8[i] = RANK[kinds[i]!]!
    for (let y = 0; y < ph; y++) {
      const Y = py0 + y
      for (let x = 0; x < pw; x++) {
        const o = (y + R) * kw + x + R
        const k = kinds[o]! as K
        const X = px0 + x
        if (k === K.Wood) { ink[Y * w + X] = I.g0d; continue }
        let c: number
        if (k === K.Pane) c = pane(X, Y, tiles)
        else if (k === K.Hiss) c = hiss(X, Y, tiles)
        else if (k === K.Pit || k === K.Slack) c = pit(X, Y, tiles)
        else {
          const r = h8[o]!
          const lit = lower(h8, kinds, o - 1, r) || lower(h8, kinds, o - kw, r)
          const low = lower(h8, kinds, o + 1, r) || lower(h8, kinds, o + kw, r)
          const shade = !lit && !low && (h8[o - kw - 1]! > r || h8[o - 1]! > r || h8[o - 2 * kw - 1]! > r || h8[o - 2 * kw - 2]! > r || (r < 4 && h8[o - 3 * kw - 2]! > r))
          const lay = LAYER[k - K.L0]
          if (k === K.Tape) c = tape(X, Y)
          else if (k === K.Tab) c = lit || low ? I.pl4 : shade ? I.pl0 : tab(X, Y)
          else if (k === K.Strip) c = brown(X, Y)
          else if (k === K.Bridge) c = planks(X, Y, tiles)
          else if (lay) c = lit ? lay[4] : low ? lay[3] : shade ? lay[2] : drift(X, Y, 30, 55 + k) + dots(X, Y) * 0.6 > 0.98 ? lay[1] : lay[0]
          else if (k === K.Label) c = lit || low ? I.labE : shade ? I.labS : label(X, Y)
          else if (k === K.Hub) c = lit || low ? I.pl4 : shade ? I.pl0 : hub(X, Y)
          else c = shade ? I.st0 : steel(X, Y)
        }
        ink[Y * w + X] = c
      }
    }
    stamp(tiles, kinds, kw, R, px0, py0, x0, y0, x1, y1)
    // And then the print gives out, tile by tile where it does at all.
    for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
      const t = tiles[ty * cols + tx]!
      if (!(unprinted(tx, ty) || unprinted(tx + 1, ty) || unprinted(tx, ty + 1) || unprinted(tx + 1, ty + 1) || Math.hypot(tx + 0.5 - ERASED.x, ty + 0.5 - ERASED.y) < ERASED.r + 1)) continue
      for (let Y = ty * PX; Y < ty * PX + PX; Y++) for (let X = tx * PX; X < tx * PX + PX; X++) if (bareAt(X, Y)) ink[Y * w + X]! |= BARE
    }
  }

  /** The print gives out over a third of the way, in the printer's dots, as it does on the trees. */
  function bareAt(x: number, y: number): boolean {
    let u = unprinted(x / PX, y / PX)
    const d = Math.hypot(x / PX - ERASED.x, (y / PX - ERASED.y) * 1.25)
    if (d < ERASED.r && y >= 48 * PX) u = Math.max(u, (ERASED.r - d) * 0.9)
    if (u <= 0.34) return false
    if (u >= 0.66) return true
    const k = (u - 0.34) / 0.32
    return k * k * (3 - 2 * k) > dots(x, y)
  }

  /** What is printed on the sheets, a thing or two a tile; nothing on the places. */
  function stamp(tiles: readonly string[], kinds: Uint8Array, kw: number, R: number, px0: number, py0: number, x0: number, y0: number, x1: number, y1: number): void {
    const put = (art: readonly string[], x: number, y: number, only: (k: K) => boolean, inks: Record<string, number> = STAMP_INKS, flip = false) => {
      art.forEach((r, j) => {
        for (let i = 0; i < r.length; i++) {
          const ch = r[flip ? r.length - 1 - i : i]!
          if (ch === '.') continue
          const X = x + i
          const Y = y + j
          const kx = X - px0 + R
          const ky = Y - py0 + R
          if (kx < R || ky < R || kx >= kw - R || ky >= kinds.length / kw - R) continue
          const k = kinds[ky * kw + kx]! as K
          if (!only(k)) continue
          const lay = LAYER[k - K.L0]
          const c = ch === 'm' ? lay?.[3] : ch === 'e' ? lay?.[2] : inks[ch]
          if (c !== undefined) ink[Y * w + X] = c
        }
      })
    }
    const sheet = (k: K) => k >= K.L0 && k <= K.L3
    // (One tile over the rim: a stamp may reach in from a neighbour that is painted another time.)
    for (let ty = y0 - 1; ty <= y1; ty++) for (let tx = x0 - 1; tx <= x1; tx++) {
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue
      const t = tiles[ty * cols + tx]!
      if (t === 'T' || t === 'O' || t === '~') continue
      const X = tx * PX + Math.floor(rnd(tx, ty, 201) * 10)
      const Y = ty * PX + Math.floor(rnd(tx, ty, 202) * 10)
      const k = rnd(tx, ty, 203)
      const f = rnd(tx, ty, 204) < 0.5
      if (t === ';') {
        for (let q = 0; q < 3; q++) put(STAMPS.blade!, tx * PX + 1 + q * 5, ty * PX + 2 + Math.floor(rnd(tx, ty, 210 + q) * 10), sheet, STAMP_INKS, q === 1)
      } else if (t === ':') {
        put(k < 0.5 ? STAMPS.flowerM! : STAMPS.flowerA!, X, Y, sheet)
      } else if (k < 0.16) put(STAMPS.tick!, X, Y, sheet)
      else if (k < 0.24) put(STAMPS.twig!, X, Y, sheet, STAMP_INKS, f)
      else if (k < 0.32) put(STAMPS[k < 0.27 ? 'leafT' : k < 0.3 ? 'leafA' : 'leafM']!, X, Y, sheet, STAMP_INKS, f)
      else if (k < 0.345) put(STAMPS.chad!, X, Y, sheet)
      else if (k < 0.37) put(STAMPS.chad2!, X, Y, sheet)
      // On the ruled sheet something grows along the lines.
      if (t === ':' && k > 0.55) put(['.r.', 'rrr', '.b.', 'bb.', '.b.'], X, ty * PX + 4, q => q === K.Label, { r: k > 0.8 ? I.ruleR : I.bandA, b: I.rule })
    }
    // A printer's marks at the corners of the sheets, where the scissors were to go.
    for (const [mx, my] of PRINTER) { put(STAMPS.reg!, mx * PX, my * PX, sheet) }
    for (const [mx, my] of [[80.6, 47.2], [15.2, 44.6]] as const) put(STAMPS.bars!, mx * PX, my * PX, sheet)
    // Out by the west road: boots, far apart, and all of them leaving.
    for (const [bx, by, f] of BOOTS) put(BOOT, bx * PX, by * PX, q => q === K.Tape || sheet(q), { k: I.tapeD }, f > 0)
    // Two wheels went into the pane here, and did not come out.
    for (const wx of [46.9, 48.5]) for (let y = 18; y < 24; y += 0.34) put(['ff.ff', '.fff.', 'ff.ff'], (wx + Math.sin(y * 0.9) * 0.24) * PX, y * PX, sheet, { f: I.g1s })
  }

  const on = (x: number, y: number) => { const k = kindAt(first, x * PX, y * PX); return k === K.Label ? 'label' : k === K.Steel ? 'steel' : k === K.Tape ? 'tape' : k === K.Hub ? 'hub' : 'paper' }
  return { w, h, ink, on, paint }
}

/** Strips of brown tape: middle, turn, half its length, half its width; tiles. The hole keeps a corner open. */
const STRIPS = [[16.9, 1.35, -0.16, 2.5, 0.42], [15.1, 2.9, 0.32, 1.5, 0.42], [17.9, 3.1, -0.5, 1.6, 0.42]] as const
function strip(x: number, y: number, [cx, cy, turn, long, half]: readonly [number, number, number, number, number]): number {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const u = (x - cx) * c + (y - cy) * s
  const v = -(x - cx) * s + (y - cy) * c
  // (Torn off with the teeth.)
  return Math.min(half - Math.abs(v), long - Math.abs(u) - Math.abs(((v * 5 + 9) % 1) - 0.5) * 0.24)
}
const NEAR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const NEAR8 = [...NEAR4, [1, 1], [-1, 1], [1, -1], [-1, -1]] as const
const PRINTER = [[14.3, 1.2], [80.1, 3.4], [22.2, 23.4], [54.1, 23.2], [54.2, 36.4], [38.2, 36.8], [79.2, 45.2], [13.2, 44.2]] as const
/** (x, y, left or right), tiles, along the way out. */
const BOOTS = [[10.2, 51.9, 0], [8.1, 53, 1], [6.1, 53.2, 0], [5.3, 55, 1], [4.1, 55.7, 0], [4.4, 57.4, 1], [3.6, 58.6, 0]] as const
