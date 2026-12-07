// One SQLite database file (PR-3), using the SQLite built into Node.js (node:sqlite):
// no database server and no native package to compile.
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS } from '../db/migrations'

let db: DatabaseSync | null = null

export function openDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const d = new DatabaseSync(path)
  d.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  migrate(d)
  return d
}

export function migrate(d: DatabaseSync): number[] {
  d.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)')
  const done = new Set((d.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(r => r.version))
  const applied: number[] = []
  for (const m of MIGRATIONS) {
    if (done.has(m.version)) continue
    d.exec('BEGIN')
    try {
      d.exec(m.sql)
      d.prepare('INSERT INTO schema_migrations VALUES (?, ?, ?)').run(m.version, m.name, new Date().toISOString())
      d.exec('COMMIT')
      applied.push(m.version)
    }
    catch (e) {
      d.exec('ROLLBACK')
      throw e
    }
  }
  return applied
}

export function useDb(): DatabaseSync {
  if (!db) db = openDb(process.env.DB_PATH || './.data/pcx.sqlite')
  return db
}

export function closeDb() {
  db?.close()
  db = null
}

/** Run fn inside one transaction. */
export function tx<T>(d: DatabaseSync, fn: () => T): T {
  d.exec('BEGIN IMMEDIATE')
  try {
    const out = fn()
    d.exec('COMMIT')
    return out
  }
  catch (e) {
    d.exec('ROLLBACK')
    throw e
  }
}

export const nowIso = () => new Date().toISOString()

/** Today's calendar date in Malaysia (effective dates are Malaysia dates). */
export function todayMY(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date())
}
