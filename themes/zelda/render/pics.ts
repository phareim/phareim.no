/**
 * How the figures that come with the far maps are drawn (`../dungeonChunk.ts`): the painter (`renderer.ts`) keeps
 * tables that start empty, and the chunk fills them as it loads. A foe's or a person's picture is one value in a file of
 * its own (`foes/`, `folk/`), so nobody touches the painter to draw one.
 *
 * Without a word here a foe is drawn as `<kind>_0`, `<kind>_1`, `<kind>_hurt`, `<kind>_tell`, and a person as
 * `<look>_0`, `<look>_1`, as every older one is. Units: a `G` is in classic px, `x` the figure's middle and `feet`
 * the ground under it; a light is in tiles (`tiles.ts` `Light`). Every view of the game draws through these, the
 * paper one included (it takes the drawing and stands it up as a card), so draw upright and never ask which view it is.
 */
import type { Enemy, EnemyKind, GameState, NpcLook, Rect } from '../types'
import type { ChartArt } from './chartPaper'
import type { Ink, SideKit } from './side'
import type { Once } from './once'
import type { Light } from './tiles'

export type G = CanvasRenderingContext2D

/**
 * How a picture goes out that somebody switches off, seconds: shut to a line, the line to a dot and the dot gone. One
 * pair of numbers for all that do it: the STATIC KING, the televisions behind him, a sun.
 */
export const OUT = { line: 0.2, dot: 0.4 } as const

/** What a picture may ask for while it draws. */
export interface PicKit {
  /** The painter's clock (s), and true when nothing may move for show. */
  time: number
  reduced: boolean
  s: GameState
  /** Side B is up: then. */
  sideB: boolean
  lights: Light[]
  /** A sprite with its feet at (x, y): mirrored, white (struck), stretched, or as a plain shape in one colour. */
  put(g: G, name: string, x: number, y: number, flip?: boolean, flash?: boolean, sx?: number, sy?: number, color?: string): void
  /** Text in the pixel font, its middle at x. */
  text(g: G, text: string, x: number, y: number, color: string, rim?: string): void
  /** Map tiles to this drawing's px, for what a figure does somewhere else (a word on the floor, a thread to a wall). */
  px(x: number, y: number): { x: number; y: number }
}

/** Something of a foe's that stands apart from it: at (x, y) in tiles, drawn like a figure. */
/** `foot`: how far under (x, y) it touches the floor, tiles (none: 6 px, as a person does). */
export interface Standing { x: number; y: number; foot?: number; big?: boolean; draw(g: G, x: number, feet: number): void }

export interface FoePic {
  /** Its sprite now, in place of the names above. `f` is the idle frame (0 or 1), `hurt` true while it is struck. */
  frame?(e: Enemy, k: { f: number; hurt: boolean; time: number }): { name: string; flip: boolean }
  /** The names above with this in place of the kind (a person and a foe of one name need two). */
  prefix?: string
  /** It flies: it bobs, 6 px over its shadow. */
  flies?: boolean | ((e: Enemy) => boolean)
  /** Not to be seen now: nothing of it is drawn, its bar neither (one that is `gone`, `FoeBrain`, never is). */
  hidden?(e: Enemy, s: GameState): boolean
  /** Its light. */
  light?(e: Enemy, k: PicKit): Light | Light[] | null
  /** Drawn before it and after it, at its feet. */
  under?(g: G, e: Enemy, x: number, feet: number, k: PicKit): void
  over?(g: G, e: Enemy, x: number, feet: number, k: PicKit): void
  /** Drawn in place of its sprite (a body of many parts). `flash`: white now. Shadow, light, bar and `under`/`over` stay. */
  draw?(g: G, e: Enemy, x: number, feet: number, k: PicKit & { flash: boolean }): void
  /**
   * What of it lies flat on the floor now (a body behind a head): painted on the ground, under everything that stands
   * and under the stencils (`floorMarks.ts`), for a camera at (cx, cy) px. Null while nothing does: the ground is
   * painted anew every frame that something lies on it.
   */
  floor?(e: Enemy, time: number): ((g: G, cx: number, cy: number) => void) | null
  /** What else of it stands in the room, each at a place of its own, in with everybody else by depth. */
  more?(e: Enemy, k: PicKit): Standing[]
  /**
   * It falls its own way: what is seen in place of the white pop, the poof and the sparks every other foe goes in, `t`
   * seconds after the blow (`Enemy.deathT`, which stops when the engine is done counting; Infinity: it fell before he
   * came). Asked every frame for as long as he is in the room with it, so what is left lying is told here too; null
   * when there is nothing. (To take over from the body without a step: `foot: e.r + 1 / 16` at the foe's own place.)
   */
  fall?(e: Enemy, k: PicKit & { t: number }): Standing[] | null
  /** How tall its `draw` stands, px, where that is more than its sprite: the bar rides over it. */
  tall?: number
  /** The moment is its own: the camera leaves the hero and goes to it, in a room wider than the screen, and back after. A number: not to it but to this x (tiles). */
  holds?(e: Enemy, s: GameState): boolean | number
  /** On a wide screen, how far (tiles) the picture lifts its eyes while it speaks: for one who stands taller than what is seen of him from the door. */
  lift?: number
  /** The hero is part of its picture just now, drawn by `more`: his own sprite is left out. */
  hero?(e: Enemy, s: GameState): boolean
  /** Its pink mark while `ai.tell` runs is its own: the painter's `!` is left out. */
  tells?: true
}

export interface FolkPic {
  /** Drawn in place of `<look>_<f>`. */
  draw?(g: G, x: number, feet: number, k: PicKit & { f: number; flip: boolean }): void
  light?(x: number, y: number, k: PicKit): Light | Light[] | null
  /** Larger than a person: a view that gives each thing a cell gives it a large one. */
  big?: boolean
  /** No blob of shadow under it. */
  flat?: boolean
}

const FOES = new Map<EnemyKind, FoePic>()
const FOLK = new Map<NpcLook, FolkPic>()

export const foePic = (kind: EnemyKind): FoePic | undefined => FOES.get(kind)
export const folkPic = (look: NpcLook): FolkPic | undefined => FOLK.get(look)

export function addFoePics(more: Partial<Record<EnemyKind, FoePic>>) {
  for (const [k, v] of Object.entries(more)) FOES.set(k as EnemyKind, v)
}
export function addFolkPics(more: Partial<Record<NpcLook, FolkPic>>) {
  for (const [k, v] of Object.entries(more)) FOLK.set(k as NpcLook, v)
}

/** The colours a side map's blocks, sky and silhouettes wear, and what is painted behind and in front of them. */
export interface SideScene {
  ink?: Partial<Ink>
  /** Over the plain backdrop of a room, under its blocks: `z` is the room in tiles, `k.g` clipped to it. */
  back?(k: SideKit, s: GameState, z: Rect): void
  /** Over the blocks, under the figures. */
  front?(k: SideKit, s: GameState): void
  /** The map is left: the pictures of it go. */
  leave?(): void
}
const SCENES = new Map<string, SideScene>()
/** By map id. */
export const sideScene = (map: string): SideScene | undefined => SCENES.get(map)
export function addSideScenes(more: Record<string, SideScene>) {
  for (const [k, v] of Object.entries(more)) SCENES.set(k, v)
}

/** The maps charted in materials of their own (`worldMap.ts`), over their look's table, which keeps the fog, the ghost and the tab. */
const CHARTS = new Map<string, ChartArt>()
export const chartArt = (map: string): ChartArt | undefined => CHARTS.get(map)
export function addChartArt(more: Record<string, ChartArt>) {
  for (const [k, v] of Object.entries(more)) CHARTS.set(k, v)
}

/** Optional 2× die-cut standee portrait hook registered lazily by `sideActors.ts` / `sideStageChunk.ts` so `bookPage.ts` stays off `/`. */
export type SideFolkPicFn = (name: string, flip: boolean, flash?: boolean, tint?: string) => { c: HTMLCanvasElement; ax: number; ay: number } | null
let sideFolkPicImpl: SideFolkPicFn | null = null
export function setSideFolkPic(fn: SideFolkPicFn | null): void { sideFolkPicImpl = fn }
export function getSideFolkPic(name: string, flip: boolean, flash = false, tint?: string) {
  return sideFolkPicImpl ? sideFolkPicImpl(name, flip, flash, tint) : null
}

/** One frame of the ending: the named picture (`FinaleStep.picture`), and how long it has stood. */
export interface FinaleFrame {
  picture: string
  /** Seconds this picture has stood, which one of how many it is, and the painter's clock. */
  t: number
  at: number
  of: number
  time: number
  reduced: boolean
  s: GameState
  /** The size of the canvas, in px of the picture's own (`screenGrid`; a phone's is narrow and tall). */
  w: number
  h: number
}
/** Draws over the world and under the words, on a clear layer: what it leaves unpainted, the world shows through. */
export type FinalePainter = (g: G, f: FinaleFrame) => void

const painters: Record<string, FinalePainter> = {}
/** The painter of a map's ending, once it has come: each ending is a chunk of its own. */
export const finalePainter = (map: string): FinalePainter | null => painters[map] ?? null
export function setFinalePainter(map: string, p: FinalePainter) { painters[map] = p }

/** One frame of the rockets over the NIGHT MARKET (`newyear.ts`). */
export interface NewYearFrame {
  s: GameState
  n: NonNullable<GameState['newYear']>
  /** The painter's clock, s. */
  time: number
  reduced: boolean
  /** The picture, in the world's own pixels, and where on it a place in the world is (tiles, and how high over the ground). */
  w: number
  h: number
  /** How much of its top is the phone's own (a notch). */
  top: number
  at: (x: number, y: number, z?: number) => { x: number; y: number }
  /** Who stands in it: his feet there, and the place itself. */
  folk: ReadonlyArray<{ x: number; y: number; at: { x: number; y: number } }>
}
export interface NewYearPic {
  /** The frame's lamps, taken down; and the stars' own. */
  light(lights: Light[], s: GameState, reduced: boolean): void
  /** Over the finished world and under the hearts. */
  paint(g: G, f: NewYearFrame): void
  folk: Partial<Record<NpcLook, FolkPic>>
}
let newYear: NewYearPic | null = null
export const newYearPic = (): NewYearPic | null => newYear
export function setNewYearPic(p: NewYearPic) { newYear = p; addFolkPics(p.folk) }

/** Lazy cut-paper snowfall painter for Riddle Grove's ONCE (`render/once.ts`), loaded on demand so it stays off `/`. */
export type OnceMaker = (seed: number, field: { x: number; y: number; w: number; h: number }, stones: ReadonlyArray<readonly [number, number]>) => Once
let makeOnce: OnceMaker | null = null
export const onceMaker = (): OnceMaker | null => makeOnce
export function setOnceMaker(fn: OnceMaker) { makeOnce = fn }
