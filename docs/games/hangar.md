## Hangar — the Neon Coast pilot bay, 3D ship garage and logbook

`?theme=hangar` is a live theme, reached by the HANGAR door in the portal's arcade.
The bay pairs an interactive 3D Super FX ship garage with the pilot's callsign rank
badges, arcade mastery ribbons, high scores and adventure logbook.

**Look**: Neon Shrine's pixel look, like the games (`docs/games/pixel-look.md`).

- *Backdrop* (`Horizon.vue`, scene in `pixel.ts`): a shrine-stone launch
  bay on the coast at dusk, on the shared pixel stage. Two stone pillars
  with braziers, pulsing telemetry pips and cyan neon plus a lintel with
  hanging lamps and a pink strip frame the bay's mouth; through it, the
  shimmering dusk sea, the ridges, the striped sun and an occasional
  distant coastal patrol craft. The deck runs out in perspective flagstones
  with chasing rail lights. Reduced motion draws it once.
- *3D Ship Garage* (`ShipViewer.vue`, async via `defineAsyncComponent`,
  simulation in `baySim.ts`): renders the player's ship (`themes/ships/three.ts`)
  through Star Fox's Bayer quantizer (`themes/starfox/pixel.ts`) onto the
  shared pixel stage at the exact whole-number scale of the bay behind it.
  Supports mouse and single-finger touch orbit drag with rotational inertia,
  double-click / double-tap / `R` spring reset, a 3-round staggered **FIRE**
  test-fire volley from each craft's real hardpoints (twin wingtip cannons on
  Dart; wide wingtips plus chin cannon on Vandal) with recoil and dynamic
  bolt lighting, hold/tap **BURN** afterburner plasma cone and exhaust
  sparks, **SPEC** holographic wireframe blueprint inspection with a
  sweeping laser scan ring, and five Neon Shrine **FLAIR** accent/trail
  liveries (`localStorage` key `phareim.shipFlair`, also read by
  `buildPlayerShip` in Star Fox). Falls back cleanly to a 2D pixel schematic
  if WebGL is unavailable.
- *Pilot Callsign, Rank Badges & Logbook* (`mastery.ts`, `PixelPortrait.vue`,
  `Landing.vue`): derives Pilot Mastery Points (MP), a 7-tier callsign rank
  ladder (`I · CADET` through `VII · NEON LEGEND`) with a 10-cell progress
  gauge, and six commendation ribbons (`SORTIE`, `VANDAL`, `CROWN`,
  `PODIUM`, `TOUR`, `QUEST`) strictly client-side from `/api/profile` with
  zero server API changes. Below the ribbons sit the nine high-score rows
  (gold `#1`, pink podium, cyan `#4+`) and visible adventure save summaries.
- *Audio* (`audio.ts`, `audioCues.ts`, `SoundToggle.vue`): tactile procedural
  bay clicks, turntable clunks, Dart/Vandal weapon salvos, thruster surges,
  blueprint sweeps and flair chimes routed through `useSound`'s shared bus.
  Never parks the global radio and obeys `SoundToggle` mute automatically.
- *Layout & Controls*: viewport locked to `var(--app-height, 100dvh)` with
  safe-area clearances for `RadioWidget` (top-right), `SoundToggle`
  (bottom-left) and `HomeChip` (bottom-right). Phones (`< 820 px`, checked
  at 375×667) use a persistent pilot header plus a `SHIP BAY` / `LOGBOOK`
  tab switcher so the 3D garage fits without scrolling; desktop (`>= 820 px`)
  shows the 3D ship bay on the left and the pilot dossier + logbook on the
  right. Keyboard: `◀`/`▶` (or `A`/`D`) cycle ships, `F`/`Space` test-fire,
  `B` hold afterburner, `W`/`X` blueprint mode, `C` cycle flair, `R` reset
  orbit, `Enter` equip unlocked ship; `Esc` returns straight to the portal
  and `M` remains global for `RadioWidget`.

**Ships & Wiring.** `themes/ships/ships.ts` holds the shared catalogue
(`dart` starter; `vandal` unlocks at scores in 4 distinct games), arcade
spec bars, local weapon/engine hardpoints and local accent/trail flairs.
`GET /api/profile?player=` returns bests, ship states, selected ship,
distinct game count and adventure saves; `POST /api/ship/select` validates
the unlock (423 when locked) and stores `players.selected_ship` (mirrored
in `localStorage` `phareim.ship` via `composables/useShip.ts`). Games
re-read the ship on every start: G-Type, Star Fox (`buildPlayerShip`),
Invaders and Another Shore.

**Tests.** `npm run test:ships` (`tests/ships.test.mjs`) covers the ship
catalogue, unlock progression, specs/hardpoints, flair overrides and
storage safety, pilot mastery ranks and ribbons, 3D bay simulation physics,
procedural audio cues and `Landing.vue`'s async-chunk boundary. `npm run
test:starfox` verifies Star Fox's shared `themes/ships/` contracts.
