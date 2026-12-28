/**
 * WHISPER's picture (`../../engine/foes/whisper.ts`): the figure is cut in `whisperCut.ts`, one sheet a pose; here is
 * which, how it heaves and leaps, and what is on the floor: the rings of every sound on their way to it, its own ring
 * going out, and what it writes. The rows are its small likeness in the Monster Book.
 */
import type { Enemy } from '../../types'
import { TILE } from '../../types'
import { glyphRows } from '../../../base/pixel/font'
import { LEAP, RING_SPEED, ROW, SOFT, SOFT_SPEED, type WhisperMind } from '../../engine/foes/whisper'
import type { FoePic, G } from '../pics'
import { CELL_H, CELL_W } from '../../world/cells'
import { sheet, STRUCK, turned } from './cutout'
import { cutWhisper, WHISPER_AT, WHISPER_H, WHISPER_PAD, WHISPER_W, type WhisperPose } from './whisperCut'

const HOT = '#ff2fa0'
const COOL = '#2ff3ff'
const num = (v: unknown) => (v as number | undefined) ?? 0

function poseOf(e: Enemy, time: number, reduced: boolean): WhisperPose {
  const beat = (hz: number) => (reduced ? 0 : Math.floor(time * hz) % 2)
  if (e.flash > 0) return 'hurt'
  switch (e.ai.mode) {
    case 'turn': return 'hear'
    case 'leap': return 'leap'
    case 'land': return 'land'
    case 'note': return beat(6) ? 'note1' : 'note0'
    case 'write': return beat(8) ? 'write1' : 'write0'
    case 'hark': return 'hark'
    default: return num(e.ai.ping) > 0 ? 'hark' : beat(0.9) ? 'sit1' : 'sit0'
  }
}

type At = { px(x: number, y: number): { x: number; y: number } }
/** A ring over the floor, in dashes of one pixel, `r` tiles about (x, y). */
function ring(g: G, k: At, x: number, y: number, r: number, color: string, a: number, thick = 1, gap = 0) {
  if (a <= 0 || r <= 0) return
  const p = k.px(x, y)
  const R = r * TILE
  const n = Math.max(12, Math.round(R * 2.2))
  g.globalAlpha = Math.min(1, a)
  g.fillStyle = color
  for (let i = 0; i < n; i++) {
    if (gap && i % (gap * 2) >= gap) continue
    const q = (i / n) * Math.PI * 2
    g.fillRect(Math.round(p.x + Math.cos(q) * R), Math.round(p.y + Math.sin(q) * R), thick, thick)
  }
  g.globalAlpha = 1
}

/** A line of type on the floor, `tall` times the letters' height, `step` px from one letter to the next, `n` of them so far. */
function type(g: G, text: string, x: number, y: number, step: number, tall: number, n: number, color: string, rim: string) {
  const x0 = Math.round(x - (text.length * step) / 2)
  for (const [c, dx, dy] of [[rim, 1, 1], [rim, -1, 0], [color, 0, 0]] as const) {
    g.fillStyle = c
    for (let i = 0; i < Math.min(n, text.length); i++) {
      glyphRows(text[i]!).forEach((row, j) => {
        for (let q = 0; q < row.length; q++) if (row[q] === '#') g.fillRect(x0 + i * step + q + dx + Math.round((step - row.length) / 2), Math.round(y) + j * tall + dy, 1, tall)
      })
    }
  }
}

export const whisper: FoePic = {
  prefix: 'whisper',
  tall: 62,
  holds: (_e, s) => !!s.dialog,
  lift: 2.6,
  tells: true,
  light(e) {
    const { mode } = e.ai
    const hot = mode === 'turn' || mode === 'leap' || mode === 'land' || mode === 'write'
    return [
      { x: e.x, y: e.y - 1.6, r: 4.4, color: hot ? HOT : mode === 'note' ? '#ffd23f' : COOL, a: hot ? 0.85 : 0.6 },
      { x: e.x, y: e.y - 0.4, r: 3.6, color: '#fff4ff', a: 0.65 },
    ]
  },
  draw(g, e, x, feet, k) {
    const pose = poseOf(e, k.time, k.reduced)
    const name = `whisper.${pose}`
    const flip = Math.cos(Math.atan2(num(e.ai.ty) - e.y, num(e.ai.tx) - e.x)) < 0 && pose !== 'sit0' && pose !== 'sit1'
    const cut = sheet(name, WHISPER_W, WHISPER_H, p => cutWhisper(p, pose), WHISPER_PAD.x, WHISPER_PAD.y)
    const up = e.ai.mode === 'leap' ? Math.round(Math.sin(Math.max(0, Math.min(1, 1 - num(e.ai.t) / LEAP)) * Math.PI) * 22) : 0
    // (Hearing something, it trembles.)
    const shake = pose === 'hear' && !k.reduced ? (Math.floor(k.time * 24) % 2 ? 1 : 0) : 0
    const ax = WHISPER_AT.x + WHISPER_PAD.x
    const c = turned(name, cut, flip, k.flash ? STRUCK : undefined)
    g.drawImage(c, Math.round(x) - (flip ? WHISPER_W - ax : ax) + shake, Math.round(feet) - WHISPER_AT.y - WHISPER_PAD.y - up)
  },
  floor(e, time) {
    const m = e.mind as unknown as WhisperMind | undefined
    if (!m || !(m.rings.length || m.notes.length || num(e.ai.ping) > 0)) return null
    return (g, cx, cy) => {
      g.save()
      inRoom(g, e, cx, cy)
      heard(g, e, m, { px: (x, y) => ({ x: x * TILE - cx, y: y * TILE - cy }) }, time)
      g.restore()
    }
  },
}

/** Paint on the floor of its room only, not up the walls. */
export function inRoom(g: G, e: Enemy, cx: number, cy: number) {
  const x = Math.floor(e.home.x / CELL_W) * CELL_W
  const y = Math.floor(e.home.y / CELL_H) * CELL_H
  g.beginPath()
  g.rect((x + 1) * TILE - cx, (y + 1) * TILE - cy, (CELL_W - 2) * TILE, (CELL_H - 2) * TILE)
  g.clip()
}

function heard(g: G, e: Enemy, m: WhisperMind, k: At, time: number) {
  // Every sound is a ring from where it was made, brighter until it has been heard.
  for (const r of m.rings) {
    if (r.soft) {
      // A short step: it is there, and it dies where it was made.
      const q = (r.t * SOFT_SPEED) / SOFT
      ring(g, k, r.x, r.y, 0.35 + q * (SOFT - 0.35), '#cfc6ff', 1 - q * q, 2, 3)
      continue
    }
    const R = r.t * RING_SPEED
    const a = Math.max(0, 1.3 - R / 13)
    // (Pink: it has that one. White and violet: that was its own.)
    const color = r.got ? HOT : r.of === 'self' ? '#b98cff' : COOL
    // A band with a white front to it, that thins out behind: what the floor has painted on it is neither this wide nor this bright.
    for (let w = 5; w > 0; w--) ring(g, k, r.x, r.y, R - w * 0.11, color, a * (0.62 - w * 0.1), 2)
    ring(g, k, r.x, r.y, R, '#ffffff', a, 2)
    ring(g, k, r.x, r.y, R + 0.12, color, a, 1)
    if (r.of !== 'step') { ring(g, k, r.x, r.y, R - 1.1, color, a * 0.7, 2); ring(g, k, r.x, r.y, R - 1.7, color, a * 0.45, 1, 3) }
  }
  const ping = num(e.ai.ping)
  if (ping > 0) {
    ring(g, k, e.x, e.y, ping, '#fff4ff', 1, 2)
    ring(g, k, e.x, e.y, ping - 0.25, HOT, 0.9, 2)
    ring(g, k, e.x, e.y, ping - 0.8, HOT, 0.4, 1, 3)
  }
  for (const n of m.notes) {
    if (n.t < 0) continue
    const p = k.px(n.x, n.y)
    if (!n.hot) {
      const a = Math.min(1, (7 - n.t) / 2)
      g.globalAlpha = a
      type(g, n.text, p.x, p.y - 4, 6, 1, Math.floor(n.t / 0.07), '#fff4ff', '#0b0616')
      g.globalAlpha = 1
      continue
    }
    // Its own words: as wide as the row they are in, letters twice their height; white as they are typed, then they burn.
    const step = Math.floor((n.w * TILE - 12) / n.text.length)
    const burns = n.t >= ROW.type
    const over = n.t - ROW.type - ROW.burn
    const lit = burns && over < 0 && Math.floor(time * 16) % 2 === 0
    g.globalAlpha = over > 0 ? Math.max(0, 1 - over / 0.5) : 1
    if (over < 0) {
      // The strip that will burn, to the pixel, its edge brighter as the time comes.
      const [w, h] = [Math.round(n.w * TILE), Math.round(ROW.w * TILE)]
      const [x0, y0] = [Math.round(p.x - w / 2), Math.round(p.y - h / 2)]
      g.fillStyle = HOT
      g.globalAlpha = burns ? 1 : 0.45 + 0.55 * Math.min(1, n.t / ROW.type)
      g.fillRect(x0, y0, w, h)
      g.fillStyle = burns ? '#d0207f' : '#24081f'
      g.globalAlpha = 1
      g.fillRect(x0 + 2, y0 + 2, w - 4, h - 4)
    }
    const typed = Math.ceil((n.t / (ROW.type * 0.85)) * n.text.length)
    const inks = [burns ? (lit ? '#ffffff' : '#ffd2ec') : '#fff4ff', burns ? '#7a0f4c' : '#0b0616'] as const
    if (n.lines) {
      // On a narrow screen: in two lines, where somebody is.
      const x = k.px(n.tx ?? n.x, n.y).x
      let gone = 0
      n.lines.forEach((l, i) => { type(g, l, x, p.y - (n.lines!.length > 1 ? 9 : 4) + i * 10, 9, 1, Math.max(0, typed - gone), ...inks); gone += l.length + 1 })
    } else type(g, n.text, p.x, p.y - 7, step, 2, typed, ...inks)
    g.globalAlpha = 1
  }
}

// ---- the Monster Book's -------------------------------------------------------------------------------------------
const SMALL = [
  '.kkkk..............kkkk.',
  'kWWWWk............kWWWWk',
  'kWccWWk..........kWWccWk',
  'kWcccgk..........kgcccWk',
  'kWWccggk........kggccWWk',
  '.kWWWgGgk.kkkk.kgGgWWWk.',
  '..kkkkGggkWwwWkggGkkkk..',
  '......kGkWwwwWWkGk......',
  '.......kkwwwwwWkk.......',
  '......kGkwGwwGWkGk......',
  '....kkGgkwwwwwWkgGkk....',
  '..kkgggGkWwwwWWkGgggkk..',
  '.kgggGkkGkcccckGkkGgggk.',
  '.kgGkkgGGkwwwwkGGgkkGgk.',
  'kgGkkGggggkwKwkggggGkkGk',
  'kgGkGkkkkkkwwwkkkkkkGkgk',
  'kgGkGgggggggkwKkgggGkGgk',
  'kgGkkGkkkkkkkwwwkkkkkkGk',
  '.kgkGggggggggkwKkgggGkgk',
  '.kyykkkkkkkkkwwwkkkkkyyk',
  'kykykGggggggkwkwkgggkyky',
  'ky.ykGGGGGGGGkkkGGGGky.y',
  '....kkkkkkkkkkkkkkkkk...',
]
export const WHISPER_ROWS: Record<string, string[]> = Object.fromEntries(['0', '1', 'hurt', 'tell'].map(f => [`whisper_${f}`, SMALL]))
