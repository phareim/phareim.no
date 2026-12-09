#!/usr/bin/env python3
"""
monument_bake.py — Converts Nano Banana 3 raw renders into Neon Shrine ThingArt JSON records
with crisp 16-bit pixel downsampling, clean chroma-key matting (border flood-fill + optional
interior arch hole punching + despill), physically-sound isometric normal maps, exact
isometric per-pixel depth bytes (`depthCode`), and selective emissive glow masks.

Usage:
  python3 monument_bake.py <spec.json>

`spec.json` contains:
  {
    "id": "coast_shrine_facade",
    "src": "/path/to/raw.png",
    "out_json": "/path/to/coast_shrine_facade.json",
    "out_preview": "/path/to/coast_shrine_facade-preview.png",
    "max_w": 360,
    "max_h": 280,
    "key": "green" | "magenta",
    "punch_holes": false,
    "ay_frac": 0.80,
    "ax_frac": 0.50,
    "depth_mode": "solid" | "facade" | "arch_ew" | "arch_se" | "water" | "hanging",
    "door_x_frac": 0.45,
    "glow_hues": ["pink", "cyan", "gold"],
    "glow_y_range": [0.0, 1.0],
    "glow_boost": 1.0,
    "tol": 13.5,
    "max_colors": 110,
    "drawn": "nano-banana-3 (gemini-nano-banana-3), massive zone monument"
  }
"""
import base64
import json
import math
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage


def depth_code(q):
    return np.clip(np.round(q * 4.0) + 128.0, 1, 255).astype(np.uint8)


def estimate_bg(rgb):
    h, w, _ = rgb.shape
    p = max(4, min(16, h // 40, w // 40))
    corners = np.concatenate([
        rgb[:p, :p].reshape(-1, 3),
        rgb[:p, -p:].reshape(-1, 3),
        rgb[-p:, :p].reshape(-1, 3),
        rgb[-p:, -p:].reshape(-1, 3),
    ], axis=0)
    return np.median(corners, axis=0)


def key_masks(rgb, key, bg_med):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    dist = np.linalg.norm(rgb - bg_med[None, None, :], axis=-1)
    if key == "magenta":
        strict = (dist < 62.0) | ((r > 155) & (b > 155) & (g < 105) & (np.abs(r - b) < 85))
        fringe = (dist < 95.0) | ((r > 125) & (b > 125) & (g < np.minimum(r, b) - 42))
    else:  # green
        strict = (dist < 62.0) | ((g > r + 48) & (g > b + 48) & (g > 115) & (r < 145) & (b < 145))
        fringe = (dist < 95.0) | ((g > r + 32) & (g > b + 32) & (g > 95))
    return strict, fringe, dist


def extract_alpha(rgb, key, punch_holes):
    h, w, _ = rgb.shape
    bg_med = estimate_bg(rgb)
    strict, fringe, dist = key_masks(rgb, key, bg_med)

    # Border flood-fill on strict key
    lab, n = ndimage.label(strict)
    border_labels = set()
    border_labels.update(np.unique(lab[0, :]).tolist())
    border_labels.update(np.unique(lab[-1, :]).tolist())
    border_labels.update(np.unique(lab[:, 0]).tolist())
    border_labels.update(np.unique(lab[:, -1]).tolist())
    border_labels.discard(0)

    bg = np.isin(lab, list(border_labels))

    if punch_holes:
        # Remove ANY interior regions matching the pure chroma-key color (archways, truss gaps, halo centers)
        if key == "magenta":
            pure_key = (dist < 72.0) | ((rgb[..., 0] > 165) & (rgb[..., 2] > 165) & (rgb[..., 1] < 100) & (np.abs(rgb[..., 0] - rgb[..., 2]) < 70))
        else:
            pure_key = (dist < 72.0) | ((rgb[..., 1] > rgb[..., 0] + 55) & (rgb[..., 1] > rgb[..., 2] + 55) & (rgb[..., 1] > 130) & (rgb[..., 0] < 130) & (rgb[..., 2] < 130))
        hlab, hn = ndimage.label(pure_key)
        min_hole_px = 12
        if hn > 0:
            counts = np.bincount(hlab.ravel())
            keep_holes = np.nonzero(counts >= min_hole_px)[0]
            keep_holes = keep_holes[keep_holes != 0]
            if len(keep_holes):
                bg |= np.isin(hlab, keep_holes)

    fg = ~bg
    # Trim 3 passes of key-fringe pixels strictly along the foreground/background boundary
    for _ in range(3):
        boundary = fg & ~ndimage.binary_erosion(fg, structure=np.ones((3, 3)), border_value=0)
        fg &= ~(boundary & fringe)

    # Keep only significant connected components (drop stray background dust specks)
    flab, fn = ndimage.label(fg)
    if fn > 1:
        counts = np.bincount(flab.ravel())
        counts[0] = 0
        biggest = counts.max()
        keep = np.nonzero(counts >= max(16, biggest * 0.002))[0]
        fg = np.isin(flab, keep)

    # Despill remaining 3-px rim AND any residual neon key tint inside narrow lattice edges
    clean = rgb.copy()
    rim = fg & ~ndimage.binary_erosion(fg, iterations=3, border_value=0)
    if key == "magenta":
        spill = rim & (clean[..., 0] > clean[..., 1] + 22) & (clean[..., 2] > clean[..., 1] + 22) & (dist < 165)
        avg = (clean[..., 0] + clean[..., 2]) * 0.5
        cap = np.minimum(avg, clean[..., 1] + 18)
        clean[spill, 0] = np.minimum(clean[spill, 0], cap[spill])
        clean[spill, 2] = np.minimum(clean[spill, 2], cap[spill])
    else:
        spill = rim & (clean[..., 1] > np.maximum(clean[..., 0], clean[..., 2]) + 14) & (dist < 185)
        cap = np.maximum(clean[..., 0], clean[..., 2]) + 8
        clean[spill, 1] = np.minimum(clean[spill, 1], cap[spill])

    return clean, fg


def downsample_crisp(rgb, fg, max_w, max_h):
    ys, xs = np.nonzero(fg)
    if len(ys) == 0:
        raise RuntimeError("Empty foreground after keying")
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop_rgb = rgb[y0:y1, x0:x1]
    crop_fg = fg[y0:y1, x0:x1]
    sh, sw = crop_fg.shape

    scale = min(max_w / sw, max_h / sh)
    dw = max(16, int(round(sw * scale)))
    dh = max(16, int(round(sh * scale)))

    # Dilate nearest foreground color into transparent pixels so BOX resampling NEVER mixes bg color into edges
    _, (iy, ix) = ndimage.distance_transform_edt(~crop_fg, return_indices=True)
    filled = crop_rgb[iy, ix].clip(0, 255).astype(np.uint8)

    im_rgb = Image.fromarray(filled, mode="RGB").resize((dw, dh), Image.Resampling.BOX)
    im_a = Image.fromarray((crop_fg.astype(np.uint8) * 255), mode="L").resize((dw, dh), Image.Resampling.BOX)

    out_rgb = np.asarray(im_rgb, dtype=np.float32)
    out_a = np.asarray(im_a, dtype=np.float32) >= 118.0

    # Remove isolated 1-px noise specks
    nb = ndimage.convolve(out_a.astype(int), np.ones((3, 3), dtype=int), mode="constant")
    out_a &= nb > 2

    # Tighten crop to final opaque bbox with 1px padding
    ys2, xs2 = np.nonzero(out_a)
    if len(ys2) == 0:
        raise RuntimeError("Empty foreground after downsampling")
    py0, py1 = max(0, int(ys2.min()) - 1), min(dh, int(ys2.max()) + 2)
    px0, px1 = max(0, int(xs2.min()) - 1), min(dw, int(xs2.max()) + 2)
    out_rgb = out_rgb[py0:py1, px0:px1]
    out_a = out_a[py0:py1, px0:px1]

    # Softly darken overly bright stray outline pixels on outer edge for crisp 16-bit silhouette pop
    edge = out_a & ~ndimage.binary_erosion(out_a, structure=np.ones((3, 3)), border_value=0)
    lum = 0.299 * out_rgb[..., 0] + 0.587 * out_rgb[..., 1] + 0.114 * out_rgb[..., 2]
    pale_edge = edge & (lum > 180)
    out_rgb[pale_edge] = out_rgb[pale_edge] * 0.52 + np.array([11, 6, 22]) * 0.48

    return out_rgb.clip(0, 255), out_a


def compute_glow(rgb, alpha, spec):
    h, w = alpha.shape
    hues = spec.get("glow_hues") or []
    if not hues:
        return np.zeros((h, w), dtype=bool)

    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1.0)
    lum = 0.299 * r + 0.587 * g + 0.114 * b

    y0_f, y1_f = spec.get("glow_y_range", [0.0, 1.0])
    x0_f, x1_f = spec.get("glow_x_range", [0.0, 1.0])
    yy, xx = np.mgrid[0:h, 0:w]
    in_roi = (
        (yy >= int(h * y0_f)) & (yy <= int(h * y1_f)) &
        (xx >= int(w * x0_f)) & (xx <= int(w * x1_f))
    )

    lit = np.zeros((h, w), dtype=bool)
    for hue in hues:
        if hue == "cyan":
            lit |= (b > 175) & (g > 155) & (r < 145) & (sat > 0.36) & (mx > 185)
        elif hue == "teal":
            lit |= (g > 165) & (b > 145) & (r < 130) & (sat > 0.34) & (mx > 175)
        elif hue == "pink":
            lit |= (r > 188) & (b > 125) & (g < 140) & (sat > 0.36) & (mx > 195)
        elif hue == "rose":
            lit |= (r > 200) & (b > 110) & (g < 150) & (sat > 0.34)
        elif hue == "gold":
            lit |= (r > 218) & (g > 168) & (b < 135) & (sat > 0.38) & (lum > 160)
        elif hue == "amber":
            lit |= (r > 215) & (g > 130) & (b < 110) & (sat > 0.45) & (lum > 140)
        elif hue == "fire":
            lit |= (r > 215) & (g > 85) & (b < 95) & (sat > 0.48)
        elif hue == "red":
            lit |= (r > 195) & (g < 85) & (b < 90) & (sat > 0.55)
        elif hue == "violet":
            lit |= (b > 190) & (r > 125) & (g < 135) & (sat > 0.36)
        elif hue == "cream":
            lit |= (lum > 228) & (r > 220) & (g > 205) & (b > 160)

    lit &= alpha & in_roi

    # Include hot white cores directly adjacent to colored neon/lamp glow (never raw white snow/stone!)
    if lit.any():
        near_lit = ndimage.binary_dilation(lit, iterations=3)
        lit |= alpha & in_roi & near_lit & (lum > 232)

    # Drop tiny 1-2 px stray specks
    if lit.any():
        ll, ln = ndimage.label(lit)
        counts = np.bincount(ll.ravel())
        keep = np.nonzero(counts >= 3)[0]
        keep = keep[keep != 0]
        lit = np.isin(ll, keep)

    return lit


def compute_normals(rgb, alpha):
    """Build quantized surface normals matching shaders.ts uPropsN (r=right, g=up, b=toward-viewer)."""
    h, w = alpha.shape
    dist = ndimage.distance_transform_edt(alpha).astype(np.float32)
    dist_s = ndimage.gaussian_filter(dist, sigma=3.0)
    gx = ndimage.sobel(dist_s, axis=1)
    gy = ndimage.sobel(dist_s, axis=0)

    lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0
    lum_s = ndimage.gaussian_filter(np.where(alpha, lum, 0.5), sigma=1.4)
    lgx = ndimage.sobel(lum_s, axis=1)
    lgy = ndimage.sobel(lum_s, axis=0)

    # Normalize silhouette gradient into gentle rounded curvature
    gmag = np.maximum(np.hypot(gx, gy), 1.0)
    nx = (-gx / gmag) * 0.42 - np.clip(lgx, -0.5, 0.5) * 0.35
    # Top-facing surfaces point up (+ny); higher rows and bright upward slopes get +ny
    ny = (gy / gmag) * 0.40 + np.clip(lgy, -0.5, 0.5) * 0.32 + 0.22
    nz = np.full((h, w), 0.78, dtype=np.float32)

    norm = np.maximum(np.sqrt(nx * nx + ny * ny + nz * nz), 1e-6)
    nx /= norm
    ny /= norm
    nz /= norm

    # Quantize to a clean 24-bin palette of unit vectors
    qx = np.round(nx * 2.5) / 2.5
    qy = np.round(ny * 2.5) / 2.5
    qz = np.maximum(0.35, np.round(nz * 2.5) / 2.5)
    qn = np.maximum(np.sqrt(qx * qx + qy * qy + qz * qz), 1e-6)
    qx /= qn
    qy /= qn
    qz /= qn

    nrm = np.zeros((h, w, 3), dtype=np.uint8)
    nrm[..., 0] = np.clip(np.round((qx * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    nrm[..., 1] = np.clip(np.round((qy * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    nrm[..., 2] = np.clip(np.round((qz * 0.5 + 0.5) * 255.0), 0, 255).astype(np.uint8)
    return nrm


def compute_depth(alpha, ax, ay, mode, spec):
    """Compute exact per-pixel isometric depth byte (`depthCode(q)`)."""
    h, w = alpha.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Bottom-most opaque row per column, ignoring overhead arch spans far above the ground plane
    y_bot = np.full(w, np.nan, dtype=np.float32)
    for x in range(w):
        ys = np.nonzero(alpha[:, x])[0]
        if len(ys):
            yb = float(ys.max())
            if yb >= ay - h * 0.16:
                y_bot[x] = yb
    valid = ~np.isnan(y_bot)
    if valid.any():
        xs_all = np.arange(w, dtype=np.float32)
        y_bot = np.interp(xs_all, xs_all[valid], y_bot[valid]).astype(np.float32)
    else:
        y_bot = np.full(w, float(ay), dtype=np.float32)
    y_bot_s = ndimage.gaussian_filter1d(y_bot, sigma=max(3.0, w / 20.0))

    if mode == "arch_ew":
        # Walk-under arch spanning an E-W road (like stillsand_ribs):
        # Right half (x > ax) = far north pier behind road (q < 0)
        # Left half (x < ax) = near south pier in front of road (q > 0)
        # Overhead crown (y < ay - 32) = in front of hero walking beneath (q > 0)
        t_lr = np.clip((ax - xx) / max(1.0, w * 0.32), -1.0, 1.0)  # +1 left(front), -1 right(back)
        q_pier = t_lr * 24.0
        # Overhead arch span rises above the piers and sits cleanly over the road
        above = np.clip((ay - 28.0 - yy) / 28.0, 0.0, 1.0)
        q = q_pier * (1.0 - 0.55 * above) + 14.0 * (0.55 * above)
    elif mode == "arch_se":
        # Walk-under arch facing SE (left pier SW nearer, right pier NE slightly back, overhead crown over hero)
        t_lr = np.clip((ax - xx) / max(1.0, w * 0.38), -1.0, 1.0)
        q_pier = t_lr * 14.0 + 4.0
        above = np.clip((ay - 26.0 - yy) / 24.0, 0.0, 1.0)
        q = q_pier * (1.0 - 0.5 * above) + 16.0 * (0.5 * above)
    elif mode == "hanging":
        # Hanging colossus over a pit/void: mildly proud at center, receding at outer edges
        dx = (xx - ax) / max(1.0, w * 0.5)
        q = 12.0 - 10.0 * (dx * dx)
    else:
        # 'solid', 'water', 'facade':
        # Frontness follows the isometric ground footprint contour `y_bot_s[x] - ay`,
        # gently receding slightly toward the upper back so heroes behind are occluded
        # and heroes in front of the south edge render cleanly in front.
        col_q = np.clip((y_bot_s[None, :] - ay) * 0.85, -24.0, 26.0)
        height_above_base = np.maximum(0.0, y_bot_s[None, :] - yy)
        q = col_q - np.minimum(12.0, height_above_base * 0.06)
        if mode == "facade":
            # Recessed doorway on lower south-facing facade so hero steps cleanly into warp
            door_x = w * float(spec.get("door_x_frac", 0.48))
            in_door = (np.abs(xx - door_x) < max(14.0, w * 0.06)) & (yy > ay - 30.0) & (yy < ay + 18.0)
            q = np.where(in_door, np.minimum(q, 2.0), q)

    deep = np.where(alpha, depth_code(q), np.uint8(0))
    return deep


def build_thing_art(rgb, alpha, lit, nrm, deep, ax, ay, drawn, tol=13.5, max_colors=110):
    h, w = alpha.shape
    px = rgb[alpha].astype(np.float32)

    # Greedy frequency-seeded quantization + 3 k-means refinement rounds (matching kitlib.py)
    quant = (px // 4).astype(int)
    vals, inv, cnts = np.unique(quant, axis=0, return_inverse=True, return_counts=True)
    order = np.argsort(-cnts)
    cents = []
    for idx in order:
        c = vals[idx].astype(np.float32) * 4.0 + 2.0
        if not cents:
            cents.append(c)
        else:
            d = np.linalg.norm(np.array(cents) - c, axis=1).min()
            if d > tol:
                cents.append(c)
                if len(cents) >= max_colors:
                    break
    cent = np.array(cents, dtype=np.float32)

    # Chunked nearest-centroid assignment to keep RAM tiny
    def assign(pts, ctrs):
        n = len(pts)
        out = np.empty(n, dtype=np.int32)
        step = 16384
        for s in range(0, n, step):
            chunk = pts[s:s + step]
            d2 = ((chunk[:, None, :] - ctrs[None, :, :]) ** 2).sum(axis=-1)
            out[s:s + step] = np.argmin(d2, axis=1)
        return out

    for _ in range(3):
        lab = assign(px, cent)
        for i in range(len(cent)):
            m = lab == i
            if m.any():
                cent[i] = np.median(px[m], axis=0)
    lab = assign(px, cent)

    litpx = lit[alpha]
    keys = [(int(l), bool(g)) for l, g in zip(lab.tolist(), litpx.tolist())]
    counts = {}
    for k in keys:
        counts[k] = counts.get(k, 0) + 1
    uniq = sorted(counts, key=lambda k: -counts[k])

    letters = [chr(c) for c in range(33, 127) if chr(c) != "."] + [chr(c) for c in range(256, 256 + 4000)]
    ch_of = {k: letters[i] for i, k in enumerate(uniq)}

    pal = {}
    glow = {}
    for k in uniq:
        l_idx, is_lit = k
        if is_lit:
            c = np.median(px[(lab == l_idx) & litpx], axis=0)
            glow[ch_of[k]] = 1.0 if float(c.mean()) > 190.0 else 0.85
        else:
            c = cent[l_idx]
        ci = np.clip(np.round(c), 0, 255).astype(int)
        pal[ch_of[k]] = "#%02x%02x%02x" % (ci[0], ci[1], ci[2])

    rows = [["."] * w for _ in range(h)]
    ys, xs = np.nonzero(alpha)
    for (y, x), k in zip(zip(ys.tolist(), xs.tolist()), keys):
        rows[y][x] = ch_of[k]

    # Normal palette
    ncodes = ["#%02x%02x%02x" % (int(n[0]), int(n[1]), int(n[2])) for n in nrm[alpha]]
    npal = list(dict.fromkeys(ncodes))
    if len(npal) > 75:
        raise RuntimeError(f"Normal palette too large: {len(npal)}")
    nidx = {c: i for i, c in enumerate(npal)}
    nrows = [["."] * w for _ in range(h)]
    for (y, x), c in zip(zip(ys.tolist(), xs.tolist()), ncodes):
        nrows[y][x] = chr(48 + nidx[c])

    return {
        "w": int(w),
        "h": int(h),
        "ax": int(ax),
        "ay": int(ay),
        "pal": pal,
        "glow": glow,
        "rows": ["".join(r) for r in rows],
        "nrows": ["".join(r) for r in nrows],
        "npal": npal,
        "deep": base64.b64encode(deep.tobytes()).decode("ascii"),
        "drawn": drawn,
    }


def write_preview(rec, out_preview):
    w, h = rec["w"], rec["h"]
    pal = {k: tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) for k, v in rec["pal"].items()}
    deep = np.frombuffer(base64.b64decode(rec["deep"]), dtype=np.uint8).reshape(h, w)

    # 3 panels side-by-side: (1) crisp albedo on dark slate, (2) glow overlay on dim albedo, (3) depth heatmap
    canvas = np.zeros((h, w * 3 + 8, 3), dtype=np.uint8)
    canvas[:] = (22, 16, 38)
    for y, row in enumerate(rec["rows"]):
        for x, ch in enumerate(row):
            if ch == ".":
                continue
            c = pal[ch]
            canvas[y, x] = c
            g = rec["glow"].get(ch, 0.0)
            if g > 0:
                canvas[y, w + 4 + x] = (min(255, int(c[0] * 1.15)), min(255, int(c[1] * 1.15)), min(255, int(c[2] * 1.15)))
            else:
                canvas[y, w + 4 + x] = (c[0] // 3, c[1] // 3, c[2] // 3)
            d = int(deep[y, x])
            canvas[y, 2 * w + 8 + x] = (d, 255 - abs(d - 128) * 2, 255 - d)
    # Mark anchor crosshair on panel 1
    ax, ay = rec["ax"], rec["ay"]
    for dx in range(-4, 5):
        if 0 <= ax + dx < w and 0 <= ay < h:
            canvas[ay, ax + dx] = (255, 60, 220)
    for dy in range(-4, 5):
        if 0 <= ax < w and 0 <= ay + dy < h:
            canvas[ay + dy, ax] = (255, 60, 220)
    os.makedirs(os.path.dirname(os.path.abspath(out_preview)), exist_ok=True)
    Image.fromarray(canvas).save(out_preview)


def main():
    spec_path = sys.argv[1]
    spec = json.load(open(spec_path, "r", encoding="utf-8"))
    im = Image.open(spec["src"]).convert("RGB")
    raw = np.asarray(im, dtype=np.float32)

    key = spec.get("key", "green")
    clean_rgb, fg = extract_alpha(raw, key, bool(spec.get("punch_holes", False)))
    if spec.get("match_json") and os.path.exists(spec["match_json"]):
        base = json.load(open(spec["match_json"], "r", encoding="utf-8"))
        # Force exact target dimensions matching the base state variant
        ys, xs = np.nonzero(fg)
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        crop_rgb = clean_rgb[y0:y1, x0:x1]
        crop_fg = fg[y0:y1, x0:x1]
        _, (iy, ix) = ndimage.distance_transform_edt(~crop_fg, return_indices=True)
        filled = crop_rgb[iy, ix].clip(0, 255).astype(np.uint8)
        tw, th = int(base["w"]), int(base["h"])
        rgb = np.asarray(Image.fromarray(filled, mode="RGB").resize((tw, th), Image.Resampling.BOX), dtype=np.float32)
        alpha = np.asarray(Image.fromarray((crop_fg.astype(np.uint8) * 255), mode="L").resize((tw, th), Image.Resampling.BOX), dtype=np.float32) >= 118.0
        ax, ay = int(base["ax"]), int(base["ay"])
    else:
        rgb, alpha = downsample_crisp(clean_rgb, fg, int(spec["max_w"]), int(spec["max_h"]))
        h, w = alpha.shape
        ax = int(round(w * float(spec.get("ax_frac", 0.50))))
        ay = int(round(h * float(spec.get("ay_frac", 0.80))))
        ax = max(0, min(w - 1, ax))
        ay = max(0, min(h - 1, ay))

    lit = compute_glow(rgb, alpha, spec)
    nrm = compute_normals(rgb, alpha)
    deep = compute_depth(alpha, ax, ay, spec.get("depth_mode", "solid"), spec)
    rec = build_thing_art(
        rgb, alpha, lit, nrm, deep, ax, ay,
        drawn=spec.get("drawn", "nano-banana-3 (gemini-nano-banana-3)"),
        tol=float(spec.get("tol", 13.5)),
        max_colors=int(spec.get("max_colors", 110)),
    )

    os.makedirs(os.path.dirname(os.path.abspath(spec["out_json"])), exist_ok=True)
    with open(spec["out_json"], "w", encoding="utf-8") as f:
        json.dump(rec, f, separators=(",", ":"))

    if spec.get("out_preview"):
        write_preview(rec, spec["out_preview"])

    glow_px = int(lit.sum())
    opaque_px = int(alpha.sum())
    print(json.dumps({
        "id": spec["id"],
        "w": rec["w"], "h": rec["h"], "ax": rec["ax"], "ay": rec["ay"],
        "colors": len(rec["pal"]), "normals": len(rec["npal"]),
        "opaque_px": opaque_px, "glow_px": glow_px,
        "glow_pct": round(100.0 * glow_px / max(1, opaque_px), 2),
    }))


if __name__ == "__main__":
    main()
