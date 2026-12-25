/**
 * The hook on its way: a chain of cut links and the claw, each with the paper's pale edge round it. It is no standee
 * (a card stands up; this lies out over the ground, as long as a room), so it is laid over the finished picture as the
 * disc is, link by link where the camera puts each.
 */
import { keptMap } from '../../../base/pixel/kept'
import type { GameState } from '../../types'
import { makeCanvas, sprite, spriteT } from '../sheet'
import type { Light } from '../tiles'

/** The card's edge, in the light the rest of the cut-outs stand in. */
const EDGE = '#cbb09c'
/** How high over the floor the hand and the chain are, and how far apart the links lie (tiles). */
const HAND = 0.28
const STEP = 0.25

const rims = keptMap<string, HTMLCanvasElement>()
/** A px of card showing all round a sprite. */
function rimOf(name: string, fh: boolean, fv: boolean): HTMLCanvasElement {
  const key = `${name}${fh ? 'f' : ''}${fv ? 'v' : ''}`
  let c = rims.get(key)
  if (c) return c
  const src = spriteT(name, fh, fv)
  c = makeCanvas(src.width + 2, src.height + 2)
  const g = c.getContext('2d')!
  for (let y = 0; y <= 2; y++) for (let x = 0; x <= 2; x++) g.drawImage(src, x, y)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = EDGE
  g.fillRect(0, 0, c.width, c.height)
  rims.set(key, c)
  return c
}

export function hookLight(s: GameState, lights: Light[]): void {
  if (s.hook) lights.push({ x: s.hook.x, y: s.hook.y, r: 1.2, color: '#cfc6ff', a: 0.7 })
}

/** `at`: where a point in the world, that high up, comes on the picture, and the size of a pixel there. */
export function drawPaperHook(
  g: CanvasRenderingContext2D,
  s: GameState,
  at: (x: number, y: number, z: number) => { x: number; y: number; pxScale: number },
  ground: (x: number, y: number) => number,
): void {
  const k = s.hook
  if (!k) return
  const h = s.hero
  const hx = h.x + k.dx * 0.25
  // (Away from us it comes out from behind his head.)
  const hy = h.y + k.dy * (k.dy < 0 ? Math.min(0.8, h.y - k.y) : 0.25)
  // Taut from hand to claw: over a drop it hangs at the height it left, and climbs only to a ledge it goes up on.
  const from = ground(h.x, h.y) + HAND
  const to = Math.max(from, ground(k.x, k.y) + HAND)
  const put = (c: HTMLCanvasElement, x: number, y: number, z: number) => {
    const p = at(x, y, z)
    const w = c.width * p.pxScale
    const t = c.height * p.pxScale
    g.drawImage(c, p.x - w / 2, p.y - t / 2, w, t)
  }
  const lie = k.dy !== 0 ? 'v' : 'h'
  const fh = k.dx < 0
  const fv = k.dy > 0
  const n = Math.floor(Math.hypot(k.x - hx, k.y - hy) / STEP)
  // One cut-out, not a string of them: all of its edge first, then the links on edge, the flat ones over them, the claw.
  for (const pass of ['rim', 'edge', 'ring'] as const) {
    for (let i = 1; i < n; i++) {
      const name = `hook_${i % 2 ? 'edge' : 'ring'}_${lie}`
      if (pass !== 'rim' && !name.includes(pass)) continue
      const t = i / n
      put(pass === 'rim' ? rimOf(name, false, false) : sprite(name), hx + (k.x - hx) * t, hy + (k.y - hy) * t, from + (to - from) * t)
    }
    if (pass === 'rim') put(rimOf(`hook_claw_${lie}`, fh, fv), k.x, k.y, to)
  }
  put(spriteT(`hook_claw_${lie}`, fh, fv), k.x, k.y, to)
}
