import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { requireUser } from '../../utils/http'

export default defineEventHandler((event) => {
  requireUser(event, 'admin')
  return useDb().prepare('SELECT code, name FROM suppliers ORDER BY name').all()
})
