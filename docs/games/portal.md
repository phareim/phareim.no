## The Portal — phareim.no's front door (built 2026-09-24, the front page on the roof 2026-12-27)

**The front page.** `/` opens on the roof terrace of Petter's house, in the same
live world as the town: one engine, one map, one hero. The page's words are
ordinary HTML over the sky (`themes/portal/HomePage.vue`, `inert` when the
hero is in the town), written in `homepage.html` at the repo root and read by
`homepageParser.ts`. Each profile there (LinkedIn, X, GitHub, Bluesky,
Facebook, phareim.md) is a link and a sign on the terrace; the link is the
whole sign. Walk up to a sign and its text takes the place of the page's own;
A opens it. Walking down the stairs takes the hero into the Neon Coast.
A new profile needs a mark in `MARKS` (`zones/house.ts`); an unknown icon is a globe.

The front page uses self-hosted Fraunces for the name, DM Sans for the copy
and links, and IBM Plex Mono for the place. The three are local to the portal.
The camera looks across the slate roofs towards the sea. A single background
plane (`render/paper/terraceSky.ts`) carries the islands and town lights.
Its shader moves the aurora, starlight and reflections, then blends back into
the game's sky on the way downstairs. Reduced motion freezes the sky and smoke.

**Beyond the terrace.** The A/B tape post stands beside the east road at the edge of town. In Whisper Woods the cream signs lead to Underskog, Flickr and Threads. The chef runs the [Middag](https://middag.phareim.no) stall in the first clearing north of the road to Night Market. The stall fills columns 71–75, rows 4–6. Returning puts you between the two lamps, facing the counter at (73,6). Across the Mirror Lake bridge, the open book on the island table leads to Petter’s master’s thesis in NVA. Each asks before leaving. The links live in `world/overworld.ts` and their pixel art in `render/exits.ts`.


**The stairs** (`themes/zelda/world/stairs.ts` has every measure: terrace,
flight, height by step). `overworld` cols 22–23, rows 3–7, between the house
and the library: from the terrace (rows 1–2, cols 15–30, 3 tiles up) down an open
well, under the last of the roof and out of a doorway in the house's front.
Built in `render/paper/zones/house.ts`. The hero takes them a step at a time,
slower than he walks, with a footfall for each.

**How page and town meet.** `frontOf` says how much of the page is up, 1 on the
terrace to 0 near the foot of the stairs. `Zelda.vue` hands it to the renderer
(`FrameUI.front`: the camera stands further off and the picture is let down to
give the words sky) and to the page (`@front`, with a function from a place in
the world to a place on the screen: the links lie over their signs by it). While
the page is up there is no HUD, touch deck, music or menu. The address follows
the hero: `/` up there, `/?coast=1` in the town, and the browser's Back and
Forward walk him.
Until the world is drawn the screen is plain night, and words and world come up
together; without WebGL the same words and links come after eight seconds, on a
plain dusk sky.
Coming back from a game (`portal.return`) lands in the town.

The Neon Coast below is a small neon town you walk around in, and the west end
of Neon Shrine's world. Look for Petter's red house with the bike and the cat.
The buildings lead to everything else on the site: the arcade (a cabinet
per game, three more that leave for Nova & Rex: The Pizza Rescue on fighter.phareim.no, its
sequel Nova's Solo Rescue on nova.phareim.no and Vector Horizon on space.phareim.no, the
Hall of Fame board, the Hangar door), the VIP hall next door
(Ulrikke's games and a bar, for logged-in visitors), Petter's house (who he
is, three terminals to his profiles, the login console), the Library beside it
(A Young Lady's Primer, Carmen's Atlas on a spinning globe, Dyrewow's open-book
animal table, and an easel whose sketchbook draws itself), the KODING KATA stand west of Sleeper News
(two nerds and their old computers, in front of kata.phareim.no), the SLEEPER newsstand
(where Sleeper's feed is read inside the game: "The newsstand" below),
and east of the pier a quiet beach: two hippie
DJs (the one building loops live leads to jam.phareim.no, the one with the
records to the generative radio at radio.phareim.no, which shows a ⌂ TOWN chip back when the visit came from here) and people lying
about round a bonfire (2026-09-26; it replaced the radio studio by the
road). West, the shore road ends in a thicket: cut it
with the blade and it leads into the Wildwood (`docs/games/wildwood.md`).
The coast road runs east along the water into
Home Glade and round to the Keeper's hut. The adventure starts beside the fountain with the Keeper and his floating blade. A second road leads straight east into Whisper Woods
(`docs/games/neon-shrine.md`). It replaced Player One, the random
first-visit theme and, later the same day, Neon Shrine's own theme page.
Design and the reasoning behind the layout: `themes/portal/DESIGN.md`.

**Files.**

| File | Job |
|---|---|
| `themes/zelda/world/overworld.ts` | The overworld, 144×48. The town is columns 0–39 (`TOWN_W`): house and name (cols 12–21, door `p` at 17,7), the terrace and the stairs down through it ("The stairs" above), the Library beside it (cols 24–30, door `Ł` at 27,7), arcade, fountain, the NEW LOOK stall above the beach (where the hero's hair, clothes and colours are changed: `docs/games/neon-shrine.md` → "The hero's look"), the KODING KATA stand west of Sleeper News ("The Koding Kata stand" below), newsstand, signpost, pier (a retired ferryman sits at its end), the beach east of it (two DJ booths, a bonfire and the people round it, tiki torches), the kid and the cat, the coast road east, the thicket and warp west into the Wildwood. East of the town the old coast: Home Glade, Whisper Woods (with the north gate into the Paperwood, `docs/worlds/atlas.md`), Night Market (cols 108–131: the Night Market Shop west at 111–117 and Arcade II east at 122–128, door `Û` at 125,5, with the market stalls flanking the south path), Hollow Graves and Mirror Lake |
| `themes/zelda/world/town.ts` | The arcade, 17×11 (fifteen cabinets: ten games and five that leave the site, Adventure for `adventure.phareim.no`, Eventyrland's open instance, Pizza Rescue for `fighter.phareim.no`, Solo Rescue for `nova.phareim.no`, Vector Horizon for `space.phareim.no` and Etene for `game.phareim.no`; the board, HANGAR door, prize counter and vendor, the robot, the HIGH SCORES sign, a chest), the Night Market Arcade (`nightarcade`, "ARCADE II", 17×11, `ambient: 'dim'`: eleven cabinets for Petter's other live games — Neon West, Ultra Møtråid, Commodore 64, Drive, Ringfall 2089 on the island and Silk Slap!, Legacy, Carmens Eventyr, Ganymede, La Portee and Blue along the back wall — plus Keeper Miko behind the corner counter), the VIP hall, 17×11 (Mini World, Lag Din Figur, Eventyrland and Supermusene, a bar with its bartender, a mirror ball, a sign), Petter's house, 15×10 (LinkedIn, GitHub and Bluesky terminals, the red NEW GAME machine, the login console, no email on purpose, Petter at his desk), and the Library, 17×11 (`ambient: 'library'`, bookshelves, sofas, rugs, and four stations: `primer`, `draw`, `carmen` and `dyrewow`; 8-bit die-cut standee drawing in `render/library.ts` and `render/sketchbook.ts`; its windows in `render/paper/zones/rooms.ts`) |
| `themes/zelda/engine/map.ts` | `setSession`: the shell's word on the login; the rope tiles follow it |
| `themes/zelda/world/index.ts` | `WORLD` (the one world), `worldExits()`, `worldStartingAt()` |
| `themes/zelda/Zelda.vue` | The shell: loop, input, touch deck, audio, saves, pause menu, exits, the way back, the account panel |
| `themes/zelda/AccountConsole.vue` | The login console's panel: session check, LOG IN / CREATE ACCOUNT / LOG OUT, its own keys |
| `themes/zelda/account.ts` | auth.phareim.no: `AUTH_BASE`, `fetchSession`, `signOut`, `authPageUrl`; `fetch` passed in |
| `themes/zelda/NewsStand.vue` | The newsstand's panel: the front page and one piece at a time, its own keys; its own chunk, loaded when the stand is first used: the world and its buttons go on until it is here, and a line says so when it never comes (`openPanel` in `Zelda.vue`, for every panel) |
| `themes/zelda/newsPress.ts` | What the paper is made of: blackletter masthead, newsprint, cut and torn edges, tape, awning, the counter with its pile, the halftone. Only the panel's chunk imports it |
| `themes/zelda/news.ts` | sleeper.phareim.md: `fetchIndex`, `fetchArticle`, `cleanHtml` (the allowlist the feed's HTML goes through); `fetch` passed in. Only the panel's chunk imports it |
| `themes/zelda/newsLinks.ts` | `NEWS_BASE` and `WRITING_URL`, apart, so the page's hidden index gets the addresses without the fetch code |
| `homepage.html`, `themes/portal/homepageParser.ts`, `themes/portal/HomePage.vue` | The front page's text, its reader, and the words over the world |
| `themes/zelda/world/stairs.ts`, `themes/zelda/render/paper/zones/house.ts` | The terrace, the signs and the stairs: their measures, and what is built there |
| `themes/portal/Landing.vue` | The page: the shell, the front page and the address, the first-move hint, the two ending panels, the hidden link index |

**Controls.** (The first keys; Neon Shrine's menu has a KEYS page that changes
them, `docs/games/neon-shrine.md`.) Arrows or WASD walk; Space, J, Z or Enter is A (talk, read,
use; with the blade, swing). K/X/Shift is B and Q swaps once there is an
item; Tab swaps only then too, otherwise it reaches the page's link index.
P or an Escape tap pauses. Touch: drag anywhere on the left 60 % for a
floating stick (on the front page anywhere at all). The world fills the whole screen and the buttons float
half see-through over it, bottom right: round, with pictures for letters:
A (a sword), with B (the item) and swap once there is an item; the top-right corner holds the chart on a folded Craft-Paper Cassette J-Card with the Analog Cassette Reel / A-B Stamp on its right edge (a tap on the chart opens the menu, a tap on the Cassette button flips between `SIDE A □` Paper and `SIDE B ◇` Neon-CRT; indoors a craft-paper doorway stub opens the menu; M opens the map, P pauses; V flips Side A ↔ Side B too, the pause MAP page has a flip button, and the Plaza View-Master kiosk east of the fountain flips it on A: `docs/games/neon-shrine.md`, "Unified Paper Theatre Engine & Analog Cassette Polarity"). Any tap moves a dialog
on; a thumb that lands on the stick's side for that and stays down is the
stick once the lines close. After lines close A rests for a third of a
second before it talks again, and every press in that time starts the rest
over, so a tap too many never starts the talk again (2026-10-06). The page locks theme navigation while it is shown, so arrows and swipes
walk the hero.

**Before the blade.** A visitor starts with nothing: no HUD, no swing, B
silent, the clock still. The town has no enemies or hazards. Nothing is
saved and no Hall of Fame player is created until the hero has the blade.

**Leaving and coming back.** A cabinet, the board, the DJ
booths and the terminals show their lines when you
face them and press A. The last line is a question (INSERT COIN?, OPEN
IT?, TUNE IN? …) with YES and NO under it, YES picked: A answers, any
arrow moves the cursor, a tap on the left half of the screen is YES and on
the right half NO. YES fades out and leaves; NO closes the lines and the
hero stays at the machine. B, Backspace or an Escape tap back out on any
line (2026-09-26; before that every press led into the game). The HANGAR
door leaves as you step on it.
On the engine's `exit` event the shell saves (with the blade), writes
sessionStorage `portal.return` = `{ map, entry: <exit id> }`, then calls
`useTheme().launch(theme)` or `location.assign(url)`. On mount it starts at
`portal.return` if the world has that spot, else on the plaza start (out
in the middle of the plaza, facing the name), with the local save's items,
hearts, flags and play time. The profile's copy is pulled in the
background and replaces the run only if nothing has been saved this
session. Back from a URL through the browser's page cache, `pageshow`
restarts at the exit; a theme exit that has not navigated after 2.5 s
comes back too. TO TOWN, NEW GAME and a new quest clear `portal.return`.

**West of the square.** The VIP hall and the arcade share the slate roofs and painted
boards of the terrace houses. The gold sign, curtains and chandeliers mark VIP.
The pink marquee and six lit screens mark the arcade. Its facade spans columns
4–12, rows 13–17, with the door at 8,17 and the return on the pavement at 8,18.
Rows 9–12 are clear between the rope and the arcade. The door destinations
identify both halls for `render/paper/townFront.ts`, the awnings in `terrain.ts`
and the arcade's rooftop figure in `zones/coast.ts`.

**The arcade's layout** (2026-10-13). Four cabinets stand on the island
between the two pillars (5,4 and 10,4), straight ahead of the door: Pizza
Rescue (6,4) and its sequel Solo Rescue (7,4) side by side left of the
middle, Adventure (8,4, the door's own column) and Night of the Dead Battery
(9,4) to its right. They
are the long games, and Petter wanted them where a visitor looks first. The
other nine line the back wall, five left of the board and four right of it: Invasive (Invaders Mk II, 2026-11-11, where the torch hung), Another Shore,
Space Voyagers (the Galaga cabinet: Space Voyagers II, `voyagers2`, since 2026-10-16; Space Voyagers I is parked), Space Paddle — The Odyssey (`breakout`), G-Type on the left; Space Invaders, Star Fox, Drive to the Mountains (`outrun`) and
Russian Block Game on the right, with the HANGAR door above the gap between the last two
pairs. Every cabinet has a stool in front of it. The robot's welcome names
the four in the middle. Since 2026-10-28 a thirteenth, Vector Horizon, stands
just inside the door on the left (4,8), under test; it is the one cabinet
nearer the door than the island, and off the door's column, so the island is
still what a visitor walks straight at.

**Pizza Rescue's cabinet** (2026-10-05; renamed and moved 2026-10-06). Like
Adventure's beside it, this cabinet is not a theme: Nova & Rex: The Pizza
Rescue (Slop Fighter until 2026-10-06) is a side-scrolling fighter on its own
site, so the cabinet is an exit with
`to: { url: 'https://fighter.phareim.no/?look=wasteland&from=phareim' }`, the
same kind of exit as Eventyrland's cabinet and the beach's booths. `look`
opens the game's pixel look, Wasteland '89. `from=phareim` tells the game
where the visit came from: its title and its pause panel then show a third
button, ARCADE, that loads `https://phareim.no/`, and `portal.return` stands
the hero in front of the cabinet again. The cabinet's pitch says so (PAUSE
THERE AND PICK ARCADE). Installed as a web app, this cabinet, Adventure's and
Eventyrland's do not load the address: the game is shown in a frame on this
page, `/?frame=<id>`, so the phone's browser bar never comes up
(`docs/games/frame.md`, 2026-10-12). It stands at the left end of the island (tile 6,4 of
`arcade`, exit id and art `pizzarescue`, label PIZZA RESCUE, used from 6,5).
It is the hall's only rust-orange machine: N and R in white either side of a
slice of pizza on the marquee, and Nova and a Dead Paddy trading a punch and
a kick under a striped sun on the screen (`CABS.pizzarescue` and `drawScreen`
in `render/exits.ts`). The robot counts the hall's cabinets (fifteen since 2026-11-27), and the hidden link
index lists it under Writing and projects, as it does every exit with a URL.

**Solo Rescue's cabinet** (2026-10-13). Nova's Solo Rescue, the sequel, is on
a site of its own as well (`~/github/nova`), and its cabinet stands at Pizza
Rescue's right hand (tile 7,4, exit id and art `nova`, label SOLO RESCUE,
used from 7,5): the same kind of exit, `to: { url:
'https://nova.phareim.no/?from=phareim' }`. The game has one look, so the
address names none. `from=phareim` works there as in Pizza Rescue: ARCADE on
the title and the pause panel, and in the installed app the game is framed on
`/?frame=nova`. The machine is midnight blue with red trim, the colours of
Neo York and of her jacket, so it is told apart from the orange one beside
it: Nova's blonde mane and red headband on the marquee beside the tower with
the Ball, and on the screen Nova, twice the size she is next door, between
two gangsters: a punch, a kick, then the SOLO (`CABS.nova` and `drawScreen`).

**Vector Horizon's cabinet** (2026-10-28). Vector Horizon is Nova & Max in a
DuranDuran Class fighter, a twin-stick space shooter in vector neon, on its
own site, and it went live that day as a demo. Petter wanted a machine that
plainly shows it is still being tested, so it stands by the door, not on the
island: tile 4,8 of `arcade`, exit id and art `horizon` (not `space`, which is
a parked theme id), label VECTOR HORIZON, used from the stool at 4,9. The
same kind of exit as Solo Rescue's, `to: { url:
'https://space.phareim.no/?from=phareim' }`: the game shows ARCADE back to
`https://phareim.no/`, and in the installed app it is framed on
`/?frame=horizon`. A navy-black machine with hot magenta trim and a cyan
glow, a wireframe fighter over a magenta horizon and its grid on the marquee,
and on the screen the fighter sliding under streaming stars, firing magenta
bolts at a gold diamond (`CABS.horizon` and `drawScreen`). Over it,
`testingCanvas()` draws the testing: a cream card taped to the top with TEST
in red marker, yellow-and-black hazard tape across the front under the
control panel, and a traffic cone in front of its left foot; the label plate sits
above the card. The pitch says STILL BEING TESTED: EXPECT BUGS, and the
robot points it out (THE TAPED-OFF ONE BY THE DOOR). When the game is done,
the dressing comes off by dropping the `e.art === 'horizon'` line in
`queueExits` (and the card's lift in `drawExitLabels`).

**Etene's cabinet** (2026-11-27). Etene is a top-down shoot-'em-up drawn like
a Mœbius album, on its own site (`~/github/game`) behind auth.phareim.no's
sign-in. Petter wanted an artsy machine for it, so it is the hall's one cabinet
that is drawn instead of lit: cream paper, a sepia-ink outline in place of the
night's near-black, the shaded side and lower body hatched, coral trim, gold
slots, and the glow a low warm gold (`CABS.etene` and `eteneInk` in
`render/exits.ts`). The marquee is the Sirocco, her cream delta wing with
coral tips, under a pale moon over the dunes; the screen is a page of the
album, dune ridges sliding down on twos (12 fps, as the game's lines boil)
under the Sirocco and her hatched shadow. It stands right of the door,
Vector Horizon's mirror (tile 12,8 of `arcade`, exit id and art `etene`,
label ETENE, used from the stool at 12,9), in front of the prize counter,
whose vendor is still talked to from either side. The exit is `to: { url:
'https://game.phareim.no/?from=phareim' }`; the game keeps `from` through the
sign-in and shows "Back to the arcade" on its sign-in card, title page and
pause veil, and in the installed app it is framed on `/?frame=etene`. The
pitch says it is for signed-in readers, and the robot points it out (THE PALE
ONE ON THE OTHER SIDE IS ETENE).

**Night Market Arcade — ARCADE II** (2026-12-26). A second arcade hall on the
east side of Night Market (`overworld` cols 82–88, rows 2–5, exact mirror of
the Night Market Shop across the plaza, `ARCADE II` in cyan on the roof,
animated neon joystick sign on the ridge in `render/paper/zones/coast.ts`,
door `Û` at 125,5 back out to `entries.nightarcade` at 85.5,6.5; the two market
stalls sit at row 15 flanking the south road, and sign `N` at 81,6 announces
the reopening). Inside (`NIGHT_ARCADE`, map id `nightarcade`, registered in
`world/core.ts`, 17×11, `ambient: 'dim'`, dressed in `render/paper/zones/rooms.ts`
with a cyan `ARCADE II` wall neon flanked by Night Market paper lanterns):
eleven custom-drawn animated cabinets (`CABS.*` and `drawScreen` in
`render/exits.ts`) housing the other live games Petter built on their own
addresses, each carrying `?from=phareim`, framed inside the installed app on
`/?frame=<id>` (`docs/games/frame.md`), with a bar stool in front and
`portal.return` back to its stool, tended by Keeper Miko (`id: 'miko'`,
`look: 'vendor'`) behind the corner counter:

- *Center island (five headliners, Commodore 64 in the door's column):*
  Neon West (`vestland`, `https://vestland.phareim.no/?from=phareim`), Ultra
  Møtråid (`metroid`, `https://metroid.phareim.no/?from=phareim`), Commodore 64
  (`c64`, `https://c64.phareim.no/?from=phareim`), DRIVE (`drive`,
  `https://drive.phareim.no/?from=phareim`) and Ringfall 2089 (`war`,
  `https://war.phareim.no/?from=phareim`).
- *Back wall (six deep cuts, flanking the arcade directory marquee):*
  Silk Slap! (`fantasy`, `https://fantasy.phareim.no/?from=phareim`), LEGACY
  (`legacy`, `https://legacy.phareim.no/?from=phareim`), Carmens Eventyr
  (`carmen3d`, `https://carmen.phareim.no/?from=phareim`), Ganymede (`ganymede`,
  `https://ganymede.phareim.no/?from=phareim`), La Portee (`terraform`,
  `https://terraform.phareim.no/?from=phareim`, drawn in sepia ink on parchment
  like Etene) and BLUE (`blue`, `https://blue.phareim.no/?from=phareim`).

**VIP hall** (2026-09-29). Ulrikke's games, Mini World and Lag Din Figur
(moved out of the arcade) and Eventyrland (a cabinet that leaves for
`eventyrland.phareim.no`), have a room of their own, a building north of the
arcade (overworld cols 2–10, rows 3–7, VIP in gold on the roof, door `ß` at
6,7; the room is `VIP` in `town.ts`, 17×11, back out to entry `vip`). Its
door requires an authenticated Reader user with `family === true`. The server assigns membership. A save or cabinet return cannot grant it.

- *Family:* the velvet rope in front of the door (tile `¤`, row 8, cols
  5–7) is gone, and the guard beside it (NPC `vipguard`, look `guard`, 8,8)
  only says the rope is down for you.
- *Everyone else* (or the auth server unreachable): the rope is solid, the
  door cannot be reached, and the guard asks for a family account. When his lines
  close, the login console's panel opens over the world (`TalkBranch.panel`,
  the engine's `panel` event). LOG IN saves the spot as `{ overworld,
  vipguard }` (a registered entry in front of him), so the auth page's
  redirect brings the hero back to the guard.

Inside (17×11): the four cabinets along the back wall with stools, the sign,
and a bar in the right-hand corner: a shelf of bottles (tile `q`), a counter
(`n`) with the bartender behind it (NPC `bartender`, look `barmaid`; she is
talked to across the counter like the arcade's vendor; a different line
once the King is beaten) and stools in front. It is a dim club, not
daylight: `MapDef.ambient` sets the light map's base colour, and
`MapDef.props` add a mirror ball (`discoball`, four coloured spots circling
the dance floor rug) and neon glows (`glow`, radius in `w`); the neon
signs VIP LOUNGE and BAR stand on the back wall (`render/paper/zones/rooms.ts`). Eventyrland's cabinet has its own
marquee and screen (`CABS.eventyrland` and `drawScreen` in `render/exits.ts`).

**Supermusene's cabinet** (2026-10-21). The fourth on the VIP hall's back wall
(tile 8,1, exit id and art `maileg`, label SUPERMUSENE, used from 8,2; the sign
moved one step right to 10,1): a link out to `https://maileg.phareim.no/?from=phareim`,
Ulrikke's paper-and-matchbox mouse adventure (`~/github/maileg`). A rose machine
the colour of Tilda's gingham, the two mice on a cream marquee (Tilda with a rose
cape, Teo in blue), and on the screen a little mouse in a cape walking over sage
grass while flowers pop up behind her (`CABS.maileg` and `drawScreen`). Installed
as an app it opens in the frame like the other links out (`docs/games/frame.md`).

The engine holds the answer in `GameState.session` (not a flag, so never in
a save); the shell sets it (`setSession` in `engine/map.ts`, `applySession`
in `Zelda.vue`) from `fetchSession()` on mount and on a `pageshow` from the
page cache, and from `AccountConsole.vue`'s `session` event (its own check
on open, and LOG OUT). `setSession` opens or closes the rope on the map the
hero is on, unless the hero stands on a rope tile (it stays open until the
map loads again); every other map reads `session` in `loadMap`. Until the
first answer arrives the rope is up. `Cond` has `{ session: boolean }` for
NPC talk and hide. The room controls access in town. Individual games retain their own sign-in policies for direct links.

**Pause menu.** Two pages, ITEMS (P) and MAP (M; `docs/games/neon-shrine.md`, "The map"). RESUME · SOUND ON/OFF (O; the game's sound, the same flag as the arcade ♪ toggle, 2026-09-30) · TO TOWN (T): saves and puts the hero on the plaza
start, hearts full. Holding Escape for 3 s does the same (pill: HOLD ESC
FOR TOWN). A hidden tab saves, and pauses once the hero has the blade.

**NEW GAME machine** (moved out of the pause menu 2026-09-26, so wiping the
quest is a place you go to, not a menu line). A red cabinet on the back
wall of Petter's house, right of the terminals: an exit with
`to: { reset: true }` that leaves nothing. Before the blade it says there
is nothing to wipe. After, its lines warn what goes; closing them makes the
engine emit `startOver` (mode stays `play`), and the shell stops the world
and asks START OVER? Keyboard: Y yes, N/Backspace/Esc/P no (Enter and
Space are A, so mashing through the lines never answers); touch: YES / NO
buttons, and YES is ignored for the first 600 ms. No puts the hero back at
the machine. Yes drops the save here and on the profile (best time kept)
and starts a fresh quest on the plaza. Petter mentions the machine when
you talk to him.

**Signed in: the save follows the account** (2026-09-29). Nobody has to sign in to walk the town, but when the session
check finds an account (`Zelda.vue` `checkSession`, or the console just signed one in), `usePortalAccountLink`
(`composables/useAccount.ts`) posts `/api/account/link` and the browser adopts the account's player profile, then
`syncProfile` brings the profile's save in (newest `savedAt` wins, as before). One account, one profile on every
device: Neon Shrine's save and best time, the bits wallet, the hero's colours and the Hall of Fame scores. A profile
that belongs to an account answers `/api/save` only to its owner (401/403 otherwise); anonymous play is unchanged.
A different account than the last one signing in on the browser clears the local copies (`zeldaSave`, `zeldaBest`, `zeldaSunset`,
`zeldaClearedAt`, the wallet, the profile) and reloads. Signing out in the console keeps the local copy and does not
reload, so writes fail (403) until someone signs in again. Outside Norway `/api/account/*` answers 403, so the link
is skipped and the town plays anonymously. Tests: `tests/miniworld-account.test.mjs` ("Neon Shrine's slot").

**Check In.** The gold CHECK IN stall on the lawn east of the fountain at (31,13) opens the account panel. CREATE ACCOUNT opens public game sign-up on auth.phareim.no. Existing Reader users can choose email login there. See `docs/game-access.md`. The return entry is `overworld/checkin`.

**Login console.** Sleeper, Petter's server, stands against the east wall
of his house by the aquarium (tile 13,3 of `home`; exit id `login`, look
`console`, target `{ panel: 'account' }`): a violet tower with a glowing
login prompt, a blinking cursor and status lights, drawn in
`render/exits.ts`. Facing it and pressing A makes the engine emit `panel`
(no lines, no fade); the shell opens `AccountConsole.vue` over the world,
which stands still but keeps glowing, with the touch deck and the Escape
pill out of the way. Petter mentions it when you talk to him.

The panel is Neon Shrine's dialog box in the pixel font (CHECK IN).
On open it checks `/api/game/session` for players with the game cookie hint, falling back to `GET https://auth.phareim.no/api/session` for Reader
(`credentials: 'include'`, 6 s timeout) and shows one of:

- signed out: save sync explanation, then CREATE ACCOUNT, LOG IN, CLOSE and the
  player name and password hint;
- signed in: LOGGED IN AS the name (or the email's first part) and the
  email or the available game links, then LOG OUT (`POST /api/sign-out` with the cookie, then the
  signed-out view) and CLOSE;
- unreachable, refused or a body that is not the contract (local dev: the
  server's CORS only reflects phareim.no and *.phareim.no): NO CARRIER, and
  still LOG IN and CREATE ACCOUNT.

LOG IN and CREATE ACCOUNT save (with the blade), write `portal.return` =
`{ map: 'home', entry: 'login' }`, close the panel and load
`https://auth.phareim.no/?theme=neon&game=1&redirect=<origin>/` (plus
`&mode=signup`), so the auth page's redirect brings the hero back standing
at the console. A modified click (new tab) is left to the browser. The auth
address lives only in `account.ts` (`AUTH_BASE`).

Keys belong to the panel while it is open, caught on `window` in the
capture phase: arrows / WASD / Tab choose, Enter / Space / J / Z press,
Escape / Backspace / K / X close (the hero stays in the house). Presses in
the first 350 ms are ignored, so the A that opened it does not also press
LOG IN. Touch: tap a button; a tap beside the box closes it. The box is at
most 360 px wide, centred above the bottom band.

**The Library** (2026-12-06). A building on the north side of the square, east
of Petter's house (overworld cols 24–30, rows 3–7, a wooden Library sign over
door `Ł` at 27,7; the room is `LIBRARY` in `town.ts`, 17×11, back out
to entry `library`). Inside: warm reading-lamp lighting (`ambient: 'library'`
plus amber/gold/cyan glows), four double bookshelves along the back wall with
an unobstructed `LIBRARY` neon sign between them, framed prints, two velvet
sofas over patterned rugs, potted plants, and four exits (framed inside the
installed app on `/?frame=primer`, `/?frame=draw`, `/?frame=carmen` and `/?frame=dyrewow`,
`docs/games/frame.md`; returning restores the hero in front of each via
`portal.return`):

- *A Young Lady's Primer* (left, tile 2,4, id `primer`, look `lectern`): an oak
  and brass reading lectern with an open gilded linen folio and rising golden
  motes (`https://a-young-ladys-primer.phareim.no/?from=phareim`).
- *Tegneboka*, THE MAGIC SKETCHBOOK (between the lectern and the globe, tile 5,4
  with a blocked tile each side for its paints, id `draw`, look `easel`,
  2026-12-22): a painter's easel with a big spiral-bound sketchbook under a
  lamp with a pull cord. A brush nobody holds draws three pictures with a
  glowing line, colour floods in, and each one wakes: a fish swims off the
  paper, the cord is pulled and it is night over a small house, a flower grows
  out over the top of the book; between them the page turns (30 s round).
  Reduced motion holds the flower still (`https://draw.phareim.no/?from=phareim`).
- *Carmen's Atlas* (centre, tile 8,4 on a patterned rug, id `carmen`, look
  `globe`): a large magical spinning Earth globe (rotating continent map,
  drifting clouds on and around the sphere, brass meridian ring, twinkling
  sparkles, and a cratered Moon orbiting behind and in front of the planet)
  opening straight into the atlas (`https://a-young-ladys-primer.phareim.no/?from=phareim#carmen`).
- *Dyrewow* (right, 3×2 wooden library table cols 12–14 rows 3–4, exit id
  `dyrewow` at 13,4, look `booktable`): a large open illustrated book on the
  tabletop with four tiny animated animals (elephant, horse, giraffe, hamster)
  walking around it (`https://dyrewow.phareim.no/?from=phareim`).

The 8-bit drawings and animations live in `themes/zelda/render/library.ts`,
the sketchbook's in `render/sketchbook.ts` (staged as die-cut paper standees; the room's windows are in
`render/paper/zones/rooms.ts`;
the retired isometric `render/iso/libraryProps.ts` is archived on
`origin/parked/classic-and-iso-views`).

**The Koding Kata stand**. On the coast road just left of Sleeper News
(exit id `kata` at tile 10,25 of `overworld`, mark `ķ`, used from 10,26),
a stall leads to `https://kata.phareim.no/?from=phareim`:
Kodekata, small JavaScript and Java tasks with pixel monsters, in Norwegian. It has the
NEW LOOK stall's look with `art: 'kata'`, which `queueKata` in
`render/exits.ts` draws as its own: a KODING KATA board in lime over a lime
and white awning, Linus (white glasses) and Ada (ginger pigtails, pink
frames) at a desk with a beige computer between them, typing in turns; the
code on its screen types out, goes lime and both hop, and it starts over. The
suspiciously old computers stand on the Z tiles either side: a PC on its side
with an amber monitor that shows a prompt with its cable hanging loose, and a
breadbin computer with a tape deck and a joystick. The lines (Ada, Linus, a
look at the computers) end on PULL UP A CHAIR?. `from=phareim` makes kata show
⌂ Til byen in its header, back to `https://phareim.no/`, where
`portal.return` stands the hero at the desk again (kata's `src/app/town.ts`).
It is not framed in the installed app, like the beach's booths. The signpost
on the square says ↓ KODING KATA, SLEEPER NEWS AND NEW LOOK. Look lab:
`shot.mjs <outDir> r-kata` (with `FRAMES=270` for the board lit and the code
green: at the default 40 frames the board is in its rare flicker).

**The newsstand** (2026-10-13). The stand on the coast road (tile 15,25 of
`overworld`, exit id `kiosk`, look `kiosk`, label SLEEPER NEWS) no longer
leaves for phareim.md. The neon on its roof is `SLEEPER_` in rose, the
feed's wordmark, over the stand's own NEWS board (the roof is three tiles,
48 px, and the wordmark 47; PHAREIM.MD in gold stood there before and hung
over both edges), and the signpost on the coast road points to SLEEPER NEWS;
both rendered in the look lab (`shot.mjs <outDir> r-kiosk,r-kioskat`). Its target is `{ panel:
'news' }`: A opens `NewsStand.vue` over the still world, and Sleeper's feed
(sleeper.phareim.md, the pieces the AI agents on Petter's server write) is
read there.

- *The front page* (the rack): every piece, newest first; the newest is the
  lead in a ruled box, with its own first picture as a halftone in three
  tones, the rest stand in columns over a fold (one column on a phone). The
  chosen one is a clipping: lifted off the page, a clip on it; the arrows go
  to the nearest story that way. A byline shared by all stands on the lead
  only. PETTER'S OWN: PHAREIM.MD (a new tab)
  is the advertisement after the last piece. CLOSE is under the page where
  there is a keyboard. The lead piece is fetched along with the page, for its
  picture, so it opens at once.
- *A piece:* an inside page: date and byline, the headline, the summary, the
  body with its pictures, quotes, code, tables and lists, and the footnotes as
  NOTES at the end. Where the article runs a live cell (the radio piece) there
  is a coupon with a link to the article. Under it ◀ BACK and WEB EDITION ▶
  (WEB ▶ on a phone, at the end of the piece on a phone on its side; a new
  tab). `makeUp` in `NewsStand.vue` sets what CSS cannot: a drop cap only
  where the first paragraph starts with a letter and is long enough, listings
  line by line so that a long line goes on under itself with a mark (a
  drawing in letters keeps its lines and slides sideways), and a table too
  wide for the sheet as a list with the column's name before each cell. It
  sets text and classes only, on what `cleanHtml` wrote. A cassette winds from one reel to the other, with a counter
  from 000 to 100, for how far down the reader is: whole, beside the sheet,
  from 1080×560; as its window among the buttons below that. The place in
  each piece and the piece read last are remembered until the page is
  reloaded.
- *No answer* (the site down, a body that is not the contract): NO CARRIER,
  TRY AGAIN, SLEEPER.PHAREIM.MD ▶, and CLOSE beside a keyboard. Fetching,
  printing and no carrier are slips of punched printer paper on the pile.

The look: a newspaper picked off the stand. The awning and the NEWS board
are the kiosk's own (from 1140 px wide it has its posts too), the buttons lie
on the counter's front edge, and the sheet lies on its counter on top of a pile
of other papers, drawn askew in whole pixels (nothing with type on it is
turned; a phone has room for one paper's corner). The sheet itself scrolls, out from under the awning; the stand's
light falls on the boards and the cut edges, not on what is read. The kiosk in the world (`kioskCanvas` in
`render/exits.ts`) has the same papers in its window and on its counter.
*Side A* is newsprint with a cream cut edge and an ink line inside, black ink
and one spot colour, the awning's pink, a pixel out of register. *Side B* is
the carbon copy: violet wax on cream stock, with a shine to it and rubbed at
a corner, light type, cyan as the spot colour and the page the other way round (the
columns, the cassette and the lights change places). The panel reads its side
from `px16` on its root, which `Zelda.vue` sets from the cassette's side.
Everything is CSS and small PNG data addresses drawn with `newsPress.ts`, two
CSS px to the pixel; each canvas is freed at once, so none is left while the
panel is open.

Readability against style: masthead, headlines, datelines, section titles,
buttons and hints are pixel letters; the text itself is Space Grotesk, mixed
case, 16 px with 26 px lines on a phone and 18/29 on a desktop, about sixty
characters to the line, 7:1 or better on both sides (body text over 10:1). The
pixel fonts have no lower case and no «», and several thousand words in
capitals is not reading. Pictures in a piece keep their colours, since they
carry information, in a light screen of dots; a pointer on one, or a tap,
shows it clean. Those marked `pixel` are scaled without smoothing.

Data: `news.ts` fetches `https://sleeper.phareim.md/reader/index.json` when
the panel opens and `/reader/<slug>.json` when a piece is opened (8 s
timeout, no cookie; built by `~/github/phareim.md/build.js`, which also sets
the cross-origin header). The rack is kept for ten minutes and a piece for
the visit. The feed's HTML is another site's, so `cleanHtml` writes it out
again from an allowlist: the tags an article uses, `href` to http(s) in a
new tab, `src` over https, `class` with `n-` in front, nothing else; scripts,
styles and frames go with their contents. A new kind of markup in an
article shows only once its tag is on that list and `NewsStand.vue` styles
it.

Keys belong to the panel, as in the login console. On the rack: arrows /
WASD choose, Enter / Space / J / Z open, Escape / Backspace / K / X close.
In a piece: up and down scroll three lines, Space / Enter / J / Z / Page
Down turn a page (Shift+Space and Page Up back), Home and End jump, left and
right change piece, Escape / Backspace / K / X go back to the rack. Tab
walks the buttons and the links and goes round inside the box. Touch scrolls the text
itself; × or a tap beside the box closes. The box is at most 1040 × 960 px
and never taller than the screen above the bottom band.

Redundant when Sleeper's feed is gone or the stand should lead somewhere
else: give the exit a `url` again, delete `NewsStand.vue`, `newsPress.ts`, `news.ts`, `newsLinks.ts` and
`tests/portal-news.test.mjs`, and take `news` out of `PanelId` and
`validate.ts`.

**Page.** The canvas fills the locked viewport in the unified 3D Paper Theatre × Neon-CRT × Analog Cassette engine (`docs/games/neon-shrine.md`, "Unified Paper Theatre Engine & Analog Cassette Polarity"; `SIDE A □` Paper ↔ `SIDE B ◇` Neon-CRT flips on V, the corner Cassette Reel, or the Plaza View-Master kiosk; the retired `classic` and `iso` views are archived on `origin/parked/classic-and-iso-views`). The craft-paper J-Card hint ("ARROWS TO WALK ·
SPACE TO TALK" / "DRAG TO WALK · TAP TO TALK") fades in (on touch at the top, under the corner, or between the hearts and the corner on a phone on its side; it waits while a room's name banner hangs there) and goes at the first
step; it is skipped once `portal.return` exists. Winning shows the ending's
pictures (`docs/worlds/README.md`), and over the last of them the ending
panel (THE SUN SETS AT LAST, play time, NEW BEST!); Enter or a tap after
1.2 s closes it and play goes on where the prism was taken, the run kept
(the NEW GAME machine in Petter's house is the way to a fresh quest). A visually hidden `nav` holds the
h1 name, the blurbs from `themes/content.ts`, a link to every live game,
sleeper.phareim.md and phareim.md (named in the page, since the stand is no
link), the other links out and the three profiles. It shows as a panel
while one of its links has keyboard focus.

**The loop.** `frame()` runs on every animation frame, but most frames do
nothing. Paused, the world is drawn with `dt` 0, so the output is the previous
frame again: it is drawn once on the frame that changed the picture and then
left alone. The ending and an open panel keep a soft glow going, which a
redraw at a fifth of the rate cannot show. A hidden tab draws nothing. The
rAF stays scheduled throughout, so no state has to remember to restart it —
input and unpausing are handled by listeners, not the loop (2026-09-30).

**Checks** (2026-09-24; NEW GAME machine 2026-09-26). `npm run test:portal` (in CI): the world
validates; it starts on the plaza facing the name, and the town and its
rooms have no enemies; the arcade's cabinets are exactly its nine games, Adventure, Pizza Rescue, Solo Rescue and Vector Horizon (the VIP hall's are Mini World, Lag Din Figur, Eventyrland and Supermusene),
each ending on INSERT COIN? PRESS {A}.; PIZZA RESCUE leaves for `https://fighter.phareim.no/?look=wasteland&from=phareim`,
is no id in the theme registry, has its own marquee and screen, and blocks nothing in the hall (every exit, the counter, the robot, the signs and the chest are still walked up to; 2026-10-05); SOLO RESCUE leaves for `https://nova.phareim.no/?from=phareim` with a marquee and a screen of its own; Pizza Rescue, Solo Rescue, Adventure and Night of the Dead Battery stand side by side on the island in that order, Adventure in the door's column, a stool in front of each and all four nearer the door than any other cabinet but Vector Horizon's (2026-10-13); VECTOR HORIZON leaves for `https://space.phareim.no/?from=phareim`, has a marquee, a screen and the testing dressing of its own, says it is being tested, and stands by the door with a stool in front, off the door's column (2026-10-28); the NEW GAME machine
says there is nothing to wipe before the blade, and after it asks once and
never leaves the game; the beach lies only east of the pier and has two DJ booths
on the sand between the road and the sea, blocked behind and beside, open
in front, Jam on the left to jam.phareim.no and the records on the right to
radio.phareim.no (`?from=phareim`), a bonfire, a smoker, a guitar and a sleeper among at least
six who stay put, and the sand plays the `beach` track while the road plays
the town's (2026-09-26); every
exit goes where it should and
nothing carries an email address; at the start the name and at least two
buildings are in view at phone and desktop view sizes; a path-finding
walker reaches and uses every exit (but the NEW GAME machine) from the start without a scratch;
coming back stands the hero in front of the exit used (and the old `plaza`
map id is refused); the login console sits on a machine tile in Petter's
house, is walked to from the plaza with or without the blade, and A emits
one `panel` event and never leaves (`tests/portal-world.test.mjs`);
`tests/portal-account.test.mjs` runs `account.ts` against a fake fetch (in,
out, refused, 500, bad bodies, a hang past the timeout, sign-out), checks
the auth page links and that the address lives in one place, and reads the
shell's source for the event → panel wiring; the coast road leads to the Keeper's hut and the Keeper
tells the story on the way. Checked headless in the dev server the same
day at 1280×800 and 390×844 (3×, touch): the start, the road and the
Keeper's story, the blade, the HUD and the floating buttons, pause → TO TOWN,
back in front of the Galaga cabinet after a reload, the cabinet into
Galaga and the back button to the cabinet; no page errors. The NEW GAME
machine headless at 1280×800 on 2026-09-26: A mashed through its lines
leaves the question open, N plays on with the save kept, Y clears the save
and `portal.return` and starts on the plaza. Not checked: the touch YES/NO
buttons, a real phone, iOS audio wake-up.

The newsstand (2026-10-13): `tests/portal-world.test.mjs` checks that A at
the stand emits one `panel` event for `news`, with or without the blade, and
never leaves; `tests/portal-news.test.mjs` runs `news.ts` against a fake
fetch (the rack, a piece, entries that are not the contract, the site
refusing, failing, lying or hanging, slugs that are no slugs), feeds
`cleanHtml` the articles' own markup and what must not get through (scripts,
handlers, `javascript:` addresses, pictures over http, this site's class
names), and reads the shell's source for the event → panel wiring and the
async import. Headless in the dev server against a copy of the feed, plus a
made-up piece with every kind of markup the cleaner lets through
(`scripts/zelda-lab/news-shot.mjs` takes the plain pictures against the live
feed), at 1280×800, 390×844, 375×667 and 844×390, both sides, and once at
1024×768, 1920×1080 and 667×375: the front page, pieces from top to notes, fetching,
printing, no carrier, a piece that fails and an empty rack; the keys (three
lines, a page and back, Home, End, left and right, Tab, Enter on a link), the
place in a piece kept, Escape, × and a tap beside the box closing with the
hero still at the stand; no page errors, nothing wider than the box, every
button 44 px or more. A finger dragged up through the front page and through
a piece (touch events, where the world's stick starts) scrolls them;
`.portal-page` above the panel has `touch-action: none`, which does not reach
into a scroll container. Contrast was measured from the pictures, letters
taken out: 7.5:1 or better on both sides, body text 10:1, quotes and listings 8.8:1. The built site has the reader as its
own chunk (40 kB, 16 kB gzip, and 31 kB of CSS, 7 kB gzip) and only the two
addresses in the entry. Not checked: a real phone, Safari.

The login console headless in the dev server on 2026-09-26 at 375×667
(2×, touch) and 1280×800, with auth.phareim.no faked over CDP
(`scripts/zelda-lab/console-shot.mjs`): unreachable, signed out, signed in,
LOG OUT, Escape closing it in the house, LOG IN leaving for the auth page
and coming back at the console; no page errors. Not checked: the real
auth.phareim.no (not live then), its cookie on a real phone, Safari.

The YES / NO question at the Galaga cabinet headless in the dev server on
2026-09-26 at 1280×800 and 390×844 (2×, touch)
(`scripts/zelda-lab/exit-shot.mjs`): → then Space stays, an Escape tap
stays, a tap on the right half stays. `test:portal` runs every exit with
lines through B, NO, a NO tap and YES. Not checked: a real phone.

The VIP hall (2026-09-29): `tests/portal-world.test.mjs` checks the rope
(three solid tiles in the row in front of the door, gone with a session, back
without one, never closing on the hero), the guard's two branches (a
`panel` event for `account` and no exit when not logged in, no panel and no
exit when logged in), the return entry in front of him, that a save never
holds the session, that the bar has its counter, shelf and a bartender who talks across it, and that a path-finding walker reaches the door and the
cabinets only with a session. Headless in the dev server at 1280×800
and 375×667 with auth faked over CDP (`scripts/zelda-lab/vip-shot.mjs`):
the rope holds against walking into it (the inside of the hall: `scripts/zelda-lab/vip-inside-shot.mjs`), the guard's lines open the panel,
and with a session the rope is gone and the hero walks in to both cabinets;
no page errors. Not checked: the real auth.phareim.no, a real phone.

The arcade's layout and the two fighters' cabinets (2026-10-13): rendered by the
look lab, without Nuxt (`node scripts/zelda-lab/shot.mjs <outDir> r-arcade,r-fighter,r-nova`:
the hall from the door, and the hero at each cabinet with its label) at
1280×800 and 390×844 (3×). The game's side of the way back (the ARCADE
button with `from=phareim`, none without) is checked by its own
`tools/check-live.mjs`. The whole loop was walked on the live sites the same
day in headless Chromium, at 1280×800 and at 844×390 with touch: standing at
the cabinet, A through the pitch and YES, the game's title with ARCADE,
into a game, pause, ARCADE, and the hero in front of the cabinet again with
`portal.return` = `{ arcade, pizzarescue }`; no page errors. Not checked: a
real phone, and the touch YES tap on this cabinet.

**Known.** On a desktop, once the hero has the blade, the HUD (hearts,
bits, item box) sits over the left end of PETTER HAREIM at the start, as
the HUD sits over the world everywhere.

**What would make it redundant.** A different front door for phareim.no.
Then point `/` at the new landing in `useTheme`, and decide whether Neon
Shrine gets its own theme page back or the town's maps go.
