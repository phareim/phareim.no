// P5 — THE TEST CARD (`themes/zelda/card/tour.ts`):
// Verifies the borrowed CARD_SAVE parses cleanly without touching player bits, all 8 benchmark stations
// land on real open tiles in WORLD, and deterministic waypoint steering reaches targets accurately.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')

let Z
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export * from './card/tour'`,
        `export { parseSave, createGame } from './engine/game'`,
        `export { WORLD } from './world/index'`,
        `export { TILE_INFO } from './world/tiles'`,
      ].join('; '),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  Z = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

describe('P5 Test Card borrowed save & 8-station tour', () => {
  it('provides a valid borrowed CARD_SAVE that parses cleanly and clones without mutating the constant', () => {
    const a = Z.cloneCardSave()
    const parsed = Z.parseSave(JSON.parse(JSON.stringify(a)))
    assert.ok(parsed, 'CARD_SAVE passes parseSave')
    assert.equal(parsed.inv.bits, 0, 'borrowed save carries zero wallet bits')
    assert.equal(parsed.inv.sword, true)
    assert.equal(parsed.inv.arc, true)
    assert.ok(parsed.flags.includes('item:pencil'), 'borrowed save carries the Pencil flag')
    assert.ok(parsed.flags.includes('item:cassette'), 'borrowed save owns THE B-SIDE for station 8 flip')
    // Mutating a clone never affects subsequent clones.
    a.inv.bits = 999
    a.flags.push('mutated')
    const b = Z.cloneCardSave()
    assert.equal(b.inv.bits, 0)
    assert.ok(!b.flags.includes('mutated'))
    // Loads cleanly into a live game.
    const g = Z.createGame(Z.WORLD, { save: parsed })
    assert.equal(g.hero.hp, 20)
    assert.equal(g.inv.arc, true)
  })

  it('defines 8 valid sequential benchmark stations landing on real open tiles in WORLD', () => {
    assert.equal(Z.CARD_STATIONS.length, 8)
    Z.CARD_STATIONS.forEach((st, idx) => {
      assert.equal(st.index, idx + 1)
      const def = Z.WORLD.maps[st.map]
      assert.ok(def, `station ${st.index} (${st.id}): map '${st.map}' exists`)
      const banner = Z.stationBanner(st)
      assert.match(banner, /^STATION [1-8] OF 8 - [A-Z0-9 ]+$/)
      if (st.at) {
        const tx = Math.floor(st.at.x)
        const ty = Math.floor(st.at.y)
        const ch = def.rows[ty]?.[tx]
        assert.ok(ch !== undefined, `station ${st.index} (${tx},${ty}) in bounds of ${st.map}`)
        const mark = def.marks[ch]
        const base = mark ? (mark.tile ?? '.') : ch
        const info = Z.TILE_INFO[base]
        assert.ok(info && !info.solid && !info.pit && base !== '~', `station ${st.index} (${st.map} ${tx},${ty}) '${ch}' -> '${base}' must be open`)
      }
      assert.ok(st.steps.length > 0, `station ${st.index} has actions`)
      for (const act of st.steps) {
        if (act.kind !== 'walk') continue
        const tx = Math.floor(act.to.x)
        const ty = Math.floor(act.to.y)
        const ch = def.rows[ty]?.[tx]
        const mark = def.marks[ch]
        const base = mark ? (mark.tile ?? '.') : ch
        const info = Z.TILE_INFO[base]
        assert.ok(info && !info.solid && !info.pit && base !== '~', `station ${st.index} walk target (${st.map} ${tx},${ty}) '${ch}' -> '${base}' must be open`)
      }
    })
    assert.deepEqual(Z.CARD_STATIONS.filter(s => s.roomProbe).map(s => s.index), [2, 4, 7])
    assert.deepEqual(Z.CARD_STATIONS.filter(s => s.channelProbe).map(s => s.index), [4])
  })

  it('steers deterministically toward waypoints and stops cleanly inside arrival radius', () => {
    const far = Z.guideInput({ x: 10, y: 10 }, { x: 13, y: 14 })
    assert.equal(far.arrived, false)
    assert.ok(Math.abs(far.input.move.x - 0.6) < 1e-6)
    assert.ok(Math.abs(far.input.move.y - 0.8) < 1e-6)
    const near = Z.guideInput({ x: 12.9, y: 13.9 }, { x: 13, y: 14 })
    assert.equal(near.arrived, true)
    assert.deepEqual(near.input.move, { x: 0, y: 0 })
  })
})
