/**
 * Pure Web Audio cue descriptors for the Hangar bay.
 * Zero runtime imports so Node unit tests verify every cue directly, while
 * `themes/hangar/audio.ts` dispatches them onto `useSound`'s shared bus.
 */

export interface HangarToneCue {
  kind: 'tone'
  note?: number
  freq?: number
  glideTo?: number
  dur: number
  type: OscillatorType
  vol: number
  delay?: number
}

export interface HangarNoiseCue {
  kind: 'noise'
  dur: number
  vol: number
  delay?: number
  cutoff?: number
  highpass?: number
}

export type HangarAudioEvent = HangarToneCue | HangarNoiseCue

export interface HangarAudioSink {
  tone(ev: Omit<HangarToneCue, 'kind'>): void
  noise(ev: Omit<HangarNoiseCue, 'kind'>): void
}

export interface HangarAudio {
  click(): void
  switchShip(dir: number): void
  equip(): void
  locked(): void
  fire(variant: 'dart' | 'vandal'): void
  afterburner(): void
  blueprint(enabled: boolean): void
  flair(index: number): void
  resetView(): void
}

// A-minor pentatonic chimes for Neon Coast console tactile polish.
const FLAIR_NOTES = [69, 72, 74, 76, 79] as const

export function cueClick(): HangarAudioEvent[] {
  return [
    { kind: 'tone', freq: 640, glideTo: 520, dur: 0.03, type: 'triangle', vol: 0.18 },
  ]
}

export function cueSwitchShip(dir: number): HangarAudioEvent[] {
  const up = dir >= 0
  return [
    { kind: 'noise', dur: 0.07, vol: 0.14, cutoff: 900, highpass: 180 },
    { kind: 'tone', freq: up ? 220 : 280, glideTo: up ? 360 : 180, dur: 0.09, type: 'triangle', vol: 0.22 },
    { kind: 'tone', note: up ? 76 : 72, dur: 0.07, type: 'square', vol: 0.12, delay: 0.04 },
  ]
}

export function cueEquip(): HangarAudioEvent[] {
  return [
    { kind: 'noise', dur: 0.08, vol: 0.18, cutoff: 1200 },
    { kind: 'tone', note: 69, dur: 0.09, type: 'square', vol: 0.22, delay: 0 },
    { kind: 'tone', note: 76, dur: 0.09, type: 'square', vol: 0.22, delay: 0.06 },
    { kind: 'tone', note: 81, dur: 0.18, type: 'triangle', vol: 0.28, delay: 0.12 },
  ]
}

export function cueLocked(): HangarAudioEvent[] {
  return [
    { kind: 'tone', freq: 190, glideTo: 150, dur: 0.08, type: 'sawtooth', vol: 0.18, delay: 0 },
    { kind: 'tone', freq: 150, glideTo: 115, dur: 0.11, type: 'sawtooth', vol: 0.16, delay: 0.09 },
  ]
}

export function cueFire(variant: 'dart' | 'vandal'): HangarAudioEvent[] {
  const heavy = variant === 'vandal'
  const out: HangarAudioEvent[] = []
  for (let i = 0; i < 3; i++) {
    const delay = i * 0.085
    if (heavy) {
      out.push({ kind: 'tone', freq: 920 - i * 40, glideTo: 190, dur: 0.11, type: 'sawtooth', vol: 0.24, delay })
      out.push({ kind: 'tone', freq: 240, glideTo: 72, dur: 0.1, type: 'triangle', vol: 0.28, delay })
      out.push({ kind: 'noise', dur: 0.07, vol: 0.16, cutoff: 1800, highpass: 300, delay })
    } else {
      out.push({ kind: 'tone', freq: 1320 - i * 50, glideTo: 340, dur: 0.085, type: 'square', vol: 0.2, delay })
      out.push({ kind: 'tone', freq: 1680, glideTo: 620, dur: 0.06, type: 'triangle', vol: 0.12, delay })
    }
  }
  return out
}

export function cueAfterburner(): HangarAudioEvent[] {
  return [
    { kind: 'noise', dur: 0.42, vol: 0.26, cutoff: 1300, highpass: 140 },
    { kind: 'noise', dur: 0.24, vol: 0.18, cutoff: 2600, highpass: 600, delay: 0.06 },
    { kind: 'tone', freq: 84, glideTo: 175, dur: 0.36, type: 'sawtooth', vol: 0.22 },
    { kind: 'tone', freq: 168, glideTo: 340, dur: 0.28, type: 'triangle', vol: 0.14, delay: 0.05 },
  ]
}

export function cueBlueprint(enabled: boolean): HangarAudioEvent[] {
  const notes = enabled ? [69, 76, 81, 88] : [88, 81, 76, 69]
  return notes.map((note, i) => ({
    kind: 'tone',
    note,
    dur: 0.075,
    type: 'sine',
    vol: 0.18,
    delay: i * 0.035,
  }))
}

export function cueFlair(index: number): HangarAudioEvent[] {
  const idx = ((Math.floor(index) % FLAIR_NOTES.length) + FLAIR_NOTES.length) % FLAIR_NOTES.length
  const root = FLAIR_NOTES[idx]!
  return [
    { kind: 'tone', note: root, dur: 0.08, type: 'triangle', vol: 0.2 },
    { kind: 'tone', note: root + 12, dur: 0.11, type: 'sine', vol: 0.13, delay: 0.03 },
  ]
}

export function cueResetView(): HangarAudioEvent[] {
  return [
    { kind: 'tone', freq: 380, glideTo: 540, dur: 0.06, type: 'triangle', vol: 0.15 },
  ]
}

export function dispatchEvents(sink: HangarAudioSink, events: readonly HangarAudioEvent[]): void {
  for (const ev of events) {
    if (ev.kind === 'tone') {
      const { kind: _, ...rest } = ev
      sink.tone(rest)
    } else {
      const { kind: _, ...rest } = ev
      sink.noise(rest)
    }
  }
}

export function createHangarAudio(sink: HangarAudioSink): HangarAudio {
  return {
    click: () => dispatchEvents(sink, cueClick()),
    switchShip: dir => dispatchEvents(sink, cueSwitchShip(dir)),
    equip: () => dispatchEvents(sink, cueEquip()),
    locked: () => dispatchEvents(sink, cueLocked()),
    fire: variant => dispatchEvents(sink, cueFire(variant)),
    afterburner: () => dispatchEvents(sink, cueAfterburner()),
    blueprint: enabled => dispatchEvents(sink, cueBlueprint(enabled)),
    flair: index => dispatchEvents(sink, cueFlair(index)),
    resetView: () => dispatchEvents(sink, cueResetView()),
  }
}
