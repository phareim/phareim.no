/**
 * What THE LATE SHOW draws of its own (`world/lateshow.ts`): the door in the drive-in screen, the booth's lenses, the
 * stomp's marks, the Road's parked wagons and lane markings, COPILOT's warnings, and the Screen: its pencilled
 * outlines, the Weaver's arm and hands, everything it will hit (read off its `ai` through the same shapes its blows ask,
 * `engine/bossWeaver.ts`), the gold ring and chevron over a resting finger, its ripple and its scribble. The streak
 * of the dive is the hero's cyan, a warning is pink, a thing to strike is gold, each with a dark outline, so that
 * they read on any year's ground.
 */
import type { Enemy, GameState, MapDef, Rect, World } from '../types'
import { TILE } from '../types'
import { COPILOT, copilotRoad } from '../engine/bossCopilot'
import { handsRight, WEAVER, weaverFinger, weaverFootprint, weaverLane, weaverPellet, weaverSlot, weaverStrips, weaverWaves } from '../engine/bossWeaver'
import { CHASE } from '../engine/chase'
import { ctx } from '../engine/combat'
import { mapInfo } from '../engine/map'
import type { Light } from './tiles'
import type { Item } from './wild'
import type { SideKit } from './side'
import { sprite } from './sheet'
import { pencilHand, toneSprite } from './eras'
import { cutoutCard2x, scale2x, sideFolkPic } from './sideActors'
import { paintWagon2x } from './sideArt'

type G = CanvasRenderingContext2D

const r = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
const OUT = '#0b0616'
const CYAN = '#2ff3ff'
const PINK = '#ff2fa0'
const T = TILE

/** The dive (the hero's feet at (x, feet) px): the blade pointed down under them, and the air torn behind. */
export function diveStreak(g: G, x: number, feet: number, time: number, reduced: boolean) {
  // Crisp hi-res tapered energy blade beneath the hero's boots.
  r(g, OUT, x - 3.5, feet - 4.5, 7, 10.5)
  r(g, OUT, x - 2.5, feet + 6, 5, 2.5)
  r(g, OUT, x - 1.5, feet + 8.5, 3, 2.5)
  r(g, CYAN, x - 2.5, feet - 3.5, 5, 9)
  r(g, CYAN, x - 1.5, feet + 5.5, 3, 2.5)
  r(g, CYAN, x - 0.5, feet + 8, 1, 2)
  r(g, '#ffffff', x - 0.5, feet - 3.5, 1, 10.5)
  const shift = reduced ? 0 : (time * 32) % 3
  for (const [dx, from, len] of [[-8.5, 22, 13], [7.5, 26, 16], [-3, 34, 10], [3.5, 30, 11]] as const) {
    const y = feet - from - len + shift * 2
    r(g, OUT, x + dx - 0.5, y - 0.5, 2, len + 1)
    r(g, CYAN, x + dx, y, 1, len)
    r(g, '#ffffff', x + dx, y + len * 0.5, 0.5, len * 0.45)
  }
}

/** The door's tile in RERUN ESTATES (`world/rerun.ts`, the mark `g`): the middle of the drive-in screen. */
const DOOR = { x: 76, y: 10 }

/**
 * The door in the middle of the screen: nobody's picture has one, and from the isometric view the screen's own
 * stands over the whole tile, so it is drawn here, queued with what stands. `turned`: that view, where the door hangs
 * on the screen's face and leans with it; else it stands on its tile. Its light is a projector's white: not the gold
 * of something to strike.
 */
export function queueScreenDoor(g: G, cx: number, cy: number, turned: boolean, items: Item[], lights: Light[]) {
  const ax = turned ? DOOR.x + 0.9 : DOOR.x + 0.5
  const ay = turned ? DOOR.y + 0.9 : DOOR.y + 1
  items.push({
    x: ax,
    // (From above it lies behind whoever stands at it.)
    y: turned ? ay : DOOR.y,
    draw: () => {
      const x = Math.round(ax * TILE - cx)
      const y = Math.round(ay * TILE - cy)
      // One column at a time, so that it can lean along the screen: up a px every two to the right.
      for (let i = -8; i <= 8; i++) {
        const foot = turned ? y - 3 - Math.floor((i + 8) / 2) : y
        const frame = Math.abs(i) > 6
        r(g, OUT, x + i, foot - 25, 1, 25)
        if (Math.abs(i) === 8) continue
        r(g, frame ? '#b98a5a' : '#12081e', x + i, foot - 23, 1, frame ? 23 : 22)
        if (!frame) r(g, '#b98a5a', x + i, foot - 24, 1, 2)
        // Ajar: the light inside down one side, and across the sill.
        if (i >= 2 && i <= 5) r(g, i === 2 ? '#cfc6ff' : '#fff4d6', x + i, foot - 21, 1, 20)
        else if (!frame) r(g, '#6a5a78', x + i, foot - 2, 1, 1)
      }
    },
  })
  lights.push({ x: DOOR.x + 0.5, y: DOOR.y + 0.5, r: 2.2, color: '#fff4d6', a: 0.6 })
}

/**
 * The booth's lenses: a projector's lens on its stand over each stair in the north wall that goes into a reel, in that
 * year's colours (`lens_<year>`, `spritesLateShow.ts`). It lies behind whoever stands on its tile.
 */
export function queueLenses(g: G, world: World, map: string, cx: number, cy: number, items: Item[]) {
  for (const w of mapInfo(world, map).warps) {
    if (!w.to.startsWith('reel')) continue
    const x = w.x + 0.5
    const foot = w.y + 1
    items.push({ x, ay: foot, y: w.y, draw: () => g.drawImage(sprite(`lens_${w.to.slice(4)}`), Math.round(x * T - cx) - 8, Math.round(foot * T - cy) - T) })
  }
}

// ---------------------------------------------------------------------------
// Analog Cassette-Tape Reels & Dark-Oxide Ribbons across Late Show parallax flats
// ---------------------------------------------------------------------------

/** Draws one analog cassette sprocket hub & coiled dark-oxide tape pancake behind the stage flats. */
function drawCassetteReel(
  g: G,
  cx: number,
  cy: number,
  tapeR: number,
  hubR: number,
  angle: number,
  palette: { tape: string; tapeSheen: string; rim: string; hub: string; tooth: string; card: string },
) {
  // Subtle cut-paper cassette window mounting ring behind the reel.
  g.save()
  g.globalAlpha = 0.24
  g.fillStyle = palette.card
  g.beginPath()
  g.arc(cx, cy, tapeR + 3, 0, Math.PI * 2)
  g.fill()

  // Coiled dark ferric-oxide magnetic tape pancake.
  g.globalAlpha = 0.48
  g.fillStyle = palette.tape
  g.beginPath()
  g.arc(cx, cy, tapeR, 0, Math.PI * 2)
  g.fill()

  // Concentric glossy oxide wrap sheen rings.
  g.globalAlpha = 0.34
  g.strokeStyle = palette.tapeSheen
  g.lineWidth = 0.8
  for (let rad = hubR + 3.5; rad < tapeR - 1.5; rad += 3.5) {
    g.beginPath()
    g.arc(cx, cy, rad, 0.3, Math.PI * 1.15)
    g.stroke()
  }

  // Outer cream cut-paper hub flange.
  g.globalAlpha = 0.54
  g.strokeStyle = palette.rim
  g.lineWidth = 1.4
  g.beginPath()
  g.arc(cx, cy, hubR + 1.5, 0, Math.PI * 2)
  g.stroke()

  // Dark mechanical sprocket cavity.
  g.globalAlpha = 0.62
  g.fillStyle = palette.hub
  g.beginPath()
  g.arc(cx, cy, hubR, 0, Math.PI * 2)
  g.fill()

  // Six spinning cassette drive teeth around the hub circumference.
  g.globalAlpha = 0.7
  g.fillStyle = palette.tooth
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * Math.PI) / 3
    const tx = cx + Math.cos(a) * (hubR - 2)
    const ty = cy + Math.sin(a) * (hubR - 2)
    g.save()
    g.translate(tx, ty)
    g.rotate(a)
    g.fillRect(-1.4, -0.9, 2.8, 1.8)
    g.restore()
  }

  // Center spindle ring.
  g.globalAlpha = 0.55
  g.strokeStyle = palette.rim
  g.lineWidth = 0.8
  g.beginPath()
  g.arc(cx, cy, hubR * 0.42, 0, Math.PI * 2)
  g.stroke()
  g.restore()
}

/**
 * Weaves analog magnetic cassette-tape reels & flowing dark-oxide tape ribbons across the
 * Late Show's cut-paper parallax backdrops (`1958`, `1986`, `chase1986`, `2086`, `weaver`).
 * Painted behind the static 2× tile layer (`side.ts`) so reels and ribbons add theatrical depth
 * without ever obscuring platforms, actors, or hazard signals.
 */
export function lateshowBackdropAccent(k: SideKit, def: Pick<MapDef, 'id' | 'era'>, z: Rect): void {
  if (!def.era) return
  const { g, cx, cy, vw, vh, time, reduced } = k
  const x = z.x * T - cx
  const y = z.y * T - cy
  const w = z.w * T
  const h = z.h * T
  const visTop = Math.max(y, 0)
  const visBot = Math.min(y + h, vh)
  const visH = Math.max(48, visBot - visTop)
  const dx = Math.round((cx - (z.x * T + (w - vw) / 2)) * 0.28)

  const palette = def.era === '1958'
    ? { tape: '#141418', tapeSheen: '#7a7874', rim: '#dcd5c2', hub: '#0c0c0e', tooth: '#dcd5c2', card: '#343438', pin: '#b9b4a6' }
    : def.era === '2086'
      ? { tape: '#181026', tapeSheen: '#7e62a8', rim: '#d9d0ff', hub: '#0e081a', tooth: '#b6f23c', card: '#2d1f4e', pin: '#a58cff' }
      : def.era === 'screen'
        ? { tape: '#181c24', tapeSheen: '#6b7585', rim: '#d2d6dc', hub: '#11141a', tooth: '#e8eaec', card: '#343c48', pin: '#a9b0b9' }
        : { tape: '#1d1318', tapeSheen: '#7d503a', rim: '#faf0dc', hub: '#100c14', tooth: '#e4dabc', card: '#2b344c', pin: '#e2b245' }

  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()

  const reelY = visTop + Math.min(34, visH * 0.24)
  const span = Math.min(w * 0.56, Math.max(110, vw * 0.52))
  const midX = x + w * 0.5 + dx * 0.5
  const lx = midX - span * 0.5
  const rx = midX + span * 0.5
  const spin = reduced ? 0.35 : time * 1.15
  // Gentle supply -> take-up balance oscillation.
  const balance = reduced ? 0 : Math.sin(time * 0.18) * 1.8
  const leftR = 19 + balance
  const rightR = 16 - balance

  // Dual spinning cassette sprockets mounted in the upper shadow-box header backdrop.
  drawCassetteReel(g, lx, reelY, leftR, 7.5, spin, palette)
  drawCassetteReel(g, rx, reelY, rightR, 7.5, spin * 1.18 + 0.5, palette)

  // Cut-paper cassette bridge bar linking the two reels behind the parallax flats.
  g.globalAlpha = 0.22
  r(g, palette.card, lx + leftR + 4, reelY - 3, Math.max(8, rx - lx - leftR - rightR - 8), 6)
  g.globalAlpha = 0.3
  r(g, palette.rim, lx + leftR + 4, reelY - 3, Math.max(8, rx - lx - leftR - rightR - 8), 0.75)

  // Flowing dark-oxide magnetic tape ribbons weaving between the reels & brass guide pins.
  const flutterA = reduced ? 0 : Math.sin(time * 2.1) * 2.2
  const flutterB = reduced ? 0 : Math.cos(time * 1.7 + 1.1) * 2.6
  const pin1X = lx - 18
  const pin1Y = reelY + 26
  const pin2X = rx + 18
  const pin2Y = reelY + 28
  const sagY = Math.min(visBot - 16, reelY + Math.min(68, visH * 0.44))

  // Upper taut ferric-oxide tape bridge between supply & take-up reels.
  g.globalAlpha = 0.55
  g.strokeStyle = palette.tape
  g.lineWidth = 2.6
  g.beginPath()
  g.moveTo(lx, reelY - leftR + 1)
  g.quadraticCurveTo(midX, reelY - 13 + flutterA * 0.35, rx, reelY - rightR + 1)
  g.stroke()
  g.globalAlpha = 0.38
  g.strokeStyle = palette.tapeSheen
  g.lineWidth = 0.8
  g.beginPath()
  g.moveTo(lx, reelY - leftR + 0.5)
  g.quadraticCurveTo(midX, reelY - 13.5 + flutterA * 0.35, rx, reelY - rightR + 0.5)
  g.stroke()

  // Lower draped magnetic tape ribbon threading past left & right brass guide rollers across the flats!
  g.globalAlpha = 0.46
  g.strokeStyle = palette.tape
  g.lineWidth = 3.2
  g.beginPath()
  g.moveTo(lx - leftR + 2, reelY + 4)
  g.quadraticCurveTo(pin1X - 4, pin1Y - 4, pin1X, pin1Y)
  g.bezierCurveTo(lx + span * 0.2, sagY + flutterA, rx - span * 0.2, sagY - 6 + flutterB, pin2X, pin2Y)
  g.quadraticCurveTo(pin2X + 4, pin2Y - 4, rx + rightR - 2, reelY + 4)
  g.stroke()

  // Glossy ferric-copper specular edge catching stage light along the draped magnetic tape.
  g.globalAlpha = 0.34
  g.strokeStyle = palette.tapeSheen
  g.lineWidth = 0.85
  g.beginPath()
  g.moveTo(pin1X, pin1Y - 0.6)
  g.bezierCurveTo(lx + span * 0.2, sagY - 0.8 + flutterA, rx - span * 0.2, sagY - 6.8 + flutterB, pin2X, pin2Y - 0.6)
  g.stroke()

  // Secondary delicate ribbon loop trailing lower across the cut-paper midground flats.
  g.globalAlpha = 0.26
  g.strokeStyle = palette.tape
  g.lineWidth = 1.8
  g.beginPath()
  g.moveTo(x - 8, visTop + visH * 0.62)
  g.bezierCurveTo(x + w * 0.32, visTop + visH * 0.74 + flutterB, x + w * 0.68, visTop + visH * 0.56 - flutterA, x + w + 8, visTop + visH * 0.68)
  g.stroke()
  g.globalAlpha = 0.2
  g.strokeStyle = palette.tapeSheen
  g.lineWidth = 0.6
  g.beginPath()
  g.moveTo(x - 8, visTop + visH * 0.62 - 0.5)
  g.bezierCurveTo(x + w * 0.32, visTop + visH * 0.74 - 0.5 + flutterB, x + w * 0.68, visTop + visH * 0.56 - 0.5 - flutterA, x + w + 8, visTop + visH * 0.68 - 0.5)
  g.stroke()

  // Tiny brass guide rollers pinning the draped tape onto the cut-paper backdrop flats.
  for (const [px, py] of [[pin1X, pin1Y], [pin2X, pin2Y]] as const) {
    g.globalAlpha = 0.58
    g.fillStyle = OUT
    g.beginPath(); g.arc(px, py, 2.8, 0, Math.PI * 2); g.fill()
    g.fillStyle = palette.pin
    g.beginPath(); g.arc(px, py, 1.8, 0, Math.PI * 2); g.fill()
    g.fillStyle = palette.rim
    g.fillRect(px - 0.7, py - 0.7, 0.8, 0.8)
  }

  g.restore()
}

// ---------------------------------------------------------------------------
// On the stage, under everything that moves
// ---------------------------------------------------------------------------

export function lateshowUnder(k: SideKit, s: GameState) {
  if (s.map.id === 'chase1986') road(k, s)
  if (s.map.id === 'weaver') screen(k, s)
  for (const e of s.map.enemies) if (e.kind === 'copilot' && !e.dead && (e.ai.mode === 'honk' || e.ai.mode === 'pass')) lane(k, s, e)
}

/** The Road: the line down its middle, and a parked wagon over each run of three blocks that stands on it. */
function road(k: SideKit, s: GameState) {
  const { g, cx, cy, vw } = k
  const m = s.map
  const row = 21
  for (let x = Math.floor(cx / (2 * T)) * 2 * T; x < cx + vw; x += 2 * T) {
    const tx = Math.floor(x / T)
    if (m.tiles[row * m.w + tx] === '#' && m.tiles[row * m.w + tx + 1] === '#') r(g, '#e4dabc', x + 6 - cx, row * T + 9 - cy, 18, 2)
  }
  for (let tx = 1; tx < m.w - 3; tx++) {
    const up = (n: number) => m.tiles[(row - 1) * m.w + tx + n] === '#'
    if (!up(0) || !up(1) || !up(2) || up(-1) || up(3)) continue
    wagon(g, tx * T - cx, (row - 1) * T - cy)
  }
}

/** A station wagon parked, from its side, 48 × 16 logical (96 × 32 hi-res): its roof is the step one stands on. */
function wagon(g: G, x: number, y: number) {
  g.save()
  g.scale(0.5, 0.5)
  paintWagon2x(g, Math.round(x * 2), Math.round(y * 2))
  g.restore()
}

/** A pink block with its dark rim. */
function warn(g: G, x: number, y: number, w: number, h: number) {
  r(g, OUT, x - 1, y - 1, w + 2, h + 2)
  r(g, PINK, x, y, w, h)
}

/**
 * COPILOT's lane, from the screen's left edge to its right, exactly as high as what will hurt: a wash, a
 * hard rim, chevrons running the way it will come, a great `!` at its start, and its headlights peeking in.
 */
function lane(k: SideKit, s: GameState, e: Enemy) {
  const { g, cx, cy, time, reduced, lights } = k
  const left = s.map.chase?.left ?? s.zone.x
  const road = copilotRoad(e) * T - cy
  const high = Math.round(COPILOT.hit * T)
  const x = Math.round(left * T) - cx
  // The whole screen across: it drives that far.
  const w = CHASE.screen * T - 2
  const y = road - high
  g.globalAlpha = 0.34
  r(g, PINK, x, y, w, high)
  g.globalAlpha = 1
  r(g, OUT, x, y - 2, w + 2, 1)
  r(g, PINK, x, y - 1, w + 1, 2)
  r(g, OUT, x, y + 1, w, 1)
  r(g, PINK, x + w - 1, y, 2, high)
  r(g, OUT, x + w + 1, y - 2, 1, high + 2)
  const run = reduced ? 0 : Math.floor(time * 40) % 24
  for (let i = run; i < w - 8; i += 24) {
    for (let j = 0; j < 5; j++) { r(g, PINK, x + i + j, y + 3 + j, 2, 1); r(g, PINK, x + i + j, y + 12 - j, 2, 1) }
  }
  // The great mark over its start.
  const blink = reduced || Math.floor(time * 10) % 2 === 0
  warn(g, x + 12, y - 30, 6, 16)
  warn(g, x + 12, y - 10, 6, 5)
  if (blink) { r(g, '#ffffff', x + 14, y - 28, 2, 11); r(g, '#ffffff', x + 14, y - 8, 2, 2) }
  if (e.ai.mode !== 'honk') return
  // Headlights past the edge, nosing in as the horn runs out.
  const nose = reduced ? 5 : Math.round(7 * Math.min(1, 1.4 * (1 - e.ai.t / COPILOT.honk)))
  for (const at of [y - 1, y + 8]) {
    r(g, OUT, x, at - 1, nose + 2, 7)
    r(g, '#fff4ff', x, at, nose, 5)
    g.globalAlpha = 0.16
    for (let i = 0; i < 40; i += 2) r(g, '#fff4ff', x + nose + i, at - Math.floor(i / 8), 2, 5 + Math.floor(i / 4))
    g.globalAlpha = 1
  }
  lights.push({ x: left + 0.5, y: copilotRoad(e) - 0.6, r: 3, color: '#fff4ff', a: 0.9 })
}

// ---------------------------------------------------------------------------
// Over everything
// ---------------------------------------------------------------------------

export function lateshowOver(k: SideKit, s: GameState) {
  const { g, cx, cy, time, reduced, lights } = k
  if (s.map.id === 'weaver') weaverFlying(k, s)
  for (const e of s.map.enemies) {
    if (e.kind !== 'copilot') continue
    const x = Math.round(e.x * T) - cx
    const road = copilotRoad(e) * T - cy
    if (!e.dead && e.ai.mode === 'rev') {
      // About to go: its lamps flash pink, out past its sides where its own red does not swallow them.
      const lit = reduced || Math.floor(e.ai.t * 8) % 2 === 0
      for (const at of [-35, 28]) {
        warn(g, x + at, road - 15, 8, 7)
        if (lit) r(g, '#ffffff', x + at + 2, road - 13, 4, 3)
      }
      if (lit) for (const at of [-42, 39]) { warn(g, x + at, road - 13, 3, 1); warn(g, x + at, road - 9, 3, 1) }
      lights.push({ x: e.x - 2, y: e.y, r: 1.8, color: PINK, a: 0.9 }, { x: e.x + 2, y: e.y, r: 1.8, color: PINK, a: 0.9 })
    }
    // Spinning out: round and round, smaller, and gone.
    const t = e.deathT ?? 1
    if (!e.dead || t >= COPILOT.spin) continue
    const q = t / COPILOT.spin
    const turn = reduced ? 1 : Math.cos(t * 22)
    const c = sideFolkPic('copilot_side_rust', turn < 0)?.c ?? scale2x(sprite('copilot_side_rust', turn < 0))
    const w = Math.max(2, Math.round((c.width / 2) * Math.abs(turn) * (1 - q * 0.5)))
    const h = Math.round((c.height / 2) * (1 - q * 0.5))
    g.globalAlpha = 1 - q * q
    g.drawImage(c, Math.round(x - w / 2), road - h - Math.round(q * 10), w, h)
    g.globalAlpha = 1
  }
}

// ---------------------------------------------------------------------------
// The Screen: what the Weaver draws
// ---------------------------------------------------------------------------

const GOLD = '#ffd23f'
/** A hand put right is a step, not a danger: its picture in the pencil's greys. */
const RIGHT = ['#0b0616', '#454d59', '#68707b', '#a9b0b9', '#e8eaec'] as const

/** A box in px: a pink wash (`wash`, 0 to 1) in a hard pink rim with a dark one outside it. */
function pinkBox(g: G, x: number, y: number, w: number, h: number, wash: number) {
  g.globalAlpha = wash
  r(g, PINK, x, y, w, h)
  g.globalAlpha = 1
  for (const [c, o, t] of [[OUT, -2, 1], [PINK, -1, 2], [OUT, 1, 1]] as const) {
    r(g, c, x + o, y + o, w - 2 * o, t)
    r(g, c, x + o, y + h - o - t, w - 2 * o, t)
    r(g, c, x + o, y + o, t, h - 2 * o)
    r(g, c, x + w - o - t, y + o, t, h - 2 * o)
  }
}

/** Every px within `half` of the line from a to b, row by row: the lane as the pellet will fill it. */
function capsule(g: G, c: string, x0: number, y0: number, x1: number, y1: number, half: number, inner = -1) {
  const dx = x1 - x0
  const dy = y1 - y0
  const len2 = dx * dx + dy * dy || 1
  const left = Math.floor(Math.min(x0, x1) - half)
  const right = Math.ceil(Math.max(x0, x1) + half) + 1
  // (Each row is searched only round where the line crosses it, as far to each side as the width leans.)
  const lean = Math.abs(dy) > 1 ? half * (1 + Math.sqrt(len2) / Math.abs(dy)) : right - left
  for (let y = Math.floor(Math.min(y0, y1) - half); y <= Math.ceil(Math.max(y0, y1) + half); y++) {
    const mid = Math.abs(dy) > 1 ? x0 + dx * Math.max(0, Math.min(1, (y + 0.5 - y0) / dy)) : (x0 + x1) / 2
    let from = -1
    const to = Math.min(right, Math.ceil(mid + lean) + 1)
    for (let x = Math.max(left, Math.floor(mid - lean)); x <= to; x++) {
      const u = Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / len2))
      const d = Math.hypot(x + 0.5 - x0 - dx * u, y + 0.5 - y0 - dy * u)
      const on = d <= half && d > inner
      if (on && from < 0) from = x
      if (!on && from >= 0) { r(g, c, from, y, x - from, 1); from = -1 }
    }
  }
}

/** How far under the struck circle's middle the finger's gold ring is painted, classic px. */
const SIT = 6

/** The gold chevron, two tiles wide, its point at (x, y). */
function chevron(g: G, x: number, y: number) {
  for (const [c, grow] of [[OUT, 2], [GOLD, 0]] as const) {
    for (let i = 0; i < 16; i++) {
      const top = y - 5 - Math.floor(((15 - i) * 3) / 5)
      for (const side of [-1, 1]) {
        const at = x + (side < 0 ? -16 + i : 15 - i)
        r(g, c, at - grow / 2, top - grow, 1 + grow, 6 + grow * 2)
      }
    }
  }
}

/** The Screen under everything that moves: the slots, the ledges' hands, the arm and its hand, and every warning. */
function screen(k: SideKit, s: GameState) {
  const { g, cx, cy, time, reduced, lights, world } = k
  const info = mapInfo(world, s.map.id)
  const e = s.map.enemies.find(o => o.kind === 'weaver' && !o.dead)
  const pencil = '#7b838f'
  const mode = e?.ai.mode
  const now = e ? handsRight(e) : -1
  for (let n = 0; n < info.def.stamps!.length; n++) {
    const slot = weaverSlot(info, n)
    const x = slot.x * T - cx
    const y = slot.y * T - cy
    // A hand put right is the ledge (its level top is where one stands).
    if (s.flags[info.def.stamps![n]!.flag]) {
      const hr = cutoutCard2x(scale2x(toneSprite(sprite('weaver_hand_right'), RIGHT)), { border: 2, pad: 3 })
      g.drawImage(hr.c, x - 2 - 1.5, y - 1.5, hr.c.width / 2, hr.c.height / 2)
      continue
    }
    // Pencilled faint from the first: where a hand will lie.
    for (let i = 1; i < 47; i += 5) { r(g, pencil, x + i, y - 31, 3, 1); r(g, pencil, x + i, y - 1, 3, 1) }
    for (let j = 1; j < 31; j += 5) { r(g, pencil, x + 1, y - 32 + j, 1, 3); r(g, pencil, x + 46, y - 32 + j, 1, 3) }
    if (!(e && n === now && (mode === 'slam' || mode === 'rest'))) pencilHand(g, pencil, x + 15, y - 24)
  }
  if (!e) return
  const { ai } = e
  if (now < 3) {
    const slot = weaverSlot(info, now)
    const x = slot.x * T - cx
    const y = slot.y * T - cy
    const box = weaverFootprint(info, now)
    const bx = box.x * T - cx
    const by = box.y * T - cy
    const up = 1 * T - cy
    // The footprint, from the first of the tell until the hand is down.
    if (mode === 'draw' || mode === 'slam') {
      g.globalAlpha = 0.2
      r(g, PINK, x + 16, up, 16, by - up)
      g.globalAlpha = 1
      pinkBox(g, bx, by, box.w * T, box.h * T, 0.3)
    }
    // In the last second of a rest the outline fills: it is about to lift.
    if (mode === 'rest' && ai.t < 1) {
      const flick = reduced || Math.floor(ai.t * 8) % 2 === 0
      pinkBox(g, bx, by, box.w * T, box.h * T, flick ? 0.65 : 0.45)
    }
    // The arm and the hand. `foot`: the hand's lower edge.
    const hover = y - 36
    let foot: number | null = null
    let name = 'weaver_hand_reach'
    let tall = 32
    if (mode === 'draw') foot = Math.round(up + 40 + (hover - up - 40) * Math.min(1, (1 - ai.t / WEAVER.draw) * 1.3))
    else if (mode === 'slam') { name = 'weaver_hand_grab'; const q = 1 - Math.max(0, ai.t) / WEAVER.slam; foot = Math.round(hover + (y - hover) * q * q) }
    else if (mode === 'rest') { name = 'weaver_hand_rest'; tall = 24; foot = y }
    else if (mode === 'lift') { name = 'weaver_hand_rest'; tall = 24; foot = Math.round(y - (y - up) * (1 - Math.max(0, ai.t) / WEAVER.lift)) }
    if (foot !== null) {
      // (Faded once the hand is down: it is only what the hand hangs from, and the finger is what to look at.)
      g.globalAlpha = mode === 'rest' || mode === 'lift' ? 0.4 : 1
      arm(g, x + 16, up, foot - tall + 6)
      g.globalAlpha = 1
      // (The resting hand is drawn turned about, so that its gold finger is at the near end.)
      const hs = cutoutCard2x(scale2x(sprite(name, name === 'weaver_hand_rest')), { border: 2, pad: 3 })
      g.drawImage(hs.c, x + (name === 'weaver_hand_rest' ? 3 : 0) - 1.5, foot - tall - 1.5, hs.c.width / 2, hs.c.height / 2)
    }
  }
  // The arm drawn up from the hand just put right.
  if (mode === 'gap' && now > 0 && ai.t > WEAVER.gap - 0.5) {
    const done = weaverSlot(info, now - 1)
    const up = 1 * T - cy
    g.globalAlpha = 0.4
    arm(g, done.x * T - cx + 16, up, Math.round(up + (done.y * T - cy - up) * ((ai.t - (WEAVER.gap - 0.5)) / 0.5)))
    g.globalAlpha = 1
  }
  // The ripple's way.
  const c = ctx(world, s, [])
  for (const b of weaverStrips(c, e)) {
    pinkBox(g, Math.round(b.x * T) - cx, b.y * T - cy, Math.round(b.w * T), b.h * T, 0.3)
    const mid = weaverSlot(info, now).x + 1.5
    const way = b.x + b.w / 2 < mid ? -1 : 1
    const run = reduced ? 0 : Math.floor(time * 40) % 20
    for (let i = run; i < b.w * T - 8; i += 20) {
      const at = Math.round(mid * T) - cx + way * i
      for (let j = 0; j < 4; j++) { r(g, PINK, at + way * j, b.y * T - cy + 4 + j, 2, 1); r(g, PINK, at + way * j, b.y * T - cy + 11 - j, 2, 1) }
    }
  }
  // The scribble's lane: as wide as what its pellet takes.
  const lane = weaverLane(e)
  if (lane) {
    const half = (lane.w / 2) * T
    const [x0, y0, x1, y1] = [lane.x0 * T - cx, lane.y0 * T - cy, lane.x1 * T - cx, lane.y1 * T - cy]
    g.globalAlpha = ai.sk === 'aim' ? 0.3 : 0.18
    capsule(g, PINK, x0, y0, x1, y1, half)
    g.globalAlpha = 1
    capsule(g, OUT, x0, y0, x1, y1, half + 2, half + 1)
    capsule(g, PINK, x0, y0, x1, y1, half + 1, half - 1)
    // A pencil's wavering stroke down its middle, as far as it has been drawn.
    const k2 = ai.sk === 'aim' ? 1 - (ai.st as number) / WEAVER.scribble.warn : 1
    const len = Math.hypot(x1 - x0, y1 - y0) || 1
    for (let i = 0; i < len * k2; i += 2) {
      const wob = Math.sin(i * 0.55) * 3
      r(g, PINK, Math.round(x0 + ((x1 - x0) * i) / len - ((y1 - y0) / len) * wob), Math.round(y0 + ((y1 - y0) * i) / len + ((x1 - x0) / len) * wob), 2, 2)
    }
  }
  // The bite: outlined while it is told, filled as it snaps.
  if (mode === 'bite' || mode === 'snap') {
    const q = WEAVER.rect
    const snap = mode === 'snap'
    pinkBox(g, q.x * T - cx, Math.round(q.y * T) - cy, q.w * T, Math.round(q.h * T), snap ? 0.75 : 0.18)
    const teeth = snap ? 10 : 5
    for (let i = 2; i < q.w * T - 6; i += 12) {
      for (let j = 0; j < teeth; j++) {
        r(g, snap ? '#ffffff' : PINK, q.x * T - cx + i + j / 2, Math.round(q.y * T) - cy + 2 + j, Math.max(1, 8 - j), 1)
        r(g, snap ? '#ffffff' : PINK, q.x * T - cx + i + j / 2, Math.round((q.y + q.h) * T) - cy - 3 - j, Math.max(1, 8 - j), 1)
      }
    }
  }
  // The finger: a golden beam rising cleanly from the resting hand's raised fingertip into the pulsing stomp ring.
  const f = weaverFinger(info, e)
  if (f) {
    const slot = weaverSlot(info, now)
    const tipX = slot.x * T - cx + 5.5
    const tipY = slot.y * T - cy - 13.5
    const x = Math.round(f.x * T) - cx
    const y = Math.round(f.y * T) - cy + SIT
    // Rising golden gleam connecting the crooked fingertip straight into the stomp target ring.
    g.save()
    const beam = g.createLinearGradient(tipX, tipY, x, y)
    beam.addColorStop(0, 'rgba(255,210,63,0.85)')
    beam.addColorStop(0.55, 'rgba(255,232,120,0.48)')
    beam.addColorStop(1, 'rgba(255,210,63,0.12)')
    g.strokeStyle = beam
    g.lineWidth = 3.5
    g.beginPath()
    g.moveTo(tipX, tipY)
    g.quadraticCurveTo((tipX + x) / 2, (tipY + y) / 2 + 2, x, y)
    g.stroke()
    g.strokeStyle = '#fff8c4'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(tipX, tipY)
    g.quadraticCurveTo((tipX + x) / 2, (tipY + y) / 2 + 2, x, y)
    g.stroke()
    // Soft radial golden halo at fingertip and ring.
    const pulse = reduced ? 0 : Math.sin(time * 7) * 1.2
    const rad = WEAVER.finger * T - 2.5 + pulse
    g.lineWidth = 3.5
    g.strokeStyle = OUT
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke()
    g.lineWidth = 1.6
    g.strokeStyle = GOLD
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke()
    g.lineWidth = 0.6
    g.strokeStyle = '#fff8c4'
    g.beginPath(); g.arc(x, y, rad - 0.6, -Math.PI * 0.85, -Math.PI * 0.15); g.stroke()
    g.restore()
    chevron(g, x, y - Math.round(WEAVER.finger * T) - 3 - (reduced ? 0 : Math.round(Math.abs(Math.sin(time * 4)) * 3.5)))
    lights.push({ x: f.x, y: f.y + SIT / T, r: 2.6, color: GOLD, a: 0.95 })
  }
}

/** The arm: its 2× smoothed picture tiled down from the ceiling (`from`) to `to`, px. */
function arm(g: G, x: number, from: number, to: number) {
  const c = scale2x(sprite('weaver_arm'))
  const ch = c.height / 2
  const cw = c.width / 2
  for (let y = to; y > from; y -= ch) {
    const h = Math.min(ch, y - from)
    g.drawImage(c, 0, Math.round((ch - h) * 2), c.width, Math.round(h * 2), x, y - h, cw, h)
  }
}

/** What flies and runs: the ripple's waves and the pellet. */
function weaverFlying(k: SideKit, s: GameState) {
  const { g, cx, cy, time, reduced, lights } = k
  const e = s.map.enemies.find(o => o.kind === 'weaver' && !o.dead)
  if (!e) return
  for (const w of weaverWaves(e)) {
    const x = Math.round(w.x * T) - cx
    const floor = WEAVER.floor * T - cy
    // A breaking crest, a tile tall: steep in front, trailing behind.
    for (let i = -8; i < 8; i++) {
      const ahead = i * w.way
      const h = ahead >= 0 ? 15 - Math.floor((ahead * ahead) / 6) : 15 + Math.floor(ahead * 1.4)
      if (h < 2) continue
      r(g, OUT, x + i - 1, floor - h - 1, 3, h + 1)
    }
    for (let i = -8; i < 8; i++) {
      const ahead = i * w.way
      const h = ahead >= 0 ? 15 - Math.floor((ahead * ahead) / 6) : 15 + Math.floor(ahead * 1.4)
      if (h < 2) continue
      r(g, PINK, x + i, floor - h, 1, h)
      r(g, '#ffffff', x + i, floor - h, 1, 2)
    }
    lights.push({ x: w.x, y: WEAVER.floor - 0.5, r: 1.6, color: PINK, a: 0.7 })
  }
  const p = weaverPellet(e)
  if (!p) return
  const x = Math.round(p.x * T) - cx
  const y = Math.round(p.y * T) - cy
  const rad = Math.round(WEAVER.scribble.r * T)
  capsule(g, OUT, x, y, x, y, rad + 1.5)
  capsule(g, PINK, x, y, x, y, rad)
  // A knot of pencil in it, turning.
  const turn = reduced ? 0 : time * 18
  for (let i = 0; i < 14; i++) {
    const a = turn + i * 1.9
    const d = 1 + ((i * 5) % 6)
    r(g, i % 3 ? OUT : '#ffffff', Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 1)
  }
  lights.push({ x: p.x, y: p.y, r: 1.8, color: PINK, a: 0.9 })
}
