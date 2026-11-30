// Focused regression tests for Phase 2 core engine, bindings, aPad, progress, and text fixes.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from './zelda-load.mjs'
import { walker } from './zelda-walk.mjs'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'zelda')

let Z, P, EXTRA
before(async () => {
  Z = await load()
  P = walker(Z)
  const out = await esbuild.build({
    stdin: {
      contents: [
        `export * from './bindings'`,
        `export * from './aPad'`,
        `export { createInput } from './input'`,
        `export { createLogShell } from './logShell'`,
        `export { spawnDrop } from './engine/combat'`,
        `export { PANS } from './engine/balance'`,
        `export { wrapText } from '../base/pixel/font'`,
        `export { subst, TOUCH_KEYS } from './keys'`,
      ].join('\n'),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
    plugins: [{
      name: 'stub-vue',
      setup(build) {
        build.onResolve({ filter: /^vue$/ }, () => ({ path: 'vue', namespace: 'stub' }))
        build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const shallowRef = v => ({ value: v })', loader: 'js' }))
      },
    }],
  })
  EXTRA = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

describe('Phase 2 core gameplay fixes', () => {
  it('S2: 3-hit sword combo lands all hits on capped boss (ORCA) inside one opening', () => {
    const s = Z.createGame(Z.WORLD, { seed: 5, at: { map: 'lighthouse0', entry: 'stair' } })
    s.inv.sword = true
    s.flags['lighthouse.orca.met'] = true
    const orca = s.map.enemies.find(e => e.kind === 'orca')
    assert.ok(orca, 'ORCA spawned')
    s.zoneIndex = orca.cell
    s.zone = Z.cellRect(Z.mapInfo(Z.WORLD, 'lighthouse0'), orca.cell)
    orca.ai.mode = 'off'
    orca.ai.t = 3
    orca.ai.took = 0
    orca.invuln = 0
    const startHp = orca.hp
    s.hero.x = orca.x - 1.2
    s.hero.y = orca.y
    s.hero.dir = 'right'
    s.hero.auto = null
    // Tap A through a full 3-hit combo (1 + 1 + 2 = 4 dmg with Neon Blade).
    let hits = 0
    for (let k = 0; k < 45; k++) {
      s.hero.invuln = 2
      orca.ai.mode = 'off'
      orca.ai.t = 3
      const aPress = k === 0 || k === 8 || k === 18
      const ev = P.step(s, P.inp({ aPress, a: aPress }))
      for (const e of ev) if (e.type === 'hit' && e.kind === 'orca') hits++
    }
    assert.equal(hits, 3, 'all 3 hits of combo land on ORCA')
    assert.equal(startHp - orca.hp, 4, 'full 1+1+2 Neon Blade combo damage dealt')
  })

  it('S3: Storm Lamp beam damages Benchmark Titan when open, clanks when closed or card-blocked, and never stuns', () => {
    const s = Z.createGame(Z.WORLD, { seed: 2, at: { map: 'examtop', entry: 'stair' } })
    s.inv.lamp = true
    const titan = s.map.enemies.find(e => e.kind === 'titan')
    assert.ok(titan, 'Titan spawned')
    const startHp = titan.hp
    const evClosed = []
    titan.ai.mode = 'walk'
    assert.equal(Z.hitEnemy(Z.ctx(Z.WORLD, s, evClosed), titan, 1, titan.x, titan.y, 'beam'), false)
    assert.ok(evClosed.some(e => e.type === 'clank'), 'closed Titan clanks on beam')
    assert.equal(titan.hp, startHp)

    const evOpen = []
    titan.ai.mode = 'rest'
    titan.ai.t = 3
    assert.equal(Z.hitEnemy(Z.ctx(Z.WORLD, s, evOpen), titan, 1, titan.x, titan.y, 'beam'), true)
    assert.equal(titan.hp, startHp - 1, 'open Titan takes 1 damage from BEAM')
    assert.equal(titan.ai.picB, 'BEAM', 'BEAM card hangs on Titan')
    assert.equal(titan.stun, 0, 'Titan is never stunned')

    const evBlocked = []
    assert.equal(Z.hitEnemy(Z.ctx(Z.WORLD, s, evBlocked), titan, 1, titan.x, titan.y, 'beam'), false)
    assert.ok(evBlocked.some(e => e.type === 'clank'), 'BEAM card blocks repeat beam')
    assert.equal(titan.hp, startHp - 1)
  })

  it('S4 + Yard Sale: bombMax(20) refills bombs above 12, and Yard Sale uses YARD SELLER + singular 1 BIT', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'rerun', entry: 'gate-lawns' } })
    s.hero.auto = null
    s.mode = 'play'
    s.dialog = null
    s.inv.bits = 0
    const sale = s.map.pickups.find(p => p.shop)
    assert.ok(sale, 'yard sale pickup exists')
    s.hero.x = sale.x
    s.hero.y = sale.y + 0.9
    s.hero.dir = 'up'
    s.hero.hp = 2
    P.step(s, P.inp({ aPress: true, a: true }))
    assert.equal(s.dialog?.lines[0], "YARD SELLER: THAT'S 1 BIT. COME BACK RICHER.")

    // Bomb shop with bigBag (cap 20) and 14 bombs: buys 5 more -> 19.
    const s2 = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'shop', entry: Object.keys(Z.mapInfo(Z.WORLD, 'shop').entries)[0] } })
    s2.hero.auto = null
    s2.mode = 'play'
    s2.dialog = null
    Object.assign(s2.inv, { bombBag: true, bigBag: true, bombs: 14, bits: 100 })
    const bshop = s2.map.pickups.find(p => p.shop && p.item === 'bombs5')
    assert.ok(bshop, 'bombs5 shop pickup exists')
    s2.hero.x = bshop.x
    s2.hero.y = bshop.y + 0.9
    s2.hero.dir = 'up'
    P.step(s2, P.inp({ aPress: true, a: true }))
    assert.equal(s2.inv.bombs, 19, 'bombs5 refilled above 12 when holding bigBag')
  })

  it('S5: bombing non-Shrine overworld rocks does not skip THE RUBBLE, and progress hint has no spoiler', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'overworld', entry: 'start' } })
    Object.assign(s.inv, { sword: true, bombBag: true, hook: true, arc: true })
    const baseFlags = ['luna', 'mistral', 'gateShut']
    // Whisper Woods rock (584), Seter Fell rock (149), Stillsand wall (1350), Mirror Lake cliff (4776) must NOT skip step 7.
    for (const nonShrine of ['bomb:overworld:149', 'bomb:overworld:584', 'bomb:overworld:1350', 'bomb:overworld:4776']) {
      assert.equal(Z.questNext(s.inv, [...baseFlags, nonShrine], 'overworld'), 7, `${nonShrine} must not skip Shrine rubble`)
    }
    // Shrine rubble (513 or 514) DOES advance past step 7.
    assert.equal(Z.questNext(s.inv, [...baseFlags, 'bomb:overworld:513'], 'overworld'), 8)
    assert.equal(Z.questNext(s.inv, [...baseFlags, 'bomb:overworld:514'], 'overworld'), 8)
    assert.equal(Z.questHint(3), 'THE LAB IS NORTH OF THE CAMP. THE DOOR IS BLOCKED AND THE POWER IS OUT.')
  })

  it('S9: spawnDrop never evicts permanent small key drops', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'shrine', entry: 'start' } })
    const c = Z.ctx(Z.WORLD, s, [])
    EXTRA.spawnDrop(c, 5, 5, 'key')
    for (let i = 0; i < 40; i++) EXTRA.spawnDrop(c, 6, 6, 'bit')
    assert.ok(s.map.drops.some(d => d.kind === 'key'), 'key drop preserved after 40 extra drops')
  })

  it('M1 + M2: B button buffers during sword swing, and Shift+cycle reverses B-item selection', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'overworld', entry: 'glade' } })
    s.flags.intro = true
    s.mode = 'play'
    s.dialog = null
    s.hero.auto = null
    s.map.enemies = []
    Object.assign(s.inv, { sword: true, hook: true, disc: true, bombBag: true, bombs: 5, selected: 'hook' })
    // Reverse cycle: hook -> bombs, forward: bombs -> hook.
    P.step(s, P.inp({ cycle: true, cycleBack: true }))
    assert.equal(s.inv.selected, 'bombs', 'Shift+cycle steps backward')
    P.step(s, P.inp({ cycle: true }))
    assert.equal(s.inv.selected, 'hook', 'plain cycle steps forward')

    // Buffer B during a sword swing: fires disc as soon as swing ends.
    s.hero.x = 50.5
    s.hero.y = 26.5
    s.hero.dir = 'right'
    s.inv.selected = 'disc'
    P.step(s, P.inp({ aPress: true, a: true }))
    assert.ok(s.hero.swing, 'sword swing started')
    // Wait until swing is near completion (< 0.14s left), then press B.
    for (let k = 0; k < 6; k++) P.step(s)
    P.step(s, P.inp({ bPress: true }))
    assert.equal(s.disc, null, 'disc does not fire mid-swing')
    for (let k = 0; k < 15; k++) P.step(s)
    assert.ok(s.disc, 'buffered B press fired Prism Disc once swing finished')
  })

  it('M9 + M10 + logShell: KeyY is bindable, aPad uses 50ms for talk/open and 150ms for lift, and rebound walkDown beats KeyD dev toggle', () => {
    EXTRA.resetKeys()
    const bound = EXTRA.bindKey(EXTRA.defaultKeys(), 'a', 'KeyY')
    assert.ok('table' in bound && bound.table.a === 'KeyY', 'KeyY is allowed')

    const pad = EXTRA.createAPad()
    assert.equal(pad.step('talk', 0), 'blade')
    assert.equal(pad.step('talk', 50), 'talk', 'talk flips after 50ms')
    pad.reset()
    assert.equal(pad.step('lift', 0), 'blade')
    assert.equal(pad.step('lift', 50), 'blade', 'lift waits past 50ms')
    assert.equal(pad.step('lift', 150), 'lift', 'lift flips after 150ms')

    // Rebind walkDown to KeyD -> logShell turns page instead of toggling dev.
    const r = EXTRA.bindKey(EXTRA.defaultKeys(), 'walkDown', 'KeyD')
    assert.ok('table' in r)
    EXTRA.applyKeys(r.table)
    let devToggled = 0
    let turned = 0
    const log = EXTRA.createLogShell({ repaint() {}, turned() { turned++ }, toggleDev() { devToggled++ } })
    log.place({ page: 0, pages: 3, older: null, newer: null, dev: { x: 0, y: 0, w: 1, h: 1 } })
    log.key({ code: 'KeyD', repeat: false, preventDefault() {} })
    assert.equal(devToggled, 0)
    assert.equal(turned, 1)
    EXTRA.resetKeys()
  })

  it('Story: bespoke bigKey + disc itemText wrap within 3 rows at 180px', () => {
    for (const [mapId, needle] of [['echobarrow', 'BARROW KEY'], ['lighthouse1', 'LANTERN KEY'], ['actwings', 'STAGE KEY']]) {
      const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: mapId, entry: Object.keys(Z.mapInfo(Z.WORLD, mapId).entries)[0] } })
      const lines = Z.itemText(s, 'bigKey')
      assert.match(lines[0], new RegExp(needle), `${mapId} bigKey text`)
      for (const l of lines) assert.ok(EXTRA.wrapText(EXTRA.subst(l, EXTRA.TOUCH_KEYS), 180).length <= 3, `wraps <= 3 rows: ${l}`)
    }
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'shrine', entry: 'start' } })
    const discLines = Z.itemText(s, 'disc')
    assert.equal(discLines[2], '{CYCLE} SWAPS BETWEEN YOUR ITEMS.')
    for (const l of discLines) assert.ok(EXTRA.wrapText(EXTRA.subst(l, EXTRA.TOUCH_KEYS), 180).length <= 3, `wraps <= 3 rows: ${l}`)
  })

  it('Cohesive coast: post-Prism QUEST tracker, Static King card, Balance wayfinding, Act 1 boss combos & ORCA again tighten', () => {
    // Post-Prism QUEST progression (all <= QUEST_ROOM).
    const post = [
      [{}, /UNDER THE SHRINE'S PEDESTAL IS HUMMING/],
      [{ 'balance.seen': true }, /HOLDS 0\/7 WEIGHTS/],
      [{ 'balance.seen': true, 'item:weightMeaning': true, 'item:weightReasons': true, 'item:weightNo': true, 'item:weightSurprise': true, 'item:weightFingers': true }, /HOLDS 5\/7 WEIGHTS/],
      [{ 'balance.seen': true, ...Object.fromEntries(Z.WEIGHTS.map(w => [`item:${w.id}`, true])) }, /ALL SEVEN WEIGHTS ARE YOURS/],
      [{ 'balance.seen': true, 'balance.level': true }, /FLOOR UNDER IT STANDS OPEN/],
      [{ 'balance.seen': true, 'balance.level': true, ending2: true }, /ENOUGH\. THE ORDER IS FILLED/],
    ]
    for (const [flags, re] of post) {
      const text = Z.questHint(Z.QUEST_STEPS, flags)
      assert.match(text, re)
      assert.ok(text.length <= Z.QUEST_ROOM, `fits QUEST_ROOM: ${text}`)
    }

    // Balance sign connects Department of Sunsets & lists the seven lands; PANS carry land tags.
    const bSign = Z.WORLD.maps.balance.marks.S.ent
    assert.match(bSign.lines[0], /DEPARTMENT OF SUNSETS/)
    assert.match(bSign.lines[1], /FELL, FJORD, SPORE, SAND, RERUN, LUMENBY, FOG/)
    assert.deepEqual(EXTRA.PANS.map(p => p.by), [
      'PARROT · FELL', 'BLACK BOX · FJORD', 'SYCOPHANT · SPORE', 'TITAN · SAND',
      'WEAVER · RERUN', 'GOLEM · LUMENBY', 'HALLUCINATOR · FOG',
    ])

    // Static King entrance card fires once before boss falls, never after.
    const kGame = Z.createGame(Z.WORLD, { seed: 3, at: { map: 'shrine', entry: 'start' } })
    Z.enterMap(Z.WORLD, kGame, 'shrine', 'start', [], { x: 23.5, y: 9.5 })
    kGame.mode = 'play'
    kGame.dialog = null
    P.step(kGame)
    assert.deepEqual(kGame.dialog?.lines, ['THE STATIC KING. HE DOES NOT SPEAK. THE STATIC IS HIS VOICE.'])
    assert.ok(kGame.flags['king.met'])

    // 3-hit sword combo lands cleanly on Chrome Knight (and King) when open.
    const kn = Z.createGame(Z.WORLD, { seed: 4, at: { map: 'shrine', entry: 'start' } })
    kn.inv.sword = true
    const knight = kn.map.enemies.find(e => e.kind === 'knight')
    assert.ok(knight)
    kn.zoneIndex = knight.cell
    kn.zone = Z.cellRect(Z.mapInfo(Z.WORLD, 'shrine'), knight.cell)
    knight.ai.mode = 'dazed'
    knight.ai.t = 3
    knight.invuln = 0
    const kStart = knight.hp
    Object.assign(kn.hero, { x: knight.x - 1.1, y: knight.y, dir: 'right', auto: null })
    let kHits = 0
    for (let k = 0; k < 45; k++) {
      kn.hero.invuln = 2
      knight.ai.mode = 'dazed'
      knight.ai.t = 3
      const aPress = k === 0 || k === 8 || k === 18
      for (const e of P.step(kn, P.inp({ aPress, a: aPress }))) if (e.type === 'hit' && e.kind === 'knight') kHits++
    }
    assert.equal(kHits, 3, 'all 3 hits of combo land on Chrome Knight')
    assert.equal(kStart - knight.hp, 4, 'full 1+1+2 combo damage on Chrome Knight')

    // ORCA.again tightened to 2.7: dodging to distance 2.9 after Sweep 1 earns offBalance instead of Sweep 2.
    assert.equal(Z.ORCA.again, 2.7)
    const os = Z.createGame(Z.WORLD, { seed: 2, at: { map: 'lighthouse0', entry: 'stair' } })
    os.flags['lighthouse.orca.met'] = true
    const orca = os.map.enemies.find(e => e.kind === 'orca')
    os.zoneIndex = orca.cell
    os.zone = Z.cellRect(Z.mapInfo(Z.WORLD, 'lighthouse0'), orca.cell)
    orca.ai.mode = 'swing'
    orca.ai.t = 0.01
    orca.ai.again = false
    orca.ai.struck = true
    Object.assign(os.hero, { x: orca.x - 2.9, y: orca.y, auto: null, invuln: 2 })
    P.step(os)
    P.step(os)
    assert.equal(orca.ai.mode, 'off', 'dodging outside 2.7 earns offBalance instead of Sweep 2')
  })
})
