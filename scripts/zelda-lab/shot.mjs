#!/usr/bin/env node
// Neon Shrine look lab: render the real engine + renderer + world into PNGs
// in headless Chromium, without Nuxt. Snap Chromium: outDir must be a
// non-hidden path under $HOME.
//
//   node scripts/zelda-lab/shot.mjs <outDir> [scene,scene…]
//
// Scenes place the hero somewhere and simulate a moment; see SCENES below.
// Scenes named p-* use the fixture world in fixture.ts (the town's looks:
// cabinets, board, kiosk, terminals, decals, the petter NPC); r-* are the
// real town in the one world.
//
// The game's one view, the paper theatre, draws everything; VIEW=b shows Side B (the CRT side of the tape). CHROME_BIN=<path>
// draws with another browser (the Mac's Chrome, where the GPU draws) instead of chromium-browser.
//
// HERO_COLORS='<HeroColors JSON>' dresses the hero in Mini World's colours
// (render/heroColors.ts); the PNGs then end in -dressed.
//
// HERO_LOOK=<look> gives the hero a look from the NEW LOOK stall
// (render/heroLook.ts): `girl`, `drawn`, a shape as hair/head/bottom
// (`pigtails/bow/dress`) or a HeroLook as JSON; the PNGs then end in -look.
// hero-sheet.mjs draws every frame of a look without a browser.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const [outArg, only] = process.argv.slice(2)
if (!outArg) { console.error('usage: shot.mjs <outDir> [scenes]'); process.exit(2) }
const out = resolve(outArg)
mkdirSync(out, { recursive: true })

const entry = `
import { createRenderer } from ${JSON.stringify(join(repo, 'themes/zelda/render/renderer.ts'))}
import { createGame, stepGame } from ${JSON.stringify(join(repo, 'themes/zelda/engine/index.ts'))}
import { enterMap } from ${JSON.stringify(join(repo, 'themes/zelda/engine/game.ts'))}
import { reveal } from ${JSON.stringify(join(repo, 'themes/zelda/engine/explore.ts'))}
import { WORLD } from ${JSON.stringify(join(repo, 'themes/zelda/world/index.ts'))}
import { NO_INPUT, TOUGH, WARP_TIME } from ${JSON.stringify(join(repo, 'themes/zelda/types.ts'))}
import { spawnEnemy } from ${JSON.stringify(join(repo, 'themes/zelda/engine/spawn.ts'))}
import { LAB } from ${JSON.stringify(join(repo, 'scripts/zelda-lab/fixture.ts'))}
import { parseHeroColors } from ${JSON.stringify(join(repo, 'themes/zelda/render/heroColors.ts'))}
import { DRAWN_LOOK, GIRL_LOOK, parseHeroLook } from ${JSON.stringify(join(repo, 'themes/zelda/render/heroLook.ts'))}
import paperView from ${JSON.stringify(join(repo, 'themes/zelda/render/paper/view.ts'))}
import { setTreeCounts } from ${JSON.stringify(join(repo, 'themes/zelda/render/tree.ts'))}
import { setSpriteOverrides } from ${JSON.stringify(join(repo, 'themes/zelda/render/sheet.ts'))}
// LIFE_FILE=<render/life/<id>.ts>: show that one critter (its default export) in place of the registry.
${process.env.LIFE_FILE ? `import __critter from ${JSON.stringify(resolve(process.env.LIFE_FILE))}\nimport { setLifeCritters } from ${JSON.stringify(join(repo, 'themes/zelda/render/life/index.ts'))}\nsetLifeCritters([__critter])` : ''}
// LIVE=<pack.json> applies the studio's live sprites (render/live.ts) as the site does, before anything is drawn.
${process.env.LIVE ? `setSpriteOverrides(${JSON.stringify(JSON.parse(readFileSync(process.env.LIVE, 'utf8')).sprites)})` : ''}

const q = new URLSearchParams(location.hash.slice(1))
// TREE=<deploys>,<visitors> sets the beach tree's counts (its stage and its fruit; part 17).
if (q.get('tree')) { const [d, v] = q.get('tree').split(',').map(Number); setTreeCounts({ deploys: d, visitors: v }) }
const W = +q.get("w"), H = +q.get("h"), dpr = +(q.get("dpr") || 1), top = +(q.get("top") || 0)
const scene = q.get('scene')
const canvas = document.createElement('canvas')
canvas.style.cssText = 'display:block;width:' + W + 'px;height:' + H + 'px'
document.body.style.cssText = 'margin:0;background:#0b0616;overflow:hidden'
document.body.appendChild(canvas)
// look-<look> (render/looks.ts): the Paperwood drawn in that look, whatever its own says. The land is a copy under the
// id look-<look>:paperwood in a copy of the world.
const lookMatch = /^look-([a-z]+)/.exec(scene)
const lookId = lookMatch ? 'look-' + lookMatch[1] + ':paperwood' : ''
const lookWorld = lookMatch ? { ...WORLD, maps: { ...WORLD.maps, [lookId]: { ...WORLD.maps.paperwood, id: lookId, look: lookMatch[1] } } } : WORLD
const world = scene.startsWith('p-') ? LAB : lookWorld
const s = createGame(world, { seed: 7, at: ['start', 'intro', 'swing', 'pause', 'hutout'].includes(scene) ? { map: 'overworld', entry: 'hut' } : null })
if (scene !== 'hutout') { s.dialog = null; s.mode = 'play'; s.hero.auto = null }
const r = createRenderer(canvas, world)
if (q.get('hero')) r.setHeroColors(parseHeroColors(q.get('hero')))
if (q.get('look')) {
  const a = q.get('look')
  const [hair, head, bottom] = a.split('/')
  r.setHeroLook(a === 'girl' ? GIRL_LOOK : a === 'drawn' ? DRAWN_LOOK : a.startsWith('{') ? parseHeroLook({ ...DRAWN_LOOK, ...JSON.parse(a) }) : parseHeroLook({ ...DRAWN_LOOK, hair, head: head ?? 'band', bottom: bottom ?? 'trousers' }))
}
r.addView('paper', paperView)
r.setView('paper', true)
if (q.get('view') === 'b') s.view = 'iso'
// PARAMS='{"bloom":0.5}' sets an engine's values (viewParams.ts).
if (q.get('params')) r.setParams('paper', JSON.parse(q.get('params')))
r.resize(W, H, dpr, { top, right: 0, bottom: top ? 34 : 0, left: 0 })
const inp = (o) => ({ ...NO_INPUT, ...o })
/** What the steps said (the fight scenes keep a blow's events, to lay its effects on the last frames again). */
const said = []
const run = (n, i = inp({})) => { for (let k = 0; k < n; k++) { const e = stepGame(world, s, 1 / 60, i); said.push(...e); r.onEvents(e) } }
/** Run just before the last frames are drawn (the lab draws 40 frames without stepping: short effects are gone by then). */
let late = null
/** The game steps on through this many of the last frames, with this input (a roll's afterimages need it moving). */
let lateSteps = 0
let lateInput = null
/**
 * The fight lab (real-time combat, the chain, the roll): the hero on the square facing east with a blob in front,
 * and the moment \`moment\` sets up; the blow's effects are laid on again for the last frames.
 */
function fight(moment) {
  give(); go('overworld', 20.5, 17.5, 'right'); run(5)
  const blob = spawnEnemy('lab-blob', 'blob', 21.75, 17.5, 'left', -1)
  blob.hp = 99; blob.maxHp = 99; blob.ai.t = 99
  s.map.enemies.push(blob)
  const A = () => run(1, inp({ aPress: true, a: true }))
  moment(A, blob)
  const blows = said.filter(e => ['hit', 'kill', 'swing', 'roll', 'air', 'touchdown', 'slip'].includes(e.type)).slice(-4)
  late = () => r.onEvents(blows)
}
const ev = []
const give = () => { s.inv.sword = true; s.inv.bombBag = true; s.inv.bombs = 8; s.inv.disc = true; s.inv.selected = 'disc'; s.inv.bits = 123; s.inv.keys = 1; s.hero.maxHp = 10; s.hero.hp = 7 }
const at = (map, x, y, dir = 'down') => { enterMap(WORLD, s, map, Object.keys({}).length ? '' : 'x', ev); s.hero.x = x; s.hero.y = y; s.hero.dir = dir }
function place(map, entryId, dx = 0, dy = 0) { enterMap(world, s, map, entryId, ev); s.hero.x += dx; s.hero.y += dy; s.hero.auto = null }
const put = (map, x, y, dir) => { enterMap(world, s, map, Object.keys({}).length ? '' : 'door', ev); s.hero.x = x; s.hero.y = y; s.hero.dir = dir; s.hero.auto = null }
const ui = { paused: false, reducedMotion: false, touch: q.get('touch') === '1', stick: null, attract: false, cam: null, banner: null, keys: q.get('touch') === '1' ? { a: 'THE SWORD BUTTON', b: 'THE ITEM BUTTON', cycle: 'THE SWAP BUTTON', touch: true } : { a: 'SPACE', b: 'K', cycle: 'Q' } }
// Part 22: a boss room's scene + '-hit' is the same moment with every boss in it flashing (the hurt frame and the
// flash, as a hit leaves them).
const bossHit = /^(boss|l-llama|l-mistral|d-deepseek|d-gemini)-hit$/.test(scene)
// Part 24: 'l-mistral-down' is the lab with the mistral blown out (its down heap and the dizzy stars).
const bossDown = scene === 'l-mistral-down'
switch (bossHit ? scene.slice(0, -4) : bossDown ? 'l-mistral' : scene) {
  case 'start': run(30); break
  // The gates (world/gates.ts): each one's old side, a short way down its road, and the MAP page on the coast with the
  // world's chart beside it.
  case 'g-fell': give(); place('overworld', 'gate-fell', 0, 3); s.hero.dir = 'up'; run(30); break
  case 'g-quarry': give(); place('wildwood', 'gate-quarry', 0, 2); s.hero.dir = 'up'; run(30); break
  case 'g-map': {
    give()
    place('overworld', 'gate-fell', 0, 2)
    reveal(s, 'overworld', 104, 48, { x: 0, y: 0, w: 104, h: 48 })
    s.flags['seen:paperwood'] = true
    run(5)
    ui.paused = true
    ui.page = 'map'
    break
  }
  // Ambient life (render/life/): LIFE=<map>,<x>,<y> puts the hero there with no foes about; LIFE_T=<s> moves the clock.
  case 'life': { give(); const parts = (q.get('at') || 'overworld,30,20').split(','); const ly = parts.pop(), lx = parts.pop(), mp = parts.join(','); go(mp, +lx, +ly, 'down'); s.map.enemies.length = 0; run(10); break }
  case 'look-snow': give(); place(lookId, 'camp', 0, -1); run(30); break
  case 'look-dune': give(); place(lookId, 'camp'); run(30); break
  case 'look-spore': give(); place(lookId, 'camp'); run(30); break
  case 'look-fog': give(); place(lookId, 'camp'); run(30); break
  case 'look-quarry': give(); place(lookId, 'camp'); run(30); break
  case 'look-suburb': give(); place(lookId, 'camp', 0, -1); run(30); break
  case 'intro': s.dialog = { lines: ['KEEPER: THE SUN HAS HUNG ON THE HORIZON FOR THREE NIGHTS. THE STATIC KING TOOK THE SUN PRISM INTO THE OLD NEON SHRINE.'], line: 0, chars: 80, who: 'keeper', after: null }; s.mode = 'dialog'; break
  case 'swing': give(); run(10); r.onEvents(stepGame(WORLD, s, 1/60, inp({ aPress: true, a: true }))); run(5, inp({ a: true })); break
  // Real-time combat: hit 1 of the chain mid-sweep, hit 2 (the backhand), hit 3 (the finisher), the roll, a blow landing.
  case 'swing1': fight(A => { A(); run(5) }); break
  case 'swing2': fight(A => { A(); run(11); A(); run(5) }); break
  case 'swing3': fight(A => { A(); run(11); A(); run(11); A(); run(8) }); break
  case 'roll': fight(() => { s.map.enemies.length = 0; run(1, inp({ rollPress: true, move: { x: 1, y: 0.25 } })); run(3, inp({ move: { x: 1, y: 0.25 } })) }); lateSteps = 6; lateInput = inp({ move: { x: 1, y: 0.25 } }); break
  // The acrobatics and the hop (engine/moves.ts): each caught mid-move; the game steps through the last frames
  // so the afterimages trail.
  case 'm-flip': fight(() => { run(1, inp({ rollPress: true, move: { x: 1, y: 0 } })); run(2); run(1, inp({ aPress: true, a: true })); run(1) }); lateSteps = 6; break
  case 'm-chop': fight((A, blob) => { blob.x += 1; blob.home.x += 1; run(1, inp({ rollPress: true, move: { x: 1, y: 0 } })); run(2); A(); for (let k = 0; k < 40 && !said.some(e => e.type === 'touchdown'); k++) run(1) }); lateSteps = 1; break
  case 'm-back': fight(A => { A(); run(8); run(1, inp({ rollPress: true })); run(2) }); lateSteps = 6; break
  case 'm-comet': fight(A => { A(); run(8); run(1, inp({ rollPress: true })); run(10); A() }); lateSteps = 5; break
  case 'm-tempest': fight((A, blob) => { A(); run(11); A(); run(11); A(); run(10); A(); blob.x = s.hero.x + 1; blob.knock = null }); lateSteps = 8; break
  // HOP: up and away from the foe, still facing it; the HOP CUT springing back in; the cut landing.
  case 'm-hop': fight(() => { s.inv.arts = ['hop']; s.inv.selected = 'hop'; run(1, inp({ bPress: true })); run(8) }); lateSteps = 4; break
  case 'm-hopcut': fight(() => { s.inv.arts = ['hop']; s.inv.selected = 'hop'; run(1, inp({ bPress: true })); run(6); run(1, inp({ aPress: true, a: true })); for (let k = 0; k < 40 && !s.hero.swing; k++) run(1); run(2) }); lateSteps = 2; break
  case 'm-hopcut-hit': fight(() => { s.inv.arts = ['hop']; s.inv.selected = 'hop'; run(1, inp({ bPress: true })); run(6); run(1, inp({ aPress: true, a: true })); for (let k = 0; k < 60 && !said.some(e => e.type === 'hit'); k++) run(1) }); lateSteps = 1; break
  case 'm-slip': fight((A, blob) => { blob.x -= 0.4; run(1, inp({ rollPress: true, move: { x: 1, y: 0 } })); run(3) }); lateSteps = 4; lateInput = inp({ move: { x: 1, y: 0 } }); break
  case 'hit': fight((A, blob) => { A(); for (let k = 0; k < 20 && !said.some(e => e.type === 'hit'); k++) run(1); blob.flash = 0.14 }); break
  case 'kill': fight((A, blob) => { blob.hp = 1; A(); for (let k = 0; k < 20 && !said.some(e => e.type === 'kill'); k++) run(1); run(4) }); break
  case 'market': give(); place('overworld', 'shop', 4, 4); run(20); break
  case 'woods': give(); s.hero.x = 48; s.hero.y = 9; run(40); break
  case 'lake': give(); place('overworld', 'cave', -4, -6); run(30); break
  case 'graves': give(); place('overworld', 'shrine', 0, 7); run(30); break
  case 'shop': give(); place('shop', 'door', 0, -2); run(20); break
  case 'arcade': give(); place('arcade', 'door', 0, -1); run(20); break
  case 'entry': give(); place('shrine', 'start', 0, -2); run(40); break
  case 'hub': give(); place('shrine', 'start', 0, -12); run(5); enterMap; s.zoneIndex = 7; s.zone = { x: 16, y: 24, w: 16, h: 12 }; run(40); break
  case 'crystal': give(); place('shrine', 'start', -14, -13); s.zoneIndex = 6; s.zone = { x: 0, y: 24, w: 16, h: 12 }; run(30); break
  case 'boss': give(); place('shrine', 'start', 0, -37); s.zoneIndex = 1; s.zone = { x: 16, y: 0, w: 16, h: 12 }; run(150); break
  case 'dark': give(); place('shrine', 'start', 16, -30); s.zoneIndex = 5; s.zone = { x: 32, y: 12, w: 16, h: 12 }; run(30); break
  case 'pause': give(); run(10); ui.paused = true; break
  // The MOVES page: a few combos under way, two mastered, the hop learned, in hand and resting.
  case 'moves': give(); s.inv.moves = { triple: 20, flip: 5, backflip: 12, comet: 2, slip: 1, hopcut: 4 }; s.inv.arts = ['hop']; s.inv.selected = 'hop'; s.hero.artCool = { hop: 0.3 }; run(10); ui.paused = true; ui.page = 'moves'; break
  // Before the Keeper has taught it: where to look.
  case 'moves-new': give(); s.inv.moves = { triple: 3 }; run(10); ui.paused = true; ui.page = 'moves'; break
  // The B box with an art resting, and a combo called out over the world.
  // Indoors on a phone held upright, the narrowest MOVES page: the hop, and the widest combos mastered.
  case 'moves-hut': give(); place('hut', 'door', 0, -5.5); s.inv.moves = { triple: 20, flip: 12, spring: 6, slip: 6, hopcut: 10 }; s.inv.arts = ['hop']; s.inv.selected = 'hop'; run(10); ui.paused = true; ui.page = 'moves'; break
  case 'm-hud': give(); s.inv.arts = ['hop']; s.inv.selected = 'hop'; run(10); s.hero.artCool = { hop: 0.35 }; r.onEvents([{ type: 'move', id: 'hopcut', n: 1, first: true, mastered: false }]); run(5); break
  case 'hut': give(); place('hut', 'door', 0, -5.5); s.hero.dir = 'up'; run(5); break
  case 'hutout': run(12); break
  case 'hutfront': give(); place('overworld', 'hut', 0, 1.5); run(10); break
  case 'p-plaza': run(20); break
  case 'p-kiosk': s.hero.x = 8.5; s.hero.y = 13.5; s.hero.dir = 'up'; run(5); break
  case 'p-sign': s.hero.x = 23.5; s.hero.y = 13.5; s.hero.dir = 'up'; run(5); break
  case 'p-term': s.hero.x = 12.5; s.hero.y = 13.5; s.hero.dir = 'up'; run(5); break
  case 'p-door': s.hero.x = 24.5; s.hero.y = 5.6; s.hero.dir = 'up'; run(5); break
  case 'p-arcade': put('parcade', 7.5, 5.5, 'up'); run(5); break
  case 'p-back': put('parcade', 12.5, 3.6, 'right'); run(5); break
  case 'p-board': put('parcade', 9.5, 2.5, 'up'); run(5); break
  case 'p-hangar': put('parcade', 15.5, 1.6, 'up'); run(5); break
  case 'p-home': put('home', 7.5, 2.5, 'up'); run(5); break
  case 'p-exit': put('parcade', 7.5, 5.5, 'up'); s.mode = 'exit'; s.warp = { t: WARP_TIME, to: '', entry: '', swapped: false }; break
  case 'p-reduced': ui.reducedMotion = true; run(20); break
  case 'r-plaza': run(20); break
  // Part 9's light stills, in the open square (r-plaza stays where the reference stills are pinned).
  case 'r-square': go('overworld', 20.5, 17.5, 'up'); run(20); break
  case 'r-lamp': go('overworld', 18.5, 12.6, 'up'); run(20); break
  case 'r-wall': go('overworld', 14.5, 10.2, 'up'); run(20); break
  case 'r-stall': go('overworld', 31.5, 16.5, 'up'); run(20); break
  // A blob and a spitter beside the hero (part 19: the figures in isometric pixel art). r-foehit: the blob mid-hit and
  // the spitter hurt (both flashing white on the frame drawn), the spitter walking east.
  // The pilot cast of part 19 in two rows on the square, the front row facing as drawn, the back row mirrored,
  // a blob and spitters walking the four ways at the end of the rows: the figures side by side in the view's light.
  case 'r-cast': {
    go('overworld', 20.5, 19.5, 'up'); run(2)
    const looks = ['keeper', 'vendor', 'kid', 'barmaid', 'guard', 'petter', 'robot', 'cat', 'hippie', 'smoker', 'guitar', 'sleeper', 'twirler']
    s.map.npcs.length = 0
    looks.forEach((look, i) => {
      for (const row of [0, 1]) s.map.npcs.push({ id: 'cast' + i + row, look, x: 14.5 + i * 1.1, y: 16.2 + row * 1.6, dir: row ? 'left' : 'down', home: { x: 0, y: 0 }, wander: false, t: 0, vx: 0, vy: 0 })
    })
    const foes = s.map.enemies.filter(e => e.kind === 'spitter').slice(0, 4)
    const b = s.map.enemies.find(e => e.kind === 'blob')
    for (const e of s.map.enemies) if (e !== b && !foes.includes(e)) { e.x = -50; e.y = -50 }
    if (b) { b.x = 13.2; b.y = 16.4 }
    ;['down', 'right', 'up', 'left'].forEach((d, i) => { const e = foes[i]; if (e) { e.x = 13.2 + (i % 2) * 1.2; e.y = 17.8 + Math.floor(i / 2) * 1.3; e.dir = d; e.ai.tell = 0 } })
    s.hero.x = 20.5; s.hero.y = 20.2
    break
  }
  case 'r-foes': case 'r-foehit': {
    give(); go('overworld', 20.5, 17.5, 'up'); run(2)
    const hx = s.hero.x, hy = s.hero.y
    const b = s.map.enemies.find(e => e.kind === 'blob'), sp = s.map.enemies.find(e => e.kind === 'spitter')
    const sp2 = s.map.enemies.filter(e => e.kind === 'spitter')[1]
    if (b) { b.x = hx - 1.6; b.y = hy + 0.4; b.ai.mode = 'wait'; b.ai.t = 9 }
    if (sp) { sp.x = hx + 1.7; sp.y = hy + 0.2; sp.dir = 'right'; sp.ai.mode = 'walk'; sp.ai.t = 9; sp.ai.tell = 0 }
    if (sp2) { sp2.x = hx + 0.2; sp2.y = hy - 1.6; sp2.dir = 'up'; sp2.ai.mode = 'walk'; sp2.ai.t = 9; sp2.ai.tell = 0 }
    for (const e of s.map.enemies) if (e !== b && e !== sp && e !== sp2) { e.x = -50; e.y = -50 }
    if (scene === 'r-foehit') { if (b) b.flash = 0.3; if (sp) { sp.flash = 0.3 } }
    break
  }
  // Part 20's foe groups beside the hero, the rest of each room's foes sent away; -hit: every one flashing white on
  // the frame drawn. The town's (sentry, dasher, zapper, bat), the shrine's (skull, eye, knight, bat; the skull
  // mid-hop), the labs' (hound, drone, the hound's tell). The ghost and the Wildwood's people in two rows on the
  // square (f-cast), as r-cast does the pilot's.
  case 'f-town': case 'f-townhit': case 'f-shrine': case 'f-shrinehit': case 'f-lab': case 'f-labhit': {
    const grp = scene.replace('hit', '')
    if (grp === 'f-town') { give(); go('overworld', 20.5, 17.5, 'up') }
    else if (grp === 'f-shrine') { give(); place('shrine', 'start', 0, -2); s.hero.dir = 'up' }
    else { wild(true); go('lab1', 23.5, 31.5, 'up') }
    run(2)
    // (The blade stands in no room of the world; the shrine's group borrows one so its drawing is seen.)
    const kinds = { 'f-town': ['sentry', 'dasher', 'zapper', 'bat'], 'f-shrine': ['skull', 'eye', 'knight', 'bat', 'blade'], 'f-lab': ['hound', 'drone', 'hound', 'bat'] }[grp]
    const spots = [[-1.7, 0.3, 'right'], [1.7, 0.2, 'down'], [-0.6, -1.9, 'up'], [1.3, -1.6, 'left'], [-2.2, -1.3, 'down']]
    const hx = s.hero.x, hy = s.hero.y
    const picked = []
    kinds.forEach((k, i) => {
      let e = s.map.enemies.find(o => o.kind === k && !picked.includes(o))
      if (!e) {
        e = { id: 'lab.' + k + i, kind: k, x: 0, y: 0, r: 0.4, hp: 2, maxHp: 2, dir: 'down', cell: 0, invuln: 0, stun: 0, knock: null, ai: { mode: 'idle', t: 9, tell: 0 }, home: { x: hx, y: hy }, dead: false, flash: 0 }
        s.map.enemies.push(e)
      }
      e.dead = false; e.cell = s.zoneIndex
      picked.push(e)
      const [dx, dy, d] = spots[i]
      e.x = hx + dx; e.y = hy + dy; e.dir = d; e.ai.t = 9; e.ai.tell = 0; e.stun = 0
      if (k === 'skull') { e.ai.mode = 'hop'; e.ai.t = 0.17 }
      if (k === 'hound' && i === 2) { e.ai.mode = 'tell' }
      else if (k !== 'skull' && k !== 'bat' && k !== 'eye') e.ai.mode = 'walk'
    })
    for (const e of s.map.enemies) if (!picked.includes(e)) { e.x = -50; e.y = -50 }
    if (scene.endsWith('hit')) for (const e of picked) e.flash = 0.3
    break
  }
  // Tough foes (docs/games/neon-shrine.md "Tough foes"). tough-<skin>: one skin on open ground. The first row, left
  // to right: bar full, half, nearly empty, telling (white, as under reduced motion), open (gold), stunned. The
  // second: the same foe facing down, up, left and right, each telling its bar's height apart.
  case 'tough-sentry': case 'tough-hound': {
    const [map, x, y, kind] = ['overworld', 60.5, 35.5, scene.slice('tough-'.length)]
    give(); go(map, x, y, 'up'); run(2)
    s.map.enemies.length = 0; s.map.npcs.length = 0
    ui.reducedMotion = true
    const stand = (row, i, n) => {
      const d = (i - (n - 1) / 2) * 1.7, back = row ? 1.2 : 3.2
      return { x: x + d, y: y - back }
    }
    const foe = (id, at, dir, share, mode, over = {}) => {
      const e = spawnEnemy(id, kind, at.x, at.y, dir, s.zoneIndex)
      e.tough = true; e.maxHp = kind === 'sentry' ? TOUGH.hp.sentry : TOUGH.hp.hound; e.hp = Math.max(1, Math.round(e.maxHp * share))
      e.ai.mode = mode; e.ai.t = 9; Object.assign(e, over); s.map.enemies.push(e); return e
    }
    const walk = kind === 'sentry' ? 'stalk' : 'prowl'
    const open = kind === 'sentry' ? 'spent' : 'rest'
    foe('full', stand(0, 0, 6), 'down', 1, walk)
    foe('half', stand(0, 1, 6), 'down', 0.5, walk)
    foe('low', stand(0, 2, 6), 'down', 0, walk)
    foe('tell', stand(0, 3, 6), 'down', 0.75, 'tell').ai.tell = 0.4
    foe('open', stand(0, 4, 6), 'down', 0.6, open)
    foe('stun', stand(0, 5, 6), 'down', 0.6, walk, { stun: 1 })
    ;['down', 'up', 'left', 'right'].forEach((dir, i) => foe(dir, stand(1, i, 4), dir, 1, walk))
    s.hero.x = x; s.hero.y = y + 0.3
    break
  }
  case 'f-cast': {
    go('overworld', 20.5, 19.5, 'up'); run(2)
    const looks = ['ghost', 'luna', 'mossa', 'dusty', 'toby', 'max', 'owl']
    s.map.npcs.length = 0
    looks.forEach((look, i) => {
      for (const row of [0, 1]) s.map.npcs.push({ id: 'cast' + i + row, look, x: 16.5 + i * 1.3, y: 16.2 + row * 1.6, dir: row ? 'left' : 'down', home: { x: 0, y: 0 }, wander: false, t: 0, vx: 0, vy: 0 })
    })
    for (const e of s.map.enemies) { e.x = -50; e.y = -50 }
    s.hero.x = 20.5; s.hero.y = 20.2
    break
  }
  case 'r-fountain': go('overworld', 20.5, 16.2, 'up'); run(20); break
  // The NEW LOOK stall east of the fountain: at its counter, and walking up to it from the square.
  case 'r-look': s.hero.x = 31.5; s.hero.y = 14.5; s.hero.dir = 'up'; run(5); break
  case 'r-lookwalk': s.hero.x = 27.5; s.hero.y = 15.5; s.hero.dir = 'right'; run(8, inp({ move: { x: 1, y: 0 } })); break
  // The newsstand on the coast road: from beside it (the roof's neon in the clear) and at its counter (the label up).
  case 'r-kiosk': s.hero.x = 18.5; s.hero.y = 26.5; s.hero.dir = 'left'; run(20); break
  case 'r-kioskat': s.hero.x = 15.5; s.hero.y = 26.5; s.hero.dir = 'up'; run(5); break
  case 'r-kata': s.hero.x = 35.5; s.hero.y = 7.5; s.hero.dir = 'up'; run(5); break
  case 'r-library-out': s.hero.x = 27.5; s.hero.y = 8.5; s.hero.dir = 'up'; run(20); break
  case 'r-library': place('library', 'door'); run(20); break
  case 'r-library-globe': place('library', 'carmen'); run(15); break
  case 'r-library-dyrewow': place('library', 'dyrewow'); run(15); break
  case 'r-library-primer': place('library', 'primer'); run(15); break
  case 'r-library-draw': place('library', 'draw'); run(15); break
  case 'r-road': s.hero.x = 39.5; s.hero.y = 26.5; s.hero.dir = 'right'; run(20); break
  case 'r-beach': s.hero.x = 29.5; s.hero.y = 28.5; s.hero.dir = 'down'; run(40); break
  // By the beach tree on the coast road (part 17).
  case 'r-tree': s.hero.x = 25.8; s.hero.y = 27.2; s.hero.dir = 'up'; run(40); break
  case 'r-jam': s.hero.x = 25.5; s.hero.y = 31.5; s.hero.dir = 'up'; run(40); break
  case 'r-sword': give(); run(20); break
  // Part 21: the hero mid-swing on the square (the blade's art), and the hero hurt (the flash and the hurt frame).
  case 'r-swing': give(); go('overworld', 20.5, 17.5, 'down'); run(20); r.onEvents(stepGame(world, s, 1 / 60, inp({ aPress: true, a: true }))); run(5, inp({ a: true })); break
  case 'r-hurt': give(); go('overworld', 20.5, 17.5, 'down'); run(20); s.hero.act = 'hurt'; s.hero.actT = 0.05; s.hero.invuln = 0.9; s.hero.vx = 0; s.hero.vy = 0; break
  case 'r-rich': give(); s.inv.bits = 4321; run(20); break
  case 'r-arcade': place('arcade', 'door'); run(20); break
  // The VIP room: a counter that turns a corner, the back bar, the velvet floor.
  case 'r-vip': place('vip', 'door', 0, -3); run(20); break
  // The fence round Horizon Lab, where it turns a corner.
  case 'w-fence': wild(true); go('wildwood', 47.5, 25.5, 'up'); run(30); break
  case 'r-fighter': place('arcade', 'pizzarescue'); run(5); break
  case 'r-nova': place('arcade', 'nova'); run(5); break
  case 'r-horizon': place('arcade', 'horizon'); run(5); break
  case 'r-etene': place('arcade', 'etene'); run(5); break
  case 'r-home': place('home', 'door'); run(20); break
  case 'r-desk': place('home', 'door', -2, -4); s.hero.dir = 'left'; run(5); break
  case 'r-console': place('home', 'login'); run(5); break
  // The Wildwood and Project Horizon's labs (w-* outdoors, l-* Horizon Lab, d-* the Deep Lab, i-* rooms)
  case 'w-shore': wild(); go('wildwood', 76.5, 38.5, 'left'); run(30); break
  case 'w-camp': wild(true); go('wildwood', 50.5, 38.5, 'up'); run(60, inp({ move: { x: 0.01, y: 0 } })); run(30); break
  case 'w-lab': wild(true); go('wildwood', 52.5, 24.5, 'up'); run(30); break
  // Part 23's sorting stills: the hero behind and in front of the drawn van, a DJ booth and a lab tank.
  case 'w-van-back': wild(); go('wildwood', 50.2, 22.55, 'down'); run(4); break
  case 'w-van-front': wild(); go('wildwood', 50.2, 24.45, 'up'); run(4); break
  case 'r-sofa-back': place('home', 'door'); s.hero.x = 7.5; s.hero.y = 2.62; s.hero.dir = 'down'; run(4); break
  case 'r-sofa-front': place('home', 'door'); s.hero.x = 7.5; s.hero.y = 4.3; s.hero.dir = 'up'; run(4); break
  case 'r-booth-back': s.hero.x = 25.4; s.hero.y = 29.45; s.hero.dir = 'down'; run(4); break
  case 'r-booth-front': s.hero.x = 25.4; s.hero.y = 31.25; s.hero.dir = 'up'; run(4); break
  case 'l-tank-back': case 'l-tank-front': {
    // The lab tank nearest the llama room's door, from the map's own tiles: the hero just north of it, or just south.
    wild(true); go('lab1', 40.5, 9.5, 'up'); run(2)
    const m = s.map; let best = null
    for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i] === 'I') { const x = i % m.w, y = Math.floor(i / m.w); const d = Math.hypot(x - 40, y - 9); if (!best || d < best.d) best = { x, y, d } }
    s.hero.x = best.x + 0.5; s.hero.y = scene === 'l-tank-back' ? best.y - 0.05 : best.y + 1.25; s.hero.dir = scene === 'l-tank-back' ? 'down' : 'up'; run(4); break
  }
  case 'w-grove': wild(true); go('wildwood', 39.5, 9.5, 'up'); run(30); break
  case 'w-brambles': wild(); go('wildwood', 37.5, 36.5, 'up'); run(30); break
  case 'w-ravine': wild(true); s.inv.hook = true; s.inv.selected = 'hook'; go('wildwood', 32.5, 37.5, 'left'); run(10); r.onEvents(stepGame(world, s, 1 / 60, inp({ bPress: true }))); run(12); break
  case 'w-radio': wild(true); go('wildwood', 56.5, 9.5, 'right'); run(30); break
  case 'w-deep': wild(true); go('wildwood', 12.5, 20.5, 'up'); run(30); break
  case 'i-mossa': wild(); go('mossa', 5.5, 5.5, 'up'); run(20); break
  case 'i-radio': wild(); go('radio', 4.5, 5.5, 'up'); run(20); break
  case 'l-lobby': wild(true); go('lab1', 23.5, 31.5, 'up'); run(30); break
  case 'l-dark': wild(true); go('lab1', 7.5, 30.5, 'up'); run(30); break
  case 'l-psi': wild(true); go('lab1', 34.5, 20.5, 'right'); run(10); r.onEvents(stepGame(world, s, 1 / 60, inp({ aPress: true, a: true }))); run(8); break
  case 'l-llama': wild(true); go('lab1', 40.5, 9.5, 'up'); run(100); break
  case 'l-mistral': wild(true); s.inv.hook = true; go('lab1', 23.5, 9.5, 'up'); run(160); break
  case 'l-vault': wild(true); s.inv.hook = true; s.inv.selected = 'hook'; go('lab1', 7.5, 8.5, 'up'); run(5); r.onEvents(stepGame(world, s, 1 / 60, inp({ bPress: true }))); run(9); break
  case 'l-b1': wild(true); s.flags['crystal:lab1'] = true; go('lab1b', 30.5, 29.5, 'left'); run(30); break
  case 'd-room11': wild(true); go('deep1', 7.5, 4.5, 'up'); run(90); break
  case 'd-hall': wild(true); go('deep1', 23.5, 21.5, 'up'); run(30); break
  case 'd-deepseek': wild(true); s.inv.hook = true; go('deep1', 39.5, 19.5, 'up'); run(150); break
  case 'd-vines': wild(true); s.inv.arc = true; go('deep1', 7.5, 28.5, 'left'); run(10); r.onEvents(stepGame(world, s, 1 / 60, inp({ aPress: true, a: true }))); run(4); break
  case 'd-gemini': wild(true); s.inv.arc = true; go('deep2', 23.5, 10.5, 'up'); run(140); break
  // Part 22: the troll by the broken bridge (the hero just south of him).
  case 'w-troll': wild(); go('wildwood', 35.5, 38.5, 'up'); run(30); break
  case 'd-gate': wild(true); s.inv.arc = true; s.flags.gemini = true; s.flags.gateShut = true; go('deep2', 23.5, 8.5, 'up'); run(20); break
}
if (bossHit) for (const e of s.map.enemies) if (['king', 'llama', 'mistral', 'deepseek', 'gemini'].includes(e.kind)) e.flash = 0.3
if (bossDown) for (const e of s.map.enemies) if (e.kind === 'mistral') { e.ai.mode = 'down'; e.ai.t = 9 }
// DAY=sun|noon|night|dawn: a solved save's running hour, as steady.mjs --day (without it the eternal dusk).
if (q.get('day')) { s.inv.prism = true; s.daytime = { sun: 500, noon: 580, night: 230, dawn: 400 }[q.get('day')] }
function wild(luna = false) {
  give(); s.inv.hook = true; s.hero.hp = s.hero.maxHp
  for (const f of ['intro', 'llama.met', 'mistral.met', 'deepseek.met', 'gemini.met', 'room11', 'mistral.told']) s.flags[f] = true
  if (luna) s.flags.luna = true
}
function go(map, x, y, dir) { enterMap(world, s, map, '', ev, { x, y }); s.hero.dir = dir; s.hero.auto = null; s.mode = 'play'; s.dialog = null }
// Several frames so fades (exit labels) settle and the clock moves.
;(async () => {
  if (q.get('t')) r.draw(s, ui, +q.get('t'))
  const frames = +(q.get('frames') || 40)
  for (let k = 0; k < frames; k++) {
    if (k === frames - 2 && late) late()
    if (k >= frames - lateSteps) run(1, lateInput ?? inp({}))
    r.draw(s, ui, 1 / 60)
  }
  // For a lab page that wants to go on drawing (timing a view, filming a turn).
  window.__lab = { r, s, ui, world, step: (n = 1, i = inp({})) => run(n, i), inp }
  document.title = 'ready'
})()
`
const entryFile = join(out, '_entry.ts')
writeFileSync(entryFile, entry)
const bundle = join(out, '_bundle.js')
esbuild.buildSync({ entryPoints: [entryFile], bundle: true, outfile: bundle, format: 'iife', logLevel: 'error' })
const html = join(out, '_shot.html')
writeFileSync(html, `<!doctype html><meta charset="utf-8"><body><script src="${bundle}"></script>`)

const SHOTS = [
  ['start-1440', 'start', 1440, 900, 1, 0],
  ['start-390', 'start', 390, 844, 3, 0],
  ['swing-1440', 'swing', 1440, 900, 1, 0],
  // Real-time combat.
  ['swing1-1280', 'swing1', 1280, 800, 1, 0],
  ['swing2-1280', 'swing2', 1280, 800, 1, 0],
  ['swing3-1280', 'swing3', 1280, 800, 1, 0],
  ['roll-1280', 'roll', 1280, 800, 1, 0],
  ['hit-1280', 'hit', 1280, 800, 1, 0],
  ['moves-1280', 'moves', 1280, 800, 1, 0],
  ['moves-390', 'moves', 390, 844, 3, 0],
  ['moves-667', 'moves', 667, 375, 2, 0],
  ['moves-new-667', 'moves-new', 667, 375, 2, 0],
  ['moves-hut-390', 'moves-hut', 390, 844, 3, 0],
  ['moves-hut-414', 'moves-hut', 414, 896, 2, 0],
  ['m-hud-1280', 'm-hud', 1280, 800, 1, 0],
  ['m-hud-390', 'm-hud', 390, 844, 3, 0],
  ...['m-flip', 'm-chop', 'm-back', 'm-comet', 'm-tempest', 'm-hop', 'm-hopcut', 'm-hopcut-hit', 'm-slip'].map(m => [`${m}-1280`, m, 1280, 800, 1, 0]),
  ['kill-1280', 'kill', 1280, 800, 1, 0],
  ['hit-375', 'hit', 375, 667, 2, 0],
  ['intro-390', 'intro', 390, 844, 3, 0],
  ['market-1440', 'market', 1440, 900, 1, 0],
  ['woods-1440', 'woods', 1440, 900, 1, 0],
  ['lake-1440', 'lake', 1440, 900, 1, 0],
  ['graves-1440', 'graves', 1440, 900, 1, 0],
  ['shop-1440', 'shop', 1440, 900, 1, 0],
  ['arcade-667', 'arcade', 667, 375, 2, 0],
  ['entry-1440', 'entry', 1440, 900, 1, 0],
  ['hub-1440', 'hub', 1440, 900, 1, 0],
  ['crystal-1440', 'crystal', 1440, 900, 1, 0],
  ['boss-1440', 'boss', 1440, 900, 1, 0],
  ['dark-667', 'dark', 667, 375, 2, 0],
  ['pause-1440', 'pause', 1440, 900, 1, 0],
  ['hut-1280', 'hut', 1280, 800, 1, 0],
  ['hutout-1280', 'hutout', 1280, 800, 1, 0],
  ['hutfront-390', 'hutfront', 390, 844, 3, 0],
  ['p-plaza-1280', 'p-plaza', 1280, 800, 1, 0],
  ['p-plaza-390', 'p-plaza', 390, 844, 3, 0],
  ['p-kiosk-1280', 'p-kiosk', 1280, 800, 1, 0],
  ['p-sign-390', 'p-sign', 390, 844, 3, 0],
  ['p-term-1280', 'p-term', 1280, 800, 1, 0],
  ['p-door-1280', 'p-door', 1280, 800, 1, 0],
  ['p-arcade-1280', 'p-arcade', 1280, 800, 1, 0],
  ['p-arcade-390', 'p-arcade', 390, 844, 3, 0],
  ['p-back-1280', 'p-back', 1280, 800, 1, 0],
  ['p-board-1280', 'p-board', 1280, 800, 1, 0],
  ['p-hangar-390', 'p-hangar', 390, 844, 3, 0],
  ['p-home-1280', 'p-home', 1280, 800, 1, 0],
  ['p-exit-1280', 'p-exit', 1280, 800, 1, 0],
  ['p-reduced-1280', 'p-reduced', 1280, 800, 1, 0],
  ['shop-390', 'shop', 390, 844, 3, 0],
  ['r-plaza-1280', 'r-plaza', 1280, 800, 1, 0],
  ['r-square-1280', 'r-square', 1280, 800, 1, 0],
  ['r-lamp-1280', 'r-lamp', 1280, 800, 1, 0],
  ['r-wall-1280', 'r-wall', 1280, 800, 1, 0],
  ['r-stall-1280', 'r-stall', 1280, 800, 1, 0],
  ['r-foes-1280', 'r-foes', 1280, 800, 1, 0],
  ['r-cast-1280', 'r-cast', 1280, 800, 1, 0],
  ['r-foehit-1280', 'r-foehit', 1280, 800, 1, 0],
  ['f-cast-1280', 'f-cast', 1280, 800, 1, 0],
  ...['sentry', 'hound'].map(n => [`tough-${n}`, `tough-${n}`, 1280, 800, 1, 0]),
  ['f-town-1280', 'f-town', 1280, 800, 1, 0],
  ['f-townhit-1280', 'f-townhit', 1280, 800, 1, 0],
  ['f-shrine-1280', 'f-shrine', 1280, 800, 1, 0],
  ['f-shrinehit-1280', 'f-shrinehit', 1280, 800, 1, 0],
  ['f-lab-1280', 'f-lab', 1280, 800, 1, 0],
  ['f-labhit-1280', 'f-labhit', 1280, 800, 1, 0],
  ['r-fountain-1280', 'r-fountain', 1280, 800, 1, 0],
  ['r-plaza-390', 'r-plaza', 390, 844, 3, 0],
  ['r-plaza-412', 'r-plaza', 412, 915, 2.625, 0],
  ['r-look-1280', 'r-look', 1280, 800, 1, 0],
  ['r-look-390', 'r-look', 390, 844, 3, 0],
  ['r-lookwalk-1280', 'r-lookwalk', 1280, 800, 1, 0],
  ['r-kiosk-1280', 'r-kiosk', 1280, 800, 1, 0],
  ['r-kiosk-390', 'r-kiosk', 390, 844, 3, 0],
  ['r-kioskat-1280', 'r-kioskat', 1280, 800, 1, 0],
  ['r-kata-1280', 'r-kata', 1280, 800, 1, 0],
  ['r-kata-390', 'r-kata', 390, 844, 3, 0],
  ['r-library-out-1280', 'r-library-out', 1280, 800, 1, 0],
  ['r-library-1280', 'r-library', 1280, 800, 1, 0],
  ['r-library-390', 'r-library', 390, 844, 3, 0],
  ['r-library-globe-1280', 'r-library-globe', 1280, 800, 1, 0],
  ['r-library-dyrewow-1280', 'r-library-dyrewow', 1280, 800, 1, 0],
  ['r-library-primer-1280', 'r-library-primer', 1280, 800, 1, 0],
  ['r-library-draw-1280', 'r-library-draw', 1280, 800, 1, 0],
  ['r-library-draw-390', 'r-library-draw', 390, 844, 3, 0],
  ['r-road-1280', 'r-road', 1280, 800, 1, 0],
  ['r-road-390', 'r-road', 390, 844, 3, 0],
  ['r-beach-1280', 'r-beach', 1280, 800, 1, 0],
  ['r-beach-390', 'r-beach', 390, 844, 3, 0],
  ['r-tree-1280', 'r-tree', 1280, 800, 1, 0],
  ['r-tree-390', 'r-tree', 390, 844, 3, 0],
  ['r-jam-1280', 'r-jam', 1280, 800, 1, 0],
  ['r-sword-1280', 'r-sword', 1280, 800, 1, 0],
  ['r-swing-1280', 'r-swing', 1280, 800, 1, 0],
  ['r-hurt-1280', 'r-hurt', 1280, 800, 1, 0],
  ['r-sword-390', 'r-sword', 390, 844, 3, 0],
  ['r-rich-390', 'r-rich', 390, 844, 3, 0],
  ['r-rich-1280', 'r-rich', 1280, 800, 1, 0],
  // Installed web app on an iPhone: the status bar over the top, the home bar under the bottom.
  ['r-sword-app-390', 'r-sword', 390, 844, 3, 47],
  ['intro-app-390', 'intro', 390, 844, 3, 47],
  ['r-arcade-1280', 'r-arcade', 1280, 800, 1, 0],
  ['r-vip-1280', 'r-vip', 1280, 800, 1, 0],
  ['w-fence-1280', 'w-fence', 1280, 800, 1, 0],
  ['r-arcade-390', 'r-arcade', 390, 844, 3, 0],
  ['r-fighter-1280', 'r-fighter', 1280, 800, 1, 0],
  ['r-fighter-390', 'r-fighter', 390, 844, 3, 0],
  ['r-nova-1280', 'r-nova', 1280, 800, 1, 0],
  ['r-nova-390', 'r-nova', 390, 844, 3, 0],
  ['r-horizon-1280', 'r-horizon', 1280, 800, 1, 0],
  ['r-horizon-390', 'r-horizon', 390, 844, 3, 0],
  ['r-etene-1280', 'r-etene', 1280, 800, 1, 0],
  ['r-etene-390', 'r-etene', 390, 844, 3, 0],
  ['r-home-1280', 'r-home', 1280, 800, 1, 0],
  ['r-home-390', 'r-home', 390, 844, 3, 0],
  ['r-console-1280', 'r-console', 1280, 800, 1, 0],
  ['r-console-375', 'r-console', 375, 667, 2, 0],
  ['w-shore-1280', 'w-shore', 1280, 800, 1, 0],
  ['w-camp-1280', 'w-camp', 1280, 800, 1, 0],
  ['w-lab-1280', 'w-lab', 1280, 800, 1, 0],
  ['w-van-back-1280', 'w-van-back', 1280, 800, 1, 0],
  ['w-van-front-1280', 'w-van-front', 1280, 800, 1, 0],
  ['r-sofa-back-1280', 'r-sofa-back', 1280, 800, 1, 0],
  ['r-sofa-front-1280', 'r-sofa-front', 1280, 800, 1, 0],
  ['r-booth-back-1280', 'r-booth-back', 1280, 800, 1, 0],
  ['r-booth-front-1280', 'r-booth-front', 1280, 800, 1, 0],
  ['l-tank-back-1280', 'l-tank-back', 1280, 800, 1, 0],
  ['l-tank-front-1280', 'l-tank-front', 1280, 800, 1, 0],
  ['w-radio-1280', 'w-radio', 1280, 800, 1, 0],
  ['w-grove-1280', 'w-grove', 1280, 800, 1, 0],
  ['w-brambles-1280', 'w-brambles', 1280, 800, 1, 0],
  ['w-ravine-1280', 'w-ravine', 1280, 800, 1, 0],
  ['w-deep-1280', 'w-deep', 1280, 800, 1, 0],
  ['i-mossa-1280', 'i-mossa', 1280, 800, 1, 0],
  ['i-radio-1280', 'i-radio', 1280, 800, 1, 0],
  ['l-lobby-1280', 'l-lobby', 1280, 800, 1, 0],
  ['l-dark-1280', 'l-dark', 1280, 800, 1, 0],
  ['l-psi-1280', 'l-psi', 1280, 800, 1, 0],
  ['l-llama-1280', 'l-llama', 1280, 800, 1, 0],
  ['l-mistral-1280', 'l-mistral', 1280, 800, 1, 0],
  ['l-vault-1280', 'l-vault', 1280, 800, 1, 0],
  ['l-b1-1280', 'l-b1', 1280, 800, 1, 0],
  ['d-room11-1280', 'd-room11', 1280, 800, 1, 0],
  ['d-hall-1280', 'd-hall', 1280, 800, 1, 0],
  ['d-deepseek-1280', 'd-deepseek', 1280, 800, 1, 0],
  ['d-vines-1280', 'd-vines', 1280, 800, 1, 0],
  ['d-gemini-1280', 'd-gemini', 1280, 800, 1, 0],
  ['d-gate-1280', 'd-gate', 1280, 800, 1, 0],
  ['w-camp-390', 'w-camp', 390, 844, 3, 0],
  // Part 22: the bosses hurt, and the troll.
  ['boss-hit-1440', 'boss-hit', 1440, 900, 1, 0],
  ['l-llama-hit-1280', 'l-llama-hit', 1280, 800, 1, 0],
  ['l-mistral-hit-1280', 'l-mistral-hit', 1280, 800, 1, 0],
  ['l-mistral-down-1280', 'l-mistral-down', 1280, 800, 1, 0],
  ['d-deepseek-hit-1280', 'd-deepseek-hit', 1280, 800, 1, 0],
  ['d-gemini-hit-1280', 'd-gemini-hit', 1280, 800, 1, 0],
  ['w-troll-1280', 'w-troll', 1280, 800, 1, 0],
  // The same places at the size the views are judged at.
  ['shop-1280', 'shop', 1280, 800, 1, 0],
  ['shop-390', 'shop', 390, 844, 3, 0],
  // A retina monitor.
  ['r-plaza-1280x2', 'r-plaza', 1280, 800, 2, 0],
  ['d-room11-1280x2', 'd-room11', 1280, 800, 2, 0],
  ['r-beach-1280x2', 'r-beach', 1280, 800, 2, 0],
  // (An upright phone.)
  ['r-square-390', 'r-square', 390, 844, 3, 0],
  ['w-grove-390', 'w-grove', 390, 844, 3, 0],
  ['entry-390', 'entry', 390, 844, 3, 0],
  ['graves-1280', 'graves', 1280, 800, 1, 0],
  ['lake-1280', 'lake', 1280, 800, 1, 0],
  ['d-room11-390', 'd-room11', 390, 844, 3, 0],
  ['life', 'life', 1280, 800, 1, 0],
  ['life-390', 'life', 390, 844, 2, 0],
  ...['fell', 'quarry'].map(g => [`g-${g}`, `g-${g}`, 1280, 800, 1, 0]),
  ['g-map', 'g-map', 1280, 800, 1, 0],
  ['g-map-390', 'g-map', 390, 844, 2, 0],
  ...['snow', 'dune', 'spore', 'fog', 'quarry', 'suburb'].flatMap(l => [
    [`look-${l}`, `look-${l}`, 1280, 800, 1, 0], [`look-${l}-390`, `look-${l}`, 390, 844, 2, 0],
  ]),
]
const want = only ? new Set(only.split(',')) : null
const hero = (process.env.HERO_COLORS ? `&hero=${encodeURIComponent(process.env.HERO_COLORS)}` : '') + (process.env.HERO_LOOK ? `&look=${encodeURIComponent(process.env.HERO_LOOK)}` : '')
const view = (process.env.DAY ? `&day=${process.env.DAY}` : '') + (process.env.TREE ? `&tree=${process.env.TREE}` : '') + (process.env.VIEW ? `&view=${process.env.VIEW}` : '') + (process.env.FRAMES ? `&frames=${process.env.FRAMES}` : '') + (process.env.PARAMS ? `&params=${encodeURIComponent(process.env.PARAMS)}` : '') + (process.env.LIFE ? `&at=${process.env.LIFE}` : '') + (process.env.LIFE_T ? `&t=${process.env.LIFE_T}` : '')
const tag = (process.env.VIEW ? `-${process.env.VIEW}` : '') + (process.env.DAY ? `-${process.env.DAY}` : '') + (process.env.FRAMES ? `-f${process.env.FRAMES}` : '') + (process.env.TAG ? `-${process.env.TAG}` : '')
for (const [name, scene, w, h, dpr, top] of SHOTS) {
  if (want && !want.has(name) && !want.has(scene)) continue
  const png = join(out, `${name}${tag}${process.env.HERO_COLORS ? '-dressed' : ''}${process.env.HERO_LOOK ? '-look' : ''}.png`)
  try {
    execFileSync(process.env.CHROME_BIN || 'chromium-browser', [
      '--headless=new', '--no-sandbox', ...(process.env.CHROME_BIN ? [] : ['--disable-gpu']), '--enable-unsafe-swiftshader', '--hide-scrollbars', '--allow-file-access-from-files',
      `--force-device-scale-factor=${dpr}`, `--window-size=${w},${h}`,
      '--virtual-time-budget=3000', `--screenshot=${png}`,
      `file://${html}#scene=${scene}&w=${w}&h=${h}&dpr=${dpr}&top=${top}&touch=${w < 1000 ? 1 : 0}${hero}${view}`,
    ], { stdio: 'ignore', timeout: 60000 })
    console.log(png)
  } catch (e) {
    console.error(`failed: ${name}: ${e.message}`)
  }
}
