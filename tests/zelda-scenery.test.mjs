// The lands' solid scenery (IsoLandmark.solid, MapInfo.scenery) is in the
// way, so every solid tile has a stand-in drawn by the classic painters
// (render/standIns.ts) and lifted as a 3D standee in Paper Theatre.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')
let R

/** A canvas whose 2D context only remembers the rectangles filled on it. */
function fakeCanvas() {
  const rects = []
  const ctx = new Proxy({ rects }, {
    get(t, k) {
      if (k in t) return t[k]
      if (k === 'fillRect') return (x, y, w, h) => rects.push([x, y, w, h])
      if (k === 'createImageData' || k === 'getImageData') return (w, h) => ({ data: new Uint8ClampedArray((w?.width ?? w) * (h ?? w?.height ?? 1) * 4) })
      if (k === 'measureText') return () => ({ width: 0 })
      return () => {}
    },
    set(t, k, v) { t[k] = v; return true },
  })
  return { width: 1, height: 1, style: {}, getContext: () => ctx }
}

before(async () => {
  globalThis.document ??= { createElement: () => fakeCanvas() }
  const esbuild = createRequire(import.meta.url)('esbuild')
  const out = esbuild.buildSync({
    stdin: {
      contents: `export { createTileLayer } from './render/tiles'; export { standIns, standsIn } from './render/standIns'; export { WORLD } from './world/index'; export { createGame, mapInfo } from './engine/index'; export { at, prop } from './world/scenery'`,
      resolveDir: root, loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  R = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

/**
 * A world with one more map: a bare field with a handful of solid landmarks set on it, so the stand-in
 * mechanism is exercised across multiple footprints whatever the world's maps hold.
 */
function withPresets() {
  const lms = [
    R.prop('rerun_mailbox', 10.65, 11.45, R.at(10, 11)),
    R.prop('rerun_station_wagon', 17.75, 11.65, R.at(17, 11, 2)),
    R.prop('rerun_flamingo', 19.45, 12.8, R.at(19, 12)),
    R.prop('rerun_sprinkler', 18.55, 14.2, R.at(18, 14)),
    R.prop('rerun_lawnmower', 10.4, 14.3, R.at(10, 14)),
    R.prop('quarry_cart_full', 22.55, 11, R.at(22, 10)),
    R.prop('quarry_crate', 23.65, 10.75, R.at(23, 10)),
    R.prop('quarry_headframe', 34.5, 9.9, R.at(33, 9, 3)),
  ]
  const def = { id: 'synth', name: 'SYNTH', kind: 'overworld', track: 'forest', rows: ['@'.padEnd(44, '.'), ...Array(23).fill('.'.repeat(44))], marks: { '@': { ent: { t: 'entry', id: 'camp', dir: 'down' } } }, isoLandmarks: lms }
  return { world: { ...R.WORLD, maps: { ...R.WORLD.maps, synth: def } }, id: 'synth' }
}

/** Pixels filled inside each tile of a painted layer. */
function filled(layer, w) {
  const per = new Map()
  for (const [x, y, rw, rh] of layer.canvas.getContext('2d').rects) {
    for (let ty = Math.floor(y / 16); ty <= Math.floor((y + rh - 1) / 16); ty++) {
      for (let tx = Math.floor(x / 16); tx <= Math.floor((x + rw - 1) / 16); tx++) {
        const i = ty * w + tx
        per.set(i, (per.get(i) ?? 0) + 1)
      }
    }
  }
  return per
}

describe('the lands\' solid scenery', () => {
  /** Checks every solid tile of `id` in `world`; returns how many a stand-in was drawn on. */
  function check(world, id) {
    let tiles = 0
    const info = R.mapInfo(world, id)
    if (!info.scenery.size) return 0
    const m = R.createGame(world, { seed: 1, at: { map: id, entry: 'camp' } }).map
    const props = R.standIns(world, id)
    assert.deepEqual([...props.keys()].sort(), [...info.scenery].sort(), `${id}: a stand-in for every solid tile`)
    const withProps = filled(R.createTileLayer(world, m, 'objects'), m.w)
    const without = filled(R.createTileLayer(world, { ...m, scenery: undefined }, 'objects'), m.w)
    for (const i of info.scenery) {
      if (!R.standsIn(m, i)) continue
      tiles++
      assert.ok((withProps.get(i) ?? 0) > (without.get(i) ?? 0), `${id}: nothing drawn at ${i % m.w},${Math.floor(i / m.w)} (${props.get(i)})`)
    }
    return tiles
  }

  it('is drawn by the classic painters on every tile it stands on', () => {
    // Whatever solid landmarks the world's maps have (none until the lands are drawn is fine) ...
    for (const id of Object.keys(R.WORLD.maps)) check(R.WORLD, id)
    // ... and a map with a few presets' solid pieces, so the mechanism is tried either way.
    const { world, id } = withPresets()
    const tiles = check(world, id)
    assert.ok(tiles >= 6, `${tiles} tiles`)
  })

})
