#!/usr/bin/env node
/**
 * P5 — THE TEST CARD headless runner (`docs/games/neon-shrine-offers.md` §P5.8).
 * Runs the built-in 8-station DEV MODE Test Card against a live server URL, awaits `window.__card`,
 * prints every summary line, optionally saves a screenshot of `TestCard.vue`, and exits 0 if clean.
 *
 * Usage:
 *   heavy -x chrome -- node scripts/zelda-lab/card.mjs [url] [--noaa] [--mobile] [--fast] [--shot <png>]
 */
import { launch } from './cdp.mjs'

const args = process.argv.slice(2)
let url = 'http://127.0.0.1:3001/'
let noaa = false
let mobile = false
let fast = false
let shotPath = ''

for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--noaa') noaa = true
  else if (a === '--mobile') mobile = true
  else if (a === '--fast') fast = true
  else if (a === '--shot') shotPath = args[++i] || ''
  else if (!a.startsWith('-')) url = a
}

const cardFlag = fast ? (noaa ? 'fast-noaa' : 'fast') : (noaa ? 'noaa' : '1')

let b
try {
  b = await launch(mobile
    ? { width: 375, height: 667, dpr: 2, mobile: true }
    : { width: 1280, height: 800, dpr: 1, mobile: false })

  // Capture player-owned localStorage keys before the card runs so we prove zero save/wallet mutation
  // (ignoring studio sprite cache keys like `studio.live.neon-shrine` on studio-reachable machines).
  const readPlayerStorage = `JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('zelda') || k === 'phareim.wallet' || k === 'phareim-sound-muted' || k === 'figur.hero.colors').sort())`
  await b.goto(url)
  const beforeStorage = await b.eval(readPlayerStorage)
  await b.eval(`(() => { sessionStorage.setItem('zelda.card', ${JSON.stringify(cardFlag)}); })()`)
  await b.goto(url)

  const deadline = Date.now() + 240_000
  let report = null
  let lastBanner = ''
  while (Date.now() < deadline) {
    const probe = await b.eval(`(() => {
      if (window.__card) return { done: true, report: window.__card };
      const el = document.querySelector('.test-card-bar, .test-card-intro, .test-card');
      return { done: false, banner: el ? (el.textContent || '').trim().slice(0, 80) : '' };
    })()`)
    if (probe?.done && probe.report) {
      report = probe.report
      break
    }
    if (probe?.banner && probe.banner !== lastBanner) {
      lastBanner = probe.banner
      process.stderr.write(`[card] ${lastBanner}\n`)
    }
    await b.sleep(400)
  }

  if (!report) {
    console.error('FAIL: Test Card timed out before window.__card populated')
    process.exit(1)
  }

  if (shotPath) {
    await b.sleep(300)
    await b.shot(shotPath)
  }

  const afterStorage = await b.eval(readPlayerStorage)
  for (const line of report.lines || []) console.log(line)
  console.log(`STORAGE_UNCHANGED=${beforeStorage === afterStorage}  CONSOLE_ERRORS=${b.errors.length}`)
  if (b.errors.length > 0) {
    console.error('Console errors:', b.errors)
    process.exit(1)
  }
  if (beforeStorage !== afterStorage) {
    console.error('FAIL: localStorage changed during Test Card run!', { beforeStorage, afterStorage })
    process.exit(1)
  }
} finally {
  if (b) await b.close()
}
