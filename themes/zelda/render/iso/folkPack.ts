/**
 * Lazy PNG sprite-pack loader for isometric bosses and frontier folk (Stage 2+): keeps large multi-frame
 * sheets (the six Sacred Weights bosses, upgraded frontier NPCs) out of `iso/view.ts` in external PNG packs
 * on `media.fixer.ink`, fetched on demand and sliced into cached `HTMLCanvasElement`s. Companion normal maps
 * are generated lazily by `folk.ts`'s `WeakMap`-backed `folkNormal` cache. Zero runtime cost when empty.
 */
import { decodePng } from './artPng'
import { makeCanvas } from '../sheet'
import type { FolkPic } from './folk'

export interface FolkFrameRect {
  x: number
  y: number
  w: number
  h: number
  /** Foot point in the frame's px (2× classic density). */
  ax: number
  ay: number
  /** Optional first opaque row from top of frame, for `folkTop` health-bar height. */
  top?: number
}

export interface FolkPackFamily {
  idle?: boolean
  /** Optional classic sprite row hashes (if present, checked for freshness like `FOLK_ART`). */
  src?: Record<string, string>
  frames: Record<string, FolkFrameRect>
}

export interface FolkPackPin {
  url: string
  sha256: string
  w: number
  h: number
  families: Record<string, FolkPackFamily>
}

interface DecodedFolkPack { w: number; h: number; data: Uint8Array }

/** Pinned external PNG folk/boss sprite packs (`bosses-weights`, `frontier-folk`). */
export const FOLK_PACKS: Record<string, FolkPackPin> = {
  'bosses-weights': {
    url: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-folk-bosses-weights/sprite-ed9bc896.png',
    sha256: 'ed9bc8968b248a36fa27d3c49d48cd13030e3286537b11eee0d37fff652c71f3',
    w: 638,
    h: 606,
    families: {
      maxi: {
        frames: {
          front_0: { x: 423, y: 123, w: 142, h: 98, ax: 68, ay: 98 },
          front_1: { x: 2, y: 237, w: 142, h: 98, ax: 68, ay: 98, top: 1 },
          front_reach: { x: 125, y: 123, w: 152, h: 109, ax: 69, ay: 109 },
          front_ask: { x: 279, y: 123, w: 142, h: 100, ax: 69, ay: 100 },
          front_hurt: { x: 303, y: 2, w: 155, h: 112, ax: 86, ay: 112 },
          front_down: { x: 303, y: 2, w: 155, h: 112, ax: 86, ay: 112 },
        },
      },
      parrot: {
        frames: {
          front_0: { x: 539, y: 432, w: 79, h: 84, ax: 31, ay: 84 },
          front_1: { x: 2, y: 520, w: 79, h: 84, ax: 31, ay: 84, top: 1 },
          front_tell: { x: 83, y: 520, w: 104, h: 83, ax: 49, ay: 83 },
          front_think: { x: 308, y: 520, w: 78, h: 81, ax: 33, ay: 81 },
          front_hurt: { x: 232, y: 337, w: 93, h: 89, ax: 48, ay: 89 },
        },
      },
      syco: {
        frames: {
          front_0: { x: 231, y: 432, w: 119, h: 84, ax: 58, ay: 84 },
          front_1: { x: 231, y: 432, w: 119, h: 84, ax: 58, ay: 85 },
          front_offer: { x: 98, y: 432, w: 131, h: 84, ax: 81, ay: 84 },
          front_slip: { x: 2, y: 432, w: 94, h: 86, ax: 46, ay: 86 },
          front_true: { x: 2, y: 432, w: 94, h: 86, ax: 46, ay: 86 },
          front_hurt: { x: 329, y: 237, w: 129, h: 94, ax: 63, ay: 94 },
        },
      },
      golem: {
        frames: {
          front_m_0: { x: 352, y: 432, w: 92, h: 84, ax: 45, ay: 84 },
          front_m_tell: { x: 327, y: 337, w: 115, h: 87, ax: 57, ay: 87 },
          front_m_pull: { x: 327, y: 337, w: 115, h: 87, ax: 57, ay: 87 },
          front_m_spit_tell: { x: 327, y: 337, w: 115, h: 87, ax: 57, ay: 87 },
          front_m_spit: { x: 327, y: 337, w: 115, h: 87, ax: 57, ay: 87 },
          front_m_choke: { x: 446, y: 432, w: 91, h: 84, ax: 44, ay: 84 },
          front_m_hurt: { x: 122, y: 337, w: 108, h: 89, ax: 54, ay: 89 },
          front_l_0: { x: 460, y: 2, w: 122, h: 112, ax: 61, ay: 112 },
          front_l_tell: { x: 148, y: 2, w: 153, h: 116, ax: 76, ay: 116 },
          front_l_pull: { x: 148, y: 2, w: 153, h: 116, ax: 76, ay: 116 },
          front_l_spit_tell: { x: 148, y: 2, w: 153, h: 116, ax: 76, ay: 116 },
          front_l_spit: { x: 148, y: 2, w: 153, h: 116, ax: 76, ay: 116 },
          front_l_choke: { x: 2, y: 123, w: 121, h: 112, ax: 59, ay: 112 },
          front_l_hurt: { x: 2, y: 2, w: 144, h: 119, ax: 72, ay: 119 },
        },
      },
      box: {
        frames: {
          front_0: { x: 503, y: 520, w: 66, h: 80, ax: 32, ay: 80 },
          front_1: { x: 503, y: 520, w: 66, h: 80, ax: 32, ay: 81 },
          front_think: { x: 388, y: 520, w: 113, h: 80, ax: 57, ay: 80 },
          front_p1: { x: 388, y: 520, w: 113, h: 80, ax: 57, ay: 80 },
          front_p2: { x: 388, y: 520, w: 113, h: 80, ax: 57, ay: 80 },
          front_open: { x: 244, y: 237, w: 83, h: 95, ax: 39, ay: 95 },
          front_hurt: { x: 460, y: 237, w: 109, h: 94, ax: 50, ay: 94 },
        },
      },
      titan: {
        frames: {
          front_0: { x: 444, y: 337, w: 95, h: 86, ax: 48, ay: 86 },
          front_look: { x: 444, y: 337, w: 95, h: 86, ax: 48, ay: 86 },
          front_1: { x: 541, y: 337, w: 95, h: 86, ax: 48, ay: 86, top: 1 },
          front_tell: { x: 146, y: 237, w: 96, h: 96, ax: 40, ay: 96 },
          front_slam: { x: 189, y: 520, w: 117, h: 81, ax: 66, ay: 81 },
          front_hurt: { x: 2, y: 337, w: 118, h: 93, ax: 68, ay: 93 },
        },
      },
    },
  },
  'frontier-folk': {
    url: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-folk-frontier/sprite-07e5dadb.png',
    sha256: '07e5dadbe1a4291971b34463f444e76e8ae3a4040b746ba4f5605dd1b1983f6c',
    w: 208,
    h: 202,
    families: {
      dairymaid: { frames: { front_0: { x: 35, y: 45, w: 28, h: 39, ax: 17, ay: 39 }, front_1: { x: 65, y: 45, w: 28, h: 39, ax: 17, ay: 39, top: 1 } } },
      foreman: { frames: { front_0: { x: 95, y: 45, w: 26, h: 39, ax: 11, ay: 39 }, front_1: { x: 123, y: 45, w: 26, h: 39, ax: 11, ay: 39, top: 1 } } },
      fjordfisher: { frames: { front_0: { x: 169, y: 2, w: 31, h: 39, ax: 19, ay: 39 }, front_1: { x: 2, y: 45, w: 31, h: 39, ax: 19, ay: 39, top: 1 } } },
      surveyor: { frames: { front_0: { x: 38, y: 127, w: 30, h: 36, ax: 17, ay: 36 }, front_1: { x: 70, y: 127, w: 30, h: 36, ax: 17, ay: 36, top: 1 } } },
      tubeblower: { frames: { front_0: { x: 110, y: 86, w: 29, h: 38, ax: 16, ay: 38 }, front_1: { x: 141, y: 86, w: 29, h: 38, ax: 16, ay: 38, top: 1 } } },
      liftlady: { frames: { front_0: { x: 2, y: 86, w: 25, h: 39, ax: 14, ay: 39 }, front_1: { x: 29, y: 86, w: 25, h: 39, ax: 14, ay: 39, top: 1 } } },
      huldra: { frames: { front_0: { x: 56, y: 86, w: 25, h: 39, ax: 8, ay: 39 }, front_1: { x: 83, y: 86, w: 25, h: 39, ax: 8, ay: 39, top: 1 } } },
      lamplighter: { frames: { front_0: { x: 2, y: 2, w: 36, h: 41, ax: 23, ay: 41 }, front_1: { x: 40, y: 2, w: 36, h: 41, ax: 23, ay: 41, top: 1 } } },
      sledchild: { frames: { front_0: { x: 172, y: 86, w: 34, h: 36, ax: 12, ay: 36 }, front_1: { x: 2, y: 127, w: 34, h: 36, ax: 12, ay: 36, top: 1 } } },
      gardenbot: { frames: { front_0: { x: 152, y: 127, w: 37, h: 35, ax: 22, ay: 35 }, front_1: { x: 2, y: 165, w: 37, h: 35, ax: 22, ay: 35, top: 1 } } },
      stagemanager: { frames: { front_0: { x: 151, y: 45, w: 26, h: 39, ax: 14, ay: 39 }, front_1: { x: 179, y: 45, w: 26, h: 39, ax: 14, ay: 39, top: 1 } } },
      stagepuppet: { frames: { front_0: { x: 102, y: 127, w: 23, h: 36, ax: 8, ay: 36 }, front_1: { x: 127, y: 127, w: 23, h: 36, ax: 8, ay: 36, top: 1 } } },
      oldherder: { frames: { front_0: { x: 78, y: 2, w: 31, h: 40, ax: 17, ay: 40 }, front_1: { x: 111, y: 2, w: 31, h: 40, ax: 17, ay: 40, top: 1 } } },
      fellgoat: { frames: { front_0: { x: 41, y: 165, w: 28, h: 34, ax: 14, ay: 34 }, front_1: { x: 71, y: 165, w: 28, h: 34, ax: 14, ay: 34, top: 1 } } },
      draug: { frames: { front_0: { x: 144, y: 2, w: 23, h: 40, ax: 11, ay: 40 }, front_1: { x: 144, y: 2, w: 23, h: 40, ax: 11, ay: 41 } } },
      stonebird: {
        frames: {
          front_perch: { x: 101, y: 165, w: 19, h: 32, ax: 8, ay: 32 },
          front_fly: { x: 101, y: 165, w: 19, h: 32, ax: 8, ay: 35 },
          front_0: { x: 101, y: 165, w: 19, h: 32, ax: 8, ay: 32 },
          front_1: { x: 101, y: 165, w: 19, h: 32, ax: 8, ay: 34 },
        },
      },
    },
  },
}

const RETRY_MS = 10_000
const familyToPack = new Map<string, string>()
const decoded = new Map<string, DecodedFolkPack>()
const pending = new Map<string, Promise<DecodedFolkPack | undefined>>()
const failedAt = new Map<string, number>()
const frames = new Map<string, FolkPic>()

function rebuildIndex(): void {
  familyToPack.clear()
  for (const [packId, pin] of Object.entries(FOLK_PACKS)) {
    for (const famId of Object.keys(pin.families)) familyToPack.set(famId, packId)
  }
}
rebuildIndex()

/** Register (or replace) a folk PNG pack pin at runtime and index its families. */
export function registerFolkPack(packId: string, pin: FolkPackPin): void {
  FOLK_PACKS[packId] = pin
  decoded.delete(packId)
  pending.delete(packId)
  failedAt.delete(packId)
  for (const key of frames.keys()) if (key.startsWith(`${packId}|`)) frames.delete(key)
  rebuildIndex()
}

/** True when at least one external folk/boss PNG pack is registered. */
export const hasFolkPacks = (): boolean => familyToPack.size > 0

/** Pack id and family definition for a sprite family, or null when no pack owns it. */
export function folkPackEntry(famId: string): { packId: string; fam: FolkPackFamily } | null {
  if (!familyToPack.size) return null
  const packId = familyToPack.get(famId)
  if (!packId) return null
  const fam = FOLK_PACKS[packId]?.families[famId]
  return fam ? { packId, fam } : null
}

const hexOf = (b: ArrayBuffer): string => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('')

/** Fetch, SHA-256 verify, and decode a folk PNG pack once (retries after `RETRY_MS` on failure). */
export function ensureFolkPack(packId: string): Promise<DecodedFolkPack | undefined> {
  const have = decoded.get(packId)
  if (have) return Promise.resolve(have)
  const inflight = pending.get(packId)
  if (inflight) return inflight
  const pin = FOLK_PACKS[packId]
  if (!pin) return Promise.resolve(undefined)
  const failed = failedAt.get(packId)
  if (failed !== undefined && Date.now() - failed < RETRY_MS) return Promise.resolve(undefined)
  const p = fetch(pin.url, { mode: 'cors' })
    .then(async res => {
      if (!res.ok) throw new Error(`${pin.url}: HTTP ${res.status}`)
      const buf = await res.arrayBuffer()
      const subtle = globalThis.crypto?.subtle
      if (!subtle) throw new Error(`${pin.url}: no crypto.subtle`)
      if (hexOf(await subtle.digest('SHA-256', buf)) !== pin.sha256) throw new Error(`${pin.url}: sha256 mismatch`)
      const img = decodePng(new Uint8Array(buf))
      if (img.w !== pin.w || img.h !== pin.h) throw new Error(`${pin.url}: expected ${pin.w}x${pin.h}`)
      const out: DecodedFolkPack = { w: img.w, h: img.h, data: img.data }
      decoded.set(packId, out)
      pending.delete(packId)
      failedAt.delete(packId)
      return out
    })
    .catch(() => {
      pending.delete(packId)
      failedAt.set(packId, Date.now())
      return undefined
    })
  pending.set(packId, p)
  return p
}

/** True when a pack's pixels are already decoded in memory. */
export const folkPackReady = (packId: string): boolean => decoded.has(packId)

/** True once a pack is decoded, failed (offline fallback), or unregistered. */
export const folkPackSettled = (packId: string): boolean => decoded.has(packId) || failedAt.has(packId) || !FOLK_PACKS[packId]

/** Slice and cache a single frame from a loaded folk PNG pack; kicks off lazy load and returns null while pending. */
export function folkPackFrame(packId: string, famId: string, frameKey: string, flip: boolean, color?: string): FolkPic | null {
  const rect = FOLK_PACKS[packId]?.families[famId]?.frames[frameKey]
  if (!rect) return null
  const pack = decoded.get(packId)
  if (!pack) { void ensureFolkPack(packId); return null }
  const ck = `${packId}|${famId}|${frameKey}|${flip ? 1 : 0}|${color ?? ''}`
  const hit = frames.get(ck)
  if (hit) return hit
  const { x: rx, y: ry, w, h, ax, ay } = rect
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')!
  const img = g.createImageData(w, h)
  const dst = img.data
  const src = pack.data
  for (let y = 0; y < h; y++) {
    const sy = (ry + y) * pack.w
    const dy = y * w
    for (let x = 0; x < w; x++) {
      const so = (sy + rx + x) << 2
      const a = src[so + 3]!
      if (!a) continue
      const dx = flip ? w - 1 - x : x
      const doff = (dy + dx) << 2
      dst[doff] = src[so]!
      dst[doff + 1] = src[so + 1]!
      dst[doff + 2] = src[so + 2]!
      dst[doff + 3] = a
    }
  }
  g.putImageData(img, 0, 0)
  if (color) {
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
  }
  const pic: FolkPic = { c, ax: flip ? w - ax : ax, ay }
  frames.set(ck, pic)
  return pic
}

/** Frame top height in classic px (for health bars) once the pack is loaded, or null. */
export function folkPackTop(packId: string, famId: string, frameKey: string): number | null {
  if (!decoded.has(packId)) return null
  const rect = FOLK_PACKS[packId]?.families[famId]?.frames[frameKey]
  if (!rect) return null
  return (rect.ay - (rect.top ?? 0)) / 2
}
