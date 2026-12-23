/**
 * The far maps' chunk (`world/dungeons.ts`): the Paperwood and what lies under it, with everything only they need, joined
 * here because neither the world nor the engine nor the renderer holds the others. Loading this module adds, each to a
 * table that starts without it: the pictures (`addSprites`), how a figure is drawn (`addFoePics`, `addFolkPics`) and a side map's scenery (`addSideScenes`) and
 * a map's own chart (`addChartArt`) and inks (`addLooks`), how a foe behaves (`addBrains`) and what the ending looks like (`setFinalePainter`). So whoever has the maps has it all: the
 * shell fetches it (`dungeonLoad.ts`), `world/index.ts` (tests, labs, the stage) holds it from the start. Nothing is
 * listed here: each has its own index.
 */
import { addBrains } from './engine/foeBrain'
import { PAPER_BRAINS } from './engine/foes'
import { PAPER_CHART } from './render/chartPaper'
import { FOE_PICS } from './render/foes'
import { FOLK_PICS } from './render/folk/paperFolk'
import { paintFinale } from './render/finale'
import { addLooks } from './render/looks'
import { PAPER } from './render/looks/paper'
import { UNDERSTORY } from './render/looks/understory'
import { addChartArt, addFoePics, addFolkPics, addSideScenes, setFinalePainter } from './render/pics'
import { SPINE_SCENE } from './render/scenes/spine'
import { addSprites } from './render/sprites'
import { DUNGEON_SPRITES } from './render/spritesDungeons'

addSprites(DUNGEON_SPRITES)
addBrains(PAPER_BRAINS)
addFoePics(FOE_PICS)
addFolkPics(FOLK_PICS)
addSideScenes({ spine: SPINE_SCENE })
addLooks({ paper: PAPER, understory: UNDERSTORY })
addChartArt({ paperwood: PAPER_CHART })
setFinalePainter(paintFinale)

export { DUNGEONS } from './world/dungeons'
