import { isInstalledApp } from '~/composables/useFrame'

/**
 * The safe area iOS forgets. A home-screen app that comes back (or starts again) can read every
 * `env(safe-area-inset-*)` as 0 while its page still lies under the status bar: the HUD goes in under the clock and
 * the page stops a status bar short of the foot. This keeps the last insets the phone gave, per way up, and hands
 * them to app.vue's `--app-safe-*` while the phone says none; before it has given any, what the page itself shows
 * stands in (`guess`). It also names the screen's height, which `--app-height` never passes. Only in the iOS
 * home-screen app, and only while it fills the screen (an iPad's small window has no insets and needs none).
 */
type Insets = [top: number, right: number, bottom: number, left: number]
const SIDES = ['top', 'right', 'bottom', 'left'] as const
const KEY = 'app.insets'
/** The insets are kept once they have stood this long: a phone being turned reads the old ones for a moment. */
const SETTLE = 1000
/** No status bar is higher than this: a window that is shorter than the screen by more does not fill it. */
const BAR_MAX = 80

export default defineNuxtPlugin(() => {
  if (!CSS.supports('-webkit-touch-callout', 'none') || !isInstalledApp()) return
  const root = document.documentElement
  // As large as the insets themselves, so its size changes when they do, whatever the window does.
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;box-sizing:content-box;visibility:hidden;pointer-events:none;'
    + `padding:${SIDES.map(s => `env(safe-area-inset-${s},0px)`).join(' ')}`
  document.body.append(probe)

  let kept: Record<string, Insets> = {}
  try { kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {} } catch { /* none kept */ }
  let timer: ReturnType<typeof setTimeout> | undefined

  function read() {
    const cs = getComputedStyle(probe)
    const now = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(v => parseFloat(v) || 0) as Insets
    // (iOS gives the screen's two sides the same way round however the phone is held. A window higher than the short
    // side is on a screen held upright; one that is not may still be half of an iPad held sideways.)
    const [short, long] = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)]
    const upright = innerHeight > short
    const high = upright ? long : short
    const bar = high - innerHeight
    const fills = Math.abs(innerWidth - (upright ? short : long)) <= 1 && bar <= BAR_MAX
    const way = (up: boolean) => `${short}x${long}${up ? '' : ' side'}`
    const had = kept[way(upright)]
    const none = now.every(v => v === 0)
    // The top alone can go too: the page is then as much shorter than the screen as the top that was.
    const topless = upright && now[0] === 0 && !!had?.[0] && Math.abs(had[0] - bar) <= 14
    const lost = fills && (none || topless)
    const use = lost ? had ?? guess() : undefined
    SIDES.forEach((s, i) => root.style.setProperty(`--app-kept-${s}`, `${use?.[i] ?? 0}px`))
    root.style.setProperty('--app-screen', `${Math.max(innerHeight, high)}px`)
    clearTimeout(timer)
    if (fills && !none && !lost) timer = setTimeout(() => {
      kept[way(upright)] = now
      try { localStorage.setItem(KEY, JSON.stringify(kept)) } catch { /* private mode */ }
    }, SETTLE)

    /** A phone without a home button (more than twice as long as wide) always has insets: none at all is a lost reading, also the first time. */
    function guess(): Insets | undefined {
      if (long / short < 2) return
      if (upright) return bar >= 40 ? [bar, 0, 34, 0] : undefined
      const notch = kept[way(true)]?.[0] || 59
      return [0, notch, 21, notch]
    }
  }

  read()
  new ResizeObserver(read).observe(probe, { box: 'border-box' })
  addEventListener('resize', read)
  addEventListener('pageshow', read)
  document.addEventListener('visibilitychange', read)
})
