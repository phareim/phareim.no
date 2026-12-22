/**
 * Paper × Neon-CRT × Analog Cassette (`kassett-bånd`) 3D set-piece module for
 * the Wildwood, Mossa's Cottage, the two two-floor Wildwood Labs (`lab1`,
 * `lab1b`, `deep1`, `deep2`), Lumenby Quarry (`lumenby`, `unionhall`), and
 * the Underglow (`underglow1`–`underglow3`).
 *
 * All static props flow through `ZoneKit` into 16×16 frustum-culled chunk
 * meshes. Dynamic accents (swaying moss charm, lab tape-level bar, seismic
 * stylus needle, backlit sonar prisms) are pre-built once in `build()` with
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

const WILD_LABS_IDS = new Set([
  'wildwood',
  'mossa',
  'lab1',
  'lab1b',
  'deep1',
  'deep2',
  'lumenby',
  'unionhall',
  'underglow1',
  'underglow2',
  'underglow3',
])

const DUNGEON_WALL_Y = 1.16
const INTERIOR_WALL_Y = 1.48

// ---------------------------------------------------------------------------
// Safe tile / room helpers
// ---------------------------------------------------------------------------

function tileAt(def: MapDef, col: number, row: number): string {
  if (row < 0 || col < 0 || row >= def.rows.length) return '#'
  const line = def.rows[row]
  if (!line || col >= line.length) return '#'
  return line[col] ?? '#'
}

function isWall(def: MapDef, col: number, row: number): boolean {
  return tileAt(def, col, row) === '#'
}

function isTree(def: MapDef, col: number, row: number): boolean {
  return tileAt(def, col, row) === 'T'
}

/** True if a dungeon cell contains playable floor (skips `ROCK` placeholder cells). */
function roomIsPlayable(def: MapDef, cx: number, cy: number, cw: number, ch: number): boolean {
  const ox = cx * cw
  const oz = cy * ch
  for (let r = 1; r < ch - 1; r++) {
    for (let c = 1; c < cw - 1; c++) {
      const chTile = tileAt(def, ox + c, oz + r)
      if (chTile !== '#' && chTile !== '^') return true
    }
  }
  return false
}

/** Check a small horizontal span of wall tiles so racks never overhang doorways. */
function isSolidWallSpan(def: MapDef, colStart: number, colEnd: number, row: number): boolean {
  for (let c = colStart; c <= colEnd; c++) {
    if (!isWall(def, c, row)) return false
  }
  return true
}

/** Check a vertical span of wall tiles on west/east room walls. */
function isSolidWallCol(def: MapDef, col: number, rowStart: number, rowEnd: number): boolean {
  for (let r = rowStart; r <= rowEnd; r++) {
    if (!isWall(def, col, r)) return false
  }
  return true
}

// ---------------------------------------------------------------------------
// Baked-once retro CRT screen textures (zero per-frame uploads / allocations)
// ---------------------------------------------------------------------------

type CrtGraphicKind = 'telemetry' | 'seismic' | 'sonar' | 'botanical'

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
  } else if (kind === 'seismic') {
    // Lumenby Blasting Store seismic trace + Side A/B spike markers
    g.strokeStyle = fgHex
    g.lineWidth = 1.6
    g.beginPath()
    const spikes = [0, 1, -2, 3, -9, 13, -11, 7, -4, 2, -1, 0, 1, -6, 10, -8, 4, -2, 1, 0]
    for (let i = 0; i < spikes.length; i++) {
      const x = 4 + (i / (spikes.length - 1)) * 56
      const y = 24 + spikes[i]!
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
    g.fillStyle = accentHex
    g.fillRect(5, 5, 18, 4)
    g.fillRect(42, 39, 16, 4)
  } else if (kind === 'sonar') {
    // Underglow Delver sonar rings + echo blips
    g.strokeStyle = fgHex
    g.lineWidth = 1.4
    for (const r of [7, 13, 19]) {
      g.beginPath()
      g.arc(32, 24, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.beginPath()
    g.moveTo(32, 24)
    g.lineTo(48, 12)
    g.stroke()
    g.fillStyle = accentHex
    g.fillRect(21, 16, 3, 3)
    g.fillRect(41, 29, 3, 3)
    g.fillRect(36, 14, 2, 2)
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

/** Multi-layered folded green/kraft origami pine & canopy monument on a solid `T` tile. */
function addOrigamiPine(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  col: number,
  row: number,
  scale = 1,
  variant: 'emerald' | 'deep' | 'moss' = 'emerald',
): void {
  if (!isTree(ctx.def, col, row)) return
  const x = col + 0.5
  const z = row + 0.5
  const y = ctx.groundY(x, z)

  const bodyCol = variant === 'deep' ? '#244743' : variant === 'moss' ? '#3d6e4a' : '#2f6544'
  const midCol = variant === 'deep' ? '#316159' : variant === 'moss' ? '#5a9462' : '#448759'
  const topCol = variant === 'deep' ? '#4f8f7e' : variant === 'moss' ? '#85ba79' : '#6cb374'
  const trunkCol = '#8a6946'

  // Kraft cardboard trunk post
  const tw = 0.14 * scale
  kit.addBox(x - tw, y, z - tw, x + tw, y + 0.42 * scale, z + tw, trunkCol, 'kraft')

  // Three stacked origami folded conifer tiers with crisp cream hip-crease ribs
  const baseRot = ((col * 7 + row * 13) % 6) * 0.52
  kit.addOrigamiMonument({
    x,
    z,
    y: y + 0.3 * scale,
    rotY: baseRot,
    scale: 0.86 * scale,
    kind: 'pyramid',
    color: bodyCol,
    accentColor: '#efe4c8',
  })

  // Mid canopy folded cards fanning outward like cut paper boughs
  for (let i = 0; i < 3; i++) {
    const a = i * ((Math.PI * 2) / 3) + (col % 3) * 0.35
    kit.addFoldedCard(
      x + Math.cos(a) * 0.22 * scale,
      y + 0.62 * scale,
      z + Math.sin(a) * 0.22 * scale,
      0.42 * scale,
      0.28 * scale,
      0.05,
      a,
      midCol,
      false,
    )
  }

  kit.addOrigamiMonument({
    x,
    z,
    y: y + 0.86 * scale,
    rotY: baseRot + 0.42,
    scale: 0.64 * scale,
    kind: 'pyramid',
    color: midCol,
    accentColor: '#f3e8ce',
  })

  kit.addOrigamiMonument({
    x,
    z,
    y: y + 1.3 * scale,
    rotY: baseRot + 0.84,
    scale: 0.44 * scale,
    kind: 'pyramid',
    color: topCol,
    accentColor: '#f7efda',
  })
}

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

/** Corrugated-cardboard lab server rack studded with curved phosphor CRTs & C-90 cassettes. */
function addLabServerRack(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  rotY: number,
  opts: {
    crtColors: readonly string[]
    withCassette?: 'upright' | 'angled'
    sideLabel?: 'A' | 'B'
    screenMap?: THREE.Texture
    wide?: boolean
  },
): void {
  const hw = opts.wide ? 0.82 : 0.54
  const hd = 0.28
  const rackH = 0.86

  // Corrugated kraft cabinet body + dark bezel inner bay + cream shelf lip
  kit.addBox(x - hw, y, z - hd, x + hw, y + rackH, z + hd, '#9f7f56', 'kraft')
  kit.addBox(x - hw + 0.06, y + 0.08, z - hd + 0.04, x + hw - 0.06, y + rackH - 0.08, z + hd + 0.02, '#22283a', 'crtBezel')
  kit.addBox(x - hw - 0.03, y + rackH - 0.04, z - hd - 0.03, x + hw + 0.03, y + rackH + 0.03, z + hd + 0.03, '#f3e8cc', 'paper')

  // Masking-tape warning stripe (vertical against rack front) & brass corner brads
  kit.addMaskingTape(x, y + 0.18, z + hd + 0.03, hw * 1.45, 0.1, rotY, Math.PI * 0.5)
  kit.addBrassBrad(x - hw + 0.06, y + rackH + 0.035, z + hd - 0.03, 0.038)
  kit.addBrassBrad(x + hw - 0.06, y + rackH + 0.035, z + hd - 0.03, 0.038)

  // Bank of curved phosphor CRT monitors on top of the rack (first monitor emits the rack's CRT glow)
  const count = opts.crtColors.length
  const span = count > 1 ? hw * 1.15 : 0
  for (let i = 0; i < count; i++) {
    const frac = count > 1 ? (i / (count - 1)) * 2 - 1 : 0
    const mx = x + Math.cos(rotY) * frac * span * 0.55
    const mz = z - Math.sin(rotY) * frac * span * 0.55
    const col = opts.crtColors[i]!
    kit.addCrtMonitor({
      x: mx,
      z: mz,
      y: y + rackH + 0.02,
      rotY: rotY + frac * 0.14,
      scale: count >= 3 ? 0.56 : 0.68,
      screenColor: col,
      antenna: i === 0,
      paperFrame: true,
      lightRadius: i === 0 ? 3.8 : 0,
      lightAlpha: i === 0 ? 0.56 : 0,
      screenMap: i === 0 ? opts.screenMap : undefined,
    })
  }

  // Optional dual-reel C-90 data cassette mounted beside the rack
  if (opts.withCassette) {
    const cx = x + (hw + 0.36) * Math.cos(rotY)
    const cz = z - (hw + 0.36) * Math.sin(rotY)
    kit.addCassette({
      x: cx,
      z: cz,
      y: y + 0.02,
      rotY,
      scale: 0.72,
      stance: opts.withCassette,
      shellColor: opts.sideLabel === 'B' ? '#252640' : '#353e4d',
      labelColor: '#f5ebd1',
      accentColor: opts.crtColors[0] ?? '#48ff9b',
      spinSpeed: opts.sideLabel === 'B' ? -1.8 : 1.5,
      sideLabel: opts.sideLabel ?? 'A',
    })
  }
}

/** Masking-tape warning stripe & paper cable patch pressed flat onto a vertical wall face. */
function addWallWarningPatch(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  rotY: number,
  cardColor = '#e8c456',
): void {
  kit.addFoldedCard(x, y, z, 0.62, 0.24, 0.03, rotY, cardColor, false)
  const sinY = Math.sin(rotY)
  const cosY = Math.cos(rotY)
  kit.addMaskingTape(x - 0.2 * cosY, y + 0.22, z + 0.025 * cosY + 0.2 * sinY, 0.24, 0.075, rotY, Math.PI * 0.5)
  kit.addMaskingTape(x + 0.2 * cosY, y + 0.04, z + 0.025 * cosY - 0.2 * sinY, 0.24, 0.075, rotY, Math.PI * 0.5)
  kit.addBrassBrad(x, y + 0.23, z + 0.03 * cosY, 0.035)
}

/** Terraced kraft-cardboard origami rock-strata spire & optional crystal beacon for Lumenby Quarry. */
function addQuarryStrataSpire(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  x: number,
  z: number,
  yBase: number,
  scale = 1,
  crystalColor?: string,
): void {
  const s = scale
  // Three stepped corrugated kraft rock-strata terraces
  kit.addBox(x - 0.48 * s, yBase, z - 0.44 * s, x + 0.48 * s, yBase + 0.22 * s, z + 0.44 * s, '#a67f53', 'kraft')
  kit.addBox(x - 0.36 * s, yBase + 0.22 * s, z - 0.34 * s, x + 0.36 * s, yBase + 0.44 * s, z + 0.34 * s, '#be9565', 'kraft')
  kit.addBox(x - 0.24 * s, yBase + 0.44 * s, z - 0.22 * s, x + 0.24 * s, yBase + 0.62 * s, z + 0.22 * s, '#d8b482', 'paper')

  kit.addOrigamiMonument({
    x,
    z,
    y: yBase + 0.58 * s,
    rotY: ((Math.floor(x) * 5 + Math.floor(z) * 11) % 7) * 0.45,
    scale: 0.9 * s,
    kind: 'spire',
    color: '#c99b68',
    accentColor: '#f7efdb',
  })

  if (crystalColor) {
    kit.addOrigamiMonument({
      x: x + 0.28 * s,
      z: z + 0.2 * s,
      y: yBase + 0.24 * s,
      rotY: 0.6,
      scale: 0.52 * s,
      kind: 'crystal',
      color: crystalColor,
      accentColor: '#ffffff',
      glowColor: crystalColor,
    })
    ctx.addLight({
      x,
      y: z,
      z: yBase + 0.85 * s,
      r: 3.4,
      color: crystalColor,
      a: 0.42,
      pulseAmp: 0.16,
      pulseHz: 1.1,
      phase: x * 0.25,
      sideBBoost: 1.4,
    })
  }
  kit.addBrassBrad(x - 0.3, yBase + 0.45 * s, z + 0.26 * s, 0.04)
}

/** Backlit bioluminescent cyan/magenta translucent tissue-paper crystal cluster & vellum cave lantern. */
function addCrystalCluster(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  primaryColor: string,
  secondaryColor: string,
  scale = 1,
  withLamp = true,
): void {
  const s = scale
  kit.addOrigamiMonument({
    x,
    z,
    y,
    rotY: (x * 0.7 + z * 0.5) % (Math.PI * 2),
    scale: 0.86 * s,
    kind: 'crystal',
    color: primaryColor,
    accentColor: '#f7f4ff',
    glowColor: primaryColor,
  })
  kit.addOrigamiMonument({
    x: x + 0.24 * s,
    z: z + 0.14 * s,
    y: y + 0.02,
    rotY: 1.1,
    scale: 0.54 * s,
    kind: 'crystal',
    color: secondaryColor,
    accentColor: '#fff0fb',
    glowColor: secondaryColor,
  })
  kit.addOrigamiMonument({
    x: x - 0.22 * s,
    z: z - 0.12 * s,
    y: y + 0.02,
    rotY: 2.3,
    scale: 0.46 * s,
    kind: 'crystal',
    color: primaryColor,
    accentColor: '#f0feff',
    glowColor: primaryColor,
  })

  if (withLamp) {
    kit.addTissueLamp({
      x: x - 0.05 * s,
      z: z + 0.16 * s,
      y: y + 0.04,
      height: 0.55 * s,
      radius: 0.2 * s,
      color: secondaryColor,
      pole: false,
      lightRadius: 4.0,
      lightAlpha: 0.62,
    })
  } else {
    ctx.addLight({
      x,
      y: z,
      z: y + 0.65 * s,
      r: 3.6,
      color: primaryColor,
      a: 0.44,
      pulseAmp: 0.16,
      pulseHz: 0.9,
      phase: x * 0.31 + z * 0.19,
      sideBBoost: 1.38,
    })
  }
}

/** Pre-allocated gently rotating/bobbing translucent origami prism (zero per-frame allocations). */
function addFloatingSonarPrism(
  ctx: ZoneBuildContext,
  x: number,
  baseY: number,
  z: number,
  colorHex: string,
  scale = 0.24,
): void {
  const geo = new THREE.OctahedronGeometry(scale, 0)
  ctx.trackDisposable(geo)
  const mat = ctx.materials.tissue.clone()
  mat.color.set(colorHex)
  mat.emissive.set(colorHex)
  mat.emissiveIntensity = 0.55
  ctx.trackDisposable(mat)

  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(x, baseY, z)
  mesh.name = 'zone-wild-sonar-prism'
  ctx.addDynamic(mesh)

  const phase = (x * 0.53 + z * 0.29) % (Math.PI * 2)
  ctx.addAnimator((u) => {
    const t = u.reduced ? 0 : u.stopTime
    mesh.position.y = baseY + Math.sin(t * 2.2 + phase) * 0.08
    mesh.rotation.y = t * 1.15 + phase + u.degauss * 1.6
    mesh.rotation.z = Math.sin(t * 1.4 + phase) * 0.14
    const boost = 0.5 + u.sideMix * 0.45 + u.degauss * 0.5
    mat.emissiveIntensity = boost
  })
}

/** Pre-allocated analog tape-level / seismic stylus indicator bar (zero per-frame allocations). */
function addAnimatedMeterBar(
  ctx: ZoneBuildContext,
  x: number,
  baseY: number,
  z: number,
  colorHex: string,
  width = 0.34,
): void {
  const geo = new THREE.BoxGeometry(width, 0.06, 0.06)
  ctx.trackDisposable(geo)
  const mat = ctx.materials.tissue.clone()
  mat.color.set(colorHex)
  mat.emissive.set(colorHex)
  mat.emissiveIntensity = 0.6
  ctx.trackDisposable(mat)

  const bar = new THREE.Mesh(geo, mat)
  bar.position.set(x, baseY, z)
  bar.name = 'zone-wild-meter-bar'
  ctx.addDynamic(bar)

  const phase = (x * 0.37 + z * 0.41) % (Math.PI * 2)
  ctx.addAnimator((u) => {
    const t = u.reduced ? 0 : u.stopTime
    const wave = 0.55 + 0.45 * Math.abs(Math.sin(t * 4.4 + phase))
    const energy = wave + u.sideMix * 0.35 + u.degauss * 0.7
    bar.scale.x = 0.35 + Math.min(1.1, energy * 0.65)
    bar.rotation.z = Math.sin(t * 6.0 + phase) * (0.06 + u.degauss * 0.25)
    mat.emissiveIntensity = 0.45 + energy * 0.45
  })
}

// ---------------------------------------------------------------------------
// 1. WILDWOOD & MOSSA'S COTTAGE
// ---------------------------------------------------------------------------

function buildWildwood(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const def = ctx.def
  const fieldTex = createCrtTexture(ctx, 'telemetry', '#5bffa8', '#0a1f1a', '#ffcf5c')

  // Multi-layered folded origami pines strictly on verified `T` tiles along clearing margins
  const emeraldPines: ReadonlyArray<[number, number, number]> = [
    // Grove Gate & Riddle Grove perimeter
    [31, 1, 1.1], [47, 1, 1.15], [35, 0, 0.95], [43, 0, 1.0],
    [28, 2, 1.0], [30, 2, 0.9], [46, 2, 1.05], [46, 7, 1.0], [46, 10, 0.95],
    // Radio Hill east treeline
    [62, 3, 1.1], [62, 10, 1.05], [65, 6, 1.15],
    // Horizon Lab compound east/west margins
    [35, 13, 1.0], [39, 13, 0.95], [62, 15, 1.15], [63, 19, 1.05], [62, 23, 1.1], [64, 26, 1.0],
    [46, 28, 1.0], [57, 28, 1.05],
    // Brambles, Camp & Shore divider
    [38, 24, 0.95], [61, 29, 1.05], [61, 33, 1.0], [61, 37, 1.1],
    [60, 44, 0.95], [63, 44, 1.05], [83, 30, 1.05], [83, 35, 1.0], [83, 41, 0.95],
  ]
  for (const [col, row, sc] of emeraldPines) {
    addOrigamiPine(ctx, kit, col, row, sc, row >= 28 && col >= 60 ? 'moss' : 'emerald')
  }

  // Deep Woods darker spruce origami pines
  const deepPines: ReadonlyArray<[number, number, number]> = [
    [1, 14, 1.1], [3, 16, 1.05], [19, 14, 1.1], [17, 16, 0.95],
    [12, 9, 1.0], [15, 2, 1.05], [4, 37, 1.05], [6, 43, 1.0],
    [1, 21, 0.95], [11, 21, 1.0],
  ]
  for (const [col, row, sc] of deepPines) {
    addOrigamiPine(ctx, kit, col, row, sc, 'deep')
  }

  // Brass-brad trail markers with masking-tape notes on solid `T` margin posts
  const markers: ReadonlyArray<[number, number, number, string]> = [
    [36, 0, 0.1, '#f4e7c3'],    // Grove Gate north note
    [34, 13, -0.2, '#f0deb2'],  // Brambles / Lab road fork
    [61, 35, -0.4, '#e6f0d0'],  // Path toward Mossa's Cottage
    [1, 21, 0.4, '#e7dcf5'],    // Fogstage West Gate marker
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

  // Grove Gate & Fogstage Gate overhead magnetic tape swags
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

function buildMossa(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yWall = INTERIOR_WALL_Y
  const botTex = createCrtTexture(ctx, 'botanical', '#70ffad', '#10261b', '#ffd573')

  // Warm glowing vellum/tissue moss-lanterns perched on north/west/east interior wall ledges (south wall stays clear!)
  const lamps: ReadonlyArray<[number, number, string]> = [
    [0.55, 0.55, '#f8d275'],
    [11.45, 0.55, '#8ee8a6'],
    [0.55, 4.5, '#96ebac'],
    [11.45, 4.5, '#f8d275'],
  ]
  for (const [lx, lz, col] of lamps) {
    kit.addTissueLamp({
      x: lx,
      z: lz,
      y: yWall,
      height: 0.54,
      radius: 0.22,
      color: col,
      pole: false,
      lightRadius: 4.2,
      lightAlpha: 0.62,
    })
  }

  // Spinning botanical cassette field-recorder mounted on north wall ledge
  kit.addBox(4.85, yWall, 0.22, 6.35, yWall + 0.12, 0.82, '#9e7c55', 'kraft')
  kit.addCassette({
    x: 5.6,
    z: 0.52,
    y: yWall + 0.12,
    rotY: 0,
    scale: 0.92,
    stance: 'angled',
    shellColor: '#3b6d4a',
    labelColor: '#f6edd4',
    accentColor: '#f0bc52',
    spinSpeed: 1.35,
    sideLabel: 'A',
  })

  // Miniature botanical CRT moss-specimen monitor above the bookshelf `[[`
  kit.addCrtMonitor({
    x: 8.85,
    z: 0.52,
    y: yWall + 0.02,
    rotY: -0.14,
    scale: 0.64,
    screenColor: '#66f7a8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.4,
    lightAlpha: 0.52,
    screenMap: botTex,
  })

  // Folded paper moss-fern sprig & taped brass-brad recipe cards along north wall
  kit.addOrigamiMonument({
    x: 2.4,
    z: 0.52,
    y: yWall,
    rotY: 0.3,
    scale: 0.58,
    kind: 'crystal',
    color: '#6ec27c',
    accentColor: '#f7efd8',
    glowColor: '#9cf5b0',
  })
  addWallWarningPatch(kit, 3.8, 1.08, 0.97, 0, '#f4e6bf')
  addWallWarningPatch(kit, 7.2, 1.12, 0.97, 0, '#d8ecd0')

  // Overhead ferric-oxide magnetic tape ribbon linking botanical recorder -> CRT -> east wall lantern
  kit.addTapeRibbon({ x0: 5.6, y0: yWall + 0.62, z0: 0.55, x1: 8.85, y1: yWall + 0.56, z1: 0.55, sag: 0.16, width: 0.05 })
  kit.addTapeRibbon({ x0: 8.85, y0: yWall + 0.56, z0: 0.55, x1: 11.4, y1: yWall + 0.45, z1: 4.5, sag: 0.24, width: 0.045 })

  // Gently swaying pre-allocated hanging paper-moss lantern charm on west wall overhang
  const geo = new THREE.ConeGeometry(0.14, 0.3, 5)
  ctx.trackDisposable(geo)
  const mat = ctx.materials.tissue.clone()
  mat.color.set('#b7f5a6')
  mat.emissive.set('#80e898')
  mat.emissiveIntensity = 0.5
  ctx.trackDisposable(mat)
  const charm = new THREE.Mesh(geo, mat)
  charm.position.set(0.92, yWall + 0.08, 2.35)
  charm.name = 'zone-wild-mossa-charm'
  ctx.addDynamic(charm)
  ctx.addAnimator((u) => {
    const t = u.reduced ? 0 : u.stopTime
    charm.rotation.z = Math.sin(t * 1.8) * 0.14
    charm.rotation.y = t * 0.7
    mat.emissiveIntensity = 0.45 + 0.18 * Math.sin(t * 2.2) + u.sideMix * 0.25
  })
}

// ---------------------------------------------------------------------------
// 2. WILDWOOD LABS (`lab1`, `lab1b`, `deep1`, `deep2`)
// ---------------------------------------------------------------------------

function buildWildwoodLab(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const def = ctx.def
  const cw = def.cell?.w ?? 16
  const ch = def.cell?.h ?? 12
  const gridCols = Math.max(1, Math.floor(ctx.cols / cw))
  const gridRows = Math.max(1, Math.floor(ctx.rows / ch))
  const isDeep2 = ctx.mapId === 'deep2'
  const isDeep1 = ctx.mapId === 'deep1'
  const isLab1 = ctx.mapId === 'lab1'
  const isLab1b = ctx.mapId === 'lab1b'

  const labTex = createCrtTexture(
    ctx,
    'telemetry',
    isDeep2 ? '#ff64d0' : '#4eff9e',
    isDeep2 ? '#1a0c24' : '#091a1c',
    isDeep2 ? '#4cf2ff' : '#ffbe4f',
  )

  const yWall = DUNGEON_WALL_Y

  for (let cy = 0; cy < gridRows; cy++) {
    for (let cx = 0; cx < gridCols; cx++) {
      if (!roomIsPlayable(def, cx, cy, cw, ch)) continue

      const ox = cx * cw
      const oz = cy * ch
      const cellKey = `${cx},${cy}`
      const isStaticRoom = isDeep2 || def.cells?.[cellKey]?.mood === 'static'
      const isRoom11 = isDeep1 && cx === 0 && cy === 0
      const isGemini = isDeep2 && cx === 1 && cy === 0
      const isLobby = isLab1 && cx === 1 && cy === 2
      const isSecurity = isLab1 && cx === 0 && cy === 2
      const isHub = isLab1 && cx === 1 && cy === 1
      const isBreaker = isLab1b && cx === 1 && cy === 2

      // Room palette: green/cyan/amber phosphor in Horizon Lab, magenta/cyan/violet in Deep Lab Other Side
      const primaryCrt = isStaticRoom ? '#ff58c8' : (cx + cy) % 3 === 0 ? '#48ff9b' : (cx + cy) % 3 === 1 ? '#42f0ff' : '#ffb84d'
      const secondaryCrt = isStaticRoom ? '#4cf2ff' : (cx + cy) % 2 === 0 ? '#ffb84d' : '#48ff9b'
      const tertiaryCrt = isStaticRoom ? '#b46cff' : '#42f0ff'

      // --- North wall mainframe racks (`localRow === 0`, NEVER overlapping open doorways or Room 11 lights / Gemini rift) ---
      if (isRoom11) {
        // Room 11: preserve row 1 Christmas lights (`DUSK`) 100% clear! Put observation CRTs on back north corners & side walls
        if (isWall(def, ox + 1, oz) && isWall(def, ox + 2, oz)) {
          kit.addCrtMonitor({ x: ox + 1.8, z: oz + 0.45, y: yWall + 0.02, rotY: 0.2, scale: 0.65, screenColor: '#4cf2ff', paperFrame: true, screenMap: labTex })
        }
        if (isWall(def, ox + 13, oz) && isWall(def, ox + 14, oz)) {
          kit.addCassette({
            x: ox + 13.8,
            z: oz + 0.45,
            y: yWall + 0.02,
            rotY: -0.2,
            scale: 0.78,
            stance: 'angled',
            shellColor: '#282d42',
            labelColor: '#f5ebd1',
            accentColor: '#ff5cc8',
            spinSpeed: 1.4,
            sideLabel: 'B',
          })
        }
      } else if (isGemini) {
        // Gemini boss room: flank the Rift (`x = 21..27, y = 0.5..3`) on the outer north wall shoulders
        if (isSolidWallSpan(def, ox + 1, ox + 3, oz)) {
          addLabServerRack(ctx, kit, ox + 2.4, yWall, oz + 0.48, 0.14, {
            crtColors: ['#ff58c8', '#4cf2ff'],
            screenMap: labTex,
          })
          kit.addOrigamiMonument({ x: ox + 3.7, z: oz + 0.48, y: yWall, scale: 0.72, kind: 'beacon', color: '#ff58c8', accentColor: '#ffffff', glowColor: '#ff58c8' })
        }
        if (isSolidWallSpan(def, ox + 12, ox + 14, oz)) {
          addLabServerRack(ctx, kit, ox + 13.4, yWall, oz + 0.48, -0.14, {
            crtColors: ['#4cf2ff', '#ff58c8'],
            withCassette: 'upright',
            sideLabel: 'B',
          })
          kit.addOrigamiMonument({ x: ox + 11.9, z: oz + 0.48, y: yWall, scale: 0.72, kind: 'beacon', color: '#4cf2ff', accentColor: '#ffffff', glowColor: '#4cf2ff' })
        }
      } else if (isSecurity) {
        // Horizon Lab Security: dense 4-monitor curved phosphor surveillance bank across north wall
        if (isSolidWallSpan(def, ox + 2, ox + 6, oz)) {
          addLabServerRack(ctx, kit, ox + 3.8, yWall, oz + 0.5, 0, {
            crtColors: ['#48ff9b', '#ffb84d', '#42f0ff'],
            withCassette: 'upright',
            sideLabel: 'A',
            screenMap: labTex,
            wide: true,
          })
        }
        if (isSolidWallSpan(def, ox + 9, ox + 13, oz)) {
          addLabServerRack(ctx, kit, ox + 11.4, yWall, oz + 0.5, 0, {
            crtColors: ['#ffb84d', '#48ff9b', '#42f0ff'],
            withCassette: 'angled',
            sideLabel: 'B',
            wide: true,
          })
        }
      } else if (isLobby) {
        // Horizon Lab Lobby: signature reception mainframe banks flanking shutter `Xp` (cols 7..8)
        if (isSolidWallSpan(def, ox + 2, ox + 5, oz)) {
          addLabServerRack(ctx, kit, ox + 3.5, yWall, oz + 0.5, 0, {
            crtColors: ['#48ff9b', '#42f0ff', '#ffb84d'],
            withCassette: 'upright',
            sideLabel: 'A',
            screenMap: labTex,
            wide: true,
          })
          addAnimatedMeterBar(ctx, ox + 3.5, yWall + 0.5, oz + 0.82, '#48ff9b', 0.5)
        }
        if (isSolidWallSpan(def, ox + 10, ox + 13, oz)) {
          addLabServerRack(ctx, kit, ox + 12.2, yWall, oz + 0.5, 0, {
            crtColors: ['#42f0ff', '#ffb84d'],
            withCassette: 'upright',
            sideLabel: 'B',
            wide: true,
          })
          addAnimatedMeterBar(ctx, ox + 12.2, yWall + 0.5, oz + 0.82, '#42f0ff', 0.5)
        }
      } else {
        // Standard lab room north-west & north-east wall banks (respecting cols 7..8 doors!)
        if (isSolidWallSpan(def, ox + 2, ox + 5, oz)) {
          addLabServerRack(ctx, kit, ox + 3.5, yWall, oz + 0.5, 0, {
            crtColors: [primaryCrt, secondaryCrt],
            withCassette: (cx + cy) % 2 === 0 ? 'upright' : 'angled',
            sideLabel: isStaticRoom ? 'B' : 'A',
            screenMap: labTex,
          })
          if (isBreaker || isHub || (isDeep1 && cx === 1 && cy === 1)) {
            addAnimatedMeterBar(ctx, ox + 3.5, yWall + 0.48, oz + 0.81, primaryCrt, 0.42)
          }
        }
        if (isSolidWallSpan(def, ox + 10, ox + 13, oz)) {
          addLabServerRack(ctx, kit, ox + 12.2, yWall, oz + 0.5, 0, {
            crtColors: [secondaryCrt, tertiaryCrt],
            withCassette: isBreaker ? 'upright' : undefined,
            sideLabel: 'B',
          })
        }
      }

      // --- West & East wall C-90 tape decks, CRT telemetry scopes & masking-tape warning patches ---
      if (isSolidWallCol(def, ox, oz + 2, oz + 4)) {
        kit.addCassette({
          x: ox + 0.52,
          z: oz + 3.0,
          y: yWall + 0.02,
          rotY: Math.PI * 0.5,
          scale: 0.78,
          stance: (cx + cy) % 2 === 0 ? 'angled' : 'upright',
          shellColor: isStaticRoom ? '#251e3d' : '#313a4c',
          labelColor: '#f4ead0',
          accentColor: primaryCrt,
          spinSpeed: 1.75,
          sideLabel: isStaticRoom ? 'B' : 'A',
        })
      }
      if (isSolidWallCol(def, ox + cw - 1, oz + 2, oz + 4)) {
        kit.addCrtMonitor({
          x: ox + cw - 0.52,
          z: oz + 3.0,
          y: yWall + 0.02,
          rotY: -Math.PI * 0.5,
          scale: 0.66,
          screenColor: secondaryCrt,
          antenna: true,
          paperFrame: true,
          lightRadius: 3.2,
          lightAlpha: 0.48,
        })
      }
      if (isSolidWallCol(def, ox, oz + 8, oz + 9)) {
        addWallWarningPatch(kit, ox + 0.96, 0.88, oz + 8.5, Math.PI * 0.5, isStaticRoom ? '#ff7ac8' : '#ebb94d')
      }
      if (isSolidWallCol(def, ox + cw - 1, oz + 8, oz + 9)) {
        kit.addCassette({
          x: ox + cw - 0.52,
          z: oz + 8.6,
          y: yWall + 0.02,
          rotY: -Math.PI * 0.5,
          scale: 0.72,
          stance: 'angled',
          shellColor: '#2c3345',
          labelColor: '#f6edd4',
          accentColor: tertiaryCrt,
          spinSpeed: -1.6,
          sideLabel: 'B',
        })
      }

      // Masking-tape warning stripes & cable patches along the north wall face
      if (!isRoom11 && !isGemini && isWall(def, ox + 5, oz)) {
        addWallWarningPatch(kit, ox + 5.3, 0.86, oz + 0.97, 0, isStaticRoom ? '#d07aff' : '#f0c451')
      }
      if (!isRoom11 && !isGemini && isWall(def, ox + 10, oz)) {
        addWallWarningPatch(kit, ox + 10.6, 0.86, oz + 0.97, 0, isStaticRoom ? '#52e8ff' : '#f2e4bd')
      }

      // --- Overhead ferric-oxide magnetic cassette tape ribbons feeding between mainframe racks (`y >= 1.75`) ---
      if (isHub) {
        // Hub: dramatic X-crossed overhead magnetic tape conduits sweeping above the central shaft `OOOO`
        kit.addTapeRibbon({ x0: ox + 0.65, y0: 2.15, z0: oz + 2.8, x1: ox + 15.35, y1: 2.15, z1: oz + 8.6, sag: 0.3, width: 0.06 })
        kit.addTapeRibbon({ x0: ox + 0.65, y0: 2.18, z0: oz + 8.6, x1: ox + 15.35, y1: 2.18, z1: oz + 2.8, sag: 0.3, width: 0.06 })
      } else if (!isGemini) {
        // High overhead tape feed linking west cassette rack -> north mainframe -> east CRT rack
        kit.addTapeRibbon({ x0: ox + 0.62, y0: 2.02, z0: oz + 3.0, x1: ox + 3.6, y1: 2.14, z1: oz + 0.58, sag: 0.18, width: 0.05 })
        kit.addTapeRibbon({ x0: ox + 12.2, y0: 2.14, z0: oz + 0.58, x1: ox + 15.38, y1: 2.02, z1: oz + 3.0, sag: 0.18, width: 0.05 })
        if ((cx + cy) % 2 === 0) {
          kit.addTapeRibbon({ x0: ox + 3.6, y0: 2.16, z0: oz + 0.62, x1: ox + 12.2, y1: 2.16, z1: oz + 0.62, sag: 0.24, width: 0.055 })
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3. LUMENBY QUARRY & THE UNION HALL
// ---------------------------------------------------------------------------

function buildLumenby(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const def = ctx.def
  const yWall = DUNGEON_WALL_Y
  const seismicTex = createCrtTexture(ctx, 'seismic', '#4df6ff', '#0b1926', '#ff5d9e')

  // --- HERO SET-PIECE: The Blasting Store (`lumenby.store`, `◇` Side A/B view-block puzzle!) ---
  // North wall `#` sits at cols 19..23, row 21; west `#` at col 19 rows 21..23; east `#` at col 23 rows 21..22.
  if (isSolidWallSpan(def, 19, 23, 21)) {
    // Corrugated kraft seismic instrument shelf atop the Blasting Store roof
    kit.addBox(19.35, yWall, 21.15, 23.65, yWall + 0.14, 21.85, '#9d7a52', 'kraft')
    kit.addMaskingTape(21.4, yWall + 0.15, 21.84, 1.4, 0.12, 0.03, 0.05)

    // Tactile C-90 cassette-tape seismic recorder (Side B highlighted!)
    kit.addCassette({
      x: 20.25,
      z: 21.48,
      y: yWall + 0.14,
      rotY: 0.1,
      scale: 1.05,
      stance: 'upright',
      shellColor: '#292e44',
      labelColor: '#f6ebd0',
      accentColor: '#ff5d9e',
      spinSpeed: 2.0,
      sideLabel: 'B',
    })

    // Curved CRT quarry oscilloscope right beside it
    kit.addCrtMonitor({
      x: 22.6,
      z: 21.48,
      y: yWall + 0.14,
      rotY: -0.15,
      scale: 0.92,
      screenColor: '#4cf5ff',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.8,
      lightAlpha: 0.72,
      screenMap: seismicTex,
    })

    // Animated seismic drum stylus indicator bar ticking on the 12 fps stop-motion beat
    addAnimatedMeterBar(ctx, 21.45, yWall + 0.42, 21.82, '#ff5d9e', 0.56)

    // Wall-mounted masking-tape notice + brass brads on the Blasting Store north wall
    addWallWarningPatch(kit, 21.4, 0.88, 21.97, 0, '#f3c653')

    // Ferric-oxide magnetic tape ribbons wiring recorder -> oscilloscope -> west corner (`W` / `◇`) -> east ledge
    kit.addTapeRibbon({ x0: 20.6, y0: yWall + 0.72, z0: 21.5, x1: 22.25, y1: yWall + 0.68, z1: 21.5, sag: 0.14, width: 0.06 })
    kit.addTapeRibbon({ x0: 19.8, y0: yWall + 0.58, z0: 21.5, x1: 19.45, y1: yWall + 0.12, z1: 23.45, sag: 0.2, width: 0.055 })
    kit.addTapeRibbon({ x0: 23.0, y0: yWall + 0.56, z0: 21.5, x1: 23.5, y1: yWall + 0.16, z1: 22.65, sag: 0.16, width: 0.05 })

    // Brass-pinned kraft seismic sensor box on the store's west wall corner
    kit.addBox(19.2, yWall, 23.15, 19.8, yWall + 0.24, 23.75, '#7e6346', 'kraft')
    kit.addBrassBrad(19.5, yWall + 0.25, 23.45, 0.045)
  }

  // --- Terraced kraft-cardboard origami rock-strata spires & crystal beacons along quarry rims (`#`) ---
  const rimSpires: ReadonlyArray<[number, number, number, string | undefined]> = [
    // North quarry rim (skipping cols 54..56 Yule Fjord road)
    [4, 1, 1.15, '#ff68a8'], [14, 1, 1.05, '#48f0ff'], [24, 1, 1.2, '#ff68a8'],
    [35, 1, 1.1, '#48f0ff'], [46, 1, 1.2, '#ff68a8'], [63, 1, 1.05, '#48f0ff'], [74, 1, 1.15, '#ff68a8'],
    // West pit rim
    [1, 8, 1.1, '#48f0ff'], [1, 16, 1.15, '#ff68a8'], [1, 24, 1.1, '#48f0ff'], [1, 32, 1.2, '#ff68a8'],
    // East quarry rim (skipping rows 16..18 Seter Fell road)
    [82, 6, 1.05, '#48f0ff'], [82, 12, 1.15, '#ff68a8'], [82, 25, 1.1, '#48f0ff'], [82, 33, 1.15, '#ff68a8'],
    // South rim & southern gate shoulders (col 39 is gate!)
    [12, 38, 1.1, undefined], [24, 38, 1.05, '#48f0ff'],
    [36, 38, 1.15, '#ff68a8'], [42, 38, 1.15, '#48f0ff'],
    [56, 38, 1.05, undefined], [72, 38, 1.1, '#ff68a8'],
  ]
  for (const [col, row, sc, glow] of rimSpires) {
    if (isWall(def, col, row)) {
      addQuarryStrataSpire(ctx, kit, col + 0.5, row + 0.5, yWall, sc, glow)
    }
  }

  // Southern quarry gate overhead magnetic tape banner between gate spires
  if (isWall(def, 36, 38) && isWall(def, 42, 38)) {
    kit.addTapeRibbon({ x0: 36.5, y0: yWall + 1.15, z0: 38.5, x1: 42.5, y1: yWall + 1.15, z1: 38.5, sag: 0.25, width: 0.065 })
  }

  // Deep Drift cliff outcrops (`#` at `(16,4)` & `(20,4)`): mine-head CRT status scope & hoist cassette logger
  if (isWall(def, 16, 4) && isWall(def, 20, 4)) {
    kit.addCrtMonitor({
      x: 16.5,
      z: 4.5,
      y: yWall + 0.02,
      rotY: -0.3,
      scale: 0.78,
      screenColor: '#ff70a6',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.8,
      lightAlpha: 0.56,
      screenMap: seismicTex,
    })
    kit.addCassette({
      x: 20.5,
      z: 4.5,
      y: yWall + 0.02,
      rotY: 0.25,
      scale: 0.88,
      stance: 'angled',
      shellColor: '#352b44',
      labelColor: '#f6ebd0',
      accentColor: '#48f0ff',
      spinSpeed: 1.5,
      sideLabel: 'A',
    })
    kit.addTapeRibbon({ x0: 16.5, y0: yWall + 0.65, z0: 4.5, x1: 20.5, y1: yWall + 0.58, z1: 4.5, sag: 0.2, width: 0.055 })
  }

  // Truck Yard / Spoil Heap cliff (`row 30, cols 75..80` `#` wall)
  if (isWall(def, 77, 30) && isWall(def, 79, 30)) {
    addQuarryStrataSpire(ctx, kit, 79.4, 30.5, yWall, 0.9, '#ffb84d')
    kit.addCrtMonitor({
      x: 77.2,
      z: 30.5,
      y: yWall + 0.02,
      rotY: 0.12,
      scale: 0.76,
      screenColor: '#ffb84d',
      paperFrame: true,
      lightRadius: 3.4,
      lightAlpha: 0.5,
    })
  }
}

function buildUnionHall(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const yWall = INTERIOR_WALL_Y
  const dispatchTex = createCrtTexture(ctx, 'seismic', '#ff70b8', '#1f1022', '#4cf5ff')

  // Warm vellum union lamps on upper north/west/east wall posts (south cutaway stays clear)
  const lamps: ReadonlyArray<[number, number, string]> = [
    [0.55, 0.55, '#ffd479'],
    [15.45, 0.55, '#ffd479'],
    [0.55, 5.5, '#ff8ec6'],
    [15.45, 5.5, '#72f0ff'],
  ]
  for (const [lx, lz, col] of lamps) {
    kit.addTissueLamp({ x: lx, z: lz, y: yWall, height: 0.52, radius: 0.2, color: col, pole: false, lightRadius: 4.0, lightAlpha: 0.55 })
  }

  // CRT Neon-Order Dispatch Monitor + spinning Union Shift-Log Cassette Deck on north wall
  kit.addCrtMonitor({
    x: 6.2,
    z: 0.52,
    y: yWall + 0.02,
    rotY: 0.08,
    scale: 0.74,
    screenColor: '#ff6eb8',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.8,
    lightAlpha: 0.58,
    screenMap: dispatchTex,
  })
  kit.addCassette({
    x: 10.4,
    z: 0.52,
    y: yWall + 0.02,
    rotY: -0.1,
    scale: 0.88,
    stance: 'angled',
    shellColor: '#3a303f',
    labelColor: '#f6ebd0',
    accentColor: '#ff6eb8',
    spinSpeed: 1.4,
    sideLabel: 'A',
  })

  addWallWarningPatch(kit, 8.2, 1.1, 0.97, 0, '#f3e5bf')
  kit.addTapeRibbon({ x0: 6.2, y0: yWall + 0.62, z0: 0.54, x1: 10.4, y1: yWall + 0.58, z1: 0.54, sag: 0.18, width: 0.05 })
}

// ---------------------------------------------------------------------------
// 4. THE UNDERGLOW (`underglow1`, `underglow2`, `underglow3`)
// ---------------------------------------------------------------------------

function buildUnderglow(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const def = ctx.def
  const cw = def.cell?.w ?? 16
  const ch = def.cell?.h ?? 12
  const gridCols = Math.max(1, Math.floor(ctx.cols / cw))
  const gridRows = Math.max(1, Math.floor(ctx.rows / ch))
  const yWall = DUNGEON_WALL_Y

  const isU1 = ctx.mapId === 'underglow1'
  const isU2 = ctx.mapId === 'underglow2'
  const isU3 = ctx.mapId === 'underglow3'

  const sonarTex = createCrtTexture(ctx, 'sonar', '#48f8ff', '#071b24', '#ff54c4')

  // --- HERO SET-PIECE (`underglow1`): Delvers' Cache (`underglow1.cache`, `□`/`◇` view-block room!) ---
  // Inner `#` wall sits at cols 9..12, row 8, and col 9, rows 9..10 (surrounding chest `5` and `□`/`◇` blocks).
  if (isU1 && isSolidWallSpan(def, 9, 12, 8)) {
    // Kraft-cardboard Delver instrument shelf atop the cache wall
    kit.addBox(9.35, yWall, 8.18, 12.65, yWall + 0.12, 8.82, '#69586e', 'kraft')
    kit.addMaskingTape(11.1, yWall + 0.13, 8.81, 1.25, 0.1, -0.04, 0.04)

    // Sunken Delver CRT Sonar Scope
    kit.addCrtMonitor({
      x: 10.15,
      z: 8.48,
      y: yWall + 0.12,
      rotY: 0.12,
      scale: 0.8,
      screenColor: '#48f8ff',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.8,
      lightAlpha: 0.74,
      screenMap: sonarTex,
    })

    // Spinning Cassette Echo-Logger right beside it
    kit.addCassette({
      x: 12.15,
      z: 8.48,
      y: yWall + 0.12,
      rotY: -0.18,
      scale: 0.88,
      stance: 'angled',
      shellColor: '#1d3247',
      labelColor: '#def8ff',
      accentColor: '#ff52b8',
      spinSpeed: 1.85,
      sideLabel: 'A',
    })

    // Gently rotating backlit origami sonar-crystal prism floating between the cache instruments
    addFloatingSonarPrism(ctx, 11.15, yWall + 0.72, 8.48, '#48f8ff', 0.22)

    // Ferric-oxide magnetic tape ribbons linking cache sonar -> east shaft wall & down the `#` cache spine
    kit.addTapeRibbon({ x0: 12.3, y0: yWall + 0.62, z0: 8.48, x1: 15.42, y1: yWall + 0.76, z1: 8.48, sag: 0.18, width: 0.055 })
    kit.addTapeRibbon({ x0: 10.1, y0: yWall + 0.56, z0: 8.48, x1: 9.5, y1: yWall + 0.24, z1: 10.45, sag: 0.16, width: 0.05 })

    // Tiny bioluminescent crystal cluster on the south tip of the cache `#` spine `(9, 10)`
    if (isWall(def, 9, 10)) {
      addCrystalCluster(ctx, kit, 9.5, yWall, 10.5, '#ff54c4', '#48f8ff', 0.62, false)
    }
  }

  // --- Hanging Garden (`underglow1`, cell `0,1`): elevated solid `#####` cliff shelf cols 11..15, rows 13..14 ---
  if (isU1 && isSolidWallSpan(def, 12, 14, 13)) {
    addCrystalCluster(ctx, kit, 12.6, yWall, 13.5, '#48f8ff', '#ff54c4', 1.05, true)
    kit.addCrtMonitor({
      x: 14.2,
      z: 13.6,
      y: yWall + 0.02,
      rotY: -0.55,
      scale: 0.72,
      screenColor: '#ff54c4',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.65,
      screenMap: sonarTex,
    })
  }

  // --- Bone Road (`underglow3`, cell `2,0`): internal `##` stone pillars ---
  if (isU3 && isWall(def, 39, 1) && isWall(def, 40, 1)) {
    addCrystalCluster(ctx, kit, 39.8, yWall, 1.5, '#ffb84d', '#ff54c4', 0.82, true)
  }
  if (isU3 && isWall(def, 40, 5) && isWall(def, 41, 5)) {
    kit.addCassette({
      x: 40.8,
      z: 5.5,
      y: yWall + 0.02,
      rotY: 0,
      scale: 0.82,
      stance: 'upright',
      shellColor: '#2d2438',
      labelColor: '#f6ebd0',
      accentColor: '#ffb84d',
      spinSpeed: 1.6,
      sideLabel: 'B',
    })
  }

  // --- Per-room bioluminescent crystal clusters, vellum cave lanterns, sunken CRT sonars & echo-loggers ---
  for (let cy = 0; cy < gridRows; cy++) {
    for (let cx = 0; cx < gridCols; cx++) {
      if (!roomIsPlayable(def, cx, cy, cw, ch)) continue

      const ox = cx * cw
      const oz = cy * ch
      const isCore = isU3 && cy === 1 && cx >= 1
      const isBroadcast = isU2 && cy === 1
      const primary = isCore ? '#ffd262' : isBroadcast ? '#ff54c4' : (cx + cy) % 2 === 0 ? '#48f8ff' : '#ff54c4'
      const secondary = isCore ? '#48f8ff' : primary === '#48f8ff' ? '#ff54c4' : '#48f8ff'

      // North wall left/right bioluminescent crystal clusters + vellum cave lanterns (avoiding cols 7..8 doors!)
      if (isSolidWallSpan(def, ox + 2, ox + 4, oz)) {
        addCrystalCluster(ctx, kit, ox + 3.2, yWall, oz + 0.5, primary, secondary, isCore ? 1.05 : 0.88, true)
      }
      if (isSolidWallSpan(def, ox + 11, ox + 13, oz)) {
        addCrystalCluster(ctx, kit, ox + 12.6, yWall, oz + 0.5, secondary, primary, isCore ? 1.05 : 0.88, true)
      }

      // Sunken Delver CRT sonar scopes & cassette echo-loggers on north wall shoulders
      if (isSolidWallSpan(def, ox + 4, ox + 6, oz) && !(isU1 && cx === 0 && cy === 0)) {
        kit.addCrtMonitor({
          x: ox + 5.3,
          z: oz + 0.52,
          y: yWall + 0.02,
          rotY: 0.08,
          scale: isBroadcast || isCore ? 0.78 : 0.68,
          screenColor: primary,
          antenna: isBroadcast || isCore,
          paperFrame: true,
          lightRadius: 3.8,
          lightAlpha: 0.58,
          screenMap: sonarTex,
        })
      }
      if (isSolidWallSpan(def, ox + 9, ox + 11, oz) && !(isU1 && cx === 0 && cy === 0)) {
        kit.addCassette({
          x: ox + 10.4,
          z: oz + 0.52,
          y: yWall + 0.02,
          rotY: -0.1,
          scale: 0.8,
          stance: isBroadcast ? 'upright' : 'angled',
          shellColor: '#1d263b',
          labelColor: '#e6f6ff',
          accentColor: secondary,
          spinSpeed: isBroadcast ? -1.9 : 1.5,
          sideLabel: isBroadcast || isCore ? 'B' : 'A',
        })
      }

      // West & East wall vellum cave lanterns & crystal accents (skipping rows 5..6 doorways!)
      if (isSolidWallCol(def, ox, oz + 2, oz + 3)) {
        kit.addTissueLamp({
          x: ox + 0.52,
          z: oz + 2.6,
          y: yWall,
          height: 0.52,
          radius: 0.2,
          color: primary,
          pole: false,
          lightRadius: 3.6,
          lightAlpha: 0.54,
        })
      }
      if (isSolidWallCol(def, ox + cw - 1, oz + 2, oz + 3)) {
        kit.addTissueLamp({
          x: ox + cw - 0.52,
          z: oz + 2.6,
          y: yWall,
          height: 0.52,
          radius: 0.2,
          color: secondary,
          pole: false,
          lightRadius: 3.6,
          lightAlpha: 0.54,
        })
      }
      if (isSolidWallCol(def, ox, oz + 8, oz + 9)) {
        addCrystalCluster(ctx, kit, ox + 0.52, yWall, oz + 8.6, secondary, primary, 0.72, false)
      }
      if (isSolidWallCol(def, ox + cw - 1, oz + 8, oz + 9)) {
        addCrystalCluster(ctx, kit, ox + cw - 0.52, yWall, oz + 8.6, primary, secondary, 0.72, false)
      }

      // Overhead catenary magnetic tape ribbons threading across key rooms (`y >= 1.82`)
      if (isBroadcast || isCore || (isU1 && cx === 1 && cy === 0) || (isU2 && cx === 1 && cy === 0)) {
        kit.addTapeRibbon({ x0: ox + 0.65, y0: 2.08, z0: oz + 2.6, x1: ox + 5.3, y1: 2.15, z1: oz + 0.6, sag: 0.2, width: 0.05 })
        kit.addTapeRibbon({ x0: ox + 10.4, y0: 2.15, z0: oz + 0.6, x1: ox + 15.35, y1: 2.08, z1: oz + 2.6, sag: 0.2, width: 0.05 })
      }
      if (isCore && cx === 1) {
        // Floating golden-cyan backlit origami prism watching over THE SUN BELOW
        addFloatingSonarPrism(ctx, ox + 8.0, yWall + 0.85, oz + 0.55, '#ffd262', 0.28)
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Module export
// ---------------------------------------------------------------------------

export const wildLabsZone: ZonePropModule = {
  id: 'wild-labs',

  matches(mapId: string, def: MapDef): boolean {
    if (def.kind === 'side') return false
    return WILD_LABS_IDS.has(mapId) || mapId.startsWith('underglow')
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    const id = ctx.mapId
    if (id === 'wildwood') {
      buildWildwood(ctx, kit)
    } else if (id === 'mossa') {
      buildMossa(ctx, kit)
    } else if (id === 'lab1' || id === 'lab1b' || id === 'deep1' || id === 'deep2') {
      buildWildwoodLab(ctx, kit)
    } else if (id === 'lumenby') {
      buildLumenby(ctx, kit)
    } else if (id === 'unionhall') {
      buildUnionHall(ctx, kit)
    } else if (id.startsWith('underglow')) {
      buildUnderglow(ctx, kit)
    }
  },
}
