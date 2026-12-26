/**
 * Optional secret gags ("deeds"): playful LucasArts-style discoveries that
 * are never required to beat the game, unlock a brief toast when found,
 * populate the Pause "Director's Joke Box" scrapbook, trigger tailored
 * curtain-call callbacks and postcards in the finale, and award a bunny-suit
 * rank on the final card.
 */
import type { ActorId, Ctx, GameState, Script } from '../types'
import { F } from './flags'

export type DeedIcon =
  | 'ears' | 'mic' | 'chalk' | 'skull' | 'mouse' | 'vinyl'
  | 'tin' | 'emf' | 'zap' | 'ribs' | 'frame' | 'arcade'

export interface DeedDef {
  id: string
  flag: string
  title: string
  icon: DeedIcon
  /** Cryptic LucasArts clue shown in the Pause Joke Box before unlock. */
  hint: string
  /** Unlocked scrapbook caption. */
  blurb: string
  /** Tailored finale callback spoken during the reunion or curtain call. */
  curtain: { who: ActorId; text: string }
}

export const DEEDS: readonly DeedDef[] = [
  {
    id: 'radio-ears',
    flag: F.earsFlop,
    title: 'Radio Ears',
    icon: 'ears',
    hint: 'Sacrifice ear posture to tune 1987 attic news.',
    blurb: 'Sacrificed coat-hanger ear wires for 1987 Coast Radio.',
    curtain: { who: 'professor', text: 'Lovely boys. Terrible ears. Especially the one who lent his to my radio.' },
  },
  {
    id: 'margit',
    flag: 'storeroom.interviewed',
    title: 'Guest of Honour',
    icon: 'mic',
    hint: 'Interview a very quiet attic guest for Episode 12.',
    blurb: 'Interviewed Margit the mannequin live on the podcast.',
    curtain: { who: 'espen', text: 'Tell Margit the mannequin she\'s booked for episode thirteen!' },
  },
  {
    id: 'chalk-chef',
    flag: 'lab.doodle',
    title: 'Chalk Chef',
    icon: 'chalk',
    hint: 'Improve cellar quantum maths with a snack sketch.',
    blurb: 'Improved quantum physics with a chalk ham sandwich.',
    curtain: { who: 'professor', text: 'And whoever drew the sandwich on my blackboard: remarkably well-proportioned.' },
  },
  {
    id: 'bones-pile',
    flag: F.bonesToppled,
    title: 'Rattle and Roll',
    icon: 'skull',
    hint: 'Give the chilly boiler butler one friendly shove.',
    blurb: 'Accidentally disassembled Mr Bones into a rattling pile.',
    curtain: { who: 'dag', text: 'Tell Mr Bones I\'m sorry again about the ribs.' },
  },
  {
    id: 'mouse-guests',
    flag: F.mouseMet,
    title: 'No Carrots Here',
    icon: 'mouse',
    hint: 'Ring the smallest doorbell in the boiler room thrice.',
    blurb: 'Woke the boiler-room mice right before midnight.',
    curtain: { who: 'dag', text: 'And tell the boiler mice we\'re sorry for ringing at 11:59.' },
  },
  {
    id: 'foxtrot',
    flag: F.foxtrot,
    title: 'The 1926 Foxtrot',
    icon: 'vinyl',
    hint: 'Spin Aunt Hedvig\'s favourite record in the parlour.',
    blurb: 'Played Hedvig and Torvald\'s lighthouse dance record.',
    curtain: { who: 'professor', text: 'Aunt Hedvig is still humming that 1926 foxtrot. You made her century.' },
  },
  {
    id: 'sardine-tour',
    flag: F.sardineTour,
    title: 'Unopenable Tour',
    icon: 'tin',
    hint: 'Send sealed Swedish fish across all three floors.',
    blurb: 'Passed the sealed sardines across all three floors.',
    curtain: { who: 'kjell', text: 'And after all that, we STILL never got that sardine tin open.' },
  },
  {
    id: 'emf-sweep',
    flag: F.emfSweep,
    title: 'Ghost Certified',
    icon: 'emf',
    hint: 'Scan five spooky attic sights with Espen\'s EMF meter.',
    blurb: 'Logged five paranormal EMF readings for Episode 12.',
    curtain: { who: 'espen', text: 'Five certified EMF anomalies! My eleven listeners will build a statue!' },
  },
  {
    id: 'wrong-charge',
    flag: F.wrongCharge,
    title: 'Wrong Voltage',
    icon: 'zap',
    hint: 'Try jump-starting cellar snacks on 10,000 volts.',
    blurb: 'Tried to charge food on the Lightning Machine.',
    curtain: { who: 'professor', text: 'Also, why does my Lightning Machine smell faintly of toasted lunch?' },
  },
  {
    id: 'bones-serenade',
    flag: F.bonesSerenade,
    title: 'Ribcage Rhythm',
    icon: 'ribs',
    hint: 'Sing to the butler or drum his boiler pipes.',
    blurb: 'Jammed with Mr Bones on ribcage xylophone.',
    curtain: { who: 'professor', text: 'Mr Bones says your cellar jam was the finest ribcage jazz since 1968.' },
  },
  {
    id: 'art-critic',
    flag: F.artCritic,
    title: 'Crooked Curator',
    icon: 'frame',
    hint: 'Inspect all four hanging artworks across the house.',
    blurb: 'Toured every crooked portrait and skull sampler.',
    curtain: { who: 'kjell', text: 'For the record, every painting in your house is crooked. Even the skull.' },
  },
  {
    id: 'arcade-easter',
    flag: F.arcadeEaster,
    title: 'Cabinet 09',
    icon: 'arcade',
    hint: 'Keep dialling past 1987 on the radio or rotary phone.',
    blurb: 'Tuned into OutRun, Pizza Rescue and Neon Shrine.',
    curtain: { who: 'espen', text: 'Wait - did your radio say we\'re inside cabinet nine at Neon Shrine?!' },
  },
] as const

export const DEED_COUNT = DEEDS.length

export function earnedDeeds(s: GameState): DeedDef[] {
  return DEEDS.filter(d => !!s.flags[d.flag])
}

export function deedCount(s: GameState): number {
  return earnedDeeds(s).length
}

export function endingRank(count: number): string {
  if (count >= DEED_COUNT) return 'GRAND MASTER OF VOLTVIK'
  if (count >= 9) return 'VILLA VOLTVIK LEGEND'
  if (count >= 5) return 'PODCAST LEGEND'
  if (count >= 2) return 'BUNNY-SUIT DETECTIVE'
  return 'QUIZ NIGHT SURVIVOR'
}

/** Tailored postcard line for the finale card based on earned deeds. */
export function endingPostcard(s: GameState): string {
  const count = deedCount(s)
  if (count >= DEED_COUNT) return 'POSTCARD: ALL 12 SECRETS FOUND. MRS WHISKERS GAVE YOU AN A+.'
  if (s.flags[F.arcadeEaster]) return 'POSTCARD: BRUNHILDE PASSED REX & NOVA ON MOUNTAIN PASS. KJELL DID NOT RACE.'
  if (s.flags[F.bonesSerenade]) return 'POSTCARD: MR BONES & HEDVIG STARTED A 1926 JAZZ DUO. RIBCAGE ON DRUMS.'
  if (s.flags[F.wrongCharge]) return 'POSTCARD: DAG\'S PICKLE STILL GLOWS SLIGHTLY IN THE DARK. DELICIOUS.'
  if (s.flags[F.artCritic]) return 'POSTCARD: THE PROFESSOR STRAIGHTENED ONE PORTRAIT. THE HOUSE TILTED IT BACK.'
  if (s.flags[F.sardineTour]) return 'POSTCARD: THE 1987 SARDINE TIN LIVES IN BRUNHILDE\'S GLOVEBOX. STILL SHUT.'
  if (s.flags[F.emfSweep]) return 'POSTCARD: EPISODE 12 HIT TWELVE LISTENERS. ESPEN\'S MUM MADE WAFFLES.'
  if (s.flags[F.foxtrot]) return 'POSTCARD: HEDVIG STILL DANCES THE 1926 FOXTROT WITH HER CRYSTAL BALL.'
  if (s.flags[F.mouseMet]) return 'POSTCARD: MR BONES ORDERED FORTY KILOS OF CARROTS. THE MICE APPROVED.'
  return 'POSTCARD: BRUNHILDE STARTED. DAG KEPT THE JAM. NEXT WEEK: ACTUAL COSTUMES.'
}

/**
 * Record an EMF scan on a named target; on the fifth unique scan, unlock
 * Espen's "Ghost Certified" bonus gag with an extra excited line.
 */
export function* recordEmfScan(c: Ctx, key: string): Script {
  const flag = 'emf.scan.' + key
  if (c.is(flag)) return
  c.set(flag)
  const n = c.bump('emf.scans')
  if (n === 5 && !c.is(F.emfSweep)) {
    c.set(F.emfSweep)
    yield c.sfx('emf')
    yield c.pose('cheer', 1.2)
    yield c.say('Five distinct anomalies! Episode twelve is officially a two-parter!')
  }
}

/**
 * Record a close look at one of the house's four crooked wall artworks
 * (Foyer portrait, Parlour storm painting, Boiler skull sampler, Storeroom
 * bearded portrait). Inspecting all four unlocks "Crooked Curator".
 */
export function* recordPortraitLook(c: Ctx, key: string): Script {
  const flag = 'art.seen.' + key
  if (c.is(flag)) return
  c.set(flag)
  const n = c.bump('art.seenCount')
  if (n === 4 && !c.is(F.artCritic)) {
    c.set(F.artCritic)
    yield c.pose('think', 1.1)
    yield c.say(c.by({
      kjell: 'Every artwork in this house is crooked, bearded, or a skull. Five stars.',
      dag: 'Four wall artworks toured. Not one still life of a sandwich. Tragic.',
      espen: 'All four portraits logged! Every frame hangs crooked. Classic ghost gallery!',
    }))
  }
}
