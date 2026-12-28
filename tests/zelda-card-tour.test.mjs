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
        `export { parseSave, createGame, enterMap, stepGame } from './engine/game'`,
        `export { cellIndex, mapInfo } from './engine/map'`,
        `export { NO_INPUT } from './types'`,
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
        if (act.kind !== 'walk' && act.kind !== 'warp') continue
        const pt = act.kind === 'walk' ? act.to : act.at
        const tx = Math.floor(pt.x)
        const ty = Math.floor(pt.y)
        const ch = def.rows[ty]?.[tx]
        const mark = def.marks[ch]
        const base = mark ? (mark.tile ?? '.') : ch
        const info = Z.TILE_INFO[base]
        assert.ok(info && !info.solid && !info.pit && base !== '~', `station ${st.index} ${act.kind} target (${st.map} ${tx},${ty}) '${ch}' -> '${base}' must be open`)
      }
    })
    assert.deepEqual(Z.CARD_STATIONS.filter(s => s.roomProbe).map(s => s.index), [2, 4, 7])
    assert.deepEqual(Z.CARD_STATIONS.filter(s => s.channelProbe).map(s => s.index), [4])
  })

  it('positions Station 6 directly beside Shrine push block (38,28) and crystal switch (11,30), both verified in engine', () => {
    const st6 = Z.CARD_STATIONS.find(s => s.index === 6)
    assert.ok(st6 && st6.map === 'shrine')
    const s = Z.createGame(Z.WORLD, { save: Z.parseSave(JSON.parse(JSON.stringify(Z.cloneCardSave()))) })
    const dt = 1 / 60
    const stepFor = (sec, inp) => {
      const frames = Math.round(sec / dt)
      for (let k = 0; k < frames; k++) Z.stepGame(Z.WORLD, s, dt, inp)
    }

    // Leg 1: enter Shrine at st6.at (just like Zelda.vue enterStation) beside block (38,28) and execute push/stand steps.
    Z.enterMap(Z.WORLD, s, 'shrine', 'start', [], st6.at)
    s.mode = 'play'; s.dialog = null; s.map.enemies = []
    assert.equal(s.map.tiles[28 * s.map.w + 38], 'b', 'push block starts at (38,28)')
    for (const act of st6.steps) {
      if (act.kind === 'warp') break
      if (act.kind === 'push') stepFor(act.sec, { ...Z.NO_INPUT, move: { x: act.dx, y: act.dy } })
      else if (act.kind === 'stand') stepFor(act.sec, Z.NO_INPUT)
    }
    assert.equal(s.map.tiles[28 * s.map.w + 38], '.', 'block pushed off (38,28)')
    assert.equal(s.map.tiles[28 * s.map.w + 39], '.', 'block pushed past (39,28)')
    assert.equal(s.map.tiles[28 * s.map.w + 40], 'b', 'block pushed exactly twice east to (40,28)')

    // Leg 2: warp to CRYSTAL room beside switch (11,30) and execute the swing steps.
    const warp = st6.steps.find(a => a.kind === 'warp')
    assert.ok(warp)
    Z.enterMap(Z.WORLD, s, 'shrine', 'start', [], warp.at)
    s.mode = 'play'; s.dialog = null; s.map.enemies = []
    if (warp.dir) s.hero.dir = warp.dir
    assert.equal(s.map.tiles[30 * s.map.w + 11], 'c', 'crystal switch sits at (11,30)')
    const cell = Z.cellIndex(Z.mapInfo(Z.WORLD, 'shrine'), 11.5, 30.5)
    assert.equal(s.map.crystal[cell] ?? 'pink', 'pink', 'crystal switch starts pink')
    // First swing flips pink -> cyan; second swing (0.42 s later, matching card/run.ts) flips cyan -> pink.
    Z.stepGame(Z.WORLD, s, dt, { ...Z.NO_INPUT, aPress: true })
    stepFor(0.42, Z.NO_INPUT)
    assert.equal(s.map.crystal[cell], 'cyan', 'first swing flips crystal switch at (11,30) to cyan')
    Z.stepGame(Z.WORLD, s, dt, { ...Z.NO_INPUT, aPress: true })
    stepFor(0.42, Z.NO_INPUT)
    assert.equal(s.map.crystal[cell], 'pink', 'second swing flips crystal switch at (11,30) back to pink')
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
