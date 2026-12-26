# Space Paddle — The Odyssey (`breakout`)

`?theme=breakout`. The cabinet is "SPACE PADDLE" in the arcade; the theme id
stays `breakout` (the URL, the Hall of Fame game id, the saved high score
`breakoutHighScore` and the music key `breakout`). A fast Neon Coast
synthwave arcade breakout across five Odyssey sectors, chain-reaction brick
archetypes, paddle spin/parry/catch-aim mechanics, power synergies, Fever
overdrive, and the Solar Monolith boss anomaly.

## Play

- Start: Enter or tap.
- Move: ← →, A D, mouse, or drag on touch. Fast paddle movement at impact
  imparts **Spin**, curving the ball's flight path.
- Launch / Kinetic Pulse: Space, Enter, ↑, left-click, or tap. Serves stuck or
  Mag-Catch balls first; in flight fires a **Kinetic Pulse** (0.16 s window)
  that **Perfect-Parries** descending balls into supercharged piercing Plasma
  shots and **Counter-Deflects** Solar Monolith hazard orbs back at the boss.
- Pause: P, a quick Esc tap, or the **II** button in the HUD line. The pause
  card has RESUME and QUIT.
- Hold Esc for 3 s: ends the run in GAME OVER (`themes/base/EscHold.vue`).
- Behind the start card the game plays itself (attract mode). Nothing scores
  and lives do not run out.

## Rules (`themes/breakout/engine.ts`, pure)

- **Speed**: 520 px/s at level 1, plus 34 per level, capped at 1100. The ball
  moves in sub-steps of at most 3 px so top-speed balls cannot tunnel through
  bricks, the paddle, or the boss.
- **Odyssey Sectors** (five named sectors cycling across Loops):
  1. **Sunset Horizon** (levels 1, 6, …): classic violet-pink synthwave opener
     with signature Nova and Prism focal bricks.
  2. **Chrome Drift** (levels 2, 7, …): sideways-drifting rows, Volt row-zappers
     and gold Vault targets.
  3. **Pulse Nebula** (levels 3, 8, …): phase-shifting Pulse bricks and **Twin
     Warp Portals** that teleport balls across mid-field with a +6 % speed flare
     and +1 combo.
  4. **Gravity Well** (levels 4, 9, …; planets appear on every even level from
     4): a ringed planet bends ball trajectories while preserving speed; close
     passes award a **Gravity Slingshot** bonus and briefly charge the ball.
  5. **Solar Monolith** (levels 5, 10, …): **Boss Anomaly** stage. An
     articulated three-phase orbital boss patrols above guard pylons with
     destructible left/right wing armor and a glowing Solar Core. It telegraphs
     and fires Plasma Shard hazards (dodge, shoot with lasers, or Counter-Parry
     back into the Core for 3 damage). Defeating it awards `2000 × loop` bonus
     points, +1 life (up to 5), shatters remaining guard bricks, and enters the
     next Odyssey Loop.
- **Brick Archetypes**:
  - `crystal` (1 HP): sunset gem.
  - `stone` (2–3 HP): chrome block with progressive cracks.
  - `pulse` (1 HP, 2× pts): open for 1.2 s, shut for 1.2 s; normal balls bounce
    off shut ones, while Plasma/Nova/Volt break through.
  - `nova` (1 HP): detonates in a neon blast radius, damaging neighbors and
    domino-chaining adjacent `nova`/`volt` bricks in 55 ms hops.
  - `volt` (1 HP): fires a jagged horizontal lightning arc across its entire row.
  - `prism` (1 HP): refracts the hitting ball into a twin (+1 ball up to 12, or
    charges the ball when at cap).
  - `vault` (2 HP, 3× pts): gold bullion brick that always drops a power capsule.
- **Combo & Odyssey Fever**:
  - Consecutive breaks climb multiplier tiers (`×1`, `×2` at 3+, `×3` at 6+,
    `×4` at 10+, `×6` at 15+) and fill the **Fever** gauge (0–100).
  - Reaching 100 ignites **Odyssey Fever** (7.5 s): doubles all score up to
    `×8`, boosts ball impact to Overdrive (2 damage vs stone/boss), warms the
    stage lighting, and accelerates the synthwave grid.
- **Power Capsules** (17 % drop chance; Vault bricks 100 %):
  - `MULTI-BALL (X)` 22, `EXPAND (E)` 16 (12 s), `LASER (L)` 14 (9 s),
    `PLASMA ORB (P)` 12 (8 s — pierces 1-HP bricks, 2× damage), `MAG-CATCH (C)`
    12 (11 s — sticks ball with pixel aim sightline, preserves combo, 2.4 s auto
    release), `TIME WARP (T)` 10 (8 s — 60 % speed), `SHIELD (S)` 8 (one-use
    floor bounce), `EXTRA LIFE (+)` 6.
- **Power Synergies** (unlock automatically when pairs overlap):
  - `EXPAND + LASER → TWIN BEAM`: fires 3 heavy 2-damage piercing railgun bolts.
  - `WARP + CATCH → CHRONO AIM`: 55 % slow-mo, extended sightline, supercharged
    release.
  - `PLASMA + MULTI → SOLAR STORM`: direct brick hits splash damage to a neighbor.
  - `SHIELD + LASER → AEGIS TURRET`: bouncing off the shield fires a free 3-bolt
    heavy salvo + 250 bonus points.
- **Lives**: three at start (max 5). Losing the last ball costs a life and
  clears active powers; losing the last life emits `death` 0.9 s later.

## Look & Audio (`themes/breakout/pixel.ts`, `audio.ts`)

- Built on the shared pixel stage (`docs/games/pixel-look.md`). Each of the five
  Odyssey sectors tints the dithered sky, striped/eclipsed horizon sun, neon
  walls, and scrolling perspective grid.
- Procedural Web Audio in `audio.ts` layers on `composables/useSound`
  (`playTone`, `playNoise`) so it shares the global mute toggle and radio
  coexistence contract: brick breaks climb an A-minor synthwave pentatonic scale
  with combo count, while Nova blasts, Volt arcs, Prism splits, Warp jumps,
  Perfect Parries, Synergies, Fever ignition, and Solar Monolith phases each
  carry distinct synthesized signatures.
- Game feel (`Breakout.vue`): micro hitstop freeze-frames (disabled in attract
  mode and `prefers-reduced-motion`), paddle recoil & thrusters, state-colored
  ball trails, row lightning arcs, warp beams, floating pixel callouts, and a
  canvas Boss HP bar.

## Code

- `engine.ts`: pure deterministic simulation (injected seeded RNG and game clock).
- `pixel.ts`: sector backdrops and sprite painters (7 bricks, multi-mode paddle,
  orbs, capsules, heavy/standard bolts, planet, portals, Solar Monolith boss,
  hazards, lightning, aim sightline).
- `audio.ts`: procedural Web Audio synth voices on `useSound`'s shared bus.
- `Breakout.vue`: canvas loop, hitstop, particles/FX, input, audio triggers,
  Escape/pause handling, and throttled HUD reporting.
- `Landing.vue`: start screen, live HUD (score, sector, hearts, pause button,
  Fever meter, combo/synergy/timer chips), pause card, and game over screen.
  Loads `Breakout.vue` via `defineAsyncComponent`.
- `theme.css`: `--theme-*` tokens and viewport lock (`var(--app-height, 100dvh)`).

## Tests

`heavy -- npm run test:breakout` (`tests/breakout-engine.test.mjs`): covers
speed/anti-tunnelling, lives/game-over/Esc hold, planet gravity & slingshot,
pulse bricks, all 7 brick archetypes & domino chains, paddle spin/curve,
Kinetic Pulse parry & boss counter-deflection, Mag-Catch aim & auto-release,
Plasma piercing, all power-ups & synergies, warp portals, Combo Fever
multipliers, Solar Monolith boss lifecycle & Loop 2 transition, 375×667
safe-bottom layout, and seeded attract/autopilot runs.

## Ties to the rest of the site

- Hall of Fame: `submitScore('breakout', score)` (guarded `score > 0`), maximum
  500 000 (`themes/leaderboard/games.ts`).
- Global radio: parks during live runs (`sound.music.start('breakout')`), stays
  parked while paused (`sound.music.stop(false)`), resumes on game over/unmount
  (`docs/games/global-radio.md`).
- The portal's cabinet 3 (`themes/zelda/world/town.ts`), named SPACE PADDLE.
