/**
 * The Understory in the paper engine: the wood from behind. Twelve rooms, each a hole cut down through a stack of card
 * (`under/stack.ts`) with a picture of its own standing at the back of it like a page of a pop-up book, the light that
 * falls in it, and what stood there then, which only Side B shows (`under/rooms*.ts`). A room is built when the hero is
 * in it or next door, and its picture stands up as he comes in and folds down when it would be in the way.
 */
import { standBlocks } from './blocks'
import * as THREE from 'three'
import type { GameState } from '../../../types'
import { ROOM_INKS, UNDERSTORY } from '../../looks/understory'
import type { ZonePropModule } from './types'
import { furnish, ROOM_KEYS } from './under/rooms'
import { buildStack } from './under/stack'
import { edgeMaterial, HERO, RoomStage } from './under/stage'

/** The page opening, a height a beat. */
const POP = [0.06, 0.42, 0.86, 1.07, 0.97, 1]
/** How long a frame of an arrival's dark may build. */
const DARK_MS = 14

interface Built { stage: RoomStage; key: string; pop: number; up: boolean; /** What is still to be put up in it, on the next beat. */ rest: (() => void) | null }

export const understoryZone: ZonePropModule = {
  id: 'understory',
  matches: mapId => mapId === 'understory',
  build(ctx) {
    standBlocks(ctx)
    const { w, h } = ctx.def.cell!
    const nx = ctx.cols / w
    const ny = ctx.rows / h
    const root = new THREE.Group()
    ctx.addDynamic(root)
    const edges = edgeMaterial()
    ctx.trackDisposable(edges)
    const rooms: Array<Built | null> = Array.from({ length: nx * ny }, () => null)
    ctx.trackDisposable({ dispose() { for (const r of rooms) r?.stage.dispose() } })

    const at = (s: GameState, x: number, y: number) => (x < 0 || y < 0 || x >= ctx.cols || y >= ctx.rows ? '#' : s.map.tiles[y * ctx.cols + x]!)
    /** What a room is built of: its walls and furniture as they stand, and the flags its picture asks for. */
    const keyOf = (i: number, s: GameState) => {
      const ox = (i % nx) * w
      const oz = Math.floor(i / nx) * h
      let k = (ROOM_KEYS[i] ?? []).map(f => (s.flags[f] ? '1' : '0')).join('')
      for (let y = oz; y < oz + h; y++) for (let x = ox; x < ox + w; x++) { const t = at(s, x, y); k += '#%^O~'.includes(t) || UNDERSTORY.zone!(t, x, y) ? t : '.' }
      return k
    }

    const make = (i: number, s: GameState, key: string): Built => {
      const ox = (i % nx) * w
      const oz = Math.floor(i / nx) * h
      const [glow, spark] = ROOM_INKS[i]!
      const stage = new RoomStage(ox, oz, glow)
      buildStack(stage, { ox, oz, w, h, cols: ctx.cols, rows: ctx.rows, tile: (x, y) => at(s, x, y), glow, spark, name: ctx.def.cells?.[`${i % nx},${Math.floor(i / nx)}`]?.name ?? '' }, edges)
      const rest = () => furnish(i, { stage, w, h, glow, spark, tile: (x, y) => at(s, x + ox, y + oz), flag: f => !!s.flags[f] })
      root.add(stage.base, stage.set)
      return { stage, key, pop: 0, up: false, rest }
    }

    let whole = false
    ctx.addBusy(() => !whole)
    let version = -1
    let flags = -1
    ctx.addAnimator((u) => {
      const s = u.s
      HERO.set(s.hero.x, s.hero.y)
      const z = s.scroll?.to ?? s.zone
      const cx = Math.max(0, Math.min(nx - 1, Math.floor((z.x + z.w / 2) / w)))
      const cy = Math.max(0, Math.min(ny - 1, Math.floor((z.y + z.h / 2) / h)))
      const here = cy * nx + cx
      const stale = s.map.version !== version || (s.flagsVersion ?? 0) !== flags
      version = s.map.version
      flags = s.flagsVersion ?? 0
      let work = false
      // In the dark of an arrival there is no beat to keep: as much as a frame has room for, and nothing opens yet.
      const t0 = u.dark ? performance.now() : 0
      const full = () => work && !(u.dark && performance.now() - t0 < DARK_MS)
      whole = true
      for (const i of [here, ...rooms.keys()]) {
        const x = i % nx
        const y = Math.floor(i / nx)
        const near = Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1
        let r = rooms[i]!
        if (!near) {
          if (r) { r.stage.dispose(); rooms[i] = null }
          continue
        }
        if (!r || stale) {
          const key = keyOf(i, s)
          if (r?.key !== key && (!full() || i === here || r)) {
            const old = r
            rooms[i] = r = make(i, s, key)
            if (old) { r.rest!(); r.rest = null; r.pop = old.pop; r.up = old.up; old.stage.dispose() }
            work = true
          }
        }
        if (!r) { whole = false; continue }
        // The room he is in, or one that has changed before his eyes, is whole at once; a room next door in two beats.
        if (r.rest) {
          if (full() && i !== here) { whole = false; continue }
          r.rest()
          r.rest = null
          work = true
        }
        // (Shown to the machine, which has its own first look at everything to take, and to nobody else.)
        if (u.dark) { r.pop = 0; r.stage.set.scale.y = 1; r.stage.set.visible = true; continue }
        // A picture south of the hero's room would stand between him and the eye.
        const up = y <= cy
        if (up !== r.up) { r.up = up; if (up) r.pop = 0 }
        r.pop = u.reduced ? (up ? POP.length : 0) : Math.max(0, Math.min(POP.length, r.pop + (up ? 1 : -2)))
        r.stage.set.visible = r.pop > 0
        r.stage.set.scale.y = r.pop > 0 ? POP[r.pop - 1]! : 1
      }
    })
  },
}
