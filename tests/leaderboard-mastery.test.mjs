// Hall of Fame Trophy Room: client-side Arcade Legend mastery board,
// gap-to-next-rank callouts, session-to-session rank-up deltas, swipe
// classification, and Landing.vue chunk hygiene.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')

let M
let G

before(async () => {
  const out = await esbuild.build({
    stdin: {
      contents: `
        export * as mastery from './themes/leaderboard/mastery'
        export * as games from './themes/leaderboard/games'
      `,
      resolveDir: repo,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'neutral',
    logLevel: 'error',
  })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
  M = mod.mastery
  G = mod.games
})

function row(rank, key, name, score, me = false, avatar = null) {
  return { rank, key, name, score, me, avatar }
}

function emptyBoards() {
  const out = {}
  for (const g of G.GAMES) out[g.id] = { top: [], total: 0, me: null }
  return out
}

describe('Arcade Legend board tabs', () => {
  it('prepends Arcade Legend ahead of every score game without mutating GAMES', () => {
    const tabs = M.buildBoardTabs()
    assert.equal(tabs.length, G.GAMES.length + 1)
    assert.equal(tabs[0].id, M.OVERALL_ID)
    assert.equal(tabs[0].isOverall, true)
    assert.equal(tabs[0].short, 'ALL')
    assert.deepEqual(tabs.slice(1).map(t => t.id), G.GAME_IDS)
    // Short codes stay pixel-font crisp (uppercase ASCII, <= 3 chars) and unique.
    const shorts = tabs.map(t => t.short)
    assert.equal(new Set(shorts).size, shorts.length)
    for (const s of shorts) assert.match(s, /^[A-Z0-9]{2,3}$/)
  })
})

describe('Overall Mastery computation', () => {
  it('aggregates Grand Prix points across cabinets, deduplicates me, and credits ranks outside top 10', () => {
    const boards = emptyBoards()
    // Cabinet 1 (voyagers2): Alice #1 (100), Bob #2 (75), Me #14 outside top 10 (5)
    const meV2 = row(14, 'me_key_00001', 'NEON OTTER', 1200, true)
    boards.voyagers2 = {
      top: [
        row(1, 'alice0000001', 'TURBO LYNX', 90000),
        row(2, 'bob000000002', 'LASER FOX', 82000),
      ],
      total: 20,
      me: meV2,
    }
    // Cabinet 2 (breakout): Me #1 (100) — appears in BOTH top and me! Must count once.
    const meBreakout = row(1, 'me_key_00001', 'NEON OTTER', 45000, true, 'https://media.fixer.ink/thumbnails/otter_thumb.jpg')
    boards.breakout = {
      top: [
        meBreakout,
        row(2, 'alice0000001', 'TURBO LYNX', 41000),
        row(3, 'cara00000003', 'PIXEL PANDA', 32000),
      ],
      total: 3,
      me: meBreakout,
    }
    // Cabinet 3 (rtype): Bob #1 (100), Me #3 (60)
    const meRtype = row(3, 'me_key_00001', 'NEON OTTER', 18000, true)
    boards.rtype = {
      top: [
        row(1, 'bob000000002', 'LASER FOX', 50000),
        row(2, 'cara00000003', 'PIXEL PANDA', 30000),
        meRtype,
      ],
      total: 3,
      me: meRtype,
    }

    const m = M.computeMasteryBoard(boards)
    assert.equal(m.activeGames, 3)
    assert.equal(m.totalGames, G.GAMES.length)
    assert.equal(m.total, 4)

    // Expected totals:
    // Alice: 100 + 75 = 175 (1G, 1S, 2 games)
    // Bob:   75 + 100 = 175 (1G, 1S, 2 games) — same points/golds/podiums/games/avg -> LASER FOX < TURBO LYNX alphabetically
    // Me:    5 + 100 + 60 = 165 (1G, 0S, 1B, 3 games) — deduplicated!
    // Cara:  60 + 75 = 135 (0G, 1S, 1B, 2 games)
    assert.deepEqual(m.top.map(r => [r.rank, r.name, r.points]), [
      [1, 'LASER FOX', 175],
      [2, 'TURBO LYNX', 175],
      [3, 'NEON OTTER', 165],
      [4, 'PIXEL PANDA', 135],
    ])
    assert.equal(m.me.rank, 3)
    assert.equal(m.me.points, 165)
    assert.equal(m.me.golds, 1)
    assert.equal(m.me.silvers, 0)
    assert.equal(m.me.bronzes, 1)
    assert.equal(m.me.gamesPlayed, 3)
    assert.equal(m.me.avatar, 'https://media.fixer.ink/thumbnails/otter_thumb.jpg')
  })

  it('breaks point ties by golds, then podiums, then breadth across cabinets', () => {
    const boards = emptyBoards()
    // Pilot A: 1 gold (100 pts)
    // Pilot B: #3 (60) + #5 (40) = 100 pts (0 golds, 1 podium, 2 games)
    // Pilot C: #4 (48) + #7 (26) + #7 (26) = 100 pts (0 golds, 0 podiums, 3 games)
    boards.voyagers2 = {
      top: [
        row(1, 'pA', 'ALPHA OTTER', 1000),
        row(3, 'pB', 'BRAVO OTTER', 800),
        row(4, 'pC', 'CHARLIE OTTER', 700),
      ],
      total: 4,
      me: null,
    }
    boards.breakout = {
      top: [
        row(5, 'pB', 'BRAVO OTTER', 500),
        row(7, 'pC', 'CHARLIE OTTER', 400),
      ],
      total: 7,
      me: null,
    }
    boards.rtype = {
      top: [row(7, 'pC', 'CHARLIE OTTER', 300)],
      total: 7,
      me: null,
    }

    const m = M.computeMasteryBoard(boards)
    assert.deepEqual(m.top.map(r => r.key), ['pA', 'pB', 'pC'])
  })

  it('handles empty or null boards safely and classifies mastery tiers', () => {
    const empty = M.computeMasteryBoard(null)
    assert.equal(empty.top.length, 0)
    assert.equal(empty.total, 0)
    assert.equal(empty.me, null)
    assert.equal(M.masteryTier(null).label, 'ROOKIE')
    assert.equal(M.masteryTier({ points: 320, golds: 1, gamesPlayed: 5 }).label, 'ARCADE LEGEND')
    assert.equal(M.masteryTier({ points: 100, golds: 1, gamesPlayed: 1 }).label, 'CHAMPION')
    assert.equal(M.masteryTier({ points: 45, golds: 0, gamesPlayed: 2 }).label, 'RISING ACE')
  })
})

describe('Gap-to-next-rank callouts', () => {
  it('handles empty, unranked, sole #1, crown lead, chasing podium/crown, ties, and outside top 10', () => {
    assert.equal(M.computeNextRankGap({ top: [], total: 0, me: null }).kind, 'empty')

    // Unranked with open top-10 spot
    const open = M.computeNextRankGap({
      top: [row(1, 'a', 'TURBO LYNX', 12000)],
      total: 1,
      me: null,
    })
    assert.equal(open.kind, 'unranked')
    assert.match(open.headline, /OPEN TOP 10/)

    // Unranked with full top 10
    const fullTop = Array.from({ length: 10 }, (_, i) => row(i + 1, `k${i}`, `PILOT ${i}`, 10000 - i * 500))
    const full = M.computeNextRankGap({ top: fullTop, total: 15, me: null })
    assert.equal(full.kind, 'unranked')
    assert.match(full.headline, /TOP 10 BAR 5,500/)

    // Sole champion (#1 of 1)
    const sole = M.computeNextRankGap({
      top: [row(1, 'me', 'NEON OTTER', 9000, true)],
      total: 1,
      me: row(1, 'me', 'NEON OTTER', 9000, true),
    })
    assert.equal(sole.kind, 'sole-crown')
    assert.equal(sole.progress, 1)

    // Defending #1 with lead over #2
    const lead = M.computeNextRankGap({
      top: [row(1, 'me', 'NEON OTTER', 12500, true), row(2, 'b', 'LASER FOX', 10000)],
      total: 2,
      me: row(1, 'me', 'NEON OTTER', 12500, true),
    })
    assert.equal(lead.kind, 'crown')
    assert.equal(lead.lead, 2500)
    assert.match(lead.headline, /\+2,500/)

    // #4 chasing #3 podium
    const chasePodium = M.computeNextRankGap({
      top: [
        row(1, 'a', 'ALPHA', 9000),
        row(2, 'b', 'BRAVO', 8000),
        row(3, 'c', 'CHARLIE', 7000),
        row(4, 'me', 'NEON OTTER', 6400, true),
      ],
      total: 6,
      me: row(4, 'me', 'NEON OTTER', 6400, true),
    })
    assert.equal(chasePodium.kind, 'chase')
    assert.equal(chasePodium.targetRank, 3)
    assert.equal(chasePodium.gap, 600)
    assert.match(chasePodium.headline, /600 TO #3 PODIUM/)
    assert.ok(chasePodium.progress > 0.8 && chasePodium.progress < 1)

    // Tied score behind #1 (timestamp tie-break) -> +1 to pass
    const tied = M.computeNextRankGap({
      top: [row(1, 'a', 'ALPHA', 5000), row(2, 'me', 'NEON OTTER', 5000, true)],
      total: 2,
      me: row(2, 'me', 'NEON OTTER', 5000, true),
    })
    assert.equal(tied.kind, 'chase')
    assert.equal(tied.gap, 1)
    assert.match(tied.headline, /\+1 TO PASS #1 CROWN/)

    // Outside Top 10 -> distance to #10 cutoff
    const outsideMe = row(14, 'me', 'NEON OTTER', 4300, true)
    const outside = M.computeNextRankGap({ top: fullTop, total: 20, me: outsideMe })
    assert.equal(outside.kind, 'top10')
    assert.equal(outside.gap, 1200)
    assert.match(outside.headline, /1,200 TO TOP 10/)
  })
})

describe('Rank-up deltas & swipe gestures', () => {
  it('tracks rank ups, drops, personal bests, new boards, and suppresses cold-start noise', () => {
    const curr = {
      overall: { rank: 2, score: 220 },
      voyagers2: { rank: 1, score: 50000 },
      breakout: { rank: 5, score: 12000 },
      rtype: { rank: 3, score: 9500 },
      invaders: { rank: 4, score: 8000 },
    }
    // Cold start (no prior snapshot): no false NEW badges.
    assert.deepEqual(M.computeRankDeltas(null, curr), {})

    const prev = {
      overall: { rank: 4, score: 150 },
      voyagers2: { rank: 1, score: 42000 },
      breakout: { rank: 3, score: 12000 },
      invaders: { rank: 4, score: 8000 },
    }
    const deltas = M.computeRankDeltas(prev, curr)
    assert.equal(deltas.overall.kind, 'up')
    assert.equal(deltas.overall.badge, '▲+2')
    assert.equal(deltas.voyagers2.kind, 'pb')
    assert.match(deltas.voyagers2.badge, /^PB \+8,000/)
    assert.equal(deltas.breakout.kind, 'down')
    assert.equal(deltas.breakout.badge, '▼-2')
    assert.equal(deltas.rtype.kind, 'new')
    assert.equal(deltas.rtype.badge, 'NEW')
    assert.equal(deltas.invaders, undefined)
  })

  it('classifies horizontal and vertical swipes and rejects short, slow, or diagonal gestures', () => {
    assert.equal(M.classifySwipe(-60, 8, 180), 1)
    assert.equal(M.classifySwipe(60, -10, 180), -1)
    assert.equal(M.classifySwipe(6, -70, 220), 1)
    assert.equal(M.classifySwipe(-5, 70, 220), -1)
    assert.equal(M.classifySwipe(-20, 0, 120), 0)
    assert.equal(M.classifySwipe(-80, 0, 900), 0)
    assert.equal(M.classifySwipe(60, 58, 200), 0)
  })
})

describe('Landing chunk & shell contracts', () => {
  it('keeps Hall.vue async, never locks navigation, and keeps viewport locked without scrolling', () => {
    const src = readFileSync(join(repo, 'themes/leaderboard/Landing.vue'), 'utf8')
    assert.match(src, /defineAsyncComponent\(\(\) => import\(['"]\.\/Hall\.vue['"]\)\)/)
    assert.match(src, /<ClientOnly>[\s\S]*<Hall\b[\s\S]*<\/ClientOnly>/)
    assert.doesNotMatch(src, /^import\s+Hall\s+from/m)
    assert.doesNotMatch(src, /navigationLocked/)
    assert.match(src, /var\(--app-height,\s*100dvh\)/)
    assert.match(src, /var\(--app-safe-bottom,\s*0px\)/)
  })

  it('imports themes/leaderboard/pixel.ts cleanly on SSR (no document at import or construction)', async () => {
    assert.equal(typeof globalThis.document, 'undefined')
    const out = await esbuild.build({
      entryPoints: [join(repo, 'themes/leaderboard/pixel.ts')],
      bundle: true,
      format: 'esm',
      write: false,
      platform: 'neutral',
      logLevel: 'error',
    })
    const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
    const scene = mod.createHallScene()
    assert.equal(typeof scene.layout, 'function')
    assert.equal(typeof scene.draw, 'function')
    assert.equal(typeof scene.setTheme, 'function')
    assert.equal(typeof scene.triggerPulse, 'function')
    scene.setTheme('#ffd23f', true)
    scene.triggerPulse()
  })
})
