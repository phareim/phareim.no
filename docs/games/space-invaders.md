## Space Invaders — Neon Coast Edition

`?theme=invaders` honors the 1978 Space Invaders formation game — classic
five-row march, step-timer heartbeat that quickens as invaders die, eroding
bunkers, mystery saucer, one-shot default cadence — elevated into an electric
Neon Coast arcade run with distinct enemy roles, periodic Dreadnought boss
waves, scorch-edged bunkers, power-up crates, and Fever Overdrive.

**Architecture.** Pure simulation rules live in `themes/invaders/engine.ts`
(deterministic, zero DOM, seeded PRNG, swept segment collisions); procedural
Web Audio in `themes/invaders/audio.ts`; Neon Shrine pixel sprites, scorched
bunkers, and dusk scenery in `themes/invaders/pixel.ts`; canvas stage, FX,
and input glue in `themes/invaders/Invaders.vue` (async-loaded from
`themes/invaders/Landing.vue`).

## Visuals and atmosphere

Drawn on the shared Neon Shrine pixel stage (`docs/games/pixel-look.md`): the
formation descends over the town at dusk with a dithered sky, twinkling stars,
striped sun behind twin ridges, tree line, lit houses, neon lamps, and grass
along the cannon's rail. Sky palettes cycle across waves (Classic Dusk,
Electric Twilight, Sunset Ember, and Bloodmoon Dread on boss waves) and flare
gold-magenta during Fever Overdrive.

One sprite pixel equals one logical pixel (`px = stage.k`). The cannon uses
the active Hangar ship's hull and trim colours (re-read on every start), kicks
with barrel recoil and muzzle flash on fire, and leaves neon afterimages at
speed or during Fever.

## Invader roles, saucers, and Dreadnought bosses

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
- **Dreadnought Boss Waves (every 4th wave):** a multi-part pixel mothership
  with destructible left/right wing turrets (each dropping a crate when broken)
  and a central reactor core that cycles Patrol → Charge (telegraphed lane
  lock) → Plasma Beam (carves bunkers) → Overheat (2× critical damage, launches
  escort mites), shifting into Phase 2 Overload at 50% HP. Defeating it
  triggers a chained detonation, restores all bunkers, and awards a bonus life
  (up to 4).

## Tactile bunkers, power-ups, and Fever Overdrive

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

## Audio and global radio

Procedural Web Audio (`themes/invaders/audio.ts`) uses the shared `playTone`
and `playNoise` voices (`composables/useSound.ts`), respecting `SoundToggle`.
The four-note descending bassline plays in lockstep with every formation march
step — accelerating naturally as invaders die, pitching up across waves,
shimmering during Fever, and switching to a heavy synth pulse on boss waves.
Kills play a rising minor-pentatonic combo chime. Attract mode is silent; a
live run parks the global radio (`parkRadio()`), keeps it parked while paused,
and unparks it on game over, demo reset, or unmount.

## Controls, mobile layout, and tests

- **Desktop:** `←`/`→` or `A`/`D` move, hold `Space`/`↑`/`W` to fire, `P` or
  `Esc` tap pauses (with a pause card), 3 s `Esc` hold quits to game over,
  `Enter` starts/restarts.
- **Phones (`< 600 px`, verified at 375×667):** five columns, three bunkers,
  104 logical pixels across (`stageMinW`), keeping sprites ≥ 24 CSS px tall.
  Direct single-finger steering with hold-to-fire, multi-touch isolation, lost
  lift recovery, idle swipe vs tap separation, and a touch `II` pause button in
  the top-left HUD clear of the radio widget. Layout locks to
  `var(--app-height, 100dvh)` and respects `--app-safe-bottom`.
- **Tests:** `npm run test:invaders` runs `tests/invaders-mobile.test.mjs` and
  `tests/invaders-engine.test.mjs` (layout, touch/keyboard/pause/radio/Hangar
  shell contracts, swept collisions, invader roles, scorched bunkers & repair,
  all five power-ups, Fever Overdrive, saucers/command ships, Dreadnought boss
  phases, and heartbeat acceleration).
