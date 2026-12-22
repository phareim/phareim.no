/**
 * LORD OVERDUB (docs/worlds/paperwood.md, "THE UNDERSTORY"): he can only guard one side of the tape. Comes with the lazy chunk
 * (`../../dungeonChunk.ts`). Picture: `render/foes/overdub.ts`.
 *
 * He is not there until the four tracks are on the machine (`HERE`).
 *
 * A placeholder: it walks at the hero, takes any blow, and falls. Lines between two movements of the fight are a
 * `beat` (`../beats.ts`); the past that goes round
 * his room on a clock is a reel (`startReel`, `reelGhost`: `../ghosts.ts`). His fall starts the ending by itself
 * (`MapDef.finale` in `world/understory.ts`, once his flag `under.overdub` is set).
 */
import type { FoeBrain } from '../foeBrain'
import { heroDist, walk } from '../enemies'
import { has } from '../map'
import { toDir } from '../util'

/** The flag the machine sets (`world/understory.ts`, the npc `fourtrack`). */
export const HERE = 'under.machine'

export const overdub: FoeBrain = {
  halves: true,
  gone: s => !has(s, HERE),
  step(c, e, dt) {
    const h = c.s.hero
    const d = heroDist(c, e)
    if (d < 0.9) return
    e.dir = toDir(h.x - e.x, h.y - e.y, e.dir)
    walk(c, e, ((h.x - e.x) / d) * 1.4, ((h.y - e.y) / d) * 1.4, dt)
  },
  open: () => true,
}
