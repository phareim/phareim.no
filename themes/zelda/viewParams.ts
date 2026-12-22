/**
 * What can be turned on Neon Shrine's unified 3D Paper Theatre view (`paper`).
 * Pure data: no canvas, no DOM. The renderer reads the values, the studio
 * (studio.phareim.no) shows them as sliders and swatches, and
 * `scripts/export-sprites.mjs` writes them into the base the studio reads, so
 * the two never disagree about a bound.
 *
 * (The `classic` and `iso` selectable views were retired and archived on
 * `origin/parked/classic-and-iso-views`; `paper` is the single engine.)
 */
export type EngineId = 'paper'

/** `group`: the heading the studio files a value under, where an engine has many. */
export type ParamSpec =
  | { t: 'number'; label: string; value: number; min: number; max: number; step?: number; note?: string; group?: string }
  | { t: 'color'; label: string; value: string; note?: string; group?: string }
  | { t: 'choice'; label: string; value: string; options: readonly string[]; note?: string; group?: string }
  | { t: 'toggle'; label: string; value: boolean; note?: string; group?: string }

export type ParamValue = number | string | boolean
export type ParamValues = Record<string, ParamValue>

export interface EngineInfo {
  /** Shown in the studio. */
  title: string
  blurb: string
  params: Record<string, ParamSpec>
}

const num = (label: string, value: number, min: number, max: number, step = 0.05, note?: string): ParamSpec => ({ t: 'number', label, value, min, max, step, ...(note ? { note } : {}) })
const color = (label: string, value: string, note?: string): ParamSpec => ({ t: 'color', label, value, ...(note ? { note } : {}) })
const choice = (label: string, value: string, options: readonly string[], note?: string): ParamSpec => ({ t: 'choice', label, value, options, ...(note ? { note } : {}) })

/** File some values under a heading. */
const group = (title: string, specs: Record<string, ParamSpec>): Record<string, ParamSpec> =>
  Object.fromEntries(Object.entries(specs).map(([name, spec]) => [name, { ...spec, group: title }]))

/** The finish the engine applies to the picture on its way to the glass. */
const FINISH = (scan: number, bloom: number, vignette: number): Record<string, ParamSpec> => ({
  scanlines: num('Scanlines', scan, 0, 2, 0.05, 'The dark line across every pixel row.'),
  bloom: num('Neon bloom', bloom, 0, 2, 0.05, 'How far lights spill over the picture.'),
  vignette: num('Vignette', vignette, 0, 2, 0.05, 'Darkness in the corners.'),
})

/**
 * Day and night (`render/daylight.ts`): once the Sun Prism is home, a
 * 12-minute day runs from the dusk these values draw, through night, dawn and
 * noon. `daytime` holds the light at one hour, to try a look.
 */
const DAY_PARAMS = (sky: boolean): Record<string, ParamSpec> => ({
  daytime: choice('Time of day', 'cycle', ['cycle', 'dusk', 'night', 'dawn', 'noon'], 'Cycle: the stuck dusk until the Sun Prism is home, then a 12-minute day (mostly dusk and dawn, two minutes of night, two of noon). The others hold the light outdoors at that hour, whatever the game has got to.'),
  nightLight: color('Night light', '#3a3878', 'The light outdoors at midnight; dusk is the view’s own.'),
  dawnLight: color('Dawn light', '#f0a4b0', 'The light outdoors as the sun comes up.'),
  noonLight: color('Noon light', '#f4efe8', 'The light outdoors at noon.'),
  noonBright: num('Noon brightness', 0.55, 0, 1.5, 0.05, 'How much brighter than the art itself the world is at noon: the art is painted for the dusk, and full light alone only shows it as painted.'),
  ...(sky ? {
    nightSky: color('Night sky, top', '#070722'),
    nightHorizon: color('Night sky, horizon', '#2c2466'),
    dawnSky: color('Dawn sky, top', '#2a2c78'),
    dawnHorizon: color('Dawn sky, horizon', '#ffa26b'),
    noonSky: color('Noon sky, top', '#2a7fd4'),
    noonHorizon: color('Noon sky, horizon', '#a8e4ff'),
  } : {}),
})

export const ENGINES: Record<EngineId, EngineInfo> = {
  paper: {
    title: 'Paper',
    blurb: 'A miniature 3D paper theatre ("Papirklipp"): the classic 8-bit artwork cut out onto layered cardstock with cream scissor borders, folded roofs, warm stage light, analog cassette polarity and Neon-CRT glow.',
    params: {
      ...group('The glass', {
        ...FINISH(0, 0.4, 0.35),
      }),
      ...group('The stage', {
        tilt: num('Camera tilt', 50, 30, 72, 1, 'How steeply the paper theatre is viewed from the south, in degrees.'),
        fibre: num('Paper fibre', 0.75, 0, 1, 0.05, 'Visible craft-paper grain across the ground and standees.'),
        wobble: num('Paper wobble', 1, 0, 2, 0.05, 'Subtle handcrafted tilt and sway of cut-paper trees, signs and standees.'),
        shadow: num('Shadow strength', 0.85, 0, 1, 0.05, 'How dark the soft directional shadows cast across the paper stage are.'),
        poses: num('Standee poses', 12, 4, 24, 1, 'Discrete paper-puppet animation steps per second.'),
      }),
      ...group('Day and night', DAY_PARAMS(true)),
    },
  },
}

export function isEngineId(v: unknown): v is EngineId {
  return v === 'paper'
}

const HEX = /^#[0-9a-f]{6}$/i

/** One value made safe for its spec: clamped, of the right type, or the spec's own. */
export function cleanParam(spec: ParamSpec, v: unknown): ParamValue {
  switch (spec.t) {
    case 'number': return typeof v === 'number' && Number.isFinite(v) ? Math.max(spec.min, Math.min(spec.max, v)) : spec.value
    case 'color': return typeof v === 'string' && (HEX.test(v) || (v === '' && spec.value === '')) ? v.toLowerCase() : spec.value
    case 'choice': return typeof v === 'string' && spec.options.includes(v) ? v : spec.value
    case 'toggle': return typeof v === 'boolean' ? v : spec.value
  }
}

/** An engine's values: its own, with `over` laid on top. Unknown names and bad values fall away. */
export function resolveParams(engine: EngineId, over?: unknown): ParamValues {
  const out: ParamValues = {}
  const o = over && typeof over === 'object' ? over as Record<string, unknown> : {}
  for (const [name, spec] of Object.entries(ENGINES[engine].params)) out[name] = name in o ? cleanParam(spec, o[name]) : spec.value
  return out
}

/** Only what differs from the engine's own values (what a view keeps, and what the studio publishes). */
export function paramDiff(engine: EngineId, values: unknown): ParamValues {
  const full = resolveParams(engine, values)
  const out: ParamValues = {}
  for (const [name, spec] of Object.entries(ENGINES[engine].params)) if (full[name] !== spec.value) out[name] = full[name]!
  return out
}
