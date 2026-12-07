// Approved prices as a file for the item manager to enter in SAP (we never write to SAP).
import { defineEventHandler, setResponseHeaders } from 'h3'
import { audit } from '../../utils/audit'
import { useDb } from '../../utils/db'
import { requireUser, rid } from '../../utils/http'
import { sapExportCsv } from '../../utils/workflow'

export default defineEventHandler((event) => {
  const user = requireUser(event, 'manager')
  const db = useDb()
  audit(db, { user, action: 'export.sap', requestId: rid(event) })
  setResponseHeaders(event, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="approved_prices_for_SAP.csv"' })
  return sapExportCsv(db)
})
