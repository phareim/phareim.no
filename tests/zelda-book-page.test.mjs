// Neon Shrine's Monster Book (`bestiary.ts`, `kills.ts`, `render/bookPage.ts`): catalog integrity,
// layout invariants across every screen preset and dress, kill tracking (regular, boss,
// hazard/pit kills, exclusions), veteran-save boss backfill, and save round-trip.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from './zelda-load.mjs'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = join(repo, 'themes', 'zelda')

const FACE = /^[A-Z0-9ÆØÅ .,!?'":;\-()/#%&+=*·↑↓←→<]*$/
const SCREENS = [
  { w: 375, h: 667, dpr: 2, deck: 480, touch: true },
  { w: 390, h: 844, dpr: 3, deck: 640, touch: true, safe: { top: 12, bottom: 8 } },
  { w: 667, h: 375, dpr: 2, deck: 265, touch: true, safe: { left: 16, right: 16 } },
  { w: 844, h: 390, dpr: 3, deck: 280, touch: true, safe: { left: 20, right: 20 } },
  { w: 1024, h: 768, dpr: 1, deck: null, touch: false },
  { w: 1280, h: 800, dpr: 2, deck: null, touch: false },
]

function grid(scr, density) {
  const W = scr.w * scr.dpr
  const H = scr.h * scr.dpr
  const hs = B.hudScale(B.hudGrid(W, H, scr.dpr), W, H, density)
  const vw = Math.ceil(W / hs)
  const vh = Math.ceil(H / hs)
  const css = hs / scr.dpr
  const oy = Math.floor((H - vh * hs) / 2)
  const deck = scr.deck == null ? null : Math.floor((scr.deck * scr.dpr - oy) / hs)
  const keys = scr.touch ? B.TOUCH_KEYS : B.KEYBOARD_KEYS
  const bottom = B.pageBottom(vh, { keys, css, deck, safe: scr.safe }, css)
  return { vw, vh, css, bottom }
}

const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const within = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

let Z, B
before(async () => {
  Z = await load()
  const out = await esbuild.build({
    stdin: {
      contents: `
        export * from './bestiary'
        export * from './render/bookPage'
        export { createBookShell, toggleBookEdition } from './bookShell'
        export { SPRITES } from './render/sprites'
        export { DUNGEON_SPRITES } from './render/spritesDungeons'
        export { hudFont, hudGrid, hudScale, NEON_SKIN } from './render/hud'
        export { HIRES_WINDOW_SKIN } from './render/hud16'
        export { KEYBOARD_KEYS, TOUCH_KEYS } from './keys'
        export { pageBottom } from './render/mapPage'
        export { recordKill } from './engine/combat'
      `,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'neutral',
    logLevel: 'error',
    external: ['./render/paper/view'],
    plugins: [{
      name: 'stub-vue',
      setup(build) {
        build.onResolve({ filter: /^vue$/ }, () => ({ path: 'vue', namespace: 'stub-vue' }))
        build.onLoad({ filter: /.*/, namespace: 'stub-vue' }, () => ({ contents: 'export const shallowRef = v => ({ value: v })', loader: 'js' }))
      },
    }],
  })
  B = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

describe('Monster Book catalog', () => {
  it('lists every kind of foe the maps hold and no other, with valid sprites and pixel-font copy', () => {
    const allSprites = new Set([...Object.keys(B.SPRITES), ...Object.keys(B.DUNGEON_SPRITES)])
    const ids = new Set()
    for (const entry of B.BESTIARY) {
      assert.ok(!ids.has(entry.id), `duplicate bestiary id: ${entry.id}`)
      ids.add(entry.id)
      assert.ok(allSprites.has(entry.sprite), `${entry.id}: sprite "${entry.sprite}" missing from SPRITES/DUNGEON_SPRITES`)
      for (const field of [entry.name, entry.habitat, entry.flavor, ...(entry.sideB ? [entry.sideB] : [])]) {
        assert.ok(field.length > 0, `${entry.id}: empty text`)
        assert.match(field, FACE, `${entry.id}: unsupported glyph in "${field}"`)
      }
    }
    assert.ok(!ids.has('eye') && !ids.has('blade'), 'invulnerable hazards are excluded')
    const placed = new Set()
    for (const d of Object.values(Z.WORLD.maps)) for (const { ent } of Object.values(d.marks)) if (ent.t === 'enemy') placed.add(ent.kind)
    placed.delete('eye'); placed.delete('blade')
    assert.deepEqual([...ids].sort(), [...placed].sort(), 'a kind on a map has a row in bestiary.ts, a kind on none has not')
    assert.deepEqual([...B.filteredBestiary('foes'), ...B.filteredBestiary('bosses')].length, B.filteredBestiary('all').length)
  })
})

describe('Monster Book layout', () => {
  it('lays out cleanly on every screen preset, density, and filter without overlap or clipping', () => {
    const sampleKills = { blob: 12, crab: 3, king: 1, floater: 999 }
    const sampleFlags = { boss: true, gemini: true }
    for (const scr of SCREENS) for (const density of [1, 2]) {
      const skin = density === 2 ? B.HIRES_WINDOW_SKIN : B.NEON_SKIN
      const F = B.hudFont(skin)
      const { vw, vh, css, bottom } = grid(scr, density)
      const page = { x: scr.safe?.left ?? 0, y: scr.safe?.top ?? 0, w: vw - (scr.safe?.left ?? 0) - (scr.safe?.right ?? 0), h: bottom - (scr.safe?.top ?? 0) }
      const fullScreen = { x: 0, y: scr.safe?.top ?? 0, w: vw, h: bottom - (scr.safe?.top ?? 0) }

      for (const filter of ['all', 'foes', 'bosses']) {
        const list = B.filteredBestiary(filter)
        // Inspect first, middle (long name), and last entries in each filter.
        const cursors = [0, Math.min(list.length - 1, 7), list.length - 1]
        for (const cursor of cursors) {
          const L = B.bookPageLayout(vw, vh, {
            kills: sampleKills,
            flags: sampleFlags,
            view: { filter, page: 0, cursor },
            css,
            keys: !scr.touch,
            tabKeys: scr.touch ? B.TOUCH_KEYS : B.KEYBOARD_KEYS,
            bottom,
            safe: scr.safe,
            font: F,
          })
          const where = `${scr.w}x${scr.h} d=${density} ${filter} c=${cursor} (${vw}x${vh} bot=${bottom})`
          assert.ok(L.cards.length > 0, `${where}: no cards`)
          assert.ok(L.cards.some(c => c.selected), `${where}: selected card not on active page`)

          const topParts = [
            ['tabs', L.tabs],
            ['title', L.title],
            ...(L.seal ? [['seal', L.seal.box]] : []),
            ...L.filters.map(f => [`filter:${f.id}`, f.box]),
            ...L.cards.map(c => [`card:${c.entry.id}`, c.box]),
            ...(L.detail ? [['detail', L.detail.box]] : []),
            ...(L.count ? [['count', L.count]] : []),
            ...(L.prev ? [['prev', L.prev]] : []),
            ...(L.next ? [['next', L.next]] : []),
            ...L.last.map((l, i) => [`last:${i}`, l]),
          ]
          for (const [name, b] of topParts) {
            assert.ok(within(b, name === 'tabs' ? fullScreen : page), `${where}: ${name} ${JSON.stringify(b)} outside ${JSON.stringify(page)}`)
            for (const v of [b.x, b.y, b.w, b.h]) assert.ok(Number.isInteger(v), `${where}: ${name} non-integer box`)
          }
          for (let i = 0; i < topParts.length; i++) for (let j = i + 1; j < topParts.length; j++) {
            assert.ok(!meets(topParts[i][1], topParts[j][1]), `${where}: ${topParts[i][0]} overlaps ${topParts[j][0]}`)
          }
          // Filter hit targets never overlap one another.
          for (let i = 0; i < L.filters.length; i++) for (let j = i + 1; j < L.filters.length; j++) {
            assert.ok(!meets(L.filters[i].hit, L.filters[j].hit), `${where}: filter hit ${L.filters[i].id} overlaps ${L.filters[j].id}`)
          }
          // Detail inner labels stay inside detail box and never collide with one another.
          if (L.detail) {
            const d = L.detail
            // Portrait phones stack the detail card under the grid instead of cramming a tall narrow right tower.
            if (vh > vw) {
              assert.ok(d.box.y >= L.cards[L.cards.length - 1].box.y + L.cards[L.cards.length - 1].box.h, `${where}: portrait detail should sit below the card grid`)
            }
            const inner = [
              ['portrait', d.portrait],
              ['name', d.name],
              ['badge', d.badge],
              ['slain', d.slain],
              ['habitat', d.habitat],
              ...d.flavor.map((f, i) => [`flavor:${i}`, f]),
            ]
            for (const [name, b] of inner) {
              assert.ok(within(b, d.box), `${where}: detail.${name} ${JSON.stringify(b)} outside ${JSON.stringify(d.box)}`)
            }
            for (let i = 0; i < inner.length; i++) for (let j = i + 1; j < inner.length; j++) {
              assert.ok(!meets(inner[i][1], inner[j][1]), `${where}: detail.${inner[i][0]} overlaps detail.${inner[j][0]}`)
            }
          }
          assert.equal(L.complete, false, `${where}: partial kills should not be complete`)
          assert.equal(L.seal, null, `${where}: partial kills should not draw COMPLETE seal`)
        }
      }
    }

    // Full 30/30 completion + Side B phosphor print-through edition: zero overlap across all screens & densities.
    const allKills = Object.fromEntries(B.BESTIARY.map(e => [e.id, 1]))
    const kingIdx = B.filteredBestiary('bosses').findIndex(e => e.id === 'king')
    const blobIdx = B.filteredBestiary('foes').findIndex(e => e.id === 'blob')
    for (const scr of SCREENS) for (const density of [1, 2]) {
      const skin = density === 2 ? B.HIRES_WINDOW_SKIN : B.NEON_SKIN
      const F = B.hudFont(skin)
      const { vw, vh, css, bottom } = grid(scr, density)
      const page = { x: scr.safe?.left ?? 0, y: scr.safe?.top ?? 0, w: vw - (scr.safe?.left ?? 0) - (scr.safe?.right ?? 0), h: bottom - (scr.safe?.top ?? 0) }
      for (const sideB of [false, true]) {
        const L = B.bookPageLayout(vw, vh, {
          kills: allKills,
          flags: {},
          view: { filter: 'bosses', page: 0, cursor: kingIdx },
          sideB,
          css,
          keys: !scr.touch,
          tabKeys: scr.touch ? B.TOUCH_KEYS : B.KEYBOARD_KEYS,
          bottom,
          safe: scr.safe,
          font: F,
        })
        const where = `complete sideB=${sideB} ${scr.w}x${scr.h} d=${density}`
        assert.equal(L.complete, true, where)
        assert.equal(L.sideB, sideB, where)
        if (vw >= 240) assert.ok(L.seal, `${where}: wide enough header should show COMPLETE seal`)
        if (sideB && vw >= 260) assert.ok(L.stamp, `${where}: wide enough Side B header should show SIDE B stamp`)
        if (!sideB) assert.equal(L.stamp, null, `${where}: Side A must not show SIDE B stamp`)
        const headerBoxes = [
          ['tabs', L.tabs],
          ['title', L.title],
          ...(L.seal ? [['seal', L.seal.box]] : []),
          ...(L.stamp ? [['stamp', L.stamp.box]] : []),
          ...L.filters.map(f => [`filter:${f.id}`, f.box]),
        ]
        for (const [name, b] of headerBoxes) {
          if (name !== 'tabs') assert.ok(within(b, page), `${where}: ${name} outside page`)
        }
        for (let i = 0; i < headerBoxes.length; i++) for (let j = i + 1; j < headerBoxes.length; j++) {
          assert.ok(!meets(headerBoxes[i][1], headerBoxes[j][1]), `${where}: ${headerBoxes[i][0]} overlaps ${headerBoxes[j][0]}`)
        }
        if (L.detail) {
          assert.equal(L.detail.printThrough, sideB, `${where}: known boss with sideB note toggles printThrough`)
          const joined = L.detail.flavor.map(r => r.text).join(' ')
          const expected = sideB ? L.detail.entry.sideB : L.detail.entry.flavor
          assert.ok(joined.startsWith(expected.slice(0, 18)), `${where}: flavor renders ${sideB ? 'sideB' : 'Side A'} text`)
        }
      }
      // Regular coast foe renders its Side B phosphor margin note when present (30/30 complete) and Side A otherwise.
      for (const sideB of [false, true]) {
        const coast = B.bookPageLayout(vw, vh, {
          kills: allKills,
          flags: { 'item:cassette': true },
          view: { filter: 'foes', page: 0, cursor: blobIdx },
          sideB,
          css,
          keys: !scr.touch,
          tabKeys: scr.touch ? B.TOUCH_KEYS : B.KEYBOARD_KEYS,
          bottom,
          safe: scr.safe,
          font: F,
        })
        const where = `interactive stamp sideB=${sideB} ${scr.w}x${scr.h} d=${density}`
        assert.equal(coast.canFlip, true, where)
        assert.ok(coast.stamp && coast.stamp.interactive, `${where}: cassette owner always gets interactive SIDE A/B stamp`)
        assert.equal(coast.stamp.label.text, sideB ? 'SIDE B' : 'SIDE A', where)
        assert.ok(within(coast.stamp.box, page), `${where}: stamp inside page`)
        for (const f of coast.filters) {
          assert.ok(!meets(coast.stamp.box, f.box), `${where}: stamp box overlaps filter ${f.id}`)
          assert.ok(!meets(coast.stamp.hit, f.hit), `${where}: stamp hit overlaps filter ${f.id} hit`)
        }
        assert.ok(!meets(coast.stamp.box, coast.title), `${where}: stamp overlaps title`)
        if (coast.seal) assert.ok(!meets(coast.stamp.box, coast.seal.box), `${where}: stamp overlaps COMPLETE seal`)
        if (coast.detail) {
          assert.equal(coast.detail.printThrough, sideB && Boolean(coast.detail.entry.sideB), where)
        }
      }
    }
  })

  it('toggles in-book Side A / Side B edition cleanly via bookShell and resets to world side on open()', () => {
    let repaints = 0, turns = 0
    const shell = B.createBookShell({ repaint: () => repaints++, moved: () => {}, turned: () => turns++ })
    // Paint a minimal fake canvas so lastBookStampLayout() populates with canFlip = true.
    const noop = () => {}
    const fakeG = { fillStyle: '', fillRect: noop, drawImage: noop, clearRect: noop }
    const prevDoc = globalThis.document
    globalThis.document = { createElement: () => ({ width: 16, height: 16, getContext: () => fakeG }) }
    try {
      const s = Z.createGame(Z.WORLD, { seed: 1 })
      s.flags['item:cassette'] = true
      s.view = 'flat'
      B.drawBookPage(fakeG, s, 320, 200, { keys: B.KEYBOARD_KEYS, view: shell.view(), css: 2, deck: null }, B.NEON_SKIN)
      assert.equal(B.lastBookStampLayout()?.canFlip, true)
      assert.equal(B.lastBookStampLayout()?.sideB, false)
      // Click toggle flips Side A -> Side B in place without mutating s.view.
      assert.equal(B.toggleBookEdition(), true)
      assert.equal(shell.view().sideB, true)
      assert.equal(s.view, 'flat', 'in-book flip does not mutate world tape polarity')
      assert.equal(repaints, 1)
      assert.equal(turns, 1)
      // Pressing {VIEW} (KeyV) flips Side B -> Side A.
      let prevented = false
      assert.equal(shell.key({ code: 'KeyV', repeat: false, preventDefault: () => { prevented = true } }), true)
      assert.equal(prevented, true)
      assert.equal(shell.view().sideB, false)
      // Reopening BOOK clears the override so it follows world s.view again.
      shell.open()
      assert.equal(shell.view().sideB, undefined)
    } finally {
      if (prevDoc === undefined) delete globalThis.document
      else globalThis.document = prevDoc
    }
  })
})

describe('Kill tracking and save persistence', () => {
  it('records kills, emits first discovery once, caps at 999, and ignores hazards', () => {
    const def = {
      id: 'room', name: 'ROOM', kind: 'interior', track: 'indoor',
      rows: ['#########', '#@..b..p#', '#.......#', '#########'],
      marks: {
        '@': { ent: { t: 'entry', id: 'start', dir: 'right' } },
        b: { ent: { t: 'enemy', kind: 'blob' } },
        p: { ent: { t: 'enemy', kind: 'sentry' } },
      },
    }
    const W = { maps: { room: def }, start: { map: 'room', entry: 'start' } }
    const s = Z.createGame(W, { seed: 3 })
    const ev = []
    const c = Z.ctx(W, s, ev)
    const blob = s.map.enemies.find(e => e.kind === 'blob')
    const sentry = s.map.enemies.find(e => e.kind === 'sentry')

    assert.equal(B.recordKill(c, blob), true)
    assert.equal(s.kills.blob, 1)
    assert.equal(B.recordKill(c, blob), false)
    assert.equal(s.kills.blob, 2)

    assert.equal(B.recordKill(c, sentry), true)
    assert.equal(s.kills.sentry, 1)

    // Invulnerable hazards never record kills.
    assert.equal(B.recordKill(c, { kind: 'eye' }), false)
    assert.equal(B.recordKill(c, { kind: 'blade' }), false)
    assert.equal(s.kills.eye, undefined)
    assert.equal(s.kills.blade, undefined)

    // Cap at 999.
    s.kills.blob = 999
    B.recordKill(c, blob)
    assert.equal(s.kills.blob, 999)

    // Save round-trip preserves sparse kills, those of a foe today's world does not know with them.
    const saved = Z.toSave({ ...s, kills: { ...s.kills, parrot: 1, mower: 12 } })
    assert.deepEqual(saved.kills, { blob: 999, sentry: 1, parrot: 1, mower: 12 })
    const restored = Z.createGame(W, { seed: 3, save: saved })
    assert.deepEqual(restored.kills, { blob: 999, sentry: 1, parrot: 1, mower: 12 })
  })

  it('backfills bosses from veteran once flags and reads legacy saves without kills cleanly', () => {
    const flags = { boss: true, miniboss: true, 'echobarrow.shield1': true, 'heap.phi1': true, parrot: true }
    assert.equal(B.bestiaryCount(undefined, flags, 'king'), 1)
    assert.equal(B.bestiaryCount(undefined, flags, 'knight'), 2)
    assert.equal(B.bestiaryCount({ king: 4 }, flags, 'king'), 4, 'higher recorded kill count wins over flag count')
    const totals = B.bestiaryTotals(undefined, flags)
    assert.equal(totals.bossesSeen, 2)
    assert.equal(totals.seen, 2)

    // Every archived legacy save still loads cleanly and works with bestiaryTotals.
    const oldSaves = JSON.parse(readFileSync(join(repo, 'tests', 'zelda-old-saves.json'), 'utf8'))
    for (const item of oldSaves) {
      const s = Z.createGame(Z.WORLD, { seed: 1, save: item.save })
      const t = B.bestiaryTotals(s.kills, s.flags)
      assert.ok(t.total >= t.seen && t.total === B.BESTIARY.length, `${item.id}: bestiary totals load cleanly`)
    }
  })

  it('records kills through real combat and pit/water hazard knockbacks', () => {
    const def = {
      id: 'pitroom', name: 'PITROOM', kind: 'interior', track: 'indoor',
      rows: ['#########', '#.......#', '#..@bO..#', '#.......#', '#########'],
      marks: {
        '@': { ent: { t: 'entry', id: 'start', dir: 'right' } },
        b: { ent: { t: 'enemy', kind: 'blob' } },
      },
    }
    const W = { maps: { pitroom: def }, start: { map: 'pitroom', entry: 'start' } }
    const s = Z.createGame(W, { seed: 5 })
    s.mode = 'play'
    s.dialog = null
    s.inv.sword = true
    s.hero.dir = 'right'
    s.hero.aim = 0
    const blob = s.map.enemies[0]
    blob.hp = 1
    blob.x = s.hero.x + 1.05
    blob.y = s.hero.y
    const ev = []
    const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
    ev.push(...Z.stepGame(W, s, 1 / 60, inp({ aPress: true, a: true })))
    for (let i = 0; i < 20; i++) ev.push(...Z.stepGame(W, s, 1 / 60, inp()))
    assert.equal(blob.dead, true)
    assert.equal(s.kills.blob, 1)
    const kEv = ev.find(e => e.type === 'kill')
    assert.ok(kEv && kEv.first === true, 'first kill emits first: true')
  })
})
