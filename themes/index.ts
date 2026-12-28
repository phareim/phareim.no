import { defineAsyncComponent, type Component } from 'vue'

// Only base/portal CSS loads statically on `/`: every other theme brings its
// own `theme.css` alongside its async landing chunk so visitors to `/` pay
// for the portal alone (2026-12-28).
import './base/fonts.css'
import './base/pixel/pixel.css'
import './base/pixel/pixel16.css'
import './portal/theme.css'

// The portal landing is static so `/` mounts with zero flash; every other
// theme (live cabinets and parked `?theme=` pages alike) loads its landing
// and stylesheet in parallel on demand via `asyncTheme`.
import PortalLanding from './portal/Landing.vue'

/** sessionStorage key tracking the buildId we already reloaded away from, so a stale tab never reload-loops. */
export const THEME_STALE_KEY = 'theme.stale'

export interface ThemeChunkEnv {
  isClient: boolean
  onLine: boolean
  dev: boolean
  buildId: string
  checkStale: () => Promise<boolean>
  getReloaded: () => string | null
  setReloaded: (id: string) => void
  reload: () => void
}

function defaultThemeChunkEnv(): ThemeChunkEnv {
  const isClient = typeof window !== 'undefined'
  const app = isClient
    ? (window as unknown as { __NUXT__?: { config?: { app?: { baseURL?: string; buildAssetsDir?: string; buildId?: string } } } }).__NUXT__?.config?.app
    : undefined
  const buildId = app?.buildId ?? ''
  const base = (app?.baseURL ?? '/').replace(/\/$/, '')
  const assets = app?.buildAssetsDir ?? '/_nuxt/'
  return {
    isClient,
    onLine: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    dev: !!(import.meta as { dev?: boolean }).dev,
    buildId,
    async checkStale() {
      if (!buildId) return false
      try {
        const res = await fetch(`${base}${assets}builds/latest.json?${Date.now()}`, {
          cache: 'no-store',
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined,
        })
        if (!res.ok) return false
        const meta = await res.json() as { id?: string }
        return !!meta?.id && meta.id !== buildId
      } catch {
        return false
      }
    },
    getReloaded: () => { try { return sessionStorage.getItem(THEME_STALE_KEY) } catch { return null } },
    setReloaded: (id: string) => { try { sessionStorage.setItem(THEME_STALE_KEY, id) } catch { /* private */ } },
    reload: () => { window.location.reload() },
  }
}

/**
 * Loads a theme's async landing and stylesheet in parallel. If a client chunk
 * fails to fetch while online, checks `builds/latest.json` for a newer deploy
 * and performs a one-shot `sessionStorage`-guarded reload (or a single retry on
 * transient failure when the build is still current).
 */
export async function loadThemeChunk(
  load: () => Promise<{ default: Component }>,
  css?: () => Promise<unknown>,
  env?: ThemeChunkEnv,
): Promise<{ default: Component }> {
  const fetchBoth = async () => {
    const [mod] = await Promise.all([load(), css?.()])
    return mod
  }
  try {
    return await fetchBoth()
  } catch (e) {
    const ctx = env ?? defaultThemeChunkEnv()
    if (!ctx.isClient || !ctx.onLine) throw e
    if (!ctx.dev && ctx.buildId && await ctx.checkStale()) {
      if (ctx.getReloaded() !== ctx.buildId) {
        ctx.setReloaded(ctx.buildId)
        ctx.reload()
        return new Promise<never>(() => {})
      }
      throw e
    }
    if (!/MIME|\b404\b/i.test(String((e as { message?: unknown } | null)?.message ?? e))) {
      return await fetchBoth()
    }
    throw e
  }
}

interface AsyncThemeHandle {
  landing: Component
  load: () => Promise<unknown>
}

function asyncTheme(load: () => Promise<{ default: Component }>, css?: () => Promise<unknown>): AsyncThemeHandle {
  return {
    load: () => Promise.all([load(), css?.()]),
    landing: defineAsyncComponent(() => loadThemeChunk(load, css)),
  }
}

const Voyagers2Landing = asyncTheme(() => import('./voyagers2/Landing.vue'), () => import('./voyagers2/theme.css'))
const BreakoutLanding = asyncTheme(() => import('./breakout/Landing.vue'), () => import('./breakout/theme.css'))
const RtypeLanding = asyncTheme(() => import('./rtype/Landing.vue'), () => import('./rtype/theme.css'))
const InvadersLanding = asyncTheme(() => import('./invaders/Landing.vue'), () => import('./invaders/theme.css'))
const InvasiveLanding = asyncTheme(() => import('./invasive/Landing.vue'), () => import('./invasive/theme.css'))
const StarfoxLanding = asyncTheme(() => import('./starfox/Landing.vue'), () => import('./starfox/theme.css'))
const OutrunLanding = asyncTheme(() => import('./outrun/Landing.vue'), () => import('./outrun/theme.css'))
const TetrisLanding = asyncTheme(() => import('./tetris/Landing.vue'), () => import('./tetris/theme.css'))
const AnotherworldLanding = asyncTheme(() => import('./anotherworld/Landing.vue'), () => import('./anotherworld/theme.css'))
const LeaderboardLanding = asyncTheme(() => import('./leaderboard/Landing.vue'), () => import('./leaderboard/theme.css'))
const HangarLanding = asyncTheme(() => import('./hangar/Landing.vue'), () => import('./hangar/theme.css'))
const BatteryLanding = asyncTheme(() => import('./battery/Landing.vue'), () => import('./battery/theme.css'))
const MiniworldLanding = asyncTheme(() => import('./miniworld/Landing.vue'), () => import('./miniworld/theme.css'))
const FigurLanding = asyncTheme(() => import('./figur/Landing.vue'), () => import('./figur/theme.css'))

const ScandiLanding = asyncTheme(() => import('./scandi/Landing.vue'), () => import('./scandi/theme.css'))
const GalagaLanding = asyncTheme(() => import('./galaga/Landing.vue'), () => import('./galaga/theme.css'))
const SpaceLanding = asyncTheme(() => import('./space/Landing.vue'), () => import('./space/theme.css'))
const SpaceStarfield = asyncTheme(() => import('./space/Starfield.vue'), () => import('./space/theme.css'))
const DeskLanding = asyncTheme(() => import('./desk/Landing.vue'), () => import('./desk/theme.css'))
const ShoreLanding = asyncTheme(() => import('./shore/Landing.vue'), () => import('./shore/theme.css'))
const StageLanding = asyncTheme(() => import('./stage/Landing.vue'), () => import('./stage/theme.css'))

export interface ThemeDefinition {
  /** Short id. Doubles as the CSS root class (`${id}-page`) and the `?theme=` value. */
  id: string
  /** Human name, shown in the page title. */
  name: string
  /** `<meta name="theme-color">` for light and dark system schemes. */
  themeColor: string
  themeColorDark?: string
  /** Full landing page. Owns everything inside the viewport. */
  landing: Component
  /** Optional: warms the theme's async landing and stylesheet chunks ahead of navigation. */
  load?: () => Promise<unknown>
  /** Optional: rendered behind every route (starfield, texture, …). */
  backdrop?: Component
  /**
   * Parked: no way in from the portal, but still reachable with
   * `?theme=<id>` so it can be worked on.
   */
  disabled?: boolean
  /**
   * The front door, shown on `/`, with no home chip. Exactly one theme
   * has it.
   */
  home?: true
  /**
   * The theme is a radio of its own: the site radio widget (the six game
   * stations, top-right) is not shown, and the theme holds that radio silent.
   */
  ownRadio?: true
}

export const allThemes: ThemeDefinition[] = [
  {
    // The Portal (2026-09-24): the neon town on `/` that leads to everything
    // else, and Neon Shrine's coast and shrine beyond it (one world since
    // 2026-09-24). Replaced Player One and the random first-visit theme.
    id: 'portal',
    home: true,
    name: 'Portal',
    themeColor: '#0b0616',
    themeColorDark: '#0b0616',
    landing: PortalLanding,
  },
  {
    id: 'anotherworld',
    name: 'Another Shore',
    themeColor: '#2a1446',
    themeColorDark: '#2a1446',
    ...AnotherworldLanding,
  },
  {
    id: 'shore',
    // Parked 2026-09-07 (the "WALK — ENTER" take); still reachable with ?theme=shore.
    disabled: true,
    name: 'Another Shore II',
    themeColor: '#1f414f',
    ...ShoreLanding,
  },
  {
    id: 'scandi',
    disabled: true,
    name: 'Scandinavian Glass',
    themeColor: '#f5f5f3',
    themeColorDark: '#1a1c1e',
    ...ScandiLanding,
  },
  {
    // Night of the Dead Battery (2026-09-26): a DOTT-style point-and-click
    // adventure. `ownRadio`: it plays its own score and holds the radio silent.
    id: 'battery',
    name: 'Night of the Dead Battery',
    ownRadio: true,
    themeColor: '#07040d',
    themeColorDark: '#07040d',
    ...BatteryLanding,
  },
  {
    // Mini World (2026-09-26): Ulrikke's game, a sunny blocky 3D town (three.js,
    // loaded in its own chunk by the landing). `ownRadio`: it plays its own music.
    id: 'miniworld',
    name: 'Mini World',
    ownRadio: true,
    themeColor: '#6ecbff',
    themeColorDark: '#6ecbff',
    ...MiniworldLanding,
  },
  {
    // Lag Din Figur (2026-09-26): Ulrikke's figure maker, one figure in four
    // games' looks (Game.vue is its own chunk). `ownRadio`: a quiet studio
    // with its own small sounds; the synthwave radio stays off here.
    id: 'figur',
    name: 'Lag Din Figur',
    ownRadio: true,
    themeColor: '#f6d8ff',
    themeColorDark: '#f6d8ff',
    ...FigurLanding,
  },
  {
    id: 'galaga',
    // Parked 2026-10-16: Space Voyagers II took its cabinet; still reachable with ?theme=galaga.
    disabled: true,
    name: 'Rex & Nova: Space Voyagers I',
    themeColor: '#141a33',
    ...GalagaLanding,
  },
  {
    id: 'voyagers2',
    name: 'Rex & Nova: Space Voyagers II',
    themeColor: '#141a33',
    ...Voyagers2Landing,
  },
  {
    id: 'breakout',
    name: 'Space Paddle — The Odyssey',
    themeColor: '#0b0616',
    ...BreakoutLanding,
  },
  {
    id: 'rtype',
    name: 'G-Type',
    themeColor: '#0b0616',
    ...RtypeLanding,
  },
  {
    id: 'invaders',
    name: 'Space Invaders',
    themeColor: '#0b0616',
    ...InvadersLanding,
  },
  {
    // Invasive (2026-11-11): Invaders Mk II. No rows: the sky is one organism
    // with a heart, and what is cut loose from the heart dies.
    id: 'invasive',
    name: 'Invasive',
    themeColor: '#0b0616',
    ...InvasiveLanding,
  },
  {
    id: 'starfox',
    name: 'Star Fox',
    themeColor: '#0b0616',
    ...StarfoxLanding,
  },
  {
    id: 'outrun',
    name: "Nova & Rex' Drive to the Mountains",
    themeColor: '#0a0c1e',
    ...OutrunLanding,
  },
  {
    id: 'russian',
    name: 'Russian Block Game',
    themeColor: '#0b0616',
    themeColorDark: '#0b0616',
    ...TetrisLanding,
  },
  {
    // Hall of Fame (2026-09-08): the world ranking of the six score games.
    id: 'leaderboard',
    name: 'Hall of Fame',
    themeColor: '#0b0616',
    themeColorDark: '#0b0616',
    ...LeaderboardLanding,
  },
  {
    // Hangar (2026-09-09): the pilot profile — avatar, high scores and
    // the 3D ship the player flies in every ship game. Last of all, after
    // the board it reads from.
    id: 'hangar',
    name: 'Hangar',
    themeColor: '#0b0616',
    themeColorDark: '#0b0616',
    ...HangarLanding,
  },
  {
    id: 'space',
    disabled: true,
    name: 'Space',
    themeColor: '#0a0a0f',
    ...SpaceLanding,
    backdrop: SpaceStarfield.landing,
  },
  {
    id: 'desk',
    disabled: true,
    name: 'Tufte Desk',
    themeColor: '#7a7062',
    themeColorDark: '#2a2622',
    ...DeskLanding,
  },
  {
    // The view stage (2026-11-11): Neon Shrine's world with nothing around it, shown in a frame by the
    // studio (studio.phareim.no) and driven from there: a view, a place, the HUD. No way in from the
    // portal, nothing is kept. `ownRadio`: silent.
    id: 'stage',
    disabled: true,
    ownRadio: true,
    name: 'View stage',
    themeColor: '#0b0616',
    themeColorDark: '#0b0616',
    ...StageLanding,
  },
]

/** The live games: not parked, not the portal. The portal's hidden link list names them. */
export const liveThemes: ThemeDefinition[] = allThemes.filter(t => !t.disabled && !t.home)

/** The theme on `/`. */
export const homeTheme: ThemeDefinition = allThemes.find(t => t.home)!

/** Any theme, disabled and home included — for the `?theme=` deep link. */
export function isAnyThemeId(id: unknown): id is string {
  return typeof id === 'string' && allThemes.some(t => t.id === id)
}

/**
 * Ids a theme used to have. Old links keep working.
 * `hacker` was the Cyberpunk shmup, renamed to Galaga 2026-09-08 (the id `galaga` is now
 * Rex & Nova: Space Voyagers I, 2026-10-13);
 * `playerone` was the profile theme, retired for the portal 2026-09-24;
 * `zelda` was Neon Shrine, merged into the portal's world 2026-09-24;
 * `tetris` became Russian Block Game (`russian`) 2026-10-06.
 */
const LEGACY_THEME_IDS: Record<string, string> = { hacker: 'galaga', playerone: 'portal', zelda: 'portal', tetris: 'russian' }

/** Maps a legacy id onto its current one; anything else is returned as-is. */
export function resolveThemeId(id: unknown): unknown {
  return typeof id === 'string' && id in LEGACY_THEME_IDS ? LEGACY_THEME_IDS[id] : id
}
