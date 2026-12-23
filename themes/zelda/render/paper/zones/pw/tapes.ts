/**
 * The slack tapes: where `MapDef.tapes` are not taut the tape lies over the hole in folds, let go of at both banks. (Taut,
 * it is the road: `ground.ts`.) One mesh a tape, there while it is slack. And where the left run snapped, two torn ends.
 */
import type * as THREE from 'three'
import { tapeTaut } from '../../../../engine/index'
import type { ZoneBuildContext } from '../types'
import { rnd } from '../../forestSheets'
import { Art, type Cards } from './cards'
import { I } from './inks'

/** A length of tape seen flat, its edges bright. */
function length(w: number, h: number, back: boolean): Art {
  const a = new Art(w, h)
  a.rect(0, 0, w, h, back ? I.tape3 : I.tape1)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, w - 1 - x)
    const c = e < 1 ? I.tapeE : e === 3 ? I.run0 + (y >> 1) % 12 : e === 5 ? I.tape0 : back && (x + y) % 5 === 0 ? I.tapeE : !back && Math.abs(x - w * 0.36) < 2.5 && (x + y) % 2 ? I.tape3 : 0
    if (c) a.set(x, y, c)
  }
  return a
}

/** Along a line of points, `wide` tiles across; each has a height, a turn (radians) and a step to the side. */
function ribbon(cards: Cards, art: Art, pts: ReadonlyArray<{ x: number; y: number; z: number; roll: number; wide: number }>, chunk: string): void {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const l = (p: typeof a, s: number) => [p.x + (Math.cos(p.roll) * p.wide * s) / 2, p.y + (Math.sin(p.roll) * p.wide * s) / 2, p.z] as const
    const v0 = ((i - 1) * 8) % art.h
    cards.quad(art, l(a, -1), l(b, -1), l(b, 1), l(a, 1), { chunk, crop: [0, v0, art.w, Math.min(art.h, v0 + 8)] })
  }
}

export interface TapeStage { show(meshes: Map<string, THREE.Mesh>): void }

export function buildTapes(ctx: ZoneBuildContext, cards: Cards): TapeStage {
  const tapes = ctx.def.tapes ?? []
  tapes.forEach((t, n) => {
    const rows = new Map<number, number[]>()
    for (const i of t.at) { const y = Math.floor(i / ctx.cols); rows.set(y, [...(rows.get(y) ?? []), i % ctx.cols]) }
    const ys = [...rows.keys()].sort((a, b) => a - b)
    const mid = (y: number) => { const r = rows.get(Math.max(ys[0]!, Math.min(ys[ys.length - 1]!, y)))!; return (r[0]! + r[r.length - 1]! + 1) / 2 }
    const wide = Math.min(1.9, rows.get(ys[0]!)!.length * 0.86)
    const z0 = ys[0]! - 0.12
    const z1 = ys[ys.length - 1]! + 1.12
    const steps = Math.round((z1 - z0) * 6)
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const k = i / steps
      const z = z0 + (z1 - z0) * k
      const in1 = Math.min(1, Math.min(k, 1 - k) * 5)
      // Folds, tall where it was let go of, lying over on one side.
      const fold = Math.sin(k * Math.PI * (steps / 3.4))
      return {
        x: mid(Math.floor(z)) + Math.sin(k * 7 + n * 2) * 0.24 * in1,
        z: z + fold * 0.1 * in1,
        y: 0.07 + in1 * (Math.max(0, fold) * 0.24 - 0.02),
        roll: Math.sin(k * 9 + n) * 0.22 * in1,
        wide: wide * (1 - 0.12 * in1 * rnd(i, n, 421)),
      }
    })
    ribbon(cards, length(24, 48, n % 2 === 1), pts, `slack${n}`)
  })
  // The left run: it went with a bang once. Two ends, curled up like shavings.
  const torn = length(40, 40, false)
  for (let x = 0; x < 40; x++) { const y = Math.round(33 + Math.sin(x * 1.3) * 3 + Math.sin(x * 0.41) * 3); torn.rect(x, y, 1, 40, 0) }
  for (const [x, z, way] of [[13.5, 39.1, 1], [6.8, 42, -1]] as const) {
    let y = 0.06
    let at = z
    let a = 0
    const pts = Array.from({ length: 11 }, (_, i) => {
      const p = { x: x + i * 0.03 * way, y, z: at, roll: 0.05 * way, wide: 1.5 }
      a += 0.13 + i * 0.045
      at += Math.cos(a) * 0.19 * way
      y += Math.sin(a) * 0.19
      return p
    })
    if (way < 0) pts.reverse()
    ribbon(cards, torn, way > 0 ? pts : pts, 'torn')
  }
  const s = ctx.state
  return {
    show(meshes) {
      tapes.forEach((t, n) => { const m = meshes.get(`slack${n}`); if (m) m.visible = !tapeTaut(s, t) })
    },
  }
}
