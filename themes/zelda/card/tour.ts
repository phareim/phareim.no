/**
 * P5 — THE TEST CARD (`docs/games/neon-shrine-offers.md`):
 * Pure borrowed save (`CARD_SAVE`) and deterministic 8-station tour specification + waypoint steering.
 *
 * Zero DOM, zero localStorage, zero network imports — keeps `world/core.ts` and `/` completely untouched
 * until Wave 7 wires `TestCard.vue`, `card/meter.ts`, `card/run.ts`, and `scripts/zelda-lab/card.mjs`.
 */
import type { Dir, Input, Inventory, SaveData, Vec } from '../types'
import { NO_INPUT, SAVE_VERSION } from '../types'

/** Full-kit borrowed save used only while the DEV MODE Test Card runs (never persisted to storage or wallet). */
const CARD_INV: Inventory = {
  sword: true,
  bombBag: true,
  bombs: 20,
  disc: true,
  bits: 0,
  keys: 2,
  bigKey: true,
  pieces: 0,
  selected: 'disc',
  prism: true,
  hook: true,
  arc: true,
  echo: true,
  stomp: true,
  bigBag: true,
  shrooms: 0,
  keyrings: { lab1: 2, deep: 2, understory: 2 },
  arts: ['hop'],
  moves: { triple: 2, whirl: 2, flip: 2, backflip: 2 },
}

export const CARD_SAVE: Readonly<SaveData> = Object.freeze({
  v: SAVE_VERSION,
  map: 'overworld',
  entry: 'start',
  hp: 20,
  maxHp: 20,
  inv: Object.freeze({
    ...CARD_INV,
    keyrings: Object.freeze({ ...CARD_INV.keyrings }),
    arts: Object.freeze([...(CARD_INV.arts ?? [])]),
    moves: Object.freeze({ ...(CARD_INV.moves ?? {}) }),
  }) as Inventory,
  flags: Object.freeze([
    'item:sword', 'item:bombBag', 'item:disc', 'item:bigKey', 'item:prism',
    'item:hook', 'item:arc', 'item:echo', 'item:stomp', 'item:pencil', 'item:bigBag',
    'item:cassette', 'item:artHop',
    'boss', 'miniboss', 'luna', 'mistral', 'gemini', 'gateShut',
    'seen:overworld', 'seen:wildwood', 'seen:paperwood', 'seen:shrine', 'seen:understory',
    'bomb:overworld:513', 'bomb:overworld:514',
    'deck.leader', 'deck.label', 'deck.window',
  ]) as unknown as string[],
  rng: 1986,
  elapsed: 600,
  day: 0,
})

/** Clone `CARD_SAVE` into a fresh mutable copy so a test-card run never mutates the shared constant. */
export function cloneCardSave(): SaveData {
  return {
    ...CARD_SAVE,
    inv: {
      ...CARD_SAVE.inv,
      keyrings: { ...CARD_SAVE.inv.keyrings },
      arts: [...(CARD_SAVE.inv.arts ?? [])],
      moves: { ...(CARD_SAVE.inv.moves ?? {}) },
    },
    flags: [...CARD_SAVE.flags],
  }
}

export type StationAction =
  | { kind: 'stand'; sec: number }
  | { kind: 'walk'; to: Vec; sec: number }
  | { kind: 'swing'; count: number }
  | { kind: 'push'; dx: number; dy: number; sec: number }
  | { kind: 'warp'; at: Vec; dir?: Dir }
  | { kind: 'flip'; to: 'iso' | 'flat'; hold: number }

export interface CardStation {
  /** 1-based station number (`1..8`). */
  index: number
  id: string
  /** Canonical uppercase area/place label for `STATION N OF 8 - <LABEL>`. */
  label: string
  map: string
  /** Starting tile position (null = stay at map's default `start` entry on the terrace). */
  at: Vec | null
  /** Whether to start on the front page terrace (`k = 1`). */
  terrace?: boolean
  /** Seconds to settle after `enterMap` before recording frame times. */
  settleSec: number
  /** Whether this station also runs the headroom multi-draw room probe (`x2`, `x3`, `x4`). */
  roomProbe?: boolean
  /** Whether this station runs the channel sweep (`mult` 3/2, DPR 3/2, lamps 6/3). */
  channelProbe?: boolean
  steps: readonly StationAction[]
}

/** Eight deterministic 1-minute benchmark stations from `docs/games/neon-shrine-offers.md` §P5.3. */
export const CARD_STATIONS: readonly CardStation[] = [
  {
    index: 1, id: 'terrace', label: 'THE TERRACE', map: 'overworld', at: null, terrace: true, settleSec: 0,
    steps: [{ kind: 'stand', sec: 3 }],
  },
  {
    index: 2, id: 'square', label: 'THE SQUARE', map: 'overworld', at: { x: 20.5, y: 17.5 }, settleSec: 1, roomProbe: true,
    steps: [
      { kind: 'walk', to: { x: 24.5, y: 15.5 }, sec: 3 },
      { kind: 'walk', to: { x: 20.5, y: 17.5 }, sec: 3 },
    ],
  },
  {
    index: 3, id: 'woods', label: 'WHISPER WOODS', map: 'overworld', at: { x: 46.5, y: 9.5 }, settleSec: 1,
    steps: [
      { kind: 'stand', sec: 3 },
      { kind: 'walk', to: { x: 44.5, y: 9.5 }, sec: 3 },
    ],
  },
  {
    index: 4, id: 'camp', label: 'THE CAMP', map: 'wildwood', at: { x: 50.5, y: 38.5 }, settleSec: 1, roomProbe: true, channelProbe: true,
    steps: [
      { kind: 'walk', to: { x: 46, y: 38.5 }, sec: 2.5 },
      { kind: 'walk', to: { x: 50.5, y: 38.5 }, sec: 2.5 },
      { kind: 'swing', count: 2 },
    ],
  },
  {
    index: 5, id: 'paperwood', label: 'THE PAPERWOOD', map: 'paperwood', at: { x: 46.5, y: 53.5 }, settleSec: 1,
    steps: [
      { kind: 'walk', to: { x: 51.5, y: 53.5 }, sec: 2.5 },
      { kind: 'swing', count: 3 },
    ],
  },
  {
    index: 6, id: 'shrine', label: 'THE NEON SHRINE', map: 'shrine', at: { x: 37.3, y: 28.5 }, settleSec: 1,
    steps: [
      // Push the block at (38,28) east twice: (38,28) -> (39,28) -> (40,28), then jump to CRYSTAL and strike (11,30).
      { kind: 'push', dx: 1, dy: 0, sec: 0.65 },
      { kind: 'stand', sec: 0.25 },
      { kind: 'push', dx: 1, dy: 0, sec: 0.65 },
      { kind: 'stand', sec: 0.3 },
      { kind: 'warp', at: { x: 10.35, y: 30.5 }, dir: 'right' },
      { kind: 'swing', count: 2 },
    ],
  },
  {
    index: 7, id: 'understory', label: 'THE UNDERSTORY', map: 'understory', at: { x: 26, y: 17.5 }, settleSec: 1, roomProbe: true,
    steps: [
      { kind: 'walk', to: { x: 22, y: 17.5 }, sec: 2.5 },
      { kind: 'walk', to: { x: 26, y: 17.5 }, sec: 2.5 },
    ],
  },
  {
    index: 8, id: 'flip', label: 'THE SQUARE', map: 'overworld', at: { x: 20.5, y: 17.5 }, settleSec: 1,
    steps: [
      { kind: 'flip', to: 'iso', hold: 1.5 },
      { kind: 'flip', to: 'flat', hold: 1.5 },
    ],
  },
]

/** Format canonical broadcast station progress line (ASCII hyphen, pixel-font safe). */
export function stationBanner(st: CardStation): string {
  return `STATION ${st.index} OF ${CARD_STATIONS.length} - ${st.label}`
}

/**
 * Compute deterministic `Input` steering `pos` toward `target` (stops within `arrive` tiles).
 * Matches `walkInput` style so slow and fast devices traverse the exact same waypoints.
 */
export function guideInput(pos: Vec, target: Vec, arrive = 0.25): { input: Input; arrived: boolean } {
  const dx = target.x - pos.x
  const dy = target.y - pos.y
  const d = Math.hypot(dx, dy)
  if (d <= arrive) return { input: NO_INPUT, arrived: true }
  return {
    input: { ...NO_INPUT, move: { x: dx / d, y: dy / d } },
    arrived: false,
  }
}
