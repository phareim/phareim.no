/**
 * Every item: its name, what LOOK AT says, what USE on its own does,
 * witty item-on-item combinations, and the dumbwaiter's rules. What an
 * item does to a thing in a room lives on that room's hotspot (`useWith`
 * / `giveWith`).
 *
 * Shared flags (the puzzle state other floors read) are listed in flags.ts.
 */
import type { ItemDef, ItemId } from '../types'
import { F } from './flags'

export const ITEMS: Record<ItemId, ItemDef> = {
  manual: {
    id: 'manual',
    name: 'Volvo manual',
    look: c => c.by({
      kjell: 'Brunhilde\'s owner\'s manual. 312 pages. Forty of them are about the ashtray. I\'ve read them all twice.',
      dag: 'Kjell\'s car manual. Dry. Very dry. Wonderfully flammable.',
      espen: 'Kjell\'s Volvo manual. He reads it at parties.',
    }),
    useAlone: c => c.by({
      kjell: 'Chapter nine: "Your ashtray and you". Not now. Not even I can do chapter nine now.',
      dag: 'I read a page. I feel drier already.',
      espen: 'There\'s nothing about ghosts in here. I checked the index.',
    }),
    verbs: {
      open: c => c.by({
        kjell: 'It falls open at page 114: troubleshooting a dead battery. Step one: "Charge it." Very helpful.',
        dag: 'Dry Swedish prose. Smells like kindling.',
        espen: 'Diagrams of alternators. Not a single ectoplasm chart.',
      }),
    },
    combine: {
      matches: c => c.by({
        kjell: 'Burn Brunhilde\'s manual in my own bare hands? Have you lost your mind?',
        dag: 'Better to light it inside the furnace, where the damp coal can enjoy it.',
        espen: 'Kjell would haunt me forever. And I\'m supposed to be the one hunting ghosts.',
      }),
      oil: 'Oil on Brunhilde\'s manual? That\'s a felony in Sweden.',
      monocle: 'Chapter nine, in distinguished single-eye high definition.',
      letters: 'Brunhilde\'s manual and Torvald\'s letters. Two great love stories.',
      sardines: 'I press the manual onto the sardines. Three hundred pages of gravity, and the tin still wins.',
      keys: 'Car keys on the car manual. Together at last, and still no battery.',
    },
    arrive: {
      dag: 'Got the manual. Kjell sounded like he was crying a bit.',
      espen: 'Kjell sent me the Volvo manual. He\'s finally cracking.',
      kjell: 'My manual! Back where it belongs! Nobody fold the corners!',
    },
  },
  keys: {
    id: 'keys',
    name: 'car keys',
    look: 'Brunhilde\'s keys. The fob is a tiny Volvo 240. Of course it is.',
    useAlone: 'I\'d need a car for that. And a battery for the car.',
    verbs: {
      talk: 'Soon, little Volvo fob. Soon.',
    },
    combine: {
      sardines: 'Brunhilde\'s key is not a tin opener. She\'s a Volvo, not a Swiss army knife.',
      clockkey: 'Car key, clock key. Both need something bigger than me to work.',
      labkey: 'Two keys. Neither opens the other.',
      oil: 'The keys aren\'t rusty. Brunhilde\'s ignition is immaculate. Unlike her battery.',
      monocle: 'A monocle and a tiny Volvo fob. The height of Norwegian elegance.',
    },
    send: c => c.by({
      kjell: 'Brunhilde\'s keys stay with me. They have never left my pocket. Not once. Not even in the sauna.',
      dag: 'They\'re Kjell\'s. I\'d never hear the end of it.',
      espen: 'Kjell would kill me.',
    }),
  },
  sandwich: {
    id: 'sandwich',
    name: 'ham sandwich',
    look: c => c.by({
      dag: 'My emergency sandwich. Ham, butter, a pickle. It has been in my suit all evening. It\'s warm now. Like a friend.',
      kjell: 'Dag\'s sandwich. It\'s warm. I don\'t want to know why.',
      espen: 'Dag\'s sandwich. He\'d want it back.',
    }),
    useAlone: c => c.hero === 'dag'
      ? (c.is(F.dagAte) ? 'I\'m full of jam. The sandwich can wait. The sandwich understands.' : 'Not yet. It\'s an emergency sandwich. This isn\'t an emergency yet. It\'s close.')
      : 'It isn\'t mine to eat.',
    verbs: {
      talk: c => c.by({
        dag: 'Hang in there, old pal.',
        kjell: 'I\'m not talking to a pocket-warmed sandwich.',
        espen: 'Any ghostly vibrations, sandwich? No. Just ham.',
      }),
    },
    combine: {
      jam: c => c.is(F.jamOpen)
        ? 'Ham, butter, pickle, lingonberry. A Nordic power move. Tempting, but save both for the mission.'
        : 'I can\'t spread jam through a closed lid. Believe me, I thought about it.',
      sardines: 'Surf and turf, 1987 style. Except the surf is welded shut.',
      oil: 'It already has butter. Adding 1987 olive oil would cross a line.',
      cat: 'Mrs Whiskers smells Dag\'s pickle and flattens her ears in protest.',
      emf: function* (c) {
        yield c.sfx('emf')
        yield c.say('Beep! Warm ham gives off an aura. A delicious, pocket-temperature aura.')
      },
    },
    send: c => {
      if (c.hero === 'dag' && !c.is(F.dagAte)) {
        return c.pick([
          'No. The sandwich stays with me. We\'ve been through a lot tonight.',
          'I\'m not sending my sandwich anywhere. I\'m hungry. There\'s jam down here but I can\'t get into it.',
        ])
      }
      return undefined
    },
    arrive: {
      kjell: 'Dag sent his sandwich. He must really trust me. Or he found something better.',
      espen: 'Dag\'s sandwich! It\'s warm! I\'m honoured and a little frightened.',
      dag: 'My sandwich is back! Missed you, buddy.',
    },
  },
  emf: {
    id: 'emf',
    name: 'EMF meter',
    look: c => c.by({
      espen: 'My EMF meter. It measures electromagnetic fields, which is how you find ghosts. It beeps near fridges, too. Ghosts love fridges.',
      kjell: 'Espen\'s ghost beeper.',
      dag: 'Espen\'s beeper.',
    }),
    useAlone: function* (c) {
      yield c.sfx('emf')
      yield c.say(c.pick([
        'Beep. Beep. Beeeep. Either a ghost or my own phone.',
        'Nothing. The ghosts are being coy.',
        'It\'s picking something up. It\'s picking up the storm. And possibly me.',
      ]))
    },
    verbs: {
      talk: 'Testing, testing, one two. Episode twelve.',
    },
    combine: {
      matches: 'Fire doesn\'t haunt, Espen. Fire just burns.',
      monocle: function* (c) {
        yield c.sfx('emf')
        yield c.say('Beep! The monocle is off the charts! Either it\'s haunted, or it\'s brass.')
      },
      letters: function* (c) {
        yield c.sfx('emf')
        yield c.say('Beep. Romantic paranormal energy. Episode thirteen material.')
      },
      cat: function* (c) {
        yield c.sfx('emf')
        yield c.say('BEEEEEP! This cat is 100 percent haunted. Or 100 percent professor.')
      },
      jam: function* (c) {
        yield c.sfx('emf')
        yield c.say('Nothing. 1987 lingonberries are spiritually at peace.')
      },
      sardines: function* (c) {
        yield c.sfx('emf')
        yield c.say('Beep! A sealed tin of ancient fish. Deeply cursed.')
      },
    },
    send: c => c.hero === 'espen' ? 'The meter stays with me. It\'s the only thing on this podcast with a proper job.' : undefined,
  },
  matches: {
    id: 'matches',
    name: 'matchbox',
    look: 'A box of matches. I shook it: one match left. One. The pressure.',
    useAlone: 'I\'m not wasting our only match on nothing.',
    verbs: {
      open: 'I peek inside. Still one match. Still judging me.',
    },
    combine: {
      oil: '1987 olive oil and our only match. That\'s how you lose a rabbit suit.',
      sardines: 'Heating an unopened tin with one match? That\'s just sad.',
      jam: 'One match won\'t warm a 1987 lid. It needs a proper fire.',
      letters: 'Burn Torvald\'s love letters? Hedvig would never let us out of this house.',
      gloves: 'Melting our only electrical gloves would be a bold strategy.',
    },
    arrive: {
      dag: 'Matches. One of them. No pressure, Dag.',
      espen: 'One match! Should I light something? No, Dag needs this, right?',
      kjell: 'The match came back. Still one. Still terrifying.',
    },
  },
  oil: {
    id: 'oil',
    name: 'cooking oil',
    look: 'A bottle of olive oil, 1987. It has gone thick, like a smoothie. It still pours. Just about.',
    useAlone: 'I\'m not drinking it.',
    verbs: {
      open: 'The cork pops out with a thick gloop. Smells like a Mediterranean garage.',
    },
    combine: {
      jam: c => c.is(F.jamOpen)
        ? 'Olive oil in lingonberry jam? That\'s an international incident.'
        : 'Now the lid is slippery AND stuck. Great thinking.',
      sardines: 'Olive oil on sardines. Technically a recipe. Still welded shut.',
      gloves: 'Oily rubber gloves. Now I\'d drop everything, safely.',
      poker: 'Oiling a poker just makes it a slippery lightning conductor.',
      cat: 'Oil near Mrs Whiskers? I like having ten fingers.',
    },
    arrive: {
      espen: 'Oil? Kjell sent me oil. Is this a hint? Is Kjell hinting?',
      dag: '1987 olive oil. Tempting, but something rusty upstairs probably wants it more.',
      kjell: 'The oil is back. Still smoothie-thick.',
    },
  },
  sardines: {
    id: 'sardines',
    name: 'sardine tin',
    look: 'A tin of sardines. No ring pull. No tin opener. A tin you can only look at.',
    useAlone: 'It won\'t open. I tried my teeth. I have regrets.',
    verbs: {
      open: 'No ring pull, no seam, no mercy. 1987 Swedish steel.',
      pull: 'There is nothing to pull. Just smug, sealed metal.',
    },
    combine: {
      poker: 'I jam the poker against the seam. The tin laughs in 1987 Swedish steel.',
      cat: 'She inspects the sealed tin through her monocle and gives me a failing grade.',
      gloves: 'Better grip, zero progress. The tin remains undefeated.',
      jam: 'Lingonberry sardines. Dag would try it. Once.',
      monocle: 'Close up, the little fish on the label look deeply sympathetic.',
      umbrella: 'I tap it with the duck. The duck has lost faith in both of us.',
      labkey: 'A lightning key against a sardine tin. Even electricity gives up.',
      clockkey: 'I try winding the tin like a clock. No sardines emerge.',
    },
    arrive: {
      dag: 'Sardines! Unopenable sardines. This is cruel, Kjell.',
      espen: 'Sardines? Ghosts don\'t eat sardines. Wait. DO ghosts eat sardines?',
      kjell: 'The sardines are back. Still shut. Still haunting me.',
    },
  },
  umbrella: {
    id: 'umbrella',
    name: 'umbrella',
    look: 'A black umbrella with a duck-head handle. The duck looks disappointed in me.',
    useAlone: 'Opening an umbrella indoors is bad luck. And we\'re already having a night.',
    verbs: {
      open: 'Opening an umbrella indoors? Tonight of all nights? Absolutely not.',
      talk: 'I whisper to the duck. The duck stares straight ahead. Stoic.',
    },
    combine: {
      poker: 'Dual-wielding an umbrella and a poker. The duck approves. I don\'t.',
      gloves: 'Rubber gloves and a wooden duck. Peak storm fashion.',
      cat: 'She eyes the duck head. The duck eyes her back. Stalemate.',
    },
    send: () => 'It\'s too long for the dumbwaiter.',
  },
  monocle: {
    id: 'monocle',
    name: 'monocle',
    look: c => c.by({
      espen: 'The Professor\'s spare monocle. Brass rim, a chain, a tiny engraving: O.V.',
      kjell: 'A monocle. The one in the portrait. Or its twin.',
      dag: 'A monocle. Fancy.',
    }),
    useAlone: c => c.by({
      kjell: 'I put it in my eye. I can see less. I look like a lawyer. I take it out.',
      dag: 'It won\'t stay in. My face is too happy.',
      espen: 'I look distinguished. And like I can only see from one eye. Which is true.',
    }),
    combine: {
      letters: 'Now I can read about Torvald\'s beard with one very distinguished eye.',
      jam: 'Through the lens, the lingonberries look enormous. And still locked in.',
      clockkey: 'Tiny teeth, tiny wings, tiny bit of Gustav slime. Lovely.',
    },
    arrive: {
      kjell: 'A monocle. Why would Espen send me a monocle?',
      dag: 'A monocle! I look like the landlord of a jam factory.',
      espen: 'The monocle came back! Did nobody downstairs want to look fancy?',
    },
  },
  letters: {
    id: 'letters',
    name: 'letters',
    look: function* (c) {
      if (!c.is(F.lettersRead)) {
        c.set(F.lettersRead)
        yield c.say('Love letters, tied with a ribbon. "My dearest Hedvig," from someone called Torvald.')
        yield c.say('"…and Sigurd sends his love, too. He has grown two inches this winter and I have combed him every evening, thinking of you."')
        yield c.say('Sigurd is… his beard. He named his beard Sigurd. Torvald, you absolute legend.')
        return
      }
      yield c.say('Torvald\'s letters to Hedvig. His beard was called Sigurd. I will never forget this.')
    },
    verbs: { open: 'I\'ve read them. Sigurd the beard. It\'s all in there.' },
    combine: {
      cat: 'She glances at Torvald\'s handwriting and gives a tiny, fond snort.',
    },
    arrive: {
      kjell: 'Love letters? From Espen? …Oh. They\'re not from Espen.',
      dag: 'Love letters! A sea captain named his beard Sigurd. Respect.',
      espen: 'Torvald\'s letters are back. Still pure podcast gold.',
    },
  },
  jam: {
    id: 'jam',
    name: s => s.flags[F.jamOpen] ? 'open jam jar' : 'jar of jam',
    look: c => c.is(F.jamOpen)
      ? 'Lingonberry jam, 1987, open at last. It smells like a Sunday.'
      : 'A jar of lingonberry jam. The label says LINGON 1987 in the Professor\'s handwriting.',
    useAlone: function* (c) {
      if (c.is(F.jamOpen)) {
        yield c.say(c.by({
          dag: 'One more spoonful. For strength. …Two. For balance.',
          kjell: 'It\'s Dag\'s jam, really.',
          espen: 'I\'m not a jam person. I\'m a ghost person.',
        }))
        return
      }
      yield c.pose('strain', 1.2)
      yield c.say(c.by({
        dag: 'Nnngh. Stuck. 1987 was a strong year for lids.',
        kjell: 'It won\'t open. Nothing in this house opens.',
        espen: 'Welded shut by time itself.',
      }))
    },
    verbs: {
      open: function* (c) {
        if (c.is(F.jamOpen)) { yield c.say('It\'s already open. Smells like autumn and triumph.'); return }
        yield c.pose('strain', 1.2)
        yield c.say('Stuck solid. My gran always warmed a stubborn lid.')
      },
    },
    combine: {
      gloves: c => c.is(F.jamOpen)
        ? 'Yellow gloves and open jam. I\'m not making a mess.'
        : 'Extra rubber grip! Still won\'t budge. 1987 laughs at yellow rubber.',
      cat: 'A cat does not eat lingonberries. A professor does, with waffles, not from a jar.',
      poker: 'Whacking a glass jar with an iron poker ends in jam floor, not open jam.',
    },
    arrive: {
      espen: 'Jam! Dag sent me jam! …Why did Dag send me jam?',
      kjell: 'Jam. Thanks, Dag.',
      dag: 'Welcome home, jam.',
    },
  },
  labkey: {
    id: 'labkey',
    name: 'iron key',
    look: 'A big iron key. The bow is shaped like a lightning bolt. Subtle.',
    useAlone: 'Keys want locks.',
    combine: {
      clockkey: 'Lightning key and clock key. Neither unlocks the other.',
      gloves: 'Insulated key-holding. Probably overkill for a cellar door.',
    },
    arrive: {
      kjell: 'A lightning-shaped iron key. Fits nothing up here. Very dramatic, Dag.',
      espen: 'Whoa, a lightning key! Cool! Probably belongs on Dag\'s floor though.',
      dag: 'My iron key. Back to the cellar it goes.',
    },
  },
  cat: {
    id: 'cat',
    name: 'Mrs Whiskers',
    look: c => c.by({
      kjell: 'Mrs Whiskers, wearing the monocle. She looks like she\'s about to mark my homework.',
      dag: 'A cat in a monocle. She looks at the machines like she owns them.',
      espen: 'A cat with a monocle. This house has everything.',
    }),
    useAlone: 'I scratch her behind the ears. She allows it for exactly one second.',
    verbs: { talk: function* (c) { yield c.say('Who\'s a good… colleague?'); yield c.sayAs('cat', 'Mrrp.') } },
    combine: {
      gloves: 'Putting rubber gloves on near a cat is how you learn new speeds of running.',
      manual: 'She glances at chapter nine and lets out a tiny, academic sigh.',
      clockkey: 'She stares at the brass clock key and gives one tiny, urgent nod.',
      poker: 'She bats the brass knob once, then looks embarrassed she did it.',
    },
    arrive: {
      dag: 'Kjell just sent me a cat. In a monocle. Okay. Hello, Mrs Whiskers.',
      espen: 'A cat came up the dumbwaiter. She looks annoyed at me personally.',
      kjell: 'Mrs Whiskers is back. She is not amused.',
    },
  },
  gloves: {
    id: 'gloves',
    name: 'rubber gloves',
    look: 'Yellow rubber gloves, frozen stiff and now thawed. There\'s a label: "FOR ELECTRICITY. AND WASHING UP."',
    useAlone: 'I put them on and take them off again. They squeak. I\'ll wear them when it counts.',
    combine: {
      poker: 'Insulated iron poker! I look like a very nervous electrician. Good.',
      clockkey: 'Rubber gloves for a clock key? A bit cautious, even for me.',
    },
    arrive: {
      dag: 'Rubber gloves. Kjell, are you hinting about the washing up?',
      espen: 'Yellow rubber gloves! Very lab-chic. Kjell\'s probably going to want these back.',
      kjell: 'My rubber gloves. Squeaky and safe.',
    },
  },
  poker: {
    id: 'poker',
    name: 'fireplace poker',
    look: 'Aunt Hedvig\'s poker. Long, iron, with a brass knob. Excellent at carrying heat. And, I suspect, electricity.',
    useAlone: 'I poke the air. The air doesn\'t react.',
    send: () => 'The poker\'s too long for the dumbwaiter.',
  },
  clockkey: {
    id: 'clockkey',
    name: 'clock key',
    look: 'A brass winding key, a little slimy from its years inside Gustav. For a clock. A grand one.',
    useAlone: 'It winds a clock. I need the clock.',
    arrive: {
      dag: 'A brass winding key. For Kjell\'s big clock upstairs, surely?',
      espen: 'A winding key! My desk clock is screwed shut, so Kjell definitely wants this.',
      kjell: 'The clock key! Back where it belongs.',
    },
  },
}
