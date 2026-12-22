// The top right corner (`themes/zelda/render/corner.ts`, painted by the shell's `stepCorner`): what its chart marks
// as the player earns it, the hero kept whole in it, and the data gates (the ways between lands, the names on its
// plate, the ink tables of the chart in `render/worldMap.ts`). Where it lies on a screen, off the hearts and big
// enough to tap, is the layout matrix (`zelda-layout.test.mjs`). No canvas: the painter's picture is colours
// (`renderCorner`).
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
      contents: `export { WORLD } from './world/index'; export { createGame } from './engine/index'; export { enterMap } from './engine/game'; export { mapInfo } from './engine/map'; export { charted, reveal, seenTile } from './engine/explore'; export { TILE_INFO } from './world/tiles'; export { REALM_LOOKS } from './render/looks'; export * from './render/corner'; export { CHART_INKS, chartLook, HERO_BODY, HERO_CORE } from './render/worldMap'; export { textWidth } from '../base/pixel/font'`,
      resolveDir: root, loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  Z = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

// ---- helpers ------------------------------------------------------------------------------------------------

function game(map, entry) {
  const s = Z.createGame(Z.WORLD, { seed: 7, at: { map: 'overworld', entry: 'start' } })
  s.explored = {}
  s.flags = {}
  s.exploreAt = undefined
  Z.enterMap(Z.WORLD, s, map, entry ?? Object.keys(Z.mapInfo(Z.WORLD, map).entries)[0], [])
  s.explored = {}
  s.dialog = null
  s.mode = 'play'
  return s
}
const seeAll = s => { const i = Z.mapInfo(Z.WORLD, s.map.id); Z.reveal(s, s.map.id, i.w, i.h, { x: 0, y: 0, w: i.w, h: i.h }) }
const seeTile = (s, x, y) => { const i = Z.mapInfo(Z.WORLD, s.map.id); Z.reveal(s, s.map.id, i.w, i.h, { x, y, w: 1, h: 1 }) }
const chartedMaps = () => Object.entries(Z.WORLD.maps).filter(([, d]) => Z.charted(d)).map(([id]) => id)

// ---- the marks ----------------------------------------------------------------------------------------------

describe('the corner\'s chart', () => {
  const find = (marks, kind, x, y) => marks.find(m => m.kind === kind && m.x === x && m.y === y)

  it('marks what the player has seen: chests, a heart piece, a pass, Lumenby\'s letters', () => {
    // Just arrived, no land marks anything but the hero (with their facing) and the sign's sockets.
    for (const id of chartedMaps()) {
      const s = game(id)
      s.hero.dir = 'left'
      const marks = Z.chartMarks(Z.WORLD, s)
      assert.deepEqual(marks[0], { kind: 'hero', x: Math.floor(s.hero.x), y: Math.floor(s.hero.y), state: 'left' })
      assert.deepEqual(marks.filter(m => m.kind !== 'hero' && m.kind !== 'pip'), [], id)
      assert.equal(marks.some(m => m.kind === 'pip'), id === 'lumenby', id)
    }
    // Squares seen here and there: only what lies in one of them.
    let some = 0
    for (const id of chartedMaps()) {
      const s = game(id)
      const info = Z.mapInfo(Z.WORLD, id)
      for (let y = 0; y < info.h; y += 16) for (let x = 0; x < info.w; x += 16) seeTile(s, x, y)
      for (const m of Z.chartMarks(Z.WORLD, s)) {
        if (m.kind === 'hero' || m.kind === 'pip') continue
        some++
        assert.ok(Z.seenTile(s, id, info.w, m.x, m.y), `${id}: ${m.kind} at ${m.x},${m.y}`)
      }
    }
    assert.ok(some > 10)
    // A chest is gold until opened; a heart piece lies until taken.
    const s = game('overworld', 'start')
    const info = Z.mapInfo(Z.WORLD, 'overworld')
    const chest = info.chestList.find(v => !v.appear)
    assert.equal(find(Z.chartMarks(Z.WORLD, s), 'chest', chest.x, chest.y), undefined)
    seeTile(s, chest.x, chest.y)
    assert.equal(find(Z.chartMarks(Z.WORLD, s), 'chest', chest.x, chest.y).state, 'closed')
    s.flags[`chest:${chest.id}`] = true
    assert.equal(find(Z.chartMarks(Z.WORLD, s), 'chest', chest.x, chest.y).state, 'opened')
    const heart = info.marks.find(v => v.ent.t === 'item' && v.ent.item === 'heartPiece')
    seeTile(s, heart.x, heart.y)
    assert.equal(find(Z.chartMarks(Z.WORLD, s), 'heart', heart.x, heart.y).state, 'lying')
    s.flags[`took:${heart.ent.id}`] = true
    assert.equal(find(Z.chartMarks(Z.WORLD, s), 'heart', heart.x, heart.y).state, 'taken')
    // A chest whose appearing is still to come is not marked.
    const shrine = game('shrine', 'start')
    const later = Z.mapInfo(Z.WORLD, 'shrine').chestList.find(v => v.appear)
    assert.ok(later)
    seeAll(shrine)
    assert.equal(find(Z.chartMarks(Z.WORLD, shrine), 'chest', later.x, later.y), undefined)
    shrine.flags[`appear:${later.id}`] = true
    assert.equal(find(Z.chartMarks(Z.WORLD, shrine), 'chest', later.x, later.y).state, 'closed')
    // A pass's tab is hollow until the land beyond has been seen.
    const fell = game('seterfell', 'camp')
    const pass = Z.landPasses(Z.WORLD, 'seterfell').find(v => v.to === 'yulefjord')
    assert.equal(find(Z.chartMarks(Z.WORLD, fell), 'pass', pass.x, pass.y), undefined)
    seeTile(fell, pass.x, pass.y)
    fell.hero.x = 36.5
    fell.hero.y = 30.5
    const tab = Z.CHART_INKS.snow.tab
    assert.equal(find(Z.chartMarks(Z.WORLD, fell), 'pass', pass.x, pass.y).state, 'unseen')
    assert.ok(!Z.renderCorner(Z.WORLD, fell, { e: 0 }).px.includes(tab), 'hollow')
    fell.flags['seen:yulefjord'] = true
    assert.equal(find(Z.chartMarks(Z.WORLD, fell), 'pass', pass.x, pass.y).state, 'seen')
    for (const side of ['flat', 'iso']) assert.ok(Z.renderCorner(Z.WORLD, fell, { side }).px.includes(tab), `filled, side ${side}`)
    // The seven letters on Lumenby's rim light as the signs are set.
    const lum = game('lumenby', 'gate-quarry')
    const pips = () => Z.chartMarks(Z.WORLD, lum).filter(m => m.kind === 'pip')
    assert.deepEqual(pips().map(m => m.n), [1, 2, 3, 4, 5, 6, 7])
    const gold = side => Z.renderCorner(Z.WORLD, lum, { side }).px.filter(c => c === Z.CORNER_SKIN.prize).length
    const dark = { flat: gold('flat'), iso: gold('iso') }
    for (const n of [1, 3, 6]) lum.flags[`q.lumenby.sign${n}`] = true
    assert.deepEqual(pips().map(m => m.state), ['lit', 'dark', 'lit', 'dark', 'dark', 'lit', 'dark'])
    for (const side of ['flat', 'iso']) assert.ok(gold(side) > dark[side], `side ${side}`)
  })

  it('shows the hero whole in every corner of every land on the Craft-Paper J-Card, in high-contrast cyan+white core', () => {
    /** Count the hero's connected cyan+white cluster seeded from its unique white core (surrounded by dark ink ring). */
    const heroPx = (s, side) => {
      const pic = Z.renderCorner(Z.WORLD, s, { side })
      const cores = []
      for (let i = 0; i < pic.px.length; i++) if (pic.px[i] === Z.HERO_CORE) cores.push(i)
      if (!cores.length) return { core: 0, total: 0 }
      const seen = new Set(cores)
      const q = [...cores]
      while (q.length) {
        const i = q.pop()
        const x = i % pic.w, y = Math.floor(i / pic.w)
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= pic.w || ny >= pic.h) continue
          const ni = ny * pic.w + nx
          if (seen.has(ni)) continue
          const c = pic.px[ni]
          if (c === Z.HERO_BODY || c === Z.HERO_CORE) { seen.add(ni); q.push(ni) }
        }
      }
      return { core: cores.length, total: seen.size }
    }
    for (const id of chartedMaps()) {
      const s = game(id)
      seeAll(s)
      const info = Z.mapInfo(Z.WORLD, id)
      const open = []
      for (let y = 0; y < info.h; y++) for (let x = 0; x < info.w; x++) if (!Z.TILE_INFO[info.base[y * info.w + x]].solid) open.push([x, y])
      const far = score => open.reduce((a, b) => (score(b) > score(a) ? b : a))
      const spots = [far(([x, y]) => x + y), far(([x, y]) => -x - y), far(([x, y]) => x - y), far(([x, y]) => y - x), far(([x]) => x), far(([x]) => -x), far(([, y]) => y), far(([, y]) => -y)]
      spots.push([0, 0], [info.w - 1, 0], [0, info.h - 1], [info.w - 1, info.h - 1])
      for (const [x, y] of spots) {
        s.hero.x = x + 0.5
        s.hero.y = y + 0.5
        for (const side of ['flat', 'iso']) {
          assert.deepEqual(heroPx(s, side), { core: 1, total: 9 }, `${id} at ${x},${y}, side ${side}`)
        }
      }
    }
    const s = game('stillsand', 'camp')
    seeAll(s)
    s.hero.x = 87.5
    s.hero.y = 29.5
    assert.deepEqual(heroPx(s, 'flat'), { core: 1, total: 9 })
  })
})

// ---- the data gates -----------------------------------------------------------------------------------------

describe('the chart\'s data', () => {
  it('has a way back from every land for every way in, from the grid and the warps', () => {
    let ways = 0
    for (const id of Object.keys(Z.WORLD.atlas)) {
      const passes = Z.landPasses(Z.WORLD, id)
      // One a way: the gate and the open rim it stands in are one pass.
      assert.equal(new Set(passes.map(p => p.to)).size, passes.length, `${id}: ${JSON.stringify(passes)}`)
      for (const p of passes) assert.ok(Z.landPasses(Z.WORLD, p.to).some(q => q.to === id), `${p.to} has no way back to ${id}`)
      ways += passes.length
    }
    assert.ok(ways >= Object.keys(Z.WORLD.atlas).length)
  })

  it('has every map\'s and area\'s name fit on the corner\'s plate, without its THE', () => {
    assert.equal(Z.areaTag('The Big Seter'), 'BIG SETER')
    for (const d of Object.values(Z.WORLD.maps)) {
      for (const n of [d.name, ...(d.areas ?? []).map(a => a.name)]) assert.ok(Z.textWidth(Z.areaTag(n)) + 6 <= Z.CORNER_W - 2, n)
    }
  })

  it('pins the Cassette toggle on 2D side-view maps only, and keeps it active on every other map', () => {
    let pinned = 0
    for (const [id, def] of Object.entries(Z.WORLD.maps)) {
      const want = def.kind === 'side' ? 'SIDE A' : null
      const s = game(id)
      const shape = Z.cornerShape(Z.WORLD, s, { side: 'flat' })
      assert.equal(shape.gem, true, id)
      assert.equal(shape.pinned, want, id)
      assert.equal(Z.oneViewWords(def)?.tag ?? null, want && 'SIDE A ONLY HERE', id)
      if (want) pinned++
    }
    assert.ok(pinned > 0)
  })

  it('has a table of chart inks for every map\'s look: no map falls back to the old violet set', () => {
    const fell = Object.entries(Z.WORLD.maps)
      .filter(([, d]) => Z.charted(d) || d.look || d.realm)
      .filter(([, d]) => Z.chartLook(d) === 'old')
      .map(([id, d]) => `${id} (look ${d.look}, realm ${d.realm})`)
    assert.deepEqual(fell, [])
    for (const look of ['lab', 'wild', ...Z.REALM_LOOKS]) assert.ok(Z.CHART_INKS[look], look)
  })
})

describe('the Craft-Paper Cassette J-Card & Analog Cassette A/B Stamp', () => {
  it('defines 12×14 Analog Cassette Cartridge faces for SIDE A (□) and SIDE B (◇) with spinning dual tape-reel hubs', () => {
    for (const [label, art] of [['sideA', Z.CASSETTE_ART.sideA], ['sideB', Z.CASSETTE_ART.sideB]]) {
      assert.equal(art.length, Z.GEM_H, label)
      for (const row of art) assert.equal(row.length, Z.GEM_W, label)
    }
    const aBuf = new Z.Buf(20, 20)
    const bBuf = new Z.Buf(20, 20)
    Z.stampCassette(aBuf, 2, 2, 'flat', 'noon', false, Z.PAPER_CORNER_COLORS.ink, 0)
    Z.stampCassette(bBuf, 2, 2, 'iso', 'noon', false, Z.PAPER_CORNER_COLORS.ink, 0)
    assert.notDeepEqual(aBuf.px, bBuf.px, 'SIDE A and SIDE B stamps are visually distinct')
    assert.ok(aBuf.px.includes(Z.PAPER_CORNER_COLORS.rim), 'SIDE A cream cardstock faceplate')
    assert.ok(aBuf.px.includes(Z.PAPER_CORNER_COLORS.stripeA), 'SIDE A warm amber J-card header stripe')
    assert.ok(bBuf.px.includes(Z.PAPER_CORNER_COLORS.stripeB), 'SIDE B neon magenta CRT header stripe')
    assert.ok(bBuf.px.includes(Z.PAPER_CORNER_COLORS.crtRim), 'SIDE B glowing cyan CRT diamond glyph')

    // Spinning the dual miniature tape-reel hubs across frames 0..3 produces distinct frames.
    const frames = [0, 1, 2, 3].map(reel => {
      const buf = new Z.Buf(20, 20)
      Z.stampCassette(buf, 2, 2, 'flat', 'dusk', false, Z.PAPER_CORNER_COLORS.ink, reel)
      return buf.px.join('|')
    })
    assert.equal(new Set(frames).size, 4, 'all 4 miniature tape-reel spin phases differ')
  })

  it('renders the permanent Craft-Paper Cassette J-Card trapezoid with dog-ear fold, lined J-card stripe, and Side A/B styling', () => {
    const s = game('overworld', 'start')
    seeAll(s)
    const sideA = Z.renderCorner(Z.WORLD, s, { side: 'flat' })
    const sideB = Z.renderCorner(Z.WORLD, s, { side: 'iso' })
    assert.notDeepEqual(sideA.px, sideB.px, 'Side A and Side B J-Card frames differ')
    assert.ok(sideA.px.includes(Z.PAPER_CORNER_COLORS.rim), 'cream scissor-cut rim')
    assert.ok(sideA.px.includes(Z.PAPER_CORNER_COLORS.flap), 'folded dog-ear flap')
    assert.ok(sideA.px.includes(Z.PAPER_CORNER_COLORS.back), 'stacked kraft backing sheet')
    assert.ok(sideA.px.includes(Z.PAPER_CORNER_COLORS.crease), 'dog-ear fold crease')
    assert.ok(sideA.px.includes(Z.PAPER_CORNER_COLORS.stripeA), 'Side A amber J-card index stripe')
    assert.ok(sideB.px.includes(Z.PAPER_CORNER_COLORS.stripeB), 'Side B neon magenta J-card index stripe')
    assert.ok(sideB.px.includes(Z.PAPER_CORNER_COLORS.crtRim), 'Side B CRT cyan highlight')

    const lay = Z.cornerLayout(1280, 800, 2, Z.cornerShape(Z.WORLD, s, { side: 'flat' }))
    assert.equal(lay.paperStep, Z.TURN_STEPS)
    assert.equal(sideA.px[2 * sideA.w + (lay.frame.x - lay.canvas.x) / 4], null, 'top-left corner cut at 45° by dog-ear fold')
  })

  it('dresses the indoor stub as a folded Craft-Paper Cassette J-Card with doorway arch', () => {
    const s = game('arcade', 'start')
    const stubA = Z.renderCorner(Z.WORLD, s, { side: 'flat' })
    const stubB = Z.renderCorner(Z.WORLD, s, { side: 'iso' })
    assert.notDeepEqual(stubA.px, stubB.px)
    assert.ok(stubA.px.includes(Z.PAPER_CORNER_COLORS.rim), 'cream stub rim')
    assert.ok(stubA.px.includes(Z.PAPER_CORNER_COLORS.flap), 'stub dog-ear flap')
    assert.ok(stubA.px.includes(Z.PAPER_CORNER_COLORS.back), 'stub stacked backing sheet')
    assert.ok(stubA.px.includes(Z.PAPER_CORNER_COLORS.door), 'warm paper doorway arch')
    assert.ok(stubA.px.includes(Z.PAPER_CORNER_COLORS.stripeA), 'Side A stripe on indoor stub')
    assert.ok(stubB.px.includes(Z.PAPER_CORNER_COLORS.stripeB), 'Side B stripe on indoor stub')
  })

  it('keeps the hero whole and clear of both the dog-ear fold and Cassette stamp in every corner of every land', () => {
    const heroPx = (s, st) => {
      const pic = Z.renderCorner(Z.WORLD, s, st)
      const cores = []
      for (let i = 0; i < pic.px.length; i++) if (pic.px[i] === Z.HERO_CORE) cores.push(i)
      if (!cores.length) return { core: 0, total: 0 }
      const seen = new Set(cores)
      const q = [...cores]
      while (q.length) {
        const i = q.pop()
        const x = i % pic.w, y = Math.floor(i / pic.w)
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= pic.w || ny >= pic.h) continue
          const ni = ny * pic.w + nx
          if (seen.has(ni)) continue
          const c = pic.px[ni]
          if (c === Z.HERO_BODY || c === Z.HERO_CORE) { seen.add(ni); q.push(ni) }
        }
      }
      return { core: cores.length, total: seen.size }
    }
    for (const id of chartedMaps()) {
      const s = game(id)
      seeAll(s)
      const info = Z.mapInfo(Z.WORLD, id)
      for (const [x, y] of [[0, 0], [info.w - 1, 0], [0, info.h - 1], [info.w - 1, info.h - 1]]) {
        s.hero.x = x + 0.5
        s.hero.y = y + 0.5
        for (const side of ['flat', 'iso']) {
          assert.deepEqual(heroPx(s, { side }), { core: 1, total: 9 }, `${id} at ${x},${y}, side ${side}`)
        }
      }
    }
  })
})
