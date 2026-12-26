## G-Type (`?theme=rtype`)

`?theme=rtype` is an endless horizontal shmup inspired by R-Type (1987), drawn
in Neon Shrine's pixel look (`docs/games/pixel-look.md`). The theme id stays
`rtype` (high scores, Hall of Fame and links depend on it). Attract-mode
autopilot flies behind the title menu until START or a tap on START. Cyan is
the player, orange the danger hue, gold the reward.

### Code layout (`themes/rtype/`)

- `engine.ts` — pure deterministic simulation (no DOM, no audio, injectable RNG):
  Force Pod physics, directional laser crystals, 3-tier Wave Cannon, 4 handcrafted
  sectors, hazards, enemy formations, multi-phase biomechanical bosses, and menus.
- `audio.ts` — synthesized Web Audio SFX built on `playTone` / `playNoise` from
  `composables/useSound.ts`, sharing the global mute toggle and radio coexistence
  (`docs/games/global-radio.md`).
- `pixel.ts` — 4 sector textures/backdrops (Shrine Caverns, Iron Foundry, Spore
  Sanctum, Oblivion Core), Force Pod Lv 1–3 & Orbital Bit sprites, enemy classes,
  and destructible biomechanical boss parts.
- `Shooter.vue` — full-viewport pixel-stage canvas renderer (`themes/base/pixel/`),
  input/multi-touch handler, particle/shockwave layer, `EscHold` integration, and
  live Hangar ship pickup (`readShipDef()`).
- `Landing.vue` — lazy-loads `Shooter.vue` via `defineAsyncComponent`, renders the
  title/help/pause menus, live sector/score/distance/lives HUD, `SoundToggle`, and
  touch-only tactical buttons above `--app-safe-bottom`.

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
- **3-Tier Wave Cannon**: holding `Space` (or dragging on touch) fires normal
  volleys while gathering plasma at the nose across 3 tiers — **Tier 1 PULSE WAVE**
  (0.55 s), **Tier 2 PLASMA TORPEDO** (1.15 s, hitstop + flash), and **Tier 3 NOVA
  CANNON** (1.85 s, massive piercing beam, 55 ms hitstop, flash & rumble; `W · QUICK`
  cuts charge times by 40%). Releasing `Space` (or lifting touch / tapping `WAVE`)
  unleashes the charged beam, vaporizing enemy bullets and neutralizing Spore Mines.

### Sectors, formations & multi-phase bosses

Progress cycles through 4 handcrafted sectors (then loops endlessly into `LOOP 2+`
with faster enemy fire and an extra life up to 5):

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
4. **S4 · Oblivion Core** — obsidian crystal citadel, neon conduits, mixed elite
   assaults. Boss: **Omega Seraph** (2 destructible Wing Pylons + rotating
   10-plate Aegis Ring that shatters in Phase 3 to expose the Singularity Core).

Terrain smoothly opens into a clear boss arena during the 2.2 s boss warning.
Score streaks climb `[1, 2, 3, 4, 6, 8]` every 8 kills; extra lives award at
15,000 pts and every +25,000 pts thereafter (max 5).

### Menus, controls & mobile orientation

- **Menus**: Title (`G-TYPE`, `(C) 2Q88, Sleepy Productions`, `START`, `HOW TO
  PLAY`), Help card (`BACK`, Esc returns to title with `preventDefault`), and
  Pause (`RESUME`, `RESTART`, `QUIT RUN`). `Esc` tap or `P` or `II` pauses;
  3 s `Esc` hold (`EscHold` with `show-paused=false`) or `QUIT RUN` ends the run
  into `GAME OVER` and submits `submitScore('rtype', score)` (when > 0).
- **Mobile (`375×667`)**: portrait screens rotate the pixel stage 90° (`+x` up)
  while HUD text stays upright; multi-touch separates drag steering from the
  bottom-right `WAVE` / `FRONT|REAR` / `POD|CALL` buttons anchored above
  `--app-safe-bottom`.

### Tests

`heavy -- npm run test:rtype` runs `tests/rtype-engine.test.mjs` and
`tests/rtype-game.test.mjs` covering Force Pod docking/absorption/bits, all three
directional laser crystals, 3-tier Wave Cannon charging & hitstop, 4-sector
terrain & hazards, all 4 multi-phase bosses, menu/shell contracts, and sprite
integrity.
