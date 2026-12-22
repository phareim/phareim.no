/**
 * BERT (docs/worlds/paperwood.md, "THE UNDERSTORY"): four masks on strings, one with a face behind it, and the most courteous sword in the wood. Comes with the lazy chunk
 * (`../../dungeonChunk.ts`). Picture: `render/foes/bert.ts`.
 *
 * A placeholder: it walks at the hero, takes any blow, and falls. Lines between two movements of the fight are a
 * `beat` (`../beats.ts`).
 */
import type { FoeBrain } from '../foeBrain'
import { heroDist, walk } from '../enemies'
import { toDir } from '../util'

export const bert: FoeBrain = {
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
