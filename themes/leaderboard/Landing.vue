<template>
  <!-- Neon Coast Arcade Trophy Room (Hall of Fame): combined Arcade Legend
       overall mastery board + all score cabinets, gold/silver/bronze podium
       showcase, pilot rank-up deltas & gap-to-next-rank callout, attract-mode
       auto-cycle, and instant keyboard/swipe/tab switching. Nothing here locks
       the shell's navigation so Escape and ⌂ always return to the portal. -->
  <div ref="landing" class="lb-landing" @pointerdown="onLandingPointer">
    <ClientOnly>
      <Hall :accent="tab.accent" :is-legend="tab.isOverall" :pulse-key="pulseKey" />
    </ClientOnly>

    <header class="lb-hud px-text">
      <span class="lb-hud-icon"><PixelTrophy kind="crown" tone="gold" /></span>
      <span class="lb-hud-title">HALL OF FAME</span>
      <span v-if="status === 'ready'" class="lb-hud-meta">
        · {{ mastery.activeGames }}/{{ mastery.totalGames }} CABINETS · {{ mastery.total }} PILOTS
      </span>
    </header>

    <section
      ref="panel"
      class="lb-panel px-box"
      :class="{ 'lb-panel--legend': tab.isOverall, 'lb-panel--compact': isShortViewport }"
      :style="{ '--lb-tab-accent': tab.accent }"
      aria-live="polite"
    >
      <!-- Top chrome: overline, board counter, attract-mode auto-cycle toggle -->
      <header class="lb-head">
        <div class="lb-topbar">
          <p class="lb-over">
            <span class="lb-over-wide">{{ tab.isOverall ? 'OVERALL MASTERY' : 'WORLD RANKING' }}</span>
            <span class="lb-over-narrow">{{ tab.isOverall ? 'ARCADE LEGEND' : 'HALL OF FAME' }}</span>
            <span class="lb-counter">{{ pad(index + 1) }}/{{ pad(tabs.length) }}</span>
          </p>
          <button
            type="button"
            class="lb-auto px-btn"
            :class="{ 'lb-auto--on': attractOn, 'px-btn--pink': !attractOn }"
            data-attract-toggle
            :aria-pressed="attractOn"
            :title="attractOn ? 'Pause attract auto-cycle [A]' : 'Start attract auto-cycle [A]'"
            @click.stop="toggleAttract"
          >
            <span class="lb-auto-dot" :class="{ active: attractOn }" aria-hidden="true" />
            <span>AUTO {{ attractOn ? '❚❚' : '▶' }}</span>
          </button>
        </div>

        <div class="lb-title-row">
          <button
            type="button"
            class="lb-step px-btn px-btn--pink"
            aria-label="Previous board"
            @click="userStep(-1)"
          >◀</button>

          <Transition :name="slideTransition" mode="out-in">
            <div :key="tab.id" class="lb-title-wrap">
              <span v-if="tab.isOverall" class="lb-title-crest" aria-hidden="true">
                <PixelTrophy kind="legend" tone="gold" :gleam="true" />
              </span>
              <h1 class="lb-title" :class="{ 'lb-title--long': isLongTitle(tab.title), 'lb-title--legend': tab.isOverall }">
                {{ tab.title }}
              </h1>
            </div>
          </Transition>

          <button
            type="button"
            class="lb-step px-btn px-btn--pink"
            aria-label="Next board"
            @click="userStep(1)"
          >▶</button>
        </div>

        <p class="lb-tagline">{{ tab.tagline }}</p>

        <!-- Instant 10-slot arcade cabinet tab bar (1 row desktop, 2×5 mobile) -->
        <nav class="lb-tabs" role="tablist" aria-label="Arcade boards">
          <button
            v-for="(t, i) in tabs"
            :key="t.id"
            type="button"
            role="tab"
            class="lb-tab"
            :class="{
              'is-active': i === index,
              'is-legend': t.isOverall,
              'is-parked': t.parked,
              'has-crown': tabStatus(t.id) === 'crown',
              'has-score': tabStatus(t.id) === 'ranked',
              'has-delta': !!deltas[t.id],
            }"
            :style="i === index ? { '--tab-c': t.accent } : undefined"
            :aria-selected="i === index"
            :aria-label="t.title"
            :title="`${t.title} [${i === 0 ? '0' : i}]`"
            @click="userGo(i)"
          >
            <span class="lb-tab-code">{{ t.short }}</span>
            <span v-if="tabStatus(t.id) !== 'none'" class="lb-tab-pip" aria-hidden="true" />
          </button>
        </nav>

        <!-- Stepped attract-mode progress bar along the board rule -->
        <div class="lb-rule" aria-hidden="true">
          <span
            class="lb-rule-fill"
            :class="{ 'is-active': attractOn && status === 'ready' }"
            :style="{ transform: `scaleX(${attractOn && status === 'ready' ? attractProgress : 0})` }"
          />
        </div>
      </header>

      <!-- Main Trophy Stage + Challenger List -->
      <Transition :name="slideTransition" mode="out-in" @after-enter="fit">
        <div :key="tab.id" ref="boardEl" class="lb-board">
          <template v-if="status === 'ready' && activeRows.length">
            <!-- Glowing Gold / Silver / Bronze Champion Podium (portrait mobile & desktop) -->
            <div v-if="showPodium" class="lb-podium" aria-label="Top three champions">
              <article
                v-for="slot in podiumSlots"
                :key="slot.rank"
                class="lb-pedestal"
                :class="[
                  `lb-pedestal--${slot.tier}`,
                  {
                    'lb-pedestal--me': !!slot.row?.me,
                    'lb-pedestal--empty': !slot.row,
                  },
                ]"
              >
                <span class="lb-pedestal-icon" aria-hidden="true">
                  <PixelTrophy :kind="slot.icon" :tone="slot.tier" :gleam="slot.rank === 1 && !!slot.row" />
                </span>

                <template v-if="slot.row">
                  <span class="lb-pedestal-avatar">
                    <PixelAvatar
                      :src="slot.row.avatar"
                      :seed="slot.row.name"
                      :n="slot.rank === 1 ? 16 : 12"
                    />
                  </span>
                  <span class="lb-pedestal-name">{{ clip(slot.row.name, slot.rank === 1 ? podiumGoldChars : podiumSideChars) }}</span>
                  <span class="lb-pedestal-score">
                    {{ podiumScore(slot.row.score) }}
                  </span>
                  <span v-if="tab.isOverall && asMastery(slot.row)" class="lb-pedestal-medals">
                    {{ masterySummary(asMastery(slot.row)!) }}
                  </span>
                  <span v-else-if="slot.row.me" class="lb-pedestal-you">YOU</span>
                </template>
                <template v-else>
                  <span class="lb-pedestal-open">OPEN</span>
                  <span class="lb-pedestal-sub">CLAIM #{{ slot.rank }}</span>
                </template>

                <span class="lb-pedestal-step">
                  <span>{{ slot.place }}</span>
                  <span v-if="slot.row?.me && tab.isOverall" class="lb-pedestal-step-you">YOU</span>
                </span>
              </article>
            </div>

            <!-- Challenger Rows (#4..#10 in podium mode, or #1..#N in compact landscape mode) -->
            <ol v-if="listRows.length || meOutside" ref="listEl" class="lb-rows">
              <li
                v-for="(row, rIdx) in listRows"
                :key="row.key"
                class="lb-row"
                :class="[
                  {
                    'lb-row--me': row.me,
                    'lb-row--gold': !showPodium && row.rank === 1,
                    'lb-row--silver': !showPodium && row.rank === 2,
                    'lb-row--bronze': !showPodium && row.rank === 3,
                  },
                ]"
                :style="{ '--stagger': `${Math.min(rIdx, 9) * 24}ms` }"
              >
                <span class="lb-rank">
                  <span v-if="!showPodium && row.rank <= 3" class="lb-rank-icon">
                    <PixelTrophy
                      :kind="row.rank === 1 ? 'crown' : row.rank === 2 ? 'cup' : 'medal'"
                      :tone="row.rank === 1 ? 'gold' : row.rank === 2 ? 'silver' : 'bronze'"
                    />
                  </span>
                  <span v-else>{{ pad(row.rank) }}</span>
                </span>
                <span class="lb-avatar">
                  <PixelAvatar :src="row.avatar" :seed="row.name" />
                </span>
                <span class="lb-name">{{ clip(row.name, row.me ? meChars : nameChars) }}</span>
                <span class="lb-row-tail">
                  <span v-if="row.me" class="lb-you" aria-hidden="true">◀ YOU</span>
                  <span v-else-if="tab.isOverall && asMastery(row)" class="lb-row-meta">
                    {{ asMastery(row)!.gamesPlayed }}G
                  </span>
                  <span class="lb-score">
                    {{ tab.isOverall ? `${formatNumber(row.score)} PTS` : formatArcadeScore(row.score) }}
                  </span>
                </span>
              </li>

              <li v-if="gapBeforeMe" class="lb-row lb-row--gap" aria-hidden="true">· · ·</li>

              <li v-if="meOutside" class="lb-row lb-row--me">
                <span class="lb-rank">{{ pad(meOutside.rank) }}</span>
                <span class="lb-avatar">
                  <PixelAvatar :src="meOutside.avatar" :seed="meOutside.name" />
                </span>
                <span class="lb-name">{{ clip(meOutside.name, meChars) }}</span>
                <span class="lb-row-tail">
                  <span class="lb-you" aria-hidden="true">◀ YOU</span>
                  <span class="lb-score">
                    {{ tab.isOverall ? `${formatNumber(meOutside.score)} PTS` : formatArcadeScore(meOutside.score) }}
                  </span>
                </span>
              </li>
            </ol>
          </template>

          <p v-else-if="status === 'loading'" class="lb-empty">SYNCING TROPHY ROOM...</p>
          <p v-else-if="status === 'error'" class="lb-empty">
            OFFLINE<br><span>THE BOARD DID NOT ANSWER</span>
          </p>
          <p v-else class="lb-empty">
            UNCLAIMED THRONE<br><span>BE THE FIRST CHAMPION</span>
          </p>

          <!-- Signed-In Pilot Callout: Rank-Up Delta + Gap-to-Next-Rank + Progress Meter -->
          <div
            v-if="status === 'ready'"
            class="lb-callout"
            :class="`lb-callout--${callout.kind}`"
          >
            <div class="lb-callout-top">
              <span v-if="activeBoard?.me" class="lb-callout-rank">
                #{{ activeBoard.me.rank }}/{{ activeBoard.total }}
              </span>
              <span v-else class="lb-callout-rank lb-callout-rank--none">UNRANKED</span>

              <span
                v-if="activeDelta"
                class="lb-delta"
                :class="`lb-delta--${activeDelta.kind}`"
              >{{ activeDelta.badge }}</span>

              <span class="lb-callout-head">{{ callout.headline }}</span>
            </div>

            <div class="lb-callout-bot">
              <div
                v-if="activeBoard?.me"
                class="lb-meter"
                role="progressbar"
                :aria-valuenow="Math.round(callout.progress * 100)"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="callout.headline"
              >
                <span
                  v-for="seg in METER_SEGS"
                  :key="seg"
                  class="lb-meter-seg"
                  :class="{ on: seg / METER_SEGS <= callout.progress + 0.001 }"
                />
              </div>
              <span v-if="callout.detail" class="lb-callout-detail">{{ callout.detail }}</span>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Pilot Identity Footer + Mastery Tier + Medal Rack -->
      <footer class="lb-footer">
        <span class="lb-footer-who">
          <span
            class="lb-avatar lb-avatar--me"
            :class="{ 'lb-avatar--pending': AVATARS_PAINTING && player && !avatar }"
          >
            <PixelAvatar :src="avatar" :seed="player?.name" :n="16" />
          </span>
          <span class="lb-footer-id">
            <span ref="footName" class="lb-footer-name">{{ player ? clip(player.name, footChars) : '· · ·' }}</span>
            <span class="lb-footer-tier" :class="`lb-tier--${myTier.color}`">
              {{ myTier.label }}<span v-if="myMastery" class="lb-footer-count"> · {{ myMastery.gamesPlayed }}/{{ mastery.totalGames }}</span>
            </span>
          </span>
        </span>

        <span v-if="status === 'ready'" class="lb-medals" aria-label="Your arcade medals">
          <span class="lb-medal-chip lb-medal-chip--gold" title="1st place crowns">
            <span class="lb-medal-ico"><PixelTrophy kind="crown" tone="gold" /></span>
            <span>{{ myMastery?.golds ?? 0 }}</span>
          </span>
          <span class="lb-medal-chip lb-medal-chip--silver" title="2nd place trophies">
            <span class="lb-medal-ico"><PixelTrophy kind="cup" tone="silver" /></span>
            <span>{{ myMastery?.silvers ?? 0 }}</span>
          </span>
          <span class="lb-medal-chip lb-medal-chip--bronze" title="3rd place medals">
            <span class="lb-medal-ico"><PixelTrophy kind="medal" tone="bronze" /></span>
            <span>{{ myMastery?.bronzes ?? 0 }}</span>
          </span>
        </span>
      </footer>
    </section>

    <p class="lb-hint px-text">
      {{ hint('←→ / 0-9 BOARDS · A AUTO · ESC PORTAL', 'SWIPE ←→ BOARDS · ⌂ PORTAL') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import PixelAvatar from './PixelAvatar.vue'
import PixelTrophy from './PixelTrophy.vue'
import { AVATARS_PAINTING, TOP_N, type BoardRow, type GameBoard } from './games'
import {
  BOARD_TABS,
  OVERALL_ID,
  classifySwipe,
  computeMasteryBoard,
  computeNextRankGap,
  computeRankDeltas,
  extractSeenRanks,
  formatArcadeScore,
  formatCompact,
  formatNumber,
  masteryTier,
  readSeenRanks,
  writeSeenRanks,
  type MasteryRow,
  type RankDelta,
} from './mastery'

/** The hall scene stays its own async chunk so `/` never pays for canvas code. */
const Hall = defineAsyncComponent(() => import('./Hall.vue'))

const { hint } = useInputMode()
const { player, avatar, lastSubmission, fetchBoards } = useLeaderboard()

const landing = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const boardEl = ref<HTMLElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
const footName = ref<HTMLElement | null>(null)

const tabs = BOARD_TABS
const index = ref(0)
const slideDir = ref<1 | -1>(1)
const pulseKey = ref(0)
const tab = computed(() => tabs[index.value]!)
const slideTransition = computed(() => (slideDir.value >= 0 ? 'lb-next' : 'lb-prev'))

const boards = ref<Record<string, GameBoard> | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')
const deltas = ref<Record<string, RankDelta>>({})
let deltasComputed = false

const mastery = computed(() => computeMasteryBoard(boards.value))
const myMastery = computed(() => mastery.value.me)
const myTier = computed(() => masteryTier(myMastery.value))

const activeBoard = computed<{ top: readonly BoardRow[]; total: number; me: BoardRow | null } | null>(() => {
  if (tab.value.isOverall) return mastery.value
  return boards.value?.[tab.value.id] ?? null
})

const activeRows = computed(() => activeBoard.value?.top ?? [])

const activeDelta = computed<RankDelta | null>(() => {
  const d = deltas.value[tab.value.id]
  if (d) return d
  // On a cold start right after finishing a run, still celebrate the fresh run.
  if (lastSubmission.value && lastSubmission.value.game === tab.value.id) {
    return { kind: 'new', places: 0, scoreGain: lastSubmission.value.score, badge: 'NEW RUN' }
  }
  return null
})

const callout = computed(() =>
  computeNextRankGap(activeBoard.value, {
    isMastery: tab.value.isOverall,
    gameTitle: tab.value.title,
  }),
)

const METER_SEGS = 12

// --- Layout & zero-scroll viewport fitting ----------------------------------

const isShortViewport = ref(false)
const rowsFit = ref(TOP_N)
const MIN_LIST_ROWS = 0

const showPodium = computed(() =>
  !isShortViewport.value && status.value === 'ready' && activeRows.value.length > 0,
)

/** Podium order: Silver (#2) left, Gold (#1) elevated center, Bronze (#3) right. */
const podiumSlots = computed(() => {
  const top = activeRows.value
  return [
    { rank: 2, place: '2ND', tier: 'silver' as const, icon: 'cup' as const, row: top[1] ?? null },
    { rank: 1, place: '1ST', tier: 'gold' as const, icon: 'crown' as const, row: top[0] ?? null },
    { rank: 3, place: '3RD', tier: 'bronze' as const, icon: 'medal' as const, row: top[2] ?? null },
  ]
})

const listStart = computed(() => (showPodium.value ? 3 : 0))
const maxListRows = computed(() => Math.max(0, activeRows.value.length - listStart.value))

const visibleListCount = computed(() => {
  const b = activeBoard.value
  if (!b) return 0
  const maxAvailable = maxListRows.value
  if (maxAvailable === 0) return 0
  const maxShownRankIfFull = listStart.value + Math.min(maxAvailable, rowsFit.value)
  const needsOutside = !!b.me && b.me.rank > maxShownRankIfFull
  const reserve = needsOutside ? 2 : 0
  const minKeep = showPodium.value ? MIN_LIST_ROWS : 3
  return Math.max(minKeep, Math.min(maxAvailable, rowsFit.value - reserve))
})

const listRows = computed(() =>
  activeRows.value.slice(listStart.value, listStart.value + visibleListCount.value),
)

const lastShownRank = computed(() => listStart.value + listRows.value.length)

const meOutside = computed<BoardRow | null>(() => {
  const b = activeBoard.value
  if (!b?.me) return null
  return b.me.rank > lastShownRank.value ? b.me : null
})

const gapBeforeMe = computed(() =>
  !!meOutside.value && meOutside.value.rank > lastShownRank.value + 1,
)

// Character budgets measured from real rendered column widths (pixel font = 0.75em advance).
const nameChars = ref(18)
const meChars = ref(14)
const footChars = ref(18)
const podiumGoldChars = ref(10)
const podiumSideChars = ref(8)

function podiumScore(score: number): string {
  if (tab.value.isOverall) return `${formatNumber(score)}P`
  return score >= 1_000_000 ? formatCompact(score) : formatNumber(score)
}

function clip(name: string, max: number): string {
  const n = name.toUpperCase()
  return n.length <= max ? n : n.slice(0, Math.max(1, max - 1)).trimEnd() + '.'
}

function charsIn(el: Element | null | undefined, min = 4): number | null {
  if (!(el instanceof HTMLElement) || !el.clientWidth) return null
  const fs = parseFloat(getComputedStyle(el).fontSize)
  if (!fs) return null
  return Math.max(min, Math.floor(el.clientWidth / (fs * 0.75)))
}

function isLongTitle(title: string): boolean {
  return title.length >= 16
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function asMastery(row: BoardRow): MasteryRow | null {
  return 'gamesPlayed' in row ? (row as MasteryRow) : null
}

function masterySummary(row: MasteryRow): string {
  if (row.golds > 0) return `${row.golds}#1 · ${row.gamesPlayed}G`
  return `${row.gamesPlayed} ${row.gamesPlayed === 1 ? 'GAME' : 'GAMES'}`
}

function tabStatus(id: string): 'crown' | 'ranked' | 'none' {
  if (status.value !== 'ready') return 'none'
  const me = id === OVERALL_ID ? mastery.value.me : boards.value?.[id]?.me
  if (!me) return 'none'
  return me.rank === 1 ? 'crown' : 'ranked'
}

function fit(): void {
  const l = landing.value
  const p = panel.value
  if (!l || !p) return

  const short = l.clientHeight <= 540
  if (isShortViewport.value !== short) {
    isShortViewport.value = short
    nextTick(fit)
    return
  }

  const cs = getComputedStyle(l)
  const available = l.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  const currentListH = listEl.value?.offsetHeight ?? 0
  // Use scrollHeight so chrome is measured accurately even if max-height temporarily clamps the panel.
  const chrome = Math.max(p.offsetHeight, p.scrollHeight) - currentListH
  const rowPx = l.clientWidth <= 640 || l.clientHeight <= 700 ? 28 : 30
  const cap = showPodium.value ? TOP_N - 3 : TOP_N
  const room = Math.max(0, available - chrome - 4)
  rowsFit.value = Math.max(0, Math.min(cap, Math.floor(room / rowPx)))

  nextTick(() => {
    nameChars.value = charsIn(boardEl.value?.querySelector('.lb-row:not(.lb-row--me):not(.lb-row--gap) .lb-name')) ?? nameChars.value
    meChars.value = charsIn(boardEl.value?.querySelector('.lb-row--me .lb-name')) ?? meChars.value
    footChars.value = charsIn(footName.value, 6) ?? footChars.value
    const goldW = charsIn(boardEl.value?.querySelector('.lb-pedestal--gold .lb-pedestal-name'), 6)
    const sideW = charsIn(boardEl.value?.querySelector('.lb-pedestal--silver .lb-pedestal-name'), 5)
    if (goldW) podiumGoldChars.value = goldW
    if (sideW) podiumSideChars.value = sideW
    else if (goldW) podiumSideChars.value = Math.max(5, goldW - 1)
  })
}

// --- Attract-mode auto-cycle ------------------------------------------------

const ATTRACT_MS = 7000
const attractOn = ref(false)
const attractProgress = ref(0)
let attractElapsed = 0
let attractLastTick = 0
let attractTimer: ReturnType<typeof setInterval> | undefined

function stopAttractTicker(): void {
  if (attractTimer) {
    clearInterval(attractTimer)
    attractTimer = undefined
  }
}

function startAttractTicker(): void {
  stopAttractTicker()
  attractLastTick = performance.now()
  attractTimer = setInterval(() => {
    if (!attractOn.value || status.value !== 'ready' || document.hidden) {
      attractLastTick = performance.now()
      return
    }
    const now = performance.now()
    const dt = Math.min(500, Math.max(0, now - attractLastTick))
    attractLastTick = now
    attractElapsed += dt
    if (attractElapsed >= ATTRACT_MS) {
      attractElapsed = 0
      attractProgress.value = 0
      goInternal(index.value + 1, 1)
    } else {
      attractProgress.value = attractElapsed / ATTRACT_MS
    }
  }, 120)
}

function pauseAttract(): void {
  if (!attractOn.value) return
  attractOn.value = false
  attractElapsed = 0
  attractProgress.value = 0
}

function toggleAttract(): void {
  attractOn.value = !attractOn.value
  attractElapsed = 0
  attractProgress.value = 0
  attractLastTick = performance.now()
}

// --- Navigation (tabs, arrows, digits, wheel, swipe) ------------------------

function goInternal(target: number, dir: 1 | -1): void {
  const next = (target + tabs.length) % tabs.length
  if (next === index.value) return
  slideDir.value = dir
  index.value = next
  pulseKey.value += 1
}

function userGo(target: number): void {
  pauseAttract()
  const next = (target + tabs.length) % tabs.length
  if (next === index.value) return
  const dir: 1 | -1 = next > index.value ? 1 : -1
  goInternal(next, dir)
}

function userStep(delta: number): void {
  pauseAttract()
  goInternal(index.value + delta, delta >= 0 ? 1 : -1)
}

function onLandingPointer(e: PointerEvent): void {
  const el = e.target as HTMLElement | null
  if (el?.closest?.('[data-attract-toggle]')) return
  pauseAttract()
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || isTypingTarget(e.target)) return
  // Escape belongs to useThemeNavigation (portal), M belongs to RadioWidget.
  if (e.key === 'Escape' || e.code === 'KeyM') return

  if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
    userStep(1)
    e.preventDefault()
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
    userStep(-1)
    e.preventDefault()
  } else if (e.key === 'Home') {
    userGo(0)
    e.preventDefault()
  } else if (e.key === 'End') {
    userGo(tabs.length - 1)
    e.preventDefault()
  } else if (e.key >= '0' && e.key <= '9') {
    const n = Number(e.key)
    if (n < tabs.length) {
      userGo(n)
      e.preventDefault()
    }
  } else if (e.code === 'KeyA') {
    if (!e.repeat) toggleAttract()
    e.preventDefault()
  } else if (e.key === ' ') {
    const el = e.target as HTMLElement | null
    if (!el?.closest?.('button, a')) {
      if (!e.repeat) toggleAttract()
      e.preventDefault()
    }
  }
}

let wheelAcc = 0
let wheelLock = 0
function onWheel(e: WheelEvent): void {
  pauseAttract()
  const now = performance.now()
  if (now < wheelLock) return
  const primary = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  wheelAcc += primary
  if (Math.abs(wheelAcc) < 50) return
  userStep(wheelAcc > 0 ? 1 : -1)
  wheelAcc = 0
  wheelLock = now + 280
}

let touchY = 0
let touchX = 0
let touchT = 0
function onTouchStart(e: TouchEvent): void {
  const el = e.target as HTMLElement | null
  if (!el?.closest?.('[data-attract-toggle]')) pauseAttract()
  if (e.touches.length !== 1) { touchT = 0; return }
  touchY = e.touches[0]!.clientY
  touchX = e.touches[0]!.clientX
  touchT = Date.now()
}

function onTouchEnd(e: TouchEvent): void {
  if (!touchT) return
  const elapsed = Date.now() - touchT
  touchT = 0
  const t = e.changedTouches[0]
  if (!t) return
  const dir = classifySwipe(t.clientX - touchX, t.clientY - touchY, elapsed)
  if (dir !== 0) userStep(dir)
}

// --- Data loading & avatar recheck -----------------------------------------

const AVATAR_RECHECK_MS = 45_000
let avatarTimer: ReturnType<typeof setTimeout> | undefined
let avatarRechecks = 0

function scheduleAvatarRecheck(): void {
  if (avatarRechecks >= 2 || avatarTimer) return
  avatarTimer = setTimeout(() => {
    avatarTimer = undefined
    avatarRechecks += 1
    load()
  }, AVATAR_RECHECK_MS)
}

async function load(): Promise<void> {
  status.value = boards.value ? 'ready' : 'loading'
  try {
    const data = await fetchBoards()
    boards.value = data.boards
    status.value = 'ready'

    // Compute rank-up deltas once per visit against the previously stored snapshot.
    const pid = data.player?.id ?? player.value?.id
    if (pid && !deltasComputed) {
      deltasComputed = true
      const currentMastery = computeMasteryBoard(data.boards)
      const currentSeen = extractSeenRanks(data.boards, currentMastery)
      const priorSeen = readSeenRanks(pid)
      deltas.value = computeRankDeltas(priorSeen, currentSeen)
      writeSeenRanks(pid, currentSeen)
    }

    if (AVATARS_PAINTING && data.player && !data.player.avatar) scheduleAvatarRecheck()
  } catch {
    status.value = 'error'
  }
}

let observer: ResizeObserver | undefined

onMounted(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  attractOn.value = !reduced
  startAttractTicker()

  document.addEventListener('keydown', onKeyDown)
  document.addEventListener('wheel', onWheel, { passive: true })
  document.addEventListener('touchstart', onTouchStart, { passive: true })
  document.addEventListener('touchend', onTouchEnd, { passive: true })
  observer = new ResizeObserver(() => fit())
  if (landing.value) observer.observe(landing.value)
  fit()
  load().then(() => nextTick(fit))
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('wheel', onWheel)
  document.removeEventListener('touchstart', onTouchStart)
  document.removeEventListener('touchend', onTouchEnd)
  observer?.disconnect()
  stopAttractTicker()
  if (avatarTimer) clearTimeout(avatarTimer)
})

watch([index, status], () => nextTick(fit))
</script>

<style scoped>
.lb-landing {
  --lb-shadow: 2px 2px 0 #0b0616;
  position: relative;
  width: 100vw;
  height: var(--app-height, 100dvh);
  overflow: hidden;
  touch-action: none;
  display: grid;
  place-items: center;
  padding: 52px 12px calc(52px + var(--app-safe-bottom, 0px));
  box-sizing: border-box;
}

/* Neon Shrine's 5×7 pixel font everywhere, in crisp 8 px steps. */
.lb-panel,
.lb-hud,
.lb-hint {
  font-family: var(--font-pixel);
  font-weight: 400;
  letter-spacing: 0;
  text-transform: uppercase;
  -webkit-font-smoothing: none;
  font-size: 16px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

/* Top-left Hall HUD (desktop; stays clear of top-right RadioWidget). */
.lb-hud {
  position: absolute;
  z-index: 2;
  top: 16px;
  left: 16px;
  right: min(calc(60vw + 24px), 364px);
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  color: var(--lb-gold);
  text-shadow: var(--lb-shadow);
}

.lb-hud-icon {
  width: 22px;
  height: 18px;
  flex: none;
}

.lb-hud-meta {
  color: var(--lb-text-muted);
  overflow: hidden;
  text-overflow: clip;
}

@media (max-width: 959px) {
  .lb-hud-meta { display: none; }
}

/* Main Neon Shrine dialog box (.px-box). */
.lb-panel {
  z-index: 2;
  width: min(560px, 100%);
  max-height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 14px 16px 12px;
  box-sizing: border-box;
  color: var(--lb-text);
  --px-edge: var(--lb-tab-accent, var(--lb-accent));
  transition-property: box-shadow;
  transition-duration: 180ms;
}

.lb-panel--legend {
  --px-edge: var(--lb-gold);
}

.lb-panel--legend::before {
  background: rgba(255, 210, 63, 0.42);
}

.lb-head {
  flex: none;
}

.lb-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.lb-over {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--lb-text-subtle);
}

.lb-counter {
  color: var(--lb-accent);
}

.lb-panel--legend .lb-over-wide,
.lb-panel--legend .lb-over-narrow {
  color: var(--lb-gold);
}

.lb-over-narrow { display: none; }

/* Attract-mode auto-cycle toggle button. */
.lb-auto {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  font-size: 16px;
  line-height: 1;
  transition-property: transform, background-color, color;
  transition-duration: 120ms;
}

.lb-auto::after {
  content: '';
  position: absolute;
  inset: -6px;
}

.lb-auto:active { transform: scale(0.96); }

.lb-auto--on {
  --px-edge: var(--lb-gold);
  color: var(--lb-gold);
}

.lb-auto-dot {
  width: 6px;
  height: 6px;
  background: var(--lb-text-subtle);
  flex: none;
}

.lb-auto-dot.active {
  background: var(--lb-gold);
  animation: lb-blink 1.1s steps(1) infinite;
}

/* Board title row with ◀ / ▶ buttons. */
.lb-title-row {
  display: grid;
  grid-template-columns: 32px 1fr 32px;
  align-items: center;
  column-gap: 8px;
}

.lb-title-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
}

.lb-title-crest {
  width: 22px;
  height: 22px;
  flex: none;
}

.lb-title {
  margin: 0;
  font-size: 24px;
  font-weight: 400;
  line-height: 1.05;
  color: var(--lb-tab-accent, var(--lb-accent));
  text-shadow: 3px 3px 0 #0b0616;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: clip;
}

.lb-title--legend {
  color: var(--lb-gold);
  text-shadow: 3px 3px 0 #0b0616, 0 0 14px rgba(255, 210, 63, 0.4);
}

.lb-title--long {
  font-size: 16px;
  white-space: normal;
  line-height: 1.15;
}

.lb-step {
  position: relative;
  width: 32px;
  height: 28px;
  padding: 0;
  display: grid;
  place-items: center;
  transition-property: transform, background-color, color;
  transition-duration: 120ms;
}

.lb-step::after {
  content: '';
  position: absolute;
  inset: -6px -4px;
}

.lb-step:active { transform: scale(0.96); }

.lb-tagline {
  margin: 6px 0 0;
  text-align: center;
  line-height: 1.15;
  color: var(--lb-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: clip;
}

/* Instant 10-cabinet arcade tab bar. */
.lb-tabs {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 4px;
  margin-top: 8px;
}

.lb-tab {
  position: relative;
  height: 24px;
  padding: 0 2px;
  border: 0;
  border-radius: 0;
  background: rgba(28, 16, 48, 0.85);
  color: var(--lb-text-subtle);
  font-family: var(--font-pixel);
  font-size: 16px;
  line-height: 1;
  text-transform: uppercase;
  cursor: pointer;
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 0 2px #2a1f4a;
  -webkit-tap-highlight-color: transparent;
  transition-property: transform, background-color, color, box-shadow;
  transition-duration: 120ms;
}

.lb-tab:hover,
.lb-tab:focus-visible {
  outline: none;
  color: var(--lb-text);
  box-shadow: inset 0 0 0 2px #6b46b8;
}

.lb-tab:active { transform: scale(0.96); }

.lb-tab.is-legend {
  color: var(--lb-gold);
}

.lb-tab.is-parked:not(.is-active) {
  opacity: 0.72;
}

.lb-tab.is-active {
  background: var(--tab-c, var(--lb-accent));
  color: #0b0616;
  box-shadow: 0 0 10px color-mix(in srgb, var(--tab-c, var(--lb-accent)) 45%, transparent);
}

/* Corner pip on tabs where the signed-in pilot holds a score or #1 crown. */
.lb-tab-pip {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 4px;
  height: 4px;
  background: var(--lb-pink);
}

.lb-tab.has-crown .lb-tab-pip {
  background: var(--lb-gold);
}

.lb-tab.is-active .lb-tab-pip {
  background: #0b0616;
}

/* Board top rule with attract-mode fill bar. */
.lb-rule {
  position: relative;
  height: 2px;
  margin-top: 8px;
  background: var(--lb-violet);
  overflow: hidden;
}

.lb-rule-fill {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--lb-tab-accent, var(--lb-gold));
  transform-origin: left center;
  transition-property: transform;
  transition-duration: 110ms;
  transition-timing-function: linear;
}

/* Main board container. */
.lb-board {
  min-height: 0;
  padding: 8px 0 6px;
  border-bottom: 2px solid var(--lb-violet);
  margin-bottom: 8px;
}

/* --- Champion Podium Showcase (#2 Silver | #1 Gold | #3 Bronze) --- */
.lb-podium {
  display: grid;
  grid-template-columns: 1fr 1.16fr 1fr;
  align-items: end;
  gap: 8px;
  margin-bottom: 8px;
}

.lb-pedestal {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 4px 0;
  min-width: 0;
  background: rgba(20, 11, 38, 0.9);
  box-sizing: border-box;
  animation: lb-rise 200ms cubic-bezier(0.2, 0, 0, 1) both;
}

.lb-pedestal--gold {
  padding-top: 8px;
  background: linear-gradient(180deg, rgba(255, 210, 63, 0.16) 0%, rgba(20, 11, 38, 0.94) 100%);
  box-shadow:
    0 -2px 0 0 var(--lb-gold),
    0 2px 0 0 var(--lb-gold),
    -2px 0 0 0 var(--lb-gold),
    2px 0 0 0 var(--lb-gold),
    0 0 18px rgba(255, 210, 63, 0.24);
  animation-delay: 20ms;
}

.lb-pedestal--silver {
  background: linear-gradient(180deg, rgba(212, 228, 255, 0.12) 0%, rgba(20, 11, 38, 0.92) 100%);
  box-shadow:
    0 -2px 0 0 var(--lb-silver),
    0 2px 0 0 var(--lb-silver),
    -2px 0 0 0 var(--lb-silver),
    2px 0 0 0 var(--lb-silver);
  animation-delay: 70ms;
}

.lb-pedestal--bronze {
  background: linear-gradient(180deg, rgba(255, 157, 92, 0.12) 0%, rgba(20, 11, 38, 0.92) 100%);
  box-shadow:
    0 -2px 0 0 var(--lb-bronze),
    0 2px 0 0 var(--lb-bronze),
    -2px 0 0 0 var(--lb-bronze),
    2px 0 0 0 var(--lb-bronze);
  animation-delay: 110ms;
}

.lb-pedestal--me {
  box-shadow:
    0 -2px 0 0 var(--lb-pink),
    0 2px 0 0 var(--lb-pink),
    -2px 0 0 0 var(--lb-pink),
    2px 0 0 0 var(--lb-pink),
    0 0 16px rgba(255, 47, 160, 0.35);
}

.lb-pedestal--empty {
  opacity: 0.45;
  box-shadow:
    0 -2px 0 0 #352a66,
    0 2px 0 0 #352a66,
    -2px 0 0 0 #352a66,
    2px 0 0 0 #352a66;
}

.lb-pedestal-icon {
  width: 22px;
  height: 18px;
  flex: none;
}

.lb-pedestal--gold .lb-pedestal-icon {
  width: 26px;
  height: 22px;
}

.lb-pedestal-avatar {
  width: 24px;
  height: 24px;
  flex: none;
  background: #140b26;
}

.lb-pedestal--gold .lb-pedestal-avatar {
  width: 32px;
  height: 32px;
  box-shadow: 0 0 0 2px var(--lb-gold);
}

.lb-pedestal--silver .lb-pedestal-avatar { box-shadow: 0 0 0 2px var(--lb-silver); }
.lb-pedestal--bronze .lb-pedestal-avatar { box-shadow: 0 0 0 2px var(--lb-bronze); }
.lb-pedestal--me .lb-pedestal-avatar { box-shadow: 0 0 0 2px var(--lb-pink); }

.lb-pedestal-name {
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: clip;
  text-align: center;
  color: var(--lb-text);
  text-shadow: var(--lb-shadow);
}

.lb-pedestal--me .lb-pedestal-name { color: var(--lb-pink); }

.lb-pedestal-score {
  color: var(--lb-accent);
  text-shadow: var(--lb-shadow);
}

.lb-pedestal--gold .lb-pedestal-score { color: var(--lb-gold); }
.lb-pedestal--silver .lb-pedestal-score { color: var(--lb-silver); }
.lb-pedestal--bronze .lb-pedestal-score { color: var(--lb-bronze); }

.lb-pedestal-medals {
  color: var(--lb-text-muted);
}

.lb-pedestal-you {
  color: var(--lb-pink);
}

.lb-pedestal-open {
  color: var(--lb-text-subtle);
  padding-top: 8px;
}

.lb-pedestal-sub {
  color: var(--lb-text-subtle);
  padding-bottom: 6px;
}

.lb-pedestal-step {
  width: 100%;
  margin-top: 2px;
  padding: 4px 4px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #0b0616;
  text-align: center;
}

.lb-pedestal--gold .lb-pedestal-step {
  padding: 6px 4px;
  background: var(--lb-gold);
}

.lb-pedestal--silver .lb-pedestal-step { background: var(--lb-silver); }
.lb-pedestal--bronze .lb-pedestal-step { background: var(--lb-bronze); }
.lb-pedestal--empty .lb-pedestal-step { background: #2a1f4a; color: var(--lb-text-subtle); }

.lb-pedestal-step-you {
  padding: 1px 3px;
  background: var(--lb-pink);
  color: #0b0616;
}

/* --- Challenger Rows (#4..#10, or #1..#N in compact mode) --- */
.lb-rows {
  list-style: none;
  margin: 0;
  padding: 0;
}

.lb-row {
  display: grid;
  grid-template-columns: 32px 24px 1fr auto;
  align-items: center;
  column-gap: 10px;
  height: 30px;
  padding: 0 8px;
  box-sizing: border-box;
  white-space: nowrap;
  animation: lb-row-in 160ms cubic-bezier(0.2, 0, 0, 1) var(--stagger, 0ms) both;
}

.lb-row-tail {
  display: inline-flex;
  align-items: center;
  justify-self: end;
  gap: 8px;
}

.lb-rank {
  color: var(--lb-text-subtle);
  display: flex;
  align-items: center;
}

.lb-rank-icon {
  width: 20px;
  height: 18px;
}

.lb-row--gold .lb-rank,
.lb-row--gold .lb-score { color: var(--lb-gold); }
.lb-row--silver .lb-rank,
.lb-row--silver .lb-score { color: var(--lb-silver); }
.lb-row--bronze .lb-rank,
.lb-row--bronze .lb-score { color: var(--lb-bronze); }

.lb-name {
  overflow: hidden;
  text-overflow: clip;
  color: var(--lb-text);
  text-shadow: var(--lb-shadow);
}

.lb-avatar {
  display: block;
  width: 24px;
  height: 24px;
  box-shadow: 0 0 0 2px #2a1f4a;
  background: #140b26;
}

.lb-row--gold .lb-avatar { box-shadow: 0 0 0 2px var(--lb-gold); }
.lb-row--silver .lb-avatar { box-shadow: 0 0 0 2px var(--lb-silver); }
.lb-row--bronze .lb-avatar { box-shadow: 0 0 0 2px var(--lb-bronze); }

.lb-row--me .lb-avatar,
.lb-avatar--me { box-shadow: 0 0 0 2px var(--lb-pink); }

.lb-you {
  color: var(--lb-pink);
}

.lb-row-meta {
  color: var(--lb-text-subtle);
}

.lb-score {
  color: var(--lb-accent);
  text-shadow: var(--lb-shadow);
}

.lb-row--me {
  margin: 3px 2px;
  background: rgba(255, 47, 160, 0.16);
  box-shadow:
    0 -2px 0 0 var(--lb-pink),
    0 2px 0 0 var(--lb-pink),
    -2px 0 0 0 var(--lb-pink),
    2px 0 0 0 var(--lb-pink);
  height: 28px;
}

.lb-row--me .lb-name { color: var(--lb-pink); }

.lb-row--gap {
  grid-template-columns: 1fr;
  text-align: center;
  height: 22px;
  color: var(--lb-text-subtle);
}

.lb-empty {
  margin: 0;
  min-height: 112px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 12px;
  text-align: center;
  color: var(--lb-text);
  text-shadow: var(--lb-shadow);
}

.lb-empty span { color: var(--lb-pink); }

/* --- Signed-In Pilot Callout Bar (Delta + Gap-to-Next-Rank + Meter) --- */
.lb-callout {
  margin-top: 8px;
  padding: 6px 8px;
  background: rgba(24, 13, 44, 0.9);
  box-shadow: inset 0 0 0 2px #352a66;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lb-callout--crown,
.lb-callout--sole-crown {
  box-shadow: inset 0 0 0 2px var(--lb-gold);
  background: rgba(255, 210, 63, 0.08);
}

.lb-callout--chase {
  box-shadow: inset 0 0 0 2px var(--lb-accent);
}

.lb-callout--top10 {
  box-shadow: inset 0 0 0 2px var(--lb-pink);
}

.lb-callout-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  min-width: 0;
}

.lb-callout-rank {
  flex: none;
  color: var(--lb-pink);
  text-shadow: var(--lb-shadow);
}

.lb-callout-rank--none {
  color: var(--lb-text-subtle);
}

.lb-delta {
  flex: none;
  padding: 2px 5px;
  color: #0b0616;
}

.lb-delta--up { background: var(--lb-lime); }
.lb-delta--new { background: var(--lb-accent); }
.lb-delta--pb { background: var(--lb-gold); }
.lb-delta--down { background: var(--lb-pink); }

.lb-callout-head {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: clip;
  text-align: right;
  color: var(--lb-text);
  text-shadow: var(--lb-shadow);
}

.lb-callout--crown .lb-callout-head,
.lb-callout--sole-crown .lb-callout-head {
  color: var(--lb-gold);
}

.lb-callout-bot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lb-meter {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  gap: 2px;
  height: 6px;
}

.lb-meter-seg {
  background: #231842;
}

.lb-meter-seg.on {
  background: var(--lb-accent);
}

.lb-callout--crown .lb-meter-seg.on,
.lb-callout--sole-crown .lb-meter-seg.on {
  background: var(--lb-gold);
}

.lb-callout--top10 .lb-meter-seg.on {
  background: var(--lb-pink);
}

.lb-callout-detail {
  flex: none;
  max-width: 58%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: clip;
  color: var(--lb-text-muted);
}

/* --- Pilot Identity Footer & Medal Rack --- */
.lb-footer {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.lb-footer-who {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.lb-avatar--me {
  flex: none;
  width: 32px;
  height: 32px;
}

.lb-avatar--pending {
  animation: lb-blink 1.2s steps(1) infinite;
}

.lb-footer-id {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.lb-footer-name {
  overflow: hidden;
  white-space: nowrap;
  color: var(--lb-pink);
  text-shadow: var(--lb-shadow);
}

.lb-footer-tier {
  color: var(--lb-text-subtle);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: clip;
}

.lb-tier--gold { color: var(--lb-gold); }
.lb-tier--cyan { color: var(--lb-accent); }
.lb-tier--pink { color: var(--lb-pink); }

.lb-medals {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.lb-medal-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.lb-medal-chip--gold { color: var(--lb-gold); }
.lb-medal-chip--silver { color: var(--lb-silver); }
.lb-medal-chip--bronze { color: var(--lb-bronze); }

.lb-medal-ico {
  width: 16px;
  height: 15px;
  flex: none;
}

/* Bottom control hint (desktop). */
.lb-hint {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 0;
  bottom: calc(18px + var(--app-safe-bottom, 0px));
  margin: 0;
  text-align: center;
  color: var(--lb-pink);
  text-shadow: var(--lb-shadow);
}

/* --- Animations & Transitions (180ms rhythm, reduced-motion safe) --- */
.lb-next-enter-active,
.lb-next-leave-active,
.lb-prev-enter-active,
.lb-prev-leave-active {
  transition-property: opacity, transform;
  transition-duration: 160ms;
  transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
}

.lb-next-enter-from { opacity: 0; transform: translateX(8px); }
.lb-next-leave-to { opacity: 0; transform: translateX(-8px); }
.lb-prev-enter-from { opacity: 0; transform: translateX(-8px); }
.lb-prev-leave-to { opacity: 0; transform: translateX(8px); }

@keyframes lb-rise {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes lb-row-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes lb-blink {
  50% { opacity: 0.35; }
}

@media (prefers-reduced-motion: reduce) {
  .lb-pedestal,
  .lb-row,
  .lb-auto-dot.active,
  .lb-avatar--pending {
    animation: none;
  }
  .lb-next-enter-from,
  .lb-next-leave-to,
  .lb-prev-enter-from,
  .lb-prev-leave-to {
    transform: none;
  }
  .lb-step:active,
  .lb-tab:active,
  .lb-auto:active {
    transform: none;
  }
}

/* --- Wide Desktop: panel on the left, Hero Statue & Arch on the right --- */
@media (min-width: 960px) and (min-height: 640px) {
  .lb-landing {
    justify-items: start;
    padding: 52px 24px calc(52px + var(--app-safe-bottom, 0px)) clamp(36px, 7vw, 120px);
  }
  .lb-panel {
    width: min(580px, 56vw);
  }
}

/* --- Mobile Portrait & Narrow Viewports (375×667 target) --- */
@media (max-width: 640px), (max-height: 700px) {
  .lb-landing {
    padding: 52px 10px calc(50px + var(--app-safe-bottom, 0px));
  }
  .lb-panel {
    padding: 10px 10px 8px;
  }
  .lb-hud { display: none; }
  .lb-hint { display: none; }
  .lb-over-wide { display: none; }
  .lb-over-narrow { display: inline; }
  .lb-tagline { display: none; }
  .lb-title-row { grid-template-columns: 28px 1fr 28px; column-gap: 6px; }
  .lb-step { width: 28px; height: 24px; }
  .lb-title { font-size: 24px; text-shadow: 2px 2px 0 #0b0616; }
  .lb-title--long { font-size: 16px; }
  .lb-tabs {
    grid-template-columns: repeat(5, 1fr);
    gap: 3px;
    margin-top: 6px;
  }
  .lb-tab { height: 22px; }
  .lb-rule { margin-top: 6px; }
  .lb-board { padding: 6px 0 5px; margin-bottom: 6px; }
  .lb-podium { gap: 5px; margin-bottom: 6px; }
  .lb-pedestal { gap: 3px; padding: 5px 3px 0; }
  .lb-pedestal--gold { padding-top: 6px; }
  .lb-pedestal-icon { width: 18px; height: 15px; }
  .lb-pedestal--gold .lb-pedestal-icon { width: 22px; height: 18px; }
  .lb-pedestal--gold .lb-pedestal-avatar { width: 28px; height: 28px; }
  .lb-pedestal-step { padding: 3px 2px; }
  .lb-pedestal--gold .lb-pedestal-step { padding: 4px 2px; }
  .lb-row {
    height: 28px;
    padding: 0 5px;
    column-gap: 7px;
    grid-template-columns: 26px 24px 1fr auto;
  }
  .lb-callout { margin-top: 6px; padding: 5px 6px; gap: 4px; }
  .lb-callout-detail { max-width: 52%; }
  .lb-medals { gap: 6px; }
}

@media (max-width: 440px) {
  .lb-row .lb-you { display: none; }
  .lb-row .lb-row-meta { display: none; }
  .lb-pedestal-medals { display: none; }
  .lb-callout-detail { display: none; }
  .lb-footer-count { display: none; }
}

/* --- Landscape Phones (e.g. 667×375): compact list mode left of radio --- */
@media (max-height: 540px) {
  .lb-hud,
  .lb-hint,
  .lb-tagline { display: none; }
  .lb-landing {
    justify-items: start;
    padding: 8px 12px calc(10px + var(--app-safe-bottom, 0px));
  }
  .lb-panel {
    width: min(540px, calc(100vw - 300px));
    padding: 8px 10px 6px;
  }
  .lb-tabs {
    grid-template-columns: repeat(5, 1fr);
    gap: 3px;
    margin-top: 4px;
  }
  .lb-tab { height: 18px; }
  .lb-rule { margin-top: 4px; }
  .lb-board { padding: 4px 0; margin-bottom: 4px; }
  .lb-row { height: 26px; }
  .lb-row .lb-you { display: none; }
  .lb-callout { margin-top: 4px; padding: 4px 6px; gap: 3px; }
  .lb-avatar--me { width: 24px; height: 24px; }
  .lb-footer-tier { display: none; }
}

@media (max-height: 540px) and (min-width: 820px) {
  .lb-tabs { grid-template-columns: repeat(10, 1fr); }
}
</style>
