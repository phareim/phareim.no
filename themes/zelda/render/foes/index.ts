/** The foes' pictures the lazy chunk adds: their rows for `spritesDungeons.ts`, their `FoePic`s for `addFoePics`. */
import type { EnemyKind } from '../../types'
import type { FoePic } from '../pics'
import { bert, BERT_ROWS } from './bert'
import { fallOf } from './falls'
import { king } from './king'
import { knight, llama } from './oldBosses'
import { overdub, OVERDUB_ROWS } from './overdub'
import { crane, hiss, paperguard, PAPER_FOE_ROWS, silverfish, tapeworm } from './paperFoes'
import { whisper, WHISPER_ROWS } from './whisper'

export const FOE_ROWS: Record<string, string[]> = { ...PAPER_FOE_ROWS, ...BERT_ROWS, ...WHISPER_ROWS, ...OVERDUB_ROWS }
export const FOE_PICS: Partial<Record<EnemyKind, FoePic>> = {
  silverfish, crane, tapeworm, hiss, paperguard, bert, whisper, overdub, king,
  knight: { ...knight, fall: fallOf('knight') }, llama: { ...llama, fall: fallOf('llama') },
  mistral: { fall: fallOf('mistral') }, deepseek: { fall: fallOf('deepseek') }, gemini: { fall: fallOf('gemini') },
}
