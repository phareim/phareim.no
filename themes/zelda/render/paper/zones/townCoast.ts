/**
 * Bespoke Paper × Neon-CRT × Analog Cassette (`kassett-bånd`) 3D set-pieces for
 * Portal Town and the Neon Coast.
 *
 * Strictly zero gameplay obstruction: every prop sits on roofs, matchbox wall
 * rims, water surfaces, solid furniture tops, or non-walkable scenic margins.
 * Strictly zero per-frame allocations in every registered animator.
 */
import * as THREE from 'three'
import type { MapDef } from '../../../types'
import type { BuildingBox } from '../atlas8bit'
import type { ZoneBuildContext, ZoneKit, ZonePropModule } from './types'

const OVERWORLD_WALL_Y = 1.16
const WATER_BOAT_Y = -0.005

const COL_CREAM = new THREE.Color('#f7f0db')
const COL_TAPE = new THREE.Color('#ead7a6')
const COL_BRASS = new THREE.Color('#e0b44c')

interface RoofInfo {
  readonly box: BuildingBox
  readonly yWall: number
  readonly yRidge: number
  readonly zRidge: number
  readonly zEaveS: number
  readonly xMid: number
}

function tileAt(ctx: ZoneBuildContext, col: number, row: number): string {
  if (row < 0 || col < 0 || row >= ctx.rows || col >= ctx.cols) return ''
  return ctx.def.rows[row]?.[col] ?? ''
}

function isWaterTile(ctx: ZoneBuildContext, col: number, row: number): boolean {
  return tileAt(ctx, col, row) === '~'
}

/** Match `terrain.ts`'s folded-cardboard building roof ridge geometry exactly. */
function findBuildingRoof(ctx: ZoneBuildContext, col: number, row: number): RoofInfo | null {
  for (const b of ctx.atlas.buildings) {
    if (col >= b.x0 && col <= b.x1 && row >= b.y0 && row <= b.y1) {
      const z0 = b.y0
      const z1 = b.y1 + 1
      const depth = z1 - z0
      const yWall = 1.72
      const zEaveS = z1 + 0.14
      if (b.roofRows >= 1 && depth >= 3) {
        const frontSpan = Math.min(depth - 0.45, b.roofRows + 0.35)
        const zRidge = zEaveS - frontSpan
        const yPitch = Math.min(0.84, 0.4 + b.roofRows * 0.11)
        return {
          box: b,
          yWall,
          yRidge: yWall + yPitch,
          zRidge,
          zEaveS,
          xMid: (b.x0 + b.x1 + 1) * 0.5,
        }
      }
      return {
        box: b,
        yWall,
        yRidge: yWall,
        zRidge: (z0 + z1) * 0.5,
        zEaveS,
        xMid: (b.x0 + b.x1 + 1) * 0.5,
      }
    }
  }
  return null
}

/**
 * Build a closed, wide-hull folded-paper origami boat geometry (vertex-colored for
 * `ctx.materials.paper`): multi-facet diamond hull, recessed folded deck, crisp
 * triangular origami central sail peak, and bright cream fold-ridge highlights.
 * Every triangle is auto-oriented outward so zero faces backface-cull from any angle.
 */
function buildOrigamiBoatGeometry(
  hullHex: string,
  sailHex: string,
  stripeHex: string,
  scale: number,
): THREE.BufferGeometry {
  const pos: number[] = []
  const norm: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []

  const cHull = new THREE.Color(hullHex)
  const cHullShade = cHull.clone().multiplyScalar(0.84)
  const cHullDeep = cHull.clone().multiplyScalar(0.72)
  const cDeck = COL_CREAM.clone().multiplyScalar(0.92)
  const cSail = new THREE.Color(sailHex)
  const cSailShade = cSail.clone().multiplyScalar(0.84)
  const cStripe = new THREE.Color(stripeHex)
  const vA = new THREE.Vector3()
  const vB = new THREE.Vector3()
  const vC = new THREE.Vector3()
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const fn = new THREE.Vector3()

  const tri = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    outX: number,
    outY: number,
    outZ: number,
    color: THREE.Color,
  ) => {
    vA.set(a[0] * scale, a[1] * scale, a[2] * scale)
    vB.set(b[0] * scale, b[1] * scale, b[2] * scale)
    vC.set(c[0] * scale, c[1] * scale, c[2] * scale)
    e1.subVectors(vB, vA)
    e2.subVectors(vC, vA)
    fn.crossVectors(e1, e2)
    const dot = fn.x * outX + fn.y * outY + fn.z * outZ
    if (dot < 0) {
      const tx = vB.x
      const ty = vB.y
      const tz = vB.z
      vB.copy(vC)
      vC.set(tx, ty, tz)
      fn.negate()
    }
    if (fn.lengthSq() < 0.000001) fn.set(outX, outY, outZ)
    fn.normalize()
    const base = pos.length / 3
    pos.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z)
    norm.push(fn.x, fn.y, fn.z, fn.x, fn.y, fn.z, fn.x, fn.y, fn.z)
    uv.push(0, 0, 1, 0, 0.5, 1)
    col.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b)
    idx.push(base, base + 1, base + 2)
  }

  // Wide, closed folded-paper origami hull (bow +X, stern -X, starboard +Z, port -Z)
  const bow: [number, number, number] = [0.54, 0.25, 0]
  const stern: [number, number, number] = [-0.54, 0.25, 0]
  const keelBow: [number, number, number] = [0.36, 0.01, 0]
  const keelStern: [number, number, number] = [-0.36, 0.01, 0]

  // Flared gunwale shoulders so the boat reads chunky & unmistakable from every camera yaw
  const gunFS: [number, number, number] = [0.24, 0.21, 0.23]
  const gunMS: [number, number, number] = [0.0, 0.2, 0.31]
  const gunAS: [number, number, number] = [-0.24, 0.21, 0.23]
  const gunFP: [number, number, number] = [0.24, 0.21, -0.23]
  const gunMP: [number, number, number] = [0.0, 0.2, -0.31]
  const gunAP: [number, number, number] = [-0.24, 0.21, -0.23]

  const chineS: [number, number, number] = [0.0, 0.01, 0.19]
  const chineP: [number, number, number] = [0.0, 0.01, -0.19]
  const deckMid: [number, number, number] = [0.0, 0.11, 0]

  // 1. Starboard outer folded hull (+Z outward)
  tri(bow, keelBow, gunFS, 0.35, -0.1, 0.9, cHull)
  tri(gunFS, keelBow, chineS, 0.25, -0.2, 0.92, cHullShade)
  tri(gunFS, chineS, gunMS, 0.1, -0.1, 0.98, cHull)
  tri(gunMS, chineS, gunAS, -0.1, -0.1, 0.98, cHullShade)
  tri(gunAS, chineS, keelStern, -0.25, -0.2, 0.92, cHullDeep)
  tri(gunAS, keelStern, stern, -0.35, -0.1, 0.9, cHullShade)

  // 2. Port outer folded hull (-Z outward)
  tri(bow, gunFP, keelBow, 0.35, -0.1, -0.9, cHullShade)
  tri(gunFP, chineP, keelBow, 0.25, -0.2, -0.92, cHullDeep)
  tri(gunFP, gunMP, chineP, 0.1, -0.1, -0.98, cHullShade)
  tri(gunMP, gunAP, chineP, -0.1, -0.1, -0.98, cHull)
  tri(gunAP, keelStern, chineP, -0.25, -0.2, -0.92, cHullShade)
  tri(gunAP, stern, keelStern, -0.35, -0.1, -0.9, cHull)

  // 3. Closed flat keel underside (-Y outward)
  tri(keelBow, chineP, chineS, 0, -1, 0, cHullDeep)
  tri(keelStern, chineS, chineP, 0, -1, 0, cHullDeep)

  // 4. Recessed cream folded cockpit deck (+Y outward)
  tri(bow, gunFS, deckMid, 0, 1, 0, COL_CREAM)
  tri(gunFS, gunMS, deckMid, 0, 1, 0, cDeck)
  tri(gunMS, gunAS, deckMid, 0, 1, 0, cDeck)
  tri(gunAS, stern, deckMid, 0, 1, 0, COL_CREAM)
  tri(bow, deckMid, gunFP, 0, 1, 0, COL_CREAM)
  tri(gunFP, deckMid, gunMP, 0, 1, 0, cDeck)
  tri(gunMP, deckMid, gunAP, 0, 1, 0, cDeck)
  tri(gunAP, deckMid, stern, 0, 1, 0, COL_CREAM)

  // 5. Crisp bright cream scissor-cut rim bevel along the outer gunwale edge (+Y/+Z & +Y/-Z)
  const rimOff = 0.025
  const rimBow: [number, number, number] = [0.54, 0.275, 0]
  const rimStern: [number, number, number] = [-0.54, 0.275, 0]
  const rimMS: [number, number, number] = [0.0, 0.225, 0.31 + rimOff]
  const rimMP: [number, number, number] = [0.0, 0.225, -0.31 - rimOff]
  tri(bow, gunMS, rimMS, 0.1, 0.65, 0.75, COL_CREAM)
  tri(bow, rimMS, rimBow, 0.1, 0.65, 0.75, COL_CREAM)
  tri(stern, rimMS, gunMS, -0.1, 0.65, 0.75, COL_CREAM)
  tri(stern, rimStern, rimMS, -0.1, 0.65, 0.75, COL_CREAM)
  tri(bow, rimMP, gunMP, 0.1, 0.65, -0.75, COL_CREAM)
  tri(bow, rimBow, rimMP, 0.1, 0.65, -0.75, COL_CREAM)
  tri(stern, gunMP, rimMP, -0.1, 0.65, -0.75, COL_CREAM)
  tri(stern, rimMP, rimStern, -0.1, 0.65, -0.75, COL_CREAM)

  // 6. Classic triangular origami central sail peak (solid 4-facet folded pyramid)
  const peak: [number, number, number] = [0.02, 0.56, 0]
  const sailBow: [number, number, number] = [0.28, 0.13, 0]
  const sailStern: [number, number, number] = [-0.26, 0.13, 0]
  const sailS: [number, number, number] = [0.0, 0.13, 0.14]
  const sailP: [number, number, number] = [0.0, 0.13, -0.14]

  tri(peak, sailBow, sailS, 0.35, 0.35, 0.85, cSail)
  tri(peak, sailS, sailStern, -0.35, 0.35, 0.85, cStripe)
  tri(peak, sailP, sailBow, 0.35, 0.35, -0.85, cStripe)
  tri(peak, sailStern, sailP, -0.35, 0.35, -0.85, cSailShade)

  // 7. Bright cream fold-ridge highlight rib running up both edges of the origami sail peak
  const peakHi: [number, number, number] = [0.02, 0.585, 0]
  const ribBowS: [number, number, number] = [0.29, 0.145, 0.024]
  const ribBowP: [number, number, number] = [0.29, 0.145, -0.024]
  const ribSternS: [number, number, number] = [-0.27, 0.145, 0.024]
  const ribSternP: [number, number, number] = [-0.27, 0.145, -0.024]
  tri(peakHi, ribBowS, ribBowP, 0.8, 0.6, 0, COL_CREAM)
  tri(peakHi, ribSternP, ribSternS, -0.8, 0.6, 0, COL_CREAM)

  // Tiny masking-tape / brass origami pennant at the sail peak (double-sided)
  const flagBase: [number, number, number] = [0.02, 0.57, 0]
  const flagTip: [number, number, number] = [-0.14, 0.53, 0.02]
  const flagLow: [number, number, number] = [0.02, 0.47, 0]
  tri(flagBase, flagLow, flagTip, 0, 0.2, 1, COL_TAPE)
  tri(flagBase, flagTip, flagLow, 0, 0.2, -1, COL_BRASS)

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geom.setIndex(idx)
  geom.computeBoundingBox()
  geom.computeBoundingSphere()
  return geom
}

/** Mount a bobbing folded origami paper boat on water (`~`), animated on the 12 fps beat. */
function addOrigamiBoat(
  ctx: ZoneBuildContext,
  x: number,
  z: number,
  opts: {
    hull: string
    sail: string
    stripe?: string
    scale?: number
    rotY?: number
    phase?: number
    lanternColor?: string
  },
): void {
  const col = Math.floor(x)
  const row = Math.floor(z)
  if (!isWaterTile(ctx, col, row)) return

  const scale = opts.scale ?? 1.0
  const baseY = WATER_BOAT_Y
  const baseRotY = opts.rotY ?? 0
  const phase = opts.phase ?? x * 0.7 + z * 0.43

  const geom = buildOrigamiBoatGeometry(opts.hull, opts.sail, opts.stripe ?? '#f7f0db', scale)
  ctx.trackDisposable(geom)

  const mesh = new THREE.Mesh(geom, ctx.materials.paper)
  mesh.name = `origami-boat-${col}-${row}`
  mesh.position.set(x, baseY, z)
  mesh.rotation.y = baseRotY
  mesh.castShadow = true
  mesh.receiveShadow = true
  ctx.addDynamic(mesh)

  if (opts.lanternColor) {
    ctx.addLight({
      x,
      y: z,
      z: 0.42 * scale,
      r: 2.2,
      color: opts.lanternColor,
      a: 0.34,
      pulseAmp: 0.14,
      pulseHz: 0.85,
      phase,
    })
  }

  ctx.addAnimator((u) => {
    if (u.reduced) {
      mesh.position.set(x, baseY, z)
      mesh.rotation.set(0, baseRotY, 0)
      return
    }
    const t = u.stopTime * 1.65 + phase
    mesh.position.x = x + Math.sin(t * 0.45) * 0.045
    mesh.position.y = baseY + Math.sin(t) * 0.032
    mesh.position.z = z + Math.cos(t * 0.35) * 0.03
    mesh.rotation.x = Math.sin(t * 0.9 + 0.8) * 0.085
    mesh.rotation.y = baseRotY + Math.sin(t * 0.4) * 0.09
    mesh.rotation.z = Math.cos(t * 0.85) * 0.065
  })
}

/**
 * Create a pulsing catenary magnetic-tape energy conduit whose glow intensifies on
 * Side B (`u.sideMix`) and flashes on CRT degauss (`u.degauss`). Zero per-frame allocations.
 */
function addSideMixTapeConduit(
  ctx: ZoneBuildContext,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  opts?: {
    sag?: number
    width?: number
    segments?: number
    sideAColor?: string
    sideBColor?: string
    phase?: number
  },
): void {
  const sag = opts?.sag ?? 0.28
  const halfW = (opts?.width ?? 0.06) * 0.5
  const segs = opts?.segments ?? 14
  const phase = opts?.phase ?? 0

  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []

  const dx = x1 - x0
  const dz = z1 - z0
  const horiz = Math.hypot(dx, dz) || 1
  const px = (-dz / horiz) * halfW
  const pz = (dx / horiz) * halfW

  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const x = x0 + dx * t
    const z = z0 + dz * t
    const y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag
    const twist = Math.sin(t * Math.PI * 2) * halfW * 0.45
    pos.push(x - px, y + twist, z - pz)
    pos.push(x + px, y - twist, z + pz)
    uv.push(t, 0, t, 1)
    if (i < segs) {
      const b = i * 2
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geom.setIndex(idx)
  geom.computeVertexNormals()
  geom.computeBoundingBox()
  geom.computeBoundingSphere()

  const sideACol = new THREE.Color(opts?.sideAColor ?? '#8c4b28')
  const sideBCol = new THREE.Color(opts?.sideBColor ?? '#5cf4ff')
  const flashCol = new THREE.Color('#ff6cf4')
  const workCol = new THREE.Color().copy(sideACol)

  const mat = new THREE.MeshBasicMaterial({
    color: workCol,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  })

  ctx.trackDisposable(geom)
  ctx.trackDisposable(mat)

  const mesh = new THREE.Mesh(geom, mat)
  mesh.name = 'cassette-sidemix-conduit'
  mesh.renderOrder = 2
  ctx.addDynamic(mesh)

  ctx.addAnimator((u) => {
    const pulse = u.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(u.stopTime * 3.4 + phase)
    const mix = Math.min(1, Math.max(0, u.sideMix))
    workCol.copy(sideACol).lerp(sideBCol, mix)
    if (u.degauss > 0.01) {
      workCol.lerp(flashCol, Math.min(1, u.degauss * 0.85))
    }
    mat.color.copy(workCol)
    mat.opacity = 0.38 + mix * (0.42 + pulse * 0.18) + u.degauss * 0.2
  })
}

/** Add a rooftop CRT + tape banner accent safely clear of roof wordmark decals. */
function decorateOverworldBuildings(ctx: ZoneBuildContext, kit: ZoneKit): void {
  // 1. Arcade roof (`cols 4..12, rows 10..14`; `ARCADE` decal at x=8.5, y=10.55 — keep center clean!)
  const arcadeRoof = findBuildingRoof(ctx, 8, 12)
  if (arcadeRoof) {
    const yR = arcadeRoof.yRidge
    const zR = arcadeRoof.zRidge
    const xL = arcadeRoof.box.x0 + 0.9
    const xR = arcadeRoof.box.x1 - 0.55
    const xMixtape = arcadeRoof.box.x1 + 0.55

    // Flanking glowing rooftop CRT marquee beacons along the roof ridge
    kit.addCrtMonitor({
      x: xL,
      z: zR,
      y: yR,
      rotY: 0.22,
      scale: 0.78,
      screenColor: '#ff5eb8',
      bezelColor: '#261d3a',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.4,
      lightAlpha: 0.42,
    })
    kit.addCrtMonitor({
      x: xR,
      z: zR,
      y: yR,
      rotY: -0.18,
      scale: 0.78,
      screenColor: '#56f5ff',
      bezelColor: '#261d3a',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.4,
      lightAlpha: 0.42,
    })

    // Angled gable mixtape cassette perched cleanly on the east roof ridge crest
    kit.addCassette({
      x: xMixtape,
      z: zR,
      y: yR,
      rotY: -0.28,
      scale: 0.74,
      stance: 'angled',
      shellColor: '#231b36',
      labelColor: '#ff69b4',
      accentColor: '#66f6ff',
      spinSpeed: 1.5,
      sideLabel: 'B',
    })

    // Magnetic cassette-tape ribbons routed horizontally along the Arcade roof ridge
    kit.addTapeRibbon({
      x0: xL + 0.15,
      y0: yR + 0.55,
      z0: zR,
      x1: xR - 0.15,
      y1: yR + 0.55,
      z1: zR,
      sag: 0.22,
      width: 0.08,
      segments: 14,
    })
    kit.addTapeRibbon({
      x0: xR + 0.22,
      y0: yR + 0.48,
      z0: zR,
      x1: xMixtape - 0.12,
      y1: yR + 0.44,
      z1: zR,
      sag: 0.1,
      width: 0.06,
      segments: 8,
    })

    // Warm tissue-paper awning lanterns pinned to front south eave corners (clear of doorway at col 8)
    kit.addTissueLamp({
      x: arcadeRoof.box.x0 + 0.25,
      z: arcadeRoof.zEaveS + 0.02,
      y: arcadeRoof.yWall - 0.18,
      height: 0.32,
      radius: 0.16,
      color: '#ff96d2',
      pole: false,
      lightRadius: 2.6,
      lightAlpha: 0.35,
    })
    kit.addTissueLamp({
      x: arcadeRoof.box.x1 + 0.75,
      z: arcadeRoof.zEaveS + 0.02,
      y: arcadeRoof.yWall - 0.18,
      height: 0.32,
      radius: 0.16,
      color: '#6df3ff',
      pole: false,
      lightRadius: 2.6,
      lightAlpha: 0.35,
    })
    kit.addMaskingTape(arcadeRoof.box.x0 + 0.3, arcadeRoof.yWall + 0.04, arcadeRoof.zEaveS, 0.45, 0.09, 0.2)
    kit.addBrassBrad(arcadeRoof.box.x1 + 0.75, arcadeRoof.yWall + 0.04, arcadeRoof.zEaveS, 0.04)
  }

  // 2. Petter's House (`cols 12..22, rows 3..7`; keep `PETTER HAREIM` / `PHAREIM.NO` center decals clear!)
  const homeRoof = findBuildingRoof(ctx, 17, 5)
  if (homeRoof) {
    const yR = homeRoof.yRidge
    const zR = homeRoof.zRidge
    // Cozy amber weather-CRT beacon on the far east gable crest
    kit.addCrtMonitor({
      x: homeRoof.box.x1 + 0.25,
      z: zR,
      y: yR,
      rotY: -0.35,
      scale: 0.62,
      screenColor: '#ffbf5e',
      bezelColor: '#3a2c24',
      antenna: true,
      paperFrame: true,
      lightRadius: 2.8,
      lightAlpha: 0.34,
    })
    // Small upright craft-paper mixtape chimney/vane on the far west gable
    kit.addCassette({
      x: homeRoof.box.x0 + 0.75,
      z: zR,
      y: yR,
      rotY: 0.25,
      scale: 0.65,
      stance: 'upright',
      shellColor: '#f2e4c4',
      labelColor: '#5ad8e6',
      accentColor: '#ff8a5b',
      spinSpeed: 0.85,
      sideLabel: 'A',
    })
    // Warm porch tissue lanterns pinned to front eaves (well clear of front door at col 17)
    kit.addTissueLamp({
      x: homeRoof.box.x0 + 0.4,
      z: homeRoof.zEaveS,
      y: homeRoof.yWall - 0.16,
      height: 0.28,
      radius: 0.14,
      color: '#ffdc96',
      pole: false,
      lightRadius: 2.5,
      lightAlpha: 0.34,
    })
    kit.addTissueLamp({
      x: homeRoof.box.x1 + 0.6,
      z: homeRoof.zEaveS,
      y: homeRoof.yWall - 0.16,
      height: 0.28,
      radius: 0.14,
      color: '#ffdc96',
      pole: false,
      lightRadius: 2.5,
      lightAlpha: 0.34,
    })
  }

  // 3. Sleeper Newsstand (`cols 14..16, rows 22..24`; keep `SLEEPER_` decal at x=15.5, y=22.35 clear!)
  const newsRoof = findBuildingRoof(ctx, 15, 23)
  if (newsRoof) {
    kit.addCrtMonitor({
      x: newsRoof.box.x1 + 0.55,
      z: newsRoof.zRidge + 0.2,
      y: newsRoof.yWall + 0.2,
      rotY: -0.45,
      scale: 0.52,
      screenColor: '#ff70a8',
      antenna: true,
      paperFrame: true,
      lightRadius: 2.4,
      lightAlpha: 0.34,
    })
    kit.addMaskingTape(newsRoof.box.x0 + 0.4, newsRoof.yWall + 0.04, newsRoof.zEaveS, 0.4, 0.08, -0.15)
  }

  // 4. Keeper's Hut exterior (`cols 44..49, rows 25..28`)
  const hutRoof = findBuildingRoof(ctx, 46, 26)
  if (hutRoof) {
    kit.addOrigamiMonument({
      x: hutRoof.box.x0 + 0.8,
      z: hutRoof.zRidge,
      y: hutRoof.yRidge,
      rotY: 0.3,
      scale: 0.55,
      kind: 'crystal',
      color: '#ffd978',
      accentColor: '#f7f0db',
      glowColor: '#ffba48',
    })
    kit.addTissueLamp({
      x: hutRoof.box.x1 + 0.55,
      z: hutRoof.zEaveS,
      y: hutRoof.yWall - 0.16,
      height: 0.3,
      radius: 0.15,
      color: '#ffcf7d',
      pole: false,
      lightRadius: 2.8,
      lightAlpha: 0.38,
    })
  }

  // 5. Night Market Shop building (`cols 71..77, rows 2..5`)
  const shopRoof = findBuildingRoof(ctx, 74, 3)
  if (shopRoof) {
    const yR = shopRoof.yRidge
    const zR = shopRoof.zRidge
    kit.addCrtMonitor({
      x: shopRoof.box.x0 + 1.0,
      z: zR,
      y: yR,
      rotY: 0.2,
      scale: 0.72,
      screenColor: '#ff5ed6',
      antenna: true,
      paperFrame: true,
      lightRadius: 3.2,
      lightAlpha: 0.4,
    })
    kit.addCassette({
      x: shopRoof.box.x1 - 0.1,
      z: zR,
      y: yR,
      rotY: -0.25,
      scale: 0.78,
      stance: 'angled',
      shellColor: '#1f1833',
      labelColor: '#ffd45e',
      accentColor: '#ff5ed6',
      spinSpeed: 1.4,
      sideLabel: 'B',
    })
    kit.addTapeRibbon({
      x0: shopRoof.box.x0 + 1.15,
      y0: yR + 0.45,
      z0: zR,
      x1: shopRoof.box.x1 - 0.25,
      y1: yR + 0.45,
      z1: zR,
      sag: 0.18,
      width: 0.07,
      segments: 10,
    })
  }
}

/** Build all Portal Town, Pier, Coast, Night Market, Hollow Graves, and Mirror Lake props. */
function buildOverworld(ctx: ZoneBuildContext, kit: ZoneKit): void {
  decorateOverworldBuildings(ctx, kit)

  // --- A. Portal Town Plaza: Cassette View-Master Kiosk around Viewfinder `Ω` at (25, 12) ---
  // `Ω` is solid tile `'Z'` at x∈[25,26], z∈[12,13]; player interacts from south (25.5, 13.5).
  // Keep all props strictly within the solid (25, 12) tile and the solid lamp post at (27, 11).
  const plazaY = ctx.groundY(25.5, 12.5)
  // Kraft cardstock plinth backing along north edge of the viewfinder tile
  kit.addBox(25.06, plazaY, 12.04, 25.94, plazaY + 0.18, 12.36, '#c8ab7c', 'kraft')
  kit.addMaskingTape(25.5, plazaY + 0.19, 12.08, 0.56, 0.09, 0)
  kit.addBrassBrad(25.14, plazaY + 0.19, 12.22, 0.032)
  kit.addBrassBrad(25.86, plazaY + 0.19, 12.22, 0.032)

  // Angled C-90 cassette easel (Side A) on the NW corner of the viewfinder plinth
  kit.addCassette({
    x: 25.25,
    z: 12.18,
    y: plazaY + 0.18,
    rotY: 0.32,
    scale: 0.52,
    stance: 'angled',
    shellColor: '#f3e5c6',
    labelColor: '#56e8ff',
    accentColor: '#ff6ba8',
    spinSpeed: 1.25,
    sideLabel: 'A',
  })
  // Glowing mini CRT monitor (Side B) on the NE corner of the viewfinder plinth
  kit.addCrtMonitor({
    x: 25.78,
    z: 12.2,
    y: plazaY + 0.18,
    rotY: -0.35,
    scale: 0.44,
    screenColor: '#60f8ff',
    bezelColor: '#221b38',
    antenna: true,
    paperFrame: true,
    lightRadius: 3.0,
    lightAlpha: 0.42,
  })

  // Folded-cardboard A/B signpost fastened with masking tape & brass brads at solid lamp post (27, 11)
  const postY = ctx.groundY(27.5, 11.5)
  kit.addFoldedCard(27.52, postY + 0.58, 11.44, 0.62, 0.42, 0.06, -0.32, '#f4e6c4', true)
  kit.addBox(27.28, postY + 0.68, 11.49, 27.5, postY + 0.88, 11.52, '#d8b482', 'kraft')
  kit.addBox(27.54, postY + 0.68, 11.49, 27.76, postY + 0.88, 11.52, '#54e8ff', 'tissue')
  kit.addMaskingTape(27.32, postY + 0.96, 11.48, 0.28, 0.07, -0.55)
  kit.addMaskingTape(27.72, postY + 0.62, 11.48, 0.26, 0.07, 0.45)
  kit.addBrassBrad(27.52, postY + 0.94, 11.48, 0.035)
  kit.addBrassBrad(27.52, postY + 0.62, 11.48, 0.035)

  // Draped magnetic cassette-tape ribbon arching overhead from View-Master kiosk to signpost
  kit.addTapeRibbon({
    x0: 25.68,
    y0: plazaY + 0.95,
    z0: 12.18,
    x1: 27.46,
    y1: postY + 1.08,
    z1: 11.44,
    sag: 0.22,
    width: 0.055,
    segments: 12,
  })
  // Plus a gentle pulsing Side-B light on the viewfinder kiosk
  ctx.addLight({
    x: 25.5,
    y: 12.3,
    z: 0.85,
    r: 3.4,
    color: '#78f4ff',
    a: 0.36,
    pulseAmp: 0.14,
    pulseHz: 0.9,
    sideBBoost: 1.55,
  })

  // --- B. Pier & Open Ocean (`col 20, rows 29..38`) ---
  // Folded origami paper boats gently bobbing on the 12 fps stop-motion beat off the pier & beach
  addOrigamiBoat(ctx, 16.8, 32.6, {
    hull: '#f7f0db',
    sail: '#5ee8ff',
    stripe: '#ff70b8',
    scale: 1.12,
    rotY: 0.34,
    phase: 0.3,
    lanternColor: '#ffda88',
  })
  addOrigamiBoat(ctx, 23.6, 35.4, {
    hull: '#f3dfb8',
    sail: '#ff7b89',
    stripe: '#ffe29a',
    scale: 1.06,
    rotY: -0.42,
    phase: 1.9,
    lanternColor: '#ffba74',
  })
  addOrigamiBoat(ctx, 14.3, 37.9, {
    hull: '#ebe2c8',
    sail: '#7effc4',
    stripe: '#58d8ff',
    scale: 0.98,
    rotY: 0.48,
    phase: 3.4,
  })
  addOrigamiBoat(ctx, 26.2, 38.4, {
    hull: '#f4e8d1',
    sail: '#c59bff',
    stripe: '#72f0ff',
    scale: 1.02,
    rotY: -0.32,
    phase: 4.7,
    lanternColor: '#98e8ff',
  })
  addOrigamiBoat(ctx, 18.4, 41.4, {
    hull: '#f7edd4',
    sail: '#ffd666',
    stripe: '#ff7aa8',
    scale: 0.94,
    rotY: 0.22,
    phase: 5.5,
  })

  // Translucent warm tissue-paper string lanterns flanking the pier (just outside col 20 deck over water!)
  const pierY = ctx.groundY(20.5, 31.5)
  const pierLanternRows = [30.4, 33.4, 36.4] as const
  for (let i = 0; i < pierLanternRows.length; i++) {
    const rz = pierLanternRows[i]!
    const warmCol = i % 2 === 0 ? '#ffd584' : '#ff9cc4'
    kit.addTissueLamp({
      x: 19.72,
      z: rz,
      y: pierY,
      height: 1.42,
      radius: 0.17,
      color: warmCol,
      pole: true,
      lightRadius: 3.1,
      lightAlpha: 0.42,
    })
    kit.addTissueLamp({
      x: 21.28,
      z: rz,
      y: pierY,
      height: 1.42,
      radius: 0.17,
      color: i % 2 === 0 ? '#ff9cc4' : '#ffd584',
      pole: true,
      lightRadius: 3.1,
      lightAlpha: 0.42,
    })
    // Overhead festoon tape string across the pier between west & east poles (high at y=1.55)
    kit.addTapeRibbon({
      x0: 19.72,
      y0: pierY + 1.48,
      z0: rz,
      x1: 21.28,
      y1: pierY + 1.48,
      z1: rz,
      sag: 0.16,
      width: 0.045,
      segments: 8,
    })
    if (i > 0) {
      const prevZ = pierLanternRows[i - 1]!
      kit.addTapeRibbon({
        x0: 19.72,
        y0: pierY + 1.44,
        z0: prevZ,
        x1: 19.72,
        y1: pierY + 1.44,
        z1: rz,
        sag: 0.24,
        width: 0.04,
        segments: 10,
      })
      kit.addTapeRibbon({
        x0: 21.28,
        y0: pierY + 1.44,
        z0: prevZ,
        x1: 21.28,
        y1: pierY + 1.44,
        z1: rz,
        sag: 0.24,
        width: 0.04,
        segments: 10,
      })
    }
  }

  // Beach DJ booths (`ZZZ` at row 29, cols 24..26 and 32..34): cassette decks & mini CRT eqs on solid Z corners
  const beachY = ctx.groundY(25.5, 29.5)
  kit.addCassette({
    x: 24.38,
    z: 29.28,
    y: beachY + 0.72,
    rotY: 0.25,
    scale: 0.5,
    stance: 'angled',
    shellColor: '#221c35',
    labelColor: '#66f4ff',
    accentColor: '#ff70c0',
    spinSpeed: 2.1,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 26.62,
    z: 29.28,
    y: beachY + 0.72,
    rotY: -0.25,
    scale: 0.42,
    screenColor: '#66f4ff',
    paperFrame: true,
    lightRadius: 2.4,
    lightAlpha: 0.34,
  })
  kit.addCrtMonitor({
    x: 32.38,
    z: 29.28,
    y: beachY + 0.72,
    rotY: 0.25,
    scale: 0.42,
    screenColor: '#ff70c0',
    paperFrame: true,
    lightRadius: 2.4,
    lightAlpha: 0.34,
  })
  kit.addCassette({
    x: 34.62,
    z: 29.28,
    y: beachY + 0.72,
    rotY: -0.25,
    scale: 0.5,
    stance: 'angled',
    shellColor: '#f3e3bf',
    labelColor: '#ff8a5c',
    accentColor: '#ffe066',
    spinSpeed: 2.0,
    sideLabel: 'B',
  })

  // --- C. Whisper Woods & Coast Road ---
  // Scenic forest trail spire & warm tissue lantern tucked on solid `T` tree border near Woods Gate
  if (tileAt(ctx, 43, 1) === 'T') {
    const wy = ctx.groundY(43.5, 1.5)
    kit.addTissueLamp({
      x: 42.6,
      z: 2.3,
      y: wy,
      height: 1.25,
      radius: 0.18,
      color: '#ffd67c',
      pole: true,
      lightRadius: 3.2,
      lightAlpha: 0.4,
    })
  }
  // Mid-Whisper Woods cassette trail marker on solid `T` tree bank (`col 52, row 5`)
  if (tileAt(ctx, 52, 5) === 'T') {
    const wy = ctx.groundY(52.5, 5.5)
    kit.addCassette({
      x: 52.5,
      z: 5.5,
      y: wy + 0.35,
      rotY: -0.35,
      scale: 0.72,
      stance: 'angled',
      shellColor: '#3a5444',
      labelColor: '#f2e4c2',
      accentColor: '#76ffaa',
      spinSpeed: 0.9,
      sideLabel: 'A',
    })
    kit.addTissueLamp({
      x: 53.5,
      z: 5.5,
      y: wy,
      height: 1.15,
      radius: 0.17,
      color: '#98ffbe',
      pole: true,
      lightRadius: 3.0,
      lightAlpha: 0.36,
    })
    kit.addTapeRibbon({
      x0: 52.5,
      y0: wy + 0.92,
      z0: 5.5,
      x1: 53.5,
      y1: wy + 1.18,
      z1: 5.5,
      sag: 0.14,
      width: 0.046,
      segments: 8,
    })
  }
  // Coast Road lantern posts along the solid `T` treeline (`row 21`)
  if (tileAt(ctx, 24, 21) === 'T' && tileAt(ctx, 34, 21) === 'T') {
    const cy = ctx.groundY(24.5, 21.5)
    kit.addTissueLamp({
      x: 24.5,
      z: 21.55,
      y: cy,
      height: 1.32,
      radius: 0.18,
      color: '#ffd888',
      pole: true,
      lightRadius: 3.2,
      lightAlpha: 0.38,
    })
    kit.addTissueLamp({
      x: 34.5,
      z: 21.55,
      y: cy,
      height: 1.32,
      radius: 0.18,
      color: '#ff96c4',
      pole: true,
      lightRadius: 3.2,
      lightAlpha: 0.38,
    })
    kit.addFoldedCard(24.5, cy + 0.62, 21.72, 0.52, 0.32, 0.05, 0.12, '#f4e6c4', true)
    kit.addBrassBrad(24.5, cy + 0.9, 21.75, 0.032)
  }

  // --- D. Night Market (`cols 68..91, rows 0..19`) ---
  // Backlit vellum lanterns perched along the solid north wall (`row 0`, clear of gate `Ɗ` at col 81)
  const marketLanternXs = [71.5, 76.5, 85.5, 89.5] as const
  for (let i = 0; i < marketLanternXs.length; i++) {
    const lx = marketLanternXs[i]!
    kit.addTissueLamp({
      x: lx,
      z: 0.52,
      y: OVERWORLD_WALL_Y,
      height: 0.72,
      radius: 0.22,
      color: i % 2 === 0 ? '#ffcf74' : '#ff7ec6',
      pole: true,
      lightRadius: 3.5,
      lightAlpha: 0.44,
    })
  }
  // Overhead cassette-tape lantern strings along the Night Market north wall
  kit.addTapeRibbon({
    x0: 71.5,
    y0: OVERWORLD_WALL_Y + 0.76,
    z0: 0.52,
    x1: 76.5,
    y1: OVERWORLD_WALL_Y + 0.76,
    z1: 0.52,
    sag: 0.26,
    width: 0.055,
    segments: 12,
  })
  kit.addTapeRibbon({
    x0: 85.5,
    y0: OVERWORLD_WALL_Y + 0.76,
    z0: 0.52,
    x1: 89.5,
    y1: OVERWORLD_WALL_Y + 0.76,
    z1: 0.52,
    sag: 0.22,
    width: 0.055,
    segments: 10,
  })

  // Boombox cassette stalls on solid `nn` counters (`row 3`, cols `83..84` and `86..87`)
  const stallY = ctx.groundY(83.5, 3.5)
  kit.addCassette({
    x: 83.6,
    z: 3.42,
    y: stallY + 0.72,
    rotY: 0.14,
    scale: 0.62,
    stance: 'upright',
    shellColor: '#231b38',
    labelColor: '#ff70b8',
    accentColor: '#60f4ff',
    spinSpeed: 1.8,
    sideLabel: 'A',
  })
  kit.addCrtMonitor({
    x: 84.55,
    z: 3.44,
    y: stallY + 0.72,
    rotY: -0.22,
    scale: 0.44,
    screenColor: '#66ff9e',
    paperFrame: true,
    lightRadius: 2.6,
    lightAlpha: 0.38,
  })
  kit.addCrtMonitor({
    x: 86.55,
    z: 3.44,
    y: stallY + 0.72,
    rotY: 0.22,
    scale: 0.46,
    screenColor: '#ffcb5c',
    antenna: true,
    paperFrame: true,
    lightRadius: 2.6,
    lightAlpha: 0.38,
  })
  kit.addCassette({
    x: 87.55,
    z: 3.42,
    y: stallY + 0.72,
    rotY: -0.18,
    scale: 0.58,
    stance: 'angled',
    shellColor: '#f2e4c2',
    labelColor: '#56e8ff',
    accentColor: '#ff74ba',
    spinSpeed: 1.55,
    sideLabel: 'B',
  })
  kit.addTapeRibbon({
    x0: 83.6,
    y0: stallY + 1.38,
    z0: 3.42,
    x1: 87.55,
    y1: stallY + 1.32,
    z1: 3.42,
    sag: 0.18,
    width: 0.048,
    segments: 10,
  })

  // Floating glowing vellum lotus lantern in the Night Market pool (`cols 76..79, rows 9..12`)
  if (isWaterTile(ctx, 77, 10)) {
    kit.addOrigamiMonument({
      x: 78.0,
      z: 11.0,
      y: WATER_BOAT_Y,
      rotY: 0.4,
      scale: 0.65,
      kind: 'beacon',
      color: '#ffd996',
      accentColor: '#ff7ec6',
      glowColor: '#ffbb66',
    })
  }

  // --- D. Hollow Graves (`cols 92..103, rows 0..27`) ---
  // Folded origami paper obelisks perched on solid `#` cliff walls flanking the graveyard
  const obeliskSpots: ReadonlyArray<readonly [number, number, number]> = [
    [92.5, 5.5, 1.05],
    [103.5, 5.5, 1.05],
    [92.5, 15.5, 0.95],
    [103.5, 15.5, 0.95],
    [94.5, 1.5, 1.18],
    [102.5, 1.5, 1.18],
  ]
  for (let i = 0; i < obeliskSpots.length; i++) {
    const [ox, oz, sc] = obeliskSpots[i]!
    kit.addOrigamiMonument({
      x: ox,
      z: oz,
      y: OVERWORLD_WALL_Y,
      rotY: i % 2 === 0 ? 0.18 : -0.18,
      scale: sc,
      kind: 'spire',
      color: '#4e446b',
      accentColor: '#e5dac2',
      glowColor: '#58ff9a',
    })
  }
  // Eerie green-phosphor CRT memorial lantern on the north shrine cliff wall (`(95.5, 4.4)` is solid `#`)
  kit.addCrtMonitor({
    x: 95.4,
    z: 4.45,
    y: OVERWORLD_WALL_Y,
    rotY: 0.28,
    scale: 0.72,
    screenColor: '#52ff96',
    bezelColor: '#1d1c2e',
    antenna: true,
    paperFrame: true,
    lightRadius: 4.2,
    lightAlpha: 0.48,
  })
  ctx.addLight({
    x: 95.4,
    y: 4.6,
    z: OVERWORLD_WALL_Y + 0.5,
    r: 4.4,
    color: '#52ff96',
    a: 0.42,
    pulseAmp: 0.2,
    pulseHz: 0.75,
    sideBBoost: 1.5,
  })
  // Draped ferric tape ribbon between the west graveyard wall obelisk and the CRT memorial
  kit.addTapeRibbon({
    x0: 92.5,
    y0: OVERWORLD_WALL_Y + 0.95,
    z0: 5.5,
    x1: 95.3,
    y1: OVERWORLD_WALL_Y + 0.65,
    z1: 4.45,
    sag: 0.2,
    width: 0.055,
    segments: 10,
  })

  // --- E. Mirror Lake (`cols 77..100, rows 31..41`) ---
  // Origami crystal spires rising from open lake water (strictly verified `~` tiles, well clear of island 87..89)
  if (isWaterTile(ctx, 94, 34)) {
    kit.addOrigamiMonument({
      x: 94.5,
      z: 34.5,
      y: WATER_BOAT_Y - 0.04,
      rotY: 0.25,
      scale: 1.38,
      kind: 'crystal',
      color: '#bceeff',
      accentColor: '#f7f0db',
      glowColor: '#5cf4ff',
    })
    ctx.addLight({
      x: 94.5,
      y: 34.5,
      z: 1.15,
      r: 4.6,
      color: '#66f4ff',
      a: 0.45,
      pulseAmp: 0.16,
      pulseHz: 0.65,
      sideBBoost: 1.4,
    })
  }
  if (isWaterTile(ctx, 83, 39)) {
    kit.addOrigamiMonument({
      x: 83.5,
      z: 39.5,
      y: WATER_BOAT_Y - 0.04,
      rotY: -0.45,
      scale: 0.95,
      kind: 'crystal',
      color: '#d4c6ff',
      accentColor: '#f7f0db',
      glowColor: '#98c8ff',
    })
  }
  // Shimmering tape-ribbon reed markers standing in Mirror Lake's water margins
  const reedPairs: ReadonlyArray<readonly [number, number, number, number]> = [
    [80.5, 33.4, 83.4, 32.4],
    [96.6, 33.4, 98.4, 36.6],
    [95.4, 39.4, 92.4, 40.2],
  ]
  for (const [ax, az, bx, bz] of reedPairs) {
    if (!isWaterTile(ctx, Math.floor(ax), Math.floor(az))) continue
    if (!isWaterTile(ctx, Math.floor(bx), Math.floor(bz))) continue
    kit.addBox(ax - 0.04, WATER_BOAT_Y - 0.08, az - 0.04, ax + 0.04, 0.86, az + 0.04, '#b89b6c', 'kraft')
    kit.addBrassBrad(ax, 0.88, az, 0.036)
    kit.addBox(bx - 0.04, WATER_BOAT_Y - 0.08, bz - 0.04, bx + 0.04, 0.82, bz + 0.04, '#b89b6c', 'kraft')
    kit.addBrassBrad(bx, 0.84, bz, 0.036)
    kit.addTapeRibbon({
      x0: ax,
      y0: 0.82,
      z0: az,
      x1: bx,
      y1: 0.78,
      z1: bz,
      sag: 0.16,
      width: 0.048,
      segments: 10,
    })
    addSideMixTapeConduit(ctx, ax, 0.8, az, bx, 0.76, bz, {
      sag: 0.19,
      width: 0.036,
      segments: 10,
      sideAColor: '#70c8e8',
      sideBColor: '#76f8ff',
      phase: ax * 0.4,
    })
  }
  // Origami paper swan-boat drifting gently on Mirror Lake
  addOrigamiBoat(ctx, 91.6, 37.8, {
    hull: '#f7f0db',
    sail: '#a8f0ff',
    stripe: '#ff9ae0',
    scale: 1.0,
    rotY: -0.45,
    phase: 2.6,
    lanternColor: '#7ef6ff',
  })
}

export const townCoastZone: ZonePropModule = {
  id: 'town-coast',

  matches(mapId: string, _def: MapDef): boolean {
    return mapId === 'overworld'
  },

  build(ctx: ZoneBuildContext, kit: ZoneKit): void {
    buildOverworld(ctx, kit)
  },
}
