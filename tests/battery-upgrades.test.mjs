// Night of the Dead Battery — upgrades: 3-tier diegetic hints & portrait
// pulse, item combinations, natural USE-on-NPC ergonomics, all 8 secret
// gags (deeds) & ending callbacks, hotspot peek, touch slop, walk ripples,
// and an exhaustive sweep of every custom useWith/giveWith/combine line.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hs, item, hero, settle, doing } from './battery-helpers.mjs'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'battery')

let B
before(async () => {
  const out = esbuild.buildSync({
    stdin: {
      contents: [
        `export * from './engine/index'`,
        `export * from './types'`,
        `export { CONTENT } from './content/index'`,
        `export { F } from './content/flags'`,
        `export { SFX, MUSIC } from './content/sfx'`,
        `export { DEEDS, DEED_COUNT, earnedDeeds, deedCount, endingRank } from './content/deeds'`,
        `export { glyphRows, wrapText } from '../base/pixel/font'`,
      ].join('; '),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
  })
  B = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
})

function makeGame(room = 'foyer', who = 'kjell', { x, y, flags = {}, inv = [] } = {}) {
  const g = new B.Game(B.CONTENT)
  g.resize(320, 200)
  g.s.hero = who
  const r = B.CONTENT.rooms[room]
  const [nx, ny] = B.nearestWalkable(B.walkMap(r), x ?? r.w / 2, y ?? 124)
  Object.assign(g.s.actors[who], { room, x: nx, y: ny, face: 'down', pose: '' })
  Object.assign(g.s.flags, flags)
  for (const it of inv) g.ctx().give(it, who)
  g.resume()
  g.drain()
  return g
}

function checkFont(lines) {
  const q = B.glyphRows('?').join('')
  for (const l of lines) {
    const text = l.includes(': ') ? l.slice(l.indexOf(': ') + 2) : l
    for (const ch of text.toUpperCase()) {
      assert.ok(ch === '?' || B.glyphRows(ch).join('') !== q, `unsupported glyph "${ch}" in: ${text}`)
    }
    assert.ok(B.wrapText(text.toUpperCase(), 210).length <= 4, `too many wrapped lines: ${text}`)
  }
}

describe('3-tier diegetic hints & portrait nudge', () => {
  it('progresses cleanly across all three tiers (nudge -> focused clue -> exact step)', () => {
    const g = makeGame('foyer', 'kjell')
    const t1 = doing(g, 'talk', hero('dag'))
    const t2 = doing(g, 'talk', hero('dag'))
    const t3 = doing(g, 'talk', hero('dag'))
    assert.notDeepEqual(t1.slice(1), t2.slice(1), 'tier 2 differs from tier 1')
    assert.notDeepEqual(t2.slice(1), t3.slice(1), 'tier 3 differs from tier 2')
    assert.ok(t2.some(l => /drawer/i.test(l)), 'tier 2 names the drawer')
    assert.ok(t3.some(l => /OPEN/i.test(l) && /PICK UP/i.test(l)), 'tier 3 gives concrete verbs')
    checkFont([...t1, ...t2, ...t3])
  })

  it('pulses hintFriend() only when stuck (time or fail streak), clears on hint/solve, and H calls them', () => {
    const g = makeGame('foyer', 'kjell')
    assert.equal(g.hintFriend(), null, 'quiet right after start')

    // Four consecutive dead-end actions trigger the gentle portrait nudge.
    for (let i = 0; i < 4; i++) doing(g, 'push', hs('lamp'))
    const friend = g.hintFriend()
    assert.ok(friend === 'dag' || friend === 'espen', 'a friend offers a hint: ' + friend)

    // Hovering that friend with TALK TO advertises the idea on the sentence line.
    g.verb = 'talk'
    g.hover = { kind: 'hero', id: friend }
    assert.match(g.sentence(), /\(has an idea!\)$/)

    // Pressing H calls the friend and clears the fail streak.
    g.verb = null
    g.key('h')
    const said = settle(g)
    assert.ok(said.length >= 2)
    assert.equal(g.hintFriend(), null, 'asking resets the fail-streak nudge')

    // Idle time without a solve (>= 65 s) also wakes the diegetic portrait pulse.
    g.s.time += 70
    assert.ok(g.hintFriend() !== null, 'pulses after 65 s without progress')
  })
})

describe('inventory combinations & natural NPC USE ergonomics', () => {
  it('answers creative item-on-item combinations with bespoke comedy', () => {
    const g = makeGame('foyer', 'kjell', {
      inv: ['manual', 'keys', 'matches', 'oil', 'sardines', 'umbrella', 'monocle', 'letters', 'jam', 'cat', 'gloves', 'poker', 'clockkey'],
    })
    const pairs = [
      ['matches', 'manual', /manual/i],
      ['oil', 'jam', /slippery|oil/i],
      ['poker', 'sardines', /steel|tin/i],
      ['gloves', 'poker', /electrician|insulated/i],
      ['monocle', 'letters', /beard|eye/i],
      ['cat', 'sardines', /monocle|grade/i],
      ['keys', 'sardines', /Volvo|opener/i],
    ]
    for (const [a, b, re] of pairs) {
      const said = doing(g, 'use', item(a), item(b))
      assert.ok(said.some(l => re.test(l)), `${a}+${b}: ${said.join(' | ')}`)
      checkFont(said)
    }

    // Hero-specific reaction on matches + manual for Dag vs Kjell.
    const d = makeGame('boiler', 'dag', { inv: ['matches', 'manual'] })
    const dagLine = doing(d, 'use', item('matches'), item('manual'))
    assert.ok(dagLine.some(l => /furnace/i.test(l)), dagLine.join(' | '))
  })

  it('lets USE <item> WITH <npc> fall back to GIVE so feeding Gustav or gifting NPCs works naturally', () => {
    const g = makeGame('conservatory', 'kjell', { inv: ['sandwich'] })
    const said = doing(g, 'use', item('sandwich'), hs('gustav'))
    assert.ok(g.s.flags[B.F.gustavFed], 'USE sandwich WITH gustav fed Gustav')
    assert.ok(!g.s.inv.kjell.includes('sandwich'))
    assert.ok(said.some(l => /burped/i.test(l)))

    const p = makeGame('parlour', 'kjell', { inv: ['monocle'] })
    const hedvigLine = doing(p, 'use', item('monocle'), hs('hedvig'))
    assert.ok(hedvigLine.some(l => /Ottilie's monocle/i.test(l)))

    const b = makeGame('boiler', 'dag', { inv: ['sardines'] })
    const bonesLine = doing(b, 'use', item('sardines'), hs('bones'))
    assert.ok(bonesLine.some(l => /dark magic/i.test(l)))
  })
})

describe('secret gags (deeds), toasts & ending flourishes', () => {
  it('unlocks the 3-ring boiler mouse-hole gag and shows a deed toast', () => {
    const g = makeGame('boiler', 'dag')
    doing(g, 'use', hs('mousehole'))
    assert.ok(!g.s.flags[B.F.mouseMet])
    doing(g, 'use', hs('mousehole'))
    assert.ok(!g.s.flags[B.F.mouseMet])
    const third = doing(g, 'use', hs('mousehole'))
    assert.ok(g.s.flags[B.F.mouseMet])
    assert.ok(third.some(l => /out of carrots/i.test(l)))
    assert.ok(g.toast && /no carrots here/i.test(g.toast.title), 'toast displayed: ' + JSON.stringify(g.toast))
    checkFont(third)
  })

  it('unlocks Bones toppled, Foxtrot + Piano duet, Sardine World Tour, and 5-scan EMF Sweep', () => {
    // 1. Bones toppled
    const b = makeGame('boiler', 'dag')
    doing(b, 'push', hs('bones'))
    assert.ok(b.s.flags[B.F.bonesToppled])

    // 2. Foxtrot + Piano duet
    const p = makeGame('parlour', 'kjell')
    doing(p, 'use', hs('gramophone'))
    assert.ok(p.s.flags[B.F.foxtrot])
    const duet = doing(p, 'use', hs('piano'))
    assert.ok(p.s.flags[B.F.pianoDuet])
    assert.ok(duet.some(l => /duet/i.test(l)))

    // 3. Sardine World Tour (Kjell -> Dag -> Espen)
    const s = makeGame('kitchen', 'kjell', { inv: ['sardines'] })
    doing(s, 'give', item('sardines'), hero('dag'))
    assert.ok(!s.s.flags[B.F.sardineTour], 'needs all three floors')
    s.switchHero('dag')
    const arrive = doing(s, 'give', item('sardines'), hero('espen'))
    assert.ok(s.s.flags[B.F.sardineTour], 'unlocked after visiting all three heroes')
    assert.ok(arrive.some(l => /All three of us/i.test(l)))
    checkFont(arrive)

    // 4. EMF 5-scan sweep
    const e = makeGame('storeroom', 'espen', { inv: ['emf'] })
    for (const target of ['portrait', 'window', 'horse', 'mannequin']) {
      doing(e, 'use', item('emf'), hs(target))
      assert.ok(!e.s.flags[B.F.emfSweep])
    }
    const fifth = doing(e, 'use', item('emf'), hs('radio'))
    assert.ok(e.s.flags[B.F.emfSweep], 'unlocked on 5th unique scan')
    assert.ok(fifth.some(l => /two-parter/i.test(l)))
    checkFont(fifth)
  })

  it('ranks deeds cleanly and weaves earned secret gags into the finale callbacks', () => {
    assert.equal(B.endingRank(0), 'QUIZ NIGHT SURVIVOR')
    assert.equal(B.endingRank(3), 'BUNNY-SUIT DETECTIVE')
    assert.equal(B.endingRank(6), 'PODCAST LEGEND')
    assert.equal(B.endingRank(B.DEED_COUNT), 'GRAND MASTER OF VOLTVIK')

    const g = makeGame('foyer', 'kjell', {
      x: 106, y: 110, inv: ['clockkey'],
      flags: {
        [B.F.rodUp]: true, [B.F.junctionBridged]: true, [B.F.leverArmed]: true, [B.F.catInBooth]: true,
        [B.F.clockKeyTaken]: true,
        [B.F.earsFlop]: true, 'storeroom.interviewed': true, 'lab.doodle': true,
        [B.F.bonesToppled]: true, [B.F.mouseMet]: true, [B.F.foxtrot]: true,
        [B.F.sardineTour]: true, [B.F.emfSweep]: true,
      },
    })
    assert.equal(B.deedCount(g.s), B.DEED_COUNT)
    Object.assign(g.s.actors.cat, { room: 'lab', x: 297, y: 118, pose: 'booth' })
    const said = []
    g.act('use', item('clockkey'), hs('clock'))
    for (let i = 0; i < 60 * 900 && !g.ended; i++) {
      g.update(1 / 60)
      for (const ev of g.drain()) if (ev.t === 'speak') said.push(`${ev.who}: ${ev.text}`)
    }
    assert.ok(g.ended)
    assert.ok(said.some(l => /blackboard/i.test(l)), 'Professor praises Dag\'s blackboard sandwich')
    assert.ok(said.some(l => /sardine tin/i.test(l)), 'Kjell laments the sealed sardines')
    assert.ok(said.some(l => /ribs/i.test(l)), 'Dag apologizes for Mr Bones\' ribs')
    assert.ok(said.some(l => /lent his to my radio/i.test(l)), 'Professor remarks on Espen\'s radio ears')
    checkFont(said)
  })
})

describe('desktop & mobile ergonomics: hotspot peek, touch slop & walk ripple', () => {
  it('supports Tab / flashPeek hotspot highlighting and decays cleanly', () => {
    const g = makeGame('kitchen', 'kjell')
    assert.equal(g.peeking, false)
    g.peek(true)
    assert.equal(g.peeking, true)
    g.peek(false)
    assert.equal(g.peeking, false)
    g.key('Tab')
    assert.equal(g.peeking, true)
    for (let i = 0; i < 60 * 3; i++) g.update(1 / 60)
    assert.equal(g.peeking, false, 'peek timer expired cleanly')
  })

  it('keeps exact hotspotAt untouched while slop catches near-misses on tiny mobile pickups', () => {
    const g = makeGame('kitchen', 'kjell', { flags: { 'kitchen.drawerOpen': true } })
    // Matches rect is [119, 81, 10, 7] (x 119..128, y 81..87), drawer is [108, 81, 34, 14].
    // Just above matches at (123, 78): outside both exact rects, within 5-px touch slop of matches!
    assert.equal(g.hotspotAt(123, 78), null, 'exact hit misses')
    assert.equal(g.hotspotAt(123, 78, 5)?.id, 'matches', 'touch slop catches tiny matchbox')
  })

  it('records and decays a floor walkMark ripple on open-floor click', () => {
    const g = makeGame('foyer', 'kjell', { x: 180, y: 128 })
    g.pointerDown(120, 128, 0)
    assert.ok(g.walkMark && g.walkMark.room === 'foyer')
    for (let i = 0; i < 35; i++) g.update(1 / 60)
    assert.equal(g.walkMark, null, 'walkMark fades after 0.45 s')
  })
})

describe('custom response sweep', () => {
  it('every item combine and room custom useWith/giveWith line uses only valid font glyphs and fits on screen', () => {
    const lines = []
    const errors = []
    const origErr = console.error
    console.error = (...a) => errors.push(a.join(' '))
    try {
      // Sweep every item combine
      for (const [idA, defA] of Object.entries(B.CONTENT.items)) {
        for (const idB of Object.keys(defA.combine ?? {})) {
          const g = makeGame('foyer', 'kjell', { inv: [idA, idB] })
          lines.push(...doing(g, 'use', item(idA), item(idB)))
        }
      }
      // Sweep custom room useWith/giveWith entries
      const floorHero = { ground: 'kjell', cellar: 'dag', attic: 'espen', outside: 'kjell' }
      for (const r of Object.values(B.CONTENT.rooms)) {
        const who = floorHero[r.floor]
        for (const h of r.hotspots) {
          for (const [verb, table] of [['use', h.useWith], ['give', h.giveWith]]) {
            for (const it of Object.keys(table ?? {})) {
              // Skip midnight finale (tested above) and puzzles that trigger choices
              if (r.id === 'foyer' && h.id === 'clock' && it === 'clockkey') continue
              const g = makeGame(r.id, who, { inv: [it] })
              if (h.when && !h.when(g.s)) continue
              lines.push(...doing(g, verb, item(it), hs(h.id)))
            }
          }
        }
      }
    } finally {
      console.error = origErr
    }
    assert.deepEqual(errors, [], 'no script errors')
    assert.ok(lines.length >= 100, `tested ${lines.length} custom lines`)
    checkFont(lines)
  })
})
