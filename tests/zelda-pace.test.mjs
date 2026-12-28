// P6 ON TWOS (`themes/zelda/pace.ts`): pure cadence tests across 30/60/90/120/144 Hz,
// every single wake fact, 0.9 s -> on-twos, 20 s -> resting 12 FPS, same-frame wakeup, and dt beat snapping.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')
const out = esbuild.buildSync({
  stdin: { contents: `export * from './pace'`, resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
})
const P = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))

const CALM = {
  input: false,
  heroBusy: false,
  mode: 'play',
  eventActive: false,
  viewBusy: false,
  cameraMoved: false,
  foeNear: false,
  fxActive: false,
  onFront: false,
}

function feedHz(state, hz, frames = 20, startMs = 1000, facts = { ...CALM, input: true }) {
  const step = 1000 / hz
  let t = startMs
  let n = 1
  for (let i = 0; i < frames; i++) {
    t += step
    n = P.everyNth(t, facts, state)
  }
  return { t, n }
}

describe('P6 ON TWOS pacing (`themes/zelda/pace.ts`)', () => {
  it('caps high-refresh displays (120/144 Hz -> n=2) while keeping 30/60/90 Hz at n=1', () => {
    for (const [hz, expected] of [[30, 1], [60, 1], [90, 1], [120, 2], [144, 2]]) {
      const s = P.createPaceState()
      const { n } = feedHz(s, hz)
      assert.equal(n, expected, `${hz} Hz active stride`)
      assert.equal(s.mode, 'full')
    }
  })

  it('drops to on-twos after 0.9 s calm and resting (~12 FPS) after 20 s, while keeping 30 Hz low-power at n=1 on twos', () => {
    // 60 Hz: 1 -> 2 (30 FPS) -> 5 (12 FPS)
    {
      const s = P.createPaceState()
      let { t } = feedHz(s, 60)
      assert.equal(P.everyNth(t + 16.67, CALM, s), 1)
      assert.equal(s.mode, 'full')
      assert.equal(P.everyNth(t + 16.67 + 950, CALM, s), 2)
      assert.equal(s.mode, 'twos')
      assert.equal(P.everyNth(t + 16.67 + 20_500, CALM, s), 5)
      assert.equal(s.mode, 'rest')
    }

    // 120 Hz: 2 -> 4 (30 FPS) -> 10 (12 FPS)
    {
      const s = P.createPaceState()
      let { t } = feedHz(s, 120)
      assert.equal(P.everyNth(t + 8.33, CALM, s), 2)
      assert.equal(P.everyNth(t + 8.33 + 950, CALM, s), 4)
      assert.equal(P.everyNth(t + 8.33 + 20_500, CALM, s), 10)
    }

    // 30 Hz low-power phone: stays n=1 on twos (never drops to 15 FPS), rests at ~10-12 FPS
    {
      const s = P.createPaceState()
      let { t } = feedHz(s, 30)
      assert.equal(P.everyNth(t + 33.33, CALM, s), 1)
      assert.equal(P.everyNth(t + 33.33 + 950, CALM, s), 1, '30 Hz low-power never halves to 15 FPS on twos')
      assert.equal(s.mode, 'twos')
      const restN = P.everyNth(t + 33.33 + 20_500, CALM, s)
      assert.ok(restN >= 2 && restN <= 3, `30 Hz resting stride ${restN}`)
    }
  })

  it('keeps full pace whenever ANY single wake fact is active, and allows front-page terrace calm', () => {
    const busyCases = [
      { ...CALM, input: true },
      { ...CALM, heroBusy: true },
      { ...CALM, mode: 'pause' },
      { ...CALM, eventActive: true },
      { ...CALM, viewBusy: true },
      { ...CALM, cameraMoved: true },
      { ...CALM, foeNear: true },
      { ...CALM, fxActive: true },
    ]
    for (const facts of busyCases) {
      const s = P.createPaceState()
      const { t } = feedHz(s, 60)
      assert.equal(P.everyNth(t + 16.67, CALM, s), 1)
      assert.equal(P.everyNth(t + 16.67 + 25_000, CALM, s), 5)
      assert.equal(P.everyNth(t + 16.67 + 25_016.67, facts, s), 1, `must wake on ${JSON.stringify(facts)}`)
      assert.equal(s.mode, 'full')
    }
    // Front page (`onFront: true`) slows cleanly even outside `'play'`
    const sf = P.createPaceState()
    const { t } = feedHz(sf, 60)
    const frontCalm = { ...CALM, mode: 'title', onFront: true }
    P.everyNth(t + 16.67, frontCalm, sf)
    assert.equal(P.everyNth(t + 16.67 + 1000, frontCalm, sf), 2)
    assert.equal(sf.mode, 'twos')
  })

  it('draws on the exact same frame a key arrives (50 of 50), and cuts 10 s idle terrace draws nearly in half', () => {
    // 10 s standing on the terrace at 60 Hz: ~600 ticks -> ~330 draws
    const pacer = P.createPacer()
    let t = 1000
    let draws = 0
    for (let i = 0; i < 600; i++) {
      t += 1000 / 60
      const r = pacer.step(t, 1 / 60, CALM)
      if (r.draw) draws++
    }
    assert.ok(draws >= 300 && draws <= 360, `expected ~330 draws over 10 s idle, got ${draws}`)

    // 50 random wakeups during on-twos and resting: every single one draws on that exact frame!
    for (let trial = 0; trial < 50; trial++) {
      const p = P.createPacer()
      let now = 5000
      const warmTicks = trial < 25 ? 80 + trial : 1250 + trial
      for (let i = 0; i < warmTicks; i++) {
        now += 1000 / 60
        p.step(now, 1 / 60, CALM)
      }
      now += 1000 / 60
      const res = p.step(now, 1 / 60, { ...CALM, input: true })
      assert.equal(res.draw, true, `trial ${trial} must paint on the exact wakeup frame`)
      assert.equal(res.mode, 'full')
    }
  })

  it('snaps jittery dt within 12% of 1..4 screen beats and clamps to MAX_DT', () => {
    const b60 = 1 / 60
    assert.ok(Math.abs(P.snapDt(0.0175, 60) - b60) < 1e-9, 'within 12% of 1 beat snaps to 1/60')
    assert.ok(Math.abs(P.snapDt(0.032, 60) - 2 * b60) < 1e-9, 'within 12% of 2 beats snaps to 2/60')
    assert.ok(Math.abs(P.snapDt(0.049, 60) - 3 * b60) < 1e-9, 'within 12% of 3 beats snaps to 3/60')
    assert.ok(Math.abs(P.snapDt(0.068, 60) - 4 * b60) < 1e-9, 'within 12% of 4 beats snaps to 4/60')
    assert.equal(P.snapDt(0.025, 60), 0.025, 'outside 12% stays as measured')
    assert.equal(P.snapDt(0.4, 60), P.MAX_DT, 'clamps to MAX_DT (0.1)')
    assert.equal(P.snapDt(0, 60), 0)
  })

  it('wake(seconds) holds full pace from idle/rest on the exact same frame and extends overlapping windows', () => {
    P.clearPaceLatches()
    const p = P.createPacer()
    let t = 1000
    for (let i = 0; i < 1300; i++) {
      t += 1000 / 60
      p.step(t, 1 / 60, CALM)
    }
    assert.equal(p.mode(), 'rest', 'should reach 12 FPS resting after >20 s calm')

    // Trigger wake(0.4) -> must wake immediately on this very frame and stay full for 400 ms
    t += 1000 / 60
    P.wake(0.4, t)
    const r0 = p.step(t, 1 / 60, CALM)
    assert.equal(r0.draw, true)
    assert.equal(r0.mode, 'full')
    assert.equal(r0.n, 1)

    // Shorter overlapping wake(0.1) must not shorten the 0.4 s window
    P.wake(0.1, t + 100)
    const rMid = p.step(t + 300, 1 / 60, CALM)
    assert.equal(rMid.mode, 'full')
    assert.equal(rMid.n, 1)

    // After wake expires + 0.95 s calm, drops cleanly back to on-twos
    p.step(t + 450, 1 / 60, CALM)
    const rAfter = p.step(t + 450 + 950, 1 / 60, CALM)
    assert.equal(rAfter.mode, 'twos')
    assert.equal(rAfter.n, 2)
    P.clearPaceLatches()
  })

  it('glides() holds pace at on-twos (30 FPS) and prevents dropping to 12 FPS resting while active', () => {
    P.clearPaceLatches()
    const s = P.createPaceState()
    const { t } = feedHz(s, 60)
    P.everyNth(t + 16.67, CALM, s)
    // Past 20 s calm while gliding -> holds at twos (n=2), never rest (n=5)
    P.glides(0.25, t + 25_000)
    assert.equal(P.everyNth(t + 25_050, CALM, s), 2)
    assert.equal(s.mode, 'twos')

    // Once glide latch expires, seamlessly resumes resting (n=5)
    assert.equal(P.everyNth(t + 25_400, CALM, s), 5)
    assert.equal(s.mode, 'rest')

    // Calling glides() while already resting promotes back to on-twos (n=2)
    P.glides(0.25, t + 25_450)
    assert.equal(P.everyNth(t + 25_500, CALM, s), 2)
    assert.equal(s.mode, 'twos')
    P.clearPaceLatches()
  })
})
