// Page guard: send people to sign in, and to their own page. (The server checks again on every call.)
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/setup') return
  const user = useUser()
  if (!user.value) await loadUser()
  if (to.path === '/login') return
  if (!user.value) return navigateTo('/login')
  const allowed: Record<string, string[]> = {
    '/supplier': ['supplier'], '/manager': ['item_manager'], '/procurement': ['procurement', 'item_manager'], '/admin': ['admin'],
  }
  if (to.path === '/' || (allowed[to.path] && !allowed[to.path].includes(user.value.role))) return navigateTo(homeFor(user.value.role))
})
