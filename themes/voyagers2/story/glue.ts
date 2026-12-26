/**
 * Space Voyagers II: what the comms make of a tick. The engine's events are
 * read once a tick and turned into cues for the director: a kill becomes
 * the partner's "GOOD." or the back seat's brag depending on who fired from
 * which seat, a shield gone becomes a complaint, the autopilot lighting up a
 * line. Pure; it keeps a little memory of its own (`Glue`).
 */
import { BOND } from '../engine/balance.ts'
import { autoGoal, calzone } from '../engine/world.ts'
import type { Voyage } from '../engine/world.ts'
import { CUES } from './cues.ts'
import type { CueId } from './cues.ts'

export interface Glue {
  shieldsWereUp: boolean
  hurtSaid: boolean
  autoWas: boolean
  fought: boolean
  nextBanter: number
  banterCount: number
}

export function createGlue(): Glue {
  return { shieldsWereUp: true, hurtSaid: false, autoWas: false, fought: false, nextBanter: 600, banterCount: 0 }
}

const has = (id: string): id is CueId => Object.prototype.hasOwnProperty.call(CUES, id)

export function cuesFor(g: Glue, w: Voyage): CueId[] {
  const out: CueId[] = []
  const me = calzone(w)
  const playerSeat = w.seat
  for (const e of w.events) {
    switch (e.type) {
      case 'cue':
        if (e.cue && has(e.cue)) out.push(e.cue)
        if (e.cue === 'arrive') g.fought = true
        break
      case 'spawn':
        if (e.kind && has('spawn-' + e.kind)) out.push(('spawn-' + e.kind) as CueId)
        break
      case 'kill': {
        const victimTheirs = e.kind !== undefined && w.ships.some(s => s.id === e.a && s.side === 'them')
        if (!victimTheirs) break
        if (me && e.b === me.id) {
          if (e.seat === 'back') out.push(playerSeat === 'back' ? 'playerTurretKill' : 'turretKill')
          else out.push('kill')
        } else {
          const by = w.ships.find(s => s.id === e.b && s.side === 'us')
          if (by && has('wingKill-' + by.pilot)) out.push(('wingKill-' + by.pilot) as CueId)
        }
        break
      }
      case 'missileIn':
        if (me && e.a === me.id) out.push('missileIn')
        break
      case 'locked':
        if (me && e.a === me.id && playerSeat === 'front') out.push('locked')
        break
      case 'armourHit': {
        const s = w.ships.find(x => x.id === e.a)
        if (s && s.side === 'us' && has('wingHit-' + s.pilot)) out.push(('wingHit-' + s.pilot) as CueId)
        if (s && s.side === 'us' && s.pilot === 'hauler') out.push('convoyHit')
        break
      }
      case 'lockOn':
        if (me && e.a === me.id && me.torps > 0 && w.ships.some(s => s.id === e.b && (s.kind === 'outlet' || s.kind === 'buffet' || s.kind === 'vent'))) out.push('torpLock')
        break
      case 'missile':
        if (me && e.a === me.id && e.kind === 'torpedo') out.push('torpAway')
        break
      case 'scrape':
        if (me && e.a === me.id) out.push('scrape')
        break
      case 'swap':
        out.push('swap')
        break
      case 'streak':
      case 'clutch':
      case 'synergy':
        if (w.bond >= BOND.tier1) {
          const wing = w.ships.find(s => s.side === 'us' && s.dead === 0 && !s.gone && s.id !== w.player && has('bondShout-' + s.pilot))
          if (wing) out.push(('bondShout-' + wing.pilot) as CueId)
        }
        if (w.bond >= BOND.extraCheese && (e.type === 'synergy' || (e.type === 'streak' && (e.value ?? 0) >= 3))) {
          out.push('extraCheese')
        }
        break
      case 'overdrive':
        if (e.value === 1 && w.bond >= BOND.extraCheese) out.push('extraCheese')
        break
    }
  }
  if (me) {
    const down = me.shieldF <= 0 || me.shieldB <= 0
    if (down && g.shieldsWereUp) out.push('shieldsDown')
    g.shieldsWereUp = !down
    const coreFrac = me.core / 100
    if (coreFrac < 0.5 && !g.hurtSaid) { out.push('hurting'); g.hurtSaid = true }
  }
  // The autopilot lights after a fight.
  const auto = autoGoal(w) === 'nav'
  if (auto && !g.autoWas && g.fought) { out.push('navClear'); out.push('autoTeach') }
  g.autoWas = auto
  // Now and then: the enemy sings in a fight, the two talk when it is quiet (high Bond unlocks extra banter).
  if (w.tick >= g.nextBanter) {
    g.nextBanter = w.tick + 60 * 9
    const enemies = w.ships.some(s => s.side === 'them' && s.dead === 0 && !s.gone)
    const highBond = w.bond >= BOND.tier1
    const talkCue: CueId = highBond && (w.bond >= BOND.tier2 || g.banterCount % 2 === 0) ? 'bondBanter' : 'chatter'
    if (w.mission.stage === 'fly') {
      if (enemies) out.push(highBond && g.banterCount % 3 === 1 ? 'bondBanter' : 'jingle')
      else out.push(talkCue)
    } else if (w.mission.stage === 'auto') {
      out.push(talkCue)
    }
    g.banterCount++
  }
  return out
}
