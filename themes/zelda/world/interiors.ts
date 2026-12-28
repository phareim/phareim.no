/**
 * Small single-room maps entered through overworld doors: the Keeper's hut,
 * the Night Market shop and the cave behind the cracked lake cliff. The
 * town's rooms (the arcade, Petter's house) are in town.ts.
 */
import type { MapDef } from '../types'

export const HUT: MapDef = {
  id: 'hut',
  name: "KEEPER'S HUT",
  kind: 'interior',
  look: 'hut',
  track: 'indoor',
  rows: [
    '############',
    '#nn.t.,S.M.#',
    '#nn...,....#',
    '#.....,..nn#',
    '#o.y..,..nn#',
    '#....a,....#',
    '#t....,...o#',
    '#o....@...t#',
    '######D#####',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'hut' } },
    a: { ent: { t: 'npc', id: 'then.hut.alma', look: 'alma', dir: 'down', ghost: true, talk: [] } },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['A SUN PRISM DIAGRAM PINNED TO THE WALL.', 'THE HORIZON LINE IS CIRCLED THREE TIMES IN CHALK.'],
        alt: {
          when: { view: 'iso' },
          lines: ['A NOTE IN SHARP HANDWRITING: LEFT MY SPARE BLADE IN THE CHEST OUTSIDE.', 'KEEP IT DRY. WE WILL BE BACK BY DAWN. - A.'],
        },
      },
    },
    y: {
      ent: {
        t: 'npc', id: 'hutcat', look: 'cat', dir: 'down',
        talk: [{ lines: ["(THE KEEPER'S CAT OPENS ONE EYE, THEN THE OTHER. MRRP.)"] }],
      },
    },
  },
}

export const SHOP: MapDef = {
  id: 'shop',
  name: 'NIGHT MARKET SHOP',
  kind: 'interior',
  track: 'indoor',
  rows: [
    '##############',
    '#M..M....M..M#',
    '#......v.....#',
    '#nn1nn2nn3nnn#',
    '#............#',
    '#..,,,,,,,,..#',
    '#..,......,..#',
    '#o.,......,.o#',
    '#..,,,,@,,,..#',
    '#######D######',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'shop' } },
    v: {
      ent: {
        t: 'npc', id: 'vendor', look: 'vendor', dir: 'down',
        talk: [
          { when: { flags: ['ny.done'], not: ['said.vendor.year'] }, set: 'said.vendor.year', lines: ['VENDOR: HAPPY NEW YEAR. EVERYTHING IS LAST YEAR\'S PRICE.'] },
          { when: { flags: ['item:prism'], not: ['said.vendor.night'] }, set: 'said.vendor.night', lines: ['VENDOR: THE SIGN IS TRUE AT LAST. HALF THE MARKET WENT TO BED. HALF PRICE ON NOTHING.'] },
          { lines: ['VENDOR: WELCOME, NIGHT OWL. FACE AN ITEM ON THE COUNTER. {A} BUYS IT.'] },
        ],
      },
    },
    '1': { tile: 'n', ent: { t: 'shop', id: 'shop.bombs', item: 'bombs5', price: 15 } },
    '2': { tile: 'n', ent: { t: 'shop', id: 'shop.heart', item: 'heart', price: 10 } },
    '3': { tile: 'n', ent: { t: 'shop', id: 'shop.piece', item: 'heartPiece', price: 100, once: true } },
  },
}

export const CAVE: MapDef = {
  id: 'cave',
  name: 'LAKESIDE CAVE',
  kind: 'interior',
  look: 'cave',
  track: 'indoor',
  cells: { '0,0': { dark: true } },
  // Round the pillars and up to the chest: somebody goes before him.
  ahead: {
    way: [{ x: 6.5, y: 7.5 }, { x: 8.5, y: 5.5 }, { x: 8.5, y: 4.5 }, { x: 10.5, y: 4.5 }, { x: 10.5, y: 2.5 }],
    when: { flags: ['item:cassette'], not: ['chest:cave.sideb'] },
  },
  rows: [
    '##############',
    '##....##..6.##',
    '#.a.....□□□□.#',
    '#...o....o...#',
    '#.....II...a.#',
    '#.....5......#',
    '#.o.........o#',
    '#............#',
    '##....@....###',
    '######D#######',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'overworld', entry: 'cave' } },
    '5': { ent: { t: 'item', id: 'cave.piece', item: 'heartPiece' } },
    '6': { ent: { t: 'chest', id: 'cave.sideb', item: 'bits50' } },
    a: { ent: { t: 'enemy', kind: 'bat' } },
  },
}

// ---------------------------------------------------------------------------
// The Wildwood
// ---------------------------------------------------------------------------

/** Whom her waffle is for. */
const THE_GIRL = [
  'MOSSA: A GIRL HIDES IN THE BRAMBLES, PAST THE BOULDERS BY THE CAMP. SHE TAKES MY WAFFLES.',
  "MOSSA: SHE'S FRIGHTENED OF EVERYONE. TAKE HER THIS ONE, FROM ME.",
]

export const MOSSA: MapDef = {
  id: 'mossa',
  name: "MOSSA'S COTTAGE",
  kind: 'interior',
  track: 'indoor',
  rows: [
    '############',
    '#Y.n1.t.[[S#',
    '#..........#',
    '#.o...m..(.#',
    '#......ff..#',
    '#.Y.a..bf.o#',
    '#t...,....t#',
    '#o...@.....#',
    '#####D######',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'wildwood', entry: 'mossa' } },
    a: { ent: { t: 'npc', id: 'then.mossa.alma', look: 'alma', dir: 'right', ghost: true, talk: [] } },
    b: { tile: 'f', ent: { t: 'npc', id: 'then.mossa.young', look: 'mossa19', dir: 'left', ghost: true, talk: [] } },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['A PHOTOGRAPH OF FIVE PEOPLE BY A VAN.', 'THE EDGES ARE CURLING FROM FORTY YEARS OF WAFFLE STEAM.'],
        alt: {
          when: { view: 'iso' },
          lines: ["A CLOCKMAKER'S LEDGER, INK STILL WET:", 'FIVE GOING NORTH AT DUSK. BRING THE GOOD BOOTS. - M.'],
        },
      },
    },
    m: {
      ent: {
        t: 'npc', id: 'mossa', look: 'mossa', dir: 'down',
        // Once all her gifts and Alma's meeting are done, she steps outside with Alma for the dusk practice (`engine/dusk.ts`).
        hide: { flags: ['item:prism', 'pw.done', 'pw.home', 'pw.alma.met', 'got:mossa:waffle', 'got:mossa:heartPiece'], hour: [0, 60] },
        // Her two gifts first, whatever else has happened (she comes home from the Paperwood with the rest of it still to
        // give); then her sister; then the glowshrooms she asks for. What she says of the wood is said once each.
        talk: [
          {
            when: { flags: ['pw.done'], not: ['got:mossa:waffle'] },
            lines: ['MOSSA: YOU AGAIN. BY THE FRONT DOOR, THIS TIME. SIT.', ...THE_GIRL],
            give: 'waffle',
          },
          {
            when: { notFlag: 'got:mossa:waffle' },
            lines: ['MOSSA: OH! A VISITOR. YOU CUT THROUGH MY THICKET? WELL, IT GROWS BACK.', ...THE_GIRL],
            give: 'waffle',
          },
          {
            when: { flags: ['took:ww.shroom1', 'took:ww.shroom2', 'took:ww.shroom3'], not: ['got:mossa:heartPiece'] },
            lines: ['MOSSA: ALL THREE GLOWSHROOMS! OH, YOU DEAR.', 'MOSSA: HERE, SOMETHING I FOUND IN THE MOSS YEARS AGO. IT BEATS LIKE A HEART.'],
            give: 'heartPiece',
          },
          // (No `give`: the watch lies on the table, since two heart pieces of hers would share a flag.)
          {
            when: { flags: ['pw.done'], not: ['pw.home'] }, set: 'pw.home',
            lines: [
              "MOSSA: SHE'S TWENTY-FOUR, AND SHE'S TELLING ME HOW TO HOLD A SWORD.",
              "MOSSA: I'VE HAD FORTY YEARS TO PRACTISE, DEAR. I LET HER WIN THE FIRST ONE.",
              "MOSSA: THAT ON THE TABLE WAS FATHER'S. IT KEEPS TIME. YOU HAVE IT.",
            ],
          },
          // The girl the waffle was for, at the hero's heels.
          {
            when: { flags: ['luna', 'got:mossa:waffle'], not: ['luna.home', 'said.mossa.luna'] }, set: 'said.mossa.luna',
            lines: [
              'MOSSA: SO YOU ARE THE ONE. SIT. NOT BY THE WINDOW. THAT IS WHERE THEY COOL.',
              '(LUNA LOOKS AT THE WAFFLE IRON FOR A LONG TIME.)',
              'LUNA: IT USED TO BE SOMETHING ELSE.',
              'MOSSA: SO DID I, DEAR. SYRUP?',
            ],
          },
          {
            when: { flags: ['item:trackVoice'], not: ['pw.done', 'said.mossa.voice'] }, set: 'said.mossa.voice',
            lines: [
              "MOSSA: YOU'VE BEEN ALL THE WAY DOWN, THEN. SIT.",
              'MOSSA: MY SISTER SAID, PRESS THE RED ONE. THEN BREAK THE TAB OFF, SO NOBODY CAN UNDO IT.',
              'MOSSA: I DID AS I WAS TOLD. FOR ONCE.',
              'MOSSA: THE NIGHT THE SUN STUCK, I TAPED UP THE HOLE. I MEANT TO CUT HIM OUT, AND LEAVE HER.',
              'MOSSA: MY HANDS SHAKE. I MISSED BY ONE KING.',
              'MOSSA: GO ON AHEAD. I HAVE TO FIND MY GOOD SHOES.',
            ],
          },
          {
            when: { flags: ['item:trackBoots'], not: ['item:trackVoice', 'pw.done', 'said.mossa.boots'] }, set: 'said.mossa.boots',
            lines: [
              'MOSSA: SO YOU FOUND THE BOOTS. THE QUICK PAIR IS ME, AT NINETEEN. I WAS UNBEARABLE.',
              'MOSSA: I WAS THE THIEF, DEAR. WHERE DO YOU THINK I GOT THE WAFFLE IRON?',
              'MOSSA: FIVE OF US WENT IN. ASK ME ANOTHER TIME HOW MANY CAME OUT.',
            ],
          },
          // (From either end of the wood.)
          ...['pw.leader.seen', 'pw.runout.seen'].map(seen => ({
            when: { flags: [seen], not: ['item:trackBoots', 'item:trackVoice', 'pw.done', 'said.mossa.north'] }, set: 'said.mossa.north',
            lines: ["MOSSA: YOU'VE BEEN UP NORTH. YOU HAVE PAPER CUTS. HAVE A WAFFLE.", "MOSSA: THERE'S NOTHING UP THERE, DEAR. ...DID YOU HEAR ANYBODY FIGHTING?"],
          })),
          {
            when: { flags: ['item:cassette'], not: ['pw.leader.seen', 'pw.runout.seen', 'item:trackBoots', 'item:trackVoice', 'pw.done', 'said.mossa.sideb'] }, set: 'said.mossa.sideb',
            lines: [
              "MOSSA: A CASSETTE? I DON'T KNOW ANYTHING ABOUT TAPES, DEAR. DO NOT PLAY IT IN THIS HOUSE.",
              'MOSSA: ...MY KNEES WERE BETTER IN EIGHTY-SIX. NOW SIT DOWN AND HAVE A WAFFLE.',
            ],
          },
          {
            when: { notFlag: 'got:mossa:heartPiece' },
            lines: [
              'MOSSA: THREE GLOWSHROOMS GREW WILD THIS YEAR AND I CAN\'T REACH A SINGLE ONE. MY KNEES, DEAR.',
              'MOSSA: ONE ON THE BEACH. ONE BEHIND CRACKED ROCK ON RADIO HILL.',
              'MOSSA: AND ONE PAST THE RAVINE, IN THE DEEP WOODS. BRING ALL THREE FOR SOMETHING GOOD.',
            ],
          },
          { when: { flags: ['pw.home', 'item:prism'] }, lines: ['MOSSA: EVERY DUSK, ELEVEN SECONDS. THEN WE EAT.'] },
          { when: { flag: 'pw.home' }, lines: ["MOSSA: EVERY DUSK, SHE SAID. IT'S BEEN ONE LONG DUSK SINCE. MY ARM HURTS, DEAR."] },
          { lines: ['MOSSA: THE GLOWSHROOMS ARE SIMMERING. THE WHOLE HOUSE WILL GLOW FOR A WEEK.', 'MOSSA: YOU AND THAT GIRL COME BY FOR WAFFLES ANY TIME.'] },
        ],
      },
    },
    // On her table, once she has said it is yours.
    '1': {
      tile: 'n',
      ent: { t: 'item', id: 'mossa.watch', item: 'heartPiece', appear: { flag: 'pw.home' }, lines: ['(A POCKET WATCH. IT IS RUNNING. SO, WHEN YOU HOLD IT, IS SOMETHING ELSE.)'] },
    },
  },
}

export const RADIO: MapDef = {
  id: 'radio',
  name: "DUSTY'S TOWER",
  kind: 'interior',
  track: 'indoor',
  rows: [
    '##########',
    '#M.ww.M[S#',
    '#..i.....#',
    '#....d...#',
    '#Y...f.o.#',
    '#t.......#',
    '#...@...t#',
    '####D#####',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'door', dir: 'up' } },
    D: { tile: 'D', ent: { t: 'warp', to: 'wildwood', entry: 'radio' } },
    S: {
      tile: 'S',
      ent: {
        t: 'sign',
        lines: ['CEREBRO LOG: 88.4 FM - STATIC ONLY.', '101.2 FM - PRIVATE. (UNDERLINED TWICE. BELOW IT, EVERY NIGHT FOR YEARS: GOODNIGHT.)'],
        alt: {
          when: { view: 'iso' },
          lines: ['FORESTRY RELAY LOG - 1986: 101.2 FM CLEAR ALL EVENING.', '21:14 - CARRIER WAVE FROM NORTH OF THE GROVE. ELEVEN SECONDS, THEN DEAD AIR.'],
        },
      },
    },
    d: {
      ent: {
        t: 'npc', id: 'dusty', look: 'dusty', dir: 'down',
        talk: [
          {
            when: { flags: ['item:tube'], not: ['got:dusty:heartPiece'] },
            lines: ['DUSTY: IS THAT A 6L6 TUBE? FROM THE LAB? YOU ABSOLUTE LEGEND.', '(HE SLOTS IT IN. THE WHOLE TOWER HUMS.)', 'DUSTY: TAKE THIS. I WAS SAVING IT FOR MY FIRST LISTENER. SO THAT\'S YOU. HI. THIS IS DUSTY.'],
            give: 'heartPiece',
          },
          {
            when: { notFlag: 'got:dusty:heartPiece' },
            lines: [
              'DUSTY: WELCOME TO CEREBRO. BIGGEST RADIO ON THE COAST. CURRENTLY DEAD.',
              'DUSTY: I NEED A VACUUM TUBE. THE LAB HAS THEM. THE LAB ALSO HAS DRONES, SO, YOU KNOW. YOU GO.',
              'DUSTY: SOMEWHERE NEAR THE MAIN BREAKER, I BET. BASEMENT LEVEL.',
            ],
          },
          // The tower is on the air: what it picks up from the wood, once each.
          {
            when: { flags: ['pw.done'], not: ['said.dusty.done'] }, set: 'said.dusty.done',
            lines: ["DUSTY: THE SWORDFIGHT'S OFF THE AIR. IT ENDED. IT ACTUALLY ENDED.", 'DUSTY: ...WHAT DO I FALL ASLEEP TO NOW?'],
          },
          {
            when: { flags: ['item:trackBoots'], not: ['pw.done', 'said.dusty.tape'] }, set: 'said.dusty.tape',
            lines: ['DUSTY: SAME HISS, SAME TAPE. MINE HAS A SWORDFIGHT ON IT. ELEVEN SECONDS, OVER AND OVER.', "DUSTY: I'VE BEEN FALLING ASLEEP TO IT FOR YEARS. PLEASE DON'T TELL ME IT'S REAL."],
          },
          {
            when: { flags: ['item:cassette'], not: ['pw.done', 'said.dusty.sideb'] }, set: 'said.dusty.sideb',
            lines: [
              'DUSTY: WHOA. CEREBRO JUST SPIKED OFF THE DIAL. HALF THE COAST IS DOUBLE-RECORDED.',
              'DUSTY: YOU CAN FLIP THE COAST LIKE A MIXTAPE? DO NOT TELL TOBY. HE WILL TRY TO OVERDUB IT.',
            ],
          },
          { when: { flags: ['item:prism'], not: ['said.dusty.night'] }, set: 'said.dusty.night', lines: ['DUSTY: SHORTWAVE CARRIES AFTER DARK. I GOT PORTUGAL. IT WAS ABOUT FISH.'] },
          { when: { flags: ['gateShut'], not: ['pw.done'] }, lines: ['DUSTY: NO MORE NUMBERS STATION. JAZZ, WEATHER, AND A SWORDFIGHT. KIND OF MISS THE CREEPY VOICE.'] },
          { when: { flag: 'gateShut' }, lines: ['DUSTY: THE NUMBERS STATION STOPPED. JUST JAZZ AND WEATHER NOW. KIND OF MISS THE CREEPY VOICE.'] },
          {
            lines: [
              'DUSTY: CEREBRO IS ONLINE! I CAN HEAR THE WHOLE COAST. AND THE LAB\'S OLD NUMBERS STATION.',
              'DUSTY: IT KEEPS SAYING ONE THING: THE LIGHTS WILL SPELL IT. THE VAULT WILL LISTEN.',
              'DUSTY: LUNA SAYS THE LIGHTS ARE IN HER OLD ROOM, DOWN IN THE DEEP LAB. ROOM ELEVEN.',
            ],
          },
        ],
      },
    },
  },
}
