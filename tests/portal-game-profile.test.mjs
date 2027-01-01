import { test } from 'node:test'
import assert from 'node:assert/strict'
import { d1 } from './miniworld-d1.mjs'
import { loadRoutes } from './account-load.mjs'

const { routes } = await loadRoutes()
const db = d1()
const make = () => ({
  context: { cloudflare: { env: { LEADERBOARD_DB: db } }, norwayOk: true },
  headers: { 'cf-connecting-ip': '192.0.2.1' },
  cookies: {}, body: { username: 'Game_42', password: 'a good password 1', family: true, grants: ['figur'] },
})
const status = statusCode => e => e.statusCode === statusCode

test('open signup creates a game identity only, with an independent password, profile and permissions', async () => {
  const e = make()
  const { user } = await routes['game/sign-up.post'](e)
  assert.match(user.id, /^game:/)
  assert.equal(e.cookies.session_token, undefined)
  assert.equal(e.cookieOptions['__Host-game'].httpOnly, true)
  assert.equal(e.cookieOptions['__Host-game'].domain, undefined)
  assert.deepEqual((await routes['game/session.get'](e)).user, { ...user, grants: [] })
  await assert.rejects(routes['account/link.post'](e), status(401))
  await assert.rejects(routes['admin/users.get'](e), status(401))
  const { playerId } = await routes['game/link.post'](e)
  e.query = { player: playerId, game: 'miniworld' }
  await assert.rejects(routes['save.get'](e), status(403))
  e.query.game = 'zelda'
  assert.deepEqual(await routes['save.get'](e), { save: null })
  const other = make()
  other.body.username = 'game_42'
  await assert.rejects(routes['game/sign-up.post'](other), status(409))
  other.body.password += '!'
  await assert.rejects(routes['game/sign-in.post'](other), status(401))
  other.body.password = e.body.password
  await routes['game/sign-in.post'](other)
  assert.equal((await routes['game/link.post'](other)).playerId, playerId)
  db.raw.prepare("INSERT INTO game_grants VALUES (?, 'miniworld', 1)").run(user.id)
  await routes['game/link.post'](e)
  assert.deepEqual(await routes['game/world.get'](e), { allowed: true })
  e.query.game = 'miniworld'
  assert.deepEqual(await routes['save.get'](e), { save: null })
  e.query.game = 'figur'
  await assert.rejects(routes['save.get'](e), status(403))
  db.raw.prepare('DELETE FROM game_grants WHERE user_id = ?').run(user.id)
  assert.deepEqual(await routes['game/world.get'](e), { allowed: false })
  const old = { ...e.cookies }
  await routes['game/sign-out.post'](e)
  assert.deepEqual(await routes['game/session.get']({ ...e, cookies: old }), { user: null })
  assert.equal((await routes['game/session.get'](other)).user.id, user.id)
})

test('registration is capped even for distinct names', async () => {
  const e = make()
  e.headers['cf-connecting-ip'] = '192.0.2.2'
  for (let n = 0; n < 6; n++) {
    e.body.username = 'test_' + n
    await routes['game/sign-up.post'](e)
  }
  e.body.username = 'test_7'
  await assert.rejects(routes['game/sign-up.post'](e), status(429))
})
