/**
 * What holds a zone's set pieces (`ZonePropModule`) while the hero is in its map: a group in the scene, the pieces' beat
 * (`addAnimator`), their lights, and what is thrown away on the way out. What a piece looks like is the zone's own.
 */
import * as THREE from 'three'
import type { GameState, MapDef, World } from '../../../types'
import { mapInfo } from '../../../engine/index'
import type { Light } from '../../tiles'
import type { PaperMapAtlas } from '../atlas8bit'
import { standBlocks } from './blocks'
import type { ZoneAnimator, ZoneBuildContext, ZoneLightDef, ZonePropModule, ZonePropRig } from './types'

/** Build a zone's set pieces for the map the hero is in, and keep their beat and their lights. */
export function createZonePropRig(
  parent: THREE.Group,
  world: World,
  state: GameState,
  atlas: PaperMapAtlas,
  getGroundY: (tileX: number, tileY: number) => number,
  mod: ZonePropModule,
): ZonePropRig {
  const info = mapInfo(world, state.map.id)
  const def: MapDef = info.def
  const mapId = state.map.id
  const cols = atlas.cols
  const rows = atlas.rows

  const zoneGroup = new THREE.Group()
  zoneGroup.name = `paper-zone-props-${mapId}`
  parent.add(zoneGroup)

  const disposables: Array<{ dispose(): void }> = []
  const animators: ZoneAnimator[] = []
  const busy: Array<() => boolean> = []
  const zoneLights: ZoneLightDef[] = []
  // Pre-allocated Light objects so `update()` performs zero per-frame allocations!
  const lightPool: Light[] = []

  const trackDisposable = (res: { dispose(): void }) => {
    disposables.push(res)
  }

  const ctx: ZoneBuildContext = {
    world,
    state,
    def,
    mapId,
    cols,
    rows,
    atlas,
    groundY: getGroundY,
    addDynamic(obj: THREE.Object3D): void {
      zoneGroup.add(obj)
    },
    addAnimator(fn: ZoneAnimator): void {
      animators.push(fn)
    },
    addBusy(fn: () => boolean): void {
      busy.push(fn)
    },
    addLight(light: ZoneLightDef): void {
      zoneLights.push(light)
      lightPool.push({
        x: light.x,
        y: light.y,
        r: light.r,
        color: light.color,
        a: light.a,
        ...(light.z !== undefined ? { z: light.z } : {}),
        ...(light.fire ? { fire: true } : {}),
      })
    },
    trackDisposable,
  }

  if (mod.matches(mapId, def)) mod.build(ctx)
  // Every map with `□` / `◇` view blocks gets animated 7-sheet card stacks automatically.
  if (atlas.viewBlocks.length > 0) standBlocks(ctx)

  let hasAnimatedOnce = false
  let wasDark = false
  let lastBeat = -1
  let lastSideMix = -1

  return {
    update(u, lights, focusX, focusZ, viewW, viewH): void {
      // (With reduced motion the clock stands, and the beats go on: a set goes out and a gate shuts there too, and each beat
      // has its own still picture for `u.reduced`.)
      const beat = u.reduced ? -2 - Math.floor(u.time * 12) : u.stopTime
      const animNeed =
        !hasAnimatedOnce ||
        u.dark || wasDark ||
        beat !== lastBeat ||
        Math.abs(u.sideMix - lastSideMix) > 1e-3 ||
        u.degauss > 1e-3

      if (animNeed && animators.length > 0) {
        hasAnimatedOnce = true
        wasDark = u.dark
        lastBeat = beat
        lastSideMix = u.sideMix
        for (let i = 0; i < animators.length; i++) {
          animators[i]!(u)
        }
      }

      // Cull and push pulsing/Side-B-boosted zone lights using pre-allocated `lightPool` (0 allocations!).
      if (zoneLights.length > 0) {
        const halfW = viewW * 0.5 + 2
        const halfH = viewH * 0.5 + 2
        for (let i = 0; i < zoneLights.length; i++) {
          const defL = zoneLights[i]!
          const r = defL.r
          if (
            defL.x + r < focusX - halfW ||
            defL.x - r > focusX + halfW ||
            defL.y + r < focusZ - halfH ||
            defL.y - r > focusZ + halfH
          ) {
            continue
          }
          const out = lightPool[i]!
          let alpha = defL.a
          if (defL.level) {
            alpha *= defL.level(u)
            if (alpha <= 0) continue
          }
          if (defL.pulseAmp && !u.reduced) {
            const hz = defL.pulseHz ?? 2.0
            const ph = defL.phase ?? 0
            alpha *= 1 + Math.sin(u.stopTime * hz * Math.PI * 2 + ph) * defL.pulseAmp
          }
          if (defL.sideBBoost !== undefined && u.sideMix > 1e-3) {
            alpha *= 1 + (defL.sideBBoost - 1) * u.sideMix
          }
          if (u.degauss > 1e-3) {
            alpha *= 1 + u.degauss * 0.25
          }
          out.a = alpha
          lights.push(out)
        }
      }
    },
    busy: () => busy.some(f => f()),
    dispose(): void {
      parent.remove(zoneGroup)
      for (let i = 0; i < disposables.length; i++) {
        disposables[i]!.dispose()
      }
      disposables.length = 0
      animators.length = 0
      zoneLights.length = 0
      lightPool.length = 0
    },
  }
}
