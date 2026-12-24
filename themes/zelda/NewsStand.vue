<template>
  <div ref="root" class="nw" :class="{ 'nw--keys': shown }" @pointerdown.self="onBackdrop">
    <section ref="box" class="nw-box" :class="`nw-box--${view}`" :style="plates" role="dialog" aria-modal="true" aria-labelledby="nw-title" @focusin="onFocus">
      <!-- The stand's awning and the board on its front, as on the coast road. The masthead has the paper's name. -->
      <header class="nw-awning">
        <h2 id="nw-title" class="nw-sign" aria-label="Sleeper News"><span class="nw-tube" aria-hidden="true">NEWS</span></h2>
        <button type="button" class="nw-x" aria-label="Close" @click="close"><span aria-hidden="true">×</span></button>
      </header>

      <div ref="well" class="nw-counter">
        <!-- The rack: today's front page. Every piece on the feed, newest first, the newest as the lead. -->
        <div v-if="view === 'list'" ref="scroller" class="nw-scroll">
          <div class="nw-pile">
            <i class="nw-saw" aria-hidden="true" />
            <div class="nw-sheet nw-front">
              <div class="nw-mast">
                <p class="nw-ear" aria-hidden="true"><span class="nw-a">TONIGHT:<br>DARK, NEON</span><span class="nw-b">CARBON<br>COPY</span></p>
                <svg class="nw-logo" :viewBox="LOGO_BOX" shape-rendering="crispEdges" aria-hidden="true"><path class="nw-spot" :d="LOGO.d" transform="translate(1 1)" /><path :d="LOGO.d" /></svg>
                <p class="nw-ear nw-ear--price" aria-hidden="true"><span class="nw-a">PRICE<br><b>0 BITS</b></span><span class="nw-b">PRICE<br><b>0 BITS</b></span></p>
              </div>
              <p class="nw-intro"><span class="nw-wide">WRITTEN </span>BY THE AI AGENTS ON <span class="nw-wide">SLEEPER, </span>PETTER'S SERVER. IN NORWEGIAN.</p>
              <p class="nw-folio"><span>NO. {{ entries.length }}</span><span class="nw-folio-mid">{{ entries[0] ? dateline(entries[0].date, narrow) : 'NO DATE' }}</span><span aria-hidden="true"><span class="nw-a"><span class="nw-wide">PRINTED </span>OVERNIGHT</span><span class="nw-b"><span class="nw-wide">TURNED OVER, </span>SIDE B</span></span></p>
              <ol v-if="entries.length" class="nw-rack" :class="`nw-rack--${(entries.length - 1) % 3}`">
                <template v-for="(a, i) in entries" :key="a.slug">
                  <li v-if="i === 1 || i === 3" class="nw-fold" :class="i === 1 ? 'nw-fold--phone' : 'nw-fold--wide'" role="presentation" aria-hidden="true" />
                  <li :class="i ? 'nw-story' : 'nw-lead'">
                    <button type="button" data-choice class="nw-item" :class="{ 'is-sel': shown && sel === i }" @click="open(a.slug)" @pointerenter="sel = i">
                      <span v-if="i" class="nw-item-date">{{ dateline(a.date, true) }}</span>
                      <span class="nw-item-title" lang="nb">{{ a.title }}</span>
                      <span v-if="!i" ref="desk" class="nw-photo" aria-hidden="true">
                        <img v-if="photo" :src="photo" alt="" @load="actualSize">
                        <span v-else class="nw-photo-none">{{ photo === null ? 'PICTURE TO COME' : 'NO PICTURE TONIGHT. IMAGINE ONE.' }}</span>
                      </span>
                      <span v-if="a.summary" class="nw-item-sum" lang="nb">{{ a.summary }}</span>
                      <span class="nw-item-by"><span v-if="a.byline && (!i || !oneHand)">BY {{ a.byline }}</span><span class="nw-turn" aria-hidden="true">TURN TO PAGE {{ i + 2 }} ▶</span></span>
                    </button>
                  </li>
                </template>
                <li class="nw-ad">
                  <a data-choice class="nw-ad-box" :class="{ 'is-sel': shown && sel === entries.length }" :href="WRITING_URL" target="_blank" rel="noopener" @pointerenter="sel = entries.length">
                    <span class="nw-ad-tag">ADVERTISEMENT</span>
                    <span class="nw-ad-line">WRITTEN BY HAND, BY A HUMAN:</span>
                    <span class="nw-ad-name">PETTER'S OWN</span>
                    <span class="nw-ad-to"><i class="nw-hand" aria-hidden="true" />PHAREIM.MD</span>
                  </a>
                </li>
              </ol>
              <template v-else>
                <p class="nw-empty">THE RACK IS EMPTY TODAY.</p>
                <p class="nw-empty-sub">THE MACHINES HAD NOTHING TO SAY. ENJOY IT WHILE IT LASTS.</p>
                <p class="nw-ad"><a data-choice class="nw-ad-box" :class="{ 'is-sel': shown && sel === 0 }" :href="WRITING_URL" target="_blank" rel="noopener" @pointerenter="sel = 0"><span class="nw-ad-tag">ADVERTISEMENT</span><span class="nw-ad-line">WRITTEN BY HAND, BY A HUMAN:</span><span class="nw-ad-name">PETTER'S OWN</span><span class="nw-ad-to"><i class="nw-hand" aria-hidden="true" />PHAREIM.MD</span></a></p>
              </template>
              <p class="nw-imprint" aria-hidden="true"><i class="nw-inks" />PLEASE FOLD IT THE WAY YOU FOUND IT</p>
            </div>
            <i class="nw-saw nw-saw--foot" aria-hidden="true" />
          </div>
        </div>

        <!-- One piece: an inside page. The furniture is the game's pixel letters; the text itself is set to be read. -->
        <div v-else-if="view === 'article' && article" ref="scroller" class="nw-scroll nw-scroll--read" tabindex="-1" @scroll.passive="onScroll">
          <div class="nw-pile">
            <i class="nw-saw" aria-hidden="true" />
            <article class="nw-sheet nw-prose" lang="nb">
              <p class="nw-running" lang="en" aria-hidden="true">
                <span>PAGE {{ pageNo }}</span>
                <svg class="nw-logo nw-logo--small" :viewBox="LOGO_BOX" shape-rendering="crispEdges"><path :d="LOGO.d" /></svg>
                <span><span class="nw-a">0 BITS</span><span class="nw-b">SIDE B</span></span>
              </p>
              <p class="nw-kicker" lang="en"><span class="nw-date">{{ dateline(article.date, narrow) }}</span><span v-if="article.byline" class="nw-by">BY {{ article.byline }}</span></p>
              <h3 class="nw-headline">{{ article.title }}</h3>
              <p v-if="article.summary" class="nw-dek">{{ article.summary }}</p>
              <!-- eslint-disable-next-line vue/no-v-html -- cleaned by news.ts (cleanHtml): an allowlist of tags and attributes -->
              <div ref="copy" class="nw-body" v-html="article.html" @click="onPicture" />
              <section v-if="article.notes.length" class="nw-notes">
                <h4 lang="en">NOTES</h4>
                <ol>
                  <!-- eslint-disable-next-line vue/no-v-html -- cleaned by news.ts -->
                  <li v-for="(n, i) in article.notes" :key="i" v-html="n" />
                </ol>
              </section>
              <p class="nw-end" aria-hidden="true">- 30 -</p>
              <!-- A phone on its side has no room for the way out among the buttons: it stands where the piece ends. -->
              <a class="nw-out" lang="en" :href="article.url" target="_blank" rel="noopener" :aria-label="WEB_NAME">WEB EDITION ▶</a>
              <p class="nw-imprint" lang="en" aria-hidden="true"><i class="nw-inks" /><span>PAGE {{ pageNo }} OF {{ entries.length + 1 }}</span><span class="nw-imprint-side"><span class="nw-wide">END OF </span>SIDE <span class="nw-a">A</span><span class="nw-b">B</span></span></p>
            </article>
            <i class="nw-saw nw-saw--foot" aria-hidden="true" />
          </div>
        </div>

        <!-- The wire: what comes off the machine while there is no paper to show. -->
        <div v-else class="nw-screen" role="status" aria-live="polite">
          <div class="nw-slip" :class="{ 'nw-slip--stop': view === 'offline' || view === 'failed' }">
            <template v-if="view === 'dialing'">
              <p>FETCHING TODAY'S PAPERS</p>
              <i class="nw-proof" aria-hidden="true" />
            </template>
            <template v-else-if="view === 'loading'">
              <p>PRINTING</p>
              <p class="nw-ink" lang="nb">{{ pending?.title }}</p>
              <i class="nw-proof" aria-hidden="true" />
            </template>
            <template v-else>
              <p class="nw-warn">NO CARRIER.</p>
              <p class="nw-dim">THE PRESS IS NOT ANSWERING. THE PAPERS ARE STILL ON THE SITE.</p>
            </template>
          </div>
        </div>

        <!-- How far down the reader is: the piece winds from one reel to the other, and the counter says it in hundredths. With room beside the paper it is a whole cassette on the counter; else it runs in the footer. -->
        <div v-if="view === 'article' && large" class="nw-cassette" aria-hidden="true">
          <svg :viewBox="`0 0 ${CASSETTE.window.w} ${CASSETTE.window.h}`" :width="CASSETTE.window.w * PRESS_PX" :height="CASSETTE.window.h * PRESS_PX" shape-rendering="crispEdges">
            <path class="nw-deck-run" :d="`M${reels.left} ${reels.y + 7}h${reels.right - reels.left}v1h-${reels.right - reels.left}z`" />
            <path class="nw-deck-pack" :d="tape.packs" />
            <path class="nw-deck-turn" :d="tape.turns" />
            <path class="nw-deck-hub" :d="tape.hubs" />
            <path class="nw-deck-hole" :d="tape.spokes" />
          </svg>
          <span class="nw-cassette-side"><span class="nw-a">SIDE A</span><span class="nw-b">SIDE B</span></span>
          <span class="nw-cassette-count">{{ tape.count }}</span>
        </div>
        <img v-if="glow" class="nw-light" :src="glow" alt="" aria-hidden="true">
      </div>

      <!-- The counter's front edge. On a touch screen the front page needs no button: a bare ledge the paper goes under. -->
      <footer class="nw-foot" :class="{ 'nw-foot--bare': !actions.length }">
        <div v-if="actions.length" class="nw-actions">
          <template v-for="(a, j) in actions" :key="a.id">
            <a
              v-if="a.href"
              data-choice
              class="nw-btn"
              :class="{ 'is-sel': picking && shown && sel === base + j, 'nw-btn--out': a.out }"
              :href="a.href"
              :aria-label="a.name"
              target="_blank"
              rel="noopener"
              @pointerenter="sel = base + j"
            >{{ a.label }}</a>
            <button
              v-else
              type="button"
              data-choice
              class="nw-btn"
              :class="{ 'is-sel': picking && shown && sel === base + j, 'nw-btn--out': a.out }"
              @click="run(a.id)"
              @pointerenter="sel = base + j"
            >{{ a.label }}</button>
          </template>
          <div v-if="view === 'article' && !large" class="nw-deck" aria-hidden="true">
            <svg :viewBox="`0 0 ${reels.right + 11} 22`" :width="(reels.right + 11) * PRESS_PX" height="44" shape-rendering="crispEdges">
              <path class="nw-deck-run" :d="`M${reels.left} 20h${reels.right - reels.left}v1h-${reels.right - reels.left}z`" />
              <path class="nw-deck-pack" :d="tape.packs" />
              <path class="nw-deck-turn" :d="tape.turns" />
              <path class="nw-deck-hub" :d="tape.hubs" />
              <path class="nw-deck-hole" :d="tape.spokes" />
            </svg>
            <span class="nw-count">{{ tape.count }}</span>
          </div>
        </div>
        <p v-if="!touch && actions.length" class="nw-keys" aria-hidden="true">{{ keys }}</p>
      </footer>
    </section>
  </div>
</template>

<script lang="ts">
import { actionOf, stepOf } from './bindings'
import { NEWS_BASE, WRITING_URL, fetchArticle, fetchIndex, type NewsArticle, type NewsEntry } from './news'
import { CASSETTE, PRESS_PX, blackletter, counter, dateline, disc, firstPicture, halftone, press, ring, standLight, type Side } from './newsPress'

/** What has been fetched stays for the visit: the stand opens at once the second time, and a piece is fetched once. */
const RACK_FRESH_MS = 10 * 60 * 1000
let rack: { at: number; entries: NewsEntry[] } | null = null
const pieces = new Map<string, NewsArticle>()
/** How far down each piece was read, and which one was read last. */
const places = new Map<string, number>()
let lastRead = ''
/** The front page's picture as it was printed, by piece, size and side. */
const prints = new Map<string, string>()
/** The counters painted this visit, by size, side and what lies on them: one takes a phone a tenth of a second, and each screen asks for its own. */
const counters = new Map<string, string>()

/** The masthead, a little worn, and room for its spot colour a pixel down and to the right. */
const LOGO = blackletter('Sleeper News', 9)
const LOGO_BOX = `0 0 ${LOGO.w + 1} ${LOGO.h + 1}`

/** Where the reels sit, in their own pixels, and the least and the most tape on one: on the counter's cassette, and in the footer (a shorter one on a phone). */
const REELS = {
  cassette: { left: 13, right: 41, y: 8, least: 4, most: 17 },
  footer: { left: 11, right: 69, y: 11, least: 4, most: 9 },
  phone: { left: 11, right: 52, y: 11, least: 4, most: 9 },
}
/** Room for the whole cassette beside the sheet (the style sheet's `1080px` asks the same). */
const LARGE = '(min-width: 1080px) and (min-height: 560px)'
/** What a screen reader is told of the way out to the article on the site. */
const WEB_NAME = 'Web edition, opens in the browser'
/** A paragraph shorter than this has no three lines for a cap to stand in. */
const CAP_CHARS = 170
/** Articles on their way, by piece: the front page and the reader wait for the same one. */
const coming = new Map<string, Promise<NewsArticle | null>>()
</script>

<script setup lang="ts">
/**
 * The newsstand's panel on the coast road: Sleeper's feed (the pieces the AI
 * agents on Petter's server write, sleeper.phareim.md) read inside the game.
 * The rack is the front page of today's paper, the newest piece as its lead;
 * a piece is an inside page.
 *
 * It is a broadsheet, printed badly and proudly overnight by machines, lying
 * on the stand's counter on top of the other papers. The sheet itself
 * scrolls, out from under the stand's awning; the counter, the light and the
 * cassette beside it stay where they are. How far down a piece one is shows
 * on that cassette: the piece winds from one reel to the other. Side A is
 * newsprint with one spot colour, the awning's pink, a pixel out of
 * register. Side B (`px16` on the root, from the shell) is its carbon copy:
 * violet wax on the same cream stock, light type, the other lamp's cyan for
 * the pink, the light of the picture rubbed out of the coating, and the page
 * the other way round.
 *
 * Readability against style: masthead, headlines, datelines, buttons and
 * hints are pixel letters on the 2 px grid; the text itself is Space Grotesk,
 * mixed case, 16 px and up, sixty characters to the line. The pixel fonts have
 * no lower case and no «», and several thousand words in capitals is not
 * reading. What the paper is made of (stock, cuts, tape, the counter, the
 * light, the halftone) is drawn in `newsPress.ts`.
 *
 * Keys, while it is open, are its own (caught on `window` in the capture
 * phase, so the world and the shell never see them). On the rack: arrows /
 * WASD go to the nearest story that way, Enter / Space / J / Z open, Escape / Backspace / K / X close.
 * In a piece: up and down scroll three lines, Space / Enter / J / Z / Page
 * Down turn a page (Shift+Space and Page Up back), Home and End jump, left
 * and right change piece, Escape / Backspace / K / X go back to the rack. Tab
 * is the browser's, but goes round inside the box: it walks the buttons and
 * the links in the text, what it lands on is the choice, and Enter follows it. Touch scrolls the text itself; a tap beside the
 * box closes it. Links open in a new tab, so the hero stays at the stand.
 */
const props = defineProps<{
  /** The touch deck is showing: no key hints. */
  touch: boolean
  /** Fetch for the feed (tests and the lab pass a fake). */
  fetcher?: typeof fetch
}>()

const emit = defineEmits<{ close: [] }>()

type View = 'dialing' | 'list' | 'loading' | 'article' | 'offline' | 'failed'
type ActionId = 'site' | 'retry' | 'back' | 'browser' | 'close'
interface Action { id: ActionId; label: string; href?: string; name?: string; out?: boolean }

const HOST = new URL(NEWS_BASE).host.toUpperCase()
/** Presses this soon after opening are the ones that opened it (a held Enter, a tap lifting off): ignored. */
const GRACE_MS = 350
/** One line of the text, in CSS px (`.nw-prose`'s line height): the arrows scroll three. */
const LINE_PX = 28
/** How far the awning's hem hangs down over the paper, and a little air. */
const AWNING_PX = 22
const isPress = (code: string) => code === 'Enter' || code === 'NumpadEnter' || code === 'Space' || actionOf(code) === 'a'
/** Shift is a spare key of B in the world. Here it is half of Shift+Space, a page back, and must not put the paper away. */
const isClose = (code: string) => code === 'Escape' || code === 'Backspace' || (actionOf(code) === 'b' && !code.startsWith('Shift'))

const view = ref<View>('dialing')
const entries = ref<NewsEntry[]>([])
const article = ref<NewsArticle | null>(null)
/** The piece being fetched, or the one that could not be. */
const pending = ref<NewsEntry | null>(null)
const sel = ref(0)
const box = ref<HTMLElement | null>(null)
const scroller = ref<HTMLElement | null>(null)
/** The lead's picture: null while it is on its way, '' when there is none. */
const photo = ref<string | null>(null)
const desk = ref<HTMLElement[] | HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)
const well = ref<HTMLElement | null>(null)
const copy = ref<HTMLElement | null>(null)
/** Which side of the tape is up. */
const side = ref<Side>('a')
/** The paper's own pictures for that side, and the counter it lies on. */
const plates = ref<Record<string, string>>({})
const glow = ref('')
const large = ref(false)
/** A sheet too narrow for a whole dateline. */
const narrow = ref(false)
const reels = computed(() => (large.value ? REELS.cassette : narrow.value ? REELS.phone : REELS.footer))
const tape = ref({ packs: '', turns: '', hubs: '', spokes: '', count: '000' })
let openedAt = 0
let alive = true
/** Counts opens, so a slow answer for a piece the reader has left is dropped. */
let asked = 0

const f = (...a: Parameters<typeof fetch>) => (props.fetcher ?? fetch)(...a)

/** The rack and the screens are chosen from with the arrows; a piece is scrolled. */
const picking = computed(() => view.value !== 'article')
/** The footer's buttons come after the rack's pieces and the advertisement in the arrow order. */
const base = computed(() => (view.value === 'list' ? entries.value.length + 1 : 0))
/** Everything on the page is by the same hand: the lead says whose, and the others need not. */
const oneHand = computed(() => entries.value.every((e: NewsEntry) => e.byline === entries.value[0]?.byline))
/** The choice is shown where there is a keyboard, or as soon as one is used on a touch screen. */
const typed = ref(false)
const shown = computed(() => !props.touch || typed.value)
/** The front page is page 1. */
const pageNo = computed(() => entries.value.findIndex((e: NewsEntry) => e.slug === article.value?.slug) + 2)

const actions = computed<Action[]>(() => {
  const close: Action = { id: 'close', label: 'CLOSE' }
  const back: Action = { id: 'back', label: '◀ BACK' }
  const web = (href?: string): Action => ({ id: 'browser', label: narrow.value ? 'WEB ▶' : 'WEB EDITION ▶', name: WEB_NAME, href, out: true })
  switch (view.value) {
    // Petter's own site is the advertisement on the page. On a touch screen the × in the corner closes; a second CLOSE
    // would only take rows from the paper.
    case 'list': return props.touch ? [] : [close]
    case 'article': return [back, web(article.value?.url)]
    case 'failed': return [back, web(pending.value?.url)]
    case 'offline': {
      const some: Action[] = [{ id: 'retry', label: 'TRY AGAIN' }, { id: 'site', label: `${HOST} ▶`, href: `${NEWS_BASE}/`, name: `${HOST}, opens in the browser`, out: true }]
      return props.touch ? some : [...some, close]
    }
    case 'loading': return [back]
    default: return [close]
  }
})

const keys = computed(() => {
  switch (view.value) {
    case 'list': return '↑↓ CHOOSE · ENTER READS · ESC CLOSES'
    case 'article': return '↑↓ SCROLL · SPACE PAGE · ←→ NEXT · ESC BACK'
    case 'loading':
    case 'failed': return 'ESC BACK'
    default: return 'ENTER RUNS · ESC CLOSES'
  }
})

function choices(): HTMLElement[] {
  return box.value ? [...box.value.querySelectorAll<HTMLElement>('[data-choice]')] : []
}

/**
 * The chosen one has the keyboard focus too (screen readers), and the rack
 * scrolls to show it. Only the rack: `scrollIntoView` would move the locked
 * page behind the panel as well.
 */
function focusSel() {
  nextTick(() => {
    const el = choices()[sel.value]
    if (!el) return
    el.focus({ preventScroll: true })
    const s = scroller.value
    if (!s?.contains(el)) return
    // The lead: the page from its top, masthead and all.
    if (view.value === 'list' && sel.value === 0) { s.scrollTop = 0; return }
    const r = el.getBoundingClientRect()
    const v = s.getBoundingClientRect()
    // The awning hangs over the first few px.
    const top = v.top + AWNING_PX
    if (r.top < top || r.height > v.bottom - top) s.scrollTop += r.top - top
    else if (r.bottom > v.bottom - 8) s.scrollTop += r.bottom - v.bottom + 8
  })
}

function move(d: number) {
  const n = choices().length
  if (!n) return
  sel.value = Math.max(0, Math.min(n - 1, sel.value + d))
  focusSel()
}

/** The arrows on the front page go where they point: to the nearest story that way, whichever way round the columns run. */
function steer(dx: number, dy: number) {
  const all = choices()
  const on = base.value
  const here = all[sel.value]
  // In one column, and among the buttons under the page, there is only before and after.
  if (!here || sel.value >= on || !matchMedia('(min-width: 760px)').matches) { move(dx + dy < 0 ? -1 : 1); return }
  const c = here.getBoundingClientRect()
  let best = -1
  let near = Infinity
  for (let i = 0; i < on; i++) {
    const r = all[i]?.getBoundingClientRect()
    if (!r || i === sel.value) continue
    const ahead = dy ? (dy > 0 ? r.top - c.bottom : c.top - r.bottom) : dx > 0 ? r.left - c.right : c.left - r.right
    if (ahead < -20) continue
    const apart = dy ? Math.max(0, r.left - c.right, c.left - r.right) : Math.max(0, r.top - c.bottom, c.top - r.bottom)
    const off = dy ? Math.abs(r.left - c.left) : Math.abs(r.top - c.top)
    const far = Math.max(0, ahead) + apart * 4 + off * 0.2
    if (far < near) { near = far; best = i }
  }
  if (best < 0 && dy) best = dy < 0 ? 0 : Math.min(on, all.length - 1)
  if (best < 0) return
  sel.value = best
  focusSel()
}

/** One thing looks chosen at a time: what Tab lands on is the choice, and on the × nothing is. */
function onFocus(e: FocusEvent) {
  if (!picking.value) return
  const el = (e.target as HTMLElement).closest<HTMLElement>('button, a')
  if (el) sel.value = choices().indexOf(el)
}

function early() {
  return performance.now() - openedAt < GRACE_MS
}

function close() {
  if (early()) return
  keepPlace()
  emit('close')
}

function onBackdrop() {
  close()
}

/** A piece, fetched once however many ask for it. One that failed can be asked for again. */
function piece(slug: string): Promise<NewsArticle | null> {
  if (props.fetcher) return fetchArticle(slug, f)
  const kept = pieces.get(slug)
  if (kept) return Promise.resolve(kept)
  let job = coming.get(slug)
  if (!job) {
    job = fetchArticle(slug, f).then(a => { coming.delete(slug); if (a) pieces.set(slug, a); return a })
    coming.set(slug, job)
  }
  return job
}

function run(id: ActionId) {
  if (early()) return
  if (id === 'close') close()
  else if (id === 'back') toRack()
  else if (id === 'retry') void load()
}

/** Where the reader was in the open piece, for the next time it is opened. */
function keepPlace() {
  if (view.value === 'article' && article.value && scroller.value) places.set(article.value.slug, scroller.value.scrollTop)
}

function showRack() {
  view.value = 'list'
  const i = entries.value.findIndex((e: NewsEntry) => e.slug === lastRead)
  sel.value = i < 0 ? 0 : i
  focusSel()
  void printPhoto()
}

/** Back from a piece (or a piece that never came) to the rack, the piece just read chosen. */
function toRack() {
  keepPlace()
  asked++
  article.value = null
  if (entries.value.length) showRack()
  else void load()
}

async function load() {
  if (rack && Date.now() - rack.at < RACK_FRESH_MS && !props.fetcher) {
    entries.value = rack.entries
    showRack()
    return
  }
  view.value = 'dialing'
  sel.value = 0
  focusSel()
  const got = await fetchIndex(f)
  if (!alive) return
  if (!got) { view.value = 'offline'; sel.value = 0; focusSel(); return }
  if (!props.fetcher) rack = { at: Date.now(), entries: got }
  entries.value = got
  showRack()
}

async function open(slug: string) {
  if (early()) return
  const entry = entries.value.find((e: NewsEntry) => e.slug === slug)
  if (!entry) return
  keepPlace()
  const mine = ++asked
  lastRead = slug
  pending.value = entry
  let a = props.fetcher ? undefined : pieces.get(slug)
  if (!a) {
    view.value = 'loading'
    sel.value = 0
    focusSel()
    a = (await piece(slug)) ?? undefined
    if (!alive || mine !== asked) return
    if (!a) { view.value = 'failed'; sel.value = 0; focusSel(); return }
  }
  article.value = a
  view.value = 'article'
  await nextTick()
  makeUp()
  const el = scroller.value
  if (!el) return
  el.scrollTop = places.get(slug) ?? 0
  el.focus({ preventScroll: true })
  onScroll()
}

/**
 * The make-up of a piece, which the style sheet alone cannot do: a cap where
 * the story starts, if it starts with a letter and has the lines for it; the
 * lines of a listing one by one, so that one too long goes on under itself
 * with a mark; and the names of a table's columns on its cells, for a sheet
 * too narrow to stand them side by side. It only moves text and sets classes
 * on what `news.ts` cleaned.
 */
function makeUp() {
  const el = copy.value
  if (!el) return
  const first = el.querySelector(':scope > .n-byline-note + p, :scope > p:first-child:not(.n-byline-note)')
  const starts = first?.firstChild
  if (first && starts?.nodeType === Node.TEXT_NODE && /^\s*\p{L}[\p{L}\s,.'’-]/u.test(starts.textContent ?? '') && (first.textContent ?? '').length >= CAP_CHARS) first.classList.add('nw-cap')
  for (const pre of el.querySelectorAll('pre')) {
    const code = pre.querySelector(':scope > code') ?? pre
    if (code.querySelector('*')) continue
    const lines = (code.textContent ?? '').replace(/\n$/, '').split('\n')
    // A figure drawn in letters falls apart if its lines are broken: it is slid instead.
    if (lines.some(l => /\S {3,}\S/.test(l) || /[│┌└├┐┘─]/.test(l))) pre.classList.add('nw-drawn')
    code.replaceChildren(...lines.map(l => { const s = document.createElement('span'); s.className = 'nw-row'; s.textContent = l; return s }))
  }
  for (const t of el.querySelectorAll('table')) {
    const heads = [...(t.querySelector('thead tr') ?? t).querySelectorAll(':scope > th')].map(h => h.textContent ?? '')
    if (!heads.length) continue
    for (const row of t.querySelectorAll('tbody tr')) {
      let col = 0
      for (const cell of row.children) { cell.setAttribute('data-head', heads[col] ?? ''); col += (cell as HTMLTableCellElement).colSpan || 1 }
    }
  }
  fit()
}

/** A table wider than the sheet is set as a list instead, a row at a time; a drawing wider than it says that there is more. */
function fit() {
  for (const d of copy.value?.querySelectorAll('.nw-drawn > *') ?? []) d.parentElement?.classList.toggle('nw-more', d.scrollWidth > d.clientWidth + 1)
  for (const t of copy.value?.querySelectorAll('table') ?? []) {
    t.classList.remove('nw-stacked')
    const over = t.scrollWidth > (t.parentElement?.clientWidth ?? 0) + 2 * (parseFloat(getComputedStyle(t).getPropertyValue('--nw-bleed')) || 0) + 1
    t.classList.toggle('nw-stacked', over)
    // Laid out as blocks it is no table to a screen reader unless told so.
    for (const [q, role] of [['', 'table'], ['thead, tbody', 'rowgroup'], ['tr', 'row'], ['th', 'columnheader'], ['td', 'cell']] as const) {
      for (const e of q ? t.querySelectorAll(q) : [t]) { if (over) e.setAttribute('role', role); else e.removeAttribute('role') }
    }
  }
}

/** A tap on a printed picture shows it as it was taken, and another prints it again. */
function onPicture(e: MouseEvent) {
  const im = e.target as HTMLElement
  if (im.tagName === 'IMG' && !im.closest('a')) im.classList.toggle('nw-clean')
}

/** Left and right in a piece: the newer and the older one. */
function flip(d: number) {
  const i = entries.value.findIndex((e: NewsEntry) => e.slug === article.value?.slug)
  const next = entries.value[i + d]
  if (i >= 0 && next) void open(next.slug)
}

function scrollBy(px: number) {
  const el = scroller.value
  if (el) el.scrollTop += px
}

function page(d: number) {
  const el = scroller.value
  if (el) el.scrollTop += d * Math.max(LINE_PX * 3, el.clientHeight - AWNING_PX - LINE_PX * 2)
}

/** The tape: full on the left at the top of the piece, on the right at its end. */
function onScroll() {
  const el = scroller.value
  if (!el || view.value !== 'article') return
  const over = el.scrollHeight - el.clientHeight
  const k = over > 0 ? Math.min(1, Math.max(0, el.scrollTop / over)) : 1
  const count = String(Math.round(k * 100)).padStart(3, '0')
  const { left, right, y, least, most } = reels.value
  // The tape is as long as it was: what one reel loses in area the other wins.
  const pack = (f: number) => Math.round(Math.sqrt(least * least + f * (most * most - least * least)))
  const l = pack(1 - k), r = pack(k)
  const packs = disc(left, y, l) + disc(right, y, r)
  // Two spokes that turn a quarter at a time read as a hub; three would need a finer pixel.
  const flat = Math.floor(el.scrollTop / 48) % 2 === 0
  const spokes = [left, right].map(x => (flat ? `M${x - 1} ${y}h3v1h-3z` : `M${x} ${y - 1}h1v3h-1z`)).join('')
  if (count === tape.value.count && packs === tape.value.packs && spokes === tape.value.spokes) return
  let turns = ''
  for (const [x, most] of [[left, l], [right, r]] as const) for (let n = least + 2; n < most; n += 3) turns += ring(x, y, n)
  tape.value = { packs, turns, hubs: disc(left, y, 2) + disc(right, y, 2), spokes, count }
}

/** What is painted for the panel's size: the counter with the pile under this sheet, and the light on it all. */
async function lay() {
  const w = well.value
  if (!w || !box.value) return
  large.value = matchMedia(LARGE).matches
  narrow.value = box.value.clientWidth < 640
  await nextTick()
  if (!alive || !w.clientWidth || !w.clientHeight) return
  const r = w.getBoundingClientRect()
  const s = w.querySelector('.nw-pile')?.getBoundingClientRect()
  const open = s ? { x: Math.round(s.left - r.left), w: Math.round(s.width) } : null
  const slip = w.querySelector('.nw-slip')?.getBoundingClientRect()
  const key = `${Math.ceil(r.width)}x${Math.ceil(r.height)} ${side.value} ${open?.x} ${open?.w}`
  const url = counters.get(key) ?? counter(r.width, r.height, side.value, open, view.value === 'list' ? 5 : 11)
  // A window dragged to a new size paints many: only the last few are kept.
  if (counters.size > 7) counters.clear()
  counters.set(key, url)
  plates.value = { ...press(side.value), ...(url && { '--nw-counter': `url("${url}")`, '--nw-counter-size': `${Math.ceil(r.width / PRESS_PX) * PRESS_PX}px ${Math.ceil(r.height / PRESS_PX) * PRESS_PX}px` }) }
  glow.value = standLight(w.clientWidth, w.clientHeight, side.value, open ?? (slip ? { x: slip.left - r.left, w: slip.width } : null))
  fit()
  onScroll()
}

/** The halftone at two CSS px a dot, whatever the box's width comes to: any other size would smear the screen. */
function actualSize(e: Event) {
  const im = e.target as HTMLImageElement
  im.style.width = `${im.naturalWidth * PRESS_PX}px`
  im.style.height = `${im.naturalHeight * PRESS_PX}px`
}

let laying = 0
function onResize() {
  clearTimeout(laying)
  laying = window.setTimeout(() => { if (alive) { void lay(); void printPhoto() } }, 160)
}

/**
 * The front page's picture is the first one in the lead, so the lead is
 * fetched while the page is looked at (and opens at once). It is kept for the
 * visit as it was printed.
 */
async function printPhoto() {
  const lead = entries.value[0]
  if (!lead) return
  await nextTick()
  const el = Array.isArray(desk.value) ? desk.value[0] : desk.value
  if (!el) return
  const w = Math.ceil(el.clientWidth / PRESS_PX) * PRESS_PX
  const h = Math.ceil(el.clientHeight / PRESS_PX) * PRESS_PX
  const key = `${lead.slug} ${w}x${h} ${side.value}`
  let got = prints.get(key)
  if (got === undefined) {
    const a = await piece(lead.slug)
    const src = a && firstPicture(a.html)
    got = src ? await halftone(src, w, h, side.value) : ''
    if (got) prints.set(key, got)
  }
  if (alive) photo.value = got
}

/** The shell turned the tape while the paper was out: the other side of it. */
onUpdated(() => {
  const now: Side = root.value?.classList.contains('px16') ? 'b' : 'a'
  if (now === side.value) return
  side.value = now
  void lay()
  if (view.value === 'list') void printPhoto()
})
// Each screen has its own sheet, or none: the counter is painted round it.
watch(view, () => { void lay() }, { flush: 'post' })

/** A link or a button holds the focus (reached with Tab): Enter is its press, not a page turn. */
function onControl() {
  const el = document.activeElement
  return !!el && !!box.value?.contains(el) && (el.tagName === 'A' || el.tagName === 'BUTTON')
}

/** The box is modal: Tab goes round inside it, never out to the page's own links behind. */
function wrapTab(e: KeyboardEvent) {
  const all = [...(box.value?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])].filter(x => x.getClientRects().length)
  const now = document.activeElement
  const first = all[0], last = all[all.length - 1]
  const inside = !!now && !!box.value?.contains(now)
  if (!first || !last || (inside && now !== (e.shiftKey ? first : last))) return
  e.preventDefault()
  ;(e.shiftKey ? last : first).focus()
}

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  // The panel owns the keyboard: nothing behind it hears a key.
  e.stopPropagation()
  const c = e.code
  if (e.type === 'keyup') {
    // A Space let go on a focused button would click it.
    if (c === 'Space') e.preventDefault()
    return
  }
  typed.value = true
  if (c === 'Tab') { wrapTab(e); return }
  if (isClose(c)) {
    e.preventDefault()
    if (e.repeat) return
    if (view.value === 'list' || view.value === 'dialing' || view.value === 'offline') close()
    else toRack()
    return
  }
  const s = stepOf(c)
  if (view.value === 'article') {
    if (s && s[1] < 0) { e.preventDefault(); scrollBy(-LINE_PX * 3) }
    else if (s && s[1] > 0) { e.preventDefault(); scrollBy(LINE_PX * 3) }
    else if (c === 'PageUp' || (c === 'Space' && e.shiftKey)) { e.preventDefault(); page(-1) }
    else if (c === 'PageDown') { e.preventDefault(); page(1) }
    else if (c === 'Home') { e.preventDefault(); scrollBy(-1e7) }
    else if (c === 'End') { e.preventDefault(); scrollBy(1e7) }
    else if (s && s[0] < 0) { e.preventDefault(); if (!e.repeat) flip(-1) }
    else if (s && s[0] > 0) { e.preventDefault(); if (!e.repeat) flip(1) }
    else if (isPress(c)) {
      if ((c === 'Enter' || c === 'NumpadEnter') && onControl()) return
      e.preventDefault()
      if (!early()) page(1)
    }
    return
  }
  if (s && (s[0] || s[1])) {
    e.preventDefault()
    if (view.value === 'list') steer(s[0], s[1])
    else move(s[0] + s[1] < 0 ? -1 : 1)
  }
  else if (isPress(c)) {
    e.preventDefault()
    if (e.repeat || early()) return
    // The × is no choice: reached with Tab, it takes its own press.
    const el = choices()[sel.value] ?? (onControl() ? document.activeElement as HTMLElement : null)
    el?.click()
  }
}

onMounted(() => {
  openedAt = performance.now()
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('keyup', onKey, true)
  window.addEventListener('resize', onResize)
  side.value = root.value?.classList.contains('px16') ? 'b' : 'a'
  plates.value = press(side.value)
  void lay()
  void load()
})

onBeforeUnmount(() => {
  alive = false
  keepPlace()
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('keyup', onKey, true)
  window.removeEventListener('resize', onResize)
  clearTimeout(laying)
})
</script>

<style>
.nw {
  /* The two pixel faces by name: `--font-pixel` changes with the side of the tape, and a paper is set in one type. */
  --nw-small: "Neon Pixel", "Space Mono", ui-monospace, monospace;
  --nw-big: "Neon Pixel 16", "Neon Pixel", "Space Mono", ui-monospace, monospace;
  position: absolute;
  inset: 0;
  z-index: 8;
  display: grid;
  /* One row as tall as the screen allows, so the box's 100 % is the screen's and never more. */
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  box-sizing: border-box;
  /* The page's own insets where it has them (`app.vue`), else the screen's. */
  --nw-in-top: var(--app-safe-top, env(safe-area-inset-top, 0px));
  --nw-in-right: var(--app-safe-right, env(safe-area-inset-right, 0px));
  --nw-in-left: var(--app-safe-left, env(safe-area-inset-left, 0px));
  padding: max(12px, var(--nw-in-top)) calc(10px + var(--nw-in-right)) calc(14px + var(--app-safe-bottom, 0px)) calc(10px + var(--nw-in-left));
  /* The world goes dark in dithered pixels, so the stand and its light stay part of it. */
  background:
    url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4' shape-rendering='crispEdges'><path fill='%230b0616' fill-opacity='.5' d='M0 0h2v2H0zM2 2h2v2H2z'/></svg>"),
    rgba(11, 6, 22, 0.34);
  font-family: var(--nw-small);
  touch-action: manipulation;
}

.nw-box {
  /* Side A: newsprint, black, and the awning's pink as the one spot colour. */
  --nw-paper: #e3d7bc;
  --nw-paper-hi: #f1e8d1;
  --nw-paper-lo: #c9b996;
  --nw-paper-lower: #a8977c;
  --nw-ink: #1d1230;
  --nw-text: #251a35;
  --nw-soft: #3f3046;
  --nw-line: #1d1230;
  --nw-hair: rgba(29, 18, 48, 0.42);
  --nw-tint: rgba(29, 18, 48, 0.075);
  --nw-spot: #c4126f;
  --nw-spot-text: #6e0535;
  --nw-on-spot: #fbf2dd;
  --nw-lip: #fbf2dd;
  --nw-frame: #24152f;
  --nw-board: #241531;
  --nw-board-hi: #6d4560;
  --nw-outline: #0f0819;
  --nw-shade: rgba(15, 8, 25, 0.42);
  --nw-count: #e3d7bc;
  --nw-scrap: #e6b3b4;
  --nw-cast: rgba(70, 34, 44, 0.5);
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(1040px, 100%);
  height: 100%;
  max-height: 960px;
  color: var(--nw-ink);
  font-size: 16px;
  line-height: 24px;
  text-transform: uppercase;
  -webkit-font-smoothing: none;
  font-smooth: never;
  background: var(--nw-board);
  /* Listing paper: everything but the holes down both sides. */
  --nw-hole: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' shape-rendering='crispEdges'><path fill-rule='evenodd' d='M0 0h12v12H0zM5 3v1H4v1H3v3h1v1h1v1h3V9h1V8h1V5H9V4H8V3z'/></svg>");
  --nw-punched: var(--nw-hole) 0 0 / 24px 24px repeat-y, var(--nw-hole) 100% 0 / 24px 24px repeat-y, linear-gradient(#000, #000) 23px 0 / calc(100% - 46px) 100% no-repeat;
  /* Cut from card like everything else on the coast road: an ink line, the cut edge, an ink line, a hard shadow. */
  box-shadow: 0 0 0 2px var(--nw-outline), 0 0 0 4px var(--nw-lip), 0 0 0 6px var(--nw-outline), 10px 14px 0 4px var(--nw-shade);
}
/* ── The awning ───────────────────────────────────────────────────────── */
.nw-awning {
  position: relative;
  z-index: 3;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  padding: 0 8px 0 14px;
}
.nw-awning::before {
  content: '';
  position: absolute;
  inset: 0 -6px -8px;
  z-index: -1;
  background: var(--nw-awning) 50% 0 / 40px 56px repeat-x;
  image-rendering: pixelated;
  filter: drop-shadow(0 6px 0 var(--nw-shade));
  pointer-events: none;
}

/* The board on the stand's front: NEWS in its cyan, a tube that is not quite well. */
.nw-sign {
  margin: 0;
  padding: 5px 16px 3px;
  font: 400 32px/32px var(--nw-big);
  letter-spacing: -1px;
  white-space: nowrap;
  color: #3df0ff;
  background: #12081e;
  text-shadow: 0 0 10px rgba(47, 243, 255, 0.7), 0 0 2px rgba(47, 243, 255, 0.7);
  box-shadow: 0 0 0 2px var(--nw-outline), 0 0 0 4px var(--nw-lip), 0 0 0 6px var(--nw-outline), 0 10px 0 2px var(--nw-shade);
}
.nw-tube { animation: nw-tube 9s steps(1) infinite; }

.nw-x,
.nw-btn {
  border: 0;
  border-radius: 0;
  color: var(--nw-ink);
  background: var(--nw-grain, none) 0 0 / 256px 256px, var(--nw-paper);
  image-rendering: pixelated;
  font: 400 16px/16px var(--nw-small);
  text-transform: uppercase;
  text-decoration: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  box-shadow: inset 0 0 0 2px var(--nw-lip), inset 0 0 0 4px var(--nw-frame), 0 0 0 2px var(--nw-outline), 0 4px 0 0 var(--nw-paper-lower), 0 6px 0 0 var(--nw-outline);
}
.nw-x {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-top: -4px;
  padding: 0;
}
/* A thumb has the whole corner. */
.nw-x::after { content: ''; position: absolute; top: 0; right: 0; width: 60px; height: 54px; }

/* ── The counter, and what lies on it ─────────────────────────────────── */
.nw-counter {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
  background: var(--nw-counter, none) 0 0 / var(--nw-counter-size, auto) no-repeat, var(--nw-board);
  image-rendering: pixelated;
}
.nw-light {
  position: absolute;
  inset: 0;
  z-index: 2;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
  pointer-events: none;
}

/* The sheet scrolls inside the stand, out from under the awning: the page itself never does. */
.nw-scroll {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  scrollbar-width: none;
  outline: none;
}
.nw-scroll::-webkit-scrollbar { display: none; }

/* The open sheet. Its hard shadow and what lies under it are painted on the counter. */
.nw-pile {
  position: relative;
  isolation: isolate;
  margin: 24px 40px 30px;
}
.nw-scroll--read .nw-pile { max-width: 656px; margin-inline: auto; }

/* Cut from the web: the pale cut edge, and the ink line inside it that runs round every page. */
.nw-sheet {
  position: relative;
  box-sizing: border-box;
  padding: 10px 30px 12px;
  border: 8px solid transparent;
  border-image: var(--nw-cut) 4 / 8px repeat;
  background: var(--nw-rubbed, none) 100% 0 / 144px 120px no-repeat, var(--nw-sheen, none) 0 0 / 320px 640px, var(--nw-grain, none) 0 0 / 256px 256px, var(--nw-paper);
  image-rendering: pixelated;
}
/* A press cuts the web with a saw: the teeth along the top and the foot of every paper. */
.nw-saw {
  position: relative;
  z-index: 1;
  display: block;
  height: 6px;
  margin-bottom: -2px;
  background: var(--nw-lip);
  -webkit-mask: var(--nw-teeth) 0 0 / 12px 6px repeat-x;
  mask: var(--nw-teeth) 0 0 / 12px 6px repeat-x;
  --nw-teeth: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 6 3' shape-rendering='crispEdges'><path d='M2 0h2v1h1v1h1v1H0V2h1V1h1z'/></svg>");
}
.nw-saw--foot { margin: -2px 0 0; transform: scaleY(-1); }

/* ── The front page ───────────────────────────────────────────────────── */
.nw-mast {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 24px;
}
.nw-logo {
  display: block;
  width: 100%;
  max-width: 354px;
  height: auto;
  fill: var(--nw-ink);
}
.nw-spot { fill: var(--nw-spot); }
.nw-ear {
  display: none;
  flex: none;
  box-sizing: border-box;
  width: 132px;
  margin: 0;
  padding: 9px 4px 7px;
  font-size: 16px;
  line-height: 20px;
  text-align: center;
  box-shadow: inset 0 0 0 2px var(--nw-line), inset 0 0 0 4px var(--nw-paper), inset 0 0 0 5px var(--nw-hair);
}
.nw-ear b { font-weight: 400; color: var(--nw-spot-text); }

.nw-intro {
  margin: 6px 0 8px;
  text-align: center;
  line-height: 20px;
  color: var(--nw-soft);
  text-wrap: balance;
}
.nw-folio {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0 0 24px;
  padding: 5px 0 3px;
  line-height: 20px;
  white-space: nowrap;
  border-top: 2px solid var(--nw-line);
  border-bottom: 2px solid var(--nw-line);
  box-shadow: 0 -4px 0 -2px var(--nw-paper), 0 -6px 0 -2px var(--nw-line), 0 4px 0 0 var(--nw-paper), 0 6px 0 0 var(--nw-line);
}
.nw-wide,
.nw-b { display: none; }
.px16 .nw-a { display: none; }
.px16 .nw-b { display: inline; }

.nw-rack {
  margin: 0;
  padding: 0;
  list-style: none;
}
.nw-story + .nw-story,
.nw-ad { border-top: 2px solid var(--nw-hair); }

.nw-item {
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 14px 10px 12px;
  border: 0;
  border-radius: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-transform: uppercase;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.nw-item:focus,
.nw-ad-box:focus { outline: none; }
.nw-story .nw-item { margin: 0 -10px; width: calc(100% + 20px); }
/* The lead has a box of its own, ruled on the page. */
.nw-lead .nw-item { padding: 16px 12px 14px; box-shadow: inset 0 0 0 2px var(--nw-ink); }

/* The chosen one is a clipping: cut out along its own ink line, lifted off the page so that it throws a long shadow, a clip on it. */
.nw-item.is-sel,
.nw-ad-box.is-sel,
.nw-item:active,
.nw-ad-box:active {
  z-index: 1;
  transform: translate(-2px, -4px);
  background: var(--nw-paper-hi);
  box-shadow: inset 0 0 0 2px var(--nw-ink), 0 0 0 2px var(--nw-lip), 0 0 0 4px var(--nw-ink), 10px 12px 0 2px var(--nw-cast);
}
.nw-item.is-sel::after,
.nw-ad-box.is-sel::after {
  content: '';
  position: absolute;
  top: -12px;
  right: 22px;
  width: 18px;
  height: 34px;
  background: var(--nw-clip, none) 0 0 / 18px 34px no-repeat;
  image-rendering: pixelated;
}

.nw-item-date {
  margin-bottom: 4px;
  line-height: 20px;
  color: var(--nw-spot-text);
}
.nw-item-title {
  font: 400 32px/34px var(--nw-big);
  letter-spacing: -2px;
  text-wrap: balance;
  hyphens: auto;
  hyphenate-limit-chars: 16 6 6;
  overflow-wrap: anywhere;
}
.nw-lead .nw-item-title {
  letter-spacing: 0;
  text-align: center;
  text-shadow: 2px 2px 0 var(--nw-spot);
  -webkit-mask: var(--nw-worn, none) 0 0 / 192px 192px;
  mask: var(--nw-worn, none) 0 0 / 192px 192px;
}
.nw-item-sum {
  margin-top: 8px;
  font: 400 15px/22px var(--font-person);
  -webkit-font-smoothing: antialiased;
  text-transform: none;
  hyphens: manual;
  overflow-wrap: anywhere;
  color: var(--nw-text);
}
.nw-item-by {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 12px;
  margin-top: 14px;
  line-height: 20px;
  color: var(--nw-soft);
}
.nw-item-by > span { min-width: 0; overflow-wrap: anywhere; }
/* The one line to act on: always in the same corner. */
.nw-turn { margin-left: auto; color: var(--nw-spot-text); }

.nw-photo {
  position: relative;
  display: block;
  height: 180px;
  margin: 12px 0 2px;
  overflow: hidden;
  box-shadow: 0 0 0 2px var(--nw-ink);
}
.nw-photo img {
  position: absolute;
  top: 0;
  left: 0;
  image-rendering: pixelated;
}
/* The paste-up's empty picture box, crossed out. */
.nw-photo-none {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 0 20%;
  line-height: 20px;
  text-align: center;
  color: var(--nw-soft);
  background: repeating-linear-gradient(45deg, var(--nw-tint) 0 4px, transparent 4px 12px);
}

/* The fold: one soft crease right across the sheet, light above it and shade below. */
.nw-fold {
  height: 14px;
  margin: 24px -30px 10px;
  background:
    linear-gradient(var(--nw-paper-hi), var(--nw-paper-hi)) 0 0 / 100% 2px no-repeat,
    url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4' shape-rendering='crispEdges'><path fill='%231d1230' fill-opacity='.26' d='M0 0h2v2H0zM2 2h2v2H2z'/></svg>") 0 2px / 4px 4px repeat-x,
    url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='8' height='4' shape-rendering='crispEdges'><path fill='%231d1230' fill-opacity='.2' d='M0 0h2v2H0zM4 2h2v2H4z'/></svg>") 0 6px / 8px 4px repeat-x;
}
.nw-fold--wide { display: none; }

/* An advertisement, set by the advertiser: a scrap of another paper, glued on. */
.nw-ad { margin: 0; padding: 18px 2px 8px; }
.nw-ad-box {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 132px;
  padding: 18px 12px 16px;
  color: var(--nw-ink);
  text-align: center;
  text-decoration: none;
  background: var(--nw-grain, none) 30px 50px / 256px 256px, var(--nw-scrap);
  image-rendering: pixelated;
  box-shadow: inset 0 0 0 2px var(--nw-ink), 0 0 0 2px var(--nw-lip), 6px 6px 0 2px var(--nw-hair);
  -webkit-tap-highlight-color: transparent;
}
.nw-ad-box.is-sel,
.nw-ad-box:active { background: var(--nw-grain, none) 30px 50px / 256px 256px, var(--nw-scrap); }
.nw-ad-tag { line-height: 20px; }
.nw-ad-line { line-height: 20px; text-wrap: balance; }
.nw-ad-name { font: 400 32px/34px var(--nw-big); letter-spacing: -2px; }
.nw-ad-to { display: flex; align-items: center; gap: 10px; margin-top: 4px; padding: 7px 12px 6px 8px; line-height: 20px; color: var(--nw-paper-hi); background: var(--nw-ink); }
.nw-ad-to .nw-hand { filter: drop-shadow(0 0 0 var(--nw-lip)); }
.nw-hand { flex: none; width: 50px; height: 24px; background: var(--nw-hand, none) 0 0 / auto 24px no-repeat; image-rendering: pixelated; }

.nw-empty {
  margin: 48px 0 8px;
  font: 400 32px/36px var(--nw-big);
  text-align: center;
  text-shadow: 2px 2px 0 var(--nw-spot);
}
.nw-empty-sub { margin: 0 0 48px; text-align: center; color: var(--nw-soft); text-wrap: balance; }

/* The foot of every sheet: the printer's ink patches, and a word from the house. */
.nw-imprint {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0 0;
  padding-top: 10px;
  border-top: 2px solid var(--nw-line);
  line-height: 20px;
  color: var(--nw-soft);
}
.nw-imprint > span { white-space: nowrap; }
.nw-imprint-side { margin-left: auto; }
.nw-inks {
  flex: none;
  width: 46px;
  height: 10px;
  background: linear-gradient(90deg, var(--nw-ink) 10px, transparent 10px 12px, var(--nw-spot) 12px 22px, transparent 22px 24px, var(--nw-soft) 24px 34px, transparent 34px 36px, var(--nw-paper-lower) 36px);
}

/* ── The wire: fetching, printing, no carrier ─────────────────────────── */
.nw-screen {
  flex: 1;
  min-height: 0;
  overflow: hidden auto;
  padding: 0 34px 34px;
}
/*
 * Paper off the machine's own roll: listing paper, punched down both sides
 * so the counter shows through the holes, fed out from under the awning. A
 * band is two lines of the small type or one of the big.
 */
.nw-slip {
  box-sizing: border-box;
  position: relative;
  isolation: isolate;
  max-width: 456px;
  min-height: 240px;
  margin: 0 auto;
  padding: 48px 46px 24px;
  line-height: 24px;
  filter: drop-shadow(12px 10px 0 var(--nw-shade));
  animation: nw-feed 0.5s steps(8) both;
}
.nw-slip::before,
.nw-body pre::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  image-rendering: pixelated;
  background:
    linear-gradient(var(--nw-ink), var(--nw-ink)) 0 0 / 2px 100% no-repeat,
    linear-gradient(var(--nw-ink), var(--nw-ink)) 100% 0 / 2px 100% no-repeat,
    linear-gradient(var(--nw-lip), var(--nw-lip)) 2px 0 / 2px 100% no-repeat,
    linear-gradient(var(--nw-lip), var(--nw-lip)) calc(100% - 2px) 0 / 2px 100% no-repeat,
    repeating-linear-gradient(transparent 0 48px, var(--nw-tint) 48px 96px) 28px 0 / calc(100% - 56px) 100% no-repeat,
    var(--nw-grain, none) 0 0 / 256px 256px,
    var(--nw-paper-hi);
  -webkit-mask: var(--nw-punched);
  mask: var(--nw-punched);
}
/* Not cut yet: it hangs from the machine by its perforation, and the foot is torn. */
.nw-slip::after {
  content: '';
  position: absolute;
  top: calc(100% - 1px);
  left: 0;
  right: 0;
  height: 18px;
  transform: scaleY(-1);
  background: var(--nw-torn, none) 0 0 / 336px 18px repeat-x;
  image-rendering: pixelated;
}
.nw-slip p { margin: 0; overflow-wrap: anywhere; }
.nw-slip p + .nw-ink,
.nw-slip p:first-child:not(.nw-warn) { padding-bottom: 24px; }
.nw-slip .nw-ink { padding-bottom: 0; font: 400 32px/48px var(--nw-big); text-shadow: 2px 2px 0 var(--nw-spot); }
.nw-slip .nw-dim { padding-top: 24px; color: var(--nw-soft); }
.nw-warn { font: 400 48px/48px var(--nw-big); text-shadow: 3px 3px 0 var(--nw-spot); }
/* The text coming, a line at a time. */
.nw-proof {
  display: block;
  height: 72px;
  margin-bottom: 24px;
  background: linear-gradient(var(--nw-hair) 2px, transparent 2px) 0 10px / 100% 12px;
  animation: nw-lines 1.4s steps(6) infinite;
}
@keyframes nw-tube { 0%, 61%, 63%, 65%, 94%, 96% { opacity: 1; } 62%, 64%, 95% { opacity: 0.45; } }
@keyframes nw-feed { from { transform: translateY(-100%); } }
@keyframes nw-lines { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }

/* ── A piece: the inside page ─────────────────────────────────────────── */
.nw-prose {
  --nw-bleed: 0px;
  font: 400 16px/26px var(--font-person);
  -webkit-font-smoothing: antialiased;
  text-transform: none;
  color: var(--nw-text);
  overflow-wrap: break-word;
  hyphens: auto;
}

.nw-running,
.nw-kicker,
.nw-headline,
.nw-body h2,
.nw-body h3,
.nw-body h4,
.nw-notes h4,
.nw-end,
.nw-prose .nw-imprint {
  font-family: var(--nw-small);
  font-weight: 400;
  font-size: 16px;
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  hyphens: manual;
}

.nw-running {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 18px;
  padding-bottom: 6px;
  line-height: 20px;
  border-bottom: 2px solid var(--nw-line);
  box-shadow: 0 2px 0 var(--nw-paper), 0 4px 0 var(--nw-line);
}
.nw-running span { flex: 1; white-space: nowrap; color: var(--nw-soft); }
.nw-running span:last-child { text-align: right; }
.nw-logo--small { flex: 0 1 auto; min-width: 0; width: 118px; }

.nw-kicker {
  display: flex;
  flex-wrap: wrap;
  gap: 0 16px;
  margin: 0 0 8px;
  line-height: 20px;
}
.nw-date { color: var(--nw-spot-text); }
.nw-by { min-width: 0; max-width: 100%; overflow-wrap: anywhere; color: var(--nw-soft); }

.nw-headline {
  margin: 0 0 14px;
  font-family: var(--nw-big);
  font-size: 32px;
  line-height: 36px;
  hyphens: auto;
  hyphenate-limit-chars: 16 6 6;
  color: var(--nw-ink);
  text-shadow: 2px 2px 0 var(--nw-spot);
  text-wrap: balance;
  -webkit-mask: var(--nw-worn, none) 0 0 / 192px 192px;
  mask: var(--nw-worn, none) 0 0 / 192px 192px;
}

.nw-dek {
  margin: 0 0 20px;
  font-size: 18px;
  font-weight: 500;
  line-height: 26px;
  color: var(--nw-ink);
  text-wrap: pretty;
}

/* One left edge for all that is read; on a wide sheet pictures, tables and listings run out into both margins (`--nw-bleed`). */
.nw-running,
.nw-body > figure,
.nw-body > .n-figs,
.nw-body > table,
.nw-body > pre { margin-inline: calc(-1 * var(--nw-bleed)); }
.nw-body table { width: 100%; }
.nw-body > table { width: calc(100% + 2 * var(--nw-bleed)); }

.nw-body p { margin-top: 0; margin-bottom: 18px; }
/* A cap over three lines where the story starts, if it starts with a letter and goes on for long enough (`makeUp`). */
.nw-cap + * { clear: left; }
.nw-cap::first-letter {
  float: left;
  margin: 3px 2px 0 0;
  padding: 0;
  font: 400 96px/72px var(--nw-big);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  color: var(--nw-spot);
}
.nw-prose strong,
.nw-prose b { font-weight: 500; color: var(--nw-ink); -webkit-text-stroke: 0.4px currentColor; }
.nw-prose em,
.nw-prose i { color: var(--nw-ink); }

.nw-body h2,
.nw-body h3,
.nw-body h4,
.nw-notes h4 {
  margin-top: 38px;
  margin-bottom: 12px;
  line-height: 20px;
  color: var(--nw-ink);
}
.nw-body h2 {
  padding-top: 10px;
  font-family: var(--nw-big);
  font-size: 32px;
  line-height: 34px;
  letter-spacing: -2px;
  hyphens: auto;
  hyphenate-limit-chars: 16 6 6;
  border-top: 6px solid var(--nw-line);
  box-shadow: inset 0 2px 0 var(--nw-paper), inset 0 4px 0 var(--nw-hair);
  text-wrap: balance;
}
.nw-body h3,
.nw-body h4 { color: var(--nw-spot-text); }

.nw-prose a {
  color: var(--nw-spot-text);
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}
.nw-prose a:hover,
.nw-prose a:focus-visible {
  outline: none;
  color: var(--nw-paper-hi);
  background: var(--nw-spot-text);
  box-shadow: 0 0 0 2px var(--nw-spot-text);
  text-decoration: none;
}

/* A human in the text: the quotes are almost always Petter. A clipping, torn out and taped in. */
.nw-body blockquote {
  position: relative;
  box-sizing: border-box;
  margin: 40px 0 44px;
  padding: 22px 20px 8px;
  color: var(--nw-ink);
  background: var(--nw-grain, none) 40px 60px / 256px 256px, var(--nw-paper-hi);
  image-rendering: pixelated;
  box-shadow: 0 -2px 0 var(--nw-lip), -2px 0 0 var(--nw-lip), 2px 0 0 var(--nw-lip), 6px 6px 0 var(--nw-cast);
}
/* The tape that holds it, and the edge it was torn along. */
.nw-body blockquote::before {
  content: '';
  position: absolute;
  z-index: 1;
  top: -14px;
  left: calc(50% - 40px);
  width: 80px;
  height: 24px;
  background: var(--nw-tape, none) 0 0 / 80px 24px no-repeat;
}
.nw-body blockquote::after {
  content: '';
  position: absolute;
  top: calc(100% - 1px);
  left: -2px;
  right: -2px;
  height: 18px;
  transform: scaleY(-1);
  background: var(--nw-torn, none) 0 0 / 336px 18px repeat-x;
  filter: drop-shadow(4px -4px 0 var(--nw-cast));
}
.nw-body blockquote p { margin-bottom: 10px; }
.nw-body blockquote > :last-child { margin-bottom: 0; }

.nw-prose code,
.nw-prose pre,
.nw-prose kbd { font-family: var(--font-machine); }
.nw-prose code,
.nw-prose kbd {
  font-size: 0.875em;
  hyphens: none;
  overflow-wrap: anywhere;
  color: var(--nw-ink);
}
.nw-prose kbd { padding: 1px 4px; box-shadow: 0 0 0 1px var(--nw-hair), 0 3px 0 var(--nw-hair); }
/* A listing, on the machine's own paper: a band to two lines. A line too long goes on under itself, with a mark where it does. */
.nw-body pre {
  position: relative;
  isolation: isolate;
  margin-top: 28px;
  margin-bottom: 34px;
  padding: 12px 34px;
  font-size: 13px;
  line-height: 24px;
  hyphens: none;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  filter: drop-shadow(6px 6px 0 var(--nw-cast));
}
.nw-body pre::before { background-position: 0 0, 100% 0, 2px 0, calc(100% - 2px) 0, 28px -36px, 0 0, 0 0; background-size: 2px 100%, 2px 100%, 2px 100%, 2px 100%, calc(100% - 56px) calc(100% + 36px), 256px 256px, auto; border-block: 2px dashed var(--nw-ink); }
.nw-body pre code { font-size: inherit; }
/* A drawing keeps its lines, and slides under the strip's edge when it is wider than the sheet. */
.nw-body .nw-drawn > * { display: block; overflow-x: auto; white-space: pre; overscroll-behavior-x: contain; touch-action: pan-x pan-y; scrollbar-width: none; }
.nw-body .nw-drawn > *::-webkit-scrollbar { display: none; }
.nw-drawn .nw-row { width: max-content; padding: 0 8px 0 0; text-indent: 0; }
.nw-drawn .nw-row::before { display: none; }
.nw-body .nw-more { padding-bottom: 36px; }
.nw-body .nw-more::after {
  content: '◀ SLIDE ▶';
  position: absolute;
  right: 34px;
  bottom: 9px;
  font: 400 16px/20px var(--nw-small);
  -webkit-font-smoothing: none;
  color: var(--nw-spot-text);
}
.nw-row { position: relative; display: block; min-height: 24px; padding-left: 16px; text-indent: -16px; }
.nw-row::before {
  content: '';
  position: absolute;
  top: 24px;
  bottom: 0;
  left: 0;
  width: 12px;
  background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 6 12' shape-rendering='crispEdges'><path fill='%23b0457f' d='M0 2h1v4h2V4h1v1h1v1h1v1H5v1H4v1H3V7H0z'/></svg>") 0 0 / 12px 24px repeat-y;
}

.nw-body ul,
.nw-body ol {
  box-sizing: border-box;
  margin-top: 0;
  margin-bottom: 20px;
  padding-left: 26px;
}
.nw-body ul { list-style: square; }
.nw-body li { margin-bottom: 8px; }
.nw-body li::marker { color: var(--nw-spot-text); font-weight: 500; }

.nw-prose sup,
.nw-prose sub {
  margin-left: 1px;
  font-size: 11px;
  font-weight: 500;
  line-height: 0;
}
.nw-prose sup { color: var(--nw-spot-text); }

.nw-body hr {
  height: 8px;
  margin-top: 30px;
  margin-bottom: 30px;
  border: 0;
  background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 4' shape-rendering='crispEdges'><path fill='%231d1230' d='M0 2h15v1H0zM25 2h15v1H25zM19 0h2v1h1v1h1v1h-1v1h-4v-1h-1v-1h1v-1h1z'/></svg>") 50% 0 / 80px 8px no-repeat;
}

/*
 * The picture pages go through the press in colour: laid on the paper as ink,
 * never lighter than the stock, in a screen of dots that lets the paper
 * through. What a picture shows can still be read; a pointer on it, or a tap,
 * gives it clean (`onPicture`).
 */
.nw-body figure { margin-top: 28px; margin-bottom: 28px; }
.nw-body img {
  box-sizing: border-box;
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
  border: 2px solid var(--nw-ink);
  background: var(--nw-paper-lo);
  /* The caption under a picture that did not come. */
  font-size: 14px;
  line-height: 20px;
  image-rendering: auto;
  /* Ink on this paper: white is the stock. */
  mix-blend-mode: multiply;
  filter: brightness(1.12) saturate(0.88) contrast(1.06);
  --nw-screen: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 4' shape-rendering='crispEdges'><path fill-opacity='.8' d='M0 0h4v4H0z'/><path d='M0 0h1v1H0zM2 2h1v1H2zM1 0h1v1H1zM3 2h1v1H3zM0 1h1v1H0zM2 3h1v1H2z'/></svg>");
  -webkit-mask: var(--nw-screen) 0 0 / 8px 8px;
  mask: var(--nw-screen) 0 0 / 8px 8px;
}
.nw-body img.nw-clean { -webkit-mask: none; mask: none; mix-blend-mode: normal; filter: none; }
@media (hover: hover) {
  .nw-body img:hover { -webkit-mask: none; mask: none; mix-blend-mode: normal; filter: none; }
}
.nw-body .n-pixel img { image-rendering: pixelated; }
.nw-body figcaption {
  margin-top: 8px;
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
  hyphens: manual;
  color: var(--nw-soft);
}
.nw-body .n-figs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 14px;
  margin-top: 26px;
  margin-bottom: 26px;
  padding: 14px 0;
  border-top: 2px solid var(--nw-line);
  border-bottom: 2px solid var(--nw-line);
}
/* Pictures of different heights stand on one line, so their captions start on one. */
.nw-body .n-figs figure { display: grid; grid-row: span 2; grid-template-rows: subgrid; row-gap: 0; align-items: start; margin: 0; }
.nw-body .n-figs figure > :not(figcaption) { align-self: end; }
.nw-body .n-figs .n-wide { grid-column: 1 / -1; }
.nw-body .n-figs figcaption { font-size: 13px; line-height: 18px; }

/* Set like a table of tides: a heavy rule on top, dots from row to row, no boxes. */
.nw-body table {
  margin-top: 0;
  margin-bottom: 28px;
  border-spacing: 0;
  font-size: 15px;
  line-height: 22px;
  hyphens: manual;
  border-top: 6px solid var(--nw-line);
  border-bottom: 2px solid var(--nw-line);
}
.nw-body th,
.nw-body td {
  padding: 8px 18px 7px 0;
  text-align: left;
  vertical-align: top;
}
.nw-body tr > :last-child { padding-right: 0; }
.nw-body tr + tr > * { border-top: 2px dotted var(--nw-hair); }
.nw-body th {
  font: 400 16px/20px var(--nw-small);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  color: var(--nw-ink);
}
.nw-body thead th { border-bottom: 2px solid var(--nw-line); }
.nw-body td:first-child { font-weight: 500; color: var(--nw-ink); }
/* Too wide for the sheet (`fit`): a listing instead, the column's name before each cell. */
.nw-stacked,
.nw-stacked tbody,
.nw-stacked tr { display: block; }
.nw-stacked thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.nw-body .nw-stacked tr { padding: 10px 0 9px; }
.nw-body .nw-stacked tr + tr { border-top: 2px dotted var(--nw-hair); }
.nw-body .nw-stacked tr > * { border: 0; }
.nw-body .nw-stacked td { display: block; padding: 0 0 2px; overflow-wrap: anywhere; }
.nw-body .nw-stacked td:first-child { font-size: 17px; line-height: 26px; }
.nw-body .nw-stacked td:not(:first-child) { display: grid; grid-template-columns: minmax(0, 6.6em) minmax(0, 1fr); column-gap: 12px; }
.nw-body .nw-stacked td:not(:first-child)::before {
  content: attr(data-head);
  font: 400 16px/22px var(--nw-small);
  -webkit-font-smoothing: none;
  text-transform: uppercase;
  color: var(--nw-spot-text);
}

/* Who wrote it and from what: the declaration under the headline, between two rules, set to be read like the rest. */
.nw-body .n-byline-note {
  margin-top: 0;
  margin-bottom: 26px;
  padding: 12px 0;
  font-size: 16px;
  line-height: 25px;
  border-top: 2px solid var(--nw-line);
  border-bottom: 2px solid var(--nw-line);
}
.nw-body .n-byline-note p { margin: 0 0 10px; }
.nw-body .n-byline-note p:last-child { margin-bottom: 0; }

/* Where the article runs a live cell, the paper has a coupon that leads there. */
.nw-body .n-live {
  box-sizing: border-box;
  display: block;
  margin-top: 26px;
  margin-bottom: 26px;
  padding: 14px 16px;
  font-size: 15px;
  line-height: 24px;
  color: var(--nw-ink);
  border: 2px dashed var(--nw-ink);
}
.nw-body .n-live::before {
  content: 'RUNS IN THE WEB EDITION';
  display: block;
  margin-bottom: 4px;
  font: 400 16px/20px var(--nw-small);
  -webkit-font-smoothing: none;
  color: var(--nw-spot-text);
}

.nw-notes {
  margin-top: 44px;
  border-top: 6px solid var(--nw-line);
  font-size: 14px;
  line-height: 21px;
  color: var(--nw-soft);
}
.nw-notes h4 { margin: 12px 0; color: var(--nw-ink); }
.nw-notes ol { margin: 0; padding-left: 26px; }
.nw-notes li { margin-bottom: 10px; break-inside: avoid; overflow-wrap: anywhere; }
.nw-notes li::marker { color: var(--nw-spot-text); font-weight: 500; }

/* What a reporter puts where the copy ends. */
.nw-end {
  margin: 40px 0 0;
  line-height: 20px;
  text-align: center;
  color: var(--nw-ink);
}

.nw-prose .nw-out { display: none; }

.nw-prose ::selection { background: var(--nw-spot); color: var(--nw-paper-hi); }

/* ── The footer: the counter's front ──────────────────────────────────── */
.nw-foot {
  position: relative;
  z-index: 3;
  flex: none;
  padding: 18px 14px 14px;
  background:
    var(--nw-spill, none) 0 14px / 220px 60px no-repeat,
    var(--nw-ledge, none) 0 0 / 256px 128px repeat-x,
    var(--nw-board);
  image-rendering: pixelated;
  box-shadow: 0 -6px 0 var(--nw-shade);
}
/* The other lamp's light, from the right. */
.nw-foot::before {
  content: '';
  position: absolute;
  top: 14px;
  right: 0;
  width: 220px;
  height: 60px;
  max-height: calc(100% - 14px);
  transform: scaleX(-1);
  background: var(--nw-spill-far, none) 0 0 / 220px 60px no-repeat;
  pointer-events: none;
}
.nw-foot--bare { height: 18px; padding: 0; }
.nw-foot--bare::before { display: none; }
.nw-actions {
  display: flex;
  position: relative;
  align-items: stretch;
  gap: 12px;
}
.nw-btn {
  box-sizing: border-box;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 2px 12px 4px;
  text-align: center;
}
.nw-btn.is-sel,
.nw--keys .nw-btn:focus-visible,
.nw--keys .nw-x:focus-visible {
  outline: none;
  color: var(--nw-on-spot);
  background: var(--nw-spot-text);
}
/* The first button has the focus from the start; a finger is not shown that. */
.nw:not(.nw--keys) .nw-btn:focus,
.nw:not(.nw--keys) .nw-x:focus { outline: none; }
@media (hover: hover) {
  .nw-btn:hover,
  .nw-x:hover { color: var(--nw-on-spot); background: var(--nw-spot-text); }
}
.nw-btn:active,
.nw-x:active { transform: translateY(2px); }

/* The reading's tape: two reels and a counter, between the two buttons. */
.nw-deck {
  position: relative;
  order: 1;
  flex: none;
  height: 44px;
  background: #12081e;
  box-shadow: 0 0 0 2px var(--nw-lip), 0 0 0 4px var(--nw-outline);
}
.nw-box--article .nw-btn--out { order: 2; }
.nw-deck svg { display: block; }
.nw-deck-pack { fill: #6b3f2f; }
.nw-deck-turn { fill: #96614a; }
.nw-deck-run { fill: #96614a; }
.nw-deck-hub { fill: #fbf2dd; }
.nw-deck-hole { fill: #24152f; }
.nw-count {
  position: absolute;
  inset: 9px 0 auto;
  margin: 0 auto;
  width: fit-content;
  min-width: 44px;
  height: 22px;
  padding: 0 2px 0 4px;
  box-sizing: border-box;
  font: 400 16px/25px var(--nw-small);
  text-align: center;
  color: #1d1230;
  background: var(--nw-count);
}

/* The cassette on the counter, at the sheet's elbow. */
.nw-cassette {
  position: absolute;
  z-index: 3;
  left: 10px;
  bottom: 24px;
  width: 188px;
  height: 124px;
  background: var(--nw-cassette, none) 0 0 / 188px 124px no-repeat;
  image-rendering: pixelated;
  color: #1d1230;
  pointer-events: none;
}
.nw-cassette svg { position: absolute; left: 34px; top: 42px; }
.nw-cassette-side,
.nw-cassette-count { position: absolute; top: 14px; line-height: 24px; }
.nw-cassette-side { left: 22px; }
.nw-cassette-count { right: 32px; }

/* What the keys do, on a slip like the ones out in the world. */
.nw-keys {
  position: relative;
  margin: 12px 0 0;
  padding: 7px 12px 5px;
  line-height: 16px;
  text-align: center;
  color: #1d1230;
  background: #efe3ca;
  box-shadow: inset 0 2px 0 var(--nw-spot), 0 0 0 2px var(--nw-outline), 4px 6px 0 var(--nw-shade);
}

/* ── A wide sheet: the full broadsheet, in three columns ──────────────── */
@media (min-width: 760px) {
  .nw-mast { padding: 0 2px; }
  .nw-ear { display: block; }
  .nw-wide { display: inline; }
  .nw-rack {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 40px;
  }
  .nw-lead { grid-column: span 2; grid-row: span 2; grid-template-columns: minmax(0, 1fr); }
  .nw-story,
  .nw-ad { position: relative; border-top: 0; }
  .nw-story + .nw-story { border-top: 0; }
  /* The rule between two columns; the lead has its own box. */
  .nw-fold--wide ~ .nw-story::before {
    content: '';
    position: absolute;
    top: 14px;
    bottom: 14px;
    left: -21px;
    width: 2px;
    background: var(--nw-hair);
  }
  .nw-story:nth-child(4) { margin-top: 8px; border-top: 2px solid var(--nw-hair); }
  .nw-fold--phone { display: none; }
  .nw-fold--wide { display: block; grid-column: 1 / -1; }
  .nw-fold--wide ~ :nth-child(3n + 6)::before { display: none; }
  .nw-rack--0 .nw-lead ~ .nw-ad { grid-column: span 2; }
  .nw-rack--0 .nw-lead + .nw-ad { grid-column: span 1; }
  .nw-rack--2 .nw-ad { grid-column: span 3; }
  .nw-ad { display: grid; padding: 14px 2px 12px; }
  .nw-lead { display: grid; }
  .nw-photo { flex: 1 1 236px; min-height: 236px; }
  .nw-lead .nw-item-sum { font-size: 16px; line-height: 24px; }

  /* 496 px between the margins: sixty characters of this face at 18 px, from the longest lines of the feed. */
  .nw-prose { --nw-bleed: 36px; padding-inline: 72px; font-size: 18px; line-height: 29px; }
  .nw-headline { margin-right: -36px; font-size: 48px; line-height: 50px; text-shadow: 3px 3px 0 var(--nw-spot); -webkit-mask-size: 288px; mask-size: 288px; }
  .nw-dek { font-size: 20px; line-height: 29px; }
  .nw-logo--small { width: 236px; margin-bottom: -4px; }
  .nw-body .n-figs.n-three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .nw-body .n-figs.n-four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .nw-body .nw-stacked td:not(:first-child) { grid-template-columns: minmax(0, 9em) minmax(0, 1fr); }
  .nw-notes ol { columns: 2; column-gap: 32px; column-rule: 1px solid var(--nw-hair); hyphens: manual; }
  .nw-notes ol { padding: 0; }
  .nw-notes li { margin-left: 26px; }
  .nw-btn { flex: 0 1 auto; min-width: 132px; }
  .nw-front { padding-inline: 34px; }
  .nw-fold { margin-inline: -34px; }
  .nw-foot { display: flex; align-items: center; justify-content: space-between; padding: 16px 18px 12px; }
  .nw-foot .nw-keys { margin: 0; }
}
@media (min-width: 900px) {
  .nw-logo { max-width: 590px; }
  .nw-lead .nw-item-title { font-size: 48px; line-height: 50px; text-shadow: 3px 3px 0 var(--nw-spot); -webkit-mask-size: 288px; mask-size: 288px; }
}
/* With the cassette's window in the footer there is no room for the hint beside the buttons. */
@media (max-width: 1079px) {
  .nw-box--article .nw-keys { display: none; }
}
@media (min-width: 1080px) {
  .nw-lead .nw-item-title { font-size: 64px; line-height: 64px; letter-spacing: -4px; text-shadow: 4px 4px 0 var(--nw-spot); -webkit-mask-size: 384px; mask-size: 384px; }
}
/* Room beside the stand: it has its posts, and the awning and the counter stick out past them. Its shadow falls on the town. */
@media (min-width: 1140px) {
  .nw-box { box-shadow: 0 0 0 2px var(--nw-outline), 34px 26px 0 0 var(--nw-shade); }
  .nw-box::before,
  .nw-box::after {
    content: '';
    position: absolute;
    z-index: 1;
    top: 40px;
    bottom: 0;
    left: -22px;
    width: 24px;
    background: var(--nw-post, none) 0 0 / 24px 520px repeat-y;
    image-rendering: pixelated;
  }
  .nw-box::after { left: auto; right: -22px; transform: scaleX(-1); }
  .nw-awning::before { inset-inline: -42px; }
  .nw-foot { margin-inline: -34px; padding-inline: 48px; border: 2px solid var(--nw-outline); border-top: 0; }
}

/* ── A phone upright ──────────────────────────────────────────────────── */
@media (max-width: 480px) {
  .nw { padding-inline: 6px; }
  .nw-sign { padding: 8px 10px 4px; font: 400 16px/20px var(--nw-small); letter-spacing: 0; word-spacing: -2px; }
  .nw-pile { margin: 22px 12px 26px 6px; }
  .nw-scroll--read .nw-pile { margin-inline: 6px 12px; }
  .nw-sheet { padding-inline: 14px; background-position: 100% 100%, 0 0, 0 0, 0 0; }
  .nw-fold { margin-inline: -14px; }
  .nw-foot { padding: 16px 10px 14px; }
  /* Large text, or a very small phone: the buttons take a second row before one of them leaves the box. */
  .nw-actions { flex-wrap: wrap; gap: 14px 10px; }
  .nw-box--offline .nw-btn { flex-basis: 100%; }
  .nw-btn { padding-inline: 10px; }
  .nw-screen { padding-inline: 26px; }
  .nw-slip { padding-inline: 38px 34px; }
  /* The front page: enough of the lead to know it, and the next story in sight. */
  .nw-intro { margin: 4px -10px; }
  .nw-lead .nw-item { margin: 0 -4px; width: calc(100% + 4px); padding: 14px 10px 12px; }
  .nw-photo { height: 150px; }
  .nw-lead .nw-item-sum { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; }
}

/* ── A phone on its side ──────────────────────────────────────────────── */
@media (max-height: 480px) {
  .nw { padding-top: max(8px, var(--nw-in-top)); padding-bottom: calc(10px + var(--app-safe-bottom, 0px)); }
  .nw-foot { padding-block: 10px 12px; }
  .nw-keys { display: none; }
  .nw-pile { margin-top: 20px; }
}
@media (max-width: 345px) {
  .nw-deck { display: none; }
}
/* There the paper needs every row: what one can press while reading hangs under the awning's sign. */
@media (max-height: 480px) and (min-width: 700px) {
  .nw-box--article .nw-foot { position: static; height: 0; padding: 0; margin: 0; border: 0; background: none; box-shadow: none; }
  .nw-box--article .nw-foot::before { display: none; }
  .nw-box--article .nw-actions { position: static; }
  .nw-box--article .nw-btn { position: absolute; z-index: 4; top: 0; left: 10px; min-width: 0; padding-inline: 12px; }
  .nw-box--article .nw-deck { position: absolute; z-index: 4; top: 2px; right: 84px; height: 40px; overflow: hidden; }
  .nw-box--article .nw-sign { margin-left: 116px; }
  .nw-box--article .nw-btn--out { display: none; }
  .nw-prose .nw-out { display: grid; place-items: center; min-height: 44px; margin-top: 26px; font: 400 16px/20px var(--nw-small); text-transform: uppercase; }
}

@media (prefers-reduced-motion: reduce) {
  .nw-tube,
  .nw-slip,
  .nw-proof { animation: none; }
}

/*
 * Side B (`px16` on the root, from the shell): the paper's carbon copy. The
 * coating is violet wax, with a shine to it and rubbed through at the
 * corners; the stock under it is the same cream and shows wherever it is cut
 * or torn, the type is what the ink kept off, and the pink has gone over to
 * the stand's other neon. What lay on the left lies on the right.
 */
.px16 .nw-box {
  --nw-paper: #30235a;
  --nw-paper-hi: #46367a;
  --nw-paper-lo: #1d1440;
  --nw-paper-lower: #8375a0;
  --nw-ink: #f6edea;
  --nw-text: #efe6ee;
  --nw-soft: #dcd1e8;
  --nw-line: #d9cce0;
  --nw-hair: rgba(214, 196, 236, 0.4);
  --nw-tint: rgba(20, 10, 48, 0.3);
  --nw-spot: #168fb0;
  --nw-spot-text: #8cecff;
  --nw-on-spot: #120c18;
  --nw-lip: #dccdb4;
  --nw-frame: #0a0612;
  --nw-board: #15102b;
  --nw-board-hi: #473b8c;
  --nw-outline: #07040d;
  --nw-shade: rgba(4, 2, 10, 0.6);
  --nw-count: #d8c9b2;
  --nw-scrap: #6a2158;
  --nw-cast: rgba(12, 6, 34, 0.6);
}
.px16 .nw-keys { background: #d8c9b2; }
.px16 .nw-hand { filter: none; }
/* A picture on carbon: the dots let the wax through, and nothing is whiter than the stock. */
.px16 .nw-body img { mix-blend-mode: normal; border-color: var(--nw-lip); filter: brightness(0.9) saturate(0.85) contrast(1.08); }
.px16 .nw-body img.nw-clean { filter: none; }
@media (hover: hover) { .px16 .nw-body img:hover { filter: none; } }
/* Two sheets of paper need an edge between them here: the cut core. */
.px16 .nw-body .n-live { background: var(--nw-paper-hi); }
.px16 .nw-body hr { filter: invert(0.88); }
.px16 .nw-deck-pack { fill: #5a3a4c; }
.px16 .nw-deck-turn,
.px16 .nw-deck-run { fill: #8a6078; }
.px16 .nw-cassette { left: auto; right: 6px; }
@media (min-width: 760px) {
  /* The page from behind: its columns run the other way. */
  .px16 .nw-rack { direction: rtl; }
  .px16 .nw-rack > * { direction: ltr; }
  .px16 .nw-rack .nw-story::before { left: auto; right: -21px; }
}
</style>
