# Rex & Nova: Space Voyagers II — Heart of the Oven

A Wing Commander III–style cockpit space-combat campaign at `/?theme=voyagers2`, in the
SPACE VOYAGERS cabinet since 2026-10-16 (Space Voyagers I, `galaga`, is parked). Written
2026-10-16 from Petter's brief ("the Galaga port fell short gameplay-wise … closer to the
absolute banger Wing Commander 3, still retro-future 80s, the two of them in one ship").
What the game is: `themes/voyagers2/DESIGN.md` (it wins where this file disagrees). This
file says what is built and where.

## Files

| File | Job |
|---|---|
| `themes/voyagers2/DESIGN.md` | The design: world, the two seats, flying, guns, missiles, damage, enemies, the wing, a sortie, the campaign, the picture, the cockpit, controls, tuning targets |
| `themes/voyagers2/Landing.vue` | The title (server-rendered): new campaign, continue, or Ace Gauntlet (`G` / button, local best score & Ace Medal rank), who you are. Loads `Campaign.vue` on the tap that leaves it, so `/` carries the title alone |
| `themes/voyagers2/Campaign.vue` | Everything after the title: act cards, the hub, a sortie or Ace Gauntlet skirmish (`Game.vue`, mounted only while one runs), the campaign debrief (with Crew Bond & golden `* EXTRA CHEESE *` badge), the Ace Gauntlet medal debrief (local `voyagers2.gauntlet`, never touches Campaign Hall of Fame), the ending, and the Hall of Fame (`voyagers2`, once at the end of a main campaign). The save: localStorage `voyagers2.save` |
| `themes/voyagers2/Hub.vue`, `roomSpots.json` | The Deep Dish between sorties: three rooms (pictures with the crew and interactive props — oven, radio, Nonna's rotating daily kitchen specials / Test Volcano, porthole, moped, oven door, Ace Gauntlet arcade cabinet, vending machine; boxes from `rooms.json`), the faces to tap under them, the Crew Vibe / Bond meter and tiered kitchen banter arcs, the talk box with choices, Nonna's briefing, the chalkboard route, the killboard (with crew morale & vibe), Babs on the TV |
| `themes/voyagers2/Game.vue` | A sortie: the canvas, the 60 Hz clock, keys and thumbs (`V` / `OVR` overdrive, `Z` snap-slide, `1`–`5` tactical wingman CB orders with Shield Wall, back-seat manual decoys, pause invert toggle `I` / `INV`), the comms, sounds, hit-confirm / directional damage cues, the radio's intensity, the debug hook |
| `themes/voyagers2/audio.ts` | One-shots made by Web Audio (guns, hits, hit-confirm, lock, klaxon, decoy, CB, overdrive surge, boss phase sting, streak chime, torpedo save fanfare, tactical synergy triad, Ace Medal fanfare, system crack/fix, snap-slide) |
| `themes/voyagers2/engine/` | The simulation, pure and seeded, one `step()` a tick (below), plus `gauntlet.ts` (3-round Ace Gauntlet & medal rubric) |
| `themes/voyagers2/story/` | `cues.ts`, `lines.ts`, `director.ts`, `glue.ts` (the comms in flight, including Bond quips, wingman shout-outs, tactical synergies & Gauntlet rounds); `hub.ts` (briefings, talks, choices, daily specials, Crew Vibe banter arcs, debriefs, horoscopes, endings) |
| `themes/voyagers2/render/` | `index.ts` (the frame), `scene.ts` (three.js), `toon.ts` (four tones, the outline), `models.ts` + `shapes.ts` (every ship in code), `hud.ts` (crisp off-screen directional pointers for bosses/torpedoes/targets, boss bars, telemetry), `dash.ts`, `layout.ts`, `palette.ts`, `pix.ts` |
| `public/voyagers2/*.png` | The art lab's bitmaps (`scripts/voyagers2-lab/art/`, never edited by hand): portraits, the title card, act cards, endings, rooms, sky pieces, mascot faces and heads |
| `scripts/voyagers2-lab/shot.mjs` | Pictures, the touch check (a negative finger identifier drags the stick; PASS or FAIL), and the campaign screens (`act`, `hub`, `talk`, `debrief`, `strike`) |
| `scripts/voyagers2-lab/tune.mjs` | The tuning table: `node scripts/voyagers2-lab/tune.mjs all 4` |
| `scripts/voyagers2-lab/REPORT-art.md` | What the art jobs ordered, shipped and left for Petter to judge |

## The engine

| File | Job |
|---|---|
| `math.ts`, `rng.ts` | Vectors and quaternions (three.js's axes: nose down −z); the seeded generator |
| `types.ts`, `balance.ts` | The shapes of things; every number |
| `flight.ts` | How a ship flies, `steerTo`, and Snap-Slide pivot turns (braking into a hard turn) |
| `ships.ts` | Spawning (a big ship's guns are ships of their own, fixed to it), damage (shield, armour by side, core; exposed weak spots take 1.5× shield-piercing hits; a big ship as one pool; a torpedo pierces shields), kills |
| `guns.ts` | Nose guns with aim help and Oven Overdrive twin superheated bolts, boss spread barrages, turrets, bolts (swept hits; a gunproof hull deflects unless its cooling core is exposed; shooting down enemy torpedoes triggers Torp Save) |
| `missiles.ts` | Locks, seekers, darts, the Calzone's torpedoes (dynamic 5 s → 3 s lock as capital turrets are stripped, plus Hans's finale boost), the hound's (7 s), decoys |
| `ai.ts` | Every pilot that is not the player: Rat dive choreography, Bear jousts, wingman wing-link cover fire, rattled taunt commits, multi-phase boss patterns (charge → barrage → exposed cooling window), aces running when wrecked |
| `seats.ts` | The two seats (Overdrive turret boost, cracked-turret slowdown, manual decoys from the back seat) |
| `missions.ts` | The ten sorties as data: nav points, waves, convoys, big ships parked at a nav point, scripted events, the goal |
| `world.ts` | The world and `step`: nav points, autopilot (refills shields & patches systems; pit-crew top-up between Gauntlet rounds), landing, solid hulls, streak chains (up to 5×), Oven Overdrive surge, Hot Seat swap kills, clutch/crossfire/torp-save bonuses, multi-phase bosses, systems damage & partner wrench repair, the Sugar Crash on sortie 5, tactical wingman formation orders (`ATTACK` Focus Blitz, `SHIELD WALL` Regroup, `COVER` Clutch Intercept, `TAUNT` Bait & Switch) with clutch synergy cooldowns, in-flight Crew Bond gains, goals judged at landing, the script, launchers |
| `campaign.ts` | The tree (two deciding sorties, two endings: eight ways through, always eight sorties), the save (with backwards-compatible Crew Bond 0–100 & `* EXTRA CHEESE *` tier at 85+), sortie titles |
| `gauntlet.ts` | Ace Gauntlet (3-round escalating Boss & Ace skirmish: Prince Parmesan → Hans Duo → Capital Strike Blitz `OUTLET PRIME`), Ace Medal rank (`S`/`A`/`B`/`C`), and local persistence (`voyagers2.gauntlet`, isolated from Hall of Fame) |
| `bot.ts` | The test pilot: CLUMSY (keys), CASUAL, SHARP |

## The campaign

| Act | Sortie | Goal | What it is |
|---|---|---|---|
| 1 | FIRST SHIFT | patrol | three nav points; a bomber on the Deep Dish at home |
| 1 | CONVOY | protect (one of two haulers home) | raiders go for the haulers |
| 1 | OVEN UNDER SIEGE (decides) | defend (the Deep Dish keeps 55 %) | three waves of hounds; they need 7 s to lock |
| 2 | TAKE-OUT (won) | kill the OUTLET | turrets, then two torpedoes |
| 2 | SPILLED SAUCE (lost) | protect Ridley's tug | the autopilot is ambushed |
| 2 | HANS SHOT FIRST | patrol | Hans Duo defects at nav 2 and runs when beaten |
| 2 | THE DARE (decides) | duel | Prince Parmesan; his escorts leave after 12 s; he runs when beaten |
| 3 | THE BUFFET (won) | kill the BUFFET | six turrets, it launches rats, three torpedoes |
| 3 | LAST SLICE (lost) | survive 3 min, the Deep Dish keeps half | then Marge's rigs come and the Franchise runs |
| 3 | HEART OF THE OVEN | kill the VENT, the sortie ends with it | the Hut, its guns, the prince; Hans comes back at 25 s |

Turning back (a 3 s Escape hold, or TURN BACK on the touch pause screen behind the ⏸ chip in
the view's top-left corner) returns to the hub with nothing recorded: the same sortie waits.

Between sorties: the hub (Nonna's briefing first), talk choices and Deep Dish interactions (Nonna's daily kitchen specials, crew chats, radio/arcade/vending props, plus clutch saves and Hot Seat kills in flight) that move crew morale (the wing's skill, a quarter of the difference from 0.6), partner mood (how steady their aim is on the turret: a third better or worse at the ends), and Crew Bond (0–100, unlocking tiered kitchen banter arcs, extra Rex & Nova cockpit quips, wingman shout-outs, and the golden `* EXTRA CHEESE *` title badge at 85+ on the debrief and ending cards), the debrief, an act card when an act begins, the ending (won: DELIVERED; lost: FRANCHISED) and the Hall of Fame.

From the break-room arcade cabinet or the title screen (`ACE GAUNTLET`), players can also jump straight into the 3-round **Ace Gauntlet** skirmish (Prince Parmesan → Hans Duo → Capital Strike Blitz against `OUTLET PRIME`, no ace retreats, partial pit-crew top-up between rounds) for a local best score and Ace Medal rank (`S`/`A`/`B`/`C`) without touching the main campaign or Hall of Fame.

## The picture

three.js draws the view into a canvas one logical pixel a pixel (about 240 across on a phone
held upright, 262 rows on a wide screen); the frame goes onto the page's canvas at a whole
number `n` of device pixels a logical pixel, with no smoothing (`render/layout.ts`). Models
are flat faces in four tones a material, the outline is one ink pixel from the depth buffer,
colours are not colour-managed. Fighters are drawn 2.2 times their hit sphere's size (`VIS`),
so a fight at a few hundred metres fills the view.

## The debug hook

`/?theme=voyagers2&debug=voyagers2`, during a sortie, gives `window.__voyagers2`: `world()`,
`state()`, `seed(n)`, `bot('clumsy' | 'casual' | 'sharp' | null)`, `hold()`, `run()`,
`step(n)`, `auto()`, `swap()`, `menu(on)`, `touch(on)`, `invert(on)`, `end(won)` (the
sortie ends now: the lab's way to the debrief).

## Pictures and checks

    npm run dev
    node scripts/voyagers2-lab/shot.mjs [baseUrl] [scene,scene@size…] [outDir]

Scenes: `title`, `launch`, `fight`, `fight2`, `turret`, `menu`, `auto`, `home`, `touch`, `act`,
`hub`, `talk`, `debrief`, `strike`; sizes `p844` (390 × 844 at 3x), `p664` (Safari with its
bars), `phone` (375 × 667 at 2x), `wide` (1280 × 800). On Sleeper the browser needs WebGL on
the CPU: a `CHROME_BIN` wrapper that runs `chromium-browser --use-angle=swiftshader
--enable-unsafe-swiftshader`, through `heavy -x chrome`. Never against phareim.no or a
preview: the ending posts a score.

## Tuning (2026-12-26, bots, 4 seeds a sortie)

| Sortie | CLUMSY | CASUAL | SHARP |
|---|---|---|---|
| FIRST SHIFT | 4/4 | 3/4 | 4/4 |
| CONVOY | 4/4 | 4/4 | 4/4 |
| OVEN UNDER SIEGE | 4/4 | 3/4 | 3/4 |
| TAKE-OUT | 4/4 | 4/4 | 4/4 |
| SPILLED SAUCE | 4/4 | 4/4 | 4/4 |
| HANS SHOT FIRST | 4/4 | 4/4 | 4/4 |
| THE DARE | 1/4 | 4/4 | 4/4 |
| THE BUFFET | 2/4 | 4/4 | 4/4 |
| LAST SLICE | 4/4 | 4/4 | 4/4 |
| HEART OF THE OVEN | 3/4 | 3/4 | 3/4 |
| ACE GAUNTLET (3 rounds, skirmish) | 3/4 | 4/4 | 4/4 |

The bots never shoot torpedoes down, never taunt a bomber off, and never trigger tactical CB
wingman synergies; a person can. Casual and sharp
bots trigger Oven Overdrive when charged. Stripping capital ship turrets speeds torpedo lock
from 5 s down to 3 s and opens a cooling-core weak spot; multi-phase aces (Prince Parmesan,
defected Hans Duo) telegraph a charge → barrage → exposed cooling window for 1.5× weak-spot hits.

## Tests

`npm run test:voyagers2`: the arithmetic; the engine (determinism, flying, steering, damage,
guns, missiles and decoys, the seats, the back seat's gunnery, streak chains and Oven Overdrive,
torpedo saves, manual back-seat decoys, Hot Seat swap window and Snap-Slide, multi-phase boss
choreography and weak spots, capital turret-strip lock speedups, systems damage and auto-repair,
Sugar Crash and Iron Stomach, tactical wingman formation orders — Shield Wall damage dampening
& shield regen, Focus Blitz, Clutch Cover aggro pull, Bait & Switch torpedo lock break, and
synergy cooldowns — in-flight Crew Bond progression, 3-round Ace Gauntlet flow without ace
retreats, a sortie, ejection, landing, every bot home from FIRST SHIFT); the words (every line
fits, seat cues in both voices, every portrait on disk, high-bond banter & wingman shout-out
triggers, SFX coverage), the director's seat rule, the layout on nine screens (including touch
OVR button, pause INVERT toggle, and off-screen directional arrow clearance around RadioWidget,
pause chip, and thumb buttons); the campaign (the tree, the save & legacy Crew Bond migration,
every sortie's words, interactive Deep Dish room props, daily specials, Crew Vibe banter arcs
and reactive debriefs, Ace Gauntlet S/A/B/C medal rubric, local record persistence and sharp-bot
completion, each kind of goal won by the bot, Hans's defection, the finale ending on the vent
with the Hut never a target, help arriving).

## Open

- Nobody has played it with hands, heard it, or held it on a phone (2026-10-16).
- Hans Duo is painted into the break room, so he stays on its couch after he defects (only his
  face and his tap go).
- The mascot bear and rat may sit too close to Freddy Fazbear and Chuck E. Cheese
  (`scripts/voyagers2-lab/REPORT-art.md`): Petter's call.
