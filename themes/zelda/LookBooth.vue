<template>
  <div class="look" :class="{ 'look--touch': touch }" @pointerdown.self="onBackdrop">
    <section
      ref="box"
      class="look-box px-box px-box--pink"
      role="dialog"
      aria-modal="true"
      aria-labelledby="look-title"
      tabindex="-1"
    >
      <header class="look-head">
        <div class="look-head-top">
          <h2 id="look-title" class="look-title">NEW LOOK</h2>
          <button
            v-if="hasCassette"
            type="button"
            class="px-btn look-light-btn"
            :class="{ 'is-sideb': mirrorSideB }"
            :aria-pressed="mirrorSideB"
            :aria-label="mirrorSideB ? 'Mirror light: Side B phosphor (switch to Side A)' : 'Mirror light: Side A studio (switch to Side B)'"
            @click="toggleMirrorLight"
          >
            {{ mirrorSideB ? 'SIDE B' : 'SIDE A' }}
          </button>
        </div>
        <span class="look-say" role="status" aria-live="polite">{{ say }}</span>
      </header>

      <div class="look-top">
        <canvas ref="mirror" class="look-mirror" :class="{ 'look-mirror--sideb': mirrorSideB }" :width="MIRROR_W" :height="MIRROR_H" aria-hidden="true" />
        <div class="look-presets" role="group" aria-label="WHOLE LOOKS">
          <button
            v-for="(p, i) in presets"
            :key="p.id"
            type="button"
            class="px-btn look-btn"
            :class="{ 'is-sel': row === PRESET_ROW && col === i, 'look-btn--secret': !!p.secret }"
            @click="preset(p)"
            @pointerenter="point(PRESET_ROW, i)"
          >
            {{ p.label }}
          </button>
        </div>
      </div>

      <ul ref="list" class="look-rows">
        <li
          v-for="(o, i) in LOOK_OPTIONS"
          :key="o.key"
          :ref="el => setRow(i, el)"
          class="look-row"
          :class="{ 'is-sel': row === i + 1, 'is-off': !applies(o.key) }"
          @pointerenter="point(i + 1, 0)"
        >
          <button type="button" class="look-arrow" :disabled="!applies(o.key)" :aria-label="`PREVIOUS ${o.label}`" @click="step(i, -1)">←</button>
          <button type="button" class="look-value" :disabled="!applies(o.key)" @click="step(i, 1)">
            <span class="look-label">{{ o.label }}</span>
            <span class="look-pick">
              <i v-if="o.kind === 'color' && applies(o.key)" class="look-chip" :style="{ background: look[o.key] }" />
              {{ applies(o.key) ? choiceName(look, o) : '-' }}
            </span>
          </button>
          <button type="button" class="look-arrow" :disabled="!applies(o.key)" :aria-label="`NEXT ${o.label}`" @click="step(i, 1)">→</button>
        </li>
      </ul>

      <div class="look-foot">
        <button
          type="button"
          class="px-btn px-btn--pink look-btn"
          :class="{ 'is-sel': row === FOOT_ROW && col === 0 }"
          @click="wear"
          @pointerenter="point(FOOT_ROW, 0)"
        >
          WEAR IT
        </button>
        <button
          type="button"
          class="px-btn look-btn"
          :class="{ 'is-sel': row === FOOT_ROW && col === 1 }"
          @click="leave"
          @pointerenter="point(FOOT_ROW, 1)"
        >
          NEVER MIND
        </button>
      </div>
      <p v-if="!touch" class="look-keys" aria-hidden="true">↑↓ CHOOSE · ←→ CHANGE · ENTER PRESSES · ESC LEAVES</p>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * The NEW LOOK booth's mirror: the panel the stall on the square opens. Every
 * part of the hero is a row (hair and its colour, what is on the head, skin,
 * shirt, stripe, belt, what is worn below, shoes); BOY and GIRL are whole
 * looks, RANDOM rolls one, and MY FIGURE (when Lag Din Figur or Mini World
 * has dressed the hero) goes back to wearing that. The mirror shows the real
 * sprite frames walking in three directions and holding a find up.
 *
 * Nothing is worn until WEAR IT: the mirror paints its own canvases
 * (`lookCanvases`), the hero in the world stays as they were. The shell
 * (`Zelda.vue`) stores the look and dresses the hero on `wear`.
 *
 * Keys, while it is open, are its own (caught on `window` in the capture
 * phase, like the login console's): up / down choose a row, left / right
 * change it (or move along a row of buttons), Enter / Space / J / Z press,
 * Escape / Backspace / K / X leave without changing anything.
 */
import type { HeroColors } from '../miniworld/types'
import { actionOf, codesOf, stepOf } from './bindings'
import { readLocalSave } from './localSave'
import { lookCanvases } from './render/sheet'
import {
  DRAWN_LOOK, GIRL_LOOK, LOOK_OPTIONS, applySecretLook, choiceName, lookFromColors, optionApplies, randomLook,
  stepLook, unlockedLooks, type HeroLook, type LookKey, type SecretLook,
} from './render/heroLook'

const props = defineProps<{
  /** The touch deck is showing: no key hints. */
  touch: boolean
  /** The look the hero wears from this booth, if one was chosen before. */
  current: HeroLook | null
  /** The colours of a made figure (Lag Din Figur, else Mini World), if there is one. */
  figure: HeroColors | null
  /** Moves when the sprites are painted again (`artVersion`): the mirror's too. */
  art?: number
  /** No walking in the mirror. */
  reducedMotion?: boolean
}>()

const emit = defineEmits<{
  close: []
  /** WEAR IT: the look to store and wear; null goes back to the made figure's clothes. */
  wear: [look: HeroLook | null]
}>()

type BasePresetId = 'boy' | 'girl' | 'random' | 'figure'
type PresetItem =
  | { id: BasePresetId; label: string; secret?: undefined }
  | { id: string; label: string; secret: SecretLook }

/** Presses this soon after opening are the ones that opened it (a held Enter, a tap lifting off): ignored. */
const GRACE_MS = 350
const isPress = (code: string) => code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || actionOf(code) === 'a'
const isClose = (code: string) => code === 'Escape' || code === 'Backspace' || actionOf(code) === 'b'

const PRESET_ROW = 0
const FOOT_ROW = LOOK_OPTIONS.length + 1
/** The mirror in sprite pixels: four 16×16 figures with a gap between, a floor line under them. */
const GAP = 4
const MIRROR_W = 4 * 16 + 5 * GAP
const MIRROR_H = 16 + 6

/** What the hero would wear with nothing chosen here: the made figure's clothes, or as drawn. */
const fallback = (): HeroLook => (props.figure ? lookFromColors(props.figure) : DRAWN_LOOK)
const look = ref<HeroLook>(props.current ?? fallback())
/** MY FIGURE was picked and nothing changed since: WEAR IT hands the choice back to the figure. */
const following = ref(false)
const say = ref('WHAT ARE WE DOING TODAY?')
const row = ref(1)
const col = ref(0)
const box = ref<HTMLElement | null>(null)
const mirror = ref<HTMLCanvasElement | null>(null)
const rows: Array<HTMLElement | null> = []
let openedAt = 0
let timer = 0
let frame = 0
/** The look's frames as canvases, painted once per look; a tick of the walk only copies them. */
let frames: Record<string, HTMLCanvasElement> = {}

const earned = ref<SecretLook[]>([])
const hasCassette = ref(false)
const mirrorSideB = ref(false)
const presets = computed(() => {
  const list: PresetItem[] = [
    { id: 'boy', label: 'BOY' },
    { id: 'girl', label: 'GIRL' },
    { id: 'random', label: 'RANDOM' },
  ]
  if (props.figure) list.push({ id: 'figure', label: 'MY FIGURE' })
  for (const s of earned.value) list.push({ id: s.id, label: s.name, secret: s })
  return list
})

const applies = (key: LookKey) => optionApplies(look.value, key)

function setRow(i: number, el: unknown) {
  rows[i] = (el as HTMLElement | null) ?? null
}

function early() {
  return performance.now() - openedAt < GRACE_MS
}

function point(r: number, c: number) {
  row.value = r
  col.value = c
}

function change(next: HeroLook, line: string) {
  look.value = next
  following.value = false
  say.value = line
}

function step(i: number, d: 1 | -1) {
  const o = LOOK_OPTIONS[i]
  if (!o || !applies(o.key) || early()) return
  row.value = i + 1
  const next = stepLook(look.value, o.key, d)
  change(next, `${o.label}: ${choiceName(next, o)}.`)
}

function preset(p: PresetItem) {
  if (early()) return
  if (p.secret) {
    change(applySecretLook(look.value, p.secret), p.secret.quip)
    return
  }
  switch (p.id) {
    case 'boy': change(DRAWN_LOOK, 'THE CLASSIC. NEVER GOES OUT OF STYLE.'); break
    case 'girl': change(GIRL_LOOK, 'LONG HAIR, A BOW AND A SKIRT.'); break
    case 'random': change(randomLook(), 'BOLD. I LIKE IT.'); break
    case 'figure':
      if (!props.figure) return
      change(lookFromColors(props.figure), 'THE CLOTHES YOU MADE YOURSELF.')
      following.value = true
      break
  }
}

function toggleMirrorLight() {
  if (!hasCassette.value || early()) return
  mirrorSideB.value = !mirrorSideB.value
  say.value = mirrorSideB.value ? 'MIRROR LIGHT: SIDE B PHOSPHOR.' : 'MIRROR LIGHT: SIDE A STUDIO.'
  paint()
}

function wear() {
  if (early()) return
  emit('wear', following.value ? null : look.value)
}

function leave() {
  if (!early()) emit('close')
}

function onBackdrop() {
  leave()
}

/** The next row from `r` going `d` that has something to change (a colour for something not worn is skipped). */
function nextRow(r: number, d: 1 | -1): number {
  const n = FOOT_ROW + 1
  let x = r
  for (let k = 0; k < n; k++) {
    x = (x + d + n) % n
    if (x === PRESET_ROW || x === FOOT_ROW || applies(LOOK_OPTIONS[x - 1]!.key)) return x
  }
  return r
}

function move(d: 1 | -1) {
  row.value = nextRow(row.value, d)
  const width = row.value === PRESET_ROW ? presets.value.length : row.value === FOOT_ROW ? 2 : 1
  col.value = Math.min(col.value, width - 1)
  nextTick(() => rows[row.value - 1]?.scrollIntoView({ block: 'nearest' }))
}

function side(d: 1 | -1) {
  if (row.value === PRESET_ROW) { const n = presets.value.length; col.value = (col.value + d + n) % n }
  else if (row.value === FOOT_ROW) col.value = (col.value + d + 2) % 2
  else step(row.value - 1, d)
}

function press() {
  if (row.value === PRESET_ROW) { const p = presets.value[col.value]; if (p) preset(p) }
  else if (row.value === FOOT_ROW) { if (col.value === 0) wear(); else leave() }
  else step(row.value - 1, 1)
}

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  // The panel owns the keyboard: nothing behind it hears a key.
  e.stopPropagation()
  const c = e.code
  if (e.type === 'keyup') {
    // A Space let go on a focused button would click it.
    if (isPress(c)) e.preventDefault()
    return
  }
  const s = stepOf(c)
  if (s && s[1] < 0) { e.preventDefault(); move(-1) }
  else if (s && s[1] > 0) { e.preventDefault(); move(1) }
  else if (c === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1) }
  else if (s && s[0] < 0) { e.preventDefault(); side(-1) }
  else if (s && s[0] > 0) { e.preventDefault(); side(1) }
  else if (isPress(c)) {
    e.preventDefault()
    if (!e.repeat && !early()) press()
  } else if (hasCassette.value && codesOf('view').has(c)) {
    e.preventDefault()
    if (!e.repeat) toggleMirrorLight()
  } else if (isClose(c)) {
    e.preventDefault()
    if (!e.repeat) emit('close')
  }
}

/** The mirror: the look walking toward you, sideways and away, and holding a find up. */
function paint() {
  const cv = mirror.value
  const g = cv?.getContext('2d')
  if (!cv || !g) return
  const f = frames
  const walk = [0, 1, 0, 2][frame % 4]!
  const b = mirrorSideB.value
  g.clearRect(0, 0, MIRROR_W, MIRROR_H)
  g.fillStyle = b ? '#09112b' : '#1a1030'
  g.fillRect(0, 0, MIRROR_W, MIRROR_H)
  g.fillStyle = b ? '#11204c' : '#271c46'
  g.fillRect(0, MIRROR_H - 4, MIRROR_W, 4)
  g.fillStyle = b ? '#2ff3ff' : '#3b2b62'
  g.fillRect(0, MIRROR_H - 4, MIRROR_W, 1)
  const names = [`hero_down_${walk}`, `hero_side_${walk}`, `hero_up_${walk}`, 'hero_get']
  names.forEach((name, i) => {
    const c = f[name]
    if (!c) return
    const x = GAP + i * (16 + GAP)
    g.fillStyle = b ? 'rgba(4,10,30,0.6)' : 'rgba(8,4,20,0.5)'
    g.fillRect(x + 3, MIRROR_H - 4, 10, 2)
    g.drawImage(c, x, MIRROR_H - 3 - 16)
  })
  if (b) {
    g.fillStyle = 'rgba(47, 243, 255, 0.1)'
    for (let y = 1; y < MIRROR_H; y += 2) g.fillRect(0, y, MIRROR_W, 1)
  }
}

function repaint() {
  frames = lookCanvases(look.value)
  paint()
}

watch([look, () => props.art], repaint)

onMounted(() => {
  openedAt = performance.now()
  const saved = readLocalSave()
  earned.value = unlockedLooks(saved?.flags, saved?.inv)
  hasCassette.value = !!saved?.flags?.includes('item:cassette')
  mirrorSideB.value = hasCassette.value && !!box.value?.closest('.px16')
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('keyup', onKey, true)
  box.value?.focus({ preventScroll: true })
  repaint()
  if (!props.reducedMotion) timer = window.setInterval(() => { frame++; paint() }, 170)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('keyup', onKey, true)
})
</script>

<style>
.look {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  padding: 12px 12px calc(12px + var(--app-safe-bottom, 0px));
  background: rgba(11, 6, 22, 0.55);
  font-family: var(--font-pixel);
  -webkit-font-smoothing: none;
  touch-action: manipulation;
}

.look-box {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(372px, 100%);
  max-height: 100%;
  overflow: hidden;
  padding: 12px 12px 10px;
  color: #fff4ff;
  font-size: 16px;
  line-height: 16px;
  text-transform: uppercase;
  background: #0b0616;
  outline: none;
}

.look-head {
  flex: none;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 2px solid #271c46;
}

.look-head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.look-title {
  margin: 0;
  font: inherit;
  color: #ff2fa0;
  text-shadow: 2px 2px 0 #3a1a4a;
}

.look-light-btn {
  flex: none;
  min-height: 24px;
  padding: 2px 8px;
  font-size: 12px;
  line-height: 14px;
  --px-edge: #ff2fa0;
  color: #ff2fa0;
}

.look-light-btn.is-sideb {
  --px-edge: #2ff3ff;
  color: #2ff3ff;
}

.look--touch .look-light-btn {
  min-height: 32px;
  padding: 2px 10px;
}

.look-mirror--sideb {
  box-shadow: 0 0 0 2px #2ff3ff, 0 0 0 4px #09112b, 0 0 14px rgba(47, 243, 255, 0.45);
}

.look-say {
  display: block;
  min-height: 32px;
  margin-top: 4px;
  color: #2ff3ff;
  text-shadow: 0 0 8px rgba(47, 243, 255, 0.45);
}

.look-top {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: none;
}

.look-mirror {
  display: block;
  width: 100%;
  max-width: 336px;
  margin: 0 auto;
  aspect-ratio: 84 / 22;
  image-rendering: pixelated;
  box-shadow: 0 0 0 2px #ffd23f, 0 0 0 4px #0b0616, 0 0 14px rgba(255, 210, 63, 0.35);
}

.look-presets,
.look-foot {
  display: flex;
  gap: 8px;
  padding: 2px;
}

.look-presets {
  flex-wrap: wrap;
}

.look-btn {
  flex: 1 1 0;
  box-sizing: border-box;
  min-width: 0;
  min-height: 36px;
  padding: 0 4px;
  font-size: 16px;
  line-height: 16px;
  text-align: center;
  white-space: nowrap;
  transition: transform 0.1s cubic-bezier(0.2, 0, 0, 1);
}

.look-presets .look-btn {
  flex: 1 1 66px;
  padding: 4px 6px;
}

@media (max-width: 420px) {
  .look-say {
    font-size: 14px;
    line-height: 16px;
    min-height: 32px;
  }
  .look-presets {
    gap: 6px;
  }
  .look-presets .look-btn {
    flex: 1 1 64px;
    padding: 4px 4px;
    font-size: 14px;
  }
}

.look-btn--secret {
  --px-edge: #ffd23f;
  color: #ffd23f;
}

.look-btn:active,
.look-arrow:active:not(:disabled) {
  transform: scale(0.96);
}

.look-btn.is-sel {
  outline: none;
  color: #0b0616;
  background: var(--px-edge);
}

/* A finger chooses by touching: no row or button stands chosen beforehand, and a tap leaves no hover behind. */
.look--touch .look-btn {
  min-height: 40px;
}

.look--touch .look-btn,
.look--touch .look-btn.is-sel,
.look--touch .look-btn:hover {
  color: var(--px-edge);
  background: rgba(11, 6, 22, 0.88);
}

.look--touch .look-btn:active {
  color: #0b0616;
  background: var(--px-edge);
}

.look--touch .look-row {
  min-height: 40px;
}

.look--touch .look-row.is-sel {
  background: none;
}

.look--touch .look-row.is-sel .look-arrow,
.look--touch .look-arrow {
  color: #ffd23f;
}

.look-rows {
  flex: 1 1 auto;
  min-height: 0;
  margin: 8px 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: none;
}

.look-rows::-webkit-scrollbar { display: none; }

.look-row {
  display: flex;
  align-items: stretch;
  min-height: 28px;
  border-bottom: 2px solid #1a1030;
}

.look-row.is-sel {
  background: #271c46;
}

.look-row.is-off {
  color: #6f5ca6;
}

.look-arrow,
.look-value {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-transform: inherit;
  cursor: pointer;
}

.look-arrow {
  flex: none;
  width: 40px;
  color: #6f5ca6;
  transition: transform 0.1s cubic-bezier(0.2, 0, 0, 1);
}

.look-row.is-sel .look-arrow {
  color: #ffd23f;
}

.look-arrow:disabled,
.look-value:disabled {
  cursor: default;
}

.look-row.is-off .look-arrow {
  visibility: hidden;
}

.look-value {
  flex: 1 1 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-width: 0;
  text-align: left;
}

.look-label {
  color: #b9a8d9;
}

.look-row.is-sel .look-label {
  color: #fff4ff;
}

.look-pick {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.look-chip {
  display: inline-block;
  width: 14px;
  height: 14px;
  box-shadow: 0 0 0 2px #0b0616, 0 0 0 4px #5a5285;
  margin-right: 4px;
}

.look-keys {
  margin: 8px 0 0;
  color: #6f5ca6;
  text-align: center;
}

/* A phone on its side: the mirror and the buttons beside the rows. */
@media (max-height: 520px) and (orientation: landscape) {
  .look-box {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    column-gap: 12px;
    width: min(640px, 100%);
    /* A set height, so the rows' track is a real one and the list scrolls inside it when it must. */
    height: 100%;
    padding: 8px 12px;
  }
  .look-head { grid-column: 1; grid-row: 1; margin-bottom: 6px; padding-bottom: 4px; }
  .look-top { grid-column: 1; grid-row: 2; align-self: start; }
  .look-rows { grid-column: 2; grid-row: 1 / 4; margin: 0; }
  .look-foot { grid-column: 1; grid-row: 3; }
  .look-row { min-height: 22px; }
  .look--touch .look-row { min-height: 30px; }
  .look-presets { gap: 4px; }
  .look-presets .look-btn { flex-basis: 62px; min-height: 28px; padding: 2px 4px; font-size: 13px; }
  .look-keys { display: none; }
}

/*
 * The 16-bit dress (`px16` on the root, from the shell, while the isometric
 * view shows its 16-bit windows): base/pixel/pixel16.css turns the box into
 * the dialog's blue window and the buttons into small ones, in the 16-bit
 * font; these are the mirror's own parts in that HUD's colours.
 */
.px16.look { background: rgba(8, 10, 44, 0.55); }
.px16 .look-head { border-bottom-color: var(--px16-line); }
.px16 .look-title { color: var(--px16-prize); text-shadow: var(--px16-drop); }
.px16 .look-say { color: var(--px16-cool); text-shadow: var(--px16-drop); }
.px16 .look-mirror { box-shadow: 0 0 0 1px #070a2c, 0 0 0 2px var(--px16-prize), 0 0 0 3px #070a2c; }
.px16 .look-row { border-bottom-color: var(--px16-line); }
.px16 .look-row.is-sel { background: var(--px16-slot); }
.px16 .look-row.is-off { color: var(--px16-faint); }
.px16 .look-arrow { color: var(--px16-dim); }
.px16 .look-row.is-sel .look-arrow { color: var(--px16-prize); }
.px16 .look-label { color: var(--px16-dim); }
.px16 .look-row.is-sel .look-label { color: var(--px16-text); }
.px16 .look-chip { box-shadow: 0 0 0 1px #070a2c, 0 0 0 2px #c8d0ff; }
.px16 .look-keys { color: var(--px16-dim); }
/* A finger: nothing stands chosen beforehand, as above. */
.px16.look--touch .look-btn,
.px16.look--touch .look-btn.is-sel {
  color: var(--px16-text);
  background: var(--px16-fill-cool) padding-box;
  text-shadow: var(--px16-drop);
}
.px16.look--touch .px-btn--pink,
.px16.look--touch .px-btn--pink.is-sel {
  color: var(--px16-hot);
  background: var(--px16-fill-hot) padding-box;
}
.px16.look--touch .look-btn:active {
  color: var(--px16-shadow);
  background: var(--px16-fill-lit) padding-box;
  text-shadow: none;
}
.px16.look--touch .px-btn--pink:active { background: var(--px16-fill-lit-hot) padding-box; }
.px16.look--touch .look-row.is-sel { background: none; }
.px16.look--touch .look-row.is-sel .look-arrow,
.px16.look--touch .look-arrow { color: var(--px16-prize); }
.px16 .look-btn--secret,
.px16.look--touch .look-btn--secret,
.px16.look--touch .look-btn--secret.is-sel { color: var(--px16-prize); }

@media (prefers-reduced-motion: reduce) {
  .look-btn,
  .look-arrow { transition: none; }
  .look-btn:active,
  .look-arrow:active:not(:disabled) { transform: none; }
}
</style>
