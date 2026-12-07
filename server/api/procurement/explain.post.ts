// Re-cost a product with the approved prices, compare with SAP and last year, and explain.
import { createError, defineEventHandler } from 'h3'
import { explain } from '../../utils/ai'
import { todayMY, useDb } from '../../utils/db'
import { requireUser, validBody } from '../../utils/http'
import { recostProduct } from '../../utils/recost'
import { explainSchema } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = requireUser(event, 'procurement')
  const input = await validBody(event, explainSchema)
  const db = useDb()
  let result
  try { result = recostProduct(db, input.product, input.as_of || todayMY()) }
  catch (e) { throw createError({ statusCode: 404, statusMessage: (e as Error).message }) }
  const ai = input.use_ai
    ? await explain(db, user.id, result)
    : { status: 'fallback', text: '', note: 'AI summary not requested', seconds: 0 }
  const pending = db.prepare(`SELECT s.id, s.item_code, COALESCE(p.name, s.supplier_code) AS supplier, s.price, s.currency, s.per,
      s.effective_date, s.reason FROM submissions s LEFT JOIN suppliers p ON p.code = s.supplier_code
    WHERE s.status = 'pending' AND s.item_code IN (SELECT item_code FROM bom WHERE product = ?)`).all(input.product)
  return { ...result, ai, pending }
})
