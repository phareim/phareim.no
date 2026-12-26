/**
 * The HUD layer (unlit): the SCUMM panel (sentence line, verbs, inventory,
 * portraits), dialogue choices, speech over heads, caption cards, the
 * crosshair cursor and the tall layout's header.
 */
import { drawText, textWidth, wrapText } from '../../base/pixel/sprites'
import type { Game } from '../engine/game'
import type { Box } from '../engine/layout'
import { hit } from '../engine/layout'
import { HERO_IDS, VERB_LABEL } from '../types'
import type { G } from './api'
import { itemIcon } from './items'
import { portrait } from './actors'
import { drawHouseHeader } from './header'

export const UI = {
  panel: '#120a20',
  edge: '#3a2458',
  verb: '#7d6fa6',
  verbHover: '#e8dcff',
  verbOn: '#ffffff',
  verbLit: '#ffd23f',
  slot: '#1c1030',
  slotHover: '#2c1c48',
  outline: '#07040d',
}

/** Text with a one-pixel dark outline all round (readable on any room). */
export function outlined(g: G, text: string, x: number, y: number, color: string, outline = UI.outline) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    drawText(g, text, x + dx, y + dy, outline)
  }
  drawText(g, text, x, y, color)
}

function centred(g: G, text: string, b: Box, color: string, dy = 0) {
  const w = textWidth(text)
  drawText(g, text, Math.round(b.x + (b.w - w) / 2), Math.round(b.y + (b.h - 7) / 2) + dy, color)
}

export function drawPanel(g: G, game: Game) {
  const L = game.lay
  const hero = game.content.heroes[game.hero]
  const p = game.pointer
  const busy = game.busy && !game.choice

  // Sentence line
  const sentence = game.choice ? '' : busy ? '' : game.sentence()
  if (sentence) {
    const w = textWidth(sentence)
    drawText(g, sentence, Math.round(L.sentence.x + (L.sentence.w - w) / 2), L.sentence.y + Math.floor((L.sentence.h - 7) / 2), hero.color)
  }

  if (game.choice) {
    const rows = game.choiceRows()
    for (const r of rows) {
      const on = p && hit(r, p.x, p.y)
      const color = on ? '#ffffff' : hero.color
      const top = r.y + Math.floor((L.choiceLineH - 7) / 2)
      r.lines.forEach((line, k) => drawText(g, line, r.x + 2 + (k ? 6 : 0), top + k * L.choiceWrapH, color))
    }
    arrow(g, L.choiceUp, true, game.canScrollChoices(-1), p)
    arrow(g, L.choiceDown, false, game.canScrollChoices(1), p)
    drawPortraits(g, game, true)
    return
  }

  // Verbs
  const lit = game.litVerb()
  for (const v of L.verbs) {
    const on = game.verb === v.verb
    const hov = !busy && p && hit(v, p.x, p.y)
    if (L.tall) {
      g.fillStyle = on ? '#2c1c48' : UI.slot
      g.fillRect(v.x, v.y, v.w, v.h)
      g.fillStyle = on ? hero.color : UI.edge
      g.fillRect(v.x, v.y + v.h - 1, v.w, 1)
    }
    const color = busy ? '#3a2e52' : on ? UI.verbOn : lit === v.verb ? UI.verbLit : hov ? UI.verbHover : UI.verb
    centred(g, VERB_LABEL[v.verb], v, color)
  }

  // Inventory
  const slots = game.invSlots()
  for (let i = 0; i < L.cols * L.rows; i++) {
    const x = L.inv.x + (i % L.cols) * L.cell.w
    const y = L.inv.y + Math.floor(i / L.cols) * L.cell.h
    g.fillStyle = UI.slot
    g.fillRect(x + 1, y + 1, L.cell.w - 2, L.cell.h - 2)
  }
  for (const s of slots) {
    const hov = p && hit(s, p.x, p.y)
    const sel = game.obj1 === s.id
    if (hov || sel) {
      g.fillStyle = sel ? '#3a2458' : UI.slotHover
      g.fillRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2)
    }
    const icon = itemIcon(s.id, game.s)
    const k = L.tall && icon.width * 2 <= s.w - 2 && icon.height * 2 <= s.h - 2 ? 2 : 1
    g.drawImage(icon, Math.round(s.x + (s.w - icon.width * k) / 2), Math.round(s.y + (s.h - icon.height * k) / 2), icon.width * k, icon.height * k)
  }
  arrow(g, L.invUp, true, game.canScroll(-1), p)
  arrow(g, L.invDown, false, game.canScroll(1), p)

  drawPortraits(g, game, busy)
}

function arrow(g: G, b: Box, up: boolean, on: boolean, p: { x: number; y: number } | null) {
  if (!on) return
  const cx = b.x + Math.floor(b.w / 2)
  const cy = b.y + Math.floor(b.h / 2)
  g.fillStyle = p && hit(b, p.x, p.y) ? '#ffffff' : UI.verb
  for (let r = 0; r < 4; r++) g.fillRect(cx - r, up ? cy - 2 + r : cy + 2 - r, r * 2 + 1, 1)
}

function drawPortraits(g: G, game: Game, dim: boolean) {
  const L = game.lay
  const p = game.pointer
  const hintFor = dim ? null : game.hintFriend()
  for (const b of L.portraits) {
    const on = b.hero === game.hero
    const hov = p && hit(b, p.x, p.y)
    const def = game.content.heroes[b.hero]
    const flashAt = game.arrived[b.hero]
    const blink = flashAt !== undefined && game.clock - flashAt < 1.6 && Math.floor((game.clock - flashAt) * 6) % 2 === 0
    const hintPulse = hintFor === b.hero
    g.fillStyle = on ? '#2c1c48' : blink ? '#5a3a20' : UI.slot
    g.fillRect(b.x, b.y, b.w, b.h)
    if (on || hov || blink || hintPulse) {
      g.fillStyle = on ? def.color : blink ? '#ffd23f' : hintPulse ? (Math.floor(game.clock * 2.5) % 2 === 0 ? '#ffd23f' : '#c7a6ff') : UI.edge
      g.fillRect(b.x, b.y, b.w, 1)
      g.fillRect(b.x, b.y + b.h - 1, b.w, 1)
      g.fillRect(b.x, b.y, 1, b.h)
      g.fillRect(b.x + b.w - 1, b.y, 1, b.h)
    }
    let img = portrait(b.hero, L.tall ? 2 : 1, game.s)
    if (img.height > b.h - 2 || img.width > b.w - 4) img = portrait(b.hero, 1, game.s)
    g.globalAlpha = dim && !on ? 0.5 : 1
    // Names only when every face has room for its own, so the row matches.
    const named = L.tall && HERO_IDS.every(h => img.width + 10 + textWidth(game.content.heroes[h].name) <= b.w)
    if (named) {
      const x = b.x + Math.floor((b.w - img.width - 4 - textWidth(def.name)) / 2)
      g.drawImage(img, x, b.y + Math.floor((b.h - img.height) / 2))
      drawText(g, def.name, x + img.width + 4, b.y + Math.floor((b.h - 7) / 2), on ? def.color : UI.verb)
    } else {
      g.drawImage(img, Math.round(b.x + (b.w - img.width) / 2), Math.round(b.y + (b.h - img.height) / 2))
    }
    g.globalAlpha = 1
    // Diegetic speech-bubble pip when this friend has an idea to share.
    if (hintPulse && !on) {
      const bob = Math.floor(game.clock * 3) % 2
      const bx = b.x + b.w - 10
      const by = b.y + 1 + bob
      g.fillStyle = UI.outline
      g.fillRect(bx, by, 9, 6)
      g.fillRect(bx + 1, by + 6, 2, 1)
      g.fillStyle = '#fff1b0'
      g.fillRect(bx + 1, by + 1, 7, 4)
      g.fillRect(bx + 2, by + 5, 1, 1)
      g.fillStyle = '#54259e'
      g.fillRect(bx + 2, by + 3, 1, 1)
      g.fillRect(bx + 4, by + 3, 1, 1)
      g.fillRect(bx + 6, by + 3, 1, 1)
    }
  }
}

/** Speech over the speaker's head, or along the top when they're in another room. */
export function drawSpeech(g: G, game: Game) {
  const sp = game.speech
  if (!sp) return
  const anchor = game.speechAnchor()
  if (!anchor) return
  const L = game.lay
  const sc = L.scene
  const maxW = Math.min(sc.w - 16, 210)
  const onScreen = anchor.room !== null && !game.split && anchor.room === game.room
  const npc = game.content.npcs[sp.who]
  const hero = game.content.heroes[sp.who as keyof typeof game.content.heroes]
  const name = hero?.name ?? npc?.name ?? ''
  const text = onScreen || !name ? sp.text : `${name}: ${sp.text}`
  const lines = wrapText(text.toUpperCase(), maxW)
  const lh = 9
  let y: number
  let cx: number
  if (onScreen) {
    cx = anchor.x - game.camX + sc.x
    y = sc.y + anchor.y - lines.length * lh - 2
  } else {
    cx = sc.x + sc.w / 2
    y = sc.y + 6
  }
  y = Math.max(sc.y + 2, Math.min(sc.y + sc.h - lines.length * lh - 2, y))
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const w = textWidth(line)
    const x = Math.round(Math.max(sc.x + 3, Math.min(sc.x + sc.w - w - 3, cx - w / 2)))
    outlined(g, line, x, Math.round(y + i * lh), anchor.color)
  }
}

export function drawCard(g: G, game: Game, w: number, h: number) {
  const c = game.card!
  const lines = wrapText(c.text.toUpperCase(), Math.min(w - 24, 260))
  const a = Math.min(1, c.age * 3, (c.s - c.age) * 3)
  g.globalAlpha = Math.max(0, a)
  const sc = game.lay.scene
  const top = sc.y + Math.round(sc.h / 2 - (lines.length * 10) / 2)
  lines.forEach((line, i) => {
    const lw = textWidth(line)
    drawText(g, line, Math.round((w - lw) / 2), top + i * 10, '#fff1b0')
  })
  g.globalAlpha = 1
  void h
}

export function drawCursor(g: G, game: Game) {
  const p = game.pointer!
  const x = Math.round(p.x)
  const y = Math.round(p.y)
  const hot = game.hover && (game.hover.kind !== 'scene' || game.hover.hs)
  const col = hot ? '#ffffff' : '#c7a6ff'
  const t = Math.floor(game.clock * 4) % 2
  g.fillStyle = UI.outline
  for (const [dx, dy, w, h] of [[-6, -1, 5, 3], [2, -1, 5, 3], [-1, -6, 3, 5], [-1, 2, 3, 5]] as const) g.fillRect(x + dx, y + dy, w, h)
  g.fillStyle = hot && t ? '#ffd23f' : col
  g.fillRect(x - 5, y, 4, 1)
  g.fillRect(x + 2, y, 4, 1)
  g.fillRect(x, y - 5, 1, 4)
  g.fillRect(x, y + 2, 1, 4)
}

export function drawHeader(g: G, game: Game, b: Box) {
  drawHouseHeader(g, game, b, false)
}

/** Optional hotspot peek: pixel corner brackets + non-overlapping labels inside the scene. */
export function drawHotspotPeek(g: G, game: Game) {
  if (!game.peeking) return
  const sc = game.lay.scene
  const alpha = game.peekHeld ? 0.95 : Math.min(0.95, game.peekTimer * 1.4)
  if (alpha <= 0.05) return
  g.save()
  g.beginPath()
  g.rect(sc.x, sc.y, sc.w, sc.h)
  g.clip()
  g.globalAlpha = alpha
  const placed: Box[] = []
  const items = game.hotspots()
    .filter(h => !h.far || !!h.exit)
    .sort((a, b) => (b.z ?? 0) - (a.z ?? 0))

  for (const h of items) {
    const [rx, ry, rw, rh] = h.rect
    const sx = Math.round(sc.x + rx - game.camX)
    const sy = Math.round(sc.y + ry)
    if (sx + rw < sc.x + 2 || sx > sc.x + sc.w - 2) continue
    const x0 = Math.max(sc.x + 1, sx)
    const y0 = Math.max(sc.y + 1, sy)
    const x1 = Math.min(sc.x + sc.w - 2, sx + rw - 1)
    const y1 = Math.min(sc.y + sc.h - 2, sy + rh - 1)
    if (x1 - x0 < 3 || y1 - y0 < 3) continue
    const col = h.exit ? '#ffd23f' : (h.actor || h.default === 'pickup' || (h.z ?? 0) >= 2) ? '#8fe8ff' : '#e8dcff'
    const tick = Math.min(4, Math.floor((x1 - x0) / 2), Math.floor((y1 - y0) / 2))
    // Shadow + bright corner ticks.
    for (const [cx, cy, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
      g.fillStyle = UI.outline
      g.fillRect(dx > 0 ? cx - 1 : cx - tick, cy - 1, tick + 2, 3)
      g.fillRect(cx - 1, dy > 0 ? cy - 1 : cy - tick, 3, tick + 2)
      g.fillStyle = col
      g.fillRect(dx > 0 ? cx : cx - tick + 1, cy, tick, 1)
      g.fillRect(cx, dy > 0 ? cy : cy - tick + 1, 1, tick)
    }
    const raw = (typeof h.name === 'function' ? h.name(game.s) : h.name).toUpperCase()
    const label = h.exit ? `> ${raw}` : raw
    const lw = textWidth(label)
    const lx = Math.max(sc.x + 3, Math.min(sc.x + sc.w - lw - 3, Math.round((x0 + x1) / 2 - lw / 2)))
    let ly = Math.max(sc.y + 3, Math.min(sc.y + sc.h - 10, Math.round((y0 + y1) / 2 - 4)))
    // Nudge vertically if overlapping a higher-priority label.
    for (let tries = 0; tries < 5; tries++) {
      const box: Box = { x: lx - 2, y: ly - 1, w: lw + 4, h: 9 }
      const clash = placed.find(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)
      if (!clash) { placed.push(box); break }
      ly = ly - 10 >= sc.y + 3 ? ly - 10 : Math.min(sc.y + sc.h - 10, clash.y + clash.h + 1)
    }
    outlined(g, label, lx, ly, col)
  }
  g.restore()
}

/** Brief non-blocking banner at the top of the scene when a secret gag unlocks. */
export function drawToast(g: G, game: Game) {
  const t = game.toast
  if (!t || game.card) return
  const a = Math.min(1, t.age / 0.25, (t.dur - t.age) / 0.45)
  if (a <= 0) return
  const sc = game.lay.scene
  const full = `* GAG: ${t.title.toUpperCase()} *`
  const short = `* ${t.title.toUpperCase()} *`
  const text = textWidth(full) + 10 <= sc.w - 8 ? full : short
  const tw = textWidth(text)
  const bw = Math.min(sc.w - 8, tw + 10)
  const bx = Math.round(sc.x + (sc.w - bw) / 2)
  const by = sc.y + (game.speech ? 20 : 5)
  g.save()
  g.globalAlpha = Math.max(0, Math.min(1, a))
  g.fillStyle = UI.outline
  g.fillRect(bx - 1, by - 1, bw + 2, 13)
  g.fillStyle = UI.panel
  g.fillRect(bx, by, bw, 11)
  g.fillStyle = '#ffd23f'
  g.fillRect(bx, by, bw, 1)
  g.fillRect(bx, by + 10, bw, 1)
  g.fillRect(bx, by, 1, 11)
  g.fillRect(bx + bw - 1, by, 1, 11)
  drawText(g, text, Math.round(bx + (bw - tw) / 2), by + 2, '#ffd23f')
  g.restore()
}

/** Expanding pixel diamond under a touch hold while charging the default verb. */
export function drawHoldRing(g: G, hold: { x: number; y: number; pct: number } | null) {
  if (!hold || hold.pct < 0.12) return
  const cx = Math.round(hold.x)
  const cy = Math.round(hold.y)
  const r = Math.max(3, Math.round(3 + hold.pct * 8))
  const steps = Math.max(4, Math.round(hold.pct * 16))
  for (let i = 0; i < steps; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2
    const px = Math.round(cx + Math.cos(a) * r)
    const py = Math.round(cy + Math.sin(a) * r)
    g.fillStyle = UI.outline
    g.fillRect(px - 1, py - 1, 3, 3)
    g.fillStyle = '#ffd23f'
    g.fillRect(px, py, 1, 1)
  }
}
