#!/usr/bin/env node
/**
 * nanobanana.mjs — Reusable Nano Banana (Gemini native image gen) CLI & ESM library for Neon Shrine.
 *
 * Models:
 *   pro  -> gemini-3-pro-image         (Nano Banana Pro — default)
 *   2.1  -> gemini-nano-banana-2.1     (Nano Banana 2.1)
 *   2    -> gemini-3.1-flash-image     (Nano Banana 2)
 *   lite -> gemini-3.1-flash-lite-image
 *   or any full Gemini model ID.
 *
 * Usage:
 *   node scripts/zelda-lab/nanobanana.mjs \
 *     --model pro \
 *     --ref guide.png --ref style.png \
 *     --prompt "Draw a 4-pose isometric sprite sheet..." \
 *     --aspect 3:2 --size 2K \
 *     --out out.png [--parity] [--json] [--upload-slug <slug>]
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export const MODEL_ALIASES = {
  pro: 'gemini-3-pro-image',
  '2.1': 'gemini-nano-banana-2.1',
  '2': 'gemini-3.1-flash-image',
  lite: 'gemini-3.1-flash-lite-image',
  flash: 'gemini-2.5-flash-image',
}

export const WAVESPEED_MODELS = {
  'gemini-3-pro-image': {
    t2i: 'google/nano-banana-pro/text-to-image',
    edit: 'google/nano-banana-pro/edit',
  },
  'gemini-nano-banana-2.1': {
    t2i: 'google/nano-banana-2.1/text-to-image',
    edit: 'google/nano-banana-2.1/edit',
  },
  'gemini-3.1-flash-image': {
    t2i: 'google/nano-banana-2/text-to-image',
    edit: 'google/nano-banana-2/edit',
  },
  'gemini-3.1-flash-lite-image': {
    t2i: 'google/nano-banana-2-lite/text-to-image',
    edit: 'google/nano-banana-2-lite/edit',
  },
}

export function resolveModel(spec = 'pro') {
  const s = String(spec || 'pro').trim()
  return MODEL_ALIASES[s] || s.replace(/^models\//, '')
}

export function loadGeminiApiKey() {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return process.env.GEMINI_API_KEY.trim()
  }
  const secretsPath = path.join(os.homedir(), '.config', 'sleeper', 'secrets.zsh')
  if (fs.existsSync(secretsPath)) {
    const raw = fs.readFileSync(secretsPath, 'utf8')
    const match = raw.match(/^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s#]+))/m)
    if (match) {
      const val = (match[1] || match[2] || match[3] || '').trim()
      if (val) return val
    }
  }
  throw new Error('GEMINI_API_KEY not found in environment or ~/.config/sleeper/secrets.zsh')
}

function guessMime(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.gif') return 'image/gif'
  return 'image/png'
}

function readPngDimensions(buf) {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR width@16, height@20
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  }
  return null
}

function getImageDimensions(filePath) {
  const buf = fs.readFileSync(filePath)
  const pngDims = readPngDimensions(buf)
  if (pngDims) return pngDims
  try {
    const out = execFileSync(
      'python3',
      ['-c', 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); print(im.size[0], im.size[1])', filePath],
      { encoding: 'utf8' }
    ).trim()
    const [w, h] = out.split(/\s+/).map(Number)
    if (Number.isFinite(w) && Number.isFinite(h)) return { width: w, height: h }
  } catch {
    // ignore
  }
  return { width: 0, height: 0 }
}

function saveImageBuffer(buf, mimeType, outPath) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
  const wantPng = path.extname(outPath).toLowerCase() === '.png'
  const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  if (!wantPng || isPng) {
    fs.writeFileSync(outPath, buf)
    return
  }
  // Convert JPEG/WebP to lossless PNG so downstream tools expecting PNG never choke
  const tmpPath = `${outPath}.rawtmp`
  fs.writeFileSync(tmpPath, buf)
  try {
    execFileSync(
      'python3',
      ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], "PNG")', tmpPath, outPath],
      { stdio: 'pipe' }
    )
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
  }
}

async function callGeminiOnce(model, apiKey, parts, generationConfig, timeoutMs = 180000) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig,
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    const text = await res.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      data = { rawText: text.slice(0, 600) }
    }
    return { ok: res.ok, status: res.status, data }
  } finally {
    clearTimeout(timer)
  }
}

function extractGeminiImage(data) {
  const candidates = data?.candidates || []
  const notes = []
  for (const cand of candidates) {
    const parts = cand?.content?.parts || []
    for (const p of parts) {
      const inline = p.inlineData || p.inline_data
      if (inline?.data) {
        return {
          buffer: Buffer.from(inline.data, 'base64'),
          mimeType: inline.mimeType || inline.mime_type || 'image/png',
          notes,
          finishReason: cand.finishReason || null,
        }
      }
      if (p.text) notes.push(p.text)
    }
    if (cand.finishReason && cand.finishReason !== 'STOP') {
      notes.push(`finishReason=${cand.finishReason}`)
    }
  }
  if (data?.promptFeedback?.blockReason) {
    notes.push(`blockReason=${data.promptFeedback.blockReason}`)
  }
  return { buffer: null, mimeType: null, notes, finishReason: candidates[0]?.finishReason || null }
}

async function generateViaGemini({ model, prompt, refs = [], aspect = '3:2', size = '2K', out }) {
  const apiKey = loadGeminiApiKey()
  const parts = []
  for (const refPath of refs) {
    if (!fs.existsSync(refPath)) {
      throw new Error(`Reference image not found: ${refPath}`)
    }
    const b64 = fs.readFileSync(refPath).toString('base64')
    parts.push({
      inlineData: {
        mimeType: guessMime(refPath),
        data: b64,
      },
    })
  }
  parts.push({ text: prompt })

  const imageConfigFull = {}
  if (aspect) imageConfigFull.aspectRatio = aspect
  if (size) imageConfigFull.imageSize = size

  // Ordered fallback configs in case a model rejects imageSize or IMAGE-only modality
  const attempts = [
    {
      label: 'IMAGE+imageConfig(aspect,size)',
      config: {
        responseModalities: ['IMAGE'],
        ...(Object.keys(imageConfigFull).length ? { imageConfig: imageConfigFull } : {}),
      },
    },
    {
      label: 'TEXT+IMAGE+imageConfig(aspect,size)',
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
        ...(Object.keys(imageConfigFull).length ? { imageConfig: imageConfigFull } : {}),
      },
    },
    {
      label: 'TEXT+IMAGE+imageConfig(aspect)',
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
        ...(aspect ? { imageConfig: { aspectRatio: aspect } } : {}),
      },
    },
    {
      label: 'TEXT+IMAGE(bare)',
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    },
  ]

  let lastErr = null
  let usedConfig = null
  const t0 = Date.now()

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i]
    const resp = await callGeminiOnce(model, apiKey, parts, attempt.config)
    if (!resp.ok) {
      const msg = resp.data?.error?.message || resp.data?.rawText || JSON.stringify(resp.data).slice(0, 400)
      lastErr = `HTTP ${resp.status} (${attempt.label}): ${msg}`
      // Only fall back on 400 schema/param errors; don't silently mask 401/403/429/5xx
      if (resp.status === 400 && i < attempts.length - 1) {
        continue
      }
      throw new Error(`Gemini API error for ${model}: ${lastErr}`)
    }
    const extracted = extractGeminiImage(resp.data)
    if (extracted.buffer) {
      usedConfig = attempt.label
      saveImageBuffer(extracted.buffer, extracted.mimeType, out)
      const elapsed_ms = Date.now() - t0
      const dims = getImageDimensions(out)
      return {
        provider: 'gemini',
        model,
        config_used: usedConfig,
        elapsed_ms,
        width: dims.width,
        height: dims.height,
        mime: extracted.mimeType,
        out: path.resolve(out),
        notes: extracted.notes.length ? extracted.notes.join(' | ').slice(0, 400) : undefined,
      }
    }
    lastErr = `No image returned (${attempt.label}): ${extracted.notes.join(' | ') || 'empty candidates'}`
    if (i < attempts.length - 1) continue
  }

  throw new Error(`Gemini returned no image for ${model}: ${lastErr}`)
}

function generateViaWavespeed({ model, prompt, refs = [], aspect = '3:2', size = '2K', out }) {
  const wsEntry = WAVESPEED_MODELS[model] || WAVESPEED_MODELS['gemini-3-pro-image']
  const t0 = Date.now()
  const refUrls = []
  if (refs.length > 0) {
    const upOut = execFileSync('wavespeed', ['upload', '--json', ...refs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    try {
      const parsed = JSON.parse(upOut)
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.uploads)
          ? parsed.uploads
          : Array.isArray(parsed.urls)
            ? parsed.urls
            : Array.isArray(parsed.files)
              ? parsed.files
              : parsed.url
                ? [parsed.url]
                : []
      for (const it of items) {
        const u = typeof it === 'string' ? it : it?.url || it?.download_url
        if (u) refUrls.push(u)
      }
    } catch {
      // Fallback: extract any URLs from stdout
    }
    if (refUrls.length === 0) {
      for (const line of upOut.split(/\r?\n/)) {
        const m = line.match(/https?:\/\/[^\s"'<>]+/)
        if (m) refUrls.push(m[0])
      }
    }
    if (refUrls.length !== refs.length) {
      throw new Error(`wavespeed upload returned ${refUrls.length} URLs for ${refs.length} refs: ${upOut.slice(0, 300)}`)
    }
  }
  const wsModel = refUrls.length > 0 ? wsEntry.edit : wsEntry.t2i
  const inputObj = {
    prompt,
    aspect_ratio: aspect,
    resolution: size.toLowerCase(),
    output_format: 'png',
  }
  if (refUrls.length > 0) inputObj.images = refUrls

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-ws-'))
  const inputFile = path.join(tmpDir, 'input.json')
  fs.writeFileSync(inputFile, JSON.stringify(inputObj, null, 2))
  try {
    const raw = execFileSync(
      'wavespeed',
      ['run', wsModel, '--input-file', inputFile, '--download', `${tmpDir}/out-{index}.{ext}`, '--json'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 20 * 1024 * 1024 }
    )
    const files = fs.readdirSync(tmpDir).filter((f) => f.startsWith('out-'))
    if (!files.length) {
      throw new Error(`wavespeed produced no output file: ${raw.slice(0, 300)}`)
    }
    const srcBuf = fs.readFileSync(path.join(tmpDir, files[0]))
    saveImageBuffer(srcBuf, guessMime(files[0]), out)
    const elapsed_ms = Date.now() - t0
    const dims = getImageDimensions(out)
    return {
      provider: 'wavespeed',
      model: wsModel,
      elapsed_ms,
      width: dims.width,
      height: dims.height,
      out: path.resolve(out),
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

function findBrainImage(convId) {
  if (!convId) return null
  for (const root of ['.gemini/antigravity-cli/brain', '.gemini/antigravity/brain']) {
    const brainDir = path.join(os.homedir(), root, convId)
    if (!fs.existsSync(brainDir)) continue
    const found = fs
      .readdirSync(brainDir)
      .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
      .map((f) => {
        const p = path.join(brainDir, f)
        return { p, mtime: fs.statSync(p).mtimeMs, size: fs.statSync(p).size }
      })
      .filter((x) => x.size > 0)
      .sort((a, b) => b.mtime - a.mtime)
    if (found.length) return found[0].p
  }
  return null
}

async function generateViaAgy({ prompt, refs = [], aspect = '3:2', out }) {
  const agyBin = process.env.AGY_BIN || 'agy'
  const agyModel = process.env.AGY_IMAGE_WRAPPER_MODEL || 'gemini-3.8-flash-low'
  const absRefs = refs.map((r) => {
    const abs = path.resolve(r)
    if (!fs.existsSync(abs)) throw new Error(`Reference image not found: ${r}`)
    return abs
  })
  const t0 = Date.now()
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-agy-'))
  try {
    const refLines = absRefs.length
      ? `\nReference images (pass ALL of these exact paths in ImagePaths in this order):\n${absRefs.map((p) => `- ${p}`).join('\n')}\n`
      : ''
    const wrapperPrompt = [
      'Do not run any shell commands.',
      'Invoke the built-in image-generator subagent (Nano Banana) ONCE to make exactly one image from the brief below.',
      `Target aspect ratio: ${aspect}.`,
      refLines,
      'Brief:',
      prompt,
      '',
      'After the image-generator subagent replies, output ONLY the exact absolute file path of the generated image on a single line and nothing else.',
    ].join('\n')

    const addDirs = [...new Set(absRefs.map((p) => path.dirname(p)))]
    const args = [
      '--disable-slash-commands',
      '--model',
      agyModel,
      '--print-timeout',
      '180s',
      '--output-format',
      'json',
    ]
    for (const d of addDirs) args.push('--add-dir', d)
    // Put --print=<prompt> last so prompts beginning with '-' are never parsed as flags
    args.push(`--print=${wrapperPrompt}`)

    const raw = execFileSync(agyBin, args, {
      cwd: tmpDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 20 * 1024 * 1024,
    })

    // Parse JSON payload (agy may print warnings before the final JSON line)
    let respText = raw
    let convId = null
    for (const line of raw.split(/\r?\n/).reverse()) {
      const trimmed = line.trim()
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          const obj = JSON.parse(trimmed)
          if (typeof obj.response === 'string') {
            respText = obj.response
            convId = obj.conversation_id || null
            break
          }
        } catch {
          // keep scanning
        }
      }
    }

    const matches = [...respText.matchAll(/(\/[^\s"'<>`]+\.(?:png|jpe?g|webp))/gi)].map((m) => m[1])
    let imgPath = matches.reverse().find((p) => fs.existsSync(p))
    // --print can occasionally return before the image-generator subagent finishes writing to the brain dir: poll up to 60s
    if (!imgPath && convId) {
      const deadline = Date.now() + 60_000
      while (!imgPath && Date.now() < deadline) {
        imgPath = findBrainImage(convId)
        if (!imgPath) await new Promise((r) => setTimeout(r, 1000))
      }
    }
    if (!imgPath || !fs.existsSync(imgPath)) {
      throw new Error(`agy image-generator produced no readable image path. Response: ${respText.slice(0, 400)}`)
    }

    const srcBuf = fs.readFileSync(imgPath)
    saveImageBuffer(srcBuf, guessMime(imgPath), out)
    const elapsed_ms = Date.now() - t0
    const dims = getImageDimensions(out)
    return {
      provider: 'agy',
      model: 'antigravity:image-generator',
      elapsed_ms,
      width: dims.width,
      height: dims.height,
      out: path.resolve(out),
      agy_conversation_id: convId || undefined,
      agy_source: imgPath,
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

export function analyzeParity(pngPath, cellsJson = null) {
  const pyScript = `
import json, os, sys, subprocess
import numpy as np
from PIL import Image

path = sys.argv[1]
cells_path = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] else None
im = np.asarray(Image.open(path).convert('RGBA')).astype(float)
H, W, _ = im.shape

# 1. Raw edge parity (same metric as codex/parity.py)
raw_parity = []
for ax in (1, 0):
    d = np.abs(np.diff(im, axis=ax)).sum(-1) > 40
    idx = np.nonzero(d)[ax] if ax == 1 else np.nonzero(d)[0]
    if len(idx) == 0:
        raw_parity.append(0.5)
    else:
        p = float((idx % 2).mean())
        raw_parity.append(round(max(p, 1.0 - p), 3))

# 2. Estimate effective pixel pitch via 1D edge-interval autocorrelation & block flatness
# Compute vertical & horizontal gradient energy profiles
gx = np.abs(np.diff(im[..., :3], axis=1)).sum(-1).mean(axis=0)  # len W-1
gy = np.abs(np.diff(im[..., :3], axis=0)).sum(-1).mean(axis=1)  # len H-1

def est_pitch_1d(profile, pmin=2, pmax=24):
    # Normalize
    v = profile - profile.mean()
    if np.allclose(v, 0):
        return 1.0, 0.0
    # Score candidate integer & half-integer periods by phase-aligned peak contrast
    best_p, best_score = 1.0, 0.0
    # Compute autocorrelation at lags 2..pmax
    ac = np.correlate(v, v, mode='full')[len(v)-1:]
    if ac[0] <= 0:
        return 1.0, 0.0
    ac = ac / ac[0]
    # Also test periodic phase-locked edge energy for pitches 2..pmax
    scores = []
    for p in range(pmin, min(pmax + 1, len(profile) // 8)):
        # mean energy at best phase vs overall mean
        best_phase_mean = max(profile[ph::p].mean() for ph in range(p))
        ratio = best_phase_mean / (profile.mean() + 1e-6)
        scores.append((ratio, p, float(ac[p]) if p < len(ac) else 0.0))
    # Prefer smallest strong pitch where ratio > 1.35 and ac > 0.15, else max ratio
    if not scores:
        return 1.0, 0.0
    # Check peaks
    top_ratio = max(s[0] for s in scores)
    if top_ratio < 1.25:
        return 1.0, round(top_ratio, 3)
    # Pick smallest pitch within 92% of top_ratio (avoids picking 2*pitch harmonic)
    for ratio, p, a in scores:
        if ratio >= 0.90 * top_ratio and ratio >= 1.25:
            return float(p), round(ratio, 3)
    scores.sort(reverse=True)
    return float(scores[0][1]), round(scores[0][0], 3)

px, sx = est_pitch_1d(gx)
py, sy = est_pitch_1d(gy)

# 3. Downsample at estimated pitch (if >= 2) and compute cut parity
est_pitch = round((px + py) / 2.0, 2) if (px >= 2 and py >= 2 and abs(px - py) <= 2) else round(max(px, py), 2)
grid_parity = None
grid_dims = None
if est_pitch >= 2:
    p_int = max(2, int(round(est_pitch)))
    # Pick best phase in 0..p_int-1 where edge profile peaks
    phx = int(np.argmax([gx[ph::p_int].mean() for ph in range(p_int)]))
    phy = int(np.argmax([gy[ph::p_int].mean() for ph in range(p_int)]))
    # Sample centers between edges
    cx = np.arange(phx + 1 + p_int // 2, W, p_int)
    cy = np.arange(phy + 1 + p_int // 2, H, p_int)
    cx = cx[cx < W]
    cy = cy[cy < H]
    sub = im[np.ix_(cy, cx)]
    gp = []
    for ax in (1, 0):
        d = np.abs(np.diff(sub, axis=ax)).sum(-1) > 40
        idx = np.nonzero(d)[ax] if ax == 1 else np.nonzero(d)[0]
        if len(idx) == 0:
            gp.append(0.5)
        else:
            p = float((idx % 2).mean())
            gp.append(round(max(p, 1.0 - p), 3))
    grid_parity = gp
    grid_dims = [int(sub.shape[1]), int(sub.shape[0])]

# 4. Crispness / block flatness at detected pitch (median within-block std dev)
flatness_std = None
if est_pitch >= 2:
    p_int = max(2, int(round(est_pitch)))
    phx = int(np.argmax([gx[ph::p_int].mean() for ph in range(p_int)]))
    phy = int(np.argmax([gy[ph::p_int].mean() for ph in range(p_int)]))
    # Trim to whole blocks and inspect interior (skip 1px border if p>=4)
    x0, y0 = phx + 1, phy + 1
    nx, ny = (W - x0) // p_int, (H - y0) // p_int
    if nx > 4 and ny > 4:
        crop = im[y0:y0 + ny*p_int, x0:x0 + nx*p_int, :3].reshape(ny, p_int, nx, p_int, 3)
        if p_int >= 4:
            crop = crop[:, 1:-1, :, 1:-1, :]
        # std within each block across foreground-ish or non-flat blocks
        stds = crop.std(axis=(1, 3)).mean(axis=-1)
        # Filter out flat background blocks (look at upper quartile of block variance or non-background)
        bg = im[0, 0, :3]
        dist_bg = np.abs(crop.mean(axis=(1, 3)) - bg).sum(-1) > 25
        if dist_bg.sum() > 20:
            flatness_std = round(float(np.median(stds[dist_bg])), 2)
        else:
            flatness_std = round(float(np.median(stds)), 2)

# 5. Background cleanliness (corner color + near-corner drift)
corners = np.array([im[2, 2, :3], im[2, W-3, :3], im[H-3, 2, :3], im[H-3, W-3, :3]])
bg_med = np.median(corners, axis=0)
bg_hex = '#%02x%02x%02x' % tuple(int(round(c)) for c in bg_med)
border = np.concatenate([im[:4, :, :3].reshape(-1, 3), im[-4:, :, :3].reshape(-1, 3),
                         im[:, :4, :3].reshape(-1, 3), im[:, -4:, :3].reshape(-1, 3)], axis=0)
bg_max_err = round(float(np.abs(border - bg_med).max()), 1)
bg_exact_pct = round(float((np.abs(border - bg_med).max(axis=-1) <= 4).mean() * 100.0), 1)

result = {
    'width': W,
    'height': H,
    'raw_parity_xy': raw_parity,
    'est_pitch_x': px,
    'est_pitch_y': py,
    'est_pitch': est_pitch,
    'pitch_lock_strength_xy': [sx, sy],
    'grid_dims': grid_dims,
    'grid_parity_xy': grid_parity,
    'fg_block_interior_std': flatness_std,
    'bg_hex': bg_hex,
    'bg_border_exact_pct': bg_exact_pct,
    'bg_border_max_err': bg_max_err,
}

# Optional: if cells.json provided, run codex/cut2.py + codex/parity.py into a temp dir
if cells_path and os.path.exists(cells_path):
    import tempfile
    codex_dir = os.path.join(os.path.dirname(os.path.abspath(sys.argv[3])), 'codex')
    with tempfile.TemporaryDirectory(prefix='nb-parity-') as td:
        cut_out = subprocess.run(['python3', os.path.join(codex_dir, 'cut2.py'), path, cells_path, td],
                                 capture_output=True, text=True)
        pngs = sorted([os.path.join(td, f) for f in os.listdir(td) if f.endswith('.png')])
        if pngs:
            par_out = subprocess.run(['python3', os.path.join(codex_dir, 'parity.py'), *pngs],
                                     capture_output=True, text=True)
            result['cut2_parity'] = par_out.stdout.strip().splitlines()
        result['cut2_log'] = cut_out.stdout.strip().splitlines()[-4:]

print(json.dumps(result))
`
  const raw = execFileSync('python3', ['-c', pyScript, pngPath, cellsJson || '', __filename], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  })
  return JSON.parse(raw.trim())
}

export function uploadToFixerArt({ filePath, slug, game = 'neon-shrine', role = 'sheet', prompt = '' }) {
  const args = ['put', filePath, '--game', game, '--asset', slug, '--role', role]
  if (prompt) args.push('--prompt', prompt.slice(0, 2000))
  const out = execFileSync('fixerart', args, { encoding: 'utf8' }).trim()
  return out
}

export async function generateImage(opts) {
  const model = resolveModel(opts.model || 'pro')
  const provider = (opts.provider || 'agy').toLowerCase()
  const prompt = opts.prompt || (opts.promptFile ? fs.readFileSync(opts.promptFile, 'utf8').trim() : '')
  if (!prompt) throw new Error('Missing prompt (use --prompt or --prompt-file)')
  if (!opts.out) throw new Error('Missing output path (use --out <path.png>)')

  let res
  if (provider === 'agy') {
    res = await generateViaAgy({
      prompt,
      refs: opts.refs || [],
      aspect: opts.aspect || '3:2',
      out: opts.out,
    })
  } else if (provider === 'gemini') {
    res = await generateViaGemini({
      model,
      prompt,
      refs: opts.refs || [],
      aspect: opts.aspect || '3:2',
      size: opts.size || '2K',
      out: opts.out,
    })
  } else if (provider === 'wavespeed') {
    res = generateViaWavespeed({
      model,
      prompt,
      refs: opts.refs || [],
      aspect: opts.aspect || '3:2',
      size: opts.size || '2K',
      out: opts.out,
    })
  } else if (provider === 'auto') {
    // Subscription-first: Antigravity (agy) -> direct Gemini API. Never falls back to paid WaveSpeed silently.
    try {
      res = await generateViaAgy({
        prompt,
        refs: opts.refs || [],
        aspect: opts.aspect || '3:2',
        out: opts.out,
      })
    } catch (err) {
      process.stderr.write(`[nanobanana] agy unavailable (${err.message.slice(0, 140)}); falling back to gemini API...\n`)
      res = await generateViaGemini({
        model,
        prompt,
        refs: opts.refs || [],
        aspect: opts.aspect || '3:2',
        size: opts.size || '2K',
        out: opts.out,
      })
      res.fallback_from = 'agy'
    }
  } else {
    throw new Error(`Unknown provider "${provider}" (expected agy, gemini, wavespeed, or auto)`)
  }

  if (opts.parity) {
    res.parity = analyzeParity(res.out, opts.cells || null)
  }

  if (opts.uploadSlug) {
    res.upload = uploadToFixerArt({
      filePath: res.out,
      slug: opts.uploadSlug,
      game: opts.game || 'neon-shrine',
      role: opts.role || 'sheet',
      prompt,
    })
  }

  return res
}

function parseArgs(argv) {
  const opts = {
    model: 'pro',
    provider: 'agy',
    aspect: '3:2',
    size: '2K',
    refs: [],
    json: false,
    parity: false,
    game: 'neon-shrine',
    role: 'sheet',
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Flag ${a} requires a value`)
      return argv[++i]
    }
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--model' || a === '-m') opts.model = next()
    else if (a === '--prompt' || a === '-p') opts.prompt = next()
    else if (a === '--prompt-file' || a === '-f') opts.promptFile = next()
    else if (a === '--ref' || a === '-r' || a === '-i') opts.refs.push(next())
    else if (a === '--aspect' || a === '-a') opts.aspect = next()
    else if (a === '--size' || a === '-s') opts.size = next()
    else if (a === '--out' || a === '-o') opts.out = next()
    else if (a === '--provider') opts.provider = next()
    else if (a === '--json') opts.json = true
    else if (a === '--parity') opts.parity = true
    else if (a === '--cells') opts.cells = next()
    else if (a === '--upload-slug') opts.uploadSlug = next()
    else if (a === '--game') opts.game = next()
    else if (a === '--role') opts.role = next()
    else throw new Error(`Unknown argument: ${a}`)
  }
  return opts
}

function printHelp() {
  console.log(`nanobanana.mjs — Nano Banana Pro / 2.1 / 2 art generator for Neon Shrine

Options:
  --model, -m <spec>       pro (default, gemini-3-pro-image) | 2.1 (gemini-nano-banana-2.1)
                           | 2 (gemini-3.1-flash-image) | lite | <full-model-id>
  --prompt, -p <text>      Prompt text
  --prompt-file, -f <path> Read prompt from file (use - for stdin)
  --ref, -r <path>         Reference image (repeatable; attached in order BEFORE prompt)
  --aspect, -a <ratio>     1:1 | 3:2 (default) | 2:3 | 16:9 | 4:3 | 3:4 | 9:16
  --size, -s <tier>        1K | 2K (default) | 4K
  --out, -o <path.png>     Output image path
  --provider <name>        agy (default, Antigravity subscription $0) | gemini | wavespeed (opt-in) | auto (agy -> gemini)
  --parity                 Analyze pixel pitch, parity x/y, block flatness, and bg cleanliness
  --cells <cells.json>     With --parity, also run codex/cut2.py + codex/parity.py
  --upload-slug <slug>     Upload output via fixerart put --asset <slug>
  --game <slug>            fixerart game (default: neon-shrine)
  --role <role>            fixerart role (default: sheet)
  --json                   Print machine-readable JSON result`)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }
  if (opts.promptFile === '-') {
    opts.prompt = fs.readFileSync(0, 'utf8').trim()
    delete opts.promptFile
  }
  const res = await generateImage(opts)
  if (opts.json) {
    console.log(JSON.stringify(res, null, 2))
  } else {
    const secs = (res.elapsed_ms / 1000).toFixed(1)
    console.log(
      `[nanobanana] ${res.model} (${res.provider}) -> ${res.out} (${res.width}x${res.height}) in ${secs}s`
    )
    if (res.parity) {
      const p = res.parity
      console.log(
        `[parity] raw=${p.raw_parity_xy.join('/')} est_pitch=${p.est_pitch} (x=${p.est_pitch_x}, y=${p.est_pitch_y}, lock=${p.pitch_lock_strength_xy.join('/')}) ` +
          `grid=${p.grid_dims ? p.grid_dims.join('x') : 'n/a'} grid_parity=${p.grid_parity_xy ? p.grid_parity_xy.join('/') : 'n/a'} ` +
          `fg_std=${p.fg_block_interior_std ?? 'n/a'} bg=${p.bg_hex} (${p.bg_border_exact_pct}% exact, max_err=${p.bg_border_max_err})`
      )
    }
    if (res.upload) {
      console.log(`[upload] ${res.upload}`)
    }
  }
}

const isMain = (() => {
  if (!process.argv[1]) return false
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename)
  } catch {
    return path.resolve(process.argv[1]) === __filename
  }
})()

if (isMain) {
  main().catch((err) => {
    console.error(`[nanobanana] ERROR: ${err.message}`)
    process.exit(1)
  })
}
