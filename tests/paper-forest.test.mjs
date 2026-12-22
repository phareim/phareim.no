// The woods of the paper view (themes/zelda/render/paper/forest*.ts), end to end over the real maps: the cut wood
// says where one may walk, comes out the same whichever chunk is cut first, and every look has all its colours.
import { before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const esbuild = createRequire(import.meta.url)('esbuild')
const zelda = resolve(dirname(fileURLToPath(import.meta.url)), '../themes/zelda')

let F
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export { readWood, cutsIn, printSheets, SHEET_Y } from './render/paper/forestSheets'`,
        `export { forestLook, forestPalette, LOOKS, INKS, PALETTE_ROWS } from './render/paper/forestInk'`,
        `export { plantAt } from './render/paper/forest'`,
        `export { treeBook } from './render/paper/forestTrees'`,
        `export { OVERWORLD } from './world/overworld'`,
        `export { WILDWOOD } from './world/wildwood'`,
      ].join('; '),
      resolveDir: zelda,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error', mainFields: ['module', 'main'],
  })
  F = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const cut = (def, size) => {
  const rows = def.rows
  const is = (x, y) => rows[y]?.[x] === 'T'
  const wood = F.readWood(rows[0].length, rows.length, is)
  const cuts = F.cutsIn(wood)
  const blocks = new Map()
  for (let y = 0; y < rows.length; y += size) {
    for (let x = 0; x < rows[0].length; x += size) {
      F.printSheets(wood, cuts, F.forestLook(def.look), x, y, size, (sheet, col, row, ink, stride, at) => {
        const px = new Uint8Array(256)
        for (let v = 0; v < 16; v++) px.set(ink.subarray(at + v * stride, at + v * stride + 16), v * 16)
        blocks.set(`${sheet}:${col}:${row}`, px)
      })
    }
  }
  return { wood, is, blocks }
}

describe('the paper woods', () => {
  it('cut a wood to its tree tiles, the same from any chunk', () => {
    const a = cut(F.OVERWORLD, 16)
    const b = cut(F.OVERWORLD, 8)
    assert.ok(a.blocks.size > 200)
    assert.deepEqual([...a.blocks.keys()].sort(), [...b.blocks.keys()].sort())
    for (const [k, px] of a.blocks) {
      assert.deepEqual(px, b.blocks.get(k), `block ${k} differs between chunk sizes`)
      const [, col, row] = k.split(':').map(Number)
      // Over open ground nothing but a pixel of rim along the border.
      if (!a.is(col, row)) for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) assert.equal(px[y * 16 + x], 0, `sheet over open ground at ${k}`)
    }
  })

  it('keep crowns off the road north of them', () => {
    const book = F.treeBook()
    let seen = 0
    for (const def of [F.OVERWORLD, F.WILDWOOD]) {
      const is = (x, y) => def.rows[y]?.[x] === 'T'
      const wood = F.readWood(def.rows[0].length, def.rows.length, is)
      for (let y = 1; y < def.rows.length; y++) {
        for (let x = 0; x < def.rows[0].length; x++) {
          if (!is(x, y) || is(x, y - 1) || def.rows[y - 1][x] === undefined) continue
          const p = F.plantAt(wood, F.forestLook(def.look), x, y, false)
          if (!p) continue
          seen++
          assert.ok(y - (p.z - book.arts[p.art].h * 1.25 / 16) < 0.87, `the tree at ${def.id} ${x},${y} hides the road`)
        }
      }
    }
    assert.ok(seen > 80)
  })

  it('have every ink in every look', () => {
    for (const look of Object.values(F.LOOKS)) assert.equal(F.forestPalette(look).length, F.INKS * F.PALETTE_ROWS * 4)
  })
})
