/**
 * Space Invaders in Neon Shrine's pixel look: the formation descends over the
 * dusk town. Sky, striped sun, twin ridges, tree line with lit houses and neon
 * lamps, grass along the cannon's rail.
 *
 * Upgraded visuals:
 * - Role-distinct shaded sprites: Squid (pink), Diver (gold-crowned crimson),
 *   Crab (violet), Shielded Crab (violet + glowing cyan energy buckler),
 *   Splitter (electric lime-teal), Mini-Mite (lime-gold), Octopus (rose),
 *   Mystery Saucer (gold), Command Ship (violet-gold heavy frigate),
 *   and the multi-part Neon Dreadnought boss.
 * - Tactile shrine-stone bunkers with persistent charred crater rims, glowing
 *   molten scorch edges that smolder under the light map, and a shimmering
 *   bottom-to-top cyan repair wave.
 * - Four Neon Coast sky atmospheres cycling across waves (Dusk, Twilight,
 *   Ember Horizon, Bloodmoon Dread on boss waves).
 */
import { makeCanvas, type PixelStage } from '../base/pixel/stage'
import { ditherGradient, DUSK, drawStars, hash2, paintGrass, paintHouse, paintLamp, paintRidge, paintSun, paintTreeLine, rect } from '../base/pixel/scenery'
import { shade, sprite } from '../base/pixel/sprites'
import type { Boss, Bunker, InvaderRole, PickupKind } from './engine'

type G = CanvasRenderingContext2D
type Rows = readonly string[]

// ---------------------------------------------------------------- sprites

/** Interior holes on the eye row become lit eyes ('e'). */
function withEyes(rows: Rows, eyeRow: number): string[] {
  return rows.map((line, y) => {
    if (y !== eyeRow) return line
    let out = ''
    for (let x = 0; x < line.length; x++) {
      const inside = line[x] === '.' && line.slice(0, x).includes('X') && line.slice(x + 1).includes('X')
      out += inside ? 'e' : line[x]
    }
    return out
  })
}

export interface Look { body: string; hi: string; lo: string; glow: string; eyeRow?: number }

/** Classic 3-tier list kept exported for clarity/compatibility. */
export const SPECIES_LOOK: Look[] = [
  { body: 'p', hi: 'm', lo: 'P', glow: '#ff2fa0' },
  { body: 'v', hi: 'm', lo: 'V', glow: '#9a4ff0' },
  { body: 'r', hi: 'j', lo: 'R', glow: '#ff3b5c' },
]

export const ROLE_LOOK: Record<InvaderRole, Look> = {
  squid: { body: 'p', hi: 'm', lo: 'P', glow: '#ff2fa0', eyeRow: 3 },
  diver: { body: 'p', hi: 'y', lo: 'R', glow: '#ffd23f', eyeRow: 3 },
  crab: { body: 'v', hi: 'm', lo: 'V', glow: '#9a4ff0', eyeRow: 3 },
  shielded: { body: 'v', hi: 'c', lo: 'B', glow: '#2ff3ff', eyeRow: 3 },
  splitter: { body: 't', hi: 'l', lo: 'T', glow: '#b6ff4a', eyeRow: 2 },
  octopus: { body: 'r', hi: 'j', lo: 'R', glow: '#ff3b5c', eyeRow: 3 },
}

export const MITE_LOOK: Look = { body: 'l', hi: 'e', lo: 'T', glow: '#b6ff4a', eyeRow: 2 }
export const UFO_LOOK: Look = { body: 'y', hi: 'e', lo: 'Y', glow: '#ffd23f', eyeRow: 3 }
export const COMMAND_LOOK: Look = { body: 'v', hi: 'y', lo: 'P', glow: '#ffd23f', eyeRow: 3 }

const shadedCache = new Map<Rows, Map<Look, string[]>>()
/** The shaded, outlined map for a bitmap (1 px bigger on every side). */
export function shaded(rows: Rows, look: Look, eyeRow = look.eyeRow ?? 3): string[] {
  let byLook = shadedCache.get(rows)
  if (!byLook) { byLook = new Map(); shadedCache.set(rows, byLook) }
  let s = byLook.get(look)
  if (!s) {
    s = shade(withEyes(rows, eyeRow), look.body, look.hi, look.lo)
    byLook.set(look, s)
  }
  return s
}

/**
 * The cannon: the 1978 silhouette (13×8) with a lit barrel, gold running
 * lights and a trim stripe.
 */
const CANNON_ART = [
  '......X......',
  '.....XwX.....',
  '.....XwX.....',
  '....XXwXX....',
  '..XXXXXXXXX..',
  '.XXyXXXXXyXX.',
  'XXXXXXXXXXXXX',
  'TTTTTTTTTTTTT',
]
let cannonShaded: string[] | null = null
export function cannonRows(_rows?: Rows): string[] {
  if (!cannonShaded) cannonShaded = shade(CANNON_ART, 'c', 'w', 'C')
  return cannonShaded
}

// ---------------------------------------------------------------- Neon Dreadnought Boss

const BOSS_HULL_P1 = [
  '..............kkkkkkkkkkkkkk..............',
  '..........kkkkVVvvvvvvvvvvVVkkkk..........',
  '.......kkkVVvvmmWWWWWWWWWWmmvvVVkkk.......',
  '....kkkVVvmmvvVVVVVVVVVVVVVVvvmmvVVkkk....',
  '..kkVVvvppvvVVVVKKkkkkkkKKVVVVvvppvvVVkk..',
  '.kVVvppvvVVVKKkkPPppppppPPkkKKVVVvvppvVVk.',
  'kVVppvvVVVVkKKppmmwwwwwwmmppKKkVVVVvvppVVk',
  'kVVvvVVVVVVkKKppwwccccccwwppKKkVVVVVVvvVVk',
  'kVvvVVkkVVVkKKppmmccccccmmppKKkVVVkkVVvvVk',
  '.kVVkk..kVVVKKkkPPppppppPPkkKKVVVk..kkVVk.',
  '..kk....kVVVVVKKkkkkkkkkkkKKVVVVVk....kk..',
  '.........kkVVVVVVVVVVVVVVVVVVVVkk.........',
  '...........kkkVVVVkk..kkVVVVkkk...........',
  '..............kkkk......kkkk..............',
]

const BOSS_HULL_P2 = [
  '..............kkkkkkkkkkkkkk..............',
  '..........kkkkPPppppppppppPPkkkk..........',
  '.......kkkPPppmmwwwwwwwwwwmmppPPkkk.......',
  '....kkkPPpmmppPPPPPPPPPPPPPPppmmPPPkkk....',
  '..kkPPppyyppPPPPKKkkkkkkKKPPPPppyyppPPkk..',
  '.kPPpyyppPPPKKkkRRrrrrrrRRkkKKPPPpyypyPPk.',
  'kPPyyppPPPPkKKrrmmwwwwwwmmrrKKkPPPPppyyPPk',
  'kPPppPPPPPPkKKrrwwyyyyyywwrrKKkPPPPPPppPPk',
  'kPppPPkkPPPkKKrrmmyyyyyymmrrKKkPPPkkPPppPk',
  '.kPPkk..kPPPKKkkRRrrrrrrRRkkKKPPPk..kkPPk.',
  '..kk....kPPPPPKKkkkkkkkkkkKKPPPPPk....kk..',
  '.........kkPPPPPPPPPPPPPPPPPPPPkk.........',
  '...........kkkPPPPkk..kkPPPPkkk...........',
  '..............kkkk......kkkk..............',
]

const BOSS_TURRET_ALIVE = [
  '..kkkkkk..',
  '.kCCccCCk.',
  'kCccwwccCk',
  'kCcyyyycCk',
  '.kCCppCCk.',
  '..kppppk..',
  '...kkkk...',
]

const BOSS_TURRET_DEAD = [
  '..kkkkkk..',
  '.kKKuuKKk.',
  'kKukKKkuKk',
  '.kKkoKkKk.',
  '..kkkkkk..',
]

/** Draw the multi-part Neon Dreadnought boss in logical stage coordinates. */
export function drawBossSprite(
  g: G,
  stage: PixelStage,
  boss: Boss,
  cx: number,
  topY: number,
  w: number,
  h: number,
  now: number,
): void {
  const hullSpr = sprite(boss.phase === 2 ? BOSS_HULL_P2 : BOSS_HULL_P1)
  const ox = Math.round(cx - hullSpr.width / 2)
  const oy = Math.round(topY + Math.max(0, (h - hullSpr.height) / 2))

  // Main armored fuselage
  g.drawImage(hullSpr, ox, oy)
  if (boss.coreFlash > 0.25) {
    g.globalAlpha = Math.min(0.85, boss.coreFlash)
    g.fillStyle = '#fff4ff'
    g.fillRect(ox + 15, oy + 5, 12, 5)
    g.globalAlpha = 1
  }

  // Wing turrets
  for (const t of boss.turrets) {
    const tSpr = sprite(t.hp > 0 ? BOSS_TURRET_ALIVE : BOSS_TURRET_DEAD)
    const tx = Math.round(cx + t.side * (w * 0.36) - tSpr.width / 2)
    const ty = Math.round(topY + h * 0.56 - tSpr.height / 2)
    g.drawImage(tSpr, tx, ty)
    if (t.hp > 0 && t.hitFlash > 0.2) {
      g.fillStyle = '#ffffff'
      g.fillRect(tx + 2, ty + 1, tSpr.width - 4, tSpr.height - 3)
    }
    if (t.hp > 0) {
      stage.light(tx + tSpr.width / 2, ty + tSpr.height / 2, 11, boss.phase === 2 ? '#ff2fa0' : '#2ff3ff', 0.65)
    }
  }

  // Core glow light
  const coreCol = boss.state === 'overheat'
    ? '#ffd23f'
    : boss.state === 'charge' || boss.state === 'beam'
      ? '#ff2fa0'
      : boss.phase === 2
        ? '#ff3b5c'
        : '#2ff3ff'
  const corePulse = 0.7 + 0.3 * Math.sin(now * (boss.state === 'charge' ? 24 : 8))
  stage.light(cx, oy + 7, boss.state === 'overheat' ? 26 : 20, coreCol, corePulse)
}

/** Emissive pass for the Dreadnought (core pulse, charge laser telegraph, plasma beam, smoke). */
export function drawBossGlow(
  g: G,
  boss: Boss,
  cx: number,
  topY: number,
  w: number,
  h: number,
  vh: number,
  now: number,
  beamLx: number,
): void {
  const coreY = Math.round(topY + h * 0.5)
  // Core crystal heartbeat
  if (boss.state === 'overheat') {
    const blink = Math.floor(now * 14) % 2 === 0
    g.fillStyle = blink ? '#fff1b0' : '#ffd23f'
    g.fillRect(Math.round(cx) - 4, coreY - 2, 8, 4)
    ring(g, cx, coreY, 6 + Math.round(Math.sin(now * 16) * 1.5), '#ffd23f')
  } else if (boss.state === 'charge') {
    const frac = Math.max(0, Math.min(1, 1 - boss.stateT / 1.3))
    const locked = boss.stateT <= 0.65
    // Glowing telegraph reticle line from core down the lane
    const blink = Math.floor(now * (locked ? 24 : 10)) % 2 === 0
    g.globalAlpha = locked ? (blink ? 0.9 : 0.45) : 0.45
    g.fillStyle = locked ? '#ff2fa0' : '#ff8ae0'
    for (let y = coreY + 4; y < vh; y += 3) {
      g.fillRect(Math.round(beamLx), y, 1, 2)
    }
    if (locked) {
      // Warning bracket edges showing exact beam width
      g.fillStyle = '#ffd23f'
      g.fillRect(Math.round(beamLx) - 3, coreY + 4, 1, 4)
      g.fillRect(Math.round(beamLx) + 3, coreY + 4, 1, 4)
    }
    g.globalAlpha = 1
    // Gathering plasma orb at core mouth
    const orbR = Math.max(2, Math.round(2 + frac * 4))
    ring(g, cx, coreY + 2, orbR, '#ff8ae0')
    g.fillStyle = '#ffffff'
    g.fillRect(Math.round(cx) - 1, coreY + 1, 3, 3)
  } else if (boss.beamActive) {
    // Blazing vertical plasma beam!
    const bx = Math.round(beamLx)
    g.fillStyle = '#ff2fa0'
    g.fillRect(bx - 3, coreY + 3, 7, vh - coreY)
    g.fillStyle = '#ff8ae0'
    g.fillRect(bx - 2, coreY + 3, 5, vh - coreY)
    g.fillStyle = '#fff4ff'
    g.fillRect(bx - 1, coreY + 3, 3, vh - coreY)
  } else {
    g.fillStyle = boss.phase === 2 ? '#ff8ae0' : '#7ce4ff'
    g.fillRect(Math.round(cx) - 3, coreY - 1, 6, 2)
  }

  // Sparking embers on destroyed wing stumps
  for (const t of boss.turrets) {
    if (t.hp > 0) continue
    const tx = Math.round(cx + t.side * (w * 0.36))
    const ty = Math.round(topY + h * 0.56)
    if (Math.floor(now * 10 + t.side * 3) % 3 === 0) {
      g.fillStyle = '#ff8a3d'
      g.fillRect(tx + ((Math.floor(now * 17) % 3) - 1), ty, 1, 1)
    }
  }
}

// ---------------------------------------------------------------- bunkers (with charred rims & glowing scorch)

export interface PixelBunker {
  gw: number
  gh: number
  grid: Uint8Array
  charred?: Uint8Array
  scorch?: Float32Array
  pix?: HTMLCanvasElement | null
}

/**
 * Shrine stone: brick courses, lit cyan neon top strip, dark charred soot
 * bordering blast craters, and incandescent molten scorch edges that cool
 * from white-gold -> molten orange -> hot magenta ember.
 */
export function paintBunker(b: PixelBunker): HTMLCanvasElement {
  const c = b.pix && b.pix.width === b.gw + 2 && b.pix.height === b.gh + 2 ? b.pix : makeCanvas(b.gw + 2, b.gh + 2)
  const g = c.getContext('2d')!
  g.clearRect(0, 0, c.width, c.height)
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < b.gw && y < b.gh && b.grid[y * b.gw + x] === 1
  // Outline first.
  g.fillStyle = '#0b0616'
  for (let y = -1; y <= b.gh; y++) {
    for (let x = -1; x <= b.gw; x++) {
      if (on(x, y)) continue
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) g.fillRect(x + 1, y + 1, 1, 1)
    }
  }
  for (let y = 0; y < b.gh; y++) {
    for (let x = 0; x < b.gw; x++) {
      if (!on(x, y)) continue
      const idx = y * b.gw + x
      const heat = b.scorch?.[idx] ?? 0
      const isCharred = (b.charred?.[idx] ?? 0) === 1
      const exposed = !on(x, y - 1) || !on(x, y + 1) || !on(x - 1, y) || !on(x + 1, y)

      let col: string
      if (heat > 0.72) {
        col = '#fff1b0'
      } else if (heat > 0.42) {
        col = '#ff8a3d'
      } else if (heat > 0.14) {
        col = '#ff2fa0'
      } else if (isCharred && exposed) {
        col = '#190f2b'
      } else if (isCharred) {
        col = '#24173d'
      } else {
        const course = Math.floor(y / 4)
        const mortarH = y % 4 === 3
        const mortarV = (x + (course % 2 ? 3 : 0)) % 6 === 5
        col = DUSK.stone
        if (mortarH || mortarV) col = DUSK.stoneD
        else if (y % 4 === 0) col = DUSK.stoneL
        if (!on(x, y - 1)) col = DUSK.neonC
        else if (!on(x, y - 2)) col = '#1a9fc4'
        else if (!on(x, y + 1)) col = DUSK.stoneTop
      }
      g.fillStyle = col
      g.fillRect(x + 1, y + 1, 1, 1)
    }
  }
  b.pix = c
  return c
}

/** Emissive glow overlay for smoldering bunker craters & cyan repair scanline. */
export function drawBunkerEmbers(g: G, b: Bunker, lx: number, ly: number, now: number): void {
  if (b.hasScorch) {
    const flicker = 0.8 + 0.2 * Math.sin(now * 28)
    for (let y = 0; y < b.gh; y++) {
      for (let x = 0; x < b.gw; x++) {
        const heat = b.scorch[y * b.gw + x]!
        if (heat <= 0.12 || !b.grid[y * b.gw + x]) continue
        g.globalAlpha = Math.min(1, heat * flicker)
        g.fillStyle = heat > 0.68 ? '#fff1b0' : heat > 0.36 ? '#ff8a3d' : '#ff2fa0'
        g.fillRect(lx + x + 1, ly + y + 1, 1, 1)
      }
    }
    g.globalAlpha = 1
  }
  if (b.repairWave > 0.01) {
    const row = Math.max(0, Math.min(b.gh, Math.round(b.gh * b.repairWave)))
    g.fillStyle = '#7ce4ff'
    g.fillRect(lx + 1, ly + row + 1, b.gw, 1)
    g.fillStyle = '#b6ff4a'
    g.fillRect(lx + 1, ly + row, b.gw, 1)
  }
}

// ---------------------------------------------------------------- scenery

export interface SceneLight { x: number; y: number; r: number; color: string; a: number }

export interface InvadersScene {
  /** Repaint the static layers for a logical size, groundY, and sky theme (0..3). */
  layout(w: number, h: number, groundY: number, variant?: number): void
  drawBack(g: G, stage: PixelStage, time: number, beat: number, fever?: boolean): void
  /** Emissive bits after the light map (stars, the heartbeat horizon line). */
  drawGlow(g: G, time: number, beat: number, fever?: boolean): void
  readonly horizon: number
  readonly groundY: number
  readonly variant: number
}

const SKY_VARIANTS: { stops: string[]; sunBand: string; sunGlow: string; horizonFlash: string }[] = [
  // 0: Classic Neon Shrine Dusk
  {
    stops: [DUSK.sky0, DUSK.sky1, DUSK.sky2, DUSK.sky3, DUSK.sky4, DUSK.sky5, DUSK.sky6],
    sunBand: DUSK.sky5,
    sunGlow: '#ff8a3d',
    horizonFlash: '#ff8ae0',
  },
  // 1: Electric Twilight (deeper indigo-cyan neon horizon)
  {
    stops: ['#070514', '#0e0b28', '#171540', '#20215c', '#2c2f7c', '#453b96', '#7246a8'],
    sunBand: '#2c2f7c',
    sunGlow: '#2ff3ff',
    horizonFlash: '#2ff3ff',
  },
  // 2: Sunset Ember (rich warm rose-violet)
  {
    stops: ['#0e0616', '#1c0b24', '#2e1036', '#4a184a', '#70225c', '#a83474', '#e0508a'],
    sunBand: '#70225c',
    sunGlow: '#ffd23f',
    horizonFlash: '#ffd23f',
  },
  // 3: Bloodmoon Dread (boss wave atmosphere)
  {
    stops: ['#08020d', '#140519', '#240924', '#3d0e30', '#5e143c', '#881b48', '#b82555'],
    sunBand: '#3d0e30',
    sunGlow: '#ff2fa0',
    horizonFlash: '#ff3b5c',
  },
]

export function createInvadersScene(): InvadersScene {
  let back: HTMLCanvasElement | null = null
  let W = 0
  let H = 0
  let ground = 0
  let horizon = 0
  let starTop = 0
  let variant = 0
  let sun = { x: 0, y: 0, r: 0 }
  let lights: SceneLight[] = []
  let sunLayer: HTMLCanvasElement | null = null

  function layout(w: number, h: number, groundY: number, skyVariant = 0) {
    W = w; H = h; ground = Math.round(groundY)
    variant = ((skyVariant % SKY_VARIANTS.length) + SKY_VARIANTS.length) % SKY_VARIANTS.length
    const pal = SKY_VARIANTS[variant]!
    const town = Math.max(16, Math.min(34, Math.round(h * 0.15)))
    horizon = ground - town
    const sunR = Math.max(9, Math.min(30, Math.round(w * 0.075)))
    sun = { x: Math.round(w * 0.7), y: horizon - Math.round(sunR * 0.35), r: sunR }
    const farH = Math.max(10, Math.round(h * 0.09))
    starTop = horizon - farH - 2
    lights = []

    const front = makeCanvas(w, h)
    const g = front.getContext('2d')!
    paintRidge(g, w, horizon + 2, farH, ground, DUSK.ridgeFar, variant === 3 ? '#ff3b5c' : DUSK.ridgeFarRim, 3, 0.7)
    paintRidge(g, w, horizon + 5, Math.round(farH * 0.55), ground, DUSK.ridge, variant === 1 ? '#3ff0ff' : DUSK.ridgeRim, 9, 0.3)
    paintTreeLine(g, 0, w, ground, Math.max(5, Math.round(town * 0.32)), 5)
    let x = Math.round(hash2(w, h, 1) * 20) - 6
    let i = 0
    while (x < w) {
      const hw = 16 + Math.floor(hash2(i, 1, 7) * 16)
      const hh = Math.round(town * (0.55 + hash2(i, 2, 7) * 0.35))
      if (hash2(i, 3, 7) > 0.3) {
        for (const win of paintHouse(g, x, ground, hw, hh, i)) lights.push({ x: win.x, y: win.y, r: 7, color: '#ffd23f', a: 0.55 })
      }
      x += hw + 6 + Math.floor(hash2(i, 4, 7) * 26)
      if (hash2(i, 5, 7) > 0.45 && x - 4 < w) {
        const lampCol = ['#ff4fb8', '#3ff0ff', '#ffd23f'][i % 3]!
        const l = paintLamp(g, x - 4, ground, Math.round(town * 0.5), lampCol)
        lights.push({ x: l.x, y: l.y, r: 16, color: lampCol, a: 0.8 })
      }
      i++
    }
    paintGrass(g, 0, w, ground, h, 3)
    const rail = Math.round(ground + (h - ground) * 0.55)
    if (rail + 3 < h) {
      rect(g, DUSK.pathD, 0, rail + 3, w, 1)
      for (let px = 0; px < w; px += 5) if (hash2(px, 9, 3) > 0.5) rect(g, DUSK.pathL, px, rail + 2, 2, 1)
    }

    sunLayer = makeCanvas(w, h)
    const sg = sunLayer.getContext('2d')!
    paintSun(sg, sun.x, sun.y, sun.r, pal.sunBand)
    sg.globalCompositeOperation = 'destination-out'
    sg.drawImage(front, 0, 0)
    sg.globalCompositeOperation = 'source-over'
    lights.push({ x: sun.x, y: sun.y, r: sun.r * 3.4, color: pal.sunGlow, a: 0.6 })

    back = makeCanvas(w, h)
    const bg = back.getContext('2d')!
    ditherGradient(bg, 0, 0, w, horizon + 4, pal.stops)
    bg.drawImage(sunLayer, 0, 0)
    bg.drawImage(front, 0, 0)
  }

  function drawBack(g: G, stage: PixelStage, time: number, beat: number, fever = false) {
    if (back) g.drawImage(back, 0, 0)
    if (sunLayer) stage.emitImage(sunLayer)
    const pal = SKY_VARIANTS[variant]!
    for (const L of lights) {
      const isSun = L.x === sun.x && L.y === sun.y
      const col = isSun && fever ? '#ffd23f' : L.color
      const amp = isSun ? 1 + beat * 0.35 + (fever ? 0.35 : 0) : 1
      stage.light(L.x, L.y, L.r * (isSun && fever ? 1.2 : 1), col, Math.min(1, L.a * amp))
    }
    if (fever) {
      // Subtle warm overdrive glow along the horizon
      stage.light(W / 2, horizon, Math.max(W * 0.45, 50), pal.horizonFlash, 0.25 + 0.12 * Math.sin(time * 12))
    }
  }

  function drawGlow(g: G, time: number, beat: number, fever = false) {
    drawStars(g, W, starTop, time, fever ? 1.35 : 1, 11)
    const pal = SKY_VARIANTS[variant]!
    if (beat > 0.05 || fever) {
      g.globalAlpha = Math.min(1, Math.max(beat * 0.65, fever ? 0.45 + 0.2 * Math.sin(time * 16) : 0))
      rect(g, fever ? '#ffd23f' : pal.horizonFlash, 0, horizon + 4, W, 1)
      g.globalAlpha = 1
    }
  }

  return {
    layout,
    drawBack,
    drawGlow,
    get horizon() { return horizon },
    get groundY() { return ground },
    get variant() { return variant },
  }
}

// ---------------------------------------------------------------- effects & crates

/** A pixel ring (midpoint circle). */
export function ring(g: G, cx: number, cy: number, r: number, color: string) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r)
  if (r <= 0) return
  g.fillStyle = color
  let x = r
  let y = 0
  let err = 1 - r
  while (x >= y) {
    g.fillRect(cx + x, cy + y, 1, 1); g.fillRect(cx - x, cy + y, 1, 1)
    g.fillRect(cx + x, cy - y, 1, 1); g.fillRect(cx - x, cy - y, 1, 1)
    g.fillRect(cx + y, cy + x, 1, 1); g.fillRect(cx - y, cy + x, 1, 1)
    g.fillRect(cx + y, cy - x, 1, 1); g.fillRect(cx - y, cy - x, 1, 1)
    y++
    if (err < 0) err += 2 * y + 1
    else { x--; err += 2 * (y - x) + 1 }
  }
}

/** 9×9 Neon Shrine power-up crates, colour-coded for instant readability. */
export const PICKUP_P = [
  'kkkkkkkkk',
  'kccccccck',
  'kcKKKKKCk',
  'kcKwwKKCk',
  'kcKwKwKCk',
  'kcKwwKKCk',
  'kcKwKKKCk',
  'kCCCCCCCk',
  'kkkkkkkkk',
]
export const PICKUP_B = [
  'kkkkkkkkk',
  'koooooook',
  'koKKKKKYk',
  'koKwwKKYk',
  'koKwwwKYk',
  'koKwKwKYk',
  'koKwwwKYk',
  'kYYYYYYYk',
  'kkkkkkkkk',
]
export const PICKUP_S = [
  'kkkkkkkkk',
  'kpppppppk',
  'kpKKKKKPk',
  'kpKwwwKPk',
  'kpKwKKKPk',
  'kpKwwwKPk',
  'kpKKKwKPk',
  'kPPPPPPPk',
  'kkkkkkkkk',
]
export const PICKUP_R = [
  'kkkkkkkkk',
  'klllllllk',
  'klKKKKKLk',
  'klKwwKKLk',
  'klKwKwKLk',
  'klKwwKKLk',
  'klKwKwKLk',
  'kLLLLLLLk',
  'kkkkkkkkk',
]
export const PICKUP_REPAIR = [
  'kkkkkkkkk',
  'ktttttttk',
  'ktKKKKKTk',
  'ktKKwKKTk',
  'ktKwwwKTk',
  'ktKKwKKTk',
  'ktKKKKKTk',
  'kTTTTTTTk',
  'kkkkkkkkk',
]

export function pickupRowsFor(kind: PickupKind): readonly string[] {
  switch (kind) {
    case 'pierce': return PICKUP_P
    case 'blast': return PICKUP_B
    case 'spread': return PICKUP_S
    case 'rapid': return PICKUP_R
    case 'repair': return PICKUP_REPAIR
  }
}

export { sprite }
