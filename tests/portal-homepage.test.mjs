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
before(async () => {
  const out = esbuild.buildSync({
    entryPoints: [resolve(root, 'themes/portal/homepageParser.ts')],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'neutral',
    logLevel: 'error',
  })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
  parseHomepageHtml = mod.parseHomepageHtml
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

    assert.match(parsed.stairs.title, /Neon Coast/i)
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
})
