/** WHISPER's picture (`../../engine/foes/whisper.ts`), and the words it writes on its floor. A placeholder. */
import type { FoePic } from '../pics'
import { tint } from './borrow'

export const WHISPER_ROWS: Record<string, string[]> = tint('troll', 'whisper', { x: 'g', X: 'G', d: 'W', f: 'v', F: 'V' })

export const whisper: FoePic = {
  light: e => ({ x: e.x, y: e.y - 0.8, r: 3, color: '#cfc6ff', a: 0.5 }),
}
