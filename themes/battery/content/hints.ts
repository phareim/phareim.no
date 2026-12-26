/**
 * TALK TO a friend's portrait (or press H): the two chat about the first
 * unsolved step of the dependency chart (DESIGN.md) that concerns either
 * of them; if none of the open steps is theirs, the first open step anyone
 * can take.
 *
 * Three diegetic tiers (`hint.<step>` counts the talks):
 *   1 — in-character nudge (area / concept, never spoils immediately)
 *   2 — focused clue (points to the specific object or interaction)
 *   3 — plain practical plan (exact step-by-step verbs + dry comic quip)
 *
 * LOOK AT a friend's portrait: a one-liner per pair.
 */
import type { Ctx, HandlerResult, HeroId, ItemId, Script } from '../types'
import { HERO_IDS } from '../types'
import { F } from './flags'
import { contextualOpener, jealousLook } from './banter'

type Tier3 = readonly [nudge: string, clue: string, direct: string]
type Lines = Partial<Record<HeroId, Tier3>>

export interface Step {
  id: string
  /** Who has to act. */
  who: (c: Ctx) => HeroId[]
  /** Its prerequisites are met. */
  avail: (c: Ctx) => boolean
  done: (c: Ctx) => boolean
  /** What each hero says about it: nudge -> focused clue -> exact plan. */
  lines: (c: Ctx) => Lines
}

const has = (c: Ctx, item: ItemId, h: HeroId) => c.has(item, h)
const holder = (c: Ctx, item: ItemId) => c.who(item)
const both = (...h: HeroId[]) => () => h

/** Send-steps: if the item has wandered to the wrong friend, say so plainly. */
function misrouted(c: Ctx, item: string, to: string): Lines {
  const l: Tier3 = [
    `The ${item} is with the wrong one of us. It needs to get to ${to}.`,
    `Whoever has the ${item}: pass it along the dumbwaiter to ${to}.`,
    `Step by step: GIVE the ${item} to ${to}'s portrait to send it right over.`,
  ]
  return { kjell: l, dag: l, espen: l }
}

export const STEPS: Step[] = [
  {
    id: 'matches',
    who: both('kjell'),
    avail: () => true,
    done: c => c.is(F.matchesTaken) || c.is(F.furnaceLit),
    lines: () => ({
      kjell: [
        'Fire. Dag needs a fire down there. A kitchen always has something to light one with.',
        'The kitchen drawer. Matches live in kitchen drawers. It\'s practically the law.',
        'Go to the kitchen, OPEN the drawer under the counter, and PICK UP the matchbox.',
      ],
      dag: [
        'It\'s freezing down here. Is there anything up in the kitchen to start a fire with?',
        'Try the kitchen drawer, Kjell. Mine are next to the cheese slicer.',
        'Kjell: head left into the kitchen, OPEN the drawer, and PICK UP the matches.',
      ],
      espen: [
        'Every haunted house has a kitchen full of useful things. Check the kitchen, Kjell.',
        'Check the kitchen drawer, Kjell. There\'ll be matches. There are always matches.',
        'Kjell, walk into the kitchen, OPEN the drawer, and PICK UP that matchbox.',
      ],
    }),
  },
  {
    id: 'send-fire',
    who: both('kjell', 'dag'),
    avail: c => c.is(F.matchesTaken),
    done: c => c.is(F.furnaceLit) || (has(c, 'matches', 'dag') && (has(c, 'manual', 'dag') || c.is(F.furnaceKindling))),
    lines: c => {
      const m = holder(c, 'matches')
      if (m && m !== 'kjell' && m !== 'dag') return misrouted(c, 'matches', 'Dag')
      return {
        kjell: [
          'Dag has a furnace and no fire. I have one match and a very dry book.',
          'Dag needs both the matches and something papery and dry down in the cellar.',
          'Send Dag the matches and the Volvo manual: GIVE each one to Dag\'s portrait.',
        ],
        dag: [
          'There\'s a big cold furnace down here. If only I had a light. And something dry.',
          'Send me the matches, Kjell. And your manual. It\'s the driest thing I\'ve ever read.',
          'Kjell, GIVE both the matchbox and the Volvo manual to my portrait to send them down.',
        ],
        espen: [
          'Fire goes down, heat comes up. That\'s physics. Or ghosts.',
          'Kjell should send Dag the matches and that manual. Nobody\'s reading it. Except Kjell.',
          'Play as Kjell and GIVE both the matches and the Volvo manual to Dag\'s portrait.',
        ],
      }
    },
  },
  {
    id: 'kindling',
    who: both('dag'),
    avail: c => has(c, 'manual', 'dag'),
    done: c => c.is(F.furnaceKindling) || c.is(F.furnaceLit),
    lines: () => ({
      dag: [
        'The coal\'s damp. One match won\'t do it on its own. It wants something dry underneath.',
        'That Volvo manual would make top-class kindling for the boiler-room furnace.',
        'In the boiler room, USE the Volvo manual on the furnace as kindling.',
      ],
      kjell: [
        'One match and damp coal. You\'d want something dry to get it going. Something papery. Oh no.',
        'Put the manual in the furnace, Dag. I can\'t believe I\'m saying it. Put it in.',
        'Switch to Dag, go to the boiler room, and USE the Volvo manual on the furnace.',
      ],
      espen: [
        'Fires need kindling. I learnt that at scouts. Then they asked me to leave scouts.',
        'Dag, stuff that manual in the furnace first. Then the match.',
        'Play as Dag in the boiler room and USE the Volvo manual with the furnace.',
      ],
    }),
  },
  {
    id: 'furnace',
    who: both('dag'),
    avail: c => c.is(F.furnaceKindling) && has(c, 'matches', 'dag'),
    done: c => c.is(F.furnaceLit),
    lines: () => ({
      dag: [
        'The kindling\'s in. Now the one match. No pressure, Dag.',
        'The furnace is ready for a spark. Carefully—it\'s our only match.',
        'In the boiler room, USE the matchbox on the furnace to light it.',
      ],
      kjell: [
        'Is the furnace going yet? Everything up here feels damp. Including me.',
        'Strike the match on the furnace, Dag. The kindling\'s in.',
        'Play as Dag in the boiler room and USE the matchbox with the furnace.',
      ],
      espen: [
        'The house is cold. Ghosts would be happier warm. Everyone would.',
        'Light the furnace, Dag! You\'ve got the kindling and the match right there!',
        'Switch to Dag in the boiler room and USE the matchbox on the furnace.',
      ],
    }),
  },
  {
    id: 'bones',
    who: both('dag'),
    avail: c => c.is(F.furnaceLit),
    done: c => c.is(F.bonesKey) || c.is(F.labOpen),
    lines: () => ({
      dag: [
        'Mr Bones has warmed up. He\'s stopped rattling. He might be in a helping mood.',
        'Now that Mr Bones is cosy, he might trust me with whatever key he guards.',
        'In the boiler room, TALK TO Mr Bones now that the furnace is roaring.',
      ],
      kjell: [
        'There\'s a butler down there? A skeleton butler? Butlers have keys to everything.',
        'Talk to Mr Bones again, Dag. He\'s warm now. He\'ll be grateful.',
        'Switch to Dag in the boiler room and TALK TO Mr Bones to get the lab key.',
      ],
      espen: [
        'A skeleton butler! Ask him things! Ask him EVERYTHING!',
        'Dag, talk to Mr Bones now he\'s thawed. Skeletons love handing over keys.',
        'Play as Dag in the boiler room and TALK TO Mr Bones for the iron key.',
      ],
    }),
  },
  {
    id: 'labdoor',
    who: both('dag'),
    avail: c => c.is(F.bonesKey) || has(c, 'labkey', 'dag'),
    done: c => c.is(F.labOpen),
    lines: () => ({
      dag: [
        'I\'ve got a big iron key. There\'s a big iron door. I\'m no genius, but.',
        'That lightning-bolt key matches the keyhole on the iron lab door.',
        'In the boiler room, USE the iron key on the iron door, then walk inside.',
      ],
      kjell: [
        'Iron key. Iron door. I feel there\'s something there, Dag.',
        'Try that iron key on the locked door in the boiler room, Dag.',
        'Switch to Dag and USE the iron key with the iron door to open the lab.',
      ],
      espen: [
        'A lab. A LOCKED lab. With lightning in it. Dag, please.',
        'Dag, the lightning key goes right in the lab door!',
        'Play as Dag in the boiler room and USE the iron key on the iron door.',
      ],
    }),
  },
  {
    id: 'jam',
    who: both('dag'),
    avail: c => c.is(F.furnaceLit),
    done: c => c.is(F.jamOpen),
    lines: c => {
      const h = holder(c, 'jam')
      if (h && h !== 'dag') return misrouted(c, 'jar of jam', 'Dag, by the warm furnace')
      if (!h) {
        return {
          dag: [
            'All this jam in the pantry and not one open jar. I\'d start by grabbing one.',
            'Pick up a jar of jam, then warm the stubborn lid on something hot.',
            'PICK UP jam from the pantry shelves, then USE the jar on the roaring furnace.',
          ],
          kjell: [
            'Dag, you\'re surrounded by jam and you haven\'t got any. That isn\'t like you.',
            'Take a jar of jam, Dag, and warm its lid on the hot furnace.',
            'As Dag: PICK UP a jam jar in the pantry, then USE it on the lit furnace.',
          ],
          espen: [
            'A pantry full of jam, Dag. Grab a jar. For science.',
            'Grab a jam jar from the pantry and heat the stuck lid on the furnace!',
            'Play as Dag, PICK UP jam in the pantry, then USE it on the boiler furnace.',
          ],
        }
      }
      return {
        dag: [
          'This lid won\'t budge. My gran always warmed a stuck lid.',
          'Hot metal loosens tight lids. Good thing the furnace is roaring.',
          'Go to the boiler room and USE the jar of jam on the roaring furnace.',
        ],
        kjell: [
          'Stuck lids loosen when they\'re warm. My mother used hot water. You have a furnace.',
          'Warm the jam lid on the lit furnace, Dag.',
          'Switch to Dag, go to the boiler room, and USE the jam on the roaring furnace.',
        ],
        espen: [
          'Dag, you have a hot furnace and a stuck jar. Put those two ideas together.',
          'Warm that jam jar on the roaring furnace, Dag!',
          'Play as Dag in the boiler room and USE the jar of jam on the furnace.',
        ],
      }
    },
  },
  {
    id: 'trunk',
    who: both('espen'),
    avail: () => true,
    done: c => c.is(F.trunkMoved),
    lines: () => ({
      espen: [
        'There\'s a door up here behind an enormous trunk. It will not be pushed. I pushed.',
        'The heavy trunk is on castors against the wall. Pushing won\'t work—try the opposite.',
        'In the storeroom, PULL the heavy trunk away from the study door.',
      ],
      kjell: [
        'Espen, when something against a wall won\'t push, try the exact opposite.',
        'Pull the heavy trunk, Espen. Pull, don\'t push.',
        'Switch to Espen in the storeroom and PULL the heavy trunk.',
      ],
      dag: [
        'Heavy things are easier to pull. That\'s how I get the sofa to the fridge.',
        'Try pulling that big trunk on castors, Espen.',
        'Play as Espen in the storeroom and PULL the heavy trunk aside.',
      ],
    }),
  },
  {
    id: 'monocle',
    who: both('espen'),
    avail: c => c.is(F.trunkMoved),
    done: c => c.is(F.monocleTaken),
    lines: () => ({
      espen: [
        'The Professor\'s study! Her desk has drawers. Drawers have secrets.',
        'Look inside the study desk drawer—there\'s a brass knob shaped like lightning.',
        'In the study, OPEN the desk drawer and PICK UP the monocle.',
      ],
      kjell: [
        'A study? Look in the desk, Espen. People keep their whole lives in desks.',
        'Open the desk drawer in the study, Espen.',
        'Play as Espen in the study, OPEN the desk drawer, and PICK UP the monocle.',
      ],
      dag: [
        'Desks have drawers. Drawers have biscuits. Sometimes other things.',
        'Open the study desk drawer, Espen. Tell me if there are biscuits.',
        'Switch to Espen in the study, OPEN the drawer, and PICK UP the monocle.',
      ],
    }),
  },
  {
    id: 'diary',
    who: both('espen'),
    avail: c => c.is(F.trunkMoved),
    done: c => c.is(F.diaryRead),
    lines: () => ({
      espen: [
        'There\'s a diary on the desk. Reading someone\'s diary is rude. It\'s also research.',
        'Check the red diary on the study desk for what happened in 1987.',
        'In the study, LOOK AT (or OPEN) the diary on the Professor\'s desk.',
      ],
      kjell: [
        'Did the Professor leave notes? Inventors always leave notes on their desk.',
        'Read the diary on the study desk, Espen.',
        'Switch to Espen in the study and LOOK AT the diary on the desk.',
      ],
      dag: [
        'If there\'s a diary, read it. People put the good stuff in diaries.',
        'Take a look at that red diary on the desk, Espen.',
        'Play as Espen in the study and LOOK AT the diary.',
      ],
    }),
  },
  {
    id: 'monocle-send',
    who: both('espen', 'kjell'),
    avail: c => c.is(F.monocleTaken),
    done: c => c.is(F.catMonocle) || has(c, 'monocle', 'kjell'),
    lines: c => {
      if (has(c, 'monocle', 'dag')) return misrouted(c, 'monocle', 'Kjell')
      return {
        espen: [
          'I have a monocle. The portrait downstairs has a monocle. Kjell is downstairs. Hmm.',
          'Kjell has someone downstairs who looks very familiar with a ring round one eye.',
          'Send the monocle to Kjell: GIVE the monocle to Kjell\'s portrait.',
        ],
        kjell: [
          'Espen, that monocle. The Professor wears one in the portrait down here.',
          'Send that monocle down the dumbwaiter to me, Espen.',
          'Switch to Espen and GIVE the monocle to Kjell\'s portrait.',
        ],
        dag: [
          'Kjell has the portrait. Espen has the monocle. I have jam. Everybody\'s got something.',
          'Espen should send Kjell that monocle down the dumbwaiter.',
          'Play as Espen and GIVE the monocle to Kjell\'s portrait.',
        ],
      }
    },
  },
  {
    id: 'cat-monocle',
    who: both('kjell'),
    avail: c => has(c, 'monocle', 'kjell'),
    done: c => c.is(F.catMonocle),
    lines: () => ({
      kjell: [
        'A monocle. The cat on the fridge has a ring round one eye, exactly that shape…',
        'Maybe Mrs Whiskers will recognise the Professor\'s monocle.',
        'Go to the kitchen and GIVE (or USE) the monocle with Mrs Whiskers on the fridge.',
      ],
      dag: [
        'That cat with the ring round her eye. I bet she\'d look good in a monocle.',
        'Offer Mrs Whiskers the monocle in the kitchen, Kjell.',
        'Switch to Kjell in the kitchen and GIVE the monocle to Mrs Whiskers.',
      ],
      espen: [
        'Kjell. The cat\'s eye. The portrait\'s monocle. It\'s all CONNECTED.',
        'Give the monocle to Mrs Whiskers on the fridge, Kjell!',
        'Play as Kjell in the kitchen and GIVE the monocle to Mrs Whiskers.',
      ],
    }),
  },
  {
    id: 'cat-pickup',
    who: both('kjell'),
    avail: c => c.is(F.catMonocle),
    done: c => c.who('cat') !== null || c.is(F.catInBooth),
    lines: () => ({
      kjell: [
        'She came down off the fridge. She\'s looking at me like I\'m late for something.',
        'Mrs Whiskers hopped onto the side counter. I think she\'ll let me carry her now.',
        'In the kitchen, PICK UP Mrs Whiskers from the side counter.',
      ],
      dag: [
        'If the cat\'s friendly now, maybe she\'d like a lift somewhere.',
        'Pick up Mrs Whiskers off the counter, Kjell.',
        'Switch to Kjell in the kitchen and PICK UP Mrs Whiskers.',
      ],
      espen: [
        'She wants to go somewhere, Kjell. Cats always want to go somewhere.',
        'Pick her up from the kitchen counter, Kjell!',
        'Play as Kjell in the kitchen and PICK UP Mrs Whiskers.',
      ],
    }),
  },
  {
    id: 'cat-send',
    who: c => [holder(c, 'cat') ?? 'kjell', 'dag'],
    avail: c => { const h = holder(c, 'cat'); return h !== null && h !== 'dag' },
    done: c => has(c, 'cat', 'dag') || c.is(F.catInBooth),
    lines: c => {
      if (has(c, 'cat', 'espen')) return misrouted(c, 'cat', 'Dag in the lab')
      return {
        kjell: [
          'The diary says "same subject, same booth". The booth is in the cellar. The cat is in my arms.',
          'Dag has the transmogrifier booth downstairs. Mrs Whiskers needs to go down there.',
          'GIVE Mrs Whiskers to Dag\'s portrait to send her down the dumbwaiter.',
        ],
        dag: [
          'There\'s a glass booth down here with a cat-sized seat. Just saying.',
          'Send Mrs Whiskers down to me in the dumbwaiter, Kjell.',
          'Play as Kjell and GIVE Mrs Whiskers to Dag\'s portrait.',
        ],
        espen: [
          'The cat and the booth have to be in the same place. That\'s my professional opinion.',
          'Kjell, send Mrs Whiskers down the dumbwaiter to Dag!',
          'Switch to Kjell and GIVE Mrs Whiskers to Dag\'s portrait.',
        ],
      }
    },
  },
  {
    id: 'booth',
    who: both('dag'),
    avail: c => has(c, 'cat', 'dag') && c.is(F.labOpen),
    done: c => c.is(F.catInBooth),
    lines: () => ({
      dag: [
        'There\'s a glass booth in the lab, with a little cushion seat. And I\'m holding a cat.',
        'The transmogrifier booth in the lab is waiting for Mrs Whiskers.',
        'Go to the lab and USE (or GIVE) Mrs Whiskers on the glass booth.',
      ],
      kjell: [
        'The booth in the lab, Dag. Same subject, same booth, the blackboard says.',
        'Put Mrs Whiskers inside the glass booth in the lab, Dag.',
        'Switch to Dag in the lab and USE Mrs Whiskers on the glass booth.',
      ],
      espen: [
        'Same subject, same booth! You know what that means!',
        'Dag! Put Mrs Whiskers into the transmogrifier booth in the lab!',
        'Play as Dag in the lab and USE Mrs Whiskers with the booth.',
      ],
    }),
  },
  {
    id: 'jam-send',
    who: c => [holder(c, 'jam') ?? 'dag', 'espen'],
    avail: c => c.is(F.jamOpen) && holder(c, 'jam') !== null,
    done: c => has(c, 'jam', 'espen') || c.is(F.batFed),
    lines: c => {
      if (has(c, 'jam', 'kjell')) return misrouted(c, 'open jam', 'Espen')
      return {
        dag: [
          'Now the jar\'s open, who else would like jam? Somebody with a sweet tooth. Or fangs.',
          'Espen\'s bat upstairs wants something red. My open jam is very red.',
          'GIVE the open jam jar to Espen\'s portrait to send it up the dumbwaiter.',
        ],
        espen: [
          'The Count wants blood. Something red. Something like Dag\'s open jam?',
          'Dag, send that open lingonberry jam up to the attic!',
          'Switch to Dag and GIVE the open jam jar to Espen\'s portrait.',
        ],
        kjell: [
          'Espen\'s bat wants something red. Dag has an open jar of something red.',
          'Dag, send Espen the open jam jar.',
          'Play as Dag and GIVE the open jam jar to Espen\'s portrait.',
        ],
      }
    },
  },
  {
    id: 'bat',
    who: both('espen'),
    avail: c => has(c, 'jam', 'espen') && c.is(F.trunkMoved),
    done: c => c.is(F.batFed),
    lines: () => ({
      espen: [
        'The Count wants blood. I have open jam. Jam is basically fruit blood.',
        'Offer Count Flapula the open jam in the study so he leaves the window latch.',
        'Go to the study and GIVE (or USE) the open jam jar to Count Flapula.',
      ],
      kjell: [
        'Offer the bat the open jam, Espen. It\'s red. How fussy can a bat be?',
        'Give the open jam to Count Flapula in the study, Espen.',
        'Switch to Espen in the study and GIVE the open jam jar to Count Flapula.',
      ],
      dag: [
        'Nobody says no to lingonberry jam. Not even a theatrical vampire.',
        'Give Count Flapula the open jam in the study, Espen.',
        'Play as Espen in the study and GIVE the open jam jar to Count Flapula.',
      ],
    }),
  },
  {
    id: 'window',
    who: both('espen'),
    avail: c => c.is(F.batFed),
    done: c => c.is(F.windowOpen),
    lines: () => ({
      espen: [
        'The Count is off the window latch! The roof is right out there.',
        'Nothing\'s blocking the dormer window in the study anymore.',
        'In the study, OPEN the dormer window, then walk out onto the roof.',
      ],
      kjell: [
        'The window\'s free, Espen. And the lightning rod is out on the roof.',
        'Open the study\'s dormer window and climb out onto the roof, Espen.',
        'Switch to Espen in the study, OPEN the dormer window, and step onto the roof.',
      ],
      dag: [
        'If the window\'s free, there\'s a roof. Roofs have lightning rods.',
        'Open the dormer window in the study, Espen.',
        'Play as Espen in the study, OPEN the dormer window, and walk out to the roof.',
      ],
    }),
  },
  {
    id: 'oil-get',
    who: both('kjell'),
    avail: () => true,
    done: c => c.is(F.oilTaken) || c.is(F.socketOiled),
    lines: () => ({
      kjell: [
        'Something up there is rusted solid. The kitchen cupboard has all sorts of oily things.',
        'Check inside the kitchen wall cupboard for something to loosen rust.',
        'In the kitchen, OPEN the wall cupboard and PICK UP the cooking oil.',
      ],
      espen: [
        'Something up here is rusted solid. Kjell, you have a kitchen. Kitchens have oil.',
        'Kjell, check the kitchen cupboard for cooking oil.',
        'Switch to Kjell in the kitchen, OPEN the cupboard, and PICK UP the cooking oil.',
      ],
      dag: [
        'Rusty things want oil. A kitchen cupboard will have some.',
        'Grab the cooking oil from the kitchen cupboard, Kjell.',
        'Play as Kjell in the kitchen, OPEN the cupboard, and PICK UP the cooking oil.',
      ],
    }),
  },
  {
    id: 'oil-send',
    who: c => [holder(c, 'oil') ?? 'kjell', 'espen'],
    avail: c => { const h = holder(c, 'oil'); return h !== null && h !== 'espen' },
    done: c => has(c, 'oil', 'espen') || c.is(F.socketOiled),
    lines: c => {
      if (has(c, 'oil', 'dag')) return misrouted(c, 'oil', 'Espen')
      return {
        kjell: [
          'I have oil. Espen has rust. It\'s like a dating show.',
          'Send the cooking oil up the dumbwaiter to Espen.',
          'GIVE the cooking oil to Espen\'s portrait to send it up to the attic.',
        ],
        espen: [
          'Kjell has oil. I have a rusty socket. Kjell. KJELL.',
          'Send me the cooking oil up the dumbwaiter, Kjell!',
          'Switch to Kjell and GIVE the cooking oil to Espen\'s portrait.',
        ],
        dag: [
          'Espen needs oil, and Kjell\'s holding the bottle.',
          'Kjell, send Espen the cooking oil.',
          'Play as Kjell and GIVE the cooking oil to Espen\'s portrait.',
        ],
      }
    },
  },
  {
    id: 'socket',
    who: both('espen'),
    avail: c => has(c, 'oil', 'espen') && c.is(F.windowOpen),
    done: c => c.is(F.socketOiled),
    lines: () => ({
      espen: [
        'The rod is rusted into its socket. And I happen to have oil. Hmm.',
        'Pour that 1987 olive oil onto the rusty rod socket on the roof.',
        'Go out on the roof and USE the cooking oil on the rusty socket.',
      ],
      kjell: [
        'Rust plus oil equals no rust, Espen. That\'s all I know about engineering.',
        'Oil the lightning rod\'s rusty socket out on the roof, Espen.',
        'Switch to Espen on the roof and USE the cooking oil on the rusty socket.',
      ],
      dag: [
        'Oil on the rusty bit. That\'s the whole trick.',
        'Use the cooking oil on the rusty socket on the roof, Espen.',
        'Play as Espen on the roof and USE the cooking oil with the rusty socket.',
      ],
    }),
  },
  {
    id: 'rod',
    who: both('espen'),
    avail: c => c.is(F.socketOiled),
    done: c => c.is(F.rodUp),
    lines: () => ({
      espen: [
        'It\'s oiled. Now I just have to be strong. Or clever. Or pull.',
        'Now the socket\'s oiled, the lightning rod should pull straight upright.',
        'On the roof, PULL (or USE) the lightning rod to stand it upright.',
      ],
      kjell: [
        'A lightning rod lying down catches nothing. It has to stand up.',
        'Pull the oiled lightning rod upright on the roof, Espen.',
        'Switch to Espen on the roof and PULL the lightning rod.',
      ],
      dag: [
        'Rods work better standing up. Like me after dinner.',
        'Pull the lightning rod upright on the roof, Espen.',
        'Play as Espen on the roof and PULL the lightning rod.',
      ],
    }),
  },
  {
    id: 'letters',
    who: both('espen'),
    avail: () => true,
    done: c => c.is(F.lettersRead),
    lines: () => ({
      espen: [
        'There\'s an old trunk with H.V. on it in the storeroom. Old letters are ghost gold.',
        'Open the old trunk in the storeroom, grab the letters, and read them.',
        'In the storeroom: OPEN the old trunk, PICK UP the letters, then LOOK AT them in inventory.',
      ],
      kjell: [
        'Aunt Hedvig is waiting for news from someone. Old letters in the attic, maybe?',
        'Check the old trunk in the storeroom and read what\'s inside, Espen.',
        'As Espen in the storeroom: OPEN the old trunk, PICK UP the letters, and LOOK AT them.',
      ],
      dag: [
        'Old letters. Might say something nice about someone. Might say something about beards.',
        'Find and read the old letters in the storeroom trunk, Espen.',
        'Play as Espen: OPEN the old trunk, PICK UP the letters, and LOOK AT them.',
      ],
    }),
  },
  {
    id: 'seance',
    who: both('espen', 'kjell'),
    avail: c => c.is(F.windowOpen) && c.is(F.lettersRead),
    done: c => c.is(F.seanceDone),
    lines: () => ({
      espen: [
        'Aunt Hedvig wants to reach the spirits of the living. And her chimney comes out on my roof.',
        'Talk down the roof chimney to Hedvig. Remember what Torvald called his beard.',
        'On the roof, TALK TO the chimney, say you\'re living, and answer "Sigurd".',
      ],
      kjell: [
        'Hedvig wants a voice from above. Espen\'s on the roof, right by her chimney.',
        'Espen, talk down the roof chimney to Hedvig and tell her about Sigurd.',
        'Switch to Espen on the roof, TALK TO the chimney, and tell Hedvig "Sigurd".',
      ],
      dag: [
        'Chimneys carry sound. My uncle heard our whole Christmas down one.',
        'Espen, call down the roof chimney to Hedvig and mention Torvald\'s beard.',
        'Play as Espen on the roof, TALK TO the chimney, and answer "Sigurd".',
      ],
    }),
  },
  {
    id: 'poker',
    who: both('kjell'),
    avail: c => c.is(F.seanceDone),
    done: c => c.is(F.pokerTaken),
    lines: () => ({
      kjell: [
        'Hedvig is thrilled with the living. She said we could have her poker.',
        'Go back to the parlour fireplace—Hedvig will let me take her poker now.',
        'In the parlour, PICK UP the fireplace poker from the hook by the fire.',
      ],
      espen: [
        'The spirits of the living have spoken. Kjell, go and collect the poker.',
        'Grab Aunt Hedvig\'s fireplace poker in the parlour, Kjell.',
        'Switch to Kjell, walk to the parlour, and PICK UP the poker.',
      ],
      dag: [
        'An iron poker. Good for poking. Good for conducting lightning, probably.',
        'Pick up Hedvig\'s poker by the parlour fireplace, Kjell.',
        'Play as Kjell in the parlour and PICK UP the poker.',
      ],
    }),
  },
  {
    id: 'sandwich-send',
    who: c => [holder(c, 'sandwich') ?? 'dag', 'kjell'],
    avail: c => c.is(F.dagAte) && holder(c, 'sandwich') !== null && holder(c, 'sandwich') !== 'kjell' && !c.is(F.gustavFed),
    done: c => has(c, 'sandwich', 'kjell') || c.is(F.gustavFed),
    lines: c => {
      if (has(c, 'sandwich', 'espen')) return misrouted(c, 'sandwich', 'Kjell, for Gustav')
      return {
        dag: [
          'I\'ve had jam. I\'m feeling generous. Someone upstairs could use my sandwich.',
          'Kjell has a hungry plant up there. I can send him my emergency sandwich now.',
          'GIVE the ham sandwich to Kjell\'s portrait to send it up the dumbwaiter.',
        ],
        kjell: [
          'Gustav wants rabbit. I\'d rather he had something else. Dag has a sandwich.',
          'Dag, now you\'ve had jam, send me your sandwich for Gustav.',
          'Switch to Dag and GIVE the ham sandwich to Kjell\'s portrait.',
        ],
        espen: [
          'A big hungry plant, and Dag has the only sandwich in Norway.',
          'Dag, send your ham sandwich up to Kjell!',
          'Play as Dag and GIVE the ham sandwich to Kjell\'s portrait.',
        ],
      }
    },
  },
  {
    id: 'gustav',
    who: both('kjell'),
    avail: c => has(c, 'sandwich', 'kjell'),
    done: c => c.is(F.gustavFed),
    lines: () => ({
      kjell: [
        'Gustav wants a rabbit. I\'d rather he had a sandwich.',
        'Feed Dag\'s ham sandwich to Gustav in the conservatory.',
        'Go to the conservatory and GIVE (or USE) the ham sandwich with Gustav.',
      ],
      dag: [
        'Feed the plant, Kjell. Fed things sleep. Look at me.',
        'Give Gustav my ham sandwich in the conservatory, Kjell.',
        'Switch to Kjell in the conservatory and GIVE the ham sandwich to Gustav.',
      ],
      espen: [
        'Feed Gustav, Kjell. Before he feeds on you.',
        'Give Dag\'s sandwich to Gustav in the conservatory!',
        'Play as Kjell in the conservatory and GIVE the ham sandwich to Gustav.',
      ],
    }),
  },
  {
    id: 'clockkey',
    who: both('kjell'),
    avail: c => c.is(F.gustavFed),
    done: c => c.is(F.clockKeyTaken),
    lines: () => ({
      kjell: [
        'Gustav burped something up. Something brass. Something slimy.',
        'Look on the tiles right beside Gustav\'s pot in the conservatory.',
        'In the conservatory, PICK UP the brass clock key next to Gustav\'s pot.',
      ],
      dag: [
        'Whatever Gustav coughed up, pick it up. Burps are clues.',
        'Pick up the clock key Gustav burped onto the floor, Kjell.',
        'Switch to Kjell in the conservatory and PICK UP the clock key.',
      ],
      espen: [
        'He burped up a KEY? Grab it! Wipe it first!',
        'Pick up the brass clock key by Gustav\'s pot, Kjell!',
        'Play as Kjell in the conservatory and PICK UP the clock key.',
      ],
    }),
  },
  {
    id: 'gloves',
    who: both('kjell'),
    avail: c => c.is(F.furnaceLit),
    done: c => c.is(F.glovesTaken),
    lines: () => ({
      kjell: [
        'The house is warm now. The kitchen freezer must be thawing. Something was frozen in it.',
        'Now that the glacier thawed, open the kitchen freezer for those rubber gloves.',
        'Go to the kitchen, OPEN the freezer, and PICK UP the yellow rubber gloves.',
      ],
      dag: [
        'The heating\'s on. Anything frozen up in the kitchen will be thawing.',
        'Open the kitchen freezer, Kjell, and grab the rubber gloves.',
        'Switch to Kjell in the kitchen, OPEN the freezer, and PICK UP the rubber gloves.',
      ],
      espen: [
        'You\'ll want rubber gloves for electrical stuff, Kjell. Trust me. I have an EMF meter.',
        'Get the yellow rubber gloves out of the thawed kitchen freezer, Kjell.',
        'Play as Kjell in the kitchen, OPEN the freezer, and PICK UP the rubber gloves.',
      ],
    }),
  },
  {
    id: 'junction',
    who: both('kjell'),
    avail: c => c.is(F.pokerTaken) && c.is(F.glovesTaken) && c.is(F.gustavFed),
    done: c => c.is(F.junctionBridged),
    lines: c => c.is(F.junctionOpen)
      ? {
        kjell: [
          'The cable is cut inside the junction box. Something long and iron would bridge it. Safely.',
          'With Gustav asleep and rubber gloves in my pocket, the iron poker can bridge the box.',
          'In the conservatory, USE the fireplace poker on the open junction box.',
        ],
        dag: [
          'A cut cable. You join it with something metal. And you wear the gloves.',
          'Bridge the open junction box with Hedvig\'s iron poker, Kjell.',
          'Switch to Kjell in the conservatory and USE the poker on the junction box.',
        ],
        espen: [
          'The lightning needs a path. The cable has a gap. Kjell has a poker. It\'s poetry.',
          'Kjell, bridge the cut cable inside the junction box with the poker!',
          'Play as Kjell in the conservatory and USE the poker with the junction box.',
        ],
      }
      : {
        kjell: [
          'The lightning cable comes down into the conservatory, into a box on the pillar.',
          'Open the conservatory junction box first, then bridge the cut cable with the poker.',
          'In the conservatory: OPEN the junction box, then USE the poker on it.',
        ],
        dag: [
          'That cable from the roof goes through a box in the conservatory. Look inside it.',
          'Open the junction box in the conservatory, then bridge the cable with the poker.',
          'Play as Kjell in the conservatory: OPEN the junction box, then USE the poker on it.',
        ],
        espen: [
          'Follow the cable, Kjell! It goes into a box! Open the box!',
          'Open the conservatory junction box and bridge the gap with the poker, Kjell!',
          'Switch to Kjell in the conservatory: OPEN the junction box, then USE the poker on it.',
        ],
      },
  },
  {
    id: 'lever',
    who: both('dag'),
    avail: c => c.is(F.labOpen),
    done: c => c.is(F.leverArmed),
    lines: () => ({
      dag: [
        'There\'s a big lever in the lab. It says ARM. I haven\'t touched it. Yet.',
        'The Lightning Machine won\'t catch a bolt until that big ARM lever is down.',
        'Go to the lab and PULL the big lever on the wall.',
      ],
      kjell: [
        'Machines like that have to be switched on. Is there a lever in the lab, Dag?',
        'Pull the big ARM lever in the lab, Dag.',
        'Switch to Dag in the lab and PULL the big lever.',
      ],
      espen: [
        'Every mad scientist\'s lab has a big lever. It wants pulling.',
        'Dag, pull the big ARM lever in the lab!',
        'Play as Dag in the lab and PULL the big lever.',
      ],
    }),
  },
  {
    id: 'midnight',
    who: both('kjell'),
    avail: c => c.is(F.clockKeyTaken),
    done: c => c.is(F.won) || c.is(F.struck),
    lines: () => ({
      kjell: [
        'Rod up, cable joined, machine armed, cat in the booth. Now it only has to be midnight.',
        'Wind the grandfather clock in the foyer past 11:59 with the brass clock key.',
        'Go to the foyer and USE the clock key on the grandfather clock.',
      ],
      dag: [
        'Everything\'s ready down here. It\'s nearly midnight. It\'s been nearly midnight for ages.',
        'Wind the foyer grandfather clock with the clock key, Kjell.',
        'Switch to Kjell in the foyer and USE the clock key with the grandfather clock.',
      ],
      espen: [
        'Midnight, Kjell. The storm peaks at the stroke of midnight. I heard it on the radio.',
        'Use the brass clock key on the grandfather clock in the foyer, Kjell!',
        'Play as Kjell in the foyer and USE the clock key on the grandfather clock.',
      ],
    }),
  },
]

/** The step a pair would talk about, or null once there's nothing left. */
export function nextStep(c: Ctx, a: HeroId, b: HeroId): Step | null {
  const open = STEPS.filter(s => !s.done(c) && s.avail(c))
  return open.find(s => s.who(c).some(h => h === a || h === b)) ?? open[0] ?? null
}

/** Which friend portrait has the most relevant hint for the current hero right now. */
export function hintTarget(c: Ctx): HeroId | null {
  if (c.is(F.won)) return null
  const me = c.hero
  const others = HERO_IDS.filter(h => h !== me)
  const open = STEPS.filter(s => !s.done(c) && s.avail(c))
  if (!open.length) return null
  // Prefer a friend directly paired with an open step involving me, else the friend who owns the next step.
  for (const s of open) {
    const owners = s.who(c)
    if (owners.includes(me)) {
      const partner = others.find(h => owners.includes(h))
      if (partner) return partner
    }
  }
  const first = open[0]!
  const owner = others.find(h => first.who(c).includes(h))
  return owner ?? others[0] ?? null
}

const OPENERS: Record<HeroId, Record<HeroId, readonly string[]>> = {
  kjell: {
    kjell: [],
    dag: ['Dag? Are you still down there?', 'Dag. Any ideas? Food-related ones don\'t count.', 'Dag, can you hear me? I need a sensible person.'],
    espen: ['Espen? Ideas? Sensible ones?', 'Espen. Talk to me. Not about ghosts.', 'Espen, are you up there? Please say yes.'],
  },
  dag: {
    kjell: ['Kjell? You up there?', 'Kjell. What would the manual do?', 'Kjell, I\'m thinking. It\'s going slowly.'],
    dag: [],
    espen: ['Espen? What would the podcast do?', 'Espen. Any ideas? Real ones?', 'Espen, you there? It\'s me. Dag. From the cellar.'],
  },
  espen: {
    kjell: ['Kjell! Kjell. I\'m stuck. What would you do?', 'Kjell? It\'s me. From above. Like a ghost.', 'Kjell, quick question. What do we do?'],
    dag: ['Dag! Dag. Talk to me. I\'m in the attic and I have questions.', 'Dag? Are you eating? Stop eating and help.', 'Dag, what\'s the plan? You always have a plan. It\'s usually lunch.'],
    espen: [],
  },
}

const TIER3_QUIPS: Record<HeroId, readonly string[]> = {
  kjell: ['Right. Very clear. I\'m writing it down.', 'Noted. In triplicate. Thank you.'],
  dag: ['Got it. Simple as jam.', 'Right. Loud and clear.'],
  espen: ['Obviously! I was just checking if YOU knew.', 'Knew it. Totally knew it. On it!'],
}

const AFTER_WIN: readonly (readonly [HeroId | 'to', string])[] = [
  ['to', 'We did it. Brunhilde\'s running.'],
  ['to', 'Next Friday: an actual costume party. I\'ve checked.'],
]

export function hint(c: Ctx, to: HeroId): HandlerResult {
  return (function* (): Script {
    const me = c.hero
    const step = c.is(F.won) ? null : nextStep(c, me, to)
    const stepHits = step ? c.bump('hint.' + step.id) : 0
    const opener = !c.is(F.won) && stepHits <= 1 ? contextualOpener(c, me, to) : null
    yield c.say(opener ?? c.pick(OPENERS[me][to]))
    if (c.is(F.won)) {
      for (const [who, line] of AFTER_WIN) yield who === 'to' ? c.sayAs(to, line) : c.say(line)
      return
    }
    if (!step) {
      yield c.sayAs(to, 'I think we\'ve done everything. Now we wait for midnight. It\'s always nearly midnight here.')
      return
    }
    const level: 0 | 1 | 2 = stepHits >= 3 ? 2 : stepHits === 2 ? 1 : 0
    const lines = step.lines(c)
    const theirs = lines[to]
    const mine = lines[me]
    if (theirs) yield c.sayAs(to, theirs[level])
    if (mine && (level === 0 || !theirs)) yield c.say(mine[level])
    else if (level === 1) yield c.say(c.by({ kjell: 'Right. Noted. Thank you.', dag: 'Right. Makes sense.', espen: 'Obviously. I knew that. I was testing you.' }))
    else if (level === 2) yield c.say(c.pick(TIER3_QUIPS[me]))
  })()
}

// ---------------------------------------------------------------------------
// LOOK AT a friend's portrait
// ---------------------------------------------------------------------------

export function lookHero(c: Ctx, at: HeroId): HandlerResult {
  const me = c.hero
  if (at === me) return c.pick(['That\'s me. Still a rabbit.', 'Me. On a good day.'])
  if (c.is(F.won)) return c.pick(['My friend. We got out. We got the battery.', 'Best night ever. Don\'t tell him I said that.'])
  const jealous = jealousLook(c, me, at)
  if (jealous) return jealous
  const flop = c.is(F.earsFlop)
  const key = `${me}>${at}`
  const lines: Record<string, readonly string[]> = {
    'kjell>dag': ['Dag. Somewhere under my feet, eating something.', 'Dag. He\'d survive a shipwreck, as long as it had a pantry.', 'Dag. The calmest man in any cellar in Norway.'],
    'kjell>espen': flop
      ? ['Espen. His ears have given up. Like the rest of us.', 'Espen. Somewhere above me, being thrilled with floppy ears.']
      : ['Espen. Somewhere above me, being thrilled.', 'Espen. His ears are held up with coat hangers. Mine are held up with worry.', 'Espen. If he says "episode twelve" once more, I\'ll send him a strongly worded note.'],
    'dag>kjell': ['Kjell. Upstairs, worrying about his car.', 'Kjell. The only man I know who irons a rabbit suit.', 'Kjell. He\'s probably reading the manual to himself for comfort.'],
    'dag>espen': ['Espen. Way up there, talking to ghosts.', 'Espen. Eleven listeners, and his mum is three of them.', 'Espen. Small, loud and happy. Like a kettle.'],
    'espen>kjell': ['Kjell. Downstairs. He\'ll be fine. Probably.', 'Kjell. If he\'s quiet, he\'s reading the manual.', 'Kjell. My co-host. He doesn\'t know he\'s my co-host.'],
    'espen>dag': ['Dag. In the cellar. Probably happy.', 'Dag. If there\'s food in this house, he\'s sitting on it.', 'Dag. The strongest man on the podcast.'],
  }
  return c.pick(lines[key] ?? ['A friend.'])
}
