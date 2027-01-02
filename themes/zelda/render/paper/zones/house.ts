/**
 * The top of Petter's house and the stairs down through it (`../../../world/stairs.ts` has the measures): the roof
 * terrace the front page stands on, its railing and its signs, the open well the flight goes down in, and the last of it
 * under the roof and out of a doorway in the house's own front. Built with the coast (`coast.ts`), of planks and boards
 * in one mesh; the signs are cut on the coast's sheet.
 */
import * as THREE from 'three'
import { eavesOf, ridgeOf } from '../atlas8bit'
import { createPaperSurfaceMaterial } from '../paperShader'
import { STAIRS, STAIR_RISE, STAIR_TREAD, TERRACE, TERRACE_LIP } from '../../../world/stairs'
import { INK, type Plate } from '../../foes/cutout'
import type { ZoneBuildContext } from './types'

type V = [number, number, number]

const CREAM = '#f6efe2'
const CREAM_D = '#cbb48c'
const OAK = ['#e2b67c', '#d6a468', '#dcae74'] as const
const RISER = '#6a3f34'
const WOOD = '#6a4432'
const WOOD_L = '#e0b888'
const DECK = ['#8f6474', '#855a6c', '#99707c', '#8a5f70'] as const
const BOARD = ['#3a405d', '#2e344f'] as const
const WALLPAPER = ['#584761', '#4a3d55'] as const
const SHINGLE = ['#434e77', '#48537a', '#404b72'] as const
const RUNNER = '#963951'
const RUNNER_L = '#d89077'

export function buildHouseTop(ctx: ZoneBuildContext, glow: (x: number, y: number, z: number, color: string, r: number, a: number) => void): void {
  const house = ctx.atlas.buildings.find(b => b.terrace === 'home')
  if (!house) return
  const eave = eavesOf(house)
  const ridge = ridgeOf(house)
  const pos: number[] = []
  const norm: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()

  /** Four corners, counter-clockwise as seen from where `n` points. */
  const quad = (a: V, b: V, d: V, e: V, n: V, ink: string) => {
    c.set(ink)
    const at = pos.length / 3
    pos.push(...a, ...b, ...d, ...e)
    for (let i = 0; i < 4; i++) { norm.push(...n); col.push(c.r, c.g, c.b) }
    uv.push(0, 1, 0, 0, 1, 0, 1, 1)
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  /** A board: its top one ink, its front and sides another. (Nobody sees the back or the under side.) */
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top: string, front: string) => {
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], top)
    quad([x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, 0, 1], front)
    quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], front)
    quad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [1, 0, 0], front)
  }

  // ---- The terrace: planks laid across, over a storey of boards ----
  const T = TERRACE
  const lip = 0.3
  const planks = 7
  const front = T.z1 + TERRACE_LIP
  for (let i = 0; i < planks; i++) {
    const z0 = T.z0 - 0.3 + (i * (T.z1 + 0.12 - T.z0 + 0.3)) / planks
    const z1 = T.z0 - 0.3 + ((i + 1) * (T.z1 + 0.12 - T.z0 + 0.3)) / planks
    // Each row is cut in lengths of its own, so the joints do not line up.
    for (let x = T.x0 - lip - ((i * 1.7) % 3), n = 0; x < T.x1 + lip; x += 3, n++) {
      const a = Math.max(T.x0 - lip, x)
      const b = Math.min(T.x1 + lip, x + 3)
      if (b <= a) continue
      quad([a, T.y, z0], [a, T.y, z1 - 0.03], [b - 0.03, T.y, z1 - 0.03], [b - 0.03, T.y, z0], [0, 1, 0], DECK[(i + n * 2) % DECK.length]!)
    }
  }
  quad([T.x0 - lip, T.y - 0.012, T.z0 - 0.3], [T.x0 - lip, T.y - 0.012, T.z1 + 0.12], [T.x1 + lip, T.y - 0.012, T.z1 + 0.12], [T.x1 + lip, T.y - 0.012, T.z0 - 0.3], [0, 1, 0], '#4c3044')
  for (const [a, b] of [[T.x0 - lip, STAIRS.x0], [STAIRS.x1, T.x1 + lip]] as const) {
    // The last plank, out to the railing; the cream edge of the floor; and the boards of the storey under it, with its lit windows.
    quad([a, T.y, T.z1 + 0.1], [a, T.y, front], [b, T.y, front], [b, T.y, T.z1 + 0.1], [0, 1, 0], DECK[1])
    box(a, T.y - 0.12, front - 0.08, b, T.y + 0.012, front, CREAM, CREAM_D)
    for (let x = a, i = 0; x < b - 0.01; x += 0.25, i++) quad([x, T.y - 0.12, front - 0.08], [x, 1.2, front - 0.08], [Math.min(b, x + 0.25), 1.2, front - 0.08], [Math.min(b, x + 0.25), T.y - 0.12, front - 0.08], [0, 0, 1], BOARD[i % 2]!)
  }
  for (const [x, s] of [[T.x0 - lip, -1], [T.x1 + lip, 1]] as const) {
    quad([x, T.y, T.z0 - 0.3], [x, 0, T.z0 - 0.3], [x, 0, front - 0.08], [x, T.y, front - 0.08], [s, 0, 0], BOARD[1])
  }

  // The railing along the front, open where the stairs begin.
  const RAIL = 0.5
  const z = front - 0.1
  for (const [a, b] of [[T.x0 - lip + 0.04, STAIRS.x0 + 0.02], [STAIRS.x1 - 0.02, T.x1 + lip - 0.04]] as const) {
    box(a, T.y + RAIL - 0.07, z - 0.04, b, T.y + RAIL, z + 0.05, CREAM, WOOD_L)
    box(a, T.y + 0.1, z - 0.02, b, T.y + 0.15, z + 0.03, WOOD_L, WOOD)
    const n = Math.round((b - a) / 0.5)
    for (let i = 0; i <= n; i++) {
      const x = a + 0.03 + ((b - a - 0.06) * i) / n
      const w = i % 4 ? 0.022 : 0.045
      box(x - w, T.y, z - 0.03, x + w, T.y + RAIL + (i % 4 ? 0 : 0.05), z + 0.04, CREAM, WOOD)
    }
  }

  // ---- The flight: treads that stand out over their risers, with a runner down the middle ----
  const wall = 0.2
  const x0 = STAIRS.x0 + wall
  const x1 = STAIRS.x1 - wall
  const run = 0.36
  const nose = 0.05
  for (let i = 0; i < STAIRS.steps; i++) {
    const y = T.y - STAIR_RISE * (i + 1)
    const za = STAIRS.z0 + STAIR_TREAD * i
    const zb = za + STAIR_TREAD
    // The riser down from the step above, in the shade of its nose.
    quad([x0, y + STAIR_RISE, za], [x0, y, za], [x1, y, za], [x1, y + STAIR_RISE, za], [0, 0, 1], RISER)
    quad([x0 + run, y + STAIR_RISE, za + 0.004], [x0 + run, y, za + 0.004], [x1 - run, y, za + 0.004], [x1 - run, y + STAIR_RISE, za + 0.004], [0, 0, 1], '#5f2b46')
    if (i === STAIRS.steps - 1) break
    box(x0, y - 0.07, za, x1, y, zb + nose, OAK[i % 3]!, CREAM)
    // The worn edge catches the light.
    quad([x0, y + 0.004, zb - 0.03], [x0, y + 0.004, zb + nose], [x1, y + 0.004, zb + nose], [x1, y + 0.004, zb - 0.03], [0, 1, 0], CREAM)
    quad([x0 + run, y + 0.008, za], [x0 + run, y + 0.008, zb + nose], [x1 - run, y + 0.008, zb + nose], [x1 - run, y + 0.008, za], [0, 1, 0], RUNNER)
    for (const x of [x0 + run + 0.05, x1 - run - 0.11]) quad([x, y + 0.012, za], [x, y + 0.012, zb + nose], [x + 0.06, y + 0.012, zb + nose], [x + 0.06, y + 0.012, za], [0, 1, 0], RUNNER_L)
    quad([x0 + run, y + 0.008, zb + nose + 0.004], [x0 + run, y - 0.07, zb + nose + 0.004], [x1 - run, y - 0.07, zb + nose + 0.004], [x1 - run, y + 0.008, zb + nose + 0.004], [0, 0, 1], '#772b45')
  }
  // The hall floor, out over the doorstep.
  box(x0 - 0.1, 0, STAIRS.z1 - STAIR_TREAD, x1 + 0.1, STAIRS.foot + 0.005, STAIRS.z1 + 0.32, OAK[1], CREAM_D)
  quad([x0 + run, STAIRS.foot + 0.012, STAIRS.z1 - STAIR_TREAD], [x0 + run, STAIRS.foot + 0.012, STAIRS.z1 + 0.22], [x1 - run, STAIRS.foot + 0.012, STAIRS.z1 + 0.22], [x1 - run, STAIRS.foot + 0.012, STAIRS.z1 - STAIR_TREAD], [0, 1, 0], RUNNER)

  // ---- The well: a papered wall each side, topped where the roof is cut, and a handrail on each ----
  const zEave = STAIRS.z1 + 0.14
  const roofY = (at: number) => (at <= ridge.z ? ridge.y : ridge.y - ((at - ridge.z) / (zEave - ridge.z)) * (ridge.y - eave))
  const stairY = (at: number) => T.y - ((at - STAIRS.z0) / (STAIRS.z1 - STAIRS.z0)) * (T.y - STAIRS.foot)
  const top = (at: number) => (at < ridge.z ? T.y - ((at - STAIRS.z0) / (ridge.z - STAIRS.z0)) * (T.y - ridge.y - 0.08) : roofY(at) + 0.08)
  const cuts = 20
  for (const side of [0, 1]) {
    const face = side ? x1 : x0
    const out = side ? STAIRS.x1 + 0.13 : STAIRS.x0 - 0.13
    const n: V = [side ? -1 : 1, 0, 0]
    const [l, r] = side ? [face, out] : [out, face]
    for (let i = 0; i < cuts; i++) {
      const a = STAIRS.z0 + ((STAIRS.z1 - STAIRS.z0) * i) / cuts
      const b = STAIRS.z0 + ((STAIRS.z1 - STAIRS.z0) * (i + 1)) / cuts
      quad([face, top(a), a], [face, 0, a], [face, 0, b], [face, top(b), b], n, WALLPAPER[i % 2]!)
      if (a < STAIRS.cover - 0.05) quad([l, top(a), a], [l, top(b), b], [r, top(b), b], [r, top(a), a], [0, 1, 0.2], CREAM)
      // The wall seen over the roof beside it.
      quad([side ? r : l, top(a), a], [side ? r : l, 0.5, a], [side ? r : l, 0.5, b], [side ? r : l, top(b), b], [side ? 1 : -1, 0, 0], CREAM_D)
      // The handrail on its brackets.
      const h = 0.42
      const hx = side ? face - 0.13 : face + 0.03
      quad([hx, stairY(a) + h, a], [hx, stairY(b) + h, b], [hx + 0.1, stairY(b) + h, b], [hx + 0.1, stairY(a) + h, a], [0, 1, 0.4], WOOD_L)
      quad([side ? hx : hx + 0.1, stairY(a) + h, a], [side ? hx : hx + 0.1, stairY(a) + h - 0.07, a], [side ? hx : hx + 0.1, stairY(b) + h - 0.07, b], [side ? hx : hx + 0.1, stairY(b) + h, b], n, WOOD)
    }
    // A post at the head.
    const px = side ? STAIRS.x1 - 0.2 : STAIRS.x0
    box(px, T.y - STAIR_RISE, z - 0.08, px + 0.2, T.y + 0.72, z + 0.12, CREAM, WOOD)
  }

  // ---- The roof goes on over the last of the flight ----
  const rows = 5
  for (let i = 0; i < rows; i++) {
    const a = STAIRS.cover + ((zEave - STAIRS.cover) * i) / rows
    const b = STAIRS.cover + ((zEave - STAIRS.cover) * (i + 1)) / rows
    for (let x = STAIRS.x0 - 0.24, k = 0; x < STAIRS.x1 + 0.2; x += 0.31, k++) {
      quad([x, roofY(a) + 0.05, a], [x, roofY(b) + 0.075, b], [x + 0.29, roofY(b) + 0.075, b], [x + 0.29, roofY(a) + 0.05, a], [0, 0.95, 0.3], SHINGLE[(k + i * 2) % 3]!)
    }
    quad([STAIRS.x0 - 0.24, roofY(b) + 0.075, b], [STAIRS.x0 - 0.24, roofY(b) + 0.045, b], [STAIRS.x1 + 0.24, roofY(b) + 0.045, b], [STAIRS.x1 + 0.24, roofY(b) + 0.075, b], [0, 0, 1], '#202541')
  }
  quad([STAIRS.x0 - 0.24, roofY(STAIRS.cover) + 0.045, STAIRS.cover], [STAIRS.x0 - 0.24, roofY(zEave) + 0.045, zEave], [STAIRS.x1 + 0.24, roofY(zEave) + 0.045, zEave], [STAIRS.x1 + 0.24, roofY(STAIRS.cover) + 0.045, STAIRS.cover], [0, 0.95, 0.3], '#202541')
  box(STAIRS.x0 - 0.24, roofY(STAIRS.cover) - 0.06, STAIRS.cover - 0.07, STAIRS.x1 + 0.24, roofY(STAIRS.cover) + 0.09, STAIRS.cover + 0.05, CREAM, CREAM_D)
  box(STAIRS.x0 - 0.24, eave - 0.055, zEave - 0.03, STAIRS.x1 + 0.24, eave + 0.08, zEave + 0.03, CREAM, CREAM_D)

  // ---- The front: the house's boards go on, with a doorway in them ----
  const zf = STAIRS.z1
  const dl = STAIRS.x0 + 0.28
  const dr = STAIRS.x1 - 0.28
  const dt = 1.55
  for (let x = STAIRS.x0, i = 0; x < STAIRS.x1 - 0.01; x += 0.125, i++) {
    const inDoor = x + 0.0625 > dl && x + 0.0625 < dr
    quad([x, eave, zf], [x, inDoor ? dt : 0, zf], [x + 0.125, inDoor ? dt : 0, zf], [x + 0.125, eave, zf], [0, 0, 1], BOARD[i % 2]!)
  }
  box(dl - 0.09, 0, zf, dl + 0.04, dt, zf + 0.07, CREAM, CREAM)
  box(dr - 0.04, 0, zf, dr + 0.09, dt, zf + 0.07, CREAM, CREAM)
  box(dl - 0.15, dt - 0.04, zf, dr + 0.15, dt + 0.09, zf + 0.1, CREAM, CREAM)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  const mat = createPaperSurfaceMaterial({ vertexColors: true, fibreScale: 2.2, fibreStrength: 0.45, side: THREE.DoubleSide })
  const m = new THREE.Mesh(geo, mat)
  m.name = 'petters-house-top'
  m.castShadow = m.receiveShadow = true
  ctx.trackDisposable(geo)
  ctx.trackDisposable(mat)
  ctx.addDynamic(m)

  // Lamplight: down the well, and out of the doorway onto the square.
  glow(23, 4.4, 1.9, '#ffb84a', 2.6, 0.5)
  glow(23, 7.3, 0.7, '#ffc45c', 3, 0.7)
}

// ---- The signs ----

/** Eleven by eleven, a pixel a letter: the profiles' marks as `homepage.html` names them (`data-icon`). */
const MARKS: Record<string, readonly string[]> = {
  linkedin: ['##.........', '##.........', '...........', '##.##.###..', '##.#######.', '##.###..##.', '##.##...##.', '##.##...##.', '##.##...##.', '##.##...##.', '##.##...##.'],
  x: ['###......##', '.###....##.', '.####..##..', '..##.###...', '..######...', '...####....', '...#####...', '..##.###...', '.##...###..', '##....####.', '#......###.'],
  github: ['.#.......#.', '.###...###.', '.#########.', '###########', '##..###..##', '##..###..##', '###########', '.#########.', '...#####...', '#..#####...', '.#######...'],
  bluesky: ['##.......##', '####...####', '#####.#####', '###########', '###########', '.#########.', '..#######..', '.####.####.', '.####.####.', '..##...##..', '...........'],
  facebook: ['....####...', '...#####...', '...##......', '...##......', '.#######...', '.#######...', '...##......', '...##......', '...##......', '...##......', '...##......'],
  writing: ['.########..', '.#......##.', '.#.####..#.', '.#.......#.', '.#.#####.#.', '.#.......#.', '.#.#####.#.', '.#.......#.', '.#.###...#.', '.#.......#.', '.#########.'],
  miles: ['##.......##', '##.......##', '###.....###', '####...####', '##.#####.##', '##..###..##', '##.......##', '##.......##', '##.......##', '##.......##', '...........'],
  globe: ['...#####...', '.##..#..##.', '.#...#...#.', '#....#....#', '#....#....#', '###########', '#....#....#', '#....#....#', '.#...#...#.', '.##..#..##.', '...#####...'],
}

/** The board's own cream: it is lit, so the marks read at night. */
export const SIGN_LIT = '#d9c49e'

/** A profile's sign: its mark on a cream board with a band of its colour, on a post. `on`: the hero stands before it. */
export const profileSign = (icon: string, color: string, on: boolean) => (p: Plate) => {
  const mark = MARKS[icon] ?? MARKS.globe!
  p.poly([9, 19, 13, 19, 13, 25, 9, 25], (_, j) => (j % 5 === 3 ? '#4a2c28' : WOOD), { lit: '#a8704c' })
  p.poly([0, 0, 22, 0, 22, 20, 0, 20], (x, y) => (on ? color : y > 17 ? color : SIGN_LIT), { lit: on ? '#ffffff' : '#fffdf6', shade: on ? color : '#d8c3a2' })
  mark.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') p.dot(x + 5, y + (on ? 4 : 3), on ? '#ffffff' : '#2a1a34') }))
}

/** Carved lintel. The lower-case letters and the descender on the y are cut by hand. */
export function librarySign(p: Plate) {
  p.poly([2, 0, 39, 0, 41, 2, 41, 10, 39, 12, 2, 12, 0, 10, 0, 2], '#672e24', { lit: '#e9a454', shade: '#a46742' })
  p.dot(2, 5, '#edbd73')
  p.dot(38, 5, '#edbd73')
  const letters = [
    '#....#.#.......................',
    '#......#.......................',
    '#....#.###..#.##..##..#.##.#..#',
    '#....#.#..#.##......#.##...#..#',
    '#....#.#..#.#.....###.#....#..#',
    '#....#.#..#.#....#..#.#.....###',
    '####.#.###..#.....###.#.......#',
    '............................##.',
  ]
  letters.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') p.dot(5 + x, 2 + y, '#fff1b0') }))
}

/** The owner's bicycle, a black and white cat and the flowers beside each door. */
export function bicycle(p: Plate) {
  for (const x of [5, 18]) {
    p.ply((i, j) => Math.abs(Math.hypot(i - x - 0.5, j - 10.5) - 4) < 0.6, '#afa099')
    p.dot(x, 10, WOOD_L)
  }
  const frame = '#4ab6a9'
  p.line(5, 10, 9, 5, frame)
  p.line(5, 10, 11, 10, frame)
  p.line(8, 3, 11, 10, frame)
  p.line(9, 5, 16, 5, frame)
  p.line(16, 5, 11, 10, frame)
  p.line(15, 2, 18, 10, frame)
  p.dot(6, 2, WOOD, 5, 2)
  p.dot(14, 1, WOOD_L, 4)
}

export function stoopCat(p: Plate) {
  p.disc(5, 6, 4, 2, '#fff1d5', { shade: '#be9a99' })
  p.dot(5, 2, '#fff1d5', 5, 5)
  p.dot(5, 1, INK, 2, 3)
  p.dot(9, 1, INK, 1, 2)
  p.dot(6, 4, INK)
  p.dot(8, 4, INK)
  p.line(4, 7, 0, 7, INK)
  p.line(0, 7, 0, 4, INK)
}

export function geranium(p: Plate) {
  p.poly([1, 5, 9, 5, 8, 10, 2, 10], '#c06447', { lit: '#f2ad6b', shade: '#762d39' })
  p.disc(5, 4, 5, 2.5, '#316346', { lit: '#88a65b' })
  for (const x of [1, 4, 7]) {
    const y = x === 4 ? 0 : 2
    p.dot(x, y, '#df4165', 2, 2)
    p.dot(x, y, '#ffc1a4')
  }
}
