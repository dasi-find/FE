const tabRoutes = new Set(['/home', '/search-cards', '/notifications', '/profile'])
const isAuth = (path: string) => path === '/login' || path === '/signup'
const isForm = (path: string) => path === '/search-cards/new' || path.endsWith('/edit')

export function navigationMotion(from: string, to: string, back: boolean) {
  if (from === to) return 'none'
  if (tabRoutes.has(from) && tabRoutes.has(to)) return 'tab'
  if (isForm(from)) return 'dismiss'
  if (isForm(to)) return 'present'
  if (
    back ||
    to === '/' ||
    (isAuth(from) && to === '/login') ||
    (!isAuth(from) && from !== '/' && (tabRoutes.has(to) || from.startsWith('/candidates/'))) ||
    (from.endsWith('/candidates') && /^\/search-cards\/\d+$/.test(to))
  )
    return 'back'
  return 'push'
}
