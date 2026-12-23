# Neon Shrine: physical puzzles

Ice, light beams, weights, rolling stones and sluices, plus a little more physical combat. Every rule is switched
on by the map: by its puzzle tiles, or (combat only) by `MapDef.physics` (water drowns the foes
knocked into it). A map with none plays exactly as before (a test checks every older map is off). Code: `engine/puzzles/` (rules, kits), `world/puzzles.ts` (the tiles as
data), `render/puzzleTiles.ts` (painter, beams).
Tests: `tests/zelda-puzzles.test.mjs`, on fixture maps of its own. In use: the Understory (`world/understory.ts`:
plates, two mirrors and a beam, two moats on one wheel; `docs/worlds/paperwood.md`). No map uses the kits or the rest.

**Tiles** (Greek letters; behaviour also in `world/tiles.ts`):

| Tile | What | Rule |
|---|---|---|
| `α` | ice | The hero, pushed blocks and mirrors, thrown pots slide until something stops them or they reach ground that is not ice. The stick does not steer a slide. |
| `β` | beam emitter | Mark `{ t: 'emitter', dir, when? }` (unmarked: down, always). Shines while `when` holds. |
| `μ` `ν` | mirror (`/`, `\`) | Turns a beam a quarter. A blade, the disc or A turns it (`μ`⇄`ν`; a third of a second between turns, for each mirror by itself, so a hero and his take turn two at once); it pushes like a block and slides on ice. Nothing pushed (block or mirror) comes to rest on an entry's tile, a stair or a tile that would shut an entry off from a stair, an exit or another entry (`badRest`); a slide stops one tile short. A mark `{ t: 'sprung', hold, until }` on one puts it on a spring: `hold` seconds after it is turned it goes back, until the condition `until` holds (THE ARMOURY). A room marked `homeBlocks` puts its mirrors home on every entry, solved or not. |
| `π` | prism | Splits a beam into the two ways across it. |
| `ρ` | receiver | Mark `{ t: 'receiver', flag }` (unmarked: `beam:<map>:<tile>`). Lit once, the flag is set for good, by an emitter's beam. |
| `θ` `η` | light / heavy plate (the light one is drawn as a PLAY key, magenta up, cyan down) | Mark `{ t: 'plate', id }` (unmarked: `w:<tile>`). Held by weight ≥ 1 / ≥ 2: block or mirror 2, boulder 3, pot or rock tile 1, hero 1 (2 carrying a pot or rock), the echo 1 (`docs/games/neon-shrine.md`, "The Echo"; it holds a plain plate `_` too), foe 1 (big 3), Luna 1. Read by `{ plates: [id] }` like the old plates. |
| `σ` | scale pan | Pans sharing a plate id are one scale: down only while all carry equal weight > 0. |
| `κ` | boulder | Mark `{ t: 'boulder', dir, flag? }`: rolls along `dir` once `flag` is set (a lever); a bomb beside a boulder kicks it away, unless its lever still holds it. Crushes foes (4, a `'boulder'` blow), hits the hero (2, thrown aside), bursts cracked walls (`%`, `R`) and rolls on, fills a pit for good, rests at anything solid. |
| `ω` `ψ` | sluice water / drained floor | Mark `{ t: 'sluice', flag, invert? }` on every tile of a basin: full while `flag` is unset (set, with `invert`). Flooding waits for the hero to step out and drowns walking foes. A mark with `float: '<plate id>'` makes its tile a **float plate** while it is full: a light plate that only what floats there can hold, with a ring on the water that lights while it is held. |
| `ô` | hollow pot | Lifts and throws like a pot, weighs nothing, slows no one, and shatters if carried onto `θ`, `η` or `σ`. Paler than a pot and cracked, on the floor and in the hands. |
| `ξ` | valve | Mark `{ t: 'valve', flag }`: a hit or A sets or clears the flag (two valves on one flag, two basins with opposite `invert`: one drains as the other fills). |

**The view blocks** are a kit piece beside these, and not puzzle tiles (they switch no other rule on):

| Tile | What | Rule |
|---|---|---|
| `□` | square block | Solid on Side A; on Side B an outline on the floor, walked over. |
| `◇` | diamond block | Solid on Side B; on Side A an outline on the floor. |

An up block is a wall to the hero, shots, the disc, the hook, beams and sight; foes, people and pushed things
(blocks, mirrors, boulders, psi blocks, bombs) stand on neither kind on either side. A turn that would raise one
under the hero is refused. Authoring: put every entry and landing on a tile that is neither
kind, leave two tiles of free ground wherever the player is meant to turn (the hero is 0.68 tiles wide), keep
them out of rooms with a boss that places itself, and let `validateWorld` check the routes. The full rule:
`docs/games/neon-shrine.md`, "The view as a rule". `Cond { view }` opens a gate or raises a chest on one side.
The kit solver (`solveKit`) does not know them.

Beams pass over water, fences and counters, stop at anything else solid (a block pushed in their way too) and
burn the foes they cross. Bombs shove blocks and mirrors beside them (on ice they slide). On a physical map a foe
knocked into a pit or water is gone, onto spikes hurt.

**State and saves.** Live state is `MapState.phys` (never saved). What lasts is flags: receivers' and valves' own,
`boulder:<map>:<home>:<rest>` (rest -1: it filled a pit), `fill:<map>:<tile>`, and bombs' `bomb:` flags for walls a
boulder broke; `loadPuzzleTiles` (called by `loadMap`) applies them, reading each by its map's prefix
(`puzzleFlag`: a map id may hold colons itself). Entering a dungeon room brings the floors back
under moved blocks and, unless a gate of the room is open, its mirrors and the boulders that came to rest home
(their flag cleared: a thrown lever lets them roll again; one that filled a pit stays gone).

**Hooks in shared files** (each a line or a branch): `hero.ts` (slide, push, blade hits, A on a mirror or valve,
psi blocks over ice), `objects.ts` (step, plates, bombs, disc, pots), `enemies.ts` (knock-back), `game.ts`
(room reset), `map.ts` (load, default mark tiles), `validate.ts` (pits on a boulder's road count as floor, and pits one tile wide in a room with a crate),
`render/tiles.ts`, `renderer.ts` (beams with the shots, rolling boulders queued).

**Looks.** Beams are neon cyan lines with a white core, `BEAM_Z` (7 classic px) over the floor, drawn on the shots'
layer, and they light the floor they cross.

**For the generator** (`engine/puzzles/kits.ts`, exported from `engine/index.ts`). `puzzleKits`: small grids with
marks, an entry on their edge and a `solved` Cond (ice-cross, ice-block, beam-mirrors, beam-prism, scale,
boulder-wall, sluice, ice-mirror). `stampKit(def, kit, x, y, prefix)` writes one into a MapDef (free marker
chars, flags and plate ids prefixed) and returns the Cond in the map's terms, for a gate's `open` or a chest's
`appear`. `solveKit(kit)` / `solveGrid({ rows, marks }, start, goal)` is the validator: a breadth-first search over
hero tile + grid + flags with the engine's rules at tile resolution (walk, slide, push, hit what is beside you,
beams, weights; pots and foes left out). Past a kit's edge is wall. A kit set into a land keeps the kit's `.` floor, not the land's ground: nothing is
pushed or rolled over sand (`-`).
