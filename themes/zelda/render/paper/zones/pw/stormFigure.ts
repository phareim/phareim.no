/**
 * The Clockmaker ("the one with the hat" — Alma & Mossa's father): an unprinted bare-card
 * paper cutout rendered only when a Paperwood lightning flash strips ink & tape off the wood
 * (`engine/storm.ts`, `G10`). Echoes `finaleFigures.ts` (`gent`): tall gentleman's hat, long
 * overcoat, and a pocket-watch chain with an open hook and no watch on it.
 *
 * Uses `inkTexture()` (`Uint8Array` DataTexture — zero HTML canvas, immune to iOS purge),
 * `wobble: 0` (he stands completely motionless while lit), and pre-warms both poses under
 * the floor during the first two frames so the very first flash has zero shader hitch.
 */
import * as THREE from 'three'
import { createPaperDepthMaterial, createPaperStandeeMaterial, inkTexture } from '../../paperShader'
import type { ZoneBuildContext } from '../types'

/** Paperwood bare-card inks matching `zones/pw/inks.ts` (`WHITE`, `BARES`). */
const INK: Record<string, string | null> = {
  '.': null,
  h: '#fffcf6', // scissor-cut top/edge highlight
  c: '#f6f2ea', // bare unprinted cardstock
  f: '#dcd6e2', // soft coat light ply
  s: '#b6aec4', // shaded coat / brim underside
  d: '#867e9c', // deep lapel / hatband / trouser shade
  w: '#fff4c8', // pale pocket-watch chain glint (empty hook)
  l: '#36324c', // crisp dry-nib pencil cutout outline & eyes
}

// 20 x 32 bare-card cutout: iconic tall hat + wide brim, long coat, empty pocket-watch chain.
const STILL_ROWS = [
  '.....llllllllll.....',
  '....lhhhhhhhhhhl....',
  '....lhccccccccdl....',
  '....lhcccccfccdl....',
  '....lhcccssfccdl....',
  '....lhdddddddddl....',
  '..lllhhhhhhhhhhlll..',
  '.lhhllllllllllllhhl.',
  '..lllssccccccsslll..',
  '....lhccccccccdl....',
  '....lhcclccclcdl....',
  '....lhccccccccdl....',
  '....lhcllllllcdl....',
  '.....llccssccdl.....',
  '...lllhlcccllhlll...',
  '..lhcccllcllcssddl..',
  '..lhccflcclcfssddl..',
  '..lhccflcwcfcssddl..',
  '..lhccflfcwfcssddl..',
  '..lhccflfcfwcssddl..',
  '..lhcsflfcffwssddl..',
  '..lhssflfcffwdsddl..',
  '..lhddflfcffddsddl..',
  '...lllflfcffddlll...',
  '...lhfflfcffddsdl...',
  '...lhfflfcffddsdl...',
  '...lhsslfcffddsdl...',
  '...lhddsfcssddsdl...',
  '...lllllddsddllll...',
  '.....lhdd..dddl.....',
  '.....lhdd..dddl.....',
  '....lllll..lllll....',
] as const

// 20 x 32 stop-11 pose: hat lifted cleanly off to the left with a clear silhouette gap, bowing gently.
const TIP_ROWS = [
  '.llllllll...........',
  'lhhhhhhhl...........',
  'lhcccccdl...........',
  'lhcccfcdl...........',
  'lhddddddl...........',
  'lhhllllhhl..........',
  '.llssssll...........',
  '..lhl...llllll......',
  '..lhl..lhhssddl.....',
  '..lhl..lhcccccdl....',
  '..lhl..lhcclcldl....',
  '..lcl..lhcccccdl....',
  '..lcl..lhclllldl....',
  '...lcl..llcccdl.....',
  '...lhclllccclhlll...',
  '....lhccllcllcssdl..',
  '....lhccflcclcssddl.',
  '....lhccflcwcfssddl.',
  '....lhccflfcwfssddl.',
  '....lhccflfcfwssddl.',
  '....lhcsflfcffwsddl.',
  '....lhssflfcffdsddl.',
  '....lhddflfcffdsddl.',
  '....lllflfcffddlll..',
  '....lhfflfcffddsdl..',
  '....lhfflfcffddsdl..',
  '....lhsslfcffddsdl..',
  '....lhddsfcssddsdl..',
  '....lllllddsddllll..',
  '.....lhdd..dddl.....',
  '.....lhdd..dddl.....',
  '....lllll..lllll....',
] as const

const FIG_W = 20
const FIG_H = 32
const WORLD_W = 1.35
const WORLD_H = 2.16
const TILT_X = -0.18

function rowsToTexture(rows: readonly string[]): THREE.DataTexture {
  const px: Array<string | null> = []
  for (const r of rows) {
    for (let x = 0; x < FIG_W; x++) px.push(INK[r[x] ?? '.'] ?? null)
  }
  return inkTexture(px, FIG_W)
}

export interface StormFigureRig {
  /** Place, show/hide, and select pose (`still` vs stop-11 hat `tip`). Pre-warms in the dark on the first 2 frames. */
  update(opts: {
    visible: boolean
    x: number
    y: number
    tip: boolean
    heroX: number
    heroY: number
  }): void
}

/** Mounts the pre-warmed bare-card Clockmaker cutout on the Paperwood stage. */
export function mountStormFigure(ctx: ZoneBuildContext): StormFigureRig {
  const geo = new THREE.PlaneGeometry(WORLD_W, WORLD_H)
  // Bottom-pin the plane at y = 0 so the boots rest directly on the Paperwood ground sheet.
  geo.translate(0, WORLD_H * 0.5, 0)
  ctx.trackDisposable(geo)

  const makePose = (rows: readonly string[], name: string) => {
    const tex = rowsToTexture(rows)
    const mat = createPaperStandeeMaterial({
      map: tex,
      alphaTest: 0.5,
      fibreScale: 1.5,
      fibreStrength: 1.05,
      cutEdge: 0.62,
      foldCrease: 0.24,
      crtEmissive: 0,
      wobble: 0,
    })
    const depth = createPaperDepthMaterial(tex, 0.5, 0)
    ctx.trackDisposable(tex)
    ctx.trackDisposable(mat)
    ctx.trackDisposable(depth)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = name
    mesh.rotation.x = TILT_X
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.customDepthMaterial = depth
    // Frustum-culled off during the first 2 pre-warm frames so WebGL compiles both shaders under the floor.
    mesh.frustumCulled = false
    return mesh
  }

  const group = new THREE.Group()
  group.name = 'pw-storm-clockmaker'
  const stillMesh = makePose(STILL_ROWS, 'pw-storm-clockmaker-still')
  const tipMesh = makePose(TIP_ROWS, 'pw-storm-clockmaker-tip')
  group.add(stillMesh, tipMesh)
  // Start buried cleanly under the hero's ground sheet for 2-frame shader pre-warm.
  const h = ctx.state.hero
  group.position.set(h.x, ctx.groundY(h.x, h.y) - 4.0, h.y)
  group.visible = true
  ctx.addDynamic(group)

  let warmFrames = 0

  return {
    update(opts) {
      if (warmFrames < 2) {
        warmFrames++
        const gy = ctx.groundY(opts.heroX, opts.heroY)
        group.position.set(opts.heroX, gy - 4.0, opts.heroY)
        group.visible = true
        stillMesh.visible = true
        tipMesh.visible = true
        if (warmFrames >= 2) {
          stillMesh.frustumCulled = true
          tipMesh.frustumCulled = true
        }
        return
      }
      if (!opts.visible) {
        group.visible = false
        return
      }
      const gy = ctx.groundY(opts.x, opts.y)
      group.position.set(opts.x, gy + 0.01, opts.y)
      stillMesh.visible = !opts.tip
      tipMesh.visible = opts.tip
      group.visible = true
    },
  }
}
