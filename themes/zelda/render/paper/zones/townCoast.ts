/**
 * Bespoke Paper × Neon-CRT × Analog Cassette (`kassett-bånd`) 3D set-pieces for
 * the town's interiors, Keeper's Hut, Night Market Shop,
 * Lakeside Cave and The Neon Shrine.
 *
 * Strictly zero gameplay obstruction: every prop sits on roofs, matchbox wall
 * rims, water surfaces, solid furniture tops, or non-walkable scenic margins.
 * Strictly zero per-frame allocations in every registered animator.
 */
import * as THREE from 'three'
import type { MapDef } from '../../../types'
import { makeCanvas } from '../../sheet'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const ASSIGNED_MAPS = new Set([
  'arcade',
  'home',
  'library',
  'vip',
  'radio',
  'hut',
  'shop',
  'cave',
  'shrine',
])

const INTERIOR_WALL_Y = 1.48
const DUNGEON_WALL_Y = 1.16

/**
 * Create a live 64×48 pixel-art CRT oscilloscope screen texture for Dusty's Radio Tower.
 * Zero per-frame allocations; repaints only when the 12 fps beat advances.
 */
function createOscilloscopeTexture(ctx: ZoneBuildContext): THREE.CanvasTexture | undefined {
  const W = 64
  const H = 48
  const canvas = makeCanvas(W, H)
  const g = canvas.getContext('2d')
  if (!g) return undefined
  g.imageSmoothingEnabled = false

  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  ctx.trackDisposable(tex)

  let lastKey = -999

  const paint = (beat: number, sideMix: number, degauss: number) => {
    g.fillStyle = '#07131d'
    g.fillRect(0, 0, W, H)

    // Subtle phosphor graticule grid
    g.fillStyle = '#113244'
    for (let gx = 8; gx < W; gx += 8) g.fillRect(gx, 0, 1, H)
    for (let gy = 8; gy < H; gy += 8) g.fillRect(0, gy, W, 1)

    // Center axis
    g.fillStyle = '#1f5a70'
    g.fillRect(0, H >> 1, W, 1)

    // Primary cyan carrier wave
    const t = beat * 0.42
    const amp = 11 + sideMix * 4 + degauss * 6
    g.fillStyle = '#56f7ff'
    for (let x = 2; x < W - 2; x++) {
      const s = Math.sin(x * 0.22 + t) * Math.cos(x * 0.07 - t * 0.5)
      const y = Math.round(H * 0.5 + s * amp)
      g.fillRect(x, y, 1, 2)
    }

    // Secondary magenta harmonic trace
    g.fillStyle = '#ff5de0'
    for (let x = 2; x < W - 2; x += 2) {
      const s2 = Math.sin(x * 0.34 - t * 1.4)
      const y2 = Math.round(H * 0.5 + s2 * (6 + sideMix * 5))
      g.fillRect(x, y2, 2, 1)
    }

    // Tiny blinking REC/TX dot in top-left
    g.fillStyle = (beat & 4) === 0 ? '#ff5578' : '#552030'
    g.fillRect(4, 4, 4, 4)

    // CRT scanline darken every other row
    g.fillStyle = 'rgba(0,0,0,0.22)'
    for (let y = 1; y < H; y += 2) g.fillRect(0, y, W, 1)

    tex.needsUpdate = true
  }

  paint(0, 0, 0)

  ctx.addAnimator((u) => {
    const beat = u.reduced ? 0 : Math.floor(u.stopTime * 12)
    const key = beat * 16 + Math.round(u.sideMix * 8) + Math.round(u.degauss * 4)
    if (key === lastKey) return
    lastKey = key
    paint(beat, u.sideMix, u.degauss)
  })

  return tex
}

/** Stacked folded craft-paper book tower with cream page rims, masking-tape spine, and brass clasp. */
function addBookStack(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  baseRotY: number,
  palette: readonly string[],
): void {
  let curY = y
  const count = palette.length
  for (let i = 0; i < count; i++) {
    const shrink = 1 - i * 0.09
    const w = 0.42 * shrink
    const d = 0.3 * shrink
    const h = 0.085
    const rot = baseRotY + (i % 2 === 0 ? 0.12 : -0.15) * (i * 0.45)
    kit.addFoldedCard(x, curY, z, w, h, d, rot, palette[i]!, i === count - 1)
    curY += h + 0.004
  }
  kit.addBrassBrad(x + 0.06, curY + 0.006, z, 0.028)
}

/** Corrugated kraft-cardboard acoustic baffle panel with paper cones & 4 corner brass brads. */
function addAcousticBaffle(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  facingEast: boolean,
): void {
  const rotY = facingEast ? Math.PI * 0.5 : -Math.PI * 0.5
  const dir = facingEast ? 1 : -1

  // Kraft backing slab mounted flush on the matchbox interior wall
  kit.addFoldedCard(x, y, z, 1.15, 0.72, 0.06, rotY, '#b99364', true)

  // Three pleated paper-cone acoustic baffles projecting inward slightly (<=0.12 tiles, strictly on wall!)
  const coneColors = ['#e9d9b8', '#d7c097', '#e9d9b8'] as const
  for (let i = -1; i <= 1; i++) {
    const cz = z + i * 0.34
    const cy = y + 0.36
    const xOut = x + dir * 0.06
    const xTip = x + dir * 0.14
    kit.addBox(
      Math.min(xOut, xTip),
      cy - 0.14,
      cz - 0.13,
      Math.max(xOut, xTip),
      cy + 0.14,
      cz + 0.13,
      coneColors[i + 1]!,
      'paper',
    )
    kit.addBrassBrad(xTip + dir * 0.008, cy, cz, 0.032)
  }

  // Four corner brass fastener brads + diagonal masking tape
  const bradX = x + dir * 0.038
  kit.addBrassBrad(bradX, y + 0.08, z - 0.48, 0.03)
  kit.addBrassBrad(bradX, y + 0.08, z + 0.48, 0.03)
  kit.addBrassBrad(bradX, y + 0.64, z - 0.48, 0.03)
  kit.addBrassBrad(bradX, y + 0.64, z + 0.48, 0.03)
  kit.addMaskingTape(bradX, y + 0.72, z, 0.42, 0.08, rotY, 0.1)
}

/** Build Arcade (`arcade`, 17×11) giant mixtape monument, wall-rim CRTs, tape ribbons, & cable patches. */
function buildArcade(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Giant C-90 analog mixtape monument centered proudly over the Hall of Fame board (`col 8, row 0`)
  kit.addCassette({
    x: 8.5,
    z: 0.44,
    y: yTop,
    rotY: 0,
    scale: 1.55,
    stance: 'upright',
    shellColor: '#22183a',
    labelColor: '#ff64b8',
    accentColor: '#56f5ff',
    spinSpeed: 1.5,
    sideLabel: 'A',
  })
  kit.addMaskingTape(7.45, yTop + 0.04, 0.88, 0.46, 0.09, 0.25)
  kit.addMaskingTape(9.55, yTop + 0.04, 0.88, 0.46, 0.09, -0.25)

  // Glowing CRT broadcast monitors along the north wall rim (staying clear of HANGAR door at col 13!)
  kit.addCrtMonitor({
    x: 3.2,
    z: 0.48,
    y: yTop,
    rotY: 0.14,
    scale: 0.82,
    screenColor: '#56f5ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 11.4,
    z: 0.48,
    y: yTop,
    rotY: -0.14,
    scale: 0.8,
    screenColor: '#ff62c8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 15.2,
    z: 0.48,
    y: yTop,
    rotY: -0.24,
    scale: 0.7,
    screenColor: '#ffd15c',
    paperFrame: true,
    lightRadius: 3.0,
    lightAlpha: 0.36,
  })

  // HIGH SCORES west wall (`col 0`, right above Q HIGH SCORES sign at row 8)
  kit.addCrtMonitor({
    x: 0.48,
    z: 7.7,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.82,
    screenColor: '#5cf4ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCassette({
    x: 0.46,
    z: 4.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.92,
    stance: 'upright',
    shellColor: '#f3e5c4',
    labelColor: '#ff68a8',
    accentColor: '#ffd45e',
    spinSpeed: 1.2,
    sideLabel: 'B',
  })

  // East wall rim (`col 16`) broadcast monitor + prize shelf card
  kit.addCrtMonitor({
    x: 16.52,
    z: 4.8,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.78,
    screenColor: '#ff70c4',
    paperFrame: true,
    lightRadius: 3.2,
    lightAlpha: 0.4,
  })
  kit.addFoldedCard(16.45, yTop, 7.6, 0.8, 0.5, 0.08, -Math.PI * 0.5, '#d6b684', true)
  kit.addBrassBrad(16.4, yTop + 0.42, 7.3, 0.036)
  kit.addBrassBrad(16.4, yTop + 0.42, 7.9, 0.036)

  // Unspooled magnetic cassette ribbons stringing high along the upper matchbox wall rim
  kit.addTapeRibbon({ x0: 3.3, y0: yTop + 0.52, z0: 0.54, x1: 7.6, y1: yTop + 0.88, z1: 0.5, sag: 0.18, width: 0.07 })
  kit.addTapeRibbon({ x0: 9.4, y0: yTop + 0.88, z0: 0.5, x1: 11.3, y1: yTop + 0.52, z1: 0.54, sag: 0.14, width: 0.07 })
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.46, z0: 0.65, x1: 3.1, y1: yTop + 0.52, z1: 0.54, sag: 0.16, width: 0.06 })
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.46, z0: 0.65, x1: 0.56, y1: yTop + 0.62, z1: 4.5, sag: 0.22, width: 0.06 })
  kit.addTapeRibbon({ x0: 0.56, y0: yTop + 0.62, z0: 4.5, x1: 0.56, y1: yTop + 0.52, z1: 7.6, sag: 0.2, width: 0.06 })
  kit.addTapeRibbon({ x0: 15.3, y0: yTop + 0.48, z0: 0.55, x1: 16.46, y1: yTop + 0.52, z1: 4.8, sag: 0.24, width: 0.06 })

  // Central island pillar topper tissue lanterns (`I` pillars at (5, 4) & (10, 4) — solid tiles!)
  kit.addTissueLamp({
    x: 5.5,
    z: 4.5,
    y: 1.18,
    height: 0.34,
    radius: 0.18,
    color: '#6af5ff',
    pole: false,
    lightRadius: 2.8,
    lightAlpha: 0.34,
  })
  kit.addTissueLamp({
    x: 10.5,
    z: 4.5,
    y: 1.18,
    height: 0.34,
    radius: 0.18,
    color: '#ff80cc',
    pole: false,
    lightRadius: 2.8,
    lightAlpha: 0.34,
  })

  // Flat masking-tape floor/wall cable patches (paper-thin, zero obstruction!)
  const floorY = ctx.groundY(8.5, 5.5) + 0.014
  kit.addMaskingTape(1.18, floorY, 7.6, 0.55, 0.11, 0.12)
  kit.addMaskingTape(1.22, floorY, 8.2, 0.45, 0.1, -0.22)
  kit.addMaskingTape(5.5, floorY, 5.05, 0.48, 0.1, 0.05)
  kit.addMaskingTape(10.5, floorY, 5.05, 0.48, 0.1, -0.05)
  kit.addMaskingTape(8.5, yTop + 0.02, 0.96, 0.85, 0.1, 0)
  kit.addBrassBrad(1.02, yTop - 0.12, 7.7, 0.034)
  kit.addBrassBrad(1.02, yTop - 0.12, 4.5, 0.034)
}

/** Build Dusty's Radio Tower (`radio`, 10×8): dual-reel cassette rack, acoustic baffles, CRT oscilloscope. */
function buildRadio(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const scopeTex = createOscilloscopeTexture(ctx)

  // Spinning dual-reel C-90 cassette wall rack along north matchbox rim (`row 0`)
  const rackX = [2.0, 3.6, 5.2] as const
  const rackLabels = ['#ff6a78', '#56f0ff', '#ffd460'] as const
  for (let i = 0; i < rackX.length; i++) {
    const rx = rackX[i]!
    kit.addCassette({
      x: rx,
      z: 0.46,
      y: yTop,
      rotY: 0,
      scale: 0.95,
      stance: 'upright',
      shellColor: i === 1 ? '#201a34' : '#f1e2c0',
      labelColor: rackLabels[i]!,
      accentColor: i === 1 ? '#ff64c8' : '#3a2c44',
      spinSpeed: 1.4 + i * 0.45,
      sideLabel: i === 1 ? 'B' : 'A',
    })
  }

  // Pulsing cyan/magenta CRT oscilloscope monitor on north-east wall console (`x=7.5, z=0.5`)
  kit.addCrtMonitor({
    x: 7.55,
    z: 0.5,
    y: yTop,
    rotY: -0.18,
    scale: 0.92,
    screenColor: '#56f7ff',
    bezelColor: '#1d1c30',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.5,
    screenMap: scopeTex,
  })
  ctx.addLight({
    x: 7.55,
    y: 0.85,
    z: yTop + 0.5,
    r: 4.4,
    color: '#ff5de0',
    a: 0.32,
    pulseAmp: 0.22,
    pulseHz: 1.3,
    sideBBoost: 1.6,
  })

  // Secondary tabletop mini CRT monitor on solid `ww` desk (`row 1, cols 3..4`)
  const deskY = ctx.groundY(3.5, 1.5)
  kit.addCrtMonitor({
    x: 4.15,
    z: 1.38,
    y: deskY + 0.72,
    rotY: -0.25,
    scale: 0.44,
    screenColor: '#56f7ff',
    paperFrame: true,
    lightRadius: 2.2,
    lightAlpha: 0.34,
    screenMap: scopeTex,
  })

  // Paper-cone acoustic baffles fastened with brass brads along west (`col 0`) & east (`col 9`) walls
  addAcousticBaffle(kit, 0.94, 0.58, 2.6, true)
  addAcousticBaffle(kit, 0.94, 0.58, 4.6, true)
  addAcousticBaffle(kit, 9.06, 0.58, 2.6, false)
  addAcousticBaffle(kit, 9.06, 0.58, 4.6, false)

  // Overhead magnetic cassette-tape leads linking the spinning rack to the oscilloscope & walls
  kit.addTapeRibbon({ x0: 2.0, y0: yTop + 0.6, z0: 0.52, x1: 3.6, y1: yTop + 0.6, z1: 0.52, sag: 0.14, width: 0.05 })
  kit.addTapeRibbon({ x0: 3.6, y0: yTop + 0.6, z0: 0.52, x1: 5.2, y1: yTop + 0.6, z1: 0.52, sag: 0.14, width: 0.05 })
  kit.addTapeRibbon({ x0: 5.2, y0: yTop + 0.6, z0: 0.52, x1: 7.45, y1: yTop + 0.55, z1: 0.52, sag: 0.18, width: 0.055 })
  kit.addTapeRibbon({ x0: 0.52, y0: yTop + 0.12, z0: 2.6, x1: 2.0, y1: yTop + 0.56, z1: 0.52, sag: 0.2, width: 0.048 })
  kit.addTapeRibbon({ x0: 7.75, y0: yTop + 0.55, z0: 0.52, x1: 9.48, y1: yTop + 0.12, z1: 2.6, sag: 0.2, width: 0.048 })
}

/** Build Petter's House (`home`, 15×10): desk amber CRT, angled mixtape, book towers, reading lamps. */
function buildHome(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const deskY = ctx.groundY(1.5, 3.5)

  // Petter's desk (`ww` solid at row 3, cols 1..2): warm amber-phosphor CRT + angled mixtape cassette
  kit.addCrtMonitor({
    x: 1.44,
    z: 3.36,
    y: deskY + 0.68,
    rotY: 0.36,
    scale: 0.46,
    screenColor: '#ffba52',
    bezelColor: '#3a2d24',
    paperFrame: true,
    lightRadius: 2.8,
    lightAlpha: 0.4,
  })
  kit.addCassette({
    x: 2.44,
    z: 3.44,
    y: deskY + 0.68,
    rotY: -0.42,
    scale: 0.42,
    stance: 'angled',
    shellColor: '#f4e6c6',
    labelColor: '#ff8a4c',
    accentColor: '#56d8e6',
    spinSpeed: 1.0,
    sideLabel: 'A',
  })

  // Stacked folded craft-paper book towers on wall ledges (clear of framed print S at col 3)
  addBookStack(kit, 1.5, yTop, 0.5, 0.12, ['#c85c52', '#4c7e8c', '#d8a852', '#7a628e', '#e8d8b6'])
  addBookStack(kit, 13.4, yTop, 0.5, -0.22, ['#547c64', '#b86448', '#d6b468', '#52688c'])
  addBookStack(kit, 0.52, yTop, 5.4, 0.4, ['#8c5a74', '#d89c54', '#548c84', '#e5d4b0'])
  addBookStack(kit, 14.48, yTop, 5.4, -0.35, ['#5c6c94', '#c87258', '#d4b060'])

  // Warm tissue-paper reading lamps along west & east matchbox rims
  kit.addTissueLamp({
    x: 0.54,
    z: 3.4,
    y: yTop,
    height: 0.66,
    radius: 0.2,
    color: '#ffe09c',
    pole: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addTissueLamp({
    x: 14.46,
    z: 3.4,
    y: yTop,
    height: 0.66,
    radius: 0.2,
    color: '#ffd68c',
    pole: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })

  // Mini Sleeper status CRT perched atop the east wall above the login console (`col 13, row 3`)
  kit.addCrtMonitor({
    x: 14.48,
    z: 1.9,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.56,
    screenColor: '#66f2ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 2.8,
    lightAlpha: 0.36,
  })
  // Thin cassette tape line connecting the north terminals across to Sleeper
  kit.addTapeRibbon({
    x0: 7.5,
    y0: yTop + 0.16,
    z0: 0.56,
    x1: 14.42,
    y1: yTop + 0.42,
    z1: 1.9,
    sag: 0.22,
    width: 0.044,
    segments: 12,
  })
  kit.addMaskingTape(1.5, yTop + 0.02, 0.92, 0.42, 0.08, 0.1)
}

/** Build The Library (`library`, 17×11): craft-paper book towers, amber CRT microfiche, reading lamps. */
function buildLibrary(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Book towers perched along north wall ledges (clear of plaques `^` at cols 3, 13 and `LIBRARY` decal at 8.5)
  addBookStack(kit, 1.7, yTop, 0.48, 0.15, ['#8c3c48', '#426c7c', '#cfa052', '#5c7c58', '#e8d8b6'])
  addBookStack(kit, 5.7, yTop, 0.48, -0.18, ['#4e6088', '#b86844', '#d8b264', '#7a526c'])
  addBookStack(kit, 11.3, yTop, 0.48, 0.24, ['#587c66', '#9e4c52', '#d2a656', '#4a6882', '#ebe0c4'])
  addBookStack(kit, 15.3, yTop, 0.48, -0.14, ['#7a5068', '#c4784a', '#527c78', '#dfc07c'])

  // Side wall book towers
  addBookStack(kit, 0.52, yTop, 2.5, 0.3, ['#944a4e', '#4c7484', '#d4aa5a'])
  addBookStack(kit, 16.48, yTop, 2.5, -0.3, ['#54745c', '#b4624c', '#d8b468'])

  // Warm amber archival microfiche CRT reader on west wall ledge & audiobook C-90 cassette on east ledge
  kit.addCrtMonitor({
    x: 0.52,
    z: 4.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.68,
    screenColor: '#ffcb66',
    bezelColor: '#3a2b20',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.4,
  })
  kit.addCassette({
    x: 16.48,
    z: 4.5,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.78,
    stance: 'angled',
    shellColor: '#f3e4c2',
    labelColor: '#d99a48',
    accentColor: '#4c788c',
    spinSpeed: 0.8,
    sideLabel: 'A',
  })

  // Tissue-paper reading lamps above the two velvet sofas & flanking the north reading frieze
  const lampCoords: ReadonlyArray<readonly [number, number]> = [
    [0.54, 7.5],
    [16.46, 7.5],
    [6.6, 0.52],
    [10.4, 0.52],
  ]
  for (const [lx, lz] of lampCoords) {
    kit.addTissueLamp({
      x: lx,
      z: lz,
      y: yTop,
      height: 0.68,
      radius: 0.21,
      color: '#ffdb92',
      pole: true,
      lightRadius: 3.6,
      lightAlpha: 0.44,
    })
  }
  kit.addTapeRibbon({
    x0: 1.7,
    y0: yTop + 0.52,
    z0: 0.48,
    x1: 5.7,
    y1: yTop + 0.46,
    z1: 0.48,
    sag: 0.14,
    width: 0.044,
    segments: 10,
  })
  kit.addTapeRibbon({
    x0: 11.3,
    y0: yTop + 0.52,
    z0: 0.48,
    x1: 15.3,
    y1: yTop + 0.46,
    z1: 0.48,
    sag: 0.14,
    width: 0.044,
    segments: 10,
  })
}

/** Build The VIP Hall (`vip`, 17×11): dim neon-CRT lounge monitors, mixtape deck, velvet tissue lamps. */
function buildVip(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Dual-reel VIP mixtape cassette on the NW wall ledge (keeping x=9.5..15.5 clear for VIP LOUNGE / BAR decals!)
  kit.addCassette({
    x: 4.5,
    z: 0.46,
    y: yTop,
    rotY: 0,
    scale: 1.2,
    stance: 'upright',
    shellColor: '#24173c',
    labelColor: '#ff64bc',
    accentColor: '#ffd45e',
    spinSpeed: 1.65,
    sideLabel: 'B',
  })

  // Neon-CRT lounge monitors on west & east wall ledges
  kit.addCrtMonitor({
    x: 0.5,
    z: 3.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.72,
    screenColor: '#ff66cc',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 0.5,
    z: 6.8,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 0.72,
    screenColor: '#62f2ff',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 16.5,
    z: 6.8,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 0.72,
    screenColor: '#ffd260',
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })

  // Backlit tissue-paper lounge lanterns + origami disco crystals on wall corners
  kit.addTissueLamp({ x: 0.54, z: 1.4, y: yTop, height: 0.62, radius: 0.2, color: '#ff78c8', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 0.54, z: 8.9, y: yTop, height: 0.62, radius: 0.2, color: '#a878ff', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 16.46, z: 8.9, y: yTop, height: 0.62, radius: 0.2, color: '#ffd468', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addOrigamiMonument({ x: 16.48, z: 4.6, y: yTop, rotY: -0.4, scale: 0.65, kind: 'crystal', color: '#ff9ae0', accentColor: '#f7f0db', glowColor: '#ff64c8' })

  // Tape streamers linking NW cassette down the west lounge wall
  kit.addTapeRibbon({ x0: 0.54, y0: yTop + 0.62, z0: 1.4, x1: 4.1, y1: yTop + 0.72, z1: 0.5, sag: 0.18, width: 0.055 })
  kit.addTapeRibbon({ x0: 0.54, y0: yTop + 0.52, z0: 3.5, x1: 0.54, y1: yTop + 0.52, z1: 6.8, sag: 0.22, width: 0.05 })
  addBookStack(kit, 7.6, yTop, 0.5, 0.12, ['#ff74b8', '#68d4f4', '#f4d274'])
}

/** Build Keeper's Hut (`hut`, 12×9): origami prism shrine model, CRT diagnostic monitor, field-log tapes. */
function buildHut(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const tableY = ctx.groundY(1.5, 1.5)

  // Keeper's origami prism shrine model on the solid NW `nn` table (`cols 1..2, rows 1..2`)
  kit.addOrigamiMonument({
    x: 1.9,
    z: 1.75,
    y: tableY + 0.72,
    rotY: 0.35,
    scale: 0.72,
    kind: 'crystal',
    color: '#ffd86b',
    accentColor: '#f7f0db',
    glowColor: '#ffba48',
  })
  ctx.addLight({
    x: 1.9,
    y: 1.75,
    z: tableY + 1.15,
    r: 3.4,
    color: '#ffcf66',
    a: 0.44,
    pulseAmp: 0.16,
    pulseHz: 0.9,
  })
  // Flat cassette field-log tape resting beside the prism model on solid `nn` table
  kit.addCassette({
    x: 1.65,
    z: 2.55,
    y: tableY + 0.72,
    rotY: 0.45,
    scale: 0.46,
    stance: 'flat',
    shellColor: '#f3e4c2',
    labelColor: '#ff964c',
    accentColor: '#48c8d8',
    spinSpeed: 0.5,
    sideLabel: 'A',
  })

  // Glowing CRT diagnostic monitor on the solid east `nn` table (`cols 9..10, rows 3..4`)
  kit.addCrtMonitor({
    x: 9.85,
    z: 3.75,
    y: tableY + 0.72,
    rotY: -0.55,
    scale: 0.56,
    screenColor: '#5cffd8',
    bezelColor: '#222034',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.2,
    lightAlpha: 0.44,
  })
  // Angled cassette field-log tape beside the diagnostic monitor
  kit.addCassette({
    x: 10.25,
    z: 4.5,
    y: tableY + 0.72,
    rotY: -0.35,
    scale: 0.45,
    stance: 'angled',
    shellColor: '#251e38',
    labelColor: '#5cffd8',
    accentColor: '#ffd460',
    spinSpeed: 1.3,
    sideLabel: 'B',
  })

  // Archive field-log master cassette on the north wall rim + warm reading lamp on west wall rim
  kit.addCassette({
    x: 5.8,
    z: 0.46,
    y: yTop,
    rotY: 0,
    scale: 1.0,
    stance: 'upright',
    shellColor: '#f2e4c2',
    labelColor: '#ffc858',
    accentColor: '#56e8d8',
    spinSpeed: 0.9,
    sideLabel: 'A',
  })
  kit.addTissueLamp({
    x: 0.54,
    z: 4.5,
    y: yTop,
    height: 0.64,
    radius: 0.2,
    color: '#ffd98c',
    pole: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  kit.addTapeRibbon({
    x0: 5.8,
    y0: yTop + 0.62,
    z0: 0.52,
    x1: 9.85,
    y1: tableY + 1.38,
    z1: 3.75,
    sag: 0.28,
    width: 0.048,
    segments: 12,
  })
  addBookStack(kit, 11.48, yTop, 2.2, -0.25, ['#c87c4a', '#4c7c88', '#e0be6c'])
}

/** Build Night Market Shop (`shop`, 14×10): CRT stock monitors, boombox cassette, vellum lanterns. */
function buildShop(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y
  const counterY = ctx.groundY(1.5, 3.5)

  // Overhead north wall rim boombox cassette flanked by glowing CRT price monitors
  kit.addCassette({
    x: 7.0,
    z: 0.46,
    y: yTop,
    rotY: 0,
    scale: 1.22,
    stance: 'upright',
    shellColor: '#22183a',
    labelColor: '#ff6ac4',
    accentColor: '#ffd45e',
    spinSpeed: 1.6,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 3.4,
    z: 0.48,
    y: yTop,
    rotY: 0.16,
    scale: 0.74,
    screenColor: '#5cf5ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  kit.addCrtMonitor({
    x: 10.6,
    z: 0.48,
    y: yTop,
    rotY: -0.16,
    scale: 0.74,
    screenColor: '#ff64c8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.42,
  })
  kit.addTapeRibbon({ x0: 3.5, y0: yTop + 0.52, z0: 0.52, x1: 6.4, y1: yTop + 0.72, z1: 0.5, sag: 0.16, width: 0.055 })
  kit.addTapeRibbon({ x0: 7.6, y0: yTop + 0.72, z0: 0.5, x1: 10.5, y1: yTop + 0.52, z1: 0.52, sag: 0.16, width: 0.055 })

  // Warm vellum lanterns strung along west & east walls
  kit.addTissueLamp({ x: 0.52, z: 2.6, y: yTop, height: 0.64, radius: 0.2, color: '#ffca72', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 0.52, z: 6.2, y: yTop, height: 0.64, radius: 0.2, color: '#ff80c4', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 13.48, z: 2.6, y: yTop, height: 0.64, radius: 0.2, color: '#ff80c4', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTissueLamp({ x: 13.48, z: 6.2, y: yTop, height: 0.64, radius: 0.2, color: '#ffca72', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
  kit.addTapeRibbon({ x0: 0.52, y0: yTop + 0.66, z0: 2.6, x1: 0.52, y1: yTop + 0.66, z1: 6.2, sag: 0.22, width: 0.048 })
  kit.addTapeRibbon({ x0: 13.48, y0: yTop + 0.66, z0: 2.6, x1: 13.48, y1: yTop + 0.66, z1: 6.2, sag: 0.22, width: 0.048 })

  // Folded-paper price cards pinned to outer counter ends (cols 1 & 12, well clear of shop items at 3, 6, 9)
  kit.addFoldedCard(1.45, counterY + 0.72, 3.42, 0.48, 0.34, 0.05, 0.22, '#f4e6c6', true)
  kit.addBrassBrad(1.45, counterY + 1.0, 3.45, 0.03)
  kit.addFoldedCard(12.45, counterY + 0.72, 3.42, 0.48, 0.34, 0.05, -0.22, '#f4e6c6', true)
  kit.addBrassBrad(12.45, counterY + 1.0, 3.45, 0.03)
}

/** Build Lakeside Cave (`cave`, 14×10, dark): bioluminescent origami crystals & sunken sonar CRT. */
function buildCave(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = INTERIOR_WALL_Y

  // Bioluminescent origami crystal clusters on solid `#` rock ledges
  const crystals: ReadonlyArray<readonly [number, number, number, string, string]> = [
    [0.95, 1.35, 0.92, '#7ceeff', '#52e8ff'],
    [13.05, 1.35, 0.92, '#c89eff', '#a470ff'],
    [0.52, 5.5, 0.82, '#7ceeff', '#52e8ff'],
    [13.48, 5.5, 0.82, '#c89eff', '#a470ff'],
  ]
  for (let i = 0; i < crystals.length; i++) {
    const [cx, cz, sc, col, glow] = crystals[i]!
    kit.addOrigamiMonument({
      x: cx,
      z: cz,
      y: yTop,
      rotY: i * 0.6,
      scale: sc,
      kind: 'crystal',
      color: col,
      accentColor: '#f7f0db',
      glowColor: glow,
    })
  }

  // Forgotten sonar CRT & cassette beacon perched on the central north rock spur (`cols 6..7, row 0..1`)
  kit.addCrtMonitor({
    x: 6.5,
    z: 0.65,
    y: yTop,
    rotY: 0,
    scale: 0.76,
    screenColor: '#56ffd2',
    bezelColor: '#1a2434',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.0,
    lightAlpha: 0.46,
  })
  kit.addCassette({
    x: 7.45,
    z: 0.95,
    y: yTop,
    rotY: -0.35,
    scale: 0.62,
    stance: 'angled',
    shellColor: '#1f263c',
    labelColor: '#56ffd2',
    accentColor: '#a470ff',
    spinSpeed: 0.85,
    sideLabel: 'B',
  })

  // Magnetic tape ribbons stretching cleanly overhead from the rock spur to the twin solid `I` pillars (`cols 6..7, row 4`)
  kit.addTapeRibbon({ x0: 6.5, y0: yTop + 0.48, z0: 0.75, x1: 6.5, y1: 1.25, z1: 4.5, sag: 0.25, width: 0.048 })
  kit.addTapeRibbon({ x0: 7.45, y0: yTop + 0.42, z0: 0.95, x1: 7.5, y1: 1.25, z1: 4.5, sag: 0.25, width: 0.048 })
}

/** Build The Neon Shrine (`shrine`, 48×48, 3×4 rooms of 16×12): origami altar spires, CRT beacons, tape conduits. */
function buildShrine(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yTop = DUNGEON_WALL_Y

  // === Room (1,0) BOSS — THE STATIC KING (`cols 16..31, rows 0..11`) ===
  // Twin Grand Origami Altar Spires flanking the north sanctuary wall
  kit.addOrigamiMonument({
    x: 18.5,
    z: 0.5,
    y: yTop,
    rotY: 0.15,
    scale: 1.45,
    kind: 'spire',
    color: '#34225e',
    accentColor: '#f7f0db',
    glowColor: '#ff66d8',
  })
  kit.addOrigamiMonument({
    x: 29.5,
    z: 0.5,
    y: yTop,
    rotY: -0.15,
    scale: 1.45,
    kind: 'spire',
    color: '#34225e',
    accentColor: '#f7f0db',
    glowColor: '#5cf4ff',
  })

  // Triple CRT Static-King Broadcast Crown along the north wall rim
  kit.addCrtMonitor({
    x: 21.5,
    z: 0.52,
    y: yTop,
    rotY: 0.18,
    scale: 0.82,
    screenColor: '#5cf4ff',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.48,
  })
  kit.addCrtMonitor({
    x: 24.0,
    z: 0.48,
    y: yTop,
    rotY: 0,
    scale: 1.05,
    screenColor: '#ffd45c',
    bezelColor: '#1b1430',
    antenna: true,
    paperFrame: true,
    lightRadius: 5.0,
    lightAlpha: 0.54,
  })
  kit.addCrtMonitor({
    x: 26.5,
    z: 0.52,
    y: yTop,
    rotY: -0.18,
    scale: 0.82,
    screenColor: '#ff5ce0',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.48,
  })

  // Flanking upright Master C-90 Tape Reels on west & east boss wall rims
  kit.addCassette({
    x: 16.5,
    z: 4.5,
    y: yTop,
    rotY: Math.PI * 0.5,
    scale: 1.25,
    stance: 'upright',
    shellColor: '#1e1634',
    labelColor: '#5cf4ff',
    accentColor: '#ffd45c',
    spinSpeed: 2.2,
    sideLabel: 'A',
  })
  kit.addCassette({
    x: 31.5,
    z: 4.5,
    y: yTop,
    rotY: -Math.PI * 0.5,
    scale: 1.25,
    stance: 'upright',
    shellColor: '#1e1634',
    labelColor: '#ff5ce0',
    accentColor: '#ffd45c',
    spinSpeed: 2.2,
    sideLabel: 'B',
  })

  // Magnetic tape conduits leading along the boss walls toward the north crown & prism pedestal
  kit.addTapeRibbon({ x0: 16.55, y0: yTop + 0.72, z0: 4.5, x1: 18.5, y1: yTop + 1.15, z1: 0.55, sag: 0.24, width: 0.07 })
  kit.addTapeRibbon({ x0: 31.45, y0: yTop + 0.72, z0: 4.5, x1: 29.5, y1: yTop + 1.15, z1: 0.55, sag: 0.24, width: 0.07 })
  kit.addTapeRibbon({ x0: 16.55, y0: yTop + 0.65, z0: 4.5, x1: 16.55, y1: yTop + 0.35, z1: 8.8, sag: 0.2, width: 0.06 })
  kit.addTapeRibbon({ x0: 31.45, y0: yTop + 0.65, z0: 4.5, x1: 31.45, y1: yTop + 0.35, z1: 8.8, sag: 0.2, width: 0.06 })

  // === Room (1,1) ANTE (`cols 16..31, rows 12..23`) ===
  // Flanking CRT prism beacons framing the Big-Key Boss Door (`KK` at cols 23..24, row 12)
  kit.addCrtMonitor({
    x: 20.5,
    z: 12.48,
    y: yTop,
    rotY: 0.16,
    scale: 0.76,
    screenColor: '#ff64d0',
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addCrtMonitor({
    x: 27.5,
    z: 12.48,
    y: yTop,
    rotY: -0.16,
    scale: 0.76,
    screenColor: '#5cf4ff',
    paperFrame: true,
    lightRadius: 3.6,
    lightAlpha: 0.44,
  })
  kit.addTapeRibbon({ x0: 20.6, y0: yTop + 0.54, z0: 12.5, x1: 27.4, y1: yTop + 0.54, z1: 12.5, sag: 0.2, width: 0.065 })

  // === Room (1,2) HUB (`cols 16..31, rows 24..35`) ===
  // Central Origami Prism Beacon perched atop the solid central `II` plinth (`cols 23..24, rows 28..29`)
  kit.addOrigamiMonument({
    x: 24.0,
    z: 29.0,
    y: 1.12,
    rotY: 0.25,
    scale: 0.92,
    kind: 'beacon',
    color: '#5cf4ff',
    accentColor: '#f7f0db',
    glowColor: '#ffd45c',
  })
  // Four magnetic tape conduits radiating from the hub beacon to the internal `#` spurs
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 22.5, y1: yTop + 0.55, z1: 25.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 25.5, y1: yTop + 0.55, z1: 25.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 22.5, y1: yTop + 0.45, z1: 33.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 24.0, y0: 1.95, z0: 29.0, x1: 25.5, y1: yTop + 0.45, z1: 33.5, sag: 0.18, width: 0.05 })
  kit.addCrtMonitor({ x: 22.5, z: 25.5, y: yTop, rotY: 0.2, scale: 0.58, screenColor: '#5cf4ff', paperFrame: true, lightRadius: 2.8, lightAlpha: 0.38 })
  kit.addCrtMonitor({ x: 25.5, z: 25.5, y: yTop, rotY: -0.2, scale: 0.58, screenColor: '#ff64d0', paperFrame: true, lightRadius: 2.8, lightAlpha: 0.38 })

  // === Room (1,3) ENTRY (`cols 16..31, rows 36..47`) ===
  // Flanking origami altar spires on north wall corners & mini CRT prism beacons on the 4 `I` pillars
  kit.addOrigamiMonument({ x: 17.5, z: 36.5, y: yTop, rotY: 0.2, scale: 1.15, kind: 'spire', color: '#423070', accentColor: '#f7f0db', glowColor: '#5cf4ff' })
  kit.addOrigamiMonument({ x: 30.5, z: 36.5, y: yTop, rotY: -0.2, scale: 1.15, kind: 'spire', color: '#423070', accentColor: '#f7f0db', glowColor: '#ff64d0' })
  const entryPillars: ReadonlyArray<readonly [number, number, string]> = [
    [21.5, 40.5, '#5cf4ff'],
    [26.5, 40.5, '#ff64d0'],
    [21.5, 43.5, '#ffd45c'],
    [26.5, 43.5, '#5cf4ff'],
  ]
  for (const [px, pz, col] of entryPillars) {
    kit.addOrigamiMonument({ x: px, z: pz, y: 1.08, rotY: 0.4, scale: 0.48, kind: 'beacon', color: col, accentColor: '#f7f0db', glowColor: col })
  }
  kit.addTapeRibbon({ x0: 17.5, y0: yTop + 0.92, z0: 36.5, x1: 21.5, y1: 1.48, z1: 40.5, sag: 0.22, width: 0.05 })
  kit.addTapeRibbon({ x0: 30.5, y0: yTop + 0.92, z0: 36.5, x1: 26.5, y1: 1.48, z1: 40.5, sag: 0.22, width: 0.05 })

  // === Side Shrine Rooms (wall-rim landmarks, zero floor obstruction) ===
  // (0,1) Miniboss room (`cols 0..15, rows 12..23`)
  kit.addOrigamiMonument({ x: 3.5, z: 12.5, y: yTop, rotY: 0.2, scale: 1.05, kind: 'spire', color: '#4b3878', accentColor: '#f7f0db', glowColor: '#ff70b8' })
  kit.addOrigamiMonument({ x: 12.5, z: 12.5, y: yTop, rotY: -0.2, scale: 1.05, kind: 'spire', color: '#4b3878', accentColor: '#f7f0db', glowColor: '#ff70b8' })
  kit.addCrtMonitor({ x: 8.0, z: 12.5, y: yTop, rotY: 0, scale: 0.78, screenColor: '#ff6098', antenna: true, paperFrame: true, lightRadius: 3.4, lightAlpha: 0.42 })

  // (0,2) Crystal room (`cols 0..15, rows 24..35`)
  kit.addOrigamiMonument({ x: 4.5, z: 24.5, y: yTop, rotY: 0.3, scale: 1.05, kind: 'crystal', color: '#78f2ff', accentColor: '#f7f0db', glowColor: '#5cf4ff' })
  kit.addCrtMonitor({ x: 11.5, z: 24.5, y: yTop, rotY: -0.2, scale: 0.72, screenColor: '#5cf4ff', paperFrame: true, lightRadius: 3.4, lightAlpha: 0.42 })
  kit.addTapeRibbon({ x0: 4.5, y0: yTop + 0.82, z0: 24.5, x1: 11.4, y1: yTop + 0.52, z1: 24.5, sag: 0.18, width: 0.055 })

  // (0,3) Secret room (`cols 0..15, rows 36..47`)
  kit.addCassette({ x: 7.5, z: 36.5, y: yTop, rotY: 0, scale: 1.05, stance: 'upright', shellColor: '#f4e4bc', labelColor: '#ffd45c', accentColor: '#ff78b8', spinSpeed: 1.1, sideLabel: 'A' })
  kit.addTissueLamp({ x: 3.5, z: 36.5, y: yTop, height: 0.65, radius: 0.2, color: '#ffda88', pole: true, lightRadius: 3.2, lightAlpha: 0.4 })

  // (2,1) Dark room (`cols 32..47, rows 12..23`) — subtle dim crystal glints
  kit.addOrigamiMonument({ x: 35.5, z: 12.5, y: yTop, rotY: 0.2, scale: 0.85, kind: 'crystal', color: '#6488cc', accentColor: '#d0d8f0', glowColor: '#5898ff' })
  kit.addOrigamiMonument({ x: 44.5, z: 12.5, y: yTop, rotY: -0.2, scale: 0.85, kind: 'crystal', color: '#8864cc', accentColor: '#d0d8f0', glowColor: '#a468ff' })

  // (2,2) Block puzzle room (`cols 32..47, rows 24..35`)
  kit.addCrtMonitor({ x: 39.5, z: 24.5, y: yTop, rotY: 0, scale: 0.72, screenColor: '#66ffd2', paperFrame: true, lightRadius: 3.2, lightAlpha: 0.38 })
  kit.addFoldedCard(35.5, yTop, 24.55, 0.76, 0.48, 0.07, 0.12, '#e4d2aa', true)
  kit.addBrassBrad(35.5, yTop + 0.42, 24.6, 0.036)

  // (2,3) Spikes + bats room (`cols 32..47, rows 36..47`)
  kit.addCrtMonitor({ x: 39.5, z: 36.5, y: yTop, rotY: 0, scale: 0.7, screenColor: '#ffaa52', paperFrame: true, lightRadius: 3.0, lightAlpha: 0.38 })
  kit.addOrigamiMonument({ x: 47.5, z: 40.5, y: yTop, rotY: -0.4, scale: 0.9, kind: 'spire', color: '#4c3468', accentColor: '#f7f0db', glowColor: '#ffaa52' })
  kit.addOrigamiMonument({ x: 47.5, z: 43.5, y: yTop, rotY: -0.4, scale: 0.9, kind: 'spire', color: '#4c3468', accentColor: '#f7f0db', glowColor: '#ffaa52' })
}

export const townCoastZone: ZonePropModule = {
  id: 'town-coast',

  matches(mapId: string, _def: MapDef): boolean {
    return ASSIGNED_MAPS.has(mapId)
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    switch (ctx.mapId) {
      case 'arcade':
        buildArcade(ctx, kit)
        break
      case 'radio':
        buildRadio(ctx, kit)
        break
      case 'home':
        buildHome(ctx, kit)
        break
      case 'library':
        buildLibrary(ctx, kit)
        break
      case 'vip':
        buildVip(ctx, kit)
        break
      case 'hut':
        buildHut(ctx, kit)
        break
      case 'shop':
        buildShop(ctx, kit)
        break
      case 'cave':
        buildCave(ctx, kit)
        break
      case 'shrine':
        buildShrine(ctx, kit)
        break
    }
  },
}
