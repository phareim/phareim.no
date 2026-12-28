/**
 * The A button: what a press would do, decided once and read twice. `aPlan` is the engine's own choice of branch
 * (`hero.ts` `stepHero` asks it, then does it) and `aWould` is the touch deck's picture of it. Both are pure.
 */
import type { EntDef, ExitSpot, GameState, ItemId, Npc, TalkAsk, TileChar, World } from '../types'
import { HERO_R } from '../types'
import { TILE_INFO } from '../world/tiles'
import { ctx, type Ctx } from './combat'
import { enemyActive } from './enemies'
import { brainOf } from './foeBrain'
import { chestHeld, condMet, has, hasBigKey, keyCount, lineClear, tileAt } from './map'
import { STATS } from './spawn'
import { canComet, canTempest } from './moves'
import { iceUnder, puzzlePart } from './puzzles/index'
import { outOfReach, terrainLevel } from './terrain'
import { sideStanding } from './side'
import { dirVec } from './util'

/** What the press would do, as the button shows it. */
export type AWould = 'blade' | 'talk' | 'read' | 'lift' | 'throw' | 'open' | 'door' | 'key' | 'pull' | 'buy'

/** What stands before the hero for A to use. */
export type AThing =
  | { do: 'luna'; lines: string[]; set?: string }
  /** `talk` false: nothing to say just now (the press is still theirs: no swing). */
  | { do: 'npc'; npc: Npc; talk: boolean }
  /** A solid exit: a cabinet, a terminal, a panel, the NEW GAME machine. */
  | { do: 'exit'; exit: ExitSpot; lines: string[] | undefined }
  /** Lines to read: a sign, a moon block with nobody to move it. */
  | { do: 'words'; lines: string[]; ask?: TalkAsk; sign?: { x: number; y: number; flag: string } }
  /** A tape machine (`ghosts.ts`), a spool (`tapes.ts`). */
  | { do: 'deck'; deck: Extract<EntDef, { t: 'deck' }> }
  | { do: 'spool'; idx: number; spool: Extract<EntDef, { t: 'spool' }>; turns: boolean }
  | { do: 'psi'; tx: number; ty: number }
  | { do: 'lever'; tx: number; ty: number }
  /** A mirror, a valve (`hitPuzzle`). */
  | { do: 'part'; tx: number; ty: number; t: TileChar }
  | { do: 'chest'; tx: number; ty: number; id: string; item: ItemId }
  | { do: 'ware'; id: string }
  | { do: 'lift'; tx: number; ty: number; what: 'pot' | 'rock' }
  /** A locked door: `key`, the hero holds what opens it; else A only says so. */
  | { do: 'lock'; tx: number; ty: number; t: TileChar; key: boolean }

export type APlan =
  | AThing
  | { do: 'throw' }
  | { do: 'tempest' }
  | { do: 'comet' }
  /** The blade: a swing, or the press waits for one. */
  | { do: 'blade' }
  /** The blade too, and the rest after a talk starts again. */
  | { do: 'rest' }

/**
 * A fresh press of A with the hero standing on his own feet (`stepHero` has dealt with a shove, the air, a roll and
 * the rest before it asks): the branch it takes.
 */
export function aPlan(c: Ctx): APlan {
  const s = c.s
  const h = s.hero
  if (h.carry) return { do: 'throw' }
  // Late in the finisher, or just after it: the TEMPEST. Just after a back flip or a wall spring: the COMET.
  // (Neither leaves the ground from ice: the press goes on down the list.)
  if (s.inv.sword && !h.spin && !iceUnder(c)) {
    if (canTempest(h)) return { do: 'tempest' }
    if (!h.swing && canComet(h)) return { do: 'comet' }
  }
  if (h.swing || h.spin) return { do: 'blade' }
  // A tap too many at the end of someone's lines must not start them over:
  // until A has rested it only swings.
  if (h.talkRest > 0) return { do: 'rest' }
  return aThing(c) ?? { do: 'blade' }
}

/** Talk / read / open / buy / lift in front of the hero. Null: nothing there. */
function aThing(c: Ctx): AThing | null {
  const s = c.s
  const h = s.hero
  const v = dirVec(h.dir)
  const fx = h.x + v.x * 0.8
  const fy = h.y + v.y * 0.8
  const tx = Math.floor(fx)
  const ty = Math.floor(fy)
  const t = tileAt(s.map, tx, ty)
  // (In the air of a side map A only cuts.)
  if (c.info.def.kind === 'side' && !sideStanding(h)) return null
  // On terrain, what stands higher than the hero is out of reach (a chest on a ledge). (The level is asked of the
  // spot he stands on now: `m.terrain.z` is a step old between frames.)
  if (s.map.terrain && outOfReach(s, tx, ty, terrainLevel(s.map, h.x, h.y, HERO_R))) return null

  // Luna, a step behind — she talks only when no hostile foe is attacking nearby with clear line of sight (in a fight, A swings).
  const L = s.luna
  const quiet = (reach: number) => !s.map.enemies.some(e =>
    enemyActive(c, e)
    && !(e.calm && !e.ai.angry)
    && !STATS[e.kind].invulnerable
    && !brainOf(e.kind)?.low?.(e)
    && Math.hypot(e.x - h.x, e.y - h.y) < reach
    && lineClear(c.w, s.map, h.x, h.y, e.x, e.y),
  )
  const calm = quiet(5)
  if (L && calm && Math.hypot(L.x - fx, L.y - fy) < 0.75 && c.w.luna) {
    const br = c.w.luna.find(b => condMet(s, c.w, b.when, -1))
    if (br) return { do: 'luna', lines: br.lines, set: br.set }
  }
  // NPCs in front (also across a counter).
  // (Awake foes near, A is the blade for people too.)
  for (const n of calm ? s.map.npcs : []) {
    const near = Math.hypot(n.x - fx, n.y - fy) < 0.75
    const across = t === 'n' && Math.hypot(n.x - (h.x + v.x * 1.8), n.y - (h.y + v.y * 1.8)) < 0.8
    if (near || across) return { do: 'npc', npc: n, talk: hasWords(c, n.id) }
  }
  const idx = ty * s.map.w + tx
  const exit = c.info.exits.get(idx)
  if (exit && !exit.walk) return { do: 'exit', exit, lines: c.info.exitLines.get(idx) }
  // (A gravestone is no reason to put the blade away: with something awake at arm's length it is not read.)
  if (t === 'S' || (t === 'G' && quiet(3))) {
    const sign = c.info.signs.get(idx)
    if (sign) {
      const alt = [sign.alt ?? []].flat().find(a => condMet(s, c.w, a.when, -1))
      return { do: 'words', lines: (alt ?? sign).lines, ...(alt?.ask ? { ask: alt.ask } : {}), ...(sign.set && !has(s, sign.set) ? { sign: { x: tx, y: ty, flag: sign.set } } : {}) }
    }
  }
  const post = c.info.posts.get(idx)?.ent
  if (post?.t === 'deck') return { do: 'deck', deck: post }
  if (post?.t === 'spool') return { do: 'spool', idx, spool: post, turns: has(s, 'item:pencil') && (!has(s, post.flag) || !!post.toggle) }
  if (t === 'B') {
    if (s.luna) return { do: 'psi', tx, ty }
    const heavy = 'A HEAVY BLOCK WITH A MOON CARVED IN IT. IT WON\'T BUDGE.'
    if (has(s, 'luna.home')) return { do: 'words', lines: [heavy, 'LUNA COULD MOVE IT. SHE IS WAITING AT HER FORT IN THE BRAMBLES.'] }
    return { do: 'words', lines: [heavy, 'SOMEONE WITH A STRONGER MIND MIGHT MOVE IT.'] }
  }
  // A lever thrown is thrown for good: only the blade is left.
  if (t === '}') return has(s, c.info.levers.get(idx) ?? '') ? null : { do: 'lever', tx, ty }
  // A mirror turns, a valve opens or shuts (`puzzles/`).
  if (puzzlePart(c, t)) return { do: 'part', tx, ty, t }
  if (t === '$') {
    const chest = c.info.chests.get(idx)
    if (chest?.held && !has(s, `chest:${chest.id}`) && chestHeld(s, chest)) return { do: 'words', lines: ['(A STRIP OF PAPER ROUND THE LID, SEALED. ONE SEAL FOR EACH OF THEM STILL STANDING.)'] }
    return chest && !has(s, `chest:${chest.id}`) ? { do: 'chest', tx, ty, id: chest.id, item: chest.item } : null
  }
  const shop = s.map.pickups.find(p => p.shop && Math.floor(p.x) === tx && Math.floor(p.y) === ty)
  if (shop && shop.shop) return { do: 'ware', id: shop.id }
  const what = TILE_INFO[t].lift
  if (what) return { do: 'lift', tx, ty, what }
  if (t === 'L' || t === 'K') return { do: 'lock', tx, ty, t, key: t === 'L' ? keyCount(s) > 0 : hasBigKey(s) }
  return null
}

/** Has this NPC a branch to say now (`hero.ts` `talkTo`)? */
function hasWords(c: Ctx, id: string): boolean {
  return c.info.marks.some(m => m.ent.t === 'npc' && m.ent.id === id && m.ent.talk.some(br => condMet(c.s, c.w, br.when, -1)))
}

/** The picture of a plan. */
function picture(p: APlan): AWould {
  switch (p.do) {
    case 'throw': return 'throw'
    case 'luna': return 'talk'
    case 'npc': return p.talk ? 'talk' : 'blade'
    case 'words': case 'deck': return 'read'
    case 'spool': return p.turns ? 'pull' : 'read'
    case 'exit': {
      const to = p.exit.to
      // The NEW GAME machine reads out what it would wipe; the answer comes after.
      if ('reset' in to) return 'read'
      if (!('panel' in to)) return 'door'
      // The newsstand is read, the viewfinder turns the view, the console and the mirror open.
      return to.panel === 'news' ? 'read' : to.panel === 'view' ? 'pull' : 'open'
    }
    case 'psi': case 'lever': case 'part': return 'pull'
    case 'chest': return 'open'
    case 'ware': return 'buy'
    case 'lift': return 'lift'
    // A locked door without its key: no promise is made.
    case 'lock': return p.key ? 'key' : 'blade'
    case 'tempest': case 'comet': case 'blade': case 'rest': return 'blade'
  }
}

/**
 * What a press of A would do this instant, for the button's picture. The blade wherever the press does not look at
 * what is in front (a shove, a fall, the air, a roll, a door's walk, a dialog). The picture is never anything but
 * what the press does: with a foe at arm's length and a pot in front it says Lift, because the press lifts.
 *
 * Cost: a few tile and flag look-ups, and one pass over the map's foes, people and pickups.
 */
export function aWould(world: World, s: GameState): AWould {
  const h = s.hero
  if (s.mode !== 'play' || s.demo) return 'blade'
  if (h.carry) return 'throw'
  if (h.auto || s.hook || h.knock || h.air || h.roll || h.act === 'fall') return 'blade'
  return picture(aPlan(ctx(world, s, [])))
}
