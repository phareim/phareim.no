# The Paperwood: the old forest, further in

The design for Neon Shrine's one new place (2026-12-22). It replaces the seven lands, which are parked on the branch
`parked/the-lands` ([parked.md](parked.md)). The lands were wide and thin: art made for a view the game no longer has,
spread over a lot of ground. This is the opposite: one wood, grown out of the two woods the game began with (Whisper
Woods and the Wildwood), with more under it than on it.

Three things carry it, and every object, line and rule should be made of at least two of them:

- **8-bit neon.** 16 px to a tile, hard pixels, dusk, light that comes from things.
- **Paper.** The world is cut, folded, stacked, torn and taped. Depth is made of sheets, never of shading.
- **Tape.** Cassettes, reels, the machine that plays them. What tape does is what the story does: it remembers, it is
  recorded over, it prints through.

## What the metaphor means here

| On a cassette | In the wood |
|---|---|
| Side A / Side B | A is what is here now. B is what was here: turn the tape over (`V`) and the past stands in the same place |
| Print-through (a wound tape's loud parts print faintly onto the layer beneath) | THE UNDERSTORY, the sheet below the wood, where what was erased above is still faintly there |
| Recorded over | A hole in the tape with static in it. The Static King came out of one |
| A pencil in the hub | THE PENCIL. It writes on paper and it winds tape: the one tool that belongs to both |
| Four tracks | Four recordings of one evening. Put together they are a goodnight, and the wood's music |
| Leader (the blank strip before the oxide) | THE LEADER: trees of white, unprinted paper where the road comes in |

**The rule of sides**, everywhere in the game from now on: Side A is now, Side B is then. Nothing on Side B can be
spoken *to*; it can only be heard.

## The story

Told in pieces, in any order, never by one person. This is the whole of it.

Two sisters lived in the cottage on Wildwood Shore. ALMA, the elder, had a tape machine. Every evening she walked into
the wood and said goodnight to it, one thing at a time, and last of all to the sun, and then the sun went down. She
taped it. When she was grown she took the boat to hear what the rest of the world sounded like, and left the tape with
her little sister: *play it to them at night; they don't mind that I'm not here, as long as somebody says it.*

MOSSA played it every evening for forty years. The wood grew up round the sound: paper, because paper is what you
write a thing on when you want it to stay.

Three nights ago Mossa wanted a song off the radio and pressed the wrong button. She taped the top forty over eleven
seconds of her sister. She stopped it as soon as she heard, but there was only static there now, in the place where
the sun's goodnight had been. So the sun is still waiting for it. That is why it has not gone down.

And static is a place (Project Horizon found that out; they built a door to it). What came through the door is the
Static King. He was never anybody. He is what is left when you record over someone.

Mossa has told nobody. She has made a lot of waffles.

What the hero finds: nothing recorded over comes back. But the tape was wound for forty years, and the layer beneath
keeps a faint print. Down in the Understory the goodnight is still there, in four parts. Project Horizon left a machine
there to write down everything it hears, WHISPER, and it cannot stand the quiet where the goodnight was, so it fills
it with words nobody said.

The tone: small, dry and kind. The jokes stay. Nobody dies in this story: a sister went away, and the other one is
sorry about something. Alma is alive; there is a postcard.

### How it meets the rest of the game

- It can be done before or after the king, the Gate and the Prism, and it is not one of the twelve milestones. It is
  the reason under them.
- With the Prism not yet home: the last line of the finale is *it is ready for when the sun comes home.* With it home:
  every dusk of the day cycle, wherever the hero stands outdoors, the words GOODNIGHT, SUN. pass once.
- The Keeper, Dusty, the owl, the troll, Luna, Bo on the beach and Tuva by the pier each have a line that answers it.

## The way there

The two gates that led north keep their places, lamps, wardens and ids (`gate-fell` in Whisper Woods behind its
boulder, `gate-quarry` in the Riddle Grove) and now both lead into the Paperwood, so the two old woods and the new one
make a ring: town → Whisper Woods → the Paperwood → the Riddle Grove → the Wildwood → town. Blade and bombs are what
it takes. The other four ways out are healed over with the ground that was there before them.

## THE PAPERWOOD (`paperwood`), 96×60

`kind: 'overworld'`, `look: 'paper'`, origin (−49, −72) on the atlas. **Seen from above it is a cassette**, at a
cassette's own proportions, and nobody says so: the player opens the MAP page and sees it. So the geometry is exact.

```
   0                                                                                             95
 0 ┌─────────────────────────────────────────────────────────────────────────────────────────────┐
   │ (screw)   [tab, broken]                                              [tab, whole]   (screw) │
 6 │        ┌───────────────────────────────────────────────────────────────────────────┐        │
   │        │  THE LABEL  a long ruled meadow, five lines of low hedge, a title         │        │
17 │        └───────────────────────────────────────────────────────────────────────────┘        │
   │              .-""-.            ┌───────────────────────┐            .-""-.                  │
   │            /  hub   \          │     THE WINDOW        │          / ( ( ) ) \               │
30 │           | BINDERY  |         │   a clear pond, four  │         | TAKE-UP    |              │
   │            \ 6 teeth/          │   tick marks          │          \ REEL    /               │
   │              '-..-'            └───────────────────────┘            '-..-'                  │
42 │   (roller)                                                                     (roller)     │
   │      o──────────────╲                                          ╱───────────────o            │
50 │                      ╲   o  [ERASE] [RECORD] [PLAY]  o        ╱                             │
   │  THE RUN-OUT           ╲____________THE HEADS_______________╱              THE LEADER       │
59 └───·────────────────────────────────────────────────────────────────────────────────·────────┘
      x 4 (Riddle Grove's gate)                                          (Whisper Woods' gate) x 94
```

| Area | What it is | What happens there |
|---|---|---|
| THE LEADER (SE) | Where Whisper Woods' road comes in. White, unprinted paper trees with only their pencil outlines; colour arrives as you walk in | Deck: the start of the tape. Teaches turning to Side B. No foes |
| THE HEADS (S, middle) | Three standing irons, ERASE, RECORD, PLAY, over the tape road; two capstans. ERASE hums and is a bit ashamed | The way down: THE SPINE, behind slack tape (the pencil) |
| THE BINDERY (left reel) | A round glade with six teeth. The binder's house, a drying line of pages, folk made of folded paper | FOLIO (binder), the interior `bindery`; the pages quest |
| THE LABEL (N) | A ruled meadow. Somebody began to write the title and was called in to supper | THE PENCIL, at the end of the last line, by view blocks. When all is done the title says GOODNIGHT |
| THE WINDOW (centre) | A pond so clear it is a pane. On Side B the lights of the Understory burn under it | A deck. The pond is never walked on; it is looked through |
| THE TAKE-UP REEL (right reel) | Tape wound round and round: a spiral road between hedges to the hub. TAPE SALAD where it has come off, at its south | Track 1, THE STEPS. A deck |
| THE RUN-OUT (SW) | The other end's leader, by the Riddle Grove. THE BRIDGE lives here | See below |
| The tabs (N corners) | Left: broken out, a hole down to the Understory. Right: whole, and behind it a heart piece on Side B's ground | secrets |

THE BRIDGE: the troll in the Wildwood says «I had a bridge once. Nobody paid the toll, so it left.» It lives here now,
folded up small, by a gap it could lie across but does not feel like it. It has opinions about trolls. A line carried
between them (talk to it, to him, to it) and it lies down: the short way from the Run-out to the Bindery. The troll,
told where it is, is glad it is well.

**The tape road** is the `,` path of this look: a glossy brown-black ribbon with a thin light along it on Side B. It
runs exactly as a cassette's tape does: off the left reel, round the left roller, past the heads, round the right
roller, onto the take-up reel.

## THE SPINE (`spine`), side view, 16×36

The edge of the page. The one place the world is seen from the side: the hero climbs down through the wood's own
thickness and passes its sheets one by one: printed leaf litter, cardboard, tissue with lamps behind it, tape wound in
bands, dark. Ladders and platforms only, no foe on the way, one safe ledge a room. It is a passage, short, and should
be the picture people remember.

## THE UNDERSTORY (`understory`), 4×3 rooms of 16×12

`kind: 'dungeon'`, `look: 'understory'`, `resume`, `keyring: 'understory'`. (The understory of a wood is the layer under
its crowns. It is also the story under the story.) Everything is lit from behind: walls are stacked cut sheets with
colour glowing in the gaps; holes in the ceiling let down shafts from the wood above; the Window is a bright pane
overhead. Each room is one idea, and no room is a corridor.

Order: down the Spine → the sides taught against each other → BERT → THE DICTAPHONE → rooms that need two of you →
track 2, THE WATER, under the Window → track 3, THE WOOD → THE LISTENING ROOM.

- **BERT** (miniboss, a language model that fills in masked words). Four paper masks on strings, one with a face behind
  it. On Side A they are four of the same mask. On Side B one of them has a face's light in its eyes. Strike the right
  one on Side A (on Side B it is only a picture); a wrong one bites. Card: BERT. IT FILLS IN THE BLANKS. YOU ARE THE
  BLANK.
- **THE DICTAPHONE** (item `echo`, which the parked Echo Barrow gave as THE ECHO; whoever has it keeps it): B leaves a
  take of you standing where you stood. When you cut, it cuts. It weighs what you weigh.
- **WHISPER** (boss). Blind, and listens. It strikes where it last heard something: a step at full speed, a cut, a
  roll, a bomb. It does not hear a hero who stands or creeps. Left in silence too long it writes words of its own over
  the floor (THANK YOU FOR WATCHING.), and those hurt. It cannot tell a take from the hero: a take that cuts is heard
  as well as you are. Card: WHISPER. IT WRITES DOWN WHAT IT HEARS. IT HEARS THINGS IN THE QUIET.

After it: track 4, THE VOICE, a heart container, and Alma's machine. Put the four in, press A: the finale.

## Decks

A small tape machine on a stump. On Side A it says what it is and hisses. On Side B its scene stands round it, drawn
in one phosphor colour with scanlines, a little out of register, and A plays it: a few lines between ALMA and MOSSA
as they were. Heard once, it is marked on the MAP page as a small cassette. Eight in all, three of them in the old
woods so that the old places get their own B-side: Whisper Woods, the Riddle Grove (Alma teaching the owl riddles), the
Troll Bridge (Alma paying the toll with a button), the Leader, the Label, the Window, the Take-up Reel, the Understory.

## New things the engine learns

| Thing | Rule |
|---|---|
| `pencil` | A key item (flag `item:pencil`), no slot |
| Spool (`{ t: 'spool', flag, turns? }`) | A post with a reel. A with the pencil winds it: the flag is set. With `toggle` it winds back too |
| Tape bridge (`{ t: 'tape', flag, invert? }`) | Slack: hangs into the gap, no ground. Taut (its flag set): a bridge. Two bridges on one spool, one `invert`ed, are one tape: when one is taut the other hangs |
| Deck (`{ t: 'deck', id, a, b, set? }`) | As above; sets `deck.<id>` |
| Ghost (an NPC with `ghost: true`) | Seen on Side B only, never in the way, never talks |
| Tracks | Items `trackSteps`, `trackWater`, `trackWood`, `trackVoice`: flags `item:<id>`, no slot |
| Pages | Five, floor items `page`; what is written on each is read when it is found |

New foes: **SILVERFISH** (paper-eaters, three together, quick and nervous; they run from light), **CRANE** (a folded
sheet flat on the ground until you are near, then it unfolds and swoops), **TAPEWORM** (a loop of loose tape that
surfaces, runs a sine along the ground and dives; only the head is worth hitting), **HISS** (static in the shape of
something; only on Side B is it there, to touch or to strike).

## Sound

A track of its own, `paperwood`: a lullaby in four voices (drums, bass, chords and arpeggio, melody). In the wood only
hiss and a far bell play at first. Each found track puts its voice in, everywhere in the Paperwood and the Understory,
for good: steps → drums, water → bass, wood → chords, voice → melody. The finale plays all four. The bell's phrase is
the melody's first four notes, so the ear has been told from the start.

## The look

- **Forests are cut in sheets**, in this wood and in every older one. A wood is not a field of balls: at its edge
  stand trees, each a few plies of paper with a trunk, of several kinds; behind them the crowns close into stacked
  sheets with scalloped, hand-cut edges, each sheet higher and darker than the one before, with light in the gaps
  between. Like a paper lightbox seen from above.
- Cream cut edges, one pixel. Colour from the inside of things: magenta, cyan, amber.
- Tape catches light along its length. Paper never shines.
- Side B: the same stage under a phosphor tube. The past is one colour.
- Every landmark is made for its place. Nothing stands in for something else, and no building is used twice.

## Writing

As in `README.md` ("How the lands speak"): capitals, whole sentences, three rows of the narrowest box, the speaker's
name first, jokes dry, never how a thing is solved. ALMA is direct, bossy and warm. Young MOSSA answers back. Old Mossa
talks about waffles when she means something else. FOLIO speaks of people as books. THE BRIDGE is hurt and reasonable.
