/**
 * The blocks that stand on one side of the tape only (tiles '□' and '◇'): a stack of cut card, squares with a cyan mark on
 * Side A, diamonds with a magenta one on Side B. On the other side the stack is gone and its outline is left on the
 * floor, dashed as a line to cut along, so what a turn of the tape will do shows beforehand. The stack goes up and down
 * a sheet at a time. 16 px to a tile; the sheets lie a pixel askew, as a hand puts them.
 *
 * Every zone whose maps have such a tile calls `standBlocks` (the Paperwood and the Understory have them): the engine
 * draws none itself.
 */
import * as THREE from 'three'
import { createPaperDepthMaterial, createPaperSurfaceMaterial, inkTexture } from '../paperShader'
import { rnd } from '../forestSheets'
import type { ZoneBuildContext } from './types'

/** Active STAND CLEAR floor jam signal (shared between `view.ts` and `blocks.ts`, zero per-frame allocations). */
const JAM_MS = 360
const jamState = { tx: -999, ty: -999, start: -9999 }

/** Trigger a brief red-white floor pulse and 1-frame sheet rattle on the tile that refused a tape flip. */
export function jamViewTile(tx: number, ty: number): void {
  jamState.tx = Math.floor(tx)
  jamState.ty = Math.floor(ty)
  jamState.start = performance.now()
}

export interface JamHighlight {
  update(getGroundY: (x: number, y: number) => number, reduced: boolean): void
  dispose(): void
}

/** A reusable 1-tile pixel warning frame mounted on `fxGroup` so STAND CLEAR signposts both `□`/`◇` blocks and Side-B bridges. */
export function createJamHighlight(parent: THREE.Group): JamHighlight {
  const px: Array<string | null> = []
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const edge = Math.min(x, y, PX - 1 - x, PX - 1 - y)
    const dash = ((x + y) % 4) < 3
    const diag = Math.abs(x - y) <= 0 || Math.abs(x + y - (PX - 1)) <= 0
    if (edge === 0 && dash) px.push('#ffffff')
    else if (edge === 1) px.push('#ff3868')
    else if (edge === 2 && (x + y) % 2 === 0) px.push('#ff8aa8')
    else if (edge >= 4 && edge <= 6 && diag) px.push('#ff3868')
    else px.push(null)
  }
  const tex = inkTexture(px, PX)
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.rotateX(-Math.PI / 2)
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'paper-jam-tile'
  mesh.renderOrder = 22
  mesh.visible = false
  parent.add(mesh)

  return {
    update(getGroundY, reduced) {
      const elapsed = performance.now() - jamState.start
      if (elapsed < 0 || elapsed >= JAM_MS) {
        mesh.visible = false
        return
      }
      const k = 1 - elapsed / JAM_MS
      // Snappy 1-frame pixel rattle at the start of refusal
      const rattle = !reduced && elapsed < 110 ? ((Math.floor(elapsed / 28) % 2 ? 1 : -1) / PX) : 0
      const gy = getGroundY(jamState.tx + 0.5, jamState.ty + 0.5)
      mesh.position.set(jamState.tx + 0.5 + rattle, gy + 0.045, jamState.ty + 0.5)
      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 0.045)
      mat.opacity = Math.min(1, k * 1.35 * pulse)
      mesh.visible = true
    },
    dispose() {
      parent.remove(mesh)
      geo.dispose()
      mat.dispose()
      tex.dispose()
    },
  }
}

const PX = 16
const CELL = PX + 2
const SHEETS = 7
/** From one sheet to the next, tiles: two pixels. */
const STEP = 2 / PX
const CREAM = '#f3e4cb'
const INK = '#150d2a'

interface Card { body: string; dots: string; low: string; mark: string; glow: string; floor: string }
const CARDS: readonly [Card, Card] = [
  { body: '#3a2f70', dots: '#4e4290', low: '#c9b49c', mark: '#6ffaff', glow: '#2fb4c8', floor: '#1f93b4' },
  { body: '#3c1c5c', dots: '#572a7c', low: '#b795b8', mark: '#ff8ad0', glow: '#ff2fa0', floor: '#d0307c' },
]

/** One row a side of the tape: a sheet in the stack, the top one, the outline on the floor. */
function picture(lit: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = CELL * 3
  canvas.height = CELL * 2
  const g = canvas.getContext('2d')!
  CARDS.forEach((c, side) => {
    const put = (cell: number, x: number, y: number, ink: string | null) => {
      if (!ink) return
      g.fillStyle = ink
      g.fillRect(cell * CELL + 1 + x, side * CELL + 1 + y, 1, 1)
    }
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const [dx, dy] = [Math.abs(x - 7.5), Math.abs(y - 7.5)]
      /** Rings from the edge inwards: 0 is the outermost pixel of the sheet. */
      const ring = side ? Math.floor((8.6 - dx - dy) * 0.75) : 6 - Math.floor(Math.max(dx, dy))
      if (side ? dx + dy > 8.6 : ring < 0) continue
      const dot = (x + y) % 2 === 0
      const mark = side ? dx + dy < 4.2 && dx + dy > 1.2 : ring === 3
      const hole = side ? dx + dy <= 1.2 : ring > 3
      if (!lit) {
        put(0, x, y, ring === 0 ? (y > 10 || side ? CREAM : c.low) : INK)
        put(1, x, y, ring === 0 ? CREAM : ring === 1 ? INK : mark ? c.mark : hole ? INK : dot && y < 7 ? c.dots : c.body)
      } else if (mark) put(1, x, y, c.mark)
      const dash = side ? dx + dy > 6.8 && x % 4 !== 1 : ring === 0 && (dx > dy ? y : x) % 4 < 3
      if (dash || (side ? dx + dy < 4.2 && dx + dy > 1.8 : ring === 4)) put(2, x, y, c.floor)
    }
  })
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function standBlocks(ctx: ZoneBuildContext): void {
  const blocks = ctx.atlas.viewBlocks
  if (!blocks.length) return
  const map = picture(false)
  const lit = picture(true)
  const mat = createPaperSurfaceMaterial({ map, emissiveMap: lit, emissiveIntensity: 0.55, alphaTest: 0.5, side: THREE.DoubleSide, fibreScale: 1.6, fibreStrength: 0.75, cutEdge: 0, foldCrease: 0 })
  const depth = createPaperDepthMaterial(map, 0.5, 0)
  for (const r of [map, lit, mat, depth]) ctx.trackDisposable(r)

  type Quad = { x: number; y: number; z: number; cell: number; side: number }
  const mesh = (quads: Quad[], shadow: boolean) => {
    const pos: number[] = []
    const norm: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    for (const q of quads) {
      const n = pos.length / 3
      const [u, v] = [q.cell * CELL + 1, q.side * CELL + 1]
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [1, 0]] as const) {
        pos.push(q.x + a, q.y, q.z + b)
        norm.push(0, 1, 0)
        uv.push((u + a * PX) / (CELL * 3), 1 - (v + b * PX) / (CELL * 2))
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeBoundingSphere()
    ctx.trackDisposable(geo)
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = shadow
    m.receiveShadow = true
    m.customDepthMaterial = depth
    ctx.addDynamic(m)
    return m
  }

  const floor = blocks.map((b): Quad => ({ x: b.col, y: ctx.groundY(b.col + 0.5, b.row + 0.5) + 0.02, z: b.row, cell: 2, side: b.shape === 'square' ? 0 : 1 }))
  mesh(floor, false)
  const stacks = [0, 1].map((side) => {
    const quads = floor.filter(q => q.side === side).flatMap(q => Array.from({ length: SHEETS }, (_, i): Quad => {
      const askew = (salt: number) => (i === SHEETS - 1 ? 0 : Math.floor(rnd(q.x + i, q.z, salt) * 3) - 1) / PX
      return { x: q.x + askew(3), y: q.y + (i + 1) * STEP, z: q.z + Math.min(0, askew(5)), cell: i === SHEETS - 1 ? 1 : 0, side }
    }))
    if (!quads.length) return null
    const m = mesh(quads, true)
    let was = SHEETS
    return (open: number) => {
      const up = Math.round(open * SHEETS)
      m.visible = up > 0
      if (up === was) return
      was = up
      const at = m.geometry.getAttribute('position') as THREE.BufferAttribute
      quads.forEach((q, i) => { for (let k = 0; k < 4; k++) at.setY(i * 4 + k, q.y - Math.max(0, (i % SHEETS) + 1 - up) * STEP) })
      at.needsUpdate = true
    }
  })
  ctx.addAnimator((u) => {
    stacks[0]?.(1 - u.sideMix)
    stacks[1]?.(u.sideMix)
  })
  for (const b of blocks) if (b.shape === 'diamond') ctx.addLight({ x: b.col + 0.5, y: b.row + 0.5, z: 0.8, r: 2.2, color: CARDS[1].glow, a: 0.004, sideBBoost: 70 })
}
