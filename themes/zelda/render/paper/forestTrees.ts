/**
 * The trees that stand along the edge of a paper wood, and what grows between them.
 *
 * Each is two to four plies of card, one behind the other, drawn pixel by pixel in inks (`forestInk.ts`): the back
 * ply is the silhouette with the cream scissor cut round it, the plies in front are smaller, lighter and a step nearer
 * the light. The plies are separate cards in the world (`forest.ts` sets them `z` apart), so they shade each other and
 * slide a little as the camera passes. Sizes are in classic pixels: a tile is 16.
 *
 * Pure and deterministic.
 */
import { INK, Leaf, LeafTone, leafInk, type TreeKind } from './forestInk'

/** One card: `px` holds ink numbers, `x` and `y` its corner from the tree's foot (y up), `z` how far in front of the trunk. */
export interface Ply { w: number; h: number; px: Uint8Array; x: number; y: number; z: number }
export interface TreeArt { kind: TreeKind | LowKind; h: number; w: number; plies: Ply[] }
export type LowKind = 'fern' | 'bush' | 'caps' | 'stump' | 'sapling' | 'grass' | 'loop'

const W = 48
const H = 60
const CX = 24

/** A sheet of card while it is being drawn: x from the left, y from the foot upwards. */
class Card {
  readonly p = new Uint8Array(W * H)
  set(x: number, y: number, c: number) {
    x = Math.round(x) + CX
    y = Math.round(y)
    if (x >= 1 && y >= 0 && x < W - 1 && y < H - 1) this.p[y * W + x] = c
  }
  get(x: number, y: number): number {
    x += CX
    return x >= 0 && y >= 0 && x < W && y < H ? this.p[y * W + x]! : 0
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c)
  }
  disc(cx: number, cy: number, r: number, c: number, squash = 1) {
    for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) if (x * x + (y / squash) * (y / squash) <= r * r + 0.5) this.set(cx + x, cy + y, c)
  }
  /** Recolour the pixels of `from` where `when` says so. */
  tint(from: number, to: number, when: (x: number, y: number) => boolean) {
    for (let y = 0; y < H; y++) for (let x = -CX; x < CX; x++) if (this.get(x, y) === from && when(x, y)) this.set(x, y, to)
  }
  /** The scissor cut: one pixel round everything drawn, `lit` where it looks up or left, `shade` below. */
  cut(lit: number, shade: number) {
    const q = this.p.slice()
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && q[y * W + x]! > 0
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (at(x, y)) continue
        const below = at(x, y - 1) || at(x + 1, y)
        const above = at(x, y + 1) || at(x - 1, y)
        if (below) this.p[y * W + x] = lit
        else if (above) this.p[y * W + x] = shade
      }
    }
    return this
  }
  /** Where this card's cut lies on another card, it is that leaf's own light and not cream: one tree, one outline. */
  over(under: Card, lit: number, shade: number) {
    for (let i = 0; i < this.p.length; i++) {
      if (!under.p[i]) continue
      if (this.p[i] === INK.cut) this.p[i] = lit
      else if (this.p[i] === INK.cutShade) this.p[i] = shade
    }
    return this
  }
  ply(z: number): Ply {
    let x0 = W, x1 = -1, y0 = H, y1 = -1
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.p[y * W + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const w = Math.max(1, x1 - x0 + 1)
    const h = Math.max(1, y1 - y0 + 1)
    const px = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = this.p[(y0 + y) * W + x0 + x] ?? 0
    return { w, h, px, x: x0 - CX, y: y0, z }
  }
}

type Rand = () => number
function dice(seed: number): Rand {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13; s >>>= 0
    s ^= s >>> 17
    s ^= s << 5; s >>>= 0
    return s / 4294967296
  }
}

const tones = (l: Leaf) => ({
  line: leafInk(l, LeafTone.Line), dark: leafInk(l, LeafTone.Dark), mid: leafInk(l, LeafTone.Mid),
  light: leafInk(l, LeafTone.Light), high: leafInk(l, LeafTone.High), rim: leafInk(l, LeafTone.Rim),
})

function trunk(c: Card, h: number, w: number, r: Rand) {
  const x = -Math.floor(w / 2)
  c.rect(x, 0, w, h, INK.trunkM)
  c.rect(x + w - 1, 0, 1, h, INK.trunkD)
  c.rect(x, 1, 1, h - 1, INK.trunkL)
  // Roots, spread on the litter.
  c.rect(x - 1, 0, 1, 2, INK.trunkM)
  c.rect(x + w, 0, 1, 1, INK.trunkD)
  if (w > 3) { c.rect(x + w, 1, 1, 1, INK.trunkD); c.rect(x - 2, 0, 1, 1, INK.trunkL) }
  for (let y = 2; y < h; y += 3) if (r() < 0.6) c.set(x + 1 + Math.floor(r() * (w - 2)), y, INK.trunkD)
}

/** A few leaves in a drift: two-pixel ticks, lit from the upper left. */
function ticks(c: Card, on: number, tone: number, n: number, r: Rand, x0: number, x1: number, y0: number, y1: number) {
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + r() * (x1 - x0))
    const y = Math.round(y0 + r() * (y1 - y0))
    if (c.get(x, y) !== on || c.get(x + 2, y) !== on) continue
    c.set(x, y, tone)
    c.set(x + 1, y, tone)
    if (r() < 0.6) c.set(x + 1, y + 1, tone)
  }
}

/** Leaves as a paper-cutter shows them: rows of small scallops, lit from the upper left. */
function scallops(c: Card, on: number, under: number, lit: number, seed: number) {
  const old = c.p.slice()
  const at = (x: number, y: number) => old[y * W + x + CX] === on
  for (let gy = 0; gy * 4 < H; gy++) {
    for (let gx = -4; gx < 5; gx++) {
      const x = gx * 6 + (gy & 1) * 3 + (seed % 3)
      const y = gy * 4 + (seed % 2)
      if (![0, 1, 2, 3, 4].every(i => at(x + i, y) && at(x + i, y + 1))) continue
      c.set(x, y + 1, under); c.set(x + 1, y, under); c.set(x + 2, y, under); c.set(x + 3, y, under); c.set(x + 4, y + 1, under)
      if (at(x + 1, y + 3) && at(x + 2, y + 3)) { c.set(x + 1, y + 2, lit); c.set(x + 2, y + 3, lit) }
    }
  }
}

/** A round crown: lobes round a middle, three plies, the lightest up to the left. */
function round(seed: number, leaf: Leaf, h: number): Ply[] {
  const r = dice(seed)
  const t = tones(leaf)
  const R = h >= 27 ? 10 : h >= 22 ? 8.6 : 7.4
  const cy = h - R - 1
  const post = new Card()
  trunk(post, Math.round(cy), h >= 27 ? 4 : 3, r)
  post.cut(INK.cut, INK.cutShade)

  const lobes = (c: Card, x: number, y: number, rad: number, n: number, tone: number, bite: number) => {
    c.disc(x, y, rad - bite, tone)
    const a0 = r() * 6.28
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.4
      c.disc(x + Math.cos(a) * (rad - bite), y + Math.sin(a) * (rad - bite) * 0.92, bite + r() * 1.1, tone)
    }
  }
  const taped = seed % 10 === 9
  const back = new Card()
  lobes(back, 0, cy, R, 8, t.dark, 2.8)
  back.tint(t.dark, t.line, (x, y) => (x - 2) ** 2 + (y - cy - 2.5) ** 2 > (R + 0.4) ** 2 && y < cy)
  back.tint(t.dark, t.rim, (x, y) => back.get(x + 1, y) === 0 && y < cy + 1 && y > cy - R * 0.72 && x > 0)
  back.cut(INK.cut, INK.cutShade)
  const mid = new Card()
  lobes(mid, -1, cy + 1, R * 0.72, 7, t.mid, 2.3)
  mid.tint(t.mid, t.dark, (x, y) => mid.get(x, y - 1) === 0 || (mid.get(x + 1, y) === 0 && y < cy))
  mid.cut(t.mid, t.line)
  mid.tint(t.mid, t.light, (x, y) => mid.get(x, y + 1) === 0 && x < R * 0.2 && (x + 40) % 5 > 1)
  scallops(mid, t.mid, t.dark, t.light, seed >> 2)
  const front = new Card()
  lobes(front, -R * 0.2 - 1, cy + R * 0.22, R * 0.52, 5, t.light, 2.3)
  front.tint(t.light, t.high, (x, y) => (front.get(x, y + 1) === 0 || front.get(x - 1, y + 1) === 0) && x < -1 && (x + y * 2 + 40) % 5 > 1)
  front.tint(t.light, t.mid, (x, y) => front.get(x, y - 1) === 0)
  scallops(front, t.light, t.mid, t.high, seed >> 4)
  front.cut(t.mid, t.dark)
  const plies = [post.ply(-0.04), back.ply(0), mid.ply(0.09), front.ply(0.17)]
  if (taped) plies.push(drape(-R * 0.9, R * 0.95, cy + 1, R * 0.95).ply(0.21))
  return plies
}

/** Loose tape hung over a crown: down on both sides, light running along it. */
function drape(x0: number, x1: number, y: number, sag: number): Card {
  const c = new Card()
  const n = 44
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const x = x0 + (x1 - x0) * u
    const at = y + 3 - Math.sin(u * Math.PI) * sag
    c.rect(Math.round(x), Math.round(at), 1, 2, i % 11 < 3 ? INK.sparkC : i % 11 < 6 ? INK.tapeL : INK.tape)
  }
  for (let i = 0; i < 9; i++) c.rect(Math.round(x1 + Math.sin(i * 0.9) * 1.2), Math.round(y + 2 - i), 1, 1, i % 4 === 1 ? INK.tapeL : INK.tape)
  return c
}

/** A spruce: skirts of zigzag card down the trunk, each hung in front of the one above. */
function spruce(seed: number, leaf: Leaf, h: number): Ply[] {
  const r = dice(seed)
  const t = tones(leaf)
  const tiers = h >= 38 ? 5 : h >= 27 ? 4 : 3
  const foot = h >= 27 ? 5 : 3
  const post = new Card()
  trunk(post, foot + 6, 3, r)
  post.cut(INK.cut, INK.cutShade)
  const out: Ply[] = [post.ply(-0.05)]
  const half = h >= 38 ? 11 : h >= 27 ? 9.5 : 8
  const step = (h - foot - 7) / (tiers - 1 || 1)
  let above: Card | null = null
  for (let k = 0; k < tiers; k++) {
    const c = new Card()
    const base = Math.round(h - 7 - step * k)
    const wide = 3.2 + (half - 3.2) * (k / (tiers - 1))
    const tall = k === 0 ? 7 : Math.round(step + 5)
    const tone = k % 2 ? t.dark : t.mid
    for (let y = 0; y < tall; y++) {
      const w = Math.max(0, wide * (1 - y / tall) ** 0.85)
      for (let x = -Math.round(w); x <= Math.round(w); x++) c.set(x, base + y, tone)
    }
    // The hem: teeth, their points hanging a pixel or two.
    for (let x = -Math.round(wide); x <= Math.round(wide); x++) {
      const d = [2, 1, 0, 1][(x + 40) & 3]!
      for (let j = 1; j <= d; j++) c.set(x, base - j, tone)
    }
    // Boughs: short strokes falling away from the middle, lit on the left.
    for (let y = 1; y < tall - 2; y++) {
      for (let x = -Math.round(wide); x <= Math.round(wide); x++) {
        const q = (Math.abs(x) + y * 2 + k) % 6
        if (c.get(x, base + y) !== tone) continue
        if (q === 0 && x < 2) c.set(x, base + y, x < -wide * 0.25 ? t.light : k % 2 ? t.mid : t.light)
        else if (q === 3 && x > 0) c.set(x, base + y, k % 2 ? t.line : t.dark)
      }
    }
    c.tint(tone, t.line, (x, y) => c.get(x, y - 1) === 0 && x > -1)
    for (const from of [tone, t.light]) c.tint(from, t.light, (x, y) => x < 0 && c.get(x - 1, y) === 0)
    c.tint(t.light, t.high, (x, y) => y > base + tall * 0.55 && c.get(x - 1, y) === 0)
    c.tint(tone, t.rim, (x, y) => c.get(x + 1, y) === 0 && y >= base && y < base + 3 && k > 0)
    c.cut(INK.cut, INK.cutShade)
    if (above) c.over(above, t.light, t.line)
    above = c
    out.push(c.ply(0.03 + k * 0.06))
  }
  return out
}

/** A birch: white card with ticks, forked, and its leaves in three loose clouds. */
function birch(seed: number, h: number): Ply[] {
  const r = dice(seed)
  const t = tones(Leaf.Birch)
  const post = new Card()
  const lean = r() < 0.5 ? -1 : 1
  const mid = Math.round(h * 0.5)
  for (let y = 0; y < h - 12; y++) {
    const x = Math.round(lean * Math.sin((y / h) * 2.4) * 1.2)
    const w = y < mid ? 3 : 2
    post.rect(x - 1, y, w, 1, INK.barkW)
    post.set(x - 1 + w - 1, y, INK.barkS)
  }
  post.set(-2, 0, INK.barkW); post.set(2, 0, INK.barkS)
  for (let y = 3; y < h - 13; y += 3) {
    const x = Math.round(lean * Math.sin((y / h) * 2.4) * 1.2)
    const k = r()
    post.set(x - 1 + (k < 0.5 ? 0 : 1), y, INK.barkK)
    if (k > 0.3) post.set(x + (k < 0.5 ? 0 : 0), y, INK.barkK)
  }
  for (let i = 0; i < 5; i++) { post.set(-lean * (2 + i * 0.8), mid + 1 + i, INK.barkS) }
  post.cut(INK.cut, INK.cutShade)
  // The crown is loose: small hanging clusters round the stem, the sky between them.
  const cloud = (spots: ReadonlyArray<readonly [number, number, number]>, tone: number, up: number, under: number, z: number, outer: Card | null): Card => {
    const c = new Card()
    for (const [x, y, rad] of spots) {
      c.disc(x, y, rad, tone, 0.86)
      // Birch twigs hang.
      for (let i = -1; i <= 1; i++) if (r() < 0.75) c.rect(Math.round(x + i * rad * 0.6), Math.round(y - rad - r() * 1.6), 1, 3, tone)
    }
    c.tint(tone, under, (a, b) => c.get(a, b - 1) === 0 || c.get(a, b - 2) === 0)
    for (const [x, y, rad] of spots) c.tint(tone, up, (a, b) => Math.hypot(a - x + rad * 0.35, b - y - rad * 0.4) < rad * 0.62)
    c.cut(INK.cut, INK.cutShade)
    if (outer) c.over(outer, up, under)
    out.push(c.ply(z))
    return c
  }
  const out: Ply[] = []
  const top = h - 5
  const k = h >= 30 ? 1.2 : h >= 24 ? 1 : 0.86
  const back = cloud([[lean * 4.6 * k, top - 5 * k, 3.6 * k], [-lean * 4.4 * k, top - 8 * k, 3.6 * k], [lean * 1, top - 1, 3.6 * k]], t.mid, t.light, t.dark, -0.07, null)
  out.push(post.ply(0))
  cloud([[-lean * 3.4 * k, top - 3 * k, 3 * k], [lean * 3.2 * k, top - 10 * k, 3 * k], [lean * 0.4, top - 6.5 * k, 2.6 * k]], t.light, t.high, t.mid, 0.08, back)
  return out
}

/** A flame: one tall leaf-shaped card with a spine, a smaller leaf laid on it. */
function flame(seed: number, leaf: Leaf, h: number): Ply[] {
  const r = dice(seed)
  const t = tones(leaf)
  const post = new Card()
  trunk(post, 8, 3, r)
  post.cut(INK.cut, INK.cutShade)
  const leafCard = (half: number, y0: number, y1: number, dx: number, tone: number, side: number): Card => {
    const c = new Card()
    const n = y1 - y0
    for (let y = 0; y <= n; y++) {
      const u = y / n
      const w = half * Math.sin(Math.PI * Math.min(1, 0.05 + u * 0.95) ** 0.72) ** 0.95
      for (let x = -Math.round(w); x <= Math.round(w); x++) c.set(x + dx, y0 + y, tone)
    }
    c.tint(tone, side, x => x >= dx + 1)
    return c
  }
  const half = h >= 30 ? 6.6 : 5.6
  const back = leafCard(half, 4, h - 1, 0, t.dark, t.line)
  back.tint(t.line, t.rim, (x, y) => back.get(x + 1, y) === 0 && y > h * 0.2 && y < h * 0.6)
  back.cut(INK.cut, INK.cutShade)
  const front = leafCard(half * 0.62, 7, Math.round(h * 0.82), -1, t.light, t.mid)
  // A spine, and veins rising from it to both sides.
  const vein = (x: number, y: number) => (y - Math.abs(x + 1) + 80) % 5
  front.tint(t.light, t.mid, (x, y) => vein(x, y) === 0)
  front.tint(t.mid, t.dark, (x, y) => x >= 0 && vein(x, y) === 0)
  front.tint(t.light, t.high, (x, y) => x < -2 && vein(x, y) === 4 && y > h * 0.3)
  for (let y = 6; y < h * 0.82; y++) if (front.get(-1, y)) front.set(-1, y, t.dark)
  front.cut(t.mid, t.line)
  return [post.ply(-0.04), back.ply(0), front.ply(0.1)]
}

/** A bare tree: two hands of branches, a few leaves it has kept. */
function bare(seed: number, h: number): Ply[] {
  const r = dice(seed)
  const c = new Card()
  const tips: Array<[number, number]> = []
  const limb = (x: number, y: number, a: number, n: number, w: number) => {
    for (let i = 0; i < n; i++) {
      c.rect(Math.round(x), Math.round(y), w, 1, INK.trunkM)
      c.set(Math.round(x), Math.round(y), INK.trunkL)
      x += Math.cos(a)
      y += Math.sin(a)
      a += (1.5 - a) * 0.05
      if (w > 1 && i > n * 0.55) w--
      if (n > 6 && i === Math.floor(n * 0.45)) limb(x, y, a + (r() < 0.5 ? 0.8 : -0.8), Math.floor(n * 0.5), 1)
    }
    if (w === 1) tips.push([Math.round(x), Math.round(y)])
  }
  c.rect(-2, 0, 4, 3, INK.trunkM); c.rect(-3, 0, 6, 1, INK.trunkM)
  limb(-1, 3, 1.55, Math.round(h * 0.42), 3)
  const top = Math.round(h * 0.4)
  limb(-1, top, 2.35, Math.round(h * 0.42), 2)
  limb(1, top, 0.8, Math.round(h * 0.42), 2)
  limb(0, top, 1.6, Math.round(h * 0.5), 1)
  c.tint(INK.trunkM, INK.trunkD, (x, y) => c.get(x + 1, y) === 0)
  c.cut(INK.cut, INK.cutShade)
  const leaves = new Card()
  const t = tones(Leaf.Moon)
  // What is left hangs at the ends: a leaf or two to a twig, folded along the middle.
  tips.forEach(([x, y], i) => {
    if (r() < 0.2) return
    const side = i % 2 ? 1 : -1
    for (const [lx, ly] of [[x + side, y], [x - side * 2, y - 3]] as const) {
      leaves.rect(lx - 1, ly - 2, 2, 4, t.mid)
      leaves.rect(lx - 2, ly - 1, 4, 2, t.mid)
      leaves.rect(lx - 1, ly - 1, 1, 3, t.high)
      leaves.set(lx + 1, ly - 1, t.dark)
    }
  })
  return [c.ply(0), leaves.ply(0.08)]
}

/** A reel tree: the crown is a full tape reel, hub and all. There is one here and there and nobody has said why. */
function reel(seed: number, h: number): Ply[] {
  const r = dice(seed)
  const R = h >= 27 ? 10 : 8
  const cy = h - R - 1
  const post = new Card()
  trunk(post, cy, 3, r)
  post.cut(INK.cut, INK.cutShade)
  const back = new Card()
  back.disc(0, cy, R, INK.tape)
  for (let a = 0; a < 200; a++) {
    const q = (a / 200) * 6.283
    for (const k of [R - 2, R - 4]) if (q > 1.7 && q < 3.4) back.set(Math.cos(q) * k, cy + Math.sin(q) * k, INK.tapeL)
  }
  back.cut(INK.cut, INK.cutShade)
  const hub = new Card()
  hub.disc(0, cy, 4.4, INK.hub)
  hub.tint(INK.hub, INK.hubD, (x, y) => hub.get(x, y - 1) === 0 || hub.get(x + 1, y) === 0)
  // Six teeth round the hole the light comes through.
  hub.disc(0, cy, 2.3, INK.sparkA)
  for (const [x, y] of [[0, 2], [0, -2], [-2, 1], [2, 1], [-2, -1], [2, -1]] as const) hub.set(x, cy + y, INK.hub)
  // The loose end, hanging.
  const end = new Card()
  for (let y = 0; y < cy - 1; y++) end.rect(Math.round(R - 1 + Math.sin(y * 0.55) * 1.3), 2 + y, 2, 1, y % 5 < 2 ? INK.tapeL : INK.tape)
  return [post.ply(-0.04), back.ply(0), end.ply(0.05), hub.ply(0.09)]
}

function low(kind: LowKind, seed: number): Ply[] {
  const r = dice(seed)
  const t = tones(Leaf.Low)
  const c = new Card()
  if (kind === 'fern') {
    const front = new Card()
    const blade = (card: Card, a: number, len: number, body: number, rib: number) => {
      for (let i = 0; i < len; i++) {
        const x = Math.cos(a) * i
        const y = Math.sin(a) * i - i * i * 0.03
        const w = i < 2 || i > len - 3 ? 1 : 2
        for (let j = -w; j <= w; j++) card.set(x - Math.sin(a) * j * 0.8, y + Math.cos(a) * j * 0.8, body)
      }
      for (let i = 1; i < len - 1; i++) card.set(Math.cos(a) * i, Math.sin(a) * i - i * i * 0.03, rib)
    }
    for (let i = 0; i < 5; i++) blade(c, 0.3 + i * 0.63 + (r() - 0.5) * 0.2, 8 + r() * 2.5, i % 2 ? t.dark : t.mid, i % 2 ? t.mid : t.light)
    for (let i = 0; i < 3; i++) blade(front, 0.55 + i * 1.0 + (r() - 0.5) * 0.3, 5 + r() * 1.5, t.mid, t.light)
    c.cut(INK.cut, INK.cutShade)
    front.cut(t.dark, t.line)
    return [c.ply(0), front.ply(0.12)]
  }
  if (kind === 'bush') {
    c.disc(-3, 4, 4.6, t.dark); c.disc(3, 3.4, 4, t.dark); c.disc(0, 6, 4, t.dark)
    c.tint(t.dark, t.rim, (x, y) => c.get(x + 1, y) === 0 && y > 1 && y < 6)
    c.cut(INK.cut, INK.cutShade)
    const f = new Card()
    f.disc(-3, 4.4, 2.8, t.mid); f.disc(1, 5.6, 2.5, t.mid)
    f.tint(t.mid, t.high, (x, y) => f.get(x, y + 1) === 0 && x < 1)
    ticks(f, t.mid, t.light, 4, r, -5, 3, 3, 7)
    f.cut(t.light, t.line)
    return [c.ply(0), f.ply(0.1)]
  }
  if (kind === 'caps') {
    const cap = [INK.capM, INK.capC, INK.capA][seed % 10 % 3]!
    const one = (x: number, h: number, w: number) => {
      c.rect(x, 0, 1, h, INK.stem)
      if (w > 1) c.rect(x + 1, 0, 1, h, INK.hubD)
      for (let i = -w; i <= w + (w > 1 ? 1 : 0); i++) c.set(x + i, h, cap)
      for (let i = -w + 1; i <= w - (w > 1 ? 0 : 1); i++) c.set(x + i, h + 1, cap)
      if (w > 1) c.rect(x, h + 2, 2, 1, cap)
      c.set(x - 1, h + 1, INK.hub)
    }
    one(-5, 3, 1); one(-1, 6, 3); one(5, 4, 2)
    if (r() < 0.5) one(2, 2, 1)
    c.cut(INK.cut, INK.cutShade)
    return [c.ply(0)]
  }
  if (kind === 'stump') {
    // Its rings are wound like tape.
    c.rect(-5, 0, 11, 6, INK.trunkM)
    c.rect(-6, 0, 13, 2, INK.trunkM)
    c.tint(INK.trunkM, INK.trunkD, x => x > 2 || (x + 20) % 4 === 0)
    c.disc(0, 7, 5.6, INK.ringL, 0.62)
    c.disc(0, 7, 4.2, INK.ringD, 0.62)
    c.disc(0, 7, 3.1, INK.ringL, 0.62)
    c.disc(0, 7, 1.5, INK.trunkD, 0.62)
    if (seed % 2) { c.rect(4, 8, 1, 3, INK.stem); c.rect(3, 11, 3, 1, INK.capC); c.set(4, 12, INK.capC) }
    c.cut(INK.cut, INK.cutShade)
    return [c.ply(0)]
  }
  if (kind === 'loop') {
    // A coil of tape somebody lost.
    for (let a = 0; a < 90; a++) {
      const q = (a / 90) * 12.566
      c.set(Math.cos(q) * (3 + a * 0.045), 4 + Math.sin(q) * 2.8, a % 13 < 5 ? INK.tapeL : INK.tape)
    }
    for (let x = 6; x < 11; x++) c.set(x, 2 + (x % 3 === 0 ? 1 : 0), INK.tape)
    c.cut(INK.cutShade, INK.plyShade)
    return [c.ply(0)]
  }
  if (kind === 'sapling') return round(seed, Leaf.Low, 15)
  for (let i = 0; i < 6; i++) {
    const x = -6 + i * 2 + Math.floor(r() * 2)
    const h = 3 + Math.floor(r() * 4)
    c.rect(x, 0, 2, h, i % 2 ? t.mid : t.dark)
    c.set(x + (i < 3 ? 0 : 1), h, i % 2 ? t.light : t.mid)
    c.set(x + (i < 3 ? -1 : 2), h + 1, t.high)
  }
  c.cut(INK.cutShade, INK.plyShade)
  return [c.ply(0)]
}

/** The heights a tree comes in: low enough to stand north of nobody, taller with wood behind it. */
export const TREE_HEIGHTS: readonly number[] = [20, 28, 38]
const VARIANTS = 3
/** One tree in this many of the leafy ones has tape caught in its crown. */
const TAPED = 0.05

export interface TreeBook {
  arts: TreeArt[]
  /** The art for a kind, a height class (0..2) and a throw 0..1. */
  tree(kind: TreeKind, size: number, k: number): number
  low(kind: LowKind, k: number): number
}

const LOW: readonly LowKind[] = ['fern', 'bush', 'caps', 'stump', 'sapling', 'grass', 'loop']
let book: TreeBook | null = null

/** Every tree and plant there is, drawn once. */
export function treeBook(): TreeBook {
  if (book) return book
  const arts: TreeArt[] = []
  const at = new Map<string, number>()
  const add = (key: string, kind: TreeArt['kind'], plies: Ply[]) => {
    at.set(key, arts.length)
    arts.push({ kind, plies, h: Math.max(...plies.map(p => p.y + p.h)), w: Math.max(...plies.map(p => Math.max(-p.x, p.x + p.w))) * 2 })
  }
  const draw: Record<TreeKind, (seed: number, h: number) => Ply[]> = {
    round: (s, h) => round(s, Leaf.Round, Math.min(h, 32)),
    moon: (s, h) => round(s, Leaf.Moon, Math.min(h, 32)),
    ember: (s, h) => round(s, Leaf.Ember, Math.min(h, 28)),
    spruce: (s, h) => spruce(s, Leaf.Spruce, h),
    birch: (s, h) => birch(s, Math.min(h + 2, 38)),
    flame: (s, h) => flame(s, Leaf.Round, Math.min(h + 1, 36)),
    bare: (s, h) => bare(s, Math.min(h, 34)),
    reel: (s, h) => reel(s, Math.min(h, 28)),
  }
  for (const kind of Object.keys(draw) as TreeKind[]) {
    for (let size = 0; size < 3; size++) for (let v = 0; v < VARIANTS; v++) add(`${kind}:${size}:${v}`, kind, draw[kind]((101 + size * 17 + v * 7919 + kind.length * 53) * 10, TREE_HEIGHTS[size]! - (v === 1 ? 1 : 0)))
  }
  for (const kind of ['round', 'moon'] as const) for (let size = 0; size < 3; size++) add(`${kind}:${size}:tape`, kind, draw[kind]((11 + size * 3) * 10 + 9, TREE_HEIGHTS[size]!))
  for (const kind of LOW) for (let v = 0; v < VARIANTS; v++) add(`${kind}:${v}`, kind, low(kind, (7 + v * 401 + kind.length * 31) * 10 + v))
  book = {
    arts,
    tree: (kind, size, k) => (k < TAPED ? at.get(`${kind}:${size}:tape`) : undefined) ?? at.get(`${kind}:${size}:${Math.min(VARIANTS - 1, Math.floor(k * VARIANTS))}`)!,
    low: (kind, k) => at.get(`${kind}:${Math.min(VARIANTS - 1, Math.floor(k * VARIANTS))}`)!,
  }
  return book
}
