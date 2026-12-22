/**
 * WHISPER (docs/worlds/paperwood.md, "THE UNDERSTORY"): big, blind, and it strikes where it last heard something. Comes with the lazy chunk
 * (`../../dungeonChunk.ts`). Picture: `render/foes/whisper.ts`.
 *
 * A placeholder: it walks at the hero, takes any blow, and falls. Lines between two movements of the fight are a
 * `beat` (`../beats.ts`).
 */
import type { FoeBrain } from '../foeBrain'
import { heroDist, walk } from '../enemies'
import { toDir } from '../util'

export const whisper: FoeBrain = {
  halves: true,
  step(c, e, dt) {
    const h = c.s.hero
    const d = heroDist(c, e)
    if (d < 0.9) return
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    walk(c, e, ((h.x - e.x) / d) * 1.4, ((h.y - e.y) / d) * 1.4, dt)
  },
  open: () => true,
}
