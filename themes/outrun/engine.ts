/**
 * Nova & Rex' Drive to the Mountains (the theme `outrun`): the engine. The
 * whole game as pure, deterministic logic: no DOM, canvas, audio or Vue
 * imports, so `node --test` runs it and the renderer only ever reads the state.
 *
 * The shape of a run: five stages joined by forks, like the 1986 cabinet this
 * began as. A night's drive from Neo Boston to the mountains: every stage ends
 * in a Y; the left branch leads to the easier road, the right one to the
 * higher and harder. Fifteen stages in a pyramid (1 + 2 + 3 + 4 + 5), five of
 * them per run, and a goal at the end of the fifth. The clock is the enemy:
 * 75 s to start, extended at each checkpoint.
 *
 * Coordinates. `position` is the world z of the player's car. Lateral
 * positions are in road half-widths in one global frame: the road centre
 * starts at 0, and every fork moves it by ±FORK_SPLIT, so no coordinate is
 * ever rewritten under the player. A segment carries one road centre, or two
 * inside a fork. Props and traffic are stored as (side, rel): `rel` from the
 * centre of the branch picked by `side`, which is how a fork can drop the
 * branch the player did not take.
 *
 * Driving model, per 1/120 s substep:
 * - throttle through a five-speed automatic box (a short torque dip at each
 *   upshift, which the audio turns into a gear change), drag, braking, and
 *   gravity along the slope, so crests and dips change the speed;
 * - steering is a smoothed input (keys ramp, touch is analog) that moves the
 *   car sideways at a rate that grows with speed;
 * - curves push the car outward with speed²; steering hard into a bend or
 *   tapping brake while turning carves a controlled DRIFT (less speed scrub,
 *   tighter apex bite, twin rubber trails, sparks, turbo charge, and a mini
 *   drift-exit boost on clean straightening);
 * - tucking closely behind traffic or a rival locks into their SLIPSTREAM,
 *   filling the draft & turbo gauges and firing a SLINGSHOT surge on pull-out;
 * - manual TURBO overdrive (Shift/X or touch BOOST button) burns stored turbo
 *   gauge to push past top speed (~337 km/h) with twin exhaust flames;
 * - off the asphalt the car bogs down towards OFFROAD_MAX;
 * - traffic is slower than you: a soft hit is a BUMP, a hard one a SPIN; a
 *   roadside prop at speed is a TUMBLE; each stage also features a named RIVAL
 *   driver to duel and a scenic New England LANDMARK along the route;
 * - inside a tunnel the walls hold the car on the asphalt: leaning on one
 *   scrapes speed off and throws sparks instead of wrecking the car.
 */

/** One recorded ghost sample: [segments past stageStartSeg, lateral offset from road center]. */
export type GhostSample = readonly [number, number]
export type EndingLetter = 'A' | 'B' | 'C' | 'D' | 'E'
/** Seconds between recorded Ghost Pace Car samples along a stage. */
export const GHOST_SAMPLE_STEP = 0.75
export const GHOST_MAX_SAMPLES = 160

// ------------------------------------------------------------ constants

/** World units per road segment. */
export const SEG_LEN = 200
/** Segments the renderer draws ahead of the camera (and the engine keeps built). */
export const DRAW_DIST = 190
/** Road half-width in world units (renderer scale for lateral positions). */
export const ROAD_W = 1800
/** Lane centres, in road half-widths from the branch centre. */
export const LANES = [-0.64, 0, 0.64] as const
/** Distance between road centre and each branch centre at the end of a fork. */
export const FORK_SPLIT = 3.2

/** Top speed, world units per second (60 segments/s). */
export const MAX_SPEED = SEG_LEN * 60
/** What the speedo reads at MAX_SPEED. */
export const KMH_AT_MAX = 293
/** Top speed multiplier during active boost/turbo overdrive (~337 km/h). */
export const BOOST_SPEED_MULT = 1.15
/** Upshift points as fractions of top speed; five gears. */
export const GEAR_UP = [0.17, 0.35, 0.53, 0.73] as const
/** Peak acceleration per gear, units/s². */
export const GEAR_ACCEL = [5400, 4300, 3400, 2600, 1900] as const
/** Seconds of reduced drive after an upshift. */
export const SHIFT_TIME = 0.16
/** Coasting deceleration: constant plus proportional part. */
export const COAST_DECEL = 500
export const DRAG = 0.02
/** Braking deceleration. */
export const BRAKE_DECEL = 9500
/** Off-road speed cap and how hard the dirt drags the car to it. */
export const OFFROAD_MAX = MAX_SPEED * 0.42
export const OFFROAD_DECEL = 7000
/** Gravity along the slope: units/s² per unit of rise over run. */
export const GRAVITY = 3200
/** What pulls the body back down after a crest (visual only). */
export const AIR_GRAVITY = 9000

/** Lateral speed at full steering lock and full speed, half-widths per second. */
export const STEER_RATE = 2.15
/** How quickly the steering follows the input (per second). */
export const STEER_RAMP = 6
export const STEER_RETURN = 9
/** Outward push in curves, scaled by curve × (speed/top)². */
export const CENTRIFUGAL = 0.27
/** Lateral load above which the tyres let go. */
export const GRIP = 1.35
/** Speed lost per second at full skid. */
export const SKID_SCRUB = 1400

/** Player car half-width and traffic half-widths, in road half-widths. */
export const PLAYER_HALF_W = 0.22
/** Half the length of a car, world units (collision window along z). */
export const CAR_HALF_LEN = 150

/** Drift, slipstream drafting & turbo overdrive tuning. */
export const DRIFT_BOOST_TIME = 0.7
export const DRIFT_SUPER_TIME = 1.5
export const DRIFT_BONUS_1 = 1500
export const DRIFT_BONUS_2 = 3500
export const DRAFT_MIN_DIST = CAR_HALF_LEN * 2 + 40
export const DRAFT_DIST = SEG_LEN * 18
export const DRAFT_GAP = 0.42
export const DRAFT_CHARGE_RATE = 0.85
export const DRAFT_SLINGSHOT_AT = 0.65
export const DRAFT_CRASH_COOLDOWN = 1.0
export const SLINGSHOT_SCORE = 2000
export const TURBO_MIN = 0.4
export const SKID_HISTORY_MAX = 90
/** Relative speed above which hitting a car spins you out instead of bumping. */
export const SPIN_REL = MAX_SPEED * 0.3
/** Seconds of each crash kind. */
export const SPIN_TIME = 1.3
export const TUMBLE_TIME = 2.6
export const BUMP_TIME = 0.35
/** Minimum speed for a roadside prop to wreck the car. */
export const TUMBLE_SPEED = MAX_SPEED * 0.3

/** Segments of stage body, fork and the shared run-in to the next stage. */
export const STAGE_SEGS = 2900
export const FORK_SEGS = 150
export const TRANSITION_SEGS = 240
/** Where the checkpoint gantry stands inside the run-in. */
export const CHECKPOINT_AT = 12
/** Goal gantry position in the final run-out, and the run-out length. */
export const GOAL_AT = 40
export const RUNOUT_SEGS = 600
export const STAGE_COUNT = 5

/** Clock at the start, and the extension at each checkpoint by column. */
export const START_TIME = 75
export const EXTEND_TIME = [0, 63, 62, 61, 60] as const
/** Countdown before GO. */
export const COUNTDOWN = 3

/** Score: points per km/h per second, bonuses. */
export const SCORE_PER_KMH = 10
export const CLOSE_PASS_SCORE = 1000
export const CLOSE_PASS_GAP = 0.62
/** Close passes within this many seconds of each other build a chain; each link pays CLOSE_PASS_SCORE × chain. */
export const CHAIN_WINDOW = 3.5
export const CHAIN_MAX = 8
export const STAGE_SCORE = 50000
export const GOAL_TIME_SCORE = 20000
export const LANDMARK_SCORE = 5000
/** Lead distance (world units) needed to defeat an active rival after passing them. */
export const RIVAL_BEAT_LEAD = SEG_LEN * 12

// --------------------------------------------------------------- stages

/** The land a stage drives through, from the streets of Neo Boston to the snow line. */
export type Biome = 'city' | 'shore' | 'farms' | 'woods' | 'pass' | 'peaks'
/** The hour: the drive leaves at dusk and reaches the mountains as the sun comes up. */
export type Sky = 'dusk' | 'night' | 'midnight' | 'dawn' | 'sunrise'
/** Atmosphere & precipitation riding over the hour's palette. */
export type Weather = 'clear' | 'mist' | 'rain' | 'storm' | 'aurora' | 'snow' | 'leaves'
/** Overhead bridge / tunnel-adjacent road structures. */
export type OverpassKind = 'highway' | 'covered' | 'neon'

export type LandmarkStyle =
  | 'citgo'
  | 'beacon'
  | 'clocktower'
  | 'drivein'
  | 'moose-tower'
  | 'old-man'
  | 'bridge-sign'
  | 'pier'
  | 'trestle'
  | 'icefall'
  | 'sugar-shack'
  | 'overlook'
  | 'monoliths'
  | 'chalet'
  | 'observatory'

export interface LandmarkDef {
  id: string
  name: string
  style: LandmarkStyle
  bonus: number
}

export type RivalId =
  | 'sals-turbo'
  | 'skipper'
  | 'big-mac'
  | 'deputy-dale'
  | 'ghost-89'
  | 'apex-annie'
  | 'summit-king'

export interface RivalDef {
  id: RivalId
  name: string
  /** Base traffic sprite index (0 cab, 1 truck, 2 bug, 3 wagon). */
  carKind: number
  livery: RivalId
  /** Target cruise speed as a fraction of MAX_SPEED. */
  speedRatio: number
  bonus: number
  /** Flashing lightbar (for County Cruiser). */
  siren?: boolean
}

export const RIVALS: Record<RivalId, RivalDef> = {
  'sals-turbo': { id: 'sals-turbo', name: "SAL'S TURBO", carKind: 3, livery: 'sals-turbo', speedRatio: 0.78, bonus: 15000 },
  'skipper': { id: 'skipper', name: 'SKIPPER', carKind: 0, livery: 'skipper', speedRatio: 0.81, bonus: 17000 },
  'big-mac': { id: 'big-mac', name: 'BIG MAC', carKind: 1, livery: 'big-mac', speedRatio: 0.80, bonus: 18000 },
  'deputy-dale': { id: 'deputy-dale', name: 'DEPUTY DALE', carKind: 0, livery: 'deputy-dale', speedRatio: 0.84, bonus: 20000, siren: true },
  'ghost-89': { id: 'ghost-89', name: "GHOST '89", carKind: 3, livery: 'ghost-89', speedRatio: 0.87, bonus: 22000 },
  'apex-annie': { id: 'apex-annie', name: 'APEX ANNIE', carKind: 2, livery: 'apex-annie', speedRatio: 0.88, bonus: 23000 },
  'summit-king': { id: 'summit-king', name: 'SUMMIT KING', carKind: 3, livery: 'summit-king', speedRatio: 0.90, bonus: 25000 },
}

export interface StageDef {
  name: string
  biome: Biome
  sky: Sky
  weather: Weather
  /** Northern aurora curtains across the upper sky. */
  aurora?: boolean
  /** Lingering alpine stars even into sunrise. */
  alpineStars?: boolean
  landmark: LandmarkDef
  rival: RivalId
}

/**
 * The pyramid: column k has k + 1 stages. Left keeps the index, right adds one.
 * Every column is an hour of the night and a step nearer the mountains; within
 * a column the roads to the right are higher and harder.
 */
export const STAGES: readonly (readonly StageDef[])[] = [
  [
    {
      name: 'NEO BOSTON', biome: 'city', sky: 'dusk', weather: 'clear',
      landmark: { id: 'citgo', name: 'KENMORE SIGN', style: 'citgo', bonus: LANDMARK_SCORE },
      rival: 'sals-turbo',
    },
  ],
  [
    {
      name: 'NORTH SHORE', biome: 'shore', sky: 'night', weather: 'mist',
      landmark: { id: 'beacon', name: 'CAPE ANN LIGHT', style: 'beacon', bonus: LANDMARK_SCORE },
      rival: 'skipper',
    },
    {
      name: 'MILL TOWNS', biome: 'city', sky: 'night', weather: 'rain',
      landmark: { id: 'clocktower', name: 'MILL CLOCKTOWER', style: 'clocktower', bonus: LANDMARK_SCORE },
      rival: 'big-mac',
    },
  ],
  [
    {
      name: 'BARN COUNTRY', biome: 'farms', sky: 'midnight', weather: 'clear',
      landmark: { id: 'drivein', name: 'STARLIGHT DRIVE-IN', style: 'drivein', bonus: LANDMARK_SCORE },
      rival: 'deputy-dale',
    },
    {
      name: 'MOOSE WOODS', biome: 'woods', sky: 'midnight', weather: 'mist',
      landmark: { id: 'moose-tower', name: 'FIRE LOOKOUT', style: 'moose-tower', bonus: LANDMARK_SCORE },
      rival: 'deputy-dale',
    },
    {
      name: 'GRANITE NOTCH', biome: 'pass', sky: 'midnight', weather: 'storm',
      landmark: { id: 'old-man', name: 'OLD MAN LEDGE', style: 'old-man', bonus: LANDMARK_SCORE },
      rival: 'ghost-89',
    },
  ],
  [
    {
      name: 'COVERED BRIDGE', biome: 'farms', sky: 'dawn', weather: 'mist',
      landmark: { id: 'bridge-sign', name: 'KISSING BRIDGE', style: 'bridge-sign', bonus: LANDMARK_SCORE },
      rival: 'apex-annie',
    },
    {
      name: 'LOON LAKE', biome: 'woods', sky: 'dawn', weather: 'aurora', aurora: true,
      landmark: { id: 'pier', name: 'MIRROR PIER', style: 'pier', bonus: LANDMARK_SCORE },
      rival: 'apex-annie',
    },
    {
      name: 'LOGGING ROAD', biome: 'pass', sky: 'dawn', weather: 'mist', aurora: true,
      landmark: { id: 'trestle', name: 'TIMBER TRESTLE', style: 'trestle', bonus: LANDMARK_SCORE },
      rival: 'ghost-89',
    },
    {
      name: 'FROST HOLLOW', biome: 'peaks', sky: 'dawn', weather: 'snow', aurora: true,
      landmark: { id: 'icefall', name: 'ICE WATERFALL', style: 'icefall', bonus: LANDMARK_SCORE },
      rival: 'apex-annie',
    },
  ],
  [
    {
      name: 'MAPLE VALLEY', biome: 'farms', sky: 'sunrise', weather: 'leaves',
      landmark: { id: 'sugar-shack', name: 'MAPLE SUGAR SHACK', style: 'sugar-shack', bonus: LANDMARK_SCORE },
      rival: 'summit-king',
    },
    {
      name: 'CABIN ROAD', biome: 'woods', sky: 'sunrise', weather: 'leaves',
      landmark: { id: 'overlook', name: 'PINE OVERLOOK', style: 'overlook', bonus: LANDMARK_SCORE },
      rival: 'summit-king',
    },
    {
      name: 'THE NOTCH', biome: 'pass', sky: 'sunrise', weather: 'snow',
      landmark: { id: 'monoliths', name: 'GRANITE GATEWAY', style: 'monoliths', bonus: LANDMARK_SCORE },
      rival: 'summit-king',
    },
    {
      name: 'SNOW LINE', biome: 'peaks', sky: 'sunrise', weather: 'snow', alpineStars: true,
      landmark: { id: 'chalet', name: 'ALPINE CHALET', style: 'chalet', bonus: LANDMARK_SCORE },
      rival: 'summit-king',
    },
    {
      name: 'SUMMIT ROAD', biome: 'peaks', sky: 'sunrise', weather: 'snow', aurora: true, alpineStars: true,
      landmark: { id: 'observatory', name: 'SUMMIT OBSERVATORY', style: 'observatory', bonus: LANDMARK_SCORE },
      rival: 'summit-king',
    },
  ],
]

export function stageDef(col: number, node: number): StageDef {
  return STAGES[col][node]
}

export function stageWeather(col: number, node: number): Weather {
  return stageDef(col, node).weather
}

export function stageLandmark(col: number, node: number): LandmarkDef {
  return stageDef(col, node).landmark
}

export function stageRival(col: number, node: number): RivalDef {
  return RIVALS[stageDef(col, node).rival]
}

/** True when rain/storm/snow makes the surface slicker for extra-juicy drift charging. */
export function isSlickWeather(weather: Weather): boolean {
  return weather === 'rain' || weather === 'storm' || weather === 'snow'
}

/** Which side the sea lies on along a shore stage: -1 left, 1 right. */
export function seaSide(node: number): -1 | 1 {
  return node % 2 === 0 ? -1 : 1
}

/** 0 for the first stage, rising to the top of the far right: steers curves, traffic, clock. */
export function difficulty(col: number, node: number): number {
  return col * 0.18 + node * 0.12
}

// -------------------------------------------------------------- tunnels

/** Tunnel walls, in half-widths from the road centre, and the ceiling height in world units. */
export const TUNNEL_WALL = 1.2
export const TUNNEL_H = 2300
/** Speed lost per second while a wall is scraping the car. */
export const SCRAPE_DECEL = 5200
/** Tunnels per stage body by biome (none elsewhere). */
export const TUNNELS: Partial<Record<Biome, number>> = { city: 2, pass: 1, peaks: 1 }

// ---------------------------------------------------------------- props

/**
 * Roadside prop kinds. The renderer picks the picture (a `house` is a
 * triple-decker in town, a barn among the farms, a cabin in the woods); `w` is
 * the collision half-width.
 */
export const PROP = {
  tree: { w: 0.16, solid: true },
  pine: { w: 0.2, solid: true },
  bush: { w: 0.18, solid: true },
  rock: { w: 0.3, solid: true },
  lamp: { w: 0.08, solid: true },
  pole: { w: 0.08, solid: true },
  sign: { w: 0.08, solid: true },
  payphone: { w: 0.14, solid: true },
  billboard: { w: 0.42, solid: true },
  house: { w: 0.6, solid: true },
  landmark: { w: 0.55, solid: true },
  gore: { w: 0.4, solid: true },
  chevron: { w: 0.12, solid: true },
  gantry: { w: 0, solid: false },
} as const

export type PropKind = keyof typeof PROP

export interface RoadProp {
  kind: PropKind
  /** -1 left branch, 1 right branch, 0 the midpoint between them (single road: ignored). */
  side: -1 | 0 | 1
  /** Half-widths from that centre. */
  rel: number
  /** Per-prop variation for the renderer (0..1). */
  v: number
  /** Gantry/billboard/gore/landmark text or style id. */
  label?: string
}

export interface RoadSegment {
  index: number
  /** Bend, -7..7; positive bends right. */
  curve: number
  /** World height at the segment's near edge. */
  y: number
  /** Road centres: one, or two inside a fork. */
  centers: number[]
  props: RoadProp[]
  /** Stage (col, node) this segment belongs to, and palette blend from the previous stage. */
  col: number
  node: number
  fromNode: number
  blend: number
  /** Segment role, for gantries and triggers. */
  tag?: 'start' | 'fork-decide' | 'checkpoint' | 'goal'
  /** Inside a tunnel: walls at TUNNEL_WALL, a ceiling, no props. */
  tunnel?: boolean
  /** Overhead bridge / neon overpass / covered timber bridge crossing the road. */
  overpass?: OverpassKind
}

// -------------------------------------------------------------- traffic

export const TRAFFIC_KINDS = [
  { name: 'cab', halfW: 0.2, speed: [0.3, 0.46] },
  { name: 'truck', halfW: 0.25, speed: [0.24, 0.36] },
  { name: 'bug', halfW: 0.17, speed: [0.32, 0.5] },
  { name: 'wagon', halfW: 0.22, speed: [0.42, 0.58] },
] as const

export interface TrafficCar {
  id: number
  z: number
  /** Branch side (used while the road is forked) and lateral offset from that branch centre. */
  side: -1 | 1
  rel: number
  targetRel: number
  laneT: number
  speed: number
  kind: number
  paint: number
  passed: boolean
  /** Set on named rival cars patrolling a stage. */
  rival?: RivalId
  rivalAnnounced?: boolean
  rivalBeaten?: boolean
}

export interface SkidMark {
  z: number
  x: number
  intensity: number
}

// ---------------------------------------------------------------- state

export interface OutrunInput {
  /** -1..1; keyboard sends ±1 and the engine smooths it. */
  steer: number
  gas: boolean
  brake: boolean
  /** Trigger turbo overdrive when stored turbo >= TURBO_MIN. */
  boost?: boolean
}

export type CrashKind = 'bump' | 'spin' | 'tumble'

export type OutrunEvent =
  | { type: 'countdown', n: number }
  | { type: 'go' }
  | { type: 'shift', gear: number }
  | { type: 'crash', kind: CrashKind }
  | { type: 'close', chain: number, points: number }
  | { type: 'pass', dx: number }
  | { type: 'scrape', side: -1 | 1 }
  | { type: 'backfire' }
  | { type: 'tunnel', on: boolean }
  | { type: 'fork', side: -1 | 1, col: number, node: number }
  | { type: 'checkpoint', col: number, node: number, extend: number, splitTime: number, routePrefix: number[], ghost: GhostSample[] }
  | { type: 'offroad', on: boolean }
  | { type: 'timeup' }
  | { type: 'goal', timeBonus: number, splitTime: number, routePrefix: number[], node: number, ghost: GhostSample[] }
  | { type: 'warn', n: number }
  | { type: 'drift-boost', points: number, level: 1 | 2 }
  | { type: 'slingshot', points: number }
  | { type: 'turbo', on: boolean }
  | { type: 'rival-near', rival: RivalDef }
  | { type: 'rival-beat', rival: RivalDef, points: number }
  | { type: 'landmark', landmark: LandmarkDef, points: number }

export type Status = 'countdown' | 'run' | 'timeout' | 'goal'

/** What a finished run hands to the landing. */
export interface OutrunResult {
  score: number
  reason: 'timeup' | 'goal' | 'quit'
  route: string[]
  /** Pyramid node index for each column visited (e.g. [0, 1, 1, 2, 3]). */
  routeNodes?: number[]
  stage: number
  /** Seconds spent on each stage driven, in order (the last one unfinished unless the goal was reached). */
  splits: number[]
  /** Per-stage checkpoint split delta vs previous PB (negative = ahead, positive = behind, null = first PB / unfinished). */
  splitDeltas?: (number | null)[]
  /** Whether each completed stage split set a new Personal Best. */
  newPbSplits?: boolean[]
  /** Node of the final stage reached, which picks the ending. */
  node: number
  /** Discovered ending postcard letter ('A'..'E') when reason === 'goal'. */
  endingLetter?: EndingLetter
  /** True when this goal run unlocked a brand-new postcard ending. */
  isNewEnding?: boolean
  /** All discovered endings after this run. */
  discoveredEndings?: EndingLetter[]
  /** Run highlights for the result plate. */
  maxChain?: number
  drifts?: number
  drafts?: number
  rivalsBeaten?: number
  landmarksSeen?: number
  topKmh?: number
}

export interface OutrunState {
  seed: number
  rng: number
  status: Status
  /** Seconds left in the countdown (status 'countdown'). */
  countdown: number
  segments: RoadSegment[]
  /** World z of the player's car. */
  position: number
  playerX: number
  /** Smoothed steering, -1..1, and its visual echo (for the car's yaw). */
  steer: number
  speed: number
  gear: number
  shiftT: number
  /** 0..1 engine revs within the gear, for the tacho and the engine note. */
  rpm: number
  throttle: number
  skid: number
  /** Signed controlled drift intensity (-1 left, +1 right, 0 none). */
  drift: number
  /** Seconds held in the current continuous drift. */
  driftT: number
  driftDir: -1 | 0 | 1
  /** Slipstream drafting meter behind a car ahead, 0..1. */
  draft: number
  /** Car id currently being drafted (0 if none). */
  draftCarId: number
  /** Brief cooldown after a crash so bumping a car never sucks you right back in. */
  draftCooldown: number
  /** Stored turbo overdrive gauge, 0..1. */
  turbo: number
  /** Active boost time left (drift-exit, slingshot, or manual turbo). */
  boostT: number
  boostKind: 'none' | 'drift' | 'slingshot' | 'turbo'
  /** Edge-trigger latch for the boost input. */
  boostPressed: boolean
  /** Recent world-space rear tyre skid positions for road trails. */
  skidHistory: SkidMark[]
  lastSkidZ: number
  offroad: boolean
  /** The car body's height and vertical speed: it leaves the road over sharp crests (visual only). */
  bodyY: number
  bodyVy: number
  crash: { kind: CrashKind, t: number, dur: number, dir: number } | null
  time: number
  score: number
  /** Current stage column and node; `route` holds the node of each column visited. */
  col: number
  node: number
  route: number[]
  /** Road centre of the current (single) road, global frame. */
  base: number
  /** Index where the current fork's decision happens (-1 when none pending). */
  forkDecide: number
  forkZoneStart: number
  forkZoneEnd: number
  /** Segment index of the next checkpoint gantry (-1 until a fork is decided) and of the goal. */
  checkpointAt: number
  goalAt: number
  /** Segment index where the current stage's body started, and its landmark segment. */
  stageStartSeg: number
  landmarkSeg: number
  landmarkPassedCol: number
  /** Last column for which a rival has been spawned (-1 if none yet). */
  rivalSpawnedCol: number
  activeRivalId: number
  cars: TrafficCar[]
  nextCarId: number
  spawnT: number
  closes: number
  /** Close passes in the current chain, and the seconds left to extend it. */
  chain: number
  chainT: number
  maxChain: number
  drifts: number
  drafts: number
  rivalsBeaten: number
  landmarksSeen: number
  topKmh: number
  /** Seconds on the current stage, and the finished stages' times. */
  stageT: number
  splits: number[]
  /** Recorded Ghost Pace Car samples for the current stage. */
  stageGhost: GhostSample[]
  nextGhostSampleT: number
  /** Inside a tunnel now; scraping a wall (-1/1, 0 none). */
  inTunnel: boolean
  scrape: number
  /** Gas pedal as of the last substep, for the lift-off backfire. */
  gasOn: boolean
  crashes: number
  /** Last whole second announced by the low-time warning. */
  warned: number
  goalBonus: number
}

// ------------------------------------------------------------------ RNG

/** mulberry32 — small, seedable, plenty for road generation. */
export function nextRandom(rng: number): { value: number, rng: number } {
  const a = (rng + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, rng: a }
}

function rand(state: OutrunState, lo = 0, hi = 1): number {
  const r = nextRandom(state.rng)
  state.rng = r.rng
  return lo + r.value * (hi - lo)
}

function pick<T>(state: OutrunState, items: readonly T[]): T {
  return items[Math.min(items.length - 1, Math.floor(rand(state) * items.length))]
}

// ---------------------------------------------------------------- track

const easeIn = (a: number, b: number, t: number) => a + (b - a) * t * t
const easeInOut = (a: number, b: number, t: number) => a + (b - a) * (0.5 - Math.cos(t * Math.PI) / 2)
export const smoothstep = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)

function lastY(state: OutrunState): number {
  const n = state.segments.length
  return n === 0 ? 0 : state.segments[n - 1].y
}

function addSegment(state: OutrunState, curve: number, y: number, centers?: number[]): RoadSegment {
  const seg: RoadSegment = {
    index: state.segments.length,
    curve,
    y,
    centers: centers ?? [state.base],
    props: [],
    col: state.col,
    node: state.node,
    fromNode: state.node,
    blend: 1,
  }
  state.segments.push(seg)
  return seg
}

/** A road section: ease into the curve, hold it, ease out, while the height eases by dy. */
function addRoad(state: OutrunState, enter: number, hold: number, leave: number, curve: number, dy: number): void {
  const y0 = lastY(state)
  const total = enter + hold + leave
  for (let n = 0; n < enter; n++) addSegment(state, easeIn(0, curve, n / enter), easeInOut(y0, y0 + dy, n / total))
  for (let n = 0; n < hold; n++) addSegment(state, curve, easeInOut(y0, y0 + dy, (enter + n) / total))
  for (let n = 0; n < leave; n++) addSegment(state, easeInOut(curve, 0, n / leave), easeInOut(y0, y0 + dy, (enter + hold + n) / total))
}

/** Hill character per biome: [min, max] rise of one section. */
const BIOME_HILLS: Record<Biome, [number, number]> = {
  city: [0, 700],
  shore: [300, 1400],
  farms: [200, 1200],
  woods: [400, 2000],
  pass: [600, 2400],
  peaks: [900, 3000],
}

/**
 * A tunnel: a short straight approach, then a gentle bend under a roof
 * (segments flagged `tunnel`), then a straight out into the light.
 */
function addTunnel(state: OutrunState, maxCurve: number): void {
  addRoad(state, 10, 20, 10, 0, 0)
  const t0 = state.segments.length
  const dir = rand(state) < 0.5 ? -1 : 1
  addRoad(state, 30, Math.round(rand(state, 60, 120)), 30, dir * rand(state, 1, Math.min(2.6, maxCurve)), rand(state, -300, 300))
  for (let i = t0; i < state.segments.length; i++) state.segments[i].tunnel = true
  addRoad(state, 10, 20, 10, 0, 0)
}

/** Builds one stage body: STAGE_SEGS segments of curves, hills and straights. */
function buildStageBody(state: OutrunState): void {
  const def = stageDef(state.col, state.node)
  const diff = difficulty(state.col, state.node)
  const [hLo, hHi] = BIOME_HILLS[def.biome]
  const start = state.segments.length
  const end = start + STAGE_SEGS - 120
  const maxCurve = 3 + diff * 5
  let last = ''
  // Tunnels sit at even fractions of the stage.
  const tunnels = TUNNELS[def.biome] ?? 0
  let tunnelsLeft = tunnels
  const nextTunnelAt = () => start + Math.round(((tunnels - tunnelsLeft + 1) / (tunnels + 1)) * (STAGE_SEGS - 400))
  // The first stage opens on a long straight behind the start gantry.
  if (state.col === 0) addRoad(state, 10, 90, 10, 0, 0)
  else addRoad(state, 20, 40, 20, 0, rand(state, -hLo, hLo))
  while (state.segments.length < end) {
    if (tunnelsLeft > 0 && state.segments.length >= nextTunnelAt() && state.segments.length < end - 300) {
      tunnelsLeft--
      addTunnel(state, maxCurve)
      last = 'tunnel'
      continue
    }
    let kind = pick(state, ['curve', 'curve', 'hill', 'scurve', 'sweeper', 'straight', 'crest'] as const)
    if (kind === last) kind = pick(state, ['curve', 'hill', 'scurve', 'sweeper'] as const)
    last = kind
    const dir = rand(state) < 0.5 ? -1 : 1
    const rise = () => (rand(state) < 0.5 ? -1 : 1) * rand(state, hLo, hHi)
    switch (kind) {
      case 'straight':
        addRoad(state, 20, Math.round(rand(state, 30, 70)), 20, 0, rise() * 0.4)
        break
      case 'curve':
        addRoad(state, Math.round(rand(state, 25, 45)), Math.round(rand(state, 30, 80)), Math.round(rand(state, 25, 45)), dir * rand(state, 2, maxCurve), rise() * 0.5)
        break
      case 'sweeper':
        addRoad(state, 50, Math.round(rand(state, 80, 140)), 50, dir * rand(state, 1.5, 3), rise())
        break
      case 'hill':
        addRoad(state, 30, Math.round(rand(state, 20, 50)), 30, 0, rise() * 1.4)
        break
      case 'crest': {
        const up = rand(state, hLo, hHi) + 400
        addRoad(state, 30, 10, 30, 0, up)
        addRoad(state, 30, 10, 30, dir * rand(state, 0, maxCurve * 0.6), -up)
        break
      }
      case 'scurve': {
        const c = rand(state, 2.5, maxCurve)
        const len = Math.round(rand(state, 30, 45))
        addRoad(state, len, len, len, dir * c, rise() * 0.3)
        addRoad(state, len, len, len, -dir * c, rise() * 0.3)
        break
      }
    }
  }
  // Settle before the fork or goal: a straight that levels out.
  const y0 = lastY(state)
  const remain = Math.max(60, start + STAGE_SEGS - state.segments.length)
  // Easing part of the height back keeps altitude from drifting run after run.
  for (let n = 0; n < remain; n++) addSegment(state, 0, easeInOut(y0, y0 * 0.6, n / remain))
  placeOverpasses(state, start, state.segments.length, def)
  decorate(state, start, state.segments.length, def)
}

/** Places dramatic overhead overpasses / covered bridges on clear stretches outside tunnels. */
function placeOverpasses(state: OutrunState, from: number, to: number, def: StageDef): void {
  const kind: OverpassKind | null =
    def.name === 'COVERED BRIDGE' ? 'covered'
      : def.biome === 'city' ? (def.sky === 'night' ? 'neon' : 'highway')
        : def.name === 'LOGGING ROAD' ? 'covered'
          : def.biome === 'pass' ? 'highway'
            : null
  if (!kind) return
  const span = kind === 'covered' ? 14 : 4
  const spots = kind === 'covered' ? [0.34, 0.66] : [0.24, 0.72]
  for (const frac of spots) {
    let at = from + Math.round((to - from) * frac)
    // Walk forward until clear of tunnels and forks.
    while (at + span + 8 < to) {
      let ok = true
      for (let k = at - 6; k <= at + span + 6; k++) {
        const seg = state.segments[k]
        if (!seg || seg.tunnel || seg.centers.length > 1) { ok = false; break }
      }
      if (ok) break
      at += 12
    }
    if (at + span + 8 >= to) continue
    for (let k = at; k < at + span; k++) state.segments[k]!.overpass = kind
  }
}

/** Roadside dressing for a stretch, per biome, plus the stage's signature landmark. */
function decorate(state: OutrunState, from: number, to: number, def: StageDef): void {
  const biome = def.biome
  const covered = (i: number) => {
    for (let k = i - 3; k <= i + 3; k++) if (state.segments[k]?.tunnel || state.segments[k]?.overpass) return true
    return false
  }
  const put = (i: number, kind: PropKind, rel: number, label?: string) => {
    const seg = state.segments[i]
    if (seg && !covered(i)) seg.props.push({ kind, side: rel < 0 ? -1 : 1, rel, v: rand(state), label })
  }
  const sideOf = (i: number) => (i % 2 === 0 ? -1 : 1)
  for (let i = from + 20; i < to - 10; i++) {
    const s = sideOf(Math.floor(i / 7))
    const r = rand(state)
    switch (biome) {
      case 'city':
        // Lamps down both kerbs, houses and mills behind them, a billboard or payphone now and then.
        if (i % 8 === 0) { put(i, 'lamp', -1.22); put(i, 'lamp', 1.22) }
        if (i % 4 === 0) put(i, 'house', sideOf(i / 4) * rand(state, 2.3, 4.2))
        if (i % 53 === 0) put(i, 'billboard', s * 2.1)
        if (i % 109 === 0) put(i, 'payphone', -s * 1.52)
        if (i % 37 === 0 && r < 0.6) put(i, 'tree', -s * rand(state, 1.5, 1.9))
        break
      case 'shore': {
        // The sea side is kept clear but for a lighthouse on the sand; the land side has the trees.
        const land = -seaSide(state.node)
        if (i % 9 === 0) put(i, 'tree', land * rand(state, 1.45, 2.4))
        if (i % 13 === 0) put(i, 'bush', land * rand(state, 1.5, 2.6))
        if (i % 16 === 0) put(i, 'lamp', land * 1.22)
        if (i % 97 === 0) put(i, 'billboard', land * 2.1)
        if (i % 61 === 0 && r < 0.7) put(i, 'house', land * rand(state, 2.3, 3))
        if (i % 131 === 0) put(i, 'house', -land * 2.1)
        break
      }
      case 'farms':
        // A line of telephone poles down one side, maples, barns back from the road.
        if (i % 10 === 0) put(i, 'pole', 1.3)
        if (i % 7 === 0) put(i, 'tree', -s * rand(state, 1.45, 2.8))
        if (i % 11 === 0) put(i, 'bush', s * rand(state, 1.5, 2.6))
        if (i % 43 === 0 && r < 0.8) put(i, 'house', -s * rand(state, 2.4, 3.6))
        if (i % 67 === 0) put(i, 'sign', s * 1.3)
        if (i % 89 === 0) put(i, 'billboard', s * 2.1)
        if (i % 173 === 0) put(i, 'payphone', -s * 1.52)
        break
      case 'woods':
        if (i % 4 === 0) put(i, 'pine', sideOf(i / 4) * rand(state, 1.35, 3.4))
        if (i % 9 === 0) put(i, 'tree', s * rand(state, 1.5, 2.6))
        if (i % 23 === 0 && r < 0.7) put(i, 'rock', -s * rand(state, 1.5, 2.6))
        if (i % 59 === 0) put(i, 'sign', s * 1.3)
        if (i % 83 === 0 && r < 0.7) put(i, 'house', -s * rand(state, 2.4, 3.2))
        break
      case 'pass':
        if (i % 5 === 0) put(i, 'pine', sideOf(i / 5) * rand(state, 1.35, 3.2))
        if (i % 7 === 0) put(i, 'rock', s * rand(state, 1.5, 2.8))
        if (i % 12 === 0) put(i, 'pole', -1.3)
        if (i % 71 === 0) put(i, 'sign', s * 1.3)
        break
      case 'peaks':
        if (i % 5 === 0) put(i, 'pine', sideOf(i) * rand(state, 1.35, 3.2))
        if (i % 13 === 0 && r < 0.8) put(i, 'rock', s * rand(state, 1.5, 2.6))
        if (i % 24 === 0) put(i, 'pole', 1.3 * s)
        if (i % 79 === 0 && r < 0.7) put(i, 'house', -s * rand(state, 2.4, 3.2))
        break
    }
  }
  // Place the stage's signature scenic landmark ~62% along the stage body, clear of tunnels.
  let lmAt = from + Math.round((to - from) * 0.62)
  while (lmAt < to - 40 && covered(lmAt)) lmAt += 8
  if (lmAt < to - 20) {
    const lmSide = biome === 'shore' ? seaSide(state.node) : (state.col + state.node) % 2 === 0 ? 1 : -1
    const lmSeg = state.segments[lmAt]
    if (lmSeg && !covered(lmAt)) {
      // Clear any colliding house on that exact segment so the landmark reads cleanly.
      lmSeg.props = lmSeg.props.filter(p => Math.sign(p.rel) !== lmSide || p.kind === 'lamp')
      lmSeg.props.push({ kind: 'landmark', side: lmSide, rel: lmSide * 2.2, v: 0.5, label: def.landmark.style })
    }
    state.stageStartSeg = from
    state.landmarkSeg = lmAt
  }
}

/** The Y at the end of a stage: two branches drift apart, then a shared run-in. */
function buildFork(state: OutrunState): void {
  const b = state.base
  const y0 = lastY(state)
  state.forkZoneStart = state.segments.length
  state.forkDecide = -1
  const nextColEarly = state.col + 1
  const leftNameEarly = stageDef(nextColEarly, state.node).name
  const rightNameEarly = stageDef(nextColEarly, state.node + 1).name
  const forkLabel = `${leftNameEarly}|${rightNameEarly}`
  // Advance overhead highway sign + main split gantry so drivers read both forks well before the gore.
  const advanceBoard = state.segments[state.forkZoneStart - 115]
  if (advanceBoard && !advanceBoard.tunnel && !advanceBoard.overpass) {
    advanceBoard.props.push({ kind: 'gantry', side: 1, rel: 0, v: 0, label: forkLabel })
  }
  const board = state.segments[state.forkZoneStart - 45]
  if (board) board.props.push({ kind: 'gantry', side: 1, rel: 0, v: 0, label: forkLabel })
  const nextCol = state.col + 1
  const leftName = leftNameEarly
  const rightName = rightNameEarly
  let gorePlaced = false
  for (let n = 0; n < FORK_SEGS; n++) {
    const s = FORK_SPLIT * smoothstep(n / (FORK_SEGS * 0.8))
    const seg = addSegment(state, 0, y0, s < 0.001 ? [b] : [b - s, b + s])
    // Decide once the branches no longer touch: inner edges apart.
    if (state.forkDecide < 0 && s >= 1.25) {
      state.forkDecide = seg.index
      seg.tag = 'fork-decide'
    }
    // The gore: a sign where the median opens, then chevrons down its middle.
    if (s >= 0.55 && !gorePlaced) {
      gorePlaced = true
      seg.props.push({ kind: 'gore', side: 0, rel: 0, v: 0, label: `${leftName}|${rightName}` })
    } else if (s > 1.3 && n % 6 === 0) {
      seg.props.push({ kind: 'chevron', side: 0, rel: 0, v: 0 })
    }
    if (n % 10 === 0) {
      seg.props.push({ kind: 'lamp', side: -1, rel: -1.22, v: 0 })
      seg.props.push({ kind: 'lamp', side: 1, rel: 1.22, v: 0 })
    }
  }
  state.forkZoneEnd = state.segments.length
  // Shared run-in, both branches still drawn until the decision rewrites it.
  for (let n = 0; n < TRANSITION_SEGS; n++) {
    const seg = addSegment(state, 0, y0, [b - FORK_SPLIT, b + FORK_SPLIT])
    if (n === CHECKPOINT_AT) {
      seg.tag = 'checkpoint'
      seg.props.push({ kind: 'gantry', side: -1, rel: 0, v: 0, label: leftName })
      seg.props.push({ kind: 'gantry', side: 1, rel: 0, v: 0, label: rightName })
    }
    if (n % 10 === 5) {
      for (const side of [-1, 1] as const) {
        seg.props.push({ kind: 'lamp', side, rel: -1.22, v: 0 })
        seg.props.push({ kind: 'lamp', side, rel: 1.22, v: 0 })
      }
    }
  }
}

/** After the fifth stage: the goal gantry and a long run-out. */
function buildGoal(state: OutrunState): void {
  const y0 = lastY(state)
  for (let n = 0; n < RUNOUT_SEGS; n++) {
    const seg = addSegment(state, n > 200 ? 1.2 * Math.sin(n / 60) : 0, y0)
    if (n === GOAL_AT) {
      seg.tag = 'goal'
      state.goalAt = seg.index
      seg.props.push({ kind: 'gantry', side: 1, rel: 0, v: 0, label: 'GOAL' })
    }
    // An avenue of trees up to the overlook.
    if (n % 6 === 0) {
      seg.props.push({ kind: 'pine', side: -1, rel: -1.4, v: rand(state) })
      seg.props.push({ kind: 'pine', side: 1, rel: 1.4, v: rand(state) })
    }
  }
}

/** Stage body plus what follows it (fork, or the goal after the last column). */
function buildStage(state: OutrunState): void {
  buildStageBody(state)
  if (state.col < STAGE_COUNT - 1) buildFork(state)
  else {
    state.forkDecide = -1
    buildGoal(state)
  }
}

/** Resolves a (side, rel) placement to the global frame on one segment. */
export function worldX(seg: RoadSegment, side: -1 | 0 | 1, rel: number): number {
  const c = seg.centers
  if (c.length === 1) return c[0] + rel
  if (side === 0) return (c[0] + c[1]) / 2 + rel
  return (side < 0 ? c[0] : c[1]) + rel
}

export function segmentAt(state: OutrunState, z: number): RoadSegment {
  const i = Math.max(0, Math.min(state.segments.length - 1, Math.floor(z / SEG_LEN)))
  return state.segments[i]
}

/** Road height at an exact z (interpolated between segment edges). */
export function roadY(state: OutrunState, z: number): number {
  const i = Math.floor(z / SEG_LEN)
  const a = state.segments[Math.max(0, Math.min(state.segments.length - 1, i))]
  const b = state.segments[Math.max(0, Math.min(state.segments.length - 1, i + 1))]
  const t = z / SEG_LEN - i
  return a.y + (b.y - a.y) * t
}

// ----------------------------------------------------------------- game

export function createGame(seed = 1986, opts: { countdown?: boolean, col?: number, node?: number } = {}): OutrunState {
  const col = Math.max(0, Math.min(STAGE_COUNT - 1, opts.col ?? 0))
  const node = Math.max(0, Math.min(col, opts.node ?? 0))
  const state: OutrunState = {
    seed,
    rng: seed | 0,
    status: opts.countdown === false ? 'run' : 'countdown',
    countdown: COUNTDOWN,
    segments: [],
    position: SEG_LEN * 4,
    playerX: 0,
    steer: 0,
    speed: 0,
    gear: 0,
    shiftT: 0,
    rpm: 0,
    throttle: 0,
    skid: 0,
    drift: 0,
    driftT: 0,
    driftDir: 0,
    draft: 0,
    draftCarId: 0,
    draftCooldown: 0,
    turbo: 0,
    boostT: 0,
    boostKind: 'none',
    boostPressed: false,
    skidHistory: [],
    lastSkidZ: -1e9,
    offroad: false,
    bodyY: 0,
    bodyVy: 0,
    crash: null,
    time: START_TIME,
    score: 0,
    col,
    node,
    // A start further up the pyramid (tests, previews) gets a plausible route behind it.
    route: Array.from({ length: col + 1 }, (_, c) => Math.max(0, node - (col - c))),
    base: 0,
    forkDecide: -1,
    forkZoneStart: -1,
    forkZoneEnd: -1,
    checkpointAt: -1,
    goalAt: -1,
    stageStartSeg: 0,
    landmarkSeg: -1,
    landmarkPassedCol: -1,
    rivalSpawnedCol: -1,
    activeRivalId: 0,
    cars: [],
    nextCarId: 1,
    spawnT: 0,
    closes: 0,
    chain: 0,
    chainT: 0,
    maxChain: 0,
    drifts: 0,
    drafts: 0,
    rivalsBeaten: 0,
    landmarksSeen: 0,
    topKmh: 0,
    stageT: 0,
    splits: [],
    stageGhost: [],
    nextGhostSampleT: 0,
    inTunnel: false,
    scrape: 0,
    gasOn: false,
    crashes: 0,
    warned: 11,
    goalBonus: 0,
  }
  buildStage(state)
  // The start gantry with its lights, far enough ahead of the grid slot to read whole.
  const startSeg = state.segments[20]
  startSeg.tag = 'start'
  startSeg.props.push({ kind: 'gantry', side: 1, rel: 0, v: 0, label: 'START' })
  // Some traffic already out on the road.
  for (let i = 0; i < 3; i++) spawnCar(state, state.position + SEG_LEN * (40 + i * 56 + rand(state, 0, 12)))
  return state
}

/** km/h on the speedo. */
export function displaySpeed(state: OutrunState): number {
  return Math.round((state.speed / MAX_SPEED) * KMH_AT_MAX)
}

/** Whole-number score. */
export function totalScore(state: OutrunState): number {
  return Math.floor(state.score)
}

/** Fraction of the whole five-stage course covered, 0..1. */
export function courseProgress(state: OutrunState): number {
  const stageLen = STAGE_SEGS + FORK_SEGS + TRANSITION_SEGS
  const seg = state.position / SEG_LEN
  return Math.max(0, Math.min(1, seg / (stageLen * (STAGE_COUNT - 1) + STAGE_SEGS)))
}

/** Returns the active unbeaten rival car if one is currently on the road. */
export function activeRivalCar(state: OutrunState): TrafficCar | null {
  if (!state.activeRivalId) return null
  const c = state.cars.find(car => car.id === state.activeRivalId)
  return c && c.rival && !c.rivalBeaten ? c : null
}

export interface ForkApproach {
  leftName: string
  rightName: string
  leftNode: number
  rightNode: number
  nextCol: number
  finalFork: boolean
  /** Segments remaining until forkDecide. */
  segsLeft: number
  /** Current side bias (-1 left, 1 right, 0 center) based on player position relative to road center. */
  steerSide: -1 | 0 | 1
}

/**
 * Returns upcoming fork highway-sign details when approaching a stage Y-split
 * (within 170 segments of `forkDecide`), or null otherwise.
 */
export function forkApproach(state: OutrunState): ForkApproach | null {
  if (state.forkDecide < 0 || state.col >= STAGE_COUNT - 1) return null
  const segsLeft = state.forkDecide - state.position / SEG_LEN
  if (segsLeft <= 0 || segsLeft > 170) return null
  const nextCol = state.col + 1
  const leftNode = state.node
  const rightNode = state.node + 1
  const offset = state.playerX - state.base
  const steerSide: -1 | 0 | 1 = offset < -0.15 ? -1 : offset > 0.15 ? 1 : 0
  return {
    leftName: stageDef(nextCol, leftNode).name,
    rightName: stageDef(nextCol, rightNode).name,
    leftNode,
    rightNode,
    nextCol,
    finalFork: nextCol === STAGE_COUNT - 1,
    segsLeft,
    steerSide,
  }
}

function gearFor(ratio: number, current: number): number {
  let g = current
  while (g < GEAR_UP.length && ratio > GEAR_UP[g]) g++
  while (g > 0 && ratio < GEAR_UP[g - 1] - 0.05) g--
  return g
}

/** Revs within the current gear, 0.3..1. */
function rpmFor(ratio: number, gear: number): number {
  const lo = gear === 0 ? 0 : GEAR_UP[gear - 1] - 0.05
  const hi = gear < GEAR_UP.length ? GEAR_UP[gear] : 1.02
  return 0.3 + 0.7 * Math.max(0, Math.min(1, (ratio - lo) / (hi - lo)))
}

function spawnCar(state: OutrunState, z: number): void {
  const seg = segmentAt(state, z)
  if (!seg || seg.tag === 'goal' || seg.index >= state.segments.length - 20) return
  const diff = difficulty(state.col, state.node)
  const kind = rand(state) < 0.16 + diff * 0.1 ? 1 : Math.floor(rand(state, 0, TRAFFIC_KINDS.length))
  const k = TRAFFIC_KINDS[kind]
  const lane = pick(state, LANES)
  // Do not stack a new car on top of one already in that lane.
  for (const c of state.cars) {
    if (Math.abs(c.z - z) < SEG_LEN * 6 && Math.abs(c.rel - lane) < 0.3) return
  }
  state.cars.push({
    id: state.nextCarId++,
    z,
    side: rand(state) < 0.5 ? -1 : 1,
    rel: lane,
    targetRel: lane,
    laneT: rand(state, 2, 8),
    speed: MAX_SPEED * rand(state, k.speed[0], k.speed[1]),
    kind,
    paint: Math.floor(rand(state, 0, 4)),
    passed: false,
  })
}

/** Spawns the current stage's signature rival driver ahead on the road. */
export function spawnStageRival(state: OutrunState, aheadSegs = 54): TrafficCar | null {
  const z = state.position + SEG_LEN * aheadSegs
  const seg = segmentAt(state, z)
  if (!seg || seg.tag === 'goal' || seg.index >= state.segments.length - 60) return null
  const def = stageRival(state.col, state.node)
  // Pick the first clear lane so a rival never spawns stacked on traffic.
  const order = [LANES[1], LANES[0], LANES[2]] as const
  let lane: number = LANES[1]
  for (const cand of order) {
    const busy = state.cars.some(c => Math.abs(c.z - z) < SEG_LEN * 8 && Math.abs(c.rel - cand) < 0.35)
    if (!busy) { lane = cand; break }
  }
  const car: TrafficCar = {
    id: state.nextCarId++,
    z,
    side: 1,
    rel: lane,
    targetRel: lane,
    laneT: 3.5,
    speed: MAX_SPEED * def.speedRatio,
    kind: def.carKind,
    paint: 0,
    passed: false,
    rival: def.id,
    rivalAnnounced: false,
    rivalBeaten: false,
  }
  state.cars.push(car)
  state.rivalSpawnedCol = state.col
  state.activeRivalId = car.id
  return car
}

/** Keeps traffic density ahead of the car; denser on harder stages. */
function updateTrafficSpawns(state: OutrunState, dt: number): void {
  state.spawnT -= dt
  if (state.spawnT > 0) return
  const diff = difficulty(state.col, state.node)
  state.spawnT = Math.max(1, 3 - diff * 1.8) * rand(state, 0.6, 1.4)
  spawnCar(state, state.position + SEG_LEN * (DRAW_DIST + rand(state, 0, 30)))
}

/** The player's road centre: nearest branch centre on the car's segment. */
export function nearestCenter(seg: RoadSegment, x: number): number {
  let best = seg.centers[0]
  for (const c of seg.centers) if (Math.abs(c - x) < Math.abs(best - x)) best = c
  return best
}

/**
 * The simple driver behind the attract loop and the goal run-out: picks the
 * lane with the most room ahead, leans into curves, lifts for hairpins.
 */
export function autopilot(state: OutrunState): OutrunInput {
  const seg = segmentAt(state, state.position)
  // Near a fork, pick a side (fixed per run and column) and drive to it.
  const forking = state.forkDecide >= 0 && seg.index >= state.forkZoneStart - 40
  const prefer: -1 | 1 = (state.seed + state.col) % 2 === 0 ? -1 : 1
  const center = forking && seg.centers.length === 2 ? seg.centers[prefer < 0 ? 0 : 1] : nearestCenter(seg, state.playerX)
  // Room per lane, in seconds until we would reach the first car in it.
  const HORIZON = 3
  const room = LANES.map(lane => {
    const x = center + lane
    let r = HORIZON
    for (const car of state.cars) {
      const dz = car.z - state.position
      if (dz < -CAR_HALF_LEN * 2) continue
      const cs = segmentAt(state, car.z)
      const cx = worldX(cs, car.side, car.rel)
      const tx = worldX(cs, car.side, car.targetRel)
      if (Math.abs(cx - x) >= 0.55 && Math.abs(tx - x) >= 0.55) continue
      const ttc = Math.max(0, dz - CAR_HALF_LEN * 2) / Math.max(200, state.speed - car.speed)
      r = Math.min(r, ttc)
    }
    return r
  })
  let cur = 0
  for (let i = 1; i < LANES.length; i++) {
    if (Math.abs(center + LANES[i] - state.playerX) < Math.abs(center + LANES[cur] - state.playerX)) cur = i
  }
  // Stay put while the lane is clear; otherwise take the roomiest lane that
  // can be reached without cutting across a car.
  let best = cur
  if (forking && seg.centers.length === 1) {
    // Before the split: move to the lane on the chosen side when it is clear.
    const want = prefer < 0 ? 0 : LANES.length - 1
    if (room[want] > 1.2 && (want === cur || room[1] > 0.8)) best = want
  } else if (room[cur] < HORIZON) {
    for (let i = 0; i < LANES.length; i++) {
      const lo = Math.min(i, cur)
      const hi = Math.max(i, cur)
      let clear = true
      for (let j = lo; j <= hi; j++) if (j !== cur && room[j] < 0.7) clear = false
      if (clear && room[i] > room[best] + 0.3) best = i
    }
  }
  const bestLane = LANES[best]
  const targetX = center + bestLane
  const ratio = state.speed / MAX_SPEED
  const ahead = segmentAt(state, state.position + SEG_LEN * 12)
  const lean = (seg.curve * ratio * ratio * CENTRIFUGAL) / Math.max(0.2, STEER_RATE * Math.min(1, ratio / 0.35))
  const steer = Math.max(-1, Math.min(1, (targetX - state.playerX) * 2.2 + lean))
  const blocked = room[best] < 0.6 && ratio > 0.3
  const brake = blocked || (Math.abs(ahead.curve) > 4.8 && ratio > 0.78)
  return { steer, gas: !brake, brake }
}

/** Stage extension for the column just entered. */
export function extendFor(col: number): number {
  return EXTEND_TIME[Math.min(col, EXTEND_TIME.length - 1)]
}

/**
 * Advances the game by dt seconds (split into 1/120 s substeps). Returns the
 * events of this step. `demo` freezes the clock and suppresses scoring — the
 * attract loop; `input` is ignored while a crash animation runs.
 */
export function stepGame(state: OutrunState, dt: number, input: OutrunInput, demo = false): OutrunEvent[] {
  const events: OutrunEvent[] = []
  if (dt <= 0) return events
  let left = Math.min(dt, 0.1)
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 120)
    substep(state, h, input, demo, events)
    left -= h
  }
  return events
}

function addTurbo(state: OutrunState, amount: number): void {
  state.turbo = Math.max(0, Math.min(1, state.turbo + amount))
}

function triggerBoost(state: OutrunState, dur: number, kind: 'drift' | 'slingshot' | 'turbo'): void {
  if (dur > state.boostT) {
    state.boostT = dur
    state.boostKind = kind
  } else if (kind === 'turbo') {
    state.boostT = Math.max(state.boostT, dur)
    state.boostKind = 'turbo'
  }
}

function substep(state: OutrunState, dt: number, input: OutrunInput, demo: boolean, events: OutrunEvent[]): void {
  // ---- countdown: revs only
  if (state.status === 'countdown') {
    const before = Math.ceil(state.countdown)
    state.countdown -= dt
    state.throttle += ((input.gas ? 1 : 0) - state.throttle) * Math.min(1, dt * 10)
    state.rpm += ((input.gas ? 0.95 : 0.3) - state.rpm) * Math.min(1, dt * 5)
    const after = Math.ceil(state.countdown)
    if (after !== before && after > 0) events.push({ type: 'countdown', n: after })
    if (state.countdown <= 0) {
      state.status = 'run'
      events.push({ type: 'go' })
    }
    moveTraffic(state, dt)
    return
  }

  const finished = state.status === 'timeout' || state.status === 'goal'
  // After TIME UP the car rolls to a stop; after the goal it cruises on autopilot.
  const control: OutrunInput = state.status === 'timeout'
    ? { steer: 0, gas: false, brake: false, boost: false }
    : state.status === 'goal' ? autopilot(state) : input

  const ratio0 = state.speed / MAX_SPEED
  const seg = segmentAt(state, state.position)
  const crash = state.crash
  const weather = stageWeather(seg.col, seg.node)
  const slick = isSlickWeather(weather)

  // ---- steering (smoothed)
  const target = crash ? 0 : Math.max(-1, Math.min(1, control.steer))
  const rate = Math.abs(target) > Math.abs(state.steer) && Math.sign(target) === Math.sign(state.steer || target) ? STEER_RAMP : STEER_RETURN
  state.steer += Math.max(-rate * dt, Math.min(rate * dt, target - state.steer))

  // ---- lateral & controlled power drift
  const grip = state.offroad ? 0.8 : 1
  const steerAuth = Math.min(1, ratio0 / 0.35)
  const steerMove = state.steer * STEER_RATE * steerAuth * grip
  const push = seg.curve * ratio0 * ratio0 * CENTRIFUGAL
  let lateral = steerMove - push

  // Determine whether the car is carving a controlled drift:
  // either leaning into a meaningful bend at speed, or brake-tapping while turning.
  const steerSign = Math.abs(state.steer) > 0.25 ? (state.steer < 0 ? -1 : 1) : 0
  const curveSign = Math.abs(seg.curve) >= 2.0 ? (seg.curve < 0 ? -1 : 1) : 0
  const canDrift = !crash && !finished && !state.offroad && ratio0 > 0.48
  const startBendDrift = canDrift && curveSign !== 0 && steerSign === curveSign && Math.abs(state.steer) > 0.62 && ratio0 > 0.54
  const startBrakeDrift = canDrift && !!control.brake && Math.abs(state.steer) > 0.55 && ratio0 > 0.52
  const keepDrift = canDrift && state.driftDir !== 0 && (
    (steerSign === state.driftDir && Math.abs(state.steer) > 0.32) ||
    (curveSign === state.driftDir && Math.abs(state.steer) > 0.2)
  )

  if (state.driftDir === 0) {
    if (startBendDrift || startBrakeDrift) {
      state.driftDir = steerSign as -1 | 1
      state.driftT = 0
    }
  } else if (keepDrift) {
    state.driftT += dt
    addTurbo(state, dt * (slick ? 0.21 : 0.17))
  } else {
    // Exited drift: a clean release after holding long enough pays a drift-exit boost!
    if (!crash && !state.offroad && !finished && state.driftT >= DRIFT_BOOST_TIME) {
      const level: 1 | 2 = state.driftT >= DRIFT_SUPER_TIME ? 2 : 1
      const points = level === 2 ? DRIFT_BONUS_2 : DRIFT_BONUS_1
      state.drifts++
      if (!demo) state.score += points
      addTurbo(state, level === 2 ? 0.18 : 0.1)
      triggerBoost(state, level === 2 ? 1.45 : 0.9, 'drift')
      events.push({ type: 'drift-boost', points, level })
    }
    state.driftDir = 0
    state.driftT = 0
  }

  const driftTarget = state.driftDir !== 0 ? state.driftDir * Math.min(1, 0.55 + state.driftT * 0.5) : 0
  state.drift += (driftTarget - state.drift) * Math.min(1, dt * 10)
  if (Math.abs(state.drift) < 0.01 && state.driftDir === 0) state.drift = 0

  // Tyres: lateral load beyond grip slides and scrubs speed.
  const load = Math.abs(state.steer) * ratio0 * 0.9 + Math.abs(seg.curve) * ratio0 * ratio0 * 0.3
  let skidTarget = !crash && !state.offroad && ratio0 > 0.45 ? Math.max(0, Math.min(1, (load - GRIP * 0.72) / (GRIP * 0.5))) : 0
  if (state.driftDir !== 0) skidTarget = Math.max(skidTarget, Math.min(0.95, 0.45 + state.driftT * 0.35))
  state.skid += (skidTarget - state.skid) * Math.min(1, dt * 8)

  if (state.driftDir !== 0) {
    // A controlled drift carves a planted sweeping arc through the apex without washing wide or snapping inside.
    lateral = steerMove * 0.78 - push * 0.76
  } else if (state.skid > 0.05) {
    // An uncontrolled slide answers the wheel less and runs wide.
    lateral = steerMove * (1 - state.skid * 0.25) - push
  }
  if (crash?.kind === 'bump') lateral = crash.dir * 2.2 * (crash.t / crash.dur)
  if (crash?.kind === 'spin') lateral = crash.dir * 0.8 * ratio0
  if (crash?.kind === 'tumble') lateral = crash.dir * 0.5 * ratio0
  state.playerX += lateral * dt
  const lo = Math.min(...seg.centers) - 2.7
  const hi = Math.max(...seg.centers) + 2.7
  state.playerX = Math.max(lo, Math.min(hi, state.playerX))

  // Record twin tyre rubber trails onto the road while drifting or hard-skidding.
  if (!state.offroad && !crash && (Math.abs(state.drift) > 0.25 || state.skid > 0.38) && state.position - state.lastSkidZ >= SEG_LEN * 0.4) {
    state.lastSkidZ = state.position
    state.skidHistory.push({
      z: state.position,
      x: state.playerX,
      intensity: Math.min(1, Math.max(Math.abs(state.drift), state.skid)),
    })
    if (state.skidHistory.length > SKID_HISTORY_MAX) state.skidHistory.shift()
  }

  // ---- tunnel walls: they hold the car on the road and scrape it
  if (!!seg.tunnel !== state.inTunnel) {
    state.inTunnel = !!seg.tunnel
    events.push({ type: 'tunnel', on: state.inTunnel })
  }
  const wasScraping = state.scrape
  state.scrape = 0
  if (seg.tunnel) {
    const c = nearestCenter(seg, state.playerX)
    const lim = TUNNEL_WALL - PLAYER_HALF_W - 0.02
    const d = state.playerX - c
    if (Math.abs(d) > lim) {
      state.playerX = c + Math.sign(d) * lim
      if (ratio0 > 0.08) state.scrape = d < 0 ? -1 : 1
    }
  }
  if (state.scrape && !wasScraping) {
    events.push({ type: 'scrape', side: state.scrape as -1 | 1 })
    state.chain = 0
    state.chainT = 0
    state.driftDir = 0
    state.driftT = 0
  }

  // ---- off-road
  const center = nearestCenter(seg, state.playerX)
  const off = Math.abs(state.playerX - center) > 1.03
  if (off !== state.offroad) {
    state.offroad = off
    events.push({ type: 'offroad', on: off })
    if (off) {
      state.driftDir = 0
      state.driftT = 0
    }
  }

  // ---- slipstream drafting behind traffic & rivals
  if (state.draftCooldown > 0) state.draftCooldown = Math.max(0, state.draftCooldown - dt)
  let draftTargetCar: TrafficCar | null = null
  let nearestDz = Infinity
  if (!crash && !finished && !state.offroad && state.draftCooldown === 0 && ratio0 > 0.42) {
    for (const car of state.cars) {
      const dz = car.z - state.position
      if (dz < DRAFT_MIN_DIST || dz > DRAFT_DIST) continue
      const cseg = segmentAt(state, car.z)
      const cx = worldX(cseg, car.side, car.rel)
      if (Math.abs(cx - state.playerX) < DRAFT_GAP && dz < nearestDz) {
        nearestDz = dz
        draftTargetCar = car
      }
    }
  }
  const prevDraft = state.draft
  if (draftTargetCar && control.gas && !control.brake) {
    const closeness = 1 - Math.max(0, Math.min(1, (nearestDz - DRAFT_MIN_DIST) / (DRAFT_DIST - DRAFT_MIN_DIST)))
    state.draft = Math.min(1, state.draft + DRAFT_CHARGE_RATE * (0.65 + closeness * 0.7) * dt)
    state.draftCarId = draftTargetCar.id
    addTurbo(state, dt * 0.26 * (0.7 + closeness * 0.6))
  } else {
    // Pulling out of a strong slipstream with gas on fires a SLINGSHOT boost!
    if (prevDraft >= DRAFT_SLINGSHOT_AT && !draftTargetCar && !crash && !finished && !state.offroad && control.gas && !control.brake) {
      state.drafts++
      if (!demo) state.score += SLINGSHOT_SCORE
      addTurbo(state, 0.16)
      triggerBoost(state, 1.25, 'slingshot')
      events.push({ type: 'slingshot', points: SLINGSHOT_SCORE })
      state.draft = 0
    } else {
      state.draft = Math.max(0, state.draft - dt * 1.4)
    }
    state.draftCarId = 0
  }

  // ---- manual turbo overdrive
  const wantBoost = !!control.boost
  if (wantBoost && !state.boostPressed && !crash && !finished && !state.offroad && state.turbo >= TURBO_MIN) {
    const spent = state.turbo
    state.turbo = 0
    triggerBoost(state, 1.0 + spent * 1.9, 'turbo')
    events.push({ type: 'turbo', on: true })
  }
  state.boostPressed = wantBoost

  if (state.boostT > 0) {
    if (crash || finished) {
      const wasTurbo = state.boostKind === 'turbo'
      state.boostT = 0
      state.boostKind = 'none'
      if (wasTurbo) events.push({ type: 'turbo', on: false })
    } else {
      state.boostT = Math.max(0, state.boostT - dt)
      if (state.boostT === 0) {
        const wasTurbo = state.boostKind === 'turbo'
        state.boostKind = 'none'
        if (wasTurbo) events.push({ type: 'turbo', on: false })
      }
    }
  }

  // ---- longitudinal
  const gas = !crash && !finished && control.gas && !control.brake
  const cruise = state.status === 'goal' && control.gas
  // Lifting off at high revs pops the exhaust.
  if (state.gasOn && !gas && !crash && !finished && ratio0 > 0.3 && (state.rpm > 0.72 || ratio0 > 0.75)) events.push({ type: 'backfire' })
  state.gasOn = gas
  state.throttle += ((gas || cruise || state.boostT > 0 ? 1 : 0) - state.throttle) * Math.min(1, dt * 8)
  let accel = 0
  if (crash) {
    const k = crash.kind === 'tumble' ? 3.2 : crash.kind === 'spin' ? 0.7 : 0.4
    accel = -state.speed * k
  } else {
    if (gas || cruise) {
      const g = GEAR_ACCEL[state.gear]
      const fade = 1 - Math.pow(Math.min(1, ratio0), 3) * 0.85
      accel += g * fade * (state.shiftT > 0 ? 0.35 : 1) * (cruise ? 0.5 : 1)
    }
    if (state.draft > 0.15 && gas) accel += 1300 * state.draft
    if (state.boostT > 0) {
      accel += state.boostKind === 'turbo' ? 4200 : 2600
    }
    if (control.brake && !finished) {
      // A drift-initiation brake tap eases off decel slightly once drifting.
      accel -= state.driftDir !== 0 ? BRAKE_DECEL * 0.55 : BRAKE_DECEL
    }
    accel -= COAST_DECEL * (gas || state.boostT > 0 ? 0.2 : 1) + state.speed * DRAG
    if (state.offroad && state.speed > OFFROAD_MAX) accel -= OFFROAD_DECEL
    if (state.offroad) accel -= state.speed * 0.25
    // Controlled drifting scrubs far less speed than an uncontrolled wash-out skid.
    accel -= state.skid * SKID_SCRUB * (state.driftDir !== 0 ? 0.45 : 1)
    if (state.scrape) accel -= SCRAPE_DECEL
    if (state.status === 'timeout') accel -= 2200
  }
  // Gravity along the slope.
  const next = state.segments[Math.min(state.segments.length - 1, seg.index + 1)]
  const slope = (next.y - seg.y) / SEG_LEN
  accel -= slope * GRAVITY
  const maxCap = state.boostT > 0 ? MAX_SPEED * BOOST_SPEED_MULT : MAX_SPEED * 1.04
  // Smoothly settle back down to normal top speed once boost expires.
  if (state.boostT === 0 && state.speed > MAX_SPEED * 1.04) accel -= 1800
  state.speed = Math.max(0, Math.min(maxCap, state.speed + accel * dt))
  if (state.speed < 30 && !gas && state.boostT === 0) state.speed = Math.max(0, state.speed - 50 * dt)

  // ---- gearbox
  const ratio = state.speed / MAX_SPEED
  const gear = gearFor(ratio, state.gear)
  if (gear > state.gear) {
    state.shiftT = SHIFT_TIME
    events.push({ type: 'shift', gear })
    if (gear >= 2 && gas) events.push({ type: 'backfire' })
  } else if (gear < state.gear) {
    events.push({ type: 'shift', gear })
  }
  state.gear = gear
  state.shiftT = Math.max(0, state.shiftT - dt)
  const rpmTarget = rpmFor(ratio, gear) * (state.shiftT > 0 ? 0.82 : 1)
  state.rpm += (rpmTarget - state.rpm) * Math.min(1, dt * 14)
  if (state.status === 'run') {
    const kmh = displaySpeed(state)
    if (kmh > state.topKmh) state.topKmh = kmh
  }

  // ---- forward; the body keeps its vertical speed over a crest and falls back
  const prevY = roadY(state, state.position)
  state.position += state.speed * dt
  const nowY = roadY(state, state.position)
  const roadVy = (nowY - prevY) / dt
  if (state.bodyY <= prevY + 0.5) {
    state.bodyY = nowY
    state.bodyVy = roadVy
  } else {
    state.bodyVy -= AIR_GRAVITY * dt
    state.bodyY += state.bodyVy * dt
    if (state.bodyY <= nowY) {
      state.bodyY = nowY
      state.bodyVy = roadVy
    }
  }

  // ---- crash timer
  if (crash) {
    crash.t += dt
    if (crash.t >= crash.dur) {
      if (crash.kind === 'tumble') {
        // Back on the asphalt, nearest lane, from standstill.
        const s = segmentAt(state, state.position)
        const c = nearestCenter(s, state.playerX)
        state.playerX = c + Math.max(-0.64, Math.min(0.64, state.playerX - c))
        state.speed = 0
        state.gear = 0
      }
      state.crash = null
    }
  }

  // ---- stage triggers, scenic landmarks & stage rival
  const segNow = segmentAt(state, state.position)
  if (state.forkDecide >= 0 && segNow.index >= state.forkDecide) decideFork(state, events)
  if (state.checkpointAt >= 0 && segNow.index >= state.checkpointAt) enterStage(state, state.segments[state.checkpointAt], events, demo)
  if (state.goalAt >= 0 && segNow.index >= state.goalAt && state.status === 'run') {
    state.status = 'goal'
    const splitTime = state.stageT
    state.splits.push(splitTime)
    const relSeg = Math.round(((state.position / SEG_LEN) - state.stageStartSeg) * 10) / 10
    const relX = Math.round((state.playerX - nearestCenter(segNow, state.playerX)) * 100) / 100
    const ghost: GhostSample[] = [...state.stageGhost, [relSeg, relX]]
    if (!demo) {
      state.goalBonus = Math.ceil(state.time) * GOAL_TIME_SCORE
      state.score += state.goalBonus + STAGE_SCORE
    }
    events.push({ type: 'goal', timeBonus: state.goalBonus, splitTime, routePrefix: [...state.route], node: state.node, ghost })
  }
  // Landmark arrival trigger (once per stage).
  if (state.status === 'run' && state.landmarkSeg >= 0 && state.landmarkPassedCol !== state.col && segNow.index >= state.landmarkSeg) {
    state.landmarkPassedCol = state.col
    const lm = stageLandmark(state.col, state.node)
    state.landmarksSeen++
    if (!demo) state.score += lm.bonus
    events.push({ type: 'landmark', landmark: lm, points: lm.bonus })
  }
  // Spawn one named rival per stage during real runs (~22% into the stage body).
  if (!demo && state.status === 'run' && state.rivalSpawnedCol !== state.col && state.spawnT < 1e7) {
    const spawnSeg = state.stageStartSeg + Math.round(STAGE_SEGS * 0.22)
    if (segNow.index >= spawnSeg && segNow.index < state.stageStartSeg + STAGE_SEGS - 350) {
      spawnStageRival(state, 54)
    }
  }

  // ---- traffic & rival duels
  moveTraffic(state, dt)
  if (state.status === 'run' || state.status === 'goal') updateTrafficSpawns(state, dt)
  checkRivals(state, events, demo)
  if (!crash && state.status !== 'goal') collide(state, events, demo)

  // ---- clock and score
  if (state.chainT > 0) {
    state.chainT = Math.max(0, state.chainT - dt)
    if (state.chainT === 0) state.chain = 0
  }
  if (state.status === 'run') {
    state.stageT += dt
    if (state.stageT >= state.nextGhostSampleT && state.stageGhost.length < GHOST_MAX_SAMPLES - 1) {
      const sNow = segmentAt(state, state.position)
      const relSeg = Math.round(((state.position / SEG_LEN) - state.stageStartSeg) * 10) / 10
      const relX = Math.round((state.playerX - nearestCenter(sNow, state.playerX)) * 100) / 100
      state.stageGhost.push([relSeg, relX])
      state.nextGhostSampleT += GHOST_SAMPLE_STEP
    }
  }
  if (!demo && state.status === 'run') {
    state.time -= dt
    state.score += displaySpeed(state) * SCORE_PER_KMH * dt
    const whole = Math.ceil(state.time)
    if (whole <= 10 && whole < state.warned && whole > 0) {
      state.warned = whole
      events.push({ type: 'warn', n: whole })
    }
    if (state.time <= 0) {
      state.time = 0
      state.status = 'timeout'
      events.push({ type: 'timeup' })
    }
  }
}

/** Checks rival proximity announcements and clean overtake victories. */
function checkRivals(state: OutrunState, events: OutrunEvent[], demo: boolean): void {
  if (state.status !== 'run') return
  for (const car of state.cars) {
    if (!car.rival) continue
    const def = RIVALS[car.rival]
    const dz = car.z - state.position
    if (!car.rivalAnnounced && dz > 0 && dz < SEG_LEN * 48) {
      car.rivalAnnounced = true
      events.push({ type: 'rival-near', rival: def })
    }
    if (!car.rivalBeaten && dz < -RIVAL_BEAT_LEAD) {
      car.rivalBeaten = true
      state.rivalsBeaten++
      if (state.activeRivalId === car.id) state.activeRivalId = 0
      addTurbo(state, 0.45)
      if (!demo) state.score += def.bonus
      events.push({ type: 'rival-beat', rival: def, points: def.bonus })
    }
  }
  if (state.activeRivalId && !state.cars.some(c => c.id === state.activeRivalId)) {
    state.activeRivalId = 0
  }
}

/** The player passed the point of no return in a fork: keep one branch. */
function decideFork(state: OutrunState, events: OutrunEvent[]): void {
  const mid = state.base
  const side: -1 | 1 = state.playerX < mid ? -1 : 1
  const newBase = mid + side * FORK_SPLIT
  const nextNode = state.node + (side < 0 ? 0 : 1)
  const nextCol = state.col + 1
  // Rewrite the run-in: one road, the chosen branch's props, a palette blend.
  for (let i = state.forkZoneEnd; i < state.segments.length; i++) {
    const seg = state.segments[i]
    seg.centers = [newBase]
    seg.props = seg.props.filter(p => p.side === side).map(p => ({ ...p, side: 1 as const }))
    seg.col = nextCol
    seg.fromNode = state.node
    seg.node = nextNode
    seg.blend = smoothstep((i - state.forkZoneEnd) / TRANSITION_SEGS)
  }
  // Traffic beyond the fork on the other branch is gone; in the zone it drives on.
  state.cars = state.cars.filter(c => c.z < state.forkZoneEnd * SEG_LEN || c.side === side)
  for (const c of state.cars) if (c.z >= state.forkZoneEnd * SEG_LEN) c.side = 1
  state.forkDecide = -1
  state.checkpointAt = state.forkZoneEnd + CHECKPOINT_AT
  events.push({ type: 'fork', side, col: nextCol, node: nextNode })
  // Build the next stage onto the end of the run-in.
  const prevCol = state.col
  const prevNode = state.node
  const prevStageStart = state.stageStartSeg
  const prevLandmarkSeg = state.landmarkSeg
  state.base = newBase
  state.col = nextCol
  state.node = nextNode
  buildStage(state)
  // Remember the next stage's start/landmark for when the checkpoint switches over;
  // keep the current stage's values until then.
  const nextStageStart = state.stageStartSeg
  const nextLandmarkSeg = state.landmarkSeg
  state.col = prevCol
  state.node = prevNode
  state.stageStartSeg = prevStageStart
  state.landmarkSeg = prevLandmarkSeg
  // Store upcoming landmark segment in a lightweight tag lookup on the checkpoint segment
  // via searching props when entering stage, or stash via next stage start:
  // Actually `enterStage` finds the stage's landmark directly from segments!
  void nextStageStart
  void nextLandmarkSeg
}

function enterStage(state: OutrunState, seg: RoadSegment, events: OutrunEvent[], demo: boolean): void {
  const splitTime = state.stageT
  const routePrefix = [...state.route]
  const relSeg = Math.round(((state.position / SEG_LEN) - state.stageStartSeg) * 10) / 10
  const relX = Math.round((state.playerX - nearestCenter(seg, state.playerX)) * 100) / 100
  const ghost: GhostSample[] = [...state.stageGhost, [relSeg, relX]]
  state.checkpointAt = -1
  state.col = seg.col
  state.node = seg.node
  state.route.push(seg.node)
  state.splits.push(splitTime)
  state.stageT = 0
  state.stageGhost = []
  state.nextGhostSampleT = 0
  state.stageStartSeg = seg.index
  // Locate the newly entered stage's scenic landmark segment.
  state.landmarkSeg = -1
  for (let i = seg.index; i < state.segments.length; i++) {
    const s = state.segments[i]!
    if (s.col === seg.col && s.props.some(p => p.kind === 'landmark')) {
      state.landmarkSeg = i
      break
    }
  }
  const extend = extendFor(seg.col)
  if (!demo) {
    state.time += extend
    state.score += STAGE_SCORE
  }
  state.warned = 11
  events.push({ type: 'checkpoint', col: seg.col, node: seg.node, extend, splitTime, routePrefix, ghost })
}

function moveTraffic(state: OutrunState, dt: number): void {
  for (const car of state.cars) {
    if (car.rival && !car.rivalBeaten) {
      const def = RIVALS[car.rival]
      const dz = car.z - state.position
      // Gentle arcade rubber-banding keeps the rival duel tense without feeling unfair:
      // slows slightly if far ahead, pushes hard when you close in, yields once passed.
      const baseSpd = MAX_SPEED * def.speedRatio
      let targetSpd = baseSpd
      if (dz > SEG_LEN * 42) targetSpd = Math.max(MAX_SPEED * 0.66, Math.min(baseSpd, state.speed * 0.92))
      else if (dz < SEG_LEN * 8 && dz > -SEG_LEN * 2) targetSpd = Math.min(MAX_SPEED * 0.94, baseSpd * 1.04)
      car.speed += (targetSpd - car.speed) * Math.min(1, dt * 2.2)
    }
    car.z += car.speed * dt
    car.laneT -= dt
    // Only cars well ahead change lanes, so the one in front of you stays readable.
    if (car.laneT <= 0 && car.z - state.position > SEG_LEN * 18) {
      const diff = difficulty(state.col, state.node)
      car.laneT = Math.max(1.5, 6 - diff * 4) * (0.6 + ((car.id * 7919) % 100) / 100)
      const i = LANES.indexOf(car.targetRel as typeof LANES[number])
      const j = Math.max(0, Math.min(2, (i < 0 ? 1 : i) + (((car.id + Math.floor(car.z)) & 1) ? 1 : -1)))
      car.targetRel = LANES[j]
    }
    const d = car.targetRel - car.rel
    car.rel += Math.sign(d) * Math.min(Math.abs(d), (car.rival ? 0.72 : 0.55) * dt)
  }
  // Keep rivals alive a bit further behind so the beat trigger can fire cleanly.
  state.cars = state.cars.filter(c => {
    const keepBack = c.rival && !c.rivalBeaten ? RIVAL_BEAT_LEAD + SEG_LEN * 4 : SEG_LEN * 3
    return c.z > state.position - keepBack && c.z < state.segments.length * SEG_LEN - SEG_LEN * 4
  })
}

function collide(state: OutrunState, events: OutrunEvent[], demo: boolean): void {
  const seg = segmentAt(state, state.position)
  // Traffic.
  for (const car of state.cars) {
    const dz = car.z - state.position
    const cseg = segmentAt(state, car.z)
    const cx = worldX(cseg, car.side, car.rel)
    const gap = Math.abs(cx - state.playerX)
    const reach = PLAYER_HALF_W + TRAFFIC_KINDS[car.kind].halfW
    if (Math.abs(dz) < CAR_HALF_LEN * 2 && gap < reach && state.speed <= car.speed) {
      // A car catching a slowed player brakes behind it rather than drive through.
      car.speed = Math.max(0, state.speed * 0.9)
      continue
    }
    if (Math.abs(dz) < CAR_HALF_LEN * 2 && gap < reach) {
      const rel = state.speed - car.speed
      const dir = state.playerX < cx ? -1 : 1
      state.crashes++
      state.chain = 0
      state.chainT = 0
      state.driftDir = 0
      state.driftT = 0
      state.draft = 0
      state.draftCooldown = DRAFT_CRASH_COOLDOWN
      if (rel > SPIN_REL) {
        state.crash = { kind: 'spin', t: 0, dur: SPIN_TIME, dir }
        state.speed = car.speed * 0.75
        events.push({ type: 'crash', kind: 'spin' })
      } else {
        state.crash = { kind: 'bump', t: 0, dur: BUMP_TIME, dir }
        state.speed = car.speed * 0.85
        events.push({ type: 'crash', kind: 'bump' })
      }
      car.speed = Math.min(MAX_SPEED * 0.6, car.speed + rel * 0.3)
      car.z = Math.max(car.z, state.position + CAR_HALF_LEN * 2)
      return
    }
    // Passing: once it drops behind, a tight pass at speed pays.
    if (!car.passed && dz < -CAR_HALF_LEN) {
      car.passed = true
      if (state.speed > MAX_SPEED * 0.3) events.push({ type: 'pass', dx: cx - state.playerX })
      if (gap < CLOSE_PASS_GAP && state.speed > MAX_SPEED * 0.6) {
        state.closes++
        state.chain = state.chainT > 0 ? Math.min(CHAIN_MAX, state.chain + 1) : 1
        if (state.chain > state.maxChain) state.maxChain = state.chain
        state.chainT = CHAIN_WINDOW
        addTurbo(state, 0.16)
        const points = CLOSE_PASS_SCORE * state.chain
        if (!demo) state.score += points
        events.push({ type: 'close', chain: state.chain, points })
      }
    }
  }
  // Roadside props: only where the car is off the asphalt.
  if (!state.offroad) return
  for (let k = 0; k <= 1; k++) {
    const s = state.segments[seg.index + k]
    if (!s) continue
    const dz = s.index * SEG_LEN - state.position
    if (dz < -SEG_LEN * 0.2 || dz > SEG_LEN * 0.8) continue
    for (const p of s.props) {
      const def = PROP[p.kind]
      if (!def.solid) continue
      const px = worldX(s, p.side, p.rel)
      if (Math.abs(px - state.playerX) < PLAYER_HALF_W + def.w) {
        const dir = state.playerX < px ? -1 : 1
        state.crashes++
        state.chain = 0
        state.chainT = 0
        state.driftDir = 0
        state.driftT = 0
        state.draft = 0
        if (state.speed > TUMBLE_SPEED) {
          state.crash = { kind: 'tumble', t: 0, dur: TUMBLE_TIME, dir }
          events.push({ type: 'crash', kind: 'tumble' })
        } else {
          state.crash = { kind: 'bump', t: 0, dur: BUMP_TIME, dir }
          state.speed *= 0.4
          events.push({ type: 'crash', kind: 'bump' })
        }
        return
      }
    }
  }
}
