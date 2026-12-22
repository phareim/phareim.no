/**
 * A story beat inside a fight: lines between two movements of a boss. The world stands still while they are read (a
 * dialog), and the fight goes on where it was, with the hero given a breath (`BREATH`) before anything may hurt him.
 */
import type { Enemy } from '../types'
import type { Ctx } from './combat'
import { openDialog } from './hero'

/** Seconds of mercy after a beat closes. */
export const BREATH = 1

/**
 * Say `lines` once in this fight: `key` names the beat in the foe's own brain (`ai['beat.<key>']`), so a new try at the
 * fight tells it again. True on the step that opens it: return from the brain then. `set`: flags set as it closes.
 */
export function beat(c: Ctx, e: Enemy, key: string, lines: string[], who: string | null = null, set?: string[]): boolean {
  const k = `beat.${key}`
  if (e.ai[k] || c.s.mode !== 'play') return false
  e.ai[k] = true
  c.s.map.projectiles.length = 0
  c.s.hero.invuln = Math.max(c.s.hero.invuln, BREATH)
  openDialog(c, lines, who, set ? { set } : null)
  return true
}
/** Has this beat been told in this fight? */
export const told = (e: Enemy, key: string) => !!e.ai[`beat.${key}`]
