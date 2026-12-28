/**
 * S9 — IS IT ON?: voice messages carried on THE DICTAPHONE (`item:echo`, `engine/echo.ts`).
 *
 * Out of combat, pressing B with the Dictaphone near an eligible sender records their voice onto the tape
 * (flag `msg.hold:<id>`, lighting the red REC LED dot on the HUD item box); pressing B (or A when no gift
 * or one-off line is waiting) near the recipient plays it back and sets `msg.done:<id>`.
 *
 * All lines are uppercase pixel-font glyphs (`FACE`), whole sentences, <= 3 rows at 180 px.
 */
import type { Cond } from '../types'

export interface VoiceMessage {
  id: string
  /** Sender NPC mark id (`bert`, `mossa`, `q.act.busker`, `keeper`, `troll`). */
  from: string
  /** Recipient NPC mark id (`papersoldier`, `folio`, `dusty`, `mossa`, `bridge`). */
  to: string
  /** Optional condition required before the sender has this message to record. */
  when?: Cond
  /** Optional speaker nameplate override for `play` lines when recipient's `look` differs from its spoken nameplate. */
  who?: string
  /** Spoken while recording on the Dictaphone. */
  rec: string[]
  /** Playback line + recipient's reply when delivered. */
  play: string[]
}

export const MESSAGES: readonly VoiceMessage[] = [
  {
    id: 'soldier',
    from: 'bert',
    to: 'papersoldier',
    who: 'soldier',
    when: { flag: 'under.bert' },
    rec: [
      'BERT: IS IT ON? AH. TO THE LAST MAN AT THE TREE.',
      'BERT: YOU ARE RELIEVED, SOLDIER. [MASK]. STAND DOWN. LEAVE THE TREE.',
    ],
    play: [
      '(CLICK. BERT ON THE TAPE: YOU ARE RELIEVED, SOLDIER. STAND DOWN.)',
      'SOLDIER: ...THAT IS HIM. FORTY YEARS, AND HE FINALLY SENT THE RELIEF.',
      'SOLDIER: OFF DUTY. I AM GOING TO SIT DOWN. VERY CAREFULLY, SO I DO NOT CREASE.',
    ],
  },
  {
    id: 'boots',
    from: 'mossa',
    to: 'folio',
    when: { flag: 'item:trackBoots' },
    rec: [
      'MOSSA: IS THAT THING ON? TELL THAT TALL MAN TO GET THE BOOTS RIGHT.',
      'MOSSA: THEY WERE RED, NOT LEATHER. AND TELL HIM TO EAT SOMETHING.',
    ],
    play: [
      '(CLICK. MOSSA ON THE TAPE: GET THE BOOTS RIGHT. THEY WERE RED.)',
      'FOLIO: RED?! A PRIMARY SOURCE, ON TAPE! STAMP, FETCH THE RED INK.',
      'FOLIO: ...SHE ALSO SAID I SHOULD EAT. I SHALL PUT THAT IN A FOOTNOTE.',
    ],
  },
  {
    id: 'cerebro',
    from: 'q.act.busker',
    to: 'dusty',
    when: { flag: 'got:dusty:heartPiece' },
    rec: [
      'BO: IS IT ROLLING? ONE TAKE, NO OVERDUBS. THIS ONE IS FOR THE COAST.',
      '(ELEVEN SECONDS OF THREE CHORDS. HE HUMS A FOURTH, THEN STOPS.)',
    ],
    play: [
      '(CLICK. BO ON THE TAPE: THREE CHORDS, THEN A FOURTH BY ACCIDENT.)',
      'DUSTY: WAIT. THAT IS ACTUALLY GOOD. HOLD STILL, PUTTING IT ON 101.2.',
      'DUSTY: ...CALLERS ARE ASKING WHEN IT ENDS. TELL HIM NEVER.',
    ],
  },
  {
    id: 'waffle',
    from: 'keeper',
    to: 'mossa',
    rec: [
      'KEEPER: IS THE LIGHT ON? ...MOSSA. THE BLADE IS IN GOOD HANDS.',
      'KEEPER: IF THERE ARE WAFFLES ON THURSDAY, LEAVE ONE BY THE WINDOW.',
    ],
    play: [
      '(CLICK. THE KEEPER ON THE TAPE: LEAVE ONE BY THE WINDOW ON THURSDAY.)',
      'MOSSA: FORTY YEARS WITHOUT A POSTCARD, AND HE ORDERS BY TAPE.',
      'MOSSA: ...TELL HIM HALF PAST EIGHT. AND TELL HIM TO BRING HIS OWN SYRUP.',
    ],
  },
  {
    id: 'bridge',
    from: 'troll',
    to: 'bridge',
    when: { flag: 'bridge.down' },
    rec: [
      'TROLL: IS IT LISTENING? ...BRIDGE. GOOD KNEES. YOU HELD LONGER THAN STONE.',
      'TROLL: WHEN YOUR BACK IS BETTER, COME HOME. I KEPT THE BROWN CHEESE.',
    ],
    play: [
      '(CLICK. THE TROLL ON THE TAPE: GOOD KNEES. I KEPT THE BROWN CHEESE.)',
      'BRIDGE: ...HE SAID GOOD KNEES? MY KNEES ARE PINE, NOT OAK.',
      'BRIDGE: (A LONG CREAK.) TELL HIM I AM ONLY RESTING. ...SAVE THE CORNERS.',
    ],
  },
]
