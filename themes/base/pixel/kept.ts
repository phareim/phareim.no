/**
 * Canvases painted once and kept: sprites, letters, windows, lettering, glows. A phone can empty every 2D canvas of a
 * page behind its back (iOS does, while the page is away under another), and no event says so. So a kept canvas is
 * registered here, one marked canvas says when they have gone blank (`keptBlank`), and `forgetKept` lets all of them
 * go, to be painted again when next asked for. Whatever else was made from them is its owner's to make again
 * (`renderer.ts` `renew`).
 */
const stores: Array<() => void> = []

/** Says how a kept canvas is let go. */
export function onForget(fn: () => void): void { stores.push(fn) }

/** A store of kept canvases: a Map that is emptied when they are lost. */
export function keptMap<K, V>(): Map<K, V> {
  const m = new Map<K, V>()
  stores.push(() => m.clear())
  return m
}

let eye: CanvasRenderingContext2D | null = null
/**
 * Is there ink at a pixel of this canvas? The pixel is copied out and read from a canvas made for reading: one that is
 * read itself may be moved to other memory by the browser, and then no longer goes the way of the rest.
 */
export function inkAt(c: HTMLCanvasElement, x = 0, y = 0): boolean {
  if (!eye) {
    const e = document.createElement('canvas')
    e.width = e.height = 1
    eye = e.getContext('2d', { willReadFrequently: true })!
  }
  eye.clearRect(0, 0, 1, 1)
  eye.drawImage(c, x, y, 1, 1, 0, 0, 1, 1)
  return eye.getImageData(0, 0, 1, 1).data[3]! > 0
}

let mark: HTMLCanvasElement | null = null
/** The mark has been seen to hold its ink. (Where canvases take none at all, there is nothing to be lost.) */
let sure = false

/** Have the kept canvases gone blank since they were painted? Cheap: one pixel. */
export function keptBlank(): boolean {
  if (!mark) {
    mark = document.createElement('canvas')
    mark.width = mark.height = 16
    const g = mark.getContext('2d')!
    g.fillRect(0, 0, 16, 16)
    sure = false
  }
  const ink = inkAt(mark)
  if (ink) sure = true
  return sure && !ink
}

/** Lets every kept canvas go. */
export function forgetKept(): void {
  for (const f of stores) f()
  mark = null
  keptBlank()
}
