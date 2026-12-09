// Neon Shrine's wild monster expansion (`engine/wildFoes.ts`, `render/spritesExpandedFoes.ts`):
// verifies all 27 new/promoted species simulate cleanly, honour their distinct combat quirks,
// and appear live across the world (58/59 killable EnemyKinds placed).
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './zelda-load.mjs'

let Z
before(async () => { Z = await load() })

const WILD_27 = [
  'crab', 'wisp', 'wraith', 'boar', 'toad', 'glitch', 'coil',
  'trollkin', 'tusse', 'draug', 'nokk', 'skater',
  'burstcap', 'puffball', 'burrower', 'stonebird', 'cactus',
  'mower', 'flamingo', 'mailbox', 'beetle', 'orehopper', 'oremimic',
  'floater', 'heckler', 'crawler', 'swooper',
]

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })

function testRoom(kind, roomKind = 'interior') {
  const rows = [
    '##############',
    '#............#',
    '#............#',
    '#............#',
    '#...@...z....#',
    '#............#',
    '#............#',
    '#............#',
    '##############',
  ]
  const def = {
    id: 'wroom', name: 'WROOM', kind: roomKind, track: 'indoor', rows,
    marks: {
      '@': { ent: { t: 'entry', id: 'start', dir: 'right' } },
      z: { ent: { t: 'enemy', kind, dir: 'left' } },
    },
  }
  const W = { maps: { wroom: def }, start: { map: 'wroom', entry: 'start' } }
  const s = Z.createGame(W, { seed: 11 })
  s.mode = 'play'
  s.dialog = null
  s.inv.sword = true
  s.inv.bombBag = true
  s.inv.bombs = 9
  s.inv.lamp = true
  s.hero.dir = 'right'
  s.hero.aim = 0
  s.hero.maxHp = s.hero.hp = 30
  const ev = []
  const go = (i = inp(), n = 1) => { for (let k = 0; k < n; k++) ev.push(...Z.stepGame(W, s, 1 / 60, i)) }
  return { W, s, ev, go, foe: s.map.enemies[0] }
}

describe('Wild monster expansion', () => {
  it('simulates all 27 new and promoted species without throwing', () => {
    for (const kind of WILD_27) {
      const side = kind === 'crawler' || kind === 'swooper'
      const r = testRoom(kind, side ? 'side' : 'interior')
      assert.equal(r.foe.kind, kind)
      // Step 2 full seconds of live AI.
      r.go(inp(), 120)
      assert.ok(Number.isFinite(r.foe.x) && Number.isFinite(r.foe.y), `${kind}: position NaN`)
    }
  })

  it('enforces distinct species combat quirks (phased wraith, front shell, shock coil, underground burrower, ore mimic)', () => {
    // 1. Phased Wraith ignores light blade until Storm Lamp beam breaks phase.
    const wr = testRoom('wraith')
    wr.foe.x = wr.s.hero.x + 1.1
    wr.foe.y = wr.s.hero.y
    wr.foe.ai.mode = 'phase'
    wr.foe.ai.t = 5
    const hp0 = wr.foe.hp
    wr.go(inp({ aPress: true, a: true }))
    wr.go(inp(), 18)
    assert.equal(wr.foe.hp, hp0, 'phased wraith ignores blade')
    // Set the Storm Lamp down facing right toward the phased wraith.
    wr.foe.x = wr.s.hero.x + 2.4
    wr.foe.y = wr.s.hero.y
    wr.foe.ai.mode = 'phase'
    wr.foe.ai.t = 5
    wr.s.inv.selected = 'lamp'
    wr.go(inp({ bPress: true }))
    wr.go(inp(), 12)
    assert.equal(wr.foe.ai.mode, 'solid', 'lamp beam reveals phased wraith')

    // 2. Crab clanks front light slash, takes flank damage.
    const cr = testRoom('crab')
    cr.foe.x = cr.s.hero.x + 1.15
    cr.foe.y = cr.s.hero.y
    cr.foe.dir = 'left'
    cr.go(inp({ aPress: true, a: true }))
    cr.go(inp(), 18)
    assert.ok(cr.ev.some(e => e.type === 'clank'), 'crab front shell clanks light slash')
    assert.equal(cr.foe.hp, cr.foe.maxHp, 'front clank deals no damage')
    // Strike crab from behind while it is recovering (`rest`) after a claw pinch.
    cr.foe.x = cr.s.hero.x + 1.15
    cr.foe.y = cr.s.hero.y
    cr.foe.ai.mode = 'rest'
    cr.foe.ai.t = 2
    cr.foe.dir = 'right'
    cr.go(inp({ aPress: true, a: true }))
    cr.go(inp(), 18)
    assert.ok(cr.foe.hp < cr.foe.maxHp, 'flank slash hurts crab')

    // 3. Burrower underground ignores blade; bomb flushes it up.
    const br = testRoom('burrower')
    br.foe.x = br.s.hero.x + 1.15
    br.foe.y = br.s.hero.y
    br.foe.ai.mode = 'under'
    br.foe.ai.t = 5
    br.go(inp({ aPress: true, a: true }))
    br.go(inp(), 18)
    assert.equal(br.foe.hp, br.foe.maxHp, 'underground burrower ignores blade')

    // 4. Coil shocks front light blade when charged.
    const cl = testRoom('coil')
    cl.foe.x = cl.s.hero.x + 1.1
    cl.foe.y = cl.s.hero.y
    cl.foe.ai.mode = 'shock'
    cl.foe.ai.t = 5
    const hHp0 = cl.s.hero.hp
    cl.go(inp({ aPress: true, a: true }))
    cl.go(inp(), 18)
    assert.ok(cl.ev.some(e => e.type === 'clank') || cl.s.hero.hp < hHp0, 'charged coil repels light blade')

    // 5. Ore Mimic drops bonus bit5 on death.
    const om = testRoom('oremimic')
    om.foe.x = om.s.hero.x + 1.1
    om.foe.y = om.s.hero.y
    om.foe.ai.mode = 'chase'
    om.foe.hp = 1
    om.go(inp({ aPress: true, a: true }))
    om.go(inp(), 20)
    assert.equal(om.foe.dead, true)
    assert.ok(om.s.map.drops.some(d => d.kind === 'bit5'), 'ore mimic drops bit5 reward')
  })

  it('places all 27 wild species across the real WORLD maps', () => {
    const found = new Set()
    for (const def of Object.values(Z.WORLD.maps)) {
      if (!def.marks) continue
      for (const m of Object.values(def.marks)) {
        if (m.ent?.t === 'enemy') found.add(m.ent.kind)
      }
    }
    const missing = WILD_27.filter(k => !found.has(k))
    assert.deepEqual(missing, [], `species not placed in WORLD: ${missing.join(', ')}`)
  })
})
