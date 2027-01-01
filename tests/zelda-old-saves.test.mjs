// Old saves: the shapes earlier builds wrote (`zelda-old-saves.json`, one entry a shape, with `variants` laid over it),
// each read by the game of today, played for a second and saved again. A player's save must load after any update, and
// keep what the player had. A change that drops or renames something a save holds adds its old shape here.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

/** A reload continues there. */
const stays = id => !!(Z.WORLD.maps[id].away || Z.WORLD.maps[id].resume)
const OLD = JSON.parse(readFileSync(new URL('./zelda-old-saves.json', import.meta.url), 'utf8'))

let Z
/** The shell's bridge to the site wallet, which took the saves' bits in (`themes/zelda/wallet.ts`). */
let W
before(async () => {
  Z = await load()
  const out = createRequire(import.meta.url)('esbuild').buildSync({
    stdin: { contents: `export { migrateSaveBits } from './wallet'`, resolveDir: fileURLToPath(new URL('../themes/zelda', import.meta.url)), loader: 'ts' },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  W = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const copy = o => JSON.parse(JSON.stringify(o))

/** An entry's save, and each of its variants laid over it (`inv` merged, a null there left out; `drop` takes fields away). */
function shapes({ id, save, variants = [] }) {
  return [{ id, name: id, save, want: undefined }, ...variants.map(({ name, inv, drop = [], want, ...top }, n) => {
    const s = { ...copy(save), ...top, inv: { ...save.inv, ...inv } }
    for (const [k, v] of Object.entries(inv ?? {})) if (v === null && k !== 'selected') delete s.inv[k]
    for (const k of drop) delete s.inv[k]
    return { id, name: `${id}: ${name ?? JSON.stringify(inv ?? top)}`, save: s, want }
  })]
}

/** What each shape's player must still have. `read`: as `parseSave` gave it; `s`: the game after its second; `again`: its next save. */
const KEPT = {
  'before-the-wildwood': ({ read, s }) => {
    assert.deepEqual([read.inv.hook, read.inv.arc, read.inv.bigBag, read.inv.shrooms, read.inv.keyrings], [false, false, false, 0, {}], 'the new things at their defaults')
    assert.deepEqual([s.entry.entry, s.inv.sword, s.flags['chest:ow.sword']], ['hut', true, true])
  },
  arena: ({ read, s, again }) => {
    assert.ok(!('tonics' in read.inv) && !('tonics' in again.inv), 'the tonics are gone')
    assert.deepEqual([s.map.id, s.entry.entry, s.inv.sword, s.inv.bombs], ['overworld', 'market', true, 4])
  },
  'four-arts': ({ read, s, name }) => {
    if (name.includes('never')) {
      assert.deepEqual([read.inv.selected, read.inv.arts], [null, undefined], 'nothing in hand')
      return
    }
    assert.deepEqual([read.inv.arts, read.inv.selected, read.inv.moves], [['hop'], 'hop', { flip: 3 }], 'the HOP, in hand where an art was; the counts kept')
    assert.ok(read.flags.includes('item:artHop'), 'the Keeper would teach it again')
    assert.deepEqual(Z.useItems(s), ['hop'])
  },
  hop: ({ read, again }) => {
    assert.deepEqual([read.inv.selected, read.inv.arts], ['hop', ['hop']])
    assert.equal(again.flags.filter(f => f === 'item:artHop').length, 1)
  },
  frontier: ({ s, save, want }) => {
    const [map, entry] = want ?? ['overworld', 'gate-fell']
    assert.deepEqual([s.entry.map, s.entry.entry], [map, entry], 'in the kept place near it')
    assert.deepEqual([s.inv.sword, s.flags['chest:fr:7,2.c0'], s.flags['q.seed.heard']], [true, true, true], 'items and flags kept')
    if (save.map.startsWith('fr:')) assert.equal(Z.awayMap(Z.WORLD, save.map, save.entry), stays(map), 'a reload knows where it is')
  },
  'dig-and-build': ({ read, s, save }) => {
    assert.equal(read.inv.selected, null, 'the tools put away')
    assert.ok(!('mats' in read.inv) && !('build' in read.inv) && !('dig' in read), 'edits and materials dropped')
    assert.deepEqual([read.inv.hook, s.flags['item:shovel']], [true, true], 'the rest kept, the old flags harmless')
    assert.deepEqual([s.map.id, s.entry.entry], ['wildwood', 'grove'])
    assert.deepEqual(Z.useItems(s), ['hook'])
  },
  'bits-in-the-save': ({ read }) => {
    const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }
    let bits = 50
    const wallet = { read: () => bits, add: d => (bits += d) }
    const mine = store()
    assert.equal(W.migrateSaveBits(read, mine, wallet), 123)
    assert.equal(W.migrateSaveBits(read, mine, wallet), 0, 'once')
    assert.equal(bits, 173)
    // A browser that had no save when the wallet came: a save that turns up later is past the move.
    const later = store()
    assert.equal(W.migrateSaveBits(null, later, wallet) + W.migrateSaveBits(read, later, wallet), 0)
    assert.equal(bits, 173)
  },
  'unknown-item': ({ read, s, save }) => {
    assert.equal(read.inv.selected, null, 'nothing in hand')
    assert.deepEqual([read.inv.hook, read.inv.disc, read.flags], [true, true, save.flags], 'the rest kept')
    assert.ok(Z.stepGame(Z.WORLD, s, 1 / 60, { ...Z.NO_INPUT, bPress: true }).some(e => e.type === 'error'), 'B with nothing in hand buzzes')
  },
  'chart-and-clock': ({ read, s, again, save }) => {
    assert.deepEqual([read.inv.pieces, read.day, read.explored, read.savedAt], [2, save.day, save.explored, save.savedAt])
    assert.ok(s.daytime >= save.day && s.daytime < save.day + 2, `the hour goes on: ${s.daytime}`)
    assert.ok(again.explored.wildwood.length >= save.explored.wildwood.length, 'the chart is saved on')
  },
  // What the parked places gave is not in play, and not lost: the next save holds every bit of it where it was, for the
  // day they are back. The Echo and the Stomp are the hero's still.
  'parked-lands': ({ s, again, save }) => {
    const next = copy(Z.toSave(s))
    assert.deepEqual([s.map.id, s.entry.entry], ['wildwood', 'grove'])
    assert.deepEqual([s.inv.lamp, s.inv.magnet, s.inv.duck, s.inv.echo, s.inv.stomp], [undefined, undefined, undefined, true, true])
    assert.deepEqual(Z.useItems(s), ['hook', 'disc', 'echo', 'hop'], 'B holds what works')
    assert.equal(s.inv.selected, save.inv.selected === 'echo' ? 'echo' : null)
    assert.deepEqual({ ...next.inv, selected: 0 }, { ...copy(Z.toSave({ ...s, inv: again.inv })).inv, selected: 0 }, 'and again')
    for (const [k, v] of Object.entries(save.inv)) if (k !== 'selected') assert.deepEqual(next.inv[k], v, k)
    assert.ok(!('kept' in next.inv), 'the save has the shape it always had')
    assert.deepEqual(save.flags.filter(f => !next.flags.includes(f)), [])
    assert.deepEqual([next.explored.lumenby, next.explored.heap1, next.explored['fr:4,1']], ['1', '1', undefined], 'the chart of what may come back, not of what is gone')
  },
  'winner-without-an-hour': ({ s, save }) => {
    // The day starts at dusk, and stands still for whoever has no Prism.
    if (save.inv.prism) assert.ok(s.daytime >= 0 && s.daytime < 2, `${s.daytime}`)
    else assert.equal(s.daytime, null)
  },
}

describe('old saves', () => {
  it('moves coast flags and fog once, including saves made indoors and the split chart square', () => {
    const old = Z.toSave(Z.createGame(Z.WORLD, { seed: 1 }))
    delete old.coastWidth
    old.map = 'hut'
    old.entry = Object.keys(Z.mapInfo(Z.WORLD, 'hut').entries)[0]
    old.flags.push('bomb:overworld:513', 'bomb:overworld:584', 'door:shrine:513')
    old.explored = {}
    for (const x of [16, 64, 96]) Z.reveal(old, 'overworld', 104, 48, { x, y: 40, w: 1, h: 1 })
    const load = data => Z.createGame(Z.WORLD, { save: Z.parseSave(copy(data)) })
    const first = load(old)
    for (const s of [first, load(Z.toSave(first))]) {
      assert.equal(s.map.id, 'hut')
      for (const flag of ['bomb:overworld:713', 'bomb:overworld:784', 'door:shrine:513']) assert.ok(s.flags[flag], flag)
      assert.ok(!s.flags['bomb:overworld:513'])
      for (const x of [16, 64, 108, 136]) assert.ok(Z.seenTile(s, 'overworld', 144, x, 40))
      assert.ok(!Z.seenTile(s, 'overworld', 144, 88, 40))
      Z.enterMap(Z.WORLD, s, 'overworld', 'graves', [])
      for (const i of [713, 784]) assert.equal(s.map.tiles[i], '.')
      assert.equal(s.map.tiles[714], 'R')
    }
  })

  it('a save made in any parked place continues on open ground at a place the world has', () => {
    const save = OLD.find(c => c.id === 'parked-lands').save
    // The places as the parked world had them (docs/worlds/parked.md), by where a save made there continues.
    const places = {
      'overworld:gate-fell': 'seterfell fellcave echobarrow',
      'overworld:ferry': 'yulefjord seacave lighthouse0 lighthouse1 lighthouse2 lighthouse3',
      'overworld:market': 'sporelight sporeunder steamhouse steamsuite arena',
      'overworld:graves': 'stillsand makersbox puzzlelab turnroom examination examtop',
      'overworld:lake': 'rerun bombshelter showbooth reel1958 reel1986 chase1986 reel2086 weaver',
      'wildwood:grove': 'lumenby unionhall underglow1 underglow2 underglow3 heap1 heap2 quarry',
      'wildwood:deep': 'fogstage understage actunder actdoors actbard actflats actwings actloft actstudy actcable actgondola',
      'shrine:lid': 'balance supply supplyroom',
      // The three gates that are healed over, and the ferry's own: entries a save names.
      'overworld:gate-spore': 'overworld:gate-spore', 'overworld:gate-sand': 'overworld:gate-sand',
      'overworld:gate-lawns': 'overworld:gate-lawns', 'wildwood:gate-fog': 'wildwood:gate-fog',
    }
    for (const [to, from] of Object.entries(places)) {
      for (const id of from.split(' ')) {
        const [map, entry = 'camp'] = id.split(':')
        const s = Z.createGame(Z.WORLD, { save: Z.parseSave({ ...copy(save), map, entry }) })
        assert.equal(`${s.entry.map}:${s.entry.entry}`, to, id)
        assert.ok(!Z.circleBlocked(Z.WORLD, s.map, s.hero.x, s.hero.y, 0.34), `${id}: in a wall`)
        assert.equal(Z.awayMap(Z.WORLD, map, entry), stays(to.split(':')[0]), `${id}: a reload knows where it is`)
      }
    }
  })

  it('every old shape loads, plays a second and saves again, keeping what the player had', () => {
    assert.deepEqual(OLD.map(c => c.id).sort(), Object.keys(KEPT).sort(), 'every shape has its check')
    for (const entry of OLD) {
      for (const { id, name, save, want } of shapes(entry)) {
        const read = Z.parseSave(copy(save))
        assert.ok(read, `${name}: refused`)
        assert.deepEqual([read.maxHp, read.elapsed], [save.maxHp, save.elapsed], `${name}: heart containers and time played`)
        const s = Z.createGame(Z.WORLD, { save: read })
        for (let f = 0; f < 60; f++) Z.stepGame(Z.WORLD, s, 1 / 60, { ...Z.NO_INPUT })
        const again = Z.parseSave(copy(Z.toSave(s)))
        assert.ok(again, `${name}: its next save is refused`)
        assert.deepEqual([again.map, again.flags.length >= read.flags.length], [s.entry.map, true], `${name}: saved again`)
        try { KEPT[id]({ read, s, again, save, want, name }) } catch (e) { e.message = `${name}: ${e.message}`; throw e }
      }
    }
  })
})
