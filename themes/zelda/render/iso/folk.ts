/**
 * The isometric view's own people (parts 19 and 20, 2026-11-24; the hero, part 21, 2026-11-25): figures redrawn as
 * isometric pixel art at the view's density, two px of theirs to one px of the classic sprite, in their own colours
 * (3–5 shades a material, an outline in each part's darkest shade), and drawn as authored: no Scale2x, no blend of
 * shades on the way up.
 *
 * - *Which figures.* A family (`keeper`, `spitter`, …) is in `folkArt.ts`: for each of its drawn facings
 *   (`front`: three-quarter toward the viewer's lower left; `back`: three-quarter away, toward the upper left)
 *   the frames the classic sprite has, with the foot point (`ax`, `ay`) that lands where the classic sprite's
 *   bottom centre does. Mirroring gives the other two facings.
 * - *How it gets in.* The classic painter still draws every person into the view's atlas, exactly as in the
 *   classic view; the view watches what it draws (`spriteTag` in `sheet.ts` says which sprite a canvas is) and,
 *   where a sprite has art here, draws that art into a second atlas at twice the size instead (`iso/view.ts`,
 *   picture 5 in the geometry pass). So everything the painter does (the hurt flash's white silhouette, the blink,
 *   translucency, a bob or a hop, what is drawn round a figure) carries over without a line of its own: a flash
 *   is the art's own silhouette in that colour, an alpha is the same alpha.
 * - *Facings.* The view turns the world 45°: south runs to the lower left of the screen, east to the lower right.
 *   A figure walking south shows its front (as drawn), east its front mirrored, north its back mirrored, west its
 *   back. A classic sprite that is one front picture, mirrored for `left` (the townsfolk), keeps its front and
 *   its mirror: they turn to whoever talks to them, never away.
 * - *The studio's newest edit wins.* Each family records a hash of the classic rows it was drawn from, as the
 *   game showed them with the studio's live pack applied (`src`). When the rows a sprite is drawn from now
 *   (`spriteRows`) differ from that, or the studio has added a frame the family does not have, the whole
 *   family is drawn the classic way again (its live rows, smoothed as before) until it is redrawn. Whole
 *   families, so an animation never steps between two kinds of drawing.
 *
 * - *The bosses* (part 22) are families too, in `bossArt.ts`: built in 3D, posed for their classic frames, rendered
 *   from this view's angle and drawn over by hand as pixel art. They face the viewer as the classic ones do
 *   (`king_hurt` is the front frame `front_hurt`, `gemini_b_1` is `front_b_1`); the king's shards are a family of one
 *   picture (`shard`). The troll by the bridge is a townsperson's kind of figure: a front, mirrored as the classic.
 * - *The hero and its blade* (part 21) go through the same router, but their art is `hero.ts`'s: composed from parts
 *   and recoloured by roles for whatever look the hero wears, the blades redrawn at twice their size. A hero shape not
 *   wholly drawn, or a hero the studio has redrawn, is the classic sprite, as a stale family is.
 *
 * Pure but for the canvases, which are made the first time a frame is asked for.
 */
import { FOLK_ART, type FolkFamily } from './folkArt'
import { BOSS_ART } from './bossArt'
import { bladePic, heroPic } from './hero'
import { ensureFolkPack, folkPackEntry, folkPackFrame, folkPackReady, folkPackSettled, folkPacksForMap, folkPackTop, hasFolkPacks } from './folkPack'
import { COPY_TONES, echoTones, frameCount, makeCanvas, spriteRevision, spriteRows, spriteTag as spriteTagOf, type SpriteTag } from '../sheet'

export { ensureFolkPack, folkPackSettled, folkPacksForMap }

export type Facing = 'front' | 'back'

/**
 * Bosses drawn but not shown: their art stays in `bossArt.ts` until a redraw lands, and the game draws the classic
 * sprite. Empty now: the llama, held after part 22 (its drawing lost the upright stance and the L badge, and was
 * partly doubled px), was redrawn face-on in part 24 and is shown again.
 */
export const BOSSES_HELD = new Set<string>([])
const SHOWN_BOSSES = Object.fromEntries(Object.entries(BOSS_ART).filter(([k]) => !BOSSES_HELD.has(k)))

/** Every family with art: the people and foes (`folkArt.ts`) and the bosses shown (`bossArt.ts`). */
const ART: Record<string, FolkFamily> = { ...FOLK_ART, ...SHOWN_BOSSES }

/** FNV-1a over the rows, one line each: eight hex digits. */
export function rowsHash(rows: readonly string[] | undefined): string {
  if (!rows) return '-'
  let h = 0x811c9dc5
  const s = rows.join('\n')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/**
 * The family a classic sprite belongs to, when it has isometric art (its name must be one the art was drawn from).
 * A sprite of one picture (`eye`, `blade`) is a family of its own.
 */
export function familyOf(name: string, art: Record<string, FolkFamily> = ART): string | null {
  const i = name.indexOf('_')
  const fam = i < 0 ? name : name.slice(0, i)
  if (art[fam]?.src[name]) return fam
  if (art === ART) {
    const hit = packFrameFor(name, false)
    if (hit) return hit.famId
  }
  return null
}

const facingCache = new Map<string, { key: string; flip: boolean } | null>()

/**
 * Which drawn frame stands for a classic sprite, and mirrored or not. `spitter_side_1` mirrored (walking west)
 * is the back as drawn, frame 1; `keeper_0` is the front, mirrored when the classic one is.
 * - A family that walks four ways and also stands still in frames of its own (Luna: `luna_0`, `luna_1` as a
 *   person in the camp, `luna_down_*` as she follows) keeps those as `idle_<n>` (`idle` says the family has them).
 * - A pose of its own (`luna_psi`, `hound_open`, `skull_jump`) is a front frame by that name, `front_psi`;
 *   a sprite of one picture (`eye`) is `front_0`.
 */
export function facingOf(name: string, fam: string, flip: boolean, idle = false): { key: string; flip: boolean } | null {
  const ck = `${name}|${fam}|${flip ? 1 : 0}|${idle ? 1 : 0}`
  const hit = facingCache.get(ck)
  if (hit !== undefined) return hit
  let out: { key: string; flip: boolean } | null = null
  if (name === fam) out = { key: 'front_0', flip }
  else {
    const rest = name.slice(fam.length + 1)
    if (rest === 'up_hurt') out = { key: 'back_hurt', flip: true }
    else if (rest === 'down_hurt' || rest === 'side_hurt') out = { key: 'front_hurt', flip }
    else {
      const four = /^(down|up|side)_(\d+)$/.exec(rest)
      if (four) {
        const f = four[2]
        if (four[1] === 'down') out = { key: `front_${f}`, flip: false }
        else if (four[1] === 'up') out = { key: `back_${f}`, flip: true }
        else out = flip ? { key: `back_${f}`, flip: false } : { key: `front_${f}`, flip: true }
      } else if (/^\d+$/.test(rest)) out = { key: `${idle ? 'idle' : 'front'}_${rest}`, flip }
      else if (/^[a-z][a-z0-9]*$/.test(rest)) out = { key: `front_${rest}`, flip }
      // One of a pair or sized/multi-word pose (`gemini_a_0`, `golem_m_spit_tell`, `cactus_walk_0`, `copilot_side_neon`, `weaver_face_0`).
      else if (/^[a-z]+_[a-z0-9_]+$/.test(rest)) out = { key: `front_${rest}`, flip }
    }
  }
  facingCache.set(ck, out)
  return out
}

/**
 * Is a family's art still what the game shows: every sprite it was drawn from has the rows it had, and no
 * animation has grown a frame since (`frameCount`, the studio's added frames).
 */
export function familyFresh(
  fam: FolkFamily,
  rowsOf: (name: string) => readonly string[] | undefined = spriteRows,
  count: (prefix: string, own: number) => number = frameCount,
): boolean {
  const runs = new Map<string, number>()
  for (const [name, hash] of Object.entries(fam.src)) {
    if (rowsHash(rowsOf(name)) !== hash) return false
    const m = /^(.*)_(\d+)$/.exec(name)
    if (m) runs.set(m[1]!, Math.max(runs.get(m[1]!) ?? 0, Number(m[2]) + 1))
  }
  for (const [prefix, own] of runs) if (count(prefix, own) !== own) return false
  return true
}

type Canvas = HTMLCanvasElement
export interface FolkPic {
  c: Canvas
  /** The foot point in the picture's px: where the classic sprite's bottom centre lands, twice as far out. */
  ax: number
  ay: number
}

/** A drawn frame's rows as a canvas, mirrored or not. */
function paint(fam: FolkFamily, key: string, flip: boolean): FolkPic | null {
  const fr = fam.frames[key]
  if (!fr) return null
  const h = fr.rows.length
  const w = fr.rows[0]?.length ?? 0
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  const img = g.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const row = fr.rows[y]!
    for (let x = 0; x < w; x++) {
      const col = fam.pal[row[x]!]
      if (!col) continue
      const o = (y * w + (flip ? w - 1 - x : x)) * 4
      img.data[o] = parseInt(col.slice(1, 3), 16)
      img.data[o + 1] = parseInt(col.slice(3, 5), 16)
      img.data[o + 2] = parseInt(col.slice(5, 7), 16)
      img.data[o + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return { c, ax: flip ? w - fr.ax : fr.ax, ay: fr.ay }
}

const pics = new Map<string, FolkPic | null>()
const fresh = new Map<string, boolean>()
const topCache = new Map<string, number | null>()
let seen = -1

function syncRevision(): void {
  const rev = spriteRevision()
  if (seen !== rev) { seen = rev; fresh.clear(); topCache.clear() }
}

/** The drawn frame that stands for a classic sprite, or null when it has none, or has none that is still fresh. */
function frameFor(name: string, flip: boolean): { famId: string; fam: FolkFamily; key: string; flip: boolean } | null {
  const famId = familyOf(name)
  if (!famId) return null
  syncRevision()
  const fam = ART[famId]
  // (A family that only a PNG pack holds: the classic sprite until the pack has come.)
  if (!fam) return null
  let ok = fresh.get(famId)
  if (ok === undefined) { ok = familyFresh(fam); fresh.set(famId, ok) }
  if (!ok) return null
  const f = facingOf(name, famId, flip, !!fam.frames.idle_0)
  return f ? { famId, fam, ...f } : null
}

/** Resolve a sprite against any registered external PNG folk/boss pack (zero cost when `FOLK_PACKS` is empty). */
function packFrameFor(name: string, flip: boolean): { packId: string; famId: string; key: string; flip: boolean } | null {
  if (!hasFolkPacks()) return null
  const i = name.indexOf('_')
  let prefix = i < 0 ? name : name.slice(0, i)
  let entry = folkPackEntry(prefix)
  if (!entry && i >= 0) {
    const j = name.indexOf('_', i + 1)
    if (j >= 0) {
      prefix = name.slice(0, j)
      entry = folkPackEntry(prefix)
    }
  }
  if (!entry) return null
  const { packId, famId, fam } = entry
  if (fam.src && Object.keys(fam.src).length) {
    syncRevision()
    const fk = `pack:${packId}:${famId}`
    let ok = fresh.get(fk)
    if (ok === undefined) {
      ok = Object.entries(fam.src).every(([n, h]) => rowsHash(spriteRows(n)) === h)
      fresh.set(fk, ok)
    }
    if (!ok) return null
  }
  const f = facingOf(name, prefix, flip, !!fam.idle)
  if (!f) return null
  if (fam.frames[f.key]) return { packId, famId, ...f }
  // Front-only frontier folk fall back from `back_*` to `front_*` (matching townsfolk) so they never revert to Solids.
  if (f.key.startsWith('back_')) {
    const frontKey = `front_${f.key.slice(5)}`
    if (fam.frames[frontKey]) return { packId, famId, key: frontKey, flip: f.flip }
  }
  return null
}

/**
 * How far the top of a sprite's isometric figure stands above its foot point, in classic px (half the art's), read
 * off the drawn frame; null where the view draws the classic sprite instead.
 */
export function folkTop(name: string, flip: boolean): number | null {
  if (hasFolkPacks()) {
    const pf = packFrameFor(name, flip)
    if (pf && folkPackReady(pf.packId)) {
      const top = folkPackTop(pf.packId, pf.famId, pf.key)
      if (top !== null) return top
    }
  }
  syncRevision()
  const ck = `${name}|${flip ? 1 : 0}`
  const hit = topCache.get(ck)
  if (hit !== undefined) return hit
  const f = frameFor(name, flip)
  const fr = f?.fam.frames[f.key]
  let out: number | null = null
  if (fr) {
    const pal = f!.fam.pal
    let first = -1
    rows: for (let y = 0; y < fr.rows.length; y++) {
      const r = fr.rows[y]!
      for (let x = 0; x < r.length; x++) {
        if (pal[r[x]!]) { first = y; break rows }
      }
    }
    if (first >= 0) out = (fr.ay - first) / 2
  }
  topCache.set(ck, out)
  return out
}

/**
 * The isometric picture for what the classic painter is drawing (a sprite, or its silhouette in a colour), or
 * null when it has none, or has none that is still fresh: then the classic sprite is drawn.
 */
export function folkPic(tag: SpriteTag, robe = false): FolkPic | null {
  // The echo: the hero's own art (or its blade's), in two tones.
  if (tag.echo) return echoPic(tag)
  // The Parrot's still copy: the Parrot's own 16-bit art, in its two pink tones.
  if (tag.copy) return copyPic(tag)
  // The hero and its blade have art of their own (`hero.ts`, part 21).
  if (tag.name.startsWith('hero_')) return heroPic(tag, robe)
  if (tag.name.startsWith('sword')) return bladePic(tag)
  if (tag.flipV) return null
  // External PNG packs (Stage 2 bosses & frontier NPCs) take precedence once loaded; fall back while loading.
  const pf = packFrameFor(tag.name, tag.flip)
  if (pf) {
    const packed = folkPackFrame(pf.packId, pf.famId, pf.key, pf.flip, tag.color)
    if (packed) return packed
  }
  const f = frameFor(tag.name, tag.flip)
  if (!f) return null
  const { famId, fam } = f
  const key = `${famId}|${f.key}|${f.flip ? 'f' : ''}|${tag.color ?? ''}`
  let p = pics.get(key)
  if (p === undefined) {
    p = paint(fam, f.key, f.flip)
    if (p && tag.color) {
      // A flash: the art's own outline, filled with the colour (as `silhouette` does the classic sprite).
      const g = p.c.getContext('2d')!
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = tag.color
      g.fillRect(0, 0, p.c.width, p.c.height)
    }
    pics.set(key, p)
  }
  return p
}

const normPics = new WeakMap<Canvas, Canvas>()

/**
 * Pre-baked silhouette swell vector (`far.xy` in [-1.6, 1.6]) for a cached folk/hero sprite canvas, matching
 * `GEOM_FS`'s 6-radius silhouette loop once in JS so the fragment shader needs 1 `texelFetch` instead of 24.
 */
function folkNormal(c: Canvas): Canvas {
  let nc = normPics.get(c)
  if (nc) return nc
  const w = c.width
  const h = c.height
  nc = makeCanvas(w, h)
  const ng = nc.getContext('2d')!
  const src = c.getContext('2d')!.getImageData(0, 0, w, h).data
  const nimg = ng.createImageData(w, h)
  const dst = nimg.data
  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      const o = (row + x) << 2
      if (src[o + 3]! < 128) continue
      let fx = 0
      let fy = 0
      for (let r = 2; r <= 12; r += 2) {
        const wt = 0.42 - r * 0.022
        const aR = x + r < w && src[((row + x + r) << 2) + 3]! >= 128 ? 1 : 0
        const aL = x - r >= 0 && src[((row + x - r) << 2) + 3]! >= 128 ? 1 : 0
        const aD = y + r < h && src[(((y + r) * w + x) << 2) + 3]! >= 128 ? 1 : 0
        const aU = y - r >= 0 && src[(((y - r) * w + x) << 2) + 3]! >= 128 ? 1 : 0
        fx += wt * (aR - aL)
        fy += wt * (aD - aU)
      }
      dst[o] = Math.max(0, Math.min(255, Math.round((fx / 1.6 * 0.5 + 0.5) * 255)))
      dst[o + 1] = Math.max(0, Math.min(255, Math.round((fy / 1.6 * 0.5 + 0.5) * 255)))
      dst[o + 2] = 128
      dst[o + 3] = 255
    }
  }
  ng.putImageData(nimg, 0, 0)
  normPics.set(c, nc)
  return nc
}

const echoes = new WeakMap<FolkPic, FolkPic>()
/** The picture `tag` would have, painted in the echo's two tones (`sheet.ts` `echoTones`). */
function echoPic(tag: SpriteTag): FolkPic | null {
  const base = folkPic({ ...tag, echo: false })
  if (!base) return null
  let p = echoes.get(base)
  if (!p) echoes.set(base, p = { c: echoTones(base.c), ax: base.ax, ay: base.ay })
  return p
}

const copies = new WeakMap<FolkPic, FolkPic>()
/** The picture `tag` would have, painted in the Parrot copy's two pink tones (`sheet.ts` `COPY_TONES`). */
function copyPic(tag: SpriteTag): FolkPic | null {
  const base = folkPic({ ...tag, copy: false })
  if (!base) return null
  let p = copies.get(base)
  if (!p) copies.set(base, p = { c: echoTones(base.c, COPY_TONES), ax: base.ax, ay: base.ay })
  return p
}

/**
 * How far a turn has handed the figures to their art, for a turn of k: none until 0.35, all from 0.65, eased between
 * (the geometry pass dithers what is part-covered, so the two pictures cross in a stipple, about the moment the
 * modelled hero takes over at 0.5).
 */
export function folkMix(k: number): number {
  const t = Math.max(0, Math.min(1, (k - 0.35) / 0.3))
  return t * t * (3 - 2 * t)
}

/** The families with art, for the lab and the tests: the people and foes, and the bosses. */
export const FOLK_FAMILIES = Object.keys(FOLK_ART)
export const BOSS_FAMILIES = Object.keys(SHOWN_BOSSES)

/**
 * Watch what the classic painter draws into a view's atlas (`ag`): a sprite with art here is drawn into the figures'
 * atlas (`hg`, `density` times the size, cell for cell) instead, with the same transform, alpha, compositing and
 * filter; everything else goes where it was going. Between `begin(cell)` and `end()` only, so the rest of the frame's
 * drawing is untouched. `end` says whether anything went to the figures' atlas.
 */
export interface FolkRouter {
  /** `mix` < 1: both are drawn, the classic sprite at 1 − mix of its alpha and the art at mix (a turn's cross-fade). */
  begin(cellX: number, cellY: number, w: number, h: number, mix?: number, baseTx?: number, baseTy?: number, robe?: boolean): void
  end(): boolean
}
export function folkRouter(ag: CanvasRenderingContext2D, hg: CanvasRenderingContext2D, density: number, hng?: CanvasRenderingContext2D): FolkRouter {
  let on = false
  let hit = false
  let share = 1
  let robeOn = false
  let hasBase = false
  let tx0 = 0
  let ty0 = 0
  let dirtyT = false
  const markTransform = <K extends 'translate' | 'rotate' | 'scale' | 'transform' | 'setTransform'>(k: K) => {
    const orig = ag[k].bind(ag) as (...a: unknown[]) => void
    ;(ag as unknown as Record<string, unknown>)[k] = (...a: unknown[]) => {
      if (on) dirtyT = true
      orig(...a)
    }
  }
  markTransform('translate')
  markTransform('rotate')
  markTransform('scale')
  markTransform('transform')
  markTransform('setTransform')
  const classicFillRect = ag.fillRect.bind(ag)
  ag.fillRect = (x: number, y: number, w: number, h: number) => {
    // Inside the Steamhouse robe, suppress classic 8-bit `drawRobe` rectangles once the iso robed hero was routed.
    if (on && robeOn && hit && ag.fillStyle !== '#ffffff') {
      if (share >= 1) return
      const was = ag.globalAlpha
      ag.globalAlpha = was * (1 - share)
      classicFillRect(x, y, w, h)
      ag.globalAlpha = was
      return
    }
    classicFillRect(x, y, w, h)
  }
  const classicDraw = ag.drawImage.bind(ag) as (...a: unknown[]) => void
  ;(ag as { drawImage: unknown }).drawImage = (...a: unknown[]) => {
    const tag = on && (a.length === 3 || a.length === 5 || a.length === 9) ? spriteTagOf(a[0]) : undefined
    const pic = tag ? folkPic(tag, robeOn) : null
    if (!pic) { classicDraw(...a); return }
    if (share < 1) {
      const was = ag.globalAlpha
      ag.globalAlpha = was * (1 - share)
      classicDraw(...a)
      ag.globalAlpha = was
    }
    const src = a[0] as HTMLCanvasElement
    let dx: number, dy: number, sx: number, sy: number
    let sub: { sx: number; sy: number; sw: number; sh: number } | null = null
    if (a.length === 9) {
      const srx = a[1] as number, sry = a[2] as number, srw = a[3] as number, srh = a[4] as number
      const drx = a[5] as number, dry = a[6] as number, drw = a[7] as number, drh = a[8] as number
      if (srw <= 0 || srh <= 0 || drw <= 0 || drh <= 0) return
      sx = drw / srw
      sy = drh / srh
      dx = drx - srx * sx
      dy = dry - sry * sy
      sub = { sx: srx, sy: sry, sw: srw, sh: srh }
    } else {
      dx = a[1] as number
      dy = a[2] as number
      // (Drawn at another size: scaled as the classic sprite would be. The foot point is the sprite's bottom centre.)
      sx = a.length === 5 ? (a[3] as number) / src.width : 1
      sy = a.length === 5 ? (a[4] as number) / src.height : 1
    }
    let ta: number, tb: number, tc: number, td: number, te: number, tf: number
    if (!dirtyT && hasBase) {
      ta = density; tb = 0; tc = 0; td = density; te = density * tx0; tf = density * ty0
    } else {
      const t = ag.getTransform()
      ta = density * t.a; tb = density * t.b; tc = density * t.c; td = density * t.d; te = density * t.e; tf = density * t.f
    }
    const fx = dx + (src.width / 2) * sx - (pic.ax / density) * sx
    const fy = dy + src.height * sy - (pic.ay / density) * sy
    const dw = (pic.c.width / density) * sx
    const dh = (pic.c.height / density) * sy
    const clipSub = (ctx: CanvasRenderingContext2D) => {
      if (!sub || !src.width || !src.height) return
      ctx.beginPath()
      ctx.rect(
        fx + (sub.sx / src.width) * dw,
        fy + (sub.sy / src.height) * dh,
        (sub.sw / src.width) * dw,
        (sub.sh / src.height) * dh,
      )
      ctx.clip()
    }
    hg.save()
    hg.setTransform(ta, tb, tc, td, te, tf)
    clipSub(hg)
    hg.globalAlpha = ag.globalAlpha * share
    const op = ag.globalCompositeOperation
    if (op !== 'source-over') hg.globalCompositeOperation = op
    const af = ag.filter
    if (af && af !== 'none' && hg.filter !== af) hg.filter = af
    hg.drawImage(pic.c, fx, fy, dw, dh)
    hg.restore()
    if (hng) {
      hng.save()
      hng.setTransform(ta, tb, tc, td, te, tf)
      clipSub(hng)
      hng.drawImage(folkNormal(pic.c), fx, fy, dw, dh)
      hng.restore()
    }
    hit = true
  }
  return {
    begin(cellX, cellY, w, h, mix = 1, baseTx, baseTy, robe = false) {
      on = true
      hit = false
      share = Math.max(0, Math.min(1, mix))
      robeOn = robe
      hasBase = baseTx !== undefined && baseTy !== undefined
      tx0 = baseTx ?? 0
      ty0 = baseTy ?? 0
      dirtyT = !hasBase
      hg.save()
      hg.beginPath()
      hg.rect((cellX + 1) * density, (cellY + 1) * density, (w - 2) * density, (h - 2) * density)
      hg.clip()
      if (hng) {
        hng.save()
        hng.beginPath()
        hng.rect((cellX + 1) * density, (cellY + 1) * density, (w - 2) * density, (h - 2) * density)
        hng.clip()
      }
    },
    end() {
      if (!on) return false
      hg.restore()
      if (hng) hng.restore()
      on = false
      robeOn = false
      return hit
    },
  }
}
