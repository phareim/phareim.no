// Night of the Dead Battery — Round 1 & Round 2 upgrades:
// 3-tier diegetic hints & portrait pulse, item combinations, natural NPC USE
// ergonomics, all 12 secret gags (deeds) & Director's Joke Box metadata,
// 25+ cross-floor friend banter / jealous gossip / intercom conference calls /
// dumbwaiter reaction chains & ping-pong backlash, tailored finale postcards &
// character curtain call, hotspot peek, touch slop, walk ripples, and an
// exhaustive pixel-font glyph + wrap sweep of ALL custom & Round 2 lines.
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
        `export { SOLVE_COUNT, solvedCount } from './progress'`,
        `export { DEEDS, DEED_COUNT, earnedDeeds, deedCount, endingRank, endingPostcard } from './content/deeds'`,
        `export { SWITCH_GOSSIP, JEALOUS_ITEM_LINES, ROOM_LOOK_LINES, INTERCOM_CALLS, DUMBWAITER_CHAINS, contextualOpener } from './content/banter'`,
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

const STORY_GLYPH_RE = /^[A-Z0-9 .,!?'":;\-+/()%&*#=<>_ÆØÅÉ…’—]*$/

function checkFont(lines, { maxWrap = 4, maxLen = 110, strictRegex = true } = {}) {
  const q = B.glyphRows('?').join('')
  for (const l of lines) {
    const text = l.includes(': ') && /^(kjell|dag|espen|bones|hedvig|gustav|cat|bat|professor|narrator): /.test(l)
      ? l.slice(l.indexOf(': ') + 2)
      : l
    for (const ch of text.toUpperCase()) {
      assert.ok(ch === '?' || B.glyphRows(ch).join('') !== q, `unsupported glyph "${ch}" in: ${text}`)
    }
    if (strictRegex) {
      assert.match(text.toUpperCase(), STORY_GLYPH_RE, `odd glyph in: ${text}`)
    }
    assert.ok(text.length <= maxLen, `line too long (${text.length} > ${maxLen}): ${text}`)
    assert.ok(B.wrapText(text.toUpperCase(), 210).length <= maxWrap, `too many wrapped lines: ${text}`)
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

    for (let i = 0; i < 4; i++) doing(g, 'push', hs('lamp'))
    const friend = g.hintFriend()
    assert.ok(friend === 'dag' || friend === 'espen', 'a friend offers a hint: ' + friend)

    g.verb = 'talk'
    g.hover = { kind: 'hero', id: friend }
    assert.match(g.sentence(), /\(has an idea!\)$/)

    g.verb = null
    g.key('h')
    const said = settle(g)
    assert.ok(said.length >= 2)
    assert.equal(g.hintFriend(), null, 'asking resets the fail-streak nudge')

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

describe('cross-floor friend banter, jealousy & dumbwaiter shenanigans (25+ exchanges)', () => {
  it('fires soft, interruptible room-specific gossip on hero switch once per room/milestone', () => {
    const g = makeGame('foyer', 'kjell')
    Object.assign(g.s.actors.espen, { room: 'study', x: 120, y: 120 })
    g.switchHero('espen')
    assert.equal(g.busy, false, 'switch banter is soft so clicks are never blocked')
    const said = settle(g)
    assert.ok(said.length >= 2, 'multi-hero check-in played: ' + said.join(' | '))
    assert.ok(said.some(l => /vampire bat/i.test(l)), said.join(' | '))
    checkFont(said)

    // Switching back and forth does not repeat the same one-shot gossip.
    g.switchHero('kjell')
    settle(g)
    g.switchHero('espen')
    const repeat = settle(g)
    assert.equal(repeat.length, 0, 'one-shot banter does not nag')

    // Interruptible: stepping into soft banter populates g.speech while keeping
    // g.busy === false (so saves still run!), and clicking open floor or
    // switching hero clears g.speech immediately with no frozen bubble left behind.
    const g2 = makeGame('foyer', 'kjell')
    g2.switchHero('dag')
    g2.update(1 / 60)
    assert.equal(g2.busy, false, 'soft banter keeps g.busy false so saves are not dropped')
    assert.equal(g2.choice, null)
    assert.ok(g2.speech !== null, 'switchBanter put speech on screen')
    g2.pointerDown(120, 128, 0)
    assert.equal(g2.speech, null, 'clicking open floor clears interrupted soft banter speech')
    settle(g2)

    // Switching hero while banter speech is active clears it cleanly too.
    const g3 = makeGame('foyer', 'kjell')
    Object.assign(g3.s.actors.espen, { room: 'study', x: 120, y: 120 })
    g3.switchHero('espen')
    g3.update(1 / 60)
    assert.ok(g3.speech !== null)
    g3.switchHero('kjell')
    assert.equal(g3.speech, null, 'switching hero clears prior soft banter speech')

    // Acting on a hotspot right after switch also overrides soft banter cleanly.
    const g4 = makeGame('foyer', 'kjell')
    g4.switchHero('dag')
    g4.update(1 / 60)
    assert.ok(g4.speech !== null)
    const look = doing(g4, 'look', hs('barrel'))
    assert.ok(look.some(l => /herring/i.test(l)), 'player click immediately overrides soft banter')
    assert.equal(g4.speech, null)
  })

  it('delivers jealous inventory & room remarks on portrait LOOK AT and contextual TALK TO openers', () => {
    const g = makeGame('foyer', 'kjell', { inv: ['cat'] })
    g.s.hero = 'espen'
    Object.assign(g.s.actors.espen, { room: 'storeroom', x: 150, y: 124 })
    const jealous = doing(g, 'look', hero('kjell'))
    assert.equal(jealous.length, 1)
    assert.match(jealous[0], /professor-cat/i)
    checkFont(jealous)

    // Contextual opener when the 3rd friend holds the monocled cat.
    const call = doing(g, 'talk', hero('dag'))
    assert.ok(call[0].includes('haunted cat'), 'opener notices 3rd friend holding cat: ' + call[0])
    checkFont(call)

    // Dag gets jealous when Kjell holds his sandwich.
    const d = makeGame('pantry', 'dag')
    d.ctx().give('sandwich', 'kjell')
    const dLook = doing(d, 'look', hero('kjell'))
    assert.match(dLook[0], /MY sandwich/i)
    checkFont(dLook)
  })

  it('plays rotating 3-way intercom conference calls on dumbwaiter hatches', () => {
    const g = makeGame('pantry', 'dag', { flags: { [B.F.earsFlop]: true, [B.F.furnaceLit]: true } })
    // First call is Dag's classic pantry intro; 2nd & 3rd fire milestone 3-way conference calls.
    doing(g, 'talk', hs('hatch'))
    const c1 = doing(g, 'talk', hs('hatch'))
    const c2 = doing(g, 'talk', hs('hatch'))
    assert.ok(c1.length >= 3, '3-way conference call #1: ' + c1.join(' | '))
    assert.ok(c2.length >= 3, '3-way conference call #2: ' + c2.join(' | '))
    assert.notDeepEqual(c1, c2)
    checkFont([...c1, ...c2])
  })

  it('plays multi-voice dumbwaiter reaction chains, closed-jam roasts, and ping-pong backlash', () => {
    // 1. Multi-voice send with eavesdropper (manual Kjell -> Dag, Espen eavesdrops!)
    const g = makeGame('kitchen', 'kjell', { inv: ['manual'] })
    const mSend = doing(g, 'give', item('manual'), hero('dag'))
    assert.ok(mSend.some(l => l.startsWith('espen:')), 'Espen eavesdrops on manual send: ' + mSend.join(' | '))
    assert.ok(mSend.some(l => /SHAFT, ESPEN/i.test(l)))
    checkFont(mSend)

    // 2. Closed jam sent upstairs gets roasted by Espen!
    const j = makeGame('pantry', 'dag', { inv: ['jam'] })
    const jSend = doing(j, 'give', item('jam'), hero('espen'))
    assert.ok(jSend.some(l => /CLOSED jar/i.test(l)), jSend.join(' | '))
    checkFont(jSend)

    // 3. Ping-pong backlash when bouncing an item back and forth!
    const p = makeGame('kitchen', 'kjell', { inv: ['oil'] })
    doing(p, 'give', item('oil'), hero('dag'))
    p.s.hero = 'dag'
    doing(p, 'give', item('oil'), hero('kjell'))
    p.s.hero = 'kjell'
    const pong2 = doing(p, 'give', item('oil'), hero('dag'))
    assert.ok(pong2.some(l => /squash/i.test(l)), '2nd bounce calls out squash: ' + pong2.join(' | '))
    p.s.hero = 'dag'
    const pong3 = doing(p, 'give', item('oil'), hero('kjell'))
    assert.ok(pong3.some(l => l.startsWith('espen:') && /rope is smoking/i.test(l)), '3rd bounce wakes 3rd friend: ' + pong3.join(' | '))
    checkFont([...pong2, ...pong3])
  })

  it('ships far more than 25 distinct cross-floor banter exchanges', () => {
    const switchCount = B.SWITCH_GOSSIP.length
    const intercomCount = B.INTERCOM_CALLS.length
    const chainCount = Object.values(B.DUMBWAITER_CHAINS).reduce((n, m) => n + Object.keys(m).length, 0)
    let jealousCount = 0
    for (const m of Object.values(B.JEALOUS_ITEM_LINES)) {
      for (const inner of Object.values(m)) jealousCount += Object.keys(inner).length
    }
    const total = switchCount + intercomCount + chainCount + jealousCount
    assert.ok(total >= 80, `expected rich banter catalog (>= 80), got ${total}`)
  })
})

describe('all 12 secret gags (deeds), toasts, Joke Box metadata & ending flourishes', () => {
  it('defines 12 unique secret deeds with icons, cryptic clues, blurbs and curtain calls (SOLVE_COUNT stays 22)', () => {
    assert.equal(B.SOLVE_COUNT, 22)
    assert.equal(B.DEED_COUNT, 12)
    assert.equal(B.DEEDS.length, 12)
    const ids = new Set()
    const flags = new Set()
    for (const d of B.DEEDS) {
      assert.ok(!ids.has(d.id), 'unique deed id: ' + d.id)
      assert.ok(!flags.has(d.flag), 'unique deed flag: ' + d.flag)
      ids.add(d.id); flags.add(d.flag)
      assert.ok(d.icon && d.hint.length > 8 && d.blurb.length > 8 && d.curtain.text.length > 8)
    }
  })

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
    const b = makeGame('boiler', 'dag')
    doing(b, 'push', hs('bones'))
    assert.ok(b.s.flags[B.F.bonesToppled])

    const p = makeGame('parlour', 'kjell')
    doing(p, 'use', hs('gramophone'))
    assert.ok(p.s.flags[B.F.foxtrot])
    const duet = doing(p, 'use', hs('piano'))
    assert.ok(p.s.flags[B.F.pianoDuet])
    assert.ok(duet.some(l => /duet/i.test(l)))

    const s = makeGame('kitchen', 'kjell', { inv: ['sardines'] })
    doing(s, 'give', item('sardines'), hero('dag'))
    assert.ok(!s.s.flags[B.F.sardineTour], 'needs all three floors')
    s.switchHero('dag')
    const arrive = doing(s, 'give', item('sardines'), hero('espen'))
    assert.ok(s.s.flags[B.F.sardineTour], 'unlocked after visiting all three heroes')
    assert.ok(arrive.some(l => /All three of us/i.test(l)))
    checkFont(arrive)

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

  it('unlocks Round 2 Deed #9: Wrong Voltage (charging snacks on Lightning Machine, zero softlock!)', () => {
    const g = makeGame('lab', 'dag', { inv: ['sandwich', 'sardines', 'jam'] })
    const said = doing(g, 'use', item('sandwich'), hs('machine'))
    assert.ok(g.s.flags[B.F.wrongCharge], 'Wrong Voltage unlocked')
    assert.ok(g.s.inv.dag.includes('sandwich'), 'sandwich NOT consumed (zero softlock!)')
    assert.equal(B.solvedCount(g.s), 0, 'never alters SOLVE_COUNT')
    assert.ok(said.some(l => /pickle glowed/i.test(l)), said.join(' | '))
    assert.ok(g.toast && /wrong voltage/i.test(g.toast.title))

    // Sardines and jam also trigger bespoke sparks without losing items.
    const s2 = doing(g, 'use', item('sardines'), hs('machine'))
    const s3 = doing(g, 'use', item('jam'), hs('machine'))
    assert.ok(g.s.inv.dag.includes('sardines') && g.s.inv.dag.includes('jam'))
    checkFont([...said, ...s2, ...s3])
  })

  it('unlocks Round 2 Deed #10: Ribcage Rhythm (serenading Mr Bones or drumming boiler pipes)', () => {
    // Path A: vocal serenade via Mr Bones dialogue
    const g = makeGame('boiler', 'dag', {
      flags: { 'bones.asked.cold': true, 'bones.asked.who': true, 'bones.asked.prof': true, 'bones.asked.lab': true, 'bones.asked.house': true, 'bones.asked.food': true, 'bones.asked.suit': true, [B.F.foxtrot]: true },
    })
    const song = doing(g, 'talk', hs('bones'), undefined, { answers: ['serenade', 'bye'] })
    assert.ok(g.s.flags[B.F.bonesSerenade], 'Ribcage Rhythm unlocked via song')
    assert.ok(song.some(l => /ribcage xylophone/i.test(l)), song.join(' | '))
    assert.ok(song.some(l => /full combo/i.test(l)), 'notices parlour music down the pipes')
    assert.equal(B.solvedCount(g.s), 0)
    checkFont(song)

    // Path B: drumming pipes with sardines or labkey
    const g2 = makeGame('boiler', 'dag', { inv: ['sardines'] })
    const drum = doing(g2, 'use', item('sardines'), hs('pipes'))
    assert.ok(g2.s.flags[B.F.bonesSerenade], 'Ribcage Rhythm unlocked via pipe drumming')
    assert.ok(g2.s.inv.dag.includes('sardines'), 'sardines kept')
    checkFont(drum)
  })

  it('unlocks Round 2 Deed #11: Crooked Curator (inspecting all 4 wall artworks across 3 floors)', () => {
    const g = makeGame('foyer', 'kjell')
    doing(g, 'look', hs('portrait'))
    assert.ok(!g.s.flags[B.F.artCritic])
    Object.assign(g.s.actors.kjell, { room: 'parlour', x: 236, y: 112 })
    doing(g, 'look', hs('painting'))
    assert.ok(!g.s.flags[B.F.artCritic])
    g.s.hero = 'dag'
    Object.assign(g.s.actors.dag, { room: 'boiler', x: 210, y: 116 })
    doing(g, 'look', hs('sampler'))
    assert.ok(!g.s.flags[B.F.artCritic])
    g.s.hero = 'espen'
    Object.assign(g.s.actors.espen, { room: 'storeroom', x: 76, y: 114 })
    const fourth = doing(g, 'look', hs('portrait'))
    assert.ok(g.s.flags[B.F.artCritic], 'Crooked Curator unlocked on 4th artwork')
    assert.ok(fourth.some(l => /All four portraits/i.test(l)), fourth.join(' | '))
    assert.equal(B.solvedCount(g.s), 0)
    checkFont(fourth)
  })

  it('unlocks Round 2 Deed #12: Cabinet 09 (OutRun, Pizza Rescue & Neon Shrine via radio or phone)', () => {
    // Path A: Attic valve radio (1st = ear wire, 2nd = OutRun + midnight, 3rd = Pizza Rescue & Neon Shrine)
    const e = makeGame('storeroom', 'espen')
    doing(e, 'use', hs('radio'))
    assert.ok(e.s.flags[B.F.earsFlop] && !e.s.flags[B.F.arcadeEaster])
    const r2 = doing(e, 'use', hs('radio'))
    assert.ok(r2.some(l => /OutRun/i.test(l) && /midnight/i.test(l)), r2.join(' | '))
    assert.ok(!e.s.flags[B.F.arcadeEaster])
    const r3 = doing(e, 'use', hs('radio'))
    assert.ok(e.s.flags[B.F.arcadeEaster], 'Cabinet 09 unlocked via attic radio')
    assert.ok(r3.some(l => /Pizza Rescue/i.test(l) && /Neon Shrine/i.test(l)), r3.join(' | '))
    assert.equal(B.solvedCount(e.s), 0)
    checkFont([...r2, ...r3])

    // Path B: Foyer rotary telephone (4th call)
    const k = makeGame('foyer', 'kjell')
    doing(k, 'use', hs('phone'))
    doing(k, 'use', hs('phone'))
    const p3 = doing(k, 'use', hs('phone'))
    assert.ok(p3.some(l => /Pizza Rescue/i.test(l)))
    assert.ok(!k.s.flags[B.F.arcadeEaster])
    const p4 = doing(k, 'use', hs('phone'))
    assert.ok(k.s.flags[B.F.arcadeEaster], 'Cabinet 09 unlocked via foyer phone')
    assert.ok(p4.some(l => /Neon Shrine/i.test(l) && /OutRun/i.test(l)), p4.join(' | '))
    checkFont([...p3, ...p4])
  })

  it('ranks deeds cleanly and weaves all 12 earned gags into curtain-call callbacks & tailored postcards', () => {
    assert.equal(B.endingRank(0), 'QUIZ NIGHT SURVIVOR')
    assert.equal(B.endingRank(3), 'BUNNY-SUIT DETECTIVE')
    assert.equal(B.endingRank(6), 'PODCAST LEGEND')
    assert.equal(B.endingRank(9), 'VILLA VOLTVIK LEGEND')
    assert.equal(B.endingRank(B.DEED_COUNT), 'GRAND MASTER OF VOLTVIK')

    const allFlags = {
      [B.F.rodUp]: true, [B.F.junctionBridged]: true, [B.F.leverArmed]: true, [B.F.catInBooth]: true,
      [B.F.clockKeyTaken]: true,
    }
    for (const d of B.DEEDS) allFlags[d.flag] = true

    const g = makeGame('foyer', 'kjell', { x: 106, y: 110, inv: ['clockkey'], flags: allFlags })
    assert.equal(B.deedCount(g.s), B.DEED_COUNT)
    assert.match(B.endingPostcard(g.s), /ALL 12 SECRETS/i)
    Object.assign(g.s.actors.cat, { room: 'lab', x: 297, y: 118, pose: 'booth' })
    const said = []
    const cards = new Set()
    g.act('use', item('clockkey'), hs('clock'))
    for (let i = 0; i < 60 * 900 && !g.ended; i++) {
      g.update(1 / 60)
      if (g.card) cards.add(g.card.text)
      for (const ev of g.drain()) if (ev.t === 'speak') said.push(`${ev.who}: ${ev.text}`)
    }
    assert.ok(g.ended)
    assert.ok(said.some(l => /blackboard/i.test(l)), 'Professor praises Dag\'s blackboard sandwich')
    assert.ok(said.some(l => /sardine tin/i.test(l)), 'Kjell laments the sealed sardines')
    assert.ok(said.some(l => /ribs/i.test(l)), 'Dag apologizes for Mr Bones\' ribs')
    assert.ok(said.some(l => /lent his to my radio/i.test(l)), 'Professor remarks on Espen\'s radio ears')
    assert.ok(said.some(l => /toasted lunch/i.test(l)), 'Professor remarks on Wrong Voltage')
    assert.ok(said.some(l => /ribcage jazz/i.test(l)), 'Professor remarks on Ribcage Rhythm')
    assert.ok(said.some(l => /every painting in your house is crooked/i.test(l)), 'Kjell remarks on Crooked Curator')
    assert.ok(said.some(l => /cabinet nine at Neon Shrine/i.test(l)), 'Espen remarks on Cabinet 09')
    const cardList = [...cards]
    assert.ok(cardList.some(c => /POSTCARD:.*Mountain Pass/i.test(c)), 'tailored OutRun postcard')
    assert.ok(cardList.some(c => /CURTAIN CALL:.*jazz duo/i.test(c)), 'tailored Bones/Hedvig curtain call')
    assert.ok(cardList.some(c => /CURTAIN CALL:.*toasted pickle/i.test(c)), 'tailored lab/Gustav curtain call')
    assert.ok(cardList.some(c => /CURTAIN CALL:.*straightened one portrait/i.test(c)), 'tailored Professor curtain call')
    assert.ok(cardList.some(c => /SECRET GAGS 12\/12 - GRAND MASTER OF VOLTVIK/i.test(c)), 'rank card')
    checkFont(said)
    checkFont(cardList, { maxLen: 120, maxWrap: 4 })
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

describe('exhaustive glyph & wrap sweep of ALL Round 1 + Round 2 lines', () => {
  it('every banter line, jealous remark, intercom call, dumbwaiter chain, deed text & postcard is glyph/wrap safe', () => {
    const all = []
    for (const g of B.SWITCH_GOSSIP) for (const [, text] of g.beats) all.push(text)
    for (const m of Object.values(B.JEALOUS_ITEM_LINES)) {
      for (const inner of Object.values(m)) for (const text of Object.values(inner)) all.push(text)
    }
    for (const m of Object.values(B.ROOM_LOOK_LINES)) for (const text of Object.values(m)) all.push(text)
    for (const c of B.INTERCOM_CALLS) for (const [, text] of c.beats) all.push(text)
    for (const m of Object.values(B.DUMBWAITER_CHAINS)) {
      for (const beats of Object.values(m)) for (const [, text] of beats) all.push(text)
    }
    for (const d of B.DEEDS) {
      all.push(d.title, d.hint, d.blurb, d.curtain.text)
    }
    // Also sweep every contextualOpener branch & endingPostcard branch
    for (const flag of [null, ...B.DEEDS.map(d => d.flag)]) {
      const g = makeGame('foyer', 'kjell', { flags: flag ? { [flag]: true } : {} })
      all.push(B.endingPostcard(g.s))
    }
    const openerCases = [
      ['kjell', 'dag', g => g.ctx().give('cat', 'espen')],
      ['dag', 'kjell', g => g.ctx().give('cat', 'espen')],
      ['espen', 'dag', g => g.ctx().give('cat', 'kjell')],
      ['dag', 'kjell', g => g.ctx().give('sandwich', 'espen')],
      ['kjell', 'dag', g => g.ctx().give('sardines', 'dag')],
      ['dag', 'espen', g => g.ctx().give('sardines', 'espen')],
      ['espen', 'kjell', g => g.ctx().give('sardines', 'kjell')],
      ['kjell', 'dag', g => g.ctx().give('manual', 'dag')],
      ['kjell', 'espen', g => { g.s.actors.espen.room = 'roof' }],
      ['dag', 'espen', g => { g.s.actors.espen.room = 'roof' }],
      ['kjell', 'dag', g => { g.s.actors.dag.room = 'lab' }],
      ['espen', 'dag', g => { g.s.actors.dag.room = 'lab' }],
      ['espen', 'kjell', g => { g.s.actors.kjell.room = 'parlour' }],
      ['dag', 'kjell', g => { g.s.actors.kjell.room = 'parlour' }],
      ['dag', 'kjell', g => { g.s.actors.kjell.room = 'conservatory' }],
      ['espen', 'kjell', g => { g.s.actors.kjell.room = 'conservatory' }],
    ]
    for (const [me, to, setup] of openerCases) {
      const g = makeGame('foyer', me)
      setup(g)
      const line = B.contextualOpener(g.ctx(), me, to)
      assert.ok(line, `contextualOpener(${me}, ${to}) produced a line`)
      all.push(line)
    }
    assert.ok(all.length >= 200, `swept ${all.length} Round 2 lines`)
    checkFont(all)
  })

  it('every item combine and room custom useWith/giveWith line uses only valid font glyphs and fits on screen', () => {
    const lines = []
    const errors = []
    const origErr = console.error
    console.error = (...a) => errors.push(a.join(' '))
    try {
      for (const [idA, defA] of Object.entries(B.CONTENT.items)) {
        for (const idB of Object.keys(defA.combine ?? {})) {
          const g = makeGame('foyer', 'kjell', { inv: [idA, idB] })
          lines.push(...doing(g, 'use', item(idA), item(idB)))
        }
      }
      const floorHero = { ground: 'kjell', cellar: 'dag', attic: 'espen', outside: 'kjell' }
      for (const r of Object.values(B.CONTENT.rooms)) {
        const who = floorHero[r.floor]
        for (const h of r.hotspots) {
          for (const [verb, table] of [['use', h.useWith], ['give', h.giveWith]]) {
            for (const it of Object.keys(table ?? {})) {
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
    assert.ok(lines.length >= 115, `tested ${lines.length} custom lines`)
    checkFont(lines)
  })
})
