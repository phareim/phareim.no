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
      contents: `export { WORLD } from './world/index'; export { createGame } from './engine/index'; export { enterMap } from './engine/game'; export { mapInfo } from './engine/map'; export { charted, reveal, seenTile } from './engine/explore'; export { TILE_INFO } from './world/tiles'; export * from './render/corner'; export { CHART_INKS, chartLook, HERO_BODY, HERO_CORE } from './render/worldMap'; export { textWidth } from '../base/pixel/font'`,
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

  it('marks what the player has seen: chests, a heart piece, a pass', () => {
    // Just arrived, no land marks anything but the hero (with their facing).
    for (const id of chartedMaps()) {
      const s = game(id)
      s.hero.dir = 'left'
      const marks = Z.chartMarks(Z.WORLD, s)
      assert.deepEqual(marks[0], { kind: 'hero', x: Math.floor(s.hero.x), y: Math.floor(s.hero.y), state: 'left' })
      assert.equal(marks.length, 1, id)
    }
    // Squares seen here and there: only what lies in one of them.
    let some = 0
    for (const id of chartedMaps()) {
      const s = game(id)
      const info = Z.mapInfo(Z.WORLD, id)
      for (let y = 0; y < info.h; y += 16) for (let x = 0; x < info.w; x += 16) seeTile(s, x, y)
      for (const m of Z.chartMarks(Z.WORLD, s)) {
        if (m.kind === 'hero') continue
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
    // A deck is marked once it has been heard, and never a word of it before.
    const paper = game('paperwood')
    seeAll(paper)
    const deck = Z.mapInfo(Z.WORLD, 'paperwood').marks.find(v => v.ent.t === 'deck')
    assert.equal(find(Z.chartMarks(Z.WORLD, paper), 'tape', deck.x, deck.y), undefined)
    paper.flags[`deck.${deck.ent.id}`] = true
    assert.equal(find(Z.chartMarks(Z.WORLD, paper), 'tape', deck.x, deck.y).state, 'heard')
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
    const wood = game('wildwood', 'camp')
    const pass = Z.landPasses(Z.WORLD, 'wildwood').find(v => v.to === 'paperwood')
    assert.equal(find(Z.chartMarks(Z.WORLD, wood), 'pass', pass.x, pass.y), undefined)
    seeTile(wood, pass.x, pass.y)
    // (Far enough off that the pass is past the chart's window: a tab on its rim.)
    wood.hero.x = pass.x - 5.5
    wood.hero.y = pass.y + 36.5
    const tab = Z.CHART_INKS[Z.chartLook(Z.WORLD.maps.paperwood)].tab
    assert.equal(find(Z.chartMarks(Z.WORLD, wood), 'pass', pass.x, pass.y).state, 'unseen')
    assert.ok(!Z.renderCorner(Z.WORLD, wood, { e: 0 }).px.includes(tab), 'hollow')
    wood.flags['seen:paperwood'] = true
    assert.equal(find(Z.chartMarks(Z.WORLD, wood), 'pass', pass.x, pass.y).state, 'seen')
    for (const side of ['flat', 'iso']) assert.ok(Z.renderCorner(Z.WORLD, wood, { side }).px.includes(tab), `filled, side ${side}`)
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
  })
})

// ---- the data gates -----------------------------------------------------------------------------------------

describe('the chart\'s data', () => {
  it('has a way back from every land for every way in, from the grid and the warps', () => {
    let ways = 0
    for (const id of Object.keys(Z.WORLD.atlas)) {
      const passes = Z.landPasses(Z.WORLD, id)
      // Two separate roads cross the same boundary. Each must have its own return pin.
      const coast = id === 'eastwood' ? 'overworld' : id === 'overworld' ? 'eastwood' : null
      if (coast) {
        const roads = passes.filter(p => p.to === coast)
        assert.deepEqual(roads.map(p => p.y).sort((a, b) => a - b), [12, 30])
        for (const p of roads) assert.equal(p.x, id === 'eastwood' ? 0 : 143)
      }
      const others = passes.filter(p => p.to !== coast)
      assert.equal(new Set(others.map(p => p.to)).size, others.length, id)
      for (const p of passes) assert.ok(Z.landPasses(Z.WORLD, p.to).some(q => q.to === id && (p.to !== coast || p.y === q.y)), `${p.to} has no way back to ${id}`)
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
    for (const [id, def] of Object.entries(Z.WORLD.maps)) {
      const want = def.kind === 'side' ? 'SIDE A' : null
      const s = game(id)
      const shape = Z.cornerShape(Z.WORLD, s, { side: 'flat' })
      assert.equal(shape.gem, true, id)
      assert.equal(shape.pinned, want, id)
      assert.equal(Z.oneViewWords(def)?.tag ?? null, want && 'SIDE A ONLY HERE', id)
    }
  })

  it('has a table of chart inks for every map\'s look: no map falls back to the old violet set', () => {
    const fell = Object.entries(Z.WORLD.maps)
      .filter(([, d]) => Z.charted(d) || d.look)
      .filter(([, d]) => Z.chartLook(d) === 'old')
      .map(([id, d]) => `${id} (look ${d.look})`)
    assert.deepEqual(fell, [])
    for (const look of ['lab', 'wild']) assert.ok(Z.CHART_INKS[look], look)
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
    assert.ok(lay.gem, 'Cassette stamp box present when gem is enabled')
    assert.equal(sideA.px[2 * sideA.w + (lay.frame.x - lay.canvas.x) / 4], null, 'top-left corner cut at 45° by dog-ear fold')

    // Before THE B-SIDE is earned (`gem: false`), the Cassette stamp and its hitbox are omitted cleanly.
    const lockedShape = Z.cornerShape(Z.WORLD, s, { side: 'flat', gem: false })
    const lockedLay = Z.cornerLayout(1280, 800, 2, lockedShape)
    assert.equal(lockedLay.gem, null, 'no Cassette stamp hitbox before item:cassette')
    const lockedPic = Z.renderCorner(Z.WORLD, s, { side: 'flat', gem: false })
    assert.notDeepEqual(lockedPic.px, sideA.px, 'locked J-Card omits the Cassette stamp pixels')
    assert.ok(lockedPic.px.includes(Z.PAPER_CORNER_COLORS.rim), 'locked J-Card still renders the chart frame')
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

  it('dresses corner tags and plates in G4 cut-paper cards & embossed label-maker tape across Side A and Side B', () => {
    const s = game('overworld', 'start')
    seeAll(s)
    const stA = Z.CORNER_TAG_STYLE.flat
    const stB = Z.CORNER_TAG_STYLE.iso

    // Side A regular area tag -> G4 cream cut-paper card with dark plum ink
    const areaA = Z.renderCorner(Z.WORLD, s, { side: 'flat', tag: 'NIGHT MARKET' })
    assert.ok(areaA.px.includes(stA.card.body), 'Side A area tag wears G4 cream card face')
    assert.ok(areaA.px.includes(stA.card.lit), 'Side A area tag has scissor-cut cream lit rim')
    assert.ok(areaA.px.includes(stA.card.text), 'Side A area tag uses dark plum ink')

    // Side A nudge (`TAP MAP: MENU`) -> G4 embossed rose label-maker tape
    const nudgeA = Z.renderCorner(Z.WORLD, s, { side: 'flat', nudge: 'chart' })
    assert.ok(nudgeA.px.includes(stA.tape.body), 'Side A nudge wears G4 rose label-maker tape')
    assert.ok(nudgeA.px.includes(stA.tape.lit), 'Side A nudge has label-tape top edge')
    assert.ok(nudgeA.px.includes(stA.tape.text), 'Side A nudge has embossed cream text')

    // Side B regular area tag -> G4 lines-of-light dark phosphor card
    const areaB = Z.renderCorner(Z.WORLD, s, { side: 'iso', tag: 'NIGHT MARKET' })
    assert.ok(areaB.px.includes(stB.card.body), 'Side B area tag wears G4 night card face')
    assert.ok(areaB.px.includes(stB.card.lit), 'Side B area tag has cyan phosphor lit rim')
    assert.ok(areaB.px.includes(stB.card.text), 'Side B area tag uses phosphor-white text')

    // Side B nudge (`TAP TAPE: FLIP`) -> G4 Side-B indigo/magenta label tape
    const nudgeB = Z.renderCorner(Z.WORLD, s, { side: 'iso', nudge: 'gem' })
    assert.ok(nudgeB.px.includes(stB.tape.body), 'Side B nudge wears G4 indigo label tape')
    assert.ok(nudgeB.px.includes(stB.tape.lit), 'Side B nudge has magenta top highlight')
    assert.ok(nudgeB.px.includes(stB.tape.text), 'Side B nudge has rose-white embossed text')

    // Side-map pinned plate + refusal tag -> G4 dusk card
    const spine = game('spine')
    const pinnedPic = Z.renderCorner(Z.WORLD, spine, { side: 'flat', tag: 'SIDE A ONLY HERE' })
    assert.ok(pinnedPic.px.includes(stA.dusk.body), 'Pinned refusal wears G4 dusk card')
    assert.ok(pinnedPic.px.includes(stA.dusk.lit), 'Pinned refusal has warm cream dusk rim')

    // Every map & area tag fits cleanly with its 1 px outer G4 outline inside CORNER_W x CORNER_H
    for (const d of Object.values(Z.WORLD.maps)) {
      for (const n of [d.name, ...(d.areas ?? []).map(a => a.name)]) {
        const tag = Z.areaTag(n)
        const parts = Z.cornerParts({ chart: true, pinned: null, tag, side: 'flat' })
        assert.ok(parts.tag, tag)
        assert.ok(parts.tag.x >= 1 && parts.tag.x + parts.tag.w <= Z.CORNER_W - 2, `${tag} fits horizontally with 1 px outline`)
        assert.ok(parts.tag.y >= 1 && parts.tag.y + parts.tag.h <= Z.CORNER_H - 2, `${tag} fits vertically with 1 px outline + drop`)
      }
    }
  })
})
