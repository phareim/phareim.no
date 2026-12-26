/**
 * The global radio engine — one Neon Coast synthwave Web Audio sequencer for
 * the whole site.
 *
 * Keeps a single module-level instance behind `getRadioEngine()` that is
 * created on the first user gesture and never disposed by a theme unmount.
 * Games drive it (station, intensity, suspend, hold) and keep only their SFX /
 * engine-sound contexts local.
 *
 * Synthesis architecture (pure Web Audio math, zero audio assets):
 * - 3-deck crossfade ring (`decks[0..2]`): switching stations smoothly ramps
 *   the outgoing deck's dry, chorus, reverb and delay sends down over 160 ms
 *   while bringing the incoming deck up — zero clicks, zero pops, zero
 *   clashing lingering pads even when rapidly cycling with M.
 * - Persistent zero-per-note-cost FX buses:
 *   • Juno-style stereo chorus (dual inverted-LFO modulated short delays)
 *   • 80s gated stereo plate reverb (pre-delayed, high-passed, crisp gate knee)
 *   • Stereo ping-pong tape dotted-eighth delay (warm damped feedback, glitch-
 *     free BPM retune on station switch)
 *   • Gentle master bus warmth low-pass + soft dynamics compressor
 * - Per-station `SynthProfile` (warm shared-filter pads with phrase-arc cutoff
 *   sweeps, punchy resonant analog bass + sub-sine, expressive full-sustain
 *   dual-osc leads with delayed vibrato, velocity-accented drums + gentle
 *   kick-triggered sidechain pump on the pad/bass bus).
 *
 * Track data is imported, not copied: `STATIONS` in `catalog.ts` decides the
 * dial order; Galaga, OutRun and `tracks.ts` own the notes.
 */
import { TRACKS as GALAGA_TRACKS, intensityVoices, transposeFor, hz } from '../galaga/audio'
import { TRACKS as OUTRUN_TRACKS } from '../outrun/audio'
import { STATIONS } from './catalog'
import { ARCADE_TRACKS, STATION_PROFILES, parseLead, type SeqTrack, type SynthProfile } from './tracks'

const SEQ_TRACKS: readonly SeqTrack[] = [...GALAGA_TRACKS, ...OUTRUN_TRACKS, ...ARCADE_TRACKS]

const EPS = 0.0001
const MUSIC_GAIN = 0.36
const DELAY_WET = 0.32
const CROSSFADE_OUT = 0.16
const CROSSFADE_IN = 0.11
const LOOKAHEAD = 0.14
const TICK_MS = 25

interface Deck {
  out: GainNode
  pump: GainNode
  chorusBus: GainNode
  revBus: GainNode
  delBus: GainNode
}

function clampFreq(f: number): number {
  return Math.max(24, Math.min(18000, Number.isFinite(f) ? f : 440))
}

function clampDelay(s: number): number {
  return Math.max(0.06, Math.min(0.95, Number.isFinite(s) ? s : 0.35))
}

/** Deterministic PRNG for the stereo reverb IR so sound is consistent across loads. */
function makeRng(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0
    return ((s >>> 0) / 4294967296) * 2 - 1
  }
}

export type RadioEngine = ReturnType<typeof createRadioEngine>

function createRadioEngine() {
  let ac: AudioContext | null = null
  let master: GainNode
  let musicBus: GainNode
  let noise: AudioBuffer
  let chorusLfo: OscillatorNode | null = null
  let delayL: DelayNode
  let delayR: DelayNode
  let delWet: GainNode
  let decks: Deck[] = []
  let activeDeck = 0
  let station = -1
  let step = 0
  let nextTime = 0
  let timer: ReturnType<typeof setInterval> | null = null
  let lead: number[] = []
  let tier: 0 | 1 | 2 | 3 = 3
  let bossMode = false
  /** A game with its own soundtrack holds the radio silent; nothing resumes it until released. */
  let held = false

  function panConnect(src: AudioNode, pan: number, dest: AudioNode): void {
    if (ac && typeof ac.createStereoPanner === 'function') {
      const p = ac.createStereoPanner()
      p.pan.value = Math.max(-1, Math.min(1, pan))
      src.connect(p)
      p.connect(dest)
    } else {
      src.connect(dest)
    }
  }

  function makeDeck(
    destMusic: AudioNode,
    destChorus: AudioNode,
    destReverb: AudioNode,
    destDelay: AudioNode,
    initial: number,
  ): Deck {
    const a = ac!
    const out = a.createGain()
    out.gain.value = initial
    out.connect(destMusic)

    const pump = a.createGain()
    pump.gain.value = 1
    pump.connect(out)

    const chorusBus = a.createGain()
    chorusBus.gain.value = initial
    chorusBus.connect(destChorus)

    const revBus = a.createGain()
    revBus.gain.value = initial
    revBus.connect(destReverb)

    const delBus = a.createGain()
    delBus.gain.value = initial
    delBus.connect(destDelay)

    return { out, pump, chorusBus, revBus, delBus }
  }

  function fadeDeck(d: Deck, target: number, now: number, dur: number): void {
    const to = Math.max(EPS, target)
    const end = now + Math.max(0.02, dur)
    for (const node of [d.out, d.chorusBus, d.revBus, d.delBus]) {
      try {
        const cur = Math.max(EPS, node.gain.value)
        node.gain.cancelScheduledValues(now)
        node.gain.setValueAtTime(cur, now)
        node.gain.exponentialRampToValueAtTime(to, end)
      } catch {
        // context closing
      }
    }
  }

  function buildGatedReverbIR(a: AudioContext): AudioBuffer {
    const sr = a.sampleRate || 44100
    const len = Math.max(64, Math.floor(sr * 0.62))
    const ir = a.createBuffer(2, len, sr)
    const preDelay = Math.floor(sr * 0.014)
    const gateStart = Math.floor(sr * 0.26)
    const gateEnd = Math.floor(sr * 0.44)
    const rng = makeRng(0x51a710)
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c)
      // Gentle one-pole smoothing inside the IR removes brittle fizz.
      let prev = 0
      for (let i = 0; i < len; i++) {
        if (i < preDelay) {
          ch[i] = 0
          continue
        }
        const n = rng()
        prev = prev * 0.35 + n * 0.65
        let env: number
        if (i < gateStart) {
          const u = (i - preDelay) / Math.max(1, gateStart - preDelay)
          env = (0.85 + 0.15 * Math.sin(u * Math.PI)) * (1 - u * 0.32)
        } else if (i < gateEnd) {
          const u = (i - gateStart) / Math.max(1, gateEnd - gateStart)
          env = 0.68 * Math.pow(1 - u, 2.4)
        } else {
          const u = (i - gateEnd) / Math.max(1, len - gateEnd)
          env = 0.04 * (1 - u)
        }
        ch[i] = prev * env * 0.48
      }
    }
    return ir
  }

  function ensure(): boolean {
    if (ac) {
      if (ac.state === 'suspended' && !held) ac.resume().catch(() => {})
      return true
    }
    const Ctor = typeof window !== 'undefined'
      ? (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)
      : null
    if (!Ctor) return false
    try {
      ac = new Ctor()
    } catch {
      return false
    }

    // Master chain: musicBus -> gentle warmth LP -> soft limiter -> master -> out.
    master = ac.createGain()
    master.gain.value = 0.84
    master.connect(ac.destination)

    let masterIn: AudioNode = master
    if (typeof ac.createDynamicsCompressor === 'function') {
      const comp = ac.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.knee.value = 12
      comp.ratio.value = 3
      comp.attack.value = 0.008
      comp.release.value = 0.16
      comp.connect(master)
      masterIn = comp
    }

    const masterWarm = ac.createBiquadFilter()
    masterWarm.type = 'lowpass'
    masterWarm.frequency.value = 14200
    masterWarm.Q.value = 0.55
    masterWarm.connect(masterIn)

    musicBus = ac.createGain()
    musicBus.gain.value = MUSIC_GAIN
    musicBus.connect(masterWarm)

    // Shared 2-second white noise buffer for snare, hats and phrase shimmer.
    const sr = ac.sampleRate || 44100
    noise = ac.createBuffer(1, Math.max(64, Math.floor(sr * 2)), sr)
    const d = noise.getChannelData(0)
    const rng = makeRng(0x808909)
    for (let i = 0; i < d.length; i++) d[i] = rng()

    // 1. Shared Juno-style stereo chorus (persistent, zero per-note overhead).
    const chorusIn = ac.createBiquadFilter()
    chorusIn.type = 'highpass'
    chorusIn.frequency.value = 180

    const chorusWet = ac.createGain()
    chorusWet.gain.value = 0.42
    chorusWet.connect(musicBus)

    const cDelayL = ac.createDelay(0.1)
    cDelayL.delayTime.value = 0.014
    const cDelayR = ac.createDelay(0.1)
    cDelayR.delayTime.value = 0.021

    chorusIn.connect(cDelayL)
    chorusIn.connect(cDelayR)
    panConnect(cDelayL, -0.72, chorusWet)
    panConnect(cDelayR, 0.72, chorusWet)

    const lfo = ac.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 0.42
    const depthL = ac.createGain()
    depthL.gain.value = 0.0024
    const depthR = ac.createGain()
    depthR.gain.value = -0.0024
    lfo.connect(depthL)
    lfo.connect(depthR)
    depthL.connect(cDelayL.delayTime)
    depthR.connect(cDelayR.delayTime)
    lfo.start(ac.currentTime)
    chorusLfo = lfo

    // 2. Shared 80s gated stereo plate reverb.
    const revHp = ac.createBiquadFilter()
    revHp.type = 'highpass'
    revHp.frequency.value = 320
    const reverb = ac.createConvolver()
    reverb.buffer = buildGatedReverbIR(ac)
    const revLp = ac.createBiquadFilter()
    revLp.type = 'lowpass'
    revLp.frequency.value = 6000
    const revGain = ac.createGain()
    revGain.gain.value = 0.38
    revHp.connect(reverb)
    reverb.connect(revLp)
    revLp.connect(revGain)
    revGain.connect(musicBus)

    // 3. Shared stereo ping-pong tape dotted-eighth delay.
    const delayIn = ac.createGain()
    delayIn.gain.value = 1
    delayL = ac.createDelay(1)
    delayL.delayTime.value = 0.35
    delayR = ac.createDelay(1)
    delayR.delayTime.value = 0.24

    const delLpL = ac.createBiquadFilter()
    delLpL.type = 'lowpass'
    delLpL.frequency.value = 2800
    const delLpR = ac.createBiquadFilter()
    delLpR.type = 'lowpass'
    delLpR.frequency.value = 2300

    const fbLR = ac.createGain()
    fbLR.gain.value = 0.42
    const fbRL = ac.createGain()
    fbRL.gain.value = 0.28

    delWet = ac.createGain()
    delWet.gain.value = DELAY_WET
    delWet.connect(musicBus)

    delayIn.connect(delayL)
    delayL.connect(delLpL)
    delLpL.connect(fbLR)
    fbLR.connect(delayR)
    delayR.connect(delLpR)
    delLpR.connect(fbRL)
    fbRL.connect(delayL)
    panConnect(delLpL, -0.65, delWet)
    panConnect(delLpR, 0.65, delWet)

    // 4. Three crossfade decks so rapid station switching stays click-free.
    decks = [
      makeDeck(musicBus, chorusIn, revHp, delayIn, EPS),
      makeDeck(musicBus, chorusIn, revHp, delayIn, EPS),
      makeDeck(musicBus, chorusIn, revHp, delayIn, EPS),
    ]
    activeDeck = 0

    if (ac.state === 'suspended' && !held) ac.resume().catch(() => {})
    return true
  }

  function noiseSource(loop = false): AudioBufferSourceNode {
    const src = ac!.createBufferSource()
    src.buffer = noise
    src.loop = loop
    if (loop) src.loopStart = Math.random() * 0.8
    return src
  }

  /** Warm shared-filter Juno pad chord (one filter + one ADSR per bar). */
  function playPad(
    chord: readonly number[],
    transpose: number,
    at: number,
    dur: number,
    p: SynthProfile,
    sweep: number,
    deck: Deck,
    tierScale: number,
  ): void {
    if (!ac || chord.length === 0) return
    const t = Math.max(ac.currentTime, at)
    const d = Math.max(0.15, dur)
    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 1.15
    const baseCut = clampFreq((p.padCutoff + p.padSweep * sweep) * tierScale)
    lp.frequency.setValueAtTime(clampFreq(baseCut * 0.72), t)
    lp.frequency.exponentialRampToValueAtTime(baseCut, t + Math.min(d * 0.45, p.padAttack * 1.4))
    lp.frequency.exponentialRampToValueAtTime(clampFreq(baseCut * 0.62), t + d)

    const g = ac.createGain()
    const peak = Math.max(EPS * 2, p.padVol * tierScale)
    const attack = Math.min(d * 0.35, Math.max(0.03, p.padAttack))
    const releaseAt = t + Math.max(attack + 0.02, d * 0.82)
    g.gain.setValueAtTime(EPS, t)
    g.gain.exponentialRampToValueAtTime(peak, t + attack)
    g.gain.linearRampToValueAtTime(peak * 0.92, releaseAt)
    g.gain.exponentialRampToValueAtTime(EPS, t + d + 0.06)

    lp.connect(g)
    g.connect(deck.pump)
    g.connect(deck.chorusBus)

    const spreads = [-1, 0.65, -0.35, 0.9]
    for (let i = 0; i < chord.length; i++) {
      const m = chord[i]! + transpose
      const o = ac.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = clampFreq(hz(m))
      o.detune.value = (spreads[i % spreads.length]!) * p.padDetune
      o.connect(lp)
      o.start(t)
      o.stop(t + d + 0.09)
    }
    // Warm fundamental triangle reinforcement at higher intensity tiers.
    if (tier >= 2) {
      const sub = ac.createOscillator()
      sub.type = 'triangle'
      sub.frequency.value = clampFreq(hz(chord[0]! + transpose - 12))
      sub.connect(lp)
      sub.start(t)
      sub.stop(t + d + 0.09)
    }
  }

  /** Punchy resonant synthwave bass + tight sub-sine weight. */
  function playBass(
    m: number,
    at: number,
    dur: number,
    p: SynthProfile,
    sweep: number,
    accent: number,
    deck: Deck,
  ): void {
    if (!ac || m < 0) return
    const t = Math.max(ac.currentTime, at)
    const d = Math.max(0.05, dur)
    const freq = clampFreq(hz(m))

    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = p.bassQ
    const hi = clampFreq(p.bassCutoff * (0.85 + 0.38 * sweep) * accent)
    const lo = clampFreq(p.bassFloor)
    lp.frequency.setValueAtTime(hi, t)
    lp.frequency.exponentialRampToValueAtTime(Math.min(hi, lo), t + d * 0.72)

    const g = ac.createGain()
    const peak = Math.max(EPS * 2, 0.2 * accent)
    g.gain.setValueAtTime(EPS, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.006)
    g.gain.exponentialRampToValueAtTime(EPS, t + d)

    const o = ac.createOscillator()
    o.type = p.bassWave
    o.frequency.value = freq
    o.connect(lp)

    // Keep fundamental/sub-sine tight and audible on both phones and monitors.
    if (p.bassSub > 0.01) {
      const sub = ac.createOscillator()
      sub.type = 'sine'
      sub.frequency.value = clampFreq(m >= 48 ? freq * 0.5 : m < 36 ? freq * 2 : freq)
      const sg = ac.createGain()
      sg.gain.value = p.bassSub
      sub.connect(sg)
      sg.connect(g)
      sub.start(t)
      sub.stop(t + d + 0.03)
    }

    lp.connect(g)
    g.connect(deck.pump)
    o.start(t)
    o.stop(t + d + 0.03)
  }

  /** Crystalline chorus-kissed arpeggio pluck. */
  function playArp(
    m: number,
    at: number,
    dur: number,
    p: SynthProfile,
    sweep: number,
    accent: number,
    deck: Deck,
  ): void {
    if (!ac || m < 0) return
    const t = Math.max(ac.currentTime, at)
    const d = Math.max(0.04, dur)

    const o = ac.createOscillator()
    o.type = p.arpWave
    o.frequency.value = clampFreq(hz(m))

    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 1.6
    const hi = clampFreq(p.arpCutoff * (0.78 + 0.42 * sweep))
    lp.frequency.setValueAtTime(hi, t)
    lp.frequency.exponentialRampToValueAtTime(clampFreq(Math.min(hi, 540)), t + d)

    const g = ac.createGain()
    const peak = Math.max(EPS * 2, p.arpVol * accent)
    g.gain.setValueAtTime(EPS, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.005)
    g.gain.exponentialRampToValueAtTime(EPS, t + d)

    o.connect(lp)
    lp.connect(g)
    g.connect(deck.chorusBus)
    g.connect(deck.out)
    o.start(t)
    o.stop(t + d + 0.03)
  }

  /** Expressive dual-oscillator synth lead holding the full composed note length. */
  function playLead(
    m: number,
    at: number,
    dur: number,
    holdSteps: number,
    p: SynthProfile,
    sweep: number,
    deck: Deck,
  ): void {
    if (!ac || m < 0) return
    const t = Math.max(ac.currentTime, at)
    const d = Math.max(0.06, dur)
    const freq = clampFreq(hz(m))

    const o1 = ac.createOscillator()
    o1.type = p.leadWave
    o1.frequency.value = freq
    o1.detune.value = -p.leadDetune * 0.45

    const o2 = ac.createOscillator()
    o2.type = p.leadWave2
    o2.frequency.value = freq
    o2.detune.value = p.leadDetune * 0.55

    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = p.leadQ
    const peakCut = clampFreq(p.leadCutoff * (0.9 + 0.22 * sweep))
    lp.frequency.setValueAtTime(clampFreq(peakCut * 0.65), t)
    lp.frequency.exponentialRampToValueAtTime(peakCut, t + Math.min(0.04, d * 0.25))
    lp.frequency.exponentialRampToValueAtTime(clampFreq(Math.max(600, peakCut * 0.46)), t + d)

    const g = ac.createGain()
    const peak = Math.max(EPS * 2, p.leadVol)
    const sustainAt = t + Math.max(0.02, d * 0.82)
    g.gain.setValueAtTime(EPS, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.012)
    g.gain.linearRampToValueAtTime(peak * 0.78, sustainAt)
    g.gain.exponentialRampToValueAtTime(EPS, t + d + 0.05)

    // Delayed analog pitch vibrato blooms on sustained melody notes.
    if (holdSteps >= 4 && p.leadVib > 0 && d > 0.22) {
      const vib = ac.createOscillator()
      vib.type = 'sine'
      vib.frequency.value = 5.3
      const vg = ac.createGain()
      vg.gain.setValueAtTime(0, t)
      vg.gain.setValueAtTime(0, t + 0.14)
      vg.gain.linearRampToValueAtTime(p.leadVib, t + Math.min(d * 0.75, 0.36))
      vib.connect(vg)
      vg.connect(o1.detune)
      vg.connect(o2.detune)
      vib.start(t)
      vib.stop(t + d + 0.07)
    }

    o1.connect(lp)
    o2.connect(lp)
    lp.connect(g)
    g.connect(deck.out)

    // Send lead cleanly into stereo ping-pong tape delay.
    if (p.leadDelay > 0.01) {
      const ds = ac.createGain()
      ds.gain.value = p.leadDelay
      g.connect(ds)
      ds.connect(deck.delBus)
    }

    o1.start(t)
    o2.start(t)
    o1.stop(t + d + 0.07)
    o2.stop(t + d + 0.07)
  }

  /** Punchy 80s synthwave drums + gentle kick sidechain pump. */
  function playDrum(
    kind: 'k' | 's' | 'h' | 'o' | 'c',
    at: number,
    stepDur: number,
    accent: number,
    p: SynthProfile,
    deck: Deck,
  ): void {
    if (!ac) return
    const t = Math.max(ac.currentTime, at)

    if (kind === 'k') {
      // Sub/body punch.
      const o = ac.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(164, t)
      o.frequency.exponentialRampToValueAtTime(45, t + 0.09)
      const g = ac.createGain()
      g.gain.setValueAtTime(Math.max(EPS * 2, 0.54 * p.kickPunch), t)
      g.gain.exponentialRampToValueAtTime(EPS, t + 0.21)
      o.connect(g)
      g.connect(deck.out)
      o.start(t)
      o.stop(t + 0.24)

      // Subtle beater click so the kick cuts through phone/laptop speakers.
      const ck = ac.createOscillator()
      ck.type = 'triangle'
      ck.frequency.setValueAtTime(1280, t)
      ck.frequency.exponentialRampToValueAtTime(220, t + 0.016)
      const cg = ac.createGain()
      cg.gain.setValueAtTime(0.12 * p.kickPunch, t)
      cg.gain.exponentialRampToValueAtTime(EPS, t + 0.022)
      ck.connect(cg)
      cg.connect(deck.out)
      ck.start(t)
      ck.stop(t + 0.03)

      // Gentle 80s sidechain breathing on the pad/bass pump bus.
      if (p.sidechain > 0.01) {
        const dip = Math.max(0.45, 1 - p.sidechain)
        const recover = Math.max(0.03, stepDur * 0.85)
        deck.pump.gain.setTargetAtTime(dip, t, 0.004)
        deck.pump.gain.setTargetAtTime(1, t + 0.02, recover)
      }
    } else if (kind === 's') {
      // 80s Linn/DMX gated snare: pitch-dropped woody body + crisp crack -> gated plate.
      const src = noiseSource(false)
      const hp = ac.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 1450
      hp.Q.value = 0.9
      const ng = ac.createGain()
      ng.gain.setValueAtTime(0.32 * accent, t)
      ng.gain.exponentialRampToValueAtTime(EPS, t + 0.17)
      src.connect(hp)
      hp.connect(ng)
      ng.connect(deck.out)

      const rg = ac.createGain()
      rg.gain.value = Math.max(0.05, p.snareGate)
      ng.connect(rg)
      rg.connect(deck.revBus)

      const body = ac.createOscillator()
      body.type = 'triangle'
      body.frequency.setValueAtTime(215, t)
      body.frequency.exponentialRampToValueAtTime(128, t + 0.075)
      const bg = ac.createGain()
      bg.gain.setValueAtTime(0.22 * accent, t)
      bg.gain.exponentialRampToValueAtTime(EPS, t + 0.095)
      body.connect(bg)
      bg.connect(deck.out)

      src.start(t)
      src.stop(t + 0.2)
      body.start(t)
      body.stop(t + 0.12)
    } else if (kind === 'h' || kind === 'o') {
      const open = kind === 'o'
      const src = noiseSource(false)
      const hp = ac.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = open ? 6400 : 7800
      hp.Q.value = 1.4
      const dur = open ? 0.15 : 0.038
      const g = ac.createGain()
      g.gain.setValueAtTime(Math.max(EPS * 2, (open ? 0.11 : 0.095) * accent), t)
      g.gain.exponentialRampToValueAtTime(EPS, t + dur)
      src.connect(hp)
      hp.connect(g)
      g.connect(deck.out)
      if (open) g.connect(deck.revBus)
      src.start(t)
      src.stop(t + dur + 0.03)
    } else {
      // Subtle airy turnaround shimmer on bar 0 of each 8-bar loop.
      const src = noiseSource(false)
      const bp = ac.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 5400
      bp.Q.value = 0.8
      const g = ac.createGain()
      g.gain.setValueAtTime(0.048, t)
      g.gain.exponentialRampToValueAtTime(EPS, t + 0.55)
      src.connect(bp)
      bp.connect(g)
      g.connect(deck.revBus)
      src.start(t)
      src.stop(t + 0.6)
    }
  }

  function arpNoteFor(chord: readonly number[], s16: number, pattern: SynthProfile['arpPattern']): number {
    const n = chord.length
    if (n === 0) return 60
    const mul = bossMode ? 2 : 1
    if (pattern === 'updown' && n >= 3) {
      const idx = [0, 1, 2, 1][(s16 * mul) % 4]!
      return chord[idx % n]!
    }
    if (pattern === 'pulse' && n >= 3) {
      const idx = [0, 2, 1, 2][(s16 * mul) % 4]!
      return chord[idx % n]!
    }
    return chord[(s16 * mul) % n]!
  }

  function schedule(): void {
    if (!ac || station < 0 || decks.length === 0) return
    const tr = SEQ_TRACKS[station]!
    const p = STATION_PROFILES[station] ?? STATION_PROFILES[0]!
    const deck = decks[activeDeck]!
    const stepDur = 60 / tr.bpm / 4
    const v = intensityVoices(tier)
    const transpose = transposeFor(bossMode)
    const tierScale = tier === 0 ? 0.72 : tier === 1 ? 0.86 : 1.0

    // Stall protection: a long hidden-tab pause never bursts stale notes.
    if (nextTime < ac.currentTime - 0.25) nextTime = ac.currentTime + 0.03

    while (nextTime < ac.currentTime + LOOKAHEAD) {
      const s16 = step % 16
      const bar = Math.floor(step / 16) % tr.bars.length
      const barDef = tr.bars[bar]!
      const swingShift = s16 % 2 === 1 ? p.swing * stepDur : 0
      const at = Math.max(ac.currentTime, nextTime + swingShift)

      // Smooth 8-bar macro filter sweep (opens across the phrase, lifts on boss).
      const phrase = (bar + s16 / 16) / tr.bars.length
      const sweep = Math.min(1, 0.5 - 0.5 * Math.cos(phrase * Math.PI * 2) + (bossMode ? 0.22 : 0))

      // Drums.
      if (tr.kick[s16] === 'x') playDrum('k', at, stepDur, 1, p, deck)
      if (v.snare && tr.snare[s16] === 'x') {
        const snAcc = s16 === 4 || s16 === 12 ? 1.0 : 0.72
        playDrum('s', at, stepDur, snAcc, p, deck)
      }
      const hch = tr.hat[s16]
      if (hch === 'x' || hch === 'o') {
        const hAcc = s16 % 4 === 2 ? 1.25 : s16 % 2 === 0 ? 0.92 : 0.65
        playDrum(hch === 'o' ? 'o' : 'h', at, stepDur, hAcc, p, deck)
      }
      if (bar === 0 && s16 === 0 && step > 0 && tier >= 2) {
        playDrum('c', at, stepDur, 1, p, deck)
      }

      // Bass.
      const bch = tr.bass[s16]
      if (v.bass && bch && bch !== '.') {
        const off = bch === 'R' ? 0 : bch === 'o' ? p.bassOctave : bch === '5' ? 7 : 0
        const bAcc = s16 % 4 === 0 ? 1.08 : 0.92
        playBass(barDef.root + off + transpose, at, stepDur * 1.65, p, sweep, bAcc, deck)
      }

      // Arpeggio.
      if (v.arp && tr.arp) {
        const arpNote = arpNoteFor(barDef.chord, s16, p.arpPattern) + transpose + 12
        const aAcc = s16 % 4 === 0 ? 1.15 : s16 % 2 === 0 ? 0.9 : 0.75
        playArp(arpNote, at, stepDur * 0.88, p, sweep, aAcc, deck)
      }

      // Warm Juno pad (once per bar).
      if (tr.pad && s16 === 0) {
        playPad(barDef.chord, transpose, at, stepDur * 16, p, sweep, deck, tierScale)
      }

      // Singing synth lead (sustained across all trailing '-' hold tokens).
      const li = step % lead.length
      const ln = lead[li]
      if (v.lead && ln !== undefined && ln >= 0) {
        let len = 1
        while (len < 16 && lead[(li + len) % lead.length] === -2) len++
        const dur = stepDur * Math.max(0.9, len - 0.14)
        playLead(ln + transpose, at, dur, len, p, sweep, deck)
      }

      nextTime += stepDur
      step++
    }
  }

  /** Create/resume the context. Must run inside a user gesture. */
  function start(): boolean {
    return ensure()
  }

  /**
   * Start station i, crossfading cleanly from any playing station — unless
   * station i is already playing, in which case this only resumes the context
   * (so a theme switch mid-song does not restart the track).
   */
  function playStation(i: number): void {
    if (!ensure() || i < 0 || i >= STATIONS.length) return
    if (station === i && timer) return
    const wasPlaying = station >= 0 && timer !== null
    stopScheduler()

    const a = ac!
    const now = a.currentTime
    const tr = SEQ_TRACKS[i]!

    // Smooth click-free crossfade between decks.
    if (wasPlaying && decks.length > 0) {
      fadeDeck(decks[activeDeck]!, EPS, now, CROSSFADE_OUT)
      activeDeck = (activeDeck + 1) % decks.length
    }
    const nextDeck = decks[activeDeck]!
    try {
      nextDeck.pump.gain.cancelScheduledValues(now)
      nextDeck.pump.gain.setValueAtTime(1, now)
    } catch {
      // context closing
    }
    fadeDeck(nextDeck, 1, now, wasPlaying ? CROSSFADE_IN : 0.05)

    // Glitch-free dotted-eighth + half-beat ping-pong delay retune.
    const beat = 60 / tr.bpm
    const newL = clampDelay(beat * 0.75)
    const newR = clampDelay(beat * 0.5)
    try {
      delayL.delayTime.cancelScheduledValues(now)
      delayR.delayTime.cancelScheduledValues(now)
      if (wasPlaying) {
        const curWet = Math.max(EPS, delWet.gain.value)
        delWet.gain.cancelScheduledValues(now)
        delWet.gain.setValueAtTime(curWet, now)
        delWet.gain.exponentialRampToValueAtTime(EPS, now + 0.045)
        delayL.delayTime.setValueAtTime(newL, now + 0.05)
        delayR.delayTime.setValueAtTime(newR, now + 0.05)
        delWet.gain.setValueAtTime(EPS, now + 0.055)
        delWet.gain.exponentialRampToValueAtTime(DELAY_WET, now + 0.135)
      } else {
        delayL.delayTime.setValueAtTime(newL, now)
        delayR.delayTime.setValueAtTime(newR, now)
        delWet.gain.cancelScheduledValues(now)
        delWet.gain.setValueAtTime(DELAY_WET, now)
      }
    } catch {
      // context closing
    }

    station = i
    step = 0
    lead = parseLead(tr.lead)
    nextTime = now + (wasPlaying ? 0.045 : 0.05)
    schedule()
    timer = setInterval(schedule, TICK_MS)
  }

  function stopScheduler(): void {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  /** Galaga and Space Voyagers II drive this per wave (tier) and boss (transpose +2). */
  function setIntensity(t: 0 | 1 | 2 | 3, boss: boolean): void {
    tier = t
    bossMode = boss
  }

  /** OutRun never thins the band: full intensity, no transpose. */
  function setFull(): void {
    tier = 3
    bossMode = false
  }

  function suspend(on: boolean): void {
    if (!ac) return
    if (on) {
      ac.suspend().catch(() => {})
    } else if (!held) {
      if (ac.state !== 'running') {
        const now = ac.currentTime
        if (nextTime < now - 0.1) nextTime = now + 0.03
        try {
          musicBus.gain.cancelScheduledValues(now)
          musicBus.gain.setValueAtTime(EPS, now)
          musicBus.gain.exponentialRampToValueAtTime(MUSIC_GAIN, now + 0.025)
        } catch {
          // context closing
        }
      }
      ac.resume().catch(() => {})
    }
  }

  /**
   * Neon Shrine and the portal play their own music: while held, the radio
   * stays silent whatever else asks it to play (a first-gesture autostart,
   * an unmute, a pause menu closing). Releasing does not resume by itself.
   */
  function hold(on: boolean): void {
    held = on
    if (on && ac) ac.suspend().catch(() => {})
  }

  /** Only for tests/HMR — themes never dispose the shared radio. */
  function dispose(): void {
    stopScheduler()
    station = -1
    if (chorusLfo) {
      try { chorusLfo.stop() } catch { /* already stopped */ }
      chorusLfo = null
    }
    decks = []
    activeDeck = 0
    if (ac) ac.close().catch(() => {})
    ac = null
  }

  return {
    start,
    playStation,
    setIntensity,
    setFull,
    suspend,
    hold,
    dispose,
    get station() { return station },
    /** True once a context exists (it may still be suspended). */
    get started() { return ac !== null },
    get playing() { return timer !== null },
  }
}

let instance: RadioEngine | null = null

/** The site-wide music engine. Stable across theme switches by design. */
export function getRadioEngine(): RadioEngine {
  if (!instance) instance = createRadioEngine()
  return instance
}
