// Global radio synthwave engine: bundles themes/radio/engine.ts with esbuild
// and drives it against a strict fake Web Audio API (non-finite values,
// exponential ramps to <= 0, start-twice / stop-before-start all throw).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'themes', 'radio')

async function load() {
  const out = esbuild.buildSync({
    stdin: {
      contents: `
        export { getRadioEngine } from './engine'
        export { STATIONS, STATION_NAMES } from './catalog'
      `,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'neutral',
    logLevel: 'error',
  })
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
}

const R = await load()
const { getRadioEngine, STATIONS } = R

// ---- strict fake Web Audio API ----

function bad(E, msg) { throw new E(msg) }
function finite(v, what) {
  if (typeof v !== 'number' || !Number.isFinite(v)) bad(TypeError, `${what}: non-finite ${v}`)
}

class Param {
  constructor(v = 0) { this._v = v; this.events = [] }
  get value() { return this._v }
  set value(v) { finite(v, 'value'); this._v = v }
  setValueAtTime(v, t) {
    finite(v, 'setValueAtTime'); finite(t, 'time')
    this._v = v; this.events.push(['set', v, t]); return this
  }
  linearRampToValueAtTime(v, t) {
    finite(v, 'linearRamp'); finite(t, 'time')
    this._v = v; this.events.push(['lin', v, t]); return this
  }
  exponentialRampToValueAtTime(v, t) {
    finite(v, 'expRamp'); finite(t, 'time')
    if (v <= 0) bad(RangeError, 'exponential ramp to ' + v)
    this._v = v; this.events.push(['exp', v, t]); return this
  }
  setTargetAtTime(v, t, c) {
    finite(v, 'setTarget'); finite(t, 'time'); finite(c, 'constant')
    if (c <= 0) bad(RangeError, 'time constant ' + c)
    this._v = v; this.events.push(['target', v, t, c]); return this
  }
  cancelScheduledValues(t) {
    finite(t, 'cancel'); this.events.push(['cancel', 0, t]); return this
  }
}

class Node {
  constructor(ctx) { this.ctx = ctx; ctx.nodes++ }
  connect(d) {
    if (!(d instanceof Node) && !(d instanceof Param)) bad(TypeError, 'connect to non-node')
    return d
  }
  disconnect() {}
}

class Source extends Node {
  constructor(ctx) { super(ctx); this.started = false; this.stopped = false; ctx.sources++ }
  start(t = 0) {
    finite(t, 'start')
    if (this.started) bad(Error, 'started twice')
    this.started = true
    this.at = t
    this.ctx.starts.push(t)
  }
  stop(t = 0) {
    finite(t, 'stop')
    if (!this.started) bad(Error, 'stop before start')
    if (t < this.at) bad(RangeError, `stop (${t}) before start (${this.at})`)
    this.stopped = true
    this.stopAt = t
  }
}

class Osc extends Source {
  constructor(ctx) {
    super(ctx)
    this.type = 'sine'
    this.frequency = new Param(440)
    this.detune = new Param(0)
    ctx.oscs.push(this)
  }
}

class BufSrc extends Source {
  constructor(ctx) { super(ctx); this.buffer = null; this.loop = false; this.loopStart = 0 }
  start(t = 0) {
    if (!this.buffer) bad(Error, 'no buffer')
    super.start(t)
  }
}

class Buf {
  constructor(ch, len, rate) {
    this.numberOfChannels = ch; this.length = len; this.sampleRate = rate; this.duration = len / rate
    this.data = Array.from({ length: ch }, () => new Float32Array(len))
  }
  getChannelData(i) { return this.data[i] }
}

class Gain extends Node {
  constructor(ctx) { super(ctx); this.gain = new Param(1); ctx.gains.push(this) }
}
class Filter extends Node {
  constructor(ctx) { super(ctx); this.type = 'lowpass'; this.frequency = new Param(350); this.Q = new Param(1); ctx.filters.push(this) }
}
class Delay extends Node {
  constructor(ctx, max) { super(ctx); finite(max, 'maxDelay'); this.delayTime = new Param(0); ctx.delays.push(this) }
}
class Convolver extends Node {
  constructor(ctx) { super(ctx); this.buffer = null; ctx.convolvers.push(this) }
}
class Panner extends Node {
  constructor(ctx) { super(ctx); this.pan = new Param(0); ctx.panners.push(this) }
}
class Compressor extends Node {
  constructor(ctx) {
    super(ctx)
    this.threshold = new Param(-24); this.knee = new Param(30); this.ratio = new Param(12)
    this.attack = new Param(0.003); this.release = new Param(0.25)
    ctx.compressors.push(this)
  }
}

class FakeContext {
  constructor() {
    FakeContext.last = this
    FakeContext.made++
    this.sampleRate = 44100
    this.currentTime = 0
    this.state = 'suspended'
    this.destination = new Node(this)
    this.nodes = 0
    this.sources = 0
    this.starts = []
    this.oscs = []
    this.gains = []
    this.filters = []
    this.delays = []
    this.convolvers = []
    this.panners = []
    this.compressors = []
    this.calls = []
  }
  createGain() { return new Gain(this) }
  createOscillator() { return new Osc(this) }
  createBufferSource() { return new BufSrc(this) }
  createBuffer(ch, len, rate) { return new Buf(ch, len, rate) }
  createBiquadFilter() { return new Filter(this) }
  createDelay(max = 1) { return new Delay(this, max) }
  createConvolver() { return new Convolver(this) }
  createStereoPanner() { return new Panner(this) }
  createDynamicsCompressor() { return new Compressor(this) }
  resume() { this.state = 'running'; this.calls.push('resume'); return Promise.resolve() }
  suspend() { this.state = 'suspended'; this.calls.push('suspend'); return Promise.resolve() }
  close() { this.state = 'closed'; this.calls.push('close'); return Promise.resolve() }
}
FakeContext.made = 0
FakeContext.last = null

let timers = []
const origSetInterval = globalThis.setInterval
const origClearInterval = globalThis.clearInterval
const origWindow = globalThis.window

function install() {
  FakeContext.made = 0
  FakeContext.last = null
  timers = []
  globalThis.window = { AudioContext: FakeContext }
  globalThis.setInterval = (fn) => { timers.push(fn); return timers.length }
  globalThis.clearInterval = (id) => { timers[id - 1] = null }
}

function uninstall() {
  getRadioEngine().dispose()
  getRadioEngine().hold(false)
  globalThis.setInterval = origSetInterval
  globalThis.clearInterval = origClearInterval
  if (origWindow === undefined) delete globalThis.window
  else globalThis.window = origWindow
}

function advance(ctx, seconds, step = 0.025) {
  const ticks = Math.round(seconds / step)
  for (let i = 0; i < ticks; i++) {
    ctx.currentTime = Number((ctx.currentTime + step).toFixed(6))
    for (const fn of timers) if (fn) fn()
  }
}

test('every station synthesises cleanly over 4 seconds within a tight CPU-light node budget', () => {
  install()
  try {
    const radio = getRadioEngine()
    radio.setFull()
    for (let i = 0; i < STATIONS.length; i++) {
      radio.playStation(i)
      const ctx = FakeContext.last
      assert.ok(ctx, 'context created')
      assert.equal(radio.station, i)
      assert.equal(radio.playing, true)
      const nodesBefore = ctx.nodes
      advance(ctx, 4)
      const created = ctx.nodes - nodesBefore
      assert.ok(created > 40, `station ${i} produced sound (${created} nodes)`)
      // Stay well below 750 short-lived nodes over 4s (~188/s ceiling) so mobile/low-end CPUs stay cool.
      assert.ok(created < 750, `station ${i} stayed CPU-light (${created} nodes / 4s)`)
    }
    const ctx = FakeContext.last
    assert.equal(FakeContext.made, 1, 'one shared AudioContext across all station switches')
    assert.ok(ctx.convolvers.length === 1 && ctx.convolvers[0].buffer, 'shared stereo gated reverb built once')
    assert.ok(ctx.delays.length >= 4, 'stereo chorus + stereo ping-pong delay built once')
    assert.ok(ctx.compressors.length === 1, 'master bus compressor built once')
    assert.ok(ctx.panners.length >= 4, 'stereo panning wired for chorus and ping-pong delay')
  } finally { uninstall() }
})

test('switching stations crossfades smoothly across decks and retunes delay without glitches', () => {
  install()
  try {
    const radio = getRadioEngine()
    radio.setFull()
    radio.playStation(0) // STARDUST RUN (128 BPM)
    const ctx = FakeContext.last
    advance(ctx, 0.6)

    // Calling playStation with the already-playing station is idempotent (no restart/pop).
    const oscsBeforeSame = ctx.oscs.length
    radio.playStation(0)
    assert.equal(ctx.oscs.length, oscsBeforeSame, 'same station did not restart')

    // Switch to slow ballad VOID CHOIR (96 BPM) — outgoing deck ramps down, incoming ramps up.
    const switchAt = ctx.currentTime
    radio.playStation(1)
    const expDown = ctx.gains.filter(g => g.gain.events.some(e => e[0] === 'exp' && e[1] <= 0.001 && e[2] > switchAt))
    const expUp = ctx.gains.filter(g => g.gain.events.some(e => e[0] === 'exp' && e[1] === 1 && e[2] > switchAt))
    assert.ok(expDown.length >= 4, 'outgoing deck faded dry + FX buses smoothly down')
    assert.ok(expUp.length >= 4, 'incoming deck faded dry + FX buses smoothly up')

    // Delay wet dipped around the BPM delay-time jump.
    const delRetuned = ctx.delays.filter(d => d.delayTime.events.some(e => e[0] === 'set' && e[2] > switchAt))
    assert.equal(delRetuned.length, 2, 'stereo ping-pong delay retuned to new station BPM')

    // Rapid station mashing across all 3 decks never throws or leaks timers.
    for (const s of [3, 6, 7, 8, 9, 5]) {
      advance(ctx, 0.04)
      radio.playStation(s)
    }
    assert.equal(timers.filter(Boolean).length, 1, 'only one scheduler interval active')
    assert.equal(radio.station, 5)
    advance(ctx, 1)
  } finally { uninstall() }
})

test('sustained lead notes hold their composed length and respond to intensity tiers and boss transpose', () => {
  install()
  try {
    const radio = getRadioEngine()
    // Station 1 (VOID CHOIR) opens with a long held A4 ('A4 - - E4 ...' = 6 sixteenths at 96 BPM ~ 0.93s).
    radio.setIntensity(3, false)
    radio.playStation(1)
    const ctx = FakeContext.last
    advance(ctx, 1.5)
    const longLeadOscs = ctx.oscs.filter(o =>
      (o.type === 'triangle' || o.type === 'sawtooth') &&
      o.frequency.value > 430 && o.frequency.value < 450 &&
      o.stopped && (o.stopAt - o.at) > 0.75,
    )
    assert.ok(longLeadOscs.length >= 2, 'held A4 lead note sustained across its full composed beat length')

    // Tier 0 thins out bass, lead and snare while keeping pad/kick/hat alive.
    radio.setIntensity(0, false)
    radio.playStation(6) // SOLAR MONOLITH
    const beforeTier0 = ctx.oscs.length
    advance(ctx, 1)
    const tier0Oscs = ctx.oscs.length - beforeTier0

    radio.setIntensity(3, true) // boss mode (+2 semitones, full band)
    radio.playStation(7) // FORCE POD RUN
    const beforeBoss = ctx.oscs.length
    advance(ctx, 1)
    const bossOscs = ctx.oscs.length - beforeBoss
    assert.ok(bossOscs > tier0Oscs, 'full band + boss spawns richer voices than quiet tier 0')
  } finally { uninstall() }
})

test('hold, suspend, stall recovery, and dispose follow the global radio contract', () => {
  install()
  try {
    const radio = getRadioEngine()
    radio.setFull()
    radio.playStation(9) // CROWN OF NEON
    const ctx = FakeContext.last
    assert.equal(ctx.state, 'running')

    // Hold locks the radio silent even if start/suspend(false) are called.
    radio.hold(true)
    assert.equal(ctx.state, 'suspended')
    radio.suspend(false)
    radio.start()
    assert.equal(ctx.state, 'suspended', 'held radio refuses to resume')

    // Releasing hold does not auto-resume; explicit suspend(false) resumes cleanly.
    radio.hold(false)
    assert.equal(ctx.state, 'suspended', 'release does not resume by itself')
    radio.suspend(false)
    assert.equal(ctx.state, 'running')

    // Calling suspend(false) while already running never dips musicBus gain.
    const gainEventsBefore = ctx.gains.map(g => g.gain.events.length)
    radio.suspend(false)
    assert.deepEqual(ctx.gains.map(g => g.gain.events.length), gainEventsBefore, 'running suspend(false) caused no gain dip')

    // Long tab stall never bursts stale notes in the past.
    ctx.currentTime += 25
    const s0 = ctx.starts.length
    advance(ctx, 0.1)
    assert.ok(ctx.starts.slice(s0).every(t => t >= ctx.currentTime - 0.2), 'no stale notes scheduled after a stall')

    // Dispose stops the scheduler and closes the context cleanly.
    radio.dispose()
    assert.equal(radio.started, false)
    assert.equal(radio.playing, false)
    assert.equal(radio.station, -1)
    assert.equal(timers.filter(Boolean).length, 0)
    assert.ok(ctx.calls.includes('close'))
  } finally { uninstall() }
})

test('degrades cleanly on minimal AudioContexts without StereoPanner or DynamicsCompressor', () => {
  install()
  const origPanner = FakeContext.prototype.createStereoPanner
  const origComp = FakeContext.prototype.createDynamicsCompressor
  FakeContext.prototype.createStereoPanner = undefined
  FakeContext.prototype.createDynamicsCompressor = undefined
  try {
    const radio = getRadioEngine()
    radio.setFull()
    radio.playStation(6)
    const ctx = FakeContext.last
    advance(ctx, 1.5)
    assert.ok(ctx.nodes > 30)
  } finally {
    FakeContext.prototype.createStereoPanner = origPanner
    FakeContext.prototype.createDynamicsCompressor = origComp
    uninstall()
  }
})
