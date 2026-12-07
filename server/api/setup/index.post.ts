// First administrator. Only works while there is no administrator yet (no default password exists).
import { createError, defineEventHandler } from 'h3'
import { audit } from '../../utils/audit'
import { createUser } from '../../utils/auth'
import { tx, useDb } from '../../utils/db'
import { rid, validBody } from '../../utils/http'
import { setupSchema } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const input = await validBody(event, setupSchema)
  const db = useDb()
  return tx(db, () => {
    if (db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get()) throw createError({ statusCode: 403, statusMessage: 'Setup is already done' })
    const id = createUser(db, { ...input, role: 'admin' })
    audit(db, { user: { id, username: input.username }, action: 'user.create', entity: 'user', entityId: id, newValue: { username: input.username, role: 'admin' }, reason: 'first administrator', requestId: rid(event) })
    return { ok: true }
  })
})
