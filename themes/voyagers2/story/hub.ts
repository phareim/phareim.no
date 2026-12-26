/**
 * Space Voyagers II: the words between sorties, on the Deep Dish (DESIGN.md,
 * "The Deep Dish", "The campaign"). For each sortie: Nonna's briefing at the
 * kitchen counter, what each of the crew says when you go up to them, the
 * choices that move morale, and the debrief. Capitals; a line of talk is at
 * most 120 characters (the hub's box is wider than the cockpit's subtitles).
 *
 * `you` and `partner` in a line are filled in by the page (`fill`): the pilot
 * the player is, and the other one.
 */
import type { SortieId } from '../engine/campaign.ts'
import type { SpeakerId } from './cues.ts'

export interface Say { who: SpeakerId | 'you' | 'partner'; mood?: string; text: string }

export interface Choice {
  /** On the button: a few words. */
  label: string
  reply: Say[]
  /** Moves the crew's morale and the partner's mood (−0.15..0.15). */
  morale?: number
  mood?: number
  /** Moves Co-Pilot & Crew Vibe bond. */
  bond?: number
  flag?: string
  /** Special action triggered when this choice is picked (e.g. launching Ace Gauntlet). */
  action?: 'gauntlet'
}

export interface Talk { says: Say[]; choice?: [Choice, Choice] }

export type RoomId = 'kitchen' | 'hangar' | 'breakroom'

/** Who stands in which room. */
export const ROOMS: Record<RoomId, { name: string; people: SpeakerId[] }> = {
  kitchen: { name: 'THE KITCHEN', people: ['nonna', 'mei'] },
  hangar: { name: 'THE HANGAR', people: ['tiny', 'dougie'] },
  breakroom: { name: 'THE BREAK ROOM', people: ['marge', 'ridley', 'duo'] },
}

export interface Briefing {
  title: string
  tagline: string
  says: Say[]
  /** Who flies on the wing, said in the briefing. */
  wing: string
}

const n = (text: string, mood?: string): Say => ({ who: 'nonna', text, mood })
const m = (text: string, mood?: string): Say => ({ who: 'mei', text, mood })
const you = (text: string): Say => ({ who: 'you', text })
const partner = (text: string): Say => ({ who: 'partner', text })

export const BRIEFINGS: Record<SortieId, Briefing> = {
  firstshift: {
    title: 'FIRST SHIFT', tagline: 'PATROL THE PARKING BELT. THREE NAV POINTS. BACK BY CLOSING.',
    says: [
      n('SIT. THE FRANCHISE OPENED AN OUTLET IN THE PARKING BELT. THEY WAVE THEIR SIGNS AT OUR CUSTOMERS.'),
      m('THREE NAV POINTS. THEY FLY LITTLE FIGHTERS SHAPED LIKE SLICES. RATS. THEY SING.', 'excited'),
      n('YOU GO, YOU LOOK, YOU COME HOME. AND YOU TAKE DOUGIE. HIS MOTHER ASKED.'),
    ],
    wing: 'DOUGIE IN THE MOPED',
  },
  convoy: {
    title: 'CONVOY', tagline: 'BRING THE MOZZARELLA HOME. MARGE LEADS, TWO HAULERS FOLLOW.',
    says: [
      n('NO CHEESE, NO PIZZA. THE MOZZARELLA COMES UP THE LONG HAUL ON TWO HAULERS.'),
      m('BIG MARGE IS RIDING SHOTGUN IN HER RIG. THE FRANCHISE WILL GO FOR THE HAULERS, NOT FOR YOU.'),
      n('ONE HAULER HOME IS DINNER. TWO IS A PARTY.'),
    ],
    wing: 'BIG MARGE IN THE TALL TALE',
  },
  siege: {
    title: 'OVEN UNDER SIEGE', tagline: 'THE FRANCHISE IS COMING FOR THE DEEP DISH. KEEP THE BOMBERS OFF THE OVEN.',
    says: [
      m('LONG-RANGE TUBES SAY BOMBERS. HOUNDS, WITH TORPEDOES. A LOT OF THEM. COMING HERE.', 'excited'),
      n('THEY WANT MY OVEN. THEY DO NOT GET MY OVEN.', 'stern'),
      m('KILL THE HOUNDS FIRST. IF ONE IS LINING UP ON US, TAUNT IT AND IT COMES FOR YOU INSTEAD.'),
    ],
    wing: 'DOUGIE AND RIDLEY',
  },
  takeout: {
    title: 'TAKE-OUT', tagline: 'AN OUTLET IN THE LONG HAUL. KNOCK OUT ITS GUNS, THEN DELIVER A TORPEDO.',
    says: [
      n('WE HELD. NOW WE ANSWER. THEY OPENED AN OUTLET IN THE LONG HAUL. A DRIVE-THROUGH WITH GUNS.'),
      m('GUNS WILL NOT HURT ITS HULL. SHOOT ITS TURRETS, THEN HOLD IT IN THE NOSE FIVE SECONDS FOR A TORPEDO LOCK.'),
      n('TINY PUT TWO TORPEDOES ON THE CALZONE. BRING ONE BACK IF YOU DO NOT NEED IT.'),
    ],
    wing: 'HANS DUO IN THE CENTURY PIGEON',
  },
  spilled: {
    title: 'SPILLED SAUCE', tagline: 'THE DEEP DISH IS HURT. BRING RIDLEY AND THE SPARE PARTS HOME.',
    says: [
      n('THE OVEN IS CRACKED. WE LIMP. WE NEED PARTS.', 'stern'),
      m('RIDLEY TOWS A CRATE OF VALVES FROM THE DEPOT IN HER TUG. THE FRANCHISE KNOWS. WATCH THE AUTOPILOT.'),
      n('NO PARTS, NO PIZZA. NO PIZZA, NO US.'),
    ],
    wing: 'ELLEN RIDLEY IN THE NOSTALGIA',
  },
  hansshot: {
    title: 'HANS SHOT FIRST', tagline: 'A PATROL WITH HANS DUO. WATCH HIM.',
    says: [
      m('PATROL, THREE NAVS. HANS DUO FLIES WITH YOU.'),
      n('HANS HAS BEEN ON THE PHONE A LOT. LONG CALLS. ON THE FRANCHISE BAND.', 'stern'),
      m('PROBABLY NOTHING. PROBABLY.'),
    ],
    wing: 'HANS DUO IN THE CENTURY PIGEON',
  },
  dare: {
    title: 'THE DARE', tagline: 'PRINCE PARMESAN WANTS YOU. ALONE. AT NAV 2.',
    says: [
      m('A MESSAGE ON EVERY BAND. PRINCE PARMESAN. HE SAYS THE HEART OF THE OVEN IS AFRAID TO FACE HIM.'),
      n('WHAT IS THE HEART OF THE OVEN?'),
      m('YOU. HE MEANS YOU TWO.', 'excited'),
      n('THEN GO. AND IF YOU LOSE, WE CANNOT WAIT FOR YOU. THE DEEP DISH RUNS.', 'stern'),
    ],
    wing: 'NOBODY. A DUEL IS A DUEL',
  },
  buffet: {
    title: 'THE BUFFET', tagline: 'THE FRANCHISE CARRIER IS EXPOSED. GUNS FIRST, THEN THREE TORPEDOES.',
    says: [
      m('THE PRINCE RAN HOME TO THE BUFFET, THE FRANCHISE CARRIER. IT IS SITTING IN THE OPEN.'),
      n('A RESTAURANT THE SIZE OF A TOWN. NOBODY LIKES THE FOOD. SINK IT.'),
      m('IT LAUNCHES FIGHTERS WHILE YOU WORK. TURRETS, THEN THREE TORPEDOES ON THE HULL.'),
    ],
    wing: 'BIG MARGE AND RIDLEY',
  },
  lastslice: {
    title: 'LAST SLICE', tagline: 'THE FRANCHISE FOUND US. HOLD THE DEEP DISH UNTIL HELP COMES.',
    says: [
      n('THEY FOUND US. EVERYTHING THEY HAVE IS COMING.', 'stern'),
      m('MARGE WENT FOR HELP DOWN THE LONG HAUL. THREE MINUTES. MAYBE FOUR.'),
      n('THEN WE HOLD FOR FOUR.'),
    ],
    wing: 'DOUGIE AND RIDLEY',
  },
  finale: {
    title: 'HEART OF THE OVEN', tagline: 'DELIVER THE VOLCANO INTO THE HUT. THIRTY MINUTES OR IT IS FREE.',
    says: [
      n('THIS IS THE VOLCANO. MY GRANDMOTHER\'S RECIPE. NOBODY HAS EVER EATEN ONE AND STAYED IN THE ROOM.'),
      m('THE HUT VENTS ITS OVENS THROUGH ONE CHIMNEY. A TORPEDO LOCK ON THE VENT, FIVE SECONDS, AND IT GOES DOWN.'),
      n('THIRTY MINUTES OR IT IS FREE. NOBODY AT SLOP\'S HAS EVER GIVEN A PIZZA AWAY.', 'stern'),
    ],
    wing: 'EVERYBODY WHO IS LEFT',
  },
}

/** What the crew say before each sortie. A missing person has nothing new to say (an old line is used). */
export const TALKS: Partial<Record<SortieId, Partial<Record<SpeakerId, Talk>>>> = {
  firstshift: {
    nonna: { says: [n('EAT FIRST. NOBODY FLIES HUNGRY ON MY SHIP.'), partner('SHE MEANS IT.')] },
    mei: { says: [m('TIP: THE DIAMOND IN FRONT OF A BANDIT IS WHERE TO AIM. NOT AT THE BANDIT. AT THE DIAMOND.')] },
    tiny: { says: [{ who: 'tiny', text: 'CALZONE IS WELDED.' }, { who: 'tiny', mood: 'grin', text: 'MOSTLY.' }] },
    dougie: {
      says: [{ who: 'dougie', mood: 'eager', text: 'MY FIRST SORTIE! I PAINTED FLAMES ON THE MOPED. THEY MAKE IT FASTER.' }],
      choice: [
        { label: 'STAY ON MY WING', reply: [{ who: 'dougie', mood: 'eager', text: 'ON YOUR WING. LIKE GLUE. LIKE CHEESE.' }], morale: 0.03, bond: 4 },
        { label: 'GO GET THEM, KID', reply: [{ who: 'dougie', mood: 'eager', text: 'YES! I MEAN, YES SIR. MA\'AM. WHOEVER.' }], morale: 0.05, bond: 5, flag: 'dougieBold' },
      ],
    },
    marge: { says: [{ who: 'marge', mood: 'spooky', text: 'THEY SAY A GHOST DRIVES THE PARKING BELT. AN ICE CREAM VAN. PLAYING GREENSLEEVES. NOBODY ORDERED.' }] },
    ridley: { says: [{ who: 'ridley', text: 'THE CAT DOES NOT LIKE THE FRANCHISE. THE CAT IS USUALLY RIGHT.' }] },
    duo: { says: [{ who: 'duo', text: 'I DELIVERED FOR THE HUT FOR TWO YEARS. BEST TIPS IN SPACE. I MISS THE TIPS.' }] },
  },
  convoy: {
    nonna: { says: [n('MOZZARELLA IS NOT A LUXURY. MOZZARELLA IS A HUMAN RIGHT.')] },
    mei: { says: [m('THE HAULERS ARE SLOW AND THEY CANNOT SHOOT. THE FRANCHISE KNOWS THAT. STAY CLOSE TO THEM.')] },
    marge: {
      says: [{ who: 'marge', text: 'YOU TWO RIDE BEHIND ME. I HAVE A TAIL GUN AND OPINIONS.' }],
      choice: [
        { label: 'TELL US A STORY', reply: [{ who: 'marge', mood: 'spooky', text: 'ON THE LONG HAUL THERE IS A MILE MARKER WITH NO NUMBER. YOU PASS IT TWICE. NEVER THREE TIMES.' }], morale: 0.05, bond: 5 },
        { label: 'JUST DRIVE', reply: [{ who: 'marge', text: 'SUIT YOURSELF, SWEETIE. TEN-FOUR.' }], morale: -0.02 },
      ],
    },
    tiny: { says: [{ who: 'tiny', text: 'NEW DECOYS.' }, { who: 'tiny', mood: 'grin', text: 'THEY ARE TINSEL.' }] },
    dougie: { says: [{ who: 'dougie', mood: 'eager', text: 'I GOT A KILL LAST TIME! WELL, A HALF. WELL, I WAS THERE.' }] },
    duo: { says: [{ who: 'duo', text: 'CONVOY DUTY. THE JOB FOR PEOPLE WHO CANNOT FLY. NO OFFENCE.' }, partner('SOME TAKEN.')] },
  },
  siege: {
    nonna: {
      says: [n('IF THE OVEN GOES OUT, IT TAKES THREE DAYS TO HEAT AGAIN. WE DO NOT HAVE THREE DAYS.', 'stern')],
      choice: [
        { label: 'WE HOLD THE LINE', reply: [n('GOOD. THEN HOLD IT.')], morale: 0.05, bond: 5 },
        { label: 'WE COULD RUN', reply: [n('SLOP\'S DOES NOT RUN. SLOP\'S DELIVERS.', 'stern')], morale: -0.05, flag: 'saidRun' },
      ],
    },
    mei: { says: [m('A HOUND WITH A LOCK ON US FLIES STRAIGHT FOR FIVE SECONDS BEFORE IT FIRES. THAT IS YOUR WINDOW.')] },
    tiny: { says: [{ who: 'tiny', text: 'TURRETS ARE LOADED.' }] },
    ridley: { says: [{ who: 'ridley', mood: 'grim', text: 'I HAVE DONE THIS BEFORE. IT WAS A DIFFERENT SHIP. THE CAT REMEMBERS.' }] },
    duo: { says: [{ who: 'duo', mood: 'sweat', text: 'BOMBERS? I JUST REMEMBERED I HAVE A THING.' }] },
    dougie: { says: [{ who: 'dougie', mood: 'scared', text: 'HOW MANY IS A LOT OF THEM? LIKE, A NUMBER?' }] },
  },
  takeout: {
    nonna: { says: [n('THEY HIT US. WE HIT BACK. THEN WE ALL EAT.')] },
    tiny: { says: [{ who: 'tiny', text: 'TWO TORPEDOES.' }, { who: 'tiny', mood: 'grin', text: 'DO NOT DROP THEM.' }] },
    duo: {
      says: [{ who: 'duo', mood: 'grin', text: 'YOU NEED ME ON THIS ONE. I KNOW OUTLETS. I KNOW WHERE THE FRYERS ARE.' }],
      choice: [
        { label: 'GLAD YOU ARE IN', reply: [{ who: 'duo', mood: 'grin', text: 'EVERYBODY IS.' }], morale: 0.03, bond: 4, flag: 'trustDuo' },
        { label: 'WHO ARE YOU CALLING?', reply: [{ who: 'duo', mood: 'sweat', text: 'NOBODY. MY MOTHER. A PIZZA PLACE. WHY?' }], flag: 'doubtDuo' },
      ],
    },
    marge: { says: [{ who: 'marge', text: 'AN OUTLET IN THE LONG HAUL. THEY PUT IT RIGHT ON TOP OF THE OLD DINER. NO RESPECT.' }] },
    mei: { says: [m('THE OUTLET HAS TWO TURRETS, FRONT AND BACK. THE BACK ONE IS LAZY. COME IN FROM BEHIND.')] },
  },
  spilled: {
    nonna: { says: [n('I HAVE BAKED IN WORSE. THE WINTER OF THE EIGHTH 1989. NO GAS, NO FLOUR. WE MADE IT.')] },
    ridley: {
      says: [{ who: 'ridley', text: 'I TOW. YOU SHOOT. IF THE CAT SAYS WE STOP, WE STOP.' }],
      choice: [
        { label: 'THE CAT IS IN CHARGE', reply: [{ who: 'ridley', text: 'FINALLY. SOMEBODY GETS IT.' }], morale: 0.05, bond: 6 },
        { label: 'IT IS A CAT', reply: [{ who: 'ridley', mood: 'grim', text: 'SO WAS THE LAST CAPTAIN.' }] },
      ],
    },
    tiny: { says: [{ who: 'tiny', text: 'OVEN IS CRACKED.' }, { who: 'tiny', text: 'I CAN FIX IT.' }, { who: 'tiny', mood: 'grin', text: 'WITH PARTS.' }] },
    mei: { says: [m('THE FRANCHISE LISTENS ON THE AUTOPILOT BAND. IF IT DROPS YOU EARLY, IT IS AN AMBUSH.')] },
  },
  hansshot: {
    duo: { says: [{ who: 'duo', mood: 'grin', text: 'BIG DAY. I CAN FEEL IT. HOW MUCH DO YOU THINK A GOOD PILOT IS WORTH? JUST ASKING.' }] },
    nonna: { says: [n('HANS PAYS FOR HIS PIZZA. ALWAYS. EXACT CHANGE. THAT IS A MAN WITH A PLAN.', 'stern')] },
    mei: {
      says: [m('I HEARD HIM. ON THE FRANCHISE BAND. HE SAID THE WORD CONTRACT. TWICE.', 'excited')],
      choice: [
        { label: 'WE WATCH HIM', reply: [m('I WATCH EVERYBODY. IT IS MY JOB.')], morale: 0.02, bond: 4, flag: 'watchDuo' },
        { label: 'HANS IS FAMILY', reply: [m('FAMILY CAN SIGN CONTRACTS TOO.')], mood: -0.03 },
      ],
    },
    tiny: { says: [{ who: 'tiny', text: 'HANS ASKED FOR A FULL TANK.' }, { who: 'tiny', text: 'TO GO.' }] },
    marge: { says: [{ who: 'marge', mood: 'spooky', text: 'A MAN WHO COUNTS HIS TIPS TWICE IS A MAN WHO IS LEAVING. MY UNCLE SAID THAT. THEN HE LEFT.' }] },
  },
  dare: {
    nonna: { says: [n('YOU DO NOT HAVE TO GO. NOBODY WOULD SAY ANYTHING.'), partner('WE ARE GOING.'), n('I KNOW. I MADE YOU SANDWICHES.')] },
    mei: { says: [m('PARMESAN FLIES A GOLDEN GRATER. FAST, TOUGH, AND HE NEVER STOPS TALKING. HIT HIM FROM BEHIND.')] },
    tiny: { says: [{ who: 'tiny', text: 'NEW GUNS.' }, { who: 'tiny', mood: 'grin', text: 'SAME GUNS. CLEANED.' }] },
    dougie: { says: [{ who: 'dougie', mood: 'scared', text: 'HANS WAS MY FAVOURITE. NOW I DO NOT HAVE A FAVOURITE. CAN YOU BE MY FAVOURITE?' }] },
    marge: { says: [{ who: 'marge', text: 'A PRINCE IN A KITCHEN UTENSIL. I HAVE SEEN EVERYTHING NOW.' }] },
    ridley: {
      says: [{ who: 'ridley', mood: 'grim', text: 'A DUEL IS A TRAP WITH MANNERS.' }],
      choice: [
        { label: 'WE GO ANYWAY', reply: [{ who: 'ridley', text: 'I KNOW. TAKE THE CAT\'S ADVICE. KEEP YOUR SPEED UP.' }], morale: 0.04, bond: 5 },
        { label: 'IT IS ABOUT PRIDE', reply: [{ who: 'ridley', mood: 'grim', text: 'IT ALWAYS IS. THAT IS WHY IT IS A TRAP.' }] },
      ],
    },
  },
  buffet: {
    nonna: { says: [n('AFTER THIS, WE CLOSE FOR A WEEK. EVERYBODY SLEEPS. THEN WE OPEN.')] },
    tiny: { says: [{ who: 'tiny', text: 'THREE TORPEDOES.' }, { who: 'tiny', mood: 'grin', text: 'I NAMED THEM.' }] },
    marge: { says: [{ who: 'marge', text: 'I HAVE BEEN WAITING TWENTY YEARS TO DRIVE INTO A BUFFET.' }] },
    ridley: { says: [{ who: 'ridley', text: 'BIG SHIP. BIG GUNS. SMALL BRAIN. GO FOR THE GUNS.' }] },
    dougie: { says: [{ who: 'dougie', mood: 'eager', text: 'I AM NOT SCARED. I AM EXCITED. IT FEELS THE SAME.' }] },
  },
  lastslice: {
    nonna: { says: [n('THE OVEN STAYS LIT. WHATEVER HAPPENS, THE OVEN STAYS LIT.', 'stern')] },
    tiny: { says: [{ who: 'tiny', text: 'GO.' }] },
    ridley: { says: [{ who: 'ridley', mood: 'grim', text: 'FOUR MINUTES IS A LONG TIME. THE CAT HAS DONE LONGER.' }] },
    dougie: { says: [{ who: 'dougie', mood: 'scared', text: 'WHEN THIS IS OVER I AM GOING BACK TO DELIVERING. ON THE GROUND. WITH STAIRS.' }] },
  },
  finale: {
    nonna: {
      says: [n('COME HERE. BOTH OF YOU.'), n('YOU ARE THE WORST DELIVERY BOYS I EVER HIRED. AND THE BEST.')],
      choice: [
        { label: 'WE WILL BE BACK', reply: [n('I KNOW. I SAVED YOU SOME.')], morale: 0.08, bond: 8 },
        { label: 'THIRTY MINUTES', reply: [n('OR IT IS FREE. GO.', 'stern')], morale: 0.05, bond: 6 },
      ],
    },
    mei: { says: [m('EVERY BAND IS QUIET. EVERYBODY IN THE DIAL IS LISTENING TO US. NO PRESSURE.', 'excited')] },
    tiny: { says: [{ who: 'tiny', text: 'THE VOLCANO IS LOADED.' }, { who: 'tiny', mood: 'grin', text: 'IT IS HOT.' }] },
    marge: { says: [{ who: 'marge', mood: 'spooky', text: 'THE GHOST VAN WILL BE OUT TONIGHT. I CAN FEEL IT. THIS TIME IT IS ON OUR SIDE.' }] },
    ridley: { says: [{ who: 'ridley', text: 'COME BACK. THE CAT GETS ATTACHED.' }] },
    dougie: { says: [{ who: 'dougie', mood: 'eager', text: 'IF YOU DO NOT COME BACK, CAN I HAVE THE CALZONE?' }, partner('NO.')] },
  },
}

/** Nonna and Mei after a sortie. */
export const DEBRIEFS: Record<SortieId, { won: Say[]; lost: Say[] }> = {
  firstshift: {
    won: [n('YOU CAME HOME AND YOU BROUGHT DOUGIE. SIT. EAT.'), m('THE FRANCHISE NOTICED. THEY ARE TALKING ABOUT US ON THEIR BAND.', 'excited')],
    lost: [n('YOU CAME HOME IN A PIZZA BOX. IT HAPPENS. TINY WILL WELD.', 'stern')],
  },
  convoy: {
    won: [n('MOZZARELLA. BEAUTIFUL. YOU ARE FORGIVEN FOR EVERYTHING.'), m('MARGE SAYS YOU FLY LIKE TRUCKERS. FROM HER THAT IS A COMPLIMENT.')],
    lost: [n('NO CHEESE. WE MAKE MARINARA. NOBODY COMPLAINS ABOUT MARINARA.', 'stern')],
  },
  siege: {
    won: [n('THE OVEN IS LIT. THE DEEP DISH IS WHOLE. NOW WE GO AFTER THEM.'), m('THEY HAVE AN OUTLET IN THE LONG HAUL. IT JUST LOST ITS FIGHTERS.', 'excited')],
    lost: [n('THEY CRACKED MY OVEN.', 'stern'), m('WE NEED PARTS. RIDLEY KNOWS A DEPOT.')],
  },
  takeout: {
    won: [n('THE OUTLET IS CLOSED. PERMANENTLY.'), m('HANS WAS ON THE FRANCHISE BAND AGAIN DURING THE FIGHT. FOR A WHILE.')],
    lost: [n('IT IS STILL OPEN. IT WILL SELL BAD PIZZA FOR A WHILE. WE LIVE.', 'stern')],
  },
  spilled: {
    won: [{ who: 'tiny', text: 'PARTS.' }, { who: 'tiny', mood: 'grin', text: 'OVEN IS FIXED.' }, n('GOOD. WE ARE BACK IN BUSINESS.')],
    lost: [n('WE PATCH WITH WHAT WE HAVE. TINY IS A GENIUS. A SAD GENIUS.', 'stern')],
  },
  hansshot: {
    won: [n('HANS. AFTER EVERYTHING. WITH EXACT CHANGE.', 'stern'), m('PRINCE PARMESAN IS ON EVERY BAND. HE WANTS TO MEET YOU.', 'excited')],
    lost: [n('HANS WAS ALWAYS GOING TO GO. WE SHOULD HAVE CHARGED HIM FOR THE TIPS.', 'stern'), m('THE PRINCE IS ASKING FOR YOU BY NAME.')],
  },
  dare: {
    won: [n('YOU BEAT A PRINCE. IN SPACE. I WILL TELL THE NEIGHBOURS.'), m('HE RAN HOME TO THE BUFFET. THE BUFFET IS IN THE OPEN.', 'excited')],
    lost: [m('YOU ARE ALIVE. THE DEEP DISH RAN, LIKE NONNA SAID. WE PICKED YOU UP ON THE WAY.'), n('THEY ARE FOLLOWING US.', 'stern')],
  },
  buffet: {
    won: [n('THE BUFFET IS CLOSED. ALL YOU CAN EAT IS NOW NOTHING.'), m('ONE THING LEFT. THE HUT.', 'excited')],
    lost: [n('IT IS STILL OUT THERE. SO ARE WE. ONE THING LEFT.', 'stern')],
  },
  lastslice: {
    won: [n('WE HELD. MARGE CAME. THE OVEN IS LIT.'), m('NOW WE KNOW WHERE THEY CAME FROM. THE HUT.', 'excited')],
    lost: [n('WE LOST HALF THE SHIP. THE OVEN IS STILL LIT. THAT IS ENOUGH.', 'stern')],
  },
  finale: {
    won: [n('YOU DELIVERED.'), m('THE HUT IS... WELL. IT IS MELTED CHEESE. ON EVERY BAND. THE DIAL IS CHEERING.', 'excited')],
    lost: [n('WE LOST. WE ARE STILL HERE. SLOP\'S IS STILL HERE. THAT IS SOMETHING.', 'stern')],
  },
}

export const ENDINGS = {
  won: [
    'DAWN ON THE DEEP DISH.',
    'SLOP\'S PIZZA DELIVERS TO EVERY ORBIT ON THE DIAL.',
    'NONNA STILL CHARGES FULL PRICE.',
  ],
  lost: [
    'THE FRANCHISE BOUGHT THE DEEP DISH.',
    'REX WEARS THE BEAR SUIT ON TUESDAYS. NOVA DOES NOT.',
    'SOMEWHERE, NONNA IS HEATING AN OVEN. TRY AGAIN.',
  ],
}

/** What someone says when they have nothing new for this sortie. */
export const GENERIC: Partial<Record<SpeakerId, Say[]>> = {
  nonna: [n('EAT SOMETHING. YOU LOOK THIN. BOTH OF YOU.')],
  mei: [m('I AM LISTENING TO EVERY BAND AT ONCE. IT IS A GIFT AND A CURSE.')],
  tiny: [{ who: 'tiny', text: 'SHE IS READY.' }],
  dougie: [{ who: 'dougie', mood: 'eager', text: 'I AM PRACTISING MY BARREL ROLL. ON THE STAIRS.' }],
  marge: [{ who: 'marge', text: 'KEEP YOUR SHINY SIDE UP, SWEETIE.' }],
  ridley: [{ who: 'ridley', text: 'THE CAT IS ASLEEP. DO NOT WAKE THE CAT.' }],
  duo: [{ who: 'duo', mood: 'grin', text: 'ASK ME ABOUT THE KESSEL DELIVERY. TWELVE MINUTES. NOBODY BELIEVES ME.' }],
}

/** Babs Arella's horoscope on the break room's television, before each sortie. */
export const HOROSCOPE: Record<SortieId, string> = {
  firstshift: 'GEMINI: A NEW JOB, A NEW SHIP, A NEW SMELL. ENJOY ALL THREE. LUCKY NUMBER: THREE NAV POINTS.',
  convoy: 'TAURUS: CHEESE IS IN YOUR STARS. GUARD IT WITH YOUR LIFE. OR AT LEAST WITH YOUR GUNS.',
  siege: 'CANCER: HOME IS WHERE THE OVEN IS. DEFEND IT, DARLING.',
  takeout: 'LEO: A DRIVE-THROUGH HAS WRONGED YOU. ORDER SOMETHING EXPLOSIVE.',
  spilled: 'VIRGO: A WOMAN WITH A CAT HOLDS THE KEY. DO WHAT THE CAT SAYS.',
  hansshot: 'LIBRA: A FRIEND COUNTS HIS TIPS TWICE. WATCH YOUR SIX, AND YOUR WALLET.',
  dare: 'SAGITTARIUS: A STRANGER IN A GOLD HAT WANTS TO MEET YOU. EVERYBODY SAYS DO NOT GO. YOU WILL GO.',
  buffet: 'SCORPIO: ALL YOU CAN EAT. ALL YOU CAN BLOW UP. PACE YOURSELF.',
  lastslice: 'CAPRICORN: HOLD ON. HELP IS COMING. IT DRIVES A TRUCK.',
  finale: 'ALL SIGNS: TONIGHT THE HEAVENS SMELL OF OREGANO. DELIVER, DARLINGS. BABS LOVES YOU.',
}

/** Interactive room props painted into the Deep Dish rooms (`roomSpots.json`). */
export type PropId = 'oven' | 'radio' | 'pizza' | 'porthole' | 'moped' | 'door' | 'arcade' | 'vending'

/** Nonna's rotating daily counter specials across the campaign. */
export const DAILY_SPECIALS: Record<SortieId, [Say, Say]> = {
  firstshift: [
    n('TODAY\'S SPECIAL: MARGHERITA WITH EXTRA BASIL. FIRST SHIFT FUEL.'),
    { who: 'rex', mood: 'eating', text: 'THE CRUST CRUNCHES IN STEREO. FIVE STARS.' },
  ],
  convoy: [
    n('TODAY\'S SPECIAL: FOUR-CHEESE GARLIC KNOTS. UNTIL THE MOZZARELLA ARRIVES.'),
    { who: 'nova', mood: 'smirk', text: 'GARLIC BREATH KEEPS THE MASCOTS OFF OUR SIX.' },
  ],
  siege: [
    n('TODAY\'S SPECIAL: DOUBLE-CRUST CALZONE. HEAVY ARMOUR FOR A HEAVY NIGHT.', 'stern'),
    { who: 'rex', mood: 'cheerful', text: 'FINALLY A SNACK NAMED AFTER OUR SHIP!' },
  ],
  takeout: [
    n('TODAY\'S SPECIAL: SPICY DIABLO PAN SLICE. FOR CLOSING DRIVE-THROUGHS.'),
    { who: 'nova', mood: 'smirk', text: 'HOTTER THAN THEIR FRYERS. SAVE ME A CORNER.' },
  ],
  spilled: [
    n('TODAY\'S SPECIAL: EMERGENCY MARINARA DIPPERS. NO FLOUR, ALL HEART.'),
    { who: 'rex', mood: 'eating', text: 'NONNA COULD MAKE A BANQUET OUT OF SPARE FUSES.' },
  ],
  hansshot: [
    n('TODAY\'S SPECIAL: QUATTRO FORMAGGI. NOT FOR PEOPLE WHO PAY EXACT CHANGE.'),
    { who: 'nova', mood: 'eyeroll', text: 'SUBTLE, NONNA. VERY SUBTLE.' },
  ],
  dare: [
    n('TODAY\'S SPECIAL: CORNER-CUT SICILIAN. EAT IT LIKE YOU MEAN IT.'),
    { who: 'rex', mood: 'cheerful', text: 'CORNER SLICE MEANS WE ARE WINNING THAT DUEL!' },
  ],
  buffet: [
    n('TODAY\'S SPECIAL: FAMILY-SIZE SUPREME. ALL YOU CAN EAT, DONE RIGHT.'),
    { who: 'nova', mood: 'smirk', text: 'ONE BITE BEATS THE ENTIRE FRANCHISE CARRIER.' },
  ],
  lastslice: [
    n('TODAY\'S SPECIAL: LAST-SLICE TRUFFLE PIE. NOBODY LEAVES HUNGRY.', 'stern'),
    { who: 'rex', mood: 'eating', text: 'IF THIS IS OUR LAST SLICE, IT IS A MASTERPIECE.' },
  ],
  finale: [
    n('TODAY\'S SPECIAL: VICTORY LASAGNA IN THE OVEN. COME BACK FOR IT.'),
    { who: 'nova', mood: 'smirk', text: 'REX JUST DOUBLED HIS TOP SPEED.' },
  ],
}

/** Bond-unlocked Deep Dish kitchen & crew banter arcs (tiered by Crew Bond). */
export function crewBanterArc(bond: number, sortie: SortieId): Say[] {
  if (bond >= 85) {
    return [
      n('LOOK AT YOU TWO. FINISHING EACH OTHER\'S SENTENCES AND EACH OTHER\'S SLICES.'),
      { who: 'rex', mood: 'cheerful', text: 'NONNA SAYS WE EARNED EXTRA CHEESE STATUS! THAT IS OFFICIAL!' },
      { who: 'nova', mood: 'smirk', text: 'BEST CO-PILOT IN THE DIAL. EVEN WITH THE EMERGENCY PEPPERONI.' },
      { who: 'marge', text: 'TEN-FOUR, LEGENDS. THE WHOLE DEEP DISH IS BEHIND YOU.' },
    ]
  }
  if (bond >= 60) {
    return [
      { who: 'ridley', text: 'THE CAT SLEPT ON THE CALZONE\'S SEAT TODAY. HIGHEST HONOUR.' },
      { who: 'nova', mood: 'smirk', text: 'HE LIKES THE WARM VACUUM TUBES. AND MAYBE US.' },
      { who: 'rex', mood: 'cheerful', text: 'WE ARE BASICALLY FAMILY NOW. PASS THE OREGANO!' },
    ]
  }
  if (bond >= 30) {
    return [
      { who: 'dougie', mood: 'eager', text: 'EVERYBODY IN THE HANGAR CALLS YOU TWO THE HOUSE SPECIAL!' },
      { who: 'rex', mood: 'eating', text: 'HAS A NICE RING TO IT. SOUNDS DELICIOUS.' },
      { who: 'nova', mood: 'eyeroll', text: 'KEEP FLYING LIKE THAT AND WE MIGHT LIVE UP TO IT.' },
    ]
  }
  return [
    m(`CREW VIBE IS WARMING UP BEFORE ${BRIEFINGS[sortie].title}.`),
    { who: 'rex', mood: 'cheerful', text: 'EAT NONNA\'S SPECIALS, CHAT WITH THE CREW, AND NAIL CLUTCH SAVES!' },
    { who: 'nova', mood: 'smirk', text: 'BUILD OUR BOND TO 85 FOR EXTRA CHEESE STATUS.' },
  ]
}

export function propTalk(id: PropId, sortie: SortieId, flags: Record<string, boolean>, act: number, bond = 15): Talk {
  switch (id) {
    case 'pizza':
      if (sortie === 'hansshot' && !flags.sugarCrash && !flags.skippedVolcano) {
        return {
          says: [
            n('DO NOT TOUCH THAT SLICE. THAT IS THE TEST VOLCANO. IT MELTED TWO PANS.', 'stern'),
            { who: 'rex', mood: 'eating', text: 'IT IS GLOWING ORANGE. I KINDA HAVE TO TRY IT.' },
          ],
          choice: [
            {
              label: 'EAT THE TEST VOLCANO',
              reply: [
                { who: 'rex', mood: 'worried', text: 'WHOA! MY EARS ARE WHISTLING! MY HANDS ARE BUZZING!' },
                n('FOOLISH BOY. FLY THROUGH NAV 1 LIKE THAT AND I GIVE YOU A BONUS.', 'stern'),
              ],
              mood: 0.04,
              bond: 6,
              flag: 'sugarCrash',
            },
            {
              label: 'SAVE IT FOR THE HUT',
              reply: [{ who: 'nova', mood: 'smirk', text: 'SMART. LET PRINCE PARMESAN EAT HEARTBURN.' }],
              morale: 0.02,
              bond: 3,
              flag: 'skippedVolcano',
            },
          ],
        }
      }
      if (flags.sugarCrash && sortie === 'hansshot') {
        return { says: [{ who: 'rex', mood: 'worried', text: 'STILL TASTING FIREWORKS. NO REGRETS. SOME REGRETS.' }] }
      }
      return {
        says: bond >= 85
          ? [...DAILY_SPECIALS[sortie], n('EXTRA CHEESE ON THE HOUSE. YOU TWO EARNED IT.')]
          : [...DAILY_SPECIALS[sortie]],
      }
    case 'oven':
      if (sortie === 'spilled' || sortie === 'lastslice') {
        return { says: [n('HAIRLINE CRACK IN THE BRICK. STILL HOTTER THAN ANY FRANCHISE MICROWAVE.', 'stern')] }
      }
      return {
        says: [
          n('FOUR HUNDRED DEGREES OF BRICK AND STUBBORNNESS. THE HEART OF THE SHIP.'),
          { who: 'tiny', mood: 'grin', text: bond >= 60 ? 'GOOD HEAT. GOOD TEAM.' : 'GOOD HEAT.' },
        ],
      }
    case 'radio':
      if (sortie === 'hansshot') {
        return { says: [m('INTERCEPTED FRANCHISE CHATTER: "TELL THE PIGEON HIS DENTAL CARD IS PRINTED." STRANGE.', 'excited')] }
      }
      if (sortie === 'dare') {
        return { says: [m('PARMESAN HAS BEEN PRACTISING HIS DUEL SPEECH ON AN OPEN MIC FOR TWENTY MINUTES.', 'excited')] }
      }
      if (sortie === 'finale') {
        return { says: [m('EVERY INDEPENDENT DINER ON THE DIAL IS TUNED TO US. NO PRESSURE.', 'excited')] }
      }
      return {
        says: bond >= 60
          ? [m('INTERCEPTED A FRANCHISE PILOT ASKING IF SLOP\'S IS HIRING. WE ARE WINNING.', 'excited')]
          : [m('OPEN BAND IS ALL FRANCHISE JINGLES AND BAD KARAOKE. MY EARS ARE BLEEDING.')],
      }
    case 'porthole':
      if (act === 1) return { says: [you('THE PARKING BELT. TEN THOUSAND FLOATING BUMPER STICKERS AND ONE BIG NEON HUT.')] }
      if (act === 2) return { says: [you('THE LONG HAUL. ORANGE DUST, MILE MARKERS AND EMPTY TRUCK STOPS.')] }
      return { says: [you('THE END OF THE DIAL. THE HUT LOOMS LIKE A GIANT CHEESE DOME.')] }
    case 'moped':
      return {
        says: [
          {
            who: 'dougie',
            mood: flags.dougieBold ? 'eager' : 'scared',
            text: flags.dougieBold
              ? 'ADDED EXTRA FLAME DECALS! TINY SAYS THEY ARE A FIRE HAZARD! COOL!'
              : 'THE SEAT STILL SMELLS LIKE GARLIC BUTTER. HELPS ME STAY CALM.',
          },
        ],
      }
    case 'door':
      return {
        says: [
          { who: 'tiny', text: 'OVEN DOOR OPENS. CALZONE FLIES OUT.' },
          { who: 'tiny', mood: 'grin', text: 'DO NOT CLIP IT.' },
        ],
      }
    case 'arcade':
      return {
        says: [
          { who: 'rex', mood: 'cheerful', text: 'SPACE VOYAGERS ONE! TINY WIRED IN AN ACE GAUNTLET BOSS SIMULATOR!' },
          { who: 'nova', mood: 'smirk', text: 'THREE ROUNDS: PARMESAN, HANS DUO, AND OUTLET PRIME. PURE SKIRMISH.' },
        ],
        choice: [
          {
            label: 'PLAY ACE GAUNTLET',
            reply: [{ who: 'rex', mood: 'cheerful', text: 'QUARTER IN! LET US SET A HIGH SCORE!' }],
            action: 'gauntlet',
          },
          {
            label: 'JUST ADMIRE IT',
            reply: [{ who: 'nova', mood: 'smirk', text: 'AT LEAST NOBODY WELDED MY SCOOTER TO YOUR WAGON IN THAT ONE.' }],
            bond: 4,
          },
        ],
      }
    case 'vending': {
      const kFlag = `kickedVending-${act}`
      if (!flags[kFlag]) {
        return {
          says: [
            { who: 'tiny', text: 'COLA MACHINE IS STUCK.' },
            partner('ONE GOOD KICK USUALLY DROPS TWO CANS.'),
          ],
          choice: [
            {
              label: 'KICK THE MACHINE',
              reply: [
                { who: 'tiny', mood: 'grin', text: 'TWO COLAS. NICE.' },
                partner('WARM FIZZ. BEST PART OF THE SHIFT.'),
              ],
              mood: 0.06,
              bond: 6,
              flag: kFlag,
            },
            {
              label: 'LEAVE IT BE',
              reply: [{ who: 'ridley', text: 'WISE. THE CAT SLEEPS BEHIND THE COMPRESSOR.' }],
              bond: 2,
              flag: kFlag,
            },
          ],
        }
      }
      return { says: [{ who: 'tiny', text: 'OUT OF COLA. ONLY WARM ROOT BEER.' }] }
    }
  }
}

/** Extra reactive debrief quip for standout sortie stats (streaks, torpedo saves, synergies, Extra Cheese). */
export function debriefBonusLine(stats: {
  maxStreak?: number
  torpSaves?: number
  ironStomach?: boolean
  orderSynergies?: number
  swapKills?: number
  extraCheese?: boolean
  result: 'won' | 'lost'
}): Say | null {
  if (stats.ironStomach) return n('YOU FLEW WITH MY VOLCANO IN YOUR BELLY AND LIVED. EXTRA CHEESE FOR LIFE.')
  if (stats.extraCheese && stats.result === 'won') return n('EXTRA CHEESE CHEMISTRY! EVEN TINY CLAPPED TWICE. PUT IT ON THE WALL!')
  if ((stats.torpSaves ?? 0) > 0) return m(`YOU SHOT DOWN ${stats.torpSaves} TORPEDO${stats.torpSaves === 1 ? '' : 'ES'} MID-FLIGHT. PURE ART.`, 'excited')
  if ((stats.orderSynergies ?? 0) >= 2) return { who: 'marge', text: 'SHARPEST SQUAD ORDERS ON THE DIAL! WE FLEW LIKE ONE MACHINE!' }
  if ((stats.swapKills ?? 0) > 0) return { who: 'partner', text: 'THAT HOT SEAT SWAP KILL WAS PURE TELEPATHY. WORTH THE BRUISED KNEE.' }
  if ((stats.maxStreak ?? 0) >= 5) return { who: 'partner', text: `A ${stats.maxStreak}-KILL HOT STREAK. NONNA IS PUTTING US ON THE WALL.` }
  if (stats.result === 'won' && (stats.maxStreak ?? 0) >= 3) return { who: 'partner', text: `${stats.maxStreak} IN A ROW. THE CALZONE STILL HAS IT.` }
  return null
}

/** Fill `you` and `partner` with the pilots. */
export function speaker(s: Say, you: 'rex' | 'nova'): SpeakerId {
  if (s.who === 'you') return you
  if (s.who === 'partner') return you === 'rex' ? 'nova' : 'rex'
  return s.who
}
