// Start-up: open the database (runs migrations), import the legacy files the first time,
// create demo accounts only when DEMO_SEED=true, and close the database cleanly on shutdown.
import { closeDb, useDb } from '../utils/db'
import { createUser } from '../utils/auth'
import { runImport } from '../utils/importer'
import { log } from '../utils/log'

export default defineNitroPlugin((nitro) => {
  const db = useDb()
  const env = process.env
  const imported = db.prepare("SELECT value FROM meta WHERE key = 'last_import'").get()
  if (!imported && env.LEGACY_EXPORTS && env.LEGACY_COMPANY) {
    try {
      const r = runImport(db, env.LEGACY_EXPORTS, env.LEGACY_COMPANY, 'startup')
      log('info', 'import.done', r.summary)
    }
    catch (e) { log('error', 'import.failed', { error: (e as Error).message }) }
  }
  if (env.DEMO_SEED === 'true') {
    const pw = env.DEMO_PASSWORD
    if (!pw || pw.length < 12) log('warn', 'demo.skipped', { reason: 'DEMO_PASSWORD missing or shorter than 12 characters' })
    else {
      const demo = [
        { username: 'sinar', display_name: 'Sinar Precision (demo)', role: 'supplier', supplier_code: '100004' },
        { username: 'dongguan', display_name: 'Dongguan Hengtai (demo)', role: 'supplier', supplier_code: '100011' },
        { username: 'manager', display_name: 'Item Manager (demo)', role: 'item_manager', supplier_code: null },
        { username: 'buyer', display_name: 'Procurement (demo)', role: 'procurement', supplier_code: null },
      ] as const
      for (const d of demo) {
        if (!db.prepare('SELECT 1 FROM users WHERE username = ?').get(d.username)) createUser(db, { ...d, password: pw })
      }
      log('warn', 'demo.accounts', { users: demo.map(d => d.username), note: 'demonstration only; never use DEMO_SEED in production' })
    }
  }
  log('info', 'started', { node: process.version, db: env.DB_PATH || './.data/pcx.sqlite' })
  nitro.hooks.hook('close', () => {
    closeDb()
    log('info', 'stopped')
  })
})
