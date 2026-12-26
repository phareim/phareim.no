# The frame: a game on another address, inside this page

Eighteen cabinets and four library stations lead to pages on their own
addresses: Adventure (`adventure.phareim.no`), Pizza Rescue
(`fighter.phareim.no`), its sequel Solo Rescue (`nova.phareim.no`, since
2026-10-13), Eventyrland (`eventyrland.phareim.no`), Supermusene
(`maileg.phareim.no`, since 2026-10-21), Vector Horizon (`space.phareim.no`,
since 2026-10-28), Etene (`game.phareim.no`, since 2026-11-27, behind
auth.phareim.no's sign-in), all eleven Night Market Arcade II cabinets (since
2026-12-26: Neon West on `vestland.phareim.no`, Ultra Møtråid on
`metroid.phareim.no`, Commodore 64 on `c64.phareim.no`, DRIVE on
`drive.phareim.no`, Ringfall 2089 on `war.phareim.no`, Silk Slap! on
`fantasy.phareim.no`, LEGACY on `legacy.phareim.no`, Carmens Eventyr on
`carmen.phareim.no`, Ganymede on `ganymede.phareim.no`, La Portee on
`terraform.phareim.no`, and BLUE on `blue.phareim.no`),
A Young Lady's Primer (`a-young-ladys-primer.phareim.no`, since 2026-12-06),
Carmen's Atlas (`a-young-ladys-primer.phareim.no/#carmen`, since 2026-12-06),
Dyrewow (`dyrewow.phareim.no`, since 2026-12-06),
and Tegneboka (`draw.phareim.no`, since 2026-12-22). In a browser tab the exit
loads the address, as before. Installed as a web app (Home Screen), leaving the
app's own address makes the phone open its browser sheet over the page, with an
address bar and a Done button. No manifest setting avoids that on iOS: an app's
scope is one origin. So the installed app never leaves: the destination is shown
in an `<iframe>` that fills the screen, on `/?frame=<id>` (2026-10-12).

## Files

| File | What |
|---|---|
| `themes/frames.ts` | `FRAMED_GAMES`: exit id → name and address; `framedGame(id)`; the message names |
| `composables/useFrame.ts` | `isInstalledApp()`; `framed` (from the route), `enter(id)`, `leave()` |
| `components/GameFrame.vue` | The frame: the iframe, the insets it measures, the fallback house |
| `app.vue` | Renders `GameFrame` instead of the page when the route names a framed game |
| `themes/zelda/Zelda.vue` `leave()` | Asks `enterFrame(id)` first, then `location.assign` |

`/?frame=<id>` names an entry in `FRAMED_GAMES` or nothing; an address is never
read from the URL (a dev server takes `&src=http://localhost:…` to frame
another dev server; a build ignores it). `enter` pushes a history entry and
`leave` steps back to the town, where `portal.return` stands the hero in front
of the cabinet, as after a theme. Opened directly, `/?frame=pizzarescue` shows
the frame in any browser, which is how to look at it on a desktop.

## What the frame and a game say to each other

`postMessage`, each message an object with a `type`:

| From | Message | Meaning |
|---|---|---|
| game | `phareim:hello` | The game listens and has no way home on screen: tell it about the screen, and keep (or bring back) the frame's ⌂ |
| game | `phareim:ready` | The game's own way home is on screen: the frame's ⌂ goes |
| game | `phareim:home` | Back to the town |
| frame | `phareim:frame`, `insets: { top, right, bottom, left }`, `installed` | The screen's safe edges in CSS px and whether the page is an installed app; sent as the answer to any message and again on resize |

The frame reads a message only from its own iframe's window and the framed
address's origin. A game reads `phareim:frame` only from its parent window.
No message carries anything but its name and the four numbers.

**The way home.** The frame shows a ⌂ in HomeChip's corner 2.5 s after it
opens and keeps it until the game says `phareim:ready`. A page that never says
it (blocked outside Norway, offline, an old cached build) therefore still has
a way out. A game says `phareim:hello` again when something covers its way
home: Eventyrland does when its sign-in window comes up over the game, and the
⌂ returns. Escape leaves too while the game does not hold the keys.

**What the game may use.** The iframe's `allow` list: `autoplay`,
`fullscreen`, `gamepad`, `microphone` (for Varde voice input in A Young Lady's
Primer), `screen-wake-lock`, `accelerometer`, `gyroscope`, `magnetometer`
(Eventyrland's tilt steering, the gleam of Tegneboka's gold), and
`web-share` for Tegneboka's pictures and films: without it `canShare()` says no
in the frame, and the share sheet, an iPad's way to Photos, never opens. A
feature a game adds later (the camera) needs its word there, or the frame
refuses it.

**The insets.** The frame measures the insets itself (`--app-safe-*` in `app.vue`) and sends
them, again when they change, because a page in a frame may read them as 0. Each game takes the larger
of its own reading and the frame's.

## The games' side

| Game | Framing allowed by | Hello / insets | Way home |
|---|---|---|---|
| Eventyrland, Adventure (one build) | `frame-ancestors https://phareim.no` in `public/_headers` and `public/_worker.js` | `joinArcade()` in `src/game/arcade.ts`, first thing at boot (sets the page's `--inset-*`) | "Tilbake til spillehallen" in the settings; `src/game/arcade.ts` |
| Pizza Rescue | no header: any page may frame it | `src/main.ts` (`--frame-*` in `ui.css`, `data-edges` for the pixel look's own readouts) | ARCADE on the title and the pause panel |
| Solo Rescue (`~/github/nova`, built on Pizza Rescue's engine) | no header: any page may frame it | the same code in its `src/main.ts` | ARCADE on the title and the pause panel |
| Supermusene (`~/github/maileg`) | no header: any page may frame it | `src/game/arcade.ts`, at boot when the address says `from=phareim` | "Til arkaden" on the title and in the pause menu |
| Etene (`~/github/game`, 2026-11-27) | no header: any page may frame it | `site/gate.js`, the one script a signed-out visitor gets: hello at boot, the four insets into `--safe-t`/`-r`/`-b`/`-l`, ready once its way back is on screen (the sign-in card or the title) | "Back to the arcade" on the sign-in card, the title and the pause veil |
| Neon West (`~/github/vestland`, 2026-12-26) | no header on `/` (`/studio` keeps its own studio/adminland header) | `src/ui/arcade-frame.ts` via `src/main.ts`: `phareim:hello` on the loading screen, `phareim:ready` on screens with way home, insets into `--safe-top`/`-right`/`-bottom`/`-left` (`--sat`/`--sar`/`--sab`/`--sal`) | `ARCADE` on title and `Arcade` in pause menu (only when `?from=phareim` or framed) |
| Ultra Møtråid (`~/github/ultra-motraid`, 2026-12-26) | no header: any page may frame it | `src/shared/frame.ts`: `phareim:ready` (with `from=phareim` or framed) / `phareim:hello`, insets into `--safe-top`/`-right`/`-bottom`/`-left` | ARCADE button returning via `phareim:home` when framed |
| Commodore 64 (`~/github/c64`, 2026-12-26) | no header: any page may frame it | `src/c64/frame.ts` via `src/main.ts`: `phareim:ready` (with `from=phareim` or framed) / `phareim:hello`, insets into `--safe-top`/`-right`/`-bottom`/`-left` and the canvas engine | `←ARCADE` hardware keycap in the C64 border (and F12; only when `?from=phareim` or framed) |
| DRIVE (`~/github/drive`, 2026-12-26) | no header: any page may frame it | `src/shared/frame.ts` via `src/ui/index.ts`: `phareim:hello` at boot, `phareim:ready` once way home is mounted, insets into `--safe-top`/`-right`/`-bottom`/`-left` | `ARCADE` on the launch overlay, quick/pause menu and results sheet (only when `?from=phareim` or framed) |
| Ringfall 2089 (`~/github/war`, 2026-12-26) | no header: any page may frame it | `src/frame.ts` + `src/viewport.ts`: `phareim:hello` / `phareim:ready`, insets into `--safe-top`/`-right`/`-bottom`/`-left` and `--sa-*` | `← ARCADE 帰路` on the title screen and `ARCADE` on the pause card (only when `?from=phareim` or framed) |
| Silk Slap! (`~/github/fantasy-fighter`, 2026-12-26) | no header: any page may frame it | `site/frame.js` via `site/lobby.js`: `phareim:hello` / `phareim:ready`, insets into `--safe-top`/`-right`/`-bottom`/`-left` | `‹ ARCADE` on the home lobby and pause overlay (only when `?from=phareim` or framed) |
| LEGACY (`~/github/legacy`, 2026-12-26) | no header: any page may frame it | `web/src/frame.ts` via `web/src/App.tsx`: `phareim:hello` / `phareim:ready`, insets into `--safe-top`/`-right`/`-bottom`/`-left` | `ARCADE` button in `TopBezel` (only when `?from=phareim` or framed) |
| Carmens Eventyr (`~/github/carmen`, 2026-12-26) | no header: any page may frame it | `src/game/frame.ts` via `src/ui/App.vue`: `phareim:hello` / `phareim:ready`, insets into `--safe-top`/`-right`/`-bottom`/`-left` | «Til arkaden» on the episode overview, HUD/pause and style demo (only when `?from=phareim` or framed) |
| Ganymede (`~/github/ganymede`, 2026-12-26) | no header: any page may frame it | `src/game/frame.ts` via `src/main.ts`: `phareim:hello` at boot (and before sign-in redirect), `phareim:ready` once mounted, insets into `--safe-top`/`-right`/`-bottom`/`-left` | `Arcade` button on the title screen, menu panel and victory screen (only when `?from=phareim` or framed) |
| La Portee (`~/github/ganymede-redux`, 2026-12-26) | no header on `/` (`/lab` keeps its own studio header) | `src/core/frame.ts` via `src/tour/main.ts`: `phareim:hello` / `phareim:ready`, insets into `--safe-top`/`-right`/`-bottom`/`-left` (`--ft`/`--fr`/`--fb`/`--fl`) | `Arcade` button on the title, pause HUD, album and end page (only when `?from=phareim` or framed) |
| BLUE (`~/github/blue-dot`, 2026-12-26) | no header: any page may frame it | `src/blue/frame.ts` via `src/ui/Hud.tsx`: `phareim:hello` / `phareim:ready`, insets into `--safe-top`/`-right`/`-bottom`/`-left` | `ARCADE` button in the HUD corner and title/pause/game-over overlays (only when `?from=phareim` or framed) |
| Vector Horizon (`~/github/space`, 2026-10-28) | no header: any page may frame it | `src/main.ts`: `phareim:ready` at boot, the four insets into `--safe-top`/`-bottom`/`-left`/`-right` (left and right since 2026-10-29, for a phone on its side) | ARCADE on the title and the pause panel, through the frame when framed |
| A Young Lady's Primer & Carmen's Atlas (`~/github/a-young-ladys-primer`, 2026-12-06) | no header on `/` or `#carmen` (`?stage=carmen` keeps its own `studio.phareim.no` header and skips the bridge) | `src/lib/phareimFrame.ts` via `src/main.tsx`: `phareim:hello` at boot, insets into `--safe-top`/`-right`/`-bottom`/`-left` and `data-pwa="standalone"` when `installed`, `phareim:ready` on BookShelf/Carmen/Varde mount (and `phareim:hello` before leaving for auth login) | «Til byen» on the BookShelf, «Byen» top-right in Carmen's Atlas and in Varde's top margin (only when `?from=phareim` or framed) |
| Dyrewow (`~/github/dyrewow`, 2026-12-06) | no header: any page may frame it | `src/ramme.ts` via `src/main.ts`: `phareim:hello` at boot, insets into `--safe-top`/`-right`/`-bottom`/`-left` (plus a soft top scrim in light mode when `installed` and `top > 0` so white iOS status-bar text stays legible), `phareim:ready` once «Byen» is mounted | «Byen» in the bottom bar `.dw-bar` (only when `?from=phareim` or framed) |
| Tegneboka (`~/github/draw`, 2026-12-22) | `frame-ancestors 'self' https://phareim.no` in `public/_headers`: no other page may frame it, a local phareim.no included | `src/ramme.ts` via `src/main.ts`, when the address says `from=phareim`: `phareim:hello` at boot, the four insets into `--ramme-top`/`-right`/`-bottom`/`-left`, `phareim:ready` once the cover is open | «Til biblioteket» in the matchbox and «Tilbake til biblioteket» among the pages (only when `?from=phareim`) |

## Adding a game

1. Add its exit id and address to `FRAMED_GAMES`; the address must be the
   exit's own (`tests/portal-world.test.mjs` compares them).
2. In the game: allow `https://phareim.no` as a frame ancestor if it sends a
   `frame-ancestors` or `X-Frame-Options` header.
3. In the game: say `phareim:hello` at start, take `phareim:frame`'s insets,
   say `phareim:ready` once a way home is on screen, and send `phareim:home`
   from it when `window.parent !== window`. A link to `https://phareim.no/`
   would load the town inside the frame.

The beach's two booths (Jam, the radio) and the KODING KATA stand
(kata.phareim.no, 2026-10-27) still leave the app. The radio needs
step 3 in `components/TownChip.client.vue`; Jam sits behind Reader's login,
whose page must be seen to work in a frame first.

## What is and is not checked

Checked 2026-10-12: `npm run test:portal` (the table against the town's exits,
what may be framed, the messages), and `scripts/zelda-lab/frame-shot.mjs` on
zap (headless Chrome, 1280×800, `navigator.standalone` faked, safe edges faked
to 47 px top and 34 px bottom) against dev servers of all three sites:

- YES at the Pizza Rescue cabinet stays on the page, on `/?frame=pizzarescue`;
  the live game (a build from before this) says nothing, the ⌂ shows after
  3 s, and it puts the hero back in front of the cabinet.
- Pizza Rescue's new build in the frame: told 47 and 34 px, its buttons move
  down, the ⌂ never shows, ARCADE puts the hero back in front of the cabinet.
- Eventyrland's new build in the frame: told the insets while the loading
  screen is up, the ⌂ goes at the first frame, and "Tilbake til
  spillehallen" → "Ja, ut av Eventyrland!" in the settings puts the hero back.
- With `navigator.standalone` not set, the same YES loads the address, as
  before.

The same day against the live site, after all three had deployed
(`frame-shot.mjs https://phareim.no/ <out> --live` from zap, in Norway):

- YES at the cabinet stays on `https://phareim.no/?frame=pizzarescue`.
- Pizza Rescue (live) in the frame: told the insets, says ready, ARCADE
  returns to `/`.
- Adventure (live, v1225) in the frame: `frame-ancestors https://phareim.no`
  lets it load, it is told the insets, says ready at the first frame, and the
  settings' way back returns to `/`.

Solo Rescue, 2026-10-13, against the live site the same way
(`frame-shot.mjs https://phareim.no/ <out> --live`, Chrome on the Mac):
`/?frame=nova` shows `https://nova.phareim.no/?from=phareim`, the game is told
the insets (47 and 34 px), says ready, and ARCADE returns to `/`. Not walked
there: YES at its cabinet (the script walks Pizza Rescue's; the shell's code
is the same for every framed exit).

Vector Horizon, 2026-10-28, live (`frame-shot.mjs https://phareim.no/ <out>
--live`, Chrome for Testing on Sleeper): `/?frame=horizon` shows
`https://space.phareim.no/?from=phareim`, the game says ready (the frame's ⌂
goes), and ARCADE returns to `/`. The game keeps the insets in `--safe-*`,
not Pizza Rescue's `--frame-*`, so the script's `toldReady`
reads empty for it; the picture (`horizon-framed.png`) shows the title moved
down by the 47 px it was told.

In the first run the live Pizza Rescue, on another site than the dev page, read its
own `env()` insets as 0 inside the frame; the dev servers on localhost read
the faked ones. That is Chrome. What iOS gives a framed page is not known,
which is why the frame sends them.

Not checked: a real iPhone or iPad with the site on the Home Screen. Open
there: that no browser bar shows, that sound starts after the first tap
inside the game, that the HUD clears the notch and the home indicator in
both games, standing and lying, that signing in to Eventyrland works inside
the frame (the window signs in with `fetch`; "Spør en voksen" loads
auth.phareim.no in the frame and comes back), that tilt steering gets its
permission there, and that Tegneboka's share sheet opens from inside the frame
and saves the picture and the film to Photos.

A Home Screen app keeps its own storage, apart from Safari's. A framed
Eventyrland therefore starts without Safari's save: a signed-in player gets
hers from the account, a guest on Adventure starts new there. Tegneboka has no
account: the installed phareim.no, Safari and the book's own Home Screen app
each keep drawings of their own.

## What would make it redundant

Scope extensions for web apps on iOS (one installed app covering several
origins). Then the exits can load the address again and this page can go.
