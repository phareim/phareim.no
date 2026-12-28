/** What Luna says when you turn to her while she follows you: a hint for where the quest stands. */
import type { TalkBranch, World } from '../types'

const SPONSOR = 'LUNA: THE LAB HAD A SPONSOR. NOBODY EVER MET HIM. HE CAME BY RADIO, ELEVEN SECONDS AT A TIME.'
/** What she knows of LORD OVERDUB, and that she has eaten at MOSSA's, once each, whether she follows or sits in her fort (`wildwood.ts`). */
export const LUNA_ONCE: Array<TalkBranch & { when: { flags: string[]; not: string[] } }> = [
  { when: { flags: ['pw.done'], not: ['said.luna.done'] }, set: 'said.luna.done', lines: ['LUNA: HE LISTENED TO ME TOO, ONCE. HE SAID I WAS ALREADY FULL.'] },
  {
    when: { flags: ['under.landing.seen', 'gateShut'], not: ['pw.done', 'said.luna.sponsor'] }, set: 'said.luna.sponsor',
    lines: [SPONSOR, 'LUNA: WE SHUT THE DOOR. BUT HE WAS NEVER BEHIND IT. HE ONLY PAID FOR IT.'],
  },
  { when: { flags: ['under.landing.seen'], not: ['pw.done', 'said.luna.sponsor'] }, set: 'said.luna.sponsor', lines: [SPONSOR, 'LUNA: HE PAID FOR THE DOOR.'] },
  {
    when: { flags: ['item:cassette'], not: ['pw.done', 'said.luna.sideb'] }, set: 'said.luna.sideb',
    lines: [
      'LUNA: THAT TAPE HUMS LIKE THE WOODS NORTH OF HERE. TWO TRACKS ON ONE REEL.',
      'LUNA: WHEN YOU TURN IT OVER, THE AIR FEELS OLDER. DO NOT LOSE IT.',
    ],
  },
  {
    when: { flags: ['item:picture'], not: ['said.luna.picture'] }, set: 'said.luna.picture',
    lines: ['LUNA: THEY SAID THE PRIZE WAS OUTSIDE. IT WAS A PICTURE OF OUTSIDE.', 'LUNA: I COULD LOOK UNTIL THE BELL. THEN IT WENT BACK IN THE BOX, FOR NEXT TIME.'],
  },
  {
    when: { flags: ['said.mossa.luna'], not: ['said.luna.plate'] }, set: 'said.luna.plate',
    lines: ['LUNA: I HAVE A PLATE NOW. IT HAS A CRACK IN IT. SHE SAYS ALL THE GOOD ONES DO.'],
  },
]

/** Under the Paperwood she does not go: she says so at the hole, once, and stands by it when the hero is up again. */
export const LUNA_STAYS: NonNullable<World['lunaStays']> = {
  maps: ['understory'], at: { map: 'paperwood', entry: 'spine' },
  when: { flags: ['pw.tape.down'], not: ['pw.done', 'said.luna.stays'] }, set: 'said.luna.stays',
  lines: ['LUNA: YOU GO DOWN. I KNOW THAT HUM. I WILL WAIT BY THE HOLE AND LISTEN.'],
}

export const LUNA_TALK: TalkBranch[] = [
  ...LUNA_ONCE,
  {
    when: { notFlag: 'lab1.power' },
    lines: [
      'LUNA: THE LAB IS INSIDE THE FENCE, NORTH OF THE CAMP.',
      'LUNA: A HEAVY BLOCK SITS IN FRONT OF THE DOOR. FACE IT AND PRESS {A}. I WILL MOVE IT.',
      'LUNA: MY BLOCKS SLIDE UNTIL SOMETHING STOPS THEM. THINK FIRST.',
      'LUNA: INSIDE, THE POWER IS OFF. THE BREAKER IS DOWNSTAIRS.',
    ],
  },
  { when: { notFlag: 'item:hook' }, lines: ['LUNA: THE LLAMA HAS THE HOOK. IT SPITS.'] },
  {
    when: { notFlag: 'bigkey:lab1' },
    lines: ['LUNA: THE HOLE IN THE HALL GOES DOWN. THERE IS A KEY DOWN THERE.', 'LUNA: THE BIG KEY IS IN THE COOLING VAULT, PAST THE BEDROOMS.'],
  },
  { when: { notFlag: 'mistral' }, lines: ['LUNA: MISTRAL IS UP THERE. I DO NOT LIKE THE COLD.'] },
  {
    when: { notFlag: 'item:arc' },
    lines: [
      'LUNA: THE DEEP LAB IS PAST THE RAVINE, IN THE BUNKER.',
      'LUNA: MY OLD ROOM IS DOWN THERE. ROOM ELEVEN. I DO NOT WANT TO GO IN ALONE.',
    ],
  },
  {
    when: { notFlag: 'gemini' },
    lines: [
      'LUNA: THE STAIRS DOWN ARE UNDER THE VINES.',
      'LUNA: THE BIG KEY IS ON THE FLOOR BELOW.',
      'LUNA: GEMINI GUARDS THE GATE. THEY FINISH EACH OTHER\'S SENTENCES.',
    ],
  },
  { when: { notFlag: 'boss' }, lines: ['LUNA: THE GATE IS SHUT. THE KING HAS NOTHING LEFT TO LEAN ON.', 'LUNA: GO GET YOUR SUN. I AM COMING TOO.'] },
  { when: { flag: 'said.mossa.luna' }, lines: ['LUNA: YOU NEVER SAID YOU WOULD. YOU JUST DID IT.', 'LUNA: ... MORE WAFFLES?'] },
  { lines: ['LUNA: YOU NEVER SAID YOU WOULD. YOU JUST DID IT.', 'LUNA: ... CAN WE GET WAFFLES NOW?'] },
]
