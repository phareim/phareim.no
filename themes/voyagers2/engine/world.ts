/**
 * Space Voyagers II: the world and its one `step`. Pure: no DOM, no clock
 * but `world.tick` (60 a second), no chance but `world.rng`. Same seed, same
 * inputs, same flight. The page calls `step` once a tick with what the person
 * pressed; the renderer reads the world; the radio reads `world.events`.
 *
 * A sortie runs in stages: `launch` (out of the Deep Dish's oven door),
 * `fly`, `auto` (the autopilot between nav points: a short cut, not the trip),
 * `land` and `done`. Its goal (`missions.ts`) decides won or lost at the
 * landing; losing the Calzone or the Deep Dish loses it at once. DESIGN.md,
 * "A sortie".
 */
import { BOND, BOSS, GUN, SCORE, SHIPS, SHIELD, SLIDE, SPACE, STREAK, SYSTEMS, TACTICS, TICK } from './balance.ts'
import { aiWeapons, attackersOf, enemiesNear, formOn, setMode, stepAi, stepEscapes } from './ai.ts'
import { clampBond } from './campaign.ts'
import { clearControls, fly, makeControls, steerTo } from './flight.ts'
import { fireGuns, fireSpread, HULLS, leadDir, stepAutoTurrets, stepGunCharge, stepShots, turretWorld } from './guns.ts'
import {
  addTo, angleBetween, copyTo, dist, distSq, forwardTo, maddTo, normTo, q4, qLookTo, rightTo, rotateTo, setTo, subTo, unrotateTo, upTo, v3,
} from './math.ts'
import { launchMissile, stepLock, stepMissiles, turretsLeft } from './missiles.ts'
import type { MissionDef, Placed, ScriptDo, WingmanId } from './missions.ts'
import { chance, makeRng, randInt, randRange } from './rng.ts'
import { calzoneTurret, makeCrew, partnerPilot, partnerTurret, playerTurret, stepDecoys, swapSeats } from './seats.ts'
import type { Crew } from './seats.ts'
import { attach, hasWallWingman, hurt, kill, live, placeAttached, shipAt, spawnShip, wholeness } from './ships.ts'
import type { Controls, Input, Nav, PilotId, Ship, SpawnGroup, SystemId, World } from './types.ts'

export const LAUNCH_TICKS = 150
export const AUTO_TICKS = 200
export const LAND_TICKS = 180
/** After the Calzone is lost: the seats eject, then the sortie ends. */
export const EJECT_TICKS = 200
/** A ship that went lingers this long (its explosion) before it leaves the list. */
export const WRECK_TICKS = 120
/** The autopilot drops the Calzone this far short of the nav point. */
export const ARRIVE_SHORT = 2200
/** A sortie that ends with its target: the explosion plays this long before the end. */
export const FINISH_TICKS = 240

export interface Wingman { kind: Ship['kind']; pilot: string; name: string; skill: number; nerve: number }
export const WINGMEN: Record<WingmanId, Wingman> = {
  dougie: { kind: 'moped', pilot: 'dougie', name: 'MOPED', skill: 0.35, nerve: 0.45 },
  marge: { kind: 'rig', pilot: 'marge', name: 'TALL TALE', skill: 0.6, nerve: 0.95 },
  ridley: { kind: 'tug', pilot: 'ridley', name: 'NOSTALGIA', skill: 0.8, nerve: 0.8 },
  duo: { kind: 'pigeon', pilot: 'duo', name: 'CENTURY PIGEON', skill: 0.7, nerve: 1 },
}

export interface Voyage extends World {
  def: MissionDef
  crew: Crew
  /** The Calzone's own controls this tick (whoever flies it). */
  ctl: Controls
}

export interface WorldOpts {
  seed: number
  mission: MissionDef
  /** The pilot the player is, and where they start: the front seat. */
  pilot: PilotId
  /** The crew's morale 0..1 (the hub's talk): the wing and the back seat fly a little better or worse. */
  morale?: number
  /** The partner's mood 0..1: how steady their hands are on the turret. */
  mood?: number
  /** Ate Nonna's test Volcano before sortie 5 (DESIGN.md, "The Sugar Crash"). */
  sugarCrash?: boolean
  /** Current Co-Pilot & Crew Vibe bond (0..100). */
  bond?: number
}

export function makeInput(): Input {
  return {
    pitch: 0, yaw: 0, roll: 0, burn: false, brake: false, fire: false, missile: false,
    nextTarget: false, attacker: false, swap: false, auto: false, order: null, pick: null, touch: false, overdrive: false,
  }
}

const KM = 1000

export function createWorld(o: WorldOpts): Voyage {
  const def = o.mission
  const other: PilotId = o.pilot === 'rex' ? 'nova' : 'rex'
  const navs: Nav[] = def.navs.map(n => ({
    name: n.name, pos: v3(n.at[0] * KM, n.at[1] * KM, n.at[2] * KM), groups: n.groups, met: false,
  }))
  const w: Voyage = {
    tick: 0,
    rng: makeRng(o.seed),
    talkRng: makeRng(o.seed ^ 0x5eed),
    ships: [],
    shots: [],
    missiles: [],
    decoys: [],
    events: [],
    nextId: 1,
    player: -1,
    carrier: -1,
    seat: 'front',
    front: o.pilot,
    back: other,
    mission: {
      id: def.id, stage: 'launch', t: 0, navs, nav: def.startHome ? 0 : 1, pending: [], result: '', why: '', kills: 0, skipped: 0,
      script: [], flags: {}, homeT: 0, launchers: [], endAt: -1,
    },
    score: 0,
    ejected: false,
    streak: 0,
    streakTimer: 0,
    maxStreak: 0,
    overdrive: 0,
    overdriveTicks: 0,
    swapBonusTicks: 0,
    slideTicks: 0,
    slideCool: 0,
    torpSaves: 0,
    systems: { valves: 0, turret: 0, burner: 0, deck: 0 },
    sugarCrash: !!o.sugarCrash && def.id === 'hansshot',
    sugarTicks: 0,
    sugarCleared: false,
    bond: clampBond(o.bond ?? BOND.start),
    bondGain: 0,
    wallTicks: 0,
    blitzTicks: 0,
    synergyCool: 0,
    swapKills: 0,
    clutchSaves: 0,
    orderSynergies: 0,
    gauntletRound: def.id === 'gauntlet' ? 1 : 0,
    gauntletCleared: 0,
    def,
    crew: makeCrew(),
    ctl: makeControls(),
  }
  const morale = o.morale ?? 0.6
  w.crew.mood = o.mood ?? 0.6
  // The Deep Dish, nose to -z, still.
  const home = spawnShip(w, 'deepdish', 'us', v3(0, 0, 0), q4(), { name: 'DEEP DISH', pilot: 'mei', role: 'protect', speed: 0 })
  home.cruise = 0
  w.carrier = home.id
  // Out of the oven door, nose towards nav 1 (or straight out, for a fight at home).
  const first = navs[1] ?? null
  const dir = first ? normTo(v3(), subTo(v3(), first.pos, home.pos)) : v3(0, 0, -1)
  const start = maddTo(v3(), home.pos, dir, 320)
  start.y -= 30
  const me = spawnShip(w, 'calzone', 'us', start, qLookTo(q4(), dir), { name: 'CALZONE', pilot: o.pilot, speed: 120 })
  me.torps = def.torps ?? 0
  if (me.torps > 0) me.missiles = def.id === 'gauntlet' ? 6 : 4
  w.player = me.id
  def.wing.forEach((id, i) => {
    const wm = WINGMEN[id]
    const side = i % 2 === 0 ? 1 : -1
    const p = maddTo(v3(), start, rightTo(v3(), me.q), side * 80)
    maddTo(p, p, dir, -60)
    // Morale moves how well the wing flies: a tenth of skill either way.
    const skill = Math.max(0.1, Math.min(0.95, wm.skill + (morale - 0.6) * 0.25))
    const s = spawnShip(w, wm.kind, 'us', p, me.q, { name: wm.name, pilot: wm.pilot, ai: 'form', skill, nerve: wm.nerve, speed: 120 })
    formOn(s, me, side)
  })
  ;(def.convoy ?? []).forEach((c, i) => {
    const p = maddTo(v3(), start, dir, -260 - i * 160)
    p.y += 50
    p.x += (i % 2 ? 1 : -1) * 90
    const s = spawnShip(w, c.kind, 'us', p, me.q, { name: c.name, pilot: c.pilot, role: 'protect', ai: 'form', skill: 0.6, nerve: 0.9, speed: 120 })
    formOn(s, me, i % 2 ? 1 : -1)
    if (s.ai) setTo(s.ai.slot, (i % 2 ? 1 : -1) * 160, 40, 260 + i * 120)
  })
  w.events.push({ type: 'cue', cue: def.id === 'gauntlet' ? 'gauntletLaunch' : 'launch' })
  return w
}

function addWorldBond(w: Voyage, amount: number): void {
  if (amount <= 0 || w.bondGain >= BOND.maxSortieGain) return
  const take = Math.min(amount, BOND.maxSortieGain - w.bondGain)
  const before = w.bond
  w.bondGain += take
  w.bond = clampBond(w.bond + take)
  if (before < BOND.extraCheese && w.bond >= BOND.extraCheese) {
    w.events.push({ type: 'cue', cue: 'extraCheese' })
  }
}

export function calzone(w: World): Ship | null {
  return shipAt(w, w.player)
}

function hostileNear(w: Voyage, at: Ship, range: number): boolean {
  for (const s of w.ships) {
    if (!live(s) || s.side === 'us') continue
    // The sortie's target holds the autopilot from much further: you do not fly home past it.
    if (dist(s.pos, at.pos) < (s.role === 'kill' ? range * 3 : range)) return true
  }
  return false
}

/** Is the autopilot lit: nothing hostile near, nothing still to come here? */
export function autoReady(w: Voyage): boolean {
  const m = w.mission
  if (m.stage !== 'fly') return false
  const me = calzone(w)
  if (!live(me)) return false
  if (w.systems.deck > 0) return false
  // Something still to come here (a wave, a defection, help on its way) holds the autopilot.
  if (m.pending.length > 0 || m.script.length > 0) return false
  return !hostileNear(w, me, SPACE.autoClear)
}

/** What the autopilot would do now: fly to a nav point, or land. */
export function autoGoal(w: Voyage): 'nav' | 'land' | 'none' {
  const m = w.mission
  if (!autoReady(w)) return 'none'
  const me = calzone(w)!
  const home = shipAt(w, w.carrier)
  const allMet = m.navs.every(n => n.met)
  if (allMet && live(home) && dist(me.pos, home.pos) < 4000) {
    if (w.def.goal.type === 'survive' && !m.flags.helped) return 'none'
    return 'land'
  }
  if (allMet) return 'nav'
  return 'nav'
}

const TMP = v3()
const FWD = v3()

/** The ship a group goes for. */
function goalFor(w: Voyage, g: SpawnGroup, ref: Ship): Ship | null {
  if (g.goFor === 'carrier') return shipAt(w, w.carrier)
  if (g.goFor === 'protect') {
    const list = w.ships.filter(s => s.role === 'protect' && s.id !== w.carrier && live(s))
    if (list.length) return list[Math.floor(randRange(w.rng, 0, list.length))]!
  }
  return ref
}

/** Put a group of their ships into the fight. */
export function spawnGroup(w: Voyage, g: SpawnGroup, at: Nav, origin?: Ship): Ship[] {
  const me = calzone(w)
  const ref = live(me) ? me : shipAt(w, w.carrier)!
  forwardTo(FWD, ref.q)
  const base = v3()
  if (origin) copyTo(base, origin.pos)
  else switch (g.from) {
    case 'ahead': maddTo(base, ref.pos, FWD, g.range); break
    case 'behind': maddTo(base, ref.pos, FWD, -g.range); break
    case 'left': maddTo(base, ref.pos, rightTo(TMP, ref.q), -g.range); break
    case 'right': maddTo(base, ref.pos, rightTo(TMP, ref.q), g.range); break
    case 'above': maddTo(base, ref.pos, upTo(TMP, ref.q), g.range); break
    case 'below': maddTo(base, ref.pos, upTo(TMP, ref.q), -g.range); break
    case 'far': {
      const a = randRange(w.rng, 0, Math.PI * 2)
      setTo(base, at.pos.x + Math.cos(a) * g.range, at.pos.y + randRange(w.rng, -400, 400), at.pos.z + Math.sin(a) * g.range)
      break
    }
  }
  const out: Ship[] = []
  for (let i = 0; i < g.count; i++) {
    const p = v3(base.x + (i - (g.count - 1) / 2) * 140, base.y + (i % 2) * 60 + (origin ? -120 : 0), base.z + randRange(w.rng, -80, 80))
    const goal = goalFor(w, g, ref)
    const aimAt = live(goal) ? goal.pos : ref.pos
    const q = qLookTo(q4(), normTo(v3(), subTo(v3(), aimAt, p)))
    const bomber = g.kind === 'hound' && g.goFor === 'carrier'
    const s = spawnShip(w, g.kind, 'them', p, q, {
      ai: bomber ? 'strike' : 'attack', skill: g.skill ?? 0.4, nerve: g.kind === 'rat' ? 0.4 : g.ace ? 1 : 0.65,
      pilot: g.ace ?? 'mascot', name: g.ace === 'parmesan' ? 'PRINCE PARMESAN' : g.ace === 'duo' ? 'HANS DUO' : undefined,
    })
    s.target = live(goal) ? goal.id : ref.id
    if (g.ace) s.role = 'ace'
    out.push(s)
  }
  w.events.push({ type: 'spawn', kind: g.kind, value: g.count })
  return out
}

/** A big ship parked at a nav point, with its guns (and the Hut's vent). */
function place(w: Voyage, p: Placed, nav: Nav): Ship {
  const pos = v3(nav.pos.x + p.at[0], nav.pos.y + p.at[1], nav.pos.z + p.at[2])
  const me = calzone(w)
  const face = me ? normTo(v3(), subTo(v3(), me.pos, pos)) : v3(0, 0, 1)
  face.y = 0
  const goal = w.def.goal
  const s = spawnShip(w, p.kind, 'them', pos, qLookTo(q4(), normTo(face, face)), { name: p.name, role: goal.type === 'kill' && goal.kind === p.kind ? 'kill' : '', speed: 0 })
  s.cruise = SHIPS[p.kind].cruise
  if (p.vent) {
    const v = spawnShip(w, 'vent', 'them', pos, s.q, { name: 'THE VENT', role: 'kill' })
    attach(v, s, v3(p.vent[0], p.vent[1], p.vent[2]))
  }
  if (p.launcher) w.mission.launchers.push({ id: s.id, next: 60 * 8, left: p.launcher.max, every: p.launcher.every, group: p.launcher.group })
  w.events.push({ type: 'spawn', kind: p.kind, value: 1 })
  return s
}

/** The Calzone has come to a nav point: the fight there begins. */
function arrive(w: Voyage, idx: number): void {
  const m = w.mission
  const nav = m.navs[idx]!
  if (nav.met) return
  nav.met = true
  w.events.push({ type: 'arrive', value: idx })
  const ambush = w.def.navs[idx]?.ambush === true
  if (w.def.id === 'gauntlet' && idx >= 1 && idx <= 3) {
    w.gauntletRound = idx
    w.events.push({ type: 'cue', cue: `gauntletR${idx}`, value: idx })
  } else {
    w.events.push({ type: 'cue', cue: idx === 0 ? (w.def.startHome ? 'homeFight' : 'home') : ambush ? 'ambush' : 'arrive', value: idx })
  }
  for (const p of w.def.placed ?? []) if (p.nav === idx) place(w, p, nav)
  for (const g of nav.groups) {
    if (g.delay <= 0) spawnGroup(w, g, nav)
    else m.pending.push({ at: w.tick + Math.round(g.delay * 60), group: g, nav: idx })
  }
  for (const e of w.def.events ?? []) if (e.nav === idx) m.script.push({ at: w.tick + Math.round(e.delay * 60), do: e.do })
  // On to the next point: the one after, or home after the last.
  if (idx !== 0) m.nav = idx + 1 < m.navs.length ? idx + 1 : 0
}

/** The autopilot: the cut is over, put the Calzone and its wing short of the next nav point. */
function autoJump(w: Voyage): void {
  const m = w.mission
  const me = calzone(w)!
  const nav = m.navs[m.nav]!
  subTo(TMP, nav.pos, me.pos)
  const d = Math.sqrt(TMP.x * TMP.x + TMP.y * TMP.y + TMP.z * TMP.z)
  normTo(TMP, TMP)
  const at = maddTo(v3(), nav.pos, TMP, -(m.nav === 0 ? 3200 : ARRIVE_SHORT))
  m.skipped += Math.max(0, d - ARRIVE_SHORT) / Math.max(1, me.cruise)
  const q = qLookTo(q4(), TMP)
  const shift = subTo(v3(), at, me.pos)
  // Everything of ours that flies with the Calzone comes along; wrecks, stragglers and parked ships stay behind.
  for (const s of w.ships) {
    if (!live(s)) continue
    if (s.side === 'them') { s.gone = true; continue }
    if (s.id === w.carrier || s.parent >= 0) continue
    if (SHIPS[s.kind].capital && s.role !== 'protect') continue
    s.pos.x += shift.x; s.pos.y += shift.y; s.pos.z += shift.z
    s.q.x = q.x; s.q.y = q.y; s.q.z = q.z; s.q.w = q.w
    s.speed = s.cruise
    // The trip took minutes: shields are full again (armour is not mended in flight).
    const k = SHIPS[s.kind]
    s.shieldF = k.shield
    s.shieldB = k.shield
    s.energy = 1
    s.fuel = 1
    // Between Ace Gauntlet rounds, Tiny's pit drones top up a bit of ordnance & patch armour plates.
    if (w.def.id === 'gauntlet' && s.id === w.player) {
      s.missiles = Math.min(6, s.missiles + 2)
      s.decoys = Math.min(12, s.decoys + 2)
      const patch = k.armour * 0.25
      s.armour.f = Math.min(k.armour, s.armour.f + patch)
      s.armour.b = Math.min(k.armour, s.armour.b + patch)
      s.armour.l = Math.min(k.armour, s.armour.l + patch)
      s.armour.r = Math.min(k.armour, s.armour.r + patch)
    }
  }
  if (w.def.id === 'gauntlet') {
    if (m.navs[1]?.met) w.gauntletCleared = Math.max(w.gauntletCleared, 1)
    if (m.navs[2]?.met) w.gauntletCleared = Math.max(w.gauntletCleared, 2)
  }
  w.systems.valves = 0
  w.systems.turret = 0
  w.systems.burner = 0
  w.systems.deck = 0
  w.sugarTicks = 0
  m.launchers.length = 0
  w.shots.length = 0
  w.missiles.length = 0
  w.decoys.length = 0
  arrive(w, m.nav)
}

/** The Calzone's crew picks targets for the front seat: what it asked for, else what is in front. */
function playerTargeting(w: Voyage, me: Ship, input: Input): void {
  const cur = shipAt(w, me.target)
  if (input.pick !== null) {
    const p = shipAt(w, input.pick)
    if (live(p) && p.side !== me.side && !SHIPS[p.kind].scenery) me.target = p.id
  }
  if (input.attacker) {
    const a = attackersOf(w, me, 4000)[0]
    if (a) me.target = a.id
  }
  if (input.nextTarget) {
    const list = w.ships.filter(s => live(s) && s.side !== me.side && !SHIPS[s.kind].scenery && dist(s.pos, me.pos) < 9000)
    list.sort((a, b) => dist(a.pos, me.pos) - dist(b.pos, me.pos))
    if (list.length) {
      const i = list.findIndex(s => s.id === me.target)
      me.target = list[(i + 1) % list.length]!.id
    }
  }
  // Lost the target (or never had one): the nearest fighter in front, else a big ship's gun, else the big ship.
  if (!live(cur) && !live(shipAt(w, me.target))) {
    forwardTo(FWD, me.q)
    let best = -1, bestScore = Infinity
    for (const s of w.ships) {
      if (!live(s) || s.side === me.side || SHIPS[s.kind].scenery) continue
      const d = dist(s.pos, me.pos)
      if (d > 8000) continue
      subTo(TMP, s.pos, me.pos)
      normTo(TMP, TMP)
      const off = angleBetween(FWD, TMP)
      const k = SHIPS[s.kind]
      const score = d * (1 + off * 1.5) + (k.capital ? 50000 : k.fixed ? 20000 : 0)
      if (score < bestScore) { bestScore = score; best = s.id }
    }
    me.target = best
  }
}

const LEAD = v3()

/** Orders to the wing over the comms: ATTACK (Focus Blitz), SHIELD WALL / FORM, COVER (Clutch Cover), TAUNT (Bait & Switch). */
function giveOrder(w: Voyage, me: Ship, order: NonNullable<Input['order']>): void {
  w.events.push({ type: 'order', kind: order })
  if (order === 'taunt') {
    w.events.push({ type: 'cue', cue: 'order-taunt' })
    // The back seat opens the channel and insults whoever is targeted: it comes for the Calzone and gets rattled.
    const o = shipAt(w, me.target)
    if (live(o) && o.ai && o.side !== me.side) {
      const targetShip = shipAt(w, o.target)
      const isClutch = (o.kind === 'hound' && o.missiles > 0 && (o.lock > 0.15 || o.ai.mode === 'strike'))
        || o.bossState === 'charge'
        || (o.target !== me.id && live(targetShip) && targetShip.side === 'us' && (targetShip.role === 'protect' || targetShip.id === w.carrier))
      o.target = me.id
      o.rattled = isClutch ? 420 : 300
      if (o.ai.mode === 'strike' || o.ai.mode === 'flee') setMode(o.ai, 'attack')
      if (isClutch) {
        if (o.kind === 'hound') o.lock = 0
        if (w.synergyCool <= 0) {
          w.synergyCool = Math.round(TACTICS.synergyCool * 60)
          w.orderSynergies++
          w.clutchSaves++
          w.score += TACTICS.baitBonus
          addOverdrive(w, TACTICS.synergyCharge)
          addWorldBond(w, BOND.synergy)
          w.events.push({ type: 'synergy', a: me.id, b: o.id, kind: 'bait', pos: copyTo(v3(), o.pos), value: TACTICS.baitBonus })
          w.events.push({ type: 'cue', cue: 'synergyBait', a: o.id })
        }
      }
      w.events.push({ type: 'cue', cue: o.pilot === 'parmesan' ? 'taunted-parmesan' : 'taunted', a: o.id })
    }
    return
  }
  const wingmen: Ship[] = []
  for (const s of w.ships) {
    if (!live(s) || s.side !== me.side || !s.ai || s.id === me.id || SHIPS[s.kind].capital || s.role === 'protect') continue
    wingmen.push(s)
  }
  const responder = wingmen.find(s => s.pilot)?.pilot ?? ''
  if (order === 'wall' || order === 'form') {
    wingmen.forEach((s, i) => {
      const side = i % 2 === 0 ? 1 : -1
      s.ai!.order = order
      setTo(s.ai!.slot, side * 52, 8, 45)
      setMode(s.ai!, 'form')
    })
    if (wingmen.length > 0) {
      w.wallTicks = Math.round(TACTICS.wallDuration * 60)
      const k = SHIPS[me.kind]
      const underPressure = me.shieldF < k.shield * 0.55 || me.shieldB < k.shield * 0.55 || attackersOf(w, me, 1500).length > 0
      if (underPressure && w.synergyCool <= 0) {
        w.synergyCool = Math.round(TACTICS.synergyCool * 60)
        w.orderSynergies++
        me.shieldF = Math.min(k.shield, me.shieldF + k.shield * TACTICS.wallPulse)
        me.shieldB = Math.min(k.shield, me.shieldB + k.shield * TACTICS.wallPulse)
        w.score += TACTICS.wallBonus
        addOverdrive(w, TACTICS.synergyCharge * 0.8)
        addWorldBond(w, BOND.synergy)
        w.events.push({ type: 'synergy', a: me.id, kind: 'wall', pos: copyTo(v3(), me.pos), value: TACTICS.wallBonus })
        w.events.push({ type: 'cue', cue: 'synergyWall' })
      }
    }
    const base = order === 'wall' ? 'order-wall' : 'order-form'
    w.events.push({ type: 'cue', cue: responder ? `${base}-${responder}` : base })
    return
  }
  if (order === 'attack') {
    w.wallTicks = 0
    const t = shipAt(w, me.target)
    wingmen.forEach((s, i) => {
      const side = i % 2 === 0 ? 1 : -1
      setTo(s.ai!.slot, side * 70, 10, 60)
      if (live(t)) { s.target = t.id; setMode(s.ai!, 'attack') }
      s.ai!.order = null
    })
    if (wingmen.length > 0 && live(t) && t.side !== me.side) {
      const priority = t.bossPhase > 0 || t.bossState === 'exposed' || t.kind === 'hound' || t.kind === 'turret' || t.kind === 'gorilla' || t.role === 'ace' || t.role === 'kill'
      if (priority) {
        w.blitzTicks = Math.round(TACTICS.blitzDuration * 60)
        if (w.synergyCool <= 0) {
          w.synergyCool = Math.round(TACTICS.synergyCool * 60)
          w.orderSynergies++
          w.score += TACTICS.blitzBonus
          addOverdrive(w, TACTICS.synergyCharge)
          addWorldBond(w, BOND.synergy)
          w.events.push({ type: 'synergy', a: me.id, b: t.id, kind: 'blitz', pos: copyTo(v3(), t.pos), value: TACTICS.blitzBonus })
          w.events.push({ type: 'cue', cue: 'synergyBlitz', a: t.id })
        }
      }
    }
    w.events.push({ type: 'cue', cue: responder ? `order-attack-${responder}` : 'order-attack' })
    return
  }
  // order === 'help' (COVER ME)
  w.wallTicks = 0
  const chasers = attackersOf(w, me, 4000)
  const fallback = chasers[0] ?? enemiesNear(w, me, me.pos, 3200)[0] ?? null
  wingmen.forEach((s, i) => {
    const side = i % 2 === 0 ? 1 : -1
    setTo(s.ai!.slot, side * 70, 10, 60)
    s.ai!.order = 'help'
    if (fallback) { s.target = fallback.id; setMode(s.ai!, 'attack') }
    else s.ai!.order = null
  })
  if (wingmen.length > 0) {
    const k = SHIPS[me.kind]
    const closeChaser = chasers.find(c => dist(c.pos, me.pos) < 1400)
    const missileIn = w.missiles.some(m => m.target === me.id && m.side !== me.side)
    const lowSh = me.shieldF < k.shield * 0.4 || me.shieldB < k.shield * 0.4
    if ((closeChaser || missileIn || lowSh) && w.synergyCool <= 0) {
      w.synergyCool = Math.round(TACTICS.synergyCool * 60)
      w.orderSynergies++
      w.clutchSaves++
      if (closeChaser) closeChaser.target = wingmen[0]!.id
      w.score += TACTICS.coverBonus
      addOverdrive(w, TACTICS.synergyCharge)
      addWorldBond(w, BOND.synergy)
      w.events.push({ type: 'synergy', a: me.id, kind: 'cover', pos: copyTo(v3(), me.pos), value: TACTICS.coverBonus })
      w.events.push({ type: 'cue', cue: 'synergyCover' })
    }
  }
  w.events.push({ type: 'cue', cue: responder ? `order-help-${responder}` : 'order-help' })
}

function endMission(w: Voyage, result: 'won' | 'lost', why: string): void {
  const m = w.mission
  if (m.stage === 'done') return
  m.result = result
  m.why = why
  m.stage = 'done'
  m.t = 0
  if (result === 'won') {
    w.score += SCORE.missionWon
    for (const s of w.ships) if (s.role === 'protect' && live(s) && s.id !== w.carrier) w.score += SCORE.saved
  }
  w.events.push({ type: 'objective', kind: result, value: w.score })
  w.events.push({ type: 'cue', cue: result === 'won' ? 'won' : 'lost' })
}

/** The goal, judged at the landing: won, or lost and why. */
export function judge(w: Voyage): { won: boolean; why: string } {
  const goal = w.def.goal
  const m = w.mission
  const home = shipAt(w, w.carrier)
  if (!m.navs.every(n => n.met)) return { won: false, why: 'navs' }
  switch (goal.type) {
    case 'patrol': return { won: true, why: 'landed' }
    case 'kill': return m.flags.killed ? { won: true, why: 'landed' } : { won: false, why: 'target' }
    case 'protect': {
      const saved = w.ships.filter(s => s.role === 'protect' && s.id !== w.carrier && live(s)).length
      return saved >= goal.min ? { won: true, why: 'landed' } : { won: false, why: 'convoy' }
    }
    case 'defend': return home && live(home) && wholeness(home) >= 1 - goal.maxLoss ? { won: true, why: 'landed' } : { won: false, why: 'oven' }
    case 'survive':
      if (!m.flags.helped) return { won: false, why: 'carrier' }
      return home && live(home) && wholeness(home) >= 1 - goal.maxLoss ? { won: true, why: 'landed' } : { won: false, why: 'oven' }
    case 'duel': return m.flags.duel ? { won: true, why: 'landed' } : { won: false, why: 'duel' }
  }
}

/** Scripted things: the defection, Hans's return, the duel's escorts leaving, help arriving. */
function doScript(w: Voyage, what: ScriptDo | string): void {
  const me = calzone(w)
  if (!me) return
  if (what === 'defect') {
    const duo = w.ships.find(s => live(s) && s.pilot === 'duo' && s.side === 'us')
    if (duo && duo.ai) {
      duo.side = 'them'
      duo.role = 'ace'
      duo.bossPhase = 1
      duo.bossState = ''
      duo.bossTimer = 0
      duo.target = me.id
      duo.ai.leader = -1
      duo.ai.order = null
      duo.ai.nerve = 1
      setMode(duo.ai, 'attack')
      w.events.push({ type: 'cue', cue: 'defect', a: duo.id })
    }
  } else if (what === 'hansBack') {
    const p = maddTo(v3(), me.pos, forwardTo(v3(), me.q), -900)
    p.y += 200
    const s = spawnShip(w, 'pigeon', 'us', p, me.q, { name: 'CENTURY PIGEON', pilot: 'duo', ai: 'attack', skill: 0.85, nerve: 1, speed: 420 })
    formOn(s, me, 1)
    const parm = w.ships.find(o => live(o) && o.kind === 'parmesan')
    if (parm) s.target = parm.id
    setMode(s.ai!, 'attack')
    w.mission.flags.hansClear = true
    w.events.push({ type: 'cue', cue: 'hansBack', a: s.id })
  } else if (what === 'dareLeave') {
    for (const s of w.ships) if (live(s) && s.side === 'them' && s.role !== 'ace' && s.ai) setMode(s.ai, 'flee')
    w.events.push({ type: 'cue', cue: 'dareLeave' })
  } else if (what === 'help') {
    w.mission.flags.helped = true
    for (let i = 0; i < 3; i++) {
      const p = maddTo(v3(), me.pos, rightTo(v3(), me.q), (i - 1) * 300)
      maddTo(p, p, forwardTo(v3(), me.q), 1500)
      const s = spawnShip(w, 'rig', 'us', p, qLookTo(q4(), normTo(v3(), subTo(v3(), me.pos, p))), { name: i === 0 ? 'TALL TALE' : 'RIG ' + (i + 1), pilot: 'marge', ai: 'attack', skill: 0.6, nerve: 1 })
      s.target = -1
    }
    for (const s of w.ships) if (live(s) && s.side === 'them' && s.ai) setMode(s.ai, 'flee')
    w.events.push({ type: 'cue', cue: 'help' })
  }
}

/** The sortie's rules each tick: arrivals, waves that were waiting, the script, launches, losses, the end. */
function stepMission(w: Voyage): void {
  const m = w.mission
  const me = calzone(w)
  for (let i = m.pending.length - 1; i >= 0; i--) {
    const p = m.pending[i]!
    if (p.at <= w.tick) {
      m.pending.splice(i, 1)
      spawnGroup(w, p.group, m.navs[p.nav]!)
    }
  }
  for (let i = m.script.length - 1; i >= 0; i--) {
    const s = m.script[i]!
    if (s.at <= w.tick) { m.script.splice(i, 1); doScript(w, s.do) }
  }
  for (const l of m.launchers) {
    const ship = shipAt(w, l.id)
    if (!live(ship) || l.left <= 0) continue
    if (--l.next <= 0) {
      l.next = Math.round(l.every * 60)
      l.left--
      spawnGroup(w, l.group, m.navs[m.nav === 0 ? m.navs.length - 1 : m.nav - 1] ?? m.navs[0]!, ship)
      w.events.push({ type: 'cue', cue: 'launch-fighters', a: ship.id })
    }
  }
  if (w.def.startHome && m.navs[0]!.met) m.homeT++
  if (m.stage === 'fly' && live(me)) {
    // Flying in by hand counts too.
    const nav = m.navs[m.nav]!
    if (!nav.met && dist(me.pos, nav.pos) < SPACE.navReach) arrive(w, m.nav)
    if (m.nav === 0 && !nav.met) {
      const allMet = m.navs.every((n, i) => i === 0 || n.met)
      if (allMet && dist(me.pos, nav.pos) < 5000) arrive(w, 0)
    }
  }
  // Kills that matter, losses, the duel.
  for (const e of w.events) {
    if (e.type === 'kill') {
      const s = shipAt(w, e.a ?? -1)
      if (s && w.def.goal.type === 'kill' && s.kind === w.def.goal.kind) {
        m.flags.killed = true
        if (w.def.id === 'gauntlet') {
          w.gauntletCleared = 3
          w.events.push({ type: 'cue', cue: 'gauntletWon', a: s.id })
        } else {
          w.events.push({ type: 'cue', cue: 'targetDown', a: s.id })
        }
        if (w.def.goal.endOnKill) m.endAt = w.tick + FINISH_TICKS
      }
      if (s && s.role === 'ace' && s.pilot === 'parmesan' && w.def.goal.type === 'duel') m.flags.duel = true
    }
  }
  // Track round clears during Ace Gauntlet as each round's enemies are eliminated.
  if (w.def.id === 'gauntlet' && m.stage === 'fly' && m.pending.length === 0) {
    const anyFoe = w.ships.some(s => live(s) && s.side === 'them')
    if (!anyFoe) {
      if (m.navs[1]?.met) w.gauntletCleared = Math.max(w.gauntletCleared, 1)
      if (m.navs[2]?.met) w.gauntletCleared = Math.max(w.gauntletCleared, 2)
    }
  }
  for (const s of w.ships) {
    if (s.gone && s.role === 'ace' && !m.flags['gone' + s.id]) {
      m.flags['gone' + s.id] = true
      if (s.pilot === 'parmesan' && w.def.goal.type === 'duel') m.flags.duel = true
      w.events.push({ type: 'cue', cue: s.pilot === 'parmesan' ? 'parmesanFlees' : 'duoFlees', a: s.id })
    }
    // A big ship gone takes its guns with it.
    if (s.parent >= 0 && s.dead === 0) {
      const p = shipAt(w, s.parent)
      if (!p || p.dead > 0) kill(w, s, p ? p.lastHitBy : -1)
    }
    if (s.dead !== 1) continue
    if (s.id === w.player) {
      w.ejected = true
      w.events.push({ type: 'eject', a: s.id })
      w.events.push({ type: 'cue', cue: 'eject' })
    } else if (s.role === 'protect' && m.result === '') {
      w.events.push({ type: 'cue', cue: s.id === w.carrier ? 'carrierLost' : 'convoyLost', a: s.id })
    }
  }
  if (w.ejected && m.stage !== 'done') {
    m.t++
    if (m.t > EJECT_TICKS) endMission(w, 'lost', 'eject')
  }
  const home: Ship | null = shipAt(w, w.carrier)
  if (home !== null && home.dead > 60 && m.stage !== 'done' && !w.ejected) endMission(w, 'lost', 'carrier')
  // The target that ends the sortie: when its explosion has played, the sortie is won.
  if (m.endAt >= 0 && w.tick >= m.endAt && m.stage !== 'done' && !w.ejected) {
    w.score += SCORE.landed
    endMission(w, 'won', 'delivered')
  }
}

function addOverdrive(w: Voyage, amount: number): void {
  if (w.overdriveTicks > 0 || amount <= 0) return
  const wasReady = w.overdrive >= 1
  w.overdrive = Math.min(1, w.overdrive + amount)
  if (!wasReady && w.overdrive >= 1) {
    w.events.push({ type: 'overdrive', a: w.player, value: 0 })
    w.events.push({ type: 'cue', cue: 'overdriveReady' })
  }
}

function activateOverdrive(w: Voyage, me: Ship): void {
  if (w.overdrive < 1 || w.overdriveTicks > 0) return
  w.overdrive = 0
  w.overdriveTicks = Math.round(STREAK.overdriveDuration * 60)
  const k = SHIPS[me.kind]
  me.shieldF = Math.min(k.shield, me.shieldF + k.shield * 0.35)
  me.shieldB = Math.min(k.shield, me.shieldB + k.shield * 0.35)
  me.fuel = Math.min(1, me.fuel + 0.5)
  if (w.systems.valves > 0) {
    w.systems.valves = 0
    w.events.push({ type: 'sysFix', a: me.id, system: 'valves' })
  }
  w.events.push({ type: 'overdrive', a: me.id, value: 1 })
  w.events.push({ type: 'cue', cue: 'overdriveOn' })
}

/** Multi-phase boss spectacles, telegraphed patterns, weak-spot cooling windows, and capital turret-strip rewards. */
function stepBosses(w: Voyage): void {
  const me = calzone(w)
  const m = w.mission
  for (const s of w.ships) {
    if (!live(s)) continue
    if (s.rattled > 0) s.rattled--
    if (s.side !== 'them') continue

    // Stripping all turrets on a capital ship (including the Hut) rewards faster torpedo locks & exposes cooling vents!
    if ((s.kind === 'outlet' || s.kind === 'buffet' || s.kind === 'hut') && !m.flags['stripped' + s.id]) {
      const t = turretsLeft(w, s)
      if (t.total > 0 && t.live === 0) {
        m.flags['stripped' + s.id] = true
        w.events.push({ type: 'cue', cue: 'turretsCleared', a: s.id })
        if (s.kind !== 'hut') {
          s.bossState = 'exposed'
          s.bossTimer = BOSS.turretsClearedExposed
          w.events.push({ type: 'bossExposed', a: s.id, kind: s.kind, pos: copyTo(v3(), s.pos) })
        }
      }
    }

    if (s.bossPhase <= 0) continue

    // A fleeing ace breaks off all boss patterns immediately instead of cycling into exposed.
    if (s.ai?.mode === 'flee') {
      s.bossState = ''
      s.bossTimer = 0
      continue
    }

    // Tick down active boss pattern timers.
    if (s.bossTimer > 0) {
      s.bossTimer--
      if (s.bossTimer <= 0) {
        if (s.bossState === 'charge') {
          s.bossState = 'barrage'
          s.bossTimer = BOSS.barrageTicks
        } else if (s.bossState === 'barrage') {
          s.bossState = 'exposed'
          s.bossTimer = BOSS.exposedTicks
          s.shieldF *= 0.35
          s.shieldB *= 0.35
          w.events.push({ type: 'bossExposed', a: s.id, kind: s.kind, pos: copyTo(v3(), s.pos) })
          w.events.push({ type: 'cue', cue: 'bossExposed', a: s.id })
        } else {
          s.bossState = ''
        }
      }
    }

    const whole = wholeness(s)
    const k = SHIPS[s.kind]
    if (s.kind === 'parmesan') {
      const next = s.bossPhase === 1 && whole <= BOSS.parmesanPhase2 ? 2 : s.bossPhase === 2 && whole <= BOSS.parmesanPhase3 ? 3 : 0
      if (next > 0) {
        s.bossPhase = next
        s.bossState = 'charge'
        s.bossTimer = BOSS.chargeTicks
        s.shieldF = Math.min(k.shield, s.shieldF + k.shield * 0.28)
        s.shieldB = Math.min(k.shield, s.shieldB + k.shield * 0.28)
        w.events.push({ type: 'bossPhase', a: s.id, kind: s.kind, value: next, pos: copyTo(v3(), s.pos) })
        w.events.push({ type: 'cue', cue: next === 2 ? 'bossPhase-parmesan-2' : 'bossPhase-parmesan-3', a: s.id })
      } else if (s.bossPhase >= 2 && s.bossState === '' && w.tick % (15 * 60) === 0 && live(me) && dist(s.pos, me.pos) < 2600) {
        s.bossState = 'charge'
        s.bossTimer = BOSS.chargeTicks
      }
    } else if (s.kind === 'pigeon') {
      if (s.bossPhase === 1 && whole <= BOSS.duoPhase2) {
        s.bossPhase = 2
        s.bossState = 'charge'
        s.bossTimer = BOSS.chargeTicks
        s.shieldF = Math.min(k.shield, s.shieldF + k.shield * 0.25)
        w.events.push({ type: 'bossPhase', a: s.id, kind: s.kind, value: 2, pos: copyTo(v3(), s.pos) })
        w.events.push({ type: 'cue', cue: 'bossPhase-duo-2', a: s.id })
      }
    } else if (s.kind === 'outlet') {
      if (s.bossPhase === 1 && whole <= BOSS.outletPhase2) {
        s.bossPhase = 2
        s.bossState = 'exposed'
        s.bossTimer = 240
        w.events.push({ type: 'bossPhase', a: s.id, kind: s.kind, value: 2, pos: copyTo(v3(), s.pos) })
        w.events.push({ type: 'cue', cue: 'bossPhase-outlet-2', a: s.id })
        const nav = m.navs[m.nav === 0 ? m.navs.length - 1 : m.nav - 1] ?? m.navs[0]!
        spawnGroup(w, { kind: 'rat', count: 2, from: 'far', range: 260, goFor: 'player', delay: 0, skill: 0.5 }, nav, s)
      }
    } else if (s.kind === 'buffet') {
      const next = s.bossPhase === 1 && whole <= BOSS.buffetPhase2 ? 2 : s.bossPhase === 2 && whole <= BOSS.buffetPhase3 ? 3 : 0
      if (next > 0) {
        s.bossPhase = next
        s.bossState = 'exposed'
        s.bossTimer = 240
        w.events.push({ type: 'bossPhase', a: s.id, kind: s.kind, value: next, pos: copyTo(v3(), s.pos) })
        w.events.push({ type: 'cue', cue: next === 2 ? 'bossPhase-buffet-2' : 'bossPhase-buffet-3', a: s.id })
        if (live(me) && dist(s.pos, me.pos) < 3000) {
          subTo(TMP, me.pos, s.pos)
          normTo(TMP, TMP)
          fireSpread(w, s, TMP, 5, 0.08, 10, GUN.speed * 0.72)
        }
      }
    }
  }
}

const SYSTEM_IDS: readonly SystemId[] = ['valves', 'turret', 'burner', 'deck']

/** Systems damage on core breach, and the partner slapping the wood dash with a wrench to fix them. */
function stepSystems(w: Voyage, me: Ship, prevCore: number): void {
  if (me.core < prevCore) {
    // Core hit resets the active kill streak (high-stakes risk/reward).
    w.streak = 0
    w.streakTimer = 0
    if ((w.def.act >= 2 || me.core < 60) && chance(w.rng, 0.35)) {
      const healthy = SYSTEM_IDS.filter(id => w.systems[id] <= 0)
      if (healthy.length > 0) {
        const pick = healthy[randInt(w.rng, healthy.length)]!
        w.systems[pick] = pick === 'deck' ? SYSTEMS.deckRepairTicks : SYSTEMS.repairTicks
        w.events.push({ type: 'sysCrack', a: me.id, system: pick })
        w.events.push({ type: 'cue', cue: 'sysCracked' })
      }
    }
  }
  const repairRate = (me.sinceHit > 180 ? 2 : 1) + (w.bond >= BOND.extraCheese && w.tick % 2 === 0 ? 1 : 0)
  for (const id of SYSTEM_IDS) {
    if (w.systems[id] <= 0) continue
    w.systems[id] = Math.max(0, w.systems[id] - repairRate)
    if (w.systems[id] === 0) {
      w.events.push({ type: 'sysFix', a: me.id, system: id })
      w.events.push({ type: 'cue', cue: 'sysFixed' })
    }
  }
}

/** The Sugar Crash (DESIGN.md): ate Nonna's test Volcano before sortie 5. Survive Nav 1 for +1000 Iron Stomach! */
function stepSugar(w: Voyage, me: Ship, c: Controls): void {
  if (!w.sugarCrash || w.sugarCleared || w.mission.stage !== 'fly') return
  if (w.mission.navs[1]?.met && !hostileNear(w, me, SPACE.autoClear)) {
    w.sugarCleared = true
    w.sugarTicks = 0
    w.score += STREAK.ironStomachBonus
    addWorldBond(w, BOND.ironStomach)
    w.events.push({ type: 'sugar', a: me.id, value: STREAK.ironStomachBonus })
    w.events.push({ type: 'cue', cue: 'ironStomach' })
    return
  }
  if (w.sugarTicks <= 0 && w.tick > 360 && w.tick % (24 * 60) === 0) {
    w.sugarTicks = 210
    w.events.push({ type: 'sugar', a: me.id, value: 0 })
    w.events.push({ type: 'cue', cue: 'sugarCrash' })
  }
  if (w.sugarTicks > 0) {
    w.sugarTicks--
    if (w.seat === 'front') {
      c.pitch = -c.pitch
      c.yaw = Math.max(-1, Math.min(1, c.yaw + Math.sin(w.tick / 7) * 0.2))
    }
  }
}

/** Score kills, streak chains, Overdrive charge, torpedo saves, Hot Seat swap kills, clutch saves & crossfires. */
function scoreKills(w: Voyage): void {
  const me = calzone(w)
  if (w.streakTimer > 0) {
    w.streakTimer--
    if (w.streakTimer <= 0) w.streak = 0
  }
  if (w.overdriveTicks > 0) w.overdriveTicks--
  if (w.swapBonusTicks > 0) w.swapBonusTicks--
  if (w.slideTicks > 0) w.slideTicks--
  if (w.slideCool > 0) w.slideCool--
  if (w.wallTicks > 0) w.wallTicks--
  if (w.blitzTicks > 0) w.blitzTicks--
  if (w.synergyCool > 0) w.synergyCool--

  const extraEvents: typeof w.events = []
  for (const e of w.events) {
    if (e.type === 'torpShot' && me && e.b === me.id) {
      w.torpSaves++
      w.clutchSaves++
      w.streak++
      w.streakTimer = Math.round(STREAK.window * 60)
      if (w.streak > w.maxStreak) w.maxStreak = w.streak
      const mult = Math.min(STREAK.maxMult, Math.max(1, w.streak))
      const pts = STREAK.torpSaveBonus * mult
      w.score += pts
      addOverdrive(w, STREAK.torpSaveCharge)
      addWorldBond(w, BOND.torpSave)
      extraEvents.push({ type: 'clutch', a: me.id, kind: 'torpSave', pos: e.pos, value: pts })
      extraEvents.push({ type: 'cue', cue: 'torpShotDown' })
    } else if (e.type === 'decoy' && me && e.a === me.id && (e.value ?? 0) > 0) {
      addOverdrive(w, STREAK.decoyCharge)
      if (w.seat === 'back') {
        w.clutchSaves++
        w.score += STREAK.clutchBonus
        addWorldBond(w, BOND.clutchSave)
        extraEvents.push({ type: 'clutch', a: me.id, kind: 'decoySave', pos: copyTo(v3(), me.pos), value: STREAK.clutchBonus })
        extraEvents.push({ type: 'cue', cue: 'clutchSave' })
      }
    } else if (e.type === 'kill') {
      const victim = shipAt(w, e.a ?? -1)
      if (!victim || victim.side === 'us') continue
      const by = shipAt(w, e.b ?? -1)
      const basePts = e.value ?? 0
      if (by && by.id === w.player) {
        w.streak++
        w.streakTimer = Math.round(STREAK.window * 60)
        if (w.streak > w.maxStreak) w.maxStreak = w.streak
        const mult = Math.min(STREAK.maxMult, Math.max(1, w.streak))
        const overMult = w.overdriveTicks > 0 ? 2 : 1
        const pts = Math.round(basePts * mult * overMult)
        w.score += pts
        w.mission.kills++
        e.value = pts
        addOverdrive(w, e.seat === 'back' ? STREAK.turretKillCharge : STREAK.killCharge)
        if (w.streak >= 2) extraEvents.push({ type: 'streak', a: me!.id, value: w.streak, pos: e.pos })
        if (w.streak === 3) extraEvents.push({ type: 'cue', cue: 'streak3' })
        else if (w.streak === 5) extraEvents.push({ type: 'cue', cue: 'streak5' })
        if (w.swapBonusTicks > 0) {
          w.swapBonusTicks = 0
          w.swapKills++
          w.score += STREAK.swapBonus
          addOverdrive(w, STREAK.swapKillCharge)
          addWorldBond(w, BOND.swapKill)
          extraEvents.push({ type: 'clutch', a: me!.id, kind: 'swapKill', pos: e.pos, value: STREAK.swapBonus })
          extraEvents.push({ type: 'cue', cue: 'swapKill' })
        } else if (me) {
          const vTgt = shipAt(w, victim.target)
          const savedVip = !!(vTgt && vTgt.side === 'us' && (vTgt.role === 'protect' || vTgt.id === w.carrier) && (victim.kind === 'hound' || victim.target !== me.id))
          const lowMe = me.shieldF <= 0 && me.shieldB <= 0
          if (savedVip || lowMe) {
            w.clutchSaves++
            w.score += STREAK.clutchBonus
            addOverdrive(w, 0.15)
            addWorldBond(w, BOND.clutchSave)
            extraEvents.push({ type: 'clutch', a: me.id, kind: 'clutchSave', pos: e.pos, value: STREAK.clutchBonus })
            extraEvents.push({ type: 'cue', cue: 'clutchSave' })
          }
        }
      } else if (by && by.side === 'us') {
        w.score += Math.round(basePts / 2)
        if (me && w.tick - victim.hitByPlayerAt < 240) {
          w.score += STREAK.crossfireBonus
          addOverdrive(w, 0.12)
          addWorldBond(w, BOND.crossfire)
          extraEvents.push({ type: 'clutch', a: me.id, kind: 'crossfire', pos: e.pos, value: STREAK.crossfireBonus })
        }
        if (me && victim.target === me.id && (me.shieldF <= 0 || me.shieldB <= 0)) {
          extraEvents.push({ type: 'cue', cue: 'clutchSave' })
        }
      }
    }
  }
  for (const x of extraEvents) w.events.push(x)
}

/** One tick. */
export function step(w: Voyage, input: Input): void {
  const m = w.mission
  if (m.stage === 'done' && m.t > 600) return
  const dt = TICK
  w.events.length = 0
  m.t++
  const me = calzone(w)
  const prevCore = me ? me.core : 0
  const c = clearControls(w.ctl)
  const crew = w.crew

  if (live(me)) {
    if (m.stage === 'launch') {
      if (m.t >= LAUNCH_TICKS) {
        m.stage = 'fly'
        m.t = 0
        w.events.push({ type: 'cue', cue: 'launched' })
        // A fight at home begins as the Calzone clears the deck.
        if (w.def.startHome) arrive(w, 0)
      }
    } else if (m.stage === 'fly') {
      if (input.swap) {
        const before = crew.swapping
        swapSeats(w, crew, me)
        const bonusWin = STREAK.swapWindow + (w.bond >= BOND.extraCheese ? 1 : 0)
        if (before === 0 && crew.swapping > 0) w.swapBonusTicks = Math.round(bonusWin * 60) + crew.swapping
      }
      if (input.order) giveOrder(w, me, input.order)
      if (input.overdrive && crew.swapping === 0) activateOverdrive(w, me)
      if (crew.swapping > 0) {
        crew.swapping--
      } else if (w.seat === 'front') {
        playerTargeting(w, me, input)
        c.pitch = input.pitch; c.yaw = input.yaw; c.roll = input.roll
        c.burn = input.burn; c.brake = input.brake
        c.fire = input.fire; c.missile = input.missile
        // Snap-Slide: braking into a hard turn pivots the nose faster, with a cooldown between slides.
        if (c.brake && !c.burn && Math.hypot(c.pitch, c.yaw) > 0.65 && me.speed > SHIPS.calzone.cruise * 0.65 && w.slideTicks <= 0 && w.slideCool <= 0) {
          w.slideTicks = SLIDE.duration
          w.slideCool = SLIDE.duration + SLIDE.cool
          w.events.push({ type: 'slide', a: me.id })
        }
      } else {
        // The partner flies; the sortie's next point is where they go when it is quiet.
        if (me.ai) {
          const goal = m.navs[m.nav]!
          copyTo(me.ai.aim, goal.pos)
          const ac = stepAi(w, me, dt)
          c.pitch = ac.pitch; c.yaw = ac.yaw; c.roll = ac.roll
          c.burn = ac.burn; c.brake = ac.brake; c.fire = ac.fire
        }
        playerTargeting(w, me, { ...input, nextTarget: false, pick: null })
      }
      stepSugar(w, me, c)
      const goal = autoGoal(w)
      if (input.auto && goal !== 'none') {
        m.stage = goal === 'land' ? 'land' : 'auto'
        m.t = 0
        w.events.push({ type: 'auto', kind: goal })
        w.events.push({ type: 'cue', cue: goal === 'land' ? 'landing' : 'autopilot' })
      }
    } else if (m.stage === 'auto') {
      if (m.t >= AUTO_TICKS) { m.stage = 'fly'; m.t = 0; autoJump(w) }
    } else if (m.stage === 'land') {
      const home = shipAt(w, w.carrier)
      if (live(home)) {
        // The Deep Dish's deck takes over: fly in through the oven door.
        subTo(TMP, home.pos, me.pos)
        normTo(TMP, TMP)
        steerTo(c, me, TMP, 0.3)
      }
      if (m.t >= LAND_TICKS) {
        w.score += SCORE.landed
        const j = judge(w)
        endMission(w, j.won ? 'won' : 'lost', j.why)
      }
    }
  }

  // Ships fly. The Calzone under its controls; the AI under theirs; fixed parts ride their hulls.
  for (const s of w.ships) {
    if (!live(s)) continue
    if (s.id === w.player) {
      const turnBoost = w.slideTicks > 0 && c.brake ? SLIDE.turnBoost : 1
      const refuelMult = w.systems.burner > 0 ? 0.65 : 1
      fly(s, c, dt, turnBoost, refuelMult)
      continue
    }
    if (s.parent >= 0) continue
    if (s.ai) {
      const ac = stepAi(w, s, dt)
      fly(s, ac, dt)
      aiWeapons(w, s, ac)
    } else {
      fly(s, makeIdle, dt)
    }
  }
  for (const s of w.ships) {
    if (s.parent < 0 || !live(s)) continue
    const p = shipAt(w, s.parent)
    if (p) placeAttached(s, p)
  }
  // The convoy: freighters creep on to the next nav point and stop short of it; they never chase a fight.
  for (const s of w.ships) {
    if (!live(s) || s.role !== 'protect' || s.id === w.carrier || !SHIPS[s.kind].capital || !s.ai) continue
    const goal = m.navs[m.nav] ?? m.navs[0]!
    copyTo(s.ai.aim, goal.pos)
    if (s.ai.mode !== 'nav') setMode(s.ai, 'nav')
    s.cruise = dist(s.pos, goal.pos) < 900 ? 0 : 60
  }
  // The Calzone's guns and missiles, by seat.
  if (live(me) && m.stage === 'fly' && crew.swapping === 0) {
    const tgt = shipAt(w, me.target)
    const assist = live(tgt) && leadDir(LEAD, me.pos, me, tgt, GUN.speed) && dist(tgt.pos, me.pos) < 2600 ? LEAD : null
    const cone = input.touch ? GUN.assistTouch : GUN.assistKeys
    if (c.fire) fireGuns(w, me, w.seat === 'front' ? 'front' : '', assist, w.seat === 'front' ? cone : 0.03, w.overdriveTicks > 0)
    if (w.seat === 'front' && c.missile) launchMissile(w, me)
    if (w.seat === 'front') partnerTurret(w, crew, me, partnerPilot(w), dt)
    else playerTurret(w, crew, me, input, dt)
  }
  // Locks, for everyone who carries missiles (or the Calzone's torpedoes).
  for (const s of w.ships) if (live(s) && (s.missiles > 0 || s.torps > 0)) stepLock(w, s, dt)
  stepAutoTurrets(w, dt, live(me) ? calzoneTurret(me) : null)
  stepMissiles(w, dt)
  if (live(me)) stepDecoys(w, crew, me)
  stepShots(w, dt)
  stepGunCharge(w, dt)
  // Shields come back after a while without a hit (faster under active Shield Wall).
  for (const s of w.ships) {
    if (!live(s)) continue
    s.sinceHit++
    const walled = s.id === w.player && w.wallTicks > 0 && hasWallWingman(w, s)
    const waitTicks = (walled ? TACTICS.wallRegenWait : SHIELD.wait) * 60
    const regenRate = walled ? SHIELD.regen * TACTICS.wallRegenMult : SHIELD.regen
    if (s.sinceHit > waitTicks && s.bossState !== 'exposed') {
      const k = SHIPS[s.kind]
      s.shieldF = Math.min(k.shield, s.shieldF + k.shield * regenRate * dt)
      s.shieldB = Math.min(k.shield, s.shieldB + k.shield * regenRate * dt)
    }
  }
  if (live(me)) stepSystems(w, me, prevCore)
  stepBosses(w)
  scoreKills(w)
  stepMission(w)
  if (live(me)) stepEscapes(w, me.pos)
  stepHulls(w)
  // Wrecks burn out and leave the list.
  for (let i = w.ships.length - 1; i >= 0; i--) {
    const s = w.ships[i]!
    if (s.dead > 0) s.dead++
    if ((s.dead > WRECK_TICKS || s.gone) && s.id !== w.player && s.id !== w.carrier) w.ships.splice(i, 1)
  }
  w.tick++
}

const makeIdle: Controls = makeControls()

const HL = v3()
/**
 * Big hulls are solid: a ship that flies into one is put back on its skin,
 * slowed, and scraped now and then. Without it the Calzone could sit inside a
 * drive-through and never be shot.
 */
function stepHulls(w: Voyage): void {
  for (const big of w.ships) {
    if (!live(big)) continue
    const h = HULLS[big.kind]
    if (!h) continue
    for (const s of w.ships) {
      if (!live(s) || s === big || SHIPS[s.kind].capital || s.parent >= 0) continue
      const reach = Math.max(h[0], h[1], h[2]) + s.r
      if (distSq(s.pos, big.pos) > reach * reach) continue
      subTo(HL, s.pos, big.pos)
      unrotateTo(HL, big.q, HL)
      const ex = h[0] + s.r, ey = h[1] + s.r, ez = h[2] + s.r
      const k = (HL.x / ex) ** 2 + (HL.y / ey) ** 2 + (HL.z / ez) ** 2
      if (k >= 1) continue
      const f = 1 / Math.sqrt(Math.max(k, 1e-6))
      HL.x *= f; HL.y *= f; HL.z *= f
      rotateTo(HL, big.q, HL)
      addTo(s.pos, big.pos, HL)
      s.speed *= 0.6
      if (s.sinceHit > 30) hurt(w, s, 10, big.pos, big.id)
      w.events.push({ type: 'scrape', a: s.id, b: big.id })
    }
  }
}

/** For the tests: lose the Calzone now. */
export function destroyCalzone(w: Voyage): void {
  const me = calzone(w)
  if (me) kill(w, me, -1)
}

const ALIGN = v3()
const ALIGN_FROM = v3()
/**
 * Are the guns of the seat the player is in on the target's lead, within
 * `cone` (radians) and in range? Touch fires by itself when they are (DESIGN.md,
 * "Guns"): the page asks this each tick.
 */
export function onTarget(w: Voyage, cone: number): boolean {
  const me = calzone(w)
  if (!live(me) || w.mission.stage !== 'fly' || w.crew.swapping > 0) return false
  if (w.seat === 'front') {
    const t = shipAt(w, me.target)
    if (!live(t) || t.side === me.side || dist(t.pos, me.pos) > 2200 || (SHIPS[t.kind].gunproof && t.bossState !== 'exposed')) return false
    if (!leadDir(ALIGN, me.pos, me, t, GUN.speed)) return false
    forwardTo(FWD, me.q)
    return angleBetween(FWD, ALIGN) < cone
  }
  const tur = calzoneTurret(me)
  const t = shipAt(w, w.crew.target)
  if (!tur || !live(t) || dist(t.pos, me.pos) > 1600) return false
  turretWorld(me, tur, ALIGN_FROM, FWD)
  if (!leadDir(ALIGN, ALIGN_FROM, me, t, GUN.turretSpeed)) return false
  return angleBetween(FWD, ALIGN) < cone
}
