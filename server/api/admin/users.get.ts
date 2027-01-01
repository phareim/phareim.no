import { adminStore } from '../../utils/gameGrants'

const limit = 50

export default defineEventHandler(async (event) => {
  const db = await adminStore(event)
  const { q = '', offset = '0' } = getQuery(event)
  if (typeof q !== 'string' || q.length > 100 || typeof offset !== 'string' || !/^\d{1,8}$/.test(offset)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid search' })
  }
  // Restrict the projection to the two fields needed to identify an account and its active grants.
  const rows = await db.prepare(`
    SELECT a.id, a.username, GROUP_CONCAT(g.service) AS services
    FROM game_accounts a LEFT JOIN game_grants g ON g.user_id = a.id
    WHERE instr(lower(a.username), lower(?)) > 0
    GROUP BY a.id ORDER BY a.created_at DESC, a.id LIMIT ? OFFSET ?
  `).bind(q.trim(), limit + 1, Number(offset)).all<{ id: string, username: string, services: string | null }>()
  return {
    users: rows.results.slice(0, limit).map(({ id, username, services }) => ({ id, username, grants: services?.split(',') ?? [] })),
    more: rows.results.length > limit,
  }
})
