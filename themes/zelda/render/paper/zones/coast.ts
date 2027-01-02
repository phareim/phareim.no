/**
 * What stands about on the coast besides its tiles: figures cut from paper (`foes/cutout.ts`), each with a line of ink
 * and a cream edge, 16 px to a tile, leaning back as the trees and the lamps do. Boats and lanterns on the water, lights
 * along the pier, a roof over each of the market's tables, and something on some of the ridges in town. Pictures only:
 * nothing here is in anybody's way, and nothing is solid that the map does not say is.
 *
 * All of them are on one sheet and wear one material. What stands still is one mesh a chunk of the map; what moves has its
 * own and moves a pixel at a time. Bundled with `/`: a figure is a few lines, not a shape in space.
 */
import * as THREE from 'three'
import { dither, INK, Plate } from '../../foes/cutout'
import { eavesOf, ridgeOf } from '../atlas8bit'
import { createPaperDepthMaterial, createPaperStandeeMaterial } from '../paperShader'
import { DAY, DAY_LENGTH } from '../../../engine/day'
import { SIGNS, SIGN_Z, STAIRS, STAIR_MID, TERRACE, signX, signs as front } from '../../../world/stairs'
import { graves } from './coast/graves'
import { SIGN_LIT, bicycle, buildHouseTop, geranium, librarySign, profileSign, stoopCat } from './house'
import type { ZoneBuildContext, ZonePropModule } from './types'

const PX = 16
const TILT = (10 * Math.PI) / 180
/** Seen from above a thing looks shorter than it is. */
const TALL = 1.18
const EDGE = '#f6efe2'
const SHEET_W = 256

/** Inks that burn: they are seen in the dark. */
const LIT = new Set(['#ffffff', '#fff1b0', '#ffd23f', '#ffb13f', '#ff2fa0', '#ff8ad0', '#ff6cc8', '#3ff0ff', '#5cf8e0', '#6ff6ff', '#a8fbff', '#58ff9a', '#c8ffd8'])

interface Cut { u: number; v: number; w: number; h: number }
type Draw = (p: Plate) => void

const WOOD = '#6a4432'
const WOOD_L = '#a8704c'
/** A bulb or a paper lantern's colours: heart, skin, shade. */
const AMBER = ['#fff1b0', '#ffb13f', '#c4642c'] as const
const PINK = ['#ffffff', '#ff8ad0', '#b8347c'] as const
const CYAN = ['#ffffff', '#3ff0ff', '#1f7f9c'] as const
type Glow = readonly [string, string, string]

const lantern = (p: Plate, x: number, y: number, [heart, skin, low]: Glow) => {
  p.disc(x, y, 3.6, 3.8, (i, j) => (Math.abs(i + 0.5 - x) < 1.4 && Math.abs(j + 0.5 - y) < 2 ? heart : j % 3 === 1 ? low : skin), { shade: low })
  p.dot(x - 1.5, y - 5, INK, 3, 1)
  p.dot(x - 1.5, y + 4, INK, 3, 1)
}
/** A string from (0, y) to (w, y) with lanterns on it. */
const string = (p: Plate, w: number, y: number, sag: number, hues: readonly Glow[]) => {
  const at = (x: number) => y + sag * (1 - ((x - w / 2) / (w / 2)) ** 2)
  for (let x = 0; x < w; x++) p.dot(x, at(x), INK, 1, 2)
  hues.forEach((hue, i) => {
    const x = Math.round(((i + 1) * w) / (hues.length + 1))
    lantern(p, x, at(x) + 6, hue)
  })
}
const post = (p: Plate, x: number, y: number, h: number) => p.poly([x, y, x + 3, y, x + 3, y + h, x, y + h], (_, j) => (j % 7 === 3 ? INK : WOOD), { lit: WOOD_L })

/** A boat folded from a sheet of newsprint. */
const boat = (sail: string, sailD: string): Draw => (p) => {
  p.poly([12, 0, 19, 11, 5, 11], (x, y) => (x > 9 ? (dither(x, y, (x - 12) / 9) ? sailD : sail) : (x + y) % 4 === 0 ? '#cfc2b4' : '#f0e4d2'), { shade: sailD })
  p.poly([0, 9, 7, 12, 17, 12, 24, 9, 19, 18, 5, 18], (x, y) => (y > 15 ? '#b8a898' : y % 2 && x % 5 < 3 ? '#cfc2b4' : '#f0e4d2'), { lit: '#fff6e6', shade: '#8f7f80' })
}
/** A lantern set on the water, in a cup of paper petals. */
const lotus = ([heart, skin, low]: Glow): Draw => (p) => {
  p.disc(8, 6, 3.6, 5, (x, y) => (Math.hypot(x - 7.5, y - 6.5) < 2.4 ? heart : skin), { shade: low })
  for (const [a, b] of [[0, 5], [16, 11]] as const) p.poly([a, 6, b, 8, 8, 13, a ? 14 : 2, 12], skin, { lit: heart, shade: low })
  p.poly([8, 7, 12, 12, 8, 14, 4, 12], skin, { lit: heart, shade: low })
}
/**
 * What floats and what grows in the water: a boat's or a lantern's hue is its third number. The sun in Mirror Lake
 * leaves dark water round them (`../lakeSun.ts`), so both go by `drift`.
 */
export const BOATS = [[16.8, 32.6, 0], [24.6, 35.4, 1], [13.3, 36.9, 2], [27.2, 39.4, 0], [20.4, 12.9, 2], [131.6, 38.8, 1]] as const
export const LOTUSES = [[118.4, 11.2, 0], [119.9, 10.3, 1], [124.4, 34.4, 1], [137.2, 34.3, 0], [123.4, 40.2, 2], [136.3, 39.4, 1]] as const
export const REEDS = [[120.4, 33.6], [138.6, 36.7], [121.4, 40.6], [135.2, 41.7], [128.3, 32.6], [3.6, 30.4], [2.9, 33.8]] as const
/** How far to the side the `i`th of them afloat (the boats, then the lanterns) is at `t`, pixels. */
export const drift = (i: number, t: number) => Math.round(Math.sin(t * 0.21 + i * 2.3) * 9)

const reeds: Draw = (p) => {
  for (const [x, y, lean, head] of [[4, 5, -2, 1], [8, 0, 0, 1], [12, 7, 2, 0], [15, 3, 1, 1], [1, 11, -1, 0]] as const) {
    p.limb(x + lean, y + 5, x, 22, 0.6, 1, '#3f9478', { lit: '#86d09a' })
    if (head) p.limb(x + lean, y + 1, x + lean, y + 5, 1.2, 1.2, '#8a4c30', { lit: '#c98a5a' })
  }
}
const grave: Draw = (p) => {
  p.poly([2, 17, 9, 17, 10, 21, 1, 21], '#4e446b', { lit: '#8f86b8', shade: '#33284f' })
  p.poly([4, 11, 7, 11, 7, 17, 4, 17], '#4e446b', { lit: '#8f86b8' })
  p.poly([1, 4, 10, 4, 9, 11, 2, 11], (x, y) => (Math.hypot(x - 5, (y - 8) * 0.8) < 1.6 ? '#ffffff' : Math.hypot(x - 5, (y - 7) * 0.7) < 2.9 ? '#58ff9a' : '#124a3a'), { shade: '#33284f' })
  p.poly([5.5, 0, 11, 4, 0, 4], '#5f5480', { lit: '#8f86b8' })
}
/** A post by the pier with its lantern out over the water, to the left or the right of it. */
const pierLight = (hue: Glow, right: boolean): Draw => (p) => {
  const at = right ? 0 : 11
  p.poly([1, 2, 13, 2, 13, 4, 1, 4], WOOD, { lit: WOOD_L })
  lantern(p, right ? 9 : 5, 12, hue)
  p.dot(right ? 8 : 4, 5, INK, 1, 2)
  post(p, at, 0, 30)
}
const posted = (hues: readonly Glow[]): Draw => (p) => {
  string(p, 80, 3, 5, hues)
  post(p, 0, 0, 24)
  post(p, 77, 0, 24)
}
/** A market table's roof, and what lies under it: tapes in rows, or a boombox. */
const stall = (cloth: string, clothD: string, wares: Draw): Draw => (p) => {
  post(p, 2, 6, 30)
  post(p, 31, 6, 30)
  wares(p)
  p.poly([4, 0, 32, 0, 36, 8, 0, 8], x => (Math.floor(x / 5) % 2 ? '#f0e4d2' : cloth), { shade: clothD })
  for (let x = 0; x < 36; x += 5) p.poly([x, 9, x + 5, 9, x + 4, 12, x + 1, 12], Math.floor(x / 5) % 2 ? '#d8c8bc' : clothD, { ink: null })
}
const TAPES = ['#ff2fa0', '#3ff0ff', '#ffd23f', '#58ff9a', '#c59bff']
const tapes: Draw = (p) => {
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3 + (row > 0 ? 1 : 0); i++) {
    const x = 7 + i * 6 - (row > 0 ? 1 : 0)
    const y = 16 + row * 5
    p.poly([x, y, x + 5, y, x + 5, y + 4, x, y + 4], '#2a2140', { lit: '#6a5a94' })
    p.dot(x + 1, y + 1, TAPES[(row * 3 + i) % 5]!, 3, 1)
    p.dot(x + 1, y + 2, '#e8dcc8'); p.dot(x + 3, y + 2, '#e8dcc8')
  }
}
const boombox: Draw = (p) => {
  p.line(9, 17, 26, 17, INK, 1); p.dot(9, 17, INK, 1, 3); p.dot(26, 17, INK, 1, 3)
  p.poly([7, 20, 29, 20, 29, 31, 7, 31], '#4a3f74', { lit: '#8f86b8', shade: '#241a3a' })
  for (const x of [11.5, 24.5]) p.disc(x, 26, 3, 3, (i, j) => (Math.hypot(i + 0.5 - x, j - 25.5) < 1.4 ? '#ff8ad0' : (i + j) % 2 ? '#1c1430' : '#33284f'))
  p.poly([16, 24, 20, 24, 20, 28, 16, 28], '#ffb13f'); p.dot(17, 26, INK); p.dot(19, 26, INK)
  p.dot(15, 22, '#3ff0ff', 6, 1)
}
/** On the arcade's ridge: who came down first. `step`: his other foot. */
const invader = (step: boolean): Draw => (p) => {
  post(p, 7, 16, 8)
  post(p, 16, 16, 8)
  const rows = step
    ? ['..#.....#..', '#..#...#..#', '#.#######.#', '###.###.###', '###########', '.#########.', '..#.....#..', '.#.......#.']
    : ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...']
  p.poly([0, 0, 26, 0, 26, 18, 0, 18], '#1c1030', { lit: '#5a4a86', shade: '#0b0616' })
  rows.forEach((r, j) => { for (let i = 0; i < 11; i++) if (r[i] === '#') p.dot(2 + i * 2, 1 + j * 2, j < 3 ? '#ff8ad0' : '#ff2fa0', 2, 2) })
}
/** On Night Market Arcade II's ridge: a neon arcade joystick rocking side to side beside twin buttons. */
const joystick = (right: boolean): Draw => (p) => {
  post(p, 7, 16, 8)
  post(p, 16, 16, 8)
  p.poly([0, 0, 26, 0, 26, 18, 0, 18], '#1c1030', { lit: '#5a4a86', shade: '#0b0616' })
  const bx = right ? 11 : 7
  p.dot(bx, 2, '#ff2fa0', 4, 4); p.dot(bx, 2, '#ff8ad0', 2, 2)
  p.dot(right ? 11 : 9, 6, '#3ff0ff', 2, 5)
  p.dot(5, 11, '#3ff0ff', 10, 4); p.dot(7, 12, '#a8fbff', 6, 1)
  p.dot(18, 8, right ? '#ffd23f' : '#58ff9a', 4, 3)
  p.dot(18, 13, right ? '#58ff9a' : '#ffd23f', 4, 3)
}
const chimney: Draw = (p) => {
  p.poly([2, 4, 12, 4, 12, 20, 2, 20], (x, y) => (y % 3 === 0 || (x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 ? '#5a1c2c' : dither(x, y, 0.2) ? '#8f3a40' : '#a8504a'), { lit: '#d8806c', shade: '#5a1c2c' })
  p.poly([0, 0, 14, 0, 14, 4, 0, 4], '#6a5a7c', { lit: '#b8a8c8', shade: '#3a2c50' })
}
/** The lamp each side of the head of the stairs. */
const stairLantern: Draw = (p) => {
  post(p, 4, 10, 16)
  lantern(p, 5.5, 6, AMBER)
}
/** Overlapping curls without the dark cut-paper outline of solid things. */
const smoke: Draw = p => {
  for (let y = 0; y < 14; y++) {
    const x = 3 + Math.round(2 * Math.sin(0.36 * y))
    const w = y < 2 || y > 11 ? 3 : 5
    p.dot(x, y, '#b6abc9', w)
    p.dot(x + w - 1, y, '#887da7')
  }
}
/** A cassette as long as a man, over the shop that sells them (`sideB`: flipped Side-B cyan/magenta label). */
const cassette = (sideB: boolean): Draw => (p) => {
  post(p, 5, 18, 8)
  post(p, 24, 18, 8)
  p.poly([0, 0, 32, 0, 32, 20, 0, 20], sideB ? '#1a1a42' : '#33284f', { lit: sideB ? '#5cf8e0' : '#8f86b8', shade: sideB ? '#0e0c28' : '#1c1430' })
  p.poly([3, 3, 29, 3, 29, 14, 3, 14], (_, y) =>
    sideB
      ? (y < 5 ? '#3ff0ff' : y > 11 ? '#ff2fa0' : '#1e2860')
      : (y < 5 ? '#ff2fa0' : y > 11 ? '#3ff0ff' : '#f0e4d2'),
  )
  p.poly([8, 6, 24, 6, 24, 11, 8, 11], '#1c1030', { ink: null })
  for (const x of [11.5, 20.5]) { p.disc(x, 8.5, 2.2, 2.2, sideB ? '#6ff6ff' : '#f0e4d2', { ink: null }); p.dot(x - 0.5, 8, INK) }
  if (sideB) { p.dot(26, 7, '#ff6cc8', 2, 1); p.dot(26, 9, '#ff6cc8', 2, 1) }
  else p.dot(4, 7, '#ffd23f', 2, 2)
  p.poly([8, 16, 24, 16, 26, 20, 6, 20], sideB ? '#121232' : '#241a3a', { ink: null })
}
const prism: Draw = (p) => {
  p.poly([3, 14, 9, 14, 11, 18, 1, 18], WOOD, { lit: WOOD_L })
  p.poly([6, 0, 12, 7, 6, 15, 0, 7], (x, y) => (x > 6 ? (y > 7 ? '#c4642c' : '#ffb13f') : y > 7 ? '#ffd23f' : '#fff1b0'))
}

/** G2 Home Glade Sundial: weathered violet-slate plinth + cream engraved dial + stone/brass gnomon (matches `finaleCoast.ts:390`). */
const sundial: Draw = (p) => {
  // Base step & weathered violet-slate column plinth
  p.poly([4, 21, 18, 21, 19, 24, 3, 24], '#362c58', { lit: '#6a5a9a', shade: '#22183c' })
  p.poly([6, 11, 16, 11, 16, 21, 6, 21], (x, y) => (y % 4 === 0 ? '#362c58' : x < 10 ? '#5b4e8c' : '#4a4078'), { lit: '#8a7ab8', shade: '#2c224a' })
  // Wide top stone slab + cream engraved dial face with dark ink hour ticks
  p.poly([1, 7, 21, 7, 21, 11, 1, 11], '#6a5a9a', { lit: '#a898d8', shade: '#362c58' })
  p.poly([3, 8, 19, 8, 19, 10, 3, 10], '#f0e2c6', { ink: null })
  for (const tx of [5, 8, 11, 14, 17]) p.dot(tx, 9, INK, 1, 1)
  // Triangular stone & brass gnomon fin rising above the dial plate
  p.poly([10, 0, 14, 7, 8, 7], (x) => (x === 10 ? '#ffd23f' : '#8a7ab8'), { lit: '#c4b8ee', shade: '#4a4078' })
}

/** Side-B 20:41 phosphor notch floating beside Home Glade's sundial rim (where the shadow stood forty years ago). */
const ghostDialMark: Draw = (p) => {
  p.dot(2, 2, '#5cf8e0', 5, 1)
  p.dot(3, 1, '#ffffff', 3, 1)
  p.dot(3, 3, '#ff6cc8', 3, 1)
}

export interface SundialShadow {
  /** Radians around the vertical axis: `-1.18` west (dawn) → `0` north (noon) → `+1.12` east (dusk 20:33). */
  angle: number
  /** Normalized shadow reach (0.45 short noon .. 1.0 long dusk/dawn). */
  length: number
  visible: boolean
  moon: boolean
  /** True before the Sun Prism (`daytime === null`), when the dial is frozen at 20:33 dusk. */
  stuck: boolean
}

export const SUNDIAL_AT = { x: 53.5, z: 30.2 } as const

/**
 * Pure G2 Home Glade sundial shadow kinematics:
 * - Pre-Prism (`daytime === null`): frozen rigidly at `20:33` dusk (`+1.12 rad`, full length).
 * - Post-Prism (`daytime !== null`): sweeps dawn (420) → short north noon (580) → east dusk (720/0),
 *   fading through twilight and returning as a faint cool moonlight shadow around midnight (140..320).
 */
export function sundialShadow(daytime: number | null): SundialShadow {
  if (daytime === null) return { angle: 1.12, length: 1.0, visible: true, moon: false, stuck: true }
  const t = ((daytime % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH
  if (t >= 390 || t <= 95) {
    // Unwrap daytime arc continuously across midnight/dusk wrap: 390 (early dawn) -> 580 (noon) -> 720 (dusk) -> 815 (blueEve)
    const lin = t < 390 ? t + DAY_LENGTH : t
    const u = Math.max(-1, Math.min(1, (lin - 580) / 140)) // -1 dawn, 0 noon, +1 dusk (720/0)
    const angle = u < 0 ? u * 1.18 : u * 1.12
    const length = 0.45 + 0.55 * u * u
    return { angle, length, visible: true, moon: false, stuck: false }
  }
  if (t >= 140 && t <= 320) {
    const u = (t - DAY.midnight) / 90 // -1 .. +1 across night
    return { angle: u * 0.85, length: 0.6 + 0.2 * u * u, visible: true, moon: true, stuck: false }
  }
  return { angle: 0, length: 0, visible: false, moon: false, stuck: false }
}

/** Phosphor Side-B cutout of Bo's 80s van parked on the beach behind him forty years ago. */
const ghostVan: Draw = (p) => {
  // Roof rack
  p.dot(8, 2, '#5cf8e0', 22, 1)
  p.dot(11, 3, '#5cf8e0', 1, 2); p.dot(26, 3, '#5cf8e0', 1, 2)
  // Boxy van body in phosphor indigo/cyan with scanline banding
  p.poly([4, 5, 30, 5, 35, 11, 37, 13, 37, 20, 3, 20, 3, 10], (x, y) => (y % 2 === 0 ? '#1e2860' : '#304a98'), { lit: '#6ff6ff', shade: '#101438' })
  // Windshield & side window
  p.poly([24, 7, 29, 7, 33, 12, 24, 12], '#6ff6ff', { lit: '#ffffff', shade: '#247aa4' })
  p.poly([8, 7, 21, 7, 21, 12, 8, 12], (x, y) => ((x + y) % 2 ? '#3ff0ff' : '#247aa4'), { lit: '#a8fbff' })
  // Stripe + glowing amber headlamp
  p.dot(4, 15, '#ff6cc8', 32, 1)
  p.dot(35, 14, '#ffd23f', 2, 3); p.dot(36, 14, '#ffffff', 1, 2)
  // Wheels
  for (const cx of [10.5, 29.5]) p.disc(cx, 20, 3.4, 3.4, '#101438', { lit: '#5cf8e0' })
  for (const cx of [10.5, 29.5]) p.disc(cx, 20, 1.5, 1.5, '#6ff6ff')
}

/** Ghost-era ferry skiff moored beside the pier on Side B (when the ferry still ran). */
const ghostFerry: Draw = (p) => {
  p.poly([12, 0, 14, 0, 14, 13, 12, 13], '#5cf8e0', { lit: '#ffffff' })
  p.poly([14, 2, 22, 6, 14, 10], (x, y) => (y % 2 ? '#ff8ad0' : '#5cf8e0'), { lit: '#ffffff' })
  p.poly([1, 11, 27, 11, 23, 19, 5, 19], (x, y) => (y % 2 ? '#26387a' : '#182252'), { lit: '#6ff6ff', shade: '#0e1230' })
  p.dot(7, 13, '#ffd23f', 2, 2); p.dot(18, 13, '#ffd23f', 2, 2)
}

/** Phosphor cassette-reel halo floating on Mirror Lake's surface on Side B. */
const ghostReelRing: Draw = (p) => {
  p.disc(12, 8, 10, 5.5, (x, y) => {
    const d = Math.hypot((x - 12) / 10, (y - 8) / 5.5)
    if (d < 0.42) return '#121840'
    return d > 0.84 ? '#6ff6ff' : (x + y) % 2 ? '#ff6cc8' : '#2c4690'
  })
}

/** Silent Side-B phosphor spirit lantern hovering near hidden woods groves (replaces literal arrow decals). */
const ghostLantern: Draw = (p) => {
  p.dot(5, 1, '#5cf8e0', 2, 2)
  p.poly([3, 3, 9, 3, 10, 11, 2, 11], (x, y) => ((x + y) % 2 ? '#243a78' : '#5cf8e0'), { lit: '#ffffff', shade: '#101438' })
  p.dot(4, 5, '#ffd23f', 4, 4); p.dot(5, 6, '#ffffff', 2, 2)
  p.dot(3, 11, '#ff6cc8', 6, 1)
  p.dot(5, 12, '#5cf8e0', 2, 3)
}

/** Build the Wildwood's Side-B phosphor ghost Troll Bridge spanning the ravine (non-solid visual echo). */
function dressWildwood(ctx: ZoneBuildContext): void {
  const w = 80
  const h = 32
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const edgeY = y === 0 || y === h - 1
    const rail = y === 1 || y === h - 2 || y === 3 || y === h - 4
    const plank = x % 6 === 0
    const dash = (x % 4) < 3
    if (edgeY && dash) { g.fillStyle = '#6ff6ff'; g.fillRect(x, y, 1, 1) }
    else if (rail && (x + y) % 2 === 0) { g.fillStyle = '#ff6cc8'; g.fillRect(x, y, 1, 1) }
    else if (plank && y > 3 && y < h - 4) { g.fillStyle = '#5cf8e0'; g.fillRect(x, y, 1, 1) }
    else if ((x + y) % 2 === 0 && y > 3 && y < h - 4) { g.fillStyle = '#243a7a'; g.fillRect(x, y, 1, 1) }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const mat = createPaperStandeeMaterial({
    map: tex,
    emissiveMap: tex,
    emissiveIntensity: 0.95,
    alphaTest: 0.4,
    fibreScale: 2,
    fibreStrength: 0.5,
    cutEdge: 0,
    wobble: 0,
  })
  const geo = new THREE.PlaneGeometry(5.0, 2.0)
  geo.rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(29.5, ctx.groundY(26.5, 38.5) + 0.04, 39.0)
  mesh.visible = false
  ctx.addDynamic(mesh)
  for (const r of [tex, mat, geo]) ctx.trackDisposable(r)
  ctx.addLight({ x: 29.5, y: 39.0, z: 0.7, r: 4.5, color: '#5cf8e0', a: 0.04, sideBBoost: 14 })
  // Silent Side-B phosphor accents framing the Old Pier Then-Bridge head (32.8, 43) and Radio Hill hollow seam (56.5, 9.5).
  ctx.addLight({ x: 32.8, y: 43.0, z: 0.75, r: 3.4, color: '#5cf8e0', a: 0.025, pulseAmp: 0.08, pulseHz: 0.85, sideBBoost: 16 })
  ctx.addLight({ x: 56.5, y: 9.5, z: 0.75, r: 2.9, color: '#ff8ad0', a: 0.025, pulseAmp: 0.08, pulseHz: 0.8, sideBBoost: 15 })
  ctx.addAnimator((u) => {
    const show = u.sideMix > 0.42
    mesh.visible = show
    if (show) mat.emissiveIntensity = u.reduced ? 0.95 : 0.82 + 0.18 * Math.sin(u.stopTime * 3.1)
  })
}

function dress(ctx: ZoneBuildContext): void {
  if (ctx.mapId === 'wildwood') {
    dressWildwood(ctx)
    return
  }
  // ---- The sheet ----
  const pix: string[] = []
  let sx = 0
  let sy = 0
  let shelf = 0
  const cut = (w: number, h: number, draw: Draw, edge: string | null = EDGE): Cut => {
    const p = new Plate(w + 4, h + 4, 2, 2)
    draw(p)
    if (sx + p.w > SHEET_W) { sx = 0; sy += shelf; shelf = 0 }
    const c = { u: sx, v: sy, w: p.w, h: p.h }
    p.px.forEach((ink, i) => {
      const x = i % p.w
      const y = Math.floor(i / p.w)
      const by = (a: number, b: number) => a >= 0 && b >= 0 && a < p.w && b < p.h && p.px[b * p.w + a]
      const c1 = ink ?? (by(x - 1, y) || by(x + 1, y) || by(x, y - 1) || by(x, y + 1) ? edge : null)
      if (c1) pix[(sy + y) * SHEET_W + sx + x] = c1
    })
    sx += p.w
    shelf = Math.max(shelf, p.h)
    return c
  }

  // ---- Where things go ----
  type Geo = { pos: number[]; norm: number[]; uv: number[]; idx: number[] }
  const still = new Map<string, Geo>()
  const loose: Array<{ geo: Geo; at: THREE.Vector3; mesh?: THREE.Mesh }> = []
  /** A figure with the middle of its foot at (x, y, z). */
  const lay = (g: Geo, c: Cut, x: number, y: number, z: number, scale = 1) => {
    const wide = c.w * scale / PX / 2
    const high = (c.h * scale / PX) * TALL
    const foot = y - scale / PX
    const n = g.pos.length / 3
    const [ty, tz] = [foot + high * Math.cos(TILT), z - high * Math.sin(TILT)]
    g.pos.push(x - wide, ty, tz, x - wide, foot, z, x + wide, foot, z, x + wide, ty, tz)
    for (let i = 0; i < 4; i++) g.norm.push(0, Math.sin(TILT), Math.cos(TILT))
    g.uv.push(c.u, c.v, c.u, c.v + c.h, c.u + c.w, c.v + c.h, c.u + c.w, c.v)
    g.idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const stand = (c: Cut, x: number, y: number, z: number, scale = 1) => {
    const key = `${x >> 4},${z >> 4}`
    let g = still.get(key)
    if (!g) still.set(key, (g = { pos: [], norm: [], uv: [], idx: [] }))
    lay(g, c, x, y, z, scale)
  }
  const float = (c: Cut, x: number, y: number, z: number) => {
    const o: (typeof loose)[number] = { geo: { pos: [], norm: [], uv: [], idx: [] }, at: new THREE.Vector3(x, y, z) }
    lay(o.geo, c, 0, 0, 0)
    loose.push(o)
    return o
  }
  const glow = (x: number, y: number, z: number, color: string, r: number, a: number) => ctx.addLight({ x, y, z, r, color, a, pulseAmp: 0.08, pulseHz: 0.7, phase: x, sideBBoost: 1.3 })

  // ---- On the water ----
  const SEA = -0.12
  const boats = [boat('#e8607c', '#b03a5c'), boat('#4fb8d8', '#2c7ca4'), boat('#f0b84c', '#b8782c')].map(d => cut(24, 19, d))
  const afloat = BOATS.map(([x, z, n]) => float(boats[n]!, x, SEA, z))
  const lotuses = [AMBER, PINK, CYAN].map(g => cut(16, 14, lotus(g)))
  const HUE = ['#ffb13f', '#ff8ad0', '#3ff0ff']
  for (const [x, z, n] of LOTUSES) {
    afloat.push(float(lotuses[n]!, x, SEA, z))
    glow(x, z + 0.2, 0.5, HUE[n]!, 2.4, 0.5)
  }
  const reed = cut(18, 23, reeds)
  for (const [x, z] of REEDS) stand(reed, x, SEA, z)

  // ---- Lights ----
  ;[31.5, 34.1, 36.7].forEach((z, i) => {
    for (const right of [false, true]) {
      const n = (i + (right ? 1 : 0)) % 3
      stand(cut(14, 30, pierLight([AMBER, PINK, CYAN][n]!, right)), right ? 21.5 : 19.5, SEA, z)
      glow(right ? 21.7 : 19.3, z + 0.2, 1, HUE[n]!, 2.8, 0.5)
    }
  })
  // From lamp to lamp: over the south edge of the square's pool (north of it they hang before the last step of the stairs), and behind the other basin.
  const over = cut(80, 16, p => string(p, 80, 0, 3, [AMBER, PINK, CYAN, PINK, AMBER]))
  for (const [x, z] of [[21, 14.5], [119, 9.5]] as const) {
    stand(over, x, 0.02, z)
    glow(x, z + 0.2, 0.8, '#ffb878', 3.2, 0.45)
  }
  const line = cut(80, 26, posted([PINK, AMBER, CYAN, AMBER, PINK]))
  for (const x of [120.6, 127.6]) {
    stand(line, x, 0.96, 0.62)
    glow(x, 1.3, 1.6, '#ff9cb0', 3.8, 0.55)
  }
  const spirit = cut(11, 21, grave)
  for (const [x, y, z] of [[136.2, 0.46, 4.9], [139.8, 0.46, 4.9], [133, 0.96, 11.3], [132.6, 0.96, 15.5]] as const) {
    stand(spirit, x, y, z)
    // (The light of one of them is the sign's.)
    if (x === 139.8) glow(138, 5.2, 3, '#ff8ad0', 4.4, 0.55)
    else glow(x, z + 0.3, y + 0.8, '#58ff9a', 3.4, 0.6)
  }
  const shrineFront = graves(ctx, { cut, stand, float })

  // ---- The market's tables ----
  const stalls = [cut(36, 36, stall('#ff2fa0', '#a82878', tapes)), cut(36, 36, stall('#2fa8c8', '#1f6f94', boombox))]
  for (const [i, x] of [114, 125].entries()) stand(stalls[i]!, x, ctx.groundY(x, 15.5), 15.36)

  // ---- On the ridges ----
  const roof = (col: number, row: number, c: Cut, x: number) => {
    const b = ctx.atlas.buildings.find(o => col >= o.x0 && col <= o.x1 && row >= o.y0 && row <= o.y1)
    if (!b) return null
    const r = ridgeOf(b)
    stand(c, x, r.y - 0.1, r.z - 0.05)
    return r
  }
  const stack = cut(14, 20, chimney)
  const chimneyX = 13.6
  const chim = roof(17, 5, stack, chimneyX)
  // The terrace on Petter's house, the front page's signs along the back of it, and the stairs down through the house
  buildHouseTop(ctx, glow)
  // The brass and wood plaque stands just proud of the eaves. Keep the
  // pavement clear of props at both portals, anchored to the real door tiles.
  const pot = cut(10, 10, geranium, INK)
  for (const b of ctx.atlas.buildings) {
    if (!b.terrace || b.doorCols[0] === undefined) continue
    const library = b.terrace === 'library'
    const x = b.doorCols[0] + 0.5
    const z = STAIRS.z1 + 0.3
    if (library) stand(cut(41, 12, librarySign, INK), x, eavesOf(b) - 0.61, z + 0.06, 0.75)
    else {
      stand(cut(24, 16, bicycle, INK), x - 2.65, 0.05, z + 0.2, 0.8)
      stand(cut(11, 8, stoopCat, INK), x + 0.88, 0.05, z + 0.15, 0.9)
    }
    stand(pot, x - 1.12, 0.05, z, 0.77)
    stand(pot, x + (library ? 1.12 : 1.62), 0.05, z, 0.77)
  }
  const boards = SIGNS.map(({ icon, color }, i) => [false, true].map(on => float(cut(22, 26, profileSign(icon, color, on)), signX(i), TERRACE.y, SIGN_Z)))
  const headLamp = cut(12, 26, stairLantern)
  // (Each stands in the gap between two signs, so it hides neither; its golden glow moves with it.)
  const headLamps = [-1, 1].map(side => {
    const x = STAIR_MID + side * front.gap
    const light = { x, y: STAIRS.z0 + 0.1, z: TERRACE.y + 0.8, r: 2.6, color: '#ffd23f', a: 0.5, pulseAmp: 0.08, pulseHz: 0.7, phase: x, sideBBoost: 1.3 }
    ctx.addLight(light)
    return { side, o: float(headLamp, x, TERRACE.y, STAIRS.z0 - 0.12), light }
  })
  const shop = ctx.atlas.buildings.find(o => o.x0 <= 114 && o.x1 >= 114 && o.y0 <= 3 && o.y1 >= 3)
  const shopTop = shop && ridgeOf(shop)
  const tapeSigns = shopTop
    ? [false, true].map(sideB => float(cut(32, 26, cassette(sideB)), 114.5, shopTop.y - 0.1, shopTop.z - 0.05))
    : []
  const hut = roof(46, 26, cut(12, 18, prism), 47)
  if (hut) glow(47, hut.z + 0.4, hut.y + 0.6, '#ffba48', 3, 0.5)
  const curl = cut(10, 14, smoke, null)
  const puffs = chim ? Array.from({ length: 3 }, () => float(curl, chimneyX, chim.y, chim.z - 0.1)) : []
  const arcade = ctx.atlas.buildings.find(o => o.hall === 'arcade')
  const top = arcade && ridgeOf(arcade)
  const alienX = arcade ? arcade.x0 + 1.4 : 0
  const signs = top ? [false, true].map(s => float(cut(26, 24, invader(s)), alienX, top.y - 0.1, top.z - 0.05)) : []
  if (top) glow(alienX, top.z + 0.5, top.y + 0.7, '#ff2fa0', 3.4, 0.5)
  const arcade2 = ctx.atlas.buildings.find(o => o.x0 <= 125 && o.x1 >= 125 && o.y0 <= 3 && o.y1 >= 3)
  const top2 = arcade2 && ridgeOf(arcade2)
  const signs2 = top2 ? [false, true].map(s => float(cut(26, 24, joystick(s)), 125.5, top2.y - 0.1, top2.z - 0.05)) : []
  if (top2) glow(125.5, top2.z + 0.5, top2.y + 0.7, '#3ff0ff', 3.4, 0.5)

  // ---- Home Glade Sundial (G2: frozen at 20:33 pre-Prism, sweeps with `daytime` once the sun moves) ----
  const dialY = ctx.groundY(SUNDIAL_AT.x, SUNDIAL_AT.z)
  stand(cut(22, 26, sundial), SUNDIAL_AT.x, dialY, SUNDIAL_AT.z)
  // Dynamic flat cut-paper shadow strip pivoting smoothly over the grass around the sundial's foot.
  const dialShadowGeo = new THREE.PlaneGeometry(0.24, 1.45)
  dialShadowGeo.rotateX(-Math.PI / 2)
  dialShadowGeo.translate(0, 0, -0.72)
  const dialShadowMat = new THREE.MeshBasicMaterial({ color: '#140a28', transparent: true, opacity: 0.56, depthWrite: false })
  const dialShadow = new THREE.Mesh(dialShadowGeo, dialShadowMat)
  dialShadow.position.set(SUNDIAL_AT.x, dialY + 0.035, SUNDIAL_AT.z - 0.05)
  dialShadow.castShadow = false
  dialShadow.renderOrder = 2
  ctx.addDynamic(dialShadow)
  ctx.trackDisposable(dialShadowGeo)
  ctx.trackDisposable(dialShadowMat)

  // ---- Side B ("then") phosphor echoes on the coast ----
  const sideBLoose: Array<{ geo: Geo; at: THREE.Vector3; mesh?: THREE.Mesh; bob?: number }> = []
  const floatB = (c: Cut, x: number, y: number, z: number, bob = 0) => {
    const o: (typeof sideBLoose)[number] = { geo: { pos: [], norm: [], uv: [], idx: [] }, at: new THREE.Vector3(x, y, z), bob }
    lay(o.geo, c, 0, 0, 0)
    sideBLoose.push(o)
    return o
  }
  // Side-B 20:41 phosphor mark on Home Glade's sundial dial face (forty years earlier)
  floatB(cut(9, 5, ghostDialMark), SUNDIAL_AT.x + 0.34, dialY + 0.88, SUNDIAL_AT.z + 0.05, 0)
  // Bo's parked van on the beach behind him (connecting Beach Bo to Under the Pond)
  floatB(cut(38, 24, ghostVan), 35.4, ctx.groundY(35.4, 30.8), 30.8, 0)
  ctx.addLight({ x: 35.4, y: 31.1, z: 0.8, r: 3.4, color: '#5cf8e0', a: 0.03, sideBBoost: 18 })
  // Ghost-era ferryboat tied up at the pier's end
  floatB(cut(28, 20, ghostFerry), 18.2, SEA, 36.2, 1)
  ctx.addLight({ x: 18.2, y: 36.2, z: 0.7, r: 3.0, color: '#ff8ad0', a: 0.03, sideBBoost: 16 })
  // Phosphor tape-reel ring floating at the north rim of Mirror Lake
  floatB(cut(24, 16, ghostReelRing), 133.0, SEA, 32.0, 2)
  ctx.addLight({ x: 133.0, y: 32.0, z: 0.6, r: 3.2, color: '#5cf8e0', a: 0.03, sideBBoost: 16 })
  // Silent Side-B phosphor spirit lantern hovering beside the hidden Whisper Woods grove (`ow.woods.sideb`)
  floatB(cut(12, 16, ghostLantern), 52.6, ctx.groundY(52.6, 4.1) + 0.35, 4.1, 3)
  ctx.addLight({ x: 52.6, y: 4.1, z: 0.85, r: 3.4, color: '#5cf8e0', a: 0.025, sideBBoost: 18 })

  // ---- Print it ----
  const H = sy + shelf
  const sheet = (ink: (c: string) => string | null) => {
    const canvas = document.createElement('canvas')
    canvas.width = SHEET_W
    canvas.height = H
    const g = canvas.getContext('2d')!
    pix.forEach((c, i) => {
      const at = ink(c)
      if (!at) return
      g.fillStyle = at
      g.fillRect(i % SHEET_W, Math.floor(i / SHEET_W), 1, 1)
    })
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    ctx.trackDisposable(t)
    return t
  }
  const map = sheet(c => c)
  const mat = createPaperStandeeMaterial({ map, emissiveMap: sheet(c => (LIT.has(c) || c === SIGN_LIT ? c : null)), emissiveIntensity: 0.9, fibreScale: 1.6, fibreStrength: 0.75, cutEdge: 0.4, wobble: 0 })
  const depth = createPaperDepthMaterial(map, 0.5, 0)
  ctx.trackDisposable(mat)
  ctx.trackDisposable(depth)
  const mesh = (g: Geo) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.norm, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv.map((v, i) => (i % 2 ? 1 - v / H : v / SHEET_W)), 2))
    geo.setIndex(g.idx)
    geo.computeBoundingSphere()
    ctx.trackDisposable(geo)
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = m.receiveShadow = true
    m.customDepthMaterial = depth
    ctx.addDynamic(m)
    return m
  }
  for (const g of still.values()) mesh(g)
  for (const o of loose) { o.mesh = mesh(o.geo); o.mesh.position.copy(o.at) }
  for (const o of sideBLoose) { o.mesh = mesh(o.geo); o.mesh.position.copy(o.at); o.mesh.visible = false; o.mesh.castShadow = false }
  for (const o of puffs) o.mesh!.castShadow = false

  // ---- What moves, a pixel at a time ----
  const px = (v: number) => Math.round(v) / PX
  ctx.addAnimator((u) => {
    const t = u.reduced ? 0 : u.stopTime
    const isB = u.sideMix > 0.45
    shrineFront(u)
    afloat.forEach((o, i) => o.mesh!.position.set(o.at.x + drift(i, t) / PX, o.at.y + px(Math.sin(t * 1.1 + i * 1.7) * 0.9), o.at.z))
    const popY = u.reduced ? 1 : u.sideMix < 0.44 ? 0.38 : u.sideMix < 0.56 ? 0.72 : 1
    sideBLoose.forEach((o) => {
      const show = u.sideMix > 0.36
      o.mesh!.visible = show
      if (!show) return
      o.mesh!.scale.set(1, popY, 1)
      if (o.bob) o.mesh!.position.set(o.at.x, o.at.y + px(Math.sin(t * 1.0 + o.bob * 2.1) * 1.1), o.at.z)
    })
    tapeSigns.forEach((o, i) => { o.mesh!.visible = i === (isB ? 1 : 0) })
    const dial = sundialShadow(u.s.daytime)
    dialShadow.visible = dial.visible
    if (dial.visible) {
      dialShadow.rotation.y = -dial.angle
      dialShadow.scale.set(1, 1, dial.length)
      dialShadowMat.color.set(dial.moon ? (isB ? '#3ff0ff' : '#283668') : isB ? '#1a2058' : '#140a28')
      dialShadowMat.opacity = dial.moon ? (isB ? 0.42 : 0.32) : 0.56
    }
    boards.forEach((pair, i) => pair.forEach((o, on) => {
      o.mesh!.visible = (front.at === i) === !!on
      o.mesh!.position.set(signX(i), o.at.y + (on ? px(1) : 0), o.at.z)
    }))
    for (const { side, o, light } of headLamps) {
      const x = STAIR_MID + side * front.gap
      o.mesh!.position.x = x
      light.x = x
    }
    signs.forEach((o, i) => { o.mesh!.visible = i === (t % 1.6 < 0.8 ? 0 : 1) })
    signs2.forEach((o, i) => { o.mesh!.visible = i === (t % 1.6 < 0.8 ? 0 : 1) })
    puffs.forEach((o, i) => {
      const k = (t * 0.2 + i / puffs.length) % 1
      const spread = Math.min(1, (1 - k) * 4)
      o.mesh!.position.set(o.at.x + px(k * k * 7 + Math.sin(k * 6 + t) * 1.5), o.at.y + 1 + px(k * 26), o.at.z)
      o.mesh!.scale.set((0.65 + k) * spread, spread, 1)
      o.mesh!.visible = k < 0.94
    })
  })
}

export const coastZone: ZonePropModule = { id: 'coast', matches: id => id === 'overworld' || id === 'wildwood', build: dress }
