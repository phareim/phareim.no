/** Sprite canvases built once from the pixel maps in sprites.ts (and mirrored on demand). */
import { onSpritesAdded, PAL, SPRITES } from './sprites'
import { heroColorsKey, heroPalette } from './heroColors'
import { heroFrames } from './heroFrames'
import { DRAWN_LOOK, heroLookKey, lookFromColors, lookPalette, type HeroLook } from './heroLook'
import type { HeroColors } from '../../miniworld/types'

type Canvas = HTMLCanvasElement

const cache = new Map<string, Canvas>()
const tinted = new Map<string, Canvas>()
/** What the hero wears: the booth's look, else a made figure's colours, else nothing (as drawn). */
let heroLook: HeroLook | null = null
let heroColors: HeroColors | null = null
/** The hero's palette and frames for that, or null for the drawn ones. */
let heroPal: Record<string, string> | null = null
let heroRows: Record<string, string[]> | null = null
let heroKey = ''
/** Rows the studio (studio.phareim.no) drew instead of the registry's, by sprite name (render/live.ts). */
let overrides: Record<string, readonly string[]> = {}
/** The set the studio last asked for, whole: some of its names may be for sprites still to come. */
let asked: Record<string, readonly string[]> = {}
/** Bumped whenever the studio's rows change, so whatever was made from rows can tell it is stale. */
let revision = 0

/**
 * Which sprite a canvas is (its name, whether it is mirrored, and the colour of a silhouette). A view that draws
 * people in art of its own (the isometric view's figures, `iso/folk.ts`) tells by this what the classic painter
 * meant to draw, without the painter knowing.
 */
export interface SpriteTag {
  name: string; flip: boolean; color?: string; flipV?: boolean
  /** Painted in the echo's two tones (`echoSprite`). */
  echo?: boolean
  /** Painted in the Parrot copy's two pink tones (`copySprite`). */
  copy?: boolean
}
const tags = new WeakMap<object, SpriteTag>()
export function spriteTag(c: unknown): SpriteTag | undefined {
  return c && typeof c === 'object' ? tags.get(c) : undefined
}

/** Only `hero_*` canvases are rebuilt; everything else keeps its cache. */
function dressHero(): void {
  const key = heroLook ? 'look:' + heroLookKey(heroLook) : 'colors:' + heroColorsKey(heroColors)
  if (key === heroKey) return
  heroKey = key
  heroPal = heroLook ? { ...PAL, ...lookPalette(heroLook) } : heroColors ? { ...PAL, ...heroPalette(heroColors) } : null
  heroRows = heroLook ? heroFrames(heroLook) : null
  for (const m of [cache, tinted]) for (const k of [...m.keys()]) if (k.startsWith('hero_')) m.delete(k)
}

/** Dress the hero in a made figure's colours (null: as drawn). The booth's look, when set, is worn instead. */
export function setHeroColors(colors: HeroColors | null): void {
  heroColors = colors
  dressHero()
}

/** The hero's look from the NEW LOOK booth: shape and colours (null: none chosen). */
export function setHeroLook(look: HeroLook | null): void {
  heroLook = look
  dressHero()
}

/**
 * Has the studio redrawn the hero the game shows? (Its rows for a `hero_*` sprite, worn when no look from the booth is:
 * a look's frames are always `heroFrames`'.) A view with its own art for the hero (`iso/hero.ts`) then draws the
 * classic one, as it does a family of the folk the studio has changed.
 */
export function heroStudioEdited(): boolean {
  return !heroLook && Object.keys(overrides).some(n => n.startsWith('hero_'))
}

/** What the hero wears, as a look: the booth's, else a made figure's colours on the drawn shape, else the drawn hero. */
export function heroStyle(): HeroLook {
  return heroLook ?? (heroColors ? lookFromColors(heroColors) : DRAWN_LOOK)
}

function makeCanvas(w: number, h: number): Canvas {
  const c = document.createElement('canvas')
  c.width = Math.max(1, w)
  c.height = Math.max(1, h)
  return c
}

/** Rows of palette letters as a canvas, one pixel per letter. */
export function paintRows(rows: readonly string[], pal: Record<string, string>): Canvas {
  const h = rows.length
  const w = rows[0]?.length ?? 1
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  for (let y = 0; y < h; y++) {
    const row = rows[y]!
    for (let x = 0; x < w; x++) {
      const col = pal[row[x]!]
      if (!col) continue
      g.fillStyle = col
      g.fillRect(x, y, 1, 1)
    }
  }
  return c
}

/** The hero's frames in a look, as canvases by frame name, without touching what the hero wears (the booth's mirror). */
export function lookCanvases(look: HeroLook): Record<string, Canvas> {
  const pal = { ...PAL, ...lookPalette(look) }
  return Object.fromEntries(Object.entries(heroFrames(look)).map(([name, rows]) => [name, paintRows(rows, pal)]))
}

function build(name: string): Canvas {
  const hero = name.startsWith('hero_')
  const rows = (hero && heroRows?.[name]) || overrides[name] || SPRITES[name]?.rows
  if (!rows) return makeCanvas(1, 1)
  return paintRows(rows, hero && heroPal ? heroPal : PAL)
}

/** The sprite canvas; `flip` mirrors it horizontally. */
export function sprite(name: string, flip = false): Canvas {
  const key = flip ? name + '|f' : name
  let c = cache.get(key)
  if (c) return c
  if (!flip) c = build(name)
  else {
    const src = sprite(name)
    c = makeCanvas(src.width, src.height)
    const g = c.getContext('2d')!
    g.translate(src.width, 0)
    g.scale(-1, 1)
    g.drawImage(src, 0, 0)
  }
  cache.set(key, c)
  tags.set(c, { name, flip })
  return c
}

/** Mirrored horizontally (fh) and/or vertically (fv). */
export function spriteT(name: string, fh: boolean, fv: boolean): Canvas {
  if (!fv) return sprite(name, fh)
  const key = `${name}|${fh ? 'f' : ''}v`
  let c = cache.get(key)
  if (c) return c
  const src = sprite(name, fh)
  c = makeCanvas(src.width, src.height)
  const g = c.getContext('2d')!
  g.translate(0, src.height)
  g.scale(1, -1)
  g.drawImage(src, 0, 0)
  cache.set(key, c)
  tags.set(c, { name, flip: fh, flipV: true })
  return c
}

/** A solid-colour silhouette of a sprite (hit flashes, shadows). */
export function silhouette(name: string, color: string, flip = false): Canvas {
  const key = `${name}|${flip ? 'f' : ''}|${color}`
  let c = tinted.get(key)
  if (c) return c
  const src = sprite(name, flip)
  c = makeCanvas(src.width, src.height)
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = color
  g.fillRect(0, 0, c.width, c.height)
  tinted.set(key, c)
  tags.set(c, { name, flip, color })
  return c
}

/** The echo's two tones of cyan: the sprite's light pixels and its dark ones. */
export const ECHO_TONES = { light: [0xc4, 0xfb, 0xff], dark: [0x22, 0xb4, 0xd8] } as const

/** The tones of the Stochastic Parrot's still copy: its own pink. */
export const COPY_TONES = { light: [0xff, 0xc2, 0xe6], dark: [0xff, 0x2f, 0xa0] } as const

/** A canvas in two tones (the echo's cyan): every pixel the light or the dark one by how bright it was; its alpha as it was. */
export function echoTones(src: Canvas, tones: { light: readonly number[]; dark: readonly number[] } = ECHO_TONES): Canvas {
  const c = makeCanvas(src.width, src.height)
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0)
  const img = g.getImageData(0, 0, c.width, c.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const tone = d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11 > 105 ? tones.light : tones.dark
    d[i] = tone[0]!
    d[i + 1] = tone[1]!
    d[i + 2] = tone[2]!
  }
  g.putImageData(img, 0, 0)
  return c
}

/** A sprite in the echo's two tones (the hero's frames and blades), mirrored either way. */
export function echoSprite(name: string, flip = false, flipV = false): Canvas {
  const key = `${name}|${flip ? 'f' : ''}${flipV ? 'v' : ''}|echo`
  let c = tinted.get(key)
  if (c) return c
  c = echoTones(spriteT(name, flip, flipV))
  tinted.set(key, c)
  tags.set(c, { name, flip, echo: true, ...(flipV ? { flipV } : {}) })
  return c
}

/** A sprite in the pink of the Parrot's copy. */
export function copySprite(name: string, flip = false): Canvas {
  const key = `${name}|${flip ? 'f' : ''}|copy`
  let c = tinted.get(key)
  if (!c) {
    c = echoTones(sprite(name, flip), COPY_TONES)
    tinted.set(key, c)
    tags.set(c, { name, flip, copy: true })
  }
  return c
}

/**
 * A sprite at twice its size, hard-edged (a heavy foe drawn with small pictures: Mixtral), or its silhouette in a
 * colour. It keeps the sprite's name, so a view with art of its own for it draws that, at the art's own size.
 */
export function doubledSprite(name: string, flip = false, color?: string): Canvas {
  const key = `${name}|${flip ? 'f' : ''}|x2|${color ?? ''}`
  let c = tinted.get(key)
  if (c) return c
  const src = color ? silhouette(name, color, flip) : sprite(name, flip)
  c = makeCanvas(src.width * 2, src.height * 2)
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.drawImage(src, 0, 0, c.width, c.height)
  tinted.set(key, c)
  tags.set(c, { name, flip, ...(color ? { color } : {}) })
  return c
}

/** Draw a sprite with its bottom-centre at (x, y) in logical pixels. */
export function drawSprite(g: CanvasRenderingContext2D, name: string, x: number, y: number, flip = false, alpha = 1) {
  const c = sprite(name, flip)
  if (alpha !== 1) g.globalAlpha = alpha
  g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height))
  if (alpha !== 1) g.globalAlpha = 1
}

/** Draw a sprite centred on (x, y). */
export function drawCentered(g: CanvasRenderingContext2D, name: string, x: number, y: number, flip = false) {
  const c = sprite(name, flip)
  g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2))
}

/** How many frames the studio may add to an animation it lets grow (studio-web packs/neonShrine.ts `grow`). */
const GROW_MAX = 8
const FRAME = /^(.*)_(\d+)$/

/**
 * A frame the studio added after the drawn ones (`blob_2` after `blob_0`, `blob_1`): the rows of
 * the animation's first frame, whose size it must have; null when the name is no such frame or
 * the run is broken (the frame before it is neither drawn nor added).
 */
function addedFrame(name: string, accepted: Record<string, readonly string[]>): readonly string[] | null {
  const m = FRAME.exec(name)
  if (!m || SPRITES[name]) return null
  const first = SPRITES[`${m[1]}_0`]?.rows
  const i = Number(m[2])
  const prev = `${m[1]}_${i - 1}`
  if (!first || i >= GROW_MAX || !(SPRITES[prev] || accepted[prev])) return null
  return first
}

const counts = new Map<string, number>()

/**
 * How many frames `<prefix>_0 … _n` there are: `own` as drawn, or more when the studio added
 * frames. Animations step through `frameCount(prefix, own)` instead of a fixed number, so an
 * added frame plays like the drawn ones (the studio decides which animations may grow).
 */
export function frameCount(prefix: string, own: number): number {
  const key = `${prefix}|${own}`
  let n = counts.get(key)
  if (n === undefined) {
    n = own
    while (n < GROW_MAX && overrides[`${prefix}_${n}`] && !SPRITES[`${prefix}_${n}`]) n++
    counts.set(key, n)
  }
  return n
}

/** Same width and height, every row as wide as the first. */
function sameSize(a: readonly string[], b: readonly string[]): boolean {
  const w = a[0]?.length ?? 0
  return a.length === b.length && b.every(r => typeof r === 'string' && r.length === w)
}

/**
 * Draw these rows instead of the registry's (the studio's live art, render/live.ts). Replaces
 * the whole set: a name left out goes back to the drawn rows. Frames of another size are
 * skipped, because the renderer places sprites by their size; so are names not in the
 * registry, except frames added after an animation's drawn ones (see addedFrame), which then
 * count in frameCount. Only the canvases of names that changed are rebuilt. Returns the names
 * applied.
 */
export function setSpriteOverrides(next: Record<string, readonly string[]>): string[] {
  asked = next
  const applied: Record<string, readonly string[]> = {}
  const index = (n: string) => Number(FRAME.exec(n)?.[2] ?? 0)
  for (const [name, rows] of Object.entries(next).sort(([a], [b]) => index(a) - index(b))) {
    const drawn = SPRITES[name]?.rows ?? addedFrame(name, applied)
    if (drawn && Array.isArray(rows) && sameSize(drawn, rows)) applied[name] = rows
  }
  counts.clear()
  const touched = new Set<string>()
  for (const name of new Set([...Object.keys(overrides), ...Object.keys(applied)])) {
    if (overrides[name]?.join('\n') !== applied[name]?.join('\n')) touched.add(name)
  }
  overrides = applied
  if (touched.size) revision++
  for (const m of [cache, tinted]) for (const k of [...m.keys()]) if (touched.has(k.split('|')[0]!)) m.delete(k)
  return Object.keys(applied)
}

/** The rows a sprite is drawn from now: the studio's when it has published some, else the registry's (not the hero's look). */
export function spriteRows(name: string): readonly string[] | undefined {
  return overrides[name] ?? SPRITES[name]?.rows
}

/** How many times the studio's rows have changed (see `revision`). */
export function spriteRevision(): number {
  return revision
}

export function hasSprite(name: string) {
  return !!SPRITES[name] || !!overrides[name]
}

// Rows that come after the table was built (a dungeon's): nothing made for their names while they were missing may
// stay (the 1×1 blank, its silhouettes, a frame count, a view's verdict that its art is stale: `spriteRevision`), and
// what the studio drew for them, skipped until now, is applied.
onSpritesAdded((names) => {
  const added = new Set(names)
  for (const m of [cache, tinted]) for (const k of [...m.keys()]) if (added.has(k.split('|')[0]!)) m.delete(k)
  counts.clear()
  revision++
  if (Object.keys(asked).length) setSpriteOverrides(asked)
})

export { makeCanvas }
