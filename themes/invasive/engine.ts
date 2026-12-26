/**
 * INVASIVE (Invaders Mk II): the rules. Pure: no DOM, no canvas, no clock of
 * its own, so `tests/invasive-engine.test.mjs` plays whole runs in node.
 *
 * The sky is one living organism. A grid of cells (`cols` × `rows`, row 0 at
 * the top, row `rows - 1` just above the roofs) holds its tissue: a ceiling of
 * flesh with one or more hearts in it, and tendrils that grow down toward the
 * town on the heartbeat. Tissue lives only while it is joined to a live heart
 * (4-connected). Cut a cell out of a tendril and everything that hung from it
 * is severed and dies in a surgical cascade; kill the last heart and the whole
 * layer collapses.
 *
 * Specialized biological anatomy deepens every cut:
 * - ARTERY: pulsing vascular veins descending from hearts (and linking twin
 *   boss hearts). Rupturing or severing one sprays double gold motes, deals
 *   cardiac shock (calming BPM), and extends an active Lance beam.
 * - CHITIN: 3-HP armored carapace plates that resist bolts from below, but
 *   shatter effortlessly when the soft tissue above them is amputated.
 * - SYNAPSE: bio-electric nerve relays at forks; destroying or severing one
 *   fires a short-range neural arc that can sever adjacent tendrils in a chain.
 * - REGEN: regenerative hydra nodes that rapidly regrow tips if mowed from
 *   below — cut above them to amputate permanently.
 * - CROWN (every 5th layer): a mutating mitosis boss organism whose Apex Heart
 *   splits in two at half health, forming an Aorta bridge and chitin crest.
 *
 * Units: cells. The cannon's `x` is a cell coordinate (cell c spans
 * [c, c + 1)); things below the grid (bolts leaving the cannon, spores and
 * motes falling past the roofs) have `y` > `rows`. Time is seconds.
 */

export type Rng = () => number

/** mulberry32: a small seeded generator. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- constants

export const EMPTY = 0
/** The ceiling. Heals. */
export const FLESH = 1
/** A tendril's body. */
export const STEM = 2
/** A tendril's growing end. */
export const TIP = 3
/** A swelling on a tendril that drops spores. */
export const POD = 4
export const HEART = 5
/** A tendril end that has taken hold of a roof. */
export const ROOT = 6
/** Pulsing vascular conduit: bonus gold, calms heart BPM on rupture, extends Lance. */
export const ARTERY = 7
/** Armored 3-HP exoskeleton plate: resists direct bolts, shatters when severed. */
export const CHITIN = 8
/** Bio-electric nerve ganglion: discharges a short-range arc when popped or severed. */
export const SYNAPSE = 9
/** Regenerative hydra node: regrows tendrils below it unless cut above. */
export const REGEN = 10

/** Windows per house. */
export const WINDOWS = 4
/** House width in cells. */
export const HOUSE_W = 5
/** Seconds between bolts while fire is held. */
export const FIRE_INTERVAL = 0.13
/** Cells per second. */
export const BOLT_SPEED = 80
/** On the keys, on a field 32 cells wide; a wider field is crossed in the same time. */
export const CANNON_SPEED = 26
/** Where things below the grid sit, in rows under the last sky row. */
export const MUZZLE_DY = 1.5
export const CANNON_DY = 2.6
export const FLOOR_DY = 4.2
/** Seconds the lance burns once full. */
export const LANCE_TIME = 3.2
/** Maximum bonus Lance extension from burning arteries in one activation. */
export const LANCE_EXT_MAX = 1.2
const LANCE_EXT_STEP = 0.22
const LANCE_TICK = 0.045
/** Cells the lance eats per tick. */
const LANCE_BITE = 4
export const STUN_TIME = 1.1
const STUN_GRACE = 0.9
const SPORE_SPEED = 13
const MAX_MOTES = 60
const BPM_MAX = 178
const RAGE_BEATS = 220
/** Seconds before a surgical combo decays. */
export const COMBO_WINDOW = 4.8
export const MAX_COMBO = 8
/** Seconds of cardiac calm after rupturing an artery. */
export const ARTERY_CALM_TIME = 3.5
/** Beats between Aorta bridge heals on CROWN mitosis boss layers. */
const AORTA_HEAL_EVERY = 10
/** Seconds the Armored Nautilus carapace stays cracked open after severing its ribs. */
export const NAUTILUS_EXPOSED_TIME = 7.0
/** Beats between Armored Nautilus carapace valve rotations. */
const NAUTILUS_VALVE_EVERY = 2
/** Beats between Synapse Overmind lightning relay volleys. */
const OVERMIND_PULSE_EVERY = 4
/** Feedback damage dealt to the Overmind heart per amputated relay ganglion. */
export const OVERMIND_FEEDBACK_DMG = 7

export type BossKind = 'none' | 'mitosis' | 'nautilus' | 'overmind'
export type GameMode = 'invasion' | 'daily'
export type MedalId = 'clean_amputation' | 'cascade_surgeon' | 'heartstrike' | 'no_miss_layer'

export const MEDAL_META: Record<MedalId, { label: string; bonus: number; desc: string }> = {
  clean_amputation: { label: 'CLEAN AMPUTATION!', bonus: 150, desc: 'SEVER 15+ CELLS IN ONE CUT' },
  cascade_surgeon: { label: 'CASCADE SURGEON!', bonus: 200, desc: 'COMBO X4+ OR 2+ ORGANS CUT' },
  heartstrike: { label: 'HEARTSTRIKE!', bonus: 250, desc: 'DEVASTATING CORE OR FEEDBACK HIT' },
  no_miss_layer: { label: 'NO-MISS LAYER!', bonus: 300, desc: 'CLEAR LAYER · 0 WINDOWS LOST, 0 SNARES' },
}

export interface Species {
  name: string
  /** Atmospheric ecology title shown on layer entry. */
  ecology: string
  /** Heart rate with no tendrils out, and what each tendril cell adds. */
  bpm: number
  bpmGain: number
  /** Chance per beat that a tip grows a cell (before the field's reach). */
  grow: number
  /** Chance that a growing tip starts a sideways run. */
  side: number
  branch: number
  pod: number
  /** Chance a growing stem matures into a pulsing artery. */
  artery: number
  /** Chance a branching fork forms a bio-electric synapse relay. */
  synapse: number
  /** Chance a mature bend calcifies into 3-HP chitin armor (plus heart shields). */
  chitin: number
  /** Chance a tendril segment becomes a regenerative hydra node. */
  regen: number
  /** Beats between a pod's spores. */
  sporeEvery: number
  /** Lateral drift amplitude for living spores (0 = vertical). */
  sporeSway: number
  maxTips: number
  /** Chance per beat of a new tendril while under `maxTips`. */
  bud: number
  /** Chance per beat that a hole in the ceiling closes. */
  heal: number
  /** Lance ticks a heart takes. Bolts do not hurt it. */
  heartHp: number
  /** Beats between the heart's steps sideways; 0 = it stays. */
  heartMove: number
  /** Beats until a stem hardens to two hits; 0 = never. */
  bark: number
  hearts: number
  /** True on every 5th apex boss layer (or mutated boss daily specimen). */
  boss: boolean
  /** Distinct apex boss species behavior: mitosis (L5), nautilus (L10), overmind (L15). */
  bossKind: BossKind
  /** Display title for boss layers. */
  bossTitle?: string
  startTips: number
  /** Root-beats per window. */
  drain: number
  /** Motes that fill the lance, on a field 32 cells wide (see `chargeNeeded`). */
  charge: number
}

/** The five core species, one per layer; boss layers rotate across 3 distinct apex species. */
export const SPECIES: readonly Species[] = [
  {
    name: 'MOSS', ecology: 'BIOLUME DUSK',
    bpm: 76, bpmGain: 0.2, grow: 0.7, side: 0.24, branch: 0.06, pod: 0.025,
    artery: 0.055, synapse: 0, chitin: 0, regen: 0,
    sporeEvery: 8, sporeSway: 0, maxTips: 6, bud: 0.6, heal: 0.3,
    heartHp: 18, heartMove: 0, bark: 0, hearts: 1, boss: false, bossKind: 'none', startTips: 4, drain: 6, charge: 18,
  },
  {
    name: 'VINE', ecology: 'SYNAPSE STORM',
    bpm: 84, bpmGain: 0.22, grow: 0.8, side: 0.4, branch: 0.13, pod: 0.022,
    artery: 0.05, synapse: 0.08, chitin: 0, regen: 0,
    sporeEvery: 8, sporeSway: 0.7, maxTips: 8, bud: 0.7, heal: 0.3,
    heartHp: 22, heartMove: 5, bark: 0, hearts: 1, boss: false, bossKind: 'none', startTips: 5, drain: 5, charge: 22,
  },
  {
    name: 'CORAL', ecology: 'EMBER REEF',
    bpm: 80, bpmGain: 0.2, grow: 0.72, side: 0.3, branch: 0.08, pod: 0.06,
    artery: 0.05, synapse: 0.03, chitin: 0.075, regen: 0,
    sporeEvery: 6, sporeSway: 1.0, maxTips: 7, bud: 0.62, heal: 0.4,
    heartHp: 25, heartMove: 0, bark: 4, hearts: 1, boss: false, bossKind: 'none', startTips: 5, drain: 5, charge: 24,
  },
  {
    name: 'MYCEL', ecology: 'ABYSSAL AURORA',
    bpm: 88, bpmGain: 0.22, grow: 0.75, side: 0.32, branch: 0.11, pod: 0.04,
    artery: 0.06, synapse: 0.07, chitin: 0.03, regen: 0.06,
    sporeEvery: 7, sporeSway: 1.2, maxTips: 9, bud: 0.8, heal: 0.35,
    heartHp: 18, heartMove: 6, bark: 0, hearts: 2, boss: false, bossKind: 'none', startTips: 6, drain: 4, charge: 28,
  },
  {
    name: 'CROWN', ecology: 'ECLIPSE CORONA',
    bpm: 90, bpmGain: 0.22, grow: 0.78, side: 0.35, branch: 0.12, pod: 0.05,
    artery: 0.075, synapse: 0.065, chitin: 0.07, regen: 0.05,
    sporeEvery: 6, sporeSway: 1.5, maxTips: 10, bud: 0.9, heal: 0.45,
    heartHp: 28, heartMove: 4, bark: 6, hearts: 1, boss: true, bossKind: 'mitosis', bossTitle: 'CROWN MITOSIS',
    startTips: 6, drain: 4, charge: 30,
  },
]

/** Layer 10 (25, 40, ...) apex boss: coiled Chitin carapace with a moving valve slot & outer shell ribs. */
export const NAUTILUS_SPECIES: Species = {
  name: 'NAUTILUS', ecology: 'ABYSSAL SHELL',
  bpm: 92, bpmGain: 0.22, grow: 0.8, side: 0.36, branch: 0.13, pod: 0.055,
  artery: 0.075, synapse: 0.05, chitin: 0.11, regen: 0.05,
  sporeEvery: 5, sporeSway: 1.5, maxTips: 10, bud: 0.9, heal: 0.48,
  heartHp: 44, heartMove: 0, bark: 5, hearts: 1, boss: true, bossKind: 'nautilus', bossTitle: 'ARMORED NAUTILUS',
  startTips: 6, drain: 4, charge: 30,
}

/** Layer 15 (30, 45, ...) apex boss: neural web pulsing synchronized column relays; amputated ganglia shock the heart. */
export const OVERMIND_SPECIES: Species = {
  name: 'OVERMIND', ecology: 'NEURAL CROWN',
  bpm: 94, bpmGain: 0.23, grow: 0.82, side: 0.36, branch: 0.15, pod: 0.05,
  artery: 0.07, synapse: 0.12, chitin: 0.05, regen: 0.06,
  sporeEvery: 5, sporeSway: 1.6, maxTips: 11, bud: 0.95, heal: 0.45,
  heartHp: 50, heartMove: 4, bark: 5, hearts: 1, boss: true, bossKind: 'overmind', bossTitle: 'SYNAPSE OVERMIND',
  startTips: 6, drain: 4, charge: 30,
}

/** Which apex boss species rules layer `layer` (5: mitosis, 10: nautilus, 15: overmind, repeating). */
export function bossKindForLayer(layer: number): BossKind {
  if (layer <= 0 || layer % SPECIES.length !== 0) return 'none'
  const bossIdx = Math.floor((layer - 1) / SPECIES.length) % 3
  return bossIdx === 0 ? 'mitosis' : bossIdx === 1 ? 'nautilus' : 'overmind'
}

/** The species of a layer (1-based), rotating bosses every 5 layers with cycle tier scaling. */
export function speciesFor(layer: number): Species {
  const slot = (layer - 1) % SPECIES.length
  const tier = Math.floor((layer - 1) / SPECIES.length)
  let base = SPECIES[slot]!
  if (slot === SPECIES.length - 1) {
    const bk = bossKindForLayer(layer)
    if (bk === 'nautilus') base = NAUTILUS_SPECIES
    else if (bk === 'overmind') base = OVERMIND_SPECIES
  }
  if (!tier) return base
  // Every cycle is a step up in speed, armor, and exotic organs.
  return {
    ...base,
    bpm: Math.round(base.bpm * (1 + 0.14 * tier)),
    grow: Math.min(0.97, base.grow + 0.07 * tier),
    artery: Math.min(0.12, base.artery + 0.01 * tier),
    synapse: Math.min(0.14, base.synapse + 0.015 * tier),
    chitin: Math.min(0.14, base.chitin + 0.015 * tier),
    regen: Math.min(0.1, base.regen + 0.015 * tier),
    sporeSway: Math.min(2.2, base.sporeSway + 0.35 * tier),
    heartHp: base.heartHp + 6 * tier,
    maxTips: base.maxTips + 2 * tier,
    drain: Math.max(2, base.drain - tier),
    charge: base.charge + 4 * tier,
  }
}

// ---------------------------------------------------------------- daily specimen

export interface DailySpecimen {
  dateKey: string
  seed: number
  latinName: string
  shortName: string
  trait: string
  parCut: number
  lookIndex: number
  species: Species
}

const DAILY_GENERA = [
  'CORALLUS', 'MYCELIUS', 'SYNAPTICUS', 'NAUTILOIDES', 'VASCULARIS',
  'CHITINUS', 'HYDRAFLORA', 'TENTACULUS', 'SPOROPHAGA', 'CORTEXIA',
  'CARAPAX', 'LUMENARIA', 'DENDRITIA', 'PHLOEMIUS', 'APEXIA',
] as const

const DAILY_EPITHETS = [
  'VOLTUS', 'CHOMPUS', 'SEVERUS', 'GLOOPIS', 'NERVOSUS',
  'ARMATUS', 'RUPTURA', 'BIFURCUS', 'SNARIUS', 'PROWLUS',
  'GLOWICUS', 'MITOSUS', 'LURKUS', 'TANGLERIS', 'FULGUR',
] as const

const DAILY_PROFILES: readonly {
  trait: string
  lookIndex: number
  bossKind: BossKind
  hearts: number
  artery: number
  synapse: number
  chitin: number
  regen: number
  bark: number
  heartMove: number
  heartHp: number
  bpm: number
}[] = [
  {
    trait: 'HIGH-VOLTAGE REEF', lookIndex: 1, bossKind: 'overmind', hearts: 1,
    artery: 0.075, synapse: 0.12, chitin: 0.04, regen: 0.04, bark: 0, heartMove: 5, heartHp: 44, bpm: 86,
  },
  {
    trait: 'COILED CARAPACE', lookIndex: 2, bossKind: 'nautilus', hearts: 1,
    artery: 0.085, synapse: 0.04, chitin: 0.11, regen: 0.03, bark: 5, heartMove: 0, heartHp: 38, bpm: 86,
  },
  {
    trait: 'MITOSIS BLOOM', lookIndex: 4, bossKind: 'mitosis', hearts: 1,
    artery: 0.08, synapse: 0.065, chitin: 0.06, regen: 0.05, bark: 4, heartMove: 4, heartHp: 30, bpm: 86,
  },
  {
    trait: 'TWIN-PULSE HYDRA', lookIndex: 3, bossKind: 'none', hearts: 2,
    artery: 0.09, synapse: 0.07, chitin: 0.04, regen: 0.085, bark: 0, heartMove: 5, heartHp: 22, bpm: 86,
  },
  {
    trait: 'BIOLUME CORTEX', lookIndex: 0, bossKind: 'overmind', hearts: 1,
    artery: 0.09, synapse: 0.11, chitin: 0.05, regen: 0.055, bark: 4, heartMove: 4, heartHp: 42, bpm: 85,
  },
]

/** Deterministic 32-bit FNV-1a hash for daily seeding. */
export function hashDailyKey(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return (h || 1) >>> 0
}

/** Today's YYYY-MM-DD key in Europe/Oslo timezone (deterministic across browsers). */
export function osloDateKey(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Oslo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now)
    const y = parts.find(p => p.type === 'year')?.value
    const m = parts.find(p => p.type === 'month')?.value
    const d = parts.find(p => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  } catch { /* fallback below */ }
  return now.toISOString().slice(0, 10)
}

/** Deterministic Oslo-date Daily Specimen: funny Latin name, custom anatomy, and par-cut target. */
export function dailySpecimenFor(dateKey: string): DailySpecimen {
  const seed = hashDailyKey(`invasive-specimen:${dateKey}`)
  const rng = mulberry32(seed)
  const genus = DAILY_GENERA[Math.floor(rng() * DAILY_GENERA.length)]!
  const epithet = DAILY_EPITHETS[Math.floor(rng() * DAILY_EPITHETS.length)]!
  const latinName = `${genus} ${epithet}`
  const prof = DAILY_PROFILES[Math.floor(rng() * DAILY_PROFILES.length)]!
  const parCut = 18 + Math.floor(rng() * 11) // 18..28 cells in a single surgical cut
  const species: Species = {
    name: genus,
    ecology: prof.trait,
    bpm: prof.bpm + Math.floor(rng() * 7) - 3,
    bpmGain: 0.21,
    grow: 0.74 + rng() * 0.08,
    side: 0.32 + rng() * 0.1,
    branch: 0.1 + rng() * 0.05,
    pod: 0.035 + rng() * 0.025,
    artery: prof.artery,
    synapse: prof.synapse,
    chitin: prof.chitin,
    regen: prof.regen,
    sporeEvery: 6 + Math.floor(rng() * 2),
    sporeSway: 0.9 + rng() * 0.6,
    maxTips: 8 + Math.floor(rng() * 3),
    bud: 0.78 + rng() * 0.14,
    heal: 0.36 + rng() * 0.1,
    heartHp: prof.heartHp + Math.floor(rng() * 5),
    heartMove: prof.heartMove,
    bark: prof.bark,
    hearts: prof.hearts,
    boss: prof.bossKind !== 'none',
    bossKind: prof.bossKind,
    bossTitle: latinName,
    startTips: 5,
    drain: 4,
    charge: 24 + Math.floor(rng() * 5),
  }
  return {
    dateKey,
    seed,
    latinName,
    shortName: genus,
    trait: prof.trait,
    parCut,
    lookIndex: prof.lookIndex,
    species,
  }
}

/** Score multiplier for surgical combo level `combo` (0..MAX_COMBO). */
export function comboMultiplier(combo: number): number {
  if (combo <= 1) return 1
  if (combo >= MAX_COMBO) return 5
  return 1 + (combo - 1) * 0.5
}

// ---------------------------------------------------------------- state

export interface Tip { x: number; y: number; run: number; sdir: number; len: number; creep: boolean }
export interface Heart { x: number; y: number; hp: number; maxHp: number; alive: boolean; dir: number; mutated: boolean }
export interface House { x0: number; x1: number; lights: number; drain: number; roots: number }
export interface Bolt { col: number; y: number }
export interface Spore { x: number; y: number; vx?: number; sway?: number; phase?: number; age?: number; electric?: boolean; speedMult?: number }
export interface Mote { x: number; y: number; vx: number; vy: number; rich?: boolean }

export type GameEvent =
  | { t: 'shot' }
  | { t: 'pop'; x: number; y: number; kind: number; chain: number; severed: boolean }
  | { t: 'clank'; x: number; y: number; kind: number; hpLeft: number }
  | { t: 'sever'; x: number; y: number; n: number; score: number; combo: number; rootsCut: number; arteriesCut: number; chitinCut: number; synapsesCut: number; regenCut: number }
  | { t: 'artery'; x: number; y: number; ruptured: boolean }
  | { t: 'synapse'; x: number; y: number; targets: { x: number; y: number }[] }
  | { t: 'regen'; x: number; y: number }
  | { t: 'mutate'; x: number; y: number; split: boolean }
  | { t: 'aortaHeal'; x: number; y: number }
  | { t: 'nautilusValve'; x: number; y: number; offset: number }
  | { t: 'bossPhase'; boss: BossKind; action: 'expose' | 'close' | 'surge'; x: number; y: number }
  | { t: 'overmindCharge'; nodes: { x: number; y: number }[] }
  | { t: 'overmindPulse'; nodes: { x: number; y: number }[] }
  | { t: 'feedbackShock'; fromX: number; fromY: number; toX: number; toY: number; damage: number; count: number; amplified: boolean }
  | { t: 'medal'; id: MedalId; label: string; bonus: number; x: number; y: number }
  | { t: 'dailyPar'; parCut: number; cut: number }
  | { t: 'dailyClear'; score: number; parMet: boolean; bestCut: number }
  | { t: 'combo'; combo: number }
  | { t: 'lanceReady' }
  | { t: 'beat'; n: number }
  | { t: 'heartHit'; x: number; y: number; ratio: number }
  | { t: 'heartDown'; x: number; y: number; last: boolean }
  | { t: 'latch'; house: number }
  | { t: 'window'; house: number; lights: number }
  | { t: 'relight' }
  | { t: 'spore'; x: number; y: number }
  | { t: 'sporePop'; x: number; y: number }
  | { t: 'stun' }
  | { t: 'mote'; rich: boolean }
  | { t: 'lance'; on: boolean }
  | { t: 'layer'; n: number }
  | { t: 'over' }

export type Phase = 'descend' | 'play' | 'collapse' | 'between' | 'over'

export interface Input {
  /** -1, 0 or 1: keys. */
  move: number
  /** A cell coordinate the cannon jumps to (touch, mouse), or null. */
  target: number | null
  fire: boolean
}

export interface Game {
  cols: number
  rows: number
  /** Rows of ceiling. */
  body: number
  /** A size asked for mid-run; taken at the next layer. */
  nextCols: number
  nextRows: number
  /** Original RNG supplied to createGame; restored when returning from Daily Specimen to Invasion/Demo. */
  baseRng: Rng
  rng: Rng
  kind: Uint8Array
  hp: Uint8Array
  /** The beat a cell was born on. */
  birth: Uint16Array
  /** Steps to the nearest heart; -1 = cut off. */
  dist: Int16Array
  /** When a severed cell pops; 0 = alive. */
  dieAt: Float32Array
  dying: number[]
  queue: Int32Array
  scratch: Int16Array
  tips: Tip[]
  hearts: Heart[]
  houses: House[]
  cannon: { x: number; stun: number; grace: number }
  bolts: Bolt[]
  spores: Spore[]
  motes: Mote[]
  charge: number
  lance: number
  lanceAcc: number
  /** Bonus seconds added to the active Lance by burning arteries. */
  lanceExt: number
  /** True once the >=80% Lance charge alert has fired for this cycle. */
  lanceWarned: boolean
  /** Row the lance beam stops at this frame (-1 = the top). */
  beamTop: number
  fireAcc: number
  score: number
  layer: number
  species: Species
  phase: Phase
  phaseT: number
  demo: boolean
  over: boolean
  time: number
  beats: number
  beatT: number
  beatInterval: number
  /** Tendril cells alive at the last beat. */
  tendrils: number
  chain: number
  dirty: boolean
  cutX: number
  cutY: number
  /** Surgical combo count and decay timer. */
  combo: number
  comboTimer: number
  maxCombo: number
  /** The longest cut of the run. */
  bestCut: number
  totalSevered: number
  heartsKilled: number
  /** Seconds of cardiac calm remaining after rupturing an artery. */
  arteryCalm: number
  /** Whether the CROWN mitosis boss has already split. */
  bossSplit: boolean
  /** Active mode: main endless Invasion (Hall of Fame) or deterministic Daily Specimen. */
  mode: GameMode
  daily: DailySpecimen | null
  dailyCleared: boolean
  dailyParMet: boolean
  /** Armored Nautilus rotating valve slot (-1, 0, or 1 relative to heart.x). */
  nautilusValve: number
  nautilusDir: number
  /** Seconds remaining while the Armored Nautilus inner core is cracked wide open. */
  nautilusExposed: number
  nautilusChitinBroken: number
  /** Synapse Overmind telegraph charge state and active relay columns. */
  overmindCharged: boolean
  overmindPulseCols: number[]
  overmindRegrowCd: number
  /** Surgical precision medals earned across the run, plus per-layer de-dup & accuracy trackers. */
  medals: Record<MedalId, number>
  layerMedals: Set<MedalId>
  layerWindowsLost: number
  layerStuns: number
  lanceHeartHits: number
  events: GameEvent[]
  ai: { col: number; until: number }
}

export interface GameOptions { cols: number; rows: number; rng?: Rng }

const DESCEND_TIME = 1.6
const BETWEEN_TIME = 2.4

export function bodyRows(rows: number): number {
  return Math.max(5, Math.min(8, Math.round(rows * 0.17)))
}

/**
 * How angry the heart is, 0–1: it climbs for as long as a layer is left
 * alive (full after `RAGE_BEATS`). It beats faster and sends more tendrils,
 * so holding the line is not enough: the heart has to die.
 */
export function rage(g: Game): number {
  return Math.min(1, g.beats / RAGE_BEATS)
}

/** Motes that fill the lance: a wider field sheds more of them, so it asks for more. */
export function chargeNeeded(g: Game): number {
  return Math.max(6, Math.round(g.species.charge * g.cols / 32))
}

/** A wider field carries more tendrils: the same number per roof. */
function tipLimit(g: Game): number {
  return Math.max(3, Math.round(g.species.maxTips * (1 + rage(g)) * g.cols / 32))
}

/** How fast tendrils must be to cross a field this tall in about the same time. */
function reach(g: Game): number {
  return Math.max(0.45, Math.min(1.15, (g.rows - g.body) / 38))
}

function alloc(g: Game, cols: number, rows: number) {
  g.cols = cols
  g.rows = rows
  g.body = bodyRows(rows)
  const n = cols * rows
  g.kind = new Uint8Array(n)
  g.hp = new Uint8Array(n)
  g.birth = new Uint16Array(n)
  g.dist = new Int16Array(n)
  g.dieAt = new Float32Array(n)
  g.queue = new Int32Array(n)
  g.scratch = new Int16Array(n)
}

function layoutHouses(cols: number, old: House[] | null): House[] {
  const n = cols >= 47 ? 6 : cols >= 36 ? 5 : cols >= 25 ? 4 : 3
  const gap = (cols - n * HOUSE_W) / (n + 1)
  const out: House[] = []
  for (let i = 0; i < n; i++) {
    const x0 = Math.round(gap * (i + 1) + HOUSE_W * i)
    out.push({ x0, x1: x0 + HOUSE_W - 1, lights: old?.[i]?.lights ?? WINDOWS, drain: 0, roots: 0 })
  }
  // A narrower field has fewer houses: keep the windows that were lit.
  if (old && old.length > n) {
    let spare = 0
    for (let i = n; i < old.length; i++) spare += old[i]!.lights
    for (const h of out) { const add = Math.min(WINDOWS - h.lights, spare); h.lights += add; spare -= add }
  }
  return out
}

function emptyMedals(): Record<MedalId, number> {
  return { clean_amputation: 0, cascade_surgeon: 0, heartstrike: 0, no_miss_layer: 0 }
}

function awardMedal(g: Game, id: MedalId, x: number, y: number) {
  if (g.demo || g.layerMedals.has(id)) return
  g.layerMedals.add(id)
  g.medals[id] = (g.medals[id] ?? 0) + 1
  const meta = MEDAL_META[id]
  g.score += meta.bonus
  g.events.push({ t: 'medal', id, label: meta.label, bonus: meta.bonus, x, y })
}

export function createGame(o: GameOptions): Game {
  const baseRng = o.rng ?? Math.random
  const g = {
    nextCols: o.cols, nextRows: o.rows,
    baseRng,
    rng: baseRng,
    dying: [], tips: [], hearts: [], houses: [],
    cannon: { x: o.cols / 2, stun: 0, grace: 0 },
    bolts: [], spores: [], motes: [],
    charge: 0, lance: 0, lanceAcc: 0, lanceExt: 0, lanceWarned: false, beamTop: -1, fireAcc: 0,
    score: 0, layer: 1, species: SPECIES[0]!,
    phase: 'descend', phaseT: 0, demo: true, over: false,
    time: 0, beats: 0, beatT: 0, beatInterval: 1, tendrils: 0,
    chain: 0, dirty: false, cutX: 0, cutY: 0,
    combo: 0, comboTimer: 0, maxCombo: 0, bestCut: 0, totalSevered: 0, heartsKilled: 0,
    arteryCalm: 0, bossSplit: false,
    mode: 'invasion', daily: null, dailyCleared: false, dailyParMet: false,
    nautilusValve: 0, nautilusDir: 1, nautilusExposed: 0, nautilusChitinBroken: 0,
    overmindCharged: false, overmindPulseCols: [], overmindRegrowCd: 0,
    medals: emptyMedals(), layerMedals: new Set<MedalId>(),
    layerWindowsLost: 0, layerStuns: 0, lanceHeartHits: 0,
    events: [], ai: { col: -1, until: 0 },
  } as unknown as Game
  alloc(g, o.cols, o.rows)
  g.houses = layoutHouses(g.cols, null)
  buildLayer(g)
  return g
}

/** Ask for another field size; a run takes it at its next layer, the demo at once. */
export function setField(g: Game, cols: number, rows: number) {
  g.nextCols = cols
  g.nextRows = rows
  if (g.demo && (cols !== g.cols || rows !== g.rows)) startDemo(g)
}

function reset(g: Game, demo: boolean, mode: GameMode = 'invasion', daily: DailySpecimen | null = null) {
  g.demo = demo
  g.mode = mode
  g.daily = daily
  g.dailyCleared = false
  g.dailyParMet = false
  g.over = false
  g.score = 0
  g.layer = 1
  g.charge = 0
  g.lance = 0
  g.lanceExt = 0
  g.lanceWarned = false
  g.combo = 0
  g.comboTimer = 0
  g.maxCombo = 0
  g.bestCut = 0
  g.totalSevered = 0
  g.heartsKilled = 0
  g.arteryCalm = 0
  g.bossSplit = false
  g.nautilusValve = 0
  g.nautilusDir = 1
  g.nautilusExposed = 0
  g.nautilusChitinBroken = 0
  g.overmindCharged = false
  g.overmindPulseCols = []
  g.overmindRegrowCd = 0
  g.medals = emptyMedals()
  g.layerMedals = new Set<MedalId>()
  g.layerWindowsLost = 0
  g.layerStuns = 0
  g.lanceHeartHits = 0
  g.time = 0
  g.bolts = []
  g.spores = []
  g.motes = []
  g.events = []
  g.houses = []
  g.cannon.stun = 0
  g.cannon.grace = 0
  g.rng = daily ? mulberry32(daily.seed) : g.baseRng
  buildLayer(g)
  g.cannon.x = g.cols / 2
}

export function startDemo(g: Game) { reset(g, true, 'invasion', null) }
export function startRun(g: Game) { reset(g, false, 'invasion', null) }
/** Starts today's deterministic Oslo-date Daily Specimen dissection run. */
export function startDaily(g: Game, dateKey?: string): DailySpecimen {
  const spec = dailySpecimenFor(dateKey ?? osloDateKey())
  reset(g, false, 'daily', spec)
  return spec
}

/** A new ceiling for `g.layer`: flesh, hearts, arteries, shields, and the first tendrils. */
export function buildLayer(g: Game) {
  if (g.nextCols !== g.cols || g.nextRows !== g.rows || !g.houses.length) {
    const old = g.houses.length ? g.houses : null
    if (g.nextCols !== g.cols || g.nextRows !== g.rows) alloc(g, g.nextCols, g.nextRows)
    g.houses = layoutHouses(g.cols, old)
    g.cannon.x = Math.max(0.5, Math.min(g.cols - 0.5, g.cannon.x))
    g.bolts = []
    g.spores = []
    g.motes = []
  }
  const sp = g.species = (g.mode === 'daily' && g.daily) ? g.daily.species : speciesFor(g.layer)
  g.kind.fill(EMPTY)
  g.hp.fill(0)
  g.dieAt.fill(0)
  g.birth.fill(0)
  g.dying = []
  g.tips = []
  g.hearts = []
  g.beats = 0
  g.beatT = 0
  g.chain = 0
  g.dirty = false
  g.tendrils = 0
  g.arteryCalm = 0
  g.bossSplit = false
  g.nautilusValve = 0
  g.nautilusDir = 1
  g.nautilusExposed = 0
  g.nautilusChitinBroken = 0
  g.overmindCharged = false
  g.overmindPulseCols = []
  g.overmindRegrowCd = 0
  g.layerMedals = new Set<MedalId>()
  g.layerWindowsLost = 0
  g.layerStuns = 0
  g.lanceHeartHits = 0
  g.beatInterval = 60 / sp.bpm
  g.charge = 0
  g.lance = 0
  g.lanceExt = 0
  g.lanceWarned = false
  for (const h of g.houses) { h.drain = 0; h.roots = 0 }
  for (let y = 0; y < g.body; y++) for (let x = 0; x < g.cols; x++) {
    const i = y * g.cols + x
    g.kind[i] = FLESH
    g.hp[i] = 1
  }
  // The underside is ragged: here and there the flesh hangs a cell lower.
  if (g.body < g.rows - 4) {
    let run = 0
    for (let x = 0; x < g.cols; x++) {
      if (run > 0) run--
      else if (g.rng() < 0.22) run = 1 + Math.floor(g.rng() * 3)
      else continue
      const i = g.body * g.cols + x
      g.kind[i] = FLESH
      g.hp[i] = 1
    }
  }
  const hy = Math.max(1, g.body - 4)
  for (let h = 0; h < sp.hearts; h++) {
    const span = g.cols - 6
    let hx: number
    if (sp.bossKind === 'nautilus') {
      // Center the Nautilus so both coiled shell ribs have room to flank the carapace.
      const pad = g.cols >= 16 ? 5 : 3
      hx = Math.max(pad, Math.min(g.cols - 1 - pad, Math.floor(g.cols / 2) + Math.floor((g.rng() - 0.5) * 3)))
    } else if (sp.bossKind === 'overmind') {
      hx = Math.max(3, Math.min(g.cols - 4, Math.floor(g.cols / 2) + Math.floor((g.rng() - 0.5) * 4)))
    } else {
      hx = sp.hearts === 1
        ? 3 + Math.floor(span * (0.3 + g.rng() * 0.4))
        : 3 + Math.floor(span * (h === 0 ? 0.08 + g.rng() * 0.3 : 0.62 + g.rng() * 0.3))
    }
    const heart: Heart = {
      x: hx, y: hy, hp: sp.heartHp, maxHp: sp.heartHp,
      alive: true, dir: g.rng() < 0.5 ? -1 : 1, mutated: false,
    }
    g.hearts.push(heart)
    stampHeart(g, heart)
    if (sp.bossKind === 'nautilus') {
      stampNautilusCarapace(g, heart)
      stampNautilusRibs(g, heart)
    } else if (sp.bossKind === 'overmind') {
      stampHeartAnatomy(g, heart, sp)
      stampOvermindWeb(g)
    } else {
      // Vascular arteries radiate from beneath the heart into the ceiling underside.
      stampHeartAnatomy(g, heart, sp)
    }
  }
  flood(g, g.dist, -1)
  for (let i = 0; i < Math.round(sp.startTips * g.cols / 32); i++) bud(g)
  g.phase = 'descend'
  g.phaseT = 0
  g.events.push({ t: 'layer', n: g.layer })
}

/** Stamps pulsing arterial conduits (and chitin plates on armored species) below a heart. */
function stampHeartAnatomy(g: Game, h: Heart, sp: Species) {
  const below = h.y + 2
  if (below >= g.body) return
  // Pair of lateral artery vessels feeding out from the heart's lower flank.
  if (sp.artery > 0) {
    for (const dx of [-2, 2]) {
      const ax = h.x + dx
      if (ax > 0 && ax < g.cols - 1) {
        const i = below * g.cols + ax
        if (g.kind[i] === FLESH) setCell(g, ax, below, ARTERY)
      }
    }
  }
  // Armored species grow a protective chitin shield right beneath the heart.
  if (sp.chitin >= 0.06) {
    const shieldY = Math.min(g.body - 1, below)
    for (let dx = -1; dx <= 1; dx++) {
      const sx = h.x + dx
      if (sx >= 0 && sx < g.cols && g.kind[shieldY * g.cols + sx] === FLESH) {
        setCell(g, sx, shieldY, CHITIN)
        g.hp[shieldY * g.cols + sx] = 3
      }
    }
  }
}

function stampHeart(g: Game, h: Heart) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = h.x + dx
    const y = h.y + dy
    if (x < 0 || y < 0 || x >= g.cols || y >= g.body) continue
    const i = y * g.cols + x
    g.kind[i] = HEART
    g.hp[i] = 1
    g.dieAt[i] = 0
  }
}

/** Stamps an Aorta artery bridge connecting two live hearts along the ceiling underside. */
function stampAortaBridge(g: Game, a: Heart, b: Heart) {
  const y = Math.min(g.body - 1, Math.max(a.y, b.y) + 2)
  if (y <= 0 || y >= g.body) return
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  for (let x = x0; x <= x1; x++) {
    const i = y * g.cols + x
    if (g.kind[i] === FLESH || g.kind[i] === EMPTY) setCell(g, x, y, ARTERY)
  }
}

/**
 * Stamps the Armored Nautilus coiled Chitin carapace immediately under its heart,
 * leaving one moving vulnerable valve channel open at `h.x + g.nautilusValve`.
 */
function stampNautilusCarapace(g: Game, h: Heart) {
  const valveY = Math.min(g.body - 1, h.y + 2)
  if (valveY <= 0 || valveY >= g.body) return
  // Carapace shoulders flanking the heart's lower rim.
  for (const dx of [-2, 2]) {
    const sx = h.x + dx
    if (sx > 0 && sx < g.cols - 1) {
      const i = valveY * g.cols + sx
      if (g.kind[i] !== HEART) setCell(g, sx, valveY, CHITIN)
      const upper = (valveY - 1) * g.cols + sx
      if (valveY - 1 > 0 && g.kind[upper] === FLESH) setCell(g, sx, valveY - 1, CHITIN)
    }
  }
  // Three core columns beneath the heart: two sealed with 3-HP Chitin, one open valve slot.
  for (let dx = -1; dx <= 1; dx++) {
    const sx = h.x + dx
    if (sx < 0 || sx >= g.cols) continue
    if (dx === g.nautilusValve) {
      for (let y = valveY; y < g.body; y++) {
        const i = y * g.cols + sx
        if (g.kind[i] && g.kind[i] !== HEART) removeCell(g, i)
      }
      // Clear hanging ragged ceiling flesh directly under the open valve slot.
      if (g.body < g.rows && g.kind[g.body * g.cols + sx] === FLESH) removeCell(g, g.body * g.cols + sx)
    } else {
      const i = valveY * g.cols + sx
      if (g.kind[i] !== HEART) setCell(g, sx, valveY, CHITIN)
    }
  }
}

/**
 * Stamps coiled outer Chitin Shell Ribs flanking the Nautilus on soft vascular
 * hinge stalks (open air beneath each stalk column so one surgical bolt severs
 * the whole curved rib and cracks the inner core open!).
 */
function stampNautilusRibs(g: Game, h: Heart) {
  if (g.body + 3 >= g.rows - 2) return
  for (const side of [-1, 1] as const) {
    const inDir = -side
    const dist = g.cols >= 18 ? 4 : 3
    let stalkX = h.x + side * dist
    if (stalkX < 1 || stalkX > g.cols - 2) stalkX = Math.max(1, Math.min(g.cols - 2, h.x + side * 3))
    const in1 = stalkX + inDir
    const in2 = stalkX + inDir * 2
    if (in1 < 0 || in1 >= g.cols) continue
    const ceilingIdx = (g.body - 1) * g.cols + stalkX
    if (!g.kind[ceilingIdx] || g.dieAt[ceilingIdx]) setCell(g, stalkX, g.body - 1, FLESH)
    // Soft vascular hinge stalk in `stalkX` (with open air beneath it and above the hanging rib!).
    const stem0 = g.body * g.cols + stalkX
    const hinge = (g.body + 1) * g.cols + stalkX
    if (!g.kind[stem0] || g.kind[stem0] === FLESH) setCell(g, stalkX, g.body, STEM)
    if (!g.kind[hinge]) setCell(g, stalkX, g.body + 1, ARTERY)
    // Clear any ragged ceiling flesh directly above the curved rib so the hinge stalk is its sole anchor!
    if (g.kind[g.body * g.cols + in1] === FLESH) removeCell(g, g.body * g.cols + in1)
    if (in2 >= 1 && in2 <= g.cols - 2 && g.kind[g.body * g.cols + in2] === FLESH) removeCell(g, g.body * g.cols + in2)
    // Coiled 3-HP Chitin rib curving inward toward the Nautilus center.
    const ribCells: [number, number][] = [
      [in1, g.body + 1],
      [in1, g.body + 2],
    ]
    if (in2 >= 1 && in2 <= g.cols - 2 && Math.abs(in2 - h.x) >= 1) {
      ribCells.push([in2, g.body + 2], [in2, g.body + 3])
    }
    for (const [rx, ry] of ribCells) {
      if (ry >= g.rows - 2) continue
      const ri = ry * g.cols + rx
      if (!g.kind[ri]) setCell(g, rx, ry, CHITIN)
    }
  }
}

/** Cracks the Armored Nautilus carapace wide open for `NAUTILUS_EXPOSED_TIME` seconds. */
function exposeNautilusCore(g: Game) {
  const h = g.hearts.find(q => q.alive)
  if (!h || g.nautilusExposed > 0) return
  g.nautilusExposed = NAUTILUS_EXPOSED_TIME
  g.nautilusChitinBroken = 0
  const valveY = Math.min(g.body - 1, h.y + 2)
  // Shatter all Chitin plates under the heart so all 3 core columns are exposed!
  let bonusMotes = 0
  for (let dx = -1; dx <= 1; dx++) {
    const sx = h.x + dx
    if (sx < 0 || sx >= g.cols) continue
    for (let y = valveY; y < g.body; y++) {
      const i = y * g.cols + sx
      const k = g.kind[i]!
      if (k && k !== HEART) {
        removeCell(g, i)
        g.events.push({ t: 'pop', x: sx, y, kind: k, chain: 0, severed: false })
        if (bonusMotes < 2) { spawnMote(g, sx, y, true); bonusMotes++ }
      }
    }
  }
  // Soften shoulder plates to flesh so ceiling stays whole while shell visibly cracks.
  for (const dx of [-2, 2]) {
    const sx = h.x + dx
    if (sx > 0 && sx < g.cols - 1 && valveY > 0 && valveY < g.body) {
      if (g.kind[valveY * g.cols + sx] === CHITIN) setCell(g, sx, valveY, FLESH)
    }
  }
  g.arteryCalm = Math.max(g.arteryCalm, ARTERY_CALM_TIME * 0.8)
  g.events.push({ t: 'bossPhase', boss: 'nautilus', action: 'expose', x: h.x, y: h.y })
  g.dirty = true
  g.cutX = h.x
  g.cutY = valveY
}

/** Stamps one hanging bent-neck Neural Relay Ganglion for the Synapse Overmind. */
function stampOvermindGanglion(g: Game, neckX: number, side: 1 | -1): boolean {
  const nodeX = neckX + side
  if (neckX < 1 || neckX >= g.cols - 1 || nodeX < 1 || nodeX >= g.cols - 1) return false
  if (g.body + 4 >= g.rows - 2) return false
  // Ensure ceiling feed above neckX.
  const ceil = (g.body - 1) * g.cols + neckX
  if (!g.kind[ceil] || g.dieAt[ceil]) return false
  // Ensure clean space above nodeX (no ragged ceiling flesh bypassing the surgical neck).
  const aboveNode = g.body * g.cols + nodeX
  if (g.kind[aboveNode] && g.kind[aboveNode] !== FLESH) return false
  // Ensure clean space so the ganglion hangs as a distinct amputatable branch.
  const coords: [number, number, number][] = [
    [neckX, g.body, STEM],
    [neckX, g.body + 1, ARTERY],
    [nodeX, g.body + 1, STEM],
    [nodeX, g.body + 2, SYNAPSE],
    [nodeX, g.body + 3, STEM],
    [nodeX, g.body + 4, TIP],
  ]
  for (const [cx, cy] of coords) {
    const k = g.kind[cy * g.cols + cx]!
    if (k && !(cy === g.body && k === FLESH)) return false
  }
  if (g.kind[aboveNode] === FLESH) removeCell(g, aboveNode)
  for (const [cx, cy, kind] of coords) setCell(g, cx, cy, kind)
  g.tips.push({ x: nodeX, y: g.body + 4, run: 0, sdir: 0, len: 5, creep: false })
  return true
}

/** Stamps the Synapse Overmind's initial neural web of 2-3 Relay Ganglia across columns. */
function stampOvermindWeb(g: Game) {
  const targets = g.cols >= 22
    ? [Math.max(2, Math.round(g.cols * 0.22)), Math.round(g.cols * 0.5), Math.min(g.cols - 3, Math.round(g.cols * 0.78))]
    : [Math.max(2, Math.round(g.cols * 0.28)), Math.min(g.cols - 3, Math.round(g.cols * 0.72))]
  for (let idx = 0; idx < targets.length; idx++) {
    const nx = targets[idx]!
    const side: 1 | -1 = idx === targets.length - 1 ? -1 : 1
    if (!stampOvermindGanglion(g, nx, side)) stampOvermindGanglion(g, nx, side === 1 ? -1 : 1)
  }
}

/** Collects all live connected SYNAPSE relay ganglia coordinates on the grid. */
function liveSynapseNodes(g: Game): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < g.kind.length; i++) {
    if (g.kind[i] === SYNAPSE && !g.dieAt[i] && g.dist[i] !== -1) {
      const x = i % g.cols
      out.push({ x, y: (i - x) / g.cols })
    }
  }
  return out
}

/**
 * Amputating (or popping) Overmind relay ganglia fires a neural feedback shock
 * straight back into the Overmind heart — massive damage on surgical amputation!
 */
function overmindFeedbackShock(g: Game, fromX: number, fromY: number, count: number, amplified: boolean) {
  const h = g.hearts.find(q => q.alive)
  if (!h || g.phase !== 'play') return
  const perNode = amplified ? OVERMIND_FEEDBACK_DMG : 2
  const damage = Math.min(20, Math.max(1, count * perNode))
  h.hp -= damage
  if (amplified) {
    // Amputating a relay ganglion interrupts any pending synchronized lightning pulse!
    g.overmindCharged = false
    g.overmindPulseCols = []
    g.score += 150 * count
    for (let m = 0; m < Math.min(2, count); m++) spawnMote(g, fromX, fromY, true)
  }
  g.events.push({
    t: 'feedbackShock', fromX, fromY, toX: h.x, toY: h.y,
    damage, count, amplified,
  })
  g.events.push({ t: 'heartHit', x: h.x, y: h.y, ratio: Math.max(0, h.hp / h.maxHp) })
  if (amplified && damage >= OVERMIND_FEEDBACK_DMG) awardMedal(g, 'heartstrike', h.x, h.y)
  // Trigger Overmind Phase-2 NEURAL OVERDRIVE if feedback shock drops it past 50% HP!
  if (!g.bossSplit && h.hp > 0 && h.hp <= Math.floor(h.maxHp / 2)) {
    g.bossSplit = true
    h.mutated = true
    stampOvermindWeb(g)
    g.events.push({ t: 'bossPhase', boss: 'overmind', action: 'surge', x: h.x, y: h.y })
  }
  if (h.hp <= 0) killHeart(g, h)
}

// ---------------------------------------------------------------- connectivity

/**
 * Steps from the nearest live heart into `dist` (-1 where no heart is
 * reached), walking live tissue. `skip` is a cell treated as gone (the
 * autopilot asks what a cut would sever). Returns the cells reached.
 */
export function flood(g: Game, dist: Int16Array, skip: number): number {
  const { cols, rows, kind, dieAt, queue } = g
  dist.fill(-1)
  let head = 0
  let tail = 0
  for (const h of g.hearts) {
    if (!h.alive) continue
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = h.x + dx
      const y = h.y + dy
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue
      const i = y * cols + x
      if (kind[i] !== HEART || dist[i] !== -1 || i === skip) continue
      dist[i] = 0
      queue[tail++] = i
    }
  }
  while (head < tail) {
    const i = queue[head++]!
    const d = dist[i]! + 1
    const x = i % cols
    const y = (i - x) / cols
    if (x > 0) { const j = i - 1; if (kind[j] && dist[j] === -1 && !dieAt[j] && j !== skip) { dist[j] = d; queue[tail++] = j } }
    if (x < cols - 1) { const j = i + 1; if (kind[j] && dist[j] === -1 && !dieAt[j] && j !== skip) { dist[j] = d; queue[tail++] = j } }
    if (y > 0) { const j = i - cols; if (kind[j] && dist[j] === -1 && !dieAt[j] && j !== skip) { dist[j] = d; queue[tail++] = j } }
    if (y < rows - 1) { const j = i + cols; if (kind[j] && dist[j] === -1 && !dieAt[j] && j !== skip) { dist[j] = d; queue[tail++] = j } }
  }
  return tail
}

/** Live tissue cells. */
export function tissue(g: Game): number {
  let n = 0
  for (let i = 0; i < g.kind.length; i++) if (g.kind[i] && !g.dieAt[i]) n++
  return n
}

/** What shooting out cell `i` would sever: the cells that would lose their heart. */
export function cutValue(g: Game, i: number): { n: number; roots: number } {
  const before = tissue(g)
  const reached = flood(g, g.scratch, i)
  let roots = 0
  for (let j = 0; j < g.kind.length; j++) if (g.kind[j] === ROOT && !g.dieAt[j] && g.scratch[j] === -1 && j !== i) roots++
  return { n: Math.max(0, before - 1 - reached), roots }
}

/** Detailed surgical preview for the aiming sightline and autopilot. */
export function inspectCut(g: Game, i: number): {
  n: number; roots: number; arteries: number; chitin: number; synapses: number; regen: number
} {
  const before = tissue(g)
  const reached = flood(g, g.scratch, i)
  let roots = 0
  let arteries = 0
  let chitin = 0
  let synapses = 0
  let regen = 0
  for (let j = 0; j < g.kind.length; j++) {
    if (j === i || g.dieAt[j] || g.scratch[j] !== -1) continue
    const k = g.kind[j]
    if (k === ROOT) roots++
    else if (k === ARTERY) arteries++
    else if (k === CHITIN) chitin++
    else if (k === SYNAPSE) synapses++
    else if (k === REGEN) regen++
  }
  return { n: Math.max(0, before - 1 - reached), roots, arteries, chitin, synapses, regen }
}

/** After a cut: everything that lost its heart starts to die, rippling out from the cut. */
function sever(g: Game) {
  g.dirty = false
  flood(g, g.dist, -1)
  let n = 0
  let rootsCut = 0
  let arteriesCut = 0
  let chitinCut = 0
  let synapsesCut = 0
  let regenCut = 0
  const newlySevered: number[] = []
  for (let i = 0; i < g.kind.length; i++) {
    if (!g.kind[i] || g.dieAt[i] || g.dist[i] !== -1) continue
    newlySevered.push(i)
    const k = g.kind[i]!
    if (k === ROOT) rootsCut++
    else if (k === ARTERY) arteriesCut++
    else if (k === CHITIN) chitinCut++
    else if (k === SYNAPSE) synapsesCut++
    else if (k === REGEN) regenCut++
    n++
  }
  if (!n) return
  // Pressurized arteries ripple the death wave faster.
  const stepDelay = arteriesCut > 0 ? 0.02 : 0.028
  for (const i of newlySevered) {
    const x = i % g.cols
    const y = (i - x) / g.cols
    const d = Math.abs(x - g.cutX) + Math.abs(y - g.cutY)
    g.dieAt[i] = g.time + 0.045 + Math.min(1.35, d * stepDelay)
    g.dying.push(i)
  }
  dropDeadTips(g)
  // Surgical combo climbs on real cuts (>= 3 severed cells) or root amputations.
  const prevCombo = g.combo
  if (n >= 3 || rootsCut > 0) {
    const boost = n >= 30 ? 2 : 1
    g.combo = Math.min(MAX_COMBO, g.combo + boost)
    g.comboTimer = COMBO_WINDOW
    if (g.combo > g.maxCombo) g.maxCombo = g.combo
    const hitMilestone =
      (prevCombo < 3 && g.combo >= 3) ||
      (prevCombo < 5 && g.combo >= 5) ||
      (prevCombo < MAX_COMBO && g.combo >= MAX_COMBO)
    if (hitMilestone) g.events.push({ t: 'combo', combo: g.combo })
  }
  // Severing an artery sends a calming cardiac shock back toward the heart.
  if (arteriesCut > 0) {
    g.arteryCalm = Math.max(g.arteryCalm, ARTERY_CALM_TIME)
    g.events.push({ t: 'artery', x: g.cutX, y: g.cutY, ruptured: false })
  }
  const organBonus = arteriesCut * 15 + chitinCut * 12 + regenCut * 10 + synapsesCut * 10 + rootsCut * 25
  const base = n * (2 + Math.floor(n / 8)) + organBonus
  const score = Math.round(base * comboMultiplier(g.combo))
  g.score += score
  g.totalSevered += n
  if (n > g.bestCut) g.bestCut = n
  g.events.push({
    t: 'sever', x: g.cutX, y: g.cutY, n, score,
    combo: g.combo, rootsCut, arteriesCut, chitinCut, synapsesCut, regenCut,
  })
  // Surgical Precision Medals!
  if (n >= 15) awardMedal(g, 'clean_amputation', g.cutX, g.cutY)
  if (g.combo >= 4 || (arteriesCut + chitinCut + synapsesCut + regenCut) >= 2) {
    awardMedal(g, 'cascade_surgeon', g.cutX, g.cutY)
  }
  // Daily Specimen Par-Cut target check!
  if (g.mode === 'daily' && g.daily && !g.dailyParMet && g.bestCut >= g.daily.parCut) {
    g.dailyParMet = true
    g.score += 500
    g.events.push({ t: 'dailyPar', parCut: g.daily.parCut, cut: g.bestCut })
  }
  // Boss-specific surgical payoffs!
  if (g.species.bossKind === 'nautilus' && chitinCut >= 2 && g.nautilusExposed <= 0) {
    exposeNautilusCore(g)
  }
  if (g.species.bossKind === 'overmind' && synapsesCut > 0) {
    overmindFeedbackShock(g, g.cutX, g.cutY, synapsesCut, true)
  }
}

function dropDeadTips(g: Game) {
  g.tips = g.tips.filter(t => {
    const i = t.y * g.cols + t.x
    return g.kind[i] === TIP && !g.dieAt[i]
  })
}

// ---------------------------------------------------------------- damage

function removeCell(g: Game, i: number) {
  g.kind[i] = EMPTY
  g.hp[i] = 0
  g.dieAt[i] = 0
}

function spawnMote(g: Game, x: number, y: number, rich = false) {
  if (g.motes.length >= MAX_MOTES) return
  g.motes.push({ x: x + 0.5, y: y + 0.5, vx: (g.rng() - 0.5) * 4, vy: -2.5 - g.rng() * 3.2, rich })
}

/**
 * Bio-electric feedback discharge from a destroyed or severed SYNAPSE:
 * zaps neighboring tissue (3×3 plus horizontal reach 2 in tendrils) without
 * ever harming a heart or breaching the indestructible top row.
 */
function dischargeSynapse(g: Game, sx: number, sy: number, depth = 0) {
  if (depth > 2) return
  const targets: { x: number; y: number }[] = []
  const offsets: [number, number][] = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0], [1, 0],
    [-1, 1], [0, 1], [1, 1],
    [-2, 0], [2, 0],
  ]
  const chainSynapses: [number, number][] = []
  for (const [dx, dy] of offsets) {
    const nx = sx + dx
    const ny = sy + dy
    if (nx < 0 || ny <= 0 || nx >= g.cols || ny >= g.rows) continue
    // Horizontal reach-2 only bridges across tendril sky (below ceiling).
    if (Math.abs(dx) === 2 && ny < g.body) continue
    const j = ny * g.cols + nx
    const k = g.kind[j]!
    if (!k || k === HEART || g.dieAt[j]) continue
    targets.push({ x: nx, y: ny })
    if (g.hp[j]! > 2) {
      g.hp[j] = g.hp[j]! - 2
      g.events.push({ t: 'clank', x: nx, y: ny, kind: k, hpLeft: g.hp[j]! })
    } else {
      removeCell(g, j)
      g.score += 4
      g.events.push({ t: 'pop', x: nx, y: ny, kind: k, chain: g.chain, severed: false })
      if (k === SYNAPSE) chainSynapses.push([nx, ny])
      if (k === ARTERY) {
        g.arteryCalm = Math.max(g.arteryCalm, ARTERY_CALM_TIME)
        spawnMote(g, nx, ny, true)
      }
      g.dirty = true
      g.cutX = nx
      g.cutY = ny
    }
  }
  if (targets.length) {
    dropDeadTips(g)
    g.events.push({ t: 'synapse', x: sx, y: sy, targets })
  }
  for (const [cx, cy] of chainSynapses) dischargeSynapse(g, cx, cy, depth + 1)
}

/** Boss mitosis: an Apex Heart splits into two prowling hearts linked by an Aorta bridge. */
function splitBossHeart(g: Game, h: Heart) {
  g.bossSplit = true
  h.mutated = true
  const splitHp = Math.max(10, Math.round(h.maxHp * 0.55))
  // Clear old heart footprint to flesh before relocating the split halves.
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = h.x + dx
    const y = h.y + dy
    if (x >= 0 && y >= 0 && x < g.cols && y < g.body) setCell(g, x, y, FLESH)
  }
  const cx = h.x
  const minSep = g.cols >= 14 ? 6 : 4
  const spread = Math.max(Math.ceil(minSep / 2), Math.min(4, Math.floor((g.cols - 6) / 3)))
  let leftX = Math.max(2, Math.min(g.cols - 3 - minSep, cx - spread))
  const rightX = Math.min(g.cols - 3, Math.max(leftX + minSep, cx + spread))
  if (rightX - leftX < minSep) leftX = Math.max(2, rightX - minSep)
  h.x = leftX
  h.hp = splitHp
  h.maxHp = splitHp
  h.dir = -1
  stampHeart(g, h)
  const twin: Heart = {
    x: rightX, y: h.y, hp: splitHp, maxHp: splitHp,
    alive: true, dir: 1, mutated: true,
  }
  g.hearts.push(twin)
  stampHeart(g, twin)
  stampAortaBridge(g, h, twin)
  // Defensive chitin crest below both split hearts + radial spore burst.
  for (const heart of [h, twin]) {
    const sy = Math.min(g.body - 1, heart.y + 2)
    if (sy > 0 && sy < g.body) {
      const i = sy * g.cols + heart.x
      if (g.kind[i] !== HEART) { setCell(g, heart.x, sy, CHITIN); g.hp[i] = 3 }
    }
    if (g.spores.length < 24) {
      g.spores.push({
        x: heart.x + 0.5, y: g.body + 0.5,
        vx: heart.dir * 2.2, sway: g.species.sporeSway, phase: g.rng() * Math.PI * 2, age: 0,
      })
    }
  }
  g.events.push({ t: 'mutate', x: cx, y: h.y, split: true })
  g.dirty = true
  g.cutX = cx
  g.cutY = h.y
}

/** A bolt (`lance` false) or the lance lands on cell `i`. Only the lance hurts a heart. */
function hitCell(g: Game, i: number, dmg: number, lance = false) {
  const x = i % g.cols
  const y = (i - x) / g.cols
  const k = g.kind[i]!
  if (k === HEART) {
    const h = g.hearts.find(q => q.alive && Math.abs(q.x - x) <= 1 && Math.abs(q.y - y) <= 1)
    if (!h) { removeCell(g, i); return }
    if (!lance) { g.events.push({ t: 'clank', x, y, kind: HEART, hpLeft: h.hp }); return }
    // Armored Nautilus deflects off-valve Lance hits unless its carapace ribs have been cracked open!
    if (g.species.bossKind === 'nautilus' && g.nautilusExposed <= 0 && x !== h.x + g.nautilusValve) {
      g.events.push({ t: 'clank', x, y, kind: CHITIN, hpLeft: 3 })
      return
    }
    // Synapse Overmind's Neural Cortex Barrier halves Lance ticks while >=2 Relay Ganglia feed it!
    if (g.species.bossKind === 'overmind' && liveSynapseNodes(g).length >= 2 && (g.lanceHeartHits & 1) === 1) {
      g.lanceHeartHits++
      g.events.push({ t: 'clank', x, y, kind: SYNAPSE, hpLeft: h.hp })
      return
    }
    const deal = g.species.bossKind === 'nautilus' && g.nautilusExposed > 0
      ? dmg + (g.lanceHeartHits & 1)
      : dmg
    h.hp -= deal
    g.lanceHeartHits++
    if (g.lanceHeartHits >= 10) awardMedal(g, 'heartstrike', h.x, h.y)
    if (g.combo > 0) g.comboTimer = Math.max(g.comboTimer, COMBO_WINDOW * 0.8)
    g.events.push({ t: 'heartHit', x: h.x, y: h.y, ratio: Math.max(0, h.hp / h.maxHp) })
    // Phase-2 Apex Boss transitions at <= 50% HP!
    if (!g.bossSplit && h.hp > 0 && h.hp <= Math.floor(h.maxHp / 2)) {
      if (g.species.bossKind === 'mitosis' && g.cols >= 12) {
        splitBossHeart(g, h)
        return
      }
      if (g.species.bossKind === 'nautilus') {
        // Nautilus Phase 2 — SHELL SURGE: coils shut, regrows fresh shell ribs, shifts valve, and fires spores!
        g.bossSplit = true
        h.mutated = true
        g.nautilusExposed = 0
        g.nautilusValve = g.nautilusValve === 0 ? 1 : -g.nautilusValve
        stampNautilusCarapace(g, h)
        stampNautilusRibs(g, h)
        for (const vx of [-2.8, 0, 2.8]) {
          if (g.spores.length < 24) {
            g.spores.push({ x: h.x + 0.5, y: g.body + 0.5, vx, sway: g.species.sporeSway, phase: g.rng() * Math.PI * 2, age: 0 })
          }
        }
        g.events.push({ t: 'bossPhase', boss: 'nautilus', action: 'surge', x: h.x, y: h.y })
        g.dirty = true
        g.cutX = h.x
        g.cutY = h.y
        return
      }
      if (g.species.bossKind === 'overmind') {
        // Overmind Phase 2 — NEURAL OVERDRIVE: regrows Relay Ganglia and fires an immediate electric surge!
        g.bossSplit = true
        h.mutated = true
        stampOvermindWeb(g)
        for (const vx of [-2.6, 2.6]) {
          if (g.spores.length < 24) {
            g.spores.push({ x: h.x + 0.5, y: g.body + 0.5, vx, sway: 0, phase: 0, age: 0, electric: true, speedMult: 1.3 })
          }
        }
        g.events.push({ t: 'bossPhase', boss: 'overmind', action: 'surge', x: h.x, y: h.y })
        g.dirty = true
        g.cutX = h.x
        g.cutY = h.y
        return
      }
    }
    if (h.hp <= 0) killHeart(g, h)
    return
  }
  // The top row is the organism's back, and it goes on above the screen:
  // nothing cuts it, so the ceiling cannot be shot in two.
  if (y === 0 && k === FLESH && !g.dieAt[i]) {
    g.events.push({ t: 'clank', x, y, kind: FLESH, hpLeft: 1 })
    return
  }
  if (g.dieAt[i]) {
    // Already dying: it just goes a moment sooner.
    g.dieAt[i] = g.time
    return
  }
  if (g.hp[i]! > dmg) {
    g.hp[i] = g.hp[i]! - dmg
    g.events.push({ t: 'clank', x, y, kind: k, hpLeft: g.hp[i]! })
    return
  }
  removeCell(g, i)
  g.score += k === ARTERY ? 10 : k === SYNAPSE ? 8 : k === CHITIN ? 6 : k === REGEN ? 6 : 1
  g.events.push({ t: 'pop', x, y, kind: k, chain: 0, severed: false })
  if (k === TIP) dropDeadTips(g)
  if (k === ARTERY) {
    g.arteryCalm = Math.max(g.arteryCalm, ARTERY_CALM_TIME)
    spawnMote(g, x, y, true)
    if (lance && g.lanceExt < LANCE_EXT_MAX) {
      const add = Math.min(LANCE_EXT_STEP, LANCE_EXT_MAX - g.lanceExt)
      g.lance += add
      g.lanceExt += add
    }
    g.events.push({ t: 'artery', x, y, ruptured: true })
  } else if (k === SYNAPSE) {
    dischargeSynapse(g, x, y, 0)
    if (g.species.bossKind === 'overmind') overmindFeedbackShock(g, x, y, 1, false)
  } else if (k === CHITIN && g.species.bossKind === 'nautilus' && g.nautilusExposed <= 0 && y >= g.body) {
    g.nautilusChitinBroken++
    if (g.nautilusChitinBroken >= 3) exposeNautilusCore(g)
  }
  g.dirty = true
  g.cutX = x
  g.cutY = y
}

function killHeart(g: Game, h: Heart) {
  h.alive = false
  h.hp = 0
  g.heartsKilled++
  const last = !g.hearts.some(q => q.alive)
  g.score += 500 * g.layer
  if (g.lanceHeartHits >= 6) awardMedal(g, 'heartstrike', h.x, h.y)
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = h.x + dx
    const y = h.y + dy
    if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue
    const i = y * g.cols + x
    if (g.kind[i] === HEART) removeCell(g, i)
  }
  g.events.push({ t: 'heartDown', x: h.x, y: h.y, last })
  if (!last) {
    // Surviving twin heart enrages on boss layers (or mutates if not yet mutated).
    const survivor = g.hearts.find(q => q.alive)
    if (survivor && g.species.boss) {
      survivor.mutated = true
      g.events.push({ t: 'mutate', x: survivor.x, y: survivor.y, split: false })
      for (const vx of [-2.4, 0, 2.4]) {
        if (g.spores.length < 24) {
          g.spores.push({ x: survivor.x + 0.5, y: g.body + 0.5, vx, sway: g.species.sporeSway, phase: g.rng() * Math.PI * 2, age: 0 })
        }
      }
    }
    g.dirty = true
    g.cutX = h.x
    g.cutY = h.y
    return
  }
  // Flawless layer clear medal: zero town windows lost and zero spore snares!
  if (g.layerWindowsLost === 0 && g.layerStuns === 0) {
    awardMedal(g, 'no_miss_layer', h.x, h.y)
  }
  // The last heart: the whole layer dies, rippling out from where it was.
  g.dirty = false
  g.tips = []
  g.overmindCharged = false
  g.overmindPulseCols = []
  let n = 0
  for (let i = 0; i < g.kind.length; i++) {
    if (!g.kind[i]) continue
    const x = i % g.cols
    const y = (i - x) / g.cols
    const d = Math.abs(x - h.x) + Math.abs(y - h.y)
    const at = g.time + 0.28 + d * 0.018
    if (!g.dieAt[i]) { g.dying.push(i); n++ }
    g.dieAt[i] = at
  }
  g.score += n
  g.lance = 0
  g.lanceExt = 0
  g.lanceHeartHits = 0
  g.phase = 'collapse'
  g.phaseT = 0
}

// ---------------------------------------------------------------- the beat

function isFree(g: Game, x: number, y: number, fromI: number): boolean {
  if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) return false
  const i = y * g.cols + x
  if (g.kind[i]) return false
  // A tendril keeps a cell of air round itself, so it stays a thread.
  if (x > 0 && g.kind[i - 1] && i - 1 !== fromI) return false
  if (x < g.cols - 1 && g.kind[i + 1] && i + 1 !== fromI) return false
  if (y > 0 && g.kind[i - g.cols] && i - g.cols !== fromI) return false
  if (y < g.rows - 1 && g.kind[i + g.cols] && i + g.cols !== fromI) return false
  return true
}

function setCell(g: Game, x: number, y: number, kind: number) {
  const i = y * g.cols + x
  g.kind[i] = kind
  g.hp[i] = kind === CHITIN ? 3 : kind === POD || kind === ROOT ? 2 : 1
  g.birth[i] = g.beats
  g.dieAt[i] = 0
}

/**
 * A new tendril: half the time a shoot from a stem that is already there (a
 * cut stump grows back), otherwise from the underside of the ceiling.
 */
function bud(g: Game): boolean {
  const y = g.body
  if (y >= g.rows - 1) return false
  if (g.rng() < 0.5 && sprout(g)) return true
  return budCeiling(g) || sprout(g)
}

function sprout(g: Game): boolean {
  const span = (g.rows - 1 - g.body) * g.cols
  if (span <= 0) return false
  for (let tries = 0; tries < 40; tries++) {
    const i = g.body * g.cols + Math.floor(g.rng() * span)
    const k = g.kind[i]
    if ((k !== STEM && k !== ARTERY && k !== REGEN) || g.dieAt[i] || g.dist[i] === -1) continue
    const x = i % g.cols
    const sy = (i - x) / g.cols
    const d = g.rng() < 0.5 ? -1 : 1
    const spots: [number, number][] = [[x, sy + 1], [x + d, sy], [x - d, sy]]
    for (const [nx, ny] of spots) {
      if (!isFree(g, nx, ny, i)) continue
      setCell(g, nx, ny, TIP)
      g.tips.push({ x: nx, y: ny, run: nx === x ? 0 : 1 + Math.floor(g.rng() * 3), sdir: nx - x, len: 1, creep: false })
      return true
    }
  }
  return false
}

function budCeiling(g: Game): boolean {
  for (let tries = 0; tries < 8; tries++) {
    const x = 1 + Math.floor(g.rng() * (g.cols - 2))
    // Under the lowest flesh/artery/chitin in the column.
    const y = g.kind[g.body * g.cols + x] === FLESH ? g.body + 1 : g.body
    const above = (y - 1) * g.cols + x
    const ak = g.kind[above]
    if ((ak !== FLESH && ak !== ARTERY && ak !== CHITIN) || g.dieAt[above] || g.dist[above] === -1) continue
    if (!isFree(g, x, y, above) || (y + 1 < g.rows && g.kind[(y + 1) * g.cols + x])) continue
    setCell(g, x, y, TIP)
    g.tips.push({ x, y, run: 0, sdir: 0, len: 1, creep: false })
    return true
  }
  return false
}

/** The lit house nearest to column `x`, or -1. */
function nearestLit(g: Game, x: number): number {
  let best = -1
  let bd = 1e9
  for (let h = 0; h < g.houses.length; h++) {
    const H = g.houses[h]!
    if (H.lights <= 0) continue
    const d = x < H.x0 ? H.x0 - x : x > H.x1 ? x - H.x1 : 0
    if (d < bd) { bd = d; best = h }
  }
  return best
}

function moveTip(g: Game, t: Tip, nx: number, ny: number) {
  g.kind[t.y * g.cols + t.x] = STEM
  setCell(g, nx, ny, TIP)
  t.x = nx
  t.y = ny
  t.len++
}

function growTip(g: Game, t: Tip, sp: Species): boolean {
  const from = t.y * g.cols + t.x
  if (t.creep) {
    // Along the roofline to the nearest lit house, then it takes hold.
    const h = nearestLit(g, t.x)
    if (h < 0) return true
    const H = g.houses[h]!
    if (t.x >= H.x0 && t.x <= H.x1) {
      g.kind[from] = ROOT
      g.hp[from] = 2
      g.events.push({ t: 'latch', house: h })
      return false
    }
    // Tissue in the way is its own: it runs through it and comes out the other side.
    const d = t.x < H.x0 ? 1 : -1
    let nx = t.x + d
    while (nx >= 0 && nx < g.cols && g.kind[t.y * g.cols + nx]) {
      if (nx >= H.x0 && nx <= H.x1) {
        const j = t.y * g.cols + nx
        g.kind[from] = STEM
        if (g.kind[j] !== ROOT) { g.kind[j] = ROOT; g.hp[j] = 2; g.events.push({ t: 'latch', house: h }) }
        return false
      }
      nx += d
    }
    if (nx < 0 || nx >= g.cols) { g.kind[from] = STEM; return false }
    moveTip(g, t, nx, t.y)
    return true
  }
  if (t.y >= g.rows - 1) { t.creep = true; return true }
  const ox = t.x
  const oy = t.y
  let moved = false
  const turnedSide = t.run <= 0 && g.rng() < sp.side
  if (turnedSide) {
    const h = nearestLit(g, t.x)
    const toward = h < 0 ? 0 : Math.sign((g.houses[h]!.x0 + g.houses[h]!.x1) / 2 - t.x)
    t.sdir = toward && g.rng() < 0.6 ? toward : g.rng() < 0.5 ? -1 : 1
    t.run = 1 + Math.floor(g.rng() * 4)
  }
  if (t.run > 0) {
    if (isFree(g, t.x + t.sdir, t.y, from)) { moveTip(g, t, t.x + t.sdir, t.y); t.run--; moved = true } else t.run = 0
  }
  if (!moved) {
    if (isFree(g, t.x, t.y + 1, from)) { moveTip(g, t, t.x, t.y + 1); moved = true } else {
      const d = g.rng() < 0.5 ? -1 : 1
      if (isFree(g, t.x + d, t.y, from)) { moveTip(g, t, t.x + d, t.y); moved = true } else if (isFree(g, t.x - d, t.y, from)) { moveTip(g, t, t.x - d, t.y); moved = true }
    }
  }
  if (!moved) { g.kind[from] = STEM; return false } // a dead end

  // Specialize the cell just left behind (`oi`) based on species biology.
  const oi = oy * g.cols + ox
  let branched = false
  if (t.len >= 4 && g.tips.length < tipLimit(g) && g.rng() < sp.branch) {
    const d = g.rng() < 0.5 ? -1 : 1
    if (isFree(g, ox + d, oy, oi)) {
      setCell(g, ox + d, oy, TIP)
      g.tips.push({ x: ox + d, y: oy, run: 1 + Math.floor(g.rng() * 3), sdir: d, len: 1, creep: false })
      branched = true
    }
  }

  if (branched && sp.synapse > 0 && g.rng() < Math.min(0.65, sp.synapse * 5)) {
    // Nerve relay forms at the branching junction!
    g.kind[oi] = SYNAPSE
    g.hp[oi] = 1
    g.birth[oi] = g.beats
  } else if (t.len >= 5 && g.rng() < sp.pod) {
    g.kind[oi] = POD
    g.hp[oi] = 2
    g.birth[oi] = g.beats
  } else if (t.len >= 3 && t.len <= 8 && sp.artery > 0 && g.rng() < sp.artery) {
    // Upper tendril necks can become high-pressure pulsing arteries.
    g.kind[oi] = ARTERY
    g.hp[oi] = 1
    g.birth[oi] = g.beats
  } else if (t.len >= 5 && sp.regen > 0 && oy < g.rows - 4 && g.rng() < sp.regen) {
    // Mid-tendril regenerative hydra bud.
    g.kind[oi] = REGEN
    g.hp[oi] = 1
    g.birth[oi] = g.beats
  } else if (t.len >= 4 && sp.synapse > 0 && g.rng() < sp.synapse * 0.45) {
    g.kind[oi] = SYNAPSE
    g.hp[oi] = 1
    g.birth[oi] = g.beats
  } else if (turnedSide && t.len >= 4 && sp.chitin > 0 && g.rng() < sp.chitin) {
    // Armored chitin elbow plate.
    g.kind[oi] = CHITIN
    g.hp[oi] = 3
    g.birth[oi] = g.beats
  }
  return true
}

function moveHearts(g: Game, sp: Species) {
  if (!sp.heartMove || g.arteryCalm > 0) return
  const cadence = g.hearts.some(h => h.alive && h.mutated) ? Math.max(2, sp.heartMove - 1) : sp.heartMove
  if (g.beats % cadence) return
  for (const h of g.hearts) {
    if (!h.alive) continue
    // Under fire (a hole in the flesh below it) it backs away from the cannon.
    let open = false
    for (let dx = -1; dx <= 1 && !open; dx++) for (let y = h.y + 2; y < g.body; y++) if (!g.kind[y * g.cols + h.x + dx]) { open = true; break }
    if (open) h.dir = g.cannon.x < h.x + 0.5 ? 1 : -1
    else if (g.rng() < 0.25) h.dir = -h.dir
    let nx = h.x + h.dir
    if (nx < 2 || nx > g.cols - 3) { h.dir = -h.dir; nx = h.x + h.dir }
    if (g.hearts.some(o => o !== h && o.alive && Math.abs(o.x - nx) < 6 && Math.abs(o.x - nx) <= Math.abs(o.x - h.x))) {
      h.dir = -h.dir
      continue
    }
    // The column it leaves turns to flesh; the one it enters becomes heart.
    const leave = h.x - h.dir
    for (let dy = -1; dy <= 1; dy++) setCell(g, leave, h.y + dy, FLESH)
    h.x = nx
    stampHeart(g, h)
    g.dirty = true
    g.cutX = h.x
    g.cutY = h.y
  }
}

/** Counts live tissue neighbors around cell `i` (4-connected). */
function neighborCount(g: Game, x: number, y: number): number {
  const { cols, rows, kind, dieAt } = g
  const i = y * cols + x
  let n = 0
  if (x > 0 && kind[i - 1] && !dieAt[i - 1]) n++
  if (x < cols - 1 && kind[i + 1] && !dieAt[i + 1]) n++
  if (y > 0 && kind[i - cols] && !dieAt[i - cols]) n++
  if (y < rows - 1 && kind[i + cols] && !dieAt[i + cols]) n++
  return n
}

function beat(g: Game) {
  const sp = g.species
  g.beats++
  const { cols, rows, kind, dieAt, dist } = g
  moveHearts(g, sp)
  // Collect live synapse coordinates for local growth acceleration.
  const synapses: [number, number][] = []
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] === SYNAPSE && !dieAt[i] && dist[i] !== -1) {
      const x = i % cols
      synapses.push([x, (i - x) / cols])
    }
  }
  // Tendrils grow.
  const baseP = sp.grow * reach(g)
  const tips = g.tips
  g.tips = []
  for (const t of tips) {
    const i = t.y * cols + t.x
    if (kind[i] !== TIP || dieAt[i]) continue
    let p = baseP
    if (synapses.length && p > 0) {
      for (const [sx, sy] of synapses) {
        if (Math.abs(sx - t.x) + Math.abs(sy - t.y) <= 6) { p = Math.min(0.98, p * 1.18); break }
      }
    }
    if (g.rng() >= p || growTip(g, t, sp)) g.tips.push(t)
  }
  if (g.tips.length < tipLimit(g) && g.rng() < sp.bud * Math.max(1, g.cols / 32)) bud(g)

  // CROWN Boss Aorta bridge healing: when two split hearts live and an arterial bridge
  // connects them along the ceiling underside, injured hearts recover 1 HP every 10 beats.
  if (sp.bossKind === 'mitosis' && g.beats % AORTA_HEAL_EVERY === 0) {
    const liveHearts = g.hearts.filter(h => h.alive)
    if (liveHearts.length >= 2) {
      const y = Math.min(g.body - 1, Math.max(liveHearts[0]!.y, liveHearts[1]!.y) + 2)
      const x0 = Math.min(liveHearts[0]!.x, liveHearts[1]!.x)
      const x1 = Math.max(liveHearts[0]!.x, liveHearts[1]!.x)
      let aortaCells = 0
      for (let x = x0; x <= x1; x++) if (kind[y * cols + x] === ARTERY && !dieAt[y * cols + x]) aortaCells++
      if (aortaCells >= 3) {
        for (const h of liveHearts) {
          if (h.hp < h.maxHp) {
            h.hp = Math.min(h.maxHp, h.hp + 1)
            g.events.push({ t: 'aortaHeal', x: h.x, y: h.y })
          }
        }
      }
    }
  }

  // ARMORED NAUTILUS rotating carapace valve slot!
  if (sp.bossKind === 'nautilus' && g.nautilusExposed <= 0 && g.arteryCalm <= 0 && g.beats % NAUTILUS_VALVE_EVERY === 0) {
    const nh = g.hearts.find(h => h.alive)
    if (nh) {
      g.nautilusValve += g.nautilusDir
      if (g.nautilusValve >= 1) { g.nautilusValve = 1; g.nautilusDir = -1 }
      else if (g.nautilusValve <= -1) { g.nautilusValve = -1; g.nautilusDir = 1 }
      stampNautilusCarapace(g, nh)
      const valveY = Math.min(g.body - 1, nh.y + 2)
      g.events.push({ t: 'nautilusValve', x: nh.x + g.nautilusValve, y: valveY, offset: g.nautilusValve })
      g.dirty = true
      g.cutX = nh.x + g.nautilusValve
      g.cutY = valveY
    }
  }

  // SYNAPSE OVERMIND synchronized neural relay charge, pulse, and ganglion regrowth!
  if (sp.bossKind === 'overmind') {
    const relayNodes = liveSynapseNodes(g)
    if (g.overmindCharged) {
      g.overmindCharged = false
      const firing: { x: number; y: number }[] = []
      const seenCols = new Set<number>()
      for (const node of relayNodes) {
        if (seenCols.has(node.x) || firing.length >= 4) continue
        if (g.overmindPulseCols.length && !g.overmindPulseCols.includes(node.x)) continue
        seenCols.add(node.x)
        firing.push(node)
        if (g.spores.length < 24) {
          g.spores.push({
            x: node.x + 0.5, y: node.y + 1, vx: 0, sway: 0, phase: 0, age: 0,
            electric: true, speedMult: 1.35,
          })
        }
      }
      g.overmindPulseCols = []
      if (firing.length) g.events.push({ t: 'overmindPulse', nodes: firing })
    } else if (relayNodes.length > 0 && g.arteryCalm <= 0 && g.beats % OVERMIND_PULSE_EVERY === OVERMIND_PULSE_EVERY - 1) {
      const colsPicked: number[] = []
      const chargedNodes: { x: number; y: number }[] = []
      for (const node of relayNodes) {
        if (colsPicked.includes(node.x) || colsPicked.length >= 4) continue
        colsPicked.push(node.x)
        chargedNodes.push(node)
      }
      if (chargedNodes.length) {
        g.overmindCharged = true
        g.overmindPulseCols = colsPicked
        g.events.push({ t: 'overmindCharge', nodes: chargedNodes })
      }
    }
    if (relayNodes.length < 2) {
      g.overmindRegrowCd++
      if (g.overmindRegrowCd >= 6) {
        g.overmindRegrowCd = 0
        for (let tries = 0; tries < 8; tries++) {
          const rx = 2 + Math.floor(g.rng() * Math.max(1, g.cols - 4))
          const side: 1 | -1 = g.rng() < 0.5 ? 1 : -1
          if (stampOvermindGanglion(g, rx, side)) break
        }
      }
    } else {
      g.overmindRegrowCd = 0
    }
  }

  // The ceiling closes its wounds; pods drop spores; stems harden; regen nodes regrow mowed tendrils.
  const nhLive = sp.bossKind === 'nautilus' ? g.hearts.find(h => h.alive) : undefined
  const healed: number[] = []
  let tendrils = 0
  for (let i = 0; i < kind.length; i++) {
    const k = kind[i]!
    const x = i % cols
    const y = (i - x) / cols
    if (!k) {
      if (y >= g.body) continue
      // Keep the Armored Nautilus open valve channel (or exposed core corridor) clear of ceiling healing!
      if (nhLive && y >= nhLive.y + 2) {
        const dx = x - nhLive.x
        if (g.nautilusExposed > 0 ? Math.abs(dx) <= 1 : dx === g.nautilusValve) continue
      }
      const fed = (x > 0 && isBody(g, i - 1)) || (x < cols - 1 && isBody(g, i + 1)) || (y > 0 && isBody(g, i - cols)) || (y < g.body - 1 && isBody(g, i + cols))
      if (fed && g.rng() < sp.heal) healed.push(i)
      continue
    }
    if (dieAt[i] || k === FLESH || k === HEART) continue
    if (y >= g.body) tendrils++
    const age = g.beats - g.birth[i]!
    if (k === POD && dist[i] !== -1 && age > 0 && age % sp.sporeEvery === 0 && g.spores.length < 24) {
      g.spores.push({
        x: x + 0.5, y: y + 1, vx: 0,
        sway: sp.sporeSway, phase: g.rng() * Math.PI * 2, age: 0,
      })
      g.events.push({ t: 'spore', x, y })
    } else if (k === STEM && sp.bark && g.hp[i] === 1 && age >= sp.bark) {
      g.hp[i] = 2
    } else if (k === REGEN && sp.regen > 0 && dist[i] !== -1 && age > 0 && age % 2 === 0 && g.tips.length < tipLimit(g) + 2) {
      // If the tendril below a REGEN node was mowed away (<= 1 live neighbor), sprout rapidly!
      if (neighborCount(g, x, y) <= 1) {
        const d = g.rng() < 0.5 ? -1 : 1
        const spots: [number, number][] = [[x, y + 1], [x + d, y], [x - d, y]]
        for (const [nx, ny] of spots) {
          if (!isFree(g, nx, ny, i)) continue
          setCell(g, nx, ny, TIP)
          g.tips.push({ x: nx, y: ny, run: nx === x ? 0 : 1, sdir: nx - x, len: 2, creep: false })
          g.events.push({ t: 'regen', x, y })
          break
        }
      }
    }
  }
  for (const i of healed) {
    const x = i % cols
    const y = (i - x) / cols
    setCell(g, x, y, FLESH)
  }
  if (healed.length) g.dirty = true
  // Roots drink the windows.
  const bottom = (rows - 1) * cols
  for (let h = 0; h < g.houses.length; h++) {
    const H = g.houses[h]!
    let roots = 0
    for (let x = H.x0; x <= H.x1; x++) if (kind[bottom + x] === ROOT && !dieAt[bottom + x]) roots++
    H.roots = roots
    if (!roots || H.lights <= 0) { if (!roots) H.drain = 0; continue }
    H.drain += Math.min(3, roots)
    if (H.drain < sp.drain) continue
    H.drain = 0
    H.lights--
    g.layerWindowsLost++
    g.events.push({ t: 'window', house: h, lights: H.lights })
    if (H.lights > 0) continue
    // A dark house feeds nothing: its roots let go and creep on.
    for (let x = H.x0; x <= H.x1; x++) {
      const i = bottom + x
      if (kind[i] !== ROOT || dieAt[i]) continue
      kind[i] = TIP
      g.hp[i] = 1
      g.tips.push({ x, y: rows - 1, run: 0, sdir: 0, len: 9, creep: true })
    }
  }
  g.tendrils = tendrils
  const calmFactor = g.arteryCalm > 0 ? 0.78 : 1
  const rawBpm = sp.bpm * (1 + 0.6 * rage(g)) + sp.bpmGain * tendrils
  g.beatInterval = 60 / Math.max(48, Math.min(BPM_MAX, rawBpm * calmFactor))
  g.events.push({ t: 'beat', n: g.beats })
  if (g.houses.every(h => h.lights <= 0)) { if (g.demo) startDemo(g); else endRun(g) }
}

function isBody(g: Game, i: number): boolean {
  const k = g.kind[i]
  return (k === FLESH || k === HEART || k === ARTERY || k === CHITIN) && !g.dieAt[i] && g.dist[i] !== -1
}

// ---------------------------------------------------------------- the step

function endRun(g: Game) {
  if (g.over) return
  g.over = true
  g.phase = 'over'
  g.phaseT = 0
  g.lance = 0
  g.lanceExt = 0
  g.events.push({ t: 'over' })
}

/** Ends a run from outside (a held Escape). */
export function quitRun(g: Game) {
  if (g.demo) return
  for (const h of g.houses) h.lights = 0
  endRun(g)
}

/** The row a bolt in column `col` would stop at (the lowest tissue), or -1. */
export function lowestIn(g: Game, col: number): number {
  for (let y = g.rows - 1; y >= 0; y--) if (g.kind[y * g.cols + col]) return y
  return -1
}

function cannonCol(g: Game): number {
  return Math.max(0, Math.min(g.cols - 1, Math.floor(g.cannon.x)))
}

function stepLance(g: Game, dt: number) {
  g.lanceAcc += dt
  const col = cannonCol(g)
  while (g.lanceAcc >= LANCE_TICK) {
    g.lanceAcc -= LANCE_TICK
    let bites = LANCE_BITE
    for (let y = g.rows - 1; y >= 0 && bites > 0 && g.phase === 'play'; y--) {
      const i = y * g.cols + col
      if (!g.kind[i]) continue
      const heart = g.kind[i] === HEART
      hitCell(g, i, heart ? 1 : 9, true)
      bites--
      if (heart) break
    }
  }
  g.beamTop = lowestIn(g, col)
}

function stepBolts(g: Game, dt: number) {
  const live = g.phase === 'play'
  let w = 0
  for (const b of g.bolts) {
    const from = b.y
    b.y -= BOLT_SPEED * dt
    let gone = false
    // Spores in the way.
    for (let s = 0; s < g.spores.length; s++) {
      const sp = g.spores[s]!
      if (Math.abs(sp.x - (b.col + 0.5)) < 0.95 && sp.y <= from + 0.5 && sp.y >= b.y - 0.5) {
        g.events.push({ t: 'sporePop', x: sp.x, y: sp.y })
        g.spores.splice(s, 1)
        g.score += 5
        gone = true
        break
      }
    }
    if (!gone && live) {
      const top = Math.max(0, Math.floor(b.y))
      for (let y = Math.min(g.rows - 1, Math.floor(from)); y >= top; y--) {
        const i = y * g.cols + b.col
        if (!g.kind[i]) continue
        hitCell(g, i, 1)
        gone = true
        break
      }
    }
    if (!gone && b.y > -1) g.bolts[w++] = b
  }
  g.bolts.length = w
}

function stepDying(g: Game) {
  if (!g.dying.length) { g.chain = 0; return }
  let w = 0
  for (const i of g.dying) {
    if (!g.dieAt[i]) continue // already shot away
    if (g.dieAt[i]! > g.time) { g.dying[w++] = i; continue }
    const k = g.kind[i]!
    const x = i % g.cols
    const y = (i - x) / g.cols
    removeCell(g, i)
    g.chain++
    g.events.push({ t: 'pop', x, y, kind: k, chain: g.chain, severed: true })
    // Severed synapses still fire a short-range neural spark during live play!
    if (k === SYNAPSE && g.phase === 'play') dischargeSynapse(g, x, y, 1)
    const every = g.phase === 'collapse' ? 9 : g.combo >= 4 ? 3 : 4
    if (k === ARTERY) {
      spawnMote(g, x, y, true)
      if (g.phase === 'play') spawnMote(g, x, y, true)
    } else if (k === POD || k === REGEN || k === CHITIN || k === SYNAPSE) {
      spawnMote(g, x, y, k === POD || k === REGEN)
    } else if (g.chain % every === 0) {
      spawnMote(g, x, y, false)
    }
  }
  g.dying.length = w
}

function stepFalling(g: Game, dt: number) {
  const c = g.cannon
  const cy = g.rows + CANNON_DY
  let w = 0
  for (const s of g.spores) {
    const age = (s.age ?? 0) + dt
    s.age = age
    s.y += SPORE_SPEED * (s.speedMult ?? 1) * dt
    const vx = s.vx ?? 0
    const sway = s.sway ?? 0
    const swayVx = sway ? Math.cos(age * 4.2 + (s.phase ?? 0)) * sway : 0
    if (vx || swayVx) s.x = Math.max(0.5, Math.min(g.cols - 0.5, s.x + (vx + swayVx) * dt))
    if (vx) s.vx = vx * Math.max(0, 1 - 1.5 * dt)
    if (s.y >= cy - 0.8 && s.y <= cy + 1 && Math.abs(s.x - c.x) < 1.7 && !g.over) {
      if (c.stun <= 0 && c.grace <= 0) {
        c.stun = STUN_TIME
        g.layerStuns++
        g.events.push({ t: 'stun' })
      }
      continue
    }
    if (s.y < g.rows + FLOOR_DY) g.spores[w++] = s
  }
  g.spores.length = w
  w = 0
  for (const m of g.motes) {
    m.vy = Math.min(15, m.vy + 26 * dt)
    // Near the ground they lean toward the cannon.
    const dx = c.x - m.x
    if (m.y > g.rows - 8 && Math.abs(dx) < 6.5) m.vx += Math.sign(dx) * 42 * dt
    m.vx *= 1 - Math.min(1, 3 * dt)
    m.x += m.vx * dt
    m.y += m.vy * dt
    if (m.y >= cy - 1 && Math.abs(m.x - c.x) < 2.2 && !g.over) {
      const rich = !!m.rich
      g.score += rich ? 20 : 10
      // The gold rain of a fallen layer is points only: every heart is paid for with its own tendrils.
      if (g.lance <= 0 && g.phase === 'play') {
        const need = chargeNeeded(g)
        g.charge = Math.min(need, g.charge + 1)
        if (!g.lanceWarned && g.charge >= Math.ceil(need * 0.8) && g.charge < need) {
          g.lanceWarned = true
          g.events.push({ t: 'lanceReady' })
        }
      }
      g.events.push({ t: 'mote', rich })
      continue
    }
    if (m.y < g.rows + FLOOR_DY) g.motes[w++] = m
  }
  g.motes.length = w
}

export function stepGame(g: Game, dt: number, input: Input) {
  g.time += dt
  g.phaseT += dt
  if (g.arteryCalm > 0) g.arteryCalm = Math.max(0, g.arteryCalm - dt)
  if (g.nautilusExposed > 0 && g.phase === 'play') {
    g.nautilusExposed = Math.max(0, g.nautilusExposed - dt)
    if (g.nautilusExposed <= 0 && g.species.bossKind === 'nautilus') {
      const nh = g.hearts.find(h => h.alive)
      if (nh) {
        stampNautilusCarapace(g, nh)
        stampNautilusRibs(g, nh)
        for (const vx of [-2.2, 2.2]) {
          if (g.spores.length < 24) {
            g.spores.push({ x: nh.x + 0.5, y: g.body + 0.5, vx, sway: g.species.sporeSway, phase: g.rng() * Math.PI * 2, age: 0 })
          }
        }
        g.events.push({ t: 'bossPhase', boss: 'nautilus', action: 'close', x: nh.x, y: nh.y })
        g.dirty = true
        g.cutX = nh.x
        g.cutY = nh.y
      }
    }
  }
  if (g.combo > 0 && g.phase === 'play') {
    g.comboTimer -= dt
    if (g.comboTimer <= 0) {
      g.combo = 0
      g.comboTimer = 0
    }
  }
  const c = g.cannon
  const playing = g.phase !== 'over'
  if (c.stun > 0) {
    c.stun -= dt
    if (c.stun <= 0) c.grace = STUN_GRACE
  } else if (playing) {
    if (c.grace > 0) c.grace -= dt
    if (input.target !== null) c.x = input.target
    else c.x += input.move * CANNON_SPEED * Math.max(1, g.cols / 32) * dt
    c.x = Math.max(0.5, Math.min(g.cols - 0.5, c.x))
  }
  // Fire.
  g.fireAcc -= dt
  g.beamTop = -1
  if (playing && c.stun <= 0) {
    if (g.lance > 0) {
      g.lance -= dt
      stepLance(g, dt)
      if (g.lance <= 0) { g.lance = 0; g.lanceExt = 0; g.lanceHeartHits = 0; g.events.push({ t: 'lance', on: false }) }
    } else if (input.fire && g.fireAcc <= 0) {
      g.fireAcc = FIRE_INTERVAL
      g.bolts.push({ col: cannonCol(g), y: g.rows + MUZZLE_DY })
      g.events.push({ t: 'shot' })
    }
  }
  stepBolts(g, dt)
  // The heart beats only while the layer is alive and in place.
  if (g.phase === 'play') {
    g.beatT += dt
    if (g.beatT >= g.beatInterval) {
      g.beatT -= g.beatInterval
      beat(g)
    }
  }
  if (g.dirty && g.phase === 'play') sever(g)
  stepDying(g)
  // A dying synapse can sever more tissue on the same tick.
  if (g.dirty && g.phase === 'play') sever(g)
  stepFalling(g, dt)
  if (g.phase === 'play' && g.charge >= chargeNeeded(g) && g.lance <= 0) {
    g.charge = 0
    g.lanceWarned = false
    g.lance = LANCE_TIME
    g.lanceAcc = 0
    g.lanceExt = 0
    g.lanceHeartHits = 0
    g.events.push({ t: 'lance', on: true })
  }
  // Phases.
  if (g.phase === 'descend' && g.phaseT >= DESCEND_TIME) {
    g.phase = 'play'
    g.phaseT = 0
  } else if (g.phase === 'collapse' && !g.dying.length) {
    // The town gets its breath back: a window in every house.
    for (const h of g.houses) h.lights = Math.min(WINDOWS, h.lights + 1)
    g.events.push({ t: 'relight' })
    if (g.mode === 'daily') {
      let lit = 0
      for (const h of g.houses) lit += h.lights
      g.score += 1000 + lit * 50
      g.dailyCleared = true
      g.events.push({ t: 'dailyClear', score: g.score, parMet: g.dailyParMet, bestCut: g.bestCut })
      endRun(g)
    } else {
      g.phase = 'between'
      g.phaseT = 0
    }
  } else if (g.phase === 'between' && g.phaseT >= BETWEEN_TIME) {
    g.layer++
    buildLayer(g)
  }
}

/** 0–1: how far the new ceiling still has to come down (1 = just off the top). */
export function descent(g: Game): number {
  if (g.phase !== 'descend') return 0
  const t = 1 - g.phaseT / DESCEND_TIME
  return t * t
}

/** 0–1: how close the lowest tendril is to the roofs. */
export function danger(g: Game): number {
  let low = g.body
  for (const t of g.tips) if (t.y > low) low = t.y
  for (const h of g.houses) if (h.roots) low = g.rows - 1
  return Math.max(0, Math.min(1, (low - g.body) / Math.max(1, g.rows - 1 - g.body)))
}

// ---------------------------------------------------------------- autopilot

/**
 * Plays the cannon: the attract mode behind the title, and the player the
 * tests measure the rules with. `skill` 1 looks for the cut that severs the
 * most (plus synapses, arteries, and roots); 0 just shoots at whatever hangs
 * lowest. `think` is the seconds between its decisions.
 */
export function autopilot(g: Game, skill = 1, think = 0.28): Input {
  const c = g.cannon
  if (g.phase !== 'play') return { move: 0, target: null, fire: false }
  if (g.time >= g.ai.until || g.ai.col < 0 || g.ai.col >= g.cols) {
    g.ai.until = g.time + think
    g.ai.col = pickColumn(g, skill)
  }
  const want = g.ai.col + 0.5
  const d = want - c.x
  const move = Math.abs(d) < 0.3 ? 0 : Math.sign(d)
  return { move, target: null, fire: Math.abs(d) < 1.2 }
}

function pickColumn(g: Game, skill: number): number {
  const here = Math.floor(g.cannon.x)
  const heart = g.hearts.find(h => h.alive)
  // With the lance lit, go for the heart (threading the open valve slot on Nautilus!).
  if (heart && g.lance > 0) {
    if (g.species.bossKind === 'nautilus' && g.nautilusExposed <= 0) {
      return Math.max(0, Math.min(g.cols - 1, heart.x + g.nautilusValve))
    }
    return heart.x
  }
  let best = here
  let bs = 0
  for (let x = 0; x < g.cols; x++) {
    const y = lowestIn(g, x)
    if (y < g.body) continue
    const i = y * g.cols + x
    if (g.dieAt[i]) continue
    let s = (y - g.body) * 0.5
    if (skill > 0) {
      const v = inspectCut(g, i)
      const k = g.kind[i]!
      const chitinWeight = g.species.bossKind === 'nautilus' ? 6.5 : 2.5
      const synapseWeight = g.species.bossKind === 'overmind' ? 14 : 3
      const organBonus =
        (k === SYNAPSE ? 9 : 0) +
        (k === ARTERY ? 5 : 0) +
        (k === REGEN ? 6 : 0) +
        v.arteries * 2 +
        v.chitin * chitinWeight +
        v.regen * 3 +
        v.synapses * synapseWeight
      s = (v.n + 1 + organBonus) / g.hp[i]! + v.roots * 40 + (k === ROOT ? 40 : 0) + Math.max(0, y - (g.rows - 10)) * 3
    }
    s -= Math.abs(x - here) * 0.35
    if (s > bs) { bs = s; best = x }
  }
  // Nothing worth a shot: fetch a mote on its way down.
  if (bs < 6) {
    for (const m of g.motes) if (m.y > g.rows - 16) return Math.max(0, Math.min(g.cols - 1, Math.floor(m.x)))
  }
  return best
}
