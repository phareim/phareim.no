#!/usr/bin/env node
// Visual & functional QA harness for the 3D Paper Theatre ("Papirklipp") view of phareim.no.
// Captures Desktop (1280x800) AND Mobile Portrait (390x844, dpr 2, touch UI) screenshots
// across Portal Plaza, Arcade (+ cabinet prompt + indoor paper stub), Beach & Pier,
// North Horizon Sky, and top-right corner states across PAPER / CLASSIC / ISOMETRIC views,
// verifying WebGL2 rendering, non-blank canvas output, distinct corner-map rendering per view,
// and 0 console/page errors.
//
// Usage:
//   node scripts/zelda-lab/paper-shots.mjs <baseUrl> <outDir> [--live]
//
// Optional env:
//   PAPER_PREFIX=r3-   prepends a filename prefix to every saved PNG
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { launch } from './cdp.mjs'

const args = process.argv.slice(2)
const liveOnly = args.includes('--live')
const positional = args.filter(a => !a.startsWith('--'))
const [baseUrl, outDir] = positional
if (!baseUrl || !outDir) {
  console.error('usage: node scripts/zelda-lab/paper-shots.mjs <baseUrl> <outDir> [--live]')
  process.exit(2)
}

const base = baseUrl.replace(/\/+$/, '')
const out = resolve(outDir)
const prefix = process.env.PAPER_PREFIX || ''
const shotPath = name => `${out}/${prefix}${name}`
mkdirSync(out, { recursive: true })

// Ensure WebGL2 works cleanly both locally (SwiftShader) and on Colab/Mac GPU rigs.
const browserArgs = ['--enable-webgl', '--ignore-gpu-blocklist']
if (!process.env.CHROME_BIN) {
  process.env.CHROME_BIN = 'chromium-browser'
  browserArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader')
} else if (process.env.PAPER_SWIFTSHADER === '1') {
  browserArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader')
}

/** Armed save (blade + bomb bag + disc + prism) so ferryman/wardens & ?daytime=noon work cleanly. */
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

let failed = 0

function check(ok, label, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `: ${detail}` : ''}`)
  return ok
}

function makeSession(b) {
  let seenErrors = 0

  async function inspectPage() {
    return b.eval(`(() => {
      const game = document.querySelector('canvas.zelda-canvas')
      if (!game) return null
      const paused = game.classList.contains('zelda-canvas--paused')
      const talking = game.classList.contains('zelda-canvas--talking')
      const corner = document.querySelector('.zelda-corner')
      const cornerCanvas = document.querySelector('canvas.zelda-corner-canvas')
      const night = !!corner?.classList.contains('zelda-corner--night')
      const dawn = !!corner?.classList.contains('zelda-corner--dawn')
      const away = !corner || corner.classList.contains('zelda-corner--away')
      const c = document.createElement('canvas')
      c.width = 128; c.height = 80
      const g = c.getContext('2d', { willReadFrequently: true })
      g.imageSmoothingEnabled = false
      if (game.width && game.height) g.drawImage(game, 0, 0, 128, 80)
      const d = g.getImageData(0, 0, 128, 80).data
      const colours = new Set()
      let nonDark = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3]) {
          colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
          if (d[i] + d[i + 1] + d[i + 2] > 60) nonDark++
        }
      }
      let cornerHash = null
      let cornerWarm = 0
      let cornerCyan = 0
      if (cornerCanvas && cornerCanvas.width && cornerCanvas.height) {
        const cc = document.createElement('canvas')
        cc.width = 64; cc.height = 64
        const cg = cc.getContext('2d', { willReadFrequently: true })
        cg.imageSmoothingEnabled = false
        cg.drawImage(cornerCanvas, 0, 0, 64, 64)
        const cd = cg.getImageData(0, 0, 64, 64).data
        let h = 2166136261 >>> 0
        for (let i = 0; i < cd.length; i += 4) {
          const r = cd[i], gr = cd[i + 1], bl = cd[i + 2], a = cd[i + 3]
          h = Math.imul(h ^ ((r >> 3) | ((gr >> 3) << 5) | ((bl >> 3) << 10) | ((a >> 6) << 15)), 16777619) >>> 0
          if (a > 128) {
            if (r > 210 && gr > 195 && bl > 165 && r >= bl + 12) cornerWarm++
            if (bl > 210 && gr > 200 && r < 110) cornerCyan++
          }
        }
        cornerHash = h.toString(16)
      }
      return {
        width: game.width,
        height: game.height,
        paused,
        talking,
        night,
        dawn,
        away,
        view: localStorage.getItem('zelda.view'),
        colours: colours.size,
        litRatio: +(nonDark / (128 * 80)).toFixed(3),
        hasChart: !!document.querySelector('button.zelda-mini'),
        hasPrism: !!document.querySelector('button.zelda-turn'),
        hasDeck: !!document.querySelector('.zelda-deck'),
        cornerHash,
        cornerWarm,
        cornerCyan,
      }
    })()`)
  }

  async function waitReady(ms = 22000) {
    const end = Date.now() + ms
    let s = await inspectPage()
    while (!(s && !s.night && s.colours >= 12) && Date.now() < end) {
      await b.sleep(250)
      s = await inspectPage()
    }
    await b.sleep(900)
    return inspectPage()
  }

  function drainErrors() {
    const errs = b.errors.slice(seenErrors)
    seenErrors = b.errors.length
    return errs
  }

  async function seedSpot(spot, view = null) {
    const saveJson = JSON.stringify({ ...SAVE, savedAt: Date.now() })
    const spotJson = spot ? JSON.stringify(spot) : 'null'
    await b.eval(`(() => {
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem('zeldaSave', ${JSON.stringify(saveJson)})
      localStorage.setItem('zelda.cornerLessons', '7')
      ${view ? `localStorage.setItem('zelda.view', ${JSON.stringify(view)})` : ''}
      const sp = ${spotJson}
      if (sp) sessionStorage.setItem('portal.return', JSON.stringify(sp))
    })()`)
  }

  async function loadSpot(spot, query = '') {
    await seedSpot(spot)
    seenErrors = b.errors.length
    await b.goto(`${base}/${query}`)
    const s = await waitReady()
    for (let i = 0; s?.talking && i < 6; i++) {
      await b.key('Space')
      await b.sleep(250)
    }
    return inspectPage()
  }

  return { inspectPage, waitReady, drainErrors, loadSpot }
}

// ---- 1. DESKTOP (1280x800) ----
let desktop
try {
  desktop = await launch({ width: 1280, height: 800, dpr: 1, mobile: false, args: browserArgs })
  const S = makeSession(desktop)
  await desktop.goto(`${base}/`)

  const glInfo = await desktop.eval(`(() => {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    if (!gl) return { ok: false }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      ok: true,
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    }
  })()`)
  check(!!glInfo?.ok, 'Desktop WebGL2 context available', glInfo?.renderer || 'none')

  // 01. Portal Plaza (default view -> paper, zoomed in + craft-paper corner)
  const plazaPaper = await S.loadSpot({ map: 'overworld', entry: 'start' })
  {
    const errs = S.drainErrors()
    await desktop.shot(shotPath('01-plaza.png'))
    check(!!plazaPaper && plazaPaper.colours >= 24 && plazaPaper.litRatio > 0.15,
      '01 Desktop Portal Plaza (paper)',
      `colours=${plazaPaper?.colours} lit=${plazaPaper?.litRatio} cornerWarm=${plazaPaper?.cornerWarm} cornerCyan=${plazaPaper?.cornerCyan}`)
    check((plazaPaper?.cornerWarm ?? 0) >= 20,
      '01 Paper top-right corner wears warm craft-paper trim',
      `warm=${plazaPaper?.cornerWarm} cyan=${plazaPaper?.cornerCyan}`)
    check(errs.length === 0, '01 Desktop Plaza zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 02. Inside the Arcade (indoor paper stub + cabinet prompt)
  {
    const s = await S.loadSpot({ map: 'arcade', entry: 'door' })
    await desktop.sleep(400)
    await desktop.shot(shotPath('02-arcade.png'))
    check(!!s && s.colours >= 20 && s.litRatio > 0.1,
      '02 Desktop Arcade (paper + indoor stub)',
      `colours=${s?.colours} lit=${s?.litRatio} cornerWarm=${s?.cornerWarm}`)

    let afterPrompt = null
    for (let attempt = 0; attempt < 5; attempt++) {
      await desktop.hold('ArrowUp', 900)
      await desktop.sleep(200)
      await desktop.key('Space')
      await desktop.sleep(350)
      afterPrompt = await S.inspectPage()
      if (afterPrompt?.talking) break
    }
    const errs = S.drainErrors()
    check(!!afterPrompt?.talking, '02 Arcade cabinet prompt opens on Space', `talking=${afterPrompt?.talking}`)
    if (afterPrompt?.talking) {
      await desktop.shot(shotPath('02b-arcade-prompt.png'))
      await desktop.key('Escape')
      await desktop.sleep(250)
    }
    check(errs.length === 0, '02 Arcade zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 03. Beach & Pier
  {
    await S.loadSpot({ map: 'overworld', entry: 'ferry' })
    await desktop.hold('ArrowUp', 2400)
    await desktop.hold('ArrowRight', 1400)
    await desktop.sleep(500)
    const s = await S.inspectPage()
    const errs = S.drainErrors()
    await desktop.shot(shotPath('03-beach-pier.png'))
    check(!!s && s.colours >= 24 && s.litRatio > 0.12, '03 Desktop Beach & Pier', `colours=${s?.colours} lit=${s?.litRatio}`)
    check(errs.length === 0, '03 Beach & Pier zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  if (!liveOnly) {
    // 05. North Horizon Sky (with closer zoom!)
    {
      await S.loadSpot({ map: 'overworld', entry: 'gate-fell' }, '?daytime=noon')
      await desktop.sleep(500)
      const s = await S.inspectPage()
      const errs = S.drainErrors()
      await desktop.shot(shotPath('05-horizon-sky.png'))
      check(!!s && s.colours >= 20 && s.litRatio > 0.15, '05 Desktop North Horizon paper-theatre sky', `colours=${s?.colours} lit=${s?.litRatio}`)
      check(errs.length === 0, '05 North Horizon zero console/page errors', errs.slice(0, 3).join(' | '))
    }
  }

  // 06 & 07. Corner & View States: CLASSIC square vs ISOMETRIC diamond vs PAPER folded trapezoid + live V switch
  {
    const classicState = await S.loadSpot({ map: 'overworld', entry: 'start' }, '?view=classic')
    await desktop.sleep(500)
    await desktop.shot(shotPath('06-view-classic.png'))
    check(!!classicState && classicState.colours >= 16,
      '06 Desktop ?view=classic',
      `colours=${classicState?.colours} cornerHash=${classicState?.cornerHash} cyan=${classicState?.cornerCyan}`)

    const isoState = await S.loadSpot({ map: 'overworld', entry: 'start' }, '?view=iso')
    // Wait for iso view's async art packs & turn transition to settle (`px16` dress active)
    for (let i = 0; i < 20; i++) {
      const settled = await desktop.eval(`!!document.querySelector('canvas.zelda-canvas.px16')`)
      if (settled) break
      await desktop.sleep(300)
    }
    await desktop.sleep(900)
    const isoSettled = await S.inspectPage()
    await desktop.shot(shotPath('07-view-iso.png'))
    check(!!isoSettled && isoSettled.colours >= 16,
      '07 Desktop ?view=iso',
      `colours=${isoSettled?.colours} cornerHash=${isoSettled?.cornerHash} cyan=${isoSettled?.cornerCyan}`)

    check(
      plazaPaper?.cornerHash && classicState?.cornerHash && isoSettled?.cornerHash &&
      plazaPaper.cornerHash !== classicState.cornerHash &&
      plazaPaper.cornerHash !== isoSettled.cornerHash &&
      classicState.cornerHash !== isoSettled.cornerHash,
      'Corner minimap renders 3 distinct expressions (paper vs classic vs iso)',
      `paper=${plazaPaper?.cornerHash} classic=${classicState?.cornerHash} iso=${isoSettled?.cornerHash}`,
    )

    // Verify pause menu + live V switch round-trip without errors
    const paperAgain = await S.loadSpot({ map: 'overworld', entry: 'start' }, '?view=paper')
    await desktop.key('KeyP')
    await desktop.sleep(350)
    const pausedState = await S.inspectPage()
    check(!!pausedState?.paused, 'Desktop pause menu opens in paper view', `paused=${pausedState?.paused}`)
    await desktop.key('Escape')
    await desktop.sleep(300)
    await desktop.key('KeyV')
    await desktop.sleep(1400)
    const afterV = await S.inspectPage()
    const errs = S.drainErrors()
    check(!!afterV?.view && afterV.view !== 'paper', 'Desktop V switches view from paper', `view=${afterV?.view}`)
    check(!!paperAgain?.hasChart && !!paperAgain?.hasPrism, 'Desktop HUD/chart/prism active', `chart=${paperAgain?.hasChart} prism=${paperAgain?.hasPrism}`)
    check(errs.length === 0, 'Desktop view switch zero console/page errors', errs.slice(0, 3).join(' | '))
  }
} catch (err) {
  failed++
  console.log(`FAIL desktop: ${err?.stack || err?.message || err}`)
} finally {
  await desktop?.close()
}

// ---- 2. MOBILE PORTRAIT (390x844, dpr 2, touch UI) ----
let mobile
try {
  mobile = await launch({ width: 390, height: 844, dpr: 2, mobile: true, args: browserArgs })
  const M = makeSession(mobile)
  await mobile.goto(`${base}/`)

  // 08. Mobile Portal Plaza (paper — closer zoom + craft-paper trapezoid corner)
  const mPlaza = await M.loadSpot({ map: 'overworld', entry: 'start' })
  {
    const errs = M.drainErrors()
    await mobile.shot(shotPath('08-mobile-plaza.png'))
    check(!!mPlaza && mPlaza.colours >= 24 && mPlaza.litRatio > 0.15,
      '08 Mobile Portrait Portal Plaza (paper)',
      `colours=${mPlaza?.colours} lit=${mPlaza?.litRatio} cornerWarm=${mPlaza?.cornerWarm}`)
    check((mPlaza?.cornerWarm ?? 0) >= 15,
      '08 Mobile paper corner wears warm craft-paper trim',
      `warm=${mPlaza?.cornerWarm} cyan=${mPlaza?.cornerCyan}`)
    check(errs.length === 0, '08 Mobile Plaza zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 09. Mobile Arcade (paper — zoomed-in room + indoor paper stub)
  {
    const s = await M.loadSpot({ map: 'arcade', entry: 'door' })
    await mobile.sleep(400)
    const errs = M.drainErrors()
    await mobile.shot(shotPath('09-mobile-arcade.png'))
    check(!!s && s.colours >= 20 && s.litRatio > 0.1,
      '09 Mobile Portrait Arcade (paper + indoor stub)',
      `colours=${s?.colours} lit=${s?.litRatio} cornerWarm=${s?.cornerWarm}`)
    check(errs.length === 0, '09 Mobile Arcade zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  if (!liveOnly) {
    // 10. Mobile Classic comparison (for side-by-side zoom + corner comparison)
    const mClassic = await M.loadSpot({ map: 'overworld', entry: 'start' }, '?view=classic')
    await mobile.sleep(400)
    const errs = M.drainErrors()
    await mobile.shot(shotPath('10-mobile-classic.png'))
    check(!!mClassic && mClassic.colours >= 16,
      '10 Mobile Portrait ?view=classic comparison',
      `colours=${mClassic?.colours} cornerHash=${mClassic?.cornerHash}`)
    check(
      mPlaza?.cornerHash && mClassic?.cornerHash && mPlaza.cornerHash !== mClassic.cornerHash,
      '10 Mobile paper corner differs from classic corner',
      `paper=${mPlaza?.cornerHash} classic=${mClassic?.cornerHash}`,
    )
    check(errs.length === 0, '10 Mobile Classic zero console/page errors', errs.slice(0, 3).join(' | '))
  }
} catch (err) {
  failed++
  console.log(`FAIL mobile: ${err?.stack || err?.message || err}`)
} finally {
  await mobile?.close()
}

console.log(failed ? `${failed} check(s) failed` : 'all paper-shots checks passed')
process.exit(failed ? 1 : 0)
