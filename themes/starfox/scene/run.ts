/**
 * A run from launch to the last explosion: the sector loop (TRAVEL, driven
 * by the encounter script, → WARNING → BOSS → CLEAR → warp → next sector),
 * the scroll speed, the streak and distance, the arsenal's timers and HUD,
 * and the end (death, or the 3 s Escape hold) with its game-over summary.
 */
import {
  CLEAR_TIME, HEAL_CLEAR, HP_MAX, WARNING_TIME, heal, sectorClearBonus, worldSpeedFor,
} from '../balance'
import { WARP, createArsenal, newSector, shieldUp, tickArsenal } from '../arsenal'
import { PHANTOM } from '../phantom'
import { evaluateSectorMedal, mergeMedalRecord, readMedalStore, saveMedalStore } from '../medals'
import { biomeOf, sectorIndex } from '../ids'
import { bossDownCues, callsignFrom, sectorFor, sectorVars, squadFor, survivorsText } from '../story'
import { readStoredPlayer } from '~/composables/useLeaderboard'
import {
  addScore, breakStreak, live, resetScoreSent,
  type ArsenalHud, type Ctx, type DeathSummary, type RunMode, type SectorClearMedalView,
} from './ctx'

export interface StartOpts {
  mode?: RunMode
  sector?: number
}

export interface Run {
  start(opts?: StartOpts): void
  end(reason: 'death' | 'quit' | 'clear'): void
  returnToTitle(): void
  update(dt: number): void
  /** The encounter script reached WARNING. */
  warning(): void
  /** The boss is dead: CLEAR, bonus, heal, medal evaluation, then warp (or debrief in Score Attack). */
  bossDown(): void
  /** Debug: jump straight to an absolute sector. */
  jump(sector: number): void
  arsenalDirty(): void
  readonly deathEmitted: boolean
}

interface SoundLike {
  unlock(): void
  sfx: { uiStart(): void; explosion(big?: boolean): void; gameOver(): void }
  music: { start(id: string): void; stop(fade?: boolean): void }
}

const WARP_LEAD = 1.0
/** CLEAR after the first Crown: at least this long, and on until the
 * Crown's last words and the ending exchange (14–22 s) are said, up to
 * ENDING_CLEAR_MAX. */
const ENDING_CLEAR_TIME = 11
const ENDING_CLEAR_MAX = 26

export function createRun(ctx: Ctx, sound: SoundLike): Run {
  const tick = { shieldDown: false, overdriveEnd: false, wingOdEnd: false }
  const hud: ArsenalHud = {
    laser: 0, bombs: 0, charge: 0, shield: 0, overdrive: 0, wingOd: 0,
    thrust: 1, thrustMode: 'cruise', mult: 1, streak: 0, slipstream: 0,
    phantom: false, phantomT: 0, volley: false,
  }
  let dirty = true
  let lastKm = 0
  let warped = false
  let warpAt = 0
  let deathAt = 0
  let deathEmitted = true
  let summary: DeathSummary | null = null
  let lastMedal: SectorClearMedalView | null = null

  function clearField() {
    ctx.enemies.clear()
    ctx.shots.clear()
    ctx.obstacles.clear()
    ctx.pickups.clear()
    ctx.fx.clear()
    ctx.sets.clear()
    ctx.boss.clear()
    ctx.phantom.clear()
    ctx.enc.clear()
  }

  function enterSector(sector: number) {
    ctx.sector = sector
    ctx.phase = 'travel'
    ctx.phaseT = 0
    warped = false
    ctx.sectorStartScore = ctx.score
    ctx.sectorKills = 0
    ctx.sectorParries = 0
    ctx.sectorPhantomCleared = false
    const biome = biomeOf(sector)
    ctx.env.setBiome(biome)
    ctx.obstacles.setBiome(biome)
    newSector(ctx.arsenal)
    ctx.enc.start(sector)
    const def = sectorFor(sector - 1)
    ctx.out.title(ctx.mode === 'scoreAttack' ? `SCORE ATTACK · ${def.name}` : def.card)
    ctx.story.sector(sector - 1)
    ctx.out.sector(sector, 'travel')
    dirty = true
  }

  function emitArsenal() {
    const a = ctx.arsenal
    const charge = Math.round(ctx.player.charge * 8) / 8
    const shield = shieldUp(a) ? Math.ceil(a.shieldT) : 0
    const od = Math.ceil(a.overdriveT)
    const wod = Math.ceil(a.wingOdT)
    const thrust = Math.round(a.thrust * 16) / 16
    const thrustMode = a.thrustMode
    const mult = ctx.mult
    const streak = Math.round(Math.min(1, ctx.streakT / 3) * 12) / 12
    const slipstream = Math.ceil(a.slipstreamT)
    const phantom = ctx.phantom.active
    const phantomT = Math.ceil(ctx.phantom.remaining)
    const volley = ctx.squad.volleyActive
    if (
      !dirty && hud.laser === a.laser && hud.bombs === a.bombs && hud.charge === charge && hud.shield === shield
      && hud.overdrive === od && hud.wingOd === wod && hud.thrust === thrust && hud.thrustMode === thrustMode
      && hud.mult === mult && hud.streak === streak && hud.slipstream === slipstream
      && hud.phantom === phantom && hud.phantomT === phantomT && hud.volley === volley
    ) return
    dirty = false
    hud.laser = a.laser
    hud.bombs = a.bombs
    hud.charge = charge
    hud.shield = shield
    hud.overdrive = od
    hud.wingOd = wod
    hud.thrust = thrust
    hud.thrustMode = thrustMode
    hud.mult = mult
    hud.streak = streak
    hud.slipstream = slipstream
    hud.phantom = phantom
    hud.phantomT = phantomT
    hud.volley = volley
    ctx.out.arsenal(hud)
  }

  const run: Run = {
    get deathEmitted() { return deathEmitted },
    start(opts = {}) {
      const mode: RunMode = opts.mode ?? 'campaign'
      const startSector = mode === 'scoreAttack' ? Math.max(1, Math.min(5, Math.floor(opts.sector ?? 1))) : 1
      if (ctx.over || ctx.started) ctx.out.restart(mode)
      ctx.runs++
      clearField()
      ctx.enemies.kills.player = ctx.enemies.kills.wing = 0
      resetScoreSent()
      ctx.mode = mode
      ctx.scoreAttackSector = startSector
      ctx.started = true
      ctx.over = false
      ctx.score = 0
      ctx.rivalGone = false
      ctx.runMedals = []
      lastMedal = null
      breakStreak(ctx)
      ctx.hp = HP_MAX
      ctx.elapsed = 0
      ctx.distance = 0
      lastKm = 0
      ctx.arsenal = createArsenal()
      ctx.invulnUntil = ctx.now + 1.5
      ctx.shake = 0
      ctx.flash = 0
      ctx.hitStop = 0
      ctx.thrustMode = 'cruise'
      ctx.thrustSpeedMul = 1
      ctx.thrustFov = 0
      deathEmitted = false
      summary = null
      const cs = callsignFrom(readStoredPlayer()?.name)
      ctx.squadIds = squadFor(cs)
      ctx.squad.setup(ctx.squadIds)
      ctx.player.reset()
      try {
        const v = parseInt(localStorage.getItem('starfoxHighScore') || '0', 10)
        ctx.bestBefore = mode === 'campaign' && !Number.isNaN(v) ? v : 0
      } catch { ctx.bestBefore = 0 }
      ctx.story.startRun(cs)
      sound.unlock()
      sound.sfx.uiStart()
      sound.music.start('starfox')
      ctx.out.started(mode)
      ctx.out.score(0)
      ctx.out.distance(0)
      ctx.out.health(ctx.hp, HP_MAX)
      ctx.out.boss(0, 0, false, '')
      enterSector(startSector)
    },
    returnToTitle() {
      clearField()
      ctx.started = false
      ctx.over = false
      ctx.mode = 'campaign'
      ctx.phase = 'travel'
      ctx.phaseT = 0
      ctx.hp = HP_MAX
      ctx.env.setBiome('coast')
      ctx.obstacles.setBiome('coast')
      ctx.player.reset()
      ctx.squad.reset()
      ctx.story.hush()
      sound.music.stop(false)
      ctx.out.boss(0, 0, false, '')
    },
    end(reason) {
      if (!live(ctx)) return
      const alive = ctx.squad.members.map(m => m.alive)
      const cleared = reason === 'clear'
      ctx.over = true
      if (reason === 'quit') ctx.hp = 0
      if (!cleared) {
        ctx.out.health(0, HP_MAX)
        ctx.player.explode()
        ctx.story.death(alive)
        sound.sfx.explosion(true)
        sound.sfx.gameOver()
      }
      ctx.sets.clear()
      ctx.boss.clear()
      ctx.phantom.clear()
      sound.music.stop()
      ctx.out.over()
      const def = sectorFor(ctx.sector - 1)
      summary = {
        mode: ctx.mode,
        cleared,
        sector: ctx.sector, index: sectorIndex(ctx.sector), loop: def.loop, name: def.echo ? `${def.echo} · ${def.name}` : def.name,
        survivors: survivorsText(ctx.squadIds, alive), score: ctx.score,
        deflects: ctx.arsenal.deflects, warps: ctx.arsenal.warps, aces: ctx.arsenal.acesCleared,
        rivals: ctx.arsenal.rivalsBeaten, volleys: ctx.arsenal.volleys,
        medals: ctx.runMedals.slice(),
        clearMedal: cleared ? lastMedal : null,
      }
      if (cleared) {
        deathEmitted = true
        ctx.out.death(summary)
      } else {
        deathAt = ctx.now + 0.9
        deathEmitted = false
      }
    },
    update(dt) {
      const demo = !ctx.started
      const warpBoost = ctx.env.warp * 70
      const slipMul = ctx.arsenal.slipstreamT > 0 ? WARP.slipstreamSpeedMul : 1
      const phantomMul = ctx.phantom.active ? PHANTOM.speedMul : 1
      if (ctx.over) ctx.worldSpeed += (14 - ctx.worldSpeed) * Math.min(1, dt * 2)
      else if (demo) ctx.worldSpeed += (26 - ctx.worldSpeed) * Math.min(1, dt * 2)
      else if (ctx.phase === 'boss') ctx.worldSpeed += (16 * ctx.boss.speedMul * (ctx.thrustMode === 'boost' ? 1.25 : ctx.thrustMode === 'brake' ? 0.78 : 1) - ctx.worldSpeed) * Math.min(1, dt * 4)
      else {
        const wantSpeed = Math.min(136, worldSpeedFor(ctx.elapsed, ctx.sector) * ctx.thrustSpeedMul * Math.max(slipMul, phantomMul) + warpBoost)
        ctx.worldSpeed += (wantSpeed - ctx.worldSpeed) * Math.min(1, dt * 7)
      }
      if (ctx.over && !deathEmitted && ctx.now >= deathAt && summary) {
        deathEmitted = true
        ctx.out.death(summary)
      }
      if (!live(ctx)) return
      ctx.elapsed += dt
      // Pause the sector travel timer while inside the Phantom Belt detour
      if (!ctx.phantom.active) ctx.phaseT += dt
      if (ctx.phase === 'warning' && ctx.phaseT >= WARNING_TIME) {
        ctx.phase = 'boss'
        ctx.phaseT = 0
        ctx.boss.start()
        ctx.out.sector(ctx.sector, 'boss')
      } else if (ctx.phase === 'clear') {
        if (ctx.mode === 'scoreAttack') {
          if (ctx.phaseT >= CLEAR_TIME) run.end('clear')
        } else {
          // the first Crown kill holds CLEAR while the ending is said
          const ending = ctx.sector === 5
          const clearTime = ending ? ENDING_CLEAR_TIME : CLEAR_TIME
          const d = ctx.story.director
          const talking = ending && (d.spoken !== null || d.queued > 0) && ctx.phaseT < ENDING_CLEAR_MAX - WARP_LEAD
          if (!warped && ctx.phaseT >= clearTime - WARP_LEAD && !talking) { warped = true; warpAt = ctx.phaseT; ctx.env.warpIn() }
          if (warped && ctx.phaseT >= warpAt + WARP_LEAD) enterSector(ctx.sector + 1)
        }
      }
      ctx.distance += ctx.worldSpeed * dt
      const km = Math.floor(ctx.distance / 100)
      if (km !== lastKm) {
        lastKm = km
        ctx.out.distance(km)
        addScore(ctx, 2)
      }
      if (ctx.streakT > 0) {
        ctx.streakT -= dt
        if (ctx.streakT <= 0) breakStreak(ctx)
      }
      tickArsenal(ctx.arsenal, dt, tick)
      if (tick.shieldDown) ctx.story.cue('shield:down')
      if (tick.shieldDown || tick.overdriveEnd || tick.wingOdEnd) dirty = true
      emitArsenal()
    },
    warning() {
      if (ctx.phase !== 'travel') return
      ctx.phase = 'warning'
      ctx.phaseT = 0
      ctx.out.sector(ctx.sector, 'warning')
      // the banner names the boss that is coming
      ctx.out.boss(0, 0, false, sectorFor(ctx.sector - 1).bossName)
    },
    bossDown() {
      if (!live(ctx)) return
      addScore(ctx, sectorClearBonus(ctx.sector))
      ctx.hp = heal(ctx.hp, HEAL_CLEAR)
      ctx.out.health(ctx.hp, HP_MAX)
      ctx.phase = 'clear'
      ctx.phaseT = 0
      warped = false
      ctx.out.sector(ctx.sector, 'clear')
      // Grade and persist this sector's Mission Medal ribbon
      const def = sectorFor(ctx.sector - 1)
      const sIdx = sectorIndex(ctx.sector)
      const sectorScore = Math.max(0, ctx.score - ctx.sectorStartScore)
      const squadTotal = Math.max(1, ctx.squad.members.length)
      const squadAlive = ctx.squad.members.filter(m => m.alive).length
      const perf = {
        sectorIndex: sIdx,
        score: sectorScore,
        hits: ctx.sectorKills,
        squadAlive,
        squadTotal,
        parries: ctx.sectorParries,
        phantomCleared: ctx.sectorPhantomCleared,
      }
      const ev = evaluateSectorMedal(perf)
      const merged = mergeMedalRecord(readMedalStore(), perf, ev)
      saveMedalStore(merged.store)
      const medalView: SectorClearMedalView = {
        sector: ctx.sector,
        sectorIndex: sIdx,
        name: def.name,
        rank: ev.rank,
        points: ev.points,
        score: sectorScore,
        hits: ctx.sectorKills,
        squadAlive,
        squadTotal,
        parries: ctx.sectorParries,
        phantomCleared: ctx.sectorPhantomCleared,
        upgradedRank: merged.upgradedRank,
        newBestScore: merged.newBestScore,
        tip: ev.tip,
      }
      lastMedal = medalView
      ctx.runMedals.push({ sector: ctx.sector, name: def.name, rank: ev.rank })
      ctx.out.medal(medalView)
      ctx.sfx.medal(ev.rank === 'ACE')
      // whatever the fight still had queued is moot now
      ctx.story.hush()
      for (const k of bossDownCues(ctx.sector - 1)) ctx.story.cue(k, sectorVars(ctx.sector - 1))
    },
    jump(sector) {
      if (!live(ctx)) run.start()
      clearField()
      // what the last sector queued would be said in the wrong place
      ctx.story.hush()
      ctx.env.warpIn()
      enterSector(Math.max(1, Math.floor(sector)))
    },
    arsenalDirty() { dirty = true },
  }
  return run
}
