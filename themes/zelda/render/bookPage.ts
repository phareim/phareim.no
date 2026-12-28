/**
 * The Monster Book (`BOOK`) page of the Esc-menu: tracks every regular monster and boss the player has taken down
 * across Neon Shrine (`bestiary.ts`), with filter tabs (`ALL` / `FOES` / `BOSS`), a paginated grid of notched cards,
 * a detail inspector showing the creature's portrait, habitat, slain tally and lore, and `PREV`/`NEXT`
 * paging.
 *
 * Pure layout (`bookPageLayout`) + canvas painter (`drawBookPage`), following `itemsPage.ts` and `logPage.ts`:
 * zero scrolling, whole-pixel boxes, `>= 44 CSS px` interactive hit targets on touch screens, and zero static
 * imports of dungeon sprites or Paper Theatre 3D bundles.
 */
import type { GameState } from '../types'
import type { HudKeys } from '../keys'
import { BESTIARY, bestiaryCount, bestiaryTotals, type BestiaryEntry } from '../bestiary'
import { drawMenuTabs, hudFont, menuTabsBox, menuTabsY, type HudFont, type HudSkin, type TabKeys } from './hud'
import { MARK_INKS, type Box } from './worldMap'
import { PAGE_VEIL, pageBottom } from './mapPage'
import { hasSprite, silhouette, sprite } from './sheet'
import { getSideFolkPic } from './pics'

type G = CanvasRenderingContext2D

export type BookFilter = 'all' | 'foes' | 'bosses'

export interface BookView {
  filter: BookFilter
  page: number
  cursor: number
  /** Optional in-book cassette edition override (`null`/`undefined` follows world `s.view === 'iso'`). */
  sideB?: boolean | null
}

export interface BookLabel extends Box { text: string }
export interface BookWord extends BookLabel { hit: Box }

export interface BookFilterBox {
  id: BookFilter
  label: BookLabel
  box: Box
  hit: Box
  active: boolean
}

export interface BookCardBox {
  /** Index inside the filtered list. */
  index: number
  entry: BestiaryEntry
  count: number
  box: Box
  hit: Box
  selected: boolean
}

export interface BookDetailBox {
  entry: BestiaryEntry
  count: number
  /** True when showing a known entry's Side B phosphor print-through margin note. */
  printThrough: boolean
  box: Box
  portrait: Box
  name: BookLabel
  badge: BookLabel
  slain: BookLabel
  habitat: BookLabel
  flavor: BookLabel[]
}

export interface BookLayout {
  wide: boolean
  /** True when showing the Cassette Side B phosphor edition. */
  sideB: boolean
  /** True when the player owns THE B-SIDE and can flip editions right inside the book. */
  canFlip: boolean
  tabs: Box
  title: BookLabel
  /** Crisp gold COMPLETE seal beside the title when every entry (30/30) is filled in and header room permits. */
  seal: { box: Box; label: BookLabel } | null
  /** Compact SIDE A / SIDE B header stamp (interactive toggle pill when `canFlip` is true). */
  stamp: { box: Box; hit: Box; label: BookLabel; interactive: boolean } | null
  filters: BookFilterBox[]
  cols: number
  rows: number
  perPage: number
  totalEntries: number
  /** Every entry the book has is filled in. */
  complete: boolean
  page: number
  pages: number
  cursor: number
  cards: BookCardBox[]
  detail: BookDetailBox | null
  prev: BookWord | null
  next: BookWord | null
  count: BookLabel | null
  last: BookLabel[]
}

export interface BookLayoutOpts {
  kills?: Partial<Record<string, number>>
  flags: Record<string, boolean>
  view: BookView
  /** True when the book is opened on Cassette Side B (`s.view === 'iso'`). */
  sideB?: boolean
  css: number
  keys: boolean
  tabKeys?: TabKeys
  bottom: number
  safe?: { top?: number; left?: number; right?: number }
  font: Pick<HudFont, 'width' | 'wrap'>
}

const WHITE = MARK_INKS.P
const DIM = '#8d7cc4'
const QUIET = '#6a5aa8'
const LINE = 7
const SIDE = 2
const FILTER_LABELS: ReadonlyArray<{ id: BookFilter; text: string }> = [
  { id: 'all', text: 'ALL' },
  { id: 'foes', text: 'FOES' },
  { id: 'bosses', text: 'BOSS' },
]

/** The book's entries by the active filter tab. */
export function filteredBestiary(filter: BookFilter): readonly BestiaryEntry[] {
  return filter === 'all' ? BESTIARY : BESTIARY.filter(e => e.boss === (filter === 'bosses'))
}

const textW = (F: BookLayoutOpts['font'], t: string) => Math.ceil(F.width(t))
const label = (F: BookLayoutOpts['font'], text: string, x: number, y: number): BookLabel => ({ text, x, y, w: textW(F, text), h: LINE })

function fitLine(F: BookLayoutOpts['font'], text: string, room: number): string {
  if (textW(F, text) <= room) return text
  let s = text
  while (s.length > 1 && textW(F, s + '.') > room) s = s.slice(0, -1).trimEnd()
  return s.length < text.length ? s + '.' : s
}

function wrapTight(F: BookLayoutOpts['font'], text: string, room: number, maxRows: number): string[] {
  if (room < 16 || maxRows <= 0) return []
  const raw = F.wrap(text, room)
  if (raw.length <= maxRows) return raw
  const cut = raw.slice(0, maxRows)
  const tail = cut[maxRows - 1]!
  cut[maxRows - 1] = tail.length > 2 ? tail.slice(0, tail.length - 1) + '.' : tail
  return cut
}

function hitPad(b: Box, min: number, minX: number, maxX: number, minY: number, maxY: number): Box {
  const w = Math.max(b.w, Math.min(min, maxX - minX))
  const h = Math.max(b.h, Math.min(min, maxY - minY))
  const x = Math.max(minX, Math.min(maxX - w, Math.floor(b.x + (b.w - w) / 2)))
  const y = Math.max(minY, Math.min(maxY - h, Math.floor(b.y + (b.h - h) / 2)))
  return { x, y, w: Math.min(w, maxX - minX), h: Math.min(h, maxY - minY) }
}

/**
 * Pure layout of the Monster Book on a `vw × vh` logical canvas. Adapts cleanly from narrow portrait phones
 * (grid over compact detail strip) to wide/landscape displays (card grid beside full detail panel).
 */
export function bookPageLayout(vw: number, vh: number, o: BookLayoutOpts): BookLayout {
  const F = o.font
  const left = (o.safe?.left ?? 0) + SIDE
  const right = vw - (o.safe?.right ?? 0) - SIDE
  const across = Math.max(64, right - left)
  const bottom = Math.min(o.bottom, vh)
  const short = vh < 230
  const minTap = Math.ceil(44 / Math.max(0.5, o.css))

  const tabs = menuTabsBox(F, vw, menuTabsY(vh, o.safe?.top), o.tabKeys ?? o.keys)
  const totals = bestiaryTotals(o.kills, o.flags)
  const list = filteredBestiary(o.view.filter)
  const titleText = `BOOK ${totals.seen}/${totals.total}`

  // ---- Header row: tally + optional COMPLETE seal + SIDE A/B stamp + filter pills ----
  const sideB = Boolean(o.sideB)
  const canFlip = Boolean(o.flags['item:cassette'])
  const complete = totals.seen === totals.total
  const wantStamp = sideB || canFlip
  const sealText = 'COMPLETE'
  const stampText = sideB ? 'SIDE B' : 'SIDE A'
  const sealW = complete ? textW(F, sealText) + 8 : 0
  const stampW = wantStamp ? textW(F, stampText) + 6 : 0
  const badgesW = (complete ? 5 + sealW : 0) + (wantStamp ? (complete ? 4 : 5) + stampW : 0)

  const headY = tabs.y + tabs.h + (short ? 2 : 4)
  const pillH = Math.max(11, Math.min(13, Math.ceil(22 / Math.max(0.5, o.css))))
  const pillGap = 4
  const pillWidths = FILTER_LABELS.map(f => textW(F, f.text) + 6)
  const pillsTotalW = pillWidths.reduce((a, b) => a + b, 0) + pillGap * (FILTER_LABELS.length - 1)
  const titleW = textW(F, titleText)
  const headerMaxW = Math.min(across - 4, 344)
  const hx0 = left + Math.floor((across - headerMaxW) / 2)
  const sameRow = titleW + (canFlip ? badgesW : 0) + 8 + pillsTotalW <= headerMaxW
  const row1FitW = titleW + (titleW + badgesW <= across - 4 ? badgesW : wantStamp && titleW + 5 + stampW <= across - 4 ? 5 + stampW : 0)
  const titleX = sameRow ? hx0 : left + Math.floor((across - row1FitW) / 2)
  const title = label(F, titleText, titleX, headY + Math.floor((pillH - LINE) / 2))

  let fx = sameRow ? hx0 + headerMaxW - pillsTotalW : left + Math.floor((across - pillsTotalW) / 2)
  const fy = sameRow ? headY : headY + pillH + 2
  const firstFilterX = fx
  const filters: BookFilterBox[] = FILTER_LABELS.map((f, i) => {
    const w = pillWidths[i]!
    const box: Box = { x: fx, y: fy, w, h: pillH }
    const lx = fx + Math.floor((w - textW(F, f.text)) / 2)
    const ly = fy + Math.floor((pillH - LINE) / 2)
    const hitTop = sameRow ? Math.max(tabs.y + tabs.h, fy - 2) : fy - 1
    const hit: Box = { x: fx - 1, y: hitTop, w: w + 2, h: Math.min(bottom - hitTop, pillH + (sameRow ? 4 : 2)) }
    fx += w + pillGap
    return {
      id: f.id,
      label: label(F, f.text, lx, ly),
      box,
      hit,
      active: o.view.filter === f.id,
    }
  })

  // Optional crisp gold COMPLETE seal when 30/30 entries are recorded, and SIDE A/B cassette edition stamp.
  const badgeMaxX = sameRow ? firstFilterX - 4 : right - 2
  const badgeH = sameRow ? pillH : Math.min(pillH, LINE + 2)
  const badgeY = sameRow ? headY : headY + Math.floor((pillH - badgeH) / 2)
  const badgeMaxY = sameRow ? fy + pillH : fy - 1
  const badgeFitsY = badgeY >= tabs.y + tabs.h && badgeY + badgeH <= badgeMaxY

  let seal: BookLayout['seal'] = null
  if (complete && badgeFitsY) {
    const sealX = title.x + title.w + 5
    const needAfter = canFlip ? 4 + stampW : 0
    if (sealX + sealW + needAfter <= badgeMaxX) {
      const box: Box = { x: sealX, y: badgeY, w: sealW, h: badgeH }
      seal = { box, label: label(F, sealText, sealX + 4, badgeY + Math.floor((badgeH - LINE) / 2)) }
    }
  }

  let stamp: BookLayout['stamp'] = null
  if (wantStamp && badgeFitsY) {
    const stampX = seal ? seal.box.x + seal.box.w + 4 : title.x + title.w + 5
    if (stampX + stampW <= badgeMaxX) {
      const box: Box = { x: stampX, y: badgeY, w: stampW, h: badgeH }
      const hitX = Math.max(left, stampX - 1)
      const hitY = Math.max(tabs.y + tabs.h, badgeY - 2)
      const hit: Box = {
        x: hitX,
        y: hitY,
        w: Math.min(badgeMaxX - hitX, stampW + 2),
        h: Math.min(badgeMaxY - hitY, badgeH + 4),
      }
      stamp = { box, hit, label: label(F, stampText, stampX + 3, badgeY + Math.floor((badgeH - LINE) / 2)), interactive: canFlip }
    }
  }

  // ---- Footer: keyboard hints + PREV / page count / NEXT ----
  const last: BookLabel[] = []
  let footY = bottom
  if (o.keys) {
    const hint = canFlip
      ? (across >= 252 ? 'ESC RESUME · ARROWS PICK · V SIDE' : across >= 210 ? 'ESC RESUME · V SIDE' : 'ESC RESUME · ARROWS PICK')
      : (across >= 224 ? 'ESC RESUME · ARROWS PICK · ENTER FILTER' : 'ESC RESUME · ARROWS PICK')
    const hw = textW(F, hint)
    if (hw <= across - 4) {
      footY -= LINE + 1
      last.push(label(F, hint, left + Math.floor((across - hw) / 2), footY))
    }
  }
  const pagerH = Math.max(LINE + 4, Math.min(14, Math.ceil(24 / Math.max(0.5, o.css))))
  const pagerY = footY - pagerH - 2

  // ---- Content area between header and pager ----
  const bodyTop = fy + pillH + (short ? 3 : 5)
  const bodyBot = pagerY - 3
  const bodyH = Math.max(40, bodyBot - bodyTop)
  const contentW = Math.min(across - 4, 344)
  const cx0 = left + Math.floor((across - contentW) / 2)

  // Wide side-by-side layout when room for grid + detail panel on landscape screens; stacked layout on portrait phones.
  const wide = vw > vh && contentW >= 248 && bodyH >= 74
  const gap = wide ? 4 : 3
  let gridBox: Box
  let detailBox: Box | null
  if (wide) {
    const detailW = Math.min(144, Math.max(112, Math.floor(contentW * 0.42)))
    const gridW = contentW - detailW - gap * 2
    gridBox = { x: cx0, y: bodyTop, w: gridW, h: bodyH }
    detailBox = { x: cx0 + gridW + gap * 2, y: bodyTop, w: detailW, h: bodyH }
  } else {
    const detailH = bodyH >= 110 ? Math.min(76, Math.max(48, Math.floor(bodyH * 0.36))) : bodyH >= 80 ? 38 : 0
    const gridH = detailH > 0 ? bodyH - detailH - gap : bodyH
    gridBox = { x: cx0, y: bodyTop, w: contentW, h: gridH }
    detailBox = detailH > 0 ? { x: cx0, y: bodyTop + gridH + gap, w: contentW, h: detailH } : null
  }

  // ---- Compute grid columns & rows so every card looks crisp and stays comfortable to tap ----
  const cardMinW = Math.max(28, Math.min(38, minTap))
  const cardMinH = Math.max(24, Math.min(34, minTap))
  const cols = Math.max(2, Math.min(4, Math.floor((gridBox.w + gap) / (cardMinW + gap))))
  const rows = Math.max(1, Math.min(3, Math.floor((gridBox.h + gap) / (cardMinH + gap))))
  const perPage = cols * rows
  const pages = Math.max(1, Math.ceil(list.length / perPage))
  const cursor = list.length ? Math.max(0, Math.min(list.length - 1, o.view.cursor)) : 0
  const page = Math.max(0, Math.min(pages - 1, Math.floor(cursor / perPage)))
  const start = page * perPage

  const cellW = Math.min(wide ? 48 : 54, Math.floor((gridBox.w - gap * (cols - 1)) / cols))
  const cellH = Math.min(wide ? 42 : 38, Math.floor((gridBox.h - gap * (rows - 1)) / rows))
  const usedW = cols * cellW + gap * (cols - 1)
  const usedH = rows * cellH + gap * (rows - 1)
  const gx0 = gridBox.x + Math.floor((gridBox.w - usedW) / 2)
  const gy0 = gridBox.y + Math.floor((gridBox.h - usedH) / 2)

  const cards: BookCardBox[] = []
  for (let i = 0; i < perPage && start + i < list.length; i++) {
    const idx = start + i
    const entry = list[idx]!
    const col = i % cols
    const row = Math.floor(i / cols)
    const box: Box = { x: gx0 + col * (cellW + gap), y: gy0 + row * (cellH + gap), w: cellW, h: cellH }
    cards.push({
      index: idx,
      entry,
      count: bestiaryCount(o.kills, o.flags, entry.id),
      box,
      hit: box,
      selected: idx === cursor,
    })
  }

  // ---- Detail inspector for the selected entry ----
  let detail: BookDetailBox | null = null
  const chosen = list[cursor]
  if (detailBox && chosen) {
    const count = bestiaryCount(o.kills, o.flags, chosen.id)
    const pad = 5
    const innerX = detailBox.x + pad
    const innerY = detailBox.y + pad
    const innerW = detailBox.w - pad * 2
    const innerH = detailBox.h - pad * 2
    const known = count > 0
    const rawName = known ? chosen.name : '???'
    const badgeText = chosen.boss ? 'BOSS' : 'FOE'
    const slainText = known ? `SLAIN ${count}` : 'UNSEEN'
    const printThrough = Boolean(known && sideB && chosen.sideB)
    const loreText = !known ? 'DEFEAT THIS FOE TO RECORD IT.' : printThrough ? chosen.sideB! : chosen.flavor

    if (wide) {
      const pSize = Math.min(44, Math.max(22, Math.floor(innerH * (innerH < 96 ? 0.28 : 0.36))))
      const portrait: Box = { x: detailBox.x + Math.floor((detailBox.w - pSize) / 2), y: innerY, w: pSize, h: pSize }
      let dy = portrait.y + portrait.h + (innerH < 96 ? 3 : 5)
      const nameText = fitLine(F, rawName, innerW)
      const name = label(F, nameText, detailBox.x + Math.floor((detailBox.w - textW(F, nameText)) / 2), dy)
      dy += LINE + (innerH < 96 ? 2 : 3)
      const sw = textW(F, slainText)
      const badge = label(F, badgeText, innerX, dy)
      const slain = label(F, slainText, innerX + innerW - sw, dy)
      dy += LINE + (innerH < 96 ? 2 : 3)
      const habText = fitLine(F, chosen.habitat, innerW)
      const habitat = label(F, habText, innerX, dy)
      dy += LINE + (innerH < 96 ? 3 : 4)
      const avail = Math.max(0, detailBox.y + detailBox.h - pad - dy)
      const maxRows = Math.floor((avail + 2) / (LINE + 2))
      const flavor = wrapTight(F, loreText, innerW, maxRows).map((row, ri) => label(F, row, innerX, dy + ri * (LINE + 2)))
      detail = { entry: chosen, count, printThrough, box: detailBox, portrait, name, badge, slain, habitat, flavor }
    } else {
      const pSize = Math.min(32, Math.max(22, innerH - 2))
      const portrait: Box = { x: innerX, y: detailBox.y + Math.floor((detailBox.h - pSize) / 2), w: pSize, h: pSize }
      const tx = portrait.x + portrait.w + 5
      const tw = Math.max(24, detailBox.x + detailBox.w - pad - tx)
      let dy = innerY
      const sw = textW(F, slainText)
      const nameRoom = Math.max(18, tw - sw - 4)
      const nameText = fitLine(F, rawName, nameRoom)
      const name = label(F, nameText, tx, dy)
      const slain = label(F, slainText, tx + tw - sw, dy)
      dy += LINE + 2
      const badge = label(F, badgeText, tx, dy)
      const habX = tx + badge.w + 5
      const habRoom = Math.max(16, tx + tw - habX)
      const habText = fitLine(F, chosen.habitat, habRoom)
      const habitat = label(F, habText, habX, dy)
      dy += LINE + 3
      const avail = Math.max(0, detailBox.y + detailBox.h - pad - dy)
      const maxRows = Math.floor((avail + 2) / (LINE + 2))
      const flavor = wrapTight(F, loreText, tw, maxRows).map((row, ri) => label(F, row, tx, dy + ri * (LINE + 2)))
      detail = { entry: chosen, count, printThrough, box: detailBox, portrait, name, badge, slain, habitat, flavor }
    }
  }

  // ---- Pager row ----
  const countText = pages > 1 ? `${page + 1}/${pages}` : null
  const countLbl = countText ? label(F, countText, left + Math.floor((across - textW(F, countText)) / 2), pagerY + Math.floor((pagerH - LINE) / 2)) : null
  const makeWord = (text: string, x: number): BookWord => {
    const lbl = label(F, text, x, pagerY + Math.floor((pagerH - LINE) / 2))
    return { ...lbl, hit: hitPad({ x: lbl.x - 4, y: pagerY, w: lbl.w + 8, h: pagerH }, Math.min(minTap, 36), left, right, pagerY - 2, footY) }
  }
  const prev = page > 0 && countLbl ? makeWord('< PREV', Math.max(cx0, countLbl.x - 14 - textW(F, '< PREV'))) : null
  const next = page < pages - 1 && countLbl ? makeWord('NEXT >', Math.min(cx0 + contentW - textW(F, 'NEXT >'), countLbl.x + countLbl.w + 14)) : null

  return {
    wide, sideB, canFlip, tabs, title, seal, stamp, filters, cols, rows, perPage,
    totalEntries: list.length, complete, page, pages, cursor, cards, detail,
    prev, next, count: countLbl, last,
  }
}

export interface BookStampLayout {
  filter0Hit: Box
  stampHit: Box
  canFlip: boolean
  sideB: boolean
}

let lastBookStamp: BookStampLayout | null = null

/** Latest painted Monster Book SIDE A/B stamp geometry (logical canvas px) for `BookPageButtons.vue` & `bookShell.ts`. */
export function lastBookStampLayout(): BookStampLayout | null {
  return lastBookStamp
}

export interface BookPageOpts {
  keys: HudKeys
  view: BookView
  css: number
  deck: number | null
  safe?: { top?: number; left?: number; right?: number; bottom?: number }
  placed?: (layout: BookLayout) => void
}

/** Draw a monster portrait cleanly centered & scaled inside `box` (2× die-cut standee when available, else crisp 1× sprite). */
function drawPortrait(g: G, entry: BestiaryEntry, box: Box, known: boolean, hires: boolean) {
  const pad = 2
  const mw = Math.max(8, box.w - pad * 2)
  const mh = Math.max(8, box.h - pad * 2)
  const silColor = '#2d2352'

  let img: HTMLCanvasElement | null = null
  if (hires) {
    const pic = known ? getSideFolkPic(entry.sprite, false) : getSideFolkPic(entry.sprite, false, false, silColor)
    if (pic) img = pic.c
  }
  if (!img && hasSprite(entry.sprite)) {
    img = known ? sprite(entry.sprite) : silhouette(entry.sprite, silColor)
  }
  if (!img) {
    // Portrait still loading or dungeon chunk pending: crisp placeholder mark.
    g.fillStyle = known ? '#ffd23f' : '#4d3b7d'
    g.fillRect(Math.round(box.x + box.w / 2 - 2), Math.round(box.y + box.h / 2 - 2), 4, 4)
    return
  }
  const scale = Math.min(mw / img.width, mh / img.height, img.width <= 24 && img.height <= 24 ? 2 : 1)
  const dw = Math.max(4, Math.round(img.width * scale))
  const dh = Math.max(4, Math.round(img.height * scale))
  const dx = Math.round(box.x + (box.w - dw) / 2)
  const dy = Math.round(box.y + (box.h - dh) / 2)
  g.drawImage(img, dx, dy, dw, dh)
}

/** Paint a notched pixel-art panel frame matching Neon Shrine's HUD aesthetic. */
function paintFrame(g: G, b: Box, bg: string, rim: string) {
  g.fillStyle = bg
  g.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2)
  g.fillStyle = rim
  g.fillRect(b.x + 1, b.y, b.w - 2, 1)
  g.fillRect(b.x + 1, b.y + b.h - 1, b.w - 2, 1)
  g.fillRect(b.x, b.y + 1, 1, b.h - 2)
  g.fillRect(b.x + b.w - 1, b.y + 1, 1, b.h - 2)
}

export function drawBookPage(g: G, s: GameState, vw: number, vh: number, o: BookPageOpts, skin: HudSkin) {
  const F = hudFont(skin)
  const hires = (skin.density ?? 1) > 1
  const bottom = pageBottom(vh, o, o.css)
  const L = bookPageLayout(vw, vh, {
    kills: s.kills,
    flags: s.flags,
    view: o.view,
    sideB: o.view.sideB ?? (s.view === 'iso'),
    css: o.css,
    keys: !o.keys.touch,
    tabKeys: o.keys,
    bottom,
    safe: o.safe,
    font: F,
  })
  lastBookStamp = L.stamp?.interactive && L.filters[0]
    ? { filter0Hit: L.filters[0].hit, stampHit: L.stamp.hit, canFlip: L.canFlip, sideB: L.sideB }
    : null
  o.placed?.(L)

  // Veil & Esc-menu top tabs
  g.fillStyle = PAGE_VEIL
  g.fillRect(0, 0, vw, vh)
  drawMenuTabs(g, 'book', vw, L.tabs.y, o.keys, skin)

  // Header tally, 30/30 gold seal, Side A/B stamp & filter pills
  const sideB = L.sideB
  const complete = L.complete
  F.draw(g, L.title.text, L.title.x, L.title.y, complete ? skin.prize : sideB ? '#d8f6ff' : WHITE, skin.outline)
  if (L.seal) {
    const sb = L.seal.box
    paintFrame(g, sb, '#2b1e0a', skin.prize)
    g.fillStyle = '#fff1b0'
    g.fillRect(sb.x + 1, sb.y + 1, 1, 1)
    g.fillRect(sb.x + sb.w - 2, sb.y + 1, 1, 1)
    F.draw(g, L.seal.label.text, L.seal.label.x, L.seal.label.y, skin.prize, skin.outline)
  }
  if (L.stamp) {
    const st = L.stamp.box
    paintFrame(g, st, sideB ? '#0c1a36' : '#231747', sideB ? skin.cool : skin.hot)
    g.fillStyle = sideB ? skin.hot : skin.cool
    g.fillRect(st.x + 1, st.y + 1, 1, 1)
    g.fillRect(st.x + st.w - 2, st.y + st.h - 2, 1, 1)
    F.draw(g, L.stamp.label.text, L.stamp.label.x, L.stamp.label.y, sideB ? skin.cool : skin.hot, skin.outline)
  }

  for (const f of L.filters) {
    const activeRim = sideB ? skin.cool : skin.hot
    const activeFill = sideB ? '#142447' : '#231747'
    const idleFill = sideB ? '#0c132d' : '#120b28'
    paintFrame(g, f.box, f.active ? activeFill : idleFill, f.active ? activeRim : sideB ? '#2b4d78' : '#42316e')
    F.draw(g, f.label.text, f.label.x, f.label.y, f.active ? activeRim : DIM)
  }

  // Paginated monster card grid
  for (const c of L.cards) {
    const known = c.count > 0
    const rim = c.selected
      ? (sideB ? skin.cool : skin.hot)
      : c.entry.boss
        ? (known ? skin.prize : '#735828')
        : (known ? (sideB ? '#2f5d8f' : '#4e3f87') : (sideB ? '#1e2c54' : '#2d2152'))
    const fill = c.selected
      ? (sideB ? '#15244d' : '#25194d')
      : known
        ? (sideB ? '#0d1533' : '#150d30')
        : (sideB ? '#090e24' : '#0f0921')
    paintFrame(g, c.box, fill, rim)
    if (c.selected) {
      // Corner selection ticks
      g.fillStyle = sideB ? skin.hot : skin.cool
      g.fillRect(c.box.x + 1, c.box.y + 1, 2, 1)
      g.fillRect(c.box.x + c.box.w - 3, c.box.y + 1, 2, 1)
      g.fillRect(c.box.x + 1, c.box.y + c.box.h - 2, 2, 1)
      g.fillRect(c.box.x + c.box.w - 3, c.box.y + c.box.h - 2, 2, 1)
    }
    const pBox: Box = { x: c.box.x + 2, y: c.box.y + 2, w: c.box.w - 4, h: c.box.h - (known ? 9 : 4) }
    drawPortrait(g, c.entry, pBox, known, hires)
    if (known) {
      const tag = `X${c.count}`
      const tw = textW(F, tag)
      F.draw(g, tag, c.box.x + c.box.w - 2 - tw, c.box.y + c.box.h - LINE - 1, c.entry.boss ? skin.prize : skin.cool)
    } else if (c.entry.boss) {
      // Subtle crown dot marking an unseen boss slot
      g.fillStyle = '#735828'
      g.fillRect(c.box.x + c.box.w - 4, c.box.y + 2, 2, 2)
    }
  }

  // Detail inspector panel
  if (L.detail) {
    const d = L.detail
    const known = d.count > 0
    const detailBg = sideB ? '#0b122b' : '#140c2d'
    const detailRim = d.entry.boss && known ? skin.prize : sideB ? skin.cool : '#4b3b82'
    paintFrame(g, d.box, detailBg, detailRim)
    if (sideB) {
      // Crisp carbon-copy cyan/magenta top rim rule inside the detail frame.
      g.fillStyle = skin.hot
      g.fillRect(d.box.x + 2, d.box.y + 1, Math.max(4, Math.floor((d.box.w - 4) * 0.35)), 1)
      g.fillStyle = skin.cool
      g.fillRect(d.box.x + 2 + Math.max(4, Math.floor((d.box.w - 4) * 0.35)), d.box.y + 1, d.box.w - 4 - Math.max(4, Math.floor((d.box.w - 4) * 0.35)), 1)
    }
    paintFrame(g, d.portrait, sideB ? '#070d22' : '#0d0720', known ? (d.entry.boss ? skin.prize : skin.cool) : (sideB ? '#24416b' : '#35275c'))
    drawPortrait(g, d.entry, d.portrait, known, hires)
    if (sideB) {
      // Subtle 2px phosphor scanlines across the Side B portrait frame.
      g.fillStyle = 'rgba(47, 243, 255, 0.12)'
      for (let sy = d.portrait.y + 1; sy < d.portrait.y + d.portrait.h - 1; sy += 2) {
        g.fillRect(d.portrait.x + 1, sy, d.portrait.w - 2, 1)
      }
    }
    if (!known) {
      const qx = d.portrait.x + Math.floor((d.portrait.w - textW(F, '?')) / 2)
      const qy = d.portrait.y + Math.floor((d.portrait.h - LINE) / 2)
      F.draw(g, '?', qx, qy, '#6d58a8', skin.outline)
    }
    F.draw(g, d.name.text, d.name.x, d.name.y, known ? WHITE : DIM, skin.outline)
    F.draw(g, d.badge.text, d.badge.x, d.badge.y, d.entry.boss ? skin.prize : skin.cool)
    F.draw(g, d.slain.text, d.slain.x, d.slain.y, known ? skin.hot : QUIET)
    F.draw(g, d.habitat.text, d.habitat.x, d.habitat.y, DIM)
    const flavorColor = !known ? QUIET : d.printThrough ? skin.cool : skin.text
    for (const row of d.flavor) F.draw(g, row.text, row.x, row.y, flavorColor, d.printThrough ? skin.outline : undefined)
  }

  // Pager & hint footer
  if (L.count) F.draw(g, L.count.text, L.count.x, L.count.y, DIM)
  if (L.prev) F.draw(g, L.prev.text, L.prev.x, L.prev.y, skin.cool)
  if (L.next) F.draw(g, L.next.text, L.next.x, L.next.y, skin.cool)
  for (const l of L.last) F.draw(g, l.text, l.x, l.y, QUIET)
}
