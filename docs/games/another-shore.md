## Another Shore (rebuilt 2026-09-23; upgraded 2026-12-26)

`?theme=anotherworld` selects **Another Shore**, a homage to *Another
World* in five chapters with a prologue and an ending, one of the live
games. It replaced the one-screen coastal walk of
2026-09-06 (in git history up to `ff0d618`). Story, look and rules:
`themes/anotherworld/DESIGN.md`.

**Look: Neon Shrine's pixels** (`docs/games/pixel-look.md`).
Flat Another World polygons, scanline-filled on the shared pixel stage at
close to 320×200 (234×506 on a 390×844 phone), every colour snapped to
Neon Shrine's palette, the sky and the sea Bayer-dithered, a light map
per palette. Glowing things (bolts, shields, eyes, lamps, the hall's
emitter lines, Echo beacons, the sun) go through an emissive layer and
light what is round them; translucent veils (underwater shafts, hall
moonlight beams, storm sea mist, dawn sun-rays) layer over the scene
without erasing emissives behind them. World-space flat-polygon FX
(muzzle flashes, shield impact ripples & shatter shards, blast-door
debris, guard vaporization flashes, water splashes, sprint/chase dust,
cage chain sparks, camera shake and hit-flashes, suppressed under reduced
motion) and deterministic ambient life (layered clouds, shooting stars,
gliding dusk/dawn sky-rays, scattering pool-fish, checkpoint lamp moths,
hanging-leech drips, storm rain splashes) make each chapter breathe.
Detail: the Look section of `themes/anotherworld/DESIGN.md`.

**Playability, hidden Echoes & secret hall encounter.** Tight movement
with sustained sprint momentum (`250 → 272 px/s`), snappy turn-around
braking, simultaneous direction+jump stride takeoff forgiveness (pure
vertical jumps remain standing hops), generous ledge mantling, an extended
kick strike window matching the boot pose, buffered tap shots,
unmistakable diegetic gun charge tells (phantom shield brackets + charge
pips for Shield vs white star-flare for Beam, mirrored in a live progress
bar on the mobile `◆` pad), a `0.28 s` visual+audio guard pre-fire charge
telegraph, shield HP notches, and blast-door deflection sparks + beam
hint. Each chapter hides one optional wordless **Echo** (five total, saved
as a 5-bit mask in `ShoreSave`, backwards-compatible with older `v: 1`
saves): diving to the sunken wreck (I), climbing the ruined arch cairn
(II), returning to the friend's duct vent (III), mantling the high hall
star-chart balcony (IV), and leaping back to the feathered storm spire
(V). Discovered Echoes add starlight trails in the ending flight, and
collecting **all 5 Echoes** unlocks an extended 36 s **Director's Cut
secret alternate ending** — a wordless epilogue where the twin-moon aurora
ignites, an ancient alien star-ark rises from the clouds, the lost
civilization's silhouettes raise a farewell salute from its golden
threshold, and the twin winged riders ascend into the resonance before the
homecoming. In Chapter IV's upper gallery, a colossal **luminescent cavern
leviathan** glides behind translucent crystal ribs, and an optional low
**crystal prism conduit** lets observant players crouch-shoot to refract a
laser off overhead ceiling crystals straight past guard shields (a charged
beam chains across both relays and awakens the leviathan's gold pulse).

**Optional speedrun & No-Death challenge.** Run elapsed time (to tenths)
and death count persist locally (`phareim.shoreRecords`, keeping
`ShoreSave` untouched and `< 1 KB`), tracking overall PB, `0 DEATHS` badge
& No-Death PB, and 5/5 Resonance PB. Pure wordless immersion stays the
default; a minimalist corner timer (`m:ss.d · 0 deaths`) can be toggled on
from Pause (`T` or tap `timer on/off`, stored in `phareim.shoreTimerHud`).

**Tie-ins with the arcade.** The prologue flies the player's Hangar ship
over the arcade's pixel dusk into the striped sun; the flight log names
the Hall of Fame pilot. The pilot's suit, shots and shield take the ship's
hull colour. Progress is a save
slot on the pilot profile (`SAVE_GAMES` in `themes/leaderboard/games.ts`),
shown in the Hangar beside Neon Shrine. There is no score and no Hall of
Fame board.

**Files** (`themes/anotherworld/`). `types.ts` — the contract.
`engine/` — `player.ts` (movement, sprint momentum, mantle, swim, kick,
gun), `actors.ts` (tide, rockfall, tentacles, leeches, guards with
pre-fire telegraph, shields, shots, blast-door deflection, the beast,
lifts, Echo discovery), `levels.ts` (the five chapters, optional Echo
alcoves, scripts), `game.ts` (cuts, deaths, chapters, saves), `demo.ts`
(the attract autopilot). `render/` — `core.ts` (palettes, primitives and
their pixel mode, camera), `scenery.ts`, `figures.ts`, `things.ts`,
`fx.ts` (particles, rings, shake, flash), `wildlife.ts` (clouds, sky-rays, pool life, hall moonlight shafts, cavern
leviathan behind translucent crystal ribs, crystal prisms & refracted
beams, lamp moths, storm splashes, Echo shrines), `cuts.ts` (prologue,
capture, ending + 5-Echo Director's Cut epilogue, chapter card),
`index.ts`. `audio.ts` — ambience beds, surface-aware footsteps, resonant
gun charge-hum, prism/leviathan cues, Director's Cut `resonance` coda and
beats (respecting mute and parking the global radio). `progress.ts` —
local save, profile reconcile, Echo counting, speedrun & No-Death records,
timer preference, the Hangar summary.
`Landing.vue` — tiny viewport-locked shell that lazy-loads `Game.vue` via
`defineAsyncComponent` so `/` never pays for the game chunk. `Game.vue` —
title, loop, input, touch pad with pressed/charge feedback, pause,
result, saves.

**Controls.** Keys: ← → / A D move; ↑ / W / Z jump (swim up); ↓ / S
crouch; Space / X / J / Shift kick, or with the gun tap fire · hold shield
· hold longer beam. P or an Escape tap pauses (T toggles the optional
speedrun timer while paused); a 3 s Escape hold leaves (progress kept);
Enter or Space skips a cut. Touch: ◀ ▶ ▼ on the left, ▲ and ◆ (kick /
fire, showing live shield/beam charge fill) on the right; a tap on the
picture skips a cut. The title offers CONTINUE (chapter) and NEW CROSSING
(N).

**Checks.** `npm run test:anotherworld` (in CI): 31 engine tests — jump,
crouch, mantle, sprint & turn-around, directional stride jump, extended
kick window, guard pre-fire charge & shot buffering, blast-door
deflection, ridge-beast distant rumble, the pool and its tentacles, the
attract loop crossing chapter I, a playtester that crosses **each of the
five chapters without dying** with ordinary button presses, all five
optional hidden Echoes (reachable, skipped on linear runs, persisted in
saves, backwards-compatible with legacy `v: 1` saves, `< 1 KB` save size),
the 5-Echo Director's Cut alternate ending (36 s vs 27 s standard, clean
skip), speedrun formatting & No-Death/PB challenge records, the Chapter IV
crystal prism shield-bypass & chain refraction + cavern leviathan cameo,
surface-aware footsteps (stone/metal/wet + sprint), the beast, guards and
shields, the beam and the blast door, the cage, cuts and chapter changes,
death and respawn, saves and reconcile, determinism — plus 7 audio tests
exercising every event, surface step, prism/leviathan cue, ambience bed,
`resonance` coda and cut beat against a strict fake Web Audio. `node
scripts/shore-lab/shots.mjs <outDir> <base> <WxH> [scenes]` screenshots
chapters and cuts in the dev server through the dev-only `window.__shore`
hook; `scripts/shore-lab/play.mjs` plays the title → prologue → pool →
bank with the keyboard and checks the save.

Dev-only gotcha: in a git worktree whose `node_modules` is a symlink, Vite
refuses the @fontsource files (403) unless a local, uncommitted `.nuxtrc`
sets `vite.server.fs.strict=false`.
