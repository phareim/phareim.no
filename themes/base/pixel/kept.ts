/**
 * Canvases painted once and kept: sprites, letters, windows, lettering, glows, a map's ground. A phone can empty the 2D
 * canvases of a page behind its back (iOS does, while the page is away under another), and no event says so. So a kept
 * canvas is registered here, a few are watched (`watchInk`) and say when they have gone blank (`keptBlank`), and
 * `forgetKept` lets all of them go, to be painted again when next asked for. Whatever else was made from them is its
 * owner's to make again (`renderer.ts` `renew`).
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

/**
 * The canvases that are watched, and whether each has been seen to hold its ink. One that never took any is not lost:
 * the page is over its canvas memory, and painting all of it again would only make that worse.
 */
const watched = new Map<HTMLCanvasElement, boolean>()

/**
 * Watches a kept canvas that has just been painted: a speck in the far end of its first row, too thin to see, is what
 * is looked for. Call it again when the canvas has been painted over. One that is given back (width 0) is dropped.
 */
export function watchInk(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')
  if (!g) return
  g.save()
  g.resetTransform()
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = 'rgba(0,0,0,0.012)'
  g.fillRect(c.width - 1, 0, 1, 1)
  g.restore()
  watched.set(c, watched.get(c) ?? false)
}

const fresh = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
/** Two canvases of our own that are always watched: browsers may keep small and large ones in different places. */
let marks: HTMLCanvasElement[] = []
let tray: CanvasRenderingContext2D | null = null
let eye: CanvasRenderingContext2D | null = null

/**
 * Have watched canvases gone blank since they were painted? One pixel of each is copied to a tray, the tray to a canvas
 * made for reading, and that is read, once: a canvas that is read itself may be moved to other memory by the browser,
 * and one copied straight to the reader may be fetched whole.
 */
export function keptBlank(): boolean {
  if (!marks.length) {
    marks = [fresh(16, 16), fresh(320, 256)]
    for (const c of marks) watchInk(c)
  }
  for (const c of watched.keys()) if (!c.width || !c.height) watched.delete(c)
  const list = [...watched.keys()]
  const n = Math.min(list.length, 64)
  tray ??= fresh(320, 256).getContext('2d')!
  eye ??= fresh(64, 1).getContext('2d', { willReadFrequently: true })!
  tray.clearRect(0, 0, 64, 1)
  for (let i = 0; i < n; i++) tray.drawImage(list[i]!, list[i]!.width - 1, 0, 1, 1, i, 0, 1, 1)
  eye.clearRect(0, 0, 64, 1)
  eye.drawImage(tray.canvas, 0, 0, 64, 1, 0, 0, 64, 1)
  const px = eye.getImageData(0, 0, 64, 1).data
  let gone = false
  for (let i = 0; i < n; i++) {
    if (px[i * 4 + 3]) watched.set(list[i]!, true)
    else if (watched.get(list[i]!)) gone = true
  }
  return gone
}

/** Lets every kept canvas go. */
export function forgetKept(): void {
  for (const f of stores) f()
  watched.clear()
  marks = []
}
