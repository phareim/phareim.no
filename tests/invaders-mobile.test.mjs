import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'

import * as engine from '../themes/invaders/engine.ts'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')

// Exercise the real Invaders.vue shell handlers (touch, keyboard, Hangar ship
// re-read, pause/quit, radio coexistence) alongside the live engine.ts rules.
const shipCalls = { n: 0 }
const radioCalls = { park: 0, unpark: 0 }
const dartDef = () => ({
  id: 'dart', variant: 'dart',
  colors: { hull: '#2ff3ff', trim: '#2ff3ff', glow: '#2ff3ff', cockpit: '#ffffff' },
})

const rawVue = readFileSync(new URL('../themes/invaders/Invaders.vue', import.meta.url), 'utf8')
const scriptTs = rawVue
  .split('<script setup lang="ts">')[1]
  .split('</script>')[0]
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
const scriptJs = esbuild.transformSync(scriptTs, { loader: 'ts', target: 'es2022' }).code

const noop = () => {}
const stubSound = () => ({
  unlock: noop,
  sfx: new Proxy({}, { get: () => noop }),
  music: { start: noop, stop: noop, playing: false },
})
const stubAudio = new Proxy({}, { get: () => noop })
const fakeStage = (w, h, dpr, minW, minH) => {
  const scale = Math.max(1, Math.floor(Math.min((w * dpr) / minW, (h * dpr) / minH)))
  return { k: scale / dpr, scale, vw: Math.ceil((w * dpr) / scale), vh: Math.ceil((h * dpr) / scale), px: v => Math.round((v * dpr) / scale) }
}

function mountShell(width = 375, height = 667, dpr = width < 600 ? 3 : 1, band = 0, mode = 'arcade', dailyKey = '2026-12-26') {
  const emitted = []
  const propsObj = { mode, dailyKey }
  const context = vm.createContext({
    ref: v => ({ value: v ?? null }),
    defineProps: () => propsObj,
    withDefaults: (d, defs) => Object.assign({}, defs, d),
    defineEmits: () => (ev, ...args) => emitted.push([ev, ...args]),
    defineExpose: noop,
    onMounted: noop,
    onBeforeUnmount: noop,
    performance: { now: () => 100 },
    readShipDef: () => { shipCalls.n++; return dartDef() },
    useSound: stubSound,
    parkRadio: () => { radioCalls.park++ },
    unparkRadio: () => { radioCalls.unpark++ },
    safeBottom: () => band,
    invadersAudio: stubAudio,
    createInvadersScene: () => ({ layout() {}, drawBack() {}, drawGlow() {}, horizon: 0, groundY: 0, variant: 0 }),
    ROLE_LOOK: {
      squid: { glow: '#ff2fa0' },
      diver: { glow: '#ffd23f' },
      crab: { glow: '#9a4ff0' },
      shielded: { glow: '#2ff3ff' },
      splitter: { glow: '#b6ff4a' },
      octopus: { glow: '#ff3b5c' },
    },
    MITE_LOOK: { glow: '#b6ff4a' },
    UFO_LOOK: { glow: '#ffd23f' },
    COMMAND_LOOK: { glow: '#ffd23f' },
    ABDUCTOR_LOOK: { glow: '#ff2fa0' },
    POD_LOOK: { glow: '#2ff3ff' },
    WINGMAN_LOOK: { glow: '#2ff3ff' },
    cannonRows: () => [],
    drawAbductorGlow: noop,
    drawAbductorSprite: noop,
    drawBossGlow: noop,
    drawBossSprite: noop,
    drawBunkerEmbers: noop,
    drawWingmanSprite: noop,
    paintBunker: noop,
    pickupRowsFor: () => [],
    ring: noop,
    shaded: () => [],
    drawText: noop,
    mix: a => a,
    silhouette: noop,
    sprite: noop,
    textWidth: () => 0,
    createPixelStage: () => fakeStage(width, height, dpr, engine.stageMinW(width), 180),
    fakeStage,
    ...engine,
  })
  vm.runInContext(scriptJs, context)
  const run = code => vm.runInContext(code, context)
  run(`
    stage = fakeStage(${width}, ${height}, ${dpr}, stageMinW(${width}), 180);
    game = createGame({ SW: ${width}, SH: ${height}, stageK: stage.k, band: ${band}, rng: mulberry32(42) });
    startGame();
    game.bombAcc = 999;
    game.saucerTimer = 999;
    game.diverCooldown = 999;
    game.abductorTimer = 999;
  `)
  return { run, emitted, propsObj }
}

const touch = (id, x, y = 620) => `({identifier:${id},clientX:${x},clientY:${y}})`
const event = (t, on = t) => `({target:null,changedTouches:[${t}],touches:[${on}],preventDefault(){}})`

test('phone sprites are larger and leave room for the formation, bunkers, finger and safe bottom', () => {
  for (const width of [320, 375, 390, 430]) {
    const { run } = mountShell(width, 667, width === 320 ? 2 : 3)
    assert.equal(run('game.cols'), 5)
    assert.ok(run('game.px * 8') >= 24)
    assert.ok(run('game.formW + game.margin * 2 < game.SW'))
    assert.ok(run('game.fy + game.formH + game.cellH < bunkerTop(game)'))
    assert.ok(run('game.cannonY + game.px * 4 < game.SH - 70'))
  }
  const desktop = mountShell(1440, 900, 1).run
  assert.equal(desktop('game.cols'), 11)
  assert.equal(desktop('game.px'), 5)
  const landscape = mountShell(667, 375, 1).run
  assert.ok(landscape('game.fy + game.formH < bunkerTop(game)'))
  assert.ok(landscape('bunkerTop(game) + game.bunkers[0].h < game.cannonY - game.px * 4'))
  assert.ok(landscape('game.cannonY + game.px * 4 < game.SH - 40'))
  // Respects --app-safe-bottom band cleanly.
  const banded = mountShell(375, 667, 3, 34).run
  assert.ok(banded('game.cannonY + game.px * 4 < game.SH - 34 - 70'))
})

test('holding a still finger keeps firing, with only one classic bolt at a time', () => {
  const { run } = mountShell()
  run('game.bunkers = []')
  run(`handleTouchStart(${event(touch(1, 290))}); stepGame(game, .016, currentInput())`)
  assert.equal(run('game.cannonX'), 290)
  assert.equal(run('game.shots.length'), 1)
  assert.equal(run('game.shots[0].x'), 290)
  run('const firstId = game.shots[0].id; stepGame(game, .016, currentInput())')
  assert.equal(run('game.shots.length === 1 && game.shots[0].id === firstId'), true)
  run('game.shots = []; stepGame(game, .016, currentInput())')
  assert.equal(run('game.shots.length === 1 && game.shots[0].id !== firstId'), true)
  run(`handleTouchEnd(${event(touch(1, 290))}); game.shots = []; stepGame(game, .016, currentInput())`)
  assert.equal(run('game.shots.length'), 0)
})

test('finger movement is direct and a second finger cannot steal or release control', () => {
  const { run } = mountShell()
  run(`handleTouchStart(${event(touch(1, 80))}); handleTouchStart(${event(touch(2, 310), [touch(1, 80), touch(2, 310)])}); handleTouchEnd(${event(touch(2, 310))})`)
  assert.equal(run('touchActive'), true)
  run(`handleTouchMove(${event(touch(1, 290))}); stepGame(game, .016, currentInput())`)
  assert.equal(run('game.cannonX'), 290)
  run(`handleTouchCancel(${event(touch(1, 290))}); game.shots = []; stepGame(game, .016, currentInput())`)
  assert.equal(run('touchActive'), false)
  assert.equal(run('game.shots.length'), 0)
  // A finger whose lift was never heard: the next one alone on the glass takes the cannon.
  run(`handleTouchStart(${event(touch(3, 80))}); handleTouchStart(${event(touch(4, 290))}); stepGame(game, .016, currentInput())`)
  assert.equal(run('game.cannonX'), 290)
})

test('idle swipe does not start a game, tap does, and blur clears held input', () => {
  const { run } = mountShell()
  run(`beginDemo(); handleTouchStart(${event(touch(1, 60))}); handleTouchEnd(${event(touch(1, 290))})`)
  assert.equal(run('game.started'), false)
  run(`handleTouchStart(${event(touch(2, 160))}); handleTouchEnd(${event(touch(2, 160))})`)
  assert.equal(run('game.started'), true)
  run(`handleTouchStart(${event(touch(3, 160))}); keys.ArrowRight = true; clearInput()`)
  assert.equal(run('touchActive || !!keys.ArrowRight'), false)
})

test('a slow frame hits the first invader crossed instead of skipping or killing through it', () => {
  const { run } = mountShell()
  run(`game.bunkers = []; const target = invaderRect(game, 4, 2);
    game.shots = [{ id: 99, volleyId: 99, x: target.x + target.w / 2, y: target.y + target.h + 1, vx: 0, vy: -800, weapon: null, fever: false, hitIds: new Set(), trail: [] }];
    updateShots(game, .2)`)
  assert.equal(run('game.grid[4][2]'), null)
  assert.ok(run('game.grid[3][2] !== null'))
  assert.equal(run('game.aliveCount'), 24)
})

test('shots cannot skip a thin bunker remnant between frames', () => {
  const { run } = mountShell()
  run(`game.bunkers = [{x:100,y:400,w:2,h:2,cell:2,gw:1,gh:1,grid:new Uint8Array([1]),template:new Uint8Array([1]),charred:new Uint8Array([0]),scorch:new Float32Array([0]),hasScorch:false,scorchAcc:0,repairWave:0,dirty:false}];
    game.shots = [{ id: 99, volleyId: 99, x: 101, y: 410, vx: 0, vy: -800, weapon: null, fever: false, hitIds: new Set(), trail: [] }];
    updateShots(game, .05)`)
  assert.equal(run('game.shots.length'), 0)
  assert.equal(run('game.bunkers[0].grid[0]'), 0)
})

test('a bomb crossing the cannon on a slow frame still costs a life', () => {
  const { run } = mountShell()
  run(`game.bunkers = []; game.bombs = [{id:1,x:game.cannonX,baseX:game.cannonX,y:game.cannonY-30,vx:0,vy:1200,t:0,frame:0,style:'plunger',trail:[]}]; updateBombs(game, .05)`)
  assert.equal(run('game.lives'), run('LIVES') - 1)
  assert.equal(run('game.bombs.length'), 0)
})

test('direct steering keeps the entire enlarged cannon inside the viewport', () => {
  const { run } = mountShell()
  run(`handleTouchStart(${event(touch(1, 0))}); stepGame(game, .016, currentInput())`)
  assert.ok(run('cannonRect(game).x >= 0'))
  run(`handleTouchMove(${event(touch(1, 375))}); stepGame(game, .016, currentInput())`)
  assert.ok(run('cannonRect(game).x + cannonRect(game).w <= game.SW'))
})

test('power-up crates cycle, collect on swept contact, expire and reset on death', () => {
  const { run } = mountShell()
  run('dropPickup(game, game.cannonX, game.cannonY - 50); dropPickup(game, 30, 100); dropPickup(game, 50, 100)')
  assert.equal(run('game.pickups[0].kind'), 'pierce')
  assert.equal(run('game.pickups[1].kind'), 'blast')
  assert.equal(run('game.pickups[2].kind'), 'spread')
  run('updateWeapons(game, .5)')
  assert.equal(run('game.weapon'), 'pierce')
  run('updateWeapons(game, WEAPON_DURATION + 1)')
  assert.equal(run('game.weapon'), null)
  run("game.weapon = 'blast'; game.weaponTime = WEAPON_DURATION; onCannonHit(game)")
  assert.equal(run('game.weapon'), null)
  assert.equal(run('game.pickups.length'), 0)
})

test('piercing rail crosses multiple rows; blast kills neighbors and clears nearby bombs', () => {
  const { run } = mountShell()
  run(`game.bunkers = []; const target = invaderRect(game, 4, 2);
    game.shots = [{ id: 1, volleyId: 1, x: target.x + target.w / 2, y: target.y + target.h + 1, vx: 0, vy: -1000, weapon: 'pierce', fever: false, hitIds: new Set(), trail: [] }];
    updateShots(game, .12)`)
  assert.equal(run('game.grid[4][2]'), null)
  assert.equal(run('game.grid[3][2]'), null)
  run(`startGame(); game.bunkers = []; const target2 = invaderRect(game, 4, 2);
    game.bombs = [{id:1,x:target2.x,baseX:target2.x,y:target2.y,vx:0,vy:100,t:0,frame:0,style:'plunger',trail:[]}];
    game.shots = [{ id: 2, volleyId: 2, x: target2.x + target2.w / 2, y: target2.y + target2.h + 1, vx: 0, vy: -800, weapon: 'blast', fever: false, hitIds: new Set(), trail: [] }];
    updateShots(game, .02); handleEvents(game)`)
  assert.equal(run('game.grid[4][1] || game.grid[4][2] || game.grid[4][3]'), null)
  assert.equal(run('game.bombs.length'), 0)
  assert.ok(run('shockwaves.length > 2'))
})

test('held keyboard fires, P pauses while keeping radio parked, and quit unparks radio', () => {
  const parkBefore = radioCalls.park
  const unparkBefore = radioCalls.unpark
  const { run } = mountShell()
  assert.equal(radioCalls.park, parkBefore + 1)
  run('keys.Space = true; stepGame(game, .016, currentInput())')
  assert.equal(run('game.shots.length'), 1)
  // P pauses: blocks fire and does NOT unpark the global radio.
  run('game.shots = []; togglePause(); fire(game)')
  assert.equal(run('paused.value'), true)
  assert.equal(run('game.shots.length'), 0)
  assert.equal(radioCalls.unpark, unparkBefore)
  // Resume + wavePause blocks fire.
  run('togglePause(); game.wavePause = 1; fire(game)')
  assert.equal(run('game.shots.length'), 0)
  // Quit to game over unparks radio cleanly.
  run('quitToGameOver()')
  assert.equal(run('game.over'), true)
  assert.equal(radioCalls.unpark, unparkBefore + 1)
})

test('cannon flies the Hangar ship, re-read on every start', () => {
  const before = shipCalls.n
  const { run } = mountShell()
  assert.equal(run('shipDef.colors.hull'), '#2ff3ff')
  assert.equal(shipCalls.n, before + 2) // once at setup, once in startGame
  run('startGame()')
  assert.equal(shipCalls.n, before + 3)
  assert.equal(run('shipDef.variant'), 'dart')
})

test('blast wave clear happens once and advances cleanly without a stale bolt', () => {
  const { run } = mountShell()
  run(`for(let r=0;r<ROWS;r++) for(let c=0;c<game.cols;c++) if (!(r===4 && c===2)) game.grid[r][c] = null;
    game.aliveCount=1; game.bunkers=[]; const finalTarget=invaderRect(game,4,2);
    game.shots=[{id:1,volleyId:1,x:finalTarget.x+finalTarget.w/2,y:finalTarget.y+finalTarget.h+1,vx:0,vy:-800,weapon:'blast',fever:false,hitIds:new Set(),trail:[]}];
    updateShots(game, .02)`)
  assert.equal(run('game.aliveCount'), 0)
  assert.equal(run('game.shots.length'), 0)
  assert.equal(run('game.wavePause'), engine.WAVE_PAUSE_DUR)
  for (let i = 0; i < 40; i++) run('stepGame(game, .05, { left:false, right:false, fire:false, touchX:null })')
  assert.equal(run('game.wave'), 2)
  assert.equal(run('game.aliveCount'), 25)
})

test('Landing.vue keeps async Invaders import, zero runtime engine import, ClientOnly, SSR-safe hydration, and Arcade-only submitScore gate', () => {
  const landingRaw = readFileSync(new URL('../themes/invaders/Landing.vue', import.meta.url), 'utf8')
  assert.match(landingRaw, /<ClientOnly>[\s\S]*?<Invaders[\s\S]*?<\/ClientOnly>/)
  assert.match(landingRaw, /defineAsyncComponent\(\(\) => import\(['"]\.\/Invaders\.vue['"]\)\)/)
  assert.doesNotMatch(landingRaw, /^import\s+(?!type\b)[^\n]*from\s+['"]\.\/(Invaders\.vue|engine)['"]/m)
  // Also ensure multi-line value imports from ./engine or ./Invaders.vue cannot sneak in
  assert.doesNotMatch(landingRaw, /^import\s*\{[^}]*\}\s*from\s+['"]\.\/(Invaders\.vue|engine)['"]/m)
  assert.match(landingRaw, /if\s*\(score\.value\s*>\s*0\)\s*submitScore\(['"]invaders['"],\s*score\.value\)/)

  // Execute Landing.vue's real script setup to verify ONLY ARCADE submits to Hall of Fame!
  const landingScriptTs = landingRaw
    .split('<script setup lang="ts">')[1]
    .split('</script>')[0]
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
  const landingScriptJs = esbuild.transformSync(landingScriptTs, { loader: 'ts', target: 'es2022' }).code

  const submitted = []
  const store = new Map()
  let mountedCb = null
  const lCtx = vm.createContext({
    ref: v => ({ value: v }),
    computed: fn => ({ get value() { return fn() } }),
    defineAsyncComponent: () => ({}),
    onMounted: cb => { mountedCb = cb },
    onBeforeUnmount: noop,
    useTheme: () => ({ navigationLocked: { value: false } }),
    useLeaderboard: () => ({
      submitScore: (id, s) => submitted.push([id, s]),
      lastSubmission: { value: null },
    }),
    useInputMode: () => ({ hint: a => a }),
    localStorage: {
      getItem: k => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
    },
    ...engine,
  })
  vm.runInContext(landingScriptJs, lCtx)
  const lRun = code => vm.runInContext(code, lCtx)

  // Before onMounted (SSR parity): dailyKey is empty string so SSR never drifts from client clock
  assert.equal(lRun('dailyKey.value'), '')
  mountedCb()
  assert.match(lRun('dailyKey.value'), /^\d{4}-\d{2}-\d{2}$/)

  // 1. Arcade with score > 0 submits to Hall of Fame
  lRun("pickMode('arcade'); onGameStarted(); score.value = 1850; onGameOver()")
  assert.deepEqual(submitted, [['invaders', 1850]])
  assert.equal(store.get('invadersHighScore'), '1850')

  // 2. Arcade with score === 0 never submits
  lRun("onGameRestart(); score.value = 0; onGameOver()")
  assert.equal(submitted.length, 1)

  // 3. Daily Wave NEVER submits to Hall of Fame, saves local daily best instead
  lRun("pickMode('daily'); onGameStarted(); score.value = 4200; onGameOver()")
  assert.equal(submitted.length, 1, 'Daily Wave must NEVER call submitScore')
  const dk = lRun('dailyKey.value')
  assert.equal(store.get(`invadersDailyBest:${dk}`), '4200')

  // 4. Boss Rush NEVER submits to Hall of Fame, saves local rush best instead
  lRun("pickMode('bossRush'); onGameStarted(); score.value = 6100; onGameOver()")
  assert.equal(submitted.length, 1, 'Boss Rush must NEVER call submitScore')
  assert.equal(store.get('invadersBossRushBest'), '6100')
})

test('title screen cycles 3 modes via keyboard, launches each cleanly, and returns to title unparking radio', () => {
  const unparkBefore = radioCalls.unpark
  const { run, emitted } = mountShell(375, 667, 3, 0, 'arcade', '2026-12-26')
  run('beginDemo()')
  emitted.length = 0

  run(`handleKeyDown({ code: 'ArrowRight', repeat: false, target: null, preventDefault(){} })`)
  assert.deepEqual(emitted.find(e => e[0] === 'selectMode'), ['selectMode', 'daily'])

  emitted.length = 0
  run(`handleKeyDown({ code: 'Digit3', repeat: false, target: null, preventDefault(){} })`)
  assert.deepEqual(emitted.find(e => e[0] === 'selectMode'), ['selectMode', 'bossRush'])

  // Start Boss Rush directly -> Iron Dreadnought spawns immediately on wave 1
  run("startGame('bossRush')")
  assert.equal(run('game.mode'), 'bossRush')
  assert.equal(run('game.boss.variant'), 'iron')

  // Start Daily Wave -> custom seeded formation on wave 1
  run("startGame('daily', '2026-12-26')")
  assert.equal(run('game.mode'), 'daily')
  assert.equal(run('game.dailyKey'), '2026-12-26')
  assert.ok(run('game.dailyFormation !== null'))

  // returnToTitle() resets to attract demo, emits title, and unparks radio
  emitted.length = 0
  run('returnToTitle()')
  assert.equal(run('game.started'), false)
  assert.ok(emitted.some(e => e[0] === 'title'))
  assert.ok(radioCalls.unpark > unparkBefore)
})

test('pause suppresses intermission card and wave banner in drawHud so PAUSED card stays clear', () => {
  const { run } = mountShell(375, 667, 3)
  run('evaluateWaveMedals(game); game.waveBannerT = 1.5; game.waveBannerText = "WAVE 2 · SHIELD WALL"')
  run(`
    const origDraw = drawText;
    const seen = [];
    drawText = (_h, txt) => seen.push(txt);
    paused.value = true;
    drawHud({ fillStyle: '', fillRect(){} }, game, 1);
    const duringPause = [...seen];
    seen.length = 0;
    paused.value = false;
    drawHud({ fillStyle: '', fillRect(){} }, game, 1);
    const unpaused = [...seen];
    drawText = origDraw;
    globalThis.__hudCheck = { duringPause, unpaused };
  `)
  assert.equal(run('globalThis.__hudCheck.duringPause.some(t => t.includes("CLEAR") || t.includes("WAVE 2"))'), false)
  assert.equal(run('globalThis.__hudCheck.unpaused.some(t => t.includes("CLEAR"))'), true)
})

test('quick Enter or tap after death cannot restart before deathEmitted (protecting submitScore)', () => {
  const { run } = mountShell()
  run('game.score = 1230; quitToGameOver()')
  assert.equal(run('game.over'), true)
  assert.equal(run('game.deathEmitted'), false)
  // Even after overLockT expires (0.5 s < 0.9 s death delay), Enter and tap must NOT restart yet.
  for (let i = 0; i < 12; i++) run('stepGame(game, 0.05, { left:false, right:false, fire:false, touchX:null })')
  assert.equal(run('game.deathEmitted'), false)
  run(`handleKeyDown({ code: 'Enter', repeat: false, target: null, preventDefault(){} })`)
  run(`handleTouchStart(${event(touch(9, 160))}); handleTouchEnd(${event(touch(9, 160))})`)
  assert.equal(run('game.over'), true)
  assert.equal(run('game.score'), 1230)
  // Once death emits (> 0.9 s), Enter restarts cleanly.
  for (let i = 0; i < 10; i++) run('stepGame(game, 0.05, { left:false, right:false, fire:false, touchX:null })')
  assert.equal(run('game.deathEmitted'), true)
  run(`handleKeyDown({ code: 'Enter', repeat: false, target: null, preventDefault(){} })`)
  assert.equal(run('game.over'), false)
  assert.equal(run('game.score'), 0)
})

test('focusing SoundToggle button does not lock out movement or pause keys, while yielding Enter/Space', () => {
  const { run } = mountShell()
  const btn = '{ tagName: "BUTTON", closest: () => true }'
  const inp = '{ tagName: "INPUT", closest: () => null }'
  // Movement and P still work when a button (like SoundToggle) holds focus.
  run(`handleKeyDown({ code: 'ArrowRight', repeat: false, target: ${btn}, preventDefault(){} })`)
  assert.equal(run('!!keys.ArrowRight'), true)
  run(`handleKeyDown({ code: 'KeyP', repeat: false, target: ${btn}, preventDefault(){} })`)
  assert.equal(run('paused.value'), true)
  run(`handleKeyDown({ code: 'KeyP', repeat: false, target: ${btn}, preventDefault(){} })`)
  assert.equal(run('paused.value'), false)
  // Space/Enter yield to focused button so keyboard activation works.
  run(`game.shots = []; handleKeyDown({ code: 'Space', repeat: false, target: ${btn}, preventDefault(){} })`)
  assert.equal(run('game.shots.length'), 0)
  // Editable inputs block all keys.
  run(`clearInput(); handleKeyDown({ code: 'ArrowLeft', repeat: false, target: ${inp}, preventDefault(){} })`)
  assert.equal(run('!!keys.ArrowLeft'), false)
})
