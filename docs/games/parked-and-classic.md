# Parked and classic themes

Russian Block Game is a live, older arcade theme with no doc of its own yet. Breakout is
now Space Paddle — The Odyssey (`docs/games/breakout.md`). Scandinavian Glass, Space and Tufte Desk are parked (`disabled:
true` in `themes/index.ts`): no way in from the portal, still
reachable with `?theme=<id>`.

## Russian Block Game

`?theme=russian` — Russian Block Game (renamed 2026-10-06), ported from
`tetris-theme-legacy`. The old `?theme=tetris` link still opens it; local high
scores (`tetrisHighScore`) and Hall of Fame scores keep their existing storage
keys. Four modes sit right on the start screen: **Classic Marathon** (endless
escalating levels with Neon Zone; the sole mode that submits to Hall of Fame,
never 0), **40L Sprint** (fastest time to 40 lines, local best in
`tetrisSprintBestMs`, plus an optional **Daily Seed** toggle that deals the
same UTC-date deterministic 7-bag sequence to every player with its own daily
PB in `tetrisSprintDailyBest`), **2-Min Ultra** (120-second score attack with
Neon Zone, local best in `tetrisUltraBest`), and **18L Dig / Cheese Survival**
(clear 18 staggered neon basalt garbage lines down to the glowing floor as fast
as possible with fewest pieces, local best in `tetrisDigBestMs` and
`tetrisDigBestPieces`).

**Rules & feel (`themes/tetris/engine.ts`)**: Guideline SRS rotation with full
JLSTZ and I wall-kick tables, 7-bag randomizer (or UTC-seeded daily PRNG in
Daily Sprint) with a 4-piece NEXT queue, Hold piece (once per lock), connected
ghost piece, and 500 ms Extended Placement lock delay with a 15-move reset cap
(resetting only when descending to a strictly lower row) and visual lock heat
pulse. Full and Mini T-Spin detection (3-corner + front-corner + 5th-kick
promotion), Back-to-Back (1.5×), Combo chains, and All-Clear (Perfect Clear)
detection trigger in-board pixel callouts, Guideline bonus scoring, and charge
the **NEON ZONE** meter in Marathon and Ultra. When full, pressing `E` or
tapping `ZONE` freezes gravity (and Ultra's 2-minute clock) for 6 seconds so
completed lines stack at the bottom of the well and detonate together as a
massive **Pentris / Octris / Dodecatris / Astraltris** cascade; topping out
with banked Zone lines detonates the Zone to rescue the run. Game Over displays
compact post-run Mastery Telemetry (PPS, T-Spins, Max Combo, Back-to-Backs,
Perfect Clears, and Garden Blooms) sized to fit 375×667 without scrolling.
Keyboard supports SOCD-safe DAS/ARR (`←/→` or `A/D`), CW (`↑/X`), CCW (`Z`),
soft drop (`↓/S`), hard drop (`Space`), hold (`C/Shift`), Neon Zone (`E`),
pause (`P` / Esc tap), 3 s Esc hold quit, and `1/2/3/4` or `←/→` mode selection
while idle. Touch gestures: drag sideways to move, tap to rotate, fast down
flick to hard drop, slow down drag to lower, up swipe or HOLD to stash; `↺`,
`↻ ROTATE`, `↓ DROP`, `ZONE`, pause/resume and exit buttons work on touch and
mouse. A gesture stops controlling pieces once its original piece locks or
swaps. The board sizes to its actual remaining container space with
ResizeObserver; landscape phones use two columns.

**Look & reactive audio (`stages.ts`, `pixel.ts`, `audio.ts`, `Horizon.vue`)**:
Crystal Garden meets Neon Coast in Neon Shrine's pixels
(`docs/games/pixel-look.md`), evolving across five audiovisual chapters as
levels or progress rise (**01 Dusk Trellis**, **02 Cyan Tide**, **03 Rose
Bloom**, **04 Solar Flare**, **05 Astral Shrine**). Same-colour neighbors join
into one silhouette with luminous veins; Dig garbage strata contrast in dark
amethyst basalt over a glowing bedrock floor that blazes once the final 10 rows
surface; hard drops carve vertical light beams with a damped board bounce; line
clears ripple horizontal shockwaves and open four-petal crystal flowers over
280 ms into rising light seeds; Neon Zone cascades and All-Clears explode in
prism sparks and pixel fireworks across the dusk horizon. Harvested rows plant
up to forty crystal flowers around the town plaza, while the backdrop shifts
sky, sun, aurora ribbons, drifting fireflies and solar shock rings.
`themes/tetris/audio.ts` drives an evolving synthwave step sequencer (shifting
into a dreamy time-dilated crystal arpeggio during Neon Zone) and in-key
musical SFX through `composables/useSound.ts` (`playTone`/`playNoise`), parking
the global radio during runs, keeping it parked on pause, and syncing live with
`SoundToggle`. Reduced motion keeps steady light and skips trails, shake,
shockwaves, fireworks, seeds and the clear bloom animation.

Checks: `heavy -- npm run test:tetris` covers gestures (`tetris-gestures.test.mjs`)
and engine/SRS/T-Spin/scoring/modes/Dig/Daily-seed/Neon-Zone/stages
(`tetris-engine.test.mjs`). The deploy runs it before typecheck. `heavy -x
chrome -- node scripts/russian-lab/garden.mjs <devUrl> <outDir>` checks a real
harvest, movement, hold, Escape pause/resume/quit, phone portrait and landscape
bounds, reduced motion and browser errors.

## Scandinavian Glass

`?theme=scandi` — parked. `themes/scandi/Bubbles.vue` is the one Options
API component in the codebase (moved verbatim rather than ported to
Composition API).

## Space

`?theme=space` — parked. Starfield backdrop (`themes/space/Starfield.vue`).

## Tufte Desk

`?theme=desk` — parked. The tactile paper-on-desk layer from the tufte-viz
design system; it replaced an earlier flat Tufte theme. Carries the ET Book
`@font-face`.
