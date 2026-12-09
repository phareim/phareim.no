/**
 * Massive environmental monuments for all 10 Neon Shrine zones (generated with Nano Banana 3 and
 * baked into each zone's pinned iso art pack in `artIndex.ts`).
 *
 * Kept inside `render/iso/` rather than `world/core.ts` so the home-page `/` world bundle stays
 * lean (`<= 62,000 B` gz). Monuments that need ground collision (`solid`) place a minimal
 * `prop(art, x, y, at(...))` anchor in their `world/<zone>.ts` map and receive their full visual
 * dressing (`cover`, `shadow`, `lights`, `lit`, `motion`) here via `MONUMENT_STYLES`; monuments
 * standing on existing solid terrain (`~` water, `O` chasm/void, `#` cliff, `H` building) or
 * spanning roads as walk-under arches live entirely in `MAP_MONUMENTS`.
 */
import type { IsoLandmark, LandmarkLight, MapDef, Tone } from '../../types'

const light = (tone: Tone, r: number, a: number, more: Partial<LandmarkLight> = {}): LandmarkLight => ({ tone, r, a, ...more })
const lm = (art: string, x: number, y: number, details: Partial<IsoLandmark> = {}): IsoLandmark => ({ art, x, y, ...details })
const bob = { frames: 2, fps: 1, bob: true } as const

/** Extra visual properties merged onto solid monument anchors placed in `world/<zone>.ts`. */
export const MONUMENT_STYLES: Record<string, Partial<IsoLandmark>> = {
  // Yule Fjord: Glacier Tongue & Frozen Leviathan Ribcage
  fjord_glacier: {
    cover: { x: 81, y: 16, w: 1, h: 1 },
    shadow: { tall: 2.2, wide: 1.8, deep: 1.1 },
    lights: [
      light('cyan', 4.5, 0.55, { z: 1.4, anim: 'pulse' }),
      light('pink', 3.6, 0.4, { dx: 0.8, z: 2.4, anim: 'pulse' }),
    ],
  },
  // The Sporelight: Clinker Iron Smelter, Mother Cap Canopy, Shed Grazer Carapace
  sporelight_smelter: {
    shadow: { tall: 2.3, wide: 1.45, deep: 1.0 },
    lights: [
      light('fire', 4.2, 0.85, { dy: 1.2, z: 0.7, anim: 'fire' }),
      light('rose', 3.4, 0.55, { z: 2.8, anim: 'pulse' }),
      light('cyan', 2.4, 0.45, { z: 2.0, anim: 'pulse' }),
    ],
  },
  sporelight_carapace: {
    shadow: { tall: 1.6, wide: 1.7, deep: 1.25 },
    lights: [
      light('cyan', 3.8, 0.65, { dx: -1.2, dy: 0.6, z: 0.9, anim: 'pulse' }),
      light('teal', 3.0, 0.45, { z: 0.4 }),
    ],
  },
  // Stillsand: Half-Buried Warden Colossus & Slatebird Sundial Obelisk
  stillsand_warden_colossus: {
    shadow: { tall: 2.1, wide: 1.65, deep: 1.3 },
    lights: [
      light('gold', 3.6, 0.65, { dx: 0.8, z: 2.3, anim: 'pulse' }),
      light('pink', 1.8, 0.45, { dx: -0.5, dy: 0.6, z: 1.2, anim: 'pulse' }),
    ],
  },
  stillsand_sundial: {
    shadow: { tall: 2.6, wide: 1.2, deep: 1.6 },
    lights: [
      light('gold', 4.4, 0.7, { z: 2.8, anim: 'pulse' }),
      light('cyan', 2.4, 0.4, { dy: 1.0, z: 0.4 }),
    ],
  },
  // Rerun Estates: 2086 Static-Listening Satellite Dish & Atomic Water Tower
  rerun_static_dish: {
    shadow: { tall: 2.3, wide: 1.5, deep: 1.1 },
    lights: [
      light('ice', 3.8, 0.75, { z: 2.3, anim: 'pulse' }),
      light('pink', 2.6, 0.5, { dx: -0.6, z: 1.8, anim: 'pulse' }),
      light('red', 1.4, 0.9, { dx: 1.2, z: 2.8, anim: 'blink' }),
    ],
  },
  rerun_water_tower: {
    shadow: { tall: 2.8, wide: 1.4, deep: 1.2 },
    lights: [
      light('cyan', 4.0, 0.7, { z: 2.6, anim: 'pulse' }),
      light('red', 1.6, 0.9, { z: 3.8, anim: 'blink' }),
      light('gold', 2.4, 0.45, { z: 0.4 }),
    ],
  },
  // Lumenby Quarry: Bucket-Wheel Derrick, Glassworks Kiln & Raw-Lumen Crystal Geode
  quarry_derrick: {
    shadow: { tall: 2.8, wide: 2.0, deep: 1.5 },
    lights: [
      light('red', 1.8, 0.9, { dx: 1.2, dy: 0.4, z: 3.6, anim: 'blink' }),
      light('amber', 3.4, 0.65, { dy: 1.5, z: 1.4 }),
      light('cyan', 2.6, 0.5, { dx: -1.0, z: 1.8, anim: 'pulse' }),
    ],
  },
  quarry_kiln_gantry: {
    shadow: { tall: 2.4, wide: 2.0, deep: 1.4 },
    lights: [
      light('fire', 3.4, 0.8, { dx: -0.6, dy: 1.0, z: 0.7, anim: 'fire' }),
      light('rose', 3.0, 0.65, { dx: 1.0, dy: 0.4, z: 1.8, anim: 'pulse' }),
    ],
  },
  quarry_lumen_geode: {
    shadow: { tall: 2.2, wide: 2.0, deep: 1.1 },
    lights: [
      light('pink', 4.0, 0.8, { z: 1.2, anim: 'pulse' }),
      light('teal', 3.0, 0.65, { dx: 1.1, dy: -0.3, z: 0.9, anim: 'pulse' }),
    ],
  },
  // The Underglow: Subterranean Broadcast Dish & Fossilized Arcade-Cabinet Titan
  underglow_broadcast_dish: {
    shadow: { tall: 2.7, wide: 2.0, deep: 1.3 },
    lights: [
      light('cyan', 4.6, 0.85, { z: 2.2, anim: 'pulse' }),
      light('pink', 2.8, 0.8, { dx: 0.4, z: 3.4, anim: 'blink' }),
    ],
  },
  underglow_arcade_titan: {
    shadow: { tall: 2.5, wide: 2.1, deep: 1.0 },
    lights: [
      light('gold', 3.4, 0.75, { dy: 0.8, z: 1.6, anim: 'pulse' }),
      light('rose', 2.6, 0.65, { z: 2.6 }),
    ],
  },
}

/**
 * Purely-visual massive monuments per map (standing on already-solid water `~`, pits/void `O`,
 * cliffs `#`, buildings `H`, or spanning roads as walk-under arches).
 */
export const MAP_MONUMENTS: Record<string, readonly IsoLandmark[]> = {
  overworld: [
    // Hollow Graves: The Neon Shrine Grand Ziggurat Portal over the Shrine stairs (restores golden halo post-Prism).
    lm('coast_shrine_facade', 98.0, 2.4, {
      cover: { x: 96, y: 1, w: 4, h: 3 },
      shadow: { tall: 2.6, wide: 2.2, deep: 1.2 },
      lit: { flag: 'item:prism', art: 'coast_shrine_facade_restored' },
      lights: [
        light('pink', 3.5, 0.75, { dx: -2.2, dy: 2.4, z: 1.4 }),
        light('cyan', 3.5, 0.75, { dx: 2.2, dy: 2.4, z: 1.4 }),
        light('gold', 4.5, 0.9, { z: 4.6, anim: 'pulse', lit: true }),
      ],
    }),
    // Mirror Lake: Sunken Sun-Prism Astrolabe half-submerged in the eastern basin.
    lm('coast_mirror_astrolabe', 95.0, 36.5, {
      shadow: { tall: 2.2, wide: 2.0, deep: 1.4 },
      lights: [
        light('gold', 5.0, 0.85, { z: 2.5, anim: 'pulse' }),
        light('cyan', 3.2, 0.55, { dx: -1.5, dy: 1.2, z: 0.6 }),
        light('pink', 3.2, 0.5, { dx: 1.5, dy: 1.2, z: 0.6 }),
      ],
    }),
    // Western Bay off Phareim.no Pier: Neon Harbour Sea-Arch framing the ferry channel.
    lm('coast_harbour_arch', 18.5, 42.5, {
      shadow: { tall: 2.4, wide: 2.1, deep: 1.5 },
      lights: [
        light('pink', 4.0, 0.7, { dx: -1.4, z: 2.8 }),
        light('cyan', 4.0, 0.7, { dx: 1.4, z: 2.8 }),
        light('red', 1.8, 0.85, { z: 4.5, anim: 'blink' }),
        light('amber', 2.8, 0.6, { dy: 1.2, z: 1.0 }),
      ],
    }),
  ],
  wildwood: [
    // The Deep Woods: Horizon Deep Site Concrete Bunker replacing the generic 6x4 entrance building.
    lm('wild_deep_bunker', 11.0, 14.0, {
      cover: { x: 8, y: 12, w: 6, h: 4 },
      shadow: { tall: 2.2, wide: 1.9, deep: 1.2 },
      lit: { flag: 'gateShut', art: 'wild_deep_bunker_shut' },
      lights: [
        light('red', 2.4, 0.85, { dx: -1.8, dy: 2.2, z: 2.6, anim: 'blink' }),
        light('pink', 4.0, 0.7, { dy: 2.3, z: 1.2, anim: 'pulse' }),
        light('cyan', 3.6, 0.7, { dy: 2.3, z: 1.2, lit: true }),
      ],
    }),
    // Troll Bridge / The Ravine: The Shattered Troll Bridge over the 5-tile chasm pit.
    lm('wild_troll_bridge', 29.5, 39.0, {
      shadow: { tall: 1.5, wide: 1.8, deep: 1.1 },
      lights: [
        light('amber', 3.0, 0.7, { dx: 1.6, dy: 0.4, z: 1.5, anim: 'fire' }),
        light('violet', 3.6, 0.45, { z: 0.2, anim: 'pulse' }),
      ],
    }),
    // Wildwood Shore Entrance: Ancient Wildwood Heart-Oak walk-under arch straddling the main road.
    lm('wild_elder_arch', 75.0, 38.5, {
      shadow: { tall: 2.4, wide: 1.5, deep: 2.0 },
      lights: [
        light('cyan', 3.4, 0.65, { dy: -1.4, z: 1.8, anim: 'pulse' }),
        light('cyan', 3.0, 0.55, { dy: 1.4, z: 1.4, anim: 'pulse' }),
        light('gold', 2.4, 0.5, { z: 2.6 }),
      ],
    }),
  ],
  seterfell: [
    // Cairn Ridge High Tarn: Soria Moria Golden Crag & Varde rising from the cobalt mountain tarn.
    lm('seter_soria_crag', 10.0, 6.0, {
      shadow: { tall: 2.5, wide: 2.0, deep: 1.4 },
      lights: [
        light('gold', 5.2, 0.85, { z: 3.2, anim: 'pulse' }),
        light('cyan', 2.8, 0.45, { dy: 1.4, z: 0.4 }),
      ],
    }),
    // The Mounds: The Elder's Great Tusse Barrow framing the Under The Fell cave entrance.
    lm('seter_elder_barrow', 7.5, 20.5, {
      cover: { x: 6, y: 20, w: 3, h: 2 },
      shadow: { tall: 1.9, wide: 1.7, deep: 1.1 },
      lights: [
        light('amber', 2.8, 0.7, { dx: -1.4, dy: 1.8, z: 0.9, anim: 'fire' }),
        light('amber', 2.8, 0.7, { dx: 1.4, dy: 1.8, z: 0.9, anim: 'fire' }),
      ],
    }),
    // South Gorge: Petrified Troll-Titan straddling the gorge chasm beside the Fell Road entrance.
    lm('seter_gorge_titan', 52.5, 43.5, {
      shadow: { tall: 2.7, wide: 2.1, deep: 1.8 },
      lights: [
        light('amber', 2.8, 0.65, { dx: 0.4, dy: 0.9, z: 2.6, anim: 'pulse' }),
        light('gold', 2.2, 0.45, { dx: -0.3, dy: 0.8, z: 2.6, anim: 'pulse' }),
      ],
    }),
  ],
  sporelight: [
    // West Steamhouse Grove: Colossal Mother Cap Canopy replacing the 14-tree island (trees stay solid under cover).
    lm('sporelight_mothercap', 23.0, 20.5, {
      cover: { x: 20, y: 19, w: 6, h: 3 },
      shadow: { tall: 2.4, wide: 2.0, deep: 1.3 },
      lights: [
        light('teal', 5.5, 0.75, { z: 2.0, anim: 'pulse' }),
        light('lilac', 4.2, 0.55, { dx: -1.0, z: 2.6, anim: 'pulse' }),
        light('rose', 3.2, 0.45, { dy: 0.8, z: 1.4, anim: 'pulse' }),
      ],
    }),
  ],
  yulefjord: [
    // Harbour Sea: Draugen's Half-Ship Wreck bobbing upright off the ferry pier.
    lm('fjord_halfship', 21.8, 17.0, {
      motion: bob,
      shadow: { tall: 1.8, wide: 1.5, deep: 1.0 },
      lights: [
        light('cyan', 3.4, 0.5, { z: 0.3, anim: 'pulse' }),
        light('amber', 2.4, 0.65, { dx: -1.4, dy: -0.4, z: 1.6, anim: 'fire' }),
      ],
    }),
    // The Pass: Oskoreia Yule-Ride walk-under Rune Archway spanning the main Pass highway.
    lm('fjord_ride_arch', 44.0, 41.5, {
      shadow: { tall: 2.0, wide: 0.65, deep: 1.7 },
      lights: [
        light('cyan', 3.2, 0.55, { z: 2.2, anim: 'pulse' }),
        light('pink', 2.8, 0.45, { dy: -1.2, z: 1.8, anim: 'pulse' }),
      ],
    }),
  ],
  stillsand: [
    // The Salt Flat: The Maker's Box — Hollow Butte & Levitating Slow Star over warp `6`.
    lm('stillsand_makersbox', 80.5, 25.0, {
      cover: { x: 77, y: 23, w: 7, h: 4 },
      shadow: { tall: 2.3, wide: 2.0, deep: 1.4 },
      lights: [
        light('gold', 5.0, 0.75, { z: 3.4, anim: 'pulse' }),
        light('cyan', 3.4, 0.5, { dy: 1.4, z: 0.7 }),
      ],
    }),
  ],
  rerun: [
    // The Marina: Googie "RERUN MARINA" Neon Pavilion rising on pilings west of the main pier.
    lm('rerun_marina_pavilion', 35.2, 39.2, {
      shadow: { tall: 1.9, wide: 1.65, deep: 1.1 },
      lights: [
        light('pink', 4.4, 0.75, { z: 2.0, anim: 'pulse' }),
        light('cyan', 4.0, 0.65, { dy: 0.8, z: 0.4 }),
      ],
    }),
  ],
  fogstage: [
    // Birger's Bucket Fog Pond: Ruined Proscenium Stage Arch rising from the western fog pond.
    lm('fogstage_proscenium', 32.5, 17.5, {
      shadow: { tall: 2.6, wide: 2.1, deep: 0.7 },
      lights: [
        light('gold', 2.8, 0.75, { dx: -1.6, dy: 0.5, z: 0.6 }),
        light('gold', 2.8, 0.75, { dx: 1.6, dy: 0.5, z: 0.6 }),
        light('pink', 3.4, 0.7, { z: 2.8, anim: 'pulse' }),
      ],
    }),
    // The Flats: Colossal Painted Cardboard Moon & Mountain Cutout Flat on the central fog pond.
    lm('fogstage_moon_cutout', 40.5, 32.5, {
      shadow: { tall: 2.5, wide: 2.1, deep: 0.25 },
      lights: [
        light('cream', 3.6, 0.75, { z: 2.4, anim: 'pulse' }),
        light('gold', 2.4, 0.65, { dy: 0.6, z: 0.4 }),
      ],
    }),
    // The Ghost Lights: Colossal Comedy/Tragedy Theatre Mask Monolith & Ghost-Light Crown on north cliff.
    lm('fogstage_mask_monolith', 34.0, 4.8, {
      cover: { x: 31, y: 3, w: 5, h: 2 },
      shadow: { tall: 2.8, wide: 2.4, deep: 1.2 },
      lights: [
        light('gold', 4.4, 0.85, { z: 2.6, anim: 'pulse' }),
        light('cyan', 2.4, 0.6, { dx: -1.3, dy: 0.4, z: 1.4 }),
        light('pink', 2.4, 0.6, { dx: 1.3, dy: 0.4, z: 1.4 }),
      ],
    }),
  ],
  underglow1: [
    // Hanging Garden (0,1): Giant Upside-Down Luminescent Root-Canopy Stalactite over the void chasm.
    lm('underglow_upside_colossus', 3.5, 19.8, {
      lights: [
        light('teal', 4.6, 0.85, { z: 1.6, anim: 'pulse' }),
        light('pink', 3.4, 0.7, { dx: 0.6, dy: 0.4, z: 0.6, anim: 'pulse' }),
      ],
    }),
  ],
  underglow2: [
    // Still Water (1,0): Sunken Glass-Sea Prism Lighthouse & Petrified Aurora Shipwreck.
    lm('underglow_glass_lighthouse', 23.0, 4.2, {
      shadow: { tall: 2.6, wide: 2.2, deep: 1.0 },
      lights: [
        light('cyan', 4.6, 0.85, { z: 2.8, anim: 'sweep' }),
        light('violet', 3.8, 0.7, { dx: -1.0, z: 1.2, anim: 'pulse' }),
        light('pink', 3.2, 0.65, { dx: 1.2, dy: 0.4, z: 1.6, anim: 'pulse' }),
      ],
    }),
  ],
  underglow3: [
    // Sun Below (1,1): Colossal Subterranean Neon Core Reactor Arch framing the Sun Below & Geyser.
    lm('underglow_core_arch', 23.5, 19.5, {
      shadow: { tall: 2.9, wide: 2.3, deep: 1.0 },
      lights: [
        light('gold', 5.2, 0.9, { z: 2.6, anim: 'pulse' }),
        light('cream', 3.0, 0.8, { dy: 0.6, z: 1.4 }),
        light('cyan', 2.4, 0.55, { dx: -1.4, z: 1.2, anim: 'pulse' }),
      ],
    }),
  ],
}

const mergedCache = new WeakMap<MapDef, readonly IsoLandmark[]>()

/** Every isometric landmark on `def`, combining `def.isoLandmarks` (enriched with `MONUMENT_STYLES`) and `MAP_MONUMENTS[def.id]`. */
export function allIsoLandmarks(def: MapDef): readonly IsoLandmark[] {
  let out = mergedCache.get(def)
  if (out) return out
  const base = def.isoLandmarks ?? []
  const extra = MAP_MONUMENTS[def.id] ?? []
  if (!extra.length && !base.some((x) => MONUMENT_STYLES[x.art])) {
    out = base
  } else {
    out = [
      ...base.map((x) => (MONUMENT_STYLES[x.art] ? { ...MONUMENT_STYLES[x.art], ...x } : x)),
      ...extra,
    ]
  }
  mergedCache.set(def, out)
  return out
}
