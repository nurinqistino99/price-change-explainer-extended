// Proof that our re-costing matches SAP's costing before any submission is applied.
import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { requireUser } from '../../utils/http'
import { verifyCosting } from '../../utils/recost'

export default defineEventHandler((event) => {
  requireUser(event, 'procurement')
  return verifyCosting(useDb())
})
