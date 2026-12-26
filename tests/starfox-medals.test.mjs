import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  MEDAL_ORDER, MEDAL_META, MEDAL_STORAGE_KEY, SECTOR_PAR,
  evaluateSectorMedal, rankValue, isHigherMedal,
  parseMedalStore, serializeMedalStore, mergeMedalRecord,
  medalSummaryCounts, readMedalStore, saveMedalStore,
} from '../themes/starfox/medals.ts'
import { SECTOR_COUNT } from '../themes/starfox/ids.ts'

describe('Star Fox mission medals', () => {
  it('defines ordered ranks BRONZE → SILVER → GOLD → ACE and par targets for all 5 sectors', () => {
    assert.deepEqual([...MEDAL_ORDER], ['NONE', 'BRONZE', 'SILVER', 'GOLD', 'ACE'])
    assert.equal(SECTOR_PAR.length, SECTOR_COUNT)
    for (let i = 1; i < SECTOR_COUNT; i++) {
      assert.ok(SECTOR_PAR[i].score > SECTOR_PAR[i - 1].score, 'later sectors expect higher scores')
      assert.ok(SECTOR_PAR[i].hits >= SECTOR_PAR[i - 1].hits)
    }
    for (const r of MEDAL_ORDER) {
      assert.ok(MEDAL_META[r].label.length > 0 && MEDAL_META[r].color.startsWith('#'))
    }
    assert.ok(isHigherMedal('ACE', 'GOLD') && isHigherMedal('GOLD', 'SILVER') && isHigherMedal('SILVER', 'BRONZE') && isHigherMedal('BRONZE', 'NONE'))
    assert.ok(!isHigherMedal('SILVER', 'GOLD'))
    assert.equal(rankValue('ACE'), 4)
  })

  it('always awards at least BRONZE on clear and scales cleanly through SILVER, GOLD, ACE', () => {
    const scrape = evaluateSectorMedal({ sectorIndex: 0, score: 1200, hits: 4, squadAlive: 0, parries: 0 })
    assert.equal(scrape.rank, 'BRONZE')
    assert.equal(scrape.nextRank, 'SILVER')

    const solid = evaluateSectorMedal({ sectorIndex: 0, score: 3000, hits: 10, squadAlive: 2, parries: 0 })
    assert.equal(solid.rank, 'SILVER')
    assert.equal(solid.nextRank, 'GOLD')

    const sharp = evaluateSectorMedal({ sectorIndex: 0, score: 4500, hits: 18, squadAlive: 2, parries: 2 })
    assert.equal(sharp.rank, 'GOLD')
    assert.equal(sharp.nextRank, 'ACE')

    const ace = evaluateSectorMedal({ sectorIndex: 0, score: 4800, hits: 20, squadAlive: 3, parries: 2 })
    assert.equal(ace.rank, 'ACE')
    assert.equal(ace.nextRank, null)
  })

  it('requires at least one counter-parry and either full squad or Phantom Belt clear for ACE', () => {
    // High score + hits + full squad, but zero parries → caps at GOLD
    const noParry = evaluateSectorMedal({ sectorIndex: 1, score: 12000, hits: 35, squadAlive: 3, parries: 0, phantomCleared: true })
    assert.equal(noParry.rank, 'GOLD')

    // One wingman down, but Phantom Belt cleared + parries → eligible for ACE
    const phantomAce = evaluateSectorMedal({ sectorIndex: 1, score: 7500, hits: 24, squadAlive: 2, parries: 2, phantomCleared: true })
    assert.equal(phantomAce.rank, 'ACE')
    assert.ok(phantomAce.breakdown.bonusPts > 0)

    // One wingman down and no Phantom Belt → caps at GOLD even with huge score/parries
    const lostWing = evaluateSectorMedal({ sectorIndex: 1, score: 12000, hits: 35, squadAlive: 2, parries: 4, phantomCleared: false })
    assert.equal(lostWing.rank, 'GOLD')
  })

  it('merges medal records monotonically without ever downgrading rank or best score', () => {
    const perf1 = { sectorIndex: 2, score: 6500, hits: 18, squadAlive: 2, parries: 1 }
    const ev1 = evaluateSectorMedal(perf1)
    const m1 = mergeMedalRecord({}, perf1, ev1)
    assert.equal(m1.upgradedRank, true)
    assert.equal(m1.newBestScore, true)
    assert.equal(m1.store[2].rank, ev1.rank)
    assert.equal(m1.store[2].clears, 1)

    // Worse follow-up run preserves best rank & score while counting the clear
    const worsePerf = { sectorIndex: 2, score: 1500, hits: 3, squadAlive: 0, parries: 0 }
    const m2 = mergeMedalRecord(m1.store, worsePerf, evaluateSectorMedal(worsePerf))
    assert.equal(m2.upgradedRank, false)
    assert.equal(m2.newBestScore, false)
    assert.equal(m2.store[2].rank, ev1.rank)
    assert.equal(m2.store[2].bestScore, 6500)
    assert.equal(m2.store[2].clears, 2)

    // Legendary ACE follow-up upgrades cleanly
    const acePerf = { sectorIndex: 2, score: 11000, hits: 28, squadAlive: 3, parries: 3, phantomCleared: true }
    const m3 = mergeMedalRecord(m2.store, acePerf, evaluateSectorMedal(acePerf))
    assert.equal(m3.upgradedRank, true)
    assert.equal(m3.newBestScore, true)
    assert.equal(m3.store[2].rank, 'ACE')
    assert.equal(m3.store[2].bestScore, 11000)
    assert.equal(m3.store[2].phantomCleared, true)
  })

  it('handles persistence safely including corrupt payloads and failing storage', () => {
    assert.deepEqual(parseMedalStore(null), {})
    assert.deepEqual(parseMedalStore('{not valid json'), {})
    assert.deepEqual(parseMedalStore('[]'), {})
    assert.deepEqual(parseMedalStore(JSON.stringify({ 0: { rank: 'HACKED', bestScore: 999 }, 99: { rank: 'ACE', bestScore: 999 } })), {})

    const mem = new Map()
    const storage = {
      getItem: k => mem.get(k) ?? null,
      setItem: (k, v) => { mem.set(k, v) },
    }
    const perf0 = { sectorIndex: 0, score: 5000, hits: 20, squadAlive: 3, parries: 2 }
    const perf4 = { sectorIndex: 4, score: 9000, hits: 20, squadAlive: 2, parries: 1 }
    let store = {}
    store = mergeMedalRecord(store, perf0, evaluateSectorMedal(perf0)).store
    store = mergeMedalRecord(store, perf4, evaluateSectorMedal(perf4)).store
    assert.equal(saveMedalStore(store, storage), true)
    assert.ok(mem.has(MEDAL_STORAGE_KEY))

    const loaded = readMedalStore(storage)
    assert.equal(serializeMedalStore(loaded), serializeMedalStore(store))
    const counts = medalSummaryCounts(loaded)
    assert.equal(counts.earned, 2)
    assert.equal(counts.aces, 1)
    assert.equal(counts.total, 5)

    // Throwing storage never crashes
    const broken = {
      getItem() { throw new Error('blocked') },
      setItem() { throw new Error('quota') },
    }
    assert.deepEqual(readMedalStore(broken), {})
    assert.equal(saveMedalStore(store, broken), false)
  })
})
