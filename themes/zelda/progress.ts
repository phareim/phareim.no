/**
 * Quest progress, readable from a live GameState or a stored save — the
 * pause screen's QUEST line and the Hangar's adventure row share it — and
 * the rule for merging this browser's save with the copy on the player's
 * profile. Pure: no DOM, no Vue.
 */
import type { GameState, Inventory, SaveData } from './types'

/**
 * The quest as twelve milestones, in the order the hints suggest. The Shrine
 * road is open from the start (2026-10-01), so the Static King (steps 7–10)
 * and the Gate in the Deep Lab (2–6) can be done in either order.
 */
const STEPS: Array<{ short: string; hint: string }> = [
  { short: 'THE BLADE', hint: "OPEN THE CHEST BY THE KEEPER'S HUT." },
  { short: 'THE BOMB BAG', hint: 'SEARCH WHISPER WOODS, NORTH OF HOME, FOR SOMETHING THAT GOES BOOM.' },
  { short: 'THE WILDWOOD', hint: 'CUT WEST INTO THE WILDWOOD. SOMEONE HIDES IN THE BRAMBLES. MOSSA KNOWS WHAT SHE LIKES.' },
  { short: 'THE HOOK', hint: 'THE LAB IS NORTH OF THE CAMP. THE DOOR IS BLOCKED AND THE POWER IS OUT.' },
  { short: 'MISTRAL', hint: "THE BIG KEY IS IN THE LAB'S COOLANT VAULT. MISTRAL WAITS NORTH OF THE HUB." },
  { short: 'THE ARC BLADE', hint: 'CROSS THE RAVINE TO THE DEEP LAB. THE VAULT LISTENS FOR A WORD.' },
  { short: 'GEMINI', hint: 'FIND THE STAIRS UNDER THE VINES. GEMINI GUARDS THE GATE. SHUT IT.' },
  { short: 'THE RUBBLE', hint: 'BLAST THE RUBBLE AT THE NORTH END OF THE HOLLOW GRAVES. THE SHRINE IS BEHIND IT.' },
  { short: 'THE DISC', hint: "FIND THE SHRINE'S TREASURE. KEYS OPEN THE WAY WEST OF THE GREAT HALL." },
  { short: 'THE BIG KEY', hint: 'A KNIGHT GUARDS THE BIG KEY, NORTH OF THE CRYSTAL ROOM.' },
  { short: 'THE STATIC KING', hint: 'OPEN THE GREAT DOOR AND FACE THE STATIC KING.' },
  { short: 'THE SUN PRISM', hint: 'CLAIM THE SUN PRISM.' },
]

export const QUEST_STEPS = STEPS.length

const SHRINE_FIRST = 7
const KING = 10
const GATE = 6
const PRISM = 11

/** The two rubble tiles ('R') blocking the Shrine entrance in Hollow Graves (`overworld.ts`, row 4 cols 97-98). */
const SHRINE_RUBBLE_FLAGS = new Set(['bomb:overworld:513', 'bomb:overworld:514'])

/** Which of the twelve are done. The prism needs the king down and the Gate shut. */
function doneSteps(inv: Inventory, flags: readonly string[], mapId: string): boolean[] {
  const has = (f: string) => flags.includes(f)
  const king = has('boss')
  const inShrine = mapId === 'shrine' || flags.some(f => SHRINE_RUBBLE_FLAGS.has(f))
  return [
    inv.sword,
    inv.bombBag,
    has('luna'),
    inv.hook,
    has('mistral'),
    inv.arc,
    has('gateShut'),
    // Being inside the shrine means the rubble is behind you.
    inShrine || inv.disc || inv.bigKey || king,
    inv.disc || king,
    inv.bigKey || king,
    king,
    inv.prism,
  ]
}

/** Steps done, 0..QUEST_STEPS (12 only once the prism is taken). */
export function questStep(inv: Inventory, flags: readonly string[], mapId: string): number {
  return doneSteps(inv, flags, mapId).filter(Boolean).length
}

/**
 * What to do next, as an index into the twelve. The blade and bombs come first; after that, the Shrine (Act 1, where
 * beating the Static King also unlocks Side B) comes first unless the player has already started the Wildwood road.
 */
export function questNext(inv: Inventory, flags: readonly string[], mapId: string): number {
  const done = doneSteps(inv, flags, mapId)
  if (!done[0]) return 0
  if (!done[1]) return 1
  const wildwoodStarted = !done[SHRINE_FIRST] && (done[2] || done[3] || done[4] || done[5] || done[6])
  const order = wildwoodStarted
    ? [2, 3, 4, 5, GATE, SHRINE_FIRST, 8, 9, KING, PRISM]
    : [SHRINE_FIRST, 8, 9, KING, 2, 3, 4, 5, GATE, PRISM]
  return order.find(i => !done[i]) ?? QUEST_STEPS
}

/** The hint for a `questNext` index; past the last, for a hero who has the prism. `quiet`: the Paperwood is done with (`pw.done`). */
export function questHint(next: number, quiet = false): string {
  return STEPS[next]?.hint ?? (quiet
    ? 'THE PAPERWOOD IS QUIET NOW. THE SUN SETS WHEN IT LIKES.'
    : 'THE SUN HAS SET. NORTH OF WHISPER WOODS THE TREES STILL RUSTLE: THE PAPERWOOD.')
}

/** The Paperwood and what lies under it. */
const WOOD_MAPS = new Set(['paperwood', 'bindery', 'spine', 'understory'])
const TRACK_FLAGS = ['item:trackBoots', 'item:trackEngine', 'item:trackSteel', 'item:trackVoice']

/** He has fallen and nobody has seen how it ended: the game was closed on the way through. Walking into THE MACHINE plays it. */
const endingOwed = (flags: Readonly<Record<string, unknown>>) => !!flags['under.overdub'] && !flags['pw.done']

/** What is left in the wood, for one who has walked into it; null once it is quiet. Where, never how, and none of it is asked of anybody: it is no milestone. */
export function woodHint(flags: Readonly<Record<string, unknown>>): string | null {
  if (flags['pw.done'] || !flags['seen:paperwood']) return null
  if (endingOwed(flags)) return 'HE IS DOWN. IT HAS GONE QUIET IN THE MACHINE, AT THE BOTTOM OF THE WOOD, AND SOMEBODY IS WAITING TO BE LET UP.'
  if (flags['under.machine']) return "HE IS UP. HE HAS EXCELLENT MANNERS, AND SOMEBODY ELSE'S FACE."
  if (!flags['item:pencil']) return 'SLACK TAPE EVERYWHERE, AND NOTHING TO WIND IT WITH. SOMEBODY DROPPED A PENCIL WHERE THE WRITING STOPS.'
  const have = TRACK_FLAGS.filter(f => flags[f]).length
  if (have === TRACK_FLAGS.length) return 'FOUR TAPES, FOUR PINS. THE MACHINE IS AT THE BOTTOM OF THE WOOD, AND SO IS HE.'
  if (!flags['item:trackBoots']) return 'SOMETHING IS RUNNING ROUND THE TAKE-UP REEL. FIVE PAIRS OF IT.'
  return `SOMEBODY CUT ONE NIGHT INTO FOUR. YOU HAVE ${['', 'ONE', 'TWO', 'THREE'][have]}. THE REST LIES UNDER THE WOOD.`
}

/**
 * What lies past the coast, for a hero with the B-Side who has not been there yet: the way out of the coast and the
 * Wildwood (the gates, `world/gates.ts`). Where, never how.
 */
export const LANDS_HINT = 'BEYOND: THE PAPERWOOD, NORTH OF WHISPER WOODS.'
/** About what the pause screen's QUEST box holds (four lines of the pixel font). */
export const QUEST_ROOM = 140

export interface QuestSummary {
  step: number
  /** What the player is after now. */
  goal: string
  hearts: number
  elapsed: number
}

export function summarizeSave(save: SaveData): QuestSummary {
  const step = questStep(save.inv, save.flags, save.map)
  const next = questNext(save.inv, save.flags, save.map)
  return {
    step,
    goal: STEPS[Math.min(next, QUEST_STEPS - 1)]!.short,
    hearts: Math.floor(save.maxHp / 2),
    elapsed: save.elapsed,
  }
}

/**
 * The same summary from a save as the API hands it back, for pages that
 * should not load the engine (the Hangar). Loose checks only: anything odd
 * gives null, and the game's own parseSave stays the judge on load.
 */
export function summarizeRaw(raw: unknown): QuestSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const inv = r.inv as Inventory | undefined
  if (!inv || typeof inv !== 'object' || typeof r.map !== 'string') return null
  if (!Array.isArray(r.flags) || typeof r.maxHp !== 'number' || typeof r.elapsed !== 'number') return null
  return summarizeSave({ inv, flags: r.flags.filter((f): f is string => typeof f === 'string'), map: r.map, maxHp: r.maxHp, elapsed: r.elapsed } as SaveData)
}

export function formatPlayTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

// ---------------------------------------------------------------------------
// Merging with the profile copy
// ---------------------------------------------------------------------------

/** The profile's copy, as `/api/save` returns it (data unparsed). */
export interface RemoteSave {
  data: unknown | null
  savedAt: number
  best: number | null
  clears: number
}

export type SyncAction =
  /** The profile is newer: take its save (or its "no run", after a win or new game there). */
  | { kind: 'pull'; save: SaveData | null }
  /** This browser is newer or the profile has nothing: send ours. */
  | { kind: 'push'; save: SaveData | null; savedAt: number }
  | { kind: 'none' }

/**
 * Newest write wins. `localAt` is this browser's last write — the save's
 * own `savedAt`, or the moment it was cleared (new game, win). Saves from
 * before profile sync have no `savedAt` and count as the oldest possible.
 * `remoteData` is the profile's save already run through `parseSave`.
 */
export function reconcile(
  local: SaveData | null,
  localAt: number,
  remote: RemoteSave | null,
  remoteData: SaveData | null,
): SyncAction {
  if (!remote) return local || localAt > 0 ? { kind: 'push', save: local, savedAt: localAt } : { kind: 'none' }
  if (remote.savedAt > localAt) {
    // A profile copy this build cannot read never replaces a readable local save.
    if (remote.data !== null && !remoteData) return local ? { kind: 'push', save: local, savedAt: localAt } : { kind: 'none' }
    return { kind: 'pull', save: remoteData }
  }
  if (localAt > remote.savedAt) return { kind: 'push', save: local, savedAt: localAt }
  return { kind: 'none' }
}

/**
 * The pause screen's QUEST line for a live game: the hint for the next step (or back to a dropped B-Side left behind
 * after a boss), and (B-Side in hand, the Paperwood not walked into yet) where that lies, when both fit the box. In the
 * wood, and once the quest is over, what is left in it; wherever they are, when its ending is still to be seen.
 */
export function objective(s: GameState): string {
  const flags = Object.keys(s.flags)
  const next = questNext(s.inv, flags, s.map.id)
  const wood = next >= QUEST_STEPS || WOOD_MAPS.has(s.map.id) || endingOwed(s.flags) ? woodHint(s.flags) : null
  if (wood) return wood
  if ((s.flags.boss === true || s.flags.gateShut === true) && s.flags['item:cassette'] !== true) {
    if (s.flags.boss === true && s.flags.gateShut === true) {
      return 'THE B-SIDE STILL LIES WHERE THE KING FELL, OR BY THE GATE UNDER THE DEEP LAB.'
    }
    return s.flags.boss === true
      ? 'THE STATIC KING DROPPED SOMETHING ON THE SHRINE FLOOR. GO BACK FOR THE B-SIDE.'
      : 'THE SEALED GATE SPAT SOMETHING OUT UNDER THE DEEP LAB. GO BACK FOR THE B-SIDE.'
  }
  const hint = questHint(next, s.flags['pw.done'] === true)
  const away = s.flags['item:cassette'] === true && next < QUEST_STEPS && !s.flags['seen:paperwood']
  return away && hint.length + 1 + LANDS_HINT.length <= QUEST_ROOM ? `${hint} ${LANDS_HINT}` : hint
}
