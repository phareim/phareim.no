export default defineEventHandler(async event => {
  const user = await worldPassUser(event)
  return { allowed: !!user && await hasGameGrant(event, user.id, 'miniworld') }
})
