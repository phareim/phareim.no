import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadRoutes } from './account-load.mjs'
import { d1 } from './miniworld-d1.mjs'

test('only the owner can list game accounts and grant access to each private game independently', async () => {
  const { routes, mod } = await loadRoutes()
  const db = d1()
  const headers = { origin: 'https://phareim.no', 'content-type': 'application/json' }
  const context = { cloudflare: { env: { LEADERBOARD_DB: db } }, norwayOk: true }
  const reader = (cookie) => ({ context, headers: { ...headers, cookie } })
  const admin = reader('owner')
  const family = reader('relative')
  mod.u_account.useSessionChecker({ check: async cookie => !cookie ? { state: 'out' } : {
    state: 'in', user: { family: true, id: cookie === 'owner' ? 'cmgtuvpto0000jp8by8vs1d7p' : 'other' },
  } })
  const id = 'game:one'
  db.raw.prepare('INSERT INTO game_accounts VALUES (?,?,?,?)').run(id, 'Anna', 'secret', 1)
  const list = routes['admin/users.get']
  const update = routes['admin/access.post']
  const body = { id, service: 'figur', allow: true }
  const guest = { context, headers }
  for (const [actor, statusCode] of [[guest, 401], [family, 403]]) {
    await assert.rejects(list(actor), { statusCode })
    await assert.rejects(update({ ...actor, body }), { statusCode })
  }
  for (const origin of [undefined, 'https://sibling.phareim.no']) {
    await assert.rejects(update({ ...admin, body, headers: { ...headers, origin, cookie: 'owner' } }), { statusCode: 403 })
  }
  for (const invalid of [{ service: 'admin' }, { service: 'family' }, { service: 'reader' }, { allow: 'true' }, { id: 'other' }]) {
    await assert.rejects(update({ ...admin, body: { ...body, ...invalid } }), { statusCode: 400 })
  }
  assert.deepEqual(await list(admin), { users: [{ id, username: 'Anna', grants: [] }], more: false })
  assert.equal((await list({ ...admin, query: { q: 'unmatched' } })).users.length, 0)
  assert.equal((await list({ ...admin, query: { q: 'AN' } })).users.length, 1)
  const token = 'a'.repeat(64)
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).toString('hex')
  db.raw.prepare('INSERT INTO game_sessions VALUES (?,?,?,NULL)').run(hash, id, Date.now() + 1e5)
  const player = { ...guest, cookies: { '__Host-game': token } }
  await assert.rejects(list(player), { statusCode: 401 })
  const { playerId } = await routes['game/link.post'](player)
  const read = game => routes['save.get']({ ...player, query: { player: playerId, game } })
  const write = game => routes['save.post']({ ...player, body: { playerId, game, savedAt: Date.now(), data: { hello: 42 } } })
  await assert.rejects(read('figur'), { statusCode: 403 })
  await assert.rejects(write('miniworld'), { statusCode: 403 })
  assert.deepEqual((await update({ ...admin, body })).grants, ['figur'])
  await write('figur')
  assert.equal((await read('figur')).save.data.hello, 42)
  await assert.rejects(read('miniworld'), { statusCode: 403 })
  await update({ ...admin, body: { ...body, service: 'miniworld' } })
  assert.deepEqual((await update({ ...admin, body: { ...body, allow: false } })).grants, ['miniworld'])
  assert.deepEqual((await list(admin)).users[0].grants, ['miniworld'])
  await assert.rejects(read('figur'), { statusCode: 403 })
  await assert.rejects(write('figur'), { statusCode: 403 })
  const profile = await routes['profile.get']({ ...player, query: { player: playerId } })
  assert.equal(profile.profile.saves.figur, undefined)
  await write('miniworld')
})
