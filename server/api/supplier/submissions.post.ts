import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { asHttp, requireUser, rid, validBody } from '../../utils/http'
import { log } from '../../utils/log'
import { submissionSchema } from '../../utils/validation'
import { createSubmission } from '../../utils/workflow'

export default defineEventHandler(async (event) => {
  const user = requireUser(event, 'supplier')
  const input = await validBody(event, submissionSchema)
  try {
    const r = createSubmission(useDb(), user, input, Number(process.env.FLAG_LIMIT_PCT || 30), rid(event))
    // Email is simulated (README): the notification goes to the log, an "outbox".
    log('info', 'notify.item_manager', { request_id: rid(event), submission: r.id, flagged: r.flagged })
    return r
  }
  catch (e) { asHttp(e) }
})
