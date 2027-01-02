/**
 * Exits as the renderer sees them (the portal's cabinets, the Hall of Fame
 * board, the kiosk, the terminals, the login console, neon signs, the DJ
 * booths on the beach, the NEW LOOK stall on the square, the KODING KATA stand) and the floating label that names an exit while the hero stands next
 * to it.
 *
 * Static parts are painted once per look/art into cached canvases; screens
 * and neon are drawn live over them. Positions come from `s.map.exits` (tile
 * centres). A solid exit's sprite stands on its tile with its bottom on the
 * tile's bottom edge and may reach up over the tile above, like trees and
 * buildings do. The tile painter leaves those tiles bare (`exitTiles`).
 *
 * The isometric view may stand a cabinet, a terminal or the login console drawn by hand in the round (part 25,
 * `iso/machines.ts`): the item names the drawing (`things`) and the regions of this painter's picture that are
 * its screens (`screens`), which that view stands in the drawing's glass, live. `CAB_STYLES` is read by its test.
 * The SLEEPER NEWS newsstand and the NEW LOOK stall are drawn so too (part 26): the newsstand's lit NEWS and the stall's
 * NEW LOOK and mirror are such regions, and the stall's people stand behind its drawn counter as cards of their own
 * (`ThingScreen.stand`, the item's `bare` drawing only what lives). So is the KODING KATA stand: its sign, the desk
 * computer's code and the amber prompt are regions, Linus and Ada cards, and its disk light picks a lit or an unlit drawing.
 */
import type { Dir, ExitLook, ExitSpot, GameState, World } from '../types'
import { TILE } from '../types'
import { mapInfo } from '../engine/index'
import { drawText, textWidth, GLYPH_H } from '../../base/pixel/font'
import { lookCanvases, makeCanvas, paintRows, sprite } from './sheet'
import { DRAWN_LOOK, GIRL_LOOK, type HeroLook } from './heroLook'
import { PAL } from './sprites'
import type { Light } from './tiles'
import type { SceneItem as SortItem } from './renderer'
import { around, hudFont, NEON_SKIN, NOTHING, type Box, type HudSkin } from './hud'
import { BOOKTABLE_H, EASEL_H, GLOBE_H, indoorExits, LECTERN_H } from './exitsIndoor'
import { keptMap, onForget } from '../../base/pixel/kept'

type G = CanvasRenderingContext2D
type Canvas = HTMLCanvasElement
const T = TILE

/** A rectangle (view px) that glows by itself: the light map leaves it at full brightness. */
export interface Emit { x: number; y: number; w: number; h: number; /** The world point it stands on (tiles), for views that move things. */ ax?: number; ay?: number; wall?: boolean; tile?: boolean }

function r(g: G, c: string, x: number, y: number, w = 1, h = 1) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}

// ---------------------------------------------------------------------------
// Which tiles carry a drawn exit (the tile painter leaves them bare)
// ---------------------------------------------------------------------------

/** Looks that bring their own sprite and replace the tile's painted object. */
const OWN_SPRITE: ReadonlySet<ExitLook> = new Set<ExitLook>(['chef', 'profile', 'thesis', 'cabinet', 'board', 'kiosk', 'terminal', 'console', 'stall', 'globe', 'booktable', 'lectern', 'easel'])
const tileCache = new WeakMap<object, Map<number, ExitLook>>()

/** Tile index → look, for exits whose sprite replaces the tile's object. */
export function exitTiles(world: World, mapId: string): Map<number, ExitLook> {
  const info = mapInfo(world, mapId)
  let m = tileCache.get(info.def)
  if (m) return m
  m = new Map()
  for (const mk of info.marks) {
    const e = mk.ent
    if (e.t === 'exit' && e.look && OWN_SPRITE.has(e.look)) m.set(mk.y * info.w + mk.x, e.look)
  }
  tileCache.set(info.def, m)
  return m
}

// ---------------------------------------------------------------------------
// Cabinets
// ---------------------------------------------------------------------------

const CAB_W = 16
const CAB_H = 28
/** Screen glass, relative to the cabinet's top-left. */
const SCR = { x: 3, y: 10, w: 10, h: 8 }

export interface CabStyle {
  body: string; bodyL: string; bodyD: string; trim: string
  /** Marquee: 12×7 pixel map ('.' = background) over per-row background colours. */
  marquee: string[]; bg: string[]
  /** Screen glow colour (light pool). */
  glow: string
}

const M = (...rows: string[]) => rows
const bg7 = (c: string) => [c, c, c, c, c, c, c]

const CABS: Record<string, CabStyle> = {
  figur: {
    // Lag Din Figur, Ulrikke's second: lilac and pink, a figure beside a paint palette.
    body: '#a04ad0', bodyL: '#d08aff', bodyD: '#5e2a86', trim: '#ffd23f', glow: '#ff9ae0',
    bg: ['#c8a8ff', '#cfa8f8', '#d8a8f0', '#e0a8e8', '#e8a8e0', '#f0a8d8', '#f8a8d0'],
    marquee: M(
      '.hhhhh......',
      '.hkskh...y..',
      '.sssss..yyy.',
      'smmmmms..y..',
      '.mmmmm.r.c.l',
      '.bb.bb......',
      '.ww.ww......',
    ),
  },
  miniworld: {
    // Ulrikke's game: the only daylight cabinet in the hall.
    body: '#2f8fe0', bodyL: '#6ac4ff', bodyD: '#1a5aa8', trim: '#ff7ac0', glow: '#7fe0ff',
    bg: ['#4ab8ff', '#5ac0ff', '#6ac8ff', '#7ad0ff', '#8ad8ff', '#9ae0ff', '#5acc8a'],
    // A blocky kid with yellow hair waving beside a little house with a pink roof.
    marquee: M(
      '..yyy...pp..',
      's.yss..pppp.',
      '.msss.pppppp',
      '..mmms.wwww.',
      '..mmm..wcwy.',
      '..b.b..wwwy.',
      '..w.w.......',
    ),
  },
  eventyrland: {
    // Eventyrland, Ulrikke's 3D storybook: a pale castle with pink roofs under a dusk sky.
    body: '#2a7a6a', bodyL: '#5fd0b0', bodyD: '#124a40', trim: '#ffd23f', glow: '#ff9ae0',
    bg: ['#3a2a8a', '#4a2f9a', '#6a3aa8', '#8a48b0', '#b058b8', '#d070b8', '#3fa86e'],
    marquee: M(
      '.....y......',
      '.p...yy...p.',
      'ppp.pppp.ppp',
      '.w..WWWW..w.',
      '.w..WWWW..w.',
      'wwwwWWdWwwww',
      'llllllllllll',
    ),
  },
  battery: {
    body: '#3a1a3a', bodyL: '#5e2e5a', bodyD: '#1e0c20', trim: '#ffd23f', glow: '#ffd23f',
    bg: ['#0b0616', '#120a24', '#1a0e30', '#1a0e30', '#1a0e30', '#120a24', '#0b0616'],
    // A lightning bolt striking a car battery.
    marquee: M(
      '..y.........',
      '.y....r...w.',
      '.yy.kgggggg.',
      '..y.kgRRggg.',
      '.y..kgRRggg.',
      'y...kgggggg.',
      '............',
    ),
  },
  pizzarescue: {
    // Nova & Rex: The Pizza Rescue (fighter.phareim.no), Wasteland '89: the only rust-orange machine in the hall,
    // N and R in white either side of a slice of pizza, over a dusk sky.
    body: '#9a3a14', bodyL: '#e06a24', bodyD: '#521a0c', trim: '#ffd23f', glow: '#ff5a4a',
    bg: ['#2a0f4a', '#3a1058', '#4a1266', '#5a1470', '#7a1470', '#9a1874', '#b01874'],
    marquee: M(
      '...oooooo...',
      'ww.yyyryyww.',
      'w.w.yyyy.w.w',
      'w.w.yryy.ww.',
      'w.w..yy..w.w',
      'w.w..yy..w.w',
      '............',
    ),
  },
  nova: {
    // Nova's Solo Rescue (nova.phareim.no), the sequel, beside Pizza Rescue's rust orange: the midnight blue of Neo York
    // with her red for trim. Nova's blonde mane and red headband, and the tower with the Ball over the skyline.
    body: '#24306e', bodyL: '#4a5fc0', bodyD: '#10142c', trim: '#ff3b5c', glow: '#ffd23f',
    bg: ['#10142c', '#141a3a', '#182048', '#1c2656', '#243068', '#2c3a7a', '#34448c'],
    marquee: M(
      '..yyyy......',
      '.yyyyyy..w..',
      'yrrrrrr..k..',
      'yyysss..kkk.',
      'yyysks..kek.',
      'yy.sss.kkkkk',
      'y.rrrr.kekek',
    ),
  },
  anotherworld: {
    body: '#2a1f4a', bodyL: '#43346e', bodyD: '#171030', trim: '#ff8a3d', glow: '#ff8a3d',
    bg: ['#1a0c3a', '#2a1450', '#56206a', '#9a3070', '#e0585a', '#ff9a4a', '#ffc070'],
    marquee: M(
      '..w.........',
      '........ww..',
      '.......wwww.',
      '........ww..',
      '.k..........',
      'kkk......k..',
      'kkkkk..kkkkk',
    ),
  },
  galaga: {
    // Rex & Nova: Space Voyagers I: the Scooter (a red dart) and the Wagon (white, red nose and fins) going up side by side.
    body: '#1a2f78', bodyL: '#2f4fb0', bodyD: '#0e1a48', trim: '#ffd23f', glow: '#ffd23f',
    bg: bg7('#141a33'),
    marquee: M(
      '..r.....r...',
      '..r....www..',
      '.rrr...wrw..',
      '.rrr...www..',
      'r.r.r.rwwwr.',
      '..y....y.y..',
      '..o....o.o..',
    ),
  },
  voyagers2: {
    // Rex & Nova: Space Voyagers II: the Calzone (white, red nose and fins, the bubble) flying right at a mascot's slice.
    body: '#1a2f78', bodyL: '#2f4fb0', bodyD: '#0e1a48', trim: '#ffd23f', glow: '#ffd23f',
    bg: bg7('#141a33'),
    marquee: M(
      '.........y.y',
      '........yyyy',
      '.r.ww....yy.',
      'orwwwwwrr...',
      '.r..........',
      '.....y......',
      '............',
    ),
  },
  breakout: {
    body: '#4a1440', bodyL: '#7a2a68', bodyD: '#2a0a24', trim: '#ff3b5c', glow: '#ff5f7a',
    bg: bg7('#0b0616'),
    marquee: M(
      'pp.ppp.ppp.p',
      'rrr.rrr.rrr.',
      '.ooo.ooo.ooo',
      'yyy.yyy.yyy.',
      '........w...',
      '............',
      '....cccc....',
    ),
  },
  rtype: {
    body: '#1c2a44', bodyL: '#34507a', bodyD: '#0e1628', trim: '#2ff3ff', glow: '#2f8fff',
    bg: bg7('#050818'),
    marquee: M(
      '.........w..',
      '.gg.........',
      'gggb........',
      'gWbggcpcccc.',
      'GgggwWwwwwww',
      'GG...cpcccc.',
      '...w......w.',
    ),
  },
  invaders: {
    body: '#10281c', bodyL: '#1f4a32', bodyD: '#06140c', trim: '#b6ff4a', glow: '#b6ff4a',
    bg: bg7('#030a06'),
    marquee: M(
      '...l.....l..',
      '....l...l...',
      '...lllllll..',
      '..ll.lll.ll.',
      '.lllllllllll',
      '.l.lllllll.l',
      '.l.l.....l.l',
    ),
  },
  invasive: {
    body: '#3a0f2c', bodyL: '#6a1c4e', bodyD: '#1c0616', trim: '#ff2fa0', glow: '#ff2fa0',
    bg: bg7('#0b0616'),
    marquee: M(
      '..p......p..',
      '...pppppp...',
      '..pppppppp..',
      '..pyppppyp..',
      '..pppppppp..',
      '...p.pp.p...',
      '..p..pp..p..',
    ),
  },
  starfox: {
    body: '#1a2f78', bodyL: '#2f4fb0', bodyD: '#0e1a48', trim: '#fff4ff', glow: '#2f8fff',
    bg: ['#060c30', '#0a1440', '#10205a', '#183078', '#204090', '#1a3070', '#10204a'],
    marquee: M(
      '..w......w..',
      '.....ww.....',
      '.....ww.....',
      '....wbbw....',
      'b..wwwwww..b',
      'bwwwwWWwwwwb',
      '.b...rr...b.',
    ),
  },
  outrun: {
    // Nova & Rex' Drive to the Mountains: the convertible's red, with gold for trim. The range with snow on it
    // under a sunrise, and the red car on the road towards it.
    body: '#8a1c2a', bodyL: '#e2343f', bodyD: '#4a0c16', trim: '#ffe45c', glow: '#ffb83c',
    bg: ['#2c3e8e', '#4c4e9e', '#8a5c9c', '#d07088', '#34374f', '#34374f', '#2f3249'],
    marquee: M(
      '....w.......',
      '...wvv...w..',
      '..vvvVv.wvv.',
      '.vvVVVVvvVVv',
      '.....WW.....',
      '....rrrr....',
      '...rRyyRr...',
    ),
  },
  russian: {
    body: '#2b1c40', bodyL: '#4a3470', bodyD: '#170e24', trim: '#9a4ff0', glow: '#9a4ff0',
    bg: bg7('#0b0616'),
    marquee: M(
      '....cccc....',
      '............',
      '............',
      'vvvvvv..yyyy',
      '..vv..ooyyyy',
      'llllrrrryyoo',
      'llll..rroooo',
    ),
  },
  newgame: {
    // Petter's house: the machine that wipes the quest. Red, with a restart arrow.
    body: '#4a0f1e', bodyL: '#7a1a30', bodyD: '#2a0610', trim: '#ff3b5c', glow: '#ff3b5c',
    bg: ['#1e0610', '#2a0816', '#3a0a1e', '#3a0a1e', '#3a0a1e', '#2a0816', '#1e0610'],
    marquee: M(
      '...wwwww....',
      '..w.....w...',
      '.w.......w..',
      '.w.......w..',
      '.w.....rrrrr',
      '..w.....rrr.',
      '...www...r..',
    ),
  },
  default: {
    body: '#3b2b62', bodyL: '#5a468e', bodyD: '#221640', trim: '#ff2fa0', glow: '#2ff3ff',
    bg: bg7('#12081e'),
    marquee: M(
      '............',
      '.w...pp...w.',
      '.....pp.....',
      '......g.....',
      '..w...g...w.',
      '...cccccc...',
      '..cCCCCCCc..',
    ),
  },
}

// Supermusene (maileg.phareim.no, 2026-10-21): a rose cabinet the colour of Tilda's gingham, the two mice on the
// marquee, Tilda with pink ears and a rose cape, Teo beside her in blue, on the cream of a matchbox label.
CABS.maileg = {
  body: '#c96f74', bodyL: '#f0a8a4', bodyD: '#6e3438', trim: '#ffd23f', glow: '#ff9ae0',
  bg: ['#ffe0d0', '#ffe0d0', '#ffd0c4', '#ffd0c4', '#f7c0b8', '#f7c0b8', '#3fa86e'],
  marquee: M(
    'gg..gggg..gg',
    'mgggmmgggggm',
    '.gggg..gggg.',
    '.kgkg..kgkg.',
    '..gp....gp..',
    '.pppp..cccc.',
    '.p..p..c..c.',
  ),
}

// Vector Horizon (space.phareim.no, 2026-10-28): Nova & Max's twin-stick shooter in vector neon. A navy-black cabinet
// with hot magenta trim and a cyan glow; on the marquee a wireframe fighter over a magenta horizon and its grid.
CABS.horizon = {
  body: '#161848', bodyL: '#2e3290', bodyD: '#080a22', trim: '#ff2fa0', glow: '#2ff3ff',
  bg: ['#05061a', '#070924', '#0a0c2e', '#0e1038', '#140e3e', '#05061a', '#1a0830'],
  marquee: M(
    'w....cc...w.',
    '....c..c....',
    '.w.c.pp.c...',
    '..c......c..',
    '.cccc..cccc.',
    'pppppppppppp',
    'P.p.p..p.p.P',
  ),
}

// Etene (game.phareim.no, 2026-11-27): a flight in drawings after Mœbius, so the one cabinet in the hall that is not
// neon: cream paper with sepia ink for its outline, coral trim, the shade hatched (`eteneInk` below). On the marquee the
// Sirocco, her cream delta wing with coral tips, under a pale moon over the dunes. Its glow is a warm gold, low.
CABS.etene = {
  body: '#e6d2aa', bodyL: '#fbf1dc', bodyD: '#b8976a', trim: '#ef9f8f', glow: '#f1cf6b',
  bg: ['#9cc3d6', '#a6c9d8', '#b4d0da', '#c6d8d8', '#efe2c8', '#edcc99', '#e2bd86'],
  marquee: M(
    '.ww.........',
    'wwww...e....',
    '.ww...eCe...',
    '.....eeeee..',
    '....jeeeeej.',
    'NN...S.S..NN',
    '..NNN....NN.',
  ),
}

// Adventure, Eventyrland's open instance in the arcade: the same castle on a warmer cabinet, so the two are told apart.
CABS.adventure = { ...CABS.eventyrland!, body: '#a8542a', bodyL: '#f0a060', bodyD: '#5e2a12', trim: '#2ff3ff' }

// ---- Night Market Arcade (Arcade II, 2026-12-26) ----

// Neon West (vestland.phareim.no): 3D cassette-cowboy / steampunk ARPG. Rust copper with gold trim; cowboy hat,
// cyan revolver flash and brass frontier gear on a sunset marquee.
CABS.vestland = {
  body: '#5c3424', bodyL: '#a46442', bodyD: '#2e1610', trim: '#ffd23f', glow: '#ff8a3d',
  bg: ['#2a103a', '#4a1848', '#7a2c48', '#b04a3e', '#d86a3a', '#e89048', '#4a241a'],
  marquee: M(
    '...yyyy.....',
    '..yYYYYy..c.',
    '..nnnnnn.cc.',
    '.nNNNNNNn.y.',
    '..kssssk.yYy',
    '..kcccck..y.',
    '..noooon....',
  ),
}

// Ultra Møtråid (metroid.phareim.no): 2D Metroidvania trilogy starring Kira Vix. Crimson-steel with teal trim;
// Kira's crimson power helmet with glowing teal visor beside a pulsing alien core.
CABS.metroid = {
  body: '#6e162e', bodyL: '#b8324c', bodyD: '#300816', trim: '#3fd8b0', glow: '#3fd8b0',
  bg: ['#081020', '#0c182a', '#102034', '#14263a', '#102034', '#0c182a', '#081020'],
  marquee: M(
    '..rrrr......',
    '.rRRRRr..tt.',
    'rRttttRr.tlt',
    'rRttttRrtltl',
    '.rRRRRr..t.t',
    '..yyyy......',
    '..oooo......',
  ),
}

// Commodore 64 (c64.phareim.no): iconic breadbin taupe with Commodore blue trim and the rainbow C= badge.
CABS.c64 = {
  body: '#8b7a68', bodyL: '#b8a894', bodyD: '#4c4036', trim: '#6c7aff', glow: '#6c7aff',
  bg: bg7('#352879'),
  marquee: M(
    '............',
    '..cccc.rrrr.',
    '.cc....oooo.',
    '.c.....yyyy.',
    '.cc....llll.',
    '..cccc.bbbb.',
    '............',
  ),
}

// DRIVE (drive.phareim.no): real-world 3D OSM street driving. Midnight asphalt charcoal with electric cyan trim;
// a sports car rear with glowing twin red tail-lights.
CABS.drive = {
  body: '#242a3a', bodyL: '#4c5a78', bodyD: '#101420', trim: '#2ff3ff', glow: '#2ff3ff',
  bg: ['#0b0e20', '#101630', '#182040', '#1e2848', '#2a2a3e', '#202030', '#141422'],
  marquee: M(
    '............',
    '....cccc....',
    '..ccwwwwcc..',
    '.kggggggggk.',
    '.krrggggrrk.',
    '.kKKKKKKKKk.',
    '..kk....kk..',
  ),
}

// Ringfall 2089 (war.phareim.no): retro-manga 3D mech-tank action on an inked Earth globe. Olive mecha plate
// with crimson trim; ANEGO mech-tank silhouette over a curved cyan-teal horizon.
CABS.war = {
  body: '#32423a', bodyL: '#5c786a', bodyD: '#18221e', trim: '#ff3b5c', glow: '#ff3b5c',
  bg: ['#181020', '#2a1628', '#4a1e2e', '#7a2a34', '#262030', '#101824', '#0b121e'],
  marquee: M(
    '....r.......',
    '..ggggg.rr..',
    '.gGGrrGg....',
    '.gGGGGGGg...',
    '..kk..kk....',
    '.ccTTTTTTcc.',
    'ccTTTTTTTTcc',
  ),
}

// Silk Slap! (fantasy.phareim.no): 2D tea-debt comedy fighter. Lacquered crimson-plum with gold trim;
// an open silk fan beside a porcelain teacup.
CABS.fantasy = {
  body: '#6e1848', bodyL: '#b83c78', bodyD: '#320820', trim: '#ffd23f', glow: '#ff5fd0',
  bg: ['#240a24', '#360e30', '#4a123a', '#5c1842', '#6e1c48', '#4a1234', '#2a0a20'],
  marquee: M(
    '....yyyy....',
    '..yyppppyy..',
    '.yppmmmmppy.',
    '.yppwwwwppy.',
    '..yyyppyyy..',
    '....yyyy..ww',
    '.....yy...wW',
  ),
}

// LEGACY: The Ancient Wood (legacy.phareim.no): shared retro forest text adventure. Dark forest mahogany with
// phosphor-lime trim; an ancient emerald tree beside a glowing lantern.
CABS.legacy = {
  body: '#2a3822', bodyL: '#4c663c', bodyD: '#121a0e', trim: '#b6ff4a', glow: '#58ff9a',
  bg: bg7('#081408'),
  marquee: M(
    '....llll....',
    '..llLLLLll..',
    '.lLLlLLlLLl.',
    '..lLLLLLLl..',
    '....nnnn..y.',
    '....nNNn.yey',
    '...nnNNnn.y.',
  ),
}

// Carmens Eventyr (carmen.phareim.no): 3D lineless Chromosphere thief/parkour episodes. Scarlet and teal;
// a wide-brim crimson hat and trenchcoat silhouette over twilight rooftops.
CABS.carmen3d = {
  body: '#b82848', bodyL: '#f05a72', bodyD: '#5c1024', trim: '#3fd8b0', glow: '#ff8a3d',
  bg: ['#3a1a4a', '#6a2658', '#a03c58', '#d86248', '#ff8a3d', '#ffb060', '#241432'],
  marquee: M(
    '....rrrr....',
    '..rrrrrrrr..',
    '....ssss....',
    '...rrrrrr...',
    '..rrRRRRrr..',
    'kK.kk..kk.Kk',
    'KKKKKKKKKKKK',
  ),
}

// Ganymede (ganymede.phareim.no): cozy hex-globe 4X of moss & music on Jupiter's moon. Mossy teal with warm gold trim;
// banded Jupiter rising over mossy terrain and a glowing tent.
CABS.ganymede = {
  body: '#24524a', bodyL: '#488c7c', bodyD: '#102a26', trim: '#ffd23f', glow: '#3fd8b0',
  bg: ['#0d1832', '#122242', '#182e52', '#1e3a5c', '#244664', '#16383a', '#102a2c'],
  marquee: M(
    '.......oooo.',
    '......oyyyyo',
    '......oiiyyo',
    '..y....oooo.',
    '.yyy........',
    'ltttttlltttl',
    'TTTTTTTTTTTT',
  ),
}

// La Portee (terraform.phareim.no): wordless Mœbius bande-dessinée strategy redux on Ganymede. Drawn in sepia ink on
// warm parchment paper like Etene (`eteneInk` below), with teal trim and a low warm gold glow.
CABS.terraform = {
  body: '#dfd0b0', bodyL: '#f7eed8', bodyD: '#a89470', trim: '#3fd8b0', glow: '#ffd23f',
  bg: ['#a2c8da', '#b0d2de', '#c2dcdf', '#d8e4dc', '#efe4ca', '#e4d0a6', '#d4ba8a'],
  marquee: M(
    '.......oo...',
    '..w...oyyo..',
    '..w....oo...',
    '.www........',
    '.wNw....tt..',
    'NNNN..ttTTtt',
    'NNNNNNNNNNNN',
  ),
}

// BLUE (blue.phareim.no): fast 3D arcade comet-looping on tiny planets. Electric cobalt with cyan trim;
// a tiny azure planet orbited by a bright cyan comet tail.
CABS.blue = {
  body: '#163890', bodyL: '#3c74e0', bodyD: '#0a1a4a', trim: '#2ff3ff', glow: '#2ff3ff',
  bg: bg7('#050a24'),
  marquee: M(
    '.........ww.',
    '...bbbb.cc..',
    '..bccccb....',
    '..bcbbcb.y..',
    '.y.bbbb.....',
    '..c.........',
    '............',
  ),
}

function cabStyle(art?: string): CabStyle {
  return (art && CABS[art]) || CABS.default!
}

const cabCache = keptMap<string, Canvas>()

function cabinetCanvas(art?: string): Canvas {
  const key = art && CABS[art] ? art : 'default'
  let c = cabCache.get(key)
  if (c) return c
  const st = cabStyle(art)
  c = makeCanvas(CAB_W, CAB_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Silhouette
  r(g, k, 1, 0, 14, 1); r(g, k, 0, 1, 1, 26); r(g, k, 15, 1, 1, 26); r(g, k, 1, 27, 14, 1)
  // Marquee box: lit panel with the game's logo.
  r(g, st.bodyL, 1, 1, 1, 7); r(g, st.bodyD, 14, 1, 1, 7)
  st.marquee.forEach((row, y) => {
    for (let x = 0; x < 12; x++) {
      const ch = row[x]!
      r(g, ch === '.' ? st.bg[y]! : PAL[ch] ?? st.bg[y]!, 2 + x, 1 + y)
    }
  })
  r(g, st.trim, 1, 8, 14, 1)
  // Screen section: side panels, dark bezel (the glass is drawn live).
  r(g, st.bodyL, 1, 9, 1, 14); r(g, st.body, 14, 9, 1, 14)
  r(g, '#07040f', 2, 9, 12, 10)
  r(g, '#1c1030', 2, 18, 12, 1)
  // Control panel: highlight edge, face, joystick, two buttons.
  r(g, st.bodyL, 1, 19, 14, 1)
  r(g, st.body, 1, 20, 14, 2)
  r(g, st.bodyD, 1, 22, 14, 1)
  r(g, k, 4, 19, 1, 2)
  r(g, '#ff3b5c', 3, 17, 3, 2); r(g, '#ffb0c8', 3, 17, 1, 1); r(g, '#9e1638', 5, 18, 1, 1)
  r(g, st.trim, 8, 20, 2, 1); r(g, '#fff4ff', 11, 20, 2, 1)
  // Lower body and coin door with two lit slots.
  r(g, st.body, 1, 23, 14, 4)
  r(g, st.bodyL, 1, 23, 1, 4)
  r(g, st.bodyD, 14, 23, 1, 4)
  r(g, '#12081e', 5, 23, 6, 4)
  r(g, '#ff8a3d', 6, 24, 1, 2); r(g, '#ff8a3d', 9, 24, 1, 2)
  r(g, st.bodyD, 1, 26, 14, 1)
  // Side-art stripe down the lit side.
  r(g, st.trim, 1, 10, 1, 3)
  if (key === 'etene' || key === 'terraform') eteneInk(g, st)
  cabCache.set(key, c)
  return c
}

/**
 * Etene's cabinet is drawn like a page of its album, not lit like the rest of the hall: the outline in sepia ink instead
 * of the night's near-black, the shaded side and the lower body cross-hatched in ink, the stick's ball and the buttons
 * coral and ochre, the coin slots gold, and a signature stroke under the marquee.
 */
function eteneInk(g: G, st: CabStyle) {
  const ink = PAL.N!
  r(g, ink, 1, 0, 14, 1); r(g, ink, 0, 1, 1, 26); r(g, ink, 15, 1, 1, 26); r(g, ink, 1, 27, 14, 1)
  // hatching: every other px on the shaded right panel, diagonals on the lower body beside the coin door
  for (let y = 10; y < 22; y += 2) r(g, ink, 14, y)
  for (let y = 23; y < 27; y++) { r(g, ink, 1 + ((y + 1) % 3), y); r(g, ink, 12 + (y % 3), y) }
  // the stick's ball and the buttons in the album's colours, the slots gold
  r(g, '#ef9f8f', 3, 17, 3, 2); r(g, '#fbf1dc', 3, 17, 1, 1); r(g, '#b8695c', 5, 18, 1, 1)
  r(g, '#f1cf6b', 11, 20, 2, 1)
  r(g, '#f1cf6b', 6, 24, 1, 2); r(g, '#f1cf6b', 9, 24, 1, 2)
  // a signature: a short ink stroke on the trim, right of the middle
  r(g, ink, 10, 8, 3, 1); r(g, st.trim, 11, 8, 1, 1)
}

/** Tiny attract-mode loop on a cabinet screen. (x, y) is the glass's top-left in view px. */
function drawScreen(g: G, art: string | undefined, x: number, y: number, t: number, seed: number) {
  const W = SCR.w
  const H = SCR.h
  const f = (c: string, px: number, py: number, w = 1, h = 1) => {
    if (px >= W || py >= H || px + w <= 0 || py + h <= 0) return
    const x0 = Math.max(0, px)
    const y0 = Math.max(0, py)
    r(g, c, x + x0, y + y0, Math.min(W, px + w) - x0, Math.min(H, py + h) - y0)
  }
  const tri = (v: number, n: number) => { const p = ((v % (2 * n)) + 2 * n) % (2 * n); return p < n ? p : 2 * n - p }
  switch (art) {
    case 'galaga': {
      // Space Voyagers: a mirror-ball drone swaying over the two ships, the Wagon (white) and the Scooter (red).
      f('#141a33', 0, 0, W, H)
      for (let i = 0; i < 5; i++) f(i % 2 ? '#8f9fca' : '#4a5a8c', (i * 7 + 2) % W, Math.floor(t * 9 + i * 3.3) % H)
      const bx = 4 + Math.round(Math.sin(t * 2.4 + seed) * 3)
      f('#c4d0d8', bx, 1, 2, 2); f('#fff6e0', bx, 1); f('#ffd23f', bx - 1, 0); f('#ffd23f', bx + 2, 0)
      if (Math.floor(t * 4) % 3 === 0) f('#ffe27a', 4, 4)
      f('#ff4f6e', 4, 5); f('#fff6e0', 3, 6, 3, 2); f('#ff4f6e', 2, 7); f('#ff4f6e', 6, 7)
      f('#ff4f6e', 9, 6, 1, 2); f('#ffd23f', 9, 5)
      return
    }
    case 'voyagers2': {
      // Space Voyagers II: overdrive star streaks, the Calzone bobbing with thruster surge, twin bolts at a Franchise slice ship.
      f('#141a33', 0, 0, W, H)
      const surge = Math.floor(t * 0.7 + seed) % 3 === 0
      const speed = surge ? 18 : 11
      for (let i = 0; i < 6; i++) {
        const sx = W - 1 - (Math.floor(t * speed + i * 4.1) % W)
        const sy = (i * 5 + 1) % H
        f(surge && i % 2 === 0 ? '#2ff3ff' : i % 2 ? '#8f9fca' : '#4a5a8c', sx, sy, surge && i % 3 === 0 ? 2 : 1, 1)
      }
      const cy = 4 + Math.round(Math.sin(t * 2 + seed) * 1)
      f('#cc3a36', 1, cy - 1); f('#cc3a36', 1, cy + 1)
      f('#fff6e0', 1, cy, 4, 1); f('#9fc4dc', 3, cy - 1); f('#cc3a36', 5, cy)
      if (surge) {
        f('#2ff3ff', 0, cy - 1); f('#fff4ff', 0, cy); f('#2ff3ff', 0, cy + 1)
      } else {
        f('#ff8a3d', 0, cy)
      }
      const ry = 2 + Math.round(Math.sin(t * 2.6 + seed + 1) * 1)
      f('#f2ca52', 8, ry, 2, 1); f('#f2ca52', 8, ry + 1); f('#784a30', 7, ry - 1); f('#784a30', 10, ry - 1)
      if (Math.floor(t * 4 + seed) % 4 === 0) f('#ff2fa0', 8, ry)
      if (Math.floor(t * 5) % 2 === 0) {
        const bx = 6 + (Math.floor(t * 10) % 2)
        f('#ffe27a', bx, cy); f('#2ff3ff', bx - 1, cy - 1)
      }
      return
    }
    case 'breakout': {
      // Space Paddle: Solar Monolith core flanked by chain bricks, curved plasma ball & Kinetic Parry flash on the cyan paddle.
      f('#0b0616', 0, 0, W, H)
      const fever = Math.floor(t * 0.6 + seed) % 4 === 0
      const cols = ['#ff3b5c', '#ff8a3d', '#ffd23f']
      for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
        const bx = i * 3 + (row % 2)
        if (row < 2 && bx >= 3 && bx <= 5) continue
        if ((i + row + Math.floor(t / 2.5)) % 5 !== 0) f(row === 1 && i === 2 && fever ? '#2ff3ff' : cols[row]!, bx, row, 2, 1)
      }
      // Solar Monolith boss anomaly pulsing at top center.
      const pulse = Math.floor(t * 3 + seed) % 2
      f('#ff8a3d', 4, 0, 2, 2); f(pulse ? '#fff4ff' : '#ffd23f', 4 + pulse, 0)
      const ballX = Math.round(tri(t * 7 + seed * 3, 9))
      const ballY = 2 + Math.round(tri(t * 5.2, 4))
      const parry = ballY === 6
      const px = Math.max(0, Math.min(W - 3, ballX - 1))
      if (parry) f('#fff4ff', px - 1, 6, 5, 1)
      f(fever ? '#2ff3ff' : '#ff8a3d', Math.max(0, ballX - 1), Math.max(2, ballY - 1))
      f(fever || parry ? '#2ff3ff' : '#fff4ff', ballX, ballY)
      f(parry ? '#fff4ff' : '#2ff3ff', px, 7, 3, 1)
      return
    }
    case 'rtype': {
      // G-Type: scrolling cavern walls, tactical Force Pod detaching/docking, 3-tier Wave Cannon beam & biomechanical boss core.
      f('#050818', 0, 0, W, H)
      const scroll = Math.floor(t * 6 + seed * 3)
      for (let i = 0; i < W; i++) {
        if ((i + scroll) % 3 !== 0) f('#1c2a44', i, 0)
        if ((i + scroll + 1) % 4 !== 0) f('#1c2a44', i, 7)
      }
      for (let i = 0; i < 3; i++) f('#5a5285', W - 1 - (Math.floor(t * 10 + i * 4.7) % W), 1 + ((i * 3 + 1) % 5))
      const sy = 3 + Math.round(Math.sin(t * 1.7 + seed))
      f('#8f86b8', 0, sy, 3, 2); f('#2ff3ff', 3, sy); f('#cfc6ff', 1, sy - 1)
      const phase = Math.floor(t * 2.5 + seed) % 4
      if (phase === 1) f('#ffd23f', 3, sy)
      if (phase === 2) { f('#2ff3ff', 4, sy, 6, 1); f('#fff4ff', 5, sy, 4, 1) }
      const podX = 4 + Math.floor(tri(t * 1.6 + seed, 3))
      f('#ff8a3d', podX, sy, 2, 1); f(phase === 2 ? '#fff4ff' : '#ffd23f', podX, sy)
      const bossY = 2 + (Math.floor(t * 1.3 + seed) % 3)
      f('#b01874', 8, bossY, 2, 3); f(phase === 2 ? '#fff4ff' : '#ff2fa0', 8, bossY + 1)
      return
    }
    case 'invaders': {
      // Space Invaders: sweeping Mystery Saucer, Shielded Crab buckler, marching formation, scorched bunkers & fever shot.
      f('#030a06', 0, 0, W, H)
      const ufo = Math.floor(t * 4 + seed * 3) % 16
      if (ufo < W) { f('#ff2fa0', ufo, 0, 2, 1); f('#ffd23f', ufo, 0) }
      const off = Math.floor(t * 2 + seed) % 2
      const legs = Math.floor(t * 2 + seed) % 2
      for (let row = 0; row < 2; row++) for (let i = 0; i < 2; i++) {
        const ix = 1 + i * 4 + off
        const iy = 1 + row * 2
        const col = row ? '#b6ff4a' : '#fff4ff'
        f(col, ix, iy, 3, 1)
        if (legs) { f(col, ix, iy + 1); f(col, ix + 2, iy + 1) } else f(col, ix + 1, iy + 1)
        if (row === 0 && i === 0) f('#2ff3ff', ix, iy + 1, 3, 1)
      }
      f('#3fa86e', 1, 5, 2, 1); f('#3fa86e', 7, 5, 2, 1)
      const cx = Math.round(tri(t * 3 + seed, 7))
      f('#b6ff4a', cx + 1, 6); f('#b6ff4a', cx, 7, 3, 1)
      const shotPhase = Math.floor(t * 6 + seed) % 4
      if (shotPhase < 2) f(shotPhase === 0 ? '#2ff3ff' : '#fff4ff', cx + 1, 4 - shotPhase, 1, 2)
      return
    }
    case 'invasive': {
      // Invasive: beating organic ceiling with a mitosis Heart, glowing organ nodes, falling gold motes & full Plasma Lance beam.
      f('#0b0616', 0, 0, W, H)
      const beat = Math.floor(t * 2.2 + seed) % 2
      const lance = Math.floor(t * 1.1 + seed) % 4 === 0
      f(beat ? '#ff2fa0' : '#b01874', 0, 0, W, 2)
      f(lance ? '#fff4ff' : '#ff3b5c', 4, 0, 2, 2); f('#fff4ff', 4 + beat, 0)
      const a = 1 + Math.floor(tri(t * 1.3 + seed, 4))
      const b = 1 + Math.floor(tri(t * 0.9 + seed + 2, 4))
      f('#ff2fa0', 2, 2, 1, a); f('#b6ff4a', 2, Math.min(5, 1 + a))
      f('#ff2fa0', 7, 2, 1, b); f('#ffd23f', 7, Math.min(5, 1 + b))
      f('#ffd23f', 1, 7); f('#ffd23f', 4, 7); f('#ffd23f', 8, 7)
      const cx = lance ? 4 : Math.round(tri(t * 3 + seed, 8))
      f('#2ff3ff', cx, 6, 2, 1)
      if (lance) {
        f('#2ff3ff', cx, 1, 2, 5); f('#fff4ff', cx, 2, 1, 4)
        f('#ffd23f', 2, 4 + beat); f('#ffd23f', 7, 3 + beat)
      } else if (beat) {
        f('#2ff3ff', cx, 3, 1, 2)
      }
      return
    }
    case 'starfox': {
      // Star Fox: scrolling terrain horizon, expanding gold Warp Ring, Arwing banking & barrel-roll parry glint with twin bolts.
      f('#1a3a9a', 0, 0, W, 4); f('#3f68d0', 0, 3, W, 1)
      f('#123a2a', 0, 4, W, 4)
      for (let i = 0; i < 2; i++) f('#3fd8b0', 0, 4 + Math.floor((t * 6 + i * 2) % 4), W, 1)
      const ring = Math.floor(t * 2.2 + seed) % 3
      const rx = 3 + (ring === 0 ? 1 : 0)
      const rw = ring === 0 ? 3 : 4
      f('#ffd23f', rx, 1, rw, 1); f('#ffd23f', rx, 3, rw, 1)
      f('#ffd23f', rx, 2); f('#ffd23f', rx + rw - 1, 2)
      if (ring === 2) f('#fff4ff', rx + 1, 1, 2, 1)
      const ax = 3 + Math.round(Math.sin(t * 1.5 + seed) * 2)
      const roll = Math.floor(t * 2.4 + seed) % 5 === 0
      f('#2ff3ff', Math.min(W - 1, ax + 5), 3)
      if (Math.floor(t * 5 + seed) % 2 === 0) { f('#b6ff4a', ax, 3); f('#b6ff4a', ax + 3, 3) }
      f(roll ? '#2ff3ff' : '#fff4ff', ax + 1, 4, 2, 1)
      f('#fff4ff', ax, 5, 4, 1)
      f(roll ? '#fff4ff' : '#2f5fd0', ax - 1, 5); f(roll ? '#fff4ff' : '#2f5fd0', ax + 4, 5)
      f('#ff8a3d', ax + 1, 6, 2, 1)
      return
    }
    case 'outrun': {
      // OutRun: aurora over snow peaks, curving mountain highway, rival taillights ahead, and red convertible drifting with sparks.
      f('#2c3e8e', 0, 0, W, 1); f('#8a5c9c', 0, 1, W, 1); f('#f49868', 0, 2, W, 1)
      f('#3fd8b0', Math.floor(t * 1.8 + seed) % 6, 0, 3, 1)
      f('#6a5a9a', 1, 2, 3, 1); f('#6a5a9a', 2, 1, 1, 1); f('#fff4ff', 2, 0, 1, 1)
      f('#6a5a9a', 6, 2, 3, 1); f('#fff4ff', 7, 1, 1, 1)
      f('#42684c', 0, 3, W, 5)
      const curve = Math.round(Math.sin(t * 1.4 + seed))
      f('#34374f', 4 + curve, 3, 2, 1); f('#34374f', 3 + curve, 4, 4, 1)
      f('#34374f', 2, 5, 6, 1); f('#34374f', 1, 6, 8, 2)
      const d = Math.floor(t * 8) % 2
      f('#d8d2c0', 4 + (d ? 1 : curve), 4 + d, 1, 1)
      if (Math.floor(t * 1.2 + seed) % 2 === 0) f('#ff2fa0', 4 + curve, 4, 2, 1)
      const bob = Math.floor(t * 2) % 2
      const carX = 4 - curve
      f('#e2343f', carX, 6 + bob, 2, 1); f('#ffd23f', carX, 5 + bob, 1, 1); f('#6a4432', carX + 1, 5 + bob, 1, 1)
      if (curve !== 0 && d === 0) f('#ffd23f', curve > 0 ? carX + 2 : carX - 1, 7)
      return
    }
    case 'russian': {
      // Russian Block Game: SRS falling T-piece with ghost preview below, pulsing well rails & neon line-clear flash.
      f('#0b0616', 0, 0, W, H)
      const cyc = Math.floor(t * 3.2 + seed) % 7
      const clear = cyc === 6
      const rail = clear ? '#9a4ff0' : '#4a3470'
      f(rail, 0, 0, 1, H); f(rail, W - 1, 0, 1, H)
      f('#9a4ff0', 1, 7, 3, 1); f('#ffd23f', 4, 6, 2, 2); f('#b6ff4a', 6, 7, 3, 1); f('#ff3b5c', 7, 6, 2, 1)
      if (!clear) { f('#271c46', 3, 5, 3, 1); f('#271c46', 4, 4) }
      const fall = Math.min(4, cyc)
      if (fall % 2 === 0) {
        f('#2ff3ff', 3, fall, 3, 1); f('#2ff3ff', 4, fall - 1)
      } else {
        f('#9a4ff0', 4, fall - 1, 1, 3); f('#9a4ff0', 5, fall)
      }
      if (clear) f('#fff4ff', 1, 7, W - 2, 1)
      return
    }
    case 'battery': {
      // Villa Voltvik in the storm: crooked house, lightning hitting the attic spire, lit floor windows & glowing cat eyes.
      const strike = (t + seed) % 3.2 < 0.16
      f(strike ? '#8f86b8' : '#0b0616', 0, 0, W, H)
      f('#2a1f4a', 2, 4, 5, 4); f('#2a1f4a', 3, 3, 3, 1); f('#2a1f4a', 4, 2, 1, 1); f('#2a1f4a', 6, 1, 1, 3)
      if (Math.floor(t * 3 + seed) % 5 !== 0) f('#ffd23f', 3, 5)
      f('#ff8a3d', 5, 6)
      if (Math.floor(t * 2 + seed) % 3 !== 0) f('#2ff3ff', 4, 3)
      if (strike) { f('#fff4ff', 7, 0); f('#2ff3ff', 6, 1); f('#fff4ff', 7, 2); f('#2ff3ff', 6, 3) }
      if (Math.floor(t * 1.6 + seed) % 3 !== 0) { f('#ffd23f', 8, 7); f('#ffd23f', 9, 7) }
      return
    }
    case 'figur': {
      // One figure, drawn one way then another: the head goes square, round, square;
      // the top changes colour with each look, and a sparkle marks the switch.
      const look = Math.floor((t + seed) / 1.4) % 4
      const tops = ['#ff7ac0', '#2f8fe0', '#b6ff4a', '#9a4ff0']
      f('#ffe6f6', 0, 0, W, H)
      f('#f4c6ec', 0, 7, W, 1)
      const hx = 3
      if (look % 2 === 0) {
        f('#6a4432', hx, 0, 4, 1); f('#f5c3a8', hx, 1, 4, 2); f('#0b0616', hx + 1, 1); f('#0b0616', hx + 2, 1)
      } else {
        f('#ffd23f', hx, 0, 4, 1); f('#ffd23f', hx - 1, 1, 1, 2); f('#ffd23f', hx + 4, 1, 1, 2)
        f('#f5c3a8', hx, 1, 4, 2); f('#0b0616', hx + 1, 1); f('#0b0616', hx + 2, 1); f('#ff8ae0', hx, 2); f('#ff8ae0', hx + 3, 2)
      }
      f(tops[look]!, hx, 3, 4, 2); f('#f5c3a8', hx - 1, 3, 1, 2); f('#f5c3a8', hx + 4, 3, 1, 2)
      f('#2f5fd0', hx, 5, 1, 2); f('#2f5fd0', hx + 3, 5, 1, 2)
      const since = ((t + seed) % 1.4)
      if (since < 0.35) { f('#fff4ff', 8, 1); f('#ffd23f', 1, 4); f('#fff4ff', 8, 5) }
      return
    }
    case 'miniworld': {
      // Blue sky, a sun, mint grass; a little blocky kid hops onto a pink block and down again.
      f('#5ac8ff', 0, 0, W, 6); f('#5acc8a', 0, 6, W, 2); f('#3fa86e', 0, 7, W, 1)
      f('#ffd84a', 8, 0, 2, 2)
      f('#ff7ac0', 6, 4, 3, 1)
      const kx = Math.round(tri(t * 2 + seed, 6))
      const hop = Math.round(Math.abs(Math.sin(t * 5 + seed)) * 2)
      const feet = kx >= 5 ? 3 : 5
      f('#ffd23f', kx, feet - 2 - hop); f('#ff2fa0', kx, feet - 1 - hop); f('#2f5fd0', kx, feet - hop)
      return
    }
    case 'maileg': {
      // A cream morning over sage grass: a little grey mouse in a rose cape walks across, and behind her, now and
      // then, a pink flower pops up out of the grass and wilts again.
      f('#ffd8b8', 0, 0, W, 6); f('#3fa86e', 0, 6, W, 1); f('#1f7a6e', 0, 7, W, 1)
      f('#ffd23f', 8, 1, 1, 1)
      const mx = Math.round(tri(t * 1.6 + seed, 8))
      const bob = Math.floor(t * 6) % 2
      f('#ff8ae0', mx, 2 - bob); f('#ff8ae0', mx + 1, 2 - bob)
      f('#5a5285', mx, 3 - bob); f('#5a5285', mx + 1, 3 - bob)
      f('#ff2fa0', mx - 1, 4); f('#ff2fa0', mx, 4); f('#5a5285', mx + 1, 4)
      f('#5a5285', mx, 5); f('#5a5285', mx + 1, 5)
      const bloom = Math.floor(t * 0.8 + seed) % 3
      const fx = (Math.floor(t * 0.8 + seed) * 3) % W
      if (bloom > 0 && Math.abs(fx - mx) > 1) { f('#1f7a6e', fx, 5); f(bloom === 1 ? '#ffd23f' : '#ff2fa0', fx, 4) }
      return
    }
    case 'eventyrland':
    case 'adventure': {
      // Dusk over the castle; a pink butterfly drifts across, wings going.
      f('#3a2a8a', 0, 0, W, 3); f('#8a48b0', 0, 3, W, 2); f('#e890c0', 0, 5, W, 1); f('#3fa86e', 0, 6, W, 2)
      if (Math.floor(t * 3 + seed) % 4 !== 0) f('#ffd23f', 4, 0)
      f('#fff4ff', 1, 3, 2, 3); f('#fff4ff', 7, 3, 2, 3); f('#cfc6ff', 3, 4, 4, 2)
      f('#ff2fa0', 1, 2, 2, 1); f('#ff2fa0', 7, 2, 2, 1); f('#54259e', 4, 5, 2, 1)
      const bx = Math.round(tri(t * 3 + seed, 8))
      const by = 1 + Math.round(Math.sin(t * 4 + seed))
      f('#ff8ae0', bx, by)
      f(Math.floor(t * 8) % 2 ? '#2ff3ff' : '#ff8ae0', bx + 1, by)
      return
    }
    case 'pizzarescue': {
      // Sunset over a ruined street: Nova and a Dead Paddy trade a punch and a kick under a striped sun.
      f('#5a1470', 0, 0, W, 1); f('#a01878', 0, 1, W, 1); f('#e02f8a', 0, 2, W, 1); f('#ff5a6a', 0, 3, W, 1); f('#ff8a3d', 0, 4, W, 1)
      f('#ffd23f', 4, 1, 2, 1); f('#ff8a3d', 4, 2, 2, 1)
      f('#1e0c20', 0, 2, 1, 3); f('#1e0c20', 1, 4); f('#1e0c20', 9, 1, 1, 4); f('#1e0c20', 8, 3, 1, 2)
      f('#4a2040', 0, 5, W, 1); f('#1e0c20', 0, 6, W, 2)
      const beat = Math.floor(t * 2.5 + seed) % 6
      const punch = beat === 1
      const kick = beat === 4
      // Left, the blonde in the red jacket; right, a green-faced Paddy in a pale flat cap. Whoever is hit steps back.
      const lx = kick ? 2 : 3
      const rx = punch ? 7 : 6
      f('#ffd23f', lx, 2); f('#f5c3a8', lx, 3); f('#ff3b5c', lx, 4); f('#2f5fd0', lx, 5)
      f('#d8d0a8', rx, 2); f('#8fd060', rx, 3); f('#2f7a4a', rx, 4); f('#8a6a4a', rx, 5)
      if (punch) { f('#f5c3a8', lx + 1, 4, 2, 1); f('#fff4ff', rx - 1, 3) }
      if (kick) { f('#fff4ff', rx - 2, 5, 2, 1); f('#fff4ff', lx + 1, 4) }
      return
    }
    case 'nova': {
      // Night in Neo York under the Ball: Nova, twice the size she was next door, between two gangsters. A punch,
      // a kick, then the SOLO: the chord goes out both ways and both step back.
      f('#10142c', 0, 0, W, 2); f('#1c2656', 0, 2, W, 2); f('#2c3a7a', 0, 4, W, 2)
      f('#0b0616', 0, 1, 2, 5); f('#0b0616', 8, 2, 2, 4); f('#0b0616', 2, 3, 1, 3)
      f('#ffd23f', 0, 2); f('#ffd23f', 1, 4); f('#ffd23f', 9, 3)
      f('#3a3350', 0, 6, W, 1); f('#0b0616', 0, 7, W, 1)
      const beat = Math.floor(t * 2.5 + seed) % 8
      const punch = beat === 1
      const kick = beat === 3
      const chord = beat === 5
      const solo = beat === 6
      f(chord || solo ? '#ffd23f' : '#fff4ff', 5, 0)
      const lx = kick || solo ? 1 : 2
      const rx = punch || solo ? 8 : 7
      f('#c98576', lx, 3); f('#9a4ff0', lx, 4); f('#5a5285', lx, 5)
      f('#c98576', rx, 3); f('#3fd8b0', rx, 4); f('#5a5285', rx, 5)
      // The mane, the face under the red headband, the red jacket, jeans.
      f('#ffd23f', 3, 1, 3, 1); f('#ffd23f', 3, 2); f('#ff3b5c', 4, 2); f('#f5c3a8', 5, 2)
      f('#ff3b5c', 4, 3, 2, 1); f('#2f5fd0', 4, 4, 2, 2)
      if (punch) { f('#f5c3a8', 6, 3); f('#fff4ff', 7, 2) }
      if (kick) { f('#fff4ff', 3, 5); f('#fff4ff', 2, 4) }
      if (chord) { f('#f5c3a8', 3, 3); f('#f5c3a8', 6, 3); f('#ffd23f', 3, 4); f('#ffd23f', 6, 2) }
      if (solo) { f('#f5c3a8', 3, 3); f('#f5c3a8', 6, 3); f('#fff4ff', 2, 2, 1, 3); f('#fff4ff', 7, 2, 1, 3) }
      return
    }
    case 'horizon': {
      // Deep space in vector neon: stars stream past, a cyan wireframe fighter slides from side to side and fires
      // magenta bolts up at a gold diamond that drifts across the top.
      f('#05061a', 0, 0, W, H)
      for (let i = 0; i < 6; i++) f(i % 2 ? '#8f86b8' : '#fff4ff', (i * 7 + 3) % W, Math.floor(t * 6 + i * 2.7 + seed) % H)
      const fx = 2 + Math.round(tri(t * 2 + seed, 3))
      f('#2ff3ff', fx + 2, 5); f('#2ff3ff', fx + 1, 6); f('#2ff3ff', fx + 3, 6); f('#ff2fa0', fx + 2, 6)
      f('#2ff3ff', fx, 7, 2, 1); f('#2ff3ff', fx + 3, 7, 2, 1)
      for (let i = 0; i < 2; i++) {
        const by = 4 - (Math.floor(t * 10 + i * 3 + seed) % 6)
        f('#ff2fa0', fx + 2, by, 1, 2)
      }
      const ex = Math.round(tri(t * 1.3 + seed, 8))
      f('#ffd23f', ex + 1, 0); f('#ffd23f', ex, 1); f('#ffd23f', ex + 2, 1); f('#ffd23f', ex + 1, 2)
      return
    }
    case 'etene': {
      // A page of the album: paper, sepia dune ridges sliding down the page on twos (12 fps, as the game's lines
      // boil), the Sirocco drifting from side to side with her hatched shadow below and to the right, and now and then
      // a gold glint of glass on the sand.
      const k = Math.floor((t + seed) * 12) / 12
      f('#efe2c8', 0, 0, W, H)
      for (let i = 0; i < 3; i++) {
        const ry = (Math.floor(k * 3) + i * 3) % (H + 2) - 1
        const rx = (i * 4 + seed) % 6
        f('#d9b47e', rx, ry, 4, 1); f('#3a2418', rx + 1, ry, 2, 1)
      }
      const sx = 2 + Math.round(tri(k * 1.5, 4))
      f('#c9a77a', sx + 3, 6); f('#c9a77a', sx + 1, 7); f('#c9a77a', sx + 5, 7)
      f('#fbf1dc', sx + 2, 2); f('#fbf1dc', sx + 1, 3, 3, 1); f('#9cc3d6', sx + 2, 3)
      f('#fbf1dc', sx, 4, 5, 1); f('#ef9f8f', sx, 4); f('#ef9f8f', sx + 4, 4)
      f('#3a2418', sx + 1, 5); f('#3a2418', sx + 3, 5)
      if (Math.floor(k * 2 + seed) % 9 === 0) f('#f1cf6b', (seed * 3 + 1) % W, 1)
      return
    }
    case 'vestland': {
      // Neon West: dusk frontier mesa, silhouetted cassette-cowboy striding and firing twin cyan plasma bolts under a brass gear.
      f('#2a103a', 0, 0, W, 2); f('#8a3048', 0, 2, W, 2); f('#e88048', 0, 4, W, 1)
      f('#4a241a', 0, 5, W, 3); f('#2e1610', 0, 6, W, 2)
      const gear = Math.floor(t * 3 + seed) % 2
      f('#ffd23f', 8, 1); f('#c4861c', 7 + gear, 0); f('#c4861c', 9 - gear, 2)
      const cx = 1 + Math.round(tri(t * 1.4 + seed, 2))
      f('#3a2418', cx, 2, 3, 1); f('#f5c3a8', cx + 1, 3); f('#6a4432', cx + 1, 4, 2, 2); f('#2e1610', cx + 1, 6)
      const bx = cx + 3 + (Math.floor(t * 8 + seed) % 5)
      f('#2ff3ff', bx, 4, 2, 1); f('#fff4ff', bx + 1, 4)
      return
    }
    case 'metroid': {
      // Ultra Møtråid: subterranean alien cavern, Kira Vix leaping and firing a teal/gold beam at a pulsing floating jellyfish core.
      f('#081020', 0, 0, W, H)
      f('#14263a', 0, 0, W, 1); f('#14263a', 0, 7, W, 1); f('#1c3650', 0, 6, 3, 1)
      const hop = Math.round(Math.abs(Math.sin(t * 3.2 + seed)) * 2)
      const ky = 4 - hop
      f('#ff3b5c', 1, ky, 2, 1); f('#3fd8b0', 2, ky); f('#ffd23f', 1, ky + 1, 2, 1); f('#9e1638', 1, ky + 2)
      const bx = 3 + (Math.floor(t * 9 + seed) % 4)
      f('#2ff3ff', bx, ky + 1, 2, 1); f('#fff4ff', bx + 1, ky + 1)
      const my = 2 + Math.round(Math.sin(t * 2.4 + seed))
      f('#3fd8b0', 7, my, 3, 2); f('#b6ff4a', 8, my); f('#1f7a6e', 7, my + 2); f('#1f7a6e', 9, my + 2)
      return
    }
    case 'c64': {
      // Commodore 64: classic light-blue border around dark-blue BASIC screen, alternating READY cursor and a bouncing hardware sprite.
      f('#6c5eb5', 0, 0, W, H); f('#352879', 1, 1, W - 2, H - 2)
      const mode = Math.floor((t + seed) / 2.5) % 2
      if (mode === 0) {
        f('#6c5eb5', 2, 2, 5, 1); f('#6c5eb5', 2, 4, 3, 1)
        if (Math.floor(t * 2.5) % 2 === 0) f('#9a90e0', 2, 5, 1, 1)
      } else {
        const sx = 2 + Math.round(tri(t * 5 + seed, 5))
        const sy = 2 + Math.round(tri(t * 3.5 + seed, 3))
        f('#ffd23f', sx, sy, 2, 1); f('#ff3b5c', sx, sy + 1, 2, 1)
      }
      return
    }
    case 'drive': {
      // DRIVE: live style cycle across Synthwave, Blueprint and Realism twilight; scrolling highway dashes and weaving car taillights.
      const style = Math.floor((t + seed) / 2.6) % 3
      const sky = style === 0 ? '#180c30' : style === 1 ? '#0e2858' : '#2c3e68'
      const road = style === 0 ? '#140a24' : style === 1 ? '#123878' : '#2a2e3e'
      const edge = style === 0 ? '#ff2fa0' : style === 1 ? '#2ff3ff' : '#8f86b8'
      f(sky, 0, 0, W, 3); f(road, 0, 3, W, 5)
      f(edge, 0, 3, W, 1); f(edge, 1, 4, 1, 4); f(edge, 8, 4, 1, 4)
      const dash = Math.floor(t * 7 + seed) % 2
      f(style === 1 ? '#2ff3ff' : '#ffd23f', 4, 4 + dash, 2, 1)
      const cx = 3 + Math.round(Math.sin(t * 2 + seed))
      f('#cfc6ff', cx + 1, 5, 2, 1); f('#242a3a', cx, 6, 4, 2)
      f('#ff3b5c', cx, 6); f('#ff3b5c', cx + 3, 6)
      return
    }
    case 'war': {
      // Ringfall 2089: inked curved Earth horizon, ANEGO mech-tank rolling and firing white-hot shells up toward an orbital ring beam.
      f('#181020', 0, 0, W, 5)
      f('#3fd8b0', 1, 5, 8, 1); f('#1f7a6e', 0, 6, W, 2); f('#2ff3ff', 2, 6, 3, 1)
      const beam = Math.floor(t * 2.5 + seed) % 5 === 0
      f(beam ? '#fff4ff' : '#ff3b5c', 7, 0, 2, beam ? 5 : 2)
      const mx = 1 + Math.round(tri(t * 1.4 + seed, 3))
      f('#5c786a', mx, 3, 3, 2); f('#ff3b5c', mx + 2, 3); f('#0b0616', mx, 5, 3, 1)
      const arc = Math.floor(t * 7 + seed) % 4
      f('#ffd23f', mx + 2 + arc, 3 - Math.min(2, arc)); f('#fff4ff', mx + 2 + arc, 2 - Math.min(1, arc))
      return
    }
    case 'fantasy': {
      // Silk Slap!: lantern-lit tea-house stage, two fighters trading a sweeping pink silk-fan slap with gold sparks.
      f('#240a24', 0, 0, W, 5); f('#4a123a', 0, 5, W, 3)
      f('#ffd23f', 2, 1); f('#ff8a3d', 7, 1)
      const beat = Math.floor(t * 2.8 + seed) % 4
      const slap = beat === 1 || beat === 2
      f('#ff2fa0', 2, 3, 2, 3); f('#ffd23f', 2, 2)
      f('#2ff3ff', slap ? 7 : 6, 3, 2, 3); f('#fff4ff', slap ? 7 : 6, 2)
      if (slap) { f('#ff8ae0', 4, 3, 2, 2); f('#ffd23f', 5, 2); f('#fff4ff', 6, 4) }
      return
    }
    case 'legacy': {
      // LEGACY: green-phosphor retro forest terminal — pine silhouettes on top, scrolling emerald lines and blinking prompt below.
      f('#061006', 0, 0, W, H)
      f('#1f7a6e', 2, 1); f('#4f9a2a', 1, 2, 3, 2); f('#4f9a2a', 6, 2, 3, 2); f('#b6ff4a', 7, 1)
      f('#4f9a2a', 0, 4, W, 1)
      const scroll = Math.floor(t * 2 + seed) % 3
      f('#b6ff4a', 1, 5, 5 + (scroll % 3), 1)
      f('#4f9a2a', 1, 6, 4 + ((scroll + 1) % 4), 1)
      if (Math.floor(t * 3) % 2 === 0) f('#b6ff4a', 1, 7, 2, 1)
      return
    }
    case 'carmen3d': {
      // Carmens Eventyr: vivid Chromosphere twilight rooftops scrolling past, red-coat thief leaping a gap after a gold glint.
      f('#4a1a52', 0, 0, W, 2); f('#b83c58', 0, 2, W, 2); f('#ff8a3d', 0, 4, W, 2)
      const sc = Math.floor(t * 4 + seed) % 5
      f('#1c1030', 0, 6, Math.max(2, 5 - sc), 2)
      f('#2a1f4a', Math.max(4, 7 - sc), 5, 5, 3)
      const jump = sc >= 2 && sc <= 3 ? 2 : 0
      f('#ff3b5c', 3, 3 - jump, 2, 1); f('#f5c3a8', 3, 4 - jump); f('#ff3b5c', 3, 5 - jump, 2, 1)
      f('#ffd23f', 8, 2 + (Math.floor(t * 3) % 2))
      return
    }
    case 'ganymede': {
      // Ganymede: banded Jupiter over a mossy hex-globe hill, warm amber camp glow and rising cyan/gold music motes.
      f('#0d1832', 0, 0, W, 5)
      f('#ff8a3d', 6, 0, 3, 3); f('#ffd23f', 6, 1, 3, 1)
      f('#3fd8b0', 1, 5, 8, 1); f('#1f7a6e', 0, 6, W, 2); f('#b6ff4a', 3, 6, 4, 1)
      f('#ffd23f', 4, 4, 2, 1); f('#ff8a3d', 4, 5, 2, 1)
      const ny = 3 - (Math.floor(t * 2.5 + seed) % 3)
      f('#fff1b0', 2 + (Math.floor(t * 1.5) % 2), ny)
      f('#2ff3ff', 5, Math.max(0, ny - 1))
      return
    }
    case 'terraform': {
      // La Portee: Mœbius parchment page on twos (12 fps) — sepia hex ridges and spreading teal moss blooms under a pale moon.
      const k = Math.floor((t + seed) * 12) / 12
      f('#efe4ca', 0, 0, W, H)
      f('#a2c8da', 0, 0, W, 2); f('#ff8a3d', 7, 0, 2, 2); f('#ffd23f', 7, 1, 2, 1)
      f('#3a2418', 1, 4, 4, 1); f('#3a2418', 5, 5, 4, 1); f('#d4ba8a', 0, 6, W, 2)
      const bloom = 1 + (Math.floor(k * 1.5) % 4)
      f('#3fd8b0', 2, 5, bloom, 2); f('#1f7a6e', 2, 6, Math.max(1, bloom - 1), 1)
      f('#fbf1dc', 2, 2, 1, 2); f('#3a2418', 2, 4)
      return
    }
    case 'blue': {
      // BLUE: deep cosmos, rotating tiny cobalt planet in the middle, bright white/cyan comet with gold tail looping its orbit.
      f('#050a24', 0, 0, W, H)
      f('#8f86b8', 1, 1); f('#fff4ff', 8, 6); f('#8f86b8', 8, 1)
      f('#2f5fd0', 3, 2, 4, 4); f('#3fd8b0', 4 + (Math.floor(t * 2) % 2), 3, 2, 2)
      const a = t * 4.5 + seed
      const cx = Math.round(4.5 + Math.cos(a) * 3.6)
      const cy = Math.round(3.5 + Math.sin(a) * 2.8)
      const tx = Math.round(4.5 + Math.cos(a - 0.5) * 3.6)
      const ty = Math.round(3.5 + Math.sin(a - 0.5) * 2.8)
      f('#ffd23f', tx, ty); f('#2ff3ff', Math.round((cx + tx) / 2), Math.round((cy + ty) / 2))
      f('#fff4ff', cx, cy)
      return
    }
    case 'anotherworld': {
      // Another Shore: alien dusk bands, twin moon, runner raising a cyan shield / firing a beam, and a twinkling Echo mote.
      f('#2a1450', 0, 0, W, 2); f('#6a2070', 0, 2, W, 2); f('#c0405a', 0, 4, W, 1); f('#ff8a3d', 0, 5, W, 1)
      f('#0b0616', 0, 6, W, 2); f('#0b0616', 0, 5, 3, 1); f('#0b0616', 7, 4, 3, 2)
      f('#fff1b0', 7, 1, 2, 1)
      if (Math.floor(t * 2.5 + seed) % 3 === 0) f('#2ff3ff', 1, 1)
      const wx = 2 + (Math.floor(t * 2 + seed) % 4)
      f('#0b0616', wx, 3, 1, 3)
      const act = Math.floor(t * 2.4 + seed) % 6
      if (act === 2) f('#2ff3ff', wx + 1, 3, 1, 3)
      if (act === 4) f('#fff4ff', wx + 1, 4, Math.min(4, W - wx - 1), 1)
      return
    }
    case 'newgame': {
      // Three hearts go out one by one, a flash, and they are full again.
      const n = Math.floor((t + seed) * 1.5) % 5
      f(n === 4 ? '#ff8ae0' : '#1e0610', 0, 0, W, H)
      for (let i = 0; i < 3; i++) {
        const c = i < 3 - n ? '#ff3b5c' : '#4a1a2a'
        const hx = i * 3 + 1
        f(c, hx, 2); f(c, hx + 2, 2); f(c, hx, 3, 3, 1); f(c, hx + 1, 4)
      }
      if (Math.floor(t * 2) % 2 === 0) f('#fff4ff', 3, 6, 4, 1)
      return
    }
    default: {
      f('#12081e', 0, 0, W, H)
      const cols = ['#ff2fa0', '#ffd23f', '#2ff3ff', '#b6ff4a']
      for (let i = 0; i < 4; i++) f(cols[(i + Math.floor(t * 2)) % 4]!, 1, 1 + i, 8, 1)
      if (Math.floor(t * 2) % 2 === 0) f('#fff4ff', 1, 6, 2, 1)
    }
  }
}

// ---------------------------------------------------------------------------
// Hall of Fame board
// ---------------------------------------------------------------------------

const BOARD_W = 80
const BOARD_H = 32
/** A 3×5 font for the board's rows. */
const MINI: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001011001111',
  '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010',
  '8': '111101111101111', '9': '111101111001111',
  A: '010101111101101', C: '011100100100011', E: '111100110100111', G: '011100101101011',
  H: '101101111101101', K: '101101110101101', N: '110101101101101', P: '110101110100100',
  R: '110101110101101', T: '111010010010010', Z: '111001010100111', S: '011100010001110',
  I: '111010010010111', O: '010101101101010',
  J: '001001001101010', M: '101111111101101', D: '110101101101110',
}

function mini(g: G, text: string, x: number, y: number, color: string) {
  let cx = x
  for (const ch of text) {
    const bits = MINI[ch]
    if (bits) for (let i = 0; i < 15; i++) if (bits[i] === '1') r(g, color, cx + (i % 3), y + Math.floor(i / 3))
    cx += 4
  }
}

let boardC: Canvas | null = null

function boardCanvas(): Canvas {
  if (boardC) return boardC
  const c = makeCanvas(BOARD_W, BOARD_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Frame: dark outline, violet side posts, gold neon edge around a black face.
  r(g, k, 1, 0, BOARD_W - 2, BOARD_H); r(g, k, 0, 1, BOARD_W, BOARD_H - 2)
  r(g, '#3b2b62', 1, 1, 3, BOARD_H - 2); r(g, '#3b2b62', BOARD_W - 4, 1, 3, BOARD_H - 2)
  r(g, '#5a468e', 1, 1, 1, BOARD_H - 2); r(g, '#221640', BOARD_W - 2, 1, 1, BOARD_H - 2)
  r(g, '#0b0616', 5, 1, BOARD_W - 10, BOARD_H - 2)
  r(g, '#ffd23f', 5, 1, BOARD_W - 10, 1)
  r(g, '#c4861c', 5, BOARD_H - 2, BOARD_W - 10, 1)
  r(g, '#c4861c', 4, 1, 1, BOARD_H - 2); r(g, '#c4861c', BOARD_W - 5, 1, 1, BOARD_H - 2)
  // Title
  const title = 'HALL OF FAME'
  const tx = Math.round((BOARD_W - textWidth(title)) / 2)
  drawText(g, title, tx, 3, '#ffd23f', '#b01874')
  r(g, '#ff2fa0', 7, 11, BOARD_W - 14, 1)
  // Three rows: rank, initials, score, in gold / silver / bronze.
  const rows: Array<[string, string, string, string]> = [
    ['1', 'PHA', '98770', '#ffd23f'],
    ['2', 'ACE', '84125', '#cfc6ff'],
    ['3', 'KNG', '61300', '#ff8a3d'],
  ]
  rows.forEach(([rank, name, score, col], i) => {
    const y = 13 + i * 6
    mini(g, rank, 9, y, col)
    mini(g, name, 17, y, '#fff4ff')
    r(g, '#4a3d68', 31, y + 4, 19, 1)
    mini(g, score, 51, y, i === 0 ? '#b6ff4a' : '#2ff3ff')
  })
  boardC = c
  return c
}

// ---------------------------------------------------------------------------
// Kiosk (newsstand)
// ---------------------------------------------------------------------------

const KIOSK_W = 30
const KIOSK_H = 34
let kioskC: Canvas | null = null

function kioskCanvas(): Canvas {
  if (kioskC) return kioskC
  const c = makeCanvas(KIOSK_W, KIOSK_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Header board on the roof with a neon NEWS (the letters are lit live).
  r(g, k, 1, 0, 28, 11); r(g, '#12081e', 2, 1, 26, 9)
  r(g, '#3b2b62', 2, 9, 26, 1)
  // Striped awning, scalloped edge.
  r(g, k, 0, 11, 30, 8)
  for (let x = 1; x < 29; x++) {
    const pink = Math.floor((x - 1) / 4) % 2 === 0
    r(g, pink ? '#ff2fa0' : '#fff4ff', x, 12, 1, 5)
    r(g, pink ? '#b01874' : '#cfc6ff', x, 12, 1, 1)
  }
  for (let x = 1; x < 29; x += 4) {
    const pink = Math.floor((x - 1) / 4) % 2 === 0
    r(g, pink ? '#ff2fa0' : '#fff4ff', x + 1, 17, 2, 1)
    r(g, k, x, 17, 1, 1); r(g, k, x + 3, 17, 1, 1)
  }
  r(g, k, 1, 18, 28, 1)
  // Booth: dark window with warm light, vendor's shelf of papers.
  r(g, k, 1, 18, 28, 16)
  r(g, '#8f86b8', 2, 19, 1, 6); r(g, '#8f86b8', 27, 19, 1, 6)
  r(g, '#3b2b62', 2, 19, 26, 14)
  r(g, '#1c1030', 4, 19, 22, 6)
  r(g, '#ffb13f', 12, 19, 6, 1)
  r(g, '#6a3a1a', 13, 20, 4, 1)
  // Front pages clipped in the window: cream stock, the masthead with its pink out of register, a picture, a column.
  for (let i = 0; i < 3; i++) {
    const x = 4 + i * 8
    r(g, '#fbf2dd', x, 21, 6, 4)
    r(g, '#ff2fa0', x + 2, 22, 3, 1); r(g, '#24152f', x + 1, 22, 3, 1)
    r(g, ['#2ff3ff', '#ffd23f', '#9a4ff0'][i]!, x + 1, 24, 2, 1)
    r(g, '#b3a48c', x + 4, 24, 1, 1)
  }
  // Counter with stacks of SLEEPER NEWS: the paper the panel opens on (`NewsStand.vue`).
  r(g, '#8e5566', 1, 25, 28, 2)
  r(g, '#b8768a', 1, 25, 28, 1)
  for (let i = 0; i < 3; i++) {
    const x = 3 + i * 9
    r(g, '#fbf2dd', x, 27, 7, 3)
    r(g, '#ff2fa0', x + 2, 28, 4, 1); r(g, '#24152f', x + 1, 28, 4, 1)
    // The copies under it.
    r(g, '#24152f', x, 30, 7, 1)
    r(g, '#d3c19f', x, 31, 7, 1)
  }
  r(g, '#271c46', 2, 32, 26, 1)
  kioskC = c
  return c
}

// ---------------------------------------------------------------------------
// The NEW LOOK stall on the square: a mirror, the stylist behind the counter
// and a mannequin that shows what the booth can make of the hero
// ---------------------------------------------------------------------------

const STALL_W = 52
const STALL_H = 42
/** The counter's top edge, from the stall's top: the people behind it show from the waist up. */
const STALL_COUNTER = 31
let stallBackC: Canvas | null = null
let stallFrontC: Canvas | null = null

/** Everything behind the people: the header board, the awning, the back wall, the mirror. */
function stallBack(): Canvas {
  if (stallBackC) return stallBackC
  const c = makeCanvas(STALL_W, STALL_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Header board on the roof with a neon NEW LOOK (the letters are lit live).
  r(g, k, 1, 0, 50, 11); r(g, '#12081e', 2, 1, 48, 9)
  r(g, '#3b2b62', 2, 9, 48, 1)
  // Striped awning, scalloped edge.
  r(g, k, 0, 11, 52, 8)
  for (let x = 1; x < 51; x++) {
    const cyan = Math.floor((x - 1) / 5) % 2 === 0
    r(g, cyan ? '#2ff3ff' : '#fff4ff', x, 12, 1, 5)
    r(g, cyan ? '#1a9fc4' : '#cfc6ff', x, 12, 1, 1)
  }
  for (let x = 1; x < 51; x += 5) {
    const cyan = Math.floor((x - 1) / 5) % 2 === 0
    r(g, cyan ? '#2ff3ff' : '#fff4ff', x + 1, 17, 3, 1)
    r(g, k, x, 17, 1, 1); r(g, k, x + 4, 17, 1, 1)
  }
  r(g, k, 1, 18, 50, 1)
  // The booth: two posts and a dark back wall hung with a curtain.
  r(g, k, 1, 18, 50, 24)
  r(g, '#3b2b62', 2, 19, 48, 22)
  r(g, '#1c1030', 4, 19, 44, 13)
  for (let x = 17; x < 48; x += 3) r(g, '#271c46', x, 19, 1, 12)
  r(g, '#8f86b8', 2, 19, 1, 22); r(g, '#8f86b8', 49, 19, 1, 22)
  // The mirror: a gold frame with bulbs along the top, the glass a dusk blue.
  r(g, k, 4, 19, 13, 13)
  r(g, '#c4861c', 5, 20, 11, 11); r(g, '#ffd23f', 5, 20, 11, 1); r(g, '#ffd23f', 5, 20, 1, 11)
  r(g, '#1a2f78', 6, 22, 9, 8); r(g, '#2f5fd0', 6, 22, 9, 3); r(g, '#54259e', 6, 28, 9, 2)
  // The mannequin's pole behind the counter.
  r(g, '#5a5285', 42, 29, 2, 3)
  stallBackC = c
  return c
}

/** The counter in front of them: a comb, a bottle, a pair of scissors. */
function stallFront(): Canvas {
  if (stallFrontC) return stallFrontC
  const h = STALL_H - STALL_COUNTER
  const c = makeCanvas(STALL_W, h)
  const g = c.getContext('2d')!
  const k = PAL.k!
  r(g, k, 1, 0, 50, h)
  r(g, '#b8768a', 2, 0, 48, 1); r(g, '#8e5566', 2, 1, 48, 2)
  r(g, '#3b2b62', 2, 3, 48, h - 4)
  r(g, '#271c46', 2, h - 2, 48, 1)
  // Panels down the front, each with a star.
  for (let i = 0; i < 3; i++) {
    const x = 4 + i * 15
    r(g, '#54259e', x, 4, 14, 5)
    r(g, '#9a4ff0', x, 4, 14, 1)
    r(g, i === 1 ? '#ffd23f' : '#ff2fa0', x + 6, 5, 2, 3); r(g, i === 1 ? '#ffd23f' : '#ff2fa0', x + 5, 6, 4, 1)
  }
  // On the counter: a comb, a bottle of something pink, scissors.
  r(g, '#2ff3ff', 20, 0, 5, 1); r(g, '#2ff3ff', 20, 1, 1, 1); r(g, '#2ff3ff', 22, 1, 1, 1); r(g, '#2ff3ff', 24, 1, 1, 1)
  r(g, '#ff8ae0', 29, 0, 2, 2); r(g, '#fff4ff', 29, 0, 2, 1)
  r(g, '#cfc6ff', 33, 0, 1, 1); r(g, '#cfc6ff', 35, 0, 1, 1); r(g, '#cfc6ff', 34, 1, 1, 1)
  stallFrontC = c
  return c
}

/** The stylist, who never changes, and the looks the mannequin goes through. */
const STYLIST: HeroLook = { ...GIRL_LOOK, hair: 'tail', hairColor: '#9a4ff0', head: 'none', top: '#ff2fa0', stripe: '#ffd23f', skin: '#cf8a5c' }
const MODELS: HeroLook[] = [
  GIRL_LOOK,
  { ...DRAWN_LOOK, hairColor: '#ffd23f', headColor: '#2ff3ff', top: '#ff3b5c', stripe: '#ffd23f', skin: '#e6a57e' },
  { ...GIRL_LOOK, hair: 'short', head: 'band', hairColor: '#2ff3ff', headColor: '#ffd23f', top: '#ff2fa0', stripe: '#fff4ff', skin: '#80492b' },
  DRAWN_LOOK,
  { ...GIRL_LOOK, hair: 'long', head: 'none', hairColor: '#ff8a3d', top: '#b6ff4a', stripe: '#1c1030', skin: '#ffe3d2' },
  { ...DRAWN_LOOK, hair: 'tail', head: 'bow', hairColor: '#1c1030', headColor: '#ff3b5c', top: '#ffd23f', stripe: '#ff8a3d', skin: '#a9683f' },
]
const stallPeople = keptMap<HeroLook, Canvas>()
/** How long the mannequin wears each look, in seconds. */
const MODEL_S = 2.4

/** A look standing still, facing the square. */
function stallPerson(look: HeroLook): Canvas {
  let c = stallPeople.get(look)
  if (!c) { c = lookCanvases(look).hero_down_0!; stallPeople.set(look, c) }
  return c
}

// ---------------------------------------------------------------------------
// The KODING KATA stand west of Sleeper News (2026-10-27): a stall (`art: 'kata'`)
// with Linus and Ada at a desk, a beige computer typing code between them, and
// older machines piled round the stand, none of them plugged in
// ---------------------------------------------------------------------------

/** The whole stand, junk piles included; the booth is x 10–69 and the board over it is wider. */
const KATA_W = 80
const BEIGE = '#d8cba0'
const BEIGE_L = '#efe4c0'
const BEIGE_D = '#a8986a'
/** The desk computer's screen, from the stand's top left. */
const KATA_SCR = { x: 36, y: 22, w: 9, h: 7 }
/** Lines of code on that screen: indent and length in pixels, one every other row. */
const KATA_CODE: readonly (readonly [number, number])[] = [[0, 6], [2, 5], [0, 2]]
const KATA_CODE_LEN = KATA_CODE.reduce((n, [, len]) => n + len, 0)
/** Typed pixels a second, and the whole round: typing, a look at it, the lines going lime (solved). */
const KATA_TYPE = 5
const KATA_ROUND = KATA_CODE_LEN / KATA_TYPE + 2.6
let kataBackC: Canvas | null = null
let kataFrontC: Canvas | null = null

/** Everything behind the nerds and the static parts beside them: board, awning, shelf, the desk computer's case, the junk. */
function kataBack(): Canvas {
  if (kataBackC) return kataBackC
  const c = makeCanvas(KATA_W, STALL_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Header board on the roof, wider than the booth, with a neon KODING KATA (the letters are lit live).
  r(g, k, 5, 0, 70, 11); r(g, '#12081e', 6, 1, 68, 9)
  r(g, '#3b2b62', 6, 9, 68, 1)
  // Striped awning, lime and white, scalloped edge.
  r(g, k, 9, 11, 62, 8)
  for (let x = 10; x < 70; x++) {
    const lime = Math.floor((x - 10) / 5) % 2 === 0
    r(g, lime ? '#b6ff4a' : '#fff4ff', x, 12, 1, 5)
    r(g, lime ? '#6fae2a' : '#cfc6ff', x, 12, 1, 1)
  }
  for (let x = 10; x < 70; x += 5) {
    const lime = Math.floor((x - 10) / 5) % 2 === 0
    r(g, lime ? '#b6ff4a' : '#fff4ff', x + 1, 17, 3, 1)
    r(g, k, x, 17, 1, 1); r(g, k, x + 4, 17, 1, 1)
  }
  // The booth: two posts and a dark back wall with a shelf of floppies, a tape and a little gold cup.
  r(g, k, 10, 18, 60, 24)
  r(g, '#3b2b62', 11, 19, 58, 22)
  r(g, '#1c1030', 13, 19, 54, 13)
  r(g, '#8f86b8', 11, 19, 1, 22); r(g, '#8f86b8', 68, 19, 1, 22)
  r(g, '#8a5a2a', 13, 23, 54, 1); r(g, '#4a2a12', 13, 24, 54, 1)
  const floppy = (x: number, col: string) => { r(g, col, x, 20, 3, 3); r(g, '#fff4ff', x, 20, 3, 1); r(g, '#0b0616', x + 1, 22, 1, 1) }
  floppy(13, '#2f5fd0'); floppy(16, '#ff2fa0'); floppy(61, '#ffd23f')
  r(g, '#1c1030', 64, 20, 3, 3); r(g, '#5a5285', 64, 20, 3, 1); r(g, '#cfc6ff', 64, 21, 1, 1); r(g, '#cfc6ff', 66, 21, 1, 1)
  r(g, '#ffd23f', 31, 20, 2, 1); r(g, '#c4861c', 31, 21, 2, 1); r(g, '#ffd23f', 31, 22, 2, 1)
  // The desk computer: a beige box between them, its screen drawn live.
  r(g, k, 34, 20, 13, 11)
  r(g, BEIGE, 35, 21, 11, 9)
  r(g, BEIGE_L, 35, 21, 11, 1); r(g, BEIGE_L, 35, 21, 1, 8)
  r(g, BEIGE_D, 35, 29, 11, 1); r(g, BEIGE_D, 45, 22, 1, 7)
  r(g, '#0b1a10', KATA_SCR.x, KATA_SCR.y, KATA_SCR.w, KATA_SCR.h)
  // Left of the booth: a PC lying on its side, a little amber monitor on it, its cable hanging loose.
  r(g, k, 0, 33, 11, 9)
  r(g, BEIGE, 1, 34, 9, 7); r(g, BEIGE_L, 1, 34, 9, 1); r(g, BEIGE_D, 1, 40, 9, 1)
  r(g, '#1c1030', 2, 36, 5, 1); r(g, '#1c1030', 2, 38, 5, 1); r(g, BEIGE_D, 8, 38, 1, 1)
  r(g, k, 1, 25, 9, 9)
  r(g, BEIGE_D, 2, 26, 7, 7); r(g, BEIGE, 2, 26, 7, 1)
  r(g, '#1a1206', 3, 27, 5, 4)
  r(g, '#5a5285', 0, 28, 1, 4); r(g, '#cfc6ff', 0, 32, 1, 1)
  // Right of it: a breadbin computer on the ground, a tape deck on top, and a joystick.
  r(g, k, 70, 35, 10, 7)
  r(g, '#8a7a6a', 71, 36, 8, 5); r(g, '#b0a08a', 71, 36, 8, 1)
  for (let x = 72; x < 78; x += 2) { r(g, '#4a3a2a', x, 38, 1, 1); r(g, '#4a3a2a', x + 1, 39, 1, 1) }
  r(g, '#c4861c', 77, 37, 1, 1)
  r(g, k, 71, 30, 6, 5)
  r(g, '#5a5285', 72, 31, 4, 3); r(g, '#1c1030', 72, 31, 4, 1); r(g, '#cfc6ff', 72, 32, 1, 1); r(g, '#cfc6ff', 75, 32, 1, 1)
  r(g, k, 77, 32, 2, 3); r(g, '#3b2b62', 78, 32, 1, 3); r(g, '#ff3b5c', 77, 31, 2, 1)
  kataBackC = c
  return c
}

/** The desk in front of them: two keyboards, a floppy and a mug on top, a lime </> on the front. */
function kataFront(): Canvas {
  if (kataFrontC) return kataFrontC
  const h = STALL_H - STALL_COUNTER
  const c = makeCanvas(KATA_W, h)
  const g = c.getContext('2d')!
  const k = PAL.k!
  r(g, k, 10, 0, 60, h)
  r(g, '#cfc6ff', 11, 0, 58, 1); r(g, '#8f86b8', 11, 1, 58, 2)
  r(g, '#3b2b62', 11, 3, 58, h - 4)
  r(g, '#271c46', 11, h - 2, 58, 1)
  for (let i = 0; i < 3; i++) {
    const x = 13 + i * 19
    r(g, '#54259e', x, 4, 16, 5)
    r(g, '#9a4ff0', x, 4, 16, 1)
  }
  // </> on the middle panel.
  const gx = 32 + 4
  r(g, '#b6ff4a', gx + 1, 5); r(g, '#b6ff4a', gx, 6); r(g, '#b6ff4a', gx + 1, 7)
  r(g, '#b6ff4a', gx + 5, 5); r(g, '#b6ff4a', gx + 4, 6); r(g, '#b6ff4a', gx + 3, 7)
  r(g, '#b6ff4a', gx + 7, 5); r(g, '#b6ff4a', gx + 8, 6); r(g, '#b6ff4a', gx + 7, 7)
  // On the desk: a keyboard in front of each of them, a floppy, a mug.
  for (const x of [19, 49]) {
    r(g, BEIGE, x, 0, 11, 2)
    for (let i = 1; i < 10; i += 2) r(g, BEIGE_D, x + i, 1, 1, 1)
  }
  r(g, '#2f5fd0', 31, 0, 3, 2); r(g, '#fff4ff', 32, 0, 1, 1)
  r(g, '#fff4ff', 63, 0, 2, 2); r(g, '#ff2fa0', 63, 1, 2, 1); r(g, '#fff4ff', 65, 1, 1, 1)
  kataFrontC = c
  return c
}

/** Linus (brown hair, white glasses that catch the light) and Ada (ginger pigtails, pink frames). */
const LINUS: HeroLook = { ...DRAWN_LOOK, hair: 'short', head: 'none', hairColor: '#6a3a1a', top: '#2f5fd0', stripe: '#ffd23f', skin: '#e6a57e' }
const ADA: HeroLook = { ...GIRL_LOOK, hair: 'pigtails', head: 'none', hairColor: '#ff8a3d', top: '#b6ff4a', stripe: '#1f7a6e', skin: '#ffe3d2' }
/** Glasses over a facing-down hero's eyes (row 6, eyes at 6 and 9): rims, lenses and the bridge. */
function kataGlasses(g: G, x: number, y: number, rim: string, lens: string | null) {
  r(g, rim, x + 5, y + 6); r(g, rim, x + 7, y + 6, 2, 1); r(g, rim, x + 10, y + 6)
  if (lens) { r(g, lens, x + 6, y + 6); r(g, lens, x + 9, y + 6) }
}

function queueKata(
  g: G, e: ExitSpot, px: number, bottom: number, t: number, seed: number, reduced: boolean,
  items: SortItem[], lights: Light[], emit: Emit[],
) {
  const left = px - KATA_W / 2
  const top = bottom - STALL_H
  const on = reduced || Math.sin(t * 1.2 + seed) > -0.96
  // The desk computer's round: code types out, sits a moment, goes lime (solved), starts over.
  const ph = reduced ? KATA_ROUND - 1 : (t + seed) % KATA_ROUND
  const typed = Math.min(KATA_CODE_LEN, Math.floor(ph * KATA_TYPE))
  const solved = ph > KATA_ROUND - 0.7
  // They type in turns, and both hop when the lines go lime.
  const burst = Math.floor(t * 0.5 + seed) % 2
  const tap = Math.floor(t * 4) % 2
  const dyL = reduced ? 0 : solved ? -1 : burst ? 0 : tap
  const dyA = reduced ? 0 : solved ? -1 : burst ? tap : 0
  const glint = !reduced && (t * 0.9 + seed) % 3 < 0.15
  const amber = reduced || Math.sin(t * 0.9 + seed) > -0.9
  const disk = !reduced && Math.sin(t * 9 + seed * 3) > 0.4
  /** What moves: the lit sign, the desk computer's code, the amber prompt, the disk light (`bare`: not it), Linus and Ada. */
  const live = (bare: boolean) => {
    drawText(g, 'KODING KATA', left + Math.round((KATA_W - textWidth('KODING KATA')) / 2), top + 2, on ? '#b6ff4a' : '#2a4a1a')
    // The desk computer's code, and a cursor after it (blinking once it is all there).
    const sx = left + KATA_SCR.x + 1
    const sy = top + KATA_SCR.y + 1
    let n = typed
    let cur: [number, number] = [sx, sy]
    KATA_CODE.forEach(([ind, len], i) => {
      const w = Math.min(len, n)
      n -= w
      if (w > 0) { r(g, solved ? '#b6ff4a' : '#3fe86a', sx + ind, sy + i * 2, w, 1); cur = [sx + ind + w, sy + i * 2] }
    })
    if (typed < KATA_CODE_LEN || reduced || Math.floor(t * 3) % 2 === 0) r(g, '#fff4ff', cur[0], cur[1])
    // The amber monitor on the pile: a prompt and a cursor, though nothing feeds it. The PC under it reads a disk.
    if (amber) {
      r(g, '#3a2408', left + 3, top + 27, 5, 4)
      r(g, '#ffb13f', left + 3, top + 28); r(g, '#ffb13f', left + 4, top + 29); r(g, '#ffb13f', left + 3, top + 30)
      if (reduced || Math.floor(t * 2) % 2 === 0) r(g, '#ffb13f', left + 5, top + 30, 2, 1)
    }
    if (!bare) r(g, disk ? '#ff3b5c' : '#5a1a2a', left + 8, top + 36)
    // Waist up behind the desk: Linus on the left, Ada on the right; the counter hides the rest.
    const rows = STALL_COUNTER - 20
    const person = (look: HeroLook, x: number, dy: number) =>
      g.drawImage(stallPerson(look), 0, 0, 16, rows - dy, left + x, top + 20 + dy, 16, rows - dy)
    person(LINUS, 17, dyL)
    kataGlasses(g, left + 17, top + 20 + dyL, '#0b0616', glint ? '#2ff3ff' : '#fff4ff')
    person(ADA, 47, dyA)
    kataGlasses(g, left + 47, top + 20 + dyA, '#ff2fa0', null)
  }
  /** A region of the static drawing, as it is, under what moves there (for a turned view's cell). */
  const under = (x: number, y: number, w: number, h: number) => g.drawImage(kataBack(), x, y, w, h, left + x, top + y, w, h)
  items.push({
    x: e.x,
    y: e.y + 0.5,
    box: { w: 60, h: STALL_H, d: 16, px: [2, 37] },
    // A turned view may stand the stand in the round, drawn by hand (part 26, `iso/machines.ts`): too large for one drawing,
    // it is several that stand together (the back wall with its shelf, a side wall each end, the desk, the desk computer on
    // it, the two junk piles, the awning, the board; the left pile's disk light a lit and an unlit drawing). This painter's
    // lit sign, the desk computer's code and the amber prompt stand in their key areas; Linus and Ada behind the desk as
    // cards of their own, waist up over its top.
    things: [
      { id: 'kata_wall', dy: -20 / 32 }, { id: 'kata_side', dx: -62 / 32, dy: -12 / 32 }, { id: 'kata_side', dx: 62 / 32, dy: -12 / 32 },
      { id: 'kata_desk', dy: -4 / 32 }, { id: 'kata_pc', dy: -4 / 32 }, { id: `kata_junkl_${disk ? 1 : 0}`, dx: -74 / 32, dy: -8 / 32 },
      { id: 'kata_junkr', dx: 75 / 32, dy: -7 / 32 }, { id: 'kata_awning', dy: -16 / 32 }, { id: 'kata_board', dy: -22 / 32 },
    ],
    screens: [
      { u: 9 - KATA_W / 2, v: 2 - STALL_H, w: 62, h: 7, part: 8, box: 0 },
      { u: KATA_SCR.x - KATA_W / 2, v: KATA_SCR.y - STALL_H, w: KATA_SCR.w, h: KATA_SCR.h, part: 4, box: 0 },
      { u: 3 - KATA_W / 2, v: 27 - STALL_H, w: 5, h: 4, part: 5, box: 0 },
      { u: 17 - KATA_W / 2, v: 19 - STALL_H, w: 16, h: STALL_COUNTER - 19, part: 3, stand: { y: 11 / 32, z: 20 / 32 } },
      { u: 47 - KATA_W / 2, v: 19 - STALL_H, w: 16, h: STALL_COUNTER - 19, part: 3, stand: { y: 11 / 32, z: 20 / 32 } },
    ],
    shade: { dx: 0, dy: -12 / 32, tall: 1.3, wide: 2.2, deep: 0.42 },
    bare: () => {
      under(9, 2, 62, 7)
      under(KATA_SCR.x, KATA_SCR.y, KATA_SCR.w, KATA_SCR.h)
      under(3, 27, 5, 4)
      live(true)
    },
    draw: () => {
      g.fillStyle = 'rgba(8,4,20,0.45)'
      g.fillRect(left + 1, bottom - 1, KATA_W - 2, 2)
      g.drawImage(kataBack(), left, top)
      live(false)
      g.drawImage(kataFront(), left, top + STALL_COUNTER)
    },
  })
  emit.push(
    { x: left + 6, y: top + 1, w: 68, h: 9 },
    { x: left + KATA_SCR.x, y: top + KATA_SCR.y, w: KATA_SCR.w, h: KATA_SCR.h },
    { x: left + 3, y: top + 27, w: 5, h: 4 },
  )
  lights.push(
    { x: e.x, y: e.y - 2.1, r: 2.8, color: '#b6ff4a', a: on ? 0.55 : 0.2 },
    { x: e.x, y: e.y - 0.8, r: 2.2, color: solved ? '#b6ff4a' : '#3fe86a', a: 0.45 },
    { x: e.x, y: e.y - 0.4, r: 3, color: '#ffb13f', a: 0.45 },
    { x: e.x - 2.2, y: e.y - 0.3, r: 1.3, color: '#ffb13f', a: amber ? 0.4 : 0.1 },
    { x: e.x, y: e.y + 1, r: 2.2, color: '#b6ff4a', a: 0.25 },
  )
}

// ---------------------------------------------------------------------------
// Terminal (desk + CRT)
// ---------------------------------------------------------------------------

const TERM_W = 16
const TERM_H = 24

// The tape stand on the square: a diegetic cassette listening post with a
// craft-paper cream top rim and two miniature tape reels in a dark oxide window.
const SCOPE_W = 14
const SCOPE_H = 24
const SCOPE_SPOKES: ReadonlyArray<readonly [number, number]> = [[1, 0], [2, 1], [1, 2], [0, 1]]
let scopeC: Canvas | null = null

function scopeCanvas(): Canvas {
  if (scopeC) return scopeC
  const c = makeCanvas(SCOPE_W, SCOPE_H)
  const g = c.getContext('2d')!
  const r = (col: string, x: number, y: number, w: number, h: number) => { g.fillStyle = col; g.fillRect(x, y, w, h) }
  // Grounded foot & dark steel stand post.
  r('#1a1030', 2, 21, 10, 3)
  r('#4a3860', 3, 21, 8, 2)
  r('#d8c3a2', 4, 21, 6, 1)
  r('#1a1030', 5, 11, 4, 10)
  r('#6d5a8f', 6, 11, 2, 10)
  r('#b9a8d9', 6, 12, 1, 8)
  // Small craft-paper placard on the post.
  r('#1a1030', 4, 13, 6, 5)
  r('#f6efe2', 5, 14, 4, 3)
  r('#e08a4c', 5, 14, 4, 1)
  // Cassette listening-post housing with warm scissor-cut cardstock top rim.
  r('#1a1030', 0, 1, 14, 11)
  r('#f6efe2', 1, 1, 12, 1)
  r('#e08a4c', 1, 2, 12, 1)
  r('#26182c', 1, 3, 12, 8)
  r('#4b315e', 1, 10, 12, 1)
  // Recessed dark ferric-oxide tape window holding the two reels.
  r('#0b0616', 1, 4, 12, 6)
  // Magnetic tape band linking the two reels.
  r('#3a1c4a', 5, 6, 4, 2)
  // Top tape-deck latch studs.
  r('#1a1030', 2, 0, 3, 1)
  r('#1a1030', 9, 0, 3, 1)
  scopeC = c
  return c
}
let termC: Canvas | null = null

function terminalCanvas(): Canvas {
  if (termC) return termC
  const c = makeCanvas(TERM_W, TERM_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Desk
  r(g, k, 0, 13, 16, 11)
  r(g, '#8e5566', 1, 14, 14, 2)
  r(g, '#b8768a', 1, 14, 14, 1)
  r(g, '#472536', 1, 16, 14, 1)
  r(g, '#6e3d4e', 1, 17, 14, 6)
  r(g, '#472536', 1, 17, 2, 6); r(g, '#472536', 13, 17, 2, 6)
  r(g, '#12081e', 3, 17, 10, 6)
  r(g, '#ffd23f', 7, 19, 2, 1) // drawer handle
  // CRT casing
  r(g, k, 2, 0, 12, 14)
  r(g, '#cfc6ff', 3, 1, 10, 12)
  r(g, '#fff4ff', 3, 1, 10, 1)
  r(g, '#8f86b8', 3, 11, 10, 2)
  r(g, '#5a5285', 12, 2, 1, 9)
  r(g, '#0b0616', 4, 2, 8, 8)
  r(g, '#b6ff4a', 10, 11, 1, 1) // power LED
  // Keyboard on the desk top
  r(g, '#5a5285', 3, 14, 10, 2)
  r(g, '#8f86b8', 4, 14, 8, 1)
  termC = c
  return c
}

/** A terminal's screen art by `art`: the link it opens. (x, y) = glass top-left, 6×6. */
function drawTerminalScreen(g: G, art: string | undefined, x: number, y: number, t: number) {
  switch (art) {
    case 'linkedin':
      r(g, '#2f6fd8', x, y, 6, 6)
      r(g, '#fff4ff', x + 1, y + 1); r(g, '#fff4ff', x + 1, y + 3, 1, 2)
      r(g, '#fff4ff', x + 3, y + 3, 1, 2); r(g, '#fff4ff', x + 4, y + 3); r(g, '#fff4ff', x + 5, y + 4)
      return
    case 'github':
      r(g, '#161022', x, y, 6, 6)
      r(g, '#fff4ff', x, y, 1, 2); r(g, '#fff4ff', x + 5, y, 1, 2)
      r(g, '#fff4ff', x, y + 2, 6, 3); r(g, '#fff4ff', x + 1, y + 1, 4, 1); r(g, '#fff4ff', x + 1, y + 5, 4, 1)
      r(g, '#161022', x + 1, y + 3); r(g, '#161022', x + 4, y + 3)
      return
    case 'bluesky':
      r(g, '#3fa8ff', x, y, 6, 6)
      r(g, '#fff4ff', x, y + 1, 2, 2); r(g, '#fff4ff', x + 4, y + 1, 2, 2)
      r(g, '#fff4ff', x + 1, y + 3, 1, 1); r(g, '#fff4ff', x + 4, y + 3, 1, 1)
      r(g, '#fff4ff', x + 2, y + 2, 2, 2)
      return
    default: {
      r(g, '#0a2a2a', x, y, 6, 6)
      for (let i = 0; i < 3; i++) r(g, '#2ff3ff', x + 1, y + 1 + i * 2, 1 + ((i * 3 + Math.floor(t * 2)) % 4), 1)
      if (Math.floor(t * 2) % 2 === 0) r(g, '#fff4ff', x + 4, y + 5)
    }
  }
}

const TERM_GLOW: Record<string, string> = { linkedin: '#2f8fff', github: '#cfc6ff', bluesky: '#3fa8ff' }

// ---------------------------------------------------------------------------
// Login console (Sleeper, Petter's server, standing in his house)
// ---------------------------------------------------------------------------

const CON_W = 16
const CON_H = 28
/** The console's glass, relative to its top-left. */
const CON_SCR = { x: 3, y: 4, w: 10, h: 8 }
let conC: Canvas | null = null

/** A tall violet tower: a screen in a deep bezel, a keyboard ledge, a vented rack with status lights, a pink neon cap. */
function consoleCanvas(): Canvas {
  if (conC) return conC
  const c = makeCanvas(CON_W, CON_H)
  const g = c.getContext('2d')!
  const k = PAL.k!
  // Tower
  r(g, k, 1, 0, 14, 28)
  r(g, '#4f3c7e', 2, 1, 12, 26)
  r(g, '#5f4c92', 2, 1, 12, 1)
  r(g, '#6f5ca6', 2, 2, 1, 24)
  r(g, '#271c46', 13, 2, 1, 25)
  // Neon cap
  r(g, '#ff2fa0', 3, 1, 10, 1)
  // Bezel around the glass
  r(g, k, 2, 3, 12, 10)
  r(g, '#1a1030', 3, 4, 10, 8)
  // Keyboard ledge, sticking out a pixel each side
  r(g, k, 0, 13, 16, 4)
  r(g, '#8f86b8', 1, 14, 14, 1)
  r(g, '#5a5285', 1, 15, 14, 1)
  for (let i = 0; i < 6; i++) r(g, '#cfc6ff', 2 + i * 2, 14, 1, 1)
  // Rack: vents and a drive slot
  r(g, '#271c46', 3, 18, 7, 1)
  r(g, '#0b0616', 3, 25, 7, 1)
  r(g, '#271c46', 10, 18, 3, 8)
  // A sleeper's Z on the front
  r(g, '#b9a8d9', 4, 20, 4, 1); r(g, '#b9a8d9', 6, 21); r(g, '#b9a8d9', 5, 22); r(g, '#b9a8d9', 4, 23, 4, 1)
  // Feet
  r(g, k, 2, 27, 3, 1); r(g, k, 11, 27, 3, 1)
  conC = c
  return c
}

/** The console's live screen: a login prompt with a blinking block cursor. (x, y) = glass top-left. */
function drawConsoleScreen(g: G, x: number, y: number, t: number, reduced: boolean) {
  const { w, h } = CON_SCR
  r(g, '#0a2a2a', x, y, w, h)
  // Three lines of boot text, then the prompt.
  r(g, '#2ff3ff', x + 1, y + 1, 6, 1)
  r(g, '#1f9aa8', x + 1, y + 3, 4, 1); r(g, '#1f9aa8', x + 6, y + 3, 2, 1)
  r(g, '#b6ff4a', x + 1, y + 5, 1, 1)
  r(g, '#2ff3ff', x + 3, y + 5, 3, 1)
  if (reduced || Math.floor(t * 1.8) % 2 === 0) r(g, '#fff4ff', x + 7, y + 5, 1, 2)
  // Corners of the glass, a highlight.
  r(g, '#1a1030', x, y); r(g, '#1a1030', x + w - 1, y); r(g, '#1a1030', x, y + h - 1); r(g, '#1a1030', x + w - 1, y + h - 1)
  g.fillStyle = 'rgba(255,255,255,0.22)'
  g.fillRect(x + 1, y, 3, 1)
}

/** Status lights on the rack, each on its own beat. (x, y) = the rack's light column top. */
function drawConsoleLeds(g: G, x: number, y: number, t: number, reduced: boolean) {
  const on = (rate: number, phase: number) => reduced || Math.sin(t * rate + phase) > -0.3
  r(g, on(2.1, 0) ? '#b6ff4a' : '#2a4a1a', x, y)
  r(g, on(5.3, 1) ? '#2ff3ff' : '#123a44', x, y + 2)
  r(g, on(0.9, 2) ? '#ff2fa0' : '#4a1036', x, y + 4)
}

// ---------------------------------------------------------------------------
// DJ booths on the beach (the mixer leads to Jam, the records to the radio)
// ---------------------------------------------------------------------------

/**
 * Three tiles wide: a wooden speaker on each side tile, a driftwood table on
 * the exit tile with the DJ behind it, waist up, and a string of fairy
 * lights between the speakers. Everything moves on the beach track's slow
 * beat, the one the people on the sand sway to (`BEACH_BEAT`).
 */
const BOOTH_W = 48
const SPK_H = 22
const TABLE_TOP = 14
/** The beach track's tempo in beats a second (92 bpm, audio.ts `beach`). */
export const BEACH_BEAT = 92 / 60

interface BoothStyle { glow: string; alt: string; word: string; dj: string }
const BOOTHS: Record<string, BoothStyle> = {
  mixer: { glow: '#ff8a3d', alt: '#ff8ae0', word: 'JAM', dj: 'dj_mixer' },
  records: { glow: '#ffd23f', alt: '#ff8a3d', word: 'RADIO', dj: 'dj_records' },
}
const boothStyle = (art?: string) => BOOTHS[art ?? ''] ?? BOOTHS.records!

let speakerC: Canvas | null = null
onForget(() => { kitchenC = boardC = kioskC = stallBackC = stallFrontC = kataBackC = kataFrontC = scopeC = termC = conC = speakerC = null })

/** A wooden speaker box with a woven grille; the cone behind it breathes (live). */
function speakerCanvas(): Canvas {
  if (speakerC) return speakerC
  const c = makeCanvas(12, SPK_H)
  const g = c.getContext('2d')!
  r(g, PAL.k!, 0, 0, 12, SPK_H)
  r(g, '#8e5566', 1, 1, 10, SPK_H - 2)
  r(g, '#b8768a', 1, 1, 10, 1)
  r(g, '#6e3d4e', 10, 1, 1, SPK_H - 2)
  // Cloth grille, a basket weave.
  r(g, '#a8876a', 2, 3, 8, 16)
  for (let y = 3; y < 19; y += 2) for (let x = 2 + (y % 4 === 3 ? 0 : 1); x < 10; x += 2) r(g, '#8a6a52', x, y, 1, 1)
  r(g, '#472536', 2, SPK_H - 2, 8, 1)
  return (speakerC = c)
}

function drawSpeaker(g: G, x: number, bottom: number, pump: number) {
  const top = bottom - SPK_H
  g.drawImage(speakerCanvas(), x, top)
  // The cone shows through the cloth, a little rounder on the beat.
  g.globalAlpha = 0.35 + pump * 0.1
  r(g, '#5b2a1c', x + 4, top + 9 - pump, 4, 4 + pump * 2)
  r(g, '#5b2a1c', x + 3 - pump, top + 10, 6 + pump * 2, 2)
  g.globalAlpha = 1
}

/** How high the fairy lights' poles reach above the booth's bottom edge. */
const LIGHTS_TOP = 31

/** Fairy lights on a wire between two bamboo poles on the speakers, sagging over the DJ's head; the bulbs twinkle slowly. */
function drawFairyLights(g: G, left: number, bottom: number, t: number, reduced: boolean) {
  const cols = ['#ffd23f', '#ff8a3d', '#ff8ae0', '#b6ff4a']
  const top = bottom - LIGHTS_TOP
  for (const x of [left + 1, left + 38]) { r(g, PAL.k!, x - 1, top, 3, LIGHTS_TOP - SPK_H + 1); r(g, '#b0843a', x, top + 1, 1, LIGHTS_TOP - SPK_H) }
  for (let x = 0; x <= 38; x++) {
    const sag = Math.round(Math.sin((x / 38) * Math.PI) * 3)
    r(g, '#271c46', left + 1 + x, top + 1 + sag, 1, 1)
    if (x % 5 === 3) {
      const i = Math.floor(x / 5)
      const on = reduced || Math.sin(t * 1.3 + i * 2.1) > -0.4
      r(g, on ? cols[i % 4]! : '#5a3a3a', left + 1 + x, top + 2 + sag, 1, 2)
    }
  }
}

/** The table: driftwood planks, a woven cloth down the front with the booth's word, the kit on top. (left, bottom) = the table's corner. */
function drawTable(g: G, st: BoothStyle, art: string | undefined, left: number, bottom: number, t: number, reduced: boolean) {
  const k = PAL.k!
  const w = 24
  const top = bottom - TABLE_TOP
  r(g, k, left, top, w, TABLE_TOP)
  r(g, '#b8a08a', left + 1, top + 1, w - 2, 3)
  r(g, '#8f7a68', left + 1, top + 3, w - 2, 1)
  // The cloth: warm stripes, the word in the middle.
  r(g, '#8a2a3a', left + 1, top + 4, w - 2, TABLE_TOP - 5)
  r(g, '#ff8a3d', left + 1, top + 5, w - 2, 1)
  r(g, '#ffd23f', left + 1, top + TABLE_TOP - 3, w - 2, 1)
  for (let x = 2; x < w - 1; x += 3) r(g, '#ff8ae0', left + x, top + TABLE_TOP - 2, 1, 1)
  const word = st.word
  const tw = word.length * 4 - 1
  mini(g, word, left + Math.round((w - tw) / 2), top + 6, '#fff1b0')
  if (art === 'mixer') {
    // A little mixer between two CD decks, the levels drifting.
    for (const dx of [2, 16]) {
      r(g, '#140a22', left + dx, top + 1, 6, 3)
      const a = reduced ? 0 : Math.floor(t * 3 + dx) % 4
      r(g, '#cfc6ff', left + dx + 1 + (a % 2) * 3, top + 1 + (a >> 1), 1, 1)
    }
    r(g, '#140a22', left + 9, top + 1, 6, 3)
    for (let i = 0; i < 4; i++) {
      const lv = reduced ? 1 : Math.floor((Math.sin(t * 2.5 + i * 1.7) + 1) * 1.5)
      r(g, i % 2 ? st.alt : '#ffd23f', left + 10 + i, top + 3 - Math.min(2, lv), 1, 1 + Math.min(2, lv))
    }
  } else {
    // Two turntables: a black disc with a turning shine, a tonearm.
    for (const dx of [2, 13]) {
      r(g, '#6e3d4e', left + dx, top + 1, 9, 3)
      r(g, '#0b0616', left + dx + 1, top + 1, 6, 3)
      const a = reduced ? 0 : Math.floor(t * 3 + dx) % 4
      r(g, '#5a5285', left + dx + 2 + a, top + 2, 1, 1)
      r(g, '#ff8a3d', left + dx + 3, top + 2, 2, 1)
      r(g, '#cfc6ff', left + dx + 7, top + 1, 1, 2)
    }
  }
}

// ---------------------------------------------------------------------------
// Per-look geometry: sprite size and where its top edge sits (for the label).
// ---------------------------------------------------------------------------

/** Height (px) the look rises above its tile's bottom edge. */
function lookTop(look: ExitLook): number {
  switch (look) {
    case 'cabinet': return CAB_H
    case 'board': return BOARD_H
    case 'kiosk': return KIOSK_H
    case 'terminal': return TERM_H
    case 'console': return CON_H
    case 'sign': return 14
    case 'booth': return LIGHTS_TOP
    case 'stall': return STALL_H
    case 'chef': return KITCHEN_H
    case 'profile': return 23
    case 'thesis': return 18
    case 'scope': return SCOPE_H
    case 'globe': return GLOBE_H
    case 'booktable': return BOOKTABLE_H
    case 'lectern': return LECTERN_H
    case 'easel': return EASEL_H
    default: return T + 2
  }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

// A white toque, a red neckerchief and a pot of soup. The steam has its own layer so it stays translucent.
const CHEF = [
  '.....kkkkk..........',
  '..kkkwwwwwkkk.......',
  '.kwwwbwwwbwwwk......',
  '.kwwwwwwwwwwwk......',
  '.kwwwbwwwwwbwk......',
  '..kbbwwwwwwbk.......',
  '...kbwwwwwwk........',
  '...kbbbbbbbk........',
  '...kkkkkkkkk........',
  '...khssssshk........',
  '..ksfkssskfsk.......',
  '...kssfffssk........',
  '...khhhshhhk........',
  '....kfhhhfk.........',
  '...krryyyrrk........',
  '..kwwbrrrbwwkkkkkkk.',
  '..kwbkwrwbkkyygyyyk.',
  '..kffkwwkwkccccccckk',
  '...kkbwwkwkocccccok.',
  '...kbbbbbbkkoooookk.',
  '...kkkkkkkkkkkkkkk..',
  '...khhk.khhk........',
  '...kkkk.kkkk........',
]
const KITCHEN_W = 80
const KITCHEN_H = 56
const POT_X = 38
const CHEF_FEET = 45
let kitchenC: Canvas | null = null

/** Five tiles of timber, with a striped canvas roof and a serving window. Only the steam moves. */
function kitchen(): Canvas {
  if (kitchenC) return kitchenC
  const c = makeCanvas(KITCHEN_W, KITCHEN_H)
  const g = c.getContext('2d')!
  const ink = '#24152c', beam = '#814036', oak = '#c76b3e', light = '#ffb65b'
  const cream = '#fff1be', red = '#e63646'
  const box = (x: number, y: number, w: number, h: number, col: string) => r(g, col, x, y, w, h)

  // Open window, plank wall and the two uprights.
  box(6, 14, 68, 42, ink)
  for (let x = 12; x < 68; x += 7) {
    box(x, 21, 6, 21, '#492437')
    box(x, 26, 1, 16, '#693040')
  }
  for (const x of [7, 68]) {
    box(x, 19, 5, 35, beam)
    box(x + 1, 20, 2, 33, oak)
    box(x + 1, 23, 1, 16, light)
    box(x, 37, 5, 2, ink)
  }

  // Red and vanilla awning. The stripes fan out towards the scalloped hem.
  for (let y = 8; y <= 20; y++) {
    const inset = Math.max(0, 15 - y)
    const w = KITCHEN_W - inset * 2
    box(inset, y, w, 1, ink)
    if (y === 8) continue
    for (let i = 0; i < 13; i++) {
      const start = Math.round(i * (w - 2) / 13)
      const end = Math.round((i + 1) * (w - 2) / 13)
      const col = i % 2 ? (y < 16 ? cream : '#f8bf81') : (y < 16 ? red : '#ac1d48')
      const cut = Math.max(0, y - 18)
      box(inset + 1 + start + cut, y, end - start - 2 * cut, 1, y === 15 ? (i % 2 ? '#fffaff' : '#ff8170') : col)
    }
  }

  // Enamel sign, brass tacks and two pendant lanterns.
  box(15, 2, 50, 10, ink)
  box(17, 0, 46, 14, ink)
  box(16, 3, 48, 8, light)
  box(18, 1, 44, 12, light)
  box(19, 2, 42, 10, '#512036')
  drawText(g, 'MIDDAG', Math.floor((KITCHEN_W - textWidth('MIDDAG')) / 2), 3, '#ffe962', '#af2f38')
  for (const x of [5, 74]) {
    box(x < 40 ? 20 : 59, 6, 2, 2, cream)
    box(x, 20, 1, 5, ink)
    box(x - 2, 23, 5, 11, ink)
    box(x - 3, 25, 7, 7, '#c72c39')
    box(x - 2, 25, 5, 7, '#ff852c')
    box(x - 1, 25, 3, 6, '#fff68a')
    box(x, 34, 1, 3, red)
  }

  // Spice jars on a shelf, a copper pan and a ladle on hooks.
  box(13, 30, 15, 2, oak)
  for (const [x, col] of [[14, '#80d488'], [19, '#ff7555'], [24, '#ffe777']] as const) {
    box(x, 26, 3, 4, col)
    box(x, 25, 3, 1, light)
    box(x, 27, 1, 2, cream)
  }
  for (const x of [55, 62]) box(x, 21, 1, 7, light)
  box(53, 27, 5, 3, '#96aec9')
  box(54, 29, 3, 2, cream)
  box(60, 26, 5, 7, oak)
  box(59, 27, 7, 5, oak)
  box(60, 27, 3, 2, light)
  box(62, 31, 3, 1, beam)

  const chef = paintRows(CHEF, {
    k: ink, w: '#fffaff', b: '#a5bedd', h: '#512439', s: '#ffcb91', f: '#e98260',
    r: red, y: '#ffd35c', g: '#71d16c', c: '#ee773b', o: '#a83c31',
  })
  g.drawImage(chef, POT_X - 8, CHEF_FEET - CHEF.length)

  // Serving board, stacked bowls, a checked towel and crates of fresh produce.
  box(5, 42, 70, 4, ink)
  box(6, 42, 68, 2, light)
  box(6, 44, 68, 1, oak)
  for (let x = 12; x < 68; x += 7) {
    box(x, 46, 6, 8, beam)
    box(x, 46, 6, 1, oak)
    box(x + 1, 48, 1, 4, '#a55033')
  }
  for (const y of [39, 36]) {
    box(19, y, 10, 1, cream)
    box(20, y + 1, 8, 1, '#7bcdd3')
    box(21, y + 2, 6, 1, '#5583a5')
  }
  for (let y = 0; y < 9; y++) for (let x = 0; x < 12; x++) {
    const checks = ((x >> 1) & 1) + ((y >> 1) & 1)
    r(g, checks === 2 ? red : checks ? '#ff9781' : cream, 50 + x, 42 + y)
  }
  for (const x of [1, 64]) {
    box(x, 46, 15, 10, ink)
    for (let i = 0; i < 3; i++) {
      const u = x + 1 + i * 4, v = i === 1 ? 41 : 43
      box(u + 1, v - 2, 2, 3, '#70bb48')
      box(u + 3, v - 3, 2, 3, '#b8e965')
      box(u, v + 1, 5, 4, x === 1 ? red : '#ff872d')
      box(u + 1, v, 3, 2, x === 1 ? '#ff7153' : '#ffcc43')
    }
    for (const y of [47, 51]) {
      box(x + 1, y, 13, 3, oak)
      box(x + 1, y, 13, 1, light)
      box(x + 2, y + 1, 1, 1, beam)
      box(x + 12, y + 1, 1, 1, beam)
    }
  }
  kitchenC = c
  return c
}

function drawSteam(g: G, x: number, y: number, t: number) {
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 5; j++) {
      const age = (Math.floor(t * 5) + j * 2 + i) % 10
      const drift = Math.round(Math.sin(age * 0.8 + i * 2))
      r(g, age < 5 ? 'rgba(255,244,213,0.9)' : 'rgba(255,244,213,0.5)', x + 5 + i * 4 + drift, y - 10 - age, 1, 2)
    }
  }
}

// Small outdoor signs use the terrace's cream face, dark frame and coloured stripe.
const profiles: Record<string, [string, string[]]> = {
  underskog: ['#39bd71', ['....#....','...###...','..#####..','...###...','..#####..','.#######.','#########','....#....','....#....']],
  flickr: ['#ff338d', ['.........','.........','.........','.bb...pp.','bbbb.pppp','.bb...pp.','.........','.........','.........']],
  threads: ['#9e7ae8', ['..#####..','.#.....#.','#..###...','#.....#..','#..#####.','#.#...#.#','#..###..#','.#.....#.','..#####..']],
}

function drawProfile(g: G, id: string, x: number, y: number) {
  const [band, icon] = profiles[id]!
  r(g, '#321e36', x - 2, y - 7, 4, 7)
  r(g, '#bb7551', x - 1, y - 5, 2, 5)
  r(g, '#321e36', x - 9, y - 23, 18, 19)
  r(g, '#d68a54', x - 8, y - 22, 16, 16)
  r(g, '#fff0c8', x - 7, y - 21, 14, 14)
  r(g, band, x - 7, y - 9, 14, 2)
  icon.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = row[i]
      if (c !== '.') r(g, c === 'b' ? '#0063dc' : c === 'p' ? band : '#281a34', x - 4 + i, y - 20 + j)
    }
  })
}

function drawThesis(g: G, x: number, y: number) {
  const ink = '#311e37'
  for (const leg of [x - 9, x + 5]) {
    r(g, ink, leg, y - 8, 4, 8)
    r(g, '#ac5e40', leg + 1, y - 6, 2, 5)
  }
  r(g, ink, x - 12, y - 13, 24, 9)
  r(g, '#b96745', x - 11, y - 12, 22, 7)
  r(g, '#fbae63', x - 11, y - 8, 22)
  // Open pages, blue binding and a ribbon over the front edge.
  r(g, ink, x - 10, y - 17, 20, 10)
  r(g, '#386698', x - 9, y - 16, 18, 8)
  for (const page of [x - 8, x]) {
    r(g, '#edb978', page, y - 17, 8, 8)
    r(g, '#fff3cb', page + 1, y - 18, 7, 8)
    for (let i = 0; i < 3; i++) r(g, i ? '#b77f69' : ink, page + 2, y - 17 + 2 * i, i === 2 ? 3 : 5)
  }
  r(g, '#ed3159', x - 1, y - 12, 2, 7)
}

/**
 * Queue every visible exit's sprite into the y-sorted list and collect its
 * lights and emissive rects. (cx, cy) camera px; `t` is the animation clock
 * (frozen with reduced motion).
 */
export function queueExits(
  g: G, exits: readonly ExitSpot[], cx: number, cy: number, vw: number, vh: number,
  t: number, reduced: boolean, items: SortItem[], lights: Light[], emit: Emit[],
) {
  for (const e of exits) {
    const px = Math.round(e.x * T - cx)
    const bottom = Math.round((e.y + 0.5) * T - cy)
    if (px < -48 || px > vw + 48 || bottom < -8 || bottom > vh + 48) continue
    const seed = (e.x * 7 + e.y * 13) % 5
    const item0 = items.length
    const emit0 = emit.length
    switch (e.look) {
      case 'cabinet': {
        const st = cabStyle(e.art)
        const left = px - CAB_W / 2
        const top = bottom - CAB_H
        const paperArt = e.art === 'etene' || e.art === 'terraform'
        // Soft CRT flicker: mostly steady, with a rare dip (Etene stays calm ink on paper).
        const flick = reduced || paperArt ? 1 : 0.9 + 0.06 * Math.sin(t * 13 + seed) + (Math.sin(t * 0.7 + seed * 2) > 0.985 ? -0.25 : 0.04)
        const pulse = reduced || paperArt ? 1 : 0.88 + 0.12 * Math.sin(t * 2.1 + e.x * 1.1 + e.y * 0.7)
        items.push({
          x: e.x,
          y: e.y + 0.5,
          box: { w: CAB_W, h: CAB_H, d: 11 },
          // A turned view may stand the cabinet in the round, drawn by hand (part 25, `iso/machines.ts`; a style with no
          // drawing keeps the box), its middle 12 px behind the front, with this painter's screen in its glass.
          things: [{ id: `cab_${e.art ?? 'default'}`, dy: -12 / 32 }],
          screens: [{ u: SCR.x - CAB_W / 2, v: SCR.y - CAB_H, w: SCR.w, h: SCR.h }],
          shade: { dx: 0, dy: -0.35, tall: 1.4, wide: 0.5, deep: 0.36 },
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.45)'
            g.fillRect(left + 1, bottom - 1, CAB_W - 2, 2)
            g.drawImage(cabinetCanvas(e.art), left, top)
            // Backlit acrylic marquee shimmer, trim glint & attract coin-slot/button pulse (skipped on Etene's ink cabinet).
            if (!reduced && !paperArt) {
              const sweep = Math.floor((t * 8 + e.x * 5 + e.y * 11) % 48)
              if (sweep < 18) {
                g.fillStyle = 'rgba(255,255,255,0.20)'
                for (let ry = 0; ry < 7; ry++) {
                  const gx = sweep - ry
                  if (gx >= 0 && gx < 12) g.fillRect(left + 2 + gx, top + 1 + ry, 1, 1)
                }
                if (sweep < 14) {
                  g.fillStyle = '#fff4ff'
                  g.fillRect(left + 1 + sweep, top + 8, 1, 1)
                }
              }
              const slotBeat = Math.floor(t * 2.2 + e.x * 0.7 + e.y) % 2
              g.fillStyle = '#ffd23f'
              g.fillRect(left + (slotBeat ? 6 : 9), top + 24, 1, 2)
              if (Math.floor(t * 3 + seed) % 5 === 0) {
                g.fillStyle = '#fff4ff'
                g.fillRect(left + 8, top + 20, 2, 1)
              }
            }
            const sx = left + SCR.x
            const sy = top + SCR.y
            drawScreen(g, e.art, sx, sy, reduced ? 0 : t, seed)
            // Glass: rounded corners, a highlight, a slow rolling scan band clamped to the screen, flicker.
            g.fillStyle = '#07040f'
            g.fillRect(sx, sy, 1, 1); g.fillRect(sx + SCR.w - 1, sy, 1, 1)
            g.fillRect(sx, sy + SCR.h - 1, 1, 1); g.fillRect(sx + SCR.w - 1, sy + SCR.h - 1, 1, 1)
            g.fillStyle = 'rgba(255,255,255,0.22)'
            g.fillRect(sx + 1, sy, 3, 1)
            if (!reduced && !paperArt) {
              const scanY = (Math.floor(t * 5 + seed) % (SCR.h + 4)) - 2
              if (scanY >= 0 && scanY < SCR.h) {
                g.fillStyle = 'rgba(255,255,255,0.10)'
                g.fillRect(sx, sy + scanY, SCR.w, 1)
              }
            }
            if (flick < 1) {
              g.globalAlpha = Math.min(0.6, (1 - flick) * 1.2)
              g.fillStyle = '#07040f'
              g.fillRect(sx, sy, SCR.w, SCR.h)
              g.globalAlpha = 1
            }
          },
        })
        emit.push({ x: left + 2, y: top + 1, w: 12, h: 7 }, { x: left + SCR.x, y: top + SCR.y, w: SCR.w, h: SCR.h })
        if (paperArt) {
          // Etene's glow stays low and warm gold so it reads as ink on paper beside the lit cabinets.
          lights.push(
            { x: e.x, y: e.y + 0.9, r: 1.5, color: st.glow, a: 0.28 },
            { x: e.x, y: e.y - 0.35, r: 1.0, color: st.glow, a: 0.24 },
          )
        } else {
          lights.push(
            { x: e.x, y: e.y + 0.95, r: 1.9, color: st.glow, a: 0.5 * flick },
            { x: e.x, y: e.y - 0.35, r: 1.25, color: st.glow, a: 0.56 * flick },
            { x: e.x, y: e.y - 0.95, r: 1.05, color: st.trim, a: 0.42 * pulse },
          )
        }
        break
      }
      case 'board': {
        const left = px - BOARD_W / 2
        const top = bottom - BOARD_H
        const breath = reduced ? 1 : 0.86 + 0.14 * Math.sin(t * 1.8)
        // Wall-mounted: anything standing on its row passes in front of it.
        items.push({
          x: e.x,
          ay: e.y + 0.5,
          wall: true,
          y: e.y - 0.5,
          draw: () => {
            g.drawImage(boardCanvas(), left, top)
            // Arcade Legend gold crown beside rank 1 (`x = 13..15`, clear of `1` and `PHA`).
            const glint = reduced || Math.floor(t * 2.5) % 2 === 0
            r(g, '#ffd23f', left + 13, top + 14); r(g, '#ffd23f', left + 15, top + 14)
            r(g, '#ffd23f', left + 13, top + 15, 3, 1); r(g, glint ? '#fff4ff' : '#ffd23f', left + 14, top + 15)
            r(g, '#c4861c', left + 13, top + 16, 3, 1)
            if (!reduced) {
              // Stepped attract-mode progress bar along the pink divider rule.
              const prog = 4 + Math.floor(((t * 1.5) % 1) * (BOARD_W - 18))
              r(g, '#2ff3ff', left + 7, top + 11, prog, 1)
              r(g, '#fff4ff', left + 7 + prog - 1, top + 11, 1, 1)
              // Podium-tinted attract row sweep (gold / silver-cyan / bronze-amber) + active row pip.
              const row = Math.floor(t * 1.5) % 3
              const rowCol = row === 0 ? '#ffd23f' : row === 1 ? '#2ff3ff' : '#ff8a3d'
              r(g, rowCol, left + 6, top + 14 + row * 6, 1, 3)
              g.globalAlpha = 0.22
              g.fillStyle = rowCol
              g.fillRect(left + 7, top + 13 + row * 6, BOARD_W - 14, 5)
              g.globalAlpha = 1
              // Subtle marquee chase pips along top and bottom gold rails.
              const railSpan = BOARD_W - 12
              for (let i = 0; i < 4; i++) {
                const bx = (Math.floor(t * 10) + i * 17) % railSpan
                r(g, i % 2 === 0 ? '#fff4ff' : '#2ff3ff', left + 6 + bx, top + 1, 2, 1)
                r(g, i % 2 === 0 ? '#ffd23f' : '#ff2fa0', left + BOARD_W - 8 - bx, top + BOARD_H - 2, 2, 1)
              }
            }
          },
        })
        emit.push({ x: left + 4, y: top + 1, w: BOARD_W - 8, h: BOARD_H - 2 })
        lights.push(
          { x: e.x, y: e.y - 1.3, r: 3.2, color: '#ffd23f', a: 0.55 * breath },
          { x: e.x - 1.6, y: e.y - 1.1, r: 1.8, color: '#ff2fa0', a: 0.36 * breath },
          { x: e.x + 1.6, y: e.y - 1.1, r: 1.8, color: '#2ff3ff', a: 0.36 * breath },
          { x: e.x, y: e.y + 0.9, r: 2.6, color: '#ffd23f', a: 0.36 },
        )
        break
      }
      case 'kiosk': {
        const left = px - KIOSK_W / 2
        const top = bottom - KIOSK_H
        const on = reduced || Math.sin(t * 1.1 + seed) > -0.96
        items.push({
          x: e.x,
          y: e.y + 0.5,
          box: { w: KIOSK_W, h: KIOSK_H, d: 14, px: [3, 22] },
          // A turned view may stand the newsstand in the round, drawn by hand (part 26, `iso/machines.ts`), its middle 12 px
          // behind the front, with this painter's lit NEWS in the key area of its board.
          things: [{ id: 'kiosk', dy: -12 / 32 }],
          screens: [{ u: 2 - KIOSK_W / 2, v: 2 - KIOSK_H, w: 26, h: 7 }],
          shade: { dx: 0, dy: -12 / 32, tall: 1.3, wide: 0.95, deep: 0.42 },
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.45)'
            g.fillRect(left + 1, bottom - 1, KIOSK_W - 2, 2)
            g.drawImage(kioskCanvas(), left, top)
            drawText(g, 'NEWS', left + Math.round((KIOSK_W - textWidth('NEWS')) / 2), top + 2, on ? '#2ff3ff' : '#1a4a5a')
          },
        })
        emit.push({ x: left + 4, y: top + 1, w: KIOSK_W - 8, h: 9 }, { x: left + 4, y: top + 19, w: KIOSK_W - 8, h: 6 })
        lights.push(
          { x: e.x, y: e.y - 1.6, r: 2, color: '#2ff3ff', a: on ? 0.6 : 0.2 },
          { x: e.x, y: e.y - 0.4, r: 2.4, color: '#ffb13f', a: 0.55 },
          { x: e.x, y: e.y + 1, r: 2, color: '#ff2fa0', a: 0.35 },
        )
        break
      }
      case 'terminal': {
        const left = px - TERM_W / 2
        const top = bottom - TERM_H
        const glow = (e.art && TERM_GLOW[e.art]) || '#2ff3ff'
        items.push({
          x: e.x,
          y: e.y + 0.5,
          box: { w: TERM_W, h: 11, d: 9, px: [1, 5] },
          // (Drawn by hand for a turned view, part 25: the desk and the CRT, this painter's screen in its glass.)
          things: [{ id: 'home_terminal', dy: -10 / 32 }],
          screens: [{ u: 5 - TERM_W / 2, v: 3 - TERM_H, w: 6, h: 6 }],
          shade: { dx: 0, dy: -0.3, tall: 1.2, wide: 0.5, deep: 0.3 },
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.4)'
            g.fillRect(left + 1, bottom - 1, TERM_W - 2, 2)
            g.drawImage(terminalCanvas(), left, top)
            drawTerminalScreen(g, e.art, left + 5, top + 3, t)
            g.fillStyle = 'rgba(255,255,255,0.25)'
            g.fillRect(left + 5, top + 3, 2, 1)
          },
        })
        emit.push({ x: left + 5, y: top + 3, w: 6, h: 6 })
        lights.push(
          { x: e.x, y: e.y - 0.6, r: 1.4, color: glow, a: 0.6 },
          { x: e.x, y: e.y + 0.8, r: 1.8, color: glow, a: 0.35 },
        )
        break
      }
      case 'chef': {
        const left = px - KITCHEN_W / 2
        const top = bottom - KITCHEN_H
        items.push(
          { x: e.x, y: e.y + 0.5, big: true, actor: true, draw: () => g.drawImage(kitchen(), left, top) },
          { x: e.x, y: e.y + 0.5 + 1 / T, draw: () => drawSteam(g, left + POT_X, top + CHEF_FEET, reduced ? 0 : t) },
        )
        lights.push({ x: e.x, y: e.y, r: 3, color: '#ffad56', a: 0.8 })
        break
      }
      case 'profile':
      case 'thesis': {
        items.push({
          x: e.x, y: e.y + 0.5,
          draw: () => {
            r(g, 'rgba(8,4,20,0.4)', px - 8, bottom - 1, 16, 2)
            if (e.look === 'profile') drawProfile(g, e.id, px, bottom)
            else drawThesis(g, px, bottom)
          },
        })
        lights.push({ x: e.x, y: e.y - 0.4, r: 1.5, color: '#ffcb77', a: 0.45 })
        break
      }
      case 'scope': {
        const left = px - SCOPE_W / 2
        const top = bottom - SCOPE_H
        // Dual miniature cassette reels: warm Side-A paper amber on the left, cool Side-B phosphor cyan on the right.
        const phase = reduced ? 0 : Math.floor(t * 2.5) % 4
        const [ax, ay] = SCOPE_SPOKES[phase]!
        const [bx, by] = SCOPE_SPOKES[(phase + 2) % 4]!
        const a = '#ffd23f'
        const b = '#2ff3ff'
        items.push({
          x: e.x,
          y: e.y + 0.5,
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.4)'
            g.fillRect(left + 2, bottom - 1, SCOPE_W - 4, 2)
            g.drawImage(scopeCanvas(), left, top)
            // Left reel (Side A warm cream/amber).
            g.fillStyle = '#c89b6e'
            g.fillRect(left + 2, top + 5, 3, 3)
            g.fillStyle = '#1a1030'
            g.fillRect(left + 3, top + 6, 1, 1)
            g.fillStyle = '#fff6e5'
            g.fillRect(left + 2 + ax, top + 5 + ay, 1, 1)
            // Right reel (Side B phosphor cyan/magenta).
            g.fillStyle = '#ff4fb8'
            g.fillRect(left + 9, top + 5, 3, 3)
            g.fillStyle = '#1a1030'
            g.fillRect(left + 10, top + 6, 1, 1)
            g.fillStyle = b
            g.fillRect(left + 9 + bx, top + 5 + by, 1, 1)
            // Tiny tape indicator LEDs along the deck top.
            g.fillStyle = a
            g.fillRect(left + 3, top + 3, 2, 1)
            g.fillStyle = b
            g.fillRect(left + 9, top + 3, 2, 1)
          },
        })
        emit.push({ x: left + 2, y: top + 5, w: 3, h: 3 }, { x: left + 9, y: top + 5, w: 3, h: 3 })
        lights.push(
          { x: e.x - 0.2, y: e.y - 0.7, r: 1.3, color: a, a: 0.45 },
          { x: e.x + 0.2, y: e.y - 0.7, r: 1.3, color: b, a: 0.55 },
          { x: e.x, y: e.y + 0.8, r: 1.5, color: '#ffc87a', a: 0.28 },
        )
        break
      }
      case 'console': {
        const left = px - CON_W / 2
        const top = bottom - CON_H
        items.push({
          x: e.x,
          y: e.y + 0.5,
          box: { w: CON_W, h: CON_H, d: 10 },
          // (Drawn by hand for a turned view, part 25: the tower, its screen and its status lights this painter's.)
          things: [{ id: 'login_console', dy: -10 / 32 }],
          screens: [{ u: CON_SCR.x - CON_W / 2, v: CON_SCR.y - CON_H, w: CON_SCR.w, h: CON_SCR.h }, { u: 11 - CON_W / 2, v: 19 - CON_H, w: 1, h: 5 }],
          shade: { dx: 0, dy: -0.32, tall: 1.4, wide: 0.48, deep: 0.33 },
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.45)'
            g.fillRect(left + 1, bottom - 1, CON_W - 2, 2)
            g.drawImage(consoleCanvas(), left, top)
            drawConsoleScreen(g, left + CON_SCR.x, top + CON_SCR.y, t, reduced)
            drawConsoleLeds(g, left + 11, top + 19, t, reduced)
          },
        })
        emit.push({ x: left + CON_SCR.x, y: top + CON_SCR.y, w: CON_SCR.w, h: CON_SCR.h }, { x: left + 3, y: top + 1, w: 10, h: 1 }, { x: left + 11, y: top + 19, w: 1, h: 5 })
        lights.push(
          { x: e.x, y: e.y - 0.7, r: 1.6, color: '#2ff3ff', a: 0.6 },
          { x: e.x, y: e.y + 0.8, r: 1.9, color: '#2ff3ff', a: 0.35 },
          { x: e.x, y: e.y - 1.3, r: 0.9, color: '#ff2fa0', a: 0.35 },
        )
        break
      }
      case 'sign': {
        // The painted sign, edged in neon.
        const a = reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 3 + seed)
        const sx = px - 6
        const sy = bottom - 13
        items.push({
          x: e.x,
          ay: e.y + 0.5,
          tile: true,
          y: e.y - 0.49,
          draw: () => {
            g.globalAlpha = a
            g.fillStyle = '#ff2fa0'
            g.fillRect(sx, sy, 12, 1); g.fillRect(sx, sy + 7, 12, 1)
            g.fillStyle = '#2ff3ff'
            g.fillRect(sx - 1, sy + 1, 1, 6); g.fillRect(sx + 12, sy + 1, 1, 6)
            g.globalAlpha = 1
          },
        })
        emit.push({ x: sx - 1, y: sy, w: 14, h: 8 })
        lights.push({ x: e.x, y: e.y - 0.4, r: 2.2, color: '#ff2fa0', a: 0.5 * a })
        break
      }
      case 'booth': {
        const st = boothStyle(e.art)
        const left = px - BOOTH_W / 2
        const beat = reduced ? 0 : Math.floor(t * BEACH_BEAT) % 2
        const pump = reduced ? 0 : Math.max(0, 1 - Math.floor((t * BEACH_BEAT % 1) * 4))
        const breathe = reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 0.8 + e.x)
        // The DJ stands behind the table, feet hidden by it.
        const drawDj = () => {
          const dj = sprite(`${st.dj}_${beat}`)
          g.drawImage(dj, px - dj.width / 2, bottom - 8 - dj.height)
        }
        // A turned view may stand the booth in the round, drawn by hand (part 23, `iso/things.ts`): a speaker each
        // side, the table with its kit, the poles and the fairy lights (which bulbs are dim moves on, as here).
        const twinkle = reduced ? 0 : Math.floor(t * 1.3) % 4
        items.push({
          x: e.x,
          y: e.y + 0.5,
          things: [
            // (The speakers under the poles as drawn; the lights a little back, so the poles rise from the speakers' tops.)
            { id: 'speaker', dx: -32.5 / 32, dy: -10 / 32 }, { id: `table_${e.art === 'mixer' ? 'mixer' : 'records'}`, dy: -6 / 32 },
            { id: 'speaker', dx: 30.5 / 32, dy: -10 / 32 }, { id: `lights_${twinkle}`, dx: -0.35, dy: -10 / 32 - 0.35 },
          ],
          shade: { dx: 0, dy: -10 / 32, tall: 1.2, wide: 1.45, deep: 0.32 },
          bare: drawDj,
          bareBack: 0.12,
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.45)'
            g.fillRect(left + 2, bottom - 1, BOOTH_W - 4, 2)
            drawDj()
            drawTable(g, st, e.art, px - 12, bottom, t, reduced)
            drawSpeaker(g, left + 1, bottom, pump)
            drawSpeaker(g, left + BOOTH_W - 13, bottom, pump)
            drawFairyLights(g, left + 4, bottom, t, reduced)
          },
        })
        emit.push({ x: left + 4, y: bottom - LIGHTS_TOP, w: 41, h: 7 }, { x: px - 7, y: bottom - TABLE_TOP + 6, w: 14, h: 5 })
        // Warm light: a glow over the DJ and a soft pool on the sand that breathes.
        lights.push(
          { x: e.x, y: e.y - 1, r: 2.6, color: st.glow, a: 0.5 * breathe },
          { x: e.x, y: e.y + 1.2, r: 2.8, color: st.alt, a: 0.35 * breathe },
        )
        break
      }
      case 'stall': {
        if (e.art === 'kata') { queueKata(g, e, px, bottom, t, seed, reduced, items, lights, emit); break }
        const left = px - STALL_W / 2
        const top = bottom - STALL_H
        const on = reduced || Math.sin(t * 1.3 + seed) > -0.96
        const bob = reduced ? 0 : Math.floor(t * 1.6 + seed) % 2
        const turn = reduced ? 0 : t / MODEL_S
        const model = MODELS[Math.floor(turn) % MODELS.length]!
        // A sparkle over the mannequin while its look is new.
        const fresh = !reduced && turn % 1 < 0.18
        const glint = reduced ? 3 : Math.floor(t * 5 + seed) % 22
        /** What moves: the lit NEW LOOK, the mirror's bulbs and shine, and the people behind the counter. */
        const live = () => {
          const checkin = e.id === 'checkin'
          const sign = checkin ? 'CHECK IN' : 'NEW LOOK'
          drawText(g, sign, left + Math.round((STALL_W - textWidth(sign)) / 2), top + 2, checkin ? '#ffd23f' : on ? '#ff2fa0' : '#5a1a4a')
          // The mirror's bulbs, and a shine that crosses the glass now and then.
          for (let i = 0; i < 4; i++) r(g, (Math.floor(t * 3) + i) % 4 === 0 && !reduced ? '#fff4ff' : '#ffd23f', left + 6 + i * 3, top + 21, 1, 1)
          if (glint < 8) { r(g, '#cfc6ff', left + 6 + glint, top + 23, 1, 2); r(g, '#fff4ff', left + 7 + glint, top + 25, 1, 2) }
          // Waist up behind the counter: the mannequin on its pole, the stylist in the middle.
          const rows = STALL_COUNTER - 20
          if (checkin) {
            // A turquoise ID badge in the second display, beside the attendant.
            r(g, '#130a26', left + 35, top + 21, 14, 11)
            r(g, '#2ff3ff', left + 36, top + 22, 12, 9)
            r(g, '#171333', left + 38, top + 24, 3, 3)
            r(g, '#171333', left + 37, top + 28, 5, 2)
            for (const y of [25, 27]) r(g, '#171333', left + 43, top + y, 4, 1)
          } else g.drawImage(stallPerson(model), 0, 0, 16, rows, left + 35, top + 20, 16, rows)
          if (!checkin && fresh) { r(g, '#fff4ff', left + 37, top + 21, 1, 1); r(g, '#fff4ff', left + 48, top + 24, 1, 1); r(g, '#ffd23f', left + 46, top + 20, 1, 1) }
          g.drawImage(stallPerson(STYLIST), 0, 0, 16, rows - bob, left + 18, top + 20 + bob, 16, rows - bob)
        }
        items.push({
          x: e.x,
          y: e.y + 0.5,
          box: { w: STALL_W, h: STALL_H, d: 16, px: [2, 37] },
          // A turned view may stand the stall in the round, drawn by hand (part 26, `iso/machines.ts`): too large for one
          // drawing, it is four that stand together (the back wall with the mirror, a side wall each end, the counter, the
          // roof with its board). This painter's lit NEW LOOK stands in the board's key area and its mirror in the glass's;
          // the stylist and the mannequin stand behind the counter as cards of their own, waist up over its top.
          things: [
            { id: 'look_wall', dy: -20 / 32 }, { id: 'look_side', dx: -50 / 32, dy: -22 / 32 }, { id: 'look_side', dx: 50 / 32, dy: -22 / 32 },
            { id: 'look_counter', dy: -4 / 32 }, { id: 'look_roof', dy: -16 / 32 },
          ],
          screens: [
            { u: 3 - STALL_W / 2, v: 2 - STALL_H, w: 46, h: 7, part: 4, box: 0 },
            { u: 6 - STALL_W / 2, v: 21 - STALL_H, w: 10, h: 8, part: 0, box: 0 },
            { u: 18 - STALL_W / 2, v: 20 - STALL_H, w: 16, h: STALL_COUNTER - 20, part: 3, stand: { y: 11 / 32, z: 20 / 32 } },
            { u: 35 - STALL_W / 2, v: 20 - STALL_H, w: 16, h: STALL_COUNTER - 20, part: 3, stand: { y: 11 / 32, z: 20 / 32 } },
          ],
          shade: { dx: 0, dy: -12 / 32, tall: 1.3, wide: 1.6, deep: 0.42 },
          // (Its cell then: the board's face and the mirror as this painter draws them, and the live parts on nothing.)
          bare: () => {
            g.drawImage(stallBack(), 3, 1, 46, 8, left + 3, top + 1, 46, 8)
            g.drawImage(stallBack(), 6, 21, 10, 9, left + 6, top + 21, 10, 9)
            live()
          },
          draw: () => {
            g.fillStyle = 'rgba(8,4,20,0.45)'
            g.fillRect(left + 1, bottom - 1, STALL_W - 2, 2)
            g.drawImage(stallBack(), left, top)
            live()
            g.drawImage(stallFront(), left, top + STALL_COUNTER)
          },
        })
        emit.push({ x: left + 4, y: top + 1, w: STALL_W - 8, h: 9 }, { x: left + 5, y: top + 20, w: 11, h: 11 })
        lights.push(
          { x: e.x, y: e.y - 2.1, r: 2.4, color: '#ff2fa0', a: on ? 0.6 : 0.2 },
          { x: e.x, y: e.y - 0.5, r: 3, color: '#ffb13f', a: 0.55 },
          { x: e.x - 1.2, y: e.y - 1, r: 1.6, color: '#2ff3ff', a: 0.4 },
          { x: e.x, y: e.y + 1, r: 2.2, color: '#ff2fa0', a: 0.3 },
        )
        break
      }
      case 'globe':
        indoorExits()?.queueGlobe(g, e, px, bottom, cy, t, reduced, items, lights, emit)
        break
      case 'booktable':
        indoorExits()?.queueBookTable(g, e, px, bottom, cx, cy, t, reduced, items, lights, emit)
        break
      case 'lectern':
        indoorExits()?.queueLectern(g, e, px, bottom, cy, t, reduced, items, lights, emit)
        break
      case 'easel':
        indoorExits()?.queueEasel(g, e, px, bottom, t, reduced, items, lights, emit)
        break
      default:
        break
    }
    // What glows stands where its exit's drawing stands.
    const it = items[item0]
    const ay = it ? it.ay ?? it.y : e.y + 0.5
    for (let k = emit0; k < emit.length; k++) { emit[k]!.ax = e.x; emit[k]!.ay = ay; emit[k]!.wall = it?.wall; emit[k]!.tile = it?.tile }
  }
}

// ---------------------------------------------------------------------------
// The label prompt
// ---------------------------------------------------------------------------

const DIRV: Record<Dir, { x: number; y: number }> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }

export interface LabelState { alpha: Map<string, number> }
export function createLabels(): LabelState { return { alpha: new Map() } }

/** The exit the hero is at, if any: next to a door, or facing a solid exit. */
export function nearExit(s: GameState): ExitSpot | null {
  const h = s.hero
  let best: ExitSpot | null = null
  let bestD = Infinity
  for (const e of s.map.exits ?? []) {
    if (!e.label) continue
    const dx = e.x - h.x
    const dy = e.y - h.y
    const d = Math.hypot(dx, dy)
    if (e.walk) {
      if (d > 1.6) continue
    } else {
      if (d > 1.3) continue
      const v = DIRV[h.dir]
      if (d > 0.01 && (v.x * dx + v.y * dy) / d < 0.5) continue
    }
    if (d < bestD) { bestD = d; best = e }
  }
  return best
}

/**
 * Fade labels in and out and draw them on the HUD layer (logical px): the
 * exit's name on a small plate above the exit, and after it `keyA`, the touch
 * deck's word for A ('' beside a keyboard: the name alone). `zoom`: scene
 * px in HUD px, for a HUD on a grid of its own scale (the camera is then in
 * scene px on that grid, see `hudLayer`). `rise`: the row of a solid exit's top, in a view that knows it (`Stands.top`).
 * Returns the box round all it drew.
 */
export function drawExitLabels(
  g: G, s: GameState, st: LabelState, cx: number, cy: number, vw: number, vh: number,
  dt: number, keyA: string, reduced: boolean, show: boolean, minY = 2, skin?: HudSkin, zoom = 1,
  place?: (x: number, y: number) => { x: number; y: number }, unit = zoom, rise?: (x: number, y: number, h: number) => number,
): Box {
  let inked = NOTHING
  const F = hudFont(skin)
  const near = show && s.mode === 'play' ? nearExit(s) : null
  const exits = s.map.exits ?? []
  for (const e of exits) {
    if (!e.label) continue
    const cur = st.alpha.get(e.id) ?? 0
    const target = near === e ? 1 : 0
    const next = target > 0 ? Math.min(1, cur + dt * 7) : Math.max(0, cur - dt * 5)
    if (next === 0 && cur === 0) continue
    st.alpha.set(e.id, next)
    if (next <= 0) continue
    const text = e.label.toUpperCase()
    const key = keyA.toUpperCase()
    const tw = Math.ceil(F.width(text))
    const kw = Math.ceil(F.width(key))
    const w = 4 + tw + (key ? 3 + 2 + 3 + kw : 0) + 4
    const h = GLYPH_H + 6
    const lift = reduced ? 0 : Math.round((1 - next) * 3)
    let ax: number
    let yBase: number
    let heroBelowY: number
    if (place) {
      const at = place(e.x, e.y)
      const above = e.walk ? T * 0.5 + 2 : lookTop(e.look) - T * 0.5
      ax = Math.round(at.x)
      yBase = Math.round(rise && !e.walk ? rise(e.x, e.y, lookTop(e.look)) : at.y - above * unit) - h - 5
      heroBelowY = Math.round(place(s.hero.x, s.hero.y).y + T * 0.5 * unit) + 4
    } else {
      ax = Math.round((e.x * T - cx) * zoom)
      const topPx = e.walk ? (e.y - 0.5) * T - 2 : (e.y + 0.5) * T - lookTop(e.look)
      yBase = Math.round((topPx - cy) * zoom) - h - 5
      heroBelowY = Math.round(((s.hero.y + 0.5) * T - cy) * zoom) + 4
    }
    // No room above (a tall look at the top of the view, or the HUD there): show it under the hero instead.
    // Check `yBase` without `lift` so a fading plate never flips across `minY` mid-fade.
    // The newsstand has its own name in lights: the plate keeps off them.
    const below = yBase < minY || e.look === 'kiosk'
    let y = below ? heroBelowY - lift : yBase + lift
    let x = ax - Math.round(w / 2)
    x = Math.max(2, Math.min(vw - w - 2, x))
    y = Math.max(2, Math.min(vh - h - 2, y))
    g.globalAlpha = next
    inked = around(inked, [x, y, w, h + 4])
    if (skin && skin !== NEON_SKIN) {
      // Another view's dress: its own panel, the name and the key in its colours.
      const tape = skin.label
      if (tape) tape.draw(g, x, y, w, h)
      else skin.panel(g, x, y, w, h + 1, 'hot')
      let sx = x + 4
      F.draw(g, text, sx, y + 3, tape?.text ?? skin.text, tape?.shadow ?? skin.shadow)
      if (key) {
        sx += tw + 3
        F.draw(g, '·', sx, y + 3, tape?.key ?? skin.hot)
        sx += 2 + 3
        F.draw(g, key, sx, y + 3, tape?.key ?? skin.cool, tape?.shadow ?? skin.shadow)
      }
      g.globalAlpha = 1
      continue
    }
    // Plate with a pink underline and a pointer notch.
    g.fillStyle = 'rgba(11,6,22,0.86)'
    g.fillRect(x, y, w, h)
    g.fillStyle = '#ff2fa0'
    g.fillRect(x, y + h, w, 1)
    const nx = Math.max(x + 3, Math.min(x + w - 4, ax))
    if (!below) {
      g.fillStyle = 'rgba(11,6,22,0.86)'
      g.fillRect(nx - 2, y + h + 1, 5, 1)
      g.fillRect(nx - 1, y + h + 2, 3, 1)
      g.fillStyle = '#ff2fa0'
      g.fillRect(nx, y + h + 3, 1, 1)
    }
    g.fillStyle = 'rgba(47,243,255,0.4)'
    g.fillRect(x, y, w, 1)
    let tx = x + 4
    drawText(g, text, tx, y + 3, '#fff4ff', '#3a1a4a')
    if (key) {
      tx += tw + 3
      drawText(g, '·', tx, y + 3, '#ff2fa0')
      tx += 2 + 3
      drawText(g, key, tx, y + 3, '#2ff3ff', '#0b3a4a')
    }
    g.globalAlpha = 1
  }
  return inked
}
