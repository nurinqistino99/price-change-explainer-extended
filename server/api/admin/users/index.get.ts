import { defineEventHandler } from 'h3'
import { useDb } from '../../../utils/db'
import { requireUser } from '../../../utils/http'

export default defineEventHandler((event) => {
  requireUser(event, 'admin')
  return useDb().prepare(`SELECT id, username, display_name, role, supplier_code, active, locked_until, created_at
    FROM users ORDER BY role, username`).all() // never the password hash
})
