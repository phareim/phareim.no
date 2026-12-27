/**
 * Neon Shrine's single unified view engine: 3D Paper Theatre (`paper`).
 * Pure: the lazy loader below is the only reference to `render/paper/view` so
 * `three` never enters `/` statically.
 *
 * (The `classic` and `iso` views were archived on `origin/parked/classic-and-iso-views`;
 * the polygon engine on `parked/polygon-engine`. Inside Paper Theatre, `GameState.view`
 * flips Analog Cassette Polarity between SIDE A (`'flat'`, Paper `□`) and SIDE B
 * (`'iso'`, Neon-CRT `◇`).)
 */
import { ENGINES, isEngineId, paramDiff, type EngineId, type ParamValues } from './viewParams'

/** A view's id: built-in `paper`, or a Paper Theatre preset published by the studio. */
export type ViewId = string

export interface ViewDef {
  id: ViewId
  /** Shown in the pixel font. */
  name: string
  /** Optional subtitle under the name. */
  tag: string
  engine: EngineId
  /** What differs from the engine's own values. */
  params?: ParamValues
}

/** A built-in view and the lazy module loader that draws it. */
export interface ViewInfo extends ViewDef {
  load?: () => Promise<{ default: unknown }>
}

/** Lazy module loader per engine; `three` stays code-split off `/` and out of the SSR bundle. */
export const ENGINE_LOADERS: Record<EngineId, (() => Promise<{ default: unknown }>) | undefined> = {
  paper: () => (import.meta.server ? Promise.reject(new Error('client-only')) : import('./render/paper/view')),
}

export const VIEWS: readonly ViewInfo[] = [
  { id: 'paper', name: 'PAPER', tag: '', engine: 'paper', load: ENGINE_LOADERS.paper },
]

export const VIEW_KEY = 'zelda.view'
export const MAX_VIEWS = 8

const ID = /^[a-z][a-z0-9-]{0,23}$/
const NAME = /^[A-Z0-9][A-Z0-9 ]{0,13}$/
const TAG = /^[A-Z0-9][A-Z0-9 -]{0,13}$/

/** What the studio published: values for `paper`, or additional Paper Theatre presets. */
export interface LiveView {
  engine?: EngineId
  name?: string
  tag?: string
  params?: ParamValues
  order?: number
  hidden?: boolean
}
export type LiveViews = Record<string, LiveView>

/** The studio's `views`, with retired engines and invalid entries dropped. Never throws. */
export function parseViews(raw: unknown): LiveViews {
  const out: LiveViews = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!ID.test(id) || !v || typeof v !== 'object' || Array.isArray(v)) continue
    const r = v as Record<string, unknown>
    const builtin = VIEWS.find(b => b.id === id)
    const engine = builtin ? builtin.engine : isEngineId(r.engine) ? r.engine : null
    if (!engine) continue
    const name = typeof r.name === 'string' && NAME.test(r.name.trim()) ? r.name.trim() : undefined
    if (!builtin && !name) continue
    const view: LiveView = { params: paramDiff(engine, r.params) }
    if (!builtin) view.engine = engine
    if (name) view.name = name
    if (typeof r.tag === 'string' && TAG.test(r.tag.trim())) view.tag = r.tag.trim()
    if (typeof r.order === 'number' && Number.isFinite(r.order)) view.order = r.order
    if (r.hidden === true && id !== 'paper') view.hidden = true
    out[id] = view
  }
  return out
}

/** The active view list: built-in `paper` with studio overrides, plus any studio Paper presets. */
export function mergeViews(live: LiveViews | null | undefined): ViewDef[] {
  const rows: Array<{ def: ViewDef; order: number; i: number }> = []
  VIEWS.forEach((b, i) => {
    const l = live?.[b.id]
    if (l?.hidden) return
    rows.push({ def: { id: b.id, name: l?.name ?? b.name, tag: l?.tag ?? b.tag, engine: b.engine, params: { ...b.params, ...l?.params } }, order: l?.order ?? i * 10, i })
  })
  let i = VIEWS.length
  for (const [id, l] of Object.entries(live ?? {})) {
    if (VIEWS.some(b => b.id === id) || !l.engine || !l.name || l.hidden) continue
    rows.push({ def: { id, name: l.name, tag: l.tag ?? ENGINES[l.engine].title.toUpperCase(), engine: l.engine, params: l.params ?? {} }, order: l.order ?? 100 + i, i: i++ })
  }
  rows.sort((a, b) => a.order - b.order || a.i - b.i)
  return rows.slice(0, MAX_VIEWS).map(r => r.def)
}

let round: ViewDef[] = mergeViews(null)

/** The views in the round right now. */
export function viewList(): readonly ViewDef[] { return round }

/** Take the studio's views into the round (null: built-in `paper` as it is). */
export function setLiveViews(live: LiveViews | null): readonly ViewDef[] {
  round = mergeViews(live)
  return round
}

export function viewDef(id: unknown): ViewDef | undefined {
  return typeof id === 'string' ? round.find(v => v.id === id) : undefined
}

export function isViewId(v: unknown): v is ViewId {
  return !!viewDef(v)
}

/** The view after `id`, round and round. */
export function nextView(id: ViewId): ViewId {
  const i = round.findIndex(v => v.id === id)
  return round[(i + 1) % round.length]!.id
}

export function viewName(id: ViewId): string {
  return viewDef(id)?.name ?? id.toUpperCase()
}

/** The unified look of Neon Shrine: 3D Paper Theatre. */
export const DEFAULT_VIEW: ViewId = 'paper'

/**
 * The view to start in: `?view=<id>` if valid, else stored choice if valid,
 * else `DEFAULT_VIEW` (`paper`). Retired ids (`classic`, `iso`, `poly`) fall back cleanly to `paper`.
 */
export function startView(query: unknown, stored: unknown): ViewId {
  if (isViewId(query)) return query
  if (isViewId(stored)) return stored
  return DEFAULT_VIEW
}
