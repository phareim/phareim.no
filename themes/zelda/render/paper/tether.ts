/**
 * The tether between the twins of the Deep Lab. It burns along the line between them (`engine/bosses.ts`), so it is
 * strung along just that line, as high as the hero's belt, in the stage itself: a twin or a pillar nearer the camera
 * stands before it, and its shadow on the floor says where to jump. A stair of square pixels, whatever way it runs:
 * a hard shadow, the card's pale edge, a line of ink, the two twins' colours, and the thought running down the middle.
 */
import * as THREE from 'three'
import type { Enemy, GameState } from '../../types'
import { TILE } from '../../types'
import type { Light } from '../tiles'

const PX = 1 / TILE
/** The feet of those who stand at y, and how high over the floor the line hangs (tiles). */
const FEET = 0.375
const HIGH = 0.36
/** Px of the line to a stair, and how much of it is left out at a twin, who is that wide (less under the hem of one it leaves southwards). */
const STEP = 2
const BODY = 0.72
const HEM = 0.32
const MAX_STAIRS = 128
/** From under to over, each drawn whole before the next: how wide a stair is, px. */
const PLIES = [3, 7, 5, 3, 1] as const
const [SHADOW, CARD, INK, CORE] = [0, 1, 2, 4]

const COLOR = {
  shadow: new THREE.Color('#0c0718'),
  card: new THREE.Color('#cbb09c'),
  ink: new THREE.Color('#0b0616'),
  a: new THREE.Color('#2ff3ff'),
  b: new THREE.Color('#ff2fa0'),
  core: new THREE.Color('#ffffff'),
}

export interface Tether {
  /** Strung between the two while both are up; `lights` gets what it throws. */
  sync(s: GameState, time: number, reduced: boolean, lights: Light[], ground: (x: number, y: number) => number): void
  dispose(): void
}

const up = (e: Enemy, s: GameState) => e.kind === 'gemini' && !e.dead && e.ai.mode !== 'down' && e.cell === s.zoneIndex

export function createTether(group: THREE.Group): Tether {
  const geo = new THREE.PlaneGeometry(1, 1)
  // (See-through only to come after all that stands, and to be laid ply on ply instead of by depth.)
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_STAIRS * PLIES.length)
  mesh.name = 'paper-tether'
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.setColorAt(0, COLOR.core)
  mesh.count = 0
  mesh.visible = false
  group.add(mesh)

  const pos = new THREE.Vector3()
  const size = new THREE.Vector3()
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler((-12 * Math.PI) / 180, 0, 0))
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
  const m = new THREE.Matrix4()

  function sync(s: GameState, time: number, reduced: boolean, lights: Light[], ground: (x: number, y: number) => number): void {
    let a: Enemy | undefined
    let b: Enemy | undefined
    let any = false
    for (const e of s.map.enemies) {
      if (e.kind === 'gemini') any = true
      if (!up(e, s)) continue
      if (!a) a = e
      else b = e
    }
    // (There with nothing to show from the map's first frame on: its shader is not to be made in the fight.)
    mesh.visible = any
    mesh.count = 0
    if (!a || !b) return
    if (a.home.x > b.home.x) [a, b] = [b, a]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const long = Math.hypot(dx, dy)
    const from = BODY - HEM * Math.max(0, dy / long)
    const seen = long - from - BODY + HEM * Math.max(0, -dy / long)
    const n = Math.min(MAX_STAIRS, Math.floor(seen * TILE / STEP))
    if (!(n > 1)) return
    const beat = reduced ? 0 : Math.floor(time * 12)
    const z = ground(a.x + dx / 2, a.y + dy / 2)
    let i = 0
    for (let ply = 0; ply < PLIES.length; ply++) {
      const w = PLIES[ply]!
      for (let k = 0; k <= n; k++) {
        const t = (from + (k / n) * seen) / long
        // It shivers a pixel to the side, not at its ends.
        const kick = ply === SHADOW || k < 3 || k > n - 3 ? 0 : [0, 1, 0, -1][((k >> 2) * 7 + (beat >> 1) * 3) % 4]!
        const x = Math.round((dx * t - (dy / long) * kick * PX) * TILE) * PX
        const y = Math.round((dy * t + (dx / long) * kick * PX) * TILE) * PX
        if (ply === CORE && (k + n * 12 - beat) % 9 > 5) continue
        pos.set(a.x + x, z + (ply === SHADOW ? 0.03 : HIGH), a.y + FEET + y)
        size.set(w * PX, w * PX, 1)
        mesh.setMatrixAt(i, m.compose(pos, ply === SHADOW ? flat : upright, size))
        // One's colour gives way to the other's in the middle, stair by stair.
        const mix = k / n + ((k * 5) % 8 - 3.5) / 28
        mesh.setColorAt(i, ply === SHADOW ? COLOR.shadow : ply === CARD ? COLOR.card : ply === INK ? COLOR.ink : ply === CORE ? COLOR.core : mix < 0.5 ? COLOR.a : COLOR.b)
        i++
      }
    }
    mesh.count = i
    // (Only as much as is in use is sent.)
    mesh.instanceMatrix.clearUpdateRanges()
    mesh.instanceMatrix.addUpdateRange(0, i * 16)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.clearUpdateRanges()
    mesh.instanceColor!.addUpdateRange(0, i * 3)
    mesh.instanceColor!.needsUpdate = true
    for (const [q, color] of [[0.3, '#2ff3ff'], [0.7, '#ff2fa0']] as const) lights.push({ x: a.x + dx * q, y: a.y + dy * q, r: 2, color, a: 0.55 })
  }

  return {
    sync,
    dispose() {
      group.remove(mesh)
      geo.dispose()
      mat.dispose()
      mesh.dispose()
    },
  }
}
