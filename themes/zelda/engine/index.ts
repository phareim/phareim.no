/** Public engine API used by Zelda.vue, the renderer and the tests. */
export { createGame, stepGame, respawn, resumeAfterWin, toSave, parseSave, hasSideB, cameraFor, enterMap, hasEntry, loadSpot, awayMap, atlasAt, asksToLeave, asksChoice } from './game'
export { mapDef, mapInfo, cellIndex, cellRect, cellDef, tileAt, raised, crystalAt, has, keyCount, addKeys, hasBigKey, cellIsDark, condMet, setSession } from './map'
export { shardPos, SHARD_R, enemyActive } from './enemies'
// A door whose map did not come (`World.lazy`).
export { abortWarp, DOOR_SHUT, DOOR_SHUT_OFFLINE } from './abortWarp'
export { aimOf, hasUseItem, spinReach, swingAngle, swingDur, swingReach, useItems } from './hero'
// What a press of A would do (`action.ts`): the touch deck's picture, and the engine's own choice.
export { aWould, type AWould } from './action'
// The acrobatics and the arts (`moves.ts`)
export { heroZ, airTime, tempestReach, mastered, moveCount, moveDef, knowsArt, artDef, artReady, artRest, isArt, ART_IDS } from './moves'
export { STATS } from './spawn'
// The echo (`echo.ts`), and what the floor is stencilled with.
export { echoMayStand, echoAim, ECHO_R } from './echo'
export { stencilsOf, inStencil, type Stencil } from './stencils'
// The side view's numbers (the lab measures them).
export { SIDE, type SideHero } from './side'
// The Stomp's numbers, and what it would come down on.
export { STOMP, stompAim, type StompAim } from './stomp'
// Test hooks: the play-through test kills bosses directly.
export { ctx, killEnemy, hitEnemy, hurtHero, grant } from './combat'
export { toughOpen, bossOpen, BIG, FALL, falling, itemText } from './combat'
export { clearFoes } from './map'
export { solidTile, circleBlocked, moveCircle, lineClear, type MoveMode } from './map'
// The view as a rule: which view blocks are solid, and the one call that turns it.
export { setViewRule, risesUnderHero, blockedViewTile, hasViewBlocks } from './map'
export { DAY, DAY_LENGTH, HOURS, foeLevel, onDayRoad, setDaytime, wayOut } from './day'
// New Year in the NIGHT MARKET: its times, for the painter.
export { FIVE, ONE, FOUNTAIN, SITS, yearLasts, stepNewYear, type Rocket, type RocketShape } from './newyear'
export { terrainAbove, terrainRise, terrainLevel, heightAt, isRamp, RAMPS } from './terrain'
// The physical puzzles (`puzzles/`): their state and rules for the renderer and tests, and the generator's kits.
export { puzzleInfo, phys, weightOn, startRoll, SLIDE_SPEED, ROLL_SPEED } from './puzzles/index'
export { puzzleKits, solveKit, solveGrid, stampKit, type PuzzleKit, type KitSolution, type KitMove } from './puzzles/kits'
// One row over a head, in passing.
export { asideStays, heardFlag } from './asides'
// Tape as ground, Side B's people, a fight's past on a clock, its story beats, and the ending that is played.
export { layFloor, winding, NO_PENCIL, TIGHT } from './tapes'
export { ghostsOn, deckPlays, startReel, stopReel, reelAt, walkAt, woundTo, tellLoose, noteTurned, TURNED, TURN_HINT } from './ghosts'
export { handOn, TAKES } from './takes'
export { beat, told, BREATH } from './beats'
export { startFinale, FINALE_IN, FINALE_HOLD, FINALE_WAIT } from './finale'
export { decalsShown, tapeTaut, TAPE, type PostAt } from './map'
export { addBrains, brainOf, foeGone, type FoeBrain, type Blow } from './foeBrain'
export * from './explore'
