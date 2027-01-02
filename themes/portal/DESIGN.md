# The Portal — design

phareim.no is a small neon town you walk around in, drawn with the Neon
Shrine engine and art, and its front page is a roof terrace in it. Petter's name sits over the night sky. The
buildings lead to everything else on the site: an arcade hall with a cabinet
per game, Petter's own house (who he is, where to find him), and a kiosk and
signs for the public projects. It replaces the Player One theme (retired)
and the random first-visit theme.

One world (Petter, 2026-09-24): the town is the west end of Neon Shrine's
overworld, and the adventure starts beside the fountain. Sword, items, pause menu and saves are the same
everywhere. Theme id `portal`; the page is `themes/portal/Landing.vue`, and
everything else (world data, engine, renderer, audio, the shell `Zelda.vue`)
is in `themes/zelda/`.

## Site behaviour

- `/` always shows the portal. `/?theme=<id>` shows a theme (deep link,
  parked themes included). The URL is the source of truth: the `theme`
  cookie and the random first pick are gone.
- There is no way from one game straight to another (2026-09-24): no
  arrows, swipes, chevrons or dots. You walk out and into the next cabinet.
- Leaving the portal for a game is a `router.push` to `/?theme=<id>`, so the
  browser's back button returns to the portal.
- Back to the portal from a game: a home chip (⌂) bottom-right, Escape when
  the game is idle (a game's own Escape use wins), or the back button.
- Coming back, the hero stands where they left: in front of the cabinet or
  outside the door they used (sessionStorage `portal.return`).
- A new visit starts on the roof of Petter's house: the front page, with the
  stairs down through the house to the town (`docs/games/portal.md`, "The front
  page"). `/?coast=1` starts on the plaza, facing the name. The hero carries
  whatever the save holds. The arcade games open on their own title
  screens (that screen is the insert-coin moment and shows the controls).

### Contract between the pieces (`composables/useTheme.ts`)

```ts
const {
  activeTheme,      // 'portal' on '/', else the ?theme id
  isHome,           // computed: activeTheme === 'portal'
  launch,           // (id: string) => void — router.push('/?theme=id'); ignores the navigation lock
  goHome,           // () => void — router.push('/'); ignores the lock
} = useTheme()
```

`ThemeDefinition` gains `home?: true` (the portal's entry). A home theme is
never in `liveThemes` and shows no home chip.

## World (`themes/zelda/world/`)

The town is columns 0–39 of the overworld (`overworld.ts`, area
PHAREIM.NO) plus two rooms in `town.ts`. It has no enemies or hazards. A
visitor starts with nothing: no HUD, no swing (A only talks, reads and uses
exits), and nothing is saved until the Keeper's blade.

### The town — overworld columns 0–39, area PHAREIM.NO

A night town square on the neon coast, one screen and a bit in each
direction. At the start a phone (≈15×28 tiles) sees the name, the house and
the newsstand; a desktop (≈18×11) sees the name, the house and the end of
the arcade. `tests/portal-world.test.mjs` checks both.

- **Start**: on the terrace, with six profile signs and a view of the fjord.
  The stairs lead to the square beside the fountain.
- **The name**: set once in Fraunces in the editable HTML over the sky.
  The northern lights keep to the right on wide screens and below the text on phones.
- **North**: Petter's red house (door → `home` interior) and the blue-green
  library with a sign above the door. Both have plain slate roofs.
- **West**: VIP in gold above a velvet rope. Four clear rows separate it
  from THE ARCADE, with its pink marquee and glowing cabinets in the windows.
  Both have slate roofs and awnings over their double doors.
- **East**: a road straight into Whisper Woods. Above the beach stands NEW LOOK (exit
  `look`, look `stall`, target `{ panel: 'look' }`): the hero's hair, clothes
  and colours are changed at its mirror (`docs/games/neon-shrine.md` → "The
  hero's look"). The square sign points south to it.
- **South**: the coast path: a small newsstand building (`SLEEPER_` decal; PHAREIM.MD until 2026-10-13)
  with the kiosk counter in front. Since 2026-10-13 it opens a panel (exit
  `{ panel: 'news' }`) where Sleeper's feed, sleeper.phareim.md, is read
  inside the game, as a printed paper; phareim.md itself is the
  advertisement on its front page
  (`docs/games/portal.md` → "The newsstand").
- **The beach** (2026-09-26, Petter's wish; it replaced the radio studio
  that stood by the road): a slow chill-out, only east of the pier. Rows
  28–33, columns 21–37 are sand (tile `-`); west of the pier the old shore
  and the sea are unchanged, and the pier runs down the beach's west edge
  and out to sea. Two DJ booths stand on the sand at columns 25 and 33, so
  a phone sees both from the middle. Each is exit look `booth`: two wooden
  speakers with woven grilles, fairy lights on bamboo poles, a driftwood
  table with a striped cloth, the DJ waist up behind it (sprites in
  `render/spritesBeach.ts`); the table's tile is the exit, the speakers and
  the DJ's spot are `Z` tiles. Left, a long-haired DJ in tie-dye building
  loops (art `mixer`, label JAM, exit `jam` → `https://jam.phareim.no`);
  right, an old hippie with the records (art `records`, label RADIO, exit
  `radio` → `https://radio.phareim.no/?from=phareim`, since 2026-09-28; the id
  is kept so old `portal.return` values land here). Between them a bonfire, and round it two hippies cross-legged on
  blankets, someone with a guitar and someone smoking a joint (the smoke
  is drawn live), a slow dancer, and someone asleep on a towel by the pier
  with a straw hat over the face (NPC looks `hippie`, `smoker`, `guitar`,
  `sleeper`, `twirler`, `bonfire`; marks `æøåÆÅéü`, since the plain
  letters are used up). They sway on the beach track's beat, not the
  town's 2 Hz step. The area THE BEACH covers the sand and plays the
  `beach` track (Balearic chill-out at 92 bpm: swelling sevenths, a hollow
  flute, glassy arps, tape wow); the road and town play `village`. The
  plaza sign and the coast-road sign point down to THE BEACH.
  The coast path runs on east out of town as the coast road: into Home
  Glade, down beside the Keeper's hut and into its front yard, where the
  Keeper tells the story to anyone arriving without the blade.
- Life: lamps, flowers, a fountain, the cat, a kid who explains the
  controls ("WALK UP TO A CABINET AND PRESS A"). No enemies.
- Signs with arrows where paths branch.

### `arcade` — interior, 17×11 (the whole hall fits one desktop screen)

- Cabinets side by side: four on an island between two pillars, straight
  ahead of the door (Pizza Rescue and its sequel Solo Rescue, Adventure in
  the door's column, Night of the Dead Battery,
  2026-10-13: the long games get the place a visitor looks first), and four
  each side of the board along the back wall; a carpet loop around the
  island, a prize counter with a vendor, a snack table, plants and a
  house-rules sign. Each is a solid `M` tile with an `exit` of look
  `cabinet`, `art` = theme id, `side: 'down'`, one per game: Another Shore
  (`anotherworld`), Galaga, Breakout, G-Type, Space Invaders, Star Fox,
  Drive to the Mountains, Russian Block Game, Night of the Dead Battery. Each has a label and two or three short lines: the game's
  pitch and "INSERT COIN? PRESS A." The lines are the only confirmation.
- Three of the island's four are links out, not themes: ADVENTURE,
  PIZZA RESCUE (Nova & Rex: The Pizza Rescue), exit
  `{ url: 'https://fighter.phareim.no/?look=wasteland&from=phareim' }`, and
  beside it SOLO RESCUE (Nova's Solo Rescue, the sequel), exit
  `{ url: 'https://nova.phareim.no/?from=phareim' }`, like
  Eventyrland's in the VIP hall. `from=phareim` makes each game offer the
  way back (`docs/games/portal.md`).
- A thirteenth just inside the door on the left (2026-10-28): VECTOR
  HORIZON, exit `{ url: 'https://space.phareim.no/?from=phareim' }`, a link
  out still being tested. It wears that on the machine (a TEST card taped to
  the top, hazard tape across the front, a cone in front of it) and in its
  pitch (STILL BEING TESTED: EXPECT BUGS). Off the door's column, so the
  island stays what the door looks at.
- The Hall of Fame board on the back wall: exit look `board` →
  `{ theme: 'leaderboard' }`.
- A door at the back labelled HANGAR: walkable exit → `{ theme: 'hangar' }`.
- The robot: welcome lines, then Neon Shrine hints as the quest goes on.
- The HIGH SCORES sign (a live top three) and a chest, both from the Night
  Market arcade, which was removed when the worlds joined.
- Door at the bottom → back to the plaza.

### `home` — interior, Petter's house, 15×10

- Half home, half workshop: a desk, shelves, a sofa facing the rug, an
  aquarium, plants, a framed print and a toy chest.
- An NPC `petter` (new look) who says the profile blurbs:
  "FATHER, HUSBAND, GEEK, ASPIRING GOOD GUY." / "HELP FOLKS. WRITE CODE.
  BUILD THINGS." and where he is.
- Three terminals (exit look `terminal`) for LINKEDIN
  (https://www.linkedin.com/in/phareim), GITHUB
  (https://github.com/phareim), BLUESKY (https://bsky.app/profile/phareim.no).
  No email address, on purpose (decided 2026-09-07).
- The red NEW GAME machine beside them, and the login console (exit look
  `console`, target `{ panel: 'account' }`): Sleeper, Petter's server, a tall
  violet tower by the aquarium against the east wall. It opens the account
  panel for auth.phareim.no (`docs/games/portal.md`).

## Engine additions (Neon Shrine's `engine/`)

The types are fixed in `themes/zelda/types.ts` (`ExitDef`, `ExitTarget`,
`ExitSpot`, `Decal`, `Spot.out`, `AreaIntro`, mode `exit`, event `exit`,
look `petter`, `createGame`'s `at`). Behaviour as documented there.
`World.peaceful` and the hut's THE WAY HOME door existed while the portal
was its own world; both went with the merge.

## Render additions (Neon Shrine's `render/`)

- Cabinets per `art`: a marquee with a tiny logo in the game's colours,
  a glowing screen that flickers, a light pool on the floor.
- Board, kiosk, terminal, console and booth looks (the booth: two speaker
  stacks, a table with CD decks or turntables, the DJ waist up behind it).
- Decals: neon lettering with bloom and a faint flicker.
- The `petter` NPC.
- An exit's `label` floats over it while the hero is next to it, with the A
  key hint.
- No hearts/bits/items HUD until the hero has the blade.

## Page (`themes/portal/Landing.vue`)

The canvas fills the viewport. The ending panel (THE SUN SETS AT LAST) shows
over the world after the Sun Prism. A short hint fades in at the start and goes
after the first move ("ARROWS TO WALK · SPACE TO TALK" / "DRAG TO WALK · A TO
TALK"); it is skipped when the visitor comes back from an exit. A visually
hidden block carries the same content as real HTML for search engines and
screen readers: the h1 name, the blurbs, links to every live game
(`/?theme=<id>`), the projects and the contact links (their addresses read
from the world's exits). Tab reaches it (the shell leaves Tab alone until
the hero has an item to swap), and
it shows as a panel while a link has focus.

## The tree on the beach (2026-10-13)

A tree stands on the coast road, north of the beach, as an NPC (look `tree`,
mark `ë` in `overworld.ts`, id `coast.tree`). It blocks only its own tile.
Its look is drawn by `themes/zelda/render/tree.ts` from today's counts:

- **Crown = deploys.** Sleeper's successful deploy runs today (`GET
  sleeper.phareim.no/deploy/today`, counted by `sleeper-deploy` per Oslo day).
  0 bare, 1–2 small, 3–5 medium, 6–9 full, 10 or more the fullest.
- **Fruit = visitors.** Different visitors to phareim.no today (`tree_visits`
  in D1, one row per random browser id and day, written by
  `POST /api/tree-visit` from the live host only). One fruit each, up to 12
  and up to what the crown holds. A bare tree has no fruit.
- **Fail soft.** `GET /api/tree` returns `{ day, deploys, visitors }`, with
  `null` for a count it could not get. Unknown deploys draw a small tree; no
  count shows no fruit. The page never waits on it: the tree is drawn plain
  until the counts arrive.
- **Quiet.** No numbers on screen. Talking to it says one line about the tree.

The tree stays out of the miniworld relay and out of accounts: nothing about
it needs a sign-in.

## What would make it redundant

A different front door for phareim.no. If the portal is replaced, point `/`
at the new landing in `useTheme`, and decide whether Neon Shrine gets its
own theme page back or the town's maps go.
