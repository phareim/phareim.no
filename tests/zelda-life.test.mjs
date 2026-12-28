import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readdirSync } from 'node:fs'

// Every critter file in render/life/ (all but index.ts and types.ts) must be in the registry.
const dir = fileURLToPath(new URL('../themes/zelda/render/life/', import.meta.url))
const files = readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'index.ts' && f !== 'types.ts')

const { outputFiles: [bundle] } = buildSync({
  stdin: {
    contents: `
      export { CRITTERS, GLIDING_CRITTERS, lifeShows, queueLife } from './render/life/index'
      export { createPaceState, everyNth, clearPaceLatches } from './pace'
    `,
    resolveDir: fileURLToPath(new URL('../themes/zelda/', import.meta.url)),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  logLevel: 'error',
})
const { CRITTERS, GLIDING_CRITTERS, lifeShows, queueLife, createPaceState, everyNth, clearPaceLatches } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.text).toString('base64')
)

test('every critter file is registered, its frames rectangular in its own palette, at home somewhere and showing at some hour', () => {
  assert.deepEqual(CRITTERS.map(c => c.id).sort(), files.map(f => f.replace(/\.ts$/, '')).sort(), 'each file once')
  for (const c of CRITTERS) {
    const names = Object.keys(c.frames)
    assert.ok(names.length >= 2, c.id)
    for (const name of names) {
      assert.ok(name.startsWith(c.id + '_'), `${c.id}: ${name}`)
      const rows = c.frames[name]
      assert.ok(rows.length >= 1 && rows.length <= 16, `${name} height`)
      const w = rows[0].length
      assert.ok(w >= 1 && w <= 16, `${name} width`)
      for (const row of rows) {
        assert.equal(row.length, w, `${name} ragged`)
        for (const ch of row) assert.ok(ch === '.' || /^#[0-9a-fA-F]{6}$/.test(c.pal[ch] ?? ''), `${name}: '${ch}'`)
      }
    }
    for (const v of Object.values(c.pal)) assert.match(v, /^#[0-9a-fA-F]{6}$/, c.id)
  }
  for (const c of CRITTERS) {
    assert.ok(c.maps.length > 0, c.id)
    const where = c.maps[0]
    const kind = c.kinds?.[0] ?? 'overworld'
    assert.ok([-1, 0.1, 0.25, 1].some(sun => lifeShows(c, where, kind, sun)), c.id)
  }
})

test('the show-gate keeps dark critters at the stuck dusk and day ones out of it', () => {
  const mk = when => ({ id: 'x', maps: ['overworld'], when, pal: {}, frames: {}, queue() {} })
  assert.equal(lifeShows(mk('dark'), 'overworld', 'overworld', 0.1), true)
  assert.equal(lifeShows(mk('day'), 'overworld', 'overworld', 0.1), false)
  assert.equal(lifeShows(mk('day'), 'overworld', 'overworld', 1), true)
  assert.equal(lifeShows(mk('always'), 'overworld', 'interior', 1), false)
  assert.equal(lifeShows(mk('always'), 'wildwood', 'overworld', 1), false)
})

test('P6 glides(): crossing critters hold on-twos (30 FPS), while reducedMotion and stationary critters still rest (12 FPS)', () => {
  const ids = new Set(CRITTERS.map(c => c.id))
  for (const id of GLIDING_CRITTERS) assert.ok(ids.has(id), `${id} in CRITTERS`)
  assert.ok(GLIDING_CRITTERS.has('dragonfly') && GLIDING_CRITTERS.has('glimmerfae') && GLIDING_CRITTERS.has('wisps'))

  const CALM = {
    input: false, heroBusy: false, mode: 'play', eventActive: false,
    viewBusy: false, cameraMoved: false, foeNear: false, fxActive: false,
  }
  const clockNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  const restState = () => {
    const ps = createPaceState()
    const now = clockNow()
    ps.calmSince = now - 25_000
    assert.equal(everyNth(now, CALM, ps), 5, 'baseline calm >20 s is resting (12 FPS)')
    assert.equal(ps.mode, 'rest')
    return ps
  }
  const makeMap = (id, w, h, tileAt) => {
    const tiles = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) tiles.push(tileAt(x, y))
    return { id, w, h, tiles }
  }

  // 1. Gliding critter (`glimmerfae` over glowing flowers ':' at dusk) with reduced=false -> triggers glides() -> twos (n=2)
  clearPaceLatches()
  const psGlide = restState()
  const flowerMap = makeMap('overworld', 20, 20, () => ':')
  const items1 = []
  queueLife({
    g: null, s: { map: flowerMap, hero: { x: 10.5, y: 10.5 } },
    cx: 0, cy: 0, time: 1.5, reduced: false, sun: 0.1, kind: 'overworld',
    items: items1, lights: [],
  }, ['glimmerfae'])
  assert.ok(items1.length > 0, 'glimmerfae should queue over flower tiles at dusk')
  assert.equal(everyNth(clockNow() + 10, CALM, psGlide), 2, 'gliding critter holds on-twos (30 FPS)')
  assert.equal(psGlide.mode, 'twos')

  // 2. Same gliding critter under reducedMotion -> must NOT call glides() -> stays resting (n=5)
  clearPaceLatches()
  const psReduced = restState()
  const items2 = []
  queueLife({
    g: null, s: { map: flowerMap, hero: { x: 10.5, y: 10.5 } },
    cx: 0, cy: 0, time: 1.5, reduced: true, sun: 0.1, kind: 'overworld',
    items: items2, lights: [],
  }, ['glimmerfae'])
  assert.ok(items2.length > 0, 'glimmerfae still renders static pose under reducedMotion')
  assert.equal(everyNth(clockNow() + 10, CALM, psReduced), 5, 'reducedMotion does not trigger glides()')
  assert.equal(psReduced.mode, 'rest')

  // 3. Stationary critters (e.g. bellbloom on flowers, wicktail on lamp posts) -> must NOT call glides() -> stays resting (n=5)
  clearPaceLatches()
  const psStill = restState()
  const lampMap = makeMap('overworld', 20, 20, (_x, y) => (y % 2 === 0 ? 't' : ','))
  const items3 = []
  queueLife({
    g: null, s: { map: lampMap, hero: { x: 10.5, y: 10.5 } },
    cx: 0, cy: 0, time: 1.5, reduced: false, sun: 0.1, kind: 'overworld',
    items: items3, lights: [],
  }, ['wicktail', 'bellbloom', 'awningslug'])
  assert.ok(items3.length > 0, 'stationary critters queue on lamp-post map')
  assert.equal(everyNth(clockNow() + 10, CALM, psStill), 5, 'stationary critters allow 12 FPS resting')
  assert.equal(psStill.mode, 'rest')

  // 4. Gliding critter absent from current tiles (all grass '.', no water/flowers) -> stays resting (n=5)
  clearPaceLatches()
  const psAbsent = restState()
  const grassMap = makeMap('overworld', 20, 20, () => '.')
  const items4 = []
  queueLife({
    g: null, s: { map: grassMap, hero: { x: 10.5, y: 10.5 } },
    cx: 0, cy: 0, time: 1.5, reduced: false, sun: 0.1, kind: 'overworld',
    items: items4, lights: [],
  }, ['dragonfly', 'glimmerfae'])
  assert.equal(items4.length, 0, 'no gliding critter spawns on bare grass')
  assert.equal(everyNth(clockNow() + 10, CALM, psAbsent), 5, 'absent gliding critters allow 12 FPS resting')
  assert.equal(psAbsent.mode, 'rest')

  // 5. Dragonfly over coastal shallows (daytime) also triggers glides()
  clearPaceLatches()
  const psFly = restState()
  const shoreMap = makeMap('overworld', 20, 20, (_x, y) => (y % 2 === 0 ? '~' : '.'))
  const items5 = []
  queueLife({
    g: null, s: { map: shoreMap, hero: { x: 10.5, y: 10.5 } },
    cx: 0, cy: 0, time: 1.5, reduced: false, sun: 1.0, kind: 'overworld',
    items: items5, lights: [],
  }, ['dragonfly'])
  assert.ok(items5.length > 0, 'dragonfly should queue over shallow water by day')
  assert.equal(everyNth(clockNow() + 10, CALM, psFly), 2, 'dragonfly holds on-twos (30 FPS)')
  assert.equal(psFly.mode, 'twos')

  // 6. Will-o-wisps procession crossing the Wildwood lake also triggers glides()
  clearPaceLatches()
  const psWisp = restState()
  const lakeMap = makeMap('wildwood', 64, 54, () => '~')
  const items6 = []
  queueLife({
    g: null, s: { map: lakeMap, hero: { x: 6, y: 47 } },
    cx: 0, cy: 0, time: 1.5, reduced: false, sun: -1, kind: 'overworld',
    items: items6, lights: [],
  }, ['wisps'])
  assert.ok(items6.length > 0, 'wisps should queue over the wildwood lake')
  assert.equal(everyNth(clockNow() + 10, CALM, psWisp), 2, 'wisps hold on-twos (30 FPS)')
  assert.equal(psWisp.mode, 'twos')

  clearPaceLatches()
})
