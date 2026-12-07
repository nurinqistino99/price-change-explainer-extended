// Re-run the read-only import of the legacy export files (PR-9).
import { createError, defineEventHandler } from 'h3'
import { audit } from '../../utils/audit'
import { useDb } from '../../utils/db'
import { requireUser, rid } from '../../utils/http'
import { runImport } from '../../utils/importer'

export default defineEventHandler((event) => {
  const admin = requireUser(event, 'admin')
  const { LEGACY_EXPORTS, LEGACY_COMPANY } = process.env
  if (!LEGACY_EXPORTS || !LEGACY_COMPANY) throw createError({ statusCode: 400, statusMessage: 'LEGACY_EXPORTS and LEGACY_COMPANY are not set' })
  const db = useDb()
  try {
    const r = runImport(db, LEGACY_EXPORTS, LEGACY_COMPANY, admin.username)
    audit(db, { user: admin, action: 'import.run', newValue: r.summary, requestId: rid(event) })
    return r
  }
  catch (e) { throw createError({ statusCode: 400, statusMessage: (e as Error).message }) }
})
