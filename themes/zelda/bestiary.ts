/**
 * The Monster Book's catalog (`BOOK` page in the Esc-menu): every monster and boss a map of
 * Neon Shrine holds (a kind on no map has no row; what a save has counted of it stays in the save), ordered by region and progression, with spoiler-free character & place lore in uppercase pixel-font letters,
 * canonical sprite keys and boss `once`-flag
 * backfill so veteran saves immediately reflect bosses already defeated.
 *
 * Pure data & helpers — zero DOM, zero dungeon-chunk imports.
 */
import type { BestiaryId } from './kills'
export { bestiaryKeyOf, cleanKills, type BestiaryId } from './kills'

export interface BestiaryEntry {
  id: BestiaryId
  name: string
  boss: boolean
  /** Canonical sprite key in `SPRITES`. */
  sprite: string
  /** Where it dwells (uppercase pixel-font text). */
  habitat: string
  /** Short evocative character & place note (never spoils boss or puzzle mechanics). */
  flavor: string
  /** Boss/miniboss `once` flags used to backfill veteran saves that predate kill tracking. */
  once?: readonly string[]
}

export const BESTIARY: readonly BestiaryEntry[] = [
  // ---- Regular Monsters ------------------------------------------------
  { id: 'blob', name: 'NEON BLOB', boss: false, sprite: 'blob_0', habitat: 'HOME GLADE & SHRINE', flavor: 'A SOFT JELLY OF SPILT NEON THAT HOPS AFTER ANYTHING WARM.' },
  { id: 'bat', name: 'CAVE BAT', boss: false, sprite: 'bat_0', habitat: 'SHRINE & CAVE', flavor: 'SWOOPS IN NERVOUS LOOPS FROM SHADOWED RAFTERS AND RUINED ARCHES.' },
  { id: 'dasher', name: 'WIRE VIPER', boss: false, sprite: 'dasher_down_0', habitat: 'WHISPER WOODS', flavor: 'COILS STILL IN THE BRUSH UNTIL SOMETHING CROSSES ITS LINE.' },
  { id: 'spitter', name: 'SPORE SPITTER', boss: false, sprite: 'spitter_down_0', habitat: 'CROSSROADS & LAKE', flavor: 'POPS FROM THE UNDERGROWTH TO SPIT BRIGHT PELLETS DOWN THE PATH.' },
  { id: 'zapper', name: 'VOLT JELLY', boss: false, sprite: 'zapper_0', habitat: 'HOLLOW GRAVES', flavor: 'A HUMMING SPARK THAT DRIFTS ABOVE OLD WIRES AND DAMP STONE.' },
  { id: 'skull', name: 'HOPPING SKULL', boss: false, sprite: 'skull_0', habitat: 'THE NEON SHRINE', flavor: 'CLATTERS LIGHTLY OVER TILES AND SKIPS OUT OF REACH.' },
  { id: 'hound', name: 'STATIC HOUND', boss: false, sprite: 'hound_down_0', habitat: 'WILDWOOD & LABS', flavor: 'A RESTLESS PACK STALKER WHOSE COAT CRACKLES WITH RADIO HISS.' },
  { id: 'drone', name: 'LAB DRONE', boss: false, sprite: 'drone_0', habitat: 'THE DEEP LAB', flavor: 'HOVERS ALONG OLD TEST CORRIDORS, SWEEPING WITH A RED LENS.' },
  { id: 'crab', name: 'NEON CRAB', boss: false, sprite: 'crab_0', habitat: 'MIRROR LAKE', flavor: 'SCUTTLES SIDEWAYS ALONG THE WATERLINE WITH BRIGHT CORAL CLAWS.' },
  { id: 'wisp', name: 'GLOOM WISP', boss: false, sprite: 'wisp_0', habitat: 'THE WOODS', flavor: 'A STRAY LANTERN SPIRIT THAT DRIFTS BETWEEN PINES AFTER DUSK.' },
  { id: 'wraith', name: 'HOLLOW WRAITH', boss: false, sprite: 'wraith_0', habitat: 'HOLLOW GRAVES', flavor: 'A TATTERED SHADE THAT SLIPS THROUGH STONE LIKE COLD MIST.' },
  { id: 'toad', name: 'MIRE TOAD', boss: false, sprite: 'toad_0', habitat: 'THE WILDWOOD', flavor: 'SQUATS AMONG THE REEDS WITH GOLD EYES AND A LONG REACH.' },
  { id: 'boar', name: 'BRIAR BOAR', boss: false, sprite: 'boar_0', habitat: 'THE WILDWOOD', flavor: 'BRISTLED WITH MOSS AND SHORT OF TEMPER ON NARROW TRAILS.' },
  { id: 'glitch', name: 'STATIC GLITCH', boss: false, sprite: 'glitch_0', habitat: 'THE LABS', flavor: 'A TEAR IN THE SIGNAL THAT BLINKS OUT AND APPEARS SOMEWHERE ELSE.' },
  { id: 'coil', name: 'SPARK COIL', boss: false, sprite: 'coil_0', habitat: 'THE LABS', flavor: 'A DRIFTING COPPER TURRET WRAPPED IN LIVE BLUE ARCS.' },
  { id: 'floater', name: 'GLOW FLOATER', boss: false, sprite: 'floater_0', habitat: 'THE DEEP LAB', flavor: 'A LUMINOUS CAVERN JELLYFISH DRIFTING OVER BOTTOMLESS SHAFTS.' },
  { id: 'silverfish', name: 'SILVERFISH', boss: false, sprite: 'silverfish_0', habitat: 'THE PAPERWOOD', flavor: 'EATS PAPER, STARTING WITH THE LAST PAGE. IT HATES A SPOILER.' },
  { id: 'crane', name: 'PAPER CRANE', boss: false, sprite: 'crane_0', habitat: 'THE PAPERWOOD', flavor: 'FOLDED ONCE BY SOMEBODY PATIENT. IT HAS NOT BEEN PATIENT SINCE.' },
  { id: 'tapeworm', name: 'TAPEWORM', boss: false, sprite: 'tapeworm_0', habitat: 'THE TAPE ROAD', flavor: 'A LENGTH OF ROAD THAT GOT UP. IT REMEMBERS EVERYBODY WHO WALKED ON IT.' },
  { id: 'hiss', name: 'HISS', boss: false, sprite: 'hiss_0', habitat: 'THE PAPERWOOD', flavor: 'WHAT IS LEFT ON THE TAPE WHERE NOBODY SAID ANYTHING. IT WOULD LIKE A WORD.' },
  { id: 'paperguard', name: 'PAPER GUARD', boss: false, sprite: 'paperguard_0', habitat: 'THE PAPERWOOD', flavor: 'THE LAST OF A HUNDRED. HOLLOW, FLAT, AND UNDER ORDERS NOBODY CAME BACK TO CHANGE.' },

  // ---- Bosses & Minibosses ---------------------------------------------
  { id: 'knight', name: 'SHIELD KNIGHT', boss: true, sprite: 'knight_down_0', habitat: 'THE NEON SHRINE', flavor: 'AN ARMOURED GUARDIAN WHO HOLDS THE HALL BEHIND A BROAD SHIELD.', once: ['miniboss', 'echobarrow.shield1', 'echobarrow.shield2'] },
  { id: 'king', name: 'STATIC KING', boss: true, sprite: 'king_0', habitat: 'THE NEON SHRINE', flavor: 'THE CROWNED TELEVISION SOVEREIGN WHO STOLE THE SUN PRISM.', once: ['boss'] },
  { id: 'llama', name: 'WOOL LLAMA', boss: true, sprite: 'llama_down_0', habitat: 'HORIZON LAB', flavor: 'A LOFTY, THICK-COATED BEAST PROWLING THE UPPER TEST WING.', once: ['llama'] },
  { id: 'mistral', name: 'MISTRAL', boss: true, sprite: 'mistral_0', habitat: 'HORIZON LAB', flavor: 'A HOWLING GALE BOUND IN RINGS OF PALE WIND AND GLASS.', once: ['mistral'] },
  { id: 'deepseek', name: 'DEEPSEEK', boss: true, sprite: 'deepseek_0', habitat: 'THE DEEP LAB', flavor: 'A DEEP-WATER HUNTER WHOSE FIN SLICES THROUGH SOLID FLOOR.', once: ['deepseek'] },
  { id: 'gemini', name: 'GEMINI TWINS', boss: true, sprite: 'gemini_a_0', habitat: 'THE OTHER SIDE', flavor: 'TWO TETHERED HALVES OF ONE MIND, MOVING IN BRIGHT TANDEM.', once: ['gemini'] },
  { id: 'bert', name: 'BERT', boss: true, sprite: 'bertFight_0', habitat: 'THE UNDERSTORY', flavor: 'FOUR MASKS, ONE SWORD, AND THE BEST MANNERS IN THE WOOD. HE IS SORRY ABOUT THIS.', once: ['under.bert'] },
  { id: 'whisper', name: 'WHISPER', boss: true, sprite: 'whisper_0', habitat: 'THE UNDERSTORY', flavor: 'IT WRITES DOWN WHAT IT HEARS. IT HEARS THINGS IN THE QUIET.', once: ['under.whisper'] },
  { id: 'overdub', name: 'LORD OVERDUB', boss: true, sprite: 'overdubFight_0', habitat: 'THE UNDERSTORY', flavor: 'NINTH GENERATION. FOUR HUNDRED YEARS OF OTHER PEOPLE, WORN THIN.', once: ['under.overdub'] },
]

const BY_ID = new Map<string, BestiaryEntry>(BESTIARY.map(e => [e.id, e]))

/** How many times the player has defeated `id` (with veteran-save boss backfill via `once` flags). */
export function bestiaryCount(
  kills: Partial<Record<string, number>> | undefined,
  flags: Record<string, boolean>,
  id: BestiaryId,
): number {
  const saved = kills?.[id] ?? 0
  const entry = BY_ID.get(id)
  if (!entry?.once) return saved
  let fromFlags = 0
  for (const f of entry.once) if (flags[f]) fromFlags++
  return Math.max(saved, fromFlags)
}

export interface BestiaryStats {
  seen: number
  total: number
  foesSeen: number
  foesTotal: number
  bossesSeen: number
  bossesTotal: number
  slainTotal: number
}

/** Overall discovery & total-slain counts for the Monster Book header. */
export function bestiaryTotals(
  kills: Partial<Record<string, number>> | undefined,
  flags: Record<string, boolean>,
): BestiaryStats {
  let seen = 0, foesSeen = 0, foesTotal = 0, bossesSeen = 0, bossesTotal = 0, slainTotal = 0
  for (const e of BESTIARY) {
    const n = bestiaryCount(kills, flags, e.id)
    if (e.boss) bossesTotal++
    else foesTotal++
    if (n > 0) {
      seen++
      slainTotal += n
      if (e.boss) bossesSeen++
      else foesSeen++
    }
  }
  return { seen, total: BESTIARY.length, foesSeen, foesTotal, bossesSeen, bossesTotal, slainTotal }
}
