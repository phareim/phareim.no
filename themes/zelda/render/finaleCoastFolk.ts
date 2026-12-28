/**
 * The people of the coast in the first ending (`finaleCoast.ts`): the six round the beach's fire, the VENDOR under his
 * lamps, the Keeper on his step and the cat. Cut like the hero and Luna in `finaleSunFolk.ts`, feet at (0, 0).
 */
import { dither, type Fill } from './foes/cutout'
import { cut, light, type Cut, type Hour, type Pen } from './finaleSunFolk'

type Light = ReturnType<typeof light>
const SKIN = '#f6bc94'
const strands = (l: Light, c: string): Fill => (x, y) => l.tone(c, (x * 3 - y * 2 + 900) % 8 < 2 ? -0.18 : dither(x + 400, y + 400, 0.3) ? 0.14 : 0)

/** A face from the front, its middle at (x, y): eyes, the shade under the nose, and what the mouth is at. */
function face(p: Pen, l: Light, x: number, y: number, mouth: 'smile' | 'oh' | 'none' = 'smile', eyes = true) {
  p.disc(x, y, 4.8, 5.4, (_i, j) => l.tone(SKIN, j > (y + 1.6) * p.k ? 0.08 : -0.08), l.soft(SKIN))
  if (eyes) { p.dot(x - 2.6, y - 1, '#1a0c24', 1, 2); p.dot(x + 1.6, y - 1, '#1a0c24', 1, 2) }
  else { p.dot(x - 3, y, l.tone('#a85c5c'), 2, 1); p.dot(x + 1.2, y, l.tone('#a85c5c'), 2, 1) }
  if (mouth === 'smile') { p.dot(x - 1.6, y + 2.6, l.tone('#8a2c40'), 3.4, 1); p.dot(x - 0.8, y + 3.4, l.tone('#8a2c40'), 1.8, 1) }
  if (mouth === 'oh') p.dot(x - 0.7, y + 2.2, l.tone('#7a2438'), 1.8, 2)
}

export type Clapper = 'hippie' | 'lime' | 'smoker' | 'guitar'
const WEAR: Record<Clapper, { hair: string; top: string; spots: string; legs: string }> = {
  hippie: { hair: '#7a4a30', top: '#ff4a9a', spots: '#ffd23f', legs: '#3a6ae0' },
  lime: { hair: '#4a2c28', top: '#38d8b0', spots: '#ff8ad0', legs: '#6a4ad0' },
  smoker: { hair: '#3a2018', top: '#e0904a', spots: '#8a5a3c', legs: '#2c4ab0' },
  guitar: { hair: '#ffd84a', top: '#38c8a0', spots: '#38c8a0', legs: '#3a5ad0' },
}
const SIT = [40, 46, 20, 40] as const
/** On the sand with their legs crossed, clapping: hands apart, hands together. 'still': not yet, or no longer. */
export function claps(who: Clapper, hour: Hour, pose: 'still' | 'open' | 'shut', k: number): Cut {
  return cut(`sun.${who}.${hour}.${pose}`, k, SIT, p => {
    const l = light(hour)
    const w = WEAR[who]
    const legs = l.cloth(w.legs, -7, 0)
    if (who !== 'smoker') p.poly([-6, -27, -7.6, -12, 7.6, -12, 6, -27], strands(l, w.hair), l.edge)
    p.poly([-5.8, -15.6, -2, -17.4, 2, -17.4, 5.8, -15.6, 5.4, -3, -5.4, -3], (x, y) => l.tone(w.spots !== w.top && (Math.floor(x / 2) * 3 + Math.floor(y / 2) * 5 + 900) % 7 < 2 ? w.spots : w.top, y > -8 * p.k && dither(x + 400, y + 400, 0.4) ? 0.16 : 0), l.edge)
    p.limb(5, -4.4, 11.4, -3.6, 2.6, 2.2, legs, l.edge)
    p.limb(-5, -4.4, -11.4, -3.6, 2.6, 2.2, legs, l.edge)
    p.limb(11, -2.6, 0, -1.4, 2, 1.7, legs, l.edge)
    p.limb(-11, -2.6, 1, -1, 2, 1.7, legs, l.edge)
    p.disc(-2.6, -0.8, 2.2, 1.3, l.tone(SKIN), l.edge)
    if (who === 'guitar') {
      // (Across the knees. Nobody plays while they clap.)
      p.limb(4, -7.4, 17, -10.4, 1, 0.9, l.tone('#8a5a3c'), { lit: l.tone('#ffd2a0') })
      p.poly([16, -12.4, 19.4, -12.4, 19, -9.4, 16.6, -9.2], l.tone('#6a3a28'), l.soft('#6a3a28'))
      p.disc(-6, -5.6, 5, 4.2, l.cloth('#ff9a3d', -8, -1), l.edge)
      p.disc(1.4, -6.4, 3.8, 3.4, l.cloth('#ff9a3d', -8, -1), l.edge)
      p.disc(-1.6, -6, 1.5, 1.4, l.tone('#3a1c20'), { ink: null })
      p.line(-8, -5, 15, -10, l.tone('#fff4de', 0.1))
    }
    p.dot(-1.4, -18.6, l.tone(SKIN, 0.16), 3, 2)
    face(p, l, 0, -23.4)
    // What is on their heads.
    const hair = strands(l, w.hair)
    if (who === 'smoker') {
      p.poly([-5.6, -26.2, -5, -30, 0, -32, 5, -30, 5.6, -26.2], (_x, y) => l.tone(y < -29.6 * p.k ? '#3ab04a' : y < -27 * p.k ? '#ffd23f' : '#ff3a4a'), l.edge)
      for (const s of [-1, 1]) p.limb(s * 5.2, -24, s * 6, -17, 1.1, 0.8, hair, { lit: l.tone(w.hair, -0.1) })
      p.dot(-2, -19.4, l.tone('#6a3a28'), 4.4, 1.6)
    } else {
      p.poly([-5.8, -21, -6, -26.4, -3.4, -29.6, 0, -30.4, 3.4, -29.6, 6, -26.4, 5.8, -21, 4, -25.4, 0, -27, -4, -25.4], hair, l.edge)
      if (who === 'guitar') p.disc(-5, -26, 1.4, 1.4, l.tone('#ff4a9a', -0.1), { lit: l.rim })
      else p.poly([-6, -27, 0, -28.4, 6, -27, 5.8, -25.2, 0, -26.4, -5.8, -25.2], l.tone(who === 'hippie' ? '#a8ff3a' : '#ff8a3d', -0.1), { ink: null })
    }
    const at = pose === 'open' ? [10.4, -11.4, 7, -17.8] : pose === 'shut' ? [9, -10, 1.4, -14.6] : [8.6, -9.4, 8, -5]
    for (const s of [-1, 1]) {
      p.limb(s * 5.4, -14.4, s * at[0]!, at[1]!, 2, 1.7, l.cloth(who === 'smoker' ? SKIN : w.top, -14, -6), l.edge)
      p.limb(s * at[0]!, at[1]!, s * at[2]!, at[3]!, 1.6, 1.4, l.tone(SKIN), l.edge)
      p.disc(s * at[2]!, at[3]! - 0.4, 1.7, 1.9, l.tone(SKIN, -0.1), l.edge)
    }
  })
}
const TALL = [38, 64, 19, 58] as const
/** The DANCER, on her feet, over her head. */
export function dances(hour: Hour, pose: 'still' | 'open' | 'shut', sway: number, k: number): Cut {
  return cut(`sun.dancer.${hour}.${pose}.${sway}`, k, TALL, p => {
    const l = light(hour)
    for (const s of [-1, 1]) { p.limb(s * 2.4, -8, s * 2.6, -1.6, 1.5, 1.3, l.tone(SKIN), l.edge); p.disc(s * 3, -0.8, 2, 1.2, l.tone(SKIN, 0.1), l.edge) }
    const d = sway
    p.poly([-6.4, -40, -7.6, -24, -3, -27, 3, -27, 7.6, -24, 6.4, -40], strands(l, '#4a2058'), l.edge)
    p.poly([-4.8, -30, 4.8, -30, 5, -21, 11 + d, -7.6, 6 + d, -5.6, 1 + d, -7, -4 + d, -5.4, -11 + d, -7.4, -5, -21], (x, y) => l.tone((Math.floor(x / 3) * 5 + Math.floor(y / 3) * 7 + 900) % 11 < 1 ? '#ff8ad0' : '#a85aff', y > -13 * p.k && dither(x + 400, y + 400, 0.4) ? 0.16 : 0), l.edge)
    const at = pose === 'open' ? [9.6, -37, 7, -47] : pose === 'shut' ? [8, -38, 1.4, -48.6] : [7.6, -22, 8.6, -16]
    for (const s of [-1, 1]) {
      p.limb(s * 4.6, -28.6, s * at[0]!, at[1]!, 1.7, 1.5, l.tone(SKIN), l.edge)
      p.limb(s * at[0]!, at[1]!, s * at[2]!, at[3]!, 1.5, 1.3, l.tone(SKIN), l.edge)
      p.disc(s * at[2]!, at[3]! - 0.6, 1.6, 1.9, l.tone(SKIN, -0.1), l.edge)
    }
    p.dot(-1.4, -32, l.tone(SKIN, 0.16), 3, 2.4)
    face(p, l, 0, -37)
    p.poly([-5.8, -34.6, -6, -40, -3.4, -43.2, 0, -44, 3.4, -43.2, 6, -40, 5.8, -34.6, 4.2, -38.8, 0, -40.6, -4.2, -38.8], strands(l, '#4a2058'), l.edge)
    p.dot(-3, -43.4, l.tone('#ff4a9a', -0.1), 2, 2)
    p.dot(1.4, -43.6, l.tone('#ff4a9a', -0.1), 2, 2)
  })
}
const LIES = [60, 34, 30, 29] as const
/** The one who sleeps, on a striped towel, hat over the face, with somebody's sandcastle on the stomach. `up`: breathing in. */
export function sleeps(hour: Hour, up: boolean, k: number): Cut {
  return cut(`sun.sleeper.${hour}.${up}`, k, LIES, p => {
    const l = light(hour)
    const b = up ? 1 : 0
    p.poly([-26, 0, -22, -3, 25, -3, 27, 0], (x) => l.tone(Math.floor((x + 400) / Math.round(4 * p.k)) % 2 ? '#3ad8ff' : '#f4f0ff', 0.12), l.edge)
    p.limb(6, -3.8, 22, -3.2, 2.3, 1.8, l.tone(SKIN), l.edge)
    p.limb(5, -4.4, 13, -4, 3, 2.7, l.cloth('#ff8a3d', -7, -2), l.edge)
    p.disc(23, -5, 1.7, 2.6, l.tone(SKIN, -0.1), l.edge)
    p.poly([-11, -3, -10, -8 - b, -2, -10 - b, 6, -8 - b * 0.6, 8, -3], l.cloth(SKIN, -10, -2), l.edge)
    p.limb(-9, -5.6, 1, -3.6, 1.7, 1.5, l.tone(SKIN, -0.08), l.edge)
    p.disc(-16, -5.6, 5, 4.6, l.tone(SKIN), l.edge)
    p.poly([-24, -4.6, -21, -9, -17, -12, -12.4, -10, -9.6, -5.4, -12, -6.8, -17, -8, -21.4, -5.4], l.cloth('#ffd23f', -11, -4), l.edge)
    // The castle: two towers, a gate, and a flag. It has lasted longer than most of them.
    const y = -9.6 - b
    p.poly([-6, y + 2, -5.4, y - 6, 5.6, y - 6, 6.4, y + 2], l.cloth('#e0b878', -16, -7), l.edge)
    for (const x of [-5.4, 3.4]) { p.poly([x - 1.6, y, x - 1.2, y - 10, x + 3.6, y - 10, x + 4, y], l.cloth('#e0b878', -20, -8), l.edge); for (const q of [-1, 1.4]) p.dot(x + q, y - 11.6, l.tone('#e0b878', -0.1), 1.4, 1.6) }
    p.dot(-1, y - 3, l.tone('#5a3a3a'), 2.6, 4)
    p.line(6, y - 11, 6, y - 17, l.tone('#f4f0ff'))
    p.poly([6.6, y - 17.4, 11, y - 15.6, 6.6, y - 13.8], l.tone('#ff2fa0', -0.1), { lit: l.rim })
  })
}

const VENDOR = [40, 60, 20, 55] as const
/** The VENDOR: at his counter, looking along the row as it comes, and with his head back and a hand on his hat. */
export function vendor(hour: Hour, look: 'down' | 'left' | 'up', k: number): Cut {
  return cut(`sun.vendor.${hour}.${look}`, k, VENDOR, p => {
    const l = light(hour)
    for (const s of [-1, 1]) {
      p.limb(s * 3, -13, s * 3.4, -4, 2.8, 2.4, l.cloth('#2c3a9a', -13, -3), l.edge)
      p.poly([s * 1.2, -3.4, s * 6, -3.4, s * 7, 0, s * 1, 0], l.tone('#4a2c30'), l.edge)
    }
    p.poly([-8.4, -28, -3, -31, 3, -31, 8.4, -28, 8, -11, -8, -11], l.cloth('#3a6ae0', -29, -10), l.edge)
    p.poly([-5, -28.4, 5, -28.4, 6, -7.4, -6, -7.4], l.cloth('#fff4f8', -20, -4), l.edge)
    p.poly([-2.4, -18, 0, -16.4, 2.4, -18, 1.8, -14.8, 0, -13.4, -1.8, -14.8], l.tone('#ff4a9a'), { ink: null })
    const arm = (s: number, ex: number, ey: number, hx: number, hy: number) => {
      p.limb(s * 7.2, -27, ex, ey, 2.6, 2.2, l.cloth('#3a6ae0', -28, -14), l.edge)
      p.limb(ex, ey, hx, hy, 2.1, 1.8, l.cloth('#3a6ae0', -28, -14), l.edge)
      p.disc(hx, hy, 2.1, 2.1, l.tone(SKIN, -0.08), l.edge)
    }
    arm(-1, -10.6, -20.6, look === 'down' ? -4 : -10.4, look === 'down' ? -16 : -13.6)
    if (look !== 'up') arm(1, 10.6, -20.6, look === 'down' ? 4.6 : 10.4, look === 'down' ? -15.4 : -13.6)
    const hat = (x: number, y: number, tip: number) => {
      p.poly([x - 5, y, x - 4.4, y - 5.4, x + 4.4, y - 5.4, x + 5, y], l.cloth('#ffd23f', y - 5, y + 2), l.edge)
      p.poly([x - 9.6, y + 1.4 + tip, x - 5, y - 1.2, x + 5, y - 1.2, x + 9.6, y + 1.4 - tip, x + 5, y + 2.4, x - 5, y + 2.4], l.cloth('#ffd23f', y - 1, y + 3), l.edge)
      p.dot(x - 4.6, y - 2.4, l.tone('#8a3c5a'), 9.4, 1.4)
    }
    p.dot(-1.6, -32.4, l.tone(SKIN, 0.18), 3.4, 2.4)
    if (look === 'up') {
      // Chin first; the hat behind it, held on.
      hat(1.6, -43.6, 2.6)
      p.disc(0, -38, 5.2, 5, l.tone(SKIN, -0.08), l.soft(SKIN))
      p.dot(-3, -40.6, '#1a0c24', 1.2, 1.6)
      p.dot(1.4, -40.8, '#1a0c24', 1.2, 1.6)
      p.dot(-0.9, -38.8, l.tone('#b86a5c'), 1.8, 1)
      p.disc(-0.2, -35.8, 1.5, 1.5, l.tone('#7a2438'), { ink: null })
      arm(1, 12.8, -33, 8.8, -42)
    } else {
      const x = look === 'left' ? -1.4 : 0
      face(p, l, x, -36.6, look === 'left' ? 'oh' : 'none', look !== 'down')
      hat(x * 0.6, -41, 0)
    }
  })
}

const KEEPER = [56, 62, 28, 56] as const
/** The Keeper on his step, a book on his knees. He writes (two frames), and then he looks up. */
export function keeper(look: 'write' | 'up', hand: 0 | 1, k: number): Cut {
  return cut(`sun.keeper.${look}.${hand}`, k, KEEPER, p => {
    const l = light('door')
    const robe = l.cloth('#7a3ae0', -34, -4)
    // Sitting: the robe over his knees and down to his boots.
    for (const s of [-1, 1]) p.poly([s * 2, -2.6, s * 7.6, -2.6, s * 8.6, 0, s * 1.6, 0], l.tone('#4a2c40'), l.edge)
    p.poly([-12.6, -15, -8, -18, 8, -18, 12.6, -15, 11.4, -2, 5, -1, 0, -3, -5, -1, -11.4, -2], robe, l.edge)
    p.poly([-1.4, -10, 1.4, -10, 3, -2.4, 0, -3.4, -3, -2.4], l.tone('#7a3ae0', 0.3), { ink: null })
    p.poly([-9, -36, -3.4, -40, 3.4, -40, 9, -36, 10.4, -14, -10.4, -14], robe, l.edge)
    // The hood, and under it a face with more eyebrow than anybody needs.
    const [hx, hy] = look === 'up' ? [-1, -43] : [0, -40.6]
    p.poly([hx - 8, hy + 7, hx - 8.4, hy - 2, hx - 5, hy - 8, hx + (look === 'up' ? 4 : 1), hy - 12, hx + 5.4, hy - 7.6, hx + 8.4, hy - 1.6, hx + 8, hy + 7], l.cloth('#8a4af0', hy - 8, hy + 10), l.edge)
    p.disc(hx, hy + 1, 5.4, 5.6, l.tone(SKIN, -0.08), l.soft(SKIN))
    p.poly([hx - 5.6, hy + 2.6, hx - 2, hy + 3.6, hx, hy + 2.6, hx + 2, hy + 3.6, hx + 5.6, hy + 2.6, hx + 6.4, hy + 11, hx + 2.6, hy + 19, hx, hy + 22, hx - 2.8, hy + 18.6, hx - 6.4, hy + 11], (x, y) => l.tone('#e0d8ff', (x * 2 + y + 900) % 7 < 2 ? 0.2 : 0), l.edge)
    p.dot(hx - 4.4, hy - (look === 'up' ? 3 : 1.4), l.tone('#f4f0ff'), 3.4, 1.4)
    p.dot(hx + 1.2, hy - (look === 'up' ? 3 : 1.4), l.tone('#f4f0ff'), 3.4, 1.4)
    if (look === 'up') { p.dot(hx - 3, hy - 1, '#1a0c24', 1.2, 2); p.dot(hx + 1.8, hy - 1, '#1a0c24', 1.2, 2) } else { p.dot(hx - 3.4, hy + 0.6, l.tone('#a85c5c'), 2.2, 1); p.dot(hx + 1.4, hy + 0.6, l.tone('#a85c5c'), 2.2, 1) }
    // The book: two pages, his lines on them.
    p.poly([-13, -18.4, -1, -15.4, 11, -18.4, 11.8, -13, -1, -9.6, -13.8, -13], l.tone('#6a2c50'), l.edge)
    p.poly([-11.8, -19.4, -1, -16.6, -1, -11, -12.4, -14], l.tone('#fff4de', -0.1), { lit: '#ffffff', ink: null })
    p.poly([-1, -16.6, 10, -19.4, 10.6, -14, -1, -11], l.tone('#fff4de'), { lit: '#ffffff', ink: null })
    for (let i = 0; i < 3; i++) { p.line(-10.6, -17.2 + i * 1.7, -3, -15.4 + i * 1.7, l.tone('#8a7a9a')); if (i < 2) p.line(1, -15.2 + i * 1.7, 8, -17 + i * 1.7, l.tone('#8a7a9a')) }
    // Hands: one holds the page, one the pencil.
    const arm = (s: number, x: number, y: number) => {
      p.limb(s * 8.4, -33, s * 12.4, -24, 3, 2.8, robe, l.edge)
      p.limb(s * 12.4, -24, x, y, 2.8, 2.6, robe, l.edge)
      p.disc(x - s * 2, y + 0.8, 1.9, 1.7, l.tone(SKIN), l.edge)
    }
    arm(-1, -10, -16.6)
    const [x, y] = look === 'up' ? [9.4, -14.4] : [7.4 + hand * 1.6, -16.4 + hand * 0.8]
    arm(1, x, y)
    p.line(x - 3, y + 1, x - (look === 'up' ? 6 : 4), y + (look === 'up' ? 1.4 : -4.4), l.tone('#ffd23f'))
  })
}
const CAT = [34, 30, 17, 26] as const
/** The cat beside him, black but for its edges. `look`: at the soup, or up as well; `tail`: 0 or 1. */
export function cat(look: 'in' | 'up', tail: 0 | 1, k: number): Cut {
  return cut(`sun.cat.${look}.${tail}`, k, CAT, p => {
    const l = light('door')
    const fur = l.tone('#1c1030', 0)
    const edge = { lit: '#c8783c', shade: '#4a2c50', ink: null }
    p.limb(5, -1.8, 10, -2, 1.5, 1.4, fur, edge)
    p.limb(10, -2, tail ? 13.6 : 12.4, tail ? -7 : -4.4, 1.4, 1, fur, edge)
    p.poly([-5, 0, -5.4, -8, -3, -13.6, 2.4, -13, 6, -7, 6.4, 0], fur, edge)
    const [x, y] = look === 'up' ? [-1.4, -17] : [-2.4, -16]
    p.poly([x - 5, y - 1, x - 4.8, y - 7, x - 1.6, y - 4.4, x + 1.6, y - 4.4, x + 4.8, y - 7, x + 5, y - 1, x + 3, y + 3.4, x - 3, y + 3.4], fur, edge)
    if (look === 'up') { p.dot(x - 3, y - 2, '#a8ff3a', 1.8, 2); p.dot(x + 1.4, y - 2, '#a8ff3a', 1.8, 2); p.dot(x - 0.6, y + 0.6, '#ff4a9a', 1.2, 1) }
  })
}
