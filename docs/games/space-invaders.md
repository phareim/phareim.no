## Space Invaders — Legend Edition

`?theme=invaders` honors the 1978 Space Invaders formation game — classic
five-row march, step-timer heartbeat that quickens as invaders die, eroding
bunkers, mystery saucer, one-shot default cadence — elevated into a three-mode
Neon Coast arcade cabinet with distinct enemy roles, Abductor Wingman rescues,
three Dreadnought boss variants, scorch-edged bunkers, power-up crates,
Fever Overdrive, and wave challenge medals.

**Architecture.** Pure simulation rules live in `themes/invaders/engine.ts`
(deterministic, zero DOM, seeded PRNG, swept segment collisions); procedural
Web Audio in `themes/invaders/audio.ts`; Neon Shrine pixel sprites, scorched
bunkers, tractor beam, boss hulls, and dusk scenery in
`themes/invaders/pixel.ts`; canvas stage, FX, and input glue in
`themes/invaders/Invaders.vue` (async-loaded inside `<ClientOnly>` from
`themes/invaders/Landing.vue`).

## Arcade modes

Three selectable modes live directly on the title screen (switchable via mode
tabs, `←`/`→`, `A`/`D`, or `1`–`3`):

- **ARCADE:** endless Neon Coast campaign with Dreadnought boss waves every 4th
  wave (cycling through all three Dreadnought variants). **ARCADE is the only
  mode that submits scores to the global Hall of Fame** (`submitScore('invaders', score)`).
- **DAILY WAVE:** deterministic calendar-date-seeded (`YYYY-MM-DD`) 5-wave
  score attack with custom geometric formations (`Diamond Phalanx`,
  `V-Spearhead`, `Iron Citadel`, `Twin Pincer`, `Mitosis Gauntlet`, finishing
  on `Solar Crucible`). Saves local daily best (`invadersDailyBest:<YYYY-MM-DD>`)
  and awards a completion bonus on clearing Wave 5.
- **BOSS RUSH:** back-to-back gauntlet against all three Dreadnought variants
  — **Iron Dreadnought**, **Twin-Beam Carrier**, and **Swarm Mother** — with
  bunkers restored between bosses and local best tracking
  (`invadersBossRushBest`).

## Visuals, attract skirmish, and atmosphere

Drawn on the shared Neon Shrine pixel stage (`docs/games/pixel-look.md`): the
formation descends over the town at dusk with a dithered sky, twinkling stars,
striped sun behind twin ridges, tree line, lit houses, neon lamps, and grass
along the cannon's rail. Sky palettes cycle across waves and boss variants
(Classic Dusk, Electric Twilight, Sunset Ember, and Bloodmoon Dread) and flare
gold-magenta during Fever Overdrive.

The title screen runs a live, silent **attract-mode skirmish** showcasing
Divers, Shielded Crabs, Splitters, saucers, crates, and tractor-beam sweeps
behind the mode selector. One sprite pixel equals one logical pixel
(`px = stage.k`). The cannon uses the active Hangar ship's hull and trim
colours (re-read on every start), kicks with barrel recoil and muzzle flash on
fire, and leaves neon afterimages at speed or during Fever.

## Invader roles, Abductor rescues, and Dreadnought bosses

- **Squids (30), Crabs (20), Octopuses (10):** classic 1978 two-frame bitmaps
  with dark outlines, two-tone Neon Shrine shading, and heartbeat-flashing eyes.
- **Diver Squids (40):** gold-crowned top-row hunters that telegraph with a
  shudder and ring before breaking formation in a swooping arc and firing an
  aimed plasma bolt; sniping during telegraph pays 1.5× and shooting mid-dive
  pays 2×.
- **Shielded Crabs (30):** armored crabs guarded by a glowing cyan energy
  buckler that absorbs one normal hit (shattering with cyan sparks and hitstop)
  or breaks cleanly in one Piercing Rail shot.
- **Splitters (35, Wave 3+):** electric lime-teal mutants that burst into two
  weaving **Mini-Mites (25)** on a normal kill; Piercing Rail vaporizes them
  without splitting.
- **Mystery Saucers & Command Ships:** gold mystery saucers (50–300 pts; shot
  23 and every 15th shot thereafter guarantees 300) alternate from Wave 2+ with
  3-HP **Command Ships** that fire a twin flank volley and pay 450+ pts. Both
  guarantee a power-up crate drop.
- **Abductor Drone & Auto-Wingman Rescue:** periodically sweeps in to project
  a shimmering tractor beam and reel up an allied drone pod. Blasting the
  Abductor mid-beam (2 HP; one-shot by Rail or Fever) rescues an
  **Auto-Wingman Drone** that flanks your cannon (auto-switching sides at
  screen edges), fires synced flanking shots without consuming your shot cap or
  hurting accuracy/combo, and sacrifices itself to absorb 1 stray hit (either
  direct or intercepting a hit on your cannon, preserving your lives, weapon,
  streak, and Fever).
- **Three Dreadnought Boss Variants** (every 4th wave in Arcade, back-to-back
  in Boss Rush): multi-part pixel flagships with destructible wing mounts (each
  dropping a crate when broken), Phase 2 Overload at 50% HP, and a 2× critical
  damage Overheat window after firing:
  - **Iron Dreadnought:** armored battleship with central lane-locked plasma
    beam and escort mites.
  - **Twin-Beam Carrier:** wide dual-pylon flagship projecting two parallel
    plasma beams with a navigable central corridor (destroying a pylon narrows
    its beam) and a 3-orb overheat spread.
  - **Swarm Mother:** bio-mechanical hive queen with brood pods that hatch
    weaving Mini-Mites during patrol and charge alongside a bio-plasma lance.

## Tactile bunkers, power-ups, Fever Overdrive, and medals

- **Scorch-edged shrine-stone bunkers:** four bunkers on wide screens (three on
  phones `< 600 px`), eroded pixel-by-pixel by shots, bombs, mites, boss beams,
  and low invaders. Surviving crater rims darken into charred stone and smolder
  from white-gold through molten orange to magenta embers under the light map.
- **Power-up crates** drop every 5th invader kill, on saucer/command-ship kills,
  and on boss turret kills (max 3 falling at once; weapon duration 10 s):
  - **`P` Rail (Pierce):** high-velocity cyan rail bolt that penetrates rows,
    one-shots shields, vaporizes Splitters without mites, and leaves glowing
    rail traces. Bunkers still stop bolts.
  - **`S` Spread:** 3-way fan volley with volley-fair combo protection (a miss
    only breaks combo if every bolt in the volley misses).
  - **`R` Rapid:** unlocks up to 3 simultaneous fast bolts (4 in Fever).
  - **`B` Blast:** explosive plasma shell clearing a 1.35-cell radius and
    wiping nearby bombs.
  - **`+` Repair:** smart-dropped when bunker integrity falls below 75%;
    immediately sweeps a cyan nano-repair wave restoring ~58% of eroded stone
    without overwriting the active weapon (grants +250 Fortified bonus if
    bunkers are already intact).
- **Combo & Fever Overdrive:** kills within 2.2 s build streak multipliers
  (`×1 → ×2 → ×3 → ×4`) and charge the Fever bar. At 100%, **Fever Overdrive**
  ignites for 6.5 s (extendable up to +2.5 s via kills): score multiplier jumps
  to `×6` (`×8` at streak 14+), movement speeds up 18%, default cannon gains
  twin-shot, and enemy tempo rises slightly in risk-reward tension.
- **Dynamic Wave Intermission Callouts & Challenge Medals:** clearing each wave
  or boss presents a pixel intermission card with a dynamic headline
  (`LEGENDARY CLEAR!`, `FLAWLESS AIM!`, `OVERDRIVE CLEAR!`, `CLUTCH DEFENSE!`,
  etc.), accuracy readout, next-wave teaser, and up to four bonus medals
  (also summarized at run end):
  - **`SHARPSHOOTER` (+250):** ≥ 75% volley accuracy.
  - **`BUNKER GUARDIAN` (+300):** all bunkers intact on wave clear.
  - **`SAUCER HUNTER` (+200):** Mystery Saucer or Command Ship destroyed.
  - **`FEVER MASTER` (+250):** Fever Overdrive triggered during the wave.

## Audio and global radio

Procedural Web Audio (`themes/invaders/audio.ts`) uses the shared `playTone`
and `playNoise` voices (`composables/useSound.ts`), respecting `SoundToggle`.
The four-note descending bassline plays in lockstep with every formation march
step — accelerating naturally as invaders die, pitching up across waves,
shimmering during Fever, and switching to a heavy synth pulse on boss waves —
accompanied by distinct cues for tractor-beam Abductors, Wingman rescues/shields,
medal fanfares, and mode victories. Attract mode is silent; a live run parks
the global radio (`parkRadio()`), keeps it parked while paused, and unparks it
on game over, title return, demo reset, or unmount.

## Controls, mobile layout, and tests

- **Desktop:** `←`/`→` or `A`/`D` switch modes on the title screen (`1`–`3`
  direct pick) and steer during play, hold `Space`/`↑`/`W` to fire, `P` or
  `Esc` tap pauses (with a pause card), 3 s `Esc` hold quits to game over,
  `Enter` starts/restarts.
- **Phones (`< 600 px`, verified at 375×667):** five columns, three bunkers,
  104 logical pixels across (`stageMinW`), keeping sprites ≥ 24 CSS px tall.
  Single-row mode selector tabs, direct single-finger steering with hold-to-fire,
  multi-touch isolation, lost lift recovery, idle swipe vs tap separation, and a
  touch `II` pause button in the top-left HUD clear of the radio widget. Layout
  locks to `var(--app-height, 100dvh)` and respects `--app-safe-bottom`.
- **Tests:** `npm run test:invaders` runs `tests/invaders-mobile.test.mjs` and
  `tests/invaders-engine.test.mjs` (layout, mode tabs, Arcade-only `submitScore`
  gate, SSR-safe hydration, touch/keyboard/pause/radio/Hangar shell contracts,
  swept collisions, Daily Wave determinism & custom formations, all 3 Boss Rush
  Dreadnought variants, Abductor Wingman rescue & 1-hit shield absorption,
  Challenge Medals & intermission callouts, attract-mode skirmish, scorched
  bunkers, power-ups, Fever Overdrive, and heartbeat acceleration).
