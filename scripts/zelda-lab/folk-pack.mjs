#!/usr/bin/env node
/**
 * Reusable packer for Neon Shrine's external isometric boss & frontier folk PNG packs (`FOLK_PACKS` in
 * `themes/zelda/render/iso/folkPack.ts`).
 *
 * Cuts 2×2 source sprite sheets via Python 3 (Pillow + numpy):
 *  - Dynamically detects the cleanest horizontal/vertical background gutter (no hardcoded mid-split clipping).
 *  - Flood-fills flat dark background from quadrant borders with optional outer glow-halo peel (e.g. `tubeblower`
 *    cyan neon bloom), preserving dark outlines and interior reflections.
 *  - Downscales cleanly via foreground-only block averaging (zero background-color bleed into edge pixels!) and
 *    hard binary alpha (`cov >= 0.48`), keeping uniform pixel scale across all 4 poses of each boss.
 *  - Computes foot-contact `ax`/`ay` (using each sprite's lower foot band, with explicit body-center weighting for
 *    wide side props like sleds, lanterns, and tails) and `top` (first opaque row for health bars).
 *  - Packs frames with 2px padding into compact RGBA PNGs (`bosses-weights.png`, `frontier-folk.png`), generates
 *    dark + light-checkerboard visual inspection contact sheets with foot-anchor crosshairs, and optionally uploads
 *    via `fixerart put` and pins into `themes/zelda/render/iso/folkPack.ts`.
 *
 * Usage:
 *   node scripts/zelda-lab/folk-pack.mjs [--pack bosses-weights|frontier-folk|all] [--out <dir>] [--upload]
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
const OUT_DIR = resolve(take('--out', join(REPO, 'tmp/folk-packs')))
const DO_UPLOAD = has('--upload')

const DEFAULT_SCRATCH = '/home/petter/.gemini/antigravity/brain/1631ce8f-7303-4a7d-8c62-4f162c710b82/scratch'
const SRC_ROOT = resolve(take('--src', DEFAULT_SCRATCH))

/**
 * Pack specifications.
 * Each entry defines source 2×2 sheets, per-quadrant mappings, target heights (at 2× classic density),
 * optional horizontal flip (`flipH`: aligns lower-right source NPCs to lower-left `front_0` matching Act 1),
 * optional glow peel (`cyanHalo` / `magentaHalo`), and `bob` mode (`squash`: 1px upper-body step bounce with
 * planted feet; `float`: 1px upward hover via `ay + 1` reusing the same atlas rect).
 */
const SPEC = {
  'bosses-weights': {
    slug: 'neon-shrine-folk-bosses-weights',
    items: [
      {
        fam: 'maxi',
        sheet: join(SRC_ROOT, 'assets/codex/iso-boss-maximizer.png'),
        targetH: 98,
        tol: 10,
        fringeTol: 13,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.80, 0.96] },
          { q: 1, keys: ['front_reach'], anchorBand: [0.80, 0.96] },
          { q: 2, keys: ['front_ask'], anchorBand: [0.80, 0.96] },
          { q: 3, keys: ['front_hurt', 'front_down'], anchorBand: [0.76, 0.94] },
        ],
      },
      {
        fam: 'parrot',
        sheet: join(SRC_ROOT, 'assets/codex/iso-boss-parrot.png'),
        targetH: 84,
        tol: 10,
        fringeTol: 13,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.88, 1.0] },
          { q: 1, keys: ['front_tell'], anchorBand: [0.88, 1.0] },
          { q: 2, keys: ['front_think'], anchorBand: [0.88, 1.0] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.86, 1.0] },
        ],
      },
      {
        fam: 'syco',
        sheet: join(SRC_ROOT, 'nb-benchmark/nb-pro-sycophant.png'),
        targetH: 84,
        tol: 12,
        fringeTol: 15,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'float', bobKey: 'front_1', anchorBand: [0.45, 0.85] },
          { q: 1, keys: ['front_offer'], anchorBand: [0.10, 0.45], anchorXBias: 0.62 },
          { q: 2, keys: ['front_slip', 'front_true'], anchorBand: [0.55, 0.92] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.50, 0.88] },
        ],
      },
      {
        fam: 'golem',
        sheet: join(SRC_ROOT, 'stage2-art/iso-boss-golem.png'),
        targetH: 84,
        tol: 8,
        fringeTol: 10,
        sizes: [
          { prefix: 'm', targetH: 84 },
          { prefix: 'l', targetH: 112 },
        ],
        quads: [
          { q: 0, keys: ['0'], anchorBand: [0.82, 0.98] },
          { q: 1, keys: ['tell', 'pull', 'spit_tell', 'spit'], anchorBand: [0.82, 0.98] },
          { q: 2, keys: ['choke'], anchorBand: [0.82, 0.98] },
          { q: 3, keys: ['hurt'], anchorBand: [0.80, 0.96] },
        ],
      },
      {
        fam: 'box',
        sheet: join(SRC_ROOT, 'stage2-art/iso-boss-blackbox.png'),
        targetH: 80,
        tol: 8,
        fringeTol: 10,
        quads: [
          { q: 0, keys: ['front_0'], bob: 'float', bobKey: 'front_1', anchorBand: [0.75, 0.98] },
          { q: 1, keys: ['front_think', 'front_p1', 'front_p2'], anchorBand: [0.75, 0.98] },
          { q: 2, keys: ['front_open'], anchorBand: [0.75, 0.98] },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.75, 0.98] },
        ],
      },
      {
        fam: 'titan',
        sheet: join(SRC_ROOT, 'stage2-art/iso-boss-titan.png'),
        targetH: 86,
        tol: 10,
        fringeTol: 13,
        quads: [
          { q: 0, keys: ['front_0', 'front_look'], bob: 'squash', bobKey: 'front_1', anchorBand: [0.86, 1.0] },
          { q: 1, keys: ['front_tell'], anchorBand: [0.86, 1.0] },
          { q: 2, keys: ['front_slam'], anchorBand: [0.84, 1.0], anchorXBias: 0.56 },
          { q: 3, keys: ['front_hurt'], anchorBand: [0.82, 1.0], anchorXBias: 0.58 },
        ],
      },
    ],
  },
  'frontier-folk': {
    slug: 'neon-shrine-folk-frontier',
    items: [
      {
        sheet: join(SRC_ROOT, 'nb-benchmark/nb-21-frontier-npcs.png'),
        tol: 11,
        fringeTol: 14,
        flipH: true,
        quads: [
          { q: 0, fam: 'dairymaid', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
          { q: 1, fam: 'foreman', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
          { q: 2, fam: 'fjordfisher', targetH: 39, bob: 'squash', anchorBand: [0.86, 1.0] },
          { q: 3, fam: 'surveyor', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
        ],
      },
      {
        sheet: join(SRC_ROOT, 'stage2-art/nb21-npcs-batch2.png'),
        tol: 11,
        fringeTol: 14,
        flipH: true,
        quads: [
          { q: 0, fam: 'tubeblower', targetH: 39, bob: 'squash', cyanHalo: true, tol: 17, fringeTol: 20, anchorBand: [0.88, 1.0] },
          { q: 1, fam: 'liftlady', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
          { q: 2, fam: 'huldra', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
          { q: 3, fam: 'lamplighter', targetH: 44, bob: 'squash', anchorBand: [0.88, 1.0], poleTrim: true },
        ],
      },
      {
        sheet: join(SRC_ROOT, 'stage2-art/nb21-npcs-batch3.png'),
        tol: 11,
        fringeTol: 14,
        flipH: true,
        quads: [
          { q: 0, fam: 'sledchild', targetH: 36, bob: 'squash', anchorBand: [0.88, 1.0], anchorXBias: 0.34 },
          { q: 1, fam: 'gardenbot', targetH: 35, bob: 'squash', anchorBand: [0.88, 1.0] },
          { q: 2, fam: 'stagemanager', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
          { q: 3, fam: 'stagepuppet', targetH: 39, bob: 'squash', anchorBand: [0.88, 1.0] },
        ],
      },
      {
        sheet: join(SRC_ROOT, 'stage2-art/nb21-npcs-batch4.png'),
        tol: 11,
        fringeTol: 14,
        flipH: true,
        quads: [
          { q: 0, fam: 'oldherder', targetH: 40, bob: 'squash', anchorBand: [0.88, 1.0], poleTrim: true },
          { q: 1, fam: 'fellgoat', targetH: 34, bob: 'squash', anchorBand: [0.82, 1.0] },
          { q: 2, fam: 'draug', targetH: 40, bob: 'float', anchorBand: [0.86, 1.0] },
          { q: 3, fam: 'stonebird', targetH: 34, bob: 'bird', anchorBand: [0.86, 1.0] },
        ],
      },
    ],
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
    r0, r1 = int(h * 0.35), int(h * 0.65)
    c0, c1 = int(w * 0.35), int(w * 0.65)
    row_max = diff[r0:r1].max(axis=1)
    col_max = diff[:, c0:c1].max(axis=0)
    rs = np.where(row_max <= row_max.min() + 4)[0] + r0
    cs = np.where(col_max <= col_max.min() + 4)[0] + c0
    return int(np.median(cs)), int(np.median(rs))

def split_quads(path):
    im = Image.open(path).convert("RGB")
    rgb = np.array(im)
    mc, mr = find_split(rgb)
    return [
        rgb[:mr, :mc],   # 0: TL
        rgb[:mr, mc:],   # 1: TR
        rgb[mr:, :mc],   # 2: BL
        rgb[mr:, mc:],   # 3: BR
    ]

def remove_bg(qrgb, tol=12, fringe_tol=15, cyan_halo=False):
    h, w, _ = qrgb.shape
    edges = np.concatenate([qrgb[0, :], qrgb[-1, :], qrgb[:, 0], qrgb[:, -1]], axis=0)
    bg = np.median(edges, axis=0).astype(np.float32)
    arr = qrgb.astype(np.float32)
    dist = np.sqrt(((arr - bg) ** 2).sum(axis=2))
    # Candidate background pixels: close to flat dark purple bg
    cand = dist <= tol
    if cyan_halo:
        # Exterior additive cyan glow blended onto dark purple bg: B & G rise above bg while R stays low
        r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
        glow = (b > bg[2] + 5) & (g > bg[1] + 3) & (r < bg[0] + 40) & (arr.max(axis=2) < 195)
        cand = cand | glow

    # Flood fill from all 4 borders through cand
    bg_mask = np.zeros((h, w), dtype=bool)
    dq = deque()
    for x in range(w):
        if cand[0, x]:
            bg_mask[0, x] = True; dq.append((0, x))
        if cand[h-1, x]:
            bg_mask[h-1, x] = True; dq.append((h-1, x))
    for y in range(1, h-1):
        if cand[y, 0]:
            bg_mask[y, 0] = True; dq.append((y, 0))
        if cand[y, w-1]:
            bg_mask[y, w-1] = True; dq.append((y, w-1))

    while dq:
        y, x = dq.popleft()
        if y > 0 and not bg_mask[y-1, x] and cand[y-1, x]:
            bg_mask[y-1, x] = True; dq.append((y-1, x))
        if y + 1 < h and not bg_mask[y+1, x] and cand[y+1, x]:
            bg_mask[y+1, x] = True; dq.append((y+1, x))
        if x > 0 and not bg_mask[y, x-1] and cand[y, x-1]:
            bg_mask[y, x-1] = True; dq.append((y, x-1))
        if x + 1 < w and not bg_mask[y, x+1] and cand[y, x+1]:
            bg_mask[y, x+1] = True; dq.append((y, x+1))

    # Gentle 1-pass border defringe for soft AA pixels directly touching bg_mask that are very close to bg
    dilated = bg_mask.copy()
    dilated[1:, :] |= bg_mask[:-1, :]
    dilated[:-1, :] |= bg_mask[1:, :]
    dilated[:, 1:] |= bg_mask[:, :-1]
    dilated[:, :-1] |= bg_mask[:, 1:]
    fringe = dilated & (~bg_mask) & (dist <= fringe_tol)
    if cyan_halo:
        r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
        fringe |= dilated & (~bg_mask) & (b > r + 15) & (arr.max(axis=2) < 195) & (r < 65)
    bg_mask |= fringe

    fg = ~bg_mask
    # Crop to tight bbox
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
        sy1 = max(sy0 + 1, int(math.ceil((ty + 1) / scale)))
        sy1 = min(sh, sy1)
        for tx in range(tw):
            sx0 = int(math.floor(tx / scale))
            sx1 = max(sx0 + 1, int(math.ceil((tx + 1) / scale)))
            sx1 = min(sw, sx1)
            m = fg_crop[sy0:sy1, sx0:sx1]
            cov = m.mean()
            if cov >= 0.46:
                pts = rgb_crop[sy0:sy1, sx0:sx1][m]
                # Median RGB of foreground pixels preserves crisp pixel-art steps & zero bg bleed
                col = np.median(pts, axis=0)
                out[ty, tx, 0] = int(round(col[0]))
                out[ty, tx, 1] = int(round(col[1]))
                out[ty, tx, 2] = int(round(col[2]))
                out[ty, tx, 3] = 255

    # Drop isolated 1px speckles (4-neighbor empty) whose color is very dark/bg-like
    a = out[:, :, 3] > 0
    nb = np.zeros_like(a, dtype=np.int8)
    nb[1:, :] += a[:-1, :]
    nb[:-1, :] += a[1:, :]
    nb[:, 1:] += a[:, :-1]
    nb[:, :-1] += a[:, 1:]
    isolated = a & (nb == 0)
    if isolated.any():
        iy, ix = np.where(isolated)
        for y, x in zip(iy, ix):
            d = math.sqrt(((out[y, x, :3].astype(float) - bg) ** 2).sum())
            if d < 55:
                out[y, x] = 0

    # Re-trim tight bbox after downscale
    ys, xs = np.where(out[:, :, 3] > 0)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    return out[y0:y1, x0:x1]

def make_squash_bob(rgba):
    """Create a subtle 1px upper-body walk/idle bounce while keeping bottom foot rows planted on ay."""
    h, w, _ = rgba.shape
    out = np.zeros_like(rgba)
    # Keep bottom 22% (boots/feet) anchored, shift upper 78% down by 1px
    cut = max(1, int(round(h * 0.78)))
    # Copy feet first
    out[cut:, :] = rgba[cut:, :]
    # Shift upper body down 1px (overlapping 1px into the leg join cleanly)
    out[1:cut+1, :] = np.where(rgba[:cut, :, 3:4] > 0, rgba[:cut, :, :], out[1:cut+1, :])
    return out

def compute_anchor(rgba, band=(0.86, 1.0), x_bias=None, pole_trim=False):
    h, w, _ = rgba.shape
    a = rgba[:, :, 3] > 0
    ys, xs = np.where(a)
    top = int(ys.min())
    ay = int(ys.max()) + 1
    if x_bias is not None:
        ax = int(round(w * x_bias))
        return ax, ay, top
    by0 = max(0, int(math.floor(h * band[0])))
    by1 = min(h, int(math.ceil(h * band[1])))
    sub = a[by0:by1, :]
    # Find connected horizontal runs in the foot band; pick main foot mass (ignore thin 1-3px staff tips or wide distant sleds)
    col_counts = sub.sum(axis=0)
    cols = np.where(col_counts > 0)[0]
    if len(cols) == 0:
        ax = int(round(xs.mean()))
    else:
        # Group into horizontal clusters separated by >= 3 empty columns
        clusters = []
        start = cols[0]
        prev = cols[0]
        for c in cols[1:]:
            if c - prev >= 3:
                clusters.append((start, prev, int(col_counts[start:prev+1].sum())))
                start = c
            prev = c
        clusters.append((start, prev, int(col_counts[start:prev+1].sum())))
        if pole_trim and len(clusters) > 1:
            # Drop thin staff/pole tips (< 25% of largest cluster mass)
            mx = max(cl[2] for cl in clusters)
            clusters = [cl for cl in clusters if cl[2] >= mx * 0.25]
        elif len(clusters) > 1:
            # Keep the cluster(s) closest to the character's head/torso horizontal center (top 40% of sprite)
            head_xs = np.where(a[:max(1, int(h * 0.45)), :])[1]
            if len(head_xs) > 0:
                hx = float(np.median(head_xs))
                # Keep clusters within 35% of sprite width of head center
                kept = [cl for cl in clusters if abs(((cl[0] + cl[1]) / 2.0) - hx) <= w * 0.35]
                if kept:
                    clusters = kept
        # Weighted center of kept foot clusters
        wsum = 0.0
        xsum = 0.0
        for c0, c1, _ in clusters:
            for c in range(c0, c1 + 1):
                wt = float(col_counts[c])
                xsum += c * wt
                wsum += wt
        ax = int(round(xsum / max(1.0, wsum)))
    return ax, ay, top

# Collect unique sprite images to pack and family frame mappings
unique_frames = []  # list of dict(id, rgba, ax, ay, top, label)
families = {}       # fam -> dict(frames={key: ref_or_rect})

if pack_id == "bosses-weights":
    for item in cfg["items"]:
        fam = item["fam"]
        quads = split_quads(item["sheet"])
        tol = item.get("tol", 10)
        fringe_tol = item.get("fringeTol", tol + 3)
        cleaned = [remove_bg(q, tol=tol, fringe_tol=fringe_tol) for q in quads]
        # Uniform scale derived from quadrant 0 (idle) so boss body never changes size across animations!
        idle_h = cleaned[0][0].shape[0]
        sizes = item.get("sizes") or [{"prefix": None, "targetH": item["targetH"]}]
        fam_frames = {}
        for sz in sizes:
            scale = sz["targetH"] / float(idle_h)
            pref = sz["prefix"]
            for qspec in item["quads"]:
                qi = qspec["q"]
                rgb_c, fg_c, bg = cleaned[qi]
                rgba = downsample_crisp(rgb_c, fg_c, scale, bg)
                ax, ay, top = compute_anchor(
                    rgba,
                    band=tuple(qspec.get("anchorBand", [0.85, 1.0])),
                    x_bias=qspec.get("anchorXBias"),
                )
                uid = f"{fam}_{pref}_{qspec['keys'][0]}" if pref else f"{fam}_{qspec['keys'][0]}"
                unique_frames.append({"uid": uid, "rgba": rgba, "ax": ax, "ay": ay, "top": top})
                for k in qspec["keys"]:
                    fk = f"front_{pref}_{k}" if pref else k
                    fam_frames[fk] = {"uid": uid, "ax": ax, "ay": ay, "top": top}
                if qspec.get("bob") == "squash":
                    bob_rgba = make_squash_bob(rgba)
                    b_ax, b_ay, b_top = ax, ay, min(top + 1, bob_rgba.shape[0] - 1)
                    buid = f"{fam}_{qspec['bobKey']}"
                    unique_frames.append({"uid": buid, "rgba": bob_rgba, "ax": b_ax, "ay": b_ay, "top": b_top})
                    fam_frames[qspec["bobKey"]] = {"uid": buid, "ax": b_ax, "ay": b_ay, "top": b_top}
                elif qspec.get("bob") == "float":
                    # Hover 1px higher (ay + 1) reusing exact same atlas pixels!
                    fam_frames[qspec["bobKey"]] = {"uid": uid, "ax": ax, "ay": ay + 1, "top": top}
        families[fam] = {"frames": fam_frames}

elif pack_id == "frontier-folk":
    for item in cfg["items"]:
        quads = split_quads(item["sheet"])
        tol = item.get("tol", 11)
        fringe_tol = item.get("fringeTol", tol + 3)
        flip_h = item.get("flipH", False)
        for qspec in item["quads"]:
            qi = qspec["q"]
            fam = qspec["fam"]
            rgb_c, fg_c, bg = remove_bg(
                quads[qi],
                tol=qspec.get("tol", tol),
                fringe_tol=qspec.get("fringeTol", fringe_tol),
                cyan_halo=qspec.get("cyanHalo", False),
            )
            if flip_h:
                rgb_c = rgb_c[:, ::-1, :]
                fg_c = fg_c[:, ::-1]
            scale = qspec["targetH"] / float(rgb_c.shape[0])
            rgba = downsample_crisp(rgb_c, fg_c, scale, bg)
            ax, ay, top = compute_anchor(
                rgba,
                band=tuple(qspec.get("anchorBand", [0.88, 1.0])),
                x_bias=qspec.get("anchorXBias"),
                pole_trim=qspec.get("poleTrim", False),
            )
            uid0 = f"{fam}_front_0"
            unique_frames.append({"uid": uid0, "rgba": rgba, "ax": ax, "ay": ay, "top": top})
            bob = qspec.get("bob", "squash")
            fam_frames = {}
            if bob == "squash":
                bob_rgba = make_squash_bob(rgba)
                uid1 = f"{fam}_front_1"
                unique_frames.append({"uid": uid1, "rgba": bob_rgba, "ax": ax, "ay": ay, "top": min(top + 1, bob_rgba.shape[0] - 1)})
                fam_frames["front_0"] = {"uid": uid0, "ax": ax, "ay": ay, "top": top}
                fam_frames["front_1"] = {"uid": uid1, "ax": ax, "ay": ay, "top": min(top + 1, bob_rgba.shape[0] - 1)}
            elif bob == "float":
                fam_frames["front_0"] = {"uid": uid0, "ax": ax, "ay": ay, "top": top}
                fam_frames["front_1"] = {"uid": uid0, "ax": ax, "ay": ay + 1, "top": top}
            elif bob == "bird":
                fam_frames["front_perch"] = {"uid": uid0, "ax": ax, "ay": ay, "top": top}
                fam_frames["front_fly"] = {"uid": uid0, "ax": ax, "ay": ay + 3, "top": top}
                fam_frames["front_0"] = {"uid": uid0, "ax": ax, "ay": ay, "top": top}
                fam_frames["front_1"] = {"uid": uid0, "ax": ax, "ay": ay + 2, "top": top}
            families[fam] = {"frames": fam_frames}

# Shelf-pack unique_frames with 2px padding
PAD = 2
sorted_u = sorted(unique_frames, key=lambda u: (-u["rgba"].shape[0], -u["rgba"].shape[1]))
total_area = sum((u["rgba"].shape[0] + PAD) * (u["rgba"].shape[1] + PAD) for u in sorted_u)
target_w = max(max(u["rgba"].shape[1] + PAD * 2 for u in sorted_u), int(math.sqrt(total_area * 1.25)))
# Round target_w up to multiple of 16
target_w = ((target_w + 15) // 16) * 16

x = PAD
y = PAD
row_h = 0
placed = {}
max_x = 0
for u in sorted_u:
    h, w, _ = u["rgba"].shape
    if x + w + PAD > target_w:
        x = PAD
        y += row_h + PAD
        row_h = 0
    placed[u["uid"]] = (x, y, w, h)
    max_x = max(max_x, x + w + PAD)
    x += w + PAD
    row_h = max(row_h, h)

atlas_w = max_x
atlas_h = y + row_h + PAD
atlas = np.zeros((atlas_h, atlas_w, 4), dtype=np.uint8)
for u in unique_frames:
    px, py, pw, ph = placed[u["uid"]]
    atlas[py:py+ph, px:px+pw] = u["rgba"]

# Quantize opaque foreground pixels softly to 192 palette colors (still saved as 8-bit RGBA color type 6 for artPng.ts!)
# so zlib compresses flat pixel-art color runs cleanly (~2-3x smaller download with imperceptible visual diff).
atlas_im = Image.fromarray(atlas, "RGBA")
fg_mask_atlas = atlas[:, :, 3] > 0
if fg_mask_atlas.any():
    q_rgb = atlas_im.convert("RGB").quantize(colors=192, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert("RGB")
    q_arr = np.array(q_rgb)
    atlas_q = np.zeros_like(atlas)
    atlas_q[fg_mask_atlas, :3] = q_arr[fg_mask_atlas]
    atlas_q[fg_mask_atlas, 3] = 255
    atlas = atlas_q

atlas_path = os.path.join(out_dir, f"{pack_id}.png")
Image.fromarray(atlas, "RGBA").save(atlas_path, optimize=True, compress_level=9)

# Resolve family frame rects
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

# Build dark & light-checkerboard visual contact sheets (scaled 2x or 3x for crisp inspection)
scale_vis = 2 if pack_id == "bosses-weights" else 4
# Pick primary unique frames (skip squash bob duplicates on main inspection sheet? No, show ALL unique frames!)
cols = 4 if pack_id == "bosses-weights" else 6
cell_w = max(u["rgba"].shape[1] for u in unique_frames) * scale_vis + 24
cell_h = max(u["rgba"].shape[0] for u in unique_frames) * scale_vis + 34
rows = math.ceil(len(unique_frames) / cols)
sheet_w = cols * cell_w
sheet_h = rows * cell_h

for mode in ("dark", "checker"):
    bg_im = Image.new("RGBA", (sheet_w, sheet_h), (18, 12, 32, 255))
    if mode == "checker":
        ck = np.zeros((sheet_h, sheet_w, 4), dtype=np.uint8)
        yy, xx = np.indices((sheet_h, sheet_w))
        sq = ((xx // 8) + (yy // 8)) % 2
        ck[sq == 0] = [205, 205, 212, 255]
        ck[sq == 1] = [165, 165, 175, 255]
        bg_im = Image.fromarray(ck, "RGBA")
    draw = ImageDraw.Draw(bg_im)
    for idx, u in enumerate(unique_frames):
        r = idx // cols
        c = idx % cols
        ox = c * cell_w
        oy = r * cell_h
        px, py, pw, ph = placed[u["uid"]]
        im_u = Image.fromarray(atlas[py:py+ph, px:px+pw], "RGBA")
        big = im_u.resize((im_u.width * scale_vis, im_u.height * scale_vis), Image.NEAREST)
        dx = ox + (cell_w - big.width) // 2
        dy = oy + (cell_h - 22 - big.height)
        bg_im.alpha_composite(big, (dx, dy))
        # Draw bright magenta/lime foot anchor crosshair at (ax, ay)
        fx = dx + int(u["ax"] * scale_vis)
        fy = dy + int(u["ay"] * scale_vis)
        draw.line([(fx - 6, fy), (fx + 6, fy)], fill=(0, 255, 180, 255), width=2)
        draw.line([(fx, fy - 6), (fx, fy + 6)], fill=(255, 60, 180, 255), width=2)
        label = f"{u['uid']} ({im_u.width}x{im_u.height})"
        txt_col = (240, 235, 255, 255) if mode == "dark" else (20, 15, 35, 255)
        draw.text((ox + 6, oy + cell_h - 16), label, fill=txt_col)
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

const packsToRun = PACK_ARG === 'all' ? Object.keys(SPEC) : [PACK_ARG]
mkdirSync(OUT_DIR, { recursive: true })

const results = {}
for (const packId of packsToRun) {
  const spec = SPEC[packId]
  if (!spec) {
    console.error(`Unknown pack: ${packId}`)
    process.exit(2)
  }
  const proc = spawnSync('python3', ['-c', PY_SCRIPT], {
    input: JSON.stringify({ packId, outDir: OUT_DIR, items: spec.items }),
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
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
  console.log(
    `${packId}: ${res.w}x${res.h} (${(res.bytes / 1024).toFixed(1)} KB), ` +
    `${Object.keys(res.families).length} families, ${res.uniqueCount} unique cells -> ${frameCount} frame mappings, sha256=${res.sha256.slice(0, 12)}...`,
  )

  if (DO_UPLOAD) {
    const out = execFileSync(
      'fixerart',
      ['put', res.atlasPath, '--game', 'neon-shrine', '--asset', spec.slug, '--role', 'sprite', '--pixel'],
      { encoding: 'utf8' },
    )
    const m = out.match(/https:\/\/media\.fixer\.ink\/\S+/)
    if (!m) {
      console.error(`Could not parse media.fixer.ink URL from fixerart put output:\n${out}`)
      process.exit(1)
    }
    res.url = m[0]
    console.log(`  uploaded: ${res.url}`)
  }

  writeFileSync(join(OUT_DIR, `${packId}.manifest.json`), JSON.stringify(res, null, 2))
  results[packId] = res
}

if (Object.keys(results).length) {
  writeFileSync(join(OUT_DIR, 'all-manifests.json'), JSON.stringify(results, null, 2))
}
