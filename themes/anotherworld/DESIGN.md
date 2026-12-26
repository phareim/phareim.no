# Another Shore — design

A homage to Éric Chahi's *Another World* (1991), set in the phareim.no
arcade. Rebuilt 2026-09-23 from the one-screen coastal walk into a
cinematic platformer in five chapters with a prologue and an ending, about
ten minutes long. Status and checks: `docs/games/another-shore.md`.

## Story

The pilot on your Hall of Fame profile flies the last run of the night over
the sea at dusk, toward the striped sun, in the ship you picked in the Hangar. A storm cell, a
reading off the sun, lightning. The sun tears open like a door and the
ship falls through it, into a pool on the far side.

| Chapter | Place | What happens |
|---|---|---|
| I · The pool | dusk shore | Surface before the tentacles wake; the wreck on the bottom; kick a leech; run under two hanging leeches; the beast watches from a far ridge and turns its head; a shelf to climb; the tide |
| II · The beast | night causeway | Arches, the tide, then a roar behind you: the chase over gaps, a leech, a step, a last wide gap. The beast leaps; a pink bolt takes it out of the air; two guards |
| III · The cage | the hall | Hanging in a cage with a tall stranger. Swing it until the chain snaps onto the guard below; take his gun; the stranger points and goes into a vent; a guard comes in for the first duel |
| IV · The hall | the hall, two floors | Shield duels, a blast door only a charged beam opens, a dead end until the stranger lowers the lift from the floor above |
| V · The lamp | storm, a stepped tower | Leeches, a rock out of the storm, two guards on the ledges, the lamp at the top. Lighting it turns the palette to dawn |

Ending: the sun comes up behind the lamp; the last guard's shot takes the
pilot down; the stranger drops on the guard, carries the pilot to a
winged thing that has settled at the edge, and they fly into the sun. If
all five optional Echoes were discovered, a 9 s wordless Director's Cut
epilogue opens before homecoming: twin-moon aurora curtains ignite, an
ancient alien star-ark rises from the clouds, and silhouettes of the lost
civilization raise a farewell salute as the twin winged riders ascend into
the light. Hard cut to the dusk sea: the ship comes out of the sun.
*Signal found. Welcome back, <pilot>.* (or *Resonance complete* at 5/5).

What is taken from the original: the pool and the tentacles, the leeches
and the kick, the beast first seen far away and then running you down,
the guards' shot that ends the chase, the swinging cage, the friend, the
one-button gun (tap, shield, charged beam), the wordless ending on a
winged creature. What is not: any of its screens, music or text.

## Look (`render/`)

Another World's discipline in Neon Shrine's paint (the pixel look since
2026-09-24, `docs/games/pixel-look.md`): flat polygons, no outlines,
sixteen colours per scene — indices 0–7 base hues, 8–15 the same hues
turned to the light. A face toward the light is base + 8; that is the
lighting model. Every palette is snapped to Neon Shrine's colours, keeping
each lit entry apart from its base.

The frame is drawn on the shared pixel stage at close to the original's
320×200 (a tall slice on a phone), scaled by a whole number. Scenes are
still laid out in CSS pixels; `render/core.ts` puts every primitive on the
logical grid: polygons are filled scanline by scanline at pixel centres (no
antialiasing; a sliver keeps one pixel, so thin limbs and stalks hold),
rectangles snap to whole pixels. The only gradients are the sky and the
sea, Bayer-dithered like the other pixel games. Palettes turn on hard cuts:
**dusk** (chapter I), **night** (II), **hall** (III–IV), **storm** (V, one
all-lit frame per lightning strike, none under reduced motion), **dawn**
(when the lamp is lit). Pausing draws the palette a step darker.

The world sits under a light map (a pale ambient per palette), and only
the living glow: cyan for the pilot and the friend's eyes, pink for what
kills (leech tips, the beast's eyes, guards' eyes, bolts, shields, the
blast door, the hall's emitter lines), gold for what helps (lamps, the gun
on the floor, the lamp at the top). What `glow()` draws also goes into an
emissive layer that later ordinary fills erase where they cover it; after
the light map that layer goes back on at full brightness, and each glowing
shape adds a light pool round it, so a bolt lights the wall it passes and
z-order stays exact. The pilot's suit, shots, charge and shield take the
Hangar ship's hull colour. The sun is the same striped sun as every other
game in the arcade, flattened into bands; it glows but only faintly lights
the rock it sets behind. The prologue and the homecoming fly over the
arcade's pixel dusk (`themes/base/pixel/scenery.ts`: dithered sky, stars,
the striped sun behind two ridges, a dithered sea with the sun's glitter).
Text in the cuts (flight log, SIGNAL LOST, the title, chapter cards) is
Neon Shrine's 5×7 font on the stage's HUD layer; the page's own text is
`--font-pixel`.

The camera follows with a lead toward where the figure faces, holds the
ground line at 84 % (80 % portrait), follows dives and climbs with a dead
zone, and does not follow a fall. The horizon keeps a small vertical
parallax and never leaves the frame. Portrait phones see 620 world px
across; landscape at least 700.

## Play (`engine/`)

Pure and deterministic (fixed 1/120 s substeps, no randomness).

- **Figure** (`player.ts`): run 250 px/s ramping smoothly into a 272 px/s
  sprint stride, with snappy turn-around braking; a pure vertical jump is
  a hop, a running or directional stride jump clears ~200 px; hold to
  jump full height. Crouch stops the figure. Pressing into a ledge within
  reach pulls the figure up onto it (the mantle), also out of water.
  Swimming: up strokes and rises, the surface floats, deeper water sinks.
  A hard landing costs 0.25 s.
- **Action**: without the gun, a kick whose active strike window matches
  the extended boot pose and kills leeches. With it, as in the original:
  a tap fires (buffered across the tail of cooldown), a hold (0.22 s)
  raises a three-hit shield with phantom-bracket preview and HP notches,
  a longer hold (0.9 s) fires a beam with a white star-flare ready tell
  that breaks shields and blast doors (ordinary shots deflect off blast
  doors with a spark tell). The figure stands still while the gun is in
  use; crouched, it fires low (leeches). Every threat kills in one hit.
- **Threats** (`actors.ts`): tentacles rise 3.2 s after the figure first
  swims and take it at the waist (briefly startled back if the pilot
  dives for the sunken wreck Echo); leeches crawl or hang with drip tells
  and drop; the tide warns with rising spray before covering a low slab
  on a 4 s cycle; a rock drops ahead where grit intensifies; the beast
  watches and bounds off the far ridge in chapter I, then gains on you in
  chapter II; guards notice a figure standing on their floor within
  380 px (never one mid-jump), raise shields, telegraph every shot 0.28 s
  ahead with a rising charge flare and aim-tell, fire every 1.05–1.6 s,
  and crouch to meet a crouching figure.
- **Hidden Echoes & Hall Prism**: five optional environmental discoveries
  (one per chapter: sunken wreck flight recorder, claw-scarred arch cairn,
  friend's duct signal, high hall star-chart balcony, feathered storm
  spire with a perched winged creature that takes flight). Finding all 5
  unlocks the extended wordless Director's Cut epilogue. Chapter IV's
  upper gallery also features a luminescent cavern leviathan passing
  behind translucent crystal ribs and an optional low crystal prism
  conduit that refracts crouch-shots off ceiling relays straight past
  guard shields.
- **Deaths** are 0.9 s vignettes, then a hard cut back to the last lamp:
  the chapter is rebuilt as it was, minus what lay behind that lamp.
- **Chapters** (`levels.ts`) are data plus a small script each (the chase,
  the cage, the lift, the storm and dawn). `game.ts` strings them together
  with the cuts, the play clock and the save.

## Sound (`audio.ts`)

Silence by default; music is an event. Ambience beds per place (sea, night,
hall, storm, dawn), surface-aware footsteps (stone/metal/wet + sprint),
resonant gun charge-hum, one-shots for every engine event (including the
crystal prism refraction and cavern leviathan song), and five cues: the
prologue's arpeggio (cut off by the lightning), the chase, the capture
stab, the ending theme, and the Director's Cut `resonance` coda. The site
radio is parked while the run's own sound plays and unparked on mute or
exit.

## Saves (`progress.ts`)

`{ chapter, checkpoint, hasGun, deaths, elapsed, savedAt, echoes }`,
written on every chapter, lamp, Echo, death and the gun, on pause, leave
and a hidden tab: to `localStorage['phareim.shore']` and to the pilot's
profile slot (`/api/save`, game `anotherworld`, `< 1 KB`); newest write
wins. Older saves without `echoes` parse cleanly as `0`. A finished
crossing clears the slot and records the time; speedrun & No-Death PBs
(`0 DEATHS` badge, overall PB, 5/5 Resonance PB) live locally in
`phareim.shoreRecords`, and an optional corner timer toggle (off by
default) lives in `phareim.shoreTimerHud`. The Hangar shows CHAPTER n/5
and the play time, or the best finish.
