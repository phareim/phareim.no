import { AUTH_BASE } from '../../themes/zelda/account'

// The neon form runs on auth. Only the portal and that form may send credentials.
export default defineEventHandler(event => {
  if (!event.path.startsWith('/api/game/')) return
  const origin = getRequestHeader(event, 'origin')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'Vary', 'Origin')
  if (origin && origin !== 'https://phareim.no' && origin !== AUTH_BASE) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid origin' })
  }
  if (origin) {
    setResponseHeader(event, 'Access-Control-Allow-Origin', origin)
    setResponseHeader(event, 'Access-Control-Allow-Credentials', 'true')
  }
  if (event.method === 'OPTIONS') {
    setResponseHeader(event, 'Access-Control-Allow-Headers', 'Content-Type')
    setResponseHeader(event, 'Access-Control-Allow-Methods', 'GET, POST')
    setResponseStatus(event, 204)
    return ''
  }
  if (event.method === 'POST' && getRequestHeader(event, 'content-type')?.split(';')[0]?.trim() !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: 'Send JSON' })
  }
})
