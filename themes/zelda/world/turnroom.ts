/**
 * The Turn Room (map `turnroom`): two rooms that teach the view as a rule, behind a door in the Puzzle Lab's Weigh
 * House. Square blocks (`□`) are solid in the 8-bit view only, diamond blocks (`◇`) in the isometric one only; in
 * the other view a block is an outline on the floor.
 *
 *   (0,0) THE TURN ROOM: three steps northwards (diamond row → square row → stagger to the 20-bit chest).
 *   (1,0) THE LIGHT TURN: east of the middle floor. An eye statue watches across dual-view cover pillars (`□` / `◇`);
 *         turning the mirror sends the emitter's beam into the prism behind the fence, splitting left across a `◇` block
 *         (8-bit lowers it to light the west receiver) and right across a `□` block (isometric lowers it to light the
 *         east receiver). Both receivers open the vault gate to a 50-bit chest.
 *
 * Every tile the hero can be put down on is floor in both views (`validate.ts`).
 */
import type { MapDef } from '../types'
import { joinCells } from './cells'

const ROOM1 = [
  '################',
  '#.....◇..#######',
  '#.....◇..□..9###',
  '#.....###□..s###',
  '#.....##########',
  '#□□□□□□□□□□□□□□#',
  '#...............',
  '#...............',
  '#◇◇◇◇◇◇◇◇◇◇◇◇◇◇#',
  '#..............#',
  '#.....h.@......#',
  '########1#######',
]

const ROOM2 = [
  '################',
  '#.u..◇.π.□..v..#',
  '#.FFFFFFFFFFFF.#',
  '#..............#',
  '#...□.....◇.####',
  '#...□.....◇.#..#',
  '........□.E.#8.#',
  '........◇...#..#',
  '#......μ...k#GX#',
  '#...◇.....□....#',
  '#..w...........#',
  '################',
]

export const TURNROOM: MapDef = {
  id: 'turnroom',
  name: 'THE TURN ROOM',
  kind: 'dungeon',
  track: 'dungeon',
  views: ['iso', 'classic'],
  keyring: 'turnroom',
  resume: true,
  cell: { w: 16, h: 12 },
  rows: joinCells([[ROOM1, ROOM2]]),
  cells: {
    '0,0': { name: 'THE TURN ROOM' },
    '1,0': { name: 'THE LIGHT TURN', homeBlocks: true },
  },
  marks: {
    '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
    '1': { ent: { t: 'warp', to: 'puzzlelab', entry: 'from-turnroom' }, tile: 'D' },
    h: { ent: { t: 'sign', lines: ['THE TURN ROOM. SOME THINGS ARE ONLY THERE FROM ONE SIDE.'] } },
    s: { ent: { t: 'sign', lines: ['SQUARE FOR FLAT. DIAMOND FOR DEEP.', "(SOMEBODY HAS UNDERLINED 'STAND CLEAR'.)"] } },
    '9': { ent: { t: 'chest', id: 'turnroom.prize', item: 'bits20' } },
    // THE LIGHT TURN (1,0): live beam across view blocks + eye turret with dual-view cover.
    w: { ent: { t: 'sign', lines: ['THE LIGHT TURN. LIGHT OBEYS THE VIEW TOO. TURN THE MIRROR, THEN TURN THE ROOM.'] } },
    k: { tile: 'β', ent: { t: 'emitter', dir: 'left' } },
    u: { tile: 'ρ', ent: { t: 'receiver', flag: 'turnroom.left' } },
    v: { tile: 'ρ', ent: { t: 'receiver', flag: 'turnroom.right' } },
    G: { tile: 'X', ent: { t: 'gate', open: { flags: ['turnroom.left', 'turnroom.right'] } } },
    '8': { ent: { t: 'chest', id: 'turnroom.beam', item: 'bits50' } },
    E: { tile: 'I', ent: { t: 'enemy', kind: 'eye' } },
  },
}
