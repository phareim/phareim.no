/**
 * The woods of the Paper Theatre: every tree tile ('T') of an outdoor map, as one cut-paper lightbox.
 *
 * `forestSheets.ts` cuts the mass of a wood into stacked sheets, `forestTrees.ts` draws the trees along its edge,
 * `forestInk.ts` holds the colours of each look, `forestMaterial.ts` the shader. This module puts them on the stage:
 * one ink atlas a map (the trees, then the 16 × 16 px blocks of the sheets that can be seen), one merged mesh a chunk
 * of 16 × 16 tiles. The leaves and the sway are in the vertex shader.
 *
 * `terrain.ts` calls `build` when a map is entered or its tiles change, and leaves the tile 'T' to this module. A whole
 * wood takes most of a second to print, so `build` prints what can be seen from where one stands, and `more`, called
 * every frame, a piece of the rest at a time, always the piece nearest the camera, until all of it is there.
 */
import * as THREE from 'three'
import { forestLook, forestPalette, INK, leafInk, Leaf, LeafTone, sheetInk, Sheet, type ForestLook, type TreeKind } from './forestInk'
import { createForestMaterials, inkTexture, type ForestMaterials } from './forestMaterial'
import { cutsIn, drift, printSheets, PX, readWood, rnd, SHEET_Y, spruceland, type Wood } from './forestSheets'
import { treeBook, type LowKind } from './forestTrees'

const CHUNK = 16
/** What `more` prints at a time (tiles, square), and how long it may go on in one frame (ms). */
const PIECE = 8
const BUDGET = 5
/**
 * What the picture holds, tiles, on a screen that is wide and on one held upright (`stage.ts` lays the camera; a tree's crown is added):
 * how near the map's sides, top and foot its middle comes, how far south of the hero that is, and how far one sees from there: to
 * either side in the upper half and in the lower, up the map, down it.
 */
const SEEN = {
  wide: { side: 9, top: 6.5, foot: 5.5, below: 0, up: 15, down: 12, north: 14, south: 8 },
  tall: { side: 4, top: 9, foot: 6, below: 1.8, up: 9, down: 6.5, north: 18, south: 11 },
} as const
const ATLAS_W = 1024
/** A block with its rim repeated two texels out, so no edge ever reads its neighbour. */
const CELL = PX + 4

/**
 * Tiles in a wood where a set-piece stands (`zones/`): no tree grows there and the sheets keep off it.
 * By map id.
 */
const KEPT_CLEAR: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>> = {
  // The hubs' teeth (`zones/pw/wood.ts`), the roller, the scissors, the clip and the pin.
  paperwood: [
    [26, 23], [20, 27], [32, 27], [20, 32], [32, 32], [26, 36], [26, 37],
    [67, 25], [68, 25], [72, 25], [73, 25], [66, 27], [67, 27], [74, 27], [75, 27], [67, 33], [68, 33], [73, 33], [74, 33],
    ...tiles(77, 55, 4, 3), ...tiles(14, 55, 6, 3), ...tiles(33, 4, 5, 2), ...tiles(60, 4, 2, 2),
  ],
}

function tiles(x: number, y: number, w: number, h: number): Array<readonly [number, number]> {
  return Array.from({ length: w * h }, (_, i) => [x + (i % w), y + Math.floor(i / w)] as const)
}

/**
 * How unprinted a map's wood is at a tile corner, 0 (printed) to 1 (white card and pencil lines): by map id. In the
 * Paperwood it is the two blank ends of the tape, THE LEADER and THE RUN-OUT. The wood is cut again when the tiles it touches answer differently.
 */
export const UNPRINTED: Record<string, (x: number, y: number) => number> = {
  paperwood: blank([78, 44, 18, 16], [0, 39, 20, 21]),
}

/** Blank inside the rectangles, the print coming in over the last few tiles inside their rims. */
function blank(...rects: ReadonlyArray<readonly [x: number, y: number, w: number, h: number]>) {
  return (x: number, y: number) => {
    let k = 0
    for (const [rx, ry, w, h] of rects) {
      // (The map's own rim is no edge of the print.)
      const d = Math.min(rx > 0 ? x - rx : 99, ry > 0 ? y - ry : 99, rx + w < 96 ? rx + w - x : 99, ry + h < 60 ? ry + h - y : 99)
      k = Math.max(k, Math.min(1, d / 4))
    }
    return k
  }
}

export interface ForestInput {
  mapId: string
  look: string | undefined
  cols: number
  rows: number
  isTree(col: number, row: number): boolean
  /** A drop (`../drop.ts`): no tree stands between it and whoever looks. */
  isHole(col: number, row: number): boolean
  groundY(col: number, row: number): number
  /** See `UNPRINTED`. It arrives in printer's dots; leave it out and everything is printed. */
  unprinted?: ((x: number, y: number) => number) | null
  /** Where the hero stands, tiles: what is seen from there is printed first. Left out, everything is printed at once. */
  focus?: { x: number; y: number }
  /** The screen is taller than it is wide: there is less to see to either side, and more down the map. */
  tall?: boolean
}

export interface ForestCounts { meshes: number; triangles: number; blocks: number; trees: number; plants: number; atlasH: number; /** What `build` took. */ ms: number; /** Chunks still to come. */ waiting: number }

export interface PaperForest {
  build(input: ForestInput): void
  /** Print on, if there is anything left to print. `focus` as in `ForestInput`. */
  more(renderer: THREE.WebGLRenderer, focus: { x: number; y: number }): void
  clear(): void
  dispose(): void
  readonly counts: ForestCounts
}

/** One planted thing: which art, where its foot stands (tiles), how far it sways. */
export interface Planted { art: number; x: number; z: number; sway: number; low: boolean }

const pick = <K extends string>(weights: ReadonlyArray<readonly [K, number]>, k: number): K => {
  let sum = 0
  for (const w of weights) sum += w[1]
  let t = k * sum
  for (const w of weights) { t -= w[1]; if (t <= 0) return w[0] }
  return weights[weights.length - 1]![0]
}

const LOW_PLANTS: ReadonlyArray<readonly [LowKind, number]> = [['fern', 0.36], ['bush', 0.26], ['grass', 0.16], ['sapling', 0.08], ['caps', 0.09], ['stump', 0.035], ['loop', 0.015]]

/** What grows on a tree tile, if anything stands there. Deterministic by tile. `byHole`: a drop begins this many tiles north of it, or beside it (1); 0 none. */
export function plantAt(wood: Wood, look: ForestLook, col: number, row: number, clear: boolean, byHole = 0): Planted | null {
  const book = treeBook()
  const t = (x: number, y: number) => wood.is(Math.max(0, Math.min(wood.cols - 1, x)), Math.max(0, Math.min(wood.rows - 1, y)))
  const n = t(col, row - 1)
  const s = t(col, row + 1)
  const e = t(col + 1, row)
  const w = t(col - 1, row)
  const corner = !t(col - 1, row - 1) || !t(col + 1, row - 1) || !t(col - 1, row + 1) || !t(col + 1, row + 1)
  const deep = wood.plain((col + 0.5) * PX, (row + 0.5) * PX)
  const k = rnd(col, row, 1)
  const px = (rnd(col, row, 2) - 0.5) * 5
  const x = col + 0.5 + Math.round(px) / PX
  // With open ground to the north it stands back in its own tile, so whoever walks there shows over its crown.
  const z = n ? row + 0.62 + (rnd(col, row, 3) - 0.5) * 0.18 : row + (s ? 0.94 : 0.88) + (rnd(col, row, 3) - 0.5) * 0.1
  const lowPlant = (): Planted => ({ art: book.low(pick(LOW_PLANTS, rnd(col, row, 5)), rnd(col, row, 6)), x, z: z + 0.1, sway: 0, low: true })
  if (clear) return null
  if (byHole) return byHole > 1 && k < 0.6 ? lowPlant() : null
  // In a hollow: its own lamp's mushrooms, and nothing tall between them and whoever looks in from the south.
  const mx = (col + 0.5) * PX
  const my = (row + 0.5) * PX
  for (const o of wood.hollows) {
    if (Math.floor(o.x / PX) === col && Math.floor(o.y / PX) === row) return { art: book.low('caps', (o.hue + 0.5) / 3), x: o.x / PX, z: o.y / PX + 0.1, sway: 0, low: true }
    if (Math.abs(mx - o.x) < 26 && my > o.y - 12 && my < o.y + 60) return null
  }

  // How much wood lies behind it decides how tall it may be: a crown never covers more of the road north of it
  // than the old ones did.
  let behind = 0
  while (behind < 3 && t(col, row - 1 - behind) && t(col - 1, row - 1 - behind) && t(col + 1, row - 1 - behind)) behind++
  const lone = !(n && s) && !(e && w) && deep < 12
  const edge = !n || !s || !e || !w
  let grows: number
  if (lone) grows = 0.97
  else if (!s) grows = 0.66
  else if (!e || !w) grows = 0.6
  else if (!n) grows = 0.5
  else if (corner) grows = 0.36
  // A thin wood is all trees; a big one has a spruce through its roof now and then.
  else if (deep < 30) grows = 0.42
  else if (deep < 90) grows = 0.045
  else return null
  if (k > grows) return edge && rnd(col, row, 4) < 0.85 ? lowPlant() : null

  const inner = !edge && !corner
  const cx = (col + 0.5) * PX
  const cy = (row + 0.5) * PX
  const sprucy = spruceland(cx, cy) ? 4.5 : 0.45
  const birchy = drift(cx, cy, 130, 43) > 0.6 ? 4 : 0.5
  const moony = drift(cx, cy, 96, 7) > 0.56 ? 4 : 0.35
  const g = look.trees
  const kind = pick<TreeKind>([
    ['round', g.round], ['moon', g.moon * moony], ['spruce', g.spruce * sprucy], ['birch', g.birch * birchy],
    ['flame', g.flame], ['bare', g.bare], ['ember', g.ember], ['reel', g.reel],
  ], rnd(col, row, 8))
  const size = inner && deep >= 30 ? 2 : Math.min(behind, rnd(col, row, 9) < 0.42 ? 2 : 1)
  return { art: book.tree(inner && deep >= 30 && kind !== 'flame' ? 'spruce' : kind, size, rnd(col, row, 10)), x, z, sway: kind === 'birch' ? 0.05 : 0.035, low: false }
}

/** Loose leaves, 3 px each. */
const LEAFLETS: ReadonlyArray<readonly [readonly string[], number]> = [
  [['.##', '###', '##.'], leafInk(Leaf.Birch, LeafTone.High)],
  [['.##.', '####', '.##.'], leafInk(Leaf.Round, LeafTone.High)],
  [['.##', '##.'], INK.sparkM],
  [['###', '###'], INK.cut],
]

interface Slot { u: number; v: number; w: number; h: number }

class CardBuilder {
  pos: number[] = []
  norm: number[] = []
  uv: number[] = []
  at: number[] = []
  idx: number[] = []
  /** Corners in the order top left, bottom left, bottom right, top right; `v` runs down the texture. */
  quad(p: readonly number[], nx: number, ny: number, nz: number, u0: number, v0: number, u1: number, v1: number, blank: readonly number[], tint: number, topSway: number, sway: number, phase: number) {
    const i = this.pos.length / 3
    for (let k = 0; k < 12; k++) this.pos.push(p[k]!)
    for (let k = 0; k < 4; k++) {
      this.norm.push(nx, ny, nz)
      this.at.push(blank[k]!, tint, k === 0 || k === 3 ? topSway : sway, phase)
    }
    this.uv.push(u0, v0, u0, v1, u1, v1, u1, v0)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aForest', new THREE.Float32BufferAttribute(this.at, 4))
    g.setIndex(this.idx)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}

/** The ink atlas: trees on shelves at the top, sheet blocks under them. */
class Atlas {
  bytes = new Uint8Array(ATLAS_W * 1024)
  private x = 0
  private y = 0
  private shelf = 0
  room(w: number, h: number): Slot {
    if (this.x + w > ATLAS_W) { this.x = 0; this.y += this.shelf; this.shelf = 0 }
    this.shelf = Math.max(this.shelf, h)
    while ((this.y + this.shelf) * ATLAS_W > this.bytes.length) {
      const more = new Uint8Array(this.bytes.length * 2)
      more.set(this.bytes)
      this.bytes = more
    }
    const s = { u: this.x, v: this.y, w, h }
    this.x += w
    return s
  }
  /** Start a new shelf. */
  turn() { this.x = 0; this.y += this.shelf; this.shelf = 0 }
  /** The first row something new may come in. */
  get row() { return this.y }
  get height() { return Math.max(4, this.y + this.shelf) }
}

/** One chunk of a wood being printed: its pieces, and the mesh when they are done. */
interface Job { x: number; y: number; pieces: Array<readonly [number, number]>; b: CardBuilder }
interface Run { atlas: Atlas; jobs: Job[]; print(job: Job, x: number, y: number, size: number): void; finish(job: Job): void }

export function createPaperForest(parent: THREE.Group): PaperForest {
  const root = new THREE.Group()
  root.name = 'paper-forest'
  parent.add(root)
  let mats: ForestMaterials | null = null
  let ink: THREE.DataTexture | null = null
  let meshes: THREE.Mesh[] = []
  let key = ''
  let lookKey: string | null = null
  const counts: ForestCounts = { meshes: 0, triangles: 0, blocks: 0, trees: 0, plants: 0, atlasH: 0, ms: 0, waiting: 0 }
  let run: Run | null = null
  /** The atlas's bytes, as something to copy rows out of. */
  let source: THREE.DataTexture | null = null

  function clear(): void {
    for (const m of meshes) { root.remove(m); m.geometry.dispose() }
    meshes = []
    ink?.dispose()
    ink = null
    run = null
    source = null
    mats?.setInk(null)
    key = ''
  }

  function build(input: ForestInput): void {
    const { cols, rows, isTree } = input
    // The wood as it stands: a cut bush or an opened door changes nothing here.
    let h = 2166136261
    let trees = 0
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (isTree(x, y)) { trees++; h = Math.imul(h ^ (y * cols + x + 1), 16777619); if (input.unprinted) h = Math.imul(h ^ Math.round(input.unprinted(x, y) * 16), 16777619) }
    const next = `${input.mapId}:${cols}:${trees}:${h >>> 0}`
    if (next === key) return
    clear()
    key = next
    counts.meshes = counts.triangles = counts.blocks = counts.trees = counts.plants = counts.atlasH = counts.ms = counts.waiting = 0
    if (!trees) return
    const t0 = performance.now()

    const look = forestLook(input.look)
    mats ??= createForestMaterials()
    if (lookKey !== (input.look ?? '')) { lookKey = input.look ?? ''; mats.setPalette(forestPalette(look)) }

    const clearTiles = KEPT_CLEAR[input.mapId] ?? []
    const isClear = new Set(clearTiles.map(([x, y]) => y * cols + x))
    const wood = readWood(cols, rows, isTree, clearTiles)
    const cuts = cutsIn(wood)
    const atlas = new Atlas()
    const book = treeBook()
    const blankAt = (x: number, y: number) => (input.unprinted ? Math.max(0, Math.min(1, input.unprinted(x, y))) : 0)

    // The trees' cards. Rows run down the texture, so a card is stored from its top.
    const store = (px: Uint8Array, w: number, hh: number): Slot => {
      const s = atlas.room(w + 2, hh + 2)
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) atlas.bytes[(s.v + 1 + y) * ATLAS_W + s.u + 1 + x] = px[(hh - 1 - y) * w + x]!
      return { u: s.u + 1, v: s.v + 1, w, h: hh }
    }
    const cards = book.arts.map(a => a.plies.map(p => store(p.px, p.w, p.h)))
    const leaflets = LEAFLETS.map(([rowsOf, c]) => {
      const w = rowsOf[0]!.length
      const px = new Uint8Array(w * rowsOf.length)
      rowsOf.forEach((r, y) => { for (let x = 0; x < w; x++) if (r[x] === '#') px[(rowsOf.length - 1 - y) * w + x] = c })
      return store(px, w, rowsOf.length)
    })
    atlas.turn()

    const tilt = (10 * Math.PI) / 180
    const lean = Math.sin(tilt)
    const up = Math.cos(tilt)
    const TALL = 1.25 / PX

    const print = ({ b }: Job, x0: number, y0: number, size: number) => {
      printSheets(wood, cuts, look, x0, y0, size, (sheet, col, row, src, stride, off) => {
        const s = atlas.room(CELL, CELL)
        const edge = sheetInk(sheet, Sheet.Edge)
        let rim = false
        for (let y = 0; y < CELL; y++) {
          const sy = Math.max(0, Math.min(PX - 1, y - 2))
          for (let x = 0; x < CELL; x++) {
            const c = src[off + sy * stride + Math.max(0, Math.min(PX - 1, x - 2))]!
            if (c === edge) rim = true
            atlas.bytes[(s.v + y) * ATLAS_W + s.u + x] = c
          }
        }
        counts.blocks++
        const y = input.groundY(Math.min(cols - 1, col), Math.min(rows - 1, row)) + SHEET_Y[sheet]!
        const blank = [blankAt(col, row), blankAt(col, row + 1), blankAt(col + 1, row + 1), blankAt(col + 1, row)]
        const lay = (h2: number, tint: number) => b.quad(
          [col, h2, row, col, h2, row + 1, col + 1, h2, row + 1, col + 1, h2, row],
          0, 1, 0, s.u + 2, s.v + 2, s.u + 2 + PX, s.v + 2 + PX, blank, tint, 0, 0, 0,
        )
        lay(y, 1)
        // The thickness of the card: the same cut again, one pixel down, in its own shade.
        if (rim) lay(y - (sheet === 0 ? 0.05 : 0.09), 0.5)
      })
    }
    const finish = ({ b, x: cx, y: cy }: Job) => {
      for (let row = cy; row < Math.min(rows, cy + CHUNK); row++) {
        for (let col = cx; col < Math.min(cols, cx + CHUNK); col++) {
          if (!wood.is(col, row)) continue
          let byHole = 0
          for (let q = 3; q; q--) if ([-1, 0, 1].some(d => input.isHole(col + d, row - q) || (q === 1 && input.isHole(col + d, row)))) byHole = q
          const p = plantAt(wood, look, col, row, isClear.has(row * cols + col), byHole)
          if (!p) continue
          if (p.low) counts.plants++
          else counts.trees++
          const foot = input.groundY(col, row) + SHEET_Y[0]! - 0.02
          const art = book.arts[p.art]!
          const v = blankAt(p.x, p.z)
          const blank = [v, v, v, v]
          const phase = rnd(col, row, 12)
          const total = art.h * TALL * up
          art.plies.forEach((ply, i) => {
            const s = cards[p.art]![i]!
            const x0 = p.x + ply.x / PX
            const x1 = x0 + ply.w / PX
            const lo = ply.y * TALL
            const hi = (ply.y + ply.h) * TALL
            const z = p.z + ply.z
            b.quad(
              [x0, foot + hi * up, z - hi * lean, x0, foot + lo * up, z - lo * lean, x1, foot + lo * up, z - lo * lean, x1, foot + hi * up, z - hi * lean],
              0, lean, up, s.u, s.v, s.u + s.w, s.v + s.h, blank, 1, p.sway * Math.min(1, (hi * up) / total), p.sway * Math.min(1, (lo * up) / total), phase,
            )
          })
          // Now and then a leaf lets go.
          if (!p.low && rnd(col, row, 13) < 0.16) {
            const s = leaflets[Math.floor(rnd(col, row, 14) * leaflets.length)]!
            const x0 = p.x + (rnd(col, row, 15) - 0.5) * 0.9
            const y0 = foot + total * 0.8
            const z0 = p.z + 0.3
            b.quad([x0, y0 + s.h * TALL, z0, x0, y0, z0, x0 + s.w / PX, y0, z0, x0 + s.w / PX, y0 + s.h * TALL, z0],
              0, lean, up, s.u, s.v, s.u + s.w, s.v + s.h, blank, 1, 1.0001 + total * 0.8, 1.0001 + total * 0.8, phase)
          }
        }
      }
      if (!b.idx.length) return
      const mesh = new THREE.Mesh(b.geometry(), mats!.card)
      mesh.name = `paper-forest-${meshes.length}`
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.customDepthMaterial = mats!.depth
      root.add(mesh)
      meshes.push(mesh)
      counts.triangles += b.idx.length / 3
      counts.meshes = meshes.length
    }

    const jobs: Job[] = []
    const f = input.focus
    const seen = input.tall ? SEEN.tall : SEEN.wide
    const inSight = (hero: { x: number; y: number }, x: number, y: number) => {
      const midX = Math.max(seen.side, Math.min(cols - seen.side, hero.x))
      const midY = Math.max(seen.top, Math.min(rows - seen.foot, hero.y + seen.below))
      const wide = y < midY ? seen.up : seen.down
      return x < midX + wide && x + CHUNK > midX - wide && y < midY + seen.south && y + CHUNK > midY - seen.north
    }
    for (let y = 0; y < rows; y += CHUNK) {
      for (let x = 0; x < cols; x += CHUNK) {
        if (!wood.any(x, y, CHUNK, CHUNK)) continue
        const job: Job = { x, y, pieces: [], b: new CardBuilder() }
        if (!f || inSight(f, x, y)) { print(job, x, y, CHUNK); finish(job); continue }
        for (let py = y; py < Math.min(rows, y + CHUNK); py += PIECE) for (let px = x; px < Math.min(cols, x + CHUNK); px += PIECE) if (wood.any(px, py, PIECE, PIECE)) job.pieces.push([px, py])
        jobs.push(job)
      }
    }
    counts.atlasH = atlas.height
    // Room for the rest, by what the first of it took: when that is not enough, `more` makes a new sheet of twice the size.
    const share = jobs.length / (jobs.length + Math.max(1, meshes.length))
    source = null
    ink = sheetOf(atlas, jobs.length ? atlas.height + Math.ceil((atlas.height / (1 - share) - atlas.height) * 1.15) + 256 : atlas.height)
    mats.setInk(ink)
    if (jobs.length) run = { atlas, jobs, print, finish }
    counts.waiting = jobs.length
    counts.ms = Math.round(performance.now() - t0)
  }

  function sheetOf(atlas: Atlas, high: number): THREE.DataTexture {
    const bytes = new Uint8Array(ATLAS_W * high)
    bytes.set(atlas.bytes.subarray(0, Math.min(atlas.bytes.length, bytes.length, ATLAS_W * atlas.height)))
    return inkTexture(bytes, ATLAS_W, high)
  }

  const from = new THREE.Box2()
  const to = new THREE.Vector2()
  function more(renderer: THREE.WebGLRenderer, focus: { x: number; y: number }): void {
    if (!run || !ink || !mats) return
    const { atlas, jobs } = run
    const row = atlas.row
    const t0 = performance.now()
    const done: Job[] = []
    do {
      let at = 0
      let least = Infinity
      jobs.forEach((j, i) => { const d = Math.max(Math.abs(j.x + CHUNK / 2 - focus.x) / 1.5, Math.abs(j.y + CHUNK / 2 - focus.y)); if (d < least) { least = d; at = i } })
      const job = jobs[at]
      if (!job) break
      const piece = job.pieces.pop()
      if (piece) run.print(job, piece[0], piece[1], PIECE)
      if (!job.pieces.length) { jobs.splice(at, 1); done.push(job) }
    } while (performance.now() - t0 < BUDGET)

    // The new rows go up before the cards that show them.
    const high = atlas.height
    counts.atlasH = high
    if (high > ink.image.height) {
      ink.dispose()
      ink = sheetOf(atlas, high * 2)
      mats.setInk(ink)
    } else if (high > row) {
      const bytes = atlas.bytes
      if (source?.image.data !== bytes) source = inkTexture(bytes, ATLAS_W, bytes.length / ATLAS_W)
      from.min.set(0, row)
      from.max.set(ATLAS_W, high)
      renderer.copyTextureToTexture(source!, ink, from, to.set(0, row))
    }
    for (const j of done) run.finish(j)
    counts.waiting = jobs.length
    if (!jobs.length) { run = null; source = null }
  }

  return {
    build,
    more,
    clear,
    counts,
    dispose() {
      clear()
      mats?.dispose()
      mats = null
      lookKey = null
      parent.remove(root)
    },
  }
}
