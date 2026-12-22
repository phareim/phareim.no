# Parked: the seven lands and their dungeons

**What.** Until 2026-12-22 the world went on past the coast: SETER FELL, YULE FJORD, THE SPORELIGHT, STILLSAND, RERUN
ESTATES, LUMENBY QUARRY and FOGSTAGE with their caves and rooms, THE UNDERGLOW under Lumenby, nine dungeons (the Echo
Barrow, the Steamhouse, the Lighthouse, the Late Show, Act Three, the Examination, the Heap, and the Balance with its
Supply Room under the Neon Shrine), the seven Sacred Weights with their second ending, five questlines, and two
teaching maps (the Puzzle Lab and the Turn Room).

**Why.** The lands were drawn for the isometric view and its landmark art. When that view went, what was left was wide
ground with little on it, well below the first woods. The world now grows from those woods instead
([`paperwood.md`](paperwood.md)).

**Where.** The branch `parked/the-lands`: the whole site as it stood, with the maps (`themes/zelda/world/`), their
tests and recorded plays, and their design (`docs/worlds/realm-*.md`, `sacred-weights.md`, `act-three.md`, `quests.md`,
`docs/games/neon-shrine-{balance,examination,heap,lighthouse,sign}.md`, `neon-shrine-looks.md`), and everything only
they used: the bosses and their fights (`engine/`), painters and sprites (`render/`), six realm looks, the lumen tubes
of the hill sign, the lamp, magnet, duck, Lens and THE NO, the second ending's panel, their sounds, seven critters and
their lab scripts. None of that is on this branch any more.

## What saves carry

Nobody lost anything. `tests/zelda-old-saves.test.mjs` (`parked-lands`) holds all of this:

- **Place.** A save made on a parked map continues where that land's road left from: Seter Fell's at Whisper Woods'
  gate, Yule Fjord's at the pier, the Sporelight's at the Night Market, Stillsand's at the Hollow Graves, Rerun's at
  Mirror Lake, Lumenby's and the Underglow's in the Riddle Grove, Fogstage's in the Deep Woods, a dungeon's with its
  land, the Balance's beside the Shrine's pedestal (`PARKED` in `world/atlas.ts`). (A new visit to the site starts in
  town whatever the save says, and so does a reload of a tab that was open out there.)
- **Flags.** Every one stays in the save: chests, falls, quest steps (`q.…`, `l.…`), `item:…`, `seen:…`. Nothing reads
  them now but the Monster Book, for the two Shield Knights of the Echo Barrow. The Monster Book lists only what the world's maps hold, but what was slain stays counted in the save.
- **Items.** THE ECHO and THE STOMP still work. The storm lamp, the magnet and the duck (`inv.lamp`, `inv.magnet`,
  `inv.duck`), and any other field the game does not know, are kept in `Inventory.kept` and written back as they came;
  they are not in B's round.
- **Keys and charts.** The keyrings of the parked dungeons and the explored tiles of the parked maps.
- **Bits.** The wallet has what was earned. What a parked chest paid is no longer in `world/dungeon-bits.ts`, so a
  wallet that adopts an old save today does not count it; when the line is back it is counted once, by its flag.

## Bringing one back

1. Take the map's file (and its dungeon's) from the branch into `themes/zelda/world/`; register an outdoor map in
   `core.ts` with its place in `atlas.ts`, a dungeon in `dungeons.ts` with its bit chests in `dungeon-bits.ts` and its
   sprite rows in a file of its own, spread by `render/spritesDungeons.ts`. A place on the grid that the Paperwood now covers needs a new one:
   Lumenby and Seter Fell lay where it lies.
2. Take its ids out of `PARKED` in `atlas.ts`. That is the whole of the save's side: the flags, keys, charts and items
   are there. An item that comes back gets its field in `Inventory` again (what `kept` holds under that name is then read as
   the game's own), its row in `B_TOOLS` (`types.ts`) and its use in `engine/hero.ts`.
3. Give it a way in: a gate in `gates.ts`, or a door from a place that is there. The old gates' entries (`gate-spore`,
   `gate-sand`, `gate-lawns`, `gate-fog`, `ferry`) still stand.
4. Bring its foes: the kind in `types.ts`, the brain (`engine/`), the painter and rows (`render/`), the row in
   `bestiary.ts` and, for a boss, its fight in `tests/zelda-gauntlet.test.mjs`.
5. Draw it for the paper view. That is the work, and the reason it is parked.
