<template>
  <canvas ref="canvas" class="lb-pix" :class="{ 'lb-pix--empty': !drawn }" :width="n" :height="n" aria-hidden="true" />
</template>

<script setup lang="ts">
/**
 * A pilot portrait as pixel art: the painting shrunk into an n×n canvas and
 * shown scaled up with `image-rendering: pixelated`, so it sits on the same
 * grid as the pixel font. When no painted portrait exists (avatar painting is
 * off), a deterministic Neon Coast space-pilot helmet sprite is drawn from
 * `seed` so every pilot on the podium and board has a crisp pixel identity.
 */
const props = withDefaults(defineProps<{ src?: string | null; n?: number; seed?: string | null }>(), {
  src: null,
  n: 12,
  seed: null,
})

const canvas = ref<HTMLCanvasElement | null>(null)
const drawn = ref(false)
let token = 0

const HELMET_THEMES: readonly { shell: string; shade: string; visor: string; glint: string; crest: string }[] = [
  { shell: '#2ff3ff', shade: '#1a9fc4', visor: '#ff2fa0', glint: '#fff4ff', crest: '#ffd23f' },
  { shell: '#ff2fa0', shade: '#b01874', visor: '#2ff3ff', glint: '#fff4ff', crest: '#ffd23f' },
  { shell: '#ffd23f', shade: '#c4861c', visor: '#2ff3ff', glint: '#fff4ff', crest: '#ff2fa0' },
  { shell: '#9a4ff0', shade: '#54259e', visor: '#ffd23f', glint: '#fff1b0', crest: '#2ff3ff' },
  { shell: '#3fd8b0', shade: '#1f7a6e', visor: '#ff8a3d', glint: '#fff4ff', crest: '#ffd23f' },
  { shell: '#ff8a3d', shade: '#b0543a', visor: '#2ff3ff', glint: '#fff4ff', crest: '#fff1b0' },
  { shell: '#cfc6ff', shade: '#7a70a8', visor: '#ff2fa0', glint: '#fff4ff', crest: '#2ff3ff' },
  { shell: '#b6ff4a', shade: '#4f9a2a', visor: '#9a4ff0', glint: '#fff4ff', crest: '#2ff3ff' },
]

/** 12×12 retro arcade pilot helmet templates (4 crest variants). */
const HELMET_BASE: readonly string[][] = [
  // Classic crest
  [
    '.....CC.....',
    '...kkCCkk...',
    '..kSSSSSSk..',
    '.kSSCCCCSSk.',
    '.kSvvvvvvSk.',
    '.kSvgvvvVSk.',
    '.kSvvvvvvSk.',
    '.kSSddddSSk.',
    '..kSddddSk..',
    '..kkSSSSkk..',
    '.kddkSSkddk.',
    '.kkkkkkkkkk.',
  ],
  // Twin ear-fins
  [
    '....kkkk....',
    '...kSSSSk...',
    '.kkSSSSSSkk.',
    'kCkSSCCSSkCk',
    'kCkSvvvvSkCk',
    '.kSvvgvVVSk.',
    '.kSvvvvvvSk.',
    '.kSSddddSSk.',
    '..kSddddSk..',
    '..kkSSSSkk..',
    '.kddkCCkddk.',
    '.kkkkkkkkkk.',
  ],
  // Crowned visor
  [
    '..k..kk..k..',
    '..kCkCCkCk..',
    '..kSSSSSSk..',
    '.kSSSSSSSSk.',
    '.kSvvvvvvSk.',
    '.kSvgvvvVSk.',
    '.kSSvvvvSSk.',
    '.kSSddddSSk.',
    '..kSddddSk..',
    '..kkSSSSkk..',
    '.kddkSSkddk.',
    '.kkkkkkkkkk.',
  ],
  // Antenna ace
  [
    '.....kC.....',
    '.....kC.....',
    '...kkSSkk...',
    '..kSSSSSSk..',
    '.kSvvvvvvSk.',
    '.kSvgvvvVSk.',
    '.kSvvvvvvSk.',
    '.kSSddddSSk.',
    '..kSddddSk..',
    '..kkSSSSkk..',
    '.kddkCCkddk.',
    '.kkkkkkkkkk.',
  ],
]

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function drawPilotFallback(g: CanvasRenderingContext2D, n: number, seed: string): void {
  const h = hashStr(seed.toUpperCase())
  const theme = HELMET_THEMES[h % HELMET_THEMES.length]!
  const rows = HELMET_BASE[(h >>> 4) % HELMET_BASE.length]!

  g.imageSmoothingEnabled = false
  g.fillStyle = '#140b26'
  g.fillRect(0, 0, n, n)

  // Center the 12×12 helmet inside n×n (so n=12 fills 1:1, n=16 has a clean 2px badge margin).
  const off = Math.floor((n - 12) / 2)
  const pal: Record<string, string> = {
    k: '#0b0616',
    S: theme.shell,
    d: theme.shade,
    v: theme.visor,
    V: theme.shade,
    g: theme.glint,
    C: theme.crest,
  }
  for (let y = 0; y < 12; y++) {
    const row = rows[y]!
    for (let x = 0; x < 12; x++) {
      const ch = row[x]!
      if (ch === '.') continue
      const col = pal[ch]
      if (!col) continue
      g.fillStyle = col
      g.fillRect(off + x, off + y, 1, 1)
    }
  }
  drawn.value = true
}

function paint(): void {
  const c = canvas.value
  if (!c) return
  const g = c.getContext('2d')
  if (!g) return
  const mine = ++token
  g.clearRect(0, 0, c.width, c.height)
  drawn.value = false

  if (!props.src) {
    if (props.seed) drawPilotFallback(g, props.n, props.seed)
    return
  }

  // Show deterministic pixel helmet immediately while the painted portrait loads.
  if (props.seed) drawPilotFallback(g, props.n, props.seed)

  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    if (mine !== token || !canvas.value) return
    const s = Math.min(img.naturalWidth, img.naturalHeight)
    const sx = (img.naturalWidth - s) / 2
    const sy = (img.naturalHeight - s) / 2
    const mid = document.createElement('canvas')
    mid.width = mid.height = props.n * 4
    const mg = mid.getContext('2d')!
    mg.imageSmoothingQuality = 'high'
    mg.drawImage(img, sx, sy, s, s, 0, 0, mid.width, mid.height)
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    g.clearRect(0, 0, c.width, c.height)
    g.drawImage(mid, 0, 0, props.n, props.n)
    drawn.value = true
  }
  img.src = props.src
}

onMounted(paint)
watch(() => [props.src, props.n, props.seed], () => nextTick(paint))
</script>

<style scoped>
.lb-pix {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}

/* No picture and no seed: a dark square with a faint pixel checker. */
.lb-pix--empty {
  background:
    conic-gradient(#1c1030 25%, #140b26 0 50%, #1c1030 0 75%, #140b26 0) 0 0 / 4px 4px;
}
</style>
