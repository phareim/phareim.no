/**
 * Cross-floor buddy comedy:
 * - Room-specific switch check-ins (soft, interruptible one-shots when switching hero)
 * - Jealous inventory & room remarks (for LOOK AT portrait & TALK TO openers)
 * - 3-way intercom conference calls (TALK TO any dumbwaiter hatch)
 * - Absurd dumbwaiter reaction chains (custom multi-voice sends + ping-pong backlash)
 *
 * Every line stays <= 100 chars and uses only the pixel font's character set.
 */
import type { ActorId, Ctx, HandlerResult, HeroId, ItemId, RoomId, Script } from '../types'
import { HERO_IDS } from '../types'
import { F } from './flags'

type Beat = readonly [who: ActorId, text: string]

interface SwitchGossip {
  id: string
  to: HeroId
  room: RoomId
  when?: (c: Ctx, from: HeroId) => boolean
  beats: readonly Beat[]
}

/** Room-specific & milestone check-ins when switching to a friend. */
export const SWITCH_GOSSIP: readonly SwitchGossip[] = [
  // Ground floor (Kjell)
  {
    id: 'sw.kjell.parlour.ghost',
    to: 'kjell',
    room: 'parlour',
    when: c => c.is('parlour.met'),
    beats: [
      ['kjell', 'Espen, there is a literal ghost drinking lemon tea right beside me.'],
      ['espen', 'Ask if she subscribes to podcasts! Wait, ask if she has Wi-Fi!'],
    ],
  },
  {
    id: 'sw.kjell.parlour.moose',
    to: 'kjell',
    room: 'parlour',
    beats: [
      ['kjell', 'Dag, there\'s a moose head wearing a party hat in here.'],
      ['dag', 'Sounds like he dressed better for quiz night than we did.'],
    ],
  },
  {
    id: 'sw.kjell.kitchen.fridge',
    to: 'kjell',
    room: 'kitchen',
    when: c => !c.is(F.catMonocle),
    beats: [
      ['kjell', 'Dag, the fridge hums in B flat and the cat hates my ears.'],
      ['dag', 'Classic fridge cat. Don\'t offer her my jam.'],
    ],
  },
  {
    id: 'sw.kjell.kitchen.thaw',
    to: 'kjell',
    room: 'kitchen',
    when: c => c.is(F.furnaceLit) && !c.is(F.glovesTaken),
    beats: [
      ['kjell', 'The kitchen freezer is weeping puddles onto my paws. Good fire, Dag!'],
      ['dag', 'Any time. Mostly Kjell\'s manual\'s doing. Wait, forget I said that.'],
    ],
  },
  {
    id: 'sw.kjell.conservatory.gustav',
    to: 'kjell',
    room: 'conservatory',
    when: c => !c.is(F.gustavFed),
    beats: [
      ['kjell', 'Guys, a wardrobe-sized plant is eyeing my rabbit tail.'],
      ['dag', 'Give him a snack. Not my sandwich. Never my sandwich.'],
    ],
  },
  {
    id: 'sw.kjell.conservatory.snore',
    to: 'kjell',
    room: 'conservatory',
    when: c => c.is(F.gustavFed),
    beats: [
      ['kjell', 'Gustav is snoring like a broken tuba. Best sound all night.'],
      ['dag', 'That\'s the power of a pocket-warmed ham sandwich.'],
    ],
  },
  {
    id: 'sw.kjell.foyer.stairs',
    to: 'kjell',
    room: 'foyer',
    when: c => c.is('foyer.doorTries') || c.is('foyer.phoneCalls'),
    beats: [
      ['kjell', 'Back in the foyer. The stairs are still sulking on the ceiling.'],
      ['espen', 'Keep them up there! I\'m getting incredible attic acoustics!'],
    ],
  },

  // Cellar (Dag)
  {
    id: 'sw.dag.pantry.jam',
    to: 'dag',
    room: 'pantry',
    beats: [
      ['dag', 'Still in the pantry. Forty jars of 1987 lingonberry, zero complaints.'],
      ['kjell', 'Dag, please remember we came here for a twelve-volt battery.'],
    ],
  },
  {
    id: 'sw.dag.boiler.bones',
    to: 'dag',
    room: 'boiler',
    when: c => c.is('bones.met') && !c.is(F.furnaceLit),
    beats: [
      ['dag', 'Mr Bones\' jaw fell off again. Nice fella, terrible circulation.'],
      ['espen', 'Get him to rattle into the dumbwaiter! I need sound effects!'],
    ],
  },
  {
    id: 'sw.dag.boiler.cosy',
    to: 'dag',
    room: 'boiler',
    when: c => c.is(F.furnaceLit),
    beats: [
      ['dag', 'Nice and toasty down here. I could retire in this boiler room.'],
      ['kjell', 'Did you use Brunhilde\'s manual to light that? Don\'t answer.'],
    ],
  },
  {
    id: 'sw.dag.lab.battery',
    to: 'dag',
    room: 'lab',
    beats: [
      ['dag', 'Kjell! Good news: car battery. Bad news: bolted into a lightning machine.'],
      ['kjell', 'Don\'t scratch the terminals, Dag! And don\'t touch the coils!'],
    ],
  },
  {
    id: 'sw.dag.lab.cat',
    to: 'dag',
    room: 'lab',
    when: c => c.is(F.catInBooth),
    beats: [
      ['dag', 'Mrs Whiskers is sitting in the glass booth like she\'s at the salon.'],
      ['espen', 'Reverse polarity! Nine lives! Episode twelve is winning a prize!'],
    ],
  },

  // Attic (Espen)
  {
    id: 'sw.espen.storeroom.margit',
    to: 'espen',
    room: 'storeroom',
    when: c => c.is('storeroom.interviewed'),
    beats: [
      ['espen', 'Back with Margit! She hasn\'t blinked once. Pure pro.'],
      ['kjell', 'She\'s made of wood, Espen. Please focus on the roof.'],
    ],
  },
  {
    id: 'sw.espen.storeroom.ears',
    to: 'espen',
    room: 'storeroom',
    when: c => c.is(F.earsFlop),
    beats: [
      ['espen', 'My ears flop over my eyes now, but the radio reception is crystal!'],
      ['dag', 'Welcome to the floppy-hood club. Much better for naps.'],
    ],
  },
  {
    id: 'sw.espen.study.bat',
    to: 'espen',
    room: 'study',
    when: c => !c.is(F.batFed),
    beats: [
      ['espen', 'Guys! There\'s a theatrical vampire bat in a knitted cape up here!'],
      ['dag', 'Sounds peckish. Vampires probably like lingonberries. Maybe.'],
    ],
  },
  {
    id: 'sw.espen.study.fed',
    to: 'espen',
    room: 'study',
    when: c => c.is(F.batFed),
    beats: [
      ['espen', 'Count Flapula is slurping 1987 jam on a rafter. Truly majestic.'],
      ['dag', 'That was a good jar, too. Tell him to save me a spoonful.'],
    ],
  },
  {
    id: 'sw.espen.roof.storm',
    to: 'espen',
    room: 'roof',
    beats: [
      ['espen', 'Kjell! I can see Brunhilde from the roof! Her hazards are blinking!'],
      ['kjell', 'Don\'t drop anything on her roof box, Espen! Especially not yourself!'],
    ],
  },
] as const

/** Soft, non-blocking room gossip fired once per unique situation on hero switch. */
export function switchBanter(c: Ctx, from: HeroId, to: HeroId): HandlerResult {
  const room = c.actor(to).room
  if (!room || room === 'driveway') return
  const pick = SWITCH_GOSSIP.find(g =>
    g.to === to && g.room === room && !c.is('banter.' + g.id) && (!g.when || g.when(c, from)))
  if (!pick) return
  c.set('banter.' + pick.id)
  return (function* (): Script {
    for (const [who, text] of pick.beats) yield c.sayAs(who, text)
  })()
}

// ---------------------------------------------------------------------------
// Jealous inventory & room remarks (LOOK AT portrait + TALK TO openers)
// ---------------------------------------------------------------------------

/** What `me` says when looking at `at`'s portrait while `at` holds a notable item. */
export const JEALOUS_ITEM_LINES: Partial<Record<ItemId, Partial<Record<HeroId, Partial<Record<HeroId, string>>>>>> = {
  sandwich: {
    dag: {
      kjell: 'Kjell\'s holding MY sandwich. Hope he keeps it at pocket temperature.',
      espen: 'Espen has my sandwich! If he interviews it, I\'m climbing the dumbwaiter.',
    },
    kjell: {
      dag: 'Dag\'s guarding that ham sandwich like it\'s the Norwegian gold reserve.',
      espen: 'Espen got Dag\'s sandwich?! I\'m the one facing a man-eating plant!',
    },
    espen: {
      dag: 'Dag has ham. I have cobwebs and a wooden guest. Unfair.',
      kjell: 'Kjell got Dag\'s legendary sandwich! Where\'s MY attic snack?!',
    },
  },
  cat: {
    espen: {
      kjell: 'Kjell gets to carry the haunted professor-cat and I get dust!',
      dag: 'Dag\'s cuddling the haunted cat! Save me an interview, Dag!',
    },
    dag: {
      kjell: 'Kjell\'s carrying a monocled cat like a very anxious butler.',
      espen: 'Espen took Mrs Whiskers to the attic? Send her down to the booth!',
    },
    kjell: {
      dag: 'Dag\'s holding Mrs Whiskers. She looks far calmer with him than with me.',
      espen: 'Why does Espen have the cat?! She hates microphones!',
    },
  },
  sardines: {
    kjell: {
      dag: 'Dag\'s staring at that sealed sardine tin. Even he can\'t beat 1987 steel.',
      espen: 'Espen\'s waving my sardine tin around like a paranormal relic.',
    },
    dag: {
      kjell: 'Kjell\'s still clutching the unopenable sardines. Pure stubbornness.',
      espen: 'Espen has the sardines. Ghosts don\'t have tin openers either, pal.',
    },
    espen: {
      kjell: 'Kjell\'s guarding a cursed tin of 1987 fish. Very jealous.',
      dag: 'Dag\'s trying to stare a sardine tin open. Respect the effort.',
    },
  },
  jam: {
    dag: {
      kjell: 'Kjell has my lingonberry jam! Don\'t spill it on your manual!',
      espen: 'Espen\'s got my 1987 jam. Better be going to a worthy cause.',
    },
    kjell: {
      dag: 'Dag\'s hugging a jar of 1987 jam like a prize trophy.',
      espen: 'Espen has Dag\'s jam. Hope he doesn\'t feed it to the rafters.',
    },
    espen: {
      dag: 'Dag\'s hoarding all the lingonberry jam in the cellar. Typical.',
      kjell: 'Kjell has jam AND a ghost? I need to upgrade my floor.',
    },
  },
  manual: {
    kjell: {
      dag: 'Dag has Brunhilde\'s manual! Don\'t dog-ear page 114, Dag!',
      espen: 'Espen has Brunhilde\'s manual. There are no ghosts in chapter nine!',
    },
    dag: {
      kjell: 'Kjell\'s probably reading chapter nine to himself for comfort.',
      espen: 'Espen\'s holding Kjell\'s Volvo manual. Kjell must be sweating.',
    },
    espen: {
      kjell: 'Kjell\'s clutching his Volvo manual like a spellbook.',
      dag: 'Dag\'s got Kjell\'s precious manual near a furnace. Bold move.',
    },
  },
  monocle: {
    kjell: {
      espen: 'Espen\'s posing with a brass monocle up there. Send it down!',
      dag: 'Dag\'s wearing a monocle in the cellar like a jam baron.',
    },
    dag: {
      espen: 'Espen found a fancy monocle. Fancy ears, fancy eye.',
      kjell: 'Kjell has the monocle. Looking very scholarly in those rabbit ears.',
    },
    espen: {
      kjell: 'Kjell\'s flashing my monocle downstairs. I found it first!',
      dag: 'Dag took the monocle?! Now he looks like the lord of the pantry.',
    },
  },
  poker: {
    dag: {
      kjell: 'Kjell\'s strutting around with a ghost\'s fireplace poker. Fancy.',
    },
    espen: {
      kjell: 'I did the whole chimney seance and Kjell gets the cool iron poker!',
    },
  },
  gloves: {
    dag: {
      kjell: 'Kjell\'s wearing yellow rubber gloves over bunny paws. Bold look.',
      espen: 'Espen stole Kjell\'s washing-up gloves. Very lab-chic.',
    },
    espen: {
      kjell: 'Kjell got yellow electrical gloves! I want rubber safety gear too!',
      dag: 'Dag\'s got yellow rubber gloves. Definitely not doing the dishes.',
    },
    kjell: {
      dag: 'Dag has my rubber gloves! Send those up before I touch a live cable!',
      espen: 'Espen took my electrical gloves! Give them back, you menace!',
    },
  },
  clockkey: {
    dag: {
      kjell: 'Kjell\'s got the slimy brass clock key. Big moment coming up.',
      espen: 'Espen\'s waving Kjell\'s clock key in the attic. Send it down!',
    },
    espen: {
      kjell: 'Kjell has the legendary slimy clock key! Almost midnight!',
      dag: 'Dag\'s holding the foyer clock key. Wrong floor for clocks, Dag.',
    },
    kjell: {
      dag: 'Dag has my clock key! Send it up before 11:59 lasts forever!',
      espen: 'Espen has the clock key! Don\'t drop it off the roof!',
    },
  },
  labkey: {
    kjell: {
      dag: 'Dag got a lightning-bolt iron key. Why do I never get cool keys?',
      espen: 'Espen\'s admiring Dag\'s lightning key. Wrong floor, pal.',
    },
    espen: {
      dag: 'Dag has a lightning-bolt key! That belongs on my podcast cover!',
      kjell: 'Kjell\'s got Dag\'s lightning key. Send it back to the cellar!',
    },
    dag: {
      kjell: 'Kjell borrowed my lightning key. Nothing downstairs unlocks itself.',
      espen: 'Espen\'s hoarding my lab key in the attic. Classic Espen.',
    },
  },
  oil: {
    espen: {
      kjell: 'Kjell\'s hoarding 1987 olive oil while my roof rod stays rusted!',
      dag: 'Dag has the olive oil! Please don\'t fry potatoes with it, Dag!',
    },
    dag: {
      kjell: 'Kjell\'s holding thirty-nine-year-old olive oil. Smooth.',
      espen: 'Espen has the smoothie oil. Hope he doesn\'t slip on the slates.',
    },
    kjell: {
      dag: 'Dag\'s sniffing my 1987 olive oil in the cellar. It\'s for rust!',
      espen: 'Espen\'s got the cooking oil. Keep it off the rabbit fur.',
    },
  },
  letters: {
    kjell: {
      espen: 'Espen\'s reading somebody\'s 1920s love letters. Shameless.',
      dag: 'Dag\'s reading romantic sea-captain mail in the cellar.',
    },
    dag: {
      espen: 'Espen\'s obsessed with a 1920s beard named Sigurd. Fair enough.',
      kjell: 'Kjell\'s got Hedvig\'s love letters. Don\'t get tear stains on them.',
    },
    espen: {
      kjell: 'Kjell has my podcast evidence! Those letters are pure gold!',
      dag: 'Dag\'s reading Torvald\'s letters! Mind the jam fingers!',
    },
  },
  matches: {
    dag: {
      kjell: 'Kjell\'s guarding our single match like an Olympic torch.',
      espen: 'Espen has our ONLY match?! Send it down before the attic burns!',
    },
    espen: {
      kjell: 'Kjell has one match and three hundred percent anxiety about it.',
      dag: 'Dag\'s got the one match. No pressure, big guy.',
    },
    kjell: {
      dag: 'Dag has our only match. Please don\'t sneeze on it, Dag.',
      espen: 'Why does Espen have our ONLY match?! Put it down!',
    },
  },
  umbrella: {
    dag: {
      kjell: 'Kjell\'s carrying a disappointed wooden duck indoors. Brave.',
    },
    espen: {
      kjell: 'Kjell gets a duck umbrella while I\'m soaked on the roof!',
    },
  },
}

/** Room-specific portrait observations when no rare item steals focus. */
export const ROOM_LOOK_LINES: Partial<Record<RoomId, Partial<Record<HeroId, string>>>> = {
  parlour: {
    dag: 'Kjell\'s having ghost tea in the parlour. Save me a biscuit.',
    espen: 'Kjell\'s chatting with a REAL ghost! I\'m so jealous my ears hurt!',
  },
  conservatory: {
    dag: 'Kjell\'s in the greenhouse with a giant hungry plant. Good luck.',
    espen: 'Kjell\'s staring down a carnivorous wardrobe. Great content!',
  },
  kitchen: {
    dag: 'Kjell\'s in the kitchen with a humming fridge and a judgmental cat.',
    espen: 'Kjell\'s in the kitchen. Bet the fridge has a wild EMF reading.',
  },
  boiler: {
    kjell: 'Dag\'s hanging out with a skeleton butler. Oddly calm about it.',
    espen: 'Dag\'s with Mr Bones! Ask him if his skull echoes, Dag!',
  },
  lab: {
    kjell: 'Dag\'s in a mad scientist\'s lab. Please don\'t press random buttons.',
    espen: 'Dag found a secret lightning lab! I\'m in the wrong career!',
  },
  study: {
    kjell: 'Espen\'s rifling through the Professor\'s desk. Mind the ink.',
    dag: 'Espen\'s bargaining with a tiny vampire bat. Classic Friday.',
  },
  roof: {
    kjell: 'Espen\'s on the roof in a thunderstorm in rabbit ears. I can\'t look.',
    dag: 'Espen\'s out in the rain on the roof. Glad I fell down the chute.',
  },
}

/** Priority list of notable items to spark jealous commentary. */
const JEALOUS_PRIORITY: readonly ItemId[] = [
  'cat', 'sardines', 'sandwich', 'clockkey', 'monocle', 'poker',
  'gloves', 'labkey', 'jam', 'oil', 'letters', 'matches', 'manual', 'umbrella',
]

/** Pick a jealous remark for `me` inspecting `at` (rotates held items & room gossip). */
export function jealousLook(c: Ctx, me: HeroId, at: HeroId): string | null {
  const pool: string[] = []
  for (const it of JEALOUS_PRIORITY) {
    if (c.has(it, at)) {
      const line = JEALOUS_ITEM_LINES[it]?.[me]?.[at]
      if (line) pool.push(line)
    }
  }
  const room = c.actor(at).room
  if (room) {
    const rline = ROOM_LOOK_LINES[room]?.[me]
    if (rline) pool.push(rline)
  }
  if (!pool.length) return null
  const n = c.bump(`look.${me}.${at}`)
  // First look always delivers the juiciest jealous/room remark; later looks
  // rotate through the rest and fall through occasionally to classic lines.
  if (n <= pool.length) return pool[n - 1]!
  return n % 2 === 1 ? pool[(n - 1) % pool.length]! : null
}

/**
 * Contextual phone/intercom opener for `TALK TO <portrait>`, reacting to
 * what `to` or the *third* friend is holding or doing right now.
 */
export function contextualOpener(c: Ctx, me: HeroId, to: HeroId): string | null {
  const third = HERO_IDS.find(h => h !== me && h !== to)!
  // First: jealous gossip about what the *other* friend (third) is holding!
  if (c.has('cat', third)) {
    return c.by({
      kjell: `${to === 'dag' ? 'Dag' : 'Espen'}, why does ${third === 'dag' ? 'Dag' : 'Espen'} have the monocled cat? What's our plan?`,
      dag: `${to === 'kjell' ? 'Kjell' : 'Espen'}, ${third === 'kjell' ? 'Kjell' : 'Espen'}'s parading a fancy cat around. What next?`,
      espen: `${to === 'kjell' ? 'Kjell' : 'Dag'}! ${third === 'kjell' ? 'Kjell' : 'Dag'} gets the haunted cat and I get nothing! Ideas?`,
    })
  }
  if (c.has('sandwich', third) && me === 'dag') {
    return `${to === 'kjell' ? 'Kjell' : 'Espen'}, tell ${third === 'kjell' ? 'Kjell' : 'Espen'} not to squish my sandwich. Any ideas?`
  }
  if (c.has('sardines', to)) {
    return c.by({
      kjell: `${to === 'dag' ? 'Dag' : 'Espen'}, did you open those sardines yet? Also, what now?`,
      dag: `${to === 'kjell' ? 'Kjell' : 'Espen'}, still fighting that sardine tin? Got any ideas?`,
      espen: `${to === 'kjell' ? 'Kjell' : 'Dag'}, any luck with the cursed fish tin? What's our move?`,
    })
  }
  if (c.has('manual', 'dag') && me === 'kjell' && to === 'dag') {
    return 'Dag? Please tell me Brunhilde\'s manual is intact. What\'s the plan?'
  }
  const toRoom = c.actor(to).room
  if (toRoom === 'roof') {
    return me === 'kjell'
      ? 'Espen! Hold onto the railing! Are we any closer to a battery?'
      : 'Espen, you sound very windy up there. What\'s the plan?'
  }
  if (toRoom === 'lab') {
    return me === 'kjell'
      ? 'Dag, don\'t lick anything glowing in that lab. What should we do?'
      : 'Dag! You\'re in a real mad-scientist lab! What\'s our next move?'
  }
  if (toRoom === 'parlour') {
    return me === 'espen'
      ? 'Kjell! Put Aunt Hedvig on speaker! Wait, also, what do we do next?'
      : 'Kjell, how\'s the ghost tea up there? Got a plan?'
  }
  if (toRoom === 'conservatory') {
    return me === 'dag'
      ? 'Kjell, did the giant plant eat you yet? Need an idea?'
      : 'Kjell! Is Gustav chewing the furniture? What\'s our next step?'
  }
  return null
}

// ---------------------------------------------------------------------------
// 3-Way Cross-Floor Intercom Conference Calls (TALK TO dumbwaiter hatch)
// ---------------------------------------------------------------------------

interface ConferenceCall {
  id: string
  when?: (c: Ctx) => boolean
  beats: readonly Beat[]
}

export const INTERCOM_CALLS: readonly ConferenceCall[] = [
  {
    id: 'ic.ears',
    when: c => c.is(F.earsFlop),
    beats: [
      ['espen', 'Testing dumbwaiter acoustics! My ears flop now, by the way!'],
      ['kjell', 'You pulled wire out of a rented rabbit suit?!'],
      ['dag', 'Relax, Kjell. We\'re definitely not getting the deposit back anyway.'],
    ],
  },
  {
    id: 'ic.sardines',
    when: c => c.who('sardines') !== null,
    beats: [
      ['kjell', 'Quick status check: has anyone defeated the 1987 sardine tin?'],
      ['dag', 'Negative. Even Swedish steel fears that seam.'],
      ['espen', 'I\'m telling you, it\'s a cursed artefact. Send it up, I\'ll scan it!'],
    ],
  },
  {
    id: 'ic.furnace',
    when: c => c.is(F.furnaceLit) && !c.is(F.won),
    beats: [
      ['kjell', 'The radiators are glorious, Dag! What did you use for kindling?'],
      ['dag', 'Oh, you know. Just some very dry, boring paper.'],
      ['espen', 'He totally burned chapter nine, Kjell! I smelled Swedish prose!'],
      ['kjell', 'DAG! MY ASHTRAY CHAPTER!'],
    ],
  },
  {
    id: 'ic.cat',
    when: c => c.is(F.catMonocle) && !c.is(F.catInBooth),
    beats: [
      ['kjell', 'I put a monocle on a cat and she looked at me like a university dean.'],
      ['espen', 'Because she IS the Professor! Read the room, Kjell!'],
      ['dag', 'Whoever she is, send her down. I\'ve got a tiny cushion seat waiting.'],
    ],
  },
  {
    id: 'ic.bat',
    when: c => c.is(F.batFed),
    beats: [
      ['espen', 'Update: Count Flapula is sipping Dag\'s 1987 jam through a straw.'],
      ['dag', 'A bat of culture. Tell him lingonberries pair well with waffles.'],
      ['kjell', 'Why is every creature in this house better fed than me?'],
    ],
  },
  {
    id: 'ic.gustav',
    when: c => c.is(F.gustavFed),
    beats: [
      ['kjell', 'Gustav ate Dag\'s sandwich, burped up a key, and passed out.'],
      ['dag', 'That ham had been maturing in my bunny suit since seven o\'clock.'],
      ['espen', 'Wait - I want a sample of the burp key for the podcast!'],
    ],
  },
  {
    id: 'ic.bones',
    when: c => c.is(F.bonesToppled),
    beats: [
      ['dag', 'Small confession: I gave Mr Bones a pat and he turned into flatpack.'],
      ['kjell', 'You disassembled a butler?! Did you keep the instructions?'],
      ['espen', 'Tell me you recorded the clatter, Dag! PLEASE say you recorded it!'],
    ],
  },
  {
    id: 'ic.quiz',
    beats: [
      ['kjell', 'Reminder: Espen promised tonight was a costume party.'],
      ['espen', 'The flyer said "bring your best bunny ears"! How was I to know?!'],
      ['dag', 'It said "bring your best brain cells", Espen. You didn\'t wear glasses.'],
    ],
  },
  {
    id: 'ic.volvo',
    beats: [
      ['kjell', 'Anyone see a spare twelve-volt battery lying about? Preferably Swedish.'],
      ['dag', 'Just pickled herring, forty jars of jam, and a very formal skeleton.'],
      ['espen', 'I found a bust of Alessandro Volta! He invented batteries! Zero help.'],
    ],
  },
  {
    id: 'ic.lunch',
    beats: [
      ['dag', 'Dumbwaiter conference call: who wants a snack?'],
      ['kjell', 'We are trapped in a haunted villa, Dag!'],
      ['espen', 'Wait, what kind of snack? Are there biscuits in the cellar?'],
    ],
  },
  {
    id: 'ic.podcast',
    beats: [
      ['espen', 'Guys, quick soundcheck for Spøkelsesjegerne Episode Twelve!'],
      ['kjell', 'I did not sign a release form. Especially not in this rabbit suit.'],
      ['dag', 'Say hi to your mum for me. She makes three of your eleven listeners.'],
    ],
  },
  {
    id: 'ic.deposit',
    beats: [
      ['kjell', 'My zipper is stuck, one ear is bent, and my paws are wet.'],
      ['dag', 'My belly seam split back in the car park. Very breezy down here.'],
      ['espen', 'Still better than finishing fourth out of four teams at quiz night.'],
    ],
  },
] as const

/** Play the next unseen relevant 3-way conference call down the dumbwaiter shaft. */
export function* intercomCall(c: Ctx): Script {
  yield c.sfx('bell')
  const avail = INTERCOM_CALLS.filter(x => !x.when || x.when(c))
  const fresh = avail.find(x => !c.is('intercom.' + x.id))
  const chosen = fresh ?? avail[c.bump('intercom.cycle') % avail.length]!
  c.set('intercom.' + chosen.id)
  for (const [who, text] of chosen.beats) yield c.sayAs(who, text)
}

// ---------------------------------------------------------------------------
// Absurd Dumbwaiter Shenanigans (multi-voice sends + ping-pong backlash!)
// ---------------------------------------------------------------------------

export const DUMBWAITER_CHAINS: Partial<Record<ItemId, Partial<Record<`${HeroId}>${HeroId}`, readonly Beat[]>>>> = {
  manual: {
    'kjell>dag': [
      ['kjell', 'Handle with care, Dag. First-edition 1987 Swedish engineering.'],
      ['dag', 'Got the manual. Kjell sounded like he was crying a bit.'],
      ['espen', 'Are you going to burn it, Dag? Say yes for the drama!'],
      ['kjell', 'I CAN HEAR YOU IN THE SHAFT, ESPEN!'],
    ],
    'kjell>espen': [
      ['kjell', 'Sending Brunhilde\'s manual up. Don\'t fold the corners!'],
      ['espen', 'Kjell sent me the Volvo manual! Chapter nine: ashtrays. Chilling.'],
    ],
    'dag>kjell': [
      ['dag', 'Sending the sacred book back up, Kjell. Unburned. Mostly.'],
      ['kjell', 'My manual! Back where it belongs! Nobody touch chapter nine!'],
    ],
    'espen>dag': [
      ['espen', 'Volvo manual heading down to the cellar! Very dry!'],
      ['dag', 'Got the manual. Smells like kindling and Swedish pride.'],
    ],
  },
  matches: {
    'kjell>dag': [
      ['kjell', 'One match, Dag. ONE. Do not sneeze near the shaft.'],
      ['dag', 'Matches. One of them. No pressure, Dag.'],
      ['espen', 'Drop it and we\'re moving into the pantry forever!'],
    ],
    'kjell>espen': [
      ['kjell', 'Sending our only match up. Why am I doing this?'],
      ['espen', 'One match! Should I light something? No, Dag needs this, right?'],
      ['kjell', 'DO NOT LIGHT THE ATTIC, ESPEN!'],
    ],
    'dag>espen': [
      ['dag', 'Up goes the single match. Keep it dry, podcaster.'],
      ['espen', 'One match! The fate of Brunhilde rests in my floppy paws!'],
    ],
    'dag>kjell': [
      ['dag', 'Match coming back up. Still one.'],
      ['kjell', 'The match came back. Still one. Still terrifying.'],
    ],
  },
  oil: {
    'kjell>espen': [
      ['kjell', '1987 olive oil heading up. It pours like a smoothie.'],
      ['espen', 'Oil? Kjell sent me oil. Is this a hint? Is Kjell hinting?'],
      ['dag', 'Smells like a Mediterranean garage all the way down here.'],
    ],
    'kjell>dag': [
      ['kjell', 'Sending thirty-nine-year-old olive oil down. Do not cook with it.'],
      ['dag', '1987 olive oil. Tempting, but something rusty upstairs wants it more.'],
    ],
    'dag>espen': [
      ['dag', 'Sending vintage olive oil straight to the attic!'],
      ['espen', 'Oil! Thick as glue, smells like Greece. Very slippery!'],
    ],
    'espen>kjell': [
      ['espen', 'Oil coming back down! Still smoothie-thick!'],
      ['kjell', 'The oil is back. Still smoothie-thick.'],
    ],
  },
  sardines: {
    'kjell>dag': [
      ['kjell', 'Sending the unopenable sardines down. Try your cellar muscles.'],
      ['dag', 'Sardines! Unopenable sardines. This is cruel, Kjell.'],
      ['espen', 'I heard it clank past! What\'s in the tin?!'],
    ],
    'dag>espen': [
      ['dag', 'Passing the welded sardine tin up. Your problem now, Espen.'],
      ['espen', 'Sardines? Ghosts don\'t eat sardines. Wait. DO ghosts eat sardines?'],
      ['dag', 'If they have a tin opener, tell them to send it down.'],
    ],
    'kjell>espen': [
      ['kjell', 'One indestructible tin of 1987 sardines, going up!'],
      ['espen', 'Sardines? Ghosts don\'t eat sardines. Wait. DO ghosts eat sardines?'],
    ],
    'espen>dag': [
      ['espen', 'Sending the cursed fish tin down to the cellar!'],
      ['dag', 'Sardines! Still welded shut. Still breaking my heart.'],
    ],
    'espen>kjell': [
      ['espen', 'Returning the cursed sardines! Even the attic can\'t open them!'],
      ['kjell', 'The sardines are back. Still shut. Still haunting me.'],
    ],
    'dag>kjell': [
      ['dag', 'Sending the smug little sardine tin back up, Kjell.'],
      ['kjell', 'The sardines are back. Still shut. Still haunting me.'],
    ],
  },
  sandwich: {
    'dag>kjell': [
      ['dag', 'Look after my sandwich, Kjell. Don\'t look it in the pickle.'],
      ['kjell', 'Dag sent his sandwich. It\'s warm. I am weirdly moved.'],
      ['espen', 'Hey! Why does Kjell get ham and I get cobwebs?!'],
    ],
    'dag>espen': [
      ['dag', 'Emergency ham heading up. Don\'t put a microphone near it.'],
      ['espen', 'Dag\'s sandwich! It\'s warm! I\'m honoured and a little frightened.'],
      ['dag', 'Kjell\'s hungry plant probably wants it more than ghosts do.'],
    ],
    'kjell>dag': [
      ['kjell', 'Returning your warm sandwich intact, Dag.'],
      ['dag', 'My sandwich is back! Missed you, buddy.'],
    ],
    'espen>kjell': [
      ['espen', 'Passing Dag\'s legendary warm ham down to Kjell!'],
      ['kjell', 'Dag\'s sandwich! Still warm. Gustav is going to love this.'],
    ],
  },
  monocle: {
    'espen>kjell': [
      ['espen', 'One vintage brass monocle, coming down! Very haunted!'],
      ['kjell', 'A monocle. Why would Espen send me a monocle?'],
      ['dag', 'Try it on, Kjell. See if you look less panicked.'],
    ],
    'espen>dag': [
      ['espen', 'Sending a fancy monocle straight to the cellar!'],
      ['dag', 'A monocle! I look like the landlord of a jam factory.'],
      ['kjell', 'The portrait is on MY floor, you two!'],
    ],
    'dag>kjell': [
      ['dag', 'Sending the monocle up. Wouldn\'t stay on my happy face.'],
      ['kjell', 'A monocle. Now I just need someone with a ring round one eye.'],
    ],
  },
  cat: {
    'kjell>dag': [
      ['kjell', 'Easy, easy. First-class dumbwaiter for Madam.'],
      ['cat', 'Mrrp.'],
      ['dag', 'Kjell just sent me a cat. In a monocle. Okay. Hello, Mrs Whiskers.'],
      ['espen', 'Wait - did a CAT just pass my floor?! Why didn\'t she stop?!'],
    ],
    'kjell>espen': [
      ['kjell', 'Sending Mrs Whiskers up. Be polite or lose a finger.'],
      ['espen', 'A cat came up the dumbwaiter. She looks annoyed at me personally.'],
      ['cat', 'Mrrp.'],
    ],
    'espen>dag': [
      ['espen', 'Express cat delivery to the lab! She swatted my EMF meter!'],
      ['dag', 'Hello, Mrs Whiskers. Welcome to the cellar. Mind the herring.'],
    ],
    'dag>kjell': [
      ['dag', 'Sending Mrs Whiskers back up to the kitchen.'],
      ['kjell', 'Mrs Whiskers is back. She is not amused.'],
    ],
  },
  jam: {
    'dag>espen': [
      ['dag', 'Lingonberry 1987 heading up. Mind the rim, I licked it.'],
      ['espen', 'Jam! Dag sent me jam! ...Wait, you LICKED the rim?!'],
      ['dag', 'Quality control, Espen. Quality control.'],
    ],
    'dag>kjell': [
      ['dag', 'Sending lingonberry jam up to the ground floor.'],
      ['kjell', 'Jam. Thanks, Dag. Completely useless for a Volvo, though.'],
      ['espen', 'Wait, is it red?! Send it up here! My bat wants something red!'],
    ],
    'kjell>espen': [
      ['kjell', 'Relaying Dag\'s jam up to the attic!'],
      ['espen', 'Jam! Red, thick, and deeply 1987! Count Flapula will love this!'],
    ],
    'espen>dag': [
      ['espen', 'Sending the jam back down to the cellar!'],
      ['dag', 'Welcome home, jam.'],
    ],
  },
  letters: {
    'espen>kjell': [
      ['espen', 'Sending 1920s love letters down! Read the beard bit!'],
      ['kjell', 'Love letters? From Espen? ...Oh. They\'re not from Espen.'],
    ],
    'espen>dag': [
      ['espen', 'Historical beard intel coming down the chute!'],
      ['dag', 'Love letters! A sea captain named his beard Sigurd. Respect.'],
    ],
    'kjell>espen': [
      ['kjell', 'Sending Aunt Hedvig\'s letters back up. Keep them dry!'],
      ['espen', 'Torvald\'s letters are back. Still pure podcast gold.'],
    ],
  },
  labkey: {
    'dag>kjell': [
      ['dag', 'Sending a dramatic iron lightning key up for a look.'],
      ['kjell', 'A lightning-shaped iron key. Fits nothing up here. Very dramatic, Dag.'],
    ],
    'dag>espen': [
      ['dag', 'Check out Mr Bones\' lightning key, Espen!'],
      ['espen', 'Whoa, a lightning key! Cool! Probably belongs on Dag\'s floor though.'],
    ],
    'kjell>dag': [
      ['kjell', 'Sending your dramatic lightning key back down, Dag.'],
      ['dag', 'My iron key. Back to the cellar it goes.'],
    ],
  },
  gloves: {
    'kjell>dag': [
      ['kjell', 'Thawed yellow rubber gloves coming down! Very squeaky!'],
      ['dag', 'Rubber gloves. Kjell, are you hinting about the washing up?'],
    ],
    'kjell>espen': [
      ['kjell', 'Passing yellow electrical gloves up for inspection.'],
      ['espen', 'Yellow rubber gloves! Very lab-chic. Kjell\'s going to want these back.'],
    ],
    'dag>kjell': [
      ['dag', 'Returning your squeaky gloves. Not doing the dishes.'],
      ['kjell', 'My rubber gloves. Squeaky and safe.'],
    ],
  },
  clockkey: {
    'kjell>dag': [
      ['kjell', 'Look what Gustav burped up! Slimy brass clock key!'],
      ['dag', 'A brass winding key. For Kjell\'s big clock upstairs, surely?'],
    ],
    'kjell>espen': [
      ['kjell', 'Sending the slimy Gustav clock key up for a look!'],
      ['espen', 'A winding key! Smells like plant burp! Send it back to the foyer!'],
    ],
    'dag>kjell': [
      ['dag', 'Clock key heading back up! Wind that grandfather clock!'],
      ['kjell', 'The clock key! Back where it belongs.'],
    ],
  },
}

/**
 * Run a hilarious dumbwaiter transfer script (sender -> pulley -> receiver +
 * occasional eavesdropper + ping-pong backlash + Sardine World Tour deed).
 */
export function* dumbwaiterReaction(
  c: Ctx,
  item: ItemId,
  from: HeroId,
  to: HeroId,
  up: boolean,
  fallbackArrive?: string,
): Script {
  // Track ping-ponging the same item right back and forth!
  const lastItem = c.flag('dw.lastItem')
  const lastFrom = c.flag('dw.lastFrom')
  const lastTo = c.flag('dw.lastTo')
  const bounced = lastItem === item && lastFrom === to && lastTo === from
  const pongCount = bounced ? c.bump('dw.pong') : (c.set('dw.pong', 0), 0)
  c.set('dw.lastItem', item)
  c.set('dw.lastFrom', from)
  c.set('dw.lastTo', to)

  // Special case: closed jam sent upstairs gets a funny lid complaint!
  const key = `${from}>${to}` as `${HeroId}>${HeroId}`
  let chain = DUMBWAITER_CHAINS[item]?.[key]
  if (item === 'jam' && !c.is(F.jamOpen) && from === 'dag') {
    chain = to === 'espen'
      ? [
        ['dag', 'Sending a closed jar of 1987 jam up. Maybe attic air loosens lids.'],
        ['espen', 'A CLOSED jar?! Your own cellar forearms gave up on it, Dag!'],
      ]
      : [
        ['dag', 'Try opening this 1987 jam lid upstairs, Kjell.'],
        ['kjell', 'Welded shut! You have a literal furnace down there, Dag!'],
      ]
  }

  // First line (sender) before the dumbwaiter pulley sound
  if (pongCount >= 2) {
    yield c.sayAs(from, up ? 'And BACK up it goes! Catch!' : 'And BACK down it goes! Catch!')
  } else if (chain && chain.length > 0) {
    yield c.sayAs(chain[0]![0], chain[0]![1])
  } else {
    yield c.sayAs(from, c.pick(up
      ? ['Sending it up the dumbwaiter.', 'Up it goes.', `Coming up, ${to === 'espen' ? 'Espen' : 'Kjell'}.`]
      : ['Sending it down the dumbwaiter.', 'Down it goes.', `Coming down, ${to === 'dag' ? 'Dag' : 'Kjell'}.`]))
  }

  yield c.sfx('dumbwaiter')
  c.give(item, to)

  // Sardine World Tour deed tracking
  let sardineTourJustDone = false
  if (item === 'sardines') {
    c.set('sardines.seen.' + from)
    c.set('sardines.seen.' + to)
    if (c.is('sardines.seen.kjell') && c.is('sardines.seen.dag') && c.is('sardines.seen.espen') && !c.is(F.sardineTour)) {
      c.set(F.sardineTour)
      sardineTourJustDone = true
    }
  }

  yield c.wait(0.35)

  // Ping-pong backlash on 2nd+ immediate bounce-back
  if (pongCount >= 2) {
    const third = HERO_IDS.find(h => h !== from && h !== to)!
    if (pongCount === 2) {
      yield c.sayAs(to, 'Wait, I JUST sent you that! Are we playing squash with the lift?')
    } else {
      yield c.sayAs(third, 'Will you two stop bouncing stuff past my floor?! The rope is smoking!')
    }
  } else if (chain && chain.length > 1) {
    const rest = chain.slice(1)
    for (const [who, text] of rest) {
      if (who === 'cat') yield c.sfx('cat-meow')
      yield c.sayAs(who, text)
    }
  } else if (fallbackArrive) {
    yield c.sayAs(to, fallbackArrive)
  }

  if (sardineTourJustDone) {
    yield c.sayAs(to, 'All three of us have held this sardine tin now. Still shut. Iconic.')
  }
}
