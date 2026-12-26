/**
 * Russian Block Game — reactive Neon Coast × Tetris Effect synthwave audio.
 *
 * Uses the shared Web Audio voices (`playTone`, `playNoise`) and global radio
 * coexistence hooks (`parkRadio`, `unparkRadio`) from `composables/useSound.ts`,
 * so there is no extra AudioContext and `SoundToggle` mutes everything in step.
 *
 * - Idle / attract mode stays silent (site radio plays undisturbed).
 * - Starting a run parks the global radio (unless game sound is muted) and
 *   launches a 5-stage evolving synthwave sequencer.
 * - Pause halts the sequencer while keeping the radio parked.
 * - Game over, exit and unmount stop the sequencer and unpark the radio.
 * - Every move, rotate, wall-kick, T-Spin, combo and clear harmonizes to the
 *   active stage's scale and chord progression.
 */
import { parkRadio, playNoise, playTone, unparkRadio } from '~/composables/useSound'
import type { ClearInfo, TSpinKind } from './engine'
import { chordNotes, scaleNote, stageAt } from './stages'

const LOOKAHEAD_MS = 140
const TICK_MS = 45

class TetrisAudio {
  private timer: ReturnType<typeof setInterval> | null = null
  private running = false
  private activeRun = false
  private muted = false
  private stageIdx = 0
  private energy = 0
  private danger = 0
  private zone = false
  private step = 0
  private bar = 0
  private nextStepAt = 0
  private lastMoveAt = 0
  private lastSoftAt = 0

  private currentStage() {
    return stageAt(this.stageIdx)
  }

  private currentChordOffset(): number {
    const chords = this.currentStage().music.chords
    return chords[((this.bar % chords.length) + chords.length) % chords.length] ?? 0
  }

  start(stageIdx: number, muted: boolean): void {
    this.stageIdx = stageIdx
    this.muted = muted
    this.activeRun = true
    this.step = 0
    this.bar = 0
    this.energy = 0
    this.danger = 0
    this.zone = false
    if (!muted) parkRadio()
    this.startLoop()
  }

  pause(): void {
    this.stopLoop()
    // Keep the global radio parked while paused (the run still owns music).
  }

  resume(muted: boolean): void {
    this.muted = muted
    this.activeRun = true
    if (!muted) parkRadio()
    this.startLoop()
  }

  stop(): void {
    this.activeRun = false
    this.zone = false
    this.stopLoop()
    unparkRadio()
  }

  syncMute(muted: boolean): void {
    this.muted = muted
    if (!this.activeRun) return
    if (muted) unparkRadio()
    else parkRadio()
  }

  setState(opts: { stage?: number; energy?: number; danger?: number; zone?: boolean }): void {
    if (opts.stage !== undefined) this.stageIdx = opts.stage
    if (opts.energy !== undefined) this.energy = Math.max(0, Math.min(1, opts.energy))
    if (opts.danger !== undefined) this.danger = Math.max(0, Math.min(1, opts.danger))
    if (opts.zone !== undefined) this.zone = opts.zone
  }

  private startLoop(): void {
    if (typeof window === 'undefined') return
    this.stopLoop()
    this.running = true
    this.nextStepAt = performance.now() + 40
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  private stopLoop(): void {
    this.running = false
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private tick(): void {
    if (!this.running || typeof performance === 'undefined') return
    const now = performance.now()
    // If tab slept or stalled, catch up smoothly without burst-firing old steps.
    if (now - this.nextStepAt > 400) this.nextStepAt = now + 20
    const stage = this.currentStage()
    // Subtle tempo lift under high danger (+4%) for tension.
    const bpm = stage.music.bpm * (1 + this.danger * 0.04)
    const stepMs = (60_000 / bpm) / 4
    while (this.nextStepAt < now + LOOKAHEAD_MS) {
      const delaySec = Math.max(0, (this.nextStepAt - now) / 1000)
      if (!this.muted) this.scheduleStep(this.step, this.bar, delaySec, stepMs / 1000)
      this.step = (this.step + 1) % 16
      if (this.step === 0) this.bar = (this.bar + 1) % 4
      this.nextStepAt += stepMs
    }
  }

  private scheduleStep(step: number, bar: number, delay: number, stepSec: number): void {
    const stage = this.currentStage()
    const m = stage.music
    const chordOff = m.chords[bar % m.chords.length] ?? 0
    const intensity = Math.min(1, this.stageIdx * 0.18 + this.energy * 0.55 + this.danger * 0.25)

    // Neon Zone: time-dilated dreamy crystal arpeggio & lush pad (drums drop out).
    if (this.zone) {
      if (step === 0 || step === 8) {
        const [n0, n1, n2, n3] = chordNotes(stage, bar, 0)
        playTone({ note: n0, dur: stepSec * 8, type: 'sine', vol: 0.075, delay })
        playTone({ note: n2, dur: stepSec * 7.5, type: 'triangle', vol: 0.045, delay: delay + 0.01 })
        playTone({ note: step === 0 ? n3 : n1, dur: stepSec * 6.5, type: 'sine', vol: 0.036, delay: delay + 0.025 })
      }
      if (step % 2 === 0) {
        const arpDeg = m.arp[step] ?? m.arp[(step + 1) % 16] ?? 0
        const midi = scaleNote(stage, arpDeg, chordOff, 2)
        playTone({ note: midi, dur: stepSec * 2.4, type: 'sine', vol: 0.06, delay })
        if (step % 4 === 0) {
          playTone({ note: midi - 12, dur: stepSec * 2.1, type: 'triangle', vol: 0.042, delay })
        }
      }
      return
    }

    // Warm pad bed on downbeat of each bar.
    if (step === 0) {
      const [n0, , n2] = chordNotes(stage, bar, 0)
      playTone({ note: n0, dur: stepSec * 7.5, type: 'sine', vol: 0.055, delay })
      playTone({ note: n2, dur: stepSec * 6.5, type: 'triangle', vol: 0.032, delay: delay + 0.015 })
    }

    // Kick drum
    if (m.kick[step]) {
      playTone({ freq: 118, glideTo: 36, dur: 0.125, type: 'sine', vol: 0.21 + intensity * 0.06, delay })
    } else if (this.danger > 0.55 && step % 4 === 2) {
      // Subtle heartbeat tension when stack nears the top.
      playTone({ freq: 88, glideTo: 40, dur: 0.08, type: 'sine', vol: 0.1, delay })
    }

    // Snare / retro clap (enters gently in stage 0 or fully at higher stages/energy)
    if (m.snare[step] && (this.stageIdx >= 1 || this.energy > 0.2 || step === 12)) {
      playNoise({ dur: 0.085, vol: 0.085 + intensity * 0.04, cutoff: 3000, highpass: 950, delay })
      playTone({ freq: 185, glideTo: 92, dur: 0.055, type: 'triangle', vol: 0.09, delay })
    }

    // Hi-hat shimmer
    const hat = m.hat[step] ?? 0
    if (hat > 0 && (this.stageIdx >= 1 || this.energy > 0.15 || hat === 2 || step % 4 === 2)) {
      playNoise({
        dur: hat === 2 ? 0.05 : 0.022,
        vol: (hat === 2 ? 0.048 : 0.028) * (0.7 + intensity * 0.45),
        highpass: 6800,
        delay,
      })
    }

    // Rolling synthwave bass
    const bassStep = m.bass[step]
    if (bassStep !== null && bassStep !== undefined) {
      const midi = m.rootMidi - 12 + chordOff + bassStep
      playTone({ note: midi, dur: stepSec * 1.45, type: 'triangle', vol: 0.125, delay })
      if (this.stageIdx >= 1 || this.energy > 0.25) {
        playTone({ note: midi, dur: stepSec * 1.15, type: 'sawtooth', vol: 0.042 + intensity * 0.025, delay })
      }
    }

    // Crystal arpeggio
    const arpDeg = m.arp[step]
    if (arpDeg !== null && arpDeg !== undefined) {
      const midi = scaleNote(stage, arpDeg, chordOff, 1)
      playTone({ note: midi, dur: stepSec * 1.55, type: 'triangle', vol: 0.068 + intensity * 0.02, delay })
      if (step % 4 === 0) {
        playTone({ note: midi + 12, dur: stepSec * 1.1, type: 'sine', vol: 0.032, delay })
      }
    }

    // Neon lead phrase (unfolds from stage 2+ or when riding a streak/combo)
    const leadDeg = m.lead[step]
    if (leadDeg !== null && leadDeg !== undefined && (this.stageIdx >= 2 || this.energy > 0.42)) {
      const midi = scaleNote(stage, leadDeg, chordOff, 1)
      playTone({ note: midi, dur: stepSec * 2.0, type: 'square', vol: 0.036 + intensity * 0.018, delay })
    }
  }

  // ------------------------------------------------------------------ SFX (in-key!)

  uiSelect(): void {
    const s = this.currentStage()
    playTone({ note: scaleNote(s, 4, 0, 1), dur: 0.055, type: 'triangle', vol: 0.16 })
  }

  uiStart(): void {
    const s = this.currentStage()
    const notes = [0, 2, 4, 5]
    notes.forEach((deg, i) => {
      playTone({ note: scaleNote(s, deg, 0, 1), dur: 0.11, type: 'triangle', vol: 0.22, delay: i * 0.045 })
    })
  }

  move(col = 4): void {
    const now = typeof performance === 'undefined' ? 0 : performance.now()
    if (now - this.lastMoveAt < 55) return
    this.lastMoveAt = now
    const s = this.currentStage()
    // Subtle pitch contour across columns 0..9 like a crystal marimba.
    const deg = Math.max(0, Math.min(4, Math.floor(col / 2)))
    playTone({ note: scaleNote(s, deg, this.currentChordOffset(), 1), dur: 0.032, type: 'triangle', vol: 0.11 })
  }

  softDrop(): void {
    const now = typeof performance === 'undefined' ? 0 : performance.now()
    if (now - this.lastSoftAt < 65) return
    this.lastSoftAt = now
    const s = this.currentStage()
    playTone({ note: scaleNote(s, 0, this.currentChordOffset(), 0), dur: 0.025, type: 'sine', vol: 0.09 })
  }

  rotate(kickIndex = 0, tSpin: TSpinKind = 'none'): void {
    const s = this.currentStage()
    const off = this.currentChordOffset()
    if (tSpin !== 'none') {
      // Unmistakable resonant T-Spin lock-in shimmer!
      const degs = tSpin === 'full' ? [2, 4, 5, 7] : [2, 4, 5]
      degs.forEach((d, i) => {
        playTone({ note: scaleNote(s, d, off, 1), dur: 0.12, type: 'triangle', vol: 0.22, delay: i * 0.024 })
        playTone({ note: scaleNote(s, d, off, 2), dur: 0.1, type: 'sine', vol: 0.11, delay: i * 0.024 })
      })
      return
    }
    const base = scaleNote(s, kickIndex > 0 ? 4 : 2, off, 1)
    playTone({ note: base, dur: 0.055, type: 'triangle', vol: 0.17 })
    if (kickIndex > 0) {
      playTone({ note: base + 7, dur: 0.075, type: 'sine', vol: 0.15, delay: 0.02 })
    }
  }

  hold(): void {
    const s = this.currentStage()
    const off = this.currentChordOffset()
    playTone({ note: scaleNote(s, 4, off, 1), dur: 0.06, type: 'sine', vol: 0.16 })
    playTone({ note: scaleNote(s, 2, off, 1), dur: 0.085, type: 'triangle', vol: 0.16, delay: 0.035 })
  }

  hardDrop(dist: number): void {
    const s = this.currentStage()
    const off = this.currentChordOffset()
    const punch = Math.min(1, 0.45 + dist / 22)
    playTone({ freq: 132, glideTo: 38, dur: 0.13, type: 'sine', vol: 0.34 * punch })
    playNoise({ dur: 0.06, vol: 0.18 * punch, cutoff: 1400 })
    playTone({ note: scaleNote(s, 0, off, 0), dur: 0.09, type: 'triangle', vol: 0.16 * punch })
  }

  lock(tSpin: TSpinKind = 'none'): void {
    const s = this.currentStage()
    const off = this.currentChordOffset()
    playTone({ note: scaleNote(s, 0, off, 0), dur: 0.065, type: 'triangle', vol: 0.18 })
    playNoise({ dur: 0.035, vol: 0.1, cutoff: 1100 })
    if (tSpin !== 'none') {
      playTone({ note: scaleNote(s, 4, off, 1), dur: 0.16, type: 'sine', vol: 0.2, delay: 0.02 })
      playTone({ note: scaleNote(s, 7, off, 1), dur: 0.2, type: 'triangle', vol: 0.18, delay: 0.06 })
    }
  }

  clear(info: ClearInfo): void {
    const s = this.currentStage()
    const off = this.currentChordOffset()
    const climb = Math.min(10, Math.max(0, info.combo))
    const notes = info.count >= 4 ? [0, 2, 4, 5, 7]
      : info.tSpin !== 'none' ? [0, 3, 4, 7]
        : [0, 2, 4].slice(0, Math.max(2, info.count + 1))

    notes.forEach((d, i) => {
      const midi = scaleNote(s, d + climb, off, 1)
      playTone({ note: midi, dur: 0.16 + i * 0.025, type: 'triangle', vol: 0.24, delay: i * 0.048 })
      if (info.count >= 4 || info.tSpin !== 'none') {
        playTone({ note: midi + 12, dur: 0.18, type: 'sine', vol: 0.13, delay: i * 0.048 + 0.015 })
      }
    })

    if (info.count >= 4 || info.tSpin === 'full') {
      // Sub bloom thump on big clears.
      playTone({ freq: 110, glideTo: 42, dur: 0.22, type: 'sine', vol: 0.3 })
    }

    if (info.b2b) {
      // High crystalline B2B shimmer overtone.
      const hi = scaleNote(s, 7 + climb, off, 2)
      playTone({ note: hi, dur: 0.26, type: 'sine', vol: 0.16, delay: 0.14 })
    }

    if (info.allClear) {
      // Euphoric 8-note harp cascade!
      for (let i = 0; i < 8; i++) {
        playTone({
          note: scaleNote(s, i * 2, 0, 1),
          dur: 0.28,
          type: i % 2 === 0 ? 'sine' : 'triangle',
          vol: 0.22,
          delay: 0.08 + i * 0.055,
        })
      }
    }
  }

  zoneReady(): void {
    const s = this.currentStage()
    const notes = [4, 7, 9]
    notes.forEach((d, i) => {
      playTone({ note: scaleNote(s, d, 0, 2), dur: 0.14, type: 'sine', vol: 0.18, delay: i * 0.045 })
    })
  }

  zoneStart(): void {
    const s = this.currentStage()
    playTone({ freq: 140, glideTo: 42, dur: 0.34, type: 'sine', vol: 0.32 })
    const chord = [0, 2, 4, 7, 9]
    chord.forEach((d, i) => {
      playTone({ note: scaleNote(s, d, 0, 1), dur: 0.38, type: 'triangle', vol: 0.19, delay: i * 0.04 })
      playTone({ note: scaleNote(s, d, 0, 2), dur: 0.34, type: 'sine', vol: 0.12, delay: i * 0.04 + 0.02 })
    })
  }

  zoneLine(total: number): void {
    const s = this.currentStage()
    const climb = Math.min(14, Math.max(0, total - 1))
    const midi = scaleNote(s, climb, this.currentChordOffset(), 1)
    playTone({ note: midi, dur: 0.16, type: 'triangle', vol: 0.22 })
    playTone({ note: midi + 12, dur: 0.14, type: 'sine', vol: 0.14, delay: 0.02 })
  }

  zoneDetonate(lines: number, allClear: boolean): void {
    const s = this.currentStage()
    playTone({ freq: 125, glideTo: 34, dur: 0.36, type: 'sine', vol: 0.36 })
    playNoise({ dur: 0.14, vol: 0.2, cutoff: 3400, highpass: 800, delay: 0.02 })
    const steps = Math.min(12, Math.max(5, lines + 2))
    for (let i = 0; i < steps; i++) {
      playTone({
        note: scaleNote(s, i * 2, 0, 1),
        dur: 0.26 + (lines >= 8 ? 0.08 : 0),
        type: i % 2 === 0 ? 'triangle' : 'sine',
        vol: 0.24,
        delay: 0.03 + i * 0.045,
      })
      if (lines >= 8 || allClear) {
        playTone({
          note: scaleNote(s, i * 2, 0, 2),
          dur: 0.22,
          type: 'sine',
          vol: 0.13,
          delay: 0.05 + i * 0.045,
        })
      }
    }
  }

  digFloor(): void {
    const s = this.currentStage()
    ;[0, 4, 7].forEach((d, i) => {
      playTone({ note: scaleNote(s, d, 0, 2), dur: 0.14, type: 'sine', vol: 0.16, delay: i * 0.04 })
    })
  }

  levelUp(stageIdx: number): void {
    const s = stageAt(stageIdx)
    const seq = [0, 2, 4, 5, 7]
    seq.forEach((d, i) => {
      playTone({ note: scaleNote(s, d, 0, 1), dur: 0.18, type: 'triangle', vol: 0.22, delay: i * 0.065 })
      playTone({ note: scaleNote(s, d, 0, 2), dur: 0.15, type: 'sine', vol: 0.1, delay: i * 0.065 + 0.02 })
    })
  }

  victory(): void {
    const s = this.currentStage()
    const fanfare = [0, 2, 4, 5, 7, 9, 10]
    fanfare.forEach((d, i) => {
      playTone({ note: scaleNote(s, d, 0, 1), dur: 0.26, type: 'triangle', vol: 0.25, delay: i * 0.08 })
      playTone({ note: scaleNote(s, d, 0, 2), dur: 0.22, type: 'sine', vol: 0.13, delay: i * 0.08 + 0.02 })
    })
  }

  gameOver(): void {
    const s = this.currentStage()
    const fall = [5, 4, 2, 0, -2]
    fall.forEach((d, i) => {
      playTone({ note: scaleNote(s, d, 0, 1), dur: 0.28, type: 'triangle', vol: 0.24, delay: i * 0.16 })
    })
  }
}

export const tetrisAudio = new TetrisAudio()
