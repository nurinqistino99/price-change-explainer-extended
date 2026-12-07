// Submission history of the signed-in supplier only. The supplier code comes from the session,
// never from the request, so one supplier can never read another supplier's data (PR-7).
import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { requireUser } from '../../utils/http'

export default defineEventHandler((event) => {
  const user = requireUser(event, 'supplier')
  return useDb().prepare(`SELECT s.id, s.item_code, COALESCE(i.description, s.item_code) AS item, s.price, s.currency, s.per,
      s.effective_date, s.reason, s.status, s.decision_reason, s.decided_at, s.created_at, s.change_pct, s.flagged
    FROM submissions s LEFT JOIN items i ON i.code = s.item_code
    WHERE s.supplier_code = ? ORDER BY s.created_at DESC LIMIT 500`).all(user.supplier_code)
})
