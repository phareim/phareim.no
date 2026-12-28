/**
 * P5 — THE TEST CARD (`docs/games/neon-shrine-offers.md`):
 * Pre-renderer WebGL2 & frame-time meter. Loaded lazily ONLY when `sessionStorage['zelda.card']`
 * is set, so normal visitors to `/` download zero bytes of it.
 */

export interface CardStationResult {
  index: number
  id: string
  label: string
  frames: number
  medianMs: number
  p95Ms: number
  maxMs: number
  over25: number
  drawsAvg: number
  linkPrograms: number
  linkFrames: number[]
  texBytes: number
  /** Milliseconds spent in dark transition (`enterStation` -> first rendered frame), `0` on station 1 terrace. */
  doorMs: number
  /** Highest multi-draw multiplier (`1..4`) whose median stayed <= 18 ms (`"x3"`), or `null` if not probed. */
  room: number | null
}

export interface CardChannelResult {
  label: string
  medianMs: number
  p95Ms: number
  room: number
}

export interface CardReport {
  v: 1
  aa: boolean
  firstPictureMs: number
  /** Dark-door transition ms for each map entry (stations 2..8 + mid-station warps). */
  doorMs: number[]
  totalMs: number
  dpr: number
  viewport: { w: number; h: number }
  ua: string
  canvases: { alive: number; mb: number }
  totals: {
    frames: number
    linkPrograms: number
    texBytes: number
    over25: number
  }
  stations: CardStationResult[]
  channels: CardChannelResult[]
  lines: string[]
}

export interface FrameSummary {
  frames: number
  medianMs: number
  p95Ms: number
  maxMs: number
  over25: number
}

const SAMPLE_CAP = 2048

const r1 = (n: number) => Math.round(n * 10) / 10
const r2 = (n: number) => Math.round(n * 100) / 100

/** Pure percentile & budget summary over `count` entries of a pre-allocated `Float32Array` (ms). */
export function summarizeFrameTimes(samples: Float32Array, count: number): FrameSummary {
  const n = Math.max(0, Math.min(count, samples.length))
  if (n === 0) return { frames: 0, medianMs: 0, p95Ms: 0, maxMs: 0, over25: 0 }
  const copy = new Float32Array(n)
  let over25 = 0
  let maxMs = 0
  for (let i = 0; i < n; i++) {
    const v = samples[i]!
    copy[i] = v
    if (v > 25) over25++
    if (v > maxMs) maxMs = v
  }
  copy.sort()
  const mid = n >> 1
  const medianMs = n % 2 === 1 ? copy[mid]! : (copy[mid - 1]! + copy[mid]!) * 0.5
  const p95Idx = Math.min(n - 1, Math.floor((n - 1) * 0.95))
  return {
    frames: n,
    medianMs: r1(medianMs),
    p95Ms: r1(copy[p95Idx]!),
    maxMs: r1(maxMs),
    over25,
  }
}

/** Estimate RGBA texture upload bytes for `texImage2D` / `texSubImage2D` across WebGL2 overload shapes. */
export function estimateTexBytes(args: ArrayLike<unknown>, isSub: boolean): number {
  const len = args.length
  if (len === 0) return 0
  let w = 0
  let h = 0
  if (isSub && len >= 9 && typeof args[4] === 'number' && typeof args[5] === 'number') {
    w = args[4] as number
    h = args[5] as number
  } else if (!isSub && len >= 9 && typeof args[3] === 'number' && typeof args[4] === 'number') {
    w = args[3] as number
    h = args[4] as number
  } else {
    const src = args[len - 1] as { width?: number; height?: number; videoWidth?: number; videoHeight?: number } | null
    if (src && typeof src === 'object') {
      w = typeof src.width === 'number' ? src.width : typeof src.videoWidth === 'number' ? src.videoWidth : 0
      h = typeof src.height === 'number' ? src.height : typeof src.videoHeight === 'number' ? src.videoHeight : 0
    }
  }
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 0
  return Math.round(w * h * 4)
}

/** Format a compact plain-text report suitable for `postFeedback`, clipboard COPY, and `card.mjs`. */
export function formatCardReport(report: Omit<CardReport, 'lines'>): string[] {
  const mb = (b: number) => `${r2(b / (1024 * 1024))} MB`
  const kb = (b: number) => `${Math.round(b / 1024)} KB`
  const out: string[] = [
    `NEON SHRINE TEST CARD (${report.aa ? 'AA ON' : 'NO AA'})`,
    `SCREEN ${report.viewport.w}x${report.viewport.h} @${r2(report.dpr)}x  FIRST ${Math.round(report.firstPictureMs)}ms  TOTAL ${(report.totalMs / 1000).toFixed(1)}s`,
    `CANVASES ${report.canvases.alive} (${report.canvases.mb.toFixed(1)} MB)  LINKS ${report.totals.linkPrograms}  TEX ${mb(report.totals.texBytes)}  >25ms ${report.totals.over25}`,
  ]
  if (report.doorMs.length > 0) {
    const sortedDoors = report.doorMs.slice().sort((a, b) => a - b)
    const mid = sortedDoors[sortedDoors.length >> 1]!
    const maxD = sortedDoors[sortedDoors.length - 1]!
    out.push(`DOORS (${report.doorMs.length}): MED ${Math.round(mid)}ms  MAX ${Math.round(maxD)}ms`)
  }
  for (const s of report.stations) {
    const room = s.room !== null ? `  ROOM x${s.room}` : ''
    const door = s.doorMs > 0 ? `  DOOR ${Math.round(s.doorMs)}ms` : ''
    out.push(
      `${s.index}. ${s.label.padEnd(16)} MED ${s.medianMs.toFixed(1)}ms  P95 ${s.p95Ms.toFixed(1)}ms  MAX ${s.maxMs.toFixed(1)}ms  DRW ${Math.round(s.drawsAvg)}  LNK ${s.linkPrograms}  TEX ${kb(s.texBytes)}${door}${room}`,
    )
  }
  if (report.channels.length > 0) {
    out.push('CHANNELS: ' + report.channels.map(c => `${c.label} x${c.room} (${c.medianMs.toFixed(1)}ms)`).join(' | '))
  }
  return out
}

export interface CardMeter {
  readonly aa: boolean
  readonly startMs: number
  firstPictureMs(): number
  markFirstPicture(nowMs: number): void
  beginStation(): void
  recordFrame(dtMs: number): void
  endStation(meta: { index: number; id: string; label: string; doorMs?: number; room?: number | null }): CardStationResult
  snapshotCanvases(): { alive: number; mb: number }
  totals(): { frames: number; linkPrograms: number; texBytes: number; over25: number }
  uninstall(): void
}

/**
 * Install pre-renderer instrumentation for the Test Card.
 * Wraps `getContext` (to honor `aa: false` without modifying `stage.ts`), `WebGL2RenderingContext`
 * (`linkProgram`, `texImage2D`, `texSubImage2D`, draw calls), and `document.createElement` (`WeakRef` canvas MB).
 */
export function installMeter(opts: { aa: boolean; startMs?: number }): CardMeter {
  const startMs = opts.startMs ?? (typeof performance !== 'undefined' ? performance.now() : 0)
  let firstPicMs = 0
  const samples = new Float32Array(SAMPLE_CAP)
  let sampleCount = 0
  let recording = false

  let stationDraws = 0
  let stationLinks = 0
  let stationLinkFrames: number[] = []
  let stationTexBytes = 0

  let totalFrames = 0
  let totalLinks = 0
  let totalTexBytes = 0
  let totalOver25 = 0

  type WeakRefLike<T extends object> = { deref(): T | undefined }
  const WeakRefCtor = (globalThis as unknown as { WeakRef?: new <T extends object>(t: T) => WeakRefLike<T> }).WeakRef
  const canvasRefs: Array<WeakRefLike<HTMLCanvasElement>> = []
  const restores: Array<() => void> = []

  // 1. Track created canvases via WeakRef so none are retained artificially.
  if (typeof document !== 'undefined' && WeakRefCtor) {
    const origCreate = document.createElement.bind(document)
    const wrappedCreate = function (this: Document, tag: string, options?: ElementCreationOptions) {
      const el = origCreate(tag, options)
      if (typeof tag === 'string' && tag.toLowerCase() === 'canvas') {
        canvasRefs.push(new WeakRefCtor(el as HTMLCanvasElement))
      }
      return el
    } as typeof document.createElement
    document.createElement = wrappedCreate
    restores.push(() => { if (document.createElement === wrappedCreate) document.createElement = origCreate })
  }

  // 2. Optionally disable WebGL2 antialiasing cleanly for `AGAIN (NO AA)` runs.
  if (!opts.aa && typeof HTMLCanvasElement !== 'undefined') {
    const proto = HTMLCanvasElement.prototype
    const origGet = proto.getContext
    const wrappedGet = function (this: HTMLCanvasElement, kind: string, attrs?: Record<string, unknown>) {
      if (kind === 'webgl2' || kind === 'webgl') {
        return origGet.call(this, kind as 'webgl2', { ...(attrs ?? {}), antialias: false } as WebGLContextAttributes)
      }
      return origGet.call(this, kind as '2d', attrs)
    } as typeof proto.getContext
    proto.getContext = wrappedGet
    restores.push(() => { if (proto.getContext === wrappedGet) proto.getContext = origGet })
  }

  // 3. Wrap WebGL2 prototype for linkProgram, texture upload bytes, and draw-call counts.
  const glProto = typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext.prototype : null
  if (glProto) {
    const origLink = glProto.linkProgram
    const wrappedLink = function (this: WebGL2RenderingContext, p: WebGLProgram) {
      totalLinks++
      if (recording) {
        stationLinks++
        if (stationLinkFrames.length < 32) stationLinkFrames.push(sampleCount)
      }
      return origLink.call(this, p)
    }
    glProto.linkProgram = wrappedLink
    restores.push(() => { if (glProto.linkProgram === wrappedLink) glProto.linkProgram = origLink })

    const origImg = glProto.texImage2D
    const wrappedImg = function (this: WebGL2RenderingContext) {
      const b = estimateTexBytes(arguments, false)
      totalTexBytes += b
      if (recording) stationTexBytes += b
      return (origImg as (...a: unknown[]) => unknown).apply(this, arguments as unknown as unknown[])
    } as typeof glProto.texImage2D
    glProto.texImage2D = wrappedImg
    restores.push(() => { if (glProto.texImage2D === wrappedImg) glProto.texImage2D = origImg })

    const origSub = glProto.texSubImage2D
    const wrappedSub = function (this: WebGL2RenderingContext) {
      const b = estimateTexBytes(arguments, true)
      totalTexBytes += b
      if (recording) stationTexBytes += b
      return (origSub as (...a: unknown[]) => unknown).apply(this, arguments as unknown as unknown[])
    } as typeof glProto.texSubImage2D
    glProto.texSubImage2D = wrappedSub
    restores.push(() => { if (glProto.texSubImage2D === wrappedSub) glProto.texSubImage2D = origSub })

    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const) {
      const orig = glProto[fn]
      if (typeof orig !== 'function') continue
      const wrapped = function (this: WebGL2RenderingContext) {
        if (recording) stationDraws++
        return (orig as (...a: unknown[]) => unknown).apply(this, arguments as unknown as unknown[])
      }
      ;(glProto as unknown as Record<string, unknown>)[fn] = wrapped
      restores.push(() => {
        if ((glProto as unknown as Record<string, unknown>)[fn] === wrapped) {
          ;(glProto as unknown as Record<string, unknown>)[fn] = orig
        }
      })
    }
  }

  function snapshotCanvases(): { alive: number; mb: number } {
    const seen = new Set<HTMLCanvasElement>()
    let bytes = 0
    for (let i = canvasRefs.length - 1; i >= 0; i--) {
      const c = canvasRefs[i]!.deref()
      if (!c) { canvasRefs.splice(i, 1); continue }
      if (c.width > 0 && c.height > 0 && !seen.has(c)) {
        seen.add(c)
        bytes += c.width * c.height * 4
      }
    }
    if (typeof document !== 'undefined') {
      for (const el of document.querySelectorAll('canvas')) {
        if (el.width > 0 && el.height > 0 && !seen.has(el)) {
          seen.add(el)
          bytes += el.width * el.height * 4
        }
      }
    }
    return { alive: seen.size, mb: r2(bytes / 1e6) }
  }

  return {
    aa: opts.aa,
    startMs,
    firstPictureMs: () => firstPicMs,
    markFirstPicture(nowMs: number) {
      if (firstPicMs <= 0) firstPicMs = Math.max(0, Math.round(nowMs - startMs))
    },
    beginStation() {
      sampleCount = 0
      stationDraws = 0
      stationLinks = 0
      stationLinkFrames = []
      stationTexBytes = 0
      recording = true
    },
    recordFrame(dtMs: number) {
      if (!recording || !Number.isFinite(dtMs) || dtMs <= 0) return
      totalFrames++
      if (dtMs > 25) totalOver25++
      if (sampleCount < SAMPLE_CAP) samples[sampleCount++] = dtMs
    },
    endStation(meta) {
      recording = false
      const s = summarizeFrameTimes(samples, sampleCount)
      return {
        index: meta.index,
        id: meta.id,
        label: meta.label,
        frames: s.frames,
        medianMs: s.medianMs,
        p95Ms: s.p95Ms,
        maxMs: s.maxMs,
        over25: s.over25,
        drawsAvg: s.frames > 0 ? r1(stationDraws / s.frames) : 0,
        linkPrograms: stationLinks,
        linkFrames: stationLinkFrames.slice(),
        texBytes: stationTexBytes,
        doorMs: Math.max(0, Math.round(meta.doorMs ?? 0)),
        room: meta.room ?? null,
      }
    },
    snapshotCanvases,
    totals() {
      return {
        frames: totalFrames,
        linkPrograms: totalLinks,
        texBytes: totalTexBytes,
        over25: totalOver25,
      }
    },
    uninstall() {
      recording = false
      while (restores.length) restores.pop()!()
    },
  }
}
