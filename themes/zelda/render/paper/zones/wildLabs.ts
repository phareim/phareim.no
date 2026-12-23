/**
 * Paper × Neon-CRT × Analog Cassette (`kassett-bånd`) 3D set-piece module for
 * Mossa's Cottage and the two two-floor Wildwood Labs (`lab1`,
 * `lab1b`, `deep1`, `deep2`).
 *
 * All static props flow through `ZoneKit` into 16×16 frustum-culled chunk
 * meshes. Dynamic accents (swaying moss charm, lab tape-level bar) are pre-built once in `build()` with
 * zero per-frame allocations and tracked via `ctx.trackDisposable(...)`.
 *
 * Every placement is strictly anchored on solid wall tops (`#`)
 * or high overhead (`y >= 1.65`) so zero
 * walkable paths, doors, hook posts, push blocks, switches, or boss arenas
 * are obstructed.
 */
import { furnishMossa } from './mossaHome'
import * as THREE from 'three'
import type { MapDef } from '../../../types'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const WILD_LABS_IDS = new Set([
  'mossa',
  'lab1',
  'lab1b',
  'deep1',
  'deep2',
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
// Module export
// ---------------------------------------------------------------------------

export const wildLabsZone: ZonePropModule = {
  id: 'wild-labs',

  matches(mapId: string, def: MapDef): boolean {
    if (def.kind === 'side') return false
    return WILD_LABS_IDS.has(mapId)
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    const id = ctx.mapId
    if (id === 'mossa') {
      buildMossa(ctx, kit)
      furnishMossa(ctx)
    } else if (id === 'lab1' || id === 'lab1b' || id === 'deep1' || id === 'deep2') {
      buildWildwoodLab(ctx, kit)
    }
  },
}
