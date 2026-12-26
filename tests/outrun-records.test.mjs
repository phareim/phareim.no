import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { STATIONS } from '../themes/radio/catalog.ts'
import { ARCADE_TRACKS } from '../themes/radio/tracks.ts'
import { TRACKS as OUTRUN_TRACKS } from '../themes/outrun/audio.ts'
import { STAGES } from '../themes/outrun/engine.ts'
import { LINES } from '../themes/outrun/banter.ts'
import {
  ENDING_LETTERS, ENDING_POSTCARDS, PYRAMID_NODES, PYRAMID_EDGES, STATION_BEATS,
  GHOST_SAMPLE_STEP,
  endingForNode, destinationLetter, parseEndings, serializeEndings, recordEnding,
  formatPostcardsBadge, routeKey, parseSplitStore, serializeSplitStore,
  evaluateSplit, formatSplitDelta, lookupStageGhost, sampleGhostPose,
  stationBeatDef, beatPulse, radioCueForStation,
} from '../themes/outrun/records.ts'

const FONT = /^[A-Za-z0-9 .,!?'":;\-—()&·+]+$/

describe('5 distinct mountain/coast postcard endings & persistence', () => {
  it('defines five distinct A-E postcard destinations aligned with column-5 stages', () => {
    assert.equal(ENDING_POSTCARDS.length, 5)
    assert.deepEqual([...ENDING_LETTERS], ['A', 'B', 'C', 'D', 'E'])
    const titles = new Set()
    const themes = new Set()
    const blurbs = new Set()
    ENDING_POSTCARDS.forEach((p, idx) => {
      assert.equal(p.node, idx)
      assert.equal(p.letter, ENDING_LETTERS[idx])
      assert.equal(p.stage, STAGES[4][idx].name)
      assert.equal(destinationLetter(idx), ENDING_LETTERS[idx])
      assert.equal(endingForNode(idx).letter, ENDING_LETTERS[idx])
      assert.match(p.stamp, FONT, `stamp fits pixel font: ${p.stamp}`)
      assert.ok(p.blurb.length >= 24 && p.blurb.length <= 96)
      titles.add(p.title)
      themes.add(p.theme)
      blurbs.add(p.blurb)
    })
    assert.equal(titles.size, 5)
    assert.equal(themes.size, 5)
    assert.equal(blurbs.size, 5)
    // Out-of-range node clamps safely.
    assert.equal(endingForNode(-5).letter, 'A')
    assert.equal(endingForNode(99).letter, 'E')
  })

  it('persists discovered endings cleanly, deduplicating and rejecting junk', () => {
    assert.deepEqual(parseEndings(null), [])
    assert.deepEqual(parseEndings(''), [])
    assert.deepEqual(parseEndings('{corrupt'), [])
    assert.deepEqual(parseEndings(JSON.stringify(['e', 'A', 'A', 'Z', 2, 99, null])), ['A', 'C', 'E'])
    assert.deepEqual(parseEndings('d, b, d'), ['B', 'D'])

    let discovered = []
    assert.equal(formatPostcardsBadge(discovered), '0/5 POSTCARDS')

    const r1 = recordEnding(discovered, 4)
    assert.equal(r1.letter, 'E')
    assert.equal(r1.isNew, true)
    assert.deepEqual(r1.endings, ['E'])
    assert.equal(formatPostcardsBadge(r1.endings), '1/5 POSTCARDS')

    const r2 = recordEnding(r1.endings, 4)
    assert.equal(r2.isNew, false)
    assert.deepEqual(r2.endings, ['E'])

    const r3 = recordEnding(r2.endings, 0)
    assert.equal(r3.letter, 'A')
    assert.equal(r3.isNew, true)
    assert.deepEqual(r3.endings, ['A', 'E'])
    assert.equal(formatPostcardsBadge(r3.endings), '2/5 POSTCARDS')

    // Round-trip serialization preserves sorted canonical list.
    const serialized = serializeEndings(['E', 'C', 'A', 'C'])
    assert.deepEqual(parseEndings(serialized), ['A', 'C', 'E'])
    assert.equal(formatPostcardsBadge(ENDING_LETTERS), '5/5 POSTCARDS')
  })
})

describe('route pyramid geometry', () => {
  it('models all 15 stages and 20 connecting fork edges with A-E destination letters', () => {
    assert.equal(PYRAMID_NODES.length, 15)
    assert.equal(PYRAMID_EDGES.length, 20)
    for (const nd of PYRAMID_NODES) {
      assert.ok(nd.nx >= 0 && nd.nx <= 1)
      assert.ok(nd.ny >= 0 && nd.ny <= 1)
      if (nd.col === 4) assert.equal(nd.letter, ENDING_LETTERS[nd.node])
      else assert.equal(nd.letter, undefined)
    }
    const edgeSet = new Set(PYRAMID_EDGES.map(e => `${e.fromCol}:${e.fromNode}->${e.toCol}:${e.toNode}`))
    assert.equal(edgeSet.size, 20)
    assert.ok(edgeSet.has('0:0->1:0'))
    assert.ok(edgeSet.has('0:0->1:1'))
    assert.ok(edgeSet.has('3:3->4:4'))
  })
})

describe('per-route PB splits, split deltas & Ghost Pace Car', () => {
  it('evaluates first PB, faster AHEAD splits, and slower BEHIND splits per route prefix', () => {
    const ghost1 = [[0, 0], [45, -0.3], [90, 0.2]]
    const ghost2 = [[0, 0], [50, 0.1], [100, -0.1]]
    const e1 = evaluateSplit({}, [0, 1], 52.4, ghost1)
    assert.equal(e1.key, '0-1')
    assert.equal(e1.prevBest, null)
    assert.equal(e1.delta, null)
    assert.equal(e1.isNewPb, true)
    assert.equal(e1.nextStore['0-1'].time, 52.4)
    assert.equal(e1.nextStore['0-1'].ghost.length, 3)

    // Faster run beats PB by 1.4s and replaces ghost trace.
    const e2 = evaluateSplit(e1.nextStore, [0, 1], 51.0, ghost2)
    assert.equal(e2.prevBest, 52.4)
    assert.equal(e2.delta, -1.4)
    assert.equal(e2.isNewPb, true)
    assert.equal(e2.nextStore['0-1'].time, 51.0)
    assert.deepEqual(e2.nextStore['0-1'].ghost[1], [50, 0.1])

    // Slower run reports +0.8s behind and keeps the PB + PB ghost untouched.
    const e3 = evaluateSplit(e2.nextStore, [0, 1], 51.8, ghost1)
    assert.equal(e3.prevBest, 51.0)
    assert.equal(e3.delta, 0.8)
    assert.equal(e3.isNewPb, false)
    assert.equal(e3.nextStore['0-1'].time, 51.0)
    assert.deepEqual(e3.nextStore['0-1'].ghost[1], [50, 0.1])

    // Different route prefix is tracked independently.
    const e4 = evaluateSplit(e3.nextStore, [0, 0], 49.5, ghost1)
    assert.equal(e4.key, '0-0')
    assert.equal(e4.delta, null)
    assert.equal(e4.isNewPb, true)
    assert.equal(Object.keys(e4.nextStore).length, 2)
  })

  it('formats crisp arcade split delta strings', () => {
    const ahead = formatSplitDelta(-1.4, true)
    assert.equal(ahead.text, '-1.4S AHEAD')
    assert.equal(ahead.short, '-1.4S')
    assert.equal(ahead.ahead, true)

    const behind = formatSplitDelta(0.8, false)
    assert.equal(behind.text, '+0.8S BEHIND')
    assert.equal(behind.short, '+0.8S')
    assert.equal(behind.ahead, false)

    const first = formatSplitDelta(null, true)
    assert.equal(first.text, 'FIRST SPLIT PB!')
    assert.equal(first.short, 'PB')

    const even = formatSplitDelta(0.02, false)
    assert.equal(even.text, '0.0S EVEN PACE')
  })

  it('parses/serializes split stores safely and interpolates Ghost Pace Car pose', () => {
    const store = parseSplitStore(JSON.stringify({
      '0': { time: 48.2, ghost: [[4, 0], [44, 0.6], [84, -0.4]] },
      'bad-key': { time: 20 },
      '0-1': { time: -5 },
      '0-0': 50.5,
      '0-1-2': { time: 54.1, ghost: [['nan', 0], [10, 99]] },
    }))
    assert.deepEqual(Object.keys(store).sort(), ['0', '0-0', '0-1-2'])
    assert.equal(store['0-0'].time, 50.5)
    assert.equal(store['0-1-2'].ghost, undefined)

    const round = parseSplitStore(serializeSplitStore(store))
    assert.deepEqual(round, store)

    const rec = lookupStageGhost(round, [0])
    assert.ok(rec?.ghost)
    assert.equal(routeKey([0, 1, 2]), '0-1-2')

    // Interpolate halfway between sample 0 (4, 0) and sample 1 (44, 0.6).
    const mid = sampleGhostPose(rec.ghost, GHOST_SAMPLE_STEP * 0.5, 100)
    assert.ok(mid)
    assert.equal(mid.segPos, 124)
    assert.ok(Math.abs(mid.relX - 0.3) < 1e-6)

    // Out-of-bounds stageT returns null cleanly.
    assert.equal(sampleGhostPose(rec.ghost, -1, 100), null)
    assert.equal(sampleGhostPose(rec.ghost, GHOST_SAMPLE_STEP * 5, 100), null)
  })
})

describe('radio beat sync & arcade station banter routing', () => {
  it('matches all 10 Global Radio stations and aligns BPMs with OutRun and Arcade tracks', () => {
    assert.equal(STATION_BEATS.length, STATIONS.length)
    for (let i = 0; i < STATIONS.length; i++) {
      assert.equal(STATION_BEATS[i].name, STATIONS[i].name)
      assert.ok(STATION_BEATS[i].bpm >= 80 && STATION_BEATS[i].bpm <= 160)
    }
    OUTRUN_TRACKS.forEach((tr, i) => assert.equal(STATION_BEATS[3 + i].bpm, tr.bpm, tr.name))
    ARCADE_TRACKS.forEach((tr, i) => assert.equal(STATION_BEATS[6 + i].bpm, tr.bpm, tr.name))
  })

  it('produces a bounded quarter-note beat pulse when active and 0 when muted or reduced-motion', () => {
    assert.equal(beatPulse(10, 10, 6, false, false), 0)
    assert.equal(beatPulse(10, 10, 6, true, true), 0)
    const onBeat = beatPulse(10, 10, 6, true, false)
    assert.ok(onBeat > 0.95 && onBeat <= 1)
    const { bpm } = stationBeatDef(6)
    const midBeat = beatPulse(10 + 30 / bpm, 10, 6, true, false)
    assert.ok(midBeat > 0 && midBeat < onBeat)
  })

  it('routes every Global Radio station (including the 4 new arcade tracks) to a valid banter cue', () => {
    assert.equal(radioCueForStation(0), 'radio-space')
    assert.equal(radioCueForStation(2), 'radio-space')
    assert.equal(radioCueForStation(3), 'radio')
    assert.equal(radioCueForStation(5), 'radio')
    assert.equal(radioCueForStation(6), 'radio-solar')
    assert.equal(radioCueForStation(7), 'radio-force')
    assert.equal(radioCueForStation(8), 'radio-hive')
    assert.equal(radioCueForStation(9), 'radio-crown')
    for (let i = 0; i < STATIONS.length; i++) {
      const cue = radioCueForStation(i)
      assert.ok(LINES[cue] && LINES[cue].length >= 3, `missing banter pool for station ${i} (${cue})`)
    }
  })
})
