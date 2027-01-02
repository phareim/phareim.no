/**
 * Neon Shrine (theme id `zelda`) — the contract between the world data
 * (`world/`), the pure simulation (`engine/`), the Canvas renderer
 * (`render/`), the audio (`audio.ts`) and the Vue shell (`Zelda.vue`).
 *
 * Positions are in TILE UNITS (floats). A map of W×H tiles spans x 0..W,
 * y 0..H; a tile (tx, ty) covers [tx, tx+1) × [ty, ty+1). The renderer
 * draws one tile as TILE logical pixels. Nothing here imports Vue or the DOM.
 * Design: DESIGN.md next to this file; status and checks: docs/games/neon-shrine.md.
 */

import type { SideHero } from './engine/side'

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

export type Dir = 'up' | 'down' | 'left' | 'right'
export interface Vec { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Spot {
  x: number
  y: number
  dir: Dir
  /** Spawn on the door tile and walk one tile out along `dir` before control returns (stepping out of a house). */
  out?: boolean
}

export const TILE = 16 // logical pixels per tile
export const STEP = 1 / 120 // fixed simulation step (s)

export const HERO_R = 0.34
/** Seconds a walk is held at the lip of a drop before he goes over it: long enough to let go of the stick. */
export const LIP_HOLD = 0.18
export const HERO_SPEED = 5.4 // tiles/s
export const CHARGE_SPEED = 2.8 // while holding a charged sword
export const CARRY_SPEED = 4.2
export const SWING_COOLDOWN = 0.06
/**
 * The blade's three-hit chain (`engine/hero.ts`): two quick sweeps, the second back the other way, then a wider,
 * heavier finisher. `time` s; `arc` rad; `dmg` (doubled by the Arc Blade); `knock` × a foe's ordinary shove;
 * `stagger` s the foe stands reeling; `lunge` tiles stepped forward in the first LUNGE_TIME; `stop` ms of hitstop;
 * `cool` s of rest after it.
 */
export const COMBO = [
  { time: 0.17, arc: Math.PI * 0.9, dmg: 1, knock: 0.45, stagger: 0.22, lunge: 0.22, stop: 35, cool: 0 },
  { time: 0.17, arc: Math.PI * 0.9, dmg: 1, knock: 0.45, stagger: 0.22, lunge: 0.22, stop: 35, cool: 0 },
  { time: 0.25, arc: Math.PI * 1.15, dmg: 2, knock: 1.7, stagger: 0.4, lunge: 0.5, stop: 85, cool: 0.2 },
] as const
/** After a swing ends, a press this soon continues the chain (s). */
export const COMBO_WINDOW = 0.32
/** A press waiting in the buffer may start the next hit from this share of a swing on. */
export const CHAIN_CANCEL = 0.6
/** The share of a chain swing spent pulling the blade back; it hits nothing yet. */
export const WINDUP = 0.15
/** A press of A (or the roll) that cannot act yet is kept this long (s). */
export const BUFFER_A = 0.18
/** A press of B that cannot act yet is kept this long (s). */
export const BUFFER_B = 0.14
/** A chain swing steps forward over its first this many seconds. */
export const LUNGE_TIME = 0.07
/** Tiles/s² the hero speeds up by from a stand (stopping is instant). */
export const HERO_ACCEL = 80
/** The dodge roll: seconds, tiles covered, seconds no harm lands, rest after it, the share of a swing it may cut. */
export const ROLL_TIME = 0.3
export const ROLL_DIST = 2.2
export const ROLL_IFRAMES = 0.2
export const ROLL_COOLDOWN = 0.15
export const ROLL_CANCEL = 0.35

/**
 * Tough foes (`engine/enemies.ts`, docs/games/neon-shrine.md "Tough foes"): a sentry or a hound whose mark says
 * `tough`. `hp` its hit points (a blade takes none while it is not open, `toughOpen`); `stunDisc` and
 * `stunHook` s of stun, then `shrug` s in which it cannot be stunned again. The sentry: it walks at a hero it sees
 * within `sight` tiles at `stalk` tiles/s; after `pause` s of that, within `range` tiles, it stands `tell` s and
 * charges at `charge` tiles/s. The hound: its own prowl, a tell of `houndTell` s, a lunge at `lunge` tiles/s, a
 * second tell of `retell` s and a second lunge. A charge or a lunge ends `past` tiles beyond the point it was aimed
 * at; then the foe stands `spent` s, open.
 */
export const TOUGH = {
  hp: { sentry: 12, hound: 10 },
  stunDisc: 1.2,
  stunHook: 1,
  shrug: 4,
  sight: 7,
  stalk: 1.6,
  pause: 1.2,
  range: 4.5,
  tell: 0.6,
  charge: 9,
  houndTell: 0.5,
  retell: 0.25,
  lunge: 10,
  past: 1.2,
  /** The hound skids further past its mark, so that its second lunge starts from a distance one can answer. */
  houndPast: 2.2,
  spent: 1,
  /** What one opening gives the blade, whatever the blade: with that much taken, the foe shakes itself shut. */
  take: 5,
} as const

// ---------------------------------------------------------------------------
// The blade's acrobatics (`engine/moves.ts`, docs/games/neon-shrine.md "Combos and the hop")
// ---------------------------------------------------------------------------

/**
 * What the hero does in the air. `flip`: out of a roll (R, A), a forward somersault that comes down in an
 * overhead chop; `back`: out of the chain (A, R), a flip back away from the blow; `spring`: a roll into a wall
 * kicks off it; `comet`: from any of those three, A rockets the hero blade-first along the aim; `tempest`: A
 * right as the finisher lands, an aerial double whirl; `hop`: the HOP art on B, a quick low hop away, still facing
 * the foe.
 */
export type AirKind = 'flip' | 'back' | 'spring' | 'comet' | 'tempest' | 'hop' | 'lance'

/**
 * Each kind's shape: `time` s in the air, `top` tiles at the arc's peak, `speed` tiles/s along the ground at the
 * start (`drag` the share of it lost by the end), `rest` s after landing before the blade is free.
 */
export const AIR: Record<AirKind, { time: number; top: number; speed: number; drag: number; rest: number }> = {
  flip: { time: 0.36, top: 0.85, speed: 5.2, drag: 0.55, rest: 0.1 },
  back: { time: 0.34, top: 0.8, speed: 7, drag: 0.6, rest: 0.04 },
  spring: { time: 0.34, top: 0.9, speed: 7.5, drag: 0.5, rest: 0.04 },
  comet: { time: 0.2, top: 0.3, speed: 17, drag: 0.35, rest: 0.14 },
  tempest: { time: 0.5, top: 1.05, speed: 2.4, drag: 0.2, rest: 0.18 },
  hop: { time: 0.3, top: 0.5, speed: 9.5, drag: 0.6, rest: 0.02 },
  lance: { time: 0.22, top: 0.16, speed: 15, drag: 0.25, rest: 0.1 },
}
/** FLIP CUT: the chop at the landing, its reach and arc (rad), and the ring of the blow all round. */
export const FLIP_CHOP = { reach: 1.45, arc: Math.PI * 1.2, dmg: 3, ring: 1.25 }
/** COMET & LANCE: piercing dash damage. TEMPEST: turns in the air, damage a blow, its reach. */
export const COMET_DMG = 2
export const LANCE_DMG = 3
export const TEMPEST = { turns: 2, dmg: 1, reach: 1.5 }
/** Delayed Hit 3 Heavy Cleave: pressing A in the last CLEAVE_WINDOW of COMBO_WINDOW after Hit 2 slams a wide shockwave. */
export const CLEAVE_WINDOW = 0.14
export const CLEAVE_ARC = Math.PI * 1.35
export const CLEAVE_RING = 1.35
/** Overcharge Super Whirl: holding A past SUPER_CHARGE_TIME upgrades WHIRL into a 2-turn wide double spin. */
export const SUPER_CHARGE_TIME = 1.15
/** A press of A this long after a back flip or a wall spring lands still launches the comet (s). */
export const COMET_WINDOW = 0.22
/** TEMPEST: a press from this share of the finisher on, or this long after it, takes off. */
export const TEMPEST_FROM = 0.55
export const TEMPEST_WINDOW = 0.2
/** SLIP: the world runs at this share of its pace this long (s) after a blow passes through a dodge; then a rest. */
export const SLIP_SCALE = 0.35
export const SLIP_TIME = 0.9
export const SLIP_COOL = 3

/** The combos the MOVES page lists, in its order. */
export type MoveId = 'triple' | 'whirl' | 'flip' | 'backflip' | 'comet' | 'tempest' | 'spring' | 'slip' | 'hopcut'
/**
 * Each combo: its name, the buttons (A the blade, R the roll, B the hop, `>` "into"), what one more of it needs to count
 * towards mastery (`need` of them masters it), and what mastering it gives.
 */
export const MOVES: ReadonlyArray<{ id: MoveId; name: string; keys: string; need: number; perk: string }> = [
  { id: 'triple', name: 'TRIPLE CUT', keys: 'A A A', need: 20, perk: '+1 TO THE FINISHER' },
  { id: 'whirl', name: 'WHIRL', keys: 'HOLD A', need: 12, perk: '+1 TO THE SPIN' },
  { id: 'flip', name: 'FLIP CUT', keys: 'R A', need: 12, perk: '+1 TO THE CHOP' },
  { id: 'backflip', name: 'BACKFLIP', keys: 'A R', need: 12, perk: 'FLIES FARTHER' },
  { id: 'comet', name: 'COMET', keys: 'A R A', need: 10, perk: '+1 TO THE THRUST' },
  { id: 'tempest', name: 'TEMPEST', keys: 'A A A A', need: 8, perk: '+1 EVERY TURN' },
  { id: 'spring', name: 'WALL SPRING', keys: 'R > WALL', need: 6, perk: 'SPRINGS FARTHER' },
  { id: 'slip', name: 'SLIP', keys: 'R > BLOW', need: 6, perk: 'LONGER SLOW' },
  { id: 'hopcut', name: 'HOP CUT', keys: 'B A', need: 10, perk: '+1 TO THE CUT' },
]

/** The art the B button can hold instead of an item (`engine/moves.ts`): the Keeper teaches it once the blade is in hand. */
export type ArtId = 'hop'
/** Each art: its name, seconds before it is ready again, and the item that grants it. */
export const ARTS: ReadonlyArray<{ id: ArtId; name: string; cool: number; item: ItemId }> = [
  { id: 'hop', name: 'HOP', cool: 0.7, item: 'artHop' },
]
/**
 * HOP (`AIR.hop`) and the HOP CUT out of it. `seek`: how near a foe the hop turns to face it and hops away from it
 * (tiles); `window`: s after the landing a press of A still throws the HOP CUT; the cut springs back in at the nearest
 * foe within `reach` of the hero and `cone` (rad either side) of the aim, at `speed` tiles/s, `spring` tiles at most
 * (`bare` with no foe that way).
 */
export const HOP = { seek: 4, window: 0.25, reach: 4.2, cone: Math.PI * 0.34, speed: 24, spring: 3, bare: 0.8 }
/** Each landed blow takes this long off every art still resting (s). */
export const ART_FEED = 0.25
/** After lines close, A must rest this long before it talks, reads or opens again (s). */
export const TALK_REST = 0.35
export const SWORD_REACH = 1.2
export const SWORD_ARC = Math.PI * 0.95
export const CHARGE_TIME = 0.55 // hold this long for a spin
export const SPIN_TIME = 0.42
export const SPIN_REACH = 1.55
export const INVULN = 1.0
export const KNOCK_SPEED = 10
export const KNOCK_TIME = 0.16
export const SCROLL_TIME = 0.6 // dungeon room-to-room camera scroll
export const WARP_TIME = 0.32 // each half of a fade warp
export const LIFT_TIME = 0.18
export const THROW_SPEED = 10
export const THROW_RANGE = 4.2
export const BOMB_FUSE = 1.7
export const BOMB_RADIUS = 1.55
export const DISC_SPEED = 13
export const DISC_RANGE = 6
export const HOOK_SPEED = 17 // tiles/s, out and back
export const HOOK_RANGE = 8
export const HOOK_PULL_SPEED = 13
export const ARC_REACH = 1.4 // the Arc Blade's swing
export const PSI_SPEED = 11 // a psi block sliding, tiles/s
export const PUSH_DELAY = 0.32 // walk into a block this long to push it
export const PUSH_TIME = 0.28
export const MAX_BITS = 9999
export const START_HP = 6 // half-hearts
/** The most a save keeps (half-hearts): above every heart the world holds. */
export const MAX_HP = 30
export const SAVE_KEY = 'zeldaSave'
export const BEST_KEY = 'zeldaBest'
/** That the sun has been seen to set in this browser (`GameState.again`). A best time does not say so: there were some before there were pictures. */
export const SUNSET_KEY = 'zeldaSunset'
/** When this browser last cleared its save (new game, win), in ms — see progress.ts reconcile. */
export const CLEARED_KEY = 'zeldaClearedAt'
export const SAVE_VERSION = 2

// ---------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------

/**
 * One char per tile in the authored rows. Behaviour lives in `world/tiles.ts`
 * (TILE_INFO); the look depends on the map's kind (grass in the overworld,
 * stone in the shrine, planks indoors).
 */
export type TileChar =
  | '.' // ground
  | ',' // path / carpet (walkable decor)
  | ':' // glowing flowers (walkable decor)
  | ';' // tall grass (walkable, cut by sword, may drop)
  | '*' // bush (solid, cut by sword / spin / bomb, may drop)
  | 'T' // tree (solid)
  | '#' // wall / cliff (solid, stops everything)
  | '~' // water (solid to walkers, projectiles fly over)
  | '=' // bridge (walkable)
  | 'o' // pot (solid, liftable, may hide a drop)
  | 'r' // rock (solid, liftable)
  | 'R' // cracked boulder (solid, bombs break it for good)
  | '%' // cracked wall (solid, bombs open it for good)
  | 'L' // locked door (small key)
  | 'K' // big-key door
  | 'X' // shutter gate (opens on its gate condition)
  | 'b' // push block
  | '_' // pressure plate (walkable)
  | 'c' // crystal switch (solid; sword/disc/bomb toggles pink ⇄ cyan)
  | 'P' // pink crystal block (raised while crystal = pink)
  | 'C' // cyan crystal block (raised while crystal = cyan)
  | '□' // square block: solid on Side A, an outline on the floor on Side B
  | '◇' // diamond block: solid on Side B, an outline on the floor on Side A
  | 'x' // spikes (walkable, hurts)
  | 'O' // pit (fall → back to the room entry, half a heart)
  | 't' // torch / lamp post (solid, light)
  | 'S' // sign (solid, readable)
  | 'G' // gravestone (solid)
  | 'F' // fence / railing (solid, projectiles pass)
  | 'H' // building (solid; roof + wall painted by neighbours)
  | 'D' // doorway (walkable; a warp sits on it)
  | '>' // stairs (walkable; a warp sits on it)
  | '$' // chest (solid; contents by position)
  | 'n' // counter / table (solid, projectiles pass)
  | 'I' // pillar / statue (solid)
  | 'M' // neon sign / machine (solid, light)
  | 'Z' // blocked tile (solid, invisible barrier)
  // Interior furniture (the portal's rooms; painted from neighbours where they join)
  | '[' // bookshelf (solid, stops everything; stands against a wall, reaches up over it)
  | '(' // sofa (solid; a run of them paints as one sofa with arms at the ends)
  | 'w' // desk (solid; a run is one desk, its first tile carries a glowing monitor)
  | 'Y' // potted plant (solid, not liftable)
  | 'i' // bar stool (walkable decor)
  | 'f' // patterned rug (walkable decor; a run paints as one rug with a border)
  | '^' // wall with a framed picture (a wall tile in every other way)
  // The Wildwood and Project Horizon's labs
  | '|' // hook post (solid, projectiles pass; the hook grabs it)
  | 'l' // static vines (solid; only the Arc Blade cuts them)
  | 'B' // psi block (solid; with Luna along, A slides it until it hits something)
  | '{' // letter stone (walkable; stepping on stones spells a word, see MapDef.codes)
  | '}' // lever / breaker (solid; a hit throws it for good and sets its flag)
  // The town's beach
  | '-' // sand (walkable)
  // The VIP hall's door
  | 'q' // the bar's back shelf of bottles (solid, wall)
  | '¤' // velvet rope (solid, projectiles pass; gone while `GameState.session` is true)
  // Terrain (`engine/terrain.ts`; only on maps with `MapDef.terrain`, where heights do the blocking)
  | 'а' // stone: a rock column's top
  | 'б' // timber: a wooden block
  | 'в' // turf: raised earth with grass on it
  | 'д' // bare earth, at any height
  | 'е' // ore: stone with a cyan vein
  | 'ж' // ramp rising north
  | 'з' // ramp rising south
  | 'и' // ramp rising east
  | 'й' // ramp rising west
  | 'к' // a hole, one level below the ground
  // Physical puzzles (`engine/puzzles/`, docs/games/neon-shrine-puzzles.md)
  | 'α' // ice (walkable; the hero, blocks, mirrors and thrown pots slide over it until something stops them)
  | 'β' // beam emitter (solid; mark `emitter` gives its way and when it shines)
  | 'μ' // mirror '/' (solid, pushable, slides on ice; a hit turns it to 'ν')
  | 'ν' // mirror on the other diagonal, north-west to south-east (as 'μ')
  | 'π' // prism (solid; splits a beam into the two ways across it)
  | 'ρ' // beam receiver (solid; lit by a beam it sets its mark's flag for good)
  | 'θ' // light plate (walkable; held by any weight: the hero, a block, a foe)
  | 'η' // heavy plate (walkable; held by weight 2: a block, a boulder, the hero carrying a pot or rock)
  | 'σ' // scale pan (walkable; the pans sharing a plate id are down only while they carry equal weight)
  | 'κ' // boulder (solid; rolls when its mark's flag is set or a bomb kicks it: crushes foes, breaks cracked walls, fills pits)
  | 'ω' // sluice water (water while its sluice group is full)
  | 'ψ' // drained sluice floor (walkable while its sluice group is drained)
  | 'ξ' // valve wheel (solid; a hit opens or shuts its mark's sluice flag)
  // The side view (`engine/side.ts`; maps of kind 'side', whose rows run down the room)
  | 'Ħ' // a ladder
  | '¯' // a platform: landed on from above, passed from below, dropped through by pushing down
  | '▲' // a spring pad, flush with the floor: ground to stand on; only a stomp springs it (`engine/stomp.ts`)

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

/** What a chest, pickup, NPC or shop gives. */
export type ItemId =
  | 'sword'
  | 'bombBag' // unlocks bombs, 8 of them
  | 'bombs5'
  | 'disc' // the Prism Disc (boomerang)
  | 'smallKey'
  | 'bigKey'
  | 'heartPiece'
  | 'heartContainer'
  | 'heart' // refill one heart
  | 'bits5'
  | 'bits20'
  | 'bits50'
  | 'prism' // the Sun Prism — picking it up wins
  | 'hook' // the grappling hook
  | 'arc' // the Arc Blade: the sword, upgraded
  | 'bigBag' // a bigger bomb bag (20)
  | 'waffle' // for Luna
  | 'shroom' // one of Mossa's three glowshrooms
  | 'tube' // a vacuum tube for Dusty's radio
  | 'picture' // a sunset in a frame: the prize of Horizon's test floor
  | 'walkie' // Toby's lost walkie-talkie
  | 'hat' // the troll's hat
  // The art (`engine/moves.ts`), for the B button
  | 'artHop' // the Keeper
  | 'echo' // THE DICTAPHONE: B leaves a take of the hero (`engine/echo.ts`; `echo` is its name in the code only)
  | 'stomp' // THE STOMP: A in the air of a side map comes down hard (`engine/stomp.ts`)
  | 'cassette' // THE B-SIDE: unlocks flipping Side A ↔ Side B (flag `item:cassette`, never in B's slot)
  // The Paperwood (`world/paperwood.ts`): all of them are only a flag, `item:<id>`, and never in B's slot
  | 'pencil' // winds a spool (`engine/tapes.ts`)
  | 'page' // one of the five pages of Folio's chronicle (which one: `took:pw.page1` … `took:pw.page5`)
  | 'trackBoots' | 'trackEngine' | 'trackSteel' | 'trackVoice' // the four tracks of the last fight's tape

/** What B can hold: a thing (`B_ITEMS`) or an art (`ARTS`). */
export type UseItem = ToolId | ArtId
export type ToolId = (typeof B_TOOLS)[number]['id']
/** A row of `B_ITEMS`: its HUD name and icon, and whether the hero has it. */
export interface BItem { id: string; name: string; icon: string; owned: (inv: Inventory) => boolean }

/**
 * The things B holds, in the cycle's order. A new one is a row here and its code: what pressing B does
 * (`engine/hero.ts` `TOOL_USE`, which tsc requires) and what gives it (`grant`).
 */
const B_TOOLS = [
  { id: 'hook', name: 'HOOK', icon: 'item_hook', owned: (inv: Inventory) => inv.hook },
  { id: 'disc', name: 'DISC', icon: 'item_disc', owned: (inv: Inventory) => inv.disc },
  { id: 'bombs', name: 'BOMBS', icon: 'item_bombbag', owned: (inv: Inventory) => inv.bombBag },
  { id: 'echo', name: 'DICTAPHONE', icon: 'item_echo', owned: (inv: Inventory) => !!inv.echo },
] as const satisfies readonly BItem[]

/** Everything B can hold, in the cycle's order: the things, then the arts. What `useItems`, a save and the HUD read. */
export const B_ITEMS: ReadonlyArray<BItem & { id: UseItem }> = [
  ...B_TOOLS,
  ...ARTS.map(a => ({ id: a.id, name: a.name, icon: `item_${a.id}`, owned: (inv: Inventory) => !!inv.arts?.includes(a.id) })),
]
/** The row of `B_ITEMS` for `id`; undefined for anything else (a name a save holds and the game does not know). */
export const bItem = (id: unknown) => B_ITEMS.find(b => b.id === id)

/** What the ITEMS page says of each thing B can hold, under its grid: its name and one line of what it does. */
export const B_WORDS: Readonly<Record<UseItem, { name: string; does: string }> & Record<string, { name: string; does: string }>> = {
  hook: { name: 'THE HOOK', does: 'PULLS YOU TO WHAT IT BITES.' },
  disc: { name: 'THE DISC', does: 'COMES BACK. STUNS WHAT IT HITS.' },
  bombs: { name: 'BOMBS', does: 'OPEN CRACKED WALLS. MIND YOUR FEET.' },
  hop: { name: 'THE HOP', does: 'A SHORT JUMP. NOTHING LANDS ON YOU IN THE AIR.' },
  echo: { name: 'THE DICTAPHONE', does: 'A TAKE OF YOU. ALSO CARRIES VOICES.' },
}

/**
 * A map whose ground has heights (`engine/terrain.ts`). Every tile gets a height 0–4: walking crosses equal
 * heights, steps down freely and goes up only by a ramp.
 */
export interface TerrainDef {
  /** Heights, a digit per tile in rows like `rows`; any other char (or no rows) is `ground`. */
  heights?: string[]
  /** The ground's level (default 1): one below it is a hole. */
  ground?: number
}

/** Seconds a room with pot stands holds no pot before its stands get theirs back. */
export const STAND_WAIT = 1.2
/** Winding a spool with the pencil (s). */
export const WIND_TIME = 0.6
// ---------------------------------------------------------------------------
// Authored world
// ---------------------------------------------------------------------------

/** 'side': a dungeon seen from the side (`engine/side.ts`): gravity, a jump, ladders; the cassette stays on Side A. */
export type MapKind = 'overworld' | 'dungeon' | 'interior' | 'side'
/** Cut into camera rooms that are entered one at a time (scrolling, room activation, foes kept in, checkpoints). */
export const roomed = (kind: MapKind) => kind === 'dungeon' || kind === 'side'
export type TrackId = 'title' | 'overworld' | 'village' | 'beach' | 'dungeon' | 'boss' | 'indoor' | 'ending' | 'forest' | 'lab' | 'static' | 'paperwood' | 'overdub'

export type EnemyKind =
  | 'blob' // slow hopping slime
  | 'spitter' // pops up, fires a pellet along its facing
  | 'sentry' // patrols; charges when it sees you
  | 'bat' // erratic flyer
  | 'dasher' // snake; dashes when you line up
  | 'zapper' // electric — sword contact shocks you unless it is stunned
  | 'skull' // hops back from the sword
  | 'eye' // invulnerable statue; sweeps, fires a laser when it sees you
  | 'blade' // spike trap; slides when you line up
  | 'knight' // miniboss: guards its front, charges
  | 'king' // boss: the Static King
  | 'hound' // static hound: circles, then lunges
  | 'drone' // lab drone: hovers, zaps along a line
  | 'llama' // miniboss: wool turns the blade; only its own spit (reflected) or a bomb hurts
  | 'mistral' // boss: the cold wind; hook it down, then strike
  | 'deepseek' // miniboss: swims under the floor, surfaces to bite; the hook drags it up
  | 'gemini' // boss: one of the twins; both must fall close together
  // The wild ones (`engine/wildFoes.ts`)
  | 'crab' | 'wisp' | 'wraith' | 'boar' | 'toad' | 'glitch' | 'coil' | 'floater'
  // The Paperwood's (`engine/foes/`: each has its brain, a `FoeBrain`, in a file there, and comes with the lazy chunk)
  | 'silverfish' | 'crane' | 'tapeworm' | 'hiss' | 'paperguard'
  | 'bert' // miniboss: four masks and one sword
  | 'whisper' // boss: it has no eyes, and it hears things in the quiet
  | 'overdub' // the last boss: a man recorded over other men

/**
 * The two sides of the view rule (`engine/map.ts`, `blockUp`): 'flat' every view of the classic drawing engine (the
 * 8-bit top-down picture), 'iso' every view of the isometric one. By the engine, never by a view's id, so a
 * studio-made view inherits the rule.
 */
export type ViewSide = 'flat' | 'iso'

/** A condition on progress. `clear` = every enemy of the gate's room is dead. */
export type Cond =
  | { flag: string }
  | { notFlag: string }
  | { clear: true }
  | { plates: string[] }
  | { item: ItemId }
  | { flags: string[]; not?: string[] } // all of `flags`, none of `not`
  | { session: boolean } // family on auth.phareim.no (true) or not (false); never saved
  | { view: ViewSide } // the view rule in force now (`GameState.view`); never saved
  | { eve: true } // the last or the first day of the year where the visitor is (`GameState.eve`); never saved
  | { hour: readonly [number, number] } // seconds of the day [from, to) wrapping mod DAY_LENGTH; false while daytime is null

export interface TalkBranch {
  /** First branch whose condition holds is spoken. No condition = default. */
  when?: Cond
  lines: string[]
  /** Given once after the lines: once per person and item (flag `got:<npc id>:<item>`), and once per step where the branch has a `set` (`got:<npc id>:<item>:<set>`). */
  give?: ItemId
  /** Flag set after speaking. */
  set?: string
  /** Flag cleared after speaking. */
  clear?: string
  /** After the lines the shell opens this panel (the login console's), and the auth page brings the hero back to the entry named `<npc id>`. */
  panel?: PanelId
  /** After the lines a two-way choice (left, right); the pick answers with its own lines. */
  ask?: TalkAsk
}

/** One row over somebody's head as the hero goes by: no press, no box (`engine/asides.ts` says when, `world/asides.ts` what). */
export interface AsideDef {
  /** Luna's and the town's are heard once in a save (`heard.<id>`), a ghost's once in a visit. */
  id: string
  /** `luna` while she is along, a ghost of Side B, or somebody of the town: his mark's id. */
  who: string
  /** The map; null: any. */
  map: string | null
  /** The hero is this near a spot (tiles)... */
  near?: { x: number; y: number; r: number }
  /** ...or in this room of a dungeon ("cx,cy")... */
  cell?: string
  /** ...or, with neither, this near whoever says it. */
  within?: number
  when?: Cond
  /** She says it of a death: he has just been set down again (once a visit on each map). */
  again?: true
  /** Only to one who has just come in from the street and is walking by. */
  fresh?: true
  /** It answers what he has just read: hers need not lie so far apart. */
  soon?: true
  /** 28 letters at the most. */
  line: string
}

/** Somebody standing by a deck on Side B: `dx`, `dy` from the machine's own tile, in tiles. */
export interface CastDef { look: NpcLook; dx: number; dy: number; dir?: Dir }

/**
 * A length of tape across a gap (`engine/tapes.ts`): the tiles `at` (indexes into the map's tiles, authored `O`) are
 * ground while it is taut and the pit while it is slack. Taut while `flag` is set and/or `s.view === view` (inverted
 * with `invert`); nothing else about it is kept.
 */
export interface TapeDef { flag?: string; view?: ViewSide; at: number[]; invert?: boolean }

/**
 * One picture of the ending: `picture` names it for the painter (`render/finale.ts`), `lines` are said under it `wait` s
 * after it comes (default 0.9), and it stands `rest` s more when they are over (default 0). One without any stands `hold`
 * s (default 2), and `least` s of them before A may pass it (default 0.9). A step whose `when` does not hold as the
 * ending begins is left out.
 */
export interface FinaleStep { picture: string; lines?: string[]; wait?: number; rest?: number; hold?: number; least?: number; when?: Cond }
/**
 * An ending that is played over the world (`engine/finale.ts`). It starts by itself `wait` s (default 1.2) after `when`
 * has come to hold with the hero in the camera room `cell` ('cx,cy'), and its last step sets `set`. Until that flag is
 * there it starts again whenever the hero comes back to the room, so a tab closed in the middle loses nothing. One that
 * sets 'won' is the end of the quest: its last picture stands on under the panel. `track`: its music from the second
 * picture on (the wood's own when it does not say; the first is silent).
 */
export interface FinaleDef { cell: string; when: Cond; set: string; wait?: number; track?: TrackId; steps: FinaleStep[] }

export interface TalkAsk {
  options: [string, string]
  replies: [string[], string[]]
  /** The answer the pointer starts on, where it is not the first: the one that can be taken back, if the other cannot. (Whoever taps through a talk picks what it stands on.) */
  from?: 1
  /** Flag set by each answer, once its reply has been heard. */
  set?: [string | null, string | null]
  /** What the first answer costs, paid when its reply has been heard; with too few in the bag it answers `short`, and nothing is taken or set. */
  cost?: { bombs: number; short: string[] }
}

/** Other words on a sign, while `when` holds. */
export interface SignAlt { when: Cond; lines: string[]; ask?: TalkAsk }

/** Entity placed by a marker char in the rows. */
export type EntDef =
  | {
    t: 'enemy'; kind: EnemyKind; dir?: Dir; once?: string; carries?: ItemId
    /** A sentry that only patrols, harmless, until a blow lands on it (`ai.angry`). */
    calm?: boolean
    /** A tough foe (`TOUGH`): a sentry or a hound only, never a calm one (`validate.ts`). */
    tough?: boolean
    /** Seconds before its first prowl step (default 0.4, set when its room is entered). */
    first?: number
    /** Not there while this holds (asked as the map loads). */
    hide?: Cond
    /** Not there until this flag is set, asked live: it stands up the moment it is. Its room is not clear before. */
    wakes?: string
  }
  /** `held`: foes of this kind posted round it keep the lid down (`HELD` tiles) until the last of them has fallen. */
  | { t: 'chest'; id: string; item: ItemId; big?: boolean; appear?: Cond; held?: EnemyKind }
  /** Lies on the floor, one-time. `atFall`: it appears where the foe whose `once` flag it waits on fell. */
  | {
    t: 'item'; id: string; item: ItemId; appear?: Cond; atFall?: boolean
    /** Spoken on picking it up, in place of the item's own words (`itemText`). */
    lines?: string[]
  }
  | {
    t: 'npc'; id: string; look: NpcLook; dir?: Dir; talk: TalkBranch[]; wander?: boolean
    /** Only there while this holds (checked alongside `hide`). */
    when?: Cond
    /** Not there while this holds (checked on load, after every talk and, where it asks which side the tape is on, on every turn). */
    hide?: Cond
    /** Once `hide` lets go of it, it is there the next time its map is entered: never put out under the hero's eyes. */
    later?: true
    /** Joins the hero as a follower once `hide` holds after a talk (Luna). */
    join?: boolean
    /** Somebody who was here then (`engine/ghosts.ts`): seen on Side B only, never in the way, never talks (`talk: []`). */
    ghost?: true
  }
  /**
   * A tape machine (solid). On Side A a press of A reads `a`: what it is, now. On Side B its `cast` stand round it,
   * in one phosphor colour, and A plays `b`: what happened here, then; that sets `deck.<id>`, and `set` with it.
   * Until `when` holds it does not play: nobody stands there, and both sides read `a`. Ids are one name in the world.
   */
  | { t: 'deck'; id: string; a: string[]; b: string[]; cast?: CastDef[]; when?: Cond; set?: string }
  /**
   * A reel on a post (solid) with a six-sided hole in it. With the pencil, A winds it (`WIND_TIME`) and sets `flag`,
   * for good; with `toggle` a wound one runs out again. What it holds taut: `MapDef.tapes` of the same flag.
   */
  | { t: 'spool'; flag: string; toggle?: true }
  /**
   * Read facing it (tile 'S'); `alt` is read instead while its condition holds (of a list, the first that does). `set`
   * is set once it has been read and the hero has stepped away from it.
   */
  | { t: 'sign'; lines: string[]; alt?: SignAlt | SignAlt[]; set?: string }
  | { t: 'shop'; id: string; item: ItemId; price: number; once?: boolean }
  | { t: 'plate'; id: string }
  | { t: 'entry'; id: string; dir?: Dir } // an entry point at the marker's tile centre
  | { t: 'ledge' } // side maps: a safe ledge; a fall off the room's bottom puts the hero on the last one stood by
  | { t: 'warp'; to: string; entry: string; when?: Cond } // stepping on this tile warps (with `when`: floor until it holds)
  /**
   * On one tile of an X run (tile 'X'). A shut gate opens for good once `open` holds. With a `latch` it is a held
   * gate: open only while `open` holds (a plate stood on), shut again when it does not, and open for good once `latch`
   * holds. A `trap` gate (a dungeon room only, no `open` of its own) starts open, shuts behind the hero in its room
   * while a foe lives there (with `when`: from the moment that holds), and opens for good when the room is clear
   * (`engine/objects.ts`).
   */
  | { t: 'gate'; open: Cond; latch?: Cond; trap?: false }
  | { t: 'gate'; trap: true; when?: Cond; open?: never; latch?: never }
  /** A pot stand (tile 'o'): once its room holds no pot at all, every stand of the room gets one back (`STAND_WAIT`). */
  | { t: 'stand' }
  | { t: 'glyph'; ch: string } // a letter stone (tile '{')
  | { t: 'lever'; flag: string } // a lever or breaker (tile '}'): a hit sets `flag` for good
  // Physical puzzles (`engine/puzzles/`): each also works unmarked with defaults, see world/puzzles.ts
  | { t: 'emitter'; dir: Dir; when?: Cond } // a beam emitter (tile 'β'), shining along `dir` while `when` holds
  /** On a mirror: it hangs on a spring, and turns back by itself `hold` seconds after it was turned, until `until` is set. */
  | { t: 'sprung'; hold: number; until: string }
  | { t: 'receiver'; flag: string } // a beam receiver (tile 'ρ'): lit, it sets `flag` for good
  | { t: 'boulder'; dir: Dir; flag?: string } // a boulder (tile 'κ') that rolls along `dir` once `flag` is set
  // sluice tiles ('ω' / 'ψ'): full while `flag` is unset (set, with `invert`)
  | { t: 'sluice'; flag: string; invert?: boolean }
  | { t: 'valve'; flag: string } // a valve wheel (tile 'ξ'): a hit sets or clears `flag`
  | ExitDef

export type NpcLook = 'psiblock' | 'hero' | 'keeper' | 'vendor' | 'kid' | 'robot' | 'cat' | 'ghost' | 'petter' | 'luna' | 'mossa' | 'dusty' | 'toby' | 'max' | 'owl' | 'troll' | 'hippie' | 'smoker' | 'guitar' | 'bo' | 'sleeper' | 'twirler' | 'bonfire' | 'guard' | 'barmaid' | 'tree'
  | 'boatlet' // a paper boat on the sea
  | 'rack' // a washing line of rockets, in the NIGHT MARKET
  // The Paperwood: the three heads, the bridge, the folk of folded paper, Folio and his cat
  | 'headErase' | 'headRecord' | 'headPlay' | 'bridge' | 'papersoldier' | 'paperboat' | 'folio' | 'stamp'
  // Forty years ago: Alma, Mossa at nineteen, Bo at thirty, Lord Overdub; and Bert, sitting, after
  | 'alma' | 'mossa19' | 'driver' | 'overdub' | 'bert' | 'woodpile'
  | 'fourtrack' // the machine in the Understory's last room: spoken to with A, it takes the four tracks
  | 'lasttape' // a small tape machine with one tape in it, in the same room when all is over: it plays on Side B, and is no `deck`

/**
 * Where an exit leads: another theme on phareim.no (`?theme=<id>`), the
 * portal at `/`, or a page outside the site. The engine only reports it (the
 * `exit` event); the Vue shell does the navigating. `reset` is the NEW GAME
 * machine in Petter's house: it leaves nothing, its lines close into a
 * `startOver` event and the shell asks yes or no. `panel` is the login
 * console in Petter's house: it leaves nothing either, its A press becomes
 * a `panel` event and the shell opens that HTML panel over the world. The
 * NEW LOOK booth on the square and the newsstand on the coast open their
 * panels the same way.
 */
export type ExitTarget = { theme: string } | { home: true } | { url: string } | { reset: true } | { panel: PanelId }

/** The shell's HTML panels an exit can open: `account` is the login console (`AccountConsole.vue`), `look` the NEW LOOK booth's mirror (`LookBooth.vue`), `news` the newsstand's reader (`NewsStand.vue`). `view` opens nothing: the viewfinder on the square turns the world to its next view (`views.ts`). */
export type PanelId = 'account' | 'look' | 'news' | 'view' | 'feedback'

/** How the renderer draws an exit. The engine ignores it. */
export type ExitLook = 'chef' | 'profile' | 'thesis' | 'door' | 'cabinet' | 'board' | 'kiosk' | 'terminal' | 'console' | 'sign' | 'booth' | 'stall' | 'scope' | 'globe' | 'booktable' | 'lectern' | 'easel'

/**
 * A way out of the game: the town's cabinets, doors, kiosk and terminals.
 * - On a walkable tile ('D' door, '>' stairs): stepping on it starts the
 *   usual warp fade; at full dark the engine emits `exit` and enters mode 'exit'.
 * - On a solid tile (cabinet 'M', sign 'S', board 'I', …): pressing A while
 *   facing it shows `lines` as a dialog (if any); closing the dialog starts
 *   the same fade and exit.
 * The engine also registers an entry named `id` on the neighbouring tile on
 * `side` (default 'down'): facing the exit for a solid one, facing away (along
 * `side`) for a walkable one. The portal spawns you there when you come back.
 */
export interface ExitDef {
  t: 'exit'
  id: string
  to: ExitTarget
  side?: Dir
  look?: ExitLook
  /** Renderer art key: a theme id for a cabinet's marquee ('galaga', 'outrun', …); a DJ booth's kit ('mixer', 'records'). */
  art?: string
  /** Short name shown over the exit when the hero is next to it ('GALAGA'). */
  label?: string
  lines?: string[]
}

/**
 * A named colour of the world. World data says which; each view decides the
 * exact hue (`render/tones.ts`), so a map never carries a hex value.
 */
export type Tone = 'pink' | 'cyan' | 'violet' | 'gold' | 'rose' | 'teal' | 'lilac' | 'amber' | 'fire' | 'cream' | 'ice' | 'red'

/** A named light level for a room, instead of its kind's default. 'dim': a lounge whose lamps show; 'library': warm reading-lamp glow. */
export type Ambience = 'dim' | 'library'

/** Neon lettering painted into the world (Petter's name over the town). */
export interface Decal {
  /** Anchor in tile units: the text's top edge, and its left edge or centre (align). */
  x: number
  y: number
  text: string
  tone?: Tone
  /** Size step of the lettering: 1 small, 2 (default), 3 large. The classic view reads it as the 5×7 font's pixel scale. */
  scale?: 1 | 2 | 3
  align?: 'left' | 'center'
  /** Painted only while this holds; read live (`decalsShown`, `engine/map.ts`). */
  when?: Cond
}

export interface Mark {
  ent: EntDef
  /** Tile placed under the marker (default '.'). */
  tile?: TileChar
}

export interface Warp {
  x: number
  y: number
  w?: number
  h?: number
  to: string // map id
  entry: string // entry id in that map
  /** The warp is floor until this holds; then its stair appears and works (`engine/objects.ts`). Read live, never saved. */
  when?: Cond
}

export interface CellDef {
  name?: string
  /** This room is this many cells high, from here down (a side map's climb). */
  tall?: number
  /** Its push blocks and mirrors go home whenever the hero comes back in, solved or not (a gate that opened stays open). */
  homeBlocks?: true
  dark?: boolean
  /** A dark room is lit once this flag is set (the lab's power). */
  lit?: string
  track?: TrackId
  /** 'static': the Other Side leaks in — red-violet tint and drifting ash. */
  mood?: 'static'
  /** Scripted beats: the first time the hero is in this room while `when` holds, the lines play and `set` is set. */
  events?: Array<{ when?: Cond; lines: string[]; who?: string; set: string }>
  /** Until this flag is set the wood's music has no voice here (`music.ts`): a room fought in near silence. */
  hush?: string
  /** Once this flag is set, the room's own `track` (a boss's) is over: the map's plays here again. */
  calm?: string
  /** Walking into this room from the south makes this entry of the map the continue point (a stair of its own). */
  stair?: string
}

/**
 * Renderer-only set dressing, in tile units (the tiles under it do the
 * blocking): tents, a campfire, the radio mast, the wall of Christmas
 * lights that spells a word, the Gate, specimen tanks.
 */
export interface Prop {
  kind: 'tent' | 'campfire' | 'mast' | 'lights' | 'rift' | 'tank' | 'van' | 'fort' | 'bike' | 'lift' | 'discoball' | 'glow'
  x: number
  y: number
  w?: number
  h?: number
  /** 'lights': the word the bulbs spell; 'stone'/'truck': a label. 'glow': w is the light's radius; 'discoball': w is the orbit of its four coloured spots, h how far below the ball their centre lies. */
  text?: string
  tone?: Tone
  /** Drawn only while this holds (the Gate after it shuts). */
  when?: Cond
}

/**
 * Sounds the far maps' foes and rooms ask for (`GameEvent` 'sound'; recipes in `audio.ts`): paper crumpled and paper
 * folded sharp, loose tape running, a typewriter's key, a mask changed, a burst of static, the red button, two blades
 * far off, shelves letting go, and a tape drawn past the head by hand (on, back, and over its folds).
 */
export type PaperSound = 'crumple' | 'fold' | 'tapeRun' | 'scrubOn' | 'scrubBack' | 'scrubGap' | 'typing' | 'mask' | 'static' | 'record' | 'blades' | 'shelves'

export type MapLook = 'coast' | 'lab' | 'wild' | 'cave' | 'paper' | 'understory' | 'shrine' | 'hut'

export interface MapDef {
  id: string
  name: string
  kind: MapKind
  track: TrackId
  rows: string[]
  /** Dungeons: the map is cut into camera rooms of this size (tiles). */
  cell?: { w: number; h: number }
  /** Per camera room, keyed 'cx,cy'. */
  cells?: Record<string, CellDef>
  /** Marker chars → entities. A char listed here is a marker everywhere in this map's rows, even if it is also a tile char. */
  marks: Record<string, Mark>
  /** Extra entries/warps besides the ones placed by markers. */
  entries?: Record<string, Spot>
  warps?: Warp[]
  /**
   * Named regions of an overworld: banner, music, and (entry) where death puts
   * you after visiting it. `intro` opens a dialog the first time the hero walks
   * in while `when` holds, and sets `flag` so it never repeats.
   */
  areas?: Array<Rect & { name: string; track?: TrackId; entry?: string; intro?: AreaIntro }>
  /** Painted lettering, drawn over the ground and under entities. */
  decals?: Decal[]
  /** An interior's light level, instead of the daylight default: a dim room whose lights show. */
  ambient?: Ambience
  /**
   * Maps sharing a keyring share small keys and a big key (a dungeon's
   * floors). Default 'shrine': `Inventory.keys`/`bigKey`; any other ring
   * keeps its small keys in `Inventory.keyrings` and its big key in the
   * flag `bigkey:<ring>`.
   */
  keyring?: string
  /** The painter's palette: Project Horizon's labs, the deep Wildwood, the Paperwood, and what lies under it. */
  look?: MapLook
  /** Crystal switches of every map in this group share one state (a flag), across rooms and floors. */
  crystal?: string
  /** Pits drop to this map (same size) at the same spot instead of hurting. */
  below?: string
  /** Letter stones: walking over them in this order sets `flag` (while `when` holds, if given). */
  codes?: Array<{ word: string; flag: string; when?: Cond }>
  props?: Prop[]
  /**
   * A land out past the hand-made coast: a reload of the tab continues here instead of in town, and walking in
   * opens its areas' first-visit words on arrival.
   */
  away?: boolean
  /**
   * A reload of the tab here continues at the last door or stair used, as in a land (`awayMap`), with none of a
   * land's other marks (`away`): a dungeon far from town. Such a map holds no `exit` (`validate.ts`): who comes back
   * from a game stands before the door he left by, and not at a stair.
   */
  resume?: true
  /** The ground has heights here (`engine/terrain.ts`): benches, terraces and ramps. */
  terrain?: TerrainDef
  /** Physical combat (`engine/puzzles/`): foes knocked into pits, water or spikes fall, drown or are hurt. On by itself in a map with puzzle tiles. */
  physics?: boolean
  /**
   * Floor that is not there at the start: with `flag` set, the tiles `at` (indexes into the map's tiles) are `ch`.
   * Laid on every load, and the moment the flag is set in play (`engine/tapes.ts`).
   */
  stamps?: { flag: string; at: number[]; ch: TileChar }[]
  /** Lengths of tape over the map's pits: ground while they are taut. */
  tapes?: TapeDef[]
  /** Pasts wound by walking. */
  walks?: WalkReel[]
  /** A room of the map where every take he has is seen at once, on Side B (`engine/takes.ts`): the floor they keep to (tiles), and where each begins on it. */
  takes?: { floor: Rect; at: Vec[]; when?: Cond }
  /** The way he will go here, tile centres: on Side B, while `when` holds, he is seen three steps further along it than he is. */
  ahead?: { way: Vec[]; when: Cond }
  /** A road that is the day (`walkDay`, `engine/day.ts`): along it the clock goes with the hero's feet. `set`: a whole day of it has been walked. */
  dayRoad?: Rect & { set: string }
  /** The ending that is played here. */
  finale?: FinaleDef
}

export interface AreaIntro {
  lines: string[]
  who?: string | null
  flag: string
  when?: Cond
}

export interface World {
  maps: Record<string, MapDef>
  start: { map: string; entry: string }
  /** What Luna says when the hero talks to her while she follows (first branch that holds). */
  luna?: TalkBranch[]
  /** Maps she does not follow into (nor into any side map), and what she says, once, as the hero comes to the way down (an entry). */
  lunaStays?: { maps: string[]; at: { map: string; entry: string }; when: Cond; set: string; lines: string[] }
  /** What is said in passing, one row over a head, and heard once (`engine/asides.ts`). The first that holds is said. */
  asides?: readonly AsideDef[]
  /** Dialog opened when a new game (no save) starts, after any walk-out from the start entry. */
  intro?: { lines: string[]; who?: string | null }
  /**
   * Where each outdoor map lies on the one grid of the world (`docs/worlds/atlas.md`): the tile its top-left
   * corner is on. Walking off a map's edge where the ground is open carries the hero into the map that holds the
   * next tile, at the same place along the edge. A far land (`world/dungeons.ts`) has its size here too, so that the
   * MAP page can lay it in fog before the map itself has come.
   */
  atlas?: Record<string, { x: number; y: number; far?: { w: number; h: number } }>
  /**
   * Where a save made on a map the world no longer has continues (the parked lands, the generated frontier's `fr:`
   * regions), or null to fall back to the start.
   */
  rescue?: (map: string, entry: string) => { map: string; entry: string } | null
  /** True for a map that is parked (docs/worlds/parked.md): a save keeps its chart of it. */
  parked?: (map: string) => boolean
  /**
   * Maps of a chunk (the dungeons, `world/dungeons.ts`) may be missing from `maps` while `pending`; the shell fills
   * `maps` in place and clears it (`dungeonLoad.ts`). An object, so a copy made by `{...world}` sees the change.
   */
  lazy?: { pending: boolean }
}

// ---------------------------------------------------------------------------
// Simulation state
// ---------------------------------------------------------------------------

export interface Enemy {
  id: string
  kind: EnemyKind
  x: number
  y: number
  r: number
  hp: number
  maxHp: number
  dir: Dir
  /** Camera room index (dungeons) or -1. Only the hero's room simulates. */
  cell: number
  invuln: number
  stun: number
  knock: null | { vx: number; vy: number; t: number }
  /** Brain state. `mode` and `tell` are readable by the renderer. */
  ai: { mode: string; t: number; tell: number; [k: string]: number | string | boolean }
  once?: string
  carries?: ItemId
  /** A calm sentry (the mark's `calm`): it ignores the hero until struck (`ai.angry`). */
  calm?: boolean
  /** A tough foe (the mark's `tough`, `TOUGH`): its own hit points, poise until it is open, a bar over its head. */
  tough?: boolean
  /** The mark's `first`: seconds to its first prowl step when its room is entered. */
  first?: number
  /** The mark's `wakes`: not here until that flag is set (`foeGone`). */
  wakes?: string
  /**
   * What a brain keeps beside `ai`'s numbers and words (a take of the hero's steps, a list of masks): gone when the foe
   * is reset. A brain's own; nothing else reads it but that foe's painter.
   */
  mind?: Record<string, unknown>
  /** Spawn point, for respawning on room re-entry. */
  home: Vec
  dead: boolean
  /** Hit flash for the renderer (seconds left). */
  flash: number
  /** Day and night (`engine/day.ts`): the foe level (0–2) from which it is out; absent before the prism and for foes the clock leaves alone. */
  rank?: number
  /** Out of the world for this part of the day (it is also `dead`). */
  away?: boolean
  /** Walking in to its home from past the screen's edge, or out past it. */
  trek?: { x: number; y: number; out: boolean; stuck: number }
  /** Side maps: the speed a foe on foot is falling at (absent: it stands). */
  fall?: number
  /** Seconds left reeling from a blow: it does nothing and harms no one (small foes only). */
  stagger?: number
  /** Seconds the foe's mercy against the echo's blows still runs (the echo's blade has its own, `hitEnemy`). */
  echoInvuln?: number
  /** The reeling came from the blade's own chain (its quick hits): that does not make the finisher critical. */
  reelChain?: boolean
  /** Seconds since the last blow landed, and the way it was driven (unit vector): the renderer's squash and pop. */
  hitT?: number
  hitDx?: number
  hitDy?: number
  /** Seconds since it fell (set on the kill; the renderer's death pop). */
  deathT?: number
}

export interface Projectile {
  id: number
  kind: 'pellet' | 'laser' | 'spark' | 'shard' | 'spit' | 'gust'
  x: number
  y: number
  vx: number
  vy: number
  r: number
  t: number
  life: number
  /** Deflectable by the sword (pellets). */
  reflect?: boolean
  /** Reflected shots hurt enemies instead. */
  friendly?: boolean
}

export type DropKind = 'heart' | 'bit' | 'bit5' | 'bomb' | 'key'

export interface Drop {
  id: number
  kind: DropKind
  x: number
  y: number
  t: number
  /** Bounce height for the renderer (tiles). */
  z: number
  vz: number
  /** Disappears at this age unless permanent (keys). */
  life: number
  /** Side maps: the speed it is falling at. */
  fall?: number
}

export interface Bomb { id: number; x: number; y: number; t: number }
export interface Blast { id: number; x: number; y: number; t: number }

export interface Disc {
  x: number
  y: number
  vx: number
  vy: number
  t: number
  returning: boolean
  hit: string[]
  /** Drop ids being carried back. */
  carrying: number[]
}

export interface Thrown {
  id: number
  kind: 'pot' | 'rock'
  x: number
  y: number
  vx: number
  vy: number
  z: number
  dist: number
}

export interface MovingBlock {
  id: number; fx: number; fy: number; tx: number; ty: number; t: number
  /** Slide time (default PUSH_TIME); psi blocks slide further and longer. */
  dur?: number
  kind?: 'b' | 'B' | 'μ' | 'ν'
  /** Slid into a hole: gone when it arrives (it lands on the floor below). */
  falls?: boolean
}

export interface Npc {
  id: string
  look: NpcLook
  x: number
  y: number
  dir: Dir
  /** Optional pose suffix (`${look}_${pose}`) driven by living schedules such as the dusk practice duel. */
  pose?: string
  home: Vec
  wander: boolean
  t: number
  vx: number
  vy: number
}

/** Somebody seen on Side B (`engine/ghosts.ts`): a picture where they stood then. `pose`: which, for the painter (none: standing). */
export interface Ghost { id: string; look: NpcLook; x: number; y: number; dir: Dir; pose?: string; /** He himself, from a take. */ take?: TakeFrame }

/** What he does in a take (`engine/takes.ts`), as far as its picture needs to know: the three blows of the chain, and `use` for a throw and the hook too. */
export type TakePose = 'idle' | 'walk' | 'swing' | 'back' | 'lunge' | 'spin' | 'charge' | 'carry' | 'push' | 'use' | 'hurt' | 'get' | 'fall' | 'dead' | 'roll' | 'air'
/** One moment of a take: `p` how far he is through the pose (0 to 1), `t` seconds into the take, `pace` tiles/s, `show` how much of him is there (0 to 1: he comes and goes), `still` for a photograph, `holds` what he lifts in the pose `get`, `ahead` for what he has not done yet, `under` for what he did in another game. */
export interface TakeFrame { pose: TakePose; p: number; t: number; pace: number; show: number; still: boolean; holds?: string; ahead?: true; under?: true }
/** The tape that is running (`engine/takes.ts`): his last eleven seconds, and which of them is to be kept when. Never saved. */
export interface Recorder {
  /** A key each quarter second: where he was, and what he did until the next (`told`: a blow, a blink, which nothing that lasts may write over). */
  keys: Array<{ x: number; y: number; dir: Dir; pose: TakePose; told: boolean }>
  /** Seconds to the next key, and what he has done that waits for one. */
  t: number
  soon: Array<{ pose: TakePose; dir: Dir }>
  /** Where he was a step ago, what he did, and the blow he was at. */
  map: string
  cell: number
  x: number
  y: number
  act: HeroAct
  swing: Hero['swing']
  /** What he lifted last, and for how long its words have been up. */
  item?: ItemId
  lift: number
  /** `GameState.flagsVersion` as it was looked at last, the moments that have been, and those to be kept in `t` seconds. */
  flags: number
  had: string[]
  due: Array<{ id: string; t: number }>
  /** Whom of himself he sees now and for how long he has ('*': all of them), and the one he is not to see until he has been away. */
  shown: { id: string; t: number } | null
  wait: string | null
}

/**
 * The past in a fight's room, on a clock (`engine/ghosts.ts`): each track is one of them, where they are at each of its
 * times; between two they walk in a straight line. The reel is `loop` s long and starts over. It runs on both sides,
 * and is seen on Side B.
 */
export interface GhostKey { t: number; x: number; y: number; dir: Dir; pose?: string }
export interface GhostTrack { id: string; look: NpcLook; keys: GhostKey[] }
/**
 * The past of a place, wound by walking (`engine/ghosts.ts` `walkAt`): inside `at` on Side B the hero is the playback
 * head. His x between `from` and `to` is the tape's time, a second a tile: he walks and it plays, he walks back and it
 * winds back, he stands and it stands. Nothing of it is kept. A key with the pose 'off' is a hole in the tape. The strip
 * of tape on the floor is laid along `row` (a tile edge; `render/paper/zones/rooms/takeOne.ts`).
 */
export interface WalkReel { at: { x: number; y: number; w: number; h: number }; from: number; to: number; row: number; when?: Cond; tracks: GhostTrack[] }
export interface GhostReel { t: number; loop: number; tracks: GhostTrack[] }

/** An exit as the renderer sees it (tile centre). */
export interface ExitSpot {
  id: string
  x: number
  y: number
  to: ExitTarget
  look: ExitLook
  art?: string
  label?: string
  /** True for a door/stairs exit you walk onto, false for one you face and press A. */
  walk: boolean
}

export interface Pickup {
  id: string
  item: ItemId
  x: number
  y: number
  shop?: { price: number; once: boolean }
  appear?: Cond
  /** True while its appear condition is unmet (not drawn, not collectable). */
  hidden: boolean
  /** Appears where the foe it waits on fell (the item mark's `atFall`). */
  atFall?: boolean
  /** The item mark's own words. */
  lines?: string[]
}

export interface MapState {
  id: string
  w: number
  h: number
  /** Mutable tiles, row-major: tiles[y * w + x]. */
  tiles: TileChar[]
  /** Bumped whenever tiles change; the renderer rebuilds its cache. */
  version: number
  /** `GameState.view`, read through (`loadMap` makes it so): what `solidTile` asks about the view blocks. */
  readonly view: ViewSide
  enemies: Enemy[]
  projectiles: Projectile[]
  drops: Drop[]
  bombs: Bomb[]
  blasts: Blast[]
  thrown: Thrown[]
  moving: MovingBlock[]
  npcs: Npc[]
  pickups: Pickup[]
  exits: ExitSpot[]
  /** Plate ids currently held down. */
  plates: string[]
  /** Crystal blocks the hero stood on when they rose; solid once left. */
  pending: number[]
  /** Crystal state per camera room ('pink' raises P, 'cyan' raises C). */
  crystal: Record<number, 'pink' | 'cyan'>
  /** Seconds before a crystal switch answers again (one strike flips it once). */
  crystalCool?: number
  /** The shared state of a crystal group (MapDef.crystal); overrides `crystal`. */
  crystalAll?: 'pink' | 'cyan'
  /** Letters spelled so far on this map's letter stones, and the stones lit by them. */
  spell: string
  spellTiles: number[]
  /** The letter stone the hero stands on (a letter counts once per step onto it). */
  onGlyph: number
  /** MapDef.keyring, resolved. */
  ring: string
  /** A sign with a `set`, read and still at hand: its flag is set as the hero steps away. */
  read?: { x: number; y: number; flag: string } | null
  /** `GameState.flagsVersion` the map's stamps, tapes and people were last set out for (`engine/tapes.ts`). */
  laid?: number
  /** Which of `MapDef.tapes` are taut on the floor as it lies now. */
  taut?: boolean[]
  /** Subset of `MapDef.tapes` conditioned on `view` (Side-B "Then-Bridges"). */
  viewTapes?: readonly TapeDef[]
  /** Seconds of the day walked on `MapDef.dayRoad` this visit, either way. */
  roamed?: number
  /** Seconds the map's ending has been due (`FinaleDef.wait`). */
  due?: number
  /** Until this moment (`elapsed`) no trap gate comes down: somebody is coming in by one. */
  ajar?: number
  /** The past in the room, on a clock (`startReel`, `engine/ghosts.ts`). */
  reel?: GhostReel | null
  /** Seconds the hero's room has held no pot at all (pot stands, `engine/objects.ts`). */
  standT?: number
  /** `MapDef.terrain`: the height of every tile, the ground's level, the hero's standing level. */
  terrain?: TerrainState
  /** The physical puzzles' live state (`engine/puzzles/`), made on first use; absent on maps without them. */
  phys?: PhysState
  /** A map of kind 'side'. */
  side?: true
  /**
   * A side map: a blow has shoved the hero, and no stair takes him until he is clear of them, or (`'let'`: the blow is
   * over and the stick has been let go) until he pushes afresh (`stepGame`).
   */
  shoved?: true | 'let'
  /**
   * He has just come in by a door or a stair (`true`), with the stick still held the way that took him through (that
   * way). No stair takes him until it is let go or turned: else one that stands beside where he comes out would throw
   * him back at once, and the two pass him to and fro for as long as he holds it.
   */
  came?: true | { x: number; y: number }
}

/** What the physical puzzles keep per map while it is loaded (never saved: flags carry what lasts). */
export interface PhysState {
  /** The hero sliding over ice along (dx, dy); `at` where he was last step (a jump ends the slide). */
  slide: null | { dx: number; dy: number; at: Vec }
  /** The beams this step, from tile centre to tile centre (tiles); `end` 1: it stops at a solid's face. */
  beams: Array<{ x0: number; y0: number; x1: number; y1: number }>
  /** Receiver tiles a beam reaches now. */
  lit: number[]
  /** Boulders rolling (centre, way, the tile it set out from, its home tile for the save). */
  rolling: Array<{ id: number; x: number; y: number; dx: number; dy: number; from: number; home: number; t: number }>
  /** Weight on each plate / pan tile now. */
  weight: Record<number, number>
  /** Sluice groups' state as last applied (true: full). */
  full: Record<string, boolean>
  /** Sluice tiles that wait for the hero to step off before they flood. */
  pending: number[]
  /** Seconds before the mirror or valve hit last (its tile) answers another hit; any other answers at once (the take cuts as he does). */
  cool: number
  coolAt?: number
  /** Seconds each turned mirror on a spring has left (by its tile). */
  sprung?: Record<number, number>
}

export interface TerrainState { h: number[]; g: number; z: number }

export type HeroAct =
  | 'idle' | 'walk' | 'swing' | 'spin' | 'lift' | 'carry' | 'throw' | 'push'
  | 'use' | 'hurt' | 'get' | 'fall' | 'dead' | 'hook' | 'roll' | 'air'

/**
 * The echo (`engine/echo.ts`): the copy of the hero B leaves on the floor. One at a time, gone with the room; never
 * saved. `dir` is the way the hero faced when it was left; `cut` the blow it is making or made last.
 */
export interface Echo {
  x: number
  y: number
  dir: Dir
  cut: null | {
    /** The hero's move it copies (the swing, the spin, the air move): a new one is a new blow. */
    of: object
    /** The hero's list of what that blow has struck: a new list is a new lap of the same move (the tempest). */
    lap: string[]
    /** What the echo's blow has struck this lap. */
    hit: string[]
    /** The way the echo's blow goes (rad): at the nearest thing a blade can hit, else along its facing. */
    a: number
    /** Its picture: which blow, which hit of the chain, seconds in, and how long it is shown. */
    kind: EchoBlow
    n: 0 | 1 | 2
    t: number
    dur: number
  }
}
export type EchoBlow = 'swing' | 'spin' | 'chop' | 'comet' | 'tempest' | 'lance'

export interface Hero {
  x: number
  y: number
  dir: Dir
  vx: number
  vy: number
  hp: number // half-hearts
  maxHp: number
  act: HeroAct
  /** Seconds in the current act (animation clock). */
  actT: number
  walkT: number
  invuln: number
  knock: null | { vx: number; vy: number; t: number }
  /**
   * Where the hero is headed, exactly (radians; 0 east, π/2 south): the way the stick last pushed, or the foe a
   * touch player's blade turned to. `dir` is the nearest of the four ways and what everything else goes by;
   * this is what a swing sweeps across (`aimOf`), so a hero walking on the diagonal strikes along it.
   */
  aim?: number
  /**
   * `a`: the angle the sweep is centred on. `n`: the hit of the chain (0, 1, 2: `COMBO`); `side`: which way it
   * sweeps (1 the first way, -1 back).
   */
  swing: null | {
    t: number; dir: Dir; a?: number; hit: string[]; n: 0 | 1 | 2; side?: 1 | -1; landed?: boolean
    /** The sweep, where it is not the chain's own (`COMBO`): the narrow cut of a side map. */
    arc?: number
    /**
     * The HOP CUT (`engine/moves.ts`): tiles it springs back in before it cuts (its clock starts below 0 by the time
     * the spring takes), whether it was counted, and whether it is critical (a foe's blow passed under the hop).
     */
    spring?: number; sprung?: boolean; crit?: boolean
    /** Delayed Hit 3 Heavy Cleave (wider overhead slam + shock ring). */
    cleave?: true; ringDone?: true
    /** SLIP riposte: the counter-cut (near-instant golden thrust). */
    riposte?: true
  }
  spin: null | { t: number; hit: string[]; landed?: boolean; super?: true; lap?: number }
  /** Seconds the sword button has been held since the last swing (charge). */
  charge: number
  cooldown: number
  /** Seconds left of A's rest after a dialog (see TALK_REST). */
  talkRest: number
  carry: null | 'pot' | 'rock'
  push: number
  /** The drop he stands or walks at the lip of (`lipBy`, engine/map.ts): which way it lies, for how long he has, and where he came to it. */
  lip?: null | { dir: Dir; t: number; x: number; y: number }
  /** Seconds the stick has asked him over it (`LIP_HOLD`). */
  leant?: number
  /** Where a pit fall returns the hero. */
  safe: Vec
  /** Walking out of a door after spawning on a `Spot.out` entry: input is ignored until it ends at (x, y). */
  auto?: null | { dir: Dir; t: number; x: number; y: number; intro?: boolean }
  /** Seconds a press of A, the roll, or B still waits to be acted on (BUFFER_A / BUFFER_B). */
  bufA?: number
  bufRoll?: number
  bufB?: number
  /** The chain's last hit, and how long a press may still follow it (COMBO_WINDOW). */
  combo?: { n: 0 | 1 | 2; t: number }
  /** The dodge roll under way: seconds in, and its velocity (tiles/s, at the start). */
  roll?: null | { t: number; vx: number; vy: number }
  rollCool?: number
  /**
   * In the air (`engine/moves.ts`): seconds in, the kind, the way along the ground (tiles/s at the start), the angle
   * a blow goes along (`a`), what it has struck (`hit`), the height it began at (`z0`), for a comet launched from a
   * flip what it came out of, and whether A was pressed in it (`queued`: the strike comes on landing).
   */
  air?: null | { t: number; kind: AirKind; vx: number; vy: number; a: number; hit: string[]; z0: number; from?: AirKind; landed?: boolean; turn?: number; queued?: boolean; dodged?: boolean }
  /** After a back flip or a wall spring lands: a press of A this soon is still the comet. */
  cometT?: number
  /** After a hop lands: a press of A this soon is the HOP CUT; `hopDodged`: a foe's blow passed under the hop. */
  hopT?: number
  hopDodged?: boolean
  /** Seconds each art still rests before it is ready (absent: ready). Never saved. */
  artCool?: Partial<Record<ArtId, number>>
  /** Seconds before another SLIP can slow the world. */
  slipCool?: number
  /** A roll or flip already slipped a blow (one SLIP each). */
  slipped?: boolean
  /** The next blow is critical (a SLIP's gift), until it lands or the slow ends. */
  edge?: boolean
  /** On a side map: vertical speed, footing, ladder, the way back from a fall (`engine/side.ts`). */
  side?: SideHero
  /** Winding the spool on tile `idx` (`engine/tapes.ts`): seconds in, of `WIND_TIME`. The hero stands still; a blow ends it. */
  wind?: null | { t: number; idx: number }
}

export interface Inventory {
  sword: boolean
  bombBag: boolean
  bombs: number
  disc: boolean
  bits: number
  keys: number
  bigKey: boolean
  pieces: number // heart pieces towards the next container (0..3)
  selected: UseItem | null
  prism: boolean
  hook: boolean
  /** THE DICTAPHONE. */
  echo: boolean
  /** The Arc Blade (the sword, upgraded). */
  arc: boolean
  /** THE STOMP: owned, never in the B slot. */
  stomp: boolean
  /** Bomb bag holds 20 instead of 12. */
  bigBag: boolean
  /** Mossa's glowshrooms found (0..3). */
  shrooms: number
  /** Small keys per dungeon other than the Shrine (whose keys are `keys`), by MapDef.keyring. */
  keyrings: Record<string, number>
  /** The arts learned, in the order learned (`ArtId`; absent: none). */
  arts?: ArtId[]
  /** Each combo's count towards mastery (`MOVES`; absent: none yet). */
  moves?: Partial<Record<MoveId, number>>
  /**
   * What the cassette has on it about him, by moment (`engine/takes.ts`; absent: nothing). It lies here and not beside
   * `flags` because a build that does not know it keeps it for him (`kept`): a tab left open since yesterday may save.
   */
  takes?: Readonly<Record<string, string>>
  /** The same of the games before this one, handed on by NEW GAME (`handOn`): each is seen, fainter, until he has done that thing in this one. */
  under?: Readonly<Record<string, string>>
  /**
   * What the save's `inv` holds that this game has no use for: the parked places' treasures (docs/worlds/parked.md) and
   * any field a newer build wrote. Nothing reads it; `toSave` writes each back in its old place, as it came.
   */
  kept?: Readonly<Record<string, unknown>>
}

/** The grappling hook in flight. Positions in tiles. */
export interface Hook {
  x: number
  y: number
  dx: number
  dy: number
  /** Tiles travelled out. */
  dist: number
  phase: 'out' | 'back' | 'pull'
  /** Where a pull ends (the hero's centre). */
  to: Vec | null
  hit: string[]
  carrying: number[]
}

/** Luna, following the hero. */
export interface Follower {
  x: number
  y: number
  dir: Dir
  walkT: number
  /** The hero's recent positions, newest last. */
  trail: Vec[]
  /** Seconds left of her "moving something with her mind" pose. */
  psi: number
  /** Set once the hero has walked away from her fort; coming back to it then sits her down there. */
  armed?: boolean
}

/** The row that is over a head now (`engine/asides.ts`): whose it is, what they look like and where they stand, seconds into it and how long it stays. */
export interface Aside { id: string; line: string; who: 'luna' | 'ghost' | 'town'; look: string; x: number; y: number; t: number; stays: number }

/** What keeps the next row waiting (`engine/asides.ts`), all in seconds of play. */
export interface AsideClocks {
  /** Until it is looked again whether there is something to say. */
  next: number
  /** Since the last row; since Luna's last; since she last spoke in a box. */
  row: number
  hers: number
  told: number
  /** Since anything went on: a foe near, a blow, a box, a door, the name of a place. */
  calm: number
  /** Since a key was touched. */
  idle: number
  /** Where that was: a new map, room, area or side begins it again. */
  map: MapState | null
  zone: number
  area: string
  view: ViewSide
  /** The one whose place he is in, and since when. */
  of: string
  there: number
  /** Whose box is open ('': nobody's); null: none is. */
  box: string | null
  /** Seconds since he was set down again after a death, till it is said or too late. */
  fell: number | null
  /** Seconds since he came in from the street; null: he came some other way. */
  street: number | null
  /** What has been said in this visit and is not kept. */
  said: Record<string, true>
}

/** 'exit' is terminal like 'won': the screen stays dark and the shell navigates away. */
/** 'finale': the ending's pictures (`engine/finale.ts`); play goes on where it was. */
export type Mode = 'play' | 'scroll' | 'warp' | 'dialog' | 'get' | 'dying' | 'won' | 'exit' | 'finale'

export interface Dialog {
  lines: string[]
  /** Index of the line being shown. */
  line: number
  /** Characters revealed of that line. */
  chars: number
  /** Speaker look, for a portrait-free name tag. */
  who: string | null
  /** Shop purchase awaiting the last line, applied on close, like an answer's price in `bombs`; `exit` starts that exit's fade on close. */
  after: null | { panel?: { id: string; panel: PanelId }; give?: ItemId; set?: string[]; clear?: string[]; price?: number; bombs?: number; exit?: { id: string; to: ExitTarget }; startOver?: true }
  /** Exit dialogs: the answer picked on the last line, 0 = YES (go), 1 = NO (stay). */
  choice?: 0 | 1
  /** A talk's own two-way choice on the last line (the labels replace YES / NO; the pick opens its reply). */
  ask?: TalkAsk
  /** A direction was held last frame (the choice moves once per press). */
  held?: boolean
}

export interface GameState {
  /** Set down again after a death, or by a save continued: the foes hold still until the hero moves, strikes or rolls. */
  hush?: true
  mode: Mode
  map: MapState
  hero: Hero
  inv: Inventory
  /** Permanent progress. */
  flags: Record<string, true>
  /** Monster Book kill counts by BestiaryId (`bestiary.ts`). Sparse; persisted in SaveData. */
  kills?: Partial<Record<string, number>>
  /** Monotonic counter bumped whenever `flags` changes (`setFlag`/`clearFlag`). Never saved. */
  flagsVersion?: number
  /** Family session on auth.phareim.no right now (the shell tells the engine). Not progress: never saved. */
  session: boolean
  /**
   * Which view blocks are solid: the side of the view on screen. The shell says it, at the moment a turn is committed
   * (`setViewRule`, `engine/map.ts`); a game opens in the isometric view. Tests set it by hand. Never saved.
   */
  view: ViewSide
  /** Where death and Continue put you. */
  entry: { map: string; entry: string }
  /** Camera room (tiles) the camera is clamped to. */
  zone: Rect
  zoneIndex: number
  scroll: null | { from: Rect; to: Rect; t: number; dx: number; dy: number; index: number }
  /**
   * A door fade. With `exit` it leaves the game at full dark (mode 'exit')
   * instead of changing map; with `at` it lands on that spot (a drop through
   * a hole) instead of an entry.
   */
  warp: null | { t: number; to: string; entry: string; swapped: boolean; exit?: { id: string; to: ExitTarget }; at?: Vec; drop?: boolean; edge?: boolean; aborted?: string; /** The shell is not ready to show where it leads: it stands at full dark (`dungeonLoad.ts` `holdStep`). */ hold?: boolean }
  dialog: Dialog | null
  get: null | { item: ItemId; t: number; text: string[] }
  dying: null | { t: number }
  /**
   * The ending under way (mode 'finale'): the steps that hold, the one shown, seconds into it, and how far into it its
   * words were over. The words are `dialog`. In mode 'won' it stands at its last picture.
   */
  finale?: null | { set: string; steps: FinaleStep[]; at: number; t: number; said?: number }
  /** This player has seen the sun set before (the shell says): nothing in that ending holds them. Never saved. */
  again?: boolean
  /**
   * The wounds a hurt boss keeps while the hero steps out of its map and back (`enterMap`): hit points by enemy id. A death clears it (`respawn`); never saved.
   */
  wounds?: Record<string, number>
  /** Area banner (overworld regions, dungeon rooms). */
  area: string
  elapsed: number
  rng: number
  nextId: number
  /** Screen shake request (seconds). */
  shake: number
  demo: boolean
  disc: Disc | null
  hook: Hook | null
  /** The echo on the floor, if one is left (`engine/echo.ts`). Never saved. */
  echo: Echo | null
  /** The tape that is running (`engine/takes.ts`). Never saved. */
  rec?: Recorder
  luna: Follower | null
  /** One row over somebody's head (`engine/asides.ts`), and its clocks. Never saved. */
  aside?: Aside | null
  asides?: AsideClocks
  /**
   * Seconds into the day (`engine/day.ts`, 0 … 720), or null while the sun is
   * stuck on the horizon (before the Sun Prism).
   */
  daytime: number | null
  /**
   * The rockets over the NIGHT MARKET (`engine/newyear.ts`): seconds into them, all five or the one of every midnight
   * after, and how long nobody has touched anything. Never saved: a tab closed under them has them again.
   */
  newYear?: { t: number; full: boolean; still: number } | null
  /** The rockets' painter is here (the shell says, each frame); false, and none goes up. Never saved. */
  rockets?: boolean
  /**
   * Eleven seconds of cut-paper snow in Riddle Grove (`render/once.ts`), triggered once by spelling ONCE.
   * `onceReady` holds `t` at 0 while the lazy chunk loads so the solo opening flake is never missed. Never saved.
   */
  once?: { t: number } | null
  onceReady?: boolean
  /** It is the 31st of December or the 1st of January by the visitor's own clock (the shell says). Never saved. */
  eve?: boolean
  /**
   * What the screen shows (the shell says, each frame): the classic view's
   * size in tiles, and whether the picture is turned (the 16-bit view, which
   * shows a diamond of the ground). The woods' foes walk in from past it.
   * Never saved.
   */
  sight?: {
    x: number
    y: number
    turned?: boolean
  }
  /** Where the hero has been, per map (`engine/explore.ts`): what the map (M) shows. */
  explored?: Record<string, string>
  /** The hero's last place as explore.ts noted it (map and 2-tile square); nothing is looked at again until it changes. */
  exploreAt?: string
  exploreMap?: string
  exploreGx?: number
  exploreGy?: number
  /** SLIP: seconds left of the world running slow (the hero at full pace). Never saved. */
  slow?: number
}

// ---------------------------------------------------------------------------
// Input and events
// ---------------------------------------------------------------------------

export interface Input {
  /** Analog move, clamped to length ≤ 1. */
  move: Vec
  /** A (sword / talk / lift / throw): held and pressed this frame. */
  a: boolean
  aPress: boolean
  /** B (selected item). */
  bPress: boolean
  /** Next item (or previous when `cycleBack` is set). */
  cycle: boolean
  cycleBack?: boolean
  /** The dodge roll (L, C, the roll pad): pressed this frame. */
  rollPress?: boolean
  /** The jump of a side map (B on keys, the B pad on touch; up never jumps): pressed this frame, and held. */
  jumpPress?: boolean
  jumpHeld?: boolean
  /** Touch: a swing at rest turns to the nearest enemy first. */
  autoFace: boolean
  /** A tap this frame on the left (-1) or right (1) half of the screen; picks YES or NO. */
  tapSide?: -1 | 1
}

export const NO_INPUT: Input = { move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false }

export type GameEvent =
  /** A swing: its hit of the chain; `spring`: a HOP CUT springing back in from (x, y) along `a`, `d` tiles at most. */
  | { type: 'swing'; n: 0 | 1 | 2; spring?: { x: number; y: number; a: number; d: number }; cleave?: true; riposte?: true }
  | { type: 'spin'; super?: true }
  | { type: 'roll' }
  | { type: 'jump' } // side maps: off the ground
  /** The stomp's impact (`engine/stomp.ts`): on what it came down. */
  | { type: 'stomp'; x: number; y: number; on: 'foe' | 'spring' | 'crack' | 'ground' }
  | { type: 'charged'; super?: true }
  /** Heavy Cleave shockwave ring burst at (x, y). */
  | { type: 'cleaveRing'; x: number; y: number }
  /** Echo Resonance: hero and Echo struck the same foe in unison. */
  | { type: 'resonance'; x: number; y: number }
  /** `dx`, `dy`: the way the blow drove the foe (unit); `heavy`: the finisher or a spin; `crit`: a finisher on a reeling foe. */
  | { type: 'hit'; x: number; y: number; kind: EnemyKind; killed: boolean; dx?: number; dy?: number; heavy?: boolean; crit?: boolean }
  | { type: 'clank'; x: number; y: number }
  | { type: 'hurt'; x: number; y: number }
  | { type: 'shock'; x: number; y: number }
  | { type: 'died' }
  | { type: 'respawn' }
  | { type: 'kill'; x: number; y: number; kind: EnemyKind; first?: true }
  | { type: 'cut'; x: number; y: number; tile: TileChar }
  | { type: 'shatter'; x: number; y: number; kind: 'pot' | 'rock' }
  | { type: 'lift' }
  | { type: 'throw' }
  | { type: 'drop'; kind: DropKind }
  | { type: 'collect'; kind: DropKind }
  | { type: 'chest'; x: number; y: number }
  | { type: 'itemGet'; item: ItemId }
  | { type: 'secret' }
  /** A spool: the pencil is in and turning, then wound (`taut`), or run out again (`taut` false). */
  | { type: 'wind'; x: number; y: number }
  | { type: 'wound'; x: number; y: number; flag: string; taut: boolean }
  /** A length of tape has gone taut or slack, at its middle. */
  | { type: 'tape'; x: number; y: number; taut: boolean }
  /** A deck was used: read on Side A, played on Side B (`first`: for the first time). */
  | { type: 'deck'; id: string; side: ViewSide; first?: true }
  /** The ending: a picture of it comes up; `picture` null when it is over. */
  | { type: 'sound'; name: PaperSound }
  | { type: 'finale'; picture: string | null }
  /** The rockets over the NIGHT MARKET (`engine/newyear.ts`): it begins, one leaves the line, opens (or says *fut*), it is over. */
  | { type: 'newYear'; what: 'start' | 'up' | 'open' | 'fut' | 'over'; full: boolean }
  /** Eleven seconds of cut-paper snow in Riddle Grove (`render/once.ts`). */
  | { type: 'once' }
  | { type: 'unlock'; x: number; y: number }
  /** A gate opened; with `shut`, a trap gate came down. */
  | { type: 'gate'; x: number; y: number; shut?: boolean }
  | { type: 'plate'; x: number; y: number }
  | { type: 'crystal'; state: 'pink' | 'cyan' }
  | { type: 'push'; x: number; y: number }
  | { type: 'bombPlace' }
  | { type: 'boom'; x: number; y: number }
  | { type: 'disc' }
  | { type: 'discHit'; x: number; y: number }
  | { type: 'fall' }
  | { type: 'shoot'; x: number; y: number; kind: Projectile['kind'] }
  | { type: 'reflect'; x: number; y: number }
  | { type: 'enter'; map: string; area: string; track: TrackId }
  | { type: 'area'; name: string; track: TrackId }
  | { type: 'scroll' }
  | { type: 'warp' }
  | { type: 'talk' }
  | { type: 'text' } // a character was typed (throttled by the shell)
  /** Somebody says a row in passing. */
  | { type: 'aside'; who: Aside['who'] }
  | { type: 'choose' } // the YES/NO cursor moved
  | { type: 'back' } // an exit's lines were closed without leaving
  | { type: 'buy'; ok: boolean }
  | { type: 'bossPhase'; phase: number }
  | { type: 'bossDown'; kind: EnemyKind }
  | { type: 'bossLies'; kind: EnemyKind } // one that falls for a while (`FALL`) is down, and the room moves again
  | { type: 'won'; elapsed: number }
  | { type: 'exit'; id: string; to: ExitTarget }
  | { type: 'startOver' } // the NEW GAME machine's lines closed: the shell asks yes or no
  | { type: 'panel'; id: string; panel: PanelId } // the login console was used: the shell opens its panel
  | { type: 'hitStop'; ms: number }
  | { type: 'cycle'; item: UseItem | null }
  | { type: 'error' } // a buzz: no bombs, no key, can't afford
  | { type: 'hook' }
  | { type: 'hookHit'; x: number; y: number }
  | { type: 'pull' }
  | { type: 'psi'; x: number; y: number }
  /** An echo left on the floor, and the echo cutting with the hero. */
  | { type: 'echo'; x: number; y: number }
  | { type: 'echoCut'; x: number; y: number }
  /** A room's pot stands got their pots back. */
  | { type: 'restock'; x: number; y: number }
  | { type: 'glyph'; x: number; y: number; ok: boolean }
  | { type: 'lever'; x: number; y: number }
  | { type: 'land' }
  | { type: 'gust'; x: number; y: number }
  | { type: 'join' }
  | { type: 'wait' } // Luna sat down at her fort
  | { type: 'bark'; x: number; y: number }
  // The acrobatics and the arts (`engine/moves.ts`)
  | { type: 'air'; kind: AirKind }
  /** Down again: where, and whether the landing struck (the flip's chop). */
  | { type: 'touchdown'; kind: AirKind; x: number; y: number; heavy: boolean; a: number }
  /** A combo landed: its count towards mastery now, `first` the very first, `mastered` the one that masters it. */
  | { type: 'move'; id: MoveId; n: number; first: boolean; mastered: boolean }
  /** A blow passed through a dodge: the world slows. */
  | { type: 'slip'; x: number; y: number }

// ---------------------------------------------------------------------------
// Save (localStorage.zeldaSave, mirrored to the player's profile)
// ---------------------------------------------------------------------------

export interface SaveData {
  /** Absent on saves from the original 104-column coast. */
  coastWidth?: number
  v: typeof SAVE_VERSION
  map: string
  entry: string
  hp: number
  maxHp: number
  inv: Inventory
  flags: string[]
  rng: number
  elapsed: number
  /** Wall-clock ms of the write, set by the shell; newest wins against the profile copy. */
  savedAt?: number
  /** Seconds into the day, once the prism is home (`GameState.daytime`). */
  day?: number
  /** Where the hero has been, per map (`engine/explore.ts`). */
  explored?: Record<string, string>
  /** Monster Book kill counts (`bestiary.ts`): non-zero entries only, 1..999. */
  kills?: Partial<Record<string, number>>
}
