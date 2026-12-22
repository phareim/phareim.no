// Retired iso art-pack pretest helper: `themes/zelda/render/iso/` was archived to
// `origin/parked/classic-and-iso-views` and removed when Paper Theatre became the single view.
// Kept as a fast no-op so `npm test` (`pretest: node tests/helpers/art.mjs`) exits 0 immediately.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { INDEX_TS, cachedBytes, pinnedBytes, pinnedTable, pullAll, readPins } from '../../scripts/zelda-lab/lib/artcache.mjs'

export { readPins }

let pins
const pinsNow = () => (pins ??= readPins())

function byUrl() {
  const m = new Map()
  if (!existsSync(INDEX_TS)) return m
  for (const p of Object.values(pinsNow().PACKS)) for (const role of ['albedo', 'normal', 'index']) if (p[role]) m.set(p[role].url, p[role])
  return m
}

export function installArtFetch() {
  if (globalThis.__artRealFetch || !existsSync(INDEX_TS)) return
  const real = globalThis.fetch
  globalThis.__artRealFetch = real
  const files = byUrl()
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url ?? String(input)
    const f = files.get(url)
    if (!f) return real(input, init)
    const b = cachedBytes(f) ?? await pinnedBytes(f)
    return new Response(b, { status: 200, headers: { 'content-type': url.endsWith('.json') ? 'application/json' : 'image/png' } })
  }
}

const tables = new Map()
export function kitTable(group) {
  if (!existsSync(INDEX_TS)) return {}
  if (!tables.has(group)) tables.set(group, pinnedTable(group, pinsNow()))
  return tables.get(group)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(INDEX_TS)) {
    process.exit(0)
  }
  const { fetched, had } = await pullAll(pinsNow())
  console.log(`art:pull: ${fetched} fetched, ${had} already in the cache, every hash checked`)
}
