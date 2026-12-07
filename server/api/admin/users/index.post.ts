import { createError, defineEventHandler } from 'h3'
import { audit } from '../../../utils/audit'
import { createUser } from '../../../utils/auth'
import { useDb } from '../../../utils/db'
import { requireUser, rid, validBody } from '../../../utils/http'
import { userSchema } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const admin = requireUser(event, 'admin')
  const u = await validBody(event, userSchema)
  const db = useDb()
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(u.username)) throw createError({ statusCode: 409, statusMessage: 'This username is taken' })
  if (u.role === 'supplier' && !db.prepare('SELECT 1 FROM suppliers WHERE code = ?').get(u.supplier_code ?? null)) {
    throw createError({ statusCode: 400, statusMessage: 'This supplier is not in the SAP supplier list' })
  }
  const id = createUser(db, u)
  audit(db, { user: admin, action: 'user.create', entity: 'user', entityId: id, newValue: { username: u.username, role: u.role, supplier_code: u.supplier_code ?? null }, requestId: rid(event) })
  return { id }
})
