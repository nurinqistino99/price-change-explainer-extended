// PR-2: state of the app and its database. No sign-in needed; reveals no data.
import { defineEventHandler, setResponseStatus } from 'h3'
import { useDb } from '../utils/db'

export default defineEventHandler((event) => {
  let db = 'ok'
  let lastImport: string | null = null
  try {
    const d = useDb()
    d.prepare('SELECT 1').get()
    lastImport = (d.prepare("SELECT value FROM meta WHERE key = 'last_import'").get() as { value: string } | undefined)?.value ?? null
  }
  catch { db = 'error' }
  if (db !== 'ok') setResponseStatus(event, 503)
  return { status: db === 'ok' ? 'ok' : 'degraded', db, last_import: lastImport, time: new Date().toISOString() }
})
