// G10 — THE LIGHTNING TAKES THE PRINT OFF (`themes/zelda/engine/storm.ts`):
// Verifies Paperwood's bare-card lightning storm, strict >= 1.6 s photosensitivity gap across 10,000 s,
// reduced-motion 1.5 s x 3 gentle fades, rolling thunder sink, and the 11-stop Clockmaker journey.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')

let Z
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export * from './engine/storm'`,
        `export { createGame, enterMap } from './engine/game'`,
        `export { WORLD } from './world/index'`,
        `export { TILE_INFO } from './world/tiles'`,
      ].join('; '),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  Z = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

function paperwoodHero(flags = {}) {
  const s = Z.createGame(Z.WORLD, { seed: 3 })
  s.mode = 'play'
  s.dialog = null
  Object.assign(s.flags, flags)
  Z.enterMap(Z.WORLD, s, 'paperwood', 'camp', [])
  s.mode = 'play'
  s.dialog = null
  return s
}

describe('G10 Paperwood bare-card storm', () => {
  it('places all 11 Clockmaker stops on real walkable, non-solid, non-pit Paperwood tiles ending at THE HEADS rim', () => {
    const pw = Z.WORLD.maps.paperwood
    assert.equal(Z.STORM_STOPS.length, 11)
    for (let i = 0; i < Z.STORM_STOPS.length; i++) {
      const { x, y } = Z.STORM_STOPS[i]
      const tx = Math.floor(x)
      const ty = Math.floor(y)
      const ch = pw.rows[ty]?.[tx]
      assert.ok(ch !== undefined, `stop ${i} (${tx},${ty}) out of bounds`)
      const mark = pw.marks[ch]
      const base = mark ? (mark.tile ?? '.') : ch
      const info = Z.TILE_INFO[base]
      assert.ok(info && !info.solid && !info.pit && base !== '~', `stop ${i} (${tx},${ty}) tile '${ch}' -> '${base}' is not open ground`)
    }
    // Stop 10 (11th stop) overlooks warp:spine at (47,48) right across the chasm from Tape Road (48,52).
    const last = Z.STORM_STOPS[10]
    assert.ok(Math.hypot(last.x - 47.5, last.y - 48.5) <= 1.5, 'final stop sits on THE HEADS rim beside Spine')
    assert.ok(Math.hypot(last.x - 48.5, last.y - 52.5) <= 4.5, 'final stop is visible from Tape Road across the chasm')
  })

  it('never fires two flashes within MIN_FLASH_GAP (1.6 s) across 10,000 simulated seconds and multiple seeds', () => {
    const dt = 1 / 60
    let totalFlashes = 0
    for (const seed of [1, 7, 42, 1986, 99999]) {
      const storm = Z.createStorm(seed)
      const s = paperwoodHero({ 'deck.leader': true, 'deck.label': true, 'deck.window': true })
      Z.triggerStorm(storm, false)
      let t = 0
      let prevOnset = -999
      let inFlash = false
      let flashLen = 0
      const thunders = []
      // Run 2,000 s per seed (5 seeds = 10,000 s total), re-triggering storms cleanly as each ends.
      while (t < 2000) {
        if (!storm.active) Z.triggerStorm(storm, false)
        const out = Z.stepStorm(storm, s, dt, false)
        if (out.thunder !== null) thunders.push(out.thunder)
        if (out.flash > 0 && !inFlash) {
          inFlash = true
          flashLen = dt
          const gap = t - prevOnset
          assert.ok(gap >= Z.MIN_FLASH_GAP - 1e-6, `seed ${seed} t=${t.toFixed(3)}: gap ${gap.toFixed(3)}s < ${Z.MIN_FLASH_GAP}s`)
          prevOnset = t
          totalFlashes++
        } else if (out.flash > 0) {
          flashLen += dt
        } else if (inFlash) {
          inFlash = false
          assert.ok(flashLen <= Z.FLASH_DUR + dt * 2, `flash lasted ${flashLen.toFixed(3)}s > ${Z.FLASH_DUR}s`)
        }
        t += dt
      }
      assert.ok(thunders.length > 50, `seed ${seed}: expected rolling thunder events`)
      assert.ok(thunders.every(d => d >= 0 && d <= 1), 'thunder distances stay normalized in [0, 1]')
    }
    assert.ok(totalFlashes > 1000, `expected > 1000 verified flashes, got ${totalFlashes}`)
  })

  it('uses zero sharp flashes under reducedMotion and breathes 0 → 1 → 0 smoothly over 1.5 s, three times', () => {
    const storm = Z.createStorm(11)
    const s = paperwoodHero({ 'deck.leader': true, 'deck.label': true, 'deck.window': true })
    Z.triggerStorm(storm, true)
    const dt = 1 / 60
    let breaths = 0
    let inBreath = false
    let peak = 0
    let maxStepDelta = 0
    let prevBare = 0
    let thunderCount = 0
    for (let k = 0; k < 60 * 140; k++) {
      const out = Z.stepStorm(storm, s, dt, true)
      assert.equal(out.flash, 0, 'reducedMotion must never emit sharp flash')
      if (out.thunder !== null) thunderCount++
      maxStepDelta = Math.max(maxStepDelta, Math.abs(out.bare - prevBare))
      prevBare = out.bare
      if (out.bare > 0.01) {
        if (!inBreath) { inBreath = true; breaths++; peak = 0 }
        peak = Math.max(peak, out.bare)
      } else if (inBreath) {
        inBreath = false
        assert.ok(peak > 0.95, `breath ${breaths} peaked smoothly near 1.0, got ${peak.toFixed(3)}`)
      }
    }
    assert.equal(breaths, Z.REDUCED_BREATHS, 'exactly three gentle bare-card breaths per storm')
    assert.equal(thunderCount, Z.REDUCED_BREATHS)
    assert.ok(maxStepDelta < 0.08, `bare fade stayed smooth (max delta ${maxStepDelta.toFixed(4)}/frame)`)
  })

  it('completes the Clockmaker journey (0 -> 5 -> 10, storm.home + hat tip) in a single 3-breath reducedMotion storm', () => {
    const storm = Z.createStorm(23)
    const s = paperwoodHero({ 'deck.leader': true, 'deck.label': true, 'deck.window': true })
    s.hero.x = Z.STORM_STOPS[0].x + 1.5
    s.hero.y = Z.STORM_STOPS[0].y
    Z.triggerStorm(storm, true)
    const dt = 1 / 60
    const seenStops = []
    let tipped = false
    for (let k = 0; k < 60 * 130 && storm.active; k++) {
      const target = Z.STORM_STOPS[storm.stop]
      s.hero.x = target.x + 1.5
      s.hero.y = target.y + 1.5
      const out = Z.stepStorm(storm, s, dt, true)
      if (out.figure?.visible) {
        if (seenStops.at(-1) !== out.figure.stop) seenStops.push(out.figure.stop)
        if (out.figure.tip) tipped = true
      }
    }
    assert.deepEqual(seenStops, [0, 5, 10], 'three reducedMotion breaths stride cleanly across stops 0 -> 5 -> 10')
    assert.equal(s.flags['storm.seen'], true)
    assert.equal(s.flags['storm.found'], true)
    assert.equal(s.flags['storm.home'], true)
    assert.equal(tipped, true, 'Clockmaker lifts his hat at stop 10 within one reducedMotion storm')
  })

  it('triggers on 3rd deck outdoors in Paperwood, pauses during dialog, resets on leaving, and rolls 1-in-4 later', () => {
    const storm = Z.createStorm(5)
    const s = paperwoodHero({ 'deck.leader': true, 'deck.label': true })
    // Fewer than 3 decks: stays quiet.
    assert.equal(Z.stepStorm(storm, s, 1 / 60, false).active, false)
    // 3rd deck heard outdoors in Paperwood: first storm begins automatically.
    s.flags['deck.window'] = true
    assert.equal(Z.stepStorm(storm, s, 1 / 60, false).active, true)
    // Pauses cleanly during dialog (no bare/flash while reading text).
    s.dialog = { lines: ['TEST.'], line: 0, chars: 5, who: null, after: null }
    const paused = Z.stepStorm(storm, s, 1 / 60, false)
    assert.equal(paused.bare, 0)
    assert.equal(paused.flash, 0)
    s.dialog = null
    // Leaving Paperwood resets storm cleanly.
    Z.enterMap(Z.WORLD, s, 'overworld', 'start', [])
    s.mode = 'play'
    const away = Z.stepStorm(storm, s, 1 / 60, false)
    assert.deepEqual([away.active, away.bare, away.figure], [false, 0, null])
    // Later revisits roll ~1-in-4 across seeds.
    let hits = 0
    for (let seed = 1; seed <= 80; seed++) {
      const st = Z.createStorm(seed)
      st.firstDone = true
      const h = paperwoodHero({ 'deck.leader': true, 'deck.label': true, 'deck.window': true })
      if (Z.stepStorm(st, h, 1 / 60, false).active) hits++
    }
    assert.ok(hits >= 10 && hits <= 34, `expected ~20/80 (~25%) later revisit storms, got ${hits}/80`)
  })

  it('walks the Clockmaker through 11 dark-only stops to storm.home, never moves while lit, and vanishes after pw.done', () => {
    const storm = Z.createStorm(9)
    const s = paperwoodHero({ 'deck.leader': true, 'deck.label': true, 'deck.window': true })
    s.hero.x = Z.STORM_STOPS[0].x + 2
    s.hero.y = Z.STORM_STOPS[0].y
    Z.triggerStorm(storm, false)
    const dt = 1 / 60

    // Walk along all 11 stops: verify figure NEVER shifts stop while bare > 0.01.
    let tipped = false
    for (let stepIdx = 0; stepIdx < Z.STORM_STOPS.length; stepIdx++) {
      const target = Z.STORM_STOPS[stepIdx]
      s.hero.x = target.x + 1.5
      s.hero.y = target.y + 1.5
      let sawLitAtStop = false
      for (let k = 0; k < 60 * 12; k++) {
        if (!storm.active) Z.triggerStorm(storm, false)
        const prevStop = storm.stop
        const out = Z.stepStorm(storm, s, dt, false)
        if (out.bare > 0.01) {
          assert.equal(storm.stop, prevStop, 'Clockmaker never moves while lit')
          if (out.figure?.visible && out.figure.stop === stepIdx) sawLitAtStop = true
          if (out.figure?.tip) tipped = true
        }
        if (sawLitAtStop && out.bare === 0) break
      }
      assert.ok(sawLitAtStop, `witnessed Clockmaker at stop ${stepIdx}`)
    }
    assert.ok(s.flags['storm.seen'], 'storm.seen set')
    assert.ok(s.flags['storm.found'], 'storm.found set')
    assert.ok(s.flags['storm.home'] && tipped, 'stop 11 lifted hat and set storm.home')

    // After pw.done: storms continue as bare-card weather, but the Clockmaker silhouette is gone.
    s.flags['pw.done'] = true
    Z.triggerStorm(storm, false)
    let sawBareWeather = false
    for (let k = 0; k < 60 * 15; k++) {
      const out = Z.stepStorm(storm, s, dt, false)
      assert.equal(out.figure, null, 'Clockmaker gone after pw.done')
      if (out.bare > 0.5) sawBareWeather = true
    }
    assert.ok(sawBareWeather, 'bare-card lightning weather still runs after pw.done')
  })

  it('wires setThunderSink / emitThunder cleanly with [0, 1] distance clamping', () => {
    const heard = []
    Z.setThunderSink(d => heard.push(d))
    try {
      Z.emitThunder(-0.5)
      Z.emitThunder(0.42)
      Z.emitThunder(2.5)
      assert.deepEqual(heard, [0, 0.42, 1])
    } finally {
      Z.setThunderSink(null)
    }
    Z.emitThunder(0.5)
    assert.equal(heard.length, 3, 'cleared sink receives nothing')
  })
})
