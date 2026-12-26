/**
 * The rooms of the older world, dressed: the town's houses, the hut, the shop, the cave, MOSSA's cottage, the Shrine and the
 * two labs. Their walls and what stands on their floors are the tiles' own (`../wallPrint.ts`, `../../props.ts`); here is
 * what hangs on the walls: a few cards in the Paperwood's inks (`pw/`), flat on the wall and on nobody's way.
 *
 * In a dungeon the cards belong to their room and are put away while the hero is north of it: that wall is cut down
 * then, and what hangs on it would stand in the picture.
 */
import type { ZoneBuildContext, ZonePropModule } from './types'
import { furnishMossa } from './mossaHome'
import { type Art, Cards, type StandOpts } from './pw/cards'
import { I } from './pw/inks'
import { mountPw } from './pw/stage'
import { type Beat, furnishDeep } from './rooms/deep'
import { board, crystals, deadBank, foam, glass, herbs, hissGlass, lanterns, mast, type Motif, pane, prismPlan, reelBank, scopes, sign, tank } from './rooms/pieces'

/** The height of a house's walls, and where the foot of what hangs in a dungeon is. */
const WALL = 1.48
const FOOT = 0.08

/** Flat against a back wall whose foot is at `z`: its left edge at `x`, `y` over the floor. */
function hang(cards: Cards, a: Art, x: number, z: number, y: number, o: { chunk?: string; off?: number; tall?: number } = {}) {
  const w = a.w / 16
  const h = o.tall ?? a.h / 16
  const at = z + (o.off ?? 0.03)
  cards.quad(a, [x, y + h, at], [x, y, at], [x + w, y, at], [x + w, y + h, at], { bare: 0, chunk: o.chunk })
}
/** The same on a side wall, its middle at `z`. */
function hangSide(cards: Cards, a: Art, east: boolean, x: number, z: number, y: number) {
  const w = a.w / 32
  const h = a.h / 16
  if (east) cards.quad(a, [x - 0.03, y + h, z - w], [x - 0.03, y, z - w], [x - 0.03, y, z + w], [x - 0.03, y + h, z + w], { bare: 0 })
  else cards.quad(a, [x + 0.03, y + h, z + w], [x + 0.03, y, z + w], [x + 0.03, y, z - w], [x + 0.03, y + h, z - w], { bare: 0 })
}
/** Standing on top of the back wall. */
const onWall = (cards: Cards, a: Art, x: number, o: Partial<StandOpts> = {}) => cards.stand(a, { x, z: 0.86, y: WALL, thick: 1, bare: 0, ...o })

function windows(ctx: ZoneBuildContext, cards: Cards, west: readonly number[], east: readonly number[]) {
  for (const [side, zs] of [[false, west], [true, east]] as const) zs.forEach((z, i) => {
    hangSide(cards, pane(i * 7 + (side ? 40 : 11)), side, side ? ctx.cols - 1 : 1, z, 0.3)
    ctx.addLight({ x: side ? ctx.cols - 1.7 : 1.7, y: z, z: 0.7, r: 2.6, color: '#ff9a8a', a: 0.3, sideBBoost: 1.2 })
  })
}

const HOUSES: Record<string, (ctx: ZoneBuildContext, cards: Cards) => void> = {
  radio(ctx, cards) {
    onWall(cards, sign('ON AIR', I.redL, I.redD), 4)
    onWall(cards, mast(), 7.4)
    for (const east of [false, true]) hangSide(cards, foam(), east, east ? ctx.cols - 1 : 1, 3.6, 0.42)
    ctx.addLight({ x: 4, y: 1.4, z: 1.9, r: 3, color: '#ff5a5a', a: 0.5, pulseAmp: 0.1, pulseHz: 0.7 })
  },
  home(ctx, cards) {
    windows(ctx, cards, [5.2], [5.2])
    const i = ctx.state.map.tiles.indexOf('~')
    const [x, y] = [i % ctx.cols, Math.floor(i / ctx.cols)]
    // (Its two tiles of floor are the water it stands in.)
    cards.stand(tank(), { x: x + 1, z: y + 0.98, y: 0, thick: 2, bare: 0 })
    ctx.addLight({ x: x + 1, y: y + 1.2, z: 0.6, r: 2.8, color: '#5cd8f0', a: 0.5, pulseAmp: 0.08, pulseHz: 0.4 })
  },
  library: (ctx, cards) => windows(ctx, cards, [3.4, 5.9], [3.4, 5.9]),
  vip(ctx, cards) {
    onWall(cards, sign('VIP LOUNGE', I.magL, I.redD), 7.6)
    onWall(cards, sign('BAR', I.cyaL, I.cyaD), 13.5)
    ctx.addLight({ x: 7.6, y: 1.4, z: 1.9, r: 4, color: '#ff6cc8', a: 0.4 })
    ctx.addLight({ x: 13.5, y: 1.4, z: 1.9, r: 3.4, color: '#7cf8f8', a: 0.35 })
  },
  nightarcade(ctx, cards) {
    onWall(cards, sign('ARCADE II', I.cyaL, I.cyaD), 8.5)
    onWall(cards, lanterns(68, 3), 3.4, { thick: 0 })
    onWall(cards, lanterns(68, 3), 13.6, { thick: 0 })
    ctx.addLight({ x: 8.5, y: 1.4, z: 1.9, r: 4.4, color: '#7cf8f8', a: 0.45 })
    ctx.addLight({ x: 3.4, y: 1.5, z: 1.7, r: 3.2, color: '#ff80c4', a: 0.36, pulseAmp: 0.06, pulseHz: 0.6, phase: 0 })
    ctx.addLight({ x: 13.6, y: 1.5, z: 1.7, r: 3.2, color: '#ffca72', a: 0.36, pulseAmp: 0.06, pulseHz: 0.6, phase: 2 })
  },
  hut(ctx, cards) {
    cards.stand(prismPlan(), { x: 1.95, z: 1.6, y: 0.7, thick: 1, bare: 0 })
    windows(ctx, cards, [4.6], [5.9])
    ctx.addLight({ x: 2, y: 1.9, z: 1.4, r: 3, color: '#fff0c8', a: 0.4 })
  },
  shop(ctx, cards) {
    onWall(cards, lanterns(188, 8), 7, { thick: 0 })
    for (let i = 0; i < 4; i++) ctx.addLight({ x: 2.5 + i * 3, y: 1.6, z: 1.6, r: 3.2, color: i % 2 ? '#ff80c4' : '#ffca72', a: 0.36, pulseAmp: 0.06, pulseHz: 0.6, phase: i })
  },
  cave(ctx, cards) {
    const at: ReadonlyArray<readonly [number, number, 0 | 1]> = [[1.45, 1.8, 0], [12.55, 1.8, 1], [6.5, 1.8, 1], [7.55, 1.75, 0]]
    at.forEach(([x, z, k], i) => {
      cards.stand(crystals(i + 3, k ? [I.magL, I.vi3, I.vi1] : [I.cyaL, I.cyaD, I.vi1]), { x, z, y: WALL, thick: 1, bare: 0, flip: i % 2 === 1 })
      ctx.addLight({ x, y: z + 0.7, z: 1.5, r: 3.4, color: k ? '#e08cff' : '#52e8ff', a: 0.4, pulseAmp: 0.12, pulseHz: 0.5, phase: i })
    })
  },
  mossa(ctx, cards) {
    hang(cards, herbs(), 3, 1, 0.56, { off: 0.08 })
    windows(ctx, cards, [3.6], [3.6])
    furnishMossa(ctx)
  },
}

/** The Shrine's back walls: what glass is in which room (its cell), and at which tiles of it. */
const GLASS: ReadonlyArray<readonly [cell: string, x: number, motif: Motif, tint: 'cyan' | 'rose' | 'amber']> = [
  ['1,3', 2.9, 'note', 'cyan'], ['1,3', 10.9, 'note', 'rose'],
  ['1,2', 2.9, 'reel', 'cyan'], ['1,2', 10.9, 'reel', 'rose'],
  ['1,1', 2.9, 'crown', 'amber'], ['1,1', 10.9, 'crown', 'amber'],
  ['0,1', 2.4, 'sword', 'rose'], ['0,1', 11.4, 'sword', 'rose'],
  ['0,2', 3, 'prism', 'cyan'], ['0,2', 11, 'prism', 'cyan'],
  ['0,3', 6.9, 'note', 'amber'],
  ['2,2', 3, 'reel', 'cyan'], ['2,2', 11, 'reel', 'cyan'],
  ['2,3', 3, 'sword', 'amber'], ['2,3', 11, 'sword', 'amber'],
]
const TINT = { cyan: '#5cf4ff', rose: '#ff70c0', amber: '#ffc45c' } as const

function shrine(ctx: ZoneBuildContext, cards: Cards) {
  const { w, h } = ctx.def.cell!
  for (const [cell, x, motif, tint] of GLASS) {
    const [cx, cy] = cell.split(',').map(Number) as [number, number]
    hang(cards, glass(motif, tint), cx * w + x, cy * h + 1, FOOT, { chunk: cell })
    ctx.addLight({ x: cx * w + x + 1.06, y: cy * h + 1.7, z: 0.7, r: 3, color: TINT[tint], a: 0.42, pulseAmp: 0.05, pulseHz: 0.4, phase: x })
  }
  // The king's own room: three windows, and what he is made of in all of them.
  for (const [x, wide] of [[2.3, 58], [7, 32], [10.1, 58]] as const) {
    hang(cards, hissGlass(wide, wide < 40), w + x, 1, FOOT, { chunk: '1,0' })
    ctx.addLight({ x: w + x + wide / 32, y: 1.8, z: 0.8, r: 3.6, color: wide < 40 ? '#ffc45c' : '#b8a0e8', a: 0.42, pulseAmp: 0.16, pulseHz: 3.1, phase: x })
  }
}

/** The labs: machines in the wall wherever there is wall for them and nothing tall before it. */
function lab(ctx: ZoneBuildContext, cards: Cards) {
  const { def, cols, rows } = ctx
  const { w, h } = def.cell!
  const tile = (x: number, y: number) => def.rows[y]?.[x] ?? '#'
  const free = (x0: number, x1: number, y: number) => {
    for (let x = x0; x <= x1; x++) if (tile(x, y) !== '#' || '#MnI'.includes(tile(x, y + 1))) return false
    return true
  }
  for (let cy = 0; cy * h < rows; cy++) for (let cx = 0; cx * w < cols; cx++) {
    const chunk = `${cx},${cy}`
    const x = cx * w
    const y = cy * h
    const dead = ctx.mapId === 'deep2' || def.cells?.[chunk]?.mood === 'static'
    // (The rift fills the middle of the twins' wall.)
    const rift = ctx.mapId === 'deep2' && chunk === '1,0'
    // (The lights a certain mother hung are all there is on hers.)
    if (ctx.mapId === 'deep1' && chunk === '0,0') continue
    const n = cx + cy * 2 + ctx.mapId.length
    for (const [i, from] of (rift ? [1.95, 12.2] : [2.1, 10.1]).entries()) {
      if (!free(x + Math.floor(from), x + Math.floor(from + (rift ? 1.8 : 3.7)), y)) continue
      const seed = n * 5 + i * 3
      const a = dead ? deadBank(seed, rift ? 30 : 60) : [reelBank, scopes, board][(n + i * 2) % 3]!(seed)
      hang(cards, a, x + from, y + 1, FOOT, { chunk })
      ctx.addLight({ x: x + from + a.w / 32, y: y + 1.8, z: 0.7, r: 3.4, color: dead ? '#b08cf0' : ['#ffb86c', '#7dffb0', '#ffd27a'][(n + i * 2) % 3]!, a: 0.4, pulseAmp: 0.07, pulseHz: 1.9, phase: seed })
    }
  }
}

const LABS = new Set(['lab1', 'lab1b', 'deep1', 'deep2'])

export const roomsZone: ZonePropModule = {
  id: 'rooms',
  matches: mapId => mapId in HOUSES || mapId === 'shrine' || LABS.has(mapId),
  build(ctx) {
    const cards = new Cards(ctx.groundY, () => 0)
    const beats = new Map<string, Beat>()
    if (LABS.has(ctx.mapId)) { lab(ctx, cards); furnishDeep(ctx, cards, beats) }
    else if (ctx.mapId === 'shrine') shrine(ctx, cards)
    else HOUSES[ctx.mapId]!(ctx, cards)
    const { meshes } = mountPw(ctx, cards, null)
    const cell = ctx.def.cell
    if (!cell) return
    const rooms = [...meshes].map(([key, mesh]) => ({ mesh, y: Number(key.split(',')[1]) * cell.h, beat: beats.get(key) }))
    ctx.addAnimator((u) => { for (const r of rooms) r.mesh.visible = r.y <= u.s.zone.y && (!r.beat || r.beat(r.mesh, u)) })
  },
}
