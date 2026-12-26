## Global radio — én Neon Coast-synthwave-spiller på tvers av spillene

`components/RadioWidget.vue` (i `app.vue`, fast øverst høyre, z 60,
`♪ STASJON n/10` + mute) leser `composables/useRadio.ts` (stasjon/mute i
`useState`, persistert i `phareim.radioStation` / `phareim.radioMuted`).
Lyden kommer fra singleton-motoren `themes/radio/engine.ts` — opprettes på
første gesture og disponeres aldri ved theme-bytte. `M` sykler globalt
(widgeten eier den); første `pointerdown`/`keydown` starter radioen.

**Katalog (`themes/radio/catalog.ts`, `themes/radio/tracks.ts`):** ti
stasjoner på skiven, helt uten avhengigheter til nettleser eller spill-UI:

- **0–2 (Galaga / Space Voyagers):** `STARDUST RUN`, `VOID CHOIR`, `BULLET BALLET` (noter i `themes/galaga/audio.ts`)
- **3–5 (OutRun, `OUTRUN_OFFSET = 3`):** `FOR NOVA`, `SOUTHIE NIGHTS`, `SIDE B SUNRISE` (noter i `themes/outrun/audio.ts`)
- **6–9 (Neon Coast Arcade, `ARCADE_OFFSET = 6`):** `SOLAR MONOLITH` (Space Paddle), `FORCE POD RUN` (G-Type), `HIVE PROTOCOL` (Invasive), `CROWN OF NEON` (Hall of Fame) (noter i `themes/radio/tracks.ts`)

**Synthwave-motoren (`themes/radio/engine.ts`):** ren Web Audio-matte uten
lydfiler (holder `/` lett). Hver stasjon har sin egen `SynthProfile` i
`tracks.ts` over et fast, lav-CPU effektnett som bygges én gang per kontekst:

- **Tre-dekk crossfade:** stasjonsbytte fader utgående dekks tørr-, chorus-, romklang- og delay-send mykt ned (160 ms) mens neste dekk fader inn og ping-pong-delayen stilles om i en kort våt-dupp — ingen klikk, smell eller kryssende pad-akkorder selv ved rask `M`-sykling.
- **Delte effekter (0 ekstra noder per tone):** Juno-inspirert stereo-chorus (to motfase-LFO-modulerte korte forsinkelser), 80-talls gated stereo plate-reverb (14 ms pre-delay, høypass 320 Hz, stramt gate-kne), stereo ping-pong tape-delay (punktert åttendel + halvtakt, dempet tilbakekobling) og myk master-kompressor/varmefilter.
- **Stemmer:** delt akkordfilter + stereo-chorus på varme pads med 8-takters makrosveip, resonant analog bass + sub-sinus (riktig oktavretning per stasjon), full hold-lengde (`-2`-tokens) og forsinket vibrato på to-oscillator-lead, og 80-talls trommer med lett sidechain-pumping på pad/bass-bussen.

**Spillene:** Galaga / Space Voyagers II og OutRun spiller musikk via `radio.*`
og beholder kun SFX/motorlyd lokalt (to AudioContexts). Død, TIME UP og GOAL
fader ikke lenger musikken — radioen spiller videre. Galaga og Voyagers II
driver intensitet (`setIntensity` per bølge/boss med +2 halvtoner og tettere
arp); OutRuns SELECT MUSIC-skjerm velger fra egne tre spor (`OUTRUN_OFFSET`),
mens HUD-en under kjøring viser sann global stasjon på tvers av alle ti.
Pauser og skjult fane suspender begge kontekster (med stall-vern ved
gjenopptakelse); resume overstyrer aldri mute.

**Spill-lyd og samspill:** Spill med eget lydspor i `composables/useSound.ts`
(breakout, rtype, invaders, starfox, tetris, shore) og `themes/anotherworld/audio.ts`
parkerer radioen mens et run pågår (`suspend(true)` / `suspend(false)`);
one-shots spiller over radioen. Portalen / Neon Shrine (`themes/zelda/radioHold.ts`),
Night of the Dead Battery (`themes/battery/audio.ts`), Mini World
(`themes/miniworld/audio.ts`) og Lag Din Figur (`themes/figur/ui/sfx.ts`)
*holder* radioen med `engine.hold(true)` til de forlates, så verken autostart,
unmute eller lukket pausemeny vekker den mens de eier lyden.

**Kontrakt og tester:** `tests/radio-catalog.test.mjs` kontrollerer at alle ti
stasjonsnavn, offsets, noter, profiler og migrering stemmer mot
`galaga/audio.ts`, `outrun/audio.ts` og `themes/radio/tracks.ts`.
`tests/radio-engine.test.mjs` kjører hele motoren mot en streng falsk Web Audio
API (alle 10 stasjoner, nodebudsjett, crossfade, hold-lengde, intensitet,
`hold`/`suspend`/stall-vern og nedbrytning uten StereoPanner/Compressor).
Per-spill `playTrack/stopTrack/fadeMusic` i Galaga og OutRun er døde — ikke
koble dem til igjen.
