/**
 * The hero in the isometric view's own pixel art (part 21), the way the townsfolk are (`folk.ts`), but composed and
 * recoloured as the classic hero is (`heroFrames.ts`, `heroLook.ts`).
 *
 * - *Roles, not colours.* Every px of `heroArt.ts` says which of the look's eight colours it is (skin, hair, what is on
 *   the head, shirt, stripe, belt, below the belt, shoes) and at which slot: the role's outline, then its shades. The
 *   slot `HERO_BASE` is the look's colour itself; the others are mixed from it toward the dark or toward white
 *   (`HERO_MIX`, fitted to the drawing), the way `lookPalette` mixes the classic hero's shades. A colour left at the
 *   drawn one keeps the drawing's own shades (`HERO_DRAWN`), so `DRAWN_LOOK` is the hero as drawn. A dress is the skirt
 *   in the shirt's colours. The eyes and the open mouth are fixed.
 * - *Composed.* A frame is a body (torso and legs, per pose, facing and what is worn below: trousers, shorts, or the
 *   skirt over bare legs), with the head (hair and what is on it) set on its neck point, the hair that falls past the
 *   chin laid over the torso, and arms raised above the head (carry, get) laid over that. The parts are drawn once
 *   each: the walk's steps are pixel edits of the standing body, shorts and the skirt recipes over the trousers.
 * - *Frames.* Three-quarter front and back, mirrored for the other two facings, mapped from the classic sprite's name
 *   as `facingOf` maps the folk: stand, the walk's two steps, the swing, carrying (two), pushing. Facing the viewer
 *   only: holding up a find (`get`: the arms up, the mouth open), hurt (the eyes squeezed), the three falling frames
 *   (the standing front shrunk, as the classic does) and lying (it turned on its side, as the classic does).
 * - *Covered or not at all.* `heroArtCovers(shape)` says whether every part of a shape is drawn; a shape that is not
 *   is the classic hero, whole. So is a hero the studio has redrawn (`heroStudioEdited`).
 * - *The fight's poses.* `ART_EXTRA_POSES` (the swing chain, the finisher, the roll, the run, the breath, the charge,
 *   hurt from behind, the stagger: `heroPoses.ts`) are drawn front and back but never required: a body that is
 *   missing, or a four-way pose the art has never heard of, falls back to the swing or the stand
 *   (`extraFallback`). The roll's ball turns the head with it (`nr`: quarter turns about the neck point, lossless).
 */
import { BLADE_ART, BLADE_PAL, HERO_ARMS, HERO_BASE, HERO_BODIES, HERO_DRAWN, HERO_FIXED, HERO_HEADS, HERO_LETTERS, HERO_MIX, HERO_OVERS, type HeroPart, type HeroRole } from './heroArt'
import type { HeroPosePart } from './heroPoses'
import { mix } from '../heroColors'
import { DRAWN_LOOK, heroLookKey, type HeroLook } from '../heroLook'
import type { HeroShape } from '../heroFrames'
import { heroStudioEdited, heroStyle, makeCanvas, type SpriteTag } from '../sheet'

export type ArtFacing = 'front' | 'back'
/** The poses drawn front and back. */
export const ART_POSES = ['0', '1', '2', 'atk', 'carry_0', 'carry_1', 'push'] as const
/** The poses drawn facing the viewer only (`fall_*` and `dead` are made from the standing front). */
export const ART_FRONT_POSES = ['get', 'hurt'] as const
/**
 * The fight and movement poses (`heroPoses.ts`), drawn front and back like `ART_POSES` but not required: a shape that
 * lacks one is still covered, and the missing pose falls back (`extraFallback`) to the swing or to standing. Each has
 * its classic frames `hero_<down|up|side>_<pose>` (`heroFrames.ts`). `hurt` here is the four-way hurt (from behind
 * too); `hero_hurt` stays the front one. The engine does not ask for them yet (they wait for the fight's rework).
 */
export const ART_EXTRA_POSES = [
  'atk_wind', 'atk_back', 'atk_lunge', 'atk_land',
  'roll_0', 'roll_1', 'roll_2', 'roll_3',
  'run_0', 'run_1', 'run_2', 'run_3', 'run_4', 'run_5',
  'idle_1', 'charge', 'hurt', 'stagger',
  'idle_blink', 'idle_look', 'idle_ready', 'push_1', 'hop', 'dive', 'atk_up',
] as const
/**
 * What a four-way pose without a body is drawn as: an extra pose a shape lacks, or one the engine names that has no
 * art at all (a further hit frame): a swing as the swing, anything else standing. The required poses never fall back.
 */
export function extraFallback(pose: string): string {
  return pose.startsWith('atk') || pose === 'charge' ? 'atk' : '0'
}
const REQUIRED = new Set<string>(ART_POSES)
const REQUIRED_FRONT = new Set<string>(ART_FRONT_POSES)

const ROLES: HeroRole[] = ['hair', 'skin', 'head', 'top', 'stripe', 'belt', 'bottom', 'shoes']
const ROLE_KEY: Record<HeroRole, 'hairColor' | 'skin' | 'headColor' | 'top' | 'stripe' | 'belt' | 'bottomColor' | 'shoes'> = {
  hair: 'hairColor', skin: 'skin', head: 'headColor', top: 'top', stripe: 'stripe', belt: 'belt', bottom: 'bottomColor', shoes: 'shoes',
}
const ROLE_OF: Record<string, HeroRole> = {}
for (const r of ROLES) for (const ch of HERO_LETTERS[r]) ROLE_OF[ch] = r

/** A role's slots in a colour: the drawing's own when it is the drawn colour, else mixed from it. */
function slots(role: HeroRole, color: string, drawn: string): string[] {
  if (color.toLowerCase() === drawn.toLowerCase()) return [...HERO_DRAWN[role]]
  return HERO_MIX[role].map((m, i) => (i === HERO_BASE[role] || !m ? color : mix(color, m[0], m[1])))
}

/** Every letter's colour for a look. */
export function heroArtPalette(look: HeroLook): Record<string, string> {
  const pal: Record<string, string> = { ...HERO_FIXED }
  for (const r of ROLES) {
    // A dress is the skirt in the shirt's colours, slot for slot.
    const src: HeroRole = r === 'bottom' && look.bottom === 'dress' ? 'top' : r
    const cs = slots(src, look[ROLE_KEY[src]], DRAWN_LOOK[ROLE_KEY[src]])
    const letters = HERO_LETTERS[r]
    for (let i = 0; i < letters.length; i++) {
      const c = cs[Math.min(i, cs.length - 1)]
      if (c && i < HERO_DRAWN[r].length) pal[letters[i]!] = c
    }
  }
  return pal
}

/** The art's parts (`heroArt.ts`); a test may hand in fewer. */
export interface HeroParts {
  heads: Record<string, HeroPart>
  overs: Record<string, HeroPart>
  bodies: Record<string, HeroPosePart>
  arms: Record<string, HeroPart>
}
export const HERO_PARTS: HeroParts = { heads: HERO_HEADS, overs: HERO_OVERS, bodies: HERO_BODIES, arms: HERO_ARMS }

type Kind = 'trousers' | 'shorts' | 'skirt'
const kindOf = (s: HeroShape): Kind => (s.bottom === 'dress' ? 'skirt' : s.bottom)

/** Is every part of a shape drawn? (Otherwise the hero is the classic one, whole.) */
export function heroArtCovers(s: HeroShape, P: HeroParts = HERO_PARTS): boolean {
  const k = kindOf(s)
  for (const f of ['front', 'back'] as const) {
    if (!P.heads[`${s.hair}/${s.head}/${f}`]) return false
    for (const p of ART_POSES) if (!P.bodies[`${p}/${f}/${k}`]) return false
  }
  for (const p of ART_FRONT_POSES) if (!P.bodies[`${p}/front/${k}`]) return false
  return true
}

/** A frame as rows of letters, with its foot point (where the classic sprite's bottom centre lands, in its px). */
export interface ArtFrame { rows: string[]; ax: number; ay: number }

type Grid = { x0: number; y0: number; w: number; h: number; g: string[][] }
function grid(parts: Array<[HeroPart, number, number]>): Grid {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [p, ox, oy] of parts) {
    x0 = Math.min(x0, ox + p.x); y0 = Math.min(y0, oy + p.y)
    x1 = Math.max(x1, ox + p.x + (p.rows[0]?.length ?? 0)); y1 = Math.max(y1, oy + p.y + p.rows.length)
  }
  const w = x1 - x0
  const h = y1 - y0
  return { x0, y0, w, h, g: Array.from({ length: h }, () => Array<string>(w).fill('.')) }
}
function lay(G: Grid, p: HeroPart, ox: number, oy: number, rows = p.rows) {
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y]!
    for (let x = 0; x < r.length; x++) {
      const ch = r[x]!
      if (ch !== '.') G.g[oy + p.y + y - G.y0]![ox + p.x + x - G.x0] = ch
    }
  }
}

/**
 * The face as the pose has it: `hurt` (and `stagger`) squeezes the eyes shut and opens the mouth, `get` opens it in a
 * shout, `idle_blink` gently shuts the eyes without opening the mouth, `idle_look` shifts the gaze sideways, and
 * `idle_ready` narrows the eyes slightly for combat/Lens focus.
 */
function face(rows: readonly string[], pose: string): readonly string[] {
  // Staggered, the face is hurt's.
  if (pose === 'stagger') pose = 'hurt'
  if (pose !== 'hurt' && pose !== 'get' && pose !== 'idle_blink' && pose !== 'idle_look' && pose !== 'idle_ready') return rows
  const g = rows.map(r => r.split(''))
  const eyes: Array<[number, number]> = []
  g.forEach((r, y) => r.forEach((ch, x) => { if (ch === 'z') eyes.push([x, y]) }))
  if (!eyes.length) return rows
  const shade = HERO_LETTERS.skin[2]!
  const skin = HERO_LETTERS.skin[3]!
  const low = Math.max(...eyes.map(e => e[1]))
  const high = Math.min(...eyes.map(e => e[1]))
  const xs = [...new Set(eyes.map(e => e[0]))].sort((a, b) => a - b)
  const mid = Math.round((xs[0]! + xs[xs.length - 1]!) / 2)
  if (pose === 'idle_blink') {
    for (const [x, y] of eyes) g[y]![x] = skin
    for (const x of xs) g[low]![x] = 'z'
    return g.map(r => r.join(''))
  }
  if (pose === 'idle_look') {
    for (const [x, y] of eyes) g[y]![x] = skin
    for (const [x, y] of eyes) {
      const nx = x + 1
      if (g[y]?.[nx] && 'fghijz'.includes(g[y]![nx]!)) g[y]![nx] = 'z'
      else g[y]![x] = 'z'
    }
    return g.map(r => r.join(''))
  }
  if (pose === 'idle_ready') {
    // Focused determined gaze: lower upper eyelid by 1 px when eye is >= 2 px tall.
    if (low > high) {
      for (const [x, y] of eyes) if (y === high) g[y]![x] = shade
    }
    return g.map(r => r.join(''))
  }
  if (pose === 'hurt') {
    // Shut: each eye a short dark line on its lowest row, the rest of it skin in shade.
    for (const [x, y] of eyes) g[y]![x] = shade
    for (const x of xs) { g[low]![x] = 'z'; if (g[low]![x + 1] && 'fghij'.includes(g[low]![x + 1]!)) g[low]![x + 1] = 'z' }
  }
  // The open mouth, two rows under the eyes, between them.
  const my = low + 2
  for (const x of [mid, mid + 1]) {
    if (g[my]?.[x] && 'fghij'.includes(g[my]![x]!)) g[my]![x] = pose === 'hurt' ? 'z' : 'Z'
  }
  if (pose === 'get') for (const x of [mid, mid + 1]) if (g[my + 1]?.[x] && 'fghij'.includes(g[my + 1]![x]!)) g[my + 1]![x] = 'Z'
  return g.map(r => r.join(''))
}

/** A part turned `q` quarter turns clockwise about its origin (screen y grows down); lossless, no px resampled. */
function turned(p: HeroPart, q: number): HeroPart {
  let x = p.x, y = p.y, rows = [...p.rows]
  for (let i = 0; i < (((q % 4) + 4) % 4); i++) {
    const h = rows.length
    const w = rows[0]?.length ?? 0
    const next: string[] = []
    for (let c = 0; c < w; c++) { let r = ''; for (let k = h - 1; k >= 0; k--) r += rows[k]![c]!; next.push(r) }
    // (u, v) → (−v, u): the top left (x, y) of a w×h part lands at (−(y + h − 1), x).
    ;[x, y] = [-(y + h - 1), x]
    rows = next
  }
  return { x, y, rows }
}

/** Towelling robe and head-towel palette overlaid on the hero inside the Steamhouse (Art 2.14). */
const ROBE_TOWEL_SHADES: readonly string[] = ['#241c3c', '#b8b2d8', '#dcd8f4', '#fff4ff']
const ROBE_BELT_SHADES: readonly string[] = ['#1e3a78', '#3a6ae0', '#5a8cff']
const ROBE_EXTRA: Record<string, string> = {
  '0': '#241c3c', '1': '#b8b2d8', '2': '#dcd8f4', '3': '#fff4ff',
  '4': '#1e3a78', '5': '#3a6ae0', '6': '#5a8cff', '7': '#9ad7ff',
}
function robeArtPalette(base: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...base, ...ROBE_EXTRA }
  for (const r of ['top', 'stripe', 'bottom'] as const) {
    const letters = HERO_LETTERS[r]
    for (let i = 0; i < letters.length; i++) {
      if (i < HERO_DRAWN[r].length) out[letters[i]!] = ROBE_TOWEL_SHADES[Math.min(i, ROBE_TOWEL_SHADES.length - 1)]!
    }
  }
  const belt = HERO_LETTERS.belt
  for (let i = 0; i < belt.length; i++) {
    if (i < HERO_DRAWN.belt.length) out[belt[i]!] = ROBE_BELT_SHADES[Math.min(i, ROBE_BELT_SHADES.length - 1)]!
  }
  return out
}

/** Wrapped white towelling turban with side knot and blue band, anchored at the neck point. */
const ROBE_TOWEL: Record<ArtFacing, HeroPart> = {
  front: { x: -10, y: -22, rows: [
    '..........000000......',
    '.........03333220.....',
    '.....000033332210.....',
    '...003333333221100....',
    '..03333333322211120...',
    '.0333322233322111120..',
    '.0332211223322211120..',
    '03333222222222111110..',
    '0222222222111111110...',
    '0777777777666666660...',
    '.06666666655555550....',
    '..000000000000000.....',
  ] },
  back: { x: -9, y: -22, rows: [
    '......000000..........',
    '.....02233330.........',
    '.....012233330000.....',
    '....001122333333300...',
    '...02111222333333330..',
    '..0211112233322233330.',
    '..0211122233221122330.',
    '..01111122222222233330',
    '...0111111112222222220',
    '...0666666667777777770',
    '....05555555666666660.',
    '.....000000000000000..',
  ] },
}

/** Crossed bathrobe V-collar and knotted blue sash belt, anchored at the neck point. */
const ROBE_SASH: Record<ArtFacing, HeroPart> = {
  front: { x: -7, y: 0, rows: [
    '....0331.1330...',
    '.....0331330....',
    '......03230.....',
    '.......020......',
    '................',
    '................',
    '...04666666540..',
    '...04566665540..',
    '....044565440...',
    '.......0650.....',
    '.......0540.....',
  ] },
  back: { x: -5, y: 6, rows: [
    '..045566665540..',
    '..045556655540..',
    '...0444554440...',
  ] },
}

/** A drawn pose, facing front or back, in a shape (null: not drawn). An extra pose the shape lacks falls back. */
function composed(pose: string, f: ArtFacing, s: HeroShape, P: HeroParts, robe = false): ArtFrame | null {
  const rawPose = pose
  const bottom: Kind = robe ? 'skirt' : kindOf(s)
  let body: HeroPosePart | undefined = P.bodies[`${pose}/${f}/${bottom}`]
  if (!body && !REQUIRED.has(pose) && !(f === 'front' && REQUIRED_FRONT.has(pose))) {
    pose = extraFallback(pose)
    body = P.bodies[`${pose}/${f}/${bottom}`] ?? P.bodies[`0/${f}/${bottom}`]
  }
  let head = P.heads[`${s.hair}/${s.head}/${f}`]
  if (!body || !head) return null
  let over = P.overs[`${s.hair}/${s.head}/${f}`]
  // Over the head: the arms of the pose (the roll's ball: its knees and hands, per bottom).
  const arms = P.arms[`${pose}/${f}/${bottom}`] ?? P.arms[`${pose}/${f}`]
  const nx = body.nx ?? 0
  const ny = body.ny ?? 0
  let towel: HeroPart | undefined = robe ? ROBE_TOWEL[f] : undefined
  const sash: HeroPart | undefined = robe && !body.nr ? ROBE_SASH[f] : undefined
  if (body.nr) {
    head = turned({ ...head, rows: face(head.rows, rawPose) }, body.nr)
    if (over) over = turned(over, body.nr)
    if (towel) towel = turned(towel, body.nr)
  }
  const parts: Array<[HeroPart, number, number]> = [[body, 0, 0], [head, nx, ny]]
  if (over) parts.push([over, nx, ny])
  if (sash) parts.push([sash, nx, ny])
  if (towel) parts.push([towel, nx, ny])
  if (arms) parts.push([arms, 0, 0])
  const G = grid(parts)
  lay(G, body, 0, 0)
  lay(G, head, nx, ny, body.nr ? head.rows : face(head.rows, rawPose))
  if (over) lay(G, over, nx, ny)
  if (sash) lay(G, sash, nx, ny)
  if (towel) lay(G, towel, nx, ny)
  if (arms) lay(G, arms, 0, 0)
  return { rows: G.g.map(r => r.join('')), ax: -G.x0, ay: -G.y0 }
}

/** Nearest-neighbour shrink, as the classic falling frames: the figure scaled, centred on a row of a 2×-size frame. */
function shrunk(fr: ArtFrame, scale: number, cy: number): ArtFrame {
  const sw = fr.rows[0]!.length
  const sh = fr.rows.length
  const dw = Math.max(1, Math.round(sw * scale))
  const dh = Math.max(1, Math.round(sh * scale))
  const rows: string[] = []
  for (let y = 0; y < dh; y++) {
    let r = ''
    for (let x = 0; x < dw; x++) r += fr.rows[Math.floor((y + 0.5) / scale)]?.[Math.floor((x + 0.5) / scale)] ?? '.'
    rows.push(r)
  }
  // (The classic frame is 16 high with its foot point under the last row: a row cy of it is 2·cy here, from 32 up.)
  const top = Math.round(2 * cy - dh / 2)
  return { rows, ax: Math.round(fr.ax * scale), ay: 32 - top }
}

/** Turned on its side, the head to the right, lying on the ground (as the classic `hero_dead`). */
function lying(fr: ArtFrame): ArtFrame {
  const h = fr.rows.length
  const w = fr.rows[0]!.length
  const rows: string[] = []
  for (let x = 0; x < w; x++) {
    let r = ''
    for (let y = h - 1; y >= 0; y--) r += fr.rows[y]![x]!
    rows.push(r)
  }
  // Rotated clockwise: the feet are on the left. The classic frame's middle is 8 of its px (16 here) from them.
  let bottom = rows.length - 1
  while (bottom > 0 && !/[^.]/.test(rows[bottom]!)) bottom--
  const feet = h - fr.ay
  return { rows: rows.slice(0, bottom + 1), ax: feet + 16, ay: bottom + 1 }
}

/**
 * The frame for a classic hero sprite's name, mirrored or not, in a shape (null: no art for it). A frame of a pose
 * drawn both ways is the front or the back, mirrored, as `facingOf` maps the folk's four-way frames.
 */
export function heroArtFrame(name: string, flip: boolean, s: HeroShape, P: HeroParts = HERO_PARTS, robe = false): { frame: ArtFrame; flip: boolean } | null {
  const m = /^hero_(down|up|side)_(.+)$/.exec(name)
  if (m) {
    const pose = m[2]!
    // (Facing the viewer or away, a mirrored frame is the pose turned the other way: the chain's backhand.)
    const four = m[1] === 'down' ? { f: 'front' as const, flip } : m[1] === 'up' ? { f: 'back' as const, flip: !flip } : flip ? { f: 'back' as const, flip: false } : { f: 'front' as const, flip: true }
    const fr = composed(pose, four.f, s, P, robe)
    return fr ? { frame: fr, flip: four.flip } : null
  }
  if (name === 'hero_get' || name === 'hero_hurt') {
    const fr = composed(name.slice(5), 'front', s, P, robe)
    return fr ? { frame: fr, flip } : null
  }
  const stand = () => composed('0', 'front', s, P, robe)
  const fall = /^hero_fall_(\d)$/.exec(name)
  if (fall) {
    const st = stand()
    const i = Number(fall[1])
    return st ? { frame: shrunk(st, [0.75, 0.5, 0.25][i] ?? 0.25, [10, 11, 12][i] ?? 12), flip } : null
  }
  if (name === 'hero_dead') {
    const st = stand()
    return st ? { frame: lying(st), flip } : null
  }
  return null
}

/**
 * The art for a classic hero sprite in a shape, or null for the classic sprite: for every frame of a shape that is not
 * wholly drawn (never a drawn head on classic legs, nor a drawn walk with a classic swing).
 */
export function heroArtFor(name: string, flip: boolean, s: HeroShape, P: HeroParts = HERO_PARTS, robe = false): { frame: ArtFrame; flip: boolean } | null {
  return heroArtCovers(s, P) ? heroArtFrame(name, flip, s, P, robe) : null
}

/** Every frame name the art draws, for the lab and the tests. */
export const HERO_ART_NAMES: readonly string[] = [
  ...['down', 'up', 'side'].flatMap(d => [...ART_POSES, ...ART_EXTRA_POSES].map(p => `hero_${d}_${p}`)),
  'hero_get', 'hero_hurt', 'hero_fall_0', 'hero_fall_1', 'hero_fall_2', 'hero_dead',
]

type Canvas = HTMLCanvasElement
/** A frame as a canvas, with its foot point (as `folk.ts`'s `FolkPic`). */
export interface HeroPic { c: Canvas; ax: number; ay: number }

function paint(fr: ArtFrame, pal: Record<string, string>, flip: boolean, color?: string): HeroPic {
  const h = fr.rows.length
  const w = fr.rows[0]?.length ?? 0
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  const img = g.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const row = fr.rows[y]!
    for (let x = 0; x < w; x++) {
      const col = color ?? pal[row[x]!]
      if (row[x] === '.' || !col) continue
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

const pics = new Map<string, HeroPic | null>()
let picsLook = ''
let pal: Record<string, string> = {}
let robePal: Record<string, string> = {}

/**
 * The isometric picture for a classic hero sprite the painter is drawing (or its silhouette in a colour), in what the
 * hero wears now; null when the art has none for it: a shape not drawn, or a hero the studio has redrawn.
 */
export function heroPic(tag: SpriteTag, robe = false): HeroPic | null {
  if (tag.flipV || heroStudioEdited()) return null
  const look = heroStyle()
  const lk = heroLookKey(look)
  if (lk !== picsLook) { picsLook = lk; pics.clear(); pal = heroArtPalette(look); robePal = robeArtPalette(pal) }
  const key = `${robe ? 'R|' : ''}${tag.name}|${tag.flip ? 'f' : ''}|${tag.color ?? ''}`
  let p = pics.get(key)
  if (p === undefined) {
    const a = heroArtFor(tag.name, tag.flip, look, HERO_PARTS, robe)
    p = a ? paint(a.frame, robe ? robePal : pal, a.flip, tag.color) : null
    pics.set(key, p)
  }
  return p
}

const blades = new Map<string, HeroPic | null>()
/**
 * The blade the painter is drawing (`sword_*`, `sword2_*`, mirrored either way), at the art's density: twice the
 * classic sprite's size, so it lands exactly where the classic one does, its middle on the same point.
 */
export function bladePic(tag: SpriteTag): HeroPic | null {
  const key = `${tag.name}|${tag.flip ? 'f' : ''}|${tag.flipV ? 'v' : ''}|${tag.color ?? ''}`
  let p = blades.get(key)
  if (p === undefined) {
    const rows = BLADE_ART[tag.name]
    if (!rows) p = null
    else {
      const r = tag.flipV ? [...rows].reverse() : rows
      p = paint({ rows: [...r], ax: 0, ay: r.length }, BLADE_PAL, !!tag.flip, tag.color)
      p.ax = p.c.width / 2
    }
    blades.set(key, p)
  }
  return p
}
