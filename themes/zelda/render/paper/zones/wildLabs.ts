/**
 * Paper × Neon-CRT × Analog Cassette (`kassett-bånd`) 3D set-piece module for
 * the Wildwood out of doors. (Mossa's cottage and the labs are `rooms.ts`'s.)
 *
 * All static props flow through `ZoneKit` into 16×16 frustum-culled chunk
 * meshes. Dynamic accents are pre-built once in `build()` with
 * zero per-frame allocations and tracked via `ctx.trackDisposable(...)`.
 *
 * Every placement is strictly anchored on solid wall tops (`#`), solid tree
 * margins (`T`), building roofs (`H`), or high overhead (`y >= 1.65`) so zero
 * walkable paths, doors, hook posts, push blocks, switches, or boss arenas
 * are obstructed.
 */
import * as THREE from 'three'
import type { MapDef } from '../../../types'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

// ---------------------------------------------------------------------------
// Safe tile / room helpers
// ---------------------------------------------------------------------------

function tileAt(def: MapDef, col: number, row: number): string {
  if (row < 0 || col < 0 || row >= def.rows.length) return '#'
  const line = def.rows[row]
  if (!line || col >= line.length) return '#'
  return line[col] ?? '#'
}

function isTree(def: MapDef, col: number, row: number): boolean {
  return tileAt(def, col, row) === 'T'
}

// ---------------------------------------------------------------------------
// Baked-once retro CRT screen textures (zero per-frame uploads / allocations)
// ---------------------------------------------------------------------------

type CrtGraphicKind = 'telemetry' | 'botanical'

function createCrtTexture(
  ctx: ZoneBuildContext,
  kind: CrtGraphicKind,
  fgHex: string,
  bgHex: string,
  accentHex: string,
): THREE.Texture | undefined {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 48
  const g = canvas.getContext('2d')
  if (!g) return undefined

  // Phosphor backdrop + subtle CRT grid
  g.fillStyle = bgHex
  g.fillRect(0, 0, 64, 48)
  g.strokeStyle = 'rgba(255,255,255,0.12)'
  g.lineWidth = 1
  for (let x = 8; x < 64; x += 8) {
    g.beginPath()
    g.moveTo(x + 0.5, 2)
    g.lineTo(x + 0.5, 46)
    g.stroke()
  }
  for (let y = 8; y < 48; y += 8) {
    g.beginPath()
    g.moveTo(2, y + 0.5)
    g.lineTo(62, y + 0.5)
    g.stroke()
  }

  if (kind === 'telemetry') {
    // Horizon Lab dual-channel sine + tape bar graph
    g.strokeStyle = fgHex
    g.lineWidth = 2
    g.beginPath()
    for (let x = 4; x <= 60; x += 2) {
      const y = 16 + Math.sin(x * 0.24) * 6 + Math.cos(x * 0.11) * 2
      if (x === 4) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
    g.fillStyle = accentHex
    for (let i = 0; i < 6; i++) {
      const h = 5 + ((i * 7 + 3) % 11)
      g.fillRect(6 + i * 9, 42 - h, 5, h)
    }
  } else {
    // Botanical moss specimen readout (Mossa)
    g.strokeStyle = fgHex
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(32, 40)
    g.lineTo(32, 10)
    g.moveTo(32, 30)
    g.lineTo(20, 22)
    g.moveTo(32, 24)
    g.lineTo(44, 16)
    g.moveTo(32, 18)
    g.lineTo(22, 12)
    g.stroke()
    g.fillStyle = accentHex
    g.fillRect(6, 38, 12, 4)
    g.fillRect(46, 8, 10, 4)
  }

  // Subtle scanline darkening every 2 px
  g.fillStyle = 'rgba(0,0,0,0.22)'
  for (let y = 0; y < 48; y += 2) {
    g.fillRect(0, y, 64, 1)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  ctx.trackDisposable(tex)
  return tex
}

// ---------------------------------------------------------------------------
// Composite Paper × CRT × Cassette Set-Piece Builders
// ---------------------------------------------------------------------------

/** Brass-brad trail marker post with a masking-tape field note card. */
function addTrailMarker(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  x: number,
  z: number,
  rotY: number,
  noteColor = '#f2e6c6',
): void {
  const y = ctx.groundY(x, z)
  kit.addBox(x - 0.07, y, z - 0.07, x + 0.07, y + 0.88, z + 0.07, '#9e7c55', 'kraft')
  kit.addFoldedCard(x, y + 0.72, z + 0.04, 0.52, 0.32, 0.05, rotY, noteColor, true)
  kit.addMaskingTape(x, y + 0.87, z + 0.06, 0.36, 0.09, rotY + 0.14, 0.1)
  kit.addBrassBrad(x, y + 0.88, z + 0.07, 0.045)
}

/** Abandoned 80s field CRT terminal half-nestled in folded craft-paper ferns. */
function addFieldCrtInFerns(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  x: number,
  z: number,
  rotY: number,
  screenColor: string,
  screenMap?: THREE.Texture,
): void {
  const y = ctx.groundY(x, z)
  // Kraft-cardboard field plinth
  kit.addBox(x - 0.38, y, z - 0.32, x + 0.38, y + 0.24, z + 0.32, '#8f7250', 'kraft')
  kit.addMaskingTape(x, y + 0.25, z + 0.31, 0.48, 0.1, rotY, 0.05)

  // Folded green craft-paper fern fronds cradling the monitor housing
  const fernCols = ['#3c7c4e', '#4f9960', '#2f6544', '#69b06e']
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25
    const r = 0.36
    kit.addFoldedCard(
      x + Math.cos(a) * r,
      y + 0.22 + (i % 2) * 0.08,
      z + Math.sin(a) * r,
      0.34,
      0.24,
      0.04,
      a + Math.PI * 0.5,
      fernCols[i % fernCols.length]!,
      false,
    )
  }

  kit.addCrtMonitor({
    x,
    z,
    y: y + 0.24,
    rotY,
    scale: 0.88,
    screenColor,
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.65,
    screenMap,
  })
  kit.addBrassBrad(x - 0.3, y + 0.25, z + 0.25, 0.04)
  kit.addBrassBrad(x + 0.3, y + 0.25, z + 0.25, 0.04)
}

// ---------------------------------------------------------------------------
// 1. WILDWOOD & MOSSA'S COTTAGE
// ---------------------------------------------------------------------------

function buildWildwood(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const def = ctx.def
  const fieldTex = createCrtTexture(ctx, 'telemetry', '#5bffa8', '#0a1f1a', '#ffcf5c')

  // Brass-brad trail markers with masking-tape notes on solid `T` margin posts
  const markers: ReadonlyArray<[number, number, number, string]> = [
    [36, 0, 0.1, '#f4e7c3'],    // Grove Gate north note
    [34, 13, -0.2, '#f0deb2'],  // Brambles / Lab road fork
    [61, 35, -0.4, '#e6f0d0'],  // Path toward Mossa's Cottage
    [1, 21, 0.4, '#e7dcf5'],    // West edge marker
    [2, 37, 0.2, '#f2e2be'],    // Deep Woods south nook marker
  ]
  for (const [col, row, rotY, colHex] of markers) {
    if (isTree(def, col, row)) {
      addTrailMarker(ctx, kit, col + 0.5, row + 0.5, rotY, colHex)
    }
  }

  // Abandoned field CRT terminals half-nestled in paper ferns (strictly on solid `T` tiles)
  if (isTree(def, 46, 4)) {
    // Riddle Grove east treeline watching the owl & letter stones
    addFieldCrtInFerns(ctx, kit, 46.45, 4.5, -Math.PI * 0.45, '#5bffa8', fieldTex)
    kit.addTapeRibbon({ x0: 46.45, y0: 2.0, z0: 4.5, x1: 46.45, y1: 2.05, z1: 9.5, sag: 0.28, width: 0.055 })
  }

  if (isTree(def, 62, 5) && isTree(def, 62, 7)) {
    // Radio Hill east edge — abandoned field receiver + C-90 cassette field logger
    addFieldCrtInFerns(ctx, kit, 62.45, 5.5, -Math.PI * 0.35, '#4ef2ff', fieldTex)
    kit.addCassette({
      x: 62.45,
      z: 7.5,
      y: ctx.groundY(62.45, 7.5) + 0.04,
      rotY: -0.55,
      scale: 0.88,
      stance: 'angled',
      shellColor: '#2d3a46',
      labelColor: '#f7edd2',
      accentColor: '#ff70a6',
      spinSpeed: 1.6,
      sideLabel: 'A',
    })
    // Overhead magnetic tape ribbon linking Dusty's Tower roof edge -> field CRT -> cassette
    kit.addTapeRibbon({ x0: 55.8, y0: 2.35, z0: 5.2, x1: 62.45, y1: 2.05, z1: 5.5, sag: 0.32, width: 0.06 })
    kit.addTapeRibbon({ x0: 62.45, y0: 1.98, z0: 5.5, x1: 62.45, y1: 1.88, z1: 7.5, sag: 0.18, width: 0.05 })
  }

  // Horizon Lab Gate (row 28, cols 49 and 54 are solid `T` flanking the cols 51..52 gate!)
  if (isTree(def, 49, 28) && isTree(def, 54, 28)) {
    addFieldCrtInFerns(ctx, kit, 49.5, 28.5, 0.25, '#ffb84d', fieldTex)
    kit.addCassette({
      x: 54.5,
      z: 28.5,
      y: ctx.groundY(54.5, 28.5) + 0.04,
      rotY: -0.22,
      scale: 1.02,
      stance: 'upright',
      shellColor: '#293040',
      labelColor: '#f6ebd0',
      accentColor: '#48ff9b',
      spinSpeed: 1.7,
      sideLabel: 'A',
    })
    // Dramatic catenary magnetic tape ribbons draped overhead across the Horizon Lab gate & along fence
    kit.addTapeRibbon({ x0: 49.5, y0: 2.15, z0: 28.5, x1: 54.5, y1: 2.15, z1: 28.5, sag: 0.28, width: 0.065 })
    kit.addTapeRibbon({ x0: 54.5, y0: 2.1, z0: 28.5, x1: 61.4, y1: 2.12, z1: 25.5, sag: 0.3, width: 0.055 })
    kit.addTapeRibbon({ x0: 61.4, y0: 2.12, z0: 25.5, x1: 61.4, y1: 2.15, z1: 19.5, sag: 0.28, width: 0.055 })
    kit.addTapeRibbon({ x0: 61.4, y0: 2.15, z0: 19.5, x1: 57.6, y1: 2.42, z1: 17.6, sag: 0.22, width: 0.055 })
  }

  // Deep Lab Bunker approach (row 16, cols 5 and 16 are solid `T` flanking gate `G`!)
  if (isTree(def, 5, 16) && isTree(def, 16, 16)) {
    addFieldCrtInFerns(ctx, kit, 5.5, 16.5, 0.4, '#4cf5ff', fieldTex)
    kit.addCassette({
      x: 16.5,
      z: 16.5,
      y: ctx.groundY(16.5, 16.5) + 0.04,
      rotY: -0.45,
      scale: 0.95,
      stance: 'angled',
      shellColor: '#23203b',
      labelColor: '#e8eff8',
      accentColor: '#ff52b8',
      spinSpeed: -1.9,
      sideLabel: 'B',
    })
    // Overhead magnetic tape ribbons feeding from forest posts up to the Deep Lab bunker roof
    kit.addTapeRibbon({ x0: 5.5, y0: 2.05, z0: 16.4, x1: 8.5, y1: 2.38, z1: 14.5, sag: 0.22, width: 0.06 })
    kit.addTapeRibbon({ x0: 13.5, y0: 2.38, z0: 14.5, x1: 16.5, y1: 2.05, z1: 16.4, sag: 0.22, width: 0.06 })
  }

  // Grove Gate & west edge overhead magnetic tape swags
  kit.addTapeRibbon({ x0: 37.5, y0: 2.05, z0: 0.7, x1: 41.5, y1: 2.05, z1: 0.7, sag: 0.22, width: 0.06 })
  kit.addTapeRibbon({ x0: 0.6, y0: 2.0, z0: 19.5, x1: 0.6, y1: 2.0, z1: 21.5, sag: 0.18, width: 0.055 })

  // Warm vellum moss-lanterns along the Mossa's Cottage treeline margin
  if (isTree(def, 62, 30)) {
    kit.addTissueLamp({ x: 62.5, z: 30.5, height: 1.05, radius: 0.24, color: '#f6d479', pole: true, lightRadius: 3.8, lightAlpha: 0.6 })
  }
  if (isTree(def, 83, 33)) {
    kit.addTissueLamp({ x: 83.4, z: 33.5, height: 1.0, radius: 0.22, color: '#8ae8a3', pole: true, lightRadius: 3.5, lightAlpha: 0.55 })
  }
  if (isTree(def, 83, 38)) {
    kit.addCassette({
      x: 83.35,
      z: 38.5,
      y: ctx.groundY(83.35, 38.5) + 0.04,
      rotY: -Math.PI * 0.5,
      scale: 0.85,
      stance: 'angled',
      shellColor: '#3f6e4d',
      labelColor: '#f6edd4',
      accentColor: '#f4c55b',
      spinSpeed: 1.2,
      sideLabel: 'A',
    })
  }
}

// ---------------------------------------------------------------------------
// Module export
// ---------------------------------------------------------------------------

export const wildLabsZone: ZonePropModule = {
  id: 'wild-labs',

  matches(mapId: string, def: MapDef): boolean {
    if (def.kind === 'side') return false
    return mapId === 'wildwood'
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    buildWildwood(ctx, kit)
  },
}
