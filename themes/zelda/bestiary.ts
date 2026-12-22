/**
 * The Monster Book's catalog (`BOOK` page in the Esc-menu): every killable monster and boss in Neon Shrine
 * (those whose homes are parked only once slain, `bestiaryList`), ordered by region and progression, with spoiler-free character & place lore in uppercase pixel-font letters,
 * canonical sprite keys (used by both Classic 8-bit and Isometric 16-bit painters), and boss `once`-flag
 * backfill so veteran saves immediately reflect bosses already defeated.
 *
 * Pure data & helpers — zero DOM, zero dungeon-chunk imports, zero isometric imports.
 */
import type { BestiaryId } from './kills'
export { bestiaryKeyOf, cleanKills, type BestiaryId } from './kills'

export interface BestiaryEntry {
  id: BestiaryId
  name: string
  boss: boolean
  /** Canonical sprite key in `SPRITES` / `DUNGEON_SPRITES` (and routed to 2× 16-bit PNGs when available). */
  sprite: string
  /** Where it dwells (uppercase pixel-font text). */
  habitat: string
  /** Short evocative character & place note (never spoils boss or puzzle mechanics). */
  flavor: string
  /** Boss/miniboss `once` flags used to backfill veteran saves that predate kill tracking. */
  once?: readonly string[]
  /** No map of today holds it (docs/worlds/parked.md): in the book only for whoever has slain one. */
  parked?: true
}

export const BESTIARY: readonly BestiaryEntry[] = [
  // ---- Regular Monsters ------------------------------------------------
  { id: 'blob', name: 'NEON BLOB', boss: false, sprite: 'blob_0', habitat: 'GLADES & SHRINE', flavor: 'A SOFT JELLY OF SPILT NEON THAT HOPS AFTER ANYTHING WARM.' },
  { id: 'bat', name: 'CAVE BAT', boss: false, sprite: 'bat_0', habitat: 'SHRINE & CAVERNS', flavor: 'SWOOPS IN NERVOUS LOOPS FROM SHADOWED RAFTERS AND RUINED ARCHES.' },
  { id: 'dasher', name: 'WIRE VIPER', boss: false, sprite: 'dasher_down_0', habitat: 'WHISPER WOODS', flavor: 'COILS STILL IN THE BRUSH UNTIL SOMETHING CROSSES ITS LINE.' },
  { id: 'spitter', name: 'SPORE SPITTER', boss: false, sprite: 'spitter_down_0', habitat: 'WOODS & SHRINE', flavor: 'POPS FROM THE UNDERGROWTH TO SPIT BRIGHT PELLETS DOWN THE PATH.' },
  { id: 'sentry', name: 'SHARD SENTRY', boss: false, sprite: 'sentry_down_0', habitat: 'FAR FROM HERE', flavor: 'MARCHES ITS BEAT WITH AN IRON GRIP AND AN UNBLINKING VISOR.', parked: true },
  { id: 'zapper', name: 'VOLT JELLY', boss: false, sprite: 'zapper_0', habitat: 'HOLLOW GRAVES', flavor: 'A HUMMING SPARK THAT DRIFTS ABOVE OLD WIRES AND DAMP STONE.' },
  { id: 'skull', name: 'HOPPING SKULL', boss: false, sprite: 'skull_0', habitat: 'THE NEON SHRINE', flavor: 'CLATTERS LIGHTLY OVER TILES AND SKIPS OUT OF REACH.' },
  { id: 'hound', name: 'STATIC HOUND', boss: false, sprite: 'hound_down_0', habitat: 'WILDWOOD & LABS', flavor: 'A RESTLESS PACK STALKER WHOSE COAT CRACKLES WITH RADIO HISS.' },
  { id: 'drone', name: 'LAB DRONE', boss: false, sprite: 'drone_0', habitat: 'THE LABS', flavor: 'HOVERS ALONG OLD TEST CORRIDORS, SWEEPING WITH A RED LENS.' },
  { id: 'crab', name: 'NEON CRAB', boss: false, sprite: 'crab_0', habitat: 'MIRROR LAKE', flavor: 'SCUTTLES SIDEWAYS ALONG THE WATERLINE WITH BRIGHT CORAL CLAWS.' },
  { id: 'wisp', name: 'GLOOM WISP', boss: false, sprite: 'wisp_0', habitat: 'THE WOODS', flavor: 'A STRAY LANTERN SPIRIT THAT DRIFTS BETWEEN PINES AFTER DUSK.' },
  { id: 'wraith', name: 'HOLLOW WRAITH', boss: false, sprite: 'wraith_0', habitat: 'HOLLOW GRAVES', flavor: 'A TATTERED SHADE THAT SLIPS THROUGH STONE LIKE COLD MIST.' },
  { id: 'toad', name: 'MIRE TOAD', boss: false, sprite: 'toad_0', habitat: 'THE WILDWOOD', flavor: 'SQUATS AMONG THE REEDS WITH GOLD EYES AND A LONG REACH.' },
  { id: 'boar', name: 'BRIAR BOAR', boss: false, sprite: 'boar_0', habitat: 'THE WILDWOOD', flavor: 'BRISTLED WITH MOSS AND SHORT OF TEMPER ON NARROW TRAILS.' },
  { id: 'glitch', name: 'STATIC GLITCH', boss: false, sprite: 'glitch_0', habitat: 'THE LABS', flavor: 'A TEAR IN THE SIGNAL THAT BLINKS OUT AND APPEARS SOMEWHERE ELSE.' },
  { id: 'coil', name: 'SPARK COIL', boss: false, sprite: 'coil_0', habitat: 'THE LABS', flavor: 'A DRIFTING COPPER TURRET WRAPPED IN LIVE BLUE ARCS.' },
  { id: 'trollkin', name: 'MOSS TROLLKIN', boss: false, sprite: 'trollkin_0', habitat: 'SETER FELL', flavor: 'SLEEPS CURLED LIKE A BOULDER UNTIL FOOTSTEPS WAKE THE MOSS.', parked: true },
  { id: 'tusse', name: 'FELL TUSSE', boss: false, sprite: 'tusse_0', habitat: 'SETER FELL', flavor: 'A SLY LITTLE HILL DWELLER WITH A RED CAP AND DIRTY POCKETS.', parked: true },
  { id: 'draug', name: 'FJORD DRAUG', boss: false, sprite: 'draug_0', habitat: 'YULE FJORD', flavor: 'DRIPS COLD SEAWEED AND BRINGS THE CHILL OF THE DEEP SOUND.', parked: true },
  { id: 'nokk', name: 'WATER NOKK', boss: false, sprite: 'nokk_0', habitat: 'YULE FJORD', flavor: 'ONLY TWO CYAN EYES SHOW ON THE BANK BEFORE THE WATER RISES.', parked: true },
  { id: 'skater', name: 'FJORD SKATER', boss: false, sprite: 'skater_0', habitat: 'YULE FJORD', flavor: 'GLIDES ON FROSTED RUNNERS, BANKING SHARP OFF EVERY WALL.', parked: true },
  { id: 'burstcap', name: 'BURSTCAP', boss: false, sprite: 'burstcap_0', habitat: 'SPORELIGHT', flavor: 'A SPOTTED FUNGUS WALKER SWOLLEN WITH BRIGHT VOLATILE SPORES.', parked: true },
  { id: 'puffball', name: 'SPORE PUFFBALL', boss: false, sprite: 'puffball_0', habitat: 'SPORELIGHT', flavor: 'ROOTED IN THE HAZE, PUFFING CLOUDS OF GLOWING DUST ON THE WIND.', parked: true },
  { id: 'burrower', name: 'DUNE BURROWER', boss: false, sprite: 'burrower_0', habitat: 'STILLSAND', flavor: 'SWIMS BENEATH DRY SALT AND SAND, LEAVING ONLY A MOVING RIPPLE.', parked: true },
  { id: 'stonebird', name: 'STONEBIRD', boss: false, sprite: 'stonebird_perch', habitat: 'STILLSAND', flavor: 'SITS STILL AS CARVED SANDSTONE UNTIL ITS HEAVY WINGS SNAP OPEN.', parked: true },
  { id: 'cactus', name: 'WALKING CACTUS', boss: false, sprite: 'cactus_walk_0', habitat: 'STILLSAND', flavor: 'A PRICKLY WANDERER THAT GREW LEGS AND NEVER LOOKED BACK.', parked: true },
  { id: 'mower', name: 'ROGUE MOWER', boss: false, sprite: 'mower_0', habitat: 'RERUN ESTATES', flavor: 'STILL TRIMS THE CUL-DE-SAC IN NEAT STRIPES LONG AFTER DUSK.', parked: true },
  { id: 'flamingo', name: 'LAWN FLAMINGO', boss: false, sprite: 'flamingo_0', habitat: 'RERUN ESTATES', flavor: 'PLASTIC PINK BY THE DRIVE-IN, AND NEVER AS STILL AS IT LOOKS.', parked: true },
  { id: 'mailbox', name: 'BITING MAILBOX', boss: false, sprite: 'mailbox_0', habitat: 'RERUN ESTATES', flavor: 'WAITS AT THE CURB WITH A RED FLAG AND A MOUTHFUL OF BILLS.', parked: true },
  { id: 'beetle', name: 'TIMBER BEETLE', boss: false, sprite: 'beetle_0', habitat: 'LUMENBY & DEEP', flavor: 'WEARS A HEAVY QUARRY SHELL THAT RINGS LIKE AN ANVIL.', parked: true },
  { id: 'orehopper', name: 'ORE HOPPER', boss: false, sprite: 'orehopper_0', habitat: 'LUMENBY QUARRY', flavor: 'A CRYSTALLINE CRICKET THAT LEAPS IN CRACKLING ZIG-ZAGS.', parked: true },
  { id: 'oremimic', name: 'ORE MIMIC', boss: false, sprite: 'oremimic_0', habitat: 'QUARRY & GROVE', flavor: 'GLITTERS LIKE FINE PINK LUMEN UNTIL YOU REACH OUT A HAND.', parked: true },
  { id: 'floater', name: 'GLOW FLOATER', boss: false, sprite: 'floater_0', habitat: 'LAB TWO', flavor: 'A LUMINOUS CAVERN JELLYFISH DRIFTING OVER BOTTOMLESS SHAFTS.' },
  { id: 'heckler', name: 'STAGE HECKLER', boss: false, sprite: 'heckler_0', habitat: 'FOGSTAGE', flavor: 'HOVERS IN VELVET AND OPERA GLASSES WITH LOUD OPINIONS.', parked: true },
  { id: 'crawler', name: 'RAIL CRAWLER', boss: false, sprite: 'crawler_0', habitat: 'THE LATE SHOW', flavor: 'A COILED STAGE-RAIL HOPPER BOUNDING FROM LEDGE TO LEDGE.', parked: true },
  { id: 'swooper', name: 'RAFTER SWOOPER', boss: false, sprite: 'swooper_0', habitat: 'REELS & ACT THREE', flavor: 'HANGS HIGH IN THE CATWALKS WAITING FOR SOMEONE TO PASS BELOW.', parked: true },

  // ---- Bosses & Minibosses ---------------------------------------------
  { id: 'knight', name: 'SHIELD KNIGHT', boss: true, sprite: 'knight_down_0', habitat: 'THE NEON SHRINE', flavor: 'AN ARMOURED GUARDIAN WHO HOLDS THE HALL BEHIND A BROAD SHIELD.', once: ['miniboss', 'echobarrow.shield1', 'echobarrow.shield2'] },
  { id: 'king', name: 'STATIC KING', boss: true, sprite: 'king_0', habitat: 'THE NEON SHRINE', flavor: 'THE CROWNED TELEVISION SOVEREIGN WHO STOLE THE SUN PRISM.', once: ['boss'] },
  { id: 'llama', name: 'WOOL LLAMA', boss: true, sprite: 'llama_down_0', habitat: 'LAB ONE', flavor: 'A LOFTY, THICK-COATED BEAST PROWLING THE UPPER TEST WING.', once: ['llama'] },
  { id: 'mistral', name: 'MISTRAL', boss: true, sprite: 'mistral_0', habitat: 'LAB ONE', flavor: 'A HOWLING GALE BOUND IN RINGS OF PALE WIND AND GLASS.', once: ['mistral'] },
  { id: 'deepseek', name: 'DEEPSEEK', boss: true, sprite: 'deepseek_0', habitat: 'LAB TWO', flavor: 'A DEEP-WATER HUNTER WHOSE FIN SLICES THROUGH SOLID FLOOR.', once: ['deepseek'] },
  { id: 'gemini', name: 'GEMINI TWINS', boss: true, sprite: 'gemini_a_0', habitat: 'LAB TWO', flavor: 'TWO TETHERED HALVES OF ONE MIND, MOVING IN BRIGHT TANDEM.', once: ['gemini'] },
  { id: 'mixtral', name: 'MIXTRAL', boss: true, sprite: 'mixtral_middle', habitat: 'THE ECHO BARROW', flavor: 'THREE HEADS IN ONE CHAMBER, EACH CERTAIN OF ITS OWN LANE.', once: ['echobarrow.mixtral'], parked: true },
  { id: 'parrot', name: 'STOCHASTIC PARROT', boss: true, sprite: 'parrot_0', habitat: 'THE ECHO BARROW', flavor: 'WATCHES EVERY MOVE YOU MAKE AND RECITES IT BACK WITH PRIDE.', once: ['parrot'], parked: true },
  { id: 'orca', name: 'ORCA', boss: true, sprite: 'orca_row', habitat: 'THE LIGHTHOUSE', flavor: 'HALF A BOAT, HALF AN OARSMAN, STILL ROWING THROUGH THE FOG.', once: ['lighthouse.orca'], parked: true },
  { id: 'blackbox', name: 'THE BLACK BOX', boss: true, sprite: 'box_0', habitat: 'THE LIGHTHOUSE', flavor: 'A SILENT MONOLITH ON THE LANTERN FLOOR WITH FOUR FACES.', once: ['lighthouse.box'], parked: true },
  { id: 'sycophant', name: 'THE SYCOPHANT', boss: true, sprite: 'syco_0', habitat: 'THE STEAMHOUSE', flavor: 'ALL WARM SMILES, SOFT TOWELS AND ENDLESS AGREEMENT.', once: ['sycophant'], parked: true },
  { id: 'falcon', name: 'FALCON', boss: true, sprite: 'falcon_perch', habitat: 'THE EXAMINATION', flavor: 'A SANDSTONE RAPTOR WITH A QUARTZ HEART NESTED IN THE HALL.', once: ['examination.falcon'], parked: true },
  { id: 'titan', name: 'BENCHMARK TITAN', boss: true, sprite: 'titan_0', habitat: 'THE EXAMINATION', flavor: 'A TOWERING GRADER CARRYING AN INK STAMP AND TWO CARDS.', once: ['examination.titan'], parked: true },
  { id: 'usher', name: 'THE USHER', boss: true, sprite: 'usher_0', habitat: 'THE LATE SHOW', flavor: 'GUARD OF THE SNACK BAR. SEATS ARE ASSIGNED. SO IS BLAME.', once: ['lateshow.usher'], parked: true },
  { id: 'copilot', name: 'COPILOT', boss: true, sprite: 'copilot_side_neon', habitat: 'THE LATE SHOW', flavor: 'A CHROME STATION WAGON ROARING DOWN AN ENDLESS 1986 ROAD.', once: ['lateshow.copilot'], parked: true },
  { id: 'weaver', name: 'THE WEAVER', boss: true, sprite: 'weaver_face_0', habitat: 'THE LATE SHOW', flavor: 'A GIANT BEHIND THE SILVER SCREEN WITH TOO MANY FINGERS.', once: ['weaver'], parked: true },
  { id: 'phi', name: 'PHI', boss: true, sprite: 'phi_down_0', habitat: 'THE HEAP', flavor: 'FIVE SMALL GOLDEN SPIRALS DARTING THROUGH THE DARK SHIFT.', once: ['heap.phi1', 'heap.phi2', 'heap.phi3', 'heap.phi4', 'heap.phi5'], parked: true },
  { id: 'grok', name: 'GROK', boss: true, sprite: 'grok_down_0', habitat: 'THE HEAP', flavor: 'A HEADSTRONG IRON RAM THAT ONLY KNOWS STRAIGHT AHEAD.', once: ['heap.grok'], parked: true },
  { id: 'golem', name: 'SCRAPE GOLEM', boss: true, sprite: 'golem_m_0', habitat: 'THE HEAP', flavor: 'A HOLLOW SCRAP GIANT THAT PULLS EVERYTHING LOOSE INTO ITSELF.', once: ['heap.golem'], parked: true },
  { id: 'bard', name: 'BARD', boss: true, sprite: 'bard_sing', habitat: 'ACT THREE', flavor: 'A THEATRICAL FIGURE WHO KNOWS EVERY PART EXCEPT ITS OWN.', once: ['actthree.bard'], parked: true },
  { id: 'hallucinator', name: 'THE HALLUCINATOR', boss: true, sprite: 'hallu_0', habitat: 'ACT THREE', flavor: 'THREE BOWING PERFORMERS ON ONE GONDOLA, ONLY ONE OF THEM REAL.', once: ['hallucinator'], parked: true },
  { id: 'maximizer', name: 'THE MAXIMIZER', boss: true, sprite: 'maxi_0', habitat: 'THE BALANCE', flavor: 'A TIRELESS MACHINE COUNTING CLIPS AT THE END OF THE WORLD.', once: ['maximizer'], parked: true },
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

/** What the book lists for this player: every kind the world holds, and the parked ones they have slain. */
export function bestiaryList(kills: Partial<Record<string, number>> | undefined, flags: Record<string, boolean>): readonly BestiaryEntry[] {
  return BESTIARY.filter(e => !e.parked || bestiaryCount(kills, flags, e.id) > 0)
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
  const list = bestiaryList(kills, flags)
  for (const e of list) {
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
  return { seen, total: list.length, foesSeen, foesTotal, bossesSeen, bossesTotal, slainTotal }
}
