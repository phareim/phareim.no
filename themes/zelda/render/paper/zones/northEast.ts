/**
 * North-East Lands & Puzzle Lab 3D Paper × Neon-CRT × Analog Cassette zone props:
 *   - Seter Fell (`seterfell`, `fellcave`): deckle rag-paper snowdrifts, origami alpine peaks,
 *     kraft-cardboard cairns with brass brads & fluttering masking-tape pennants, warm amber
 *     CRT mountain weather-station beacons & spinning cassette wind-loggers.
 *   - Yule Fjord (`yulefjord`, `seacave`): bobbing 2-ply cut-paper ice floes, folded origami
 *     harbour beacon & bobbing paper boats, green-phosphor CRT harbour radar + cassette foghorn
 *     deck by the ferry pier, and Side A/B cassette-CRT markers framing `yulefjord.skerry`.
 *   - The Sporelight (`sporelight`, `sporeunder`): translucent magenta/teal tissue-paper &
 *     vellum mushroom lamps with folded origami caps, origami spore-spires, and overgrown CRT
 *     bio-monitors wrapped in dark iridescent magnetic cassette-tape mycelium pulsing on Side B.
 *   - Stillsand (`stillsand`, `makersbox`): ochre kraft-sandpaper origami pyramids & obelisks
 *     with cream fold creases, brass-brad sun dials, and cassette-CRT polarity totems framing
 *     the Square Garden (`stillsand.walled`).
 *   - The Puzzle Lab (`puzzlelab`): graph-paper / kraft drafting blueprint wall corners with
 *     masking tape & brass brads, CRT logic-oscilloscopes mounted strictly on `#` wall tops,
 *     and spinning C-90 test-tape decks flanking the north door into the Turn Room.
 *
 * All placements sit strictly on non-walkable walls, cliffs, tree margins, water, or high
 * overhead (`y >= 2.0`), with zero per-frame allocations and full disposable tracking.
 */
import * as THREE from 'three'
import type { MapDef, TileChar } from '../../../types'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const NORTH_EAST_MAPS = new Set([
  'seterfell',
  'fellcave',
  'yulefjord',
  'seacave',
  'sporelight',
  'sporeunder',
  'stillsand',
  'makersbox',
  'puzzlelab',
])

const WALL_H_OVERWORLD = 1.16
const WALL_H_INTERIOR = 1.48

// ---------------------------------------------------------------------------
// Tile inspection helpers (zero guesswork: verify terrain before placing)
// ---------------------------------------------------------------------------

function tileAt(ctx: ZoneBuildContext, col: number, row: number): TileChar | '' {
  if (col < 0 || row < 0 || col >= ctx.cols || row >= ctx.rows) return ''
  const live = ctx.state.map.tiles[row * ctx.cols + col]
  if (live) return live
  const line = ctx.def.rows[row]
  return (line ? line[col] : '') as TileChar | ''
}

function isWallTile(ctx: ZoneBuildContext, col: number, row: number): boolean {
  const t = tileAt(ctx, col, row)
  return t === '#' || t === '^'
}

function isWaterTile(ctx: ZoneBuildContext, col: number, row: number): boolean {
  return tileAt(ctx, col, row) === '~'
}

function isMarginSolid(ctx: ZoneBuildContext, col: number, row: number): boolean {
  const t = tileAt(ctx, col, row)
  return t === '#' || t === 'T' || t === '^'
}

function wallTopY(ctx: ZoneBuildContext): number {
  return ctx.kind === 'interior' ? WALL_H_INTERIOR : WALL_H_OVERWORLD
}

// ---------------------------------------------------------------------------
// Bespoke 8-bit CRT CanvasTextures (baked once in build(), tracked for dispose)
// ---------------------------------------------------------------------------

type CrtGraphicKind = 'weather' | 'radar' | 'bio' | 'scopeCyan' | 'scopeAmber' | 'scopeGreen' | 'scopeMagenta'

function createCrtGraphicTexture(ctx: ZoneBuildContext, kind: CrtGraphicKind): THREE.Texture | undefined {
  if (typeof document === 'undefined') return undefined
  const W = 64
  const H = 48
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return undefined
  g.imageSmoothingEnabled = false

  // Dark phosphor glass backdrop
  const bg =
    kind === 'weather' ? '#1c1208'
      : kind === 'radar' ? '#071b12'
        : kind === 'bio' ? '#170a20'
          : kind === 'scopeAmber' ? '#1b1307'
            : kind === 'scopeGreen' ? '#081a10'
              : kind === 'scopeMagenta' ? '#1d0a1c'
                : '#071822'
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)

  // Subtle scanlines
  g.fillStyle = 'rgba(0,0,0,0.28)'
  for (let y = 1; y < H; y += 2) g.fillRect(0, y, W, 1)

  if (kind === 'weather') {
    // Warm amber alpine ridge telemetry + wind-logger bars
    g.fillStyle = '#5c330c'
    for (let x = 8; x < W; x += 8) g.fillRect(x, 4, 1, H - 8)
    for (let y = 8; y < H; y += 8) g.fillRect(4, y, W - 8, 1)
    // Mountain ridge profile
    g.fillStyle = '#ffaa33'
    const peaks = [34, 31, 26, 20, 24, 15, 19, 25, 18, 14, 21, 28, 30, 33]
    for (let i = 0; i < peaks.length; i++) {
      const px = 4 + i * 4
      const py = peaks[i]!
      g.fillRect(px, py, 4, 2)
      g.fillStyle = '#b86214'
      g.fillRect(px, py + 2, 4, Math.max(1, 36 - py))
      g.fillStyle = '#ffaa33'
    }
    // Wind-speed cassette meter bars at bottom
    g.fillStyle = '#ffe08a'
    for (let i = 0; i < 9; i++) {
      g.fillRect(6 + i * 6, 39, 4, 4)
    }
    g.fillStyle = '#ffd275'
    g.fillRect(6, 6, 12, 3)
    g.fillRect(44, 6, 14, 3)
  } else if (kind === 'radar') {
    // Polar fjord radar scope with glowing green rings, sweep ray & skerry blips
    const cx = 32
    const cy = 24
    g.strokeStyle = '#185e38'
    g.lineWidth = 1
    for (const r of [7, 14, 20]) {
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.fillStyle = '#1a6a3e'
    g.fillRect(cx, 3, 1, H - 6)
    g.fillRect(10, cy, W - 20, 1)
    // Radar sweep beam
    g.strokeStyle = '#38ff8c'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(cx, cy)
    g.lineTo(cx + 15, cy - 12)
    g.stroke()
    // Glowing echo blips (harbour + skerry)
    g.fillStyle = '#a4ffcb'
    g.fillRect(cx - 11, cy - 5, 3, 3)
    g.fillRect(cx + 7, cy - 9, 2, 2)
    g.fillRect(cx + 10, cy + 6, 3, 2)
    g.fillStyle = '#38ff8c'
    g.fillRect(4, 4, 9, 2)
    g.fillRect(50, 42, 10, 2)
  } else if (kind === 'bio') {
    // Overgrown bioluminescent spore-wave monitor (magenta + teal)
    g.fillStyle = '#3d154c'
    for (let x = 8; x < W; x += 8) g.fillRect(x, 4, 1, H - 8)
    for (let y = 8; y < H; y += 8) g.fillRect(4, y, W - 8, 1)
    for (let x = 4; x < W - 4; x++) {
      const y1 = Math.round(18 + Math.sin(x * 0.22) * 7)
      const y2 = Math.round(30 + Math.cos(x * 0.16) * 6)
      g.fillStyle = '#ff54c8'
      g.fillRect(x, y1, 1, 2)
      g.fillStyle = '#3cf2d8'
      g.fillRect(x, y2, 1, 2)
    }
    // Spore node dots
    g.fillStyle = '#ffd0f4'
    g.fillRect(14, 12, 3, 3)
    g.fillRect(42, 24, 3, 3)
    g.fillStyle = '#a8fff2'
    g.fillRect(28, 34, 3, 3)
  } else {
    // Puzzle Lab graph-paper logic oscilloscope
    const trace =
      kind === 'scopeAmber' ? '#ffba42'
        : kind === 'scopeGreen' ? '#4cff8f'
          : kind === 'scopeMagenta' ? '#ff64c8'
            : '#42f0ff'
    const grid =
      kind === 'scopeAmber' ? '#4a3110'
        : kind === 'scopeGreen' ? '#114728'
          : kind === 'scopeMagenta' ? '#4a1746'
            : '#114357'
    g.fillStyle = grid
    for (let x = 6; x < W; x += 6) g.fillRect(x, 3, 1, H - 6)
    for (let y = 6; y < H; y += 6) g.fillRect(3, y, W - 6, 1)
    // Digital square wave on top channel + sine logic wave on bottom channel
    g.fillStyle = trace
    for (let x = 4; x < W - 4; x++) {
      const sq = ((x >> 3) & 1) === 0 ? 11 : 20
      g.fillRect(x, sq, 1, 2)
      if ((x & 7) === 0 && x > 4) g.fillRect(x, 11, 1, 11)
      const sw = Math.round(33 + Math.sin(x * 0.28) * 6)
      g.fillRect(x, sw, 1, 2)
    }
    g.fillStyle = '#ffffff'
    g.fillRect(5, 5, 7, 2)
    g.fillRect(52, 5, 7, 2)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  ctx.trackDisposable(tex)
  return tex
}

// ---------------------------------------------------------------------------
// Shared vertex-colored BufferGeometry builders for animated 3D paper crafts
// ---------------------------------------------------------------------------

function buildVertexColoredGeometry(
  tris: Array<{
    a: readonly [number, number, number]
    b: readonly [number, number, number]
    c: readonly [number, number, number]
    color: string
  }>,
): THREE.BufferGeometry {
  const count = tris.length * 3
  const pos = new Float32Array(count * 3)
  const norm = new Float32Array(count * 3)
  const col = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)

  const vA = new THREE.Vector3()
  const vB = new THREE.Vector3()
  const vC = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const n = new THREE.Vector3()
  const cTmp = new THREE.Color()

  for (let i = 0; i < tris.length; i++) {
    const t = tris[i]!
    vA.set(t.a[0], t.a[1], t.a[2])
    vB.set(t.b[0], t.b[1], t.b[2])
    vC.set(t.c[0], t.c[1], t.c[2])
    ab.subVectors(vB, vA)
    ac.subVectors(vC, vA)
    n.crossVectors(ab, ac).normalize()
    if (n.lengthSq() < 0.001) n.set(0, 1, 0)
    cTmp.set(t.color)

    const base = i * 9
    pos[base] = vA.x; pos[base + 1] = vA.y; pos[base + 2] = vA.z
    pos[base + 3] = vB.x; pos[base + 4] = vB.y; pos[base + 5] = vB.z
    pos[base + 6] = vC.x; pos[base + 7] = vC.y; pos[base + 8] = vC.z

    for (let k = 0; k < 3; k++) {
      const o = base + k * 3
      norm[o] = n.x; norm[o + 1] = n.y; norm[o + 2] = n.z
      col[o] = cTmp.r; col[o + 1] = cTmp.g; col[o + 2] = cTmp.b
    }
    const uBase = i * 6
    uv[uBase] = 0; uv[uBase + 1] = 0
    uv[uBase + 2] = 1; uv[uBase + 3] = 0
    uv[uBase + 4] = 0.5; uv[uBase + 5] = 1
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3))
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geom.computeBoundingBox()
  geom.computeBoundingSphere()
  return geom
}

function pushQuadTris(
  out: Array<{
    a: readonly [number, number, number]
    b: readonly [number, number, number]
    c: readonly [number, number, number]
    color: string
  }>,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number],
  color: string,
): void {
  out.push({ a: p0, b: p1, c: p2, color })
  out.push({ a: p0, b: p2, c: p3, color })
}

/** Shared 2-ply hexagonal cut-paper ice floe geometry (cream rag rim + frost-blue face). */
function createIceFloeGeometry(ctx: ZoneBuildContext): THREE.BufferGeometry {
  const tris: Array<{
    a: readonly [number, number, number]
    b: readonly [number, number, number]
    c: readonly [number, number, number]
    color: string
  }> = []

  // Irregular hand-cut 6-sided deckle floe silhouette
  const rimPts: Array<[number, number]> = [
    [-0.46, -0.18],
    [-0.18, -0.44],
    [0.34, -0.36],
    [0.48, 0.08],
    [0.16, 0.42],
    [-0.36, 0.32],
  ]
  const topPts: Array<[number, number]> = rimPts.map(([x, z]) => [x * 0.86, z * 0.86])

  const yBot = 0.0
  const yMid = 0.045
  const yTop = 0.08

  // Cream rag-paper base ply
  for (let i = 0; i < rimPts.length; i++) {
    const p0 = rimPts[i]!
    const p1 = rimPts[(i + 1) % rimPts.length]!
    tris.push({
      a: [0, yMid, 0],
      b: [p1[0], yMid, p1[1]],
      c: [p0[0], yMid, p0[1]],
      color: '#f6f0de',
    })
    pushQuadTris(
      tris,
      [p0[0], yMid, p0[1]],
      [p1[0], yMid, p1[1]],
      [p1[0], yBot, p1[1]],
      [p0[0], yBot, p0[1]],
      '#dfd5be',
    )
  }

  // Pale frost-blue upper cut-paper sheet
  for (let i = 0; i < topPts.length; i++) {
    const p0 = topPts[i]!
    const p1 = topPts[(i + 1) % topPts.length]!
    tris.push({
      a: [0, yTop, 0],
      b: [p1[0], yTop, p1[1]],
      c: [p0[0], yTop, p0[1]],
      color: i % 2 === 0 ? '#cde6f6' : '#dceef9',
    })
    pushQuadTris(
      tris,
      [p0[0], yTop, p0[1]],
      [p1[0], yTop, p1[1]],
      [p1[0], yMid, p1[1]],
      [p0[0], yMid, p0[1]],
      '#9bc3de',
    )
  }

  const geom = buildVertexColoredGeometry(tris)
  ctx.trackDisposable(geom)
  return geom
}

/** Shared folded origami paper boat geometry (hull + central triangular paper sail). */
function createOrigamiBoatGeometry(ctx: ZoneBuildContext): THREE.BufferGeometry {
  const tris: Array<{
    a: readonly [number, number, number]
    b: readonly [number, number, number]
    c: readonly [number, number, number]
    color: string
  }> = []

  // Hull points: pointed bow (+X) and stern (-X), folded bevels along gunwales
  const bow: [number, number, number] = [0.46, 0.22, 0]
  const stern: [number, number, number] = [-0.46, 0.22, 0]
  const keelF: [number, number, number] = [0.24, 0.0, 0]
  const keelB: [number, number, number] = [-0.24, 0.0, 0]
  const portF: [number, number, number] = [0.22, 0.16, -0.22]
  const portB: [number, number, number] = [-0.22, 0.16, -0.22]
  const stbdF: [number, number, number] = [0.22, 0.16, 0.22]
  const stbdB: [number, number, number] = [-0.22, 0.16, 0.22]

  // Starboard (+Z) hull faces
  pushQuadTris(tris, stbdB, stbdF, keelF, keelB, '#f5eedc')
  tris.push({ a: stbdF, b: bow, c: keelF, color: '#faf4e6' })
  tris.push({ a: stern, b: stbdB, c: keelB, color: '#e5dac2' })
  // Port (-Z) hull faces
  pushQuadTris(tris, portF, portB, keelB, keelF, '#dce6f0')
  tris.push({ a: bow, b: portF, c: keelF, color: '#eaf1f8' })
  tris.push({ a: portB, b: stern, c: keelB, color: '#cad7e5' })
  // Inner folded deck floor
  pushQuadTris(tris, portB, portF, stbdF, stbdB, '#b8ccdf')

  // Iconic central folded paper peak (origami hat/sail)
  const peak: [number, number, number] = [0, 0.56, 0]
  const baseL: [number, number, number] = [-0.24, 0.12, 0]
  const baseR: [number, number, number] = [0.24, 0.12, 0]
  const baseS: [number, number, number] = [0, 0.14, 0.11]
  const baseP: [number, number, number] = [0, 0.14, -0.11]

  tris.push({ a: baseL, b: baseS, c: peak, color: '#fcf8ee' })
  tris.push({ a: baseS, b: baseR, c: peak, color: '#f3ebd8' })
  tris.push({ a: baseR, b: baseP, c: peak, color: '#e2ebf4' })
  tris.push({ a: baseP, b: baseL, c: peak, color: '#d4e2ee' })

  const geom = buildVertexColoredGeometry(tris)
  ctx.trackDisposable(geom)
  return geom
}

/** Shared serrated masking-tape pennant flag geometry (pivots at x=0 on its mast). */
function createPennantGeometry(ctx: ZoneBuildContext): THREE.BufferGeometry {
  const tris: Array<{
    a: readonly [number, number, number]
    b: readonly [number, number, number]
    c: readonly [number, number, number]
    color: string
  }> = []

  // Double-sided swallowtail tape pennant extending along +X from mast x=0
  const p0: [number, number, number] = [0, 0.14, 0]
  const p1: [number, number, number] = [0, -0.14, 0]
  const mid: [number, number, number] = [0.28, 0.02, 0.03]
  const tipTop: [number, number, number] = [0.54, 0.11, -0.02]
  const notch: [number, number, number] = [0.42, 0.0, 0.01]
  const tipBot: [number, number, number] = [0.52, -0.1, -0.02]

  // Front (+Z)
  tris.push({ a: p0, b: p1, c: mid, color: '#efe0b6' })
  tris.push({ a: p0, b: mid, c: tipTop, color: '#f5e7c2' })
  tris.push({ a: mid, b: notch, c: tipTop, color: '#e8d49e' })
  tris.push({ a: p1, b: tipBot, c: mid, color: '#e4cf98' })
  tris.push({ a: mid, b: tipBot, c: notch, color: '#dec78c' })
  // Back (-Z)
  tris.push({ a: p1, b: p0, c: mid, color: '#e2ce98' })
  tris.push({ a: mid, b: p0, c: tipTop, color: '#ebd8a6' })
  tris.push({ a: notch, b: mid, c: tipTop, color: '#dfc98f' })
  tris.push({ a: tipBot, b: p1, c: mid, color: '#d8c084' })
  tris.push({ a: tipBot, b: mid, c: notch, color: '#d2b97c' })

  const geom = buildVertexColoredGeometry(tris)
  ctx.trackDisposable(geom)
  return geom
}

/** Shared translucent octagonal tissue-paper spore halo ring (pulses on Side B). */
function createSporeHaloGeometry(ctx: ZoneBuildContext, hex: string): THREE.BufferGeometry {
  const tris: Array<{
    a: readonly [number, number, number]
    b: readonly [number, number, number]
    c: readonly [number, number, number]
    color: string
  }> = []
  const segs = 8
  const rIn = 0.24
  const rOut = 0.42
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2
    const a1 = ((i + 1) / segs) * Math.PI * 2
    const i0: [number, number, number] = [Math.cos(a0) * rIn, 0.02, Math.sin(a0) * rIn]
    const i1: [number, number, number] = [Math.cos(a1) * rIn, 0.02, Math.sin(a1) * rIn]
    const o0: [number, number, number] = [Math.cos(a0) * rOut, -0.02, Math.sin(a0) * rOut]
    const o1: [number, number, number] = [Math.cos(a1) * rOut, -0.02, Math.sin(a1) * rOut]
    pushQuadTris(tris, o0, i0, i1, o1, hex)
    pushQuadTris(tris, i0, o0, o1, i1, hex)
  }
  const geom = buildVertexColoredGeometry(tris)
  ctx.trackDisposable(geom)
  return geom
}

// ---------------------------------------------------------------------------
// Reusable craft-paper set-piece compositions
// ---------------------------------------------------------------------------

/** Layered deckle-cut rag-paper snowdrift bank (pure static chunked geometry). */
function addSnowdriftBank(kit: ZoneKit, x: number, y: number, z: number, w: number, d: number, rotY = 0): void {
  // Bottom cool frost ply + upper warm white rag-paper drift (flush stacked, y = bottom)
  kit.addFoldedCard(x, y, z, w, 0.06, d, rotY, '#d9e7f2', false)
  kit.addFoldedCard(x + 0.08, y + 0.055, z - 0.05, w * 0.78, 0.065, d * 0.72, rotY + 0.14, '#f6f3eb', false)
  kit.addFoldedCard(x - 0.06, y + 0.11, z + 0.04, w * 0.46, 0.055, d * 0.46, rotY - 0.18, '#fcfaf4', false)
}

interface PennantEntry {
  readonly mesh: THREE.Mesh
  readonly baseRotY: number
  readonly phase: number
}

/** Kraft-cardboard mountain cairn pinned with brass brads + fluttering masking-tape pennant. */
function addMountainCairn(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  pennantGeom: THREE.BufferGeometry,
  pennants: PennantEntry[],
  x: number,
  y: number,
  z: number,
  phase: number,
  rotY = 0.25,
): void {
  // Three graduated kraft-cardboard cairn stones + snow cap
  kit.addBox(x - 0.34, y, z - 0.32, x + 0.34, y + 0.22, z + 0.32, '#b99364', 'kraft')
  kit.addBox(x - 0.24, y + 0.22, z - 0.23, x + 0.24, y + 0.42, z + 0.23, '#c8a577', 'kraft')
  kit.addBox(x - 0.15, y + 0.42, z - 0.15, x + 0.15, y + 0.57, z + 0.15, '#f4efe2', 'paper')
  // Masking-tape cross strap & brass brads
  kit.addMaskingTape(x, y + 0.23, z + 0.32, 0.42, 0.09, 0.08, 0.4)
  kit.addBrassBrad(x - 0.18, y + 0.23, z + 0.18, 0.045)
  kit.addBrassBrad(x + 0.16, y + 0.43, z + 0.12, 0.04)
  // Thin kraft mast rising from cairn crown
  kit.addBox(x - 0.03, y + 0.56, z - 0.03, x + 0.03, y + 1.18, z + 0.03, '#8f6b42', 'kraft')
  kit.addBrassBrad(x, y + 1.19, z, 0.05)

  // Fluttering serrated masking-tape wind pennant
  const mesh = new THREE.Mesh(pennantGeom, ctx.materials.tape)
  mesh.position.set(x + 0.02, y + 1.04, z)
  mesh.rotation.y = rotY
  mesh.castShadow = true
  ctx.addDynamic(mesh)
  pennants.push({ mesh, baseRotY: rotY, phase })
}

/** Ochre kraft-sandpaper & cream cardstock brass-brad sun dial with folded origami gnomon. */
function addBrassSundial(kit: ZoneKit, x: number, y: number, z: number, scale = 1): void {
  const r = 0.46 * scale
  // Stepped warm ochre kraft plinth
  kit.addBox(x - r, y, z - r, x + r, y + 0.14 * scale, z + r, '#c79252', 'kraft')
  kit.addBox(x - r * 0.82, y + 0.14 * scale, z - r * 0.82, x + r * 0.82, y + 0.22 * scale, z + r * 0.82, '#f5ecd4', 'paper')
  // Masking tape corners securing the dial face
  kit.addMaskingTape(x - r * 0.72, y + 0.225 * scale, z - r * 0.72, 0.24 * scale, 0.07 * scale, Math.PI * 0.25)
  kit.addMaskingTape(x + r * 0.72, y + 0.225 * scale, z + r * 0.72, 0.24 * scale, 0.07 * scale, Math.PI * 0.25)
  // 8 radial brass-brad hour markers
  const bradR = r * 0.66
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    kit.addBrassBrad(x + Math.cos(a) * bradR, y + 0.23 * scale, z + Math.sin(a) * bradR, 0.042 * scale)
  }
  // Angled folded-cardboard gnomon fin pinned flush atop the dial face
  kit.addFoldedCard(x, y + 0.22 * scale, z - 0.04 * scale, 0.07 * scale, 0.42 * scale, 0.42 * scale, 0.0, '#dca55e', false)
  kit.addBrassBrad(x, y + 0.23 * scale, z + 0.18 * scale, 0.055 * scale)
}

interface SporeHaloEntry {
  readonly mesh: THREE.Mesh
  readonly baseY: number
  readonly phase: number
}

/** Translucent magenta/teal tissue-paper mushroom lamp with folded origami umbrella cap. */
function addSporeMushroomLamp(
  ctx: ZoneBuildContext,
  kit: ZoneKit,
  haloGeom: THREE.BufferGeometry,
  halos: SporeHaloEntry[],
  x: number,
  y: number,
  z: number,
  tone: 'magenta' | 'teal',
  height: number,
  phase: number,
): void {
  const color = tone === 'magenta' ? '#ff4ec4' : '#32efd4'
  const capCol = tone === 'magenta' ? '#c8349c' : '#1b9e96'
  const rimCol = tone === 'magenta' ? '#f7b2e6' : '#aef9ec'

  kit.addTissueLamp({
    x,
    z,
    y,
    height,
    radius: 0.24,
    color,
    pole: true,
    lightRadius: 0,
    lightAlpha: 0,
  })
  // Layered origami umbrella cap cards crowning the tissue lamp flush atop shadeTop
  const capY = y + height + 0.015
  kit.addFoldedCard(x, capY, z, 0.76, 0.08, 0.76, 0.35, capCol, false)
  kit.addFoldedCard(x, capY + 0.075, z, 0.52, 0.07, 0.52, -0.25, rimCol, false)
  kit.addBrassBrad(x, capY + 0.15, z, 0.05)

  // Subtle Side-B pulsing translucent vellum spore halo under the cap
  const halo = new THREE.Mesh(haloGeom, ctx.materials.tissue)
  halo.position.set(x, capY - 0.1, z)
  ctx.addDynamic(halo)
  halos.push({ mesh: halo, baseY: capY - 0.1, phase })

  ctx.addLight({
    x,
    y: z,
    r: 4.2,
    color,
    a: 0.58,
    z: capY,
    pulseAmp: 0.22,
    pulseHz: 0.85,
    phase,
    sideBBoost: 1.65,
  })
}

/** Graph-paper / kraft drafting blueprint corner pinned with masking tape & brass brad. */
function addBlueprintCorner(kit: ZoneKit, x: number, y: number, z: number, cornerSignX: 1 | -1): void {
  // Kraft backing sheet + crisp cream graph-paper blueprint corner tab
  kit.addBox(x - 0.34, y, z - 0.34, x + 0.34, y + 0.035, z + 0.34, '#c4a272', 'kraft')
  kit.addBox(x - 0.28, y + 0.035, z - 0.28, x + 0.28, y + 0.06, z + 0.28, '#eff4ec', 'paper')
  // Diagonal serrated masking-tape strip pinning the corner
  kit.addMaskingTape(x, y + 0.072, z, 0.54, 0.11, cornerSignX * Math.PI * 0.25)
  kit.addBrassBrad(x + cornerSignX * 0.14, y + 0.075, z - 0.14, 0.045)
}

// ---------------------------------------------------------------------------
// 1. SETER FELL (`seterfell`, `fellcave`)
// ---------------------------------------------------------------------------

function buildSeterFell(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const weatherTex = createCrtGraphicTexture(ctx, 'weather')
  const pennantGeom = createPennantGeometry(ctx)
  const pennants: PennantEntry[] = []

  // 1a. Origami alpine peaks perched along the northern cliff wall (#, y=1..2)
  const peaks: Array<[number, number, number, 'pyramid' | 'spire']> = [
    [7.5, 1.5, 1.35, 'pyramid'],
    [14.5, 1.5, 1.55, 'spire'],
    [33.5, 1.8, 1.6, 'pyramid'],
    [43.5, 1.6, 1.45, 'spire'],
    [53.5, 1.8, 1.65, 'pyramid'],
    [63.5, 1.8, 1.4, 'spire'],
  ]
  for (const [x, z, scale, kind] of peaks) {
    if (!isWallTile(ctx, Math.floor(x), Math.floor(z))) continue
    kit.addOrigamiMonument({
      x,
      z,
      y: wh,
      scale,
      rotY: (x * 0.37) % 1.2,
      kind,
      color: '#f5f2ea',
      accentColor: '#bdd8ec',
      glowColor: '#ffe29c',
    })
  }

  // 1b. Layered white deckle-cut rag-paper snowdrifts on northern & cairn-ridge cliffs
  const drifts: Array<[number, number, number, number, number]> = [
    [4.5, 2.5, 1.7, 1.0, 0.12],
    [11.5, 2.5, 2.0, 1.1, -0.15],
    [37.5, 2.5, 1.9, 1.1, 0.08],
    [47.5, 2.5, 2.1, 1.0, -0.1],
    [58.5, 2.5, 1.8, 1.1, 0.16],
    [28.0, 12.5, 1.4, 0.9, 0.05],
    [39.5, 12.5, 1.8, 0.95, -0.08],
    [53.5, 12.5, 1.6, 0.9, 0.1],
  ]
  for (const [x, z, w, d, rotY] of drifts) {
    if (!isWallTile(ctx, Math.floor(x), Math.floor(z))) continue
    addSnowdriftBank(kit, x, wh, z, w, d, rotY)
  }

  // 1c. Kraft-cardboard mountain cairns pinned with brass brads + fluttering tape pennants
  const cairns: Array<[number, number, number]> = [
    [19.5, 2.5, 0.0],   // West shoulder of Yule Fjord pass
    [27.5, 2.5, 1.1],   // East shoulder of Yule Fjord pass
    [26.5, 12.5, 2.2],  // West Cairn Ridge escarpment
    [32.5, 12.5, 3.3],  // East of Cairn Ridge pass road
    [42.5, 12.5, 4.4],  // Overlooking Big Seter yard
    [41.5, 50.5, 5.1],  // South gate west shoulder
    [49.5, 50.5, 0.7],  // South gate east shoulder
  ]
  for (const [x, z, phase] of cairns) {
    if (!isWallTile(ctx, Math.floor(x), Math.floor(z))) continue
    addMountainCairn(ctx, kit, pennantGeom, pennants, x, wh, z, phase, 0.2 + phase * 0.12)
  }

  // 1d. Warm amber CRT mountain weather-station beacons + spinning cassette wind-loggers
  const stations: Array<{ x: number; z: number; cx: number; cz: number; rotY: number }> = [
    // North pass weather station overlooking Yule Fjord route
    { x: 18.0, z: 2.5, cx: 16.6, cz: 2.5, rotY: 0.18 },
    // Cairn Ridge main weather station overlooking Big Seter
    { x: 35.5, z: 12.5, cx: 36.9, cz: 12.5, rotY: 0.0 },
    // East lookout weather station overlooking Troll Humps
    { x: 50.5, z: 12.5, cx: 51.8, cz: 12.5, rotY: -0.2 },
    // South fell-gate weather beacon flanking the gate arch
    { x: 42.8, z: 50.5, cx: 48.2, cz: 50.5, rotY: 0.12 },
  ]
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i]!
    if (!isWallTile(ctx, Math.floor(st.x), Math.floor(st.z))) continue
    kit.addCrtMonitor({
      x: st.x,
      z: st.z,
      y: wh,
      rotY: st.rotY,
      scale: 0.92,
      screenColor: '#ffaa33',
      bezelColor: '#26232d',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: weatherTex,
    })
    ctx.addLight({
      x: st.x,
      y: st.z,
      r: 4.8,
      color: '#ffaa38',
      a: 0.72,
      z: wh + 0.65,
      fire: true,
      pulseAmp: 0.14,
      pulseHz: 0.65,
      phase: i * 1.4,
      sideBBoost: 1.5,
    })
    if (isWallTile(ctx, Math.floor(st.cx), Math.floor(st.cz))) {
      kit.addCassette({
        x: st.cx,
        z: st.cz,
        y: wh,
        rotY: st.rotY - 0.25,
        scale: 0.85,
        stance: 'angled',
        shellColor: '#3a2d24',
        labelColor: '#f4ead4',
        accentColor: '#ff9d2e',
        spinSpeed: 1.7 + i * 0.25,
        sideLabel: i % 2 === 0 ? 'A' : 'B',
      })
      // Connect wind-logger cassette to CRT antenna (for south gate, arches high over arch!)
      const highSpan = Math.abs(st.cx - st.x) > 3.5
      kit.addTapeRibbon({
        x0: st.x,
        y0: wh + (highSpan ? 1.25 : 0.92),
        z0: st.z,
        x1: st.cx,
        y1: wh + (highSpan ? 1.25 : 0.78),
        z1: st.cz,
        sag: highSpan ? 0.26 : 0.18,
        width: 0.055,
        segments: 12,
      })
    }
  }

  // Overhead magnetic weather-sensor tape arching high over the Yule Fjord pass
  if (isWallTile(ctx, 19, 2) && isWallTile(ctx, 27, 2)) {
    kit.addTapeRibbon({
      x0: 19.5,
      y0: wh + 1.15,
      z0: 2.5,
      x1: 27.5,
      y1: wh + 1.15,
      z1: 2.5,
      sag: 0.34,
      width: 0.055,
      segments: 14,
    })
  }

  // 1e. Delicate floating snow-paper drift pads on the two tarns (pure `~` water)
  for (const [wx, wz] of [[9.5, 5.5], [20.5, 45.5]] as const) {
    if (!isWaterTile(ctx, Math.floor(wx), Math.floor(wz))) continue
    const wy = ctx.groundY(wx, wz)
    kit.addFoldedCard(wx, wy + 0.03, wz, 0.9, 0.04, 0.7, 0.4, '#eef4f8', false)
  }

  // Batched zero-allocation 12 fps flutter animator for all cairn masking-tape pennants
  if (pennants.length > 0) {
    ctx.addAnimator((u) => {
      if (u.reduced) return
      const t = u.stopTime
      for (let i = 0; i < pennants.length; i++) {
        const p = pennants[i]!
        p.mesh.rotation.y = p.baseRotY + Math.sin(t * 4.2 + p.phase) * 0.24
        p.mesh.rotation.z = Math.sin(t * 5.8 + p.phase * 1.3) * 0.08
      }
    })
  }
}

function buildFellCave(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const weatherTex = createCrtGraphicTexture(ctx, 'weather')

  // North wall top (y=0.5, height=1.48): Pantry stocktaking CRT + dual cassettes + tape ribbon
  kit.addCrtMonitor({
    x: 7.5,
    z: 0.5,
    y: wh,
    rotY: 0,
    scale: 0.85,
    screenColor: '#ffaa38',
    bezelColor: '#28232d',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.68,
    screenMap: weatherTex,
  })
  kit.addCassette({
    x: 4.5,
    z: 0.5,
    y: wh,
    rotY: 0.2,
    scale: 0.78,
    stance: 'upright',
    shellColor: '#c9a678',
    labelColor: '#f6eedb',
    accentColor: '#ff9d2e',
    spinSpeed: 1.5,
    sideLabel: 'A',
  })
  kit.addCassette({
    x: 10.5,
    z: 0.5,
    y: wh,
    rotY: -0.2,
    scale: 0.78,
    stance: 'upright',
    shellColor: '#3a2d24',
    labelColor: '#f6eedb',
    accentColor: '#ff9d2e',
    spinSpeed: -1.5,
    sideLabel: 'B',
  })
  kit.addTapeRibbon({ x0: 4.5, y0: wh + 0.68, z0: 0.5, x1: 7.5, y1: wh + 0.85, z1: 0.5, sag: 0.16, width: 0.05 })
  kit.addTapeRibbon({ x0: 7.5, y0: wh + 0.85, z0: 0.5, x1: 10.5, y1: wh + 0.68, z1: 0.5, sag: 0.16, width: 0.05 })

  // Warm kraft snow-seam masking tape + brass brads at north corners + tissue lamps on side walls
  addBlueprintCorner(kit, 0.5, wh, 0.5, 1)
  addBlueprintCorner(kit, 15.5, wh, 0.5, -1)
  kit.addTissueLamp({ x: 0.5, z: 4.5, y: wh, height: 0.72, radius: 0.2, color: '#ffbe5c', pole: true, lightRadius: 3.6, lightAlpha: 0.55 })
  kit.addTissueLamp({ x: 15.5, z: 4.5, y: wh, height: 0.72, radius: 0.2, color: '#ffbe5c', pole: true, lightRadius: 3.6, lightAlpha: 0.55 })
}

// ---------------------------------------------------------------------------
// 2. YULE FJORD (`yulefjord`, `seacave`)
// ---------------------------------------------------------------------------

interface BobbingEntry {
  readonly mesh: THREE.Mesh
  readonly baseY: number
  readonly baseRotZ: number
  readonly phase: number
  readonly ampY: number
  readonly ampRoll: number
}

function buildYuleFjord(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const radarTex = createCrtGraphicTexture(ctx, 'radar')
  const floeGeom = createIceFloeGeometry(ctx)
  const boatGeom = createOrigamiBoatGeometry(ctx)
  const bobbers: BobbingEntry[] = []

  // 2a. Layered pale-blue & cream cut-paper ice floes bobbing gently in pure fjord water (~)
  const floeSpots: Array<[number, number, number, number]> = [
    [4.5, 11.5, 1.25, 0.3],
    [14.5, 11.5, 1.35, 1.1],
    [19.5, 14.5, 1.15, 2.0],
    [22.5, 11.5, 1.05, 2.8],
    [30.5, 11.5, 1.3, 0.6],
    [39.5, 12.5, 1.2, 1.7],
    [44.5, 10.5, 1.4, 2.4],
    [50.5, 11.5, 1.15, 3.5],
    [54.5, 15.5, 1.25, 4.1],
    [3.5, 17.5, 1.1, 4.9],
    [15.5, 17.5, 1.05, 5.4],
    [41.5, 16.5, 1.2, 0.9],
    [5.5, 22.5, 1.0, 1.9],
    [49.5, 15.5, 1.1, 3.1],
  ]
  for (let i = 0; i < floeSpots.length; i++) {
    const [fx, fz, sc, rotY] = floeSpots[i]!
    if (!isWaterTile(ctx, Math.floor(fx), Math.floor(fz))) continue
    const baseY = ctx.groundY(fx, fz) + 0.025
    const mesh = new THREE.Mesh(floeGeom, ctx.materials.paper)
    mesh.position.set(fx, baseY, fz)
    mesh.rotation.y = rotY
    mesh.scale.set(sc, 1, sc * (0.85 + (i % 3) * 0.12))
    mesh.receiveShadow = true
    mesh.castShadow = true
    ctx.addDynamic(mesh)
    bobbers.push({ mesh, baseY, baseRotZ: 0, phase: i * 0.73, ampY: 0.032, ampRoll: 0.026 })
  }

  // 2b. Folded origami paper boats gently bobbing off the harbour & stilts piers (pure ~)
  const boatSpots: Array<[number, number, number]> = [
    [23.6, 16.5, 0.25],
    [28.4, 18.5, -0.45],
    [32.5, 15.5, 0.6],
    [48.5, 14.5, -0.2],
  ]
  for (let i = 0; i < boatSpots.length; i++) {
    const [bx, bz, rotY] = boatSpots[i]!
    if (!isWaterTile(ctx, Math.floor(bx), Math.floor(bz))) continue
    const baseY = ctx.groundY(bx, bz) + 0.03
    const mesh = new THREE.Mesh(boatGeom, ctx.materials.paper)
    mesh.position.set(bx, baseY, bz)
    mesh.rotation.y = rotY
    mesh.scale.setScalar(1.05)
    mesh.castShadow = true
    mesh.receiveShadow = true
    ctx.addDynamic(mesh)
    bobbers.push({ mesh, baseY, baseRotZ: 0, phase: 1.3 + i * 1.15, ampY: 0.042, ampRoll: 0.065 })
  }

  // 2c. Folded origami harbour beacon on a water crib west of the ferry pier mouth (23.5, 13.5)
  if (isWaterTile(ctx, 23, 13)) {
    const wy = ctx.groundY(23.5, 13.5)
    kit.addBox(23.0, wy - 0.15, 13.0, 24.0, wy + 0.26, 14.0, '#785a40', 'kraft')
    kit.addMaskingTape(23.5, wy + 0.27, 13.95, 0.65, 0.09, 0.0)
    kit.addBrassBrad(23.15, wy + 0.27, 13.15, 0.045)
    kit.addBrassBrad(23.85, wy + 0.27, 13.85, 0.045)
    kit.addOrigamiMonument({
      x: 23.5,
      z: 13.5,
      y: wy + 0.26,
      rotY: 0.15,
      scale: 1.15,
      kind: 'beacon',
      color: '#eef4f8',
      accentColor: '#c94a3c',
      glowColor: '#42ff96',
    })
    ctx.addLight({
      x: 23.5,
      y: 13.5,
      r: 4.8,
      color: '#42ff96',
      a: 0.55,
      z: wy + 1.5,
      pulseAmp: 0.24,
      pulseHz: 0.6,
      phase: 0.2,
      sideBBoost: 1.5,
    })
  }

  // Second coastal origami beacon overlooking the Ice Flats on the north cliff (#)
  if (isWallTile(ctx, 59, 8)) {
    kit.addOrigamiMonument({
      x: 59.5,
      z: 8.5,
      y: wh,
      rotY: -0.2,
      scale: 1.05,
      kind: 'beacon',
      color: '#e6f1f8',
      accentColor: '#3a7fb8',
      glowColor: '#66f2ff',
    })
  }

  // 2d. Green-phosphor CRT harbour radar monitor + cassette foghorn deck on a pier piling (27.55, 14.6..15.8)
  if (isWaterTile(ctx, 27, 14) && isWaterTile(ctx, 27, 15)) {
    const wy = ctx.groundY(27.5, 15.0)
    const deckY = wy + 0.32
    // Kraft-timber piling deck standing in water right beside the ferry pier (col 26)
    kit.addBox(27.08, wy - 0.18, 14.1, 28.05, deckY, 16.25, '#6e523a', 'kraft')
    kit.addBox(27.14, deckY, 14.16, 27.99, deckY + 0.04, 16.19, '#e7dec9', 'paper')
    kit.addBrassBrad(27.22, deckY + 0.05, 14.25, 0.045)
    kit.addBrassBrad(27.9, deckY + 0.05, 16.1, 0.045)

    // Green-phosphor CRT harbour radar monitor
    kit.addCrtMonitor({
      x: 27.55,
      z: 14.65,
      y: deckY + 0.04,
      rotY: -0.45,
      scale: 0.92,
      screenColor: '#36ff88',
      bezelColor: '#1d2926',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: radarTex,
    })
    // Cassette foghorn deck right beside the radar monitor
    kit.addCassette({
      x: 27.55,
      z: 15.75,
      y: deckY + 0.04,
      rotY: -0.35,
      scale: 0.82,
      stance: 'angled',
      shellColor: '#1e2f35',
      labelColor: '#e4f0e8',
      accentColor: '#36ff88',
      spinSpeed: 1.45,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({
      x0: 27.55,
      y0: deckY + 0.98,
      z0: 14.65,
      x1: 27.55,
      y1: deckY + 0.68,
      z1: 15.75,
      sag: 0.14,
      width: 0.055,
    })
    ctx.addLight({
      x: 27.55,
      y: 14.8,
      r: 4.8,
      color: '#36ff88',
      a: 0.74,
      z: deckY + 0.7,
      pulseAmp: 0.18,
      pulseHz: 0.8,
      phase: 0.5,
      sideBBoost: 1.55,
    })
  }

  // Far-shore cliff green-phosphor CRT ice-radar station (# row 8 cols 66..68)
  if (isWallTile(ctx, 66, 8) && isWallTile(ctx, 68, 8)) {
    kit.addCrtMonitor({
      x: 66.5,
      z: 8.5,
      y: wh,
      rotY: 0.1,
      scale: 0.88,
      screenColor: '#36ff88',
      bezelColor: '#1d2926',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.4,
      lightAlpha: 0.7,
      screenMap: radarTex,
    })
    kit.addCassette({
      x: 68.0,
      z: 8.5,
      y: wh,
      rotY: -0.2,
      scale: 0.78,
      stance: 'upright',
      shellColor: '#24343c',
      labelColor: '#e4f0e8',
      accentColor: '#36ff88',
      spinSpeed: 1.35,
      sideLabel: 'A',
    })
    kit.addTapeRibbon({
      x0: 66.5,
      y0: wh + 0.9,
      z0: 8.5,
      x1: 68.0,
      y1: wh + 0.72,
      z1: 8.5,
      sag: 0.15,
      width: 0.05,
    })
  }

  // 2e. Side A / Side B Cassette-CRT Markers framing the Old Skerry view-block puzzle (`yulefjord.skerry`)
  // Jetty runs along col 9 (□ at 9,18; ◇ at 9,21; chest U at 9,13). Place markers strictly in pure `~` water!
  if (isWaterTile(ctx, 7, 18) && isWaterTile(ctx, 11, 21)) {
    const wyA = ctx.groundY(7.3, 18.5)
    const deckA = wyA + 0.34
    // Side A Craft-Paper Cassette Piling (west of □ block)
    kit.addBox(6.85, wyA - 0.18, 18.05, 7.75, deckA, 18.95, '#b69062', 'kraft')
    kit.addBox(6.92, deckA, 18.12, 7.68, deckA + 0.04, 18.88, '#f6efdd', 'paper')
    kit.addMaskingTape(7.3, deckA + 0.05, 18.88, 0.56, 0.09, 0)
    kit.addBrassBrad(7.0, deckA + 0.05, 18.2, 0.045)
    kit.addBrassBrad(7.6, deckA + 0.05, 18.8, 0.045)
    kit.addCassette({
      x: 7.3,
      z: 18.5,
      y: deckA + 0.04,
      rotY: 0.42,
      scale: 0.96,
      stance: 'upright',
      shellColor: '#e9dcc0',
      labelColor: '#faf4e6',
      accentColor: '#2eb5d4',
      spinSpeed: 1.4,
      sideLabel: 'A',
    })
    ctx.addLight({
      x: 7.3,
      y: 18.5,
      r: 3.8,
      color: '#7ce8ff',
      a: 0.48,
      z: deckA + 0.75,
      pulseAmp: 0.12,
      pulseHz: 0.7,
      phase: 0.0,
      sideBBoost: 0.7,
    })

    // Side B Neon-CRT Piling (east of ◇ block)
    const wyB = ctx.groundY(11.6, 21.5)
    const deckB = wyB + 0.34
    kit.addBox(11.1, wyB - 0.18, 20.0, 12.1, deckB, 22.0, '#2a2438', 'crtBezel')
    kit.addBox(11.18, deckB, 20.08, 12.02, deckB + 0.04, 21.92, '#3d3452', 'paper')
    kit.addCrtMonitor({
      x: 11.6,
      z: 21.45,
      y: deckB + 0.04,
      rotY: -0.42,
      scale: 0.9,
      screenColor: '#ff52b8',
      bezelColor: '#1b1628',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: radarTex,
    })
    kit.addCassette({
      x: 11.6,
      z: 20.42,
      y: deckB + 0.04,
      rotY: -0.35,
      scale: 0.78,
      stance: 'angled',
      shellColor: '#1f1a2e',
      labelColor: '#f4e6f5',
      accentColor: '#ff52b8',
      spinSpeed: -1.8,
      sideLabel: 'B',
    })
    ctx.addLight({
      x: 11.6,
      y: 21.45,
      r: 4.4,
      color: '#ff52b8',
      a: 0.7,
      z: deckB + 0.75,
      pulseAmp: 0.2,
      pulseHz: 1.0,
      phase: 1.6,
      sideBBoost: 1.75,
    })

    // Overhead catenary magnetic cassette-tape ribbons framing the skerry polarity jetty
    kit.addTapeRibbon({
      x0: 7.3,
      y0: deckA + 1.05,
      z0: 18.5,
      x1: 8.5,
      y1: 2.0,
      z1: 13.5,
      sag: 0.28,
      width: 0.055,
      segments: 12,
    })
    kit.addTapeRibbon({
      x0: 11.6,
      y0: deckB + 1.1,
      z0: 21.45,
      x1: 10.5,
      y1: 2.0,
      z1: 13.5,
      sag: 0.34,
      width: 0.055,
      segments: 14,
    })
  }

  // Batched zero-allocation 12 fps bobbing animator for all ice floes & origami paper boats
  if (bobbers.length > 0) {
    ctx.addAnimator((u) => {
      if (u.reduced) return
      const t = u.stopTime
      for (let i = 0; i < bobbers.length; i++) {
        const b = bobbers[i]!
        b.mesh.position.y = b.baseY + Math.sin(t * 1.45 + b.phase) * b.ampY
        b.mesh.rotation.z = b.baseRotZ + Math.sin(t * 1.15 + b.phase * 1.7) * b.ampRoll
      }
    })
  }
}

function buildSeaCave(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const radarTex = createCrtGraphicTexture(ctx, 'radar')
  const floeGeom = createIceFloeGeometry(ctx)
  const bobbers: BobbingEntry[] = []

  // Miniature bobbing ice floes in the western cave tide pool (~)
  for (const [fx, fz, sc, ph] of [[3.5, 3.5, 0.9, 0.4], [2.5, 6.0, 0.78, 2.1]] as const) {
    if (!isWaterTile(ctx, Math.floor(fx), Math.floor(fz))) continue
    const baseY = ctx.groundY(fx, fz) + 0.025
    const mesh = new THREE.Mesh(floeGeom, ctx.materials.paper)
    mesh.position.set(fx, baseY, fz)
    mesh.rotation.y = ph
    mesh.scale.setScalar(sc)
    ctx.addDynamic(mesh)
    bobbers.push({ mesh, baseY, baseRotZ: 0, phase: ph, ampY: 0.028, ampRoll: 0.024 })
  }

  // North rock wall top (y=0.6, height=1.16): CRT tide-recorder + echo cassette + tissue lantern
  kit.addCrtMonitor({
    x: 7.5,
    z: 0.65,
    y: wh,
    rotY: 0,
    scale: 0.85,
    screenColor: '#36ff88',
    bezelColor: '#1b2826',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.4,
    lightAlpha: 0.7,
    screenMap: radarTex,
  })
  kit.addCassette({
    x: 5.4,
    z: 0.65,
    y: wh,
    rotY: 0.25,
    scale: 0.78,
    stance: 'upright',
    shellColor: '#1e3038',
    labelColor: '#e4f2ee',
    accentColor: '#36ff88',
    spinSpeed: 1.5,
    sideLabel: 'B',
  })
  kit.addTissueLamp({
    x: 10.6,
    z: 0.65,
    y: wh,
    height: 0.75,
    radius: 0.22,
    color: '#66f0e8',
    pole: true,
    lightRadius: 4.0,
    lightAlpha: 0.6,
  })
  kit.addTapeRibbon({ x0: 5.4, y0: wh + 0.7, z0: 0.65, x1: 7.5, y1: wh + 0.88, z1: 0.65, sag: 0.14, width: 0.05 })
  kit.addTapeRibbon({ x0: 7.5, y0: wh + 0.88, z0: 0.65, x1: 10.6, y1: wh + 0.76, z1: 0.65, sag: 0.18, width: 0.05 })

  // Frost origami crystals perched on side rock walls
  kit.addOrigamiMonument({ x: 0.5, z: 1.5, y: wh, scale: 0.75, kind: 'crystal', color: '#cde8f6', accentColor: '#f6f2e8', glowColor: '#5cf0ff' })
  kit.addOrigamiMonument({ x: 15.5, z: 1.5, y: wh, scale: 0.75, kind: 'crystal', color: '#cde8f6', accentColor: '#f6f2e8', glowColor: '#5cf0ff' })

  if (bobbers.length > 0) {
    ctx.addAnimator((u) => {
      if (u.reduced) return
      const t = u.stopTime
      for (let i = 0; i < bobbers.length; i++) {
        const b = bobbers[i]!
        b.mesh.position.y = b.baseY + Math.sin(t * 1.4 + b.phase) * b.ampY
        b.mesh.rotation.z = b.baseRotZ + Math.sin(t * 1.1 + b.phase * 1.6) * b.ampRoll
      }
    })
  }
}

// ---------------------------------------------------------------------------
// 3. THE SPORELIGHT (`sporelight`, `sporeunder`)
// ---------------------------------------------------------------------------

function buildSporelight(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const bioTex = createCrtGraphicTexture(ctx, 'bio')
  const haloMagenta = createSporeHaloGeometry(ctx, '#ff68d0')
  const haloTeal = createSporeHaloGeometry(ctx, '#4ef8df')
  const halos: SporeHaloEntry[] = []

  // 3a. Translucent glowing magenta/teal tissue-paper & vellum mushroom lamps
  const lamps: Array<{ x: number; z: number; tone: 'magenta' | 'teal'; h: number; mode: 'margin' | 'wall' | 'water' }> = [
    // Gate Road forest margins (T)
    { x: 6.5, z: 50.2, tone: 'teal', h: 1.1, mode: 'margin' },
    { x: 12.5, z: 50.2, tone: 'magenta', h: 1.15, mode: 'margin' },
    { x: 1.5, z: 42.5, tone: 'magenta', h: 1.2, mode: 'margin' },
    { x: 26.5, z: 45.5, tone: 'teal', h: 1.1, mode: 'margin' },
    // Clinker Ridge cliff (#)
    { x: 34.5, z: 12.5, tone: 'magenta', h: 0.92, mode: 'wall' },
    { x: 44.5, z: 12.5, tone: 'teal', h: 0.96, mode: 'wall' },
    // Steamhouse Pond water margins (~ well off islands & hookshot lines)
    { x: 33.5, z: 20.5, tone: 'teal', h: 1.05, mode: 'water' },
    { x: 31.5, z: 24.5, tone: 'magenta', h: 1.0, mode: 'water' },
    { x: 47.5, z: 20.5, tone: 'teal', h: 1.05, mode: 'water' },
    { x: 33.5, z: 28.5, tone: 'magenta', h: 0.98, mode: 'water' },
    // Clean Well & Stillsand south exit margins (T)
    { x: 50.5, z: 36.5, tone: 'teal', h: 1.1, mode: 'margin' },
    { x: 78.5, z: 35.5, tone: 'magenta', h: 1.15, mode: 'margin' },
    { x: 56.5, z: 49.5, tone: 'teal', h: 1.05, mode: 'margin' },
    { x: 61.5, z: 50.2, tone: 'magenta', h: 1.1, mode: 'margin' },
  ]
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i]!
    const col = Math.floor(l.x)
    const row = Math.floor(l.z)
    if (l.mode === 'wall' && !isWallTile(ctx, col, row)) continue
    if (l.mode === 'water' && !isWaterTile(ctx, col, row)) continue
    if (l.mode === 'margin' && !isMarginSolid(ctx, col, row)) continue
    const baseY = l.mode === 'wall' ? wh : ctx.groundY(l.x, l.z)
    if (l.mode === 'water') {
      // Small mossy kraft lily pad base in water
      kit.addBox(l.x - 0.34, baseY - 0.14, l.z - 0.34, l.x + 0.34, baseY + 0.08, l.z + 0.34, '#364d52', 'kraft')
    }
    addSporeMushroomLamp(
      ctx,
      kit,
      l.tone === 'magenta' ? haloMagenta : haloTeal,
      halos,
      l.x,
      l.mode === 'water' ? baseY + 0.08 : baseY,
      l.z,
      l.tone,
      l.h,
      i * 0.85,
    )
  }

  // 3b. Origami spore-spires along forest cliffs & ridge margins
  const spires: Array<[number, number, string, string, boolean]> = [
    [23.5, 20.5, '#9d42c8', '#ff64d0', false],
    [48.5, 12.5, '#259e98', '#52fce4', true],
    [27.5, 40.5, '#9d42c8', '#ff64d0', false],
    [75.5, 25.5, '#259e98', '#52fce4', false],
    [2.5, 26.5, '#8c3ab8', '#f57ae0', false],
    [52.5, 4.5, '#2a9c96', '#58f8e0', false],
  ]
  for (const [sx, sz, color, glow, onWall] of spires) {
    const col = Math.floor(sx)
    const row = Math.floor(sz)
    if (onWall ? !isWallTile(ctx, col, row) : !isMarginSolid(ctx, col, row)) continue
    kit.addOrigamiMonument({
      x: sx,
      z: sz,
      y: onWall ? wh : ctx.groundY(sx, sz),
      rotY: (sx * 0.29) % 1.4,
      scale: 1.2,
      kind: 'spire',
      color,
      accentColor: '#f3ebdc',
      glowColor: glow,
    })
  }

  // 3c. Eerie overgrown CRT bio-monitors wrapped in magnetic cassette-tape mycelium ribbons
  // (1) Ridge Bio-Monitor on # cliff (37.5, 12.5) overlooking Steamhouse & Ola's Windmill pass
  if (isWallTile(ctx, 37, 12) && isWallTile(ctx, 36, 12)) {
    kit.addCrtMonitor({
      x: 37.5,
      z: 12.5,
      y: wh,
      rotY: 0.12,
      scale: 0.96,
      screenColor: '#ff4ec8',
      bezelColor: '#1f162a',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: bioTex,
    })
    kit.addCassette({
      x: 36.1,
      z: 12.5,
      y: wh,
      rotY: 0.3,
      scale: 0.84,
      stance: 'angled',
      shellColor: '#241832',
      labelColor: '#f4e6f5',
      accentColor: '#3ef4d8',
      spinSpeed: 1.3,
      sideLabel: 'B',
    })
    // Tangled mycelium tape ribbons draping over the cliff & high across the ridge pass (x=39..40)
    kit.addTapeRibbon({ x0: 34.5, y0: wh + 0.92, z0: 12.5, x1: 37.5, y1: wh + 1.05, z1: 12.5, sag: 0.24, width: 0.055 })
    kit.addTapeRibbon({ x0: 36.1, y0: wh + 0.65, z0: 12.5, x1: 37.5, y1: wh + 0.95, z1: 12.5, sag: 0.14, width: 0.05 })
    kit.addTapeRibbon({ x0: 37.5, y0: wh + 1.1, z0: 12.5, x1: 44.5, y1: wh + 1.05, z1: 12.5, sag: 0.32, width: 0.06, segments: 14 })
    ctx.addLight({
      x: 37.5,
      y: 12.5,
      r: 5.2,
      color: '#ff4ec8',
      a: 0.72,
      z: wh + 0.8,
      pulseAmp: 0.26,
      pulseHz: 0.95,
      phase: 0.4,
      sideBBoost: 1.85,
    })
  }

  // (2) Steamhouse Pond Bio-Monitor on a mossy water piling north-west of the bathhouse (~ 35.2, 19.2)
  if (isWaterTile(ctx, 35, 19) && isWaterTile(ctx, 34, 19)) {
    const wy = ctx.groundY(35.2, 19.2)
    const deckY = wy + 0.3
    kit.addBox(33.4, wy - 0.16, 18.7, 35.8, deckY, 19.7, '#342742', 'kraft')
    kit.addCrtMonitor({
      x: 35.2,
      z: 19.2,
      y: deckY,
      rotY: -0.25,
      scale: 0.9,
      screenColor: '#3af2d8',
      bezelColor: '#1a1526',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: bioTex,
    })
    kit.addCassette({
      x: 33.9,
      z: 19.2,
      y: deckY,
      rotY: 0.35,
      scale: 0.8,
      stance: 'upright',
      shellColor: '#1f192d',
      labelColor: '#dff8f4',
      accentColor: '#ff4ec8',
      spinSpeed: -1.6,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({ x0: 33.9, y0: deckY + 0.72, z0: 19.2, x1: 35.2, y1: deckY + 0.95, z1: 19.2, sag: 0.16, width: 0.05 })
    kit.addTapeRibbon({ x0: 35.2, y0: deckY + 0.95, z0: 19.2, x1: 33.5, y1: wy + 1.15, z1: 20.5, sag: 0.22, width: 0.055 })
    ctx.addLight({
      x: 35.2,
      y: 19.2,
      r: 4.8,
      color: '#3af2d8',
      a: 0.7,
      z: deckY + 0.8,
      pulseAmp: 0.24,
      pulseHz: 1.05,
      phase: 1.9,
      sideBBoost: 1.8,
    })
  }

  // (3) Root Hollow Bio-Monitor on the tree wall (T at 34,40 & 36,40) with overhead mycelium arch to (42,40)
  if (isMarginSolid(ctx, 34, 40) && isMarginSolid(ctx, 36, 40)) {
    const gy = ctx.groundY(34.5, 40.5)
    kit.addBox(34.05, gy, 40.05, 34.95, gy + 0.65, 40.95, '#3b2b48', 'kraft')
    kit.addCrtMonitor({
      x: 34.5,
      z: 40.5,
      y: gy + 0.65,
      rotY: 0.18,
      scale: 0.9,
      screenColor: '#ff52cc',
      bezelColor: '#1b1428',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: bioTex,
    })
    kit.addCassette({
      x: 36.0,
      z: 40.5,
      y: gy + 0.45,
      rotY: -0.2,
      scale: 0.8,
      stance: 'upright',
      shellColor: '#261a36',
      labelColor: '#f5e8f8',
      accentColor: '#ff52cc',
      spinSpeed: 1.5,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({ x0: 34.5, y0: gy + 1.65, z0: 40.5, x1: 42.5, y1: gy + 1.95, z1: 40.5, sag: 0.35, width: 0.06, segments: 14 })
    ctx.addLight({
      x: 34.5,
      y: 40.5,
      r: 4.6,
      color: '#ff52cc',
      a: 0.68,
      z: gy + 1.35,
      pulseAmp: 0.25,
      pulseHz: 1.1,
      phase: 2.8,
      sideBBoost: 1.85,
    })
  }

  // (4) Clean Well eastern margin Bio-Monitor (T at 78,37..38)
  if (isMarginSolid(ctx, 78, 38) && isMarginSolid(ctx, 78, 37)) {
    const gy = ctx.groundY(78.5, 38.5)
    kit.addBox(78.05, gy, 38.05, 78.95, gy + 0.55, 38.95, '#2b3b44', 'kraft')
    kit.addCrtMonitor({
      x: 78.5,
      z: 38.5,
      y: gy + 0.55,
      rotY: -1.35,
      scale: 0.88,
      screenColor: '#3ef5da',
      bezelColor: '#191426',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.4,
      lightAlpha: 0.68,
      screenMap: bioTex,
    })
    kit.addCassette({
      x: 78.5,
      z: 37.1,
      y: gy + 0.4,
      rotY: -1.45,
      scale: 0.78,
      stance: 'angled',
      shellColor: '#221933',
      labelColor: '#dff8f4',
      accentColor: '#3ef5da',
      spinSpeed: -1.4,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({ x0: 78.5, y0: gy + 1.48, z0: 38.5, x1: 78.5, y1: gy + 1.05, z1: 37.1, sag: 0.16, width: 0.05 })
  }

  // Batched zero-allocation Side-B spore-halo breathing animator
  if (halos.length > 0) {
    ctx.addAnimator((u) => {
      if (u.reduced) return
      const t = u.stopTime
      const sideGain = 1 + u.sideMix * 0.22 + u.degauss * 0.18
      for (let i = 0; i < halos.length; i++) {
        const h = halos[i]!
        const pulse = (0.94 + Math.sin(t * 2.1 + h.phase) * 0.09) * sideGain
        h.mesh.scale.set(pulse, 1, pulse)
        h.mesh.position.y = h.baseY + Math.sin(t * 1.6 + h.phase) * 0.025
        h.mesh.rotation.y = t * 0.35 + h.phase
      }
    })
  }
}

function buildSporeUnder(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const bioTex = createCrtGraphicTexture(ctx, 'bio')
  const haloTeal = createSporeHaloGeometry(ctx, '#4ef8df')
  const haloMagenta = createSporeHaloGeometry(ctx, '#ff68d0')
  const halos: SporeHaloEntry[] = []

  // Serene north wall top (y=0.5, height=1.48): soil-purity bio-CRT, clean-seed cassette, vellum mushroom lamps
  kit.addCrtMonitor({
    x: 7.5,
    z: 0.5,
    y: wh,
    rotY: 0,
    scale: 0.85,
    screenColor: '#40f5d8',
    bezelColor: '#1a1528',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.5,
    lightAlpha: 0.72,
    screenMap: bioTex,
  })
  kit.addCassette({
    x: 9.2,
    z: 0.5,
    y: wh,
    rotY: -0.25,
    scale: 0.76,
    stance: 'upright',
    shellColor: '#e8ece6',
    labelColor: '#fafaf6',
    accentColor: '#36ecd0',
    spinSpeed: 1.2,
    sideLabel: 'A',
  })
  addSporeMushroomLamp(ctx, kit, haloTeal, halos, 3.5, wh, 0.5, 'teal', 0.78, 0.0)
  addSporeMushroomLamp(ctx, kit, haloMagenta, halos, 12.5, wh, 0.5, 'magenta', 0.82, 1.8)
  kit.addTapeRibbon({ x0: 3.5, y0: wh + 0.75, z0: 0.5, x1: 7.5, y1: wh + 0.88, z1: 0.5, sag: 0.18, width: 0.05 })
  kit.addTapeRibbon({ x0: 7.5, y0: wh + 0.88, z0: 0.5, x1: 12.5, y1: wh + 0.78, z1: 0.5, sag: 0.22, width: 0.05 })

  kit.addOrigamiMonument({ x: 0.5, z: 0.5, y: wh, scale: 0.78, kind: 'crystal', color: '#42e8d0', accentColor: '#f5f2e8', glowColor: '#58fce4' })
  kit.addOrigamiMonument({ x: 15.5, z: 0.5, y: wh, scale: 0.78, kind: 'crystal', color: '#d854be', accentColor: '#f5f2e8', glowColor: '#ff74df' })

  if (halos.length > 0) {
    ctx.addAnimator((u) => {
      if (u.reduced) return
      const t = u.stopTime
      const sideGain = 1 + u.sideMix * 0.2
      for (let i = 0; i < halos.length; i++) {
        const h = halos[i]!
        const s = (0.94 + Math.sin(t * 2.0 + h.phase) * 0.08) * sideGain
        h.mesh.scale.set(s, 1, s)
        h.mesh.rotation.y = t * 0.3 + h.phase
      }
    })
  }
}

// ---------------------------------------------------------------------------
// 4. STILLSAND (`stillsand`, `makersbox`)
// ---------------------------------------------------------------------------

function buildStillsand(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const scopeAmberTex = createCrtGraphicTexture(ctx, 'scopeAmber')
  const scopeCyanTex = createCrtGraphicTexture(ctx, 'scopeCyan')

  // 4a. Warm ochre kraft-sandpaper origami pyramid & obelisk monuments with crisp cream fold creases
  const monuments: Array<[number, number, 'pyramid' | 'spire', number]> = [
    // Gold Pyramid terrace (#) four corners
    [39.5, 10.5, 'pyramid', 1.25],
    [51.5, 10.5, 'pyramid', 1.25],
    [39.5, 16.5, 'spire', 1.18],
    [51.5, 16.5, 'spire', 1.18],
    // Scales courtyard north wall (#) corners
    [20.5, 18.5, 'spire', 1.05],
    [32.5, 18.5, 'spire', 1.05],
    // Sporelight north pass cliff shoulders (#)
    [24.5, 0.5, 'spire', 1.15],
    [30.5, 0.5, 'spire', 1.15],
    // Fallen-Garden crater north rim (#)
    [33.5, 1.5, 'pyramid', 1.1],
    [40.5, 1.5, 'pyramid', 1.1],
    // Maker's Box hollow butte shoulders (#)
    [78.5, 24.5, 'spire', 1.12],
    [82.5, 24.5, 'spire', 1.12],
  ]
  for (const [mx, mz, kind, scale] of monuments) {
    if (!isWallTile(ctx, Math.floor(mx), Math.floor(mz))) continue
    kit.addOrigamiMonument({
      x: mx,
      z: mz,
      y: wh,
      rotY: (mx * 0.17) % 0.8,
      scale,
      kind,
      color: '#dca864',
      accentColor: '#f7efd8',
      glowColor: '#ffe07a',
    })
  }

  // 4b. Brass-brad sun dials perched on sun-lit mesas & the Gold Pyramid crown (#)
  for (const [dx, dz, sc] of [[45.5, 10.5, 1.15], [80.5, 24.5, 1.1], [69.5, 1.5, 1.0]] as const) {
    if (!isWallTile(ctx, Math.floor(dx), Math.floor(dz))) continue
    addBrassSundial(kit, dx, wh, dz, sc)
  }

  // 4c. Gold Pyramid front telemetry CRTs flanking the entrance road to the Puzzle Lab (#)
  if (isWallTile(ctx, 42, 16) && isWallTile(ctx, 48, 16)) {
    kit.addCrtMonitor({
      x: 42.5,
      z: 16.5,
      y: wh,
      rotY: 0.18,
      scale: 0.88,
      screenColor: '#ffbe48',
      bezelColor: '#362618',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.6,
      lightAlpha: 0.72,
      screenMap: scopeAmberTex,
    })
    kit.addCrtMonitor({
      x: 48.5,
      z: 16.5,
      y: wh,
      rotY: -0.18,
      scale: 0.88,
      screenColor: '#ffbe48',
      bezelColor: '#362618',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.6,
      lightAlpha: 0.72,
      screenMap: scopeAmberTex,
    })
    kit.addTapeRibbon({ x0: 39.5, y0: wh + 1.0, z0: 16.5, x1: 42.5, y1: wh + 0.92, z1: 16.5, sag: 0.18, width: 0.055 })
    kit.addTapeRibbon({ x0: 48.5, y0: wh + 0.92, z0: 16.5, x1: 51.5, y1: wh + 1.0, z1: 16.5, sag: 0.18, width: 0.055 })
  }

  // 4d. Cassette-CRT Polarity Totems framing the Square Garden (`stillsand.walled` view-block puzzle!)
  // Square Garden □ walls occupy x=3..7, y=17..20; solid west cliff # runs along x=0..1, y=17..21
  if (isWallTile(ctx, 0, 17) && isWallTile(ctx, 1, 21)) {
    // North-west totem: Side A craft-paper cassette monument on ochre kraft plinth
    kit.addBox(0.15, wh, 17.05, 1.05, wh + 0.24, 17.95, '#c99658', 'kraft')
    kit.addMaskingTape(0.6, wh + 0.25, 17.9, 0.56, 0.09, 0)
    kit.addBrassBrad(0.25, wh + 0.25, 17.18, 0.045)
    kit.addBrassBrad(0.95, wh + 0.25, 17.82, 0.045)
    kit.addCassette({
      x: 0.6,
      z: 17.5,
      y: wh + 0.24,
      rotY: 1.18,
      scale: 0.96,
      stance: 'upright',
      shellColor: '#e8d4ad',
      labelColor: '#fbf5e6',
      accentColor: '#2bbcd6',
      spinSpeed: 1.4,
      sideLabel: 'A',
    })
    ctx.addLight({
      x: 0.8,
      y: 17.5,
      r: 4.0,
      color: '#ffe296',
      a: 0.48,
      z: wh + 0.9,
      pulseAmp: 0.12,
      pulseHz: 0.7,
      phase: 0.1,
      sideBBoost: 0.75,
    })

    // South-west totem: Side B neon-CRT polarity monitor + angled Side B cassette
    kit.addCrtMonitor({
      x: 1.2,
      z: 21.1,
      y: wh,
      rotY: 1.05,
      scale: 0.92,
      screenColor: '#48e8ff',
      bezelColor: '#241c2e',
      antenna: true,
      paperFrame: true,
      lightRadius: 0,
      lightAlpha: 0,
      screenMap: scopeCyanTex,
    })
    if (isWallTile(ctx, 0, 18)) {
      kit.addCassette({
        x: 0.6,
        z: 18.6,
        y: wh,
        rotY: 1.28,
        scale: 0.8,
        stance: 'angled',
        shellColor: '#261e30',
        labelColor: '#e6f5f8',
        accentColor: '#48e8ff',
        spinSpeed: -1.75,
        sideLabel: 'B',
      })
    }
    ctx.addLight({
      x: 1.2,
      y: 21.1,
      r: 4.6,
      color: '#48e8ff',
      a: 0.72,
      z: wh + 0.85,
      pulseAmp: 0.22,
      pulseHz: 1.0,
      phase: 1.7,
      sideBBoost: 1.75,
    })

    // Ferric-oxide magnetic tape ribbon connecting the Side-A totem to the Side-B CRT antenna
    kit.addTapeRibbon({
      x0: 0.6,
      y0: wh + 1.12,
      z0: 17.5,
      x1: 1.2,
      y1: wh + 1.02,
      z1: 21.1,
      sag: 0.26,
      width: 0.055,
      segments: 12,
    })
  }

  // 4e. Arne's Survey Camp north mesa CRT compass relay (# at 22, 1)
  if (isWallTile(ctx, 22, 1)) {
    kit.addCrtMonitor({
      x: 22.5,
      z: 1.5,
      y: wh,
      rotY: 0.1,
      scale: 0.84,
      screenColor: '#ffba42',
      bezelColor: '#302318',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.65,
      screenMap: scopeAmberTex,
    })
  }

  // 4f. Warm golden paper-lantern lily pad in the Caravan Oasis water (~ at 67, 14)
  if (isWaterTile(ctx, 67, 14)) {
    const wy = ctx.groundY(67.5, 14.2)
    kit.addFoldedCard(67.5, wy + 0.03, 14.2, 0.82, 0.05, 0.82, 0.35, '#e8d8b4', false)
    kit.addTissueLamp({
      x: 67.5,
      z: 14.2,
      y: wy + 0.06,
      height: 0.58,
      radius: 0.2,
      color: '#ffd670',
      pole: false,
      lightRadius: 4.2,
      lightAlpha: 0.62,
    })
  }
}

function buildMakersBox(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const scopeAmberTex = createCrtGraphicTexture(ctx, 'scopeAmber')

  // North wall top (y=0.5, height=1.48): sun dial crown + amber CAD CRT + ochre blueprint cassette
  addBrassSundial(kit, 7.5, wh, 0.5, 0.92)
  kit.addCrtMonitor({
    x: 4.5,
    z: 0.5,
    y: wh,
    rotY: 0.16,
    scale: 0.84,
    screenColor: '#ffbe48',
    bezelColor: '#2e2218',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.68,
    screenMap: scopeAmberTex,
  })
  kit.addCassette({
    x: 10.5,
    z: 0.5,
    y: wh,
    rotY: -0.18,
    scale: 0.8,
    stance: 'upright',
    shellColor: '#d8a666',
    labelColor: '#faf2df',
    accentColor: '#ffbe48',
    spinSpeed: 1.5,
    sideLabel: 'A',
  })
  kit.addTapeRibbon({ x0: 4.5, y0: wh + 0.85, z0: 0.5, x1: 10.5, y1: wh + 0.74, z1: 0.5, sag: 0.22, width: 0.05 })

  addBlueprintCorner(kit, 0.5, wh, 0.5, 1)
  addBlueprintCorner(kit, 15.5, wh, 0.5, -1)
  kit.addTissueLamp({ x: 0.5, z: 5.5, y: wh, height: 0.74, radius: 0.2, color: '#ffd272', pole: true, lightRadius: 3.6, lightAlpha: 0.56 })
  kit.addTissueLamp({ x: 15.5, z: 5.5, y: wh, height: 0.74, radius: 0.2, color: '#ffd272', pole: true, lightRadius: 3.6, lightAlpha: 0.56 })
}

// ---------------------------------------------------------------------------
// 5. THE PUZZLE LAB (`puzzlelab`, 48×24 — 6 rooms of 16×12)
// ---------------------------------------------------------------------------

function buildPuzzleLab(ctx: ZoneBuildContext, kit: ZoneKit): void {
  const wh = wallTopY(ctx)
  const scopeCyan = createCrtGraphicTexture(ctx, 'scopeCyan')
  const scopeAmber = createCrtGraphicTexture(ctx, 'scopeAmber')
  const scopeGreen = createCrtGraphicTexture(ctx, 'scopeGreen')
  const scopeMagenta = createCrtGraphicTexture(ctx, 'scopeMagenta')

  // 5a. Graph-paper / kraft drafting blueprint corners on every room's NW & NE `#` wall corners
  // Rooms: [F(0,0), E(16,0), D(32,0)] top row; [A(0,12), B(16,12), C(32,12)] bottom row
  const roomOrigins: Array<[number, number]> = [
    [0, 0],
    [16, 0],
    [32, 0],
    [0, 12],
    [16, 12],
    [32, 12],
  ]
  for (const [rx, ry] of roomOrigins) {
    if (isWallTile(ctx, rx, ry)) addBlueprintCorner(kit, rx + 0.5, wh, ry + 0.5, 1)
    if (isWallTile(ctx, rx + 15, ry)) addBlueprintCorner(kit, rx + 15.5, wh, ry + 0.5, -1)
  }

  // 5b. ROOM A (The Weigh House, x=0..15, y=12..23) — North door `7` into the Turn Room at (7, 12)!
  // Spinning C-90 test-tape decks flanking the Turn Room door + twin CRT logic oscilloscopes
  if (isWallTile(ctx, 5, 12) && isWallTile(ctx, 9, 12)) {
    kit.addCassette({
      x: 5.5,
      z: 12.45,
      y: wh,
      rotY: 0.16,
      scale: 0.86,
      stance: 'upright',
      shellColor: '#ede2c6',
      labelColor: '#faf6ea',
      accentColor: '#38e8ff',
      spinSpeed: 2.2,
      sideLabel: 'A',
    })
    kit.addCassette({
      x: 9.5,
      z: 12.45,
      y: wh,
      rotY: -0.16,
      scale: 0.86,
      stance: 'upright',
      shellColor: '#242030',
      labelColor: '#f4eaf8',
      accentColor: '#ff52c0',
      spinSpeed: -2.2,
      sideLabel: 'B',
    })
    // Dual magnetic test-tape ribbons arching high & clear over the Turn Room door (7, 12)
    kit.addTapeRibbon({
      x0: 5.5,
      y0: wh + 0.84,
      z0: 12.45,
      x1: 9.5,
      y1: wh + 0.84,
      z1: 12.45,
      sag: 0.2,
      width: 0.055,
      segments: 12,
    })
  }
  if (isWallTile(ctx, 3, 12) && isWallTile(ctx, 11, 12)) {
    kit.addCrtMonitor({
      x: 3.5,
      z: 12.45,
      y: wh,
      rotY: 0.12,
      scale: 0.86,
      screenColor: '#38f0ff',
      bezelColor: '#1b2230',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.4,
      lightAlpha: 0.68,
      screenMap: scopeCyan,
    })
    kit.addCrtMonitor({
      x: 11.5,
      z: 12.45,
      y: wh,
      rotY: -0.12,
      scale: 0.86,
      screenColor: '#ff5ec4',
      bezelColor: '#221a2e',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.4,
      lightAlpha: 0.68,
      screenMap: scopeMagenta,
    })
    kit.addTapeRibbon({ x0: 3.5, y0: wh + 0.9, z0: 12.45, x1: 5.5, y1: wh + 0.78, z1: 12.45, sag: 0.14, width: 0.05 })
    kit.addTapeRibbon({ x0: 9.5, y0: wh + 0.78, z0: 12.45, x1: 11.5, y1: wh + 0.9, z1: 12.45, sag: 0.14, width: 0.05 })
  }
  // West wall logic scope in Room A
  if (isWallTile(ctx, 0, 17)) {
    kit.addCrtMonitor({
      x: 0.5,
      z: 17.5,
      y: wh,
      rotY: Math.PI * 0.5,
      scale: 0.8,
      screenColor: '#38f0ff',
      bezelColor: '#1b2230',
      paperFrame: true,
      lightRadius: 3.8,
      lightAlpha: 0.58,
      screenMap: scopeCyan,
    })
  }

  // 5c. ROOM B (The Cold Room, x=16..31, y=12..23) — Cyan ice-friction CRT scopes + calibration deck
  if (isWallTile(ctx, 20, 12) && isWallTile(ctx, 27, 12)) {
    kit.addCrtMonitor({
      x: 20.5,
      z: 12.45,
      y: wh,
      rotY: 0.08,
      scale: 0.84,
      screenColor: '#48f0ff',
      bezelColor: '#1a2434',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeCyan,
    })
    kit.addCrtMonitor({
      x: 27.5,
      z: 12.45,
      y: wh,
      rotY: -0.08,
      scale: 0.84,
      screenColor: '#48f0ff',
      bezelColor: '#1a2434',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeCyan,
    })
    kit.addCassette({
      x: 24.0,
      z: 12.45,
      y: wh,
      rotY: 0,
      scale: 0.82,
      stance: 'angled',
      shellColor: '#dcecf4',
      labelColor: '#f8fbfc',
      accentColor: '#32c8e8',
      spinSpeed: 1.65,
      sideLabel: 'A',
    })
    kit.addTapeRibbon({ x0: 20.5, y0: wh + 0.88, z0: 12.45, x1: 24.0, y1: wh + 0.72, z1: 12.45, sag: 0.16, width: 0.05 })
    kit.addTapeRibbon({ x0: 24.0, y0: wh + 0.72, z0: 12.45, x1: 27.5, y1: wh + 0.88, z1: 12.45, sag: 0.16, width: 0.05 })
  }
  // Tiny brass-brad kraft drafting card atop solid internal pillar `#` at (20, 13)
  if (isWallTile(ctx, 20, 13)) {
    kit.addBox(20.18, wh, 13.18, 20.82, wh + 0.05, 13.82, '#eff4ec', 'paper')
    kit.addBrassBrad(20.5, wh + 0.06, 13.5, 0.045)
  }

  // 5d. ROOM C (The Mirror Room, x=32..47, y=12..23) — Green optics CRT scopes flanking north gate (39..40, 12)
  if (isWallTile(ctx, 35, 12) && isWallTile(ctx, 43, 12)) {
    kit.addCrtMonitor({
      x: 35.5,
      z: 12.45,
      y: wh,
      rotY: 0.12,
      scale: 0.84,
      screenColor: '#4cff8f',
      bezelColor: '#1a2824',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeGreen,
    })
    kit.addCrtMonitor({
      x: 43.5,
      z: 12.45,
      y: wh,
      rotY: -0.12,
      scale: 0.84,
      screenColor: '#4cff8f',
      bezelColor: '#1a2824',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeGreen,
    })
    if (isWallTile(ctx, 37, 12) && isWallTile(ctx, 41, 12)) {
      kit.addCassette({
        x: 37.5,
        z: 12.45,
        y: wh,
        rotY: 0.1,
        scale: 0.78,
        stance: 'upright',
        shellColor: '#22322c',
        labelColor: '#e8f5ee',
        accentColor: '#4cff8f',
        spinSpeed: 1.8,
        sideLabel: 'A',
      })
      kit.addCassette({
        x: 41.5,
        z: 12.45,
        y: wh,
        rotY: -0.1,
        scale: 0.78,
        stance: 'upright',
        shellColor: '#22322c',
        labelColor: '#e8f5ee',
        accentColor: '#4cff8f',
        spinSpeed: -1.8,
        sideLabel: 'B',
      })
      kit.addTapeRibbon({ x0: 37.5, y0: wh + 0.84, z0: 12.45, x1: 41.5, y1: wh + 0.84, z1: 12.45, sag: 0.22, width: 0.055 })
    }
  }
  if (isWallTile(ctx, 47, 17)) {
    kit.addCrtMonitor({
      x: 47.5,
      z: 17.5,
      y: wh,
      rotY: -Math.PI * 0.5,
      scale: 0.8,
      screenColor: '#4cff8f',
      bezelColor: '#1a2824',
      paperFrame: true,
      lightRadius: 3.8,
      lightAlpha: 0.58,
      screenMap: scopeGreen,
    })
  }

  // 5e. ROOM D (The Stone Run, x=32..47, y=0..11) — Amber kinetic CRT scopes on north & east `#` walls
  if (isWallTile(ctx, 37, 0) && isWallTile(ctx, 43, 0)) {
    kit.addCrtMonitor({
      x: 37.5,
      z: 0.45,
      y: wh,
      rotY: 0.08,
      scale: 0.84,
      screenColor: '#ffba42',
      bezelColor: '#2c221a',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeAmber,
    })
    kit.addCrtMonitor({
      x: 43.5,
      z: 0.45,
      y: wh,
      rotY: -0.08,
      scale: 0.84,
      screenColor: '#ffba42',
      bezelColor: '#2c221a',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeAmber,
    })
    kit.addCassette({
      x: 40.5,
      z: 0.45,
      y: wh,
      rotY: 0,
      scale: 0.82,
      stance: 'angled',
      shellColor: '#c9a26e',
      labelColor: '#faf3e2',
      accentColor: '#ffaa33',
      spinSpeed: 1.9,
      sideLabel: 'A',
    })
    kit.addTapeRibbon({ x0: 37.5, y0: wh + 0.88, z0: 0.45, x1: 43.5, y1: wh + 0.88, z1: 0.45, sag: 0.24, width: 0.05 })
  }
  if (isWallTile(ctx, 47, 5)) {
    kit.addCrtMonitor({
      x: 47.5,
      z: 5.5,
      y: wh,
      rotY: -Math.PI * 0.5,
      scale: 0.8,
      screenColor: '#ffba42',
      bezelColor: '#2c221a',
      paperFrame: true,
      lightRadius: 3.8,
      lightAlpha: 0.58,
      screenMap: scopeAmber,
    })
  }

  // 5f. ROOM E (The Sluice Hall, x=16..31, y=0..11) — Teal hydraulic-logic CRT scopes on north `#` wall
  if (isWallTile(ctx, 20, 0) && isWallTile(ctx, 27, 0)) {
    kit.addCrtMonitor({
      x: 20.5,
      z: 0.45,
      y: wh,
      rotY: 0.08,
      scale: 0.84,
      screenColor: '#3ef0e2',
      bezelColor: '#18282c',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeCyan,
    })
    kit.addCrtMonitor({
      x: 27.5,
      z: 0.45,
      y: wh,
      rotY: -0.08,
      scale: 0.84,
      screenColor: '#3ef0e2',
      bezelColor: '#18282c',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.2,
      lightAlpha: 0.66,
      screenMap: scopeCyan,
    })
    kit.addCassette({
      x: 24.0,
      z: 0.45,
      y: wh,
      rotY: 0,
      scale: 0.82,
      stance: 'upright',
      shellColor: '#1d3238',
      labelColor: '#e4f6f4',
      accentColor: '#3ef0e2',
      spinSpeed: -1.6,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({ x0: 20.5, y0: wh + 0.88, z0: 0.45, x1: 24.0, y1: wh + 0.78, z1: 0.45, sag: 0.16, width: 0.05 })
    kit.addTapeRibbon({ x0: 24.0, y0: wh + 0.78, z0: 0.45, x1: 27.5, y1: wh + 0.88, z1: 0.45, sag: 0.16, width: 0.05 })
  }

  // 5g. ROOM F (The Last Room, x=0..15, y=0..11) — Synthesis CRT scopes + final C-90 tape deck
  if (isWallTile(ctx, 4, 0) && isWallTile(ctx, 10, 0)) {
    kit.addCrtMonitor({
      x: 4.5,
      z: 0.45,
      y: wh,
      rotY: 0.1,
      scale: 0.86,
      screenColor: '#ffba42',
      bezelColor: '#261e2c',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.4,
      lightAlpha: 0.7,
      screenMap: scopeAmber,
    })
    kit.addCrtMonitor({
      x: 10.5,
      z: 0.45,
      y: wh,
      rotY: -0.1,
      scale: 0.86,
      screenColor: '#ff5ec4',
      bezelColor: '#261e2c',
      antenna: true,
      paperFrame: true,
      lightRadius: 4.4,
      lightAlpha: 0.7,
      screenMap: scopeMagenta,
    })
    kit.addCassette({
      x: 7.5,
      z: 0.45,
      y: wh,
      rotY: 0,
      scale: 0.86,
      stance: 'upright',
      shellColor: '#ede0c2',
      labelColor: '#fbf6ea',
      accentColor: '#ff5ec4',
      spinSpeed: 2.1,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({ x0: 4.5, y0: wh + 0.9, z0: 0.45, x1: 7.5, y1: wh + 0.84, z1: 0.45, sag: 0.15, width: 0.055 })
    kit.addTapeRibbon({ x0: 7.5, y0: wh + 0.84, z0: 0.45, x1: 10.5, y1: wh + 0.9, z1: 0.45, sag: 0.15, width: 0.055 })
  }
  if (isWallTile(ctx, 0, 5)) {
    kit.addCrtMonitor({
      x: 0.5,
      z: 5.5,
      y: wh,
      rotY: Math.PI * 0.5,
      scale: 0.8,
      screenColor: '#ff5ec4',
      bezelColor: '#261e2c',
      paperFrame: true,
      lightRadius: 3.8,
      lightAlpha: 0.58,
      screenMap: scopeMagenta,
    })
  }
}

// ---------------------------------------------------------------------------
// Exported ZonePropModule
// ---------------------------------------------------------------------------

export const northEastZone: ZonePropModule = {
  id: 'north-east',

  matches(mapId: string, def: MapDef): boolean {
    if (def.kind === 'side') return false
    return NORTH_EAST_MAPS.has(mapId)
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    switch (ctx.mapId) {
      case 'seterfell':
        buildSeterFell(ctx, kit)
        break
      case 'fellcave':
        buildFellCave(ctx, kit)
        break
      case 'yulefjord':
        buildYuleFjord(ctx, kit)
        break
      case 'seacave':
        buildSeaCave(ctx, kit)
        break
      case 'sporelight':
        buildSporelight(ctx, kit)
        break
      case 'sporeunder':
        buildSporeUnder(ctx, kit)
        break
      case 'stillsand':
        buildStillsand(ctx, kit)
        break
      case 'makersbox':
        buildMakersBox(ctx, kit)
        break
      case 'puzzlelab':
        buildPuzzleLab(ctx, kit)
        break
    }
  },
}
