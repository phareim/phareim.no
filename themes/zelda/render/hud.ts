/**
 * The heads-up display, drawn in logical pixels on the UI layer: hearts,
 * the B-item box, bits/bombs/keys, the area banner, the dialog box, the
 * menu's tabs and MOVES page, and the start-over question.
 */
import type { GameState, World } from '../types'
import { KEYBOARD_KEYS, TOUCH_KEYS, shortKeys, subst, type HudKeys } from '../keys'
import { drawText, textWidth, wrapText, GLYPH_H } from '../../base/pixel/font'
import { sprite } from './sheet'
import { hasBigKey, keyCount, mapDef } from '../engine/map'
import { heldMessage, nearRecipient } from '../engine/echo'
import { sideStage } from './sideStage'
import { asksChoice } from '../engine/game'
import { itemIconName } from './itemIcon'
import { ARTS, MOVES, type ArtId, type MoveId } from '../types'
import { artRest, isArt, knowsArt, mastered, moveCount } from '../engine/moves'
import { PAGE_VEIL } from './mapPage'

type G = CanvasRenderingContext2D

/**
 * What a painter has inked, in the HUD's logical px: x, y, wide, high. The screen is as large as a phone has pixels and
 * the HUD is a few small things on it, so only these are laid on it (`hudPaint` in renderer.ts, which gives each a
 * little air for its edge and its shade). A painter that covers the screen, or does not know, says null: all of it is laid then.
 */
export type Box = [x: number, y: number, w: number, h: number]
export const NOTHING: Box = [0, 0, 0, 0]
/** The box round two of them. */
export function around(a: Box, b: Box): Box {
  if (!a[2] || !b[2]) return a[2] ? a : b
  const x = Math.min(a[0], b[0])
  const y = Math.min(a[1], b[1])
  return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y]
}

/**
 * A skin's own lettering, measured and placed in the HUD's logical pixels
 * like the 5×7 font (y is the top of a seven-row line box), whatever it is
 * drawn with.
 */
export interface HudFont {
  width(text: string): number
  wrap(text: string, maxWidth: number): string[]
  draw(g: G, text: string, x: number, y: number, color: string, shadow?: string): void
}

/** The 5×7 pixel font every skin wears unless it brings its own. */
const PIXEL_FONT: HudFont = { width: textWidth, wrap: wrapText, draw: drawText }

/** The lettering a skin's text is drawn with. */
export function hudFont(skin?: HudSkin): HudFont {
  return skin?.font ?? PIXEL_FONT
}

/**
 * How the HUD is dressed. Each view may bring its own: the classic neon
 * boxes, the 16-bit gradient windows of the isometric view. The layout is the same in all of them.
 */
export interface HudSkin {
  /** A panel: the dialog box, the pause screen's box, the item box, a label's plate. `tone`: the edge is the hot colour or the cool one. */
  panel(g: G, x: number, y: number, w: number, h: number, tone?: 'hot' | 'cool'): void
  /**
   * Canvas pixels per logical pixel (none: 1). At 2 the layout is the same,
   * in logical pixels, on a canvas scaled 2×: the skin's panels, lettering
   * and icons are drawn at half-pixel detail (`hudLayer` in renderer.ts).
   */
  density?: 1 | 2
  /** Its own lettering (none: the 5×7 pixel font). */
  font?: HudFont
  /** A sprite as this skin shows it, drawn at the sprite's own logical size (none: the sprite itself). */
  icon?(name: string): HTMLCanvasElement
  /** The mark in the corner of a dialog line that has more after it; (x, y) is where the classic arrow's top-left is (none: that arrow, blinking). */
  more?(g: G, x: number, y: number, time: number): void
  /** The pointer at the answer picked; (x, y) is the top-left of the eight pixels left of the answer (none: a '>'). */
  pointer?(g: G, x: number, y: number, time: number): void
  /** The heart pieces found so far (0–4), at (x, y) after their label (none: four squares). */
  pieces?(g: G, x: number, y: number, have: number): void
  /** The hearts drawn this much larger than their sprite (none: 1), and this far apart (none: 9 logical px). */
  heartScale?: number
  heartStep?: number
  /** The hearts as this skin cuts them, `left` halves there (0 to 2), 10 by 9 px with an edge outside the sprite's own 8 by 7; `last`: he is down to this one (none: the sprites, and `heartEdge`). */
  heart?(left: number, last: boolean): HTMLCanvasElement
  /** What lies behind the hearts and the counters, `last` with only one heart left (none: a dark tray). */
  tray?(g: G, x: number, y: number, w: number, h: number, last: boolean): void
  /** A known speaker's name ("KEEPER: …") goes on a plate on the dialog box's edge instead of in front of the line. */
  plate?: boolean
  /** The strip a name stands on, and an answer pointed at, with the ink on it, its shadow and a key's (none: a cool panel, the prize's ink). */
  label?: { draw(g: G, x: number, y: number, w: number, h: number): void; text: string; shadow: string; key: string }
  /** Its panels are of a light card: what is written on one has these inks, never those below. */
  card?: { text: string; dim: string; shadow?: string }
  /** The place's name, or what he was given, `t` seconds after it came up, 2.2 in all (none: a panel that fades). `still`: reduced motion. */
  banner?(g: G, text: string, t: number, vw: number, vh: number, still: boolean): Box
  /** A dialog box at the top of the screen starts under the hearts and the counters instead of on them, when the hero leaves it the room. */
  underHud?: boolean
  /** The skin worn in its place on a screen too coarse for its density (a screen scale of 1), where it has no finer pixel to draw with. */
  coarse?: () => HudSkin
  /** Body text and the shadow under it (none: no shadow). */
  text: string
  shadow?: string
  /** Secondary text, and text that is switched off. */
  dim: string
  faint: string
  hot: string
  cool: string
  prize: string
  ok: string
  /** Under text that lies straight on the world. */
  outline: string
  /** Over the stopped world on the pause screen. */
  veil: string
  /** An empty slot, and a heart piece not yet found. */
  slot: string
  off: string
}

function neonPanel(g: G, x: number, y: number, w: number, h: number, tone: 'hot' | 'cool' = 'hot') {
  g.fillStyle = 'rgba(11,6,22,0.86)'
  g.fillRect(x, y, w, h)
  g.fillStyle = tone === 'hot' ? '#ff2fa0' : '#2ff3ff'
  g.fillRect(x + 1, y, w - 2, 1)
  g.fillRect(x + 1, y + h - 1, w - 2, 1)
  g.fillRect(x, y + 1, 1, h - 2)
  g.fillRect(x + w - 1, y + 1, 1, h - 2)
  g.fillStyle = 'rgba(47,243,255,0.35)'
  g.fillRect(x + 2, y + 2, w - 4, 1)
}

/** The classic view's neon boxes. */
export const NEON_SKIN: HudSkin = {
  panel: neonPanel,
  underHud: true,
  text: '#fff4ff', shadow: '#3a1a4a', dim: '#b9a8d9', faint: '#4a3d68',
  hot: '#ff2fa0', cool: '#2ff3ff', prize: '#ffd23f', ok: '#b6ff4a',
  outline: '#0b0616', veil: 'rgba(11,6,22,0.78)', slot: 'rgba(47,243,255,0.08)', off: '#3a2a5a',
}

/** The whole-number scale that puts at least 13×11 tiles of logical px on a screen (`W`, `H` in device px) and at most 30 across: the grid the ending's pictures are drawn for. */
export function screenGrid(W: number, H: number): number {
  let scale = Math.max(1, Math.floor(Math.min(W / (13 * 16), H / (11 * 16))))
  while (W / scale > 30 * 16) scale++
  return scale
}

/**
 * The HUD's scale for a screen: that grid, and on an upright phone a larger one, up to 2 CSS px a logical px (a
 * capital letter then stands 14 high, as on a phone on its side) while the narrowest layout has room: the letters
 * are one size at any ratio.
 */
export function hudGrid(W: number, H: number, dpr: number): number {
  let scale = screenGrid(W, H)
  if (H > W && W / dpr <= 540) while (scale < 2 * dpr && Math.ceil(W / (scale + 1)) >= HUD_MIN_W) scale++
  return scale
}

/**
 * The HUD's whole-number scale (device px per logical px) for a skin. A skin
 * at density 2 needs an even one, so each of its half pixels is a whole
 * number of device pixels: on an odd screen scale it takes the next even one
 * up when the layout still has room at that size (the lettering then stays as
 * large as the classic HUD's on a phone), else the one below, 2 at least.
 * `W`, `H`: the screen in device px.
 */
export function hudScale(scale: number, W: number, H: number, density = 1): number {
  if (density < 2 || scale % 2 === 0) return scale
  const up = scale + 1
  if (Math.ceil(W / up) >= HUD_MIN_W && Math.ceil(H / up) >= HUD_MIN_H) return up
  return Math.max(2, scale - 1)
}
/** The smallest logical area the layout is drawn for: the menu's pages across, and from its tabs to their last line (the classic view never shows less than 176 rows either). */
const HUD_MIN_W = 176
const HUD_MIN_H = 176

/** A sprite at (x, y), as the skin shows it. */
function icon(g: G, skin: HudSkin, name: string, x: number, y: number) {
  const spr = sprite(name)
  if (skin.icon) g.drawImage(skin.icon(name), x, y, spr.width, spr.height)
  else g.drawImage(spr, x, y)
}

/** The edge of the classic heart, as runs of px (x, y, how many), and the column its right half begins on. */
const HEART_EDGE: ReadonlyArray<readonly [number, number, number]> = [[1, 0, 2], [4, 0, 2], [0, 1, 1], [3, 1, 1], [6, 1, 1], [0, 2, 1], [6, 2, 1], [0, 3, 1], [7, 3, 1], [1, 4, 1], [6, 4, 1], [2, 5, 1], [5, 5, 1], [3, 6, 2]]
const HEART_HALF = 4
/** What a lost heart is edged with: seen on a dark world, quieter than a heart that is there. */
const HOLLOW = '#7768b6'

function heartEdge(g: G, x: number, y: number, color: string, from = 0) {
  g.fillStyle = color
  for (const [dx, dy, w] of HEART_EDGE) if (dx >= from) g.fillRect(x + dx, y + dy, w, 1)
}

/** The row under the hearts' (`rows` of them, ten in each) and the counters'. */
const underHearts = (rows: number, skin: HudSkin) => 4 + rows * (skin.heartStep ?? 9) + 2

/** `still`: reduced motion, where the last heart keeps its light edge and neither bobs nor blinks. */
export function drawHud(g: G, s: GameState, vw: number, time: number, touch: boolean, skin: HudSkin = NEON_SKIN, world?: World, still = false): Box {
  const h = s.hero
  const inv = s.inv
  const F = hudFont(skin)
  // Hearts (top-left), up to 10 per row.
  const hearts = Math.ceil(h.maxHp / 2)
  const low = h.hp <= 2
  const step = skin.heartStep ?? 9
  const hs = skin.heartScale ?? 1
  const cy = underHearts(Math.ceil(hearts / 10), skin) + Math.round(7 * (hs - 1))
  const keys = keyCount(s)
  const showKeys = keys > 0 || s.map.ring !== 'shrine' || s.map.id === 'shrine'
  const showBigKey = hasBigKey(s)
  const bitsText = String(inv.bits).padStart(3, '0')
  const bombsText = inv.bombBag ? String(inv.bombs).padStart(2, '0') : ''
  const keysText = showKeys ? String(keys).padStart(1, '0') : ''
  let countersEnd = 4 + 10 + F.width(bitsText) + 6
  if (inv.bombBag) countersEnd += 10 + F.width(bombsText) + 6
  if (showKeys) countersEnd += 10 + F.width(keysText) + 6
  if (showBigKey) countersEnd += 12
  const heartsEnd = 4 + Math.min(hearts, 10) * step
  const jumps = !!world && mapDef(world, s.map.id)?.kind === 'side'
  const box = !touch && (jumps || !!inv.selected)
  const bx = Math.max(heartsEnd, countersEnd) + 4

  // Subtle dark notched-corner readability tray behind hearts + counters so bright neon roofs never swallow the HUD.
  // Dynamically tracks `cy + 8` so both 1-row (<=10) and 2-row (11+) heart racks fit cleanly.
  const trayW = Math.min(box ? bx - 4 : vw - 4, Math.max(heartsEnd, countersEnd - 2) + 1)
  const trayH = cy + 8
  if (skin.tray) skin.tray(g, 1, 1, trayW + 1, trayH + 1, low && h.hp > 0)
  else if (trayW > 4) {
    g.fillStyle = 'rgba(11,6,22,0.56)'
    g.fillRect(3, 2, trayW - 2, trayH)
    g.fillRect(2, 3, trayW, trayH - 2)
  }

  for (let i = 0; i < hearts; i++) {
    const hp = h.hp - i * 2
    const name = hp >= 2 ? 'hud_heart_full' : hp === 1 ? 'hud_heart_half' : 'hud_heart_empty'
    const x = 4 + (i % 10) * step
    const last = low && hp > 0
    const y = 4 + Math.floor(i / 10) * step - (last && !still && Math.floor(time * 4) % 2 === 0 ? 1 : 0)
    if (skin.heart) { g.drawImage(skin.heart(Math.max(0, Math.min(2, hp)), last), x - 1, y - 1); continue }
    if (hs === 1) icon(g, skin, name, x, y)
    else { const spr = sprite(name); g.drawImage(skin.icon ? skin.icon(name) : spr, x, y, spr.width * hs, spr.height * hs) }
    if (skin.icon || hs !== 1) continue
    // What is lost is a hollow heart with an edge; the last one left is edged in light, slowly on and off.
    if (hp < 2) heartEdge(g, x, y, HOLLOW, hp === 1 ? HEART_HALF : 0)
    if (last && (still || Math.floor(time * 2) % 2 === 0)) heartEdge(g, x, y, skin.text)
  }
  // Counters row under the hearts.
  let cx = 4
  const counter = (name: string, t: string, color = skin.text) => {
    icon(g, skin, name, cx, cy)
    F.draw(g, t, cx + 10, cy + 1, color, skin.outline)
    cx += 10 + F.width(t) + 6
  }
  counter('hud_bit', bitsText, skin.ok)
  if (inv.bombBag) counter('hud_bomb', bombsText)
  if (showKeys) counter('hud_key', keysText, skin.prize)
  if (showBigKey) { icon(g, skin, 'hud_bigkey', cx, cy); cx += 12 }

  // B-item box right of the hearts (touch shows it on the B button instead;
  // its pause chip owns the top-right corner). An art resting shows dim, its rest filling a bar under it.
  // (On a side map B is the jump, whatever is owned.)
  if (box) {
    skin.panel(g, bx, 3, 22, 22, 'cool')
    const item = itemIconName(s)
    const rest = jumps ? 1 : isArt(inv.selected) ? artRest(s, inv.selected) : 1
    if (rest < 1) g.globalAlpha = 0.35
    const jump = jumps ? sideStage()?.jumpIcon() : null
    if (jump) g.drawImage(jump, bx + 3, 6)
    else if (!jumps) icon(g, skin, item, bx + 11 - sprite(item).width / 2, 6)
    g.globalAlpha = 1
    if (rest < 1) {
      g.fillStyle = skin.off
      g.fillRect(bx + 3, 21, 16, 2)
      g.fillStyle = skin.cool
      g.fillRect(bx + 3, 21, Math.round(16 * rest), 2)
    }
    // S9 ("IS IT ON?"): glowing red REC LED dot on the Dictaphone box while carrying a voice message.
    const tape = !jumps && inv.selected === 'echo' ? heldMessage(s) : null
    if (tape) {
      const near = nearRecipient(s, tape)
      const bright = still ? true : near ? Math.floor(time * 4) % 2 === 0 : Math.floor(time * 2) % 2 === 0
      const dx = bx + 16
      const dy = 6
      g.fillStyle = skin.outline
      g.fillRect(dx - 1, dy, 5, 3)
      g.fillRect(dx, dy - 1, 3, 5)
      g.fillStyle = bright ? '#ff2a55' : '#9c1b3a'
      g.fillRect(dx, dy, 3, 3)
      if (bright) {
        g.fillStyle = near ? '#fff0f4' : '#ff9ab0'
        g.fillRect(dx, dy, 1, 1)
      }
    }
  }
  const tray: Box = [2, 2, trayW, trayH]
  return box ? around(tray, [bx, 3, 22, 22]) : tray
}

/** How long a banner is up (seconds). */
export const BANNER_TIME = 2.2

export function drawBanner(g: G, text: string, t: number, vw: number, vh: number, skin: HudSkin = NEON_SKIN, still = false): Box {
  const a = Math.min(1, t * 3, (BANNER_TIME - t) * 2)
  if (a <= 0) return NOTHING
  if (skin.banner) return skin.banner(g, text, t, vw, vh, still)
  const F = hudFont(skin)
  g.globalAlpha = a
  const w = F.width(text)
  const x = Math.round((vw - w) / 2)
  const y = Math.round(vh * 0.22)
  if (skin === NEON_SKIN) {
    g.fillStyle = 'rgba(11,6,22,0.6)'
    g.fillRect(x - 8, y - 5, w + 16, GLYPH_H + 10)
    drawText(g, text, x, y, '#fff4ff', '#ff2fa0')
    g.fillStyle = '#ff2fa0'
    g.fillRect(x - 8, y + GLYPH_H + 4, w + 16, 1)
    g.fillStyle = '#2ff3ff'
    g.fillRect(x - 8, y - 5, w + 16, 1)
  } else {
    skin.panel(g, x - 8, y - 5, w + 16, GLYPH_H + 10, 'hot')
    F.draw(g, text, x, y, skin.text, skin.shadow)
  }
  g.globalAlpha = 1
  return [x - 8, y - 5, w + 16, GLYPH_H + 10]
}

/** A line that opens with a name: "KEEPER: …". */
const SPEAKER = /^([A-ZÆØÅ0-9][A-ZÆØÅ0-9 .'-]{1,15}):\s+(?=\S)/

/**
 * The name a spoken line opens with and the line without it, when the name
 * is the speaker's: `who` is who is talking (an NPC's look, null for a sign
 * or a thought), `first` the line their talk opened with. The name counts
 * when it is the speaker's own or the one the talk opened with (a barmaid's
 * lines say BARTENDER); a heading further in ("TODAY: …") is not a name.
 */
export function speakerOf(line: string, who: string | null | undefined, first = line): { name: string; body: string } | null {
  if (!who) return null
  const m = SPEAKER.exec(line)
  if (!m) return null
  const name = m[1]!
  if (name !== who.toUpperCase() && SPEAKER.exec(first)?.[1] !== name) return null
  return { name, body: line.slice(m[0].length) }
}

/** The most rows of text any line of a talk wraps to in a box, per talk (its lines are one array for as long as it lasts), font and width. */
const tallest = new WeakMap<readonly string[], { font: HudFont; inner: number; keys: string; rows: number }>()

function tallestRows(lines: readonly string[], who: string | null | undefined, plate: boolean, F: HudFont, inner: number, keys: HudKeys): number {
  const hit = tallest.get(lines)
  // The key names are part of the lines ("PRESS {A}").
  const named = [keys.a, keys.b, keys.cycle, keys.roll, ...Object.values(keys.menu ?? {})].join('|')
  if (hit && hit.font === F && hit.inner === inner && hit.keys === named) return hit.rows
  let rows = 1
  for (const raw of lines) {
    const line = subst(raw, keys)
    const said = plate ? speakerOf(line, who, lines[0]) : null
    rows = Math.max(rows, F.wrap(said ? said.body : line, inner).length)
  }
  tallest.set(lines, { font: F, inner, keys: named, rows })
  return rows
}

/** How wide a talk's box is and what its words keep off its sides: on an upright phone nearly the screen and a little less, so that three rows of large letters still hold a page. */
export const dialogWidth = (vw: number) => Math.min(vw - 4, 280)
export const dialogPad = (vw: number) => (vw < 220 ? 6 : 8)

/**
 * Dialog box: typed text, wrapped, bottom or top depending on the hero.
 * `free`: the columns the HUD leaves at the top, from and to, when it is up.
 */
export function drawDialog(g: G, s: GameState, vw: number, vh: number, heroScreenY: number, keys: HudKeys, time: number, skin: HudSkin = NEON_SKIN, free: readonly [number, number] | null = null): Box {
  const d = s.dialog
  if (!d) return NOTHING
  const F = hudFont(skin)
  const ink = { ...skin, ...skin.card }
  const line = subst(d.lines[d.line] ?? '', keys)
  const w = dialogWidth(vw)
  const pad = dialogPad(vw)
  const inner = w - 2 * pad
  // A skin with name plates lifts "KEEPER: " off the front of a known speaker's line; the letters still take their time to type.
  const named = skin.plate ? speakerOf(line, d.who, d.lines[0]) : null
  const body = named ? named.body : line
  const wrapped = F.wrap(body, inner)
  // An exit's last line asks YES / NO on a row of its own, YES in the left half and NO in the right (touch taps a half).
  const asks = asksChoice(d)
  const textH = wrapped.length * (GLYPH_H + 4)
  const h = textH + 14 + (asks ? GLYPH_H + 8 : 0)
  let x = Math.round((vw - w) / 2)
  const top = heroScreenY > vh * 0.58
  let y = top ? 8 : vh - h - 8
  // On a wide screen beside the hearts, at the top of it: lower it would lie on whoever stands across the room.
  if (top && free && Math.max(x, free[0] + 3) + w <= free[1] - 2) x = Math.max(x, free[0] + 3)
  else if (top && skin.underHud && s.inv.sword) {
    // Under the hearts, the counters and the item box, if the tallest box this talk will show (its plate and a question's row with it) still ends well over the hero's head: the box then stays where it is from line to line.
    const under = underHearts(Math.ceil(Math.ceil(s.hero.maxHp / 2) / 10), skin) + 9 + 6
    const reach = tallestRows(d.lines, d.who, !!skin.plate, F, inner, keys) * (GLYPH_H + 4) + 14 + (d.ask || d.after?.exit ? GLYPH_H + 8 : 0) + (skin.plate ? 10 : 0)
    if (under + Math.max(h, reach) <= heroScreenY - 26) y = under
    // No room there: they step away while the box has their place, as the corner does. (Nothing else is drawn on those rows: the labels keep under them.)
    else g.clearRect(0, 0, vw, under)
  }
  skin.panel(g, x, y, w, h, 'hot')
  const inked: Box = [x, y - 9, w, h + 18]
  if (named) {
    // The plate rides the box's edge on the side away from the screen's: over a box at the bottom, under one at the top.
    const name = named.name
    const pw = F.width(name) + 12
    const py = top ? y + h - 4 : y - 9
    if (skin.label) skin.label.draw(g, x + 6, py, pw, GLYPH_H + 6)
    else skin.panel(g, x + 6, py, pw, GLYPH_H + 6, 'cool')
    F.draw(g, name, x + 12, py + 3, skin.label?.text ?? skin.prize, skin.label?.shadow ?? skin.shadow)
  }
  // The engine types the line as it is written; a key's name in its place may be longer ({B} is THE ITEM BUTTON on
  // touch), so the line is all there as soon as either length is reached.
  const done = d.chars >= Math.min(line.length, (d.lines[d.line] ?? '').length)
  // The line is typed at the pace of the whole of it, name and all, so the body starts at once and ends when the line does.
  let left = done ? line.length : Math.floor(named ? d.chars * body.length / line.length : d.chars)
  for (let i = 0; i < wrapped.length; i++) {
    const text = wrapped[i]!
    const shown = text.slice(0, Math.max(0, left))
    left -= text.length + 1
    F.draw(g, shown, x + pad, y + 8 + i * (GLYPH_H + 4), ink.text, ink.shadow)
  }
  if (asks) {
    if (!done) return inked
    const row = y + 8 + textH + 4
    const answers = d.ask?.options ?? ['YES', 'NO']
    answers.forEach((label, i) => {
      const on = (d.choice ?? 0) === i
      const cx = x + Math.round(w * (i === 0 ? 0.3 : 0.7))
      const tx = Math.round(cx - F.width(label) / 2)
      // The answer pointed at has a strip under it, as a name has.
      const tape = on ? skin.label : undefined
      tape?.draw(g, tx - 12, row - 3, F.width(label) + 16, GLYPH_H + 6)
      F.draw(g, label, tx, row, tape?.text ?? (on ? skin.cool : ink.dim), tape?.shadow ?? (on && skin.shadow ? skin.outline : undefined))
      if (!on) return
      if (skin.pointer) skin.pointer(g, tx - 8, row, time)
      else F.draw(g, '>', tx - 8, row, tape?.text ?? skin.cool)
    })
    return inked
  }
  if (!done) return inked
  if (skin.more) skin.more(g, x + w - 11, y + h - 7, time)
  else if (Math.floor(time * 3) % 2 === 0) {
    g.fillStyle = skin.cool
    g.fillRect(x + w - 11, y + h - 7, 5, 1)
    g.fillRect(x + w - 10, y + h - 6, 3, 1)
    g.fillRect(x + w - 9, y + h - 5, 1, 1)
  }
  return inked
}

/** The NEW GAME machine's "start over?" question, over the stopped world until answered. */
function drawConfirmReset(g: G, vw: number, vh: number, keys: HudKeys, skin: HudSkin) {
  const w = Math.min(vw - 16, 240)
  const x = Math.round((vw - w) / 2)
  const F = hudFont(skin)
  const lines = F.wrap('YOUR QUEST, ITEMS AND HEARTS WILL BE GONE, HERE AND ON YOUR PILOT. YOUR BEST TIME STAYS.', w - 16)
  const h = 20 + lines.length * 10
  let y = Math.max(8, Math.round(vh / 2 - h / 2 - 14))
  const title = 'START OVER?'
  F.draw(g, title, Math.round((vw - F.width(title)) / 2), y, skin.hot, skin.outline)
  y += 14
  skin.panel(g, x, y, w, h, 'hot')
  lines.forEach((l, i) => F.draw(g, l, x + 8, y + 10 + i * 10, (skin.card ?? skin).text))
  const hint = keys.touch ? 'YES OR NO BELOW' : 'Y YES   N NO'
  F.draw(g, hint, Math.round((vw - F.width(hint)) / 2), y + h + 8, skin.dim)
}

/** The menu's pages. */
export type MenuPage = 'items' | 'moves' | 'map' | 'book' | 'log' | 'keys'

/**
 * The row the menu's tabs stand on, on every page: a small margin under the safe area, smaller on a short screen.
 */
export const menuTabsY = (vh: number, safeTop = 0) => safeTop + (vh < 340 ? 2 : 4)

const TAB_NAMES: Record<MenuPage, string> = { items: 'ITEMS', moves: 'MOVES', map: 'MAP', book: 'BOOK', log: 'LOG', keys: 'KEYS' }

/** The pages there are, in the menu's order. KEYS is a keyboard's: there is none on the touch deck. */
export const menuPages = (touch: boolean): MenuPage[] => (touch ? ['items', 'moves', 'map', 'book', 'log'] : ['items', 'moves', 'map', 'book', 'log', 'keys'])

/** What the tabs read of the keys; or whether there is a keyboard at all, with its first keys. */
export type TabKeys = boolean | Pick<HudKeys, 'touch' | 'menu'>
/** The least room between two tabs that say their keys, and the margin their row keeps. */
const TAB_GAP = 6

/**
 * Where each of the menu's tabs stands in the row at `y`, in the menu's order. Beside a keyboard each says its key,
 * if every key's name is one letter and the row fits so; else the pages' names alone.
 */
export function menuTabs(F: Pick<HudFont, 'width'>, vw: number, y: number, keys: TabKeys) {
  const k = typeof keys === 'boolean' ? (keys ? KEYBOARD_KEYS : TOUCH_KEYS) : keys
  const pages = menuPages(!!k.touch)
  const width = (labels: string[]) => labels.reduce((a, t) => a + F.width(t), 0)
  let labels = pages.map(p => TAB_NAMES[p])
  if (!k.touch) {
    const menu = k.menu ?? KEYBOARD_KEYS.menu
    const lettered = pages.map(p => `${menu[p]} ${TAB_NAMES[p]}`)
    if (pages.every(p => menu[p].length === 1) && width(lettered) + TAB_GAP * (pages.length - 1) <= vw - 4) labels = lettered
  }
  const words = width(labels)
  const gap = Math.min(18, Math.max(TAB_GAP, Math.floor((vw - words) / pages.length)))
  let x = Math.round((vw - words - gap * (pages.length - 1)) / 2)
  return pages.map((id, i) => {
    const label = labels[i]!
    const tab = { id, label, x, y, w: Math.ceil(F.width(label)), h: 10 }
    x += tab.w + gap
    return tab
  })
}

/** The box round the whole row of tabs, as the pages' layouts keep clear of it. */
export function menuTabsBox(F: Pick<HudFont, 'width'>, vw: number, y: number, keys: TabKeys) {
  const tabs = menuTabs(F, vw, y, keys)
  const last = tabs[tabs.length - 1]!
  return { x: tabs[0]!.x, y, w: last.x + last.w - tabs[0]!.x, h: last.h }
}

/** The menu's pages, side by side over it, the one open lit: ITEMS, MOVES, MAP, LOG and, beside a keyboard, KEYS. Returns the y under them. */
export function drawMenuTabs(g: G, page: MenuPage, vw: number, y: number, keys: HudKeys, skin: HudSkin): number {
  const F = hudFont(skin)
  for (const t of menuTabs(F, vw, y, keys)) {
    const on = t.id === page
    F.draw(g, t.label, t.x, y, on ? skin.hot : skin.dim, on ? skin.outline : undefined)
    if (on) { g.fillStyle = skin.hot; g.fillRect(t.x, y + GLYPH_H + 2, t.w, 1) }
  }
  return y + 14
}

/** The NEW GAME machine's question over the stopped world. (The menu's pages: `itemsPage.ts`, `drawMoves`, `mapPage.ts`, `logPage.ts`.) */
export function drawPause(g: G, vw: number, vh: number, keys: HudKeys, skin: HudSkin = NEON_SKIN) {
  g.fillStyle = skin.veil
  g.fillRect(0, 0, vw, vh)
  drawConfirmReset(g, vw, vh, keys, skin)
}

/** How long the view strip stays up after a change (seconds). */
export const STRIP_TIME = 2.6

/**
 * The view strip: every way the world can be shown, side by side, the one in
 * use lit. It comes up when the viewfinder on the square turns the view and
 * goes again, so a visitor sees that there is a round to go. (The pause
 * screen, where the views are chosen, names the view itself.)
 */
export function drawViewStrip(g: G, strip: { views: ReadonlyArray<{ name: string; tag: string }>; at: number; t: number }, vw: number, vh: number, touch: boolean, skin: HudSkin = NEON_SKIN): Box {
  const n = strip.views.length
  if (!n || strip.t >= STRIP_TIME) return NOTHING
  const F = hudFont(skin)
  const cardW = (v: { name: string; tag: string }) => Math.ceil(Math.max(F.width(v.name), F.width(v.tag))) + 12
  const gap = 3
  // Every view in a row when they fit; else the one in use between its neighbours.
  let shown = strip.views.map((v, i) => ({ v, i }))
  const rowW = (list: typeof shown) => list.reduce((a, c) => a + cardW(c.v), 0) + gap * (list.length - 1)
  if (rowW(shown) > vw - 8 && n > 3) shown = [-1, 0, 1].map(d => { const i = (strip.at + d + n) % n; return { v: strip.views[i]!, i } })
  while (shown.length > 1 && rowW(shown) > vw - 8) shown = shown.filter(c => c.i === strip.at)
  const w = rowW(shown)
  const h = GLYPH_H * 2 + 11
  const x0 = Math.round((vw - w) / 2)
  let x = x0
  // Under the HUD's rows, in the top third: the bottom of the screen is the dialog box's and the page's own hint.
  const y = Math.max(40, Math.round(vh * 0.14))
  for (const { v, i } of shown) {
    const cw = cardW(v)
    const on = i === strip.at
    const ink = on ? { ...skin, ...skin.card, ...(skin.card && { prize: skin.card.dim }) } : skin
    if (!on && skin.tray) skin.tray(g, x, y, cw, h, false)
    else skin.panel(g, x, y, cw, h, on ? 'hot' : 'cool')
    if (!on && !skin.tray) { g.fillStyle = skin.veil; g.fillRect(x + 1, y + 1, cw - 2, h - 2) }
    F.draw(g, v.name, x + Math.round((cw - F.width(v.name)) / 2), y + 4, on ? ink.text : skin.dim, on ? ink.shadow : undefined)
    F.draw(g, v.tag, x + Math.round((cw - F.width(v.tag)) / 2), y + 6 + GLYPH_H, on ? ink.prize : skin.faint)
    x += cw + gap
  }
  void touch
  const count = `${strip.at + 1}/${n}`
  F.draw(g, count, Math.round((vw - F.width(count)) / 2), y + h + 4, skin.dim, skin.outline)
  return [x0, y, w, h + 4 + GLYPH_H]
}

/** The art on the MOVES page: where it is to be found before it is learned (where to go, never how), what it does after. */
const ART_HINT: Record<ArtId, { find: string; does: string }> = {
  hop: { find: 'THE KEEPER HAS ONE MORE THING TO TEACH.', does: 'HOP CLEAR OF A BLOW. NO FOE CAN HIT YOU IN THE AIR.' },
}

/** A word of a combo: what it says, the button it stands for (`MOVES`' token), and where it starts in its row. */
interface ComboWord { text: string; tok: string; x: number }

/**
 * The touch deck's pads as the MOVES page shows them: a ring in the pad's own colour (`.zelda-pad-*`) with a mark of
 * the picture on it (a blade, a hero curled up, a thing), for the pads carry no letters. 7 × 7 px, as a letter is high.
 */
const PAD_SIDE = 7
const PADS: Record<string, { color: string; rows: readonly string[] }> = {
  A: { color: '#ff2fa0', rows: ['..###..', '.#...#.', '#...o.#', '#..o..#', '#.o...#', '.#...#.', '..###..'] },
  R: { color: '#b6ff4a', rows: ['..###..', '.#...#.', '#..o..#', '#.o.o.#', '#..oo.#', '.#...#.', '..###..'] },
  B: { color: '#2ff3ff', rows: ['..###..', '.#...#.', '#.ooo.#', '#.ooo.#', '#.ooo.#', '.#...#.', '..###..'] },
}
/** What each button is, in the legend's order: `MOVES`' token and the word for what it does. */
const LEGEND = [['A', 'SWORD'], ['R', 'ROLL'], ['B', 'ITEM']] as const

function drawPad(g: G, tok: string, x: number, y: number, mark: string) {
  const pad = PADS[tok]!
  pad.rows.forEach((row, j) => {
    for (let i = 0; i < PAD_SIDE; i++) {
      if (row[i] === '.') continue
      g.fillStyle = row[i] === '#' ? pad.color : mark
      g.fillRect(x + i, y + j, 1, 1)
    }
  })
}

/**
 * A combo's buttons under the names this player's go by (`shortKeys`), `gap` apart, in rows no wider than `room` (long
 * key names take a second row).
 */
function comboRows(F: HudFont, combo: string, keys: HudKeys, room: number, gap: number) {
  const k = shortKeys(keys)
  const names: Record<string, string> = { A: k.a, R: k.roll, B: k.b }
  const rows: Array<{ w: number; words: ComboWord[] }> = [{ w: 0, words: [] }]
  for (const tok of combo.split(' ')) {
    const text = names[tok] ?? tok
    const w = keys.touch && names[tok] ? PAD_SIDE : F.width(text)
    let r = rows[rows.length - 1]!
    if (r.words.length && r.w + gap + w > room) rows.push(r = { w: 0, words: [] })
    const x = r.words.length ? r.w + gap : 0
    r.words.push({ text, tok, x })
    r.w = x + w
  }
  return rows
}

/** How wide the page is in one column, and its two sides where it stands in two. */
const MOVES_W = 248
const MOVES_SIDES = { least: 150, list: 196, gap: 14 }

/**
 * The MOVES page (`N`): every combo with its buttons and how far it is from mastered (a gold MASTER once it is),
 * and the art on B, learned (what it does) or where to look for it. As the menu's other pages it lies on the world
 * under `PAGE_VEIL`, its tabs at the top (`safe`: the notch's insets, logical px) and the rest in the middle of the rows
 * down to `bottom` (the touch deck, `pageBottom`). A screen wider than high with no room for it in one column has the
 * art beside the combos.
 */
export function drawMoves(g: G, s: GameState, vw: number, vh: number, keys: HudKeys, skin: HudSkin = NEON_SKIN, safe: { top?: number; left?: number; right?: number } = {}, bottom = vh) {
  g.fillStyle = PAGE_VEIL
  g.fillRect(0, 0, vw, vh)
  const F = hudFont(skin)
  const art = ARTS[0]!
  const known = knowsArt(s, art.id)
  const k = shortKeys(keys)
  const names: Record<string, string> = { A: k.a, R: k.roll, B: k.b }
  /** A key's name in its button's colour; the words between them quiet. */
  const inkOf = (tok: string) => (tok === 'A' ? skin.hot : tok === 'R' ? skin.cool : tok === 'B' ? skin.prize : skin.dim)
  const nameW = Math.max(...MOVES.map(m => F.width(m.name)))
  const textX = 7 + 22
  // The legend: what each button is, on as many rows as it takes.
  const legendW = (tok: string, word: string) => (keys.touch ? PAD_SIDE + 3 : F.width(`${names[tok]} `)) + F.width(word)
  const legendRow = LEGEND.reduce((n, [tok, word]) => n + legendW(tok, word), 0) + 10 * (LEGEND.length - 1)

  /** The page's two parts for their widths: the rows each takes, and its painter. */
  const combosPart = (w: number, row: number) => {
    // (Beside the keys the progress bar takes 16 px at least.)
    const combos = MOVES.map(m => comboRows(F, m.keys, keys, w - 7 - nameW - 6 - 3 - 16 - 7, keys.touch ? 4 : 6))
    // The legend stands beside the heading where it fits, else under it.
    const beside = F.width('COMBOS') + 6 + legendRow <= w - 14
    const head = beside ? 18 : 28
    const legend = (x: number, y: number) => {
      for (const [tok, word] of LEGEND) {
        if (keys.touch) drawPad(g, tok, x, y, skin.text)
        else F.draw(g, names[tok]!, x, y, inkOf(tok))
        const at = legendW(tok, word)
        F.draw(g, word, x + at - F.width(word), y, skin.dim)
        x += at + 10
      }
    }
    return {
      h: head + combos.reduce((n, c) => n + c.length, 0) * row,
      draw(x: number, y: number) {
        F.draw(g, 'COMBOS', x + 7, y + 6, skin.prize)
        legend(beside ? x + w - 7 - legendRow : x + 7, y + (beside ? 6 : 16))
        let ry = y + head
        const keysX = x + 7 + nameW + 6
        const widest = Math.max(...combos.flatMap(c => c.map(r => r.w)))
        const barW = Math.max(16, Math.floor(Math.min(34, w - (keysX - x) - widest - 17)))
        const barX = x + w - 7 - barW
        // On a narrow screen the word MASTER would run into the widest buttons: a full gold bar says it instead.
        const word = barX + barW - F.width('MASTER') >= keysX + widest + 3
        for (const [i, m] of MOVES.entries()) {
          const n = moveCount(s, m.id)
          const done = mastered(s, m.id)
          F.draw(g, m.name, x + 7, ry, done ? skin.prize : n > 0 ? skin.text : skin.dim)
          combos[i]!.forEach((r, j) => {
            for (const { text, tok, x: at } of r.words) {
              if (keys.touch && names[tok]) drawPad(g, tok, keysX + at, ry + j * row, skin.text)
              else F.draw(g, text, keysX + at, ry + j * row, inkOf(tok))
            }
          })
          if (done && word) F.draw(g, 'MASTER', barX + barW - F.width('MASTER'), ry, skin.prize)
          else if (done) { g.fillStyle = skin.prize; g.fillRect(barX, ry + 2, barW, 3) }
          else {
            g.fillStyle = skin.off
            g.fillRect(barX, ry + 2, barW, 3)
            g.fillStyle = n > 0 ? skin.cool : skin.off
            g.fillRect(barX, ry + 2, Math.round((barW * Math.min(n, m.need)) / m.need), 3)
          }
          ry += row * combos[i]!.length
        }
      },
    }
  }
  // The art on B: its icon in a slot (dim while it rests, underlined when in hand), its name and what it does.
  const artPart = (w: number) => {
    const title = known ? art.name : 'THE ART'
    const tip = F.wrap(known ? ART_HINT[art.id].does : ART_HINT[art.id].find, w - textX - 7)
    let use = keys.touch ? 'ON THE ITEM BUTTON' : `ON ${keys.b}, ${keys.cycle} SWAPS`
    // (Long key names leave no room for the swap's.)
    if (!keys.touch && F.width(use) > w - 20 - F.width(title)) use = `ON ${keys.b}`
    // (Beside its name, or in a narrow column under it.)
    const beside = F.width(title) + 6 + F.width(use) <= w - 14
    const head = beside ? 11 : 21
    return {
      h: head + Math.max(20, tip.length * 10) + 2,
      draw(x: number, y: number) {
        F.draw(g, title, x + 7, y, skin.prize)
        F.draw(g, use, beside ? x + w - 7 - F.width(use) : x + 7, y + head - 11, skin.dim)
        y += head
        g.fillStyle = skin.slot
        g.fillRect(x + 7, y, 20, 20)
        if (known) {
          const name = `item_${art.id}`
          if (artRest(s, art.id) < 1) g.globalAlpha = 0.4
          icon(g, skin, name, Math.round(x + 17 - sprite(name).width / 2), y + 2)
          g.globalAlpha = 1
          if (s.inv.selected === art.id) { g.fillStyle = skin.prize; g.fillRect(x + 7, y + 19, 20, 1) }
        } else F.draw(g, '?', Math.round(x + 17 - F.width('?') / 2), y + 7, skin.dim)
        tip.forEach((line, i) => F.draw(g, line, x + textX, y + (tip.length === 1 ? 7 : i * 10), skin.dim))
      },
    }
  }

  // The tabs where the other pages have them; what is under them in the middle of the rows that are left.
  const under = drawMenuTabs(g, 'moves', vw, menuTabsY(vh, safe.top ?? 0), keys, skin)
  const room = Math.min(bottom, vh) - under
  const left = safe.left ?? 0
  const across = vw - left - (safe.right ?? 0)
  const one = Math.min(across - 12, MOVES_W)
  const row = vh < 230 ? 9 : 10
  const list = combosPart(one, row)
  const more = artPart(one)
  const beside = across - 12 - MOVES_SIDES.gap - MOVES_SIDES.list
  if (vw > vh && list.h + 4 + more.h > room && beside >= MOVES_SIDES.least) {
    const l = combosPart(MOVES_SIDES.list, row)
    const w = Math.min(beside, MOVES_SIDES.list)
    const r = artPart(w)
    const x = left + Math.round((across - MOVES_SIDES.list - MOVES_SIDES.gap - w) / 2)
    const y = under + Math.max(0, Math.floor((room - l.h) / 2))
    l.draw(x, y)
    // (Its heading on the combos' row.)
    r.draw(x + MOVES_SIDES.list + MOVES_SIDES.gap, y + 6)
    return
  }
  const x = left + Math.round((across - one) / 2)
  const y = under + Math.max(0, Math.floor((room - list.h - 4 - more.h) / 2))
  list.draw(x, y)
  more.draw(x, y + list.h + 4)
}

/** A combo's name called out where it lands: what it is, and once its first or its mastery. */
export interface Callout { id: MoveId; t: number; first: boolean; mastered: boolean }
export const CALLOUT_TIME = 1.1

/** `at`: the row the call-out stands on (over the hero's head); none: a third of the way down. */
export function drawCallout(g: G, c: Callout, vw: number, vh: number, skin: HudSkin = NEON_SKIN, at?: number): Box {
  const m = MOVES.find(x => x.id === c.id)
  if (!m) return NOTHING
  const a = Math.min(1, c.t * 10, (CALLOUT_TIME - c.t) * 5)
  if (a <= 0) return NOTHING
  const F = hudFont(skin)
  const rise = Math.round(Math.max(0, 1 - c.t * 8) * 4)
  const y = Math.round(Math.max(36, Math.min(vh - 48, at ?? vh * 0.3))) + rise
  g.globalAlpha = a
  const sub = c.mastered ? 'MASTERED!' : c.first ? 'NEW MOVE' : ''
  if (sub) F.draw(g, sub, Math.round((vw - F.width(sub)) / 2), y - 11, c.mastered ? skin.prize : skin.hot, skin.outline)
  F.draw(g, m.name, Math.round((vw - F.width(m.name)) / 2), y, c.mastered ? skin.prize : skin.text, skin.outline)
  if (c.mastered) F.draw(g, m.perk, Math.round((vw - F.width(m.perk)) / 2), y + 11, skin.dim, skin.outline)
  g.globalAlpha = 1
  const w = Math.max(F.width(sub), F.width(m.name), c.mastered ? F.width(m.perk) : 0)
  return [Math.floor((vw - w) / 2) - 1, y - 12, w + 3, GLYPH_H + 24]
}

/** SLIP: the world running slow, a cool tint and a frame round the edge, coming and going. */
export function drawSlow(g: G, slow: number, vw: number, vh: number, skin: HudSkin = NEON_SKIN) {
  const a = Math.min(1, slow * 5)
  if (a <= 0) return
  g.globalAlpha = 0.09 * a
  g.fillStyle = skin.cool
  g.fillRect(0, 0, vw, vh)
  g.globalAlpha = 0.55 * a
  g.fillRect(0, 0, vw, 2)
  g.fillRect(0, vh - 2, vw, 2)
  g.fillRect(0, 0, 2, vh)
  g.fillRect(vw - 2, 0, 2, vh)
  g.globalAlpha = 1
}
