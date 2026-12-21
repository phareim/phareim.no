#!/usr/bin/env node
// Visual & functional QA harness for the 3D Paper Theatre ("Papirklipp") view of phareim.no.
// Captures 1280x800 full-window screenshots across Portal Plaza, Arcade, Beach & Pier,
// Coast / Keeper's Hut / Combat, North Horizon Sky, and Live View Switch (paper <-> classic),
// verifying WebGL2 rendering, non-blank canvas output, HUD/pause/cabinet prompts, and 0 console/page errors.
//
// Usage:
//   node scripts/zelda-lab/paper-shots.mjs <baseUrl> <outDir> [--live]
//
// Pass --live for a quick production/beta live check (plaza + arcade + beach + view switch)
// against https://beta.phareim.no without mutating any remote profile/leaderboard state.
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

/** Armed save (blade + bomb bag + disc) so ferryman/wardens allow access to beach & north gate. */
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

let b
let failed = 0
let seenErrors = 0

function check(ok, label, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `: ${detail}` : ''}`)
  return ok
}

async function inspectPage() {
  return b.eval(`(() => {
    const game = document.querySelector('canvas.zelda-canvas')
    if (!game) return null
    const paused = game.classList.contains('zelda-canvas--paused')
    const talking = game.classList.contains('zelda-canvas--talking')
    const corner = document.querySelector('.zelda-corner')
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
    }
  })()`)
}

async function waitReady(ms = 20000) {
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
  // Dismiss any opening arrival dialog if present
  for (let i = 0; s?.talking && i < 6; i++) {
    await b.key('Space')
    await b.sleep(250)
  }
  return inspectPage()
}

try {
  b = await launch({ width: 1280, height: 800, dpr: 1, mobile: false, args: browserArgs })
  // Initial origin hit so localStorage/sessionStorage are accessible
  await b.goto(`${base}/`)
  const glInfo = await b.eval(`(() => {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    if (!gl) return { ok: false }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      ok: true,
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      version: gl.getParameter(gl.VERSION),
    }
  })()`)
  check(!!glInfo?.ok, 'WebGL2 context available', glInfo?.renderer || 'none')

  // 1. Portal Plaza (default view -> paper)
  {
    const s = await loadSpot({ map: 'overworld', entry: 'start' })
    const errs = drainErrors()
    const file = shotPath('01-plaza.png')
    await b.shot(file)
    check(!!s && s.colours >= 24 && s.litRatio > 0.15, '01 Portal Plaza renders richly', `colours=${s?.colours} lit=${s?.litRatio} view=${s?.view ?? '(default)'}`)
    check(errs.length === 0, '01 Portal Plaza zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 2. Inside the Arcade + cabinet prompt check
  {
    const s = await loadSpot({ map: 'arcade', entry: 'door' })
    await b.sleep(400)
    const file = shotPath('02-arcade.png')
    await b.shot(file)
    check(!!s && s.colours >= 20 && s.litRatio > 0.1, '02 Arcade interior renders cleanly', `colours=${s?.colours} lit=${s?.litRatio}`)

    // Walk up into the center island (SwiftShader runs slower than 60fps, so step until prompt opens)
    let afterPrompt = null
    for (let attempt = 0; attempt < 5; attempt++) {
      await b.hold('ArrowUp', 900)
      await b.sleep(200)
      await b.key('Space')
      await b.sleep(350)
      afterPrompt = await inspectPage()
      if (afterPrompt?.talking) break
    }
    const errs = drainErrors()
    check(!!afterPrompt?.talking, '02 Arcade cabinet prompt opens on Space', `talking=${afterPrompt?.talking}`)
    if (afterPrompt?.talking) {
      await b.shot(shotPath('02b-arcade-prompt.png'))
      await b.key('Escape')
      await b.sleep(250)
    }
    check(errs.length === 0, '02 Arcade zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 3. Beach & Pier (scalloped water, wooden pier, bonfire, hippie DJ booths)
  {
    await loadSpot({ map: 'overworld', entry: 'ferry' })
    // Walk north up the pier onto the sand beach beside the bonfire & both hippie DJ booths
    await b.hold('ArrowUp', 2400)
    await b.hold('ArrowRight', 1400)
    await b.sleep(500)
    const s = await inspectPage()
    const errs = drainErrors()
    await b.shot(shotPath('03-beach-pier.png'))
    check(!!s && s.colours >= 24 && s.litRatio > 0.12, '03 Beach & Pier renders richly', `colours=${s?.colours} lit=${s?.litRatio}`)
    check(errs.length === 0, '03 Beach & Pier zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  if (!liveOnly) {
    // 4. Coast / Keeper's Hut / Combat (step clear of Keeper, swing sword + confetti sparks)
    {
      await loadSpot({ map: 'overworld', entry: 'hut' })
      await b.hold('ArrowDown', 1100)
      await b.hold('ArrowRight', 900)
      await b.sleep(250)
      // Trigger sword swing and capture mid-swing frame
      await b.keyDown('Space')
      await b.sleep(90)
      await b.shot(shotPath('04-coast-combat.png'))
      await b.keyUp('Space')
      await b.sleep(300)
      const s = await inspectPage()
      const errs = drainErrors()
      check(!!s && s.colours >= 20 && s.litRatio > 0.12, '04 Coast & Keeper Hut combat renders', `colours=${s?.colours} lit=${s?.litRatio}`)
      check(errs.length === 0, '04 Coast & Keeper Hut zero console/page errors', errs.slice(0, 3).join(' | '))
    }

    // 5. North Horizon Sky (paper-theatre hills, sun on a stick, clouds on threads)
    {
      await loadSpot({ map: 'overworld', entry: 'gate-fell' }, '?daytime=noon')
      await b.sleep(500)
      const s = await inspectPage()
      const errs = drainErrors()
      await b.shot(shotPath('05-horizon-sky.png'))
      check(!!s && s.colours >= 20 && s.litRatio > 0.15, '05 North Horizon paper-theatre sky renders', `colours=${s?.colours} lit=${s?.litRatio}`)
      check(errs.length === 0, '05 North Horizon zero console/page errors', errs.slice(0, 3).join(' | '))
    }
  }

  // 6. Live View Switch (paper -> classic via V / ?view=classic, pause/chart check, switch back)
  {
    await loadSpot({ map: 'overworld', entry: 'start' })
    // Open pause menu & verify
    await b.key('KeyP')
    await b.sleep(350)
    const pausedState = await inspectPage()
    check(!!pausedState?.paused, '06 Pause menu opens in paper view', `paused=${pausedState?.paused}`)
    await b.key('Escape')
    await b.sleep(300)

    // Switch view using V (in play)
    await b.key('KeyV')
    await b.sleep(1200)
    const afterV1 = await inspectPage()
    const v1 = afterV1?.view
    check(!!v1 && v1 !== 'paper', '06 V switches view from paper', `view=${v1}`)

    // Direct ?view=classic comparison shot
    await loadSpot({ map: 'overworld', entry: 'start' }, '?view=classic')
    await b.sleep(500)
    await b.shot(shotPath('06-view-classic.png'))
    const classicState = await inspectPage()
    check(!!classicState && classicState.colours >= 16, '06 ?view=classic renders cleanly', `colours=${classicState?.colours}`)

    // Direct ?view=paper verification
    await loadSpot({ map: 'overworld', entry: 'start' }, '?view=paper')
    await b.sleep(500)
    const paperState = await inspectPage()
    const errs = drainErrors()
    check(!!paperState && paperState.colours >= 24 && paperState.hasChart && paperState.hasPrism,
      '06 ?view=paper HUD/chart/prism active', `colours=${paperState?.colours} chart=${paperState?.hasChart} prism=${paperState?.hasPrism}`)
    check(errs.length === 0, '06 View switch zero console/page errors', errs.slice(0, 3).join(' | '))
  }
} catch (err) {
  failed++
  console.log(`FAIL ${err?.stack || err?.message || err}`)
} finally {
  await b?.close()
}

console.log(failed ? `${failed} check(s) failed` : 'all paper-shots checks passed')
process.exit(failed ? 1 : 0)
