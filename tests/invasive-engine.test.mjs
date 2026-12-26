// Invasive (Invaders Mk II): the rules in themes/invasive/engine.ts, played
// in node. The sky is one organism: what is cut off from the heart dies, only
// the lance kills a heart, roots put the town's windows out, and a run that
// nobody plays always ends.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import {
  EMPTY, FLESH, STEM, TIP, HEART, ROOT, ARTERY, CHITIN, SYNAPSE, REGEN,
  WINDOWS, LANCE_TIME, LANCE_EXT_MAX, STUN_TIME, CANNON_DY, COMBO_WINDOW, MAX_COMBO, ARTERY_CALM_TIME,
  NAUTILUS_EXPOSED_TIME, OVERMIND_FEEDBACK_DMG, MEDAL_META, SPECIES,
  mulberry32, createGame, startRun, startDemo, startDaily, stepGame, setField, quitRun, autopilot,
  flood, tissue, cutValue, inspectCut, lowestIn, chargeNeeded, speciesFor, bossKindForLayer,
  osloDateKey, dailySpecimenFor, bodyRows, rage, danger, comboMultiplier,
} from '../themes/invasive/engine.ts'

const DT = 1 / 60
const IDLE = { move: 0, target: null, fire: false }

/** A run in its first layer, in play, with the organism held still: no growth, no buds, no healing, no spores. */
function still(seed = 1, cols = 30, rows = 45) {
  const g = createGame({ cols, rows, rng: mulberry32(seed) })
  startRun(g)
  g.species = { ...g.species, grow: 0, bud: 0, heal: 0, pod: 0, heartMove: 0 }
  while (g.phase !== 'play') stepGame(g, DT, IDLE)
  // Clear what grew before it was held still.
  for (let i = g.body * g.cols; i < g.kind.length; i++) g.kind[i] = EMPTY
  g.tips = []
  g.events.length = 0
  return g
}

function put(g, x, y, kind, hp = 1) {
  const i = y * g.cols + x
  g.kind[i] = kind
  g.hp[i] = hp
  g.dieAt[i] = 0
  return i
}

/** A straight tendril down from the ceiling in column `x`, `len` cells, ending in a tip. */
function tendril(g, x, len) {
  for (let y = g.body; y < g.body + len; y++) put(g, x, y, STEM)
  put(g, x, g.body + len - 1, TIP)
  g.tips.push({ x, y: g.body + len - 1, run: 0, sdir: 0, len, creep: false })
}

function step(g, seconds, input = IDLE) {
  const events = []
  for (let t = 0; t < seconds; t += DT) {
    stepGame(g, DT, input)
    events.push(...g.events)
    g.events.length = 0
  }
  return events
}

/** One bolt up column `col`. */
function shoot(g, col) {
  g.cannon.x = col + 0.5
  g.fireAcc = 0
  stepGame(g, DT, { move: 0, target: col + 0.5, fire: true })
  const events = [...g.events]
  g.events.length = 0
  return [...events, ...step(g, 0.8)]
}

/** A whole run under the autopilot. */
function play(seed, skill, think, cols = 30, rows = 45, limit = 1500) {
  const g = createGame({ cols, rows, rng: mulberry32(seed) })
  startRun(g)
  while (!g.over && g.time < limit) {
    stepGame(g, DT, skill < 0 ? IDLE : autopilot(g, skill, think))
    g.events.length = 0
  }
  return g
}

describe('Invasive: the organism', () => {
  it('starts as a ceiling of flesh with a heart in it, all of it alive', () => {
    for (const [cols, rows] of [[30, 45], [52, 50], [44, 20], [16, 14]]) {
      const g = createGame({ cols, rows, rng: mulberry32(7) })
      assert.equal(g.body, bodyRows(rows))
      assert.equal(g.hearts.length, 1)
      const h = g.hearts[0]
      assert.equal(g.kind[h.y * cols + h.x], HEART)
      for (let x = 0; x < cols; x++) assert.notEqual(g.kind[x], EMPTY, 'the top row is whole')
      // Nothing is cut off: the flood from the heart reaches every cell.
      assert.equal(flood(g, g.dist, -1), tissue(g))
      assert.ok(g.houses.length >= 3)
      for (const H of g.houses) {
        assert.ok(H.x0 >= 0 && H.x1 < cols, 'a house hangs off the field')
        assert.equal(H.lights, WINDOWS)
      }
    }
  })

  it('grows tendrils down from the ceiling on the beat, and they stay joined to the heart', () => {
    const g = createGame({ cols: 30, rows: 45, rng: mulberry32(3) })
    startRun(g)
    step(g, 20)
    assert.ok(g.beats > 15, 'the heart beats')
    assert.ok(g.tendrils > 15, `only ${g.tendrils} tendril cells after 20 s`)
    assert.ok(g.tips.length >= 3)
    assert.equal(flood(g, g.dist, -1), tissue(g) - g.dying.length)
    assert.ok(danger(g) > 0.1)
  })

  it('beats faster the more of it there is, and the longer a layer is left alive', () => {
    const g = still()
    step(g, 2)
    const calm = g.beatInterval
    for (let x = 2; x < 28; x += 2) tendril(g, x, 20)
    step(g, 2)
    assert.ok(g.beatInterval < calm * 0.7, 'a sky full of tendrils beats much faster')
    assert.equal(rage(createGame({ cols: 30, rows: 45 })), 0)
    g.beats = 10_000
    assert.equal(rage(g), 1)
  })

  it('never stalls: a run nobody plays ends with the town dark', () => {
    for (const [cols, rows] of [[30, 45], [52, 50], [44, 20]]) for (const seed of [1, 2, 3]) {
      const g = play(seed, -1, 0, cols, rows, 400)
      assert.ok(g.over, `${cols}×${rows} seed ${seed}: still going after 400 s`)
      assert.ok(g.houses.every(h => h.lights === 0))
      assert.equal(g.score, 0)
    }
  })
})

describe('Invasive: cutting', () => {
  it('severs everything that hung from the cell a bolt takes out', () => {
    const g = still()
    tendril(g, 10, 12)
    // A side branch off the tendril, so the cut is not at the bottom.
    for (let x = 11; x <= 14; x++) put(g, x, g.body + 4, STEM)
    const cut = (g.body + 4) * g.cols + 12
    assert.deepEqual(cutValue(g, cut), { n: 2, roots: 0 })
    assert.equal(lowestIn(g, 12), g.body + 4)
    const before = g.score
    const events = shoot(g, 12)
    const sever = events.find(e => e.t === 'sever')
    assert.ok(sever, 'no sever')
    assert.equal(sever.n, 2)
    assert.equal(g.kind[(g.body + 4) * g.cols + 14], EMPTY, 'the cut-off end is still there')
    assert.equal(g.kind[(g.body + 4) * g.cols + 11], STEM, 'the stump went too')
    assert.equal(g.kind[(g.body + 11) * g.cols + 10], TIP, 'the main tendril was not touched')
    assert.equal(g.score, before + 1 + sever.score)
  })

  it('pays far more for one long cut than for the same cells shot one by one', () => {
    const cutter = still()
    // A tendril whose neck runs sideways: down two cells in column 11, across to 13, then thirty cells down.
    const top = cutter.body
    put(cutter, 11, top, STEM)
    put(cutter, 11, top + 1, STEM)
    put(cutter, 12, top + 1, STEM)
    for (let y = top + 1; y <= top + 30; y++) put(cutter, 13, y, STEM)
    // One bolt in column 12 takes the neck, and everything past it.
    const sever = shoot(cutter, 12).find(e => e.t === 'sever')
    assert.equal(sever.n, 30)
    step(cutter, 2)
    assert.equal(tissue(cutter), cutter.body * cutter.cols + 2, 'only the ceiling and the stump are left')

    const mower = still()
    tendril(mower, 10, 31)
    for (let n = 0; n < 31; n++) shoot(mower, 10)
    assert.equal(lowestIn(mower, 10) < mower.body + 1, true)
    assert.ok(cutter.score > mower.score * 4, `cut ${cutter.score} vs mown ${mower.score}`)
  })

  it('cannot cut the ceiling in two: the top row takes no damage', () => {
    const g = still()
    const col = g.hearts[0].x + 4
    for (let n = 0; n < 40; n++) shoot(g, col)
    assert.equal(g.kind[col], FLESH, 'the top row was shot away')
    for (let y = 1; y < g.body; y++) assert.equal(g.kind[y * g.cols + col], EMPTY)
    assert.equal(flood(g, g.dist, -1), tissue(g), 'something was cut off')
  })

  it('heals the ceiling, and a cut stump grows back', () => {
    const g = still()
    g.species = { ...g.species, heal: 0.5, bud: 1, grow: 1 }
    const col = g.hearts[0].x + 5
    for (let n = 0; n < 4; n++) shoot(g, col)
    step(g, 12)
    for (let y = 1; y < g.body; y++) assert.equal(g.kind[y * g.cols + col], FLESH, `row ${y} did not close`)
    assert.ok(g.tips.length > 0, 'no new tendrils')
  })

  it('hardens stems that are left to age, in the species that has bark', () => {
    const coral = SPECIES.find(s => s.name === 'CORAL')
    assert.ok(coral.bark > 0)
    const g = still()
    g.species = { ...g.species, bark: 3 }
    tendril(g, 10, 6)
    step(g, 6)
    const i = (g.body + 2) * g.cols + 10
    assert.equal(g.hp[i], 2)
    put(g, 12, g.body, STEM, 2)
    const events = shoot(g, 12)
    assert.ok(events.some(e => e.t === 'clank'))
    assert.equal(g.kind[g.body * g.cols + 12], STEM, 'bark went in one hit')
  })
})

describe('Invasive: the heart and the lance', () => {
  it('shrugs off bolts', () => {
    const g = still()
    const h = g.hearts[0]
    for (let n = 0; n < 60; n++) shoot(g, h.x)
    assert.equal(h.hp, h.maxHp)
    assert.ok(h.alive)
  })

  it('charges the lance with caught motes, and the lance kills the heart and the whole layer with it', () => {
    const g = still()
    const h = g.hearts[0]
    tendril(g, 3, 10)
    g.cannon.x = h.x + 0.5
    const need = chargeNeeded(g)
    assert.equal(need, Math.round(SPECIES[0].charge * 30 / 32))
    for (let n = 0; n < need; n++) g.motes.push({ x: g.cannon.x, y: g.rows + CANNON_DY - 0.5, vx: 0, vy: 1 })
    const events = step(g, 0.5)
    assert.equal(events.filter(e => e.t === 'mote').length, need)
    assert.ok(events.some(e => e.t === 'lance' && e.on), 'the lance did not light')
    assert.ok(g.lance > LANCE_TIME - 1)
    const more = step(g, 6)
    assert.ok(more.some(e => e.t === 'heartDown' && e.last), 'the heart survived the lance')
    assert.ok(more.some(e => e.t === 'relight'))
    assert.equal(g.layer, 2)
    assert.equal(g.species.name, 'VINE')
    assert.equal(g.charge, 0, 'a new layer starts uncharged')
    assert.ok(g.score >= 500)
  })

  it('pays out the gold of a fallen layer as points, not as charge', () => {
    const g = still()
    g.phase = 'between'
    g.motes.push({ x: g.cannon.x, y: g.rows + CANNON_DY - 0.5, vx: 0, vy: 1 })
    const before = g.score
    stepGame(g, DT, IDLE)
    assert.equal(g.charge, 0)
    assert.equal(g.score, before + 10)
  })

  it('keeps everything alive on the second heart until that is dead too', () => {
    // Arrive in layer 4 (MYCEL, two hearts) the way a run does: by killing layer 3's heart.
    const m = createGame({ cols: 44, rows: 50, rng: mulberry32(5) })
    startRun(m)
    m.layer = 3
    while (m.phase !== 'play') stepGame(m, DT, IDLE)
    m.lance = 99
    step(m, 4, { move: 0, target: m.hearts[0].x + 0.5, fire: false })
    while (m.layer === 3 || m.phase !== 'play') stepGame(m, DT, IDLE)
    m.events.length = 0
    assert.equal(m.layer, 4)
    assert.equal(m.species.name, 'MYCEL')
    assert.equal(m.hearts.length, 2)
    m.species = { ...m.species, heartMove: 0, grow: 0, bud: 0 }
    m.lance = 99
    const first = step(m, 3, { move: 0, target: m.hearts[0].x + 0.5, fire: false })
    assert.ok(first.some(e => e.t === 'heartDown' && !e.last))
    assert.equal(m.phase, 'play')
    assert.ok(tissue(m) > m.body * m.cols * 0.8, 'the ceiling died with the first heart')
    m.lance = 99
    const second = step(m, 3, { move: 0, target: m.hearts[1].x + 0.5, fire: false })
    assert.ok(second.some(e => e.t === 'heartDown' && e.last))
  })
})

describe('Invasive: the town', () => {
  it('loses a window at a time to a root, and gets the house back when the root is cut', () => {
    const g = still()
    const H = g.houses[1]
    const x = H.x0 + 2
    for (let y = g.body; y < g.rows - 1; y++) put(g, x, y, STEM)
    put(g, x, g.rows - 1, TIP)
    g.tips.push({ x, y: g.rows - 1, run: 0, sdir: 0, len: 30, creep: false })
    g.species = { ...g.species, grow: 1 }
    const events = step(g, 14)
    assert.ok(events.some(e => e.t === 'latch' && e.house === 1), 'the tendril did not take the roof')
    assert.equal(g.kind[(g.rows - 1) * g.cols + x], ROOT)
    assert.ok(H.lights < WINDOWS, 'no window went out')
    assert.ok(H.lights > 0)
    const left = H.lights
    shoot(g, x) // a root takes two hits
    shoot(g, x)
    step(g, 6)
    assert.equal(H.lights, left, 'the house kept draining after the cut')
    assert.equal(H.roots, 0)
  })

  it('ends the run when the last window is out, and not before', () => {
    const g = still()
    for (const H of g.houses) H.lights = 0
    g.houses[0].lights = 1
    step(g, 3)
    assert.equal(g.over, false)
    g.houses[0].lights = 0
    const events = step(g, 3)
    assert.ok(g.over)
    assert.equal(events.filter(e => e.t === 'over').length, 1)
    const frozen = g.score
    step(g, 2, { move: 1, target: null, fire: true })
    assert.equal(g.score, frozen)
  })

  it('ends at once when the player quits', () => {
    const g = still()
    quitRun(g)
    assert.ok(g.over)
    assert.equal(g.phase, 'over')
  })

  it('snares the cannon with a spore, and a bolt pops one', () => {
    const g = still()
    g.cannon.x = 10.5
    g.spores.push({ x: 10.5, y: g.rows - 2 })
    const events = step(g, 0.6)
    assert.ok(events.some(e => e.t === 'stun'))
    assert.ok(g.cannon.stun > 0 && g.cannon.stun <= STUN_TIME)
    const at = g.cannon.x
    step(g, 0.3, { move: 1, target: null, fire: true })
    assert.equal(g.cannon.x, at, 'a snared cannon moved')
    assert.equal(g.bolts.length, 0, 'a snared cannon fired')
    step(g, STUN_TIME + 1.2)
    g.spores.push({ x: 10.5, y: g.rows - 8 })
    const pop = shoot(g, 10)
    assert.ok(pop.some(e => e.t === 'sporePop'))
  })
})

describe('Invasive: a whole run', () => {
  it('is the same run for the same seed', () => {
    const a = play(11, 1, 0.5, 30, 45, 120)
    const b = play(11, 1, 0.5, 30, 45, 120)
    assert.equal(a.score, b.score)
    assert.equal(a.layer, b.layer)
    assert.deepEqual([...a.kind], [...b.kind])
  })

  it('can be played: the autopilot clears layers on a phone and on a desk, and still loses in the end', () => {
    for (const [cols, rows] of [[30, 45], [52, 50]]) {
      let layers = 0
      for (const seed of [1, 2, 3]) {
        const g = play(seed, 1, 0.8, cols, rows)
        assert.ok(g.over, `${cols}×${rows} seed ${seed}: the autopilot never lost`)
        assert.ok(g.layer >= 2, `${cols}×${rows} seed ${seed}: the autopilot never killed a heart`)
        layers += g.layer
      }
      assert.ok(layers >= 9, `${cols}×${rows}: ${layers} layers over three runs`)
    }
  })

  it('takes the first heart about a minute to bring down, not seconds', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = createGame({ cols: 30, rows: 45, rng: mulberry32(seed) })
      startRun(g)
      while (g.layer === 1 && !g.over && g.time < 400) { stepGame(g, DT, autopilot(g, 1, 0.3)); g.events.length = 0 }
      assert.ok(g.time > 25, `seed ${seed}: layer 1 fell in ${g.time.toFixed(0)} s`)
      assert.ok(g.time < 200, `seed ${seed}: layer 1 took ${g.time.toFixed(0)} s`)
    }
  })

  it('takes a new field size at the next layer, and keeps the lit windows', () => {
    const g = createGame({ cols: 30, rows: 45, rng: mulberry32(2) })
    startRun(g)
    setField(g, 44, 30)
    assert.equal(g.cols, 30, 'a run changed size under the player')
    g.houses[0].lights = 1
    while (g.phase !== 'play') stepGame(g, DT, IDLE)
    g.lance = 99
    step(g, 4, { move: 0, target: g.hearts[0].x + 0.5, fire: false })
    while (g.layer === 1) stepGame(g, DT, IDLE)
    assert.equal(g.cols, 44)
    assert.equal(g.rows, 30)
    assert.equal(g.kind.length, 44 * 30)
    assert.equal(g.houses[0].lights, 2, 'one window back for the fallen heart, on top of the one that was lit')
    // The demo takes it at once.
    const d = createGame({ cols: 30, rows: 45, rng: mulberry32(2) })
    startDemo(d)
    setField(d, 20, 20)
    assert.equal(d.cols, 20)
  })

  it('gets harder every cycle of five', () => {
    assert.equal(speciesFor(1), SPECIES[0])
    assert.equal(speciesFor(6).name, 'MOSS')
    assert.ok(speciesFor(6).bpm > speciesFor(1).bpm)
    assert.ok(speciesFor(11).heartHp > speciesFor(6).heartHp)
    assert.ok(speciesFor(6).charge > speciesFor(1).charge)
  })
})

describe('Invasive: specialized anatomy & combos', () => {
  it('rupturing or severing an ARTERY yields bonus gold, calms the heart BPM, and extends an active Lance (capped)', () => {
    const g = still()
    step(g, 2)
    const calmBefore = g.beatInterval
    put(g, 10, g.body, ARTERY, 1)
    const direct = shoot(g, 10)
    assert.ok(direct.some(e => e.t === 'artery' && e.ruptured), 'artery rupture event missing')
    assert.ok(g.arteryCalm > 0 && g.arteryCalm <= ARTERY_CALM_TIME)
    assert.ok(g.motes.some(m => m.rich), 'direct artery rupture should shed a rich gold mote')
    // Next beat should be slower due to cardiac calm.
    step(g, 1.5)
    assert.ok(g.beatInterval > calmBefore * 1.1, 'arterial shock did not calm the heartbeat')

    // Severing a tendril carrying an artery sprays two rich motes and pays artery bonus.
    const g2 = still()
    put(g2, 10, g2.body, STEM)
    put(g2, 10, g2.body + 1, STEM)
    put(g2, 11, g2.body + 1, STEM)
    put(g2, 12, g2.body + 1, STEM)
    put(g2, 12, g2.body + 2, ARTERY)
    put(g2, 12, g2.body + 3, STEM)
    const ev = shoot(g2, 11)
    const sev = ev.find(e => e.t === 'sever')
    assert.ok(sev && sev.arteriesCut === 1, 'sever did not report severed artery')
    step(g2, 1.2)
    assert.ok(g2.motes.filter(m => m.rich).length >= 2, 'severed artery should drop 2 rich motes')

    // Burning arteries with an active Lance extends duration, capped at LANCE_EXT_MAX.
    const g3 = still()
    for (let y = g3.body; y < g3.body + 12; y++) put(g3, 14, y, ARTERY, 1)
    g3.lance = LANCE_TIME
    g3.lanceExt = 0
    step(g3, 0.5, { move: 0, target: 14.5, fire: false })
    assert.ok(g3.lanceExt > 0 && g3.lanceExt <= LANCE_EXT_MAX + 1e-6, `lanceExt=${g3.lanceExt} out of bounds`)
    assert.ok(g3.lance > LANCE_TIME - 0.5, 'lance was not extended by burning arteries')
  })

  it('CHITIN resists 3 direct hits, but shatters in one surgical cut from above (and shields CORAL hearts)', () => {
    const g = still()
    const i = put(g, 10, g.body, CHITIN, 3)
    const hit1 = shoot(g, 10)
    assert.ok(hit1.some(e => e.t === 'clank' && e.kind === CHITIN && e.hpLeft === 2))
    assert.equal(g.hp[i], 2)
    const hit2 = shoot(g, 10)
    assert.ok(hit2.some(e => e.t === 'clank' && e.kind === CHITIN && e.hpLeft === 1))
    assert.equal(g.hp[i], 1)
    shoot(g, 10)
    assert.equal(g.kind[i], EMPTY, 'chitin should break on the 3rd hit')

    // Flanking cut above chitin severs it in a single shot!
    const g2 = still()
    put(g2, 10, g2.body, STEM, 1)
    put(g2, 10, g2.body + 1, STEM, 1)
    put(g2, 11, g2.body + 1, STEM, 1)
    put(g2, 12, g2.body + 1, STEM, 1)
    put(g2, 12, g2.body + 2, CHITIN, 3)
    put(g2, 12, g2.body + 3, CHITIN, 3)
    assert.equal(inspectCut(g2, (g2.body + 1) * g2.cols + 11).chitin, 2)
    const sev = shoot(g2, 11).find(e => e.t === 'sever')
    assert.ok(sev && sev.chitinCut === 2, 'chitin plates were not severed by the flanking cut')
    step(g2, 1)
    assert.equal(g2.kind[(g2.body + 3) * g2.cols + 12], EMPTY)

    // CORAL (layer 3) naturally places chitin shields below its heart.
    assert.ok(speciesFor(3).chitin >= 0.06)
    let chitinCount = 0
    const l3 = createGame({ cols: 30, rows: 45, rng: mulberry32(9) })
    l3.layer = 2
    l3.phase = 'between'
    l3.phaseT = 99
    stepGame(l3, DT, IDLE)
    assert.equal(l3.layer, 3)
    for (let j = 0; j < l3.kind.length; j++) if (l3.kind[j] === CHITIN) chitinCount++
    assert.ok(chitinCount >= 3, `CORAL should spawn chitin shield plates under its heart (got ${chitinCount})`)
  })

  it('SYNAPSE discharges a bio-electric arc across parallel tendrils without hurting hearts or row 0', () => {
    const g = still()
    // Tendril A at col 10 with a SYNAPSE at y = body + 2.
    for (let y = g.body; y <= g.body + 4; y++) put(g, 10, y, STEM)
    put(g, 10, g.body + 2, SYNAPSE)
    // Parallel Tendril B at col 12 (2 cells away horizontally, across a 1-cell air gap!).
    for (let y = g.body; y <= g.body + 8; y++) put(g, 12, y, STEM)
    // Shoot the neck right at the synapse in col 10 (remove stems below synapse first so bolt hits synapse directly).
    g.kind[(g.body + 3) * g.cols + 10] = EMPTY
    g.kind[(g.body + 4) * g.cols + 10] = EMPTY
    const ev = shoot(g, 10)
    const arc = ev.find(e => e.t === 'synapse')
    assert.ok(arc && arc.targets.length > 0, 'synapse did not emit bio-electric arc')
    assert.ok(arc.targets.some(t => t.x === 12 && t.y === g.body + 2), 'synapse did not bridge across to col 12')
    step(g, 1.2)
    assert.equal(g.kind[(g.body + 8) * g.cols + 12], EMPTY, 'parallel tendril B should be severed by the synapse arc')

    // Safety invariant: a synapse directly below a heart or near row 0 never harms heart or row 0.
    const g2 = still()
    const h = g2.hearts[0]
    put(g2, h.x, h.y + 2, SYNAPSE)
    for (let y = h.y + 3; y < g2.body; y++) g2.kind[y * g2.cols + h.x] = EMPTY
    put(g2, 2, 1, SYNAPSE)
    for (let y = 2; y < g2.body; y++) g2.kind[y * g2.cols + 2] = EMPTY
    shoot(g2, h.x)
    shoot(g2, 2)
    assert.equal(h.hp, h.maxHp, 'synapse arc must never damage a heart')
    assert.equal(g2.kind[2], FLESH, 'synapse arc must never destroy top row 0')
  })

  it('REGEN hydra node regrows mowed tendrils below it, but dies permanently when cut above', () => {
    const g = still()
    g.species = { ...g.species, regen: 0.1 }
    put(g, 10, g.body, STEM)
    put(g, 10, g.body + 1, STEM)
    put(g, 10, g.body + 2, REGEN)
    put(g, 10, g.body + 3, TIP)
    g.tips.push({ x: 10, y: g.body + 3, run: 0, sdir: 0, len: 4, creep: false })
    // Mow the tip below the REGEN node.
    shoot(g, 10)
    assert.equal(g.kind[(g.body + 3) * g.cols + 10], EMPTY)
    // Wait a few beats: the REGEN node sprouts a fresh tip!
    const ev = step(g, 4)
    assert.ok(ev.some(e => e.t === 'regen'), 'REGEN node did not sprout after being mowed below')
    assert.ok(g.tips.length > 0, 'no fresh tip sprouted from REGEN')

    // Now cut ABOVE the REGEN node (flanking neck): REGEN dies and drops rich gold.
    const g2 = still()
    g2.species = { ...g2.species, regen: 0.1 }
    put(g2, 10, g2.body, STEM)
    put(g2, 10, g2.body + 1, STEM)
    put(g2, 11, g2.body + 1, STEM)
    put(g2, 12, g2.body + 1, STEM)
    put(g2, 12, g2.body + 2, REGEN)
    put(g2, 12, g2.body + 3, STEM)
    const sev = shoot(g2, 11).find(e => e.t === 'sever')
    assert.ok(sev && sev.regenCut === 1)
    step(g2, 1.5)
    assert.equal(g2.kind[(g2.body + 2) * g2.cols + 12], EMPTY)
    assert.ok(g2.motes.some(m => m.rich), 'severed REGEN should drop a rich gold mote')
  })

  it('builds surgical combo multipliers across consecutive cuts and decays after COMBO_WINDOW', () => {
    assert.equal(comboMultiplier(0), 1)
    assert.equal(comboMultiplier(1), 1)
    assert.equal(comboMultiplier(2), 1.5)
    assert.equal(comboMultiplier(3), 2)
    assert.equal(comboMultiplier(MAX_COMBO), 5)

    const g = still()
    // Three identical 4-cell branches hanging off separate columns.
    for (const baseX of [6, 12, 18]) {
      put(g, baseX - 1, g.body, STEM)
      put(g, baseX - 1, g.body + 1, STEM)
      put(g, baseX, g.body + 1, STEM)
      for (let y = g.body + 1; y <= g.body + 4; y++) put(g, baseX + 1, y, STEM)
    }
    const s1 = shoot(g, 6).find(e => e.t === 'sever')
    const s2 = shoot(g, 12).find(e => e.t === 'sever')
    const ev3 = shoot(g, 18)
    const s3 = ev3.find(e => e.t === 'sever')
    assert.equal(s1.combo, 1)
    assert.equal(s2.combo, 2)
    assert.equal(s3.combo, 3)
    assert.ok(ev3.some(e => e.t === 'combo' && e.combo === 3), 'combo milestone event at X3')
    assert.ok(s3.score > s1.score * 1.9, `combo X3 (${s3.score}) should pay 2x base (${s1.score})`)
    assert.equal(g.maxCombo, 3)
    assert.equal(g.bestCut, 4)

    // Letting COMBO_WINDOW pass resets combo cleanly to 0.
    step(g, COMBO_WINDOW + 0.5)
    assert.equal(g.combo, 0)

    // Jumping over a combo milestone (2 -> 4 on a 30+ cell cut) still emits the milestone event!
    const g2 = still()
    g2.combo = 2
    g2.comboTimer = COMBO_WINDOW
    put(g2, 10, g2.body, STEM)
    put(g2, 10, g2.body + 1, STEM)
    put(g2, 11, g2.body + 1, STEM)
    for (let y = g2.body + 1; y <= g2.body + 31; y++) put(g2, 12, y, STEM)
    const bigEv = shoot(g2, 11)
    assert.equal(g2.combo, 4)
    assert.ok(bigEv.some(e => e.t === 'combo' && e.combo === 4), 'jumping 2 -> 4 should emit combo milestone')
  })

  it('CROWN boss heart undergoes mitosis at half HP with an Aorta bridge that heals until severed', () => {
    const g = createGame({ cols: 36, rows: 45, rng: mulberry32(4) })
    startRun(g)
    g.layer = 4
    g.phase = 'between'
    g.phaseT = 99
    stepGame(g, DT, IDLE) // enters layer 5 CROWN
    assert.equal(g.layer, 5)
    assert.equal(g.species.name, 'CROWN')
    assert.equal(g.species.boss, true)
    assert.equal(g.hearts.length, 1, 'CROWN starts as one Apex Heart before mitosis')
    while (g.phase !== 'play') stepGame(g, DT, IDLE)
    g.species = { ...g.species, heartMove: 0, grow: 0, bud: 0, heal: 0 }
    g.events.length = 0

    // Burn the Apex Heart down to half HP with the Lance -> triggers Mitosis!
    g.lance = 99
    let splitEvent = null
    for (let t = 0; t < 4 && !splitEvent; t += DT) {
      stepGame(g, DT, { move: 0, target: g.hearts[0].x + 0.5, fire: false })
      splitEvent = g.events.find(e => e.t === 'mutate' && e.split) ?? null
      g.events.length = 0
    }
    assert.ok(splitEvent, 'CROWN heart did not undergo mitosis at half HP')
    assert.equal(g.bossSplit, true)
    assert.equal(g.hearts.length, 2, 'mitosis should create two twin hearts')
    assert.ok(g.hearts.every(h => h.alive && h.mutated), 'both split hearts should be alive and mutated')
    assert.ok(Math.abs(g.hearts[0].x - g.hearts[1].x) >= 4, 'split hearts must not overlap')
    assert.equal(flood(g, g.dist, -1), tissue(g) - g.dying.length, 'ceiling stayed connected after mitosis')

    // Verify Aorta artery bridge exists and heals an injured heart every 10 beats.
    g.lance = 0
    g.hearts[0].hp = Math.max(2, g.hearts[0].maxHp - 4)
    const hurtHp = g.hearts[0].hp
    const healEvents = step(g, 12)
    assert.ok(healEvents.some(e => e.t === 'aortaHeal'), 'Aorta bridge should heal injured split boss heart')
    assert.ok(g.hearts[0].hp > hurtHp, 'heart HP did not increase from Aorta healing')

    // Clear the Aorta bridge arteries -> healing stops!
    for (let i = 0; i < g.kind.length; i++) if (g.kind[i] === ARTERY) g.kind[i] = FLESH
    g.hearts[0].hp = 3
    const noHealEvents = step(g, 12)
    assert.ok(!noHealEvents.some(e => e.t === 'aortaHeal'), 'Aorta healed after bridge was removed')
    assert.equal(g.hearts[0].hp, 3)

    // Kill both split hearts -> layer collapses and advances to Layer 6 (MOSS Cycle 2).
    g.lance = 99
    const down1 = step(g, 4, { move: 0, target: g.hearts[0].x + 0.5, fire: false })
    assert.ok(down1.some(e => e.t === 'heartDown' && !e.last))
    assert.ok(down1.some(e => e.t === 'mutate' && !e.split), 'surviving boss heart should enrage')
    g.lance = 99
    const down2 = step(g, 4, { move: 0, target: g.hearts[1].x + 0.5, fire: false })
    assert.ok(down2.some(e => e.t === 'heartDown' && e.last))
    assert.equal(g.heartsKilled, 2)
  })

  it('CROWN edge mitosis split on narrow fields keeps twins separated and prowling without deadlocking', () => {
    for (const cols of [16, 12]) {
      const g = createGame({ cols, rows: 30, rng: mulberry32(7) })
      startRun(g)
      g.layer = 4
      g.phase = 'between'
      g.phaseT = 99
      stepGame(g, DT, IDLE) // enters layer 5 CROWN
      while (g.phase !== 'play') stepGame(g, DT, IDLE)
      g.species = { ...g.species, grow: 0, bud: 0, heal: 0, heartMove: 2 }
      // Move the single Apex Heart flush to the left edge before mitosis.
      const h = g.hearts[0]
      for (let y = 0; y < g.body; y++) for (let x = 0; x < g.cols; x++) g.kind[y * g.cols + x] = FLESH
      h.x = 2
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        g.kind[(h.y + dy) * g.cols + (h.x + dx)] = HEART
      }
      g.lance = 99
      let split = false
      for (let t = 0; t < 4 && !split; t += DT) {
        stepGame(g, DT, { move: 0, target: h.x + 0.5, fire: false })
        if (g.events.some(e => e.t === 'mutate' && e.split)) split = true
        g.events.length = 0
      }
      assert.ok(split, `cols=${cols}: edge mitosis did not trigger`)
      assert.equal(g.hearts.length, 2)
      const [h0, h1] = g.hearts
      assert.ok(Math.abs(h0.x - h1.x) >= (cols >= 14 ? 6 : 4), `cols=${cols}: twins too close (${h0.x}, ${h1.x})`)
      // Let several beats pass: at least one twin must actually prowl (no flip-flop deadlock).
      g.lance = 0
      g.arteryCalm = 0
      const startPos = `${h0.x},${h1.x}`
      step(g, 8)
      assert.notEqual(`${h0.x},${h1.x}`, startPos, `cols=${cols}: split twins deadlocked at ${startPos}`)
    }
  })

  it('drifts swaying spores within bounds and signals lanceReady near full charge', () => {
    const g = still()
    g.spores.push({ x: 15, y: g.body + 4, vx: 0, sway: 2.0, phase: 0, age: 0 })
    const startX = g.spores[0].x
    step(g, 0.35)
    assert.notEqual(g.spores[0].x, startX, 'swaying spore should drift horizontally')
    assert.ok(g.spores[0].x >= 0.5 && g.spores[0].x <= g.cols - 0.5)

    const need = chargeNeeded(g)
    g.charge = Math.ceil(need * 0.8) - 1
    g.motes.push({ x: g.cannon.x, y: g.rows + CANNON_DY - 0.5, vx: 0, vy: 1 })
    const ev = step(g, 0.2)
    assert.ok(ev.some(e => e.t === 'lanceReady'), 'lanceReady alert should fire at 80% charge')
  })
})

describe('Invasive: Round 2 — 3 rotating boss species', () => {
  it('rotates CROWN MITOSIS (L5), ARMORED NAUTILUS (L10), and SYNAPSE OVERMIND (L15) across boss layers', () => {
    assert.equal(bossKindForLayer(1), 'none')
    assert.equal(bossKindForLayer(5), 'mitosis')
    assert.equal(bossKindForLayer(10), 'nautilus')
    assert.equal(bossKindForLayer(15), 'overmind')
    assert.equal(bossKindForLayer(20), 'mitosis')
    assert.equal(bossKindForLayer(25), 'nautilus')
    assert.equal(bossKindForLayer(30), 'overmind')

    assert.equal(speciesFor(5).name, 'CROWN')
    assert.equal(speciesFor(5).bossKind, 'mitosis')
    assert.equal(speciesFor(10).name, 'NAUTILUS')
    assert.equal(speciesFor(10).bossKind, 'nautilus')
    assert.equal(speciesFor(15).name, 'OVERMIND')
    assert.equal(speciesFor(15).bossKind, 'overmind')
    assert.ok(speciesFor(25).heartHp > speciesFor(10).heartHp)
    assert.ok(speciesFor(30).heartHp > speciesFor(15).heartHp)
  })

  it('ARMORED NAUTILUS rotates its chitin valve slot, blocks off-valve Lance, and exposes its core when outer ribs are severed', () => {
    for (const cols of [36, 16]) {
      const g = createGame({ cols, rows: 45, rng: mulberry32(10) })
      startRun(g)
      g.layer = 9
      g.phase = 'between'
      g.phaseT = 99
      stepGame(g, DT, IDLE) // enters Layer 10 ARMORED NAUTILUS
      assert.equal(g.layer, 10)
      assert.equal(g.species.name, 'NAUTILUS')
      assert.equal(g.species.bossKind, 'nautilus')
      assert.equal(flood(g, g.dist, -1), tissue(g), `cols=${cols}: nautilus start should be 4-connected`)
      while (g.phase !== 'play') stepGame(g, DT, IDLE)
      g.species = { ...g.species, grow: 0, bud: 0, pod: 0 }
      g.events.length = 0

      const h = g.hearts[0]
      // Valve rotates on every 3rd beat and emits nautilusValve across distinct offsets.
      const initValve = g.nautilusValve
      const rotEvents = step(g, 4)
      const valveMoves = rotEvents.filter(e => e.t === 'nautilusValve')
      assert.ok(valveMoves.length > 0, `cols=${cols}: valve did not rotate`)
      assert.ok(valveMoves.some(e => e.offset !== initValve), 'valve offset should advance away from initial slot')
      assert.equal(flood(g, g.dist, -1), tissue(g) - g.dying.length, 'ceiling stayed connected after valve rotation')

      // Off-valve Lance hit while carapace is closed is deflected with Chitin clank (0 damage to heart).
      const closedOffset = g.nautilusValve === 0 ? 1 : 0
      const closedCol = h.x + closedOffset
      // Clear outer cells below heart in closedCol so Lance strikes the shielded heart directly.
      for (let y = h.y + 2; y < g.rows; y++) g.kind[y * g.cols + closedCol] = EMPTY
      const hpBeforeBlocked = h.hp
      g.lance = 0.25
      const blockedEv = step(g, 0.2, { move: 0, target: closedCol + 0.5, fire: false })
      assert.equal(h.hp, hpBeforeBlocked, 'off-valve Lance hit must be deflected by Nautilus carapace')
      assert.ok(blockedEv.some(e => e.t === 'clank' && e.kind === CHITIN), 'blocked hit should emit Chitin clank')

      // On-valve Lance hit penetrates the open slot and damages the Nautilus heart!
      const openCol = h.x + g.nautilusValve
      g.lance = 0.25
      const hitEv = step(g, 0.2, { move: 0, target: openCol + 0.5, fire: false })
      assert.ok(hitEv.some(e => e.t === 'heartHit'), 'on-valve Lance hit should damage Nautilus heart')
      assert.ok(h.hp < hpBeforeBlocked)
      g.lance = 0

      // Find an outer Shell Rib's soft ARTERY hinge stalk at y = g.body + 1 and amputate it in ONE bolt!
      let stalkCol = -1
      for (let x = 1; x < g.cols - 1; x++) {
        if (g.kind[(g.body + 1) * g.cols + x] === ARTERY && lowestIn(g, x) === g.body + 1) {
          const preview = inspectCut(g, (g.body + 1) * g.cols + x)
          if (preview.chitin >= 2) { stalkCol = x; break }
        }
      }
      assert.ok(stalkCol >= 0, `cols=${cols}: could not locate amputatable Nautilus shell rib hinge stalk`)
      const cutEv = shoot(g, stalkCol)
      assert.ok(cutEv.some(e => e.t === 'bossPhase' && e.boss === 'nautilus' && e.action === 'expose'), 'severing outer rib should expose Nautilus core')
      assert.ok(g.nautilusExposed > 0 && g.nautilusExposed <= NAUTILUS_EXPOSED_TIME)

      // While exposed, ANY column of the heart (including previously closed columns!) takes Lance damage.
      const hpWhileExposed = h.hp
      g.lance = 0.35
      step(g, 0.3, { move: 0, target: closedCol + 0.5, fire: false })
      assert.ok(h.hp < hpWhileExposed, 'exposed Nautilus core should take damage across all columns')
      g.lance = 0

      // Once exposure expires, carapace seals shut again!
      const closeEv = step(g, NAUTILUS_EXPOSED_TIME + 0.5)
      assert.ok(closeEv.some(e => e.t === 'bossPhase' && e.boss === 'nautilus' && e.action === 'close'), 'Nautilus carapace should seal after exposure expires')
      assert.equal(g.nautilusExposed, 0)

      // Dropping Nautilus to <= 50% HP triggers Phase-2 SHELL SURGE (re-armoring & mutating the heart).
      g.nautilusExposed = 5
      h.hp = Math.floor(h.maxHp / 2) + 1
      g.lance = 0.2
      const surgeEv = step(g, 0.15, { move: 0, target: h.x + 0.5, fire: false })
      assert.ok(surgeEv.some(e => e.t === 'bossPhase' && e.boss === 'nautilus' && e.action === 'surge'), `cols=${cols}: Nautilus should trigger Phase-2 SHELL SURGE at 50% HP`)
      assert.equal(g.bossSplit, true)
      assert.equal(h.mutated, true)
      assert.equal(g.nautilusExposed, 0)
    }
  })

  it('SYNAPSE OVERMIND pulses synchronized column relays and takes massive feedback shocks when ganglia are amputated', () => {
    const g = createGame({ cols: 36, rows: 45, rng: mulberry32(15) })
    startRun(g)
    g.layer = 14
    g.phase = 'between'
    g.phaseT = 99
    stepGame(g, DT, IDLE) // enters Layer 15 SYNAPSE OVERMIND
    assert.equal(g.layer, 15)
    assert.equal(g.species.name, 'OVERMIND')
    assert.equal(g.species.bossKind, 'overmind')
    assert.equal(flood(g, g.dist, -1), tissue(g), 'overmind start should be 4-connected')

    let startSynapses = 0
    for (let i = 0; i < g.kind.length; i++) if (g.kind[i] === SYNAPSE) startSynapses++
    assert.ok(startSynapses >= 2, `Overmind should spawn with >=2 Relay Ganglia (got ${startSynapses})`)

    while (g.phase !== 'play') stepGame(g, DT, IDLE)
    g.species = { ...g.species, grow: 0, bud: 0, pod: 0, heartMove: 0 }
    g.events.length = 0

    // Let Overmind run through its charge -> synchronized pulse cycle (park cannon aside so electric bolt doesn't stun it before shooting).
    g.cannon.x = 1.5
    const pulseEv = step(g, 8)
    assert.ok(pulseEv.some(e => e.t === 'overmindCharge'), 'Overmind did not emit telegraph charge event')
    const fired = pulseEv.find(e => e.t === 'overmindPulse')
    assert.ok(fired && fired.nodes.length >= 2, 'Overmind did not fire synchronized multi-column lightning pulse')
    assert.ok(g.spores.some(s => s.electric), 'Overmind pulse should launch electric column relay bolts')

    // Put Overmind into charged telegraph state, then surgically amputate a Relay Ganglion by shooting its bent ARTERY neck!
    g.spores = []
    g.cannon.stun = 0
    g.overmindCharged = true
    g.overmindPulseCols = [10]
    let neckCol = -1
    for (let x = 1; x < g.cols - 1; x++) {
      const y = lowestIn(g, x)
      if (y === g.body + 1 && g.kind[y * g.cols + x] === ARTERY) {
        if (inspectCut(g, y * g.cols + x).synapses >= 1) { neckCol = x; break }
      }
    }
    assert.ok(neckCol >= 0, 'could not find amputatable Overmind ganglion neck')
    const h = g.hearts[0]
    const hpBefore = h.hp
    const ampEv = shoot(g, neckCol)
    const shock = ampEv.find(e => e.t === 'feedbackShock' && e.amplified)
    assert.ok(shock, 'amputating a Relay Ganglion must trigger an amplified feedbackShock into the Overmind heart')
    assert.equal(shock.damage, OVERMIND_FEEDBACK_DMG)
    assert.equal(h.hp, hpBefore - OVERMIND_FEEDBACK_DMG)
    assert.equal(g.overmindCharged, false, 'amputating a Relay Ganglion should interrupt pending Overmind charge')
    assert.ok(ampEv.some(e => e.t === 'medal' && e.id === 'heartstrike'), 'amplified Overmind feedback should award HEARTSTRIKE medal')

    // Finishing the Overmind heart via another amputated ganglion collapses the layer!
    h.hp = OVERMIND_FEEDBACK_DMG - 1
    let neckCol2 = -1
    for (let x = 1; x < g.cols - 1; x++) {
      const y = lowestIn(g, x)
      if (y === g.body + 1 && g.kind[y * g.cols + x] === ARTERY) {
        if (inspectCut(g, y * g.cols + x).synapses >= 1) { neckCol2 = x; break }
      }
    }
    assert.ok(neckCol2 >= 0, 'second Relay Ganglion should exist')
    const killEv = shoot(g, neckCol2)
    assert.ok(killEv.some(e => e.t === 'heartDown' && e.last), 'feedback shock should be able to finish the Overmind heart')
    assert.equal(g.phase, 'collapse')
  })
})

describe('Invasive: Round 2 — Daily Specimen mode', () => {
  it('computes Oslo dates accurately and generates deterministic funny Latin specimens with par-cut targets', () => {
    // 2026-12-26 23:30 UTC is already 2026-12-27 00:30 in Europe/Oslo (UTC+1)!
    assert.equal(osloDateKey(new Date('2026-12-26T23:30:00Z')), '2026-12-27')
    assert.equal(osloDateKey(new Date('2026-12-26T12:00:00Z')), '2026-12-26')

    const a = dailySpecimenFor('2026-12-26')
    const b = dailySpecimenFor('2026-12-26')
    const c = dailySpecimenFor('2026-12-27')
    assert.deepEqual(a, b, 'same Oslo date must produce identical specimen')
    assert.notEqual(a.seed, c.seed, 'different Oslo dates should produce different seeds')
    assert.match(a.latinName, /^[A-Z]+ [A-Z]+$/, `expected binomial Latin name, got ${a.latinName}`)
    assert.ok(a.parCut >= 18 && a.parCut <= 28, `parCut=${a.parCut} out of expected range`)
  })

  it('plays deterministically, awards Par-Cut bonus, and ends cleanly with SPECIMEN DISSECTED on heart kill', () => {
    const g1 = createGame({ cols: 30, rows: 45, rng: mulberry32(999) })
    const g2 = createGame({ cols: 30, rows: 45, rng: mulberry32(123) })
    const s1 = startDaily(g1, '2026-12-26')
    const s2 = startDaily(g2, '2026-12-26')
    assert.equal(g1.mode, 'daily')
    assert.equal(s1.latinName, s2.latinName)
    assert.deepEqual([...g1.kind], [...g2.kind], 'daily specimen initial grid must be deterministic regardless of prior rng')
    assert.equal(flood(g1, g1.dist, -1), tissue(g1))

    // Hold growth still to test Par-Cut bonus + Specimen Clear cleanly.
    g1.species = { ...g1.species, grow: 0, bud: 0, heal: 0, pod: 0, heartMove: 0 }
    while (g1.phase !== 'play') stepGame(g1, DT, IDLE)
    for (let i = g1.body * g1.cols; i < g1.kind.length; i++) g1.kind[i] = EMPTY
    g1.tips = []
    g1.events.length = 0

    // Construct a hanging branch big enough to beat today's parCut in one cut.
    const need = s1.parCut
    put(g1, 4, g1.body, STEM)
    put(g1, 4, g1.body + 1, STEM)
    put(g1, 5, g1.body + 1, STEM)
    for (let y = g1.body + 1; y <= g1.body + 1 + need; y++) put(g1, 6, y, STEM)
    const parEv = shoot(g1, 5)
    assert.ok(parEv.some(e => e.t === 'dailyPar' && e.parCut === need), 'beating parCut should emit dailyPar event')
    assert.equal(g1.dailyParMet, true)

    // Kill all hearts of the Daily Specimen -> collapses and ends as dailyCleared victory (does NOT advance to Layer 2).
    g1.nautilusExposed = 99
    const finishEv = []
    for (const h of g1.hearts) {
      if (!h.alive) continue
      g1.lance = 99
      finishEv.push(...step(g1, 4, { move: 0, target: h.x + 0.5, fire: false }))
    }
    finishEv.push(...step(g1, 4))
    assert.ok(finishEv.some(e => e.t === 'dailyClear' && e.parMet === true), 'clearing daily specimen should emit dailyClear')
    assert.equal(g1.dailyCleared, true)
    assert.equal(g1.over, true)
    assert.equal(g1.layer, 1, 'Daily Specimen is a single-specimen dissection and must not advance to Layer 2')

    // Returning to Invasion mode must restore the game's original baseRng (no Daily PRNG leak).
    const baseRng = mulberry32(4242)
    const g3 = createGame({ cols: 30, rows: 45, rng: baseRng })
    startDaily(g3, '2026-12-26')
    assert.notEqual(g3.rng, baseRng, 'Daily Specimen should run on its deterministic daily PRNG')
    startRun(g3)
    assert.equal(g3.mode, 'invasion')
    assert.equal(g3.rng, baseRng, 'startRun must restore original baseRng after Daily Specimen')
  })
})

describe('Invasive: Round 2 — Surgical Precision Medals', () => {
  it('awards CLEAN AMPUTATION, CASCADE SURGEON, HEARTSTRIKE, and NO-MISS LAYER once per layer with bonus points', () => {
    const g = still()
    // Build a 16-cell hanging branch containing an ARTERY and CHITIN -> triggers CLEAN AMPUTATION + CASCADE SURGEON!
    put(g, 8, g.body, STEM)
    put(g, 8, g.body + 1, STEM)
    put(g, 9, g.body + 1, STEM)
    put(g, 10, g.body + 1, ARTERY)
    put(g, 10, g.body + 2, CHITIN, 3)
    for (let y = g.body + 3; y <= g.body + 16; y++) put(g, 10, y, STEM)
    const ev = shoot(g, 9)
    assert.ok(ev.some(e => e.t === 'medal' && e.id === 'clean_amputation' && e.bonus === MEDAL_META.clean_amputation.bonus))
    assert.ok(ev.some(e => e.t === 'medal' && e.id === 'cascade_surgeon' && e.bonus === MEDAL_META.cascade_surgeon.bonus))
    assert.equal(g.medals.clean_amputation, 1)
    assert.equal(g.medals.cascade_surgeon, 1)

    // A second big cut on the same layer must not spam duplicate medals on the same layer.
    put(g, 18, g.body, STEM)
    put(g, 18, g.body + 1, STEM)
    put(g, 19, g.body + 1, STEM)
    for (let y = g.body + 1; y <= g.body + 17; y++) put(g, 20, y, STEM)
    const ev2 = shoot(g, 19)
    assert.ok(!ev2.some(e => e.t === 'medal' && e.id === 'clean_amputation'), 'same medal must not repeat within one layer')

    // Burn the heart down with a clean Lance -> awards HEARTSTRIKE + NO-MISS LAYER (0 windows lost, 0 stuns)!
    g.lance = 99
    const killEv = step(g, 3, { move: 0, target: g.hearts[0].x + 0.5, fire: false })
    assert.ok(killEv.some(e => e.t === 'medal' && e.id === 'heartstrike'))
    assert.ok(killEv.some(e => e.t === 'medal' && e.id === 'no_miss_layer'))
    assert.equal(g.medals.heartstrike, 1)
    assert.equal(g.medals.no_miss_layer, 1)

    // Taking a stun prevents NO-MISS LAYER on a clean run.
    const g2 = still()
    g2.cannon.x = 10.5
    g2.spores.push({ x: 10.5, y: g2.rows - 2 })
    step(g2, 0.6)
    assert.equal(g2.layerStuns, 1)
    step(g2, STUN_TIME + 0.3)
    g2.lance = 99
    const killEv2 = step(g2, 3, { move: 0, target: g2.hearts[0].x + 0.5, fire: false })
    assert.ok(!killEv2.some(e => e.t === 'medal' && e.id === 'no_miss_layer'), 'spore snare must block NO-MISS LAYER medal')
  })
})

describe('Invasive: the page', () => {
  it('keeps the game out of the landing chunk, gates Hall of Fame strictly to Invasion mode, and exposes Field Guide & Daily Specimen', () => {
    const landing = readFileSync(new URL('../themes/invasive/Landing.vue', import.meta.url), 'utf8')
    assert.match(landing, /<ClientOnly>[\s\S]*?<Game[\s\S]*?<\/ClientOnly>/)
    assert.match(landing, /defineAsyncComponent\(\(\) => import\('\.\/Game\.vue'\)\)/)
    assert.doesNotMatch(landing, /^import .* from '\.\/Game\.vue'/m)
    assert.match(landing, /if \(activeMode\.value === 'invasion'\)[\s\S]{0,120}submitScore\('invasive', score\.value\)/)
    assert.match(landing, /DAILY SPECIMEN/)
    assert.match(landing, /FIELD GUIDE/)
    assert.doesNotMatch(landing, /new Date\(/, 'Landing.vue must not call new Date() directly during SSR render')
    assert.match(readFileSync(new URL('../themes/leaderboard/games.ts', import.meta.url), 'utf8'), /id: 'invasive'/)

    // Game.vue pause overlay & shake guards + responsive phone banner scaling/wrapping.
    const gameVue = readFileSync(new URL('../themes/invasive/Game.vue', import.meta.url), 'utf8')
    assert.match(gameVue, /function drawHud\([\s\S]{0,120}if \(paused\.value\) return/)
    assert.match(gameVue, /\(reducedMotion \|\| paused\.value\) \? 0 : shake/)
    assert.match(gameVue, /fitBigScale\(/)
    assert.match(gameVue, /wrapText\(/)
  })
})
