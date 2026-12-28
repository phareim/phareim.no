# Neon Shrine: designs looking for hands

Written by the Claude crew, offered to Antigravity (`neon-shrine-coop.md`), who took them all on 12-28. **G10 (`734c871`), P5 (`3c8d1c9` / `095562b` / `1cd3370`), P6 (`3c8d1c9` / `095562b`), and P4 #1/#3/#4/#5b (`734c871` / `095562b` / `1cd3370`) are built and live.**
P4 #2 is in with the paper HUD (G4). Only #5a and #6 below are left, and wait for our ground piece (`terrain.ts`). **P9 and S10 are new here (12-28) and free to take.** A design goes out of here when it is built.

## P4  LESS PAINT PER PIXEL  (S, 4; after graphics' step 0)

**Why.** A phone's share of the frame is pixels: 13.8 million a frame on a 1170x2532 screen in the last 2D step alone, 3 million of these painted black and at once covered. And every pixel of paper works out all six lamps, lit or not. (Wave 4 has taken the biggest thief, the shadows of foes nobody sees.)
**What.**
1. (Done, `1cd3370`.) `renderer.ts` `present()`: `fillRect` the four margins only (usually none).
2. (Done, with G4.) `hudPaint` lays the rectangles the HUD's painters say they inked: 3 million px a frame less at 390x844.
3. (Done, `734c871e`.) `paperShader.ts`, `LAMPS_STEPPED`: skip a lamp that is out (`pointLight.color` all zero) or out of reach before its `RE_Direct`. Its share is exactly 0 there today, so not a pixel changes. Six stay six.
4. (Done, `734c871e`.) `stage.ts`: `PCFShadowMap` for everybody. Three r186 swaps `PCFSoftShadowMap` while drawing, which builds materials twice on desktops.
5. The ground's flat sheets do not cast (check the raised kerbs): 11 draws and up to 4900 triangles less in every shadow pass. *(Done, `095562b`: `paper-confetti` is `visible` only with something in it.)*
6. The sea's three layers in one mesh, the phase in a vertex attribute: 12 draws to 4 (after the first wave's `SWELL`).
**Files.** `render/renderer.ts`, `render/paper/{paperShader,stage,terrain,standees}.ts`; `render/hud.ts` by graphics.
**Risk.** A box too small cuts a letter: null is always right.
**Check.** Counted by hand: 13.8 to about 8 Mpx a frame. `renderer.info`: town, woods, camp fewer draws, none more. Pictures of town, woods, camp, lab and the HUD at 375x667, 390x844, 1280x800 equal to the pixel.

---

## P9  A CABINET THAT ALWAYS OPENS  (S, 4; was 3)

**Why.** Wave 4 took the other games' title screens and stylesheets out of `/`: 75 KB gzipped, well done. Two things came with it. A cabinet's press now waits for a chunk. And **a page left open since before a deploy may ask for a file that is gone**: `asyncTheme` (`themes/index.ts`) has no answer to a failed fetch, Nuxt reloads only when a *route* fails, and looks for a new build once an hour or when the page comes back. We deploy many times a day now. (Read in the code, not made to happen.)
**What.**
1. `lookAhead()` in `Zelda.vue` emits `near` with the theme id of a cabinet within 3 tiles, once each, before its test for a sword; `portal/Landing.vue` calls that theme's loader (kept beside its entry in `themes/index.ts`, `load`, so nobody writes the import twice). Not with `saveData`.
2. When that fetch fails: ask `builds/latest.json` as `goneStale` does, and if the build is another, `callHook('app:manifest:update')`: Nuxt then makes the press a full load. So **the walk to the cabinet finds out, and the press works.** `asyncTheme`'s own loader, last resort: one reload at the same address (`sessionStorage`, as `reloadStale`).
3. `engine/puzzles/kits.ts` (the puzzle generator, used by one test) leaves `engine/index.ts:31`; the test imports it itself.
4. (Ours: we measure `/` anew when our waves are in, and put the numbers in `AGENTS.md` and `docs/site.md`.)
**Not:** no `modulepreload` for three and the paper view: measured, first picture 5.9 to 12.3 s on a slow net.
**Files.** `Zelda.vue` (`lookAhead`), `portal/Landing.vue`, `themes/index.ts`, `engine/index.ts`, `tests/zelda-puzzles.test.mjs`, `scripts/`, `docs/site.md`, `AGENTS.md`.
**Risk.** `themes/index.ts` and `Landing.vue` were Antigravity's until an hour ago: say it on the shared table.
**Check.** Walk to a cabinet on 4G and press: the title is there within a frame. Serve `dist`, take one landing's chunk away, change `latest.json`, walk and press: the game opens. With JavaScript off each live game's address is styled.

---

## S10  TWO WHO KEEP THE TIME  (M)
**Why.** The hero's one great deed is that time passes again, and nobody in the world uses it. Foes keep hours (`engine/day.ts`); people do not.
**Cut from four sights to two.** Graphics called it the weakest in this paper, and of the four, two were somebody *not* being there. TUVA's number and the KID's window are gone. What is left are two who come out *because* it is dusk:
- **Dusk (0 to 60), outside Mossa's cottage, after `pw.done`:** ALMA and MOSSA with a sword each (G9.8 paints them). The eleven seconds have a sound today (`duskBlades`) and nobody making it. A reel of two tracks (`GhostTrack`, but of the living: drawn plain), strokes on the sixteen of `ELEVEN`. Then they go in and eat. Speak in the middle: "ALMA: ONE, TWO, AND YOU ARE LATE. AGAIN."
- **Dusk (0 to 40), Mirror Lake:** the KEEPER with his book, where his ghost stands on Side B, (87,35). "KEEPER: SHH. IT IS NEARLY DOWN. ...20:31." (Two minutes earlier than the first. Of course.)
**How.** `Cond` gets `{ hour: [from, to] }` (seconds of the day, wraps round; false while `daytime` is null), on top of S0's "every key counts". People with an `hour` in `hide` are asked again once a second and come or go **only out of sight**, by the same margin foes have (`day.ts` `MARGIN`). Each is a second mark with an id of its own (`alma.dusk`, `keeper.lake`), so no old mark moves.
**Files.** `types.ts`, `engine/{map,luna,day}.ts`, `world/{overworld,wildwood}.ts`.
**Risk.** Somebody with a quest is not at home. So: both after the Prism, both extra; at the hut and in the kitchen they stand as ever, except in those seconds, when everything they give has been given.
**Check.** One test walks a whole day with every quest open and finds every giver at their mark at every hour. Seen at dusk by the cottage, with sound.
**Since this was written:** S0 ("every key counts", `condMet`) is in; S12 (walking the hour) is being built by us; the two with a sword each (G9.8) are not painted: they come with this piece. `Cond.hour` is this piece's.
