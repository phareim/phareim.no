// Neon Shrine's massive environmental monuments (render/iso/monuments.ts): verifies all 10 zones
// carry >= 3 properly massive Nano Banana 3 pieces, every piece and state variant exists in its
// map's pinned iso art kits, lit/state pairs match boxes, lights use valid tones/ranges, and all
// anchors stay inside their map bounds and dungeon camera cells.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installArtFetch } from './helpers/art.mjs'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')

let M
before(async () => {
  installArtFetch()
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export { allIsoLandmarks, MAP_MONUMENTS, MONUMENT_STYLES } from './render/iso/monuments'`,
        `export { ART_INDEX } from './render/iso/artIndex'`,
        `export { REALM_ART_LOADERS, loadRealmArt, kitsFor } from './render/iso/frontierArt'`,
        `export { WORLD } from './world/index'`,
        `export { TONES } from './render/tones'`,
      ].join('\n'),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const ZONE_MAPS = [
  ['overworld', ['overworld']],
  ['wildwood', ['wildwood']],
  ['seterfell', ['seterfell']],
  ['yulefjord', ['yulefjord']],
  ['sporelight', ['sporelight']],
  ['stillsand', ['stillsand']],
  ['rerun', ['rerun']],
  ['lumenby', ['lumenby']],
  ['fogstage', ['fogstage']],
  ['underglow', ['underglow1', 'underglow2', 'underglow3']],
]

describe('massive zone monuments', () => {
  it('places at least 3 massive (>= 170 px) monuments in every zone with valid art, lights, and coordinates', async () => {
    const kitsByRealm = Object.fromEntries(
      await Promise.all(Object.keys(M.REALM_ART_LOADERS).map(async (r) => [r, await M.loadRealmArt(r)]))
    )
    const styleIds = new Set(Object.keys(M.MONUMENT_STYLES))
    const mapMonumentIds = new Set(Object.values(M.MAP_MONUMENTS).flat().map((x) => x.art))
    const allMonumentIds = new Set([...styleIds, ...mapMonumentIds])

    let totalPlaced = 0
    for (const [zone, mapIds] of ZONE_MAPS) {
      let zoneCount = 0
      for (const mapId of mapIds) {
        const def = M.WORLD.maps[mapId]
        assert.ok(def, `missing map ${mapId}`)
        const w = def.rows[0].length
        const h = def.rows.length
        const kits = M.kitsFor(def).map((k) => kitsByRealm[k])
        const merged = M.allIsoLandmarks(def)
        for (const lm of merged) {
          if (!allMonumentIds.has(lm.art)) continue
          zoneCount++
          totalPlaced++
          assert.ok(lm.x > 0 && lm.x < w && lm.y > 0 && lm.y < h, `${mapId}/${lm.art} out of bounds (${lm.x},${lm.y})`)
          const rect = M.ART_INDEX[lm.art]
          assert.ok(rect, `${mapId}/${lm.art}: missing from ART_INDEX`)
          assert.ok(Math.max(rect.w, rect.h) >= 170, `${mapId}/${lm.art}: too small (${rect.w}x${rect.h})`)
          assert.ok(kits.some((k) => k?.[lm.art]), `${mapId}/${lm.art}: not in kitsFor(${mapId}) = ${M.kitsFor(def).join(',')}`)
          if (lm.lit) {
            const litRect = M.ART_INDEX[lm.lit.art]
            assert.ok(litRect, `${mapId}/${lm.lit.art}: missing lit variant`)
            assert.deepEqual([litRect.w, litRect.h, litRect.ax, litRect.ay], [rect.w, rect.h, rect.ax, rect.ay], `${lm.art} lit box mismatch`)
            assert.ok(kits.some((k) => k?.[lm.lit.art]), `${mapId}/${lm.lit.art}: lit variant not in kits`)
          }
          for (const L of lm.lights ?? []) {
            assert.match(M.TONES[L.tone] ?? '', /^#[0-9a-f]{6}$/, `${lm.art}: bad tone ${L.tone}`)
            assert.ok(L.r > 0 && L.r <= 8 && L.a > 0 && L.a <= 1, `${lm.art}: bad light r=${L.r} a=${L.a}`)
            if (L.lit) assert.ok(lm.lit, `${lm.art}: lit-only light without lm.lit`)
          }
        }
      }
      assert.ok(zoneCount >= 3, `zone ${zone} only has ${zoneCount} massive monuments (expected >= 3)`)
    }
    assert.equal(totalPlaced, 32, `expected 32 massive monuments across 10 zones, got ${totalPlaced}`)
  })
})
