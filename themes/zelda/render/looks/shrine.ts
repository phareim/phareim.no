import type { TileChar } from '../../types'
import { dither } from '../foes/cutout'
import { hash2 } from '../tiles'
import type { Look } from './base'
import { near, way } from './worn'

/**
 * The Shrine, a room at a time: one light each, and a floor that is worn where somebody walked for forty-one years. It
 * comes with the rooms' cards (`../paper/zones/rooms/shrineRooms.ts`, which hangs the light and stands up the lectern):
 * until those are here every room is the same blue stone, and a sign is a sign.
 */
export interface ShrineRoom {
  /** The colour of its braziers, and of its one light: where that is (tiles), how high, how far it reaches, how strong. */
  lamp: string
  light?: readonly [x: number, y: number, z: number, r: number, a: number]
  /** Two slabs of its floor, the joint between them, and what they are rubbed down to. */
  floor: readonly [string, string, string, string]
  /** Its walls: small bricks, or large dressed stones. */
  stone: 'brick' | 'block'
  /** Their face, its light, its shade. */
  face: readonly [string, string, string]
  /** How worn it is here, 0 to 1 (tiles). */
  worn?(x: number, y: number): number
}

/** By cell. The dark room and the king's own are not here: the one is unlit, and the other has seen to itself. */
export const SHRINE_ROOMS: Readonly<Record<string, ShrineRoom>> = {
  // In at the door and straight on.
  '1,3': {
    lamp: '#ff4fb8', light: [24, 45.6, 0, 5, 0.95], stone: 'brick', face: ['#46306e', '#5a3f88', '#2c1c4c'],
    floor: ['#30234e', '#3a2a5a', '#221638', '#5a4078'],
    worn: (x, y) => near(Math.abs(x - 24), 1.1 + Math.max(0, y - 42) * 0.7, 0.5),
  },
  // From his chair to the way out of it.
  '1,2': {
    lamp: '#3ff0ff', light: [19.4, 26.2, 0.6, 5, 0.75], stone: 'brick', face: ['#2c3a72', '#3c4e8c', '#1c2450'],
    floor: ['#222a54', '#2a3462', '#181c3e', '#46588c'],
    worn: (x, y) => Math.max(near(Math.hypot((x - 18.75) * 0.9, y - 26), 1.7, 0.5), 0.75 * near(way(x, y, 19.4, 26.6, 23.6, 29.4), 0.9, 0.2)),
  },
  // His round.
  '0,1': {
    lamp: '#b4c8ff', light: [8, 14.1, 0.9, 5.5, 0.85], stone: 'block', face: ['#3c4464', '#525c80', '#262c48'],
    floor: ['#282c46', '#313654', '#1b1e34', '#545c80'],
    worn: (x, y) => near(Math.abs(Math.hypot((x - 8) * 0.72, y - 18.2) - 2.9), 0.75, 0.15),
  },
  // Before the great door.
  '1,1': {
    lamp: '#ffb43c', light: [24, 13.7, 0.8, 5.5, 0.85], stone: 'block', face: ['#5a4060', '#76567a', '#3a2844'],
    floor: ['#34283f', '#3f314a', '#241a30', '#6a5064'],
    worn: (x, y) => Math.max(near(Math.hypot((x - 24) * 0.8, y - 13.4), 2.4, 1), 0.7 * near(Math.abs(x - 24), 0.95, 0.4)),
  },
  // All round the crystal, at arm's length.
  '0,2': {
    lamp: '#b4ffd8', light: [11.5, 30.7, 0.3, 6, 0.85], stone: 'brick', face: ['#28506a', '#386c80', '#18324a'],
    floor: ['#1e3048', '#263c54', '#142236', '#46707a'],
    worn: (x, y) => near(Math.hypot(x - 11.5, (y - 30.5) * 1.15), 2.6, 1.2),
  },
  // In from the west and out by the gate.
  '2,2': {
    lamp: '#6c8cff', light: [45.6, 33.6, 0.2, 7, 0.7], stone: 'block', face: ['#2a3478', '#3a4894', '#1a2054'],
    floor: ['#1e2450', '#262e5e', '#14183a', '#3e4c86'],
    worn: (x, y) => near(Math.min(way(x, y, 31, 30, 38, 30), way(x, y, 40, 24, 40, 36), way(x, y, 38, 30, 40, 28)), 0.95, 0.35),
  },
  // Along the north wall, where his things lie.
  '0,3': {
    lamp: '#ffd23f', light: [8, 38, 0.5, 3.6, 0.85], stone: 'block', face: ['#4a3a5c', '#645074', '#2e2240'],
    floor: ['#2c2440', '#352c4c', '#1e182e', '#5c4c60'],
    worn: (x, y) => near(Math.hypot((x - 8) * 0.55, y - 38.4), 1.7, 0.7),
  },
  // (Nobody walked here.)
  '2,3': {
    lamp: '#ff5a7a', stone: 'brick', face: ['#50284a', '#6a385e', '#321630'],
    floor: ['#2a1e40', '#32254a', '#1c132e', '#32254a'],
  },
  // G8.3 Dark Room (cell '2,1'): genuinely unlit (no room floodlight), soot-darkened obsidian brick,
  // worn stone rings around the five lit braziers + empty chalk ring where the missing sixth lamp stood at (43, 14).
  '2,1': {
    lamp: '#ffb45c', stone: 'brick', face: ['#261e3c', '#362c52', '#161028'],
    floor: ['#1a142c', '#221a38', '#120d20', '#3d3056'],
    worn: (x, y) => {
      let w = near(Math.abs(Math.hypot(x - 43.5, y - 14.5) - 0.9), 0.35, 0.15) * 0.72
      for (const [bx, by] of [[35.5, 14.5], [39.5, 14.5], [35.5, 19.5], [39.5, 19.5], [43.5, 19.5]] as const) {
        w = Math.max(w, near(Math.hypot(x - bx, y - by), 1.35, 0.45) * 0.65)
      }
      return w
    },
  },
}

export const shrineRoom = (tx: number, ty: number): ShrineRoom | undefined => SHRINE_ROOMS[`${tx >> 4},${Math.floor(ty / 12)}`]

const WALLS = '#%^LK'
/** What has a floor of its own, or none. */
const OWN_FLOOR = '~=:fO>DLKX%^'
const T = 16
type G = CanvasRenderingContext2D
const dot = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

function floor(g: G, room: ShrineRoom, px: number, py: number, tx: number, ty: number, up: TileChar) {
  const [a, b, joint, bare] = room.floor
  const alt = (tx + ty) % 2 === 0
  dot(g, alt ? a : b, px, py, T, T)
  dot(g, joint, px, py + T - 1, T, 1)
  dot(g, joint, px + T - 1, py, 1, T)
  dot(g, alt ? b : a, px + 3, py + 3, T - 7, T - 7)
  const w = room.worn
  // Trodden: first in dots, then the joints go too.
  if (w && [0, 0.5, 1].some(v => [0, 0.5, 1].some(u => w(tx + u, ty + v) > 0))) {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const edge = x === T - 1 || y === T - 1
      if (dither(x, y, w(tx + x / T, ty + y / T) * (edge ? 0.55 : 0.94))) dot(g, bare, px + x, py + y)
    }
  } else if (hash2(tx, ty, 4) > 0.88) for (const [x, y, n] of [[4, 4, 3], [7, 5, 1], [7, 6, 3], [10, 7, 1], [10, 8, 2]] as const) dot(g, joint, px + x, py + y, n)
  // The shade at the foot of a wall.
  if (WALLS.includes(up) || up === 'I' || up === 'X') { dot(g, '#120d26', px, py, T, 2); for (let x = 0; x < T; x += 2) dot(g, '#120d26', px + x, py + 2) }
}

function wall(g: G, room: ShrineRoom, px: number, py: number, tx: number) {
  const [face, light, shade] = room.face
  dot(g, face, px, py, T, T)
  if (room.stone === 'brick') {
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? 4 : 0
      dot(g, shade, px, py + row * 4 + 3, T)
      for (let x = off; x < T; x += 8) dot(g, shade, px + x, py + row * 4, 1, 3)
      dot(g, light, px + off + 1, py + row * 4, 5)
    }
  } else {
    for (let row = 0; row < 2; row++) {
      const x = (tx + row) % 2 ? 0 : 8
      dot(g, light, px, py + row * 8, T)
      dot(g, shade, px, py + row * 8 + 7, T)
      dot(g, shade, px + x, py + row * 8, 1, 8)
      dot(g, light, px + x + 1, py + row * 8 + 1, 1, 6)
      for (let i = 0; i < T; i += 2) dot(g, shade, px + i + (row % 2), py + row * 8 + 6)
    }
  }
  // The strip along the top is this room's own colour.
  dot(g, room.lamp, px, py, T, 1)
  dot(g, shade, px, py + 1, T, 1)
}

export const SHRINE: Look = {
  zone: (t, tx, ty) => t === 'S' && tx === 26 && ty === 44,
  lamp: (tx, ty) => shrineRoom(tx, ty)?.lamp ?? '#ff4fb8',
  paint(g, pass, t, px, py, tx, ty, at) {
    const room = shrineRoom(tx, ty)
    if (!room) return false
    if (pass === 'objects') {
      if (t !== '#' || WALLS.includes(at(0, 1))) return false
      wall(g, room, px, py, tx)
      return true
    }
    if (t === '#' || OWN_FLOOR.includes(t)) return false
    floor(g, room, px, py, tx, ty, at(0, -1))
    return true
  },
}
