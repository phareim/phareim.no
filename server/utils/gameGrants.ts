import type { H3Event } from 'h3'
import type { D1Like } from './store'

const ADMIN_ID = 'cmgtuvpto0000jp8by8vs1d7p'

function database(event: H3Event): D1Like {
  const db = event.context.cloudflare?.env?.LEADERBOARD_DB
  if (!db) throw createError({ statusCode: 503, statusMessage: 'Account store unavailable' })
  return db as D1Like
}

/** A fresh Reader check for admin actions. Game sessions and family status never grant this role. */
export async function adminStore(event: H3Event): Promise<D1Like> {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const user = await requireAccount(event, true)
  if (user.id !== ADMIN_ID) throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  return database(event)
}

export async function gameGrants(event: H3Event, userId: string): Promise<string[]> {
  const rows = await database(event).prepare('SELECT service FROM game_grants WHERE user_id = ? ORDER BY service')
    .bind(userId).all<{ service: string }>()
  return rows.results.map(row => row.service)
}

export async function hasGameGrant(event: H3Event, userId: string, service: string): Promise<boolean> {
  if (service !== 'miniworld' && service !== 'figur') return false
  return !!await database(event).prepare('SELECT 1 FROM game_grants WHERE user_id = ? AND service = ?')
    .bind(userId, service).first()
}
