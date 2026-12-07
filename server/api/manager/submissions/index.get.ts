import { defineEventHandler, getQuery } from 'h3'
import { useDb } from '../../../utils/db'
import { requireUser } from '../../../utils/http'

export default defineEventHandler((event) => {
  requireUser(event, 'manager')
  const status = String(getQuery(event).status || 'pending')
  const allowed = ['pending', 'approved', 'rejected', 'all']
  const st = allowed.includes(status) ? status : 'pending'
  return useDb().prepare(`SELECT s.*, COALESCE(i.description, s.item_code) AS item, COALESCE(p.name, s.supplier_code) AS supplier
    FROM submissions s LEFT JOIN items i ON i.code = s.item_code LEFT JOIN suppliers p ON p.code = s.supplier_code
    WHERE (? = 'all' OR s.status = ?) ORDER BY s.flagged DESC, s.created_at LIMIT 500`).all(st, st)
})
