## Nova & Rex' Drive to the Mountains (the theme `outrun`)

`?theme=outrun` is a pseudo-3D road racer in the manner of the 1986 cabinet:
Nova and Rex, of Nova's Solo Rescue (`~/github/nova`, nova.phareim.no), drive a
red convertible from Neo Boston to the mountains in one night. Nova drives; Rex
holds the pizza. © 1Q89 Sleepy Productions, on the title.

**The run.** Title (the autopilot drives behind it, showing discovered postcard
endings `X/5 POSTCARDS`) → PICK A TAPE (three tracks, ←/→, 1–3 or tap, 10 s
timer) → 3-2-1-GO → five stages. Every stage ends in a Y: left leads to the
easier stage, right to the higher and harder, fifteen stages in a pyramid
(1+2+3+4+5), twin overhead **Fork Highway Signs** (`← ROUTE NAME` / `ROUTE NAME
→`, with `A`–`E` postcard badges on the final fork) both as dual-shield road
gantries and in the upper HUD as the split nears, plus a sign in the gore. Each
stage also has its own weather/atmosphere, a scenic roadside landmark (+5000
bonus), and a named rival driver to duel (+15000 to +25000 bonus). A column is
an hour of the night and a step nearer the mountains:

| Column | Hour | Stages, left to right (weather · landmark · rival) |
|---|---|---|
| 1 | dusk | NEO BOSTON (clear · Kenmore Sign · Sal's Turbo) |
| 2 | night | NORTH SHORE (sea mist · Cape Ann Light · Skipper) · MILL TOWNS (neon rain · Mill Clocktower · Big Mac) |
| 3 | midnight | BARN COUNTRY (fireflies · Starlight Drive-In · Deputy Dale) · MOOSE WOODS (mist · Fire Lookout · Deputy Dale) · GRANITE NOTCH (storm & lightning · Old Man Ledge · Ghost '89) |
| 4 | dawn | COVERED BRIDGE (mist & red covered bridges · Kissing Bridge · Apex Annie) · LOON LAKE (aurora · Mirror Pier · Apex Annie) · LOGGING ROAD (mist + aurora · Timber Trestle · Ghost '89) · FROST HOLLOW (snow + aurora · Ice Waterfall · Apex Annie) |
| 5 | sunrise | MAPLE VALLEY (autumn leaves · Maple Sugar Shack · Summit King) · CABIN ROAD (autumn leaves · Pine Overlook · Summit King) · THE NOTCH (snow · Granite Gateway · Summit King) · SNOW LINE (snow + alpine stars · Alpine Chalet · Summit King) · SUMMIT ROAD (snow + aurora + alpine stars · Summit Observatory · Summit King) |

Six kinds of land (`Biome` in `engine.ts`): `city` (lamps down both kerbs,
triple-deckers, mills, payphones, two neon-lit tunnels, highway/neon
overpasses), `shore` (the sea on one side with sweeping lighthouse beam, a
lighthouse on the sand), `farms` (telephone poles, maples, barns, a diner,
payphones, covered timber bridges on Covered Bridge), `woods` (pines, deer
signs, a cabin), `pass` (pines, granite, highway/timber overpasses, one tunnel)
and `peaks` (snow, one tunnel). The START gantry carries four lamps: three reds
light with the countdown, all go green on GO. The checkpoint after the fork
extends the clock (75 s start, +63/62/61/60), evaluates the stage time against
the player's saved per-route Personal Best in `localStorage.outrunSplits`,
flashes crisp arcade split deltas (`-1.4S AHEAD` / `+0.8S BEHIND` /
`FIRST SPLIT PB!`), and pops a miniature glowing 15-node **Route Pyramid Map**
on the stage-clear banner. Whenever a route-stage has a saved PB trace, a
checkerboard-translucent cyan **Ghost Pace Car** (`PB GHOST`, zero smooth
alpha) runs alongside the player on the road. The fifth stage ends at a GOAL
gantry that pays 20000 per second left; the ending postcard comes up over the
road in a stipple with destination-specific sky/backdrop pixel flourishes, a
header stamp and a glowing Route Pyramid Map for all five destinations
(**A · Maple Pancake Diner**, **B · Pine Ridge Cabin**,
**C · Granite Notch Lookout**, **D · Alpine Chalet Terrace**,
**E · Aurora Observatory**). Discovered endings persist locally in
`localStorage.outrunEndings` (`X/5 POSTCARDS`). The result panel follows with
the postcard epilogue, a pixel-sharp SVG Route Pyramid Map, run highlights (top
km/h, max chain, drifts, rivals beaten) and the lap table (stage times as
`1'04"37` plus per-stage split deltas). TIME UP rolls the car to a stop; an Esc
hold quits. Score is km/h × 10 per second, +50000 per stage, close-pass chains
(pass within 0.62 half-widths at over 60 % speed pays 1000 × chain, held for
3.5 s up to ×8, broken by a crash or wall scrape), drift-exit boosts (+1500 /
+3500), slipstream slingshots (+2000), scenic landmarks (+5000) and rival
victories (+15000 to +25000).

**The look** is the one of Nova's Solo Rescue (`~/github/nova/docs/design.md`):
a late-1990s arcade board that scales sprites. Nothing is blended: no light
map, no bloom, no scanlines, no smooth fog, no glow on the lettering. The
shared pixel stage is asked for bare pixels (`present({ ambient: null, bloom:
0, overlay: false })`).

- **Bitmaps & palette-remapped liveries.** The car with the two of them in it
  (three frames: straight, swung left, swung right), four cars of traffic (a
  Checker cab, an 8-Tracks removal truck, a small round car, a station wagon),
  roadside props (including `payphone`), three backdrop bands (the skyline of
  Neo Boston, wooded hills, the range), six clouds and the ending card are
  indexed PNGs in `public/outrun/` (50 files, 185 KB), drawn at their own size
  or scaled with nearest neighbour. Named rival cars use cached pixel palette
  remaps (`art.livery` + `remapRivalRgb` in `color.ts`) with racing stripes and
  floating pixel distance tags (plus a flashing roof lightbar on Deputy Dale's
  cruiser). The talk portraits are copied from nova. How the PNGs are made:
  `scripts/outrun-lab/art/README.md`.
- **The road in flat colours**, one scanline at a time: asphalt in two tones
  (darkened under overpasses and slick with lamp reflections in rain/storm), a
  gravel shoulder in two tones, painted lines, the land of the biome in two
  bands with specks, and twin world-space rubber skid/drift trails projected
  onto the asphalt behind the rear wheels. After dark the headlamps put a
  lighter tone on the asphalt ahead of the car, thinning to every other row at
  its far end.
- **The hour, radio beat & atmosphere.** Each hour (`HOURS` in `renderer.ts`)
  has a sky of six flat bands, handed to one another over three rows of an
  ordered pattern, and a shade (`shadeRgb` in `color.ts`) that darkens plain
  colours while leaving lit colours (windows, lamps, tail lamps, screens)
  bright. When Global Radio plays (and reduced motion is off), a subtle
  quarter-note beat-synced Bayer-dithered horizon glow pulses behind the
  skyline/mountain silhouettes in the station's accent ink alongside a tiny
  3-bar tape equalizer on the HUD. Over the hour ride crisp pixel weather
  layers: Bayer-dithered northern aurora curtains, sweeping coastal lighthouse
  beam, horizon mist bands, slanted rain streaks, two-frame storm lightning
  flashes, perspective snow flurries, swirling autumn maple leaves, midnight
  fireflies and starry alpine sunrises.
- **Tunnels, overpasses & landmarks.** City tunnels carry electric teal/amber
  neon cove strips along concrete walls; mountain tunnels keep warm sodium
  bars. Overpasses (`seg.overpass`) arch across the road as highway girders,
  neon mill spans or red New England covered timber bridges with hanging
  lanterns, casting crisp road shadows underneath. Each stage places one
  handcrafted pixel landmark beside the road (`drawLandmark`).
- **The car is always drawn at its own size** (131 pixels wide), pinned at the
  number plate (`CAR_AX`), with wind-fluttering hair/headbands (`art.flutter`),
  roaring twin exhaust flames under boost, and spark/smoke/spray particles.
- **Signs & HUD** are code: green highway boards on steel posts, 5×7 pixel HUD
  in the corners (score, chain/draft/drift bar, clock, stage, route map,
  rival/weather tag, speedo, tacho, turbo gauge, tape readout, plus touch
  BOOST button and analog steering rail on touch screens). Title and result
  panels are HTML (`Landing.vue`) in the same inks with hard shadows, locked to
  `var(--app-height, 100dvh)` and respecting `--app-safe-bottom`.

**The talk** (`banter.ts`, pure and seeded like the engine). The page hands it
cues from run events (`talk()` in `OutRun.vue`): GO, a fork taken left or
right, a new stage by its biome, a rival ahead or beaten, a drift boost, a
slipstream slingshot, turbo overdrive, weather, switching radio stations (with
special lines for Space Voyagers stations 1–3 and dedicated car-ride reactions
for all four Neon Coast Arcade stations: `SOLAR MONOLITH`, `FORCE POD RUN`,
`HIVE PROTOCOL`, `CROWN OF NEON`), scenic landmarks, a tunnel, a close pass, a
chain of four, a bump, a spin, a wreck, a wall scrape, the dirt, a backfire,
six seconds flat out, the last ten seconds, TIME UP, and five
destination-specific GOAL postcard exchanges (`goal:0`–`goal:4`). Urgent cues
cut in on small talk and otherwise wait for the line on screen; reactions need
five quiet seconds; small talk starts by itself after nine to fifteen; nothing
is said twice in a run, and a cue whose lines are used up is passed over. Nova
stays dry and short (nine words at most, held by a test); Rex is cheerful and
hungry. Lines are at most 56 characters.

**Driving model** (`engine.ts`, 1/120 s substeps): five-speed automatic,
gravity along the slope, smoothed steering whose authority grows with speed,
centrifugal push with speed², dirt capping speed at 42 %, plus three linked
arcade systems:
- **Power drift**: steering hard into a bend (`|curve| >= 2.0`) at speed or
  tapping brake while turning carves a controlled drift with tighter apex bite,
  reduced speed scrub, twin rubber trails, escalating orange→gold→teal sparks
  and turbo charging (bonus charge in rain/storm/snow). Straightening cleanly
  after 0.7 s / 1.5 s fires a Drift Boost (+1500) or Super Drift (+3500).
- **Slipstream drafting**: tucking within 18 segments and 0.42 half-widths
  behind traffic or a rival builds the draft meter with wind ribbons and extra
  suction acceleration, charging turbo; pulling out past 65 % fires a Slingshot
  surge (+2000).
- **Turbo overdrive**: drifts, slipstreams, close passes and rival wins fill
  the turbo gauge (`0..1`). Once at ≥ 40 %, pressing Shift/X/E (or tapping the
  touch BOOST pad) unleashes Turbo Overdrive, lifting top speed to ~337 km/h
  (`1.15 × MAX_SPEED`) with twin blue-gold exhaust flames, FOV kick and turbine
  audio.

Traffic is slower than you and changes lanes only well ahead of you: a soft hit
is a BUMP, a hard one a SPIN, a roadside thing at speed a TUMBLE (barrel roll,
restart from standstill on the nearest lane). One named rival spawns per stage
in real runs (`!demo`) with gentle arcade rubber-banding; pulling 12 segments
clear wins the duel and refills turbo. Tunnel walls at 1.2 half-widths hold the
car on the asphalt and scrape speed off with sparks.

**Files.** `engine.ts`: pure and deterministic; stage table with weather,
landmarks and rivals, road/overpass/tunnel generation, fork approach state,
stage ghost sampling, drift/draft/turbo physics, traffic, rival duels,
collisions, clock, autopilot. `records.ts`: pure Round 2 data & logic for the
5 A–E postcard endings (`outrunEndings`), 15-node route pyramid geometry,
per-route PB checkpoint splits & Ghost Pace Car interpolation (`outrunSplits`),
and 10-station Global Radio beat-sync & banter routing. `banter.ts`: the lines
and rules for saying them. `renderer.ts`: frame rendering (hours, sky,
beat-synced horizon glow, aurora, weather, backdrops, road, skid trails,
sprites, Ghost Pace Car, tunnels, overpasses, landmarks, rivals, slipstream
ribbons, car, particles, 5 ending postcards + flourishes, Fork Highway Signs,
stage-clear Route Pyramid card, HUD, touch controls, talk box, PICK A TAPE).
`art.ts`: picture loading, shaded copies, rival liveries, checkerboard-cyan
ghost car silhouette, repeating bands, flutter frame. `color.ts`: inks, hour
shade, rival palette remaps and ghost silhouette pixel transform. `pixel.ts`:
whole-pixel shapes, talk box, rock tile, stipple. `audio.ts`: Web Audio engine,
drift/tyres, slipstream suction, turbine whine, rain ambience, wind, one-shots,
and the three tapes (`FOR NOVA`, `SOUTHIE NIGHTS`, `SIDE B SUNRISE`, shared
with stations 4–6 of the site's global radio). `OutRun.vue`: loop, input,
phases, messages, lightning, PB split/ghost/ending persistence, beat sync,
cues. `Landing.vue`: title (with `X/5 POSTCARDS`), mobile portrait `II` pause
button, and result panels with glowing SVG Route Pyramid & split deltas (DOM,
async-loads `OutRun.vue` inside `<ClientOnly>`).

**Controls.** Keys: ↑/W/Space gas, ↓/S brake (tap in turn to initiate drift),
←→/AD steer, Shift/X/E turbo overdrive, M cycles the radio (global widget in
play, select screen in PICK A TAPE), 1–3 pick a tape on the select screen, P or
an Esc tap pauses (audio and radio suspend), 3 s Esc hold quits. Touch:
throttle is open, drag anywhere to steer (analog rail shown at bottom), tap
BOOST when charged, a second finger brakes, tap the tape readout to change
track, tap top-center `II` in portrait to pause. Local storage keeps
`outrunRadio` (tape select), `outrunHighScore` (best score), `outrunEndings`
(discovered A–E postcards) and `outrunSplits` (per-route PB split times & ghost
traces).

**Checks.** Run via `heavy -- npm run test:outrun`, `heavy -- npm run test:radio`,
`heavy -- node scripts/test-affected.mjs --area scans`, and
`heavy -- npm run typecheck`. The outrun test suite covers engine physics (road
determinism, forks, fork approach signs, ghost recording, no props on asphalt,
overpasses/landmarks, countdown, gears, steering, skid, power drift & drift
boosts, slipstream drafting & slingshot, turbo overdrive, rivals, bump/spin/close
pass chains, tunnels, backfire, tumble/restart, clock, goal, autopilot),
records & persistence (5 A–E postcard endings & `outrunEndings`, 15-node route
pyramid geometry, per-route PB splits & `-1.4S AHEAD`/`+0.8S BEHIND` deltas,
ghost pose interpolation, 10-station Global Radio beat sync & banter routing),
banter (every cue and biome, all 4 new arcade radio stations, all 5 postcard
goal endings, faces, font/box fit, Nova's nine-word rule, single "wicked", no
repeats, cooldowns, priorities, seed determinism), and pictures & colour
transforms (exact PNG manifest, indexed bitmaps, portrait coverage, size
budget, hour shading, rival livery remaps, checkerboard cyan ghost silhouette).

`node scripts/outrun-lab/shot.mjs ~/oshots/x [scene,…]` renders the real engine
and renderer to PNGs in headless Chromium without Nuxt (`heavy -x chrome --` on
Sleeper). In dev, `window.__outrun` exposes `state`, `phase`, `drawMs`,
`ff(seconds)` and `jump(col, node)`.

The Hall of Fame lists `outrun` between starfox and tetris as Drive to the
Mountains, with `maxScore: 5_000_000` (a full run scores roughly 1.2–2.2
million).
