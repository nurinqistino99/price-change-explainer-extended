// Restore (PR-5): STOP THE APP FIRST, then: npm run restore -- backups/pcx-....sqlite
// The current database is kept as <name>.before-restore-<time> in case you need it back.
import { copyFileSync, existsSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const file = process.argv[2]
if (!file || !existsSync(file)) {
  console.error('Usage: npm run restore -- <backup file>')
  process.exit(1)
}
const check = new DatabaseSync(file)
const ok = check.prepare('PRAGMA integrity_check').get()
const n = check.prepare('SELECT COUNT(*) AS n FROM submissions').get().n
check.close()
if (Object.values(ok)[0] !== 'ok') {
  console.error('The backup file is damaged; nothing was changed.')
  process.exit(1)
}
const dbPath = resolve(process.env.DB_PATH || './.data/pcx.sqlite')
if (existsSync(dbPath)) renameSync(dbPath, `${dbPath}.before-restore-${Date.now()}`)
for (const ext of ['-wal', '-shm']) if (existsSync(dbPath + ext)) rmSync(dbPath + ext)
copyFileSync(file, dbPath)
console.log(JSON.stringify({ msg: 'restore.done', from: file, to: dbPath, submissions: n }))
