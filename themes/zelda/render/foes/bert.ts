/**
 * BERT's picture (`../../engine/foes/bert.ts`). His sprites are `bertFight_*`: `bert_0`, `bert_1` are the npc look, him
 * sitting, after (`../folk/paperFolk.ts`). A placeholder.
 */
import type { FoePic } from '../pics'
import { tint } from './borrow'

export const BERT_ROWS: Record<string, string[]> = tint('petter', 'bertFight', { u: 'v', w: 'v', c: 'w', b: 'V', B: 'V', G: 'y' })

export const bert: FoePic = { prefix: 'bertFight' }
