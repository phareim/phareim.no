/**
 * The town's rooms: the arcade hall, the Night Market arcade hall (Arcade II),
 * the VIP hall, Petter's house and the library. Their doors open onto the
 * overworld.
 */
import type { ExitDef, MapDef } from '../types'

/**
 * The arcade's HIGH SCORES sign, while the king's three scores stand on it and
 * once he is down. In the browser `hiscore.ts` puts a real top three in front of
 * both, from one Hall of Fame game picked at random on each visit. The king's
 * pages stay after it: the ROBOT and the board of 1986 answer them.
 */
export const HIGH_SCORE_SIGN: { standing: string[]; struck: string[] } = {
  standing: [
    'HIGH SCORES · EVERY CABINET\n1. KNG 999999\n2. KNG 999998\n3. KNG 999997',
    'SOMEONE SHOULD DO SOMETHING ABOUT THAT KING.',
  ],
  struck: [
    'HIGH SCORES · EVERY CABINET\n1. ---\n2. ---\n3. ---',
    '(KNG IS SCRATCHED OUT, THREE TIMES. WHOEVER DID IT PRESSED HARD.)',
  ],
}

/**
 * The arcade hall, 17×11, so the whole hall fits one desktop screen (≈18×11
 * tiles). Four cabinets stand on an island between two pillars, straight
 * ahead of the door: Pizza Rescue and its sequel Nova's Solo Rescue side by
 * side on the left, Adventure in the door's own column, and Night of the
 * Dead Battery on the right (2026-10-13; they are the long games, and
 * Petter wanted them where a visitor looks first). The other eight line the
 * back wall, four each side of the Hall of Fame board, with the HANGAR door
 * in the wall above the gap between the right-hand four. A carpet loop runs
 * round the island with bar stools in front of every cabinet; then the prize
 * counter with its vendor, a snack table, potted plants, the robot by the
 * entrance, the HIGH SCORES sign and a chest. Mini World and Lag Din Figur
 * moved to the VIP hall next door on 2026-09-29. Since 2026-10-28 a
 * thirteenth stands just inside the door on the left, Vector Horizon (out of
 * testing since 2026-10-30: no tape, no TEST card, no cone). The fourteenth,
 * Invasive (Invaders Mk II, 2026-11-11), took the torch's place at the left
 * end of the back wall, so five stand left of the board. The fifteenth, Etene
 * (2026-11-27), mirrors Vector Horizon on the right of the door, by the prize
 * counter: the hall's one machine drawn in ink on paper instead of lit.
 *
 * A cabinet is a solid machine tile carrying an exit (`art` = the theme id
 * the renderer paints on its marquee). Face it and press A: the lines are
 * the pitch and the confirmation, and closing them starts the game.
 */
const COIN = 'INSERT COIN?'

/** A game cabinet, entered from the tile below it. */
function cabinet(id: string, label: string, lines: string[]): { tile: 'M'; ent: ExitDef } {
  return { tile: 'M', ent: { t: 'exit', id, to: { theme: id }, look: 'cabinet', art: id, label, side: 'down', lines: [...lines, COIN] } }
}

/** A game cabinet that leaves for a game on its own site, entered from the tile below it. */
function urlCabinet(id: string, label: string, url: string, lines: string[]): { tile: 'M'; ent: ExitDef } {
  return { tile: 'M', ent: { t: 'exit', id, to: { url }, look: 'cabinet', art: id, label, side: 'down', lines: [...lines, COIN] } }
}

export const ARCADE: MapDef = {
  id: 'arcade',
  name: 'THE ARCADE',
  kind: 'interior',
  track: 'indoor',
  rows: [
    '#############h###',
    '#A1234ZZBZZ56.78#',
    '#iiiii,,,,,ii,ii#',
    '#.,...........,.#',
    '#.,..I0NE9I...,.#',
    '#.,,,,iiii,,,,,.#',
    '#Y......,..v...S#',
    '#.nn....,.nnnn..#',
    '#Q..V...,...K..$#',
    '#...i.u.@...i.Y.#',
    '########d########',
  ],
  // Z: the board is five tiles wide; its wings stay solid.
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    d: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'arcade' } },
    $: { ent: { t: 'chest', id: 'arcade.chest', item: 'bits20' } },
    Q: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: HIGH_SCORE_SIGN.standing,
        alt: [
          { when: { view: 'iso' }, lines: ['HIGH SCORES - 1986\n1. ALM 482000\n2. MOS 410500\n3. BO 198400'] },
          { when: { flag: 'boss' }, lines: HIGH_SCORE_SIGN.struck },
        ],
      },
    },
    '1': cabinet('anotherworld', 'ANOTHER SHORE', [
      'ANOTHER SHORE. A STRANGER WAKES ON A LIVING ALIEN COAST. FIVE CHAPTERS TO GET HOME.',
      'RUN, CHARGE SHIELD OR BEAM, AND HUNT FIVE HIDDEN ECHOES. THE BEAST IS NEVER FAR BEHIND.',
    ]),
    '2': cabinet('voyagers2', 'SPACE VOYAGERS', [
      'REX & NOVA: SPACE VOYAGERS II. ONE SHIP, TWO SEATS, EIGHT SORTIES AGAINST THE FRANCHISE.',
      'FLY OR MAN THE TURRET. SNAP-SLIDE, PUNCH OVERDRIVE, AND HANG OUT ON THE DEEP DISH.',
    ]),
    '3': cabinet('breakout', 'SPACE PADDLE', [
      'SPACE PADDLE: THE ODYSSEY. FIVE SECTORS, CHAIN BRICKS, SPIN SHOTS AND KINETIC PARRIES.',
      'RIDE FEVER OVERDRIVE ALL THE WAY TO THE SOLAR MONOLITH.',
    ]),
    '4': cabinet('rtype', 'G-TYPE', [
      'G-TYPE. FOUR BIOMECHANICAL SECTORS, A TACTICAL FORCE POD AND A 3-TIER WAVE CANNON.',
      'DOCK THE POD FRONT OR REAR, OR SEND IT LOOSE AGAINST MULTI-PHASE BOSSES.',
    ]),
    '5': cabinet('invaders', 'SPACE INVADERS', [
      'SPACE INVADERS. FIFTY-FIVE MARCHING DOWN: DIVE BOMBERS, SHIELDED CRABS AND SPLITTERS.',
      'HOLD THE SCORCHED BUNKERS, RIDE FEVER, AND DROP THE COMMAND SHIP.',
    ]),
    // Invaders Mk II (2026-11-11), at the left end of the back wall where the torch hung.
    A: cabinet('invasive', 'INVASIVE', [
      'INVASIVE. THE SKY IS ONE LIVING ORGANISM, WITH ORGANS, TENDRILS AND A MITOSIS HEART.',
      'CHAIN SURGICAL CUTS, CHARGE THE PLASMA LANCE, AND KEEP THE TOWN WINDOWS LIT.',
    ]),
    '6': cabinet('starfox', 'STAR FOX', [
      'STAR FOX: OPERATION NIGHTLIGHT. FIVE SECTORS, SECRET WARP RINGS AND WINGMAN ASSISTS.',
      'BOOST, BRAKE, AND PARRY INCOMING FIRE WITH A BARREL ROLL.',
    ]),
    '7': cabinet('outrun', 'DRIVE TO THE MOUNTAINS', [
      "NOVA & REX'S DRIVE TO THE MOUNTAINS. DRIFT CORNERS, SLIPSTREAM RIVALS, CHASE RAIN AND AURORA.",
      'LEFT IS EASIER, RIGHT IS HIGHER AND HARDER. NOVA DRIVES; REX HOLDS THE PIZZA AND THE BANTER.',
    ]),
    '8': cabinet('russian', 'RUSSIAN BLOCK GAME', [
      'RUSSIAN BLOCK GAME. SRS WALL-KICKS, T-SPINS, HOLD AND FIVE PULSING STAGES.',
      'PLAY CLASSIC MARATHON FOR THE BOARD, 40L SPRINT, OR 2-MIN ULTRA.',
    ]),
    '9': cabinet('battery', 'NIGHT OF THE DEAD BATTERY', [
      'NIGHT OF THE DEAD BATTERY. THREE FRIENDS IN RABBIT SUITS, ONE DEAD CAR, ONE VERY CROOKED HOUSE.',
      'A POINT-AND-CLICK ADVENTURE WITH 30+ WILD ITEM GAGS AND SECRET DEEDS. TALK TO THE CAT.',
    ]),
    // Eventyrland's open instance (2026-10-05): the same game as the VIP hall's, on a page of its own, no account.
    E: {
      tile: 'M',
      ent: {
        t: 'exit', id: 'adventure', to: { url: 'https://adventure.phareim.no' }, look: 'cabinet', art: 'adventure', label: 'ADVENTURE', side: 'down',
        lines: [
          'ADVENTURE. EVENTYRLAND WITH THE DOOR OPEN: A FAIRY-TALE WORLD IN 3D, SHARED WITH WHOEVER ELSE WALKS IN. NO ACCOUNT. YOU DRAW A NAME AND GO.',
          'IT LIVES ON ITS OWN PAGE AND IS OPEN IN NORWAY ONLY. COME BACK ANY TIME.',
          COIN,
        ],
      },
    },
    // Not a theme: Nova & Rex: The Pizza Rescue is its own site, so the cabinet leaves for the URL (`look=wasteland`
    // opens its pixel look; `from=phareim` makes its title and pause panel offer ARCADE, the way back here).
    '0': {
      tile: 'M',
      ent: {
        t: 'exit', id: 'pizzarescue', to: { url: 'https://fighter.phareim.no/?look=wasteland&from=phareim' }, look: 'cabinet', art: 'pizzarescue', label: 'PIZZA RESCUE', side: 'down',
        lines: [
          'NOVA & REX: THE PIZZA RESCUE. THE GANGS OF NEO BOSTON WRECKED THE PIZZA SHOP AND TOOK THE COOK. SIX PARTS OF TOWN, A BOSS IN EACH.',
          'TWO BUTTONS: A PUNCHES, B KICKS. IT LIVES ON ITS OWN PAGE. PAUSE THERE AND PICK ARCADE TO WALK BACK IN HERE.',
          COIN,
        ],
      },
    },
    // The sequel, on a site of its own too: Nova's Solo Rescue (2026-10-13). `from=phareim` puts ARCADE, the way back
    // here, on its title and pause panel.
    N: {
      tile: 'M',
      ent: {
        t: 'exit', id: 'nova', to: { url: 'https://nova.phareim.no/?from=phareim' }, look: 'cabinet', art: 'nova', label: 'SOLO RESCUE', side: 'down',
        lines: [
          'NOVA\'S SOLO RESCUE. THE SEQUEL TO THE PIZZA RESCUE. GANGSTERS TOOK REX TO NEO YORK, AND NOVA GOES TO GET HIM BACK, ALONE. FOUR STAGES, A BOSS IN EACH.',
          'A PUNCHES, B KICKS, AND ON A FULL METER BOTH TOGETHER PLAY THE SOLO. IT LIVES ON ITS OWN PAGE. PAUSE THERE AND PICK ARCADE TO WALK BACK IN HERE.',
          COIN,
        ],
      },
    },
    // Vector Horizon (2026-10-28): Nova & Max in a DuranDuran Class fighter, a space shooter with a story, on a site of
    // its own; the machine stands by the door (`CABS.horizon` in render/exits.ts). Its testing dressing (tape, a TEST
    // card, a cone) came off on 2026-10-30. `from=phareim` puts ARCADE, the way back here, on the game.
    V: {
      tile: 'M',
      ent: {
        t: 'exit', id: 'horizon', to: { url: 'https://space.phareim.no/?from=phareim' }, look: 'cabinet', art: 'horizon', label: 'VECTOR HORIZON', side: 'down',
        lines: [
          'VECTOR HORIZON. NOVA & MAX IN SPACE, IN A DURANDURAN CLASS FIGHTER. ONE STICK FLIES, THE OTHER AIMS, AND EVERYTHING GLOWS.',
          'IT LIVES ON ITS OWN PAGE. PICK ARCADE THERE TO WALK BACK IN HERE.',
          COIN,
        ],
      },
    },
    // Etene (2026-11-27): a shoot-'em-up drawn like a Mœbius album, on game.phareim.no behind auth.phareim.no's sign-in. The
    // pale machine right of the door (`CABS.etene` and `eteneInk` in render/exits.ts); `from=phareim` puts "Back to the
    // arcade" on the game's sign-in card, title page and pause veil.
    K: {
      tile: 'M',
      ent: {
        t: 'exit', id: 'etene', to: { url: 'https://game.phareim.no/?from=phareim' }, look: 'cabinet', art: 'etene', label: 'ETENE', side: 'down',
        lines: [
          'ETENE. A FLIGHT IN DRAWINGS: A PILOT, HER DROID AND HER SAND-FOX IN A CREAM DELTA WING, OVER DESERTS, FORESTS AND SEAS. FIVE CHAPTERS, ALMOST NO WORDS.',
          'FOR SIGNED-IN READERS. IT LIVES ON ITS OWN PAGE. PAUSE THERE AND PICK BACK TO THE ARCADE TO WALK IN HERE AGAIN.',
          COIN,
        ],
      },
    },
    B: {
      tile: 'I',
      ent: {
        t: 'exit', id: 'leaderboard', to: { theme: 'leaderboard' }, look: 'board', label: 'HALL OF FAME', side: 'down',
        lines: [
          'HALL OF FAME. PODIUM TROPHIES FOR EVERY CABINET, PLUS THE ARCADE LEGEND OVERALL CROWN.',
          'STEP INTO THE TROPHY ROOM?',
        ],
      },
    },
    h: {
      tile: 'D',
      ent: { t: 'exit', id: 'hangar', to: { theme: 'hangar' }, look: 'door', label: 'HANGAR', side: 'down' },
    },
    v: {
      ent: {
        t: 'npc', id: 'vendor', look: 'vendor', dir: 'down',
        talk: [
          {
            when: { flag: 'item:prism' },
            lines: [
              'VENDOR: WELL, WELL! THE HERO WHO BROUGHT THE SUN BACK! STILL NO PLASTIC KEYCHAINS, THOUGH.',
              'VENDOR: YOUR REAL PRIZE IS THE ARCADE LEGEND CROWN ON THAT BOARD, OR NEW FLAIR IN THE HANGAR.',
            ],
          },
          {
            when: { flag: 'boss' },
            lines: [
              'VENDOR: THE KING IS OFF THE BOARD! HE HAD THE TOP THREE, AND NOBODY EVER SAW HIM PLAY.',
              'VENDOR: THAT LEAVES ROOM AT THE TOP. SCORES ON FOUR CABINETS UNLOCK A SHIP IN THE HANGAR, TOO.',
            ],
          },
          {
            lines: [
              'VENDOR: PRIZE COUNTER! NO TICKETS, NO PLASTIC FINGER TRAPS. ONLY GLORY ON THE PODIUM.',
              'VENDOR: POST SCORES ON FOUR CABINETS TO UNLOCK THE VANDAL IN THE HANGAR, THEN TEST-FIRE ITS CANNONS.',
              'VENDOR: STACK MEDALS ACROSS THE HALL AND THAT ARCADE LEGEND CROWN IS YOURS.',
            ],
          },
        ],
      },
    },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['HOUSE RULES:', 'NO FOOD NEAR THE CABINETS. NO SPILLS ON THE CARPET. NO RAGE QUITS. (PAUSE IF YOU MUST.)'],
        alt: {
          when: { view: 'iso' },
          lines: ['HOUSE RULES - 1986:', 'NO TAPE DECKS NEAR THE MONITORS. MAGNETS BEND THE SUNSET.'],
        },
      },
    },
    u: {
      ent: {
        t: 'npc', id: 'robot', look: 'robot', dir: 'left',
        talk: [
          {
            when: { notFlag: 'item:sword' },
            lines: [
              'ROBOT: BEEP. WELCOME TO THE ARCADE. FIFTEEN CABINETS. FREE PLAY. FRESHLY TUNED. BOOP.',
              'ROBOT: THE FOUR IN THE MIDDLE ARE THE LONG ONES: PIZZA RESCUE AND SOLO RESCUE.',
              'ROBOT: BESIDE THEM: ADVENTURE AND NIGHT OF THE DEAD BATTERY.',
              'ROBOT: THE BACK WALL RUNS HOT: FORCE PODS, WARP RINGS, DRIFT TURBOS, T-SPINS, SOLAR MONOLITH.',
              'ROBOT: THE ONE LEFT OF THE DOOR IS VECTOR HORIZON. SPACE, LASERS, DRAMA. BOOP.',
              'ROBOT: THE PALE ONE ON THE OTHER SIDE IS ETENE. IT IS NOT LIT. IT IS DRAWN. I DO NOT UNDERSTAND ART. BEEP.',
              'ROBOT: FACE A CABINET, PRESS {A}. CHASE PODIUMS AND THE CROWN ON THE BACK BOARD.',
              'ROBOT: THE HANGAR DOOR OPENS THE 3D SHIP BAY: ORBIT YOUR CRAFT, TEST CANNONS, CHECK RANKS.',
              'ROBOT: THE KIDS\' GAMES MOVED NEXT DOOR, TO THE VIP HALL. ACCOUNT HOLDERS ONLY.',
            ],
          },
          { when: { notFlag: 'item:disc' }, lines: ['ROBOT: BEEP. THE KING HAS NEVER PLAYED A SINGLE CABINET. NOT EVEN ONE T-SPIN. SUSPICIOUS. BOOP.'] },
          { when: { notFlag: 'boss' }, lines: ['ROBOT: THE KING TOOK THE SUN. THE ARCADE KEEPS THE NEON ON ITSELF. TRY THE SOLAR MONOLITH FOR WARMTH. BEEP.'] },
          { lines: ['ROBOT: NEW HIGH SCORE DETECTED. INITIALS: YOU. NEXT OBJECTIVE: CLAIM THE ARCADE LEGEND CROWN. BOOP.'] },
        ],
      },
    },
  },
}

/**
 * The VIP hall, next door to the arcade on its north side. Ulrikke's games
 * stand along the back wall (Mini World and Lag Din Figur moved out of the
 * arcade 2026-09-29, Eventyrland came in the same day) and a bar takes the
 * right-hand corner, with a bartender behind it and a shelf of bottles. The
 * room is dim on purpose: a mirror ball throws four coloured spots over the
 * dance floor and neon glows on the walls. The door in the town is roped off
 * until the visitor is logged in on auth.phareim.no; a guard stands beside
 * it. 17×11, like the arcade.
 */
export const VIP: MapDef = {
  id: 'vip',
  name: 'THE VIP HALL',
  kind: 'interior',
  track: 'indoor',
  ambient: 'dim',
  rows: [
    '#################',
    '#t1.2.3.4.Sqqqqq#',
    '#.i.i.i.i.n..W..#',
    '#.........nnnnnn#',
    '#..........i.i.i#',
    '#Y...fffffff...Y#',
    '#....fffffff....#',
    '#....fffffff....#',
    '#Y...fffffff...Y#',
    '#t......@......t#',
    '########d########',
  ],
  props: [
    { kind: 'discoball', x: 8.5, y: 4.2, w: 3, h: 2.3 },
    { kind: 'glow', x: 13.5, y: 1.6, w: 4.5, tone: 'pink' },
    { kind: 'glow', x: 4, y: 1.5, w: 5, tone: 'cyan' },
    { kind: 'glow', x: 1.2, y: 9, w: 3.5, tone: 'violet' },
    { kind: 'glow', x: 15.3, y: 9, w: 3.5, tone: 'gold' },
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    d: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'vip' } },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['THE VIP HALL. FOR PEOPLE WITH AN ACCOUNT.', 'THE GUARD OUTSIDE LET YOU IN, SO YOU ARE ON THE LIST.', 'ULRIKKE\'S GAMES ON THE LEFT. THE BAR IS ON THE RIGHT.'],
        alt: {
          when: { view: 'iso' },
          lines: ['THE VIP BAR - 1986. TAB STILL OPEN UNDER "BO (VAN OUTSIDE)".', 'DRINK OF THE NIGHT: THE CASSETTE REWIND. SERVED BACKWARDS.'],
        },
      },
    },
    W: {
      ent: {
        t: 'npc', id: 'bartender', look: 'barmaid', dir: 'down',
        talk: [
          {
            when: { flags: ['pw.done', 'item:prism'] },
            lines: [
              'BARTENDER: THE SUN SETS AND THE WOODS ARE QUIET! POURING THE B-SIDE SPECIAL, ON THE HOUSE.',
              'BARTENDER: TWO LAYERS, WARM ON TOP AND COOL UNDERNEATH. DO NOT ASK HOW IT STAYS SEPARATE.',
            ],
          },
          {
            when: { flag: 'boss' },
            lines: [
              'BARTENDER: WELL, LOOK WHO IT IS. THE ONE WHO PUT THE KING IN HIS PLACE!',
              'BARTENDER: THE LAST HIT IS ON THE HOUSE: SUN IN A GLASS. IT IS WARM AND IT GLOWS. DO NOT ASK WHAT IS IN IT.',
            ],
          },
          {
            lines: [
              'BARTENDER: WELCOME TO THE VIP BAR, HONEY! WHAT CAN I GET YOU?',
              'BARTENDER: TODAY: THE LASER SUNSET, THE GLITCHY MOJITO, AND THE LAG SPIKE (IT ARRIVES LATE).',
              'BARTENDER: PLUS THE EXTRA LIFE. IT FIZZES AND TASTES LIKE MUSHROOM.',
              'BARTENDER: ALL ON THE HOUSE. THE COLOURS ARE NOT NATURAL. THEY ARE BETTER.',
            ],
          },
        ],
      },
    },
    '1': cabinet('miniworld', 'MINI WORLD', [
      'MINI WORLD. ULRIKKE, AGE SEVEN, DESIGNED IT: A SUNNY TOWN OF BLOCKS. MAKE YOUR PEOPLE, DRESS THEM UP, DO UP YOUR HOUSE.',
      'OBBY TOWER, STAR HUNT, FASHION SHOW. WIN BITS, THE SAME BITS YOU FIND OUT HERE. THE ONLY CABINET WITH NO MONSTERS IN IT.',
    ]),
    '2': cabinet('figur', 'LAG DIN FIGUR', [
      'LAG DIN FIGUR. ULRIKKE MADE THIS ONE TOO: MAKE A FIGURE, THEN SEE IT AS MINECRAFT, ROBLOX, TOCA BOCA OR AVATAR WORLD WOULD DRAW IT.',
      'DRAW YOUR OWN CLOTHES. ASK PIP FOR HELP. FREE, NO ADS. THE FIGURE YOU MAKE WALKS OUT HERE AS YOU.',
    ]),
    '3': {
      tile: 'M',
      ent: {
        t: 'exit', id: 'eventyrland', to: { url: 'https://eventyrland.phareim.no' }, look: 'cabinet', art: 'eventyrland', label: 'EVENTYRLAND', side: 'down',
        lines: [
          'EVENTYRLAND. A FAIRY-TALE ADVENTURE IN 3D: A PRINCESS, A VILLAGE, A TRAIN THAT RUNS ON TIME, AND FRIENDS TO MEET IN ONE SHARED WORLD.',
          'IT LIVES ON ITS OWN PAGE, SO THIS ONE OPENS A NEW WORLD. COME BACK ANY TIME.',
          COIN,
        ],
      },
    },
    // Supermusene (2026-10-21): Tilda and Teo, two mice in capes, rescue their parents from a spoilt cat, in a paper
    // and matchbox world, on a page of its own.
    '4': {
      tile: 'M',
      ent: {
        t: 'exit', id: 'maileg', to: { url: 'https://maileg.phareim.no/?from=phareim' }, look: 'cabinet', art: 'maileg', label: 'SUPERMUSENE', side: 'down',
        lines: [
          'SUPERMUSENE. TWO LITTLE MICE IN CAPES, A BIG SISTER AND HER LITTLE BROTHER, SET OUT TO SAVE MAMMA AND PAPPA FROM A SPOILT CAT.',
          'SHE LIFTS THINGS WITH HER MIND AND GROWS FLOWERS. HE IS SUPER STRONG AND SUPER FAST. A WORLD OF PAPER AND MATCHBOXES ON ITS OWN PAGE.',
          COIN,
        ],
      },
    },
  },
}

/**
 * Petter's house, half home and half workshop: three terminals on the back
 * wall that open his profiles, the red NEW GAME machine beside them (the only
 * way to start the quest over, moved here from the pause menu 2026-09-26),
 * the login console by the aquarium (Sleeper, his server, standing in the
 * corner: it opens the shell's account panel for auth.phareim.no),
 * Petter by his desk and its glowing monitor,
 * bookshelves in both back corners, a sofa facing the rug, an aquarium,
 * a patterned rug, potted plants, a framed print on the wall and a toy chest. No email
 * address, on purpose (decided 2026-09-07). 15×10.
 */
/** A terminal on the back wall, used from the tile below it. */
function terminal(id: string, label: string, url: string, lines: string[]): { tile: 'M'; ent: ExitDef } {
  return { tile: 'M', ent: { t: 'exit', id, to: { url }, look: 'terminal', art: id, label, side: 'down', lines } }
}

export const HOME: MapDef = {
  id: 'home',
  name: "PETTER'S HOUSE",
  kind: 'interior',
  track: 'indoor',
  rows: [
    '###S###########',
    '#[[.1..2..3.4[#',
    '#.............#',
    '#wwp..(((.~~.5#',
    '#....fffff....#',
    '#....fffff....#',
    '#Y...fffff...Y#',
    '#............$#',
    '#t.....@.....t#',
    '#######d#######',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    d: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'home' } },
    '1': terminal('linkedin', 'LINKEDIN', 'https://www.linkedin.com/in/phareim', [
      'LINKEDIN: PETTER HAREIM. THE WORK, PAST AND PRESENT.',
      'OPEN IT?',
    ]),
    '2': terminal('github', 'GITHUB', 'https://github.com/phareim', [
      'GITHUB: PHAREIM. CODE, SIDE PROJECTS AND EXPERIMENTS.',
      'OPEN IT?',
    ]),
    '3': terminal('bluesky', 'BLUESKY', 'https://bsky.app/profile/phareim.no', [
      'BLUESKY: PHAREIM.NO. SHORT POSTS, NOW AND THEN.',
      'OPEN IT?',
    ]),
    // Its lines close into the shell's yes/no question (the engine's `startOver` event).
    '4': {
      tile: 'M',
      ent: {
        t: 'exit', id: 'newgame', to: { reset: true }, look: 'cabinet', art: 'newgame', label: 'NEW GAME', side: 'down',
        lines: [
          'NEW GAME. WIPES YOUR QUEST: ITEMS, HEARTS, BITS, FRIENDS. HERE AND ON YOUR PILOT. YOUR BEST TIME STAYS.',
          'START OVER? PRESS {A}.',
        ],
      },
    },
    // The login console: A opens the account panel (the engine's `panel` event); it leaves nothing.
    '5': {
      tile: 'M',
      ent: { t: 'exit', id: 'login', to: { panel: 'account' }, look: 'console', label: 'LOGIN', side: 'down' },
    },
    S: {
      tile: '^',
      ent: {
        t: 'sign',
        lines: ['A FRAMED PRINT: THE NEON COAST AT NIGHT, THE SUN STUCK ON THE HORIZON.'],
        alt: {
          when: { view: 'iso' },
          lines: ['A FRAMED PRINT: THE NEON COAST, THE SUN ON ITS WAY DOWN.', '(THE PAINT IS NOT QUITE DRY.)'],
        },
      },
    },
    p: {
      ent: {
        t: 'npc', id: 'petter', look: 'petter', dir: 'left',
        talk: [
          {
            when: { flags: ['book.complete'], not: ['said.petter.book'] }, set: 'said.petter.book',
            lines: ['PETTER: THIRTY OUT OF THIRTY IN THE MONSTER BOOK? YOU EVEN FOUND THE ONES I FORGOT I DREW.'],
          },
          {
            when: { flags: ['moves.mastered'], not: ['said.petter.moves'] }, set: 'said.petter.moves',
            lines: ['PETTER: YOU MASTERED ALL NINE BLADE MOVES? EVEN I ONLY LAND TEMPEST BY ACCIDENT.'],
          },
          {
            when: { flags: ['pw.done', 'item:prism'] },
            lines: [
              'PETTER: THE SUN SETS AGAIN AND THE PAPERWOOD IS QUIET. YOU ACTUALLY SAW ALL OF IT.',
              'PETTER: THANKS FOR WALKING ROUND MY LITTLE TOWN, BOTH SIDES OF THE TAPE.',
            ],
          },
          {
            when: { flag: 'pw.done' },
            lines: ['PETTER: YOU WENT ALL THE WAY UNDER THE PAPERWOOD? NOT MANY MAKE IT PAST THE FOURTH TRACK.'],
          },
          { when: { flag: 'item:prism' }, lines: ['PETTER: YOU ACTUALLY FINISHED IT! THANKS FOR WALKING ROUND MY LITTLE TOWN.'] },
          {
            when: { flags: ['item:cassette'], not: ['said.petter.sideb'] }, set: 'said.petter.sideb',
            lines: ['PETTER: OH, YOU FOUND THE B-SIDE! TRY FLIPPING IT IN HERE. MY WALL PRINT STILL REMEMBERS.'],
          },
          {
            lines: [
              "PETTER: OH, HI! I'M PETTER HAREIM. WELCOME TO MY LITTLE TOWN.",
              'PETTER: FATHER, HUSBAND, GEEK, ASPIRING GOOD GUY.',
              'PETTER: HELP FOLKS. WRITE CODE. BUILD THINGS.',
              "PETTER: I'M ON LINKEDIN, GITHUB AND BLUESKY. THE TERMINALS ON THE WALL WILL TAKE YOU THERE.",
              'PETTER: THE RED MACHINE BY THE TERMINALS STARTS YOUR QUEST OVER. ONLY IF YOU MEAN IT.',
              'PETTER: THE TALL ONE BY THE FISH IS SLEEPER, MY SERVER. LOG IN THERE, IF YOU HAVE AN ACCOUNT.',
            ],
          },
        ],
      },
    },
  },
}

/**
 * The town library, beside Petter's house on the north side of the square:
 * bookshelves along the back wall, warm reading lamps, two velvet sofas over
 * patterned rugs, and four stations:
 * - A Young Lady's Primer (illuminated book lectern, left: a-young-ladys-primer.phareim.no);
 * - Tegneboka (a painter's easel with a sketchbook that draws itself, between the lectern and the globe:
 *   draw.phareim.no; the blocked tiles beside it hold its paints);
 * - Carmen's Atlas (a big magical spinning Earth globe with drifting clouds and an
 *   orbiting Moon in the middle of the room: direct access to #carmen);
 * - Dyrewow (a wide wooden table with a big open illustrated animal book and tiny
 *   animals walking around on the tabletop: dyrewow.phareim.no).
 * 17×11, matching the arcade and the VIP hall.
 */
export const LIBRARY: MapDef = {
  id: 'library',
  name: 'THE LIBRARY',
  kind: 'interior',
  track: 'indoor',
  ambient: 'library',
  rows: [
    '###^#########^###',
    '#[[.t[[.S.[[t.[[#',
    '#...............#',
    '#......fff..ZZZ.#',
    '#.P.ZEZfGf..ZAZ.#',
    '#......fff......#',
    '#...............#',
    '#Y.(((.....(((.Y#',
    '#..fff.....fff..#',
    '#t......@......t#',
    '########d########',
  ],
  props: [
    { kind: 'glow', x: 2.5, y: 4, w: 3.4, tone: 'amber' },
    { kind: 'glow', x: 5.5, y: 4.2, w: 3.4, tone: 'cream' },
    { kind: 'glow', x: 8.5, y: 4, w: 4.5, tone: 'cyan' },
    { kind: 'glow', x: 13.5, y: 4, w: 4.2, tone: 'gold' },
    { kind: 'glow', x: 4.5, y: 7.8, w: 3.6, tone: 'amber' },
    { kind: 'glow', x: 12.5, y: 7.8, w: 3.6, tone: 'amber' },
  ],
  decals: [
    { x: 8.5, y: 0.3, text: 'LIBRARY', tone: 'amber', scale: 1, align: 'center' },
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    d: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'library' } },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: [
          'THE PHAREIM LIBRARY. QUIET VOICES, CURIOUS MINDS.',
          "LEFT: A YOUNG LADY'S PRIMER AND THE MAGIC SKETCHBOOK.   CENTER: CARMEN'S ATLAS.   RIGHT: DYREWOW.",
        ],
        alt: {
          when: { view: 'iso' },
          lines: [
            'THE PHAREIM LIBRARY. QUIET VOICES, CURIOUS MINDS.',
            '(A LOAN CARD. MOSSA, AGE 19: LOCKS, AND HOW THEY THINK. DUE BACK ON THURSDAY.)',
          ],
        },
      },
    },
    P: {
      tile: 'Z',
      ent: {
        t: 'exit',
        id: 'primer',
        to: { url: 'https://a-young-ladys-primer.phareim.no/?from=phareim' },
        look: 'lectern',
        label: "A YOUNG LADY'S PRIMER",
        side: 'down',
        lines: [
          "A YOUNG LADY'S PRIMER. ILLUSTRATED FIELD BOOKS SIDE BY SIDE: VARDE AND CARMEN'S ATLAS.",
          'DRAW, LISTEN AND EXPLORE THE WORLD ON ITS OWN PAGE. OPEN THE SHELF?',
        ],
      },
    },
    E: {
      tile: 'Z',
      ent: {
        t: 'exit',
        id: 'draw',
        to: { url: 'https://draw.phareim.no/?from=phareim' },
        look: 'easel',
        label: 'THE MAGIC SKETCHBOOK',
        side: 'down',
        lines: [
          'THE MAGIC SKETCHBOOK. INK THAT LIVES, WATERCOLOUR THAT FLOWS. PULL THE LAMP CORD AND IT IS NIGHT. WAKE WHAT YOU HAVE DRAWN!',
          'IN NORWEGIAN, ON ITS OWN PAGE. PICK UP THE BRUSH?',
        ],
      },
    },
    G: {
      tile: 'Z',
      ent: {
        t: 'exit',
        id: 'carmen',
        to: { url: 'https://a-young-ladys-primer.phareim.no/?from=phareim#carmen' },
        look: 'globe',
        label: "CARMEN'S ATLAS",
        side: 'down',
        lines: [
          "CARMEN'S ATLAS. A SPINNING 3D WORLD IN REAL TIME: LIVE FLIGHTS, NORWEGIAN SHIPS, WEATHER, COUNTRIES AND ANIMALS.",
          "DIRECT TO THE ATLAS IN A YOUNG LADY'S PRIMER. SPIN THE GLOBE?",
        ],
      },
    },
    A: {
      tile: 'Z',
      ent: {
        t: 'exit',
        id: 'dyrewow',
        to: { url: 'https://dyrewow.phareim.no/?from=phareim' },
        look: 'booktable',
        label: 'DYREWOW',
        side: 'down',
        lines: [
          'DYREWOW. AN ANIMAL BOOK MADE WITH A SEVEN-YEAR-OLD: ANIMAL OF THE DAY, A HAMSTER CLOCK, CALM GAMES AND A DRAWING SCHOOL.',
          'IN NORWEGIAN, ON ITS OWN PAGE. OPEN THE BOOK?',
        ],
      },
    },
  },
}

/**
 * The Night Market's second arcade hall ("ARCADE II", 2026-12-26), east of the
 * Night Market Shop across the bazaar plaza. Houses the eleven live games Petter
 * built on their own addresses that do not sit in the main arcade or VIP hall:
 * five headliners on the center island (Neon West, Ultra Møtråid, Commodore 64
 * straight ahead of the door, Drive, Ringfall 2089) and six deep cuts along the
 * back wall (Silk Slap!, Legacy, Carmens Eventyr, Ganymede, La Portee, Blue),
 * tended by Keeper Miko behind the corner counter. 17×11, dim bazaar night glow.
 */
export const NIGHT_ARCADE: MapDef = {
  id: 'nightarcade',
  name: 'ARCADE II',
  kind: 'interior',
  track: 'indoor',
  ambient: 'dim',
  rows: [
    '#################',
    '#t1.2.3.S.4.5.6t#',
    '#.i.i.i,,,i.i.i.#',
    '#,,,,,,,,,,,,,,,#',
    '#,.............,#',
    '#,...I7890VI...,#',
    '#,....iiiii....,#',
    '#,(((.,,,,,..k.,#',
    '#Yfff.,,,,,.nnnY#',
    '#t......@....i.t#',
    '########d########',
  ],
  props: [
    { kind: 'glow', x: 8.5, y: 1.5, w: 4.8, tone: 'cyan' },
    { kind: 'glow', x: 3.5, y: 1.6, w: 3.8, tone: 'pink' },
    { kind: 'glow', x: 13.5, y: 1.6, w: 3.8, tone: 'amber' },
    { kind: 'glow', x: 8.5, y: 5.5, w: 5.2, tone: 'violet' },
    { kind: 'glow', x: 13.5, y: 7.8, w: 3.2, tone: 'gold' },
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    d: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'nightarcade' } },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: [
          'ARCADE II - NIGHT MARKET. ELEVEN CABINETS FROM BEYOND TOWN.',
          'ISLAND: NEON WEST, ULTRA MØTRÅID, C64, DRIVE, RINGFALL. BACK: SIX GEMS.',
        ],
        alt: {
          when: { view: 'iso' },
          lines: [
            'NIGHT MARKET ANNEX - 1986. ONE COMMODORE 64 AND TEN EMPTY PLUGS.',
            '(TAPED TO THE C64: DO NOT OVERWRITE SIDE B. HIGH SCORES INSIDE. - B.)',
          ],
        },
      },
    },
    // Back wall: six deep cuts (all eleven ARCADE II cabinets carry ?from=phareim + phareim:home frame support)
    '1': urlCabinet('fantasy', 'SILK SLAP!', 'https://fantasy.phareim.no/?from=phareim', [
      'SILK SLAP! A 2D FIGHTER WITH SIX FIGHTERS, THREE STAGES AND TEA DEBT.',
      'SETTLE THE TAB ON ITS OWN PAGE. MIND THE FANS.',
    ]),
    '2': urlCabinet('legacy', 'LEGACY', 'https://legacy.phareim.no/?from=phareim', [
      'LEGACY. THE ANCIENT WOOD: A SHARED TEXT ADVENTURE THAT REMEMBERS YOU.',
      'TYPE YOUR WAY INTO THE WOODS ON ITS OWN PAGE.',
    ]),
    '3': urlCabinet('carmen3d', 'CARMENS EVENTYR', 'https://carmen.phareim.no/?from=phareim', [
      'CARMENS EVENTYR. LINELESS 3D THIEF AND PARKOUR ACROSS BRIGHT ROOFTOPS.',
      'LEAP, SNEAK AND PULL THE HEIST ON ITS OWN PAGE.',
    ]),
    '4': urlCabinet('ganymede', 'GANYMEDE', 'https://ganymede.phareim.no/?from=phareim', [
      "GANYMEDE. A COZY HEX-GLOBE 4X OF MOSS, TENTS AND MUSIC ON JUPITER'S MOON.",
      'BUILD A CAMP UNDER THE ICE SKY ON ITS OWN PAGE.',
    ]),
    '5': urlCabinet('terraform', 'LA PORTEE', 'https://terraform.phareim.no/?from=phareim', [
      'LA PORTEE. WORDLESS BANDE-DESSINEE STRATEGY ON GANYMEDE, INK ON PAPER.',
      'CHART THE MOON WITHOUT A SINGLE WORD ON ITS OWN PAGE.',
    ]),
    '6': urlCabinet('blue', 'BLUE', 'https://blue.phareim.no/?from=phareim', [
      'BLUE. FAST 3D ARCADE COMET-LOOPING ACROSS TINY SPINNING PLANETS.',
      'SKIM THE HORIZON AND CHAIN YOUR LOOPS ON ITS OWN PAGE.',
    ]),
    // Center island: five headliners (Commodore 64 in the door's own column)
    '7': urlCabinet('vestland', 'NEON WEST', 'https://vestland.phareim.no/?from=phareim', [
      'NEON WEST. A 3D CASSETTE-COWBOY ARPG OUT ON THE FRONTIER. STEAM AND SYNTHS.',
      'SLING SPELLS AND REVOLVERS ON ITS OWN PAGE.',
    ]),
    '8': urlCabinet('metroid', 'ULTRA MØTRÅID', 'https://metroid.phareim.no/?from=phareim', [
      'ULTRA MØTRÅID. A 2D METROIDVANIA TRILOGY STARRING KIRA VIX. DEEP CAVERNS.',
      'IT LIVES ON ITS OWN PAGE. PICK ARCADE THERE TO WALK BACK IN HERE.',
    ]),
    '9': urlCabinet('c64', 'COMMODORE 64', 'https://c64.phareim.no/?from=phareim', [
      'COMMODORE 64. PIXEL-PERFECT BREADBIN WITH BASIC V2, 1541 DOS AND 6581 SID.',
      'FIVE PLAYABLE GAMES ON ITS OWN PAGE. LOAD "*",8,1. READY.',
    ]),
    '0': urlCabinet('drive', 'DRIVE', 'https://drive.phareim.no/?from=phareim', [
      'DRIVE. REAL-WORLD 3D STREETS FROM LIVE MAPS: REALISM, SYNTHWAVE, BLUEPRINT.',
      'CRUISE ANY TOWN ON ITS OWN PAGE. MIND THE CORNERS.',
    ]),
    V: urlCabinet('war', 'RINGFALL 2089', 'https://war.phareim.no/?from=phareim', [
      'RINGFALL 2089. RETRO-MANGA 3D MECH-TANK ACTION ON AN INKED EARTH GLOBE.',
      'ANEGO VS THE CORONA SHOGUNATE ON ITS OWN PAGE. LOCK ON AND FIRE.',
    ]),
    k: {
      ent: {
        t: 'npc',
        id: 'miko',
        look: 'vendor',
        dir: 'down',
        talk: [
          {
            when: { flags: ['pw.done', 'item:prism'] },
            lines: [
              'MIKO: THE SUN SETS AGAIN AND THE WOODS WENT QUIET. EVEN THE C64 TAPE DECK STOPPED HISSING.',
              'MIKO: ELEVEN CABINETS, FREE PLAY ALL NIGHT. YOU EARNED A STOOL.',
            ],
          },
          {
            when: { flag: 'item:prism' },
            lines: [
              'MIKO: THE SUN IS BACK, YET WE KEPT THE LANTERNS LIT. TUBES GLOW BETTER HERE.',
              'MIKO: ELEVEN CABINETS, ALL HUMMING. PULL UP A STOOL. FREE PLAY, ALL NIGHT.',
            ],
          },
          {
            when: { flag: 'boss' },
            lines: [
              'MIKO: HEARD YOU UNPLUGGED THE STATIC KING. EVERY SCREEN STOPPED HUMMING.',
              'MIKO: CELEBRATE ON RINGFALL OR ULTRA MØTRÅID. NOT A SPECK OF SNOW NOW.',
            ],
          },
          {
            lines: [
              'MIKO: WELCOME TO ARCADE II! TOWN RAN OUT OF FLOOR, SO WE OPENED OUT HERE.',
              'MIKO: MIDDLE ROW: NEON WEST, ULTRA MØTRÅID, C64, DRIVE AND RINGFALL 2089.',
              'MIKO: BACK WALL: SILK SLAP!, LEGACY, CARMENS EVENTYR, GANYMEDE, LA PORTEE, BLUE.',
              'MIKO: TELL THAT ROBOT IN TOWN WE HAVE A REAL C64. FACE ANY MACHINE AND PRESS {A}.',
            ],
          },
        ],
      },
    },
  },
}
