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
})

describe('editable homepage (homepage.html)', () => {
  it('parses intro, social profiles, and stairs down to the Neon Coast cleanly', () => {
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

    assert.ok(parsed.stairs.title.length > 0)
    assert.ok(parsed.stairs.subtitle.length > 0)
  })

  it('sanitizes non-http hrefs and falls back unknown icons to globe', () => {
    const parsed = parseHomepageHtml(`
      <header data-intro><h1>Test</h1></header>
      <section data-spots>
        <article data-spot="bad" data-icon="nope" data-label="Bad" data-href="javascript:alert(1)" data-accent="not-a-color">
          <p>Details</p>
        </article>
      </section>
      <aside data-stairs><strong data-stairs-title>Down</strong><span data-stairs-sub>Outside</span></aside>
    `)
    assert.equal(parsed.spots.length, 1)
    assert.equal(parsed.spots[0].icon, 'globe')
    assert.equal(parsed.spots[0].href, '')
    assert.equal(parsed.spots[0].accent, '#e08a4c')
    assert.equal(parsed.stairs.title, 'Down')
    assert.equal(parsed.stairs.subtitle, 'Outside')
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
})
