import type { Game } from '../types'
import { CAPTURE_X, CHAPTERS } from '../engine/levels'
import { countEchoes } from '../progress'
import {
  CYAN, GOLD, INK, ORANGE, PINK, SCENES, STAR,
  bar, clamp, disc, emissiveLayer, glow, hash, pixelMode, pixelText, poly, rect, textStep,
  type Camera, type Pt, type View, makeView,
} from './core'
import { makeCanvas } from '../../base/pixel/stage'
import { DUSK as NSD, ditherGradient, drawStars, paintRidge, paintSky, paintSun } from '../../base/pixel/scenery'
import { drawBeastAt, drawBuddyAt, drawGuard, drawPilotAt, drawShip, drawWinged, type PilotLook } from './figures'
import { drawSun, sunGeom } from './scenery'

// The three cuts: the prologue (the last run over the neon grid, the storm,
// the sun tearing open), the capture (the beast shot out of the air, the
// guards), the ending (the lamp, the shot, the friend, the flight into the
// rising sun). And the chapter card. Hard cuts between shots, never a fade.

export interface CutLook extends PilotLook {
  trim: string
  pilot: string
  ship: string
}

/** The arcade dusk the prologue and the homecoming fly through, painted once per size. */
interface ArcadeLayer {
  w: number
  h: number
  back: HTMLCanvasElement
  sun: HTMLCanvasElement
  hy: number
  sx: number
  sy: number
  r: number
  starTop: number
}

export interface CutState {
  layer: ArcadeLayer | null
}

export function createCutState(): CutState {
  return { layer: null }
}

/**
 * The arcade's dusk, the Neon Shrine way (2026-09-24): dithered sky, the
 * striped sun behind two ridges, a dithered sea with the sun's glitter.
 * Everything in logical pixels; the returned geometry is in CSS px for the
 * shots that fly through it.
 */
function arcade(ctx: CanvasRenderingContext2D, st: CutState, w: number, h: number, t: number): { hy: number; sx: number; sy: number; r: number } {
  const hy = w < 600 ? h * 0.92 : h * 0.7
  const r = Math.min(w * 0.22, h * 0.15)
  const geo = { hy, sx: w * 0.5, sy: hy - r * 0.62, r }
  const m = pixelMode()
  if (!m) return geo
  const k = m.k
  const vw = m.vw
  const vh = m.vh
  let L = st.layer
  if (!L || L.w !== vw || L.h !== vh) {
    const hyL = Math.round(hy / k)
    const rL = Math.max(6, Math.round(r / k))
    const sxL = Math.round(vw / 2)
    const syL = Math.round((hy - r * 0.62) / k)
    const farH = Math.max(8, Math.round(vh * 0.08))
    const front = makeCanvas(vw, vh)
    const f = front.getContext('2d')!
    paintRidge(f, vw, hyL, farH, hyL + 1, NSD.ridgeFar, NSD.ridgeFarRim, 21, 0.8)
    paintRidge(f, vw, hyL + 1, Math.round(farH * 0.5), hyL + 2, NSD.ridge, NSD.ridgeRim, 33, 0.4)
    ditherGradient(f, 0, hyL + 1, vw, vh, [NSD.water, NSD.waterD, NSD.sky1, NSD.sky0])
    f.fillStyle = NSD.foam
    f.fillRect(0, hyL + 1, vw, 1)
    const sun = makeCanvas(vw, vh)
    const sg = sun.getContext('2d')!
    paintSun(sg, sxL, syL, rL, NSD.sky5)
    sg.globalCompositeOperation = 'destination-out'
    sg.drawImage(front, 0, 0)
    sg.globalCompositeOperation = 'source-over'
    const back = makeCanvas(vw, vh)
    const bg = back.getContext('2d')!
    paintSky(bg, vw, hyL + 1)
    bg.drawImage(sun, 0, 0)
    bg.drawImage(front, 0, 0)
    L = st.layer = { w: vw, h: vh, back, sun, hy: hyL, sx: sxL, sy: syL, r: rL, starTop: Math.max(4, hyL - farH - rL * 2) }
  }
  // Through rect() first so the emissive layer is cleared under the backdrop.
  rect(ctx, 0, 0, w, h, INK)
  ctx.drawImage(L.back, 0, 0)
  drawStars(ctx, vw, L.starTop, t, 1, 7)
  // The sun and its glitter glow over the light map.
  const e = emissiveLayer()
  if (e) {
    e.drawImage(L.sun, 0, 0)
    const stripes = [NSD.sun0, NSD.sun1, NSD.sun2, NSD.sun3]
    for (let i = 0; i < 7; i++) {
      const y = L.hy + 2 + i * (i + 1)
      if (y >= vh) break
      const ww = Math.max(2, Math.round(L.r * (1.5 - i * 0.18)))
      const shift = Math.round(Math.sin(t * 2.2 + i * 1.7) * 2)
      e.fillStyle = stripes[Math.min(3, i >> 1)]!
      e.fillRect(L.sx - (ww >> 1) + shift, y, ww, 1)
    }
  }
  m.stage.light(L.sx, L.sy, L.r * 3.2, '#ff8a3d', 0.7)
  return geo
}

/** Cut text in Neon Shrine's 5×7 font, on the HUD layer (the font is upper case only). */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left'): void {
  void ctx
  pixelText(s, x, y, size, color, align)
}

/** Typed out, one character per 30 ms, from `start`. */
function typed(s: string, t: number, start: number): string {
  if (t < start) return ''
  return s.slice(0, Math.floor((t - start) / 0.03))
}


/** Flat banks of storm cloud coming down over the arcade sky. */
function clouds(ctx: CanvasRenderingContext2D, w: number, h: number, hy: number, storm: number, t: number): void {
  for (let i = 0; i < 7; i++) {
    const y = -h * 0.2 + (hy * 0.55 + h * 0.2) * storm * (0.4 + hash(i) * 0.6)
    const x0 = (hash(i + 10) - 0.3) * w - (t * (20 + i * 6)) % (w * 0.4)
    const cw = w * (0.5 + hash(i + 20) * 0.6)
    poly(ctx, [[x0, y - 40], [x0 + cw * 0.2, y - 60], [x0 + cw * 0.7, y - 55], [x0 + cw, y - 20], [x0 + cw * 0.8, y + 12], [x0 + cw * 0.1, y + 8]], i % 2 ? '#1a0f30' : '#120a24')
  }
}

// ---- prologue ----

export function drawPrologue(ctx: CanvasRenderingContext2D, st: CutState, w: number, h: number, t: number, look: CutLook, reduced: boolean): void {
  const small = Math.min(w, h) < 520
  const fs = small ? 10 : 12
  const pad = small ? 18 : 40
  if (t < 0.4) {
    rect(ctx, 0, 0, w, h, INK)
    return
  }
  if (t < 12.5) {
    const a = arcade(ctx, st, w, h, t)
    // Storm: flat banks of cloud come down over the sky from 8 s.
    const storm = clamp((t - 8) / 3, 0, 1)
    if (storm > 0) {
      clouds(ctx, w, h, a.hy, storm, t)
      if (!reduced && Math.floor(t * 7) % 13 === 0) {
        rect(ctx, 0, 0, w, a.hy, 'rgba(207,233,255,0.08)')
        // Distant internal lightning arc flickering inside the oncoming storm bank.
        const lx = w * (0.25 + hash(Math.floor(t * 7)) * 0.5)
        bar(ctx, [lx, a.hy * 0.14], [lx + 26, a.hy * 0.28], 2, '#f4f0ff')
        bar(ctx, [lx + 26, a.hy * 0.28], [lx + 8, a.hy * 0.38], 1.5, '#f4f0ff')
      }
    }
    // The ship: into the screen toward the sun, trembling in the storm, thruster trailing.
    const u = clamp((t - 0.4) / 12, 0, 1)
    const shake = storm > 0 && !reduced ? (hash(Math.floor(t * 30)) - 0.5) * 6 * storm : 0
    const x = w * 0.5 + Math.sin(t * 0.7) * w * 0.05 + shake
    const y = h * 0.86 - (h * 0.86 - a.hy - 18) * u * 0.55
    const size = (small ? 26 : 38) * (1 - u * 0.45)
    const exhaust = size * (0.85 + 0.35 * Math.sin(t * 34))
    glow(ctx, look.accent, 14, () => {
      poly(ctx, [[x - size * 0.18, y + size * 0.55], [x + size * 0.18, y + size * 0.55], [x, y + size * 0.55 + exhaust]], look.accent)
      poly(ctx, [[x - size * 0.08, y + size * 0.55], [x + size * 0.08, y + size * 0.55], [x, y + size * 0.55 + exhaust * 0.55]], '#ffffff')
    }, small, 0.55)
    drawShip(ctx, x, y, size, -Math.PI / 2 + Math.sin(t * 0.7) * 0.12, look.accent, look.trim, true, small)
    // Flight log, typed, top left: machine voice.
    const lines: Array<[string, number, string]> = [
      [`PILOT ${look.pilot}`, 0.9, CYAN],
      [`${look.ship} · LAST RUN OF THE NIGHT`, 2.0, CYAN],
      ['02:14 · SECTOR 7 CLEAR · HEADING HOME', 3.4, CYAN],
      ['STORM CELL AHEAD', 8.3, PINK],
      ['SUN READING — UNSTABLE', 10.1, PINK],
    ]
    let ly = pad + textStep(fs)
    for (const [s, start, c] of lines) {
      const shown = typed(s, t, start)
      if (shown) text(ctx, shown, pad, ly, fs, c)
      ly += textStep(fs)
    }
    return
  }
  if (t < 14.6) {
    const a = arcade(ctx, st, w, h, t)
    clouds(ctx, w, h, a.hy, 1, t)
    // The strike: one white frame, then the bolt and the sun tearing open.
    if (t < 12.58 && !reduced) {
      rect(ctx, 0, 0, w, h, '#f4f0ff')
      return
    }
    const open = clamp((t - 12.6) / 1.0, 0, 1)
    const r = a.r * 1.05
    // A dark door down the sun's middle; the stripes pull apart around an expanding rift ring.
    glow(ctx, PINK, small ? 0 : 24, () => {
      poly(ctx, [[a.sx - r * 0.5 * open, a.sy - r], [a.sx + r * 0.5 * open, a.sy - r], [a.sx + r * 0.3 * open, a.hy], [a.sx - r * 0.3 * open, a.hy]], '#05030d')
      const rw = r * (0.4 + open * 0.95)
      for (let i = 0; i < 10; i++) {
        const a0 = (i / 10) * Math.PI * 2 + t * 1.4
        const a1 = ((i + 0.55) / 10) * Math.PI * 2 + t * 1.4
        bar(ctx, [a.sx + Math.cos(a0) * rw, a.sy + Math.sin(a0) * rw * 0.8], [a.sx + Math.cos(a1) * rw, a.sy + Math.sin(a1) * rw * 0.8], 2.2, i % 2 ? PINK : CYAN)
      }
    }, small)
    if (t < 13.1) {
      const pts: Pt[] = [[a.sx - w * 0.2, 0]]
      for (let i = 1; i < 7; i++) pts.push([a.sx - w * 0.2 * (1 - i / 7) + (hash(i + 90) - 0.5) * 40, (a.sy - r) * (i / 7)])
      pts.push([a.sx, a.sy])
      for (let i = 0; i < pts.length - 1; i++) glow(ctx, '#ffffff', 16, () => bar(ctx, pts[i], pts[i + 1], 3, '#ffffff'), small)
    }
    // The ship is pulled in and gone.
    const u = clamp((t - 12.9) / 1.6, 0, 1)
    const x0 = w * 0.5
    const y0 = h * 0.86 - (h * 0.86 - a.hy - 18) * 0.55
    const x = x0 + (a.sx - x0) * u
    const y = y0 + (a.sy - y0) * u
    if (u < 1) drawShip(ctx, x, y, (small ? 26 : 38) * 0.55 * (1 - u * 0.9), -Math.PI / 2 + u * 7, look.accent, look.trim, true, small)
    return
  }
  if (t < 16.4) {
    rect(ctx, 0, 0, w, h, INK)
    const blink = Math.floor(t * 2.5) % 2 === 0 ? '_' : ' '
    text(ctx, `SIGNAL LOST${blink}`, w / 2, h / 2, fs + 2, PINK, 'center')
    return
  }
  if (t < 19.2) {
    rect(ctx, 0, 0, w, h, INK)
    const big = clamp(Math.min(w, h) * 0.11, 30, 76)
    text(ctx, 'another shore', w / 2, h * 0.48, big, '#ece4f4', 'center')
    text(ctx, 'A CROSSING IN FIVE CHAPTERS', w / 2, h * 0.48 + big * 0.9, fs, CYAN, 'center')
    return
  }
  // Under water: the ship goes down, the pilot comes loose.
  rect(ctx, 0, 0, w, h, '#140a2e')
  for (let i = 0; i < 5; i++) {
    const x = w * (0.1 + i * 0.2) + Math.sin(t * 0.4 + i) * 20
    poly(ctx, [[x, 0], [x + 40, 0], [x + 140, h], [x + 90, h]], '#1b0f3a')
  }
  rect(ctx, 0, h * 0.9, w, h * 0.1, '#0b0616')
  const u = clamp((t - 19.2) / 2.4, 0, 1)
  const sx = w * 0.46
  const sy = -60 + (h * 0.84 + 60) * (1 - (1 - u) * (1 - u))
  drawShip(ctx, sx, sy, small ? 40 : 64, 0.35 + u * 0.8, '#3a2b5e', '#5a4190', false, true)
  if (Math.floor(t * 1.5) % 3 !== 0) rect(ctx, sx + 6, sy, 4, 4, look.accent)
  for (let i = 0; i < 14; i++) {
    const bt = (t * 0.7 + hash(i) ) % 1
    rect(ctx, sx + (hash(i + 5) - 0.5) * 80 + Math.sin(bt * 8 + i) * 6, sy - bt * h * 0.8, 3, 3, '#3b2a6a')
  }
  if (t > 20.8) {
    const k = clamp((t - 20.8) / 2.2, 0, 1)
    const px = sx - 30
    const py = sy - 40 - k * h * 0.35
    const v: View = {
      width: w, height: h, s: small ? 0.9 : 1.4, camX: 0, camY: 0, camCenter: 0, horizonY: 0, portrait: h > w, cheap: small,
      X: wx => wx, Y: wy => wy,
    }
    drawPilotAt(ctx, v, SCENES.dusk, px, py, 1, look, 'swim', Math.floor(t * 3))
  }
}

// ---- the capture ----

export function drawCapture(ctx: CanvasRenderingContext2D, cam: Camera, game: Game, w: number, h: number, t: number, look: CutLook, drawWorldBase: (v: View) => void, reduced: boolean): void {
  const world = game.world
  const focus = { x: CAPTURE_X + 40, y: world.groundY, vx: 0 }
  const v = makeView(cam, world, w, h, focus)
  const sc = SCENES.night
  drawWorldBase(v)
  const px = world.player.x
  const gy = world.groundY
  // 0–1.2 s the beast comes over the gap; 1.2 a pink bolt takes it out of the air.
  const leapU = clamp(t / 1.2, 0, 1)
  const bx0 = 3990
  const bx = bx0 + (px - 40 - bx0) * leapU
  const by = gy - Math.sin(leapU * Math.PI) * 90
  if (t < 1.2) {
    drawBeastAt(ctx, v, bx, by, 1, 0, true)
  } else if (t < 2.4) {
    const f = clamp((t - 1.2) / 1.2, 0, 1)
    drawBeastAt(ctx, v, bx - f * 40, by + f * f * 420, 1, 0, true)
  }
  if (t >= 1.15 && t < 1.35) {
    const y = v.Y(by - 30)
    glow(ctx, PINK, 18, () => rect(ctx, v.X(bx), y - 2 * v.s, w - v.X(bx), 4 * v.s, PINK), v.cheap)
    if (!reduced && t < 1.22) rect(ctx, 0, 0, w, h, 'rgba(255,47,160,0.25)')
  }
  if (t >= 1.18 && t < 1.75) {
    // Mid-air impact starburst & scatter sparks where the bolt intercepts the leaping beast.
    const u = (t - 1.18) / 0.57
    const cx = v.X(bx)
    const cy = v.Y(by - 30)
    glow(ctx, PINK, 16, () => {
      if (u < 0.35) disc(ctx, cx, cy, (14 * (1 - u / 0.35) + 3) * v.s, '#ffffff', 8)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.3
        const rad = (10 + u * 58) * v.s
        const sz = (3.5 * (1 - u) + 1) * v.s
        rect(ctx, cx + Math.cos(ang) * rad - sz * 0.5, cy + Math.sin(ang) * rad - sz * 0.5, sz, sz, i % 2 ? '#ffffff' : PINK)
      }
    }, v.cheap, 0.7 * (1 - u))
  }
  // The pilot turns, backs off; two guards walk in from the right.
  const back = t > 2.2 ? clamp((t - 2.2) / 1.6, 0, 1) * 30 : 0
  const down = t > 4.6
  drawPilotAt(ctx, v, sc, px - back, gy, t > 2.0 ? 1 : -1, look, down ? (t > 4.9 ? 'dead' : 'fall') : 'idle')
  const gIn = clamp((t - 2.0) / 2.0, 0, 1)
  for (let i = 0; i < 2; i++) {
    const gx = px + 420 + i * 70 - gIn * 250
    drawGuard(ctx, v, sc, {
      kind: 'guard', id: 90 + i, x: gx, y: gy, facing: -1, state: t > 4.1 && i === 0 ? 'alert' : gIn < 1 ? 'walk' : 'idle',
      goalX: gx, fireT: 0, shieldT: 0, alertT: 0, crouch: false, crouchT: 0, charged: false, t, range: 1, shieldHp: 0, fireEvery: 0,
    }, t)
  }
  if (t > 4.15 && t < 4.5) {
    // Guard's aiming charge-tell before taking down the pilot.
    const u = (t - 4.15) / 0.35
    const gx = v.X(px + 170 - 22)
    const gy0 = v.Y(gy - 36)
    glow(ctx, PINK, 12, () => {
      disc(ctx, gx, gy0, (2 + u * 4) * v.s, '#ffffff', 8)
      rect(ctx, v.X(px - back), gy0 - 0.7 * v.s, gx - v.X(px - back), 1.4 * v.s, PINK)
    }, v.cheap, 0.5)
  }
  if (t >= 4.5 && t < 4.62) {
    glow(ctx, PINK, 18, () => rect(ctx, v.X(px - back), v.Y(gy - 36) - 2 * v.s, v.X(px + 170) - v.X(px - back), 4 * v.s, PINK), v.cheap)
  }
  if (t >= 4.62 && t < 4.7 && !reduced) rect(ctx, 0, 0, w, h, '#f4f0ff')
  if (t > 5.3) rect(ctx, 0, 0, w, h, INK)
}

// ---- Director's Cut: All-5-Echoes wordless epilogue beat (t = 19..28 s) ----

/**
 * Pure wordless visual coda unlocked when all 5 Echoes have been discovered:
 * twin-moon aurora ignites across the high twilight sky, an ancient alien
 * star-ark rises above the clouds, the lost civilization's silhouettes salute
 * from its golden threshold, and the twin winged riders ascend into the light.
 */
function drawTrueEpilogueBeat(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, look: CutLook, reduced: boolean): void {
  const et = t - 19
  const small = Math.min(w, h) < 520
  const s = clamp(Math.min(w / 720, h / 460), 0.55, 1.45)
  const cloudY = h * 0.72

  // Twilight-to-dawn panoramic sky bands.
  rect(ctx, 0, 0, w, cloudY * 0.36, '#070418')
  rect(ctx, 0, cloudY * 0.36, w, cloudY * 0.3, '#170d36')
  rect(ctx, 0, cloudY * 0.66, w, cloudY * 0.22, '#3d1a52')
  rect(ctx, 0, cloudY * 0.88, w, h - cloudY * 0.88, '#7a2f6e')

  // High-altitude stars.
  for (let i = 0; i < 42; i++) {
    const sx = hash(i * 11 + 31) * w
    const sy = hash(i * 11 + 32) * cloudY * 0.72
    if (Math.floor(t * 1.4 + hash(i * 11 + 33) * 12) % 9 === 0) continue
    const sz = hash(i * 11 + 34) > 0.85 ? 2 : 1.3
    rect(ctx, sx, sy, sz, sz, STAR)
  }

  // Twin alien moons framing the aurora arc.
  const m1x = w * 0.29
  const m1y = h * 0.19
  const m1r = clamp(Math.min(w, h) * 0.068, 18, 46)
  disc(ctx, m1x, m1y, m1r, '#c9d8ff', 22)
  disc(ctx, m1x + m1r * 0.42, m1y - m1r * 0.16, m1r * 0.88, '#070418', 22)
  const m2x = w * 0.72
  const m2y = h * 0.23
  const m2r = m1r * 0.46
  disc(ctx, m2x, m2y, m2r, '#9fb2e8', 16)

  // Twin-moon aurora curtains unfurling between the moons (et 0.6..9.0).
  const aur = clamp((et - 0.5) / 1.5, 0, 1)
  if (aur > 0) {
    const bands: Array<{ col: string; yOff: number; amp: number; freq: number; phase: number; hBand: number }> = [
      { col: CYAN, yOff: 0, amp: 14, freq: 1.5, phase: 0, hBand: 54 },
      { col: GOLD, yOff: 18, amp: 11, freq: 1.9, phase: 2.1, hBand: 42 },
      { col: PINK, yOff: -12, amp: 9, freq: 1.2, phase: 4.0, hBand: 34 },
    ]
    const segs = small ? 10 : 16
    for (const b of bands) {
      const topPts: Pt[] = []
      const botPts: Pt[] = []
      const spanX0 = w * 0.08
      const spanX1 = w * 0.92
      for (let i = 0; i <= segs; i++) {
        const u = i / segs
        const x = spanX0 + (spanX1 - spanX0) * u
        const arch = -Math.sin(u * Math.PI) * h * 0.09
        const wave = Math.sin(u * Math.PI * 2.5 + t * b.freq + b.phase) * b.amp * s
        const yTop = h * 0.23 + arch + b.yOff * s + wave
        const curH = b.hBand * s * aur * (0.6 + 0.4 * Math.sin(u * Math.PI))
        topPts.push([x, yTop])
        botPts.unshift([x, yTop + curH])
      }
      ctx.save()
      ctx.globalAlpha = 0.2 * aur
      poly(ctx, [...topPts, ...botPts], b.col)
      ctx.restore()
      // Crisp glowing aurora rim line.
      glow(ctx, b.col, 10, () => {
        for (let i = 0; i < topPts.length - 1; i++) {
          bar(ctx, topPts[i]!, topPts[i + 1]!, Math.max(1.2, 2.2 * s), b.col)
        }
      }, small, 0.4 * aur)
    }
  }

  // Five Echo star-nodes lighting sequentially in an arc between the twin moons.
  const vx = w * 0.5
  const rise = clamp((et - 1.2) / 2.6, 0, 1)
  const riseEase = 1 - (1 - rise) * (1 - rise)
  const baseV = cloudY + (1 - riseEase) * h * 0.34
  const vesselCoreY = baseV - 92 * s
  const gateOpen = clamp((et - 2.6) / 1.4, 0, 1)
  const converge = clamp((et - 6.3) / 1.4, 0, 1)

  for (let i = 0; i < 5; i++) {
    const lit = clamp((et - (0.15 + i * 0.26)) / 0.25, 0, 1)
    if (lit <= 0) continue
    const frac = i / 4
    const nx = m1x + (m2x - m1x) * (0.12 + frac * 0.76)
    const ny = h * 0.26 - Math.sin(frac * Math.PI) * h * 0.08 + Math.sin(t * 2 + i) * 3 * s
    const r = (3.5 + lit * 2.5 + converge * 2) * s
    const col = i % 2 === 0 ? GOLD : CYAN
    glow(ctx, col, 14, () => {
      poly(ctx, [[nx, ny - r], [nx + r, ny], [nx, ny + r], [nx - r, ny]], lit > 0.7 ? '#ffffff' : col)
      if (rise > 0.2) {
        // Harmonic resonance filament connecting each Echo star to the vessel core.
        const tx = nx + (vx - nx) * Math.min(1, rise * 1.15)
        const ty = ny + (vesselCoreY - ny) * Math.min(1, rise * 1.15)
        bar(ctx, [nx, ny], [tx, ty], (1.1 + converge * 1.6) * s, col)
      }
    }, small, 0.55)
  }

  // Vertical resonance pillar connecting the ancient vessel up into the twin-moon aurora.
  if (gateOpen > 0) {
    const beamW = (10 + gateOpen * 26 + converge * 28) * s
    ctx.save()
    ctx.globalAlpha = 0.22 + converge * 0.28
    poly(ctx, [
      [vx - beamW, baseV],
      [vx + beamW, baseV],
      [vx + beamW * 1.65, 0],
      [vx - beamW * 1.65, 0],
    ], GOLD)
    ctx.restore()
    glow(ctx, GOLD, 22, () => {
      const coreW = (3 + gateOpen * 7 + converge * 10) * s
      poly(ctx, [[vx - coreW, baseV - 6 * s], [vx + coreW, baseV - 6 * s], [vx + coreW * 1.2, h * 0.14], [vx - coreW * 1.2, h * 0.14]], '#ffffff')
    }, small, 0.65)
  }

  // The Ancient Alien Vessel: monumental faceted star-ark rising out of the cloud-sea.
  if (rise > 0) {
    const vs = s * 1.05
    const dark = '#0c0720'
    const mid = '#241645'
    const litCol = '#5a3a82'
    // Detached outer cathedral spire wings floating silently beside the ark.
    const floatY = Math.sin(t * 1.2) * 4 * vs
    for (const dir of [-1, 1]) {
      const fx = vx + dir * 138 * vs
      const fy = baseV - 58 * vs + floatY
      poly(ctx, [
        [fx, fy - 76 * vs],
        [fx + dir * 24 * vs, fy - 24 * vs],
        [fx + dir * 16 * vs, fy + 48 * vs],
        [fx - dir * 14 * vs, fy + 34 * vs],
        [fx - dir * 22 * vs, fy - 28 * vs],
      ], dark)
      poly(ctx, [
        [fx, fy - 76 * vs],
        [fx + dir * 24 * vs, fy - 24 * vs],
        [fx + dir * 10 * vs, fy - 20 * vs],
        [fx - dir * 4 * vs, fy - 62 * vs],
      ], litCol)
      glow(ctx, CYAN, 10, () => {
        rect(ctx, fx - 2 * vs, fy - 38 * vs, 4 * vs, 44 * vs, CYAN)
      }, small, 0.5)
    }

    // Main monolithic hull: twin sweeping cathedral fins framing the central gateway.
    poly(ctx, [
      [vx - 118 * vs, baseV + 24 * vs],
      [vx - 96 * vs, baseV - 68 * vs],
      [vx - 54 * vs, baseV - 148 * vs],
      [vx - 22 * vs, baseV - 178 * vs],
      [vx + 22 * vs, baseV - 178 * vs],
      [vx + 54 * vs, baseV - 148 * vs],
      [vx + 96 * vs, baseV - 68 * vs],
      [vx + 118 * vs, baseV + 24 * vs],
    ], dark)
    // Dawn-lit upper facets & bevels.
    poly(ctx, [
      [vx + 22 * vs, baseV - 178 * vs],
      [vx + 54 * vs, baseV - 148 * vs],
      [vx + 96 * vs, baseV - 68 * vs],
      [vx + 80 * vs, baseV - 62 * vs],
      [vx + 42 * vs, baseV - 138 * vs],
      [vx + 14 * vs, baseV - 168 * vs],
    ], litCol)
    poly(ctx, [
      [vx - 74 * vs, baseV - 44 * vs],
      [vx + 74 * vs, baseV - 44 * vs],
      [vx + 86 * vs, baseV - 22 * vs],
      [vx - 86 * vs, baseV - 22 * vs],
    ], mid)

    // Radiant golden sanctuary aperture parting open at the vessel's heart.
    if (gateOpen > 0) {
      const gw = (6 + gateOpen * 38) * vs
      const gh = 92 * vs
      const gTop = baseV - 44 * vs - gh
      const gBot = baseV - 44 * vs
      glow(ctx, GOLD, 20, () => {
        poly(ctx, [[vx - gw * 0.72, gTop], [vx + gw * 0.72, gTop], [vx + gw, gBot], [vx - gw, gBot]], GOLD)
        poly(ctx, [[vx - gw * 0.45, gTop + 10 * vs], [vx + gw * 0.45, gTop + 10 * vs], [vx + gw * 0.65, gBot], [vx - gw * 0.65, gBot]], '#fff2c2')
      }, small, 0.7)

      // The Lost Civilization's Farewell Silhouettes standing across the golden threshold!
      const figAppear = clamp((et - 3.3) / 0.8, 0, 1)
      const salute = clamp((et - 4.3) / 1.3, 0, 1)
      if (figAppear > 0) {
        const offsets = [-24, -12, 0, 12, 24]
        for (let i = 0; i < offsets.length; i++) {
          const fx = vx + offsets[i]! * vs * (0.65 + 0.35 * gateOpen)
          const fy = gBot
          const fh = (i === 2 ? 32 : i === 1 || i === 3 ? 28 : 25) * vs * figAppear
          // Tall slender robed alien silhouette (kin of the friend).
          poly(ctx, [
            [fx - 3.6 * vs, fy],
            [fx - 2.4 * vs, fy - fh * 0.72],
            [fx + 2.4 * vs, fy - fh * 0.72],
            [fx + 3.6 * vs, fy],
          ], dark)
          // Elongated head.
          poly(ctx, [
            [fx - 2.2 * vs, fy - fh * 0.74],
            [fx - 2.0 * vs, fy - fh],
            [fx + 2.0 * vs, fy - fh],
            [fx + 2.2 * vs, fy - fh * 0.74],
          ], dark)
          // Raised farewell arms lifting gracefully skyward.
          if (salute > 0.05) {
            const lift = salute * 10 * vs
            const reach = (3 + salute * 3.5) * vs
            bar(ctx, [fx - 2 * vs, fy - fh * 0.68], [fx - reach, fy - fh * 0.68 - lift], 1.5 * vs, dark)
            bar(ctx, [fx + 2 * vs, fy - fh * 0.68], [fx + reach, fy - fh * 0.68 - lift], 1.5 * vs, dark)
          }
          // Quiet glowing cyan eyes.
          if (figAppear > 0.6) {
            glow(ctx, CYAN, 5, () => {
              rect(ctx, fx - 1.2 * vs, fy - fh * 0.87, 1 * vs, 1 * vs, CYAN)
              rect(ctx, fx + 0.4 * vs, fy - fh * 0.87, 1 * vs, 1 * vs, CYAN)
            }, small, 0.5)
          }
        }
      }
    }
  }

  // Layered cloud-sea across the bottom foreground.
  const cColA = '#251342'
  const cColB = '#140b2a'
  const cRim = '#b54976'
  for (let i = 0; i < 6; i++) {
    const cw = w * (0.28 + hash(i * 7 + 5) * 0.24)
    const cx = ((i * w * 0.21 - et * (8 + i * 2)) % (w + cw)) - cw * 0.3
    const cy = cloudY + (i % 2 ? 12 : -4) * s
    poly(ctx, [[cx, h + 10], [cx, cy + 16 * s], [cx + cw * 0.28, cy], [cx + cw * 0.72, cy + 6 * s], [cx + cw, cy + 20 * s], [cx + cw, h + 10]], i % 2 ? cColB : cColA)
    rect(ctx, cx + cw * 0.24, cy, cw * 0.48, Math.max(1.5, 2 * s), cRim)
  }

  // Final Ascent: the twin winged riders sweep across the ark and soar into the aurora light!
  if (et >= 2.2 && et < 8.6) {
    const fu = clamp((et - 2.2) / 6.1, 0, 1)
    const x = w * 0.1 + (vx - w * 0.1) * Math.min(1, fu * 1.15) + Math.sin(fu * Math.PI) * w * 0.08
    const y = cloudY - 22 * s - fu * fu * (cloudY - h * 0.14) - Math.sin(fu * Math.PI) * h * 0.07
    const scFly = s * (1.05 - fu * 0.72)
    const flyV: View = { width: w, height: h, s: scFly, camX: 0, camY: 0, camCenter: 0, horizonY: cloudY, portrait: h > w, cheap: small, X: q => q, Y: q => q }
    // Five golden Echo star-sparks streaming behind the riders.
    for (let i = 0; i < 5; i++) {
      const lag = clamp(fu - (i + 1) * 0.04, 0, 1)
      const lx = w * 0.1 + (vx - w * 0.1) * Math.min(1, lag * 1.15) + Math.sin(lag * Math.PI) * w * 0.08
      const ly = cloudY - 22 * s - lag * lag * (cloudY - h * 0.14) - Math.sin(lag * Math.PI) * h * 0.07 + Math.sin(t * 5 + i * 1.7) * 5 * scFly
      glow(ctx, GOLD, 8, () => rect(ctx, lx, ly, Math.max(1.6, 2.8 * scFly), Math.max(1.6, 2.8 * scFly), i % 2 ? CYAN : GOLD), small, 0.65)
    }
    drawWinged(ctx, flyV, x - 44 * scFly, y - 18 * scFly, 0.65, t + 0.9, 1)
    drawWinged(ctx, flyV, x, y, 0.9, t, 1)
    if (fu < 0.82) {
      glow(ctx, look.accent, 8, () => rect(ctx, x - 7 * scFly, y - 22 * scFly, 5 * scFly, 8 * scFly, look.accent), small)
    }
  }

  // Closing starlight ascent bloom into the hard cut home (et 8.1..9.0).
  if (et > 8.1) {
    const b = clamp((et - 8.1) / 0.85, 0, 1)
    if (!reduced) {
      ctx.save()
      ctx.globalAlpha = b * 0.85
      rect(ctx, 0, 0, w, h, '#fff4d6')
      ctx.restore()
    } else {
      ctx.save()
      ctx.globalAlpha = b * 0.45
      rect(ctx, 0, 0, w, h, GOLD)
      ctx.restore()
    }
  }
}

// ---- the ending ----

export function drawEnding(ctx: CanvasRenderingContext2D, st: CutState, cam: Camera, game: Game, w: number, h: number, t: number, look: CutLook, drawWorldBase: (v: View, sunLift: number) => void, reduced: boolean): void {
  const world = game.world
  const lamp = world.lamps[world.lamps.length - 1]
  const lx = lamp?.x ?? 2520
  const ly = lamp?.y ?? -240
  const sc = SCENES.dawn
  const small = Math.min(w, h) < 520
  const echoes = countEchoes(game.echoMask | world.echoMask)
  const trueEnd = echoes >= 5
  const homeStart = trueEnd ? 28 : 19

  if (t < 19) {
    // One fixed shot on the lamp platform. The sea horizon sits on the
    // cliff edge, so the sun comes up from behind the rock.
    const focus = { x: lx - 90, y: ly, vx: 0, frac: 0.68, horizon: ly - 2 }
    const v = makeView(cam, world, w, h, focus)
    const lift = 0.1 + clamp(t / 8, 0, 1) * 1.15
    drawWorldBase(v, lift)
    // Fanning dawn sun-rays and rising golden motes across the cliff.
    const sun = sunGeom(v, lift)
    ctx.save()
    ctx.globalAlpha = 0.12
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI * 0.85 + (i / 4) * Math.PI * 0.7 + Math.sin(t * 0.25 + i) * 0.03
      const len = Math.max(w, h) * 0.7
      poly(ctx, [
        [sun.x, sun.y],
        [sun.x + Math.cos(ang - 0.04) * len, sun.y + Math.sin(ang - 0.04) * len],
        [sun.x + Math.cos(ang + 0.04) * len, sun.y + Math.sin(ang + 0.04) * len],
      ], GOLD)
    }
    ctx.restore()
    for (let i = 0; i < 12; i++) {
      const u = (t * 0.18 + hash(i * 11 + 3)) % 1
      const mx = w * (0.12 + hash(i * 11 + 4) * 0.78) + Math.sin(t + i) * 8
      const my = v.Y(ly) - u * h * 0.55
      glow(ctx, GOLD, 5, () => rect(ctx, mx, my, 2, 2, i % 2 ? GOLD : ORANGE), v.cheap, 0.45)
    }
    const px = lx - 70
    const gx = lx - 360
    const bxLand = gx - 30
    // 0–3.1 the pilot stands in the light. 2.2 the last guard pulls himself
    // up over the edge behind; 3.1 he fires. 3.7 the friend drops on him.
    if (t < 3.2) drawPilotAt(ctx, v, sc, px, ly, 1, look, 'idle')
    else if (t < 3.45) drawPilotAt(ctx, v, sc, px, ly, 1, look, 'fall')
    else if (t < 7.6) drawPilotAt(ctx, v, sc, px, ly, 1, look, 'dead')
    if (t > 2.2 && t < 12) {
      const state = t < 3.9 ? 'alert' : t < 4.5 ? 'dying' : 'dead'
      drawGuard(ctx, v, sc, {
        kind: 'guard', id: 99, x: gx, y: ly, facing: 1, state, goalX: gx, fireT: 0, shieldT: 0,
        alertT: 0, crouch: false, crouchT: 0, charged: false, t: state === 'dying' ? t - 3.9 : 1, range: 1, shieldHp: 0, fireEvery: 0,
      }, t)
    }
    if (t >= 3.1 && t < 3.24) glow(ctx, PINK, 16, () => rect(ctx, v.X(gx + 22), v.Y(ly - 36) - 2 * v.s, v.X(px) - v.X(gx + 22), 4 * v.s, PINK), v.cheap)
    if (t >= 3.6 && t < 7.6) {
      // Down from the tower onto the guard, then to the pilot's side.
      const drop = clamp((t - 3.6) / 0.3, 0, 1)
      const runU = clamp((t - 4.4) / 1.3, 0, 1)
      const bx = bxLand + (px - 26 - bxLand) * runU
      const by = ly - (1 - drop) * 260
      drawBuddyAt(ctx, v, sc, bx, by, 1, drop < 1 ? 'stand' : runU > 0 && runU < 1 ? 'run' : 'stand', t)
    }
    // The winged thing comes in from the sun and settles off the edge.
    const inU = clamp((t - 6.2) / 2.8, 0, 1)
    const ease = 1 - (1 - inU) * (1 - inU)
    const wx = lx + 600 - ease * 420
    const wy = ly - 300 + ease * 270 + Math.sin(t * 2) * 5
    if (t > 6.2 && t < 10.6) drawWinged(ctx, v, wx, wy, 1.5, t, -1)
    if (t >= 7.6 && t < 10.6) {
      const cu = clamp((t - 7.6) / 2.2, 0, 1)
      const bx = px - 26 + (wx - 36 - (px - 26)) * cu
      const by = ly - Math.max(0, cu - 0.8) * 5 * 26
      drawBuddyAt(ctx, v, sc, bx, by, 1, cu < 1 ? 'carry' : 'stand', t)
      drawPilotAt(ctx, v, sc, bx + 12, by - 36, 1, look, 'dead')
    }
    if (t >= 10.6) {
      // Away into the sun, smaller every beat.
      const fu = clamp((t - 10.6) / 8, 0, 1)
      const start = { x: v.X(wx), y: v.Y(wy) }
      const x = start.x + (sun.x - start.x) * fu
      const y = start.y + (sun.y - start.y) * fu - Math.sin(fu * Math.PI) * h * 0.08
      const k = v.s * (1.5 - fu * 1.4)
      const flyV: View = { ...v, s: k / 1, X: q => q, Y: q => q }
      // Discovered Echoes leave a faint golden starlight wake; all 5 bring a second winged escort!
      if (echoes > 0) {
        for (let i = 0; i < echoes; i++) {
          const lag = clamp(fu - (i + 1) * 0.035, 0, 1)
          const tx = start.x + (sun.x - start.x) * lag
          const ty = start.y + (sun.y - start.y) * lag - Math.sin(lag * Math.PI) * h * 0.08 + Math.sin(t * 4 + i * 2) * 5 * k
          glow(ctx, GOLD, 6, () => rect(ctx, tx, ty, Math.max(1.5, 2.4 * k), Math.max(1.5, 2.4 * k), i % 2 ? CYAN : GOLD), v.cheap, 0.5)
        }
        if (echoes >= 5) {
          drawWinged(ctx, flyV, x - 52 * k, y - 24 * k, 0.72, t + 0.8, 1)
        }
      }
      drawWinged(ctx, flyV, x, y, 1, t, 1)
      if (fu < 0.8) {
        glow(ctx, look.accent, 8, () => rect(ctx, x - 8 * k, y - 26 * k, 6 * k, 9 * k, look.accent), v.cheap)
        rect(ctx, x + 2 * k, y - 34 * k, 5 * k, 17 * k, '#05030d')
      }
    }
    return
  }
  if (trueEnd && t < homeStart) {
    drawTrueEpilogueBeat(ctx, w, h, t, look, reduced)
    return
  }
  // Home: the neon grid again, the ship coming out of the sun toward us.
  const a = arcade(ctx, st, w, h, t)
  if (trueEnd) {
    // Subtle twin-aurora echo shimmering across the homecoming sky above the sun.
    ctx.save()
    ctx.globalAlpha = 0.18
    const ay = a.sy - a.r * 1.15
    poly(ctx, [[w * 0.14, ay + 12], [w * 0.38, ay - 10], [w * 0.62, ay - 6], [w * 0.86, ay + 14], [w * 0.82, ay + 28], [w * 0.5, ay + 12], [w * 0.18, ay + 26]], CYAN)
    poly(ctx, [[w * 0.22, ay + 4], [w * 0.5, ay - 14], [w * 0.78, ay + 4], [w * 0.72, ay + 18], [w * 0.5, ay + 4], [w * 0.28, ay + 18]], GOLD)
    ctx.restore()
  }
  const u = clamp((t - homeStart) / 6, 0, 1)
  const x = a.sx + Math.sin(t) * 10
  const y = a.sy + (h * 0.8 - a.sy) * u
  const shipSize = (small ? 10 : 14) + u * (small ? 26 : 40)
  if (trueEnd) {
    // Five golden Echo motes orbiting gently in the returning ship's wake.
    for (let i = 0; i < 5; i++) {
      const ang = t * 1.9 + (i / 5) * Math.PI * 2
      const ox = x + Math.cos(ang) * shipSize * 1.35
      const oy = y - shipSize * 0.3 + Math.sin(ang) * shipSize * 0.45
      glow(ctx, GOLD, 6, () => rect(ctx, ox, oy, 2.5, 2.5, i % 2 ? CYAN : GOLD), small, 0.55)
    }
  }
  drawShip(ctx, x, y, shipSize, Math.PI / 2, look.accent, look.trim, true, small)
  if (game.mode !== 'done') {
    const fs = small ? 10 : 12
    const lines: Array<[string, number, string]> = trueEnd
      ? [
          ['RESONANCE COMPLETE', homeStart + 0.8, GOLD],
          ['FIVE ECHOES ANSWERED', homeStart + 1.8, CYAN],
          [`WELCOME BACK, ${look.pilot}`, homeStart + 3.0, GOLD],
        ]
      : [
          ['SIGNAL FOUND', homeStart + 0.8, GOLD],
          [`WELCOME BACK, ${look.pilot}`, homeStart + 2.0, CYAN],
        ]
    let ly2 = (small ? 18 : 40) + textStep(fs)
    for (const [s, start, c] of lines) {
      const shown = typed(s, t, start)
      if (shown) text(ctx, shown, small ? 18 : 40, ly2, fs, c)
      ly2 += textStep(fs)
    }
  }
  void reduced
}

// ---- the chapter card ----

export function drawCard(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, chapter: 1 | 2 | 3 | 4 | 5, dark: boolean): void {
  if (t < 0.35) {
    rect(ctx, 0, 0, w, h, INK)
    return
  }
  const c = CHAPTERS[chapter]
  const big = clamp(Math.min(w, h) * 0.075, 24, 54)
  const y = h * 0.3
  text(ctx, `CHAPTER ${c.roman}`, w / 2, y - big * 0.9 - (pixelMode()?.k ?? 0) * 4, Math.max(10, big * 0.26), dark ? '#3a1f4c' : CYAN, 'center')
  text(ctx, c.title, w / 2, y, big, dark ? '#1a0f24' : '#ece4f4', 'center')
}

export { drawSun, disc }
