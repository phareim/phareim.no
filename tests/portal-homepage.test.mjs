// The editable homepage (`homepage.html`) and its parser (`themes/portal/homepageParser.ts`):
// parses Petter's intro, social spots (LinkedIn, X, GitHub, Bluesky, Facebook, writing),
// and the stairs to the Neon Coast; rejects unsafe URLs; carries no email address.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

let parseHomepageHtml
let stairsMod
let landingHelpers
before(async () => {
  const bundle = (entry) => esbuild.buildSync({
    entryPoints: [resolve(root, entry)],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'neutral',
    logLevel: 'error',
  })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(bundle('themes/portal/homepageParser.ts').outputFiles[0].text).toString('base64'))
  parseHomepageHtml = mod.parseHomepageHtml
  stairsMod = await import('data:text/javascript;base64,' + Buffer.from(bundle('themes/zelda/world/stairs.ts').outputFiles[0].text).toString('base64'))
  const landingSrc = readFileSync(resolve(root, 'themes/portal/Landing.vue'), 'utf8')
  const helperMatch = landingSrc.match(/<script lang="ts">([\s\S]*?)<\/script>/)
  assert.ok(helperMatch, 'Landing.vue exports its pure portal-boundary helpers in <script lang="ts">')
  const js = esbuild.transformSync(helperMatch[1], { loader: 'ts', format: 'esm' }).code
  landingHelpers = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
})

describe('editable homepage (homepage.html)', () => {
  it('parses intro and social profiles cleanly', () => {
    const raw = readFileSync(resolve(root, 'homepage.html'), 'utf8')
    const parsed = parseHomepageHtml(raw)

    assert.match(parsed.introHtml, /Petter Hareim/)
    assert.ok(!/mailto:|[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]/i.test(raw.replace(/<!--[\s\S]*?-->/g, '')), 'homepage.html carries no email address')

    const ids = parsed.spots.map(s => s.id)
    for (const expected of ['linkedin', 'x', 'github', 'bluesky', 'facebook']) {
      assert.ok(ids.includes(expected), `missing expected social spot: ${expected}`)
    }
    for (const spot of parsed.spots) {
      assert.ok(spot.label.length > 0, `${spot.id} has a label`)
      assert.match(spot.href, /^https:\/\//, `${spot.id} has an https URL`)
      assert.ok(spot.detailsHtml.length > 10, `${spot.id} has profile details`)
      assert.match(spot.accent, /^#[0-9a-f]{3,8}$/i, `${spot.id} has a hex accent`)
    }
  })

  it('sanitizes non-http hrefs and falls back unknown icons to globe', () => {
    const parsed = parseHomepageHtml(`
      <header data-intro><h1>Test</h1></header>
      <section data-spots>
        <article data-spot="bad" data-icon="nope" data-label="Bad" data-href="javascript:alert(1)" data-accent="not-a-color">
          <p>Details</p>
        </article>
      </section>
    `)
    assert.equal(parsed.spots.length, 1)
    assert.equal(parsed.spots[0].icon, 'globe')
    assert.equal(parsed.spots[0].href, '')
    assert.equal(parsed.spots[0].accent, '#e08a4c')
  })

  it('keeps one profile through each gap in both directions, but releases it off the row or when stopped', () => {
    const { SIGNS, signs, signX, signAt } = stairsMod
    const spots = parseHomepageHtml(readFileSync(resolve(root, 'homepage.html'), 'utf8')).spots
    const original = SIGNS.slice()
    SIGNS.splice(0, SIGNS.length, ...spots)
    try {
      for (const direction of [1, -1]) {
        for (let i = 0; i < spots.length; i++) {
          const next = i + direction
          const mid = signX(i) + direction * signs.gap / 2
          assert.equal(signAt(mid, 1.5), -1, 'standing in a gap')
          assert.equal(signAt(mid, 2.5, i), -1, 'leaving the row')
          if (!spots[next]) {
            assert.equal(signAt(mid, 1.5, i), -1, 'walking past the outermost sign')
            continue
          }
          let at = i
          for (let step = 1; step <= 100; step++) {
            at = signAt(signX(i) + direction * signs.gap * step / 100, 1.5, at)
            assert.ok(at === i || at === next, 'no intro between signs')
            if (step === 50) assert.equal(at, i, 'keep the previous profile until the next is reached')
          }
          assert.equal(at, next)
        }
      }
    } finally {
      SIGNS.splice(0, SIGNS.length, ...original)
    }
  })

  it('has a flight of stairs that goes step by step from the terrace, through the house, to the plaza', () => {
    const { STAIRS, STAIR_MID, TERRACE, HOME_SPOT, FOOT_SPOT, houseY, frontOf } = stairsMod
    const at = z => houseY('overworld', STAIR_MID, z)
    const heights = []
    for (let z = STAIRS.z0; z < STAIRS.z1; z += 0.01) heights.push(at(z))
    assert.equal(heights[0], TERRACE.y, 'the head of the stairs is level with the terrace')
    assert.ok(heights.every((y, i) => !i || y <= heights[i - 1]), 'it only goes down')
    assert.ok(heights.every((y, i) => !i || heights[i - 1] - y < 0.05), 'and nowhere drops off')
    // Treads, not a ramp: half the way is level.
    assert.ok(heights.filter((y, i) => i && y === heights[i - 1]).length > heights.length * 0.4, 'it has treads')
    assert.ok(Math.abs(at(STAIRS.z1 - 0.001) - STAIRS.foot) < 0.05, 'the foot is level with the plaza')
    assert.equal(at(FOOT_SPOT.y), null)
    // Up against the railing the hero is drawn in front of his feet (2.66 at most), and still on the terrace.
    assert.equal(houseY('overworld', 19, 2.66 + 0.375), TERRACE.y)
    assert.equal(houseY('home', STAIR_MID, 4.5), null, 'no other map has it')
    // The page is up on the terrace and gone in the town.
    assert.equal(frontOf('overworld', HOME_SPOT.x, HOME_SPOT.y), 1)
    assert.equal(frontOf('overworld', FOOT_SPOT.x, FOOT_SPOT.y), 0)
  })

  it('keeps the square walk/talk hint separate from terrace movement until the hero steps off the stairs', () => {
    const { shouldDismissSquareHint } = landingHelpers
    const landingSrc = readFileSync(resolve(root, 'themes/portal/Landing.vue'), 'utf8')
    assert.match(landingSrc, /portal-hint--gone':\s*movedSquare\s*\|\|\s*phase\s*!==\s*'play'/, 'portal-hint uses movedSquare, not terrace moved')
    assert.match(landingSrc, /<HomePage[^>]*:moved="moved"/, 'HomePage keeps its own terrace moved flag')

    // On the terrace or still descending the stairs: do not dismiss the square hint yet.
    assert.equal(shouldDismissSquareHint({ atHome: true, movedSquare: false, phase: 'play', frontK: 1, paused: false, panel: false }), false)
    assert.equal(shouldDismissSquareHint({ atHome: false, movedSquare: false, phase: 'play', frontK: 0.35, paused: false, panel: false }), false)
    // Once on the plaza in live play: first fresh input dismisses it.
    assert.equal(shouldDismissSquareHint({ atHome: false, movedSquare: false, phase: 'play', frontK: 0, paused: false, panel: false }), true)
    // Not while paused, in a panel, already dismissed, or after winning.
    assert.equal(shouldDismissSquareHint({ atHome: false, movedSquare: false, phase: 'play', frontK: 0, paused: true, panel: false }), false)
    assert.equal(shouldDismissSquareHint({ atHome: false, movedSquare: false, phase: 'play', frontK: 0, paused: false, panel: true }), false)
    assert.equal(shouldDismissSquareHint({ atHome: false, movedSquare: true, phase: 'play', frontK: 0, paused: false, panel: false }), false)
    assert.equal(shouldDismissSquareHint({ atHome: false, movedSquare: false, phase: 'won', frontK: 0, paused: false, panel: false }), false)
  })

  it('routes browser Back to stairs only on the PHAREIM.NO square, and opens pause away from it', () => {
    const { isSquareLabel, decideBackAction } = landingHelpers

    // Only PHAREIM.NO with no away-map flag counts as the town square.
    assert.equal(isSquareLabel('Map: Phareim.no', false), true)
    assert.equal(isSquareLabel('Open map: PHAREIM.NO', false), true)
    assert.equal(isSquareLabel('Map: Phareim.no', true), false)
    for (const label of [null, undefined, '', 'Map', 'Map: The Neon Shrine', 'Map: Horizon Lab', 'Map: The Deep Lab', 'Map: Whisper Woods', 'Map: The Wildwood', 'Map: The Label', 'Map: The Beach', 'Map: The Understory']) {
      assert.equal(isSquareLabel(label, false), false, `away label must not match square: ${String(label)}`)
    }

    // Back on the square or Forward from the terrace still walks the stairs.
    assert.equal(decideBackAction({ atHome: false, onCoast: false, phase: 'play', onSquare: true, paused: false, panel: false, talking: false }), 'stairs')
    assert.equal(decideBackAction({ atHome: true, onCoast: true, phase: 'play', onSquare: false, paused: false, panel: false, talking: false }), 'stairs')

    // Back away from the square (dungeon, interior, side view, wilderness) opens pause instead of climbing stairs.
    assert.equal(decideBackAction({ atHome: false, onCoast: false, phase: 'play', onSquare: false, paused: false, panel: false, talking: false }), 'pause')

    // Already paused, talking, in a panel, or won away from the square: stay put without yanking or toggling pause off.
    assert.equal(decideBackAction({ atHome: false, onCoast: false, phase: 'play', onSquare: false, paused: true, panel: false, talking: false }), 'stay')
    assert.equal(decideBackAction({ atHome: false, onCoast: false, phase: 'play', onSquare: false, paused: false, panel: true, talking: false }), 'stay')
    assert.equal(decideBackAction({ atHome: false, onCoast: false, phase: 'play', onSquare: false, paused: false, panel: false, talking: true }), 'stay')
    assert.equal(decideBackAction({ atHome: false, onCoast: false, phase: 'won', onSquare: false, paused: false, panel: false, talking: false }), 'stay')
  })
})
