/**
 * Optional secret gags ("deeds"): playful LucasArts-style discoveries that
 * are never required to beat the game, unlock a brief toast when found,
 * trigger callbacks in the ending, and award a bunny-suit rank on the
 * final card.
 */
import type { Ctx, GameState, Script } from '../types'
import { F } from './flags'

export interface DeedDef {
  id: string
  flag: string
  title: string
  blurb: string
}

export const DEEDS: readonly DeedDef[] = [
  {
    id: 'radio-ears',
    flag: F.earsFlop,
    title: 'Radio Ears',
    blurb: 'Sacrificed coat-hanger ear wires for 1987 Coast Radio',
  },
  {
    id: 'margit',
    flag: 'storeroom.interviewed',
    title: 'Guest of Honour',
    blurb: 'Interviewed Margit the mannequin for Episode 12',
  },
  {
    id: 'chalk-chef',
    flag: 'lab.doodle',
    title: 'Chalk Chef',
    blurb: 'Improved quantum physics with a chalk ham sandwich',
  },
  {
    id: 'bones-pile',
    flag: F.bonesToppled,
    title: 'Rattle and Roll',
    blurb: 'Accidentally disassembled the butler',
  },
  {
    id: 'mouse-guests',
    flag: F.mouseMet,
    title: 'No Carrots Here',
    blurb: 'Woke the boiler-room mice at 11:59',
  },
  {
    id: 'foxtrot',
    flag: F.foxtrot,
    title: 'The 1926 Foxtrot',
    blurb: 'Played Hedvig and Torvald\'s lighthouse record',
  },
  {
    id: 'sardine-tour',
    flag: F.sardineTour,
    title: 'Unopenable Tour',
    blurb: 'Passed the sealed sardines across all three floors',
  },
  {
    id: 'emf-sweep',
    flag: F.emfSweep,
    title: 'Ghost Certified',
    blurb: 'Logged five paranormal EMF readings for Episode 12',
  },
] as const

export const DEED_COUNT = DEEDS.length

export function earnedDeeds(s: GameState): DeedDef[] {
  return DEEDS.filter(d => !!s.flags[d.flag])
}

export function deedCount(s: GameState): number {
  return earnedDeeds(s).length
}

export function endingRank(count: number): string {
  if (count >= DEED_COUNT) return 'GRAND MASTER OF VOLTVIK'
  if (count >= 5) return 'PODCAST LEGEND'
  if (count >= 2) return 'BUNNY-SUIT DETECTIVE'
  return 'QUIZ NIGHT SURVIVOR'
}

/**
 * Record an EMF scan on a named target; on the fifth unique scan, unlock
 * Espen's "Ghost Certified" bonus gag with an extra excited line.
 */
export function* recordEmfScan(c: Ctx, key: string): Script {
  const flag = 'emf.scan.' + key
  if (c.is(flag)) return
  c.set(flag)
  const n = c.bump('emf.scans')
  if (n === 5 && !c.is(F.emfSweep)) {
    c.set(F.emfSweep)
    yield c.sfx('emf')
    yield c.pose('cheer', 1.2)
    yield c.say('Five distinct anomalies! Episode twelve is officially a two-parter!')
  }
}
