// Neon Shrine's unified Paper Theatre view: startup resolution, data gates (the engine's values, no view code in
// the `/` entry, no raised walkable tile, studio stage scenes), turn controls, and view-handoff clock.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')
const site = resolve(root, '../..')

async function load() {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export { shapeOf } from './render/shape'`,
        `export { BEYOND, beyondTile } from './render/beyond'`,
        `export { stepGame, createGame } from './engine/index'`,
        `export { NO_INPUT } from './types'`,
        `export { VIEWS, DEFAULT_VIEW, ENGINE_LOADERS, isViewId, nextView, viewName, startView, parseViews, mergeViews, setLiveViews, viewList, viewDef } from './views'`,
        `export { ENGINES, resolveParams, paramDiff, isEngineId } from './viewParams'`,
        `export { WORLD } from './world/index'`,
        `export { TILE_INFO } from './world/tiles'`,
        `export { createTurn, turnTime, createTurnClock, turnMove, ease } from './render/turn'`,
        `export { enterMap } from './engine/game'`,
        `export { STAGE_SCENES } from '../stage/scenes'`,
      ].join('; '),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error', external: ['./render/paper/view'],
  })
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
}

let M
before(async () => { M = await load() })
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`)

describe('which view a player gets', () => {
  it('defaults to Paper Theatre for fresh visits and retired view ids (`classic`, `iso`, `poly`)', () => {
    assert.equal(M.DEFAULT_VIEW, 'paper')
    assert.deepEqual(M.VIEWS.map(v => v.id), ['paper'])
    assert.equal(M.startView(null, null), 'paper')
    assert.equal(M.startView('paper', null), 'paper')
    assert.equal(M.startView('classic', 'iso'), 'paper')
    assert.equal(M.startView('iso', 'classic'), 'paper')
    assert.equal(M.startView('3d', 'hologram'), 'paper')
    // Retired engines (`classic`, `iso`, `poly`, `third`) are rejected cleanly.
    for (const dead of ['classic', 'iso', 'poly', 'third']) {
      assert.equal(M.isViewId(dead), false, `${dead} view id retired`)
      assert.equal(M.isEngineId(dead), false, `${dead} engine retired`)
      assert.equal(M.startView(dead, dead), 'paper')
    }
    // Built-in `paper` can never be hidden by a studio live file.
    M.setLiveViews(M.parseViews({ paper: { hidden: true } }))
    assert.equal(M.startView(null, null), 'paper')
    assert.equal(M.isViewId('paper'), true)
    M.setLiveViews(null)
    assert.equal(M.nextView('paper'), 'paper')
  })

  it('keeps the Paper Theatre view and three.js behind dynamic import() off the page that loads first', () => {
    const skip = new Set(['node_modules', '.nuxt', '.output', 'dist'])
    const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (skip.has(e.name) ? [] : walk(resolve(dir, e.name))) : [resolve(dir, e.name)])
    const files = ['themes', 'components', 'composables', 'pages', 'plugins', 'server'].flatMap(d => walk(resolve(site, d))).concat(resolve(site, 'app.vue'))
    const dynamic = { paper: 0 }
    for (const f of files) {
      if (!/\.(ts|vue|mjs|js)$/.test(f)) continue
      const src = readFileSync(f, 'utf8')
      for (const line of src.split('\n')) {
        if (/iso\/view['"]/.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
          assert.fail(`${f} still references retired iso/view: ${line.trim()}`)
        }
        const m = /paper\/view['"]/.exec(line)
        if (!m || /^\s*(\/\/|\*)/.test(line)) continue
        if (f.includes('/render/paper/')) continue
        assert.match(line, /import\(\s*['"][^'"]*paper\/view['"]\s*\)/, `${f} brings the paper view in statically: ${line.trim()}`)
        dynamic.paper++
      }
    }
    assert.deepEqual(dynamic, { paper: 1 }, 'the registry should hold the one dynamic import of the paper view')
  })
})

describe('the views\' data', () => {
  it('gives the unified paper engine a built-in lazy loader and bounded params with words for the studio', () => {
    assert.deepEqual([...new Set(M.VIEWS.map(v => v.engine))], ['paper'])
    assert.deepEqual(Object.keys(M.ENGINES), ['paper'])
    assert.equal(M.VIEWS[0].id, 'paper')
    for (const v of M.VIEWS) {
      assert.equal(v.load, M.ENGINE_LOADERS[v.engine])
      assert.equal(typeof v.load, 'function', `${v.id} has no loader`)
      assert.match(M.viewName(v.id), /^[A-Z0-9 ]+$/, 'the pause screen spells it in the pixel font')
      if (v.params) assert.deepEqual(v.params, M.paramDiff(v.engine, v.params), `${v.id} carries values its engine would drop`)
    }
    for (const [id, e] of Object.entries(M.ENGINES)) {
      assert.equal(M.VIEWS.find(v => v.engine === id).params, undefined, `${id}'s built-in view has no diff`)
      assert.ok(e.title && e.blurb, `${id} has no words for the studio`)
      for (const [name, spec] of Object.entries(e.params)) {
        assert.ok(spec.label, `${id}.${name} has no label`)
        if (spec.t === 'number') assert.ok(spec.min <= spec.value && spec.value <= spec.max, `${id}.${name} starts outside its bounds`)
        if (spec.t === 'choice') assert.ok(spec.options.includes(spec.value), `${id}.${name} starts on a choice it does not offer`)
      }
    }
  })

  it('makes a valid round of a dirty studio file: retired engines and bad values dropped, valid paper presets kept', () => {
    const live = M.parseViews({
      'Bad Id': { engine: 'paper', name: 'X' },
      hologram: { engine: '3d', name: 'HOLO' },
      quiet: { engine: 'paper', name: 'lower case' },
      nameless: { engine: 'paper' },
      list: [],
      // Retired engines in legacy studio payloads are cleanly ignored.
      poly: { hidden: false, params: { fog: 0.5 } },
      third: { engine: 'poly', name: 'THIRD PERSON' },
      classic: { hidden: true, params: { scanlines: 0 } },
      iso: { hidden: true, params: { bloom: 0.2 } },
      noir: { engine: 'iso', name: 'NOIR', params: { colors: '15-bit' } },
      // Built-in `paper` can be tuned (never hidden); studio Paper Theatre presets are accepted.
      paper: { hidden: true, params: { bloom: 0.9, nonsense: 1 } },
      crt: { engine: 'paper', name: 'CRT WARM', tag: 'TAPE', params: { tilt: 999, fibre: -5 }, order: 5 },
    })
    assert.deepEqual(Object.keys(live).sort(), ['crt', 'paper'])
    assert.equal(live.paper.hidden, undefined)
    assert.deepEqual(live.paper.params, { bloom: 0.9 })
    assert.deepEqual(live.crt, {
      engine: 'paper',
      name: 'CRT WARM',
      tag: 'TAPE',
      order: 5,
      params: { tilt: M.ENGINES.paper.params.tilt.max, fibre: M.ENGINES.paper.params.fibre.min },
    })
    const round = M.mergeViews(live)
    assert.deepEqual(round.map(v => v.id), ['paper', 'crt'])
    assert.deepEqual(round[0].params, { bloom: 0.9 })

    const v = M.resolveParams('paper', { bloom: 99, daytime: 'midnight', nightLight: 'red', noonSky: '#ABCDEF', nonsense: 1 })
    assert.deepEqual(
      [v.bloom, v.daytime, v.nightLight, v.noonSky, 'nonsense' in v],
      [M.ENGINES.paper.params.bloom.max, 'cycle', M.ENGINES.paper.params.nightLight.value, '#abcdef', false],
    )
    assert.deepEqual(M.parseViews('nope'), {})
    assert.deepEqual(M.parseViews(null), {})

    M.setLiveViews(live)
    assert.equal(M.startView('crt', null), 'crt')
    assert.equal(M.viewName('crt'), 'CRT WARM')
    assert.equal(M.viewDef('iso'), undefined)
    assert.equal(M.startView('iso', 'classic'), 'paper')
    M.setLiveViews(null)
    assert.equal(M.startView(null, 'crt'), M.DEFAULT_VIEW)
    assert.deepEqual(M.viewList().map(v => v.id), ['paper'])
  })

  it('never raises anything the hero can walk on above the ground, on any map', () => {
    const g = M.createGame(M.WORLD, { seed: 1, at: M.WORLD.start })
    let seen = 0
    for (const id of Object.keys(M.WORLD.maps)) {
      M.enterMap(M.WORLD, g, id, '', [], { x: 1.5, y: 1.5 })
      const m = g.map
      const kind = M.WORLD.maps[id].kind
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
        const ch = m.tiles[y * m.w + x]
        if (M.TILE_INFO[ch].solid) continue
        const at = (dx, dy) => (x + dx < 0 || y + dy < 0 || x + dx >= m.w || y + dy >= m.h) ? (kind === 'overworld' ? 'T' : '#') : m.tiles[(y + dy) * m.w + x + dx]
        assert.notEqual(M.shapeOf(ch, kind, at).k, 'top', `${id} (${x},${y}) '${ch}' is walkable and raised`)
        seen++
      }
    }
    assert.ok(seen > 5000, `only ${seen} walkable tiles were looked at`)
  })

  it('puts the hero on open ground in every scene of the studio\'s stage, and names each for its list', () => {
    const ids = new Set()
    for (const sc of M.STAGE_SCENES) {
      assert.match(sc.id, /^[a-z][a-z0-9-]*$/)
      assert.ok(sc.label && sc.group, `${sc.id} has no label or group`)
      assert.ok(!ids.has(sc.id), `two scenes are called ${sc.id}`)
      ids.add(sc.id)
      const s = M.createGame(M.WORLD, { seed: 7 })
      sc.set(M.WORLD, s)
      const m = s.map
      const tx = Math.floor(s.hero.x)
      const ty = Math.floor(s.hero.y)
      assert.ok(tx >= 0 && ty >= 0 && tx < m.w && ty < m.h, `${sc.id} is off the map`)
      const t = m.tiles[ty * m.w + tx]
      assert.ok(!M.TILE_INFO[t].solid, `${sc.id} stands the hero in a wall (${t} at ${tx},${ty} of ${m.id})`)
    }
  })

  it('goes on past a map\'s edge as sea, woods, a road and rock only, farther than any screen sees', () => {
    const rows = ['TTTT####', ',......#', 'T......T', '~~~~..##']
    const w = 8
    const h = 4
    const tiles = rows.join('').split('')
    const at = (x, y) => M.beyondTile(tiles, w, h, x, y)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(at(x, y), rows[y][x], 'the map itself inside the edge')
    const seen = new Set()
    for (let y = -M.BEYOND; y < h + M.BEYOND; y++) for (let x = -M.BEYOND; x < w + M.BEYOND; x++) {
      if (x >= 0 && y >= 0 && x < w && y < h) continue
      seen.add(at(x, y))
    }
    assert.deepEqual([...seen].sort(), ['#', ',', 'T', '~'])
  })
})

describe('controls and view hand-off', () => {
  it('swings along the diagonal the hero walks and rotates stick input accurately', () => {
    const s = M.createGame(M.WORLD, { seed: 3 })
    s.dialog = null; s.mode = 'play'; s.hero.auto = null; s.inv.sword = true
    s.hero.x = 20.5; s.hero.y = 17.5
    const d = Math.SQRT1_2
    for (let i = 0; i < 6; i++) M.stepGame(M.WORLD, s, 1 / 60, { ...M.NO_INPUT, move: { x: d, y: d } })
    M.stepGame(M.WORLD, s, 1 / 60, { ...M.NO_INPUT, move: { x: d, y: d }, a: true, aPress: true })
    assert.ok(s.hero.swing, 'the swing began')
    assert.ok(Math.abs(s.hero.swing.a - Math.PI / 4) < 1e-9)
    assert.ok(['down', 'right'].includes(s.hero.swing.dir))

    const T8 = Math.PI / 4
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const w = M.turnMove({ x: Math.cos(a), y: Math.sin(a) }, T8)
      near(w.x, Math.cos(a - T8)); near(w.y, Math.sin(a - T8))
    }
    const half = M.turnMove({ x: 0.3, y: 0.4 }, T8 * 0.6)
    near(Math.hypot(half.x, half.y), 0.5)
  })

  const two = () => M.createTurn(id => id === 'paper' || id === 'other', 0.6)
  const run = (t, seconds, dt = 1 / 60) => { let r; for (let i = 0; i < Math.round(seconds / dt); i++) r = t.step(dt); return r }

  it('turns in from the 2D fallback without drawing at k = 0, reverses cleanly, and waits until ready', () => {
    const t = two()
    assert.deepEqual(t.step(1 / 60), { shown: '', k: 0 })
    assert.equal(t.id, 'classic')
    assert.equal(t.turning, false)
    t.set('paper')
    assert.equal(t.id, 'paper')
    assert.equal(t.turning, true)
    const first = t.step(1 / 60)
    assert.equal(first.shown, 'paper')
    assert.ok(first.k > 0 && first.k < 0.05)
    assert.ok(run(t, 0.3).k < 1)
    assert.deepEqual(run(t, 0.4), { shown: 'paper', k: 1 })
    assert.equal(t.turning, false)

    // Waits on 2D fallback while Paper Theatre is not ready.
    const w = two()
    w.set('paper')
    for (let i = 0; i < 30; i++) assert.deepEqual(w.step(1 / 60, false), { shown: '', k: 0 })
    assert.equal(w.waiting, true)
    const ready = w.step(1 / 60, true)
    assert.equal(ready.shown, 'paper')
    assert.equal(w.waiting, false)
    assert.deepEqual(run(w, 0.7), { shown: 'paper', k: 1 })
  })

  it('never lets a long frame carry the turn over the hand-off, in or out', () => {
    const S = 0.7
    const H = 0.1
    const frames = (t, dt) => {
      const ks = []
      for (let i = 0; i < 600 && t.turning; i++) { const r = t.step(M.turnTime(dt, t.k, H, S, false)); if (r.shown) ks.push(r.k) }
      return ks
    }
    for (const dt of [1 / 60, 1 / 30, 1 / 20, 0.1]) {
      const t = M.createTurn(id => id === 'paper', S)
      t.set('paper')
      const into = frames(t, dt).filter(k => k < H)
      assert.ok(into.length >= 4, `in at ${dt.toFixed(3)} s a frame: ${into.length} frames of the hand-off`)
      t.set('classic')
      const out = frames(t, dt).filter(k => k < H)
      assert.ok(out.length >= 4, `out at ${dt.toFixed(3)} s a frame: ${out.length} frames of the hand-off`)
    }
    for (let k = H + 0.001; k < 1; k += 0.007) {
      const left = k - M.turnTime(0.1, k, H, S) / S
      assert.ok(left > 0, `a long frame at k ${k.toFixed(3)} ends the turn (${left.toFixed(3)})`)
    }
  })
})
