import type { Echo, World } from '../types'
import { LIGHTNING_PERIOD } from '../engine/levels'
import {
  CYAN, FAR, GOLD, L, MID, NEAR, ORANGE, PINK, SEA, SKY, STAR,
  bar, clamp, disc, glow, hash, poly, rect,
  type Pt, type Scene, type View,
} from './core'
import { drawWinged } from './figures'

// Living alien world details: layered clouds, shooting stars, distant sky-rays,
// underwater light shafts & scattering pool-fish, hall moonlight beams & motes,
// checkpoint fireflies, storm splashes, ambush drips, and the five hidden Echoes.
// Everything is deterministic from world.time and integer hashes.

// ---- clouds & shooting stars ----

export function drawClouds(ctx: CanvasRenderingContext2D, v: View, sc: Scene, world: World, time: number): void {
  const hz = v.horizonY
  if (hz < 30) return
  const s = v.s
  const storm = world.palette === 'storm' && !world.dawn
  const dawn = world.dawn || world.palette === 'dawn'
  const dusk = world.palette === 'dusk'
  const count = v.cheap ? 4 : 6
  const speed = storm ? 26 : dusk ? 9 : 6
  const body = storm ? sc.pal[NEAR] : sc.pal[FAR]
  const rim = dawn ? ORANGE : dusk ? sc.pal[SKY + L] : storm ? sc.pal[FAR + L] : sc.pal[MID + L]

  // Pre-lightning internal glow inside storm clouds 0.35 s before each bolt.
  const untilBolt = LIGHTNING_PERIOD - (time % LIGHTNING_PERIOD)
  const preFlash = storm && time > 1 && untilBolt < 0.35 && untilBolt > 0.06

  for (let i = 0; i < count; i++) {
    const r1 = hash(i * 19 + 41)
    const r2 = hash(i * 19 + 42)
    const r3 = hash(i * 19 + 43)
    const cw = (130 + r1 * 180) * s
    const ch = (storm ? 22 + r2 * 26 : 10 + r2 * 14) * s
    const span = v.width + cw * 2
    const raw = (r3 * span - (time * speed * (0.6 + r1 * 0.6) + v.camCenter * 0.08) * s) % span
    const x0 = (raw < 0 ? raw + span : raw) - cw
    const y0 = hz * (storm ? 0.14 + r2 * 0.38 : 0.18 + r2 * 0.5)
    const pts: Pt[] = [
      [x0, y0 + ch],
      [x0 + cw * 0.18, y0 + ch * 0.25],
      [x0 + cw * 0.44, y0],
      [x0 + cw * 0.76, y0 + ch * 0.18],
      [x0 + cw, y0 + ch],
    ]
    poly(ctx, pts, body)
    // Underside rim catching the sun, moons or storm charge.
    const rimCol = preFlash && i % 2 === 0 ? '#9fb2e8' : rim
    rect(ctx, x0 + cw * 0.14, y0 + ch - Math.max(1.5, 2.2 * s), cw * 0.72, Math.max(1.5, 2.2 * s), rimCol)
  }

  // Night shooting star: once every 11 seconds across the clear sky.
  if (sc.stars && !storm) {
    const cycle = time % 11
    if (cycle > 1.2 && cycle < 1.9) {
      const idx = Math.floor(time / 11)
      const u = (cycle - 1.2) / 0.7
      const sx0 = v.width * (0.2 + hash(idx * 13 + 7) * 0.55)
      const sy0 = hz * (0.1 + hash(idx * 13 + 8) * 0.32)
      const dx = 110 * s
      const dy = 38 * s
      const hx = sx0 + dx * u
      const hy = sy0 + dy * u
      const tx = sx0 + dx * Math.max(0, u - 0.28)
      const ty = sy0 + dy * Math.max(0, u - 0.28)
      glow(ctx, STAR, 6, () => bar(ctx, [tx, ty], [hx, hy], Math.max(1.2, 1.8 * s), STAR), v.cheap, 0.45)
    }
  }
}

// ---- distant sky-rays (dusk & dawn wildlife, foreshadowing the winged ending) ----

export function drawSkyWildlife(ctx: CanvasRenderingContext2D, v: View, sc: Scene, world: World, time: number): void {
  const show = world.palette === 'dusk' || world.dawn || world.palette === 'dawn'
  if (!show) return
  const s = v.s
  const hz = v.horizonY
  const n = v.cheap ? 3 : 5
  const ink = world.dawn ? sc.pal[MID] : sc.pal[NEAR]
  for (let i = 0; i < n; i++) {
    const r1 = hash(i * 23 + 101)
    const r2 = hash(i * 23 + 102)
    const dir = i % 2 === 0 ? 1 : -1
    const spd = (18 + r1 * 16) * s
    const span = v.width + 160 * s
    const base = (r2 * span + dir * time * spd - v.camCenter * 0.14 * s) % span
    const cx = (base < 0 ? base + span : base) - 80 * s
    const cy = hz * (0.24 + r1 * 0.48) + Math.sin(time * 1.1 + i * 2.1) * 10 * s
    const scBird = (0.55 + r2 * 0.55) * s
    const beat = Math.sin(time * (2.6 + r1 * 1.1) + i * 1.9) * 6 * scBird
    const w = 13 * scBird
    // Flat gliding silhouette: two angled wings + narrow tail.
    poly(ctx, [
      [cx - w, cy - beat],
      [cx - w * 0.2, cy - 2.2 * scBird],
      [cx + w * 0.45 * dir, cy],
      [cx + w, cy - beat * 0.85],
      [cx + w * 0.2, cy + 1.8 * scBird],
      [cx - w * 0.25, cy + 1.8 * scBird],
    ], ink)
  }
}

// ---- underwater light shafts & scattering pool-fish (Chapter I) ----

export function drawPoolLife(ctx: CanvasRenderingContext2D, v: View, sc: Scene, world: World, time: number): void {
  if (world.water.length === 0) return
  const s = v.s
  const p = world.player
  for (const w of world.water) {
    const x0 = v.X(w.x)
    const x1 = v.X(w.x + w.w)
    if (x1 < 0 || x0 > v.width) continue
    const yTop = v.Y(w.y)
    const yBot = v.Y(w.bottom)

    // Slanted underwater light shafts from the dusk surface.
    ctx.save()
    ctx.globalAlpha = 0.14
    for (let i = 0; i < 4; i++) {
      const rx = w.x + 55 + i * 92 + Math.sin(time * 0.55 + i * 1.3) * 14
      const sx = v.X(rx)
      poly(ctx, [[sx, yTop], [sx + 26 * s, yTop], [sx + 68 * s, yBot], [sx + 34 * s, yBot]], sc.pal[SEA + L])
    }
    ctx.restore()

    // Small alien dart-fish that scatter when the pilot swims near them.
    const count = v.cheap ? 4 : 6
    for (let i = 0; i < count; i++) {
      const r1 = hash(i * 31 + 11)
      const r2 = hash(i * 31 + 12)
      const dir = i % 2 === 0 ? 1 : -1
      const patrolW = w.w - 70
      const u = ((time * (22 + r1 * 18) + r2 * patrolW) % (patrolW * 2))
      let fx = w.x + 35 + (u < patrolW ? u : patrolW * 2 - u)
      let fy = w.y + 42 + r2 * (w.bottom - w.y - 82) + Math.sin(time * 2.5 + i * 2) * 6
      let face = u < patrolW ? 1 : -1
      // Scatter gently away from the swimming pilot.
      const dx = fx - p.x
      const dy = fy - (p.y - 24)
      const dist = Math.hypot(dx, dy)
      if (p.swimming && dist < 85 && dist > 0.1) {
        const push = (1 - dist / 85) * 48
        fx = clamp(fx + (dx / dist) * push, w.x + 18, w.x + w.w - 18)
        fy = clamp(fy + (dy / dist) * push, w.y + 22, w.bottom - 18)
        face = dx >= 0 ? 1 : -1
      }
      const sx = v.X(fx)
      const sy = v.Y(fy)
      const sz = (3 + r1 * 2) * s
      poly(ctx, [
        [sx + face * sz * 1.4, sy],
        [sx - face * sz * 0.4, sy - sz * 0.6],
        [sx - face * sz * 1.4, sy],
        [sx - face * sz * 0.4, sy + sz * 0.6],
      ], sc.pal[NEAR])
      rect(ctx, sx + face * sz * 0.5, sy - 0.6 * s, 1.4 * s, 1.4 * s, CYAN)
      void dir
    }

    // Reactive surface ripple around the pilot when breaching/floating.
    if (p.swimming && p.x >= w.x && p.x <= w.x + w.w && p.y < w.y + 72) {
      const px = v.X(p.x)
      const rw = (16 + Math.sin(time * 6) * 5) * s
      rect(ctx, px - rw, yTop - 1.5 * s, rw * 2, Math.max(1.5, 2.2 * s), '#cfe9ff')
    }
  }
}

// ---- hall moonlight shafts & dust motes (Chapters III & IV) ----

export function drawHallAtmosphere(ctx: CanvasRenderingContext2D, v: View, sc: Scene, world: World, time: number): void {
  if (world.scenery !== 'hall') return
  const k = 0.9
  const s = v.s
  const sxOf = (wx: number) => v.width / 2 + (wx - v.camCenter) * k * s
  const sy = (wy: number) => v.Y(wy)

  for (const pr of world.props) {
    if (pr.kind !== 'window') continue
    const x0 = sxOf(pr.x)
    const w = pr.w * k * s
    if (x0 + w * 2.2 < 0 || x0 - w > v.width) continue
    const y0 = sy(pr.y)
    const h = pr.h * s
    const floorY = pr.y < 0 ? sy(170) : sy(world.groundY)
    const slant = (floorY - y0) * 0.34
    // Diagonal moonlight shaft falling onto the floor plates.
    ctx.save()
    ctx.globalAlpha = 0.11
    poly(ctx, [
      [x0 + 4 * s, y0 + h * 0.12],
      [x0 + w - 4 * s, y0 + h * 0.12],
      [x0 + w + slant, floorY],
      [x0 + slant * 0.85, floorY],
    ], '#c9d8ff')
    ctx.restore()
    // Subtle lit pool on the floor where the moonbeam lands.
    ctx.save()
    ctx.globalAlpha = 0.18
    rect(ctx, x0 + slant * 0.85, floorY - 2 * s, w + slant * 0.15, 3 * s, sc.pal[FAR + L])
    ctx.restore()

    // Drifting dust motes catching the shaft.
    const motes = v.cheap ? 3 : 6
    for (let i = 0; i < motes; i++) {
      const r1 = hash(pr.x + i * 17 + 3)
      const r2 = hash(pr.x + i * 17 + 4)
      const frac = (r2 + time * 0.045 * (0.6 + r1)) % 1
      const my = y0 + h * 0.2 + frac * (floorY - y0 - h * 0.2)
      const u = (my - y0) / Math.max(1, floorY - y0)
      const mx = x0 + slant * u + r1 * w + Math.sin(time * 0.9 + i * 2.3) * 6 * s
      rect(ctx, mx, my, 1.5 * s, 1.5 * s, STAR)
    }
  }
}

// ---- warm fireflies around lit checkpoint lamps ----

export function drawLampMoths(ctx: CanvasRenderingContext2D, v: View, world: World, time: number): void {
  const s = v.s
  for (let li = 0; li < world.lamps.length; li++) {
    const lamp = world.lamps[li]!
    if (!lamp.lit || lamp.final) continue
    const hx = v.X(lamp.x + 6)
    const hy = v.Y(lamp.y - 50)
    if (hx < -50 || hx > v.width + 50) continue
    const n = v.cheap ? 3 : 4
    for (let i = 0; i < n; i++) {
      const a = time * (1.2 + i * 0.35) + li * 2.1 + i * 1.7
      const rx = (10 + i * 4.5) * s
      const ry = (6 + (i % 2) * 4) * s
      const mx = hx + Math.cos(a) * rx
      const my = hy + Math.sin(a * 1.3 + i) * ry
      glow(ctx, GOLD, 5, () => rect(ctx, mx, my, 1.6 * s, 1.6 * s, GOLD), v.cheap, 0.4)
    }
  }
}

// ---- ambush drips under hanging leeches (Chapter I tell) ----

export function drawOverhangDrips(ctx: CanvasRenderingContext2D, v: View, world: World, time: number): void {
  const s = v.s
  for (const a of world.actors) {
    if (a.kind !== 'leech' || a.state !== 'hang') continue
    const sx = v.X(a.x)
    if (sx < -20 || sx > v.width + 20) continue
    const y0 = v.Y(a.y + 15)
    const y1 = v.Y(world.groundY)
    const u = (time * 0.72 + a.id * 0.37) % 1
    const dy = y0 + u * u * (y1 - y0)
    if (u < 0.92) {
      glow(ctx, PINK, 4, () => rect(ctx, sx - 0.8 * s, dy, 1.6 * s, 3.2 * s, PINK), v.cheap, 0.35)
    } else {
      // Tiny splash tick on the ground directly beneath the hanging ambush.
      const k = (u - 0.92) / 0.08
      const sp = (2 + k * 5) * s
      rect(ctx, sx - sp, y1 - 1.5 * s, 1.6 * s, 1.6 * s, PINK)
      rect(ctx, sx + sp - 1.6 * s, y1 - 1.5 * s, 1.6 * s, 1.6 * s, PINK)
    }
  }
}

// ---- storm rain splashes & wind-whipped sea spray (Chapter V) ----

export function drawStormAtmosphere(ctx: CanvasRenderingContext2D, v: View, sc: Scene, world: World, time: number): void {
  if (world.palette !== 'storm' || world.dawn) return
  const s = v.s
  const c = sc.pal[SKY + L]

  // Crisp raindrop splash ticks along visible platform tops.
  for (let pi = 0; pi < world.platforms.length; pi++) {
    const pl = world.platforms[pi]!
    const x0 = v.X(pl.x)
    const x1 = v.X(pl.x + pl.w)
    if (x1 < 0 || x0 > v.width) continue
    const y = v.Y(pl.y)
    if (y < 0 || y > v.height) continue
    const count = Math.max(1, Math.min(v.cheap ? 3 : 6, Math.floor(pl.w / 95)))
    for (let i = 0; i < count; i++) {
      const ph = (time * 3.4 + hash(pi * 37 + i * 11) * 5) % 1
      if (ph > 0.35) continue
      const u = ph / 0.35
      const rx = x0 + hash(pi * 37 + i * 13 + Math.floor(time * 3.4)) * (x1 - x0)
      const spread = (1.5 + u * 5) * s
      const lift = Math.sin(u * Math.PI) * 4 * s
      rect(ctx, rx - spread, y - lift, 1.5 * s, 1.5 * s, c)
      rect(ctx, rx + spread, y - lift, 1.5 * s, 1.5 * s, c)
    }
  }

  // Wind-driven sea mist ribbons streaming across the storm tower.
  ctx.save()
  ctx.globalAlpha = 0.1
  const wisps = v.cheap ? 3 : 5
  for (let i = 0; i < wisps; i++) {
    const r1 = hash(i * 29 + 71)
    const r2 = hash(i * 29 + 72)
    const w = (120 + r1 * 110) * s
    const span = v.width + w * 2
    const raw = (r2 * span - time * (160 + r1 * 90) * s) % span
    const x = (raw < 0 ? raw + span : raw) - w
    const y = v.height * (0.28 + r2 * 0.56)
    poly(ctx, [[x, y], [x + w, y - 14 * s], [x + w * 0.9, y - 6 * s], [x - 8 * s, y + 6 * s]], sc.pal[FAR + L])
  }
  ctx.restore()
}

// ---- the five hidden Echoes (wordless environmental storytelling) ----

function drawEchoItem(ctx: CanvasRenderingContext2D, v: View, sc: Scene, e: Echo, time: number): void {
  const s = v.s
  const x = v.X(e.x)
  const y = v.Y(e.y)
  if (x < -120 || x > v.width + 120) return
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2 + e.chapter)
  const pal = sc.pal

  switch (e.kind) {
    case 'wreck': {
      // Sunken flight recorder beacon pulsing from the ship nose.
      const col = e.found ? GOLD : CYAN
      const r = (3.5 + pulse * 2.5) * s
      glow(ctx, col, 14, () => {
        poly(ctx, [[x, y - 18 * s - r], [x + r, y - 18 * s], [x, y - 18 * s + r], [x - r, y - 18 * s]], col)
      }, v.cheap, e.found ? 0.55 : 0.85)
      if (!e.found && Math.floor(time * 2) % 3 === 0) {
        // Subtle sonar ping bar rising in the pool.
        rect(ctx, x - 9 * s, y - (24 + (time * 18) % 24) * s, 18 * s, 1.5 * s, CYAN)
      }
      break
    }
    case 'cairn': {
      // Claw-scarred traveler's obelisk on top of the ruined causeway arch.
      poly(ctx, [[x - 9 * s, y], [x - 6 * s, y - 36 * s], [x + 2 * s, y - 42 * s], [x + 8 * s, y - 32 * s], [x + 10 * s, y]], pal[NEAR])
      poly(ctx, [[x + 2 * s, y - 42 * s], [x + 8 * s, y - 32 * s], [x + 10 * s, y], [x + 5 * s, y], [x + 3 * s, y - 32 * s]], pal[NEAR + L])
      // Three diagonal beast-claw scars across the stone.
      for (let i = 0; i < 3; i++) {
        bar(ctx, [x - 5 * s, y - (14 + i * 6) * s], [x + 4 * s, y - (18 + i * 6) * s], 1.5 * s, PINK)
      }
      const sigCol = e.found ? GOLD : CYAN
      glow(ctx, sigCol, 12, () => {
        const d = (3.2 + pulse * 1.4) * s
        poly(ctx, [[x, y - 32 * s - d], [x + d, y - 32 * s], [x, y - 32 * s + d], [x - d, y - 32 * s]], sigCol)
      }, v.cheap, 0.7)
      break
    }
    case 'vent': {
      // Friend's scratched emblem beside the grate; pulses back once discovered.
      const sigCol = e.found ? GOLD : CYAN
      glow(ctx, sigCol, 10, () => {
        bar(ctx, [x - 6 * s, y - 28 * s], [x + 6 * s, y - 28 * s], 1.8 * s, sigCol)
        bar(ctx, [x, y - 35 * s], [x, y - 21 * s], 1.8 * s, sigCol)
        if (e.found || pulse > 0.55) disc(ctx, x, y - 28 * s, 2.4 * s, '#ffffff', 8)
      }, v.cheap, 0.65)
      if (e.found && e.t < 4) {
        // Warm cyan eyes peering back for a moment from inside the duct vent!
        const vx = v.X(150)
        const vy = v.Y(e.y - 34)
        glow(ctx, CYAN, 10, () => {
          rect(ctx, vx - 4 * s, vy, 2.2 * s, 1.5 * s, CYAN)
          rect(ctx, vx + 2 * s, vy, 2.2 * s, 1.5 * s, CYAN)
        }, v.cheap)
      }
      break
    }
    case 'chart': {
      // Holographic star-chart pedestal on the high hall balcony: tower + lamp + striped sun.
      poly(ctx, [[x - 14 * s, y], [x - 10 * s, y - 22 * s], [x + 10 * s, y - 22 * s], [x + 14 * s, y]], pal[NEAR])
      rect(ctx, x - 11 * s, y - 24 * s, 22 * s, 3 * s, pal[MID + L])
      const col = e.found ? GOLD : CYAN
      glow(ctx, col, 14, () => {
        // Mini striped sun hologram hovering above the console.
        const hy = y - 42 * s - Math.sin(time * 2) * 2 * s
        disc(ctx, x + 7 * s, hy, 5.5 * s, e.found ? GOLD : col, 10)
        // Mini stepped tower silhouette & vertical lamp beam.
        poly(ctx, [[x - 12 * s, y - 28 * s], [x - 4 * s, y - 38 * s], [x + 2 * s, y - 38 * s], [x + 2 * s, y - 28 * s]], col)
        if (e.found || pulse > 0.4) rect(ctx, x - 2 * s, hy - 8 * s, 1.8 * s, y - 38 * s - (hy - 8 * s), GOLD)
      }, v.cheap, 0.75)
      break
    }
    case 'nest': {
      // Storm spire cairn + perched winged creature that takes flight when discovered!
      poly(ctx, [[x - 16 * s, y], [x - 9 * s, y - 12 * s], [x + 6 * s, y - 14 * s], [x + 15 * s, y]], pal[NEAR])
      const col = e.found ? GOLD : CYAN
      glow(ctx, col, 12, () => {
        const d = (3.5 + pulse * 1.5) * s
        poly(ctx, [[x, y - 20 * s - d], [x + d, y - 20 * s], [x, y - 20 * s + d], [x - d, y - 20 * s]], col)
      }, v.cheap, 0.75)
      if (!e.found) {
        // Perched winged silhouette waiting on the edge of the spire.
        drawWinged(ctx, v, e.x - 16, e.y - 10, 0.55, time * 0.35, 1)
      } else if (e.t < 4.5) {
        // Takes wing smoothly up and out across the stormy sky!
        const u = e.t
        drawWinged(ctx, v, e.x - 16 + u * 165, e.y - 14 - u * 110 - u * u * 18, 0.55 + Math.min(0.25, u * 0.1), time * 1.5, 1)
      }
      break
    }
  }
}

export function drawEchoes(ctx: CanvasRenderingContext2D, v: View, sc: Scene, world: World, time: number): void {
  for (const e of world.echoes) drawEchoItem(ctx, v, sc, e, time)
}
