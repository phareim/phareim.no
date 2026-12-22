/**
 * The Paperwood's landmarks, every one made for where it stands: the three irons, the capstans and the rollers the tape
 * runs by, the screws in the corners, the teeth of the two hubs, the clip and the pin that hold the label, the tab that
 * is whole and the one that is not, the roller the print comes off, the scissors where the tape was cut, the salad.
 *
 * All of it stands on tiles nobody can walk on. Where that is wood,
 * no tree grows (`KEPT_CLEAR` in `../../forest.ts`).
 */
import * as THREE from 'three'
import type { ZoneBuildContext } from '../types'
import { Art, Cards, RAMP, tone } from './cards'
import { HUBS, type Ground } from './ground'
import { I } from './inks'
import { erase, play, record, type Ply } from './irons'

const at = (cards: Cards, plies: readonly Ply[], x: number, z: number) => {
  // (What sits higher up sits further back as well: the whole thing leans.)
  for (const p of plies) cards.stand(p.art, { x: x + (p.dx ?? 0), z: z + p.dz - (p.dy ?? 0) * 0.176, y: p.dy, thick: 1 })
}

/** The curved side of something round, from its left to its right, `art` wrapped once round the front half. */
function drum(cards: Cards, art: Art, x: number, z: number, r: number, y0: number, y1: number, r2 = r, n = 10): void {
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (1 - i / n)
    const b = Math.PI * (1 - (i + 1) / n)
    const P = (ang: number, y: number, rr: number) => [x + Math.cos(ang) * rr, y, z + Math.sin(ang) * rr] as const
    cards.quad(art, P(a, y1, r2), P(a, y0, r), P(b, y0, r), P(b, y1, r2), { crop: [(art.w * i) / n, 0, (art.w * (i + 1)) / n, art.h] })
  }
}

/** The six teeth of either hub, on the wood's own tiles. */
const TEETH: ReadonlyArray<readonly [x: number, z: number, hub: 0 | 1]> = [
  [26.5, 23.5, 0], [20.5, 27.5, 0], [32.5, 27.5, 0], [20.5, 32.5, 0], [32.5, 32.5, 0], [26.5, 36.6, 0],
  [68, 25.5, 1], [73, 25.5, 1], [67, 27.7, 1], [74.4, 27.7, 1], [67.6, 33.4, 1], [73.2, 33.4, 1],
]

/** A tooth from above, its point up: turned towards the middle of its hub. */
function tooth(turn: number, long: number): Art {
  const a = new Art(40, 40)
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  a.fill((x, y) => {
    const dx = x - 20
    const dy = y - 20
    const f = dx * c + dy * s
    const w = Math.abs(-dx * s + dy * c)
    return f > -9 && f < long && w < 8 - Math.max(0, f - long + 7) * 0.8
  }, (x, y) => {
    const dx = x - 20
    const dy = y - 20
    const f = dx * c + dy * s
    const w = -dx * s + dy * c
    return Math.abs(Math.abs(w) - 4.6) < 0.6 && f < long - 7 ? I.pl1 : tone(RAMP.plastic, 0.72 + f * 0.012 - w * 0.02, x | 0, y | 0)
  })
  return a.cut()
}

/** Loops of tape that came off and were never wound again: coils in a heap, the last of them still springing. */
function salad(seed: number): Art[] {
  return [0, 1, 2].map((p) => {
    const a = new Art(60, 34)
    const run = (cx: number, cy: number, rx: number, ry: number, rolls: number, drift: number, turn: number) => {
      const n = Math.round(rolls * 100)
      const on = (i: number) => {
        const t = (i / 100) * Math.PI * 2 + turn
        return {
          t, x: cx + drift * (i / n - 0.5) + Math.cos(t) * rx * (0.86 + 0.14 * Math.sin(t * 0.37 + seed)),
          y: cy + Math.sin(t) * ry * (0.86 + 0.14 * Math.cos(t * 0.23 + seed)),
        }
      }
      for (let i = 0; i < n; i++) {
        // The dark line round it runs a little ahead, so a loop that crosses another lies on it.
        const ahead = on(Math.min(n, i + 9))
        a.rect(ahead.x - 2, ahead.y - 3, 4, 6, I.tapeD)
        const { t, x, y } = on(i)
        // Near is under us and shows its back; far shows the shine.
        const near = Math.sin(t) > 0
        const gloss = Math.abs((((t * 1.5) % 6.28) + 6.28) % 6.28 - 1.6)
        a.rect(x - 1, y - 2, 2, 4, near ? I.tape3 : I.tape2)
        a.rect(x - 1, y - 2, 2, 1, gloss < 0.4 ? I.run0 : gloss < 0.9 ? I.tapeW : I.tapeE)
        if (gloss < 0.5) a.rect(x - 1, y, 2, 1, I.tapeW)
      }
    }
    if (p === 0) { run(20, 19, 15, 11, 2, 9, seed); run(41, 20, 13, 9, 2, -8, seed + 2) }
    else if (p === 1) { run(30, 22, 21, 8, 2, 7, seed + 1); run(14, 24, 9, 6, 2, 5, seed) }
    else { run(38, 26, 14, 5, 2, 9, seed + 3); run(18, 27, 12, 4, 1, 6, seed) }
    return a
  })
}

function screw(cards: Cards, x: number, z: number, turn: number): void {
  const head = new Art(50, 50)
  head.disc(25, 25, 24, I.st2).fill((px, py) => Math.hypot(px - 25, py - 25) < 21, (px, py) => tone(RAMP.steel, 0.62 - (px - 25) * 0.012 - (py - 25) * 0.014, px | 0, py | 0))
  head.ring(25, 25, 21, 1.2, I.st0)
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  head.over((px, py) => {
    const u = Math.abs((px - 25) * c + (py - 25) * s)
    const v = Math.abs(-(px - 25) * s + (py - 25) * c)
    return (u < 14 && v < 3.2) || (v < 14 && u < 3.2)
  }, I.st0)
  head.over((px, py) => {
    const u = Math.abs((px - 26.5) * c + (py - 26.5) * s)
    const v = Math.abs(-(px - 26.5) * s + (py - 26.5) * c)
    return ((u < 13 && v < 1.6) || (v < 13 && u < 1.6))
  }, I.st1)
  head.cut(I.st4)
  const side = new Art(80, 12)
  side.rect(0, 0, 80, 12, I.st1).over((px, py) => py < 2, I.st4).over((px, py) => py > 3 && Math.floor(px) % 6 < 2, I.st0).over((px, py) => py > 9, I.dark)
  drum(cards, side, x, z, 1.5, 0.05, 0.72, 1.5)
  cards.lay(head, { x, z, y: 0.72 })
}

export interface WoodStage { spin(meshes: Map<string, THREE.Mesh>, t: number): void }

export function buildLandmarks(ctx: ZoneBuildContext, cards: Cards, ground: Ground): WoodStage {
  // ---- THE HEADS. ERASE, RECORD over her hole, PLAY.
  at(cards, erase(), 33, 48.96)
  at(cards, record(), 48, 46.96)
  at(cards, play(), 62.5, 48.96)
  ctx.addLight({ x: 33, y: 50.8, r: 3.6, color: '#ff3b5c', a: 0.5, z: 1.4, pulseAmp: 0.14, pulseHz: 0.4 })
  ctx.addLight({ x: 48, y: 49, r: 4.8, color: '#ffae5c', a: 0.5, z: 1.4, pulseAmp: 0.2, pulseHz: 0.7, phase: 1 })
  ctx.addLight({ x: 62.5, y: 50.8, r: 3.6, color: '#a4ff8c', a: 0.4, z: 1.4, pulseAmp: 0.08, pulseHz: 2 })

  // The two capstans: a bright pin on a collar.
  const pin = new Art(20, 40)
  pin.rect(0, 0, 20, 40, I.st1).over(() => true, (x, y) => (y < 1.5 ? I.st4 : tone(RAMP.steel, 1.02 - Math.abs(x - 7) * 0.09, x | 0, y | 0)))
  const collar = new Art(36, 6)
  collar.rect(0, 0, 36, 6, I.st1).over((x, y) => y < 1, I.st4).over((x, y) => y > 4, I.st0)
  for (let i = 0; i < 36; i++) collar.set(i, 2, I.run0 + (i % 12))
  const top = new Art(12, 12)
  top.disc(6, 6, 6, I.st4).disc(6.5, 6.5, 4, I.st3)
  const flange = new Art(20, 20)
  flange.disc(10, 10, 10, I.st4).disc(10, 10, 9, I.st2).disc(10, 10, 6, I.st0)
  for (const x of [27.5, 67.5]) {
    drum(cards, collar, x, 49.5, 0.6, 0.05, 0.42)
    cards.lay(flange, { x, z: 49.5, y: 0.42 })
    drum(cards, pin, x, 49.5, 0.34, 0.42, 2.7)
    cards.lay(top, { x, z: 49.5, y: 2.7 })
  }

  // ---- The rollers at either turn of the road: a wheel of rubber on a hub, turning.
  const wheel = new Art(48, 48)
  wheel.disc(24, 24, 23, I.dark).fill((x, y) => Math.hypot(x - 24, y - 24) < 22, (x, y) => tone([I.tape0, I.tape1, I.tape2], 0.6 - (x + y - 48) * 0.012, x | 0, y | 0))
  wheel.disc(24, 24, 14, I.pl1).fill((x, y) => { const d = Math.hypot(x - 24, y - 24); return d < 13 }, (x, y) => tone(RAMP.plastic, 0.8 - (x + y - 48) * 0.012, x | 0, y | 0))
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; wheel.disc(24 + Math.cos(a) * 8.4, 24 + Math.sin(a) * 8.4, 3, I.pl0) }
  wheel.disc(24, 24, 3.4, I.st0).disc(24, 24, 2.2, I.st4).line(24, 2, 24, 8, I.tapeW)
  wheel.cut(I.tapeW)
  const tread = new Art(84, 14)
  tread.rect(0, 0, 84, 14, I.tape1).over((x, y) => Math.floor(x) % 5 === 0, I.tape0).over((x, y) => y < 2, I.tapeE).over((x, y) => y > 11, I.tapeD)
  const spins: Array<{ key: string; x: number; z: number; way: number }> = []
  for (const [x, z, way] of [[9.5, 46.5, 1], [86.5, 46.5, -1]] as const) {
    drum(cards, tread, x, z, 1.44, 0.05, 0.95)
    const key = `spin${x}`
    cards.lay(wheel, { x: 0, z: 0, y: 0, chunk: key, bare: cards.bareOf(x, z) })
    spins.push({ key, x, z, way })
  }

  // ---- Four screws, one a corner; somebody has been at them, and none stands as another does.
  screw(cards, 5.5, 5.5, 0.35)
  screw(cards, 90.5, 5.5, 1.1)
  screw(cards, 18.5, 58.5, 0.8)
  screw(cards, 76.5, 58.5, 0.1)

  // ---- The hubs' teeth: card on card on card.
  for (const [x, z, h] of TEETH) {
    const b = HUBS[h]
    cards.lay(tooth(Math.atan2(b.y - z, b.x - x), h ? 13 : 17), { x, z, y: h ? 0.9 : 1.2, thick: h ? 0.85 : 1.15, steps: 6 })
  }

  // ---- THE LABEL is held to the wood: a bulldog clip, and a pin.
  const jaw = new Art(84, 34)
  jaw.poly([[4, 34], [10, 8], [18, 3], [66, 3], [74, 8], [80, 34]], (x, y) => tone(RAMP.steel, 0.3 + (y < 9 ? 0.5 : 0) - Math.abs(x - 34) / 160 - (y - 9) / 90, x | 0, y | 0))
  jaw.over((x, y) => y > 28, I.st3).over((x, y) => y > 30, I.st0).over((x, y) => Math.floor(x) % 12 === 0 && y > 11 && y < 27, I.st0).cut(I.st4)
  const wire = new Art(52, 40)
  wire.fill((x, y) => { const o = Math.abs(x - 26) < 20 - Math.max(0, 12 - y) * 0.7 && y > 2; const n = Math.abs(x - 26) < 17.4 - Math.max(0, 12 - y) * 0.7 && y > 5; return o && !n }, (x, y) => (x < 26 ? I.st4 : I.st2)).cut(I.st1)
  cards.stand(wire, { x: 35.5, z: 5.2, y: 1.7 })
  cards.stand(jaw, { x: 35.5, z: 5.9, thick: 2 })
  const cap = new Art(44, 44)
  cap.disc(22, 22, 21, I.rd1).fill((x, y) => Math.hypot(x - 22, y - 22) < 20, (x, y) => tone(RAMP.red, 0.75 - (x + y - 44) * 0.016, x | 0, y | 0)).disc(22, 22, 12, I.rd1).fill((x, y) => Math.hypot(x - 22, y - 22) < 11, (x, y) => tone(RAMP.red, 0.95 - (x + y - 44) * 0.03, x | 0, y | 0)).cut()
  const neck = new Art(40, 22)
  neck.rect(0, 0, 40, 22, I.rd1).over((x, y) => x > 4, (x, y) => tone(RAMP.red, 0.8 - Math.abs(x - 14) / 26, x | 0, y | 0)).over((x, y) => y > 19, I.rd0)
  drum(cards, neck, 61, 5, 0.62, 0.5, 1.75, 0.5)
  cards.lay(cap, { x: 61, z: 5, y: 1.8, thick: 0.2 })
  cards.lay(cap, { x: 61, z: 5, y: 0.75, thick: 0.15 })

  // ---- THE LEADER: where the print begins stands what printed it, its four colours still wet. (Then it had not been put down here yet, and the crew stood where it lies.)
  const roll = new Art(72, 24)
  roll.rect(2, 2, 68, 20, I.vi1).over(() => true, (x, y) => {
    const ramp = [RAMP.violet, RAMP.red, RAMP.orange, RAMP.green][Math.min(3, Math.floor((x - 2) / 17))]!
    return tone(ramp, 0.98 - Math.abs(y - 7) * 0.075, x | 0, y | 0)
  }).cut()
  const fork = new Art(80, 62)
  fork.line(3, 60, 3, 36, I.st3, 4).line(3, 36, 40, 28, I.st3, 4).line(77, 60, 77, 36, I.st2, 4).line(77, 36, 40, 28, I.st2, 4)
  fork.disc(40, 5, 6, I.kr2).rect(35, 4, 10, 26, I.kr2).over((x, y) => x > 33 && x < 47 && y < 26, (x, y) => tone(RAMP.kraft, 0.95 - Math.abs(x - 38) * 0.12, x | 0, y | 0)).rect(34, 24, 12, 4, I.st4).cut()
  cards.stand(fork, { x: 79, z: 57.4, bare: 0, side: 'A' })
  cards.stand(roll, { x: 79, z: 57.8, thick: 3, bare: 0, side: 'A' })

  // ---- THE RUN-OUT: here somebody cut it.
  const blade = (m: number) => {
    const a = new Art(56, 74)
    const X = (x: number) => (m > 0 ? x : 56 - x)
    a.poly([[X(27), 74], [X(20), 40], [X(24), 34], [X(33), 36], [X(35), 44]], (x, y) => tone(RAMP.steel, m > 0 ? 0.9 - (x % 9) / 20 : 0.55 - y / 200, x | 0, y | 0))
    a.poly([[X(24), 36], [X(33), 38], [X(46), 22], [X(40), 17]], I.rd2)
    a.ring(X(43), 13, 13, 5, m > 0 ? I.rd2 : I.rd1, 12)
    a.over((x, y) => y < 26 && Math.hypot(x - X(43), y - 13) > 11.4 && y < 12, I.rd3)
    return a.cut()
  }
  cards.stand(blade(-1), { x: 16.4, z: 56.3, bare: 0 })
  cards.stand(blade(1), { x: 16.6, z: 56.7, bare: 0 })
  const bolt = new Art(8, 8)
  bolt.disc(4, 4, 4, I.st4).disc(4.4, 4.4, 2, I.st1)
  cards.stand(bolt, { x: 16.5, z: 56.5, y: 2.55, thick: 0, bare: 0 })

  // ---- Tape salad, at the south of the reel.
  const heap = [[67, 42.95, 1.1], [72.2, 42.95, 2.9]] as const
  for (const [x, z, seed] of heap) salad(seed).forEach((a, i) => cards.stand(a, { x: x + (i - 1) * 0.22, z: z - (2 - i) * 0.26, thick: 0, sway: 0.03 * i }))

  // ---- The left tab, or what is left of it, thrown among the trees.
  const stub = new Art(44, 26)
  stub.poly([[3, 26], [2, 9], [8, 5], [13, 9], [18, 2], [25, 7], [31, 1], [36, 8], [42, 6], [41, 26]], (x, y) => tone(RAMP.plastic, 0.7 - x / 90 - y / 90, x | 0, y | 0)).cut(I.pl4)
  cards.stand(stub, { x: 20.2, z: 2.9, thick: 3, y: 0.55 })

  grass(ctx, cards, ground)

  return {
    spin(meshes, t) {
      for (const s of spins) {
        const m = meshes.get(s.key)
        if (!m) continue
        m.position.set(s.x, 0.95, s.z)
        m.rotation.y = -s.way * t * 1.1
      }
    },
  }
}

/** Tall grass: a cut fringe a tile, four cuts of it, that the hero wades in. */
function grass(ctx: ZoneBuildContext, cards: Cards, ground: Ground): void {
  const cuts = [0, 1, 2, 3].map((n) => {
    const a = new Art(18, 13)
    for (let i = 0; i < 9; i++) {
      const x = 1 + i * 2 + ((i * 7 + n * 3) % 2)
      const h = 5 + ((i * 5 + n * 11) % 7)
      const lean = ((i * 3 + n) % 3) - 1
      for (let y = 0; y < h; y++) {
        const px = x + (y > h * 0.6 ? lean : 0)
        const c = y === h - 1 ? (n === 2 && i % 3 === 0 ? I.or3 : I.gn3) : y > h - 4 ? I.gn2 : I.gn1
        a.set(px, 12 - y, c)
        if (y < h - 2) a.set(px + 1, 12 - y, y > h - 5 ? I.gn1 : I.gn0)
      }
    }
    return a
  })
  ctx.state.map.tiles.forEach((t, i) => {
    if (t !== ';') return
    const x = i % ctx.cols
    const y = (i - x) / ctx.cols
    const k = (x * 7 + y * 13) % 4
    // (Nothing grows in steel, plastic or tape, and little on the ruled sheet.)
    const on = ground.on(x + 0.5, y + 0.5)
    if (on === 'steel' || on === 'tape' || on === 'hub' || (on === 'label' && k > 0)) return
    cards.stand(cuts[k]!, { x: x + 0.5, z: y + 0.62 + (k % 2) * 0.2, thick: 0, sway: 0.05, flip: (x + y) % 2 === 0 })
  })
}
