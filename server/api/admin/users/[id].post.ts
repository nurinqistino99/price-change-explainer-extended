// Disable, enable or unlock an account. Disabling also ends the user's sessions.
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { z } from 'zod'
import { audit } from '../../../utils/audit'
import { useDb } from '../../../utils/db'
import { requireUser, rid, validBody } from '../../../utils/http'

const schema = z.object({ action: z.enum(['disable', 'enable', 'unlock']) })

export default defineEventHandler(async (event) => {
  const admin = requireUser(event, 'admin')
  const id = Number(getRouterParam(event, 'id'))
  const { action } = await validBody(event, schema)
  const db = useDb()
  const u = db.prepare('SELECT id, username, active FROM users WHERE id = ?').get(id) as { id: number, username: string, active: number } | undefined
  if (!u) throw createError({ statusCode: 404, statusMessage: 'User not found' })
  if (u.id === admin.id && action === 'disable') throw createError({ statusCode: 400, statusMessage: 'You cannot disable your own account' })
  if (action === 'disable') {
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(id)
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
  }
  if (action === 'enable') db.prepare('UPDATE users SET active = 1 WHERE id = ?').run(id)
  if (action === 'unlock') db.prepare('UPDATE users SET locked_until = NULL, failed_logins = 0 WHERE id = ?').run(id)
  audit(db, { user: admin, action: `user.${action}`, entity: 'user', entityId: id, oldValue: { active: u.active }, requestId: rid(event) })
  return { ok: true }
})
