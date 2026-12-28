// P9 (A Cabinet That Always Opens): cabinet look-ahead within 3 tiles (swordless arcade visitors included),
// Data Saver respect, proactive `app:manifest:update` on stale deploys, last-resort one-shot `sessionStorage`
// reload guard in `themes/index.ts`, and keeping dead `engine/puzzles/kits.ts` out of `/` (`engine/index.ts`).
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

let dungeonLoad
let coreWorld
let landingHelpers
let themesMod
let engineMeta
let exitsMeta
let indoorMod
let libraryMod
let sketchbookMod
let atlasMod

before(async () => {
  const bundleMod = async (entry, plugins = []) => {
    const out = await esbuild.build({
      entryPoints: [resolve(root, entry)],
      bundle: true,
      format: 'esm',
      write: false,
      platform: 'neutral',
      logLevel: 'error',
      metafile: true,
      plugins,
    })
    return out
  }

  const dl = await bundleMod('themes/zelda/dungeonLoad.ts')
  dungeonLoad = await import('data:text/javascript;base64,' + Buffer.from(dl.outputFiles[0].text).toString('base64'))

  const cw = await bundleMod('themes/zelda/world/core.ts')
  coreWorld = (await import('data:text/javascript;base64,' + Buffer.from(cw.outputFiles[0].text).toString('base64'))).CORE

  const landingSrc = readFileSync(resolve(root, 'themes/portal/Landing.vue'), 'utf8')
  const helperMatch = landingSrc.match(/<script lang="ts">([\s\S]*?)<\/script>/)
  assert.ok(helperMatch, 'Landing.vue exports pure helpers in <script lang="ts">')
  const js = esbuild.transformSync(helperMatch[1], { loader: 'ts', format: 'esm' }).code
  landingHelpers = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

  // Bundle the real `themes/index.ts`, stubbing `.vue`/`.css` and `vue` so Node can inspect every theme handle and `loadThemeChunk`.
  const stubPlugin = {
    name: 'stub-vue-css',
    setup(build) {
      build.onResolve({ filter: /^vue$/ }, () => ({ path: 'vue', namespace: 'stub' }))
      build.onResolve({ filter: /\.(vue|css)$/ }, (args) => ({ path: args.path, namespace: 'stub' }))
      build.onLoad({ filter: /^vue$/, namespace: 'stub' }, () => ({
        contents: `export const defineAsyncComponent = (fn) => ({ __asyncLoader: fn })`,
        loader: 'js',
      }))
      build.onLoad({ filter: /\.css$/, namespace: 'stub' }, () => ({ contents: `export default {}`, loader: 'js' }))
      build.onLoad({ filter: /\.vue$/, namespace: 'stub' }, (args) => ({
        contents: `export default { __file: ${JSON.stringify(args.path)} }`,
        loader: 'js',
      }))
    },
  }
  const tm = await bundleMod('themes/index.ts', [stubPlugin])
  themesMod = await import('data:text/javascript;base64,' + Buffer.from(tm.outputFiles[0].text).toString('base64'))

  engineMeta = await bundleMod('themes/zelda/engine/index.ts')

  // Inspect static imports of `exits.ts` (dynamic `import('./library')` / `import('./sketchbook')` stay external!).
  const lazyIndoorStub = {
    name: 'stub-indoor-chunks',
    setup(build) {
      build.onResolve({ filter: /^\.\/(library|sketchbook)$/ }, (args) => {
        if (args.kind === 'dynamic-import') return { path: args.path, external: true }
        return null
      })
    },
  }
  exitsMeta = await bundleMod('themes/zelda/render/exits.ts', [lazyIndoorStub])
  const ind = await bundleMod('themes/zelda/render/exitsIndoor.ts', [lazyIndoorStub])
  indoorMod = await import('data:text/javascript;base64,' + Buffer.from(ind.outputFiles[0].text).toString('base64'))
  const lib = await bundleMod('themes/zelda/render/library.ts')
  libraryMod = await import('data:text/javascript;base64,' + Buffer.from(lib.outputFiles[0].text).toString('base64'))
  const sk = await bundleMod('themes/zelda/render/sketchbook.ts')
  sketchbookMod = await import('data:text/javascript;base64,' + Buffer.from(sk.outputFiles[0].text).toString('base64'))

  // Bundle `atlas8bit.ts` with a lightweight `three` stub so we can unit-test `planLocalTilePatch`.
  const threeStub = {
    name: 'stub-three',
    setup(build) {
      build.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'stub' }))
      build.onLoad({ filter: /^three$/, namespace: 'stub' }, () => ({
        contents: `export const NearestFilter=0, ClampToEdgeWrapping=0, SRGBColorSpace='', NoColorSpace='', LinearFilter=0, RepeatWrapping=0; export class CanvasTexture {} export class Vector2 {}`,
        loader: 'js',
      }))
    },
  }
  const at = await bundleMod('themes/zelda/render/paper/atlas8bit.ts', [threeStub])
  atlasMod = await import('data:text/javascript;base64,' + Buffer.from(at.outputFiles[0].text).toString('base64'))
})

describe('cabinetAhead (3-tile look-ahead)', () => {
  it('detects theme cabinets in the arcade within 3 tiles and ignores URL cabinets', () => {
    // Arcade row 1: '#A1234ZZBZZ56.78#' — '1' (anotherworld) at (2,1), '2' (voyagers2) at (3,1), '3' (breakout) at (4,1).
    // Row 4 island: '#.,..I0NE9I...,.#' — '0' (pizzarescue URL), 'N' (nova URL), 'E' (adventure URL), '9' (battery theme) at (9,4).
    const nearBackLeft = dungeonLoad.cabinetAhead(coreWorld, 'arcade', { x: 2.5, y: 2.5 })
    assert.ok(nearBackLeft.includes('anotherworld'), 'finds anotherworld cabinet within 3 tiles')
    assert.ok(nearBackLeft.includes('voyagers2'), 'finds adjacent voyagers2 cabinet within 3 tiles')
    assert.ok(nearBackLeft.includes('invasive'), 'finds invasive cabinet at (1,1) within 3 tiles')

    // Standing right below the URL island cabinets (pizzarescue at (6,4), nova at (7,4), adventure at (8,4), battery at (9,4)):
    const nearIsland = dungeonLoad.cabinetAhead(coreWorld, 'arcade', { x: 7.5, y: 5.5 })
    assert.ok(nearIsland.includes('battery'), 'finds theme cabinet battery at (9,4)')
    assert.ok(!nearIsland.includes('pizzarescue'), 'ignores external URL cabinet pizzarescue')
    assert.ok(!nearIsland.includes('nova'), 'ignores external URL cabinet nova')
    assert.ok(!nearIsland.includes('adventure'), 'ignores external URL cabinet adventure')
  })

  it('returns nothing on the terrace / overworld start so visitors on / fetch zero arcade chunks', () => {
    const start = dungeonLoad.cabinetAhead(coreWorld, 'overworld', { x: 18.5, y: 12.5 })
    assert.deepEqual(start, [])
  })

  it('finds VIP hall cabinets (miniworld, figur)', () => {
    const vipExits = coreWorld.maps.vip
    assert.ok(vipExits, 'vip map exists in CORE')
    let foundMini = false
    for (let y = 0; y < vipExits.rows.length; y++) {
      for (let x = 0; x < vipExits.rows[y].length; x++) {
        if (dungeonLoad.cabinetAhead(coreWorld, 'vip', { x: x + 0.5, y: y + 0.5 }).includes('miniworld')) foundMini = true
      }
    }
    assert.ok(foundMini, 'finds miniworld cabinet in VIP hall')
  })
})

describe('preloadThemeOnNear (Landing.vue idle prefetch + stale manifest hook)', () => {
  it('skips prefetch completely when Data Saver (saveData) is enabled', async () => {
    let loaded = 0
    let scheduled = 0
    landingHelpers.preloadThemeOnNear({
      saveData: true,
      onLine: true,
      dev: false,
      buildId: 'build-1',
      latestUrl: '/_nuxt/builds/latest.json',
      load: async () => { loaded++ },
      schedule: (fn) => { scheduled++; fn() },
    })
    await Promise.resolve()
    assert.equal(scheduled, 0)
    assert.equal(loaded, 0)
  })

  it('fires app:manifest:update when chunk prefetch fails online on a newer build', async () => {
    let seenUrl = ''
    let updated = null
    let done
    const finished = new Promise((r) => { done = r })
    landingHelpers.preloadThemeOnNear({
      saveData: false,
      onLine: true,
      dev: false,
      buildId: 'build-old',
      latestUrl: '/_nuxt/builds/latest.json',
      load: () => Promise.reject(new Error('Failed to fetch dynamically imported module')),
      fetchLatest: async (url) => { seenUrl = url; return { id: 'build-new', timestamp: 123456 } },
      onManifestUpdate: (meta) => { updated = meta; done() },
    })
    await finished
    assert.match(seenUrl, /^\/_nuxt\/builds\/latest\.json\?\d+$/)
    assert.deepEqual(updated, { id: 'build-new', timestamp: 123456 })
  })

  it('does not fetch builds/latest.json or update manifest when offline or on the same build', async () => {
    let fetched = 0
    let updated = 0
    landingHelpers.preloadThemeOnNear({
      saveData: false,
      onLine: false,
      dev: false,
      buildId: 'build-1',
      latestUrl: '/_nuxt/builds/latest.json',
      load: () => Promise.reject(new Error('offline')),
      fetchLatest: async () => { fetched++; return { id: 'build-2', timestamp: 1 } },
      onManifestUpdate: () => { updated++ },
    })
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(fetched, 0, 'never probes latest.json while offline')
    assert.equal(updated, 0)

    landingHelpers.preloadThemeOnNear({
      saveData: false,
      onLine: true,
      dev: false,
      buildId: 'build-1',
      latestUrl: '/_nuxt/builds/latest.json',
      load: () => Promise.reject(new Error('transient')),
      fetchLatest: async () => { fetched++; return { id: 'build-1', timestamp: 1 } },
      onManifestUpdate: () => { updated++ },
    })
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(fetched, 1)
    assert.equal(updated, 0, 'does not flag manifest update when buildId matches')
  })
})

describe('themes/index.ts asyncTheme handles & last-resort stale recovery', () => {
  it('exposes load() on every non-home theme without breaking landing', () => {
    for (const t of themesMod.allThemes) {
      if (t.home) assert.equal(t.load, undefined)
      else assert.equal(typeof t.load, 'function', `${t.id} exposes load()`)
    }
  })

  it('reloads once on a confirmed stale build and never loops on a repeat failure', async () => {
    let stored = null
    let reloads = 0
    const env = {
      isClient: true,
      onLine: true,
      dev: false,
      buildId: 'build-old',
      checkStale: async () => true,
      getReloaded: () => stored,
      setReloaded: (id) => { stored = id },
      reload: () => { reloads++ },
    }
    // First failure: triggers one-shot reload and keeps promise pending so Vue shows no error flash.
    let settled = false
    const pending = themesMod.loadThemeChunk(() => Promise.reject(new Error('404')), undefined, env)
      .then(() => { settled = true }, () => { settled = true })
    await new Promise((r) => setTimeout(r, 15))
    assert.equal(reloads, 1)
    assert.equal(stored, 'build-old')
    assert.equal(settled, false, 'stays pending while browser reloads')
    void pending

    // Second failure for the exact same buildId: refuses to reload-loop and rethrows.
    await assert.rejects(
      themesMod.loadThemeChunk(() => Promise.reject(new Error('404')), undefined, env),
      /404/,
    )
    assert.equal(reloads, 1, 'never loops reload for the same buildId')
  })

  it('never reloads while offline and retries once on a transient error for the current build', async () => {
    let reloads = 0
    let checked = 0
    await assert.rejects(
      themesMod.loadThemeChunk(() => Promise.reject(new Error('network')), undefined, {
        isClient: true,
        onLine: false,
        dev: false,
        buildId: 'build-1',
        checkStale: async () => { checked++; return true },
        getReloaded: () => null,
        setReloaded: () => {},
        reload: () => { reloads++ },
      }),
      /network/,
    )
    assert.equal(checked, 0)
    assert.equal(reloads, 0)

    let attempts = 0
    const mod = await themesMod.loadThemeChunk(async () => {
      attempts++
      if (attempts === 1) throw new Error('temporary hiccup')
      return { default: { ok: true } }
    }, undefined, {
      isClient: true,
      onLine: true,
      dev: false,
      buildId: 'build-1',
      checkStale: async () => false,
      getReloaded: () => null,
      setReloaded: () => {},
      reload: () => { reloads++ },
    })
    assert.equal(attempts, 2)
    assert.equal(reloads, 0)
    assert.deepEqual(mod, { default: { ok: true } })
  })
})

describe('dead kits.ts exclusion from / (engine/index.ts)', () => {
  it('does not import or bundle engine/puzzles/kits.ts via engine/index.ts', () => {
    const inputs = Object.keys(engineMeta.metafile.inputs)
    assert.ok(!inputs.some(p => p.endsWith('puzzles/kits.ts')), `kits.ts leaked into engine/index.ts: ${inputs.filter(p => p.includes('kits'))}`)
  })
})

describe('/ wire diet static isolation (Wave 11)', () => {
  it('keeps pixel16.css, useSound/radio, RadioWidget, GameFrame, LostScene, and library/sketchbook off /', () => {
    const indexSrc = readFileSync(resolve(root, 'themes/index.ts'), 'utf8')
    assert.doesNotMatch(indexSrc, /pixel16\.css/, 'themes/index.ts does not import dead pixel16.css')

    const zeldaSrc = readFileSync(resolve(root, 'themes/zelda/Zelda.vue'), 'utf8')
    assert.doesNotMatch(zeldaSrc, /\buseSound\s*\(/, 'Zelda.vue uses useMute() instead of useSound()')
    assert.match(zeldaSrc, /\buseMute\s*\(/, 'Zelda.vue calls useMute()')

    const appSrc = readFileSync(resolve(root, 'app.vue'), 'utf8')
    assert.match(appSrc, /<LazyRadioWidget\b/, 'app.vue lazy-loads RadioWidget')
    assert.match(appSrc, /<LazyGameFrame\b/, 'app.vue lazy-loads GameFrame')

    const errSrc = readFileSync(resolve(root, 'error.vue'), 'utf8')
    assert.match(errSrc, /<LazyLostScene\b/, 'error.vue lazy-loads LostScene')

    const exitInputs = Object.keys(exitsMeta.metafile.inputs)
    assert.ok(!exitInputs.some(p => p.endsWith('render/library.ts')), 'exits.ts does not statically bundle library.ts')
    assert.ok(!exitInputs.some(p => p.endsWith('render/sketchbook.ts')), 'exits.ts does not statically bundle sketchbook.ts')

    assert.equal(indoorMod.GLOBE_H, libraryMod.GLOBE_H)
    assert.equal(indoorMod.BOOKTABLE_H, libraryMod.BOOKTABLE_H)
    assert.equal(indoorMod.LECTERN_H, libraryMod.LECTERN_H)
    assert.equal(indoorMod.EASEL_H, sketchbookMod.EASEL_H)
  })
})

describe('atlas8bit planLocalTilePatch (P3 push-block & gate local patch)', () => {
  const flatSet = new Set(['.', '_', ':', ';', 'α'])
  const removableSet = new Set(['*', 'o', 'r', 'R'])
  const makeEnv = (oldMap, newMap, cutoutAt = new Map()) => ({
    oldAt: (i) => oldMap[i] ?? '.',
    newAt: (i) => newMap[i] ?? '.',
    isSafeFlat: (_i, t) => flatSet.has(t),
    isRemovable: (_i, o, n) => (removableSet.has(o) || flatSet.has(o)) && flatSet.has(n),
    hasCutoutAt: (i, t) => cutoutAt.get(i) === t,
  })

  it('plans single push-block move and simultaneous push-onto-plate + laser gate open locally', () => {
    // Push 'b' from idx 10 -> 11 onto plate '_' while laser gate 'X' at idx 40 opens to '.' in the same tick.
    const env = makeEnv(
      { 10: 'b', 11: '_', 40: 'X' },
      { 10: '.', 11: 'b', 40: '.' },
      new Map([[10, 'b']]),
    )
    const plan = atlasMod.planLocalTilePatch([10, 11, 40], env.oldAt, env.newAt, env.isSafeFlat, env.isRemovable, env.hasCutoutAt)
    assert.deepEqual(plan, {
      moves: [{ fromIdx: 10, toIdx: 11, tile: 'b' }],
      doorOpens: [40],
      removals: [],
    })
  })

  it('handles locked doors (L/K) and bush cuts locally, and falls back cleanly on structural walls or unmatched spawns', () => {
    const okEnv = makeEnv({ 5: 'L', 6: 'K', 20: '*' }, { 5: '.', 6: '.', 20: '.' })
    const okPlan = atlasMod.planLocalTilePatch([5, 6, 20], okEnv.oldAt, okEnv.newAt, okEnv.isSafeFlat, okEnv.isRemovable, okEnv.hasCutoutAt)
    assert.deepEqual(okPlan, { moves: [], doorOpens: [5, 6], removals: [20] })

    // Unmatched new 'b' without a removed 'b' must fall back to full rebuild (null).
    const spawnEnv = makeEnv({ 12: '.' }, { 12: 'b' })
    assert.equal(atlasMod.planLocalTilePatch([12], spawnEnv.oldAt, spawnEnv.newAt, spawnEnv.isSafeFlat, spawnEnv.isRemovable, spawnEnv.hasCutoutAt), null)

    // Wall destruction '#' -> '.' must fall back to full rebuild (null).
    const wallEnv = makeEnv({ 7: '#' }, { 7: '.' })
    assert.equal(atlasMod.planLocalTilePatch([7], wallEnv.oldAt, wallEnv.newAt, wallEnv.isSafeFlat, wallEnv.isRemovable, wallEnv.hasCutoutAt), null)
  })
})
