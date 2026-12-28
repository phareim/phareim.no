<template>
  <!-- P5: THE TEST CARD — retro broadcast calibration overlay for DEV MODE self-benchmarking. -->
  <div v-if="ui.phase === 'intro'" class="tc-overlay tc-intro" role="status" aria-live="polite">
    <div class="tc-slate px-box px-box--pink">
      <div class="tc-slate-top">
        <span class="tc-badge">TEST CARD</span>
        <span v-if="!ui.aa" class="tc-badge tc-badge--warn">NO AA</span>
      </div>
      <p class="tc-lead">TEST CARD. PUT THE PHONE DOWN FLAT. DO NOT ADJUST YOUR SET. ONE MINUTE.</p>
      <div class="tc-actions">
        <button type="button" class="px-btn tc-btn" @click="emit('back')">BACK</button>
      </div>
    </div>
  </div>

  <div v-else-if="ui.phase === 'running'" class="tc-running" role="status" aria-live="polite">
    <div class="tc-hud">
      <div class="tc-hud-left">
        <span class="tc-hud-label">{{ ui.banner }}</span>
        <span v-if="!ui.aa" class="tc-badge tc-badge--warn">NO AA</span>
        <span class="tc-pips" aria-hidden="true">
          <i
            v-for="n in ui.total"
            :key="n"
            class="tc-pip"
            :class="{ 'is-done': n < ui.station, 'is-now': n === ui.station }"
          />
        </span>
      </div>
      <button type="button" class="px-btn tc-btn tc-btn--abort" @click="emit('back')">BACK</button>
    </div>
  </div>

  <section v-else class="tc-overlay tc-done" role="dialog" aria-modal="true" aria-label="NEON SHRINE TEST CARD">
    <div class="tc-stage">
      <canvas ref="cardCanvas" class="tc-canvas" aria-hidden="true" />
    </div>

    <footer class="tc-foot">
      <div v-if="ui.report" class="tc-metrics" aria-label="Test card metrics">
        <span>FIRST <b>{{ Math.round(ui.report.firstPictureMs) }}MS</b></span>
        <span>{{ ui.report.viewport.w }}×{{ ui.report.viewport.h }} @{{ dprText }}X</span>
        <span>CANV <b>{{ ui.report.canvases.alive }}</b> ({{ ui.report.canvases.mb.toFixed(1) }}MB)</span>
        <span>LNK <b>{{ ui.report.totals.linkPrograms }}</b></span>
        <span>TEX <b>{{ texMb }}MB</b></span>
        <span v-if="doorSummary">DOOR <b>{{ doorSummary }}</b></span>
        <span v-if="roomSummary">ROOM <b>{{ roomSummary }}</b></span>
      </div>

      <div v-if="channelBadges.length" class="tc-channels" aria-label="Station 4 channel trials">
        <span class="tc-ch-tag">CH</span>
        <span v-for="ch in channelBadges" :key="ch.label" class="tc-ch-item">
          {{ ch.label }} <b>{{ ch.val }}</b>
        </span>
      </div>

      <p
        class="tc-status"
        :class="{ 'tc-status--ok': sentOk || copied, 'tc-status--err': sendFailed && !copied && !sentOk }"
        role="status"
        aria-live="polite"
      >
        {{ statusLine }}
      </p>

      <div class="tc-actions">
        <button
          v-if="fbAllowed"
          type="button"
          class="px-btn px-btn--pink tc-btn"
          :disabled="sending || sentOk"
          @click="onSend"
        >
          {{ sending ? 'SENDING...' : sentOk ? 'SENT' : 'SEND' }}
        </button>
        <button
          v-if="!fbAllowed || sendFailed"
          type="button"
          class="px-btn tc-btn tc-btn--cool"
          @click="onCopy"
        >
          COPY
        </button>
        <button type="button" class="px-btn tc-btn" @click="emit('again')">AGAIN</button>
        <button type="button" class="px-btn tc-btn" @click="emit('back')">BACK</button>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CardReport } from './meter'
import type { CardUiState } from './run'

const props = defineProps<{
  ui: CardUiState
  fbAllowed: boolean
  sendReport: (shot: string, text: string, meta: Record<string, unknown>) => Promise<{ ok: boolean; reason?: string }>
}>()

const emit = defineEmits<{
  again: []
  back: []
}>()

/** Eight station bar inks drawn from Neon Shrine's world palette. */
const BAR_INKS = [
  '#ffe6a8', // 1 Terrace
  '#2ff3ff', // 2 Square
  '#7dffb8', // 3 Whisper Woods
  '#ff8a3d', // 4 Wildwood Camp
  '#f6efe2', // 5 Paperwood
  '#b47cff', // 6 Shrine
  '#ffd23f', // 7 Understory
  '#ff6eb8', // 8 Tape Flip
] as const

const TARGET_MS = 16.7
const OVER_PINK = '#ff2fa0'
const CREAM = '#fff4de'
const DEEP = '#160e37'
const LAST_CARD_KEY = 'zelda.card.last'

const cardCanvas = ref<HTMLCanvasElement | null>(null)
const sending = ref(false)
const sentOk = ref(false)
const sendFailed = ref(false)
const copied = ref(false)

const dprText = computed(() => {
  const d = props.ui.report?.dpr ?? 1
  return (Math.round(d * 10) / 10).toString()
})
const texMb = computed(() => {
  const b = props.ui.report?.totals.texBytes ?? 0
  return (b / (1024 * 1024)).toFixed(1)
})
const doorSummary = computed(() => {
  const doors = props.ui.report?.doorMs ?? []
  if (!doors.length) return ''
  const sorted = doors.slice().sort((a, b) => a - b)
  const med = Math.round(sorted[sorted.length >> 1]!)
  const max = Math.round(sorted[sorted.length - 1]!)
  return doors.length === 1 ? `${med}MS` : `${med}/${max}MS`
})
const roomSummary = computed(() => {
  const st = props.ui.report?.stations ?? []
  const probed = st.filter(s => s.room !== null)
  if (!probed.length) return ''
  return probed.map(s => `${s.index}:X${s.room}`).join(' ')
})
const channelBadges = computed(() => {
  const ch = props.ui.report?.channels ?? []
  return ch.map(c => ({
    label: c.label,
    val: `X${c.room} ${Math.round(c.medianMs)}MS`,
  }))
})
const statusLine = computed(() => {
  if (sending.value) return 'TRANSMITTING...'
  if (sentOk.value) return 'SENT. NORMAL SERVICE WILL RESUME.'
  if (copied.value) return 'COPIED. STAND BY.'
  if (sendFailed.value) return 'NO CARRIER. IT IS KEPT. TRY AGAIN LATER.'
  return props.ui.aa ? 'AGAIN RUNS WITHOUT ANTIALIASING' : 'NO ANTIALIASING ACTIVE'
})

function paintStripeField(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  g.fillStyle = DEEP
  g.fillRect(x, y, w, h)
  g.strokeStyle = 'rgba(255, 244, 222, 0.45)'
  g.lineWidth = 1
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  // Three bands of crisp 1px, 2px, and 3px alternating stripes to reveal sub-pixel grid shimmer on phones.
  const bands = [1, 2, 3]
  const bw = Math.floor((w - 4) / 3)
  const innerH = h - 4
  for (let b = 0; b < 3; b++) {
    const step = bands[b]!
    const bx = x + 2 + b * bw
    const runW = b === 2 ? w - 4 - b * bw : bw - 1
    g.fillStyle = CREAM
    for (let px = 0; px < runW; px += step * 2) {
      g.fillRect(bx + px, y + 2, Math.min(step, runW - px), Math.floor(innerH * 0.55))
    }
    g.fillStyle = '#2ff3ff'
    const hy0 = y + 2 + Math.floor(innerH * 0.55) + 1
    const hy1 = y + h - 2
    for (let py = hy0; py < hy1; py += step * 2) {
      g.fillRect(bx, py, runW, Math.min(step, hy1 - py))
    }
  }
}

function paintSunOnStick(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, stickBot: number) {
  // Kraft-paper stick cleanly starting right below the striped synthwave sun down onto the chart plinth.
  const stickW = Math.max(4, Math.round(r * 0.16))
  const stickTop = Math.round(cy + r)
  const stickH = Math.max(8, Math.round(stickBot - stickTop))
  g.fillStyle = '#5c3424'
  g.fillRect(Math.round(cx - stickW / 2) - 1, stickTop, stickW + 2, stickH)
  g.fillStyle = '#c8863a'
  g.fillRect(Math.round(cx - stickW / 2), stickTop, stickW, stickH)
  g.fillStyle = '#ffd98a'
  g.fillRect(Math.round(cx - stickW / 2), stickTop, Math.max(1, Math.floor(stickW * 0.35)), stickH)

  // Stepped synthwave sun disc with horizontal sunset cuts.
  const ir = Math.round(r)
  for (let dy = -ir; dy <= ir; dy++) {
    const k = (dy + ir) / (2 * ir)
    if (k > 0.44 && (dy + ir) % Math.max(4, Math.round(ir * 0.16)) < Math.max(1, Math.round(k * ir * 0.08))) continue
    const half = Math.floor(Math.sqrt(Math.max(0, ir * ir - dy * dy)))
    const col = k < 0.25 ? '#fff1b0' : k < 0.48 ? '#ffd23f' : k < 0.72 ? '#ff8a3d' : OVER_PINK
    g.fillStyle = col
    g.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1)
    g.fillStyle = CREAM
    g.fillRect(Math.round(cx - half) - 1, Math.round(cy + dy), 1, 1)
    g.fillRect(Math.round(cx + half), Math.round(cy + dy), 1, 1)
  }
}

function paintCard(report: CardReport) {
  const cv = cardCanvas.value
  if (!cv) return
  const parent = cv.parentElement
  if (!parent) return
  const cw = Math.max(320, Math.floor(parent.clientWidth))
  const ch = Math.max(240, Math.floor(parent.clientHeight))
  if (cv.width !== cw || cv.height !== ch) {
    cv.width = cw
    cv.height = ch
  }
  const g = cv.getContext('2d')
  if (!g) return
  g.imageSmoothingEnabled = false

  // 1. Dawn blue -> deep #160e37 broadcast backdrop.
  const bg = g.createLinearGradient(0, 0, 0, ch)
  bg.addColorStop(0, '#233b7a')
  bg.addColorStop(0.32, '#1d245c')
  bg.addColorStop(1, DEEP)
  g.fillStyle = bg
  g.fillRect(0, 0, cw, ch)

  // 2. Retro TV calibration square grid + center crosshairs.
  const cell = Math.max(20, Math.round(Math.min(cw, ch) / 14))
  g.fillStyle = 'rgba(255, 244, 222, 0.09)'
  for (let x = cw % cell >> 1; x < cw; x += cell) g.fillRect(x, 0, 1, ch)
  for (let y = ch % cell >> 1; y < ch; y += cell) g.fillRect(0, y, cw, 1)
  const cx = Math.floor(cw / 2)
  const cy = Math.floor(ch / 2)
  g.fillStyle = 'rgba(255, 244, 222, 0.22)'
  g.fillRect(cx, 0, 1, ch)
  g.fillRect(0, cy, cw, 1)

  // 3. Four corner 1/2/3px shimmer-check resolution stripe fields.
  const pad = Math.max(8, Math.round(Math.min(cw, ch) * 0.025))
  const fw = Math.min(72, Math.max(46, Math.round(cw * 0.16)))
  const fh = Math.min(44, Math.max(28, Math.round(ch * 0.085)))
  paintStripeField(g, pad, pad, fw, fh)
  paintStripeField(g, cw - pad - fw, pad, fw, fh)
  paintStripeField(g, pad, ch - pad - fh, fw, fh)
  paintStripeField(g, cw - pad - fw, ch - pad - fh, fw, fh)

  // 4. Full-height calibration circle touching top & bottom edges.
  const R = Math.floor(Math.min(cw - pad * 2, ch - pad * 2) / 2)
  g.save()
  g.beginPath()
  g.arc(cx, cy, R, 0, Math.PI * 2)
  g.fillStyle = 'rgba(22, 14, 55, 0.52)'
  g.fill()
  g.lineWidth = 2
  g.strokeStyle = CREAM
  g.stroke()
  g.beginPath()
  g.arc(cx, cy, Math.max(10, R - 6), 0, Math.PI * 2)
  g.lineWidth = 1
  g.strokeStyle = 'rgba(47, 243, 255, 0.45)'
  g.stroke()
  g.restore()

  // Broadcast ID banner at top inside the circle using the site's actual pixel face.
  const pxFont = getComputedStyle(cv).fontFamily || 'monospace'
  const compact = cw < 480
  g.textAlign = 'center'
  g.textBaseline = 'top'
  g.font = `${compact ? 11 : 14}px ${pxFont}`
  g.fillStyle = CREAM
  g.fillText('NEON SHRINE · TEST CARD', cx, cy - Math.round(R * 0.84))
  g.font = `${compact ? 10 : 12}px ${pxFont}`
  g.fillStyle = report.aa ? '#2ff3ff' : '#ffd23f'
  g.fillText(report.aa ? 'AA ON' : 'NO AA', cx, cy - Math.round(R * 0.71))

  // 5. Eight-bar chart frame + the coast's striped synthwave sun perched on its stick above it.
  const stations = report.stations
  const chartW = Math.round(Math.min(cw - pad * 2 - 12, R * 1.56))
  const chartH = Math.max(64, Math.round(R * 0.50))
  const chartX = Math.round(cx - chartW / 2)
  const chartTop = Math.round(cy + R * 0.10)
  const chartBot = chartTop + chartH

  const sunR = Math.max(16, Math.round(R * 0.2))
  const sunY = cy - Math.round(R * 0.28)
  paintSunOnStick(g, cx, sunY, sunR, chartTop - 12)

  // Backing plate with top headroom for room badges (`X1`..`X4`) and bottom ink legend ticks.
  g.fillStyle = 'rgba(11, 6, 22, 0.84)'
  g.fillRect(chartX - 6, chartTop - 12, chartW + 12, chartH + 38)
  g.strokeStyle = 'rgba(255, 244, 222, 0.35)'
  g.lineWidth = 1
  g.strokeRect(chartX - 5.5, chartTop - 11.5, chartW + 11, chartH + 37)

  const maxP95 = stations.reduce((m, s) => Math.max(m, s.p95Ms), 0)
  const ceilMs = Math.max(34, Math.ceil(maxP95 / 10) * 10)
  const yOf = (ms: number) => chartBot - Math.round((Math.min(ms, ceilMs) / ceilMs) * chartH)
  const lineY = yOf(TARGET_MS)

  const count = Math.max(1, stations.length)
  const gap = compact ? 4 : 8
  const barW = Math.max(8, Math.floor((chartW - gap * (count - 1)) / count))
  const usedW = barW * count + gap * (count - 1)
  const bx0 = chartX + Math.floor((chartW - usedW) / 2)

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i]!
    const bx = bx0 + i * (barW + gap)
    const topY = yOf(s.p95Ms)
    const ink = BAR_INKS[i % BAR_INKS.length]!

    if (s.p95Ms <= TARGET_MS) {
      g.fillStyle = ink
      g.fillRect(bx, topY, barW, Math.max(2, chartBot - topY))
    } else {
      // Below 16.7ms: station's own ink; above 16.7ms: neon pink over-budget cap.
      g.fillStyle = ink
      g.fillRect(bx, lineY, barW, Math.max(1, chartBot - lineY))
      g.fillStyle = OVER_PINK
      g.fillRect(bx, topY, barW, Math.max(2, lineY - topY))
    }

    // Station ink swatch tick directly beneath baseline + room badge cleanly above bar top.
    g.fillStyle = ink
    g.fillRect(bx, chartBot + 2, barW, 2)
    if (s.room !== null) {
      g.textAlign = 'center'
      g.textBaseline = 'bottom'
      g.font = `${compact ? 8 : 9}px ${pxFont}`
      g.fillStyle = '#2ff3ff'
      g.fillText(`X${s.room}`, bx + Math.floor(barW / 2), topY - 2)
    }
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.font = `${compact ? 9 : 11}px ${pxFont}`
    g.fillStyle = s.p95Ms > TARGET_MS ? OVER_PINK : CREAM
    g.fillText(String(s.index), bx + Math.floor(barW / 2), chartBot + 6)
    g.font = `${compact ? 8 : 9}px ${pxFont}`
    g.fillStyle = '#b9a8d9'
    g.fillText(`${Math.round(s.p95Ms)}`, bx + Math.floor(barW / 2), chartBot + (compact ? 16 : 18))
  }

  // Cream 16.7ms 60 FPS threshold line crossing all 8 bars.
  g.fillStyle = CREAM
  g.fillRect(chartX - 4, lineY, chartW + 8, 2)
  g.textAlign = 'right'
  g.textBaseline = 'bottom'
  g.font = `${compact ? 8 : 10}px ${pxFont}`
  g.fillStyle = CREAM
  g.fillText('16.7MS', chartX + chartW + 2, lineY - 2)
}

function redraw() {
  if (props.ui.phase === 'done' && props.ui.report) {
    paintCard(props.ui.report)
  }
}

/** Keep only the single last failed report offline in localStorage (never written unless SEND fails). */
function keepLastCard(text: string, meta: Record<string, unknown>) {
  try {
    localStorage.setItem(LAST_CARD_KEY, JSON.stringify({ text, meta, at: Date.now() }))
  } catch {
    // Storage unavailable (private browsing / quota); COPY remains available.
  }
}

async function onSend() {
  const report = props.ui.report
  if (!report || sending.value || sentOk.value) return
  sending.value = true
  sendFailed.value = false
  copied.value = false
  const text = report.lines.join('\n')
  const meta: Record<string, unknown> = {
    v: 1,
    app: 'zelda',
    card: 1,
    aa: report.aa,
    firstPictureMs: report.firstPictureMs,
    doorMs: report.doorMs,
    totalMs: report.totalMs,
    dpr: report.dpr,
    viewport: report.viewport,
    canvases: report.canvases,
    totals: report.totals,
    stations: report.stations,
    channels: report.channels,
  }
  try {
    const shot = cardCanvas.value?.toDataURL('image/png') ?? ''
    const res = await props.sendReport(shot, text, meta)
    if (res.ok) {
      sentOk.value = true
    } else {
      sendFailed.value = true
      keepLastCard(text, meta)
    }
  } catch {
    sendFailed.value = true
    keepLastCard(text, meta)
  } finally {
    sending.value = false
  }
}

async function onCopy() {
  const text = props.ui.report?.lines.join('\n') ?? ''
  if (!text) return
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    copied.value = true
  } catch {
    copied.value = false
  }
}

watch(
  () => [props.ui.phase, props.ui.report] as const,
  async ([phase]) => {
    if (phase === 'done') {
      sentOk.value = false
      sendFailed.value = false
      copied.value = false
      await nextTick()
      redraw()
    }
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('resize', redraw)
  redraw()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', redraw)
})
</script>

<style scoped>
.tc-overlay {
  position: absolute;
  inset: 0;
  z-index: 12;
  box-sizing: border-box;
  height: var(--app-height, 100dvh);
  overflow: hidden;
  font-family: var(--font-pixel);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  touch-action: manipulation;
}

.tc-intro {
  display: grid;
  place-items: center;
  padding: 16px 16px calc(16px + var(--app-safe-bottom, 0px));
  background: rgba(11, 6, 22, 0.86);
}

.tc-slate {
  box-sizing: border-box;
  width: min(440px, 100%);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: center;
}

.tc-slate-top {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.tc-badge {
  display: inline-block;
  padding: 3px 8px;
  font-size: 13px;
  color: #2ff3ff;
  background: #0d1b38;
  box-shadow: 0 0 0 2px #2ff3ff;
}

.tc-badge--warn {
  color: #ffd23f;
  background: #2b1e0a;
  box-shadow: 0 0 0 2px #ffd23f;
}

.tc-lead {
  margin: 0;
  font-size: 15px;
  line-height: 20px;
  color: #fff4de;
  text-wrap: balance;
}

/* Minimal top HUD strip while touring so the live WebGL2 canvas stays unobstructed. */
.tc-running {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 12;
  padding: calc(8px + var(--app-safe-top, 0px)) 10px 0;
  pointer-events: none;
  font-family: var(--font-pixel);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
}

.tc-hud {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: rgba(11, 6, 22, 0.84);
  box-shadow: 0 0 0 2px #2ff3ff;
}

.tc-hud-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tc-hud-label {
  font-size: 13px;
  line-height: 16px;
  color: #fff4de;
  font-variant-numeric: tabular-nums;
}

.tc-pips {
  display: inline-flex;
  gap: 4px;
}

.tc-pip {
  width: 7px;
  height: 7px;
  background: #3a2c64;
}

.tc-pip.is-done { background: #7dffb8; }
.tc-pip.is-now { background: #ff2fa0; }

/* Finished retro TV Test Card view: locked viewport, zero scroll at 375x667 and 1280x800. */
.tc-done {
  display: flex;
  flex-direction: column;
  background: #160e37;
}

.tc-stage {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
}

.tc-canvas {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}

.tc-foot {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px calc(10px + var(--app-safe-bottom, 0px));
  background: #0d0822;
  box-shadow: 0 -2px 0 0 #2ff3ff;
}

.tc-metrics {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 12px;
  font-size: 12px;
  line-height: 15px;
  color: #b9a8d9;
  font-variant-numeric: tabular-nums;
}

.tc-metrics b {
  font-weight: 400;
  color: #fff4de;
}

.tc-channels {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 2px 10px;
  font-size: 11px;
  line-height: 14px;
  color: #8fd8e8;
  font-variant-numeric: tabular-nums;
}

.tc-ch-tag {
  color: #2ff3ff;
}

.tc-ch-item b {
  font-weight: 400;
  color: #fff4de;
}

.tc-status {
  margin: 0;
  text-align: center;
  font-size: 12px;
  line-height: 15px;
  color: #2ff3ff;
  text-wrap: balance;
}

.tc-status--ok { color: #7dffb8; }
.tc-status--err { color: #ffd23f; }

.tc-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.tc-btn {
  flex: 1 1 0;
  max-width: 160px;
  min-height: 40px;
  padding: 4px 10px;
  font-size: 14px;
  line-height: 16px;
  pointer-events: auto;
  transition: transform 0.1s cubic-bezier(0.2, 0, 0, 1);
}

.tc-btn--abort {
  flex: none;
  min-height: 36px;
  padding: 4px 10px;
  font-size: 12px;
}

.tc-btn--cool {
  --px-edge: #2ff3ff;
  color: #2ff3ff;
}

.tc-btn:active:not(:disabled) {
  transform: scale(0.96);
}

@media (max-width: 420px) {
  .tc-metrics {
    font-size: 11px;
    gap: 3px 8px;
  }
  .tc-channels {
    font-size: 10px;
    gap: 2px 7px;
  }
  .tc-actions {
    gap: 6px;
  }
  .tc-btn {
    font-size: 13px;
    padding: 4px 6px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tc-btn { transition: none; }
  .tc-btn:active:not(:disabled) { transform: none; }
}
</style>
