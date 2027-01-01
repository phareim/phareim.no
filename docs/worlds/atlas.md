# The atlas: Neon Shrine's outdoor maps on one grid

Tile coordinates, x east, y south. The overworld's top-left is (0, 0). A map's place is its top-left on the grid;
local = global − origin (`themes/zelda/world/atlas.ts`).

```
        x -84          -49        0             47         104
 y -72                  ┌────────────────────────┐
                        │      THE PAPERWOOD     │
  -12   ┌───────────────┴─────────┐ (woods)      │
        │                         │              │
    0   │       WILDWOOD          ├──────────────┴─────────┐
        │                         │   OVERWORLD            │
        │                         │   (town and coast)     │
   40   └─────────────────────────┤                        │
   48        (sea south)          └────────────────────────┘
```

| Map id | Banner | Origin | Size | Look | Track |
|---|---|---|---|---|---|
| `overworld` | THE NEON COAST | (0, 0) | 104×48 | coast | overworld |
| `eastwood` | THE EASTWOOD | (104, 0) | 64×48 | wild | forest |
| `wildwood` | THE WILDWOOD | (−84, −12) | 84×52 | wild | forest |
| `paperwood` | THE PAPERWOOD | (−49, −72) | 96×60 | paper | paperwood |

The Paperwood comes with the far maps' chunk (`world/dungeons.ts`), so its size stands in `ATLAS` too (`far`): the MAP page
lays it in fog before the map is there. Nobody may walk onto such a land over an edge, only through a warp, whose dark
hides the wait; `tests/zelda-dungeon-chunk.test.mjs` holds its rim closed.

The overworld's and the Wildwood's rows never change size: blown boulders, doors and explored tiles are saved by tile
index. The Paperwood's last row lies at y −13, right above the Wildwood; between it and the coast's first row are
twelve rows of woods nobody walks, so Whisper Woods' road goes a little further than it looks.

## Ways between maps

The Eastwood extends the diagram to the right (x 104–167). Walk east through Hollow Graves (rows 12–13)
or along Mirror Lake (30–31). Both roads work in both directions. The six pairs of lanterns mark 5×3
stall plots on the quiet loop (centres in `world/eastwood.ts`). Three bridges lead to the hunting grounds.

The town and the Wildwood meet at a warp on the coast road, as they always have. The Paperwood has two gates
(`world/gates.ts`; warps, ids never change: saves continue at `gate-<id>` on either side):

| Gate | Old side (map, tile) | Grid column | Paperwood's rim (local) | What holds it |
|---|---|---|---|---|
| `fell` | overworld (45, 0), Whisper Woods | 45 | (94, 59) | the blade, and a cracked boulder |
| `quarry` | wildwood (39, 0), the Riddle Grove | −45 | (4, 59) | the blade |

So the woods make a ring: town → Whisper Woods → the Paperwood → the Riddle Grove → the Wildwood → town.

The pier's end is only a pier's end: THE FERRYMAN stands there, and the sea past the cape is blank tape. Four more ways
out (the Night Market's, the Hollow Graves', the lake road's and the Deep Woods') led to lands that are parked; the
ground over them is healed, and their entries still stand for old saves.

## Below

Off the grid, all in the same chunk as the wood: THE BINDERY (`bindery`, one room), THE SPINE (`spine`, a side map, down
from the Heads) and THE UNDERSTORY (`understory`, twelve rooms), which the Spine and the hole in the wood's north-west
corner lead into. [`paperwood.md`](paperwood.md) is the design. All three are finished: their rooms, three bosses and
the ending. `tests/zelda-paperwood.test.mjs` and `tests/zelda-understory.test.mjs` play them through.
