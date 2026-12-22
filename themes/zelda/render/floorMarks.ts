/**
 * What is painted flat on the floor, under everything that stands: what a foe's blow will hit (`stencilsOf`,
 * `engine/stencils.ts`), what of a foe lies there itself (`FoePic.floor`), the pot stands, and the ring under the echo. Drawn on the ground picture of whichever view
 * is up (`renderer.ts` `queue`'s `flat`), in classic px for a camera at (cx, cy), so the isometric view lays them on
 * its floor with the tiles.
 */
import type { GameState, World } from '../types'
import { TILE } from '../types'
import { cellIndex, mapInfo, solidTile } from '../engine/map'
import { inStencil, stencilsOf, type Stencil } from '../engine/stencils'
import { foePic } from './pics'

type G = CanvasRenderingContext2D
const T = TILE

/** Danger is pink, the hero's own is cyan. */
const PINK = '#ff2fa0'
const PINK_LIGHT = '#ffc2e6'
const CYAN = '#2ff3ff'

export function drawFloorMarks(g: G, world: World, s: GameState, cx: number, cy: number, time: number, reduced: boolean) {
  const info = mapInfo(world, s.map.id)
  const m = s.map
  const dungeon = info.def.kind === 'dungeon'
  for (const i of info.stands) {
    const x = i % m.w
    const y = Math.floor(i / m.w)
    if (dungeon && cellIndex(info, x + 0.5, y + 0.5) !== s.zoneIndex && !s.scroll) continue
    stand(g, x * T - cx, y * T - cy, m.tiles[i] !== 'o', time, reduced)
  }
  const marks: Stencil[] = []
  for (const e of m.enemies) {
    if (e.dead || (dungeon && e.cell !== s.zoneIndex)) continue
    foePic(e.kind)?.floor?.(e, reduced ? 0 : time)?.(g, cx, cy)
    marks.push(...stencilsOf(e))
  }
  // Never up the walls: the room's floor only, with the open tiles of its border (a doorway's mouth: a blow that lands
  // there is painted there). Found once, a row's run at a time, so that a room with a second wall row or a pillar
  // keeps the paint off it.
  let floor: Path2D | null = null
  if (dungeon && marks.length) {
    const z = s.zone
    floor = new Path2D()
    for (let y = z.y; y < z.y + z.h; y++) {
      let from = -1
      for (let x = z.x; x <= z.x + z.w; x++) {
        const edge = x === z.x || y === z.y || x === z.x + z.w - 1 || y === z.y + z.h - 1
        const open = x < z.x + z.w && (edge ? !solidTile(world, m, x, y, 'enemy') : m.tiles[y * m.w + x] !== '#')
        if (open && from < 0) from = x
        else if (!open && from >= 0) { floor.rect(from * T - cx, y * T - cy, (x - from) * T, T); from = -1 }
      }
    }
  }
  for (const st of marks) {
    g.save()
    if (floor) g.clip(floor)
    paint(g, st, cx, cy, time, reduced)
    g.restore()
  }
  if (s.echo) echoRing(g, s.echo.x * T - cx, s.echo.y * T - cy + 4, time, reduced)
}

/**
 * One stencil, a pixel at a time, so that its edge is exactly where the blow's is (`inStencil`): a pink wash that
 * deepens as the tell runs out, a hard edge, and down a way (a lane, a strip) the chevrons of how it will be run.
 */
function paint(g: G, st: Stencil, cx: number, cy: number, time: number, reduced: boolean) {
  const box = bounds(st)
  const x0 = Math.floor(box.x0 * T - cx)
  const x1 = Math.ceil(box.x1 * T - cx)
  const y0 = Math.floor(box.y0 * T - cy)
  const y1 = Math.ceil(box.y1 * T - cy)
  const at = (px: number, py: number) => inStencil(st, (px + 0.5 + cx) / T, (py + 0.5 + cy) / T)
  const blink = !reduced && st.k > 0.65 && Math.floor(time * 14) % 2 === 0
  const run = reduced ? 0 : time * 2.5
  const way = st.t === 'lane' ? { ux: Math.cos(st.a), uy: Math.sin(st.a) } : st.t === 'strip' ? st : null
  for (let py = y0; py < y1; py++) {
    // Runs of one ink along the row: 1 the wash, 2 the edge, 3 a chevron.
    let ink = 0
    let from = x0
    for (let px = x0; px <= x1; px++) {
      let now = 0
      if (px < x1 && at(px, py)) {
        now = 1
        if (!at(px - 2, py) || !at(px + 2, py) || !at(px, py - 2) || !at(px, py + 2)) now = 2
        else if (way && (st.t === 'lane' || st.t === 'strip')) {
          const wx = (px + 0.5 + cx) / T - st.x0
          const wy = (py + 0.5 + cy) / T - st.y0
          const u = wx * way.ux + wy * way.uy
          const v = Math.abs(wy * way.ux - wx * way.uy)
          const phase = u + v * 0.55 - run
          if (v < st.w * 0.31 && u > 0.2 && phase - Math.floor(phase) < 0.16) now = 3
        }
      }
      if (now === ink) continue
      if (ink) {
        g.globalAlpha = ink === 1 ? 0.2 + 0.25 * st.k : ink === 2 ? 1 : 0.85
        g.fillStyle = ink === 2 && blink ? PINK_LIGHT : PINK
        g.fillRect(from, py, px - from, 1)
      }
      ink = now
      from = px
    }
  }
  g.globalAlpha = 1
}

/** The tiles a stencil lies within. */
function bounds(st: Stencil): { x0: number; y0: number; x1: number; y1: number } {
  if (st.t === 'ring' || st.t === 'arc') return { x0: st.x - st.r, y0: st.y - st.r, x1: st.x + st.r, y1: st.y + st.r }
  const x1 = st.t === 'lane' ? st.x1 : st.x0 + st.ux * st.len
  const y1 = st.t === 'lane' ? st.y1 : st.y0 + st.uy * st.len
  const pad = Math.hypot(st.t === 'lane' ? st.cap : 0, st.w / 2)
  return { x0: Math.min(st.x0, x1) - pad, y0: Math.min(st.y0, y1) - pad, x1: Math.max(st.x0, x1) + pad, y1: Math.max(st.y0, y1) + pad }
}

/** A pot stand: a gold-cornered pad; empty, its ring shows where the next pot comes. */
function stand(g: G, x: number, y: number, empty: boolean, time: number, reduced: boolean) {
  g.fillStyle = '#ffd23f'
  g.globalAlpha = 0.8
  for (const [dx, dy, sx, sy] of [[0, 0, 1, 1], [15, 0, -1, 1], [0, 15, 1, -1], [15, 15, -1, -1]] as const) {
    g.fillRect(x + Math.min(dx, dx + sx * 3), y + dy, 4, 1)
    g.fillRect(x + dx, y + Math.min(dy, dy + sy * 3), 1, 4)
  }
  if (empty) {
    g.globalAlpha = reduced ? 0.55 : 0.45 + 0.2 * Math.sin(time * 4)
    g.strokeStyle = '#ffd23f'
    g.lineWidth = 1
    g.beginPath()
    g.arc(x + 8, y + 8, 5, 0, Math.PI * 2)
    g.stroke()
  }
  g.globalAlpha = 1
}

/** The soft ring on the floor under the echo. */
function echoRing(g: G, x: number, y: number, time: number, reduced: boolean) {
  const breathe = reduced ? 0 : Math.sin(time * 3)
  g.fillStyle = CYAN
  g.globalAlpha = 0.14
  g.beginPath()
  g.arc(Math.round(x), Math.round(y), 9 + breathe, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 0.55 + 0.15 * breathe
  g.strokeStyle = CYAN
  g.lineWidth = 1
  g.beginPath()
  g.arc(Math.round(x), Math.round(y), 9 + breathe, 0, Math.PI * 2)
  g.stroke()
  g.globalAlpha = 1
}
