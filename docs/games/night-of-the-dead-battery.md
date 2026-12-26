## Night of the Dead Battery (built 2026-09-25/26)

A point-and-click adventure in the manner of LucasArts' *Day of the Tentacle*:
three friends in worn white rabbit suits (a costume party that turned out to
be a quiz night) break down in a storm outside Villa Voltvik. The house
splits them up — Kjell on the ground floor, Dag in the cellar, Espen in the
attic — and they have to work together, passing things by dumbwaiter, to
charge a car battery with lightning at midnight. Theme id `battery`, reached
from the ninth cabinet in the town's arcade. Petter asked for it on
2026-09-25 ("ridiculously ambitious… heavily inspired by the classic Day of
the Tentacle"); the bunny suits were his addition.

Story, cast, rooms, the full puzzle chart and the interface: 
`themes/battery/DESIGN.md`. How the parts fit (for anyone changing it):
`themes/battery/BUILD.md`.

**Playing.** The SCUMM panel under the scene: a sentence line, nine verbs,
the inventory and the three heroes' faces. Click a verb, then a thing (or
an item, then a thing: "Use oil with rusty socket"; using an item directly
on an NPC also falls back cleanly to giving it). Inventory items can also
be combined with each other for custom gags. A click with no verb walks
(with a subtle floor ripple); a right-click (on touch: hold, with a visual
charge ring) does the thing's default verb. Click a face to switch hero
(triggering soft, interruptible cross-floor room check-ins); LOOK AT a
face for jealous comments about what your friends are holding or doing;
GIVE an item to a face to send it by dumbwaiter with multi-voice reaction
chains and ping-pong backlash; TALK TO a face (or press `H` / tap `?`)
for contextual cross-floor banter and a 3-tier diegetic hint (nudge,
focused clue, then plain plan); or TALK TO any dumbwaiter hatch for 3-way
conference calls. When you go a while without progress, the most helpful
friend's portrait softly pulses a tiny speech bubble. Hold or tap `Tab`
(or tap `◎`) for optional Hotspot Peek brackets and labels; touch taps
also add 5 px of hit-target forgiveness on tiny pickups. Keys: G P U O L
S C T Y for the verbs, 1 2 3 switch, `Tab` hotspot peek, `H` hint, `.`
skips a line, Space or P pauses (with a quick `? HINT` button and the
compact **Joke Box** deed scrapbook), an Escape tap pauses and a 3 s hold
saves and quits to the title. A phone held upright zooms in: the view is
about 160 pixels wide, so the scene fills the screen's width at a bigger
scale and the camera scrolls more, over a thumb panel anchored to the
bottom and under the room's name. The dollhouse cross-section that used
to fill the top is parked in `render/header.ts`.

**Secret gags & Director's Joke Box.** Twelve optional bonus deeds
(`content/deeds.ts`: Radio Ears, Guest of Honour, Chalk Chef, Rattle and
Roll, No Carrots Here, The 1926 Foxtrot, Unopenable Tour, Ghost
Certified, Wrong Voltage, Ribcage Rhythm, Crooked Curator, and Cabinet 09)
unlock brief HUD toasts, pixel-icon badges inside the Pause & Ending
**Joke Box** scrapbook (with cryptic clues for unfound gags, sized to fit
375×667 with zero scrolling), tailored reunion callbacks and curtain-call
postcards in the credits, and five bunny-suit ranks on the ending card
(with `PLAY AGAIN` and Joke Box inspection) — never required to finish,
keeping `SOLVE_COUNT` at 22.

**Code.** `themes/battery/`: `engine/` is pure TypeScript (the sentence,
scripts as generators yielding commands, walking with A*, the layouts,
saves, hotspot peek, deed toasts, soft switch banter and dumbwaiter
hooks); `content/` is the game (heroes, items and item combinations,
shared flags, 12 secret deeds, cross-floor banter and dumbwaiter chains in
`banter.ts`, one file per room, the story with tailored postcards and
curtain call, 3-tier hints, the list of sound names); `render/` paints on
the site's pixel stage (`themes/base/pixel/stage.ts`) — one painter per
room (with ambient dust motes, glints, hearth sparks, ghost-tea steam,
mouse eyes, greenhouse spores, and live electrical pulses), one per NPC,
the hero rig, item icons, the panel and HUD overlays; `audio.ts`
synthesises the score (one theme, an arrangement per floor that
crossfades on the bar when you switch hero), the storm plus per-room
ambience (fireplace crackle, B-flat fridge hum, lab mains & bubbles),
every sound effect and the speech blips. `Landing.vue` loads `Game.vue`
as its own client-only chunk.

**Saves.** localStorage `phareim.battery` after every finished action, and
the player's profile slot (`/api/save`, game `battery`, at most every 20 s
and when the tab hides). The newest wins when the title screen loads. The
Hangar shows puzzles solved (n/22) and play time. Winning clears the slot
and records the best time.

**Checks.** `npm run test:battery` (in CI): the engine with a made-up house
(walking round furniture, sentences, doors, choices, the dumbwaiter,
layouts, saves); each floor's puzzles; the story (intro, every failed
midnight, the finale, 3-tier hints); upgrades (item combinations, natural
NPC USE fallback, cross-floor switch gossip, jealous portrait remarks,
intercom conference calls, dumbwaiter reaction chains & ping-pong, all 12
secret gags, Joke Box metadata, tailored ending postcards & curtain call,
hotspot peek, touch slop, exhaustive glyph/wrap sweep); the audio against
a fake Web Audio; and a walkthrough that plays the whole game from a new
game to the credits. `scripts/battery-lab/shot.mjs` screenshots any room
in any state in one headless Chromium (run it under `flock /tmp/claude-1000/chrome.lock`).

**What would make it redundant.** Petter retiring it from the arcade: then
drop the cabinet in `themes/zelda/world/town.ts` (and its art in
`themes/zelda/render/exits.ts`), the registry entry, `SAVE_GAMES`, the
Hangar line and the CI step.
