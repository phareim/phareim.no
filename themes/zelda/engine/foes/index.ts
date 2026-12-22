/** The brains the lazy chunk adds to the table (`addBrains`, `../foeBrain.ts`). A new kind of its maps: one line here. */
import type { EnemyKind } from '../../types'
import type { FoeBrain } from '../foeBrain'
import { bert } from './bert'
import { overdub } from './overdub'
import { crane, hiss, paperguard, silverfish, tapeworm } from './paperFoes'
import { whisper } from './whisper'

export const PAPER_BRAINS: Partial<Record<EnemyKind, FoeBrain>> = {
  silverfish, crane, tapeworm, hiss, paperguard, bert, whisper, overdub,
}
