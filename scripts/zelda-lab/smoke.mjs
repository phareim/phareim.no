#!/usr/bin/env node
// The shell smoke: Neon Shrine's shell (Zelda.vue) in a headless Chrome, as a phone sees it. It loads the game with a
// save, opens the menu on each of its pages with M, N and P, turns the cassette with V and with the
// corner's button, presses its chart, and closes with Escape. It opens the newsstand with a thumb that stays down longer
// than the button does, and swings the blade when it is closed again. It changes enough tiles, out of sight, for a larger
// sheet of cards, which must leave those in sight as they are (dev server only). Last it empties every canvas behind the game's back, as an
// iPhone can, and changes the map: the picture must come back by itself (dev server only). After every step: the menu's state and the cassette's
// side are the ones that step should leave, the game's canvas shows a picture, and the page has logged no error. The node tests do not run the shell, so run this after a change to it.
//
//   npm run smoke:zelda                       against a dev server on http://localhost:3030 (`npm run dev`)
//   npm run smoke:zelda -- <url> [shotsDir]   against another address, saving a picture of every step
//
// CHROME_BIN names the browser (on a Mac the installed Chrome is found by itself; elsewhere `chromium-browser`). It
// writes only to its own throwaway browser profile, signed in nowhere. Exit code 1 when a check fails.
import { existsSync, mkdirSync } from 'node:fs'
import { launch } from './cdp.mjs'

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
if (!process.env.CHROME_BIN && process.platform === 'darwin' && existsSync(MAC_CHROME)) process.env.CHROME_BIN = MAC_CHROME

const [url = 'http://localhost:3030/?coast=1', shots] = process.argv.slice(2)
if (shots) mkdirSync(shots, { recursive: true })

/** A game some way in: the blade, the disc in hand, the bomb bag; standing in town. */
const SAVE = {
  v: 2, map: 'overworld', entry: 'hut', hp: 6, maxHp: 8,
  inv: { sword: true, bombBag: true, bombs: 4, disc: true, bits: 12, keys: 0, bigKey: false, pieces: 1, selected: 'disc', prism: false, hook: false, arc: false, bigBag: false, shrooms: 0, keyrings: {} },
  flags: ['item:sword', 'item:disc', 'item:bombBag', 'item:cassette'], rng: 7, elapsed: 900,
}

let b
let failed = 0
let seenErrors = 0
let step = 0

/** The shell as the page shows it: paused or not, the menu's page (the deck's second button names the next one), the cassette's side. */
const read = () => b.eval(`(() => {
  const game = document.querySelector('canvas.zelda-canvas')
  if (!game) return null
  const paused = game.classList.contains('zelda-canvas--paused')
  const next = [...document.querySelectorAll('.zelda-deck-paused .zelda-pad-wide')][1]?.textContent.trim()
  const corner = document.querySelector('.zelda-corner')
  // The picture, shrunk: how many colours the game's canvas shows.
  const c = document.createElement('canvas')
  c.width = 96; c.height = 96
  const g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingEnabled = false
  if (game.width && game.height) g.drawImage(game, 0, 0, 96, 96)
  const d = g.getImageData(0, 0, 96, 96).data
  const colours = new Set()
  let black = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
    if (Math.max(d[i], d[i + 1], d[i + 2]) < 24) black++
  }
  return {
    paused,
    page: paused ? ({ MOVES: 'items', MAP: 'moves', BOOK: 'map', LOG: 'book', ITEMS: 'log' })[next] ?? '?' + next : null,
    side: document.querySelector('button.zelda-turn')?.getAttribute('aria-label')?.match(/SIDE ([AB])/)?.[1] ?? null,
    away: !corner || corner.classList.contains('zelda-corner--away'),
    night: !!corner?.classList.contains('zelda-corner--night'),
    prism: !!document.querySelector('button.zelda-page-prism'),
    blade: !!document.querySelector('button[aria-label="Roll"]'),
    item: !!document.querySelector('button[aria-label="Use item or hop"]'),
    news: !!document.querySelector('.nw-box'),
    story: !!document.querySelector('.nw-body'),
    chain: !!window.__chain,
    cards: !!window.__whole,
    swung: window.__swung === true,
    colours: colours.size,
    black: black > 96 * 96 / 3,
  }
})()`)

/** Waits until `ok` says yes of the shell, `ms` at the most; returns what it last saw. */
async function until(ok, ms = 8000) {
  const end = Date.now() + ms
  let s = await read()
  while (!(s && ok(s)) && Date.now() < end) { await b.sleep(200); s = await read() }
  return s
}

/** Does one thing, waits for the state it should leave, and checks everything. */
async function check(what, act, want) {
  await act()
  const matches = s => Object.entries(want).every(([k, v]) => s[k] === v) && s.colours >= 8
  await until(matches)
  await b.sleep(500)
  const s = await read()
  const wrong = []
  if (!s) wrong.push('no game canvas on the page')
  else {
    for (const [k, v] of Object.entries(want)) if (s[k] !== v) wrong.push(`${k} is ${JSON.stringify(s[k])}, should be ${JSON.stringify(v)}`)
    if (s.colours < 8) wrong.push(`the canvas is blank (${s.colours} colours)`)
  }
  const errors = b.errors.slice(seenErrors)
  seenErrors = b.errors.length
  if (errors.length) wrong.push(`the page logged: ${errors.slice(0, 3).join(' | ').slice(0, 600)}`)
  if (shots) await b.shot(`${shots}/${String(++step).padStart(2, '0')}-${what.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`)
  if (wrong.length) failed++
  console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${what}${wrong.length ? `: ${wrong.join('; ')}` : ''}`)
}

const key = name => () => b.key(name)
/** A finger on the middle of an element. */
const tap = selector => async () => {
  const at = await b.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!at) { console.log(`     (nothing matches ${selector})`); return }
  await b.tap(at.x, at.y)
}
const PLAY = { paused: false, page: null, away: false }
const menu = page => ({ paused: true, page, prism: page === 'map' })

try {
  b = await launch({ width: 390, height: 844, dpr: 2, mobile: true })
  // Every canvas the page makes, for the last step.
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const all = window.__canvases = [], make = document.createElement; document.createElement = function (...a) { const e = make.apply(this, a); if (e instanceof HTMLCanvasElement) all.push(e); return e } })()` })
  // A first visit to get the address's storage, the save written into it, and the visit that is looked at.
  await b.goto(url)
  if (!await until(() => true, 120_000)) throw new Error(`no Neon Shrine at ${url} (is the dev server up?)`)
  await b.eval(`(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('zeldaSave', ${JSON.stringify(JSON.stringify({ ...SAVE, savedAt: Date.now() }))}); localStorage.setItem('zelda.cornerLessons', '3') })()`)
  seenErrors = b.errors.length
  await check('loads with the save, in play, on Side A', async () => {
    await b.goto(url)
    const s = await until(s => !s.night && !s.away && s.colours >= 8, 60_000)
    // (Words on arrival are read away, as a player does.)
    for (let i = 0; s?.away && i < 6; i++) await b.key('Enter')
  }, { ...PLAY, side: 'A', blade: true, item: true })
  await check('M opens the menu on its MAP page', key('KeyM'), menu('map'))
  await check('B turns to the BOOK page', key('KeyB'), menu('book'))
  await check('N turns to the MOVES page', key('KeyN'), menu('moves'))
  await check('P turns to the ITEMS page', key('KeyP'), menu('items'))
  await check('Escape closes the menu', key('Escape'), PLAY)
  await check('V turns the cassette to Side B', key('KeyV'), { ...PLAY, side: 'B' })
  await check('V turns it back to Side A', key('KeyV'), { ...PLAY, side: 'A' })
  await check("the corner's button turns the cassette", tap('button.zelda-turn'), { ...PLAY, side: 'B' })
  await check('and turns it back', tap('button.zelda-turn'), { ...PLAY, side: 'A' })
  await check('a press on the chart opens the menu on its MAP page', tap('button.zelda-mini'), menu('map'))
  await check('Escape closes it', key('Escape'), PLAY)
  /** A thumb on an element: it lifts from wherever the element was. */
  const thumb = async (selector, ms) => {
    const at = await b.eval(`(() => { const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null })()`)
    if (!at) { console.log(`     (nothing matches ${selector})`); return }
    await b.touch('touchStart', [at])
    if (typeof ms === 'number') await b.sleep(ms)
    else await until(ms, 20_000)
    await b.touch('touchEnd', [])
  }
  if (await b.eval('!!window.__zelda')) {
    await check('A opens the newsstand under a thumb that stays down, and its lifting chooses no story', async () => {
      await b.eval(`(() => { const h = window.__zelda.state.hero; h.x = 15.5; h.y = 26.6; h.dir = 'up' })()`)
      await b.sleep(500)
      await thumb('button.zelda-pad-a', s => s.news)
    }, { news: true, story: false })
    // (Caught as it is set: on a slow machine a swing begins and ends between two pictures.)
    await check('and the blade answers A when it is closed', async () => {
      await thumb('.nw-x', 100)
      await b.sleep(600)
      await b.eval(`(() => { const h = window.__zelda.state.hero; h.x = 15.7; h.y = 14.3; h.dir = 'down'; let act = h.act; Object.defineProperty(h, 'act', { configurable: true, enumerable: true, get: () => act, set: v => { act = v; if (v === 'swing') window.__swung = true } }) })()`)
      await b.sleep(400)
      await thumb('button.zelda-pad-a', 140)
    }, { ...PLAY, news: false, swung: true })
  }
  if (await b.eval('!!window.__zelda')) {
    // The chain's card edge is a colour other cards have too, and the town moves. So: the pixels that have it every time the hook
    // is held out, and never while it is in, before or after; from one to three tiles right of the hero (who is in the middle, and
    // whose own card changes as he throws).
    const look = kind => b.eval(`(() => { const a = document.querySelector('canvas.zelda-canvas'), c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d'); g.drawImage(a, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; const e = window.__edge ??= { in: new Uint8Array(d.length / 4), out: new Uint8Array(d.length / 4) }; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 203) + Math.abs(d[i + 1] - 176) + Math.abs(d[i + 2] - 156) < 24) e.${kind}[i / 4]++ })()`)
    const looks = async (kind) => { for (let i = 0; i < 4; i++) { await b.sleep(250); await look(kind) } }
    const reel = held => b.eval(held
      ? `(() => { const s = window.__zelda.state, h = s.hero; const k = { x: h.x + 3, y: h.y, dx: 1, dy: 0, dist: 3, phase: 'out', to: null, hit: [], carrying: [] }; Object.defineProperty(s, 'hook', { configurable: true, enumerable: true, get: () => ({ ...k }), set() {} }) })()`
      : `Object.defineProperty(window.__zelda.state, 'hook', { configurable: true, enumerable: true, writable: true, value: null })`)
    await check('the hook is seen on its way out', async () => {
      await looks('in')
      await reel(true)
      await looks('out')
      await reel(false)
      await looks('in')
      const seen = await b.eval(`(() => { const e = window.__edge, w = document.querySelector('canvas.zelda-canvas').width; let n = 0; for (let i = 0; i < e.in.length; i++) { const x = (i % w) / w; if (x > 0.6 && x < 0.78 && e.out[i] === 4 && !e.in[i]) n++ } return n })()`)
      if (seen < 40) console.log(`     (${seen} px of the chain)`)
      await b.eval(`window.__chain = ${seen >= 40}`)
    }, { ...PLAY, chain: true })
  }
  if (await b.eval('!!window.__zelda')) {
    // The tiles that stand are cards cut from one sheet, which is made larger when the map needs more of them. Forty blocks
    // are set down where nobody sees them: what is seen, a ring of rocks with a chest in it, may not change by more than it does by itself.
    const shift = () => b.eval(`(() => { const a = document.querySelector('canvas.zelda-canvas'), c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; const was = window.__was; window.__was ??= d; let n = 0; if (was) for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - was[i]) + Math.abs(d[i + 1] - was[i + 1]) + Math.abs(d[i + 2] - was[i + 2]) > 90) n++; return n * 1000 / (c.width * c.height) })()`)
    /** Of a few looks the one that is least off, in thousandths of the picture: people walk through it, and the grass moves. */
    const off = async () => { let least = Infinity; for (let i = 0; i < 6; i++) { await b.sleep(250); least = Math.min(least, await shift()) } return least }
    await check('the cards are whole after a tile change that needs a larger sheet of them', async () => {
      await b.eval(`(() => { const s = window.__zelda.state; s.map.enemies.length = 0; Object.assign(s.hero, { x: 51.5, y: 37.5, dir: 'down' }) })()`)
      await b.sleep(2500)
      // (The name of the place has to be gone first: it is a strip of cream card, 2 % of the picture.)
      for (let i = 0; i < 60 && await b.eval(`!!document.querySelector('.zelda-canvas--banner')`); i++) await b.sleep(200)
      await shift()
      const before = await off()
      await b.eval(`(() => { const m = window.__zelda.state.map, h = window.__zelda.state.hero; let n = 40; window.__tiles = m.tiles.slice(); for (let i = 0; i < m.tiles.length && n; i++) if (m.tiles[i] === '.' && Math.abs(i % m.w - h.x) > 30) { m.tiles[i] = 'b'; n-- } m.version++ })()`)
      await b.sleep(1000)
      const after = await off()
      console.log(`     (${before.toFixed(1)} before, ${after.toFixed(1)} after)`)
      await b.eval(`(() => { const m = window.__zelda.state.map; window.__whole = ${after < before + 25}; window.__tiles.forEach((t, i) => { m.tiles[i] = t }); m.version++ })()`)
    }, { ...PLAY, cards: true })
  }
  await check('the canvases are emptied and the map changes: all of it is painted again', async () => {
    const emptied = await b.eval(`(() => {
      if (!window.__zelda) return 0
      let n = 0
      for (const c of window.__canvases) { const g = c.width && c.getContext('2d'); if (g) { g.save(); g.resetTransform(); g.globalCompositeOperation = 'copy'; g.fillStyle = 'transparent'; g.fillRect(0, 0, c.width, c.height); g.restore(); n++ } }
      window.__zelda.state.map.version++
      return n
    })()`)
    if (!emptied) console.log('     (not a dev server: nothing emptied)')
    await b.sleep(1500)
  }, { ...PLAY, black: false })
} catch (e) {
  failed++
  console.log(`FAIL ${e.message}`)
} finally {
  await b?.close()
}
console.log(failed ? `${failed} failed` : 'all ok')
process.exit(failed ? 1 : 0)
