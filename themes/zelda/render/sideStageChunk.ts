/**
 * The side view's painter, one chunk of its own: the stage (`side.ts`, `sideArt.ts`), its figures (`sideActors.ts`) and the
 * HUD it is played under (`hud16.ts`, with the letters of `font16.ts`). Nobody in the town sees any of it, so nothing on `/`
 * imports these files: whoever needs one asks `sideStage()` (`sideStage.ts`), which fetches this module and holds it.
 */
import { setSideFolkPic } from './pics'
import { sideFolkPic } from './sideActors'

// (The Monster Book opened over a side map shows its foes cut out as that map does.)
setSideFolkPic(sideFolkPic)

export { drawStairPush, jumpIcon, leaveSide, paintSide, sideScale, sideWindow, type SideKit } from './side'
export { scale2x, sideBladePic, sideFolkPic, sideHeroPic } from './sideActors'
export { paintContactShadow2x } from './sideArt'
export { HIRES_WINDOW_SKIN } from './hud16'
