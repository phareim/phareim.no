#!/usr/bin/env node
/**
 * nb3-monuments.mjs — Generates, bakes, previews, and splices 32 massive environmental art pieces
 * (+ 2 stateful story variants = 34 renders) across all 10 Neon Shrine zones using Nano Banana 3
 * (`gemini-nano-banana-3`).
 *
 * Usage:
 *   node scripts/zelda-lab/nb3-monuments.mjs --gen [all|<pack>|<id>] [--concurrency 5] [--force]
 *   node scripts/zelda-lab/nb3-monuments.mjs --bake [all|<pack>|<id>]
 *   node scripts/zelda-lab/nb3-monuments.mjs --splice [all|<pack>] [--upload]
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, '../..')
const SCRATCH = '/home/petter/.gemini/antigravity-cli/brain/be0f7bd7-5f04-4f23-9ec6-105feecf5749/scratch'
const WORK = join(SCRATCH, 'nb3-monuments')
const RAW_DIR = join(WORK, 'raw')
const BAKE_DIR = join(WORK, 'baked')
const PREVIEW_DIR = join(WORK, 'preview')
const SPEC_DIR = join(WORK, 'specs')
const ISO_REF = join(SCRATCH, 'ref-iso-style.png')
const STYLE_REF = join(REPO, 'scripts/zelda-lab/codex/style.png')
const CONCEPT = (name) => join(REPO, 'docs/worlds/img', `concept-${name}.jpg`)

const BASE_HEADER = (keyName, keyHex, hasConcept, openArch) => [
  `Create ONE single isolated monumental 16-bit pixel-art environmental structure for a top-down isometric adventure game.`,
  `Reference image 1 shows three existing buildings from the same game: match their EXACT 2:1 dimetric isometric camera angle (looking from the south-east and above; vertical walls strictly vertical; front-south facade runs down-right along a 2:1 slope on the lower-left side; east facade runs up-right on the lower-right side), their crisp hand-placed 16-bit console pixel art style, clusters of flat hand-shaded colors, light from the upper-left, and crisp dark near-black violet outlines (#0b0616).`,
  hasConcept
    ? `Reference image 2 is the official concept painting of this game zone: match its exact color palette, materials, light mood, and world identity.`
    : `Match the 1980s synthwave neon-coast dusk palette: deep indigo-violet shadows (#19143a, #3a2f70), electric cyan (#2ff3ff), hot neon pink (#ff2fa0), warm gold (#ffd23f), and crisp dark outlines (#0b0616).`,
  `CRITICAL STYLE RULES: Authentic 16-bit pixel art ONLY — NO smooth painterly gradients, NO blurry airbrush, NO glossy 3D render look, NO photorealism, NO ground grass/sand/water base pad, NO cast drop shadow, NO text labels, NO borders or frames.`,
  `Place the entire monument centered cleanly with generous margin on a completely flat, solid, uniform ${keyName} chroma-key background (${keyHex}). That exact ${keyName} color must NEVER appear anywhere inside the monument itself.`,
  openArch
    ? `IMPORTANT FOR ARCHES/OPEN FRAMES: Every see-through gap, archway opening, and interior truss void must be filled cleanly with the exact same flat solid ${keyName} (${keyHex}) background color so the player can walk or see cleanly through it.`
    : ``,
].filter(Boolean).join('\n')

/** All 34 massive environmental art pieces across all 10 zones. */
export const MONUMENTS = [
  // =========================================================================
  // 1. OVERWORLD — THE NEON COAST (`coast` pack)
  // =========================================================================
  {
    id: 'coast_shrine_facade',
    pack: 'coast',
    aspect: '4:3',
    key: 'green',
    maxW: 356, maxH: 276,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'facade',
    doorXFrac: 0.26,
    punchHoles: true,
    glowHues: ['pink', 'cyan'],
    glowYRange: [0.0, 0.92],
    refs: [ISO_REF, STYLE_REF],
    prompt: `THE NEON SHRINE GRAND ZIGGURAT PORTAL: a colossal, ancient synth-obsidian stepped ziggurat temple facade built into a cliffside, seen at the exact 2:1 isometric angle of the gold pyramid in reference 1. Five monumental tiered ledges of carved dark violet-indigo stone (#19143a, #3a2f70, #5b4b8e, #8f86b8 lit tops) laced with glowing hot-pink (#ff2fa0) and electric-cyan (#2ff3ff) geometric neon circuit reliefs, cracked weathered obelisk spires flanking both shoulders, and a dramatic SHATTERED dark obsidian sun-halo ring crowning its apex with faint crackling violet-pink static arcs. Centered in the lower-left south-facing base wall: a deep pitch-black recessed grand temple portal (#0b0616) flanked by carved twin neon monolith pillars and a heavy lintel.`,
  },
  {
    id: 'coast_shrine_facade_restored',
    pack: 'coast',
    aspect: '4:3',
    key: 'green',
    maxW: 356, maxH: 276,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'facade',
    doorXFrac: 0.26,
    punchHoles: true,
    glowHues: ['gold', 'cyan', 'pink', 'cream'],
    glowYRange: [0.0, 0.92],
    variantOf: 'coast_shrine_facade',
    refs: ['SELF:coast_shrine_facade', ISO_REF],
    prompt: `Edit reference image 1 (the Neon Shrine Grand Ziggurat Portal) IN PLACE keeping the EXACT same silhouette, position, stone tiers, doorway, and isometric 2:1 pixel art structure, but RESTORED TO RADIANT GLORY: repair the shattered sun-halo ring at the very apex into a complete, blazing golden Sun-Prism halo (#ffd23f, #fff1b0, #ffffff core) radiating warm sunrise gold onto the upper ledges, and brighten the temple's cyan and gold circuit reliefs with triumphant warm light. Keep the exact flat solid #00FF00 background unchanged.`,
  },
  {
    id: 'coast_mirror_astrolabe',
    pack: 'coast',
    aspect: '4:3',
    key: 'green',
    maxW: 324, maxH: 264,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['gold', 'cyan', 'pink', 'cream'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, STYLE_REF],
    prompt: `THE SUNKEN SUN-PRISM ASTROLABE: a colossal ancient celestial monument rising half-submerged out of a lake — three huge tilted concentric rings of weathered silver-chrome and carved violet-basalt stone (#271f50, #5b4b8e, #9690c4, #dcd6ff highlights) engraved with astronomical degree marks and glowing cyan/pink rune bands, tilted dramatically at isometric angles around a levitating fractured golden mirror-sun crystal prism (#c4861c, #ffd23f, #fff1b0, #ffffff core) suspended in the center. White-cyan surf and barnacle-darkened basalt pedestals mark the waterline along the lower submerged edges. Leave clean open #00FF00 background inside the spaces between the giant rings.`,
  },
  {
    id: 'coast_harbour_arch',
    pack: 'coast',
    aspect: '4:3',
    key: 'green',
    maxW: 332, maxH: 272,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['pink', 'cyan', 'gold', 'red'],
    glowYRange: [0.0, 0.85],
    refs: [ISO_REF, STYLE_REF],
    prompt: `THE NEON HARBOUR SEA-ARCH: a towering jagged natural sea-arch carved from dark violet-slate basalt sea-stacks (#1c1438, #3a2c66, #6f6aa0, #a29cd0 lit ledges) rising from ocean surf, with a wide dramatic open maritime arch passageway through its middle. Bridging across the rock arch's summit is a retro-1980s industrial steel harbour channel truss rigged with glowing hot-pink (#ff2fa0) and electric-cyan (#2ff3ff) neon tube bars, two warm hanging amber-gold harbour lanterns (#ffd23f), and a tall steel mast topped with a glowing red navigation beacon (#ff3b5c). Crisp white-cyan foam laps only around the two rock feet. Fill the big open sea-arch hole cleanly with pure #00FF00.`,
  },

  // =========================================================================
  // 2. WILDWOOD — THE WILDWOOD (`wildwood` pack)
  // =========================================================================
  {
    id: 'wild_deep_bunker',
    pack: 'wildwood',
    aspect: '4:3',
    key: 'magenta',
    maxW: 320, maxH: 256,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'facade',
    doorXFrac: 0.25,
    punchHoles: true,
    glowHues: ['red', 'fire', 'amber'],
    glowYRange: [0.05, 0.90],
    refs: [ISO_REF, STYLE_REF],
    prompt: `HORIZON DEEP SITE CONCRETE BUNKER: a forbidding 1980s Cold-War brutalist subterranean research facility headhouse built in exact 2:1 isometric angle matching reference 1. Heavy weathered ribbed grey-indigo poured concrete blast walls (#1c1a2e, #3d3a54, #666380, #9592b0), industrial roof ventilation cowls, steel coolant pipes, warning hazard striping, a blinking red rooftop beacon (#ff3b5c), and eerie dark purple-black organic Other-Side tendril vines creeping across one corner. Centered in the lower-left south wall: a recessed heavy hooded steel blast elevator doorway (#0b0616) glowing from within with an ominous crimson-orange rift fissure (#ff3b5c, #ff8a3d). NO bright magenta inside the object; keep pure #FF00FF ONLY as the flat background.`,
  },
  {
    id: 'wild_deep_bunker_shut',
    pack: 'wildwood',
    aspect: '4:3',
    key: 'magenta',
    maxW: 320, maxH: 256,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'facade',
    doorXFrac: 0.25,
    punchHoles: true,
    glowHues: ['cyan', 'amber', 'gold'],
    glowYRange: [0.05, 0.90],
    variantOf: 'wild_deep_bunker',
    refs: ['SELF:wild_deep_bunker', ISO_REF],
    prompt: `Edit reference image 1 (the Horizon Deep Site Concrete Bunker) IN PLACE keeping the EXACT same silhouette, position, concrete walls, roof vents, doorway, and 2:1 isometric pixel art structure, but AFTER THE RIFT GATE IS SHUT: wither the eerie vines back and replace the ominous crimson rift glow in the doorway and roof beacon with calm electric-cyan (#2ff3ff) and steady warm amber (#ffb13f) standby facility lights. Keep the exact flat solid #FF00FF background unchanged.`,
  },
  {
    id: 'wild_troll_bridge',
    pack: 'wildwood',
    aspect: '4:3',
    key: 'magenta',
    maxW: 304, maxH: 232,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['amber', 'gold', 'cyan'],
    glowYRange: [0.1, 0.9],
    refs: [ISO_REF, STYLE_REF],
    prompt: `THE SHATTERED TROLL BRIDGE: two colossal ancient cyclopean stone bridge abutments facing each other across a wide dramatic GAPING BREAK in the center (the middle span has completely collapsed!). Built of massive mossy violet-slate stone blocks (#1e1836, #443d66, #726b96, #a49ec4) with deep-teal forest moss (#1a5c4a, #2fa88c), snapped rusted iron toll-chains dangling into the empty center void, broken jagged stone arch ribs jutting from both left and right piers, and a lone crooked wrought-iron post on the right pier hanging a warm flickering amber-gold toll lantern (#ffb13f, #fff1b0). Keep the entire collapsed middle gap between the two ruined piers completely open flat solid #FF00FF background!`,
  },
  {
    id: 'wild_elder_arch',
    pack: 'wildwood',
    aspect: '4:3',
    key: 'magenta',
    maxW: 304, maxH: 264,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'arch_ew',
    punchHoles: true,
    glowHues: ['cyan', 'teal', 'gold'],
    glowYRange: [0.1, 0.92],
    refs: [ISO_REF, CONCEPT('sporelight')],
    prompt: `THE ANCIENT WILDWOOD HEART-OAK ARCH: a colossal centuries-old living tree archway spanning diagonally from lower-left (near foreground root buttress) up and over to upper-right (far background root buttress), forming a tall wide walk-under forest gateway over a trail. Gnarled deep indigo-barked oak trunks (#161028, #30244a, #524270, #7c6b9c) twisting together into a lush overhanging moonlit pine-teal & emerald canopy (#0e2e36, #1a5452, #2b826e, #54b890), studded along its bark with glowing bioluminescent cyan-teal shelf mushrooms (#2ff3ff, #8ffce0) and dangling golden firefly moss tendrils (#ffd23f). The big walk-through arch opening beneath the intertwined branches MUST be completely empty solid flat #FF00FF background!`,
  },

  // =========================================================================
  // 3. SETER FELL (`seter` pack)
  // =========================================================================
  {
    id: 'seter_soria_crag',
    pack: 'seter',
    aspect: '4:3',
    key: 'magenta',
    maxW: 320, maxH: 280,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['gold', 'amber', 'cream'],
    glowYRange: [0.0, 0.65],
    refs: [ISO_REF, CONCEPT('seterfell')],
    prompt: `SORIA MORIA GOLDEN CRAG & HIGH TARN VARDE: a breathtaking Norwegian fairy-tale mountain monument inspired by Theodor Kittelsen's Soria Moria and reference 2's golden-hour highland palette. A dramatic jagged lichen-granite rocky crag islet (#26223a, #4d4868, #7b7699, #b2acc8) dotted with mossy ledges and miniature golden-autumn birch trees (#d4a838, #f2d864), crowned at its summit by an ancient monumental stepped stone varde archway framing a shimmering golden fairy-castle mirage spire (#c4861c, #ffd23f, #fff1b0, #ffffff sunlit glint) that blazes like liquid gold. Thin silver-cyan waterfall ribbons trickle down the lower stone ledges into white foam at the base.`,
  },
  {
    id: 'seter_elder_barrow',
    pack: 'seter',
    aspect: '4:3',
    key: 'magenta',
    maxW: 268, maxH: 224,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'facade',
    doorXFrac: 0.26,
    punchHoles: true,
    glowHues: ['amber', 'gold', 'fire'],
    glowYRange: [0.25, 0.92],
    refs: [ISO_REF, CONCEPT('seterfell')],
    prompt: `THE ELDER'S GREAT TUSSE BARROW: a massive ancient Norwegian folklore burial-mound hall (*haug*) of the Hidden Folk, matching the golden-hour moss turf and lichen granite of reference 2 and the exact 2:1 isometric angle of reference 1. A sweeping domed turf hill carpeted in rich olive-moss highland grass, heather tufts, golden wildflowers, and gnarled silver-birch roots, braced around its base by weathered standing granite runestones (#302a46, #6c6684, #9c96b4). Centered in the lower-left south face: a heavy carved megalithic granite trilithon doorway opening into deep darkness (#0b0616), flanked by two tiny warm glowing amber-gold Hidden Folk lantern sconces (#ffb13f, #fff1b0) and a tiny smoking stone chimney tucked into the mossy sod crown.`,
  },
  {
    id: 'seter_gorge_titan',
    pack: 'seter',
    aspect: '4:3',
    key: 'magenta',
    maxW: 320, maxH: 288,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['amber', 'gold'],
    glowYRange: [0.2, 0.75],
    refs: [ISO_REF, CONCEPT('seterfell')],
    prompt: `THE PETRIFIED TROLL-TITAN OF THE GORGE: inspired directly by the giant sleeping stone-troll hills in reference 2 and Theodor Kittelsen's Norwegian folklore! A colossal petrified granite mountain-troll caught mid-stride straddling a chasm — huge weathered mossy boulder-hands gripping left and right cliff edges, massive hunched lichen-granite shoulders (#2d2744, #595274, #8880a4, #b6b0cc) sprouting an entire miniature forest of spruce pines and golden-autumn birch trees (#2b5836, #4b8a52, #e0be4c) across its craggy back, a grand craggy stone troll face with a huge mossy nose looking down-right toward the viewer, and two subtle warm glowing amber eyes (#ffb13f) peeking from beneath its furrowed granite brow.`,
  },

  // =========================================================================
  // 4. YULE FJORD (`fjord` pack)
  // =========================================================================
  {
    id: 'fjord_halfship',
    pack: 'fjord',
    aspect: '4:3',
    key: 'green',
    maxW: 284, maxH: 244,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['cyan', 'amber', 'gold'],
    glowYRange: [0.05, 0.90],
    refs: [ISO_REF, CONCEPT('yulefjord')],
    prompt: `DRAUGEN'S HALF-SHIP WRECK ("ORCA'S OTHER HALF"): a colossal frost-rimed Norwegian Nordland *fembøring* / Viking clinker wooden longship sheared cleanly in half amidships, listing dramatically upright out of dark arctic fjord waters, matching the exact polar-night palette of reference 2 and 2:1 isometric angle of reference 1. Weathered dark tarred pine planks coated in pale lavender-blue snow and icicles (#1b1838, #44365a, #7d6488, #c4d8f8 snow), soaring dragon-carved prow curving skyward, splintered broken hull ribs exposed at the sheared back half, draped with eerie glowing cyan bioluminescent kelp (#2ff3ff), a frost-hung snapped mast with tattered rigging, and a single warm glowing amber bowsprit lantern (#ffb13f, #fff1b0).`,
  },
  {
    id: 'fjord_glacier',
    pack: 'fjord',
    aspect: '4:3',
    key: 'green',
    maxW: 304, maxH: 260,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['pink', 'violet'],
    glowYRange: [0.05, 0.75],
    refs: [ISO_REF, CONCEPT('yulefjord')],
    prompt: `THE GLACIER TONGUE & FROZEN LEVIATHAN RIBCAGE: a colossal jagged arctic glacier ice-fall and crystalline ice arch matching reference 2's polar-night aurora palette. Towering faceted blue-violet and translucent cyan glacier spires (#181c48, #304b88, #5ca0d8, #a4e4ff, #e8f8ff frost ridges) encasing the enormous ancient bleached ribcage bones (#b8b4cc, #e4e0f0) of a giant frozen sea-leviathan protruding dramatically from the ice walls, with glowing neon-cyan (#2ff3ff) and aurora-pink (#ff5fd0) light refracting cleanly through the translucent glacier crevices.`,
  },
  {
    id: 'fjord_ride_arch',
    pack: 'fjord',
    aspect: '4:3',
    key: 'green',
    maxW: 264, maxH: 244,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'arch_ew',
    punchHoles: true,
    glowHues: ['cyan', 'pink', 'gold'],
    glowYRange: [0.05, 0.90],
    refs: [ISO_REF, CONCEPT('yulefjord')],
    prompt: `THE OSKOREIA YULE-RIDE RUNE ARCHWAY: a towering walkable ancient Nordic stone-and-timber gateway arch spanning diagonally from lower-left (near foreground standing stone) up and over to upper-right (far background standing stone) over a snowy pass road. Two massive snow-draped violet-granite monolith pillars (#1c183c, #443d6e, #7872a4, #c6d6f8 snow caps) deeply carved with glowing cyan (#2ff3ff) and aurora-pink (#ff5fd0) Nordic protective runes and chalk-white crosses, bridged overhead by a carved dark-timber stave lintel adorned with reindeer antlers, dangling wrought-iron ward bells, and small warm gold lanterns (#ffd23f). Fill the wide walk-through archway opening cleanly with flat solid #00FF00.`,
  },

  // =========================================================================
  // 5. THE SPORELIGHT (`sporelight` pack)
  // =========================================================================
  {
    id: 'sporelight_smelter',
    pack: 'sporelight',
    aspect: '3:4',
    key: 'green',
    maxW: 264, maxH: 292,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['fire', 'amber', 'gold', 'cyan', 'rose'],
    glowYRange: [0.05, 0.95],
    refs: [ISO_REF, CONCEPT('sporelight')],
    prompt: `THE CLINKER IRON SMELTER & BELLOWS FILTER TOWER: an eccentric Studio-Ghibli-style scrap-iron forge tower in a glowing fungal forest, matching reference 2's rich indigo/teal/gold palette and reference 1's 2:1 isometric angle. A massive riveted dark-iron blast furnace (#1a1430, #3e3256, #6e5a7c, #9c88a8) with an arched molten orange-gold forge grate blazing brightly (#ff6a2b, #ffb13f, #fff1b0), flanked by a timber frame holding huge leather twin-bellows and copper pipes, topped by a tall industrial brick-and-iron chimney fitted with iridescent cyan-teal giant shell-plate filter baffles (#2ff3ff, #50c8c8) and glowing pink/gold heat-vents.`,
  },
  {
    id: 'sporelight_mothercap',
    pack: 'sporelight',
    aspect: '4:3',
    key: 'magenta',
    maxW: 312, maxH: 280,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['cyan', 'teal'],
    glowYRange: [0.0, 0.90],
    refs: [ISO_REF, CONCEPT('sporelight')],
    prompt: `THE COLOSSAL MOTHER CAP CANOPY: a cathedral-sized multi-tiered bioluminescent giant mushroom cluster straight out of reference 2 (Nausicaa / Sporelight forest), at the exact 2:1 isometric angle of reference 1. Thick braided violet-ivory mycelium stalks (#2e2252, #5c4a8a, #9482be, #d0c8ec) rising out of clean pale-white gnarled roots, supporting one gigantic broad violet-spotted indigo canopy cap (#1e1446, #4b2d8a, #7c4fd0) flanked by three tiered side caps, with dazzling pleated electric-cyan and turquoise-teal glowing underside gills (#2ff3ff, #6ff6ff, #c4fbff) dripping luminous cyan spore-filaments. NO pure #FF00FF inside the mushrooms — keep #FF00FF strictly for the solid background.`,
  },
  {
    id: 'sporelight_carapace',
    pack: 'sporelight',
    aspect: '4:3',
    key: 'green',
    maxW: 284, maxH: 224,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: false,
    glowHues: ['cyan', 'teal', 'pink', 'violet'],
    glowYRange: [0.05, 0.90],
    refs: [ISO_REF, CONCEPT('sporelight')],
    prompt: `THE GREAT SHED GRAZER CARAPACE: a bus-sized ancient molted chitin shell of a colossal gentle forest spirit-beast (inspired by the giant mushroom-backed beast in reference 2 and Nausicaa Ohmu shells), half-sunken into mossy ground at the exact 2:1 isometric angle of reference 1. Enormous articulated curved plates of weathered dark-violet and slate-teal chitin (#1a1638, #3b3668, #5c5c94, #8e96c2) forming a ribbed translucent dome, featuring a cluster of large hollow glowing electric-cyan dome eye-lenses (#2ff3ff, #b8fbff) on the lower-left prow, draped with lush moss and miniature glowing cyan and violet shelf-mushrooms sprouting along its ridge.`,
  },

  // =========================================================================
  // 6. STILLSAND (`stillsand` pack)
  // =========================================================================
  {
    id: 'stillsand_makersbox',
    pack: 'stillsand',
    aspect: '4:3',
    key: 'green',
    maxW: 320, maxH: 272,
    axFrac: 0.50, ayFrac: 0.78,
    depthMode: 'facade',
    doorXFrac: 0.48,
    punchHoles: true,
    glowHues: ['gold', 'cyan', 'cream'],
    glowYRange: [0.0, 0.90],
    refs: [ISO_REF, CONCEPT('stillsand')],
    prompt: `THE MAKER'S BOX — HOLLOW BUTTE & LEVITATING SLOW STAR: a monumental Moebius-inspired desert architectural butte matching the pastel sunrise peach/rose/lilac palette of reference 2 and the exact 2:1 isometric sandstone style of the pyramid in reference 1. A massive square stepped violet-and-peach sandstone mesa cube (#5a3a4a, #9a6a6c, #d4967c, #f6c8a0 sunlit ledges, lilac shadow sides #6a5a8a) sheared neatly open at its flat crown revealing glowing geometric electric-cyan strata circuits (#2ff3ff) inside the hollow rim. Hovering cleanly in mid-air just above the open crown: a radiant faceted golden "slow star" crystal polyhedron (#ffd23f, #fff1b0, #ffffff core). Centered in the lower-left south-facing wall: a recessed dark doorway (#0b0616) framed by gleaming brass-gold lintels and steps.`,
  },
  {
    id: 'stillsand_warden_colossus',
    pack: 'stillsand',
    aspect: '4:3',
    key: 'green',
    maxW: 264, maxH: 252,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['gold', 'pink', 'cream'],
    glowYRange: [0.0, 0.85],
    refs: [ISO_REF, CONCEPT('stillsand')],
    prompt: `THE HALF-BURIED WARDEN COLOSSUS: an ancient Laputa / Moebius-style giant desert automaton buried chest-deep at a dramatic heroic tilt in pale rose sand, matching reference 2's pastel sunrise desert palette and reference 1's crisp 2:1 isometric pixel art. Fluted weathered bronze-violet and pale stone-ceramic shoulder armor (#3e2f52, #6f5a7e, #a88da2, #e0c4b8 sunlit highlights), a serene cylindrical weathered head with faint glowing pink optic lens slits (#ff5fd0), tiny desert blossoms tucked into its shoulder joints, and one colossal articulated bronze-stone hand thrust upward toward the sky cradling a blazing faceted chunk of golden hum-quartz (#c4861c, #ffd23f, #fff1b0, #ffffff core).`,
  },
  {
    id: 'stillsand_sundial',
    pack: 'stillsand',
    aspect: '3:4',
    key: 'green',
    maxW: 244, maxH: 300,
    axFrac: 0.50, ayFrac: 0.84,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['gold', 'cyan', 'cream'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('stillsand')],
    prompt: `THE GREAT SLATEBIRD SUN-ROOST & QUARTZ SUNDIAL OBELISK: a soaring Moebius-style pastel desert monument inspired by the standing stone pillar and giant white stone bird in reference 2, in crisp 2:1 isometric pixel art matching reference 1. A stepped peach-sandstone & lilac-shadow pedestal supporting a tall slender angled sandstone sundial gnomon obelisk (#6a5a8a, #b8806a, #e8b48c, #fae0be) inlaid with thin glowing cyan alignment lines (#2ff3ff), pierced near its upper third by a suspended glowing golden quartz sun-ring (#ffd23f, #fff1b0, #ffffff), with carved geometric wing-perches jutting from its sides and a regal pale carved white stone-bird statue perched gracefully on the upper ledge.`,
  },

  // =========================================================================
  // 7. RERUN ESTATES (`rerun` pack)
  // =========================================================================
  {
    id: 'rerun_marina_pavilion',
    pack: 'rerun',
    aspect: '4:3',
    key: 'green',
    maxW: 284, maxH: 244,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['pink', 'cyan', 'gold'],
    glowYRange: [0.05, 0.88],
    refs: [ISO_REF, CONCEPT('rerun')],
    prompt: `THE GOOGIE "RERUN MARINA" NEON PAVILION: a colossal retro-1958/1986 mid-century space-age Googie boatclub pavilion standing on weathered concrete marine pilings over water, matching the warm sunset pastel suburbia palette of reference 2 and exact 2:1 isometric angle of reference 1. Sweeping cantilevered pastel-teal and cream boomerang roof fins (#2b6f7a, #64b8c0, #f4e2d4) with a few rusted 2086 weathered edges, a grand atomic starburst neon sign perched on the roof glowing hot-pink and electric-cyan (#ff2fa0, #2ff3ff) with crisp retro block letters reading "MARINA", warm golden globe lights under the eaves, and an open arched boat slip between the pilings (fill open water-level arch gaps cleanly with #00FF00).`,
  },
  {
    id: 'rerun_static_dish',
    pack: 'rerun',
    aspect: '4:3',
    key: 'green',
    maxW: 256, maxH: 268,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['cyan', 'pink', 'red'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('rerun')],
    prompt: `THE 2086 STATIC-LISTENING SATELLITE DISH: a monumental overgrown 1986/2086 municipal C-band parabolic radar/satellite dish mounted on a cracked concrete bunker gantry pad, matching reference 2's golden-hour pastel suburbia palette and reference 1's 2:1 isometric pixel art. Huge concave weathered cream-and-rust steel mesh dish (#4d3c5c, #8c7a94, #c8bac4, #f0e4dc sunlit rim, rust streaks #9e4c36) tilted heroically up-left toward the sky, tangled with dark-violet creeping ivy along its base truss, a humming steel relay box at its foot with glowing indicator diodes, a blinking red spire tip (#ff3b5c), and crackling electric-cyan and neon-pink static arcs (#2ff3ff, #ff5fd0) sparking around its central feed-horn tripod.`,
  },
  {
    id: 'rerun_water_tower',
    pack: 'rerun',
    aspect: '3:4',
    key: 'magenta',
    maxW: 244, maxH: 316,
    axFrac: 0.50, ayFrac: 0.86,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['cyan', 'gold', 'red'],
    glowYRange: [0.0, 0.72],
    refs: [ISO_REF, CONCEPT('rerun')],
    prompt: `THE MID-CENTURY ATOMIC WATER TOWER ("POP. 212"): a towering retro-1958 Googie space-age municipal spheroid water tower, matching reference 2's golden-hour suburbia tones and reference 1's crisp 2:1 isometric pixel art. Four tall cross-braced steel lattice tripod legs (#30244a, #645a82, #9e96b8) with a vertical maintenance ladder rising to a huge gleaming pastel-mint and aqua-teal steel spheroid tank (#2c767c, #5cb8b8, #a6e6dc, #e4faf4 sunlit top) patched with subtle weathered 2086 rust plates on one side, belted around its equator by a crisp glowing cyan-and-gold neon band reading "POP. 212", and crowned with a tall slender lightning spire topped by a bright red aviation beacon (#ff3b5c). Fill all open spaces between the tall lattice legs cleanly with pure solid #FF00FF! NO magenta inside the tower.`,
  },

  // =========================================================================
  // 8. LUMENBY QUARRY (`quarry` pack)
  // =========================================================================
  {
    id: 'quarry_derrick',
    pack: 'quarry',
    aspect: '3:4',
    key: 'green',
    maxW: 292, maxH: 300,
    axFrac: 0.46, ayFrac: 0.82,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['cyan', 'amber', 'gold', 'red'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('lumenby')],
    prompt: `COLOSSAL BUCKET-WHEEL QUARRY DERRICK & CONVEYOR BOOM: a towering vintage industrial quarry crane and excavator derrick straight out of reference 2's warm ochre-sandstone & electric-cyan quarry world, at reference 1's exact 2:1 isometric angle. Heavy riveted rust-orange and dark-violet steel crawler base (#2a1c3c, #5c3a52, #9c5848, #d88a56 sunlit steel), warm amber-lit timber-and-iron operator cab (#ffb13f, #fff1b0 windows), towering latticed steel crane gantry and diagonal conveyor boom extending outward with a spiked bucket-wheel holding glowing raw electric-cyan lumen crystal ore (#2ff3ff, #b8fbff), hanging iron chain hoist, and a blinking red safety beacon at the mast peak. Fill open steel truss gaps cleanly with pure #00FF00.`,
  },
  {
    id: 'quarry_kiln_gantry',
    pack: 'quarry',
    aspect: '4:3',
    key: 'green',
    maxW: 284, maxH: 264,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['fire', 'amber', 'gold', 'pink', 'cyan'],
    glowYRange: [0.05, 0.92],
    refs: [ISO_REF, CONCEPT('lumenby')],
    prompt: `NEON NILS'S LUMEN-TUBE GLASSWORKS KILN & RAIL LOADING GANTRY: a bustling monumental industrial glass-blowing kiln and overhead timber-and-steel mine-rail loading gantry, matching reference 2's warm ochre-brick, violet stone, and glowing neon quarry palette at reference 1's exact 2:1 isometric angle. Twin arched terracotta-brick furnace domes (#4a2238, #8c4448, #c87454, #f0a870) with a blazing molten orange-gold kiln hearth (#ff6a2b, #ffd23f, #fff1b0), a tall iron smokestack and whistle pipe, open wooden cooling racks packed with freshly blown glowing hot-pink (#ff2fa0) and electric-cyan (#2ff3ff) glass neon tubes, and an overhead crane chute framing the front side.`,
  },
  {
    id: 'quarry_lumen_geode',
    pack: 'quarry',
    aspect: '4:3',
    key: 'green',
    maxW: 256, maxH: 236,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['pink', 'cyan', 'teal'],
    glowYRange: [0.05, 0.90],
    refs: [ISO_REF, CONCEPT('lumenby')],
    prompt: `COLOSSAL RAW-LUMEN CRYSTAL GEODE OUTCROP: a dramatic massive fractured quarry cliff geode cavity bursting with raw neon crystals, matching the exact violet-ochre quarry rock and electric neon veins of reference 2 and the crisp 2:1 isometric pixel art of reference 1. Stepped outer shell of carved violet-brown quarry basalt and warm ochre bench sandstone (#28183c, #543662, #8a5a74, #cf9070 sunlit tops) split wide open in a jagged crystalline cavern packed with towering razor-sharp translucent hot-pink (#ff2fa0, #ff8ae0) and blazing electric-cyan (#2ff3ff, #c4fbff) raw-lumen crystal spires radiating vivid neon light.`,
  },

  // =========================================================================
  // 9. FOGSTAGE (`fogstage` pack)
  // =========================================================================
  {
    id: 'fogstage_proscenium',
    pack: 'fogstage',
    aspect: '4:3',
    key: 'green',
    maxW: 284, maxH: 252,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['gold', 'amber', 'pink', 'cream'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('fogstage')],
    prompt: `COLOSSAL RUINED PROSCENIUM STAGE ARCH: a grand sunken Victorian theatre proscenium arch tilted slightly as it rises out of twilight stage water, matching the theatrical hot-pink/violet/gold mood of reference 2 and reference 1's exact 2:1 isometric pixel art. Ornate carved gilded-gold and weathered dusty-mauve plaster arch columns (#2b1a44, #634478, #a47ea8, #ffd23f gold filigree), tattered sweeping crimson-violet velvet stage curtains (#5a1438, #9e2458, #d8427c) tied back on both sides, a crooked crown pediment lined with glowing warm marquee bulbs (#ffd23f, #fff1b0), dangling fly-loft sandbag rigging ropes, and a wide completely open stage arch opening in the center filled cleanly with pure #00FF00!`,
  },
  {
    id: 'fogstage_moon_cutout',
    pack: 'fogstage',
    aspect: '4:3',
    key: 'green',
    maxW: 284, maxH: 252,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['gold', 'cream', 'amber', 'pink'],
    glowYRange: [0.0, 0.90],
    refs: [ISO_REF, CONCEPT('fogstage')],
    prompt: `COLOSSAL PAINTED CARDBOARD MOON & MOUNTAIN CUTOUT FLAT: a whimsical giant theatrical stage scenery cutout propped upright on raw wooden A-frame struts and stacked sandbags, matching the exact painted-flat charm of reference 2 and crisp 2:1 isometric pixel art of reference 1. A massive flat painted plywood backdrop showing layered lavender-indigo cardboard mountain peaks (#2c1e52, #5e448e, #9c7ec8) crowned by an oversized glowing cream-and-gold painted crescent moon (#ffd23f, #fff4c4) mischievously shaped a little like a gabled fairytale house with a tiny glowing attic window, star-shaped hanging fairy bulbs, visible unpainted timber cross-braces peeking along its right edge, and warm gold theatrical footlight globes glowing along its bottom edge.`,
  },
  {
    id: 'fogstage_mask_monolith',
    pack: 'fogstage',
    aspect: '4:3',
    key: 'green',
    maxW: 292, maxH: 272,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['gold', 'cream', 'pink', 'cyan'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('fogstage')],
    prompt: `COLOSSAL COMEDY/TRAGEDY THEATRE MASK MONOLITH & GHOST-LIGHT CROWN: a towering dramatic cliff-carved theatrical monument matching reference 2's dreamlike violet-pink-gold theatre world and reference 1's exact 2:1 isometric pixel art. Twin colossal weathered porcelain-and-violet sculpted stone theatre masks (laughing Comedy on the left with cyan rim gleam, weeping Tragedy on the right with rose-pink rim gleam; stone tones #2a1c46, #645484, #a89ac0, #e8dff2) emerging from mossy cliff rock, crowned overhead by a rusted iron fly-loft rigging truss holding ONE massive radiant golden bare-filament "Ghost Light" lantern (#ffd23f, #fff4c0, #ffffff core) suspended between the twin masks.`,
  },

  // =========================================================================
  // 10. THE UNDERGLOW (`underglow` pack — 5 monuments across all 3 floors!)
  // =========================================================================
  {
    id: 'underglow_upside_colossus',
    pack: 'underglow',
    aspect: '3:4',
    key: 'green',
    maxW: 256, maxH: 280,
    axFrac: 0.50, ayFrac: 0.72,
    depthMode: 'hanging',
    punchHoles: true,
    glowHues: ['cyan', 'teal', 'pink', 'violet'],
    glowYRange: [0.15, 1.0],
    refs: [ISO_REF, CONCEPT('underglow')],
    prompt: `GIANT UPSIDE-DOWN LUMINESCENT ROOT-CANOPY STALACTITE COLOSSUS: a surreal subterranean natural wonder from the Upside Grove, matching reference 2's deep violet/gold/crystal cavern palette and reference 1's crisp 16-bit pixel art. A colossal INVERTED tree hanging straight downward like a living cavern stalactite: thick braided dark-violet and amethyst-encrusted roots (#1e1238, #4d2e7c, #8658ba) gripping the top, tapering down into a massive suspended weeping canopy chandelier glowing with cascading bioluminescent electric-cyan (#2ff3ff, #9ff8ff) and hot-pink (#ff5fd0) luminous leaves, hanging crystal droplets, and floating light motes.`,
  },
  {
    id: 'underglow_glass_lighthouse',
    pack: 'underglow',
    aspect: '4:3',
    key: 'green',
    maxW: 276, maxH: 256,
    axFrac: 0.50, ayFrac: 0.80,
    depthMode: 'water',
    punchHoles: true,
    glowHues: ['cyan', 'pink', 'violet', 'gold'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('underglow')],
    prompt: `SUNKEN GLASS-SEA PRISM LIGHTHOUSE & PETRIFIED AURORA SHIPWRECK: a hauntingly beautiful underground sea monument matching reference 2's deep violet-amethyst crystal palette and reference 1's exact 2:1 isometric pixel art. The curved hull of an ancient petrified-wood sailing wreck (#261a3c, #523e68, #8c76a0) fused into a jagged cluster of violet crystal spires, out of which rises a slender fractured glass-and-iron subterranean prism lighthouse tower crowned with a dazzling faceted cyan-and-pink aurora crystal lantern (#2ff3ff, #ff5fd0, #ffffff core) beaming prismatic light across the subterranean sea.`,
  },
  {
    id: 'underglow_broadcast_dish',
    pack: 'underglow',
    aspect: '3:4',
    key: 'green',
    maxW: 252, maxH: 272,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['cyan', 'pink', 'violet'],
    glowYRange: [0.0, 0.88],
    refs: [ISO_REF, CONCEPT('underglow')],
    prompt: `COLOSSAL SUBTERRANEAN BROADCAST DISH & STATIC RELAY MONOLITH: the deep-earth source of Horizon's static radio waves, matching reference 2's dark cavern crystal-and-tech style and reference 1's 2:1 isometric pixel art. A massive brutalist dark-iron deep-earth radio telescope dish and tall crystal-spined broadcast mast (#191432, #3d3660, #706a94, #a8a4c4) bolted to a fractured violet cavern plinth, overgrown with giant glowing electric-cyan (#2ff3ff) and neon-pink (#ff2fa0) resonant static-crystals piercing right through the rusted parabolic mesh dish, emitting crackling cyan/pink radio energy at the spire tip.`,
  },
  {
    id: 'underglow_arcade_titan',
    pack: 'underglow',
    aspect: '3:4',
    key: 'green',
    maxW: 244, maxH: 264,
    axFrac: 0.50, ayFrac: 0.82,
    depthMode: 'solid',
    punchHoles: true,
    glowHues: ['gold', 'pink', 'cyan', 'violet'],
    glowYRange: [0.05, 0.88],
    refs: [ISO_REF, CONCEPT('underglow')],
    prompt: `COLOSSAL FOSSILIZED ARCADE-CABINET TITAN: directly inspired by the fossil-encrusted glowing arcade shrine in reference 2! A monumental towering ancient retro arcade cabinet petrified into a massive cavern monolith of dark-violet stone and colossal fossilized prehistoric ribcage bones and skull arches wrapping over its top (#241840, #544270, #9a88a8, #dfd0cc bone highlights), flanked by clusters of glowing violet amethyst crystal spires (#9c62e3, #d8b4ff). Its giant cracked CRT screen glows with warm ghostly gold-and-cyan pixel scanlines (#ffd23f, #2ff3ff), and its monumental marquee header glows rose-pink and gold (#ff5fd0, #ffd23f).`,
  },
  {
    id: 'underglow_core_arch',
    pack: 'underglow',
    aspect: '4:3',
    key: 'green',
    maxW: 292, maxH: 280,
    axFrac: 0.50, ayFrac: 0.84,
    depthMode: 'arch_se',
    punchHoles: true,
    glowHues: ['gold', 'cream', 'amber', 'cyan'],
    glowYRange: [0.0, 0.90],
    refs: [ISO_REF, CONCEPT('underglow')],
    prompt: `COLOSSAL SUBTERRANEAN NEON CORE REACTOR ARCH: the sacred sanctuary gateway framing the glowing golden Sun Below at the very bottom of the world (reference 2's golden molten core abyss!), at reference 1's exact 2:1 isometric pixel art angle. Two colossal stepped dark-obsidian and gilded-bronze reactor pillars (#1c1434, #4a345c, #8c6432, #e0b048) veined with blazing golden-spiral power conduits and cooling cyan coils (#2ff3ff), soaring upward into a monumental circular golden-sun dynamo halo arch (#ffd23f, #fff1b0, #ffffff core) that crowns the top of the gateway. Fill the entire tall central archway opening cleanly with flat solid #00FF00 so the sanctuary floor shines right through it!`,
  },
]

const argv = process.argv.slice(2)
const take = (k, def) => {
  const i = argv.indexOf(k)
  if (i < 0) return def
  const v = argv[i + 1]
  argv.splice(i, 2)
  return v
}
const has = (k) => {
  const i = argv.indexOf(k)
  if (i < 0) return false
  argv.splice(i, 1)
  return true
}

const DO_GEN = has('--gen')
const DO_BAKE = has('--bake')
const DO_SPLICE = has('--splice')
const DO_UPLOAD = has('--upload')
const FORCE = has('--force')
const CONCURRENCY = Math.max(1, Number(take('--concurrency', '5')))
const FILTER = argv[0] || 'all'

function selectMonuments(filter) {
  if (!filter || filter === 'all') return MONUMENTS
  const parts = filter.split(',').map((s) => s.trim()).filter(Boolean)
  const hit = MONUMENTS.filter((m) => parts.includes(m.id) || parts.includes(m.pack))
  if (!hit.length) throw new Error(`No monuments matched filter "${filter}"`)
  return hit
}

function buildPrompt(m) {
  const keyName = m.key === 'magenta' ? 'bright pure magenta' : 'bright pure lime green'
  const keyHex = m.key === 'magenta' ? '#FF00FF' : '#00FF00'
  const hasConcept = m.refs.some((r) => r.includes('concept-'))
  if (m.variantOf) {
    return [
      `Edit the first attached pixel-art monument image IN PLACE keeping the EXACT same pixel grid, silhouette, position, isometric 2:1 angle, and flat solid ${keyName} (${keyHex}) background.`,
      m.prompt,
      `Authentic crisp 16-bit pixel art ONLY, dark #0b0616 outlines, NO blur, NO gradients, NO ground shadows, NO background changes.`,
    ].join('\n\n')
  }
  return `${BASE_HEADER(keyName, keyHex, hasConcept, m.punchHoles)}\n\nSUBJECT:\n${m.prompt}`
}

function resolveRefs(m) {
  return m.refs.map((r) => {
    if (r.startsWith('SELF:')) {
      const baseId = r.slice(5)
      const p = join(RAW_DIR, `${baseId}.png`)
      if (!existsSync(p)) throw new Error(`${m.id}: requires base render ${p} first`)
      return p
    }
    if (!existsSync(r)) throw new Error(`${m.id}: missing ref ${r}`)
    return r
  })
}

function runNanobanana(m) {
  return new Promise((res, rej) => {
    const outPath = join(RAW_DIR, `${m.id}.png`)
    if (!FORCE && existsSync(outPath)) {
      console.log(`[skip] ${m.id} (exists)`)
      return res({ id: m.id, skipped: true })
    }
    const promptPath = join(SPEC_DIR, `${m.id}.prompt.txt`)
    mkdirSync(RAW_DIR, { recursive: true })
    mkdirSync(SPEC_DIR, { recursive: true })
    writeFileSync(promptPath, buildPrompt(m), 'utf8')
    const refs = resolveRefs(m)
    const args = [
      join(REPO, 'scripts/zelda-lab/nanobanana.mjs'),
      '--provider', 'gemini',
      '--model', '3',
      '--aspect', m.aspect || '4:3',
      '--size', '2K',
      '--prompt-file', promptPath,
      '--out', outPath,
      '--json',
    ]
    for (const ref of refs) args.push('--ref', ref)

    const t0 = Date.now()
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { err += d })
    child.on('close', (code) => {
      const sec = ((Date.now() - t0) / 1000).toFixed(1)
      if (code === 0 && existsSync(outPath)) {
        let info = {}
        try { info = JSON.parse(out.trim()) } catch { /* ok */ }
        console.log(`[ok]   ${m.id.padEnd(28)} ${info.width || '?'}x${info.height || '?'} (${sec}s)`)
        res({ id: m.id, ok: true, sec, info })
      } else {
        console.error(`[FAIL] ${m.id} (code=${code}, ${sec}s): ${(err || out).slice(0, 300)}`)
        rej(new Error(`${m.id}: exit ${code}`))
      }
    })
  })
}

async function runPool(items, limit, fn) {
  const results = []
  let idx = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const item = items[idx++]
      try {
        results.push(await fn(item))
      } catch (e) {
        results.push({ id: item.id, error: e.message })
      }
    }
  })
  await Promise.all(workers)
  return results
}

function bakeOne(m) {
  const src = join(RAW_DIR, `${m.id}.png`)
  if (!existsSync(src)) throw new Error(`Missing raw image: ${src}`)
  mkdirSync(SPEC_DIR, { recursive: true })
  mkdirSync(BAKE_DIR, { recursive: true })
  mkdirSync(PREVIEW_DIR, { recursive: true })
  const outJson = join(BAKE_DIR, `${m.id}.json`)
  const outPreview = join(PREVIEW_DIR, `${m.id}.png`)
  const specPath = join(SPEC_DIR, `${m.id}.bake.json`)
  const spec = {
    id: m.id,
    src,
    out_json: outJson,
    out_preview: outPreview,
    max_w: m.maxW,
    max_h: m.maxH,
    key: m.key || 'green',
    punch_holes: m.punchHoles !== false,
    ax_frac: m.axFrac ?? 0.5,
    ay_frac: m.ayFrac ?? 0.8,
    depth_mode: m.depthMode || 'solid',
    door_x_frac: m.doorXFrac ?? 0.48,
    glow_hues: m.glowHues || [],
    glow_y_range: m.glowYRange || [0.0, 1.0],
    tol: m.tol ?? 13.5,
    max_colors: m.maxColors ?? 110,
    drawn: 'nano-banana-3 (gemini-nano-banana-3), massive zone monument',
    ...(m.variantOf ? { match_json: join(BAKE_DIR, `${m.variantOf}.json`) } : {}),
  }
  writeFileSync(specPath, JSON.stringify(spec, null, 2))
  const out = execFileSync('python3', [join(REPO, 'scripts/zelda-lab/lib/monument_bake.py'), specPath], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  }).trim()
  const stats = JSON.parse(out)
  console.log(`[bake] ${m.id.padEnd(28)} ${String(stats.w).padStart(3)}x${String(stats.h).padEnd(3)} ax=${stats.ax} ay=${stats.ay} cols=${String(stats.colors).padStart(3)} nrm=${String(stats.normals).padStart(2)} glow=${stats.glow_px} (${stats.glow_pct}%)`)
  return stats
}

function buildContactSheet(list, outPath) {
  const py = `
import os, sys, json
from PIL import Image, ImageDraw
items = json.load(open(sys.argv[1]))
out_path = sys.argv[2]
cols = 4
cw, ch = 360, 320
rows = (len(items) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cw, rows * ch), (18, 13, 32))
draw = ImageDraw.Draw(sheet)
for i, it in enumerate(items):
    r, c = divmod(i, cols)
    x0, y0 = c * cw, r * ch
    p = it["preview"]
    if not os.path.exists(p): continue
    im = Image.open(p)
    # Left third of 3-panel preview is the crisp albedo + anchor crosshair
    w1 = (im.width - 8) // 3
    al = im.crop((0, 0, w1, im.height))
    scale = min((cw - 16) / al.width, (ch - 32) / al.height, 1.0)
    nw, nh = max(1, int(al.width * scale)), max(1, int(al.height * scale))
    al = al.resize((nw, nh), Image.Resampling.NEAREST)
    sheet.paste(al, (x0 + (cw - nw) // 2, y0 + 24 + (ch - 32 - nh) // 2))
    draw.rectangle([x0 + 1, y0 + 1, x0 + cw - 2, y0 + ch - 2], outline=(58, 46, 92))
    draw.text((x0 + 8, y0 + 6), f'{it["id"]} ({it["w"]}x{it["h"]} g:{it["glow_pct"]}%)', fill=(235, 228, 255))
sheet.save(out_path)
print("contact sheet:", out_path, sheet.size)
`
  const listPath = join(WORK, 'sheet-items.json')
  writeFileSync(listPath, JSON.stringify(list))
  execFileSync('python3', ['-c', py, listPath, outPath], { stdio: 'inherit' })
}

async function main() {
  const selected = selectMonuments(FILTER)

  if (DO_GEN) {
    // Generate base monuments first, then state variants that reference their base raw PNG
    const bases = selected.filter((m) => !m.variantOf)
    const variants = selected.filter((m) => m.variantOf)
    console.log(`Generating ${bases.length} base monuments + ${variants.length} state variants with gemini-nano-banana-3 (concurrency=${CONCURRENCY})...`)
    const r1 = await runPool(bases, CONCURRENCY, runNanobanana)
    const r2 = variants.length ? await runPool(variants, Math.min(CONCURRENCY, variants.length), runNanobanana) : []
    const all = [...r1, ...r2]
    const failed = all.filter((r) => r.error)
    console.log(`Done generating: ${all.length - failed.length}/${all.length} ok${failed.length ? `, ${failed.length} failed: ${failed.map((f) => f.id).join(', ')}` : ''}`)
    if (failed.length) process.exitCode = 1
  }

  if (DO_BAKE) {
    const bases = selected.filter((m) => !m.variantOf)
    const variants = selected.filter((m) => m.variantOf)
    const stats = []
    for (const m of [...bases, ...variants]) {
      const st = bakeOne(m)
      stats.push({ ...st, pack: m.pack, preview: join(PREVIEW_DIR, `${m.id}.png`) })
    }
    // Contact sheets in groups of 12 so every monument is large and easy to inspect
    for (let i = 0; i < stats.length; i += 12) {
      const slice = stats.slice(i, i + 12)
      buildContactSheet(slice, join(WORK, `contact-${Math.floor(i / 12) + 1}.png`))
    }
  }

  if (DO_SPLICE) {
    const byPack = new Map()
    for (const m of selected) {
      if (!byPack.has(m.pack)) byPack.set(m.pack, [])
      byPack.get(m.pack).push(m)
    }
    const artPack = join(REPO, 'scripts/zelda-lab/art-pack.mjs')
    for (const [pack, list] of byPack.entries()) {
      const files = list.map((m) => join(BAKE_DIR, `${m.id}.json`))
      for (const f of files) if (!existsSync(f)) throw new Error(`Missing baked JSON: ${f}`)
      const extra = DO_UPLOAD ? ['--upload'] : []
      if (pack === 'wildwood') {
        // Brand-new pack: build full table JSON and pass --from-json
        const table = {}
        for (const m of list) table[m.id] = JSON.parse(readFileSync(join(BAKE_DIR, `${m.id}.json`), 'utf8'))
        const tablePath = join(WORK, 'wildwood-table.json')
        writeFileSync(tablePath, JSON.stringify(table))
        console.log(`\n=== Packing NEW pack: ${pack} (${list.length} pieces) ===`)
        execFileSync(process.execPath, [artPack, pack, '--from-json', tablePath, ...extra], { stdio: 'inherit' })
      } else {
        console.log(`\n=== Splicing into pack: ${pack} (+${list.length} pieces) ===`)
        execFileSync(process.execPath, [artPack, '--splice', pack, ...files, ...extra], { stdio: 'inherit' })
      }
    }
  }

  if (!DO_GEN && !DO_BAKE && !DO_SPLICE) {
    console.log(`Manifest loaded: ${MONUMENTS.length} monuments across ${new Set(MONUMENTS.map((m) => m.pack)).size} packs.`)
    console.log('Pass --gen, --bake, and/or --splice [--upload] [all|<pack>|<id>].')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
