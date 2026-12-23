/**
 * WHISPER (docs/worlds/paperwood.md, "THE UNDERSTORY"): big, blind, and it strikes where it last heard something. Comes with the lazy chunk
 * (`../../dungeonChunk.ts`). Picture: `render/foes/whisper.ts`.
 *
 * - **What it hears** (`listen`): a step at full speed, a cut, a roll, a landing, a chain, a pot, a bomb, and the cut of
 *   a take (`engine/echo.ts`). Every sound is a ring that runs over the floor from where it was made, and is heard when
 *   it gets there. Short steps, a stick half over, and the blade held ready are not heard (`QUIET`, `STRIDE`): they are
 *   small rings that die where they were made. A roll sounds where it starts, not where it ends.
 * - **What it does about it**: turns its ears to the place (`turn`), throws itself at it (`leap`), feels about, deaf
 *   (`land`: whoever runs out of its reach now is not heard), listens a moment more (`still`), and, if there is nothing,
 *   writes down what it heard with its nose to the floor (`note`). That is when it can be cut. A sound while it turns or
 *   is still, and it is off again at that one. Of two sounds made in one breath (a hero's cut and his take's) it goes
 *   for the nearer.
 * - **In the quiet** (`write`): left without a sound, and once in the fight whatever is heard, it writes words of its
 *   own along the row where it is most quiet, which is where somebody is keeping still. They are typed first and burn after.
 * - A cut on tiptoe, while it sits and listens, is felt too: one blow, and it has heard that.
 * - At half (`halves`) it is quicker, writes two rows, and now and then it holds its breath (`hark`) and lets a ring
 *   of its own go over the floor: whatever moves as it passes is heard, on tiptoe or not. And from then on **it hears its
 *   own words**: when a row has burnt out, that is a sound too, at the end of the row (`self`), and it leaps on it. While
 *   its words are being typed and burn, no step of the hero's is heard over them.
 */
import type { Enemy, Echo } from '../../types'
import type { FoeBrain } from '../foeBrain'
import type { Stencil, StencilShape } from '../stencils'
import { hurtHero, spawnDrop, type Ctx } from '../combat'
import { inStencil } from '../stencils'
import { openDialog } from '../hero'
import { cellRect } from '../map'
import { clamp, seenWide, toDir } from '../util'

/** What a sound was, for what it writes down. */
export type Noise = 'step' | 'cut' | 'roll' | 'land' | 'chain' | 'pot' | 'boom' | 'breath' | 'self'
/** What it writes. It is not a good listener, only a careful one. */
export const HEARD: Record<Noise, string> = {
  step: '(FOOTSTEPS)', cut: '(CUTLERY)', roll: '(FURNITURE)', land: '(A DOOR)', chain: '(SLEIGH BELLS)', pot: '(LIGHT RAIN)', boom: '(APPLAUSE)', breath: '(BREATHING)', self: '(NOBODY)',
}
/** What it writes when it hears nothing at all: a row each. */
const QUIET_WORDS = [['THANK YOU', 'FOR WATCHING.'], ['PLEASE', 'SUBSCRIBE.'], ['SUBTITLES', 'BY NOBODY.'], ['OKAY. OKAY.', 'OKAY.']]

/** A sound on its way over the floor; `at` is when it was made, `got` once it has been heard (or was not, and never will be). `soft`: a short step, which goes no further than `SOFT`. */
export interface Ring { x: number; y: number; t: number; at: number; of: Noise; got: boolean; soft?: true }
/**
 * Something written on the floor: burning (`hot`) or only ink. `lines` are the words as they are set on a narrow screen,
 * about `tx`, where the hero stood; on a wide one they fill the row.
 */
export interface Note { x: number; y: number; text: string; t: number; hot: boolean; w: number; own?: true; lines?: string[]; tx?: number }

/** Beside its numbers (`Enemy.mind`). `was`: what the hero had under way last step, by which a new sound is known. */
export interface WhisperMind {
  rings: Ring[]
  notes: Note[]
  clock: number
  run: number
  creep: number
  was: { swing: object | null; spin: object | null; roll: object | null; air: object | null; hook: object | null; cut: Echo['cut'] | object | null; blast: number; thrown: { id: number; x: number; y: number }[] }
  /** The last thing heard that has not been answered. */
  next: { x: number; y: number; at: number; of: Noise } | null
}

export const RING_SPEED = 10
/** Faster than this over the floor is a step that can be heard. */
export const QUIET = 3.6
/** So many tiles of it on end, and it is; then every `STRIDE_ON` more. */
const STRIDE = 0.85
const STRIDE_ON = 0.6
/** How far a short step is seen to go, tiles, and how fast. */
export const SOFT = 1.6
export const SOFT_SPEED = 2.4
export const SLAM_R = 1.55
/** From the last moment its aim can be changed until it lands. */
const LOCK = 0.2
export const LEAP = 0.36
/** Deaf, feeling about where it came down; and then this long with its ear to the floor before it is sure. */
const LAND = 0.8
const STILL = 0.4
/** The most one opening gives the blade. */
const TAKE = 5
/** So long without a sound (by phase), and it fills the silence itself. */
const SILENCE = [3.6, 3.2]
/** The rows it writes: how wide a row is, how long it is typed, how long it burns. */
export const ROW = { w: 1.4, type: 1.45, burn: 0.85 }
const PING_SPEED = 5.5

const p2 = (e: Enemy) => e.ai.phase === 2
const num = (v: unknown) => (v as number | undefined) ?? 0

export function whisperMind(e: Enemy): WhisperMind {
  return (e.mind ??= {
    rings: [], notes: [], clock: 0, run: 0, creep: 0, next: null,
    was: { swing: null, spin: null, roll: null, air: null, hook: null, cut: null, blast: 0, thrown: [] },
  } satisfies WhisperMind as unknown as Record<string, unknown>) as unknown as WhisperMind
}

function sound(m: WhisperMind, x: number, y: number, of: Noise) {
  m.rings.push({ x, y, t: 0, at: m.clock, of, got: false })
}

const touching = (e: Enemy, h: { x: number; y: number }) => Math.hypot(h.x - e.x, h.y - e.y) < e.r + 0.4

/** Every sound of this step, each a ring where it was made. */
function noises(c: Ctx, e: Enemy, m: WhisperMind, dt: number) {
  const s = c.s
  const h = s.hero
  const w = m.was
  if (h.swing && h.swing !== w.swing) sound(m, h.x, h.y, 'cut')
  if (h.spin && h.spin !== w.spin) sound(m, h.x, h.y, 'cut')
  if (h.roll && !w.roll) sound(m, h.x, h.y, 'roll')
  if (w.air && !h.air) sound(m, h.x, h.y, 'land')
  if (s.hook && !w.hook) sound(m, h.x, h.y, 'chain')
  const cut = s.echo?.cut?.of ?? null
  // (Walked into: that it feels.)
  if (touching(e, h) && e.ai.mode === 'listen' && !m.rings.some(r => r.of === 'step' && r.t < 0.5)) sound(m, h.x, h.y, 'step')
  if (cut && cut !== w.cut) sound(m, s.echo!.x, s.echo!.y, 'cut')
  for (const b of s.map.blasts) if (b.id > w.blast) { w.blast = b.id; sound(m, b.x, b.y, 'boom') }
  for (const o of w.thrown) if (!s.map.thrown.some(t => t.id === o.id)) sound(m, o.x, o.y, 'pot')
  w.swing = h.swing
  w.spin = h.spin
  w.roll = h.roll ?? null
  w.air = h.air ?? null
  w.hook = s.hook
  w.cut = cut
  w.thrown = s.map.thrown.map(({ id, x, y }) => ({ id, x, y }))
  // Steps: ground covered at speed, on end. A short step or two is let go again.
  const v = h.act === 'walk' || h.act === 'carry' ? Math.hypot(h.vx, h.vy) : 0
  if (v > QUIET) m.run += v * dt
  else m.run = Math.max(0, m.run - 4 * dt)
  if (m.run >= STRIDE) { m.run = STRIDE - STRIDE_ON; sound(m, h.x, h.y, 'step') }
  m.creep = v > 0.4 && v <= QUIET ? m.creep + v * dt : 0
  if (m.creep >= STRIDE_ON) { m.creep -= STRIDE_ON; m.rings.push({ x: h.x, y: h.y, t: 0, at: m.clock, of: 'step', got: true, soft: true }) }
}

/** Moves the rings on. The newest of what reaches its ears now becomes `next`; of two made in one breath, the first there. */
function listen(e: Enemy, m: WhisperMind, dt: number): boolean {
  let heard = false
  // (Over its own words it hears nothing else.)
  const din = p2(e) && m.notes.some(n => n.hot && n.t > 0 && n.t < ROW.type + ROW.burn)
  for (const r of m.rings) {
    r.t += dt
    if (r.got) continue
    if (din && r.of === 'step') { r.got = r.soft = true; continue }
    if ( r.t * RING_SPEED < Math.hypot(r.x - e.x, r.y - e.y) - e.r) continue
    r.got = true
    if (m.next && r.at < m.next.at + 0.12) continue
    if (r.at < num(e.ai.since) + 0.12) continue
    m.next = { x: r.x, y: r.y, at: r.at, of: r.of }
    heard = true
  }
  if (m.rings.length) m.rings = m.rings.filter(r => (r.soft ? r.t * SOFT_SPEED < SOFT : r.t * RING_SPEED < 16))
  return heard
}

/** Turn to the last thing heard. */
function turn(e: Enemy, m: WhisperMind, t: number) {
  const n = m.next!
  const ai = e.ai
  m.next = null
  ai.mode = 'turn'
  ai.t = ai.tell = ai.full = t
  ai.tx = n.x
  ai.ty = n.y
  ai.of = n.of
  // (Nothing older than what it is after matters any more.)
  ai.since = n.at
  e.dir = toDir(n.x - e.x, n.y - e.y, e.dir)
}
const settle = (e: Enemy, quiet = 0) => { e.ai.mode = 'listen'; e.ai.t = 0; e.ai.tell = 0; e.ai.quiet = quiet }

const slam = (e: Enemy): StencilShape => ({ t: 'ring', x: num(e.ai.tx), y: num(e.ai.ty), r: SLAM_R })
const rowOf = (n: Note): StencilShape => ({ t: 'strip', x0: n.x - n.w / 2, y0: n.y, ux: 1, uy: 0, len: n.w, w: ROW.w })
export const isOpen = (e: Enemy) => e.ai.mode === 'listen' || e.ai.mode === 'note'

export const whisper: FoeBrain = {
  halves: true,
  step(c, e, dt) {
    const ai = e.ai
    const s = c.s
    const h = s.hero
    const m = whisperMind(e)
    const room = cellRect(c.info, e.cell)
    if (ai.mode === 'idle') { settle(e); ai.since = -1; ai.ping = 0; ai.hark = 1.2 }
    m.clock += dt
    noises(c, e, m, dt)
    const heard = listen(e, m, dt)
    // What is written: typed, then burning, then only ink that fades.
    for (const n of m.notes) {
      const before = n.t
      n.t += dt
      if (!n.hot) continue
      if (n.t < ROW.type && n.t > 0 && Math.floor(n.t / 0.09) !== Math.floor(before / 0.09)) c.ev.push({ type: 'sound', name: 'typing' })
      if (before < ROW.type && n.t >= ROW.type) c.ev.push({ type: 'sound', name: 'static' })
      // Its words have been said, and it has heard them: from the end of the row that is further from the hero.
      const out = ROW.type + ROW.burn
      if (n.own && before < out && n.t >= out) { sound(m, n.x + (h.x < n.x ? 1 : -1) * (n.w / 2 - 2), n.y, 'self'); c.ev.push({ type: 'sound', name: 'mask' }) }
      if (n.t >= ROW.type && n.t < ROW.type + ROW.burn && inStencil(rowOf(n), h.x, h.y)) hurtHero(c, 2, h.x, n.y, false, true)
    }
    if (m.notes.length) m.notes = m.notes.filter(n => n.t < (n.hot ? ROW.type + ROW.burn + 0.5 : 7))
    // Its own ring, going out over the floor: whoever moves as it passes is heard.
    if (num(ai.ping) > 0) {
      const r0 = num(ai.ping)
      const r1 = (ai.ping = r0 + PING_SPEED * dt)
      const d = Math.hypot(h.x - e.x, h.y - e.y)
      if (r0 < d && r1 >= d && (h.act !== 'idle' || h.air)) {
        m.next = { x: h.x, y: h.y, at: m.clock, of: 'breath' }
        ai.ping = 0
      } else if (r1 > 15) ai.ping = 0
    }

    switch (ai.mode) {
      case 'listen': {
        if (m.next) { c.ev.push({ type: 'sound', name: 'fold' }); turn(e, m, p2(e) ? 0.5 : 0.62); return }
        ai.quiet = num(ai.quiet) + dt
        if (p2(e) && (ai.hark = num(ai.hark) - dt) <= 0) { ai.mode = 'hark'; ai.t = ai.tell = 0.6; ai.hark = 5.5; return }
        if (num(ai.quiet) >= SILENCE[p2(e) ? 1 : 0]!) write(c, e, m, room)
        return
      }
      case 'hark':
        if (m.next) { turn(e, m, 0.5); return }
        if (ai.t <= 0) { settle(e, num(ai.quiet)); ai.ping = e.r; c.ev.push({ type: 'sound', name: 'mask' }) }
        return
      case 'turn': {
        // (Until the last moment it can be called elsewhere.)
        if (heard && m.next && ai.t > LOCK) { const left = ai.t; turn(e, m, Math.max(left, 0.36)); return }
        if (ai.t > 0) return
        ai.mode = 'leap'
        ai.t = LEAP
        ai.x0 = e.x
        ai.y0 = e.y
        ai.x1 = clamp(num(ai.tx), room.x + 1 + e.r, room.x + room.w - 1 - e.r)
        ai.y1 = clamp(num(ai.ty) - 0.5, room.y + 1 + e.r, room.y + room.h - 1 - e.r)
        c.ev.push({ type: 'sound', name: 'crumple' })
        return
      }
      case 'leap': {
        const k = clamp(1 - ai.t / LEAP, 0, 1)
        e.x = num(ai.x0) + (num(ai.x1) - num(ai.x0)) * k
        e.y = num(ai.y0) + (num(ai.y1) - num(ai.y0)) * k
        if (k < 1) return
        ai.mode = 'land'
        ai.t = LAND
        s.shake = Math.max(s.shake, 0.28)
        c.ev.push({ type: 'boom', x: num(ai.tx), y: num(ai.ty) })
        if (inStencil(slam(e), h.x, h.y)) hurtHero(c, 2, e.x, e.y, false, true)
        return
      }
      case 'land':
        // (Its own weight in its ears: what is run now is run for nothing.)
        m.next = null
        if (ai.t > 0) return
        ai.since = m.clock
        ai.mode = 'still'
        ai.t = STILL
        return
      case 'still':
        if (m.next) { turn(e, m, p2(e) ? 0.45 : 0.55); return }
        if (ai.t > 0) return
        ai.mode = 'note'
        ai.t = ai.full = p2(e) ? 2.1 : 2.6
        ai.took = 0
        m.notes.push({ x: clamp(num(ai.tx), room.x + 3, room.x + room.w - 3), y: Math.min(e.y + e.r + 0.7, room.y + room.h - 1.6), text: HEARD[ai.of as Noise] ?? HEARD.step, t: 0, hot: false, w: 0 })
        c.ev.push({ type: 'sound', name: 'typing' })
        return
      case 'note':
        if (Math.floor(ai.t / 0.16) !== Math.floor((ai.t + dt) / 0.16) && ai.t > num(ai.full) - 1) c.ev.push({ type: 'sound', name: 'typing' })
        if (ai.t > 0 && num(ai.took) < TAKE) return
        c.ev.push({ type: 'sound', name: 'fold' })
        // Once early in the fight, and once as its half is gone, whatever there is to hear.
        if (num(ai.owed) < (p2(e) ? 2 : 1)) { ai.owed = p2(e) ? 2 : 1; m.next = null; write(c, e, m, room); return }
        // (Hurt enough, every other time it does not trust its ears, and holds its breath instead.)
        if (p2(e) && (ai.wary = !ai.wary)) { m.next = null; ai.mode = 'hark'; ai.t = ai.tell = 0.7; ai.hark = 5.5; ai.since = m.clock }
        else if (m.next) turn(e, m, p2(e) ? 0.55 : 0.68)
        else settle(e)
        return
      case 'write':
        if (ai.t > 0) return
        if (m.next) turn(e, m, 0.55)
        else settle(e, p2(e) ? 0 : 0.8)
    }
  },
  // (What it hits is painted first; its side is only paper.)
  harmless: () => true,
  hit(_c, e, b) {
    if (b.src === 'hook' || b.src === 'disc' || !isOpen(e)) return b.clank()
    if (e.ai.mode === 'listen') return b.strike()
    const had = e.hp
    const landed = b.strike(Math.min(b.dmg, Math.max(1, TAKE - num(e.ai.took))))
    e.ai.took = num(e.ai.took) + had - e.hp
    return landed
  },
  open: isOpen,
  stencils(e) {
    // (The rows it writes are its picture's to paint, with the words in them. Where it will come down is seen from the
    // moment it turns.)
    const out: Stencil[] = []
    const { mode, t } = e.ai
    if (mode === 'turn') out.push({ ...slam(e), k: 0.1 + 0.4 * clamp(1 - t / num(e.ai.full), 0, 1) } as Stencil)
    if (mode === 'leap') out.push({ ...slam(e), k: 0.7 + 0.3 * clamp(1 - t / LEAP, 0, 1) } as Stencil)
    return out
  },
  fell(c, e) {
    delete e.mind
    // Four hearts: what is left of the road is one door, and he is behind it.
    for (let i = 0; i < 4; i++) spawnDrop(c, e.x - 0.9 + i * 0.6, e.y + (i % 3 ? 0.5 : 0), 'heart')
    openDialog(c, ['WHISPER: (SILENCE).', '(IT HAS WRITTEN IT DOWN CORRECTLY.)'], null)
  },
}

/** Words of its own, along the row where nobody has made a sound; the second row beside it, or (at half) across the room. */
function write(c: Ctx, e: Enemy, m: WhisperMind, room: { x: number; y: number; w: number; h: number }) {
  const ai = e.ai
  const h = c.s.hero
  const n = num(ai.lines)
  ai.lines = n + 1
  const words = QUIET_WORDS[n % QUIET_WORDS.length]!
  const lo = room.y + 1.7
  const hi = room.y + room.h - 1.7
  const y = clamp(h.y, lo, hi)
  const w = room.w - 2
  const narrow = seenWide(c.s.sight) < 14
  const row = (words: string[], at: number, t: number, own: boolean) => m.notes.push({
    x: room.x + room.w / 2, y: at, text: words.join(' '), t, hot: true, w, ...(own ? { own } : {}),
    ...(narrow ? { lines: words, tx: clamp(h.x, room.x + 5, room.x + room.w - 5) } : {}),
  })
  row(words, y, 0, p2(e))
  // At half a second row, half a breath later, on the side of the first with more room to run to.
  if (p2(e)) row(QUIET_WORDS[(n + 1) % QUIET_WORDS.length]!, y > (lo + hi) / 2 ? y - 2.6 : y + 2.6, -0.45, false)
  ai.mode = 'write'
  ai.t = ROW.type + ROW.burn + (p2(e) ? 0.45 : 0)
  ai.tell = ROW.type
}
