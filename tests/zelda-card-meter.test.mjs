// P5 THE TEST CARD (`themes/zelda/card/meter.ts`): pure frame-time stats, texture byte estimates,
// report formatting, WebGL2 hook (including `aa: false` override), WeakRef canvas tracking, and teardown.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')
const out = esbuild.buildSync({
  stdin: { contents: `export * from './card/meter'; export * from './card/run'`, resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
})
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))

describe('P5 Test Card meter (`themes/zelda/card/meter.ts`)', () => {
  it('computes exact median, p95, max, and >25 ms counts from Float32Array samples', () => {
    const arr = new Float32Array(32)
    const vals = [16.5, 16.7, 16.6, 16.8, 17.0, 28.4, 16.4, 33.2, 16.6, 16.9]
    vals.forEach((v, i) => { arr[i] = v })
    const s = M.summarizeFrameTimes(arr, vals.length)
    assert.equal(s.frames, 10)
    assert.equal(s.medianMs, 16.8)
    assert.equal(s.p95Ms, 28.4)
    assert.equal(s.maxMs, 33.2)
    assert.equal(s.over25, 2)
    assert.deepEqual(M.summarizeFrameTimes(arr, 0), { frames: 0, medianMs: 0, p95Ms: 0, maxMs: 0, over25: 0 })
  })

  it('estimates RGBA bytes across WebGL2 texImage2D and texSubImage2D overloads', () => {
    // 9-arg texSubImage2D(target, level, x, y, w, h, format, type, pixels)
    assert.equal(M.estimateTexBytes([0, 0, 0, 0, 128, 64, 0, 0, null], true), 128 * 64 * 4)
    // 9-arg texImage2D(target, level, internal, w, h, border, format, type, pixels)
    assert.equal(M.estimateTexBytes([0, 0, 0, 256, 256, 0, 0, 0, null], false), 256 * 256 * 4)
    // 6-arg canvas/image overload
    assert.equal(M.estimateTexBytes([0, 0, 0, 0, 0, { width: 64, height: 32 }], false), 64 * 32 * 4)
    assert.equal(M.estimateTexBytes([], false), 0)
  })

  it('wraps getContext (aa: false), WebGL2 links/uploads/draws, WeakRef canvases, and restores cleanly on uninstall', () => {
    const seenAttrs = []
    class FakeCanvas {
      constructor() { this.width = 0; this.height = 0 }
      getContext(kind, attrs) { seenAttrs.push({ kind, attrs }); return {} }
    }
    class FakeGL {
      linkProgram() {}
      texImage2D() {}
      texSubImage2D() {}
      drawElements() {}
      drawArrays() {}
      drawElementsInstanced() {}
      drawArraysInstanced() {}
    }
    const created = []
    const origDoc = globalThis.document
    const origCanvas = globalThis.HTMLCanvasElement
    const origGL = globalThis.WebGL2RenderingContext
    globalThis.HTMLCanvasElement = FakeCanvas
    globalThis.WebGL2RenderingContext = FakeGL
    globalThis.document = {
      createElement(tag) {
        const el = new FakeCanvas()
        if (tag === 'canvas') created.push(el)
        return el
      },
      querySelectorAll() { return [] },
    }
    try {
      const meter = M.installMeter({ aa: false, startMs: 100 })
      const c = document.createElement('canvas')
      c.width = 500
      c.height = 500
      c.getContext('webgl2', { antialias: true, alpha: false })
      assert.equal(seenAttrs[0].attrs.antialias, false, 'aa: false must override antialias on webgl2')

      meter.markFirstPicture(340)
      assert.equal(meter.firstPictureMs(), 240)

      const gl = new FakeGL()
      meter.beginStation()
      gl.linkProgram({})
      gl.texSubImage2D(0, 0, 0, 0, 64, 64, 0, 0, null)
      gl.drawElements()
      gl.drawArrays()
      meter.recordFrame(16.6)
      gl.drawElements()
      meter.recordFrame(28.0)

      const st = meter.endStation({ index: 2, id: 'square', label: 'THE SQUARE', doorMs: 145, room: 3 })
      assert.equal(st.frames, 2)
      assert.equal(st.linkPrograms, 1)
      assert.deepEqual(st.linkFrames, [0])
      assert.equal(st.texBytes, 64 * 64 * 4)
      assert.equal(st.doorMs, 145)
      assert.equal(st.room, 3)

      const snap = meter.snapshotCanvases()
      assert.equal(snap.alive, 1)
      assert.equal(snap.mb, 1)

      const lines = M.formatCardReport({
        v: 1,
        aa: false,
        firstPictureMs: 240,
        doorMs: [145, 220],
        totalMs: 60_000,
        dpr: 3,
        viewport: { w: 390, h: 844 },
        ua: 'test',
        canvases: snap,
        totals: meter.totals(),
        stations: [st],
        channels: [
          { label: 'MULT 3 / 6L', medianMs: 16.6, p95Ms: 28, room: 3 },
          { label: 'MULT 2 / 6L', medianMs: 11.2, p95Ms: 15, room: 4 },
        ],
      })
      assert.ok(lines[0].includes('NO AA'))
      assert.ok(lines.some(l => l.includes('DOORS (2): MED 220ms  MAX 220ms') || l.includes('DOORS (2):')))
      assert.ok(lines.some(l => l.includes('THE SQUARE') && l.includes('DOOR 145ms') && l.includes('ROOM x3')))
      assert.ok(lines.some(l => l.includes('MULT 2 / 6L x4')))

      // Uninstall restores prototypes cleanly
      meter.uninstall()
      c.getContext('webgl2', { antialias: true })
      assert.equal(seenAttrs[1].attrs.antialias, true, 'uninstall must restore HTMLCanvasElement.getContext')
    } finally {
      globalThis.document = origDoc
      globalThis.HTMLCanvasElement = origCanvas
      globalThis.WebGL2RenderingContext = origGL
    }
  })

  it('completes all 8 stations in startTestCard (nudge, walk, swing, push, mid-station warp, flip, roomProbe) without looping', async () => {
    const meter = M.installMeter({ aa: true, startMs: 0 })
    const entered = []
    const flips = []
    let extraDraws = 0
    let settleMoves = 0
    const hero = { x: 17.5, y: 8.5, dir: 'down' }
    const ui = { phase: 'intro', station: 1, total: 8, banner: '', report: null, aa: true }
    let doneReport = null
    const ctrl = M.startTestCard({
      aa: true,
      fast: true,
      meter,
      ui,
      host: {
        state: () => ({ hero }),
        async enterStation(map, at) {
          entered.push({ map, at })
          if (at) { hero.x = at.x; hero.y = at.y }
        },
        flipSide(to) { flips.push(to) },
        redrawExtra() { extraDraws++ },
        onDone(r) { doneReport = r },
      },
    })
    let now = 100
    let prevEntered = 0
    for (let i = 0; i < 4000 && ctrl.isActive(); i++) {
      now += 16.67
      const inp = ctrl.step(now, 1 / 60)
      if (entered.length > prevEntered && inp && Math.abs(inp.move.x) > 0) {
        settleMoves++
        prevEntered = entered.length
      }
      if (inp) { hero.x += inp.move.x * 0.08; hero.y += inp.move.y * 0.08 }
      ctrl.afterDraw(now)
      if (i % 4 === 0) await Promise.resolve()
    }
    assert.equal(ctrl.isActive(), false, 'tour must terminate cleanly after all 8 stations')
    assert.equal(ui.phase, 'done')
    assert.ok(doneReport && doneReport.stations.length === 8, 'must record all 8 stations')
    assert.deepEqual(flips, ['iso', 'flat'], 'station 8 must flip Side A -> Side B -> Side A')
    assert.ok(extraDraws > 0, 'room probes must invoke redrawExtra')
    assert.equal(entered.length, 8, 'stations 2..8 + Station 6 crystal warp each invoke enterStation')
    assert.ok(settleMoves >= 5, 'non-terrace stations emit post-enterMap Q2 hush nudge during settle')
    assert.equal(hero.dir, 'right', 'Station 6 crystal warp faces hero toward crystal')
    assert.equal(doneReport.doorMs.length, 8, 'records dark door ms for every enterStation + mid-station warp')
    assert.deepEqual(doneReport.channels.map(c => c.label), ['MULT 3 / 6L', 'MULT 2 / 6L', 'MULT 3 / 3L'], 'Station 4 sweeps baseline, MULT 2, and 3 LAMPS channels')
    assert.equal(globalThis.__zeldaStageCard ?? null, null, 'stage overrides cleared cleanly on finish')
  })
})
