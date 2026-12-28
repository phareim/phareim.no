# Beyond the coast: how Neon Shrine's world is built

The world is the town and its coast, the Wildwood west of it, and THE PAPERWOOD north of both: one ring of woods and
shore on one grid. Where they lie: [`atlas.md`](atlas.md). What the Paperwood is and tells:
[`paperwood.md`](paperwood.md). Seven more lands, the Underglow and eight dungeons were here until 2026-12-22 and wait
on a branch: [`parked.md`](parked.md). This file is the rules every place follows.

## One grid

Every outdoor map has a place on one grid of tiles (`themes/zelda/world/atlas.ts`, `World.atlas`): x east, y south,
the overworld's top-left at (0, 0).

- **Gates.** The two ways into the Paperwood are warps (`world/gates.ts`): each is a short road between two lamp posts
  with a warden who stands aside only for THE B-SIDE, and its two ends lie in one line on the grid. Both ends name the
  entry `gate-<id>`; ids never change, since saves continue there.
- **Seams.** Walking off an edge where the ground is open carries the hero into the map that holds the next tile of the
  grid, at the same place along the edge (`edgeOut` in `engine/game.ts`, `atlasAt`). No two maps of today meet in one;
  the validator still holds any that do: no two maps overlap, and an open rim tile always meets open ground beyond it
  (`world/validate.ts`, `atlasProblems`).
- **Past the edge.** The painters draw past an outdoor map's edge whatever map of the grid lies there
  (`render/beyond.ts`, `atlasBeyond`). Where no map lies, the old guess goes on (sea stays sea, rock stays rock, else
  woods).
- **The MAP page** draws the whole world's chart under or beside the map of where the hero is (`render/mapPage.ts`):
  every map of the grid where it lies, in fog until walked into (flag `seen:<id>`; the coast and the Wildwood are known
  from the start). A new map needs its short name in `WORLD_SHORT` (`render/worldMap.ts`).

## A place out there

An ordinary `MapDef` in `themes/zelda/world/<id>.ts`. The coast and the Wildwood are registered in `world/core.ts` and travel with
`/`, so they are kept small (`tests/zelda-world.test.mjs` holds the size); the Paperwood, what lies under it, and every
dungeon, go in `world/dungeons.ts` and come as a chunk of their own, with their pictures (`docs/games/neon-shrine.md`, "The world in
two parts").

- `away: true`: past the coast. A reload of the tab out there continues there (the per-tab flag `zelda.out`, `awayMap`,
  `loadSpot`); arriving in an area with first-visit words opens them.
- `look` (`MapLook`, `types.ts`): the paper it is made of. Its ground, walls, water, hills and lamp light are one file in
  `render/looks/` (which may also paint its tiles itself, `paint`, and leave its walls to the map's own zone, `zone`:
  the Understory does both), its woods a row of `LOOKS` in `render/paper/forestInk.ts`, its chart a row of `CHART_INKS` in
  `render/worldMap.ts`.
- Areas: named ones, each with a continue point; one of them may carry an `intro` (first-visit words, shown once by its
  flag). `camp` is the map's heart: a save out there that lost its spot continues there.
- Every foe is the real-time kind, none near an entry.
- Chest ids are `<map>.<name>`, and no id is ever used twice in the world, the parked places included.
- The hand-made maps' rows never change size or shift: blown boulders, doors and explored tiles are saved by tile index.

## Tape, decks, and the people of Side B

The Paperwood's own rules, for any map (`types.ts` has each field; `world/validate.ts` refuses what does not add up):

- **A spool** is a mark `{ t: 'spool', flag, toggle? }`, solid. A with the pencil (`item:pencil`) turns it for `WIND_TIME`
  and sets its flag; with `toggle` it runs out again. **Tape** is `MapDef.tapes: [{ flag, at, invert? }]` over pits (`O`):
  ground while taut (the flag set; with `invert`, unset), pit while slack, which is a fall for whoever stands on it. It is
  derived from the flag and never saved. A gap one tile wide holds back every move the hero has
  (`tests/zelda-paperwood.test.mjs` tries them all on every tape of the world), but the hook crosses anything with a post
  behind it, so hang none there. (`engine/tapes.ts`)
- **A deck** is a mark `{ t: 'deck', id, a, b, cast?, when?, set? }`, solid. A on Side A says `a`; on Side B `cast` stands
  round it and A plays `b`, then sets `deck.<id>`, which puts a cassette on the MAP page. **A ghost** with no deck is an npc
  mark with `ghost: true`. Ghosts are seen on Side B only, are never solid, and nothing about them is saved.
  (`engine/ghosts.ts`) The hero's own are another matter (`engine/takes.ts`; `docs/games/neon-shrine.md`, "The takes"):
  `MapDef.ahead` lets him be seen going before himself along a way, and `MapDef.takes` plays all he has on one floor.
- `Decal.when` shows floor lettering while a condition holds; an item's `lines` are said in place of its default ones;
  `MapDef.stamps` lays tiles for good once a flag is set, the moment a talk's `set` sets it.
- **An ending** is `MapDef.finale`: pictures with lines, played over the world once `when` holds in its room
  (`engine/finale.ts`; the pictures: `render/finale.ts` and `finaleSun.ts`, on a grid of their own, `screenGrid`: they do not grow with a phone's letters).
  There are two: the wood's (`world/understory.ts`) and the coast's (`world/shrine.ts`), whose `set` is `won`: its last picture stays
  up under the panel. A step may stand before its line comes (`wait`), stand on after the last one (`rest`), have no line at all
  (`hold`), and not be hurried before `least`. Who has seen the coast's to its end in this browser (`GameState.again`,
  kept as `zeldaSunset`; a best time does not count) passes its pictures with A, and a whole one with B. The hero in both
  wears what the player goes about in (`clothes` in `render/finaleHero.ts` reads it off the sprite).
- **A foe of the far maps** is a `FoeBrain` in `engine/foes/` and a `FoePic` in `render/foes/`, both added as the chunk
  loads (`dungeonChunk.ts`); its numbers are in `engine/spawn.ts`, its page in `bestiary.ts`. A boss may stop for a few
  lines (`beat`, `engine/beats.ts`) and let the room's past go round on a clock (`startReel`; where its
  people are now: `reelAt`); the map's ending stops it (`stopReel`). A `FoePic` may
  paint the floor under everything (`floor`), bring others who stand in the room by their own depth (`more`) and fall its own way (`fall`). A
  large one is cut from polygons, a sheet a pose (`render/foes/cutout.ts`), not typed as rows.
- A room's `stair` names an entry: whoever comes in by walking up and falls there wakes at it. For a boss's door.
- A room's `hush` is a flag: near silence until it is set. `TrackDef.parts` and `music.ts` say which of a track's four
  voices are heard, and what is far off behind them (`SectionDef.far`).
- A map may be charted in materials of its own (`ChartArt`, added with the chunk: `addChartArt` in `render/pics.ts`), over its look's inks.
- `World.lunaStays` names maps Luna does not follow into, and what she says at the way down.
- `World.asides` (`world/asides.ts`): a row in passing over Luna's head, a ghost's or somebody's of the town, once (`docs/games/neon-shrine.md`, "In passing").

## How the lands speak

- Capitals, whole sentences, at most three rows at 180 px (an upright phone's box is a little narrower and grows a row), the speaker's name first, the pixel
  font's letters, one name per place (its banner). Never how a thing is solved.
- At most one intro a map, and only where the map confirms it.
- A sign that names its place says something about it; none is only a heading for the banner. A person says one thing.
- Bearings live on junction signs, and are true on the grid.
- A sign may carry a second text (`alt: { when, lines }`), read instead of `lines` while its condition holds.

## Old saves

A save names a map and an entry. An entry a save may name is never removed: the three gates that are healed over on the
coast, the Deep Woods' and the ferry's still stand as entries on open ground. A save made on a map the world no longer
has continues at the kept place its road left from (`rescueGone` in `world/atlas.ts`, called by `rescueSave` through
`World.rescue`): the parked places, and the generated frontier's regions (`fr:<x>,<y>…`, gone since 2026-11-25).

Items, hearts and flags are kept whatever the world holds. What `inv` holds for the parked places, and any field the
game does not know, rides along in one bag, `Inventory.kept`, and is written back where it was; the chart of a parked
map stays too (`World.parked`). Only the frontier's own tiles, dig & build's materials and tonics are dropped.
[`parked.md`](parked.md) lists what that is.

## Checks and tools

- `tests/zelda-world.test.mjs`: the real world's validator, the grid, every gate walked through and back, calm at both
  ends, locked the way it says and a save at it continuing there; nobody out there without a blade; every map reached
  from the start; foes kept off the ways in; every line in the pixel font and three rows of the narrowest box; the world
  small on `/`, with no dungeon in it, and the dungeons' chunk small too. A dungeon's door held until its chunk has
  come, and a chunk that fails: `tests/zelda-dungeon-chunk.test.mjs`. Old saves: `tests/zelda-old-saves.test.mjs`.
  Every chest, key, locked door and gate reachable in some order: `tests/zelda-reach.test.mjs`.
- The Paperwood walked from either gate to the ending, its tapes, its decks, its saves: `tests/zelda-paperwood.test.mjs`.
  What the old places say of it, and that no order of things loses an old gift: `tests/zelda-old-places.test.mjs`. A person
  with something to give who gets a new line gets a row there.
- `node scripts/world-lab/map-png.mjs <out.png> <map>|atlas`: a whole map, or the whole grid, as a picture
  (`scripts/world-lab/README.md`), and the game's own picture of any spot, desktop and phone.
