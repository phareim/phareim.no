# Space Paddle — The Odyssey (`breakout`)

`?theme=breakout`. The cabinet is "SPACE PADDLE" in the arcade; the theme id
stays `breakout` (the URL, the Hall of Fame game id, the saved high score
`breakoutHighScore` and the music key `breakout`). A fast Neon Coast
synthwave arcade breakout with three selectable arcade modes, ten handcrafted
Odyssey sector layouts, patrolling bumper-pillars and angled prism mirrors,
chain-reaction brick archetypes, paddle spin/parry/catch-aim mechanics, power
synergies, trick-shot medals, Fever overdrive, three escalating Monolith
bosses, and a live AI attract-mode demo.

## Modes

Selected directly on the title screen (or Game Over) via `← →` / `A D` or the
compact mode buttons (`ODYSSEY`, `DAILY`, `RUSH`):

- **ODYSSEY** (default, **Hall of Fame campaign**): the ONLY mode that calls
  `submitScore('breakout', score)` and persists `breakoutHighScore`. Cycles
  through all 10 handcrafted sector layouts across Loops 1 and 2, then
  escalates into Loop 3 and beyond.
- **DAILY SECTOR** (`daily`): deterministic `Europe/Oslo`-date seeded challenge
  (`osloDateKey`, `dailySeed`, `dailySpec`) generating an identical daily
  formation, 2–3 anomaly mix (portals, gravity planet, bumpers, prism mirrors,
  drifting rows, phase pulses), codename, and drop stream for every player on
  that calendar day. Saves a local Oslo-date best in `breakoutDailyBest`
  (never submits to the Hall of Fame).
- **MONOLITH RUSH** (`rush`): escalating 3-boss gauntlet against **Solar
  Monolith Mk I**, **Twin-Core Eclipse Monolith**, and **Prism Crown Monolith**.
  Clearing all three finishes in **RUSH CLEAR!** victory with clear and
  remaining-life bonuses. Saves a local best in `breakoutRushBest` (never
  submits to the Hall of Fame).

## Play

- Start: Enter, tap, or click the start CTA.
- Move: ← →, A D, mouse, or drag on touch. Fast paddle movement at impact
  imparts **Spin**, curving the ball's flight path.
- Launch / Kinetic Pulse: Space, Enter, ↑, left-click, or tap. Serves stuck or
  Mag-Catch balls first; in flight fires a **Kinetic Pulse** (0.16 s window)
  that **Perfect-Parries** descending balls into supercharged piercing Plasma
  shots and **Counter-Deflects** Monolith hazard orbs back at the boss (Prism
  Crown shards refract into twin upward counter-lances).
- Pause: P, a quick Esc tap, or the **II** button in the HUD line. The pause
  card has RESUME and QUIT.
- Hold Esc for 3 s: ends the run in GAME OVER (`themes/base/EscHold.vue`).
- Behind the title screen runs a **Live AI Attract-Mode Demo** (`AI DEMO`): the
  autopilot aims for Nova/Volt/Prism bricks, flicks to impart visible curve
  spin, and fires timed Kinetic Pulse parries across whichever mode is selected.
  Attract mode never scores, never costs lives, and plays no audio.

## Rules (`themes/breakout/engine.ts`, pure)

- **Speed**: 520 px/s at level 1, plus 34 per level, capped at 1100. The ball
  moves in sub-steps of at most 3 px so top-speed balls cannot tunnel through
  bricks, bumpers, mirrors, the paddle, or bosses.
- **10 Handcrafted Sector Layouts** (`STAGE_ROSTER`, `cellPresent`):
  1. **Sunset Horizon** (Lv 1): full crystal wall with signature Nova + Prism
     focal bricks.
  2. **Chrome Drift** (Lv 2): drifting checker vectors, Volt row-zappers and top
     Vault crown.
  3. **Pulse Nebula** (Lv 3): phase-shifting pyramid + **Twin Warp Portals**.
  4. **Gravity Well** (Lv 4): orbital pillars + **Ringed Gravity Planet**.
  5. **Solar Monolith** (Lv 5): **Solar Monolith Mk I** boss anomaly.
  6. **Crimson Citadel** (Lv 6, Loop 2): Twin Fortress towers around a central
     Vault shrine + patrolling **Bumper-Pillar** + ringed planet.
  7. **Prism Corridor** (Lv 7, Loop 2): hollow Diamond Lattice enclosing a
     Prism core + **Angled 45° Prism Mirrors** for supercharged bank shots.
  8. **Phantom Rift** (Lv 8, Loop 2): Twin-Wing Hourglass funnel with a central
     Nova keystone + Twin Warp Portals + Gravity Planet + flanking Prism Mirrors.
  9. **Gravity Gauntlet** (Lv 9, Loop 2): Starburst reactor cross + Gravity
     Planet + dual patrolling **Bumper-Pillars**.
  10. **Eclipse Citadel** (Lv 10, Loop 2): **Twin-Core Eclipse Monolith** boss
      arena with Twin Warp Portals and a patrolling center Bumper-Pillar.
  (Loop 3 Boss on Lv 15 unleashes the **Prism Crown Monolith**.)
- **Arena Elements**:
  - **Twin Warp Portals**: teleport balls across mid-field with +6 % speed and
    +1 combo.
  - **Ringed Gravity Planet**: bends trajectories while preserving speed; close
    passes trigger a **Gravity Slingshot** bonus and charge the ball.
  - **Patrolling Bumper-Pillars**: neon-chrome kinetic rails that kick balls
    (+4 % speed, +50 pts × mult) and deflect standard laser bolts.
  - **Angled Prism Mirrors**: 45° crystal reflectors that cleanly reflect balls
    on specular bank shots, boost speed +4 %, and briefly supercharge the orb.
- **Three Monolith Bosses**:
  - **Solar Monolith Mk I** (`mk1`): destructible left/right wing armor,
    3 phases, 1–3 Plasma Shards.
  - **Twin-Core Eclipse** (`eclipse`): independent Left and Right Eclipse Cores
    (`CORE BREACH!` when one shatters), twin shutters, converging dual bursts,
    portals, and a central bumper-pillar.
  - **Prism Crown Monolith** (`crown`): spired crystal dreadnought with a
    regenerating center Diadem Shield, flanking Prism Mirrors, and 3–5 Prismatic
    Shard fans whose counter-parries split into twin counter-lances.
- **Trick-Shot Medals** (award bonus points, Fever, and celebratory floating
  pixel stamps on the HUD canvas):
  - `PORTAL SNIPE!` (+350): brick kill or boss hit within 1.4 s of warping.
  - `SLINGSHOT KILL!` (+400): brick kill or boss hit within 1.5 s of an orbital
    gravity slingshot.
  - `PARRY ACE!` (+450): brick kill or boss hit with a freshly parried ball, or
    counter-parrying a boss hazard into the boss.
  - `NO-MISS SECTOR!` (+600 × loop): clearing a sector or boss without losing a
    life.
- **Brick Archetypes**: `crystal` (1 HP), `stone` (2–3 HP), `pulse` (1 HP,
  open/shut every 1.2 s, 2× pts), `nova` (radius blast with 55 ms domino
  chains), `volt` (full-row lightning zap), `prism` (refraction ball split up to
  12), and `vault` (2 HP, 3× pts, guaranteed capsule drop).
- **Combo, Odyssey Fever & Synergies**:
  - Consecutive breaks climb `×1` → `×6` and charge **Odyssey Fever** (7.5 s,
    doubles multiplier up to `×8`, Overdrive 2-damage impacts).
  - Eight capsules (`MULTI-BALL`, `EXPAND`, `LASER`, `PLASMA ORB`, `MAG-CATCH`,
    `TIME WARP`, `SHIELD`, `EXTRA LIFE`) combine into four automatic synergies:
    `TWIN BEAM`, `CHRONO AIM`, `SOLAR STORM`, and `AEGIS TURRET`.
- **Lives**: three at start (max 5). Losing the last ball costs a life and
  clears active powers; losing the last life (or winning Monolith Rush) emits
  `death` 0.9 s later.

## Look & Audio (`themes/breakout/pixel.ts`, `audio.ts`)

- Built on the shared pixel stage (`docs/games/pixel-look.md`) with 5 cosmic
  palettes, custom sprites for all 7 bricks, 3 boss variants, patrolling
  bumpers, diagonal prism mirrors, and framed pixel medal stamps.
- Procedural Web Audio in `audio.ts` layers on `composables/useSound`
  (`playTone`, `playNoise`) so it shares the global mute toggle and radio
  coexistence contract: A-minor pentatonic combo breaks plus distinct voices for
  Nova, Volt, Prism, Warp, Slingshot, Bumpers, Mirrors, Medals, Core Breach,
  Synergies, Fever, Boss phases, and Rush Victory.

## Code

- `engine.ts`: pure deterministic simulation (injected seeded RNG, Oslo daily
  seed helpers, 10 layouts, bumpers/mirrors, 3 bosses, medals, run stats, AI
  demo controller).
- `pixel.ts`: sector backdrops and sprite painters (bricks, bumpers, mirrors,
  paddle, orbs, capsules, bolts, planet, portals, 3 boss variants, hazards,
  lightning, aim sightline, framed medal stamps).
- `audio.ts`: procedural Web Audio synth voices on `useSound`'s shared bus.
- `Breakout.vue`: canvas loop, hitstop, particles/stamps/FX, input, audio
  triggers, Escape/pause handling, and throttled HUD + stats reporting.
- `Landing.vue`: title screen with 3-mode selector, live HUD, pause card, and
  Game Over / Rush Clear screen with Run Stats Ribbon. Loads `Breakout.vue` via
  `<ClientOnly>` + `defineAsyncComponent` and imports no runtime code from
  `engine.ts` so `/` stays lean.
- `theme.css`: `--theme-*` tokens and viewport lock (`var(--app-height, 100dvh)`).

## Tests

`heavy -- npm run test:breakout` (`tests/breakout-engine.test.mjs`): covers
speed/anti-tunnelling, lives/game-over/Esc hold, planet gravity & slingshot,
pulse bricks, all 7 brick archetypes & domino chains, paddle spin/curve,
Kinetic Pulse parry & counter-deflection, Mag-Catch aim & auto-release, Plasma
piercing, all power-ups & synergies, warp portals, Combo Fever multipliers, all
10 handcrafted sector layouts, patrolling bumper-pillars, angled prism mirrors,
all 4 trick-shot medals & RunStats, deterministic Oslo-date Daily Sector boards,
the full 3-boss Monolith Rush gauntlet & victory flow, 375×667 safe-bottom
clearance across every sector/boss/daily seed, live AI attract-mode flair, and
pixel-font glyph safety.

## Ties to the rest of the site

- Hall of Fame: `submitScore('breakout', score)` ONLY on **Odyssey** runs
  (guarded `runMode === 'odyssey' && score > 0`), maximum 500 000
  (`themes/leaderboard/games.ts`). Daily Sector and Monolith Rush track local
  bests only.
- Global radio: parks during live runs (`sound.music.start('breakout')`), stays
  parked while paused (`sound.music.stop(false)`), resumes on game over/unmount
  (`docs/games/global-radio.md`).
- The portal's cabinet 3 (`themes/zelda/world/town.ts`), named SPACE PADDLE.
