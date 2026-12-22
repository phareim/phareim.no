/**
 * The Paperwood's small foes (docs/worlds/paperwood.md, "New foes"): SILVERFISH, CRANE, TAPEWORM, HISS and PAPER
 * GUARD, one `FoeBrain` each. They come with the lazy chunk (`../../dungeonChunk.ts`). Pictures: `render/foes/paperFoes.ts`.
 *
 * Placeholders: each walks at the hero and can be struck and killed. HISS already keeps its one rule, since the maps
 * count on it: it is there on Side B only.
 */
import type { Enemy } from '../../types'
import type { Ctx } from '../combat'
import { heroDist, seesHero, walk } from '../enemies'
import type { FoeBrain } from '../foeBrain'
import { DIRS, dirVec, pick, rndRange, toDir } from '../util'

/** Prowl, and walk at a hero it sees. */
function amble(c: Ctx, e: Enemy, dt: number, sight: number, speed: number) {
  const h = c.s.hero
  if (seesHero(c, e, sight)) {
    const d = heroDist(c, e) || 1
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    walk(c, e, ((h.x - e.x) / d) * speed, ((h.y - e.y) / d) * speed, dt)
    return
  }
  const v = dirVec(e.dir)
  if (walk(c, e, v.x * speed * 0.5, v.y * speed * 0.5, dt) || e.ai.t <= 0) {
    e.dir = pick(c.s, DIRS)
    e.ai.t = rndRange(c.s, 0.8, 1.8)
  }
}

export const silverfish: FoeBrain = { step: (c, e, dt) => amble(c, e, dt, 5, 3.4) }
export const crane: FoeBrain = { step: (c, e, dt) => amble(c, e, dt, 5, 2.6) }
export const tapeworm: FoeBrain = { step: (c, e, dt) => amble(c, e, dt, 6, 2) }
export const paperguard: FoeBrain = { step: (c, e, dt) => amble(c, e, dt, 6, 2.2) }

/** On Side B only: on Side A nothing of it can be touched, and it stands where it was. */
export const hiss: FoeBrain = {
  step(c, e, dt) { if (c.s.view === 'iso') amble(c, e, dt, 6, 2) },
  harmless: (_e, s) => s.view !== 'iso',
  hit: (c, _e, _b) => (c.s.view === 'iso' ? null : false),
}
