## Neon Shrine — the Zelda-like, and phareim.no's world (rebuilt 2026-09-22, one world with the portal 2026-09-24)

Neon Shrine is a full A Link to the Past–style adventure in 80s neon paint:
scrolling overworld, the Keeper's hut, shop, cave, a ten-room dungeon with
keys, a block puzzle, crystal switches, a miniboss and a two-phase boss.
Since 2026-09-24 the Wildwood west of town is the quest's other road (the Shrine and the Wildwood Gate can be done in either order since 2026-10-01):
a second overworld and two two-floor labs with the hook, Luna, the Arc
Blade and four bosses (`docs/games/wildwood.md`). An hour or more to
finish. Since 2026-09-24 it is not a theme of its
own: its overworld begins in the town on `/` (the portal,
`docs/games/portal.md`), and the coast road east out of town leads to the
Keeper's hut. `?theme=zelda` is a legacy id and shows the portal. The
sword, items, pause menu and saves work the same in the town and out on
the coast. Design (story, maps, progression, enemies, look):
`themes/zelda/DESIGN.md`.

North of the coast and the Wildwood lies THE PAPERWOOD, on one grid with both
(`docs/worlds/atlas.md`; how the world is built: `docs/worlds/README.md`; what
the wood is: `docs/worlds/paperwood.md`). Two gates lead into it, north out of
Whisper Woods past a boulder and north out of the Wildwood's Riddle Grove, so
the woods make a ring. Each gate is a short road between two lamp posts with a
sign, and a warden who stands aside only for THE B-SIDE, which the Static King
drops, or the Gate under the Deep Lab: the wood is crossed by turning the tape. Seven more lands, the
Underglow, the dungeons past the coast, the seven Weights and a second ending
under the Shrine were here until 2026-12-22 and are parked on a branch, with
their docs (`docs/worlds/parked.md`).

**Dialogue** (2026-09-26): people, signs and the pause screen's QUEST line
say where to go and what is wrong, never how to win. No boss tactics, no
"the item you just found works here", no secret spots. Boss cards are one
line of character. Item pickups say what the item does, once. The rest is
for the player to find out; the jokes stay. A page is one or more whole
sentences, never a clause cut by the box; whoever talks opens with their name
("KEEPER: …", the name plate); a place has one name everywhere, the one on its
banner. A page is at most three rows at 180 px (touch key names), which
`tests/zelda-world.test.mjs` checks; the box of an upright phone holds 164 to 199
(`dialogWidth`, `dialogPad`), so on the narrowest the longest take a row more, and the box grows with them. A sign
may carry another text (`alt: { when, lines }`, or a list of them: the first
whose condition holds), read instead of its lines, and a flag (`set`) that is
set once it has been read and the hero is two tiles away from it. How the
lands use their words: `docs/worlds/README.md`, "How the lands speak".

**In passing**: one row over a head, with no press and no box (`world/asides.ts` says what,
`engine/asides.ts` when). Luna sees things, six of Side B's people can be overheard, and the KID on the square
says where to go to whoever came in from the street and has talked to nobody. Each is heard
once: Luna's and the KID's in a save (`heard.<id>`), a ghost's in a visit; her AGAIN. after a death once on each map in a
visit. It is company only while it is rare: nobody begins before the hero has been a moment in the place
and 2.6 s have gone by with nothing on (a foe within 8 tiles, a blow, a box, a door, a bomb, a machine that shows its
name, the name of the place), nor within 20 s of the last row or 70 s of Luna's last, nor to one who has not touched a key
for 9 s; and what begins sends the row away at once (a foe within 5), as it goes when he has walked out of earshot (six
tiles or so). A row cut short before it could be read has not been heard, and comes another time. A new one goes on the
list with a place, or with nothing but who says it, and must be true of what is on the screen there, never a hint, 28
letters at the most: `tests/zelda-asides.test.mjs` plays them all.

**The world in two parts** (2026-11-27). A visitor who only walks the town
downloads no dungeon.

- *The parts.* `world/core.ts` is the home page's world: every map that is not
  a dungeon's, with `World.lazy = { pending: true }`. `world/dungeons.ts`
  exports `DUNGEONS`, the dungeons' maps, and is the only file that imports a
  dungeon module; the site's build makes them a chunk of their own (with their
  pictures, below).
  `world/index.ts` joins the two into the full `WORLD`, synchronously, for the
  tests, the labs and the stage (`themes/stage/ViewStage.vue`, itself fetched
  only when asked for). The shell and the Portal's landing import `core.ts`.
- *What goes in `dungeons.ts`*: a map a reload continues in (`resume: true`,
  or `away: true` for a land), that holds no `exit`, and is entered from the
  home page's maps only by a warp, whose dark hides the wait (a land on the
  atlas has a closed rim, and its size in `ATLAS`). Today those are THE
  PAPERWOOD, its Bindery, the Spine and THE UNDERSTORY. A new one is one import
  and one line there; never a line in `core.ts` or `index.ts`.
- *What else comes with them.* `dungeonChunk.ts` also adds how their foes
  behave (`addBrains`, `engine/foes/`) and are drawn (`addFoePics`, `render/foes/`),
  their folk (`addFolkPics`, `render/folk/`), a side map's scenery
  (`addSideScenes`, `render/scenes/`) and the inks of their looks (`addLooks`,
  `render/looks/`). The two endings' pictures are two more lazy chunks: the wood's
  (`render/finale.ts`, its people in `finaleFigures.ts` and `finaleHero.ts`) and the coast's
  (`render/finaleSun.ts`, `finaleCoast.ts`, their people in the two `*Folk.ts`; 18 KB gz), with what
  both use in `finaleKit.ts`. `renderer.ts` asks for one where that
  ending may come next (`finaleNear`: the Understory, and the Shrine once the king is down and the
  Gate shut), or at the latest when it starts. Their canvases are registered with
  `onForget` (`kept.ts`) for iOS canvas recovery. The wood's paints earned keepsakes onto
  the final crate (`ALL_DECKS`, `book.complete`, Folio's sewn pages).
- *Pictures.* A dungeon's sprite rows (its bosses and props) come with the maps:
  `render/spritesDungeons.ts` is the one place they are spread, and the chunk's
  module, `dungeonChunk.ts`, adds them to the table (`addSprites`,
  `render/sprites.ts`) as it loads, before the maps arrive in the world, so no
  frame of a dungeon is asked for before its rows are there; `index.ts` imports
  it too. A name asked for early draws nothing, and `sheet.ts` forgets what it
  made for it (and applies the studio's rows for it, skipped until then).
  What is seen
  outside a dungeon stays on the home page: a treasure's icon
  (`render/spritesItemsPage.ts`). A taken name or ragged rows
  are an error in development and left out in production.
- *Rewards.* A wallet adopts a save when the game begins, so what a dungeon's
  chest or floor item pays is known beforehand, in `world/dungeon-bits.ts`
  (a dungeon that pays no bits adds nothing).
- *The loader* (`dungeonLoad.ts`, no Vue, no `window`). `loadDungeons()` puts
  the maps into the core world's `maps` in place and clears `lazy.pending`;
  `lazy` is an object, so a copy of the world (`worldStartingAt`) sees it too.
  A fetch that fails is forgotten and asked for again; `withRetry` asks once
  more at once, except when the browser says the answer was no script or the
  tab is older than the build. `doorAhead` says when to fetch ahead: the hero
  on a map with a warp to a map still missing. The shell then fetches in an
  idle moment (not with Save-Data). In development it fetches at mount, for
  the lab scripts that jump into a dungeon; `?lazy=1` turns that off.
- *The hold.* The engine loads nothing. While `lazy.pending`, `warp()` keeps a
  warp into a missing map at full dark (`t == WARP_TIME`). `holdStep` (once a frame) starts the fetch and says `'abort'` when
  it has failed or after `HOLD_S` (8 s); `abortWarp` (`engine/abortWarp.ts`)
  then sets the hero on the nearest open tile beside the door, runs the second
  half of the fade, skips the land's first words and says THE DOOR WON'T OPEN.
  TRY AGAIN. (CHECK THE CONNECTION. offline). The save never named the map.
  A door that fails because the tab is older than the site saves and reloads
  the page instead, once per build and never offline: Nuxt looks for a newer
  build once an hour (`app:manifest:update`), and a fetch that fails asks for
  itself (`goneStale` in `Zelda.vue`, `/_nuxt/builds/latest.json`).
- *The scenery is held for too.* A look may leave its walls to its zone
  (`Look.zone`), and the zones are chunks of their own (`paper/zones/`), so a
  door into the Paperwood, the Bindery or the Understory also waits for theirs
  (`View.scenery`, `GameState.warp.hold`), with the same limit and the same
  line. A reload inside one waits for it in the dark of a visit's start
  (`View.ready`). Where it has failed all the same, the walls are the engine's
  plain ones, and the zone is asked for again every 4 s until it mounts.
- *The side view's painter is held for too.* `side.ts`, `sideArt.ts`,
  `sideActors.ts`, the hi-res HUD (`hud16.ts`) and its font (`font16.ts`) draw
  only maps of kind `side`, so they are a chunk of their own,
  `render/sideStageChunk.ts`. `render/sideStage.ts` is the one way to it:
  `sideStage()` is the painter or null, `loadSideStage()` fetches it, and no file
  on `/` imports those five but for their types. (The Monster Book, open over
  such a map, has its cut-out foes through `setSideFolkPic` in `render/pics.ts`.)
  `sideAhead` (a warp to a side map near the hero) fetches it in an idle moment,
  as `doorAhead` does for the maps; a door into a side map is held until it is
  there (it is part of `Renderer.scenery` and `built`), with the same limit and
  the same line; a reload inside one waits for both chunks. A side map that is
  up without it all the same is drawn from above by the classic view, in the
  classic HUD, never dark, and the painter is asked for again every 4 s.
- *What a door looks like* (`render/door.ts`). A dark sheet with a hole torn in it closes on
  the hero in nine hard steps, stands shut while the maps change places, and the same tear
  opens round him on the other side; the time is the engine's (`WARP_TIME` each way). Each
  door has its own tear (seeded by where it leads). The sheet is painted once a step (1 to
  2 ms) with the hole where he stood when the step began; shut, it is a plain dark, however
  long it waits. The lamps' bloom is cut by the same sheet (`cutGlow`, called in `present`), so
  what glows, glows through the hole only. Side B: the hole is a line of light. Reduced motion:
  the whole picture goes in four steps, dot by dot. A leap into a pit and a death are a fall
  into the dark. `DoorFrame.reach` keeps the hole no wider than the stage is built (nobody
  gives it yet).
- *The light waits for the picture.* Past the swap the warp stays at full dark
  until the new map has been drawn once and what is round the hero stands
  (`View.built`, `ZoneBuildContext.addBusy`; at most `BUILD_S`, 2.5 s): a map's
  first frame is its longest, the Understory's rooms are built a slice a frame,
  and none of it is seen. (Slow machine, software WebGL, first entry: the wood's
  one frame of 0.9 s after the light and the Understory's row of 0.1 to 0.5 s
  ones are gone from play; the dark is up to 0.8 s longer there.)
- *A reload inside a dungeon.* `awayMap` answers true for an id nobody knows
  while the chunk is pending, and `rescueSave` keeps such a map's explored
  tiles (an id `World.rescue` knows is gone, and is dropped as ever).
  `bootPlan` says `'wait'` for a save that continues on such a map: the shell
  is in the phase `boot` (no HUD, no menu, nothing stepped or written, the
  canvas its night colour) until the chunk is there. When it does not come the
  hero starts in town, or before the last exit used, with everything but the
  place in the dungeon. A newer save from the profile that arrives meanwhile
  is applied after, as at any start.
- *Tests.* `tests/zelda-load.mjs` bundles the full world, so a dungeon's tests
  need nothing new. `tests/zelda-dungeon-chunk.test.mjs` holds the split,
  the held door, the failed fetch and the pictures, for the maps and for the
  side view's painter; `tests/zelda-world.test.mjs` the sizes, and that no
  dungeon module, file of dungeon rows or file of the side view is on `/`.

The 2026-09-16/21 version (two 15×11 rooms, Muse-built engine) was replaced
wholesale on 2026-09-22; it is in git history up to `a110530`. The separate
theme page (title screen, attract mode, the hut's back door THE WAY HOME)
is in git history before the one-world merge.

**Files.** `types.ts` is the contract. `world/` — maps as string grids with
marker chars: `overworld.ts` (town + coast, 144×48), `town.ts` (the arcade
and Petter's house, `HIGH_SCORE_SIGN`), `interiors.ts` (hut, shop, cave),
`shrine.ts`, `intro.ts` (the Keeper's story), tile behaviour (`tiles.ts`),
`validate.ts`; the Wildwood: `wildwood.ts`, `lab1.ts`, `lab2.ts`, `luna.ts`, `asides.ts`,
`cells.ts`. `core.ts` holds the home page's world (`CORE`; start: the plaza),
`worldExits()` and `worldStartingAt()`; `dungeons.ts` the dungeons' maps;
`index.ts` the two joined (`WORLD`, below). `dungeonLoad.ts` fetches the
dungeons (`dungeonChunk.ts`: their maps and pictures). `engine/` — pure simulation split by concern
(`game.ts` modes/saves/camera/exits/area intros, `hero.ts`, `action.ts` (what a press of A does), `moves.ts` (the acrobatics and the hop), `enemies.ts`,
`objects.ts`, `combat.ts`, `map.ts`; the Wildwood's `hook.ts`, `luna.ts`, `asides.ts`,
`bosses.ts`). `render/` — `renderer.ts` (the frame's shared parts, the
classic 2D fallback drawer for the load window and non-WebGL tests, and side-view dispatch), `paper/` (the unified 3D Paper Theatre × Neon-CRT × Analog Cassette engine: `paperShader.ts`, `stage.ts`, `sky.ts`, `confetti.ts`, `atlas8bit.ts`, `terrain.ts`, `standees.ts`, `hook.ts` (the hook's chain and claw, laid over the picture), `tether.ts` (what burns between the twins, strung in the stage along the very line that hurts), `lakeSun.ts` (the sun, or the moon, in Mirror Lake: bars of foil on the waves, with dark water round what floats and stands there), `fireflies.ts` (the fireflies of the two woods, in small bands, each about a place of its own), `hiss.ts` (the Other Side leaking in: the picture burning in from its edges, torn pages, dropouts), `view.ts`, the woods in `forest.ts` + `forest{Sheets,Trees,Ink,Material}.ts` (below), the outdoor rock in `rock.ts`, plus the set pieces of each place under `paper/zones/`), `side.ts` / `sideArt.ts` / `sideActors.ts` (the 2D Cut-Paper Shadow-Box & Cassette/CRT side-view stage),
`tiles.ts`, `sprites.ts` + `sheet.ts` (+ `spritesWild*.ts`; the dungeons' rows `spritesDungeons.ts`), `heroFrames.ts` +
`heroLook.ts` (the hero's frames per shape and the look from the NEW LOOK
stall), `tones.ts` (the
world's named colours as hex), `hud.ts`, `labTiles.ts` (the labs' look and
the new tiles), `wild.ts` (props, Luna, the hook's chain, moods), `blow.ts`
(the blade, its trail, rings and stars, the bite and the flash), `door.ts` (what closes over
the picture at a door and a death), `ghost.ts` (the people of then), `hudPaper.ts`
(the HUD cut from the world's own card, a boss's strip, the row over a head). The 5×7
font and the shared palette are `themes/base/pixel/font.ts` and
`palette.ts`. `views.ts` — the list of views. `keys.ts` — the button names
in dialog lines. `audio.ts` —
music, jingles, SFX. `Zelda.vue` — the world shell (loop, input, touch
deck, audio, saves, pause menu, exits, navigation lock; `aPad.ts` the A pad's pictures), mounted by
`themes/portal/Landing.vue`. `LookBooth.vue` — the NEW LOOK stall's mirror.
`profileSync.ts` — the profile pull.
`progress.ts` — quest steps and the save merge. `hiscore.ts` — a real top
three on the arcade's HIGH SCORES sign (one Hall of Fame game at random,
`/api/leaderboard` without a player id; the KNG scores stand on the page after
it until the king is down, and are scratched out then).

**Combat art, hero moves, wild monsters & Monster Book** (2026-12-09).
- *Hero poses & combat patterns*: The sword sweep quantises to sixteen angles (`render/bladeAngles.ts`), with 7 extra hero poses across all 48 shapes (`idle_blink`, `idle_look`, `idle_ready`, `push_1`, `hop`, `dive`, `atk_up`; expressive idle breathing, low-HP sweat). Six expanded combat patterns live in `engine/hero.ts`, `engine/moves.ts`, `engine/echo.ts`, and `engine/side.ts`: **Heavy Cleave** (delayed 3rd hit with `CLEAVE_RING` shockwave), **Parry Riposte** (a counter-cut during `SLIP`'s edge), **Lance Thrust** (Roll from full sword charge), **Super Whirl** (hold A `>= 1.15s` for a 2-turn double spin), **Echo Resonance** (bonus damage + burst when Hero and Echo strike the same foe in one lap), and **Side-View Rising Uppercut** (midair `Up + A` once-per-jump lift).
- *Wild monsters*: past the first nine kinds, eight live in the coast's, the graves', the Wildwood's and the labs' ground (`engine/wildFoes.ts`: crab, wisp, wraith, boar, toad, glitch, coil, floater; pictures `render/spritesExpandedFoes.ts`), each with its own tell, floor stencil and rule (armour, phase, shock).
- *Monster Book (`BOOK` tab, default key `B`)*: `bestiary.ts` (catalog, spoiler-free lore, complete 30/30 `sideB` phosphor print-through margin notes, and boss veteran-save backfill), `kills.ts` (lightweight engine kill tracking and `book.complete` 30/30 check, also backfilled in `parseSave()`, kept separate from `world/core.ts` to preserve `/` bundle budget), `render/bookPage.ts` (every foe a map of the world holds, no other; filterable `ALL`/`FOES`/`BOSS` grid, notched gold `COMPLETE` seal at 30/30, portrait/lore detail panel resolving 2× portraits through `render/pics.ts` `getSideFolkPic` with `sheet.ts` fallback; on Side B (`s.view === 'iso'`) or via the interactive in-book `SIDE A` / `SIDE B` edition pill (`bookShell.ts` / `BookPageButtons.vue`, unlocked with THE B-SIDE), switches to its phosphor carbon-copy edition with cyan/magenta rim, portrait scanlines, `SIDE B` margin stamp, and `entry.sideB` notes). Clickable top menu tabs let mouse/touch players switch directly between `ITEMS`, `MOVES`, `MAP`, `BOOK`, `LOG`, and `KEYS`.
- *Blade mastery (`moves.mastered`)*: Mastering all nine moves on `MOVES` sets `moves.mastered` (also backfilled in `parseSave()`), unlocking the fifth NEW LOOK preset (`MASTER`) and once-only reactions from Bert, Folio, and Petter.
- *Zone acoustics (`audio.ts`)*: `sfxVerbGain` adjusts reverb send by room type (`indoor`, `dungeon`/`lab`/`understory`, outdoors) alongside cardboard paper foley on pushed blocks and doors.
- *Tests*: `tests/zelda-book-page.test.mjs`, `tests/zelda-new-combat.test.mjs`, and `tests/zelda-wild-monsters.test.mjs`. `node scripts/zelda-lab/hero-sheet.mjs <out.png>` draws the hero's contact sheet.

**The woods are a lightbox** (`render/paper/forest.ts`). Every tree tile (`T`) of an outdoor map belongs to one mass. `forestSheets.ts` measures how deep each pixel is in it and cuts the mass into six stacked sheets: leaf litter on the ground (exactly the tiles nobody can walk on), then crowns, each further in and higher, with lobed cut edges, lamps in some of the gaps, hollows, and small shapes cut from the roof. `forestTrees.ts` draws the trees and undergrowth along the edge, a few plies each. How tall a tree may be follows from how much wood lies north of it, so a crown never hides the road. `forestInk.ts` is the one table of colours per look (`coast`, `wild`, `paper`, `understory`), with Side B and unprinted card worked out from it; the art itself is ink numbers, and `forestMaterial.ts` looks them up. A set-piece in a wood (`zones/`) needs its tile in `KEPT_CLEAR`. `UNPRINTED[mapId] = (x, y) => 0..1` takes the print off a wood, tile corner by tile corner. The chunks in view (`SEEN`: what the camera of `stage.ts` holds on a wide screen and on one held upright, kept off the map's rim as the camera is) are printed when the map is entered (`build`), the rest a piece at a time over the next few seconds (`more`, 5 ms a frame, nearest the hero first): coming into the Paperwood costs the forest about a tenth of a second instead of a whole one.

**A map may be handmade** (`render/paper/handmade.ts`, `zones/pw/`). The Paperwood and the Bindery draw their own ground and landmarks, in the forest's manner: everything is an ink number, one byte a pixel, and a palette of six rows (`pw/inks.ts`: side A, side B, bare card, and the light of each) says what it is now. Turning a few inks round (`turnInks`) is what makes tape run, eyes open and needles move; nothing is redrawn. `HANDMADE[mapId]` names the tiles the common painter leaves alone, and whether it leaves the walls and the ground's height too.
- *Ground* (`pw/ground.ts`, `pw/room.ts`): a zone gives the atlas a `MapGround` (`atlas.setGround`): how to paint tiles, and the material that shows them. The blocks round the hero are painted at once, the rest one a frame. Bit 7 (`BARE`) is an unprinted pixel. A ground may be two pictures, one a side (`Ground.both`).
- *Cards* (`pw/cards.ts`): `Art` draws in inks; `Cards.stand`, `lay` and `quad` put the picture on the stage in plies with a cream edge, one mesh a chunk. `side: 'A' | 'B'` makes a card part of one side only; it comes and goes dot by dot. `chunk` gives it a mesh of its own, to be shown or turned by itself. A card in front of the hero opens in dots round him.
- *Cost*: 35 to 47 draw calls and up to 24 000 triangles a frame in the Paperwood (Whisper Woods: 113 and 14 000), shadows and all.
- *People of then* (`render/ghost.ts`, `drawGhosts`): `ghostSprite` (`render/sheet.ts`) turns any sprite into four strengths of phosphor by its brightness, with every other row dimmer. The two nearest the hero bring a light, no more (`LIT`): the stage has six lamps in all.
- *The takes* (`engine/takes.ts`; drawn by `himself` in `render/ghost.ts`). The cassette has been recording since the hero picked up the blade, and on Side B he meets himself where something first happened to him. **Nothing in the game says so, and nothing may: no line, no sign, no page, no words in the change list beyond "Side B remembers more than it did".**
  - *Recorded*: a ring of 44 keys in `GameState.rec`, one each quarter second he can move, never saved: where he is, which way he looks and one of sixteen poses. A blow or a throw is over in a blink, so it takes the next key that is free and none is lost. When the flag of one of the eleven moments in `TAKES` rises, the tape runs on for `AFTER` seconds (from when the boss is down, if one is falling) and is packed: about 150 letters under `Inventory.takes`, the first time only. It is cut where he leaves the room, and a take may be shorter for it. The ring holds nothing of an attract demo, and a death in a side view is not kept: he would never be seen there.
  - *A save's letters* are fixed by the order of `POSES`, `WAYS` and `LETTERS`: add at an end, move nothing. `cleanTakes` lets go of an id nobody knows and of a string that is no take; one from a map that is gone is only never shown there. Takes lie in `inv` and not beside `flags` because every build since `Inventory.kept` hands back what it does not know in there: a tab left open on an older build saves them back whole.
  - *A save from before the takes* has the flags and no strings. It is shown him where the flag says he stood, quite still, as in a photograph (`still`), and is never given a take it does not have.
  - *Shown*: eleven seconds, two of dark, and again, from the start whenever the tape is turned or he comes to the place. One of him in a room (the first in `TAKES` that is in reach), never on Side A or in a side view, nor where a boss lives, a fight's reel runs, a past is wound by walking or he is still to go ahead. He never looks at the hero.
  - *Drawn* from the take's own clock, never from the painter's. His phosphor (`OWN_TONES` in `sheet.ts`) is so green that the paper view takes it for lit glass, so he shines where no lamp reaches him, and he comes up out of the dark line by line (a fade by opacity would leap from one kind of card to another; what is made of his frames goes through `madeOf`, so that it is let go with them when he changes looks). While he moves the picture is never at rest (`glides`: thirty a second).
  - *Ahead* (`MapDef.ahead`, only LAKESIDE CAVE): until the chest is open somebody goes three steps in front of him, wound by the hero's own steps, printed twice in cyan and magenta a px apart, and so thin (`FAINT`; the paper view counts in sixths) that he has neither edge nor shadow. When it has been done, the tape has it, and he is behind him.
  - *All at once* (`MapDef.takes`): in THE MACHINE, when the night is over, every take he has is played on one floor, each from its own mark and turning at the walls.
  - *Under it* (`Inventory.under`, `handOn`): NEW GAME hands the old game's takes to the new one, over those the old one had been handed itself. Where he has not done a thing yet in this game, whoever did it in the last is seen, thin as the one ahead, until he has done it too; in THE MACHINE there is only this game. The save has them from its first write (when he lifts the blade), so a tab closed before that has none.

**Storms in the Paperwood** (`engine/storm.ts`, `zones/pw/stormFigure.ts`, `zones/paperwood.ts`). Outdoors in the Paperwood, a storm begins once three decks have been heard (about two minutes; later one visit in four; never saved). Each 0.24 s flash drives `PAPER_UNIFORMS.uBare` (`paperShader.ts`, `forestMaterial.ts`, `zones/pw/material.ts`, preserving `pwOrigBare` for ground overlays, with a cool key-light lift in `stage.ts`), stripping print off the wood into bare unprinted card — ivory on Side A, blueprint indigo on Side B — paired with distance-graded rolling thunder (`audio.ts` registered via `setThunderSink`). A hard `>= 1.6 s` floor keeps flashes from clustering; under `reducedMotion`, three gentle 1.5 s Bayer-halftone fades replace flashes. Until the wood is quiet, an unprinted bare-card silhouette stands still among the trees during flashes (pre-warmed in the dark, never moving while lit) and advances across eleven stops toward THE HEADS (`storm.seen`/`found`/`home`). Verified by `tests/zelda-storm.test.mjs`.

**Zones** (`paper/zones/`: `index.ts` says which module puts up a map's set pieces and when it is fetched, `types.ts` what it is given, `kit.ts` holds its pieces, their beat and their lights). `coast.ts` (the overworld) comes with the paper view; `rooms.ts` (everything indoors), `paperwood.ts` and `understory.ts` are `import()`ed when the hero comes near a way in (`foresee`: twelve tiles, `near` where a zone says otherwise). How a piece looks is the zone's own affair: there is no shared kit of shapes, only `blocks.ts` (`standBlocks`), which every zone with `□` or `◇` on its maps calls: the engine draws those tiles nowhere else.

**What stands about outdoors is cut from paper too** (`paper/zones/coast.ts`, `paper/rock.ts`, `paper/sky.ts`). Everything outdoors keeps to one hand: 16 px to a tile, flat inks in dots, a line of ink inside a cream edge, moving a pixel at a time and never turning; no boxes, facets or smooth shading. Light falls in steps with dots between them, on the ground's own pixels (`paperLamp` in `paperShader.ts`, the glow in `renderer.ts`, the beam in `zones/under/stage.ts`). `coast.ts` holds the overworld's figures (boats and lotus lanterns on the water, lights along the pier, garlands, the roofs of the market's tables, the signs and the chimney on the ridges, the grave lanterns, reeds), each a few lines for the `Plate` of `foes/cutout.ts`, on one sheet in one material. The Wildwood has none: its trees, standees and tiles are enough. `rock.ts` cuts every `#`, `%` and `^` of an outdoor map in up to six sheets the way the woods are cut, each further in and higher, mossy on top, with a cream edge all round, torn at the foot too; rock south of open ground stays low enough to see the hero over, and a `%` is one low bare sheet with light in its crack. It is cut again only when such a tile has changed, but then for the whole map, in the first frame there too: `cutRock` is written for speed, a function a tile, noise read by the row (`driftRow`). Where grass meets water the land has a torn edge as well (`paintShores` in `atlas8bit.ts`), and a fence that runs away from the camera has its rails in the stage's depth (`buildWalls`), as a card would show only posts. Houses (`emitFoldedBuilding`) have a line of ink round roof and front, boarded sides with a cut edge along the foot and up the back corner, a verge under the roof and a lit window in each gable; `ridgeOf` in `atlas8bit.ts` says where a ridge is. The sky (two torn sheets, two rows of hills, clouds and the moon on threads, the sun on a stick, tape across the night) is painted at the same 16 px to a tile and repeats.

**The ground out of doors keeps its shape in the dark.** What an open tile stands on is one rule (`openGround` in `tiles.ts`): the painter, the grass that hangs over a path's edge (`overgrow`) and the paper view's sheets all ask it, so a lamp among paving has no lawn round it. A path lies on the grass's own sheet, level, and its edge is one line in the print. On Side B, where ground and path come out alike, that line, the outermost pixel of a bank, the rim of a floor plate and the cut edges of the houses are lit in the woods' phosphor, about 2.7 to 1 against the ground: the atlas lets those pixels half through (`phosphorLine` in `atlas8bit.ts`), the paper shader reads that off the print, and it costs no draw, texture or program. So whoever copies the ground canvas clears what is under it first. *The sea* (`terrain.ts`) is two sheets of strips that slide past each other; each holds the same scallops five times (`SWELL`) with less and less light on the crowns, a row takes the one for how far from land it is, begins somewhere of its own on the sheet, and one row in four has no light at all. A bonfire by the water (`look: 'bonfire'`) lays a lane of its light on the rows south of it. *A sign* is a sheet pinned to a board under a lit tube, indoors a lectern three pixels lower, so that it stands under what is written on the wall.

**Indoors** everything is printed pixels on the world's grid, cut out; nothing is built of boxes. The older rooms (the town's houses, the hut, the shop, the cave, MOSSA's cottage, the Shrine, the labs) have three layers of it. *The walls* (`terrain.ts`): the front is the tile's own art, a side wall wears a front tile that nothing is written on, and the top is a print of four by four tiles (`wallPrint.ts`: boards, dressed stone, plates) with one more for a cracked wall (`%`, whose sides show the crack too), inside a pixel of cream and a pixel of ink. A laser gate (`X`) is no wall but a cage of pink bars, over its top and down each open side, with the floor to be seen between them, half as high in a room's south wall; a locked door in a side wall has the door's own picture on its top, as its front is not seen from above. The town's rooms stand on two sheets of board, so that they do not float. *What stands on the floor* is a tile's art (`render/props.ts`, which comes with the paper view through `LATE` in `tiles.ts`, for lamps, pillars, counters, tape machines and the labs' racks, tubes and benches; `furniture.ts` for the rest): it may be 29 px tall, foot on its tile, and gets its cream edge from the atlas. *What hangs on the walls* is `zones/rooms.ts` with its pictures in `zones/rooms/pieces.ts`, in the Paperwood's inks and by its means (`zones/pw/`: `Art`, `Cards`, `mountPw`): windows with the evening in them, ON AIR and the mast at the radio, the aquarium at home (its tiles are the water it stands in), the signs over the bar, the shop's lanterns, the Prism's drawing in the hut, crystals in the cave, leaded glass in the Shrine (a wall of television sets in the king's hall, below), and in the labs machines built into the wall wherever the map leaves four tiles of it free. A dungeon's cards belong to their cell and are put away while the hero is north of it, as the wall they hang on is cut down then. What the Deep Lab says something with is `zones/rooms/deep.ts`, put up for the props `lights`, `rift` and `lift` of any map while their `when` holds (the 2D picture paints the same three flat, `wild.ts`; the paper view passes null for its `flat` and gets nothing from there). *The wall of lights* is a length of printer paper on two laths, the alphabet painted on it in two rows that fit a phone, a bulb over each letter; which one burns is `litLetters` for both pictures, and with reduced motion the whole word burns and stands still. *The Gate* is a hole burst open toward the room: the wall's paper in flaps, burnt at the tips (the inks `ember0` to `ember7` crawl), three plies with torn edges, a shader's static at the bottom of it with somebody looking out now and then, the tape out of the machines on both sides pulled thin across it, and an armful of it on the floor, which is why nobody walks there. It waits for the line in which it closes, swells, shrinks and folds shut; what stays is a swollen seam with strips over it and the tape whole again, with a splice in it. *The lift* is a lit shaft with arrows going up. *The king's hall* is `zones/rooms/throne.ts`: fourteen old sets, no two alike, whose glass is one small picture with a face for each thing a set can show, and each a quad that is moved about on it on the pose clock. Three of the faces are his eye, by where the hero is. They are his strength: a set goes out (a line, a dot: `OUT` in `render/pics.ts`) for each fourteenth he loses, the outermost first, and the last with him. The Sun Prism stands on its step from the start, dark, with a cable to the middle set, and a light runs along the cable toward the set; a dot is left on that set until the Gate is shut, and then the dot goes, the cable is still, and the find itself comes. No words say so anywhere, and none are to. On Side B a set that is out shows the two reels. A chunk of cards is moved or hidden by its `Beat`, a light by `ZoneLightDef.level`. The cave has a look of its own (`looks/cave.ts`, which comes with the paper view). *Places somebody lives in* (`zones/rooms/homes.ts`; its look, `looks/home.ts`, says which benches, beds and tables the tiles leave to it, and has the hut's planks and paper): the supper in the Keeper's hut, with a bowl for whoever comes and the cup nobody has drunk from, the table he draws the sun at, the bed in the wall; the third plate at MOSSA's; six bunks in the DORMS, each made its owner's way, with the crayon drawing over the first; the bed in ROOM ELEVEN, the days scratched in the floor beside it and a moon cut from a crossword; and one thing each of MISTRAL's, DEEPSEEK's and L.L.A.M.A.'s. What a room shows answers what is said in it, and nothing drawn stands where one walks: `zones/rooms/put.ts` hangs a thing on a wall or builds it on a tile that is shut already. *The Shrine is switched off* (`looks/shrine.ts`, `zones/rooms/shrineRooms.ts`): a room a cell in `SHRINE_ROOMS` (its one light and where it stands, its stone, its floor and where that is worn, `looks/worn.ts`), the glass in a room's own colour and giving no light, and five things of the Keeper's: his chair and broom, the hook by the way in (his hat is on it on Side B only), his book, the pencil stubs, a hanger free in the KNIGHT's room. The dark room and the king's have no row there. Its *front*, on the overworld, is `zones/coast/graves.ts`: pillars, static in the door, stones of five kinds, and the name over it, out but for the two letters that say ON (all of it burns on Side B, and once the Prism is found). *A carpet* is one piece whatever its shape (`carpet` in `tiles.ts`), and the tile before the door belongs to it. *A dark room* (`dark` on a cell, in a dungeon whose look has no `fill` of its own) has next to no light but the hero's and what glows: `stage.ts` takes the lamps, the fill and the least a sheet is ever lit down (`uPaperFloor`), and gives what can hurt a little of its own colour back (`uPitch`): what is cut out and stands, and what is as pale as the lip of a drop, so that a foe and an edge are seen from anywhere in the room. *A foe that is hit* goes white inside its own ink line (`struckSprite`, `sheet.ts`).

**A drop looks like one everywhere** (`render/drop.ts`; the tile `O`, and a tape let go over one). The ground is paper and has been torn through: a broken cream lip all the way round, a hard shadow under it, the cut ends of three plies going down on the far and the side walls, each darker, and then black (a hole one tile wide or two deep is torn finer, so that it has a black of its own; a wide one shows more of its side walls; where the one opens into the other the tear goes over by degrees, half a tile either way), with at most two small lights a long way down. It is painted level with the ground, in the ground's own pixels; `dropAt` says what lies at a pixel and the caller has the inks (`paintDrop` for the canvas painters, which get it with the paper view, `LATE` in `tiles.ts`, so the entry of `/` does without; `zones/pw/ground.ts` for the Paperwood's, where a lip on blank card has an ink line round it). The rules: no ground one walks on has a cream lip or that black, nothing in a hole has a ground's light, colour or pattern (no static, no water, no rubble), no plate, prop or tall tree stands before a lip (`ForestInput.isHole`), and no wall's top is darker than the floor (`wallPrint.ts`: dark inside a pale edge is a hole). A tape that is slack (`render/slack.ts`) goes limp over both banks, turns over and is lost in the dark, with nothing in the middle, and never hides the lip; the same tape taut is a straight band from bank to bank, bright along both edges, the dark on either side of it. How the hero stands at one: "The lip of a drop" below.

**The Understory builds its own rooms** (`paper/zones/understory.ts`, `zones/under/`). Its look says which tiles the engine leaves alone (`Look.zone`: no wall, no card), paints its floors and small things itself (`Look.paint`), and lifts the indoor light so figures stand out from a floor inked dark for it (`Look.fill`). The zone keeps a room in the scene only while the hero is in it or next door (built one step a beat, thrown away after) and rebuilds it when a wall, a piece of furniture or a flag it asks for (`ROOM_KEYS`) changes. `stack.ts` cuts the walls: each pixel's distance from the open floor decides which of eight sheets is the topmost, a little unevenly, and the cut edges burn where the noise says so. `rooms.ts` is the table of the twelve, `scenes*.ts` their pictures, drawn with the hard-pixel brush in `pix.ts` onto one texture a room (`stage.ts`: a room is about ten draws). Pictures are placed by the room, furniture by its tile (`w i S I [ Z`), so walls and desks may move without a line changing here. A card may belong to one side of the tape; a tall one gives way in dither round a hero behind it, and so does a foe over 33 px (`PEEP_H` in `standees.ts`). A small light goes with the hero in these rooms. Where the map ends in the south the stack shows its own front (`front` in `stack.ts`), with the room's name on an index card.

**Where the static leaks in** (`paper/hiss.ts`; THE DEEP WOODS, whose area has the track `static`, and dungeon rooms with `mood: 'static'`). The hole is in the paper and in the tape at once. Its lead sign is the edge of the picture, which burns in: five or six large bites, deepest in the lower corners, inside one ember line that never breaks (`BITES`; `burnMap` says for a size of picture when each pixel goes, so more wear is one number). Torn pages, drawn by hand in `SHAPES`, peel off the ground, burn as they rise and go toward the hole (`HOLES`: the door down to the lab, and the gate), with a little dull ash between them; the ground, the walls and the woods turn to ember from the edges inward, a step at a time in dots (`uLeak` in `paperShader.ts`), and figures do not. Seldom (about every 20 s at its worst) a dropout rolls up through the picture: a creased front, then lines pulled aside by up to five pixels, some without their colour; it may leave the Static King standing behind it for a moment, until he is beaten or the gate is shut. Side B has the same bites, pages and crease in the colours of a tube, with snow in the holes. Strength grows with the distance in from the area's border and toward the hole and scrolls in with a room. At its faintest there is one whole page in the air and nothing else (`ONE`, `ALL`), and so when the gate has been shut (`gateShut`): the page then sinks and is whole again when it lies down. The rules: the bites keep out of the HUD's corners (`Kit.hudCorners`) and draw back from the hero and whoever is after him; pages keep to open ground, away from everyone, and burn up when someone comes near; no dropout while a foe is near, and never in a room with a foe in it (so not while a boss arrives, fights or falls), and it goes round the hero; the king goes at once when a room scrolls or a foe comes; what is measured from the camera is held, so a shake moves nothing; shots, bars and HUD lie over it all; under reduced motion it stands still, without dropouts. It costs two draws and no upload a frame; a dropout one more, and a copy of its strip on the GPU. (`drawStaticMood` in `wild.ts` is the 2D fallback's.)

**Unified Paper Theatre Engine & Analog Cassette Polarity** (2026-12-22). `classic` and `iso` views are retired and archived on branch `origin/parked/classic-and-iso-views` (at `97d722a`, alongside `parked/polygon-engine`), making **`paper`** — the 3D **Paper Theatre × Neon-CRT × Analog Cassette** engine (`themes/zelda/render/paper/`) — the single unified visual engine of `phareim.no` (`EngineId = 'paper'`, `DEFAULT_VIEW = 'paper'` in `viewParams.ts` / `views.ts`). The engine loads lazily via dynamic `import('./render/paper/view')` so neither `three` nor `paper/*` enters `/` statically; `renderer.ts` keeps its lightweight 2D fallback only for the brief load window and non-WebGL tests. Stored or URL view ids from retired engines (`classic`, `iso`, `poly`, `LookPill.vue` retired) resolve cleanly to `paper`.

- **Analog Cassette `SIDE A □` (Paper) ↔ `SIDE B ◇` (Neon-CRT).** Instead of switching between separate rendering engines, **`V`**, tapping the **Cassette Reel / A-B Stamp** on the top-right Craft-Paper Cassette J-Card corner, the `MAP` page flip button, or pressing `A` at the **Plaza View-Master kiosk** (`exit: 'view'`) flips the world's cassette polarity (`s.view`) on every non-`side` map:
  - **`SIDE A` (`s.view === 'flat'`)**: Warm craft-paper theatre stage with multi-ply cream scissor-cut cardstock standees, soft contact shadows under the actors, slotted cardboard feet on props, folded pitched roofs, and the **square (`□`) blocks** standing (of the diamonds `◇` only the outline on the floor).
  - **`SIDE B` (`s.view === 'iso'`)**: Deeper synthwave indigo-violet lighting, boosted point lights and CRT phosphor scanline/halation glow, and the **diamond (`◇`) blocks** standing (of the squares only the outline), triggered with a brief degauss pulse and one or two brief curls of loose cassette tape in the air outside combat (`confetti.ts`: pixel pictures on one sheet, one draw; combat hits, kills, cuts and shatters scatter subtle paper bits only, never tape ribbons, and everything gives way to the hero so none lies over his face).
  - **What hurts is seen where it hurts**: a thing drawn below its own foot (`Item.foot`) is under the floor here, so whatever stands apart from its owner (the king's shards, what lies on the library's table) is an item of its own, and `Item.front` brings one that would be hidden behind its owner nearer along the line of sight, in the same place in the picture. A price in a shop is a paper tag beside the thing, its figures red to one who is short. An exit's name sits on the real top of its card (`Stands.top`).
  - **`STAND CLEAR` & pinning.** Every view-block puzzle works identically through `setViewRule` / `risesUnderHero`: flipping when a block would rise under the hero (or across the hook's chain) is refused with `STAND CLEAR` on the corner tag and live region. On `kind === 'side'` maps, polarity stays pinned to `SIDE A` (`SIDE A ONLY HERE` on press).
  - *Sleeper News* follows the cassette too: the newsstand's paper is newsprint on `SIDE A` and its carbon copy on `SIDE B` (`docs/games/portal.md`, "The newsstand").
  - *Keys and focus.* A pointer press never leaves focus on the corner Cassette button; reached by Tab it uses `data-game-keys` so arrows walk and `V` flips at once. No key cap stands by it (keys live on the KEYS page and hover title).
- **The view as a rule.** **Square blocks (`□`) are solid only on `SIDE A` (`'flat'`), diamond blocks (`◇`) only on `SIDE B` (`'iso'`).** A block is a stack of seven sheets of card with a cyan square or a magenta diamond on the top one (`paper/zones/blocks.ts`); it goes up and down a sheet at a time. On the other side its outline is left on the floor in dashes, so what a flip will do shows beforehand.
  - *The rule.* `GameState.view` (`'flat'` for Side A, `'iso'` for Side B; never saved). One function says whether a block is up (`blockUp`, `world/tiles.ts`), and one read takes it to everything that moves or looks (`solidTile`, `engine/map.ts`): the hero (walking, rolling, air moves, ice), shots, thrown pots, the disc, the hook, beams, lines of sight and foes' sight. An up block is a wall to them (a bomb's blast reaches past it, as past any wall); a down one is floor. **Creatures and pushed things stand on neither kind on either side**: walking and flying foes, people, push blocks, mirrors, psi blocks, boulders and set bombs are refused both, so nothing but the hero can be where a block rises. (Luna follows without collision on the hero's trail, dropping points that now lie in a block. Bosses that place themselves ignore walls and these alike, so no boss room has them.)
  - *The moment.* Flipping calls `turnRule` → `setViewRule` cleanly (checking `STAND CLEAR` first), spins the corner's dual miniature cassette reels for 0.45 s, flashes `SIDE A` / `SIDE B` on the tag for 1.4 s, and eases the 3D stage's `sideBMix` (`0 ↔ 1`) and `degauss` pulse smoothly (instant under reduced motion).
  - *A condition.* `{ view: 'flat' | 'iso' }` is a `Cond`: a gate's `open`, a chest's `appear`, a person's `when`, a sign's `alt`, a person's `hide` (who has `hide: { view }` is gone the moment the tape turns and back when it turns again). A gate or a chest it opens stays open, as with any condition.
  - *The validator* (`world/validate.ts`) walks a map with view blocks in both states, a flip allowed on any tile free in both; wants every entry, the step out of a door and every landing on such a tile.
- **Where the view blocks are.** Round the pencil on the Paperwood's Label, and in the Understory (FOOT OF THE PAGE, THE FAINT ROOM, THE CUTTINGS). The rule is held by a room of its own in `tests/zelda-view-rule.test.mjs` (every mover on both sides,
  the refusals, a scripted solve).

- **The 2D side-view cut-paper shadow-box stage** (`MapDef.kind` 'side'; `engine/side.ts`, `render/side.ts`, `render/sideArt.ts`, `render/sideActors.ts`; the Paperwood's Spine is one; a chunk of its own, "The world in two parts"). A dungeon seen from the side at 2× density (32 px/tile) with crisp hi-res HUD windows (`HIRES_WINDOW_SKIN` / `px16`), rendered as a tactile cut-paper shadow-box & cassette/CRT proscenium:
  rows run down the room, camera rooms, room activation, foe clamping and checkpoints as in a dungeon (`roomed`), and a room may be several cells high (`CellDef.tall`). Polarity is pinned to `SIDE A` (`SIDE A ONLY HERE` on press), the picture cuts over behind the warp's fade, the corner shows its craft-paper doorway stub, and the MAP page names the room.
  - **Framing and picture (`sideScale`, `sideArt.ts`, `sideActors.ts`, `paper/view.ts`).** On landscape screens the camera zooms in to fill width cleanly with 10 rows in view and on upright phones rooms show 12 tiles across and scroll smoothly horizontally. Static tiles bake once per `MapState.version` at 32×32 px (`sideArt.ts`) with rag-paper grain, warm cream scissor-cut top edges (`#faf0dc`), dark kraft thickness rims, masking-tape tabs, fluted corrugated-cardboard (`bølgepapp`) platforms, brass-brad kraft ladders, accordion-folded springs and cached 2× die-cut chests. Hero, blades, foes, NPCs and bosses (`sideActors.ts`) are rendered directly from the 8-bit classic sprite tables (`sprites.ts`, `sheet.ts`, `heroFrames.ts`, `heroLook.ts`), EPX-upscaled 2× onto die-cut cream-bordered cardstock puppets with `WeakMap` caching. `paper/view.ts` frames the stage with a cached cut-paper proscenium mat, corner masking-tape tabs and subtle CRT scanlines/vignette. Live tile lights and bloom clip strictly to the active room.
  - **Moving.** Gravity and a jump (B only, up climbs and aims; the B pad on
    touch, which says JUMP whatever is owned and is as large as A, so that a
    thumb can let go of one and reach the other): 3.2 tiles held, 1.6 tapped,
    0.36 s to the top,
    falls faster (capped at 15 tiles/s), coyote time and a jump buffer of 0.1 s
    (0.13 under a thumb), a little air control. The stick is all or nothing
    sideways. The jump is not the HOP: it can be hit.
  - **Tiles.** `Ħ` a ladder (up takes it within half a tile, down from its top;
    B or a push to the side leaves it; it ends on a platform), `¯` a platform
    solid from above only (down drops through). The mark `ledge` is a safe ledge:
    a fall off a room's bottom costs half a heart and puts the hero on the last
    one stood by, else on their first footing in that room. A room is left upward
    only by a ladder. A ledge's corner that the round body slides over, the flat
    feet already under its top, is landed on.
  - **The blade.** The three-cut chain ahead with its step, up + A upward, each
    a narrow cut (55° either side of the way it is aimed, `SIDE.cutArc`), the
    spin all round; touch turns a cut left or right only. The roll is a ground dash and
    stops at an edge unless the stick holds on. The air's combos, the HOP, the B
    items and block pushing rest. Luna is not along.
  - **Foes** on foot fall, stand and stop at edges (a blow throws them off);
    flyers fly. Only the blob, the sentry and the bat have been tried.
  - **Rooms.** A room to climb or fight in is 16 tiles wide and 24 tall: an
    upright phone shows it whole, its floor above the touch deck. A run of rooms
    changes screen sideways over solid floor.
  - **Trying it.** The trial room is a fixture (`scripts/zelda-lab/side-trial.ts`),
    played by `tests/zelda-side.test.mjs`, measured by
    `node scripts/zelda-lab/side-measure.mjs` and shot in the running shell by
    `node scripts/zelda-lab/side-shot.mjs <local url> <outDir>`.
- **The Stomp** (`engine/stomp.ts`; `Inventory.stomp`; who found it before its
  dungeon was parked has it still). Owned, never on B. On a side map, A in the air with something below
  turns the blade down and dives at it (16 tiles/s down, steered at 8); with
  nothing below it is the ordinary air cut. What it takes, the nearest across
  first (a foe, then a pad, then a crack at the same distance), at most 6 down
  with no floor between: a foe 0.9 across and 0.6 or more below the feet (never
  a zapper, an eye or a spitter); a spring
  pad or a cracked floor 1.1 across. The dive starts once the hero is falling or
  at the top. A press on the way up that the rise will bring over any of them (the
  path as the stick bends it) waits for the top of the jump (0.45 s), so a press
  just after take-off is a stomp and never a cut; any press counts for 0.12 s
  before something comes into reach, so B may be let go first. On keys,
  down + A always dives. A foe takes 2 (`HitSource` 'stomp') and, if small,
  stands stunned 1.4 s; a tough one that is not open clanks; the hero bounces a
  held jump's height. Plain ground takes the blow in a ring of 1.3 tiles that
  stuns small foes 1 s. Every impact gives 0.3 s of mercy, without the blink of
  a hurt.
- **The Stomp from above is not built.** There is no form of it on a top-down
  map yet. Its rule, for whoever hides things for it: A
  pressed in the last 0.15 s of the HOP's air time, the stick neutral, is the
  STOMP: the hero slams down where he stands; foes within 1.3 tiles are stunned
  1.4 s; he weighs 2 on a plate for 0.5 s; every `%` within 1.3 tiles breaks as
  a bomb's blast breaks it. A held stick, the rising half and a press after
  landing stay the HOP CUT.
- **Floor laid by a flag** (`MapDef.stamps: { flag, at, ch }[]`). With the flag
  set, the tiles `at` (indexes into the map) are `ch`: laid on every load, and
  written in play by whoever sets the flag (`MapState.version` bumped, as under
  a bomb).
- **Springs and cracked floor.** `▲` is a spring pad flush with the floor:
  ground to stand, walk and cut on; only a stomp springs it, to 1.6 held jumps
  (5.1 tiles), so a ledge 4 up is a pad's and no plain jump's. A cracked floor
  is the `%` of every map, here the top row of a floor: a stomp breaks what lies
  under the feet for good (the bomb's flag) and the hero drops through. A nook
  is a one-tile hollow under such a floor with solid ground below: 2 down, out
  again by a held jump. Where a ledge a pad serves has floor shut off behind
  it, a ladder goes back up.
- **A door from the side** takes a hero who stands or climbs: a jump across a
  doorway's tile goes past it. A blow's shove never carries him through one: a
  hero knocked onto a stair stays there until he steps off it and on again, or
  lets the stick go and pushes afresh.
- **A reload in a dungeon's rooms** (`MapDef.resume`). A tab reloaded in such a
  map continues at its last stair or door, as out in a land, with none of the
  rest of what `away` does.
- **Values** (`viewParams.ts`). `renderer.setParams(engine, values)` hands an
  engine a view's values; `kit.params(id)` reads them, `kit.finish(id)` is the
  part every engine has (scanlines, neon bloom, vignette; `present` takes it).
  `resolveParams` clamps and drops what it does not know, `paramDiff` keeps
  only what differs from the engine's own.
- **The studio's views** (`render/live.ts`, `parseViews` / `mergeViews` in
  `views.ts`). The live file may carry `views: { <id>: { engine?, name?, tag?,
  params?, order?, hidden? } }`: new values for a built-in view, or a view of
  the studio's own (an engine, a name in the pixel font's letters, values).
  They join the list at once, eight at most; a stored view the list no longer has falls back to `paper`.

- **The fallback's shadows** (`render/shade.ts`): in the 2D picture that draws until the paper view is loaded, the low
  sun sweeps the footprint of every mass (the heights of `render/shape.ts`) along the ground, drawn once per map, and
  what stands or walks throws a blob away from whatever lights it most.
- **Three layers, kept apart.** The engine and `world/` never import from
  `render/`, and world data names tones (`Tone` in `types.ts`), never a hex
  colour; `test:portal` fails on either. A second look for the same world
  brings its own `tones.ts` and painters and touches nothing else.
- **The frame in parts** (`render/renderer.ts`). `queue()` returns everything
  that stands in the world as items that draw themselves the classic way and
  say where they stand (`Item` in `wild.ts`: x, the sort row, `foot`, `ay`,
  `wall` for what hangs on a wall, `tile` for what belongs to its tile's
  picture, like goods on a counter); `ambient()`, `projectiles()`, `fx`, `flashFade()` (`blow.ts` and `door.ts`: the flash, then a death or a door;
  it returns how much of the bloom is lost), `present()`
  (upscale, bloom, scanlines, vignette) and `hudLayer()` (in the dress `skinFor` in `hudPaper.ts` names) are the rest. The
  fallback is one way of putting them together, the paper `View` the other: it gets
  the parts as a `Kit` and draws `draw(state, ui, dt, k)`.
- **How the paper view comes in** (`render/turn.ts`, pure; `TURN_S` and `HANDOFF` in `renderer.ts`). Until its code
  and shaders are there (`View.ready`, asked every frame) the 2D fallback draws, and the paper view then turns in over
  0.7 s: `k` runs from 0 (it must look like the fallback) to 1. A visit stays dark for at most 450 ms from the first
  frame the tab is looked at (`renderer.arrive`), and its first picture comes up out of the dark over 320 ms (`dawn`),
  so on most machines the fallback is never seen. Reduced motion, a pause and an open panel switch at once.
- **A view that throws** (in `ready` or in `draw`), or a device without WebGL2, leaves the fallback drawing:
  `viewState().failed` counts the throws, the shell follows in the same frame and says VIEW NOT LOADED on the corner's
  tag (`viewFailed`), and after three failures it stops asking for the rest of the visit.
- **When the canvases go blank** (`renew` in `render/renderer.ts`, `themes/base/pixel/kept.ts`). A phone can empty
  every 2D canvas while the page is away, with no event to say so, and leave the GPU's copies whole: the picture then
  stands until a cut bush bakes the ground again from an emptied canvas, and it is black. (Provoked in Chromium, where it
  gives the picture an iPhone showed; what empties them there is not known.) So `heal` looks at one pixel of each watched
  canvas (`watchInk`: a small and a large one of our own, the map's layers in `atlas8bit.ts`, the side view's) every other
  second, when the map changes (before it is baked) and when the page is shown, gets
  the focus or closes a panel (`renderer.check()`). Blank, or a WebGL context that was lost and has come back: every
  kept canvas is let go, each view is disposed of and made anew by its factory, and the picture comes up out of
  the dark as at the start of a visit. The shell follows `viewState().renewed` for the corner, the icons and a paused
  picture. **A canvas painted once and kept in a module is a `keptMap`, or says how it is let go with `onForget`**; one
  that is not stays blank until the page is loaded again. A large one that a picture is made from piece by piece is put
  under watch each time it has been painted. Seen by the last step of `npm run smoke:zelda`.
  A canvas that changes size (the sheet of standing cards, when a tile change needs more of them) has its texture
  disposed first: the GPU keeps a texture at the size it was first sent with. The step before the last sees to that.
- **A map that is left gives its canvases back** (`dispose()` in `atlas8bit.ts`, `leaveSide` in `side.ts`: width and
  height 0): the town's are about 40 MB, and the phone counts them until the collector comes.
- **Real-time combat** (`engine/hero.ts`, `engine/combat.ts`, the numbers in
  `types.ts`): the one combat, in every map.
  - *Aim* (`aimOf`). The hero keeps the exact way the stick last pushed
    (`hero.aim`; on touch with the stick at rest, the way to the foe the
    blade turned to), so walking on a diagonal strikes along the diagonal. `dir`, the nearest of the four
    ways, is what everything else goes by; once something else turns the hero
    (a door, a talk) the old aim no longer counts. The stick is read afresh
    for every hit, and a stick that lands in a swing's first 0.05 s still
    turns it.
  - *The chain* (`COMBO`). Presses of A make three hits: two quick sweeps of
    162° (0.17 s, the second back the other way, `swing.side`), then a
    finisher of 207° (0.25 s, double damage, a hard shove, 0.2 s of rest
    after it). Each chain hit draws the blade back over its first 15 %
    (`WINDUP`, it cuts nothing there), then cuts fast and settles
    (`swingAngle`), and steps forward (`LUNGE_TIME` 0.07 s: 0.22 tiles,
    the finisher 0.5) unless a foe is already within half the reach ahead
    or a pit or spikes are, or the hero is on ice or about to step onto it
    (there the hit lands in place and only a slide moves him). A press within `COMBO_WINDOW` (0.32 s) of a
    hit's end goes on with the chain; later, it starts over. Every swing is
    a hit of the chain (`swing.n`), and `swingDur(swing)` is its time.
  - *The buffer.* A press that cannot act yet (mid-swing, in a roll, while
    shoved) waits `BUFFER_A` (0.18 s) and starts the next hit as soon as it
    may: from 60 % into a chain hit (`CHAIN_CANCEL`, never cutting the
    finisher short), or when the blade is free. Only a fresh press talks,
    reads or opens; a waiting one only swings. With a foe near and in sight A is the blade,
    not a word; one that lies flat or under the sheet (`FoeBrain.low`) does not count.
  - *Foes hit* (`hitEnemy`'s `HitOpts`). A chain hit shoves a small foe
    about half a tile, so the next one still reaches it, and its mercy is
    0.1 s instead of 0.28; the finisher throws it about two tiles (into a
    pit on a `MapDef.physics` map). A struck small foe reels (`stagger`:
    0.22 s from a chain hit, 0.4 from the finisher, 0.12 from anything
    else): it does nothing, and neither reeling nor being shoved does it
    harm the hero. A plain chain deals 1 + 1 + 2 (twice that with the Arc
    Blade). The finisher is critical (+1, `crit`) on a foe stunned (the
    disc, the hook) or reeling from some other blow (a pot, a bomb, the
    spin), not on one reeling only from the chain's own hits (`reelChain`).
    Bosses and the knight (`BIG`) neither reel nor stop harming.
  - *Calm sentries* (`calm` on the enemy mark). A sentry that only patrols: it
    never goes alert and its touch does no harm, until a blow or a stun lands
    on it (`ai.angry`); from then on it is a sentry like any other, and goes
    for the hero. Loading the map again leaves it calm.
  - *Tough foes* (`tough` on the enemy mark; every number in `TOUGH`,
    `types.ts`). A sentry or a hound with more hit points (12 and 10), a bar
    over its head and *poise*; any other kind, or a calm one, is refused by
    `validate.ts`. They are small foes, not in `BIG`: none stands in the
    world of today.
    - *Poise and the opening* (`toughOpen`). While it is not open, the blade
      (`sword`, `spin`: every move of it, the Arc Blade and a critical too)
      only clanks off it: no damage, no flash, no shove, no mercy time, and a
      SLIP's critical edge is kept for a blow that lands. It goes on with
      what it was doing and harms at a touch. Bombs, pots and batted shots
      hurt, shove and reel it as any small foe (a warning it has announced
      stays up). It is open while stunned, and while it stands spent after
      its strike (1 s): then it is a small foe in every way and its touch
      does no harm. So the bar moves only while it is gold. One opening
      gives the blade 5 hit points in all (`take`), whatever the blade or the
      combo (the Arc Blade only gets there sooner); with that taken it shakes
      itself shut and starts over with a fresh `pause`. A bomb is not counted.
      A stun and the spent time run out on time however it is hit, and its
      poise is back at once.
    - *Stun.* The disc stuns it 1.2 s, the hook 1 s. While stunned, and for
      4 s after (`shrug`), both clank off it. When a stun ends it starts
      over: back to its stalk (the hound to its prowl) with a fresh `pause`,
      whatever it was doing when caught, so it never strikes without a full
      tell.
    - *The tough sentry* stalks a hero it sees within 7 tiles at 1.6 tiles/s
      (else it patrols). After 1.2 s of that, with him in sight within 4.5
      tiles, it stands and tells for 0.6 s, then charges at 9 tiles/s along
      the line to where he stood as the tell ended, without steering, to 1.2
      tiles past that point or to a wall; then it is spent. On a side map its
      stalk and its charge are level: it walks under a hero who is up on
      something, and charges left or right to end 1.2 tiles past where the hero
      stands.
    - *The tough hound* prowls as a hound does, tells (0.5 s) and lunges (10
      tiles/s), then tells again for 0.25 s and lunges a second time, each
      lunge ending 2.2 tiles past its mark (`houndPast`: far enough off that
      the second can be answered) or at a wall; then it rests, spent.
    - *The fight* is played by scripted players in
      `tests/zelda-tough.test.mjs`, over four seeds for each kind: one who
      hammers A is hurt at least twice, with the Arc Blade too; one who throws
      the disc, cuts while it is stunned and never dodges is hurt; one who
      rolls off the strike 0.1 s after it starts and cuts while the bar is
      gold wins untouched in 6 to 20 s (0.15 s after it starts: still
      untouched); one who rolls before the tell is over is hit, because the foe
      aims when the tell ends. Tune `TOUGH` against it.
    - *The bar, the outline and the light* (`render/renderer.ts`;
      no art of its own). The foe's silhouette a px out on four sides: pink,
      gold while open, white and pink by turns at 8 Hz while it tells (steady
      white under reduced motion); no `!`. While it tells a small white light
      (1.4 tiles) stands on it, while it is open a gold one, so dusk and night
      do not dull the outline. The bar is 12 × 3 px, 3 px over the top of the
      figure (read off the sprite's rows), drawn with the effects, so unlit and above
      everything in the world; what is left is pink, gold while open. A
      stunned one's stars turn between its head and the bar.
    - *Falling.* It always drops a heart and five bits. It cannot be knocked
      into a pit, water or spikes. Like any field foe it is back when the map
      is entered again.
    - *Day and night.* It stands where it is at every hour: no rank, no twin
      (`settleFoes`).
  - *What a boss has left* (`BIG`: the knight, the king, the llama, Mistral,
    DeepSeek, the twins, BERT, WHISPER, LORD OVERDUB) is told on his strip (`render/hudPaper.ts` `drawBossStrip`; "The frame is cut from the
    same card", below): pink, gold while the boss is open
    (`bossOpen`, beside `toughOpen`: the state in which the blade takes hit
    points off it). The knight dazed or stunned (its unguarded back is open to
    the blade too, but depends on where the hero stands, so the tape stays
    pink); the king down; Mistral down; DeepSeek up or hauled; a twin on its feet, so always, except while it
    lies fallen (their tape is no gold one: two tracks, cyan and pink as their beam, and he who lies has none on his); the llama never, its wool turns the blade; BERT with his mask
    split or spent after a lunge (his three other masks are foes of his kind with
    `ai.mask`, and have no part in the strip). A stunned or dazed
    boss's stars turn over its head. A new boss adds its case to
    `bossOpen` and a fight to `tests/zelda-gauntlet.test.mjs` (or names the test
    file that holds it), which plays
    each boss (a hero who stands is hurt, one who does what it asks wins) and
    holds the bar to what the blade does all the way through.
  - *A heavy foe's fall* clears the small foes of its room with it; another
    heavy foe there stays on its feet. The six older ones (`FALL` in
    `engine/combat.ts`, 1.1 to 1.6 s) have the room to themselves meanwhile: as
    long as `falling(s)` names one no shot flies, no other foe moves, nothing is
    said, no gate opens and no find comes, and the hero is not hurt; his flag is
    set from the first moment, so a save in the middle of it is a save after it,
    and a hero who dies in the same step has lost. What is seen is `FoePic.fall`
    (`render/foes/falls.ts`, the king's in `king.ts`): the blow held for 0.15 s,
    then nothing but themselves, no flash and no scraps. What is heard is a sound
    of its own (`<kind>Falls` in `audio.ts`, laid on the picture's own times, the
    music back meanwhile: change one and change the other); `bossLies`, once,
    says that it is down, and only then comes the fanfare (none for the king).
    A tube is not lit, so what is on it is in inks that shine by themselves
    (`vividNeon`, `paper/standees.ts`). What had to wait on it
    stands up out of the floor in 0.2 s when it comes. A picture that is seen for
    a second and never again adds `kept(material)` (`paper/stage.ts`) to its
    room while that is built, so that no shader is linked in the middle of it.
  - *Stencils* (`engine/stencils.ts` `stencilsOf`, painted by
    `render/floorMarks.ts`): what a foe's blow will hit, as shapes in tiles
    (lane, ring, arc; footprints for a walk) read off its brain's state, painted
    flat on the floor under everything that stands, and never up a room's walls. What of a foe
    itself lies on the floor (the tapeworm's body and its hole) is painted there too, under the
    stencils: `floor` of its `FoePic` (`render/pics.ts`). While a boss speaks or
    falls the picture may be his: `FoePic.holds` takes the camera over to him in
    a room wider than the screen (a phone), and on a wide screen it lifts its eyes, while he speaks, by
    `FoePic.lift` to one who stands taller than the view from the door. One over 40 px `tall` is never
    talked over: the dialog box lies low. `FoePic.hero` says that the hero is part of
    the foe's own picture just now (the last cut), and his sprite is left out. `FoePic.fall` is what is seen of
    one that falls its own way, in place of the pop, the poof and the sparks, and what it leaves lying. A blow may ask the
    very shape that is painted (`inStencil`); the painter asks it pixel by pixel.
  - *Hitstop* (the shell's freeze, none under reduced motion): chain hit 35
    ms, finisher 85, spin 55, any other hit 40, a boss hit 60, a kill 90,
    a boss's second phase 120, the hero hurt 70. A struck foe is white inside
    its own ink line (`blanch`, `render/sheet.ts`; the large cut-out figures too)
    for its first 60 ms and shivers a pixel either way while the world is
    held (`FrameUI.hitStop`).
  - *The roll* (L or C, the roll pad; once the hero has the blade, so the
    town stays quiet). 2.2 tiles in 0.3 s the way the stick points (else the
    way the hero faces), slowing as it goes, a little steering; nothing
    harms the hero for its first 0.2 s (`ROLL_IFRAMES`); 0.15 s of rest
    after it. It may cut a swing from 35 % in, a press of it in the last
    moments of a shove waits, a pit still takes the hero. It never starts
    on ice, sliding or standing (`iceUnder`), and a roll onto ice ends at
    its edge, so the ice's lanes hold. A press of A in it is the FLIP CUT (below; on the
    edge of ice, where the air may not start, the strike waits for the roll's end).
  - *Moving.* Up to speed in about 0.07 s from a stand (`HERO_ACCEL`);
    turning keeps the pace and stopping is at once, so nothing slides past
    a ledge. The walk steps at 8.5 a second.
  - *What it looks like* (`render/blow.ts` and `renderer.ts`). Blade, trail, rings and stars
    are cut on one sheet of cells, his hand in the middle, and laid over the lit
    picture with the hero's own px (`gridAt`: as wide and as squat as his card
    stands there). So a circle on the sheet is a circle on the ground, and **the
    reach that is drawn is the reach that hits**: the trail's cream rim and the
    blade's point lie where `swingReach`, `spinReach` and `tempestReach`
    (`engine/hero.ts`, `moves.ts`) say; change the reach there and the picture
    follows. The blade is drawn over its trail in every frame, in one of sixteen
    headings, with an ink line and a cream edge, longer for a longer blow
    (`longBlade`), and a held charge grows until it is as long as the spin will
    reach. What is north of his hand goes behind him (`body` says which drawing he
    stands in). The trail is a crescent in three inks, white at the blade, its
    tail let go row by row; the finisher's, the cleave's, the spin's and the
    TEMPEST's stand 0.12 s more and thin out from the inside. On Side B it is
    lines of light on dark. From the side (`side()`) the blade is the sprite on
    his drawing, and only the trail is cut, in half px. The hero squashes into a windup and stretches
    into the blow, crouches into a roll and leaves three cyan shapes of
    itself behind it. Foes
    squash flat under a blow and spring back; a fallen foe bursts white and
    flat along the blow before its poof. A blow throws sparks along it with
    a star of four points (whole, thin, gone) and then a hoop of paper that ends in pieces (a heavy one a gold hoop and a cut across);
    a blow to the hero tears a bite out of the picture's edge on the side it
    came from (`flash`; with reduced motion only the torn rim, still);
    blows, kills, rolls, clanks, booms, chests and levers flash light on the
    ground (`ambient`); the blade lights the ground where it is in the world
    (not where the view turns its picture), with two lights trailing the
    sweep; the camera leans 2 px along a blow (more for the finisher and a
    kill; `Kit.nudge`, none under reduced motion); dust rises off a roll, a
    lunge and a run turned round. The chain's hits sound a step higher each,
    the finisher heavy (`sword`, `sword2`, `swordHeavy`; `hitHeavy`, `roll`).
  - *The poses* (drawn by Codex: `heroFrames.ts`).
    A chain swing shows the wind-up (`atk_wind`) for its first `WINDUP`,
    then the forehand (`atk`), the backhand (`atk_back`) or the finisher's
    lunge and landing (`atk_lunge`, then `atk_land` from 70 % through).
    The roll plays `roll_0..3` over its time; at full stride the hero runs
    (`run_0..5` at 12 a second), slower it walks; standing it breathes
    (`idle_1` every other 0.7 s, none under reduced motion), and holding a
    charge it braces (`charge`); hurt shows the side it faces (`hero_hurt`
    from the front). A pose a shape lacks falls back to the swing or to
    standing (`extraFallback`), never to the classic hero. The lab's
    `swing1`, `swing2`, `swing3`, `roll`, `hit` and `kill` scenes show each
    moment.
- **Combos and the hop** (`engine/moves.ts`, the numbers in `types.ts`: `AIR`, `MOVES`,
  `ARTS`, `HOP`; 2026-11-25, the hop in place of the four arts 2026-11-26). The hero fights the way a small old
  master would: off the ground as much as on it.
  - *In the air* (`Hero.air`, `heroZ`). No foe harms the hero there (a blow, a shot:
    `hurtHero`'s `foe`); a rolling stone or a blast still does, and throws him clear,
    as on the ground. The arc's height
    lifts the figure off its shadow.
    **The lip of a drop** (`overDrop`, `lipBy` in `engine/map.ts`): his feet decide,
    not his middle, and they must be `LIP` (0.14 tile) past the edge. Within as much of
    it `Hero.lip` is set: he teeters (`hero_*_lip_0/1`) and a crumb of the paper falls.
    A walk is held there for `LIP_HOLD` (0.18 s) and slides along the edge if it points
    mostly along it; only a stick that goes on asking takes him over. A roll or a blow
    that throws him is not held.
    The air never crosses a pit, spikes or ice (the tiles' `pit` and `hurt` flags),
    flown head on or along a wall, and in a dungeon never leaves the
    room: it stops at their edge, as the chain's lunge does, so no gap the hook is
    for and no ice lane is skipped. It never starts on ice. A shove (a shield, a gust)
    brings the hero down. A press of A in the air (but the
    comet's) strikes as soon as the landing lets the blade go.
  - *The combos* (`MOVES`): TRIPLE CUT (A A A, the chain), WHIRL (hold A, let go:
    the spin), FLIP CUT (R, then A in the roll: a somersault along the roll that
    comes down in an overhead chop across 216°, turned to the nearest foe wherever
    it landed, behind included, and a shock all round, `FLIP_CHOP`), BACKFLIP (R
    during the chain, or just after a hit of it, with the stick at rest or pulled
    back: a flip away from the blow, still facing it; pushed forward or across it is
    the ordinary roll), COMET (A in a back flip or a wall spring, or `COMET_WINDOW`
    after either lands: a thrust that rockets blade first along the stick, drawn to
    the nearest foe in a 54° cone, through everything in its way), TEMPEST (A from
    `TEMPEST_FROM` into the finisher, or `TEMPEST_WINDOW` after it: an aerial double
    whirl, each half turn a fresh blow all round), WALL SPRING (a roll that runs into
    a wall, met head on: it kicks off it, the way it came reflected; water and the
    map's own rim are no wall), SLIP (a foe's blow or shot through the roll's first moments: the world
    runs at `SLIP_SCALE` of its pace for `SLIP_TIME`, the hero at full pace, the
    screen tinted cool, and the next blow is critical, `Hero.edge`; once a roll,
    `SLIP_COOL` between; spikes, a fall, a stone, the hero's own bomb and any harm
    its caller does not mark a foe's are no blow).
  - *Mastery* (`Inventory.moves`, saved). A combo counts when it lands on a foe
    (BACKFLIP and WALL SPRING when done with one near, SLIP when it slips); `need` of
    them masters it, and a mastered one hits one harder (the finisher, the spin, the
    chop, the thrust, each of the tempest's turns), flies farther (BACKFLIP, WALL
    SPRING) or slows longer (SLIP). Its name is called out over the hero's head as it
    lands (`drawCallout`; the chain and the spin only their first and the mastering
    one), NEW MOVE the first time, MASTERED! with what it gives the last.
  - *The hop* (`ARTS`: HOP, the one art; it replaced PULSE, FLASH STEP, STARFALL and
    HALO on 2026-11-26). It sits on B among the items (`UseItem`, after them in the
    swap round; learning it puts it in hand, and the bomb bag found after goes in hand
    over it). The Keeper teaches it once the blade is in hand (`give: 'artHop'`). B: a
    quick low hop (`AIR.hop`, about two tiles) away from the nearest foe within
    `HOP.seek`, or along the stick when it is pushed, or straight back with no foe
    near; the hero turns to face the foe and stays facing it. In the air no foe's
    blow lands (the air's rule); it rests `cool` s (the B box and the B button dim and
    fill), each landed blow of the blade taking `ART_FEED` off it. It may cut a hit of
    the chain short from 35 % in, come out of a roll's second half, or out of a held
    charge (the charge is kept: let go once down and the spin comes). *Combined with
    the blade:* the chain keeps its count through the hop (`Hero.combo`, for the hop's
    time and `HOP.window` after), and A in the hop or within `HOP.window` of its landing
    is the **HOP CUT** (`hopCut`, a combo of its own, `B A`): the chain's next hit,
    sprung back in at the nearest foe within `HOP.reach` and `HOP.cone` of the aim (the
    stick turns it), `HOP.spring` tiles at most at `HOP.speed`, stopping short of the
    foe, a wall, a pit, spikes, ice and the room's edge; the cut sweeps once it stops
    (`Hero.swing.spring`, its clock below 0 while it springs). Out of the finisher the
    chain starts over (no tempest out of a hop). A foe's blow or shot that passed under
    the hop makes the HOP CUT critical (`hopDodge`, +1). Mastered, the cut bites one
    harder. A save from the four arts' days knows the hop, in hand where an art was
    (`parseSave`'s `OLD_ARTS`), with `item:artHop` set so the Keeper does not teach it
    twice; no boss teaches anything now.
  - *The MOVES page* (N, the second of the menu's pages; on touch the deck's
    page button goes round them all): every combo with its buttons (beside a keyboard
    each by its bound key's name, `shortKeys` in `keys.ts`, the blade in the hot colour,
    the roll in the cool one, the item button in gold, long names on a second row; on
    touch the pads themselves, small: a ring in the pad's own colour with its sign in
    it, `PADS`; a legend names the three)
    and a bar to its mastery, MASTER in gold once it is (a full gold bar where the word
    would run into the buttons); under them the hop in its slot (dim while resting,
    underlined in hand) with what it does, or `?` and where to find it (where to go,
    never how). No window: it lies on `PAGE_VEIL` with the tabs at the top, like
    the menu's other pages, in the middle of the rows over the deck (`pageBottom`); where
    those are too few for one column (a small phone on its side) the hop stands beside the
    combos (lab:
    `moves-hut`, `moves-new`).
  - *What it looks like* (`render/renderer.ts` and `blow.ts`, all views alike). In the air the
    roll's ball turns a quarter at a time (lossless turns, `putRot`) the way the hero
    flies, tucked going up and crouched coming down; the FLIP CUT raises the blade
    overhead before the chop, whose pose and whole-arc trail hold a moment after it
    lands (`chopAt`); the COMET is the finisher's lunge with a white streak of
    afterimages; the TEMPEST turns the swing round twice with the spin's trail. The
    HOP is the run's own frames (low, both feet off the ground, low again) facing the
    foe, lifted off its shadow, a short cyan trail and a small puff where it lands; the HOP CUT springs
    in with the blade drawn back, a white streak of afterimages and one long cut along
    the way (`Fx` `line`), and cuts where it stops. SLIP tints the screen and frames
    it. Sounds: `flip`, `comet`, `hop`, `slip` (the hop's short rest has no chime).
    The lab's `m-*` scenes catch each move (`m-hop`, `m-hopcut`, `m-hopcut-hit`),
    `moves` the page, `m-hud` the B box resting and a call-out.
- **The land beyond the edge** (`render/beyond.ts`). Outdoors the world goes on
  round the map for 24 tiles (`BEYOND`), so the land is never a board on a table.
  `beyondTile` is the rule, pure: sea stays sea out to the horizon, a road
  that leaves the map runs straight on, rock behind the map (north and west
  of it) is a wooded massif, rock in front of it ends in a cliff with the sea
  under it, and everything else is woods; the borders between them wander more
  the further out they lie. Where the grid has a land there, that land's own
  ground shows (`atlasBeyond`). The map's own layers ask the same rule for a
  neighbour across the edge, so the last row is drawn for what lies next to it.
  Interiors and dungeons have none; they stand in the dark.
- **The 16-bit sound** (`audio.ts`, `setFlavor('16-bit')`). No view asks for
  it today (`flavorForView`); it plays only if the shell is told to. The same compositions (not a note, tempo or form changed) play
  through a second chip, in the manner of the SNES's: every melodic
  instrument is a short looped recording made in code at 32 kHz (flute, pan
  pipes, reed, brass, strings, choir, fretless and slap bass, harp, electric
  piano, chime, glass, mallet; `renderSpcSample`), put through a real BRR
  encoder and the chip's gaussian kernel (`spcCodec`), and repitched by at
  most eight semitones (`spcRoot`); a sampled kit; a ping-pong echo with a
  lowpass in its loop and a dark room; a wider stereo picture. Each track has
  its patch (`SPC_PATCHES`). The effects take the same voice, softly, the
  short ones dry. A change of flavour crossfades in 0.4 s and never restarts
  the song; the recordings are made in idle slices after `unlock()`, the
  playing track's first. Nobody has listened to it yet: it is tuned by
  measurement (`scripts/zelda-lab/audio-render.mjs <outDir> [tracks]
  [seconds]` renders both flavours and a switch to WAV with spectrograms,
  and checks peak, loudness, brightness, width, the echo's tail and the
  compressor; `SFX=1` adds every effect and jingle, `PARTS=1` each part of a
  song alone, `VOICES=drums,bass` and `FAR=1` what is heard of a song that
  comes in pieces).
- **Songs in pieces** (`TrackDef.parts`, `music.ts`). The Paperwood's march is
  heard a voice at a time, as its tracks are found (`ZeldaAudio.parts`), with
  hiss and two blades far off behind it (`ZeldaAudio.far`: how much of each, and
  which way they lie). `ZeldaAudio.duel` plays those eleven seconds once, near
  by. The shell asks `music.ts` every frame and passes on what has changed. The
  song itself: `docs/worlds/paperwood.md`, "Sound".
- **The studio's stage** (`themes/stage/`, `/?theme=stage`, 2026-11-11). The
  world with nothing around it, for the studio's frame: `ViewStage.vue` runs
  the engine and the renderer on a fresh state and takes messages from
  studio.phareim.no (and a local dev studio) only, after the studio's
  `docs/stage-protocol.md`: `hello` → `ready { scenes, engines }`; `show {
  view: { engine, params, name }, scene, gear, hud: play | dialog | pause |
  strip, reduced, turn }` → `shown`; `replay` plays the turn in from the
  fallback picture; `shot` answers with a PNG. `scenes.ts` lists the places (twenty,
  from the square to Horizon Lab; a test stands the hero on open ground in
  each). Nothing is kept there: no save, profile, wallet, score or sound, and
  the hero cannot die. Arrows and Space work once the frame has the focus.
  `scripts/export-sprites.mjs` writes `views` into the base the studio reads
  (`/studio/neon-shrine.json`): the engines with their values' bounds, the
  built-in views, the cap on the round and the scenes.
- **HUD skins** (`HudSkin` in `hud.ts`). The layout is one; a view may dress
  it: `PAPER_A` and `PAPER_B` (`hudPaper.ts`, below: what the paper view wears), `NEON_SKIN` (what they
  are made from: the menu's pages wear its colours), and in `hud16.ts` (fetched with the side view)
  `HIRES_WINDOW_SKIN` (what a side map wears, drawn at two px
  to the logical px, with its own proportional font `base/pixel/font16.ts`,
  banded SNES windows with a bevel, redrawn hearts and icons, a name plate
  on the dialog box) and `WINDOW_SKIN` (its stand-in at one px, for a screen with no finer). `kit.hudLayer(..., skin)`.
  An odd screen scale gives the hi-res HUD an even scale of its own.
- **The frame is cut from the same card** (`hudPaper.ts`; hard px, painted once for a size and kept). A talk is a sheet of cream
  card torn at its foot, under a bit of tape; hearts and counters lie on dusk card, and a
  heart is pressed out of it: what is lost is a hole, the last one has a crease and turns the whole
  card's edge warm, which needs no motion. Every name is a length of a label maker's tape (`HudSkin.label`): who
  speaks, a door, the answer pointed at. A place's name is a strip torn off at both ends. On Side B
  each is the same shape in lines of light, and the tape's turn sweeps the HUD on the row it
  sweeps the world on (`skinFor`, `Kit.hudLayer`'s `from`): never one through the other.
  What is written on a card has the inks of `HudSkin.card`; the skin's own (`text`, `dim`, …) are for the dark.
  A row in passing (`GameState.aside`) is a length of the same tape with a nick towards who says it:
  Luna's is blue, a ghost has only letters of light (`drawAside`). `layAside` puts it over their head, or at their
  feet where it would else be on the hero, on the hearts, under the notch or on the name of a machine, and leaves it out if
  neither is free or whoever says it is out of the picture.
- **A boss's strip** (`drawBossStrip`): his name and place on the tape (the book's order: six on Side A, three in the wood) on a
  cassette's spine, and what is left of him as tape between two reels: gold and cut in notches while the
  blade can take more (`bossOpen`), pale where the last blow took it; the twins' is in stereo, a track for each. Beside a keyboard it lies at the foot of the screen, and while
  the hero stands so low, as on touch, at the top: between the hearts and the corner, or on an upright phone under them, on the corner's left, so that a room's back wall stays free. Away while somebody talks, until the name of the place has gone, and when he has fallen and the tape has run out. In a
  side room a boss keeps the bar over his head (`onStrip`).
- **Only what is inked is laid** (`Box`, `hudPaint`): each painter returns the rectangle it drew in, or null for the whole screen (a
  page, SLIP's tint). A new one must return a box that holds all it draws, less 3 px a side; `tests/zelda-layout.test.mjs` checks the ones there are.
- **How large the HUD is** (`hudGrid` in `hud.ts`, its own scale beside the world's,
  `screenScales`, the same on every map, a side room too). At least 13 × 11 tiles of logical px on the screen; an upright phone
  goes on up to 2 CSS px a logical px while 176 are left across, so its capitals stand
  14 CSS px high, as on a phone on its side, whatever ratio the canvas draws at. The
  narrowest page is then 180 logical px (360 wide).
- **Where a talk lies**: a talk at the top stands beside the HUD on a
  wide screen and under it on a narrow one; where the hero leaves no room there, the HUD
  steps away while the box has its place.
- **For who listens**: the canvas is an `img` with a name, and a polite live region says
  each line of talk whole as it opens, its answers and the one chosen, the name on a
  banner and the start-over question (`tellWords`, `say`), in small letters. The deck's
  menu buttons take a click with no pointer (a screen reader's, Enter's) beside the press.
- **The menu's deck** (touch): RESUME and the next page first and always in the same two
  places at the same width: the two in the middle of four on a wide screen, the bottom
  row upright. SOUND and TO TOWN (ITEMS) and TAPE (MAP) stand beside or over them.
  `scripts/zelda-lab/hud-sheet.mjs` renders every skin in every state.
- **The shell's HTML in the 16-bit dress** (2026-11-12). What the shell
  draws in the DOM (the touch deck's pictures, the
  pause buttons, the Escape pill, the three panels, and the page's first
  hint and ending panel) wears the same dress as the canvas HUD while that
  HUD is `HIRES_WINDOW_SKIN`: the class `px16` on every root of `Zelda.vue`
  (the canvas too, so the page's hint beside it can be reached). Only a side
  map wears it today (`syncDress`). The dress itself is
  `themes/base/pixel/pixel16.css` (banded windows, bevel frames and letter
  colours copied from `hud16.ts` by hand: no test holds the two together)
  in the font `--font-pixel16`, `font16.ts` as a webfont
  (`docs/games/pixel-look.md`). What stands beside the canvas HUD is sized by
  that HUD's own pixel: `Renderer.fineUnit()` (CSS px to one fine HUD pixel
  on this screen), snapped to whole device px and written as
  `--px16-fine` on the element the shell sits in by `syncUnit` (after a
  resize, and on the frame it changes), so letters in the HTML and on the
  canvas are one size; the panels and the ending keep 1 CSS px, because they
  must fit a phone. The deck's pictures are the skin's own icons
  (`HIRES_WINDOW_SKIN.icon`, EPX). The canvas also carries
  `zelda-canvas--paused`, which takes the page's hint away while the game is
  paused. Without the class none of it applies.
- **Adding an engine.** A module whose default export is a `ViewFactory`, a
  loader in `ENGINE_LOADERS`, its values in `viewParams.ts`, a built-in view
  in `VIEWS`. An engine's code is fetched when it is first asked for and must
  stay out of the entry (`tests/zelda-views.test.mjs` checks that nothing
  imports `paper/view` statically). A view of an engine that exists needs no code: the
  studio publishes it.
- **Looking at it.** `CHROME_BIN=<chrome> node scripts/zelda-lab/shot.mjs <outDir> [scenes]` renders the real view for
  named scenes without the site (`LIVE=<pack.json>` applies the studio's live sprites first, as the site does;
  `PARAMS='{"bloom":0.5}'` sets the engine's values and `TAG=dim` names the pictures; `VIEW=b` is Side B). The page
  keeps `window.__lab` (`{ r, s, ui, world, step }`) for a script that wants to go on drawing.
  `scripts/zelda-lab/steady.mjs <outDir> <cases> [--day dusk|sun|noon|night|dawn] [--size 1280|390]` measures
  steadiness, `walk-flicker.mjs` and `page-flicker.mjs` the walk's and the page's flicker, `throttle.mjs` the view on
  a slow phone, `perf-bench.mjs` the running page.

**Day and night** (after the Sun Prism). Until the prism is home the sun
hangs on the horizon and `GameState.daytime` is null. Taking it starts a
12-minute day at that same dusk (the first frame after the win is the
dusk before it, to the pixel), so the first thing the sun does is set.
The day is mostly dusk and dawn: dusk 0–170 s (blue hour from 100), night
170–290, the blue morning and dawn 290–480, noon 520–640 and the golden
afternoon back to dusk at 720 (`DAY` in `engine/day.ts`). It runs only in
play, is saved as `day` (old saves of a winner start at dusk) and covers
every outdoor map; interiors and dungeons keep their own light.

- **The light** (`render/daylight.ts`, pure). A view's own values stay the
  dusk, and the studio turns them as before; the other hours are keyframes
  laid over them. The sun rises in the east, stands in the south at noon and
  sets at the view's own `sunAngle`; shadows grow long at dawn and dusk and
  short at noon; at night the moon throws faint ones along the same path,
  and the two hand over in the blue hours, when nothing throws a shadow, so
  shadows never swing round in sight. The light outdoors and the sky blend
  the view's dusk with its night, dawn and noon colours, the haze follows
  the horizon, and by day the lit picture is brightened past the art
  (`noonBright`: the art is painted for the dusk). The sun sinks under the horizon at nightfall, rises
  at dawn and fades out towards noon, and the stars go out by day. Fireflies
  thicken at night and are gone at noon. The sun in Mirror Lake (`LAKE_SUN`
  in `world/overworld.ts`) is round whenever it is up: large and gold to pink
  at dusk and dawn, smaller and pale gold at noon. At nightfall its bars go one
  by one, from the shore to its top, and come back the other way at dawn; at
  night the moon has a small cool one there. What floats in the lake is listed
  in `paper/zones/coast.ts` (`BOATS`, `LOTUSES`, `REEDS`), and the sun leaves
  dark water round each and round the hero.
- **The road that is the day** (`MapDef.dayRoad`, `walkDay` in `engine/day.ts`): on the Paperwood's tape road before THE HEADS (rows 52 and
  53, x 20 to 77) a tile east is twelve seconds of the day and a tile west takes them back, so its 58 tiles are a day but for two, and
  he walks it in eleven seconds. This is how to keep an appointment with an hour; before the prism the road does nothing. There the
  picture shows the hour in steps of 15 s (30 with reduced motion; `hourOf` in `renderer.ts`): a sky that followed him would be painted anew
  twelve times a second, and is so three times. Nothing in the game says it is there but PLAY, once, to one who has walked a whole day on it.
- **Ambient life** (`render/life/`): fairies, owls, wisps and other small critters
  round the hero, gated by map, ground and hour. `docs/games/neon-shrine-life.md`.
- **Values** (under "Day and night"):
  `daytime` (`cycle`, or hold the light at `dusk`, `night`, `dawn`, `noon`
  for trying a look; it holds the light only, not the woods), `nightLight`,
  `dawnLight`, `noonLight`, `noonBright`, and the top and
  horizon of the night, dawn and noon skies.
- **The woods by the hour** (`engine/day.ts`). At dusk and dawn the woods
  hold the foes placed in them, at midnight about twice as many (each
  placed foe gets a night twin a tile or two off), and the two noon minutes
  none (`foeLevel`). Each foe has its own point on that level (`rank`, from
  a hash of where it stands: no randomness is drawn, so seeded runs stay
  the same), so they come and go one at a time. None appears in sight: a
  foe whose home is on screen walks in from past the screen's edge
  (`trek`, `wayOut`), turning to fight when the hero comes within 3.5
  tiles, and one that leaves in view walks out of it. The shell tells the
  engine what the screen shows (`GameState.sight`). A foe killed stays down until it has left for the day; next
  evening it comes back fresh. Only outdoor maps and only placed foes:
  the town has none, dungeons, bosses, key carriers and
  tough foes are untouched. A sentry (a grazer too) leaves at noon and has no
  night twin.
- **Two who keep the time** (`Cond.hour`, `engine/day.ts` `stepHourNpcs`, `engine/dusk.ts`). After the Sun Prism, two dusk sights run on `GameState.daytime` and appear or leave strictly out of sight (by `day.ts`'s `MARGIN`, checked at 1 Hz; Side B hides them so 1986 ghosts stay uncloned). Every quest giver remains at their home mark at every hour until all of their gifts are given:
  - *Mirror Lake (`0–40 s`)*: once `item:prism` and `item:artHop` are owned, the Keeper leaves Home Glade and stands on Mirror Lake island (`keeper.lake`, `(86, 35)`) to clock the sunset (`20:31`, two minutes earlier than Thursday's `20:33`).
  - *Outside Mossa's cottage (`0–60 s`)*: once `item:prism`, `pw.done`, `pw.home`, `pw.alma.met`, and Mossa's waffle and glowshroom gifts are all done, kitchen Mossa and stationary Alma step onto Wildwood Shore (`alma.dusk` `(74, 35)`, `mossa.dusk` `(77, 35)`), sparring on the sixteen strokes of `ELEVEN` during `0–11 s` (synced to `music.ts` `duskBlades`, with sword poses `alma_guard`/`alma_cut` and `mossa_guard`/`mossa_cut`) and catching their breath until `60 s`.
- **Trying it.** `/?daytime=dusk|night|dawn|noon|<seconds>` starts the
  clock at that hour (light and woods): after the prism, and before it only
  in development. Lab and live checks used `scripts/zelda-lab/cdp.mjs` on the
  dev server with `__zelda.state.daytime` set by hand. In the lab,
  `PARAMS='{"daytime":"noon"}'` holds the light. `tests/zelda-day.test.mjs`
  covers the clock, its save, the woods by the hour and the light.
- **New Year** (`engine/newyear.ts`, `render/newyear.ts`; `tests/zelda-newyear.test.mjs`). The chest of bombs in
  WHISPER WOODS was the KID's of the NIGHT MARKET. Once he has said so (`said.kid.chest`) he asks for three of them
  (`ny.given`, a `TalkAsk` with a `cost`), and hangs five rockets on a line by the fountain (the `rack`, an NPC that
  hides until then). They go up between `DAY.midnight` and the blue of the morning (330), the first time the hero is
  within 5 tiles of the fountain at that hour, so never before the Prism, and a midnight spent elsewhere, or walked
  past on a road, is not used up: he said he would wait. Nine seconds and a half, no text, the hero may walk; the
  lamps go down by half, everybody looks up, no foe stirs, the music stops, and one who touches nothing sits down to
  it. Then `ny.done`, and one small rocket over the market every midnight he is there for. `GameState.newYear`
  (seconds in, all five or one, how long he has been still) is never saved, and a map left in the middle has it
  again. The times of each rocket are one table, `FIVE`, which the painter and the sounds (`rocket`, `star`, `fut`)
  go by: two that open are a second apart or more. The painter is a chunk of its own (6 KB gz), asked for once the
  rockets hang and the hero is east of the town; until it is here (`GameState.rockets`, the shell says) nothing
  starts, and he waits. It cuts the stars with the plies of `foes/cutout.ts` (the small one out of two sheets of
  petals, by how long he has played), ahead of time where the browser says it is idle, paints over the finished
  world (`flashFade`), adds the stars' light to the frame's lamps (`queue`), and takes over how the `rack` and the
  KID are drawn. On Side B the same card is drawn in light. With reduced motion nothing climbs, falls or flares: the
  stars stand open and go. What the date is outside plays no part in it, but on the 31st of December and the 1st of
  January the KID in town wishes a happy new year, once, and points to his cousin, who says what he is short of
  (`Cond` `{ eve: true }`: `GameState.eve`, set by the shell from the visitor's clock, never saved).

**How it starts.** The hero starts on the roof. The Keeper waits beside the fountain below. Walking into the floating blade or talking to him starts the same offer. Visitors who reach Home Glade unarmed hear the story once and get directions back to the square.
Before the blade there is no HUD, no swing, no B buzz, and the play clock
(`state.elapsed`) stands still; it starts with the blade. `createGame(world,
{ save, at })` puts the hero at `at` (the plaza, or in front of the exit
last used) with the save's items. A save's own continue point is for death
during a session, and for a reload out in a land past the coast: while the
continue point is out there the shell keeps a per-tab flag (`zelda.out` in
sessionStorage), and a reload in that tab continues at it (`loadSpot`). A new
visit starts in town. A map with `resume: true` is kept through a reload the same way
and gets nothing else a land's `away` brings (no `seen:<id>` flag, no place on
the MAP page's world): a tab reloaded inside starts at the last stair or door
used, with its opened doors as saved. (`CellDef.stair` makes a room walked into
from one side an entry too, so a long dungeon may continue in its middle.) The far maps
have it, and the Shrine, the labs and the Wildwood; such a map holds no `exit` (`validate.ts`).
A reload anywhere else starts in front of the exit last used, or in town.
Set down after a death, or by a save, the hero has a look round first (`GameState.hush`): the
foes hold still until he moves, strikes or rolls, and with one near he is safe for 1.2 s
from then.

**The map** (`render/worldMap.ts`, `engine/explore.ts`, 2026-11-25; the
corner, `render/corner.ts`, and the MAP page, `render/mapPage.ts`,
2026-11-27). Every map but the rooms indoors is
cut into squares of 8 × 8 tiles, and a square is seen once the hero has been
within 10 tiles of it; a dungeon room is seen whole on walking in. What is
seen is kept per map as a string of six-bit digits, one bit a square
(`SaveData.explored`, at most 200 maps; the whole world seen is well under
6 KB). The map shows that as a **chart**, one ink a tile, in the land's own
inks (`CHART_INKS`, one table per look; keyed by the map's
`look`, else the palette its kind is painted in; the Paperwood has an art of its
own over it, `render/chartPaper.ts`): ground and its speckle,
low ground, roads, bridges, sand, water with its coastline in a lighter
blue, ice, two inks of trees, bushes, walls with their lit face and the dark
mass behind, roofs (never pink: pink is the hero), fences, doors, pits. Each
table is a step darker and flatter than the world, so the marks stand out. A
square not seen is **fog** in the land's two darkest inks; out of doors the
fog keeps a faint ghost of where water lies and where cliffs and pits run, so
a land just arrived in is already a map with a shape (a dungeon's fog has no
ghost: its plan is for finding). After the Sun Prism, a chart out of doors
dims toward navy with the hour (`nightLevel`): a step in the blue hours, two
at night, none by day, at dusk and dawn, and none before the Prism. The
**marks** are drawn over the chart at screen resolution, never into it
(`chartMarks`, `drawChartMarks`): the hero (pink, a pale nose the way they
face, blinking in steps, steady under reduced motion); chests (gold, dim
once opened, not at all while an appearing chest has not appeared);
heart pieces lying about (red, dim once taken); doors, stairs and warps (a
pale arch); the ways to other lands (a cyan gate where it lies in view, else
a tab on the rim toward it, filled with that land's colour once it has been
walked into, empty before). Marks appear only on seen
squares. Two of it:

- **The corner** (`render/corner.ts`, painted by `stepCorner` in
  `Zelda.vue` on one canvas that takes no pointer). Always dressed as a tactile
  **Craft-Paper Cassette J-Card**: a 40 × 40 tile window about the hero's tile
  in a tilted perspective kraft cardstock trapezoid (`#f6efe2` cream scissor-cut
  rim, `#d8c3a2` stacked backing lip, 45° top-left dog-ear fold, and a lined
  J-card index stripe that shifts warm amber on `SIDE A` ↔ neon magenta/cyan on
  `SIDE B`). On its right edge sits the **Analog Cassette Reel / A-B Stamp**
  (`12 × 14 L`): a cream cardstock `□` badge on `SIDE A` or dark CRT bezel `◇`
  on `SIDE B`, with dual miniature 3 × 3 tape-reel hubs that spin for 0.45 s on
  flip, flashing `SIDE A` / `SIDE B` on the tag for 1.4 s (and carrying the live
  sun/stars day clock). Where there is no chart (indoors, side rooms, demos) a
  folded **craft-paper theatre doorway stub** stands in its place with the
  Cassette Reel button beside it (pinned with `SIDE A ONLY HERE` on side maps). Under
  the frame (beside the stub: as low as under a chart, clear of a room's
  counters) a **tag** stands 1.6 s: the view's name after a turn, a pinned
  cassette's refusal, a lesson — dressed in the G4 cut-paper card look (Side A cream card, embossed rose label-maker tape for nudges/`STAND CLEAR`, dusk card for pinned refusals; Side B cyan/magenta lines-of-light cards). The area's own name is not on it: the HUD's
  banner says that. Three real buttons lie over the picture, placed from
  `cornerLayout` 14 px from the top and the right inside the safe area: the
  **chart** (`.zelda-mini`) opens the menu on its MAP page, as M does; its
  hit shape is the frame (a `clip-path` from the layout's polygon for the
  current shape), so a tap beside it falls
  through to the world, where it swings. The **cassette** (`.zelda-turn`)
  lies above the chart and wins where they overlap; its target is 44 × 44 px,
  down over its plate when pinned. The **pause chip** (`.zelda-chip`) opens
  the menu's ITEMS page, as P does: where there is a chart it is there for
  Tab and a screen reader only (a gold ring round the chart while it has
  the focus); where there is none it is the stub, on screen. So the menu is
  always a touch away, through a target of 44 × 44 px or more (in every shape
  of the turn; the layout matrix, `tests/zelda-layout.test.mjs`). The chart can no longer be
  hidden (the old corner-map key, C on the MAP page, is gone; C is the roll).
  No key is named on the corner (or anywhere on the play picture beside a
  keyboard); the buttons' hover titles and `aria-keyshortcuts` say the keys in
  force. Beside a keyboard, one line, once per browser and to every visitor,
  saved or not: the tag says `ESC: MENU`, at the first moment 4 s or more after
  the first picture is up when the game is in play (no talk, no menu, no lesson
  or tag showing), never to one who has opened the menu since the page loaded;
  its bit in `zelda.cornerLessons` is set when it has been shown (without
  storage it is not shown). On touch, two lessons, once per browser
  (`zelda.cornerLessons`): about 1.2 s after the first picture in a place
  with a chart, a pink ring round the chart and TAP MAP: MENU; later, the
  first time the hero stands where the cassette turns, a ring on it and
  TAP TAPE: FLIP. Each stands 3.6 s, and a tap on what it points
  at ends it for good; never while talking or away. A press shows: the
  chart's edge goes white for 90 ms, the cassette sinks a step. The corner
  steps away (by class, never `v-if`) while the menu, a dialog, a panel or
  a way out has the screen: its picture thins out in three dither steps
  (75, 50, 25 %) and is gone, and comes back the same way (at once under
  reduced motion). Its unit is one fine px of the canvas HUD, whole device
  px and never under one CSS px; `stepCorner` is its one writer
  (`--zelda-corner-u`), and the Escape pill, on a screen 640 px wide or less,
  stands below the corner by it (`.zelda-esc`). `node
  scripts/zelda-lab/corner-sheet.mjs [outDir] [sheet,…]` draws the corner
  from the real painter and the real world's data, in headless Chrome
  without the game's page (`CHROME_BIN` for another browser): a sheet per
  charted map (Side A and Side B, arrived, half and fully walked), every
  state (the gem's sun, pinned, the stub, press,
  keyboard focus, the lessons, away, the tag, chests,
  pass tabs), and the charts whole.
- **The ITEMS page** of the menu (P, Escape; `render/itemsPage.ts`) is in the
  MAP page's manner: no window, no HUD behind it, the corner's colours on the
  page's own veil (`PAGE_VEIL`), the menu's tabs at the top. Top to bottom on an
  upright phone:
  - **ON** and the item button's name (the bound key's; THE ITEM BUTTON on touch): a grid of 3 × 3 cells, one for each thing of `B_ITEMS` in its order,
    44 × 44 CSS px or more. An owned one shows its icon (bombs with their count);
    one not owned, and every cell after the last, is an empty socket with a dim
    outline and no hint. The one in hand has a gold frame. The cursor, cyan
    corners, stands on one cell; the page opens with it on the thing in hand.
  - **The line**: the name of what is under the cursor and one line of what it
    does (`B_WORDS`, beside `B_ITEMS` in `types.ts`); nothing on an empty socket.
    It keeps the room of the longest, so the page does not move with the cursor.
  - **ALWAYS**: what needs no slot, each shown once owned (`ALWAYS`): the blade or
    the Arc Blade, the big bomb bag, the Sun Prism, THE
    STOMP (flag `item:stomp`) and the pencil.
  - **TRACKS**: the four pins of the machine under the Paperwood, each with its
    tape or empty; there from the first found until they are on the machine.
  - **CARRYING**: what is kept for someone until it is handed over, Folio's pages
    first with their number.
  - **HEART PIECES** (the four-part heart), and in a place with a keyring (and in the
    Shrine) its small keys and its Big Key.
  - **QUEST**: the pause screen's hint (`objective`).
  - Beside a keyboard, the last lines: `ESC RESUME`, `ARROWS PICK`, `ENTER TAKE`,
    then `T TOWN`, `O SOUND ON`, `V VIEW …` (those three letters are the keys in
    force).

  Wider than tall, the grid and its line stand at the left and the rest in a
  column at the right. Where room is short the parts stand closer and the cells
  shrink (never under 44 CSS px), then they give way in this order
  (`ITEMS_GIVE_WAY`): the ALWAYS row, the TRACKS, the quest's lines after the first (a cut
  one ends in `...`), the CARRYING and hearts' rows. The grid and its line stay.
  `itemsPageLayout` says where everything goes; it is pure, as are the pictures.
  - **Picking.** While the menu is open on ITEMS the arrows and the walk keys move
    the cursor (it stops at the edges) and Enter or A's keys put what is under it
    on B (an empty socket does nothing); the swap keys keep their meaning in play,
    and in the menu Tab moves the focus. On touch and with a mouse a tap on an
    owned cell does the same: the shell lays a bare `<button>` over each cell
    (`.zelda-page-cell`, under the deck, none under the start-over question;
    `aria-label` the name, `aria-pressed` for the one in hand, disabled on an
    empty socket), and the cursor follows the keyboard's focus. The pick sets
    `inv.selected` and nothing else; it is saved with the next save.
- **The MAP page** of the menu (M; `render/mapPage.ts`) is the corner's
  chart unfolded, in the corner's five colours in both dresses, at half a logical px
  wherever the screen's scale is even (`hudPaint`: every phone), with no window:
  it lies on the stopped world under a veil of its own, the same in both dresses
  (the corner's ink at 0.86, `PAGE_VEIL`). It has the whole screen from the
  menu's tabs (see "The tabs"), at the top with a small margin,
  to the touch deck, or the line `ESC RESUME` beside a keyboard: on every page
  of the menu the HUD's hearts, counters and item box are not drawn (they are
  back as soon as the menu closes, and stand behind the start-over question),
  and no banner, exit label or talk box stands behind it. What is under the tabs takes the middle of the
  rows that are left. A paused game is painted once, so nothing on it moves. Top
  to bottom on an upright phone:
  - **The title**: the map's name in gold, and under it in lilac the area the
    hero is in, where the map has named ones.
  - **The land**: the whole map, never cropped to what has been seen: the
    unseen squares are the chart's fog with its ghost. North up, every px
    of the finest grid sampling the tile under it; as many whole px a tile as
    its box holds, never under one L (the HUD's logical px, the unit of the
    chart's own art). Round it the corner's frame (an L of cyan and an L of
    ink), the corner's marks on the seen squares (a pass is a gate at its own
    tile), and the night tint. **The hero** is the corner's pink mark
    in a wider ring of ink; nothing lies on it, no pin and not the cassette.
  - **Pins**: each area whose middle square has been seen (and the one the
    hero is in, on the seen tile nearest its middle until then) wears its
    number on a small ink plate, lilac, gold where the hero is; a pin moves
    off whatever mark it would cover, never over the hero. No name is written
    on the land.
  - **The cassette** on the land's top right corner, its window showing the hour,
    with the side on its plate (on a side map `SIDE A` on a chain, by the
    corner's own rule), and, beside a keyboard, a cap by the plate with the view
    key (`V`; none where it is pinned, nor where the key's name is longer than
    one letter). **It is a button**, as in the corner: the shell lays a bare
    `<button>` over it (`.zelda-page-prism`, 44 × 44 CSS px or more, from the
    layout's `gemHit`, under the deck) which turns the cassette as V does,
    refusal and live region and all; the keyboard's focus puts the corner's gold
    ring round it. Tab moves the focus while the menu is open.
  - **QUEST**: the ITEMS page's hint (`objective`), whole or not at all.
  - **The places**: the areas by number, in two columns where both fit, each as
    wide as what it shows (numbered down, or across where the long names stand better
    so; without their THE where that is what it takes); a seen one by name, the hero's
    in gold, one not seen `???`.
  - **The legend**, every glyph in words: `YOU`, `CHESTS 0/3` (opened of the
    map's chests), `HEARTS 0/1` (heart pieces taken of those lying about),
    `DOORS`, `PASSES`; on two rows where one does
    not hold. `chartTally` counts the whole map, seen or not, and never a
    chest or heart piece whose condition is unmet; a kind the map has none of
    is left out.
  - **THE WORLD**, on and under the maps of the grid once the blade is in
    hand: the three maps where they lie, north up, as many tiles a fine px as
    the width needs. All are drawn from the start:
    one not walked into is two-tone fog with a `?`; one walked into (the coast
    and the Wildwood always) is a plate of its ground with what has been seen
    in its chart inks, its name (without THE, else a short form from
    `WORLD_SHORT`: COAST, WOOD, PAPER)
    and a cyan notch at each pass. The hero's land has a gold frame and the
    hero is a pink pip; that land is drawn from the live tiles, and the night
    tint is the land chart's. A chart too small to name three in four of the
    lands walked into names none. A land too low for it goes
    without its `?`, and on a very low one the pip is 2 L of pink with no ring,
    so neither leaves its box or the gold frame.

  Off the grid (the Shrine, the labs, the Understory) there is the
  title, the land, the quest and the legend, in the middle of the page. **Indoors** the
  corner's stub (the door with the hero in it) stands large in the middle under
  the room's name and `OUTSIDE: <land>`, the one map its ways out lead to
  (`outsideOf`), with the world under it, the gold frame on that land and the
  pip at the door.

  A screen wider than it is tall puts the title, the land and the legend at the
  left and the world, the quest and the places in a column at the right. When room is
  short, parts give way in this order (`GIVE_WAY`): the list of places (the
  pins stay), the legend's words (glyphs and tallies stay), the quest, the world's
  size and with it its names, the world. Before the list goes the quest makes room
  for it: ITEMS says the quest too, and nothing else says what the pins' numbers
  are. Where the list goes all the same, the quest has its rows. (An upright tablet
  first draws the world no larger than its names need.) The land and the title never go; the land
  gives up at most a quarter of its size before a part does, and more only to
  keep the world. On a wide screen the world is held at the size that names it
  wherever giving up the list, and up to a third of the largest land there is room for, makes room. The
  shell hands the renderer the top of the deck's buttons (`FrameUI.deckTop`,
  measured while paused). `mapPageLayout`, `landPicture` and `worldPicture` are
  pure (`tests/zelda-map-page.test.mjs` reads the page; where its parts go on each
  screen is `tests/zelda-layout.test.mjs`); `node scripts/zelda-lab/map-sheet.mjs
  [outDir] [name,…]` draws the page with the real painter and the real world's
  data on the real grids, in headless Chrome without the game's page
  (`CHROME_BIN` for another browser).

- **The LOG page** of the menu (G, which also opens it from play;
  `render/logPage.ts`) is the ITEMS and MAP pages' sibling: `PAGE_VEIL`, no
  window, no HUD, the tabs at the top, the corner's colours, the dress's own
  face. Top to bottom: `NEON SHRINE` in gold; the version in lilac (`V 86 · 27
  NOV 2026 · 42B263E`: the count of changes, the newest one's date and hash;
  on one row with the name on a screen under 340 logical px tall); the change
  list, the newest 40, a day in dim lilac over its lines; the pages' row; the
  DEV MODE switch; and beside a keyboard `ESC RESUME · D DEV MODE · ARROWS
  OLDER/NEWER`.
  - **The list** comes from git at build time (`docs/site.md` → "Build-time
    values"): **every commit whose subject begins `Neon Shrine: ` is a line of
    it, in capitals, and raises the version by one**. Nobody keeps either by
    hand. Without a history the page says `NO HISTORY IN THIS BUILD`.
  - **Pages.** Nothing scrolls: the list is cut into pages (`logPages`), whole
    days to a page where they fit; a day longer than a page starts one and goes
    on over the next with its date said again. Down, right and walk-down show
    older, up, left and walk-up newer (D is the switch even if it walks); `OLDER` and `NEWER` (each only where there is such a page,
    `2/4` between them) are pressed with a finger or the mouse. The page opens on
    the newest each time.
  - **DEV MODE**: `OFF` / `ON`, gold when on; D, or a press on the row. While
    DEV MODE is on, a `TEST CARD` button sits beside it to run the automated
    benchmark card (see "DEV MODE"). The presses are bare buttons over the
    painted words (`LogPageButtons.vue`, 44 × 44 CSS px or more, from the
    layout's boxes; `logShell.ts` has the keys and the page asked for). The
    deck holds RESUME and ITEMS.
  - `logPageLayout` is pure (`tests/zelda-log-page.test.mjs`).
- **The tabs** (`menuTabs`, `hud.ts`; the one source of their words and places,
  for the painters and the layouts): ITEMS, MOVES, MAP, LOG and, beside a
  keyboard only, KEYS. Beside a keyboard each says its key (`P ITEMS`, `N
  MOVES`, `M MAP`, `G LOG`, `H KEYS`) if every key's name is one letter and the
  row fits with 6 logical px between tabs; else the names alone. With the first
  keys the lettered row fits a 360 px screen in both dresses. PageUp and PageDown
  turn to the page before and after, round the pages there are.
- **The KEYS page** of the menu (H, which also opens it from play;
  `render/keysPage.ts`, `keysShell.ts`) is where a keyboard player changes the
  keys. It does not exist on touch (no tab, no place in the page order, H and
  PageUp / PageDown ignored; a touch while it is open turns to ITEMS). `PAGE_VEIL`,
  no window, no HUD. `PLAY` (WALK UP, WALK DOWN, WALK LEFT, WALK RIGHT, ACTION,
  ITEM/JUMP, SWAP ITEM, ROLL) and `MENU` (the five pages, VIEW, SOUND, TO TOWN):
  a name and its key in a small framed cell; then `RESET ALL`; `SIGN IN TO SYNC
  DEVICES.` for a browser that is not signed in; and a last line, `ESC RESUME ·
  ENTER CHANGE`. Wider than tall the two sections stand side by side where both
  fit; else one column, in pages of whole rows with `1/2` and a `MORE` button,
  the section's word again where it goes on. Rows are 24 CSS px tall or more.
  - **The cursor** (gold) moves with the arrows and walk keys and does not wrap;
    past a page's last row it turns the page. Left and right cross to the other
    section where they stand side by side, else turn the page.
  - **Changing.** Enter, an A key or a click on a row: the cell reads `...` and the
    next key is the action's (a capture-phase listener takes it, so nothing else
    hears it; chords with Ctrl, Meta or Alt are left to the browser; Escape
    cancels). A key that is another action's swaps the two (`SWAPPED WITH …`, the
    partner stays lit until the cursor moves); a refused key says `NOT THAT KEY`
    and the wait goes on. The changed cell flashes (not under reduced motion).
  - **RESET ALL** takes two presses (`PRESS AGAIN` for 3 s; any other key or a
    move takes the question back).
  - A bare button lies over each row on screen, RESET ALL and MORE
    (`KeysPageButtons.vue`, `.zelda-key-row`; reached by Tab it owns Enter, Space,
    Tab and Shift, and lets go when a wait begins). `keysPageLayout` is pure.
- **The keys** (`bindings.ts`) are one table of 16 actions, read by `input.ts` as
  each key comes, by the shell (`menuCommand` says what a code means to the
  menu), by `keyboardKeys()` for every word that names a key (dialog lines' `{A}
  {B} {CYCLE} {ROLL}`, tabs, footers, MOVES, hover titles) and by the KEYS page.
  Codes are `KeyboardEvent.code`: a key's place, not its letter.
  - Each action has one key a player can change. **Spares** are live as well and
    are drawn nowhere: J, Z, Enter (A); X, Shift (B); Tab (swap); C (roll). A
    spare yields: a key that is any action's own no longer answers as a spare.
  - **Always on, never bindable:** the arrows (walking; the cursor in menus),
    Escape, Enter and NumpadEnter, Backspace, Y and N on the start-over question
    (N may also be an action's key; while the question is up it means no),
    PageUp and PageDown, Tab. The login console, the mirror and the newsstand
    keep key sets of their own.
  - **Bindable** (`bindKey`, an allowlist): letters but Y, digits, the number
    pad, punctuation, Space, either Shift, Insert, Delete, Home, End. No menu
    action may take D (the LOG page's switch), by a swap either.
  - **Names** (`keyName`: capitals, 8 at most, never stored): named keys from a
    table (SPACE, L SHIFT, NUM 5 …); else the browser's layout map (Chromium),
    else what the key has typed this session, else a punctuation table, else the
    code. A Norwegian Ø is `Semicolon` and is called Ø where one of the first two
    knows it.
  - **Kept** (`keysStore.ts`): `localStorage['zelda.keys'] = { v: 1, map, at }`,
    `map` the changed actions (and a newer version's unknown ones, never erased);
    read in the shell's `onMounted`, so the server's page names the first keys.
    The profile's hidden save slot `zelda.keys` (2 KB, `docs/games/hall-of-fame.md`)
    carries it between devices: a change is sent if the browser has a player (it
    never makes one); one pull at the start and after sign-in; the newer stamp
    wins, the whole record at once. NEW GAME and a wiped save leave it; another
    account signing in on the browser wipes it (`LOCAL_KEYS`).
- **DEV MODE** (`devMode.ts`) is a choice of the browser,
  `localStorage['zelda.dev'] = '1'`, off by default; it survives a reload and
  goes into no save or profile. While on, in play and in the menu, one line lies
  along the top edge inside the safe area (`DevStrip.vue`: an HTML element over
  the canvas, no pointer, `aria-hidden`, 8 px Neon Pixel in lilac at a third of
  its strength): `60 FPS · UP 0.00 MB · DN 1.8 MB · V 86`. The shell adds its
  12 px to the top safe inset (`safeInsets`), so the HUD, the corner, the menu's
  pages and the Escape pill stand a row lower. It is written anew twice a second.
  - **FPS**: frames the shell painted in the last half second, with the current
    pace tag when throttled (`30 FPS (ON TWOS)`, `12 FPS (RESTING)`). A menu
    page is painted once, so it reads 0 there.
  - **On Twos** (`pace.ts`): `everyNth(now, facts)` and `snapDt` cap 120/144 Hz
    displays to 60 Hz while stepping the engine every rAF so input wakes on the
    exact same frame. After 0.9 s of calm (no input, motion, foes, dialog, or
    effects) rendering drops to 30 FPS on twos (keeping 30 Hz low-power screens
    at 1:1), and after 20 s to 12 FPS on the pose clock. (After the same 20 s
    the hero sits down, and Luna four seconds later, unless a foe is near:
    `SIT_AFTER` in `renderer.ts`, on its own clock.)
  - **The Test Card** (`card/{tour,meter,run}.ts`, `card/TestCard.vue`,
    `scripts/zelda-lab/card.mjs`): DEV MODE only. Pressing `TEST CARD` on `LOG`
    sets `sessionStorage['zelda.card'] = '1'` and reloads `/` so the run
    measures a real cold start; `Zelda.vue` dynamically imports `./card/run`
    only when the flag is set (0 B on `/`). It runs on a borrowed save
    (`CARD_SAVE`, zero writes to `localStorage`, profile sync, or wallet)
    through eight scripted stations (~1 min), recording frame times (median,
    p95, max, >25 ms), per-door dark durations (`doorMs`), Station 4 channel sweeps (`setStageCardOverrides` in `stage.ts`), `linkProgram` calls, texture upload bytes, WeakRef live
    canvases/MB, and first-picture ms. At the end, `TestCard.vue` shows a retro
    TV calibration card (eight station bars against a 16.7 ms line plus 1/2/3 px
    shimmer stripes) with `SEND` (via `postFeedback`, `card: 1`, no save) or
    `COPY`, `AGAIN` (reruns with `antialias: false`), and `BACK`.
    `scripts/zelda-lab/card.mjs <url>` runs the same minute headlessly via
    `window.__card`.
  - **DN**: the sum of `transferSize` over the page's Performance entries, the
    navigation and every resource, since it loaded. The browser keeps 250
    resource entries from before the observer is there (a dev server has far
    more), and another origin that sends no `Timing-Allow-Origin` counts as
    nothing.
  - **UP**: the bytes of the **bodies** of requests made with `fetch` and
    `navigator.sendBeacon` while the mode is on (from the world's mount after a
    reload); headers are not counted, nor a stream's body. Two decimals under
    0.1 MB; 1 MB is 1 000 000 bytes.
  - Off, none of it runs: no observer, no element, and `fetch` and `sendBeacon`
    are the browser's own again.

**Controls.** Keys (the first ones; the player changes them on the menu's KEYS
page, see "The keys"): arrows/WASD move; Space/J/Z/Enter = A (sword, talk,
open, lift, throw, use an exit; pressed again, the next hit of the chain;
hold after a swing, release to spin; in a roll, a flip; see "Combos and the hop");
K/X/Shift = B (the item or art in hand); L or C rolls
(once the hero has the blade); Q, or Tab when there is an item, swaps (in the
menu Tab moves the focus); P or an
Escape tap pauses on the menu's ITEMS page (what B holds, to pick from with
the arrows or walk keys and Enter or A; heart pieces, the
current quest), N on its MOVES page (the combos, their mastery, the hop), M on
its MAP page (see "The map"), G on its LOG page (the version, the change list, DEV
MODE on D, older and newer on the arrows and the walk keys), H on its KEYS
page; the key of the open page or
Escape closes it, another page's key turns to it, and PageUp and PageDown turn
to the page beside. In the menu O turns the
sound on or off, T goes to town; V
turns the cassette between Side A and Side B. Holding Escape saves and
goes to town. Starting over
is the NEW GAME machine in Petter's house (see "Saves" below). Touch:
floating stick on the left 60 %; round buttons with pictures and no
letters: A always (its picture says what a press would do now, below), the roll (the hero curled up, a small green
ring over B, beside A while there is no item) once there is the blade, B
(the chosen item or the hop; the hop resting dims and fills from the bottom) and swap (two arrows) once there is an item or the hop, and the
lines call them THE BIG BUTTON, THE ROLL BUTTON, THE ITEM BUTTON and THE
SWAP BUTTON (`keys.ts`; the first goes by its size, since its picture
changes and it is there before the blade. The blade's own lines name the
chain, the hop's the hop and the roll, and the swap is told of by whichever of
the bombs and the hop comes second: `itemText`); on a phone lying on its side
they sit lower and more side by side, the roll a size smaller over B, so
the row stays out of the stick's 60 %; in the top-right corner a tap on the chart (or the stub indoors) opens the menu and a tap on the cassette turns it (paused, the deck holds the menu's buttons: RESUME and the next page round (ITEMS, MOVES, MAP, LOG); on ITEMS SOUND ON/OFF and TO TOWN, and a tap on a cell of the grid puts it on B; on MOVES ITEMS; on MAP VIEW; on LOG nothing more, and OLDER, NEWER and the DEV MODE row are pressed on the page); any tap moves a dialog on (a thumb that lands on the stick's side and stays down is the stick once the lines close);
a tap on the right of the world also swings. The world fills the whole
screen in portrait and landscape; the buttons float half see-through over
it. Installed as a web app the page runs under the notch and the status
bar: the shell measures the safe-area insets (`--app-safe-*`, again whenever they change) and the renderer keeps the HUD
and the dialog box clear of them (`resize(w, h, dpr, safe)`). The bottom
inset it measures is the site's bottom band, `--app-safe-bottom` (see
AGENTS.md), so the dialog box and the button deck stay above it.

**The A button says what it will do** (touch only; beside a keyboard an exit's
plate says its name alone and nothing else names a key). One pure
function decides what a press does: `aPlan` (`engine/action.ts`), which
`stepHero` asks and then acts on; the deck asks the same thing through `aWould`,
once a frame (a few tile and flag look-ups: about 1 µs).

| The pad | `aria-label` | In front of the hero (or in his hands) |
| --- | --- | --- |
| sword, pink ring | Sword | nothing to use: a swing, or what the blade does in his state (the chain, the TEMPEST, the COMET, a shove, the air, a roll); also a locked door without its key (A only says it is locked: no promise), and the rest after a talk (`TALK_REST`) |
| speech bubble | Talk | a person, also across a counter; Luna when no foe is near |
| board on a post | Read | a sign, a moon block without Luna, the newsstand, the NEW GAME machine |
| up arrow | Lift | a pot or a rock |
| arc | Throw | something is carried |
| chest | Open | a chest not yet opened and within reach; the login console, the NEW LOOK stall |
| arch with an arrow | Go in | an exit A uses: a cabinet, a terminal, a booth or a stall that leads away |
| key | Unlock | a locked door, with the key that opens it |
| lever | Pull | a lever not yet thrown; a mirror, a valve; a moon block Luna can push; the viewfinder |
| coins | Buy | a shop's ware |

Before there is a blade the press does nothing where the table says SWORD, and the pad is an empty ring with a cut-here line
for an edge (`aPadOf`); while the hero holds the new blade up, it comes down on the pad once, in 0.4 s (not with
reduced motion). All four pads have the paper's pale edge outside their ring, Side B's cyan one there (`--cut`).

Every answer but the sword has a **cyan ring** (the second cue, for a thumb over
the picture). The button follows an answer once it has held 150 ms
(`A_PAD_HOLD`, `aPad.ts`), so walking past a row of pots does not flicker it,
and falls back to the sword at once when it is no longer true; a change pops from
85 % to full size in 120 ms (not with reduced motion). The picture is never
anything but what the press does (`aWould` is `aPlan`'s picture), in a fight
too: a pot can be lifted and a lever pulled with a foe at arm's length, and the
button says so. A person in front of the hero is skipped while a foe is awake
within 8 tiles (as Luna is): the press swings, and the button says SWORD. Pictures:
`render/spritesPad.ts` (coins: `item_bits`).

A talk branch can end in a two-way question (`ask` on `TalkBranch`: two labels, a reply each; left/right or a tap picks, B closes). The town cat uses it: TALK or PET (2026-10-01). A sign can end in one too (`ask` on `SignAlt`). The pointer starts on the first answer; `from: 1` puts it on the second, for a question whose first answer cannot be taken back (Bo's letter): whoever taps through a talk picks what it stands on.
After lines close, A only swings until it has rested `TALK_REST` (0.35 s, restarted by each press), so mashing through someone's lines never starts them over (2026-10-06).

**A grave for the ghost** (`worn` in `world/overworld.ts`). The rain has had the name off five of the fifteen stones in the Hollow
Graves, one of them is the ghost's, and once he has the hero's ear (the bomb bag, and what he says of the tape) he tells what lay round
it. From then on each worn stone asks HIS or NOT HIS, for as long as it takes; the right one pays at him, once. The five look like the
rest (`KINDS` in `paper/zones/coast/graves.ts`; a new stone keeps it so) until his is found: from then on it has its word and no moss
(`rubbed`). On Side B the rain has not been yet. A stone is not read with a foe awake within three tiles in plain sight, where a sign
is: two zappers live there, and that press is a blow.

**Dungeon pieces: gates and keys.** A gate is an `X` run with one
`gate` mark; it opens for good once its condition holds (`open`: a flag,
plates, `clear`), saved as `gate:<map>.<x>,<y>`. A **held gate** (a `latch`
beside `open`) is open only while `open` holds and shuts again when it does
not, never onto the hero, a walking foe, a block or the echo; once `latch`
holds it is open for good and saved as the others are (a plate, latched by the chest behind the gate, so a hero who
moves the echo from inside is not shut in for ever). A **pot stand**
(`{ t: 'stand' }`, tile `o`, in a dungeon's rooms) gives its pot back: once
the hero's room holds no pot at all (none standing, carried or in the air) for
1.2 s (`STAND_WAIT`), every stand of the room that is free gets one, all
together. (A stand with a `wait` fills on its own clock instead.)
A **trap gate**
(`{ t: 'gate', trap: true }`, in a dungeon's rooms only, no `open` of its
own; with `when` it is no trap until that holds) is a room that locks: it is open, drawn and walked as floor, until the
hero is in its room and clear of its tiles while a foe that counts for
`clear` lives there (every kind but the `eye` and the `blade`); then it shuts,
with the gate's sound and a shake, and is a wall to walkers, rolls, the air
moves, the hook, the disc, shots and pushed blocks (a bomb's blast reaches
past walls, this one too). It opens for good when the room is clear. It waits
to shut while the hook's chain is out, or while a walking foe or a block is in
the doorway. A hero who stands in its tiles is carried inward off them at
about 3 tiles a second (his own input still counts) and the gate shuts behind
him; into a wall, a pit or a foe he is never carried, and then it waits. A death, a warp out or entering any room puts an unbeaten one
back to open, the room's foes reset as always, except a boss whose fight has
begun (`hp < maxHp`, in any room): it stands at home in its first state with
the hit points it had, and its second phase follows them; death restores it
whole. With no such foe left a trap gate never shuts. (A foe with `wakes: '<flag>'`
sits where it is until the flag is set: unseen, untouched, but alive
to the room's `clear`: what waits for `clear` waits for it too.) A beaten trap gate does not count as a solved puzzle: the room's push
blocks still go home. Small keys and the big key are per
keyring (`MapDef.keyring`, `docs/games/wildwood.md`); the big key says it
opens the great door to the King in the Shrine's ring and the great door
"here" in every other. A foe that `carries` a key needs a `once` flag
(`validate.ts`), or it would come back with another; none is placed. A reward that is to lie where a foe fell is an `item` mark with
`appear: { flag }` (the foe's `once`) and `atFall`.

**The Dictaphone** (`engine/echo.ts`; item `echo`, a B item, got from BERT in the Understory; THE ECHO before that,
and still `echo` in the code). It leaves a take of the hero, called the echo here: WHEN YOU CUT, IT CUTS.
- *Leaving one.* B leaves an echo where the hero stands, facing as the hero
  faces; B again moves it. It cannot be left on a pit or water, on or against a
  crystal block or a view block (nothing may stand where one rises), or in a
  door's tile (a doorway, stairs, an opened lock, a shutter's tiles): B there
  buzzes and the one before stays. It is gone when the hero leaves the room,
  dies or warps, when something solid takes its tile (a chest appearing), and
  out in a land once the hero is a screen away. `GameState.echo`, never saved.
- *Weight.* It weighs one, as the hero does: it holds a light plate, is half of
  a heavy one, balances a scale pan, and holds a plain plate `_` down as a
  block does. It holds the plain plates of every dungeon, by design (the
  Shrine's, Horizon Lab 1's, the Deep's). Nothing is
  pushed onto it.
- *The blade.* Every blow of the hero's blade is struck by the echo too, at the
  same moment, from where it stands: each hit of the chain, the spin, the
  comet, the tempest, the flip's chop and its ring. Same reach, arc and damage,
  centred on the nearest thing a blade can hit within that reach (a foe, a
  lever not yet thrown, a crystal switch, a pot), else along its own facing. It
  shatters the pots it sweeps, which the hero's own blade does not.
- *Its blows* carry `HitSource` `'echo'`. To armour it is the blade (a shield,
  a tough foe's poise and its opening's five), but it keeps its
  own mercy on a foe (`Enemy.echoInvuln`), so its blow and the hero's both
  land. It never hurts or shoves the hero (no shield's shove, no zapper's
  shock), spends no SLIP's edge, feeds no art and counts for no combo.
- *Foes* neither see it nor strike it. A walker goes round it as round a pot;
  a charge goes through it.
- *The picture.* The hero's own frames in two tones of cyan at about 60 %
  (`echoSprite`), its
  swing frames and blade while it cuts, a soft ring on the floor under it. A
  call and its echo when it is left (`echo`), the blade's swish a little lower
  when it cuts (`echoCut`).

**Saves (on the profile since 2026-09-23).** The save belongs to the
browser's Hall of Fame player — the same pilot as the scores and the Hangar
ship. Nothing is written before the hero has the blade, so a visitor who
only walks round the town never becomes a player. `localStorage.zeldaSave`
(`SAVE_VERSION` 2: continue point, max hearts, inventory, flags, rng, play
time, `savedAt`) is the instant copy; every write also goes to the
player's slot `zelda` through `POST /api/save` (`composables/useGameSave.ts`,
one request in flight, keepalive). Written on every map entry, item,
secret, door, gate, boss, respawn, exit, TO TOWN and when the tab is
hidden. The server takes up to 32 KB of JSON (`SAVE_GAMES`; a bigger write is
refused and the client says nothing): a save with everything in the world done
is about 9 KB. What B holds is one of `B_ITEMS` (`types.ts`: the hook, the
disc, bombs, the echo, the arts); a save naming anything else loads with
nothing in hand. What a save's `inv` holds that the game has no use for (the
parked places' treasures, `docs/worlds/parked.md`) rides along in
`Inventory.kept` and is written back as it came. `Inventory.takes` is what the cassette has of him
(eleven strings at most, 2 KB in all; "The takes"), and `Inventory.under` what it had of him in the games before. A save from past the King that lacks THE
B-SIDE is given it as it is read, with the flag `tape.loose`: he is told once, down in the
world (`tellLoose`), and shown it like one picked up. On load the shell starts on the local copy and pulls the slot in
the background; `reconcile` in `progress.ts` keeps the newer write, and a
newer profile save replaces the run at the next calm frame only if this
session has not saved yet. A new game (a cleared slot, remembered locally
as `zeldaClearedAt`) is not undone by an older copy. Winning keeps the run
(since 2026-09-24): the save is written with the prism taken, the win is
counted and the best time sent; after the ending the hero plays on where
the prism was, and only the NEW GAME machine clears the save. While the Prism
is still held up, or the ending's pictures are not over, nothing is won yet, so a
save made then (`toSave`) has it on its pedestal, to be taken again. (A save from
before the pictures, with the Prism but without the flag `won`, gets the flag as it is
read, and is not shown them.) Best
times meet at the lower (`zeldaBest` locally, `best_seconds` on the slot,
which also counts clears). The Hangar shows QUEST n/12 from the slot. A player is
still one browser, so the save does not follow a person to another device unless
they sign in, which gives the browser the account's profile
(`composables/useAccount.ts`). The player's keys live in a slot of their own,
which a new game leaves alone (see "The keys").

**Coast saves** (2027-01-01). The expanded Whisper Woods adds 40 columns before Night Market at x=68.
The path from town to the market stays on the same map. Earlier saves lack `coastWidth`. On load,
`widenCoast` converts their 104-column tile flags and explored squares, including the square split by the
new path. The next save records width 144. Future changes to existing map dimensions require a migration
and an old-save round trip test. Separate regions like Eastwood can join the atlas at the edge.

**Bits are the site wallet** (2026-09-26). The bits the hero finds and
spends are the same bits Mini World uses (`composables/useWallet.ts`,
localStorage `phareim.wallet` plus the player's server balance). The
engine still just counts `inv.bits`; the shell bridges it
(`themes/zelda/wallet.ts`, tested in `tests/zelda-wallet.test.mjs`): every
new game state takes the wallet's balance, each frame's change in
`inv.bits` becomes a wallet op (reason `shrine`), and a change from
elsewhere (another tab, Mini World, the server) lands in the purse. The
hero carries at most `MAX_BITS` 9999 (the HUD counter grows to four
digits); a bigger wallet shows 9999 here and stays exact in the wallet.
The save still writes `bits`, but the wallet is the truth. Once per
browser (flag `zelda.bitsInWallet`) the bits of a save from before the
wallet move into it. One-time bits (a chest, a floor item, an NPC's gift)
pay once per browser, not once per run (localStorage `zelda.paidBits`,
seeded from the flags of every save the shell loads): after START OVER, or
on a visit before the sword when nothing is saved yet, the chest opens
again but the wallet stays where it was. Enemy drops always pay.

**The hero's look** (the NEW LOOK stall, 2026-10-13). East of the fountain,
where the town's copy of the Keeper's hut stood until the one-world merge,
is a stall: a mirror, a stylist behind the counter and a mannequin that goes
through looks. A at the counter opens the mirror (`LookBooth.vue`, the
shell's `look` panel, opened like the login console's). Every part of the
hero is a row there: hair (short, long, ponytail, pigtails) and its colour,
what is on the head (headband, bow, nothing) and its colour, skin, shirt,
stripe, belt, what is worn below (trousers, shorts, skirt, dress) and its
colour, shoes. BOY is the hero as first drawn, GIRL the same hero with long
hair, a bow and a skirt, RANDOM rolls one, MY FIGURE (only when a made
figure dresses the hero, see below) goes back to wearing that, and five
milestone presets (`SECRET_LOOKS` / `unlockedLooks` / `applySecretLook` in
`render/heroLook.ts`: `SIDE B`, `SUNSET`, `ALMA`, `INKED`, `MASTER`) appear as their
flags are earned, preserving the player's chosen skin tone while keeping every
row editable; the mirror reflects Side A / Side B lighting once THE B-SIDE is owned. The mirror shows the real frames walking in three directions and
holding a find up. Nothing is worn before WEAR IT; NEVER MIND, Escape or a tap
beside the box leave the hero as they were.

- **The shape** (`render/heroFrames.ts`). The hero's 27 frames are no longer
  written out: `heroFrames(shape)` composes them from a head per direction
  for the hair style, what is worn on the head drawn over it, a torso and the
  legs for what is worn below. Hair that falls past the chin is laid over the
  finished frame; the frames that redraw arms or legs (attack, carry, push,
  hurt, the find held up) take the shape into account one by one. A dress is
  the skirt's cut in the shirt's colour. `DRAWN_SHAPE` gives the hero as
  first drawn, and `tests/zelda-look.test.mjs` holds those frames to
  `tests/zelda-hero-drawn.json` pixel for pixel: change a drawn frame on
  purpose and that file changes with it.
- **The colours** (`render/heroLook.ts`). A `HeroLook` is the shape and eight
  colours; `lookPalette` maps them onto the hero's palette letters (listed in
  `render/heroColors.ts`). A colour left at the drawn one keeps the drawn
  shade beside it, any other gets its shade mixed from it, so a choice can
  never get a shade that does not belong to it. `LOOK_OPTIONS` is the list
  the booth shows (curated names, no free colour picker); a new hair style
  or garment is a new entry in `heroFrames.ts` and one name there.
- **Where it is kept.** localStorage `zelda.heroLook` (the look, and under
  `over` the made figure's colours it was chosen over), on this browser only:
  it does not follow the account to another device (the save and the bits
  do). `render/sheet.ts` `setHeroLook` swaps the rows and the palette of the
  `hero_*` canvases and nothing else. Another account signing in on the
  browser clears it with the other local copies.
- **Looking at it.** `node scripts/zelda-lab/hero-sheet.mjs <out.png>
  [look …]` draws every frame of some looks without a browser;
  `HERO_LOOK=girl node scripts/zelda-lab/shot.mjs <dir> r-look` renders the
  stall with a dressed hero; `scripts/zelda-lab/look-shot.mjs <devUrl>
  <outDir>` opens the mirror in the dev server on a desktop and a phone and
  checks WEAR IT, NEVER MIND and Escape.

**A made figure's clothes** (2026-09-26). With no look chosen at the stall,
the hero wears a made figure's colours: when localStorage
`figur.heroColors` holds Lag Din Figur's active figure, or else
`miniworld.heroColors` the active Mini World person's colours (both
`HeroColors`; the figure wins, Petter's call), `render/heroColors.ts` maps
them onto the hero's palette letters (hair, headband, skin, shirt and its
stripe, belt, trousers; shoes are `E` and the open mouth `M`, so they
recolour apart from the white and pink they share) and `setHeroColors` in
`render/sheet.ts` rebuilds only the `hero_*` canvases. The newest choice is
worn (`wornLook` in `render/heroLook.ts`): a look from the stall, until the
figure is changed or made after it; then the figure's colours again, and the
shell forgets the look. The stall's MY FIGURE does the same by hand. Both are
re-read on the `storage` event and when the tab comes back. Neither: the hero
as drawn.
`HERO_COLORS='<json>' node scripts/zelda-lab/shot.mjs <dir> r-sword`
renders a hero in a figure's colours.

**Live art from the studio** (2026-10-20). Sprites can be redrawn at
studio.phareim.no (repo `phareim/studio-web`) and published without a deploy.
- **What the studio edits.** `scripts/export-sprites.mjs` runs first in
  `npm run build` and writes `public/studio/neon-shrine.json` (gitignored):
  the palette and every sprite in `SPRITES` as rows, plus the commit. The
  studio fetches it from the live site, so it always edits against what is
  deployed.
- **How the game takes it.** `render/live.ts` (`startLiveSprites`, called first
  in `Zelda.vue`'s `onMounted`) applies the copy kept in localStorage
  `studio.live.neon-shrine` before the first frame. It then asks
  `https://studio.phareim.no/live/neon-shrine.json` (public, no cookie, 4 s
  timeout), and again when the page comes back to the foreground, at most once
  a minute. The rows go through `setSpriteOverrides()` in `render/sheet.ts`,
  the one place sprites are built: registry names at their drawn size only,
  and only the changed names' canvases are rebuilt. The deck's button icons
  are made again when new art arrives. Any failure keeps the drawn art.
- **Drafts in the game.** `?sprites=draft` asks the studio for the unpublished
  drafts with the Reader cookie instead (only Petter gets them), and never
  keeps that copy.
- **Added frames** (2026-10-20). The studio may give an animation more frames
  than were drawn (`blob_2` after `blob_0`, `blob_1`; up to 8). The renderer
  steps through `frameCount(prefix, own)` from `render/sheet.ts` instead of a
  fixed `% 2`: the foes, the folk and beach people, the bomb, the disc, the
  poof and boom effects, the campfire and the tank. An added frame needs the
  size of the animation's frame 0 and an unbroken run; anything else is
  skipped. Each frame plays as long as before, so the loop gets longer (the
  effects' lifetime grows with their frames). Poses that hold one frame (a
  blob's hop, a bat at rest, a knight's charge speed) keep theirs. The studio
  lists the animations that may grow in its adapter (`packs/neonShrine.ts`
  `grow`); a call site added here needs a line there too.
- **What it does not reach.** The hero's frames while a look or a made figure
  is worn: those come from `heroFrames()` (the studio keeps the hero
  read-only). Canvases other modules build from sprites and cache themselves.
  Other new sprite names: the renderer chooses names in code.
- **Checks.** `tests/zelda-live.test.mjs` (in `test:zelda`): the format check,
  the size rule, the kept copy before the fetch, draft mode, a dead studio.

**Exits.** An `exit` marker (`ExitDef` in `types.ts`) is a way out of the
game: walk onto a door exit, or press A at a solid one and read its lines,
and the door closes; when it is shut the engine emits `{ type: 'exit', id,
to }` and stays in mode `exit`. All exits are in the town (cabinets, board,
HANGAR door, kiosk, DJ booths, terminals); the shell saves and navigates.
Walking within 3 tiles of a theme cabinet (`cabinetAhead` in `dungeonLoad.ts`, `near` emit from `Zelda.vue`) prefetches that theme's landing chunk on idle (`themes/portal/Landing.vue`, skipped under `Save-Data`); if a deploy invalidated the old build, it triggers `app:manifest:update` (with a one-shot `sessionStorage`-guarded reload fallback in `themes/index.ts`) so the cabinet still opens cleanly.

**Checks.** `npm run test:zelda` (run by the deploy; the Wildwood's own checks
are in `docs/games/wildwood.md`; how tests are written: `docs/site.md`). Played
end to end through `stepGame`: the first minute, a save and where it continues,
exits, talks, the chain and the roll, and a **full scripted run** from the hut
to the Sun Prism with a path-finding walker (god mode, bosses killed directly;
`zelda-engine`); each boss fought by a scripted hero (`zelda-gauntlet`); every
gate walked into its land and back (`zelda-world`, which also holds the real
world's validator and the page length); that every chest, key, locked
door and gate can be reached in some order with only what the world gives
(`zelda-reach`: the validator does not prove order); that the hero can
get back to the town from every tile he can stand on, in both view rules, with
every item in hand and the hook at its own range (`zelda-strand`, the way-back
gate: it names the map, the tiles and the way in; puzzles, locks, side maps and
diagonal aims are outside it); and every save shape of
earlier builds loaded and played (`zelda-old-saves`, fixtures in
`tests/zelda-old-saves.json`: a change that drops or renames something a save
holds adds its old shape there). The HUD, the corner and the MAP page on every
screen are the layout matrix (`zelda-layout`). The dungeon pieces (trap gates, the B items, the save cap, key carriers) are
`tests/zelda-kit.test.mjs`; `SAVE_SIZE=1` prints what a full save holds. The
view rule is `tests/zelda-view-rule.test.mjs` (every mover on
both sides, the refusals, a scripted solve, the validator's failures); the A button's picture `tests/zelda-action-button.test.mjs`, the side view
`tests/zelda-side.test.mjs`, the Paperwood storm `tests/zelda-storm.test.mjs`,
frame pacing `tests/zelda-pace.test.mjs`, diorama craft `tests/zelda-diorama.test.mjs`, cabinet preloading `tests/portal-preload.test.mjs`, and the Test Card `tests/zelda-card-tour.test.mjs` / `tests/zelda-card-meter.test.mjs`. The shell (`Zelda.vue`) is not run by these: after a
change to it, run `npm run smoke:zelda` against `npm run dev`
(`docs/site.md` → "How tests are written here").
The town's own
checks are `test:portal`. `node scripts/zelda-lab/shot.mjs <outDir>
[scenes]` renders the real renderer for named scenes without Nuxt (`r-*`
are the town, `r-road` the coast road); `scripts/zelda-lab/cdp.mjs` is a
small DevTools driver (no puppeteer on Sleeper) for headless play in the
dev server, which exposes `window.__zelda` (and `__portal`) in dev only.
Headless play verified 2026-09-24 (see `docs/games/portal.md`). **Not
yet:** physical-phone feel, music heard by a person, full manual
play-through.
