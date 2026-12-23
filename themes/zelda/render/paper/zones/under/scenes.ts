/**
 * The pictures at the back of the Understory's rooms, the light in them, and who was there then. Everything is drawn in
 * pixels, 16 to a tile, dark card in front of light; the foot of a card is its last row. Nothing here stands on the
 * floor, and nothing asks where a chest or a foe is: a room may be laid out anew without a line changing here.
 */
import { dither, hash, mix, noise, Pix } from './pix'
import { each, terminal } from './furniture'
import { bust, CREAM, INKY, PEOPLE, person, pool, RIM, type RoomSet } from './set'

const W = 256
const CASE_D = '#4c4850'

/** A root, or a rag of anything: from (x, y) down `len`, `w` thick at the top, wandering. */
function root(p: Pix, c: string, x: number, y: number, len: number, w: number, seed: number, rim?: string) {
  let at = x
  for (let i = 0; i < len; i++) {
    at += (noise(seed * 31, i, 7, seed) - 0.5) * 1.3
    const t = Math.max(1, Math.round(w * (1 - i / len) ** 0.8))
    p.r(c, at - t / 2, y + i, t, 1)
    if (rim && t > 1) p.r(rim, at - t / 2, y + i)
  }
}

/** The underside of the ground: solid above, ragged below, with the edges of its sheets showing. */
function earth(p: Pix, c: string, depth: number, seed: number, rim: string) {
  for (let x = 0; x < p.w; x++) {
    const d = Math.round(depth + (noise(x, 0, 26, seed) - 0.5) * depth * 0.7 + (noise(x, 0, 7, seed + 1) - 0.5) * 5)
    p.r(c, x, 0, 1, d)
    p.r(rim, x, d - 1)
    for (let k = 1; k < 4; k++) if (noise(x, k * 40, 18, seed + 2) > 0.36) p.r(mix(c, rim, 0.2), x, d - 1 - k * 5)
  }
}

/** THE LANDING: under the wood. Its roots, and the pond's bright pane let into the ground overhead. */
export function landing(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 76, k: 1.05 })
  const back = new Pix(W, 76)
  earth(back, '#1d2140', 30, 12, '#5c8ea8')
  for (let i = 0; i < 26; i++) root(back, '#1d2140', 6 + i * 10 + hash(i, 1) * 6, 22, 14 + hash(i, 2) * 26, 2 + hash(i, 3) * 4, i, '#3f6a88')
  set.hang(back, 1)

  // The pane: the window of the great cassette, from inside. Four ticks on its frame, a leaf and a paper hull on the water.
  const panes = [0, 1, 2].map((f) => {
    const q = new Pix(104, 30)
    q.r(INKY, 3, 0, 98, 30).r(INKY, 0, 3, 104, 24).r(INKY, 1, 1, 102, 28)
    q.r(RIM, 4, 29, 96, 1).r('#6e5a72', 3, 0, 98, 1)
    q.r('#c8fffb', 6, 4, 92, 21).r('#c8fffb', 5, 6, 94, 17)
    for (let y = 4; y < 25; y++) for (let x = 5; x < 99; x++) {
      if (y < 6 && x < 7) continue
      const v = Math.abs(noise(x + f * 5, y * 2.4 - f * 4, 11, 4) - 0.5)
      if (v > 0.07) q.r(v > 0.24 ? '#3fc4d8' : '#7ff0f0', x, y)
      if (dither(x, y, (y - 14) / 22)) q.r('#2a9cbc', x, y)
    }
    q.ell('#143a4a', 26, 10, 7, 3).cut(0, 0, 0, 0).line('#c8fffb', 26, 10, 33, 8)
    q.ell('#143a4a', 38 + f, 17, 4, 2)
    q.poly('#1c3a50', [[66, 12], [84, 12], [79, 18], [71, 18]]).r('#2f6478', 74, 12, 1, 6)
    for (let i = 0; i < 4; i++) q.r(CREAM, 22 + i * 20, 26, 1, 3)
    return q
  })
  stage.card(panes[0]!, { x: 4.75, y: 1.9, z: 0.86, lean: 0.36, frames: panes, fps: 2.4 })

  const front = new Pix(W, 76)
  earth(front, INKY, 13, 22, '#4a4478')
  for (const [x, len, w] of [[8, 58, 11], [26, 44, 7], [40, 24, 4], [52, 34, 5], [206, 30, 5], [218, 22, 3], [231, 50, 9], [248, 60, 12]] as const) root(front, INKY, x, 8, len, w, x, '#4a4478')
  // Tape that has come through from above, caught in the roots.
  for (const [x, y, r] of [[34, 34, 7], [225, 38, 9]] as const) { front.ring('#5c3a30', x, y, r, r - 2, 2).ring('#a8704c', x - 1, y - 1, r, r - 2) }
  set.hang(front, 2)

  // Five lamps hung on the roots, then: the crew's.
  for (let i = 0; i < 5; i++) {
    const q = new Pix(9, 26)
    q.r(CREAM, 4, 0, 1, 14).r('#8a7a94', 2, 14, 5, 1).r(CREAM, 1, 15, 7, 8).r('#ffffff', 3, 17, 3, 4).r('#8a7a94', 2, 23, 5, 2)
    stage.card(q, { x: [1.6, 3.2, 5.1, 10.6, 13][i]!, y: 1.0 + [0, 0.3, 0.1, 0.25, 0][i]!, z: 0.98, lean: 0.4, side: 'B', sway: 1, phase: i * 1.7 })
  }

  set.floor((p) => {
    // The pane lies on the floor as light: its frame, its four ticks, the water in it, and the crowns that lean over it.
    const [x0, y0, x1, y1] = [44, 42, 212, 156]
    for (let i = 0; i < 4; i++) {
      const c = mix('#000000', glow, 0.07 + i * 0.05)
      p.r(c, x0 + i * 6 + 6, y0 + i * 5, x1 - x0 - i * 12 - 12, y1 - y0 - i * 10).r(c, x0 + i * 6, y0 + i * 5 + 6, x1 - x0 - i * 12, y1 - y0 - i * 10 - 12)
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const v = Math.abs(noise(x, y * 1.35, 17, 7) - 0.5) + Math.abs(noise(x, y * 1.35, 9, 17) - 0.5) * 0.3
      const e = Math.max(Math.abs(x - 128) / 84, Math.abs(y - 99) / 57)
      if (e < 0.94 && v < 0.05) p.r(mix('#000000', '#a8fff4', 0.5 - e * 0.22), x, y)
    }
    const lean = (x: number, y: number, r: number) => { for (let k = 0; k < 9; k++) { const a = k * 0.7; p.ell('#03080c', x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.5, r * (0.35 + hash(k, x) * 0.2), r * 0.3) } }
    for (const [x, y, r] of [[52, 46, 24], [40, 104, 20], [66, 154, 22], [204, 50, 22], [216, 112, 24], [186, 156, 20], [128, 160, 13]] as const) lean(x, y, r)
    for (const [x, y, tx, ty] of [[52, 46, 84, 70], [216, 112, 180, 102], [66, 154, 92, 130]] as const) p.line('#03080c', x, y, tx, ty, 3).line('#03080c', (x + tx) / 2, (y + ty) / 2, tx + 2, ty - 14, 1)
    for (let i = 0; i < 4; i++) p.r(mix('#000000', spark, 0.42), 98 + i * 20, 146, 2, 6)
  }, { wave: 1.6 })
  stage.beam(8, 7.2, 5, 9.4, 0.3, { top: 7 })
}

const SPINES = ['#7a4a5c', '#4c6a80', '#8a6a4a', '#5c5490', '#3f7a70', '#8a4a44', '#6a6a7c', '#94845c']

/** One bank of the shelves: the boards, the tapes on them, and who the tapes are. Rows run up out of the light. */
function shelves(w: number, h: number, look: number, seed: number, empty: boolean) {
  const boards = new Pix(w, h)
  const tapes = new Pix(w, h)
  const people = new Pix(w, h)
  const PITCH = 13
  boards.r('#150d1e', 0, 0, w, h)
  for (let row = 0, y = h - 2; y > 4; row++, y -= PITCH) {
    const up = row / (h / PITCH)
    const dim = (c: string) => mix(c, '#0c0716', Math.min(0.9, 0.12 + up * 0.75))
    if (empty) { boards.haze(mix('#0c0716', '#ffb45c', 0.5 * (1 - up)), 0, y - 11, w, 11, 0.8 - up * 0.5) }
    boards.r(dim('#6e4452'), 0, y, w, 2).r(dim('#a8787a'), 0, y, w, 1)
    boards.r(dim('#4a2c3c'), 0, y - PITCH + 2, 2, PITCH).r(dim('#4a2c3c'), w - 2, y - PITCH + 2, 2, PITCH)
    if (y < PITCH) continue
    for (let x = 4, n = 0; x + 10 < w; x += 12, n++) {
      const v = hash(n, row, seed)
      if (!empty && v > 0.05) {
        const c = dim(SPINES[Math.floor(v * 97) % SPINES.length]!)
        const tall = v > 0.9 ? 1 : 0
        tapes.r(mix(c, '#ffffff', 0.25), x, y - 8 - tall, 10, 1).r(c, x, y - 7 - tall, 10, 7 + tall)
        tapes.r(dim('#d8c8b8'), x + 1, y - 7 - tall, 8, 2)
        tapes.r('#08050f', x + 1, y - 4, 8, 3)
        // Its two hubs are turned to the middle of the room, and there is a light behind them.
        const eye = v > 0.6 ? '#ffc24a' : v > 0.3 ? '#ff8a6a' : '#ff5a6e'
        const e = mix(eye, '#2a0c1c', Math.min(0.55, up * 0.6))
        tapes.r(e, x + 2 + (look > 0 ? 1 : 0), y - 4 + (v > 0.5 ? 0 : 1), 2, 2).r(e, x + 6 + (look > 0 ? 1 : look < 0 ? -1 : 0), y - 4 + (v > 0.5 ? 0 : 1), 2, 2)
      }
      if (!empty && v > 0.05) bust(people, x + 5, y, Math.floor(v * 131) % PEOPLE, up > 0.55 ? '#16382e' : '#2f8a64', up > 0.55 ? '#4c9a74' : '#ffffff', look, up > 0.4 ? undefined : '#b0f0cc')
    }
  }
  return { boards, tapes, people }
}

/** THE MACHINE: four hundred years of people on shelves, each with its small light, all of them turned to the middle. */
export function machine(set: RoomSet) {
  const { stage, flag, glow, spark, h } = set.room
  const gone = flag('pw.done')
  const on = flag('under.machine')
  const bank = (w: number, tall: number, look: number, seed: number, at: { x: number; z: number; y: number; turn?: number; lean?: number }) => {
    const s = shelves(w, tall, look, seed, gone)
    s.boards.rim('#a8787a', '#6e4452', '#6e4452')
    stage.card(s.boards, { lean: 0.42, ...at })
    if (gone) return
    const f = { lean: 0.42, ...at, z: at.z + 0.03, y: at.y + 0.02 }
      stage.card(s.tapes, { ...f, side: 'A' })
    stage.card(s.people, { ...f, side: 'B' })
  }
  // The back wall, in an arc.
  bank(112, 95, 0, 1, { x: 4.5, y: 0.22, z: 0.96 })
  bank(68, 95, 1, 2, { x: 0.35, y: 0.22, z: 1.5, turn: 0.13 })
  bank(74, 95, -1, 3, { x: 11.05, y: 0.22, z: 0.92, turn: -0.13 })
  // And down both sides, on the walls.
  for (let i = 0; i < 3; i++) {
    const z = 3.4 + i * 2.7
    if (z > h - 2) break
    // (Not where there is a way out.)
    const solid = (x: number) => [-3, -2, -1, 0, 1].every(d => set.room.tile(x, Math.floor(z) + d) === '#')
    if (solid(0)) bank(34, 56, 1, 10 + i, { x: -1.35, y: 1.0, z: z + 0.4, turn: 0.4 })
    if (solid(15)) bank(34, 56, -1, 20 + i, { x: 15.42, y: 1.0, z: z - 0.4, turn: -0.4 })
  }
  // The floor is a reel, and the hub is where the machine stands.
  set.floor((p) => {
    const c = gone ? spark : glow
    const k = on || gone ? 0.34 : 0.17
    pool(p, c, 128, 96, 96, 72, k * 0.5)
    for (let r = 26; r < 100; r += 8) p.ring(mix('#000000', c, k * (1.25 - r / 110)), 128, 96, r, r * 0.76)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26
      p.line(mix('#000000', spark, k), 128 + Math.cos(a) * 16, 96 + Math.sin(a) * 12, 128 + Math.cos(a) * 25, 96 + Math.sin(a) * 19, 3)
    }
    p.ring(mix('#000000', spark, k), 128, 96, 26, 20, 2)
    // The stair out, once it is over (its tile is floor until then): treads of light, in a frame.
    if (gone) {
      pool(p, spark, 216, 152, 26, 20, 0.3)
      p.r(mix('#000000', spark, 0.9), 208, 144, 1, 16).r(mix('#000000', spark, 0.9), 223, 144, 1, 16)
      ;[1, 0.8, 0.6, 0.42, 0.28].forEach((a, i) => p.r(mix('#000000', CREAM, a), 212 - Math.floor(i * 0.75), 145 + i * 3, 8 + Math.floor(i * 1.5), 2))
    }
    // A small light from every shelf.
    if (!gone) for (let i = 0; i < 40; i++) p.r(mix('#000000', i % 3 ? glow : spark, 0.28), 18 + hash(i, 1) * 220, 18 + hash(i, 2) * 20, 2, 1)
  })
  stage.beam(8, 6.6, 1.6, 6, gone ? 0.5 : on ? 0.36 : 0.16, { top: 7, c: gone ? spark : glow })
  if (gone) stage.beam(13.5, 9.6, 0.5, 2.4, 0.5, { top: 7, c: spark })
}

/** THE TYPING POOL: the machines in their tiers, all of them on, and one still typing. */
export function typing(set: RoomSet) {
  const { stage, glow } = set.room
  set.glowWall({ h: 78, k: 0.85 })
  // Three tiers, the far ones higher and dimmer.
  const tiers = new Pix(W, 78)
  const heads = new Pix(W, 78)
  const TIER = [{ y: 10, dim: 0.62, dx: 10 }, { y: 31, dim: 0.36, dx: 0 }] as const
  TIER.forEach((t, k) => {
    tiers.r(mix('#1a2a30', INKY, t.dim * 0.7), 0, t.y + 15, W, 78 - t.y - 15).r(mix('#5a7a74', INKY, t.dim), 0, t.y + 15, W, 1)
    for (let i = 0; i * 21 + t.dx < W - 14; i++) {
      const x = i * 21 + t.dx
      terminal(tiers, x, t.y, t.dim, 2 + Math.floor(hash(i, k, 6) * 3), i + k * 40)
      bust(heads, x + 9, t.y + 3, Math.floor(hash(i, k, 9) * PEOPLE), k ? '#4c9a74' : '#1c4a3c', null)
      heads.r(k ? CREAM : '#4c9a74', x + 5, t.y - 7, 1, 3).r(k ? CREAM : '#4c9a74', x + 13, t.y - 7, 1, 3).r(k ? CREAM : '#4c9a74', x + 6, t.y - 9, 7, 1)
    }
  })
  set.hang(tiers, 1)
  set.hang(heads, 1, { side: 'B', z: 0.6 })

  const near = new Pix(W, 34)
  near.r('#16242a', 0, 25, W, 9).r('#7a9a90', 0, 25, W, 1)
  for (let i = 0; i < 12; i++) {
    const x = i * 21 + 4
    terminal(near, x, 8, 0.08, 2 + Math.floor(hash(i, 8, 6) * 3), i + 80)
  }
  set.hang(near, 2)
  // Strip lights, one of them tired.
  for (let i = 0; i < 3; i++) {
    const q = new Pix(52, 7)
    q.r(CASE_D, 0, 0, 52, 3).r('#d8fff0', 2, 3, 48, 2).r(glow, 2, 5, 48, 1)
    stage.card(q, { x: [0.9, 6.3, 11.7][i]!, y: 3.1, z: 0.3, lean: 0.5, flicker: i === 2 ? 0.7 : 0.08, phase: i * 2 })
  }
  set.floor((p) => {
    // Every screen lays a square of green in front of it, and the paper has reached the floor.
    for (let i = 0; i < 12; i++) {
      const x = i * 21 + 6
      for (let j = 0; j < 4; j++) p.haze(mix('#000000', glow, 0.17 * (1 - j / 5)), x - j, 16 + j * 7, 14 + j * 2, 7, 1 - j * 0.16)
    }
    pool(p, glow, 128, 110, 110, 64, 0.08, 4)
    each(set.room, 'S', (x, y) => {
      pool(p, glow, x * 16 + 8, y * 16 + 6, 40, 22, 0.42, 4)
      // What it has typed lies in folds all round it.
      for (let i = 0; i < 9; i++) {
        const px = Math.round(x * 16 + 1 - Math.sin(i * 0.8) * 9 - i * i * 0.5)
        const py = y * 16 - 9 - i * 7
        p.r('#16241c', px - 1, py - 1, 17, 9).r(i % 2 ? '#62705f' : '#4c5a4c', px, py, 15, 7).r('#8a9a86', px, py, 15, 1)
        for (let l = 0; l < 2; l++) p.r('#22382e', px + 2, py + 2 + l * 2, 4 + Math.floor(hash(i, l, 2) * 7), 1)
      }
    })
  })
}

/**
 * Strips of parcel tape on `p`, each from (x0, y0) to (x1, y1), `w` wide: half clear, so what is behind comes through
 * (`under`, whose own corner lies at (dx, dy) of `p`), and darker where two lie over each other; a gloss along the length,
 * wrinkles, bubbles under it, and at both ends the teeth it was torn off on.
 */
function parcelTape(p: Pix, under: Pix, dx: number, dy: number, strips: ReadonlyArray<readonly [number, number, number, number, number]>) {
  const top = p.g.getImageData(0, 0, p.w, p.h).data
  const back = under.g.getImageData(0, 0, under.w, under.h).data
  const laid = new Uint8Array(p.w * p.h)
  strips.forEach(([x0, y0, x1, y1, w], n) => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len]
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - w)); y < Math.min(p.h, Math.max(y0, y1) + w); y++) for (let x = Math.floor(Math.min(x0, x1) - w); x < Math.max(x0, x1) + w; x++) {
      if (x < 0 || x >= p.w) continue
      const a = (x - x0) * ux + (y - y0) * uy
      const v = (y - y0) * ux - (x - x0) * uy + w / 2
      const tooth = Math.abs(((v + 40) % 4) - 2)
      if (v < 0 || v >= w || a < tooth || a > len - tooth) continue
      const i = (y * p.w + x) * 4
      let c: string
      if (top[i + 3]! > 127) c = mix(hexAt(top, i), '#9a6238', 0.72)
      else {
        const [sx, sy] = [x - dx, y - dy]
        c = sx >= 0 && sy >= 0 && sx < under.w && sy < under.h ? mix(hexAt(back, (sy * under.w + sx) * 4), '#8a4c2c', 0.5) : '#7a4630'
      }
      const over = laid[y * p.w + x]!++
      if (over) c = mix(c, '#3a1a14', 0.36 * over)
      // Gloss: a clean streak, with a break in it wherever the tape has wrinkled.
      const wrinkle = hash(Math.floor((a + v * 0.7) / 7), n, 61) > 0.78 && Math.floor(a + v * 0.7) % 7 < 2
      if (wrinkle) c = Math.floor(a + v * 0.7) % 7 ? mix(c, '#3a1a14', 0.4) : mix(c, '#ffe4b0', 0.5)
      else if (v > w * 0.22 && v < w * 0.22 + 2.2) c = mix(c, '#ffe8c0', over ? 0.25 : 0.5)
      else if (v < 1) c = mix(c, '#ffd8a0', 0.45)
      else if (v >= w - 1) c = mix(c, '#2a1210', 0.5)
      if (a < tooth + 1 || a > len - tooth - 1) c = mix(c, '#ffe8c0', 0.4)
      p.r(c, x, y)
    }
    // Air it was laid over: a pale rim, and clearer inside.
    for (let k = 0; k < 6; k++) {
      const a = 12 + hash(k, n, 62) * (len - 24)
      const v = (hash(k, n, 63) - 0.4) * w * 0.5
      const [bx, by] = [x0 + ux * a - uy * v, y0 + uy * a + ux * v]
      const r = 1 + hash(k, n, 64) * 1.4
      p.r('#ffd8a0', bx - r, by - r, r * 2, 1).r('#6a3420', bx - r, by + r, r * 2, 1)
    }
  })
}
const hexAt = (d: Uint8ClampedArray, i: number) => `#${[0, 1, 2].map(k => d[i + k]!.toString(16).padStart(2, '0')).join('')}`

/** THE TORN CORNER: the hole he came in by, and the tape somebody put across it. */
export function corner(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 70, k: 0.55 })
  const sky = new Pix(132, 74)
  // Dusk, a long way up, and the trunks of the wood going up to it.
  for (let y = 0; y < 74; y++) {
    const u = y / 74
    const bands = ['#7a3f78', '#b8506c', '#e8785c', '#ffb45c', '#ffd98a']
    const v = u * 5.2
    const i = Math.min(4, Math.floor(v))
    for (let x = 0; x < 132; x++) sky.r(dither(x, y, v - i) ? bands[Math.min(4, i + 1)]! : bands[i]!, x, y)
  }
  for (const [x, w, lean] of [[14, 7, 16], [34, 4, 9], [58, 9, 2], [84, 5, -7], [104, 8, -14], [122, 4, -20]] as const) {
    sky.poly('#3a1c44', [[x, 74], [x + w, 74], [x + w * 0.5 + lean, 0], [x + w * 0.3 + lean, 0]]).line('#e8785c', x + 1, 73, x + w * 0.35 + lean, 4)
    for (let k = 0; k < 4; k++) sky.line('#3a1c44', x + w / 2 + lean * 0.25 * k, 58 - k * 14, x + w / 2 + (k % 2 ? 13 : -13), 46 - k * 14)
  }
  stage.card(sky, { x: 6.6, y: 0.5, z: 0.5, lean: 0.4 })
  // The sheet with the tear in it: fibres along its lip.
  const sheet = new Pix(W, 80)
  sheet.r('#2c1f38', 0, 0, W, 80)
  for (let y = 0; y < 80; y += 4) for (let x = (y * 7) % 9; x < W; x += 9) if (hash(x, y, 5) > 0.5) sheet.r('#372846', x, y, 5, 1)
  const lip = (y: number, s: number) => Math.round((noise(y, s, 6, 3) - 0.5) * 14 + (noise(y, s, 2, 7) - 0.5) * 5)
  for (let y = 10; y < 80; y++) {
    const u = (y - 10) / 58
    const half = u > 1 ? 0 : Math.sqrt(1 - (u * 1.7 - 0.85) ** 2) * 52
    if (!half) continue
    const l = Math.round(170 - half + lip(y, 1))
    const r = Math.round(170 + half + lip(y, 50))
    sheet.r('#f6efe2', l - 3, y, 3, 1).r('#c4a4ae', l - 5, y, 2, 1).r('#f6efe2', r, y, 2, 1).r('#8f7f96', r + 2, y, 2, 1).cut(l, y, r - l, 1)
    if (hash(y, 1) > 0.75) sheet.r('#f6efe2', l, y, 3, 1)
    if (hash(y, 2) > 0.75) sheet.r('#f6efe2', r - 3, y, 3, 1)
  }
  // Parcel tape across it, by somebody whose hands shook: five goes at it, two of them in the wrong place, and the
  // dusk comes through every one. (The sky's card lies this far behind the sheet, as the eye has it.)
  parcelTape(sheet, sky, 105, 1, [[112, 63, 236, 31, 13], [106, 27, 232, 58, 13], [128, 47, 226, 40, 13], [96, 66, 150, 77, 11], [204, 16, 240, 27, 11]])
  set.hang(sheet, 2, { rim: '#c4a4ae' })
  // The end that has let go curls down off it, and stirs in the draught.
  const curl = new Pix(22, 30)
  for (let y = 0; y < 30; y++) {
    const u = y / 29
    const w = Math.round(13 - u * 3 - Math.sin(u * Math.PI) * 2)
    const x = Math.round(3 + Math.sin(u * 2.6) * 5)
    // (Its back is the dull side; where it turns over, the gum.)
    const c = u < 0.55 ? mix('#a86a3c', '#6a3e28', u * 1.4) : mix('#c89a68', '#8a6244', (u - 0.55) * 2)
    curl.r(c, x, y, w, 1).r(u < 0.55 ? '#f0c890' : '#e8d0a4', x + 2, y, u < 0.55 ? 2 : 1, 1).r('#4a2a1c', x + w - 1, y)
    if (y === 16) curl.r('#4a2a1c', x, y, w, 1)
    if (y > 27) for (let i = 0; i < w; i++) if ((i + (y === 29 ? 1 : 0)) % 3) curl.cut(x + i, y)
  }
  stage.card(curl, { x: 6.35, y: 0.95, z: 1.04, lean: 0.36, sway: 2.4, phase: 1 })
  // Then: the corner is whole, and only pencilled where it is to be broken. Two hands are at it.
  const whole = new Pix(132, 74)
  whole.r('#4c3a5c', 0, 0, 132, 74)
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; if (i % 3) whole.r(CREAM, 66 + Math.cos(a) * 50, 40 + Math.sin(a) * 28, 3, 1) }
  person(whole, 42, 76, '#3f9070', 1, 1.3)
  person(whole, 92, 76, '#3f9070', 3, 1.3)
  whole.r('#ffffff', 40, 41, 1, 2).r('#ffffff', 44, 41, 1, 2).r('#ffffff', 90, 41, 1, 2).r('#ffffff', 94, 41, 1, 2)
  stage.card(whole, { x: 6.6, y: 0.5, z: 0.54, lean: 0.4, side: 'B' })
  set.floor((p) => {
    // What gets past the tape lies on the floor in the hole's own shape, with the two strips dark across it.
    for (let y = 26; y < 92; y++) {
      const u = (y - 59) / 33
      const half = Math.sqrt(Math.max(0, 1 - u * u)) * 36
      const l = 62 - half + lip(y, 1) * 0.6
      const r = 62 + half + lip(y, 50) * 0.6
      p.r(mix('#000000', glow, 0.3), l, y, r - l, 1).r(mix('#000000', spark, 0.4), l, y, 2, 1).r(mix('#000000', spark, 0.4), r - 2, y, 2, 1)
    }
    p.poly('#060302', [[18, 74], [22, 84], [108, 48], [104, 38]]).poly('#060302', [[18, 44], [24, 35], [106, 70], [102, 80]])
    pool(p, glow, 170, 116, 60, 44, 0.12, 4)
  })
  stage.beam(3.9, 5.2, 2.4, 4.4, 0.34, { top: 7, dx: 1.4 })
}

/** One of BERT's faces, on its string: 22 by 26 below 22 of string. */
function mask(kind: number, back: boolean): Pix {
  const p = new Pix(24, 50)
  p.r('#8a7a94', 12, 0, 1, 26)
  const c = back ? '#4c4066' : ['#efe4e6', '#e8c8d4', '#dcd8f4', '#f4dcc0', '#d8c4e0', '#efe4e6'][kind]!
  const d = back ? '#32294c' : mix(c, '#5a3a6a', 0.4)
  if (kind === 1) p.poly(c, [[3, 26], [21, 26], [21, 38], [12, 50], [3, 38]])
  else if (kind === 2) p.poly(c, [[2, 24], [7, 28], [17, 28], [22, 24], [21, 40], [16, 49], [8, 49], [3, 40]])
  else if (kind === 4) p.r(c, 3, 26, 18, 22)
  else p.ell(c, 12, 37, 9.5, 12.5)
  // Lit from below and from the right.
  for (let y = 24; y < 50; y++) for (let x = 0; x < 10; x++) if (dither(x, y, 0.5 - (x - 3) / 9)) { p.g.save(); p.g.globalCompositeOperation = 'source-atop'; p.r(d, x, y); p.g.restore() }
  if (back) { p.r('#ffd070', 1, 34, 22, 1).r('#8a7a94', 10, 30, 4, 1); return p.rim('#c4a4ae') }
  const e = INKY
  if (kind === 0) p.r(e, 6, 34, 4, 2).r(e, 14, 34, 4, 2).r(e, 9, 43, 6, 1)
  if (kind === 1) p.line(e, 5, 32, 9, 35, 2).line(e, 18, 32, 14, 35, 2).r(e, 9, 42, 6, 1).r(e, 8, 43, 1).r(e, 15, 43, 1)
  if (kind === 2) p.r(e, 6, 34, 4, 3).r(e, 14, 34, 4, 3).r('#ff5cc8', 7, 35).r('#ff5cc8', 16, 35).r(e, 8, 42, 8, 3).r(c, 9, 42).r(c, 12, 42).r(c, 14, 44)
  if (kind === 3) p.r(e, 6, 35, 4, 1).r(e, 14, 35, 4, 1).r('#c8485c', 11, 41, 2, 3)
  if (kind === 4) { p.r(e, 5, 31, 14, 4).r('#8cf8f8', 7, 32, 3, 1).r('#8cf8f8', 14, 32, 3, 1); for (let i = 0; i < 4; i++) p.r(e, 7, 39 + i * 2, 10, 1) }
  if (kind === 5) p.r(e, 6, 33, 4, 4).r(e, 14, 33, 4, 4).r(e, 7, 38, 1, 4).r(e, 16, 38, 1, 4)
  return p.rim('#ffffff', '#ffffff', '#ff9ade')
}

/** THE BLANKS: the faces it has, hung up to dry, and over them all the one it has not filled in. */
export function blanks(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 80, k: 1 })
  // The one with nothing in it.
  const big = new Pix(84, 78)
  big.poly('#d8c4d8', [[6, 26], [14, 6], [30, 0], [54, 0], [70, 6], [78, 26], [77, 52], [64, 71], [48, 77], [36, 77], [20, 71], [7, 52]])
  for (let y = 0; y < 78; y++) for (let x = 0; x < 84; x++) {
    const l = (x - 10) / 60 + (y - 40) / 160
    big.g.save(); big.g.globalCompositeOperation = 'source-atop'
    if (dither(x, y, 0.9 - l * 1.5)) big.r('#7a5a92', x, y)
    if (dither(x, y, 0.35 - l * 1.4)) big.r('#3c2a58', x, y)
    if (dither(x, y, (l - 0.85) * 2)) big.r('#ffb0e0', x, y)
    big.g.restore()
  }
  big.poly(INKY, [[15, 47], [21, 42], [34, 45], [35, 50], [23, 52]]).poly(INKY, [[69, 47], [63, 42], [50, 45], [49, 50], [61, 52]])
  big.r(glow, 21, 47, 11, 1).r(glow, 52, 47, 11, 1).r('#ffffff', 27, 47, 3, 1).r('#ffffff', 54, 47, 3, 1)
  big.line('#7a5a92', 42, 48, 39, 58).r('#7a5a92', 38, 59, 7, 1)
  // Where its mouth goes there is a dotted line.
  for (let i = 0; i < 6; i++) big.r('#4a2a5c', 28 + i * 5, 66, 3, 1)
  big.rim('#ffffff', '#8a6aa0', '#ff9ade')
  stage.card(big, { x: 5.4, y: 0.24, z: 0.96, lean: 0.34, phase: 0.4 })
  const wire = new Pix(W, 2)
  wire.r('#8a7a94', 0, 0, W, 1)
  stage.card(wire, { x: 0, y: 3.35, z: 0.2, lean: 0.36 })
  const faces = [0, 1, 2, 3, 4, 5].map(k => mask(k, false))
  const backs = [0, 1, 2, 3, 4, 5].map(k => mask(k, true))
  const at: ReadonlyArray<readonly [number, number, number]> = [[0.9, 0.5, 3], [2.5, 0.95, 0], [3.9, 0.45, 2], [10.8, 0.55, 1], [12.3, 1.0, 4], [13.6, 0.4, 5]]
  at.forEach(([x, y, k], i) => {
    const o = { x, y, z: 1.0, lean: 0.36, sway: 1.8, phase: i * 1.9 }
    stage.card(faces[k]!, { ...o, side: 'A' })
    stage.card(backs[k]!, { ...o, side: 'B' })
  })
  set.floor((p) => {
    // A ring to fight in, as four corners of a frame with nothing written in it.
    pool(p, glow, 128, 100, 96, 66, 0.1, 4)
    const c = mix('#000000', glow, 0.42)
    for (const [x, y, sx, sy] of [[44, 46, 1, 1], [211, 46, -1, 1], [44, 153, 1, -1], [211, 153, -1, -1]] as const) {
      p.r(c, sx > 0 ? x : x - 25, y - 1, 26, 2).r(c, x - 1, sy > 0 ? y : y - 25, 2, 26)
    }
    for (let i = 0; i < 9; i++) p.r(mix('#000000', spark, 0.26), 64 + i * 15, 128, 9, 1)
    // The big one's shadow, long, with the light coming through its eyes.
    p.poly('#04020a', [[98, 14], [158, 14], [166, 40], [150, 66], [128, 74], [106, 66], [90, 40]])
    p.poly(mix('#000000', glow, 0.6), [[104, 38], [120, 42], [118, 47], [106, 45]]).poly(mix('#000000', glow, 0.6), [[152, 38], [136, 42], [138, 47], [150, 45]])
  })
}

/** THE LISTENING ROOM: foam on every wall, and the ear. */
export function listening(set: RoomSet) {
  const { stage, glow } = set.room
  const foam = new Pix(W, 78)
  foam.r('#121638', 0, 0, W, 78)
  // Wedges, turned this way and that, square by square.
  for (let by = 0; by * 13 < 78; by++) for (let bx = 0; bx * 13 < W; bx++) {
    const up = 1 - by * 13 / 78
    const [lo, mid, hi] = [mix('#141a44', '#0a0c22', up), mix('#2c3c86', '#101436', up), mix('#6a8ce0', '#1c2454', up)]
    for (let i = 0; i < 3; i++) {
      if ((bx + by) % 2) foam.r(lo, bx * 13 + i * 4, by * 13, 1, 12).r(mid, bx * 13 + i * 4 + 1, by * 13, 2, 12).r(hi, bx * 13 + i * 4 + 3, by * 13, 1, 12)
      else foam.r(hi, bx * 13, by * 13 + i * 4, 12, 1).r(mid, bx * 13, by * 13 + i * 4 + 1, 12, 2).r(lo, bx * 13, by * 13 + i * 4 + 3, 12, 1)
    }
  }
  set.hang(foam, 2, { solid: true })
  // The ear: laid up out of sheets, each cut a little smaller, with what it hears by at the bottom of it.
  const ear = new Pix(98, 80)
  const OUTER = [[26, 71], [14, 54], [7, 34], [9, 16], [22, 5], [42, 0], [64, 3], [82, 14], [89, 31], [84, 47], [70, 58], [60, 67], [51, 77], [37, 80], [29, 77]] as const
  const ply = (k: number, dx = 0, dy = 0) => OUTER.map(([x, y]) => [44 + (x - 44) * k + dx, 38 + (y - 38) * k + dy] as const)
  const BLUSH = '#ff9ade'
  ear.poly('#8a5078', ply(1)).poly('#c4809c', ply(0.97, 0, -1)).poly('#5c3462', ply(0.86, 1, -1)).poly('#8a5078', ply(0.8, 1, -1)).poly(BLUSH, ply(0.79, 0, 0)).poly('#a8688c', ply(0.77, 0, 0.6))
  // The lobe is all of a piece.
  ear.poly('#c4809c', [[25, 66], [60, 62], [51, 75], [37, 78], [30, 75]]).poly('#a8688c', [[29, 68], [54, 66], [48, 73], [37, 75]])
  // The fold, and the bowl under it, sheet by sheet down to where it hears.
  ear.poly('#4a2a54', [[24, 20], [44, 12], [62, 17], [70, 31], [64, 46], [50, 57], [32, 60], [23, 48], [20, 32]])
  ear.poly('#c4809c', [[36, 18], [50, 17], [62, 24], [64, 34], [58, 45], [48, 53], [47, 50], [55, 42], [59, 33], [56, 26], [47, 22], [36, 23]]).r(BLUSH, 44, 17, 8, 1)
  for (const [k, c] of [[1, '#7a466c'], [0.84, BLUSH], [0.8, '#38204a'], [0.6, glow], [0.56, '#1a1232']] as const) ear.ell(c, 39, 40, 17 * k, 16 * k)
  ear.ell('#0a0816', 39, 40, 8).ell('#5c66a0', 39, 40, 7).ell('#23284e', 39, 39.5, 5.6).ell('#a8b8ff', 39, 40, 2.6).ell('#12122a', 39, 40, 1.5)
  ear.poly('#8a5078', [[8, 32], [18, 34], [25, 40], [23, 48], [13, 52]]).poly('#c4809c', [[8, 32], [18, 34], [24, 40], [20, 43], [10, 40]])
  // Cones let into the rim of it.
  for (const [x, y, q] of [[76, 38, 5], [73, 20, 4.5], [55, 8, 4.5], [30, 9, 4]] as const) ear.ell('#0a0816', x, y, q).ell('#5c66a0', x, y, q - 1).ell('#23284e', x, y, q - 2).r('#a8b8ff', x - 1, y - 1, 2, 2)
  ear.rim('#ffd8e8', '#ffd8e8', '#5c3462')
  stage.card(ear, { x: 5.0, y: 0.16, z: 1.02, lean: 0.34 })
  // Horns to either side, and the wires.
  for (const [x, f] of [[0.7, false], [12.1, true]] as const) {
    const q = new Pix(50, 46)
    q.poly('#3c3468', [[4, 4], [34, 16], [34, 30], [4, 42]]).poly('#5c5490', [[4, 4], [34, 16], [34, 20], [4, 16]]).ell('#12102a', 5, 23, 5, 20).ring(glow, 5, 23, 5, 20).r('#8a7ab8', 34, 15, 10, 16).r('#4c4478', 34, 26, 10, 5).r('#241c40', 38, 31, 3, 15)
    for (let i = 0; i < 3; i++) q.line('#7a70b0', 8, 12 + i * 10, 33, 18 + i * 5)
    stage.card(q.rim('#c4b4e8'), { x, y: 0.3, z: 1.04, lean: 0.36, flip: f })
  }
  // Those who sat here with their hands to their ears, then.
  for (const [x, k] of [[2.2, 1], [3.6, 6], [11.6, 2], [13.2, 5]] as const) {
    const q = new Pix(20, 22)
    bust(q, 10, 22, k, '#4c9a74', '#ffffff', 0, '#b0f0cc')
    q.r(CREAM, 5, 10, 2, 5).r(CREAM, 14, 10, 2, 5).r(CREAM, 6, 8, 9, 1)
    stage.card(q, { x, y: 0.2, z: 1.08, lean: 0.36, side: 'B', scale: 1.4 / 16 })
  }
  set.floor((p) => {
    // A lamp on the boards before it, and nothing else: whatever is a ring in here is a sound.
    pool(p, glow, 134, 40, 104, 44, 0.12, 4)
  })
}

/** THE FAINT ROOM: a waiting room, printed twice and not quite in the same place. */
export function faint(set: RoomSet) {
  const { stage, glow, spark } = set.room
  set.glowWall({ h: 74, k: 0.85, c: '#8a78e0', c2: glow })
  const drawn = (p: Pix, c: string, fill: string | null, dx: number, dy: number) => {
    const box = (x: number, y: number, w: number, h: number) => { if (fill) p.r(fill, x + dx, y + dy, w, h); p.r(c, x + dx, y + dy, w, 1).r(c, x + dx, y + dy + h - 1, w, 1).r(c, x + dx, y + dy, 1, h).r(c, x + dx + w - 1, y + dy, 1, h) }
    // A clock with no hands, a notice, a row of chairs, a plant, a door that is not one.
    p.ring(c, 150 + dx, 18 + dy, 9)
    for (let i = 0; i < 12; i += 3) p.r(c, 150 + dx + Math.cos(i * 0.524) * 6, 18 + dy + Math.sin(i * 0.524) * 6)
    box(54, 8, 30, 20)
    for (let i = 0; i < 4; i++) p.r(c, 58 + dx, 12 + dy + i * 4, 22 - (i % 2) * 7, 1)
    for (let i = 0; i < 4; i++) { const x = 136 + i * 19; box(x, 42, 14, 13); box(x - 1, 54, 16, 5); p.r(c, x + dx, 59 + dy, 1, 11).r(c, x + 13 + dx, 59 + dy, 1, 11) }
    box(56, 56, 13, 14)
    for (let i = 0; i < 7; i++) p.line(c, 62 + dx, 56 + dy, 62 + dx + Math.cos(-0.3 - i * 0.42) * 17, 56 + dy + Math.sin(-0.3 - i * 0.42) * 22)
    box(78, 32, 26, 38)
    p.r(c, 98 + dx, 52 + dy, 3, 1)
  }
  const card = new Pix(W, 72)
  card.r('#282250', 0, 0, W, 72)
  for (let y = 0; y < 72; y += 2) for (let x = y % 4; x < W; x += 4) card.r('#322b62', x, y)
  for (let i = 0; i < 9; i++) card.r('#322b62', 0, 5 + i * 8, W, 1)
  const cyan = new Pix(W, 72)
  cyan.put(card, 0, 0)
  drawn(cyan, '#3fb8c8', null, 1, 0)
  drawn(cyan, '#ff5cc8', null, -2, -1)
  set.hang(cyan, 2, { side: 'A' })
  const solid = new Pix(W, 72)
  solid.put(card, 0, 0)
  drawn(solid, '#d8f8ff', '#5c70c8', 0, 0)
  for (let i = 0; i < 4; i++) if (i !== 2) bust(solid, 143 + i * 19, 57, (i * 3) % PEOPLE, '#8fd8b4', '#0a0716', 0)
  set.hang(solid, 2, { side: 'B' })
  set.floor((p) => {
    pool(p, glow, 128, 40, 90, 26, 0.14, 3)
    // The strip light hums, and throws its own two shadows of everything.
    for (let i = 0; i < 5; i++) p.r(mix('#000000', spark, 0.16), 60 + i * 28 + 2, 32, 18, 2).r(mix('#000000', '#ff5cc8', 0.16), 60 + i * 28 - 1, 30, 18, 2)
  })
  const tube = new Pix(60, 7)
  tube.r(CASE_D, 0, 0, 60, 3).r('#e8e4ff', 2, 3, 56, 2).r(spark, 2, 5, 56, 1)
  stage.card(tube, { x: 9.4, y: 2.45, z: 0.8, lean: 0.36, flicker: 0.55, phase: 4 })
}
