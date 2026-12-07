import { createError, defineEventHandler, getRouterParam } from 'h3'
import { useDb } from '../../../utils/db'
import { asHttp, requireUser, rid, validBody } from '../../../utils/http'
import { decisionSchema } from '../../../utils/validation'
import { decide } from '../../../utils/workflow'

export default defineEventHandler(async (event) => {
  const user = requireUser(event, 'manager')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: 'Bad submission id' })
  const { decision, reason } = await validBody(event, decisionSchema)
  try { return decide(useDb(), user, id, decision, reason, rid(event)) }
  catch (e) { asHttp(e) }
})
