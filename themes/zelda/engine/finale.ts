/**
 * The ending that is played, not won: `MapDef.finale` is a list of pictures with the lines under them, and mode
 * 'finale' shows them one after the other over the world, which stands still. A types a line out, then turns to the
 * next; it never skips a picture before it has stood a moment. The last step closes into play with the ending's flag
 * (`FinaleDef.set`), or, when that is 'won', into the end of the quest. The pictures are the painter's
 * (`render/finale.ts`), the words are the map's. A tab closed on the way through starts it again: nothing is set until it
 * is over. Whoever has seen the sun set before (`GameState.again`) is held by nothing in that ending: A passes whatever
 * stands, B a whole picture. It keeps its pace for them too, if they let it.
 */
import type { FinaleStep, Input } from '../types'
import { TALK_REST } from '../types'
import type { Ctx } from './combat'
import { stopReel } from './ghosts'
import { condMet, has, setFlag } from './map'

/** A picture stands this long before its first line (or before A may pass one without lines). */
export const FINALE_IN = 0.9
/** How long a picture without lines stands when its step does not say. */
export const FINALE_HOLD = 2

/** Seconds from the moment it is due to its first picture: a fallen boss has gone by then. */
export const FINALE_WAIT = 1.2

/** Is the map's ending due? Begins it when it has been for long enough. True: it has begun. */
export function finaleDue(c: Ctx, dt: number): boolean {
  const s = c.s
  const f = c.info.def.finale
  if (!f) return false
  const here = `${s.zoneIndex % c.info.cols},${Math.floor(s.zoneIndex / c.info.cols)}` === f.cell
  if (!here || has(s, f.set) || !condMet(s, c.w, f.when, s.zoneIndex)) { s.map.due = 0; return false }
  s.map.due = (s.map.due ?? 0) + dt
  return s.map.due >= (f.wait ?? FINALE_WAIT) && startFinale(c)
}

/** Begin the ending of the map the hero is on. False: it has none. */
export function startFinale(c: Ctx): boolean {
  const s = c.s
  const def = c.info.def.finale
  // First matching step per picture wins, so milestone epilogue variants override defaults without repeating a scene.
  const seen = new Set<string>()
  const steps: FinaleStep[] = []
  for (const f of def?.steps ?? []) {
    if (seen.has(f.picture) || !condMet(s, c.w, f.when, -1)) continue
    seen.add(f.picture)
    steps.push(f)
  }
  if (!def || !steps.length) return false
  s.mode = 'finale'
  s.finale = { set: def.set, steps, at: 0, t: 0 }
  s.map.due = 0
  s.dialog = null
  s.map.projectiles.length = 0
  const h = s.hero
  h.act = 'idle'
  h.swing = h.spin = h.knock = null
  c.ev.push({ type: 'finale', picture: steps[0]!.picture })
  return true
}

/** The quest is won: the Prism is back, and the day starts at the dusk it was stuck in. */
export function win(c: Ctx) {
  const s = c.s
  s.mode = 'won'
  setFlag(s, 'won')
  if (s.daytime === null) s.daytime = 0
  c.ev.push({ type: 'won', elapsed: s.elapsed })
}

/** One step of it; `type` runs the open lines (`game.ts` `dialog`), true when the last of them has closed. */
export function stepFinale(c: Ctx, dt: number, inp: Input, type: (c: Ctx, dt: number, inp: Input) => boolean) {
  const s = c.s
  const f = s.finale!
  f.t += dt
  const step: FinaleStep = f.steps[f.at]!
  // (The wood's ending comes after it: a first time for whoever is there.)
  const again = !!s.again && f.set === 'won'
  if (!(again && inp.bPress && f.t >= FINALE_IN)) {
    if (s.dialog) {
      if (!type(c, dt, inp)) return
      s.dialog = null
      f.said = f.t
    } else if (step.lines?.length && f.said === undefined) {
      if (f.t >= (step.wait ?? FINALE_IN) || (again && inp.aPress && f.t >= FINALE_IN)) s.dialog = { lines: step.lines, line: 0, chars: 0, who: null, after: null, held: true }
      return
    }
    // It stands: a picture without words its while, one with them as long as they are to ring.
    const t = f.t - (f.said ?? 0)
    const least = step.lines?.length || again ? FINALE_IN : step.least ?? FINALE_IN
    if (t < (step.lines?.length ? step.rest ?? 0 : step.hold ?? FINALE_HOLD) && !(t >= least && inp.aPress)) return
  }
  // On to the next picture, or out.
  s.dialog = null
  const next = f.steps[f.at + 1]
  if (!next && f.set === 'won') { win(c); return }
  f.at++
  f.t = 0
  f.said = undefined
  c.ev.push({ type: 'finale', picture: next?.picture ?? null })
  if (next) return
  s.finale = null
  s.mode = 'play'
  setFlag(s, f.set)
  // (Whoever was seen fighting in this room has gone up with the last picture.)
  stopReel(c)
  s.hero.talkRest = TALK_REST
  s.hero.invuln = Math.max(s.hero.invuln, 1)
}
