/**
 * Placeholder rows made of older figures' in other colours, until a figure is drawn. When the last one is, this file goes.
 */
import { SPRITES } from '../sprites'

type Rows = string[]
const rows = (name: string): Rows => SPRITES[name]!.rows as Rows
const swap = (r: Rows, map: Record<string, string>): Rows => r.map(l => [...l].map(ch => map[ch] ?? ch).join(''))

/** A foe with all four of its frames, as another: `<from>_0`, `_1`, `_hurt`, `_tell`. */
export function recolour(from: string, to: string, map: Record<string, string>): Record<string, Rows> {
  return Object.fromEntries(['0', '1', 'hurt', 'tell'].map(f => [`${to}_${f}`, swap(rows(`${from}_${f}`), map)]))
}

/** One with no tell of its own. */
export function bob(from: string, to: string, map: Record<string, string>): Record<string, Rows> {
  const f = (n: string) => swap(rows(`${from}_${n}`), map)
  return { [`${to}_0`]: f('0'), [`${to}_1`]: f('1'), [`${to}_hurt`]: f('hurt'), [`${to}_tell`]: f('1') }
}

/** A person as a foe: its two frames, the first again for the blow and the tell. */
export function tint(from: string, to: string, map: Record<string, string>): Record<string, Rows> {
  const f = (n: string) => swap(rows(`${from}_${n}`), map)
  return { [`${to}_0`]: f('0'), [`${to}_1`]: f('1'), [`${to}_hurt`]: f('1'), [`${to}_tell`]: f('0') }
}

/** A person as another person. */
export function folk(from: string, to: string, map: Record<string, string>): Record<string, Rows> {
  const f = (n: string) => swap(rows(`${from}_${n}`), map)
  return { [`${to}_0`]: f('0'), [`${to}_1`]: f('1') }
}
