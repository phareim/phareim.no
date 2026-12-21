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
    for (const e of [0, 1]) assert.ok(Z.renderCorner(Z.WORLD, fell, { e }).px.includes(tab), `filled, e ${e}`)
    // The seven letters on Lumenby's rim light as the signs are set.
    const lum = game('lumenby', 'gate-quarry')
    const pips = () => Z.chartMarks(Z.WORLD, lum).filter(m => m.kind === 'pip')
    assert.deepEqual(pips().map(m => m.n), [1, 2, 3, 4, 5, 6, 7])
    const gold = e => Z.renderCorner(Z.WORLD, lum, { e }).px.filter(c => c === Z.CORNER_SKIN.prize).length
    const dark = [0, 1].map(gold)
    for (const n of [1, 3, 6]) lum.flags[`q.lumenby.sign${n}`] = true
    assert.deepEqual(pips().map(m => m.state), ['lit', 'dark', 'lit', 'dark', 'dark', 'lit', 'dark'])
    for (const e of [0, 1]) assert.ok(gold(e) > dark[e], `e ${e}`)
  })

  it('shows the hero whole in every corner of every land, in both shapes, in high-contrast cyan+white core', () => {
    /** Count the hero's connected cyan+white cluster seeded from its unique white core (surrounded by dark ink ring). */
    const heroPx = (s, e) => {
      const pic = Z.renderCorner(Z.WORLD, s, { e })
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
      // The corners of the map's own rectangle too: a pass can take the hero to the very rim.
      spots.push([0, 0], [info.w - 1, 0], [0, info.h - 1], [info.w - 1, info.h - 1])
      for (const [x, y] of spots) {
        s.hero.x = x + 0.5
        s.hero.y = y + 0.5
        // Nine px (8 cyan + 1 white core) on the square, eight (6 cyan + 2 white core) once it is a diamond.
        for (const [e, core, total] of [[0, 1, 9], [1, 2, 8]]) {
          assert.deepEqual(heroPx(s, e), { core, total }, `${id} at ${x},${y}, e ${e}`)
        }
      }
    }
    // The case found in review: Stillsand's east edge a step into the turn, on a land pinned to one view.
    const s = game('stillsand', 'camp')
    seeAll(s)
    s.hero.x = 87.5
    s.hero.y = 29.5
    assert.deepEqual(heroPx(s, 0.2), { core: 1, total: 9 })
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

  it('pins the gem exactly where a map allows one view of the round, and shows none in a round of one', () => {
    let pinned = 0
    for (const [id, def] of Object.entries(Z.WORLD.maps)) {
      // (A side map is the 8-bit engine's whatever it says.)
      const only = def.kind === 'side' ? 'classic' : def.views?.length === 1 ? def.views[0] : null
      const want = only === null ? null : only === 'iso' ? 'ISO' : '8-BIT'
      const s = game(id)
      assert.equal(Z.cornerShape(Z.WORLD, s, { e: 1 }).pinned, want, id)
      assert.equal(Z.oneViewWords(def)?.tag ?? null, want && `${want} ONLY HERE`, id)
      const alone = Z.cornerShape(Z.WORLD, s, { e: 0, round: [{ engine: 'classic' }] })
      assert.deepEqual([alone.gem, alone.pinned], [false, null], id)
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

describe('the Paper Theatre corner dress & transitions', () => {
  it('defines a 12×14 folded craft-paper Sun Sheet icon (GEM_ART.paper) with a 6×6 living sun window', () => {
    const art = Z.GEM_ART.paper
    assert.equal(art.length, Z.GEM_H)
    for (const row of art) assert.equal(row.length, Z.GEM_W)
    const winRows = art.filter(r => r.includes('#'))
    assert.equal(winRows.length, 6)
    for (const r of winRows) {
      assert.equal(r.indexOf('#'), 3)
      assert.equal(r.lastIndexOf('#'), 8)
    }
    const B = new Z.Buf(20, 20)
    Z.stampGem(B, 2, 2, 'paper', 'noon', false, Z.PAPER_CORNER_COLORS.ink)
    assert.ok(B.px.includes(Z.PAPER_CORNER_COLORS.rim), 'cream paper face')
    assert.ok(B.px.includes(Z.PAPER_CORNER_COLORS.back), 'stacked backing lip')
    assert.ok(B.px.includes('#ffd23f'), 'gold folded dog-ear flap & sun')
  })

  it('morphs smoothly across paper: 0..1 steps from classic square into a tilted craft-paper trapezoid with dog-ear fold & stacked sheet', () => {
    const s = game('overworld', 'start')
    seeAll(s)
    const pics = []
    const widths = []
    const clips = []
    for (let i = 0; i <= Z.TURN_STEPS; i++) {
      const p = i / Z.TURN_STEPS
      assert.equal(Z.paperStep(p), i)
      const st = { e: 0, paper: p }
      const shape = Z.cornerShape(Z.WORLD, s, st)
      const parts = Z.cornerParts(shape)
      const lay = Z.cornerLayout(1280, 800, 2, shape)
      const targets = Z.cornerTargets(lay)
      assert.equal(parts.paperStep, i)
      assert.equal(lay.paperStep, i)
      widths.push(parts.frame.w)
      clips.push(targets.clip)
      pics.push(Z.renderCorner(Z.WORLD, s, st))
    }
    // Width widens step-by-step from 40 L (classic square) to 50 L (tilted paper trapezoid).
    assert.deepEqual(widths, [40, 42, 44, 46, 48, 50])
    // Every transition step produces a visibly distinct picture & clip polygon.
    for (let i = 1; i <= Z.TURN_STEPS; i++) {
      assert.notDeepEqual(pics[i].px, pics[i - 1].px, `step ${i - 1} -> ${i} changed`)
      assert.notEqual(clips[i], clips[i - 1], `clip ${i - 1} -> ${i} changed`)
    }
    const full = pics[Z.TURN_STEPS]
    assert.ok(full.px.includes(Z.PAPER_CORNER_COLORS.rim), 'cream scissor-cut rim')
    assert.ok(full.px.includes(Z.PAPER_CORNER_COLORS.flap), 'folded dog-ear flap')
    assert.ok(full.px.includes(Z.PAPER_CORNER_COLORS.back), 'stacked 2nd backing sheet')
    assert.ok(full.px.includes(Z.PAPER_CORNER_COLORS.crease), 'dog-ear fold crease')
    // Top-left corner is cut at 45° by the dog-ear fold, so the top-left of the bounding box is empty.
    const fullLay = Z.cornerLayout(1280, 800, 2, Z.cornerShape(Z.WORLD, s, { e: 0, paper: 1 }))
    assert.equal(full.px[2 * full.w + (fullLay.frame.x - fullLay.canvas.x) / 4], null)
  })

  it('handles iso <-> paper transitions cleanly without conflicting geometry', () => {
    const s = game('overworld', 'start')
    seeAll(s)
    // While e > 0 (isometric diamond turning back toward classic), iso step governs and paperStep stays 0.
    const midIso = Z.cornerParts(Z.cornerShape(Z.WORLD, s, { e: 0.6, paper: 1 }))
    assert.equal(midIso.step, 3)
    assert.equal(midIso.paperStep, 0)
    // Once e reaches 0, paper takes over smoothly up to paperStep = 5.
    const fullPaper = Z.cornerParts(Z.cornerShape(Z.WORLD, s, { e: 0, paper: 1 }))
    assert.equal(fullPaper.step, 0)
    assert.equal(fullPaper.paperStep, Z.TURN_STEPS)
    // Distinct rendered states for classic vs paper vs iso.
    const classicPx = Z.renderCorner(Z.WORLD, s, { e: 0, paper: 0 }).px
    const paperPx = Z.renderCorner(Z.WORLD, s, { e: 0, paper: 1 }).px
    const isoPx = Z.renderCorner(Z.WORLD, s, { e: 1, paper: 0 }).px
    assert.notDeepEqual(classicPx, paperPx)
    assert.notDeepEqual(paperPx, isoPx)
  })

  it('dresses the indoor stub as a folded craft-paper theatre card in paper mode', () => {
    const s = game('arcade', 'start')
    const classicStub = Z.renderCorner(Z.WORLD, s, { e: 0, paper: 0 })
    const paperStub = Z.renderCorner(Z.WORLD, s, { e: 0, paper: 1 })
    assert.notDeepEqual(classicStub.px, paperStub.px)
    assert.ok(paperStub.px.includes(Z.PAPER_CORNER_COLORS.rim), 'cream stub rim')
    assert.ok(paperStub.px.includes(Z.PAPER_CORNER_COLORS.flap), 'stub dog-ear flap')
    assert.ok(paperStub.px.includes(Z.PAPER_CORNER_COLORS.back), 'stub stacked backing sheet')
    assert.ok(paperStub.px.includes(Z.PAPER_CORNER_COLORS.door), 'warm paper doorway arch')
  })

  it('keeps the hero whole and clear of both the dog-ear fold and origami Sun Sheet in every corner of every land', () => {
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
        for (const p of [0.4, 1]) {
          assert.deepEqual(heroPx(s, { e: 0, paper: p }), { core: 1, total: 9 }, `${id} at ${x},${y}, paper ${p}`)
        }
      }
    }
  })

  it('formats short clear look labels and anchors the compact LookPill cleanly below the corner on desktop & mobile', () => {
    assert.equal(Z.lookLabel({ id: 'classic', name: 'CLASSIC', engine: 'classic' }), '8-BIT')
    assert.equal(Z.lookLabel({ id: 'iso', name: 'ISOMETRIC', engine: 'iso' }), '16-BIT')
    assert.equal(Z.lookLabel({ id: 'paper', name: 'PAPER', engine: 'paper' }), 'PAPER')
    assert.equal(Z.lookLabel({ id: 'custom-crt', name: 'CRT WARM', engine: 'classic' }), 'CRT WARM')

    const s = game('overworld', 'start')
    // Desktop 1280×800 (u = 2): right-aligned to corner frame, cleanly below classic, iso, and paper backing sheet.
    for (const [label, st] of [['classic', { e: 0, paper: 0 }], ['iso', { e: 1, paper: 0 }], ['paper', { e: 0, paper: 1 }]]) {
      const lay = Z.cornerLayout(1280, 800, 2, Z.cornerShape(Z.WORLD, s, st))
      const a = Z.lookPillAnchor(lay, 1280)
      assert.equal(a.rightEdgePx, lay.frame.x + lay.frame.w, `desktop ${label} right edge aligns with frame`)
      assert.ok(a.topPx >= lay.frame.y + lay.frame.h + 4, `desktop ${label} sits clear below frame`)
      if (label === 'paper') assert.ok(a.topPx >= lay.frame.y + lay.frame.h + 12, 'desktop paper clears stacked backing sheet')
      assert.ok(a.maxWidthPx >= 1000, `desktop ${label} has generous max width`)
    }

    // Mobile portrait 390×844 and 360×640 (u = 1): fits inside screen margins and clears .zelda-esc at top + 140u.
    for (const vw of [390, 360]) {
      for (const st of [{ e: 0, paper: 0 }, { e: 1, paper: 0 }, { e: 0, paper: 1 }]) {
        const lay = Z.cornerLayout(vw, 844, 1, Z.cornerShape(Z.WORLD, s, st))
        const a = Z.lookPillAnchor(lay, vw)
        assert.ok(a.rightEdgePx <= vw - Z.CORNER_MARGIN, `${vw}px stays within right margin`)
        assert.ok(a.topPx >= lay.frame.y + lay.frame.h + 2, `${vw}px sits clear below frame`)
        assert.ok(a.topPx + 26 < Z.CORNER_MARGIN + 140, `${vw}px clears mobile Esc pill`)
        assert.ok(a.maxWidthPx >= vw - 2 * Z.CORNER_MARGIN - 2, `${vw}px leaves full width for 3-chip bar`)
      }
    }

    // Indoor room (no chart): snug below stub on desktop, dropped below HUD counters on narrow mobile portrait.
    const indoor = game('arcade', 'start')
    const deskIn = Z.cornerLayout(1280, 800, 2, Z.cornerShape(Z.WORLD, indoor, { e: 0, paper: 1 }))
    const deskAnchor = Z.lookPillAnchor(deskIn, 1280)
    assert.ok(deskAnchor.topPx >= deskIn.frame.y + deskIn.frame.h + 8, 'desktop indoor clears paper stub')
    assert.ok(deskAnchor.topPx < deskIn.frame.y + deskIn.frame.h + 40, 'desktop indoor stays snug below stub')

    const mobIn = Z.cornerLayout(390, 844, 1, Z.cornerShape(Z.WORLD, indoor, { e: 0, paper: 1 }))
    const mobAnchor = Z.lookPillAnchor(mobIn, 390)
    assert.ok(mobAnchor.topPx >= Z.CORNER_MARGIN + Z.CHART_TILES * 2, 'mobile indoor drops safely below top-left HUD row')
  })
})
