<template>
  <!-- The Hangar: Neon Coast pilot bay, interactive 3D Super FX ship garage,
       callsign rank badges, arcade mastery ribbons, high scores and adventures.
       Heavy 3D and backdrop chunks stay behind defineAsyncComponent. -->
  <div class="hg-landing">
    <ClientOnly>
      <Horizon />
    </ClientOnly>

    <p class="hg-hud px-text">
      HANGAR<span class="hg-hud-bay"> · BAY 01</span>
    </p>

    <section class="hg-panel px-box" aria-live="polite">
      <div class="hg-grid">
        <!-- Pilot Callsign & Rank Card (always top on phones, top-right on desktop). -->
        <header class="hg-col hg-col--pilot">
          <div class="hg-who">
            <span
              class="hg-avatar"
              :class="[`hg-avatar--${mastery.rank.tone}`, { 'hg-avatar--pending': player && !pic }]"
              aria-hidden="true"
            >
              <PixelPortrait :src="pic" />
            </span>
            <div class="hg-who-text">
              <div class="hg-callsign-row">
                <span class="hg-name">{{ player ? player.name.toUpperCase() : '· · ·' }}</span>
                <span class="hg-rank-pill" :class="`hg-tone--${mastery.rank.tone}`">
                  {{ mastery.rank.tier }} · {{ mastery.rank.title }}
                </span>
              </div>
              <div class="hg-mastery-bar" :title="masteryTitle">
                <div class="hg-pips" aria-hidden="true">
                  <span
                    v-for="i in 10"
                    :key="i"
                    class="hg-pip"
                    :class="[
                      i <= filledMasteryPips ? `hg-pip--${mastery.rank.tone}` : 'hg-pip--off',
                    ]"
                  />
                </div>
                <span class="hg-mp">
                  {{ mastery.points }} MP
                  <span v-if="mastery.nextRank" class="hg-mp-next">→ {{ mastery.nextRank.title }}</span>
                  <span v-else class="hg-mp-next">★ MAX</span>
                </span>
              </div>
            </div>
          </div>
        </header>

        <!-- Compact 2-tab switcher on phones (< 820px) so the 3D garage fits 375x667 without scroll. -->
        <nav class="hg-tabs" role="tablist" aria-label="Hangar views">
          <button
            type="button"
            role="tab"
            class="hg-tab px-btn"
            :class="{ 'is-active': mobileTab === 'bay' }"
            :aria-selected="mobileTab === 'bay'"
            @click="switchTab('bay')"
          >
            ◈ SHIP BAY
          </button>
          <button
            type="button"
            role="tab"
            class="hg-tab px-btn px-btn--pink"
            :class="{ 'is-active': mobileTab === 'log' }"
            :aria-selected="mobileTab === 'log'"
            @click="switchTab('log')"
          >
            ★ LOGBOOK
          </button>
        </nav>

        <!-- Interactive 3D Ship Garage (left column on desktop, primary tab on phones). -->
        <div class="hg-col hg-col--bay" :class="{ 'hg-col--hidden-sm': mobileTab !== 'bay' }">
          <div class="hg-viewer-box">
            <ClientOnly>
              <ShipViewer
                ref="viewerRef"
                :ship-id="preview.id"
                :flair-id="flairId"
                :blueprint="blueprint"
                :active="bayActive"
                :locked="!previewUnlocked"
                @reset="onViewReset"
              />
            </ClientOnly>
          </div>

          <div class="hg-ship-row">
            <button
              type="button"
              class="hg-step px-btn px-btn--pink"
              aria-label="Previous ship"
              title="Previous ship [◀]"
              @click="stepShip(-1)"
            >
              ◀
            </button>
            <div class="hg-ship-name">
              <div class="hg-ship-head">
                <strong>{{ preview.name.toUpperCase() }}</strong>
                <span class="hg-ship-role">{{ specs.role }}</span>
              </div>
              <span class="hg-ship-tag">{{ preview.tagline.toUpperCase() }}</span>
            </div>
            <button
              type="button"
              class="hg-step px-btn px-btn--pink"
              aria-label="Next ship"
              title="Next ship [▶]"
              @click="stepShip(1)"
            >
              ▶
            </button>
          </div>

          <!-- 4-stat pixel spec readout -->
          <dl class="hg-specs" aria-label="Ship specifications">
            <div v-for="stat in statRows" :key="stat.key" class="hg-spec">
              <dt>{{ stat.label }}</dt>
              <dd :aria-label="`${stat.label} ${stat.val} of 5`">
                <span
                  v-for="n in 5"
                  :key="n"
                  class="hg-bar-pip"
                  :class="n <= stat.val ? `hg-bar-pip--${stat.tone}` : 'hg-bar-pip--off'"
                />
              </dd>
            </div>
          </dl>

          <!-- Tactile bay controls: Test-Fire, Afterburner, Blueprint schematic -->
          <div class="hg-actions">
            <button
              type="button"
              class="hg-act px-btn px-btn--pink"
              title="Test-fire weapons [F / Space]"
              @click="triggerFire"
            >
              ▶ FIRE
            </button>
            <button
              type="button"
              class="hg-act hg-act--gold px-btn"
              :class="{ 'is-lit': burning }"
              title="Hold or tap for thruster afterburner [B]"
              @pointerdown="onBurnPointerDown"
              @pointerup="onBurnPointerUp"
              @pointerleave="onBurnPointerLeave"
              @pointercancel="onBurnPointerLeave"
              @keydown.enter.prevent="pulseBurnAction"
              @keydown.space.prevent="pulseBurnAction"
            >
              ▲ BURN
            </button>
            <button
              type="button"
              class="hg-act px-btn"
              :class="{ 'is-lit': blueprint }"
              :aria-pressed="blueprint"
              title="Toggle wireframe blueprint inspection [W]"
              @click="toggleBlueprint"
            >
              ◈ SPEC
            </button>
          </div>

          <!-- Custom accent & trail flair swatches (persisted locally and flown in Star Fox) -->
          <div class="hg-flair-row" role="group" aria-label="Accent and trail flair">
            <span class="hg-flair-label">FLAIR</span>
            <div class="hg-swatches">
              <button
                v-for="(fl, idx) in SHIP_FLAIRS"
                :key="fl.id"
                type="button"
                class="hg-swatch"
                :class="{ 'is-selected': flairId === fl.id }"
                :aria-label="`${fl.name} flair`"
                :aria-pressed="flairId === fl.id"
                :title="`${fl.name.toUpperCase()} [C]`"
                @click="pickFlair(fl.id, idx)"
              >
                <span
                  class="hg-swatch-chip"
                  :style="{ '--sw-a': fl.swatch, '--sw-b': fl.accent }"
                />
              </button>
            </div>
            <span class="hg-flair-name">{{ activeFlair.name.toUpperCase() }}</span>
          </div>

          <!-- Equip CTA / Active craft / 4-game unlock gauge -->
          <div class="hg-cta-row">
            <p v-if="notice" class="hg-notice">{{ notice }}</p>
            <button
              v-else-if="previewUnlocked && preview.id !== selected"
              type="button"
              class="hg-fly px-btn"
              :disabled="equipping"
              @click="equipShip"
            >
              ▶ FLY {{ preview.name.toUpperCase() }}
            </button>
            <p v-else-if="preview.id === selected" class="hg-flying">
              ◈ ACTIVE CRAFT · READY FOR LAUNCH
            </p>
            <div v-else class="hg-locked-bar">
              <span class="hg-locked-text">
                LOCKED · {{ remaining }} MORE<span class="hg-locked-ext"> {{ remaining === 1 ? 'GAME' : 'GAMES' }}</span>
              </span>
              <span class="hg-unlock-pips" :aria-label="`${Math.min(UNLOCK_DISTINCT_GAMES, distinctGames)} of ${UNLOCK_DISTINCT_GAMES} games`">
                <span
                  v-for="i in UNLOCK_DISTINCT_GAMES"
                  :key="i"
                  class="hg-unlock-pip"
                  :class="i <= distinctGames ? 'hg-unlock-pip--on' : 'hg-unlock-pip--off'"
                />
                <span class="hg-unlock-num">{{ Math.min(UNLOCK_DISTINCT_GAMES, distinctGames) }}/{{ UNLOCK_DISTINCT_GAMES }}</span>
              </span>
            </div>
          </div>
        </div>

        <!-- Pilot Dossier: Mastery Ribbons, High Scores & Adventures -->
        <div class="hg-col hg-col--log" :class="{ 'hg-col--hidden-sm': mobileTab !== 'log' }">
          <template v-if="status === 'ready'">
            <div class="hg-ribbons" aria-label="Pilot commendations">
              <div
                v-for="badge in mastery.badges"
                :key="badge.id"
                class="hg-ribbon"
                :class="[badge.earned ? `hg-ribbon--${badge.tone}` : 'hg-ribbon--locked']"
                :title="badge.detail"
              >
                <span class="hg-ribbon-glyph" aria-hidden="true">{{ badge.glyph }}</span>
                <span class="hg-ribbon-label">{{ badge.label }}</span>
              </div>
            </div>

            <div class="hg-stats-strip">
              <span class="hg-stat-chip">
                <span class="hg-stat-k">GAMES</span>
                <span class="hg-stat-v">{{ distinctGames }}/{{ GAMES.length }}</span>
              </span>
              <span class="hg-stat-chip">
                <span class="hg-stat-k">CROWNS</span>
                <span class="hg-stat-v hg-stat-v--gold">{{ mastery.crowns }}</span>
              </span>
              <span class="hg-stat-chip">
                <span class="hg-stat-k">QUESTS</span>
                <span class="hg-stat-v">{{ startedAdventures }}/{{ ADVENTURES.length }}</span>
              </span>
            </div>

            <p class="hg-label hg-label--rule">HIGH SCORES</p>
            <ol class="hg-scores">
              <li v-for="g in GAMES" :key="g.id" class="hg-row">
                <span class="hg-row-key">{{ g.title.toUpperCase() }}</span>
                <span
                  v-if="bests[g.id]"
                  class="hg-row-val"
                  :class="rankClass(bests[g.id]!.rank)"
                >
                  {{ fmt(bests[g.id]!.score) }}
                  <span class="hg-row-rank">{{ bests[g.id]!.rank === 1 ? '★#1' : `#${bests[g.id]!.rank}` }}</span>
                </span>
                <span v-else class="hg-row-val hg-row-val--none">NO RUN YET</span>
              </li>
            </ol>

            <p class="hg-label hg-label--rule">ADVENTURES</p>
            <ol class="hg-scores">
              <li v-for="g in ADVENTURES" :key="g.id" class="hg-row">
                <span class="hg-row-key">{{ g.title.toUpperCase() }}</span>
                <span class="hg-row-val" :class="{ 'hg-row-val--none': !saves[g.id] }">{{ questLine(g.id) }}</span>
              </li>
            </ol>
          </template>
          <p v-else-if="status === 'loading'" class="hg-empty">SYNCING PILOT LOGBOOK…</p>
          <p v-else class="hg-empty">OFFLINE<br><span>THE HANGAR DID NOT ANSWER</span></p>
        </div>
      </div>
    </section>

    <SoundToggle />
    <p class="hg-hint px-text">
      {{ hint('◀▶ SHIP · F FIRE · B BURN · W SPEC · C FLAIR · ESC PORTAL', '⌂ BACK TO THE PORTAL') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import PixelPortrait from './PixelPortrait.vue'
import SoundToggle from '~/themes/base/SoundToggle.vue'
import { GAMES, SAVE_GAMES } from '~/themes/leaderboard/games'
import { QUEST_STEPS, formatPlayTime, summarizeRaw } from '~/themes/zelda/progress'
import { CHAPTER_COUNT, summarizeShoreRaw } from '~/themes/anotherworld/progress'
import { SOLVE_COUNT, summarizeBatteryRaw } from '~/themes/battery/progress'
import {
  DEFAULT_FLAIR, flairById, isShipUnlocked, readShipFlair, SHIP_FLAIRS, SHIPS,
  shipSpecs, UNLOCK_DISTINCT_GAMES, unlockProgress, writeShipFlair,
} from '~/themes/ships/ships'
import { computePilotMastery } from './mastery'
import { useHangarAudio } from './audio'

/** Heavy 3D and dusk bay canvases load asynchronously so `/` stays lean. */
const Horizon = defineAsyncComponent(() => import('./Horizon.vue'))
const ShipViewer = defineAsyncComponent(() => import('./ShipViewer.vue'))

interface ShipViewerHandle {
  fire(): void
  setBurnHeld(held: boolean): void
  pulseBurn(seconds?: number): void
  resetView(): void
}

const ADVENTURES = SAVE_GAMES.filter(g => !g.hidden)
const GAME_IDS = GAMES.map(g => g.id)
const ADVENTURE_IDS = ADVENTURES.map(g => g.id)

const { hint } = useInputMode()
const { player, avatar, fetchBoards } = useLeaderboard()
const { selected, ships, bests, distinctGames, saves, avatarFull, loadProfile, selectShip } = useShip()
const audio = useHangarAudio()

const viewerRef = ref<ShipViewerHandle | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const previewIndex = ref(0)
const userBrowsed = ref(false)
const blueprint = ref(false)
const flairId = ref(DEFAULT_FLAIR)
const burning = ref(false)
const equipping = ref(false)
const notice = ref('')
const mobileTab = ref<'bay' | 'log'>('bay')
const isWide = ref(true)

let noticeTimer: ReturnType<typeof setTimeout> | null = null
let burnPointerDownAt = 0
let burnPointerActive = false
let burnPulseTimer: ReturnType<typeof setTimeout> | null = null
let wideMq: MediaQueryList | null = null

const pic = computed(() => avatarFull.value ?? avatar.value)
const preview = computed(() => SHIPS[previewIndex.value] ?? SHIPS[0]!)
const specs = computed(() => shipSpecs(preview.value.id))
const activeFlair = computed(() => flairById(flairId.value) ?? SHIP_FLAIRS[0]!)
const remaining = computed(() => unlockProgress(distinctGames.value).remaining)

const previewUnlocked = computed(() => {
  const fromApi = ships.value.find(s => s.id === preview.value.id)
  if (fromApi) return fromApi.unlocked
  return isShipUnlocked(preview.value.id, distinctGames.value)
})

const bayActive = computed(() => isWide.value || mobileTab.value === 'bay')

const statRows = computed(() => [
  { key: 'speed', label: 'SPD', val: specs.value.speed, tone: 'cyan' },
  { key: 'armor', label: 'ARM', val: specs.value.armor, tone: 'gold' },
  { key: 'firepower', label: 'FIR', val: specs.value.firepower, tone: 'pink' },
  { key: 'handling', label: 'HND', val: specs.value.handling, tone: 'cyan' },
])

const startedAdventures = computed(() => ADVENTURES.filter(g => questLine(g.id) !== 'NOT STARTED').length)

const mastery = computed(() => computePilotMastery({
  bests: bests.value,
  distinctGames: distinctGames.value,
  saves: saves.value,
  gameIds: GAME_IDS,
  adventureIds: ADVENTURE_IDS,
  startedAdventures: startedAdventures.value,
}))

const filledMasteryPips = computed(() => Math.round((mastery.value.progressPct / 100) * 10))
const masteryTitle = computed(() => {
  const m = mastery.value
  return m.nextRank
    ? `${m.rank.title} (${m.points} MP) · ${m.pointsToNext} MP TO ${m.nextRank.title}`
    : `${m.rank.title} (${m.points} MP) · MAXIMUM PILOT RANK`
})

function flashNotice(text: string, ms = 2200): void {
  notice.value = text
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, ms)
}

function switchTab(tab: 'bay' | 'log'): void {
  if (mobileTab.value === tab) return
  mobileTab.value = tab
  audio.click()
}

function stepShip(dir: number): void {
  userBrowsed.value = true
  previewIndex.value = (previewIndex.value + dir + SHIPS.length) % SHIPS.length
  notice.value = ''
  audio.switchShip(dir)
}

function triggerFire(): void {
  viewerRef.value?.fire()
  audio.fire(preview.value.variant)
}

function pulseBurnAction(): void {
  viewerRef.value?.pulseBurn(1.25)
  audio.afterburner()
  burning.value = true
  if (burnPulseTimer) clearTimeout(burnPulseTimer)
  burnPulseTimer = setTimeout(() => { burning.value = false }, 1250)
}

function onBurnPointerDown(e: PointerEvent): void {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  burnPointerActive = true
  burnPointerDownAt = performance.now()
  if (burnPulseTimer) { clearTimeout(burnPulseTimer); burnPulseTimer = null }
  burning.value = true
  viewerRef.value?.setBurnHeld(true)
  audio.afterburner()
}

function onBurnPointerUp(): void {
  if (!burnPointerActive) return
  burnPointerActive = false
  const heldMs = performance.now() - burnPointerDownAt
  viewerRef.value?.setBurnHeld(false)
  if (heldMs < 240) {
    viewerRef.value?.pulseBurn(1.25)
    burning.value = true
    if (burnPulseTimer) clearTimeout(burnPulseTimer)
    burnPulseTimer = setTimeout(() => { burning.value = false }, 1250)
  } else {
    burning.value = false
  }
}

function onBurnPointerLeave(): void {
  if (!burnPointerActive) return
  burnPointerActive = false
  viewerRef.value?.setBurnHeld(false)
  burning.value = false
}

function toggleBlueprint(): void {
  blueprint.value = !blueprint.value
  audio.blueprint(blueprint.value)
}

function pickFlair(id: string, idx: number): void {
  flairId.value = id
  writeShipFlair(id)
  audio.flair(idx)
}

function cycleFlair(): void {
  const cur = SHIP_FLAIRS.findIndex(f => f.id === flairId.value)
  const next = (cur + 1) % SHIP_FLAIRS.length
  pickFlair(SHIP_FLAIRS[next]!.id, next)
}

function onViewReset(): void {
  audio.resetView()
}

async function equipShip(): Promise<void> {
  if (equipping.value) return
  if (!previewUnlocked.value) {
    audio.locked()
    flashNotice(`LOCKED · SCORE IN ${remaining.value} MORE ${remaining.value === 1 ? 'GAME' : 'GAMES'}`)
    return
  }
  if (preview.value.id === selected.value) {
    audio.click()
    return
  }
  equipping.value = true
  const ok = await selectShip(preview.value.id)
  equipping.value = false
  if (ok) {
    audio.equip()
    viewerRef.value?.pulseBurn(0.95)
    flashNotice(`◈ ${preview.value.name.toUpperCase()} LOCKED IN`)
  } else {
    audio.locked()
    flashNotice('HANGAR OFFLINE · COULD NOT SAVE PICK')
  }
}

function rankClass(rank: number): string {
  if (rank === 1) return 'hg-row-val--gold'
  if (rank <= 3) return 'hg-row-val--pink'
  return ''
}

function isTypingTarget(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable)
}

function isInteractiveTarget(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  return !!e?.closest?.('a, button, input, textarea, select')
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
  // Escape belongs to useThemeNavigation; KeyM belongs to RadioWidget.
  if (e.key === 'Escape' || e.code === 'KeyM') return

  if (e.code === 'KeyB') {
    if (e.repeat) return
    if (!bayActive.value) return
    if (burnPulseTimer) { clearTimeout(burnPulseTimer); burnPulseTimer = null }
    burning.value = true
    viewerRef.value?.setBurnHeld(true)
    audio.afterburner()
    return
  }

  if (e.repeat) return

  if (e.code === 'Digit1' && !isWide.value) { switchTab('bay'); return }
  if (e.code === 'Digit2' && !isWide.value) { switchTab('log'); return }

  if (!bayActive.value) return

  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    e.preventDefault()
    stepShip(-1)
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    e.preventDefault()
    stepShip(1)
  } else if (e.code === 'KeyF') {
    e.preventDefault()
    triggerFire()
  } else if (e.code === 'Space' && !isInteractiveTarget(e.target)) {
    e.preventDefault()
    triggerFire()
  } else if (e.code === 'KeyW' || e.code === 'KeyX') {
    e.preventDefault()
    toggleBlueprint()
  } else if (e.code === 'KeyC') {
    e.preventDefault()
    cycleFlair()
  } else if (e.code === 'KeyR') {
    e.preventDefault()
    viewerRef.value?.resetView()
  } else if (e.code === 'Enter' && !isInteractiveTarget(e.target)) {
    e.preventDefault()
    void equipShip()
  }
}

function onKeyUp(e: KeyboardEvent): void {
  if (e.code !== 'KeyB') return
  viewerRef.value?.setBurnHeld(false)
  burning.value = false
}

function onWindowBlur(): void {
  burnPointerActive = false
  viewerRef.value?.setBurnHeld(false)
  burning.value = false
}

function questLine(game: string): string {
  const slot = saves.value[game]
  if (!slot) return 'NOT STARTED'
  if (game === 'anotherworld') {
    const c = slot.data ? summarizeShoreRaw(slot.data) : null
    if (c) return `CH ${c.chapter}/${CHAPTER_COUNT} ${formatPlayTime(c.elapsed)}`
  } else if (game === 'battery') {
    const b = slot.data ? summarizeBatteryRaw(slot.data) : null
    if (b) return `${b.solved}/${SOLVE_COUNT} ${formatPlayTime(b.elapsed)}`
  } else if (game === 'miniworld') {
    const m = slot.data ? summarizeMiniWorldRaw(slot.data) : null
    if (m) return `${m.persons} ${m.persons === 1 ? 'PERSON' : 'PERSONER'} · ${m.things} TING`
    return 'NY VERDEN'
  } else if (game === 'figur') {
    const f = slot.data ? summarizeFigurRaw(slot.data) : null
    if (f) return `${f.figures} ${f.figures === 1 ? 'FIGUR' : 'FIGURER'} · ${f.drawn} KLÆR`
    return 'INGEN FIGUR'
  } else {
    const q = slot.data ? summarizeRaw(slot.data) : null
    if (q) return `${q.step}/${QUEST_STEPS} ${formatPlayTime(q.elapsed)}`
  }
  if (slot.best !== null) return `BEST ${formatPlayTime(slot.best)}`
  return slot.clears > 0 ? 'CLEARED' : 'NEW QUEST'
}

function summarizeFigurRaw(raw: unknown): { figures: number, drawn: number } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.figures)) return null
  return { figures: r.figures.length, drawn: Array.isArray(r.closet) ? r.closet.length : 0 }
}

function summarizeMiniWorldRaw(raw: unknown): { persons: number, things: number } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const len = (v: unknown) => (Array.isArray(v) ? v.length : 0)
  if (!Array.isArray(r.persons)) return null
  return { persons: len(r.persons), things: len(r.closet) + len(r.furniture) + len(r.weapons) }
}

function fmt(score: number): string {
  return String(score).padStart(6, '0')
}

function onWideChange(e: MediaQueryListEvent): void {
  isWide.value = e.matches
}

onMounted(async () => {
  flairId.value = readShipFlair()
  const initialIdx = SHIPS.findIndex(s => s.id === selected.value)
  if (initialIdx >= 0) previewIndex.value = initialIdx

  wideMq = matchMedia('(min-width: 820px)')
  isWide.value = wideMq.matches
  wideMq.addEventListener('change', onWideChange)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onWindowBlur)

  try {
    await fetchBoards().catch(() => null)
  } catch {
    // avatar sync is a bonus; profile carries scores and ships
  }
  const profile = await loadProfile()
  status.value = profile ? 'ready' : 'error'
  if (profile && !userBrowsed.value) {
    const idx = SHIPS.findIndex(s => s.id === profile.selected)
    if (idx >= 0) previewIndex.value = idx
  }
})

onBeforeUnmount(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
  if (burnPulseTimer) clearTimeout(burnPulseTimer)
  wideMq?.removeEventListener('change', onWideChange)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onWindowBlur)
})
</script>

<style scoped>
/* Neon Shrine's pixel look: hard notched edges (.px-box / .px-btn),
   --font-pixel in 8 px steps, tabular numbers on scores & telemetry,
   40 px minimum touch targets, zero document scroll. */
.hg-landing {
  position: relative;
  width: 100vw;
  height: var(--app-height, 100dvh);
  overflow: hidden;
  display: grid;
  place-items: stretch;
  padding: max(58px, calc(56px + var(--app-safe-top, 0px))) 12px calc(58px + var(--app-safe-bottom, 0px));
  box-sizing: border-box;
  font-family: var(--font-pixel);
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: none;
}

.hg-landing p,
.hg-landing dl,
.hg-landing dd { margin: 0; }

.hg-hud {
  position: absolute;
  z-index: 2;
  top: max(18px, calc(6px + var(--app-safe-top, 0px)));
  left: 16px;
  font-size: 16px;
  line-height: 1;
  color: var(--hg-accent);
  text-shadow: 2px 2px 0 #0b0616;
}

.hg-hud-bay {
  display: none;
  color: var(--hg-text-muted);
}

.hg-panel {
  z-index: 2;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  box-sizing: border-box;
  font-size: 16px;
  line-height: 20px;
  color: var(--hg-text);
}

.hg-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

.hg-col {
  min-width: 0;
  min-height: 0;
}

/* ---- Pilot Header & Rank Badge ---- */
.hg-col--pilot {
  flex: none;
}

.hg-who {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hg-avatar {
  flex: none;
  width: 48px;
  height: 48px;
  margin: 2px;
  background: #1c1030;
  box-shadow: 0 -2px 0 0 var(--hg-pink), 0 2px 0 0 var(--hg-pink), -2px 0 0 0 var(--hg-pink), 2px 0 0 0 var(--hg-pink);
}

.hg-avatar--cyan {
  box-shadow: 0 -2px 0 0 var(--hg-accent), 0 2px 0 0 var(--hg-accent), -2px 0 0 0 var(--hg-accent), 2px 0 0 0 var(--hg-accent);
}

.hg-avatar--gold {
  box-shadow: 0 -2px 0 0 var(--hg-gold), 0 2px 0 0 var(--hg-gold), -2px 0 0 0 var(--hg-gold), 2px 0 0 0 var(--hg-gold);
}

.hg-avatar--pending { animation: hg-blink 1.1s steps(1) infinite; }

@keyframes hg-blink {
  50% { box-shadow: 0 -2px 0 0 var(--hg-text-subtle), 0 2px 0 0 var(--hg-text-subtle), -2px 0 0 0 var(--hg-text-subtle), 2px 0 0 0 var(--hg-text-subtle); }
}

.hg-who-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.hg-callsign-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  min-width: 0;
}

.hg-name {
  font-size: 16px;
  line-height: 20px;
  color: var(--hg-pink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.hg-rank-pill {
  flex: none;
  padding: 2px 6px;
  font-size: 16px;
  line-height: 16px;
  background: #1c1030;
}

.hg-tone--cyan {
  color: var(--hg-accent);
  box-shadow: 0 -2px 0 0 var(--hg-accent), 0 2px 0 0 var(--hg-accent), -2px 0 0 0 var(--hg-accent), 2px 0 0 0 var(--hg-accent);
}

.hg-tone--pink {
  color: var(--hg-pink);
  box-shadow: 0 -2px 0 0 var(--hg-pink), 0 2px 0 0 var(--hg-pink), -2px 0 0 0 var(--hg-pink), 2px 0 0 0 var(--hg-pink);
}

.hg-tone--gold {
  color: var(--hg-gold);
  box-shadow: 0 -2px 0 0 var(--hg-gold), 0 2px 0 0 var(--hg-gold), -2px 0 0 0 var(--hg-gold), 2px 0 0 0 var(--hg-gold);
}

.hg-mastery-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hg-pips {
  display: flex;
  gap: 3px;
}

.hg-pip {
  width: 7px;
  height: 8px;
}

.hg-pip--cyan { background: var(--hg-accent); }
.hg-pip--pink { background: var(--hg-pink); }
.hg-pip--gold { background: var(--hg-gold); }
.hg-pip--off { background: rgba(122, 106, 154, .32); }

.hg-mp {
  font-size: 16px;
  line-height: 16px;
  color: var(--hg-text-muted);
}

.hg-mp-next {
  display: none;
  color: var(--hg-text-subtle);
  margin-left: 4px;
}

/* ---- Mobile Tabs (< 820px) ---- */
.hg-tabs {
  flex: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.hg-tab {
  min-height: 40px;
  display: grid;
  place-items: center;
  transition: transform 90ms ease-out, background-color 90ms ease-out, color 90ms ease-out;
}

.hg-tab.is-active {
  color: #0b0616;
  background: var(--px-edge);
}

.hg-tab.is-active:focus-visible,
.hg-act.is-lit:focus-visible {
  box-shadow:
    0 -2px 0 0 #fff4ff,
    0 2px 0 0 #fff4ff,
    -2px 0 0 0 #fff4ff,
    2px 0 0 0 #fff4ff;
}

.hg-tab:active,
.hg-step:active,
.hg-act:active,
.hg-fly:active,
.hg-swatch:active {
  transform: scale(0.96);
}

/* ---- Ship Bay Column ---- */
.hg-col--bay {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: hidden;
}

.hg-col--hidden-sm {
  display: none;
}

.hg-viewer-box {
  flex: 1 1 auto;
  min-height: 140px;
  padding: 2px;
  box-sizing: border-box;
}

.hg-ship-row {
  flex: none;
  display: grid;
  grid-template-columns: 42px 1fr 42px;
  align-items: center;
  gap: 8px;
}

.hg-step {
  width: 42px;
  height: 40px;
  padding: 0;
  display: grid;
  place-items: center;
  transition: transform 90ms ease-out, background-color 90ms ease-out, color 90ms ease-out;
}

.hg-ship-name {
  text-align: center;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hg-ship-head {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hg-ship-name strong {
  font-weight: 400;
  color: var(--hg-gold);
}

.hg-ship-role {
  color: var(--hg-accent);
  font-size: 16px;
}

.hg-ship-tag {
  display: none;
  color: var(--hg-text-muted);
  font-size: 16px;
  line-height: 18px;
}

/* 4-stat pixel spec strip */
.hg-specs {
  flex: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
  padding: 4px 6px;
  background: rgba(28, 16, 48, .55);
}

.hg-spec {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.hg-spec dt {
  color: var(--hg-text-subtle);
  font-size: 16px;
  line-height: 16px;
}

.hg-spec dd {
  display: flex;
  gap: 3px;
}

.hg-bar-pip {
  width: 10px;
  height: 8px;
}

.hg-bar-pip--cyan { background: var(--hg-accent); }
.hg-bar-pip--pink { background: var(--hg-pink); }
.hg-bar-pip--gold { background: var(--hg-gold); }
.hg-bar-pip--off { background: rgba(122, 106, 154, .28); }

/* Interactive bay action deck */
.hg-actions {
  flex: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.hg-act {
  min-height: 40px;
  display: grid;
  place-items: center;
  padding: 4px 6px;
  transition: transform 90ms ease-out, background-color 90ms ease-out, color 90ms ease-out;
}

.hg-act--gold { --px-edge: var(--hg-gold); }

.hg-act.is-lit {
  color: #0b0616;
  background: var(--px-edge);
}

/* Flair swatches */
.hg-flair-row {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
}

.hg-flair-label {
  display: none;
  flex: none;
  color: var(--hg-text-subtle);
}

.hg-swatches {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hg-swatch {
  position: relative;
  width: 32px;
  height: 28px;
  padding: 3px;
  border: 0;
  border-radius: 0;
  background: #140b26;
  box-shadow: 0 -2px 0 0 rgba(185, 168, 217, .35), 0 2px 0 0 rgba(185, 168, 217, .35), -2px 0 0 0 rgba(185, 168, 217, .35), 2px 0 0 0 rgba(185, 168, 217, .35);
  cursor: pointer;
  display: grid;
  place-items: stretch;
  -webkit-tap-highlight-color: transparent;
  transition: transform 90ms ease-out;
}

/* Extend touch hit area to >= 40x40 without bloating swatch spacing */
.hg-swatch::after {
  content: '';
  position: absolute;
  inset: -6px -4px;
}

.hg-swatch.is-selected,
.hg-swatch:focus-visible {
  outline: none;
  box-shadow: 0 -2px 0 0 #fff4ff, 0 2px 0 0 #fff4ff, -2px 0 0 0 #fff4ff, 2px 0 0 0 #fff4ff;
}

.hg-swatch-chip {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, var(--sw-a) 0 55%, var(--sw-b) 55% 100%);
}

.hg-flair-name {
  margin-left: auto;
  color: var(--hg-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Equip / Unlock CTA */
.hg-cta-row {
  flex: none;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hg-fly {
  width: 100%;
  min-height: 40px;
  --px-edge: var(--hg-gold);
  transition: transform 90ms ease-out, background-color 90ms ease-out, color 90ms ease-out;
}

.hg-flying {
  color: var(--hg-accent);
  text-align: center;
}

.hg-notice {
  color: var(--hg-gold);
  text-align: center;
}

.hg-locked-bar {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  background: rgba(28, 16, 48, .65);
  box-shadow: 0 -2px 0 0 rgba(255, 210, 63, .45), 0 2px 0 0 rgba(255, 210, 63, .45), -2px 0 0 0 rgba(255, 210, 63, .45), 2px 0 0 0 rgba(255, 210, 63, .45);
}

.hg-locked-text {
  color: var(--hg-gold);
  min-width: 0;
}

.hg-locked-ext { display: none; }

.hg-unlock-pips {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
}

.hg-unlock-pip {
  width: 10px;
  height: 10px;
}

.hg-unlock-pip--on { background: var(--hg-gold); }
.hg-unlock-pip--off { background: rgba(122, 106, 154, .35); }
.hg-unlock-num { color: var(--hg-text-muted); margin-left: 2px; }

/* ---- Logbook Column (Ribbons, Scores, Adventures) ---- */
.hg-col--log {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 4px;
  touch-action: pan-y;
}

.hg-col--log.hg-col--hidden-sm {
  display: none;
}

.hg-ribbons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.hg-ribbon {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 4px;
  background: rgba(20, 11, 38, .85);
  font-size: 16px;
  line-height: 16px;
  white-space: nowrap;
  overflow: hidden;
}

.hg-ribbon--cyan {
  color: var(--hg-accent);
  box-shadow: 0 -2px 0 0 rgba(47, 243, 255, .75), 0 2px 0 0 rgba(47, 243, 255, .75), -2px 0 0 0 rgba(47, 243, 255, .75), 2px 0 0 0 rgba(47, 243, 255, .75);
}

.hg-ribbon--pink {
  color: var(--hg-pink);
  box-shadow: 0 -2px 0 0 rgba(255, 47, 160, .75), 0 2px 0 0 rgba(255, 47, 160, .75), -2px 0 0 0 rgba(255, 47, 160, .75), 2px 0 0 0 rgba(255, 47, 160, .75);
}

.hg-ribbon--gold {
  color: var(--hg-gold);
  box-shadow: 0 -2px 0 0 rgba(255, 210, 63, .85), 0 2px 0 0 rgba(255, 210, 63, .85), -2px 0 0 0 rgba(255, 210, 63, .85), 2px 0 0 0 rgba(255, 210, 63, .85);
}

.hg-ribbon--locked {
  color: var(--hg-text-subtle);
  opacity: 0.55;
  box-shadow: 0 -2px 0 0 rgba(122, 106, 154, .35), 0 2px 0 0 rgba(122, 106, 154, .35), -2px 0 0 0 rgba(122, 106, 154, .35), 2px 0 0 0 rgba(122, 106, 154, .35);
}

.hg-stats-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.hg-stat-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 4px;
  background: rgba(28, 16, 48, .6);
}

.hg-stat-k {
  color: var(--hg-text-subtle);
  font-size: 16px;
  line-height: 16px;
}

.hg-stat-v {
  color: var(--hg-accent);
  font-size: 16px;
  line-height: 18px;
}

.hg-stat-v--gold { color: var(--hg-gold); }

.hg-label {
  color: var(--hg-text-subtle);
}

.hg-panel .hg-label--rule {
  margin-top: 4px;
  padding-top: 8px;
  border-top: 2px dotted rgba(255, 47, 160, .45);
}

.hg-scores {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hg-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.hg-row-key { color: var(--hg-text); min-width: 0; overflow-wrap: anywhere; }
.hg-row-val { color: var(--hg-accent); flex: none; white-space: nowrap; }
.hg-row-val--gold { color: var(--hg-gold); }
.hg-row-val--pink { color: var(--hg-pink); }
.hg-row-val--none { color: var(--hg-text-subtle); }
.hg-row-rank { margin-left: 4px; }

.hg-empty {
  min-height: 80px;
  display: grid;
  place-items: center;
  text-align: center;
  color: var(--hg-text-muted);
}

.hg-empty span { color: var(--hg-text-subtle); }

.hg-hint {
  position: absolute;
  z-index: 2;
  left: 112px;
  right: 72px;
  bottom: calc(20px + var(--app-safe-bottom, 0px));
  text-align: center;
  font-size: 16px;
  line-height: 1;
  color: var(--hg-pink);
  text-shadow: 2px 2px 0 #0b0616;
  display: none;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .hg-avatar--pending { animation: none; }
  .hg-tab,
  .hg-step,
  .hg-act,
  .hg-fly,
  .hg-swatch { transition: none; }
}

@media (min-width: 480px) {
  .hg-hud-bay { display: inline; }
  .hg-mp-next { display: inline; }
  .hg-flair-label { display: inline; }
  .hg-locked-ext { display: inline; }
  .hg-ribbons { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

/* ---- Desktop Command Bay (>= 820px): Ship Garage left, Pilot Dossier right ---- */
@media (min-width: 820px) {
  .hg-landing {
    padding: max(58px, calc(56px + var(--app-safe-top, 0px))) 24px calc(58px + var(--app-safe-bottom, 0px));
  }
  .hg-panel {
    padding: 16px 18px 14px;
  }
  .hg-tabs {
    display: none;
  }
  .hg-grid {
    display: grid;
    grid-template-columns: minmax(360px, 1.15fr) minmax(320px, 1fr);
    grid-template-rows: auto 1fr;
    gap: 12px 22px;
  }
  .hg-col--bay {
    grid-column: 1;
    grid-row: 1 / -1;
    display: flex;
    gap: 8px;
  }
  .hg-col--pilot {
    grid-column: 2;
    grid-row: 1;
  }
  .hg-col--log {
    grid-column: 2;
    grid-row: 2;
    display: flex;
  }
  .hg-col--hidden-sm,
  .hg-col--log.hg-col--hidden-sm {
    display: flex;
  }
  .hg-avatar {
    width: 64px;
    height: 64px;
  }
  .hg-name {
    font-size: 24px;
    line-height: 26px;
  }
  .hg-ship-tag {
    display: block;
  }
  .hg-specs {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px 10px;
    padding: 6px 8px;
  }
  .hg-spec {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}

@media (min-width: 1024px) {
  .hg-landing {
    padding: max(58px, calc(56px + var(--app-safe-top, 0px))) 36px calc(58px + var(--app-safe-bottom, 0px));
  }
  .hg-avatar {
    width: 80px;
    height: 80px;
  }
  .hg-hint {
    display: block;
  }
}
</style>
