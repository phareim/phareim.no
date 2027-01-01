export default defineEventHandler(async event => {
  const user = await gameUser(event)
  if (!user) return { user: null }
  return { user: { ...user, game: true, grants: await gameGrants(event, user.id) } }
})
