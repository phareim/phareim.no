/**
 * Puts what is drawn in the Paperwood's inks on the stage: one palette that turns (`turnInks`), the cards as a mesh a
 * chunk, and, out of doors, the ground. The screens round the hero are drawn as he comes in; the rest of the ground
 * follows a block a frame, nearest first, so coming in costs a few blocks and not the whole wood.
 */
import * as THREE from 'three'
import { has } from '../../../../engine/index'
import type { MapState } from '../../../../types'
import type { MapGround } from '../../atlas8bit'
import type { ZoneBuildContext } from '../types'
import type { Cards } from './cards'
import { BARE, PW_INKS, PW_ROWS, pwPalette, turnInks } from './inks'
import type { Ground } from './ground'
import { createPwMaterials, type PwMaterials } from './material'

const PX = 16
/** Tiles in a block of ground. */
const BW = 16
const BH = 12

export interface PwStage { mats: PwMaterials; meshes: Map<string, THREE.Mesh> }

export function mountPw(ctx: ZoneBuildContext, cards: Cards, ground: Ground | null): PwStage {
  const base = pwPalette()
  const now = base.slice()
  const mats = createPwMaterials(now, cards.atlas, ground && { ink: ground.both ?? ground.ink, w: ground.w, h: ground.h, two: !!ground.both, canvas: ctx.atlas.groundTexture })
  ctx.trackDisposable(mats)
  const s = ctx.state

  const meshes = new Map<string, THREE.Mesh>()
  const see = () => { mats.hero.set(s.hero.x, ctx.groundY(s.hero.x, s.hero.y) + 0.6, s.hero.y) }
  for (const { key, geometry } of cards.geometries()) {
    const mesh = new THREE.Mesh(geometry, mats.card)
    mesh.name = `pw-${key}`
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.customDepthMaterial = mats.depth
    mesh.onBeforeRender = see
    ctx.addDynamic(mesh)
    ctx.trackDisposable(geometry)
    meshes.set(key, mesh)
  }

  ctx.addAnimator((u) => {
    turnInks(now, base, { t: u.stopTime, reduced: u.reduced, done: has(s, 'pw.done') })
    mats.palette.needsUpdate = true
  })
  if (ground) ctx.atlas.setGround(groundOf(ctx, ground, mats, base))
  return { mats, meshes }
}

function groundOf(ctx: ZoneBuildContext, ground: Ground, mats: PwMaterials, base: Uint8Array): MapGround {
  const { cols, rows } = ctx
  // What each ink is on the canvas (which the floor's marks are painted over), as one 32-bit number.
  const as32 = new Uint32Array(256)
  const bytes = new Uint8Array(as32.buffer)
  for (let i = 0; i < 256; i++) {
    const o = ((i & BARE ? 2 : PW_ROWS - 1) * PW_INKS + (i & 127)) * 4
    bytes.set([base[o]!, base[o + 1]!, base[o + 2]!, 255], i * 4)
  }
  const blocks: Array<{ x: number; y: number }> = []
  for (let y = 0; y < rows; y += BH) for (let x = 0; x < cols; x += BW) blocks.push({ x, y })
  const { hero } = ctx.state
  /** The waiting block nearest the hero, taken out of the queue. */
  const next = () => {
    let at = -1
    let least = Infinity
    blocks.forEach((b, i) => {
      const d = Math.max(Math.abs(b.x + BW / 2 - hero.x) / 1.6, Math.abs(b.y + BH / 2 - hero.y))
      if (d < least) { least = d; at = i }
    })
    return at < 0 ? null : blocks.splice(at, 1)[0]!
  }

  let known: string[] | null = null
  const patch = new THREE.DataTexture(new Uint8Array(BW * BH * PX * PX), BW * PX, BH * PX, THREE.RedFormat, THREE.UnsignedByteType)
  patch.unpackAlignment = 1
  ctx.trackDisposable(patch)
  const at = new THREE.Vector2()

  const show = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    const w = (x1 - x0) * PX
    const h = (y1 - y0) * PX
    const img = g.createImageData(w, h)
    const out = new Uint32Array(img.data.buffer)
    for (let y = 0; y < h; y++) for (let x = 0, i = (y0 * PX + y) * ground.w + x0 * PX; x < w; x++, i++) out[y * w + x] = as32[ground.ink[i]!]!
    g.putImageData(img, x0 * PX, y0 * PX)
  }
  const draw = (tiles: readonly string[], g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    const X0 = Math.max(0, x0)
    const Y0 = Math.max(0, y0)
    const X1 = Math.min(cols, x1)
    const Y1 = Math.min(rows, y1)
    ground.paint(tiles, X0, Y0, X1, Y1)
    show(g, X0, Y0, X1, Y1)
  }

  return {
    material: mats.ground,
    paint(map: MapState, g) {
      if (!known) {
        // Everything the camera can show from here, at once.
        const seen = (b: { x: number; y: number }) => Math.abs(b.x + BW / 2 - hero.x) <= 12 + BW / 2 && Math.abs(b.y + BH / 2 - hero.y) <= 8 + BH / 2
        for (const b of blocks) if (seen(b)) draw(map.tiles, g, b.x, b.y, b.x + BW, b.y + BH)
        blocks.splice(0, blocks.length, ...blocks.filter(b => !seen(b)))
      } else {
        map.tiles.forEach((t, i) => {
          if (t === known![i]) return
          const x = i % cols
          const y = (i - x) / cols
          draw(map.tiles, g, x - 1, y - 1, x + 2, y + 2)
        })
      }
      known = map.tiles.slice()
      mats.floor!.needsUpdate = true
    },
    more(renderer, canvases) {
      const b = next()
      if (!b) return null
      const [first, second] = canvases
      draw(known!, first!, b.x, b.y, b.x + BW, b.y + BH)
      show(second!, b.x, b.y, Math.min(cols, b.x + BW), Math.min(rows, b.y + BH))
      const px = patch.image.data as Uint8Array
      const w = BW * PX
      for (let y = 0; y < BH * PX; y++) px.set(ground.ink.subarray((b.y * PX + y) * ground.w + b.x * PX, (b.y * PX + y) * ground.w + b.x * PX + w), y * w)
      patch.needsUpdate = true
      renderer.copyTextureToTexture(patch, mats.floor!, null, at.set(b.x * PX, b.y * PX))
      return { x: b.x * PX, y: b.y * PX, w, h: BH * PX }
    },
  }
}
