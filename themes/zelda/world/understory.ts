/**
 * THE UNDERSTORY, the sheet below the Paperwood (docs/worlds/paperwood.md). A placeholder for now: one empty room under
 * the wood's north glade, so that the dungeons' chunk (`dungeons.ts`) has a map to carry.
 */
import type { MapDef } from '../types'

export const UNDERSTORY: MapDef = {
  id: 'understory',
  name: 'THE UNDERSTORY',
  kind: 'dungeon',
  track: 'dungeon',
  cell: { w: 16, h: 12 },
  resume: true,
  keyring: 'understory',
  rows: [
    '################',
    '#t............t#',
    '#..............#',
    '#...I......I...#',
    '#..............#',
    '#......::......#',
    '#......::......#',
    '#..............#',
    '#...I......I...#',
    '#.......@......#',
    '#t......V.....t#',
    '################',
  ],
  marks: {
    '@': { ent: { t: 'entry', id: 'start', dir: 'up' } },
    V: { tile: '>', ent: { t: 'warp', to: 'paperwood', entry: 'understory' } },
  },
}
