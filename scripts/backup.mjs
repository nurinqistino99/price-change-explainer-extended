// Backup (PR-5): a consistent copy of the live database, safe while the app is running.
// Usage: npm run backup            -> backups/pcx-YYYYMMDD-HHMMSS.sqlite
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dbPath = resolve(process.env.DB_PATH || './.data/pcx.sqlite')
const dir = resolve(process.env.BACKUP_DIR || './backups')
mkdirSync(dir, { recursive: true })
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
const target = join(dir, `pcx-${stamp}.sqlite`)
const db = new DatabaseSync(dbPath)
db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
const n = db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n
db.close()
console.log(JSON.stringify({ msg: 'backup.done', file: target, submissions: n }))
