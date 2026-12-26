import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { MENUS, makeMenu, stepMenuIndex } from '../themes/rtype/engine.ts'

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

describe('G-Type shell, menus, and site contracts', () => {
  it('Landing.vue lazy-loads Shooter.vue inside ClientOnly and ONLY submits Hall of Fame scores in Campaign mode', () => {
    const landing = read('themes/rtype/Landing.vue')
    assert.match(landing, /<ClientOnly>[\s\S]*<Shooter[\s\S]*<\/ClientOnly>/)
    assert.match(landing, /defineAsyncComponent\(\(\) => import\('\.\/Shooter\.vue'\)\)/)
    assert.doesNotMatch(landing, /^import\s+.*Shooter\.vue/m)
    assert.match(landing, /<SoundToggle\s*\/>/)
    // Hall of Fame submission MUST be strictly gated to Campaign mode (never Boss Rush!)
    assert.match(landing, /if \(gameMode\.value === 'campaign'\)[\s\S]*?if \(score\.value > 0\) submitScore\('rtype', score\.value\)/)
    assert.equal((landing.match(/submitScore\(/g) || []).length, 1, 'submitScore only called once (Campaign only)')
    // Boss Rush & local best persistence cleanly wired on title screen
    assert.match(landing, /CAMPAIGN/)
    assert.match(landing, /BOSS RUSH/)
    assert.match(landing, /rtypeBossRushBest/)
    assert.match(landing, /rtypeMedals/)
    assert.match(landing, /--app-safe-bottom/)
    // Menu DOM selectors expected by scripts/rtype-lab/menus.mjs
    for (const cls of ['rtype-menu', 'rtype-menu-item', 'rtype-help', 'rtype-pause-btn', 'is-on']) {
      assert.ok(landing.includes(cls), `Landing.vue preserves .${cls}`)
    }
  })

  it('Shooter.vue keeps EscHold (show-paused=false), P pause, pause banner guard, Hangar ship live read, and radio coexistence', () => {
    const shooter = read('themes/rtype/Shooter.vue')
    assert.match(shooter, /<EscHold[\s\S]*:show-paused="false"/)
    assert.match(shooter, /e\.code === 'KeyP'/)
    assert.match(shooter, /readShipDef\(\)/)
    assert.match(shooter, /sound\.music\.start\('rtype'\)/)
    assert.match(shooter, /sound\.music\.stop\(false\)/)
    assert.match(shooter, /sound\.music\.stop\(\)/)
    assert.match(shooter, /height:\s*var\(--app-height,\s*100dvh\)/)
    assert.match(shooter, /defineExpose\(\{\s*choose\s*\}\)/)
    // Pause banner & medal toast guards so overlays never collide with PAUSED
    assert.match(shooter, /if \(game\.banner && !paused\.value\)/)
    assert.match(shooter, /if \(game\.medalToast && !paused\.value\)/)
    // Death-explosion guard: never wipe score before deathEmit triggers submitScore
    assert.match(shooter, /!game\.started \|\| \(game\.gameOver && game\.deathEmitted\)/)
    assert.match(shooter, /!game\.gameOver \|\| game\.deathEmitted/)
  })

  it('theme.css locks the viewport to --app-height with no scrolling and defines all 10 --theme-* tokens', () => {
    const css = read('themes/rtype/theme.css')
    assert.match(css, /height:\s*var\(--app-height,\s*100dvh\)/)
    assert.match(css, /overflow:\s*hidden/)
    for (const tok of [
      '--theme-bg', '--theme-text', '--theme-text-muted', '--theme-text-subtle',
      '--theme-accent', '--theme-card-bg', '--theme-card-border', '--theme-card-shadow',
      '--theme-card-radius', '--theme-font-body',
    ]) {
      assert.ok(css.includes(tok), `theme.css defines ${tok}`)
    }
  })

  it('title, help and pause menus step and wrap cleanly', () => {
    let m = makeMenu('title')
    assert.equal(m.kind, 'title')
    assert.deepEqual(m.items.map(i => i.id), ['start', 'help'])
    assert.equal(m.index, 0)
    m = stepMenuIndex(m, 1)
    assert.equal(m.index, 1)
    m = stepMenuIndex(m, 1)
    assert.equal(m.index, 0, 'wraps back to START')

    const help = makeMenu('help')
    assert.deepEqual(help.items.map(i => i.id), ['back'])

    let pause = makeMenu('pause')
    assert.deepEqual(pause.items.map(i => i.id), ['resume', 'restart', 'quit'])
    pause = stepMenuIndex(pause, -1)
    assert.equal(pause.items[pause.index].id, 'quit', 'ArrowUp from RESUME wraps to QUIT RUN')
    assert.equal(makeMenu(null), null)
    assert.equal(Object.keys(MENUS).length, 3)
  })

  it('all pixel art sprite maps in themes/rtype/pixel.ts have uniform row widths, all 6 sector visuals, and wide line cap', () => {
    const src = read('themes/rtype/pixel.ts')
    // Wide-screen boss lasers must span > 400 logical pixels
    const lineGuard = src.match(/for\s*\(let n = 0; n < (\d+); n\+\+\)/)
    assert.ok(lineGuard && Number(lineGuard[1]) >= 800, 'line() loop guard supports wide monitors')
    for (const style of ['cavern', 'foundry', 'hive', 'citadel', 'reactor', 'void']) {
      assert.ok(src.includes(`style: '${style}'`), `pixel.ts defines SECTOR_VISUALS.${style}`)
    }
    // Extract every string-array literal of >= 4 rows representing a sprite grid
    const blocks = [...src.matchAll(/\[\s*((?:'[A-Za-z. ]{4,}',\s*){4,})\]/g)]
    assert.ok(blocks.length >= 21, `expected >= 21 sprite maps, found ${blocks.length}`)
    for (const b of blocks) {
      const rows = [...b[1].matchAll(/'([^']+)'/g)].map(m => m[1])
      const w = rows[0].length
      for (const row of rows) {
        assert.equal(row.length, w, `sprite row length mismatch (${row.length} vs ${w}): ${row}`)
      }
    }
  })
})
