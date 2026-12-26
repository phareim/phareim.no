import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  DIG_INITIAL_ROWS,
  DIG_TARGET_LINES,
  KICKS,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  PIECE_SHAPES,
  PIECE_TYPES,
  SPRINT_TARGET_LINES,
  TetrisEngine,
  ULTRA_DURATION_MS,
  ZONE_DURATION_MS,
  ZONE_MAX_CHARGE,
  createSeededRng,
  dailyDateKey,
  zoneClearLabel,
} from '../themes/tetris/engine.ts'
import { STAGES, chordNotes, scaleNote, stageAt, stageIndexFor } from '../themes/tetris/stages.ts'

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeEngine(opts = {}) {
  const events = []
  const engine = new TetrisEngine({
    rng: mulberry32(opts.seed ?? 42),
    mode: opts.mode ?? 'classic',
    onEvent: e => events.push(e),
  })
  return { engine, events }
}

function fillRow(engine, row, skipCols = [], type = 'J') {
  const skip = new Set(skipCols)
  for (let c = 0; c < engine.cols; c++) {
    engine.board[row][c] = skip.has(c) ? null : type
  }
}

describe('7-bag randomizer & multi-piece Next queue', () => {
  it('deals every piece type exactly once per 7-piece bag across 70 pieces', () => {
    const { engine } = makeEngine({ seed: 7 })
    const dealt = []
    for (let i = 0; i < 70; i++) {
      dealt.push(engine.active.type)
      // Force spawn of next piece by placing on a cleared board
      engine.board.forEach(r => r.fill(null))
      engine.hardDrop()
      if (engine.pendingClear.length) engine.finishClear()
    }
    for (let b = 0; b < 10; b++) {
      const slice = dealt.slice(b * 7, (b + 1) * 7).sort()
      assert.deepEqual(slice, [...PIECE_TYPES].sort(), `bag ${b} must contain all 7 pieces`)
    }
  })

  it('exposes multi-piece nextQueue matching upcoming spawns and next getter', () => {
    const { engine } = makeEngine({ seed: 19 })
    const q4 = engine.nextQueue(4)
    assert.equal(q4.length, 4)
    assert.equal(engine.next, q4[0])
    for (let i = 0; i < 4; i++) {
      engine.board.forEach(r => r.fill(null))
      engine.hardDrop()
      assert.equal(engine.active.type, q4[i])
    }
  })
})

describe('SRS rotation & wall kicks', () => {
  it('keeps 4 blocks in every rotation state of every piece', () => {
    for (const type of PIECE_TYPES) {
      assert.equal(PIECE_SHAPES[type].length, 4)
      for (let rot = 0; rot < 4; rot++) {
        const count = PIECE_SHAPES[type][rot].flat().reduce((a, b) => a + b, 0)
        assert.equal(count, 4, `${type} rot ${rot} has 4 cells`)
      }
    }
    assert.equal(Object.keys(KICKS.JLSTZ).length, 8)
    assert.equal(Object.keys(KICKS.I).length, 8)
  })

  it('treats O rotation as a no-op that never resets lock delay', () => {
    const { engine } = makeEngine()
    engine.active = { type: 'O', rot: 0, x: 4, y: 18 }
    engine.tick(300)
    const before = engine.lockProgress
    assert.equal(engine.rotate(1), false)
    assert.equal(engine.lockProgress, before)
  })

  it('kicks JLSTZ pieces off left and right walls cleanly', () => {
    const { engine } = makeEngine()
    // T rot 1 (vertical bar on middle col, stem right) pushed flush against left wall (x = -1)
    engine.active = { type: 'T', rot: 1, x: -1, y: 10 }
    assert.equal(engine.rotate(1), true)
    assert.equal(engine.active.rot, 2)
    assert.equal(engine.active.x, 0, 'kicked off left wall')

    // T rot 3 flush against right wall (x = 8 -> cols 8,9 occupied)
    engine.active = { type: 'T', rot: 3, x: 8, y: 10 }
    assert.equal(engine.rotate(-1), true)
    assert.equal(engine.active.rot, 2)
    assert.equal(engine.active.x, 7, 'kicked off right wall')
  })

  it('kicks I-piece off both left and right walls using SRS I-kick table', () => {
    const { engine } = makeEngine()
    // I rot 1 has vertical bar at local col 2; at x = -2 it sits flush on col 0.
    engine.active = { type: 'I', rot: 1, x: -2, y: 10 }
    assert.equal(engine.rotate(-1), true)
    assert.equal(engine.active.rot, 0)
    assert.equal(engine.active.x, 0, 'I-piece kicks +2 off left wall')

    // I rot 3 has vertical bar at local col 1; at x = 8 it sits flush on col 9.
    engine.active = { type: 'I', rot: 3, x: 8, y: 10 }
    assert.equal(engine.rotate(1), true)
    assert.equal(engine.active.rot, 0)
    assert.equal(engine.active.x, 6, 'I-piece kicks -2 off right wall')
  })
})

describe('lock delay & move-reset cap', () => {
  it('holds a grounded piece for LOCK_DELAY_MS and reports lockProgress', () => {
    const { engine } = makeEngine()
    engine.active = { type: 'O', rot: 0, x: 4, y: 18 }
    engine.tick(250)
    assert.equal(engine.stats.piecesPlaced, 0)
    assert.ok(Math.abs(engine.lockProgress - 0.5) < 1e-6)
    engine.tick(249)
    assert.equal(engine.stats.piecesPlaced, 0)
    engine.tick(2)
    assert.equal(engine.stats.piecesPlaced, 1)
  })

  it('caps lock delay resets at MAX_LOCK_RESETS so a piece cannot stall forever', () => {
    const { engine } = makeEngine()
    engine.active = { type: 'O', rot: 0, x: 4, y: 18 }
    const startPiece = engine.active
    for (let i = 0; i < MAX_LOCK_RESETS; i++) {
      engine.tick(400)
      assert.equal(engine.active, startPiece, `still active on reset ${i}`)
      assert.equal(engine.move(i % 2 === 0 ? 1 : -1), true)
    }
    // 16th move should NOT reset lockTimer anymore.
    engine.tick(300)
    engine.move(1)
    engine.tick(210)
    assert.equal(engine.stats.piecesPlaced, 1, 'piece locked after move-reset cap exhausted')
  })

  it('resets lock-reset budget only when descending to a strictly deeper row', () => {
    const { engine } = makeEngine()
    // Build a step on row 19 cols 0..4, leaving cols 5..9 open down to floor.
    for (let c = 0; c < 5; c++) engine.board[19][c] = 'J'
    engine.active = { type: 'O', rot: 0, x: 2, y: 17 }
    for (let i = 0; i < MAX_LOCK_RESETS; i++) {
      engine.tick(200)
      engine.move(i % 2 === 0 ? -1 : 1)
    }
    // Slide off ledge onto row 18 (strictly deeper!) -> lockResets resets to 0.
    engine.move(1)
    engine.move(1)
    engine.move(1)
    engine.move(1) // x = 5, now airborne over cols 5..6
    engine.softDrop() // y = 18 (new lowestY!)
    engine.tick(400)
    assert.equal(engine.move(1), true)
    engine.tick(400) // would have locked if lockResets hadn't refreshed
    assert.equal(engine.stats.piecesPlaced, 0)
    engine.tick(120)
    assert.equal(engine.stats.piecesPlaced, 1)
  })
})

describe('Hold piece', () => {
  it('stashes once per lock and swaps cleanly on the next piece', () => {
    const { engine } = makeEngine({ seed: 3 })
    const first = engine.active.type
    const second = engine.next
    assert.equal(engine.holdPiece(), true)
    assert.equal(engine.hold, first)
    assert.equal(engine.active.type, second)
    assert.equal(engine.canHold, false)
    assert.equal(engine.holdPiece(), false, 'cannot hold twice before locking')

    engine.hardDrop()
    assert.equal(engine.canHold, true)
    const third = engine.active.type
    assert.equal(engine.holdPiece(), true)
    assert.equal(engine.hold, third)
    assert.equal(engine.active.type, first)
  })
})

describe('T-Spin, Back-to-Back, Combo & All-Clear scoring', () => {
  it('detects Full T-Spin Double (rotated then 0-dist hardDrop) and scores 1200 * level', () => {
    const { engine, events } = makeEngine()
    // Classic T-Spin Double pocket on rows 18..19 (hole at cols 3..5 on row 18, col 4 on row 19)
    // Plus overhang at (5, 17) so rotating T(rot 1 -> rot 2) locks into (3, 17) with 3 corners filled!
    fillRow(engine, 19, [4])
    fillRow(engine, 18, [3, 4, 5])
    engine.board[17][5] = 'L' // front-right overhang (TL of T rot 2 is (3,17) open, TR (5,17) filled, BL (3,19) filled, BR (5,19) filled)
    engine.active = { type: 'T', rot: 1, x: 3, y: 17 }
    assert.equal(engine.rotate(1), true) // rot 1 -> 2, stays at (3, 17), both front corners (BL, BR) + back-right TR filled!
    assert.equal(engine.active.rot, 2)
    assert.equal(engine.detectTSpin(), 'full')
    const dist = engine.hardDrop()
    assert.equal(dist, 0)
    const clear = events.find(e => e.type === 'clear')
    assert.ok(clear, 'clear event emitted')
    assert.equal(clear.count, 2)
    assert.equal(clear.info.tSpin, 'full')
    assert.equal(clear.info.label, 'T-SPIN DOUBLE')
    assert.equal(clear.info.points, 1200)
    assert.equal(engine.b2b, true)
    assert.equal(engine.stats.tSpins, 1)
  })

  it('promotes 5th-kick (kickIndex === 4) T-Spin to FULL T-Spin Triple', () => {
    const { engine, events } = makeEngine()
    // Standard TST setup: T starts in rot 0 at (2, 15) and rotates CW (0>1) using kick #4 [-1, +2] -> (1, 17)
    fillRow(engine, 19, [2])
    fillRow(engine, 18, [2, 3])
    fillRow(engine, 17, [2])
    // Block kicks 0..3 for 0>1 from (2,15):
    // rot 1 occupies relative (1,0), (1,1), (2,1), (1,2)
    // kick 0 (0,0) -> (3,15),(3,16),(4,16),(3,17) — block (4,16)
    // kick 1 (-1,0) -> (2,15),(2,16),(3,16),(2,17) — block (3,16)
    // kick 2 (-1,-1) -> (2,14),(2,15),(3,15),(2,16) — block (3,15)
    // kick 3 (0,2) -> (3,17),(3,18),(4,18),(3,19) — (3,19) already filled by fillRow 19!
    // kick 4 (-1,2) -> (2,17),(2,18),(3,18),(2,19) — ALL OPEN!
    engine.board[16][4] = 'S'
    engine.board[16][3] = 'S'
    engine.board[15][3] = 'S'
    engine.active = { type: 'T', rot: 0, x: 2, y: 15 }
    assert.equal(engine.rotate(1), true)
    assert.equal(engine.active.x, 1)
    assert.equal(engine.active.y, 17)
    assert.equal(engine.active.rot, 1)
    const rotEv = events.find(e => e.type === 'rotate')
    assert.equal(rotEv.kickIndex, 4)
    assert.equal(rotEv.tSpin, 'full')
    engine.hardDrop()
    const clear = events.find(e => e.type === 'clear')
    assert.equal(clear.count, 3)
    assert.equal(clear.info.tSpin, 'full')
    assert.equal(clear.info.label, 'T-SPIN TRIPLE')
    assert.equal(clear.info.points, 1600)
  })

  it('detects Mini T-Spin Single when only one front corner is filled', () => {
    const { engine, events } = makeEngine()
    // T rot 0 against left wall (x=0, y=18 -> resting on floor row 19).
    // Corners of T at (0,18): TL(0,18) open, TR(2,18) filled, BL(0,20) floor, BR(2,20) floor.
    // Rotate CCW from rot 1 at (0,18) -> rot 0 at (0,18) (kick 0).
    // Front corners of rot 0: TL(0,18) open, TR(2,18) filled -> only 1 front corner, both back corners filled -> MINI!
    fillRow(engine, 19, [0, 1, 2])
    engine.board[18][2] = 'Z'
    engine.active = { type: 'T', rot: 1, x: 0, y: 17 }
    // Wait: rot 1 occupies (1,17), (1,18), (2,18) blocked! Place at rot 3 instead:
    // rot 3 at (0,18) occupies (1,18), (0,19), (1,19) -> collides with floor at y=20!
    // Use rot 1 at x=-1 (wall) -> rotates CW to rot 2? Better: wall Mini T-Spin at right wall!
    engine.board.forEach(r => r.fill(null))
    // Row 19 missing cols 7,8,9; place blocks at cols 0..6 on row 19 and (7,18)
    // T rot 0 at (7,18) occupies (8,18), (7,19), (8,19), (9,19).
    // Corners of (7,18): TL(7,18) filled, TR(9,18) open, BL(7,20) floor, BR(9,20) floor -> 3 corners, 1 front!
    // Start in rot 3 at (7,17)? Better: start in rot 1 at (7,17) -> kick 0? No, start in rot 0?
    // Start in rot 3 at (8,17): occupies (9,17), (8,18), (9,18), (9,19). Rotate CW (3>0) kick 1 [-1,0]?
    // 3>0 kicks: [0,0], [-1,0], [-1,1], [0,-2], [-1,-2].
    // With (8,18) open and (7,18) filled: from rot 3 at (8,17), kick 0 (8,17) puts rot 0 at (9,17),(8,18),(9,18),(10,18=wall!).
    // Kick 1 (-1,0) -> (7,17) puts rot 0 at (8,17),(7,18=FILLED!) -> blocked!
    // Kick 2 (-1,1) -> (7,18) puts rot 0 at (8,18),(7,19),(8,19),(9,19) -> ALL OPEN! (kick index = 2 < 4!)
    fillRow(engine, 19, [7, 8, 9])
    engine.board[18][7] = 'L'
    engine.active = { type: 'T', rot: 3, x: 8, y: 17 }
    assert.equal(engine.rotate(1), true)
    assert.equal(engine.active.x, 7)
    assert.equal(engine.active.y, 18)
    assert.equal(engine.active.rot, 0)
    assert.equal(engine.detectTSpin(), 'mini')
    engine.hardDrop()
    const clear = events.find(e => e.type === 'clear')
    assert.equal(clear.count, 1)
    assert.equal(clear.info.tSpin, 'mini')
    assert.equal(clear.info.label, 'MINI T-SPIN SINGLE')
    assert.equal(clear.info.points, 200)
  })

  it('does not count a T-piece slid or dropped into a 3-corner pocket without rotating last as a T-Spin', () => {
    const { engine, events } = makeEngine()
    // Pocket with overhang at (5,17), open path from the left so T(rot 2) slides in via move(1).
    fillRow(engine, 19, [4])
    fillRow(engine, 18, [2, 3, 4, 5])
    engine.board[17][5] = 'L'
    engine.active = { type: 'T', rot: 2, x: 2, y: 17 }
    assert.equal(engine.move(1), true) // slides into (3, 17) — 3 corners filled, but lastAction is 'move'
    assert.equal(engine.detectTSpin(), 'none')
    engine.board[18][2] = 'L' // seal col 2 so row 18 & 19 clear as regular Double
    engine.hardDrop()
    const clear = events.find(e => e.type === 'clear')
    assert.ok(clear)
    assert.equal(clear.info.tSpin, 'none')
    assert.equal(clear.info.label, 'DOUBLE')
    assert.equal(clear.info.points, 300)
  })

  it('awards 0-line T-Spin bonus without breaking an active Back-to-Back chain', () => {
    const { engine, events } = makeEngine()
    // Establish B2B first via a Quad.
    for (let r = 16; r <= 19; r++) fillRow(engine, r, [9])
    engine.board[15][0] = 'O'
    engine.active = { type: 'I', rot: 1, x: 7, y: 16 }
    engine.hardDrop()
    engine.finishClear()
    assert.equal(engine.b2b, true)

    // Now lock a 0-line Full T-Spin (rows incomplete so count === 0).
    engine.board.forEach(r => r.fill(null))
    engine.board[19][3] = 'J'
    engine.board[19][5] = 'J'
    engine.board[17][5] = 'L'
    engine.active = { type: 'T', rot: 1, x: 3, y: 17 }
    assert.equal(engine.rotate(1), true)
    assert.equal(engine.detectTSpin(), 'full')
    engine.hardDrop()
    const lockEv = events.filter(e => e.type === 'lock').at(-1)
    assert.equal(lockEv.tSpin, 'full')
    assert.equal(lockEv.points, 400)
    assert.equal(engine.b2b, true, '0-line T-Spin preserves B2B')
    assert.equal(engine.combo, -1, '0-line lock resets combo')
  })

  it('chains Back-to-Back 1.5x, accumulates Combo bonus, and awards All-Clear bonus', () => {
    const { engine, events } = makeEngine()
    // Clear 1: Quad (Tetris) -> 800, sets b2b = true, combo = 0
    for (let r = 16; r <= 19; r++) fillRow(engine, r, [9])
    engine.board[15][0] = 'O' // keep board non-empty so not All-Clear yet
    engine.active = { type: 'I', rot: 1, x: 7, y: 16 }
    engine.hardDrop()
    let clear = events.filter(e => e.type === 'clear').at(-1)
    assert.equal(clear.info.label, 'TETRIS')
    assert.equal(clear.info.b2b, false)
    assert.equal(clear.info.allClear, false)
    assert.equal(clear.info.points, 800)
    engine.finishClear()

    // Clear 2: Immediate second Quad that ALSO clears the entire board -> B2B Quad + Combo 1 + B2B Quad All-Clear!
    engine.board.forEach(r => r.fill(null))
    for (let r = 16; r <= 19; r++) fillRow(engine, r, [9])
    engine.active = { type: 'I', rot: 1, x: 7, y: 16 }
    engine.hardDrop()
    clear = events.filter(e => e.type === 'clear').at(-1)
    assert.equal(clear.info.b2b, true)
    assert.equal(clear.info.b2bCount, 1)
    assert.equal(clear.info.combo, 1)
    assert.equal(clear.info.allClear, true)
    // 800 * 1.5 (1200) + 50 * 1 (50) + 3200 (B2B Quad PC) = 4450
    assert.equal(clear.info.points, 4450)
    assert.equal(engine.stats.allClears, 1)
    assert.equal(engine.stats.quads, 2)
    engine.finishClear()

    // Clear 3: Regular Single breaks B2B, continues combo (combo = 2 -> +100)
    fillRow(engine, 19, [0, 1, 2, 3])
    engine.board[18][9] = 'J'
    engine.active = { type: 'I', rot: 0, x: 0, y: 18 }
    engine.hardDrop()
    clear = events.filter(e => e.type === 'clear').at(-1)
    assert.equal(clear.info.b2b, false)
    assert.equal(engine.b2b, false)
    assert.equal(clear.info.combo, 2)
    assert.equal(clear.info.points, 100 + 100)
    engine.finishClear()

    // Non-clearing drop resets combo to -1
    engine.active = { type: 'O', rot: 0, x: 4, y: 16 }
    engine.hardDrop()
    assert.equal(engine.combo, -1)
  })

  it('defers next piece spawn during pendingClear so high-stack clears never falsely top out', () => {
    const { engine } = makeEngine()
    // Stack filled all the way to row 0, with row 19 ready to clear!
    for (let r = 0; r < 19; r++) engine.board[r][4] = 'S'
    fillRow(engine, 19, [0, 1, 2, 3])
    engine.active = { type: 'I', rot: 0, x: 0, y: 18 }
    engine.hardDrop()
    assert.equal(engine.pendingClear.length, 1)
    assert.equal(engine.active, null, 'active piece waits for clear animation')
    assert.equal(engine.over, false)
    engine.finishClear()
    assert.equal(engine.over, false, 'row 0 shifted to row 1, so next piece spawns safely')
    assert.ok(engine.active)
  })
})

describe('Arcade modes: Classic Marathon, 40L Sprint, 2-Min Ultra', () => {
  it('Classic Marathon levels up every 10 lines with monotonically faster gravity', () => {
    const { engine } = makeEngine({ mode: 'classic' })
    const g1 = engine.gravityMs()
    engine.level = 5
    const g5 = engine.gravityMs()
    engine.level = 15
    const g15 = engine.gravityMs()
    assert.ok(g1 > g5 && g5 > g15 && g15 >= 16)
  })

  it('40L Sprint stays at level 1, wins at 40 lines after finishClear, and freezes elapsedMs', () => {
    const { engine, events } = makeEngine({ mode: 'sprint' })
    assert.equal(engine.linesLeft, SPRINT_TARGET_LINES)
    engine.tick(12_345)
    engine.lines = 39
    fillRow(engine, 19, [0, 1, 2, 3])
    engine.active = { type: 'I', rot: 0, x: 0, y: 18 }
    engine.hardDrop()
    assert.equal(engine.lines, 40)
    assert.equal(engine.linesLeft, 0)
    assert.equal(engine.level, 1, 'sprint keeps steady level 1 gravity')
    assert.equal(engine.over, false, 'bloom plays before victory triggers')
    // Ticking during final bloom must NOT add time to the completed Sprint run!
    engine.tick(280)
    assert.equal(engine.elapsedMs, 12_345)
    engine.finishClear()
    assert.equal(engine.over, true)
    assert.equal(engine.outcome, 'win')
    assert.ok(events.some(e => e.type === 'over' && e.outcome === 'win'))
  })

  it('2-Min Ultra counts down from ULTRA_DURATION_MS and ends with outcome timeup', () => {
    const { engine, events } = makeEngine({ mode: 'ultra' })
    assert.equal(engine.remainingMs, ULTRA_DURATION_MS)
    engine.tick(60_000)
    assert.equal(engine.remainingMs, 60_000)
    assert.equal(engine.over, false)
    engine.tick(60_500)
    assert.equal(engine.remainingMs, 0)
    assert.equal(engine.over, true)
    assert.equal(engine.outcome, 'timeup')
    assert.ok(events.some(e => e.type === 'over' && e.outcome === 'timeup'))
  })

  it('dangerLevel rises smoothly when blocks stack into the top rows', () => {
    const { engine } = makeEngine()
    assert.equal(engine.dangerLevel(), 0)
    engine.board[10][4] = 'T'
    assert.equal(engine.dangerLevel(), 0)
    engine.board[3][4] = 'T'
    assert.ok(engine.dangerLevel() > 0.4)
    engine.board[1][4] = 'T'
    assert.equal(engine.dangerLevel(), 1)
  })

  it('quit() ends the run cleanly with outcome quit, clears pendingClear/active, and is idempotent', () => {
    const { engine, events } = makeEngine({ mode: 'classic' })
    fillRow(engine, 19, [0, 1, 2, 3])
    engine.active = { type: 'I', rot: 0, x: 0, y: 18 }
    engine.hardDrop()
    assert.equal(engine.pendingClear.length, 1)
    engine.quit()
    assert.equal(engine.over, true)
    assert.equal(engine.outcome, 'quit')
    assert.equal(engine.active, null)
    assert.equal(engine.pendingClear.length, 0)
    assert.equal(events.filter(e => e.type === 'over').length, 1)
    assert.equal(events.find(e => e.type === 'over').outcome, 'quit')
    // Calling quit() again is a no-op.
    engine.quit()
    assert.equal(events.filter(e => e.type === 'over').length, 1)
  })
})

describe('Neon Coast stage evolution & in-key harmony', () => {
  it('defines 5 coherent stages with rising BPM and valid 16-step musical patterns', () => {
    assert.equal(STAGES.length, 5)
    for (let i = 0; i < STAGES.length; i++) {
      const s = STAGES[i]
      assert.equal(s.index, i)
      assert.ok(s.name.length > 0)
      assert.equal(s.music.bass.length, 16)
      assert.equal(s.music.arp.length, 16)
      assert.equal(s.music.lead.length, 16)
      assert.equal(s.music.kick.length, 16)
      assert.equal(s.music.snare.length, 16)
      assert.equal(s.music.hat.length, 16)
      assert.ok(s.music.chords.length === 4)
      if (i > 0) assert.ok(s.music.bpm > STAGES[i - 1].music.bpm, `stage ${i} BPM rises`)
    }
  })

  it('maps levels, sprint lines, and ultra time to evolving stages and valid MIDI notes', () => {
    assert.equal(stageIndexFor(1, 'classic'), 0)
    assert.equal(stageIndexFor(3, 'classic'), 1)
    assert.equal(stageIndexFor(9, 'classic'), 4)
    assert.equal(stageIndexFor(11, 'classic'), 0, 'cycles cleanly after stage 5')
    assert.equal(stageIndexFor(1, 'sprint', 0), 0)
    assert.equal(stageIndexFor(1, 'sprint', 16), 2)
    assert.equal(stageIndexFor(1, 'sprint', 36), 4)
    assert.equal(stageIndexFor(1, 'ultra', 0, 50_000), 2)
    assert.equal(stageIndexFor(1, 'dig', 0, 0, 0), 0)
    assert.equal(stageIndexFor(1, 'dig', 0, 0, 8), 2)
    assert.equal(stageIndexFor(1, 'dig', 0, 0, 17), 4)

    const st = stageAt(2)
    const n0 = scaleNote(st, 0)
    const n1 = scaleNote(st, 1)
    const nOct = scaleNote(st, st.music.scale.length)
    assert.ok(n1 > n0)
    assert.equal(nOct, n0 + 12)
    const chord = chordNotes(st, 1)
    assert.equal(chord.length, 4)
    assert.ok(chord[0] < chord[1] && chord[1] < chord[2] && chord[2] < chord[3])
  })
})

describe('18L Dig / Cheese Survival mode', () => {
  it('spawns 10 staggered neon garbage rows with non-repeating holes and 8 queued underground', () => {
    const { engine } = makeEngine({ mode: 'dig', seed: 99 })
    assert.equal(engine.digTotal, DIG_TARGET_LINES)
    assert.equal(engine.digCleared, 0)
    assert.equal(engine.digLeft, DIG_TARGET_LINES)
    assert.equal(engine.digQueued, DIG_TARGET_LINES - DIG_INITIAL_ROWS)
    assert.equal(engine.digFloorExposed, false)
    assert.equal(engine.zoneEnabled, false)

    // Top 10 rows empty, bottom 10 rows staggered garbage with 1 hole each.
    for (let r = 0; r < engine.rows - DIG_INITIAL_ROWS; r++) {
      assert.ok(engine.board[r].every(c => c === null), `row ${r} starts empty`)
    }
    let prevHole = -1
    for (let r = engine.rows - DIG_INITIAL_ROWS; r < engine.rows; r++) {
      const row = engine.board[r]
      const holes = row.map((c, idx) => c === null ? idx : -1).filter(i => i >= 0)
      assert.equal(holes.length, 1, `garbage row ${r} has exactly 1 hole`)
      assert.equal(row.filter(c => c === 'G').length, engine.cols - 1)
      assert.notEqual(holes[0], prevHole, `row ${r} hole staggered from previous row`)
      prevHole = holes[0]
    }
  })

  it('ignores pure player-row clears for dig progress, feeds underground rows, exposes glowing floor, and wins on row 18', () => {
    const { engine, events } = makeEngine({ mode: 'dig', seed: 123 })
    assert.equal(engine.digQueued, 8)

    // Clear a pure player row (row 9, all non-'G') -> lines increments, digLeft unchanged!
    fillRow(engine, 9, [0, 1, 2, 3], 'J')
    engine.active = { type: 'I', rot: 0, x: 0, y: 8 }
    engine.hardDrop()
    engine.finishClear()
    assert.equal(engine.lines, 1)
    assert.equal(engine.digCleared, 0)
    assert.equal(engine.digLeft, 18)
    assert.equal(engine.digQueued, 8)

    // Clear 8 garbage rows one by one to surface all underground cheese and expose the glowing floor.
    for (let i = 0; i < 8; i++) {
      // Clear bottom row (19) by filling its single hole directly via a controlled I piece on a clean top.
      const hole = engine.board[19].indexOf(null)
      assert.ok(hole >= 0)
      // Fill every row above 19 empty except keeping existing garbage rows intact:
      // Place an I piece vertically or horizontally? Simply leave row 19 missing 4 cols and drop I horizontal!
      for (let r = 0; r < 10; r++) engine.board[r].fill(null)
      // Fill row 10's hole by clearing row 10 (the top-most garbage row!).
      const topGarbageRow = engine.board.findIndex(r => r.some(c => c === 'G'))
      assert.equal(topGarbageRow, 10, `still 10 garbage rows on board at step ${i}`)
      const h = engine.board[topGarbageRow].indexOf(null)
      // Drop a horizontal I-piece cleanly on topGarbageRow by opening 4 contiguous cols including h:
      const startCol = Math.min(engine.cols - 4, Math.max(0, h))
      for (let c = startCol; c < startCol + 4; c++) engine.board[topGarbageRow][c] = null
      engine.active = { type: 'I', rot: 0, x: startCol, y: 0 }
      engine.hardDrop()
      engine.finishClear()
    }
    assert.equal(engine.digCleared, 8)
    assert.equal(engine.digLeft, 10)
    assert.equal(engine.digQueued, 0)
    assert.equal(engine.digFloorExposed, true, 'glowing floor exposed once underground queue drains')

    // Now clear the remaining 10 garbage rows down to the glowing floor.
    engine.tick(15_432)
    for (let i = 0; i < 10; i++) {
      const topGarbageRow = engine.board.findIndex(r => r.some(c => c === 'G'))
      assert.equal(topGarbageRow, 10 + i, `garbage stack shrinks row by row (${10 - i} left)`)
      const h = engine.board[topGarbageRow].indexOf(null)
      const startCol = Math.min(engine.cols - 4, Math.max(0, h))
      for (let c = startCol; c < startCol + 4; c++) engine.board[topGarbageRow][c] = null
      engine.active = { type: 'I', rot: 0, x: startCol, y: 0 }
      engine.hardDrop()
      if (i < 9) {
        engine.finishClear()
        assert.equal(engine.over, false)
      }
    }

    // Final 18th garbage row is in pendingClear; elapsedMs freezes during final bloom!
    assert.equal(engine.digCleared, 18)
    assert.equal(engine.digLeft, 0)
    assert.equal(engine.level, 1, 'dig stays at steady level 1')
    assert.equal(engine.over, false, 'bloom plays before dig victory triggers')
    engine.tick(300)
    assert.equal(engine.elapsedMs, 15_432, 'elapsedMs frozen during winning bloom')
    engine.finishClear()
    assert.equal(engine.over, true)
    assert.equal(engine.outcome, 'win')
    assert.ok(events.some(e => e.type === 'over' && e.outcome === 'win'))
  })
})

describe('Daily 40L Sprint seeded 7-bag', () => {
  it('formats UTC YYYY-MM-DD date keys and creates deterministic RNG streams', () => {
    assert.equal(dailyDateKey(new Date('2026-12-26T23:59:59Z')), '2026-12-26')
    assert.equal(dailyDateKey(new Date('2026-01-05T00:00:00Z')), '2026-01-05')
    const r1 = createSeededRng('tetris-daily:2026-12-26')
    const r2 = createSeededRng('tetris-daily:2026-12-26')
    const seq1 = Array.from({ length: 12 }, () => r1())
    const seq2 = Array.from({ length: 12 }, () => r2())
    assert.deepEqual(seq1, seq2)
  })

  it('deals the exact same valid 7-bag sequence for two players on the same date, and a different sequence on another date', () => {
    const dealPieces = (engine, n = 42) => {
      const out = []
      for (let i = 0; i < n; i++) {
        out.push(engine.active.type)
        engine.board.forEach(r => r.fill(null))
        engine.hardDrop()
        if (engine.pendingClear.length) engine.finishClear()
      }
      return out
    }

    const p1 = new TetrisEngine({ mode: 'sprint', seed: '2026-12-26' })
    const p2 = new TetrisEngine({ mode: 'sprint', seed: '2026-12-26' })
    const pNextDay = new TetrisEngine({ mode: 'sprint', seed: '2026-12-27' })

    const s1 = dealPieces(p1, 42)
    const s2 = dealPieces(p2, 42)
    const sNext = dealPieces(pNextDay, 42)

    assert.deepEqual(s1, s2, 'same date produces identical 42-piece sequence')
    assert.notDeepEqual(s1, sNext, 'different date produces distinct sequence')
    // Every 7-piece slice is still a strict 7-bag permutation.
    for (let b = 0; b < 6; b++) {
      assert.deepEqual(s1.slice(b * 7, (b + 1) * 7).sort(), [...PIECE_TYPES].sort())
    }

    // Retrying the same Daily Sprint via reset('sprint') replays the exact same opening sequence.
    p1.reset('sprint')
    assert.equal(p1.seedKey, '2026-12-26')
    assert.deepEqual(dealPieces(p1, 21), s1.slice(0, 21))

    // Switching off daily seed clears seedKey cleanly.
    p1.reset('sprint', { seed: null })
    assert.equal(p1.seedKey, null)
  })
})

describe('Neon Zone freeze-and-cascade mechanic', () => {
  it('is enabled only in Marathon & Ultra and charges from Tetrises, T-Spins, B2B and Combos', () => {
    const sprint = makeEngine({ mode: 'sprint' }).engine
    const dig = makeEngine({ mode: 'dig' }).engine
    assert.equal(sprint.zoneEnabled, false)
    assert.equal(dig.zoneEnabled, false)
    assert.equal(sprint.activateZone(), false)

    const { engine, events } = makeEngine({ mode: 'classic' })
    assert.equal(engine.zoneEnabled, true)
    assert.equal(engine.zoneCharge, 0)
    assert.equal(engine.activateZone(), false, 'cannot activate before meter fills')

    // Quad #1 -> +40 charge
    for (let r = 16; r <= 19; r++) fillRow(engine, r, [9])
    engine.board[15][0] = 'O'
    engine.active = { type: 'I', rot: 1, x: 7, y: 16 }
    engine.hardDrop()
    engine.finishClear()
    assert.equal(engine.zoneCharge, 40)

    // Quad #2 (B2B + Combo 1) -> +40 + 15 + 6 = +61 -> hits 100 & emits zoneReady!
    engine.board.forEach(r => r.fill(null))
    for (let r = 16; r <= 19; r++) fillRow(engine, r, [9])
    engine.board[15][0] = 'O'
    engine.active = { type: 'I', rot: 1, x: 7, y: 16 }
    engine.hardDrop()
    engine.finishClear()
    assert.equal(engine.zoneCharge, ZONE_MAX_CHARGE)
    assert.equal(engine.zoneReady, true)
    assert.equal(engine.stats.b2bClears, 1)
    assert.ok(events.some(e => e.type === 'zoneReady'))
  })

  it('freezes gravity & Ultra countdown for 6s, stacks an 8-line OCTRIS / 12-line DODECATRIS cascade, and detonates with All-Clear', () => {
    assert.equal(zoneClearLabel(5), 'PENTRIS')
    assert.equal(zoneClearLabel(8), 'OCTRIS')
    assert.equal(zoneClearLabel(12), 'DODECATRIS')
    assert.equal(zoneClearLabel(18), 'ASTRALTRIS')

    const { engine, events } = makeEngine({ mode: 'ultra', seed: 55 })
    engine.tick(10_000)
    const ultraBefore = engine.remainingMs
    assert.equal(ultraBefore, ULTRA_DURATION_MS - 10_000)

    // Charge and activate Neon Zone.
    engine.zoneCharge = ZONE_MAX_CHARGE
    assert.equal(engine.activateZone(), true)
    assert.equal(engine.zoneActive, true)
    assert.equal(engine.zoneCharge, 0)
    assert.equal(engine.zoneRemainingMs, ZONE_DURATION_MS)
    assert.equal(engine.stats.zoneActivations, 1)
    assert.ok(events.some(e => e.type === 'zoneStart' && e.durationMs === ZONE_DURATION_MS))

    // Gravity and lock delay are completely frozen while ticking inside Zone!
    engine.active = { type: 'O', rot: 0, x: 4, y: 2 }
    engine.tick(2000)
    assert.equal(engine.active.y, 2, 'piece floats with gravity frozen')
    assert.equal(engine.remainingMs, ultraBefore, 'Ultra run clock pauses during Neon Zone')
    assert.equal(engine.zoneRemainingMs, ZONE_DURATION_MS - 2000)

    // Stack THREE consecutive 4-line quads inside Neon Zone -> 12-line DODECATRIS!
    for (let q = 0; q < 3; q++) {
      const topPlayable = engine.rows - engine.zoneLines
      for (let r = topPlayable - 4; r < topPlayable; r++) fillRow(engine, r, [9])
      engine.active = { type: 'I', rot: 1, x: 7, y: 0 }
      engine.hardDrop()
      assert.equal(engine.pendingClear.length, 0, 'lines stay banked until Zone finishes')
      assert.equal(engine.zoneLines, (q + 1) * 4)
    }

    // Track the active piece right before detonation so we verify it is preserved in queue.
    const airborneType = engine.active.type
    // Advance remaining 4000 ms so Zone concludes and detonates all 12 rows!
    engine.tick(4000)
    assert.equal(engine.zoneActive, false)
    assert.equal(engine.pendingClear.length, 12)
    assert.equal(engine.stats.maxZoneLines, 12)

    const zoneEnd = events.find(e => e.type === 'zoneEnd')
    assert.ok(zoneEnd)
    assert.equal(zoneEnd.lines, 12)
    assert.equal(zoneEnd.label, 'DODECATRIS')

    const clearEv = events.filter(e => e.type === 'clear').at(-1)
    assert.ok(clearEv)
    assert.equal(clearEv.count, 12)
    assert.equal(clearEv.info.zone, true)
    assert.equal(clearEv.info.label, 'DODECATRIS')
    assert.equal(clearEv.info.allClear, true, 'stack above the 12 Zone rows was empty -> All-Clear!')
    assert.equal(engine.stats.allClears, 1)
    assert.ok(clearEv.info.points >= 9000, 'massive Dodecatris + All-Clear points')

    engine.finishClear()
    assert.equal(engine.pendingClear.length, 0)
    assert.equal(engine.active.type, airborneType, 'airborne piece preserved after Zone detonation')
    assert.ok(engine.board.every(row => row.every(c => c === null)), 'all 12 rows collapsed cleanly')
  })

  it('rescues a player who tops out inside Neon Zone when lines are banked instead of killing them', () => {
    const { engine } = makeEngine({ mode: 'classic', seed: 11 })
    engine.zoneCharge = ZONE_MAX_CHARGE
    assert.equal(engine.activateZone(), true)

    // Bank 4 Zone lines first.
    for (let r = 16; r <= 19; r++) fillRow(engine, r, [9])
    engine.active = { type: 'I', rot: 1, x: 7, y: 0 }
    engine.hardDrop()
    assert.equal(engine.zoneLines, 4)

    // Fill spawn zone completely so next piece spawn collides -> Zone detonates & saves the run!
    for (let r = 0; r < 4; r++) fillRow(engine, r, [9])
    engine.active = { type: 'O', rot: 0, x: 4, y: -1 }
    engine.hardDrop()
    assert.equal(engine.over, false, 'Zone detonation rescues player from topout')
    assert.equal(engine.zoneActive, false)
    assert.equal(engine.pendingClear.length, 4)
    engine.finishClear()
    assert.equal(engine.over, false)
    assert.ok(engine.active, 'next piece spawns cleanly after Zone clears space')
  })
})
