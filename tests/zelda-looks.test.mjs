// The frontier's realm looks (themes/zelda/render/looks.ts): every look has a row in every table,
// and its palette and mood lighting colours are valid hex values.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')

async function load() {
  const out = esbuild.buildSync({
    stdin: { contents: `export * from './render/looks'`, resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
}

let L
before(async () => { L = await load() })

describe('the realm looks', () => {
  it('each have their row in every table with valid palette and mood lighting colours', () => {
    assert.ok(L.REALM_LOOKS.length >= 6)
    for (const look of L.REALM_LOOKS) {
      for (const [name, table] of Object.entries({ CLASSIC: L.CLASSIC, GROUND: L.GROUND, MOOD: L.MOOD })) {
        assert.ok(table[look], `${name} has ${look}`)
      }
      assert.equal(L.realmLook(look), look)
      const mood = L.MOOD[look]
      assert.ok(mood.lamps > 0 && mood.glow > 0 && mood.hero >= 0 && mood.hero <= 1 && Array.isArray(mood.life), look)
      for (const c of [...mood.lamp, mood.raysColor, ...mood.sky, mood.water]) {
        assert.match(c, /^#[0-9a-f]{6}$/, `${look}: ${c}`)
      }
    }
    for (const other of [undefined, 'wild', 'lab', 'coast']) assert.equal(L.realmLook(other), null)
  })
})
