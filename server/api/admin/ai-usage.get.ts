import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { requireUser } from '../../utils/http'

export default defineEventHandler((event) => {
  requireUser(event, 'admin')
  return useDb().prepare(`SELECT day, COUNT(*) AS calls, SUM(tokens_in) AS tokens_in, SUM(tokens_out) AS tokens_out,
    printf('%.6f', SUM(CAST(cost_usd AS REAL))) AS cost_usd FROM ai_calls GROUP BY day ORDER BY day DESC LIMIT 31`).all()
})
