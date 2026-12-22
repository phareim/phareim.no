/** The wild foes' pictures (`engine/wildFoes.ts`), 16×16: one mask a kind, painted in its four poses. */

type Mask = readonly string[]

const WILD_MASKS: Record<string, Mask> = {
  // Neon Crab: electric coral shell, twin oversized pink claws, bright cyan eyestalks
  crab: [
    '..c.....c..',
    '.pK.....Kp.',
    'ppkrrrrrkpp',
    'p.krrjrrk.p',
    '..krrrrrk..',
    '.kRrrrrrRk.',
    '.k.kRRRk.k.',
    'k..k...k..k',
    '...k...k...',
  ],
  // Gloom Wisp: floating teal-cyan spirit orb with glowing violet halo & pink eyes
  wisp: [
    '....ccc....',
    '...cwwwc...',
    '..cwwwwwc..',
    '.cvwpcpwvc.',
    '.cvwwwwwvc.',
    '..cvvvvvc..',
    '...cvvvc...',
    '....c.c....',
    '.....c.....',
  ],
  // Hollow Wraith: tattered spectral violet shroud, twin piercing neon-pink eyes
  wraith: [
    '....VVV....',
    '...VvvvV...',
    '..VvkpkvV..',
    '..VvkpkvV..',
    '..VvvvvvV..',
    '.VvvVVvvvV.',
    '.Vv.VV.vV..',
    '..V..V..V..',
    '.....V.....',
  ],
  // Briar Boar: horned dark-purple & mossy-bristled charger with glowing gold tusks
  boar: [
    '..f.fff.f..',
    '.fhhhhhhhf.',
    'yhhpkhpkhhy',
    'yhhhhhhhhhy',
    '.hhHHHHHhh.',
    '.hHHHHHHHh.',
    '..hH...Hh..',
    '..k.....k..',
    '...........',
  ],
  // Mire Toad: plump neon-teal swamp toad with gold eyes and pink throat sac
  toad: [
    '..yy...yy..',
    '.ykyy.yyky.',
    '.tTTTTTTTt.',
    'tTTpppppTTt',
    'tTpppppppTt',
    'tTTTTTTTTTt',
    '.tTT...TTt.',
    'ttT.....Ttt',
    '...........',
  ],
  // Static Glitch: jittery RGB scanline phantom with cyan/magenta offset bars
  glitch: [
    '..ccc.ppp..',
    '.cwwwpwwwp.',
    'ccwKwcwKwp.',
    '.pwwwcwwwc.',
    '..ppwwwcc..',
    '.cc.pwp.pp.',
    '..p.cwc.c..',
    '.c..p.p..p.',
    '...........',
  ],
  // Spark Coil: floating chrome-and-copper tesla core with cyan arc barrier
  coil: [
    '....ccc....',
    '...cgggc...',
    '..cgwwwgc..',
    '.cyyGGGyyc.',
    'c.yGGwGGy.c',
    '.cyyGGGyyc.',
    '..cgggggc..',
    '...c.c.c...',
    '....ccc....',
  ],
  // Glow Floater: translucent cyan-magenta cave jellyfish with trailing shock tendrils
  floater: [
    '...ccccc...',
    '..cqqqqqc..',
    '.cqwwwwwqc.',
    '.cqpqqqpqc.',
    '.cCCCCCCCc.',
    '..p.c.c.p..',
    '.p..c.c..p.',
    '..p.c.p.c..',
    '....p.p....',
  ],
}

function paintWild(mask: Mask, mode: '0' | '1' | 'tell' | 'hurt'): string[] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill('.'))
  const baseY = mode === 'hurt' ? 3 : mode === '1' ? 4 : mode === 'tell' ? 4 : 5
  const shiftX = mode === 'hurt' ? 1 : 0
  for (let y = 0; y < mask.length; y++) {
    const row = mask[y]!
    for (let x = 0; x < row.length; x++) {
      let ch = row[x]!
      if (ch === '.') continue
      if (mode === 'tell' && 'cpvV'.includes(ch)) ch = 'p'
      if (mode === 'hurt' && 'cpyr'.includes(ch)) ch = 'w'
      const px = 2 + x + shiftX
      const py = baseY + y
      if (px >= 1 && px < 15 && py >= 1 && py < 15) g[py]![px] = ch
    }
  }
  // Subtle frame-1 motion variation (legs/wings shift 1px so _0 and _1 always differ visibly).
  if (mode === '1') {
    for (let x = 1; x < 15; x++) {
      if (g[12]![x] !== '.' && g[13]![x] === '.') { g[13]![x] = g[12]![x]!; g[12]![x] = '.' }
    }
  }
  // Crisp 1-px dark outline (`k`) around silhouette.
  const out = g.map(r => r.slice())
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (g[y]![x] !== '.') continue
      if (
        (y > 0 && g[y - 1]![x] !== '.') || (y < 15 && g[y + 1]![x] !== '.') ||
        (x > 0 && g[y]![x - 1] !== '.') || (x < 15 && g[y]![x + 1] !== '.')
      ) out[y]![x] = 'k'
    }
  }
  return out.map(r => r.join(''))
}

export const WILD_FOES_RAW: Record<string, string[]> = {}

for (const [kind, mask] of Object.entries(WILD_MASKS)) {
  WILD_FOES_RAW[`${kind}_0`] = paintWild(mask, '0')
  WILD_FOES_RAW[`${kind}_1`] = paintWild(mask, '1')
  WILD_FOES_RAW[`${kind}_tell`] = paintWild(mask, 'tell')
  WILD_FOES_RAW[`${kind}_hurt`] = paintWild(mask, 'hurt')
}
