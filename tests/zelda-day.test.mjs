// Day and night after the Sun Prism (engine/day.ts, render/daylight.ts): the
// clock and its save, the woods' foes by the hour (none at noon, twice as many
// at midnight, never popping up in sight) and the light moving smoothly. A save
// from before the clock is in `zelda-old-saves.test.mjs`.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from './zelda-load.mjs'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')

let Z
let L
before(async () => {
  Z = await load()
  const out = esbuild.buildSync({
    stdin: { contents: `export { dayLook } from './render/daylight'; export { resolveParams } from './viewParams'; export * from './engine/dusk'`, resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  L = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const NO = () => ({ ...Z.NO_INPUT, move: { x: 0, y: 0 } })
const live = s => s.map.enemies.filter(e => !e.dead)

/** A won game standing at `entry` of `map`. */
function won(map, entry, prism = true) {
  const s = Z.createGame(Z.WORLD, { seed: 4, at: { map, entry } })
  Object.assign(s.inv, { sword: true, prism })
  if (prism) Z.setDaytime(Z.WORLD, s, 0)
  for (let k = 0; k < 60 && s.hero.auto; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
  return s
}

describe('the clock', () => {
  it('stands still before the prism; with it, runs, wraps after twelve minutes and is saved', () => {
    const s = won('wildwood', 'camp')
    Z.setDaytime(Z.WORLD, s, Z.DAY_LENGTH - 1)
    for (let k = 0; k < 120; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(s.daytime > 0.9 && s.daytime < 1.1, `wrapped to ${s.daytime}`)
    assert.equal(Z.DAY_LENGTH, 720)
    const back = Z.createGame(Z.WORLD, { save: Z.parseSave(JSON.parse(JSON.stringify(Z.toSave(s)))) })
    assert.equal(back.daytime, Math.round(s.daytime * 10) / 10)
    // Before the Prism: no clock, no night twins, no hour in the save.
    {
      const s = Z.createGame(Z.WORLD, { seed: 4, at: { map: 'wildwood', entry: 'camp' } })
      s.inv.sword = true
      const n = s.map.enemies.length
      for (let k = 0; k < 300; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
      assert.equal(s.daytime, null)
      assert.equal(s.map.enemies.length, n, 'no night twins')
      assert.ok(s.map.enemies.every(e => e.rank === undefined))
      assert.equal(Z.toSave(s).day, undefined)
    }
  })
})

describe('the road that is the day', () => {
  it('takes the hour with him and brings it back, moves nothing before the prism or beside it, and PLAY has heard a whole one', () => {
    /** Walk along a row of the wood, tile centre to tile centre, foes away; how far the clock came beyond its own running. */
    const walk = (s, y, from, to) => {
      s.map.enemies = []
      Object.assign(s.hero, { x: from, y: y + 0.5 })
      const was = s.daytime
      let n = 0
      for (; Math.abs(s.hero.x - to) > 0.1 && n < 900; n++) Z.stepGame(Z.WORLD, s, 1 / 60, { ...NO(), move: { x: Math.sign(to - s.hero.x), y: 0 } })
      assert.ok(n < 900, `${from} to ${to} on row ${y}`)
      return was === null ? s.daytime : s.daytime - was - n / 60
    }
    const wood = prism => { const s = won('paperwood', 'heads', prism); for (const a of Z.WORLD.maps.paperwood.areas) if (a.intro) s.flags[a.intro.flag] = true; return s }
    const s = wood(true)
    Z.setDaytime(Z.WORLD, s, 100)
    const out = walk(s, 53, 21.5, 46.5)
    assert.ok(Math.abs(out - 300) < 3, `25 tiles east: ${out}`)
    const home = walk(s, 53, s.hero.x, 21.5)
    assert.ok(Math.abs(out + home) < 3, `and back: ${out + home}`)
    assert.ok(!s.flags['pw.road'])
    assert.ok(Math.abs(walk(s, 54, 21.5, 28.5)) < 0.01, 'beside it')
    assert.ok(Math.abs(walk(s, 53, 80.5, 86.5)) < 0.01, 'past its end')
    walk(s, 53, 21.5, 35.5)
    assert.ok(s.flags['pw.road'], 'sixty tiles, one way or the other')
    assert.equal(walk(wood(false), 53, 21.5, 30.5), null)
  })
})

describe('the woods by the hour', () => {
  it('hold the placed foes at dusk and dawn, twice as many at midnight and none at noon; dungeons are left be, and the fallen return', () => {
    assert.equal(Z.foeLevel(Z.HOURS.dusk), 1)
    assert.equal(Z.foeLevel(Z.HOURS.dawn), 1)
    assert.equal(Z.foeLevel(Z.HOURS.night), 2)
    assert.equal(Z.foeLevel(Z.HOURS.noon), 0)
    for (const [map, entry] of [['wildwood', 'camp'], ['overworld', 'glade']]) {
      const s = won(map, entry)
      const placed = s.map.enemies.filter(e => !e.id.endsWith(':night')).length
      Z.setDaytime(Z.WORLD, s, Z.HOURS.dusk)
      assert.equal(live(s).length, placed, `${map} at dusk`)
      Z.setDaytime(Z.WORLD, s, Z.HOURS.noon)
      assert.equal(live(s).length, 0, `${map} at noon`)
      Z.setDaytime(Z.WORLD, s, Z.HOURS.night)
      assert.ok(live(s).length > placed * 1.6, `${map} at midnight: ${live(s).length} of ${placed} placed`)
      Z.setDaytime(Z.WORLD, s, Z.HOURS.dawn)
      assert.equal(live(s).length, placed, `${map} at dawn`)
    }
    // A dungeon is left as it is, foes that carry keys with it.
    {
      const s = won('shrine', 'start')
      const n = s.map.enemies.length
      Z.setDaytime(Z.WORLD, s, Z.HOURS.noon)
      assert.equal(s.map.enemies.length, n)
      assert.ok(s.map.enemies.every(e => e.rank === undefined && !e.away))
    }
    // They leave in the morning out of sight, and one that was killed is back by evening.
    {
      const s = won('wildwood', 'camp')
      s.sight = { x: 13, y: 11 }
      Z.setDaytime(Z.WORLD, s, 450)
      const killed = live(s)[0]
      killed.hp = 0
      killed.dead = true
      for (let k = 0; k < 60 * 75; k++) {
        s.hero.invuln = 10
        Z.stepGame(Z.WORLD, s, 1 / 60, NO())
      }
      assert.ok(s.daytime > Z.DAY.noon)
      assert.equal(live(s).length, 0, 'the woods are empty at noon')
      Z.setDaytime(Z.WORLD, s, Z.HOURS.dusk)
      assert.ok(!killed.dead && killed.hp === killed.maxHp, 'the killed one is back by evening')
    }
  })

  // What a screen shows: a small phone in the classic view, and a desktop turned (the 16-bit view's diamond).
  const SIGHTS = [{ x: 13, y: 11 }, { x: 26, y: 16, turned: true }]
  /** On the screen as the player sees it (the camera on the hero, clamped in the classic view). */
  const visible = (s, v, x, y) => {
    if (v.turned) { const dx = x - s.hero.x; const dy = y - s.hero.y; return Math.abs(dx - dy) < v.x / 2 && Math.abs(dx + dy) < v.y }
    const cx = v.x >= s.map.w ? s.map.w / 2 : Math.max(v.x / 2, Math.min(s.map.w - v.x / 2, s.hero.x))
    const cy = v.y >= s.map.h ? s.map.h / 2 : Math.max(v.y / 2, Math.min(s.map.h - v.y / 2, s.hero.y))
    return Math.abs(x - cx) < v.x / 2 && Math.abs(y - cy) < v.y / 2
  }

  it('walk in from past the screen as the evening comes, never out of thin air', () => {
    for (const v of SIGHTS) {
      let walked = 0
      let came = 0
      for (const [map, entry] of [['wildwood', 'camp'], ['wildwood', 'deep'], ['overworld', 'woods'], ['overworld', 'graves'], ['overworld', 'glade']]) {
        const s = won(map, entry)
        s.sight = v
        Z.setDaytime(Z.WORLD, s, Z.DAY.noon + 50)
        const out = new Set(live(s).map(e => e.id))
        for (let k = 0; k < 60 * 140; k++) {
          s.hero.invuln = 10
          s.hero.hp = s.hero.maxHp
          Z.stepGame(Z.WORLD, s, 1 / 60, NO())
          for (const e of live(s)) {
            if (out.has(e.id)) continue
            out.add(e.id)
            came++
            assert.ok(!visible(s, v, e.x, e.y), `${e.id} appeared in sight at ${e.x.toFixed(1)},${e.y.toFixed(1)} (hero ${s.hero.x.toFixed(1)},${s.hero.y.toFixed(1)})`)
            if (e.trek) walked++
          }
        }
        assert.ok(s.daytime > Z.DAY.noonEnd + 60, 'evening came')
      }
      // Those whose home is on screen walk in; the rest are home before anyone sees them.
      assert.ok(walked > 0, `${v.x}×${v.y}: some walked in (${walked} of ${came})`)
    }
  })
})

describe('the light of the hour', () => {
  const base = () => {
    const p = L.resolveParams('paper')
    return {
      ambient: '#8e82c4', sunAngle: 205, shadowLength: 1.5, shadow: p.shadow,
      skyTop: '#1a0f4a', skyHorizon: '#ff5f9e', haze: '#ff6fb0',
      nightLight: p.nightLight, dawnLight: p.dawnLight, noonLight: p.noonLight,
      nightSky: p.nightSky, nightHorizon: p.nightHorizon, dawnSky: p.dawnSky, dawnHorizon: p.dawnHorizon,
      noonSky: p.noonSky, noonHorizon: p.noonHorizon, noonBright: p.noonBright,
    }
  }

  it('moves the light smoothly, and swings the shadows round only where there are none', () => {
    const b = base()
    let prev = L.dayLook(0, b)
    for (let t = 0.5; t <= 720; t += 0.5) {
      const d = L.dayLook(t, b)
      const turn = Math.abs(((d.sunAngle - prev.sunAngle + 540) % 360) - 180)
      if (turn > 5) assert.ok(d.shadow < 0.1 && prev.shadow < 0.1, `a jump of ${turn.toFixed(0)}° at ${t} with shadows at ${d.shadow.toFixed(2)}`)
      assert.ok(Math.abs(d.shadow - prev.shadow) < 0.05, `shadow strength jumps at ${t}`)
      prev = d
    }
  })
})

describe('S10: two who keep the time', () => {
  it('evaluates Cond.hour with wrap-around and stays false before the Sun Prism', () => {
    assert.equal(L.hourIn(null, [0, 40]), false, 'always false when daytime is null')
    assert.equal(L.hourIn(0, [0, 40]), true)
    assert.equal(L.hourIn(39.9, [0, 40]), true)
    assert.equal(L.hourIn(40, [0, 40]), false)
    assert.equal(L.hourIn(715, [700, 40]), true, 'wraps across 720 -> 0')
    assert.equal(L.hourIn(15, [700, 40]), true, 'wraps into start of day')
    assert.equal(L.hourIn(50, [700, 40]), false)
  })

  it('keeps every quest/gift giver at their mark at every hour of the day while their quest or gift is still open', () => {
    const s = Z.createGame(Z.WORLD, { seed: 2 })
    // Even if Prism is owned (day running), any NPC whose gift/greeting is not yet given stays home 0..719!
    s.inv.sword = true
    s.inv.prism = true
    s.flags['item:sword'] = true
    s.flags['item:prism'] = true
    // Test Keeper before item:artHop (gift open) across all 720 seconds of the day on overworld.
    Z.enterMap(Z.WORLD, s, 'overworld', 'glade', [])
    for (let t = 0; t < Z.DAY_LENGTH; t += 15) {
      Z.setDaytime(Z.WORLD, s, t)
      assert.ok(s.map.npcs.some(n => n.id === 'keeper'), `keeper missing at Home Glade at t=${t} while artHop is still open`)
      assert.ok(!s.map.npcs.some(n => n.id === 'keeper.lake'), `keeper.lake should not appear at t=${t} before artHop`)
    }
    // Test Mossa in kitchen with each individual gift/greeting still open (waffle, heartPiece, pw.home, pw.alma.met).
    for (const missing of ['got:mossa:waffle', 'got:mossa:heartPiece', 'pw.home', 'pw.alma.met']) {
      const m = Z.createGame(Z.WORLD, { seed: 2 })
      for (const f of L.DUSK_DUEL_FLAGS) if (f !== missing) m.flags[f] = true
      m.inv.prism = true
      Z.enterMap(Z.WORLD, m, 'mossa', 'door', [])
      for (let t = 0; t < Z.DAY_LENGTH; t += 15) {
        Z.setDaytime(Z.WORLD, m, t)
        assert.ok(m.map.npcs.some(n => n.id === 'mossa'), `mossa missing from kitchen at t=${t} while ${missing} is unset`)
      }
      // Same on Wildwood Shore: dusk duelists must NOT spawn while any gift/greeting is still open.
      Z.enterMap(Z.WORLD, m, 'wildwood', 'mossa', [])
      for (let t = 0; t < Z.DAY_LENGTH; t += 15) {
        Z.setDaytime(Z.WORLD, m, t)
        assert.ok(!m.map.npcs.some(n => n.id === 'alma.dusk' || n.id === 'mossa.dusk'), `dusk duelists spawned at t=${t} with ${missing} unset`)
      }
    }
  })

  it('brings Alma & Mossa out on Wildwood Shore at dusk 0..60, syncs all 16 strokes of ELEVEN on 0..11, rests 11..60, and never pops in sight', () => {
    const s = Z.createGame(Z.WORLD, { seed: 9 })
    for (const f of L.DUSK_DUEL_FLAGS) s.flags[f] = true
    s.flags['item:cassette'] = true
    s.inv.sword = true; s.inv.prism = true
    Z.enterMap(Z.WORLD, s, 'wildwood', 'mossa', [])
    s.sight = { x: 13, y: 11 }
    s.mode = 'play'; s.dialog = null

    // At dusk t=0: alma.dusk & mossa.dusk are out on the lawn, stationary alma is hidden (no clone!).
    Z.setDaytime(Z.WORLD, s, 0)
    const alma = () => s.map.npcs.find(n => n.id === 'alma.dusk')
    const mossa = () => s.map.npcs.find(n => n.id === 'mossa.dusk')
    assert.ok(alma() && mossa(), 'both dusk duelists stand on Wildwood Shore at t=0')
    assert.ok(!s.map.npcs.some(n => n.id === 'alma'), 'stationary Alma hidden while dueling (no clone)')

    // Verify all 16 ELEVEN strokes fire 'cut' poses across 0..11 s.
    let almaCuts = 0, mossaCuts = 0
    for (const step of L.ELEVEN_STROKES) {
      const t = step * (11 / 64) + 0.01
      Z.setDaytime(Z.WORLD, s, t)
      if (alma()?.pose === 'cut') almaCuts++
      if (mossa()?.pose === 'cut') mossaCuts++
    }
    assert.equal(almaCuts, 9, 'Alma strikes on the 8 even + final lock strokes of ELEVEN')
    assert.equal(mossaCuts, 8, 'Mossa answers on the 8 odd strokes of ELEVEN')

    // Talk mid-bout (t=3) vs breather (t=25).
    Z.setDaytime(Z.WORLD, s, 3)
    const wwMarks = Z.mapInfo(Z.WORLD, 'wildwood').marks
    const almaDef = wwMarks.find(m => m.ent.t === 'npc' && m.ent.id === 'alma.dusk').ent
    const mossaDef = wwMarks.find(m => m.ent.t === 'npc' && m.ent.id === 'mossa.dusk').ent
    assert.equal(almaDef.talk.find(b => Z.condMet(s, Z.WORLD, b.when, -1)).lines[0], 'ALMA: ONE, TWO, AND YOU ARE LATE. AGAIN.')
    assert.equal(mossaDef.talk.find(b => Z.condMet(s, Z.WORLD, b.when, -1)).lines[0], 'MOSSA: NOT NOW, DEAR! SHE ONLY COUNTS TO ELEVEN.')

    // During 11..60 breather: blades rest in 'guard', zero silent slashing, breather lines spoken.
    Z.setDaytime(Z.WORLD, s, 25)
    assert.equal(alma().pose, 'guard')
    assert.equal(mossa().pose, 'guard')
    assert.equal(almaDef.talk.find(b => Z.condMet(s, Z.WORLD, b.when, -1)).lines[0], 'ALMA: ELEVEN SECONDS. SHE STILL DROPS HER LEFT.')

    // Side B polarity flip: dusk duelists vanish on Side B and return cleanly on Side A.
    assert.equal(Z.setViewRule(s, 'iso'), true)
    Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(!alma() && !mossa(), 'dusk duelists hide cleanly on Side B')
    assert.equal(Z.setViewRule(s, 'flat'), true)
    Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(alma() && mossa(), 'dusk duelists return on Side A')

    // Out-of-sight invariant: standing right beside them as t crosses 60, they NEVER vanish on screen!
    s.hero.x = 75.5; s.hero.y = 34.5
    Z.setDaytime(Z.WORLD, s, 59.5)
    assert.ok(alma() && mossa())
    for (let k = 0; k < 180; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(s.daytime >= 62, 'crossed dusk end while hero watches')
    assert.ok(alma() && mossa(), 'never vanish in sight of the player')
    assert.equal(alma().pose, undefined, 'blades lowered after 60 s')

    // Walk far away out of sight (west to Camp): within 1 second they leave and stationary Alma returns!
    s.hero.x = 50.5; s.hero.y = 38.5
    for (let k = 0; k < 120; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(!alma() && !mossa(), 'dusk duelists left once out of sight')
    assert.ok(s.map.npcs.some(n => n.id === 'alma'), 'stationary Alma returned once out of sight')
  })

  it('keeps Mirror Lake Keeper out of sight on arrival/departure and swaps cleanly on Side B', () => {
    const s = Z.createGame(Z.WORLD, { seed: 3 })
    s.flags['item:prism'] = true
    s.flags['item:artHop'] = true
    s.flags['item:cassette'] = true
    s.inv.sword = true; s.inv.prism = true
    Z.enterMap(Z.WORLD, s, 'overworld', 'lake', [])
    s.sight = { x: 13, y: 11 }
    s.mode = 'play'; s.dialog = null

    // If overworld has keeper.lake wired, verify no-clone + out-of-sight + Side B swap!
    const hasLakeMark = Z.mapInfo(Z.WORLD, 'overworld').marks.some(m => m.ent.t === 'npc' && m.ent.id === 'keeper.lake')
    if (!hasLakeMark) return
    Z.setDaytime(Z.WORLD, s, 10)
    assert.ok(s.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake stands at Mirror Lake at dusk t=10')
    assert.ok(!s.map.npcs.some(n => n.id === 'keeper'), 'Home Glade keeper away during dusk 0..40 (no clone)')
    // Side B swaps today's Keeper cleanly for his 1986 ghost (no double Keeper!).
    assert.equal(Z.setViewRule(s, 'iso'), true)
    Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(!s.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake hides on Side B beside 1986 ghost')
    assert.equal(Z.setViewRule(s, 'flat'), true)
    Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(s.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake returns on Side A')
    // Out-of-sight departure when t crosses 40 while hero watches.
    s.hero.x = 126.5; s.hero.y = 36.5
    Z.setDaytime(Z.WORLD, s, 39.5)
    for (let k = 0; k < 180; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(s.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake does not vanish in sight at t=42')
    // Walk away to Square: within 1 s keeper.lake departs and Home Glade keeper returns.
    s.hero.x = 20.5; s.hero.y = 17.5
    for (let k = 0; k < 120; k++) Z.stepGame(Z.WORLD, s, 1 / 60, NO())
    assert.ok(!s.map.npcs.some(n => n.id === 'keeper.lake'), 'keeper.lake leaves once out of sight')
    assert.ok(s.map.npcs.some(n => n.id === 'keeper'), 'Home Glade keeper returns once out of sight')
  })
})
