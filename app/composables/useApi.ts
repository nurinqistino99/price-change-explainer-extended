// All calls to our server. Adds the header the server requires on every change,
// and turns errors into one plain-language message.
export interface User { id: number, username: string, display_name: string, role: 'supplier' | 'item_manager' | 'procurement' | 'admin', supplier_code: string | null }

export function apiError(e: unknown): string {
  const err = e as { data?: { statusMessage?: string, message?: string }, statusMessage?: string, statusCode?: number }
  const msg = err?.data?.statusMessage || err?.statusMessage
  if (msg) return msg
  if (err?.statusCode === 401) return 'Please sign in again.'
  return 'Something went wrong. Try again, or ask the administrator.'
}

export function api<T = any>(url: string, opts: { method?: 'GET' | 'POST', body?: unknown, query?: Record<string, string> } = {}) {
  return $fetch<T>(url, {
    method: opts.method ?? 'GET', body: opts.body as Record<string, unknown>, query: opts.query,
    headers: { 'X-Requested-With': 'pcx' },
  })
}

export function useUser() {
  return useState<User | null>('user', () => null)
}

export async function loadUser() {
  const user = useUser()
  try { user.value = (await api<{ user: User | null }>('/api/auth/me')).user }
  catch { user.value = null }
  return user.value
}

export const homeFor = (role?: string) => ({ supplier: '/supplier', item_manager: '/manager', procurement: '/procurement', admin: '/admin' } as Record<string, string>)[role ?? ''] ?? '/login'
