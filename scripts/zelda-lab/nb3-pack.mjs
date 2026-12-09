#!/usr/bin/env node
/**
 * nb3-pack.mjs — Packs Nano Banana 3 (gemini-nano-banana-3) 2×2 sprite sheets into Neon Shrine's
 * external 16-bit PNG folk/boss/monster packs (`bosses-frontier`, `frontier-foes`, `monsters-wild`)
 * pinned in `themes/zelda/render/iso/folkPack.ts`, plus downscales 16:9 side-view backdrops.
 *
 * Usage:
 *   node scripts/zelda-lab/nb3-pack.mjs --src <nb3-sheets-dir> [--pack all|bosses-frontier|frontier-foes|monsters-wild|backdrops] [--out <dir>] [--upload]
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, '../..')

const argv = process.argv.slice(2)
const take = (k, def) => {
  const i = argv.indexOf(k)
  if (i < 0) return def
  const v = argv[i + 1]
  argv.splice(i, 2)
  return v
}
const has = (k) => {
  const i = argv.indexOf(k)
  if (i < 0) return false
  argv.splice(i, 1)
  return true
}

const PACK_ARG = take('--pack', 'all')
const OUT_DIR = resolve(take('--out', join(REPO, 'tmp/nb3-packs')))
const SRC_ROOT = resolve(take('--src', '/home/petter/.gemini/antigravity-cli/brain/be0f7bd7-5f04-4f23-9ec6-105feecf5749/scratch/nb3-sheets'))
const DO_UPLOAD = has('--upload')

const SPEC = {
  'bosses-frontier': {
    slug: 'neon-shrine-folk-bosses-frontier',
    items: [
      {
        fam: 'grok',
        sheet: join(SRC_ROOT, 'bosses/grok.png'),
        targetH: 76,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.82, 1.0] },
          { q: 1, keys: ['front_roll', 'front_ram'], anchorBand: [0.80, 1.0] },
          { q: 2, keys: ['front_drill'], anchorBand: [0.82, 1.0] },
          { q: 3, keys: ['front_dazed', 'front_hurt'], anchorBand: [0.78, 1.0] },
        ],
      },
      {
        fam: 'phi',
        sheet: join(SRC_ROOT, 'bosses/phi.png'),
        targetH: 56,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.65, 0.95] },
          { q: 1, keys: ['front_1'], anchorBand: [0.65, 0.95] },
          { q: 2, keys: ['front_lit'], anchorBand: [0.65, 0.95] },
          { q: 3, keys: ['front_eat', 'front_hurt'], anchorBand: [0.65, 0.95] },
        ],
      },
      {
        fam: 'mixtral',
        sheet: join(SRC_ROOT, 'bosses/mixtral.png'),
        targetH: 82,
        quads: [
          { q: 0, keys: ['front_0', 'front_middle'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_left'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_dazed', 'front_hurt'], anchorBand: [0.84, 1.0] },
          { q: 3, keys: ['front_right'], anchorBand: [0.86, 1.0] },
        ],
      },
      {
        fam: 'orca',
        sheet: join(SRC_ROOT, 'bosses/orca.png'),
        targetH: 80,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.82, 1.0] },
          { q: 1, keys: ['front_row'], anchorBand: [0.80, 1.0] },
          { q: 2, keys: ['front_strand'], anchorBand: [0.80, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.80, 1.0] },
        ],
      },
      {
        fam: 'falcon',
        sheet: join(SRC_ROOT, 'bosses/falcon.png'),
        targetH: 74,
        quads: [
          { q: 0, keys: ['front_0', 'front_perch', 'front_quartz'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_fly'], anchorBand: [0.75, 0.98] },
          { q: 2, keys: ['front_dive'], anchorBand: [0.75, 0.98] },
          { q: 3, keys: ['front_blind', 'front_hurt'], anchorBand: [0.75, 0.98] },
        ],
      },
      {
        fam: 'usher',
        sheet: join(SRC_ROOT, 'bosses/usher.png'),
        targetH: 48,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.88, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.88, 1.0] },
          { q: 2, keys: ['front_tell'], anchorBand: [0.88, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.86, 1.0] },
        ],
      },
      {
        fam: 'bard',
        sheet: join(SRC_ROOT, 'bosses/bard.png'),
        targetH: 88,
        quads: [
          { q: 0, keys: ['front_sing', 'front_0'], bob: 'float', bobKey: 'front_1', anchorBand: [0.75, 0.98] },
          { q: 1, keys: ['front_tell'], anchorBand: [0.75, 0.98] },
          { q: 2, keys: ['front_dazed'], anchorBand: [0.75, 0.98] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.75, 0.98] },
        ],
      },
      {
        fam: 'weaver',
        sheet: join(SRC_ROOT, 'bosses/weaver.png'),
        targetH: 94,
        quads: [
          { q: 0, keys: ['front_face_0', 'front_0'], anchorBand: [0.60, 0.95] },
          { q: 1, keys: ['front_face_1', 'front_1'], anchorBand: [0.60, 0.95] },
          { q: 2, keys: ['front_face_open', 'front_hurt'], anchorBand: [0.60, 0.95] },
          { q: 3, keys: ['front_hand'], anchorBand: [0.75, 1.0] },
        ],
      },
      {
        fam: 'hallu',
        sheet: join(SRC_ROOT, 'bosses/hallu.png'),
        targetH: 84,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_2', 'front_point'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_3', 'front_bow'], anchorBand: [0.86, 1.0] },
          { q: 3, keys: ['front_4', 'front_hurt'], anchorBand: [0.84, 1.0] },
        ],
      },
      {
        fam: 'copilot',
        sheet: join(SRC_ROOT, 'bosses/copilot.png'),
        targetH: 56,
        quads: [
          { q: 0, keys: ['front_side_neon', 'front_0'], anchorBand: [0.84, 1.0] },
          { q: 1, keys: ['front_side_neon_1', 'front_1'], anchorBand: [0.84, 1.0] },
          { q: 2, keys: ['front_side_honk'], anchorBand: [0.84, 1.0] },
          { q: 3, keys: ['front_side_rust', 'front_hurt'], anchorBand: [0.84, 1.0] },
        ],
      },
    ],
  },
  'frontier-foes': {
    slug: 'neon-shrine-folk-frontier-foes',
    items: [
      {
        fam: 'stonebird',
        sheet: join(SRC_ROOT, 'frontier/stonebird.png'),
        targetH: 36,
        quads: [
          { q: 0, keys: ['front_perch', 'front_0'], anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_fly', 'front_fly_0', 'front_1'], anchorBand: [0.72, 0.98] },
          { q: 2, keys: ['front_fly_1', 'front_dive'], anchorBand: [0.72, 0.98] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.80, 1.0] },
        ],
      },
      {
        fam: 'draug',
        sheet: join(SRC_ROOT, 'frontier/draug.png'),
        targetH: 42,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_tell'], anchorBand: [0.86, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.84, 1.0] },
        ],
      },
      {
        fam: 'nokk',
        sheet: join(SRC_ROOT, 'frontier/nokk.png'),
        targetH: 36,
        quads: [
          { q: 0, keys: ['front_eyes'], anchorBand: [0.65, 1.0] },
          { q: 1, keys: ['front_0', 'front_risen'], anchorBand: [0.84, 1.0] },
          { q: 2, keys: ['front_1', 'front_tell'], anchorBand: [0.84, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.82, 1.0] },
        ],
      },
      {
        fam: 'grazer',
        sheet: join(SRC_ROOT, 'frontier/grazer.png'),
        targetH: 46,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.84, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.84, 1.0] },
          { q: 2, keys: ['front_angrya'], bob: 'squash', bobKey: 'front_angryb', anchorBand: [0.84, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.82, 1.0] },
        ],
      },
      {
        fam: 'cactus',
        sheet: join(SRC_ROOT, 'frontier/cactus.png'),
        targetH: 38,
        quads: [
          { q: 0, keys: ['front_0', 'front_walk_0'], anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_1', 'front_walk_1'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_tell'], anchorBand: [0.86, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.84, 1.0] },
        ],
      },
      {
        fam: 'mower',
        sheet: join(SRC_ROOT, 'frontier/mower.png'),
        targetH: 34,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.82, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.82, 1.0] },
          { q: 2, keys: ['front_tell'], anchorBand: [0.82, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.80, 1.0] },
        ],
      },
      {
        fam: 'flamingo',
        sheet: join(SRC_ROOT, 'frontier/flamingo.png'),
        targetH: 38,
        quads: [
          { q: 0, keys: ['front_0', 'front_calm'], anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_tell'], anchorBand: [0.86, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.84, 1.0] },
        ],
      },
      {
        fam: 'mailbox',
        sheet: join(SRC_ROOT, 'frontier/mailbox.png'),
        targetH: 38,
        quads: [
          { q: 0, keys: ['front_0', 'front_calm'], anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_tell'], anchorBand: [0.86, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.84, 1.0] },
        ],
      },
      {
        fam: 'beetle',
        sheet: join(SRC_ROOT, 'frontier/beetle.png'),
        targetH: 34,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.82, 1.0] },
          { q: 1, keys: ['front_1'], anchorBand: [0.82, 1.0] },
          { q: 2, keys: ['front_flip'], anchorBand: [0.82, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.80, 1.0] },
        ],
      },
      {
        fam: 'orehopper',
        sheet: join(SRC_ROOT, 'frontier/orehopper.png'),
        targetH: 34,
        quads: [
          { q: 0, keys: ['front_0'], anchorBand: [0.84, 1.0] },
          { q: 1, keys: ['front_tell'], anchorBand: [0.84, 1.0] },
          { q: 2, keys: ['front_1'], anchorBand: [0.82, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.82, 1.0] },
        ],
      },
      {
        multiFam: true,
        sheet: join(SRC_ROOT, 'frontier/dj_folk.png'),
        quads: [
          { q: 0, fam: 'dj_mixer', targetH: 38, keys: ['front_0'], anchorBand: [0.88, 1.0] },
          { q: 1, fam: 'dj_mixer', targetH: 38, keys: ['front_1'], anchorBand: [0.88, 1.0] },
          { q: 2, fam: 'dj_records', targetH: 38, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', extraKeys: ['front_2'], anchorBand: [0.88, 1.0] },
          { q: 3, fam: 'tubeblower', targetH: 39, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.88, 1.0] },
        ],
      },
    ],
  },
  'monsters-wild': {
    slug: 'neon-shrine-folk-monsters-wild',
    items: [
      'crab', 'wisp', 'wraith', 'boar', 'toad', 'glitch', 'coil', 'trollkin', 'tusse',
      'skater', 'burstcap', 'puffball', 'burrower', 'oremimic', 'floater', 'heckler', 'crawler', 'swooper',
    ].map((fam) => ({
      fam,
      sheet: join(SRC_ROOT, `wild/${fam}.png`),
      targetH: fam === 'trollkin' ? 46 : fam === 'boar' || fam === 'wraith' || fam === 'coil' ? 40 : fam === 'tusse' || fam === 'skater' || fam === 'crawler' ? 34 : 38,
      quads: [
        { q: 0, keys: ['front_0'], anchorBand: [0.84, 1.0] },
        { q: 1, keys: ['front_1'], anchorBand: [0.84, 1.0] },
        { q: 2, keys: ['front_tell'], anchorBand: [0.84, 1.0] },
        { q: 3, keys: ['front_hurt'], anchorBand: [0.82, 1.0] },
      ],
    })),
  },
}

const PY_SCRIPT = String.raw`
import json, math, os, sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

cfg = json.loads(sys.stdin.read())
out_dir = cfg["outDir"]
pack_id = cfg["packId"]
os.makedirs(out_dir, exist_ok=True)

def find_split(rgb):
    h, w, _ = rgb.shape
    corners = np.array([rgb[2, 2], rgb[2, w-3], rgb[h-3, 2], rgb[h-3, w-3]], dtype=np.int16)
    bg = np.median(corners, axis=0)
    diff = np.abs(rgb.astype(np.int16) - bg).max(axis=2)
    r0, r1 = int(h * 0.36), int(h * 0.64)
    c0, c1 = int(w * 0.36), int(w * 0.64)
    row_max = diff[r0:r1].max(axis=1)
    col_max = diff[:, c0:c1].max(axis=0)
    rs = np.where(row_max <= row_max.min() + 4)[0] + r0
    cs = np.where(col_max <= col_max.min() + 4)[0] + c0
    return int(np.median(cs)), int(np.median(rs))

def split_quads(path):
    im = Image.open(path).convert("RGB")
    rgb = np.array(im)
    mc, mr = find_split(rgb)
    return [rgb[:mr, :mc], rgb[:mr, mc:], rgb[mr:, :mc], rgb[mr:, mc:]]

def remove_bg(qrgb, tol=14, fringe_tol=18):
    h, w, _ = qrgb.shape
    edges = np.concatenate([qrgb[0, :], qrgb[-1, :], qrgb[:, 0], qrgb[:, -1]], axis=0)
    bg = np.median(edges, axis=0).astype(np.float32)
    arr = qrgb.astype(np.float32)
    dist = np.sqrt(((arr - bg) ** 2).sum(axis=2))
    cand = dist <= tol

    bg_mask = np.zeros((h, w), dtype=bool)
    dq = deque()
    for x in range(w):
        if cand[0, x]: bg_mask[0, x] = True; dq.append((0, x))
        if cand[h-1, x]: bg_mask[h-1, x] = True; dq.append((h-1, x))
    for y in range(1, h-1):
        if cand[y, 0]: bg_mask[y, 0] = True; dq.append((y, 0))
        if cand[y, w-1]: bg_mask[y, w-1] = True; dq.append((y, w-1))
    while dq:
        y, x = dq.popleft()
        if y > 0 and not bg_mask[y-1, x] and cand[y-1, x]: bg_mask[y-1, x] = True; dq.append((y-1, x))
        if y + 1 < h and not bg_mask[y+1, x] and cand[y+1, x]: bg_mask[y+1, x] = True; dq.append((y+1, x))
        if x > 0 and not bg_mask[y, x-1] and cand[y, x-1]: bg_mask[y, x-1] = True; dq.append((y, x-1))
        if x + 1 < w and not bg_mask[y, x+1] and cand[y, x+1]: bg_mask[y, x+1] = True; dq.append((y, x+1))

    dilated = bg_mask.copy()
    dilated[1:, :] |= bg_mask[:-1, :]
    dilated[:-1, :] |= bg_mask[1:, :]
    dilated[:, 1:] |= bg_mask[:, :-1]
    dilated[:, :-1] |= bg_mask[:, 1:]
    bg_mask |= dilated & (~bg_mask) & (dist <= fringe_tol)

    fg = ~bg_mask
    # Remove tiny stray dust specks (< 0.15% of largest component) far from main body
    ys, xs = np.where(fg)
    if len(ys) == 0:
        raise RuntimeError("Empty foreground after bg removal")
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    return qrgb[y0:y1, x0:x1], fg[y0:y1, x0:x1], bg

def downsample_crisp(rgb_crop, fg_crop, scale, bg):
    sh, sw, _ = rgb_crop.shape
    tw = max(1, int(round(sw * scale)))
    th = max(1, int(round(sh * scale)))
    out = np.zeros((th, tw, 4), dtype=np.uint8)
    for ty in range(th):
        sy0 = int(math.floor(ty / scale))
        sy1 = min(sh, max(sy0 + 1, int(math.ceil((ty + 1) / scale))))
        for tx in range(tw):
            sx0 = int(math.floor(tx / scale))
            sx1 = min(sw, max(sx0 + 1, int(math.ceil((tx + 1) / scale))))
            m = fg_crop[sy0:sy1, sx0:sx1]
            if m.mean() >= 0.45:
                pts = rgb_crop[sy0:sy1, sx0:sx1][m]
                col = np.median(pts, axis=0)
                out[ty, tx, 0] = int(round(col[0]))
                out[ty, tx, 1] = int(round(col[1]))
                out[ty, tx, 2] = int(round(col[2]))
                out[ty, tx, 3] = 255
    a = out[:, :, 3] > 0
    nb = np.zeros_like(a, dtype=np.int8)
    nb[1:, :] += a[:-1, :]; nb[:-1, :] += a[1:, :]; nb[:, 1:] += a[:, :-1]; nb[:, :-1] += a[:, 1:]
    isolated = a & (nb == 0)
    if isolated.any():
        iy, ix = np.where(isolated)
        for y, x in zip(iy, ix):
            d = math.sqrt(((out[y, x, :3].astype(float) - bg) ** 2).sum())
            if d < 70:
                out[y, x] = 0
    ys, xs = np.where(out[:, :, 3] > 0)
    if len(ys) == 0:
        raise RuntimeError("Empty after downscale")
    return out[int(ys.min()):int(ys.max())+1, int(xs.min()):int(xs.max())+1]

def make_squash_bob(rgba):
    h, w, _ = rgba.shape
    out = np.zeros_like(rgba)
    cut = max(1, int(round(h * 0.78)))
    out[cut:, :] = rgba[cut:, :]
    out[1:cut+1, :] = np.where(rgba[:cut, :, 3:4] > 0, rgba[:cut, :, :], out[1:cut+1, :])
    return out

def compute_anchor(rgba, band=(0.84, 1.0)):
    h, w, _ = rgba.shape
    a = rgba[:, :, 3] > 0
    ys, xs = np.where(a)
    top = int(ys.min())
    ay = int(ys.max()) + 1
    by0 = max(0, int(math.floor(h * band[0])))
    by1 = min(h, int(math.ceil(h * band[1])))
    sub = a[by0:by1, :]
    col_counts = sub.sum(axis=0)
    cols = np.where(col_counts > 0)[0]
    if len(cols) == 0:
        ax = int(round(xs.mean()))
    else:
        wt = col_counts[cols].astype(float)
        ax = int(round((cols * wt).sum() / max(1.0, wt.sum())))
    return ax, ay, top

unique_frames = []
families = {}

for item in cfg["items"]:
    quads = split_quads(item["sheet"])
    tol = item.get("tol", 14)
    fringe_tol = item.get("fringeTol", 18)
    cleaned = [remove_bg(q, tol=tol, fringe_tol=fringe_tol) for q in quads]
    if item.get("multiFam"):
        for qspec in item["quads"]:
            qi = qspec["q"]
            fam = qspec["fam"]
            rgb_c, fg_c, bg = cleaned[qi]
            scale = qspec["targetH"] / float(rgb_c.shape[0])
            rgba = downsample_crisp(rgb_c, fg_c, scale, bg)
            ax, ay, top = compute_anchor(rgba, band=tuple(qspec.get("anchorBand", [0.86, 1.0])))
            uid = f"{fam}_{qspec['keys'][0]}"
            unique_frames.append({"uid": uid, "rgba": rgba, "ax": ax, "ay": ay, "top": top})
            fam_frames = families.setdefault(fam, {"frames": {}})["frames"]
            for k in qspec["keys"] + qspec.get("extraKeys", []):
                fam_frames[k] = {"uid": uid, "ax": ax, "ay": ay, "top": top}
            if qspec.get("bob") == "squash":
                bob_rgba = make_squash_bob(rgba)
                buid = f"{fam}_{qspec['bobKey']}"
                unique_frames.append({"uid": buid, "rgba": bob_rgba, "ax": ax, "ay": ay, "top": min(top + 1, bob_rgba.shape[0] - 1)})
                fam_frames[qspec["bobKey"]] = {"uid": buid, "ax": ax, "ay": ay, "top": min(top + 1, bob_rgba.shape[0] - 1)}
        continue

    fam = item["fam"]
    # Uniform scale per monster from max-height of idle/step (or Q0) capped so wide/tall attacks stay balanced
    ref_h = max(cleaned[0][0].shape[0], cleaned[1][0].shape[0] * 0.85)
    scale = item["targetH"] / float(ref_h)
    fam_frames = {}
    for qspec in item["quads"]:
        qi = qspec["q"]
        rgb_c, fg_c, bg = cleaned[qi]
        # Guard against wildly oversized single quadrant (e.g. Q0 tiny burrow ripple vs Q1 full wyrm)
        q_scale = scale
        if rgb_c.shape[0] * q_scale > item["targetH"] * 1.45:
            q_scale = (item["targetH"] * 1.35) / float(rgb_c.shape[0])
        elif rgb_c.shape[0] * q_scale < item["targetH"] * 0.42:
            q_scale = (item["targetH"] * 0.55) / float(rgb_c.shape[0])
        rgba = downsample_crisp(rgb_c, fg_c, q_scale, bg)
        ax, ay, top = compute_anchor(rgba, band=tuple(qspec.get("anchorBand", [0.84, 1.0])))
        uid = f"{fam}_{qspec['keys'][0]}"
        unique_frames.append({"uid": uid, "rgba": rgba, "ax": ax, "ay": ay, "top": top})
        for k in qspec["keys"]:
            fam_frames[k] = {"uid": uid, "ax": ax, "ay": ay, "top": top}
        if qspec.get("bob") == "squash":
            bob_rgba = make_squash_bob(rgba)
            buid = f"{fam}_{qspec['bobKey']}"
            unique_frames.append({"uid": buid, "rgba": bob_rgba, "ax": ax, "ay": ay, "top": min(top + 1, bob_rgba.shape[0] - 1)})
            fam_frames[qspec["bobKey"]] = {"uid": buid, "ax": ax, "ay": ay, "top": min(top + 1, bob_rgba.shape[0] - 1)}
        elif qspec.get("bob") == "float":
            fam_frames[qspec["bobKey"]] = {"uid": uid, "ax": ax, "ay": ay + 1, "top": top}
    families[fam] = {"frames": fam_frames}

PAD = 2
sorted_u = sorted(unique_frames, key=lambda u: (-u["rgba"].shape[0], -u["rgba"].shape[1]))
total_area = sum((u["rgba"].shape[0] + PAD) * (u["rgba"].shape[1] + PAD) for u in sorted_u)
target_w = max(max(u["rgba"].shape[1] + PAD * 2 for u in sorted_u), int(math.sqrt(total_area * 1.25)))
target_w = ((target_w + 15) // 16) * 16

x, y, row_h, max_x = PAD, PAD, 0, 0
placed = {}
for u in sorted_u:
    h, w, _ = u["rgba"].shape
    if x + w + PAD > target_w:
        x = PAD; y += row_h + PAD; row_h = 0
    placed[u["uid"]] = (x, y, w, h)
    max_x = max(max_x, x + w + PAD)
    x += w + PAD
    row_h = max(row_h, h)

atlas_w, atlas_h = max_x, y + row_h + PAD
atlas = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
for u in unique_frames:
    px, py, pw, ph = placed[u["uid"]]
    atlas[py:py+ph, px:px+pw] = u["rgba"]

atlas_im = Image.fromarray(atlas, "RGBA")
fg_mask_atlas = atlas[:, :, 3] > 0
if fg_mask_atlas.any():
    q_rgb = atlas_im.convert("RGB").quantize(colors=224, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert("RGB")
    q_arr = np.array(q_rgb)
    atlas_q = np.zeros_like(atlas)
    atlas_q[fg_mask_atlas, :3] = q_arr[fg_mask_atlas]
    atlas_q[fg_mask_atlas, 3] = 255
    atlas = atlas_q

atlas_path = os.path.join(out_dir, f"{pack_id}.png")
Image.fromarray(atlas, "RGBA").save(atlas_path, optimize=True, compress_level=9)

manifest_families = {}
for fam, fdata in families.items():
    out_frames = {}
    for fk, ref in fdata["frames"].items():
        px, py, pw, ph = placed[ref["uid"]]
        rec = {"x": px, "y": py, "w": pw, "h": ph, "ax": ref["ax"], "ay": ref["ay"]}
        if ref["top"] > 0:
            rec["top"] = ref["top"]
        out_frames[fk] = rec
    manifest_families[fam] = {"frames": out_frames}

scale_vis = 2 if pack_id == "bosses-frontier" else 3
cols = 4 if pack_id == "bosses-frontier" else 8
cell_w = max(u["rgba"].shape[1] for u in unique_frames) * scale_vis + 20
cell_h = max(u["rgba"].shape[0] for u in unique_frames) * scale_vis + 28
rows = math.ceil(len(unique_frames) / cols)
sheet_w, sheet_h = cols * cell_w, rows * cell_h

for mode in ("dark", "checker"):
    if mode == "dark":
        bg_im = Image.new("RGBA", (sheet_w, sheet_h), (18, 12, 32, 255))
    else:
        ck = np.zeros((sheet_h, sheet_w, 4), dtype=np.uint8)
        yy, xx = np.indices((sheet_h, sheet_w))
        sq = ((xx // 8) + (yy // 8)) % 2
        ck[sq == 0] = [205, 205, 212, 255]; ck[sq == 1] = [165, 165, 175, 255]
        bg_im = Image.fromarray(ck, "RGBA")
    draw = ImageDraw.Draw(bg_im)
    for idx, u in enumerate(unique_frames):
        r, c = idx // cols, idx % cols
        ox, oy = c * cell_w, r * cell_h
        px, py, pw, ph = placed[u["uid"]]
        im_u = Image.fromarray(atlas[py:py+ph, px:px+pw], "RGBA")
        big = im_u.resize((im_u.width * scale_vis, im_u.height * scale_vis), Image.NEAREST)
        dx = ox + (cell_w - big.width) // 2
        dy = oy + (cell_h - 20 - big.height)
        bg_im.alpha_composite(big, (dx, dy))
        fx, fy = dx + int(u["ax"] * scale_vis), dy + int(u["ay"] * scale_vis)
        draw.line([(fx - 5, fy), (fx + 5, fy)], fill=(0, 255, 180, 255), width=2)
        draw.line([(fx, fy - 5), (fx, fy + 5)], fill=(255, 60, 180, 255), width=2)
        txt_col = (240, 235, 255, 255) if mode == "dark" else (20, 15, 35, 255)
        draw.text((ox + 4, oy + cell_h - 15), f"{u['uid']} ({im_u.width}x{im_u.height})", fill=txt_col)
    bg_im.save(os.path.join(out_dir, f"{pack_id}-contact-{mode}.png"))

print(json.dumps({
    "packId": pack_id,
    "atlasPath": atlas_path,
    "w": atlas_w,
    "h": atlas_h,
    "bytes": os.path.getsize(atlas_path),
    "uniqueCount": len(unique_frames),
    "families": manifest_families,
}))
`

mkdirSync(OUT_DIR, { recursive: true })
const packsToRun = PACK_ARG === 'all' ? Object.keys(SPEC) : PACK_ARG === 'backdrops' ? [] : [PACK_ARG]
const results = {}

for (const packId of packsToRun) {
  const spec = SPEC[packId]
  if (!spec) { console.error(`Unknown pack: ${packId}`); process.exit(2) }
  for (const item of spec.items) {
    if (!existsSync(item.sheet)) { console.error(`Missing sheet: ${item.sheet}`); process.exit(1) }
  }
  const proc = spawnSync('python3', ['-c', PY_SCRIPT], {
    input: JSON.stringify({ packId, outDir: OUT_DIR, items: spec.items }),
    encoding: 'utf8',
    maxBuffer: 40 * 1024 * 1024,
  })
  if (proc.status !== 0) {
    console.error(`Python packer failed for ${packId}:\n${proc.stderr}`)
    process.exit(proc.status ?? 1)
  }
  const res = JSON.parse(proc.stdout.trim())
  const buf = readFileSync(res.atlasPath)
  res.sha256 = createHash('sha256').update(buf).digest('hex')
  res.slug = spec.slug
  const frameCount = Object.values(res.families).reduce((n, f) => n + Object.keys(f.frames).length, 0)
  console.log(`${packId}: ${res.w}x${res.h} (${(res.bytes / 1024).toFixed(1)} KB), ${Object.keys(res.families).length} families, ${res.uniqueCount} unique -> ${frameCount} frames, sha256=${res.sha256.slice(0, 12)}...`)

  if (DO_UPLOAD) {
    const out = execFileSync('fixerart', ['put', res.atlasPath, '--game', 'neon-shrine', '--asset', spec.slug, '--role', 'sprite', '--pixel'], { encoding: 'utf8' })
    const m = out.match(/https:\/\/media\.fixer\.ink\/\S+/)
    if (!m) { console.error(`Could not parse URL:\n${out}`); process.exit(1) }
    res.url = m[0]
    console.log(`  uploaded: ${res.url}`)
  }
  writeFileSync(join(OUT_DIR, `${packId}.manifest.json`), JSON.stringify(res, null, 2))
  results[packId] = res
}

if (PACK_ARG === 'all' || PACK_ARG === 'backdrops') {
  const bdResults = {}
  for (const [id, slug] of [['weaver', 'neon-shrine-backdrop-weaver'], ['actsky', 'neon-shrine-backdrop-actsky']]) {
    const src = join(SRC_ROOT, `backdrops/${id}.png`)
    if (!existsSync(src)) continue
    const dst = join(OUT_DIR, `backdrop-${id}.png`)
    execFileSync('python3', ['-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
# Downscale cleanly to 384x216 matching existing Neon Shrine side-view backdrops (EPX'd to 768x432 at runtime)
small = im.resize((384, 216), Image.Resampling.BOX)
q = small.quantize(colors=96, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGB')
q.save(sys.argv[2], 'PNG', optimize=True, compress_level=9)
`, src, dst])
    const bytes = readFileSync(dst)
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const rec = { id, slug, path: dst, bytes: bytes.length, sha256 }
    if (DO_UPLOAD) {
      const out = execFileSync('fixerart', ['put', dst, '--game', 'neon-shrine', '--asset', slug, '--role', 'picture', '--pixel'], { encoding: 'utf8' })
      const m = out.match(/https:\/\/media\.fixer\.ink\/\S+/)
      if (!m) throw new Error(`Could not parse URL:\n${out}`)
      rec.url = m[0]
      console.log(`backdrop-${id}: ${(bytes.length / 1024).toFixed(1)} KB -> ${rec.url}`)
    } else {
      console.log(`backdrop-${id}: ${(bytes.length / 1024).toFixed(1)} KB, sha256=${sha256.slice(0, 12)}...`)
    }
    bdResults[id] = rec
  }
  writeFileSync(join(OUT_DIR, 'backdrops.manifest.json'), JSON.stringify(bdResults, null, 2))
}

if (Object.keys(results).length) {
  writeFileSync(join(OUT_DIR, 'all-manifests.json'), JSON.stringify(results, null, 2))
}
