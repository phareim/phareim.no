/**
 * The world plays its own music: while its page is up the site's radio is held, from the moment the page mounts, before
 * the game's sound has been fetched (`Zelda.vue`), and again for every song (`audio.ts`). docs/games/global-radio.md.
 */
import { getRadioEngine } from '../radio/engine'
import { MUTE_KEY } from '../radio/catalog'

let held = false

export function holdSiteRadio(): void {
  if (held) return
  try {
    getRadioEngine().hold(true)
    held = true
  } catch { /* no radio */ }
}

/** Let it go: it plays on if it was playing and is not muted. */
export function releaseSiteRadio(): void {
  if (!held) return
  held = false
  try {
    const r = getRadioEngine()
    r.hold(false)
    if (r.playing && localStorage.getItem(MUTE_KEY) !== '1') r.suspend(false)
  } catch { /* ignore */ }
}
