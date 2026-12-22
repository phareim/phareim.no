#!/usr/bin/env node
// Rigorous BEFORE / AFTER performance benchmark for phareim.no's 3D Paper Theatre view.
// Injects zero-overhead-path instrumentation via CDP `Page.addScriptToEvaluateOnNewDocument`
// to measure RAF callback cost, frame pacing, 2D `getImageData` readbacks, WebGL2 texture uploads,
// mid-play `compileShader` stalls, WebGL draw calls & triangles, and JS heap delta across 4 scenarios:
//   S1: Desktop (1280x800) Portal Plaza idle (paper)
//   S2: Desktop (1280x800) Portal Plaza walking E/W + sword swings (paper)
//   S3: Desktop (1280x800) Arcade interior (15 cabinets + NPCs, paper)
//   S4: Mobile Portrait (390x844, dpr 3, touch) Portal Plaza walk + the cassette turned three times
//
// Usage:
//   node scripts/zelda-lab/perf-bench.mjs <baseUrl> [jsonOutPath]
import { writeFileSync } from 'node:fs'
import { launch } from './cdp.mjs'

const [baseUrl, jsonOut] = process.argv.slice(2)
if (!baseUrl) {
  console.error('usage: node scripts/zelda-lab/perf-bench.mjs <baseUrl> [jsonOutPath]')
  process.exit(2)
}

const base = baseUrl.replace(/\/+$/, '')
const browserArgs = ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-precise-memory-info']
if (!process.env.CHROME_BIN) {
  process.env.CHROME_BIN = 'chromium-browser'
  browserArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader')
} else if (process.env.PAPER_SWIFTSHADER === '1') {
  browserArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader')
}

const SAVE = {
  v: 2,
  map: 'overworld',
  entry: 'start',
  hp: 6,
  maxHp: 8,
  inv: {
    sword: true, bombBag: true, bombs: 4, disc: true, bits: 24,
    keys: 0, bigKey: false, pieces: 1, selected: 'disc',
    prism: true, hook: false, arc: false, bigBag: false, shrooms: 0, keyrings: {},
  },
  flags: ['item:sword', 'item:disc', 'item:bombBag', 'item:prism', 'intro'],
  rng: 7,
  elapsed: 900,
}

/** Instrumentation injected before any page script executes. */
const HOOK_SOURCE = `(() => {
  if (window.__perfHooked) return
  window.__perfHooked = true
  const P = {
    active: false,
    t0: 0,
    lastRaf: 0,
    frames: 0,
    cbMs: [],
    frameMs: [],
    getImageDataCalls: 0,
    getImageDataPixels: 0,
    texUploadCalls: 0,
    texUploadBytes: 0,
    compileShaderCalls: 0,
    drawCalls: 0,
    triangles: 0,
    heapStart: 0,
    heapEnd: 0,
    reset() {
      this.active = true
      this.t0 = performance.now()
      this.lastRaf = 0
      this.frames = 0
      this.cbMs = []
      this.frameMs = []
      this.getImageDataCalls = 0
      this.getImageDataPixels = 0
      this.texUploadCalls = 0
      this.texUploadBytes = 0
      this.compileShaderCalls = 0
      this.drawCalls = 0
      this.triangles = 0
      this.heapStart = performance.memory ? performance.memory.usedJSHeapSize : 0
      this.heapEnd = this.heapStart
    },
    snapshot() {
      const elapsedMs = Math.max(1, performance.now() - this.t0)
      this.heapEnd = performance.memory ? performance.memory.usedJSHeapSize : 0
      const stats = arr => {
        if (!arr.length) return { avg: 0, p95: 0, max: 0 }
        const s = arr.slice().sort((a, b) => a - b)
        const sum = s.reduce((a, b) => a + b, 0)
        return {
          avg: +(sum / s.length).toFixed(2),
          p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(2),
          max: +s[s.length - 1].toFixed(2),
        }
      }
      const sec = elapsedMs / 1000
      const f = Math.max(1, this.frames)
      return {
        frames: this.frames,
        elapsedSec: +sec.toFixed(2),
        cb: stats(this.cbMs),
        frame: stats(this.frameMs),
        getImageDataTotal: this.getImageDataCalls,
        getImageDataPerFrame: +(this.getImageDataCalls / f).toFixed(2),
        getImageDataPerSec: +(this.getImageDataCalls / sec).toFixed(1),
        readbackMPixPerSec: +(this.getImageDataPixels / 1e6 / sec).toFixed(2),
        readbackMPixPerFrame: +(this.getImageDataPixels / 1e6 / f).toFixed(3),
        texUploadsTotal: this.texUploadCalls,
        texUploadsPerFrame: +(this.texUploadCalls / f).toFixed(2),
        texUploadsPerSec: +(this.texUploadCalls / sec).toFixed(1),
        uploadedMBPerSec: +(this.texUploadBytes / (1024 * 1024) / sec).toFixed(2),
        uploadedKBPerFrame: +(this.texUploadBytes / 1024 / f).toFixed(1),
        compileShaderCalls: this.compileShaderCalls,
        drawCallsPerFrame: +(this.drawCalls / f).toFixed(1),
        trisPerFrame: Math.round(this.triangles / f),
        heapStartMB: +(this.heapStart / (1024 * 1024)).toFixed(1),
        heapEndMB: +(this.heapEnd / (1024 * 1024)).toFixed(1),
        heapDeltaMB: +((this.heapEnd - this.heapStart) / (1024 * 1024)).toFixed(2),
      }
    },
  }
  window.__perf = P

  // 1. 2D Canvas getImageData hook
  const origGID = CanvasRenderingContext2D.prototype.getImageData
  CanvasRenderingContext2D.prototype.getImageData = function (sx, sy, sw, sh, settings) {
    if (P.active) {
      P.getImageDataCalls++
      P.getImageDataPixels += Math.max(0, (sw | 0) * (sh | 0))
    }
    return origGID.apply(this, arguments)
  }

  // 2. WebGL2 hooks (texImage2D, texSubImage2D, compileShader, draw* calls)
  function estTexBytes(args) {
    // 9+ args: (target, level, internalformat, width, height, border, format, type, src)
    // 6 args: (target, level, internalformat, format, type, source)
    if (args.length >= 9 && typeof args[3] === 'number' && typeof args[4] === 'number') {
      return args[3] * args[4] * 4
    }
    const last = args[args.length - 1]
    if (last && typeof last === 'object') {
      if (typeof last.byteLength === 'number') return last.byteLength
      const w = last.videoWidth || last.naturalWidth || last.width || 0
      const h = last.videoHeight || last.naturalHeight || last.height || 0
      return w * h * 4
    }
    return 0
  }
  function estSubBytes(args) {
    if (args.length >= 9 && typeof args[4] === 'number' && typeof args[5] === 'number') {
      return args[4] * args[5] * 4
    }
    const last = args[args.length - 1]
    if (last && typeof last === 'object') {
      const w = last.videoWidth || last.naturalWidth || last.width || 0
      const h = last.videoHeight || last.naturalHeight || last.height || 0
      return w * h * 4
    }
    return 0
  }
  function countTris(mode, count, instances = 1) {
    // TRIANGLES=4, TRIANGLE_STRIP=5, TRIANGLE_FAN=6
    if (mode === 4) return Math.floor(count / 3) * instances
    if (mode === 5 || mode === 6) return Math.max(0, count - 2) * instances
    return 0
  }
  function patchGL(Proto) {
    if (!Proto || Proto.__perfPatched) return
    Proto.__perfPatched = true
    const oTex = Proto.texImage2D
    Proto.texImage2D = function () {
      if (P.active) { P.texUploadCalls++; P.texUploadBytes += estTexBytes(arguments) }
      return oTex.apply(this, arguments)
    }
    const oSub = Proto.texSubImage2D
    Proto.texSubImage2D = function () {
      if (P.active) { P.texUploadCalls++; P.texUploadBytes += estSubBytes(arguments) }
      return oSub.apply(this, arguments)
    }
    const oComp = Proto.compileShader
    Proto.compileShader = function () {
      if (P.active) P.compileShaderCalls++
      return oComp.apply(this, arguments)
    }
    const oDE = Proto.drawElements
    Proto.drawElements = function (mode, count) {
      if (P.active) { P.drawCalls++; P.triangles += countTris(mode, count, 1) }
      return oDE.apply(this, arguments)
    }
    const oDA = Proto.drawArrays
    Proto.drawArrays = function (mode, first, count) {
      if (P.active) { P.drawCalls++; P.triangles += countTris(mode, count, 1) }
      return oDA.apply(this, arguments)
    }
    if (Proto.drawElementsInstanced) {
      const oDEI = Proto.drawElementsInstanced
      Proto.drawElementsInstanced = function (mode, count, type, offset, primcount) {
        if (P.active) { P.drawCalls++; P.triangles += countTris(mode, count, primcount || 1) }
        return oDEI.apply(this, arguments)
      }
    }
    if (Proto.drawArraysInstanced) {
      const oDAI = Proto.drawArraysInstanced
      Proto.drawArraysInstanced = function (mode, first, count, primcount) {
        if (P.active) { P.drawCalls++; P.triangles += countTris(mode, count, primcount || 1) }
        return oDAI.apply(this, arguments)
      }
    }
  }
  if (typeof WebGL2RenderingContext !== 'undefined') patchGL(WebGL2RenderingContext.prototype)
  if (typeof WebGLRenderingContext !== 'undefined') patchGL(WebGLRenderingContext.prototype)

  // 3. RAF frame timing hook (measures top-level animation frame duration)
  const origRAF = window.requestAnimationFrame.bind(window)
  let depth = 0
  window.requestAnimationFrame = function (cb) {
    return origRAF(function (ts) {
      if (!P.active || depth > 0) return cb(ts)
      depth++
      const start = performance.now()
      try {
        return cb(ts)
      } finally {
        const dur = performance.now() - start
        depth--
        if (P.active) {
          P.frames++
          P.cbMs.push(dur)
          if (P.lastRaf > 0) P.frameMs.push(start - P.lastRaf)
          P.lastRaf = start
        }
      }
    })
  }
})()`

async function prepSession(b) {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK_SOURCE })
  await b.goto(`${base}/`)
}

async function loadSpot(b, spot, query = '') {
  const saveJson = JSON.stringify({ ...SAVE, savedAt: Date.now() })
  await b.eval(`(() => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem('zeldaSave', ${JSON.stringify(saveJson)})
    localStorage.setItem('zelda.cornerLessons', '7')
    sessionStorage.setItem('portal.return', ${JSON.stringify(JSON.stringify(spot))})
  })()`)
  await b.goto(`${base}/${query}`)
  // Wait for dawn + warmup frames
  const end = Date.now() + 20_000
  while (Date.now() < end) {
    const ready = await b.eval(`(() => {
      const c = document.querySelector('canvas.zelda-canvas')
      const corner = document.querySelector('.zelda-corner')
      return !!(c && c.width > 0 && corner && !corner.classList.contains('zelda-corner--night'))
    })()`)
    if (ready) break
    await b.sleep(200)
  }
  await b.sleep(1500)
}

async function runWindow(b, driver, minFrames = 45, maxMs = 9000) {
  const errStart = b.errors.length
  await b.eval('window.__perf.reset()')
  const t0 = Date.now()
  if (driver) await driver()
  while (Date.now() - t0 < maxMs) {
    const f = await b.eval('window.__perf.frames')
    if (f >= minFrames && Date.now() - t0 >= 4000) break
    await b.sleep(200)
  }
  const snap = await b.eval('window.__perf.snapshot()')
  snap.errors = b.errors.length - errStart
  return snap
}

const results = {}

// Desktop scenarios: S1, S2, S3
let desktop
try {
  desktop = await launch({ width: 1280, height: 800, dpr: 1, mobile: false, args: browserArgs })
  await prepSession(desktop)

  // S1: Desktop Portal Plaza idle (paper)
  await loadSpot(desktop, { map: 'overworld', entry: 'start' })
  results.S1_plaza_idle = await runWindow(desktop, null, 60, 8000)

  // S2: Desktop Portal Plaza walk E/W past lamps & fountain + sword swings (paper)
  await loadSpot(desktop, { map: 'overworld', entry: 'start' })
  results.S2_plaza_walk = await runWindow(desktop, async () => {
    await desktop.hold('ArrowDown', 900)
    await desktop.key('Space', 90)
    await desktop.hold('ArrowRight', 1500)
    await desktop.key('Space', 90)
    await desktop.hold('ArrowLeft', 2200)
    await desktop.key('Space', 90)
    await desktop.hold('ArrowRight', 1200)
  }, 50, 9500)

  // S3: Desktop Arcade interior (15 glowing cabinets + NPCs, paper)
  await loadSpot(desktop, { map: 'arcade', entry: 'door' })
  results.S3_arcade = await runWindow(desktop, async () => {
    await desktop.hold('ArrowUp', 800)
    await desktop.hold('ArrowRight', 900)
    await desktop.hold('ArrowLeft', 1400)
  }, 50, 8500)
} finally {
  await desktop?.close()
}

// Mobile scenario: S4 (390x844 @3x, touch UI, walk + the cassette turned three times)
let mobile
try {
  mobile = await launch({ width: 390, height: 844, dpr: 3, mobile: true, args: browserArgs })
  await prepSession(mobile)
  await loadSpot(mobile, { map: 'overworld', entry: 'start' })
  results.S4_mobile_walk_switch = await runWindow(mobile, async () => {
    await mobile.hold('ArrowDown', 900)
    await mobile.hold('ArrowRight', 1000)
    await mobile.key('KeyV')
    await mobile.sleep(1600)
    await mobile.key('KeyV')
    await mobile.sleep(1600)
    await mobile.key('KeyV')
    await mobile.sleep(1600)
  }, 30, 10000)
} finally {
  await mobile?.close()
}

console.log('\n=== PERF BENCHMARK RESULTS ===')
console.log('| Scenario | Frames | Avg CB ms | P95 CB ms | Max CB ms | getImageData/f (/s) | Readback MPix/s | texUpload/f (MB/s) | compileShader | Draws/f | Tris/f | Heap Δ MB | Errs |')
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const [name, r] of Object.entries(results)) {
  console.log(
    `| ${name} | ${r.frames} | ${r.cb.avg} | ${r.cb.p95} | ${r.cb.max} | ${r.getImageDataPerFrame} (${r.getImageDataPerSec}) | ${r.readbackMPixPerSec} | ${r.texUploadsPerFrame} (${r.uploadedMBPerSec}) | ${r.compileShaderCalls} | ${r.drawCallsPerFrame} | ${r.trisPerFrame} | ${r.heapDeltaMB} | ${r.errors} |`,
  )
}
if (jsonOut) {
  writeFileSync(jsonOut, JSON.stringify(results, null, 2))
  console.log(`\nSaved JSON to ${jsonOut}`)
}
