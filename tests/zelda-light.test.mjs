// Neon Shrine's light in the lands (docs/games/neon-shrine-looks.md, "Light and life"): the giant caps
// light only the wood's edge, and the looks' own tables are gated in `zelda-looks.test.mjs`.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')

async function load() {
  const out = esbuild.buildSync({
    stdin: {
      contents: `export { realmLook } from './render/looks'
export { WORLD } from './world/index'
export { drawLiveTiles } from './render/tiles'
export { createGame } from './engine/index'
export { enterMap } from './engine/game'`,
      resolveDir: root, loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
}

let L
before(async () => { L = await load() })

describe('the lands’ light', () => {
  it('lets the giant caps light the moss only at the wood’s edge, a score at most in view', () => {
    // (Whatever the tiles draw goes to a context that takes anything; the sprites to a stand-in canvas.)
    const had = globalThis.document
    const any = new Proxy({}, { get: (_, k) => k === 'canvas' ? { width: 16, height: 16 } : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(1024) }) : typeof k === 'string' && /^[a-z]/.test(k) && !/Style$|Alpha$|^font$|^line/.test(k) ? () => any : undefined, set: () => true })
    globalThis.document = { createElement: () => ({ width: 16, height: 16, getContext: () => any }) }
    try {
      let seen = 0
      const check = (id, s) => {
        const m = s.map
        // Every window of the view across the map: no frame pushes more than a score of the caps' pools.
        for (let cy = 0; cy + 20 <= m.h; cy += 10) for (let cx = 0; cx + 30 <= m.w; cx += 15) {
          const lights = []
          L.drawLiveTiles(any, L.WORLD, s, cx * 16, cy * 16, 30 * 16, 20 * 16, 1, lights, false)
          const pools = lights.filter(l => l.r === 2.3 && (l.color === '#3ad0d8' || l.color === '#c87ae0'))
          assert.ok(pools.length <= 20, `${id} at ${cx},${cy}: ${pools.length} cap pools`)
          for (const p of pools) {
            const tx = Math.floor(p.x)
            const ty = Math.floor(p.y + 0.2)
            const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const t = m.tiles[(ty + dy) * m.w + tx + dx]; return t !== undefined && t !== 'T' })
            assert.ok(open, `${id}: a cap pool at ${tx},${ty} deep in the wood`)
          }
          seen += pools.length
        }
      }
      let spores = 0
      for (const [id, def] of Object.entries(L.WORLD.maps)) {
        if (L.realmLook(def.look) !== 'spore') continue
        spores++
        const s = L.createGame(L.WORLD, { seed: 1 })
        L.enterMap(L.WORLD, s, id, '', [], { x: 1.5, y: 1.5 })
        check(id, s)
      }
      assert.ok(spores > 0, 'no map with the spore look')
      // A wood laid over a spore land (the authored lands may have none yet): a thick stand with clearings.
      const w = L.createGame(L.WORLD, { seed: 1 })
      const sid = Object.keys(L.WORLD.maps).find(id => L.realmLook(L.WORLD.maps[id].look) === 'spore')
      L.enterMap(L.WORLD, w, sid, '', [], { x: 1.5, y: 1.5 })
      for (let y = 4; y < 36; y++) for (let x = 4; x < 80; x++) w.map.tiles[y * w.map.w + x] = (x % 9 < 4 || y % 7 < 3) ? 'T' : '.'
      check(`${sid} (wooded)`, w)
      assert.ok(seen > 0, 'no cap lit the moss in a wood')
    } finally { globalThis.document = had }
  })
})
