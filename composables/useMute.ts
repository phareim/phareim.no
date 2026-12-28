/**
 * Shared game-sound mute flag (`phareim-sound-muted`), decoupled from WebAudio
 * SFX synthesis and the radio engine so `/` (Neon Shrine / Portal) never pulls
 * `useSound.ts` or `themes/radio/*` into the landing bundle.
 */
export const SOUND_MUTE_KEY = 'phareim-sound-muted'

const mutedState = { value: false }
let mutedLoaded = false

export function loadSoundMuted(): boolean {
  if (mutedLoaded) return mutedState.value
  mutedLoaded = true
  try {
    mutedState.value = localStorage.getItem(SOUND_MUTE_KEY) === '1'
  } catch { /* private mode etc. — sound stays on */ }
  return mutedState.value
}

export function isSoundMuted(): boolean {
  return loadSoundMuted()
}

export interface MuteControl {
  muted: Ref<boolean>
  toggleMute(): void
}

export const useMute = (): MuteControl => {
  const muted = useState('soundMuted', () => {
    if (import.meta.server) return false
    return loadSoundMuted()
  })

  if (import.meta.client) {
    loadSoundMuted()
    muted.value = mutedState.value
    watch(muted, (v: boolean) => {
      mutedState.value = v
      try {
        localStorage.setItem(SOUND_MUTE_KEY, v ? '1' : '0')
      } catch { /* ignore */ }
    })
  }

  return {
    muted,
    toggleMute() {
      muted.value = !muted.value
    },
  }
}
