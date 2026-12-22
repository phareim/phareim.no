/**
 * Paper × Neon-CRT × Analog Cassette set-piece module for:
 *   - Rerun Estates (`rerun`, `bombshelter`)
 *   - Fogstage (`fogstage`, `understage`)
 *   - The Late Show top-down lobby (`showbooth`)
 *   - The Echo Barrow (`echobarrow`)
 *   - The Steamhouse (`steamhouse`, `steamsuite`)
 *   - The Lighthouse (`lighthouse0` .. `lighthouse3`)
 *   - The Examination (`examination`, `examtop`)
 *   - The Heap (`heap1`, `heap2`)
 *   - The Balance, Store Rooms & Paper-Clip Maximizer (`balance`, `supply`, `supplyroom`)
 *
 * Strictly skips `def.kind === 'side'` 2D side-scroller maps.
 * Every prop sits on verified non-walkable wall tops (`#`), solid scenery margins
 * (`F`, `T`, `H`, `~`, `e`), or high overhead (`y >= 1.85`) so zero doors, switches,
 * push blocks, hook posts, view-block corridors, or boss arenas are ever obstructed.
 */
import * as THREE from 'three'
import type { MapDef } from '../../../types'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const RERUN_DUNGEON_IDS = new Set([
  'rerun',
  'bombshelter',
  'fogstage',
  'understage',
  'showbooth',
  'echobarrow',
  'steamhouse',
  'steamsuite',
  'lighthouse0',
  'lighthouse1',
  'lighthouse2',
  'lighthouse3',
  'examination',
  'examtop',
  'heap1',
  'heap2',
  'balance',
  'supply',
  'supplyroom',
])

const ROOM_WALL_H_DUNGEON = 1.16
const ROOM_WALL_H_INTERIOR = 1.48

interface RoomInfo {
  rx: number
  ry: number
  ox: number
  oy: number
  cw: number
  ch: number
  name: string
}

function hash01(x: number, y: number, salt = 0): number {
  let h = (Math.floor(x * 19) * 374761393 + Math.floor(y * 23) * 668265263 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function tileAt(def: MapDef, col: number, row: number): string {
  if (row < 0 || row >= def.rows.length) return ''
  const line = def.rows[row]
  if (!line || col < 0 || col >= line.length) return ''
  return line[col] ?? ''
}

function isWallTile(def: MapDef, col: number, row: number): boolean {
  return tileAt(def, col, row) === '#'
}

function wallTopY(ctx: ZoneBuildContext): number {
  return ctx.kind === 'interior' ? ROOM_WALL_H_INTERIOR : ROOM_WALL_H_DUNGEON
}

/** True when a room cell is solid rock (`#` everywhere inside) and never visited. */
function isRockRoom(def: MapDef, ox: number, oy: number, cw: number, ch: number): boolean {
  for (let r = oy + 1; r < oy + ch - 1; r++) {
    for (let c = ox + 1; c < ox + cw - 1; c++) {
      if (tileAt(def, c, r) !== '#') return false
    }
  }
  return true
}

/** Iterate all non-rock camera rooms of a dungeon (or the single room of an interior/single-room map). */
function forEachActiveRoom(ctx: ZoneBuildContext, fn: (room: RoomInfo) => void): void {
  const cell = ctx.def.cell
  if (!cell) {
    fn({
      rx: 0,
      ry: 0,
      ox: 0,
      oy: 0,
      cw: ctx.cols,
      ch: ctx.rows,
      name: ctx.def.name,
    })
    return
  }
  const cw = cell.w
  const ch = cell.h
  const rxCount = Math.floor(ctx.cols / cw)
  const ryCount = Math.floor(ctx.rows / ch)
  for (let ry = 0; ry < ryCount; ry++) {
    for (let rx = 0; rx < rxCount; rx++) {
      const ox = rx * cw
      const oy = ry * ch
      if (isRockRoom(ctx.def, ox, oy, cw, ch)) continue
      const key = `${rx},${ry}`
      const name = ctx.def.cells?.[key]?.name ?? ctx.def.name
      fn({ rx, ry, ox, oy, cw, ch, name })
    }
  }
}

/**
 * Safely place a prop atop a verified `#` wall tile, strictly skipping the outer
 * south cutaway row and every room's south cutaway row (`cutawayH = 0.24`).
 */
function onWall(
  ctx: ZoneBuildContext,
  col: number,
  row: number,
  fn: (x: number, y: number, z: number) => void,
): boolean {
  if (!isWallTile(ctx.def, col, row)) return false
  if (row >= ctx.rows - 1) return false
  if (ctx.def.cell && row % ctx.def.cell.h === ctx.def.cell.h - 1) return false
  fn(col + 0.5, wallTopY(ctx), row + 0.5)
  return true
}

/** Place a prop only if `(col, row)` matches one of `allowed` raw map chars. */
function onTileChar(
  ctx: ZoneBuildContext,
  col: number,
  row: number,
  allowed: string,
  fn: (x: number, y: number, z: number, ch: string) => void,
): boolean {
  const ch = tileAt(ctx.def, col, row)
  if (!ch || !allowed.includes(ch)) return false
  const x = col + 0.5
  const z = row + 0.5
  const y = ch === '#' ? wallTopY(ctx) : ch === '~' ? -0.14 : ctx.groundY(x, z)
  fn(x, y, z, ch)
  return true
}

// ===========================================================================
// Bespoke Paper × CRT × Cassette Set-Piece Helpers (Zero Per-Frame Allocations)
// ===========================================================================

interface SharedDynamicFactory {
  addPolarityTotem(x: number, y: number, z: number, scale?: number, dim?: boolean): void
  addFresnelRotor(x: number, y: number, z: number, scale?: number, speed?: number): void
}

function createSharedDynamicFactory(ctx: ZoneBuildContext, kit: ZoneKit): SharedDynamicFactory {
  let squareGeom: THREE.BoxGeometry | null = null
  let diamondGeom: THREE.OctahedronGeometry | null = null
  let rotorGeom: THREE.CylinderGeometry | null = null

  function ensureTotemGeoms(): { sq: THREE.BoxGeometry; dia: THREE.OctahedronGeometry } {
    if (!squareGeom) {
      squareGeom = new THREE.BoxGeometry(0.28, 0.28, 0.06)
      ctx.trackDisposable(squareGeom)
    }
    if (!diamondGeom) {
      diamondGeom = new THREE.OctahedronGeometry(0.19, 0)
      ctx.trackDisposable(diamondGeom)
    }
    return { sq: squareGeom, dia: diamondGeom }
  }

  function ensureRotorGeom(): THREE.CylinderGeometry {
    if (!rotorGeom) {
      rotorGeom = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 6, 1, false)
      ctx.trackDisposable(rotorGeom)
    }
    return rotorGeom
  }

  return {
    /**
     * Animated Cassette Side A (Paper square) ↔ Side B (Neon-CRT diamond) polarity
     * flip-totem perched on a brass pin. Responds smoothly to `u.sideMix` & `u.degauss`.
     */
    addPolarityTotem(x, y, z, scale = 1, dim = false): void {
      const { sq, dia } = ensureTotemGeoms()
      // Static folded kraft plinth + brass pin merged into chunks
      kit.addBox(x - 0.14 * scale, y, z - 0.14 * scale, x + 0.14 * scale, y + 0.08 * scale, z + 0.14 * scale, '#c7b08b', 'kraft')
      kit.addBrassBrad(x, y + 0.08 * scale, z, 0.05 * scale)

      const pivot = new THREE.Group()
      const baseH = y + 0.34 * scale
      pivot.position.set(x, baseH, z)

      const paperMesh = new THREE.Mesh(sq, ctx.materials.paper)
      paperMesh.scale.setScalar(scale)
      paperMesh.castShadow = false
      paperMesh.receiveShadow = true

      const crtMesh = new THREE.Mesh(dia, ctx.materials.crtScreen)
      crtMesh.scale.setScalar(scale)
      crtMesh.castShadow = false

      pivot.add(paperMesh, crtMesh)
      ctx.addDynamic(pivot)

      const phase = hash01(x, z, 19) * Math.PI * 2
      ctx.addAnimator((u) => {
        const mix = u.sideMix
        const sA = Math.max(0.04, 1 - mix * 0.94) * scale
        const sB = Math.max(0.04, 0.06 + mix * 0.94) * scale
        paperMesh.scale.setScalar(sA)
        crtMesh.scale.setScalar(sB)
        if (!u.reduced) {
          pivot.position.y = baseH + Math.sin(u.stopTime * 2.1 + phase) * 0.045 * scale
          pivot.rotation.y = phase + u.stopTime * (0.65 + mix * 1.1) + u.degauss * 2.4
        } else {
          pivot.rotation.y = mix * Math.PI * 0.25
        }
      })

      ctx.addLight({
        x,
        y: z,
        r: dim ? 1.85 : 2.6 * Math.max(0.8, scale),
        color: '#46f0ff',
        a: dim ? 0.24 : 0.36,
        z: baseH,
        pulseAmp: 0.08,
        pulseHz: 1.8,
        phase,
        sideBBoost: 1.6,
      })
    },

    /** Slowly rotating origami Fresnel beacon core (Lighthouse). */
    addFresnelRotor(x, y, z, scale = 1, speed = 1.25): void {
      const geom = ensureRotorGeom()
      const mesh = new THREE.Mesh(geom, ctx.materials.tissue)
      mesh.position.set(x, y, z)
      mesh.scale.setScalar(scale)
      ctx.addDynamic(mesh)

      const phase = hash01(x, z, 53) * Math.PI * 2
      ctx.addAnimator((u) => {
        if (u.reduced) return
        mesh.rotation.y = phase + u.stopTime * speed
      })
    },
  }
}

/** Folded kraft utility pole with crossbar & brass insulators; returns top ribbon anchor. */
function addUtilityPole(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  height = 2.55,
  crossAlongZ = false,
): [number, number, number] {
  const r = 0.065
  // Kraft wooden pole + tape collar
  kit.addBox(x - r, y, z - r, x + r, y + height, z + r, '#7d5f44', 'kraft')
  kit.addBox(x - r * 1.45, y, z - r * 1.45, x + r * 1.45, y + 0.14, z + r * 1.45, '#594230', 'kraft')
  kit.addMaskingTape(x, y + 0.22, z + r + 0.01, 0.22, 0.06, 0.15, 0)

  // Crossbar + twin brass insulator brads
  const barY = y + height - 0.18
  const span = 0.34
  if (crossAlongZ) {
    kit.addBox(x - 0.05, barY, z - span, x + 0.05, barY + 0.08, z + span, '#9a7856', 'kraft')
    kit.addBrassBrad(x, barY + 0.08, z - span + 0.06, 0.04)
    kit.addBrassBrad(x, barY + 0.08, z + span - 0.06, 0.04)
  } else {
    kit.addBox(x - span, barY, z - 0.05, x + span, barY + 0.08, z + 0.05, '#9a7856', 'kraft')
    kit.addBrassBrad(x - span + 0.06, barY + 0.08, z, 0.04)
    kit.addBrassBrad(x + span - 0.06, barY + 0.08, z, 0.04)
  }
  return [x, barY + 0.09, z]
}

/** Pleated zig-zag origami shoji folding screen accent (Steamhouse). */
function addPleatedScreen(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  panels: number,
  panelW: number,
  height: number,
  alongZ: boolean,
  color: string,
): void {
  const totalSpan = panels * panelW * 0.86
  for (let i = 0; i < panels; i++) {
    const off = -totalSpan * 0.5 + (i + 0.5) * (totalSpan / panels)
    const zig = (i % 2 === 0 ? 1 : -1) * 0.44
    const px = alongZ ? x : x + off
    const pz = alongZ ? z + off : z
    const rotY = (alongZ ? Math.PI * 0.5 : 0) + zig
    kit.addFoldedCard(px, y, pz, panelW, height, 0.05, rotY, color, i === 0 || i === panels - 1)
    if (i < panels - 1) {
      const jx = alongZ ? x : x + off + (totalSpan / panels) * 0.5
      const jz = alongZ ? z + off + (totalSpan / panels) * 0.5 : z
      kit.addBrassBrad(jx, y + height + 0.015, jz, 0.032)
    }
  }
}

/** Ruled index-card / exam-paper folded monolith with red margin, blue rules, tape & brass brads. */
function addRuledIndexMonolith(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  scale = 1,
  alongZ = false,
  faceDir: 1 | -1 = 1,
): void {
  const w = 0.72 * scale
  const h = 0.92 * scale
  const d = 0.1 * scale
  const rotY = alongZ ? Math.PI * 0.5 : 0
  kit.addFoldedCard(x, y, z, w, h, d, rotY, '#f5eedc', true)

  // Red index header rule + 3 pale blue horizontal exam lines on the room-facing side
  const faceOff = d * 0.5 + 0.008
  if (!alongZ) {
    kit.addBox(x - w * 0.44, y + h * 0.74, z + faceOff, x + w * 0.44, y + h * 0.77, z + faceOff + 0.012, '#cf4d4d', 'paper')
    for (let i = 0; i < 3; i++) {
      const ly = y + h * (0.22 + i * 0.17)
      kit.addBox(x - w * 0.42, ly, z + faceOff, x + w * 0.42, ly + 0.018 * scale, z + faceOff + 0.01, '#79a8d8', 'paper')
    }
    kit.addBrassBrad(x - w * 0.34, y + h + 0.012, z, 0.036 * scale)
    kit.addBrassBrad(x + w * 0.34, y + h + 0.012, z, 0.036 * scale)
  } else {
    const fx = x + faceDir * faceOff
    const x0 = Math.min(fx, fx + faceDir * 0.012)
    const x1 = Math.max(fx, fx + faceDir * 0.012)
    kit.addBox(x0, y + h * 0.74, z - w * 0.44, x1, y + h * 0.77, z + w * 0.44, '#cf4d4d', 'paper')
    for (let i = 0; i < 3; i++) {
      const ly = y + h * (0.22 + i * 0.17)
      kit.addBox(x0, ly, z - w * 0.42, x1, ly + 0.018 * scale, z + w * 0.42, '#79a8d8', 'paper')
    }
    kit.addBrassBrad(x, y + h + 0.012, z, 0.036 * scale)
  }
}

/** Stacked crooked folded scrap-paper tower with masking tape & bent brass brads (The Heap). */
function addScrapPaperTower(kit: ZoneKit, x: number, y: number, z: number, seed: number): void {
  const colors = ['#cbb38d', '#ebe3cf', '#8c8696', '#d8c5a3', '#a6967a']
  let curY = y
  const tiers = 3 + Math.floor(hash01(x, z, seed) * 2)
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers
    const w = 0.68 - t * 0.24
    const h = 0.18 + hash01(x, z, seed + i * 7) * 0.1
    const d = 0.48 - t * 0.14
    const rotY = (hash01(x, z, seed + i * 13) - 0.5) * 0.85
    const col = colors[(Math.floor(x + z) + i) % colors.length]!
    kit.addFoldedCard(x, curY, z, w, h, d, rotY, col, i === tiers - 1)
    curY += h - 0.01
  }
  kit.addBrassBrad(x + 0.06, curY + 0.015, z - 0.04, 0.042)
  kit.addBrassBrad(x - 0.08, curY + 0.015, z + 0.05, 0.036)
}

/** Bent-brass trombone paperclip sculpture on a folded white-rag plinth (Heap & Maximizer). */
function addPaperClipSculpture(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  scale = 1,
  alongZ = false,
): void {
  // White-rag folded pedestal + masking tape
  kit.addBox(x - 0.24 * scale, y, z - 0.2 * scale, x + 0.24 * scale, y + 0.12 * scale, z + 0.2 * scale, '#f4efe2', 'paper')
  kit.addBrassBrad(x - 0.16 * scale, y + 0.12 * scale, z + 0.12 * scale, 0.03 * scale)
  kit.addBrassBrad(x + 0.16 * scale, y + 0.12 * scale, z + 0.12 * scale, 0.03 * scale)

  const t = 0.045 * scale
  const bY = y + 0.12 * scale
  const colOuter = '#e4b84e'
  const colInner = '#cfa03a'

  if (!alongZ) {
    // Classic paperclip U-loops standing in the XY plane
    // Outer left leg, top arch, outer right leg
    kit.addBox(x - 0.2 * scale, bY, z - t, x - 0.2 * scale + t, bY + 1.02 * scale, z + t, colOuter, 'brass')
    kit.addBox(x - 0.2 * scale, bY + 0.98 * scale, z - t, x + 0.2 * scale, bY + 1.05 * scale, z + t, colOuter, 'brass')
    kit.addBox(x + 0.2 * scale - t, bY + 0.14 * scale, z - t, x + 0.2 * scale, bY + 1.02 * scale, z + t, colOuter, 'brass')
    // Bottom inner bend + rising inner leg + inner top hook
    kit.addBox(x - 0.11 * scale, bY + 0.1 * scale, z - t, x + 0.2 * scale, bY + 0.17 * scale, z + t, colInner, 'brass')
    kit.addBox(x - 0.11 * scale, bY + 0.14 * scale, z - t, x - 0.11 * scale + t, bY + 0.8 * scale, z + t, colInner, 'brass')
    kit.addBox(x - 0.11 * scale, bY + 0.76 * scale, z - t, x + 0.09 * scale, bY + 0.82 * scale, z + t, colInner, 'brass')
    kit.addBox(x + 0.09 * scale - t, bY + 0.34 * scale, z - t, x + 0.09 * scale, bY + 0.8 * scale, z + t, colInner, 'brass')
  } else {
    // Standing in the ZY plane along east/west walls
    kit.addBox(x - t, bY, z - 0.2 * scale, x + t, bY + 1.02 * scale, z - 0.2 * scale + t, colOuter, 'brass')
    kit.addBox(x - t, bY + 0.98 * scale, z - 0.2 * scale, x + t, bY + 1.05 * scale, z + 0.2 * scale, colOuter, 'brass')
    kit.addBox(x - t, bY + 0.14 * scale, z + 0.2 * scale - t, x + t, bY + 1.02 * scale, z + 0.2 * scale, colOuter, 'brass')
    kit.addBox(x - t, bY + 0.1 * scale, z - 0.11 * scale, x + t, bY + 0.17 * scale, z + 0.2 * scale, colInner, 'brass')
    kit.addBox(x - t, bY + 0.14 * scale, z - 0.11 * scale, x + t, bY + 0.8 * scale, z - 0.11 * scale + t, colInner, 'brass')
    kit.addBox(x - t, bY + 0.76 * scale, z - 0.11 * scale, x + t, bY + 0.82 * scale, z + 0.09 * scale, colInner, 'brass')
    kit.addBox(x - t, bY + 0.34 * scale, z + 0.09 * scale - t, x + t, bY + 0.8 * scale, z + 0.09 * scale, colInner, 'brass')
  }
}

/** Add a rabbit-ear CRT TV perched on a folded-cardboard stoop box. */
function addStoopCrtTv(
  kit: ZoneKit,
  x: number,
  y: number,
  z: number,
  rotY: number,
  screenColor: string,
  scale = 0.76,
): void {
  const stoopH = 0.22
  kit.addFoldedCard(x, y, z, 0.68 * scale + 0.14, stoopH, 0.56 * scale + 0.1, rotY, '#cbb58d', true)
  kit.addCrtMonitor({
    x,
    y: y + stoopH,
    z,
    rotY,
    scale,
    screenColor,
    bezelColor: '#2d2642',
    antenna: true,
    paperFrame: true,
    lightRadius: 2.8,
    lightAlpha: 0.42,
  })
}

// ===========================================================================
// 1. RERUN ESTATES & BOMB SHELTER (`rerun`, `bombshelter`)
// ===========================================================================

function buildRerunEstates(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  // --- A. THE AVENUE: folded-cardboard stoop CRT TVs + overhead magnetic tape powerlines ---
  const aveNorthTvCols = [10, 18, 26, 34]
  const aveNorthColors = ['#3ef0ff', '#58b8ff', '#4effd2', '#70d8ff']
  for (let i = 0; i < aveNorthTvCols.length; i++) {
    const col = aveNorthTvCols[i]!
    onTileChar(ctx, col, 4, 'F', (x, y, z) => {
      addStoopCrtTv(kit, x, y, z + 0.14, 0, aveNorthColors[i]!, 0.72)
    })
  }

  const aveSouthTvCols = [10, 26, 34]
  const aveSouthColors = ['#58d0ff', '#ff70c8', '#3ef0ff']
  for (let i = 0; i < aveSouthTvCols.length; i++) {
    const col = aveSouthTvCols[i]!
    onTileChar(ctx, col, 7, 'F', (x, y, z) => {
      addStoopCrtTv(kit, x, y, z - 0.14, Math.PI, aveSouthColors[i]!, 0.72)
    })
  }

  // Avenue utility poles on solid T/F border tiles with dual catenary ferric tape powerlines
  const avePoles: Array<[number, number, number]> = []
  const avePoleSpecs: Array<[number, number, string]> = [
    [0, 4, 'T'],
    [12, 4, 'F'],
    [20, 4, 'F'],
    [28, 4, 'F'],
    [36, 4, 'F'],
  ]
  for (const [c, r, allow] of avePoleSpecs) {
    onTileChar(ctx, c, r, allow, (x, y, z) => {
      avePoles.push(addUtilityPole(kit, x, y, z, 2.55, true))
    })
  }
  for (let i = 0; i + 1 < avePoles.length; i++) {
    const a = avePoles[i]!
    const b = avePoles[i + 1]!
    kit.addTapeRibbon({ x0: a[0], y0: a[1], z0: a[2] - 0.24, x1: b[0], y1: b[1], z1: b[2] - 0.24, sag: 0.36, width: 0.048, segments: 12, twist: 1.1 })
    kit.addTapeRibbon({ x0: a[0], y0: a[1] - 0.04, z0: a[2] + 0.24, x1: b[0], y1: b[1] - 0.04, z1: b[2] + 0.24, sag: 0.44, width: 0.042, segments: 12, twist: -0.9 })
  }

  // --- B. THE CUL-DE-SAC: Twin giant tilted C-90 & VHS monuments flanking the Stillsand dune mouth ---
  onTileChar(ctx, 44, 0, 'T', (x, y, z) => {
    kit.addCassette({
      x: x + 0.2,
      y: y - 0.08,
      z: z + 0.45,
      rotY: 0.22,
      scale: 1.55,
      stance: 'angled',
      shellColor: '#251e3a',
      labelColor: '#f6eed9',
      accentColor: '#ff46a2',
      spinSpeed: 1.4,
      sideLabel: 'A',
    })
  })
  onTileChar(ctx, 50, 0, 'T', (x, y, z) => {
    kit.addCassette({
      x: x - 0.1,
      y: y - 0.08,
      z: z + 0.45,
      rotY: -0.24,
      scale: 1.55,
      stance: 'angled',
      shellColor: '#1d273c',
      labelColor: '#e8f4fa',
      accentColor: '#3ef0ff',
      spinSpeed: -1.6,
      sideLabel: 'B',
    })
  })

  // Cul-de-sac rooftop/border era CRTs & C-90 tape relay pole
  onTileChar(ctx, 40, 0, 'T', (x, y, z) => {
    kit.addCrtMonitor({ x, y, z: z + 0.35, rotY: 0.15, scale: 0.85, screenColor: '#ffbe66', bezelColor: '#4e3c2c', antenna: true })
  })
  onTileChar(ctx, 55, 0, 'T', (x, y, z) => {
    kit.addCrtMonitor({ x, y, z: z + 0.35, rotY: -0.2, scale: 0.85, screenColor: '#56f5ff', bezelColor: '#1f2b3c', antenna: true })
  })

  // --- C. RALF'S TV VAN & YARD SALE: Mended CRT TV row + Ralf's house mast + tape lines ---
  const ralfFenceCols = [25, 29, 33]
  const ralfColors = ['#3ef0ff', '#ff64be', '#74ff9e']
  for (let i = 0; i < ralfFenceCols.length; i++) {
    onTileChar(ctx, ralfFenceCols[i]!, 21, 'F', (x, y, z) => {
      addStoopCrtTv(kit, x, y, z - 0.12, Math.PI, ralfColors[i]!, 0.78)
    })
  }

  let ralfPoleTop: [number, number, number] | null = null
  onTileChar(ctx, 35, 21, 'F', (x, y, z) => {
    ralfPoleTop = addUtilityPole(kit, x, y, z, 2.75, false)
    kit.addCassette({
      x: x - 0.9,
      y: y + 0.05,
      z: z - 0.15,
      rotY: Math.PI,
      scale: 0.95,
      stance: 'upright',
      shellColor: '#262138',
      accentColor: '#ff4fa8',
      spinSpeed: 2.2,
      sideLabel: 'A',
    })
  })

  // --- D. THE PHONE BOOTH & DRIVE-IN FENCE POWERLINES ---
  const driveFencePoles: Array<[number, number, number]> = []
  for (const r of [4, 11, 18]) {
    onTileChar(ctx, 59, r, 'F', (x, y, z) => {
      driveFencePoles.push(addUtilityPole(kit, x, y, z, 2.65, false))
    })
  }
  for (let i = 0; i + 1 < driveFencePoles.length; i++) {
    const a = driveFencePoles[i]!
    const b = driveFencePoles[i + 1]!
    kit.addTapeRibbon({ x0: a[0], y0: a[1], z0: a[2], x1: b[0], y1: b[1], z1: b[2], sag: 0.42, width: 0.048, segments: 12, twist: 1.0 })
  }
  // Connect Avenue last pole -> 1958 house roof ridge -> 2086 house roof ridge -> Drive-in north pole
  if (avePoles.length > 0 && driveFencePoles.length > 0) {
    const aveEnd = avePoles[avePoles.length - 1]!
    const dfTop = driveFencePoles[0]!
    kit.addTapeRibbon({ x0: aveEnd[0], y0: aveEnd[1], z0: aveEnd[2], x1: 42.5, y1: 2.38, z1: 2.5, sag: 0.24, width: 0.044, segments: 10, twist: 0.8 })
    kit.addTapeRibbon({ x0: 42.5, y0: 2.38, z0: 2.5, x1: 53.5, y1: 2.38, z1: 2.5, sag: 0.3, width: 0.044, segments: 10, twist: -0.8 })
    kit.addTapeRibbon({ x0: 53.5, y0: 2.38, z0: 2.5, x1: dfTop[0], y1: dfTop[1], z1: dfTop[2], sag: 0.24, width: 0.044, segments: 10, twist: 0.8 })
  }

  // Bomb Shelter solid rock cap `###` at (46..48, 24) with relay pole for Ralf -> Phone Booth line
  let shelterPoleTop: [number, number, number] | null = null
  onWall(ctx, 47, 24, (x, y, z) => {
    shelterPoleTop = addUtilityPole(kit, x, y, z, 1.48, false)
    kit.addCassette({
      x: x - 0.65,
      y,
      z,
      rotY: 0,
      scale: 0.64,
      stance: 'angled',
      shellColor: '#363b2e',
      accentColor: '#88ff70',
      spinSpeed: 1.1,
      sideLabel: 'A',
    })
    kit.addCrtMonitor({
      x: x + 0.65,
      y,
      z,
      rotY: 0,
      scale: 0.6,
      screenColor: '#6eff82',
      bezelColor: '#2c3329',
      antenna: true,
      lightRadius: 2.2,
      lightAlpha: 0.34,
    })
  })

  // Iconic Origami / CRT Phone Booth on solid sign tile `e` (58, 24)
  onTileChar(ctx, 58, 24, 'e', (x, y, z) => {
    kit.addOrigamiMonument({
      x,
      y,
      z,
      rotY: 0,
      scale: 1.08,
      kind: 'booth',
      color: '#2e6a8c',
      accentColor: '#f7f0db',
      glowColor: '#66f2ff',
    })
    kit.addCrtMonitor({
      x,
      y: y + 1.85,
      z,
      rotY: -0.25,
      scale: 0.56,
      screenColor: '#66f2ff',
      bezelColor: '#1d2f44',
      antenna: true,
      lightRadius: 3.2,
      lightAlpha: 0.48,
    })
    const boothTopY = y + 2.45
    // Overhead magnetic cassette-tape powerlines feeding directly into the Phone Booth!
    const lastFencePole = driveFencePoles[driveFencePoles.length - 1]
    if (lastFencePole) {
      kit.addTapeRibbon({
        x0: lastFencePole[0],
        y0: lastFencePole[1],
        z0: lastFencePole[2],
        x1: x,
        y1: boothTopY,
        z1: z,
        sag: 0.32,
        width: 0.05,
        segments: 12,
        twist: 1.2,
      })
    }
    if (ralfPoleTop && shelterPoleTop) {
      const rp: [number, number, number] = ralfPoleTop
      const sp: [number, number, number] = shelterPoleTop
      kit.addTapeRibbon({
        x0: rp[0],
        y0: rp[1],
        z0: rp[2],
        x1: sp[0],
        y1: sp[1],
        z1: sp[2],
        sag: 0.34,
        width: 0.046,
        segments: 12,
        twist: 0.9,
      })
      kit.addTapeRibbon({
        x0: sp[0],
        y0: sp[1],
        z0: sp[2],
        x1: x,
        y1: boothTopY,
        z1: z,
        sag: 0.32,
        width: 0.046,
        segments: 12,
        twist: -1.0,
      })
    }
  })

  // --- E. THE DRIVE-IN: Giant Paper × CRT Cinema Screen on east `T` border + giant C-90 monuments ---
  onTileChar(ctx, 79, 10, 'T', (x, y, z) => {
    // Perched on the solid `T` tree border (x >= 79.05), facing WEST toward the wagons,
    // leaving door `g` (76,10) and chest `3` (78,10) 100% unobstructed!
    const sx = x + 0.05
    // Corrugated kraft timber stilts & folded cardstock cinema backing frame
    kit.addBox(sx - 0.14, y, z - 2.35, sx + 0.18, y + 3.25, z - 2.05, '#7c5d42', 'kraft')
    kit.addBox(sx - 0.14, y, z + 2.05, sx + 0.18, y + 3.25, z + 2.35, '#7c5d42', 'kraft')
    kit.addFoldedCard(sx + 0.05, y + 0.85, z, 4.7, 2.55, 0.22, -Math.PI * 0.5, '#2b2244', true)
    // Giant glowing CRT cinema marquee screens facing west (-X)
    kit.addCrtMonitor({
      x: sx - 0.08,
      y: y + 0.95,
      z: z - 1.15,
      rotY: -Math.PI * 0.5,
      scale: 1.65,
      screenColor: '#60e6ff',
      bezelColor: '#231d38',
      paperFrame: true,
      lightRadius: 4.5,
      lightAlpha: 0.55,
    })
    kit.addCrtMonitor({
      x: sx - 0.08,
      y: y + 0.95,
      z: z + 1.15,
      rotY: -Math.PI * 0.5,
      scale: 1.65,
      screenColor: '#ff78d4',
      bezelColor: '#231d38',
      paperFrame: true,
      lightRadius: 4.5,
      lightAlpha: 0.55,
    })
    // Overhead marquee lights + tape cables linking back to the fence pole
    kit.addTissueLamp({ x: sx - 0.15, y: y + 3.1, z: z - 2.1, height: 0.55, radius: 0.2, color: '#ff96d2', pole: false, lightRadius: 3.0, lightAlpha: 0.45 })
    kit.addTissueLamp({ x: sx - 0.15, y: y + 3.1, z: z + 2.1, height: 0.55, radius: 0.2, color: '#64f0ff', pole: false, lightRadius: 3.0, lightAlpha: 0.45 })
    if (driveFencePoles[1]) {
      const df = driveFencePoles[1]
      kit.addTapeRibbon({ x0: df[0], y0: df[1], z0: df[2], x1: sx, y1: y + 3.2, z1: z - 2.1, sag: 0.45, width: 0.052, segments: 14, twist: 1.3 })
    }
  })

  // Giant half-buried C-90 & VHS Drive-In monuments along the north `T` border
  onTileChar(ctx, 66, 1, 'T', (x, y, z) => {
    kit.addCassette({
      x,
      y: y - 0.12,
      z: z + 0.2,
      rotY: 0.18,
      scale: 1.65,
      stance: 'angled',
      shellColor: '#241c38',
      labelColor: '#f6eedc',
      accentColor: '#ff5eb8',
      spinSpeed: 1.5,
      sideLabel: 'A',
    })
  })
  onTileChar(ctx, 74, 1, 'T', (x, y, z) => {
    kit.addCassette({
      x,
      y: y - 0.12,
      z: z + 0.2,
      rotY: -0.22,
      scale: 1.65,
      stance: 'angled',
      shellColor: '#1b263c',
      labelColor: '#eaf6fc',
      accentColor: '#44f0ff',
      spinSpeed: -1.7,
      sideLabel: 'B',
    })
  })

  // --- F. THE MARINA: Coastal CRT beacons on `#` sea wall + half-buried C-90 cassettes in `~` ocean ---
  const marinaWallCols = [10, 26, 48, 64]
  const marinaWallPoles: Array<[number, number, number]> = []
  for (let i = 0; i < marinaWallCols.length; i++) {
    onWall(ctx, marinaWallCols[i]!, 29, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: 0,
        scale: 0.72,
        screenColor: i % 2 === 0 ? '#48f0ff' : '#ff82d0',
        bezelColor: '#24223a',
        antenna: true,
        lightRadius: 2.8,
        lightAlpha: 0.38,
      })
      marinaWallPoles.push([x, y + 1.05, z])
    })
  }
  for (let i = 0; i + 1 < marinaWallPoles.length; i++) {
    const a = marinaWallPoles[i]!
    const b = marinaWallPoles[i + 1]!
    if (b[0] - a[0] <= 24) {
      kit.addTapeRibbon({ x0: a[0], y0: a[1] + 1.15, z0: a[2], x1: b[0], y1: b[1] + 1.15, z1: b[2], sag: 0.36, width: 0.045, segments: 12, twist: 0.9 })
    }
  }

  // Giant half-buried analog C-90 cassettes emerging from the ocean waves (`~`)
  const seaCassetteCols: Array<[number, number, 'A' | 'B', number]> = [
    [16, 36, 'A', 0.28],
    [32, 36, 'B', -0.2],
    [52, 36, 'A', 0.16],
  ]
  for (const [c, r, side, rotY] of seaCassetteCols) {
    onTileChar(ctx, c, r, '~', (x, y, z) => {
      kit.addCassette({
        x,
        y: y - 0.18,
        z,
        rotY,
        scale: 1.75,
        stance: 'angled',
        shellColor: side === 'A' ? '#251e3a' : '#1b2b44',
        accentColor: side === 'A' ? '#ff4ba6' : '#3eeeff',
        spinSpeed: side === 'A' ? 1.2 : -1.4,
        sideLabel: side,
      })
      dyn.addPolarityTotem(x + 1.25, y + 0.15, z - 0.25, 0.95)
    })
  }
}

function buildBombShelter(ctx: ZoneBuildContext, kit: ZoneKit): void {
  // North wall (row 0, interior fullH = 1.48): Civil-defense CRT fallout terminal + drill C-90 deck + bunker lamp
  onWall(ctx, 4, 0, (x, y, z) => {
    kit.addCrtMonitor({
      x,
      y,
      z,
      rotY: 0.12,
      scale: 0.78,
      screenColor: '#58ff7c',
      bezelColor: '#2d3428',
      antenna: true,
      lightRadius: 2.5,
      lightAlpha: 0.36,
    })
  })
  onWall(ctx, 8, 0, (x, y, z) => {
    kit.addCassette({
      x,
      y,
      z,
      rotY: 0,
      scale: 0.9,
      stance: 'upright',
      shellColor: '#31382c',
      labelColor: '#efe7cf',
      accentColor: '#7cff66',
      spinSpeed: 1.0,
      sideLabel: 'A',
    })
  })
  onWall(ctx, 12, 0, (x, y, z) => {
    kit.addTissueLamp({ x, y, z, height: 0.72, radius: 0.2, color: '#ffbe66', pole: false, lightRadius: 2.6, lightAlpha: 0.42 })
  })
  // West & east wall ration-card monoliths
  for (const r of [3, 6]) {
    onWall(ctx, 0, r, (x, y, z) => kit.addFoldedCard(x, y, z, 0.75, 0.52, 0.1, Math.PI * 0.5, '#cbb68e', true))
    onWall(ctx, 15, r, (x, y, z) => kit.addFoldedCard(x, y, z, 0.75, 0.52, 0.1, -Math.PI * 0.5, '#cbb68e', true))
  }
  // High overhead bunker antenna tape wire (y >= 2.2)
  kit.addTapeRibbon({ x0: 4.5, y0: 2.35, z0: 0.5, x1: 12.5, y1: 2.35, z1: 0.5, sag: 0.25, width: 0.04, segments: 10, twist: 0.8 })
}

// ===========================================================================
// 2. FOGSTAGE & UNDER THE STAGE (`fogstage`, `understage`)
// ===========================================================================

function buildFogstage(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  // --- A. TICKET HILL ENTRANCE: Cut-paper theatrical proscenium arch straddling east road (z = 20) ---
  let archNorth: [number, number, number] | null = null
  let archSouth: [number, number, number] | null = null
  onWall(ctx, 82, 17, (x, y, z) => {
    kit.addOrigamiMonument({ x, y, z, rotY: -Math.PI * 0.5, scale: 0.95, kind: 'spire', color: '#8f305a', accentColor: '#f7f0db', glowColor: '#ff7ec4' })
    kit.addFoldedCard(x, y, z + 0.28, 0.95, 1.35, 0.14, 0, '#6a2648', true)
    kit.addBrassBrad(x, y + 1.38, z + 0.28, 0.05)
    archNorth = [x, y + 1.45, z + 0.2]
  })
  onWall(ctx, 82, 23, (x, y, z) => {
    kit.addOrigamiMonument({ x, y, z, rotY: -Math.PI * 0.5, scale: 0.95, kind: 'spire', color: '#8f305a', accentColor: '#f7f0db', glowColor: '#ff7ec4' })
    kit.addFoldedCard(x, y, z - 0.28, 0.95, 1.35, 0.14, Math.PI, '#6a2648', true)
    kit.addBrassBrad(x, y + 1.38, z - 0.28, 0.05)
    archSouth = [x, y + 1.45, z - 0.2]
  })
  if (archNorth && archSouth) {
    // High overhead folded theatrical proscenium lintel + draped magnetic tape curtain swags (y >= 2.25)
    const an: [number, number, number] = archNorth
    const as: [number, number, number] = archSouth
    kit.addBox(an[0] - 0.18, an[1], an[2], an[0] + 0.18, an[1] + 0.28, as[2], '#5e2242', 'paper')
    kit.addBox(an[0] - 0.21, an[1] + 0.26, an[2] - 0.06, an[0] + 0.21, an[1] + 0.34, as[2] + 0.06, '#f7f0db', 'paper')
    kit.addTapeRibbon({ x0: an[0], y0: an[1], z0: an[2], x1: as[0], y1: as[1], z1: as[2], sag: 0.38, width: 0.065, segments: 12, twist: 1.2 })
    kit.addTapeRibbon({ x0: an[0] - 0.14, y0: an[1] + 0.1, z0: an[2], x1: as[0] - 0.14, y1: as[1] + 0.1, z1: as[2], sag: 0.5, width: 0.05, segments: 12, twist: -1.1 })
  }

  // --- B. TICKET HILL `◇◇` VIEW-BLOCK GAP (rows 14..15, cols 79..82) ---
  onWall(ctx, 79, 14, (x, y, z) => {
    kit.addCrtMonitor({
      x,
      y,
      z,
      rotY: 0.28,
      scale: 0.72,
      screenColor: '#ff70cc',
      bezelColor: '#2c1f3a',
      antenna: true,
      lightRadius: 2.6,
      lightAlpha: 0.42,
    })
  })
  onWall(ctx, 82, 14, (x, y, z) => {
    dyn.addPolarityTotem(x, y, z, 1.05)
    kit.addTapeRibbon({ x0: 79.5, y0: y + 0.95, z0: z, x1: x, y1: y + 0.95, z1: z, sag: 0.22, width: 0.048, segments: 8, twist: 0.9 })
  })

  // Ticket Hill north cliff backstage cue deck
  onWall(ctx, 70, 11, (x, y, z) => {
    kit.addCassette({
      x,
      y,
      z,
      rotY: 0,
      scale: 1.05,
      stance: 'upright',
      shellColor: '#361f3b',
      labelColor: '#f7efdc',
      accentColor: '#ff78c6',
      spinSpeed: 1.6,
      sideLabel: 'A',
    })
    kit.addTissueLamp({ x: x + 1.3, y, z, height: 0.95, radius: 0.22, color: '#ff90c8', pole: true, lightRadius: 3.0, lightAlpha: 0.44 })
  })

  // --- C. BIRGER'S BUCKET STAGE: Theatrical flats + director CRT + cue-cassette + tape swags ---
  onWall(ctx, 45, 11, (x, y, z) => {
    kit.addCrtMonitor({
      x,
      y,
      z,
      rotY: 0.18,
      scale: 0.92,
      screenColor: '#ff7cd2',
      bezelColor: '#2a1f3c',
      antenna: true,
      lightRadius: 3.2,
      lightAlpha: 0.46,
    })
  })
  onWall(ctx, 47, 11, (x, y, z) => {
    kit.addCassette({
      x,
      y,
      z,
      rotY: 0,
      scale: 1.25,
      stance: 'upright',
      shellColor: '#2c1e3e',
      labelColor: '#f7efda',
      accentColor: '#ff5eb8',
      spinSpeed: 1.9,
      sideLabel: 'A',
    })
  })
  onWall(ctx, 43, 11, (x, y, z) => {
    kit.addTissueLamp({ x, y, z, height: 1.05, radius: 0.24, color: '#ffb870', pole: true, lightRadius: 3.0, lightAlpha: 0.44 })
  })

  // Dress EVERY painted flat pair `FF` in Fogstage (including Birger's 3 stage flats on row 14 & The Flats)
  const flatPalette = ['#8c4b6e', '#506c8e', '#7c5d8a', '#985c52']
  let flatIdx = 0
  for (let r = 12; r < ctx.rows - 2; r++) {
    for (let c = 1; c < ctx.cols - 2; c++) {
      if (tileAt(ctx.def, c, r) === 'F' && tileAt(ctx.def, c + 1, r) === 'F' && tileAt(ctx.def, c - 1, r) !== 'F') {
        const fx = c + 1.0
        const fz = r + 0.34
        const fy = ctx.groundY(fx, fz)
        const col = flatPalette[flatIdx++ % flatPalette.length]!
        // Tall folded cardstock theatrical wing behind the 8-bit cutout + rear kraft brace + masking tape & brads
        kit.addFoldedCard(fx, fy, fz, 1.82, 1.48, 0.1, 0, col, true)
        kit.addBox(fx - 0.72, fy, fz - 0.26, fx - 0.62, fy + 1.05, fz - 0.04, '#8c6d4d', 'kraft')
        kit.addBox(fx + 0.62, fy, fz - 0.26, fx + 0.72, fy + 1.05, fz - 0.04, '#8c6d4d', 'kraft')
        kit.addBrassBrad(fx - 0.78, fy + 1.42, fz + 0.06, 0.038)
        kit.addBrassBrad(fx + 0.78, fy + 1.42, fz + 0.06, 0.038)
      }
    }
  }
  // Dramatic overhead magnetic cassette-tape rigging swags across Birger's Bucket stage (y >= 2.35)
  kit.addTapeRibbon({ x0: 45.5, y0: 2.65, z0: 11.5, x1: 46.0, y1: 2.35, z1: 14.35, sag: 0.22, width: 0.05, segments: 10, twist: 0.9 })
  kit.addTapeRibbon({ x0: 47.5, y0: 2.75, z0: 11.5, x1: 52.0, y1: 2.35, z1: 14.35, sag: 0.26, width: 0.05, segments: 10, twist: -0.9 })
  kit.addTapeRibbon({ x0: 46.0, y0: 2.35, z0: 14.35, x1: 52.0, y1: 2.35, z1: 14.35, sag: 0.3, width: 0.055, segments: 12, twist: 1.3 })

  // --- D. THE RAINCHECK'S MAST: Amphitheater cliff beacons, director CRT & mooring tape lines ---
  const mastAnchors: Array<[number, number, number]> = []
  onWall(ctx, 11, 12, (x, y, z) => {
    kit.addOrigamiMonument({ x, y, z, rotY: 0.2, scale: 0.9, kind: 'beacon', color: '#6b3b6e', accentColor: '#f7f0db', glowColor: '#ff96d8' })
    mastAnchors.push([x, y + 1.8, z])
  })
  onWall(ctx, 19, 12, (x, y, z) => {
    kit.addCassette({ x, y, z, rotY: -0.2, scale: 1.25, stance: 'upright', shellColor: '#2a1e3c', accentColor: '#66f2ff', spinSpeed: -1.7, sideLabel: 'B' })
    mastAnchors.push([x, y + 1.5, z])
  })
  onWall(ctx, 5, 18, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: Math.PI * 0.42, scale: 0.85, screenColor: '#68f2ff', bezelColor: '#291e3a', antenna: true, lightRadius: 3.0, lightAlpha: 0.42 })
    mastAnchors.push([x, y + 1.35, z])
  })
  onWall(ctx, 23, 18, (x, y, z) => {
    kit.addOrigamiMonument({ x, y, z, rotY: -0.4, scale: 0.88, kind: 'beacon', color: '#6b3b6e', accentColor: '#f7f0db', glowColor: '#66f2ff' })
    mastAnchors.push([x, y + 1.8, z])
  })
  if (mastAnchors.length >= 2) {
    const a = mastAnchors[0]!
    const b = mastAnchors[1]!
    kit.addTapeRibbon({ x0: a[0], y0: a[1], z0: a[2], x1: b[0], y1: b[1], z1: b[2], sag: 0.42, width: 0.05, segments: 12, twist: 1.1 })
  }
  if (mastAnchors.length >= 4) {
    const c = mastAnchors[2]!
    const d = mastAnchors[3]!
    kit.addTapeRibbon({ x0: c[0], y0: c[1] + 0.55, z0: c[2], x1: d[0], y1: d[1] + 0.25, z1: d[2], sag: 0.55, width: 0.048, segments: 14, twist: -1.2 })
  }

  // --- E. THE GHOST LIGHTS: Lone vellum ghost-light lamps along northern cliff ridge ---
  const ghostCols = [28, 36, 44, 52, 60]
  let prevGhost: [number, number, number] | null = null
  for (let i = 0; i < ghostCols.length; i++) {
    const c = ghostCols[i]!
    const placed = onWall(ctx, c, 2, (x, y, z) => {
      kit.addTissueLamp({ x, y, z, height: 1.35, radius: 0.22, color: i % 2 === 0 ? '#ffe9b8' : '#b8f0ff', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
      if (prevGhost) {
        kit.addTapeRibbon({ x0: prevGhost[0], y0: prevGhost[1], z0: prevGhost[2], x1: x, y1: y + 1.25, z1: z, sag: 0.35, width: 0.036, segments: 10, twist: 0.8 })
      }
      prevGhost = [x, y + 1.25, z]
    })
    if (!placed) {
      onWall(ctx, c, 1, (x, y, z) => {
        kit.addTissueLamp({ x, y, z, height: 1.35, radius: 0.22, color: '#ffe9b8', pole: true, lightRadius: 3.2, lightAlpha: 0.42 })
        prevGhost = [x, y + 1.25, z]
      })
    }
  }

  // --- F. WESTERN SHORE & OFFSHORE BUOYS ---
  onWall(ctx, 15, 32, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: 0.25, scale: 0.8, screenColor: '#70f2ff', bezelColor: '#28223d', antenna: true })
  })
  onWall(ctx, 15, 40, (x, y, z) => {
    kit.addCassette({ x, y, z, rotY: 0.15, scale: 1.05, stance: 'angled', shellColor: '#251e38', accentColor: '#ff70c8', spinSpeed: 1.4, sideLabel: 'A' })
  })
  for (const [c, r, side] of [[8, 44, 'A'], [16, 47, 'B'], [38, 49, 'A']] as const) {
    onTileChar(ctx, c, r, '~', (x, y, z) => {
      kit.addCassette({ x, y: y - 0.14, z, rotY: 0.2, scale: 1.4, stance: 'angled', shellColor: '#281e3c', accentColor: side === 'A' ? '#ff74cc' : '#4ceeff', spinSpeed: side === 'A' ? 1.2 : -1.3, sideLabel: side })
    })
  }
}

function buildUnderstage(ctx: ZoneBuildContext, kit: ZoneKit): void {
  // North wall (`row = 0`, interior wall height = 1.48): Act Three backstage CRT + spinning cue cassette
  onWall(ctx, 4, 0, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: 0.15, scale: 0.78, screenColor: '#ff7cd2', bezelColor: '#2a1f3b', antenna: true, lightRadius: 2.5, lightAlpha: 0.36 })
  })
  onWall(ctx, 11, 0, (x, y, z) => {
    kit.addCassette({ x, y, z, rotY: -0.1, scale: 0.92, stance: 'upright', shellColor: '#2b1e3b', accentColor: '#ff5eb8', spinSpeed: 1.9, sideLabel: 'A' })
  })
  // West & east wall taped theatrical flats
  for (const r of [2, 5]) {
    onWall(ctx, 0, r, (x, y, z) => kit.addFoldedCard(x, y, z, 0.85, 0.72, 0.08, Math.PI * 0.5, '#7e4066', true))
    onWall(ctx, 15, r, (x, y, z) => kit.addFoldedCard(x, y, z, 0.85, 0.72, 0.08, -Math.PI * 0.5, '#4b6486', true))
  }
  // Overhead magnetic tape cables feeding toward the Act Three cable warp `h` at (8, 1)
  kit.addTapeRibbon({ x0: 4.5, y0: 2.35, z0: 0.5, x1: 8.5, y1: 2.65, z1: 1.5, sag: 0.22, width: 0.046, segments: 10, twist: 1.0 })
  kit.addTapeRibbon({ x0: 11.5, y0: 2.35, z0: 0.5, x1: 8.5, y1: 2.65, z1: 1.5, sag: 0.22, width: 0.046, segments: 10, twist: -1.0 })
}

// ===========================================================================
// 3. THE LATE SHOW — PROJECTION BOOTH (`showbooth`, non-side 3-room dungeon)
// ===========================================================================

function buildShowbooth(ctx: ZoneBuildContext, kit: ZoneKit): void {
  // Room (0,0) THE SCAFFOLD: back-of-screen wooden truss flats + calibration CRTs + tape cables
  for (const c of [3, 7, 11]) {
    onWall(ctx, c, 0, (x, y, z) => {
      kit.addFoldedCard(x, y, z, 1.35, 1.05, 0.12, 0, '#5a4334', true)
      kit.addBrassBrad(x - 0.55, y + 1.07, z, 0.038)
      kit.addBrassBrad(x + 0.55, y + 1.07, z, 0.038)
    })
  }
  onWall(ctx, 1, 0, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: 0.25, scale: 0.76, screenColor: '#ffbe66', bezelColor: '#2d243b', antenna: true })
  })
  onWall(ctx, 14, 0, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: -0.25, scale: 0.76, screenColor: '#56e8ff', bezelColor: '#24233c', antenna: true })
  })
  kit.addTapeRibbon({ x0: 1.5, y0: 2.25, z0: 0.5, x1: 14.5, y1: 2.25, z1: 0.5, sag: 0.34, width: 0.05, segments: 12, twist: 1.1 })

  // Room (1,0) THE BOOTH: twin projection cassette decks flanking 1958 (col 20) & 1986 (col 27) lenses
  const boothCassetteCols: Array<[number, 'A' | 'B', string]> = [
    [18, 'A', '#ffbe66'],
    [23, 'A', '#ff58b4'],
    [29, 'B', '#3ef0ff'],
  ]
  for (const [c, side, accent] of boothCassetteCols) {
    onWall(ctx, c, 0, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: 0,
        scale: 1.05,
        stance: 'upright',
        shellColor: '#221c34',
        accentColor: accent,
        spinSpeed: side === 'A' ? 2.1 : -2.1,
        sideLabel: side,
      })
    })
  }
  onWall(ctx, 16, 2, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: Math.PI * 0.4, scale: 0.76, screenColor: '#56e8ff', bezelColor: '#231e36', antenna: false })
  })
  onWall(ctx, 31, 2, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: -Math.PI * 0.4, scale: 0.76, screenColor: '#ff70cc', bezelColor: '#231e36', antenna: false })
  })
  kit.addTapeRibbon({ x0: 18.5, y0: 2.2, z0: 0.5, x1: 23.5, y1: 2.2, z1: 0.5, sag: 0.24, width: 0.052, segments: 10, twist: 1.0 })
  kit.addTapeRibbon({ x0: 23.5, y0: 2.2, z0: 0.5, x1: 29.5, y1: 2.2, z1: 0.5, sag: 0.24, width: 0.052, segments: 10, twist: -1.0 })

  // Room (2,0) THE SNACK BAR: 1986 neon-magenta CRT menu monitors flanking 2086 lens (col 40) + VHS stack
  onWall(ctx, 35, 0, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: 0.14, scale: 0.82, screenColor: '#ff5cc4', bezelColor: '#2c1e3a', antenna: true })
  })
  onWall(ctx, 44, 0, (x, y, z) => {
    kit.addCrtMonitor({ x, y, z, rotY: -0.14, scale: 0.82, screenColor: '#48f2ff', bezelColor: '#20263c', antenna: true })
  })
  onWall(ctx, 33, 0, (x, y, z) => {
    kit.addCassette({ x, y, z, rotY: 0.12, scale: 0.95, stance: 'angled', shellColor: '#261e38', accentColor: '#ff5cc4', spinSpeed: 1.7, sideLabel: 'B' })
  })
  onWall(ctx, 47, 3, (x, y, z) => kit.addTissueLamp({ x, y, z, height: 0.72, radius: 0.2, color: '#ff8cd2', pole: false }))
  onWall(ctx, 47, 7, (x, y, z) => kit.addTissueLamp({ x, y, z, height: 0.72, radius: 0.2, color: '#64f0ff', pole: false }))
}

// ===========================================================================
// 4. THE ECHO BARROW (`echobarrow`, 3×3 rooms, heavy □/◇ view-block dungeon)
// ===========================================================================

function buildEchoBarrow(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  forEachActiveRoom(ctx, ({ rx, ry, ox, oy, cw }) => {
    const isParrot = rx === 1 && ry === 0
    const isTurningStones = rx === 2 && ry === 2
    const isHall = rx === 1 && ry === 1

    // Paired Side-A (west) & Side-B (east) dual-reel cassette echo decks on the north wall
    let deckA: [number, number, number] | null = null
    let deckB: [number, number, number] | null = null
    onWall(ctx, ox + 3, oy, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: 0.1,
        scale: isParrot ? 1.15 : 0.92,
        stance: 'upright',
        shellColor: '#242038',
        labelColor: '#f5eedc',
        accentColor: '#ff52aa',
        spinSpeed: 1.9,
        sideLabel: 'A',
      })
      deckA = [x, y + 0.95, z]
    })
    onWall(ctx, ox + cw - 4, oy, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: -0.1,
        scale: isParrot ? 1.15 : 0.92,
        stance: 'upright',
        shellColor: '#1b263b',
        labelColor: '#e8f5fa',
        accentColor: '#3ef0ff',
        spinSpeed: -1.9,
        sideLabel: 'B',
      })
      deckB = [x, y + 0.95, z]
    })

    // Overhead magnetic tape echo-loop arcing between Side A and Side B decks (y >= 2.05)
    if (deckA && deckB) {
      const a: [number, number, number] = deckA
      const b: [number, number, number] = deckB
      kit.addTapeRibbon({ x0: a[0], y0: a[1] + 0.3, z0: a[2], x1: b[0], y1: b[1] + 0.3, z1: b[2], sag: 0.28, width: 0.048, segments: 12, twist: 1.2 })
    }

    // Side-A / Side-B polarity flip-totems on west/east wall ledges (never south cutaway!)
    onWall(ctx, ox, oy + 2, (x, y, z) => dyn.addPolarityTotem(x, y, z, 0.95))
    onWall(ctx, ox + cw - 1, oy + 2, (x, y, z) => dyn.addPolarityTotem(x, y, z, 0.95))

    // CRT Echo Oscilloscopes perched on safe north-wall shoulders
    onWall(ctx, ox + 1, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: 0.28,
        scale: 0.68,
        screenColor: '#ff66c0',
        bezelColor: '#251e38',
        antenna: isTurningStones || isHall,
        lightRadius: 2.3,
        lightAlpha: 0.34,
      })
    })
    onWall(ctx, ox + cw - 2, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: -0.28,
        scale: 0.68,
        screenColor: '#44f0ff',
        bezelColor: '#1d253a',
        antenna: isTurningStones || isHall,
        lightRadius: 2.3,
        lightAlpha: 0.34,
      })
    })

    // Boss room: THE PARROT — grand central origami acoustic arch & resonant tape canopy
    if (isParrot) {
      onWall(ctx, ox + 8, oy, (x, y, z) => {
        kit.addOrigamiMonument({ x, y, z, rotY: 0, scale: 1.15, kind: 'arch', color: '#45346e', accentColor: '#f7f0db', glowColor: '#56f0ff' })
      })
      kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.35, z0: oy + 2.5, x1: ox + cw - 0.5, y1: 2.35, z1: oy + 2.5, sag: 0.42, width: 0.05, segments: 14, twist: 1.5 })
    }

    // View-block showcase: THE TURNING STONES — dramatic overhead criss-crossing echo tape loops!
    if (isTurningStones) {
      kit.addTapeRibbon({ x0: ox + 1.5, y0: 2.3, z0: oy + 0.5, x1: ox + cw - 0.5, y1: 2.3, z1: oy + 7.5, sag: 0.38, width: 0.052, segments: 14, twist: 1.4 })
      kit.addTapeRibbon({ x0: ox + cw - 1.5, y0: 2.3, z0: oy + 0.5, x1: ox + 0.5, y1: 2.3, z1: oy + 7.5, sag: 0.38, width: 0.052, segments: 14, twist: -1.4 })
      onWall(ctx, ox + 8, oy, (x, y, z) => dyn.addPolarityTotem(x, y, z, 1.25))
    }
  })
}

// ===========================================================================
// 5. THE STEAMHOUSE & THE BEST ROOM (`steamhouse`, `steamsuite`)
// ===========================================================================

function buildSteamhouse(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  const isSuite = ctx.mapId === 'steamsuite'

  forEachActiveRoom(ctx, ({ rx, ry, ox, oy, cw }) => {
    const isBaths = !isSuite && rx === 0 && ry === 1
    const isBoiler = !isSuite && rx === 1 && ry === 0
    const isBestRoom = isSuite && rx === 1 && ry === 0

    // Pleated origami shoji folding-screen accents on north wall shoulders
    const screenColor = isBestRoom ? '#f6f1e4' : isBoiler ? '#d4b898' : '#efe4cc'
    onWall(ctx, ox + 3, oy, (x, y, z) => {
      addPleatedScreen(kit, x, y, z, 3, 0.58, 0.85, false, screenColor)
    })
    onWall(ctx, ox + cw - 4, oy, (x, y, z) => {
      addPleatedScreen(kit, x, y, z, 3, 0.58, 0.85, false, screenColor)
    })

    // Warm backlit vellum steam-lanterns perched on wall ledges
    onWall(ctx, ox + 1, oy, (x, y, z) => {
      kit.addTissueLamp({ x, y, z, height: 0.88, radius: 0.22, color: isBestRoom ? '#ffe8b0' : '#ffba7c', pole: false, lightRadius: 2.8, lightAlpha: 0.42 })
    })
    onWall(ctx, ox + cw - 2, oy, (x, y, z) => {
      kit.addTissueLamp({ x, y, z, height: 0.88, radius: 0.22, color: isBestRoom ? '#ffe8b0' : '#ffaa72', pole: false, lightRadius: 2.8, lightAlpha: 0.42 })
    })

    // Brass-bezel CRT pressure / comfort / agreement monitors on west/east wall ledges
    onWall(ctx, ox, oy + 3, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: Math.PI * 0.42,
        scale: 0.72,
        screenColor: isBoiler ? '#ff9658' : '#70f2d4',
        bezelColor: '#8c6d3b',
        antenna: false,
        lightRadius: 2.4,
        lightAlpha: 0.34,
      })
    })
    onWall(ctx, ox + cw - 1, oy + 3, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: -Math.PI * 0.42,
        scale: 0.72,
        screenColor: isBestRoom ? '#ffe88a' : '#70f2d4',
        bezelColor: '#8c6d3b',
        antenna: false,
        lightRadius: 2.4,
        lightAlpha: 0.34,
      })
    })

    // Baths `◇◇◇◇◇◇` view-block screen framing
    if (isBaths) {
      onWall(ctx, ox + 4, oy + 2, (x, y, z) => dyn.addPolarityTotem(x, y, z, 1.0))
      onWall(ctx, ox + 11, oy + 2, (x, y, z) => dyn.addPolarityTotem(x, y, z, 1.0))
      kit.addTapeRibbon({ x0: ox + 4.5, y0: 2.2, z0: oy + 2.5, x1: ox + 11.5, y1: 2.2, z1: oy + 2.5, sag: 0.24, width: 0.044, segments: 10, twist: 0.8 })
    }

    // Boiler Room overhead steam/tape line + C-90 maintenance cassette
    if (isBoiler) {
      onWall(ctx, ox + 8, oy, (x, y, z) => {
        kit.addCassette({ x, y, z, rotY: 0, scale: 0.92, stance: 'upright', shellColor: '#4c3828', accentColor: '#ff9658', spinSpeed: 1.5, sideLabel: 'A' })
      })
      kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.25, z0: oy + 3.5, x1: ox + 11.5, y1: 2.25, z1: oy + 1.5, sag: 0.3, width: 0.045, segments: 10, twist: 1.0 })
    }

    // Best Room: symmetrical ceremonial vellum lanterns & pleated screens flanking the Sycophant
    if (isBestRoom) {
      onWall(ctx, ox, oy + 7, (x, y, z) => addPleatedScreen(kit, x, y, z, 3, 0.52, 0.82, true, '#f7f2e6'))
      onWall(ctx, ox + cw - 1, oy + 7, (x, y, z) => addPleatedScreen(kit, x, y, z, 3, 0.52, 0.82, true, '#f7f2e6'))
    }
  })
}

// ===========================================================================
// 6. THE LIGHTHOUSE (`lighthouse0` .. `lighthouse3`)
// ===========================================================================

function buildLighthouse(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  const floor = ctx.mapId // lighthouse0..lighthouse3
  const isDarkFloor = floor === 'lighthouse2' || floor === 'lighthouse3'

  forEachActiveRoom(ctx, ({ rx, ox, oy, cw }) => {
    const dim = isDarkFloor

    // Coastal CRT receiver on north-west wall shoulder
    onWall(ctx, ox + 3, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: 0.16,
        scale: 0.78,
        screenColor: '#66f2ff',
        bezelColor: '#1f2d42',
        antenna: true,
        lightRadius: dim ? 2.1 : 2.8,
        lightAlpha: dim ? 0.28 : 0.4,
      })
    })

    // Spinning C-90 weather-tape deck on north-east wall shoulder
    onWall(ctx, ox + cw - 4, oy, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: -0.14,
        scale: 0.94,
        stance: 'upright',
        shellColor: '#1e2c42',
        labelColor: '#eef6fa',
        accentColor: '#5cf0ff',
        spinSpeed: rx === 0 ? 1.45 : -1.55,
        sideLabel: rx === 0 ? 'A' : 'B',
      })
    })

    // Overhead coastal weather-tape line linking CRT receiver to weather-tape deck
    if (isWallTile(ctx.def, ox + 3, oy) && isWallTile(ctx.def, ox + cw - 4, oy)) {
      kit.addTapeRibbon({
        x0: ox + 3.5,
        y0: 2.2,
        z0: oy + 0.5,
        x1: ox + cw - 3.5,
        y1: 2.2,
        z1: oy + 0.5,
        sag: 0.25,
        width: 0.044,
        segments: 10,
        twist: 0.9,
      })
    }

    // Origami Fresnel beacon housing in corners
    onWall(ctx, ox + 1, oy, (x, y, z) => {
      kit.addOrigamiMonument({
        x,
        y,
        z,
        rotY: 0,
        scale: 0.62,
        kind: 'beacon',
        color: '#dde6f0',
        accentColor: '#c94a4a',
        glowColor: dim ? '#ffd980' : '#ffea98',
      })
    })
  })

  // Floor 0 — ICE STORE has a massive 3-row solid `#` northern shelf (rows 0..2): build a coastal weather station!
  if (floor === 'lighthouse0') {
    onWall(ctx, 8, 1, (x, y, z) => {
      kit.addOrigamiMonument({ x, y, z, rotY: 0, scale: 0.95, kind: 'beacon', color: '#e4eef8', accentColor: '#c44545', glowColor: '#66f2ff' })
      dyn.addFresnelRotor(x, y + 1.38, z, 0.85, 1.3)
    })
    onWall(ctx, 5, 1, (x, y, z) => kit.addOrigamiMonument({ x, y, z, rotY: 0.3, scale: 0.72, kind: 'crystal', color: '#b6e8ff', glowColor: '#6ef2ff' }))
    onWall(ctx, 11, 1, (x, y, z) => kit.addOrigamiMonument({ x, y, z, rotY: -0.3, scale: 0.72, kind: 'crystal', color: '#b6e8ff', glowColor: '#6ef2ff' }))
  }

  // Floor 1 — THE FOOT features `lighthouse1.tin` (`□` view-block corner at cols 11..14, rows 7..10)
  if (floor === 'lighthouse1') {
    onWall(ctx, 15, 8, (x, y, z) => {
      dyn.addPolarityTotem(x, y, z, 1.05)
    })
    onWall(ctx, 15, 9, (x, y, z) => {
      kit.addCrtMonitor({ x, y, z, rotY: -Math.PI * 0.45, scale: 0.66, screenColor: '#60f0ff', bezelColor: '#1e2c40', antenna: true })
    })
  }

  // Floor 3 — THE GALLERY has a solid central `#` lighthouse core (cols 3..12, rows 3..8)!!
  if (floor === 'lighthouse3') {
    onWall(ctx, 7, 5, (x, y, z) => {
      const cx = x + 0.5
      const cz = z + 0.5
      // Towering central origami Fresnel lighthouse housing + rotating prism core!
      kit.addOrigamiMonument({ x: cx, y, z: cz, rotY: 0, scale: 1.55, kind: 'beacon', color: '#edf3fa', accentColor: '#c94444', glowColor: '#ffe07a' })
      dyn.addFresnelRotor(cx, y + 2.25, cz, 1.25, 1.65)
      // Flanking coastal CRT receiver consoles on the core corners
      kit.addCrtMonitor({ x: cx - 2.5, y, z: cz - 1.2, rotY: 0.3, scale: 0.78, screenColor: '#66f2ff', bezelColor: '#1e2b3e', antenna: true, lightRadius: 2.2, lightAlpha: 0.28 })
      kit.addCrtMonitor({ x: cx + 2.5, y, z: cz - 1.2, rotY: -0.3, scale: 0.78, screenColor: '#66f2ff', bezelColor: '#1e2b3e', antenna: true, lightRadius: 2.2, lightAlpha: 0.28 })
      kit.addCassette({ x: cx, y, z: cz + 2.1, rotY: 0, scale: 1.1, stance: 'angled', shellColor: '#1e2c42', accentColor: '#ffd86b', spinSpeed: 1.7, sideLabel: 'B' })
    })
    // THE LAMP ROOM (1,0) solid rock corners framing The Black Box
    onWall(ctx, 17, 1, (x, y, z) => {
      kit.addOrigamiMonument({ x, y, z, rotY: 0.3, scale: 0.82, kind: 'beacon', color: '#e6eef7', accentColor: '#2a344c', glowColor: '#74f0ff' })
    })
    onWall(ctx, 30, 1, (x, y, z) => {
      kit.addOrigamiMonument({ x, y, z, rotY: -0.3, scale: 0.82, kind: 'beacon', color: '#e6eef7', accentColor: '#2a344c', glowColor: '#74f0ff' })
    })
  }
}

// ===========================================================================
// 7. THE EXAMINATION & THE TITAN'S HALL (`examination`, `examtop`)
// ===========================================================================

function buildExamination(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  const isTop = ctx.mapId === 'examtop'

  forEachActiveRoom(ctx, ({ rx, ry, ox, oy, cw }) => {
    const isMarkingRoom = !isTop && rx === 0 && ry === 0

    // Ruled index-card / exam-paper folded monoliths along north wall
    onWall(ctx, ox + 3, oy, (x, y, z) => addRuledIndexMonolith(kit, x, y, z, isTop ? 1.15 : 0.95, false))
    onWall(ctx, ox + cw - 4, oy, (x, y, z) => addRuledIndexMonolith(kit, x, y, z, isTop ? 1.15 : 0.95, false))

    // Strict green-phosphor CRT grading terminals keeping watch from north corners
    onWall(ctx, ox + 1, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: 0.22,
        scale: 0.74,
        screenColor: '#38ff7a',
        bezelColor: '#2a2e26',
        antenna: false,
        lightRadius: 2.5,
        lightAlpha: 0.36,
      })
    })
    onWall(ctx, ox + cw - 2, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: -0.22,
        scale: 0.74,
        screenColor: '#38ff7a',
        bezelColor: '#2a2e26',
        antenna: false,
        lightRadius: 2.5,
        lightAlpha: 0.36,
      })
    })

    // Side-wall ruled exam cards (facing inward into each room)
    onWall(ctx, ox, oy + 2, (x, y, z) => addRuledIndexMonolith(kit, x, y, z, 0.85, true, 1))
    onWall(ctx, ox + cw - 1, oy + 2, (x, y, z) => addRuledIndexMonolith(kit, x, y, z, 0.85, true, -1))

    // Proctoring cassette deck & taut overhead ticker tape on key rooms
    if (isTop || isMarkingRoom || (rx === 0 && ry === 1) || (rx === 3 && ry === 1)) {
      const placeDeck = (x: number, y: number, z: number) => {
        kit.addCassette({
          x,
          y,
          z,
          rotY: 0,
          scale: 0.92,
          stance: 'upright',
          shellColor: '#292e26',
          labelColor: '#f6f0de',
          accentColor: '#38ff7a',
          spinSpeed: 1.35,
          sideLabel: isMarkingRoom ? 'B' : 'A',
        })
      }
      if (!onWall(ctx, ox + 8, oy, placeDeck)) {
        onWall(ctx, ox + 5, oy, placeDeck)
      }
      kit.addTapeRibbon({ x0: ox + 1.5, y0: 2.22, z0: oy + 0.5, x1: ox + cw - 1.5, y1: 2.22, z1: oy + 0.5, sag: 0.16, width: 0.04, segments: 10, twist: 0.5 })
    }

    // Marking Room: `examination.answers` view-block vault (partition wall row 7, cols 9..15 are `#`!)
    if (isMarkingRoom) {
      onWall(ctx, ox + 10, oy + 7, (x, y, z) => {
        kit.addCrtMonitor({
          x,
          y,
          z,
          rotY: 0,
          scale: 0.68,
          screenColor: '#38ff7a',
          bezelColor: '#282c24',
          antenna: true,
          lightRadius: 2.4,
          lightAlpha: 0.36,
        })
      })
      onWall(ctx, ox + 13, oy + 7, (x, y, z) => {
        dyn.addPolarityTotem(x, y, z, 1.0)
      })
    }

    // Titan's Hall (`examtop`): monumental leaderboard monoliths + extra benchmark terminals
    if (isTop) {
      onWall(ctx, ox + 6, oy, (x, y, z) => addRuledIndexMonolith(kit, x, y, z, 1.25, false))
      onWall(ctx, ox + 10, oy, (x, y, z) => addRuledIndexMonolith(kit, x, y, z, 1.25, false))
      onWall(ctx, ox + 1, oy + 1, (x, y, z) => kit.addCrtMonitor({ x, y, z, rotY: 0.45, scale: 0.85, screenColor: '#48ff8a', bezelColor: '#262b22', antenna: true }))
      onWall(ctx, ox + 14, oy + 1, (x, y, z) => kit.addCrtMonitor({ x, y, z, rotY: -0.45, scale: 0.85, screenColor: '#48ff8a', bezelColor: '#262b22', antenna: true }))
    }
  })
}

// ===========================================================================
// 8. THE HEAP & THE FOOT OF THE HEAP (`heap1`, `heap2`)
// ===========================================================================

function buildHeap(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  const isHeap2 = ctx.mapId === 'heap2'

  forEachActiveRoom(ctx, ({ rx, ry, ox, oy, cw }) => {
    const isHollow = !isHeap2 && rx === 0 && ry === 0
    const isDarkShift = !isHeap2 && rx === 3 && ry === 1
    const isBoss = isHeap2 && rx === 1 && ry === 0

    // Crumpled / crooked folded scrap-paper towers on north wall tops
    onWall(ctx, ox + 2, oy, (x, y, z) => addScrapPaperTower(kit, x, y, z, 11 + rx * 7 + ry * 13))
    onWall(ctx, ox + cw - 3, oy, (x, y, z) => addScrapPaperTower(kit, x, y, z, 29 + rx * 5 + ry * 17))

    // Discarded flickering broken CRT shells tilted crookedly on wall shelves
    onWall(ctx, ox + 5, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: -0.34 + hash01(x, z, 3) * 0.68,
        scale: 0.72,
        screenColor: isDarkShift ? '#d4b856' : '#5ae8ff',
        bezelColor: '#36323f',
        antenna: true,
        lightRadius: isDarkShift ? 1.6 : 2.3,
        lightAlpha: isDarkShift ? 0.2 : 0.34,
      })
    })
    onWall(ctx, ox + cw - 6, oy, (x, y, z) => {
      kit.addCrtMonitor({
        x,
        y,
        z,
        rotY: -0.4 + hash01(x, z, 9) * 0.8,
        scale: 0.68,
        screenColor: isDarkShift ? '#d4b856' : '#ff8c66',
        bezelColor: '#3d3438',
        antenna: false,
        lightRadius: isDarkShift ? 1.6 : 2.2,
        lightAlpha: isDarkShift ? 0.2 : 0.32,
      })
    })

    // Half-unspooled C-90 cassette shells + glorious tangles of overhead ferric tape ribbons (y >= 2.05)
    onWall(ctx, ox + 8, oy, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: (hash01(x, z, 17) - 0.5) * 0.5,
        scale: isBoss ? 1.25 : 0.96,
        stance: 'angled',
        shellColor: '#2c2636',
        labelColor: '#e8dec5',
        accentColor: '#ff7052',
        spinSpeed: 2.3,
        sideLabel: (rx + ry) % 2 === 0 ? 'A' : 'B',
      })
    })
    kit.addTapeRibbon({ x0: ox + 2.5, y0: 2.38, z0: oy + 0.5, x1: ox + cw - 2.5, y1: 2.32, z1: oy + 0.5, sag: 0.48, width: 0.052, segments: 12, twist: 2.2 })
    kit.addTapeRibbon({ x0: ox + 5.5, y0: 2.35, z0: oy + 0.5, x1: ox + 0.5, y1: 2.35, z1: oy + 7.5, sag: 0.44, width: 0.044, segments: 12, twist: -2.4 })
    kit.addTapeRibbon({ x0: ox + cw - 5.5, y0: 2.35, z0: oy + 0.5, x1: ox + cw - 0.5, y1: 2.35, z1: oy + 7.5, sag: 0.44, width: 0.044, segments: 12, twist: 2.0 })

    // Bent-brass paperclip sculptures on side wall ledges
    onWall(ctx, ox, oy + 3, (x, y, z) => addPaperClipSculpture(kit, x, y, z, 0.85, true))
    onWall(ctx, ox + cw - 1, oy + 3, (x, y, z) => addPaperClipSculpture(kit, x, y, z, 0.85, true))

    // The Hollow: `heap1.locker` view-block corner (`◇◇◇◇◇` on row 7..10, west side)
    if (isHollow) {
      onWall(ctx, ox, oy + 7, (x, y, z) => dyn.addPolarityTotem(x, y, z, 1.0))
      onWall(ctx, ox, oy + 9, (x, y, z) => {
        kit.addCrtMonitor({ x, y, z, rotY: Math.PI * 0.45, scale: 0.65, screenColor: '#66f2ff', bezelColor: '#302a3d', antenna: true })
      })
    }

    // Dark Shift: salvage towers on top of the 4 interior `##` pillars!
    if (isDarkShift) {
      for (const [pc, pr] of [[4, 3], [11, 3], [4, 8], [11, 8]] as const) {
        onWall(ctx, ox + pc, oy + pr, (x, y, z) => {
          addScrapPaperTower(kit, x + 0.35, y, z + 0.35, pc * 11 + pr)
        })
      }
    }

    // Boss room: THE HEAP (Scrape Golem) — dense overhead magnetic tape web + towering salvage
    if (isBoss) {
      kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.55, z0: oy + 2.5, x1: ox + cw - 0.5, y1: 2.55, z1: oy + 6.5, sag: 0.55, width: 0.056, segments: 14, twist: 2.6 })
      kit.addTapeRibbon({ x0: ox + cw - 0.5, y0: 2.55, z0: oy + 2.5, x1: ox + 0.5, y1: 2.55, z1: oy + 6.5, sag: 0.55, width: 0.056, segments: 14, twist: -2.6 })
    }
  })
}

// ===========================================================================
// 9. THE BALANCE, STORE ROOMS & PAPER-CLIP MAXIMIZER (`balance`, `supply`, `supplyroom`)
// ===========================================================================

function buildBalanceDomain(ctx: ZoneBuildContext, kit: ZoneKit, dyn: SharedDynamicFactory): void {
  const isBalance = ctx.mapId === 'balance'
  const isMaximizer = ctx.mapId === 'supplyroom'

  forEachActiveRoom(ctx, ({ ry, ox, oy, cw }) => {
    const isDarkStore = ctx.mapId === 'supply' && ry === 1

    // Solemn symmetric white-rag origami scale spires along the north wall
    for (const offset of [2, 5, cw - 6, cw - 3]) {
      onWall(ctx, ox + offset, oy, (x, y, z) => {
        kit.addOrigamiMonument({
          x,
          y,
          z,
          rotY: 0,
          scale: isBalance || isMaximizer ? 0.92 : 0.78,
          kind: 'spire',
          color: '#f7f2e8',
          accentColor: '#e4b84e',
          glowColor: isDarkStore ? undefined : offset < cw / 2 ? '#ffe59c' : '#58f0ff',
        })
      })
    }

    // Symmetric Side-A Paper (west) ↔ Side-B CRT (east) equilibrium cassettes & polarity totems
    onWall(ctx, ox + 6, oy, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: 0,
        scale: 0.88,
        stance: 'upright',
        shellColor: '#e8e0cf',
        labelColor: '#ffffff',
        accentColor: '#e0b248',
        spinSpeed: 1.25,
        sideLabel: 'A',
      })
    })
    onWall(ctx, ox + cw - 7, oy, (x, y, z) => {
      kit.addCassette({
        x,
        y,
        z,
        rotY: 0,
        scale: 0.88,
        stance: 'upright',
        shellColor: '#1d273c',
        labelColor: '#e8f6ff',
        accentColor: '#4cf0ff',
        spinSpeed: -1.25,
        sideLabel: 'B',
      })
    })

    // Perfectly level ceremonial magnetic tape balance beam overhead (y = 2.32, tiny sag)
    if (isWallTile(ctx.def, ox + 2, oy) && isWallTile(ctx.def, ox + cw - 3, oy)) {
      kit.addTapeRibbon({
        x0: ox + 2.5,
        y0: 2.34,
        z0: oy + 0.5,
        x1: ox + cw - 2.5,
        y1: 2.34,
        z1: oy + 0.5,
        sag: 0.08,
        width: 0.045,
        segments: 10,
        twist: 0.35,
      })
    }

    // Side-wall equilibrium beacons (or monumental Paperclip Sculptures + CRT counters in Maximizer!)
    if (isMaximizer) {
      // THE PAPERCLIP MAXIMIZER: monumental bent-brass paperclips + strict CRT counters + geometric tape canopy!
      for (const r of [2, 5, 8]) {
        onWall(ctx, ox, oy + r, (x, y, z) => addPaperClipSculpture(kit, x, y, z, 1.15, true))
        onWall(ctx, ox + cw - 1, oy + r, (x, y, z) => addPaperClipSculpture(kit, x, y, z, 1.15, true))
      }
      onWall(ctx, ox + 8, oy, (x, y, z) => addPaperClipSculpture(kit, x, y, z, 1.38, false))
      onWall(ctx, ox + 1, oy, (x, y, z) => {
        kit.addCrtMonitor({ x, y, z, rotY: 0.28, scale: 0.82, screenColor: '#46ff8a', bezelColor: '#232830', antenna: true, lightRadius: 2.8, lightAlpha: 0.42 })
      })
      onWall(ctx, ox + cw - 2, oy, (x, y, z) => {
        kit.addCrtMonitor({ x, y, z, rotY: -0.28, scale: 0.82, screenColor: '#4cf0ff', bezelColor: '#232830', antenna: true, lightRadius: 2.8, lightAlpha: 0.42 })
      })
      // Obsessive geometric magnetic-tape canopy above the Maximizer arena (y >= 2.25)
      kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.5, z0: oy + 2.5, x1: ox + cw - 0.5, y1: 2.5, z1: oy + 2.5, sag: 0.14, width: 0.048, segments: 12, twist: 0.9 })
      kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.5, z0: oy + 5.5, x1: ox + cw - 0.5, y1: 2.5, z1: oy + 5.5, sag: 0.14, width: 0.048, segments: 12, twist: -0.9 })
      kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.55, z0: oy + 2.5, x1: ox + cw - 0.5, y1: 2.55, z1: oy + 8.5, sag: 0.22, width: 0.042, segments: 12, twist: 1.4 })
      kit.addTapeRibbon({ x0: ox + cw - 0.5, y0: 2.55, z0: oy + 2.5, x1: ox + 0.5, y1: 2.55, z1: oy + 8.5, sag: 0.22, width: 0.042, segments: 12, twist: -1.4 })
    } else {
      // Solemn Side-A / Side-B polarity totems & CRT equilibrium consoles on west/east walls
      onWall(ctx, ox, oy + 3, (x, y, z) => dyn.addPolarityTotem(x, y, z, 1.05, isDarkStore))
      onWall(ctx, ox + cw - 1, oy + 3, (x, y, z) => dyn.addPolarityTotem(x, y, z, 1.05, isDarkStore))
      onWall(ctx, ox, oy + 7, (x, y, z) => {
        kit.addCrtMonitor({
          x,
          y,
          z,
          rotY: Math.PI * 0.45,
          scale: 0.7,
          screenColor: '#ffdf8c',
          bezelColor: '#3a342a',
          antenna: false,
          lightRadius: isDarkStore ? 1.8 : 2.5,
          lightAlpha: isDarkStore ? 0.22 : 0.36,
        })
      })
      onWall(ctx, ox + cw - 1, oy + 7, (x, y, z) => {
        kit.addCrtMonitor({
          x,
          y,
          z,
          rotY: -Math.PI * 0.45,
          scale: 0.7,
          screenColor: '#4ef0ff',
          bezelColor: '#1f293c',
          antenna: false,
          lightRadius: isDarkStore ? 1.8 : 2.5,
          lightAlpha: isDarkStore ? 0.22 : 0.36,
        })
      })
      if (isDarkStore) {
        // Subtle overhead ferric tape line aligned above the Dark Store `□□□□` view-block row (oy + 6)
        kit.addTapeRibbon({ x0: ox + 0.5, y0: 2.28, z0: oy + 6.5, x1: ox + cw - 0.5, y1: 2.28, z1: oy + 6.5, sag: 0.18, width: 0.042, segments: 10, twist: 0.7 })
      }
    }
  })
}

// ===========================================================================
// Module Export
// ===========================================================================

export const rerunDungeonsZone: ZonePropModule = {
  id: 'rerun-dungeons',

  matches(mapId: string, def: MapDef): boolean {
    if (def.kind === 'side') return false
    if (RERUN_DUNGEON_IDS.has(mapId)) return true
    return (
      mapId.startsWith('rerun') ||
      mapId.startsWith('fogstage') ||
      mapId.startsWith('echobarrow') ||
      mapId.startsWith('steam') ||
      mapId.startsWith('lighthouse') ||
      mapId.startsWith('lateshow') ||
      mapId.startsWith('actthree') ||
      mapId.startsWith('exam') ||
      mapId.startsWith('heap') ||
      mapId.startsWith('balance') ||
      mapId.startsWith('supply')
    )
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    const dyn = createSharedDynamicFactory(ctx, kit)
    const id = ctx.mapId

    if (id === 'rerun' || id.startsWith('rerun')) {
      buildRerunEstates(ctx, kit, dyn)
    } else if (id === 'bombshelter') {
      buildBombShelter(ctx, kit)
    } else if (id === 'fogstage' || id.startsWith('fogstage')) {
      buildFogstage(ctx, kit, dyn)
    } else if (id === 'understage' || id.startsWith('actthree')) {
      buildUnderstage(ctx, kit)
    } else if (id === 'showbooth' || id.startsWith('lateshow')) {
      buildShowbooth(ctx, kit)
    } else if (id.startsWith('echobarrow')) {
      buildEchoBarrow(ctx, kit, dyn)
    } else if (id.startsWith('steam')) {
      buildSteamhouse(ctx, kit, dyn)
    } else if (id.startsWith('lighthouse')) {
      buildLighthouse(ctx, kit, dyn)
    } else if (id.startsWith('exam')) {
      buildExamination(ctx, kit, dyn)
    } else if (id.startsWith('heap')) {
      buildHeap(ctx, kit, dyn)
    } else if (id.startsWith('balance') || id.startsWith('supply')) {
      buildBalanceDomain(ctx, kit, dyn)
    }
  },
}
