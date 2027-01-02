// The town — phareim.no's front door, the west end of Neon Shrine's one
// world: the world validates, the town start view shows the home door and two
// buildings on a phone and a desktop, the town has no enemies, the arcade's
// cabinets are its ten games plus Adventure's, Pizza Rescue's, Nova's Solo Rescue's and Vector Horizon's links out, the two
// DJs on the beach lead to Jam and the radio, every exit
// leads where it says, a path-finding walker reaches and uses each one from
// the start without a scratch, coming back stands you in front of it, and
// the coast road leads to the Keeper's hut.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load } from './portal-load.mjs'

let P
let W
before(async () => { P = await load(); W = P.WORLD })
/** The town is the overworld's first 40 columns. */
const TOWN_W = 40

const GAMES = ['anotherworld', 'voyagers2', 'breakout', 'rtype', 'invaders', 'invasive', 'starfox', 'outrun', 'russian', 'battery']
/** Ulrikke's games, in the VIP hall next door (moved out of the arcade 2026-09-29). */
const KIDS = ['miniworld', 'figur']
/** Eventyrland, Ulrikke's 3D storybook on its own page, and Supermusene (2026-10-21), the paper-mouse adventure on
 * its own page: cabinets in the VIP hall that leave for their URLs. */
const VIP_ARTS = [...KIDS, 'eventyrland', 'maileg']
/** The cabinets that are links out, not themes: art → where they leave for. Adventure is Eventyrland's open instance
 * (no account); Pizza Rescue (Nova & Rex: The Pizza Rescue) is a side-scrolling fighter on its own page, opened in
 * its pixel look and told where the visit came from, so it can offer the way back; Nova's Solo Rescue is its sequel,
 * on a page of its own too; Vector Horizon (2026-10-28), Nova & Max's twin-stick shooter, still being tested. */
const LINK_CABINETS = {
  eventyrland: 'https://eventyrland.phareim.no',
  maileg: 'https://maileg.phareim.no/?from=phareim',
  adventure: 'https://adventure.phareim.no',
  pizzarescue: 'https://fighter.phareim.no/?look=wasteland&from=phareim',
  nova: 'https://nova.phareim.no/?from=phareim',
  horizon: 'https://space.phareim.no/?from=phareim',
  etene: 'https://game.phareim.no/?from=phareim',
}
const LIBRARY_LINKS = {
  primer: 'https://a-young-ladys-primer.phareim.no/?from=phareim',
  carmen: 'https://a-young-ladys-primer.phareim.no/?from=phareim#carmen',
  dyrewow: 'https://dyrewow.phareim.no/?from=phareim',
  draw: 'https://draw.phareim.no/?from=phareim',
}
/** Night Market's second arcade hall ("ARCADE II", 2026-12-26): eleven live games on their own addresses, all framed. */
const NIGHT_ARCADE_LINKS = {
  vestland: 'https://vestland.phareim.no/?from=phareim',
  metroid: 'https://metroid.phareim.no/?from=phareim',
  c64: 'https://c64.phareim.no/?from=phareim',
  drive: 'https://drive.phareim.no/?from=phareim',
  war: 'https://war.phareim.no/?from=phareim',
  fantasy: 'https://fantasy.phareim.no/?from=phareim',
  legacy: 'https://legacy.phareim.no/?from=phareim',
  carmen3d: 'https://carmen.phareim.no/?from=phareim',
  ganymede: 'https://ganymede.phareim.no/?from=phareim',
  terraform: 'https://terraform.phareim.no/?from=phareim',
  blue: 'https://blue.phareim.no/?from=phareim',
}
const FRAMED_LINKS = { ...LINK_CABINETS, ...LIBRARY_LINKS, ...NIGHT_ARCADE_LINKS }
const AWAY = LINK_CABINETS
const ARCADE_ARTS = [...GAMES, 'adventure', 'pizzarescue', 'nova', 'horizon', 'etene']
const EXPECTED = {
  // cabinets
  ...Object.fromEntries(GAMES.map(g => [g, { map: 'arcade', to: { theme: g }, look: 'cabinet' }])),
  ...Object.fromEntries(KIDS.map(g => [g, { map: 'vip', to: { theme: g }, look: 'cabinet' }])),
  ...Object.fromEntries(Object.entries(NIGHT_ARCADE_LINKS).map(([id, url]) => [id, { map: 'nightarcade', to: { url }, look: 'cabinet' }])),
  eventyrland: { map: 'vip', to: { url: LINK_CABINETS.eventyrland }, look: 'cabinet' },
  maileg: { map: 'vip', to: { url: LINK_CABINETS.maileg }, look: 'cabinet' },
  adventure: { map: 'arcade', to: { url: LINK_CABINETS.adventure }, look: 'cabinet' },
  pizzarescue: { map: 'arcade', to: { url: LINK_CABINETS.pizzarescue }, look: 'cabinet' },
  nova: { map: 'arcade', to: { url: LINK_CABINETS.nova }, look: 'cabinet' },
  horizon: { map: 'arcade', to: { url: LINK_CABINETS.horizon }, look: 'cabinet' },
  etene: { map: 'arcade', to: { url: LINK_CABINETS.etene }, look: 'cabinet' },
  leaderboard: { map: 'arcade', to: { theme: 'leaderboard' }, look: 'board' },
  hangar: { map: 'arcade', to: { theme: 'hangar' }, look: 'door' },
  // The newsstand on the coast: A opens the shell's news panel (Sleeper's feed, read in the game).
  kiosk: { map: 'overworld', to: { panel: 'news' }, look: 'kiosk' },
  radio: { map: 'overworld', to: { url: 'https://radio.phareim.no/?from=phareim' }, look: 'booth' },
  jam: { map: 'overworld', to: { url: 'https://jam.phareim.no' }, look: 'booth' },
  middag: { map: 'overworld', to: { url: 'https://middag.phareim.no' }, look: 'chef' },
  underskog: { map: 'overworld', to: { url: 'https://underskog.no/medlem/phareim' }, look: 'profile' },
  flickr: { map: 'overworld', to: { url: 'https://www.flickr.com/photos/petterhareim/' }, look: 'profile' },
  threads: { map: 'overworld', to: { url: 'https://www.threads.com/@phareim' }, look: 'profile' },
  thesis: { map: 'overworld', to: { url: 'https://nva.sikt.no/registration/019c914c469f-1bc944b6-28df-4ab5-8897-b547243b6e0a' }, look: 'thesis' },
  linkedin: { map: 'home', to: { url: 'https://www.linkedin.com/in/phareim' }, look: 'terminal' },
  github: { map: 'home', to: { url: 'https://github.com/phareim' }, look: 'terminal' },
  bluesky: { map: 'home', to: { url: 'https://bsky.app/profile/phareim.no' }, look: 'terminal' },
  // Leaves nothing: its lines close into the shell's start-over question.
  newgame: { map: 'home', to: { reset: true }, look: 'cabinet' },
  // Leaves nothing either: A opens the shell's account panel (auth.phareim.no).
  checkin: { map: 'overworld', to: { panel: 'account' }, look: 'stall' },
  login: { map: 'home', to: { panel: 'account' }, look: 'console' },
  // The NEW LOOK stall on the square: A opens the shell's look panel (the hero's hair, clothes and colours).
  look: { map: 'overworld', to: { panel: 'look' }, look: 'stall' },
  // The viewfinder on the east road: A turns the world to its next view (the shell's `view` panel opens nothing).
  view: { map: 'overworld', to: { panel: 'view' }, look: 'scope' },
  // The KODING KATA stand west of Sleeper News: a stall of its own look that leaves for kata.phareim.no, which
  // shows «Til byen» back here when the address says where the visit came from.
  kata: { map: 'overworld', to: { url: 'https://kata.phareim.no/?from=phareim' }, look: 'stall' },
  // The town library: A Young Lady's Primer (lectern), Carmen's Atlas (spinning magical globe), Dyrewow (open book + tiny animals),
  // Tegneboka (the easel whose sketchbook draws itself).
  primer: { map: 'library', to: { url: LIBRARY_LINKS.primer }, look: 'lectern' },
  carmen: { map: 'library', to: { url: LIBRARY_LINKS.carmen }, look: 'globe' },
  dyrewow: { map: 'library', to: { url: LIBRARY_LINKS.dyrewow }, look: 'booktable' },
  draw: { map: 'library', to: { url: LIBRARY_LINKS.draw }, look: 'easel' },
}

const inp = (o = {}) => ({ move: { x: 0, y: 0 }, a: false, aPress: false, bPress: false, cycle: false, autoFace: false, ...o })

/** Every placed exit: { id, map, x, y, ent }. */
function placedExits() {
  const out = []
  for (const [map, def] of Object.entries(W.maps)) {
    def.rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const ent = def.marks[r[x]]?.ent
        if (ent?.t === 'exit') out.push({ id: ent.id, map, x, y, ent })
      }
    })
  }
  return out
}

// ---- walker ------------------------------------------------------------------------

/**
 * A game plus everything it has said, and a hero that must never get hurt
 * (`step` checks it on every frame; `safe: false` for walks out of town).
 */
function session(world = W, safe = true, opts = {}) {
  const s = P.createGame(world, { seed: 7, ...opts })
  const events = []
  const step = (i = inp(), dt = 1 / 60) => {
    const ev = P.stepGame(world, s, dt, i)
    events.push(...ev)
    if (!safe) return ev
    assert.equal(s.hero.hp, s.hero.maxHp, 'the hero lost health in the town')
    for (const e of ev) assert.ok(!['hurt', 'swing', 'spin', 'died', 'shock'].includes(e.type), `the town emitted ${e.type}`)
    return ev
  }
  return { s, events, step, world }
}

/** Tile path (BFS) over what the hero can stand on, around NPCs; the goal may be a walk-on exit or warp. */
function path(g, tx, ty) {
  const { s, world } = g
  const m = s.map
  const sx = Math.floor(s.hero.x)
  const sy = Math.floor(s.hero.y)
  const npc = new Set(m.npcs.flatMap(n => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([a, b]) => Math.floor(n.y + b) * m.w + Math.floor(n.x + a))))
  const doors = new Set(P.mapInfo(world, m.id).warps.map(w => w.y * m.w + w.x))
  for (const e of m.exits) if (e.walk) doors.add(Math.floor(e.y) * m.w + Math.floor(e.x))
  const key = (x, y) => y * m.w + x
  // Doors and walk-on exits end a walk, so only the goal may be one.
  const ok = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && !P.solidTile(world, m, x, y, 'hero') && !npc.has(key(x, y)) && (!doors.has(key(x, y)) || (x === tx && y === ty))
  const prev = new Map([[key(sx, sy), null]])
  const q = [[sx, sy]]
  while (q.length) {
    const [x, y] = q.shift()
    if (x === tx && y === ty) break
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (!ok(nx, ny) || prev.has(key(nx, ny))) continue
      prev.set(key(nx, ny), [x, y])
      q.push([nx, ny])
    }
  }
  if (!prev.has(key(tx, ty))) return null
  const out = []
  for (let cur = [tx, ty]; cur; cur = prev.get(key(cur[0], cur[1]))) out.unshift(cur)
  return out
}

/** Walk to tile (tx, ty) on the current map. Returns when there, or when the map or mode changes for good (a door, an exit). */
function walkTo(g, tx, ty, budget = 6000) {
  const { s } = g
  const map = s.map.id
  let p = path(g, tx, ty)
  assert.ok(p, `no path in ${map} from ${Math.floor(s.hero.x)},${Math.floor(s.hero.y)} to ${tx},${ty}`)
  let i = 0
  let last = null
  for (let n = 0; n < budget; n++) {
    if (s.mode === 'exit') return
    if (s.mode === 'dialog') { g.step(inp(), 0.5); g.step(inp({ aPress: true, a: true })); continue }
    if (s.mode !== 'play' || s.hero.auto) { g.step(); continue }
    if (s.map.id !== map) return
    const h = s.hero
    if (Math.floor(h.x) === tx && Math.floor(h.y) === ty && Math.hypot(h.x - tx - 0.5, h.y - ty - 0.5) < 0.12) return
    while (i < p.length - 1 && Math.floor(h.x) === p[i][0] && Math.floor(h.y) === p[i][1] && Math.hypot(h.x - p[i][0] - 0.5, h.y - p[i][1] - 0.5) < 0.25) i++
    // Stuck on a wandering NPC: back off from it for a moment, then find a new path.
    if (n % 30 === 0) {
      if (last && Math.hypot(h.x - last.x, h.y - last.y) < 0.05) {
        const npc = s.map.npcs.reduce((a, b) => (Math.hypot(b.x - h.x, b.y - h.y) < Math.hypot(a.x - h.x, a.y - h.y) ? b : a))
        const ax = h.x - npc.x
        const ay = h.y - npc.y
        const al = Math.hypot(ax, ay) || 1
        for (let k = 0; k < 20; k++) g.step(inp({ move: { x: ax / al, y: ay / al } }))
        p = path(g, tx, ty) ?? p
        i = 0
      }
      last = { x: h.x, y: h.y }
    }
    const [gx, gy] = p[Math.min(i, p.length - 1)]
    const dx = gx + 0.5 - h.x
    const dy = gy + 0.5 - h.y
    const d = Math.hypot(dx, dy) || 1
    g.step(inp({ move: { x: dx / d, y: dy / d } }))
    if (n % 90 === 89) { p = path(g, tx, ty) ?? p; i = 0 }
  }
  assert.fail(`walkTo ${tx},${ty} timed out at ${s.hero.x.toFixed(2)},${s.hero.y.toFixed(2)} in ${s.map.id}`)
}

/** Through the door that leads from the current map to `map`. */
function goToMap(g, map) {
  const { s, world } = g
  if (s.map.id === map) return
  // Every inside map hangs off the overworld.
  if (s.map.id !== 'overworld' && map !== 'overworld') goToMap(g, 'overworld')
  const door = P.mapInfo(world, s.map.id).warps.find(w => w.to === map)
  assert.ok(door, `no door from ${s.map.id} to ${map}`)
  walkTo(g, door.x, door.y)
  for (let k = 0; k < 120 && (s.map.id !== map || s.mode !== 'play'); k++) g.step()
  assert.equal(s.map.id, map)
}

/** Press A through a dialog until it closes (the exit fade starts on close). */
function readThrough(g) {
  for (let k = 0; k < 40 && g.s.mode === 'dialog'; k++) { g.step(inp(), 0.5); g.step(inp({ aPress: true, a: true })) }
}

/** From the start, go to exit `id` and use it; returns the `exit` event and the lines read on the way. */
function useExit(id) {
  const spot = placedExits().find(e => e.id === id)
  // The VIP hall's door is roped off until somebody is logged in.
  // The Night Market arcade sits east of the coast road; start at the Night Market continue point so the walk stays
  // inside enemy-free Night Market + hall (its own test verifies full reachability on foot from town start).
  const g = session(
    W,
    true,
    spot.map === 'nightarcade'
      ? { at: { map: 'overworld', entry: 'market' } }
      : { session: spot.map === 'vip' },
  )
  // The forest and lake are combat areas. Walk the real route with the enemies cleared.
  if (spot.map === 'overworld' && spot.x >= 40) g.s.map.enemies.length = 0
  goToMap(g, spot.map)
  const walk = !P.TILE_INFO[g.s.map.tiles[spot.y * g.s.map.w + spot.x]].solid
  let lines = null
  if (walk) {
    walkTo(g, spot.x, spot.y)
  } else {
    walkTo(g, spot.x, spot.y + 1)
    g.s.hero.dir = 'up'
    g.step(inp({ aPress: true, a: true }))
    assert.equal(g.s.mode, 'dialog', `${id}: A should open its lines`)
    lines = g.s.dialog.lines
    readThrough(g)
  }
  for (let k = 0; k < 120 && g.s.mode !== 'exit'; k++) g.step()
  assert.equal(g.s.mode, 'exit', `${id}: never left (mode ${g.s.mode})`)
  const exits = g.events.filter(e => e.type === 'exit')
  assert.equal(exits.length, 1, `${id}: expected one exit event`)
  return { event: exits[0], lines, g }
}

// ---- tests -----------------------------------------------------------------------------

describe('portal world', () => {
  it('validates', () => assert.deepEqual(P.validateWorld(W), []))

  it('starts in the town facing the name, and the town has no enemies', () => {
    const s = P.createGame(W, { seed: 1 })
    assert.equal(s.mode, 'play')
    assert.equal(s.map.id, 'overworld')
    assert.equal(s.area, 'PHAREIM.NO')
    assert.ok(s.hero.x < TOWN_W)
    assert.equal(s.hero.dir, 'up')
    assert.equal(s.dialog, null)
    assert.equal(s.inv.sword, false)
    assert.ok(!s.map.enemies.some(e => e.x < TOWN_W), 'an enemy in the town')
    for (const id of ['arcade', 'home', 'vip', 'library', 'nightarcade']) assert.equal(P.createGame(W, { session: id === 'vip', at: { map: id, entry: 'door' } }).map.enemies.length, 0, `an enemy in ${id}`)
  })

  it('has one cabinet per arcade game plus Adventure\'s, Pizza Rescue\'s, Nova\'s Solo Rescue\'s and Vector Horizon\'s, and Ulrikke\'s four in the VIP hall, each with a pitch that ends on the coin line', () => {
    const cabinets = placedExits().filter(e => e.ent.look === 'cabinet' && (e.map === 'arcade' || e.map === 'vip'))
    assert.deepEqual(cabinets.filter(c => c.map === 'arcade').map(c => c.ent.art).sort(), [...ARCADE_ARTS].sort())
    assert.deepEqual(cabinets.filter(c => c.map === 'vip').map(c => c.ent.art).sort(), [...VIP_ARTS].sort())
    for (const c of cabinets) {
      assert.ok(c.map === 'arcade' || c.map === 'vip')
      assert.deepEqual(c.ent.to, c.ent.art in LINK_CABINETS ? { url: LINK_CABINETS[c.ent.art] } : { theme: c.ent.art })
      assert.ok(c.ent.label, `${c.id} has no label`)
      assert.ok(c.ent.lines.length >= 2 && c.ent.lines.length <= 3, `${c.id} has ${c.ent.lines.length} lines`)
      assert.equal(c.ent.lines.at(-1), 'INSERT COIN?')
      assert.equal(P.mapInfo(W, c.map).base[c.y * P.mapInfo(W, c.map).w + c.x], 'M', `${c.id} is not on a machine tile`)
    }
  })

  it('has a cabinet in the arcade for PIZZA RESCUE that leaves for fighter.phareim.no and is not a theme', () => {
    const spot = placedExits().find(e => e.id === 'pizzarescue')
    assert.ok(spot, 'no Pizza Rescue cabinet')
    assert.equal(spot.map, 'arcade')
    assert.equal(spot.ent.look, 'cabinet')
    assert.equal(spot.ent.label, 'PIZZA RESCUE')
    // A link, not a theme: the target is the address alone, and the registry knows no such id.
    // The address says where the visit came from: the game then shows ARCADE, its way back, on its title and pause panel.
    assert.deepEqual(spot.ent.to, { url: LINK_CABINETS.pizzarescue })
    assert.match(spot.ent.to.url, /[?&]from=phareim(&|$)/)
    assert.ok(!GAMES.includes(spot.ent.art) && !KIDS.includes(spot.ent.art))
    assert.doesNotMatch(readFileSync(new URL('../themes/index.ts', import.meta.url), 'utf8'), /pizzarescue|slopfighter|fighter\.phareim/i, 'Pizza Rescue is in the theme registry')
    // Its own marquee and screen, not the default cabinet's.
    const paint = readFileSync(new URL('../themes/zelda/render/exits.ts', import.meta.url), 'utf8')
    assert.match(paint, /^  pizzarescue: \{/m, 'no cabinet style for Pizza Rescue')
    assert.match(paint, /case 'pizzarescue':/, 'no screen for Pizza Rescue')
    // The pitch opens on the game's full name, names the two buttons and says how to come back; the robot counts the hall's cabinets.
    assert.match(spot.ent.lines[0], /^NOVA & REX: THE PIZZA RESCUE\./)
    assert.match(spot.ent.lines.join(' '), /A PUNCHES, B KICKS/)
    assert.match(spot.ent.lines.join(' '), /PAUSE THERE AND PICK ARCADE/)
    assert.equal(placedExits().filter(e => e.map === 'arcade' && e.ent.look === 'cabinet').length, 15)
    const robot = Object.values(W.maps.arcade.marks).find(m => m.ent.t === 'npc' && m.ent.id === 'robot').ent.talk[0].lines.join(' ')
    assert.match(robot, /FIFTEEN CABINETS/)
    // It stands in nobody's way: every exit in the hall, the vendor's counter, the robot, the sign and the chest can still be walked up to.
    const g = session()
    goToMap(g, 'arcade')
    const m = g.s.map
    const free = (x, y) => !P.solidTile(W, m, x, y, 'hero') && !!path(g, x, y)
    const beside = (x, y) => [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => free(x + dx, y + dy))
    for (const e of placedExits().filter(x => x.map === 'arcade')) {
      const walk = !P.TILE_INFO[m.tiles[e.y * m.w + e.x]].solid
      assert.ok(path(g, e.x, walk ? e.y : e.y + 1), `${e.id} cannot be reached`)
    }
    const vendor = m.npcs.find(n => n.id === 'vendor')
    assert.ok(free(Math.floor(vendor.x), Math.floor(vendor.y) + 2), 'no way to the front of the prize counter')
    const robotAt = m.npcs.find(n => n.id === 'robot')
    assert.ok(beside(Math.floor(robotAt.x), Math.floor(robotAt.y)), 'the robot cannot be reached')
    W.maps.arcade.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if ('$QS'.includes(r[x])) assert.ok(beside(x, y), `${r[x]} at ${x},${y} cannot be reached`) })
    // Using it leaves for the address; coming back stands the hero in front of it.
    const { event } = useExit('pizzarescue')
    assert.deepEqual(event.to, { url: LINK_CABINETS.pizzarescue })
    const back = P.createGame(P.worldStartingAt('arcade', 'pizzarescue'), { seed: 1 })
    assert.deepEqual([back.map.id, Math.floor(back.hero.x), Math.floor(back.hero.y), back.hero.dir], ['arcade', spot.x, spot.y + 1, 'up'])
  })

  it('has a cabinet beside it for SOLO RESCUE, the sequel, that leaves for nova.phareim.no and is not a theme', () => {
    const spot = placedExits().find(e => e.id === 'nova')
    assert.ok(spot, 'no Solo Rescue cabinet')
    assert.equal(spot.map, 'arcade')
    assert.equal(spot.ent.look, 'cabinet')
    assert.equal(spot.ent.label, 'SOLO RESCUE')
    // A link like Pizza Rescue's: the address alone, saying where the visit came from, and no id in the registry.
    assert.deepEqual(spot.ent.to, { url: LINK_CABINETS.nova })
    assert.match(spot.ent.to.url, /[?&]from=phareim(&|$)/)
    assert.ok(!GAMES.includes(spot.ent.art) && !KIDS.includes(spot.ent.art))
    assert.doesNotMatch(readFileSync(new URL('../themes/index.ts', import.meta.url), 'utf8'), /nova\.phareim|solorescue|solo rescue/i, 'Solo Rescue is in the theme registry')
    // Its own marquee and screen, not Pizza Rescue's and not the default cabinet's.
    const paint = readFileSync(new URL('../themes/zelda/render/exits.ts', import.meta.url), 'utf8')
    assert.match(paint, /^  nova: \{/m, 'no cabinet style for Solo Rescue')
    assert.match(paint, /case 'nova':/, 'no screen for Solo Rescue')
    // The pitch opens on the game's name, says whose sequel it is, names the buttons and says how to come back.
    assert.match(spot.ent.lines[0], /^NOVA'S SOLO RESCUE\. THE SEQUEL TO THE PIZZA RESCUE\./)
    assert.match(spot.ent.lines.join(' '), /A PUNCHES, B KICKS/)
    assert.match(spot.ent.lines.join(' '), /PAUSE THERE AND PICK ARCADE/)
    // Using it leaves for the address; coming back stands the hero in front of it.
    const { event } = useExit('nova')
    assert.deepEqual(event.to, { url: LINK_CABINETS.nova })
    const back = P.createGame(P.worldStartingAt('arcade', 'nova'), { seed: 1 })
    assert.deepEqual([back.map.id, Math.floor(back.hero.x), Math.floor(back.hero.y), back.hero.dir], ['arcade', spot.x, spot.y + 1, 'up'])
  })

  it('has a cabinet by the door for VECTOR HORIZON, out of testing, that leaves for space.phareim.no and is not a theme', () => {
    const spot = placedExits().find(e => e.id === 'horizon')
    assert.ok(spot, 'no Vector Horizon cabinet')
    assert.equal(spot.map, 'arcade')
    assert.equal(spot.ent.look, 'cabinet')
    assert.equal(spot.ent.art, 'horizon')
    assert.equal(spot.ent.label, 'VECTOR HORIZON')
    // A link like Solo Rescue's: the address alone, saying where the visit came from, and no id in the registry (the
    // parked theme `space` is another thing).
    assert.deepEqual(spot.ent.to, { url: LINK_CABINETS.horizon })
    assert.match(spot.ent.to.url, /[?&]from=phareim(&|$)/)
    assert.ok(!GAMES.includes(spot.ent.art) && !KIDS.includes(spot.ent.art))
    assert.doesNotMatch(readFileSync(new URL('../themes/index.ts', import.meta.url), 'utf8'), /horizon|space\.phareim/i, 'Vector Horizon is in the theme registry')
    // Its own marquee and screen; the dressing of a machine under test (tape, a TEST card, a cone) came off on
    // 2026-10-30, when the game left testing.
    const paint = readFileSync(new URL('../themes/zelda/render/exits.ts', import.meta.url), 'utf8')
    assert.match(paint, /^CABS\.horizon = \{/m, 'no cabinet style for Vector Horizon')
    assert.match(paint, /case 'horizon':/, 'no screen for Vector Horizon')
    assert.doesNotMatch(paint, /testingCanvas|mini\(g, 'TEST'/, 'the testing dressing is still drawn')
    // The pitch opens on the game's name and says how to come back.
    assert.match(spot.ent.lines[0], /^VECTOR HORIZON\. NOVA & MAX IN SPACE/)
    assert.match(spot.ent.lines.join(' '), /PICK ARCADE THERE TO WALK BACK IN HERE/)
    // Just inside the door, a stool in front, off the door's own column; the robot points it out.
    const rows = W.maps.arcade.rows
    const door = P.createGame(W, { at: { map: 'arcade', entry: 'door' } }).hero
    assert.equal(rows[spot.y + 1][spot.x], 'i', 'no stool in front of it')
    assert.ok(spot.y + 1 === Math.floor(door.y) && Math.abs(spot.x - Math.floor(door.x)) <= 4, 'it does not stand by the door')
    assert.notEqual(spot.x, Math.floor(door.x))
    const robot = Object.values(W.maps.arcade.marks).find(m => m.ent.t === 'npc' && m.ent.id === 'robot').ent.talk[0].lines.join(' ')
    assert.match(robot, /LEFT OF THE DOOR IS VECTOR HORIZON/)
    // Using it leaves for the address; coming back stands the hero in front of it.
    const { event } = useExit('horizon')
    assert.deepEqual(event.to, { url: LINK_CABINETS.horizon })
    const back = P.createGame(P.worldStartingAt('arcade', 'horizon'), { seed: 1 })
    assert.deepEqual([back.map.id, Math.floor(back.hero.x), Math.floor(back.hero.y), back.hero.dir], ['arcade', spot.x, spot.y + 1, 'up'])
  })

  it('has a cabinet for ETENE right of the door, drawn in ink, that leaves for game.phareim.no and is not a theme', () => {
    const spot = placedExits().find(e => e.id === 'etene')
    assert.ok(spot, 'no Etene cabinet')
    assert.equal(spot.map, 'arcade')
    assert.equal(spot.ent.look, 'cabinet')
    assert.equal(spot.ent.art, 'etene')
    assert.equal(spot.ent.label, 'ETENE')
    assert.deepEqual(spot.ent.to, { url: LINK_CABINETS.etene })
    assert.doesNotMatch(readFileSync(new URL('../themes/index.ts', import.meta.url), 'utf8'), /etene|game\.phareim/i, 'Etene is in the theme registry')
    const paint = readFileSync(new URL('../themes/zelda/render/exits.ts', import.meta.url), 'utf8')
    assert.match(paint, /^CABS\.etene = \{/m, 'no cabinet style for Etene')
    assert.match(paint, /case 'etene':/, 'no screen for Etene')
    // The pitch says it needs a sign-in and how to come back.
    assert.match(spot.ent.lines[0], /^ETENE\. A FLIGHT IN DRAWINGS/)
    assert.match(spot.ent.lines.join(' '), /SIGNED-IN READERS/)
    assert.match(spot.ent.lines.join(' '), /PICK BACK TO THE ARCADE/)
    // Vector Horizon's mirror about the door's column, a stool in front.
    const rows = W.maps.arcade.rows
    const door = P.createGame(W, { at: { map: 'arcade', entry: 'door' } }).hero
    const horizon = placedExits().find(e => e.id === 'horizon')
    assert.equal(spot.y, horizon.y)
    assert.equal(spot.x - Math.floor(door.x), Math.floor(door.x) - horizon.x)
    assert.equal(rows[spot.y + 1][spot.x], 'i', 'no stool in front of it')
    const { event } = useExit('etene')
    assert.deepEqual(event.to, { url: LINK_CABINETS.etene })
    const back = P.createGame(P.worldStartingAt('arcade', 'etene'), { seed: 1 })
    assert.deepEqual([back.map.id, Math.floor(back.hero.x), Math.floor(back.hero.y), back.hero.dir], ['arcade', spot.x, spot.y + 1, 'up'])
  })

  it('frames the twenty-two exits (eighteen cabinets + four library stations) that leave the site when installed, by exit id, at the exit\'s own address', () => {
    // docs/games/frame.md: `/?frame=<id>` shows the game inside the page. The table and the town must agree.
    assert.deepEqual(Object.keys(P.FRAMED_GAMES).sort(), Object.keys(FRAMED_LINKS).sort())
    for (const [id, url] of Object.entries(FRAMED_LINKS)) {
      assert.deepEqual(placedExits().find(e => e.id === id)?.ent.to, { url }, `${id} is not an exit for ${url}`)
      assert.equal(P.framedGame(id).url, url)
      assert.ok(P.framedGame(id).name)
    }
    // Nothing else is framed: no address from the URL, no inherited key, none of the other links out.
    for (const no of ['https://example.com', 'jam', 'radio', 'kiosk', 'kata', 'constructor', '__proto__', '', undefined, null, ['adventure']]) {
      assert.equal(P.framedGame(no), null, `${String(no)} is framed`)
    }
    // The shell asks the frame first and only then leaves for the address.
    const shell = readFileSync(new URL('../themes/zelda/Zelda.vue', import.meta.url), 'utf8')
    assert.match(shell, /else if \(enterFrame\(id\)\) return\n\s+else \{ leavingUrl = true; window\.location\.assign\(to\.url\) \}/)
    // Only the three messages a game may send are read.
    for (const type of ['phareim:hello', 'phareim:ready', 'phareim:home']) assert.equal(P.frameMessage({ type }), type)
    for (const no of [{ type: 'phareim:frame' }, { type: 'home' }, 'phareim:home', null, 7]) assert.equal(P.frameMessage(no), null)
    // The frame's house goes on ready and comes back on a later hello; the frame hands on what the games use.
    const frame = readFileSync(new URL('../components/GameFrame.vue', import.meta.url), 'utf8')
    assert.match(frame, /ready\.value = type === FRAME_READY/)
    assert.match(frame, /e\.source !== view\.value\?\.contentWindow \|\| e\.origin !== new URL\(src\.value\)\.origin/)
    for (const word of ['autoplay', 'fullscreen', 'gamepad', 'microphone', 'screen-wake-lock', 'accelerometer', 'gyroscope']) assert.match(frame, new RegExp(`allow="[^"]*\\b${word}\\b`), word)
  })

  it('stands Pizza Rescue, Solo Rescue, Adventure and Night of the Dead Battery on the island straight ahead of the door', () => {
    const ISLAND = ['pizzarescue', 'nova', 'adventure', 'battery']
    const at = id => placedExits().find(e => e.map === 'arcade' && e.id === id)
    const [pizza, nova, adventure, battery] = ISLAND.map(at)
    const door = P.createGame(W, { at: { map: 'arcade', entry: 'door' } }).hero
    // Side by side in that order: Pizza Rescue and its sequel left of the middle, Adventure in the door's own column,
    // Night of the Dead Battery to its right; all nearer the door than any other cabinet.
    assert.deepEqual([pizza.x, nova.x, battery.x], [adventure.x - 2, adventure.x - 1, adventure.x + 1])
    for (const c of [pizza, nova, battery]) assert.equal(c.y, adventure.y)
    assert.equal(adventure.x, Math.floor(door.x))
    assert.equal(door.dir, 'up')
    // Vector Horizon, by the door while it is being tested (2026-10-28), stands outside this rule: off the door's column
    // and the island's line, so the island is still what a visitor walks straight at.
    const others = placedExits().filter(e => e.map === 'arcade' && e.ent.look === 'cabinet' && !ISLAND.includes(e.id) && e.id !== 'horizon' && e.id !== 'etene')
    assert.equal(others.length, 9)
    for (const c of others) assert.ok(c.y < adventure.y, `${c.id} stands nearer the door than the island`)
    // A pillar at each end, a stool in front of each of the four, and nothing but floor between the door and the
    // middle cabinet's stool.
    const rows = W.maps.arcade.rows
    assert.equal(rows[adventure.y][pizza.x - 1] + rows[adventure.y][battery.x + 1], 'II')
    for (const c of [pizza, nova, adventure, battery]) assert.equal(rows[c.y + 1][c.x], 'i', `no stool in front of ${c.id}`)
    for (let y = adventure.y + 1; y < Math.floor(door.y); y++) assert.match(rows[y][adventure.x], /[.,i]/, `row ${y} blocks the way from the door`)
    // The robot's welcome points at them.
    const robot = Object.values(W.maps.arcade.marks).find(m => m.ent.t === 'npc' && m.ent.id === 'robot').ent.talk[0].lines.join(' ')
    assert.match(robot, /THE FOUR IN THE MIDDLE ARE THE LONG ONES: PIZZA RESCUE AND SOLO RESCUE\..*ADVENTURE AND NIGHT OF THE DEAD BATTERY/)
  })

  it('keeps Arcade Hall dialog pixel-font clean and draws every cabinet and board within bounds', async () => {
    const arcade = W.maps.arcade
    for (const m of Object.values(arcade.marks)) {
      const e = m.ent
      const batches = e.t === 'exit' && e.lines ? [e.lines] : e.t === 'sign' ? [e.lines] : e.t === 'npc' ? e.talk.map(b => b.lines) : []
      for (const lines of batches) {
        for (const l of lines) {
          assert.match(l, /^[A-Z0-9ÆØÅ .,!?'":;\-()[\]/#%&+=*·↑↓←→{}\n]*$/, `arcade text uses unsupported glyph: ${l}`)
          if (e.t === 'npc') assert.match(l, new RegExp(`^${e.id.toUpperCase()}: `), `${e.id} line missing speaker prefix: ${l}`)
        }
      }
    }
    // Render every arcade exit through queueExits across live and reduced-motion frames: no errors, Etene stays calm.
    const { createRequire } = await import('node:module')
    const { dirname, join } = await import('node:path')
    const { fileURLToPath } = await import('node:url')
    const esbuild = createRequire(import.meta.url)('esbuild')
    const out = esbuild.buildSync({
      stdin: { contents: `export { queueExits } from './render/exits'`, resolveDir: join(dirname(fileURLToPath(import.meta.url)), '../themes/zelda'), loader: 'ts' },
      bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
    })
    const { queueExits } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
    const s = P.createGame(W, { seed: 1, at: { map: 'arcade', entry: 'door' } })
    const hadDoc = globalThis.document
    const mkCtx = (log) => ({
      fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false,
      fillRect(x, y, w, h) { if (log) log.push(`${this.fillStyle}:${this.globalAlpha}:${x},${y},${w},${h}`) },
      drawImage(_img, x, y) { if (log) log.push(`img:${x},${y}`) },
    })
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => mkCtx(null) }) }
    try {
      const run = (t, reduced) => {
        const log = []
        const items = []
        const lights = []
        const emit = []
        queueExits(mkCtx(log), s.map.exits, 0, 0, 320, 200, t, reduced, items, lights, emit)
        for (const it of items) it.draw()
        return { log, items, lights, emit }
      }
      const a0 = run(0, true)
      const a1 = run(7.5, true)
      assert.equal(a0.items.length, 16, '15 cabinets + Hall of Fame board')
      assert.deepEqual(a0.log, a1.log, 'reduced motion freezes arcade animations across timestamps')
      const live0 = run(0.4, false)
      const live1 = run(2.9, false)
      assert.notDeepEqual(live0.log, live1.log, 'animated arcade screens and board advance over time')
      const etene = s.map.exits.find(e => e.id === 'etene')
      const breakout = s.map.exits.find(e => e.id === 'breakout')
      const maxAlpha = (lights, spot) => Math.max(...lights.filter(l => Math.abs(l.x - spot.x) < 0.01 && Math.abs(l.y - spot.y) < 1.1).map(l => l.a))
      assert.ok(maxAlpha(live0.lights, etene) < maxAlpha(live0.lights, breakout), 'Etene keeps lower warm glow than neon cabinets')
      // Every cabinet and board fillRect stays strictly within its standee silhouette (zero bezel/frame overflow).
      for (const t of [0, 0.7, 2.3, 5.1]) {
        const items = []
        const rects = []
        const ctx = {
          fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false,
          fillRect(x, y, w, h) { rects.push({ x, y, w, h }) },
          drawImage() {},
        }
        queueExits(ctx, s.map.exits, 0, 0, 320, 200, t, false, items, [], [])
        for (const it of items) {
          rects.length = 0
          it.draw()
          const px = Math.round(it.x * 16)
          const bottom = Math.round((it.ay ?? it.y) * 16)
          const [w, h] = it.wall ? [80, 32] : [16, 28]
          const left = px - w / 2
          const top = bottom - h
          for (const rc of rects) {
            assert.ok(rc.x >= left && rc.x + rc.w <= left + w && rc.y >= top && rc.y + rc.h <= bottom + 1,
              `out-of-bounds rect ${JSON.stringify(rc)} for item at (${it.x},${it.y}) bounds [${left},${top},${w},${h}]`)
          }
        }
      }
    } finally {
      globalThis.document = hadDoc
    }
  })

  it('leads everywhere it should, and nowhere else', () => {
    const got = Object.fromEntries(placedExits().map(e => [e.id, { map: e.map, to: e.ent.to, look: e.ent.look }]))
    assert.deepEqual(got, EXPECTED)
    // No email address anywhere, on purpose.
    const text = JSON.stringify(W)
    assert.ok(!/mailto:|@[a-z0-9-]+\.[a-z]/i.test(text), 'the world carries an email address')
  })

  it('frames the front door and at least two buildings on the square, with no neon on the house', () => {
    const s = P.createGame(W, { seed: 1 })
    const def = W.maps.overworld
    const home = P.mapInfo(W, 'overworld').warps.find(w => w.to === 'home')
    assert.ok(home, 'no door to the house')
    assert.ok(!def.decals.some(d => d.text === 'PETTER HAREIM' || d.text === 'PHAREIM.NO'), 'the house still has roof lettering')
    // Building blocks: 4-connected runs of H (door tiles count as wall).
    const seen = new Set()
    const blocks = []
    def.rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        if (seen.has(`${x},${y}`) || !isWall(def, x, y)) continue
        const cells = []
        const stack = [[x, y]]
        seen.add(`${x},${y}`)
        while (stack.length) {
          const [cx, cy] = stack.pop()
          cells.push([cx, cy])
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const k = `${cx + dx},${cy + dy}`
            if (!seen.has(k) && isWall(def, cx + dx, cy + dy)) { seen.add(k); stack.push([cx + dx, cy + dy]) }
          }
        }
        blocks.push(cells)
      }
    })
    assert.ok(blocks.length >= 3, 'house, arcade and newsstand')
    // Paper Theatre 3D framing (matches themes/zelda/render/paper/stage.ts) at
    // 390×844 phone (3×) and 1280×800 desktop (1× and 2×).
    const T = 16
    const halfFov = (34 * Math.PI) / 360
    const tanHalf = Math.tan(halfFov)
    const mapCols = def.rows[0].length
    const mapRows = def.rows.length
    const project = (cssW, cssH, dpr) => {
      const Wpx = Math.round(cssW * dpr), Hpx = Math.round(cssH * dpr)
      let hudScale = Math.max(1, Math.floor(Math.min(Wpx / (13 * T), Hpx / (11 * T))))
      while (Wpx / hudScale > 30 * T) hudScale++
      const scale = Hpx > Wpx && cssW <= 540 ? Math.max(hudScale, Math.floor(Wpx / (9.5 * T))) : hudScale
      const vw = Math.ceil(Wpx / scale), vh = Math.ceil(Hpx / scale)
      const viewTilesH = vh / T, aspect = vw / vh, isPortrait = aspect < 1
      const tanHalfX = tanHalf * aspect
      const classicDist = Math.max(6, (Math.max(6, viewTilesH) * 0.5) / tanHalf)
      const rawDist = isPortrait ? (8.8 * 0.5) / tanHalfX : Math.min((11.3 * 0.5) / tanHalf, (20.8 * 0.5) / tanHalfX)
      const maxScale = isPortrait ? 0.94 : (viewTilesH <= 10.2 ? 0.94 : 0.96)
      const dist = Math.max(6, Math.min(rawDist, classicDist * maxScale))
      const basePitch = (50 * Math.PI) / 180
      const zoomedVertSpan = 2 * dist * tanHalf
      const paperHalfX = (zoomedVertSpan * aspect) * 0.5
      const zoomedHalfZ = (zoomedVertSpan * 0.5) / Math.sin(basePitch)
      const minX = Math.min(mapCols * 0.5, paperHalfX * 0.92)
      const focusX = Math.max(minX, Math.min(Math.max(mapCols * 0.5, mapCols - paperHalfX * 0.92), s.hero.x))
      const minY = Math.min(mapRows * 0.5, zoomedHalfZ * (isPortrait ? 0.72 : 0.88))
      const maxY = Math.max(mapRows * 0.5, mapRows - zoomedHalfZ * (isPortrait ? 0.55 : 0.75))
      const focusZ = Math.max(minY, Math.min(maxY, s.hero.y + (isPortrait ? 1.8 : 0)))
      const t = Math.max(0, Math.min(1, (focusZ - zoomedHalfZ - 0.15) / 2.8))
      const northHorizon = 1 - t * t * (3 - 2 * t)
      const pitch = (Math.max(32, 50 - (isPortrait ? 6 : 13) * northHorizon) * Math.PI) / 180
      const fy = 0.32 + (isPortrait ? 0.42 : 0.68) * northHorizon
      const camY = fy + dist * Math.sin(pitch)
      const camZ = focusZ + dist * Math.cos(pitch)
      return (x, z, y = 0) => {
        const dx = x - focusX, dy = y - camY, dz = z - camZ
        const depth = -(dy * Math.sin(pitch) + dz * Math.cos(pitch))
        const up = dy * Math.cos(pitch) - dz * Math.sin(pitch)
        return depth > 0 && Math.abs(dx / (depth * tanHalfX)) <= 1 + 1e-6 && Math.abs(up / (depth * tanHalf)) <= 1 + 1e-6
      }
    }
    for (const [label, cssW, cssH, dpr] of [['phone', 390, 844, 3], ['desktop 1x', 1280, 800, 1], ['desktop 2x', 1280, 800, 2]]) {
      const visible = project(cssW, cssH, dpr)
      const rectInView = (x, z, w, h, y = 0) =>
        visible(x, z, y) && visible(x + w, z, y) && visible(x, z + h, y) && visible(x + w, z + h, y)
      assert.ok(rectInView(home.x, home.y, 1, 1) && rectInView(home.x, home.y, 1, 1, 1.5), `${label}: the front door is cut off`)
      // A building counts when at least two of its tiles (base or roof) show.
      const shown = blocks.filter(b => b.filter(([x, y]) => rectInView(x, y, 1, 1, 0) || rectInView(x, y, 1, 1, 1.5)).length >= 2)
      assert.ok(shown.length >= 2, `${label}: only ${shown.length} building(s) in view`)
    }
  })

  it('reaches and uses every exit from the start', () => {
    for (const [id, want] of Object.entries(EXPECTED)) {
      if ('reset' in want.to || 'panel' in want.to) continue
      const { event, lines } = useExit(id)
      assert.equal(event.id, id)
      assert.deepEqual(event.to, want.to, `${id} leads to the wrong place`)
      const ent = placedExits().find(e => e.id === id).ent
      if (ent.lines) assert.deepEqual(lines, ent.lines, `${id}: the lines are the confirmation`)
    }
  })

  it('asks YES or NO on the last line of every exit, and backs out without leaving', () => {
    const asking = placedExits().filter(e => e.ent.lines && !('reset' in e.ent.to) && !('panel' in e.ent.to))
    assert.ok(asking.length >= 16, `only ${asking.length} exits with lines`)
    /** Stand at the exit, press A, and type out every line but the last. */
    const open = (e) => {
      const w = P.worldStartingAt(e.map, e.id)
      const s = P.createGame(w, { seed: 1, session: e.map === 'vip' })
      const ev = []
      const step = (i = inp(), dt = 1 / 60) => ev.push(...P.stepGame(w, s, dt, i))
      step(inp({ aPress: true, a: true }))
      assert.equal(s.mode, 'dialog', `${e.id}: A should open its lines`)
      return { s, ev, step }
    }
    const toLast = ({ s, step }) => {
      while (s.dialog.line < s.dialog.lines.length - 1) { step(inp(), 0.5); step(inp({ aPress: true, a: true })) }
      while (s.dialog.chars < s.dialog.lines[s.dialog.line].length) step(inp(), 0.1)
      assert.equal(P.asksToLeave(s.dialog), true)
    }
    const stays = ({ s, ev, step }, why) => {
      for (let k = 0; k < 60; k++) step()
      assert.equal(s.mode, 'play', why)
      assert.ok(!ev.some(x => x.type === 'exit'), why)
      assert.ok(ev.some(x => x.type === 'back'), why)
    }
    for (const e of asking) {
      assert.doesNotMatch(e.ent.lines.at(-1), /PRESS/, `${e.id}: the question still says PRESS`)
      // Nothing asked before the last line.
      const first = open(e)
      assert.equal(P.asksToLeave(first.s.dialog), e.ent.lines.length === 1)
      // B on the first line backs out.
      first.step(inp({ bPress: true }))
      stays(first, `${e.id}: B on the first line`)
      // B on the question backs out.
      const b = open(e); toLast(b); b.step(inp({ bPress: true }))
      stays(b, `${e.id}: B on the question`)
      // Right, then A: NO.
      const no = open(e); toLast(no)
      no.step(inp({ move: { x: 1, y: 0 } }))
      assert.equal(no.s.dialog.choice, 1)
      no.step(); no.step(inp({ aPress: true, a: true }))
      stays(no, `${e.id}: NO`)
      // A tap on the right half: NO.
      const tap = open(e); toLast(tap)
      tap.step(inp({ aPress: true, a: true, tapSide: 1 }))
      stays(tap, `${e.id}: a tap on NO`)
      // Down, down (back to YES), then a tap on the left half: YES leaves.
      const yes = open(e); toLast(yes)
      yes.step(inp({ move: { x: 0, y: 1 } })); yes.step(); yes.step(inp({ move: { x: 0, y: 1 } })); yes.step()
      assert.equal(yes.s.dialog.choice, 0)
      yes.step(inp({ aPress: true, a: true, tapSide: -1 }))
      for (let k = 0; k < 120 && yes.s.mode !== 'exit'; k++) yes.step()
      assert.equal(yes.s.mode, 'exit', `${e.id}: YES should leave`)
    }
    // An arrow still held from walking up does not move the cursor to NO.
    const held = open(asking[0])
    while (held.s.dialog.line < held.s.dialog.lines.length - 1) { held.step(inp({ move: { x: 1, y: 0 } }), 0.5); held.step(inp({ move: { x: 1, y: 0 }, aPress: true, a: true })) }
    while (held.s.dialog.chars < held.s.dialog.lines.at(-1).length) held.step(inp({ move: { x: 1, y: 0 } }), 0.1)
    held.step(inp({ move: { x: 1, y: 0 } }))
    assert.equal(held.s.dialog.choice, 0)
  })

  it('has a NEW GAME machine in Petter\'s house that asks, and leaves nothing, only once there is a quest', () => {
    const spot = placedExits().find(e => e.id === 'newgame')
    assert.equal(P.mapInfo(W, 'home').base[spot.y * P.mapInfo(W, 'home').w + spot.x], 'M')
    const use = (sword) => {
      const g = session()
      goToMap(g, 'home')
      g.s.inv.sword = sword
      walkTo(g, spot.x, spot.y + 1)
      g.s.hero.dir = 'up'
      g.step(inp({ aPress: true, a: true }))
      assert.equal(g.s.mode, 'dialog')
      const lines = g.s.dialog.lines
      readThrough(g)
      for (let k = 0; k < 30; k++) g.step()
      assert.equal(g.s.mode, 'play', 'the machine left the game')
      assert.equal(g.s.map.id, 'home')
      assert.ok(!g.events.some(e => e.type === 'exit'))
      return { lines, asked: g.events.filter(e => e.type === 'startOver').length }
    }
    // Before the blade: nothing to wipe, nothing asked.
    const before = use(false)
    assert.equal(before.asked, 0)
    assert.match(before.lines[0], /NOTHING TO WIPE/)
    // With the blade: its own lines, then the question, once.
    const after = use(true)
    assert.deepEqual(after.lines, spot.ent.lines)
    assert.equal(after.asked, 1)
  })

  it('walks to Check In from spawn and reopens at the counter', () => {
    const g = session()
    const spot = placedExits().find(e => e.id === 'checkin')
    walkTo(g, spot.x, spot.y + 1)
    g.s.hero.dir = 'up'
    g.step(inp({ aPress: true, a: true }))
    assert.deepEqual(g.events.filter(e => e.type === 'panel'), [{ type: 'panel', id: 'checkin', panel: 'account' }])
    const back = P.createGame(W, { at: { map: 'overworld', entry: 'checkin' } })
    assert.deepEqual([Math.floor(back.hero.x), Math.floor(back.hero.y)], [spot.x, spot.y + 1])
  })

  it('has a login console in Petter\'s house: A opens the account panel, and nothing leaves', () => {
    const spot = placedExits().find(e => e.id === 'login')
    const info = P.mapInfo(W, 'home')
    assert.equal(spot.map, 'home')
    assert.equal(info.base[spot.y * info.w + spot.x], 'M', 'the console is not a machine')
    assert.equal(spot.ent.label, 'LOGIN')
    assert.equal(spot.ent.lines, undefined, 'the panel is the console\'s text')
    for (const sword of [false, true]) {
      // Walked to from the plaza, blade or not.
      const g = session()
      g.s.inv.sword = sword
      goToMap(g, 'home')
      walkTo(g, spot.x, spot.y + 1)
      g.s.hero.dir = 'up'
      g.step(inp({ aPress: true, a: true }))
      const opened = g.events.filter(e => e.type === 'panel')
      assert.deepEqual(opened, [{ type: 'panel', id: 'login', panel: 'account' }])
      for (let k = 0; k < 60; k++) g.step()
      assert.equal(g.s.mode, 'play', 'the console left the game')
      assert.equal(g.s.map.id, 'home')
      assert.ok(!g.events.some(e => e.type === 'exit' || e.type === 'startOver'))
      // Pressed again (after the panel closed), it opens again.
      g.step(inp({ aPress: true, a: true }))
      assert.equal(g.events.filter(e => e.type === 'panel').length, 2)
    }
    // Petter mentions it.
    const petter = Object.values(W.maps.home.marks).find(m => m.ent.t === 'npc').ent.talk.find(b => !b.when).lines.join(' ')
    assert.match(petter, /SLEEPER/)
  })

  it('has a newsstand on the coast: A opens the news panel, and nothing leaves', () => {
    const spot = placedExits().find(e => e.id === 'kiosk')
    assert.equal(spot.map, 'overworld')
    assert.equal(spot.ent.label, 'SLEEPER NEWS')
    assert.equal(spot.ent.lines, undefined, 'the panel is the stand\'s text')
    for (const sword of [false, true]) {
      const g = session()
      g.s.inv.sword = sword
      walkTo(g, spot.x, spot.y + 1)
      g.s.hero.dir = 'up'
      g.step(inp({ aPress: true, a: true }))
      assert.deepEqual(g.events.filter(e => e.type === 'panel'), [{ type: 'panel', id: 'kiosk', panel: 'news' }])
      for (let k = 0; k < 60; k++) g.step()
      assert.equal(g.s.mode, 'play', 'the stand left the game')
      assert.equal(g.s.map.id, 'overworld')
      assert.ok(!g.events.some(e => e.type === 'exit' || e.type === 'startOver'))
    }
    // The roof carries the feed's wordmark, no wider than the building's three tiles; the signpost names the stand;
    // and coming back to the stand is a registered spot.
    const neon = W.maps.overworld.decals.find(d => d.text === 'SLEEPER_')
    assert.ok(neon, 'the stand\'s neon is gone')
    assert.equal(neon.x, spot.x + 0.5, 'the neon is not centred over the counter')
    assert.ok(!W.maps.overworld.decals.some(d => d.text === 'PHAREIM.MD'), 'the old neon is still up')
    const signs = Object.values(W.maps.overworld.marks).filter(m => m.ent.t === 'sign').map(m => m.ent.lines.join(' '))
    assert.ok(signs.some(l => /← SLEEPER NEWS/.test(l)), 'the signpost does not name the stand')
    assert.ok(!signs.some(l => /PHAREIM\.MD/.test(l)), 'a sign still points to PHAREIM.MD')
    assert.equal(P.worldStartingAt('overworld', 'kiosk').start.map, 'overworld')
  })

  it('has a NEW LOOK stall above the beach: A opens the look panel, and nothing leaves', () => {
    const spot = placedExits().find(e => e.id === 'look')
    const info = P.mapInfo(W, 'overworld')
    assert.equal(spot.map, 'overworld')
    assert.ok(spot.x === 31 && spot.y === 24, `the stall stands at (${spot.x},${spot.y})`)
    assert.equal(info.base[spot.y * info.w + spot.x], 'Z', 'the stall is its own sprite on a blocked tile')
    assert.equal(spot.ent.label, 'NEW LOOK')
    assert.equal(spot.ent.lines, undefined, 'the panel is the stall\'s text')
    for (const sword of [false, true]) {
      const g = session()
      g.s.inv.sword = sword
      walkTo(g, spot.x, spot.y + 1)
      g.s.hero.dir = 'up'
      g.step(inp({ aPress: true, a: true }))
      assert.deepEqual(g.events.filter(e => e.type === 'panel'), [{ type: 'panel', id: 'look', panel: 'look' }])
      for (let k = 0; k < 60; k++) g.step()
      assert.equal(g.s.mode, 'play', 'the stall left the game')
      assert.equal(g.s.map.id, 'overworld')
      assert.ok(!g.events.some(e => e.type === 'exit' || e.type === 'startOver'))
    }
    // The sign that stood by the hut's door still points to the real hut, and the signpost names the stall.
    const signs = Object.values(W.maps.overworld.marks).filter(m => m.ent.t === 'sign').map(m => m.ent.lines.join(' '))
    assert.ok(signs.some(l => /KEEPER'S HUT: EAST, THEN SOUTH/.test(l)), 'the sign to the Keeper\'s hut is gone')
    assert.ok(signs.some(l => /↓ [^.]*NEW LOOK/.test(l)), 'the signpost does not name the stall')
  })

  it('has a viewfinder on the east road: A asks the shell for the next view, and nothing leaves', () => {
    const spot = placedExits().find(e => e.id === 'view')
    assert.equal(spot.map, 'overworld')
    assert.ok(spot.x === 37 && spot.y === 14, `the viewfinder stands at (${spot.x},${spot.y})`)
    assert.equal(spot.ent.label, 'TAPE POST')
    assert.equal(spot.ent.lines, undefined, 'the view strip is the viewfinder\'s text')
    for (const sword of [false, true]) {
      const g = session()
      g.s.inv.sword = sword
      walkTo(g, spot.x, spot.y + 1)
      g.s.hero.dir = 'up'
      g.step(inp({ aPress: true, a: true }))
      assert.deepEqual(g.events.filter(e => e.type === 'panel'), [{ type: 'panel', id: 'view', panel: 'view' }])
      for (let k = 0; k < 60; k++) g.step()
      assert.equal(g.s.mode, 'play', 'the viewfinder left the game')
      assert.ok(!g.events.some(e => e.type === 'exit' || e.type === 'startOver'))
    }
  })

  it('has a KODING KATA stand west of Sleeper News that asks before it leaves for kata.phareim.no, and comes back to it', () => {
    const spot = placedExits().find(e => e.id === 'kata')
    const info = P.mapInfo(W, 'overworld')
    assert.equal(spot.map, 'overworld')
    const news = placedExits().find(e => e.id === 'kiosk')
    assert.deepEqual([spot.x, spot.y], [news.x - 5, news.y])
    assert.equal(info.base[spot.y * info.w + spot.x], 'Z', 'the stand is its own sprite on a blocked tile')
    // Its piles of old computers stand on blocked tiles either side; the hero uses it from the open tile below.
    for (const dx of [-2, -1, 1, 2]) assert.equal(info.base[spot.y * info.w + spot.x + dx], 'Z', `nothing blocks (${spot.x + dx},${spot.y})`)
    assert.equal(P.TILE_INFO[info.base[(spot.y + 1) * info.w + spot.x]].solid, false, 'the tile in front of the desk is blocked')
    assert.equal(spot.ent.label, 'KODING KATA')
    assert.equal(spot.ent.art, 'kata')
    assert.equal(spot.ent.side, 'down')
    assert.match(spot.ent.lines.at(-1), /\?$/)
    assert.match(spot.ent.lines.join(' '), /JAVASCRIPT/)
    assert.match(spot.ent.lines.join(' '), /NORWEGIAN/, 'the lines do not say the tasks are in Norwegian')
    const signs = Object.values(W.maps.overworld.marks).filter(m => m.ent.t === 'sign').map(m => m.ent.lines.join(' '))
    assert.ok(signs.some(l => /↓ KODING KATA, SLEEPER NEWS/.test(l)), 'the signpost does not name the stand')
    // Back from kata.phareim.no, portal.return stands the hero in front of the desk, facing it.
    const back = P.worldStartingAt('overworld', 'kata')
    assert.equal(back.start.map, 'overworld')
    const s = P.createGame(back, { seed: 1 })
    assert.deepEqual([Math.floor(s.hero.x), Math.floor(s.hero.y), s.hero.dir], [spot.x, spot.y + 1, 'up'])
  })

  it('coming back stands you in front of the exit you used', () => {
    for (const e of placedExits()) {
      const w = P.worldStartingAt(e.map, e.id)
      assert.ok(w, `${e.id}: no way back`)
      const s = P.createGame(w, { seed: 1, session: e.map === 'vip' })
      assert.equal(s.map.id, e.map)
      assert.equal(s.mode, 'play')
      // One tile below it (every exit here opens to the south), and not on another exit or door.
      assert.equal(Math.floor(s.hero.x), e.x, `${e.id}: x`)
      assert.equal(Math.floor(s.hero.y), e.y + 1, `${e.id}: y`)
      const walk = !P.TILE_INFO[s.map.tiles[e.y * s.map.w + e.x]].solid
      assert.equal(s.hero.dir, walk ? 'down' : 'up', `${e.id}: facing`)
      // A few idle frames later nothing has fired.
      const ev = []
      for (let k = 0; k < 30; k++) ev.push(...P.stepGame(w, s, 1 / 60, inp()))
      assert.equal(s.mode, 'play')
      assert.ok(!ev.some(x => x.type === 'exit'))
    }
    assert.equal(P.worldStartingAt('plaza', 'start'), null) // the town's old map id, from before 2026-09-24
    assert.equal(P.worldStartingAt('nowhere', 'galaga'), null)
    assert.equal(P.worldStartingAt('arcade', 'nope'), null)
    assert.equal(P.worldStartingAt('arcade', '__proto__'), null)
    assert.equal(P.worldStartingAt(42, 'galaga'), null)
  })

  it('has a quiet beach east of the pier: the DJ building it live leads to Jam, the one with the records to the radio', () => {
    const def = W.maps.overworld
    const s = P.createGame(W, { seed: 1 })
    const tile = (x, y) => s.map.tiles[y * s.map.w + x]
    const booths = placedExits().filter(e => e.ent.look === 'booth')
    assert.deepEqual(booths.map(b => [b.id, b.ent.art, b.ent.label]).sort(), [['jam', 'mixer', 'JAM'], ['radio', 'records', 'RADIO']])
    assert.ok(booths.find(b => b.id === 'jam').x < booths.find(b => b.id === 'radio').x, 'Jam is the left booth')
    for (const b of booths) {
      assert.equal(b.map, 'overworld')
      assert.ok(b.x < TOWN_W, `${b.id} is outside the town`)
      // Speakers left and right, the DJ's spot behind: all blocked. Sand in front, open to stand on.
      for (const [dx, dy] of [[-1, 0], [1, 0], [-1, -1], [0, -1], [1, -1]]) assert.equal(tile(b.x + dx, b.y + dy), 'Z', `${b.id}: ${dx},${dy} is not blocked`)
      assert.equal(tile(b.x, b.y + 1), '-', `${b.id}: no sand in front`)
      assert.ok(!P.TILE_INFO[tile(b.x, b.y + 1)].solid)
      assert.ok(!s.map.npcs.some(n => Math.floor(n.x) === b.x && Math.floor(n.y) === b.y + 1), `${b.id}: someone stands in front`)
      assert.ok(b.ent.lines.at(-1).endsWith('?'))
    }
    assert.equal(booths.find(b => b.id === 'radio').ent.lines.at(-1), 'TUNE IN?')
    // On the beach: sand behind the DJ, the sea a few steps in front.
    for (const b of booths) {
      assert.equal(tile(b.x, b.y - 2), '-', `${b.id}: no sand behind the DJ`)
      assert.ok([2, 3, 4, 5].some(d => tile(b.x, b.y + d) === '~'), `${b.id}: the sea is not in front`)
    }
    // The people on the sand, around a fire, none of them wandering off; one of them smoking.
    const crowd = s.map.npcs.filter(n => ['hippie', 'smoker', 'guitar', 'sleeper', 'twirler', 'bonfire'].includes(n.look))
    assert.ok(crowd.length >= 6, `only ${crowd.length} on the beach`)
    for (const n of crowd) {
      assert.equal(tile(Math.floor(n.x), Math.floor(n.y)), '-', `${n.id} is not on the sand`)
      assert.ok(!n.wander, `${n.id} wanders`)
    }
    assert.deepEqual(['bonfire', 'smoker', 'guitar', 'sleeper'].filter(l => !crowd.some(n => n.look === l)), [])
    // Only east of the pier: the west side is still the old shore and the sea.
    const pier = def.rows[36].indexOf('=')
    for (let y = 28; y < 34; y++) for (let x = 2; x < pier; x++) assert.notEqual(tile(x, y), '-', `sand west of the pier at ${x},${y}`)
    for (const b of booths) assert.ok(b.x > pier, `${b.id} is west of the pier`)
    // The radio studio is gone: no RADIO sign on a roof.
    assert.ok(!def.decals.some(d => d.text === 'RADIO'))
  })

  it('plays the party on the sand and the town again on the road', () => {
    const g = session()
    const jam = placedExits().find(e => e.id === 'jam')
    walkTo(g, jam.x, jam.y + 1)
    const onSand = g.events.filter(e => e.type === 'area').at(-1)
    assert.deepEqual([onSand.name, onSand.track], ['THE BEACH', 'beach'])
    walkTo(g, jam.x, jam.y - 4)
    const back = g.events.filter(e => e.type === 'area').at(-1)
    assert.deepEqual([back.name, back.track], ['PHAREIM.NO', 'village'])
    // Coming back from Jam or the radio starts the party track at once.
    for (const id of ['jam', 'radio']) assert.equal(P.createGame(P.worldStartingAt('overworld', id), { seed: 1 }).area, 'THE BEACH', id)
  })

  it('talks: the kid explains, Petter introduces himself', () => {
    const s0 = P.createGame(W, { seed: 1 })
    const talk = (map, id) => {
      const t = Object.values(W.maps[map].marks).find(m => m.ent.t === 'npc' && m.ent.id === id).ent.talk
      return t.find(b => P.condMet(s0, W, b.when, -1)).lines.join(' ')
    }
    assert.match(talk('overworld', 'townkid'), /PRESS \{A\}/)
    const petter = talk('home', 'petter')
    assert.match(petter, /FATHER, HUSBAND, GEEK, ASPIRING GOOD GUY\./)
    assert.match(petter, /HELP FOLKS\. WRITE CODE\. BUILD THINGS\./)
    assert.equal(Object.values(W.maps.home.marks).find(m => m.ent.t === 'npc').ent.look, 'petter')
  })

  it('has a cozy library beside Petter\'s house with Primer, Carmen\'s Atlas globe, Dyrewow animal book table and the magic sketchbook', () => {
    const door = P.mapInfo(W, 'overworld').warps.find(w => w.to === 'library')
    assert.ok(door, 'no door to the library')
    assert.ok(door.x < TOWN_W, 'library is outside the town')
    assert.ok(!W.maps.overworld.decals.some(d => d.text === 'LIBRARY'), 'the library still has roof lettering')
    const def = W.maps.library
    assert.equal(def.ambient, 'library')
    // Bookshelves, sofas and patterned rugs for a cozy library vibe.
    const flat = def.rows.join('')
    assert.ok((flat.match(/\[/g) ?? []).length >= 6, 'too few bookshelves')
    assert.ok((flat.match(/\(/g) ?? []).length >= 6, 'too few sofas')
    assert.ok((flat.match(/f/g) ?? []).length >= 9, 'too few rugs')
    // All four stations live in the library, lead to their URLs, and stand in open floor.
    const g = session()
    goToMap(g, 'library')
    assert.equal(g.s.map.id, 'library')
    const m = g.s.map
    for (const [id, look, url] of [
      ['primer', 'lectern', LIBRARY_LINKS.primer],
      ['carmen', 'globe', LIBRARY_LINKS.carmen],
      ['dyrewow', 'booktable', LIBRARY_LINKS.dyrewow],
      ['draw', 'easel', LIBRARY_LINKS.draw],
    ]) {
      const spot = placedExits().find(e => e.id === id)
      assert.ok(spot, `missing library exit ${id}`)
      assert.equal(spot.map, 'library')
      assert.equal(spot.ent.look, look)
      assert.deepEqual(spot.ent.to, { url })
      assert.ok(path(g, spot.x, spot.y + 1), `${id} cannot be walked up to`)
      const back = P.createGame(P.worldStartingAt('library', id), { seed: 1 })
      assert.deepEqual([back.map.id, Math.floor(back.hero.x), Math.floor(back.hero.y), back.hero.dir], ['library', spot.x, spot.y + 1, 'up'])
    }
    // The Dyrewow table spans a 3×2 blocked footprint around its front-center exit.
    const dyre = placedExits().find(e => e.id === 'dyrewow')
    for (const dy of [-1, 0]) for (const dx of [-1, 0, 1]) {
      assert.equal(m.tiles[(dyre.y + dy) * m.w + (dyre.x + dx)], 'Z', `table tile (${dx},${dy}) is not solid`)
    }
    // Walking back out through the door lands in front of the library in town.
    goToMap(g, 'overworld')
    assert.equal(Math.floor(g.s.hero.x), door.x)
    assert.equal(Math.floor(g.s.hero.y), door.y + 1)
  })
})

describe('the VIP hall', () => {
  const def = () => W.maps.overworld
  const ropeTiles = (s) => { const out = []; s.map.tiles.forEach((t, i) => { if (t === '¤') out.push([i % s.map.w, Math.floor(i / s.map.w)]) }); return out }
  const door = () => P.mapInfo(W, 'overworld').warps.find(w => w.to === 'vip')
  /** Press A facing the guard from the tile below them; returns the events once the lines are read. */
  const talkToGuard = (g) => {
    const guard = g.s.map.npcs.find(n => n.id === 'vipguard')
    walkTo(g, Math.floor(guard.x), Math.floor(guard.y) + 1)
    g.s.hero.dir = 'up'
    g.step(inp({ aPress: true, a: true }))
    assert.equal(g.s.mode, 'dialog', 'A should open the guard\'s lines')
    const lines = g.s.dialog.lines
    const before = g.events.length
    readThrough(g)
    for (let k = 0; k < 10; k++) g.step()
    return { lines, events: g.events.slice(before) }
  }

  it('stands next to the arcade, with its door, a rope across it and a guard beside the rope', () => {
    const d = door()
    assert.ok(d, 'no door to the VIP hall')
    const info = P.mapInfo(W, 'overworld')
    const arcade = info.warps.find(w => w.to === 'arcade')
    assert.ok(Math.abs(d.x - arcade.x) < 8 && d.y < arcade.y && arcade.y - d.y < 12, 'the VIP door is not by the arcade')
    assert.ok(def().decals.some(x => x.text === 'VIP'), 'no VIP sign on the roof')
    const s = P.createGame(W, { seed: 1 })
    const rope = ropeTiles(s)
    assert.ok(rope.length >= 3, 'the rope is too short')
    assert.ok(rope.every(([x, y]) => y === d.y + 1), 'the rope is not in one row in front of the door')
    assert.ok(rope.some(([x]) => x === d.x), 'the rope does not cover the door')
    const guard = s.map.npcs.find(n => n.id === 'vipguard')
    assert.equal(guard.look, 'guard')
    assert.ok(!guard.wander)
    assert.equal(Math.floor(guard.y), d.y + 1, 'the guard is not beside the rope')
    assert.ok(rope.some(([x]) => Math.abs(x - Math.floor(guard.x)) === 1), 'the guard is not next to the rope')
    for (const [x, y] of rope) assert.equal(P.TILE_INFO[s.map.tiles[y * s.map.w + x]].solid, true)
  })

  it('leaves room to walk past the rope and returns players to the pavement outside the arcade', () => {
    const g = session()
    const vip = door()
    const arcade = P.mapInfo(W, 'overworld').warps.find(w => w.to === 'arcade')
    for (let y = vip.y + 2; y <= vip.y + 5; y++) {
      for (let x = vip.x - 1; x <= arcade.x; x++) {
        assert.ok(!P.solidTile(W, g.s.map, x, y, 'hero'), `blocked approach at ${x},${y}`)
      }
    }
    walkTo(g, vip.x, vip.y + 2)
    goToMap(g, 'arcade')
    goToMap(g, 'overworld')
    assert.deepEqual([Math.floor(g.s.hero.x), Math.floor(g.s.hero.y)], [arcade.x, arcade.y + 1])
  })

  it('is closed to a visitor who is not logged in: the rope holds and the guard asks for the login', () => {
    const g = session()
    const d = door()
    assert.equal(g.s.session, false)
    assert.equal(path(g, d.x, d.y), null, 'a way to the door past the rope')
    const { lines, events } = talkToGuard(g)
    assert.match(lines.join(' '), /LOG IN/)
    const panel = events.filter(e => e.type === 'panel')
    assert.equal(panel.length, 1, 'the guard should open the login panel')
    assert.deepEqual([panel[0].id, panel[0].panel], ['vipguard', 'account'])
    assert.equal(g.s.mode, 'play', 'the panel leaves the hero standing')
    assert.ok(!events.some(e => e.type === 'exit' || e.type === 'warp'))
    // Coming back from the auth page stands the hero in front of the guard.
    const back = P.worldStartingAt('overworld', 'vipguard')
    assert.ok(back)
    const h = P.createGame(back, { seed: 1 }).hero
    assert.equal(Math.floor(h.x), Math.floor(g.s.map.npcs.find(n => n.id === 'vipguard').x))
    assert.equal(Math.floor(h.y), Math.floor(g.s.map.npcs.find(n => n.id === 'vipguard').y) + 1)
  })

  it('is open to a visitor who is logged in: no rope, a guard who does nothing, and the kids\' cabinets inside', () => {
    const g = session(W, true, { session: true })
    const d = door()
    assert.equal(ropeTiles(g.s).length, 0, 'the rope is still up')
    const { lines, events } = talkToGuard(g)
    assert.doesNotMatch(lines.join(' '), /LOG IN/)
    assert.ok(!events.some(e => e.type === 'panel' || e.type === 'exit'), 'the guard did something')
    assert.equal(g.s.hero.hp, g.s.hero.maxHp)
    goToMap(g, 'vip')
    assert.equal(g.s.map.id, 'vip')
    const cabs = g.s.map.exits.filter(e => e.look === 'cabinet').map(e => e.art).sort()
    assert.deepEqual(cabs, [...VIP_ARTS].sort())
    // Back out through the door lands in front of the building, not on the rope's row.
    goToMap(g, 'overworld')
    assert.equal(Math.floor(g.s.hero.x), d.x)
    assert.ok(g.s.hero.y > d.y + 1)
  })

  it('follows the login live: the rope drops when the shell says so and rises again on logout', () => {
    const g = session()
    const rope = ropeTiles(g.s)
    const v0 = g.s.map.version
    P.setSession(W, g.s, true)
    assert.equal(g.s.session, true)
    assert.equal(ropeTiles(g.s).length, 0)
    assert.ok(g.s.map.version > v0, 'the tile layer is not told to repaint')
    const d = door()
    assert.ok(path(g, d.x, d.y), 'no way to the door once the rope is down')
    P.setSession(W, g.s, true) // no change, no repaint
    const v1 = g.s.map.version
    P.setSession(W, g.s, true)
    assert.equal(g.s.map.version, v1)
    P.setSession(W, g.s, false)
    assert.deepEqual(ropeTiles(g.s), rope)
    // Maps load with the current answer: signed in inside the hall, out again, then back to the town.
    const h = session(W, true, { session: true })
    goToMap(h, 'vip')
    P.setSession(W, h.s, false)
    goToMap(h, 'overworld')
    assert.deepEqual(ropeTiles(h.s), rope)
  })

  it('rejects a stale VIP cabinet return without family access', () => {
    const at = { map: 'vip', entry: 'door' }
    assert.equal(P.createGame(W, { at }).map.id, 'overworld')
    assert.equal(P.createGame(W, { at, session: true }).map.id, 'vip')
  })

  it('never puts the login into a save', () => {
    const g = session(W, true, { session: true })
    g.s.inv.sword = true
    const save = P.toSave(g.s)
    assert.ok(save.flags.every(f => !/session|vip/.test(f)), 'the login is in the save')
    assert.equal(P.createGame(W, { save }).session, false)
  })

  it('leaves the hero where they stand when the rope goes back up under them', () => {
    const g = session(W, true, { session: true })
    const d = door()
    g.s.hero.x = d.x + 0.5
    g.s.hero.y = d.y + 1.5
    P.setSession(W, g.s, false)
    const i = (d.y + 1) * g.s.map.w + d.x
    assert.notEqual(g.s.map.tiles[i], '¤', 'the rope closed on the hero')
  })

  it('has a bar: a bartender behind the counter who talks and serves, on a shelf of bottles, in a dim room', () => {
    const g = session(W, true, { session: true })
    goToMap(g, 'vip')
    const def = P.mapInfo(W, 'vip').def
    assert.ok(def.ambient, 'the hall is as bright as daylight')
    assert.ok(def.props.some(p => p.kind === 'discoball'), 'no mirror ball')
    const bt = g.s.map.npcs.find(n => n.id === 'bartender')
    assert.ok(bt, 'no bartender')
    assert.equal(bt.look, 'barmaid')
    const m = g.s.map
    assert.equal(m.tiles[(Math.floor(bt.y) + 1) * m.w + Math.floor(bt.x)], 'n', 'no counter in front of her')
    assert.equal(m.tiles[(Math.floor(bt.y) - 1) * m.w + Math.floor(bt.x)], 'q', 'no shelf behind her')
    walkTo(g, Math.floor(bt.x), Math.floor(bt.y) + 2)
    g.s.hero.dir = 'up'
    g.step(inp({ aPress: true, a: true }))
    assert.equal(g.s.mode, 'dialog', 'she does not talk across the bar')
    assert.match(g.s.dialog.lines.join(' '), /BARTENDER/)
    assert.match(g.s.dialog.lines.join(' '), /ON THE HOUSE/)
  })
})

describe('the Night Market arcade', () => {
  const NIGHT_ISLAND = ['vestland', 'metroid', 'c64', 'drive', 'war']
  const NIGHT_BACK = ['fantasy', 'legacy', 'carmen3d', 'ganymede', 'terraform', 'blue']

  it('stands across from the Night Market Shop with an ARCADE II sign, clear gate-spore entry, and zero-lock reachability from town', () => {
    const door = P.mapInfo(W, 'overworld').warps.find(w => w.to === 'nightarcade')
    assert.ok(door, 'no door to nightarcade')
    assert.ok(door.x >= 108 && door.x < 132 && door.y >= 0 && door.y < 20, `door at (${door.x},${door.y}) is outside Night Market`)
    const decal = W.maps.overworld.decals.find(d => d.text === 'ARCADE II')
    assert.ok(decal, 'no ARCADE II roof decal')
    assert.equal(decal.x, door.x + 0.5, 'ARCADE II decal is not centered over the door')
    // Legacy save continue point `gate-spore` at (121.5, 2.5) stays completely clear of the building wall.
    const gs = P.createGame(W, { seed: 1, at: { map: 'overworld', entry: 'gate-spore' } })
    assert.ok(!P.circleBlocked(W, gs.map, gs.hero.x, gs.hero.y, 0.34), 'gate-spore is blocked')
    // The Night Market sign celebrates the reopened arcade.
    const signN = W.maps.overworld.marks.N.ent.lines.join(' ')
    assert.match(signN, /ARCADE II/)
    // Reachable on foot from town plaza start with zero items/locks (crossing Home Glade & Crossroads).
    const s = P.createGame(W, { seed: 1 })
    const m = s.map
    const key = (x, y) => y * m.w + x
    const seen = new Set([key(Math.floor(s.hero.x), Math.floor(s.hero.y))])
    const q = [[Math.floor(s.hero.x), Math.floor(s.hero.y)]]
    while (q.length) {
      const [x, y] = q.shift()
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue
        const k = key(nx, ny)
        if (seen.has(k) || P.solidTile(W, m, nx, ny, 'hero')) continue
        seen.add(k)
        q.push([nx, ny])
      }
    }
    const chef = placedExits().find(e => e.id === 'middag')
    assert.deepEqual([chef.x, chef.y], [73, 6])
    assert.ok(seen.has(key(73, 7)), 'Middag counter reachable from town without equipment')
    for (let y = 4; y <= 6; y++) for (let x = 71; x <= 75; x++) {
      assert.ok(P.solidTile(W, m, x, y, 'hero'), `can walk through the kitchen at ${x},${y}`)
    }
    for (const [x, y] of [[89, 9], [74, 16], [99, 16]]) {
      assert.ok(seen.has(key(x, y)), `Whisper Woods clearing ${x},${y} reachable without a map change or equipment`)
    }
    assert.ok(seen.has(key(door.x, door.y)), 'Night Market Arcade door is not reachable on foot from town start with zero locks')
  })

  it('houses eleven cabinets (five headliners on the island, six on the back wall), Keeper Miko behind the counter, and portal.return spots', () => {
    const def = W.maps.nightarcade
    assert.equal(def.ambient, 'dim')
    const cabinets = placedExits().filter(e => e.map === 'nightarcade' && e.ent.look === 'cabinet')
    assert.deepEqual(cabinets.map(c => c.id).sort(), Object.keys(NIGHT_ARCADE_LINKS).sort())
    const door = P.createGame(W, { at: { map: 'nightarcade', entry: 'door' } }).hero
    const c64 = cabinets.find(c => c.id === 'c64')
    assert.equal(c64.x, Math.floor(door.x), 'Commodore 64 stands in the door column')
    for (const id of NIGHT_ISLAND) assert.equal(cabinets.find(c => c.id === id).y, c64.y, `${id} not on the island row`)
    for (const id of NIGHT_BACK) assert.ok(cabinets.find(c => c.id === id).y < c64.y, `${id} not on the back wall`)
    // Every cabinet sits on an M tile with a bar stool `i` directly in front, ends on INSERT COIN?, and restores cleanly on portal.return.
    for (const c of cabinets) {
      assert.deepEqual(c.ent.to, { url: NIGHT_ARCADE_LINKS[c.id] })
      assert.equal(P.mapInfo(W, 'nightarcade').base[c.y * P.mapInfo(W, 'nightarcade').w + c.x], 'M', `${c.id} not on M tile`)
      assert.equal(def.rows[c.y + 1][c.x], 'i', `no stool in front of ${c.id}`)
      assert.ok(c.ent.label, `${c.id} has no label`)
      assert.ok(c.ent.lines.length >= 2 && c.ent.lines.length <= 3, `${c.id} has ${c.ent.lines.length} lines`)
      assert.equal(c.ent.lines.at(-1), 'INSERT COIN?')
      const back = P.createGame(P.worldStartingAt('nightarcade', c.id), { seed: 1 })
      assert.deepEqual([back.map.id, Math.floor(back.hero.x), Math.floor(back.hero.y), back.hero.dir], ['nightarcade', c.x, c.y + 1, 'up'])
    }
    // All eleven Night Market Arcade II cabinets carry ?from=phareim and are registered in FRAMED_GAMES.
    for (const [id, url] of Object.entries(NIGHT_ARCADE_LINKS)) {
      assert.match(url, /[?&]from=phareim(&|$)/, `${id} missing ?from=phareim`)
      assert.equal(P.framedGame(id)?.url, url, `${id} missing or mismatched in FRAMED_GAMES`)
    }
    // Walk inside from Night Market, talk to Keeper Miko across the counter, and walk back outside.
    const g = session(W, true, { at: { map: 'overworld', entry: 'market' } })
    goToMap(g, 'nightarcade')
    assert.equal(g.s.map.id, 'nightarcade')
    const m = g.s.map
    const miko = m.npcs.find(n => n.id === 'miko')
    assert.ok(miko, 'no Keeper Miko NPC')
    assert.equal(miko.look, 'vendor')
    assert.equal(m.tiles[(Math.floor(miko.y) + 1) * m.w + Math.floor(miko.x)], 'n', 'no counter in front of Miko')
    walkTo(g, Math.floor(miko.x), Math.floor(miko.y) + 2)
    g.s.hero.dir = 'up'
    g.step(inp({ aPress: true, a: true }))
    assert.equal(g.s.mode, 'dialog', 'Miko does not talk across the counter')
    assert.match(g.s.dialog.lines.join(' '), /MIKO: WELCOME TO ARCADE II!/)
    readThrough(g)
    goToMap(g, 'overworld')
    const outDoor = P.mapInfo(W, 'overworld').warps.find(w => w.to === 'nightarcade')
    assert.equal(Math.floor(g.s.hero.x), outDoor.x)
    assert.equal(Math.floor(g.s.hero.y), outDoor.y + 1)
  })

  it('keeps Night Market Arcade dialog pixel-font clean (<= 3 rows at 180px) and renders all 11 bespoke cabinets cleanly within bounds', async () => {
    const { createRequire } = await import('node:module')
    const { dirname, join } = await import('node:path')
    const { fileURLToPath } = await import('node:url')
    const esbuild = createRequire(import.meta.url)('esbuild')
    const out = esbuild.buildSync({
      stdin: {
        contents: `export { queueExits } from './render/exits'; export { wrapText } from '../base/pixel/font'; export { subst, TOUCH_KEYS } from './keys'`,
        resolveDir: join(dirname(fileURLToPath(import.meta.url)), '../themes/zelda'),
        loader: 'ts',
      },
      bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'error',
    })
    const { queueExits, wrapText, subst, TOUCH_KEYS } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
    const hall = W.maps.nightarcade
    for (const m of Object.values(hall.marks)) {
      const e = m.ent
      const batches = e.t === 'exit' && e.lines ? [e.lines] : e.t === 'sign' ? [e.lines] : e.t === 'npc' ? e.talk.map(b => b.lines) : []
      for (const lines of batches) {
        for (const l of lines) {
          const shown = subst(l, TOUCH_KEYS)
          assert.match(shown, /^[A-Z0-9ÆØÅ .,!?'":;\-()[\]/#%&+=*·↑↓←→\n]*$/, `nightarcade text uses unsupported glyph: ${l}`)
          assert.ok(wrapText(shown, 180).length <= 3, `nightarcade line exceeds 3 rows at 180px: ${l}`)
          if (e.t === 'npc') assert.match(l, /^MIKO: /, `miko line missing speaker prefix: ${l}`)
        }
      }
    }
    // Every cabinet has its own CABS style and animated drawScreen branch.
    const paint = readFileSync(new URL('../themes/zelda/render/exits.ts', import.meta.url), 'utf8')
    for (const id of Object.keys(NIGHT_ARCADE_LINKS)) {
      assert.match(paint, new RegExp(`^CABS\\.${id} = \\{`, 'm'), `no CABS.${id} cabinet style`)
      assert.match(paint, new RegExp(`case '${id}':`), `no drawScreen case for ${id}`)
    }
    const s = P.createGame(W, { seed: 1, at: { map: 'nightarcade', entry: 'door' } })
    const hadDoc = globalThis.document
    const mkCtx = (log) => ({
      fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false,
      fillRect(x, y, w, h) { if (log) log.push(`${this.fillStyle}:${this.globalAlpha}:${x},${y},${w},${h}`) },
      drawImage(_img, x, y) { if (log) log.push(`img:${x},${y}`) },
    })
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => mkCtx(null) }) }
    try {
      const run = (t, reduced) => {
        const log = []
        const items = []
        const lights = []
        const emit = []
        queueExits(mkCtx(log), s.map.exits, 0, 0, 320, 200, t, reduced, items, lights, emit)
        for (const it of items) it.draw()
        return { log, items, lights, emit }
      }
      const a0 = run(0, true)
      const a1 = run(7.5, true)
      assert.equal(a0.items.length, 11, '11 Night Market Arcade cabinets')
      assert.deepEqual(a0.log, a1.log, 'reduced motion freezes Night Market Arcade animations')
      const live0 = run(0.4, false)
      const live1 = run(2.9, false)
      assert.notDeepEqual(live0.log, live1.log, 'animated Night Market Arcade screens advance over time')
      const terraform = s.map.exits.find(e => e.id === 'terraform')
      const drive = s.map.exits.find(e => e.id === 'drive')
      const maxAlpha = (lights, spot) => Math.max(...lights.filter(l => Math.abs(l.x - spot.x) < 0.01 && Math.abs(l.y - spot.y) < 1.1).map(l => l.a))
      assert.ok(maxAlpha(live0.lights, terraform) < maxAlpha(live0.lights, drive), 'La Portee keeps calmer ink-on-paper glow than neon cabinets')
      // Every cabinet fillRect stays strictly within its 16×28 standee silhouette.
      for (const t of [0, 0.7, 2.3, 5.1]) {
        const items = []
        const rects = []
        const ctx = {
          fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false,
          fillRect(x, y, w, h) { rects.push({ x, y, w, h }) },
          drawImage() {},
        }
        queueExits(ctx, s.map.exits, 0, 0, 320, 200, t, false, items, [], [])
        for (const it of items) {
          rects.length = 0
          it.draw()
          const px = Math.round(it.x * 16)
          const bottom = Math.round((it.ay ?? it.y) * 16)
          const left = px - 8
          const top = bottom - 28
          for (const rc of rects) {
            assert.ok(rc.x >= left && rc.x + rc.w <= left + 16 && rc.y >= top && rc.y + rc.h <= bottom + 1,
              `out-of-bounds rect ${JSON.stringify(rc)} for cabinet at (${it.x},${it.y}) bounds [${left},${top},16,28]`)
          }
        }
      }
    } finally {
      globalThis.document = hadDoc
    }
  })
})

describe('the coast road', () => {
  it("leads from the start to the Keeper's hut, where the Keeper tells the story", () => {
    const g = session(W, false)
    const dialogs = []
    const step = g.step
    g.step = (...a) => { const ev = step(...a); if (g.s.dialog && !dialogs.includes(g.s.dialog.lines)) dialogs.push(g.s.dialog.lines); return ev }
    goToMap(g, 'hut')
    assert.equal(g.s.map.id, 'hut')
    assert.ok(dialogs.some(l => l === P.INTRO), 'the Keeper did not speak on the way')
  })
})

function isWall(def, x, y) {
  const ch = def.rows[y]?.[x]
  if (ch === undefined) return false
  const t = def.marks[ch]?.tile ?? ch
  return t === 'H' || ((t === 'D') && (def.rows[y - 1]?.[x] === 'H'))
}

describe('world data and the look', () => {
  it('names tones and light levels, never a hex colour', async () => {
    const { readdirSync } = await import('node:fs')
    for (const part of ['world']) {
      const dir = new URL(`../themes/zelda/${part}/`, import.meta.url)
      for (const f of readdirSync(dir)) {
        if (!f.endsWith('.ts')) continue
        assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /#[0-9a-fA-F]{6}\b/, `${f} carries a hex colour: name a Tone (types.ts) instead`)
      }
    }
  })
  it('keeps the engine and the world free of the renderer', async () => {
    const { readdirSync } = await import('node:fs')
    for (const part of ['engine', 'world']) {
      const dir = new URL(`../themes/zelda/${part}/`, import.meta.url)
      for (const f of readdirSync(dir)) {
        if (!f.endsWith('.ts')) continue
        assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /from '(\.\.\/)+render\//, `${part}/${f} imports from render/`)
      }
    }
  })
})
