// Q5 ("ONCE" — Eleven Seconds of Cut-Paper Snow in Riddle Grove) and
// S9 ("IS IT ON?" — The Dictaphone Carries Messages): progression gating,
// prefix safety, onceReady chunk hold, 11 s snowfall timer, enemy pause,
// aside hold, lazy chunk isolation, all 5 record/deliver loops, combat guard,
// dusk variants, A-talk gift/one-off protection, save round-trip, and HUD REC LED.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { load } from './zelda-load.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const zelda = join(here, '..', 'themes', 'zelda')
const esbuild = createRequire(import.meta.url)('esbuild')

let Z
let X

before(async () => {
  Z = await load()
  const out = esbuild.buildSync({
    stdin: {
      contents: `
        export { MESSAGES } from './world/messages'
        export { heldMessage, nearRecipient, sameVoiceNpc } from './engine/echo'
        export { drawHud } from './render/hud'
      `,
      resolveDir: zelda,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  X = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })
const step = (s, i = inp(), dt = 1 / 60) => Z.stepGame(Z.WORLD, s, dt, i)

/** Step the hero onto a glyph tile (tx, ty) cleanly off any previous glyph first. */
function stepGlyph(s, tx, ty) {
  s.hero.x = tx + 0.5
  s.hero.y = ty + 0.5
  s.hero.auto = null
  return step(s)
}

/** Close any open dialog by advancing until mode leaves 'dialog'. */
function closeDialog(s, expectMode = 'play') {
  for (let i = 0; i < 600 && s.mode === 'dialog'; i++) step(s, inp({ aPress: i % 2 === 0 }), 0.1)
  assert.equal(s.mode, expectMode)
}

/** Find a tile coordinate for a Riddle Grove letter stone by character. */
function stoneAt(ch) {
  const info = Z.mapInfo(Z.WORLD, 'wildwood')
  for (const [idx, c] of info.glyphs) if (c === ch) return [idx % info.w, Math.floor(idx / info.w)]
  throw new Error(`no glyph ${ch}`)
}

/** Create a game positioned right beside NPC `npcId` on `mapId` with the Dictaphone equipped. */
function besideNpc(mapId, npcId, { flags = [], inv = {}, day = null, entry = null } = {}) {
  const info = Z.mapInfo(Z.WORLD, mapId)
  const firstEntry = entry ?? Object.keys(info.entries)[0]
  const s = Z.createGame(Z.WORLD, { seed: 3, at: { map: mapId, entry: firstEntry } })
  s.inv.sword = true
  s.inv.echo = true
  s.inv.selected = 'echo'
  Object.assign(s.inv, inv)
  s.flags['item:sword'] = true
  s.flags['item:echo'] = true
  for (const f of flags) s.flags[f] = true
  if (day !== null) {
    s.inv.prism = true
    s.flags['item:prism'] = true
    s.daytime = day
  }
  Z.enterMap(Z.WORLD, s, mapId, firstEntry, [])
  const npc = s.map.npcs.find(n => n.id === npcId)
  assert.ok(npc, `expected NPC ${npcId} on ${mapId}`)
  Z.enterMap(Z.WORLD, s, mapId, firstEntry, [], { x: npc.x, y: npc.y + 1.0 })
  s.hero.dir = 'up'
  s.hero.auto = null
  delete s.hush
  // Clear enemies far away unless a test explicitly places one.
  for (const e of s.map.enemies) e.dead = true
  return { s, npc: s.map.npcs.find(n => n.id === npcId) }
}

describe('Q5 — ONCE (Third Word on the Letter Stones)', () => {
  it('locates all four ONCE stones in Riddle Grove dynamically (including C at [41,3])', () => {
    assert.deepEqual(stoneAt('O'), [41, 7])
    assert.deepEqual(stoneAt('N'), [37, 3])
    assert.deepEqual(stoneAt('C'), [41, 3])
    assert.deepEqual(stoneAt('E'), [39, 2])
  })

  it('gates ONCE behind riddle1 + riddle2 while keeping ECHO and STEPS prefix-safe', () => {
    const s = Z.createGame(Z.WORLD, { seed: 1, at: { map: 'wildwood', entry: 'grove' } })
    s.inv.sword = true
    s.flags['item:sword'] = true
    delete s.hush

    // Spelling ONCE before riddle1 & riddle2 must NOT trigger riddle3 or snowfall.
    for (const ch of 'ONCE') stepGlyph(s, ...stoneAt(ch))
    assert.ok(!s.flags.riddle3, 'ONCE must not trigger before riddle1 & riddle2')
    assert.equal(s.once ?? null, null)

    // ECHO and STEPS solve cleanly with zero prefix collision.
    let ev = []
    for (const ch of 'ECHO') ev.push(...stepGlyph(s, ...stoneAt(ch)))
    assert.ok(s.flags.riddle1)
    assert.ok(ev.some(e => e.type === 'secret'))
    assert.equal(s.once ?? null, null)

    ev = []
    for (const ch of 'STEPS') ev.push(...stepGlyph(s, ...stoneAt(ch)))
    assert.ok(s.flags.riddle2)
    assert.ok(ev.some(e => e.type === 'secret'))
    assert.equal(s.once ?? null, null)
  })

  it('triggers ONCE exactly once, holds t at 0 until onceReady, pauses enemies & Luna aside, then clears at 11 s', () => {
    const s = Z.createGame(Z.WORLD, { seed: 2, at: { map: 'wildwood', entry: 'grove' } })
    s.inv.sword = true
    s.flags['item:sword'] = true
    s.flags.riddle1 = true
    s.flags.riddle2 = true
    s.flags.luna = true
    s.flags['luna.fed'] = true
    Z.enterMap(Z.WORLD, s, 'wildwood', 'grove', [])
    delete s.hush

    // Place Luna in Riddle Grove and a live enemy nearby so we can prove both pause during snowfall.
    assert.ok(s.luna, 'Luna should follow hero in wildwood')
    s.luna.x = 39
    s.luna.y = 5
    const foe = s.map.enemies.find(e => !e.dead)
    assert.ok(foe, 'Wildwood has at least one live enemy')
    foe.x = 38.5
    foe.y = 6.5
    foe.home = { x: 38.5, y: 6.5 }
    s.map.projectiles.push({ id: 99, kind: 'pellet', x: 39, y: 4, vx: 1, vy: 0, r: 0.2, t: 0, life: 2 })

    // Spell O-N-C-E.
    let lastEv = []
    for (const ch of 'ONCE') lastEv = stepGlyph(s, ...stoneAt(ch))
    assert.ok(s.flags.riddle3, 'riddle3 flag set')
    assert.ok(s.once, 's.once snowfall active')
    assert.equal(s.once.t, 0, 'starts at t = 0')
    assert.equal(s.onceReady, false, 'waits for lazy render/once chunk')
    assert.equal(s.map.projectiles.length, 0, 'clears stray projectiles on snowfall start')
    assert.ok(lastEv.some(e => e.type === 'once'), 'emits quiet once event')
    assert.ok(!lastEv.some(e => e.type === 'secret'), 'does not blast chest secret fanfare')

    // While onceReady is false, s.once.t holds at 0 so the solo opening flake is never skipped.
    const foeX0 = foe.x
    const foeY0 = foe.y
    for (let i = 0; i < 15; i++) step(s, inp(), 0.05)
    assert.equal(s.once.t, 0, 't stays at 0 while onceReady === false')
    assert.equal(foe.x, foeX0, 'enemies paused while waiting for snow')
    assert.equal(foe.y, foeY0, 'enemies paused while waiting for snow')

    // Once chunk is ready, snow runs for 11 s while enemies & Luna aside stay quiet.
    s.onceReady = true
    for (let i = 0; i < 100; i++) step(s, inp(), 0.1) // 10.0 s
    assert.ok(s.once && s.once.t >= 9.9 && s.once.t < 11, `snow still running at ${s.once?.t} s`)
    assert.equal(foe.x, foeX0, 'enemies remain paused throughout snowfall')
    assert.equal(foe.y, foeY0, 'enemies remain paused throughout snowfall')
    assert.ok(!s.aside || s.aside.id !== 'luna.once', 'Luna aside waits until snowfall finishes')

    // Finish the remaining > 1 s: snowfall clears, enemy resumes, and once clear of foes Luna's quiet aside speaks.
    for (let i = 0; i < 15; i++) step(s, inp(), 0.1)
    assert.equal(s.once, null, 'snowfall clears at 11 s')
    // Clear nearby foes (asides hold while any foe is within 7 tiles) and let Luna speak her quiet aside.
    for (const e of s.map.enemies) e.dead = true
    for (let i = 0; i < 40 && s.aside?.id !== 'luna.once'; i++) step(s, inp(), 0.1)
    assert.equal(s.aside?.id, 'luna.once', 'Luna speaks right after the snow finishes')
    assert.equal(s.aside?.line, 'NO TWO OF THEM WERE ALIKE.')

    // Walking O-N-C-E a second time never re-triggers (truly ONCE per save).
    const repeatEv = []
    for (const ch of 'ONCE') repeatEv.push(...stepGlyph(s, ...stoneAt(ch)))
    assert.equal(s.once, null)
    assert.ok(!repeatEv.some(e => e.type === 'once'))
  })

  it('clears snowfall on leaving wildwood and never saves s.once in SaveData', () => {
    const s = Z.createGame(Z.WORLD, { seed: 4, at: { map: 'wildwood', entry: 'grove' } })
    s.inv.sword = true
    s.flags['item:sword'] = true
    s.flags.riddle1 = true
    s.flags.riddle2 = true
    for (const ch of 'ONCE') stepGlyph(s, ...stoneAt(ch))
    assert.ok(s.once)
    const saved = Z.toSave(s)
    assert.ok(saved.flags.includes('riddle3'))
    assert.equal('once' in saved, false, 'runtime snowfall state is never serialized')
    Z.enterMap(Z.WORLD, s, 'overworld', 'wildwood', [])
    assert.equal(s.once, null, 'leaving wildwood clears s.once')
  })

  it('keeps render/once.ts off the / bundle (strictly lazy chunk)', () => {
    const res = esbuild.buildSync({
      stdin: { contents: `export { createRenderer } from './render/renderer'`, resolveDir: zelda, loader: 'ts' },
      bundle: true, splitting: true, format: 'esm', outdir: 'out', write: false, metafile: true, platform: 'browser', logLevel: 'error',
      external: ['vue', 'three'],
    })
    const entry = Object.values(res.metafile.outputs).find(o => o.entryPoint)
    const onEntry = Object.keys(entry.inputs)
    assert.ok(!onEntry.some(p => p.endsWith('render/once.ts')), 'render/once.ts must not land in the main renderer entry chunk')
    const allInputs = Object.values(res.metafile.outputs).flatMap(o => Object.keys(o.inputs))
    assert.ok(allInputs.some(p => p.endsWith('render/once.ts')), 'render/once.ts must be emitted as a lazy split chunk')
  })
})

describe('S9 — IS IT ON? (Dictaphone Voice Messages)', () => {
  it('records and delivers all 5 voice messages cleanly, clearing hold and setting msg.done:<id>', () => {
    const cases = [
      { id: 'soldier', fromMap: 'understory', from: 'bert', toMap: 'paperwood', to: 'papersoldier', flags: ['under.bert', 'item:cassette'] },
      { id: 'boots', fromMap: 'mossa', from: 'mossa', toMap: 'bindery', to: 'folio', flags: ['item:trackBoots', 'got:mossa:waffle', 'got:mossa:heartPiece'] },
      { id: 'cerebro', fromMap: 'overworld', from: 'q.act.busker', toMap: 'radio', to: 'dusty', flags: ['got:dusty:heartPiece'] },
      { id: 'waffle', fromMap: 'overworld', from: 'keeper', toMap: 'mossa', to: 'mossa', flags: ['got:mossa:waffle', 'got:mossa:heartPiece'] },
      { id: 'bridge', fromMap: 'wildwood', from: 'troll', toMap: 'paperwood', to: 'bridge', flags: ['bridge.down', 'item:cassette'] },
    ]
    assert.equal(X.MESSAGES.length, cases.length, 'every authored message in MESSAGES is exercised')

    for (const tc of cases) {
      const { s } = besideNpc(tc.fromMap, tc.from, { flags: tc.flags })
      // Record on B near sender.
      const recEv = step(s, inp({ bPress: true }))
      assert.equal(s.mode, 'dialog', `${tc.id}: opens recording dialog`)
      assert.equal(s.flags[`msg.hold:${tc.id}`], true, `${tc.id}: sets msg.hold:${tc.id}`)
      assert.equal(X.heldMessage(s)?.id, tc.id)
      assert.ok(recEv.some(e => e.type === 'sound' && e.name === 'record'), `${tc.id}: plays record click`)
      closeDialog(s)

      // Save round-trip preserves carried tape.
      const raw = JSON.parse(JSON.stringify(Z.toSave(s)))
      const parsed = Z.parseSave(raw)
      assert.ok(parsed?.flags.includes(`msg.hold:${tc.id}`), `${tc.id}: msg.hold survives save round-trip`)

      // Walk to recipient map and deliver on B.
      const toInfo = Z.mapInfo(Z.WORLD, tc.toMap)
      Z.enterMap(Z.WORLD, s, tc.toMap, Object.keys(toInfo.entries)[0], [])
      const dest = s.map.npcs.find(n => n.id === tc.to)
      assert.ok(dest, `${tc.id}: recipient ${tc.to} present on ${tc.toMap}`)
      s.hero.x = dest.x
      s.hero.y = dest.y + 1.0
      s.hero.dir = 'up'
      s.hero.auto = null
      delete s.hush
      for (const e of s.map.enemies) e.dead = true
      assert.equal(X.nearRecipient(s), true, `${tc.id}: nearRecipient lights fast LED pulse`)

      const playEv = step(s, inp({ bPress: true }))
      assert.equal(s.mode, 'dialog', `${tc.id}: opens playback dialog`)
      assert.ok(!s.flags[`msg.hold:${tc.id}`], `${tc.id}: clears msg.hold on delivery`)
      assert.equal(s.flags[`msg.done:${tc.id}`], true, `${tc.id}: sets msg.done on delivery`)
      assert.equal(X.heldMessage(s), null)
      assert.ok(playEv.some(e => e.type === 'sound' && e.name === 'record'))
      closeDialog(s)
    }
  })

  it('prevents re-record loops beside Bert, respects combat guard, and preserves tape on normal Echo drops', () => {
    const { s } = besideNpc('understory', 'bert', { flags: ['under.bert', 'item:cassette'] })
    // First B records Bert's relief order.
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.hold:soldier'], true)
    assert.equal(s.echo, null)
    closeDialog(s)

    // Second B right beside Bert drops a normal Echo WITHOUT re-recording or clearing msg.hold:soldier!
    step(s, inp({ bPress: true }))
    assert.equal(s.mode, 'play', 'second B beside Bert does not loop recording')
    assert.ok(s.echo, 'second B drops a normal Echo')
    assert.equal(s.flags['msg.hold:soldier'], true, 'carried message survives normal Echo drops')

    // Combat guard: with an active enemy within 5.5 tiles on wildwood beside Troll, B drops a combat Echo instead of recording.
    const { s: sw, npc: troll } = besideNpc('wildwood', 'troll', { flags: ['bridge.down'] })
    const foe = sw.map.enemies[0]
    assert.ok(foe)
    foe.dead = false
    foe.away = false
    foe.x = troll.x + 2.0
    foe.y = troll.y + 1.0
    step(sw, inp({ bPress: true }))
    assert.equal(sw.mode, 'play', 'combat guard suppresses recording when an active foe is near')
    assert.ok(!sw.flags['msg.hold:bridge'])
    assert.ok(sw.echo, 'combat guard places combat Echo instead')
  })

  it('prioritizes delivery over recording on Mossa (recipient of waffle + sender of boots) and supports overwriting cleanly', () => {
    // Record Keeper's waffle message first.
    const { s } = besideNpc('overworld', 'keeper', { flags: ['item:trackBoots', 'got:mossa:waffle', 'got:mossa:heartPiece'] })
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.hold:waffle'], true)
    closeDialog(s)

    // Overwrite by recording Bo's song — old msg.hold:waffle clears, msg.done:waffle stays false so Keeper can still be re-recorded!
    const bo = s.map.npcs.find(n => n.id === 'q.act.busker')
    s.flags['got:dusty:heartPiece'] = true
    s.hero.x = bo.x
    s.hero.y = bo.y + 1.0
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.hold:cerebro'], true)
    assert.ok(!s.flags['msg.hold:waffle'])
    assert.ok(!s.flags['msg.done:waffle'])
    closeDialog(s)

    // Re-record Keeper's waffle message, then enter Mossa's house where Mossa is BOTH recipient of waffle and sender of boots.
    const keeper = s.map.npcs.find(n => n.id === 'keeper')
    s.hero.x = keeper.x
    s.hero.y = keeper.y + 1.0
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.hold:waffle'], true)
    closeDialog(s)

    Z.enterMap(Z.WORLD, s, 'mossa', 'door', [])
    const mossa = s.map.npcs.find(n => n.id === 'mossa')
    s.hero.x = mossa.x
    s.hero.y = mossa.y + 1.0
    s.hero.auto = null
    delete s.hush

    // First B near Mossa MUST deliver waffle (Priority 1), NOT overwrite with boots!
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.done:waffle'], true)
    assert.ok(!s.flags['msg.hold:waffle'])
    assert.ok(!s.flags['msg.hold:boots'])
    closeDialog(s)

    // Second B near Mossa now records boots (Priority 2)!
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.hold:boots'], true)
    closeDialog(s)
  })

  it('supports dusk/lake NPC variants (keeper.lake -> mossa.dusk) and protects gifts/one-off lines on A-talk', () => {
    // Dusk (hour 10): Keeper stands by the lake as keeper.lake.
    const { s } = besideNpc('overworld', 'keeper.lake', { flags: ['item:artHop'], day: 10 })
    step(s, inp({ bPress: true }))
    assert.equal(s.flags['msg.hold:waffle'], true, 'keeper.lake records waffle message')
    closeDialog(s)

    // Enter Mossa's cottage when her waffle gift is NOT yet paid: pressing A MUST give the waffle, NOT mask it with tape delivery!
    const { s: sm } = besideNpc('mossa', 'mossa', { flags: ['msg.hold:waffle'] })
    step(sm, inp({ aPress: true }))
    assert.equal(sm.mode, 'dialog')
    assert.equal(sm.dialog.after?.give, 'waffle', 'A-talk delivers quest gift first, never masked by held tape')
    assert.equal(sm.flags['msg.hold:waffle'], true, 'held tape remains loaded while gift plays')
    closeDialog(sm, 'get')
    // Dismiss itemGet for waffle and let talkRest expire.
    for (let i = 0; i < 120 && sm.mode !== 'play'; i++) step(sm, inp({ aPress: i % 2 === 0 }), 0.1)
    for (let i = 0; i < 10; i++) step(sm, inp(), 0.1)

    // With all gifts & one-off lines settled, A-talk delivers waffle seamlessly!
    sm.flags['got:mossa:heartPiece'] = true
    step(sm, inp({ aPress: true }))
    assert.equal(sm.mode, 'dialog')
    assert.equal(sm.flags['msg.done:waffle'], true, 'A-talk delivers carried message once no gift/one-off branch waits')
    assert.ok(!sm.flags['msg.hold:waffle'])
    closeDialog(sm)

    // Dusk practice outside Mossa's house (`mossa.dusk` on wildwood at hour 10): B delivers waffle cleanly!
    const { s: sd } = besideNpc('wildwood', 'mossa.dusk', {
      flags: ['item:prism', 'pw.done', 'pw.home', 'pw.alma.met', 'got:mossa:waffle', 'got:mossa:heartPiece', 'msg.hold:waffle'],
      day: 10,
      entry: 'mossa',
    })
    step(sd, inp({ bPress: true }))
    assert.equal(sd.flags['msg.done:waffle'], true, 'mossa.dusk receives waffle message outdoors at dusk')
    assert.ok(!sd.flags['msg.hold:waffle'])
  })

  it('draws the glowing red REC LED dot on the Dictaphone HUD box when carrying a voice message', () => {
    const prevDoc = globalThis.document
    globalThis.document = {
      createElement: () => ({
        width: 16, height: 16,
        getContext: () => ({ fillStyle: '', fillRect() {}, clearRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(16 * 16 * 4) }) }),
      }),
    }
    try {
      const fills = []
      const g = {
        fillStyle: '', globalAlpha: 1,
        fillRect(x, y, w, h) { fills.push({ x, y, w, h, color: this.fillStyle }) },
        drawImage() {},
      }
      const { s } = besideNpc('overworld', 'keeper', { flags: ['msg.hold:waffle'] })

      // 1. With Dictaphone equipped + held tape (steady reducedMotion): draws crisp 3x3 #ff2a55 LED + glint.
      X.drawHud(g, s, 240, 0, false, undefined, Z.WORLD, true)
      assert.ok(fills.some(f => f.color === '#ff2a55' && f.w === 3 && f.h === 3), 'draws 3x3 red REC LED when echo holds a message')
      assert.ok(fills.some(f => f.color === '#ff9ab0' && f.w === 1 && f.h === 1), 'draws LED specular highlight')

      // 2. Near matching recipient: highlight brightens to #fff0f4.
      fills.length = 0
      const { s: sm } = besideNpc('mossa', 'mossa', { flags: ['msg.hold:waffle'] })
      X.drawHud(g, sm, 240, 0, false, undefined, Z.WORLD, true)
      assert.ok(fills.some(f => f.color === '#fff0f4' && f.w === 1 && f.h === 1), 'brightens LED glint near recipient')

      // 3. When carrying no tape (or another item equipped): no red REC LED.
      fills.length = 0
      delete s.flags['msg.hold:waffle']
      X.drawHud(g, s, 240, 0, false, undefined, Z.WORLD, true)
      assert.ok(!fills.some(f => f.color === '#ff2a55' || f.color === '#9c1b3a'), 'no REC LED when tape is empty')
    } finally {
      globalThis.document = prevDoc
    }
  })
})
