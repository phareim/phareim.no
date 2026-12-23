import { isInstalledApp } from '~/composables/useFrame'

/**
 * The safe area iOS forgets. A home-screen app that comes back (or starts again) can read every
 * `env(safe-area-inset-*)` as 0 while its page still lies under the status bar: the HUD goes in under the clock and
 * the page stops a status bar short of the foot. This keeps the last insets the phone gave, per way up, and hands
 * them to app.vue's `--app-safe-*` while the phone says none. It also names the screen's height, which
 * `--app-height` never passes. Only in the iOS home-screen app; everywhere else it does nothing.
 */
type Insets = [top: number, right: number, bottom: number, left: number]
const SIDES = ['top', 'right', 'bottom', 'left'] as const
const KEY = 'app.insets'
/** The insets are kept once they have stood this long: a phone being turned reads the old ones for a moment. */
const SETTLE = 1000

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
    // (iOS gives the screen's two sides the same way round however the phone is held.)
    const tall = innerHeight >= innerWidth
    const [short, long] = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)]
    const way = `${short}x${long}${tall ? '' : ' side'}`
    const none = now.every(v => v === 0)
    const use = none ? kept[way] : undefined
    SIDES.forEach((s, i) => root.style.setProperty(`--app-kept-${s}`, `${use?.[i] ?? 0}px`))
    root.style.setProperty('--app-screen', `${Math.max(innerHeight, tall ? long : short)}px`)
    clearTimeout(timer)
    if (!none) timer = setTimeout(() => {
      kept[way] = now
      try { localStorage.setItem(KEY, JSON.stringify(kept)) } catch { /* private mode */ }
    }, SETTLE)
  }

  read()
  new ResizeObserver(read).observe(probe, { box: 'border-box' })
  addEventListener('resize', read)
  addEventListener('pageshow', read)
  document.addEventListener('visibilitychange', read)
})
