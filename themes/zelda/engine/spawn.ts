/** Enemy stats and construction (no other engine imports, so no cycles). */
import type { Dir, Enemy, EnemyKind, ItemId } from '../types'

export interface EnemyStats { hp: number; r: number; dmg: number; invulnerable?: boolean; flying?: boolean }

export const STATS: Record<EnemyKind, EnemyStats> = {
  blob: { hp: 2, r: 0.38, dmg: 1 },
  spitter: { hp: 2, r: 0.4, dmg: 1 },
  sentry: { hp: 4, r: 0.4, dmg: 2 },
  bat: { hp: 1, r: 0.34, dmg: 1, flying: true },
  dasher: { hp: 2, r: 0.36, dmg: 1 },
  zapper: { hp: 3, r: 0.42, dmg: 1 },
  skull: { hp: 3, r: 0.4, dmg: 2 },
  eye: { hp: 1, r: 0.45, dmg: 0, invulnerable: true },
  blade: { hp: 1, r: 0.45, dmg: 2, invulnerable: true },
  knight: { hp: 12, r: 0.72, dmg: 2 },
  king: { hp: 20, r: 1.15, dmg: 2, flying: true },
  hound: { hp: 3, r: 0.38, dmg: 1 },
  drone: { hp: 2, r: 0.36, dmg: 1, flying: true },
  llama: { hp: 10, r: 0.8, dmg: 2 },
  mistral: { hp: 16, r: 1.1, dmg: 2, flying: true },
  deepseek: { hp: 10, r: 0.9, dmg: 2 },
  gemini: { hp: 10, r: 0.62, dmg: 2, flying: true },
  mixtral: { hp: 10, r: 0.8, dmg: 2 },
  parrot: { hp: 16, r: 0.9, dmg: 2 },
  // It never hurts (`dmg: 0`), and its hit points are cuts (`bossSycophant.ts`).
  sycophant: { hp: 4, r: 1.0, dmg: 0, flying: true },
  grok: { hp: 12, r: 0.5, dmg: 2 },
  phi: { hp: 2, r: 0.4, dmg: 2 },
  // (ORCA hurts with its dash and its oar, by its own file; its touch does no harm.)
  orca: { hp: 10, r: 0.9, dmg: 0 },
  // (It harms by its pass alone, never by touch: `engine/bossCopilot.ts`.)
  copilot: { hp: 8, r: 1.2, dmg: 0, flying: true },
  // Its touch never hurts (`dmg: 0`): only its stencilled blows do (`bossBard.ts`). 'flying': it places itself.
  bard: { hp: 10, r: 1.0, dmg: 0, flying: true },
  // Grown, its body is wider (`bossGolem.ts` `GOLEM.r`).
  golem: { hp: 18, r: 1.2, dmg: 2 },
  // (It harms by what it draws, never by touch: `engine/bossWeaver.ts`.)
  weaver: { hp: 12, r: 1.4, dmg: 0, flying: true },
  // (Every tile beside its pedestal lies inside its reach, so its touch does no harm: only its pink beams hurt.)
  blackbox: { hp: 14, r: 1.6, dmg: 0 },
  falcon: { hp: 10, r: 0.8, dmg: 2, flying: true },
  // Three of them share one fight, and only its crates hurt (`bossHallucinator.ts`).
  hallucinator: { hp: 10, r: 1.0, dmg: 0, flying: true },
  titan: { hp: 15, r: 1.1, dmg: 2 },
  // (It harms by what it draws on the floor, never by touch: `engine/bossMaximizer.ts`.)
  maximizer: { hp: 24, r: 1.5, dmg: 2 },
  // Expanded wild & frontier biome species (`engine/wildFoes.ts`)
  crab: { hp: 3, r: 0.4, dmg: 1 },
  wisp: { hp: 2, r: 0.36, dmg: 1, flying: true },
  wraith: { hp: 4, r: 0.38, dmg: 2, flying: true },
  boar: { hp: 4, r: 0.44, dmg: 2 },
  toad: { hp: 3, r: 0.42, dmg: 1 },
  glitch: { hp: 3, r: 0.36, dmg: 2 },
  coil: { hp: 4, r: 0.42, dmg: 1 },
  trollkin: { hp: 5, r: 0.46, dmg: 2 },
  tusse: { hp: 2, r: 0.36, dmg: 1 },
  skater: { hp: 2, r: 0.36, dmg: 1 },
  burstcap: { hp: 3, r: 0.4, dmg: 1 },
  puffball: { hp: 3, r: 0.42, dmg: 1 },
  burrower: { hp: 3, r: 0.4, dmg: 2 },
  oremimic: { hp: 4, r: 0.4, dmg: 2 },
  floater: { hp: 3, r: 0.4, dmg: 1, flying: true },
  heckler: { hp: 3, r: 0.38, dmg: 1, flying: true },
  crawler: { hp: 2, r: 0.38, dmg: 1 },
  swooper: { hp: 2, r: 0.36, dmg: 1, flying: true },
  draug: { hp: 4, r: 0.42, dmg: 2 },
  nokk: { hp: 3, r: 0.4, dmg: 2 },
  stonebird: { hp: 3, r: 0.38, dmg: 1, flying: true },
  cactus: { hp: 3, r: 0.4, dmg: 1 },
  mower: { hp: 3, r: 0.4, dmg: 2 },
  flamingo: { hp: 2, r: 0.36, dmg: 1 },
  mailbox: { hp: 3, r: 0.38, dmg: 1 },
  beetle: { hp: 4, r: 0.42, dmg: 2 },
  orehopper: { hp: 3, r: 0.38, dmg: 1 },
}

export function spawnEnemy(
  id: string, kind: EnemyKind, x: number, y: number, dir: Dir, cell: number, once?: string, carries?: ItemId,
): Enemy {
  const st = STATS[kind]
  // The Scrape Golem's middle is its tile's top left corner (the middle of its room, between tiles).
  if (kind === 'golem') { x = Math.floor(x); y = Math.floor(y) }
  return {
    id, kind, x, y, r: st.r, hp: st.hp, maxHp: st.hp, dir, cell,
    invuln: 0, stun: 0, knock: null,
    ai: { mode: 'idle', t: 0.3 + ((x * 7 + y * 13) % 10) / 10, tell: 0 },
    once, carries, home: { x, y }, dead: false, flash: 0,
  }
}

export function resetEnemy(e: Enemy) {
  const st = STATS[e.kind]
  e.x = e.home.x
  e.y = e.home.y
  // (The Golem grows: its own size again.)
  e.r = st.r
  // A tough one has hit points of its own, and no reeling left over from before.
  e.hp = e.tough ? e.maxHp : st.hp
  if (e.tough) e.stagger = 0
  e.dead = false
  e.invuln = 0
  e.stun = 0
  e.knock = null
  e.flash = 0
  e.echoInvuln = 0
  // (`grace`: no tell before that many seconds of prowling, whatever a patrol does to the clock; a dark hound's is 2.5.)
  e.ai = { mode: 'idle', t: e.first ?? (e.dark ? 2.5 : 0.4), tell: 0, ...(e.first !== undefined || e.dark ? { grace: e.first ?? 2.5 } : {}) }
}
