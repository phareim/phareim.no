/**
 * What stands about in MOSSA's cottage besides its tiles, cut from paper (`foes/cutout.ts`): her stove with the iron on
 * it, a chair, a photograph of five. And what is there once her sister has come home (`pw.done`, `pw.home`): the burn in
 * the iron, a yellow coat on the peg, a sword too long for the wall, the other chair, two plates. Pictures only: nothing
 * here is in anybody's way.
 */
import * as THREE from 'three'
import { dither, INK, Plate } from '../../foes/cutout'
import type { ZoneBuildContext } from './types'

type Cut = (p: Plate) => void

/** The light cut edge everything in the game is set off with. */
function edged(p: Plate): HTMLCanvasElement {
  const out = p.px.slice()
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (p.px[y * p.w + x]) continue
    const by = (a: number, b: number) => a >= 0 && b >= 0 && a < p.w && b < p.h && !!p.px[b * p.w + a]
    if (by(x - 1, y) || by(x + 1, y) || by(x, y - 1) || by(x, y + 1)) out[y * p.w + x] = '#d8c0b0'
  }
  out.forEach((c, i) => { p.px[i] = c })
  return p.canvas()
}

export function furnishMossa(ctx: ZoneBuildContext): void {
  const groups = {
    always: new THREE.Group(),
    sideA: new THREE.Group(),
    sideB: new THREE.Group(),
    done: new THREE.Group(),
    home: new THREE.Group(),
    before: new THREE.Group(),
    plates: new THREE.Group(),
    girl: new THREE.Group(),
  }
  for (const g of Object.values(groups)) ctx.addDynamic(g)

  /** A card of w x h px, its foot at (x, y, z). */
  const card = (when: keyof typeof groups, w: number, h: number, x: number, y: number, z: number, cut: Cut, o: { glow?: number; lean?: number; edge?: boolean } = {}) => {
    const p = new Plate(w + 2, h + 2, 1, 1)
    cut(p)
    const map = new THREE.CanvasTexture(o.edge === false ? p.canvas() : edged(p))
    map.magFilter = map.minFilter = THREE.NearestFilter
    map.generateMipmaps = false
    map.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: o.glow ?? 0.3 })
    const geo = new THREE.PlaneGeometry((w + 2) / 16, (h + 2) / 16)
    geo.translate(0, (h + 2) / 32, 0)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.rotation.z = o.lean ?? 0
    groups[when].add(mesh)
    for (const r of [map, mat, geo]) ctx.trackDisposable(r)
    return mesh
  }

  // The stove: black iron, a door with the fire behind it, a rail with a cloth on it.
  card('always', 18, 20, 7.5, 0, 1.3, p => {
    p.poly([1, 2, 17, 2, 17, 17, 1, 17], (x, y) => (dither(x, y, 0.3) ? '#241a3a' : '#33284f'), { lit: '#8f86b8', shade: '#150e26' })
    p.poly([0, 0, 18, 0, 18, 3, 0, 3], '#4a3d6c', { lit: '#cfc6ff', shade: '#241a3a' })
    p.poly([4, 7, 14, 7, 14, 14, 4, 14], '#0b0616', { lit: '#5a5285', shade: '#5a5285' })
    p.poly([5, 9, 13, 9, 13, 13, 5, 13], (x, y) => (y > 11 ? '#fff1b0' : dither(x, y, 0.5) ? '#ff8a3d' : '#ff3b5c'), { ink: null })
    for (const x of [7, 10]) p.dot(x, 9, INK, 1, 5)
    p.dot(2, 17, '#33284f', 3, 3); p.dot(13, 17, '#33284f', 3, 3)
    p.dot(2, 5, '#c4861c', 14, 1)
    p.poly([11, 5, 15, 5, 15, 11, 11, 11], (x, y) => ((x + y) % 3 ? '#fff4ff' : '#ff8ae0'), { shade: '#cfc6ff' })
  }, { glow: 0.45 })
  // The iron on it. It was a breastplate; and then, forty years on, it was that again.
  const iron = (burnt: boolean): Cut => (p) => {
    p.limb(19, 12, 25, 10, 1.2, 1, '#6a4432', { lit: '#c98576' })
    p.poly([4, 9, 5, 2, 9, 0, 12, 1, 15, 0, 19, 2, 20, 9], '#5a5285', { lit: '#cfc6ff', shade: '#241a3a' })
    p.poly([6, 8, 7, 3, 12, 2, 17, 3, 18, 8], (x, y) => (x % 3 === 0 || y % 3 === 0 ? '#8f86b8' : '#1c1030'), { ink: null })
    p.poly([2, 10, 22, 10, 20, 14, 4, 14], '#5a5285', { lit: '#fff4ff', shade: '#241a3a' })
    if (burnt) { p.line(8, 8, 16, 2, '#0b0616', 2); p.line(13, 1, 17, 5, '#0b0616', 1); p.dot(9, 7, '#ff8a3d'); p.dot(12, 5, '#ff8a3d') }
  }
  card('before', 26, 15, 7.42, 1.2, 1.31, iron(false), { glow: 0.4 })
  card('done', 26, 15, 7.42, 1.2, 1.31, iron(true), { glow: 0.4 })

  // A chair at the end of the table; and, when there is somebody to sit in it, the other.
  const chair = (cushion: string, low: string): Cut => (p) => {
    p.dot(1, 0, INK, 12, 19)
    p.dot(2, 1, '#8a5a3c', 2, 17); p.dot(10, 1, '#8a5a3c', 2, 17); p.dot(2, 1, '#c98576', 1, 17)
    p.dot(4, 2, '#6a4432', 6, 2); p.dot(4, 6, '#6a4432', 6, 2)
    p.dot(4, 4, '#1c1030', 6, 2); p.dot(4, 8, '#1c1030', 6, 1)
    p.poly([0, 9, 14, 9, 14, 13, 0, 13], cushion, { lit: '#ffd2ec', shade: low })
    p.dot(4, 14, '#120b20', 6, 5)
    p.dot(2, 18, '#6a4432', 2, 2); p.dot(10, 18, '#6a4432', 2, 2)
  }
  card('always', 14, 20, 2.55, 0, 1.62, chair('#4e7a3c', '#2b4a28'))
  card('home', 14, 20, 5.32, 0, 1.62, chair('#c4861c', '#6a4432'))

  // Five people and a van, forty years ago: she has it where she can see it from the stove (Side A).
  card('sideA', 19, 13, 2.5, 0.62, 1.03, p => {
    p.poly([0, 0, 19, 0, 19, 13, 0, 13], '#c4861c', { lit: '#fff1b0', shade: '#6a4432' })
    p.poly([2, 2, 17, 2, 17, 11, 2, 11], (x, y) => (y > 8 ? '#5b4a6a' : dither(x, y, (y - 2) / 8) ? '#e8b0a8' : '#b98cc0'), { ink: null })
    p.poly([9, 4, 17, 4, 17, 9, 9, 9], '#7a6a94', { lit: '#fff4de', ink: null }); p.dot(14, 5, '#fff1b0', 2, 2); p.dot(10, 9, INK, 2, 1); p.dot(14, 9, INK, 2, 1)
    for (const [x, y, c] of [[3, 5, '#c4861c'], [5, 6, '#4e7a3c'], [7, 5, '#3a2418'], [11, 6, '#2a1f4a'], [13, 7, '#574a3c']] as const) { p.dot(x, y, '#f5c3a8', 1, 1); p.dot(x, y + 1, c, 2, 10 - y) }
  }, { glow: 0.35 })

  // ---- Side B ("then" — forty years ago, the clockmaker's cottage) ----
  // The clockmaker's brass kettle steaming on the stove beside an unfinished pocket-watch bezel
  // (forty years before Mossa ever forged Overdub's breastplate into a waffle iron).
  card('sideB', 24, 18, 7.45, 1.16, 1.32, p => {
    // Rising phosphor steam curl above the kettle spout
    p.dot(3, 1, '#5cf8e0', 1, 1); p.dot(4, 2, '#a8fbff', 1, 2); p.dot(3, 4, '#5cf8e0', 1, 2)
    // Spout + curved brass kettle body + arched wooden grip handle
    p.line(3, 8, 6, 12, '#ffd23f', 2)
    p.poly([6, 6, 14, 6, 16, 11, 15, 16, 5, 16, 4, 11], (x, y) => (dither(x, y, 0.28 + y / 26) ? '#9c641c' : '#ffd23f'), { lit: '#fff8d0', shade: '#4e2c14' })
    p.poly([7, 5, 13, 5, 12, 3, 8, 3], '#5cf8e0', { lit: '#ffffff', shade: '#243a78' })
    p.dot(9, 2, '#ffd23f', 2, 1)
    p.line(7, 5, 13, 5, '#120b20', 1)
    p.line(15, 8, 17, 10, '#6a4432', 1); p.line(17, 10, 15, 13, '#6a4432', 1)
    // Unfinished brass pocket-watch frame resting on the stove corner beside the kettle
    p.disc(20.5, 13.5, 2.8, 2.8, '#ffd23f', { lit: '#fff8d0', shade: '#7a4818' })
    p.disc(20.5, 13.5, 1.6, 1.6, '#141236', { lit: '#5cf8e0' })
    p.dot(20, 10, '#fff8d0', 1, 1)
    p.dot(20, 13, '#ff6cc8', 1, 1)
  }, { glow: 0.72 })

  // Clockmaker's wall clocks ticking in phosphor along the back wall.
  card('sideB', 14, 24, 4.15, 0.32, 1.04, p => {
    // Tall pendulum wall clock
    p.poly([2, 3, 7, 0, 12, 3, 12, 23, 2, 23], '#1e1b4a', { lit: '#5cf8e0', shade: '#0e0b26' })
    p.disc(7, 7, 4.2, 4.2, '#e8ffff', { shade: '#5cf8e0' })
    p.line(7, 7, 7, 4, INK, 1)
    p.line(7, 7, 10, 8, INK, 1)
    p.dot(5, 13, '#100a28', 4, 8)
    p.line(7, 13, 8, 19, '#ffd23f', 1)
    p.disc(8, 20, 1.8, 1.8, '#ffd23f', { lit: '#ffffff' })
  }, { glow: 0.65 })
  card('sideB', 15, 15, 5.75, 0.58, 1.04, p => {
    // Round brass gear-face clock
    p.disc(7.5, 7.5, 6.8, 6.8, '#282464', { lit: '#5cf8e0', shade: '#100c2c' })
    p.disc(7.5, 7.5, 5.2, 5.2, '#141236')
    p.disc(7.5, 7.5, 2.8, 2.8, '#ffd23f', { lit: '#fff8c8', shade: '#9c641c' })
    p.line(7.5, 7.5, 7.5, 3, '#ffffff', 1)
    p.line(7.5, 7.5, 11, 7.5, '#ff6cc8', 1)
  }, { glow: 0.68 })
  card('sideB', 16, 13, 9.25, 0.62, 1.04, p => {
    // Rack of three phosphor pocket watches
    p.dot(1, 2, '#5cf8e0', 14, 2)
    for (const [cx, col] of [[3.5, '#ffd23f'], [8, '#6ff6ff'], [12.5, '#ff8ad0']] as const) {
      p.dot(cx - 0.5, 4, '#ffffff', 1, 2)
      p.disc(cx, 8.5, 2.4, 2.4, col, { lit: '#ffffff', shade: '#241c4a' })
      p.dot(cx, 8, INK, 1, 1)
    }
  }, { glow: 0.68 })
  // Fresh phosphor portrait of the clockmaker and his two young daughters in place of the aged van photo.
  card('sideB', 19, 13, 2.5, 0.62, 1.04, p => {
    p.poly([0, 0, 19, 0, 19, 13, 0, 13], '#5cf8e0', { lit: '#ffffff', shade: '#243a78' })
    p.poly([2, 2, 17, 2, 17, 11, 2, 11], '#141238', { ink: null })
    for (const [x, y, c] of [[5, 5, '#ffd23f'], [9, 3, '#6ff6ff'], [13, 6, '#ff8ad0']] as const) {
      p.dot(x, y, '#ffffff', 2, 2)
      p.dot(x, y + 2, c, 2, 11 - (y + 2))
    }
  }, { glow: 0.72 })
  // Clockmaker's gears on the table on Side B.
  card('sideB', 12, 7, 3.6, 0.74, 1.84, p => {
    p.disc(4, 3.5, 3, 3, '#ffd23f', { lit: '#ffffff', shade: '#8a541c' })
    p.disc(9, 4, 2.2, 2.2, '#6ff6ff', { lit: '#ffffff', shade: '#1f5a80' })
    p.dot(4, 3, '#141236', 1, 1)
    p.dot(9, 4, '#141236', 1, 1)
  }, { glow: 0.65, edge: false })

  // ---- Since she came home ----
  // Her coat has a peg.
  card('done', 17, 21, 5.86, 0.42, 1.05, p => {
    p.dot(7, 0, '#c4861c', 3, 2)
    p.poly([6, 1, 11, 1, 15, 5, 16, 17, 13, 18, 12, 9, 13, 20, 4, 20, 5, 9, 4, 18, 1, 17, 2, 5], (x, y) => (dither(x, y, 0.2 + y / 40) ? '#a8662a' : '#ffd23f'), { lit: '#fff1b0', shade: '#8a4c30' })
    p.dot(8, 3, INK, 1, 17); p.dot(6, 2, '#ff2fa0', 5, 1)
  }, { glow: 0.35 })
  // And her sword has a corner, which it does not fit.
  card('done', 11, 40, 10.45, 0, 1.12, p => {
    p.poly([4, 11, 7, 11, 7, 37, 5.5, 40, 4, 37], (x, y) => (x < 5 ? '#ffffff' : y % 9 === 4 ? '#8f86b8' : '#cfc6ff'), { lit: '#ffffff', shade: '#8f86b8' })
    p.poly([0, 9, 11, 9, 11, 11, 0, 11], '#ffd23f', { lit: '#fff1b0', shade: '#a8662a' })
    p.poly([4, 2, 7, 2, 7, 9, 4, 9], (x, y) => ((x + y) % 3 ? '#b01874' : '#3a1038'), { lit: '#ff2fa0' })
    p.disc(5.5, 1.4, 1.8, 1.6, '#ffd23f', { lit: '#fff1b0' })
  }, { lean: -0.13, glow: 0.4 })
  // Two plates, once there is company. One waffle has been begun on.
  const plate = (half: boolean): Cut => (p) => {
    p.disc(5, 4.5, 5, 1.8, '#fff4ff', { shade: '#8f86b8' })
    p.poly(half ? [2, 4, 2, 1, 5, 2, 6, 4] : [1, 4, 2, 1, 5, 0, 8, 1, 9, 4], (x, y) => (x % 3 === 0 || y === 2 ? '#fff1b0' : '#e8a83a'), { lit: '#fff4c8', shade: '#a8662a' })
  }
  card('plates', 10, 7, 3.3, 0.74, 1.86, plate(false), { glow: 0.45, edge: false })
  card('plates', 10, 7, 3.86, 0.74, 1.8, plate(true), { glow: 0.45, edge: false })
  // The third, since the girl the waffle was for sat down (`said.mossa.luna`). It has been dropped once and mended, and there is nothing left on it but syrup.
  card('girl', 10, 7, 3.6, 0.95, 1.72, p => {
    p.disc(5, 4.5, 5, 1.8, '#ffd8f0', { shade: '#b06ab0' })
    p.line(6, 2, 4, 4, '#3a1038'); p.line(4, 4, 6, 6, '#3a1038'); p.dot(7, 4, '#3a1038')
    p.dot(2, 4, '#c4861c', 2, 1); p.dot(7, 5, '#c4861c', 2, 1); p.dot(1, 4, '#ffd23f')
  }, { glow: 0.45, edge: false })

  ctx.addLight({ x: 7.5, y: 2.1, z: 0.5, r: 3, color: '#ff8a3d', a: 0.75, pulseAmp: 0.12, pulseHz: 1.7 })
  ctx.addLight({ x: 5.8, y: 2.0, z: 1.1, r: 4.2, color: '#5cf8e0', a: 0.05, sideBBoost: 12 })
  ctx.addAnimator((u) => {
    const { flags } = u.s
    const isB = u.sideMix > 0.5
    groups.sideA.visible = !isB
    groups.sideB.visible = isB
    groups.done.visible = !isB && !!flags['pw.done']
    groups.before.visible = !isB && !flags['pw.done']
    groups.home.visible = !isB && !!flags['pw.home']
    groups.girl.visible = !isB && !!flags['said.mossa.luna']
    groups.plates.visible = groups.home.visible || groups.girl.visible
  })
}
