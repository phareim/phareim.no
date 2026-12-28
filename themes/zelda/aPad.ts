/**
 * The touch deck's A pad: its picture and its name for each answer of `engine/action.ts` `aWould`, and how fast the
 * button follows. Pure.
 */
import type { AWould } from './engine/action'

const A_PAD: Record<AWould, { icon: string; label: string }> = {
  blade: { icon: 'item_sword', label: 'Sword' },
  talk: { icon: 'pad_talk', label: 'Talk' },
  read: { icon: 'pad_read', label: 'Read' },
  lift: { icon: 'pad_lift', label: 'Lift' },
  throw: { icon: 'pad_throw', label: 'Throw' },
  open: { icon: 'pad_open', label: 'Open' },
  door: { icon: 'pad_door', label: 'Go in' },
  key: { icon: 'pad_key', label: 'Unlock' },
  pull: { icon: 'pad_pull', label: 'Pull' },
  buy: { icon: 'item_bits', label: 'Buy' },
}
/** Before there is a blade A does nothing by itself: the pad is an empty ring then, with the line round it that something is still to be cut along. */
const BARE = { icon: '', label: 'Act' }
/** What the pad wears for an answer; `sword`: the hero has the blade. */
export const aPadOf = (shows: AWould, sword: boolean) => (shows === 'blade' && !sword ? BARE : A_PAD[shows])

/** How long an answer must hold before the button follows it (ms). */
export const A_PAD_HOLD = 150
/** High-intent actions follow sooner than brushing past pots/bushes (`lift`). */
export const A_PAD_FAST = 50
const FAST = new Set<AWould>(['talk', 'open', 'door', 'key', 'buy', 'pull', 'throw'])

/**
 * What the button shows, frame by frame. An answer is taken up once it has held for `A_PAD_HOLD` (`A_PAD_FAST` for
 * high-intent targets; walking past a row of pots does not flicker it); what is no longer true leaves at once, for
 * the sword.
 */
export function createAPad() {
  let shown: AWould = 'blade'
  let next: AWould = 'blade'
  let since = 0
  return {
    step(would: AWould, nowMs: number): AWould {
      if (would !== next) { next = would; since = nowMs }
      const hold = FAST.has(would) ? A_PAD_FAST : A_PAD_HOLD
      if (would !== shown) shown = would !== 'blade' && nowMs - since >= hold ? would : 'blade'
      return shown
    },
    reset() { shown = next = 'blade' },
  }
}
