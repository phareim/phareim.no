/**
 * Lazy PNG sprite-pack loader for isometric bosses and frontier folk (Stage 2+): keeps large multi-frame
 * sheets (the six Sacred Weights bosses, upgraded frontier NPCs) out of `iso/view.ts` in external PNG packs
 * on `media.fixer.ink`, fetched on demand and sliced into cached `HTMLCanvasElement`s. Companion normal maps
 * are generated lazily by `folk.ts`'s `WeakMap`-backed `folkNormal` cache. Zero runtime cost when empty.
 */
import { decodePng } from './artPng'
import { makeCanvas } from '../sheet'
import type { FolkPic } from './folk'
import type { MapDef } from '../../types'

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
      tubeblower_legacy: { frames: {} },
      liftlady: { frames: { front_0: { x: 2, y: 86, w: 25, h: 39, ax: 14, ay: 39 }, front_1: { x: 29, y: 86, w: 25, h: 39, ax: 14, ay: 39, top: 1 } } },
      huldra: { frames: { front_0: { x: 56, y: 86, w: 25, h: 39, ax: 8, ay: 39 }, front_1: { x: 83, y: 86, w: 25, h: 39, ax: 8, ay: 39, top: 1 } } },
      lamplighter: { frames: { front_0: { x: 2, y: 2, w: 36, h: 41, ax: 23, ay: 41 }, front_1: { x: 40, y: 2, w: 36, h: 41, ax: 23, ay: 41, top: 1 } } },
      sledchild: { frames: { front_0: { x: 172, y: 86, w: 34, h: 36, ax: 12, ay: 36 }, front_1: { x: 2, y: 127, w: 34, h: 36, ax: 12, ay: 36, top: 1 } } },
      gardenbot: { frames: { front_0: { x: 152, y: 127, w: 37, h: 35, ax: 22, ay: 35 }, front_1: { x: 2, y: 165, w: 37, h: 35, ax: 22, ay: 35, top: 1 } } },
      stagemanager: { frames: { front_0: { x: 151, y: 45, w: 26, h: 39, ax: 14, ay: 39 }, front_1: { x: 179, y: 45, w: 26, h: 39, ax: 14, ay: 39, top: 1 } } },
      stagepuppet: { frames: { front_0: { x: 102, y: 127, w: 23, h: 36, ax: 8, ay: 36 }, front_1: { x: 127, y: 127, w: 23, h: 36, ax: 8, ay: 36, top: 1 } } },
      oldherder: { frames: { front_0: { x: 78, y: 2, w: 31, h: 40, ax: 17, ay: 40 }, front_1: { x: 111, y: 2, w: 31, h: 40, ax: 17, ay: 40, top: 1 } } },
      fellgoat: { frames: { front_0: { x: 41, y: 165, w: 28, h: 34, ax: 14, ay: 34 }, front_1: { x: 71, y: 165, w: 28, h: 34, ax: 14, ay: 34, top: 1 } } },
    },
  },
  'bosses-frontier': {
    url: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-folk-bosses-frontier/sprite-401e6991.png',
    sha256: '401e6991cdd2e2aa416ee0944b4f8b23e9fe9b68b30b85a9a7aefc453f74f7eb',
    w: 602,
    h: 570,
    families: {
      grok: { frames: { front_0: { x: 408, y: 283, w: 95, h: 76, ax: 51, ay: 76 }, front_1: { x: 505, y: 283, w: 95, h: 76, ax: 51, ay: 76, top: 1 }, front_roll: { x: 2, y: 199, w: 85, h: 82, ax: 44, ay: 82 }, front_ram: { x: 2, y: 199, w: 85, h: 82, ax: 44, ay: 82 }, front_drill: { x: 217, y: 199, w: 100, h: 81, ax: 53, ay: 81 }, front_dazed: { x: 82, y: 109, w: 89, h: 87, ax: 45, ay: 87 }, front_hurt: { x: 82, y: 109, w: 89, h: 87, ax: 45, ay: 87 } } },
      phi: { frames: { front_0: { x: 148, y: 509, w: 45, h: 56, ax: 25, ay: 56 }, front_1: { x: 299, y: 442, w: 63, h: 63, ax: 35, ay: 63 }, front_lit: { x: 441, y: 442, w: 55, h: 62, ax: 29, ay: 62 }, front_eat: { x: 195, y: 509, w: 52, h: 54, ax: 25, ay: 54 }, front_hurt: { x: 195, y: 509, w: 52, h: 54, ax: 25, ay: 54 } } },
      mixtral: { frames: { front_0: { x: 89, y: 199, w: 62, h: 82, ax: 29, ay: 82 }, front_middle: { x: 89, y: 199, w: 62, h: 82, ax: 29, ay: 82 }, front_1: { x: 153, y: 199, w: 62, h: 82, ax: 29, ay: 82, top: 1 }, front_left: { x: 259, y: 283, w: 78, h: 78, ax: 47, ay: 78 }, front_dazed: { x: 339, y: 283, w: 67, h: 78, ax: 37, ay: 78 }, front_hurt: { x: 339, y: 283, w: 67, h: 78, ax: 37, ay: 78 }, front_right: { x: 103, y: 283, w: 78, h: 79, ax: 30, ay: 79 } } },
      orca: { frames: { front_0: { x: 418, y: 199, w: 99, h: 80, ax: 48, ay: 80 }, front_1: { x: 2, y: 283, w: 99, h: 80, ax: 48, ay: 80, top: 1 }, front_row: { x: 316, y: 109, w: 98, h: 84, ax: 43, ay: 84 }, front_strand: { x: 131, y: 442, w: 98, h: 65, ax: 56, ay: 65 }, front_hurt: { x: 319, y: 199, w: 97, h: 81, ax: 47, ay: 81 } } },
      falcon: { frames: { front_0: { x: 174, y: 365, w: 51, h: 74, ax: 24, ay: 74 }, front_perch: { x: 174, y: 365, w: 51, h: 74, ax: 24, ay: 74 }, front_quartz: { x: 174, y: 365, w: 51, h: 74, ax: 24, ay: 74 }, front_1: { x: 227, y: 365, w: 51, h: 74, ax: 24, ay: 74, top: 1 }, front_fly: { x: 280, y: 365, w: 79, h: 69, ax: 42, ay: 69 }, front_dive: { x: 231, y: 442, w: 66, h: 65, ax: 19, ay: 65 }, front_blind: { x: 364, y: 442, w: 75, h: 62, ax: 37, ay: 62 }, front_hurt: { x: 364, y: 442, w: 75, h: 62, ax: 37, ay: 62 } } },
      usher: { frames: { front_0: { x: 437, y: 509, w: 42, h: 48, ax: 25, ay: 48 }, front_1: { x: 481, y: 509, w: 52, h: 47, ax: 20, ay: 47 }, front_tell: { x: 381, y: 509, w: 54, h: 49, ax: 27, ay: 49 }, front_hurt: { x: 535, y: 509, w: 48, h: 47, ax: 23, ay: 47 } } },
      bard: { frames: { front_sing: { x: 2, y: 109, w: 78, h: 88, ax: 29, ay: 88 }, front_0: { x: 2, y: 109, w: 78, h: 88, ax: 29, ay: 88 }, front_1: { x: 2, y: 109, w: 78, h: 88, ax: 29, ay: 89 }, front_tell: { x: 438, y: 2, w: 96, h: 91, ax: 55, ay: 91 }, front_dazed: { x: 237, y: 109, w: 77, h: 85, ax: 38, ay: 85 }, front_hurt: { x: 183, y: 283, w: 74, h: 79, ax: 43, ay: 79 } } },
      weaver: { frames: { front_face_0: { x: 328, y: 2, w: 108, h: 93, ax: 46, ay: 93 }, front_0: { x: 328, y: 2, w: 108, h: 93, ax: 46, ay: 93 }, front_face_1: { x: 2, y: 2, w: 109, h: 105, ax: 51, ay: 105 }, front_1: { x: 2, y: 2, w: 109, h: 105, ax: 51, ay: 105 }, front_face_open: { x: 113, y: 2, w: 108, h: 100, ax: 52, ay: 100 }, front_face_hurt: { x: 113, y: 2, w: 108, h: 100, ax: 52, ay: 100 }, front_hurt: { x: 113, y: 2, w: 108, h: 100, ax: 52, ay: 100 }, front_hand: { x: 223, y: 2, w: 103, h: 94, ax: 31, ay: 94 } } },
      hallu: { frames: { front_0: { x: 416, y: 109, w: 52, h: 84, ax: 33, ay: 84 }, front_1: { x: 470, y: 109, w: 52, h: 84, ax: 33, ay: 84, top: 1 }, front_2: { x: 2, y: 365, w: 81, h: 75, ax: 50, ay: 75 }, front_point: { x: 2, y: 365, w: 81, h: 75, ax: 50, ay: 75 }, front_3: { x: 85, y: 365, w: 87, h: 74, ax: 41, ay: 74 }, front_bow: { x: 85, y: 365, w: 87, h: 74, ax: 41, ay: 74 }, front_4: { x: 173, y: 109, w: 62, h: 86, ax: 24, ay: 86 }, front_hurt: { x: 173, y: 109, w: 62, h: 86, ax: 24, ay: 86 } } },
      copilot: { frames: { front_side_neon: { x: 249, y: 509, w: 130, h: 52, ax: 74, ay: 52 }, front_0: { x: 249, y: 509, w: 130, h: 52, ax: 74, ay: 52 }, front_side_neon_1: { x: 361, y: 365, w: 125, h: 66, ax: 71, ay: 66 }, front_1: { x: 361, y: 365, w: 125, h: 66, ax: 71, ay: 66 }, front_side_honk: { x: 2, y: 509, w: 144, h: 59, ax: 76, ay: 59 }, front_side_rust: { x: 2, y: 442, w: 127, h: 65, ax: 52, ay: 65 }, front_hurt: { x: 2, y: 442, w: 127, h: 65, ax: 52, ay: 65 } } },
    },
  },
  'frontier-foes': {
    url: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-folk-frontier-foes/sprite-f1db2cb1.png',
    sha256: 'f1db2cb198e6c7afb1129b5217ab255717750090f74e6cd1f89aa4051bd1c9fb',
    w: 317,
    h: 291,
    families: {
      stonebird: { frames: { front_perch: { x: 238, y: 185, w: 28, h: 36, ax: 14, ay: 36 }, front_0: { x: 238, y: 185, w: 28, h: 36, ax: 14, ay: 36 }, front_fly: { x: 164, y: 224, w: 45, h: 33, ax: 24, ay: 33 }, front_fly_0: { x: 164, y: 224, w: 45, h: 33, ax: 24, ay: 33 }, front_1: { x: 164, y: 224, w: 45, h: 33, ax: 24, ay: 33 }, front_fly_1: { x: 2, y: 104, w: 42, h: 39, ax: 22, ay: 39 }, front_dive: { x: 2, y: 104, w: 42, h: 39, ax: 22, ay: 39 }, front_hurt: { x: 2, y: 224, w: 42, h: 34, ax: 23, ay: 34 } } },
      draug: { frames: { front_0: { x: 243, y: 56, w: 31, h: 42, ax: 19, ay: 42 }, front_1: { x: 126, y: 185, w: 42, h: 36, ax: 26, ay: 36 }, front_tell: { x: 57, y: 56, w: 41, h: 46, ax: 19, ay: 46 }, front_hurt: { x: 46, y: 104, w: 41, h: 39, ax: 16, ay: 39 } } },
      nokk: { frames: { front_eyes: { x: 37, y: 260, w: 48, h: 25, ax: 24, ay: 25 }, front_0: { x: 194, y: 56, w: 47, h: 42, ax: 20, ay: 42 }, front_risen: { x: 194, y: 56, w: 47, h: 42, ax: 20, ay: 42 }, front_1: { x: 139, y: 56, w: 53, h: 42, ax: 15, ay: 42 }, front_tell: { x: 139, y: 56, w: 53, h: 42, ax: 15, ay: 42 }, front_hurt: { x: 230, y: 2, w: 47, h: 48, ax: 31, ay: 48 } } },
      grazer: { frames: { front_0: { x: 2, y: 56, w: 53, h: 46, ax: 25, ay: 46 }, front_1: { x: 174, y: 2, w: 54, h: 49, ax: 27, ay: 49 }, front_angrya: { x: 58, y: 2, w: 56, h: 50, ax: 23, ay: 50 }, front_angryb: { x: 116, y: 2, w: 56, h: 50, ax: 23, ay: 50, top: 1 }, front_hurt: { x: 2, y: 2, w: 54, h: 52, ax: 32, ay: 52 } } },
      cactus: { frames: { front_0: { x: 39, y: 145, w: 34, h: 38, ax: 15, ay: 38 }, front_walk_0: { x: 39, y: 145, w: 34, h: 38, ax: 15, ay: 38 }, front_1: { x: 2, y: 145, w: 35, h: 38, ax: 18, ay: 38 }, front_walk_1: { x: 2, y: 145, w: 35, h: 38, ax: 18, ay: 38 }, front_tell: { x: 231, y: 104, w: 41, h: 38, ax: 20, ay: 38 }, front_hurt: { x: 207, y: 185, w: 29, h: 36, ax: 12, ay: 36 } } },
      mower: { frames: { front_0: { x: 129, y: 224, w: 33, h: 34, ax: 13, ay: 34 }, front_1: { x: 170, y: 185, w: 35, h: 36, ax: 13, ay: 36 }, front_tell: { x: 249, y: 224, w: 35, h: 30, ax: 24, ay: 30 }, front_hurt: { x: 2, y: 260, w: 33, h: 29, ax: 8, ay: 29 } } },
      flamingo: { frames: { front_0: { x: 137, y: 145, w: 27, h: 38, ax: 12, ay: 38 }, front_calm: { x: 137, y: 145, w: 27, h: 38, ax: 12, ay: 38 }, front_1: { x: 107, y: 145, w: 28, h: 38, ax: 12, ay: 38 }, front_tell: { x: 268, y: 185, w: 39, h: 35, ax: 24, ay: 35 }, front_hurt: { x: 274, y: 104, w: 36, h: 38, ax: 14, ay: 38 } } },
      mailbox: { frames: { front_0: { x: 75, y: 145, w: 30, h: 38, ax: 16, ay: 38 }, front_calm: { x: 75, y: 145, w: 30, h: 38, ax: 16, ay: 38 }, front_1: { x: 44, y: 185, w: 33, h: 37, ax: 23, ay: 37 }, front_tell: { x: 276, y: 56, w: 35, h: 40, ax: 23, ay: 40 }, front_hurt: { x: 89, y: 104, w: 35, h: 39, ax: 16, ay: 39 } } },
      beetle: { frames: { front_0: { x: 46, y: 224, w: 41, h: 34, ax: 17, ay: 34 }, front_1: { x: 79, y: 185, w: 45, h: 36, ax: 22, ay: 36 }, front_flip: { x: 275, y: 145, w: 40, h: 37, ax: 17, ay: 37 }, front_hurt: { x: 100, y: 56, w: 37, h: 43, ax: 20, ay: 43 } } },
      orehopper: { frames: { front_0: { x: 89, y: 224, w: 38, h: 34, ax: 15, ay: 34 }, front_tell: { x: 211, y: 224, w: 36, h: 31, ax: 17, ay: 31 }, front_1: { x: 2, y: 185, w: 40, h: 37, ax: 32, ay: 37 }, front_hurt: { x: 126, y: 104, w: 35, h: 39, ax: 18, ay: 39 } } },
      dj_mixer: { frames: { front_0: { x: 249, y: 145, w: 24, h: 38, ax: 15, ay: 38 }, front_1: { x: 222, y: 145, w: 25, h: 38, ax: 16, ay: 38 } } },
      dj_records: { frames: { front_0: { x: 166, y: 145, w: 26, h: 38, ax: 16, ay: 38 }, front_2: { x: 166, y: 145, w: 26, h: 38, ax: 16, ay: 38 }, front_1: { x: 194, y: 145, w: 26, h: 38, ax: 16, ay: 38, top: 1 } } },
      tubeblower: { frames: { front_0: { x: 163, y: 104, w: 32, h: 39, ax: 19, ay: 39 }, front_1: { x: 197, y: 104, w: 32, h: 39, ax: 19, ay: 39, top: 1 } } },
    },
  },
  'monsters-wild': {
    url: 'https://media.fixer.ink/art/neon-shrine/neon-shrine-folk-monsters-wild/sprite-9789c255.png',
    sha256: '9789c255a1a247677995bbc13622e6778d10f59832b3ba92eb258df8ca3bd6a6',
    w: 405,
    h: 393,
    families: {
      crab: { frames: { front_0: { x: 245, y: 203, w: 43, h: 38, ax: 20, ay: 38 }, front_1: { x: 188, y: 283, w: 52, h: 36, ax: 30, ay: 36 }, front_tell: { x: 305, y: 243, w: 56, h: 37, ax: 37, ay: 37 }, front_hurt: { x: 309, y: 70, w: 48, h: 43, ax: 30, ay: 43 } } },
      wisp: { frames: { front_0: { x: 206, y: 243, w: 34, h: 38, ax: 17, ay: 38 }, front_1: { x: 150, y: 283, w: 36, h: 37, ax: 16, ay: 37 }, front_tell: { x: 78, y: 117, w: 41, h: 41, ax: 21, ay: 41 }, front_hurt: { x: 334, y: 283, w: 35, h: 36, ax: 16, ay: 36 } } },
      wraith: { frames: { front_0: { x: 41, y: 161, w: 27, h: 40, ax: 15, ay: 40 }, front_1: { x: 41, y: 359, w: 38, h: 30, ax: 22, ay: 30 }, front_tell: { x: 290, y: 283, w: 42, h: 36, ax: 27, ay: 36 }, front_hurt: { x: 164, y: 117, w: 35, h: 41, ax: 14, ay: 41 } } },
      boar: { frames: { front_0: { x: 253, y: 117, w: 46, h: 40, ax: 26, ay: 40 }, front_1: { x: 56, y: 283, w: 47, h: 37, ax: 21, ay: 37 }, front_tell: { x: 2, y: 203, w: 49, h: 38, ax: 17, ay: 38 }, front_hurt: { x: 121, y: 117, w: 41, h: 41, ax: 22, ay: 41 } } },
      toad: { frames: { front_0: { x: 328, y: 161, w: 50, h: 38, ax: 25, ay: 38 }, front_1: { x: 246, y: 70, w: 61, h: 43, ax: 46, ay: 43 }, front_tell: { x: 180, y: 70, w: 64, h: 43, ax: 37, ay: 43 }, front_hurt: { x: 266, y: 161, w: 60, h: 38, ax: 36, ay: 38 } } },
      glitch: { frames: { front_0: { x: 167, y: 243, w: 37, h: 38, ax: 21, ay: 38 }, front_1: { x: 87, y: 243, w: 38, h: 38, ax: 22, ay: 38 }, front_tell: { x: 49, y: 322, w: 44, h: 35, ax: 29, ay: 35 }, front_hurt: { x: 230, y: 161, w: 34, h: 39, ax: 13, ay: 39 } } },
      coil: { frames: { front_0: { x: 2, y: 161, w: 37, h: 40, ax: 16, ay: 40 }, front_1: { x: 290, y: 203, w: 42, h: 38, ax: 18, ay: 38 }, front_tell: { x: 342, y: 117, w: 38, h: 40, ax: 22, ay: 40 }, front_hurt: { x: 334, y: 203, w: 42, h: 38, ax: 21, ay: 38 } } },
      trollkin: { frames: { front_0: { x: 217, y: 2, w: 61, h: 45, ax: 27, ay: 45 }, front_1: { x: 106, y: 2, w: 65, h: 54, ax: 39, ay: 54 }, front_tell: { x: 2, y: 2, w: 48, h: 66, ax: 31, ay: 66 }, front_hurt: { x: 52, y: 2, w: 52, h: 55, ax: 22, ay: 55 } } },
      tusse: { frames: { front_0: { x: 298, y: 322, w: 41, h: 33, ax: 20, ay: 33 }, front_1: { x: 70, y: 161, w: 24, h: 40, ax: 12, ay: 40 }, front_tell: { x: 301, y: 117, w: 39, h: 40, ax: 22, ay: 40 }, front_hurt: { x: 371, y: 283, w: 32, h: 36, ax: 13, ay: 36 } } },
      skater: { frames: { front_0: { x: 261, y: 322, w: 35, h: 34, ax: 19, ay: 34 }, front_1: { x: 81, y: 359, w: 35, h: 29, ax: 4, ay: 29 }, front_tell: { x: 2, y: 359, w: 37, h: 32, ax: 17, ay: 32 }, front_hurt: { x: 95, y: 322, w: 39, h: 35, ax: 21, ay: 35 } } },
      burstcap: { frames: { front_0: { x: 45, y: 243, w: 40, h: 38, ax: 20, ay: 38 }, front_1: { x: 188, y: 161, w: 40, h: 39, ax: 18, ay: 39 }, front_tell: { x: 359, y: 70, w: 42, h: 43, ax: 20, ay: 43 }, front_hurt: { x: 221, y: 322, w: 38, h: 34, ax: 15, ay: 34 } } },
      puffball: { frames: { front_0: { x: 2, y: 243, w: 41, h: 38, ax: 21, ay: 38 }, front_1: { x: 50, y: 70, w: 44, h: 45, ax: 21, ay: 45 }, front_tell: { x: 173, y: 2, w: 42, h: 50, ax: 21, ay: 50 }, front_hurt: { x: 105, y: 283, w: 43, h: 37, ax: 21, ay: 37 } } },
      burrower: { frames: { front_0: { x: 118, y: 359, w: 49, h: 25, ax: 23, ay: 25 }, front_1: { x: 96, y: 70, w: 42, h: 45, ax: 21, ay: 45 }, front_tell: { x: 103, y: 203, w: 46, h: 38, ax: 21, ay: 38 }, front_hurt: { x: 140, y: 70, w: 38, h: 44, ax: 16, ay: 44 } } },
      oremimic: { frames: { front_0: { x: 341, y: 322, w: 35, h: 33, ax: 17, ay: 33 }, front_1: { x: 2, y: 70, w: 46, h: 45, ax: 23, ay: 45 }, front_tell: { x: 336, y: 2, w: 47, h: 45, ax: 19, ay: 45 }, front_hurt: { x: 2, y: 117, w: 46, h: 42, ax: 32, ay: 42 } } },
      floater: { frames: { front_0: { x: 274, y: 243, w: 29, h: 38, ax: 14, ay: 38 }, front_1: { x: 50, y: 117, w: 26, h: 42, ax: 12, ay: 42 }, front_tell: { x: 53, y: 203, w: 48, h: 38, ax: 23, ay: 38 }, front_hurt: { x: 136, y: 322, w: 34, h: 35, ax: 15, ay: 35 } } },
      heckler: { frames: { front_0: { x: 127, y: 243, w: 38, h: 38, ax: 21, ay: 38 }, front_1: { x: 242, y: 283, w: 46, h: 36, ax: 27, ay: 36 }, front_tell: { x: 201, y: 117, w: 50, h: 40, ax: 15, ay: 40 }, front_hurt: { x: 151, y: 203, w: 45, h: 38, ax: 29, ay: 38 } } },
      crawler: { frames: { front_0: { x: 172, y: 322, w: 47, h: 34, ax: 25, ay: 34 }, front_1: { x: 2, y: 283, w: 52, h: 37, ax: 28, ay: 37 }, front_tell: { x: 280, y: 2, w: 54, h: 45, ax: 42, ay: 45 }, front_hurt: { x: 96, y: 161, w: 46, h: 39, ax: 26, ay: 39 } } },
      swooper: { frames: { front_0: { x: 242, y: 243, w: 30, h: 38, ax: 15, ay: 38 }, front_1: { x: 198, y: 203, w: 45, h: 38, ax: 22, ay: 38 }, front_tell: { x: 144, y: 161, w: 42, h: 39, ax: 12, ay: 39 }, front_hurt: { x: 2, y: 322, w: 45, h: 35, ax: 19, ay: 35 } } },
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

/** Aliases from legacy frontier reskin prefixes to canonical Nano Banana 3 pack families. */
const FAM_ALIAS: Record<string, string> = {
  mowermob: 'mower',
  flamingomob: 'flamingo',
  mailboxmob: 'mailbox',
  timberbeetle: 'beetle',
}

/** Pack id and family definition for a sprite family, or null when no pack owns it. */
export function folkPackEntry(famId: string): { packId: string; famId: string; fam: FolkPackFamily } | null {
  if (!familyToPack.size) return null
  const canon = FAM_ALIAS[famId] ?? famId
  const packId = familyToPack.get(canon)
  if (!packId) return null
  const fam = FOLK_PACKS[packId]?.families[canon]
  return fam ? { packId, famId: canon, fam } : null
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

/**
 * Determine every external PNG folk/boss/monster pack needed by a map so maps like `overworld` (`dairymaid`),
 * `wildwood` (`foreman`), `unionhall` (`foreman`, `tubeblower`), dungeons, and realm lands always preload their
 * 16-bit PNGs before drawing.
 */
export function folkPacksForMap(def: MapDef): string[] {
  const need = new Set<string>()
  const addFam = (fam: string | undefined) => {
    if (!fam) return
    const p = familyToPack.get(fam)
    if (p) need.add(p)
  }
  if (def.away || def.realm) {
    if (FOLK_PACKS['frontier-folk']) need.add('frontier-folk')
    if (FOLK_PACKS['frontier-foes']) need.add('frontier-foes')
    if (FOLK_PACKS['monsters-wild']) need.add('monsters-wild')
  }
  if (def.resume || def.id === 'balance' || def.id === 'supply' || def.id.startsWith('store') || def.kind === 'dungeon') {
    if (FOLK_PACKS['bosses-weights']) need.add('bosses-weights')
    if (FOLK_PACKS['bosses-frontier']) need.add('bosses-frontier')
    if (FOLK_PACKS['monsters-wild']) need.add('monsters-wild')
  }
  if (def.kind === 'side') {
    if (FOLK_PACKS['bosses-frontier']) need.add('bosses-frontier')
    if (FOLK_PACKS['monsters-wild']) need.add('monsters-wild')
  }
  for (const m of Object.values(def.marks)) {
    const ent = m.ent
    if (ent.t === 'npc') addFam(ent.look)
    else if (ent.t === 'enemy') {
      addFam(ent.kind)
      if (ent.once === 'lateshow.usher') addFam('usher')
      if (ent.kind === 'maximizer') addFam('maxi')
      else if (ent.kind === 'sycophant') addFam('syco')
      else if (ent.kind === 'blackbox') addFam('box')
      else if (ent.kind === 'hallucinator') addFam('hallu')
    } else if (ent.t === 'exit') {
      if (ent.look === 'booth') {
        addFam('dj_mixer')
        addFam('dj_records')
      }
    }
  }
  return [...need]
}
