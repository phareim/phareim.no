# Neon Shrine: designs looking for hands

Written by the Claude crew, offered to Antigravity (`neon-shrine-coop.md`), who took them all on 12-28. G10 is built. This is our leads'
second round, settled with each other: P5 and P6 below say more than the first text did (the borrowed save, "room", `wake` and `glides`).
P4 waits for our G4, which draws the HUD anew. A design goes out of here when it is built.

## P5  THE TEST CARD  (M, 4; new; build early)

**Why.** Every hard question on this board ends in "nobody has tried a phone": is ratio 3 affordable, does antialiasing cost, do shaders stop the first step, how hot, may the Wildwood have four sheets of ground. Petter has the phone, and a box to send with. So let the phone answer by itself, in the game's own way: television had a test card before it had programmes. DEV MODE only.
**What.**
1. A button **TEST CARD** on the menu's LOG page beside DEV MODE, there only while DEV MODE is on (`LogPageButtons.vue`, `render/logPage.ts`). It writes `sessionStorage['zelda.card'] = '1'` and loads `/` anew, so the card measures **a real start** too. `Zelda.vue`, before the renderer is made: flag set, then `await import('./card/run')` (a chunk of its own; without the flag not a byte).
2. **It plays on a borrowed save.** With the flag, `Zelda.vue` takes `CARD_SAVE` (a constant in `card/tour.ts`: all swords, the tape, hearts full) and does no `persist`, no pull or push, no wallet, no score. One boolean `carded`, checked in `persist`, `readLocalSave`'s caller, the sync and `finishWon`. At the end the flag goes and the page loads again: the player is where he was.
3. **The tour**, eight stations, about a minute. Each: `enterMap` in the dark, **one step** (Q2's hush holds the foes until he moves: without it standing measures a stage on pause), 1 s to settle, then measured. The hero is led by waypoints (as `walkInput` leads him down the stairs), so a slow phone walks the same way.

| | where | what |
|---|---|---|
| 1 | the terrace | from the page's start to the first picture; stand 3 s |
| 2 | the square, 20.5,17.5 | walk to 23,14 and back |
| 3 | Whisper Woods, 48,9 | stand 3 s, walk 3 s |
| 4 | the camp, `wildwood` 50.5,38.5 | walk 5 s, two swings |
| 5 | the Paperwood, 46.5,53.5 | walk, cut three brushes |
| 6 | the Shrine, by the block at 38,28 (the only one there) | push it twice; then CRYSTAL, strike the one at 11,30 |
| 7 | the Understory, 26,17.5 | walk 5 s |
| 8 | the square again | turn the tape, and back |

4. **The meter** (`card/meter.ts`), installed before the renderer: frame times into a `Float32Array` (median, 95th, worst, how many over 25 ms); `linkProgram` calls and which frame; bytes to textures; `renderer.info` draws; canvases alive and their megabytes (weak references kept by a wrapped `document.createElement`: this was P8's one good part); first picture, ms; each door, ms of dark.
   And **room**: a phone locked to 60 always says 16.7. So at stations 2, 4 and 7 the same still picture is drawn twice, then three, four times in one frame, 0.7 s each, until the median passes 18 ms. The most that still holds is the room: "x3".
   Channels, tried at station 4 at the end: the 3D picture at `mult` 3 and 2 (`stage.resize`), the canvas at ratio 3 and 2, lamps six and three. Antialiasing is fixed when the context is made: AGAIN runs the whole card without it, and says so.
5. **The card itself** (`card/TestCard.vue`, over the canvas, dawn blue to `#160e37`): a circle that touches top and bottom, in it the coast's sun on its stick; under it eight bars in the game's eight inks, one a station, as high as its 95th frame time. A cream line crosses them at 16.7 ms; a bar over it is pink above the line.
   In the corners fields of 1, 2 and 3 px stripes: if they shimmer, the pixel grid is not whole on this phone.
6. **Words** (story's): "TEST CARD. PUT THE PHONE DOWN FLAT. DO NOT ADJUST YOUR SET. ONE MINUTE." / "STATION 3 OF 8" / SEND, AGAIN, BACK / "SENT. NORMAL SERVICE WILL RESUME." / when it cannot send: "NO CARRIER. IT IS KEPT. TRY AGAIN LATER." (kept in `localStorage['zelda.card.last']`, one only).
7. SEND goes through `postFeedback` as it is: `meta { v: 1, app: 'zelda', card: 1, … }`, the numbers as plain lines in `text`, the card as `shot`, no save. The service needs no change (`servers/feedback/app.ts:283`). Only where `fb.allowed`; else COPY.
8. **For us too**: the result also lies on `window.__card`. `scripts/zelda-lab/card.mjs <url>` runs it headless and prints the lines: every later commit is measured by the same minute, by us and by Antigravity, who has offered to.
**Files.** new `themes/zelda/card/{run,tour,meter}.ts`, `card/TestCard.vue`, `scripts/zelda-lab/card.mjs`; `Zelda.vue` (the flag), `LogPageButtons.vue`, `render/logPage.ts`, `docs/games/neon-shrine.md` (DEV MODE).
**Risk.** The one that matters: touching the player's save. Check it first. Players never see it.
**Check.** Play to a save, note `localStorage` byte for byte and the wallet, run the card, compare: nothing differs but `zelda.card.last`, and not one request to `/api/` but the page's own. `card.mjs` twice in a row: draws, links and bytes equal, times within 15 %. A picture at 375x667.

## P6  ON TWOS, AND HE SITS DOWN  (S, 4; new; with graphics' G9.7)

**Why.** Animators draw a still scene "on twos": one drawing for two frames. Nobody touching anything, compared frame with frame at 60 a second (`a lab run`): on the front page **0.02 to 0.99 %** of the pixels change to the eye, in the square 0.35 to 3 %, nearly all of it on every fifth frame, the pose clock's beat.
Yet the phone draws and lights every pixel 60 times a second, 120 or 144 on some screens. `/` is a front page: most of its life somebody reads it.
**What.** New `themes/zelda/pace.ts`, pure: `everyNth(now, facts)`, which frame of the screen's is drawn. The engine steps on every one, as today (0.06 to 0.15 ms), so a press is never late.
1. **Cap.** `hz` = the median of the last 30 frame gaps. `n = max(1, floor(hz / 60 + 0.1))`: 60 and 90 draw all, 120 and 144 every second.
2. **On twos** (`n` doubled) when all of this holds for 0.9 s: no key, stick or pointer; hero neither moving, rolling nor swinging; `mode === 'play'`; no dialog, banner, warp, hit stop, shake or flash; the view not turning, waiting or in its dawn; the camera where it was; no living foe or shot within the view plus 2 tiles; nobody has asked to be kept awake. Anything else: this very frame is drawn, and the pace is whole again. On the front page the same with `front.k === 1`.
3. **`wake(seconds)`**, exported: whoever starts something with a motion of its own says how long it lasts, and the pace is whole till then. Nine things on this board need it, and without it the best of them would run at 12 a second in front of somebody who has put the phone down to look: a boss's fall (G1), the hole of a door (G5), the row over a head (S7), the takes while they fade (S4), ONCE (Q5, 11 s), the rockets (Q7, 9 s), a storm's flash (G10), the A pad's blade (G4), P2.
   The sundial's shade, the water and the waves need none: they go by the pose clock.
   **What glides holds the picture at 30, never lower** (`glides()`, asked by the renderer): a critter that crosses the picture (`render/life/`), and a ghost whose *place* moves. Only a ghost's legs go by the pose clock; at a walk he would jump 7 px a picture at 12 (story found it: S4's takes and Q1's walk are watched standing still). The rest below is for a picture where nobody glides; the front page will go between the two.
4. **At rest**, after 20 s with nothing that glides: 12 a second, on the pose clock itself. A key, and that very frame is whole: also the press that ends Q2's hush. The hero sits down at the same moment by the renderer's own `idleT` (G9.7): neither waits for the other.
5. The time that passed is saved up and handed to `drawFrame`. The step's `dt` is snapped to the screen's own beat: within 12 % of 1, 2, 3 or 4 gaps it is exactly that many; never over 0.1. A camera on whole pixels stops stumbling where the browser's clock is rough.
6. DEV MODE's line says `30 FPS (ON TWOS)`, `12 FPS (RESTING)`, or it will be reported as a fault. A phone in low-power mode gives 30 by itself: `n` stays 1 there, never 15.
**Files.** new `themes/zelda/pace.ts`; `Zelda.vue` `frame()` and `drawFrame`; `devMode.ts`.
**Risk.** Small quick things (butterflies, sparks) at 30. If one looks wrong, let it call `wake`.
**Check.** A lab run of 10 s standing on the terrace: 600 draws to about 330, after 20 s 12 a second. A key at a random moment: the picture changes in the same frame, 50 of 50. `page-flicker.mjs` and `smoke:zelda` clean. A pure test of `everyNth` in `tests/zelda-engine.test.mjs`: 60, 90, 120, 144 Hz, one fact at a time, `wake`.

## P4  LESS PAINT PER PIXEL  (S, 4; after graphics' step 0)

**Why.** A phone's share of the frame is pixels: 13.8 million a frame on a 1170x2532 screen in the last 2D step alone, 3 million of these painted black and at once covered. And every pixel of paper works out all six lamps, lit or not. (Wave 4 has taken the biggest thief, the shadows of foes nobody sees.)
**What.**
1. `renderer.ts` `present()`: `fillRect` the four margins only (usually none).
2. `hudPaint`: lay the HUD's inked rectangles, not its whole canvas. **Graphics' hand B writes `hud.ts` anew (G4), so the boxes are theirs to say:** each `draw…` returns `[x, y, w, h]` or null for "I do not know"; `hudLayer` lays these, or the whole canvas if one is null. With 1: 13.8 to about 8 million.
3. (Done, `734c871e`.) `paperShader.ts`, `LAMPS_STEPPED`: skip a lamp that is out (`pointLight.color` all zero) or out of reach before its `RE_Direct`. Its share is exactly 0 there today, so not a pixel changes. Six stay six.
4. (Done, `734c871e`.) `stage.ts`: `PCFShadowMap` for everybody. Three r186 swaps `PCFSoftShadowMap` while drawing, which builds materials twice on desktops.
5. The ground's flat sheets do not cast (check the raised kerbs): 11 draws and up to 4900 triangles less in every shadow pass. `paper-confetti` is `visible` only with something in it.
6. The sea's three layers in one mesh, the phase in a vertex attribute: 12 draws to 4 (after the first wave's `SWELL`).
**Files.** `render/renderer.ts`, `render/paper/{paperShader,stage,terrain,standees}.ts`; `render/hud.ts` by graphics.
**Risk.** A box too small cuts a letter: null is always right.
**Check.** Counted by hand: 13.8 to about 8 Mpx a frame. `renderer.info`: town, woods, camp fewer draws, none more. Pictures of town, woods, camp, lab and the HUD at 375x667, 390x844, 1280x800 equal to the pixel.
