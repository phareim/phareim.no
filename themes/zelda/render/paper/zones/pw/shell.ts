/**
 * What the wood lies in, seen where the map ends at the player's feet: the last sheet's torn white edge, and under it
 * the smoked plastic of a cassette's shell, with its moulded ridges, its screws and the raised part where the heads go.
 * Dim, since on a phone it lies under the thumbs; it says what the land is to whoever looks.
 */
import * as THREE from 'three'
import type { ZoneBuildContext } from '../types'
import { makeCanvas } from '../../../sheet'
import { dither, hash, mix, noise, rgb } from '../under/pix'

const R = 16
/** Tiles of it: how deep, and after how many the same screw comes again. */
const DEEP = 9
const EVERY = 48

export function mountShell(ctx: ZoneBuildContext) {
  const { cols, rows } = ctx
  const W = EVERY * R
  const c = makeCanvas(W, DEEP * R)
  const g = c.getContext('2d')!
  const img = g.createImageData(W, DEEP * R)
  const known = new Map<string, readonly [number, number, number]>()
  const dot = (x: number, y: number, col: string) => {
    let v = known.get(col)
    if (!v) known.set(col, (v = rgb(col)))
    img.data.set([v[0], v[1], v[2], 255], (y * W + x) * 4)
  }
  const VOID = '#0b0818'
  // (Everything here comes round again after `W`: the noise is folded into itself.)
  const round = (x: number, c: number, salt: number) => { const k = x / W; return noise(x, 0, c, salt) * (1 - k) + noise(x - W, 0, c, salt) * k }
  for (let x = 0; x < W; x++) {
    const torn = Math.round(round(x, 23, 1) * 7 + round(x, 5, 2) * 3)
    const under = torn + 3 + Math.round(round(x, 11, 3) * 4)
    // The part the heads reach into stands out of the shell: a long slope at either end of it.
    const mid = Math.abs(x - W * 0.66)
    const lip = 21 + Math.round(Math.max(0, Math.min(12, 190 - mid)) * -0.5)
    for (let y = 0; y < DEEP * R; y++) {
      const far = y / (DEEP * R)
      let col: string
      if (y < torn) col = y > torn - 3 ? (y === torn - 1 ? '#8d83a8' : '#d8cfe0') : dither(x, y, 0.35 + y / 40) ? '#5d5378' : '#756a8e'
      else if (y < under) col = y === torn ? VOID : y === under - 1 ? '#5a5074' : '#352d50'
      else if (y < under + 5) col = dither(x, y, 1 - (y - under) / 5) ? VOID : '#1d1836'
      else {
        const base = y > lip ? '#332b56' : '#221c40'
        // Moulded: a light edge up, a dark one down; and the grain of the tool it came out of.
        if (y === lip) col = '#6a60a0'
        else if (y === lip + 1) col = '#3c3564'
        else if (y === lip - 1) col = VOID
        else if ((y === 24 || y === 28) && mid > 14 && mid < 176) col = '#443c6c'
        else if ((y === 25 || y === 29) && mid > 14 && mid < 176) col = VOID
        else col = hash(x, y, 7) > 0.965 ? mix(base, '#6a60a0', 0.22) : (y + (x >> 3)) % 9 === 0 && y > lip ? mix(base, '#000000', 0.18) : base
        col = mix(col, VOID, Math.min(0.85, Math.max(0, far - 0.35) * 1.3))
      }
      dot(x, y, col)
    }
  }
  // Screws, sunk in their wells.
  for (const [sx, sy] of [[W * 0.02, 27], [W * 0.76, 27]] as const) {
    for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) {
      const r = Math.hypot(x, y)
      if (r > 11) continue
      const [u, v] = [Math.round(x * 0.92 + y * 0.38), Math.round(y * 0.92 - x * 0.38)]
      const slot = (Math.abs(u) < 1 && Math.abs(v) < 6) || (Math.abs(v) < 1 && Math.abs(u) < 6)
      dot(Math.round(sx) + x, sy + y, r > 9.6 ? (y > 0 ? '#3a3360' : VOID) : r > 7.8 ? VOID : slot ? '#0b0818' : r > 6.8 ? (y < 0 ? '#6f679a' : '#2a2448') : dither(x + 20, y + 20, 0.5 + (x + y) / 26) ? '#3a3462' : '#544c80')
    }
  }
  g.putImageData(img, 0, 0)
  const map = new THREE.CanvasTexture(c)
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = map.minFilter = THREE.NearestFilter
  map.generateMipmaps = false
  map.colorSpace = THREE.SRGBColorSpace
  const out = 12
  const geometry = new THREE.PlaneGeometry(cols + out * 2, DEEP)
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * (cols + out * 2) - out) / EVERY)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(cols / 2, 0.02, rows + DEEP / 2)
  const material = new THREE.MeshBasicMaterial({ map, fog: false, toneMapped: false })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'pw-shell'
  ctx.addDynamic(mesh)
  for (const d of [map, geometry, material]) ctx.trackDisposable(d)
}
