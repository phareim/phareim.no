/**
 * What flies about when something is struck, cut, opened or the tape is turned over: subtle scraps of coloured paper
 * (`MAX_CONFETTI`) for hits, kills, cuts, shatters, chests and dust, plus brief curls of loose cassette tape
 * (`MAX_RIBBONS`) reserved for turning the cassette (`kind === 'tape'`) outside combat. All of it is drawn at the
 * world's own pixel size on one small sheet, stands to the camera as the cut-outs do, turns over by taking the next
 * picture of itself and moves a whole pixel at a time, so nothing here is ever thinner than a pixel. It gives way to
 * the hero: none of it lies over his face. One mesh, one draw, none when nothing flies.
 */
import * as THREE from 'three'
import { TILE } from '../../types'
import { configurePixelTexture, PAPER_PALETTE } from './paperShader'

/** Saturated craft-paper confetti box from Eventyrland `papir/confetti.ts` (sRGB hex). */
export const CONFETTI_PALETTE = [
  '#ff5a4e',
  '#ff9a3c',
  '#ffd23f',
  '#7ccf5a',
  '#35b8a8',
  '#4a9df0',
  '#8d6fe8',
  '#f06fb5',
  '#fff6e0',
] as const

export type ConfettiKind =
  | 'hit'
  | 'spark'
  | 'leaf'
  | 'cut'
  | 'shatter'
  | 'chest'
  | 'poof'
  | 'dust'
  | 'tape'
  | 'crt'

const MAX_CONFETTI = 240
const MAX_RIBBONS = 16
const paletteColors = CONFETTI_PALETTE.map((hex) => new THREE.Color(hex))
const white = new THREE.Color('#ffffff')
const tmpQuery = new THREE.Color()

/**
 * Snap an arbitrary hex colour to the nearest saturated sheet in Eventyrland's confetti box
 * (matching by hue more than brightness, so a dim blue spark becomes bright blue craft paper).
 */
export function nearestConfettiColor(hex: string, out = new THREE.Color()): THREE.Color {
  try {
    tmpQuery.set(hex)
  } catch {
    return out.copy(paletteColors[2]!)
  }
  const l = Math.max(tmpQuery.r, tmpQuery.g, tmpQuery.b, 1e-4)
  let best = 0
  let least = Infinity
  for (let i = 0; i < paletteColors.length; i++) {
    const c = paletteColors[i]!
    const m = Math.max(c.r, c.g, c.b, 1e-4)
    const d =
      (tmpQuery.r / l - c.r / m) ** 2 +
      (tmpQuery.g / l - c.g / m) ** 2 +
      (tmpQuery.b / l - c.b / m) ** 2
    if (d < least) {
      least = d
      best = i
    }
  }
  return out.copy(paletteColors[best]!)
}

/**
 * The sheet: cells of two tiles. In the first row a scrap, four ways up, and then as small as it is just before it is
 * gone (white: a scrap's own colour goes over it). Below it three lengths of tape, each turning over in four pictures,
 * and what is left of it at the end.
 */
const CELL = TILE * 2
const COLS = 8
const ROWS = 4
const FRAMES = 4
const SCRAPS = [
  ['.###', '####', '###+', '.++-'],
  ['.##.', '###+', '.+--'],
  ['###+', '.--.'],
  ['.##.', '####', '+##.', '-++.'],
  ['##', '+-'], ['.#', '#+'], ['##', '--'], ['#.', '-+'],
]
const TONE: Record<string, number> = { '#': 255, '+': 198, '-': 118 }

/** Down the middle of a length of tape, px in its cell, `t` from end to end: a streamer, a loop, a curl off the reel. */
const TAPES: ReadonlyArray<(t: number, sway: number) => [number, number]> = [
  (t, sway) => [15.5 + Math.sin(t * 9.5 + sway) * (1.8 + t * 2.2), 8 + t * 15],
  (t, sway) => [8 + 15 * t + 5 * Math.sin(2 * Math.PI * t), 21 - 5.5 * (1 - Math.cos(2 * Math.PI * t)) + Math.sin(sway + t * 4) * 1.4 * (1 - Math.sin(Math.PI * t))],
  (t, sway) => { const r = 7.2 - t * 5.2; const a = t * 9.6 + Math.sin(sway) * 0.3 - 1.2; return [15.5 + Math.cos(a) * r, 15.5 + Math.sin(a) * r * 0.86] },
]
/** How far from the hero's middle each stays, so as not to lie over him (tiles). */
const TAPE_WIDE = [0.65, 0.95, 0.85]

function makeSheet(): THREE.DataTexture {
  const w = COLS * CELL
  const h = ROWS * CELL
  const bytes = new Uint8Array(w * h * 4)
  /** One pixel of a cell (its rows from the top; the texture's go from the bottom). */
  const dot = (col: number, row: number, x: number, y: number, c: number) => {
    if (x < 0 || y < 0 || x >= CELL || y >= CELL) return
    const i = ((h - 1 - row * CELL - y) * w + col * CELL + x) * 4
    bytes[i] = c >> 16; bytes[i + 1] = (c >> 8) & 255; bytes[i + 2] = c & 255; bytes[i + 3] = 255
  }
  SCRAPS.forEach((rows, col) => {
    const x0 = (CELL - rows[0]!.length) >> 1
    const y0 = (CELL - rows.length) >> 1
    rows.forEach((line, y) => { for (let x = 0; x < line.length; x++) { const v = TONE[line[x]!]; if (v) dot(col, 0, x0 + x, y0 + y, v * 0x10101) } })
  })
  TAPES.forEach((path, shape) => {
    for (let col = 0; col < COLS; col++) {
      const sway = ((col % FRAMES) / FRAMES) * Math.PI * 2
      const long = col < FRAMES ? 1 : 0.45
      // Its hard shadow first, a px down and to the right, then the tape: two px wide where it lies flat, one where it
      // turns over, its dull side dark, its shiny side brown with a glint.
      for (const under of [true, false]) {
        for (let i = 0; i <= 240; i++) {
          const t = (i / 240) * long
          const [px, py] = path(t, sway)
          const [nx, ny] = path(t + 0.004, sway)
          const turn = Math.cos(t * 13 + sway)
          const steep = Math.abs(ny - py) > Math.abs(nx - px)
          const x = Math.round(px)
          const y = Math.round(py)
          const [wx, wy] = Math.abs(turn) < 0.2 ? [0, 0] : steep ? [1, 0] : [0, 1]
          if (under) {
            dot(col, shape + 1, x + 1, y + 1, 0x140b14)
            if (wx || wy) dot(col, shape + 1, x + wx + 1, y + wy + 1, 0x140b14)
          } else {
            if (wx || wy) dot(col, shape + 1, x + wx, y + wy, turn < 0 ? 0x643a28 : 0xa0643a)
            dot(col, shape + 1, x, y, turn > 0.86 ? 0xfff0cf : turn < 0 ? 0x7c4a32 : 0xd08a52)
          }
        }
      }
    }
  })
  return configurePixelTexture(new THREE.DataTexture(bytes, w, h, THREE.RGBAFormat))
}

interface Scrap {
  alive: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** Its row on the sheet, and how many pictures a second it turns over by. */
  row: number
  spin: number
  age: number
  life: number
  gravity: number
  drag: number
  flutter: number
  phase: number
  color: THREE.Color
}

export interface ConfettiSystem {
  readonly group: THREE.Group
  /**
   * A burst of paper scraps and lengths of tape
   * at world `(x, z)` and elevation `y` (`x = tileX`, `z = tileY`, `y = liftTiles`).
   */
  spawn(x: number, z: number, y?: number, color?: string, count?: number, kind?: ConfettiKind): void
  /** On a step; seen on the 12 fps beat. `heroX`, `heroZ`: where the hero stands, whom it all gives way to. */
  update(dt: number, reducedMotion?: boolean, groundY?: number, heroX?: number, heroZ?: number): void
  /** All of it gone at once (e.g. on map change). */
  clear(): void
  activeCount(): number
  dispose(): void
}

function makeScrapPool(cap: number, defaultHex: string): Scrap[] {
  const out: Scrap[] = []
  for (let i = 0; i < cap; i++) {
    out.push({
      alive: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      row: 0,
      spin: 0,
      age: 0,
      life: 1,
      gravity: 7,
      drag: 1.8,
      flutter: 0.8,
      phase: 0,
      color: new THREE.Color(defaultHex),
    })
  }
  return out
}

export function createConfettiSystem(fxGroup: THREE.Group): ConfettiSystem {
  const group = new THREE.Group()
  group.name = 'paper-confetti'
  fxGroup.add(group)

  const sheet = makeSheet()
  const geo = new THREE.PlaneGeometry(CELL / TILE, CELL / TILE)
  const cells = new THREE.InstancedBufferAttribute(new Float32Array((MAX_CONFETTI + MAX_RIBBONS) * 2), 2)
  cells.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('aCell', cells)
  const mat = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.5, side: THREE.DoubleSide })
  // Each its own cell of the sheet, and enough light of its own to be told from the ground at night.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = ( vMapUv + aCell ) / vec2( ${COLS}.0, ${ROWS}.0 );`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.3;')
  }
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_CONFETTI + MAX_RIBBONS)
  mesh.castShadow = false
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.setColorAt(0, white)
  // (There from the start with nothing in it for one frame so its shader compiles with the map,
  // then hidden via `mesh.visible = false` whenever empty so quiet frames skip the draw call.)
  mesh.count = 0
  mesh.visible = true
  let warmed = false
  group.add(mesh)

  const scraps = makeScrapPool(MAX_CONFETTI, '#ffd23f')
  const ribbons = makeScrapPool(MAX_RIBBONS, '#ffffff')
  let cursor = 0
  let live = 0
  let highWater = 0
  let ribCursor = 0
  let ribLive = 0
  let ribHighWater = 0

  let poseAccum = 0
  const at = new THREE.Vector3()
  const size = new THREE.Vector3(1, 1, 1)
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler((-12 * Math.PI) / 180, 0, 0))
  const matrix = new THREE.Matrix4()
  const tmpColor = new THREE.Color()

  function allocPaper(): Scrap {
    for (let n = 0; n < MAX_CONFETTI; n++) {
      const idx = (cursor + n) % MAX_CONFETTI
      if (!scraps[idx]!.alive) {
        cursor = (idx + 1) % MAX_CONFETTI
        if (idx + 1 > highWater) highWater = idx + 1
        return scraps[idx]!
      }
    }
    const idx = cursor
    cursor = (cursor + 1) % MAX_CONFETTI
    highWater = MAX_CONFETTI
    return scraps[idx]!
  }

  function allocRibbon(): Scrap {
    for (let n = 0; n < MAX_RIBBONS; n++) {
      const idx = (ribCursor + n) % MAX_RIBBONS
      if (!ribbons[idx]!.alive) {
        ribCursor = (idx + 1) % MAX_RIBBONS
        if (idx + 1 > ribHighWater) ribHighWater = idx + 1
        return ribbons[idx]!
      }
    }
    const idx = ribCursor
    ribCursor = (ribCursor + 1) % MAX_RIBBONS
    ribHighWater = MAX_RIBBONS
    return ribbons[idx]!
  }

  function spawnTape(x: number, z: number, y: number): void {
    const s = allocRibbon()
    if (!s.alive) ribLive++
    s.alive = true
    s.age = 0
    // Every one goes another way than the last, and is another shape: they do not lie in a heap.
    const a = ribCursor * 2.4 + Math.random() * 0.6
    s.x = x + Math.cos(a) * 0.45
    s.z = z + Math.sin(a) * 0.28
    s.y = Math.max(0.12, y + (Math.random() - 0.2) * 0.25)
    s.row = 1 + ribCursor % TAPES.length

    const spd = 2.0 + Math.random() * 1.5
    s.vx = Math.cos(a) * spd * 1.35
    s.vz = Math.sin(a) * spd
    s.vy = 1.9 + Math.random() * 1.4
    s.gravity = 4.2
    s.drag = 2.9
    s.flutter = 1.4
    s.life = 0.55 + Math.random() * 0.35
    s.spin = (Math.random() < 0.5 ? -1 : 1) * (3.5 + Math.random() * 2.5)
    s.phase = Math.random() * Math.PI * 2
  }

  function spawn(
    x: number,
    z: number,
    y = 0.45,
    color = '#ffd23f',
    count = 10,
    kind: ConfettiKind = 'hit',
  ): void {
    const baseColor = nearestConfettiColor(color, tmpColor)
    const total = Math.max(1, Math.min(48, Math.round(count)))

    // Loose cassette tape only on explicit 'tape' bursts (turning the cassette outside combat);
    // combat hits, kills, cuts and shatters scatter pure cut-paper scraps only.
    let ribbonCount = 0
    if (kind === 'tape' && ribLive < 3) {
      ribbonCount = Math.min(2, 3 - ribLive, Math.max(1, Math.round(total * 0.2)))
    }
    const paperCount = kind === 'tape' ? Math.max(0, total - ribbonCount) : total

    for (let r = 0; r < ribbonCount; r++) {
      spawnTape(x, z, y)
    }

    for (let i = 0; i < paperCount; i++) {
      const s = allocPaper()
      if (!s.alive) live++
      s.alive = true
      s.age = 0
      const a = Math.random() * Math.PI * 2
      const spread = kind === 'dust' ? 0.16 : 0.26
      s.x = x + Math.cos(a) * Math.random() * spread
      s.z = z + Math.sin(a) * Math.random() * spread
      s.y = Math.max(0.08, y + (Math.random() - 0.3) * 0.25)

      if (kind === 'leaf' || kind === 'cut') {
        const spd = 1.4 + Math.random() * 2.2
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.0 + Math.random() * 2.2
        s.gravity = 4.2
        s.drag = 2.6
        s.flutter = 1.8
        s.life = 0.75 + Math.random() * 0.45
        s.color.copy(i % 3 === 0 ? paletteColors[3]! : i % 3 === 1 ? paletteColors[4]! : baseColor)
      } else if (kind === 'shatter') {
        const spd = 2.0 + Math.random() * 3.0
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.6 + Math.random() * 2.4
        s.gravity = 10.5
        s.drag = 1.2
        s.flutter = 0.35
        s.life = 0.6 + Math.random() * 0.35
        s.color.copy(i % 4 === 0 ? paletteColors[8]! : baseColor)
      } else if (kind === 'chest') {
        const spd = 1.2 + Math.random() * 2.6
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 3.4 + Math.random() * 2.8
        s.gravity = 4.5
        s.drag = 2.2
        s.flutter = 2.0
        s.life = 1.0 + Math.random() * 0.65
        s.color.copy(i % 2 === 0 ? paletteColors[2]! : paletteColors[i % paletteColors.length]!)
      } else if (kind === 'poof') {
        const spd = 1.5 + Math.random() * 2.6
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 1.8 + Math.random() * 2.2
        s.gravity = 4.4
        s.drag = 2.8
        s.flutter = 1.4
        s.life = 0.6 + Math.random() * 0.35
        s.color.copy(i % 3 === 0 ? paletteColors[8]! : baseColor)
      } else if (kind === 'tape') {
        const spd = 1.6 + Math.random() * 2.4
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.1 + Math.random() * 2.0
        s.gravity = 5.6
        s.drag = 2.4
        s.flutter = 1.4
        s.life = 0.55 + Math.random() * 0.35
        s.color.copy(i % 3 === 0 ? paletteColors[8]! : i % 3 === 1 ? baseColor : paletteColors[7]!)
      } else if (kind === 'crt') {
        const spd = 2.0 + Math.random() * 2.8
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.0 + Math.random() * 2.2
        s.gravity = 7.6
        s.drag = 2.2
        s.flutter = 1.1
        s.life = 0.45 + Math.random() * 0.32
        s.color.copy(i % 3 === 0 ? paletteColors[8]! : i % 3 === 1 ? baseColor : paletteColors[7]!)
      } else if (kind === 'dust') {
        const spd = 0.6 + Math.random() * 1.1
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 0.8 + Math.random() * 0.9
        s.gravity = 3.5
        s.drag = 3.2
        s.flutter = 0.6
        s.life = 0.35 + Math.random() * 0.2
        s.color.copy(paletteColors[8]!)
      } else {
        // 'hit' | 'spark'
        const spd = 2.0 + Math.random() * 2.8
        s.vx = Math.cos(a) * spd
        s.vz = Math.sin(a) * spd
        s.vy = 2.0 + Math.random() * 2.2
        s.gravity = 7.6
        s.drag = 2.2
        s.flutter = 1.1
        s.life = 0.45 + Math.random() * 0.32
        s.color.copy(i % 3 === 0 ? paletteColors[8]! : i % 5 === 0 ? paletteColors[2]! : baseColor)
      }

      s.spin = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 6)
      s.phase = Math.random() * Math.PI * 2
    }

    poseAccum = 1
    warmed = true
    mesh.visible = true
  }

  /** On a step: where they are now, and how many still fly. `low`: from how high over his feet the hero is left clear. */
  function stepPool(pool: Scrap[], hi: number, dt: number, groundY: number, heroX: number, heroZ: number, low: number): { active: number; nextHigh: number } {
    let active = 0
    let nextHigh = 0
    const floorY = groundY + 0.03
    for (let i = 0; i < hi; i++) {
      const s = pool[i]!
      if (!s.alive) continue
      s.age += dt
      if (s.age >= s.life) {
        s.alive = false
        continue
      }
      active++
      nextHigh = i + 1

      if (s.y > floorY || s.vy > 0) {
        const damp = Math.exp(-s.drag * dt)
        s.vx *= damp
        s.vz *= damp
        s.vy -= s.gravity * dt
        const flut = Math.sin(s.age * 9.5 + s.phase) * s.flutter
        s.x += (s.vx + Math.cos(s.phase) * flut) * dt
        s.z += (s.vz + Math.sin(s.phase) * flut) * dt
        s.y += s.vy * dt
        if (s.y < floorY) {
          s.y = floorY
          s.vy = 0
          s.vx *= 0.25
          s.vz *= 0.25
          s.spin = 0
          // Paper bits settle flat on the floor (frame 2 is the flat sliver), keeping their mirror side.
          if (s.row === 0) s.phase = s.phase > Math.PI ? 6 : 2
        }
      }
      // What would come before him in the picture goes to one side of him.
      const wide = s.row ? TAPE_WIDE[s.row - 1]! : 0.62
      const off = s.x - heroX
      const over = (s.y - groundY) * 0.64 - (s.z - heroZ) * 0.77
      if (Math.abs(off) < wide && over > low && over < (s.row ? 1.6 : 1.15)) s.x = heroX + (off < 0 ? -wide : wide)
    }
    return { active, nextHigh }
  }

  /** The live ones onto the mesh, from place `n` on; returns the next place. */
  function lay(pool: Scrap[], hi: number, n: number, dying: number): number {
    for (let i = 0; i < hi; i++) {
      const s = pool[i]!
      if (!s.alive) continue
      const frame = ((Math.floor(s.phase + s.age * s.spin) % FRAMES) + FRAMES) % FRAMES
      // (Lying on the ground a paper bit sits flush; a tape curl lifts slightly above the floor.)
      const lift = s.row ? 0.22 : 0.12
      at.set(Math.round(s.x * TILE) / TILE, Math.round((s.y + lift) * TILE) / TILE, Math.round(s.z * TILE) / TILE)
      size.x = s.phase > Math.PI ? -1 : 1
      mesh.setMatrixAt(n, matrix.compose(at, upright, size))
      mesh.setColorAt(n, s.color)
      cells.setXY(n, frame + (s.life - s.age < dying ? FRAMES : 0), ROWS - 1 - s.row)
      n++
    }
    return n
  }

  function update(dt: number, reducedMotion = false, groundY = 0.06, heroX = -99, heroZ = -99): void {
    if (live <= 0 && ribLive <= 0) {
      mesh.count = 0
      if (warmed) mesh.visible = false
      else warmed = true
      return
    }
    warmed = true
    const clampedDt = Math.max(0, Math.min(0.05, dt))
    ;({ active: live, nextHigh: highWater } = stepPool(scraps, highWater, clampedDt, groundY, heroX, heroZ, 0.3))
    ;({ active: ribLive, nextHigh: ribHighWater } = stepPool(ribbons, ribHighWater, clampedDt, groundY, heroX, heroZ, -0.7))
    if (live <= 0 && ribLive <= 0) {
      mesh.count = 0
      mesh.visible = false
      return
    }
    mesh.visible = true

    // Seen on the 12 fps stop-motion beat.
    poseAccum += clampedDt
    const step = reducedMotion ? 0.16 : 1 / PAPER_PALETTE.defaultPoses
    if (poseAccum < step) return
    poseAccum = 0
    mesh.count = lay(ribbons, ribHighWater, lay(scraps, highWater, 0, 0.16), 0.22)
    mesh.visible = mesh.count > 0
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    cells.needsUpdate = true
  }

  function clear(): void {
    for (let i = 0; i < highWater; i++) scraps[i]!.alive = false
    for (let i = 0; i < ribHighWater; i++) ribbons[i]!.alive = false
    live = 0
    highWater = 0
    ribLive = 0
    ribHighWater = 0
    poseAccum = 1
    mesh.count = 0
    if (warmed) mesh.visible = false
  }

  function dispose(): void {
    geo.dispose()
    sheet.dispose()
    mat.dispose()
    mesh.dispose()
    fxGroup.remove(group)
  }

  return {
    group,
    spawn,
    update,
    clear,
    activeCount: () => live + ribLive,
    dispose,
  }
}
