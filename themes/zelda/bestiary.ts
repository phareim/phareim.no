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
  /** Optional Side B phosphor carbon-copy margin note (spoiler-free, uppercase pixel-font text). */
  sideB?: string
  /** Boss/miniboss `once` flags used to backfill veteran saves that predate kill tracking. */
  once?: readonly string[]
}

export const BESTIARY: readonly BestiaryEntry[] = [
  // ---- Regular Monsters ------------------------------------------------
  { id: 'blob', name: 'NEON BLOB', boss: false, sprite: 'blob_0', habitat: 'HOME GLADE & SHRINE', flavor: 'SPILT NEON WITH AN OPINION. IT HOPS AFTER ANYTHING WARMER THAN THE FLOOR.', sideB: 'A JAR OF IT SPILLED IN THE HUT IN 1986. THE FLOOR STILL BOUNCES. - K.' },
  { id: 'bat', name: 'CAVE BAT', boss: false, sprite: 'bat_0', habitat: 'SHRINE & CAVE', flavor: 'LIVES IN DARK RAFTERS AND TAKES COMPANY PERSONALLY.', sideB: 'LIVED UNDER THE SUNDIAL ARCHES LONG BEFORE THE STATIC MOVED IN.' },
  { id: 'dasher', name: 'WIRE VIPER', boss: false, sprite: 'dasher_down_0', habitat: 'WHISPER WOODS', flavor: 'KEEPS STILL IN THE BRUSH UNTIL YOU DECIDE IT IS A ROOT. IT IS NOT A ROOT.', sideB: "ONE CHEWED THROUGH BO'S JUMP LEADS OUTSIDE WHISPER WOODS. - M." },
  { id: 'spitter', name: 'SPORE SPITTER', boss: false, sprite: 'spitter_down_0', habitat: 'CROSSROADS & LAKE', flavor: 'HIDES IN THE UNDERGROWTH TO SPIT BRIGHT PELLETS AT PASSERS-BY. NO MANNERS.', sideB: 'NEVER STEPPED PAST THE LAKE ROAD. PREFERS A CLEAR SHOT AT TOURISTS.' },
  { id: 'zapper', name: 'VOLT JELLY', boss: false, sprite: 'zapper_0', habitat: 'HOLLOW GRAVES', flavor: 'LOOSE VOLTAGE FROM OLD COAST WIRES. HUMS LIKE A BAD LAMP AND BITES HARDER.', sideB: 'BURIED TELEGRAPH WIRE FROM 1986. STILL CARRYING OLD WEATHER.' },
  { id: 'skull', name: 'HOPPING SKULL', boss: false, sprite: 'skull_0', habitat: 'THE NEON SHRINE', flavor: 'CHEERFUL FOR SOMETHING WITHOUT LEGS. REFUSES TO STAY PUT.', sideB: 'FOUND UNDER THE SUNDIAL FLOOR. CHEERFUL EVEN BEFORE THE KING CAME.' },
  { id: 'hound', name: 'STATIC HOUND', boss: false, sprite: 'hound_down_0', habitat: 'WILDWOOD & LABS', flavor: 'STRAY PACK DOG FROM THE FENCE LINE. ITS COAT CRACKLES LIKE AM RADIO.', sideB: 'PERIMETER KENNEL LOG: FOUR ESCAPED WHEN THE FENCE LOST POWER TUESDAY.' },
  { id: 'drone', name: 'LAB DRONE', boss: false, sprite: 'drone_0', habitat: 'THE DEEP LAB', flavor: 'STILL RUNNING SECURITY FOR A LAB THAT STOPPED PAYING ON TUESDAY.', sideB: 'PATROL UNIT 09. BATTERY LOW SINCE TUESDAY. NOBODY TOLD IT TO DOCK.' },
  { id: 'crab', name: 'NEON CRAB', boss: false, sprite: 'crab_0', habitat: 'MIRROR LAKE', flavor: 'OWNS THE SHORELINE BY RIGHT OF CLAW. THE SUNSET HAS NOT IMPROVED ITS MOOD.', sideB: "PINCHED ALMA'S BOOT IN 1986. SHE NEVER FORGAVE THE LAKE. - M." },
  { id: 'wisp', name: 'GLOOM WISP', boss: false, sprite: 'wisp_0', habitat: 'THE WOODS', flavor: 'A LOST LANTERN THAT FORGOT WHO CARRIED IT, AND STILL WANTS THE WALK.', sideB: 'HALF THE LANTERNS ON THE FOREST ROAD WALKED OFF ON THEIR OWN.' },
  { id: 'wraith', name: 'HOLLOW WRAITH', boss: false, sprite: 'wraith_0', habitat: 'HOLLOW GRAVES', flavor: 'NEVER SIGNED OUT OF HOLLOW GRAVES. PASSES THROUGH STONE OUT OF HABIT.', sideB: 'OLD GRAVES WATCHMAN. STILL MAKING ROUNDS AFTER THE LAST BELL.' },
  { id: 'toad', name: 'MIRE TOAD', boss: false, sprite: 'toad_0', habitat: 'THE WILDWOOD', flavor: 'GOLD EYES, LONG REACH, AND NO RESPECT FOR DRY BOOTS.', sideB: 'THE TROLL TRIED TO CHARGE IT TOLL IN 1986. LOST A SANDWICH. - M.' },
  { id: 'boar', name: 'BRIAR BOAR', boss: false, sprite: 'boar_0', habitat: 'THE WILDWOOD', flavor: 'MOSTLY MOSS AND GRUDGE. BELIEVES EVERY TRAIL IN THE WOODS IS ONE-WAY.', sideB: 'DENTED THE VAN FENDER AT DUSK. BO STILL BLAMES THE ROAD. - M.' },
  { id: 'glitch', name: 'STATIC GLITCH', boss: false, sprite: 'glitch_0', habitat: 'THE LABS', flavor: 'A SKIP IN THE SIGNAL. NEVER QUITE WHERE IT WAS A SECOND AGO.', sideB: 'SIGNAL LOG: RECORDED ON TWO MONITORS AT ONCE. NEITHER WAS PLUGGED IN.' },
  { id: 'coil', name: 'SPARK COIL', boss: false, sprite: 'coil_0', habitat: 'THE LABS', flavor: 'COPPER WIRE WITH NOWHERE LEFT TO PLUG IN. IT TAKES THAT OUT ON VISITORS.', sideB: 'TEST-BENCH CAPACITOR. WALKED OFF THE TABLE WHEN THE BREAKER TRIPPED.' },
  { id: 'floater', name: 'GLOW FLOATER', boss: false, sprite: 'floater_0', habitat: 'THE DEEP LAB', flavor: 'A GLOWING CAVERN JELLY THAT DRIFTS OVER DROPS IT DOES NOT NEED TO MIND.', sideB: 'VENTILATION SHAFT NOTE: DRIFTS UP FROM LOWER B2 WHENEVER LIGHTS DIM.' },
  { id: 'silverfish', name: 'SILVERFISH', boss: false, sprite: 'silverfish_0', habitat: 'THE PAPERWOOD', flavor: 'EATS PAPER, STARTING WITH THE LAST PAGE. IT HATES A SPOILER.', sideB: 'STILL CHEWING ON PAGE FIVE. NEVER TOUCHED THE MARGINS. - F.' },
  { id: 'crane', name: 'PAPER CRANE', boss: false, sprite: 'crane_0', habitat: 'THE PAPERWOOD', flavor: 'FOLDED ONCE BY SOMEBODY PATIENT. IT HAS NOT BEEN PATIENT SINCE.', sideB: 'FOLDED FROM A 1986 TRAIN TICKET. STILL HEADED NORTH.' },
  { id: 'tapeworm', name: 'TAPEWORM', boss: false, sprite: 'tapeworm_0', habitat: 'THE TAPE ROAD', flavor: 'A LENGTH OF ROAD THAT GOT UP. IT REMEMBERS EVERYBODY WHO WALKED ON IT.', sideB: 'SEVEN FEET OF C-90 TAPE. REMEMBERS THE BOOTS BETTER THAN THE ROAD.' },
  { id: 'hiss', name: 'HISS', boss: false, sprite: 'hiss_0', habitat: 'THE PAPERWOOD', flavor: 'WHAT IS LEFT ON THE TAPE WHERE NOBODY SAID ANYTHING. IT WOULD LIKE A WORD.', sideB: 'RECORDED AT 21:14, 1986. NOBODY IN THE ROOM WAS SPEAKING.' },
  { id: 'paperguard', name: 'PAPER GUARD', boss: false, sprite: 'paperguard_0', habitat: 'THE PAPERWOOD', flavor: 'THE LAST OF A HUNDRED. HOLLOW, FLAT, AND UNDER ORDERS NOBODY CAME BACK TO CHANGE.', sideB: 'A HUNDRED CUT IN ONE NIGHT. ONE BRIDGE HELD THEM TILL DAWN. - M.' },

  // ---- Bosses & Minibosses ---------------------------------------------
  { id: 'knight', name: 'SHIELD KNIGHT', boss: true, sprite: 'knight_down_0', habitat: 'THE NEON SHRINE', flavor: 'HELD THE SHRINE HALL FOR YEARS BEHIND THAT SHIELD. NEVER HEARD THE SHIFT ENDED.', sideB: 'LEFT AT THE SHRINE DOOR WHEN THE SUNDIAL STOPPED. STILL POLISHING BRASS.', once: ['miniboss', 'echobarrow.shield1', 'echobarrow.shield2'] },
  { id: 'king', name: 'STATIC KING', boss: true, sprite: 'king_0', habitat: 'THE NEON SHRINE', flavor: 'CROWNED IN DEAD TELEVISION. STOLE THE SUN PRISM SO THE NIGHT WOULD NOT CHANGE CHANNELS.', sideB: 'HE WAS ONLY THE FIRST THING OUT OF THE HOLE. MY HANDS SHOOK. - M.', once: ['boss'] },
  { id: 'llama', name: 'L.L.A.M.A.', boss: true, sprite: 'llama_down_0', habitat: 'HORIZON LAB', flavor: 'ESCAPED UPPER-WING TEST SUBJECT. NOBODY EVER EXPLAINED WHAT THE LETTERS STOOD FOR.', sideB: 'HORIZON TAG #04: SPITS AT MANAGEMENT. DO NOT ISSUE SECURITY BADGE.', once: ['llama'] },
  { id: 'mistral', name: 'MISTRAL', boss: true, sprite: 'mistral_0', habitat: 'HORIZON LAB', flavor: 'PROJECT HORIZON BOTTLED A GALE IN THE UPPER WING. IT HAS BEEN TRYING TO LEAVE SINCE.', sideB: 'UPPER-WING VENTILATION LOG: THREE CLIPBOARDS NEVER CAME BACK DOWN.', once: ['mistral'] },
  { id: 'deepseek', name: 'DEEPSEEK', boss: true, sprite: 'deepseek_0', habitat: 'THE DEEP LAB', flavor: 'SWIMS THROUGH CONCRETE LIKE BLACK WATER. THE LOWER STAFF STOPPED MOPPING.', sideB: 'LOWER-SHAFT SONAR LOG: SOMETHING SWAM RIGHT THROUGH THE WET CONCRETE.', once: ['deepseek'] },
  { id: 'gemini', name: 'GEMINI TWINS', boss: true, sprite: 'gemini_a_0', habitat: 'THE OTHER SIDE', flavor: 'TWO HALVES OF ONE BROADCAST, TUNED TO THE SAME FREQUENCY IN STEREO.', sideB: 'STEREO RELAY TEST: ONE MICROPHONE ON THE FLOOR. TWO VOICES ANSWERED.', once: ['gemini'] },
  { id: 'bert', name: 'BERT', boss: true, sprite: 'bertFight_0', habitat: 'THE UNDERSTORY', flavor: 'FOUR MASKS, ONE SWORD, AND THE BEST MANNERS IN THE WOOD. HE IS SORRY ABOUT THIS.', sideB: 'FOUR MASKS, ZERO SCUFFS ON THE SHOES. HE ALWAYS BOWS FIRST. - A.', once: ['under.bert'] },
  { id: 'whisper', name: 'WHISPER', boss: true, sprite: 'whisper_0', habitat: 'THE UNDERSTORY', flavor: 'IT WRITES DOWN WHAT IT HEARS. IT HEARS THINGS IN THE QUIET.', sideB: "IT KEPT EVERY WORD WE DROPPED ON THE WAY IN. EVEN BO'S. - M.", once: ['under.whisper'] },
  { id: 'overdub', name: 'LORD OVERDUB', boss: true, sprite: 'overdubFight_0', habitat: 'THE UNDERSTORY', flavor: 'NINTH GENERATION. FOUR HUNDRED YEARS OF OTHER PEOPLE, WORN THIN.', sideB: "HE TRIED ON FATHER'S HAT. IT DID NOT FIT HIM EITHER. - M.", once: ['under.overdub'] },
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
