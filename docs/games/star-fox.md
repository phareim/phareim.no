# Star Fox — Operation Nightlight

An on-rails 3D shooter in three.js, drawn the Super FX way in Neon
Shrine's pixel look (`docs/games/pixel-look.md`). You fly your ship pick
out of the town with Claude in the second seat and three animal wingmen
from the Hall of Fame, through five sectors with a boss each, then on
through ECHO loops. The title screen waits for Enter or a tap (or click a
sector in THE ROUTE for Score-Attack replay). Rebuilt 2026-09-25;
Round 1 combat/bosses and Round 2 Legend Edition (Phantom Belt & Shadow
Wing Rival, Mission Medals & Score-Attack, All-Range Formation Volley,
and mobile pause chip) upgraded 2026-12-26.

## Files

| File | Job |
|---|---|
| `themes/starfox/Landing.vue` | Title (with route medals & Score-Attack launch), HUD dock and side blocks, Mission Clear medal ribbon, sector card, game over / debrief, Hall of Fame submit (campaign only); loads `Flight.vue` lazily |
| `themes/starfox/Flight.vue` | The Vue shell: renderer, pixel stage, frame loop, input, `II` pause chip & pause card, touch `BST`/`BRK`/`BOMB`, EscHold |
| `themes/starfox/scene/` | The scene, one module per system on a shared context (`ctx.ts`): `env`, `obstacles`, `player`, `squad` (incl. Formation Volley), `enemies` + `behaviours`, `setpieces` (Dingo, Cobra), `phantom` (Phantom Belt & Shadow Wing), `shots`, `pickups`, `fx`, `boss` + `bosses/<id>.ts`, `encounter`, `storyGlue`, `run`, `overlay`, `debug` |
| `themes/starfox/cast.ts` | Sectors and ECHO names, the pilots, squad rules, name lines (what the landing needs) |
| `themes/starfox/story.ts` | The intercom script and its director; re-exports `cast.ts` |
| `themes/starfox/balance.ts` | Hull, damage, bestiary, speeds, the squad's profiles, Dingo's trouble, the rival |
| `themes/starfox/arsenal.ts` | Capsules, laser levels, NOVA BOMB, charge shot, rings, thrust, assists, Formation Volley |
| `themes/starfox/phantom.ts` | Pure Phantom Belt detour state machine, crystal asteroid walls, gold rings and Shadow Wing Rival choreography |
| `themes/starfox/medals.ts` | Pure per-mission BRONZE/SILVER/GOLD/ACE medal grading and `starfoxMedalsV1` localStorage persistence |
| `themes/starfox/encounters.ts` | Each sector's travel as a script, filler under a density cap |
| `themes/starfox/bosses.ts` | The five bosses: parts, phases, attack wheels, fairness helpers |
| `themes/starfox/wingmanAi.ts` | A wingman's brain; `stepSquad` spreads three over the targets |
| `themes/starfox/ids.ts` | Sector, biome and boss ids, ECHO loop arithmetic |
| `themes/starfox/models/` | Low-poly models: enemies, bosses, allies (wing ships, Cobra, Shadow Wing), capsules, biome props, effects |
| `themes/starfox/pixel.ts` | Render target, palette snap, biome looks and the ground shader |
| `themes/starfox/Intercom.vue` | The intercom panel (Neon Shrine dialog box, portraits incl. drawn Claude/Hollow/Shadow, typewriter) |
| `themes/starfox/ModelLab.vue`, `lab/` | The model lab (`?lab=models`) |
| `public/starfox/pilots/` | The seven 40×40 pilot portraits |
| `scripts/make-starfox-pilots.py` | Makes those portraits |
| `scripts/starfox-lab/` | Screenshots and draw-call counts of the model lab |

All the pure modules (`cast`, `story`, `balance`, `arsenal`, `phantom`,
`medals`, `encounters`, `bosses`, `wingmanAi`, `ids`) import nothing from
three.js, Vue or the DOM, so the tests run them in plain node.

## Story

The Hollow, an armada of dark machines that eat light, has come in over
the sea and is putting out the coast's neon one beacon at a time.
Operation Nightlight turns it back on. Five sectors, each a biome and a
boss:

| # | Sector | Biome | Boss |
|---|---|---|---|
| 1 | CORAL COAST | dusk sea, sea stacks, channel markers | THE PINCER |
| 2 | WHISPER WOODS | night canopy, old trees, spore puffs | THE MOTH |
| 3 | EMBER FIELDS | cracked basalt, lava veins, obsidian spires, geysers | THE FURNACE |
| 4 | MIRROR LAKE | mirror water, crystal monoliths and shards | THE TWINS |
| 5 | THE HOLLOW CROWN | above the sky: stars, nebula, asteroids, hull girders | THE CROWN |

After the Crown comes a short ending (Claude, Wombat and the squad; the
CLEAR holds until it is said), then ECHO I, ECHO II, … replay the five with
more enemies, more HP and faster boss clocks. The route shows on the title
screen and as pips on the game-over screen.

**The cast.** The pilots are Hall of Fame paintings from the fixer.ink
library (tag `phareim-avatar`), picked by Petter 2026-09-25 and pixelized
to 40×40 by `scripts/make-starfox-pilots.py`, which reads them from the
nightly R2 mirror (`~/backups/r2-mirror/aiwdm/images/`), crops the face and
snaps it to the game's palette with a Bayer dither.

| Voice | Who | Painting (library id) |
|---|---|---|
| `claude` | co-pilot in the second seat: teaching, weak points, dry remarks | drawn gold spark |
| `heron` | MAGENTA HERON, wing 2, the ace: hunts ahead, counts kills | 16586 |
| `bison` | ATOMIC BISON, wing 3, the veteran: flies your six, covers you | 16999 |
| `dingo` | MIXTAPE DINGO, wing 4, the rookie: music, gets into trouble | 16998 |
| `walrus` | BYTE WALRUS, reserve | 16062 |
| `zebra` | NOVA ZEBRA, reserve | 17001 |
| `wombat` | GLITCH WOMBAT, the mechanic in town, runs launch control | 16994 |
| `cobra` | MEGA COBRA, a former squadmate who flies for the Hollow | 16067 |
| `shadow` | SHADOW WING, cocky Phantom Belt rival ace | drawn crimson helm |
| `hollow` | the armada, a machine voice in `·`-separated capitals | drawn eye |

The player is addressed by the Hall of Fame animal (`Neon Otter` →
`otter`, `pilot` without a profile). A wingman who shares the player's
animal sits the run out for Walrus, then Zebra (`squadFor`). The director
only picks lines whose wing speakers are flying.

**Mega Cobra** flies past in sector 2 (a taunt), fights a duel in sector 3
and escapes when hurt, and fights the final duel in sector 5 before the
Crown (WARNING waits for it). Shot down, he stays gone for the rest of the
run, ECHO loops included; if he outlasts the final duel (60 s) he retreats
and comes back in the loops. **Dingo's trouble** (sectors 2 and 4): he
breaks formation with gnats on his tail; kill them within 12 s or he goes
down.

**The director** (the old Galaga's model; Space Voyagers' `story/director.ts` keeps the same rules) queues lines by priority: 3 story
(interrupts), 2 teaching (dropped after 6 s in the queue), 1 ambient (only
after 9 s of silence). The opening chatter (Wombat's launch, the briefing,
the roll call) is soft: the sector line and first sightings go ahead of it.
A boss kill hushes whatever the fight still had queued. Lines type at 26 ms
a character on the game clock, so pause freezes the intercom too.

## Controls

- Keyboard: arrows or WASD fly; Space fires, held ≥ 0.7 s it charges;
  Shift or a double-tap left/right rolls; E or C boosts, Q or Z brakes
  (shared thruster gauge with FOV kick and speed streaks); B or X throws a
  bomb; Esc tap or P pauses; a 3 s Esc hold quits to game over; Enter
  starts.
- Touch: drag anywhere to steer (relative) with auto-fire; a second finger
  held charges, lifting it fires; double-tap rolls; `BST` / `BRK` hold
  pills and the `BOMB` button sit bottom-right above `--app-safe-bottom`;
  a tactile `II` pause chip sits top-left on phones (clear of
  `RadioWidget` top-right and `Intercom` below it) and top-right under
  `RadioWidget` on desktop, opening an interactive `RESUME` / `QUIT RUN`
  card (switching tabs also auto-pauses). The home chip is hidden during a run.
- **Barrel roll deflection & counter-parry**: rolling takes no damage,
  smashes small enemies (`ROLL SMASH`), and deflects incoming bolts and
  missiles back at enemies as piercing counter-lasers (`+150 × mult`,
  refilling thrust). Deflecting inside the first 0.18 s triggers a **SNAP
  PARRY** (`COUNTER PARRY · +300 × mult`, hit-stop punch, +35% thruster
  and +35% charge energy boost).

## Weapons, capsules and secret routes

- **Lasers**: TWIN → TWIN+ → HYPER. `L` raises a level; a hit drops one.
- **NOVA BOMB**: start with 3, hold up to 5, 1 s apart. It flies forward
  and bursts at 70 units or on contact: kills ordinary enemies in the
  blast, clears every bolt and missile, breaks shields, hits bosses hard.
- **Charge shot**: hold fire; a shrinking targeting diamond tracks the
  charge until lock-on snaps onto the nearest target in a forward cone
  with a homing tether and chirp; release fires a homing plasma orb with a
  spark trail. Destroying 2+ enemies in one blast awards a **CHARGE MULTI**
  splash bonus (`+250 × kills`). Breaks bulwark shields.
- **Boost & Air-Brake**: shared thruster gauge (`THRUST` bar in the right
  HUD). Boost surges speed (`1.55×`), kicks FOV outward, adds speed
  streaks and snappier steering (`1.18×`); Brake slows to `0.55×` for
  precision lining up on carriers, rings or turrets. Recharges after a
  short pause (2× faster during Slipstream).
- **Capsules** (their own shape and colour, a 5×7 letter): `L` laser,
  `B` bomb, `S` shield (a shell that absorbs 40 damage or lasts 12 s),
  `W` wing (every downed wingman back at full hull, then the squad fires
  double for 10 s), `O` overdrive (8 s of double fire and piercing prism
  lasers). A capsule of something already maxed pays 500. Carriers drop
  one; the script places the rest, picked by need.
- **Rings & Hidden Warp Routes**:
  - Silver rings heal 12; threading every ring of a **Ring Gate** pays
    `PERFECT GATE · +1500`, heals 15, refills thrust and calls a Secret
    Gold Ace Squadron.
  - Gold rings (off the easy line) heal 25 and pay 500 (`1.5×` if
    boosting); all three gold rings in a sector pay ALL GOLD, 3000, a
    bomb and a bonus supply capsule.
  - **Hidden Prismatic Warp Rings → PHANTOM BELT Detour & Shadow Wing Rival**:
    one prismatic `WARP` ring per sector sits tucked off-center. Threading
    one during travel fires a glowing hyperspace flash into the secret
    **PHANTOM BELT** rift (pausing the main sector clock so nothing
    overlaps): first a dense **Crystal Asteroid Gauntlet** (7 fair
    multi-lane walls of shootable glowing crystals for `+120 × mult` each,
    `CRYSTAL BREAKER · +1200` at 6 shattered, and 5 golden score rings
    paying `+600` / `+900` boosting + `ALL PHANTOM RINGS · +2500`), then a
    high-stakes dogfight with **SHADOW WING**, a cocky obsidian-and-gold
    phantom ace with unique intercom trash-talk, telegraphed bursts/prism
    fans/lance snipes, and a massive `+4000` (`+1000 × loop`) bounty,
    bonus Nova Bomb and capsule drop on takedown before warping cleanly
    back into the sector climax with 1.6 s post-warp invulnerability grace.
    (Threading a Perfect Ring Gate still summons the 4-ship Secret Gold
    Ace Squadron, `ACE SQUADRON CLEARED · +2500`.)

## Mission Medals & Score-Attack Replay

- Every cleared sector (in Main Campaign or Score-Attack) is graded into
  **`BRONZE` / `SILVER` / `GOLD` / `ACE`** (`medals.ts`) from sector
  score, player hits, squad survival, barrel-roll counter-parries, and
  optional Shadow Wing Phantom Belt mastery (`ACE` requires high mastery
  points, at least one counter-parry, and either a full surviving squad or
  a Phantom Belt rival takedown).
- Best medal ribbons and sector scores persist in `localStorage`
  (`starfoxMedalsV1`), showing on the Mission Clear ribbon banner, on the
  Title screen's `THE ROUTE` panel, and on run debriefs.
- Clicking or tapping any of the five sectors in `THE ROUTE` on the Title
  screen launches a focused single-sector **Score-Attack Replay** with a
  dedicated Mission Clear medal debrief (`FLY AGAIN` / `TITLE`). Hall of
  Fame (`submitScore('starfox', score)`) and `starfoxHighScore` remain
  strictly Main Campaign only.

Hull is 100. Bolts do 12, rams 25, props and rocks 20, missiles 16. A
boss kill heals 40 and pays `1000 × sector`. Kills chain into a multiplier
(`×1`, 2, 3, 4, 6, 8, two kills a step, 3 s to keep it), displayed live
next to the score.

## Enemies

Twelve kinds (`ENEMY_STATS`, `behaviours.ts`), each with its own accent
glow, a hit flash and a death in tumbling debris. Each sector meets its
signature kinds on purpose, with a first-sighting line from Claude.

- GNAT: formations on curved entry paths; hold station in the mid-field,
  then come on.
- SPIKE: locks on (blinks), then dives.
- MANTA: wide strafe, drops mines.
- LANCER: a pink sightline for half a second, then a fast bolt.
- HORNET: comes from behind (`▼ BEHIND ▼`), overtakes, turns, attacks.
- BULWARK: a frontal shield that opens only to fire; bombs and charge
  orbs break it.
- POD: pops into two MITES.
- CARRIER: parks deep, launches gnats (and missiles in sector 5 and ECHO),
  takes 14 hits, drops a capsule.
- TURRET: ground emplacement, fires upward.
- MISSILE: homes, can be shot down.
- MEGA COBRA: the rival (above).

Sector 1 is gnats and two spikes (onboarding). Each travel is ~80 s of
script: an opening wave, the signature kinds, a set piece (ring gate,
ambush from behind, turret gauntlet, carrier), three gold rings, then
WARNING. Filler fills the gaps under a density cap. Enemies go once they
are past the ship, so nothing sweeps the camera.

## Bosses

Each boss has parts with HP, a bar, two phases (the Crown three), an
enrage (with ember aura and pulsing bar below 30% HP), and an attack
wheel where every attack has a telegraph, an active window and a
recovery. `bosses.ts` proves a safe gap always exists. Lasers count half
on bosses; charge orbs and bombs count full. Open weak points show
double pulsing gold brackets with `HIT`/`EYE`/`HEART` labels and
dedicated impact audio; breaking parts triggers hit-stop, shockwaves and
tactical toasts, and phase shifts unleash shockwaves and escalation
alerts.

- **THE PINCER**: a crab carrier skimming the sea. Claws sweep hatched
  lanes with directional arrows (`>>>` / `<<<`) and `SAFE` markers; the
  core in the maw only takes damage while it roars. A broken claw stops
  sweeping. Phase 2: both claws at once, and drones.
- **THE MOTH**: four wing panels shield the core; shoot them off. Spore
  mines in rows with a gap; wing beats sweep wind particles and push the
  ship sideways (arrows at the edge warn). Phase 2: weavers.
- **THE FURNACE**: a three-legged walker. Stomps lift glowing legs and
  roll a wall of heat along the ground (fly above it); break a knee and
  it kneels with `BELLY OPEN` over the core. Fire fans, lava lobs at
  marked spots, kamikazes.
- **THE TWINS**: two mirrored ships linked by a glowing energy tether;
  only the lit core can be hurt, and the light swaps on a beat (the next
  one is bracketed). Crossing walls with one open lane, bursts and
  mirrored fans. Kill both.
- **THE CROWN**: the mothership. Phase 1 a ring of six turrets, spirals
  and hornets; phase 2 the eye (converging laser charge lines before a
  sweeping beam, fans, missiles); phase 3 it runs with high-speed pursuit
  streaks and you chase the heart through its debris and rear mines.

ECHO loops multiply boss HP by `1 + 0.4 × loop` and speed the clocks up to
1.6×; telegraphs never drop below 0.45 s.

## The squad

Three wingmen fly at once, each on its own brain (`wingmanAi.ts`) with a
profile in `balance.ts` `WINGMEN`: Heron hunts far and steals kills, Bison
stays close, tanks and shoots what threatens you, Dingo is fragile and in
between. Modes: formation, hunt (a depth window up to −95), regroup, cover
(when your hull is low). `stepSquad` spreads them over different targets,
except a boss core. On travel they fire 2.2× slower than in a boss fight
and only at targets inside z −45, so the player gets most kills; in a boss
fight they fire at full rate. They draw up to 45 % of the Hollow's aimed
fire, take damage, go down (their chip greys out with a respawn count) and
come back after 9–12 s.

**Mid-mission rescues & signature assists**: when a wingman drops below
35% hull they flash SOS and call for cover; killing a nearby threat
rescues them (+400 × mult, +20 wingman HP) and triggers their unique
tactical assist (also triggered on 10-kill streaks): **Heron** (`ACE
SWEEP`, 5-shot gold railgun volley), **Bison** (`IRON SHIELD`, +15 shield
and local bolt clear), **Dingo** (`MIXTAPE DROP`, +5 s Wing Overdrive and
+50% thrust), **Walrus** (`TARGET SYNC`, instant full Charge Shot),
**Zebra** (`FLASH RUN`, bolt clear, +60% thrust and +10 shield). Saving Dingo during his trouble set piece also pays +1000, 6 s Wing
Overdrive, full thrust and a bonus capsule drop. When all three wingmen
are alive and healthy (`≥ 55%` HP) and the player's combo climbs hot
(`≥ 12` kills, `×4+` multiplier, 36 s cooldown), the squad unleashes a
rare **ALL-RANGE FORMATION VOLLEY**: all three wingmen sweep across the
corridor in tight V-formation firing synchronized emerald/gold piercing
beams that shred enemies, clear incoming bolts, chip bosses/Shadow Wing,
refill thrust, and pay `+1000`. The squad row bottom-left shows each
pilot's portrait, hull pips and SOS/assist state; callouts (`HERON ▸ GOING
HUNTING`) show above it.

## The look

- **Pixel pipeline** (`pixel.ts`): three.js renders into a target at the
  pixel stage's logical size (320 wide on a monitor, 180 wide on a
  portrait phone), a post pass snaps every pixel to Neon Shrine's palette
  with a 4×4 Bayer dither, and the shared 2D stage adds the light map
  (lasers, engines, eyes, rings, flashes, projected from 3D), the whole
  number upscale, bloom and scanlines. The WebGL canvas is offscreen.
- **Biomes & atmosphere**: the ground shader has a mode per biome (sea
  with foam and sun glitter, forest floor with glow spores, basalt with
  lava veins, a mirror lake, and none in space, where a nebula and a
  ringed planet take over). Each biome sets matching hemisphere/key/fill
  lighting and a pooled ambient particle field (sea spray, drifting canopy
  spores, rising embers, crystal motes, star-dust), plus ridges and props
  (`models/props.ts`, instanced); arches and mines take the biome's neon.
  Sector changes, Boost, Slipstream and Crown Phase 3 drive speed streaks
  and dynamic FOV kicks.
- **Models**: flat-shaded low-poly builders, geometry cached per kind,
  materials per colour, pooled up front. The Hollow is dark violet with one
  accent glow per kind; friends are pale with their pilot's trim. The
  player flies their stored ship pick (`readShipDef`, the Dart unless they
  picked the Vandal in the Hangar before 2026-10-13; `themes/ships/three.ts`).
- **Model lab**: `?theme=starfox&lab=models` renders every model through
  the game's pipeline. `page=enemies|bosses|capsules|props|fx|biomes|squad`,
  `biome=`, `boss=pincer|moth|furnace|twins|crown`, `t=<s>&freeze=1`,
  `spin=0&yaw=<rad>`, `hits=1` (boss hit spheres), `near=1`, `far=1`
  (game distance), `flash=1`, `only=<name>`. `scripts/starfox-lab/shot.mjs
  <outDir> name=query …` screenshots pages in one browser; `info.mjs`
  counts draw calls and triangles per page. Both need the dev server and
  run under `flock /tmp/claude-1000/chrome.lock`.

## HUD and intercom

- **Wide screens**: the intercom is the Neon Shrine dialog box top-left
  (portrait, name line, typewriter), clear of the radio widget top-right.
  The dock at the bottom centre holds the boss name and bar, banners
  (WARNING, CLEAR, toasts), `S01 · score` and the hull bar. The squad row
  is bottom-left above the sound toggle; the arsenal bottom-right (timed
  chips, laser level, bombs, charge meter).
- **Phones** (≤ 640 px): the intercom runs full width under the radio,
  without the name line. The boss bar and banners sit under it; the dock
  keeps score over hull at the bottom edge between the sound toggle and
  the BOMB button; the side blocks take 8 px text. The 3D view renders 6 %
  higher on portrait screens, so the ship at the lane floor stays clear of
  the squad row. Everything interactive sits above `--app-safe-bottom`.
- **On the stage** (canvas HUD layer): capsule letters when the 3D letter
  is too small, lancer sightlines, the charge lock reticle, boss telegraph
  hatching and labels (`LOCK`, `NEXT`, `UP`, `COBRA`).
- The Escape pills (paused, hold to quit) sit at 30 % height, off the
  intercom.

## Debug hook

`?theme=starfox&debug=starfox` adds `window.__starfox`: `sector(n)` (jump,
also into ECHO: 6 = ECHO I), `boss(id?)` / `boss(true)` (finish it),
`bossPhase(n)`, `bossHp(frac)`, `give(type)` (a capsule, `gold`, `ring`),
`spawn(kind)`, `setPiece(id)` (`rings turrets carrier ambush dingo flyby
duel final warp aces phantom volley`), `god(on)`, `hold(on)` (wingmen hold fire), `state()` (phase,
sector, hull, arsenal, squad, kills, boss, the line on screen, fps and the
frame-time split) and `ctx`. A jump hushes the intercom.

## Tests

`npm run test:starfox` runs every `starfox-*` file (179 tests): `starfox-balance`
(hull, bestiary, speeds, squad profiles, rival, boss HP and time-to-kill),
`starfox-story` (the script's voices including Shadow Wing, line widths
against the intercom, the director, the squad rules and reactive
combat/assist/Phantom/Volley cues), `starfox-arsenal` (capsules, rings,
bombs, charge shot, barrel-roll deflection/parry, thruster boost/brake,
warp rings, ace squadrons, wingman assists and All-Range Formation
Volley), `starfox-phantom` (Phantom Belt hyperspace detour phase clock,
multi-lane crystal asteroid fairness, gold score rings, Crystal Breaker,
Shadow Wing Rival scaling/weave/telegraphs/defeat bounty),
`starfox-medals` (per-sector BRONZE/SILVER/GOLD/ACE grading, monotonic
merges, `starfoxMedalsV1` persistence and corrupt-storage safety),
`starfox-encounters` (every sector's script, density, set pieces, hidden
warp rings, ace flight paths, Cobra staying gone once down) and
`starfox-bosses` (attack wheels and the safe-gap proofs).
`starfox-wingman` (the wingman brain and `stepSquad`, 32 tests) runs
alone as `npm run test:wingman`. The balance tests hold invariants, not
the tuning numbers themselves.

## Frame time

Headless Chromium with software GL (SwiftShader) on Sleeper, the dev
server, 2026-09-25, median of 8 samples: 1280×800 travel 49 ms, a boss
46 ms, the Crown 36 ms; 390×844 at dpr 2 travel 55 ms, a boss 57 ms. The
old game measured ~47 ms at 1280×800 the same way. Almost all of it is the
2D stage reading back the GL frame (`stageMs`); the scene update is under
1 ms and three.js under 3 ms, ~75 draw calls. Not a phone measurement.

## Known gaps

- Physical phones and real GPUs are unmeasured.
- Boss fight lengths come from a DPS model plus one parked-ship check;
  they have not been timed in human play.
- `BUDDY_*` in `balance.ts` is the old single wingman's tuning, read only
  by its tests.

## History

The first Star Fox (2026-09-05 to 09-24) was an endless corridor with one
gold wingman and a gunship boss, the DREADNOUGHT. Operation Nightlight
replaced it on 2026-09-25: story, squad, five bosses and biomes, new
models and arsenal. The rest is in `git log`.
