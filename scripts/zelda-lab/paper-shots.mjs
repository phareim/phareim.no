#!/usr/bin/env node
// Visual & functional QA harness for phareim.no's Paper Theatre 3D view,
// mobile 8-bit classic zoom, and compact LookPill style switcher.
// Captures Desktop (1280x800) AND Mobile Portrait (390x844 @2x and @3x, touch UI)
// screenshots verifying WebGL2 rendering, distinct corner-map expressions,
// collapsed & expanded LookPill interactions, mobile 8-bit zoom, and 0 console/page errors.
//
// Usage:
//   node scripts/zelda-lab/paper-shots.mjs <baseUrl> <outDir> [--live]
//
// Optional env:
//   PAPER_PREFIX=r5-   prepends a filename prefix to every saved PNG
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

const browserArgs = ['--enable-webgl', '--ignore-gpu-blocklist']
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
      const away = !corner || corner.classList.contains('zelda-corner--away')
      const look = document.querySelector('.zelda-look')
      const pill = document.querySelector('button.zelda-look-pill')
      const chips = [...document.querySelectorAll('button.zelda-look-chip')]
      const pillRect = pill ? pill.getBoundingClientRect() : null
      const barRect = document.querySelector('.zelda-look-bar')?.getBoundingClientRect() ?? null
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
        away,
        view: localStorage.getItem('zelda.view'),
        colours: colours.size,
        litRatio: +(nonDark / (128 * 80)).toFixed(3),
        hasChart: !!document.querySelector('button.zelda-mini'),
        hasPrism: !!document.querySelector('button.zelda-turn'),
        cornerHash,
        cornerWarm,
        cornerCyan,
        lookOpen: !!look?.classList.contains('zelda-look--open'),
        lookHidden: !!look?.classList.contains('zelda-look--hidden'),
        pillText: pill?.textContent?.trim() ?? null,
        pillSize: pillRect ? { w: Math.round(pillRect.width), h: Math.round(pillRect.height) } : null,
        barSize: barRect ? { w: Math.round(barRect.width), h: Math.round(barRect.height) } : null,
        chips: chips.map(ch => ({ text: ch.textContent?.trim(), active: ch.getAttribute('aria-pressed') === 'true' })),
      }
    })()`)
  }

  async function clickCenter(selector, touch = false) {
    const pt = await b.eval(`(() => {
      const e = document.querySelector(${JSON.stringify(selector)})
      if (!e) return null
      const r = e.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    })()`)
    if (!pt) return false
    if (touch) {
      await b.tap(pt.x, pt.y)
    } else {
      await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 })
      await b.sleep(50)
      await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 })
    }
    return true
  }

  async function waitReady(ms = 22000) {
    const end = Date.now() + ms
    let s = await inspectPage()
    while (!(s && !s.night && s.colours >= 12) && Date.now() < end) {
      await b.sleep(250)
      s = await inspectPage()
    }
    // Let initial arrival tag settle so collapsed LookPill is cleanly visible
    await b.sleep(1900)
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

  return { inspectPage, clickCenter, waitReady, drainErrors, loadSpot }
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
    return { ok: true, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) }
  })()`)
  check(!!glInfo?.ok, 'Desktop WebGL2 context available', glInfo?.renderer || 'none')

  // 01. Desktop Portal Plaza (collapsed LookPill under minimap)
  const plazaPaper = await S.loadSpot({ map: 'overworld', entry: 'start' })
  {
    const errs = S.drainErrors()
    await desktop.shot(shotPath('01-plaza.png'))
    check(!!plazaPaper && plazaPaper.colours >= 24 && plazaPaper.litRatio > 0.15,
      '01 Desktop Portal Plaza (paper)',
      `colours=${plazaPaper?.colours} pill=${plazaPaper?.pillText} size=${JSON.stringify(plazaPaper?.pillSize)}`)
    check(plazaPaper?.pillText === 'PAPER' && !plazaPaper?.lookOpen && !plazaPaper?.lookHidden,
      '01 Desktop collapsed LookPill visible under minimap',
      `text=${plazaPaper?.pillText} open=${plazaPaper?.lookOpen} hidden=${plazaPaper?.lookHidden}`)
    check(errs.length === 0, '01 Desktop Plaza zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 01b. Desktop Expanded LookPill -> switch directly to 8-BIT
  {
    await desktop.sleep(400)
    const clicked = await S.clickCenter('button.zelda-look-pill', false)
    await desktop.sleep(150)
    const opened = await S.inspectPage()
    await desktop.shot(shotPath('01b-lookpill-open.png'))
    check(clicked && !!opened?.lookOpen && opened.chips.length === 3,
      '01b Desktop LookPill expands to 3-chip bar',
      `chips=${opened?.chips.map(c => (c.active ? '*' : '') + c.text).join('|')} bar=${JSON.stringify(opened?.barSize)}`)
    check(opened?.chips.find(c => c.active)?.text === 'PAPER',
      '01b Desktop opening LookPill keeps PAPER active (no accidental click-through)',
      `active=${opened?.chips.find(c => c.active)?.text}`)
    check(!!opened?.barSize && opened.barSize.h <= 44 && opened.barSize.w > opened.barSize.h * 2,
      '01b Desktop expanded LookPill is a single horizontal row',
      `bar=${JSON.stringify(opened?.barSize)}`)

    // Ensure fresh 2.4s auto-tuck window after screenshot, then click 8-BIT chip
    if ((await S.inspectPage())?.lookOpen) {
      await S.clickCenter('button.zelda-look-chip--active', false)
      await desktop.sleep(150)
    }
    await S.clickCenter('button.zelda-look-pill', false)
    await desktop.sleep(150)
    await S.clickCenter('button.zelda-look-chip:first-child', false)
    await desktop.sleep(1100)
    const afterChip = await S.inspectPage()
    const errs = S.drainErrors()
    check(afterChip?.view === 'classic', '01b Desktop LookPill 8-BIT chip switches to classic', `view=${afterChip?.view}`)
    check(errs.length === 0, '01b Desktop LookPill zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 02. Desktop Arcade (collapsed LookPill under indoor craft-paper stub + cabinet prompt)
  {
    const s = await S.loadSpot({ map: 'arcade', entry: 'door' })
    await desktop.shot(shotPath('02-arcade.png'))
    check(!!s && s.colours >= 20 && s.pillText === 'PAPER' && !s.lookHidden,
      '02 Desktop Arcade (paper + indoor stub + LookPill)',
      `colours=${s?.colours} pill=${s?.pillText} warm=${s?.cornerWarm}`)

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
      await desktop.key('Escape')
      await desktop.sleep(250)
    }
    check(errs.length === 0, '02 Arcade zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 06 & 07. Desktop classic & iso corner comparisons
  {
    const classicState = await S.loadSpot({ map: 'overworld', entry: 'start' }, '?view=classic')
    await desktop.shot(shotPath('06-view-classic.png'))
    check(classicState?.pillText === '8-BIT', '06 Desktop ?view=classic LookPill shows 8-BIT', `pill=${classicState?.pillText}`)

    await S.loadSpot({ map: 'overworld', entry: 'start' }, '?view=iso')
    for (let i = 0; i < 20; i++) {
      if (await desktop.eval(`!!document.querySelector('canvas.zelda-canvas.px16')`)) break
      await desktop.sleep(300)
    }
    await desktop.sleep(900)
    const isoState = await S.inspectPage()
    const errs = S.drainErrors()
    await desktop.shot(shotPath('07-view-iso.png'))
    check(isoState?.pillText === '16-BIT', '07 Desktop ?view=iso LookPill shows 16-BIT', `pill=${isoState?.pillText}`)
    check(errs.length === 0, '06/07 Desktop view comparisons zero errors', errs.slice(0, 3).join(' | '))
  }
} catch (err) {
  failed++
  console.log(`FAIL desktop: ${err?.stack || err?.message || err}`)
} finally {
  await desktop?.close()
}

// ---- 2. MOBILE PORTRAIT 390x844 @2x (Touch UI) ----
let mobile
try {
  mobile = await launch({ width: 390, height: 844, dpr: 2, mobile: true, args: browserArgs })
  const M = makeSession(mobile)
  await mobile.goto(`${base}/`)

  // 08. Mobile Portrait Portal Plaza (paper + collapsed LookPill)
  const mPlaza = await M.loadSpot({ map: 'overworld', entry: 'start' })
  {
    const errs = M.drainErrors()
    await mobile.shot(shotPath('08-mobile-plaza.png'))
    check(!!mPlaza && mPlaza.colours >= 24 && mPlaza.pillText === 'PAPER' && !mPlaza.lookHidden,
      '08 Mobile Portrait Plaza (paper + collapsed LookPill)',
      `colours=${mPlaza?.colours} pill=${mPlaza?.pillText} size=${JSON.stringify(mPlaza?.pillSize)}`)
    check(errs.length === 0, '08 Mobile Plaza zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 08b. Mobile Portrait Expanded LookPill -> tap 8-BIT chip
  {
    await mobile.sleep(600)
    const tapped = await M.clickCenter('button.zelda-look-pill', true)
    await mobile.sleep(150)
    const opened = await M.inspectPage()
    await mobile.shot(shotPath('08b-mobile-lookpill-open.png'))
    check(tapped && !!opened?.lookOpen && opened.chips.length === 3,
      '08b Mobile LookPill expands on tap to 3-chip bar',
      `chips=${opened?.chips.map(c => (c.active ? '*' : '') + c.text).join('|')} bar=${JSON.stringify(opened?.barSize)}`)
    check(opened?.chips.find(c => c.active)?.text === 'PAPER',
      '08b Mobile opening tap keeps PAPER active (no ghost click-through)',
      `active=${opened?.chips.find(c => c.active)?.text}`)
    check(!!opened?.barSize && opened.barSize.h <= 44 && opened.barSize.w > opened.barSize.h * 2,
      '08b Mobile expanded LookPill is a single horizontal row',
      `bar=${JSON.stringify(opened?.barSize)}`)

    // Ensure fresh 2.4s auto-tuck window after screenshot, then tap 8-BIT chip
    if ((await M.inspectPage())?.lookOpen) {
      await M.clickCenter('button.zelda-look-chip--active', true)
      await mobile.sleep(150)
    }
    await M.clickCenter('button.zelda-look-pill', true)
    await mobile.sleep(150)
    await M.clickCenter('button.zelda-look-chip:first-child', true)
    await mobile.sleep(1200)
    const switched = await M.inspectPage()
    const errs = M.drainErrors()
    check(switched?.view === 'classic', '08b Mobile LookPill 8-BIT chip switches to classic', `view=${switched?.view}`)
    check(errs.length === 0, '08b Mobile LookPill zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 09. Mobile Portrait Arcade (paper + indoor stub + collapsed LookPill)
  {
    const s = await M.loadSpot({ map: 'arcade', entry: 'door' })
    const errs = M.drainErrors()
    await mobile.shot(shotPath('09-mobile-arcade.png'))
    check(!!s && s.colours >= 20 && s.pillText === 'PAPER' && !s.lookHidden,
      '09 Mobile Portrait Arcade (paper + indoor stub + LookPill)',
      `colours=${s?.colours} pill=${s?.pillText}`)
    check(errs.length === 0, '09 Mobile Arcade zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 10. Mobile Portrait 8-bit Classic @2x (closer integer-pixel zoom + sleek HUD + 8-BIT LookPill)
  {
    const mClassic = await M.loadSpot({ map: 'overworld', entry: 'start' }, '?view=classic')
    const errs = M.drainErrors()
    await mobile.shot(shotPath('10-mobile-classic.png'))
    check(!!mClassic && mClassic.colours >= 16 && mClassic.pillText === '8-BIT',
      '10 Mobile Portrait ?view=classic @2x (zoomed 8-bit + LookPill)',
      `colours=${mClassic?.colours} pill=${mClassic?.pillText}`)
    check(errs.length === 0, '10 Mobile Classic @2x zero console/page errors', errs.slice(0, 3).join(' | '))
  }
} catch (err) {
  failed++
  console.log(`FAIL mobile2x: ${err?.stack || err?.message || err}`)
} finally {
  await mobile?.close()
}

// ---- 3. DESKTOP WIDESCREEN 16:9 (1440x810) ----
let wide
try {
  wide = await launch({ width: 1440, height: 810, dpr: 1, mobile: false, args: browserArgs })
  const W = makeSession(wide)
  await wide.goto(`${base}/`)

  // 12. Widescreen 16:9 Portal Plaza (comfortable breathing room: house, hero, kid, fountain, flanking buildings)
  {
    const s = await W.loadSpot({ map: 'overworld', entry: 'start' })
    const errs = W.drainErrors()
    await wide.shot(shotPath('12-wide-plaza.png'))
    check(!!s && s.colours >= 24 && s.pillText === 'PAPER',
      '12 Desktop 16:9 (1440x810) Portal Plaza (paper)',
      `colours=${s?.colours} pill=${s?.pillText}`)
    check(errs.length === 0, '12 Widescreen Plaza zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 13. Widescreen 16:9 Arcade
  {
    const s = await W.loadSpot({ map: 'arcade', entry: 'door' })
    const errs = W.drainErrors()
    await wide.shot(shotPath('13-wide-arcade.png'))
    check(!!s && s.colours >= 20 && s.pillText === 'PAPER',
      '13 Desktop 16:9 (1440x810) Arcade (paper)',
      `colours=${s?.colours} pill=${s?.pillText}`)
    check(errs.length === 0, '13 Widescreen Arcade zero console/page errors', errs.slice(0, 3).join(' | '))
  }

  // 14. Widescreen 16:9 North Horizon (verify zero sky-edge gaps at 16:9)
  {
    const s = await W.loadSpot({ map: 'overworld', entry: 'gate-fell' }, '?daytime=noon')
    const errs = W.drainErrors()
    await wide.shot(shotPath('14-wide-horizon.png'))
    check(!!s && s.colours >= 20 && s.litRatio > 0.15,
      '14 Desktop 16:9 (1440x810) North Horizon sky',
      `colours=${s?.colours} lit=${s?.litRatio}`)
    check(errs.length === 0, '14 Widescreen Horizon zero console/page errors', errs.slice(0, 3).join(' | '))
  }
} catch (err) {
  failed++
  console.log(`FAIL wide16x9: ${err?.stack || err?.message || err}`)
} finally {
  await wide?.close()
}

// ---- 4. MOBILE PORTRAIT 390x844 @3x (Classic 8-bit zoom check, non-live) ----
if (!liveOnly) {
  let mobile3x
  try {
    mobile3x = await launch({ width: 390, height: 844, dpr: 3, mobile: true, args: browserArgs })
    const M3 = makeSession(mobile3x)
    await mobile3x.goto(`${base}/`)
    const mClassic3 = await M3.loadSpot({ map: 'overworld', entry: 'start' }, '?view=classic')
    const errs = M3.drainErrors()
    await mobile3x.shot(shotPath('11-mobile-classic-3x.png'))
    check(!!mClassic3 && mClassic3.colours >= 16 && mClassic3.pillText === '8-BIT',
      '11 Mobile Portrait ?view=classic @3x (zoomed 8-bit + sleek HUD)',
      `colours=${mClassic3?.colours} pill=${mClassic3?.pillText}`)
    check(errs.length === 0, '11 Mobile Classic @3x zero console/page errors', errs.slice(0, 3).join(' | '))
  } catch (err) {
    failed++
    console.log(`FAIL mobile3x: ${err?.stack || err?.message || err}`)
  } finally {
    await mobile3x?.close()
  }
}

console.log(failed ? `${failed} check(s) failed` : 'all paper-shots checks passed')
process.exit(failed ? 1 : 0)
