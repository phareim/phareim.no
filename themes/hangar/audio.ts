/**
 * Hangar procedural SFX wired onto the shared `useSound` Web Audio bus.
 * Never creates a second AudioContext and never parks the global radio:
 * short tactile bay sounds layer cleanly over the Neon Coast radio and obey
 * `SoundToggle`'s mute switch automatically.
 */
import { playNoise, playTone, useSound } from '~/composables/useSound'
import { createHangarAudio, type HangarAudio } from './audioCues'

export function useHangarAudio(): HangarAudio {
  const sound = useSound()
  return createHangarAudio({
    tone(ev) {
      if (sound.muted.value) return
      sound.unlock()
      playTone(ev)
    },
    noise(ev) {
      if (sound.muted.value) return
      sound.unlock()
      playNoise(ev)
    },
  })
}
