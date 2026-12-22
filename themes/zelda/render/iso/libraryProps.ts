/**
 * The town library's custom 3D standing pieces for the isometric 16-bit view
 * (packed into `props.ts`'s atlas):
 *
 * - `libGlobeBase`: mahogany & brass pedestal for Carmen's Atlas spinning globe;
 * - `libLectern`: carved oak & brass sloped reading lectern holding a true 3D
 *   curved illuminated open book for A Young Lady's Primer (with stacked books
 *   on the lower shelf and a crimson silk ribbon draping over the brass ledge);
 * - `libTableNW..SE`: seamless 3×2 carved wooden library table with aligned oak
 *   planks, inlaid brass trim, woven emerald-teal table runner, and turned legs;
 * - `libAnimalBook`: giant 3D burgundy-bound open illustrated animal picture
 *   book resting on the table runner for Dyrewow;
 * - `libEasel` / `libPaints`: the magic sketchbook's painter's easel with its
 *   lamp on an arm, and the pots, brushes and splashes of paint round its feet
 *   (the page itself is painted live over it: `render/sketchbook.ts`);
 * - `libEle` / `libHorse` / `libGiraffe` / `libHamster` (4 facing directions ×
 *   2 walk-cycle frames each, packed into a compact 32×32 strip): true 3D
 *   miniature storybook animals strolling around the open book on the tabletop.
 *
 * Pure: no canvas, no DOM.
 */
import type { ArchSide, MatName, Pick, RichSolids as Solids } from './props'

/** How high the library's reading table top lies, in scene px (matched by `render/library.ts`). */
export const LIB_TABLE_TOP = 17

export type LibraryPropKind =
  | 'libGlobeBase'
  | 'libLectern'
  | 'libAnimalBook'
  | 'libEasel' | 'libPaints'
  | 'libTableNW' | 'libTableN' | 'libTableNE'
  | 'libTableSW' | 'libTableS' | 'libTableSE'

export type AnimalPrefix = 'libEle' | 'libHorse' | 'libGiraffe' | 'libHamster'
export type AnimalDir = 0 | 1 | 2 | 3
export type AnimalStep = 0 | 1
export type LibraryMiniKind = `${AnimalPrefix}_${AnimalDir}_${AnimalStep}`

export const LIBRARY_PROP_KINDS: readonly LibraryPropKind[] = [
  'libGlobeBase',
  'libLectern',
  'libAnimalBook',
  'libEasel', 'libPaints',
  'libTableNW', 'libTableN', 'libTableNE',
  'libTableSW', 'libTableS', 'libTableSE',
]

const ANIMAL_PREFIXES: readonly AnimalPrefix[] = ['libEle', 'libHorse', 'libGiraffe', 'libHamster']
const DIRS: readonly AnimalDir[] = [0, 1, 2, 3]
const STEPS: readonly AnimalStep[] = [0, 1]

export const LIBRARY_MINI_KINDS: readonly LibraryMiniKind[] = ANIMAL_PREFIXES.flatMap(p =>
  DIRS.flatMap(d => STEPS.map(s => `${p}_${d}_${s}` as LibraryMiniKind)),
)

// ---------------------------------------------------------------------------
// 1. Globe pedestal (Carmen's Atlas)
// ---------------------------------------------------------------------------

/** Ornate mahogany & brass floor pedestal that holds the Library's magical spinning globe. */
function libGlobeBase(b: Solids) {
  b.box(-10.5, -10.5, 0, 10.5, 10.5, 2.4, (x, y, z, _nx, _ny, nz) =>
    (nz > 0.5 && (Math.abs(x) > 8.6 || Math.abs(y) > 8.6) ? 'gold' : z < 1.2 ? 'wood' : 'chestWood'))
  b.post(0, 0, 2.4, 4.6, 8.2, 'gold')
  b.post(0, 0, 4.6, 13.5, 4.2, 'wood')
  b.ball(0, 0, 9.2, 5.5, 5.5, 2.3, 'chestWood')
  b.post(0, 0, 13.5, 15.6, 6.4, 'gold')
  b.post(0, 0, 15.6, 17.5, 8.2, (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.hypot(x, y) < 6.2 ? 'dark' : 'gold'))
}

// ---------------------------------------------------------------------------
// 2. A Young Lady's Primer — Carved 3D sloped lectern + illuminated open book
// ---------------------------------------------------------------------------

const LECTERN_PITCH = 0.44 // ~25° slope facing the reader (+y)

function libLectern(b: Solids) {
  // Tiered mahogany plinth with antique brass corner feet & carved bevel
  b.box(-10.5, -9.2, 0, 10.5, 9.2, 2.4, (x, y, z, _nx, _ny, nz) => {
    if (z < 1.5 && Math.abs(x) > 8.4 && Math.abs(y) > 7.2) return 'antiqueGold'
    if (nz > 0.5 && (Math.abs(x) > 9.1 || Math.abs(y) > 7.8)) return 'lip'
    return z < 1.2 ? 'wood' : 'chestWood'
  })
  b.box(-7.2, -6.2, 2.4, 7.2, 6.2, 4.3, (x, y, z, _nx, _ny, nz) =>
    (nz > 0.5 && (Math.abs(x) > 5.8 || Math.abs(y) > 4.8) ? 'antiqueGold' : z > 3.6 ? 'antiqueGold' : 'wood'))

  // Fluted turned pedestal pillar with antique brass collars
  b.post(0, 0, 4.3, 20.5, 3.6, (_x, _y, z) => ((z > 5.8 && z < 7.2) || (z > 18.2 && z < 19.6) ? 'antiqueGold' : 'wood'))
  b.ball(0, 0, 9.2, 4.8, 4.8, 1.8, 'chestWood')

  // Mid-level shelf holding a cosy stack of three bound books
  b.box(-8.6, -6.4, 11.8, 8.6, 6.4, 13.4, (_x, y, z, _nx, _ny, nz) =>
    (nz < 0.5 && y > 5.8 && z > 12.2 ? 'antiqueGold' : 'chestWood'))
  // Bottom burgundy volume
  b.box(-7.2, -4.4, 13.4, 0.8, 4.0, 15.2, (x, y, z, nx, _ny, nz) => {
    if (nx > 0.5 && z > 13.8 && z < 14.8) return 'pageEdge'
    if (nz > 0.5 && (Math.abs(x + 3.2) > 3.2 || Math.abs(y) > 3.4)) return 'antiqueGold'
    return 'crimsonCover'
  })
  // Angled emerald-teal volume resting atop it
  b.obox(-3.0, -0.3, 16.0, 3.2, 3.5, 0.8, 0.22, 0, (u, _v, w, nx, _ny, nz) => {
    if (nx > 0.5 && Math.abs(w) < 0.5) return 'pageEdge'
    if (nz > 0.5 && Math.abs(u) < 0.5) return 'antiqueGold'
    return 'tealCover'
  })
  // Small resting bound notebook on the right side of the shelf
  b.box(2.0, -3.4, 13.4, 6.8, 3.4, 14.9, (_x, _y, z, nx, _ny, nz) =>
    (nx > 0.5 && z > 13.7 && z < 14.6 ? 'pageEdge' : nz > 0.5 ? 'parchment' : 'antiqueGold'))

  // Carved wooden brackets supporting the sloped reading desk
  b.cap(-4.2, -1.8, 17.5, -9.2, -4.4, 22.8, 1.5, 1.3, 'chestWood')
  b.cap(4.2, -1.8, 17.5, 9.2, -4.4, 22.8, 1.5, 1.3, 'chestWood')
  b.cap(0, 2.2, 17.0, 0, 6.2, 19.6, 1.7, 1.3, 'chestWood')

  // Truly sloped oak & brass reading desk (25° pitch toward the reader)
  const cp = Math.cos(LECTERN_PITCH), sp = Math.sin(LECTERN_PITCH)
  const deskY = 0, deskZ = 23.0
  b.obox(0, deskY, deskZ, 13.8, 10.2, 1.3, 0, LECTERN_PITCH, (u, v, _w, _nx, _ny, nz) => {
    if (nz > 0.5) {
      if (Math.abs(u) > 11.4 && Math.abs(v) > 7.8) return 'antiqueGold'
      if (Math.abs(u) > 12.1 || Math.abs(v) > 8.6) return 'lip'
      return 'chestWood'
    }
    return 'wood'
  })
  // Antique brass book-stop ledge + twin end finials along the lower front lip
  const ledgeV = 9.2, ledgeW = 1.9
  const ledgeY = deskY + ledgeV * cp + ledgeW * sp
  const ledgeZ = deskZ - ledgeV * sp + ledgeW * cp
  b.obox(0, ledgeY, ledgeZ, 13.4, 0.9, 1.35, 0, LECTERN_PITCH, 'antiqueGold')
  b.ball(-13.4, ledgeY, ledgeZ, 1.25, 1.25, 1.25, 'antiqueGold')
  b.ball(13.4, ledgeY, ledgeZ, 1.25, 1.25, 1.25, 'antiqueGold')

  // --- The Open Primer Book resting flush on the 25° sloped desk ---
  const bookV = -0.6, coverW = 1.9
  const covY = deskY + bookV * cp + coverW * sp
  const covZ = deskZ - bookV * sp + coverW * cp
  // Gilded deep emerald-teal leather hardcover boards
  b.obox(0, covY, covZ, 11.6, 8.2, 0.75, 0, LECTERN_PITCH, (u, v, _w, _nx, _ny, nz) => {
    if (Math.abs(u) < 0.9) return 'antiqueGold'
    if (nz > 0.5 && Math.abs(u) > 8.8 && Math.abs(v) > 5.8) return 'antiqueGold'
    if (nz > 0.5 && (Math.abs(u) > 10.8 || Math.abs(v) > 7.4)) return 'antiqueGold'
    return 'tealCover'
  })

  // True 3D arched cream parchment pages with crisp illuminated Primer spreads
  const pageW = 2.65
  const pageY = deskY + bookV * cp + pageW * sp
  const pageZ = deskZ - bookV * sp + pageW * cp
  b.archPage(0, pageY, pageZ, 10.7, 7.4, 2.3, 2.6, LECTERN_PITCH, (u, v, w, side: ArchSide): MatName => {
    if (side !== 'top') {
      return Math.floor(w * 2.2) % 2 === 0 ? 'pageEdge' : 'parchment'
    }
    // Deep center spine crease
    if (Math.abs(u) < 0.9) return 'ink'
    if (Math.abs(u) < 1.35) return 'pageEdge'
    const au = Math.abs(u)
    // Crisp antique-gold illuminated frame on each page
    if ((au > 9.6 && au < 10.2 && Math.abs(v) < 6.7) || (au > 1.5 && au < 10.2 && Math.abs(v) > 6.0 && Math.abs(v) < 6.7)) return 'antiqueGold'
    if (u < 0) {
      // Left page: rich crimson-rimmed golden sun medallion + bold ink calligraphy lines
      const d = Math.hypot(u + 5.6, v + 2.1)
      if (d < 1.35) return 'gold'
      if (d < 2.2) return 'horseCoat'
      if (d < 2.75 && (Math.abs(u + 5.6) < 0.65 || Math.abs(v + 2.1) < 0.65)) return 'crimsonCover'
      if (v > 1.2 && v < 5.5 && u > -9.1 && u < -2.0 && Math.floor((v - 1.2) * 0.95) % 2 === 0 && ((v - 1.2) * 0.95) % 1 < 0.5) {
        return u < -7.6 && v < 2.5 ? 'crimsonCover' : 'ink'
      }
    } else {
      // Right page: luminous teal & cyan compass-star emblem + ink & rubricated script lines
      const dx = Math.abs(u - 5.6), dy = Math.abs(v + 2.1)
      if (dx + dy < 1.65) return 'glassCyan'
      if (Math.abs(Math.hypot(dx, dy) - 2.3) < 0.65) return 'tealCover'
      if (v > 1.2 && v < 5.5 && u > 2.0 && u < 9.1 && Math.floor((v - 1.2) * 0.95) % 2 === 0 && ((v - 1.2) * 0.95) % 1 < 0.5) {
        return u < 3.4 && v < 2.5 ? 'antiqueGold' : 'ink'
      }
    }
    return 'parchment'
  })

  // Crimson silk bookmark ribbon emerging from spine valley, draping over brass ledge & hanging down front
  const rib0Y = pageY + 6.8 * cp + 1.4 * sp
  const rib0Z = pageZ - 6.8 * sp + 1.4 * cp
  const rib1Y = ledgeY + 0.9
  const rib1Z = ledgeZ + 0.8
  b.cap(0, rib0Y, rib0Z, 0.3, rib1Y, rib1Z, 0.85, 0.85, 'crimsonCover')
  b.cap(0.3, rib1Y, rib1Z, 0.6, rib1Y + 0.7, rib1Z - 5.2, 0.85, 0.75, 'velvet')
  b.ball(0.6, rib1Y + 0.7, rib1Z - 5.6, 0.9, 0.8, 0.8, 'antiqueGold')
}

// ---------------------------------------------------------------------------
// 3. Dyrewow — Seamless 3×2 carved library table + giant 3D open animal book
// ---------------------------------------------------------------------------

/**
 * One tile of the Library's 3×2 carved wooden animal-book table.
 * Inner faces (`!east`, `!south`) are omitted while extending inner planes by
 * 0.25 px so the six tiles fuse into one seamless slab with zero hairline cracks.
 */
function libTable(b: Solids, west: boolean, east: boolean, north: boolean, south: boolean) {
  const x0 = west ? -13 : -16.25
  const x1 = east ? 13 : 16.25
  const y0 = north ? -12 : -16.25
  const y1 = south ? 12 : 16.25
  const H = LIB_TABLE_TOP
  const open = { east: !east, south: !south }
  const isMid = !west && !east

  // Tabletop slab with aligned 8-px planks, carved border, and lush woven forest-emerald table runner
  b.box(x0, y0, H - 3.2, x1, y1, H, (x, y, z, _nx, _ny, nz): MatName => {
    if (nz > 0.5) {
      // Cozy woven emerald-felt & antique-gold table runner down the middle columns
      if (isMid && Math.abs(x) < 11.4) {
        if (Math.abs(x) > 9.6) return 'antiqueGold'
        if ((north && y < y0 + 2.2) || (south && y > y1 - 2.2)) return 'antiqueGold'
        return 'runner'
      }
      const outer = (west && x < x0 + 2.0) || (east && x > x1 - 2.0) || (north && y < y0 + 2.0) || (south && y > y1 - 2.0)
      if (outer) return 'lip'
      const groove = (west && x < x0 + 3.0) || (east && x > x1 - 3.0) || (north && y < y0 + 3.0) || (south && y > y1 - 3.0)
      if (groove) return 'wood'
      // 8-px planks divide 32 cleanly so seams align across north & south tiles
      return Math.abs(((y % 8) + 8) % 8 - 4) > 3.55 ? 'wood' : 'chestWood'
    }
    // Runner overhanging the south table lip
    if (isMid && south && Math.abs(x) < 11.4) return Math.abs(x) > 9.6 ? 'antiqueGold' : 'runner'
    if (z > H - 1.3) return 'lip'
    return 'wood'
  }, open)

  // Recessed panelled apron under the slab
  const ax0 = west ? x0 + 2.2 : -16.25
  const ax1 = east ? x1 - 2.2 : 16.25
  const ay0 = north ? y0 + 2.2 : -16.25
  const ay1 = south ? y1 - 2.2 : 16.25
  b.box(ax0, ay0, H - 6.6, ax1, ay1, H - 3.2, (x, _y, z, _nx, ny): MatName => {
    if (isMid && south && ny > 0.5 && Math.abs(x) < 11.4 && z > H - 6.2) {
      if (z < H - 5.2 || Math.abs(x) > 9.6) return 'antiqueGold'
      return 'runner'
    }
    if (z < H - 5.8) return 'lip'
    return 'wood'
  }, open)

  // Turned tapered legs with decorative carved knee ring and brass sabot feet at the 4 outer corners
  const leg = (lx: number, ly: number) => {
    b.post(lx, ly, 0, 2.2, 2.1, 'antiqueGold')
    b.post(lx, ly, 2.2, H - 5.5, 1.9, 'chestWood')
    b.ball(lx, ly, 7.6, 2.5, 2.5, 1.5, 'wood')
    b.post(lx, ly, H - 7.5, H - 5.5, 2.3, 'lip')
  }
  if (west && north) leg(x0 + 3.6, y0 + 3.6)
  if (east && north) leg(x1 - 3.6, y0 + 3.6)
  if (west && south) leg(x0 + 3.6, y1 - 3.6)
  if (east && south) leg(x1 - 3.6, y1 - 3.6)
}

/** Giant 3D burgundy-bound open illustrated animal picture book resting on top of the Dyrewow table. */
function libAnimalBook(b: Solids) {
  // Thick burgundy leather hardcover with antique brass corner clasps & gilded spine
  b.box(-19.5, -12.0, 0, 19.5, 12.0, 1.8, (x, y, z, _nx, _ny, nz): MatName => {
    if (Math.abs(x) < 1.1) return 'antiqueGold'
    if (Math.abs(x) > 15.8 && Math.abs(y) > 8.6) return 'antiqueGold'
    if (nz > 0.5 && (Math.abs(x) > 18.4 || Math.abs(y) > 11.0)) return 'antiqueGold'
    return z < 0.7 ? 'wood' : 'crimsonCover'
  })

  // Massive arched 3D parchment page spread (36×22 scene px!) with bold painted animal-book spreads
  b.archPage(0, 0, 1.8, 17.8, 10.6, 3.6, 3.8, 0, (u, v, w, side: ArchSide): MatName => {
    if (side !== 'top') {
      // Crisp stacked paper sheet striations along the cut south & east edges
      return Math.floor(w * 2.1) % 2 === 0 ? 'pageEdge' : 'parchment'
    }
    // Deep center spine crease
    if (Math.abs(u) < 0.9) return 'ink'
    if (Math.abs(u) < 1.55) return 'pageEdge'
    const au = Math.abs(u)
    // Thin antique-gold frame border around each page
    if (
      (au > 16.2 && au < 17.0 && Math.abs(v) < 9.6) ||
      (au > 1.8 && au < 17.0 && Math.abs(v) > 8.8 && Math.abs(v) < 9.6)
    ) return 'antiqueGold'

    if (u < 0) {
      // --- Left page: sunlit pasture vignette with chestnut horse & giraffe ---
      if (u > -15.4 && u < -2.6 && v > -8.2 && v < 2.6) {
        // Warm golden sun top-left
        if (Math.hypot(u + 13.0, v + 6.0) < 1.85) return 'giraffeGold'
        // Painted giraffe silhouette on the right side of the meadow
        if (u > -6.8 && u < -4.0 && v > -6.8 && v < 0.8) {
          if ((u > -5.7 && u < -4.3 && v > -6.6 && v < -0.8) || (u > -6.8 && u < -4.5 && v > -2.4 && v < 0.8)) {
            return (Math.floor(u * 1.3 + v * 1.3) & 1) === 0 ? 'giraffeGold' : 'horseCoat'
          }
        }
        // Painted chestnut horse on the left-center pasture
        if (u > -11.8 && u < -7.4 && v > -4.0 && v < 1.0) {
          if ((v > -2.3 && v < 0.2) || (u > -9.4 && v > -3.9 && v < -1.4)) return 'horseCoat'
        }
        // Rolling emerald meadow ground
        if (v > -1.0 + Math.sin(u * 0.38) * 1.1) return 'meadowGreen'
        return 'parchment'
      }
      // Story caption lines below the picture + crimson drop-cap
      if (v > 3.6 && v < 8.1 && u > -15.0 && u < -3.0) {
        if (u < -13.0 && v < 5.8) return 'crimsonCover'
        if (Math.floor((v - 3.6) * 0.9) % 2 === 0 && ((v - 3.6) * 0.9) % 1 < 0.5) return 'ink'
      }
    } else {
      // --- Right page: deep sapphire watering hole with grey elephant & water spray ---
      if (u > 2.6 && u < 15.4 && v > -8.2 && v < 2.6) {
        // Water-spray droplets above elephant trunk
        if (Math.hypot(u - 6.6, v + 5.8) < 1.55) return 'waterBlue'
        // Painted miniature grey elephant with ivory tusk facing left toward the water
        if (u > 6.2 && u < 13.0 && v > -5.0 && v < 1.0) {
          if (u < 7.8 && v > -2.5 && v < -1.1) return 'ivory'
          if (Math.hypot((u - 10.0) * 0.68, v + 2.0) < 2.45 || (u > 7.0 && u < 8.8 && v > -4.6 && v < -1.4)) return 'eleGrey'
        }
        // Deep blue watering hole & lush green shore
        if (v > -0.8 && u < 11.4 + Math.sin(v * 0.9) * 1.4) return 'waterBlue'
        if (v > -1.3 + Math.cos(u * 0.42) * 0.9) return 'meadowGreen'
        return 'parchment'
      }
      // Story lines + tiny antique-gold flourish
      if (v > 3.6 && v < 8.1 && u > 3.0 && u < 15.0) {
        if (Math.hypot(u - 13.5, v - 6.6) < 1.4) return 'antiqueGold'
        if (Math.floor((v - 3.6) * 0.9) % 2 === 0 && ((v - 3.6) * 0.9) % 1 < 0.5) return 'ink'
      }
    }
    return 'parchment'
  })

  // Crimson silk bookmark ribbon flowing out of the center spine down onto the table runner
  b.cap(0, 9.8, 3.8, 0.2, 12.0, 2.2, 0.95, 0.9, 'crimsonCover')
  b.cap(0.2, 12.0, 2.2, 0.7, 13.8, 0.6, 0.9, 0.8, 'velvet')
  b.ball(0.8, 14.0, 0.65, 0.95, 0.9, 0.65, 'antiqueGold')
}

// ---------------------------------------------------------------------------
// 4. Tegneboka: the painter's easel and its paints
// ---------------------------------------------------------------------------

/** The easel: three splayed legs, a board for the sketchbook (its live page lies 1 px off the front), a brass lamp on an arm. */
function libEasel(b: Solids) {
  // The third leg, back; the two in front, with brass shoes, and the bar between them.
  b.cap(0, -3, 50, 0, -15, 1, 1.5, 1.5, 'wood')
  for (const s of [-1, 1]) {
    b.cap(s * 17, 0.5, 24, s * 25, 10, 1.2, 1.7, 1.6, (_x, _y, z) => (z < 3.4 ? 'antiqueGold' : 'chestWood'))
    b.cap(s * 9, -1.2, 58, s * 17, 0.5, 24, 1.5, 1.6, 'chestWood')
  }
  b.box(-20, 4, 8, 20, 6, 10, 'chestWood')
  // The board, with a carved rim, and the pad's back pages showing past the page.
  b.box(-27, -1, 18.5, 27, 2, 59, (x, _y, z, _nx, _ny, nz) => (nz > 0.5 ? 'lip' : Math.abs(x) > 25.6 || z > 57.7 ? 'lip' : 'chestWood'))
  b.box(-24, 2, 20, 25, 3, 57, (x, _y, z) => (x > 24 || z < 21 ? 'pageEdge' : 'parchment'))
  // The ledge it stands on, brass along its lip, a stub of chalk and a rag left lying.
  b.box(-28.5, 0, 16, 28.5, 7, 18.4, (_x, _y, z, _nx, ny, nz) => (ny > 0.5 && z > 17.2 ? 'antiqueGold' : nz > 0.5 ? 'lip' : 'chestWood'))
  b.cap(14, 5.2, 19.2, 18.5, 5.4, 19.2, 0.8, 0.8, 'bandPink')
  b.cap(8, 5.4, 19.1, 11, 4.8, 19.1, 0.7, 0.7, 'bandCyan')
  // The mast's knob, the lamp's arm, and its enamel shade out over the page.
  b.post(0, -1, 59, 66, 1.9, 'antiqueGold')
  b.ball(0, -1, 67, 2.2, 2.2, 2, 'gold')
  b.cap(0, -1, 65, 17, 3, 70.5, 0.9, 0.9, 'antiqueGold')
  b.cap(17, 3, 70.5, 30, 4, 63.5, 0.8, 0.7, 'antiqueGold')
  for (let i = 0; i < 5; i++) b.post(17, 5, 64.4 + i * 1.1, 65.5 + i * 1.1, 6.8 - i * 1.25, i ? 'tealLamp' : 'antiqueGold')
}

/** What stands and lies round its feet: three open pots, a jar of brushes, and paint that missed. */
function libPaints(b: Solids) {
  const splat = (x: number, y: number, rad: number, m: MatName) => {
    b.post(x, y, 0, 0.35, rad, m)
    b.post(x + rad * 1.1, y - rad * 0.5, 0, 0.35, rad * 0.45, m)
    b.post(x - rad * 0.7, y + rad * 1.2, 0, 0.35, rad * 0.35, m)
  }
  splat(-11, 9, 2.6, 'bandPink')
  splat(1, 4, 1.8, 'bandCyan')
  splat(9, 9, 2.3, 'gold')
  splat(20, 8, 1.8, 'bandPink')
  splat(-31, 2, 1.8, 'chestViolet')
  const pot = (x: number, y: number, m: MatName) => {
    b.post(x, y, 0, 5.4, 3.7, (_x, _y, z, _nx, _ny, nz) => (z > 1.6 && z < 3.2 ? m : 'clay'))
    b.post(x, y, 5.3, 5.7, 2.7, m)
    // A run down its side.
    b.cap(x + 1.4, y + 3.3, 5, x + 1.6, y + 3.6, 2.6, 0.7, 0.8, m)
  }
  pot(-24, -5, 'bandCyan')
  pot(-15, -2, 'gold')
  pot(-22, 5, 'bandPink')
  // The jar, and what stands in it.
  const brushes: Array<[number, number, number, number, number, MatName]> = [
    [27, -5, 24, -7, 20, 'bandCyan'], [29, -4, 30, -6, 24, 'bandPink'], [30, -2, 34, -2, 19, 'gold'], [28, -2, 27, -0.5, 17.5, 'meadowGreen'],
  ]
  for (const [x0, y0, x1, y1, z, m] of brushes) {
    b.cap(x0, y0, 6, x1, y1, z - 3, 0.95, 0.95, 'giraffeGold')
    b.cap(x1, y1, z - 3.4, x1 + (x1 - x0) * 0.1, y1, z - 2, 1.1, 1.1, 'chrome')
    b.cap(x1, y1, z - 1.4, x1 + (x1 - x0) * 0.2, y1, z + 1, 1.5, 0.5, m)
  }
  b.post(29, -3, 0, 9.5, 4.4, (_x, _y, z, _nx, _ny, nz) => (nz > 0.5 ? 'dark' : z > 8.2 ? 'gold' : z > 3 && z < 5 ? 'pale' : 'tealLamp'))
}

// ---------------------------------------------------------------------------
// 5. Four true 3D animated miniature animals walking on the Dyrewow tabletop
// ---------------------------------------------------------------------------

/** Local-to-world helper: sculpt an animal facing +fwd with left/right along `side`, rotated to `dir` (0=E,1=S,2=W,3=N). */
interface Pose {
  ball(fwd: number, side: number, up: number, rf: number, rs: number, ru: number, pick: Pick): void
  cap(f0: number, s0: number, u0: number, f1: number, s1: number, u1: number, r0: number, r1: number, pick: Pick): void
  obox(fwd: number, side: number, up: number, hf: number, hs: number, hu: number, localYaw: number, pitch: number, pick: Pick): void
}

function posed(b: Solids, dir: AnimalDir): Pose {
  const yaw = dir * (Math.PI / 2)
  const c = Math.round(Math.cos(yaw))
  const s = Math.round(Math.sin(yaw))
  const wx = (f: number, sd: number) => f * c - sd * s
  const wy = (f: number, sd: number) => f * s + sd * c
  return {
    ball(f, sd, u, rf, rs, ru, pick) {
      b.ball(wx(f, sd), wy(f, sd), u, c ? rf : rs, c ? rs : rf, ru, pick)
    },
    cap(f0, s0, u0, f1, s1, u1, r0, r1, pick) {
      b.cap(wx(f0, s0), wy(f0, s0), u0, wx(f1, s1), wy(f1, s1), u1, r0, r1, pick)
    },
    obox(f, sd, u, hf, hs, hu, localYaw, pitch, pick) {
      b.obox(wx(f, sd), wy(f, sd), u, hf, hs, hu, yaw + localYaw, pitch, pick)
    },
  }
}

/** Tiny 3D elephant: plump body, flapping ears, raised curved trunk, twin ivory tusks, 2-frame march. */
function miniElephant(b: Solids, dir: AnimalDir, step: AnimalStep) {
  const p = posed(b, dir)
  const sw = step ? 1.1 : -1.1
  const lA = step ? 1.0 : 0
  const lB = step ? 0 : 1.0
  // Four sturdy pillar legs (opposite diagonal pairs stride together)
  p.cap(2.6 + sw, 2.0, lA, 2.5, 2.0, 5.0, 1.3, 1.45, 'eleGrey')
  p.cap(-2.6 - sw, -2.0, lA, -2.5, -2.0, 5.0, 1.3, 1.45, 'eleGrey')
  p.cap(2.6 - sw, -2.0, lB, 2.5, -2.0, 5.0, 1.3, 1.45, 'eleGrey')
  p.cap(-2.6 + sw, 2.0, lB, -2.5, 2.0, 5.0, 1.3, 1.45, 'eleGrey')
  // Plump rounded torso
  p.ball(-0.2, 0, 6.4, 4.9, 3.6, 3.6, 'eleGrey')
  // Round head + bright eyes
  p.ball(4.5, 0, 7.6, 2.9, 2.6, 2.8, 'eleGrey')
  p.ball(6.1, 1.65, 8.3, 0.65, 0.55, 0.65, 'dark')
  p.ball(6.1, -1.65, 8.3, 0.65, 0.55, 0.65, 'dark')
  // Wide fanned ears on both sides (all warm elephant grey so they read cleanly)
  const earFlap = step ? 0.14 : -0.08
  p.obox(3.3, 3.0, 8.0, 0.75, 2.0, 2.6, -0.35 + earFlap, 0, 'eleGrey')
  p.obox(3.3, -3.0, 8.0, 0.75, 2.0, 2.6, 0.35 - earFlap, 0, 'eleGrey')
  // Cheerful curved raised trunk (3 smoothly connected capsules, slightly bolder for instant readability)
  const tipLift = step ? 1.0 : 0
  p.cap(6.8, 0, 6.8, 8.8, 0, 5.5, 1.35, 1.12, 'eleGrey')
  p.cap(8.8, 0, 5.5, 10.2, 0, 7.8 + tipLift, 1.12, 0.98, 'eleGrey')
  p.cap(10.2, 0, 7.8 + tipLift, 9.3, 0, 10.0 + tipLift, 0.98, 0.82, 'eleGrey')
  // Twin curved ivory tusks
  p.cap(6.5, 1.15, 6.2, 8.6, 1.5, 5.6, 0.55, 0.35, 'ivory')
  p.cap(6.5, -1.15, 6.2, 8.6, -1.5, 5.6, 0.55, 0.35, 'ivory')
  // Little swishing tail
  p.cap(-4.6, 0, 5.8, -6.2, step ? 0.7 : -0.7, 3.6, 0.5, 0.55, 'eleGrey')
}

/** Tiny 3D chestnut horse: arched neck, dark mane & flowing tail, white forehead blaze, trotting legs. */
function miniHorse(b: Solids, dir: AnimalDir, step: AnimalStep) {
  const p = posed(b, dir)
  const sw = step ? 1.5 : -1.5
  const lA = step ? 1.2 : 0
  const lB = step ? 0 : 1.2
  const legPick: Pick = (_x, _y, z) => (z < 1.6 ? 'maneDark' : 'horseCoat')
  // Four slender trotting legs with dark hooves
  p.cap(2.5 + sw, 1.3, lA, 2.4, 1.3, 6.2, 0.78, 0.9, legPick)
  p.cap(-2.6 - sw, -1.3, lA, -2.5, -1.3, 6.2, 0.78, 0.9, legPick)
  p.cap(2.5 - sw, -1.3, lB, 2.4, -1.3, 6.2, 0.78, 0.9, legPick)
  p.cap(-2.6 + sw, 1.3, lB, -2.5, 1.3, 6.2, 0.78, 0.9, legPick)
  // Sleek barrel torso
  p.cap(-2.6, 0, 6.6, 2.6, 0, 6.8, 2.35, 2.45, 'horseCoat')
  // Arched neck & dark mane crest
  const nod = step ? 0.5 : 0
  p.cap(2.8, 0, 7.6, 5.1, 0, 11.8 + nod, 1.75, 1.3, 'horseCoat')
  p.cap(1.8, 0, 8.8, 4.3, 0, 12.8 + nod, 0.95, 0.8, 'maneDark')
  // Sculpted horse head, muzzle, pale blaze, eyes & pointed ears
  p.cap(4.9, 0, 12.0 + nod, 7.8, 0, 10.4 + nod, 1.55, 1.0, 'horseCoat')
  p.ball(6.4, 0, 12.1 + nod, 0.75, 0.55, 0.75, 'ivory')
  p.ball(5.9, 1.05, 12.1 + nod, 0.5, 0.45, 0.5, 'dark')
  p.ball(5.9, -1.05, 12.1 + nod, 0.5, 0.45, 0.5, 'dark')
  p.cap(4.6, 0.75, 12.9 + nod, 4.4, 1.0, 14.3 + nod, 0.5, 0.3, 'horseCoat')
  p.cap(4.6, -0.75, 12.9 + nod, 4.4, -1.0, 14.3 + nod, 0.5, 0.3, 'horseCoat')
  // Flowing swishing dark tail
  p.cap(-3.8, 0, 7.3, -6.6, step ? 0.9 : -0.9, 4.6, 0.95, 0.65, 'maneDark')
}

/** Tiny 3D spotted golden giraffe: sloped torso, tall spotted neck, ossicone horns & slender legs. */
function miniGiraffe(b: Solids, dir: AnimalDir, step: AnimalStep) {
  const p = posed(b, dir)
  const sw = step ? 1.2 : -1.2
  const lA = step ? 1.0 : 0
  const lB = step ? 0 : 1.0
  // Warm brown spot pattern across golden coat
  const spotted: Pick = (x, y, z) => {
    const k = Math.sin(x * 1.45 + z * 1.15) * Math.cos(y * 1.45 - z * 0.9)
    return k > 0.42 ? 'horseCoat' : 'giraffeGold'
  }
  // Four tall slender legs
  p.cap(2.0 + sw, 1.2, lA, 2.0, 1.2, 8.2, 0.72, 0.82, 'giraffeGold')
  p.cap(-2.3 - sw, -1.2, lA, -2.3, -1.2, 7.4, 0.72, 0.82, 'giraffeGold')
  p.cap(2.0 - sw, -1.2, lB, 2.0, -1.2, 8.2, 0.72, 0.82, 'giraffeGold')
  p.cap(-2.3 + sw, 1.2, lB, -2.3, 1.2, 7.4, 0.72, 0.82, 'giraffeGold')
  // Sloped torso (higher at shoulders)
  p.cap(-2.4, 0, 7.5, 2.1, 0, 9.0, 2.1, 2.4, spotted)
  // Signature long graceful spotted neck
  const sway = step ? 0.35 : -0.35
  p.cap(2.2, 0, 9.2, 4.5 + sway, 0, 18.6, 1.5, 1.0, spotted)
  // Cute giraffe head, snout, dark eyes, side ears & twin brown ossicone horns
  p.cap(4.3 + sway, 0, 18.8, 7.0 + sway, 0, 18.0, 1.3, 0.85, 'giraffeGold')
  p.ball(5.3 + sway, 0.9, 19.0, 0.48, 0.45, 0.48, 'dark')
  p.ball(5.3 + sway, -0.9, 19.0, 0.48, 0.45, 0.48, 'dark')
  p.cap(3.9 + sway, 0.65, 19.6, 3.8 + sway, 0.8, 21.4, 0.42, 0.48, 'maneDark')
  p.cap(3.9 + sway, -0.65, 19.6, 3.8 + sway, -0.8, 21.4, 0.42, 0.48, 'maneDark')
  p.cap(3.5 + sway, 1.0, 19.0, 2.8 + sway, 2.0, 19.6, 0.48, 0.35, 'giraffeGold')
  p.cap(3.5 + sway, -1.0, 19.0, 2.8 + sway, -2.0, 19.6, 0.48, 0.35, 'giraffeGold')
  // Slender tail with dark tuft
  p.cap(-3.4, 0, 7.4, -4.8, step ? 0.5 : -0.5, 4.6, 0.45, 0.65, 'maneDark')
}

/** Tiny 3D plump golden hamster: chubby cream cheeks & belly, rosy round ears, pink button nose, cheerful hop. */
function miniHamster(b: Solids, dir: AnimalDir, step: AnimalStep) {
  const p = posed(b, dir)
  const hop = step ? 0.9 : 0
  const coat: Pick = (_x, _y, z) => (z < 2.6 + hop ? 'ivory' : 'hamsterFur')
  // Four stubby little rosy paws
  const sw = step ? 0.7 : -0.7
  p.ball(2.0 + sw, 1.7, 0.75, 0.85, 0.75, 0.75, 'rosy')
  p.ball(2.0 - sw, -1.7, 0.75, 0.85, 0.75, 0.75, 'rosy')
  p.ball(-2.0 - sw, 1.7, 0.75, 0.85, 0.75, 0.75, 'rosy')
  p.ball(-2.0 + sw, -1.7, 0.75, 0.85, 0.75, 0.75, 'rosy')
  // Plump fuzzy round body
  p.ball(-0.4, 0, 3.3 + hop, 3.8, 3.1, 2.7, coat)
  // Chubby stuffed cheeks & head
  p.ball(2.7, 0, 3.7 + hop, 2.4, 2.7, 2.3, coat)
  // Round rosy ears, shiny dark eyes, pink button nose & tiny cream pom-pom tail
  p.ball(1.8, 1.9, 5.7 + hop, 0.9, 0.85, 0.95, 'rosy')
  p.ball(1.8, -1.9, 5.7 + hop, 0.9, 0.85, 0.95, 'rosy')
  p.ball(4.1, 1.35, 4.4 + hop, 0.55, 0.5, 0.55, 'dark')
  p.ball(4.1, -1.35, 4.4 + hop, 0.55, 0.5, 0.55, 'dark')
  p.ball(5.0, 0, 3.6 + hop, 0.75, 0.75, 0.7, 'rosy')
  p.ball(-4.0, 0, 3.0 + hop, 0.95, 0.95, 0.9, 'ivory')
}

export const LIBRARY_BUILD: Record<LibraryPropKind, (b: Solids) => void> = {
  libGlobeBase,
  libLectern,
  libAnimalBook,
  libEasel,
  libPaints,
  libTableNW: b => libTable(b, true, false, true, false),
  libTableN: b => libTable(b, false, false, true, false),
  libTableNE: b => libTable(b, false, true, true, false),
  libTableSW: b => libTable(b, true, false, false, true),
  libTableS: b => libTable(b, false, false, false, true),
  libTableSE: b => libTable(b, false, true, false, true),
}

export const LIBRARY_MINI_BUILD: Record<LibraryMiniKind, (b: Solids) => void> = Object.fromEntries(
  LIBRARY_MINI_KINDS.map((kind) => {
    const [prefix, dStr, sStr] = kind.split('_') as [AnimalPrefix, string, string]
    const dir = Number(dStr) as AnimalDir
    const step = Number(sStr) as AnimalStep
    const fn =
      prefix === 'libEle' ? miniElephant
        : prefix === 'libHorse' ? miniHorse
          : prefix === 'libGiraffe' ? miniGiraffe
            : miniHamster
    return [kind, (b: Solids) => fn(b, dir, step)]
  }),
) as Record<LibraryMiniKind, (b: Solids) => void>
