/**
 * S10 — TWO WHO KEEP THE TIME (`docs/games/neon-shrine-offers.md`):
 * Pure time-of-day predicate (`hourIn`) and the living dusk sword practice outside Mossa's cottage on Wildwood Shore.
 *
 * Kept in its own small pure module (zero imports from `world/*` or `audio.ts`) so `world/wildwood.ts` stays untouched
 * for co-op harmony and `dungeons' chunk` grows by 0 B. `engine/map.ts` injects the two Wildwood Shore dusk marks into
 * `buildInfo('wildwood')`, and `engine/day.ts` drives their living `ELEVEN` choreography in sync with `music.ts:duskBlades`.
 */
import type { Cond, EntDef, GameState, GhostTrack, Npc } from '../types'

/** Seconds in a full day (matches `DAY_LENGTH` in `engine/day.ts`). */
const FULL_DAY = 720

/** Seconds in one 16th-note step of the Paperwood's eleven-second phrase (`NIGHT_BPM = 960 / 11`). */
const ELEVEN_STEP = 11 / 64

/**
 * The sixteen note onsets (16th-note indices in `0..63`) of `ELEVEN` (`audio.ts:206`):
 *   bar 0: C5(0) G4(6) C5(8) D5(11) Eb5(12)
 *   bar 1: Eb5(16) C5(22) Eb5(24) F5(27) Ab5(28)
 *   bar 2: G5(32) F5(36) Eb5(38) F5(40) C5(44)
 *   bar 3: D5(48) (held to the final lock)
 */
export const ELEVEN_STROKES: readonly number[] = [
  0, 6, 8, 11, 12,
  16, 22, 24, 27, 28,
  32, 36, 38, 40, 44,
  48,
]

/**
 * Shared post-gifts gate for Alma & Mossa's dusk practice (`0..60` s of dusk).
 * Matches `world/interiors.ts`'s kitchen Mossa `hide` identically so zero cloning occurs and every gift/greeting
 * remains reachable at every hour of the day.
 */
export const DUSK_DUEL_FLAGS = [
  'item:prism',
  'pw.done',
  'pw.home',
  'pw.alma.met',
  'got:mossa:waffle',
  'got:mossa:heartPiece',
] as const

/** Condition holding during dusk `0..60` once every Mossa/Alma gift & first greeting is complete. */
export const DUSK_DUEL_COND: Cond = { flags: [...DUSK_DUEL_FLAGS], hour: [0, 60] }

/**
 * True when `daytime` falls inside `[from, to)` modulo `len` (default 720 s).
 * Wraps cleanly when `from > to` (e.g. `[700, 40]`), and is always `false` while `daytime === null` (before the Prism).
 */
export function hourIn(daytime: number | null, range: readonly [number, number], len = FULL_DAY): boolean {
  if (daytime === null) return false
  const t = ((daytime % len) + len) % len
  const from = ((range[0] % len) + len) % len
  const to = ((range[1] % len) + len) % len
  if (from === to) return true
  return from < to ? t >= from && t < to : t >= from || t < to
}

/** True when an NPC definition depends on the clock (`hour` in `when` or `hide`). */
export function hasHourCond(e: Extract<EntDef, { t: 'npc' }>): boolean {
  return (!!e.when && 'hour' in e.when) || (!!e.hide && 'hour' in e.hide)
}

/**
 * Wildwood Shore open lawn (`(74, 35)` and `(77, 35)`), clear of Mossa's door `(72, 32)`, stationary Alma `'Å'` `(76, 34)`,
 * and Alma's woodpile `'ǿ'` `(78, 34)`. Both hide on Side B (`view: 'iso'`) so living folk never collide with Side B.
 */
export const DUSK_ALMA_HOME = { x: 74.5, y: 35.5 } as const
export const DUSK_MOSSA_HOME = { x: 77.5, y: 35.5 } as const

export function wildwoodDuskMarks(): Array<{ x: number; y: number; ent: Extract<EntDef, { t: 'npc' }> }> {
  return [
    {
      x: 74,
      y: 35,
      ent: {
        t: 'npc',
        id: 'alma.dusk',
        look: 'alma',
        dir: 'right',
        when: { flags: [...DUSK_DUEL_FLAGS], hour: [0, 60] },
        hide: { view: 'iso' },
        talk: [
          { when: { hour: [0, 11] }, lines: ['ALMA: ONE, TWO, AND YOU ARE LATE. AGAIN.'] },
          { lines: ['ALMA: ELEVEN SECONDS. SHE STILL DROPS HER LEFT.'] },
        ],
      },
    },
    {
      x: 77,
      y: 35,
      ent: {
        t: 'npc',
        id: 'mossa.dusk',
        look: 'mossa',
        dir: 'left',
        when: { flags: [...DUSK_DUEL_FLAGS], hour: [0, 60] },
        hide: { view: 'iso' },
        talk: [
          { when: { hour: [0, 11] }, lines: ['MOSSA: NOT NOW, DEAR! SHE ONLY COUNTS TO ELEVEN.'] },
          { lines: ['MOSSA: MY KNEES ARE FINE, DEAR. WAFFLES IN A MINUTE.'] },
        ],
      },
    },
  ]
}

/** How long a sword stroke holds the `'cut'` pose before settling back into `'guard'` (s). */
const CUT_HOLD = 0.14

/** Build the two living `GhostTrack` reels across the eleven seconds of `ELEVEN` (0..11 s). */
function buildDuelTracks(): readonly [GhostTrack, GhostTrack] {
  const almaKeys: GhostTrack['keys'] = []
  const mossaKeys: GhostTrack['keys'] = []
  const y = DUSK_ALMA_HOME.y
  // Slight footwork drift across the four open lawn tiles (`74.5..77.5`), never overlapping.
  for (let i = 0; i < ELEVEN_STROKES.length; i++) {
    const t = ELEVEN_STROKES[i]! * ELEVEN_STEP
    const final = i === ELEVEN_STROKES.length - 1
    const almaStrikes = final || i % 2 === 0
    const mossaStrikes = final || i % 2 === 1
    const shift = final ? 0 : Math.sin(i * 0.9) * 0.28
    const ax = final ? 75.55 : almaStrikes ? 75.35 + shift : 74.95 + shift
    const mx = final ? 76.45 : mossaStrikes ? 76.65 + shift : 77.05 + shift
    almaKeys.push({ t, x: ax, y, dir: 'right', pose: almaStrikes ? 'cut' : 'guard' })
    mossaKeys.push({ t, x: mx, y, dir: 'left', pose: mossaStrikes ? 'cut' : 'guard' })
    const nextT = i + 1 < ELEVEN_STROKES.length ? ELEVEN_STROKES[i + 1]! * ELEVEN_STEP : 10.35
    const recover = final ? 10.35 : Math.min(t + CUT_HOLD, nextT - 0.02)
    if (recover > t + 0.01) {
      almaKeys.push({ t: recover, x: final ? DUSK_ALMA_HOME.x : ax - 0.18, y, dir: 'right', pose: 'guard' })
      mossaKeys.push({ t: recover, x: final ? DUSK_MOSSA_HOME.x : mx + 0.18, y, dir: 'left', pose: 'guard' })
    }
  }
  // Settle cleanly back to home guard spots at the end of the eleven-second phrase.
  almaKeys.push({ t: 11, x: DUSK_ALMA_HOME.x, y, dir: 'right', pose: 'guard' })
  mossaKeys.push({ t: 11, x: DUSK_MOSSA_HOME.x, y, dir: 'left', pose: 'guard' })
  return [
    { id: 'alma.dusk', look: 'alma', keys: almaKeys },
    { id: 'mossa.dusk', look: 'mossa', keys: mossaKeys },
  ]
}

export const DUSK_DUEL_TRACKS: readonly [GhostTrack, GhostTrack] = buildDuelTracks()

/** Sample a track linearly at `t` inside `[0, 11]`. */
function sampleTrack(track: GhostTrack, t: number): { x: number; y: number; dir: Npc['dir']; pose?: string } {
  const k = track.keys
  let i = k.length - 1
  while (i > 0 && k[i]!.t > t) i--
  const a = k[i]!
  const b = k[i + 1]
  const p = b && b.t > a.t && t > a.t ? (t - a.t) / (b.t - a.t) : 0
  return {
    x: a.x + ((b?.x ?? a.x) - a.x) * p,
    y: a.y + ((b?.y ?? a.y) - a.y) * p,
    dir: a.dir,
    pose: a.pose,
  }
}

/**
 * Sync Alma & Mossa's living dusk practice NPCs to `s.daytime`:
 * - `0 <= t < 11`: active sixteen-stroke `ELEVEN` sword practice synced to `music.ts:duskBlades`
 * - `11 <= t < 60`: standing at their marks catching breath in `'guard'` stance (zero silent slashing!)
 * - `t >= 60` (still on screen waiting to leave out of sight): blades put down (`pose: undefined`)
 */
export function stepDuskDuel(s: GameState): void {
  if (s.map.id !== 'wildwood' || s.daytime === null || s.view !== 'flat') return
  const alma = s.map.npcs.find(n => n.id === 'alma.dusk')
  const mossa = s.map.npcs.find(n => n.id === 'mossa.dusk')
  if (!alma && !mossa) return
  const t = ((s.daytime % FULL_DAY) + FULL_DAY) % FULL_DAY
  if (t < 11) {
    if (alma) {
      const p = sampleTrack(DUSK_DUEL_TRACKS[0], t)
      alma.x = p.x; alma.y = p.y; alma.dir = p.dir; alma.pose = p.pose
    }
    if (mossa) {
      const p = sampleTrack(DUSK_DUEL_TRACKS[1], t)
      mossa.x = p.x; mossa.y = p.y; mossa.dir = p.dir; mossa.pose = p.pose
    }
    return
  }
  const restPose = t < 60 ? 'guard' : undefined
  if (alma) {
    alma.x = DUSK_ALMA_HOME.x; alma.y = DUSK_ALMA_HOME.y; alma.dir = 'right'; alma.pose = restPose
  }
  if (mossa) {
    mossa.x = DUSK_MOSSA_HOME.x; mossa.y = DUSK_MOSSA_HOME.y; mossa.dir = 'left'; mossa.pose = restPose
  }
}
