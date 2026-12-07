// A supplier sees only its own items, with the price in force now (PR-7).
import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { requireUser } from '../../utils/http'
import { latestPrice, supplierItems } from '../../utils/workflow'

export default defineEventHandler((event) => {
  const user = requireUser(event, 'supplier')
  const db = useDb()
  return supplierItems(db, user.supplier_code!).map(i => ({ ...i, current: latestPrice(db, user.supplier_code!, i.code) }))
})
