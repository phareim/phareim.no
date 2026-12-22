/**
 * The painter of Act Three (docs/worlds/act-three.md), read by the side painter (`side.ts`): the Fogstage's colours
 * behind the scenery and its backdrops, and THE LENS's picture (`engine/lens.ts`) — what is false and what is hidden,
 * and the ring round a still hero's feet. Read-only on the game state.
 *
 * A false thing is drawn exactly as the real one, by the real one's own code; under the glass it fades to a pale cyan
 * outline of what it pretended to be, never pink, never gold. A hidden thing is drawn by the glass alone, and once
 * shown stays faint for the visit.
 *
 * And the stage's own hazards: the pieces BARD hides in and BARD itself, its stencils, the sandbags, the
 * understudy's lane and the gondola's plate. THE HALLUCINATOR is here whole (`engine/bossHallucinator.ts`): its three
 * bodies, its lying white bar and the glass's cyan one, the claim's arrow, its stencils and crates (real and painted
 * by one piece of code, so that only the stencil and the glass tell them apart), the gold rail, the plate's cone and
 * ring, and the white puffs. Pink is a blow to come, and nothing false is ever pink or gold.
 *
 * STAND-INS, drawn here in code: the backdrops (joists and fog; painted flats; ropes and rigging; night and the
 * cable); BARD's three pieces (a door, a chest, a rope end); the sandbag and its rope; the plate, its cone and ring;
 * the gold rail; the white and cyan bars and the claim's arrow.
 */
import type { Enemy, GameState, MapDef, MapState, Rect } from '../types'
import { HERO_R, TILE, TOUGH } from '../types'
import { LENS, glassThings, isFalse, lieGone, type GlassThing } from '../engine/lens'
import { BARD, BARD_SET, bardBags, bardBoxes, bardOpen, bardOut, bardPiece, bardUnseen, type BardPiece } from '../engine/bossBard'
import { BAG, bagAt, bagsOf, column, type Box } from '../engine/sandbag'
import { HALLU, halluAims, halluBodies, halluBoxes, halluLain, halluOpen, halluPaint, halluPopped, halluShown } from '../engine/bossHallucinator'
import { PLATFORM } from '../world/tiles'
import { has, mapInfo, type MapInfo } from '../engine/map'
import { hash2 } from './tiles'
import { makeCanvas, silhouette, sprite } from './sheet'
import { backdropImage, drawBackdropImage } from './backdropPack'
import { chest, type Ink, type SideKit } from './side'
import { cutoutCard2x, scale2x, sideFolkPic, type SidePic } from './sideActors'
import { chestPic2x, paintDoorway2x, paintPlatform2x, T2 } from './sideArt'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement
const T = TILE
const r = (g: G, c: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

// ---------------------------------------------------------------------------
// The scenery's colours and what hangs behind it
// ---------------------------------------------------------------------------

/** Under the stage: the Fogstage's slate, fog-lilac edges and sea-dark air; no pink and no gold in any of it. */
const STAGE_INK: Ink = { sky: '#0a141c', sky2: '#0f1e28', far: '#17323a', face: '#4a4262', shade: '#2c2640', mortar: '#3b3452', top: '#8f86ac', lip: '#dcd6ee', wood: '#6e5a62', woodL: '#c4b0b4' }
const ofAct = (def: Pick<MapDef, 'keyring'>) => def.keyring === 'actthree'
export const actInk = (def: Pick<MapDef, 'keyring'>): Ink | null => (ofAct(def) ? STAGE_INK : null)

type Scene = (g: G, x: number, y: number, w: number, h: number, dx: number, z: Rect, time: number) => void

/** Scene one: the stage's joists and posts, and fog lying along the bottom of them. */
const joists: Scene = (g, x, y, w, h, dx, z, time) => {
  for (let i = -2; i < w / 56 + 2; i++) {
    const px = x + dx + i * 56 + 10
    r(g, '#122a30', px, y, 6, h)
    r(g, '#183840', px, y, 1, h)
  }
  for (let row = 40; row < h; row += 64) {
    r(g, '#142e36', x, y + row, w, 5)
    r(g, '#1c4048', x, y + row, w, 1)
    for (let i = -2; i < w / 56 + 2; i++) {
      const px = x + dx + i * 56 + 16
      for (let k = 0; k < 20; k++) r(g, '#122a30', px + k * 2, y + row + 5 + k, 3, 1)
    }
  }
  fog(g, x, y, w, h, z, time)
}
/** Scene two: painted flats on their braces, a hill and an arch on each. */
const flats: Scene = (g, x, y, w, h, dx, z, time) => {
  for (let floor = h + 20; floor > 0; floor -= 118) {
    for (let i = -2; i < w / 62 + 2; i++) {
      const tall = 66 + Math.floor(hash2(i, floor, 61) * 34)
      const px = x + dx + i * 62 + Math.floor(hash2(i, floor, 62) * 8)
      const py = y + floor - tall
      r(g, '#142c34', px, py, 46, tall)
      r(g, '#1d4048', px, py, 46, 1)
      r(g, '#1d4048', px, py, 1, tall)
      if (hash2(i, floor, 63) > 0.5) {
        for (let k = 0; k < 18; k++) r(g, '#183a38', px + 3 + k, py + tall - 8 - k, 40 - k * 2, 1)
      } else {
        r(g, '#0c1a22', px + 13, py + 24, 20, tall - 24)
        r(g, '#0c1a22', px + 17, py + 18, 12, 6)
      }
    }
  }
  fog(g, x, y, w, h, z, time)
}
/** Scene three: ropes from the grid, a batten here and there, a counterweight. */
const rigging: Scene = (g, x, y, w, h, dx, z, time) => {
  for (let i = -3; i < w / 22 + 3; i++) {
    const px = x + dx + i * 22 + Math.floor(hash2(i, z.y, 71) * 10)
    r(g, '#1a343a', px, y, 1, h)
    if (hash2(i, z.y, 72) > 0.7) r(g, '#17323a', px - 3, y + Math.floor(hash2(i, z.y, 73) * (h - 20)), 7, 14)
  }
  for (let row = 28; row < h; row += 72) { r(g, '#142e36', x, y + row, w, 3); r(g, '#1c4048', x, y + row, w, 1) }
  fog(g, x, y, w, h, z, time)
}
/** Slow luminous banks of stage fog, thickest low down, drifting smoothly in layered wisps. */
function fog(g: G, x: number, y: number, w: number, h: number, z: Rect, time: number) {
  const was = g.globalAlpha
  for (let i = 0; i < 4; i++) {
    g.globalAlpha = was * (0.045 + i * 0.018)
    const top = y + h - 62 + i * 14
    const drift = time * (2.6 + i * 0.9) + hash2(i, z.x, 81) * 64
    for (let k = -1; k < w / 52 + 2; k++) {
      const px = x + k * 52 + (drift % 52)
      g.fillStyle = '#9ac0c8'
      g.beginPath()
      g.ellipse(px + 20, top, 24, 5 + i * 0.6, 0, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.globalAlpha = was
}
/** Scene four (`actcable`, `actgondola`): moonlit night over the Fogstage sea of clouds, distant theatre skyline, sweeping spotlights and heavy braided steel cable. */
const night: Scene = (g, x, y, w, h, dx, z, time) => {
  const visTop = Math.max(y, 0)
  const skyH = Math.max(80, y + h - visTop)
  // Deep theatrical night-teal sky gradient.
  const grad = g.createLinearGradient(0, visTop, 0, y + h)
  grad.addColorStop(0, '#060c14')
  grad.addColorStop(0.45, '#0b1824')
  grad.addColorStop(0.78, '#132a36')
  grad.addColorStop(1, '#20424e')
  g.fillStyle = grad
  g.fillRect(x, y, w, h)

  // Layered twinkling stars (0.5 logical px = 1 hi-res px).
  for (let i = 0; i < 72; i++) {
    const sx = x + hash2(i, z.x, 91) * w
    const sy = visTop + 4 + hash2(i, z.x, 92) * (skyH * 0.72)
    const tw = 0.55 + 0.45 * Math.sin(time * (1.5 + (i % 4)) + i * 1.9)
    g.globalAlpha = (i % 5 === 0 ? 0.9 : 0.45) * tw
    r(g, i % 5 ? '#487482' : '#c6e2e8', sx, sy, i % 11 === 0 ? 1 : 0.5, i % 11 === 0 ? 1 : 0.5)
  }
  g.globalAlpha = 1

  // Luminous crescent moon & soft mist halo in upper-left sky (clean crescent path so halo stays unbroken!).
  const mx = x + w * 0.22
  const my = visTop + Math.min(34, skyH * 0.22)
  const halo = g.createRadialGradient(mx, my, 4, mx, my, 30)
  halo.addColorStop(0, 'rgba(180,224,232,0.24)')
  halo.addColorStop(0.55, 'rgba(130,180,196,0.08)')
  halo.addColorStop(1, 'rgba(12,26,38,0)')
  g.fillStyle = halo
  g.fillRect(mx - 30, my - 30, 60, 60)
  g.fillStyle = '#d8eef2'
  g.beginPath()
  g.arc(mx, my, 9, 0.55, Math.PI * 2 - 1.15, false)
  g.quadraticCurveTo(mx - 2.5, my + 0.5, mx + Math.cos(0.55) * 9, my + Math.sin(0.55) * 9)
  g.closePath()
  g.fill()

  // Faint sweeping stage searchlights rising from the Fogstage below.
  g.save()
  for (const [bx, speed, phase] of [[0.28, 0.35, 0.4], [0.74, -0.28, 2.1]] as const) {
    const ox = x + w * bx
    const oy = y + h - 18
    const ang = -Math.PI / 2 + Math.sin(time * speed + phase) * 0.36
    const len = skyH * 1.15
    const beam = g.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len)
    beam.addColorStop(0, 'rgba(154,198,210,0.12)')
    beam.addColorStop(1, 'rgba(154,198,210,0)')
    g.fillStyle = beam
    g.beginPath()
    g.moveTo(ox - 2, oy)
    g.lineTo(ox + Math.cos(ang - 0.08) * len, oy + Math.sin(ang - 0.08) * len)
    g.lineTo(ox + Math.cos(ang + 0.08) * len, oy + Math.sin(ang + 0.08) * len)
    g.lineTo(ox + 2, oy)
    g.closePath()
    g.fill()
  }
  g.restore()

  // Distant Fogstage theater domes & rigging tower silhouettes emerging from the cloud sea.
  const horiz = y + h - 42
  for (let i = 0; i < 6; i++) {
    const bw = 22 + hash2(i, z.x, 94) * 28
    const bh = 16 + hash2(i, z.x, 95) * 26
    const bx = x + i * 44 + (dx >> 2)
    r(g, '#0e222e', bx, horiz - bh, bw, bh + 44)
    r(g, '#1a3b48', bx, horiz - bh, bw, 1)
    if (i % 2 === 0) {
      // Spire / rigging mast with tiny dim signal light.
      r(g, '#163240', bx + bw * 0.5, horiz - bh - 12, 1, 12)
      r(g, '#8fb4bc', bx + bw * 0.5, horiz - bh - 13, 1, 1)
    }
  }

  // Heavy braided steel suspension cable with riveted clamps & thin guide wire.
  const xTop = x + dx + w * 0.72
  const xBot = x + dx + w * 0.28
  g.strokeStyle = '#071119'
  g.lineWidth = 6.5
  g.beginPath(); g.moveTo(xBot, y + h); g.lineTo(xTop, y); g.stroke()
  g.strokeStyle = '#1f414d'
  g.lineWidth = 4.5
  g.beginPath(); g.moveTo(xBot, y + h); g.lineTo(xTop, y); g.stroke()
  g.strokeStyle = '#3f6e7c'
  g.lineWidth = 1.2
  g.beginPath(); g.moveTo(xBot - 1.2, y + h); g.lineTo(xTop - 1.2, y); g.stroke()
  // Secondary thin parallel guide cable.
  g.strokeStyle = 'rgba(63,110,124,0.45)'
  g.lineWidth = 0.75
  g.beginPath(); g.moveTo(xBot + 14, y + h); g.lineTo(xTop + 14, y); g.stroke()
  // Heavy steel cable clamps & bolts spaced cleanly along the main line.
  for (let k = 24; k < h; k += 44) {
    const t = k / h
    const cx2 = xTop + (xBot - xTop) * t
    const cy2 = y + k
    r(g, '#071119', cx2 - 5, cy2 - 2, 10, 4.5)
    r(g, '#2e5866', cx2 - 4, cy2 - 1.5, 8, 3)
    r(g, '#6fa0ae', cx2 - 3.5, cy2 - 1.5, 7, 1)
  }

  // Rolling moonlit sea of stage mist along the bottom.
  fog(g, x, y, w, h, z, time)
  const mist = g.createLinearGradient(0, y + h - 54, 0, y + h)
  mist.addColorStop(0, 'rgba(143,180,188,0)')
  mist.addColorStop(0.55, 'rgba(143,180,188,0.16)')
  mist.addColorStop(1, 'rgba(143,180,188,0.34)')
  g.fillStyle = mist
  g.fillRect(x, y + h - 54, w, 54)
  fog(g, x, y + 6, w, h, z, time * 1.6)
}
const SCENES: Record<string, Scene> = { actunder: joists, actdoors: joists, actbard: flats, actflats: flats, actwings: flats, actloft: rigging, actstudy: rigging, actcable: night, actgondola: night }
/** The backstage rooms that wear the painted rigging & flats pixel-art backdrop (cable & gondola stay in open night). */
const STAGE_ROOMS: ReadonlySet<string> = new Set(['actunder', 'actdoors', 'actbard', 'actflats', 'actwings', 'actloft', 'actstudy'])

/**
 * Layered theatrical cut-paper proscenium curtains suspended on visible braided twine threads,
 * plus backstage glowing CRT stage monitors casting soft cyan & magenta phosphor pools onto paper flats.
 */
function paintProsceniumAndMonitors(
  g: G,
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
  z: Rect,
  time: number,
  reduced: boolean,
  openSky: boolean,
) {
  const visTop = Math.max(y, 0)
  const visBot = Math.min(y + h, visTop + 260)
  const sway = reduced ? 0 : Math.sin(time * 0.9 + z.x * 0.3) * 1.4

  // 1. Glowing CRT Stage Monitors tucked on backstage parallax shelves (cyan/magenta phosphor pools onto flats).
  const monitors = openSky
    ? [{ fracX: 0.16, offY: 66, color: '#2ff3ff', glow: 'rgba(47,243,255,0.16)', screen: '#123e4c' }]
    : [
        { fracX: 0.22, offY: 68, color: '#2ff3ff', glow: 'rgba(47,243,255,0.17)', screen: '#123d4c' },
        { fracX: 0.78, offY: 54, color: '#ff2fa0', glow: 'rgba(255,47,160,0.13)', screen: '#3c1434' },
      ]

  for (let i = 0; i < monitors.length; i++) {
    const mon = monitors[i]!
    const mx = Math.round(x + w * mon.fracX + dx * 0.42)
    const my = Math.round(Math.min(y + h - 46, visTop + mon.offY))
    const mw = 24
    const mh = 18

    // Soft phosphor light pool cast onto surrounding backstage paper flats.
    const pulse = reduced ? 1 : 0.88 + 0.12 * Math.sin(time * 2.8 + i * 2.1)
    const pool = g.createRadialGradient(mx + mw / 2, my + mh / 2, 4, mx + mw / 2, my + mh / 2, 42)
    pool.addColorStop(0, mon.glow)
    pool.addColorStop(1, 'rgba(10, 20, 28, 0)')
    g.save()
    g.globalAlpha = pulse
    g.fillStyle = pool
    g.fillRect(mx - 32, my - 28, mw + 64, mh + 56)

    // Visible twine suspension cords holding the stage monitor rig from the fly-loft grid.
    g.globalAlpha = 0.52
    r(g, '#524432', mx + 3, visTop, 1.2, my - visTop)
    r(g, '#d8c7a3', mx + 3, visTop, 0.5, my - visTop)
    r(g, '#524432', mx + mw - 4, visTop, 1.2, my - visTop)
    r(g, '#d8c7a3', mx + mw - 4, visTop, 0.5, my - visTop)

    // Cut-paper CRT monitor bezel with warm cream scissor-cut edge & kraft shadow.
    g.globalAlpha = 0.86
    r(g, '#070a12', mx - 1, my - 1, mw + 2, mh + 2)
    r(g, 'rgba(250,240,220,0.42)', mx - 1, my - 1, mw + 1, 1)
    r(g, 'rgba(250,240,220,0.34)', mx - 1, my - 1, 1, mh + 1)
    r(g, '#202634', mx, my, mw, mh)
    r(g, '#313a4e', mx + 1, my + 1, mw - 2, 1.5)
    // Recessed glass CRT face + phosphor tint + delicate scanlines.
    r(g, '#0a0e18', mx + 2.5, my + 2.5, mw - 5, mh - 6)
    r(g, mon.screen, mx + 3.5, my + 3.5, mw - 7, mh - 8)
    g.globalAlpha = 0.45 * pulse
    r(g, mon.color, mx + 4.5, my + 4.5, mw - 9, mh - 10)
    // Horizontal scanlines & curved glass corner specular glint.
    g.globalAlpha = 0.35
    for (let sy = my + 4; sy < my + mh - 5; sy += 2) r(g, '#070a12', mx + 3.5, sy, mw - 7, 0.5)
    g.globalAlpha = 0.65
    r(g, '#faf0dc', mx + 4.5, my + 4.5, 4, 1)
    r(g, '#faf0dc', mx + 4.5, my + 5.5, 1.5, 2)
    // Tiny glowing power LED on lower bezel.
    const ledOn = reduced || Math.floor(time * 2 + i) % 3 !== 0
    g.globalAlpha = ledOn ? 0.9 : 0.35
    r(g, mon.color, mx + mw - 5, my + mh - 2.5, 1.5, 1.5)
    g.restore()
  }

  // 2. Visible braided twine threads descending from the grid to hang the paper proscenium curtains.
  g.save()
  const twineXs = [x + 12, x + 28, x + w * 0.36, x + w * 0.64, x + w - 28, x + w - 12]
  for (let i = 0; i < twineXs.length; i++) {
    const tx = twineXs[i]! + (i === 2 || i === 3 ? sway * 0.35 : 0)
    const drop = i === 2 || i === 3 ? 22 : openSky ? 34 : 52
    g.globalAlpha = 0.58
    r(g, '#4f4030', tx - 0.5, visTop, 1.4, drop)
    r(g, '#dfd0ae', tx, visTop, 0.6, drop)
    // Small twine knot bead where cord meets the paper curtain.
    r(g, '#faf0dc', tx - 1, visTop + drop - 1, 2.2, 2)
  }

  // 3. Layered theatrical cut-paper proscenium side wings (slimmer on open-sky cable/gondola maps).
  const wingW = openSky ? 18 : 28
  const wingLayers = [
    { off: 0, width: wingW, fill: '#171426', fold: '#231e38', edge: 'rgba(250,240,220,0.28)' },
    { off: 4, width: Math.round(wingW * 0.62), fill: '#221c34', fold: '#32294a', edge: 'rgba(250,240,220,0.40)' },
  ] as const

  for (const side of [-1, 1] as const) {
    for (let li = 0; li < wingLayers.length; li++) {
      const L = wingLayers[li]!
      const sw = L.width
      const baseX = side < 0 ? x + L.off : x + w - L.off - sw
      const drift = sway * (li === 0 ? 0.5 : 0.9) * side
      // Soft drop shadow cast by the paper wing onto the backdrop.
      g.globalAlpha = 0.32
      g.fillStyle = '#060810'
      g.beginPath()
      if (side < 0) {
        g.moveTo(baseX, visTop)
        g.lineTo(baseX + sw + 4 + drift, visTop)
        g.quadraticCurveTo(baseX + sw * 0.62 + 4 + drift, visTop + (visBot - visTop) * 0.48, baseX + sw * 0.86 + 4, visBot)
        g.lineTo(baseX, visBot)
      } else {
        g.moveTo(baseX + sw, visTop)
        g.lineTo(baseX - 4 + drift, visTop)
        g.quadraticCurveTo(baseX + sw * 0.38 - 4 + drift, visTop + (visBot - visTop) * 0.48, baseX + sw * 0.14 - 4, visBot)
        g.lineTo(baseX + sw, visBot)
      }
      g.closePath()
      g.fill()

      // Main pleated cut-paper curtain wing.
      g.globalAlpha = openSky ? 0.72 : 0.84
      g.fillStyle = L.fill
      g.beginPath()
      if (side < 0) {
        g.moveTo(baseX, visTop)
        g.lineTo(baseX + sw + drift, visTop)
        g.quadraticCurveTo(baseX + sw * 0.58 + drift, visTop + (visBot - visTop) * 0.48, baseX + sw * 0.82, visBot)
        g.lineTo(baseX, visBot)
      } else {
        g.moveTo(baseX + sw, visTop)
        g.lineTo(baseX + drift, visTop)
        g.quadraticCurveTo(baseX + sw * 0.42 + drift, visTop + (visBot - visTop) * 0.48, baseX + sw * 0.18, visBot)
        g.lineTo(baseX + sw, visBot)
      }
      g.closePath()
      g.fill()

      // Pleat ridge lines + warm cream scissor-cut curtain edge!
      g.globalAlpha = 0.6
      g.strokeStyle = L.fold
      g.lineWidth = 1.5
      g.beginPath()
      const pleatX = side < 0 ? baseX + sw * 0.42 : baseX + sw * 0.58
      g.moveTo(pleatX, visTop)
      g.quadraticCurveTo(pleatX + drift * 0.6, visTop + (visBot - visTop) * 0.5, pleatX, visBot)
      g.stroke()

      g.globalAlpha = 0.75
      g.strokeStyle = L.edge
      g.lineWidth = 1
      g.beginPath()
      if (side < 0) {
        g.moveTo(baseX + sw + drift, visTop)
        g.quadraticCurveTo(baseX + sw * 0.58 + drift, visTop + (visBot - visTop) * 0.48, baseX + sw * 0.82, visBot)
      } else {
        g.moveTo(baseX + drift, visTop)
        g.quadraticCurveTo(baseX + sw * 0.42 + drift, visTop + (visBot - visTop) * 0.48, baseX + sw * 0.18, visBot)
      }
      g.stroke()
    }
  }

  // 4. Overhead scalloped cut-paper proscenium valance suspended across the top edge.
  const scallops = Math.max(4, Math.round(w / 46))
  const segW = w / scallops
  const valH = openSky ? 11 : 15
  // Drop shadow under scalloped paper valance.
  g.globalAlpha = 0.34
  g.fillStyle = '#05070e'
  g.beginPath()
  g.moveTo(x, visTop)
  for (let i = 0; i < scallops; i++) {
    const sx = x + i * segW
    g.quadraticCurveTo(sx + segW * 0.5, visTop + valH + 6, sx + segW, visTop + valH - 1)
  }
  g.lineTo(x + w, visTop)
  g.closePath()
  g.fill()

  // Main cut-paper valance body + warm cream scissor-cut scallop rim.
  g.globalAlpha = 0.86
  g.fillStyle = '#241e36'
  g.beginPath()
  g.moveTo(x, visTop)
  g.lineTo(x, visTop + valH - 3)
  for (let i = 0; i < scallops; i++) {
    const sx = x + i * segW
    g.quadraticCurveTo(sx + segW * 0.5, visTop + valH + 4, sx + segW, visTop + valH - 3)
  }
  g.lineTo(x + w, visTop)
  g.closePath()
  g.fill()

  g.globalAlpha = 0.48
  g.strokeStyle = '#faf0dc'
  g.lineWidth = 0.9
  g.beginPath()
  g.moveTo(x, visTop + valH - 3)
  for (let i = 0; i < scallops; i++) {
    const sx = x + i * segW
    g.quadraticCurveTo(sx + segW * 0.5, visTop + valH + 4, sx + segW, visTop + valH - 3)
  }
  g.stroke()

  // Tiny brass brads pinning the valance corners along the header batten.
  g.globalAlpha = 0.72
  for (let i = 1; i < scallops; i++) {
    const bx = x + i * segW
    r(g, '#e2b245', bx - 1, visTop + valH - 5, 2, 2)
    r(g, '#fff2a6', bx - 1, visTop + valH - 5, 1, 1)
  }
  g.restore()
}

export function actBackdrop(def: MapDef): ((k: SideKit, z: Rect) => void) | null {
  if (!ofAct(def)) return null
  const scene = SCENES[def.id] ?? flats
  const usePack = STAGE_ROOMS.has(def.id)
  const openSky = def.id === 'actcable' || def.id === 'actgondola'
  return (k, z) => {
    const { g, cx, cy, vw, vh, time, reduced } = k
    const x = z.x * T - cx
    const y = z.y * T - cy
    const w = z.w * T
    const h = z.h * T
    const dx = Math.round((cx - (z.x * T + (w - vw) / 2)) / 2)
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    const img = usePack ? backdropImage('actthree') : openSky ? backdropImage('actsky') : null
    if (img) {
      drawBackdropImage(g, img, x, y, w, h, cx, cy, vw, vh, z, { color: STAGE_INK.sky, alpha: usePack ? 0.24 : 0.16 })
      if (openSky) {
        // Keep the braided suspension cable alive over the painted night sky!
        const xTop = x + dx + w * 0.72
        const xBot = x + dx + w * 0.28
        g.strokeStyle = '#071119'; g.lineWidth = 6.5
        g.beginPath(); g.moveTo(xBot, y + h); g.lineTo(xTop, y); g.stroke()
        g.strokeStyle = '#1f414d'; g.lineWidth = 4.5
        g.beginPath(); g.moveTo(xBot, y + h); g.lineTo(xTop, y); g.stroke()
        g.strokeStyle = '#3f6e7c'; g.lineWidth = 1.2
        g.beginPath(); g.moveTo(xBot - 1.2, y + h); g.lineTo(xTop - 1.2, y); g.stroke()
      }
      paintProsceniumAndMonitors(g, x, y, w, h, dx, z, time, reduced, openSky)
      fog(g, x, y, w, h, z, reduced ? 0 : time)
      g.restore()
      return
    }
    r(g, STAGE_INK.sky, x, y, w, h)
    r(g, STAGE_INK.sky2, x, y + Math.round(h * 0.55), w, h)
    // (Half the camera's way sideways, as every side map's near layer.)
    scene(g, x, y, w, h, dx, z, reduced ? 0 : time)
    paintProsceniumAndMonitors(g, x, y, w, h, dx, z, time, reduced, openSky)
    g.restore()
  }
}

// ---------------------------------------------------------------------------
// The glass
// ---------------------------------------------------------------------------

/** What the glass draws a false thing as: pale cyan, never the pink of a warning or the gold of an opening. */
export const GLASS = '#b4f6ff'

const edges = new WeakMap<Canvas, Canvas>()
/** The outline of a picture, 2 px inside its own edge, in the glass's cyan. */
export function outlineOf(src: Canvas): Canvas {
  let out = edges.get(src)
  if (out) return out
  const { width: w, height: h } = src
  const data = src.getContext('2d')!.getImageData(0, 0, w, h).data
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3]! > 127
  out = makeCanvas(w, h)
  const g = out.getContext('2d')!
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solid(x, y)) continue
    if ([1, 2].some(d => !solid(x - d, y) || !solid(x + d, y) || !solid(x, y - d) || !solid(x, y + d))) r(g, GLASS, x, y)
  }
  edges.set(src, out)
  return out
}

/** A platform's or a doorway's picture, on a sheet of its own: (dx, dy) from the first tile's corner. */
interface Cut { canvas: Canvas; dy: number; w: number }
const cuts = new WeakMap<MapInfo, Map<number, Cut | null>>()
/** The cut for a false or hidden ledge (a whole run, on its first tile; null on the others) or a false door, at 2× hi-res. */
function cutOf(info: MapInfo, ink: Ink, t: GlassThing): Cut | null {
  let all = cuts.get(info)
  if (!all) cuts.set(info, all = new Map())
  const had = all.get(t.i)
  if (had !== undefined) return had
  const list = glassThings(info)
  const like = (x: number) => list.some(o => o.is === t.is && o.y === t.y && o.x === x)
  let cut: Cut | null = null
  if (t.is === 'door') {
    const canvas = makeCanvas(T2, T2 + 6)
    paintDoorway2x(canvas.getContext('2d')!, ink, 0, 6, 'stage')
    cut = { canvas, dy: -3, w: 1 }
  } else if (!like(t.x - 1)) {
    let n = 1
    while (like(t.x + n)) n++
    const canvas = makeCanvas(n * T2, T2)
    const g = canvas.getContext('2d')!
    for (let k = 0; k < n; k++) paintPlatform2x(g, ink, k * T2, 0, k === 0, k === n - 1, 'stage')
    cut = { canvas, dy: 0, w: n }
  }
  all.set(t.i, cut)
  return cut
}

/** A picture at `a`, and the context's own alpha as it was. */
function faded(g: G, a: number, draw: () => void) {
  if (a <= 0.004) return
  const was = g.globalAlpha
  g.globalAlpha = was * Math.min(1, a)
  draw()
  g.globalAlpha = was
}

/** Whether the glass draws this tile (a hidden ledge, a hidden chest not yet opened): the ordinary painter does not. */
export function glassHides(s: GameState, info: MapInfo, i: number): boolean {
  return glassThings(info).some(t => t.i === i && (t.is === 'veil' || (t.is === 'cache' && !has(s, `chest:${t.id}`))))
}

/** The tiles the still layer leaves out: the hidden ledges. */
export const veiledTiles = (info: MapInfo): ReadonlySet<number> => new Set(glassThings(info).filter(t => t.is === 'veil').map(t => t.i))

/** A faint cyan light along an outline, so that the side view's dusk does not turn it blue. */
function glint(k: SideKit, t: GlassThing, wide: number, a: number) {
  for (let n = 0; n < wide; n++) k.lights.push({ x: t.x + n + 0.5, y: t.y + (t.is === 'ledge' ? 0.2 : 0.5), r: 0.9, color: '#2ff3ff', a: 0.45 * a })
}

/** What is false and what is hidden, over the tiles and under everybody. */
export function glassThingsPaint(k: SideKit, s: GameState, ink: Ink) {
  const { g, cx, cy, world } = k
  const info = mapInfo(world, s.map.id)
  const list = glassThings(info)
  if (!list.length) return
  const q = s.lens?.k ?? 0
  for (const t of list) {
    const px = t.x * T - cx
    const py = t.y * T - cy
    const lie = isFalse(t)
    // A false thing is as solid-looking as the glass is down; a hidden one as it is up, or faint once it has been shown.
    const mine = t.cell === s.zoneIndex ? q : 0
    const a = lie ? 1 - mine : Math.max(mine, s.map.lensSeen?.includes(t.i) ? LENS.pencil : 0)
    if (t.is === 'chest' || t.is === 'cache') {
      if (t.is === 'chest' && lieGone(s, t.i)) continue
      if (t.is === 'cache' && has(s, `chest:${t.id}`)) continue
      faded(g, a, () => chest(k, px, py, t.x, t.y, false, false, a))
      if (lie) faded(g, mine, () => { const o = outlineOf(chestPic2x(false, false)); g.drawImage(o, px + 8 - o.width / 4, py + T - o.height / 2, o.width / 2, o.height / 2); glint(k, t, 1, mine) })
      continue
    }
    const cut = cutOf(info, ink, t)
    if (!cut) continue
    faded(g, a, () => g.drawImage(cut.canvas, px, py + cut.dy, cut.canvas.width / 2, cut.canvas.height / 2))
    if (lie) faded(g, mine, () => { const o = outlineOf(cut.canvas); g.drawImage(o, px, py + cut.dy, o.width / 2, o.height / 2); glint(k, t, cut.w, mine) })
  }
  // A false chest opened: it was paint and air.
  for (const gone of s.map.lensGone ?? []) {
    if (gone.t >= LENS.puff) continue
    puff(g, (gone.i % s.map.w) * T - cx + 8, Math.floor(gone.i / s.map.w) * T - cy + 9, gone.t / LENS.puff, gone.i, 1)
  }
}

/** A white puff round (x, y), `f` (0..1) through it: what was paint, or never there. Never pink. */
function puff(g: G, x: number, y: number, f: number, seed: number, size: number) {
  faded(g, 1 - f * f, () => {
    for (let n = 0; n < 9 * size; n++) {
      const way = (n / (9 * size)) * Math.PI * 2
      const d = (2 + f * (8 + hash2(n, seed, 91) * 5)) * size
      const big = Math.max(1, Math.round((5 * (1 - f) + hash2(n, seed, 92) * 2) * (size > 1 ? 1.5 : 1)))
      r(g, n % 3 ? '#ffffff' : '#d8e4ec', Math.round(x + Math.cos(way) * d - big / 2), Math.round(y + Math.sin(way) * d * 0.7 - f * 5 - big / 2), big, big)
    }
  })
}

/**
 * The ring: the only sign the glass is coming. Round the still hero's feet from `LENS.ring`, 1.4 tiles across, it
 * grows and fills until the glass is up, and goes as the picture changes. Only where the screen holds something.
 */
export function glassRing(k: SideKit, s: GameState) {
  const l = s.lens
  if (!l || !l.here || l.still < LENS.ring) return
  const gone = l.up ? l.k : 0
  if (gone >= 1) return
  const { g, cx, cy, reduced } = k
  const p = Math.min(1, (l.still - LENS.ring) / (LENS.up - LENS.ring))
  const x = Math.round(s.hero.x * T) - cx
  const y = Math.round((s.hero.y + HERO_R) * T) - cy
  // (Half a tile across at once, the whole 1.4 by the end.)
  const rx = Math.round(T * 0.7 * (reduced ? 1 : 0.45 + 0.55 * p))
  const ry = Math.max(3, Math.round(rx * 0.55))
  const span = (row: number, a: number, b: number) => (Math.abs(row) > b ? -1 : Math.round(a * Math.sqrt(1 - (row / (b + 0.4)) ** 2)))
  // The pale fill rises from the middle outward.
  faded(g, (0.16 + 0.26 * p) * (1 - gone), () => {
    const fx = Math.max(1, Math.round(rx * p))
    const fy = Math.max(1, Math.round(ry * p))
    for (let row = -fy; row <= fy; row++) { const w = span(row, fx, fy); if (w >= 0) r(g, GLASS, x - w, y + row, w * 2 + 1, 1) }
  })
  faded(g, (0.55 + 0.45 * p) * (1 - gone), () => {
    for (let row = -ry; row <= ry; row++) {
      const w = span(row, rx, ry)
      const inner = span(row, rx - 2, ry - 2)
      if (inner < 0) r(g, GLASS, x - w, y + row, w * 2 + 1, 1)
      else { r(g, GLASS, x - w, y + row, w - inner, 1); r(g, GLASS, x + inner + 1, y + row, w - inner, 1) }
    }
  })
}

// ---------------------------------------------------------------------------
// The stage's hazards
// ---------------------------------------------------------------------------

/** A blow to come: pink, with a one-pixel dark outline so that it reads on any ground. Its boxes are the hurt boxes. */
const PINK = '#ff2fa0'
const DARK = '#0b0616'

function danger(k: SideKit, boxes: readonly Box[], p: number) {
  const { g, cx, cy, time, reduced } = k
  const blink = !reduced && p > 0.65 && Math.floor(time * 14) % 2 === 0
  for (const b of boxes) {
    const x = Math.round(b.x0 * T) - cx
    const y = Math.round(b.y0 * T) - cy
    const w = Math.round(b.x1 * T) - cx - x
    const h = Math.round(b.y1 * T) - cy - y
    faded(g, 0.18 + 0.27 * Math.max(0, Math.min(1, p)), () => r(g, PINK, x, y, w, h))
    const edge = (c: string, i: number) => { r(g, c, x + i, y + i, w - i * 2, 1); r(g, c, x + i, y + h - 1 - i, w - i * 2, 1); r(g, c, x + i, y + i, 1, h - i * 2); r(g, c, x + w - 1 - i, y + i, 1, h - i * 2) }
    edge(DARK, -1)
    edge(blink ? '#ffc2e6' : PINK, 0)
  }
}

/** Chevrons along a band, the way the door will run. */
function chevrons(k: SideKit, b: Box, way: number) {
  const { g, cx, cy, time, reduced } = k
  const mid = Math.round(((b.y0 + b.y1) / 2) * T) - cy
  const run = reduced ? 0 : Math.floor(time * 40) % T
  const from = Math.round(b.x0 * T) - cx
  const to = Math.round(b.x1 * T) - cx
  for (let x = from + 6 + (way > 0 ? run : T - run); x < to - 6; x += T) {
    for (let i = -4; i <= 4; i++) r(g, PINK, x - way * Math.abs(i), mid + i, 2, 1)
  }
}

/**
 * BARD's pictures are small ones, drawn at three times their size: 33 × 27 px, its 2 tiles across. Their trim is gold
 * as drawn; gold means "open", so it is worn only dazed, and pale lilac while BARD sings.
 */
export const BARD_SCALE = 3
const bards = new Map<string, Canvas>()
function bardPicture(name: string, flip: boolean, white: boolean): Canvas {
  const key = `${name}|${flip}|${white}`
  let c = bards.get(key)
  if (c) return c
  const src = white ? silhouette(name, '#ffffff', flip) : sprite(name, flip)
  c = makeCanvas(src.width * BARD_SCALE, src.height * BARD_SCALE)
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.drawImage(src, 0, 0, c.width, c.height)
  if (!white && name === 'bard_sing') {
    const img = g.getImageData(0, 0, c.width, c.height)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) if (d[i]! > 220 && d[i + 1]! > 170 && d[i + 2]! < 130) { d[i] = 0xdc; d[i + 1] = 0xd6; d[i + 2] = 0xee }
    g.putImageData(img, 0, 0)
  }
  bards.set(key, c)
  return c
}

const bardCards = new Map<string, SidePic>()
/** Crisp 2× die-cut cardstock standee for BARD at its full 3× logical size (66×54 hi-res px + paper rim). */
function bardCard2x(name: string, flip: boolean, white: boolean): SidePic {
  const key = `${name}|${flip}|${white}`
  let hit = bardCards.get(key)
  if (hit) return hit
  const base = bardPicture(name, flip, false)
  const hi = makeCanvas(base.width * 2, base.height * 2)
  const g = hi.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.drawImage(base, 0, 0, hi.width, hi.height)
  hit = cutoutCard2x(hi, { border: 2, pad: 3, flash: white })
  bardCards.set(key, hit)
  return hit
}

/** BARD as it stands out of the set (`renderer.ts` `drawEnemy`), rendered as a 2× die-cut cardstock puppet. */
export function drawBard(k: { g: G; lights: SideKit['lights'] }, e: Enemy, x: number, feet: number, name: string, flip: boolean, white: boolean) {
  if (!bardOut(e)) return
  const card = bardCard2x(name, flip, white)
  const dw = card.c.width / 2
  const dh = card.c.height / 2
  k.g.drawImage(card.c, Math.round(x - card.ax / 2), Math.round(feet - card.ay / 2), dw, dh)
  const open = bardOpen(e)
  k.lights.push({ x: e.x, y: e.y - 0.2, r: 2.4, color: open ? '#ffd23f' : '#c4fbff', a: open ? 0.65 : 0.5 })
}

/** The three pieces of the set, STAND-INS: muted wood and lilac, no gold and no pink. */
const pieces = new Map<BardPiece, Canvas>()
function pieceOf(p: BardPiece): Canvas {
  let c = pieces.get(p)
  if (c) return c
  const wood = '#6e5a62', woodL = '#c4b0b4', lilac = '#8f86ac', pale = '#dcd6ee', dim = '#4a4262'
  if (p === 'door') {
    c = makeCanvas(24, 34)
    const g = c.getContext('2d')!
    r(g, DARK, 0, 0, 24, 34)
    r(g, lilac, 1, 1, 22, 33)
    r(g, DARK, 3, 3, 18, 31)
    r(g, wood, 4, 4, 16, 30)
    for (const y of [7, 21]) { r(g, dim, 6, y, 12, 10); r(g, woodL, 6, y, 12, 1) }
    r(g, pale, 16, 18, 2, 3)
  } else if (p === 'chest') {
    c = makeCanvas(24, 17)
    const g = c.getContext('2d')!
    r(g, DARK, 1, 0, 22, 17)
    r(g, DARK, 0, 3, 24, 14)
    r(g, wood, 2, 1, 20, 15)
    r(g, woodL, 2, 1, 20, 1)
    r(g, DARK, 1, 7, 22, 1)
    for (const x of [4, 18]) r(g, lilac, x, 1, 2, 15)
    r(g, pale, 10, 6, 4, 5)
    r(g, DARK, 11, 8, 2, 2)
  } else {
    // From the ceiling to the ledge, with a loop and a frayed end lying on it.
    const h = (BARD.ledge - 1) * T
    c = makeCanvas(18, h)
    const g = c.getContext('2d')!
    for (let y = 0; y < h - 14; y += 2) { r(g, DARK, 6, y, 6, 2); r(g, (y / 2) % 3 ? woodL : wood, 7, y, 4, 2) }
    r(g, DARK, 3, h - 16, 12, 12)
    r(g, woodL, 4, h - 15, 10, 10)
    r(g, DARK, 7, h - 12, 4, 4)
    r(g, DARK, 1, h - 5, 16, 5)
    r(g, woodL, 2, h - 4, 14, 3)
    for (let x = 3; x < 16; x += 3) r(g, wood, x, h - 3, 1, 3)
  }
  pieces.set(p, c)
  return c
}

/** BARD's set: its pieces, standing; the one it is about to step out of shudders in a pink outline. */
function bardSet(k: SideKit, s: GameState) {
  const { g, cx, cy, time, reduced } = k
  const e = s.map.enemies.find(v => v.kind === 'bard')
  for (const p of Object.keys(BARD_SET) as BardPiece[]) {
    const mine = !!e && !e.dead && bardPiece(e) === p
    // Stepped out of: BARD is that piece now.
    if (mine && (e!.ai.mode === 'blow' || e!.ai.mode === 'open')) continue
    const c = pieceOf(p)
    const telling = mine && e!.ai.mode === 'tell'
    const shake = telling && !reduced ? (Math.floor(time * 22) % 2 ? 1 : -1) : 0
    const x = Math.round(BARD_SET[p].x * T - c.width / 2) - cx + shake
    const y = BARD_SET[p].floor * T - c.height - cy
    if (telling) {
      const rim = silhouetteOf(c, PINK)
      const dark = silhouetteOf(c, DARK)
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2]] as const) g.drawImage(dark, x + dx, y + dy)
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]] as const) g.drawImage(rim, x + dx, y + dy)
    }
    g.drawImage(c, x, y)
  }
  // Through the glass: its outline over the piece it is hiding in, the whole of its hiding.
  const q = s.lens?.k ?? 0
  if (e && !e.dead && e.ai.mode === 'hide' && q > 0) {
    const at = BARD_SET[bardPiece(e)]
    const o = outlineOf(bardPicture('bard_sing', false, false))
    faded(g, q, () => g.drawImage(o, Math.round(at.x * T - o.width / 2) - cx, at.floor * T - o.height - cy))
    k.lights.push({ x: at.x, y: at.floor - 0.9, r: 1.6, color: '#2ff3ff', a: 0.5 * q })
  }
}

const flats2 = new WeakMap<Canvas, Map<string, Canvas>>()
/** A picture's shape in one colour. */
function silhouetteOf(src: Canvas, color: string): Canvas {
  let all = flats2.get(src)
  if (!all) flats2.set(src, all = new Map())
  let c = all.get(color)
  if (c) return c
  c = makeCanvas(src.width, src.height)
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0)
  g.globalCompositeOperation = 'source-in'
  r(g, color, 0, 0, c.width, c.height)
  all.set(color, c)
  return c
}

/** BARD's blow: the stencil while it tells and lands, and its bags, falling and then lying. */
function bardBlow(k: SideKit, s: GameState) {
  const e = s.map.enemies.find(v => v.kind === 'bard')
  if (!e || e.dead) return
  const m = s.map
  const piece = bardPiece(e)
  const boxes = bardBoxes(m, e)
  const whole = piece === 'rope' ? BARD.ropeTell : BARD.tell
  danger(k, boxes, e.ai.mode === 'tell' ? 1 - e.ai.tell / whole : 1)
  if (piece === 'door') for (const b of boxes) chevrons(k, b, e.ai.way as number)
  if (piece !== 'rope' || bardUnseen(e)) return
  for (const x of bardBags(e)) {
    const wide = column(m, x - BARD.bagW / 2, x + BARD.bagW / 2, 1).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0]
    if (!wide) continue
    const top = T + 14
    const down = wide.y1 * T
    const p = e.ai.mode === 'tell' ? 0 : e.ai.mode === 'blow' ? Math.max(0, Math.min(1, 1 - e.ai.t / BARD.drop)) : 1
    sack(k, x * T - k.cx, Math.round(top + (down - top) * p * p) - k.cy, p < 1 ? T - k.cy : null)
  }
}

/** A sandbag with its bottom middle at (x, y), STAND-IN; `rope`: the px its rope comes down from (null: none). */
function sack(k: SideKit, x: number, y: number, rope: number | null) {
  const { g } = k
  const px = Math.round(x)
  if (rope !== null) { r(g, DARK, px - 2, rope, 4, y - 14 - rope); r(g, '#c4b0b4', px - 1, rope, 2, y - 14 - rope) }
  const rows: Array<[number, number]> = [[3, 14], [5, 13], [7, 12], [11, 11], [13, 10], [14, 9], [14, 8], [15, 7], [15, 6], [15, 5], [15, 4], [14, 3], [13, 2], [11, 1]]
  for (const [half, up] of rows) r(g, DARK, px - half - 1, y - up, half * 2 + 2, 1)
  for (const [half, up] of rows) r(g, up > 11 ? '#c4b0b4' : up > 5 ? '#a08c92' : '#7a666e', px - half, y - up, half * 2, 1)
  r(g, DARK, px - 6, y - 12, 12, 1)
  r(g, '#dcd6ee', px - 9, y - 8, 4, 1)
}

/** The fly loft's bags: the rope from above, the bag where its clock has it, and its column while it tells and falls. */
function bags(k: SideKit, s: GameState, info: MapInfo) {
  const { cx, cy, time, reduced } = k
  const m = s.map
  for (const b of bagsOf(info)) {
    if (b.cell !== s.zoneIndex) continue
    const boxes = column(m, b.x, b.x + BAG.w, b.y)
    if (!boxes.length) continue
    const at = bagAt(b, m.bagT ?? 0)
    if (at.mode === 'tell' || at.mode === 'fall') danger(k, boxes, at.mode === 'tell' ? at.k : 1)
    const hung = b.y * T + 14
    const down = Math.min(...boxes.map(o => o.y1)) * T
    const p = at.mode === 'fall' ? at.k * at.k : at.mode === 'rest' ? 1 : at.mode === 'haul' ? 1 - at.k : 0
    const shake = at.mode === 'tell' && !reduced ? (Math.floor(time * 22) % 2 ? 1 : -1) : 0
    // The rope comes down from whatever is over it: a wall, or the catwalk above.
    let top = b.y
    while (top > 0 && !roofed(m, b.x + 1, top - 1)) top--
    // (A catwalk is a thin thing at the top of its tile: the rope starts under its planks.)
    const under = top > 0 && m.tiles[(top - 1) * m.w + b.x + 1] === PLATFORM ? T - 5 : 0
    sack(k, (b.x + BAG.w / 2) * T - cx + shake, Math.round(hung + (down - hung) * p) - cy, top * T - under - cy)
  }
}
const roofed = (m: MapState, tx: number, ty: number) => m.tiles[ty * m.w + tx] === '#' || m.tiles[ty * m.w + tx] === PLATFORM

/** The understudy's strike, stencilled: level, from where it stands to where the charge will end. */
function lanes(k: SideKit, s: GameState) {
  const h = s.hero
  for (const e of s.map.enemies) {
    if (!e.tough || e.dead || e.kind !== 'sentry' || e.cell !== s.zoneIndex || (e.ai.mode !== 'tell' && e.ai.mode !== 'charge')) continue
    // (Telling, the line follows the hero until it is fixed at the tell's end.)
    const way = Math.sign(h.x - e.x) || 1
    const end = e.ai.mode === 'tell' ? h.x + way * TOUGH.past : e.x + (e.ai.vx as number) * Math.max(0, e.ai.t)
    const reach = e.r + HERO_R - 0.05
    const box = { x0: Math.max(1, Math.min(e.x, end) - reach), x1: Math.min(s.map.w - 1, Math.max(e.x, end) + reach), y0: e.y - reach, y1: e.y + e.r }
    danger(k, [box], e.ai.mode === 'tell' ? 1 - e.ai.tell / TOUGH.tell : 1)
    chevrons(k, box, e.ai.mode === 'tell' ? way : Math.sign(e.ai.vx as number) || 1)
  }
}

/** The gondola's plate: where the glass will be switched on, in cyan, flush with the floor. */
const PLATE = { x0: 6.5, x1: 8.5, floor: 12 }
function plate(k: SideKit) {
  const { g, cx, cy, lights } = k
  const x = PLATE.x0 * T - cx
  const w = (PLATE.x1 - PLATE.x0) * T
  const y = PLATE.floor * T - cy
  r(g, DARK, x - 1, y - 4, w + 2, 6)
  r(g, '#1a6f80', x, y - 3, w, 4)
  r(g, '#2ff3ff', x + 1, y - 3, w - 2, 1)
  for (let i = 5; i < w - 3; i += 7) r(g, '#b4f6ff', x + i, y - 1, 2, 1)
  lights.push({ x: (PLATE.x0 + PLATE.x1) / 2, y: PLATE.floor - 0.1, r: 1.5, color: '#2ff3ff', a: 0.45 })
}

/** What Act Three lays on the stage, in front of the tiles and under everything that moves (`side.ts`). */
export function actStage(k: SideKit, s: GameState) {
  const info = mapInfo(k.world, s.map.id)
  if (!ofAct(info.def)) return
  if (s.map.id === 'actgondola') { plate(k); hallucinatorStage(k, s) }
  if (s.map.id === 'actbard') { bardSet(k, s); bardBlow(k, s) }
  bags(k, s, info)
  lanes(k, s)
}

// ---------------------------------------------------------------------------
// The Hallucinator
// ---------------------------------------------------------------------------

const GOLD = '#ffd23f'
/** From a body's middle (`HALLU.y`) down to the floor its picture stands on, tiles. */
const BODY_FEET = HALLU.floor - HALLU.y
/** A body's picture is this tall, px. */
const BODY_TALL = 48

/** How far the glass shows in the boss's room, 0..1: the hero's own look, or the plate's. */
function bossGlass(s: GameState, lead: Enemy): number {
  return Math.max((lead.ai.glass as number | undefined) ?? 0, s.zoneIndex === lead.cell ? s.lens?.k ?? 0 : 0)
}

/**
 * The frame a body shows. One rule for all three, off one clock, so that a lie looks like the truth; only the real
 * one, really hurt, shows it.
 */
function bodyFrame(bodies: Enemy[], e: Enemy, time: number): string {
  const lead = bodies[0]!
  if (e === lead && ((e.ai.hurt as number | undefined) ?? 0) > 0) return 'hallu_hurt'
  if (lead.ai.mode === 'bow' || lead.ai.mode === 'open') return 'hallu_bow'
  if (lead.ai.mode === 'claim' && bodies.indexOf(e) !== lead.ai.claimed) return 'hallu_point'
  return `hallu_${Math.floor(time / 0.4) % 2}`
}

/**
 * The three bodies (`renderer.ts` `drawEnemy`, which asks for each: all are drawn on the first's turn), west to east
 * by where they stand: drawn in the list's order, the real one would always be the one underneath as they cross.
 * `dx`, `dy`: px from a place on the map to the screen's; `shake`: the first one's shiver in a hitstop.
 */
export function drawHallucinator(k: BodyKit, s: GameState, e: Enemy, dx: number, dy: number, shake: number) {
  const bodies = halluBodies(s.map, e.cell)
  if (e !== bodies[0]) return
  for (const b of bodies.filter(b => !halluPopped(b)).sort((a, c) => a.x - c.x)) body(k, s, bodies, b, Math.round(b.x * T) + dx + (b === e ? shake : 0), dy)
}
type BodyKit = { g: G; lights: SideKit['lights']; time: number; reduced: boolean }

/** One of them at `x`. Uses crisp 2× Nano Banana 3 art when loaded, falling back to EPX classic; a false one fades under the glass. */
function body(k: BodyKit, s: GameState, bodies: Enemy[], e: Enemy, x: number, dy: number) {
  const lead = bodies[0]!
  const { g, time, reduced } = k
  const fname = bodyFrame(bodies, e, time)
  const hi = sideFolkPic(fname, e.dir === 'left', false)
  const c = hi ? hi.c : scale2x(sprite(fname, e.dir === 'left'))
  const cw = c.width / 2
  const ch = c.height / 2
  // (It floats and bobs; bowing, it stands.)
  const bowing = lead.ai.mode === 'bow' || lead.ai.mode === 'open'
  const bob = reduced || bowing ? 0 : Math.round(1 + Math.sin(time * 3))
  const px = hi ? x - hi.ax / 2 : x - cw / 2
  const py = Math.round((e.y + BODY_FEET) * T) + dy - (hi ? hi.ay / 2 : ch) - bob
  const lie = e !== lead
  const q = lie ? bossGlass(s, lead) : 0
  const hurt = !lie && ((e.ai.hurt as number | undefined) ?? 0) > 0
  if (hurt) {
    const gold = silhouetteOf(c, GOLD)
    for (const [ox, oy] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]] as const) g.drawImage(gold, px + ox, py + oy, cw, ch)
  }
  faded(g, 1 - q, () => g.drawImage(c, px, py, cw, ch))
  // (It blinks gold as the hurt starts, where other foes blink white: gold says it was the real one.)
  if (hurt && e.flash > 0.08) faded(g, 0.8, () => g.drawImage(silhouetteOf(c, GOLD), px, py, cw, ch))
  faded(g, q, () => g.drawImage(outlineOf(c), px, py, cw, ch))
  k.lights.push(hurt ? { x: e.x, y: e.y, r: 3, color: GOLD, a: 0.85 } : { x: e.x, y: e.y - 0.3, r: 2.2, color: q > 0.5 ? '#2ff3ff' : '#c4fbff', a: 0.55 })
}

/** The claim's arrow: a white `v`, 1.2 tiles wide, its point at (x, y). */
function arrow(g: G, x: number, y: number) {
  const half = Math.round(T * 0.6)
  const shape = (c: string, grow: number) => {
    for (let row = 0; row <= half; row++) {
      const out = half - row
      const thick = Math.min(5, out + 1)
      r(g, c, x - out - grow, y - half + row - grow, thick + grow * 2, 1 + grow * 2)
      r(g, c, x + out - thick + 1 - grow, y - half + row - grow, thick + grow * 2, 1 + grow * 2)
    }
  }
  shape(DARK, 1)
  shape('#ffffff', 0)
}

/** Over the bodies, unlit (`renderer.ts` `foeBars`): the white bar that lies, the glass's true one, the claim. */
export function hallucinatorMarks(g: G, s: GameState, place: (x: number, y: number) => { x: number; y: number }, time: number, reduced: boolean) {
  const bodies = halluBodies(s.map, s.zoneIndex)
  const lead = bodies[0]
  if (!lead || lead.dead) return
  const q = bossGlass(s, lead)
  for (const e of bodies) {
    if (halluPopped(e)) continue
    const at = place(e.x, e.y + BODY_FEET)
    const x = Math.round(at.x) - 17
    const y = Math.round(at.y) - BODY_TALL - 7
    r(g, DARK, x, y, 34, 5)
    r(g, '#3a3450', x + 1, y + 1, 32, 3)
    r(g, '#ffffff', x + 1, y + 1, Math.max(1, Math.round(32 * halluShown(lead))), 3)
    if (e === lead) faded(g, q, () => {
      r(g, DARK, x, y + 5, 34, 4)
      r(g, '#1a4a58', x + 1, y + 6, 32, 2)
      r(g, '#2ff3ff', x + 1, y + 6, Math.max(1, Math.round((32 * Math.max(0, lead.hp)) / lead.maxHp)), 2)
    })
    if (lead.ai.mode === 'claim' && bodies.indexOf(e) === lead.ai.claimed) {
      arrow(g, Math.round(at.x), y - 4 - Math.round(reduced ? 3 : (0.5 + 0.5 * Math.sin(time * 7)) * T * 0.4))
    }
  }
}

/** A crate with its bottom middle at (x, y), solid as `a` and an outline as `q`. */
function crate(g: G, x: number, y: number, a: number, q: number) {
  const c = sprite('hallu_chest')
  const big = scale2x(c)
  const bigOut = scale2x(outlineOf(c))
  const px = Math.round(x - c.width / 2)
  const py = Math.round(y - c.height)
  faded(g, a * (1 - q), () => g.drawImage(big, px, py, c.width, c.height))
  faded(g, a * q, () => g.drawImage(bigOut, px, py, c.width, c.height))
}

/** A faint cyan light on a painted crate's outline, as on the glass's other outlines (`glint`). */
const crateGlint = (k: SideKit, x: number, y: number, a: number) => { if (a > 0.004) k.lights.push({ x, y, r: 1.2, color: '#2ff3ff', a: 0.55 * a }) }

/** When a body was first seen fallen, by the painter's clock. */
const fallen = new WeakMap<Enemy, number>()

/** Under the bodies: the plate's ring and cone, the stencils and crates, the rail, and the bodies that go. */
function hallucinatorStage(k: SideKit, s: GameState) {
  const { g, cx, cy, time, reduced, lights } = k
  const bodies = halluBodies(s.map, s.zoneIndex)
  const lead = bodies[0]
  if (!lead) return
  const floor = HALLU.floor * T - cy
  const mid = ((HALLU.plate[0] + HALLU.plate[1]) / 2) * T - cx
  // Those that are gone: the pale ghost of each, and its puff.
  for (const e of bodies) {
    let age = -1
    let at = e.x
    if (e.dead) {
      if (!fallen.has(e)) fallen.set(e, time)
      if (!halluPopped(e)) age = time - fallen.get(e)!
    } else if (halluPopped(e)) { age = e.ai.pop as number; at = e.ai.gx as number }
    if (age < 0 || age >= HALLU.pop) continue
    const f = age / HALLU.pop
    const ghost = sprite('hallu_ghost')
    const ghostBig = scale2x(ghost)
    faded(g, 1 - f, () => g.drawImage(ghostBig, Math.round(at * T - ghost.width / 2) - cx, floor - ghost.height - Math.round(f * 4), ghost.width, ghost.height))
    puff(g, Math.round(at * T) - cx, floor - 22, f, Math.round(at * 7), 2)
  }
  if (lead.dead) return
  const q = bossGlass(s, lead)
  // The spotlight: a ring on the plate while it is ready, a cone from the ceiling while it holds the glass up.
  if (!lead.ai.plate) {
    const wide = 20 + (reduced ? 0 : Math.round(Math.sin(time * 4) * 2))
    for (let i = 0; i < 28; i++) {
      const way = (i / 28) * Math.PI * 2
      r(g, '#b4f6ff', Math.round(mid + Math.cos(way) * wide - 1), Math.round(floor - 2 + Math.sin(way) * 5), 2, 1)
    }
    lights.push({ x: (HALLU.plate[0] + HALLU.plate[1]) / 2, y: HALLU.floor - 0.3, r: 1.6, color: '#2ff3ff', a: 0.5 })
  }
  const spot = (lead.ai.glass as number | undefined) ?? 0
  if (spot > 0) {
    const top = T
    for (let y = top; y < floor - 2; y += 2) {
      const half = Math.round(5 + ((y - top) / (floor - top)) * (T - 5))
      faded(g, 0.13 * spot, () => r(g, '#2ff3ff', mid - half, y, half * 2, 2))
      faded(g, 0.5 * spot, () => { r(g, '#b4f6ff', mid - half, y, 1, 2); r(g, '#b4f6ff', mid + half - 1, y, 1, 2) })
    }
    for (let y = 3; y < HALLU.floor; y += 3) lights.push({ x: (HALLU.plate[0] + HALLU.plate[1]) / 2, y, r: 1.8, color: '#2ff3ff', a: 0.4 * spot })
  }
  // The stencils, then what comes down on and beside them.
  const wt = (lead.ai.wt as number | undefined) ?? 0
  const boxes = lead.ai.mode === 'blows' ? halluBoxes(lead) : []
  danger(k, boxes, wt / HALLU.tell)
  // (A body stands taller and wider than a stencil: along the floor's edge, under everybody's feet, none is ever hidden.)
  for (const b of boxes) {
    const x = Math.round(b.x0 * T) - cx
    const w = Math.round(b.x1 * T) - cx - x
    r(g, DARK, x - 1, floor + 1, w + 2, 6)
    r(g, PINK, x, floor + 2, w, 4)
  }
  const lain = halluLain(lead)
  if (lain) {
    const a = lain.t <= HALLU.lie ? 1 : 1 - (lain.t - HALLU.lie) / HALLU.fade
    for (const x of lain.real) crate(g, x * T - cx, floor, a, 0)
    for (const x of lain.painted) { crate(g, x * T - cx, floor, a, q); crateGlint(k, x, HALLU.floor - 0.7, a * q) }
  }
  if (lead.ai.mode === 'blows' && wt >= HALLU.tell && wt < HALLU.tell + HALLU.fall) {
    const p = (wt - HALLU.tell) / HALLU.fall
    const y = 2 * T + 8 - cy + (floor - (2 * T + 8 - cy)) * p * p
    for (const x of halluAims(lead)) crate(g, x * T - cx, y, 1, 0)
    for (const x of halluPaint(lead)) { crate(g, x * T - cx, y, 1, q); crateGlint(k, x, (y + cy) / T - 0.7, q) }
  }
  // The gold rail: along the whole ceiling, over nobody in particular. It says when.
  if (halluOpen(lead)) {
    const x = HALLU.walls[0] * T - cx
    const w = (HALLU.walls[1] - HALLU.walls[0]) * T
    const y = T - cy
    const tall = Math.round(T * 0.4)
    r(g, DARK, x, y - 1, w, tall + 2)
    r(g, GOLD, x, y, w, tall)
    r(g, '#fff4ff', x, y + 1, w, 1)
    faded(g, 0.35, () => r(g, GOLD, x, y + tall + 1, w, 3))
    for (let i = HALLU.walls[0] + 1; i < HALLU.walls[1]; i += 2) lights.push({ x: i, y: 1.3, r: 2.2, color: GOLD, a: 0.75 })
  }
}

