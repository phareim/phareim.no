/**
 * Lazy loader for the four indoor library stations (`library.ts` + `sketchbook.ts`),
 * keeping their ~9.7 KB gz of pixel art off `/` until the visitor walks into the Library.
 */
export interface IndoorExits {
  queueGlobe: typeof import('./library').queueGlobe
  queueBookTable: typeof import('./library').queueBookTable
  queueLectern: typeof import('./library').queueLectern
  queueEasel: typeof import('./sketchbook').queueEasel
}

/** Exact logical-px heights matching `library.ts` & `sketchbook.ts` for exit labels before the chunk lands. */
export const GLOBE_H = 44
export const BOOKTABLE_H = 34
export const LECTERN_H = 30
export const EASEL_H = 50

let loaded: IndoorExits | null = null
let loading: Promise<IndoorExits | null> | null = null

export function indoorExits(): IndoorExits | null {
  if (loaded) return loaded
  if (!loading && !import.meta.server) {
    loading = Promise.all([import('./library'), import('./sketchbook')]).then(
      ([lib, sk]) => {
        loaded = {
          queueGlobe: lib.queueGlobe,
          queueBookTable: lib.queueBookTable,
          queueLectern: lib.queueLectern,
          queueEasel: sk.queueEasel,
        }
        return loaded
      },
      () => {
        setTimeout(() => { loading = null }, 4000)
        return null
      },
    )
  }
  return null
}
