# World lab: looking at Neon Shrine's maps while drawing them

The world is hand-made maps on one grid (`docs/worlds/atlas.md`, `themes/zelda/world/atlas.ts`).

`map-png.mjs` draws a whole map as a flat-colour picture: tiles, people (pink), chests (gold), signs (white), ways in
and out (cyan), foes (red), landmark footprints (yellow), area names. `node scripts/world-lab/map-png.mjs <out.png>
<map> [px a tile]`; `atlas` instead of a map id draws every map of the grid in its place.

A place in the game: the lab's `life` scene puts the hero anywhere,
`LIFE=<map>,<x>,<y> TAG=<name> node scripts/zelda-lab/shot.mjs <dir> life` (`DAY=noon` or `DAY=night`, `VIEW=b` for
Side B; it writes a desktop and a phone picture). `tests/zelda-world.test.mjs` checks the grid, the seams, the gates,
reaching every map, the dialogue's font and box and chest ids.
