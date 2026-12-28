/**
 * The shell's side of the Esc-menu's Monster Book (`BOOK`) page (`render/bookPage.ts`): tracks the active filter
 * (`all` | `foes` | `bosses`), page, selected card cursor, keyboard navigation and clickable/touchable button
 * targets (`BookPageButtons.vue`). `Zelda.vue` creates one.
 */
import { shallowRef } from 'vue'
import { codesOf, stepOf } from './bindings'
import { filteredBestiary, lastBookStampLayout, type BookFilter, type BookView } from './render/bookPage'
import type { BookTargets } from './render/renderer'

const FILTERS: readonly BookFilter[] = ['all', 'foes', 'bosses']
let activeToggle: (() => boolean) | null = null

/** Flip the open Monster Book between Side A and Side B editions (called by `BookPageButtons.vue`). */
export function toggleBookEdition(): boolean {
  return activeToggle ? activeToggle() : false
}

export interface BookShellHooks {
  repaint(): void
  moved(): void
  turned(): void
}

export function createBookShell(o: BookShellHooks) {
  let filter: BookFilter = 'all'
  let cursor = 0
  let page = 0
  let pages = 1
  let cols = 4
  let perPage = 12
  let sideOverride: boolean | null = null
  const at = shallowRef<BookTargets | null>(null)

  const count = () => filteredBestiary(filter).length

  function toggleSide(): boolean {
    const lay = lastBookStampLayout()
    if (!lay?.canFlip) return false
    const cur = sideOverride ?? lay.sideB
    sideOverride = !cur
    o.repaint()
    o.turned()
    return true
  }
  activeToggle = toggleSide

  function select(next: number) {
    const n = count()
    if (!n) return
    const clamped = Math.max(0, Math.min(n - 1, next))
    if (clamped === cursor) return
    cursor = clamped
    page = Math.floor(cursor / Math.max(1, perPage))
    o.repaint()
    o.moved()
  }

  function setFilter(next: BookFilter) {
    if (next === filter) return
    filter = next
    cursor = 0
    page = 0
    o.repaint()
    o.turned()
  }

  function cycleFilter() {
    setFilter(FILTERS[(FILTERS.indexOf(filter) + 1) % FILTERS.length]!)
  }

  function turn(by: 1 | -1) {
    const next = Math.max(0, Math.min(pages - 1, page + by))
    if (next === page) return
    page = next
    cursor = Math.min(count() - 1, page * perPage)
    o.repaint()
    o.turned()
  }

  return {
    at,
    open() { filter = 'all'; cursor = 0; page = 0; sideOverride = null },
    view: (): BookView => ({ filter, page, cursor, ...(sideOverride !== null ? { sideB: sideOverride } : {}) }),
    setFilter,
    select,
    toggleSide,
    prev: () => turn(-1),
    next: () => turn(1),
    key(e: KeyboardEvent): boolean {
      if (codesOf('view').has(e.code) && lastBookStampLayout()?.canFlip) {
        e.preventDefault()
        if (!e.repeat) toggleSide()
        return true
      }
      const step = stepOf(e.code)
      const flipFilter = e.code === 'Enter' || e.code === 'NumpadEnter' || codesOf('a').has(e.code) || codesOf('cycle').has(e.code)
      if (!step && !flipFilter) return false
      e.preventDefault()
      if (e.repeat) return true
      if (flipFilter) { cycleFilter(); return true }
      const [dx, dy] = step!
      if (dx) select(cursor + dx)
      else if (dy) select(cursor + dy * cols)
      return true
    },
    place(next: BookTargets | null) {
      if (next) {
        page = next.page
        pages = next.pages
        cols = next.cols
        perPage = next.perPage
      }
      if (JSON.stringify(next) !== JSON.stringify(at.value)) at.value = next
    },
  }
}
