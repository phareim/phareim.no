/**
 * The town library's three custom interactive pieces (drawn for both the
 * classic 8-bit view and the isometric 16-bit view):
 *
 * - `queueGlobe`: a large magical spinning Earth globe (real rotating continent
 *   map, drifting cloud layer, floating fluffy cloud puffs, brass meridian ring,
 *   orbiting cratered Moon passing cleanly behind and in front, and twinkling
 *   sparkles) leading directly to Carmen's Atlas (`#carmen`).
 * - `queueBookTable`: a 3×2 wooden library table with a big open illustrated
 *   book and four tiny animated animals (elephant, horse, giraffe, hamster)
 *   walking around on top of the tabletop, leading to Dyrewow.
 * - `queueLectern`: a carved oak & brass reading lectern with the luminous open
 *   field book of A Young Lady's Primer.
 */
import type { ExitSpot } from '../types'
import { TILE } from '../types'
import type { Emit } from './exits'
import type { Light } from './tiles'
import type { Item } from './wild'

type G = CanvasRenderingContext2D
const T = TILE

/** Heights (classic px above tile bottom) used by `drawExitLabels`. */
export const GLOBE_H = 44
export const BOOKTABLE_H = 34
export const LECTERN_H = 30

/** Isometric tabletop surface height (tiles): 0.5 scene px above `LIB_TABLE_TOP = 17` in `iso/libraryProps.ts`. */
const TABLE_Z = 17.5 / 32

const ANIMAL_PROP: Record<MiniAnimal, string> = {
  elephant: 'libEle',
  horse: 'libHorse',
  giraffe: 'libGiraffe',
  hamster: 'libHamster',
}

function r(g: G, c: string, x: number, y: number, w = 1, h = 1) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}

// ---------------------------------------------------------------------------
// 1. Magical spinning Earth globe (Carmen's Atlas)
// ---------------------------------------------------------------------------

/** 32×16 equirectangular pixel Earth ('.' ocean, 'g' green land, 'd' warm ochre/desert, 'i' polar ice). */
const EARTH_MAP: readonly string[] = [
  'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii',
  'iiiiiiiii...iiiii..iiiiiiiiiiiii',
  '..gggggg....iii....gggggggggg...',
  '...ggggggg........gggggggggggg..',
  '....gggggg........ggddggggggg...',
  '.....ddgg........ddddgggggg.....',
  '......gg.........ddddggg.g......',
  '.......ggg.......ggggg....g.....',
  '........gggg......gggg..........',
  '........gggg......ggd.....dd....',
  '.........ggg......gg.....dddd...',
  '.........gg...............dd....',
  '.........g......................',
  '................................',
  'iiiiiiiii.iiiiiiiiiiiiii.iiiiiii',
  'iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii',
]

/** 32×16 wispy drifting cloud layer over the spinning globe. */
const CLOUD_MAP: readonly string[] = [
  '................................',
  '..ccc.........cccc..............',
  '....cc....cc......cc.....ccc....',
  '.........ccc.............cc.....',
  '.ccc...........cccc.............',
  '..cc....cc......cc.....cccc.....',
  '.......cccc.............cc......',
  '....cc........ccc...............',
  '.............cc......ccc........',
  '..cccc..............cc....cc....',
  '...cc.....ccc............ccc....',
  '.........cc.....ccc.............',
  '....ccc..........cc.............',
  '......cc.....cccc.....cc........',
  '................................',
  '................................',
]

const GLOBE_R = 11.5
const TILT_C = Math.cos(0.32)
const TILT_S = Math.sin(0.32)
// Directional light from upper-left front.
const LIGHT_LEN = Math.hypot(-0.46, -0.44, 0.77)
const LX = -0.46 / LIGHT_LEN
const LY = -0.44 / LIGHT_LEN
const LZ = 0.77 / LIGHT_LEN

/** Classic wooden & brass pedestal under the globe. */
function drawGlobePedestal(g: G, cx: number, bottom: number) {
  r(g, 'rgba(8,4,20,0.45)', cx - 8, bottom - 2, 16, 3)
  // Carved mahogany foot
  r(g, '#0b0616', cx - 7, bottom - 5, 14, 5)
  r(g, '#5a3228', cx - 6, bottom - 4, 12, 3)
  r(g, '#8a5240', cx - 5, bottom - 4, 10, 1)
  r(g, '#ffd23f', cx - 5, bottom - 5, 10, 1)
  // Turned column
  r(g, '#0b0616', cx - 3, bottom - 12, 6, 7)
  r(g, '#6e3d4e', cx - 2, bottom - 12, 4, 7)
  r(g, '#9a5d6e', cx - 1, bottom - 12, 1, 7)
  // Brass cradle cup
  r(g, '#0b0616', cx - 5, bottom - 14, 10, 3)
  r(g, '#c4861c', cx - 4, bottom - 13, 8, 2)
  r(g, '#ffd23f', cx - 4, bottom - 14, 8, 1)
}

/** A tiny fluffy magical cloud puff floating beside the globe (solid pixels so iso alpha-test stays crisp). */
function drawCloudPuff(g: G, x: number, y: number, wide: boolean) {
  const w = wide ? 7 : 5
  r(g, '#9cb4e4', x, y + 1, w, 2)
  r(g, '#dce8ff', x + 1, y, w - 2, 2)
  if (wide) r(g, '#ffffff', x + 2, y - 1, 3, 2)
  else r(g, '#ffffff', x + 1, y - 1, 2, 1)
}

/** Small cratered silver-cream orbiting Moon with crisp pixel stardust trail. */
function drawOrbitMoon(g: G, mx: number, my: number, vx: number, vy: number, front: boolean) {
  // Subtle twinkling pixel trail behind the moon (solid pixels, no alpha dither)
  const tl = Math.hypot(vx, vy) || 1
  const tx = -vx / tl
  const ty = -vy / tl
  r(g, front ? '#bfefff' : '#6c8ab4', Math.round(mx + tx * 4), Math.round(my + ty * 4), 1, 1)
  r(g, front ? '#ffd23f' : '#7a729c', Math.round(mx + tx * 7), Math.round(my + ty * 7), 1, 1)
  // 5×5 cratered moon orb
  r(g, '#181230', mx - 2, my - 3, 5, 7)
  r(g, '#181230', mx - 3, my - 2, 7, 5)
  r(g, '#b8b4cc', mx - 2, my - 1, 5, 3)
  r(g, '#b8b4cc', mx - 1, my - 2, 3, 5)
  // Sunlit upper-left crescent
  r(g, '#f6f2dc', mx - 2, my - 1, 3, 3)
  r(g, '#f6f2dc', mx - 1, my - 2, 3, 3)
  r(g, '#ffffff', mx - 1, my - 2, 2, 2)
  // Tiny craters
  r(g, '#8d88a8', mx + 1, my, 1, 1)
  r(g, '#9e98b6', mx - 1, my + 1, 1, 1)
}

/** The magical spinning sphere, brass meridian, clouds, orbiting Moon & sparkles. */
function drawMagicalGlobe(g: G, cx: number, cy: number, t: number, reduced: boolean) {
  const tm = reduced ? 0.6 : t
  const bob = reduced ? 0 : Math.round(Math.sin(tm * 1.9) * 1.1)
  const gy = cy + bob
  const R = GLOBE_R
  const spin = tm * 0.58
  const cloudSpin = tm * 0.92

  // Orbiting Moon position (tilted 3D ellipse)
  const moonAng = tm * 0.9
  const moonCos = Math.cos(moonAng)
  const moonSin = Math.sin(moonAng)
  const mx = Math.round(cx + moonCos * (R + 7.5))
  const my = Math.round(gy - moonCos * 4.4 + moonSin * 4.6)
  const mvx = -moonSin * (R + 7.5)
  const mvy = moonSin * 4.4 + moonCos * 4.6
  const moonInFront = moonSin >= 0

  // Back cloud puff drifting behind upper-right
  const cBackX = Math.round(cx + 9 + Math.sin(tm * 0.7) * 3)
  const cBackY = Math.round(gy - 10 + Math.cos(tm * 0.9) * 1.5)
  drawCloudPuff(g, cBackX, cBackY, false)

  // Moon behind the globe on the far half of its orbit
  if (!moonInFront) drawOrbitMoon(g, mx, my, mvx, mvy, false)

  // Back brass meridian arc (upper-right / lower-left tilted axis)
  for (let a = -Math.PI * 0.62; a <= Math.PI * 0.52; a += 0.14) {
    const rx = Math.round(cx + Math.cos(a) * (R + 2.2))
    const ry = Math.round(gy + Math.sin(a) * (R + 2.2))
    r(g, '#c4861c', rx, ry, 1, 1)
  }

  // Dark outline behind the sphere
  const rOut = R + 1
  for (let dy = -Math.ceil(rOut); dy <= Math.ceil(rOut); dy++) {
    for (let dx = -Math.ceil(rOut); dx <= Math.ceil(rOut); dx++) {
      const d2 = dx * dx + dy * dy
      if (d2 <= rOut * rOut && d2 > R * R) r(g, '#0b0616', cx + dx, gy + dy)
    }
  }

  // Rotating 3D Earth sphere with continents, polar caps, clouds & Fresnel atmosphere
  const ri = Math.ceil(R)
  for (let dy = -ri; dy <= ri; dy++) {
    for (let dx = -ri; dx <= ri; dx++) {
      const r2 = dx * dx + dy * dy
      if (r2 > R * R) continue
      const ux = dx / R
      const uy = dy / R
      const uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy))
      // Axial tilt
      const tx = ux * TILT_C - uy * TILT_S
      const ty = ux * TILT_S + uy * TILT_C
      const lon = Math.atan2(tx, uz) + spin
      const lat = Math.asin(Math.max(-1, Math.min(1, ty)))
      const u = (((lon / (Math.PI * 2)) % 1) + 1) % 1
      const v = (lat / Math.PI) + 0.5
      const mu = Math.floor(u * 32) & 31
      const mv = Math.max(0, Math.min(15, Math.floor(v * 16)))
      const land = EARTH_MAP[mv]![mu]!

      // Faster-drifting cloud layer
      const cu = ((((lon - spin + cloudSpin) / (Math.PI * 2)) % 1) + 1) % 1
      const cloud = CLOUD_MAP[mv]![Math.floor(cu * 32) & 31] === 'c'

      const lit = ux * LX + uy * LY + uz * LZ
      const rim = uz < 0.36

      let col: string
      if (cloud && lit > -0.15) {
        col = lit > 0.45 ? '#ffffff' : lit > 0.1 ? '#d8e8ff' : '#8aa2cc'
      } else if (land === 'i') {
        col = lit > 0.45 ? '#ffffff' : lit > 0.05 ? '#d8ecff' : '#809ac0'
      } else if (land === 'g') {
        col = lit > 0.58 ? '#6ef094' : lit > 0.16 ? '#2fb86c' : lit > -0.18 ? '#1b7a4f' : '#104438'
      } else if (land === 'd') {
        col = lit > 0.58 ? '#ffe28a' : lit > 0.16 ? '#d9a44a' : lit > -0.18 ? '#94622e' : '#523420'
      } else {
        // Ocean with sunlit specular glint
        if (lit > 0.87) col = '#c4fbff'
        else if (lit > 0.55) col = '#2ea8e6'
        else if (lit > 0.14) col = '#1b6eb8'
        else if (lit > -0.2) col = '#134284'
        else col = '#0c2454'
      }

      // Magical atmospheric rim on the outer edge of the sphere
      if (rim && lit > -0.25 && !cloud) {
        col = lit > 0.35 ? '#7ef8ff' : '#32c8e8'
      }
      r(g, col, cx + dx, gy + dy)
    }
  }

  // Front brass meridian highlight + polar finial pin
  for (let a = -Math.PI * 0.48; a <= Math.PI * 0.48; a += 0.13) {
    const rx = Math.round(cx + Math.cos(a) * (R + 1.8))
    const ry = Math.round(gy + Math.sin(a) * (R + 1.8))
    r(g, a < 0.1 ? '#ffd23f' : '#c4861c', rx, ry, 1, 1)
  }
  // Top & bottom tilted brass pins
  const pxTop = Math.round(cx + TILT_S * (R + 2.5))
  const pyTop = Math.round(gy - TILT_C * (R + 2.5))
  r(g, '#0b0616', pxTop - 1, pyTop - 2, 3, 3)
  r(g, '#ffd23f', pxTop, pyTop - 1, 1, 2)
  r(g, '#fff1b0', pxTop, pyTop - 2, 1, 1)

  // Floating front magical clouds drifting lazily beside the globe
  const c1x = Math.round(cx - 16 + Math.sin(tm * 0.8 + 1.2) * 2.5)
  const c1y = Math.round(gy - 5 + Math.cos(tm * 1.1) * 1.8)
  drawCloudPuff(g, c1x, c1y, true)
  const c2x = Math.round(cx + 8 + Math.cos(tm * 0.65 + 2.1) * 2.5)
  const c2y = Math.round(gy + 6 + Math.sin(tm * 0.95) * 1.4)
  drawCloudPuff(g, c2x, c2y, true)

  // Orbiting Moon in front of the globe on the near half of its orbit
  if (moonInFront) drawOrbitMoon(g, mx, my, mvx, mvy, true)

  // Twinkling magical stardust motes floating gently around the globe
  for (let i = 0; i < 5; i++) {
    const ph = tm * (1.2 + i * 0.25) + i * 1.7
    const on = reduced ? i % 2 === 0 : Math.sin(ph * 2.3) > 0.15
    if (!on) continue
    const sx = Math.round(cx + Math.cos(i * 1.3 + tm * 0.4) * (R + 5 + (i % 3) * 2))
    const sy = Math.round(gy - 4 + Math.sin(i * 2.1 + tm * 0.5) * 10 - ((tm * 3 + i * 5) % 8))
    const col = i % 2 === 0 ? '#ffd23f' : '#7ef8ff'
    r(g, col, sx, sy, 1, 1)
    if (i === 0 || i === 3) {
      r(g, '#ffffff', sx, sy, 1, 1)
      r(g, col, sx - 1, sy, 1, 1); r(g, col, sx + 1, sy, 1, 1)
      r(g, col, sx, sy - 1, 1, 1); r(g, col, sx, sy + 1, 1, 1)
    }
  }
}

export function queueGlobe(
  g: G, e: ExitSpot, px: number, bottom: number, cy: number,
  t: number, reduced: boolean, items: Item[], lights: Light[], emit: Emit[],
) {
  const cy0 = Math.round(e.y * T - cy)
  const breathe = reduced ? 1 : 0.88 + 0.12 * Math.sin(t * 2.1)
  const moonAng = (reduced ? 0.6 : t) * 0.9
  items.push({
    x: e.x,
    y: e.y + 0.5,
    ay: e.y,
    big: true,
    props: [{ id: 'libGlobeBase' }],
    shade: { dx: 0, dy: 0, tall: 1.4, wide: 0.6, deep: 0.5 },
    bare: () => drawMagicalGlobe(g, px, cy0 - 21, t, reduced),
    draw: () => {
      drawGlobePedestal(g, px, bottom)
      drawMagicalGlobe(g, px, bottom - 26, t, reduced)
    },
  })
  emit.push({ x: px - 14, y: bottom - 40, w: 28, h: 28 })
  lights.push(
    { x: e.x, y: e.y - 0.8, r: 3.1, color: '#2ff3ff', a: 0.55 * breathe },
    { x: e.x, y: e.y + 0.4, r: 2.2, color: '#ffd23f', a: 0.4 * breathe },
    { x: e.x + Math.cos(moonAng) * 1.1, y: e.y - 0.8 + Math.sin(moonAng) * 0.5, r: 1.3, color: '#bfefff', a: 0.45 },
  )
}

// ---------------------------------------------------------------------------
// 2. Dyrewow table: big open illustrated book + tiny walking animals
// ---------------------------------------------------------------------------

/** Classic 8-bit 3×2 wooden library table (48×32 px). */
function drawClassicTable(g: G, cx: number, bottom: number) {
  const left = cx - 23
  const top = bottom - 30
  const w = 46
  const h = 23
  // Drop shadow on floor
  r(g, 'rgba(8,4,20,0.45)', left + 1, bottom - 2, w - 2, 3)
  // Back & front legs with brass feet
  for (const lx of [left + 2, left + w - 6]) {
    r(g, '#0b0616', lx, bottom - 10, 4, 10)
    r(g, '#5a3228', lx + 1, bottom - 9, 2, 7)
    r(g, '#8a5240', lx + 1, bottom - 9, 1, 7)
    r(g, '#ffd23f', lx + 1, bottom - 2, 2, 1)
  }
  // Tabletop outer outline & bevel
  r(g, '#0b0616', left, top, w, h + 3)
  // Front apron
  r(g, '#472536', left + 1, top + h, w - 2, 2)
  // Tabletop mahogany planks
  r(g, '#6e3d4e', left + 1, top + 1, w - 2, h - 1)
  r(g, '#9a5d6e', left + 1, top + 1, w - 2, 2)
  r(g, '#b8768a', left + 2, top + 1, w - 4, 1)
  // Subtle wood plank seams
  for (let py = top + 5; py < top + h - 2; py += 4) r(g, '#562d3d', left + 2, py, w - 4, 1)
  // Beveled front lip
  r(g, '#8e5566', left + 1, top + h - 2, w - 2, 2)
  r(g, '#b8768a', left + 2, top + h - 2, w - 4, 1)
}

/** Big open illustrated animal book resting open on the tabletop (curved pages + leather cover + sketches). */
function drawOpenBook(g: G, cx: number, cy: number, t: number, reduced: boolean) {
  const left = cx - 11
  const top = cy - 8
  // Leather hardcover base sticking cleanly past the arched pages
  r(g, '#0b0616', left - 1, top, 24, 10)
  r(g, '#7a283c', left, top + 1, 22, 8)
  r(g, '#ffd23f', left, top + 7, 2, 2)
  r(g, '#ffd23f', left + 20, top + 7, 2, 2)
  // Thick stacked cream parchment page edges along the bottom curve
  r(g, '#c8b48e', left + 1, top + 7, 9, 2)
  r(g, '#c8b48e', left + 12, top + 7, 9, 2)
  // Gracefully arched open pages (curving up from the center spine)
  r(g, '#0b0616', left + 1, top - 1, 9, 1)
  r(g, '#0b0616', left + 12, top - 1, 9, 1)
  r(g, '#f2e4c4', left + 1, top, 9, 7)
  r(g, '#fff7e6', left + 2, top, 7, 6)
  r(g, '#f2e4c4', left + 12, top, 9, 7)
  r(g, '#fff7e6', left + 13, top, 7, 6)
  // Center spine crease dipping softly down
  r(g, '#b09874', left + 10, top + 1, 2, 7)
  r(g, '#8a7254', left + 11, top + 1, 1, 7)
  // Left page: sketched green pasture + tiny chestnut animal + ink lines
  r(g, '#3fa86e', left + 3, top + 1, 5, 2)
  r(g, '#b86434', left + 4, top + 2, 3, 2)
  r(g, '#7a6852', left + 3, top + 5, 5, 1)
  // Right page: sketched blue water + golden creature + ink lines
  r(g, '#4a8ec8', left + 14, top + 1, 5, 2)
  r(g, '#e8a838', left + 15, top + 2, 3, 2)
  r(g, '#7a6852', left + 14, top + 5, 5, 1)
  // Gentle lamplight shimmer across the page
  if (!reduced && Math.sin(t * 2.4) > 0.4) r(g, '#ffffff', left + 14, top, 3, 1)
  // Crimson silk bookmark ribbon draping off the center spine
  r(g, '#d82854', left + 10, top + 7, 2, 4)
  r(g, '#ff5f8a', left + 10, top + 7, 1, 3)
}

type MiniAnimal = 'elephant' | 'horse' | 'giraffe' | 'hamster'

/** Paint one tiny animated tabletop animal (anchored at feet center (cx, cy)). */
function drawMiniAnimal(g: G, kind: MiniAnimal, cx: number, cy: number, flip: boolean, step: number) {
  g.save()
  g.translate(cx, cy)
  if (flip) g.scale(-1, 1)
  // Tiny solid shadow under feet (avoid low-alpha dither in iso shader)
  r(g, '#3a1e2e', -3, -1, 6, 1)
  switch (kind) {
    case 'elephant': {
      // Little grey elephant with raised curved trunk, big floppy ear, ivory tusk, 2-frame march
      const l1 = step ? 0 : 1
      const l2 = step ? 1 : 0
      // Outline
      r(g, '#0b0616', -5, -7, 10, 6)
      // Legs
      r(g, '#5a647a', -4, -2 + l1, 2, 2 - l1)
      r(g, '#5a647a', 0, -2 + l2, 2, 2 - l2)
      // Plump body & head
      r(g, '#8e9ab4', -4, -6, 8, 4)
      r(g, '#bcc6dc', -3, -6, 6, 2)
      // Big floppy ear
      r(g, '#6c7896', -1, -6, 2, 4)
      r(g, '#9aa8c4', -1, -6, 1, 2)
      // Eye
      r(g, '#0b0616', 2, -5, 1, 1)
      // Curved raised trunk + tiny ivory tusk
      r(g, '#0b0616', 4, -8, 3, 4)
      r(g, '#8e9ab4', 4, -6, 2, 2)
      r(g, '#bcc6dc', 5, -8, 1, 3)
      r(g, '#fff8e8', 4, -4, 2, 1)
      // Tiny tail
      r(g, '#5a647a', -5, -5, 1, 2)
      break
    }
    case 'horse': {
      // Little chestnut horse with dark mane, flowing tail, trotting legs
      const l1 = step ? 0 : 1
      const l2 = step ? 1 : 0
      // Legs
      r(g, '#5a2c14', -3, -3, 1, 3 - l1)
      r(g, '#5a2c14', -1, -3, 1, 3 - l2)
      r(g, '#5a2c14', 1, -3, 1, 3 - l2)
      r(g, '#5a2c14', 2, -3, 1, 3 - l1)
      // Body
      r(g, '#0b0616', -4, -7, 8, 5)
      r(g, '#b86434', -3, -6, 6, 3)
      r(g, '#df8a54', -2, -6, 4, 1)
      // Neck & head
      r(g, '#0b0616', 1, -10, 5, 5)
      r(g, '#b86434', 2, -9, 3, 4)
      r(g, '#df8a54', 3, -9, 2, 2)
      // Ear & eye
      r(g, '#b86434', 2, -10, 1, 1)
      r(g, '#0b0616', 4, -8, 1, 1)
      // Dark mane & swishing tail
      r(g, '#36180c', 1, -9, 1, 3)
      r(g, '#36180c', -5, -6 + l1, 2, 3)
      break
    }
    case 'giraffe': {
      // Little golden giraffe with long spotted neck & ossicones
      const l1 = step ? 0 : 1
      const l2 = step ? 1 : 0
      // Slender legs
      r(g, '#9e5420', -3, -3, 1, 3 - l1)
      r(g, '#9e5420', 1, -3, 1, 3 - l2)
      // Body
      r(g, '#0b0616', -4, -7, 7, 5)
      r(g, '#f2be48', -3, -6, 5, 3)
      r(g, '#9e5420', -2, -5, 1, 1); r(g, '#9e5420', 0, -6, 1, 1)
      // Long neck & head
      r(g, '#0b0616', 0, -12, 4, 6)
      r(g, '#f2be48', 1, -11, 2, 6)
      r(g, '#9e5420', 1, -9, 1, 1); r(g, '#9e5420', 2, -7, 1, 1)
      // Snout, eye & tiny horns
      r(g, '#f2be48', 2, -11, 2, 2)
      r(g, '#0b0616', 3, -11, 1, 1)
      r(g, '#9e5420', 1, -12, 1, 1); r(g, '#9e5420', 2, -12, 1, 1)
      // Tiny tail
      r(g, '#9e5420', -4, -5, 1, 2)
      break
    }
    case 'hamster': {
      // Plump golden-cream hamster waddling along the table rim
      const hop = step ? -1 : 0
      r(g, '#0b0616', -3, -5 + hop, 7, 5)
      r(g, '#f0b858', -2, -4 + hop, 5, 3)
      r(g, '#fff2d6', -1, -2 + hop, 4, 1)
      // Rosy little ear & pink nose
      r(g, '#ff7ea8', 0, -5 + hop, 1, 1)
      r(g, '#ff7ea8', 3, -3 + hop, 1, 1)
      // Shiny dark eye
      r(g, '#0b0616', 2, -4 + hop, 1, 1)
      // Tiny paws
      r(g, '#ff9ab8', -2 + step, -1, 1, 1)
      r(g, '#ff9ab8', 1 - step, -1, 1, 1)
      break
    }
  }
  g.restore()
}

export function queueBookTable(
  g: G, e: ExitSpot, px: number, bottom: number, cx: number, cy: number,
  t: number, reduced: boolean, items: Item[], lights: Light[], emit: Emit[],
) {
  const tm = reduced ? 0.5 : t
  // Table center in tiles: exit is at center-front tile (13.5, 4.5), table covers 3×2 cols 12..14 rows 3..4 -> center (13.5, 4.0)
  const tcx = e.x
  const tcy = e.y - 0.5

  // 1. The 3×2 wooden library table (classic 8-bit wood table; 6 seamless 3D solid tiles in iso view)
  items.push({
    x: e.x,
    y: e.y + 0.5,
    ay: e.y,
    foot: 0.5,
    big: true,
    props: [
      { id: 'libTableNW', dx: -1, dy: -1 },
      { id: 'libTableN', dx: 0, dy: -1 },
      { id: 'libTableNE', dx: 1, dy: -1 },
      { id: 'libTableSW', dx: -1, dy: 0 },
      { id: 'libTableS', dx: 0, dy: 0 },
      { id: 'libTableSE', dx: 1, dy: 0 },
    ],
    shade: { dx: 0, dy: -0.5, tall: 0.7, wide: 1.45, deep: 0.95 },
    draw: () => drawClassicTable(g, px, bottom),
  })

  // Helper to sort tabletop items in classic view: always above the table (e.y + 0.5), ordered by their tabletop y.
  const sortOnTable = (wy: number) => e.y + 0.52 + (wy - (tcy - 1)) * 0.02

  // (On the table: a view that stands things up as cards stands these on the table's own, in front of its picture, and
  // not on the floor behind it.)
  const onTable = { ay: e.y, foot: 0.51, tile: true }

  // 2. The giant open illustrated animal book on the center of the tabletop
  const bookX = tcx
  const bookY = tcy - 0.04
  const bpx = Math.round(bookX * T - cx)
  const bpy = Math.round(bookY * T - cy)
  items.push({
    x: bookX,
    y: sortOnTable(bookY),
    ...onTable,
    big: true,
    props: [{ id: 'libAnimalBook', z: TABLE_Z }],
    draw: () => drawOpenBook(g, bpx, bpy - 8, t, reduced),
  })

  // 3. Tiny animated 3D animals strolling around the open book on the tabletop!
  const animals: Array<{ kind: MiniAnimal; x: number; y: number; vx: number; vy: number; speed: number }> = [
    // Little elephant strolling a stately clockwise outer loop
    (() => {
      const a = tm * 0.42
      return { kind: 'elephant', x: tcx + Math.cos(a) * 1.08, y: tcy + 0.02 + Math.sin(a) * 0.62, vx: -Math.sin(a) * 1.08, vy: Math.cos(a) * 0.62, speed: 3.2 }
    })(),
    // Little horse trotting briskly the other way
    (() => {
      const a = -tm * 0.64 + 2.85
      return { kind: 'horse', x: tcx + Math.cos(a) * 1.05, y: tcy + 0.05 + Math.sin(a) * 0.60, vx: Math.sin(a) * 1.05, vy: -Math.cos(a) * 0.60, speed: 5.2 }
    })(),
    // Little giraffe wandering calmly along the outer rim
    (() => {
      const a = tm * 0.46 + 4.15
      return { kind: 'giraffe', x: tcx + Math.cos(a) * 1.13, y: tcy - 0.02 + Math.sin(a) * 0.62, vx: -Math.sin(a) * 1.13, vy: Math.cos(a) * 0.62, speed: 3.6 }
    })(),
    // Little golden hamster scurrying cheerfully along the front edge of the table
    (() => {
      const u = tm * 0.62
      return { kind: 'hamster', x: tcx + Math.sin(u) * 0.94, y: tcy + 0.56 + Math.sin(u * 2) * 0.08, vx: Math.cos(u) * 0.94, vy: Math.cos(u * 2) * 0.16, speed: 6.5 }
    })(),
  ]

  for (const a of animals) {
    const apx = Math.round(a.x * T - cx)
    const apy = Math.round(a.y * T - cy)
    const step = reduced ? 0 : Math.floor(tm * a.speed) % 2
    const flipClassic = a.vx < 0
    const dir = ((Math.round(Math.atan2(a.vy, a.vx) / (Math.PI / 2)) % 4) + 4) % 4
    items.push({
      x: a.x,
      y: sortOnTable(a.y),
      ...onTable,
      props: [{ id: `${ANIMAL_PROP[a.kind]}_${dir}_${step}`, z: TABLE_Z }],
      draw: () => drawMiniAnimal(g, a.kind, apx, apy - 8, flipClassic, step),
    })
  }

  emit.push({ x: bpx - 10, y: bpy - 17, w: 20, h: 10 })
  lights.push(
    { x: tcx, y: tcy + 0.3, r: 2.8, color: '#fff1b0', a: 0.32 },
    { x: tcx, y: tcy + 0.9, r: 2.3, color: '#ffb13f', a: 0.28 },
  )
}

// ---------------------------------------------------------------------------
// 3. A Young Lady's Primer reading lectern
// ---------------------------------------------------------------------------

function drawClassicLecternBase(g: G, cx: number, bottom: number) {
  r(g, 'rgba(8,4,20,0.45)', cx - 7, bottom - 2, 14, 3)
  // Base foot & brass trim
  r(g, '#0b0616', cx - 6, bottom - 5, 12, 5)
  r(g, '#5a3228', cx - 5, bottom - 4, 10, 3)
  r(g, '#ffd23f', cx - 4, bottom - 5, 8, 1)
  // Pedestal post & little middle book shelf
  r(g, '#0b0616', cx - 3, bottom - 15, 6, 10)
  r(g, '#6e3d4e', cx - 2, bottom - 15, 4, 10)
  r(g, '#9a5d6e', cx - 1, bottom - 15, 1, 10)
  r(g, '#0b0616', cx - 5, bottom - 10, 10, 3)
  r(g, '#8a5240', cx - 4, bottom - 9, 8, 1)
  // Sloped oak desk
  r(g, '#0b0616', cx - 9, bottom - 23, 18, 10)
  r(g, '#6e3d4e', cx - 8, bottom - 22, 16, 8)
  r(g, '#9a5d6e', cx - 8, bottom - 22, 16, 2)
  r(g, '#ffd23f', cx - 8, bottom - 15, 16, 1)
}

/** Luminous gilded linen Primer folio open on the lectern + drifting golden motes. */
function drawPrimerFolio(g: G, cx: number, cy: number, t: number, reduced: boolean) {
  const left = cx - 7
  const top = cy - 7
  // Linen & gold binding
  r(g, '#0b0616', left - 1, top - 1, 16, 10)
  r(g, '#285a64', left, top, 14, 8)
  r(g, '#ffd23f', left, top, 14, 1)
  r(g, '#ffd23f', left, top + 7, 14, 1)
  // Glowing cream parchment pages
  r(g, '#fff6df', left + 1, top + 1, 5, 6)
  r(g, '#fff6df', left + 8, top + 1, 5, 6)
  r(g, '#b89e78', left + 6, top + 1, 2, 6)
  // Tiny illustrated gold sun & teal compass sketches on the pages
  r(g, '#ffd23f', left + 2, top + 2, 3, 2)
  r(g, '#c4861c', left + 2, top + 5, 3, 1)
  r(g, '#2ff3ff', left + 9, top + 2, 3, 2)
  r(g, '#a64d79', left + 9, top + 5, 3, 1)
  // Crimson ribbon
  r(g, '#ff3b5c', left + 6, top + 7, 1, 3)
  // Floating golden sparkle motes rising softly off the pages
  for (let i = 0; i < 3; i++) {
    const ph = (reduced ? 0.3 : t) * 1.1 + i * 2.1
    const rise = reduced ? i * 2 : ((t * 4 + i * 4) % 9)
    const mx = Math.round(cx - 4 + i * 4 + Math.sin(ph) * 1.5)
    const my = Math.round(top - 2 - rise)
    r(g, i === 1 ? '#fff1b0' : '#ffd23f', mx, my, 1, 1)
  }
}

/** Gentle golden & cyan sparkles rising off the 3D illuminated Primer lectern in isometric view. */
function drawPrimerSparkles(g: G, cx: number, cy: number, t: number, reduced: boolean) {
  for (let i = 0; i < 4; i++) {
    const ph = (reduced ? 0.35 : t) * 1.15 + i * 1.7
    const rise = reduced ? i * 2 : ((t * 4.2 + i * 3.5) % 10)
    const mx = Math.round(cx - 5 + i * 3.4 + Math.sin(ph) * 1.6)
    const my = Math.round(cy - 14 - rise)
    const col = i === 2 ? '#7ef8ff' : i === 1 ? '#fff1b0' : '#ffd23f'
    r(g, col, mx, my, 1, 1)
  }
}

export function queueLectern(
  g: G, e: ExitSpot, px: number, bottom: number, cy: number,
  t: number, reduced: boolean, items: Item[], lights: Light[], emit: Emit[],
) {
  const cy0 = Math.round(e.y * T - cy)
  const glow = reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 2.5)
  items.push({
    x: e.x,
    y: e.y + 0.5,
    ay: e.y,
    props: [{ id: 'libLectern' }],
    shade: { dx: 0, dy: 0, tall: 1.05, wide: 0.5, deep: 0.4 },
    bare: () => drawPrimerSparkles(g, px, cy0 - 6, t, reduced),
    draw: () => {
      drawClassicLecternBase(g, px, bottom)
      drawPrimerFolio(g, px, bottom - 18, t, reduced)
    },
  })
  emit.push({ x: px - 7, y: bottom - 26, w: 14, h: 10 })
  lights.push(
    { x: e.x, y: e.y - 0.4, r: 2.4, color: '#ffd23f', a: 0.36 * glow },
    { x: e.x, y: e.y + 0.6, r: 2.0, color: '#fff1b0', a: 0.26 * glow },
  )
}
