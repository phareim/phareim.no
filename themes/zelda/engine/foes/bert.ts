/**
 * BERT (docs/worlds/paperwood.md, "THE UNDERSTORY"): four masks on strings, one with a face behind it, and the most
 * courteous sword in the wood. Comes with the lazy chunk (`../../dungeonChunk.ts`). Picture: `render/foes/bert.ts`.
 *
 * The duel, one pass of it: he folds up into a stack of four masks and is dealt out over the floor (`deal`); they are
 * shown (`show`); they change places (`cross`: once, and twice and faster past half); they hang (`hang`). On Side A they
 * are four of the same mask. On Side B one has a light in its eyes, and there a blade goes through all of them. So: turn
 * the tape, find the eyes, turn it back, and cut that one. Past half he shuts them before he moves (`bertEyes`), and only
 * blinks: then it must be followed. Its mask splits and he is open for one whole chain (`struck`); then he parries,
 * sweeps the floor clear about him (`sweep`, slowest the first time), and makes one pass of plain sword before he deals
 * again. Cut a wrong one and it bites (`snap`), he has back what the last right one cost him, and he comes. Leave them
 * all hanging and he comes too (`tell`, `lunge`). A lunge can be stepped out of, or met: the first cut of a chain
 * as he arrives throws his sword wide. Either way he stands spent after it (`spent`), for a cut or two.
 *
 * He strikes with the flat, and never twice at somebody he has just hurt: he lowers the sword, and waits (`wait`).
 *
 * The other three are foes of the same kind with `ai.mask`: made by him as the fight begins, moved by him, with his own
 * hit points on their bars, so nothing tells them apart from outside. They hang where he stands when they are not dealt.
 */
import type { Enemy } from '../../types'
import type { Ctx } from '../combat'
import { hurtHero } from '../combat'
import { beat } from '../beats'
import { heroDist, pointEnd, walk } from '../enemies'
import type { FoeBrain } from '../foeBrain'
import { openDialog } from '../hero'
import { cellRect, circleBlocked, has, npcAt } from '../map'
import { spawnEnemy } from '../spawn'
import { inStencil, type Stencil, type StencilShape } from '../stencils'
import { angleDiff, clamp, gazeAt, pick, rnd, seenWide, toDir } from '../util'

export const BERT = {
  bow: 1.3, deal: 0.85, guard: 0.45, wait: 1.35,
  /**
   * By phase: how long the four are shown, how long one crossing takes, how many, how long they hang (turn the tape,
   * look, turn it back and get there, with a thumb), how long he warns.
   */
  show: [0.5, 1.2], cross: [0.95, 0.66], crossings: [1, 2], hang: [5.4, 5], tell: [0.84, 0.64],
  /** Past half his eyes are shut while the masks move and hang, but for a blink, this long after they stop. */
  blinks: [1.3, 3.1], blink: 0.32,
  /** Past half a lunge has a second one behind it, after this much. */
  again: 0.46,
  lock: 0.36, speed: 13.5, past: 2.4, w: 1.3, dmg: 2,
  spent: 1.05, struck: 1.9, sweep: [0.8, 0.55], sweepR: 2, bite: 0.48, biteR: 1.5,
  /** What one opening gives, in blows of the plain blade (the Arc Blade's are worth two). */
  gives: { struck: 4, spent: 2 } as Record<string, number>,
}
/** Where they hang, about the middle of the fight: in a row, a square, a diamond. All in sight of a phone's width. */
const STATIONS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[-3.5, -2.3], [-1.2, -3.1], [1.2, -3.1], [3.5, -2.3]],
  [[-3.1, -2.2], [3.1, -2.2], [-3.1, 2.3], [3.1, 2.3]],
  [[0, -3.1], [-3.4, -0.2], [3.4, -0.2], [0, 2.9]],
]
const HALF = 'under.bert.half'
/** Said once, to somebody who has cut wrong twice and never looked at the other side. */
const SIDES = 'under.bert.sides'

const num = (e: Enemy, k: string, or = 0) => (e.ai[k] as number | undefined) ?? or
const go = (e: Enemy, mode: string, t: number) => { e.ai.mode = mode; e.ai.t = t }
const blade = (src: string) => src === 'sword' || src === 'spin' || src === 'echo' || src === 'stomp'
/** How they are drawn and struck: as a mask on a string. */
export const bertHangs = (e: Enemy) => e.ai.mode === 'deal' || e.ai.mode === 'show' || e.ai.mode === 'cross' || e.ai.mode === 'hang'
const phase = (e: Enemy) => (e.ai.phase === 2 ? 1 : 0)
/** Is there a light in his eyes now (seen on Side B only)? */
export function bertEyes(e: Enemy): boolean {
  if (e.ai.mask || !bertHangs(e)) return false
  if (!phase(e) || e.ai.mode === 'deal' || e.ai.mode === 'show') return true
  const t = BERT.hang[1]! - e.ai.t
  return e.ai.mode === 'hang' && BERT.blinks.some(b => t >= b && t < b + BERT.blink)
}
const strings = (c: Ctx, e: Enemy) => c.s.map.enemies.filter(o => o.ai.mask && o.cell === e.cell && o.kind === 'bert')

/** The three others, made once a visit; at him, and out of sight. */
function troupe(c: Ctx, e: Enemy): Enemy[] {
  let all = c.s.map.enemies.filter(o => o !== e && o.kind === 'bert' && o.cell === e.cell && !o.once)
  if (!all.length) {
    all = [1, 2, 3].map(i => spawnEnemy(`${e.id}.mask${i}`, 'bert', e.x, e.y, 'down', e.cell))
    c.s.map.enemies.push(...all)
  }
  for (const o of all) { o.ai.mask = true; o.home = { ...e.home } }
  return all
}
/** Drawn up into the dark, and with him. */
function up(e: Enemy, all: Enemy[], but?: Enemy) {
  for (const o of all) if (o !== but && o.ai.mode !== 'up') { o.ai.fromX = o.x; o.ai.fromY = o.y; go(o, 'up', 0.35); o.ai.tell = 0 }
}
const lane = (e: Enemy): StencilShape => {
  const x1 = num(e, 'x1')
  const y1 = num(e, 'y1')
  return { t: 'lane', x0: num(e, 'x0'), y0: num(e, 'y0'), x1, y1, a: num(e, 'a'), w: BERT.w, cap: 0.35 }
}
const sweep = (e: Enemy): StencilShape => ({ t: 'ring', x: e.x, y: e.y, r: BERT.sweepR })
const bite = (e: Enemy): StencilShape => ({ t: 'ring', x: e.x, y: e.y, r: BERT.biteR })

/** The sword comes up along the line to the hero. */
function aim(c: Ctx, e: Enemy) {
  const h = c.s.hero
  const a = Math.atan2(h.y - e.y, h.x - e.x)
  const end = pointEnd(c, e, Math.cos(a), Math.sin(a), Math.min(10, heroDist(c, e) + BERT.past))
  Object.assign(e.ai, { a, x0: e.x, y0: e.y, x1: end.x, y1: end.y })
  e.dir = toDir(Math.cos(a), Math.sin(a), e.dir)
}
function warn(c: Ctx, e: Enemy, secs: number) {
  e.ai.mode = 'tell'
  e.ai.tell = secs
  e.ai.of = secs
  aim(c, e)
  c.ev.push({ type: 'sound', name: 'blades' })
}

type Spot = { x: number; y: number }
const middle = (at: Spot[]) => (Math.min(...at.map(p => p.x)) + Math.max(...at.map(p => p.x))) / 2
/**
 * The figures that may be hung round here: none of the four on top of the hero, none with its spool before another's
 * face, and all of them on the screen with him (`wide`: how many tiles of the room it shows).
 */
export function stands(z: { x: number; y: number; w: number; h: number }, h: Spot, cx: number, cy: number, wide = 99): Spot[][] {
  const good: Spot[][] = []
  for (const st of STATIONS) {
    for (const [sx, sy] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.2], [0, -1.2], [3, 0], [-3, 0], [0, 2.4]] as const) {
      const at = st.map(([dx, dy]) => ({ x: clamp(cx + sx + dx, z.x + 1.7, z.x + z.w - 1.7), y: clamp(cy + sy + dy, z.y + 1.8, z.y + z.h - 1.7) }))
      const clear = at.every((p, i) => Math.hypot(p.x - h.x, p.y - h.y) >= 2.2
        && at.every((q, k) => k <= i || Math.abs(p.x - q.x) >= 1.6 || Math.abs(p.y - q.y) >= 3.6)
        && Math.abs(p.x - gazeAt(middle(at), h.x, z, wide)) <= wide / 2 - 0.95)
      if (clear) { good.push(at); break }
    }
  }
  return good
}

/** The stack is dealt: who goes where is nobody's business. */
function deal(c: Ctx, e: Enemy, all: Enemy[]) {
  const s = c.s
  const z = cellRect(c.info, e.cell)
  const h = s.hero
  const cx = clamp(h.x, z.x + 5.2, z.x + z.w - 5.2)
  const cy = clamp(h.y, z.y + 5.2, z.y + z.h - 4.6)
  const wide = seenWide(s.sight)
  const spots = pick(s, [stands(z, h, cx, cy, wide), stands(z, h, cx, cy)].find(a => a.length)!)
  e.ai.mid = middle(spots)
  const order = [0, 1, 2, 3]
  for (let i = 3; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!] }
  ;[e, ...all].forEach((o, i) => {
    const at = spots[order[i]!]!
    if (o !== e) { o.x = e.x; o.y = e.y }
    Object.assign(o.ai, { slot: order[i]!, fromX: e.x, fromY: e.y, toX: at.x, toY: at.y, tell: 0 })
    go(o, 'deal', BERT.deal)
    o.dir = 'down'
    o.knock = null
  })
  e.ai.left = BERT.crossings[phase(e)]!
  c.ev.push({ type: 'sound', name: 'mask' })
}
/** Two pairs change places. */
function crossing(c: Ctx, all: Enemy[], secs: number) {
  const s = c.s
  const by = [...all].sort((p, q) => num(p, 'slot') - num(q, 'slot'))
  const first = 1 + Math.floor(rnd(s) * 3)
  const rest = [1, 2, 3].filter(i => i !== first)
  for (const [i, j] of [[0, first], [rest[0]!, rest[1]!]] as const) {
    const p = by[i]!
    const q = by[j]!
    Object.assign(p.ai, { fromX: p.x, fromY: p.y, toX: q.x, toY: q.y, of: secs })
    Object.assign(q.ai, { fromX: q.x, fromY: q.y, toX: p.x, toY: p.y, of: secs })
    const slot = p.ai.slot!
    p.ai.slot = q.ai.slot!
    q.ai.slot = slot
  }
  for (const o of all) go(o, 'cross', secs)
  c.ev.push({ type: 'sound', name: 'mask' })
}
const ease = (k: number) => k * k * (3 - 2 * k)
/** Along its way: straight as it is dealt, each round the other's left as they cross. */
function slide(o: Enemy, k: number, bow: number) {
  const x0 = num(o, 'fromX')
  const y0 = num(o, 'fromY')
  const dx = num(o, 'toX') - x0
  const dy = num(o, 'toY') - y0
  const d = Math.hypot(dx, dy) || 1
  const b = Math.sin(k * Math.PI) * bow
  o.x = x0 + dx * k + (dy / d) * b
  o.y = y0 + dy * k - (dx / d) * b
}

export const bert: FoeBrain = {
  halves: true,
  step(c, e, dt) {
    const ai = e.ai
    // A mask is moved by him; all it does itself is to close its mouth, and to go up.
    if (ai.mask) {
      if (ai.mode === 'bite' && ai.tell <= 0) {
        const h = c.s.hero
        c.ev.push({ type: 'sound', name: 'crumple' })
        if (inStencil(bite(e), h.x, h.y)) hurtHero(c, 1, e.x, e.y, false, true)
        ai.fromX = e.x
        ai.fromY = e.y
        go(e, 'up', 0.35)
      }
      return
    }
    const h = c.s.hero
    const p = phase(e)
    const all = ai.mode === 'idle' ? troupe(c, e) : strings(c, e)
    ai.sideB = c.s.view === 'iso'
    for (const o of all) {
      o.hp = e.hp
      o.maxHp = e.maxHp
      if (e.ai.phase === 2) o.ai.phase = 2
      if (o.ai.mode === 'up' && o.ai.t <= 0) { o.x = e.x; o.y = e.y }
    }
    if (ai.sideB && bertEyes(e)) ai.looked = true
    const look = () => { e.dir = toDir(h.x - e.x, h.y - e.y, e.dir) }
    switch (ai.mode) {
      case 'idle':
        for (const o of all) { go(o, 'up', 0); o.ai.tell = 0; o.x = e.x; o.y = e.y }
        look()
        go(e, 'bow', BERT.bow)
        return
      case 'bow':
      case 'guard':
        look()
        if (ai.t > 0) return
        if (p && !has(c.s, HALF) && beat(c, e, 'half', ['BERT: VERY GOOD. YOU HAVE LEARNT WHERE I STAND. THEN I SHALL MOVE.', 'BERT: KEEP YOUR EYES OPEN. I AM GOING TO SHUT MINE.'], null, [HALF])) return
        if (num(e, 'wrong') > 1 && !ai.looked && !has(c.s, SIDES) && beat(c, e, 'sides', ['BERT: NO, THAT ONE WAS ONLY PAPER. ONE SHOULD SEE A MAN FROM BOTH SIDES BEFORE ONE CUTS HIM.'], null, [SIDES])) return
        // Between two deals, one pass of plain sword.
        if (ai.pass) { ai.pass = false; ai.twice = !!p; warn(c, e, BERT.tell[p]!); return }
        deal(c, e, all)
        return
      case 'deal': {
        const k = 1 - ai.t / BERT.deal
        // One after the other off the stack, whoever is in it.
        for (const o of [e, ...all]) slide(o, ease(clamp((k - num(o, 'slot') * 0.14) / 0.5, 0, 1)), 0)
        if (ai.t <= 0) for (const o of [e, ...all]) go(o, 'show', BERT.show[p]!)
        return
      }
      case 'show':
        if (ai.t <= 0) crossing(c, [e, ...all], BERT.cross[p]!)
        return
      case 'cross': {
        const k = ease(clamp(1 - ai.t / num(e, 'of', 1), 0, 1))
        for (const o of [e, ...all]) slide(o, k, 0.75)
        if (ai.t > 0) return
        ai.left = num(e, 'left') - 1
        if (num(e, 'left') > 0) crossing(c, [e, ...all], BERT.cross[p]!)
        else for (const o of [e, ...all]) go(o, 'hang', BERT.hang[p]!)
        return
      }
      case 'hang':
        if (ai.t > 0) return
        up(e, all)
        warn(c, e, BERT.tell[p]!)
        ai.twice = !!p
        return
      // A wrong one has been cut: it bites, and then he comes.
      case 'snap':
        look()
        if (ai.t <= 0) { warn(c, e, BERT.tell[p]!); ai.twice = !!p }
        return
      case 'tell':
        if (ai.tell > BERT.lock) aim(c, e)
        if (ai.tell <= 0) { go(e, 'lunge', 1); ai.took = 0 }
        return
      case 'lunge': {
        const dx = num(e, 'x1') - e.x
        const dy = num(e, 'y1') - e.y
        const d = Math.hypot(dx, dy)
        const v = BERT.speed
        const there = d < v * dt * 1.5 || walk(c, e, (dx / (d || 1)) * v, (dy / (d || 1)) * v, dt, true)
        if (heroDist(c, e) < 1.5 && inStencil(lane(e), h.x, h.y) && hurtHero(c, BERT.dmg, e.x, e.y, false, true)) { go(e, 'wait', BERT.wait); return }
        if (!there && ai.t > 0) return
        if (ai.twice) { ai.twice = false; warn(c, e, BERT.again); return }
        go(e, 'spent', BERT.spent)
        return
      }
      case 'spent':
      case 'struck':
        if (ai.t <= 0) { look(); go(e, 'guard', BERT.guard) }
        return
      case 'sweep':
        if (ai.tell > 0) return
        c.s.shake = Math.max(c.s.shake, 0.12)
        c.ev.push({ type: 'sound', name: 'blades' })
        if (inStencil(sweep(e), h.x, h.y) && hurtHero(c, BERT.dmg, e.x, e.y, false, true)) { go(e, 'wait', BERT.wait); return }
        go(e, 'swept', 0.25)
        return
      case 'swept':
        if (ai.t <= 0) go(e, 'guard', BERT.guard)
        return
      // He has marked somebody. He is sorry; he lowers the sword until they are ready.
      case 'wait':
        look()
        if (ai.t <= 0) go(e, 'guard', BERT.guard)
        return
      default:
        go(e, 'guard', BERT.guard)
    }
  },
  harmless: () => true,
  hit(c, e, b) {
    const s = c.s
    const ai = e.ai
    // On Side B they are pictures of masks.
    if (s.view === 'iso' || ai.mode === 'up' || ai.mode === 'bite') return false
    if (bertHangs(e)) {
      // A string gives. Only a blade asks a question of a mask, and only once they have stopped.
      if (!blade(b.src) || ai.mode !== 'hang') return b.clank()
      const him = s.map.enemies.find(o => o.kind === 'bert' && !o.ai.mask && o.cell === e.cell && !o.dead)
      if (!him) return false
      const all = strings(c, him)
      if (ai.mask) {
        ai.mode = 'bite'
        ai.tell = BERT.bite
        up(him, all, e)
        go(him, 'snap', BERT.bite + 0.1)
        // What the last right one cost him, he has back (once half is gone, that is gone).
        him.hp = Math.min(phase(him) ? him.maxHp / 2 : him.maxHp, him.hp + num(him, 'cost'))
        him.ai.cost = 0
        him.ai.wrong = num(him, 'wrong') + 1
        c.ev.push({ type: 'clank', x: e.x, y: e.y })
        return true
      }
      up(e, all)
      go(e, 'struck', BERT.struck)
      ai.took = 0
      ai.cost = 0
      ai.pass = true
      e.flash = 0.16
      if (b.src === 'echo') e.echoInvuln = 0.12
      else e.invuln = 0.12
      s.shake = Math.max(s.shake, 0.2)
      c.ev.push({ type: 'sound', name: 'crumple' }, { type: 'discHit', x: e.x, y: e.y }, { type: 'hitStop', ms: 110 })
      return true
    }
    if (ai.mask) return false
    // Met: the first cut of a chain, begun as he comes, throws his sword wide.
    if (ai.mode === 'lunge' && b.src === 'sword' && s.hero.swing?.n === 0 && angleDiff(Math.atan2(b.fromY - e.y, b.fromX - e.x), num(e, 'a')) < 1) {
      go(e, 'spent', BERT.spent + 0.2)
      ai.twice = false
      ai.took = 0
      e.invuln = 0.1
      s.shake = Math.max(s.shake, 0.22)
      c.ev.push({ type: 'clank', x: (e.x + b.fromX) / 2, y: (e.y + b.fromY) / 2 }, { type: 'hitStop', ms: 130 })
      return false
    }
    const gives = BERT.gives[ai.mode]
    if (gives === undefined || !blade(b.src)) return b.clank()
    const most = gives * (s.inv.arc ? 2 : 1)
    const n = Math.min(b.dmg, most - num(e, 'took'))
    ai.took = num(e, 'took') + n
    if (ai.mode === 'struck') ai.cost = num(e, 'cost') + n
    const landed = b.strike(n)
    // That is what one mistake costs him. He parries, and wants the floor.
    if (!e.dead && num(e, 'took') >= most) { ai.mode = 'sweep'; ai.tell = ai.of = BERT.sweep[ai.swept ? 1 : 0]!; ai.swept = true; e.invuln = 0 }
    return landed
  },
  open: e => !e.ai.mask && !e.ai.sideB && BERT.gives[e.ai.mode] !== undefined,
  stencils(e): Stencil[] {
    const ai = e.ai
    if (ai.mode === 'tell') return [{ ...lane(e), k: 1 - ai.tell / num(e, 'of', 1) }]
    if (ai.mode === 'sweep') return [{ ...sweep(e), k: 1 - ai.tell / num(e, 'of', 1) }]
    if (ai.mode === 'bite') return [{ ...bite(e), k: 1 - ai.tell / BERT.bite }]
    return []
  },
  fell(c, e) {
    if (e.ai.mask) return
    const m = c.s.map
    m.enemies = m.enemies.filter(o => o === e || o.kind !== 'bert' || o.cell !== e.cell)
    // He sits down where he fell, and says it from there (another day he sits at his own mark). A step off, if the hero
    // or what he leaves on the floor has the spot, and never in the way of the door: nobody walks through him.
    const him = c.info.marks.find(k => k.ent.t === 'npc' && k.ent.id === 'bert')
    if (him && !m.npcs.some(n => n.id === 'bert')) {
      const n = npcAt(him)
      const taken = [c.s.hero, ...m.pickups.filter(p => p.appear && 'flag' in p.appear && p.appear.flag === e.once)]
      const doors = c.info.gates.filter(g => g.cell === e.cell).flatMap(g => g.tiles).map(i => ({ x: (i % m.w) + 0.5, y: Math.floor(i / m.w) + 0.5 }))
      const free = [[0, 0], [1.2, 0], [-1.2, 0], [0, -1.2], [0, 1.2], [1.2, -1.2], [-1.2, -1.2], [2.4, 0], [-2.4, 0], [0, -2.4]].map(([dx, dy]) => ({ x: e.x + dx!, y: e.y + dy! }))
        .find(p => !circleBlocked(c.w, m, p.x, p.y, 0.4) && taken.every(o => Math.hypot(o.x - p.x, o.y - p.y) > 1)
          && doors.every(o => Math.hypot(o.x - p.x, o.y - p.y) > 2.1))
      if (free) { n.x = free.x; n.y = free.y; n.home = { ...free } }
      m.npcs.push(n)
    }
    openDialog(c, [
      'BERT: BEATEN. FAIRLY, TOO. I SHALL HAVE TO LOOK UP THE WORD.',
      'BERT: YOU ARE LETTING ME LIVE? THEN TAKE THIS. IT MAKES TWO OF YOU.',
      'BERT: HE TOOK IT FROM A BETTER SWORD THAN MINE.',
      'BERT: A WARNING, FOR THE ROAD. HE WILL ASK VERY NICELY. DO NOT WAIT FOR THE END OF THE [MASK].',
    ], null)
  },
}
