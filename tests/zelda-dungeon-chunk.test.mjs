// The dungeons' chunk (docs/games/neon-shrine.md, "The world in two parts"): the home page's world holds no dungeon;
// a door into one waits behind the fade until `world/dungeons.ts` has come, and gives up well when it does not. The
// engine, the loader and the real worlds, with loaders of the test's own; and the dungeons' pictures, which come with
// the maps, as the 8-bit painter asks for them. The size on `/` and the chunk's are in `zelda-world.test.mjs`.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const zelda = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')
let Z
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: `export * from './engine/index'; export * from './dungeonLoad'; export { WORLD } from './world/index'
        export { CORE, worldExits, worldStartingAt } from './world/core'; export { DUNGEONS } from './world/dungeons'
        export { DUNGEON_BITS } from './world/dungeon-bits'; export { ATLAS } from './world/atlas'
        export { DUNGEON_SPRITES } from './render/spritesDungeons'; export { SPRITES } from './render/sprites'
        export { bitRewards } from './wallet'; export { WARP_TIME } from './types'; export { TILE_INFO } from './world/tiles'`,
      resolveDir: zelda, loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  Z = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

/** The home page's world as a visit finds it: its own maps, the dungeons still to come. */
const home = () => ({ ...Z.CORE, maps: { ...Z.CORE.maps }, lazy: { pending: true } })
const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const step = (w, s, i = inp()) => Z.stepGame(w, s, 1 / 60, i)
const steps = (w, s, n, i = inp()) => { for (let k = 0; k < n; k++) step(w, s, i) }
const settle = () => new Promise(r => setImmediate(r))
const open = (s) => { s.dialog = null; s.mode = 'play' }

/** A new game on `map`, blade in hand, the foes away. */
function onMap(w, map) {
  const s = Z.createGame(w, { at: { map, entry: Object.keys(Z.mapInfo(w, map).entries)[0] } })
  // (The blade; and the prism, for a door that waits for it.)
  s.inv.sword = true
  s.inv.prism = true
  s.flags['item:prism'] = true
  open(s)
  s.map.enemies = []
  // (A gate's warden stands aside for the blade.)
  s.map.npcs = []
  s.hero.auto = null
  return s
}

/** Walks the hero into `door` (a warp of the map `s` is on) from the first side that leads in; returns that way. */
function walkIn(w, s, door) {
  const info = Z.mapInfo(w, s.map.id)
  // (A cracked wall or a boulder in front of a door is bombed first.)
  const at = door.y * info.w + door.x
  for (const i of [at, at - 1, at + 1, at - info.w, at + info.w]) if (i === at ? Z.solidTile(w, s.map, door.x, door.y) : s.map.tiles[i] === 'R') { s.map.tiles[i] = '.'; s.map.version++ }
  for (const [dx, dy] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) {
    const x = door.x + dx + 0.5
    const y = door.y + dy + 0.5
    if (Z.circleBlocked(w, s.map, x, y, 0.34)) continue
    open(s)
    Object.assign(s.hero, { x, y, auto: null, knock: null })
    s.zoneIndex = Z.cellIndex(info, x, y)
    s.zone = info.def.kind === 'dungeon' ? Z.cellRect(info, s.zoneIndex) : s.zone
    const move = { x: -dx, y: -dy }
    for (let k = 0; k < 90 && s.mode !== 'warp'; k++) {
      step(w, s, inp({ move }))
      if (s.mode === 'dialog') open(s)
    }
    if (s.mode === 'warp' && s.warp.to === door.to) return move
  }
  assert.fail(`no way into the door to ${door.to} on ${s.map.id}`)
}

/** The way from one map to another. */
const way = (w, from, to) => Z.mapInfo(w, from).warps.find(d => d.to === to)

describe('the dungeons\' chunk', () => {
  it('the split changes nothing: the same maps, rewards, doors and exits, in two parts', () => {
    const core = Object.keys(Z.CORE.maps)
    const far = Object.keys(Z.DUNGEONS)
    assert.deepEqual(far.filter(id => core.includes(id)), [], 'a map is in both: take it out of world/core.ts (world/dungeons.ts keeps it)')
    assert.deepEqual([...core, ...far].sort(), Object.keys(Z.WORLD.maps).sort(), 'world/index.ts must be world/core.ts and world/dungeons.ts and no more: register a dungeon in world/dungeons.ts only')
    assert.deepEqual(new Map([...Z.bitRewards(Z.CORE), ...Object.entries(Z.DUNGEON_BITS)]), Z.bitRewards(Z.WORLD),
      'what the dungeons\' chests and floor items pay: keep world/dungeon-bits.ts in step')
    for (const [id, def] of Object.entries(Z.DUNGEONS)) {
      const stay = `${id} cannot be in world/dungeons.ts: move it to world/core.ts (or give it what a dungeon needs)`
      assert.ok(def.resume || def.away, `${stay}; a reload does not continue in it (\`resume\` or \`away\`)`)
      // On the atlas: nobody walks onto it over an edge, which cannot be held dark while the map comes. Its ways in are warps.
      if (Z.ATLAS[id]) {
        const m = Z.mapInfo(Z.WORLD, id)
        const rim = [...Array(m.w).keys()].flatMap(x => [[x, 0], [x, m.h - 1]]).concat([...Array(m.h).keys()].flatMap(y => [[0, y], [m.w - 1, y]]))
        const open = rim.filter(([x, y]) => !Z.TILE_INFO[m.base[y * m.w + x]].solid && !m.warps.some(d => x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h))
        assert.deepEqual(open, [], `${stay}; its rim is open`)
      }
      assert.ok(!Object.values(def.marks).some(m => m.ent.t === 'exit'), `${stay}; it holds an exit`)
    }
    // Every door out of a dungeon, and every door into one, leads somewhere: to a map of either part, to an entry it has.
    for (const [id, def] of Object.entries(Z.WORLD.maps)) {
      const inside = !!Z.DUNGEONS[id]
      for (const wp of Z.mapInfo(Z.WORLD, id).warps) {
        if (!inside && !Z.DUNGEONS[wp.to]) continue
        assert.ok(Z.hasEntry(Z.WORLD, wp.to, wp.entry), `${id}: the door to ${wp.to}:${wp.entry} leads nowhere (world/dungeons.ts)`)
      }
      if (inside && def.below) assert.ok(Z.WORLD.maps[def.below], `${id}: its pits drop to ${def.below}, which no part holds (world/dungeons.ts)`)
    }
    assert.deepEqual(Z.worldExits(Z.CORE), Z.worldExits(Z.WORLD), 'an exit stands in a dungeon: the home page\'s link list would drop it (its map belongs in world/core.ts)')
  })

  it('a door whose map is not there yet holds dark until it comes, and a save inside waits for it', async () => {
    const w = home()
    // A save made in a dungeon, a tile or two of it seen.
    const inside = onMap(Z.WORLD, 'understory')
    steps(Z.WORLD, inside, 5)
    const save = Z.toSave(inside)
    assert.ok(save.explored?.understory, 'the room was seen')
    const town = Z.toSave(onMap(w, 'overworld'))
    const old = { ...town, map: 'fr:3,4', entry: 'camp', explored: { 'fr:3,4': save.explored.understory } }
    assert.equal(Z.bootPlan(w, null, null, false), 'now')
    assert.equal(Z.bootPlan(w, town, null, true), 'now')
    assert.equal(Z.bootPlan(w, old, null, true), 'now', 'a save from the frontier that is gone waits for nothing')
    assert.equal(Z.bootPlan(w, save, null, true), 'wait')
    assert.equal(Z.bootPlan(w, save, null, false), 'now', 'a new visit starts in town')
    // A game made before the chunk keeps what the save saw of the dungeon, and still drops what is gone.
    const early = Z.createGame(w, { save, at: w.start })
    assert.equal(Z.toSave(early).explored.understory, save.explored.understory)
    assert.equal(Z.createGame(w, { save: old }).explored?.['fr:3,4'], undefined)
    const at = (map, entry) => Z.mapInfo(w, map).entries[entry]
    assert.ok(Z.doorAhead(w, 'overworld', at('overworld', 'gate-fell')) && !Z.doorAhead(w, 'overworld', at('overworld', 'start')), 'the chunk is fetched near a door into it, not in town')
    const wood = Z.mapInfo(Z.WORLD, 'paperwood').entries
    assert.ok(Z.sideAhead(Z.WORLD, 'paperwood', wood.spine) && !Z.sideAhead(Z.WORLD, 'paperwood', wood[way(Z.WORLD, 'wildwood', 'paperwood').entry]), 'the side view\'s painter near a door into one, not at the wood\'s gate')

    const copy = Z.worldStartingAt('overworld', 'start', w)
    const s = onMap(w, 'wildwood')
    const door = way(w, 'wildwood', 'paperwood')
    walkIn(w, s, door)
    let arrive
    const hold = Z.newHold(() => Z.loadDungeons(() => new Promise(r => { arrive = r }), w))
    for (let k = 0; k < 120; k++) { step(w, s); assert.equal(Z.holdStep(s, w, hold, 1 / 60), 'wait') }
    assert.deepEqual([s.mode, s.warp.t, s.warp.swapped, s.map.id], ['warp', Z.WARP_TIME, false, 'wildwood'])
    arrive(Z.DUNGEONS)
    await settle()
    step(w, s)
    assert.deepEqual([s.map.id, s.entry], ['paperwood', { map: 'paperwood', entry: door.entry }])
    assert.equal(Z.holdStep(s, w, hold, 1 / 60), 'none')
    steps(w, s, 60)
    assert.equal(s.mode === 'warp', false)
    // The copy made before the load sees it too, and so does a reload: the save continues where it was.
    assert.equal(copy.lazy.pending, false)
    assert.equal(Z.createGame(copy, { save }).map.id, 'understory')
    // The site's own loader brings the same maps.
    const again = home()
    await Z.loadDungeons(undefined, again)
    assert.deepEqual(Object.keys(again.maps).sort(), Object.keys(Z.WORLD.maps).sort())
  })

  it('a door is held for the walls behind it too, and the dark after it until they stand', async () => {
    const w = { ...Z.CORE, maps: { ...Z.CORE.maps, ...Z.DUNGEONS }, lazy: { pending: false } }
    const door = way(w, 'wildwood', 'paperwood')
    const walk = () => { const s = onMap(w, 'wildwood'); walkIn(w, s, door); return s }
    let s = walk()
    let come, asked = 0, stands = false
    const hold = Z.newHold(async () => assert.fail('the maps are here'), {
      scenery: (map) => { asked++; assert.equal(map, 'paperwood'); return new Promise((yes, no) => { come = { yes, no } }) },
      built: () => stands,
    })
    const wait = (n) => { for (let k = 0; k < n; k++) { step(w, s); assert.equal(Z.holdStep(s, w, hold, 1 / 60), 'wait') } }
    wait(120)
    assert.deepEqual([asked, s.map.id, s.warp.t], [1, 'wildwood', Z.WARP_TIME])
    come.yes()
    await settle()
    // Over the threshold, and still dark: the light waits for the picture, though not for ever.
    assert.equal(Z.holdStep(s, w, hold, 1 / 60), 'none')
    wait(60)
    assert.deepEqual([s.map.id, s.warp.t], ['paperwood', Z.WARP_TIME])
    stands = true
    assert.equal(Z.holdStep(s, w, hold, 1 / 60), 'none')
    steps(w, s, 30)
    assert.notEqual(s.mode, 'warp')
    stands = false
    s = walk()
    step(w, s)
    Z.holdStep(s, w, hold, 1 / 60)
    come.yes()
    await settle()
    let k = 0
    for (; k < 900 && s.mode === 'warp'; k++) { step(w, s); Z.holdStep(s, w, hold, 1 / 60) }
    assert.ok(k / 60 < Z.BUILD_S + 1, `${k / 60} s`)
    // Walls that do not come: the door stays shut.
    s = walk()
    step(w, s)
    Z.holdStep(s, w, hold, 1 / 60)
    come.no(new TypeError('Failed to fetch'))
    let verdict = 'wait'
    for (k = 0; verdict === 'wait' && k < 60; k++) { await settle(); step(w, s); verdict = Z.holdStep(s, w, hold, 1 / 60) }
    assert.deepEqual([verdict, hold.failed], ['abort', true])
    Z.abortWarp(s, w)
    for (k = 0; k < 60 && s.mode === 'warp'; k++) { step(w, s); assert.equal(Z.holdStep(s, w, hold, 1 / 60), 'none') }
    assert.deepEqual([s.map.id, s.dialog?.lines], ['wildwood', [Z.DOOR_SHUT]])
  })

  it('a chunk that fails: asked again, then every door gives the hero back unharmed, and the next try is a new one', async () => {
    const down = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))
    const w = home()
    // A failure is forgotten: the next call asks again.
    await assert.rejects(Z.loadDungeons(down, w))
    assert.equal(w.lazy.pending, true)
    await Z.loadDungeons(async () => Z.DUNGEONS, w)
    assert.equal(w.lazy.pending, false)
    // One second try, but none for a file that is gone with its build.
    for (const [outdated, error, asks] of [[false, 'Failed to fetch dynamically imported module', 2], [true, 'Failed to fetch', 1], [false, "'text/html' is not a valid JavaScript MIME type", 1]]) {
      let n = 0
      await assert.rejects(Z.withRetry(() => { n++; return Promise.reject(new TypeError(error)) }, () => outdated))
      assert.equal(n, asks, error)
    }
    let flaky = 0
    await Z.withRetry(() => (flaky++ ? Promise.resolve() : down()))

    // Every door into a dungeon, twice: the fetch fails, and it never answers so the wait runs out.
    const shut = home()
    const doors = Object.keys(shut.maps).flatMap(map => Z.mapInfo(shut, map).warps.filter(d => Z.DUNGEONS[d.to]).flatMap(door => [true, false].map(fails => ({ map, door, fails }))))
    assert.ok(doors.length, 'a dungeon has a door')
    for (const [i, { map, door, fails }] of doors.entries()) {
      const where = `${map} → ${door.to}`
      const s = onMap(shut, map)
      walkIn(shut, s, door)
      let reject
      const hold = Z.newHold(() => (fails ? down() : new Promise((_, no) => { reject = no })))
      let verdict = 'wait'
      let waited = 0
      for (; verdict === 'wait' && waited < 900; waited++) {
        step(shut, s)
        verdict = Z.holdStep(s, shut, hold, 1 / 60)
        await settle()
      }
      assert.equal(verdict, 'abort', where)
      assert.equal(s.warp.t, Z.WARP_TIME, `${where}: given up only in the full dark`)
      assert.equal(hold.failed, fails, where)
      assert.ok(fails ? waited < 60 : Math.abs(waited / 60 - Z.HOLD_S) < 0.1, `${where}: gave up after ${waited / 60} s`)
      const before = Z.toSave(s)
      const offline = i === 0
      assert.equal(Z.abortWarp(s, shut, offline), true)
      const clear = () => {
        const h = s.hero
        assert.ok(!Z.circleBlocked(shut, s.map, h.x, h.y, 0.34), `${where}: set down on open ground`)
        for (const r of Z.mapInfo(shut, map).warps) assert.ok(!(h.x >= r.x && h.x < r.x + r.w && h.y >= r.y && h.y < r.y + r.h), `${where}: off every door`)
        assert.ok(Math.hypot(h.x - door.x - 0.5, h.y - door.y - 0.5) < 2.6, `${where}: beside the door`)
      }
      clear()
      steps(shut, s, 30)
      assert.deepEqual([s.map.id, s.mode, s.dialog?.lines], [map, 'dialog', [offline ? Z.DOOR_SHUT_OFFLINE : Z.DOOR_SHUT]], where)
      assert.deepEqual(Z.toSave(s), before, `${where}: nothing of the save changed`)
      for (let k = 0; k < 600 && s.mode === 'dialog'; k++) step(shut, s, inp({ aPress: k % 6 === 0 }))
      assert.equal(s.mode, 'play', where)
      for (let k = 0; k < 100; k++) { step(shut, s); assert.notEqual(s.mode, 'warp', `${where}: the door does not take the hero back by itself`) }
      clear()
      // The next walk into the door is a new try, and a late failure of the one given up on is not held against it.
      const late = reject
      walkIn(shut, s, door)
      assert.equal(Z.holdStep(s, shut, hold, 1 / 60), 'wait', where)
      late?.(new TypeError('late'))
      await settle()
      assert.equal(hold.failed, fails, `${where}: only the new try's own failure counts`)
    }
  })

  it('the dungeons\' pictures come with their maps: none on `/` but what is carried out of them, every one there once loaded', async () => {
    // The table takes every row the dungeons bring: it leaves out a name that is taken, and rows that are no picture.
    assert.deepEqual(Object.entries(Z.DUNGEON_SPRITES).filter(([n, rows]) => Z.SPRITES[n]?.rows !== rows).map(([n]) => n), [],
      'not in the table: a doubled name, ragged rows or a letter the palette lacks')
    // The home page's modules as the site splits them: what arrives at once, and the chunk as a file of its own.
    const dir = mkdtempSync(join(tmpdir(), 'zelda-chunk-'))
    const had = globalThis.document
    // (The floor's paint is clipped to a path of the room's floor: node has no Path2D.)
    globalThis.Path2D ??= class { rect() {} }
    try {
      writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
      esbuild.buildSync({
        stdin: {
          contents: `export * from './engine/index'; export { enterMap } from './engine/game'; export { mapInfo } from './engine/map'
            export { CORE } from './world/core'; export { loadDungeons } from './dungeonLoad'; export { SPRITES } from './render/sprites'
            export { sprite } from './render/sheet'; export { createRenderer } from './render/renderer'; export { itemSpriteName } from './render/itemIcon'
            export { loadSideStage } from './render/sideStage'; export { B_ITEMS } from './types'`,
          resolveDir: zelda, loader: 'ts', sourcefile: 'home.ts',
        },
        bundle: true, splitting: true, format: 'esm', outdir: dir, platform: 'neutral', logLevel: 'error', external: ['./render/paper/view'],
      })
      globalThis.document = { createElement: () => fakeCanvas() }
      const H = await import(pathToFileURL(join(dir, 'stdin.js')))
      // Every name the table is asked for and does not hold.
      const missing = new Set()
      Object.setPrototypeOf(H.SPRITES, new Proxy({}, { get: (_, name) => { if (typeof name === 'string') missing.add(name); return undefined } }))
      const renderer = H.createRenderer(fakeCanvas(), H.CORE)
      renderer.resize(1280, 800, 1)
      const ui = { paused: false, confirmReset: false, muted: true, reducedMotion: false, touch: false, stick: null, attract: false, cam: null, banner: null, keys: { a: 'SPACE', b: 'K', cycle: 'Q' } }
      const draw = (s, more) => renderer.draw(s, { ...ui, ...more }, 1 / 60)

      // Before: none of the dungeons' pictures, and everything a save can carry out of a dungeon.
      const rows = Object.keys(Z.DUNGEON_SPRITES)
      assert.deepEqual(rows.filter(n => Object.hasOwn(H.SPRITES, n)), [], 'a dungeon\'s picture is on the home page')
      const items = ['sword', 'bombBag', 'bombs5', 'disc', 'smallKey', 'bigKey', 'heartPiece', 'heartContainer', 'heart', 'bits5', 'bits20', 'bits50', 'prism', 'hook', 'arc', 'bigBag', 'waffle', 'shroom', 'tube', 'walkie', 'hat', 'artHop', 'echo', 'stomp', 'pencil', 'page', 'trackBoots', 'trackEngine', 'trackSteel', 'trackVoice']
      missing.clear()
      for (const name of [...items.map(H.itemSpriteName), ...H.B_ITEMS.map(t => t.icon)]) H.sprite(name)
      // The treasures in use in the town: the ITEMS page and the HUD.
      const town = H.createGame(H.CORE, { seed: 7 })
      Object.assign(town.inv, { sword: true, echo: true, stomp: true, selected: 'echo' })
      town.dialog = null
      town.mode = 'play'
      draw(town)
      draw(town, { paused: true, menu: 'items' })
      assert.deepEqual([...missing], [], 'seen outside a dungeon, so it belongs on the home page (render/spritesCarried.ts)')

      // A picture asked for too early is a blank that does no harm, and is not remembered.
      if (rows[0]) assert.deepEqual([H.sprite(rows[0]).width, H.sprite(rows[0], true).width], [1, 1])
      await H.loadDungeons()
      if (rows[0]) assert.ok(H.sprite(rows[0]).width > 1 && H.sprite(rows[0], true).width > 1)
      assert.deepEqual(rows.filter(n => !Object.hasOwn(H.SPRITES, n)), [])

      // The side view's painter is a file of its own again: a map that needs it says so at its door (`Hold.scenery`), a
      // fetch that failed is forgotten, and whoever is there without it still gets a picture, though the dark is held for it.
      const spine = H.createGame(H.CORE, { seed: 7, at: { map: 'spine', entry: 'top' } })
      assert.equal(renderer.scenery('understory'), null)
      await assert.rejects(H.loadSideStage(() => Promise.reject(new TypeError('Failed to fetch'))))
      draw(spine)
      assert.equal(renderer.built(spine), false)
      await renderer.scenery('spine')
      assert.deepEqual([renderer.scenery('spine'), renderer.built(spine)], [null, true])
      // (Adding the rows looked each name up first.)
      missing.clear()

      // After: every dungeon map from each of its ways in, played for a few seconds with the hero unharmed.
      const far = Object.keys(H.CORE.maps).filter(id => !Z.CORE.maps[id])
      assert.deepEqual(far.sort(), Object.keys(Z.DUNGEONS).sort())
      for (const id of far) {
        for (const entry of Object.keys(H.mapInfo(H.CORE, id).entries)) {
          const s = H.createGame(H.CORE, { seed: 7, at: { map: id, entry } })
          for (let k = 0; k < 120; k++) {
            s.dialog = null
            s.mode = 'play'
            Object.assign(s.hero, { hp: s.hero.maxHp, invuln: 1 })
            H.stepGame(H.CORE, s, 1 / 30, inp())
            if (k % 10 === 0) draw(s)
          }
        }
      }
      assert.deepEqual([...missing], [], 'asked for in a dungeon and in no table: its rows are not in render/spritesDungeons.ts')
    } finally {
      globalThis.document = had
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

/** A canvas that takes anything drawn on it. */
function fakeCanvas() {
  const noop = () => {}
  const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) })
  const target = {
    getImageData: (x, y, w, h) => pixels(w, h), createImageData: pixels, measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => null,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  }
  const g = new Proxy(target, { get: (t, p) => (p in t ? t[p] : noop), set: (t, p, v) => { t[p] = v; return true } })
  return { width: 1, height: 1, style: {}, getContext: () => g }
}
