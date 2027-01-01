/**
 * What is said in passing: one row over a head, once, with no press and no box (`engine/asides.ts` says when). Luna
 * sees things, the people of Side B can be overheard, and the KID has one errand to give away. Each is heard once in a
 * save by somebody who has walked beside her for hours, so there are few of them and far between: a new one has to be
 * better than nothing at all, and true of what is on the screen as it is said. Never a hint, never where a riddle is
 * open or a boss is at home, 28 letters at the most. The first that holds is said, so a narrow place comes before a wide.
 */
import type { AsideDef } from '../types'

/** What she sees is now: with the tape turned over it is another evening, and she says nothing. */
const NOW = { view: 'flat' } as const

export const ASIDES: readonly AsideDef[] = [
  // ---- Luna, on the coast ----
  { id: 'luna.fountain', who: 'luna', map: 'overworld', near: { x: 21, y: 13, r: 4.6 }, when: NOW, line: 'THEY THROW MONEY IN IT.' },
  { id: 'luna.beach', who: 'luna', map: 'overworld', near: { x: 29.5, y: 32, r: 5 }, when: NOW, line: 'NOBODY HERE IS RUNNING.' },
  // (The market's string of lamps over its fountain. In her room the lights spelled.)
  { id: 'luna.market', who: 'luna', map: 'overworld', near: { x: 119, y: 14.5, r: 4.6 }, when: NOW, line: 'SO MANY LIGHTS. NO WORDS.' },
  { id: 'luna.lake', who: 'luna', map: 'overworld', near: { x: 128, y: 40, r: 12.6 }, when: NOW, line: 'THERE ARE TWO OF EVERYTHING.' },
  // (Two of the ten letters over the door burn, and from here a phone shows them: `render/paper/zones/coast/graves.ts`. With the sun home they all do.)
  { id: 'luna.front', who: 'luna', map: 'overworld', near: { x: 137.5, y: 4.6, r: 2.9 }, when: { ...NOW, notFlag: 'item:prism' }, line: 'IT SAYS ON. IT IS NOT.' },
  // ---- Luna, in the Shrine ----
  { id: 'luna.book', who: 'luna', map: 'shrine', near: { x: 26.5, y: 44.5, r: 4 }, when: { ...NOW, flag: 'read.book' }, soon: true, line: 'HE ONLY MISSED ONE.' },
  { id: 'luna.shrine', who: 'luna', map: 'shrine', cell: '1,3', when: NOW, line: 'IT HUMS. LIKE MY ROOM.' },
  // ---- Luna, in the Wildwood and the labs she came out of ----
  { id: 'luna.once', who: 'luna', map: 'wildwood', near: { x: 39, y: 5, r: 6 }, when: { ...NOW, flag: 'riddle3' }, soon: true, line: 'NO TWO OF THEM WERE ALIKE.' },
  { id: 'luna.fence', who: 'luna', map: 'wildwood', near: { x: 52, y: 30, r: 3.6 }, when: NOW, line: 'I RAN HERE. IT WAS LONGER.' },
  { id: 'luna.syrup', who: 'luna', map: 'wildwood', near: { x: 72.5, y: 34.5, r: 3.6 }, when: { ...NOW, notFlag: 'said.mossa.luna' }, line: 'IT SMELLS OF SYRUP.' },
  // (It stands between the bunks now.)
  { id: 'luna.lobby', who: 'luna', map: 'lab1', cell: '1,2', when: NOW, line: 'THEY MOVED THE PLANT.' },
  { id: 'luna.dorms', who: 'luna', map: 'lab1', near: { x: 5, y: 20, r: 4.2 }, when: NOW, line: 'THAT ONE SNORED.' },
  // (Out by the lift, when Room 11 has been seen: in there the lights have the word.)
  { id: 'luna.room', who: 'luna', map: 'deep1', cell: '1,0', when: { ...NOW, flag: 'room11' }, line: 'I WAS SMALLER IN THERE.' },
  // ---- Luna, in the Paperwood ----
  // (The meadow says DO NOT, and then something rubbed out. She has a guess.)
  { id: 'luna.label', who: 'luna', map: 'paperwood', near: { x: 18, y: 9.5, r: 6 }, when: { ...NOW, notFlag: 'pw.done' }, line: 'DO NOT STEP ON THE WORDS.' },
  // ---- Luna, of him ----
  { id: 'luna.again', who: 'luna', map: null, again: true, line: 'AGAIN.' },

  // ---- Side B: said to somebody else, forty years ago ----
  { id: 'then.hut', who: 'then.hut.alma', map: 'hut', line: 'KEEP IT DRY.' },
  { id: 'then.mossa', who: 'then.mossa.alma', map: 'mossa', line: 'BOTH BOOTS, MOSSA.' },
  { id: 'then.lake', who: 'then.lake.keeper', map: 'overworld', line: 'TWENTY FORTY-ONE.' },
  { id: 'then.pier', who: 'then.pier.waiter', map: 'overworld', line: 'SHE SAID WHEN. NOT IF.' },
  { id: 'then.clerk', who: 'then.lab1.clerk', map: 'lab1', line: 'FIVE LETTERS...' },
  { id: 'then.troll', who: 'then.ww.troll', map: 'wildwood', line: 'FIVE. AND ONE HAT.' },

  // ---- The town: where to go, for whoever talks to nobody ----
  { id: 'kid', who: 'townkid', map: 'overworld', within: 4, fresh: true, line: 'THE KEEPER WANTS SOMEBODY.' },
]
