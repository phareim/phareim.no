/**
 * Nova & Rex' Drive to the Mountains: the renderer. Draws an OutrunState onto
 * a 2D canvas; reads the state, never changes it.
 *
 * The look is the one of Nova's Solo Rescue (~/github/nova/docs/design.md): a
 * late-1990s arcade board that scales sprites. Everything that is a thing (the
 * car with the two of them in it, the traffic, what stands by the road, the
 * backdrops, the clouds, the ending card) is a bitmap from `art.ts`, drawn at
 * its own size or scaled with nearest neighbour; the road is drawn one
 * scanline at a time in flat colours. Nothing is blended: no glow, no bloom,
 * no scanlines, no smooth alpha. The hour is a palette: every colour and every
 * picture goes through the hour's shade (`color.ts`), which darkens what is
 * plain and leaves what is lit. Weather (aurora curtains, coastal mist, rain,
 * alpine snow, autumn leaves, storm lightning) and fades use flat pixels and
 * ordered Bayer dithering.
 *
 * Projection: a pinhole camera `camDist` behind the car, `camY` above the
 * road under it, focal length F in logical pixels, horizon at HY. The camera
 * is solved from the car's bitmap, which is always drawn at its own size.
 * Each road segment is projected near to far with the classic
 * accumulated-curve offset; a slice is only drawn where it rises above
 * everything nearer (`maxy`), which lets crests hide the road behind them.
 * Sprites, tunnels, overpasses and landmarks are drawn in a second pass,
 * far to near, each clipped at the terrain line of its own slice.
 */
import {
  SEG_LEN, DRAW_DIST, ROAD_W, LANES, MAX_SPEED, PLAYER_HALF_W, TRAFFIC_KINDS, STAGES,
  STAGE_COUNT, TUNNEL_WALL, TUNNEL_H, CHAIN_WINDOW, TURBO_MIN, DRIFT_BOOST_TIME, DRIFT_SUPER_TIME,
  RIVALS, activeRivalCar, displaySpeed, totalScore, roadY, segmentAt, worldX, stageDef, seaSide,
  forkApproach, nearestCenter,
  type OutrunState, type RoadSegment, type RoadProp, type Sky, type Biome, type Weather,
  type OverpassKind, type LandmarkStyle,
} from './engine'
import {
  CREAM, GOLD, ORANGE, RED, TEAL, AURORA_GREEN, AURORA_VIOLET, DIM, NAVY, INK,
  mix, shadeHex, type Shade,
} from './color'
import {
  PYRAMID_EDGES, PYRAMID_NODES, destinationLetter, endingForNode, type EndingLetter,
} from './records'
import { createPixelStage, type PixelStage } from '../base/pixel/stage'
import { canvasPixelRatio } from '../../composables/useDeviceCapability'
import { bayer, bigTextWidth, drawBigText, drawText, textWidth, wrapText } from '../base/pixel/sprites'
import { hash2 } from '../base/pixel/scenery'
import { box, pdisc, pfill, pline, prect, rockTile, stipple } from './pixel'
import type { Art, ArtName, Picture } from './art'
import type { SpokenLine } from './banter'

// ------------------------------------------------------------ the hours

/** An hour of the night: the sky's bands from the top down to the horizon, and its shade on everything else. */
export interface Hour {
  key: Sky
  bands: readonly string[]
  shade: Shade
  /** How many of the stars show, 0..1. */
  stars: number
  moon: boolean
  sun: boolean
}

export const HOURS: Record<Sky, Hour> = {
  dusk: {
    key: 'dusk', bands: ['#1e2866', '#3a2e7c', '#6a3a86', '#a8486e', '#e06a4a', '#f4a24a'],
    shade: { tint: [80, 44, 96], k: 0.1 }, stars: 0.25, moon: false, sun: false,
  },
  night: {
    key: 'night', bands: ['#0c1442', '#101c54', '#162666', '#1e3276', '#2a3e84', '#3c4c8c'],
    shade: { tint: [14, 22, 72], k: 0.26 }, stars: 0.8, moon: true, sun: false,
  },
  midnight: {
    key: 'midnight', bands: ['#080e32', '#0a123a', '#0e1848', '#121e56', '#182662', '#22326e'],
    shade: { tint: [8, 14, 54], k: 0.38 }, stars: 1, moon: true, sun: false,
  },
  dawn: {
    key: 'dawn', bands: ['#141c56', '#24286c', '#3e3482', '#6a4488', '#a85a80', '#e0806a'],
    shade: { tint: [62, 52, 112], k: 0.2 }, stars: 0.35, moon: false, sun: false,
  },
  sunrise: {
    key: 'sunrise', bands: ['#2c3e8e', '#4c4e9e', '#8a5c9c', '#d07088', '#f49868', '#ffc86a'],
    shade: { tint: [255, 176, 128], k: 0.08 }, stars: 0, moon: false, sun: true,
  },
}

/** Under a tunnel's roof, between its lamps. */
const TUNNEL_SHADE: Shade = { tint: [20, 16, 44], k: 0.42 }

function nodeDef(col: number, node: number) {
  return STAGES[Math.min(col, STAGES.length - 1)]![node]!
}

/** The hour at a segment: the run-in between two stages mixes the sky's bands and changes the shade half way. */
export function hourAt(seg: RoadSegment): Hour {
  const to = HOURS[nodeDef(seg.col, seg.node).sky]
  if (seg.blend >= 1) return to
  const from = HOURS[nodeDef(Math.max(0, seg.col - 1), seg.fromNode).sky]
  const near = seg.blend >= 0.5 ? to : from
  return { ...near, bands: to.bands.map((c, i) => mix(from.bands[i]!, c, Math.round(seg.blend * 8) / 8)) }
}

// ------------------------------------------------------------ UI input

export interface Message {
  text: string
  sub?: string
  color: string
  t: number
  life: number
  big?: boolean
}

export interface FrameUI {
  now: number
  dt: number
  phase: 'attract' | 'radio' | 'play' | 'over'
  reduced: boolean
  touch: boolean
  braking: boolean
  messages: Message[]
  /** What Nova or Rex is saying, if anything. */
  talk: SpokenLine | null
  radioIndex: number
  radioNames: readonly string[]
  radioTimer: number
  shake: number
  paused: boolean
  /** Optional tactile touch steering indicator. */
  touchSteer?: { active: boolean, value: number }
  /** Optional lightning flash intensity (0..1) from storm controller. */
  lightning?: number
  /** Beat-synced horizon pulse & accent inks when Global Radio is playing. */
  radioBeat?: { pulse: number, accent: string, secondary: string, active: boolean }
  /** Personal-Best Ghost Pace Car pose along the current stage. */
  ghost?: { z: number, relX: number } | null
  /** Stage-clear checkpoint card showing glowing route pyramid + split delta. */
  checkpointCard?: {
    t: number
    life: number
    deltaText: string
    deltaColor: string
    isNewPb: boolean
    stageName: string
    col: number
    node: number
  } | null
  /** Discovered postcard ending letters ('A'..'E') for pyramid pips. */
  discoveredEndings?: readonly EndingLetter[]
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  kind: 'smoke' | 'spark' | 'dust' | 'spray'
}

interface Slice {
  seg: RoadSegment
  z1: number
  z2: number
  s1: number
  s2: number
  x1: number
  x2: number
  y1: number
  y2: number
  clip: number
}

/** World width of the player's car, and the width of its bitmap: one sets the camera from the other. */
const CAR_W = PLAYER_HALF_W * 2 * ROAD_W
const CAR_PX = 131
/** Where the number plate's middle is in each frame of the car: the frames are pinned there. */
const CAR_AX: Record<'car' | 'car-left' | 'car-right', number> = { 'car': 65, 'car-left': 82, 'car-right': 58 }

/**
 * The land each biome drives through: two bands that alternate along the
 * road, a detail colour and a highlight (blades, pebbles, fallen leaves).
 */
const GROUND: Record<Biome, readonly [string, string, string, string]> = {
  city: ['#3c3852', '#36324a', '#4e4862', '#c89438'],
  shore: ['#42604a', '#3b5642', '#5e8056', '#c8b070'],
  farms: ['#52623a', '#4a5934', '#6e8044', '#d0963a'],
  woods: ['#30503c', '#2a4735', '#42684c', '#c0662e'],
  pass: ['#4c4e60', '#444657', '#646678', '#8e9e6e'],
  peaks: ['#c4cde4', '#b4bfd9', '#e6ebf8', '#8c9ac2'],
}
const ASPHALT = ['#34374f', '#2f3249'] as const
const ASPHALT_WET = ['#272b44', '#22263e'] as const
const ASPHALT_SHADOW = ['#1e2034', '#1a1c2e'] as const
const ASPHALT_LIT = ['#55566a', '#4f5064'] as const
const SHOULDER = ['#6c6676', '#575160'] as const
const PAINT = '#d8d2c0'
const SAND = ['#b8a070', '#a89064'] as const
const WATER = ['#1e3e78', '#1a366c'] as const
const RIPPLE = ['#2c5294', '#5a86c0'] as const
const FOAM = '#c8dcec'
const STEEL = ['#5a5e72', '#7a7e92', '#3a3e52'] as const
const SIGN_GREEN = '#1e5a3c'

const WEATHER_TAG: Partial<Record<Weather, { label: string, color: string }>> = {
  mist: { label: 'MIST', color: '#b4c6e6' },
  rain: { label: 'RAIN', color: TEAL },
  storm: { label: 'STORM', color: GOLD },
  aurora: { label: 'AURORA', color: AURORA_GREEN },
  snow: { label: 'SNOW', color: '#eef4ff' },
  leaves: { label: 'AUTUMN', color: ORANGE },
}

/** How far a prop's picture stands up from the road, in world units, and which picture it is. */
function propArt(p: RoadProp, biome: Biome, seaward: boolean): [ArtName, number] | null {
  const snow = biome === 'peaks'
  switch (p.kind) {
    case 'tree': return snow ? ['snowpine', 3200] : ['maple', 2900]
    case 'pine': return snow || (biome === 'pass' && p.v > 0.75) ? ['snowpine', 3200 * (0.8 + p.v * 0.4)] : ['pine', 3200 * (0.8 + p.v * 0.4)]
    case 'bush': return ['bush', 700]
    case 'rock': return snow ? ['snowrock', 950] : ['rock', 950]
    case 'lamp': return ['lamp', 2500]
    case 'pole': return ['pole', 2800]
    case 'sign': return ['deer', 1150]
    case 'payphone': return ['payphone', 1750]
    case 'billboard': return biome === 'city' && p.v > 0.5 ? ['screen', 2900] : ['billboard', 2900]
    case 'house':
      if (biome === 'city') return p.v < 0.45 ? ['decker', 4300] : p.v < 0.85 ? ['mill', 5200] : ['gas', 2600]
      if (biome === 'shore') return seaward ? ['lighthouse', 5600] : ['motel', 3200]
      if (biome === 'farms') return p.v < 0.55 ? ['barn', 3600] : p.v < 0.85 ? ['diner', 2000] : ['gas', 2600]
      return ['cabin', 2700]
    default: return null
  }
}

const TRAFFIC_ART: Record<string, ArtName> = { cab: 'cab', truck: 'truck', bug: 'bug', wagon: 'wagon' }

export function createRenderer(canvas: HTMLCanvasElement, art: Art) {
  const stage: PixelStage = createPixelStage(canvas, { minW: 440, minH: 240, bg: INK })
  /** Logical size (the stage buffer). */
  let SW = 0
  let SH = 0
  /** CSS size, for input. */
  let cssW = 0
  let cssH = 0
  /** CSS px per logical px. */
  let K = 1
  let HY = 0
  let baseF = 0
  let F = 0
  let camY = 0
  let camDist = 0
  let carBaseY = 0
  /** Bottom edge of the play area: SH less the site's bottom band (installed web app). */
  let floorY = 0
  let portrait = false
  let stars: { x: number, y: number, b: number, ph: number, sp: number }[] = []
  let particles: Particle[] = []
  const streaks: { a: number, r: number }[] = []
  /** Exhaust flame left from the last backfire; which frame of the car is up; where the car was drawn. */
  let flame = 0
  let frame: 'car' | 'car-left' | 'car-right' = 'car'
  let carScreenX = 0
  let carScreenY = 0
  /** Projected screen box of the drafted car, for slipstream ribbons. */
  let draftBox: { x: number, y: number, w: number } | null = null
  /** Seconds since the goal was reached: the ending card comes up over the road. */
  let goalT = 0
  /** Countdown lamps on the start gantry: lamps lit (0..3), or 4 for all green. */
  let startLamps = 4
  let skyOffset = 0
  let camX = 0
  let camInit = false
  let boostZoom = 0
  const slices: Slice[] = []
  for (let i = 0; i < DRAW_DIST; i++) slices.push({ seg: null as unknown as RoadSegment, z1: 0, z2: 0, s1: 0, s2: 0, x1: 0, x2: 0, y1: 0, y2: 0, clip: 0 })
  let sliceCount = 0
  let g = stage.g
  /** The hour of the frame being drawn, and its colours looked up through the shade. */
  let hour: Hour = HOURS.dusk
  const col = (c: string) => shadeHex(c, hour.key, hour.shade)
  const pic = (name: ArtName) => art.get(name, hour.key, hour.shade)
  /** Painted skies by their bands (a stage blend repaints a few times, then hits). */
  const skyCache = new Map<string, HTMLCanvasElement>()
  let cardC: HTMLCanvasElement | null = null

  function resize(w: number, h: number, dprIn: number, bottomInset = 0) {
    cssW = Math.max(300, w)
    cssH = Math.max(300, h)
    portrait = cssH > cssW * 1.05
    const ratio = Math.max(1, Math.min(canvasPixelRatio(3), Math.min(2, dprIn || 1)))
    const wd = Math.round(cssW * ratio)
    const hd = Math.round(cssH * ratio)
    const want = portrait ? 262 : 440
    const least = portrait ? 236 : 300
    let scale = 1
    for (let n = 2; n <= 12; n++) {
      if (wd / n < least || hd / n < (portrait ? 300 : 170)) break
      if (Math.abs(wd / n - want) < Math.abs(wd / scale - want)) scale = n
    }
    stage.resize(cssW, cssH, Math.min(2, dprIn || 1), wd / (scale + 0.5), hd / (scale + 0.5))
    SW = stage.vw
    SH = stage.vh
    K = stage.k
    // The car, the gauges and the radio/boost taps stay above the band; the road runs through it.
    floorY = SH - Math.max(0, bottomInset) / K
    // The camera looks down on the car as its picture does, so the horizon sits high.
    HY = Math.round(SH * (portrait ? 0.43 : 0.36))
    // Portrait lifts the car clear of the speedo, tacho and touch rail beneath it.
    carBaseY = Math.round(floorY - (portrait ? Math.max(66 / K, SH * 0.17) : 5))
    // Solve the camera so the car is as wide as its bitmap at carBaseY.
    baseF = Math.max(SW, SH) * (portrait ? 0.62 : 0.55)
    F = baseF
    camDist = (CAR_W * baseF) / CAR_PX
    camY = ((carBaseY - HY) * camDist) / baseF
    stars = []
    const n = Math.round(Math.min(110, (SW * HY) / 300))
    for (let i = 0; i < n; i++) {
      stars.push({ x: Math.random() * SW, y: Math.pow(Math.random(), 1.4) * HY * 0.85, b: Math.random(), ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 2.5 })
    }
    skyCache.clear()
    cardC = null
  }

  // --------------------------------------------------------------- sky

  /** The sky in flat bands, each handed to the next over three rows of an ordered pattern. */
  function skyLayer(h: Hour): HTMLCanvasElement {
    const key = h.bands.join('')
    let c = skyCache.get(key)
    if (c) return c
    c = document.createElement('canvas')
    c.width = SW
    c.height = HY + 1
    const sg = c.getContext('2d')!
    const share = [0.27, 0.2, 0.17, 0.14, 0.12, 0.1]
    let y = 0
    for (let i = 0; i < h.bands.length; i++) {
      const end = i === h.bands.length - 1 ? HY + 1 : Math.round(y + share[i]! * HY)
      sg.fillStyle = h.bands[i]!
      sg.fillRect(0, y, SW, end - y)
      if (i > 0) {
        sg.fillStyle = h.bands[i - 1]!
        for (let r = 0; r < 3; r++) {
          const keep = 0.75 - r * 0.25
          for (let x = 0; x < SW; x++) if (bayer(x, y + r) < keep) sg.fillRect(x, y + r, 1, 1)
        }
      }
      y = end
    }
    skyCache.set(key, c)
    if (skyCache.size > 20) skyCache.delete(skyCache.keys().next().value as string)
    return c
  }

  function wrap(v: number, period: number) {
    return ((v % period) + period) % period
  }

  function drawAurora(ui: FrameUI) {
    // Crisp Bayer-dithered ribbons of northern lights undulating across the upper sky.
    const t = ui.reduced ? 0 : ui.now * 0.65
    const maxY = Math.round(HY * 0.72)
    for (let x = 0; x < SW; x += 2) {
      const u = (x + skyOffset * 0.08) * 0.025
      const wave = Math.sin(u + t) * 0.55 + Math.sin(u * 2.1 - t * 0.7) * 0.45
      if (wave < -0.15) continue
      const top = Math.round(HY * (0.07 + 0.14 * (1 - wave)))
      const bot = Math.min(maxY, Math.round(top + HY * (0.22 + 0.26 * (wave + 0.2))))
      const h = Math.max(4, bot - top)
      for (let y = top; y < bot; y += 2) {
        const f = (y - top) / h
        // Bright emerald core near the foot of the curtain, teal middle, violet top.
        const dens = (1 - Math.abs(f - 0.62) * 1.55) * Math.min(1, (wave + 0.25) * 0.9)
        if (dens <= 0.08) continue
        if (bayer(x, y) < dens * 0.68) {
          g.fillStyle = f < 0.28 ? AURORA_VIOLET : f < 0.62 ? TEAL : AURORA_GREEN
          g.fillRect(x, y, 2, 2)
        }
      }
    }
  }

  function drawSky(seg: RoadSegment, biome: Biome, mountains: number, ui: FrameUI) {
    const def = stageDef(seg.col, seg.node)
    const flash = !ui.reduced && (ui.lightning ?? 0) > 0.35
    if (flash) {
      g.fillStyle = '#a8b8ea'
      g.fillRect(0, 0, SW, HY + 1)
      g.fillStyle = '#dce6ff'
      g.fillRect(0, Math.round(HY * 0.35), SW, Math.round(HY * 0.45))
    } else {
      g.drawImage(skyLayer(hour), 0, 0)
    }
    const starLevel = def.alpineStars ? Math.max(hour.stars, 0.55) : hour.stars
    if (starLevel > 0 && !flash) drawStars(ui, starLevel)
    if (def.aurora && !flash) drawAurora(ui)
    if (hour.moon) {
      const mx = Math.round(wrap(SW * 0.78 - skyOffset * 0.03, SW + 40) - 20)
      const my = Math.round(HY * 0.26)
      pdisc(g, mx, my, 8, '#dfe6f4')
      pdisc(g, mx + 2, my + 2, 6, '#c6d0ea')
      pdisc(g, mx - 1, my - 1, 6, '#dfe6f4')
      prect(g, mx - 4, my - 2, 2, 2, '#b4c0de')
      prect(g, mx + 1, my + 2, 3, 2, '#b4c0de')
    }
    if (hour.sun) {
      const sx0 = Math.round(SW * 0.5 + wrap(-skyOffset * 0.04 + SW, SW * 2) - SW)
      pdisc(g, sx0, HY - 6, 13, '#ffe9a8')
      pdisc(g, sx0, HY - 6, 10, '#fff6d8')
      // Crisp dithered golden sunrise rays fanning over the alpine peaks.
      for (let ray = -2; ray <= 2; ray++) {
        const ang = -Math.PI / 2 + ray * 0.34
        const dx = Math.cos(ang)
        const dy = Math.sin(ang)
        g.fillStyle = '#ffe9a8'
        for (let d = 16; d < HY * 0.8; d += 3) {
          const rx = Math.round(sx0 + dx * d)
          const ry = Math.round(HY - 6 + dy * d)
          if (ry < 0 || rx < 0 || rx >= SW) break
          if (bayer(rx, ry) < 0.35 * (1 - d / (HY * 0.85))) g.fillRect(rx, ry, 2, 1)
        }
      }
    }
    // Sweeping coastal lighthouse beam across the North Shore night sky.
    if (biome === 'shore' && !flash) {
      const sea = seaSide(seg.node)
      const ox = sea < 0 ? Math.round(SW * 0.16) : Math.round(SW * 0.84)
      const oy = HY - 14
      const sweep = ui.reduced ? 0.4 : Math.sin(ui.now * 1.1)
      if (sweep > -0.25) {
        const dir = -sea * (0.7 + sweep * 0.8)
        g.fillStyle = '#fff0b8'
        for (let d = 6; d < SW * 0.45; d += 2) {
          const bx = Math.round(ox + dir * d)
          const by = Math.round(oy - d * (0.22 + sweep * 0.08))
          if (bx < 0 || bx >= SW || by < 0 || by >= HY) break
          const thick = Math.max(1, Math.round(d * 0.06))
          for (let k = -thick; k <= thick; k++) {
            if (bayer(bx, by + k) < 0.28 * (1 - d / (SW * 0.48))) g.fillRect(bx, by + k, 2, 1)
          }
        }
      }
    }
    drawClouds()
    g.save()
    g.beginPath()
    g.rect(0, 0, SW, HY)
    g.clip()
    // Subtle beat-synced Bayer-dithered synthwave horizon glow behind the skyline & range when Global Radio plays.
    if (ui.radioBeat?.active && ui.radioBeat.pulse > 0.06 && !flash && !ui.reduced) {
      const p = ui.radioBeat.pulse
      const glowH = Math.max(3, Math.round(3 + p * 8))
      const y0 = Math.max(0, HY - glowH)
      for (let y = y0; y < HY; y++) {
        const f = (y - y0) / glowH
        const dens = f * f * p * 0.42
        if (dens < 0.05) continue
        g.fillStyle = f > 0.62 ? ui.radioBeat.accent : ui.radioBeat.secondary
        for (let x = 0; x < SW; x += 2) {
          if (bayer(x, y) < dens) g.fillRect(x, y, 2, 1)
        }
      }
    }
    // The range: out of sight in town, the whole sky by the last stage.
    if (mountains > 0.02) band('mountains', 0.1, Math.round((1 - mountains) * 86))
    switch (biome) {
      case 'city': band('skyline', 0.2, Math.max(40, 150 - Math.round(HY * 0.72))); break
      case 'shore': band('hills', 0.24, 30); break
      case 'farms': band('hills', 0.24, 8); break
      case 'woods': band('hills', 0.24, 0); break
      case 'pass': band('hills', 0.24, 26); break
      case 'peaks': break
    }
    // Low mountain/coastal mist band hugging the horizon in misty stages.
    if (def.weather === 'mist' || def.weather === 'storm') {
      const mistColor = hour.key === 'dawn' ? '#c8b4d6' : hour.key === 'night' || hour.key === 'midnight' ? '#5e709e' : '#b8c4dc'
      const drift = ui.reduced ? 0 : Math.round(ui.now * 8)
      const bandH = def.weather === 'mist' ? 14 : 9
      g.fillStyle = mistColor
      for (let y = HY - bandH; y < HY; y++) {
        const dens = ((y - (HY - bandH)) / bandH) * 0.42
        for (let x = 0; x < SW; x += 2) {
          if (bayer(x + drift, y) < dens) g.fillRect(x, y, 2, 1)
        }
      }
    }
    g.restore()
    // Far land under the horizon, for where the road dips out of the way.
    g.fillStyle = col(GROUND[biome][1])
    g.fillRect(0, HY, SW, SH - HY)
  }

  /** A backdrop band standing on the horizon, `sink` pixels of its foot below it, drifting with the bends. */
  function band(name: ArtName, parallax: number, sink: number) {
    const b = art.band(name, hour.key, hour.shade)
    if (!b) return
    const off = Math.round(wrap(skyOffset * parallax, b.w))
    const y = HY - b.h + sink
    for (let x = -off; x < SW; x += b.w) g.drawImage(b.c, x, y)
  }

  function drawClouds() {
    // At night the city's glow on their undersides is gone: the whole cloud takes the shade.
    const dark = hour.key === 'night' || hour.key === 'midnight'
    const P = SW + 180
    for (let i = 0; i < 6; i++) {
      const name = `cloud-${i + 1}` as ArtName
      const c = dark ? art.get(name, `all-${hour.key}`, { tint: hour.shade.tint, k: 0.55, all: true }) : art.get(name)
      if (!c) continue
      const x = Math.round(wrap(hash2(i, 3, 41) * P - skyOffset * (0.05 + i * 0.008), P) - 130)
      const y = Math.round(HY * (0.1 + hash2(i, 7, 43) * 0.5))
      g.drawImage(c.c, x, y)
    }
  }

  function drawStars(ui: FrameUI, level: number) {
    for (const s of stars) {
      if (s.b > level) continue
      const tw = ui.reduced ? 1 : Math.sin(ui.now * s.sp + s.ph)
      if (tw < -0.6) continue
      const x = Math.round((((s.x - skyOffset * 0.02) % SW) + SW) % SW)
      const y = Math.round(s.y)
      g.fillStyle = s.b < 0.12 ? '#fff4d8' : s.b < 0.4 ? '#b8c4f0' : '#6a78b8'
      g.fillRect(x, y, 1, 1)
    }
  }

  // -------------------------------------------------------------- road

  function projectSlices(state: OutrunState) {
    const camZ = state.position - camDist
    const baseIndex = Math.max(0, Math.floor(camZ / SEG_LEN))
    const baseSeg = state.segments[baseIndex]
    const basePct = (camZ - baseIndex * SEG_LEN) / SEG_LEN
    const camH = roadY(state, state.position) + camY
    let x = 0
    let dx = -(baseSeg ? baseSeg.curve * basePct : 0)
    let carOffset = 0
    {
      let xx = 0
      let ddx = dx
      for (let n = 0; n < 40; n++) {
        const seg = state.segments[baseIndex + n]
        if (!seg) break
        const zNear = seg.index * SEG_LEN
        if (zNear + SEG_LEN > state.position) {
          const t = (state.position - zNear) / SEG_LEN
          carOffset = xx + ddx * t
          break
        }
        xx += ddx
        ddx += seg.curve
      }
    }
    sliceCount = 0
    let maxy = SH
    for (let n = 0; n < DRAW_DIST; n++) {
      const seg = state.segments[baseIndex + n]
      if (!seg) break
      const z1 = seg.index * SEG_LEN - camZ
      const z2 = z1 + SEG_LEN
      const x1 = x
      const x2 = x + dx
      x += dx
      dx += seg.curve
      if (z2 <= 10) continue
      const next = state.segments[seg.index + 1] ?? seg
      const zz1 = Math.max(10, z1)
      const s1 = F / zz1
      const s2 = F / z2
      const y1 = HY + (camH - seg.y) * s1
      const y2 = HY + (camH - next.y) * s2
      const sl = slices[sliceCount++]!
      sl.seg = seg
      sl.z1 = zz1
      sl.z2 = z2
      sl.s1 = s1
      sl.s2 = s2
      sl.x1 = x1 - carOffset
      sl.x2 = x2 - carOffset
      sl.y1 = y1
      sl.y2 = y2
      sl.clip = maxy
      if (y2 < maxy) maxy = y2
    }
  }

  /** Screen x of a lateral position (half-widths) at scale s with curve offset xo. */
  function sx(lat: number, s: number, xo: number) {
    return SW / 2 + (lat * ROAD_W - camX * ROAD_W + xo) * s
  }

  function biomeOf(seg: RoadSegment): Biome {
    const b = stageDef(seg.col, seg.node).biome
    if (seg.blend >= 0.5) return b
    return stageDef(Math.max(0, seg.col - 1), seg.fromNode).biome
  }

  /** How much of the range shows at a segment: more with every column, all of it among the peaks. */
  function mountainsAt(seg: RoadSegment): number {
    const of = (c: number, node: number) => {
      const b = nodeDef(c, node).biome
      return b === 'peaks' ? 1 : b === 'pass' ? Math.max(0.75, c * 0.25) : c * 0.25
    }
    const to = of(seg.col, seg.node)
    if (seg.blend >= 1) return to
    const from = of(Math.max(0, seg.col - 1), seg.fromNode)
    return from + (to - from) * seg.blend
  }

  /** A whole-pixel span of one row, clipped to the screen. */
  function span(y: number, a: number, b: number, color: string) {
    let l = Math.round(a)
    let r = Math.round(b)
    if (l > r) { const t = l; l = r; r = t }
    if (r <= 0 || l >= SW) return
    l = Math.max(0, l)
    r = Math.min(SW, r)
    if (r <= l) return
    g.fillStyle = color
    g.fillRect(l, y, r - l, 1)
  }

  /**
   * The road, one scanline at a time: each slice covers the rows between its
   * far and near edge (cut at the terrain line in front of it), and each row
   * interpolates the slice's scale and bend.
   */
  function drawRoad(state: OutrunState, ui: FrameUI) {
    const glintStep = Math.floor(ui.now * 3)
    const paint = col(PAINT)
    const curSeg = segmentAt(state, state.position)
    const curWeather = stageDef(curSeg.col, curSeg.node).weather
    const wet = curWeather === 'rain' || curWeather === 'storm'
    // After dark the headlamps put a lighter tone on the asphalt ahead of the car.
    const lamps = hour.key !== 'dusk' && hour.key !== 'sunrise'
    for (let i = 0; i < sliceCount; i++) {
      const sl = slices[i]!
      const { y1, y2, s1, s2, x1, x2, clip, seg } = sl
      if (y2 >= clip) continue
      const rowTop = Math.max(0, Math.ceil(y2 - 0.5))
      const rowBot = Math.min(SH - 1, Math.floor(Math.min(y1, clip) - 0.5))
      if (rowBot < rowTop) continue
      const biome = biomeOf(seg)
      const gnd = GROUND[biome]
      const bandI = Math.floor(seg.index / 4) % 2
      const rb = Math.floor(seg.index / 3) % 2
      const c0 = seg.centers[0]!
      const ground = col(gnd[bandI]!)
      const asphaltBase = seg.overpass ? ASPHALT_SHADOW[bandI]!
        : seg.tunnel ? ASPHALT[1]
          : wet ? ASPHALT_WET[bandI]! : ASPHALT[bandI]!
      const asphalt = col(asphaltBase)
      const lit = seg.tunnel ? mix(ASPHALT_LIT[bandI]!, '#6a5a3a', 0.3) : col(ASPHALT_LIT[bandI]!)
      const shoulder = col(SHOULDER[rb]!)
      const sea = seg.centers.length === 1 && stageDef(seg.col, seg.node).biome === 'shore' ? seaSide(seg.node) : 0
      const dash = seg.index % 6 < 3
      const zMid = (sl.z1 + sl.z2) / 2
      const reach = (zMid - camDist) / (camDist * 3.2)
      const headlit = (lamps || state.inTunnel) && reach > 0.04 && reach < 1
      for (let y = rowTop; y <= rowBot; y++) {
        const t = y1 === y2 ? 0 : (y1 - (y + 0.5)) / (y1 - y2)
        const s = s1 + (s2 - s1) * t
        const xo = x1 + (x2 - x1) * t
        g.fillStyle = ground
        g.fillRect(0, y, SW, 1)
        if (sea) {
          const beach = sx(c0 + sea * 1.5, s, xo)
          const shore = sx(c0 + sea * 2.7, s, xo)
          const far = sea < 0 ? -1 : SW + 1
          span(y, beach, shore, col(SAND[bandI]!))
          span(y, shore, far, col(WATER[bandI]!))
          const rip = Math.max(1, Math.round(ROAD_W * 0.3 * s))
          for (let k = 0; k < 4; k++) {
            const hk = hash2(seg.index, k + y * 3, 21)
            if (hk < 0.62) continue
            const rx = sx(c0 + sea * (3.1 + hk * 9 + k * 2.1), s, xo)
            span(y, rx, rx + rip * (hk > 0.9 ? 2 : 1), col(hk > 0.93 ? RIPPLE[1] : RIPPLE[0]))
          }
          span(y, shore, shore + sea * Math.max(1, 0.25 * ROAD_W * s), col(FOAM))
          if ((seg.index * 7 + glintStep) % 5 === 0 && y === rowTop) {
            const h = ((seg.index * 2654435761) >>> 0) / 4294967296
            const gl = sx(c0 + sea * (2.7 + 0.6 + h * 7), s, xo)
            span(y, gl, gl + Math.max(1, 0.6 * ROAD_W * s), '#c8d4f0')
          }
        }
        for (const c of seg.centers) {
          const l = sx(c - 1, s, xo)
          const r = sx(c + 1, s, xo)
          const rw = Math.max(1, ROAD_W * 0.09 * s)
          span(y, l - rw, l, shoulder)
          span(y, r, r + rw, shoulder)
          span(y, l, r, asphalt)
          if (headlit && (reach < 0.62 || (y & 1) === 0)) {
            const half = 0.34 + reach * 0.3
            span(y, Math.max(l, sx(state.playerX - half, s, xo)), Math.min(r, sx(state.playerX + half, s, xo)), lit)
          }
          // Wet road shimmer: crisp vertical lamp & neon reflection streaks on rainy asphalt.
          if (wet && !seg.tunnel && (y & 1) === 0 && seg.index % 4 === 0) {
            const glW = Math.max(1, ROAD_W * 0.06 * s)
            const refl = biome === 'city' ? '#6cf0e8' : '#7b8ed4'
            span(y, sx(c - 0.82, s, xo) - glW, sx(c - 0.82, s, xo) + glW, refl)
            span(y, sx(c + 0.82, s, xo) - glW, sx(c + 0.82, s, xo) + glW, '#e8a848')
          }
          // Edge lines.
          const ew = Math.max(1, ROAD_W * 0.02 * s)
          span(y, l + ew, l + ew * 2.2, paint)
          span(y, r - ew * 2.2, r - ew, paint)
          if (dash) {
            const lw = Math.max(1, ROAD_W * 0.028 * s)
            if (seg.centers.length === 1) {
              for (const lane of [-(LANES[2] / 2), LANES[2] / 2]) {
                const a = sx(c + lane, s, xo)
                span(y, a - lw / 2, a + lw / 2, paint)
              }
            } else {
              const a = sx(c, s, xo)
              span(y, a - lw / 2, a + lw / 2, paint)
            }
          }
        }
      }
      // Ground detail on the slice's first row: blades, pebbles, leaves.
      if (rowBot - rowTop < 60) {
        const s = s1 + (s2 - s1) * 0.5
        const xo = (x1 + x2) / 2
        const size = Math.max(1, Math.min(4, Math.round(ROAD_W * 0.05 * s)))
        for (let k = -10; k <= 10; k++) {
          const hk = hash2(seg.index, k, 9)
          if (hk < 0.55) continue
          const lat = c0 + (k + hash2(seg.index, k, 4) * 0.8) * 0.6
          let onRoad = false
          for (const c of seg.centers) if (Math.abs(lat - c) < 1.25) onRoad = true
          if (onRoad) continue
          if (sea && Math.sign(lat - c0) === sea && Math.abs(lat - c0) > 1.4) continue
          const px = Math.round(sx(lat, s, xo))
          if (px < 0 || px >= SW) continue
          const y = rowTop + Math.floor(hash2(seg.index, k, 7) * Math.max(1, rowBot - rowTop + 1))
          g.fillStyle = col(hk > 0.93 ? gnd[3]! : gnd[2]!)
          g.fillRect(px, y - size + 1, Math.max(1, size >> 1), size)
          if (size > 2) g.fillRect(px + size, y - size + 2, Math.max(1, size >> 1), size - 1)
        }
      }
    }
  }

  /** Projects twin dark rubber tyre trails from recent drift/skid history onto the road. */
  function drawSkidTrails(state: OutrunState) {
    const hist = state.skidHistory
    if (hist.length < 2 || sliceCount === 0) return
    const firstIdx = slices[0]!.seg.index
    const camH = roadY(state, state.position) + camY
    const curBiome = biomeOf(segmentAt(state, state.position))
    const markColor = curBiome === 'peaks' ? col('#7a88b2') : '#171928'
    const wheelOff = PLAYER_HALF_W * 0.72

    const project = (z: number, lat: number): [number, number, number] | null => {
      const idx = Math.floor(z / SEG_LEN) - firstIdx
      if (idx < 0 || idx >= sliceCount) return null
      const sl = slices[idx]!
      const t = Math.max(0, Math.min(1, (z - sl.seg.index * SEG_LEN) / SEG_LEN))
      const zz = sl.z1 + (sl.z2 - sl.z1) * t
      if (zz <= 12) return null
      const s = F / zz
      const xo = sl.x1 + (sl.x2 - sl.x1) * t
      const y = HY + (camH - roadY(state, z)) * s
      if (y >= sl.clip || y >= SH || y < HY) return null
      return [sx(lat, s, xo), y, s]
    }

    for (let i = 1; i < hist.length; i++) {
      const a = hist[i - 1]!
      const b = hist[i]!
      if (b.z - a.z > SEG_LEN * 2.5) continue
      for (const side of [-1, 1] as const) {
        const p1 = project(a.z, a.x + side * wheelOff)
        const p2 = project(b.z, b.x + side * wheelOff)
        if (!p1 || !p2) continue
        pline(g, p1[0], p1[1], p2[0], p2[1], markColor)
        if (p2[2] * ROAD_W > 95) pline(g, p1[0] + 1, p1[1], p2[0] + 1, p2[1], markColor)
      }
    }
  }

  // ------------------------------------------------------------ sprites

  /** A picture standing on (x, y), `h` pixels tall, scaled by the board (nearest neighbour). */
  function stand(p: Picture, x: number, y: number, h: number, flip = false) {
    const dh = Math.round(h)
    if (dh < 2) return
    const dw = Math.max(1, Math.round((h * p.w) / p.h))
    const left = Math.round(x - dw / 2)
    if (left > SW || left + dw < 0) return
    if (!flip) {
      g.drawImage(p.c, 0, 0, p.w, p.h, left, y - dh, dw, dh)
      return
    }
    g.save()
    g.translate(left + dw, 0)
    g.scale(-1, 1)
    g.drawImage(p.c, 0, 0, p.w, p.h, 0, y - dh, dw, dh)
    g.restore()
  }

  function drawSprites(state: OutrunState, ui: FrameUI) {
    draftBox = null
    const bySeg = new Map<number, typeof state.cars>()
    for (const car of state.cars) {
      const i = Math.floor(car.z / SEG_LEN)
      let list = bySeg.get(i)
      if (!list) bySeg.set(i, list = [])
      list.push(car)
    }
    const ghost = ui.phase === 'play' && state.status === 'run' ? ui.ghost ?? null : null
    const ghostSeg = ghost ? Math.floor(ghost.z / SEG_LEN) : -1
    for (let i = sliceCount - 1; i >= 0; i--) {
      const sl = slices[i]!
      const seg = sl.seg
      const clip = Math.round(sl.clip)
      if (sl.y2 >= clip && sl.y1 >= clip && seg.props.length === 0 && !bySeg.has(seg.index) && seg.index !== ghostSeg && !seg.tunnel && !seg.overpass) continue
      const needClip = clip < SH
      if (needClip) {
        g.save()
        g.beginPath()
        g.rect(0, 0, SW, clip)
        g.clip()
      }
      if (seg.tunnel) {
        tunnelSlice(sl)
        const prev = state.segments[seg.index - 1]
        if (prev && !prev.tunnel && sl.z1 > 10) tunnelMouth(sl, stageDef(seg.col, seg.node).biome)
      }
      if (seg.overpass) {
        const prev = state.segments[seg.index - 1]
        overpassSlice(sl, seg.overpass, !prev?.overpass, ui)
      }
      for (const p of seg.props) drawProp(p, seg, sl, ui)
      const cars = bySeg.get(seg.index)
      if (cars) {
        cars.sort((a, b) => b.z - a.z)
        for (const car of cars) {
          const t = (car.z - seg.index * SEG_LEN) / SEG_LEN
          const z = sl.z1 + (sl.z2 - sl.z1) * t
          if (z < camDist * 0.74) continue
          const s = F / z
          const xo = sl.x1 + (sl.x2 - sl.x1) * t
          const lat = worldX(seg, car.side, car.rel)
          const x = sx(lat, s, xo)
          const y = Math.round(HY + (roadY(state, state.position) + camY - roadY(state, car.z)) * s)
          const kind = TRAFFIC_KINDS[car.kind]!
          const w = kind.halfW * 2 * ROAD_W * s
          if (w < 2 || x < -w || x > SW + w) continue
          if (z < camDist * 0.94) {
            const fade = Math.min(1, (z / camDist - 0.74) / 0.2)
            if (bayer(Math.round(x), y) > fade) continue
          }
          const baseName = TRAFFIC_ART[kind.name] ?? 'cab'
          const p = car.rival
            ? art.livery(baseName, car.rival, hour.key, hour.shade)
            : pic(baseName)
          const dh = p ? (w * p.h) / p.w : w * 0.65
          if (p) stand(p, x, y, dh)
          if (car.id === state.draftCarId) {
            draftBox = { x, y: y - dh * 0.35, w }
          }
          if (car.rival) {
            const def = RIVALS[car.rival]
            // Flashing cruiser siren lightbar for Deputy Dale.
            if (def.siren && dh > 8) {
              const barY = Math.round(y - dh * 0.96)
              const bw = Math.max(3, Math.round(w * 0.28))
              const flip = ui.reduced ? false : Math.floor(ui.now * 10) % 2 === 0
              prect(g, x - bw / 2, barY, bw / 2, Math.max(1, Math.round(dh * 0.08)), flip ? '#ff3848' : '#3888ff')
              prect(g, x, barY, bw / 2, Math.max(1, Math.round(dh * 0.08)), flip ? '#3888ff' : '#ff3848')
            }
            // Floating pixel rival chevron & distance badge while unbeaten and ahead.
            if (!car.rivalBeaten && car.z > state.position && dh > 6) {
              const distM = Math.max(1, Math.round((car.z - state.position) / 15))
              const tagY = Math.round(y - dh - 14)
              if (tagY > 8) {
                const label = `${def.name} ${distM}M`
                const tw = textWidth(label)
                const bx = Math.round(x - tw / 2 - 2)
                if (bx > 2 && bx + tw + 4 < SW - 2) {
                  prect(g, bx, tagY, tw + 4, 9, INK)
                  prect(g, bx + 1, tagY + 1, tw + 2, 7, NAVY)
                  drawText(g, label, bx + 2, tagY + 1, GOLD)
                }
                // Downward chevron pip.
                prect(g, x - 2, tagY + 10, 5, 1, RED)
                prect(g, x - 1, tagY + 11, 3, 1, GOLD)
                prect(g, x, tagY + 12, 1, 1, CREAM)
              }
            }
          }
        }
      }
      if (ghost && seg.index === ghostSeg) {
        const gt = (ghost.z - seg.index * SEG_LEN) / SEG_LEN
        const gz = sl.z1 + (sl.z2 - sl.z1) * gt
        if (gz >= camDist * 0.74) {
          const gs = F / gz
          const gxo = sl.x1 + (sl.x2 - sl.x1) * gt
          const gCenter = seg.centers.length === 1 ? seg.centers[0]! : nearestCenter(seg, state.playerX)
          const gx = sx(gCenter + ghost.relX, gs, gxo)
          const gy = Math.round(HY + (roadY(state, state.position) + camY - roadY(state, ghost.z)) * gs)
          const gw = CAR_W * gs
          if (gw >= 3 && gx > -gw && gx < SW + gw) {
            const gp = art.ghost('car')
            const gdh = gp ? (gw * gp.h) / gp.w : gw * 0.52
            if (gp) stand(gp, gx, gy, gdh)
            if (gdh > 7 && ghost.z > state.position) {
              const tagY = Math.round(gy - gdh - 12)
              if (tagY > 8) {
                const label = 'PB GHOST'
                const tw = textWidth(label)
                const bx = Math.round(gx - tw / 2 - 2)
                if (bx > 2 && bx + tw + 4 < SW - 2) {
                  prect(g, bx, tagY, tw + 4, 9, INK)
                  prect(g, bx + 1, tagY + 1, tw + 2, 7, NAVY)
                  drawText(g, label, bx + 2, tagY + 1, TEAL)
                }
                prect(g, gx - 1, tagY + 10, 3, 1, TEAL)
                prect(g, gx, tagY + 11, 1, 1, CREAM)
              }
            }
          }
        }
      }
      if (needClip) g.restore()
    }
  }

  // ------------------------------------------------------------ tunnels & overpasses

  /**
   * One segment of tunnel: concrete walls, cream tile band, sodium roof bars,
   * plus electric neon teal/amber light coves inside Neo Boston / Mill Towns city tunnels.
   */
  function tunnelSlice(sl: Slice) {
    const seg = sl.seg
    const c = seg.centers[0]!
    const city = biomeOf(seg) === 'city'
    const l1 = sx(c - TUNNEL_WALL, sl.s1, sl.x1)
    const r1 = sx(c + TUNNEL_WALL, sl.s1, sl.x1)
    const l2 = sx(c - TUNNEL_WALL, sl.s2, sl.x2)
    const r2 = sx(c + TUNNEL_WALL, sl.s2, sl.x2)
    const c1 = sl.y1 - TUNNEL_H * sl.s1
    const c2 = sl.y2 - TUNNEL_H * sl.s2
    const b = Math.floor(seg.index / 2) % 2
    const wall = b ? '#3c3e56' : '#34364e'
    const roof = b ? '#23253c' : '#1d1f34'
    pfill(g, [l1, sl.y1, l1, c1, l2, c2, l2, sl.y2], wall)
    pfill(g, [r1, sl.y1, r1, c1, r2, c2, r2, sl.y2], wall)
    pfill(g, [l1, c1, r1, c1, r2, c2, l2, c2], roof)
    const tile = b ? '#a89e88' : '#978d78'
    const t1 = sl.y1 - TUNNEL_H * 0.4 * sl.s1
    const t2 = sl.y2 - TUNNEL_H * 0.4 * sl.s2
    pfill(g, [l1, sl.y1, l1, t1, l2, t2, l2, sl.y2], tile)
    pfill(g, [r1, sl.y1, r1, t1, r2, t2, r2, sl.y2], tile)
    pline(g, l1, t1, l2, t2, city ? TEAL : '#d8ceb4')
    pline(g, r1, t1, r2, t2, city ? TEAL : '#d8ceb4')
    if (city) {
      // Electric neon wall strip high on each city tunnel wall.
      const n1 = sl.y1 - TUNNEL_H * 0.82 * sl.s1
      const n2 = sl.y2 - TUNNEL_H * 0.82 * sl.s2
      const neonCol = Math.floor(seg.index / 6) % 2 === 0 ? TEAL : ORANGE
      pline(g, l1, n1, l2, n2, neonCol)
      pline(g, r1, n1, r2, n2, neonCol)
    }
    if (seg.index % 2 === 0) {
      pline(g, l1, sl.y1, l1, c1, '#2a2c42')
      pline(g, r1, sl.y1, r1, c1, '#2a2c42')
    }
    if (seg.index % 4 === 0) {
      const lw = 0.28
      const m1 = sx(c, sl.s1, sl.x1)
      const m2 = sx(c, sl.s2, sl.x2)
      const hw1 = lw * ROAD_W * sl.s1
      const hw2 = lw * ROAD_W * sl.s2
      const barCol = city && seg.index % 8 === 0 ? TEAL : '#ffb83c'
      pfill(g, [m1 - hw1, c1 + 1, m1 + hw1, c1 + 1, m2 + hw2, c2 + 1, m2 - hw2, c2 + 1], barCol)
      pline(g, m1 - hw1, c1 + 1, m1 + hw1, c1 + 1, city && seg.index % 8 === 0 ? CREAM : '#fff0b0')
    }
  }

  /** An overhead bridge: highway overpass, neon mill overpass, or red New England covered bridge. */
  function overpassSlice(sl: Slice, kind: OverpassKind, isEntry: boolean, ui: FrameUI) {
    const seg = sl.seg
    const c = seg.centers[0]!
    if (kind === 'covered') {
      const l1 = sx(c - 1.24, sl.s1, sl.x1)
      const r1 = sx(c + 1.24, sl.s1, sl.x1)
      const l2 = sx(c - 1.24, sl.s2, sl.x2)
      const r2 = sx(c + 1.24, sl.s2, sl.x2)
      const eave1 = sl.y1 - 2100 * sl.s1
      const eave2 = sl.y2 - 2100 * sl.s2
      const peak1 = sl.y1 - 2900 * sl.s1
      const peak2 = sl.y2 - 2900 * sl.s2
      const m1 = sx(c, sl.s1, sl.x1)
      const m2 = sx(c, sl.s2, sl.x2)
      const b = seg.index % 2 === 0
      const wood = col(b ? '#8e2b2b' : '#7a2224')
      const roof = col(b ? '#443540' : '#3a2c38')
      const beam = col('#523228')
      // Timber clapboard side walls & pitched roof rafters.
      pfill(g, [l1, sl.y1, l1, eave1, l2, eave2, l2, sl.y2], wood)
      pfill(g, [r1, sl.y1, r1, eave1, r2, eave2, r2, sl.y2], wood)
      pfill(g, [l1, eave1, m1, peak1, m2, peak2, l2, eave2], roof)
      pfill(g, [r1, eave1, m1, peak1, m2, peak2, r2, eave2], roof)
      if (b) {
        pline(g, l1, sl.y1, l1, eave1, beam)
        pline(g, r1, sl.y1, r1, eave1, beam)
        pline(g, l1, eave1, r1, eave1, beam)
      }
      // Warm glowing oil lanterns hanging under the rafters every third segment.
      if (seg.index % 3 === 0 && sl.s1 * ROAD_W > 18) {
        const lr = Math.max(1, Math.round(70 * sl.s1))
        pdisc(g, m1, eave1 + lr * 2, lr, '#ffb83c')
        prect(g, m1, eave1 + lr * 2, 1, 1, '#fff4cc')
      }
      if (isEntry) {
        // Classic white-trimmed red wooden gable portal.
        const pw = Math.max(1, 90 * sl.s1)
        const trim = col('#e8dcc4')
        pfill(g, [l1 - pw, eave1, m1, peak1 - pw, r1 + pw, eave1], col('#a83232'))
        pline(g, l1 - pw, eave1, m1, peak1 - pw, trim)
        pline(g, m1, peak1 - pw, r1 + pw, eave1, trim)
        prect(g, l1 - pw, eave1, pw, sl.y1 - eave1, trim)
        prect(g, r1, eave1, pw, sl.y1 - eave1, trim)
      }
      return
    }
    // Highway / neon overpass span.
    const l1 = sx(c - 1.45, sl.s1, sl.x1)
    const r1 = sx(c + 1.45, sl.s1, sl.x1)
    const deckY = sl.y1 - 2450 * sl.s1
    const deckH = Math.max(2, 540 * sl.s1)
    const spanL = sx(c - 6, sl.s1, sl.x1)
    const spanR = sx(c + 6, sl.s1, sl.x1)
    const pierW = Math.max(1, 220 * sl.s1)
    const concrete = col('#4c5068')
    const hi = col('#727690')
    const dark = col('#2b2e44')
    if (isEntry || seg.index % 2 === 0) {
      prect(g, l1 - pierW, deckY + deckH, pierW, sl.y1 - (deckY + deckH), concrete)
      prect(g, r1, deckY + deckH, pierW, sl.y1 - (deckY + deckH), concrete)
    }
    prect(g, spanL, deckY, spanR - spanL, deckH, dark)
    if (isEntry) {
      prect(g, spanL, deckY, spanR - spanL, Math.max(1, deckH * 0.25), hi)
      prect(g, spanL, deckY + deckH - 1, spanR - spanL, 1, kind === 'neon' ? TEAL : col('#a8a090'))
      if (kind === 'neon') {
        // Neon strip & streaking overhead traffic lights across the overpass!
        prect(g, spanL, deckY + Math.round(deckH * 0.45), spanR - spanL, 1, ORANGE)
        const carX = spanL + wrap((ui.reduced ? 0.35 : ui.now * 0.28) * (spanR - spanL), Math.max(10, spanR - spanL))
        prect(g, carX, deckY - Math.max(1, Math.round(90 * sl.s1)), Math.max(2, Math.round(280 * sl.s1)), Math.max(1, Math.round(90 * sl.s1)), GOLD)
      }
    }
  }

  /** The face around the tunnel entrance: a brick block in town, a cut of granite in the hills. */
  function tunnelMouth(sl: Slice, biome: Biome) {
    const c = sl.seg.centers[0]!
    const s = sl.s1
    const y = sl.y1
    const l = sx(c - TUNNEL_WALL, s, sl.x1)
    const r = sx(c + TUNNEL_WALL, s, sl.x1)
    const top = y - TUNNEL_H * s
    const city = biome === 'city'
    const faceH = TUNNEL_H * s * (city ? 2.4 : 3.2)
    const faceW = ROAD_W * s * (city ? 9 : 12)
    const m = sx(c, s, sl.x1)
    const face = col('#5c3c3e')
    const litEdge = col(city ? '#7c5450' : '#7c80a0')
    if (city) {
      pfill(g, [m - faceW / 2, y, m - faceW / 2, y - faceH, m + faceW / 2, y - faceH, m + faceW / 2, y, r, y, r, top, l, top, l, y], face)
      prect(g, m - faceW / 2, y - faceH, faceW, 1, litEdge)
      if (faceW > 16) {
        const cw = Math.max(2, faceW / 18)
        g.fillStyle = '#f4b83c'
        for (let yy = y - faceH + cw; yy < top - cw * 0.5; yy += cw * 1.3) {
          for (let xx = m - faceW / 2 + cw * 0.5; xx < m + faceW / 2 - cw; xx += cw * 1.4) {
            if (Math.sin(xx * 0.37 + yy * 0.71) > 0.2) g.fillRect(Math.round(xx), Math.round(yy), Math.max(1, Math.round(cw * 0.5)), Math.max(1, Math.round(cw * 0.6)))
          }
        }
      }
    } else {
      const pts: number[] = []
      const n = 14
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const hx = m - faceW / 2 + faceW * t
        const bump = Math.sin(t * Math.PI) * (0.85 + 0.15 * Math.sin(t * 9 + 1))
        pts.push(hx, y - faceH * bump)
      }
      const rim = pts.slice()
      pts.push(m + faceW / 2, y, r, y, r, top, l, top, l, y)
      const pat = g.createPattern(rockTile(hour.key, col), 'repeat')!
      const k = Math.max(1, Math.round(ROAD_W * s * 0.035))
      pat.setTransform(new DOMMatrix([k, 0, 0, k, Math.round(m), Math.round(y)]))
      pfill(g, pts, pat)
      for (let i = 0; i < n; i++) pline(g, rim[i * 2]!, rim[i * 2 + 1]!, rim[i * 2 + 2]!, rim[i * 2 + 3]!, i < n / 2 ? litEdge : col('#383a50'))
    }
    const pw = Math.max(1, 70 * s)
    const stone = col('#a8a090')
    prect(g, l - pw, top - pw, r - l + pw * 2, pw, stone)
    prect(g, l - pw, top, pw, y - top, stone)
    prect(g, r, top, pw, y - top, stone)
    prect(g, l - pw, top - pw, r - l + pw * 2, 1, city ? TEAL : col('#d0c8b4'))
  }

  // ------------------------------------------------------------ props & landmarks

  function drawProp(p: RoadProp, seg: RoadSegment, sl: Slice, ui: FrameUI) {
    const s = sl.s1
    const lat = worldX(seg, p.side, p.rel)
    const x = sx(lat, s, sl.x1)
    const y = Math.round(sl.y1)
    const u = s
    if (x < -SW * 0.6 || x > SW * 1.6) return
    switch (p.kind) {
      case 'gore': return gore(x, y, u, p.label ?? '')
      case 'chevron': return chevron(x, y, u)
      case 'gantry': return gantry(x, y, u, p.label ?? '', ui, seg)
      case 'landmark': return drawLandmark(x, y, u, (p.label as LandmarkStyle) ?? 'citgo', ui)
    }
    const right = lat > seg.centers[0]!
    const a = propArt(p, biomeOf(seg), (right ? 1 : -1) === seaSide(seg.node))
    if (!a) return
    const pc = pic(a[0])
    if (!pc) return
    const flip = p.kind === 'lamp' ? right : (p.kind === 'tree' || p.kind === 'rock' || p.kind === 'bush') && p.v > 0.5
    stand(pc, x, y, a[1] * u, flip)
  }

  /** Scenic handcrafted pixel landmarks along every branching route. */
  function drawLandmark(x: number, y: number, u: number, style: LandmarkStyle, ui: FrameUI) {
    const h = 4400 * u
    if (h < 4) return
    const pulse = ui.reduced ? true : Math.floor(ui.now * 3) % 2 === 0
    switch (style) {
      case 'citgo': {
        // Iconic glowing Kenmore / Citgo neon sign over Neo Boston.
        const w = h * 0.72
        const top = y - h
        post(x - w * 0.34, top + w * 0.85, Math.max(1, w * 0.08), h - w * 0.85)
        post(x + w * 0.26, top + w * 0.85, Math.max(1, w * 0.08), h - w * 0.85)
        prect(g, x - w / 2, top, w, w * 0.85, '#f0eee8')
        prect(g, x - w / 2, top, w, Math.max(1, w * 0.06), TEAL)
        prect(g, x - w / 2, top + w * 0.79, w, Math.max(1, w * 0.06), TEAL)
        // Blazing red neon triangle!
        pfill(g, [x, top + w * 0.14, x - w * 0.34, top + w * 0.7, x + w * 0.34, top + w * 0.7], pulse ? RED : '#ff4c58')
        if (w > 18) pfill(g, [x, top + w * 0.28, x - w * 0.16, top + w * 0.58, x + w * 0.16, top + w * 0.58], '#fff0d0')
        break
      }
      case 'beacon': {
        // Tall striped Cape Ann Lighthouse with blazing lantern room.
        const w = h * 0.3
        const top = y - h
        pfill(g, [x - w * 0.7, y, x - w * 0.38, top + h * 0.18, x + w * 0.38, top + h * 0.18, x + w * 0.7, y], col('#ebe4d4'))
        prect(g, x - w * 0.52, y - h * 0.55, w * 1.04, h * 0.16, col(RED))
        prect(g, x - w * 0.45, top + h * 0.12, w * 0.9, h * 0.08, col(INK))
        prect(g, x - w * 0.32, top + h * 0.05, w * 0.64, h * 0.1, pulse ? '#fff4b8' : GOLD)
        pfill(g, [x - w * 0.4, top + h * 0.06, x, top - h * 0.04, x + w * 0.4, top + h * 0.06], col(RED))
        break
      }
      case 'clocktower': {
        // Red brick New England mill clocktower glowing at night.
        const w = h * 0.38
        const top = y - h
        prect(g, x - w / 2, top + h * 0.2, w, h * 0.8, col('#783638'))
        pfill(g, [x - w * 0.6, top + h * 0.22, x, top, x + w * 0.6, top + h * 0.22], col('#2c3048'))
        const cr = Math.max(2, w * 0.32)
        const cy = top + h * 0.38
        pdisc(g, x, cy, cr, '#fff2c8')
        pline(g, x, cy, x, cy - cr * 0.65, INK)
        pline(g, x, cy, x + cr * 0.5, cy + cr * 0.2, INK)
        break
      }
      case 'drivein': {
        // Starlight Drive-In outdoor movie screen glowing under midnight stars.
        const w = h * 1.15
        const sh = h * 0.56
        const top = y - h * 0.86
        post(x - w * 0.36, top + sh, Math.max(1, w * 0.06), y - (top + sh))
        post(x + w * 0.3, top + sh, Math.max(1, w * 0.06), y - (top + sh))
        prect(g, x - w / 2, top, w, sh, col('#e6dcc4'))
        prect(g, x - w * 0.46, top + sh * 0.08, w * 0.92, sh * 0.84, '#1b2654')
        // Tiny bright pixel movie frame playing on the screen!
        pdisc(g, x + w * 0.22, top + sh * 0.3, Math.max(1, sh * 0.14), GOLD)
        prect(g, x - w * 0.34, top + sh * 0.62, w * 0.68, Math.max(1, sh * 0.14), RED)
        prect(g, x - w * 0.22, top + sh * 0.48, w * 0.4, Math.max(1, sh * 0.14), CREAM)
        break
      }
      case 'moose-tower': {
        // Timber fire lookout cabin on stilts with glowing lantern window.
        const w = h * 0.52
        const top = y - h
        pline(g, x - w * 0.45, y, x - w * 0.25, top + h * 0.26, col('#6a523c'))
        pline(g, x + w * 0.45, y, x + w * 0.25, top + h * 0.26, col('#6a523c'))
        pline(g, x - w * 0.38, y - h * 0.35, x + w * 0.32, top + h * 0.35, col('#544030'))
        pline(g, x + w * 0.38, y - h * 0.35, x - w * 0.32, top + h * 0.35, col('#544030'))
        prect(g, x - w * 0.4, top + h * 0.12, w * 0.8, h * 0.16, col('#7a5838'))
        prect(g, x - w * 0.3, top + h * 0.15, w * 0.6, h * 0.08, '#ffc848')
        pfill(g, [x - w * 0.52, top + h * 0.12, x, top, x + w * 0.52, top + h * 0.12], col('#3c4458'))
        break
      }
      case 'old-man': {
        // Jagged granite profile crag towering over Granite Notch.
        const w = h * 0.9
        const top = y - h
        pfill(g, [
          x - w * 0.5, y,
          x - w * 0.42, top + h * 0.22,
          x - w * 0.18, top,
          x + w * 0.22, top + h * 0.12,
          x + w * 0.08, top + h * 0.24,
          x + w * 0.32, top + h * 0.34,
          x + w * 0.12, top + h * 0.44,
          x + w * 0.24, top + h * 0.54,
          x + w * 0.1, top + h * 0.68,
          x + w * 0.42, y,
        ], col('#5a5e78'))
        pline(g, x - w * 0.18, top, x + w * 0.22, top + h * 0.12, col('#9aa2c4'))
        break
      }
      case 'icefall': {
        // Frozen cyan-and-white waterfall shimmering beside Frost Hollow.
        const w = h * 0.78
        const top = y - h
        pfill(g, [x - w * 0.5, y, x - w * 0.32, top, x + w * 0.35, top + h * 0.08, x + w * 0.5, y], col('#6c84b4'))
        prect(g, x - w * 0.2, top + h * 0.06, w * 0.38, h * 0.94, '#b8e8ff')
        prect(g, x - w * 0.1, top + h * 0.1, w * 0.16, h * 0.88, pulse ? '#ffffff' : TEAL)
        break
      }
      case 'sugar-shack': {
        // Red New England maple sugar house with rising white steam puffs!
        const w = h * 0.85
        const bh = h * 0.55
        const top = y - bh
        prect(g, x - w / 2, top, w, bh, col('#9e3430'))
        pfill(g, [x - w * 0.56, top, x, top - bh * 0.45, x + w * 0.56, top], col('#4a4452'))
        prect(g, x - w * 0.28, top + bh * 0.32, w * 0.22, bh * 0.28, '#ffc858')
        prect(g, x + w * 0.1, top + bh * 0.32, w * 0.22, bh * 0.28, '#ffc858')
        prect(g, x + w * 0.18, top - bh * 0.62, Math.max(2, w * 0.12), bh * 0.4, col('#666a7c'))
        // Rising steam dots.
        const drift = ui.reduced ? 0 : Math.floor(ui.now * 8) % 6
        pdisc(g, x + w * 0.24 + drift * 0.4, top - bh * 0.72 - drift, Math.max(1, w * 0.08), '#f0f0f8')
        break
      }
      case 'chalet': {
        // Alpine A-frame ski chalet glowing at snow line.
        const w = h * 0.92
        const top = y - h * 0.78
        pfill(g, [x - w * 0.55, y, x, top, x + w * 0.55, y], col('#563e34'))
        pline(g, x - w * 0.55, y, x, top, '#eef4ff')
        pline(g, x + w * 0.55, y, x, top, '#eef4ff')
        prect(g, x - w * 0.18, y - h * 0.42, w * 0.36, h * 0.24, '#ffd060')
        prect(g, x - w * 0.02, y - h * 0.42, Math.max(1, w * 0.04), h * 0.24, col('#3c2b24'))
        break
      }
      case 'observatory': {
        // Mount Washington Observatory white dome + red/white striped beacon tower.
        const w = h * 0.9
        const top = y - h
        const domeY = y - h * 0.34
        prect(g, x - w * 0.48, domeY, w * 0.6, h * 0.34, col('#d8dce8'))
        pdisc(g, x - w * 0.18, domeY, Math.max(2, w * 0.28), col('#eef2fa'))
        prect(g, x - w * 0.28, domeY + h * 0.08, w * 0.2, h * 0.1, '#ffd060')
        // Tall red/white striped weather tower.
        const tx = x + w * 0.28
        const tw = Math.max(2, w * 0.12)
        for (let k = 0; k < 6; k++) {
          prect(g, tx - tw / 2, top + h * 0.12 + k * (h * 0.88 / 6), tw, h * 0.88 / 6 + 1, k % 2 === 0 ? col(RED) : col('#f0f2f8'))
        }
        pdisc(g, tx, top + h * 0.1, Math.max(1, tw * 0.7), pulse ? '#ff3848' : '#7a1c24')
        break
      }
      default: {
        // Scenic highway lookout / trestle / pier / granite gateway sign structure.
        const w = h * 0.75
        const top = y - h * 0.76
        post(x - w * 0.32, top + h * 0.34, Math.max(1, w * 0.08), y - (top + h * 0.34))
        post(x + w * 0.24, top + h * 0.34, Math.max(1, w * 0.08), y - (top + h * 0.34))
        signBoard(x - w / 2, top, w, h * 0.36, style === 'pier' ? 'LOON PIER' : style === 'trestle' ? 'TRESTLE' : style === 'monoliths' ? 'THE NOTCH' : 'SCENIC', '#3c2a22', GOLD)
        prect(g, x - w * 0.45, top - Math.max(1, h * 0.04), w * 0.9, Math.max(1, h * 0.04), pulse ? GOLD : ORANGE)
        break
      }
    }
  }

  /** A highway sign: a green board with a cream line round it, lettered in the 5x7 face when it fits. */
  function signBoard(x: number, y: number, w: number, h: number, label: string, fill = SIGN_GREEN, ink = CREAM) {
    prect(g, x, y, w, h, col(fill))
    if (w > 8 && h > 5) {
      const e = col(ink)
      prect(g, x + 1, y + 1, w - 2, 1, e)
      prect(g, x + 1, y + h - 2, w - 2, 1, e)
      prect(g, x + 1, y + 1, 1, h - 2, e)
      prect(g, x + w - 2, y + 1, 1, h - 2, e)
    }
    if (!label) return
    const inner = w - 8
    const n = Math.max(1, Math.floor(Math.min(((h - 6) * 0.7) / 7, inner / Math.max(1, bigTextWidth(label, 1)))))
    if (bigTextWidth(label, n) <= inner && h - 6 >= 7 * n) {
      drawBigText(g, label, Math.round(x + (w - bigTextWidth(label, n)) / 2), Math.round(y + (h - 7 * n) / 2), n, col(ink))
    } else if (w > 6) {
      prect(g, x + w * 0.2, y + h / 2, w * 0.6, 1, col(ink))
    }
  }

  function post(x: number, y: number, w: number, h: number) {
    prect(g, x, y, w, h, col(STEEL[0]))
    if (w >= 3) {
      prect(g, x, y, 1, h, col(STEEL[1]))
      prect(g, x + w - 1, y, 1, h, col(STEEL[2]))
    }
  }

  /** The sign in the fork's gore: two roads, two names. */
  function gore(x: number, y: number, u: number, label: string) {
    const w = 3600 * u
    if (w < 4) return
    const h = w * 0.42
    const top = y - h - 700 * u
    post(x - 60 * u, top + h, Math.max(1, 120 * u), 700 * u)
    const [l, r] = label.split('|')
    signBoard(x - w / 2, top, w, h, '')
    const inner = w * 0.9
    const n = Math.max(1, Math.floor((h * 0.25) / 7))
    for (const [text, row, left] of [[`← ${l ?? ''}`, 0.3, true], [`${r ?? ''} →`, 0.7, false]] as const) {
      const tw = bigTextWidth(text, n)
      if (tw > inner || h * 0.3 < 7 * n) {
        prect(g, x - w * 0.3, top + h * row, w * 0.6, 1, col(CREAM))
        continue
      }
      drawBigText(g, text, Math.round(left ? x - w * 0.45 : x + w * 0.45 - tw), Math.round(top + h * row - (7 * n) / 2), n, col(CREAM))
    }
  }

  function chevron(x: number, y: number, u: number) {
    const h = 700 * u
    if (h < 2) return
    const w = h * 0.9
    const top = y - h
    post(x - h * 0.04, top + h * 0.5, Math.max(1, h * 0.08), h * 0.5)
    prect(g, x - w / 2, top, w, h * 0.5, col('#e0b020'))
    const k = col(INK)
    pline(g, x - w * 0.1, top + h * 0.1, x - w * 0.35, top + h * 0.25, k)
    pline(g, x - w * 0.35, top + h * 0.25, x - w * 0.1, top + h * 0.4, k)
    pline(g, x + w * 0.1, top + h * 0.1, x + w * 0.35, top + h * 0.25, k)
    pline(g, x + w * 0.35, top + h * 0.25, x + w * 0.1, top + h * 0.4, k)
  }

  /** A steel gantry over the road: the start, a fork's direction board, a checkpoint, the goal. */
  function gantry(x: number, y: number, u: number, label: string, ui: FrameUI, seg: RoadSegment) {
    const w = ROAD_W * 2.5 * u
    const h = 2700 * u
    if (w < 4) return
    const leg = Math.max(1, 140 * u)
    post(x - w / 2 - leg, y - h, leg, h)
    post(x + w / 2, y - h, leg, h)
    const bh = h * 0.24
    const goal = label === 'GOAL'
    const start = label === 'START'
    const fork = label.includes('|')
    if (fork) {
      // Classic OutRun dual-shield interstate overhead highway signs with flashing amber beacons.
      const [l, r] = label.split('|')
      const finalFork = seg.col === STAGE_COUNT - 2
      const leftTxt = finalFork ? `← ${destinationLetter(seg.node)} ${l ?? ''}` : `← ${l ?? ''}`
      const rightTxt = finalFork ? `${r ?? ''} ${destinationLetter(seg.node + 1)} →` : `${r ?? ''} →`
      const fw = ROAD_W * 2.9 * u
      const trussH = Math.max(1, 90 * u)
      const boardY = y - h - bh * 0.16
      const boardH = bh * 1.24
      // Steel truss beam connecting the two shields.
      prect(g, x - fw / 2 - leg, boardY + boardH * 0.45, fw + leg * 2, trussH, col(STEEL[0]))
      const gap = Math.max(2, 110 * u)
      const sw = (fw + leg * 2 - gap) / 2
      const lx0 = x - fw / 2 - leg
      const rx0 = lx0 + sw + gap
      signBoard(lx0, boardY, sw, boardH, '')
      signBoard(rx0, boardY, sw, boardH, '')
      // Twin flashing amber highway caution lamps above each shield.
      if (sw > 12) {
        const blinkL = ui.reduced || Math.floor(ui.now * 4) % 2 === 0
        const lampW = Math.max(2, Math.round(130 * u))
        const lampH = Math.max(1, Math.round(90 * u))
        prect(g, lx0 + sw * 0.22, boardY - lampH - 1, lampW, lampH, blinkL ? GOLD : '#6a4c1e')
        prect(g, rx0 + sw * 0.78 - lampW, boardY - lampH - 1, lampW, lampH, blinkL ? '#6a4c1e' : GOLD)
      }
      const n = Math.max(1, Math.floor((boardH * 0.42) / 7))
      const inner = sw - 4
      for (const [bx, text, short] of [[lx0, leftTxt, `← ${l ?? ''}`], [rx0, rightTxt, `${r ?? ''} →`]] as const) {
        let pickTxt = text
        let s = n
        while (s > 1 && bigTextWidth(pickTxt, s) > inner) s--
        if (bigTextWidth(pickTxt, s) > inner) pickTxt = short
        const tw = bigTextWidth(pickTxt, s)
        if (tw <= inner && boardH >= 7 * s + 3) {
          drawBigText(g, pickTxt, Math.round(bx + (sw - tw) / 2), Math.round(boardY + (boardH - 7 * s) / 2), s, col(CREAM))
        } else if (sw > 6) {
          prect(g, bx + sw * 0.16, boardY + boardH * 0.5, sw * 0.68, 1, col(CREAM))
        }
      }
      return
    }
    if (goal || start) signBoard(x - w / 2 - leg, y - h, w + leg * 2, bh, label, '#e8dcc0', INK)
    else signBoard(x - w / 2 - leg, y - h, w + leg * 2, bh, label)
    if (goal || start) {
      const nq = 16
      const cw = w / nq
      for (let i = 0; i < nq; i++) prect(g, x - w / 2 + i * cw, y - h + bh, cw, Math.max(1, cw * 0.4), i % 2 ? col('#e8dcc0') : col(INK))
      if (start) {
        const lr = Math.max(1, 150 * u)
        const ly = y - h + bh + cw * 0.4 + lr * 1.6
        prect(g, x - lr * 6, ly - lr * 1.4, lr * 12, lr * 2.8, INK)
        for (let i = 0; i < 4; i++) {
          const green = startLamps >= 4
          const on = green || i < startLamps
          const c = green ? '#4cf08c' : i < 3 ? '#ff3848' : '#4cf08c'
          pdisc(g, x + (i - 1.5) * lr * 2.8, ly, lr, on ? c : mix(c, INK, 0.75))
        }
      }
      return
    }
    for (let i = 0; i < 6; i++) {
      const on = ui.reduced || Math.floor(ui.now * 4 + i) % 2 === 0
      const lx = x - w / 2 + (i + 0.5) * (w / 6)
      prect(g, lx - 60 * u, y - h + bh + 40 * u, 120 * u, Math.max(1, 80 * u), on ? '#ffb83c' : '#5a4420')
    }
  }

  // ------------------------------------------------------------ slipstream & weather

  /** Crisp animated slipstream wind ribbons funneling from the drafted car to Nova's hood. */
  function drawDraftRibbons(state: OutrunState, ui: FrameUI) {
    if (ui.reduced || !draftBox || state.draft < 0.14 || ui.phase !== 'play') return
    const targetX = carScreenX || SW / 2
    const targetY = (carScreenY || carBaseY) - 34
    const color = state.draft >= 0.65 ? GOLD : TEAL
    for (const side of [-1, 1] as const) {
      const sx0 = draftBox.x + side * draftBox.w * 0.48
      const sy0 = draftBox.y
      const ex = targetX + side * 44
      const ey = targetY
      for (let k = 0; k < 3; k++) {
        const phase = (ui.now * 3.4 + k / 3) % 1
        const p2 = Math.min(1, phase + 0.22)
        const ax = sx0 + (ex - sx0) * phase
        const ay = sy0 + (ey - sy0) * phase
        const bx = sx0 + (ex - sx0) * p2
        const by = sy0 + (ey - sy0) * p2
        pline(g, ax, ay, bx, by, k === 0 && state.draft > 0.6 ? CREAM : color)
      }
    }
  }

  /** Crisp pixel-art weather particles: rain, snow, autumn leaves, midnight fireflies. */
  function drawWeather(state: OutrunState, ui: FrameUI) {
    if (state.inTunnel) return
    const seg = segmentAt(state, state.position)
    const def = stageDef(seg.col, seg.node)
    const w = def.weather
    const ratio = state.speed / MAX_SPEED
    if (w === 'rain' || w === 'storm') {
      const count = w === 'storm' ? 42 : 28
      const slant = Math.round(-state.steer * 6 - seg.curve * 0.9)
      const spd = ui.reduced ? 0 : ui.now * (w === 'storm' ? 320 : 240)
      g.fillStyle = w === 'storm' ? '#dce8ff' : '#a6c4f0'
      for (let i = 0; i < count; i++) {
        const x = Math.round(wrap(hash2(i, 1, 71) * SW + slant * (spd * 0.01 + i), SW))
        const y = Math.round(wrap(hash2(i, 2, 73) * SH + spd * (0.75 + hash2(i, 3, 79) * 0.5), SH))
        const len = w === 'storm' ? 7 : 5
        pline(g, x, y, x + Math.round(slant * 0.35), y + len, i % 4 === 0 ? '#eef4ff' : '#9ab8e8')
      }
      return
    }
    if (w === 'snow') {
      const count = 38
      const t = ui.reduced ? 0 : ui.now
      for (let i = 0; i < count; i++) {
        const ang = hash2(i, 5, 83) * Math.PI * 2
        const prog = wrap(hash2(i, 6, 89) + t * (0.35 + ratio * 0.45 + hash2(i, 7, 97) * 0.3), 1)
        const r = prog * prog * Math.max(SW, SH) * 0.72
        const x = Math.round(SW / 2 + Math.cos(ang) * r - state.steer * prog * 28)
        const y = Math.round(HY * 0.85 + Math.sin(ang) * r * 0.75 + prog * 18)
        if (x < 0 || x >= SW || y < 0 || y >= SH) continue
        const sz = prog > 0.68 ? 2 : 1
        g.fillStyle = i % 3 === 0 ? '#eef6ff' : '#c6daf8'
        g.fillRect(x, y, sz, sz)
      }
      return
    }
    if (w === 'leaves') {
      const count = 20
      const t = ui.reduced ? 0 : ui.now
      const palette = [RED, ORANGE, GOLD]
      for (let i = 0; i < count; i++) {
        const prog = wrap(hash2(i, 9, 101) + t * (0.28 + ratio * 0.35), 1)
        const x = Math.round(wrap(hash2(i, 10, 103) * SW + Math.sin(t * 2.5 + i) * 18 + t * 24, SW))
        const y = Math.round(HY * 0.65 + prog * (SH - HY * 0.55))
        g.fillStyle = palette[i % 3]!
        g.fillRect(x, y, 2, prog > 0.55 ? 2 : 1)
      }
      return
    }
    // Midnight Barn Country fireflies hovering over the fields.
    if (def.biome === 'farms' && def.sky === 'midnight') {
      const t = ui.reduced ? 0 : ui.now
      for (let i = 0; i < 14; i++) {
        if (!ui.reduced && Math.sin(t * 3.2 + i * 2.1) < 0) continue
        const side = i % 2 === 0 ? -1 : 1
        const x = Math.round(SW / 2 + side * (SW * 0.22 + hash2(i, 11, 107) * SW * 0.28) + Math.sin(t + i) * 6)
        const y = Math.round(HY + 6 + hash2(i, 12, 109) * (SH - HY) * 0.45 + Math.cos(t * 1.4 + i) * 3)
        g.fillStyle = i % 3 === 0 ? GOLD : '#ffd86a'
        g.fillRect(x, y, 1, 1)
      }
    }
  }

  // ------------------------------------------------------------ the player

  function drawPlayer(state: OutrunState, ui: FrameUI) {
    const s = F / camDist
    let x = SW / 2 + (state.playerX - camX) * ROAD_W * s
    let y = carBaseY
    const w = CAR_PX
    const ratio = state.speed / MAX_SPEED
    // Drift adds expressive tail-out visual lean.
    let panel = state.steer * 0.55 + state.drift * 0.35 + (state.skid > 0.1 && state.driftDir === 0 ? -Math.sign(state.steer) * state.skid * 0.25 : 0)
    let roll = 0
    const buzz = ui.reduced ? 0 : (state.offroad ? 1 : 0.5) * ratio * Math.sign(Math.sin(ui.now * (state.offroad ? 60 : 35)))
    y += buzz - Math.max(0, state.bodyY - roadY(state, state.position)) * s
    const c = state.crash
    if (c) {
      const t = c.t / c.dur
      if (c.kind === 'spin') {
        panel = Math.sin(t * Math.PI * 5) * 0.9
      } else if (c.kind === 'tumble') {
        const k = Math.min(1, t / 0.8)
        const air = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k * 0.6) * (k < 1 ? 1 : 0)
        y -= ui.reduced ? 0 : air * SH * 0.16
        roll = ui.reduced ? 0 : c.dir * Math.min(1, k * 1.1) * Math.PI * 2
        panel = k < 1 ? Math.sin(t * 9) * 0.8 : 0
      } else {
        x += ui.reduced ? 0 : Math.sign(Math.sin(ui.now * 70)) * 2
      }
    }
    x = Math.max(w * 0.45, Math.min(SW - w * 0.45, x))
    flame = Math.max(0, flame - ui.dt * 7)
    if (panel > 0.2) frame = 'car-right'
    else if (panel < -0.2) frame = 'car-left'
    else if (Math.abs(panel) < 0.1) frame = 'car'
    const seg = segmentAt(state, state.position)
    const dim = (state.inTunnel && seg.index % 4 > 1) || !!seg.overpass
    const key = dim ? 'tunnel' : hour.key
    const shade = dim ? TUNNEL_SHADE : hour.shade
    const windy = !ui.reduced && !ui.paused && ratio > 0.12 && Math.floor(ui.now * (6 + ratio * 7 + (state.boostT > 0 ? 5 : 0))) % 2 === 1
    const p = windy ? art.flutter(frame, key, shade) : art.get(frame, key, shade)
    const px = Math.round(x)
    const py = Math.round(y)
    if (p) {
      if (roll) {
        g.save()
        g.translate(px, py - 40)
        g.rotate(roll)
        g.drawImage(p.c, -CAR_AX[frame], 40 - p.h)
        g.restore()
      } else {
        g.drawImage(p.c, px - CAR_AX[frame], py - p.h)
      }
    }
    // Exhaust flames: backfire pops OR roaring twin boost plumes!
    const boosting = state.boostT > 0 && !roll
    if ((flame > 0.25 || boosting) && !roll) {
      const turboBoost = state.boostKind === 'turbo'
      const flick = ui.reduced ? 0 : Math.floor(ui.now * 28) % 2
      for (const side of [-1, 1]) {
        const fx = px + side * 36 - 3
        if (boosting) {
          const outer = turboBoost ? TEAL : ORANGE
          const inner = turboBoost ? CREAM : GOLD
          const len = (turboBoost ? 8 : 5) + flick * 2
          prect(g, fx - 1, py - 15, 8, len, outer)
          prect(g, fx + 1, py - 14, 4, Math.max(2, len - 2), inner)
        } else {
          prect(g, fx, py - 15, 6, 3, ORANGE)
          prect(g, fx + 1, py - 14, 4, 2, GOLD)
          if (flame > 0.6) prect(g, fx + 1, py - 12, 4, 2, ORANGE)
        }
      }
    }
    carScreenX = x
    carScreenY = y
    if (state.scrape && !ui.reduced && !ui.paused && Math.random() < 0.8) sparks(x + state.scrape * w * 0.5, y - w * 0.12, 2, -state.scrape)

    // Drift sparks, tyre smoke, wet spray, snow rooster-tails & dirt dust.
    if (!ui.reduced && !ui.paused && ui.phase === 'play') {
      const weather = stageDef(seg.col, seg.node).weather
      const emitP = (n: number, kind: Particle['kind'], color: string) => {
        for (let i = 0; i < n; i++) {
          const side = Math.random() < 0.5 ? -1 : 1
          particles.push({
            x: x + side * w * 0.42 + (Math.random() - 0.5) * w * 0.1,
            y: y - 1,
            vx: ((Math.random() - 0.5) * 80 - state.steer * 60) / K,
            vy: (-30 - Math.random() * 60) / K,
            life: 0,
            max: 0.75 + Math.random() * 0.35,
            size: Math.max(1, w * (0.02 + Math.random() * 0.024)),
            color,
            kind,
          })
        }
      }
      // Controlled drift spits crisp sparks that heat up orange -> gold -> electric teal!
      if (state.driftDir !== 0 && !state.offroad) {
        const sparkCol = state.driftT >= DRIFT_SUPER_TIME ? TEAL : state.driftT >= DRIFT_BOOST_TIME ? GOLD : ORANGE
        const outerSide = -state.driftDir
        if (Math.random() < 0.85) {
          sparks(x + outerSide * w * 0.43, y - 4, state.driftT >= DRIFT_BOOST_TIME ? 3 : 2, outerSide * 0.7, sparkCol)
        }
        if (Math.random() < 0.65) emitP(1, 'smoke', weather === 'snow' ? '#e8f0ff' : col('#b4b0c6'))
      } else if (state.skid > 0.25 && Math.random() < state.skid * 0.7) {
        emitP(1, 'smoke', col('#b0acc0'))
      }
      // Wet rain spray or snow powder off rear wheels at speed.
      if (!state.inTunnel && !state.offroad && ratio > 0.45 && Math.random() < 0.42) {
        if (weather === 'rain' || weather === 'storm') emitP(1, 'spray', '#9ab8e4')
        else if (weather === 'snow') emitP(1, 'spray', '#e8f2ff')
      }
      if (state.offroad && ratio > 0.1) emitP(2, 'dust', col(GROUND[biomeOf(seg)][2]))
      if (c && c.kind !== 'bump' && c.t < c.dur * 0.8) emitP(2, 'smoke', col('#8e8aa0'))
      if (boosting && Math.random() < 0.6) {
        sparks(x + (Math.random() < 0.5 ? -36 : 36), y - 10, 1, 0, state.boostKind === 'turbo' ? TEAL : GOLD)
      }
    }
  }

  function stepParticles(dt: number) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]!
      p.life += dt
      if (p.life >= p.max) {
        particles.splice(i, 1)
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += ((p.kind === 'spark' ? 400 : p.kind === 'spray' ? 140 : -10) / K) * dt
    }
    if (particles.length > 320) particles.splice(0, particles.length - 320)
  }

  function drawParticles() {
    for (const p of particles) {
      const t = p.life / p.max
      const x = Math.round(p.x)
      const y = Math.round(p.y)
      if (p.kind === 'spark') {
        if (t > 0.7 && (Math.floor(p.life * 20) & 1)) continue
        g.fillStyle = t > 0.55 && p.color === GOLD ? ORANGE : p.color
        g.fillRect(x, y, 1, 1)
        continue
      }
      if (p.kind === 'spray') {
        g.fillStyle = p.color
        g.fillRect(x, y, 1, 1)
        continue
      }
      const r = Math.min(8, p.size * (1 + t * 2))
      const dens = 0.55 * (1 - t)
      g.fillStyle = p.color
      const n = Math.ceil(r)
      for (let yy = -n; yy <= n; yy++) {
        for (let xx = -n; xx <= n; xx++) {
          if (xx * xx + yy * yy > r * r) continue
          if (bayer(x + xx, y + yy) < dens) g.fillRect(x + xx, y + yy, 1, 1)
        }
      }
    }
  }

  /** Sparks from a point; `dir` biases them sideways (a wall scrape throws them away from the wall). */
  function sparks(x: number, y: number, n: number, dir = 0, color = GOLD) {
    for (let i = 0; i < n; i++) {
      particles.push({
        x, y,
        vx: ((Math.random() - 0.5) * 500 + dir * 260) / K,
        vy: (-Math.random() * 300) / K,
        life: 0,
        max: 0.36 + Math.random() * 0.28,
        size: 1,
        color,
        kind: 'spark',
      })
    }
  }

  // ------------------------------------------------------------ streaks

  /** Speed lines rushing out from the vanishing point once the car is flying: pixels, not light. */
  function drawStreaks(state: OutrunState, ui: FrameUI) {
    const ratio = state.speed / MAX_SPEED
    const boosting = state.boostT > 0
    const on = Math.max(0, (ratio - (boosting ? 0.62 : 0.82)) / 0.18) * (state.inTunnel ? 1.6 : 1) * (boosting ? 1.8 : 1)
    if (ui.reduced || on <= 0 || ui.phase !== 'play') {
      streaks.length = 0
      return
    }
    const R = Math.hypot(SW, SH) * 0.6
    const targetCount = boosting ? 24 : 12
    while (streaks.length < targetCount) streaks.push({ a: Math.random() * Math.PI * 2, r: R * (0.25 + Math.random() * 0.75) })
    if (streaks.length > targetCount) streaks.length = targetCount
    g.fillStyle = boosting ? (state.boostKind === 'turbo' ? TEAL : GOLD) : col(CREAM)
    for (const st of streaks) {
      st.r += R * ui.dt * (1.2 + ratio * 1.6 + (boosting ? 1.1 : 0)) * (st.r / R + 0.2)
      if (st.r > R) {
        st.a = Math.random() * Math.PI * 2
        st.r = R * (0.25 + Math.random() * 0.2)
      }
      const dx = Math.cos(st.a)
      const dy = Math.sin(st.a)
      if (dy > 0.2 && Math.abs(dx) < 0.75) continue
      const dots = boosting ? 3 : 2
      for (let k = 0; k < dots; k++) {
        const rr = st.r + k * st.r * 0.075
        g.fillRect(Math.round(SW / 2 + dx * rr), Math.round(HY + dy * rr * 0.8), 1, 1)
      }
    }
  }

  // ------------------------------------------------------------ the ending

  /** Draws a miniature glowing 15-node Route Pyramid Map onto any pixel canvas. */
  function drawGlowingPyramid(
    ctx: CanvasRenderingContext2D,
    route: readonly number[],
    curCol: number,
    curNode: number,
    discovered: readonly EndingLetter[] | undefined,
    x: number,
    y: number,
    w: number,
    h: number,
    ui: FrameUI,
    showLetters = true,
  ) {
    const padX = 5
    const rightSpace = showLetters ? 12 : 4
    const padY = 5
    const uw = Math.max(16, w - padX - rightSpace)
    const uh = Math.max(32, h - padY * 2)
    const pt = (c: number, n: number): [number, number] => [
      Math.round(x + padX + (c / (STAGE_COUNT - 1)) * uw),
      Math.round(y + padY + (0.5 + (n - c / 2) / (STAGE_COUNT - 1)) * uh),
    ]
    // Subtle full pyramid lattice.
    for (const e of PYRAMID_EDGES) {
      const [ax, ay] = pt(e.fromCol, e.fromNode)
      const [bx, by] = pt(e.toCol, e.toNode)
      pline(ctx, ax, ay, bx, by, '#2a3668')
    }
    // Unvisited nodes + column-5 A..E destination letters.
    const discSet = new Set(discovered ?? [])
    for (const nd of PYRAMID_NODES) {
      const [px, py] = pt(nd.col, nd.node)
      ctx.fillStyle = INK
      ctx.fillRect(px - 1, py - 1, 3, 3)
      const isDisc = nd.letter ? discSet.has(nd.letter) : false
      ctx.fillStyle = isDisc ? GOLD : '#5a6696'
      ctx.fillRect(px, py, 1, 1)
      if (showLetters && nd.letter) {
        const isFinal = curCol === STAGE_COUNT - 1 && curNode === nd.node
        drawText(ctx, nd.letter, px + 4, py - 3, isFinal ? GOLD : isDisc ? CREAM : DIM, INK)
      }
    }
    // Exact scenic path taken by Nova & Rex (glowing teal outline + gold core).
    for (let c = 0; c + 1 < route.length; c++) {
      const [ax, ay] = pt(c, route[c]!)
      const [bx, by] = pt(c + 1, route[c + 1]!)
      pline(ctx, ax, ay + 1, bx, by + 1, TEAL)
      pline(ctx, ax, ay, bx, by, GOLD)
    }
    for (let c = 0; c < route.length; c++) {
      const [px, py] = pt(c, route[c]!)
      ctx.fillStyle = INK
      ctx.fillRect(px - 2, py - 2, 5, 5)
      ctx.fillStyle = c === curCol ? (ui.reduced || Math.floor(ui.now * 6) % 2 === 0 ? RED : GOLD) : CREAM
      ctx.fillRect(px - 1, py - 1, 3, 3)
      if (c === curCol) {
        ctx.fillStyle = GOLD
        ctx.fillRect(px, py, 1, 1)
      }
    }
  }

  /** Illustrated pixel sky/backdrop flourish unique to each of the 5 destinations (A–E). */
  function drawEndingFlourish(cg: CanvasRenderingContext2D, node: number, cx: number, cy: number, cw: number, ch: number, ui: FrameUI) {
    const ending = endingForNode(node)
    const t = ui.reduced ? 0 : ui.now
    const skyBot = Math.min(SH, cy + Math.round(ch * 0.36))
    const xL = Math.max(0, cx)
    const xR = Math.min(SW, cx + cw)
    const spanW = Math.max(40, xR - xL)

    switch (ending.theme) {
      case 'maple': {
        // A: Maple Pancake Diner — golden sunrise fan over the peaks, autumn maple canopy corner & drifting red/gold leaves.
        const sx0 = Math.round(xL + spanW * 0.72)
        const sy0 = Math.max(18, skyBot - 2)
        for (let ray = -3; ray <= 3; ray++) {
          const ang = -Math.PI / 2 + ray * 0.28
          const dx = Math.cos(ang)
          const dy = Math.sin(ang)
          cg.fillStyle = ray % 2 === 0 ? GOLD : ORANGE
          for (let d = 12; d < ch * 0.36; d += 3) {
            const rx = Math.round(sx0 + dx * d)
            const ry = Math.round(sy0 + dy * d)
            if (ry < cy + 4 || rx < xL || rx >= xR) break
            if (bayer(rx, ry) < 0.38 * (1 - d / (ch * 0.38))) cg.fillRect(rx, ry, 2, 1)
          }
        }
        // Autumn maple branch hanging softly into the top-right sky corner.
        const bx = xR - 1
        pline(cg, bx, cy + 12, bx - 30, cy + 20, '#462626')
        pline(cg, bx - 12, cy + 15, bx - 22, cy + 26, '#462626')
        for (const [ox, oy, r0, c0] of [
          [-6, 12, 6, RED], [-15, 16, 5, ORANGE], [-25, 19, 5, GOLD], [-18, 25, 4, RED], [-31, 21, 4, ORANGE],
        ] as const) {
          pdisc(cg, bx + ox, cy + oy, r0, c0)
        }
        // Swirling autumn maple leaves across the postcard!
        const leafCols = [RED, ORANGE, GOLD]
        for (let i = 0; i < 22; i++) {
          const lx = Math.round(xL + wrap(hash2(i, 1, 131) * spanW + t * 14 + Math.sin(t * 2 + i) * 10, spanW))
          const ly = Math.round(cy + wrap(hash2(i, 2, 137) * ch * 0.92 + t * (10 + (i % 3) * 4), ch * 0.92))
          cg.fillStyle = leafCols[i % 3]!
          cg.fillRect(lx, ly, 2, (i & 1) ? 2 : 1)
        }
        break
      }
      case 'cabin': {
        // B: Pine Ridge Cabin — soft dawn mist hugging the distant mountain valley, twinkling cabin hearth & curling woodsmoke in the right pines.
        const mistY = cy + Math.round(ch * 0.4)
        cg.fillStyle = '#e8b69c'
        for (let y = mistY; y < mistY + 10; y++) {
          const dens = Math.sin(((y - mistY) / 10) * Math.PI) * 0.28
          for (let x = Math.round(xL + spanW * 0.36); x < xR; x += 2) {
            if (bayer(x + Math.round(t * 5), y) < dens) cg.fillRect(x, y, 2, 1)
          }
        }
        // Warm cabin window glowing nestled inside the dark right-shore pines + curling chimney smoke.
        const kx = Math.round(xL + spanW * 0.87)
        const ky = cy + Math.round(ch * 0.56)
        prect(cg, kx - 5, ky - 4, 10, 5, '#3b2624')
        pfill(cg, [kx - 7, ky - 4, kx, ky - 9, kx + 7, ky - 4], '#241c30')
        prect(cg, kx - 3, ky - 3, 2, 2, Math.floor(t * 5) % 2 === 0 ? GOLD : ORANGE)
        prect(cg, kx + 1, ky - 3, 2, 2, '#ffd060')
        for (let k = 0; k < 6; k++) {
          const rise = (t * 7 + k * 4.5) % 26
          const sx1 = Math.round(kx + 3 + Math.sin(t * 1.6 + k) * (1 + rise * 0.14))
          pdisc(cg, sx1, ky - 10 - rise, rise > 16 ? 2 : 1, rise > 14 ? '#c4bed8' : CREAM)
        }
        break
      }
      case 'notch': {
        // C: Granite Notch Lookout — golden mountain rays, soaring hawk silhouette & sunlit alpine flurries.
        const sx0 = Math.round(xL + spanW * 0.82)
        const sy0 = Math.max(18, skyBot - 4)
        for (let ray = -2; ray <= 2; ray++) {
          const ang = -Math.PI / 2 - 0.3 + ray * 0.25
          cg.fillStyle = CREAM
          for (let d = 10; d < ch * 0.34; d += 3) {
            const rx = Math.round(sx0 + Math.cos(ang) * d)
            const ry = Math.round(sy0 + Math.sin(ang) * d)
            if (ry < cy + 4 || rx < xL || rx >= xR) break
            if (bayer(rx, ry) < 0.3 * (1 - d / (ch * 0.36))) cg.fillRect(rx, ry, 2, 1)
          }
        }
        // Soaring mountain hawk silhouette gliding across the dawn sky.
        const hx = Math.round(xL + spanW * 0.52 + wrap(t * 16, spanW * 0.44))
        const hy = Math.round(cy + ch * 0.17 + Math.sin(t * 2.4) * 3)
        const flap = Math.floor(t * 5) % 2
        pline(cg, hx - 5, hy + (flap ? -2 : 1), hx, hy, INK)
        pline(cg, hx, hy, hx + 5, hy + (flap ? -2 : 1), INK)
        // Sunlit mountain flurries.
        for (let i = 0; i < 20; i++) {
          const fx = Math.round(xL + wrap(hash2(i, 3, 149) * spanW + t * 12, spanW))
          const fy = Math.round(cy + wrap(hash2(i, 4, 151) * ch * 0.85 + t * 15, ch * 0.85))
          cg.fillStyle = i % 3 === 0 ? GOLD : CREAM
          cg.fillRect(fx, fy, 1, 1)
        }
        break
      }
      case 'chalet': {
        // D: Alpine Chalet Terrace — starry alpine zenith, falling snowflakes, glowing far-shore chalet & tiny snowman seated right on the stone wall!
        for (let i = 0; i < 28; i++) {
          const sx1 = Math.round(xL + hash2(i, 5, 157) * spanW)
          const sy1 = Math.round(cy + 14 + hash2(i, 6, 163) * (ch * 0.24))
          if (Math.sin(t * 3 + i) > -0.4) {
            cg.fillStyle = i % 3 === 0 ? CREAM : '#b8d0ff'
            cg.fillRect(sx1, sy1, 1, 1)
          }
        }
        // Distant glowing A-frame chalet tucked on the right pine shore.
        const ax = Math.round(xL + spanW * 0.9)
        const ay = cy + Math.round(ch * 0.56)
        pfill(cg, [ax - 7, ay, ax, ay - 9, ax + 7, ay], '#4e3830')
        pline(cg, ax - 7, ay, ax, ay - 9, '#eef4ff')
        pline(cg, ax + 7, ay, ax, ay - 9, '#eef4ff')
        prect(cg, ax - 2, ay - 4, 4, 3, '#ffd060')
        // Cheeky tiny pixel snowman sitting firmly on the stone overlook wall next to Rex!
        const smx = Math.round(xL + spanW * 0.8)
        const smy = cy + Math.round(ch * 0.67)
        pdisc(cg, smx, smy - 3, 3, '#eef4ff')
        pdisc(cg, smx, smy - 8, 2, '#eef4ff')
        prect(cg, smx - 2, smy - 9, 5, 1, RED)
        prect(cg, smx + 3, smy - 8, 2, 1, RED)
        prect(cg, smx - 1, smy - 7, 1, 1, INK)
        prect(cg, smx + 1, smy - 7, 1, 1, INK)
        // Falling alpine snowflakes.
        for (let i = 0; i < 28; i++) {
          const fx = Math.round(xL + wrap(hash2(i, 7, 167) * spanW + Math.sin(t + i) * 6, spanW))
          const fy = Math.round(cy + wrap(hash2(i, 8, 173) * ch * 0.92 + t * (12 + (i % 3) * 5), ch * 0.92))
          cg.fillStyle = i % 3 === 0 ? TEAL : '#eef6ff'
          cg.fillRect(fx, fy, i % 4 === 0 ? 2 : 1, 1)
        }
        break
      }
      case 'aurora': {
        // E: Aurora Observatory — Bayer-dithered emerald/teal/violet aurora curtains, alpine stars, shooting star & summit peak observatory dome!
        for (let x = xL; x < xR; x += 2) {
          const u = x * 0.032
          const wave = Math.sin(u + t * 0.9) * 0.55 + Math.sin(u * 2.2 - t * 0.6) * 0.45
          if (wave < -0.15) continue
          const top = Math.round(cy + 14 + (1 - wave) * 10)
          const bot = Math.min(skyBot, top + Math.round(16 + (wave + 0.3) * 18))
          const hh = Math.max(4, bot - top)
          for (let y = top; y < bot; y += 2) {
            const f = (y - top) / hh
            const dens = (1 - Math.abs(f - 0.6) * 1.5) * Math.min(1, (wave + 0.3) * 0.95)
            if (dens > 0.08 && bayer(x, y) < dens * 0.72) {
              cg.fillStyle = f < 0.28 ? AURORA_VIOLET : f < 0.62 ? TEAL : AURORA_GREEN
              cg.fillRect(x, y, 2, 2)
            }
          }
        }
        for (let i = 0; i < 28; i++) {
          const sx1 = Math.round(xL + hash2(i, 9, 179) * spanW)
          const sy1 = Math.round(cy + 12 + hash2(i, 10, 181) * (ch * 0.28))
          if (Math.sin(t * 3.5 + i) > -0.3) {
            cg.fillStyle = i % 4 === 0 ? GOLD : CREAM
            cg.fillRect(sx1, sy1, 1, 1)
          }
        }
        // Periodic shooting star streaking across the summit sky.
        if (!ui.reduced) {
          const shoot = t % 4.5
          if (shoot < 0.55) {
            const prog = shoot / 0.55
            const ssx = Math.round(xL + spanW * (0.42 + prog * 0.42))
            const ssy = Math.round(cy + 16 + prog * 14)
            pline(cg, ssx - 10, ssy - 4, ssx, ssy, CREAM)
            prect(cg, ssx, ssy, 2, 1, GOLD)
          }
        }
        // Tiny summit observatory dome + blinking red weather beacon perched cleanly atop the high right mountain peak!
        const ox = Math.round(xL + spanW * 0.9)
        const oy = cy + Math.round(ch * 0.26)
        prect(cg, ox - 6, oy - 3, 9, 4, '#dce2f0')
        pdisc(cg, ox - 2, oy - 3, 4, '#eef2fa')
        prect(cg, ox - 4, oy - 2, 4, 1, GOLD)
        prect(cg, ox + 4, oy - 10, 1, 10, RED)
        pdisc(cg, ox + 4, oy - 11, 1, Math.floor(t * 4) % 2 === 0 ? '#ff3848' : GOLD)
        break
      }
    }
  }

  function drawCard(state: OutrunState, ui: FrameUI, level: number) {
    const card = art.get('card-goal')
    if (!card || level <= 0) return
    if (!cardC) {
      cardC = document.createElement('canvas')
      cardC.width = SW
      cardC.height = SH
    }
    const cg = cardC.getContext('2d')!
    cg.globalCompositeOperation = 'source-over'
    cg.imageSmoothingEnabled = false
    const cx = SW >= card.w ? Math.round((SW - card.w) / 2) : -Math.round(Math.max(0, Math.min(card.w - SW, 236 - SW / 2)))
    const cy = Math.max(0, Math.round(portrait ? SH * 0.08 : (floorY - card.h) / 2))
    cg.fillStyle = INK
    cg.fillRect(0, 0, SW, SH)
    cg.drawImage(card.c, cx, cy)
    // Destination-specific animated sky & backdrop flourish.
    drawEndingFlourish(cg, state.node, cx, cy, card.w, card.h, ui)
    // Crisp destination postcard header stamp + miniature glowing Route Pyramid Map on the Goal Card.
    const ending = endingForNode(state.node)
    const stamp = ending.stamp
    const sw = Math.min(SW - 10, textWidth(stamp) + 12)
    const sx0 = Math.round((SW - sw) / 2)
    const sy0 = Math.max(4, cy + 4)
    box(cg, sx0, sy0, sw, 14, ending.accent, NAVY)
    drawText(cg, stamp, Math.round(SW / 2 - textWidth(stamp) / 2), sy0 + 4, ending.accent, INK)
    const mapW = 78
    const mapH = 48
    const mx = Math.min(SW - mapW - 6, Math.max(6, cx + card.w - mapW - 6))
    const my = Math.min(Math.round(floorY) - mapH - 6, cy + card.h - mapH - 6)
    if (my > sy0 + 18) {
      box(cg, mx, my, mapW, mapH, GOLD, NAVY)
      drawGlowingPyramid(cg, state.route, state.col, state.node, ui.discoveredEndings, mx + 2, my + 2, mapW - 4, mapH - 4, ui, true)
    }
    if (level < 16) {
      cg.globalCompositeOperation = 'destination-in'
      cg.fillStyle = cg.createPattern(stipple(level), 'repeat')!
      cg.fillRect(0, 0, SW, SH)
    }
    g.drawImage(cardC, 0, 0)
  }

  // ---------------------------------------------------------------- HUD

  function htext(h: CanvasRenderingContext2D, str: string, x: number, y: number, color: string, align: 'left' | 'center' | 'right' = 'left', n = 1) {
    const w = n === 1 ? textWidth(str) : bigTextWidth(str, n)
    const ax = Math.round(align === 'left' ? x : align === 'center' ? x - w / 2 : x - w)
    if (n === 1) drawText(h, str, ax, Math.round(y), color, INK)
    else drawBigText(h, str, ax, Math.round(y), n, color, INK)
    return w
  }

  /** Margins of the readouts, and where the talk box, stage readout and touch boost button sit. */
  function layout() {
    const pad = Math.max(3, Math.round(12 / K))
    const top = Math.max(3, Math.round(12 / K))
    const rTop = top + Math.round(60 / K)
    const talkW = Math.min(SW - pad * 2, 236)
    const talkH = 48
    const talkX = portrait ? Math.round((SW - talkW) / 2) : pad
    const talkY = portrait ? rTop + 58 : top + 28
    const by = Math.round(floorY - Math.max(8, 30 / K))
    // Touch BOOST button box, bottom-right cleanly above the tape readout.
    const boostW = 54
    const boostH = 18
    const boostX = SW - pad - boostW
    const boostY = by - 44
    return { pad, top, rTop, talkW, talkH, talkX, talkY, by, boostX, boostY, boostW, boostH }
  }

  function drawHud(state: OutrunState, ui: FrameUI) {
    const h = stage.hud
    const { pad, top, rTop, by, boostX, boostY, boostW, boostH } = layout()

    // Score, top left; close-pass chain or active slipstream/drift meter beside it.
    htext(h, 'SCORE', pad, top, DIM)
    const sw = htext(h, String(totalScore(state)), pad, top + 9, CREAM)
    const cx = pad + Math.max(46, sw + 8)
    if (state.chain > 1) {
      const fever = state.chain >= 4 && !ui.reduced && Math.floor(ui.now * 8) % 2 === 0
      htext(h, `CHAIN ×${state.chain}`, cx, top, fever ? TEAL : GOLD)
      const bw = 42
      h.fillStyle = '#5a5020'
      h.fillRect(cx, top + 11, bw, 2)
      h.fillStyle = fever ? TEAL : GOLD
      h.fillRect(cx, top + 11, Math.round(bw * (state.chainT / CHAIN_WINDOW)), 2)
    } else if (state.draft > 0.12) {
      const hot = state.draft >= 0.65
      htext(h, hot ? 'SLINGSHOT!' : 'DRAFT', cx, top, hot ? GOLD : TEAL)
      const bw = 42
      h.fillStyle = '#243a4c'
      h.fillRect(cx, top + 11, bw, 2)
      h.fillStyle = hot ? GOLD : TEAL
      h.fillRect(cx, top + 11, Math.round(bw * state.draft), 2)
    } else if (state.driftDir !== 0 && state.driftT > 0.15) {
      const superReady = state.driftT >= DRIFT_SUPER_TIME
      const ready = state.driftT >= DRIFT_BOOST_TIME
      htext(h, superReady ? 'SUPER DRIFT' : 'DRIFT', cx, top, superReady ? TEAL : ready ? GOLD : ORANGE)
      const bw = 42
      h.fillStyle = '#4a3020'
      h.fillRect(cx, top + 11, bw, 2)
      h.fillStyle = superReady ? TEAL : ready ? GOLD : ORANGE
      h.fillRect(cx, top + 11, Math.round(bw * Math.min(1, state.driftT / DRIFT_SUPER_TIME)), 2)
    }

    // Time, top centre (joins left column on portrait phones clear of RadioWidget).
    const secs = Math.max(0, Math.ceil(state.time))
    const low = secs <= 10 && state.status === 'run'
    const blinkOff = low && !ui.reduced && Math.floor(ui.now * 4) % 2 === 1
    const tx = portrait ? pad : SW / 2
    const ty = portrait ? top + 20 : top
    const ta = portrait ? 'left' : 'center'
    htext(h, 'TIME', tx, ty, low ? RED : DIM, ta)
    if (!blinkOff) htext(h, String(secs), tx, ty + 9, low ? RED : GOLD, ta, 2)

    // Stage, route map & rival/weather badge, top right.
    const def = stageDef(state.col, state.node)
    htext(h, `STAGE ${state.col + 1}`, SW - pad, rTop, DIM, 'right')
    htext(h, def.name, SW - pad, rTop + 9, CREAM, 'right')
    drawRouteMap(h, state, SW - pad, rTop + 19, Math.min(44, SW * 0.2), ui)
    const rival = activeRivalCar(state)
    if (rival && rival.rival) {
      const distM = Math.max(1, Math.round((rival.z - state.position) / 15))
      const tag = rival.z >= state.position ? `RIVAL ${distM}M` : 'RIVAL BEHIND'
      const blink = !ui.reduced && Math.floor(ui.now * 6) % 2 === 0
      htext(h, tag, SW - pad, rTop + 37, blink ? GOLD : RED, 'right')
    } else {
      const wt = WEATHER_TAG[def.weather]
      if (wt) htext(h, wt.label, SW - pad, rTop + 37, wt.color, 'right')
    }

    // Speed, revs and Turbo Overdrive gauge, bottom left.
    const kmhNum = displaySpeed(state)
    const speedCol = state.boostT > 0 ? (state.boostKind === 'turbo' ? TEAL : GOLD) : CREAM
    const kw = htext(h, String(kmhNum), pad, by - 14, speedCol, 'left', 2)
    htext(h, 'KM/H', pad + kw + 3, by - 7, DIM)
    // Tacho: segmented bar, red at the top of each gear.
    const bars = 14
    const lit = Math.round(state.rpm * bars)
    for (let i = 0; i < bars; i++) {
      const hh = 2 + Math.round(i * 0.45)
      h.fillStyle = INK
      h.fillRect(pad + i * 3 - 1, by - 19 - hh, 4, hh + 2)
      h.fillStyle = i < lit ? (i >= bars - 3 ? RED : TEAL) : '#2c325a'
      h.fillRect(pad + i * 3, by - 18 - hh, 2, hh)
    }
    htext(h, `GEAR ${state.gear + 1}`, pad + bars * 3 + 3, by - 24, DIM)

    // Turbo gauge bar tucked cleanly beneath the speedo (on desktop) or above the tacho.
    const tyBar = by - 35
    const tbW = 42
    const ready = state.turbo >= TURBO_MIN
    const active = state.boostT > 0
    h.fillStyle = INK
    h.fillRect(pad - 1, tyBar - 1, tbW + 2, 5)
    h.fillStyle = '#22284a'
    h.fillRect(pad, tyBar, tbW, 3)
    const fillFrac = active ? Math.min(1, state.boostT / 2.2) : state.turbo
    const barCol = active ? ORANGE : ready ? ((!ui.reduced && Math.floor(ui.now * 8) % 2 === 0) ? GOLD : TEAL) : '#4ca4b8'
    h.fillStyle = barCol
    h.fillRect(pad, tyBar, Math.round(tbW * fillFrac), 3)
    // Threshold pip showing minimum turbo charge needed to ignite.
    h.fillStyle = CREAM
    h.fillRect(pad + Math.round(tbW * TURBO_MIN), tyBar - 1, 1, 5)
    const turboTxt = active ? 'BOOST!' : ready ? (ui.touch ? 'BOOST!' : 'SHIFT') : 'TURBO'
    htext(h, turboTxt, pad + tbW + 4, tyBar - 2, active ? ORANGE : ready ? GOLD : DIM)

    // Touch BOOST pad (bottom right, above the tape readout) so phone players tap turbo with zero friction.
    if (ui.touch) {
      const edge = active ? ORANGE : ready ? GOLD : DIM
      const fill = active ? '#4a1c1c' : ready ? '#24305c' : NAVY
      box(h, boostX, boostY, boostW, boostH, edge, fill)
      const label = active ? 'BOOST!' : ready ? 'BOOST' : `TURBO`
      htext(h, label, boostX + boostW / 2, boostY + 5, active ? GOLD : ready ? CREAM : DIM, 'center')
    }

    // Touch analog steering rail (appears gently above floorY while steering finger is down).
    if (ui.touch && ui.touchSteer?.active) {
      const rw = Math.min(96, Math.round(SW * 0.36))
      const rx = Math.round((SW - rw) / 2)
      const ry = Math.round(floorY - 7)
      h.fillStyle = INK
      h.fillRect(rx - 1, ry - 1, rw + 2, 4)
      h.fillStyle = '#2c345a'
      h.fillRect(rx, ry, rw, 2)
      h.fillStyle = DIM
      h.fillRect(Math.round(SW / 2), ry - 1, 1, 4)
      const thumbX = Math.round(SW / 2 + ui.touchSteer.value * (rw / 2 - 3))
      h.fillStyle = ui.braking ? RED : state.driftDir !== 0 ? GOLD : CREAM
      h.fillRect(thumbX - 2, ry - 2, 5, 6)
    }

    // The tape that is playing, bottom right, plus tiny beat-synced pixel equalizer bars.
    const name = ui.radioIndex < 0 ? 'OFF' : ui.radioNames[ui.radioIndex] ?? ''
    const tapeLabel = ui.touch ? 'TAPE · TAP' : 'TAPE · M'
    const labelW = htext(h, tapeLabel, SW - pad, by - 17, ORANGE, 'right')
    if (ui.radioBeat?.active && ui.radioIndex >= 0) {
      const p = ui.radioBeat.pulse
      const eqRight = SW - pad - labelW - 5
      for (let b = 0; b < 3; b++) {
        const wave = ui.reduced ? 0.5 : Math.max(0.15, Math.min(1, p * (0.7 + 0.35 * Math.sin(ui.now * 14 + b * 2.1)) + 0.12))
        const bh = Math.max(1, Math.round(wave * 7))
        const bx = eqRight - (2 - b) * 3 - 2
        h.fillStyle = INK
        h.fillRect(bx - 1, by - 11 - bh, 4, bh + 2)
        h.fillStyle = b === 1 ? ui.radioBeat.accent : ui.radioBeat.secondary
        h.fillRect(bx, by - 10 - bh, 2, bh)
      }
    }
    htext(h, name, SW - pad, by - 8, CREAM, 'right')

    // Classic OutRun directional overhead Fork Highway Sign as each stage split approaches.
    if (state.status === 'run') drawForkSign(h, state, ui)
  }

  /** Crisp directional interstate Fork Highway Sign (`← LEFT` / `RIGHT →`) in upper playfield on fork approach. */
  function drawForkSign(h: CanvasRenderingContext2D, state: OutrunState, ui: FrameUI) {
    const fa = forkApproach(state)
    if (!fa) return
    const { pad, top, rTop, talkY, talkH } = layout()
    const lTag = fa.finalFork ? `← ${destinationLetter(fa.leftNode)} ${fa.leftName}` : `← ${fa.leftName}`
    const rTag = fa.finalFork ? `${fa.rightName} ${destinationLetter(fa.rightNode)} →` : `${fa.rightName} →`
    const maxPanelW = Math.floor((SW - pad * 2 - 4) / 2)
    const needW = Math.max(textWidth(lTag), textWidth(rTag)) + 10
    const pw = Math.max(66, Math.min(maxPanelW, needW))
    const totalW = pw * 2 + 2
    const x0 = Math.round((SW - totalW) / 2)
    const y0 = portrait
      ? (ui.talk ? talkY + talkH + 5 : rTop + 50)
      : (ui.talk ? talkY + talkH + 4 : top + 28)
    const ph = 15
    const urgent = fa.segsLeft < 95 && !ui.reduced && Math.floor(ui.now * 8) % 2 === 0

    // Overhead gantry bar.
    h.fillStyle = INK
    h.fillRect(x0 - 2, y0 - 3, totalW + 4, 3)
    h.fillStyle = STEEL[1]
    h.fillRect(x0 - 1, y0 - 2, totalW + 2, 1)

    const fit = (txt: string, maxPx: number) => {
      if (textWidth(txt) <= maxPx) return txt
      let out = txt
      while (out.length > 4 && textWidth(out) > maxPx) out = out.slice(0, -1)
      return out
    }

    const leftActive = fa.steerSide < 0
    const rightActive = fa.steerSide > 0
    const leftEdge = leftActive ? GOLD : (urgent ? GOLD : CREAM)
    const rightEdge = rightActive ? GOLD : (urgent ? GOLD : CREAM)
    box(h, x0, y0, pw, ph, leftEdge, leftActive ? '#1b6c46' : SIGN_GREEN)
    box(h, x0 + pw + 2, y0, pw, ph, rightEdge, rightActive ? '#1b6c46' : SIGN_GREEN)
    htext(h, fit(lTag, pw - 8), x0 + pw / 2, y0 + 4, leftActive ? GOLD : CREAM, 'center')
    htext(h, fit(rTag, pw - 8), x0 + pw + 2 + pw / 2, y0 + 4, rightActive ? GOLD : CREAM, 'center')
  }

  /** Miniature glowing Route Pyramid + split delta panel shown right after clearing a stage checkpoint. */
  function drawCheckpointCard(state: OutrunState, ui: FrameUI, topY: number) {
    const card = ui.checkpointCard
    if (!card || card.t >= card.life || ui.phase !== 'play') return
    const h = stage.hud
    const bw = Math.min(SW - 12, 186)
    const bh = 46
    const bx = Math.round((SW - bw) / 2)
    const by = Math.min(Math.round(carBaseY - 116), topY + 4)
    if (by < 26) return
    box(h, bx, by, bw, bh, card.deltaColor, NAVY)
    const mapW = Math.min(80, Math.floor(bw * 0.44))
    drawGlowingPyramid(h, state.route, card.col, card.node, ui.discoveredEndings, bx + 4, by + 2, mapW, bh - 4, ui, true)
    const rx = bx + mapW + 8
    const rw = bw - mapW - 12
    const cx = rx + Math.floor(rw / 2)
    htext(h, `STAGE ${card.col + 1} ROUTE`, cx, by + 7, DIM, 'center')
    htext(h, card.deltaText, cx, by + 19, card.deltaColor, 'center')
    const foot = card.isNewPb && card.deltaText !== 'FIRST SPLIT PB!' ? 'NEW ROUTE PB!' : card.stageName
    const footCol = card.isNewPb && card.deltaText !== 'FIRST SPLIT PB!' ? GOLD : CREAM
    htext(h, foot, cx, by + 31, footCol, 'center')
  }

  function drawRouteMap(h: CanvasRenderingContext2D, state: OutrunState, right: number, top: number, width: number, ui: FrameUI) {
    const cols = STAGE_COUNT
    const gx = Math.floor(width / (cols - 1))
    const gy = 3
    const left = right - gx * (cols - 1)
    const pos = (c: number, n: number) => [left + c * gx, Math.round(top + (n - c / 2) * gy * 2 + gy * 4)] as const
    for (let c = 0; c < cols; c++) {
      for (let n = 0; n <= c; n++) {
        const [x, y] = pos(c, n)
        h.fillStyle = INK
        h.fillRect(x - 1, y - 1, 3, 3)
        h.fillStyle = DIM
        h.fillRect(x, y, 1, 1)
      }
    }
    let prev: readonly [number, number] | null = null
    state.route.forEach((n, c) => {
      const p = pos(c, n)
      if (prev) pline(h, prev[0], prev[1], p[0], p[1], CREAM)
      prev = p
    })
    const [cx, cy] = pos(state.col, state.node)
    if (ui.reduced || Math.sin(ui.now * 5) > -0.3) {
      h.fillStyle = RED
      h.fillRect(cx - 1, cy - 1, 3, 3)
    }
  }

  function drawTalk(ui: FrameUI) {
    const line = ui.talk
    if (!line) return
    const h = stage.hud
    const { talkW, talkH, talkX: x, talkY: y } = layout()
    const nova = line.who === 'nova'
    box(h, x, y, talkW, talkH, nova ? CREAM : ORANGE)
    const face = art.get(`${line.who}-${line.mood}` as ArtName)
    if (face) h.drawImage(face.c, 10, 6, 42, 42, x + 3, y + 3, 42, 42)
    h.fillStyle = INK
    h.fillRect(x + 45, y + 2, 1, talkH - 4)
    const name = nova ? 'NOVA' : 'REX'
    const nw = textWidth(name) + 6
    h.fillStyle = nova ? CREAM : ORANGE
    h.fillRect(x + 50, y - 4, nw, 9)
    drawText(h, name, x + 53, y - 3, INK)
    const shown = ui.reduced ? line.text : line.text.slice(0, Math.max(1, Math.floor(line.t * 48)))
    const rows = wrapText(line.text.toUpperCase(), talkW - 56)
    let left = shown.length
    let ty = y + 9 + (rows.length < 3 ? 4 : 0)
    for (const row of rows.slice(0, 3)) {
      if (left <= 0) break
      drawText(h, row.slice(0, left), x + 51, ty, CREAM, INK)
      left -= row.length + 1
      ty += 10
    }
  }

  function drawMessages(state: OutrunState, ui: FrameUI) {
    const h = stage.hud
    const { top, rTop, talkY, talkH } = layout()
    const baseMsgY = ui.checkpointCard && !ui.talk && !portrait ? SH * 0.24 : SH * (portrait ? 0.36 : 0.3)
    let y = Math.round(Math.max(baseMsgY, ui.talk ? (portrait ? talkY + talkH + 8 : talkY + talkH + 6) : 0))
    // Keep messages below the overhead Fork Highway Sign whenever a stage split is approaching.
    if (ui.phase === 'play' && state.status === 'run' && forkApproach(state)) {
      const signY = portrait
        ? (ui.talk ? talkY + talkH + 5 : rTop + 50)
        : (ui.talk ? talkY + talkH + 4 : top + 28)
      y = Math.max(y, signY + 20)
    }
    for (const m of ui.messages) {
      const a = m.t < 0.12 ? m.t / 0.12 : m.t > m.life - 0.35 ? Math.max(0, (m.life - m.t) / 0.35) : 1
      if (a < 0.5 && Math.floor(m.t * 30) % 2) continue
      let n = m.big ? 5 : 2
      while (n > 1 && bigTextWidth(m.text, n) > SW - 8) n--
      htext(h, m.text, SW / 2, y, m.color, 'center', n)
      const sizeY = 7 * n
      if (m.sub) htext(h, m.sub, SW / 2, y + sizeY + 4, m.color, 'center')
      y += sizeY + (m.sub ? 18 : 8)
    }
    if (ui.checkpointCard && state.status === 'run') drawCheckpointCard(state, ui, y)
  }

  function radioCards(count: number) {
    const vertical = portrait
    const cw = vertical ? Math.min(SW - 24, 170) : Math.min(104, Math.floor((SW - 40) / count))
    const ch = vertical ? 30 : 48
    const gap = 6
    const total = vertical ? count * ch + (count - 1) * gap : count * cw + (count - 1) * gap
    const y0 = Math.round(SH * (vertical ? 0.3 : 0.36))
    const cards: { x: number, y: number }[] = []
    for (let i = 0; i < count; i++) {
      cards.push({
        x: Math.round(vertical ? SW / 2 - cw / 2 : SW / 2 - total / 2 + i * (cw + gap)),
        y: vertical ? y0 + i * (ch + gap) : y0,
      })
    }
    return { cards, cw, ch, total, y0, vertical }
  }

  function drawRadioSelect(ui: FrameUI) {
    const h = stage.hud
    h.fillStyle = h.createPattern(stipple(11), 'repeat')!
    h.fillRect(0, 0, SW, SH)
    htext(h, 'PICK A TAPE', SW / 2, Math.round(SH * 0.14), GOLD, 'center', 3)
    const n = ui.radioNames.length
    const { cards, cw, ch, total, y0, vertical } = radioCards(n)
    for (let i = 0; i < n; i++) {
      const { x, y } = cards[i]!
      const sel = i === ui.radioIndex
      box(h, x, y, cw, ch, sel ? GOLD : DIM)
      htext(h, `SIDE ${i < 2 ? 'A' : 'B'} · TRACK ${i + 1}`, x + 5, y + 5, sel ? ORANGE : DIM)
      const words = ui.radioNames[i]!.split(' ')
      let line = ''
      let ly = y + 15
      for (const w of words) {
        const next = line ? line + ' ' + w : w
        if (textWidth(next) > cw - 10 && line) {
          htext(h, line, x + 5, ly, sel ? CREAM : DIM)
          ly += 9
          line = w
        } else line = next
      }
      if (line) htext(h, line, x + 5, ly, sel ? CREAM : DIM)
      if (sel && !vertical) {
        const turn = ui.reduced ? 0 : Math.floor(ui.now * 6) % 2
        for (const rx of [x + cw - 26, x + cw - 12]) {
          h.fillStyle = CREAM
          h.fillRect(rx, y + ch - 13, 7, 7)
          h.fillStyle = NAVY
          h.fillRect(rx + 2, y + ch - 11, 3, 3)
          h.fillStyle = CREAM
          h.fillRect(rx + 3, y + ch - (turn ? 11 : 9), 1, 1)
        }
      }
    }
    const hy = vertical ? y0 + total + 12 : y0 + ch + 14
    const hint = ui.touch ? 'TAP A TAPE TO DRIVE' : '← → CHOOSE · ENTER DRIVE'
    htext(h, hint, SW / 2, hy, CREAM, 'center')
    htext(h, String(Math.max(0, Math.ceil(ui.radioTimer))), SW / 2, hy + 12, DIM, 'center')
  }

  function radioCardAt(px: number, py: number, count: number): number {
    const lx = px / K
    const ly = py / K
    const { cards, cw, ch } = radioCards(count)
    for (let i = 0; i < count; i++) {
      const c = cards[i]!
      if (lx >= c.x && lx <= c.x + cw && ly >= c.y && ly <= c.y + ch) return i
    }
    return -1
  }

  /** True when a tap lands on the touch BOOST pad (bottom right, above tape readout), in CSS px. */
  function boostHudHit(px: number, py: number): boolean {
    const lx = px / K
    const ly = py / K
    const { boostX, boostY, boostW, boostH } = layout()
    return lx >= boostX - 6 && lx <= boostX + boostW + 6 && ly >= boostY - 6 && ly <= boostY + boostH + 3
  }

  /** True when a tap lands on the tape readout (bottom right), in CSS px. */
  function radioHudHit(px: number, py: number): boolean {
    const lx = px / K
    const ly = py / K
    const { pad, by } = layout()
    return lx > SW - pad - 96 && ly >= by - 19 && ly <= by + 4
  }

  // --------------------------------------------------------------- frame

  function draw(state: OutrunState, ui: FrameUI) {
    const seg = segmentAt(state, state.position)
    hour = hourAt(seg)
    const biome = biomeOf(seg)

    // Subtle arcade FOV punch during Turbo / Slingshot overdrive!
    const zoomTarget = !ui.reduced && state.boostT > 0 ? (state.boostKind === 'turbo' ? 0.08 : 0.045) : 0
    boostZoom += (zoomTarget - boostZoom) * Math.min(1, ui.dt * 7)
    F = baseF * (1 - boostZoom)

    const center = seg.centers.length === 1 ? seg.centers[0]! : seg.centers.reduce((a, c) => (Math.abs(c - state.playerX) < Math.abs(a - state.playerX) ? c : a))
    const target = center + (state.playerX - center) * (portrait ? 0.85 : 0.7)
    if (!camInit) {
      camX = target
      camInit = true
    }
    camX += (target - camX) * Math.min(1, ui.dt * (state.crash?.kind === 'tumble' ? 1.5 : 4.5))
    const ratio = state.speed / MAX_SPEED
    skyOffset += seg.curve * ratio * ui.dt * SW * 0.09
    startLamps = state.status === 'countdown' ? Math.max(0, Math.min(3, 4 - Math.ceil(state.countdown))) : 4
    const ended = state.status === 'goal' && (ui.phase === 'play' || ui.phase === 'over')
    if (ended && !ui.paused) goalT += ui.dt
    else if (!ended) goalT = 0

    g = stage.begin()
    drawSky(seg, biome, mountainsAt(seg), ui)
    projectSlices(state)
    drawRoad(state, ui)
    drawSkidTrails(state)
    drawSprites(state, ui)
    drawDraftRibbons(state, ui)
    drawPlayer(state, ui)
    if (!ui.paused) stepParticles(ui.dt)
    drawParticles()
    drawWeather(state, ui)
    drawStreaks(state, ui)
    if (ended) drawCard(state, ui, ui.reduced ? (goalT > 2.2 ? 16 : 0) : Math.min(16, Math.floor(((goalT - 2.2) / 0.9) * 16)))

    if (ui.phase === 'play') {
      if (!(ended && goalT > 3.1)) drawHud(state, ui)
      drawTalk(ui)
    }
    drawMessages(state, ui)
    if (ui.phase === 'radio') drawRadioSelect(ui)

    const shake = ui.shake > 0 && !ui.reduced ? ui.shake : 0
    stage.present({
      ambient: null,
      bloom: 0,
      overlay: false,
      shakeX: shake ? (Math.random() - 0.5) * 14 * shake / K : 0,
      shakeY: shake ? (Math.random() - 0.5) * 10 * shake / K : 0,
    })
  }

  function resetCamera() {
    camInit = false
    particles = []
    streaks.length = 0
    flame = 0
    frame = 'car'
    goalT = 0
    skyOffset = 0
    boostZoom = 0
    draftBox = null
  }

  return {
    resize, draw, resetCamera, radioCardAt, radioHudHit, boostHudHit,
    sparksAtCar: (n: number, color = GOLD) => sparks((carScreenX || SW / 2) + (Math.random() - 0.5) * CAR_PX * 0.5, (carScreenY || carBaseY) - CAR_PX * 0.1, n, 0, color),
    backfire() { flame = 1 },
    /** CSS size (touch steering measures drags against it). */
    get width() { return cssW },
    get height() { return cssH },
  }
}

export type OutrunRenderer = ReturnType<typeof createRenderer>
