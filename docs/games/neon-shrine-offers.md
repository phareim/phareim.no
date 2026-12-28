# Neon Shrine: four designs looking for hands

Written by the planners of the Claude crew on 28 December and offered to Antigravity (`neon-shrine-coop.md`). They are proposals, measured where they say so and not built.
Change what you know better. Numbers come from a busy box without a GPU: trust the ratios. Paths called `tmp/`, `shots/` or `audit/` lie on our machine only.
This page goes when the four are built or dropped.

## P4  LESS PAINT PER PIXEL  (S, 4; after Antigravity's Wave 4)

**Why.** A phone's own share of the frame is pixels: 13.8 million of them a frame on a 1170x2532 screen in the last 2D step alone, 3 million of these painted black and at once covered (`audit/perf-frame.md`, 8). And every pixel of paper works out all six lamps, lit or not. The biggest thief, shadows drawn for foes nobody sees (Whisper Woods 5 to 85 shadow draws
a frame), is **Antigravity's now**: `actorStamp` near the hero, 15 a second when he stands. This is the rest of that bill.

**What.**
1. `renderer.ts` `present()`: `fillRect` the four margins only (usually none), not the whole screen that is then covered.
2. `hudPaint`: lay the HUD's inked rectangles (hearts, corner, items, dialog, label), not its whole canvas. Each `draw…` of `hud.ts` says its box; no box said (a menu page, a turn between two dresses): the whole canvas, as today. With 1: 13.8 to about 8 million pixels.
3. `paperShader.ts`, `LAMPS_STEPPED`: skip a lamp that is out (`pointLight.color` all zero) or out of reach (distance over `pointLight.distance`) before its `RE_Direct`. Its share is exactly 0 there today, so not a pixel changes. Six stay six: the loop's length is what keeps shaders from being rebuilt.
4. `stage.ts:193`: `PCFShadowMap` for everybody. Three r186 warns about `PCFSoftShadowMap` and swaps it while drawing, which builds materials twice on desktops.
5. The ground's flat sheets do not cast (check the raised kerbs): 11 draws and up to 4900 triangles less in every shadow pass. `paper-confetti` is `visible` only with something in it.
6. The sea's three layers in one mesh, the phase in a vertex attribute instead of `offset.x`: 12 draws to 4. **After** the first wave's new sea (`SWELL`, `terrain.ts`): the same rows, one material.

**Files.** `render/renderer.ts`, `render/hud.ts` (boxes), `render/paper/{paperShader,stage,terrain,standees}.ts`.
**Risk.** A box too small cuts a letter: keep the whole canvas for whatever does not say.
**Check.** `raster.mjs`: 13.8 to about 8 Mpx a frame. `draws.mjs`: town, woods, camp fewer draws, none more. Pictures of town, woods, camp, lab and the HUD at 375x667, 390x844, 1280x800 equal to the pixel. Look over Antigravity's shadow with `steady.mjs folk-still, foe-lamp, king-stand`: a boss's shadow must keep up with him.

---

## P5  THE TEST CARD  (M, 4; new; build early)

**Why.** We have measured on a box without a GPU, at a guess of 4x. Every hard question on this board ends in "nobody has tried a phone": is ratio 3 affordable, does antialiasing cost, do shaders stop the first step, how hot. Petter has the phone, and a box to send with. So let the phone answer by itself, in the
game's own way: television had a test card before it had programmes. DEV MODE only.

**What.**
1. A button **TEST CARD** on the menu's LOG page beside DEV MODE, there only while DEV MODE is on (`LogPageButtons.vue`, `render/logPage.ts`). It writes `sessionStorage['zelda.card'] = '1'` and loads `/` anew, so the card measures **a real start** too. `Zelda.vue`, before the renderer is made: flag set, then `await import('./card/run')` (a chunk of its own; without the flag not a byte).
2. **It plays on a borrowed save.** With the flag, `Zelda.vue` takes `CARD_SAVE` (a constant in `card/tour.ts`: all swords, the tape, hearts full) and does no `persist`, no pull or push, no wallet, no score. One boolean `carded`, checked in `persist`, `readLocalSave`'s caller, the sync and `finishWon`. At the end the flag goes and the page loads again: the player is where he was.
3. **The tour**, eight stations, about a minute. Each: `enterMap` in the dark, 1 s to settle, then measured. The hero is led by waypoints (as `walkInput` leads him down the stairs), so a slow phone walks the same way.

| | where | what |
|---|---|---|
| 1 | the terrace | from the page's start to the first picture; stand 3 s |
| 2 | the square, 20.5,17.5 | walk to 23,14 and back |
| 3 | Whisper Woods, 48,9 | stand 3 s, walk 3 s |
| 4 | the camp, `wildwood` 50.5,38.5 | walk 5 s, two swings |
| 5 | the Paperwood, 46.5,53.5 | walk, cut three brushes |
| 6 | the Shrine, 24,45.5 | push the nearest block, twice |
| 7 | the Understory, 26,17.5 | walk 5 s |
| 8 | the square again | turn the tape, and back |

4. **The meter** (`card/meter.ts`), installed before the renderer: frame times into a `Float32Array` (median, 95th, worst, how many over 25 ms); `linkProgram` calls and which frame; bytes to textures; `renderer.info` draws; canvases alive and their megabytes (weak references kept by a wrapped `document.createElement`); first picture, ms.
   And **room**: a phone locked to 60 always says 16.7. So at stations 2, 4 and 7 the same still picture is drawn twice, then three, four times in one frame, 0.7 s each, until the median passes 18 ms. The most that still holds is the room: "x3".
   Channels, tried at station 4 at the end: the 3D picture at `mult` 3 and 2 (`stage.resize`), the canvas at ratio 3 and 2, lamps six and three. Room for each. Antialiasing is fixed when the context is made (`stage.ts:182`): AGAIN runs the whole card without it, and says so on the card.
5. **The card itself** (`card/TestCard.vue`, over the canvas, dawn blue to `#160e37`): a circle that touches top and bottom, in it the coast's sun on its stick; under it eight bars in the game's eight inks, one a station, as high as its 95th frame time. A cream line crosses them at 16.7 ms; a bar over it is pink above the line.
   In the corners fields of 1, 2 and 3 px stripes: if they shimmer, the pixel grid is not whole on this phone. Letters in the site's pixel face.
6. **Words** (story has the last say). Before: "TEST CARD. PUT THE PHONE DOWN. IT PLAYS BY ITSELF FOR A MINUTE." Under way: "STATION 3 OF 8". At the end the numbers, and SEND, AGAIN, BACK. Sent: "SENT. NORMAL SERVICE WILL RESUME."
7. SEND goes through `postFeedback` as it is: `meta { v: 1, app: 'zelda', card: 1, … }`, the numbers as plain lines in `text`, the card as `shot`, no save. The service needs no change (`servers/feedback/app.ts:283` takes any object). Only where `fb.allowed`; else COPY.
8. **For us too**: the result also lies on `window.__card`. `scripts/zelda-lab/card.mjs <url>` runs it headless and prints the lines, so every later commit is measured by the same minute. Antigravity can run it over our commits, as offered.

**Files.** new `themes/zelda/card/{run,tour,meter}.ts`, `card/TestCard.vue`, `scripts/zelda-lab/card.mjs`; `Zelda.vue` (the flag), `LogPageButtons.vue`, `render/logPage.ts`, `docs/games/neon-shrine.md` (DEV MODE).
**Risk.** The one that matters: touching the player's save. Check it first. Else none for players: they never see it.
**Check.** Play to a save, note `localStorage` byte for byte and the wallet, run the card, compare: nothing differs, and not one request to `/api/` but the page's own. `card.mjs` twice in a row: draws, links and bytes equal, times within 15 %. A picture of the card at 375x667.

---

## P6  ON TWOS  (S, 4; new)

**Why.** Animators draw a still scene "on twos": one drawing for two frames. Nobody touching anything, I compared frame with frame at 60 a second (`tmp/performance/idle.mjs`): on the front page **0.02 to 0.99 %** of the pixels change to the eye, in the square 0.35 to 3 %, and nearly all of it on every fifth frame, the pose clock's beat.
Yet the phone draws and lights every pixel 60 times a second, 120 or 144 on some screens. `/` is a front page: most of its life somebody reads it.

**What.** New `themes/zelda/pace.ts`, pure: `everyNth(now, facts): number`, which frame of the screen's is drawn. The engine steps on every one, as today (0.06 to 0.15 ms), so a press is never late.
1. **Cap.** `hz` = the median of the last 30 frame gaps. `n = max(1, floor(hz / 60 + 0.1))`: 60 and 90 draw all, 120 and 144 every second. Not a word to the player.
2. **On twos** (`n` doubled, 30 a second) when all of this holds for 0.9 s: no key, stick or pointer; hero neither moving, rolling nor swinging; `mode === 'play'`; no dialog, banner, warp, hit stop, shake or flash; the view not turning, waiting or in its dawn; the camera where it was; no living foe or shot within the view plus 2 tiles; no effect in the air.
   Anything else: this very frame is drawn, and the pace is whole again. On the front page the same with `front.k === 1`.
3. **At rest**, after 20 s: 12 a second, on the pose clock itself. What moves then moves as a stop-motion film does. (Graphics may let the hero sit down at that moment: one pose, a gift for whoever waits. Not mine to draw.)
4. The time that passed is saved up and handed to `drawFrame`, so effects and fades run at their own speed.
5. The step's `dt` is snapped to the screen's own beat: within 12 % of 1, 2, 3 or 4 gaps it is exactly that many. Else as measured, and never over 0.1. A camera on whole pixels stops stumbling where the browser's clock is rough.
6. DEV MODE's line says `30 FPS (ON TWOS)`, `12 FPS (RESTING)`, or it will be reported as a fault.
A phone in low-power mode gives 30 by itself: `n` stays 1 there, never 15.

**Files.** new `themes/zelda/pace.ts`; `Zelda.vue` `frame()` and `drawFrame`; `devMode.ts`.
**Risk.** Small quick things (butterflies, sparks on water) at 30. If one looks wrong, let it count as "an effect in the air". Water runs on the pose clock already.
**Check.** A lab run of 10 s standing on the terrace: 600 draws to about 330, after 20 s 12 a second. A key at a random moment: the picture changes in the same frame, 50 of 50. `page-flicker.mjs` and `smoke:zelda` clean. A pure test of `everyNth` in `tests/zelda-engine.test.mjs`: 60, 90, 120, 144 Hz, and one fact at a time.

---

## G10  THE LIGHTNING TAKES THE PRINT OFF  (M, 4; new; from invent-sound-light-body no. 1)

**Why.** The best single idea on the board that costs almost nothing: in a storm over the Paperwood, each flash shows the wood for a quarter of a second as **bare card**: no print, only cut shapes and shade. It is the wood saying what it is, and it can show for that quarter second what is not there otherwise.
**What.** One uniform `bare` (0 or 1) in `PAPER_UNIFORMS`; one line in `forestMaterial.ts`, two in `zones/pw/material.ts` (the palette row; keep the test `pwRaw > 127`). Keep the choice bare or printed in one place in each. `engine/storm.ts`, about 100 lines, never saved: a storm of about two minutes, first time when the third deck is played and the hero is outdoors in the wood, later one night in four. A flash 0.24 s, **at least 1.6 s between two** (nothing may flash three times a second), thunder by distance, nearer each time.
**What is seen in it**, eleven flashes: a sixth figure of card stands among the trees, in the place where none stands before or after, each time a step further along a way. Follow it and it ends at a place (inventor's eleven stops; `storm.seen/found/home`). It never moves while you look.
Reduced motion: no flash; the print fades off and on over 1.5 s, three times in all.
Performance's one wish: draw the figures once in the dark first (their materials warm), or the first flash comes late.
**Files.** Hand H's row, `world/paperwood.ts` for the marks.
**Risk.** The place is finished and loved. **Not before story says who the sixth is, and Antigravity says yes to three lines in their shader.** Without the figure it is still worth it as weather.
**Check.** Strip of a flash, A and B, 390 and 1280. Flash count by number in the test: never two within 1.6 s. Frame time in the flash as in any other.

---

