import type { SideScene } from '../pics'

/**
 * THE SPINE from the side: the edge of the page, cut open. Its colours, and what hangs behind and before its ledges. A
 * room is `z` in tiles; `k.cx`, `k.cy` is the camera and `k.g` draws in classic px (16 a tile). First colours.
 */
export const SPINE_SCENE: SideScene = {
  ink: { sky: '#2a1c2c', sky2: '#0d0a18', far: '#3a2838', face: '#6b4a40', shade: '#4a3230', mortar: '#7c5a4a', top: '#c9a184', lip: '#fff4de', wood: '#6b4230', woodL: '#c08a5c' },
}
