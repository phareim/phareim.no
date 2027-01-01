export default defineEventHandler(async event => {
  const user = await gameUser(event)
  if (!user) throw createError({ statusCode: 401, statusMessage: 'sign-in' })
  const body = await readBody(event)
  const grants = await gameGrants(event, user.id)
  if (grants.includes('miniworld') && event.context.norwayOk) await issueWorldPass(event)
  const { fresh, ...answer } = await linkProfile(getStore(event), getAccountLinks(event), user.id, body?.playerId)
  return { ...answer, grants }
})
