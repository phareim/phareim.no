// The 3D Paper Theatre ("Papirklipp") view: registry integration, param bounds,
// lazy code-splitting off `/`, zero dungeon leaks into the paper chunk, and
// clean browser bundling of `themes/zelda/render/paper/view.ts`.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const zelda = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')

let M
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export { VIEWS, DEFAULT_VIEW, ENGINE_LOADERS, isViewId, nextView, viewName, startView, setLiveViews, viewList, viewDef } from './views'`,
        `export { ENGINES, resolveParams, paramDiff, isEngineId } from './viewParams'`,
      ].join('; '),
      resolveDir: zelda,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'neutral',
    logLevel: 'error',
    external: ['./render/paper/view'],
  })
  M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

describe('paper view registry & params', () => {
  it('registers paper as the single unified default view and falls back retired view ids to paper', () => {
    assert.equal(M.isEngineId('paper'), true)
    assert.equal(M.isEngineId('classic'), false)
    assert.equal(M.isEngineId('iso'), false)
    assert.equal(M.DEFAULT_VIEW, 'paper')
    assert.equal(M.startView(null, null), 'paper')
    assert.equal(M.startView('classic', 'paper'), 'paper')
    assert.equal(M.startView('iso', 'classic'), 'paper')
    assert.equal(M.startView('paper', null), 'paper')
    assert.equal(typeof M.ENGINE_LOADERS.paper, 'function')
    assert.equal(M.viewName('paper'), 'PAPER')
    assert.deepEqual(M.viewList().map(v => v.id), ['paper'])
    assert.equal(M.nextView('paper'), 'paper')
  })

  it('exposes bounded paper stage & glass params with scanlines off by default', () => {
    const def = M.resolveParams('paper')
    assert.equal(def.scanlines, 0)
    assert.equal(def.tilt, 50)
    assert.equal(def.fibre, 0.75)
    assert.equal(def.wobble, 1)
    assert.equal(def.shadow, 0.85)
    assert.equal(def.poses, 12)
    assert.equal(def.daytime, 'cycle')

    const clamped = M.resolveParams('paper', { tilt: 999, fibre: -5, poses: 1, wobble: 99, bogus: 123 })
    assert.equal(clamped.tilt, M.ENGINES.paper.params.tilt.max)
    assert.equal(clamped.fibre, M.ENGINES.paper.params.fibre.min)
    assert.equal(clamped.poses, M.ENGINES.paper.params.poses.min)
    assert.equal(clamped.wobble, M.ENGINES.paper.params.wobble.max)
    assert.equal('bogus' in clamped, false)
  })
})

describe('paper view bundle isolation & dungeon split', () => {
  it('keeps the paper view and three.js behind dynamic import() off the `/` entry', async () => {
    const res = await esbuild.build({
      stdin: {
        contents: `export * from './views'; export * from './viewParams'`,
        resolveDir: zelda,
        loader: 'ts',
      },
      bundle: true,
      splitting: true,
      format: 'esm',
      minify: true,
      write: false,
      outdir: '/out',
      platform: 'browser',
      logLevel: 'error',
      metafile: true,
    })
    const outputs = res.metafile.outputs
    const entry = Object.keys(outputs).find(k => outputs[k].entryPoint === '<stdin>')
    assert.ok(entry, 'entry chunk missing')
    const home = new Set()
    const walk = k => {
      if (home.has(k)) return
      home.add(k)
      for (const imp of outputs[k].imports) if (imp.kind === 'import-statement') walk(imp.path)
    }
    walk(entry)
    const staticInputs = new Set([...home].flatMap(k => Object.keys(outputs[k].inputs)))
    for (const inp of staticInputs) {
      assert.ok(!inp.includes('/render/paper/'), `paper module leaked into static entry: ${inp}`)
      assert.ok(!inp.includes('/node_modules/three/'), `three.js leaked into static entry: ${inp}`)
    }
  })

  it('bundles render/paper/view.ts cleanly with zero dungeon maps or dungeon sprite tables', async () => {
    const res = await esbuild.build({
      entryPoints: [join(zelda, 'render/paper/view.ts')],
      bundle: true,
      splitting: true,
      format: 'esm',
      minify: true,
      write: false,
      outdir: '/out',
      platform: 'browser',
      logLevel: 'error',
      metafile: true,
    })
    const outputs = res.metafile.outputs
    const files = new Map(res.outputFiles.map(f => [f.path, f.contents]))
    const entry = Object.keys(outputs).find(k => outputs[k].entryPoint?.endsWith('render/paper/view.ts'))
    assert.ok(entry, 'paper view entry chunk missing')
    const closure = new Set()
    const walk = k => {
      if (closure.has(k)) return
      closure.add(k)
      for (const imp of outputs[k].imports) if (imp.kind === 'import-statement') walk(imp.path)
    }
    walk(entry)
    const inputs = new Set([...closure].flatMap(k => Object.keys(outputs[k].inputs)))
    for (const inp of inputs) {
      assert.ok(!inp.endsWith('world/dungeons.ts'), `paper view statically imports world/dungeons.ts`)
      assert.ok(!inp.endsWith('render/spritesDungeons.ts'), `paper view statically imports render/spritesDungeons.ts`)
    }
    let gz = 0
    for (const k of closure) gz += gzipSync(files.get(resolve('/', k))).length
    assert.ok(gz > 1000 && gz < 500_000, `paper view static closure unexpected gzip size: ${gz} bytes`)
  })
})

describe('paper combat confetti & cassette tape restraint', () => {
  it('scatters only paper bits on combat hits, kills, cuts and shatters, reserving tape curls for cassette flips', async () => {
    const out = esbuild.buildSync({
      stdin: {
        contents: [
          `export * as THREE from 'three'`,
          `export { createConfettiSystem } from './render/paper/confetti'`,
        ].join('; '),
        resolveDir: zelda,
        loader: 'ts',
      },
      bundle: true,
      format: 'esm',
      write: false,
      platform: 'node',
      logLevel: 'error',
    })
    const { THREE, createConfettiSystem } = await import(
      'data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')
    )
    const fxGroup = new THREE.Group()
    const confetti = createConfettiSystem(fxGroup)
    const mesh = confetti.group.children[0]
    const cells = mesh.geometry.getAttribute('aCell')
    const countRows = () => {
      let papers = 0
      let tapes = 0
      for (let i = 0; i < mesh.count; i++) {
        // Row 3 (sheet top row, s.row === 0) is paper bits; rows 0..2 (s.row 1..3) are cassette tape curls.
        if (cells.getY(i) === 3) papers++
        else tapes++
      }
      return { papers, tapes }
    }

    for (const kind of ['hit', 'crt', 'poof', 'cut', 'shatter', 'spark', 'chest', 'dust']) {
      confetti.clear()
      confetti.spawn(5, 5, 0.5, '#2ff3ff', 12, kind)
      confetti.update(0.1)
      const { papers, tapes } = countRows()
      assert.equal(papers, 12, `${kind} should spawn 12 paper scraps`)
      assert.equal(tapes, 0, `${kind} must not spawn cassette tape ribbons`)
    }

    // Explicit cassette flip ('tape') spawns at most 2 tape curls per burst and caps live curls at 3.
    confetti.clear()
    confetti.spawn(5, 5, 0.5, '#ffd23f', 8, 'tape')
    confetti.update(0.1)
    const firstFlip = countRows()
    assert.ok(firstFlip.tapes >= 1 && firstFlip.tapes <= 2, `tape flip spawned ${firstFlip.tapes} curls`)
    assert.ok(firstFlip.papers > 0, 'tape flip still includes subtle paper scraps')

    for (let k = 0; k < 4; k++) confetti.spawn(5, 5, 0.5, '#2ff3ff', 8, 'tape')
    confetti.update(0.1)
    const repeated = countRows()
    assert.ok(repeated.tapes <= 3, `repeated flips must cap live tape curls at <= 3, got ${repeated.tapes}`)

    confetti.dispose()
  })
})
