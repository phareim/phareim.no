import { adminStore, gameGrants } from '../../utils/gameGrants'

export default defineEventHandler(async (event) => {
  // The Reader cookie is domain-wide. A sibling site is same-site but must not be able to write.
  if (getRequestHeader(event, 'origin') !== 'https://phareim.no' ||
      !/^application\/json(?:;|$)/i.test(getRequestHeader(event, 'content-type') ?? '')) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }
  const db = await adminStore(event)
  const { id, service, allow } = (await readBody(event)) ?? {}
  if (typeof id !== 'string' || !id.startsWith('game:') || id.length > 80 ||
      (service !== 'miniworld' && service !== 'figur') || typeof allow !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid permission' })
  }
  if (!await db.prepare('SELECT 1 FROM game_accounts WHERE id = ?').bind(id).first()) {
    throw createError({ statusCode: 404, statusMessage: 'Unknown game account' })
  }
  if (allow) {
    await db.prepare('INSERT OR IGNORE INTO game_grants (user_id, service, granted_at) VALUES (?, ?, ?)')
      .bind(id, service, Date.now()).run()
  } else {
    await db.prepare('DELETE FROM game_grants WHERE user_id = ? AND service = ?').bind(id, service).run()
  }
  return { grants: await gameGrants(event, id) }
})
