import type { H3Event } from 'h3'
import type { D1Like } from './store'

const COOKIE = '__Host-game'
const WORLD = '__Secure-mw-guest'
const TTL = 30 * 86400
const opts = { secure: true, sameSite: 'lax' as const, path: '/', httpOnly: true, maxAge: TTL }
const worldOpts = { ...opts, domain: 'phareim.no', path: '/mw-world/' }
const enc = new TextEncoder()
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
const digest = async (value: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(value)))
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
function database(event: H3Event): D1Like {
  const db = event.context.cloudflare?.env?.LEADERBOARD_DB
  if (!db) throw createError({ statusCode: 503, statusMessage: 'Accounts unavailable' })
  return db as D1Like
}

// Same Web Crypto PBKDF2 settings as Reader. Store the iteration count with the salt.
async function derive(password: string, salt: string, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256))
}

async function throttle(db: D1Like, scope: string, limit: number) {
  const now = Date.now()
  const until = (Math.floor(now / 600000) + 1) * 600000
  const key = await digest(scope + ':' + until)
  const hit = await db.prepare(`INSERT INTO game_limits VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1 WHERE hits < ? RETURNING hits`).bind(key, until, limit).first()
  if (!hit) throw createError({ statusCode: 429, statusMessage: 'Too many attempts. Try again later.' })
}

export async function gameLogin(event: H3Event, signup: boolean) {
  const db = database(event)
  const body = await readBody(event)
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  const password = body?.password
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) throw createError({ statusCode: 400, statusMessage: 'Choose 3-24 letters, numbers or underscores.' })
  if (typeof password !== 'string' || password.length < 12 || password.length > 256 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
    throw createError({ statusCode: 400, statusMessage: 'Use 12-256 characters with a letter and a digit.' })
  }
  const ip = getRequestHeader(event, 'cf-connecting-ip') || 'local'
  await throttle(db, (signup ? 'new:' : 'login:') + ip, signup ? 6 : 30)
  let id: string
  if (signup) {
    id = 'game:' + crypto.randomUUID()
    const salt = random()
    const stored = '100000:' + salt + ':' + await derive(password, salt, 100000)
    const created = await db.prepare('INSERT INTO game_accounts VALUES (?, ?, ?, ?) ON CONFLICT(username) DO NOTHING RETURNING id')
      .bind(id, username, stored, Date.now()).first()
    if (!created) throw createError({ statusCode: 409, statusMessage: 'Name taken. Sign in or choose another name.' })
  } else {
    await throttle(db, 'name:' + username.toLowerCase(), 10)
    const row = await db.prepare('SELECT id,password_hash FROM game_accounts WHERE username=?').bind(username).first<{id:string; password_hash:string}>()
    const [rounds, salt, hash] = row?.password_hash.split(':') ?? []
    const candidate = await derive(password, salt ?? random(), Number(rounds || 100000))
    let diff = 0
    for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ (hash?.charCodeAt(i) ?? 0)
    if (!row || !hash || diff) throw createError({ statusCode: 401, statusMessage: 'Incorrect player name or password.' })
    id = row.id
  }
  const token = random()
  const now = Date.now()
  await db.batch([
    db.prepare('DELETE FROM game_limits WHERE until_at <= ?').bind(now),
    db.prepare('DELETE FROM game_sessions WHERE expires <= ? OR token_hash = ?').bind(now, await digest(getCookie(event, COOKIE) || '')),
    db.prepare('INSERT INTO game_sessions(token_hash,account_id,expires) VALUES (?,?,?)').bind(await digest(token), id, now + TTL * 1000),
  ])
  setCookie(event, COOKIE, token, opts)
  // A non-secret hint lets anonymous visitors skip the extra session lookup.
  setCookie(event, '__Host-playing', '1', { ...opts, httpOnly: false })
  return { user: { id, name: username, game: true } }
}

export async function gameUser(event: H3Event) {
  const token = getCookie(event, COOKIE)
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  return database(event).prepare(`SELECT a.id, a.username AS name FROM game_sessions s
    JOIN game_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires>?`)
    .bind(await digest(token), Date.now()).first<{ id: string; name: string }>()
}

export async function endGameLogin(event: H3Event) {
  const token = getCookie(event, COOKIE)
  if (token) await database(event).prepare('DELETE FROM game_sessions WHERE token_hash=?').bind(await digest(token)).run()
  deleteCookie(event, COOKIE, opts)
  deleteCookie(event, '__Host-playing', { ...opts, httpOnly: false })
  deleteCookie(event, WORLD, worldOpts)
  return { user: null }
}

// An independent credential scoped to the multiplayer endpoint. Never forward the login cookie.
export async function issueWorldPass(event: H3Event) {
  const key = random()
  await database(event).prepare('UPDATE game_sessions SET world_hash=? WHERE token_hash=?')
    .bind(await digest(key), await digest(getCookie(event, COOKIE)!)).run()
  setCookie(event, WORLD, key, worldOpts)
}

export async function worldPassUser(event: H3Event) {
  const token = getCookie(event, WORLD)
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  return database(event).prepare('SELECT account_id AS id FROM game_sessions WHERE world_hash=? AND expires>?')
    .bind(await digest(token), Date.now()).first<{id:string}>()
}
