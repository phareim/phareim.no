/**
 * THE SPINE (`spine`): the edge of the page, seen from the side (`engine/side.ts`), the climb from the Heads down
 * through the wood's own thickness to the Understory (docs/worlds/paperwood.md). Three rooms, each a way of being made
 * of paper: printed ledges to step down, tissue to drop through (and to jump back up through), and a ladder that hangs
 * in nothing. No foe, no fall that hurts: under every gap is a floor. Mossa has been here before, thirty-one times, and
 * wrote it on the way: each scratch is lower than the last, and by the thing it is about.
 */
import type { MapDef } from '../types'

export const SPINE: MapDef = {
  id: 'spine',
  name: 'THE SPINE',
  kind: 'side',
  track: 'paperwood',
  look: 'paper',
  resume: true,
  cell: { w: 16, h: 12 },
  cells: {
    '0,0': { name: 'THE EDGE OF THE PAGE', events: [{ set: 'spine.seen', lines: ['(THE EDGE OF THE PAGE. FROM HERE YOU CAN SEE HOW MUCH OF IT THERE IS.)'] }] },
    '0,1': { name: 'CARDBOARD AND TISSUE' },
    '0,2': { name: 'THE DARK', events: [{ when: { notFlag: 'pw.done' }, set: 'spine.foot', lines: ['(IT IS QUIET DOWN HERE. THE KIND WHERE SOMEBODY IS HOLDING THEIR BREATH.)'] }] },
  },
  rows: [
    '################',
    '#..............#',
    '#..............#',
    '#.<.@..........#',
    '######¯¯.......#',
    '#####...¯¯¯....#',
    '####...........#',
    '####......¯¯¯¯.#',
    '##...........l.1',
    '##Ħ#############',
    '##Ħ#############',
    '##Ħ#############',
    '##Ħ#############',
    '#.Ħ............#',
    '2.Ħ.l..........#',
    '#####¯¯¯¯¯¯¯####',
    '###............#',
    '###............#',
    '###.¯¯¯¯¯¯¯¯¯###',
    '##...........###',
    '##...........3##',
    '########Ħ#######',
    '########Ħ#######',
    '########Ħ#######',
    '########Ħ#######',
    '##......Ħ.....##',
    '#c......Ħ.....##',
    '#¯¯¯....Ħ.....##',
    '#6......Ħ..l..4#',
    '#¯¯¯¯..######Ħ##',
    '#............Ħ##',
    '#............Ħ.#',
    '#............Ħ.#',
    '#............Ħ.#',
    '#..>.V.....l.Ħ.5',
    '################',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'top', dir: 'right' } },
    '<': { tile: '>', ent: { t: 'warp', to: 'paperwood', entry: 'spine' } },
    V: { ent: { t: 'entry', id: 'bottom', dir: 'right' } },
    '>': { tile: '>', ent: { t: 'warp', to: 'understory', entry: 'spine' } },
    l: { ent: { t: 'ledge' } },
    c: { ent: { t: 'chest', id: 'spine.thermos', item: 'bits50' } },
    // Her tries, from the top down: every hand a little older.
    '1': { ent: { t: 'sign', lines: ['MOSSA. FIRST TRY. ROPE TOO SHORT.'] } },
    '2': { ent: { t: 'sign', lines: ['MOSSA. NINTH TRY. LONGER ROPE.'] } },
    '3': { ent: { t: 'sign', lines: ['BO WAS HERE.   (HE WAS NOT. M.)'] } },
    '6': { ent: { t: 'sign', lines: ['MOSSA. SEVENTEENTH TRY. DROPPED THE THERMOS. DO NOT TELL ALMA.'] } },
    '4': { ent: { t: 'sign', lines: ['MOSSA. THIRTY-FIRST TRY. KNEES.'] } },
    '5': { ent: { t: 'sign', lines: ['(BELOW THIS, NOBODY HAS WRITTEN ANYTHING.)'], alt: { when: { flag: 'pw.done' }, lines: ['MOSSA. THIRTY-SECOND TRY. GOOD SHOES.'] } } },
  },
}
