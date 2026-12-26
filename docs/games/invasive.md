## Invasive (Invaders Mk II)

`?theme=invasive`, the cabinet at the left end of the arcade's back wall.
Space Invaders with nearly every rule taken out: no rows, no waves, no lives,
no bunkers, and killing invaders one at a time is the slow way to play.

**The idea.** The sky over the town is one organism. A grid of cells
(about 30×45 on a phone, 52×50 on a desk) holds its tissue, and every cell is
a four-pixel invader with two frames. The ceiling is flesh with a heart in
it; tendrils grow from the ceiling down to the roofs, one cell per heartbeat.
Tissue lives only while it is joined to a heart. Three rules follow, and they
are the whole game:

- **Cut & surgical combo.** A bolt takes out the lowest cell in its column
  (guided by a faint column laser sightline that brackets high-value cut
  points and organs). Everything that hung from that cell has lost its heart:
  it flickers white-hot, cascades outward from the cut in a musical run, and
  breaks apart into glowing tumbling mass chunks. Consecutive qualifying cuts
  (3+ severed cells or a root cut within 4.8 s) climb a surgical combo
  multiplier (`×1` up to `×5` at `CUT X8`), multiplying base cut points
  (`n × (2 + ⌊n/8⌋)` plus organ bonuses) and accelerating mote drops at high
  combos.
- **The lance.** Severed tissue sheds gold motes (one per four cells, one per
  three at combo `X4+`, plus guaranteed/double rich motes from specialized
  organs). Caught by the cannon they fill the curb along the street, alerting
  at 80% charge so you can slide under the heart. Full, the lance fires by
  itself for 3.2 s: a plasma beam that eats four cells a tick (extended up to
  +1.2 s by burning through arteries). Bolts glance off a heart; only the
  lance kills one (alongside neural feedback shocks on the Synapse Overmind).
  When the last heart goes, the whole layer collapses outward from it, every
  lit house gets a window back, and the next species descends.
- **The windows.** There are no lives. A tendril that reaches the roofline
  creeps to the nearest lit house and roots; each root puts out a window
  every few beats until it is cut. The windows light the picture (the light
  map's ambient, street lamps, and chimney smoke follow them), so a losing
  town is a darker screen. When every window is out the run ends: THE TOWN IS
  DARK.

**Biological anatomy.** Specialized cell types deepen every cut while obeying
the core connectivity rule:

- **Artery (`ARTERY`).** Pulsing vascular conduits beneath hearts and in
  upper tendril necks. Rupturing or severing one sprays double rich gold
  motes, triggers cardiac calm (slowing BPM by 22% and pausing walking hearts
  for 3.5 s), and extends an active Lance beam.
- **Chitin (`CHITIN`).** 3-HP calcified armor plates guarding armored hearts,
  tendril elbows, and Nautilus shell ribs. Grinding them from below takes
  three bolts, but cutting softer tissue above them shatters the whole armored
  mass for free.
- **Synapse (`SYNAPSE`).** Crackling bio-electric relays at forks that speed
  up nearby tips. Shooting or severing one discharges a lightning arc across
  adjacent cells (including a 1-cell horizontal gap in the sky), enabling
  single-shot double-tendril cuts without harming hearts or the indestructible
  top row.
- **Regen (`REGEN`).** Regenerative hydra buds that sprout a fresh tip every
  two beats if mowed from below — cut above the node to amputate it for good.
- **Pod (`POD`).** Spore blisters that swell visibly before launching living
  (and in later species, swaying) spores that snare the cannon for 1.1 s;
  bolts pop spores cleanly.

The heart rate is the difficulty. It rises with tendril mass (pruning calms
it, and rupturing an artery briefly shocks it slower) and with `rage`, which
climbs for as long as a layer stays alive. The top row of the ceiling cannot
be shot (it is the organism's back, continuing above the screen), so the
ceiling cannot be cut in two.

**Layers, ecologies & 3 Apex Boss Species.** Four regular species cycle with
escalating tier difficulty, and every 5th layer rotates through three distinct
Apex Boss species (`speciesFor` / `bossKindForLayer`):

| Layer | Species | Ecology | What is new |
|---|---|---|---|
| 1 | MOSS (pink) | Biolume Dusk | tendrils, pulsing arteries, spore pods |
| 2 | VINE (violet) | Synapse Storm | fast branching, bio-electric synapses, prowling heart, sheet-lightning dusk |
| 3 | CORAL (orange) | Ember Reef | bark hardening, 3-HP chitin shields under heart & bends, denser pods |
| 4 | MYCEL (teal) | Abyssal Aurora | twin hearts, regenerative hydra nodes, synapses, live aurora sky |
| 5, 20, … | **CROWN MITOSIS** (gold) | Eclipse Corona | **Apex Boss 1**: armored heart undergoes **mitosis** at 50% HP, splitting into two crowned prowling hearts linked by a healing **Aorta bridge** of arteries |
| 10, 25, … | **ARMORED NAUTILUS** (pearl/teal) | Abyssal Shell | **Apex Boss 2**: coiled rotating Chitin carapace that opens a moving vulnerable **valve slot** beneath the heart; severing its outer coiled shell ribs via their soft vascular hinges shatters the carapace wide open for 7 s (`+50%` core damage), with a 50% HP **Shell Surge** re-armoring phase |
| 15, 30, … | **SYNAPSE OVERMIND** (electric cyan) | Neural Crown | **Apex Boss 3**: neural web boss with a cortex barrier while ≥2 relays live, pulsing synchronized column lightning relays across its hanging ganglia; surgically amputating its relay ganglia cancels the charge and sends massive **feedback shocks** right back into the Overmind heart, with a 50% HP **Neural Surge** |

**Modes.** Selectable cleanly on the title screen (or Left/Right while idle):

- **INVASION** (default): endless escalating layers rotating all three apex
  bosses. This is the **only** mode that submits scores to the Hall of Fame
  (`submitScore('invasive', score)`, never 0).
- **DAILY SPECIMEN**: deterministic `Europe/Oslo`-date seeded single-specimen
  dissection challenge (`osloDateKey`, `dailySpecimenFor`, `startDaily`) with
  a procedural funny Latin scientific binomial name (e.g. *Corallus Voltus*),
  custom mutated organ/boss phenotype, a **Par-Cut target** (`+500` bonus when
  achieved), victory debrief (`SPECIMEN DISSECTED`), and local daily best
  persisted in `localStorage` (`invasiveDailyBest`).

**Surgical Precision Medals & Field Guide.** Four live precision medals award
bonus points, pixel-HUD callouts, and debrief badges (each awardable once per
layer):

- **`CLEAN AMPUTATION!`** (`+150`): sever 15+ cells in a single surgical cut.
- **`CASCADE SURGEON!`** (`+200`): reach surgical combo `X4+` or sever 2+
  specialized organs in one cut.
- **`HEARTSTRIKE!`** (`+250`): deal sustained Lance core damage (`10+` hits or
  a heavy finishing burn) or land an amplified Overmind relay feedback shock.
- **`NO-MISS LAYER!`** (`+300`): clear a layer with zero town windows lost and
  zero spore snares.

Opening **FIELD GUIDE** inside the Pause dialog reveals a compact live tactic
callout for the active specimen/boss alongside a color-swatched legend of all
six living tissue types (Artery, Chitin, Synapse, Regen, Pod, Root).

**Controls.** Keys: ← → / A D move (and switch mode while idle), hold Space
(or ↑ / W / Z) to fire, P or an Escape tap pauses, a 3 s Escape hold quits.
Mouse: the cannon follows the pointer, hold the button to fire. Touch: the
cannon is under the finger with a subtle thumb-rail marker on the earth strip
below the street (above the bottom band), firing while held; a tap sends one
bolt up that column.

**Sound** (`audio.ts`). No loop and no samples. The heart is the kick (with a
wet vascular thump under danger and a staggered echo on twin-heart layers),
and every cell that dies in a cascade climbs the active species' five-note
scale (including dedicated abyssal Nautilus and neural Overmind scales, adding
harmonic shimmer on high combos). Arteries, chitin cracks, synapse zaps, regen
slurps, combo milestones, boss mitosis, Nautilus valve shifts/shell shatters,
Overmind charges/pulses/feedback shocks, precision medals, and daily clears
all synthesize through `composables/useSound.ts` (`playTone`, `playNoise`:
shared context, buses, and mute). The radio is parked for the run and resumed
at game over.

**Code.**

- `themes/invasive/engine.ts`: the rules, pure (no DOM, no clock). Typed
  arrays for the grid, 4-connected flood fill from live hearts, organ
  behaviors, surgical combos, all 3 rotating apex boss species (Mitosis,
  Nautilus, Overmind), deterministic Oslo-date Daily Specimen generator,
  surgical precision medals, `stepGame(g, dt, input)`, `inspectCut`, event
  stream, and `autopilot`.
- `pixel.ts`: seven ecology palettes (five core + Abyssal Shell Nautilus +
  Neural Crown Overmind), organ sprites, standard/mutated/Nautilus/Overmind
  hearts, town houses/streetlamps, and ecology backdrops.
- `Game.vue`: canvas on the shared pixel stage, loop with micro-hitstop,
  glowing severed-mass chunks, shockwave rings, synapse & Overmind neural
  filaments/telegraph beams/feedback arcs, Nautilus valve beacon & exposure
  bar, live medal toasts, surgical column sightline, ambient sky ecologies,
  input, hints.
- `Landing.vue`: async-loaded game (`defineAsyncComponent` inside
  `<ClientOnly>`), Invasion / Daily Specimen mode switcher, live score /
  layer / apex / par / combo HUD, Pause dialog with optional Field Guide card,
  and Invasion / Daily Specimen debrief with medal badges.
- A field's size is fixed for a layer; a resize is taken at the next layer
  (`setField`), at once in the attract mode. Tendril count, lance charge, and
  key speed scale with the field's width (`cols / 32`).
- Score id `invasive` in the Hall of Fame (main Invasion mode only; never 0).

**Tests.** `npm run test:invasive`: organism wholeness and non-stalling,
surgical cutting & ceiling integrity, bark, arteries, chitin, synapses, regen
hydra buds, surgical combos, all 3 boss species (CROWN Mitosis + Aorta bridge,
ARMORED NAUTILUS rotating valve + shell rib amputation/exposure, SYNAPSE
OVERMIND neural charge/pulse + ganglion amputation feedback shocks & boss
rotation across layers 5/10/15/20/25/30), Daily Specimen determinism/par-cut/
clear flow, all 4 Surgical Precision Medals, swaying spores, lance & twin
hearts, roots & windows, field resize, determinism, autopilot runs on phone
and desk fields, and landing chunk / Hall-of-Fame mode-gating invariants.

**Lab.** `node scripts/invasive-lab/shot.mjs <devUrl> <outDir> [phone|desk]
[seconds] [every]` screenshots the title and then a run the autopilot plays
(`&bot` on the URL, dev server only).
