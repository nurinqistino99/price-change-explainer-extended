import { defineEventHandler, deleteCookie, getCookie } from 'h3'
import { audit } from '../../utils/audit'
import { logout, SESSION_COOKIE } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { rid } from '../../utils/http'

export default defineEventHandler((event) => {
  const db = useDb()
  logout(db, getCookie(event, SESSION_COOKIE))
  if (event.context.user) audit(db, { user: event.context.user, action: 'logout', requestId: rid(event) })
  deleteCookie(event, SESSION_COOKIE, { path: '/' })
  return { ok: true }
})
