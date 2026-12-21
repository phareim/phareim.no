<template>
  <!-- `px16` on every root (and on the canvas, for the page's hint beside it): the HTML wears the 16-bit dress while the canvas HUD does.
    The canvas also says when the game is paused or someone is talking, so that hint can step aside. -->
  <canvas ref="canvas" class="zelda-canvas" :class="{ px16: dress16, 'zelda-canvas--paused': paused, 'zelda-canvas--talking': talking, 'zelda-canvas--banner': bannered }" @contextmenu.prevent />
  <!-- Measures the notch and status-bar insets for the HUD (installed web app, landscape). -->
  <div ref="safeProbe" class="zelda-safe" aria-hidden="true" />
  <EscHold :class="{ px16: dress16 }" :data-dev="devOn || undefined" class="zelda-esc" :is-active="() => phase === 'play' && !panel" :paused="paused" :show-paused="false" label="HOLD ESC FOR TOWN" @tap="escTap" @hold="toTown" />
  <!-- The corner (`render/corner.ts`): one object, painted on one canvas that takes no pointer, with three real
    buttons laid over it from `cornerLayout`. The chart is its body and the frame's shape says the view: a square in
    the 8-bit view, a 2:1 diamond in the isometric one, turning with the world. A press on the chart opens the menu
    on its MAP page, as M does; its button is shaped as the frame (a clip-path), so a tap in the empty triangles
    beside the diamond goes to the world. The Sun Prism on the frame's right corner turns the view, as V does, and
    keeps the day's clock; where the map allows one view only it is pinned. No `.stop` on its press: a first touch
    must still reach input.ts, which is where the touch deck is turned on. The pause chip opens the menu's ITEMS page,
    as P and an Escape tap do: hidden but for a screen reader and Tab where there is a chart, and on screen as the
    stub (a pane of glass with a door, the hero in it) where there is none, so the menu is always a touch away.
    All three hand the game its keys back when they have been reached by Tab (`data-game-keys`, input.ts).
    It steps away, by class and never by v-if, while something else has the screen: the menu (which has its own
    buttons), a dialog (its box may lie across the corner), a panel, the dark of a way out. -->
  <div
    v-if="phase === 'play'"
    ref="corner"
    class="zelda-corner"
    :class="{ px16: dress16, 'zelda-corner--touch': touchUI, 'zelda-corner--away': paused || !!panel || talking || leaving, 'zelda-corner--night': turnStage === 'night', 'zelda-corner--dawn': turnStage === 'dawn' }"
  >
    <canvas ref="cornerCanvas" class="zelda-corner-canvas" :style="cornerAt.canvas" aria-hidden="true" />
    <button
      type="button"
      class="zelda-chip"
      :class="{ 'zelda-chip--hidden': chartShown }"
      :style="chartShown ? undefined : cornerAt.pause"
      data-game-keys
      :disabled="paused || !!panel || talking || leaving"
      aria-label="Pause"
      :aria-keyshortcuts="shortcut(keyNames.items)"
      :title="touchUI ? undefined : `Pause (${keyNames.items})`"
      @pointerdown.prevent="pressCorner('chart', $event) && openPage('items')"
      @click="$event.detail === 0 && openPage('items')"
      @mousedown.prevent
      @contextmenu.prevent
    />
    <div
      v-if="viewCount > 1"
      class="zelda-turn-wrap"
      :style="cornerAt.view"
    >
      <button
        ref="turnBtn"
        type="button"
        class="zelda-turn"
        data-game-keys
        :disabled="paused || !!panel || talking || leaving"
        :aria-label="turnLabel"
        :aria-keyshortcuts="shortcut(keyNames.view)"
        :aria-busy="turnWaiting || undefined"
        :title="touchUI ? undefined : `Change look (${keyNames.view})`"
        @pointerdown.prevent="turnPress"
        @mousedown.prevent
        @pointerup="turnRelease"
        @pointercancel="turnRelease"
        @click="turnClick"
        @keydown="turnKey"
        @contextmenu.prevent
      />
    </div>
    <button
      v-if="chartShown"
      type="button"
      class="zelda-mini"
      :style="cornerAt.map"
      data-game-keys
      :disabled="paused || !!panel || talking || leaving"
      :aria-label="mapLabel"
      :aria-keyshortcuts="shortcut(keyNames.map)"
      :title="touchUI ? undefined : `Map (${keyNames.map})`"
      @pointerdown.prevent="pressCorner('chart', $event) && openPage('map')"
      @click="$event.detail === 0 && openPage('map')"
      @mousedown.prevent
      @contextmenu.prevent
    />
    <LookPill
      v-if="viewCount > 1 && !onChart && lookAnchor.rightEdgePx > 0"
      :views="lookOptions"
      :active-id="viewId"
      :active-engine="activeLookEngine"
      :active-label="activeLookLabel"
      :open="lookOpen"
      :pinned="!!pinnedWords || !!ruleBadge"
      :hidden="cornerTagShown"
      :disabled="paused || !!panel || talking || leaving"
      :busy="turnWaiting"
      :right-edge-px="lookAnchor.rightEdgePx"
      :top-px="lookAnchor.topPx"
      :max-width-px="lookAnchor.maxWidthPx"
      :shortcut="shortcut(keyNames.view)"
      :shortcut-name="keyNames.view"
      :touch="touchUI"
      :reduced-motion="reducedMotion"
      @toggle="toggleLook"
      @pick="selectView"
      @refuse="cycleView"
    />
  </div>
  <span class="zelda-turn-said" role="status" aria-live="polite">{{ turnSaid }}</span>
  <!-- The Sun Prism on the menu's MAP page, which is painted on the canvas: a bare button over it, placed where the
    page laid it (`placePagePrism`). A press turns the view, as the deck's VIEW button and V do. -->
  <button
    v-if="phase === 'play' && paused && menuPage === 'map' && !confirmReset && pagePrismAt"
    ref="pagePrism"
    type="button"
    class="zelda-page-prism"
    :style="pagePrismAt"
    data-game-keys
    :aria-label="turnLabel"
    :aria-keyshortcuts="shortcut(keyNames.view)"
    :title="touchUI ? undefined : `View (${keyNames.view})`"
    @pointerdown.prevent="pagePrismPress"
    @mousedown.prevent
    @click="$event.detail === 0 && cycleView()"
    @keydown="turnKey"
    @contextmenu.prevent
  />
  <!-- The nine cells of the menu's ITEMS page, which is painted on the canvas: a bare button over each, placed where
    the page laid it (`placeItemCells`). A press puts the thing on B; reached by Tab, the page's cursor goes with it. -->
  <template v-if="phase === 'play' && paused && menuPage === 'items' && !confirmReset && itemCells">
    <button
      v-for="(cell, i) in itemCells"
      :key="i"
      type="button"
      class="zelda-page-cell"
      :style="cell.style"
      data-game-keys
      :disabled="!cell.owned"
      :aria-label="cell.name"
      :aria-pressed="cell.held"
      @pointerdown.prevent="itemPress(i, $event)"
      @mousedown.prevent
      @click="$event.detail === 0 && takeItem(i)"
      @focus="moveItemCursor(i)"
      @keydown="turnKey"
      @contextmenu.prevent
    />
  </template>
  <!-- The Esc-menu top tabs, painted on the canvas: transparent buttons over each tab so mouse/touch clicks switch pages directly. -->
  <template v-if="phase === 'play' && paused && !confirmReset && menuTabButtons">
    <button
      v-for="tab in menuTabButtons"
      :key="tab.id"
      type="button"
      class="zelda-page-cell"
      :style="tab.style"
      data-game-keys
      :aria-label="tab.label"
      :aria-pressed="tab.active"
      @pointerdown.prevent="menuTabPress(tab.id, $event)"
      @mousedown.prevent
      @click="$event.detail === 0 && switchMenuTab(tab.id)"
      @keydown="turnKey"
      @contextmenu.prevent
    />
  </template>
  <!-- The menu's BOOK page (Monster Book), painted on the canvas: its buttons over it, placed where the page laid them. -->
  <BookPageButtons v-if="phase === 'play' && paused && menuPage === 'book' && !confirmReset && bookAt" :at="bookAt" @filter="bookPage.setFilter" @select="bookPage.select" @prev="bookPage.prev" @next="bookPage.next" />
  <!-- The menu's LOG page, painted on the canvas: its buttons over it, placed where the page laid them. -->
  <LogPageButtons v-if="phase === 'play' && paused && menuPage === 'log' && !confirmReset && logAt" :at="logAt" :dev="devOn" @older="logPage.older" @newer="logPage.newer" @dev="toggleDev" />
  <!-- The menu's KEYS page (a keyboard's), painted on the canvas: its buttons over it, placed where the page laid them. -->
  <KeysPageButtons v-if="phase === 'play' && paused && menuPage === 'keys' && !confirmReset && !touchUI && keyButtons" :buttons="keyButtons" @press="keysPage.press" />
  <!-- DEV MODE's line along the top edge (`devMode.ts`); the HUD and the corner stand under it (`safeInsets`). -->
  <DevStrip v-if="devOn" :text="devText" />
  <FeedbackButton v-if="devOn && fb.allowed.value && phase === 'play'" :away="paused || !!panel || talking || leaving" @press="fb.begin(); openPanel('', 'feedback')" />
  <!-- Touch deck. The buttons float bottom-right over the world, which fills
    the whole screen, and step aside while a dialog box takes the bottom of
    the screen (any tap moves it on). The floating stick starts anywhere on
    the left 60 % that isn't a button. The menu (the chart) and the views (the
    Sun Prism) sit apart, in the top-right corner, where no thumb rests. While the game stands
    still the deck holds the menu's buttons: RESUME, the next page, and what a
    page switches, four at most (the views are on the MAP page, and in the
    corner in play). -->
  <div
    v-if="touchUI && phase === 'play' && !panel && (paused || !talking)"
    class="zelda-deck"
    :class="{ 'zelda-deck--paused': paused, px16: dress16 }"
  >
    <template v-if="!paused">
      <button v-if="hasItem && !sideRoom" class="zelda-pad zelda-pad-swap" aria-label="Swap item" @pointerdown.prevent.stop="pressSwap" @pointerup.prevent.stop="releaseSwap" @pointercancel="cancelSwap" @contextmenu.prevent>
        <img v-if="swapIcon" :src="swapIcon" alt="" aria-hidden="true" draggable="false" class="zelda-pad-icon">
      </button>
      <div class="zelda-deck-btns" :class="{ 'zelda-deck-btns--solo': !hasItem && !sideRoom, 'zelda-deck-btns--roll': hasSword, 'zelda-deck-btns--side': sideRoom }">
        <button v-if="hasSword" class="zelda-pad zelda-pad-roll" aria-label="Roll" @pointerdown.prevent.stop="pressRoll" @contextmenu.prevent>
          <img v-if="rollIcon" :src="rollIcon" alt="" aria-hidden="true" draggable="false" class="zelda-pad-icon">
        </button>
        <!-- (In a side room B is the jump, whatever is owned: held is higher, so it captures the pointer until release.) -->
        <button v-if="hasItem || sideRoom" class="zelda-pad zelda-pad-b" :class="{ 'zelda-pad--rest': padRest < 1 }" :style="padRest < 1 ? { '--rest': padRest } : undefined" :aria-label="sideRoom ? 'Jump' : 'Use item or hop'" @pointerdown.prevent.stop="pressB" @pointerup.prevent.stop="releaseB" @pointercancel="releaseB" @contextmenu.prevent>
          <img v-if="itemIcon" :src="itemIcon" alt="" aria-hidden="true" draggable="false" class="zelda-pad-icon">
        </button>
        <button
          class="zelda-pad zelda-pad-a"
          :class="{ 'zelda-pad-a--use': aShows !== 'blade' }"
          :aria-label="A_PAD[aShows].label"
          @pointerdown.prevent.stop="pressA"
          @pointerup.prevent.stop="releaseA"
          @pointercancel="releaseA"
          @contextmenu.prevent
        ><img v-if="aIcon" ref="aImg" :src="aIcon" alt="" aria-hidden="true" draggable="false" class="zelda-pad-icon zelda-pad-icon--big"></button>
      </div>
    </template>
    <div v-else-if="confirmReset" class="zelda-deck-paused">
      <button class="zelda-pad zelda-pad-wide zelda-pad-quit" @pointerdown.prevent.stop="resetRun" @contextmenu.prevent>YES, START OVER</button>
      <button class="zelda-pad zelda-pad-wide" @pointerdown.prevent.stop="cancelReset" @contextmenu.prevent>NO</button>
    </div>
    <div v-else ref="pausedRow" class="zelda-deck-paused">
      <button class="zelda-pad zelda-pad-wide" @pointerdown.prevent.stop="togglePause()" @contextmenu.prevent>RESUME</button>
      <button class="zelda-pad zelda-pad-wide" @pointerdown.prevent.stop="openPage(nextPage)" @contextmenu.prevent>{{ nextPage.toUpperCase() }}</button>
      <template v-if="menuPage === 'moves'">
        <button class="zelda-pad zelda-pad-wide" @pointerdown.prevent.stop="openPage('items')" @contextmenu.prevent>ITEMS</button>
      </template>
      <template v-else-if="menuPage === 'items'">
        <button class="zelda-pad zelda-pad-wide" :aria-pressed="!sound.muted.value" @pointerdown.prevent.stop="toggleSound" @contextmenu.prevent>{{ sound.muted.value ? 'SOUND OFF' : 'SOUND ON' }}</button>
        <button class="zelda-pad zelda-pad-wide zelda-pad-quit" @pointerdown.prevent.stop="toTown" @contextmenu.prevent>TO TOWN</button>
      </template>
      <template v-else-if="menuPage === 'map'">
        <button class="zelda-pad zelda-pad-wide" @pointerdown.prevent.stop="cycleView" @contextmenu.prevent>VIEW: {{ viewLabel }}</button>
      </template>
    </div>
  </div>
  <!-- The login console in Petter's house: the world stands still behind it. -->
  <AccountConsole v-if="panel === 'account'" :class="{ px16: dress16 }" :touch="touchUI" @close="closePanel" @leave="leaveForPanel" @session="applySession" />
  <!-- The NEW LOOK stall on the square: its mirror, where the hero's look is changed. -->
  <LookBooth v-if="panel === 'look'" :class="{ px16: dress16 }" :touch="touchUI" :current="heroLook" :figure="figureColors" :reduced-motion="reducedMotion" @close="closePanel" @wear="wearLook" />
  <!-- The newsstand on the coast: Sleeper's feed, read here. Its own chunk, fetched when the stand is first used. -->
  <NewsStand v-if="panel === 'news'" :class="{ px16: dress16 }" :touch="touchUI" @close="closePanel" />
  <FeedbackPanel v-if="panel === 'feedback'" :class="{ px16: dress16 }" :fb="fb" :touch="touchUI" @close="closePanel" />
</template>

<script setup lang="ts">
/**
 * THE WORLD SHELL — phareim.no's front page and Neon Shrine in one: the
 * town, the coast, the shrine. Clock, input, touch deck, audio, saves and
 * the ways out. The game is `engine/` (pure), `world/` (data) and `render/`
 * (Canvas). Always in play: no title. Phases: play → won (the ending panel
 * is the page's, `portal/Landing.vue`) → play again: the run is kept and
 * the hero plays on; later, under the Shrine, play → end2 (the second
 * ending, a panel of its own, `finishEnd2`) → play again. The NEW GAME
 * machine in Petter's house is the only reset (its lines close into
 * `startOver`, and the shell asks yes or no).
 *
 * The world here is `world/core.ts`: the dungeons' maps are a chunk of their own, fetched near a door into one
 * and waited for behind the door's fade, or at a reload inside one (`dungeonLoad.ts`).
 *
 * Start: in front of the exit last used (sessionStorage `portal.return`,
 * { map, entry }), else the plaza start; the save brings items, hearts and
 * flags. It is written (here and on the profile) only once the hero has the
 * blade, so a visitor who walks into a house never becomes a player.
 *
 * Keys: `bindings.ts` is the one table, and the player changes it on the menu's KEYS page; the names here are the
 * first ones. Arrows / WASD move; Space (and J, Z, Enter) = A (sword, talk, lift, throw; hold then release for a
 * spin); K (and X, Shift) = B (item or art); L (and C) rolls; Q swaps item, Tab too in play when there is one (else,
 * and in the menu, Tab moves the focus as on any page). P or an Escape tap open the menu on its ITEMS page, N on its
 * MOVES page, M on its MAP page (`render/mapPage.ts`), G on its LOG page (`render/logPage.ts`: the version, the change
 * list, DEV MODE on D, older and newer on the arrows and walk up / down), H on its KEYS page (`render/keysPage.ts`);
 * there the key of the open page (or Escape) closes it, another page's key turns to it, and PageUp / PageDown turn
 * to the page beside. On ITEMS (`render/itemsPage.ts`) the arrows and walk keys move a cursor over the grid and Enter
 * or A's keys put what is under it on B; a click on a cell does too. In the menu T goes to town, O turns the sound on
 * or off; V turns to the next view anywhere (`views.ts`: the isometric one a visit starts in, the classic one, and
 * the studio's own); holding Escape saves and goes back to town. No key's name is drawn on the play picture beside a
 * keyboard; once per browser the corner's tag says ESC: MENU.
 * Touch: floating stick on the left; on the right three round buttons with
 * pictures, no letters: A (what a press would do now: the sword, or talk,
 * read, lift, throw, open and the rest, `aPad.ts`), and with an item B (the
 * item) and swap. The top-right corner (`render/corner.ts`) is the chart in a frame
 * that says the view: a press on it opens the menu, a press on the Sun Prism
 * on its corner turns the view; indoors a small pane with a door stands in
 * the chart's place and opens the menu. The input itself is `input.ts`.
 *
 * The view is also a rule (square blocks are solid only in the classic
 * engine's views, diamond blocks only in the isometric one's): the shell turns
 * it with the picture, at one moment halfway through a turn (`stepRule`), never
 * ahead of it; refuses a turn that would raise a block under the hero (STAND
 * CLEAR); and where the isometric picture cannot be had turns it alone, with a
 * badge beside the corner.
 *
 * Leaving: an engine `exit` saves, writes `portal.return` and launches the
 * theme or opens the URL. Installed as a web app, a game on another address
 * is shown in a frame on this page instead (`useFrame`, docs/games/frame.md).
 *
 * The login console (Petter's house) sends a `panel` event instead: the
 * shell opens `AccountConsole.vue` over the world, which stands still (the
 * scene keeps animating). Its LOG IN / CREATE ACCOUNT save and write
 * `portal.return` for the console the same way, then load the auth page.
 * The newsstand on the coast opens `NewsStand.vue` the same way: Sleeper's
 * feed (sleeper.phareim.md) read inside the game; its links open new tabs.
 *
 * Bits are the site wallet (`composables/useWallet.ts`, shared with Mini
 * World): `wallet.ts` bridges the pure engine's `inv.bits` to it — a new
 * state starts on the wallet's balance, each frame's change becomes a wallet
 * op (a chest's bits only the first time on this browser), and a change
 * elsewhere (another tab, Mini World) lands in the purse.
 * The hero wears the newest choice: the look from the NEW LOOK stall on the
 * square (`LookBooth.vue`, `render/heroLook.ts`, localStorage
 * `zelda.heroLook`), until the figure from Lag Din Figur, or else Mini
 * World's active person (`render/heroColors.ts`), is changed after it.
 * Re-read on `storage` and when the tab comes back.
 */
import EscHold from '../base/EscHold.vue'
import { abortWarp, artRest, asksChoice, awayMap, aWould, BIG, createGame, hasUseItem, hasViewBlocks, HOURS, isArt, isWeight, loadSpot, magnetRest, mapInfo, resumeAfterEnd2, resumeAfterWin, risesUnderHero, setDaytime, setSession, setViewRule, stepGame, toSave, type AWould } from './engine/index'
import { jumpIcon } from './render/side'
import { A_PAD, createAPad } from './aPad'
import { fetchSession } from './account'
// (Never `world/index`: that is every dungeon on the home page. They come as a chunk, `dungeonLoad.ts`.)
import { CORE as WORLD, worldStartingAt } from './world/core'
import { DUNGEON_BITS } from './world/dungeon-bits'
import { bootPlan, doorAhead, holdStep, loadDungeons, newHold, withRetry } from './dungeonLoad'
import { createRenderer, type FrameUI, type Renderer, type ViewFactory } from './render/renderer'
import { ease, turnMove } from './render/iso/project'
import { viewSide } from './render/turn'
import { ruleLoose, ruleMove } from './viewRule'
import { ENGINE_LOADERS, VIEW_KEY, nextView, setLiveViews, startView, viewDef, viewList, viewName, type LiveViews, type ViewId } from './views'
import { HIRES_WINDOW_SKIN, menuPages, type MenuPage } from './render/hud'
import DevStrip from './DevStrip.vue'
import LookPill, { type LookOption } from './LookPill.vue'
import BookPageButtons from './BookPageButtons.vue'
import LogPageButtons from './LogPageButtons.vue'
import { STRIP_H, createDevMode } from './devMode'
import { createBookShell } from './bookShell'
import { createLogShell } from './logShell'
import { useFeedback } from './feedback/useFeedback'
import KeysPageButtons from './KeysPageButtons.vue'
import { createKeysShell } from './keysShell'
import { loadKeys, saveKeys, syncKeys, watchKeyNames } from './keysStore'
import { CHANGE_LOG } from './changes.gen'
import { cursorStart, moveCursor, pickCell, sockets } from './render/itemsPage'
import { CORNER_H, CORNER_W, PRESS_TIME, RULE_TAGS, STAND_CLEAR, TAG_TIME, VIEW_NOT_LOADED, awayStep, backStep, chartNight, chromeAlpha, cornerLayout, cornerShape, cornerTargets, hasChart, lookLabel, lookPillAnchor, oneViewWords, paintCorner, paperStep, sunPhase, turnAmount, turnStep, type CornerState, type LookPillAnchor } from './render/corner'
import { resolveParams, type EngineId } from './viewParams'
import { sprite } from './render/sheet'
import { itemIconName } from './render/itemIcon'
import { startLiveSprites } from './render/live'
import { KEYBOARD_KEYS, TOUCH_KEYS } from './keys'
import { createZeldaAudio, flavorForView, type SfxName, type ZeldaAudio } from './audio'
import { readLocalSave, writeLocalSave, clearLocalSave, readLocalBest, writeLocalBest } from './localSave'
import { syncWithProfile } from './profileSync'
import { usePortalAccountLink } from '../../composables/useAccount'
import { createInput, type GameInput } from './input'
import { codesOf, keyboardKeys, menuCommand, onKeysChange, stepOf, type MenuCommand } from './bindings'
import { loadHighScoreSign } from './hiscore'
import { createBitsBridge, migrateSaveBits, bitRewards, paidFlagStore, type WalletApi } from './wallet'
import { parseHeroColors } from './render/heroColors'
import { HERO_LOOK_KEY, storeHeroLook, wornLook, type HeroLook } from './render/heroLook'
import { HERO_COLORS_KEY, type HeroColors } from '../miniworld/types'
import { FIGUR_HERO_KEY } from '../figur/types'
import { readWallet, addToWallet, onWalletChange } from '../../composables/useWallet'
import type { ExitTarget, GameState, GameEvent, PanelId, SaveData, TrackId, ViewSide, World } from './types'
import { viewsOf } from './types'

/** Modals stay out of the `/` entry chunk: nobody pays for them before interacting with a booth/console/stand. */
const AccountConsole = defineAsyncComponent(() => import('./AccountConsole.vue'))
const LookBooth = defineAsyncComponent(() => import('./LookBooth.vue'))
const NewsStand = defineAsyncComponent(() => import('./NewsStand.vue'))
const FeedbackButton = defineAsyncComponent(() => import('./feedback/FeedbackButton.vue'))
const FeedbackPanel = defineAsyncComponent(() => import('./feedback/FeedbackPanel.vue'))

/**
 * 'won' and 'end2': the two endings, each under its own panel of the page (`portal/Landing.vue`).
 * 'boot': a page load that waits for the dungeon its save is in (`waitForDungeon`); nothing steps and no menu opens.
 */
type Phase = 'play' | 'won' | 'end2' | 'boot'
type ShownPhase = Exclude<Phase, 'boot'>
type Spot = World['start']

const emit = defineEmits<{
  /** The visitor walked for the first time (the page hint can go). */
  moved: []
  phase: [phase: ShownPhase]
  result: [result: { elapsed: number; best: number | null }]
  /** The second ending: its page is told the play time (it keeps no best of its own). */
  end2: [end: { elapsed: number }]
}>()

const RETURN_KEY = 'portal.return'
/** Set while this tab's continue point is out in a land past the coast: a reload continues there (`loadSpot`), a new visit does not. */
const OUT_KEY = 'zelda.out'
/** A theme exit that has not navigated after this long (bad id) comes back to the world. */
const STUCK_S = 2.5
/** A URL exit waits longer (the next site may be slow), but not forever: Esc or Stop can cancel the navigation. */
const STUCK_URL_S = 8
/** An ending panel ignores keys and taps this long, so the press that took the prism (or said NO) does not skip it. */
const WON_GRACE_MS = 1200
/** The start-over question ignores YES this long, so a tap mashed through the machine's lines does not answer it. */
const RESET_GRACE_MS = 600

const canvas = ref<HTMLCanvasElement | null>(null)
const safeProbe = ref<HTMLDivElement | null>(null)
/** The touch deck's row of buttons on the pause screen (`deckTop`). */
const pausedRow = ref<HTMLDivElement | null>(null)
const paused = ref(false)
/** The menu's page while paused: ITEMS (P, Escape, the pause chip), MOVES (N), MAP (M, the chart in the corner), BOOK (B), LOG (G) or, beside a keyboard, KEYS (H). */
const menuPage = ref<MenuPage>('items')
/** The page the deck's second button turns to: ITEMS → MOVES → MAP → BOOK → LOG → ITEMS. (The deck has no KEYS page.) */
const NEXT_PAGE: Record<MenuPage, MenuPage> = { items: 'moves', moves: 'map', map: 'book', book: 'log', log: 'items', keys: 'items' }
const nextPage = computed(() => NEXT_PAGE[menuPage.value])
/** The page before or after the one open, round the ones there are (PageUp, PageDown). */
function pageBeside(by: 1 | -1): MenuPage {
  const pages = menuPages(touchUI.value)
  return pages[(pages.indexOf(menuPage.value) + by + pages.length) % pages.length]!
}
/** The NEW GAME machine is asking whether to throw the run away (the game stands paused behind it). */
const confirmReset = ref(false)
/** An HTML panel over the world (the login console's, the NEW LOOK stall's mirror, the newsstand's reader); the hero stands still while it is open. */
const panel = ref<PanelId | null>(null)
/** The look chosen at the NEW LOOK stall (null: none), and a made figure's colours, as last read from storage. */
const heroLook = ref<HeroLook | null>(null)
const figureColors = ref<HeroColors | null>(null)
/** The exit that opened the panel: coming back from the auth page stands the hero in front of it. */
let panelExit = ''
/** Logged in on auth.phareim.no, as last heard: the VIP hall's rope is down while it holds. Not saved. */
let signedIn = false
const phase = ref<Phase>('play')
const touchUI = ref(false)
/** The B item's icon, as the HUD would draw it (for DIG: the tool the tile in front wants); '' with nothing out. */
const padItem = ref('')
/** 0..1: how rested the art on B is (1: ready, or an item); the pad dims and fills while it rests. */
const padRest = ref(1)
/** The hero has a B item (bombs, the disc, the hook, the hop): B, SWAP and Tab have a job. */
const hasItem = ref(false)
/** The hero has the blade: the deck's roll pad is there (before it the town stays quiet). */
const hasSword = ref(false)
/** The hero is on a side map (`MapDef.kind` 'side'): B jumps, the items rest, one view. */
const sideRoom = ref(false)
/** A dialog is open (the floating buttons hide so they don't sit on the text). */
const talking = ref(false)
/** A room's name banner hangs: on an upright phone it has the page's hint's place. */
const bannered = ref(false)
const { navigationLocked, launch } = useTheme()
const { enter: enterFrame } = useFrame()
const sound = useSound()
const profileSave = useGameSave('zelda')
/** The profile's hidden slot for the player's keys (`keysStore.ts`). */
const keysRemote = useGameSave('zelda.keys')
/** Signed in: play under the account's profile, so the save follows it to every device (composables/useAccount.ts). */
const linkAccount = usePortalAccountLink()
let linkedUser = ''

let renderer: Renderer | null = null
let audio: ZeldaAudio | null = null
let state: GameState = createGame(WORLD, { at: WORLD.start })
let raf = 0
let lastT = 0
let hitStopMs = 0
/** A paused world is drawn once, then left alone until it resumes (2026-09-30). */
let pausedDrawn = false
const reducedMotion = ref(false)
let lowHpT = 0
let track: TrackId | null = null
/** Audio is awake (browsers keep it asleep until a key or tap). */
let unlocked = false
let moved = false
let alive = false
/** The save this run began from, to tell whether a profile pull changes anything. */
let loadedSave: SaveData | null = null
/** This session has written the save (or dropped it): a late profile pull no longer replaces the run. */
let ownsSave = false
/** A newer save from the profile, applied at the next calm frame. */
let pendingPull: { save: SaveData | null } | null = null
/** Seconds spent in mode 'exit' without leaving. */
let stuckT = 0
let leavingUrl = false
/** The area whose name the banner last showed: walking from region to region of one realm shows it once. */
let bannerArea = ''
let wonAt = 0
const walletApi: WalletApi = { read: readWallet, add: addToWallet }
// A chest pays into the wallet once per browser, not once per run.
const purse = createBitsBridge(walletApi, { rewards: new Map([...bitRewards(WORLD), ...Object.entries(DUNGEON_BITS)]), paid: paidFlagStore(() => localStorage) })
let askedAt = 0

// ---- the dungeons' chunk (`dungeonLoad.ts`) --------------------------------------

/** The page load is waiting for the save's dungeon: the screen stays dark and nothing is written. */
let booting = false
/** The site has a newer build than this tab (Nuxt looks once an hour): a chunk this tab asks for may be gone. */
let outdated = false
const nuxtApp = useNuxtApp()
const buildId = useRuntimeConfig().app.buildId
/** The build this tab last reloaded away from, so one that stays stale reloads once only. */
const STALE_KEY = 'zelda.stale'
let unhookBuild: (() => void) | null = null
const fetchChunk = () => withRetry(loadDungeons, () => outdated)
const doorHold = newHold(fetchChunk)

/** The hero has come to a map with a door into a dungeon: the chunk is fetched while there is nothing else to do. */
function lookAhead(map: string) {
  if (!doorAhead(WORLD, map) || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return
  const fetch = () => { void loadDungeons().catch(() => { /* the door asks again */ }) }
  if (window.requestIdleCallback) window.requestIdleCallback(fetch, { timeout: 2000 })
  else window.setTimeout(fetch, 300)
}

/** A reload inside a dungeon with the chunk still to come. When it does not come the hero starts in town. */
function waitForDungeon(local: SaveData) {
  booting = true
  phase.value = 'boot'
  // (A profile pull meanwhile is judged against the save we are about to begin.)
  loadedSave = local
  const go = (at: Spot | null) => {
    // (A `begin` from anywhere else wins.)
    if (!booting || !alive) return
    // The profile may have answered during the wait: its newer save still comes at the first calm frame.
    const held = pendingPull
    begin(local, at)
    if (held) pendingPull = held
    playHint()
  }
  void fetchChunk().then(() => go(null), () => go(loadSpot(WORLD, null, readReturn(), false)))
}

/** A held door is given up on: a tab older than the site reloads, once; else the door stays shut, with a line. */
function doorShut() {
  const offline = navigator.onLine === false
  // (Never offline: the page would not come back.)
  if (doorHold.failed && outdated && !offline && reloadStale()) return
  abortWarp(state, WORLD, offline)
}

function reloadStale(): boolean {
  try {
    if (sessionStorage.getItem(STALE_KEY) === buildId) return false
    sessionStorage.setItem(STALE_KEY, buildId)
  } catch { return false }
  persist()
  // (The screen stays dark until the new page is here.)
  booting = true
  window.location.reload()
  return true
}

/** The page's hint (portal/Landing.vue) may come up: the game is on screen, in its dress and its unit. */
function playHint() { canvas.value?.parentElement?.style.setProperty('--zelda-hint-play', 'running') }

const ui: FrameUI = {
  paused: false, confirmReset: false, muted: false, reducedMotion: false, touch: false, stick: null, attract: false, cam: null, banner: null,
  keys: KEYBOARD_KEYS,
}

// ---- the 16-bit dress ----------------------------------------------------------

/**
 * A view whose canvas HUD is the 16-bit one (`hud16.ts`): the isometric engine with its `windows` value at '16-bit'.
 * While it is on, the shell's HTML (chips, deck, pause buttons, panels, the page's hint) wears the same dress:
 * the class `px16` (base/pixel/pixel16.css).
 */
function wears16(id: ViewId): boolean {
  const def = viewDef(id) ?? viewDef('classic')!
  return def.engine === 'iso' && resolveParams(def.engine, def.params).windows === '16-bit'
}
/** The dress is on. The first paint guesses from the address alone (the server knows no more); mounting corrects it. */
const dress16 = ref(wears16(startView(useRoute().query.view, null)))
/** `?daytime=dusk|night|dawn|noon|<seconds>`: start the day at that hour (after the prism; before it in development too). */
const askedHour = ((): number | null => {
  const q = useRoute().query.daytime
  const v = Array.isArray(q) ? q[0] : q
  if (typeof v !== 'string' || !v) return null
  if (v in HOURS) return HOURS[v as keyof typeof HOURS]
  const n = Number(v)
  return Number.isFinite(n) ? n : null
})()
/** What the view on screen (or the one a turn is heading for) asks for, and the turn's `k` at the last frame. */
let dressWanted = dress16.value
let dressK = 0

/** After the view, map or its values changed: side maps wear the 16-bit HUD dress too (`HIRES_WINDOW_SKIN`). */
function syncDress() {
  dressWanted = wears16(viewShown) || !!state?.map.side
}

/**
 * Each frame: the HTML changes dress when the canvas HUD does. That is at once when nothing turns, and halfway
 * through a turn (`k` past 0.5, as in iso/view.ts): on the way in while `k` rises, on the way out when it has fallen.
 */
function stepDress(vs: { k: number; turning: boolean; dark: boolean }) {
  // (A visit's first dark moments: the dress guessed for the view on its way stays on.)
  if (vs.dark) return
  // Where the canvas cannot show its fine HUD (a screen with one device px to the classic px), the HTML keeps the classic dress with it.
  const fine = !renderer || renderer.fineUnit() > 0
  const on = fine && (!vs.turning ? dressWanted : dress16.value ? vs.k > 0.5 : dressWanted && vs.k > 0.5 && vs.k > dressK)
  dressK = vs.k
  if (on !== dress16.value) dress16.value = on
}

/** CSS px to one pixel of the canvas's 16-bit HUD, as last written to the page (0: not yet). */
let fineUnit = 0

/**
 * What stands beside the canvas HUD in the 16-bit dress (chips, pause buttons, the Escape pill, the page's hint) is
 * sized by that HUD's own pixel, so its letters are the canvas's size: `Renderer.fineUnit()`, which follows the screen
 * and the map, as `--px16-fine` on the element the shell sits in (the hint is beside the canvas, not inside a root of
 * ours, so the property goes where both inherit it). Snapped to whole device px, so the letters stay sharp. Called
 * after a resize and each frame; it writes only when the number changed. Before the first call the CSS falls back to 1px.
 */
function syncUnit() {
  const host = canvas.value?.parentElement
  if (!renderer || !host) return
  const dpr = window.devicePixelRatio || 1
  const unit = Math.max(1, Math.round(renderer.fineUnit() * dpr)) / dpr
  if (unit === fineUnit) return
  fineUnit = unit
  host.style.setProperty('--px16-fine', `${unit}px`)
}

// The deck's buttons carry pictures: the sprites, as data URLs (browser only). `artVersion`
// moves when the studio's live art arrives (render/live.ts), so the pictures are made again.
// In the 16-bit dress they are the canvas HUD's: the sprite at twice the pixels (EPX, `hud16.ts`).
const iconCache = new Map<string, string>()
const artVersion = ref(0)
function iconUrl(name: string) {
  if (!import.meta.client) return ''
  void artVersion.value
  const fine = dress16.value
  const key = fine ? `16:${name}` : name
  let url = iconCache.get(key)
  if (!url) { url = (fine ? HIRES_WINDOW_SKIN.icon!(name) : sprite(name)).toDataURL(); iconCache.set(key, url) }
  return url
}
const itemIcon = computed(() => (sideRoom.value ? (import.meta.client ? jumpIcon().toDataURL() : '') : padItem.value ? iconUrl(padItem.value) : ''))
/** What the A pad shows (`aPad.ts`): the answer of `aWould`, once it has held a moment. */
const aShows = ref<AWould>('blade')
const aPad = createAPad()
const aImg = ref<HTMLImageElement | null>(null)
const aIcon = computed(() => iconUrl(A_PAD[aShows.value].icon))
/** Each frame, on touch only. */
function stepAPad(nowMs: number) {
  if (touchUI.value) aShows.value = aPad.step(aWould(WORLD, state), nowMs)
}
// A changed picture pops: 85 % to full size.
watch(aShows, () => {
  if (reducedMotion.value) return
  aImg.value?.animate?.([{ transform: 'translate(-50%, -50%) scale(0.85)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: 120, easing: 'ease-out' })
}, { flush: 'post' })
const swapIcon = ref('')
/** The roll pad's picture: the hero curled mid-roll (a classic frame; the skins have no icon for it). */
const rollIcon = ref('')
function rollIconUrl() { return import.meta.client ? sprite('hero_side_roll_1').toDataURL() : '' }
watch(dress16, () => {
  swapIcon.value = iconUrl('hud_swap')
})

// ---- input -------------------------------------------------------------------

const input: GameInput = createInput({
  canvas: () => canvas.value,
  touch: () => touchUI.value,
  onTouch: () => { touchUI.value = true; resize() },
  idle: () => phase.value !== 'play',
  paused: () => paused.value || panel.value !== null,
  dialog: () => state.mode === 'dialog',
  answers: () => (touchUI.value && state.dialog?.ask?.noTapSide && asksChoice(state.dialog) ? renderer?.askAnswers() ?? [] : null),
  onIdleTap: () => { if (ended()) keepExploring() },
  onKey: shellKey,
})

// ---- views ---------------------------------------------------------------------

/** The way the world is shown (`views.ts`); the game underneath is the same. */
const viewId = ref<ViewId>(startView(useRoute().query.view, null))
/** Counts the studio's changes to the round, so a renamed view shows its new name. */
const viewRound = ref(0)
let viewAsk = 0
/** The view the renderer was last handed: where a failed switch falls back to. */
let viewShown: ViewId = 'classic'
/**
 * The first frames wait for the view the visit starts in (the 16-bit one, unless this browser chose another), so
 * no other picture flashes by: the screen stays dark for `NIGHT_MS` from the first frame the tab is looked at,
 * while the view's code is fetched, its shaders compile and its pictures are painted, and the view then comes up
 * out of the dark. A device or a network that needs longer gets the classic picture meanwhile, and the view turns
 * in from it when it is here.
 */
let viewHold = false
const NIGHT_MS = 450
/** When the night began: the first frame the tab was looked at (0: not yet), so a tab opened in the background has its night too. */
let nightFrom = 0
const nightLeft = () => nightFrom ? Math.max(0, NIGHT_MS - (performance.now() - nightFrom)) : NIGHT_MS
/** How many views the renderer had put away for throwing when the shell last looked (`viewState().failed`). */
let failedSeen = 0
/** How often each engine's view has thrown this visit: after three times a press for it is refused, not tried again. */
const engineFails = new Map<string, number>()
const FAILS_MAX = 3

// ---- the view as a rule -----------------------------------------------------------

/** Engines whose picture cannot be had just now: its code did not arrive, or it threw. */
const engineLost = new Map<string, 'fetch' | 'throw'>()
/** The rule turned since the last step: the world holds still for that frame, so no step runs between the old rule and the new. */
let ruleTurned = false
/** The view last at rest with the rule on its side: where a refused turn goes back to. */
let lastSettled: ViewId = 'classic'
/** The view last asked for was the visitor's own choice, to be kept: a turn taken back puts the kept choice back too. */
let askKept = false
/** The badge beside the corner: the rule, on a map with view blocks where it turns alone (`rulesAlone`). */
const ruleBadge = ref<ViewSide | null>(null)
/** What the pause screen's view button says for a moment after a turn refused there. */
const pausedWords = ref<string | null>(null)
let pausedWordsT: ReturnType<typeof setTimeout> | undefined
/** The view's name on the pause screen; where the rule turns alone, the rule's; for a moment after a refused turn there, why. */
const viewLabel = computed(() => {
  void viewRound.value
  const side = ruleBadge.value as ViewSide | null
  return pausedWords.value ?? (side ? `${RULE_TAGS[side]} RULE` : viewName(viewId.value))
})

/** The rule is on its own (`viewRule.ts` `ruleLoose`): V and the Prism turn it alone on a map with view blocks. */
const rulesAlone = () => ruleLoose(engineLost.has('iso'), viewList())

/**
 * THE call the rule turns by: a turn of the picture, a reload, the rule turned alone. False when a block would rise
 * under the hero, and nothing changes.
 */
function turnRule(side: ViewSide): boolean {
  if (side === state.view) return true
  if (!setViewRule(state, side)) return false
  ruleTurned = true
  pausedDrawn = false
  slowT = 0
  return true
}

/**
 * Each frame, with the dress: the rule follows the picture at the moment of its turn (`turnSide`: halfway; at once
 * for an instant one), whoever began it: a press, a map on the way in, a view that arrived late. A turn that would
 * raise a block under the hero, asked for a moment ago or only now walked into, is turned back before anything flips.
 */
function stepRule(vs: { id: string; k: number; turning: boolean; dark: boolean }) {
  if (!renderer) return
  const move = ruleMove(state, vs, rulesAlone())
  if (move === 'back') turnBack()
  else if (move && move !== state.view) turnRule(move)
  else if (move && !vs.turning) lastSettled = viewShown
}

/** STAND CLEAR: the picture goes back to a view on the rule's own side, and the corner says why. */
function turnBack() {
  const back = [lastSettled, ...viewList().map(v => v.id)].find((id) => {
    const def = viewDef(id)
    return !!def && viewSide(def.engine) === state.view && allows(id)
  })
  if (!back) return
  void showView(back, false, askKept)
  turnRefuse(STAND_CLEAR, 'Stand clear')
}

/** V or the Prism where there is no isometric picture: the rule alone turns, the picture stays. */
function flipRule() {
  const to: ViewSide = state.view === 'iso' ? 'flat' : 'iso'
  if (!turnRule(to)) { turnRefuse(STAND_CLEAR, 'Stand clear'); return }
  // (A fetch still on its way is not to turn the picture, and the rule with it, behind this press.)
  viewAsk++
  viewId.value = viewShown
  audio?.sfx('menu')
  turnSaid.value = ''
  void nextTick(() => { turnSaid.value = `${to === 'iso' ? 'Isometric' : '8-bit'} rule` })
  // Back on the isometric rule: the picture is asked for once more, without a word if it is still not there.
  const iso = viewList().find(v => v.engine === 'iso')
  if (to === 'iso' && iso && engineLost.get('iso') === 'fetch') void showView(iso.id, false, false, false, true)
}

/**
 * The renderer put a view away (it threw) and draws the classic picture: the shell follows it there, as when a
 * view's code did not arrive. What the visitor chose stays chosen; the next visit tries it again.
 */
function viewFailed() {
  const def = viewDef(viewShown)
  // (A view that was on its way out anyway: the turn ended there, on the classic picture, and that is no refusal.)
  if (!renderer || !def || renderer.hasView(def.engine)) return
  engineFails.set(def.engine, (engineFails.get(def.engine) ?? 0) + 1)
  // (The rule stays as it is: the classic picture draws it, and V turns it alone from here.)
  engineLost.set(def.engine, 'throw')
  viewAsk++
  viewId.value = 'classic'
  viewShown = 'classic'
  // (The corner is told where it stands: the refusal is the news here, not an arrival at the classic view.)
  cn.rest = 'classic'
  pausedDrawn = false
  syncSound()
  syncDress()
  turnRefuse(VIEW_NOT_LOADED, `View not loaded. ${sayView('classic')} view`)
}

/**
 * Turn to a view, fetching its code the first time. `instant`: no turn (a paused game, an open panel, the ending, reduced motion).
 * `remember`: this is the visitor's own choice, kept for the next visit; the view a visit starts in is not one
 * (a browser that never chose keeps following the site's first view, and one bad fetch does not pin it to the classic one).
 * `arriving`: it is the view the visit starts in (`renderer.arrive`).
 * `quiet`: a second try behind the rule's own turn (`flipRule`); a failure says nothing.
 * A view that is not ready when it is asked for (its shaders compile for a moment the first time) is waited for
 * on the classic picture, and turns in when it is (`render/turn.ts`).
 */
async function showView(id: ViewId, instant = false, remember = true, arriving = false, quiet = false) {
  if (!renderer) return
  // A view is an engine with its own values (`views.ts`); one the round no longer holds is the classic one.
  const def = viewDef(id) ?? viewDef('classic')!
  // (A view that keeps throwing is not made a fourth time.)
  if ((engineFails.get(def.engine) ?? 0) >= FAILS_MAX) { turnRefuse(); return }
  viewId.value = def.id
  const ask = ++viewAsk
  askKept = remember
  const load = ENGINE_LOADERS[def.engine]
  if (load && !renderer.hasView(def.engine)) {
    try {
      const mod = await load()
      if (!alive || !renderer) return
      renderer.addView(def.engine, mod.default as ViewFactory)
    } catch {
      // The code did not arrive (offline, a deploy in between): stay where we were.
      if (!alive || !renderer) return
      engineLost.set(def.engine, 'fetch')
      if (ask !== viewAsk) return
      viewId.value = viewShown
      syncDress()
      if (quiet) return
      // On a map with view blocks a press (a view the visitor chose: `remember`) still turns the rule, alone now,
      // though the picture stays. A view the visit or a map asked for leaves it on the picture's side.
      if (remember && hasViewBlocks(state.map) && !turnRule(viewSide(def.engine))) turnRefuse(STAND_CLEAR, 'Stand clear')
      else turnRefuse()
      return
    }
  }
  if (ask !== viewAsk) return
  engineLost.delete(def.engine)
  // Arrived after the hero walked on: a view that would raise a block under them does not set out at all.
  if (!rulesAlone() && risesUnderHero(state, viewSide(def.engine))) {
    viewId.value = viewShown
    // (The corner is told where it stands: the refusal is the news, not an arrival at the view still on screen.)
    cn.rest = viewShown
    syncDress()
    turnRefuse(STAND_CLEAR, 'Stand clear')
    return
  }
  // Kept only now that it can be shown: a view whose code did not arrive is not a choice, however many presses asked for it.
  if (remember) try { localStorage.setItem(VIEW_KEY, def.id) } catch { /* private mode: this visit only */ }
  renderer.setParams(def.engine, def.params)
  // No turn where nothing would play it: reduced motion, a paused game, an open panel, the ending.
  if (arriving) renderer.arrive(def.engine, nightLeft(), !reducedMotion.value)
  else renderer.setView(def.engine, instant || reducedMotion.value || paused.value || panel.value !== null || ended())
  viewShown = def.id
  pausedDrawn = false
  syncSound()
  syncDress()
  // (Under a panel or the ending the world is drawn five times a second: the new picture comes with its dress, now.)
  slowT = 0
}

/** The sound follows the picture: the isometric view plays on the 16-bit chip, unless its values ask for the 8-bit one (`flavorForView` in audio.ts). */
function syncSound() {
  const def = viewDef(viewShown) ?? viewDef('classic')!
  audio?.setFlavor(flavorForView(def.engine, resolveParams(def.engine, def.params)))
}

/** The map the view was last fitted to, and the visitor's own view while a map holds the world in another (MapDef.views). */
let fitMap = ''
let heldView: ViewId | null = null
/** That map was a side map; and the turn being made goes into one or out of it. */
let fitSide = false
let sideCut = false
/** A side map pinned the picture, or gave the visitor's own back: the corner does not announce it. */
let quietTurn = false

/** May this map be shown in that view? (MapDef.views: the lands and the dungeons allow both; a side map only the 8-bit one.) */
function allows(id: ViewId): boolean {
  const only = state ? viewsOf(mapInfo(WORLD, state.map.id).def) : undefined
  const def = viewDef(id)
  return !only || !def || only.includes(def.engine)
}

/**
 * A map that is drawn in some views only: turn to the first it allows (the isometric one first) without making it the
 * visitor's choice, and back to their own view on a map that allows it again.
 */
function fitView() {
  if (!state) return
  fitMap = state.map.id
  // Into a side map and out of it the picture cuts over behind the door's fade: no turn is played.
  sideCut = !!state.map.side || fitSide
  fitSide = !!state.map.side
  if (!allows(viewId.value)) {
    heldView ??= viewId.value
    const round = viewList()
    const to = round.find(v => v.engine === 'iso' && allows(v.id)) ?? round.find(v => allows(v.id))
    if (to) forceView(to.id)
  } else if (heldView && heldView !== viewId.value && allows(heldView)) {
    const back = heldView
    heldView = null
    forceView(back)
  } else if (heldView && allows(heldView)) heldView = null
}

/**
 * A turn the map makes on the way in. The rule goes with the picture, as ever (`stepRule`). On a map with view blocks
 * the picture does not play the turn but takes the view at once, behind the door's fade: the rule is on it before the
 * hero can take a step off the entry (floor in both views, `validate.ts`), so a view that is here is never refused.
 */
function forceView(id: ViewId) {
  if (sideCut) { quietTurn = true; void showView(id, true, false); return }
  void showView(id, hasViewBlocks(state.map), false)
}

function cycleView() {
  if (phase.value !== 'play') return
  // (The visitor has found the views: the Prism has nothing left to point out.)
  learn('gem')
  // No isometric picture, and a room that needs the rule: the rule turns alone.
  if (hasViewBlocks(state.map) && rulesAlone()) { flipRule(); return }
  // (The pause screen names the view itself; in play the corner's tag names it when it arrives.)
  let next = nextView(viewId.value)
  for (let i = 0; i < viewList().length && !allows(next); i++) next = nextView(next)
  // A map that allows one view only: the Prism is pinned, and says so.
  if (next === viewId.value) {
    const words = state && !renderer?.charted() ? oneViewWords(mapInfo(WORLD, state.map.id).def, viewList()) : null
    if (words) turnRefuse(words.tag, words.said)
    else audio?.sfx('error')
    return
  }
  // A turn that would raise a block under the hero does not begin.
  const def = viewDef(next)
  if (def && risesUnderHero(state, viewSide(def.engine))) { turnRefuse(STAND_CLEAR, 'Stand clear'); return }
  audio?.sfx('menu')
  heldView = null
  if (!paused.value) {
    suppressViewTag = true
    openLookPill(LOOK_KEY_MS)
  }
  void showView(next)
}

function toggleLook() {
  if (phase.value !== 'play') return
  learn('gem')
  if (pinnedWords.value || (hasViewBlocks(state.map) && rulesAlone()) || lookOptions.value.length <= 1) {
    cycleView()
    return
  }
  if (lookOpen.value) {
    closeLookPill()
    audio?.sfx('select')
  } else {
    openLookPill(LOOK_PICK_MS)
    audio?.sfx('select')
  }
}

function selectView(id: ViewId) {
  if (phase.value !== 'play') return
  learn('gem')
  if (hasViewBlocks(state.map) && rulesAlone()) { closeLookPill(); flipRule(); return }
  if (id === viewId.value) {
    closeLookPill()
    audio?.sfx('select')
    return
  }
  if (!allows(id)) {
    closeLookPill()
    const words = state && !renderer?.charted() ? oneViewWords(mapInfo(WORLD, state.map.id).def, viewList()) : null
    if (words) turnRefuse(words.tag, words.said)
    else audio?.sfx('error')
    return
  }
  const def = viewDef(id)
  if (def && risesUnderHero(state, viewSide(def.engine))) {
    closeLookPill()
    turnRefuse(STAND_CLEAR, 'Stand clear')
    return
  }
  suppressViewTag = true
  audio?.sfx('menu')
  heldView = null
  void showView(id)
  openLookPill(LOOK_PICK_MS)
}

/** The studio published views (or took them back): the round changes, and the view on screen takes its new values at once. */
function applyLiveViews(live: LiveViews | null) {
  setLiveViews(live)
  viewRound.value++
  if (!renderer) return
  const def = viewDef(viewId.value)
  if (!def) { void showView('classic', true); return }
  renderer.setParams(def.engine, def.params)
  pausedDrawn = false
  syncSound()
  syncDress()
  slowT = 0
}

// ---- the menu's LOG page and DEV MODE -------------------------------------------------

/** DEV MODE (`devMode.ts`): its strip's words, and whether it is on. */
const dev = createDevMode(CHANGE_LOG.version)
const { on: devOn, text: devText } = dev
const fb = useFeedback({ devOn, snapshot: () => ({ state, world: WORLD, renderer, canvas: canvas.value, touch: touchUI.value, signedIn, paused: paused.value }) })
/** The LOG page's own keys, its page of the change list and its buttons (`logShell.ts`). */
const logPage = createLogShell({ repaint: () => { pausedDrawn = false }, turned: () => audio?.sfx('select'), toggleDev })
const { at: logAt } = logPage
/** The Monster Book (`BOOK` page) cursor, filter, pagination and buttons (`bookShell.ts`). */
const bookPage = createBookShell({ repaint: () => { pausedDrawn = false }, moved: () => audio?.sfx('menu'), turned: () => audio?.sfx('select') })
const { at: bookAt } = bookPage
/** Clickable hit targets over the Esc-menu top tab bar. */
const menuTabButtons = shallowRef<Array<{ id: MenuPage; label: string; active: boolean; style: BoxStyle }> | null>(null)
let bookArtWarmed = false
function warmBookArt() {
  if (bookArtWarmed) return
  bookArtWarmed = true
  const bump = () => { if (paused.value && menuPage.value === 'book') pausedDrawn = false }
  void loadDungeons().then(bump).catch(() => {})
  void import('./render/sideActors').then(sa => { sa.ensureSideActors(); bump() }).catch(() => {})
  void import('./render/iso/folkPack')
    .then(fp => Promise.all(['bosses-weights', 'bosses-frontier', 'frontier-foes', 'monsters-wild'].map(id => fp.ensureFolkPack(id))))
    .then(bump)
    .catch(() => {})
}
function sameBoxStyle(a: BoxStyle | null, b: BoxStyle | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height
}

function placeMenuTabs() {
  const tabs = renderer?.menuTabTargets() ?? null
  const prev = menuTabButtons.value
  if (!tabs) {
    if (prev !== null) menuTabButtons.value = null
    return
  }
  const next = tabs.map(t => ({ id: t.id, label: t.label, active: t.active, style: boxStyle(t.box) }))
  if (
    prev
    && prev.length === next.length
    && prev.every((p, i) => {
      const n = next[i]!
      return p.id === n.id && p.label === n.label && p.active === n.active && sameBoxStyle(p.style, n.style)
    })
  ) return
  menuTabButtons.value = next
}
function switchMenuTab(id: MenuPage) {
  if (!paused.value || menuPage.value === id) return
  openPage(id)
}
function menuTabPress(id: MenuPage, e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  switchMenuTab(id)
}

/** The strip comes or goes, and everything under the top edge moves with it. */
function toggleDev() {
  dev.toggle()
  resize()
  audio?.sfx('select')
}

// ---- the keys and the menu's KEYS page ------------------------------------------------

/** Counts changes to the keys, so the words that name them are made again: 0 on the server and at the first render here. */
const keysTick = ref(0)
/** The menu's keys by name, for the hover titles of the corner's buttons and what a screen reader is told. */
const keyNames = computed(() => (void keysTick.value, keyboardKeys().menu!))
const shortcut = (name: string) => name.replace(/ /g, '')
/** The KEYS page's cursor, its wait for a key and its buttons (`keysShell.ts`). */
const keysPage = createKeysShell({
  repaint: () => { pausedDrawn = false }, sfx: name => audio?.sfx(name), signedIn: () => signedIn,
  reducedMotion: () => reducedMotion.value, save: table => saveKeys(table, keysRemote),
})
const { at: keyButtons } = keysPage
// Whatever takes the page off the screen ends its wait for a key, in the same moment.
watch([paused, menuPage, confirmReset], () => { if (!paused.value || menuPage.value !== 'keys' || confirmReset.value) keysPage.leave() }, { flush: 'sync' })
// A touch: the deck has no KEYS page.
watch(touchUI, (touch) => { if (touch && menuPage.value === 'keys') { menuPage.value = 'items'; itemCursor = cursorStart(state.inv); pausedDrawn = false } }, { flush: 'sync' })
let keysStop: Array<() => void> = []

// ---- the corner ---------------------------------------------------------------------

/**
 * The corner (`render/corner.ts`): the chart in a frame that says the view, the Sun Prism, and where there is no
 * chart the stub. Everything on it is a function of the game and of the renderer's own turn, read once a frame after
 * the dress: the frame's shape follows `viewState().turn` (`turnAmount`), so it turns with the world, and a second press in the
 * middle of a turn takes it back in the same frame as the world. Its own few moments are kept here: a press, a tag
 * that stands 1.6 s, the steps of stepping away and back, the first visit's two lessons.
 */
const corner = ref<HTMLElement | null>(null)
const cornerCanvas = ref<HTMLCanvasElement | null>(null)
const turnBtn = ref<HTMLButtonElement | null>(null)
/** How many ways V and the Prism can turn: the round's views, and the rule alone where only that is left. */
const viewCount = computed(() => (void viewRound.value, Math.max(viewList().length, ruleBadge.value ? 2 : 0)))
/** The hero is on the way out of the map (a door, a cabinet): the canvas goes dark and hides its HUD. */
const leaving = ref(false)
/** A visit's first moments: nothing while the screen is dark, then up out of it with the first picture. */
const turnStage = ref<'night' | 'dawn' | 'up'>('night')
const turnWaiting = ref(false)
/** What a screen reader is told when the view changes, or a press of the Prism is refused. */
const turnSaid = ref('')
/** The Prism's button on the MAP page, and where the page last painted the Prism (null: nowhere). */
const pagePrism = ref<HTMLButtonElement | null>(null)
const pagePrismAt = shallowRef<BoxStyle | null>(null)
/** Where the hero is there is a chart (a charted map, not a cabinet's demo): the chart is the menu's button, else the stub is (the chip). */
const chartShown = ref(false)
const mapLabel = ref('Map')
/** The map allows one view only: what a press of the Prism says (null: it turns). */
const pinnedWords = ref<{ tag: string; said: string } | null>(null)
const sayView = (id: ViewId) => {
  const v = viewDef(id) ?? viewDef('classic')!
  return `${v.name.charAt(0)}${v.name.slice(1).toLowerCase()}${v.tag ? ` ${v.tag.toLowerCase()}` : ''}`
}
/** A room's chart covers the world (`Renderer.charted`): flat in every view. */
const onChart = ref(false)
const turnLabel = computed(() => (void viewRound.value, onChart.value
  ? 'View: the room on its chart, flat.'
  : pinnedWords.value
  ? `View: ${sayView(viewId.value)}. ${pinnedWords.value.said}.`
  : ruleBadge.value
    ? `View: ${sayView(viewId.value)}. ${sayRule(ruleBadge.value)} rule. Press for the ${sayRule(ruleBadge.value === 'iso' ? 'flat' : 'iso').toLowerCase()} rule.`
    : `View: ${sayView(viewId.value)}. Press for ${sayView(nextView(viewId.value))}.`))
const sayRule = (side: ViewSide) => (side === 'iso' ? 'Isometric' : '8-bit')
/** Where the three buttons and the canvas stand (`cornerLayout`), as styles; the chart's button shaped by its clip-path. */
type BoxStyle = Record<string, string>
const cornerAt = shallowRef<{ canvas: BoxStyle; map: BoxStyle; pause: BoxStyle; view: BoxStyle }>({ canvas: {}, map: {}, pause: {}, view: {} })
/** Compact look-picker pill (`LookPill.vue`) state: expands right under the minimap and auto-tucks cleanly. */
const lookOpen = ref(false)
const lookMapId = ref('')
const lookAnchor = shallowRef<LookPillAnchor>({ rightEdgePx: 0, topPx: 0, maxWidthPx: 240 })
const cornerTagShown = ref(false)
const LOOK_PICK_MS = 2400
const LOOK_KEY_MS = 1800
let lookTuckT: ReturnType<typeof setTimeout> | undefined
let suppressViewTag = false
const lookOptions = computed<LookOption[]>(() => {
  void viewRound.value
  void lookMapId.value
  return viewList().filter(v => allows(v.id)).map(v => ({ id: v.id, engine: v.engine, label: lookLabel(v) }))
})
const activeViewDef = computed(() => (void viewRound.value, viewDef(viewId.value) ?? viewDef('classic')!))
const activeLookEngine = computed<EngineId>(() => activeViewDef.value.engine)
const activeLookLabel = computed(() => lookLabel(activeViewDef.value))

function openLookPill(ms = LOOK_PICK_MS) {
  if (paused.value || panel.value !== null || talking.value || leaving.value) return
  lookOpen.value = true
  clearTimeout(lookTuckT)
  lookTuckT = setTimeout(() => { lookOpen.value = false }, ms)
}
function closeLookPill() {
  if (lookOpen.value) lookOpen.value = false
  clearTimeout(lookTuckT)
}
function onOutsideLookPointer(e: PointerEvent) {
  if (!lookOpen.value) return
  const el = e.target as HTMLElement | null
  if (el?.closest?.('.zelda-look, .zelda-turn-wrap')) return
  closeLookPill()
}
const DAWN_MS = 320
const WAIT_SHOWN_MS = 150
/** The first visit's lessons, once per browser: how far the player has come (a bit each), kept in this key. */
const LESSON_KEY = 'zelda.cornerLessons'
const LESSON = { chart: 1, gem: 2, menu: 4 } as const
/** Beside a keyboard: how to open the menu, said on the tag this long after the first picture is up, to a visitor who has not. */
const MENU_HINT = 'ESC: MENU'
const MENU_HINT_MS = 4000
/** The menu has been opened since the page loaded. */
let menuSeen = false
/** How long a lesson stands, and the pause before the next one. */
const LESSON_MS = 3600
const LESSON_GAP_MS = 1500
type HitBox = { x: number; y: number; w: number; h: number }
const boxEq = (a: HitBox | null, b: HitBox | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h)

const cn = {
  sig: '', unit: '', chrome: 1, firstAt: 0, el: null as HTMLCanvasElement | null,
  cssW: 0, cssH: 0,
  rawPlace: '',
  layIn: '',
  lay: null as ReturnType<typeof cornerLayout> | null,
  hit: null as ReturnType<typeof cornerTargets> | null,
  prevLayX: NaN, prevLayY: NaN, prevU: NaN, prevStep: -1, prevPaperStep: -1,
  prevClip: '' as string | null | undefined,
  prevPause: null as HitBox | null,
  prevView: null as HitBox | null,
  /** When the first picture stood whole (after its slow first paint, which `firstAt` comes before). */
  upAt: 0,
  /** The safe area's insets, CSS px (`safeInsets`, at each resize). */
  safe: { top: 0, right: 0 },
  press: null as 'chart' | 'gem' | null, pressAt: -1e9, byPointer: false,
  tag: '', tagAt: -1e9,
  /** The view at the last rest (null: no frame yet), and whether a turn has been seen since. */
  rest: null as ViewId | null, sawTurn: false, waitFrom: -1,
  /** Stepping away and back: since when, and from how far gone. */
  away: false, awayAt: -1e9, backAt: -1e9, backFrom: 0 as 0 | 1 | 2 | 3 | 4, level: 0 as 0 | 1 | 2 | 3 | 4,
  lessons: 0, lesson: null as 'chart' | 'gem' | null, lessonAt: 0, lessonDue: Infinity,
  // Scalar snapshot for zero-allocation unchanged-frame checks in `stepCorner`.
  sUDev: -1, sMapId: '', sMapVer: -1, sExplored: '', sHx: NaN, sHy: NaN, sHDir: '',
  sStep: -1, sPStep: -1, sBlink: -1, sSun: '', sNight: -1, sFlagsVer: -1,
  sSession: false, sDemo: false, sPressed: null as 'chart' | 'gem' | null,
  sFocus: null as 'chart' | 'gem' | null, sNudge: null as 'chart' | 'gem' | null,
  sTag: null as string | null, sAway: -1, sPinned: null as string | null,
  sGem: false, sReduced: false, sView: '', sRule: null as ViewSide | null,
}

function cornerTag(text: string, nowMs = performance.now()) {
  cn.tag = text
  cn.tagAt = nowMs
}

/**
 * A press of the Prism that cannot turn: it sinks a step and comes back, the tag says why for 1.6 s, the live region
 * says it, and the refusal's sound plays. The words of a map that allows one view (`oneViewWords`), or of a view whose
 * code did not arrive.
 */
function turnRefuse(tag: string = VIEW_NOT_LOADED, said = 'View not loaded') {
  closeLookPill()
  const now = performance.now()
  cn.press = 'gem'
  cn.pressAt = now
  cornerTag(tag, now)
  // (The live region is emptied first and the words set once the page shows it empty: a screen reader says a
  // second refusal too, where the same words set again would change nothing.)
  turnSaid.value = ''
  void nextTick(() => { turnSaid.value = said })
  audio?.sfx('error')
  // (The corner is away on the pause screen: its view button says it there.)
  if (paused.value && tag === STAND_CLEAR) {
    pausedWords.value = tag
    pausedDrawn = false
    clearTimeout(pausedWordsT)
    pausedWordsT = setTimeout(() => { pausedWords.value = null; pausedDrawn = false }, TAG_TIME * 1000)
  }
}

/** A lesson learnt, for good in this browser. */
function learn(what: keyof typeof LESSON) {
  if (cn.lesson === what) { cn.lesson = null; cn.lessonDue = performance.now() + LESSON_GAP_MS }
  if (cn.lessons & LESSON[what]) return
  cn.lessons |= LESSON[what]
  try { localStorage.setItem(LESSON_KEY, String(cn.lessons)) } catch { /* private mode: this visit only */ }
}

/** A pointer on the chart or the stub (or, for the gem, from `turnPress`): its press shows, and its lesson is learnt. False for a mouse's other buttons. */
function pressCorner(what: 'chart' | 'gem', e?: PointerEvent): boolean {
  if (e && e.pointerType === 'mouse' && e.button !== 0) return false
  cn.press = what
  cn.pressAt = performance.now()
  if (what === 'chart') learn('chart')
  return true
}

/**
 * Keyboard focus on a button of the corner, read from the page each frame: the painter rings what it opens in gold.
 * Read, never kept from focus and blur events, which do not come when a focused button is taken away (a door
 * walked through takes the chart's), hidden or disabled (the menu): the ring cannot outlive the focus. (A pointer
 * never focuses them.)
 */
function cornerFocus(): 'chart' | 'gem' | null {
  const el = document.activeElement
  if (!el || el === document.body || !el.matches('.zelda-chip:not(:disabled), .zelda-mini:not(:disabled), .zelda-turn:not(:disabled)')) return null
  try { if (!el.matches(':focus-visible')) return null } catch { /* an old browser: any focus */ }
  return el.matches('.zelda-turn') ? 'gem' : 'chart'
}

/** The corner's unit: one fine px of the canvas HUD, a whole number of device px and never under one CSS px. */
function cornerUnit(): { uDev: number; u: number } {
  const dpr = window.devicePixelRatio || 1
  const uDev = Math.max(Math.round((renderer?.fineUnit() ?? 1) * dpr), Math.ceil(dpr))
  return { uDev, u: uDev / dpr }
}

const px = (v: number) => `${+v.toFixed(3)}px`
const boxStyle = (b: { x: number; y: number; w: number; h: number } | null): BoxStyle => (b ? { left: px(b.x), top: px(b.y), width: px(b.w), height: px(b.h) } : {})

/** Each frame, after the dress: the corner as the game and the renderer's turn have it. Paints only when something changed. */
function stepCorner(nowMs: number) {
  if (!renderer) return
  const vs = renderer.viewState()
  if (vs.dark) { if (turnStage.value !== 'night') turnStage.value = 'night'; return }
  if (turnStage.value === 'night') { turnStage.value = 'dawn'; cn.firstAt = nowMs; cn.lessonDue = nowMs + 1200 }
  else if (turnStage.value === 'dawn' && nowMs - cn.firstAt > DAWN_MS) { turnStage.value = 'up'; cn.upAt = nowMs }
  const fine = renderer.fineUnit() > 0
  // What changes dress beside the canvas (the page's hint, the deck's pictures) fades out before the flip and in
  // after it, as the canvas HUD does. The corner wears one dress and does not.
  const chrome = fine && (dressWanted || dress16.value) && vs.turning && !vs.waiting ? Math.round(chromeAlpha(ease(vs.k)) * 50) / 50 : 1
  const host = canvas.value?.parentElement
  if (chrome !== cn.chrome) { cn.chrome = chrome; host?.style.setProperty('--zelda-chrome-a', String(chrome)) }
  const s = state
  if (s.map.id !== lookMapId.value) lookMapId.value = s.map.id
  const info = mapInfo(WORLD, s.map.id)
  const def = info.def
  const chart = hasChart(WORLD, s)
  if (chart !== chartShown.value) chartShown.value = chart
  const rawPlace = s.area || def.name || ''
  if (rawPlace !== cn.rawPlace) {
    cn.rawPlace = rawPlace
    const place = rawPlace.toLowerCase().replace(/(^|[\s-])(\S)/g, (_, a: string, b: string) => a + b.toUpperCase())
    const label = `Map: ${place}`
    if (label !== mapLabel.value) mapLabel.value = label
  }
  // Pinned exactly when the round holds a view to turn to, and only one this map allows (`pinName`); the painter
  // takes the same round, so its plate and these words never disagree.
  const round = viewList()
  // A room on its chart lies flat over whatever view drew the world: the frame is square, and no view is named.
  const flat = renderer.charted()
  if (flat !== onChart.value) onChart.value = flat
  const words = flat ? null : oneViewWords(def, round)
  if (words?.tag !== pinnedWords.value?.tag) pinnedWords.value = words
  const rule = info.hasViewBlocks && rulesAlone() ? s.view : null
  if (rule !== ruleBadge.value) ruleBadge.value = rule

  const waiting = vs.waiting || viewId.value !== viewShown
  if (!waiting) cn.waitFrom = -1
  else if (cn.waitFrom < 0) cn.waitFrom = nowMs
  // (A view that is here but paints its map first is waited for over a frame or three: too short to say so.)
  const busy = waiting && nowMs - cn.waitFrom >= WAIT_SHOWN_MS
  if (busy !== turnWaiting.value) turnWaiting.value = busy
  const away = paused.value || panel.value !== null || talking.value || leaving.value
  if (away && lookOpen.value) closeLookPill()
  const reduced = reducedMotion.value

  // Arriving: the tag names the view, once the turn has seated. A change made while the corner was away is taken in silence.
  if (vs.turning && !vs.waiting) cn.sawTurn = true
  if (!vs.turning && !waiting) {
    if (cn.rest !== null && cn.rest !== viewId.value) {
      if (!quietTurn) turnSaid.value = `${sayView(viewId.value)} view`
      if (!away && !quietTurn) {
        if (!suppressViewTag && !lookOpen.value) cornerTag(viewName(viewId.value), nowMs)
        if (cn.sawTurn) audio?.sfx('select')
      }
    }
    cn.rest = viewId.value
    cn.sawTurn = false
    quietTurn = false
    suppressViewTag = false
  } else if (cn.rest === null) cn.rest = ''

  // Stepping away in three dithers and back in three (at once with reduced motion).
  if (away !== cn.away) {
    cn.away = away
    if (away) cn.awayAt = nowMs
    else { cn.backAt = nowMs; cn.backFrom = cn.level }
  }
  cn.level = away ? awayStep(nowMs - cn.awayAt, reduced) : backStep(nowMs - cn.backAt, cn.backFrom, reduced)

  // The first visit's lessons, on touch only (they say TAP): the chart first, a moment after the first picture where
  // there is one; the Prism the first time the hero stands where it turns.
  const keys = !touchUI.value
  if (cn.lesson && (away || keys)) { cn.lesson = null; cn.lessonDue = nowMs + 1200 }
  else if (cn.lesson && nowMs - cn.lessonAt > LESSON_MS) learn(cn.lesson)
  else if (!cn.lesson && !keys && !away && !vs.turning && !waiting && nowMs >= cn.lessonDue && nowMs - cn.tagAt > TAG_TIME * 1000) {
    const next = chart && !(cn.lessons & LESSON.chart) ? 'chart' : viewCount.value > 1 && !words && !(cn.lessons & LESSON.gem) ? 'gem' : null
    if (next) { cn.lesson = next; cn.lessonAt = nowMs }
  }
  // A keyboard's one line, learnt when it has been shown.
  if (keys && !away && !menuSeen && !(cn.lessons & LESSON.menu) && phase.value === 'play' && !cn.lesson && !vs.turning && !waiting && turnStage.value === 'up' && nowMs - cn.upAt >= MENU_HINT_MS && nowMs - cn.tagAt > TAG_TIME * 1000) {
    cornerTag(MENU_HINT, nowMs)
    learn('menu')
  }

  // The unit, the one writer of it: the Escape pill below the corner reads it too.
  const { uDev, u } = cornerUnit()
  const unit = px(u)
  if (unit !== cn.unit) { cn.unit = unit; host?.style.setProperty('--zelda-corner-u', unit) }
  const cv = cornerCanvas.value
  if (!cv || !canvas.value) return
  if (cv !== cn.el) { cn.el = cv; cn.sUDev = -1; cn.layIn = ''; cn.prevLayX = NaN }
  const tagOn = nowMs - cn.tagAt < TAG_TIME * 1000
  const st: CornerState = {
    e: flat ? 0 : turnAmount(vs.turn),
    paper: flat ? 0 : vs.paper,
    flat,
    time: nowMs / 1000,
    reduced,
    pressed: nowMs - cn.pressAt < PRESS_TIME * 1000 ? cn.press : null,
    focus: cornerFocus(),
    nudge: lookOpen.value ? null : cn.lesson,
    tag: lookOpen.value ? null : busy ? viewName(viewId.value) : tagOn ? cn.tag : null,
    rule,
    away: cn.level,
    round,
  }
  const hasCanvasTag = !!st.tag || !!st.nudge
  if (hasCanvasTag !== cornerTagShown.value) cornerTagShown.value = hasCanvasTag
  const shape = cornerShape(WORLD, s, st)
  const cw = cn.cssW || canvas.value.clientWidth
  const ch = cn.cssH || canvas.value.clientHeight
  const step = turnStep(shape.e)
  const pStep = step === 0 ? paperStep(shape.paper) : 0
  const layIn = `${cw}|${ch}|${u}|${cn.safe.top}|${cn.safe.right}|${+shape.chart}|${step}|${pStep}|${shape.pinned ?? ''}|${+(shape.gem !== false)}|${shape.tag ?? ''}`
  if (layIn !== cn.layIn || !cn.lay || !cn.hit) {
    cn.layIn = layIn
    cn.lay = cornerLayout(cw, ch, u, shape, cn.safe)
    cn.hit = cornerTargets(cn.lay)
    const anchor = lookPillAnchor(cn.lay, cw)
    if (
      anchor.rightEdgePx !== lookAnchor.value.rightEdgePx
      || anchor.topPx !== lookAnchor.value.topPx
      || anchor.maxWidthPx !== lookAnchor.value.maxWidthPx
    ) {
      lookAnchor.value = anchor
    }
  }
  const lay = cn.lay
  const hit = cn.hit
  if (
    lay.canvas.x !== cn.prevLayX
    || lay.canvas.y !== cn.prevLayY
    || u !== cn.prevU
    || lay.step !== cn.prevStep
    || lay.paperStep !== cn.prevPaperStep
    || hit.clip !== cn.prevClip
    || !boxEq(hit.pause, cn.prevPause)
    || !boxEq(hit.view, cn.prevView)
  ) {
    cn.prevLayX = lay.canvas.x
    cn.prevLayY = lay.canvas.y
    cn.prevU = u
    cn.prevStep = lay.step
    cn.prevPaperStep = lay.paperStep
    cn.prevClip = hit.clip
    cn.prevPause = hit.pause
    cn.prevView = hit.view
    cornerAt.value = {
      canvas: boxStyle(lay.canvas),
      map: { ...boxStyle(hit.map), ...(hit.clip ? { clipPath: hit.clip } : {}) },
      pause: boxStyle(hit.pause),
      view: boxStyle(hit.view),
    }
  }
  const blink = reduced ? 0 : Math.floor(nowMs / 400) % 2
  const hx = Math.floor(s.hero.x)
  const hy = Math.floor(s.hero.y)
  const explored = s.explored?.[s.map.id] ?? ''
  const sun = sunPhase(s.daytime)
  const night = chartNight(WORLD, s)
  const flagsVer = s.flagsVersion ?? 0
  const demo = !!s.demo
  const gem = !!shape.gem
  if (
    uDev === cn.sUDev
    && s.map.id === cn.sMapId
    && s.map.version === cn.sMapVer
    && explored === cn.sExplored
    && hx === cn.sHx
    && hy === cn.sHy
    && s.hero.dir === cn.sHDir
    && lay.step === cn.sStep
    && lay.paperStep === cn.sPStep
    && blink === cn.sBlink
    && sun === cn.sSun
    && night === cn.sNight
    && flagsVer === cn.sFlagsVer
    && s.session === cn.sSession
    && demo === cn.sDemo
    && st.pressed === cn.sPressed
    && st.focus === cn.sFocus
    && st.nudge === cn.sNudge
    && st.tag === cn.sTag
    && st.away === cn.sAway
    && shape.pinned === cn.sPinned
    && gem === cn.sGem
    && reduced === cn.sReduced
    && s.view === cn.sView
    && rule === cn.sRule
  ) return
  cn.sUDev = uDev
  cn.sMapId = s.map.id
  cn.sMapVer = s.map.version
  cn.sExplored = explored
  cn.sHx = hx
  cn.sHy = hy
  cn.sHDir = s.hero.dir
  cn.sStep = lay.step
  cn.sPStep = lay.paperStep
  cn.sBlink = blink
  cn.sSun = sun
  cn.sNight = night
  cn.sFlagsVer = flagsVer
  cn.sSession = s.session
  cn.sDemo = demo
  cn.sPressed = st.pressed ?? null
  cn.sFocus = st.focus ?? null
  cn.sNudge = st.nudge ?? null
  cn.sTag = st.tag ?? null
  cn.sAway = st.away ?? 0
  cn.sPinned = shape.pinned
  cn.sGem = gem
  cn.sReduced = reduced
  cn.sView = s.view
  cn.sRule = rule
  const w = CORNER_W * 2 * uDev
  const h = CORNER_H * 2 * uDev
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
  const g = cv.getContext('2d')!
  g.setTransform(2 * uDev, 0, 0, 2 * uDev, 0, 0)
  g.imageSmoothingEnabled = false
  paintCorner(g, WORLD, s, st)
}

/**
 * A press turns the view, as V does. The button never keeps the keyboard: a pointer press does not focus it, and
 * when it has been reached by Tab it owns Enter, Space and Tab only (`data-game-keys` in input.ts gives every
 * other key back to the game, and blurs it).
 */
function turnPress(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  cn.byPointer = true
  pressCorner('gem')
  try { turnBtn.value?.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
  toggleLook()
  turnBtn.value?.blur()
}
function turnRelease() {
  // The click that follows a press is its own echo; a release off the button has none.
  setTimeout(() => { cn.byPointer = false }, 0)
}
/** Enter or Space on the focused button, or a screen reader's own press. */
function turnClick() {
  if (cn.byPointer) { cn.byPointer = false; return }
  pressCorner('gem')
  toggleLook()
}
function turnKey(e: KeyboardEvent) {
  if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault()
}

/** A pointer on the MAP page's Prism: the view turns, or the corner's refusal is said (`cycleView`). (The click that follows a pointer is not a second press.) */
function pagePrismPress(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  cycleView()
}

/** After a paused frame: the button goes where the Prism was painted. */
function placePagePrism() {
  const b = renderer?.pagePrism() ?? null
  const at = b ? boxStyle(b) : null
  if (!sameBoxStyle(at, pagePrismAt.value)) pagePrismAt.value = at
}

/** The keyboard's focus is on the page's Prism: read from the page each frame, as the corner reads its own (`cornerFocus`). */
function pagePrismFocused(): boolean {
  const el = pagePrism.value
  if (!el || document.activeElement !== el) return false
  try { return el.matches(':focus-visible') } catch { return true }
}

// ---- the menu's ITEMS page ---------------------------------------------------------

/** The cell the page's cursor stands on; it starts on the thing in hand each time the page comes up. */
let itemCursor = 0
/** The buttons over the page's cells, placed where it was last painted. */
const itemCells = shallowRef<Array<{ style: BoxStyle; name: string; owned: boolean; held: boolean }> | null>(null)
/** A press that takes (ITEMS) or goes on (the ending): A's keys, and Enter. */
const takes = (code: string) => code === 'Enter' || code === 'NumpadEnter' || codesOf('a').has(code)

/** The page's own keys: the arrows and the walk keys move over the grid, A's keys put what is under the cursor on B. */
function itemsKey(e: KeyboardEvent): boolean {
  const step = stepOf(e.code)
  if (!step && !takes(e.code)) return false
  e.preventDefault()
  if (e.repeat) return true
  if (step) moveItemCursor(moveCursor(itemCursor, step[0], step[1]))
  else takeItem(itemCursor)
  return true
}

function moveItemCursor(at: number) {
  if (at === itemCursor) return
  itemCursor = at
  pausedDrawn = false
}

/** Puts the thing in cell `at` on B and the cursor on it; an empty socket does nothing. */
function takeItem(at: number) {
  if (!pickCell(state.inv, at)) return
  itemCursor = at
  pausedDrawn = false
  syncDeck()
  audio?.sfx('select')
}

/** A pointer on a cell's button. (The click that follows a pointer is not a second press.) */
function itemPress(at: number, e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  takeItem(at)
}

/** After a paused frame: the buttons go where the cells were painted. */
function placeItemCells() {
  const at = renderer?.itemCells() ?? null
  const prev = itemCells.value
  if (!at) {
    if (prev !== null) itemCells.value = null
    return
  }
  const cells = sockets(state.inv)
  const next = at.map((b, i) => ({ style: boxStyle(b), name: cells[i]!.name || 'Empty socket', owned: !!cells[i]!.id, held: cells[i]!.held }))
  if (
    prev
    && prev.length === next.length
    && prev.every((p, i) => {
      const n = next[i]!
      return p.name === n.name && p.owned === n.owned && p.held === n.held && sameBoxStyle(p.style, n.style)
    })
  ) return
  itemCells.value = next
}

/** Ending, pause-screen and pause keys (`menuCommand`, bindings.ts); the game keys are input.ts's. */
function shellKey(e: KeyboardEvent): boolean {
  if (ended()) {
    if (takes(e.code) && !e.repeat) { e.preventDefault(); keepExploring() }
    return true
  }
  if (paused.value && menuPage.value === 'items' && !confirmReset.value && itemsKey(e)) return true
  if (paused.value && menuPage.value === 'book' && !confirmReset.value && bookPage.key(e)) return true
  if (paused.value && menuPage.value === 'log' && !confirmReset.value && logPage.key(e)) return true
  if (paused.value && menuPage.value === 'keys' && !confirmReset.value && keysPage.key(e)) return true
  // Backspace backs out of lines that lead somewhere, like B.
  if (e.code === 'Backspace' && !paused.value && backsOut()) { e.preventDefault(); if (!e.repeat) input.pressB(); return true }
  const command = menuCommand(e.code, { paused: paused.value, confirmReset: confirmReset.value, touch: touchUI.value })
  if (command) {
    // (The question's answers and the menu's switches take one press: a repeat is nobody's.)
    const once = command === 'yes' || command === 'no' || command === 'town' || command === 'sound'
    if (once && e.repeat) return false
    e.preventDefault()
    if (!e.repeat) runCommand(command)
    return true
  }
  // Nothing to swap, or the world standing still: Tab keeps its job (the MAP page's Prism, the page's link index).
  // (Nor on a side map, where B is the jump.)
  if (e.code === 'Tab' && sideRoom.value) return true
  if (e.code === 'Tab' && (paused.value || !hasItem.value)) return true
  return false
}

function runCommand(command: MenuCommand) {
  if (command === 'yes') resetRun()
  else if (command === 'no') cancelReset()
  else if (command === 'town') toTown()
  else if (command === 'sound') toggleSound()
  else if (command === 'view') cycleView()
  else if (command === 'pagePrev') openPage(pageBeside(-1))
  else if (command === 'pageNext') openPage(pageBeside(1))
  else openPage(command)
}

/** The open lines lead out of the world (a cabinet, a door out, the NEW GAME machine): B, Backspace and an Escape tap back out. */
function backsOut() {
  const after = state.dialog?.after
  return state.mode === 'dialog' && !!(after?.exit || after?.startOver)
}

let aPadPtr: number | null = null
let bPadPtr: number | null = null
function pressA(e?: PointerEvent) {
  if (e) {
    if (aPadPtr !== null && aPadPtr !== e.pointerId) return
    aPadPtr = e.pointerId
    try { (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId) } catch { /* pointer gone */ }
  }
  input.pressA()
}
function releaseA(e?: PointerEvent) {
  if (e && aPadPtr !== null && e.pointerId !== aPadPtr) return
  aPadPtr = null
  input.releaseA()
}
function pressB(e?: PointerEvent) {
  if (e) {
    if (bPadPtr !== null && bPadPtr !== e.pointerId) return
    bPadPtr = e.pointerId
    try { (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId) } catch { /* pointer gone */ }
  }
  input.pressB()
}
function releaseB(e?: PointerEvent) {
  if (e && bPadPtr !== null && e.pointerId !== bPadPtr) return
  bPadPtr = null
  input.releaseB()
}
function pressRoll() { input.pressRoll() }
/** Tap cycles B-items forward; a 350 ms long-press cycles backward (`cycleBack`). */
const SWAP_HOLD_MS = 350
let swapPadPtr: number | null = null
let swapHoldT: ReturnType<typeof setTimeout> | undefined
let swapHeld = false
function pressSwap(e?: PointerEvent) {
  if (e) {
    if (swapPadPtr !== null && swapPadPtr !== e.pointerId) return
    swapPadPtr = e.pointerId
    try { (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId) } catch { /* pointer gone */ }
  }
  clearTimeout(swapHoldT)
  swapHeld = false
  swapHoldT = setTimeout(() => { swapHoldT = undefined; swapHeld = true; input.cycle(true) }, SWAP_HOLD_MS)
}
function releaseSwap(e?: PointerEvent) {
  if (e && swapPadPtr !== null && e.pointerId !== swapPadPtr) return
  const wasHeld = swapHeld
  cancelSwap()
  if (!wasHeld) input.cycle()
}
function cancelSwap(e?: PointerEvent) {
  if (e && swapPadPtr !== null && e.pointerId !== swapPadPtr) return
  clearTimeout(swapHoldT)
  swapHoldT = undefined
  swapPadPtr = null
  swapHeld = false
}

// ---- where to start -------------------------------------------------------------

function readReturn(): Spot | null {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY)
    if (!raw) return null
    const r = JSON.parse(raw) as { map?: unknown; entry?: unknown } | null
    return r && typeof r === 'object' ? worldStartingAt(r.map, r.entry)?.start ?? null : null
  } catch { return null }
}

function writeReturn(map: string, entry: string) {
  try { sessionStorage.setItem(RETURN_KEY, JSON.stringify({ map, entry })) } catch { /* private mode: start at the plaza next time */ }
}

/** Whether this tab was out in the frontier when it last saved (or began). */
function readOut(): boolean {
  try { return sessionStorage.getItem(OUT_KEY) === '1' } catch { return false }
}

/** Keeps OUT_KEY in step with the continue point. */
function writeOut(s: GameState) {
  try {
    if (awayMap(WORLD, s.entry.map, s.entry.entry)) sessionStorage.setItem(OUT_KEY, '1')
    else sessionStorage.removeItem(OUT_KEY)
  } catch { /* private mode: a reload starts on the plaza */ }
}

/** Back on the plaza on purpose (to town, start over, a new quest): a reload stays there too. */
function clearReturn() {
  try { sessionStorage.removeItem(RETURN_KEY) } catch { /* ignore */ }
}

/** A new state at `at` (null: the save's own continue point) from `save` (items, hearts, flags, play time); the bits are the wallet's. */
function begin(save: SaveData | null, at: Spot | null, banner = false) {
  booting = false
  loadedSave = save
  pendingPull = null
  // The rule in force goes over to the new state (it stands on its entry, floor in both views).
  const side = state.view
  state = createGame(WORLD, { save, at, seed: Date.now() >>> 0, session: signedIn })
  turnRule(side)
  writeOut(state)
  // Before the prism only in development: out there it would empty the woods at noon for anyone.
  if (askedHour !== null && (import.meta.dev || state.inv.prism)) setDaytime(WORLD, state, askedHour)
  purse.adopt(state.inv, state.flags)
  input.clear()
  paused.value = false
  confirmReset.value = false
  panel.value = null
  hitStopMs = 0
  lowHpT = 0
  stuckT = 0
  leavingUrl = false
  ui.banner = banner ? { text: state.area, t: 0 } : null
  bannerArea = state.area
  if (unlocked) audio?.pause(false)
  syncDeck()
  aPad.reset()
  aShows.value = 'blade'
  playTrack(trackFor(state))
  setPhase('play')
  lastT = 0
}

/** The profile had a newer save than this browser: rebuild on it, keeping the hero where they stand. */
function applyPull(save: SaveData | null) {
  const old = state
  begin(save, old.entry)
  if (state.map.id === old.map.id && state.zoneIndex === old.zoneIndex) {
    const h = state.hero
    h.x = old.hero.x
    h.y = old.hero.y
    h.dir = old.hero.dir
    h.safe = { ...old.hero.safe }
    h.auto = null
  }
}

function sameSave(a: SaveData | null, b: SaveData | null): boolean {
  const key = (s: SaveData | null) => (s ? JSON.stringify({ ...s, savedAt: 0 }) : 'null')
  return key(a) === key(b)
}

async function syncProfile() {
  const pulled = await syncWithProfile(profileSave, () => ownsSave || !alive)
  if (pulled && alive && !ownsSave && !sameSave(pulled.save, loadedSave)) pendingPull = pulled
}

// ---- phases, saves --------------------------------------------------------------

function setPhase(p: ShownPhase) {
  if (phase.value !== p) {
    phase.value = p
    emit('phase', p)
  }
  resize()
}

/** Saves here and on the player's profile (the first save creates the player) — once the hero has the blade. */
function persist() {
  // (Waiting for a dungeon, `state` is not the player's run yet.)
  if (booting) return
  writeOut(state)
  if (!state.inv.sword) return
  const save = toSave(state)
  if (!save) return
  save.savedAt = Date.now()
  writeLocalSave(save)
  profileSave.push({ data: save, savedAt: save.savedAt })
  ownsSave = true
  pendingPull = null
}

/** Drops the save here and, if this browser has a player, on the profile. */
function dropSave(extra: { best?: number, won?: boolean } = {}) {
  const had = readLocalSave() !== null
  const at = Date.now()
  clearLocalSave(at)
  if (extra.won || (had && profileSave.hasPlayer())) profileSave.push({ data: null, savedAt: at, ...extra })
  ownsSave = true
  pendingPull = null
}

function syncDeck() {
  const pad = itemIconName(state)
  if (pad !== padItem.value) padItem.value = pad
  const sel = state.inv.selected
  const rest = state.map.side ? 1 : Math.floor((isArt(sel) ? artRest(state, sel) : sel === 'magnet' ? magnetRest(state) : 1) * 20) / 20
  if (rest !== padRest.value) padRest.value = rest
  const item = hasUseItem(state)
  if (item !== hasItem.value) hasItem.value = item
  if (!!state.map.side !== sideRoom.value) { sideRoom.value = !!state.map.side; releaseB(); cancelSwap(); syncDress() }
  if (state.inv.sword !== hasSword.value) {
    hasSword.value = state.inv.sword
    if (hasSword.value && !rollIcon.value) rollIcon.value = rollIconUrl()
  }
  if (leaving.value !== (state.mode === 'exit')) leaving.value = state.mode === 'exit'
  if (talking.value !== (state.mode === 'dialog')) {
    talking.value = state.mode === 'dialog'
    // The floating A (and B, swap) unmount under the finger; their pointerup never comes.
    if (talking.value) { releaseA(); releaseB(); cancelSwap() }
  }
}

/** Where the engine's `exit` leads. The save is written first; the component unmounts on the way out. */
function leave(id: string, to: ExitTarget) {
  persist()
  input.clear()
  // Nothing in the world leads `home` any more; if something does, it is the plaza.
  // `reset` and `panel` never get here (the engine turns them into `startOver` and `panel`).
  if ('home' in to || 'reset' in to || 'panel' in to) { begin(toSave(state), WORLD.start, true); return }
  writeReturn(state.map.id, id)
  if ('theme' in to) launch(to.theme)
  // Installed, a game on another address stays on this page, in a frame: no browser bar over it.
  else if (enterFrame(id)) return
  else { leavingUrl = true; window.location.assign(to.url) }
}

/** The visitor is (or is no longer) logged in: the VIP hall's rope goes down or up. */
function applySession(on: boolean) {
  const first = on && !signedIn
  signedIn = on
  setSession(WORLD, state, on)
  // (The KEYS page says whether the browser is signed in.)
  pausedDrawn = false
  // Signed in through the console just now: link the profile, then bring its save and its keys in.
  if (first && !linkedUser) void checkSession().then(() => { void syncProfile(); void syncKeys(keysRemote) })
}

/** Asks auth.phareim.no who this browser is. Offline counts as nobody, and leaves the rope as it was. */
async function checkSession() {
  const s = await fetchSession()
  const needLink = s.state === 'in' && linkedUser !== s.user.id
  if (needLink) linkedUser = s.user.id // before applySession, which links a first sign-in itself
  if (alive && s.state !== 'offline') applySession(s.state === 'in')
  // Signed in: this browser plays as the account from here on. Another account's local copies are gone then, and
  // the page starts again on a clean slate.
  if (alive && needLink && s.state === 'in' && (await linkAccount(s.user)) === 'switched') window.location.reload()
}

/** The login console, the NEW LOOK stall or the newsstand was used: open its panel over the still world. */
function openPanel(id: string, p: PanelId) {
  if (phase.value !== 'play' || paused.value) return
  // The viewfinder on the square opens nothing: it turns the world to its next view.
  if (p === 'view') { cycleView(); return }
  panelExit = id
  panel.value = p
  slowT = 0
  input.clear()
  audio?.sfx('menu')
}

function closePanel() {
  if (!panel.value) return
  panel.value = null
  input.clear()
  audio?.sfx('menu')
}

/** LOG IN / CREATE ACCOUNT: save, come back in front of the console, and load the auth page. */
function leaveForPanel(url: string) {
  persist()
  input.clear()
  if (panelExit) writeReturn(state.map.id, panelExit)
  // Closed first, so a return through the page cache finds the town, not a stale panel.
  panel.value = null
  window.location.assign(url)
}

/** An exit that did not navigate: step back out in front of it, carrying everything. */
function comeBack() {
  begin(toSave(state), readReturn() ?? WORLD.start)
}

function trackFor(s: GameState): TrackId {
  const def = mapInfo(WORLD, s.map.id).def
  if (def.areas) {
    const h = s.hero
    const a = def.areas.find(r => h.x >= r.x && h.x < r.x + r.w && h.y >= r.y && h.y < r.y + r.h)
    return a?.track ?? def.track
  }
  if (def.cell) {
    const cols = Math.ceil(def.rows[0]!.length / def.cell.w)
    const key = `${s.zoneIndex % cols},${Math.floor(s.zoneIndex / cols)}`
    const room = def.cells?.[key]
    return (room?.calm && s.flags[room.calm] ? undefined : room?.track) ?? def.track
  }
  return def.track
}

// ---- audio ---------------------------------------------------------------------------

function playTrack(t: TrackId | null) {
  if (t === track) return
  track = t
  if (unlocked) audio?.music(t)
}

/** Browsers keep audio asleep until a key or tap; the first one wakes it and starts the music. */
function onFirstGesture() {
  if (unlocked) return
  unlocked = true
  audio?.unlock()
  sound.unlock()
  audio?.music(track)
  window.removeEventListener('keydown', onFirstGesture, true)
  window.removeEventListener('pointerdown', onFirstGesture, true)
}

// ---- pause menu -------------------------------------------------------------------

/** An Escape tap: backs out of a cabinet's (or any exit's) lines, else pauses. */
function escTap() {
  if (phase.value === 'play' && !paused.value && backsOut()) { input.pressB(); return }
  togglePause()
}

/**
 * P, M, the pause chip, the chart in the corner: the menu on that page. The key of the page already open closes the menu;
 * the other one turns the page.
 */
function openPage(page: MenuPage) {
  if (phase.value !== 'play') return
  if (confirmReset.value) { cancelReset(); return }
  if (!paused.value) { togglePause(page); return }
  if (menuPage.value === page) { togglePause(); return }
  menuPage.value = page
  if (page === 'items') itemCursor = cursorStart(state.inv)
  if (page === 'book') { bookPage.open(); warmBookArt() }
  if (page === 'log') logPage.open()
  if (page === 'keys') keysPage.open()
  pausedDrawn = false
  audio?.sfx('select')
}

/** Stops the world on the menu's `page`, or sets it going again. */
function togglePause(page: MenuPage = 'items') {
  if (phase.value !== 'play') return
  // P or an Escape tap while asking "start over?" means no.
  if (confirmReset.value) { cancelReset(); return }
  if (!paused.value) { menuPage.value = page; itemCursor = cursorStart(state.inv); bookPage.open(); logPage.open(); keysPage.open(); menuSeen = true; if (page === 'book') warmBookArt() }
  paused.value = !paused.value
  // (A pause is no stillness: THE LENS's clock starts again.)
  delete state.lens
  pausedDrawn = false
  slowT = 0
  input.clear()
  audio?.sfx('menu')
  audio?.pause(paused.value)
}

/** Pause menu: game sound on or off (the watcher on `sound.muted` tells the audio module). */
function toggleSound() {
  sound.toggleMute()
  pausedDrawn = false
}

/** The NEW GAME machine's lines closed: stop the world and ask. */
function askReset() {
  if (phase.value !== 'play') return
  paused.value = true
  confirmReset.value = true
  askedAt = performance.now()
  input.clear()
  audio?.pause(true)
}

/** No: back to the world, standing at the machine. */
function cancelReset() {
  confirmReset.value = false
  paused.value = false
  input.clear()
  audio?.sfx('menu')
  audio?.pause(false)
}

/** Throws the run away — here and on the profile — and begins again on the plaza. Best time stays. */
function resetRun() {
  if (phase.value !== 'play' || !confirmReset.value || performance.now() - askedAt < RESET_GRACE_MS) return
  dropSave()
  clearReturn()
  begin(null, WORLD.start, true)
}

/** Save and quit, LTTP style: back on the plaza with everything the hero carries, hearts full. */
function toTown() {
  if (phase.value !== 'play') return
  persist()
  clearReturn()
  begin(toSave(state), WORLD.start, true)
}

function finishWon() {
  // The run is kept: the world stays, the prism in hand. Starting over is the player's call (pause menu).
  const save = toSave(state)
  if (save) {
    save.savedAt = Date.now()
    writeLocalSave(save)
    profileSave.push({ data: save, savedAt: save.savedAt, best: state.elapsed, won: true })
    ownsSave = true
    pendingPull = null
  }
  input.clear()
  playTrack('ending')
  const prev = readLocalBest()
  const best = prev === null || state.elapsed < prev ? state.elapsed : prev
  if (best !== prev) writeLocalBest(best)
  wonAt = performance.now()
  setPhase('won')
  emit('result', { elapsed: state.elapsed, best })
}

/**
 * The second ending (the Supply Room): the run is saved as any save is, with no best time and no clear of the quest
 * (those are the first ending's, `finishWon`), and the page shows its own panel.
 */
function finishEnd2() {
  const save = toSave(state)
  if (save) {
    save.savedAt = Date.now()
    writeLocalSave(save)
    profileSave.push({ data: save, savedAt: save.savedAt })
    ownsSave = true
    pendingPull = null
  }
  input.clear()
  playTrack('ending')
  wonAt = performance.now()
  setPhase('end2')
  emit('end2', { elapsed: state.elapsed })
}

/** An ending's panel is up: the world holds still under it. */
function ended() {
  return phase.value === 'won' || phase.value === 'end2'
}

/** From an ending: back into the world, where the prism was taken, or into the machine's quiet hall. */
function keepExploring() {
  if (!ended() || performance.now() - wonAt < WON_GRACE_MS) return
  if (phase.value === 'end2') resumeAfterEnd2(state)
  else resumeAfterWin(state)
  input.clear()
  setPhase('play')
  track = null
  playTrack(trackFor(state))
}

// ---- events → sound, save, banner ----------------------------------------------

const BIG_FOES = BIG

const SFX: Partial<Record<GameEvent['type'], SfxName>> = {
  roll: 'roll', clank: 'clank', hurt: 'hurt', shock: 'shock',
  cut: 'cut', shatter: 'shatter', lift: 'lift', throw: 'throw', unlock: 'unlock', gate: 'gate',
  choose: 'select', back: 'menu',
  plate: 'plate', crystal: 'crystal', push: 'push', bombPlace: 'bombPlace', boom: 'boom', disc: 'disc',
  discHit: 'discHit', fall: 'fall', reflect: 'reflect', warp: 'stairs', text: 'text', talk: 'select',
  error: 'error', cycle: 'select', died: 'die', bossPhase: 'bossRoar',
  hook: 'hook', hookHit: 'hookHit', pull: 'pull', psi: 'psi', glyph: 'glyph', lever: 'lever', land: 'land',
  gust: 'gust', bark: 'bark', tube: 'tube',
  jump: 'hop',
  slip: 'slip',
  echo: 'echo', echoCut: 'echoCut', restock: 'plate', lamp: 'lamp',
  refuse: 'refuse',
  latch: 'echoCut', fizzle: 'clank', iron: 'clank',
  stomp: 'stomp',
  toss: 'throw', adore: 'heart',
  lens: 'lens', puff: 'cut',
  honk: 'honk',
  roar: 'bossRoar',
  slam: 'boom',
  duck: 'squeak', still: 'hush',
}

function handleEvents(events: GameEvent[]) {
  const a = audio
  let save = false
  for (const e of events) {
    const name = SFX[e.type]
    if (name) a?.sfx(name)
    switch (e.type) {
      // The chain's hits climb a step, and the finisher swings heavy; delayed hit 3 cleaves, parry riposte rings.
      case 'swing': a?.sfx(e.riposte ? 'riposte' : e.cleave ? 'cleave' : e.n === 1 ? 'sword2' : e.n === 2 ? 'swordHeavy' : 'sword'); break
      case 'spin': a?.sfx(e.super ? 'superWhirl' : 'spin'); break
      case 'charged': a?.sfx(e.super ? 'riposte' : 'charge'); break
      case 'cleaveRing': a?.sfx('hitHeavy'); break
      case 'resonance': a?.sfx('resonance'); break
      case 'recited': a?.sfx(e.move === 'C' ? 'sword' : e.move === 'S' ? 'spin' : e.move === 'R' ? 'roll' : 'land'); break
      // The acrobatics and the hop (`engine/moves.ts`).
      case 'air': a?.sfx(e.kind === 'lance' ? 'lance' : e.kind === 'comet' ? 'comet' : e.kind === 'tempest' ? 'spin' : e.kind === 'hop' ? 'hop' : 'flip'); break
      case 'touchdown': if (e.heavy) a?.sfx('swordHeavy'); else a?.sfx('land'); break
      case 'move': if (e.mastered) { a?.jingle('secret'); save = true } else if (e.first) save = true; break
      case 'hit': if (e.kind === 'sycophant' && !e.killed) a?.sfx('bossRoar'); a?.sfx(BIG_FOES.has(e.kind) ? 'bossHit' : e.killed ? 'kill' : e.crit ? 'bossHit' : e.heavy ? 'hitHeavy' : 'hit'); break
      case 'kill': if (e.first) save = true; break
      case 'join': a?.jingle('friend'); save = true; break
      case 'wait': save = true; break
      case 'lever': save = true; break
      case 'collect': a?.sfx(e.kind === 'heart' ? 'heart' : e.kind === 'key' ? 'key' : 'coin'); break
      case 'chest': a?.sfx('chest'); break
      case 'itemGet':
        a?.jingle(e.item === 'prism' ? 'fanfare' : e.item === 'heartPiece' || e.item === 'heartContainer' || isWeight(e.item) ? 'heartPiece' : 'item')
        save = true
        break
      case 'secret': a?.jingle('secret'); save = true; break
      // The examination: a pane that gave marks or took them, and a round's stamp (the flags are saved with it).
      case 'pad': a?.sfx(e.ok ? 'coin' : 'error'); break
      case 'stamp': a?.sfx(e.passed ? 'chest' : 'error'); save = true; break
      case 'pan': a?.sfx('coin'); save = true; break
      // The Maximizer: a Weight's chime, a station's plate, a clip's click; a mark is a part begun or a round cut.
      case 'clip': if (e.what === 'mark') save = true; else a?.sfx(e.what === 'weight' ? 'coin' : e.what === 'station' ? 'plate' : 'clip'); break
      case 'shoot': a?.sfx(e.kind === 'laser' ? 'laser' : 'pellet'); break
      case 'buy': if (!e.ok) a?.sfx('error'); break
      case 'bath': if (e.phase === 'begin') a?.sfx('bath'); else if (e.phase === 'robeOff') a?.sfx('cut'); save = save || e.phase === 'arrive'; break
      case 'bossDown': a?.sfx('bossDie'); a?.jingle('fanfare'); save = true; break
      // The Sycophant's fake ending, never the real one: the music stops for the beat (the fanfare, no ending track),
      // comes back while the banner hangs, and the boss's stops for good at the fall.
      case 'theEnd':
        if (e.phase === 'begin') { track = null; a?.hush(); a?.jingle('fanfare') }
        else if (e.phase === 'torn') { a?.sfx('shatter'); a?.sfx('cut') }
        else playTrack(trackFor(state))
        break
      case 'unlock': case 'gate': save = true; break
      case 'enter':
        save = true
        if (e.area !== bannerArea) ui.banner = { text: e.area, t: 0 }
        bannerArea = e.area
        playTrack(e.track)
        break
      case 'area':
        if (e.name !== bannerArea) ui.banner = { text: e.name, t: 0 }
        bannerArea = e.name
        playTrack(e.track)
        break
      case 'scroll': break
      case 'respawn': save = true; break
      case 'died': a?.jingle('gameOver'); break
      case 'hitStop': if (!reducedMotion.value) hitStopMs = Math.max(hitStopMs, e.ms); break
      case 'exit': leave(e.id, e.to); return
      case 'startOver': askReset(); break
      case 'panel': openPanel(e.id, e.panel); break
    }
  }
  if (save) persist()
}

// ---- loop -------------------------------------------------------------------------

/** Redraw at most this often for a picture that is only softly animating. */
const SLOW_MS = 200
let slowT = 0

/** True when a soft-animation redraw is due this frame. */
function slowTick(nowMs: number) {
  if (nowMs - slowT < SLOW_MS) return false
  slowT = nowMs
  return true
}

/** The shell's dress and switch were last stepped while a view was waited for. */
let steppedWaiting = false

/**
 * Draw. A view that was waited for and took over in that draw without a turn (reduced motion, a pause, a panel,
 * the ending) is on screen now: the dress and the corner follow in the same frame, not the next one. A view that
 * threw in that draw was put away: the shell follows to the classic view in this frame too (`viewFailed`), so
 * the dress and the corner that were stepped for it before the draw are never painted. And the rule and the dress
 * read the turn as it has just been drawn: a press that comes before the next frame must find them on the side the
 * picture got to, or a turn taken back right at the half leaves them apart.
 */
function drawFrame(nowMs: number, dt: number) {
  if (!renderer) return
  renderer.draw(state, ui, dt)
  dev.painted()
  const vs = renderer.viewState()
  if (vs.failed !== failedSeen) { failedSeen = vs.failed; viewFailed(); steppedWaiting = false; stepDress(vs); stepCorner(nowMs); return }
  if (steppedWaiting && !vs.waiting && !vs.turning) { steppedWaiting = false; stepRule(vs); stepDress(vs); stepCorner(nowMs); return }
  if (vs.turning && !vs.waiting) { stepRule(vs); stepDress(renderer.viewState()) }
}

function frame(nowMs: number) {
  raf = requestAnimationFrame(frame)
  dev.tick(nowMs)
  if (!renderer) return
  const dt = lastT ? Math.min((nowMs - lastT) / 1000, 0.1) : 0
  lastT = nowMs

  // Nothing is on screen to change while the tab is in the background, and a
  // backgrounded phone may still be running this loop (2026-09-30).
  if (document.hidden) return
  // (The save's dungeon is on its way: the canvas stays its night colour, and the view's own night has not begun.)
  if (booting) return
  if (!nightFrom) nightFrom = performance.now()
  // (A slow network must not keep the page dark: after the night the classic view plays until the code is here.)
  if (viewHold) { if (nightLeft() > 0) return; viewHold = false; syncDress() }
  { const f = renderer.viewState().failed; if (f !== failedSeen) { failedSeen = f; viewFailed() } }
  // A visit's first dark moments: the view is on its way (`arrive`), and nothing steps until there is a picture.
  if (renderer.viewState().dark) { renderer.draw(state, ui, 0); dev.painted(); return }
  // Check view-rule before snapping a mid-turn pause so standing on a rising block reverses cleanly without a 1-frame snap.
  stepRule(renderer.viewState())
  // A turn caught by a pause, a panel or the ending would hang half done (the world is drawn once, or five times a
  // second): finish it. The picture follows in this frame, not at the next slow tick, and a view that threw being
  // asked is followed before the dress and the corner are stepped for it.
  if ((paused.value || panel.value || ended()) && renderer.viewState().turning) {
    renderer.setView(viewDef(viewId.value)?.engine ?? 'classic', true)
    pausedDrawn = false
    if (!renderer.viewState().turning) slowT = 0
    const f = renderer.viewState().failed
    if (f !== failedSeen) { failedSeen = f; viewFailed() }
  }
  steppedWaiting = renderer.viewState().waiting
  // (The rule first: a turn it refuses is on its way back before the dress is stepped.)
  stepRule(renderer.viewState())
  stepDress(renderer.viewState())
  syncUnit()
  stepCorner(nowMs)

  ui.paused = paused.value
  ui.page = menuPage.value
  ui.itemCursor = itemCursor
  ui.book = paused.value && menuPage.value === 'book' ? bookPage.view() : undefined
  ui.log = paused.value && menuPage.value === 'log' ? logPage.view(devOn.value) : undefined
  ui.keysPage = paused.value && menuPage.value === 'keys' ? keysPage.view() : undefined
  const curVs = renderer.viewState()
  ui.turn = turnAmount(curVs.turn)
  ui.paper = curVs.paper
  ui.confirmReset = confirmReset.value
  ui.muted = sound.muted.value
  ui.reducedMotion = reducedMotion.value
  ui.touch = touchUI.value
  ui.keys = touchUI.value ? TOUCH_KEYS : keyboardKeys()
  ui.stick = input.stick
  ui.view = viewLabel.value
  ui.rule = ruleBadge.value

  // An ending: the world stays put behind the page's panel. Nothing steps, so
  // it is redrawn at a fifth of the rate rather than 60 times a second.
  if (phase.value === 'won') { if (slowTick(nowMs)) drawFrame(nowMs, reducedMotion.value ? 0 : dt); return }
  // (The second one's pale flash goes out first, at the full rate.)
  if (phase.value === 'end2') { if (nowMs - wonAt < WON_GRACE_MS || slowTick(nowMs)) drawFrame(nowMs, reducedMotion.value ? 0 : dt); return }
  // Paused: dt is 0, so the picture is already identical to last frame's. Draw
  // it once more in case the pause was what changed it, then leave the pixels
  // alone until something resumes.
  // (A first picture still coming up out of the dark is drawn until it is up.)
  // (The MAP page keeps above the deck, which is on the page only after the first paused frame: measured on mount/change, not every frame.)
  if (paused.value) {
    const row = pausedRow.value
    if (deckTopDirty || row !== deckTopRow) {
      deckTopRow = row
      deckTopDirty = false
      const top = deckTop()
      if (top !== ui.deckTop) { ui.deckTop = top; pausedDrawn = false }
    }
  }
  // (And when the keyboard's focus comes to its Prism or leaves it: the ring is part of the picture.)
  if (paused.value) { const on = pagePrismFocused(); if (on !== !!ui.prismFocus) { ui.prismFocus = on; pausedDrawn = false } }
  if (paused.value) { if (!pausedDrawn || renderer.viewState().dawn) { pausedDrawn = true; drawFrame(nowMs, 0); placePagePrism(); placeItemCells(); placeMenuTabs(); bookPage.place(renderer.bookTargets()); logPage.place(renderer.logTargets()); keysPage.place(renderer.keysTargets()) } return }
  pausedDrawn = false
  // (A page opened later starts without a place left over from this one.)
  if (pagePrismAt.value) pagePrismAt.value = null
  if (itemCells.value) itemCells.value = null
  if (menuTabButtons.value) menuTabButtons.value = null
  if (bookAt.value) bookPage.place(null)
  if (logAt.value) logPage.place(null)
  if (keyButtons.value) keysPage.place(null)
  // A panel is open: the world stands still but keeps glowing. A soft glow at
  // a fifth of the rate is the same glow.
  if (panel.value) { if (slowTick(nowMs)) drawFrame(nowMs, reducedMotion.value ? 0 : dt); return }
  // A hit's weight: the world holds still (struck foes shiver in it, `FrameUI.hitStop`).
  ui.hitStop = hitStopMs > 0
  if (hitStopMs > 0) { hitStopMs -= dt * 1000; drawFrame(nowMs, 0); return }
  if (pendingPull && state.mode === 'play') applyPull(pendingPull.save)

  // The rule has just turned: the world holds still for this frame (presses wait for the next).
  if (ruleTurned) { ruleTurned = false; syncDeck(); drawFrame(nowMs, dt); return }
  // The controls turn with the picture: up on the stick is up on the screen in every view.
  const raw = input.read()
  // Not in a dialog: there a direction picks YES or NO by its sign, whichever way the picture faces.
  // (Nor on a room's chart, which lies north up in every view.)
  const turn = state.mode === 'dialog' || renderer.charted() ? 0 : renderer.viewState().turn
  const inp = turn ? { ...raw, move: turnMove(raw.move, turn) } : raw
  if (lookOpen.value && (inp.move.x !== 0 || inp.move.y !== 0 || inp.aPress || inp.bPress || inp.rollPress)) closeLookPill()
  if (!moved && (inp.move.x !== 0 || inp.move.y !== 0)) { moved = true; emit('moved') }
  // What the screen shows, so the woods' foes come and go past its edge (the turned view shows a diamond of the ground).
  const vt = renderer.viewTiles()
  state.sight = { x: vt.w, y: vt.h, turned: turn !== 0 }
  const events = stepGame(WORLD, state, dt, inp)
  purse.step(state.inv, state.flags)
  renderer.onEvents(events)
  handleEvents(events)
  if (state.map.id !== fitMap) { fitView(); lookAhead(state.map.id) }
  // Asked again now the hero has moved, before the picture does: a turn they have walked into is taken back while it
  // is still short of its half, so the dress never crosses over for a turn that will not happen.
  stepRule(renderer.viewState())
  if (ui.banner && !state.card) { ui.banner.t += dt; if (ui.banner.t > 2.2) ui.banner = null }
  bannered.value = !!ui.banner
  syncDeck()
  stepAPad(nowMs)
  if (state.hero.hp > 0 && state.hero.hp <= 2 && state.mode === 'play') {
    lowHpT -= dt
    if (lowHpT <= 0) { audio?.sfx('lowHp'); lowHpT = 1.2 }
  }
  if (state.mode === 'exit') {
    stuckT += dt
    if (stuckT > (leavingUrl ? STUCK_URL_S : STUCK_S)) comeBack()
  }
  // A door into a dungeon whose chunk is still on its way is held dark, so long and no longer.
  if (holdStep(state, WORLD, doorHold, dt) === 'abort') doorShut()
  drawFrame(nowMs, dt)
  if (state.mode === 'won') finishWon()
  if (state.mode === 'end2') finishEnd2()
}

/**
 * The hero wears the newest choice: the look from the NEW LOOK stall, until
 * the made figure (Lag Din Figur's, else Mini World's active person) is
 * changed after it; then the figure's colours, and the look is forgotten.
 * With neither: its own clothes.
 */
function dressHero() {
  let look = null
  let colors = null
  try {
    colors = parseHeroColors(localStorage.getItem(FIGUR_HERO_KEY)) ?? parseHeroColors(localStorage.getItem(HERO_COLORS_KEY))
    const raw = localStorage.getItem(HERO_LOOK_KEY)
    look = wornLook(raw, colors)
    // A figure made over since: the stall's look is the older choice now, for good.
    if (raw !== null && !look) localStorage.removeItem(HERO_LOOK_KEY)
  } catch { /* private mode: as drawn */ }
  heroLook.value = look
  figureColors.value = colors
  renderer?.setHeroColors(colors)
  renderer?.setHeroLook(look)
}

/** WEAR IT at the stall: keep the look on this browser (null: back to the made figure's clothes) and put it on. */
function wearLook(look: HeroLook | null) {
  try {
    if (look) localStorage.setItem(HERO_LOOK_KEY, storeHeroLook(look, figureColors.value))
    else localStorage.removeItem(HERO_LOOK_KEY)
  } catch { /* private mode: worn until the page goes */ }
  dressHero()
  // Storage refused the write: wear it anyway for as long as the page lives.
  if (look && !heroLook.value) { heroLook.value = look; renderer?.setHeroLook(look) }
  closePanel()
  audio?.sfx('chest')
}

function onStorage(e: StorageEvent) {
  if (e.key === HERO_LOOK_KEY || e.key === FIGUR_HERO_KEY || e.key === HERO_COLORS_KEY || e.key === null) dressHero()
}

function onVisibility() {
  if (!document.hidden) dressHero()
  if (document.hidden) {
    input.clear()
    if (phase.value === 'play') {
      // Phones kill background tabs: keep the play time up to now.
      persist()
      // With the blade there is danger about, so the run waits; before it the town just goes quiet.
      if (state.inv.sword && !paused.value && !panel.value) togglePause()
    }
  }
  if (unlocked) audio?.pause(document.hidden || paused.value)
  lastT = 0
}

/** Back from a URL exit through the browser's page cache: the world is still dark, so step back out. */
function onPageShow(e: PageTransitionEvent) {
  if (e.persisted && state.mode === 'exit') comeBack()
  // Back from the auth page through the page cache: the login may have changed.
  if (e.persisted) void checkSession()
  lastT = 0
}

let deckTopDirty = true
let deckTopRow: HTMLElement | null = null
watch([menuPage, confirmReset, touchUI, paused], () => { deckTopDirty = true })

function resize() {
  if (!canvas.value || !renderer) return
  const w = canvas.value.clientWidth
  const h = canvas.value.clientHeight
  cn.cssW = w
  cn.cssH = h
  const safe = safeInsets()
  renderer.resize(w, h, canvasPixelRatio(3), safe)
  syncUnit()
  // (The corner keeps inside the same safe area as the HUD: `cornerLayout`.)
  cn.safe = { top: safe.top, right: safe.right }
  deckTopDirty = true
  // (A paused picture is painted once, and the canvas is new: paint it again, and its button moves with it.)
  pausedDrawn = false
}

/** Where the paused deck's buttons begin, in CSS px from the canvas's top; null where there is no deck. */
function deckTop(): number | null {
  const row = pausedRow.value
  if (!row || !canvas.value) return null
  return Math.floor(row.getBoundingClientRect().top - canvas.value.getBoundingClientRect().top)
}

/** The screen's safe-area insets in CSS px (all 0 in an ordinary browser tab). */
function safeInsets() {
  const cs = safeProbe.value ? getComputedStyle(safeProbe.value) : null
  const px = (v?: string) => parseFloat(v ?? '') || 0
  // (DEV MODE's strip lies under the top inset: what keeps clear of the notch keeps clear of it too.)
  return { top: px(cs?.paddingTop) + (devOn.value ? STRIP_H : 0), right: px(cs?.paddingRight), bottom: px(cs?.paddingBottom), left: px(cs?.paddingLeft) }
}

let observer: ResizeObserver | null = null
let muteStop: (() => void) | null = null
let liveStop: (() => void) | null = null
let walletStop: (() => void) | null = null

onMounted(() => {
  if (!canvas.value) return
  alive = true
  // Before the first request and the first size: DEV MODE counts from here, and takes its row off the top.
  dev.mount()
  // The studio's published art over the drawn sprites, before the first frame (render/live.ts).
  liveStop = startLiveSprites({
    search: location.search,
    storage: (() => { try { return localStorage } catch { return null } })(),
    onApplied: (art) => {
      iconCache.clear()
      artVersion.value++
      swapIcon.value = iconUrl('hud_swap')
      applyLiveViews(art.views)
    },
  })
  swapIcon.value = iconUrl('hud_swap')
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    touchUI.value = window.matchMedia('(hover: none) and (pointer: coarse)').matches
  } catch { touchUI.value = false }
  // The home page owns every key: arrows walk the hero, Escape pauses.
  navigationLocked.value = true
  renderer = createRenderer(canvas.value, WORLD)
  // The view the address asks for (?view=classic), the one this browser chose last, or the site's first: the 16-bit one.
  let lastView: string | null = null
  try { lastView = localStorage.getItem(VIEW_KEY) } catch { /* private mode */ }
  // How far this browser has come with the corner's lessons (`stepCorner`). (The old preference that put the
  // corner's map away is not read: the chart can no longer be hidden.)
  try { cn.lessons = Number(localStorage.getItem(LESSON_KEY)) || 0 } catch { cn.lessons = LESSON.chart | LESSON.gem | LESSON.menu }
  const firstView = startView(new URLSearchParams(location.search).get('view'), lastView)
  // The dress of the view the visit starts in, before its first frame: nothing of the other look flashes by either.
  dressWanted = wears16(firstView)
  dress16.value = dressWanted
  viewId.value = firstView
  // The rule starts on the classic picture, which is what draws until another view is here, and follows the picture
  // from there (`stepRule`): never ahead of it.
  turnRule('flat')
  // The first picture comes up out of the dark, whichever view draws it.
  renderer.dawn()
  if (firstView !== 'classic') {
    viewHold = true
    const release = () => { viewHold = false }
    void showView(firstView, false, false, true).then(release, release)
  }
  void loadHighScoreSign()
  audio = createZeldaAudio()
  // A view that was shown before the sound existed still gets its chip.
  syncSound()
  // The world plays its own music; the radio (and its hidden widget) stays quiet here.
  audio.holdRadio()
  muteStop = watch(sound.muted, (m: boolean) => audio?.setMuted(m), { immediate: true })
  dressHero()
  // Bits carried by a save from before the wallet move into it, once per browser.
  const local = readLocalSave()
  try { migrateSaveBits(local, localStorage, walletApi) } catch { /* no storage: nothing to move */ }
  unhookBuild = nuxtApp.hook('app:manifest:update', () => { outdated = true })
  // In development the dungeons are fetched at once, so a script that jumps into one finds it there; `?lazy=1`
  // leaves them to come as they do on the site.
  if (import.meta.dev && new URLSearchParams(location.search).get('lazy') !== '1') void loadDungeons().catch(() => {})
  // Start at once on this browser's save; the profile's copy may replace it in a moment. A reload out in the
  // frontier continues at the save's continue point there; anything else starts in front of the exit last used, or in town.
  // (Only a reload inside a dungeon waits: for its chunk.)
  const back = readReturn()
  const out = readOut()
  if (bootPlan(WORLD, local, back, out) === 'wait') waitForDungeon(local!)
  else begin(local, loadSpot(WORLD, local, back, out))
  walletStop = onWalletChange(b => purse.external(state.inv, b))
  // The session first (a signed-in visitor plays under the account's profile), then the profile's save and keys.
  void checkSession().then(() => { void syncProfile(); void syncKeys(keysRemote) })
  resize()
  if (!booting) playHint()
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value)
  window.addEventListener('resize', resize)
  // This browser's keys, now and not before (the server's page and the first render here name the first ones), and
  // what this keyboard calls them. A changed key lets go of whatever is held.
  keysStop = [onKeysChange((what) => { if (what === 'table') input.clear(); keysTick.value++; pausedDrawn = false })]
  loadKeys()
  keysStop.push(watchKeyNames())
  input.attach()
  window.addEventListener('keydown', onFirstGesture, true)
  window.addEventListener('pointerdown', onFirstGesture, true)
  window.addEventListener('pointerdown', onOutsideLookPointer, true)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('storage', onStorage)
  raf = requestAnimationFrame(frame)
  // Dev-only handle for the headless checks in scripts/zelda-lab (either name).
  if (import.meta.dev) {
    const handle = { get state() { return state }, get world() { return WORLD }, get phase() { return phase.value } }
    const w = window as unknown as { __zelda: unknown; __portal: unknown }
    w.__zelda = handle
    w.__portal = handle
  }
})

onBeforeUnmount(() => {
  alive = false
  canvas.value?.parentElement?.style.removeProperty('--px16-fine')
  canvas.value?.parentElement?.style.removeProperty('--zelda-chrome-a')
  canvas.value?.parentElement?.style.removeProperty('--zelda-hint-play')
  canvas.value?.parentElement?.style.removeProperty('--zelda-corner-u')
  liveStop?.()
  liveStop = null
  unhookBuild?.()
  unhookBuild = null
  keysPage.leave()
  for (const stop of keysStop) stop()
  keysStop = []
  cancelAnimationFrame(raf)
  clearTimeout(pausedWordsT)
  clearTimeout(swapHoldT)
  clearTimeout(lookTuckT)
  observer?.disconnect()
  muteStop?.()
  walletStop?.()
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('resize', resize)
  input.detach()
  window.removeEventListener('keydown', onFirstGesture, true)
  window.removeEventListener('pointerdown', onFirstGesture, true)
  window.removeEventListener('pointerdown', onOutsideLookPointer, true)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('pageshow', onPageShow)
  if (phase.value === 'play') persist()
  audio?.dispose()
  audio = null
  // The 16-bit view holds a GPU context: give it back now, not when the collector gets round to it.
  renderer?.dispose()
  renderer = null
  // (Last, after the save has been sent: `fetch` goes back to being the browser's own.)
  dev.unmount()
  navigationLocked.value = false
})
</script>

<style>
.zelda-canvas {
  display: block;
  width: 100%;
  height: 100%;
  background: #0b0616;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  image-rendering: pixelated;
}

/* Paused before the first step: the page's hint (portal/Landing.vue, after the canvas) would lie on the pause screen's key line.
   Words before the first step (a reload in a room that speaks): it would lie on a keyboard's dialog box. */
.zelda-canvas--paused ~ .portal-hint,
.zelda-canvas--talking ~ .portal-hint {
  visibility: hidden;
}

/* A room's name banner hangs where the touch hint does, on a phone either way up: the hint waits for it to go. */
.zelda-canvas--banner ~ .portal-hint--touch {
  visibility: hidden;
}

.zelda-safe {
  position: fixed;
  inset: 0;
  visibility: hidden;
  pointer-events: none;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) var(--app-safe-bottom, 0px) env(safe-area-inset-left, 0px);
}

.zelda-deck {
  box-sizing: border-box;
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 5;
  pointer-events: none;
  display: flex;
  align-items: flex-end;
  gap: 12px;
  padding: 0 calc(14px + env(safe-area-inset-right, 0px)) calc(14px + var(--app-safe-bottom, 0px));
  /* Neon Shrine's letters and hard edges; round pads, like a SNES pad. */
  font-family: var(--font-pixel);
  -webkit-font-smoothing: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

/* The pause buttons sit centred across the bottom. */
.zelda-deck--paused {
  left: 0;
  justify-content: center;
}

/*
 * The corner (`render/corner.ts`): its canvas and three buttons over it, each placed in px by `stepCorner` from
 * `cornerLayout` (14 px from the top and the right, inside the safe area). The box itself takes up no room: what is
 * not a button lets the pointer through to the world. The picture carries every look (edges, focus, the press); the
 * buttons are bare.
 */
.zelda-corner {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  z-index: 5;
  pointer-events: none;
  transition: visibility 0s;
}
/* Away (the menu, a dialog, a panel, a way out): the picture thins out in three steps (`awayStep`), then it is not there to be pressed or read. */
.zelda-corner--away {
  visibility: hidden;
  transition: visibility 0s 120ms;
}
.zelda-corner--away button { pointer-events: none; }
/* A visit's dark first moments, and the first picture coming up out of them (the renderer's dawn is the same curve). */
.zelda-corner--night {
  opacity: 0;
  transition: none;
}
.zelda-corner--dawn {
  transition: opacity 320ms cubic-bezier(0.5, 1, 0.89, 1);
}
.zelda-corner-canvas {
  position: absolute;
  z-index: 0;
  pointer-events: none;
  image-rendering: pixelated;
}
/* The chart (the map's button, shaped as the frame by its clip-path), the pause chip, the Sun Prism above both. */
.zelda-mini,
.zelda-chip,
.zelda-turn {
  position: absolute;
  display: block;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: transparent;
  cursor: pointer;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.zelda-mini { z-index: 1; }
.zelda-chip { z-index: 2; }
.zelda-turn-wrap {
  position: absolute;
  z-index: 3;
  pointer-events: none;
}
.zelda-turn {
  inset: 0;
  width: 100%;
  height: 100%;
}
/* (The gold ring round what is focused is painted on the canvas, round the chart or the Prism.) */
.zelda-mini:focus,
.zelda-chip:focus,
.zelda-turn:focus { outline: none; }
/* Where the chart is the menu's way in, the pause chip is there for Tab and a screen reader only. */
.zelda-chip--hidden {
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
/* The Escape pill on a narrow screen: below the corner (the frame, its plate, its key caps and its tag; `tests/zelda-corner.test.mjs` measures it), not over it. */
@media (max-width: 640px) {
  .zelda-esc.esc-hold-layer {
    top: calc(max(14px, env(safe-area-inset-top, 0px)) + 140 * var(--zelda-corner-u, 1px));
  }
}
/* DEV MODE's strip has the top edge: the pill stands a row lower, as the corner does. */
.zelda-esc[data-dev].esc-hold-layer { margin-top: 12px; }
.zelda-turn-said {
  position: absolute;
  /* (At a place of its own: left where the page's flow puts it, it lies under the stage and makes it a px taller.) */
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* The Sun Prism on the MAP page: a bare box over the canvas, under the deck. Its focus ring is painted on the page. */
.zelda-page-prism {
  position: absolute;
  z-index: 4;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: transparent;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.zelda-page-prism:focus { outline: none; }
/* The ITEMS page's cells: bare boxes over the canvas, under the deck. The page's cursor goes where the focus does. */
.zelda-page-cell {
  position: absolute;
  z-index: 4;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  color: transparent;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.zelda-page-cell:disabled { cursor: default; }
.zelda-page-cell:focus { outline: none; }
/* What changes dress beside the canvas goes out before the flip and comes back after it (`--zelda-chrome-a`, `stepCorner`). */
.zelda-canvas ~ .portal-hint {
  filter: opacity(var(--zelda-chrome-a, 1));
  /* The hint waits for the page to know its view and its unit (set at mount): before that it would come up in a
     guessed dress at a guessed size, and change both in front of the visitor. */
  animation-play-state: var(--zelda-hint-play, paused);
}
@media (prefers-reduced-motion: reduce) {
  .zelda-corner,
  .zelda-corner--away,
  .zelda-corner--dawn { transition: none; }
}

.zelda-deck-btns {
  position: relative;
  width: 168px;
  height: 142px;
  pointer-events: auto;
}

/* A alone, before the hero has an item. */
.zelda-deck-btns--solo {
  width: 88px;
  height: 88px;
}

.zelda-pad {
  position: absolute;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-family: var(--font-pixel);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  background: rgba(11, 6, 22, 0.35);
}

.zelda-pad:active {
  filter: brightness(1.6);
  transform: scale(0.96);
}

.zelda-pad-a {
  right: 0;
  top: 0;
  width: 88px;
  height: 88px;
  border: 4px solid #ff2fa0;
  color: #ff2fa0;
  box-shadow: 4px 4px 0 #0b0616;
}

/* A would do something else than swing: the ring says so too, in the colour of the interface (a thumb may hide the picture). */
.zelda-pad-a--use {
  border-color: #2ff3ff;
  color: #2ff3ff;
}

.zelda-pad-b {
  left: 0;
  bottom: 0;
  width: 72px;
  height: 72px;
  border: 4px solid #2ff3ff;
  color: #2ff3ff;
  box-shadow: 4px 4px 0 #0b0616;
}

/* An art resting on B: the picture dim, its rest filling the pad from the bottom. */
.zelda-pad--rest {
  border-color: rgba(47, 243, 255, 0.45);
  background: linear-gradient(to top, rgba(47, 243, 255, 0.28) calc(var(--rest, 0) * 100%), rgba(11, 6, 22, 0.35) calc(var(--rest, 0) * 100%));
}

.zelda-pad--rest .zelda-pad-icon {
  opacity: 0.4;
}

/* Roll: a small pad over B, clear of A; once the hero has the blade. */
.zelda-pad-roll {
  left: 8px;
  top: 0;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 4px solid #b6ff4a;
  color: #b6ff4a;
  box-shadow: 4px 4px 0 #0b0616;
}

/* A and the roll alone, before the hero has an item: side by side. */
.zelda-deck-btns--solo.zelda-deck-btns--roll {
  width: 152px;
}
.zelda-deck-btns--solo .zelda-pad-roll {
  top: auto;
  left: 0;
  bottom: 0;
}

/* Swap: the small third button, left of B. */
.zelda-pad-swap {
  position: relative;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 4px solid #b9a8d9;
  box-shadow: 4px 4px 0 #0b0616;
  pointer-events: auto;
}

.zelda-pad-icon {
  position: absolute;
  width: 32px;
  height: 32px;
  image-rendering: pixelated;
  opacity: calc(0.9 * var(--zelda-chrome-a, 1));
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-user-drag: none;
}

.zelda-pad-icon--big {
  width: 48px;
  height: 48px;
}

.zelda-deck-paused {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  max-width: 820px;
  margin: 0 auto;
  pointer-events: auto;
}

.zelda-pad-wide {
  position: static;
  border-radius: 0;
  min-width: 118px;
  min-height: 54px;
  border: 0;
  --edge: #2ff3ff;
  box-shadow: 0 -2px 0 0 var(--edge), 0 2px 0 0 var(--edge), -2px 0 0 0 var(--edge), 2px 0 0 0 var(--edge);
  background: rgba(11, 6, 22, 0.88);
  color: var(--edge);
  font-size: 16px;
}

.zelda-pad-quit {
  --edge: #ff2fa0;
}

/* A phone on its side: the screen is short, so the pads sit lower and more
   side by side, still above the bottom band. */
@media (orientation: landscape) and (max-height: 500px) {
  .zelda-deck:not(.zelda-deck--paused) { padding-bottom: calc(4px + var(--app-safe-bottom, 0px)); }
  .zelda-deck-btns:not(.zelda-deck-btns--solo) { height: 104px; }
  /* The roll stays over B, a size smaller, and the row no wider: left of it the stick's 60 % is free. */
  .zelda-deck-btns--roll:not(.zelda-deck-btns--solo) { height: 128px; }
  .zelda-deck-btns--roll:not(.zelda-deck-btns--solo) .zelda-pad-roll { left: 12px; width: 48px; height: 48px; }
}

/* A side room: B is the jump and as large as A (one thumb cannot hold B and press A), the two apart, the roll
   smaller over B. */
.zelda-deck-btns.zelda-deck-btns--side { width: 184px; }
.zelda-deck-btns--side .zelda-pad-b { width: 88px; height: 88px; }
.zelda-deck-btns--side .zelda-pad-roll { left: 14px; top: 0; width: 48px; height: 48px; }
@media (orientation: landscape) and (max-height: 500px) {
  .zelda-deck-btns.zelda-deck-btns--side:not(.zelda-deck-btns--solo) { height: 136px; }
}

/* Two wide buttons across a 375 px phone. */
@media (max-width: 440px) {
  .zelda-deck-paused { gap: 6px; }
  .zelda-pad-wide { min-width: 0; flex: 1 1 40%; font-size: 13px; }
  .zelda-pad-wide { min-width: 0; padding: 0 12px; }
}

/*
 * The 16-bit dress: `px16` is on every root above while the isometric view
 * shows its 16-bit windows (`wears16`), and the shell's HTML then speaks the
 * canvas HUD's language: its windows, its font, its icons. The pieces (fills,
 * frames, shade, the letters' colours) and where they come from are in
 * themes/base/pixel/pixel16.css, which also dresses .px-box and .px-btn in
 * the panels. Without the class nothing below applies.
 *
 * What stands beside the canvas HUD takes that HUD's pixel as its unit
 * (`--px16-fine`, kept by `syncUnit`; 1px until it is known), so the letters
 * here and on the canvas are one size on every screen: every length below is
 * so many units. The panels and the ending keep 1 CSS px: they are pages of
 * their own over a dimmed world and must fit a phone.
 */
.px16.zelda-corner,
.px16.zelda-deck,
.px16.esc-hold-layer,
.zelda-canvas.px16 ~ .portal-hint {
  --px16-u: var(--px16-fine, 1px);
}

/* The round pads keep their rings and their size; their pictures are the HUD's own, at twice the pixels: one CSS px each, two on A. */
.px16 .zelda-pad-icon { opacity: var(--zelda-chrome-a, 1); }
.px16 .zelda-pad-icon--big {
  width: 64px;
  height: 64px;
}

/* Narrow portrait phones: keep live deck <= 195 px (< 52% of 375 px) so the left floating stick stays clear, with >= 44 px touch targets. */
@media (max-width: 420px) {
  .zelda-deck:not(.zelda-deck--paused) {
    gap: 8px;
    padding-right: calc(10px + env(safe-area-inset-right, 0px));
  }
  .zelda-pad-swap { width: 46px; height: 46px; }
  .zelda-deck-btns { width: 131px; height: 120px; }
  .zelda-deck-btns--solo { width: 76px; height: 76px; }
  .zelda-deck-btns--solo.zelda-deck-btns--roll { width: 130px; }
  .zelda-pad-a { width: 76px; height: 76px; }
  .zelda-pad-b { width: 64px; height: 64px; }
  .zelda-pad-roll { left: 4px; width: 46px; height: 46px; }
  .zelda-pad-icon--big { width: 42px; height: 42px; }
  .px16 .zelda-pad-icon--big { width: 52px; height: 52px; }
  .zelda-deck-btns.zelda-deck-btns--side { width: 160px; }
  .zelda-deck-btns--side .zelda-pad-b { width: 76px; height: 76px; }
  .zelda-deck-btns--side .zelda-pad-roll { left: 14px; width: 46px; height: 46px; }
}

/*
 * The pause buttons: windows like the pause screen's; the way out in the dialog's blue with pink letters.
 * Four in a row where four fit at this unit, else two rows of two, never three and one: the narrowest a column
 * may be flips from a quarter of the row to half of it when four of the least width no longer fit.
 */
.px16 .zelda-deck-paused {
  --zelda-pad-gap: calc(8 * var(--px16-u));
  --zelda-pad-least: calc(140 * var(--px16-u));
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(clamp(25% - var(--zelda-pad-gap), (var(--zelda-pad-least) * 4 + var(--zelda-pad-gap) * 3 - 100%) * 9999, 50% - var(--zelda-pad-gap)), 1fr));
  gap: var(--zelda-pad-gap);
  width: 100%;
  max-width: calc(760 * var(--px16-u));
}
.px16 .zelda-pad-wide {
  box-sizing: border-box;
  min-width: 0;
  min-height: max(44px, calc(44 * var(--px16-u)));
  padding: 0 calc(6 * var(--px16-u));
  border: calc(3 * var(--px16-u)) solid transparent;
  border-radius: calc(3 * var(--px16-u));
  border-image: var(--px16-frame-cool) var(--px16-cut);
  background: var(--px16-fill-cool) padding-box;
  box-shadow: var(--px16-shade);
  color: var(--px16-text);
  text-shadow: var(--px16-drop);
  font-size: calc(16 * var(--px16-u));
  line-height: calc(16 * var(--px16-u));
}
.px16 .zelda-pad-quit {
  border-image: var(--px16-frame-hot) var(--px16-cut);
  background: var(--px16-fill-hot) padding-box;
  color: var(--px16-hot);
}
/* Pressed: the bevel turns inward and the shadow goes; a window is not scaled or brightened (its pixels would smear). */
.px16 .zelda-pad-wide:active {
  filter: none;
  transform: none;
  border-image: var(--px16-frame-cool-in) var(--px16-cut);
  box-shadow: var(--px16-inner);
}
.px16 .zelda-pad-quit:active { border-image: var(--px16-frame-hot-in) var(--px16-cut); }

/* The page's first hint (portal/Landing.vue) comes after the canvas: a line of dialog, so the dialog box's blue window. */
.zelda-canvas.px16 ~ .portal-hint {
  --font-pixel: var(--font-pixel16);
  /* Centred on whole pixels: half of an odd width would blur these letters. (Where round() is not known the page's own centring stays.) */
  left: round(down, 50%, 1px);
  transform: translateX(round(down, -50%, 1px));
  /* As wide as its line, and on two lines where the screen is narrower than that at this unit. */
  box-sizing: border-box;
  width: max-content;
  max-width: calc(100% - 24px);
  white-space: normal;
  text-align: center;
  text-wrap: balance;
  padding: calc(8 * var(--px16-u)) calc(14 * var(--px16-u));
  border: calc(3 * var(--px16-u)) solid transparent;
  border-radius: calc(3 * var(--px16-u));
  border-image: var(--px16-frame-hot) var(--px16-cut);
  background: var(--px16-fill-hot) padding-box;
  box-shadow: var(--px16-shade);
  color: var(--px16-text);
  text-shadow: var(--px16-drop);
  font-size: calc(16 * var(--px16-u));
  line-height: calc(20 * var(--px16-u));
}

/* The page's ending panel, the same way: the dialog's window, the HUD's colours, its hard shadow under every line. */
.zelda-canvas.px16 ~ .portal-end { --font-pixel: var(--font-pixel16); }
.zelda-canvas.px16 ~ .portal-end .portal-end-panel {
  padding: 22px 28px 24px;
  border: calc(3 * var(--px16-u)) solid transparent;
  border-radius: calc(3 * var(--px16-u));
  border-image: var(--px16-frame-hot) var(--px16-cut);
  background: var(--px16-fill-hot) padding-box;
  box-shadow: var(--px16-shade);
  text-shadow: var(--px16-drop);
}
.zelda-canvas.px16 ~ .portal-end .portal-end-title { line-height: 36px; color: var(--px16-prize); text-shadow: var(--px16-drop); }
.zelda-canvas.px16 ~ .portal-end .portal-end-time { color: var(--px16-cool); text-shadow: var(--px16-drop); }
.zelda-canvas.px16 ~ .portal-end .portal-end-best { color: var(--px16-prize); }
.zelda-canvas.px16 ~ .portal-end .portal-end-start { color: var(--px16-hot); }
.zelda-canvas.px16 ~ .portal-end .portal-end-note { color: var(--px16-dim); }

/* The Escape pill (base/EscHold.vue): its own sizes and colours are scoped to it and would win a tie with .px-box, so they are said again, one class stronger. */
.px16.esc-hold-layer .esc-hold-pill {
  gap: calc(12 * var(--px16-u));
  padding: calc(5 * var(--px16-u)) calc(9 * var(--px16-u));
  background: var(--px16-fill-hot) padding-box;
  color: var(--px16-text);
  text-shadow: var(--px16-drop);
  font-size: calc(16 * var(--px16-u));
  line-height: calc(20 * var(--px16-u));
}
.px16.esc-hold-layer .esc-hold-track {
  width: calc(96 * var(--px16-u));
  height: calc(8 * var(--px16-u));
  background: rgba(6, 8, 44, 0.62);
  box-shadow: 0 0 0 var(--px16-u) #070a2c;
}
.px16.esc-hold-layer .esc-hold-fill {
  background: repeating-linear-gradient(90deg, var(--px16-hot) 0 calc(6 * var(--px16-u)), transparent calc(6 * var(--px16-u)) calc(8 * var(--px16-u)));
}
</style>
