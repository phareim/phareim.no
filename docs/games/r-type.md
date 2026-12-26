## G-Type (`?theme=rtype`)

`?theme=rtype` is an endless horizontal shmup inspired by R-Type (1987), drawn
in Neon Shrine's pixel look (`docs/games/pixel-look.md`). The theme id stays
`rtype` (high scores, Hall of Fame and links depend on it). Attract-mode
autopilot flies behind the title menu until START or a tap on START. Cyan is
the player, orange the danger hue, gold the reward.

### Code layout (`themes/rtype/`)

- `engine.ts` — pure deterministic simulation (no DOM, no audio, injectable RNG):
  Force Pod physics & Force Joust parry, directional laser crystals, 3-tier Wave
  Cannon & Resonance Amplifier tether discharge, 6 handcrafted sectors, hazards,
  enemy formations, 6 multi-phase biomechanical bosses, Boss Rush mode, medals,
  sector progress, and menus.
- `audio.ts` — synthesized Web Audio SFX built on `playTone` / `playNoise` from
  `composables/useSound.ts`, sharing the global mute toggle and radio coexistence
  (`docs/games/global-radio.md`).
- `pixel.ts` — 6 sector textures/backdrops (Shrine Caverns, Iron Foundry, Spore
  Sanctum, Oblivion Core, Neon Reactor, Void Citadel), Force Pod Lv 1–3 & Orbital
  Bit sprites, enemy classes (including Magnetic Railguns, Laser Sweepers, and
  Void Hunters), and destructible biomechanical boss parts (including Cooling Rods
  and detachable Leviathan Pincers).
- `Shooter.vue` — full-viewport pixel-stage canvas renderer (`themes/base/pixel/`),
  input/multi-touch handler, particle/shockwave layer, upright sector progress bar
  & medal pips/toasts, `EscHold` integration, and live Hangar ship pickup
  (`readShipDef()`).
- `Landing.vue` — lazy-loads `Shooter.vue` inside `<ClientOnly>` via
  `defineAsyncComponent`, renders the title (`CAMPAIGN` / `BOSS RUSH` mode toggle,
  `START`, `HOW TO PLAY`), help/pause/game-over/rush-clear overlays, live HUD,
  `SoundToggle`, and touch-only tactical buttons above `--app-safe-bottom`.

### Signature mechanics

- **Tactical Force Pod**:
  - **Front & rear docking**: starts docked on the ship's nose (`front`), shielding
    enemy bullets and ramming weak foes. `Shift` (or double-tap / touch `POD`)
    launches the pod in its docked direction into a hovering vanguard that tracks
    your lane and rams enemies & boss parts. Pressing `Shift` again recalls it;
    whichever side the pod approaches from (`front` or `rear`) snaps it onto that
    side — fly past a launched pod and recall it to guard your tail! `Q`/`E`/`X`
    (or touch `FRONT`/`REAR`) flips a docked pod directly around the hull.
  - **Bullet absorption**: the Force Pod always eats enemy shots, boosting Wave
    Cannon charge slightly on each absorb.
  - **Evolution (Lv 1 → 3) & Orbital Bits**: destroying gold **POW Armor**
    carriers drops glowing Crystal Capsules (`R`, `B`, `Y`) and system upgrades
    (`M` Homing Missiles, `S` Rapid Thrust, `W` Quick Charge). Collecting crystals
    levels the Force Pod from Lv 1 → Lv 2 (caliper prongs) → Lv 3 MAX (full halo
    claws + two **Orbital Bits** above and below the ship that block bullets and
    fire auxiliary darts). Losing a life strips upgrades and resets the Force Pod
    to Lv 1 standard.
- **Directional Laser Crystals** (fired forward when front-docked, backward when
  rear-docked):
  - **R · HELIX**: twin intertwined crimson-magenta piercing sine-wave beams
    (+ central lance at Lv 3).
  - **B · REFLECT**: angled cyan crystal lasers that ricochet off cave ceilings
    and floors up to 4 times.
  - **Y · GROUND**: twin golden plasma rings that shoot vertically to the ceiling
    and floor and crawl forward along the rock contour, burning wall turrets.
- **3-Tier Wave Cannon & Resonance Amplifier**: holding `Space` (or dragging on
  touch) fires normal volleys while gathering plasma at the nose across 3 tiers —
  **Tier 1 PULSE WAVE** (0.55 s), **Tier 2 PLASMA TORPEDO** (1.15 s, hitstop +
  flash), and **Tier 3 NOVA CANNON** (1.85 s, massive piercing beam, 55 ms hitstop,
  flash & rumble; `W · QUICK` cuts charge times by 40%). Releasing `Space` (or
  lifting touch / tapping `WAVE`) unleashes the charged beam, vaporizing enemy
  bullets and neutralizing Spore Mines.
  - **Resonance Amplifier (Force Pod Tether Discharge)**: launching the Force Pod
    ahead of the ship and firing a Tier 2 or Tier 3 Wave Cannon *through* it
    amplifies the discharge (`1.65×` width & `1.65×` damage iridescent beam,
    bonus score multiplier step, `+500`–`+1000` pts). A pulsing alignment tether
    lights up between the nose and launched pod whenever a Tier 2/3 charge is
    lined up.
- **Boss Rush Mode**: selectable cleanly alongside **CAMPAIGN** on the title
  screen (`A`/`D` or `◀`/`▶` or tapping the mode toggle). Starts with Force Pod
  Lv 2 (`R · HELIX`) and pits the player against all 6 biomechanical bosses
  back-to-back with a guaranteed **Mid-Rush POW Resupply** (2 power-up crates +
  1UP if damaged) after Boss 3 (`HYDRA MATRIX`). Tracks local best clear time and
  best score in `localStorage` (`rtypeBossRushBest`). **Only Campaign** submits to
  the global Hall of Fame (`submitScore('rtype', score)`).
- **Sector Progress Bar & Medals**: a compact top-center pixel progress bar tracks
  each sector's advance toward its boss (switching cleanly into the Boss HP bar on
  contact, or a 6-node boss tracker in Boss Rush), keeping zero HUD clutter on
  desktop and portrait `375×667`. Three earnable run medals (`POD MASTER`,
  `ONE-LIFE SECTOR`, `RESONANCE KILL`) award bonus points, brief non-intrusive
  toasts (hidden while paused), compact top-left pips, and local persistence
  (`rtypeMedals`).

### Sectors, formations & multi-phase bosses

Campaign progresses through 6 handcrafted sectors (then loops endlessly into
`LOOP 2+` with faster enemy fire and an extra life up to 5):

1. **S1 · Shrine Caverns** — violet boulder walls, moss, glowing crystals, wall
   turrets, drone V-wedges & Weaver squadrons (`FORMATION +300` on full clear).
   Boss: **Dobkera-Prime** (2 destructible claws, undulating bio-tail, Phase 2
   telegraphed death-beam & spore spawns).
2. **S2 · Iron Foundry** — riveted metal bulkheads, amber beacons, periodic
   **Bulkhead Laser Gates**, Shielded Phalanxes (block frontal pulse shots; pierce
   with Wave Cannon, Helix, or flank with Force). Boss: **Aegis Dreadnought**
   (destructible Twin Cannon, Missile Pod, and Bow Armor shield guarding the core).
3. **S3 · Spore Sanctum** — organic hive walls, Spore Mines (split into 4 orbs
   unless vaporized), Rear-Ambush Stalkers (`>>` left-edge warning), segmented
   Bio-Serpents (head kill cascades down the chain). Boss: **Hydra Matrix**
   (4 orbiting destructible Shield Nodes + 3-phase mutation core).
4. **S4 · Oblivion Core** — obsidian prism sanctuary, neon conduits, mixed elite
   assaults. Boss: **Omega Seraph** (2 destructible Wing Pylons + rotating
   10-plate Aegis Ring that shatters in Phase 3 to expose the Singularity Core).
5. **S5 · Neon Reactor** — pulsing coolant conduits, **Magnetic Rail Cannons**
   (lane-locking sightline telegraph -> high-velocity rail slug), **Laser
   Sweepers** (sweeping short-range emerald plasma arcs), and bulkhead laser
   gates. Boss: **Hyperion Core** (4 destructible **Cooling Rods** — shattering
   all 4 triggers **Core Meltdown** for `1.5×` core damage — plus Phase 1
   sweeping Meltdown Laser and Phase 2 twin counter-sweeping scissor beams).
6. **S6 · Void Citadel** — collapsing monolithic corridors (oscillating jagged
   pillars with guaranteed navigable safety margin), **Void Hunter** 3-ship
   chevron squadrons (`FORMATION +450`), rear stalkers, and railguns. Final Boss:
   **Archon Leviathan** — 3-phase biomechanical dreadnought with a 7-segment spine
   tail, Phase 2/3 sweeping Void Annihilator Beams, and 2 **detachable
   Force-Jousting Pincers** that lunge across the arena and can be parried with
   the Force Pod for **FORCE JOUST!** clash damage & parry i-frames.

Terrain smoothly opens into a clear boss arena during the 2.2 s boss warning.
Score streaks climb `[1, 2, 3, 4, 6, 8]` every 8 kills; extra lives award at
15,000 pts and every +25,000 pts thereafter (max 5).

### Menus, controls & mobile orientation

- **Menus**: Title (`G-TYPE`, `(C) 2Q88, Sleepy Productions`, `CAMPAIGN` /
  `BOSS RUSH` mode toggle, `START`, `HOW TO PLAY`), Help card (`BACK`, Esc returns
  to title with `preventDefault`), and Pause (`RESUME`, `RESTART`, `QUIT RUN`).
  `Esc` tap or `P` or `II` pauses; 3 s `Esc` hold (`EscHold` with
  `show-paused=false`) or `QUIT RUN` ends the run into `GAME OVER` (or
  `RUSH CLEAR!` on completing all 6 Boss Rush encounters). Only Campaign calls
  `submitScore('rtype', score)` (when > 0).
- **Mobile (`375×667`)**: portrait screens rotate the pixel stage 90° (`+x` up)
  while HUD text stays upright; multi-touch separates drag steering from the
  bottom-right `WAVE` / `FRONT|REAR` / `POD|CALL` buttons anchored above
  `--app-safe-bottom`.

### Tests

`heavy -- npm run test:rtype` runs `tests/rtype-engine.test.mjs` and
`tests/rtype-game.test.mjs` covering Force Pod docking/absorption/bits/Force
Joust, all three directional laser crystals, 3-tier Wave Cannon charging &
Resonance Amplifier tether discharge, all 6 sectors & hazards, all 6 multi-phase
bosses (including Hyperion Core & Archon Leviathan), Boss Rush + Mid-Rush
Resupply, medals, sector progress, Hall of Fame Campaign-only gate, menu/shell
contracts, and sprite integrity.
