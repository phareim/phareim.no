// Wave 9 diorama craft & P6 pacing tests:
//   - `render/paper/hiss.ts` (`paceHiss`: dropout wake vs burning-page glides vs reducedMotion)
//   - `render/side.ts` (`stepRibbonSpring`: hero draft sway, clamping, damping to rest, reducedMotion)
//   - `render/paper/lakeSun.ts` (`lakeSetFor` & `LAKE_SHEET_FOILS`: Side A <-> Side B sun & moon row wipe)
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const resolveDir = fileURLToPath(new URL('../themes/zelda/', import.meta.url))
const { outputFiles: [bundle] } = await build({
  stdin: {
    contents: `
      export { paceHiss } from './render/paper/hiss'
      export { stepRibbonSpring } from './render/side'
      export { lakeSetFor, LAKE_SHEET_FOILS } from './render/paper/lakeSun'
      export { dyingPhase, REWIND_DUR } from './render/door'
      export { sundialShadow, SUNDIAL_AT } from './render/paper/zones/coast'
      export { createPaceState, everyNth, clearPaceLatches } from './pace'
    `,
    resolveDir,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
})

const M = await import('data:text/javascript;base64,' + Buffer.from(bundle.text).toString('base64'))

const CALM = {
  input: false, heroBusy: false, mode: 'play', eventActive: false,
  viewBusy: false, cameraMoved: false, foeNear: false, fxActive: false,
}

const clockNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

function restingPace() {
  M.clearPaceLatches()
  const ps = M.createPaceState()
  const now = clockNow()
  ps.calmSince = now - 25_000
  assert.equal(M.everyNth(now, CALM, ps), 5, 'baseline >20 s calm is resting (12 FPS)')
  assert.equal(ps.mode, 'rest')
  return ps
}

describe('Wave 9 living cut-paper diorama & P6 pacing', () => {
  it('hiss.ts paceHiss(): wakes 60 Hz on VHS dropouts, holds 30 Hz on burning pages, respects reducedMotion', () => {
    // 1. Active dropout band -> full pace (wake)
    const psDrop = restingPace()
    assert.equal(M.paceHiss(false, true, true), 'wake')
    assert.equal(M.everyNth(clockNow() + 10, CALM, psDrop), 1, 'VHS dropout wakes resting pacer to 60 Hz')
    assert.equal(psDrop.mode, 'full')

    // 2. Rising torn pages (no dropout) -> on-twos (glides)
    const psPages = restingPace()
    assert.equal(M.paceHiss(false, false, true), 'glides')
    assert.equal(M.everyNth(clockNow() + 10, CALM, psPages), 2, 'burning pages hold resting pacer at 30 Hz')
    assert.equal(psPages.mode, 'twos')

    // 3. Calm static zone (no dropout, no pages) -> stays resting
    const psCalm = restingPace()
    assert.equal(M.paceHiss(false, false, false), 'none')
    assert.equal(M.everyNth(clockNow() + 10, CALM, psCalm), 5)
    assert.equal(psCalm.mode, 'rest')

    // 4. reducedMotion suppresses both wake and glides
    const psRed = restingPace()
    assert.equal(M.paceHiss(true, true, true), 'none')
    assert.equal(M.everyNth(clockNow() + 10, CALM, psRed), 5)
    assert.equal(psRed.mode, 'rest')
    M.clearPaceLatches()
  })

  it('side.ts stepRibbonSpring(): responds to hero draft, clamps safely, damps cleanly to rest, and freezes under reducedMotion', () => {
    const sp = { angle: 0, vel: 0 }
    // Hero jump/swing draft impulse kicks the ribbon into motion
    assert.equal(M.stepRibbonSpring(sp, 1 / 60, 26, false), true)
    assert.ok(sp.angle > 0 && sp.vel > 0, 'positive impulse bends ribbon right')

    // Huge impulse stays clamped to <= 6.5 logical px
    let peak = 0
    for (let i = 0; i < 40; i++) {
      M.stepRibbonSpring(sp, 1 / 60, i === 0 ? 120 : 0, false)
      peak = Math.max(peak, Math.abs(sp.angle))
    }
    assert.ok(peak <= 6.5 + 1e-6, `ribbon tip stays clamped (${peak})`)

    // Without further impulses, damps back to exact rest (releasing glides())
    let active = true
    for (let i = 0; i < 400; i++) {
      active = M.stepRibbonSpring(sp, 1 / 60, 0, false)
    }
    assert.equal(active, false, 'ribbon settles completely back to rest')
    assert.equal(sp.angle, 0)
    assert.equal(sp.vel, 0)

    // reducedMotion zeros immediately even under impulse
    sp.angle = 3.2
    sp.vel = 15
    assert.equal(M.stepRibbonSpring(sp, 1 / 60, 40, true), false)
    assert.equal(sp.angle, 0)
    assert.equal(sp.vel, 0)
  })

  it('lakeSun.ts lakeSetFor(): wipes both sun (SUN_A -> SUN_B) and moon (MOON -> MOON_B) row-by-row with sideMix', () => {
    assert.equal(M.LAKE_SHEET_FOILS, 32, '12 SUN_A + 12 SUN_B + 4 MOON + 4 MOON_B foils on one sheet')
    // Sun
    assert.equal(M.lakeSetFor(false, 0.2, 0), 'SUN_A')
    assert.equal(M.lakeSetFor(false, 0.2, 1), 'SUN_B')
    assert.equal(M.lakeSetFor(false, 0.25, 0.5), 'SUN_B')
    assert.equal(M.lakeSetFor(false, 0.75, 0.5), 'SUN_A')
    // Moon
    assert.equal(M.lakeSetFor(true, 0.2, 0), 'MOON')
    assert.equal(M.lakeSetFor(true, 0.2, 1), 'MOON_B')
    assert.equal(M.lakeSetFor(true, 0.25, 0.5), 'MOON_B')
    assert.equal(M.lakeSetFor(true, 0.75, 0.5), 'MOON')
  })

  it('door.ts dyingPhase(): G5 tape spills across death, hides HUD cleanly, shows REW card, then rewinds taut on respawn', () => {
    assert.ok(M.REWIND_DUR > 0.5 && M.REWIND_DUR <= 1)
    // Early spin (0.3 s): no spill yet, HUD stays up
    const early = M.dyingPhase(0.3, null)
    assert.equal(early.spilled, 0)
    assert.equal(early.hud, true)
    assert.equal(early.rewCard, false)

    // Mid-spill (1.2 s): tape unspooling, HUD stepped out
    const mid = M.dyingPhase(1.2, null)
    assert.ok(mid.spilled > 0.4 && mid.spilled < 0.7)
    assert.ok(mid.curtain > 0.4)
    assert.equal(mid.hud, false)

    // Full eaten tape (1.7 s): full dark curtain + REW card visible
    const full = M.dyingPhase(1.7, null)
    assert.equal(full.spilled, 1)
    assert.equal(full.curtain, 1)
    assert.equal(full.rewCard, true)
    assert.equal(full.hud, false)

    // Post-respawn mechanical rewind: starts dark+spilled+tracking, zips taut and restores HUD
    const rw0 = M.dyingPhase(null, 0.1)
    assert.ok(rw0.spilled > 0.85 && rw0.tracking && rw0.rewCard && !rw0.hud)
    const rwMid = M.dyingPhase(null, 0.65)
    assert.ok(rwMid.spilled < rw0.spilled && rwMid.hud && rwMid.tracking)
    const rwEnd = M.dyingPhase(null, 1)
    assert.equal(rwEnd.spilled, 0)
    assert.equal(rwEnd.curtain, 0)
    assert.equal(rwEnd.hud, true)
  })

  it('zones/coast.ts sundialShadow(): frozen at 20:33 pre-Prism, sweeps west->north->east post-Prism, faint moon at midnight', () => {
    assert.deepEqual(M.SUNDIAL_AT, { x: 53.5, z: 30.2 })
    // Pre-Prism (`daytime === null`): stuck at 20:33 dusk east-northeast
    const stuck = M.sundialShadow(null)
    assert.equal(stuck.stuck, true)
    assert.equal(stuck.visible, true)
    assert.equal(stuck.moon, false)
    assert.ok(stuck.angle > 1.0 && stuck.length === 1.0)

    // Post-Prism dawn (440): long shadow pointing west (negative angle)
    const dawn = M.sundialShadow(440)
    assert.equal(dawn.stuck, false)
    assert.equal(dawn.visible, true)
    assert.ok(dawn.angle < -1.0 && dawn.length > 0.9)

    // Solar noon (580): short straight-north shadow (~0 rad)
    const noon = M.sundialShadow(580)
    assert.equal(noon.visible, true)
    assert.ok(Math.abs(noon.angle) < 1e-6 && noon.length < 0.5)

    // Post-Prism dusk (0): matches 20:33 dusk angle cleanly
    const dusk = M.sundialShadow(0)
    assert.equal(dusk.visible, true)
    assert.ok(Math.abs(dusk.angle - stuck.angle) < 1e-6)

    // Midnight (230): faint moonlight shadow
    const night = M.sundialShadow(230)
    assert.equal(night.visible, true)
    assert.equal(night.moon, true)
    assert.ok(Math.abs(night.angle) < 1e-6)
  })
})
